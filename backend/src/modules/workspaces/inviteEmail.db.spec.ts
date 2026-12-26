import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { assertLocalServices, createTestWorkspace, readLatestMail } from '../../shared/testing/localDb';
import { workspacesService } from './workspaces.service';

async function main() {
  assertLocalServices();
  const { workspaceId, users, remove } = await createTestWorkspace(['OWNER'], 'A & <B>');
  try {
    const email = `invited-${randomUUID()}@safety.test`;
    await workspacesService.createInvite(users.OWNER.id, workspaceId, email, 'Client');
    const html = await readLatestMail(email);
    assert.ok(html.includes('<strong>A &amp; &lt;B&gt;</strong>'), html);
  } finally {
    await remove();
  }
}

main()
  .then(() => {
    console.log('inviteEmail.db.spec: ok');
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
