'use client';

import * as React from 'react';
import { CheckIcon, CircleCheckIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { postsService, type PostDetail, type ReviewDecision } from '@/services/postsService';
import { TextDialog } from './TextDialog';
import { useApprovalAction } from './useApprovalAction';

/** The answer of the person who looks at the post. Nothing when they are not asked. */
export function DecisionBar({
  workspaceId,
  post,
  onPost,
}: {
  workspaceId: string;
  post: PostDetail;
  onPost: (post: PostDetail) => void;
}) {
  const { mine, round } = post.approval;
  const { busy, run } = useApprovalAction(onPost);
  const [asking, setAsking] = React.useState(false);
  if (!mine) return null;

  const decide = (decision: ReviewDecision, message: string, comment?: string) =>
    run(
      () => postsService.decide(workspaceId, post.id, { roundId: mine.roundId, step: mine.step, decision, comment }),
      message,
    );

  return (
    <section
      aria-label="Your review"
      className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t bg-accent px-4 py-2.5 text-accent-foreground"
    >
      {mine.decision === 'APPROVED' ? (
        <p className="mr-auto flex items-center gap-2 text-sm">
          <CircleCheckIcon className="size-4 shrink-0" aria-hidden /> You approved this post. Others still have to answer.
        </p>
      ) : (
        <>
          <div className="min-w-0 flex-1 basis-60 text-sm">
            <p className="font-medium">
              {mine.needed ? 'You are asked to review this post.' : 'Someone else has approved this step already.'}
            </p>
            {round?.note ? (
              <p className="wrap-break-word whitespace-pre-wrap">
                {round.requestedBy?.name ?? 'Note'}: {round.note}
              </p>
            ) : null}
          </div>
          <Button variant="outline" disabled={busy} onClick={() => setAsking(true)}>
            Request changes
          </Button>
          {mine.needed ? (
            <Button disabled={busy} onClick={() => void decide('APPROVED', 'You approved the post.')}>
              <CheckIcon data-icon="inline-start" />
              Approve
            </Button>
          ) : null}
        </>
      )}
      {asking ? (
        <TextDialog
          title="Request changes"
          description="The review ends, and the writer gets your comment."
          label="What should change?"
          button="Request changes"
          maxLength={2000}
          busy={busy}
          onClose={() => setAsking(false)}
          onSend={(comment) =>
            void decide('CHANGES_REQUESTED', 'The writer was told what should change.', comment).then(
              (ended) => ended && setAsking(false),
            )
          }
        />
      ) : null}
    </section>
  );
}
