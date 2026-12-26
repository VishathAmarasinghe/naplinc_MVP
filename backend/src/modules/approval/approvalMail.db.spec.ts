import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { transporter } from '../../shared/mail';
import { sha256 } from '../../shared/security/secrets';
import { countMails, eventually, readLatestMail } from '../../shared/testing/localDb';
import { mail, named, role, runSpec, startApprovalTest } from './testing';

const tokenIn = (html: string) => html.match(/\/review\/([0-9a-f]{64})/)![1];

runSpec('approvalMail.db.spec', async () => {
  const t = await startApprovalTest();
  const { ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT } = t.users;
  const { client2 } = t;
  const eva = `eva-${t.workspaceId}@out.test`;
  const real = transporter.sendMail;
  const unread = async (userId: string) => prisma.notification.findMany({ where: { userId, readAt: null } });
  const reviewer = async (id: string, email: string) =>
    (await t.get(TEAM_MEMBER, id)).approval.round.steps.flatMap((s: any) => s.reviewers).find((r: any) => r.email === email);
  try {
    // Everyone who was asked gets a link of their own
    const { id } = await t.makePost(TEAM_MEMBER, 'Read me <b>');
    await t.request(TEAM_MEMBER, id, [named(CONTENT_MANAGER), mail(eva)], [role('CLIENT')], { note: 'Soon, please' });
    await eventually('two requests', async () =>
      (await countMails(eva)) === 1 && (await countMails(CONTENT_MANAGER.email)) === 1);
    const [first, other] = [await readLatestMail(eva), await readLatestMail(CONTENT_MANAGER.email)];
    assert.ok(first.includes('Soon, please') && first.includes('Read me &lt;b&gt;'));
    const token = tokenIn(first);
    assert.notEqual(token, tokenIn(other));
    await eventually('state sent', async () => (await reviewer(id, eva)).mail === 'SENT');
    const links = await prisma.reviewLink.findMany({ where: { reviewer: { round: { postId: id } } } });
    assert.equal(links.length, 2);
    assert.ok(links.some((link) => link.tokenHash === sha256(token)));
    assert.ok(!JSON.stringify(links).includes(token));
    assert.deepEqual((await unread(CONTENT_MANAGER.id)).map((n) => n.type), ['APPROVAL_REQUESTED']);
    assert.equal(await countMails(TEAM_MEMBER.email), 0);

    // Send again: a new link, the first one still works; not twice within a minute
    const again = async (status: number, email = eva, user = TEAM_MEMBER) =>
      t.call(status, user, 'POST', `posts/${id}/approval/reviewers/${(await reviewer(id, email)).id}/remind`);
    await again(400);
    const minutesAgo = (n: number) => prisma.roundReviewer.updateMany({
      where: { round: { postId: id } }, data: { mailedAt: new Date(Date.now() - n * 60_000) } });
    await minutesAgo(2);
    await again(403, eva, CLIENT);
    await again(200);
    assert.equal(await countMails(eva), 2);
    const second = await readLatestMail(eva);
    assert.match(second, /Reminder/);
    assert.notEqual(tokenIn(second), token);
    const read = (value: string) => fetch(`${t.api}/review`, { headers: { 'x-review-token': value } });
    assert.deepEqual([(await read(token)).status, (await read(tokenIn(second))).status], [200, 200]);

    // Edit tells the present step only
    await t.call(200, TEAM_MEMBER, 'POST', `posts/${id}/approval/edit`, { revision: (await t.get(ADMIN, id)).revision });
    await eventually('cancelled', async () => (await countMails(eva)) === 3 && (await countMails(CONTENT_MANAGER.email)) === 2);
    const cancelled = await readLatestMail(eva);
    assert.match(cancelled, /no longer needed/);
    assert.ok(!cancelled.includes('/review/'));
    assert.equal(await countMails(CLIENT.email), 0);

    // The last approval tells the author; the emails of step 2 go out once although two approve at once
    await t.request(TEAM_MEMBER, id, [named(CONTENT_MANAGER), named(ADMIN)], [role('CLIENT')]);
    await Promise.all([t.decide(CONTENT_MANAGER, id, 'APPROVED'), t.decide(ADMIN, id, 'APPROVED')]);
    await eventually('step 2', async () => (await countMails(CLIENT.email)) >= 1 && (await countMails(client2.email)) >= 1);
    await t.decide(client2, id, 'APPROVED');
    await eventually('author told', async () => (await countMails(TEAM_MEMBER.email)) === 1);
    assert.match(await readLatestMail(TEAM_MEMBER.email), /Your post is approved/);
    assert.deepEqual([await countMails(CLIENT.email), await countMails(client2.email)], [1, 1]);
    assert.deepEqual((await unread(TEAM_MEMBER.id)).map((n) => n.type), ['POST_APPROVED']);

    // Changes: the comment is in the email, and there is no second one about "a new comment"
    const { id: next } = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, next, [named(ADMIN)], [role('CLIENT')]);
    await t.decide(ADMIN, next, 'CHANGES_REQUESTED', 'Shorter <i>');
    await eventually('changes', async () => (await countMails(TEAM_MEMBER.email)) === 2);
    assert.ok((await readLatestMail(TEAM_MEMBER.email)).includes('Shorter &lt;i&gt;'));

    // The mail server is down: the request stands, the writer sees it, and may try again at once
    const logged: string[] = [];
    const { error } = console;
    console.error = (...parts: unknown[]) => void logged.push(parts.join(' '));
    (transporter as any).sendMail = () => Promise.reject(new Error('mail host unreachable (test)'));
    await t.request(TEAM_MEMBER, next, [mail(`down-${eva}`)], [role('CLIENT')]);
    await eventually('state failed', async () => (await reviewer(next, `down-${eva}`)).mail === 'FAILED');
    const failed = await reviewer(next, `down-${eva}`);
    const retry = (status: number) => t.call(status, TEAM_MEMBER, 'POST', `posts/${next}/approval/reviewers/${failed.id}/remind`);
    await retry(502);
    (transporter as any).sendMail = real;
    console.error = error;
    assert.ok(logged.length >= 2 && !logged.some((line) => /[0-9a-f]{64}/.test(line)), 'no token in the log');
    const sent = await retry(200);
    assert.equal(sent.post.approval.round.steps[0].reviewers[0].mail, 'SENT');
    assert.match(await readLatestMail(`down-${eva}`), /A post waits for your review/, 'the request, not a reminder');
    await retry(400);
  } finally {
    (transporter as any).sendMail = real;
    await t.stop();
  }
});
