import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { countMails, eventually } from '../../shared/testing/localDb';
import { sendDueReminders } from './approvalReminders';
import { named, role, runSpec, startApprovalTest } from './testing';

const HOUR = 3_600_000;

runSpec('approvalReminders.db.spec', async () => {
  const t = await startApprovalTest();
  const { ADMIN, CONTENT_MANAGER, TEAM_MEMBER } = t.users;
  const remind = (now: Date) => sendDueReminders(now, t.workspaceId);
  try {
    const dueAt = new Date(Date.now() + 72 * HOUR);
    const at = (hours: number) => new Date(dueAt.getTime() + hours * HOUR);
    const { id } = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, id, [named(CONTENT_MANAGER), named(ADMIN)], [role('CLIENT')], { dueAt: dueAt.toISOString() });
    await t.decide(ADMIN, id, 'APPROVED');
    const mails = async () => [await countMails(CONTENT_MANAGER.email), await countMails(ADMIN.email)];
    await eventually('requests', async () => (await mails()).join() === '1,1');

    assert.equal(await remind(at(-25)), 0);
    const twice = await Promise.all([remind(at(-24)), remind(at(-24))]);
    assert.equal(twice[0] + twice[1], 1);
    assert.equal(await remind(at(-23)), 0);
    assert.deepEqual(await mails(), [2, 1], 'only the person who has not answered');

    assert.equal(await remind(at(0)), 1);
    assert.equal(await remind(at(1)), 0);
    const post = await t.get(TEAM_MEMBER, id);
    assert.equal(post.approval.state, 'IN_REVIEW', 'a missed deadline approves nothing');
    assert.equal(await prisma.notification.count({ where: { userId: CONTENT_MANAGER.id, type: 'APPROVAL_REMINDER' } }), 2);

    // The server was off: only the deadline reminder is sent. A cancelled round sends nothing
    const { id: late } = await t.makePost(TEAM_MEMBER);
    await t.request(TEAM_MEMBER, late, [named(CONTENT_MANAGER)], [role('CLIENT')], { dueAt: dueAt.toISOString() });
    assert.equal(await remind(at(5)), 1);
    const { id: ended } = await t.makePost(TEAM_MEMBER);
    const { post: open } = await t.request(TEAM_MEMBER, ended, [named(CONTENT_MANAGER)], [role('CLIENT')], { dueAt: dueAt.toISOString() });
    await t.call(200, TEAM_MEMBER, 'POST', `posts/${ended}/approval/edit`, { revision: open.revision });
    assert.equal(await remind(at(5)), 0);
  } finally {
    await t.stop();
  }
});
