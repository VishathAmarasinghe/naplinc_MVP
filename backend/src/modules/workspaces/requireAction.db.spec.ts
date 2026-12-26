import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import app from '../../app';
import prisma from '../../shared/database/prisma';
import { assertLocalServices, createTestWorkspace, type TestUser } from '../../shared/testing/localDb';
import { authService } from '../auth/auth.service';

const UPLOADS = path.join(process.cwd(), 'uploads', 'workspaces');
const countUploads = () => (fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).length : 0);

const WORKING_AREAS = [
  'ghostwriter/sessions/none',
  'ideation-chat/sessions/none',
  'post-generation-runs',
  'content-plans',
  'content-repurpose/sessions/overview',
  'canvas-projects',
  'canvas-templates',
];

async function main() {
  assertLocalServices();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/workspaces`;

  const own = await createTestWorkspace(['CLIENT', 'TEAM_MEMBER', 'CONTENT_MANAGER']);
  const other = await createTestWorkspace(['OWNER']).catch(async (error) => {
    await own.remove();
    throw error;
  });

  const call = (user: TestUser, method: string, route: string, body?: object | FormData) => {
    const form = body instanceof FormData;
    return fetch(`${base}/${own.workspaceId}/${route}`, {
      method,
      headers: {
        cookie: `token=${authService.generateToken({ id: user.id, email: user.email })}`,
        ...(body && !form ? { 'content-type': 'application/json' } : {}),
      },
      body: form ? body : body && JSON.stringify(body),
    });
  };
  const expectStatus = async (status: number, ...args: Parameters<typeof call>) => {
    const res = await call(...args);
    const text = await res.text();
    assert.equal(res.status, status, `${args[0].email} ${args[1]} ${args[2]}: ${text}`);
    if (status === 403) assert.deepEqual(JSON.parse(text), { error: 'Forbidden' });
  };

  try {
    const { CLIENT, TEAM_MEMBER, CONTENT_MANAGER } = own.users;

    for (const user of [CLIENT, TEAM_MEMBER, CONTENT_MANAGER]) {
      await expectStatus(200, user, 'GET', 'brand-kits');
      await expectStatus(200, user, 'GET', 'members');
      await expectStatus(200, user, 'GET', 'uploads');
    }
    await expectStatus(403, CLIENT, 'POST', 'brand-kits', {});
    await expectStatus(403, TEAM_MEMBER, 'POST', 'brand-kits', {});
    await expectStatus(400, CONTENT_MANAGER, 'POST', 'brand-kits', {});
    await expectStatus(403, CLIENT, 'PATCH', 'brand-kits/none', {});
    await expectStatus(403, CLIENT, 'DELETE', 'brand-kits/none');

    await expectStatus(403, CLIENT, 'POST', 'post-generation-runs', {});
    await expectStatus(403, CLIENT, 'POST', 'post-generation-runs/stream', {});
    for (const area of WORKING_AREAS) await expectStatus(403, CLIENT, 'GET', area);
    await expectStatus(200, TEAM_MEMBER, 'GET', 'content-plans');
    await expectStatus(200, CONTENT_MANAGER, 'GET', 'content-plans');

    await expectStatus(403, TEAM_MEMBER, 'GET', 'linkedin-connections');
    await expectStatus(200, CONTENT_MANAGER, 'GET', 'linkedin-connections');

    // A client's file is refused before it reaches the disk
    const before = countUploads();
    for (const route of ['uploads', 'content-repurpose/sessions/none/files']) {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(1024 * 1024)], { type: 'image/png' }), 'big.png');
      await expectStatus(403, CLIENT, 'POST', route, form);
    }
    assert.equal(countUploads(), before);

    // Nobody gives more rights than they have
    const invites = () =>
      prisma.workspaceInvite.findMany({ where: { workspaceId: own.workspaceId }, orderBy: { createdAt: 'asc' } });
    const invitee = `invitee-${own.workspaceId}@safety.test`;
    for (const role of ['Admin', 'ADMIN', 'Content Manager']) {
      await expectStatus(403, CONTENT_MANAGER, 'POST', 'invites', { email: invitee, role });
    }
    await expectStatus(403, TEAM_MEMBER, 'POST', 'invites', { email: invitee, role: 'Client' });
    assert.equal((await invites()).length, 0);
    await expectStatus(201, CONTENT_MANAGER, 'POST', 'invites', { email: invitee, role: 'Client' });
    const [invite] = await invites();
    await expectStatus(403, CONTENT_MANAGER, 'PATCH', `members/${invite.id}`, { role: 'Admin' });
    assert.equal((await invites())[0].role, 'CLIENT');
    await expectStatus(200, own.users.OWNER, 'PATCH', `members/${invite.id}`, { role: 'Admin' });
    assert.equal((await invites())[0].role, 'ADMIN');

    // Someone from another workspace
    await expectStatus(403, other.users.OWNER, 'GET', 'brand-kits');
    await expectStatus(403, other.users.OWNER, 'GET', 'content-plans');
  } finally {
    await own.remove();
    await other.remove();
    server.close();
  }
}

main()
  .then(() => {
    console.log('requireAction.db.spec: ok');
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
