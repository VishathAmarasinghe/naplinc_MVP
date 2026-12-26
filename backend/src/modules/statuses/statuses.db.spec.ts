import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { callAs, createTestWorkspace } from '../../shared/testing/localDb';
import { named, role, runSpec, startApprovalTest, STEP_1, STEP_2 } from '../approval/testing';

const CM = role('CONTENT_MANAGER');
const COLOR = '#0891b2';
const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** For a race: one starts up to 30 ms before the other, first the one, then the other, so that both can win. */
const race = <A, B>(i: number, one: () => Promise<A>, two: () => Promise<B>) =>
  Promise.all([later(Math.max(0, 10 - i) * 3).then(one), later(Math.max(0, i - 10) * 3).then(two)]);

runSpec('statuses.db.spec', async () => {
  const t = await startApprovalTest();
  const other = await createTestWorkspace(['OWNER']);
  const { OWNER, ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT } = t.users;
  const list = async () => (await t.call(200, ADMIN, 'GET', 'statuses')).statuses as any[];
  const names = async () => (await list()).map((status) => status.name);
  const idOf = async (name: string) => (await list()).find((status) => status.name === name.trim()).id as string;
  const add = async (name: string, group = 'PREPARING') => {
    const { statuses } = await t.call(201, ADMIN, 'POST', 'statuses', { group, name, color: COLOR });
    return statuses.find((status: any) => status.name === name.trim()).id as string;
  };
  const remove = (status: number, id: string, moveTo?: string, user = ADMIN) =>
    t.call(status, user, 'DELETE', `statuses/${id}${moveTo ? `?moveTo=${moveTo}` : ''}`);
  /** For races: the bare answer. */
  const raw = (user: typeof ADMIN, method: string, route: string, body?: object) =>
    callAs(`${t.api}/workspaces/${t.workspaceId}`, user, method, route, body);

  try {
    // 1. Add, rename, recolour, order
    assert.deepEqual(await names(), ['Draft', STEP_1, STEP_2, 'Approved', 'Published']);
    const ideas = await add(' Ideas ');
    const legal = await add('Legal', 'REVIEW');
    assert.deepEqual(await names(), ['Draft', 'Ideas', STEP_1, STEP_2, 'Legal', 'Approved', 'Published']);
    await t.call(200, ADMIN, 'PATCH', `statuses/${ideas}`, { name: 'Raw ideas', color: '#DB2777' });
    const renamed = (await list())[1];
    assert.deepEqual([renamed.name, renamed.color, renamed.posts, renamed.inOpenReview], ['Raw ideas', '#DB2777', 0, false]);
    await t.call(200, OWNER, 'PUT', 'statuses/order', {
      group: 'REVIEW',
      statusIds: [t.statusId(STEP_1), legal, t.statusId(STEP_2)],
    });
    const sequences = await prisma.postStatus.findMany({ where: { workspaceId: t.workspaceId }, orderBy: { sequence: 'asc' } });
    assert.deepEqual(sequences.map((s) => s.sequence), [0, 1, 2, 3, 4, 5, 6]);
    const review = [STEP_1, 'Legal', STEP_2];
    const { settings } = await t.call(200, ADMIN, 'GET', 'approval-settings');
    assert.deepEqual(settings.steps.map((s: any) => s.name), review);
    const draft = await t.makePost(TEAM_MEMBER);
    const { proposal } = await t.call(200, TEAM_MEMBER, 'GET', `posts/${draft.id}/approval/proposal`);
    assert.deepEqual(proposal.steps.map((s: any) => s.name), review);

    // 2. Who may
    for (const user of [CONTENT_MANAGER, TEAM_MEMBER]) {
      await t.call(200, user, 'GET', 'statuses');
      await t.call(403, user, 'POST', 'statuses', { group: 'READY', name: 'X', color: COLOR });
      await t.call(403, user, 'PATCH', `statuses/${ideas}`, { name: 'X' });
      await t.call(403, user, 'PUT', 'statuses/order', { group: 'READY', statusIds: [t.statusId('Approved')] });
      await remove(403, ideas, undefined, user);
    }
    await t.call(403, CLIENT, 'GET', 'statuses');

    // 9. Another workspace
    const foreign = await callAs(`${t.api}/workspaces/${other.workspaceId}`, other.users.OWNER, 'GET', 'statuses');
    const [foreignId] = ((await foreign.json()) as any).statuses.map((status: any) => status.id);
    await t.call(404, ADMIN, 'PATCH', `statuses/${foreignId}`, { name: 'Mine' });
    await remove(404, foreignId);
    assert.equal((await callAs(`${t.api}/workspaces/${other.workspaceId}`, ADMIN, 'GET', 'statuses')).status, 403);

    // 3. Refusals
    const refused = async (message: RegExp, method: string, route: string, body?: object) =>
      assert.match((await t.call(400, ADMIN, method, route, body)).error, message);
    await refused(/already/, 'POST', 'statuses', { group: 'PREPARING', name: 'dRAFT', color: COLOR });
    await refused(/only one/, 'POST', 'statuses', { group: 'PUBLISHED', name: 'Live', color: COLOR });
    await refused(/name/, 'POST', 'statuses', { group: 'READY', name: ' ', color: COLOR });
    await refused(/colour/, 'POST', 'statuses', { group: 'READY', name: 'X', color: 'red' });
    await refused(/40/, 'PATCH', `statuses/${ideas}`, { name: 'x'.repeat(41) });
    await refused(/have changed/, 'PUT', 'statuses/order', { group: 'REVIEW', statusIds: [legal] });
    await refused(/at least one/, 'DELETE', `statuses/${t.statusId('Published')}`);
    await refused(/same group/, 'DELETE', `statuses/${ideas}?moveTo=${legal}`);
    await refused(/same group/, 'DELETE', `statuses/${ideas}?moveTo=${foreignId}`);
    for (let i = 0; i < 5; i += 1) await add(`Extra ${i}`, 'READY');
    await refused(/12/, 'POST', 'statuses', { group: 'READY', name: 'One more', color: COLOR });
    for (let i = 0; i < 5; i += 1) await remove(200, await idOf(`Extra ${i}`));

    // 4. Delete with posts: one plain, one approved, one archived
    const soon = await add('Soon', 'READY');
    const posts = [];
    for (let i = 0; i < 3; i += 1) posts.push(await t.makePost(TEAM_MEMBER, `Post ${i}`));
    for (const post of posts) {
      await t.call(200, TEAM_MEMBER, 'PATCH', `posts/${post.id}`, { revision: post.revision, statusId: soon });
    }
    await t.call(200, ADMIN, 'POST', `posts/${posts[1].id}/approval/override`, { revision: 2, reason: 'Urgent' });
    await t.call(200, ADMIN, 'POST', `posts/${posts[2].id}/archive`);
    const rows = () =>
      prisma.post.findMany({ where: { id: { in: posts.map((p) => p.id) } }, orderBy: { createdAt: 'asc' } });
    const before = await rows();
    assert.ok(before[1].approvedVersionId);
    await refused(/3 posts/, 'DELETE', `statuses/${soon}`);
    await remove(200, soon, t.statusId('Approved'));
    for (const [i, row] of (await rows()).entries()) {
      assert.deepEqual(row, { ...before[i], statusId: t.statusId('Approved'), revision: before[i].revision + 1 });
      const [event] = (await t.call(200, ADMIN, 'GET', `posts/${row.id}/events`)).events;
      assert.deepEqual([event.type, event.actor.id, event.data], ['STATUS_CHANGED', ADMIN.id, { from: 'Soon', to: 'Approved' }]);
    }

    // 5. A step of an open review. Its default approvers go with it
    await prisma.statusApprover.create({ data: { statusId: legal, kind: 'MEMBER', userId: ADMIN.id, sequence: 0 } });
    const revision = async (id: string) => (await t.get(ADMIN, id)).revision;
    const inReview = await t.makePost(TEAM_MEMBER);
    const steps = [t.statusId(STEP_1), legal, t.statusId(STEP_2)].map((statusId) => ({ statusId, approvers: [named(ADMIN)] }));
    await t.call(201, TEAM_MEMBER, 'POST', `posts/${inReview.id}/approval/request`, { revision: 1, steps });
    assert.deepEqual((await list()).filter((s) => s.inOpenReview).map((s) => s.name), review);
    const swapped = { group: 'REVIEW', statusIds: [t.statusId(STEP_1), t.statusId(STEP_2), legal] };
    await refused(/^1 post is in review/, 'DELETE', `statuses/${legal}?moveTo=${t.statusId(STEP_1)}`);
    await refused(/^1 post is in review/, 'PUT', 'statuses/order', swapped);
    await t.call(200, ADMIN, 'PATCH', `statuses/${legal}`, { name: 'Legal team' });
    assert.equal((await t.get(ADMIN, inReview.id)).approval.round.steps[1].name, 'Legal');
    await t.call(200, TEAM_MEMBER, 'POST', `posts/${inReview.id}/approval/edit`, { revision: await revision(inReview.id) });
    await t.call(200, ADMIN, 'PUT', 'statuses/order', swapped);
    await remove(200, legal);
    assert.equal(await prisma.statusApprover.count({ where: { statusId: legal } }), 0);

    // 6. A post is moved into a status while it is deleted
    const outcomes = new Set<string>();
    const mover = await t.makePost(TEAM_MEMBER);
    for (let i = 0; i < 20; i += 1) {
      const temporary = await add(`Temporary ${i}`);
      const body = { revision: await revision(mover.id), statusId: temporary };
      const [deleted, moved] = await race(
        i,
        () => raw(ADMIN, 'DELETE', `statuses/${temporary}?moveTo=${ideas}`),
        () => raw(TEAM_MEMBER, 'PATCH', `posts/${mover.id}`, body)
      );
      assert.equal(deleted.status, 200);
      assert.ok([200, 400].includes(moved.status), `${moved.status} ${await moved.text()}`);
      outcomes.add(String(moved.status));
      const { status } = await t.get(ADMIN, mover.id);
      assert.equal(status.id, moved.status === 200 ? ideas : t.statusId('Draft'));
      await t.call(200, TEAM_MEMBER, 'PATCH', `posts/${mover.id}`, {
        revision: await revision(mover.id),
        statusId: t.statusId('Draft'),
      });
    }
    assert.deepEqual([...outcomes].sort(), ['200', '400'], 'both orders were tried');

    // 7. The second review step is deleted while a request is sent
    const orders = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const second = await idOf(STEP_2);
      const post = await t.makePost(TEAM_MEMBER);
      const body = {
        revision: post.revision,
        steps: [t.statusId(STEP_1), second].map((statusId) => ({ statusId, approvers: [CM] })),
      };
      const [requested, deleted] = await race(
        i,
        () => raw(TEAM_MEMBER, 'POST', `posts/${post.id}/approval/request`, body),
        () => raw(ADMIN, 'DELETE', `statuses/${second}`)
      );
      orders.add(`${requested.status}/${deleted.status}`);
      if (requested.status === 201) {
        assert.equal(deleted.status, 400);
        assert.match(((await deleted.json()) as any).error, /in review/);
        const after = await t.get(ADMIN, post.id);
        assert.equal(after.approval.round.steps.length, 2);
        await t.call(200, TEAM_MEMBER, 'POST', `posts/${post.id}/approval/edit`, { revision: after.revision });
      } else {
        assert.deepEqual([requested.status, deleted.status], [400, 200]);
        assert.match(((await requested.json()) as any).error, /The review steps have changed/);
        await add(STEP_2, 'REVIEW');
      }
    }
    assert.deepEqual([...orders].sort(), ['201/400', '400/200'], 'both orders were tried');

    // 8. Two people delete the last two statuses of a group
    for (let i = 0; i < 10; i += 1) {
      const pair = [await idOf('Approved'), await add('Second ready', 'READY')];
      const results = await Promise.all([
        raw(ADMIN, 'DELETE', `statuses/${pair[0]}?moveTo=${pair[1]}`),
        raw(OWNER, 'DELETE', `statuses/${pair[1]}?moveTo=${pair[0]}`),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
      const ready = (await list()).filter((status) => status.group === 'READY');
      assert.equal(ready.length, 1);
      await t.call(200, ADMIN, 'PATCH', `statuses/${ready[0].id}`, { name: 'Approved' });
    }
  } finally {
    await t.stop();
    await other.remove();
  }
});
