import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import app from '../../app';
import prisma from '../../shared/database/prisma';
import {
  assertLocalServices,
  callAs,
  createTestAsset,
  createTestWorkspace,
  type TestUser,
} from '../../shared/testing/localDb';

async function main() {
  assertLocalServices();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/workspaces`;

  const own = await createTestWorkspace(['ADMIN', 'CONTENT_MANAGER', 'TEAM_MEMBER', 'CLIENT']);
  const other = await createTestWorkspace(['OWNER']);
  const secondWriter = await prisma.user.create({
    data: { email: `second-${own.workspaceId}@safety.test`, name: 'Second' },
    select: { id: true, email: true },
  });

  /** Calls a posts route and checks the status; answers the body. */
  const call = async (
    status: number,
    user: TestUser,
    method: string,
    route = '',
    body?: object,
    workspaceId = own.workspaceId
  ): Promise<any> => {
    const res = await callAs(base, user, method, `${workspaceId}/posts${route}`, body);
    const text = await res.text();
    assert.equal(res.status, status, `${user.email} ${method} ${route}: ${text}`);
    return text ? JSON.parse(text) : null;
  };
  const events = async (user: TestUser, id: string) => (await call(200, user, 'GET', `/${id}/events`)).events;

  try {
    await prisma.workspaceMember.create({
      data: { workspaceId: own.workspaceId, userId: secondWriter.id, role: 'TEAM_MEMBER' },
    });
    const { ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT } = own.users;

    // 1. Create; the four statuses are made once, also by two requests at once
    const [first, twin] = await Promise.all([
      call(201, TEAM_MEMBER, 'POST', '', {}),
      call(201, ADMIN, 'POST', '', {}),
    ]);
    const post = first.post;
    assert.equal(post.status.name, 'Draft');
    assert.equal(post.revision, 0);
    assert.equal(post.origin, 'MANUAL');
    assert.equal(post.author.id, TEAM_MEMBER.id);
    assert.equal(await prisma.postStatus.count({ where: { workspaceId: own.workspaceId } }), 4);
    const { statuses } = await call(200, TEAM_MEMBER, 'GET', '/options');
    const statusId = (name: string) => statuses.find((s: any) => s.name === name).id;

    // 2. An old revision is refused and answers the present post
    const saved = await call(200, TEAM_MEMBER, 'PATCH', `/${post.id}`, { revision: 0, text: 'A' });
    assert.equal(saved.post.revision, 1);
    const edited = async () => (await events(TEAM_MEMBER, post.id)).filter((e: any) => e.type === 'EDITED');
    assert.equal((await edited()).length, 1);
    const conflict = await call(409, TEAM_MEMBER, 'PATCH', `/${post.id}`, { revision: 0, text: 'B' });
    assert.equal(conflict.error, 'Conflict');
    assert.equal(conflict.post.text, 'A');
    assert.equal(conflict.post.revision, 1);

    // 3. Two saves at once
    const race = await Promise.all(
      ['C', 'D'].map((text) =>
        callAs(base, TEAM_MEMBER, 'PATCH', `${own.workspaceId}/posts/${post.id}`, { revision: 1, text })
      )
    );
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await edited()).length, 1, 'typing does not fill the history');

    // 4. Who may edit and see
    await call(403, secondWriter, 'PATCH', `/${post.id}`, { revision: 2, text: 'X' });
    await call(403, secondWriter, 'POST', `/${post.id}/archive`);
    assert.equal((await call(200, secondWriter, 'GET', `/${post.id}`)).post.canEdit, false);
    await call(200, CONTENT_MANAGER, 'PATCH', `/${post.id}`, { revision: 2, text: 'E' });
    assert.deepEqual(
      (await edited()).map((e: any) => e.actor.id).sort(),
      [TEAM_MEMBER.id, CONTENT_MANAGER.id].sort()
    );
    // Nothing was sent to the client yet: an empty list, and posts that do not exist for them
    await call(404, CLIENT, 'GET', `/${post.id}`);
    assert.deepEqual((await call(200, CLIENT, 'GET')).items, []);

    // 5. Other workspaces
    const stranger = other.users.OWNER;
    await call(403, stranger, 'GET', `/${post.id}`);
    await call(404, stranger, 'GET', `/${post.id}`, undefined, other.workspaceId);
    await call(404, stranger, 'PATCH', `/${post.id}`, { revision: 3, text: 'X' }, other.workspaceId);

    // 6. Files and profiles of another workspace
    const foreignAsset = await createTestAsset(other.workspaceId, stranger.id, 'image/png');
    const profile = (workspaceId: string, userId: string) =>
      prisma.linkedInConnection.create({
        data: { workspaceId, connectedByUserId: userId, linkedinSub: `sub-${workspaceId}`, accessToken: 'x' },
      });
    const foreignProfile = await profile(other.workspaceId, stranger.id);
    const ownProfile = await profile(own.workspaceId, own.users.OWNER.id);
    const save = async (status: number, body: object, user = TEAM_MEMBER) => {
      const { revision } = (await call(200, user, 'GET', `/${post.id}`)).post;
      return call(status, user, 'PATCH', `/${post.id}`, { revision, ...body });
    };
    await save(400, { text: 'lost?', media: [{ assetId: foreignAsset, altText: '' }] });
    await save(400, { text: 'lost?', profileId: foreignProfile.id });
    assert.equal((await call(200, TEAM_MEMBER, 'GET', `/${post.id}`)).post.text, 'E');
    assert.equal((await save(200, { profileId: ownProfile.id })).post.profile.id, ownProfile.id);

    // 7. Images keep their order and description
    const png = await createTestAsset(own.workspaceId, TEAM_MEMBER.id, 'image/png');
    const jpg = await createTestAsset(own.workspaceId, TEAM_MEMBER.id, 'image/jpeg');
    const pdf = await createTestAsset(own.workspaceId, TEAM_MEMBER.id, 'application/pdf');
    const two = [
      { assetId: png, altText: 'One' },
      { assetId: jpg, altText: 'Two' },
    ];
    const plain = (media: any[]) => media.map(({ assetId, altText }) => ({ assetId, altText }));
    for (const media of [two, [...two].reverse()]) {
      assert.deepEqual(plain((await save(200, { media })).post.media), media);
    }
    const reloaded = (await call(200, TEAM_MEMBER, 'GET', `/${post.id}`)).post.media;
    assert.deepEqual(plain(reloaded), [...two].reverse());
    assert.match(reloaded[0].url, /^http/);
    assert.match((await save(400, { media: [{ assetId: pdf, altText: '' }] })).error, /title/);
    await save(200, { media: [{ assetId: pdf, altText: '' }], mediaTitle: 'Guide' });
    assert.equal((await save(200, { media: two })).post.mediaTitle, null, 'only a PDF has a title');

    // 8. Restore
    const versions = async () => (await call(200, TEAM_MEMBER, 'GET', `/${post.id}/versions`)).versions;
    const before = await versions();
    const oldest = before[before.length - 1];
    assert.equal(oldest.reason, 'CREATED');
    const revision = (await call(200, TEAM_MEMBER, 'GET', `/${post.id}`)).post.revision;
    await call(409, TEAM_MEMBER, 'POST', `/${post.id}/versions/${oldest.id}/restore`, { revision: revision - 1 });
    const restored = await call(200, TEAM_MEMBER, 'POST', `/${post.id}/versions/${oldest.id}/restore`, { revision });
    assert.equal(restored.post.text, '');
    assert.deepEqual(restored.post.media, []);
    assert.equal(restored.post.revision, revision + 1);
    const after = await versions();
    assert.equal(after.length, before.length + 1);
    assert.equal(after[0].reason, 'RESTORE');
    assert.equal(after[0].content.text, 'E');
    assert.equal(after[0].content.media.length, 2);
    assert.equal((await events(TEAM_MEMBER, post.id))[0].type, 'RESTORED');
    await call(404, ADMIN, 'POST', `/${twin.post.id}/versions/${oldest.id}/restore`, { revision: 0 });

    // 9. Status
    await save(400, { statusId: statusId('Approved') });
    assert.equal((await save(200, { text: 'Hi', statusId: statusId('Approved') })).post.status.name, 'Approved');
    const tooLong = await save(200, { text: 'x'.repeat(3001) });
    assert.equal(tooLong.post.status.name, 'Draft', 'a text that no longer fits is kept, but not as Approved');
    assert.equal(tooLong.post.text.length, 3001);
    assert.match((await save(400, { statusId: statusId('Approved') })).error, /3,000/);
    await save(400, { statusId: statusId('In review') });
    assert.match((await save(400, { text: 'x'.repeat(10_001) })).error, /10,000/);

    // 10. Archive and delete
    await call(400, TEAM_MEMBER, 'DELETE', `/${post.id}`);
    assert.ok((await call(200, TEAM_MEMBER, 'POST', `/${post.id}/archive`)).post.archivedAt);
    await save(400, { text: 'late' });
    assert.equal((await call(200, TEAM_MEMBER, 'POST', `/${post.id}/unarchive`)).post.archivedAt, null);
    await call(200, TEAM_MEMBER, 'POST', `/${post.id}/archive`);
    await call(204, TEAM_MEMBER, 'DELETE', `/${post.id}`);
    await call(404, TEAM_MEMBER, 'GET', `/${post.id}`);

    // 11. List
    const make = async (user: TestUser, text: string, change: object = {}) => {
      const { post: made } = await call(201, user, 'POST', '', {});
      return (await call(200, user, 'PATCH', `/${made.id}`, { revision: 0, text, ...change })).post;
    };
    const a = await make(TEAM_MEMBER, 'Save 50% today', { media: two });
    const b = await make(ADMIN, 'Save 500 today', { statusId: statusId('Approved') });
    const c = await make(ADMIN, 'under_score and back\\slash', { profileId: ownProfile.id });
    const ids = async (query: string) =>
      (await call(200, TEAM_MEMBER, 'GET', `?${query}`)).items.map((item: any) => item.id);
    assert.deepEqual(await ids(''), [c.id, b.id, a.id, twin.post.id], 'newest change first');
    assert.deepEqual(await ids(`search=${encodeURIComponent('50%')}`), [a.id]);
    assert.deepEqual(await ids('search=R_S'), [c.id]);
    assert.deepEqual(await ids(`search=${encodeURIComponent('k\\s')}`), [c.id]);
    assert.deepEqual(await ids(`statusId=${statusId('Approved')}`), [b.id]);
    assert.deepEqual(await ids(`authorId=${TEAM_MEMBER.id}`), [a.id]);
    assert.deepEqual(await ids(`profileId=${ownProfile.id}`), [c.id]);
    assert.deepEqual(await ids(`from=${b.updatedAt}`), [c.id, b.id]);
    assert.deepEqual(await ids(`to=${b.updatedAt}`), [a.id, twin.post.id]);
    await call(400, TEAM_MEMBER, 'GET', '?from=yesterday');
    await call(400, TEAM_MEMBER, 'GET', '?cursor=nonsense');
    await call(200, ADMIN, 'POST', `/${twin.post.id}/archive`);
    assert.deepEqual(await ids('archived=true'), [twin.post.id]);
    const page1 = await call(200, TEAM_MEMBER, 'GET', '?limit=2');
    assert.deepEqual(page1.items.map((i: any) => i.id), [c.id, b.id]);
    const page2 = await call(200, TEAM_MEMBER, 'GET', `?limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`);
    assert.deepEqual(page2.items.map((i: any) => i.id), [a.id]);
    assert.equal(page2.nextCursor, null);
    const [item] = page2.items;
    assert.equal(item.mediaCount, 2);
    assert.match(item.thumbnailUrl, /^http/);
    assert.equal(item.commentCount, 0);

    // Import: a look first, then all drafts at once
    const files = [{ name: 'drafts.csv', content: 'text\nImport one\nImport two' }];
    const look = await call(200, TEAM_MEMBER, 'POST', '/import', { files, dryRun: true });
    assert.deepEqual(look.drafts.map((d: any) => d.text), ['Import one', 'Import two']);
    assert.equal(look.created, 0);
    assert.deepEqual(await ids('search=Import'), []);
    assert.equal((await call(201, TEAM_MEMBER, 'POST', '/import', { files, dryRun: false })).created, 2);
    const imported = (await call(200, TEAM_MEMBER, 'GET', '?search=Import')).items;
    assert.deepEqual(imported.map((i: any) => [i.status.name, i.origin]), Array(2).fill(['Draft', 'IMPORT']));
    const wrong = await call(400, TEAM_MEMBER, 'POST', '/import', { files: [{ name: 'x.pdf', content: '' }], dryRun: false });
    assert.match(wrong.error, /x\.pdf/);

    // 12. The author's account is deleted
    const orphan = await make(secondWriter, 'Orphan');
    await prisma.user.delete({ where: { id: secondWriter.id } });
    const left = (await call(200, ADMIN, 'GET', `/${orphan.id}`)).post;
    assert.equal(left.author, null);
    assert.equal(left.text, 'Orphan');
  } finally {
    await own.remove();
    await other.remove();
    await prisma.user.deleteMany({ where: { id: secondWriter.id } });
    server.close();
  }
}

main()
  .then(() => {
    console.log('posts.db.spec: ok');
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
