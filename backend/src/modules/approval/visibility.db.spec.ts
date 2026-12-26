import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { mail, named, role, runSpec, startApprovalTest, STEP_2 } from './testing';

/** What a client sees of the team's work. */
runSpec('visibility.db.spec', async () => {
  const t = await startApprovalTest();
  const { ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT, OWNER } = t.users;
  const CM = role('CONTENT_MANAGER');
  try {
    const hidden = await t.makePost(TEAM_MEMBER, 'Internal');
    assert.deepEqual((await t.call(200, CLIENT, 'GET', 'posts')).items, []);
    await t.call(404, CLIENT, 'GET', `posts/${hidden.id}`);
    await t.call(404, CLIENT, 'GET', `posts/${hidden.id}/comments`);
    await t.call(403, CLIENT, 'GET', `posts/${hidden.id}/versions`);
    await t.call(403, CLIENT, 'GET', `posts/${hidden.id}/events`);
    await t.call(404, CLIENT, 'POST', `posts/${hidden.id}/approval/decision`, { roundId: 'x', step: 0, decision: 'APPROVED' });
    const options = await t.call(200, CLIENT, 'GET', 'posts/options');
    assert.deepEqual([options.authors, options.profiles, options.statuses.length], [[], [], 5]);

    const post = await t.makePost(TEAM_MEMBER, 'For the client');
    const { id } = post;
    const comment = async (user: typeof CLIENT, text: string, status = 201, parentId?: string) =>
      (await t.call(status, user, 'POST', `posts/${id}/comments`, { text, parentId })).comments;
    const texts = async (user: typeof CLIENT) =>
      (await t.call(200, user, 'GET', `posts/${id}/comments`)).comments.map((c: any) => c.text);

    await comment(ADMIN, 'before');
    await t.request(TEAM_MEMBER, id, [CM], [role('CLIENT'), mail(`eva-${t.workspaceId}@out.test`)]);
    const internal = (await comment(ADMIN, 'internal')).at(-1);
    await t.call(404, CLIENT, 'GET', `posts/${id}`);
    await t.decide(CONTENT_MANAGER, id, 'APPROVED', 'internal approval note');
    await comment(ADMIN, 'to the client');
    await comment(ADMIN, 'internal, later', 201, internal.id);

    // In their step
    assert.deepEqual((await t.call(200, CLIENT, 'GET', 'posts')).items.map((i: any) => [i.id, i.commentCount]), [[id, 1]]);
    const seen = await t.get(CLIENT, id);
    assert.deepEqual([seen.planItem, seen.qualityReview, seen.generationRunId, seen.canEdit], [null, null, null, false]);
    assert.equal(seen.approval.round.steps.length, 1);
    assert.equal(seen.approval.round.steps[0].name, STEP_2);
    assert.deepEqual(seen.approval.round.steps[0].reviewers.map((r: any) => r.email), [CLIENT.email]);
    assert.ok(!JSON.stringify(seen.approval).includes('eva-'));
    assert.deepEqual(await texts(CLIENT), ['to the client']);
    assert.equal((await texts(TEAM_MEMBER)).length, 5);
    await comment(CLIENT, 'x', 400, internal.id);
    const mine = (await comment(CLIENT, 'from the client')).at(-1);

    // Only reading
    await t.call(403, CLIENT, 'PATCH', `posts/${id}`, { revision: seen.revision, text: 'x' });
    await t.call(403, CLIENT, 'POST', `posts/${id}/archive`);
    await t.call(403, CLIENT, 'POST', 'posts', {});
    await t.call(403, CLIENT, 'POST', 'uploads', {});
    for (const action of ['request', 'edit', 'override', 'reviewers/x/remind']) {
      await t.call(403, CLIENT, 'POST', `posts/${id}/approval/${action}`, {});
    }

    // After the round
    await t.call(200, TEAM_MEMBER, 'POST', `posts/${id}/approval/edit`, { revision: seen.revision });
    await comment(CLIENT, 'too late', 403);
    await comment(TEAM_MEMBER, 'an answer', 201, mine.id);
    await comment(TEAM_MEMBER, 'internal again');
    assert.deepEqual(await texts(CLIENT), ['to the client', 'from the client', 'an answer']);

    // A new round whose first step is internal: the client learns nothing of it
    await t.request(TEAM_MEMBER, id, [named(ADMIN)], [role('CLIENT')]);
    assert.equal((await t.get(CLIENT, id)).approval.round, null);
    assert.equal((await t.get(CLIENT, id)).approval.mine, null);
    assert.equal((await t.call(200, CLIENT, 'GET', 'posts')).items[0].approval, null);

    // A post for a profile that the client connected
    const profile = await prisma.linkedInConnection.create({
      data: { workspaceId: t.workspaceId, connectedByUserId: CLIENT.id, linkedinSub: `sub-${t.workspaceId}`, accessToken: 'x' },
    });
    await t.call(200, TEAM_MEMBER, 'PATCH', `posts/${hidden.id}`, { revision: 1, profileId: profile.id });
    await t.call(201, OWNER, 'POST', `posts/${hidden.id}/comments`, { text: 'internal' });
    assert.equal((await t.get(CLIENT, hidden.id)).text, 'Internal');
    assert.deepEqual((await t.call(200, CLIENT, 'GET', `posts/${hidden.id}/comments`)).comments, []);
    assert.equal((await t.call(200, CLIENT, 'GET', 'posts')).items.length, 2);
  } finally {
    await t.stop();
  }
});
