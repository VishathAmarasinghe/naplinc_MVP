'use client';

import * as React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cardAbove, withCardAt } from '@/lib/posts/boardPlace';
import { dropText, editQuestion, isAction } from '@/lib/posts/boardText';
import { readyProblem } from '@/lib/posts/postText';
import { APIService } from '@/services/api';
import {
  errorStatus,
  postsService,
  type ApprovalProposal,
  type BoardCard,
  type PostDetail,
  type PostStatus,
} from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';
import { RequestApprovalDialog } from '../approval/RequestApprovalDialog';
import { TextDialog } from '../approval/TextDialog';
import { announceApprovalChange } from '../approval/useApprovalAction';
import type { BoardState } from './useBoard';

/** A card on its way to another place. `belowId` is the card above it there, null for the top. */
type Move = { card: BoardCard; status: PostStatus; belowId: string | null };
type Question = Move &
  ({ kind: 'EDIT' | 'SKIP' | 'OVERRIDE' } | { kind: 'REQUEST'; proposal: ApprovalProposal });

export const cardMenuId = (postId: string) => `board-menu-${postId}`;

/** A card in another column is a new element, so the focus on it must be set again. */
function keepFocus(postId: string) {
  setTimeout(() => {
    const { activeElement } = document;
    if (activeElement && activeElement !== document.body) return;
    const menu = document.getElementById(cardMenuId(postId));
    // On its own Safari puts the card in the middle, so the column would jump after every drop
    menu?.focus({ preventScroll: true });
    menu?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, 50);
}

/** The one place that turns a drop, or an entry of the card's menu, into a call. */
export function useBoardMove(workspaceId: string, { board, show, refresh, hold }: BoardState) {
  const [question, setQuestion] = React.useState<Question | null>(null);
  const [busy, setBusy] = React.useState(false);
  const running = React.useRef(false);
  /** For screen readers. */
  const [said, setSaid] = React.useState('');

  const close = () => {
    setQuestion(null);
    hold('dialog', false);
  };

  /** Sends one move. True when it is done with, false when the person can try again in the dialog. */
  const run = async (
    { card, status, belowId }: Move,
    send: () => Promise<PostDetail | null>,
    { atOnce = false, message }: { atOnce?: boolean; message?: string } = {},
  ): Promise<boolean> => {
    if (running.current || !board) return false;
    running.current = true;
    setBusy(true);
    hold('move', true);
    if (atOnce) show(withCardAt(board, card.id, status.id, belowId));
    let ended = true;
    try {
      const post = await send();
      const landed = post?.status ?? status;
      // It is on top already. If this fails it stays there, which is nothing wrong
      if (post && belowId && landed.id === status.id) {
        await postsService.place(workspaceId, card.id, status.id, belowId).catch(() => {});
      }
      setSaid(post?.archivedAt ? 'Moved to the archive' : post ? `Moved to ${landed.name}` : `Moved inside ${landed.name}`);
      if (message) emitToast(message, 'success');
      if (post) announceApprovalChange();
    } catch (error) {
      if (atOnce) show(board);
      const code = errorStatus(error);
      if (code === 409) emitToast('This post was changed in the meantime.', 'warning');
      else emitToast(APIService.getErrorMessage(error), 'error');
      ended = code === 409 || code === 404;
    }
    if (ended) close();
    hold('move', false);
    await refresh();
    running.current = false;
    setBusy(false);
    keepFocus(card.id);
    return ended;
  };

  const sort = ({ card, status, belowId }: Move) => {
    const cards = board?.columns.find(({ id }) => id === status.id)?.cards ?? [];
    if (cardAbove(cards, card.id) === belowId) return;
    void run(
      { card, status, belowId },
      () => postsService.place(workspaceId, card.id, status.id, belowId).then(() => null),
      { atOnce: true },
    );
  };

  const askApproval = async (move: Move) => {
    hold('dialog', true);
    try {
      const proposal = await postsService.approvalProposal(workspaceId, move.card.id);
      setQuestion({ ...move, kind: 'REQUEST', proposal });
    } catch (error) {
      emitToast(APIService.getErrorMessage(error), 'error');
      hold('dialog', false);
    }
  };

  const edit = (move: Move) =>
    run(move, () => postsService.reopen(workspaceId, move.card.id, move.card.revision, move.status.id));

  const move = (card: BoardCard, status: PostStatus, belowId: string | null) => {
    if (running.current || question) return;
    const next = { card, status, belowId };
    if (card.status.id === status.id) return sort(next);
    const code = card.drops[status.id];
    if (!code || !isAction(code)) {
      if (code) emitToast(`${dropText(code, status, card)}.`, 'warning');
      return;
    }
    // Only an empty post can be seen from here; the server checks the length
    const problem = status.group === 'PREPARING' ? null : readyProblem(card.text, card.mediaCount);
    if (problem) return emitToast(problem, 'warning');

    if (code === 'MOVE') {
      const { id, revision } = card;
      void run(next, () => postsService.save(workspaceId, id, revision, { statusId: status.id }), { atOnce: true });
    } else if (code === 'REQUEST') void askApproval(next);
    else if (code === 'EDIT' && !editQuestion(card, status)) void edit(next);
    else {
      hold('dialog', true);
      setQuestion({ ...next, kind: code as 'EDIT' | 'SKIP' | 'OVERRIDE' });
    }
  };

  let dialog: React.ReactNode = null;
  if (question?.kind === 'REQUEST') {
    const { card, status, proposal } = question;
    const first = proposal.steps[0];
    dialog = (
      <RequestApprovalDialog
        proposal={proposal}
        hint={
          first && first.statusId !== status.id
            ? `The review starts with ${first.name}. The post comes to ${status.name} when that step is approved.`
            : undefined
        }
        busy={busy}
        onClose={close}
        onSend={(request) =>
          void run(
            question,
            () => postsService.requestApproval(workspaceId, card.id, { revision: card.revision, ...request }),
            { message: 'Sent to review.' },
          )
        }
      />
    );
  } else if (question?.kind === 'EDIT') {
    const text = editQuestion(question.card, question.status);
    dialog = (
      <AlertDialog open onOpenChange={(open) => !open && !busy && close()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{text?.title}</AlertDialogTitle>
            <AlertDialogDescription>{text?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => void edit(question)}>
              {text?.button}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  } else if (question) {
    const { card, status, kind } = question;
    const isSkip = kind === 'SKIP';
    dialog = (
      <TextDialog
        title={isSkip ? `Skip to ${status.name}` : 'Approve without review'}
        description={
          isSkip
            ? `Everyone who has not answered yet is told that their review is no longer needed. The people of ${status.name} are asked now. Your reason is kept in the history.`
            : `The post counts as approved at once${card.approval?.state === 'IN_REVIEW' ? ' and its review ends' : ''}. Your reason is kept in its history.`
        }
        label="Reason"
        button={isSkip ? 'Skip' : 'Approve'}
        maxLength={500}
        busy={busy}
        onClose={close}
        onSend={(reason) =>
          void run(question, () =>
            isSkip
              ? postsService.skipStep(workspaceId, card.id, card.revision, reason, status.id)
              : postsService.approveWithoutReview(workspaceId, card.id, card.revision, reason, status.id),
          )
        }
      />
    );
  }

  const archive = (card: BoardCard) => {
    const { id } = card;
    void run({ card, status: card.status, belowId: null }, () => postsService.archive(workspaceId, id), {
      message: 'Moved to the archive.',
    });
  };

  return {
    move,
    archive,
    busy,
    dialogs: (
      <>
        {dialog}
        <p role="status" className="sr-only">
          {said}
        </p>
      </>
    ),
  };
}
export type BoardMove = ReturnType<typeof useBoardMove>;
