import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { ensureStatuses, lockStatuses, nameOf, readStatuses } from '../posts/postRecords';
import { ROLE_LABEL } from '../workspaces/roleLabels';
import { activeMembers, readApprovalRules, toApprover, toApproverRow } from './approvalRecords';
import { normalizeApprovers, type ApproverInput } from './approvalRules';
import type { ApprovalSettingsInput } from './approval.validation';

export type ApprovalSettingsDto = {
  required: boolean;
  writerMayChange: boolean;
  defaultDeadlineDays: number | null;
  steps: {
    statusId: string;
    name: string;
    color: string;
    /** `gone`: this member left the workspace, so they are not asked. */
    approvers: (ApproverInput & { label: string; gone: boolean })[];
  }[];
  /** To choose approvers from. */
  members: { userId: string; name: string; email: string; role: string }[];
};

export const approvalSettingsService = {
  async get(workspaceId: string): Promise<ApprovalSettingsDto> {
    const statuses = (await ensureStatuses(workspaceId)).filter((status) => status.group === 'REVIEW');
    const [rules, members, approvers] = await Promise.all([
      readApprovalRules(prisma, workspaceId),
      activeMembers(prisma, workspaceId),
      prisma.statusApprover.findMany({
        where: { statusId: { in: statuses.map((status) => status.id) } },
        orderBy: { sequence: 'asc' },
        include: { user: { select: { name: true, email: true } } },
      }),
    ]);
    const active = new Set(members.map((member) => member.userId));
    return {
      ...rules,
      steps: statuses.map(({ id, name, color }) => ({
        statusId: id,
        name,
        color,
        approvers: approvers
          .filter((row) => row.statusId === id)
          .map((row) => ({
            ...toApprover(row),
            label: row.user ? nameOf(row.user) : row.role ? ROLE_LABEL[row.role] : row.email!,
            gone: row.kind === 'MEMBER' && !active.has(row.userId!),
          })),
      })),
      members: members.map(({ userId, name, email, role }) => ({ userId, name, email, role })),
    };
  },

  /** Replaces everything. Open rounds keep the approvers they were started with. */
  async save(workspaceId: string, input: ApprovalSettingsInput): Promise<ApprovalSettingsDto> {
    await ensureStatuses(workspaceId);
    const sent = new Set(input.steps.map((step) => step.statusId));
    await prisma.$transaction(async (tx) => {
      await lockStatuses(tx, workspaceId, 'SHARED');
      const statuses = (await readStatuses(tx, workspaceId)).filter((status) => status.group === 'REVIEW');
      if (sent.size !== input.steps.length || sent.size !== statuses.length || !statuses.every(({ id }) => sent.has(id))) {
        throw new HttpError(400, 'The review steps have changed. Load the page again.');
      }
      const members = await activeMembers(tx, workspaceId);
      const rows = input.steps.flatMap(({ statusId, approvers }) =>
        normalizeApprovers(approvers, members).map((approver, sequence) => {
          if (approver.kind === 'MEMBER' && !members.some((member) => member.userId === approver.userId)) {
            throw new HttpError(400, 'An approver is no longer in the workspace. Remove them first.');
          }
          return { statusId, sequence, ...toApproverRow(approver) };
        })
      );
      const { required, writerMayChange, defaultDeadlineDays } = input;
      const settings = { required, writerMayChange, defaultDeadlineDays };
      await tx.approvalSettings.upsert({
        where: { workspaceId },
        create: { workspaceId, ...settings },
        update: settings,
      });
      await tx.statusApprover.deleteMany({ where: { statusId: { in: [...sent] } } });
      await tx.statusApprover.createMany({ data: rows });
    });
    return this.get(workspaceId);
  },
};
