import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import prisma from '../../shared/database/prisma';
import { transporter } from '../../shared/mail';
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
    assert.ok(html.includes('<strong>Client</strong>'), html);
    assert.match(html, /\/signin\?invite=[0-9a-f]{64}/);

    // Mail is down: a clear answer, and the same address can be invited again
    const send = transporter.sendMail;
    const second = `invited-${randomUUID()}@safety.test`;
    (transporter as any).sendMail = () => Promise.reject(new Error('mail host unreachable (test)'));
    await assert.rejects(
      workspacesService.createInvite(users.OWNER.id, workspaceId, second, 'Client'),
      /could not be sent/
    );
    (transporter as any).sendMail = send;
    assert.equal(await prisma.workspaceInvite.count({ where: { workspaceId, email: second } }), 0);
    await workspacesService.createInvite(users.OWNER.id, workspaceId, second, 'Client');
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
