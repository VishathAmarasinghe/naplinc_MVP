import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { authService } from '../../modules/auth/auth.service';
import { connectedAccountsService } from '../../modules/connectedAccounts/connectedAccounts.service';
import prisma from '../database/prisma';
import { assertLocalServices, createTestWorkspace, readLatestMail } from '../testing/localDb';
import { encryptSecret, isEncrypted, sha256 } from './secrets';

async function main() {
  assertLocalServices();
  const { workspaceId, users, remove } = await createTestWorkspace(['OWNER']);
  try {
    // A LinkedIn token is stored encrypted and can be read back
    const { id } = await connectedAccountsService.upsertPersonalConnection({
      workspaceId,
      connectedByUserId: users.OWNER.id,
      linkedinSub: 'sub',
      personUrn: 'urn:li:person:sub',
      displayName: null,
      headline: null,
      avatarUrl: null,
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      accessTokenExpiresAt: null,
    });
    const row = await prisma.linkedInConnection.findUniqueOrThrow({ where: { id } });
    assert.ok(isEncrypted(row.accessToken));
    assert.ok(isEncrypted(row.refreshToken!));
    assert.equal(await connectedAccountsService.getAccessToken(workspaceId, id), 'access-1');

    // A token from before encryption still works
    await prisma.linkedInConnection.update({ where: { id }, data: { accessToken: 'plain-old' } });
    assert.equal(await connectedAccountsService.getAccessToken(workspaceId, id), 'plain-old');

    // The key was lost or changed
    await prisma.linkedInConnection.update({
      where: { id },
      data: { accessToken: encryptSecret('x', crypto.randomBytes(32)) },
    });
    await assert.rejects(connectedAccountsService.getAccessToken(workspaceId, id), /^Error: RECONNECT_REQUIRED$/);

    // Another workspace cannot read it
    await assert.rejects(connectedAccountsService.getAccessToken('other', id), /Connection not found/);

    // Password reset: only the hash is stored, and the link works once
    await prisma.user.update({ where: { id: users.OWNER.id }, data: { password: 'old-hash' } });
    await authService.requestPasswordReset(users.OWNER.email);
    const token = /token=([0-9a-f]+)/.exec(await readLatestMail(users.OWNER.email))![1];
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: users.OWNER.id } });
    assert.equal(stored.resetToken, sha256(token));
    await assert.rejects(authService.resetPasswordWithToken(stored.resetToken!, 'new-password'), /Invalid or expired/);
    await authService.resetPasswordWithToken(token, 'new-password');
    const changed = await prisma.user.findUniqueOrThrow({ where: { id: users.OWNER.id } });
    assert.ok(await authService.comparePassword('new-password', changed.password!));
    await assert.rejects(authService.resetPasswordWithToken(token, 'again-password'), /Invalid or expired/);
  } finally {
    await remove();
  }
}

main()
  .then(() => {
    console.log('secrets.db.spec: ok');
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
