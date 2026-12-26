import { WorkspaceMemberRole } from '@prisma/client';
import { z } from 'zod';
import { APPROVERS_MAX, DAY_MS, DEADLINE_MAX_DAYS, normalizeEmail } from './approvalRules';

const clean = (text: string) => text.replace(/\u0000/g, '').replace(/\r\n?/g, '\n').trim();

export const approverSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('MEMBER'), userId: z.string().min(1) }),
  z.object({ kind: z.literal('ROLE'), role: z.nativeEnum(WorkspaceMemberRole) }),
  z.object({
    kind: z.literal('EMAIL'),
    email: z.string().transform(normalizeEmail).pipe(z.string().max(254).email('An email address is not valid.')),
  }),
]);
const approvers = z.array(approverSchema).max(APPROVERS_MAX, `A step can have at most ${APPROVERS_MAX} approvers.`);
const step = z.object({ statusId: z.string().min(1), approvers });

export const approvalSettingsSchema = z.object({
  required: z.boolean(),
  writerMayChange: z.boolean(),
  defaultDeadlineDays: z
    .number()
    .int()
    .min(1, 'The deadline must be at least 1 day.')
    .max(DEADLINE_MAX_DAYS, `The deadline can be at most ${DEADLINE_MAX_DAYS} days.`)
    .nullable(),
  steps: z.array(step).max(12),
});
export type ApprovalSettingsInput = z.infer<typeof approvalSettingsSchema>;

const revision = z.number({ required_error: 'The revision is missing.' }).int().min(0);

export const requestSchema = z.object({
  revision,
  steps: z.array(step).max(12),
  note: z
    .string()
    .transform(clean)
    .pipe(z.string().max(1000, 'The note can be at most 1,000 characters long.'))
    .nullish()
    .transform((note) => note || null),
  dueAt: z
    .string()
    .datetime({ offset: true, message: 'The deadline is not valid.' })
    .transform((value) => new Date(value))
    .refine((date) => date.getTime() > Date.now(), 'The deadline must be in the future.')
    .refine(
      // One hour of grace: the suggested date is 90 days from when the window was opened
      (date) => date.getTime() <= Date.now() + DEADLINE_MAX_DAYS * DAY_MS + 60 * 60_000,
      `The deadline can be at most ${DEADLINE_MAX_DAYS} days away.`
    )
    .nullish()
    .transform((date) => date ?? null),
});
export type RequestInput = z.infer<typeof requestSchema>;

const comment = z
  .string()
  .transform(clean)
  .pipe(z.string().max(2000, 'A comment can be at most 2,000 characters long.'))
  .nullish()
  .transform((text) => text || null);

const answer = z.object({ decision: z.enum(['APPROVED', 'CHANGES_REQUESTED']), comment });
const needsComment = (input: { decision: string; comment: string | null }) =>
  input.decision === 'APPROVED' || input.comment !== null;
const NO_COMMENT = 'Write what should change.';

export const linkDecisionSchema = answer.refine(needsComment, NO_COMMENT);
export const decisionSchema = answer
  .extend({ roundId: z.string().min(1), step: z.number().int().min(0) })
  .refine(needsComment, NO_COMMENT);
export type AnswerInput = z.infer<typeof linkDecisionSchema>;

export const editSchema = z.object({ revision, statusId: z.string().min(1).optional() });

const reason = z
  .string({ required_error: 'Write a reason.' })
  .transform(clean)
  .pipe(z.string().min(1, 'Write a reason.').max(500, 'The reason can be at most 500 characters long.'));

export const overrideSchema = z.object({ revision, reason, statusId: z.string().min(1).optional() });
export type OverrideInput = z.infer<typeof overrideSchema>;

export const skipSchema = z.object({ revision, reason, statusId: z.string().min(1) });
export type SkipInput = z.infer<typeof skipSchema>;
