import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { callAs, countMails, eventually } from '../../shared/testing/localDb';
import { postsService } from '../posts/posts.service';
import { approvalService } from './approval.service';
import { createReviewLink } from './reviewLinks';
import { mail, named, role, runSpec, startApprovalTest, STEP_1, STEP_2 } from './testing';

const CM = role('CONTENT_MANAGER');

runSpec('approval.db.spec', async () => {
  const t = await startApprovalTest();
  const { OWNER, ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT } = t.users;
  const { client2 } = t;
  const eva = `eva-${t.workspaceId}@out.test`;
  const edit = async (id: string, status = 200, body: object = {}) =>
    t.call(status, TEAM_MEMBER, 'POST', `posts/${id}/approval/edit`, { revision: (await t.get(ADMIN, id)).revision, ...body });
  const patch = async (id: string, status: number, body: object) =>
    t.call(status, TEAM_MEMBER, 'PATCH', `posts/${id}`, { revision: (await t.get(ADMIN, id)).revision, ...body });
  const byLink = async (id: string, decision: 'APPROVED') => {
    const reviewer = await prisma.roundReviewer.findFirstOrThrow({ where: { email: eva, round: { postId: id, state: 'OPEN' } }, include: { round: true } });
    return postsService.change({ userId: ADMIN.id, role: 'ADMIN' }, t.workspaceId, id, (tx) =>
      approvalService.decideInTransaction(tx, id, { kind: 'LINK', reviewerId: reviewer.id },
        { roundId: reviewer.roundId, step: reviewer.step }, { decision, comment: null }));
  };
  const events = async (id: string) =>
    ((await t.call(200, ADMIN, 'GET', `posts/${id}/events`)).events as any[]).map((e) => e.type);
  const openRounds = (id: string) => prisma.approvalRound.count({ where: { postId: id, state: 'OPEN' } });

  try {
    // 2, 3. Requests that are refused leave nothing behind
    const post = await t.makePost(TEAM_MEMBER, 'Version one');
    const { id } = post;
    const send = (status: number, body: object, user = TEAM_MEMBER) =>
      t.call(status, user, 'POST', `posts/${id}/approval/request`, { revision: 1, steps: t.steps([CM], [mail(eva)]), ...body });
    assert.equal((await send(409, { revision: 0 })).post.revision, 1);
    await send(400, { steps: t.steps([CM], [mail(eva)]).slice(0, 1) });
    await send(400, { steps: t.steps(Array.from({ length: 11 }, (_, i) => mail(`p${i}@out.test`)), [mail(eva)]) });
    await send(400, { dueAt: new Date(Date.now() - 1000).toISOString() });
    await send(400, { dueAt: new Date(Date.now() + 92 * 86_400_000).toISOString() });
    await send(400, { note: 'x'.repeat(1001) });
    for (const own of [named(TEAM_MEMBER), role('TEAM_MEMBER'), mail(TEAM_MEMBER.email)]) {
      assert.match((await send(400, { steps: t.steps([CM], [own]) })).error, /Client review/);
    }
    assert.match((await send(400, { steps: t.steps([{ kind: 'MEMBER', userId: 'gone' }], [mail(eva)]) })).error, /no longer/);
    for (const text of ['', 'x'.repeat(3001)]) {
      const bad = await t.makePost(TEAM_MEMBER, text || ' ');
      await t.request(TEAM_MEMBER, bad.id, [CM], [mail(eva)], {}, 400);
    }
    assert.equal(await prisma.approvalRound.count({ where: { post: { workspaceId: t.workspaceId } } }), 0);

    // 18. Who may request
    const foreign = await t.makePost(ADMIN);
    await t.request(TEAM_MEMBER, foreign.id, [CM], [mail(eva)], {}, 403);
    await t.request(CLIENT, id, [CM], [mail(eva)], {}, 403);

    // 1. The request
    const dueAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const requested = (await send(201, { note: 'Please check', dueAt })).post;
    assert.equal(requested.status.name, STEP_1);
    assert.equal(requested.locked, 'REVIEW');
    assert.deepEqual(requested.moves, []);
    assert.equal(requested.approval.state, 'IN_REVIEW');
    assert.equal(requested.approval.round.dueAt, dueAt);
    assert.deepEqual(requested.approval.round.steps.map((s: any) => s.reviewers.length), [1, 0]);
    assert.deepEqual(requested.approval.actions, { request: false, edit: true, override: false, remind: true });
    const { versions } = await t.call(200, TEAM_MEMBER, 'GET', `posts/${id}/versions`);
    assert.equal(versions[0].reason, 'APPROVAL');
    assert.deepEqual(await t.waiting(CONTENT_MANAGER), [id]);
    assert.deepEqual(await t.waiting(CLIENT), []);

    // 4. Locked
    await patch(id, 400, { text: 'Sneaky' });
    await patch(id, 400, { statusId: t.statusId('Approved') });
    await t.call(400, TEAM_MEMBER, 'POST', `posts/${id}/versions/${versions.at(-1).id}/restore`, { revision: requested.revision });
    assert.equal((await t.get(ADMIN, id)).text, 'Version one');
    await t.request(TEAM_MEMBER, id, [CM], [mail(eva)], {}, 400);
    await t.decide(ADMIN, id, 'APPROVED', undefined, 403);

    // 5, 6. First step
    const { roundId, step } = (await t.get(CONTENT_MANAGER, id)).approval.mine;
    const second = (await t.decide(CONTENT_MANAGER, id, 'APPROVED')).post;
    assert.equal(second.status.name, STEP_2);
    assert.equal(second.approval.round.currentStep, 1);
    assert.equal(second.approval.round.steps[1].reviewers[0].email, eva);
    assert.equal(second.approval.round.steps[1].reviewers[0].outside, true);
    assert.equal((await prisma.post.findUniqueOrThrow({ where: { id } })).approvedVersionId, null);
    for (const at of [{ roundId, step }, { roundId: 'old', step: 1 }]) {
      await t.call(409, CONTENT_MANAGER, 'POST', `posts/${id}/approval/decision`, { ...at, decision: 'APPROVED' });
    }

    // 7. Last step
    const done = await byLink(id, 'APPROVED');
    assert.equal(done.status.name, 'Approved');
    assert.equal(done.approval.state, 'APPROVED');
    const { approvedVersion } = await prisma.post.findUniqueOrThrow({ where: { id }, include: { approvedVersion: true } });
    assert.equal((approvedVersion!.content as any).text, 'Version one');
    const [approved] = (await t.call(200, ADMIN, 'GET', `posts/${id}/events`)).events;
    assert.equal(approved.actor, null);
    assert.equal(approved.data.linkEmail, eva);

    // 9, 8. Editing an approved post, without and with the rule
    await t.setRequired(false);
    const loose = (await patch(id, 200, { text: 'Version two' })).post;
    assert.deepEqual([loose.status.name, loose.approval.state, loose.locked], ['Approved', 'NONE', null]);
    await t.setRequired(true);
    const listed = (await t.call(200, ADMIN, 'GET', 'posts')).items.find((item: any) => item.id === id);
    assert.equal(listed.approval.needsApproval, true);
    await t.request(TEAM_MEMBER, id, [CM], [mail(eva)]);
    await t.decide(CONTENT_MANAGER, id, 'APPROVED');
    assert.equal((await byLink(id, 'APPROVED')).locked, 'APPROVED');
    await patch(id, 400, { text: 'Version three' });
    await patch(id, 400, { statusId: t.statusId('Draft') });
    await edit(id, 400, { statusId: t.statusId('Approved') });
    const reopened = (await edit(id)).post;
    assert.deepEqual([reopened.status.name, reopened.approval.state, reopened.locked], ['Draft', 'NONE', null]);
    await patch(id, 200, { text: 'Version three' });
    await patch(id, 400, { statusId: t.statusId('Approved') });
    await edit(id, 400);

    // 10. Two approvers at once: one step forward, one set of reviewers
    for (let i = 0; i < 5; i += 1) {
      const twin = await t.makePost(TEAM_MEMBER);
      await t.request(TEAM_MEMBER, twin.id, [named(CONTENT_MANAGER), named(ADMIN)], [role('CLIENT')]);
      const { round } = (await t.get(ADMIN, twin.id)).approval;
      const answers = await Promise.all([CONTENT_MANAGER, ADMIN].map((user) =>
        callAs(`${t.api}/workspaces/${t.workspaceId}`, user, 'POST', `posts/${twin.id}/approval/decision`,
          { roundId: round.id, step: 0, decision: 'APPROVED' })));
      assert.deepEqual(answers.map((r) => r.status), [200, 200]);
      const after = await t.get(ADMIN, twin.id);
      assert.equal(after.status.name, STEP_2);
      assert.equal(after.approval.round.steps[1].reviewers.length, 2);
      assert.equal(await prisma.roundReviewer.count({ where: { roundId: round.id, step: 1 } }), 2);
    }

    // 11. Approving while the writer chooses Edit
    const outcomes = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const race = await t.makePost(TEAM_MEMBER);
      await t.request(TEAM_MEMBER, race.id, [CM], [role('CLIENT')]);
      const { revision, approval } = await t.get(ADMIN, race.id);
      const base = `${t.api}/workspaces/${t.workspaceId}`;
      const approve = () => callAs(base, CONTENT_MANAGER, 'POST', `posts/${race.id}/approval/decision`,
        { roundId: approval.round.id, step: 0, decision: 'APPROVED' });
      const change = () => callAs(base, TEAM_MEMBER, 'POST', `posts/${race.id}/approval/edit`, { revision });
      // The approval reads the post first, so the later starts of Edit are what lets it win
      const later = new Promise((resolve) => setTimeout(resolve, i * 1.5));
      const results = await Promise.all([approve(), later.then(change)]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const { status } = await t.get(ADMIN, race.id);
      outcomes.add(status.name);
      assert.equal(await openRounds(race.id), status.name === 'Draft' ? 0 : 1, status.name);
    }
    assert.deepEqual([...outcomes].sort(), [STEP_2, 'Draft'], 'both orders were tried');

    // 12, 13. Changes; one answer is enough for a role
    const changed = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, changed.id, [named(CONTENT_MANAGER), named(ADMIN)], [role('CLIENT')]);
    assert.ok((await t.waiting(ADMIN)).includes(changed.id));
    await t.decide(CONTENT_MANAGER, changed.id, 'CHANGES_REQUESTED', undefined, 400);
    await t.decide(CONTENT_MANAGER, changed.id, 'CHANGES_REQUESTED', '  ', 400);
    const back = (await t.decide(CONTENT_MANAGER, changed.id, 'CHANGES_REQUESTED', 'Shorter, please')).post;
    assert.deepEqual([back.status.name, back.approval.state], ['Draft', 'CHANGES_REQUESTED']);
    assert.equal(back.approval.round.changes.comment, 'Shorter, please');
    assert.equal((await t.call(200, TEAM_MEMBER, 'GET', `posts/${changed.id}/comments`)).comments[0].text, 'Shorter, please');
    assert.ok(!(await t.waiting(ADMIN)).includes(changed.id));
    await t.request(TEAM_MEMBER, changed.id, [CM], [role('CLIENT')]);
    await t.decide(CONTENT_MANAGER, changed.id, 'APPROVED');
    assert.ok((await t.waiting(client2)).includes(changed.id));
    await t.decide(CLIENT, changed.id, 'APPROVED');
    assert.equal((await t.get(ADMIN, changed.id)).status.name, 'Approved');
    assert.ok(!(await t.waiting(client2)).includes(changed.id));

    // An answer is final, and the same one twice is harmless
    const pair = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, pair.id, [named(CONTENT_MANAGER), named(ADMIN)], [role('CLIENT')]);
    await t.decide(CONTENT_MANAGER, pair.id, 'APPROVED');
    const before = (await events(pair.id)).length;
    await t.decide(CONTENT_MANAGER, pair.id, 'APPROVED');
    assert.equal((await events(pair.id)).length, before);
    await t.decide(CONTENT_MANAGER, pair.id, 'CHANGES_REQUESTED', 'No', 400);

    // 14. An approver leaves
    const left = await t.addMember('Leaver', 'TEAM_MEMBER');
    const orphan = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, orphan.id, [named(left)], [role('CLIENT')]);
    const { round: orphanRound } = (await t.get(ADMIN, orphan.id)).approval;
    await prisma.workspaceMember.updateMany({ where: { userId: left.id }, data: { state: 'INACTIVE' } });
    await t.call(403, left, 'POST', `posts/${orphan.id}/approval/decision`, { roundId: orphanRound.id, step: 0, decision: 'APPROVED' });
    assert.equal((await t.get(ADMIN, orphan.id)).approval.round.steps[0].reviewers[0].gone, true);
    // Whoever was asked for a role they no longer have may not answer
    const demoted = await t.addMember('Demoted', 'CONTENT_MANAGER');
    const roleOnly = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, roleOnly.id, [CM], [role('CLIENT')]);
    assert.ok((await t.waiting(demoted)).includes(roleOnly.id));
    await prisma.workspaceMember.updateMany({ where: { userId: demoted.id }, data: { role: 'TEAM_MEMBER' } });
    assert.ok(!(await t.waiting(demoted)).includes(roleOnly.id));
    assert.equal((await t.get(demoted, roleOnly.id)).approval.mine, null);
    const roleRound = (await t.get(ADMIN, roleOnly.id)).approval.round;
    await t.call(403, demoted, 'POST', `posts/${roleOnly.id}/approval/decision`, { roundId: roleRound.id, step: 0, decision: 'APPROVED' });

    // 15. Nobody is left for the next step: never Ready
    const setClients = (state: 'ACTIVE' | 'INACTIVE') =>
      prisma.workspaceMember.updateMany({ where: { workspaceId: t.workspaceId, role: 'CLIENT' }, data: { state } });
    await setClients('INACTIVE');
    const stopped = (await t.decide(CONTENT_MANAGER, roleOnly.id, 'APPROVED')).post;
    await setClients('ACTIVE');
    assert.deepEqual([stopped.status.name, stopped.approval.state], ['Draft', 'NONE']);
    assert.equal(await openRounds(roleOnly.id), 0);
    assert.deepEqual((await events(roleOnly.id)).slice(0, 2), ['APPROVAL_CANCELLED', 'STEP_APPROVED'], 'in the right order');

    // 16. Override
    const urgent = await t.makePost(OWNER);
    await t.request(OWNER, urgent.id, [CM], [role('CLIENT')]);
    const { revision } = await t.get(OWNER, urgent.id);
    const over = (status: number, user: typeof OWNER, body: object) =>
      t.call(status, user, 'POST', `posts/${urgent.id}/approval/override`, { revision, ...body });
    await over(403, CONTENT_MANAGER, { reason: 'x' });
    await over(400, OWNER, {});
    await over(400, OWNER, { reason: ' ' });
    const forced = (await over(200, OWNER, { reason: 'The event is today' })).post;
    assert.deepEqual([forced.status.name, forced.approval.state], ['Approved', 'APPROVED_WITHOUT_REVIEW']);
    assert.equal(await openRounds(urgent.id), 0);
    const [last] = (await t.call(200, ADMIN, 'GET', `posts/${urgent.id}/events`)).events;
    assert.deepEqual([last.type, last.data.reason], ['APPROVED_WITHOUT_REVIEW', 'The event is today']);

    // 17. Archive
    const stored = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, stored.id, [CM], [role('CLIENT')]);
    await t.call(200, TEAM_MEMBER, 'POST', `posts/${stored.id}/archive`);
    assert.equal(await openRounds(stored.id), 0);
    assert.ok(!(await t.waiting(CONTENT_MANAGER)).includes(stored.id));
    assert.equal((await t.call(200, TEAM_MEMBER, 'POST', `posts/${stored.id}/unarchive`)).post.status.name, 'Draft');

    // 19. The writer may not change the approvers
    await t.call(200, ADMIN, 'PUT', 'approval-settings', {
      required: true, writerMayChange: false, defaultDeadlineDays: 2, steps: t.steps([named(ADMIN)], []),
    });
    const { proposal } = await t.call(200, TEAM_MEMBER, 'GET', `posts/${stored.id}/approval/proposal`);
    assert.deepEqual(proposal.steps.map((s: any) => [s.approvers.length, s.mayChange]), [[1, false], [0, true]]);
    assert.ok(proposal.dueAt);
    assert.ok(!proposal.members.some((m: any) => m.userId === TEAM_MEMBER.id), 'the author cannot be chosen');
    assert.equal(proposal.roles.find((r: any) => r.role === 'CLIENT').people, 2);
    const fixed = (await t.request(TEAM_MEMBER, stored.id, [CM], [mail(eva)])).post;
    assert.deepEqual(fixed.approval.round.steps[0].reviewers.map((r: any) => r.email), [ADMIN.email]);

    // 20. Skip a step, with a third one
    await t.setRequired(true, { writerMayChange: true });
    const { statuses } = await t.call(201, ADMIN, 'POST', 'statuses', { group: 'REVIEW', name: 'Legal', color: '#0891b2' });
    const legal = statuses.find((s: any) => s.name === 'Legal').id;
    const rev = async (postId: string) => (await t.get(ADMIN, postId)).revision;
    const three = async (first: object[], second: object[], third: object[]) => {
      const made = await t.makePost(TEAM_MEMBER);
      await t.call(201, TEAM_MEMBER, 'POST', `posts/${made.id}/approval/request`, {
        revision: made.revision,
        steps: [...t.steps(first, second), { statusId: legal, approvers: third }],
      });
      return made.id as string;
    };
    const skip = async (status: number, postId: string, statusId: string, more: object = {}, user = ADMIN) =>
      t.call(status, user, 'POST', `posts/${postId}/approval/skip`, {
        revision: await rev(postId), statusId, reason: 'Client is in a hurry', ...more,
      });
    const stepsOf = (view: any) => view.approval.round.steps.map((s: any) => s.skipped);

    const one = await three([named(CONTENT_MANAGER), mail(eva)], [role('CLIENT')], [named(OWNER)]);
    await t.decide(CONTENT_MANAGER, one, 'APPROVED');
    const evaReviewer = await prisma.roundReviewer.findFirstOrThrow({ where: { email: eva, round: { postId: one } } });
    const token = (await createReviewLink(evaReviewer.id)).split('/').pop()!;
    const [evaMails, managerMails] = [await countMails(eva), await countMails(CONTENT_MANAGER.email)];
    await skip(403, one, t.statusId(STEP_2), {}, CONTENT_MANAGER);
    await skip(400, one, t.statusId(STEP_2), { reason: ' ' });
    await skip(400, one, t.statusId(STEP_2), { reason: 'x'.repeat(501) });
    await skip(400, one, t.statusId(STEP_1));
    await skip(400, one, t.statusId('Approved'));
    await skip(409, one, t.statusId(STEP_2), { revision: 0 });
    assert.equal((await t.get(ADMIN, one)).status.name, STEP_1, 'refusals change nothing');
    const skippedPost = (await skip(200, one, t.statusId(STEP_2))).post;
    assert.equal(skippedPost.status.name, STEP_2);
    assert.equal(skippedPost.approval.state, 'IN_REVIEW');
    assert.deepEqual(stepsOf(skippedPost), [true, false, false]);
    assert.equal(skippedPost.approval.round.steps[1].reviewers.length, 2);
    const [skipEvent] = (await t.call(200, ADMIN, 'GET', `posts/${one}/events`)).events;
    assert.deepEqual([skipEvent.type, skipEvent.actor.id, skipEvent.data],
      ['STEP_SKIPPED', ADMIN.id, { stepName: STEP_1, to: STEP_2, reason: 'Client is in a hurry' }]);
    const oldLink = await fetch(`${t.api}/review`, { headers: { 'x-review-token': token } });
    assert.equal(oldLink.status, 410);
    assert.match(((await oldLink.json()) as any).error, /This review step is finished/);
    await eventually('the open reviewer is told', async () => (await countMails(eva)) === evaMails + 1);
    assert.equal(await countMails(CONTENT_MANAGER.email), managerMails, 'whoever approved is not written to');
    await skip(400, one, t.statusId(STEP_1));
    // The steps after it go on as usual
    await t.decide(CLIENT, one, 'APPROVED');
    const finished = (await t.decide(OWNER, one, 'APPROVED')).post;
    assert.deepEqual([finished.status.name, finished.approval.state], ['Approved', 'APPROVED']);
    assert.deepEqual(stepsOf(finished), [true, false, false]);

    // Two steps at once
    const both = await three([CM], [role('CLIENT')], [named(OWNER), CM]);
    const far = (await skip(200, both, legal)).post;
    assert.equal(far.status.id, legal);
    assert.deepEqual(stepsOf(far), [true, true, false]);
    assert.equal((await t.call(200, ADMIN, 'GET', `posts/${both}/events`)).events[0].data.stepName, `${STEP_1}, ${STEP_2}`);
    assert.ok(!(await t.waiting(CLIENT)).includes(both));
    assert.equal(await prisma.notification.count({ where: { postId: both, userId: CONTENT_MANAGER.id, type: 'APPROVAL_CANCELLED' } }), 0,
      'whoever is asked again is not told that nothing is needed');

    // Nobody can be asked there
    const lonely = await three([CM], [role('CLIENT')], [named(OWNER)]);
    const lonelyBefore = await t.get(ADMIN, lonely);
    await setClients('INACTIVE');
    assert.match((await skip(400, lonely, t.statusId(STEP_2))).error, /Nobody can be asked in Client review/);
    await setClients('ACTIVE');
    const lonelyAfter = await t.get(ADMIN, lonely);
    assert.deepEqual([lonelyAfter.revision, lonelyAfter.status.id, lonelyAfter.approval.round.currentStep],
      [lonelyBefore.revision, lonelyBefore.status.id, 0]);

    // Skip and approve at the same moment
    for (let i = 0; i < 10; i += 1) {
      const raced = await three([CM], [role('CLIENT')], [named(OWNER)]);
      const { revision: at, approval } = await t.get(ADMIN, raced);
      const base = `${t.api}/workspaces/${t.workspaceId}`;
      const results = await Promise.all([
        callAs(base, ADMIN, 'POST', `posts/${raced}/approval/skip`, { revision: at, statusId: t.statusId(STEP_2), reason: 'x' }),
        callAs(base, CONTENT_MANAGER, 'POST', `posts/${raced}/approval/decision`, { roundId: approval.round.id, step: 0, decision: 'APPROVED' }),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await t.get(ADMIN, raced)).status.name, STEP_2);
      assert.equal(await prisma.roundReviewer.count({ where: { roundId: approval.round.id, step: 1 } }), 2);
    }

    // 21. Override into a chosen status
    const readyList = (await t.call(201, ADMIN, 'POST', 'statuses', { group: 'READY', name: 'Ready soon', color: '#0891b2' })).statuses;
    const soon = readyList.find((s: any) => s.name === 'Ready soon').id;
    const overrideInto = async (status: number, statusId: string) =>
      t.call(status, ADMIN, 'POST', `posts/${lonely}/approval/override`, { revision: await rev(lonely), reason: 'x', statusId });
    await overrideInto(400, t.statusId('Draft'));
    await overrideInto(400, legal);
    await overrideInto(400, 'gone');
    assert.equal(await openRounds(lonely), 1);
    const chosen = (await overrideInto(200, soon)).post;
    assert.deepEqual([chosen.status.id, chosen.approval.state], [soon, 'APPROVED_WITHOUT_REVIEW']);

    // Deleting a post takes its rounds along
    await t.call(200, TEAM_MEMBER, 'POST', `posts/${stored.id}/archive`);
    await t.call(204, TEAM_MEMBER, 'DELETE', `posts/${stored.id}`);
    assert.equal(await prisma.approvalRound.count({ where: { postId: stored.id } }), 0);
  } finally {
    await t.stop();
  }
});
