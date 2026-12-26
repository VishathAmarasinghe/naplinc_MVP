'use client';

import * as React from 'react';
import { CheckIcon, ClockIcon, MailWarningIcon, MessageSquareWarningIcon, MinusIcon, UserXIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDeadline } from '@/lib/posts/approvalText';
import { formatDateTime } from '@/lib/posts/postText';
import { postsService, type ApprovalReviewer, type ApprovalStep, type PostDetail } from '@/services/postsService';
import { useApprovalAction } from './useApprovalAction';

function answerOf(reviewer: ApprovalReviewer, isOpen: boolean) {
  if (reviewer.decision === 'APPROVED') {
    return { icon: CheckIcon, className: 'text-success', text: `Approved ${formatDateTime(reviewer.decidedAt!)}` };
  }
  if (reviewer.decision) {
    return {
      icon: MessageSquareWarningIcon,
      className: 'text-warning',
      text: `Requested changes ${formatDateTime(reviewer.decidedAt!)}`,
    };
  }
  if (!isOpen || !reviewer.needed) return { icon: MinusIcon, className: 'text-muted-foreground', text: 'Did not have to answer' };
  if (reviewer.gone) return { icon: UserXIcon, className: 'text-warning', text: 'Can no longer review this post' };
  return { icon: ClockIcon, className: 'text-muted-foreground', text: 'Has not answered yet' };
}

function Reviewer({
  reviewer,
  isOpen,
  canRemind,
  busy,
  onRemind,
}: {
  reviewer: ApprovalReviewer;
  isOpen: boolean;
  canRemind: boolean;
  busy: boolean;
  onRemind: () => void;
}) {
  const { icon: Icon, className, text } = answerOf(reviewer, isOpen);
  const waiting = isOpen && !reviewer.decision && reviewer.needed && !reviewer.gone;
  return (
    <li className="flex items-start gap-2.5 py-2 text-sm">
      <Icon className={`mt-0.5 size-4 shrink-0 ${className}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium wrap-break-word">{reviewer.name}</p>
        <p className="text-muted-foreground">{text}</p>
        {waiting && reviewer.mail === 'FAILED' ? (
          <p className="flex items-center gap-1.5 text-destructive">
            <MailWarningIcon className="size-4 shrink-0" aria-hidden /> The email was not sent.
          </p>
        ) : waiting && reviewer.mail === 'PENDING' ? (
          <p className="text-muted-foreground">The email is being sent…</p>
        ) : null}
      </div>
      {waiting && canRemind && reviewer.mail !== 'PENDING' ? (
        <Button variant="outline" size="xs" disabled={busy} onClick={onRemind}>
          {reviewer.mail === 'FAILED' ? 'Send again' : 'Remind'}
        </Button>
      ) : null}
    </li>
  );
}

function StepState({ step, position }: { step: ApprovalStep; position: 'before' | 'now' | 'after' }) {
  if (step.skipped) return <Badge variant="outline">Skipped</Badge>;
  if (position === 'after') return <Badge variant="outline">Not started</Badge>;
  return (
    <Badge variant={position === 'now' ? 'default' : 'secondary'}>
      {step.approved} of {step.total} approved
    </Badge>
  );
}

/** Every step of the present review with its people and their answers. */
export function ApprovalPanel({
  workspaceId,
  post,
  onPost,
}: {
  workspaceId: string;
  post: PostDetail;
  onPost: (post: PostDetail) => void;
}) {
  const { state, round, actions, required } = post.approval;
  const { busy, run } = useApprovalAction(onPost);

  if (!round) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {state === 'APPROVED_WITHOUT_REVIEW'
          ? 'This post was approved without review. The reason is in the history.'
          : required
            ? 'This post needs approval before it can go out. Nobody has been asked yet.'
            : 'Nobody has been asked to approve this post.'}
      </p>
    );
  }

  const isOpen = state === 'IN_REVIEW';
  const isStuck =
    isOpen && round.steps[round.currentStep].reviewers.some((r) => r.gone && r.needed && !r.decision);
  return (
    <div className="flex flex-col gap-4">
      {round.changes ? (
        <Alert variant="warning">
          <MessageSquareWarningIcon />
          <AlertTitle>{round.changes.by} asks for changes</AlertTitle>
          <AlertDescription className="wrap-break-word whitespace-pre-wrap">{round.changes.comment}</AlertDescription>
        </Alert>
      ) : null}
      {isStuck ? (
        <Alert variant="warning">
          <UserXIcon />
          <AlertDescription>
            Someone who was asked can no longer review this post. If nobody else can answer for them, choose Edit and ask
            someone else.
          </AlertDescription>
        </Alert>
      ) : null}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Requested</dt>
        <dd>
          {formatDateTime(round.createdAt)}
          {round.requestedBy ? ` by ${round.requestedBy.name}` : ''}
        </dd>
        {round.dueAt ? (
          <>
            <dt className="text-muted-foreground">Deadline</dt>
            <dd className={round.overdue ? 'font-medium text-destructive' : undefined}>
              {formatDeadline(round.dueAt)}
              {round.overdue ? ', overdue' : ''}
            </dd>
          </>
        ) : null}
        {round.note ? (
          <>
            <dt className="text-muted-foreground">Note</dt>
            <dd className="wrap-break-word whitespace-pre-wrap">{round.note}</dd>
          </>
        ) : null}
      </dl>

      <ol className="flex flex-col gap-3">
        {round.steps.map((step, i) => {
          const position = i < round.currentStep ? 'before' : i > round.currentStep ? 'after' : 'now';
          return (
            <li key={`${i}-${step.name}`} className="rounded-lg border bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {round.steps.length > 1 ? `${i + 1}. ` : ''}
                  {step.name}
                </h3>
                <StepState step={step} position={position} />
              </div>
              {step.approvers.length ? (
                <p className="mt-1 text-sm wrap-break-word text-muted-foreground">
                  Needs: {step.approvers.join(', ')}
                </p>
              ) : null}
              {step.reviewers.length ? (
                <ul className="mt-2 divide-y border-t">
                  {step.reviewers.map((reviewer) => (
                    <Reviewer
                      key={reviewer.id}
                      reviewer={reviewer}
                      isOpen={isOpen && position === 'now'}
                      canRemind={actions.remind}
                      busy={busy}
                      onRemind={() =>
                        void run(() => postsService.remind(workspaceId, post.id, reviewer.id), `Sent to ${reviewer.email}.`)
                      }
                    />
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
