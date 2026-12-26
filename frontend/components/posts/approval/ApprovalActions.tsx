'use client';

import * as React from 'react';
import { EllipsisIcon, PenLineIcon, SendIcon, ShieldCheckIcon } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { editWarning } from '@/lib/posts/approvalText';
import { readyProblem } from '@/lib/posts/postText';
import { APIService } from '@/services/api';
import { postsService, type ApprovalProposal } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';
import type { PostEditorState } from '../usePostEditor';
import { RequestApprovalDialog } from './RequestApprovalDialog';
import { TextDialog } from './TextDialog';
import { useApprovalAction } from './useApprovalAction';

/** "Request approval" or "Edit", and for owners and admins the way around the review. */
export function ApprovalActions({ workspaceId, editor }: { workspaceId: string; editor: PostEditorState }) {
  const { post, draft, flush, revision, takeServerPost } = editor;
  const { actions } = post.approval;
  const { busy, run } = useApprovalAction(takeServerPost);
  const [preparing, setPreparing] = React.useState(false);
  const [proposal, setProposal] = React.useState<ApprovalProposal | null>(null);
  const [askEdit, setAskEdit] = React.useState(false);
  const [overriding, setOverriding] = React.useState(false);

  /** What is approved must be what is on the screen, so it is saved first. */
  const saved = async (): Promise<boolean> => {
    const problem = readyProblem(draft.text, draft.media.length);
    if (problem) {
      emitToast(problem, 'warning');
      return false;
    }
    return flush().then(
      () => true,
      () => {
        emitToast('Your last change is not saved yet. Save it first, then try again.', 'warning');
        return false;
      },
    );
  };

  const openRequest = async () => {
    setPreparing(true);
    try {
      if (await saved()) setProposal(await postsService.approvalProposal(workspaceId, post.id));
    } catch (error) {
      emitToast(APIService.getErrorMessage(error), 'error');
    } finally {
      setPreparing(false);
    }
  };

  const warning = editWarning(post.approval);
  const edit = () => run(() => postsService.reopen(workspaceId, post.id, revision()), null);

  return (
    <>
      {actions.edit ? (
        <Button variant="outline" size="sm" disabled={busy} onClick={() => (warning ? setAskEdit(true) : void edit())}>
          <PenLineIcon data-icon="inline-start" />
          Edit
        </Button>
      ) : null}
      {actions.request ? (
        <Button size="sm" disabled={busy || preparing} onClick={() => void openRequest()}>
          <SendIcon data-icon="inline-start" />
          Request approval
        </Button>
      ) : null}
      {actions.override ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More for this post" />}>
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-56">
            <DropdownMenuItem onClick={() => void saved().then((ok) => ok && setOverriding(true))}>
              <ShieldCheckIcon /> Approve without review…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      {proposal ? (
        <RequestApprovalDialog
          proposal={proposal}
          busy={busy}
          onClose={() => setProposal(null)}
          onSend={(request) =>
            void run(
              () => postsService.requestApproval(workspaceId, post.id, { revision: revision(), ...request }),
              'Sent to review.',
            ).then((ended) => ended && setProposal(null))
          }
        />
      ) : null}
      {overriding ? (
        <TextDialog
          title="Approve without review"
          description="The post counts as approved at once. Your reason is kept in its history."
          label="Reason"
          button="Approve"
          maxLength={500}
          busy={busy}
          onClose={() => setOverriding(false)}
          onSend={(reason) =>
            void run(
              () => postsService.approveWithoutReview(workspaceId, post.id, revision(), reason),
              'The post is approved.',
            ).then((ended) => ended && setOverriding(false))
          }
        />
      ) : null}
      <AlertDialog open={askEdit} onOpenChange={setAskEdit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{warning?.title}</AlertDialogTitle>
            <AlertDialogDescription>{warning?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setAskEdit(false);
                void edit();
              }}
            >
              Edit the post
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
