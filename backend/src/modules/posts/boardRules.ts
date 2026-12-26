import type { PostStatusGroup } from '@prisma/client';

/** What dropping a card on a status does, or why it is refused. The actions check everything again. */
export type DropCode =
  | 'MOVE'
  | 'REQUEST'
  | 'EDIT'
  | 'SKIP'
  | 'OVERRIDE'
  // refused
  | 'NOT_YOURS'
  | 'NEEDS_APPROVAL'
  | 'IS_APPROVED'
  | 'STEP_BACK'
  | 'NO_SKIP'
  | 'NOT_A_STEP'
  | 'ONLY_BY_POSTING'
  | 'PUBLISHED';

export type CardForDrop = {
  group: PostStatusGroup;
  statusId: string;
  canEdit: boolean;
  approved: boolean;
  /** The open round, with the step of each review status in it. */
  round: { currentStep: number; stepOf: Record<string, number> } | null;
};

export function dropCode(
  card: CardForDrop,
  target: { id: string; group: PostStatusGroup },
  rules: { approvalRequired: boolean; mayOverride: boolean }
): DropCode {
  if (card.group === 'PUBLISHED') return 'PUBLISHED';
  if (target.group === 'PUBLISHED') return 'ONLY_BY_POSTING';
  if (!card.canEdit) return 'NOT_YOURS';
  const withoutReview = rules.mayOverride ? 'OVERRIDE' : 'NEEDS_APPROVAL';

  if (card.group === 'PREPARING') {
    if (target.group === 'PREPARING') return 'MOVE';
    if (target.group === 'REVIEW') return 'REQUEST';
    return rules.approvalRequired ? withoutReview : 'MOVE';
  }

  if (card.group === 'REVIEW') {
    if (target.group === 'PREPARING') return 'EDIT';
    if (target.group === 'READY') return withoutReview;
    const step = card.round?.stepOf[target.id];
    if (!card.round || step === undefined) return 'NOT_A_STEP';
    if (step <= card.round.currentStep) return 'STEP_BACK';
    return rules.mayOverride ? 'SKIP' : 'NO_SKIP';
  }

  if (target.group === 'READY') return 'MOVE';
  if (target.group === 'REVIEW') return card.approved ? 'IS_APPROVED' : 'REQUEST';
  return card.approved || rules.approvalRequired ? 'EDIT' : 'MOVE';
}

/** The distance between two cards in a column that is numbered anew, and below the last card. */
export const RANK_STEP = 1000;
const SMALLEST_GAP = 0.01;

/** The place of a card that comes into a column. The highest number is on top. */
export function rankAtTop(highest: number | null, now: number): number {
  return highest === null ? now : Math.max(now, highest + 1);
}

/** The place between two cards, or null when no number fits and the column must be numbered anew. */
export function rankBetween(above: number, below: number | null): number | null {
  if (below === null) return above - RANK_STEP;
  const middle = (above + below) / 2;
  return above - below < SMALLEST_GAP || middle === above || middle === below ? null : middle;
}
