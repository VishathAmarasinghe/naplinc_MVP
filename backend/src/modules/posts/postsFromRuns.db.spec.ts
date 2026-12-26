import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { PostGenerationRunStatus } from '@prisma/client';
import app from '../../app';
import prisma from '../../shared/database/prisma';
import { assertLocalServices, callAs, createTestWorkspace, type TestUser } from '../../shared/testing/localDb';

async function main() {
  assertLocalServices();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/workspaces`;
  const own = await createTestWorkspace(['ADMIN', 'TEAM_MEMBER']);
  const { workspaceId } = own;
  const { ADMIN, TEAM_MEMBER } = own.users;

  const call = async (status: number, user: TestUser, method: string, route: string, body?: object): Promise<any> => {
    const res = await callAs(base, user, method, `${workspaceId}/${route}`, body);
    const text = await res.text();
    assert.equal(res.status, status, `${user.email} ${method} ${route}: ${text}`);
    return text ? JSON.parse(text) : null;
  };
  const makeRun = (intake: object = {}, status: PostGenerationRunStatus = 'COMPLETED', text = 'AI text') =>
    prisma.postGenerationRun.create({
      data: {
        workspaceId,
        userId: TEAM_MEMBER.id,
        status,
        intake,
        final: status === 'COMPLETED' ? { postText: text } : undefined,
        validation: { ok: false, issues: ['Too short.'] },
      },
    });
  const openRun = (status: number, runId: string, extra: object = {}, user = TEAM_MEMBER) =>
    call(status, user, 'POST', 'posts/from-run', { runId, ...extra });

  try {
    // One post per run
    const run = await makeRun();
    const first = await openRun(200, run.id, { text: '𝗔𝗜 text' });
    assert.equal(first.created, true);
    assert.equal(first.post.text, '𝗔𝗜 text');
    assert.equal(first.post.origin, 'GENERATION');
    assert.equal(first.post.generationRunId, run.id);
    assert.deepEqual(first.post.generationIssues, ['Too short.']);
    const edited = await call(200, TEAM_MEMBER, 'PATCH', `posts/${first.post.id}`, { revision: 0, text: 'Mine' });
    assert.deepEqual(edited.post.generationIssues, []);
    const again = await openRun(200, run.id, { text: '𝗔𝗜 text' });
    assert.equal(again.created, false);
    assert.equal(again.post.id, first.post.id);
    assert.equal(again.post.text, 'Mine');

    const twice = await makeRun();
    const both = await Promise.all([openRun(200, twice.id), openRun(200, twice.id)]);
    assert.equal(both[0].post.id, both[1].post.id);
    assert.equal(both[0].post.text, 'AI text');
    assert.equal(await prisma.post.count({ where: { generationRunId: twice.id } }), 1);

    // Runs that cannot be opened
    await openRun(400, (await makeRun({}, 'RUNNING')).id);
    await openRun(400, (await makeRun({}, 'FAILED')).id);
    await openRun(404, 'none');
    await openRun(404, (await makeRun()).id, {}, ADMIN);
    assert.equal((await openRun(200, run.id, {}, ADMIN)).post.id, first.post.id, 'once made, everyone can open it');

    // Origin and session
    const chat = await prisma.ideationChatSession.create({ data: { workspaceId, userId: TEAM_MEMBER.id } });
    const chatRun = await makeRun({ source: 'ideation_chat', ideationChatSessionId: chat.id });
    const fromChat = await openRun(200, chatRun.id);
    assert.equal(fromChat.post.origin, 'GENERATION');
    assert.equal(fromChat.post.ideationSessionId, chat.id);
    assert.equal((await openRun(200, chatRun.id, {}, ADMIN)).post.ideationSessionId, null);
    assert.equal((await openRun(200, (await makeRun({ source: 'ghostwriter' })).id)).post.origin, 'GENERATION');
    const repurpose = await prisma.contentRepurposeSession.create({ data: { workspaceId, userId: TEAM_MEMBER.id } });
    const repurposed = await openRun(
      200,
      (
        await makeRun({
          source: 'content_repurpose_documents',
          templateFields: { contentRepurposeSessionId: repurpose.id },
        })
      ).id
    );
    assert.equal(repurposed.post.origin, 'REPURPOSE');
    const stored = await prisma.post.findUniqueOrThrow({ where: { id: repurposed.post.id } });
    assert.equal(stored.repurposeSessionId, repurpose.id);
    const gone = await makeRun({
      source: 'content_repurpose_web',
      templateFields: { contentRepurposeSessionId: 'deleted' },
    });
    assert.equal((await openRun(200, gone.id)).post.origin, 'REPURPOSE');

    // Plan items
    const plan = await prisma.contentPlan.create({
      data: {
        workspaceId,
        createdById: TEAM_MEMBER.id,
        topic: 'Topic',
        goal: 'Goal',
        postCount: 3,
        items: {
          create: ['One', 'Two', 'Three'].map((title, sequence) => ({ title, sequence, description: `About ${title}` })),
        },
      },
      include: { items: { orderBy: { sequence: 'asc' } } },
    });
    const [one, two, three] = plan.items;
    const byHand = await call(201, TEAM_MEMBER, 'POST', 'posts', { planItemId: one.id });
    assert.equal(byHand.post.origin, 'PLAN_ITEM');
    assert.deepEqual(byHand.post.planItem, { id: one.id, title: 'One', description: 'About One' });
    const sameItem = await call(200, ADMIN, 'POST', 'posts', { planItemId: one.id });
    assert.equal(sameItem.post.id, byHand.post.id);
    const atOnce = await Promise.all(
      [1, 2].map(() => callAs(base, TEAM_MEMBER, 'POST', `${workspaceId}/posts`, { planItemId: three.id }))
    );
    const ids = await Promise.all(atOnce.map(async (res) => ((await res.json()) as any).post.id));
    assert.equal(ids[0], ids[1]);
    await call(404, TEAM_MEMBER, 'POST', 'posts', { planItemId: 'none' });

    const withItem = await openRun(200, (await makeRun()).id, { planItemId: two.id });
    assert.equal(withItem.post.origin, 'PLAN_ITEM');
    assert.equal(withItem.post.planItem.id, two.id);
    const taken = await openRun(200, (await makeRun()).id, { planItemId: two.id });
    assert.equal(taken.created, true, 'the text is not lost when the item already has a post');
    assert.equal(taken.post.planItem, null);

    const planPost = (title: string) => ({ title, type: 'text', angle: '', goal: '', hook: '', cta: '', why_this_format: '' });
    const savePlan = (titles: string[]) =>
      call(200, TEAM_MEMBER, 'PATCH', `content-plans/${plan.id}/manual`, {
        topic: 'Topic',
        goal: 'Goal',
        posts: titles.map(planPost),
      });
    const linked = (id: string) => call(200, TEAM_MEMBER, 'GET', `posts/${id}`).then((r) => r.post.planItem);
    await savePlan(['One new', 'Two', 'Three']);
    assert.equal((await linked(byHand.post.id)).title, 'One new');
    const shown = await call(200, TEAM_MEMBER, 'GET', `content-plans/${plan.id}`);
    const shownItems = (shown.plan ?? shown).items;
    assert.deepEqual(shownItems[0].post, { id: byHand.post.id, statusName: 'Draft', statusGroup: 'PREPARING' });
    await savePlan(['Two', 'Three', 'Four']);
    assert.equal((await linked(withItem.post.id)).title, 'Two');
    await savePlan(['Three']);
    assert.equal(await linked(withItem.post.id), null);
    assert.equal((await linked(ids[0])).title, 'Three');

    // The score needs a text, and the right to edit; both are checked before the AI is asked
    await call(400, TEAM_MEMBER, 'POST', `posts/${byHand.post.id}/quality-review`, { postText: ' ' });
    await call(400, TEAM_MEMBER, 'POST', `posts/${byHand.post.id}/quality-review/remediate`, {
      postText: 'Hi',
      metricId: 'nonsense',
      improvements: [],
    });
    const admins = await call(201, ADMIN, 'POST', 'posts', {});
    await call(403, TEAM_MEMBER, 'POST', `posts/${admins.post.id}/quality-review`, { postText: 'Hi' });
  } finally {
    await own.remove();
    server.close();
  }
}

main()
  .then(() => {
    console.log('postsFromRuns.db.spec: ok');
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
