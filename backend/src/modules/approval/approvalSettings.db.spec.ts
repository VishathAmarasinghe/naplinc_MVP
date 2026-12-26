import assert from 'node:assert/strict';
import prisma from '../../shared/database/prisma';
import { mail, named, role, runSpec, startApprovalTest, STEP_1, STEP_2 } from './testing';

runSpec('approvalSettings.db.spec', async () => {
  const t = await startApprovalTest();
  const { ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT, OWNER } = t.users;
  const read = async (user = ADMIN) => (await t.call(200, user, 'GET', 'approval-settings')).settings;
  const body = (first: object[], more: object = {}) => ({
    required: true, writerMayChange: false, defaultDeadlineDays: 3, steps: t.steps(first, []), ...more,
  });
  const save = async (status: number, input: object, user = ADMIN) => t.call(status, user, 'PUT', 'approval-settings', input);
  try {
    const fresh = await read();
    assert.equal(fresh.required, false);
    assert.equal(fresh.writerMayChange, true);
    assert.equal(fresh.defaultDeadlineDays, null);
    assert.deepEqual(fresh.steps.map((s: any) => [s.name, s.approvers]), [[STEP_1, []], [STEP_2, []]]);

    const { settings } = await save(200, body([role('CLIENT'), named(CONTENT_MANAGER), mail(' Eva@Out.test ')]));
    const plain = (s: any) => s.steps[0].approvers.map((a: any) => a.role ?? a.userId ?? a.email);
    assert.deepEqual(plain(settings), ['CLIENT', CONTENT_MANAGER.id, 'eva@out.test']);
    assert.deepEqual(await read(), settings);
    const [member] = (await save(200, body([mail(TEAM_MEMBER.email.toUpperCase()), named(TEAM_MEMBER)]))).settings.steps[0].approvers;
    assert.equal(member.kind, 'MEMBER');
    assert.equal(member.userId, TEAM_MEMBER.id);

    const kept = await read();
    const stranger = await prisma.user.create({ data: { email: `stranger-${t.workspaceId}@safety.test` } });
    try {
      for (const wrong of [
        body(Array.from({ length: 11 }, (_, i) => mail(`p${i}@out.test`))),
        body([], { defaultDeadlineDays: 0 }),
        body([], { defaultDeadlineDays: 91 }),
        body([mail('not an address')]),
        body([mail('a@b.test,c@d.test')]),
        body([named(stranger)]),
        body([], { steps: [{ statusId: t.statusId('Approved'), approvers: [] }] }),
        body([], { steps: t.steps([], []).slice(1) }),
      ]) await save(400, wrong);
      assert.deepEqual(await read(), kept);
    } finally {
      await prisma.user.delete({ where: { id: stranger.id } });
    }
    for (const user of [CONTENT_MANAGER, TEAM_MEMBER]) {
      await read(user);
      await save(403, body([]), user);
    }
    await t.call(403, CLIENT, 'GET', 'approval-settings');
    await save(403, body([]), CLIENT);
    await save(200, body([named(TEAM_MEMBER)]), OWNER);

    await prisma.workspaceMember.updateMany({
      where: { workspaceId: t.workspaceId, userId: TEAM_MEMBER.id },
      data: { state: 'INACTIVE' },
    });
    assert.equal((await read()).steps[0].approvers[0].gone, true);
  } finally {
    await t.stop();
  }
});
