import prisma from '../../shared/database/prisma';
import { remindRound } from './approvalEffects';
import { DAY_MS, dueReminder } from './approvalRules';

const INTERVAL_MS = 60_000;

/**
 * Sends the reminders that are due. Each round is claimed first, so two servers never send twice.
 * `workspaceId` keeps a test with a false clock away from everyone else's reviews.
 */
export async function sendDueReminders(now: Date, workspaceId?: string): Promise<number> {
  const rounds = await prisma.approvalRound.findMany({
    where: {
      state: 'OPEN',
      dueSentAt: null,
      dueAt: { lte: new Date(now.getTime() + DAY_MS) },
      post: { archivedAt: null, workspaceId },
    },
    select: { id: true, createdAt: true, dueAt: true, dayBeforeSentAt: true, dueSentAt: true },
  });
  let sent = 0;
  for (const round of rounds) {
    const kind = dueReminder(round, now);
    if (!kind) continue;
    const { count } = await prisma.approvalRound.updateMany({
      where: { id: round.id, state: 'OPEN', dueSentAt: null, ...(kind === 'DUE' ? {} : { dayBeforeSentAt: null }) },
      // After the deadline nobody needs to hear that it is tomorrow
      data: { dayBeforeSentAt: round.dayBeforeSentAt ?? now, ...(kind === 'DUE' ? { dueSentAt: now } : {}) },
    });
    if (count) sent += await remindRound(round.id, kind);
  }
  return sent;
}

/** Looks once a minute, one run at a time. The dates are in the database, so a restart loses nothing. */
export function startApprovalReminders(): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await sendDueReminders(new Date());
    } catch (error) {
      console.error('[approval] reminders failed:', error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(() => void run(), INTERVAL_MS).unref();
}
