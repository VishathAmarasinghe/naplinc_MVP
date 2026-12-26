import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import app from '../../app';
import prisma from '../../shared/database/prisma';
import { transporter } from '../../shared/mail';
import {
  assertLocalServices,
  callAs,
  createTestWorkspace,
  readLatestMail,
  type TestUser,
} from '../../shared/testing/localDb';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  assertLocalServices();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const own = await createTestWorkspace(['CONTENT_MANAGER', 'TEAM_MEMBER', 'CLIENT']);
  const { workspaceId } = own;
  const { OWNER, CONTENT_MANAGER, TEAM_MEMBER, CLIENT } = own.users;
  const bystander = await prisma.user.create({
    data: {
      email: `bystander-${workspaceId}@safety.test`,
      name: 'Bystander',
      memberships: { create: { workspaceId, role: 'TEAM_MEMBER' } },
    },
    select: { id: true, email: true },
  });

  const call = async (status: number, user: TestUser, method: string, route: string, body?: object): Promise<any> => {
    const res = await callAs(api, user, method, route, body);
    const text = await res.text();
    assert.equal(res.status, status, `${user.email} ${method} ${route}: ${text}`);
    return text ? JSON.parse(text) : null;
  };
  const posts = `workspaces/${workspaceId}/posts`;
  const unread = async (user: TestUser) => (await call(200, user, 'GET', 'notifications/unread-count')).count;

  // Every mail still goes to Mailpit; this only counts them
  const send = transporter.sendMail.bind(transporter);
  const mails: string[] = [];
  (transporter as any).sendMail = async (mail: any) => {
    const result = await send(mail);
    mails.push(mail.to.address);
    return result;
  };

  try {
    const { post } = await call(201, TEAM_MEMBER, 'POST', posts, {});
    const { post: otherPost } = await call(201, TEAM_MEMBER, 'POST', posts, {});
    const comments = `${posts}/${post.id}/comments`;

    // A comment tells the author, in the app and by email
    const { comments: afterFirst } = await call(201, CONTENT_MANAGER, 'POST', comments, { text: '<b>Hi</b>' });
    assert.equal(afterFirst.length, 1);
    assert.equal(afterFirst[0].author.id, CONTENT_MANAGER.id);
    assert.equal(await unread(TEAM_MEMBER), 1);
    // The email goes out in the background, and can take seconds on a busy machine
    for (let i = 0; i < 200 && !mails.length; i += 1) await wait(100);
    assert.deepEqual(mails, [TEAM_MEMBER.email]);
    const html = await readLatestMail(TEAM_MEMBER.email);
    assert.ok(html.includes('&lt;b&gt;Hi&lt;/b&gt;'), html);
    assert.ok(html.includes(`/posts/${post.id}?workspace=${workspaceId}`), html);

    // A second one before it is read: no second email
    await call(201, CONTENT_MANAGER, 'POST', comments, { text: 'Again' });
    assert.equal(await unread(TEAM_MEMBER), 2);
    await wait(500);
    assert.equal(mails.length, 1);

    // Nobody is told about their own comment
    await call(201, TEAM_MEMBER, 'POST', comments, { text: 'Thanks' });
    assert.equal(await unread(TEAM_MEMBER), 2);
    assert.equal(await unread(CONTENT_MANAGER), 0);

    // Threads have one level, inside one post
    const top = afterFirst[0].id;
    const { comments: withReply } = await call(201, TEAM_MEMBER, 'POST', comments, { text: 'Reply', parentId: top });
    const reply = withReply.find((c: any) => c.parentId === top);
    assert.equal(reply.text, 'Reply');
    await call(400, TEAM_MEMBER, 'POST', comments, { text: 'x', parentId: reply.id });
    await call(400, TEAM_MEMBER, 'POST', `${posts}/${otherPost.id}/comments`, { text: 'x', parentId: top });
    await call(400, TEAM_MEMBER, 'POST', comments, { text: '  ' });
    await call(400, TEAM_MEMBER, 'POST', comments, { text: 'x'.repeat(2001) });
    await call(404, CLIENT, 'POST', comments, { text: 'x' });
    await call(404, CLIENT, 'GET', comments);
    assert.equal((await call(200, TEAM_MEMBER, 'GET', `${posts}/${post.id}`)).post.revision, 0);

    // Solving
    await call(403, bystander, 'PATCH', `${comments}/${top}`, { resolved: true });
    await call(400, TEAM_MEMBER, 'PATCH', `${comments}/${reply.id}`, { resolved: true });
    const solved = await call(200, TEAM_MEMBER, 'PATCH', `${comments}/${top}`, { resolved: true });
    assert.ok(solved.comments.find((c: any) => c.id === top).resolvedAt);
    const reopened = await call(200, CONTENT_MANAGER, 'PATCH', `${comments}/${top}`, { resolved: false });
    assert.equal(reopened.comments.find((c: any) => c.id === top).resolvedAt, null);

    // The list, and reading only one's own
    const { notifications } = await call(200, TEAM_MEMBER, 'GET', 'notifications');
    assert.equal(notifications.length, 2);
    assert.equal(notifications[0].data.excerpt, 'Again', 'newest first');
    assert.equal(notifications[0].data.actorName, 'CONTENT_MANAGER');
    assert.equal(notifications[0].workspaceName, 'Safety test');
    assert.equal(notifications[0].postId, post.id);
    await call(200, CONTENT_MANAGER, 'POST', 'notifications/read', { ids: [notifications[0].id] });
    assert.equal(await unread(TEAM_MEMBER), 2);
    await call(200, TEAM_MEMBER, 'POST', 'notifications/read', { ids: [notifications[0].id] });
    assert.equal(await unread(TEAM_MEMBER), 1);
    await call(200, TEAM_MEMBER, 'POST', 'notifications/read', { all: true });
    assert.equal(await unread(TEAM_MEMBER), 0);
    await call(400, TEAM_MEMBER, 'POST', 'notifications/read', {});
    assert.equal((await fetch(`${api}/notifications`)).status, 401);

    // Opening the post by its link reads its notifications, so the next comment sends an email again
    await call(201, CONTENT_MANAGER, 'POST', `${posts}/${otherPost.id}/comments`, { text: 'Other post' });
    await call(201, CONTENT_MANAGER, 'POST', comments, { text: 'First' });
    for (let i = 0; i < 200 && mails.length < 3; i += 1) await wait(100);
    assert.equal(mails.length, 3);
    await call(200, CONTENT_MANAGER, 'POST', 'notifications/read', { postId: post.id });
    assert.equal(await unread(TEAM_MEMBER), 2);
    await call(200, TEAM_MEMBER, 'POST', 'notifications/read', { postId: post.id });
    assert.equal(await unread(TEAM_MEMBER), 1, 'the other post stays unread');
    await call(201, CONTENT_MANAGER, 'POST', comments, { text: 'Second' });
    for (let i = 0; i < 200 && mails.length < 4; i += 1) await wait(100);
    assert.equal(mails.length, 4);
    await call(200, TEAM_MEMBER, 'POST', 'notifications/read', { all: true });

    // Mail is down: the comment is saved
    (transporter as any).sendMail = () => Promise.reject(new Error('mail host unreachable (test)'));
    await call(201, OWNER, 'POST', comments, { text: 'No mail' });
    assert.equal(await unread(TEAM_MEMBER), 1);

    // Someone who left sees and gets nothing from this workspace
    await prisma.workspaceMember.updateMany({
      where: { workspaceId, userId: TEAM_MEMBER.id },
      data: { state: 'INACTIVE' },
    });
    assert.equal(await unread(TEAM_MEMBER), 0);
    assert.deepEqual((await call(200, TEAM_MEMBER, 'GET', 'notifications')).notifications, []);
    await call(201, OWNER, 'POST', comments, { text: 'After' });
    assert.equal(await prisma.notification.count({ where: { userId: TEAM_MEMBER.id } }), 6);

    // Archived posts are read-only
    await call(200, OWNER, 'POST', `${posts}/${otherPost.id}/archive`);
    await call(400, OWNER, 'POST', `${posts}/${otherPost.id}/comments`, { text: 'x' });
  } finally {
    await own.remove();
    await prisma.user.deleteMany({ where: { id: bystander.id } });
    server.close();
  }
}

main()
  .then(() => {
    console.log('notifications.db.spec: ok');
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
