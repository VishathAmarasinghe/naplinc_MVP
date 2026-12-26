'use client';

import * as React from 'react';
import { CheckIcon, CircleCheckIcon } from 'lucide-react';
import { NaplincLogo } from '@/components/auth/NaplincLogo';
import { TextDialog } from '@/components/posts/approval/TextDialog';
import { LinkedInPreview } from '@/components/posts/LinkedInPreview';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { formatDeadline } from '@/lib/posts/approvalText';
import { formatDateTime } from '@/lib/posts/postText';
import { APIService } from '@/services/api';
import { errorStatus, type ReviewDecision } from '@/services/postsService';
import { reviewService, type ReviewPageData } from '@/services/reviewService';

type State =
  | { kind: 'loading' }
  | { kind: 'open'; review: ReviewPageData }
  /** Nothing more can be done here. */
  | { kind: 'ended'; title: string; text: string | null }
  | { kind: 'error'; message: string };

const THANKS: Record<ReviewDecision, { title: string; text: string }> = {
  APPROVED: { title: 'Thank you. You approved this post.', text: 'You can close this page.' },
  CHANGES_REQUESTED: {
    title: 'Thank you. The writer was told what should change.',
    text: 'You will get a new email when the post is ready again.',
  },
};

/** The state after an error that ends the review, or null when it can be tried again. */
function endedBy(error: unknown): State | null {
  const status = errorStatus(error);
  if (status === 410) return { kind: 'ended', title: APIService.getErrorMessage(error), text: null };
  if (status === 404) {
    return { kind: 'ended', title: 'This link does not work.', text: 'Ask the sender for a new one.' };
  }
  return null;
}

function Message({ title, text, children }: { title: string; text?: string | null; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <h1 className="max-w-md text-xl font-semibold tracking-tight">{title}</h1>
      {text ? <p className="max-w-md text-muted-foreground">{text}</p> : null}
      {children}
    </div>
  );
}

function Comments({
  comments,
  busy,
  onSend,
}: {
  comments: ReviewPageData['comments'];
  busy: boolean;
  onSend: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = React.useState('');
  return (
    <section aria-label="Comments" className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <h2 className="font-semibold">Comments</h2>
      {comments.length ? (
        <ul className="flex flex-col gap-3">
          {comments.map((comment, i) => (
            <li key={`${comment.createdAt}-${i}`} className="rounded-lg border bg-card p-3 text-sm">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{comment.author}</span>
                <time dateTime={comment.createdAt} className="text-xs text-muted-foreground">
                  {formatDateTime(comment.createdAt)}
                </time>
              </p>
              <p className="wrap-break-word whitespace-pre-wrap">{comment.text}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="flex flex-col items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !busy) void onSend(text.trim()).then((sent) => sent && setText(''));
        }}
      >
        <Textarea
          aria-label="Your comment"
          placeholder="Ask something or leave a comment"
          className="min-h-20 bg-card"
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={busy || !text.trim()}>
          Comment
        </Button>
      </form>
    </section>
  );
}

/** The page behind the link of a review email. Opening it only reads; each answer is a click of its own. */
export function ReviewPage({ token }: { token: string }) {
  const [state, setState] = React.useState<State>({ kind: 'loading' });
  const [busy, setBusy] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);

  const load = React.useCallback(
    () =>
      reviewService.read(token).then(
        (review) => setState({ kind: 'open', review }),
        (error) => setState(endedBy(error) ?? { kind: 'error', message: APIService.getErrorMessage(error) }),
      ),
    [token],
  );
  React.useEffect(() => void load(), [load]);

  const send = async (ask: () => Promise<State>): Promise<boolean> => {
    setBusy(true);
    setProblem(null);
    try {
      setState(await ask());
      return true;
    } catch (error) {
      const ended = endedBy(error);
      if (ended) setState(ended);
      else setProblem(APIService.getErrorMessage(error));
      return false;
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };
  const decide = (decision: ReviewDecision, comment?: string) =>
    send(async () => {
      await reviewService.decide(token, decision, comment);
      return { kind: 'ended', ...THANKS[decision] };
    });

  const review = state.kind === 'open' ? state.review : null;
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-card px-4">
        <NaplincLogo size={22} />
        <span className="font-semibold tracking-tight">Naplinc</span>
      </header>

      {state.kind === 'loading' ? (
        <div className="flex flex-1 items-center justify-center">
          <Spinner className="size-8 text-primary" />
        </div>
      ) : state.kind === 'ended' ? (
        <Message title={state.title} text={state.text} />
      ) : state.kind === 'error' ? (
        <Message title="The post could not be loaded" text={state.message}>
          <Button
            onClick={() => {
              setState({ kind: 'loading' });
              void load();
            }}
          >
            Try again
          </Button>
        </Message>
      ) : null}

      {review ? (
        <>
          <main className="flex flex-1 flex-col gap-8 px-4 py-6 sm:py-8">
            <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
              <h1 className="text-xl font-semibold tracking-tight wrap-break-word">
                {review.requestedBy} asks you to review a LinkedIn post
              </h1>
              {review.dueAt ? <p className="text-muted-foreground">Please answer by {formatDeadline(review.dueAt)}.</p> : null}
              {review.note ? (
                <p className="rounded-lg bg-muted p-3 text-sm wrap-break-word whitespace-pre-wrap">{review.note}</p>
              ) : null}
            </div>
            <LinkedInPreview
              text={review.post.text}
              media={review.post.media.map((item) => ({ ...item, assetId: item.url }))}
              mediaTitle={review.post.mediaTitle}
              authorName={review.post.authorName}
              authorImageUrl={review.post.authorImageUrl}
            />
            <Comments
              comments={review.comments}
              busy={busy}
              onSend={(text) => send(async () => ({ kind: 'open', review: await reviewService.comment(token, text) }))}
            />
            <p className="mx-auto w-full max-w-xl text-xs text-muted-foreground">
              This review was sent to {review.sentTo}. Whoever has the link can answer.
            </p>
          </main>
          <footer className="sticky bottom-0 border-t bg-card px-4 py-3">
            <div className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-end gap-2">
              {problem ? (
                <p role="alert" className="mr-auto text-sm text-destructive">
                  {problem}
                </p>
              ) : null}
              {review.decision ? (
                <p className="mr-auto flex items-center gap-2 text-sm">
                  <CircleCheckIcon className="size-4 text-success" aria-hidden /> You approved this post. Others still have to
                  answer.
                </p>
              ) : (
                <>
                  <Button variant="outline" size="lg" disabled={busy} onClick={() => setAsking(true)}>
                    Request changes
                  </Button>
                  <Button size="lg" disabled={busy} onClick={() => void decide('APPROVED')}>
                    <CheckIcon data-icon="inline-start" />
                    Approve
                  </Button>
                </>
              )}
            </div>
          </footer>
        </>
      ) : null}
      {asking ? (
        <TextDialog
          title="Request changes"
          description="The review ends, and the writer gets your comment."
          label="What should change?"
          button="Request changes"
          maxLength={2000}
          busy={busy}
          onClose={() => setAsking(false)}
          onSend={(comment) => void decide('CHANGES_REQUESTED', comment)}
        />
      ) : null}
    </div>
  );
}
