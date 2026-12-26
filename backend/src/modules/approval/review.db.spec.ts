import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { createReviewLink } from './reviewLinks';
import { mail, named, role, runSpec, startApprovalTest } from './testing';

/** Everything the server writes while this runs, to look for tokens. */
const written: string[] = [];
for (const stream of [process.stdout, process.stderr]) {
  const write = stream.write.bind(stream);
  (stream as any).write = (chunk: any, ...rest: any[]) => {
    written.push(String(chunk));
    return (write as any)(chunk, ...rest);
  };
}

runSpec('review.db.spec', async () => {
  const t = await startApprovalTest();
  const { ADMIN, CONTENT_MANAGER, TEAM_MEMBER } = t.users;
  const eva = `eva-${t.workspaceId}@out.test`;
  const tokens: string[] = [];
  // The limit is per address; behind one proxy every call can come from another one
  let caller = 0;
  const call = async (status: number, token: string | null, method = 'GET', route = '', body?: object): Promise<any> => {
    const res = await fetch(`${t.api}/review${route}`, {
      method,
      headers: { ...(token === null ? {} : { 'x-review-token': token }), 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    caller += 1;
    const text = await res.text();
    assert.equal(res.status, status, text);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return JSON.parse(text);
  };
  const linkFor = async (postId: string, email: string) => {
    const reviewer = await prisma.roundReviewer.findFirstOrThrow({
      where: { email, round: { postId } }, orderBy: { createdAt: 'desc' },
    });
    const token = (await createReviewLink(reviewer.id)).split('/').pop()!;
    tokens.push(token);
    return token;
  };
  const revision = async (id: string) => (await t.get(ADMIN, id)).revision;
  const edit = async (id: string) =>
    t.call(200, TEAM_MEMBER, 'POST', `posts/${id}/approval/edit`, { revision: await revision(id) });
  try {
    const { id } = await t.makePost(TEAM_MEMBER, 'The sent text');
    await t.request(TEAM_MEMBER, id, [named(CONTENT_MANAGER)], [mail(eva)], { note: 'Hello Eva' });
    await t.call(201, ADMIN, 'POST', `posts/${id}/comments`, { text: 'an internal remark' });
    await t.decide(CONTENT_MANAGER, id, 'APPROVED');
    const token = await linkFor(id, eva);
    const eventCount = () => prisma.postEvent.count({ where: { postId: id } });
    const before = await eventCount();

    // Reading decides nothing, however often a mail program does it
    for (let i = 0; i < 20; i += 1) await call(200, token);
    assert.equal(await eventCount(), before);
    const { review } = await call(200, token);
    assert.equal(review.decision, null);
    assert.deepEqual(Object.keys(review).sort(), ['comments', 'decision', 'dueAt', 'note', 'post', 'requestedBy', 'sentTo']);
    assert.deepEqual(Object.keys(review.post).sort(), ['authorImageUrl', 'authorName', 'media', 'mediaTitle', 'text']);
    assert.equal(review.post.text, 'The sent text');
    assert.equal(review.sentTo, eva);
    const json = JSON.stringify(review);
    for (const secret of ['Safety test', 'internal remark', 'Client review', t.workspaceId.concat('@'), id]) {
      assert.ok(!json.replaceAll(eva, '').includes(secret), secret);
    }

    // Comment, then approve
    const talked = (await call(201, token, 'POST', '/comments', { text: 'A question' })).review;
    assert.deepEqual(talked.comments.map((c: any) => [c.author, c.text, c.mine]), [['You', 'A question', true]]);
    const told = await prisma.notification.findFirstOrThrow({ where: { userId: TEAM_MEMBER.id, type: 'POST_COMMENT' }, orderBy: { createdAt: 'desc' } });
    assert.equal((told.data as any).actorName, eva);
    await call(400, token, 'POST', '/decision', { decision: 'CHANGES_REQUESTED', comment: ' ' });
    await call(400, token, 'POST', '/decision', { decision: 'MAYBE' });
    assert.equal((await call(200, token, 'POST', '/decision', { decision: 'APPROVED' })).review.decision, 'APPROVED');
    assert.equal((await t.get(ADMIN, id)).status.name, 'Approved');
    const event = await prisma.postEvent.findFirstOrThrow({ where: { postId: id, type: 'STEP_APPROVED' }, orderBy: { createdAt: 'desc' } });
    assert.equal(event.actorId, null);
    assert.equal((event.data as any).linkEmail, eva);
    assert.match((await call(410, token, 'POST', '/decision', { decision: 'APPROVED' })).error, /approved/);
    await call(410, token);
    await call(410, token, 'POST', '/comments', { text: 'late' });

    // Old links, in a new round
    await edit(id);
    await t.request(TEAM_MEMBER, id, [mail(eva)], [role('CLIENT')]);
    await call(410, token);
    const fresh = await linkFor(id, eva);
    await call(200, fresh);
    await prisma.reviewLink.updateMany({ where: { reviewer: { round: { postId: id } } }, data: { expiresAt: new Date(0) } });
    assert.match((await call(410, fresh)).error, /14 days/);
    const third = await linkFor(id, eva);
    await edit(id);
    assert.match((await call(410, third, 'POST', '/decision', { decision: 'APPROVED' })).error, /changing/);
    assert.equal((await t.get(ADMIN, id)).status.name, 'Draft');

    // Changes by link; and a member's link, which ends with their membership
    await t.request(TEAM_MEMBER, id, [mail(eva), named(CONTENT_MANAGER)], [role('CLIENT')]);
    const [outside, member] = [await linkFor(id, eva), await linkFor(id, CONTENT_MANAGER.email)];
    await prisma.workspaceMember.updateMany({ where: { userId: CONTENT_MANAGER.id }, data: { state: 'INACTIVE' } });
    await call(410, member);
    await prisma.workspaceMember.updateMany({ where: { userId: CONTENT_MANAGER.id }, data: { state: 'ACTIVE' } });
    await call(200, member, 'POST', '/decision', { decision: 'APPROVED' });
    assert.equal((await call(200, member)).review.decision, 'APPROVED');
    await call(400, member, 'POST', '/decision', { decision: 'CHANGES_REQUESTED', comment: 'No' });
    await call(200, outside, 'POST', '/decision', { decision: 'CHANGES_REQUESTED', comment: 'Other picture' });
    const back = await t.get(ADMIN, id);
    assert.deepEqual([back.status.name, back.approval.round.changes.by, back.approval.round.changes.comment], ['Draft', eva, 'Other picture']);

    // No token, a wrong one, a very long one
    await call(404, null);
    await call(404, 'f'.repeat(64));
    await call(404, 'x'.repeat(10_000));

    // The address counts, not what the caller says about it
    let last = 0;
    for (let i = 0; i < 61 - (caller % 61) + 61 && last !== 429; i += 1) {
      last = (await fetch(`${t.api}/review`, { headers: { 'x-forwarded-for': `10.0.0.${i}` } })).status;
    }
    assert.equal(last, 429);
    const log = written.join('');
    assert.ok(log.includes('/api/review'), 'the requests are in the log');
    for (const secret of tokens) assert.ok(!log.includes(secret));
  } finally {
    await t.stop();
  }
});
