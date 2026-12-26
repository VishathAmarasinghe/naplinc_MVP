import type { BoardCard, DropCode, PostStatus } from '../../services/postsService';

const ACTIONS: DropCode[] = ['MOVE', 'REQUEST', 'EDIT', 'SKIP', 'OVERRIDE'];

/** Whether the card can be dropped there. Everything else is a refusal. */
export const isAction = (code: DropCode) => ACTIONS.includes(code);

type Card = Pick<BoardCard, 'approval'>;

const isInReview = ({ approval }: Card) => approval?.state === 'IN_REVIEW';
const isApproved = ({ approval }: Card) =>
  approval?.state === 'APPROVED' || approval?.state === 'APPROVED_WITHOUT_REVIEW';

/** One line about dropping this card on this status: what happens, or why it is refused. */
export function dropText(code: DropCode, status: Pick<PostStatus, 'name'>, card: Card): string {
  switch (code) {
    case 'MOVE':
      return `Move to ${status.name}`;
    case 'REQUEST':
      return 'Request approval…';
    case 'EDIT':
      return isInReview(card)
        ? 'End the review and edit…'
        : isApproved(card)
          ? 'Edit the approved post…'
          : `Move to ${status.name}`;
    case 'SKIP':
      return 'Skip to here…';
    case 'OVERRIDE':
      return 'Approve without review…';
    case 'NOT_YOURS':
      return 'You can only move your own posts';
    case 'NEEDS_APPROVAL':
      return 'Needs approval first';
    case 'IS_APPROVED':
      return 'Is approved already';
    case 'STEP_BACK':
      return 'A review only goes forward';
    case 'NO_SKIP':
      return 'Only the owner and admins can skip a step';
    case 'NOT_A_STEP':
      return 'Not a step of this review';
    case 'ONLY_BY_POSTING':
      return 'Only for posts that are on LinkedIn';
    case 'PUBLISHED':
      return 'A published post stays where it is';
  }
}

/** What moving the card back ends, as a question; null when it ends nothing. */
export function editQuestion(
  card: Card,
  status: Pick<PostStatus, 'name'>,
): { title: string; text: string; button: string } | null {
  if (isInReview(card)) {
    return {
      title: 'End the review?',
      text: `The post goes to ${status.name}. Everyone who was asked is told that their review is no longer needed.`,
      button: 'End the review',
    };
  }
  if (isApproved(card)) {
    return {
      title: 'Edit the approved post?',
      text: `The post goes to ${status.name} and loses its approval.`,
      button: 'Edit the post',
    };
  }
  return null;
}
