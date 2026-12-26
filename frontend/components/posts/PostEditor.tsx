'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftIcon, CheckIcon, LockIcon, MessageSquareIcon, SparklesIcon, TriangleAlertIcon } from 'lucide-react';
import { EditorConversationFloatingCard } from '@/components/contentCreation/editor/EditorConversationFloatingCard';
import { PostQualityScorePopover } from '@/components/contentCreation/PostQualityScorePopover';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { OptionSelect } from '@/components/ui/option-select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { LINKEDIN_POST_CHAR_MAX } from '@/lib/linkedinPreviewSpec';
import { markdownEmphasisToLinkedInUnicode } from '@/lib/markdownLinkedInNormalize';
import { approvalLine, listNames, outsideReaders } from '@/lib/posts/approvalText';
import { postTitle, readyProblem } from '@/lib/posts/postText';
import type { SaveState } from '@/lib/posts/saveQueue';
import { cn } from '@/lib/utils';
import { postsService, type PostDetail, type PostOptions } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';
import { ApprovalActions } from './approval/ApprovalActions';
import { ApprovalPanel } from './approval/ApprovalPanel';
import { DecisionBar } from './approval/DecisionBar';
import { ConflictDialog } from './ConflictDialog';
import { LinkedInPreview } from './LinkedInPreview';
import { AddMediaButton, PostMedia, usePostMediaUpload } from './PostMedia';
import { PostComments, usePostComments } from './PostComments';
import { PostHistory } from './PostHistory';
import { PostTextArea, PostTextToolbar } from './PostTextArea';
import { StatusDot } from './StatusDot';
import { usePostEditor } from './usePostEditor';

const NO_PROFILE = 'none';

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state.kind === 'error') {
    return (
      <span role="alert" className="flex min-w-0 items-center gap-2 text-sm text-destructive">
        <span className="min-w-0 truncate" title={state.message}>
          Not saved. {state.message}
        </span>
        <Button variant="outline" size="xs" onClick={onRetry}>
          Try again
        </Button>
      </span>
    );
  }
  return (
    <span role="status" className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
      {state.kind === 'saved' ? (
        <>
          <CheckIcon className="size-4" /> Saved
        </>
      ) : state.kind === 'conflict' ? (
        'Not saved'
      ) : (
        <>
          <Spinner className="size-3.5" /> Saving…
        </>
      )}
    </span>
  );
}

/** While an email is on its way, its state is asked for again. */
const MAIL_CHECK_MS = 3000;

function readOnlyReason(post: PostDetail): string | null {
  if (post.archivedAt) return 'This post is archived. Restore it in the list of posts to change it.';
  if (post.status.group === 'PUBLISHED') return 'This post is published and cannot be changed.';
  if (!post.canEdit) return 'You can read this post. Only its author and content managers can change it.';
  return null;
}

/** One post: text and media on the left, preview, comments and history on the right. */
export function PostEditor({
  workspaceId,
  initialPost,
  options,
  viewerId,
}: {
  workspaceId: string;
  initialPost: PostDetail;
  options: PostOptions;
  viewerId: string;
}) {
  const router = useRouter();
  const { setHideChrome } = useLayoutChrome();
  const editor = usePostEditor(workspaceId, initialPost);
  const { post, setPost, draft, saveState, change, flush, retry, keepMine, takeServerPost, refresh } = editor;
  const upload = usePostMediaUpload(workspaceId, editor);
  const comments = usePostComments(workspaceId, initialPost.id);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [scoreAnchor, setScoreAnchor] = React.useState<HTMLElement | null>(null);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [askLeave, setAskLeave] = React.useState(false);

  React.useLayoutEffect(() => {
    setHideChrome(true);
    return () => setHideChrome(false);
  }, [setHideChrome]);

  const lockedBecause = readOnlyReason(post);
  const readOnly = lockedBecause !== null || post.locked !== null;
  const approvalText = post.archivedAt ? null : approvalLine(post);
  const readers = outsideReaders(post.approval);

  React.useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);

  const sending = Boolean(
    post.approval.state === 'IN_REVIEW' &&
      post.approval.round?.steps.some((step) => step.reviewers.some((r) => r.mail === 'PENDING')),
  );
  React.useEffect(() => {
    if (!sending) return;
    const timer = setInterval(() => void refresh(), MAIL_CHECK_MS);
    return () => clearInterval(timer);
  }, [sending, refresh]);
  const setText = (text: string) => change({ text });
  const setTextFromAi = (text: string) => change({ text: markdownEmphasisToLinkedInUnicode(text) }, 'now');

  const status = options.statuses.find((s) => s.id === draft.statusId) ?? post.status;
  const statuses = options.statuses.filter(
    (s) => post.moves.includes(s.id) || s.id === status.id || s.id === post.status.id,
  );
  const setStatus = (statusId: string) => {
    const target = options.statuses.find((s) => s.id === statusId);
    const problem = target?.group === 'READY' ? readyProblem(draft.text, draft.media.length) : null;
    if (problem) emitToast(problem, 'warning');
    else if (statusId !== draft.statusId) change({ statusId }, 'now');
  };

  const profile = options.profiles.find((p) => p.id === draft.profileId) ?? null;
  const tooLong = draft.text.length > LINKEDIN_POST_CHAR_MAX;
  const score = post.qualityReview?.overallScore;

  const leave = () => router.push('/posts');
  const back = () => void flush().then(leave, () => setAskLeave(true));

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2">
        <Button variant="ghost" size="icon-sm" aria-label="Back to posts" onClick={back}>
          <ArrowLeftIcon />
        </Button>
        <h1 className="min-w-0 flex-1 basis-40 truncate text-base font-semibold">{postTitle(draft.text)}</h1>
        {readOnly && saveState.kind === 'saved' ? null : <SaveStatus state={saveState} onRetry={() => void retry()} />}
        {post.ideationSessionId && post.generationRunId && !readOnly ? (
          <Button variant="outline" size="sm" onClick={() => setChatOpen(true)}>
            <MessageSquareIcon data-icon="inline-start" />
            Conversation
          </Button>
        ) : null}
        {readOnly ? null : (
          <Button
            variant="outline"
            size="sm"
            onClick={({ currentTarget }) => setScoreAnchor((open) => (open ? null : currentTarget))}
          >
            <SparklesIcon data-icon="inline-start" />
            {score == null ? 'Check score' : `Score ${Math.round(score * 10) / 10}/10`}
          </Button>
        )}
        <OptionSelect
          aria-label="Status"
          size="sm"
          options={statuses.map((s) => ({
            value: s.id,
            label: (
              <span className="flex items-center gap-2">
                <StatusDot color={s.color} />
                {s.name}
              </span>
            ),
          }))}
          value={status.id}
          onValueChange={setStatus}
          disabled={!post.moves.length}
        />
        <ApprovalActions workspaceId={workspaceId} editor={editor} />
      </header>

      {lockedBecause ? (
        <p className="flex shrink-0 items-center gap-2 border-b bg-muted/50 px-4 py-2 text-sm sm:px-6">
          <LockIcon className="size-4 shrink-0" /> {lockedBecause}
        </p>
      ) : null}

      {approvalText ? (
        <p
          className={cn(
            'flex shrink-0 items-start gap-2 border-b bg-muted/50 px-4 py-2 text-sm sm:px-6',
            (post.approval.state === 'CHANGES_REQUESTED' || post.approval.round?.overdue) && 'bg-warning/10',
          )}
        >
          {post.locked ? <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
          <span className="line-clamp-2 min-w-0 wrap-break-word">{approvalText}</span>
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row md:overflow-hidden">
        <main className="flex min-w-0 shrink-0 flex-col md:flex-1 md:shrink md:overflow-auto">
          {post.planItem ? (
            <Alert className="mx-4 mt-4 w-auto sm:mx-6">
              <AlertTitle>From the content plan: {post.planItem.title}</AlertTitle>
              <AlertDescription className="whitespace-pre-wrap">{post.planItem.description}</AlertDescription>
            </Alert>
          ) : null}
          {post.generationIssues.length ? (
            <Alert variant="warning" className="mx-4 mt-4 w-auto sm:mx-6">
              <TriangleAlertIcon />
              <AlertDescription>
                {post.generationIssues.map((issue) => (
                  <p key={issue}>{issue}</p>
                ))}
              </AlertDescription>
            </Alert>
          ) : null}
          <PostTextArea ref={textareaRef} value={draft.text} onChange={setText} readOnly={readOnly} />
          <PostMedia editor={editor} uploading={upload.uploading} readOnly={readOnly} />
        </main>

        <aside className="flex min-w-0 shrink-0 flex-col border-t bg-muted/30 p-4 md:w-2/5 md:max-w-140 md:overflow-auto md:border-t-0 md:border-l">
          <Tabs defaultValue="preview">
            <TabsList className="mb-2 w-full">
              <TabsTrigger value="preview">Preview</TabsTrigger>
              <TabsTrigger value="approval">Approval</TabsTrigger>
              <TabsTrigger value="comments">
                Comments{comments.open ? ` (${comments.open})` : ''}
              </TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>
            <TabsContent value="preview">
              <LinkedInPreview
                text={draft.text}
                media={draft.media}
                mediaTitle={draft.mediaTitle}
                authorName={profile?.name ?? post.author?.name ?? 'Your name'}
                authorImageUrl={profile ? profile.avatarUrl : (post.author?.imageUrl ?? null)}
              />
            </TabsContent>
            <TabsContent value="approval">
              <ApprovalPanel workspaceId={workspaceId} post={post} onPost={takeServerPost} />
            </TabsContent>
            <TabsContent value="comments">
              <PostComments
                state={comments}
                viewerId={viewerId}
                canResolveAll={post.canEdit}
                readOnly={Boolean(post.archivedAt)}
                hint={readers.length ? `${listNames(readers)} can read what you write during this step.` : null}
              />
            </TabsContent>
            <TabsContent value="history">
              <PostHistory workspaceId={workspaceId} editor={editor} readOnly={readOnly} />
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      <DecisionBar workspaceId={workspaceId} post={post} onPost={takeServerPost} />

      <footer className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-2 border-t px-3 py-2">
        {readOnly ? null : (
          <>
            <PostTextToolbar textareaRef={textareaRef} value={draft.text} onChange={setText} />
            <AddMediaButton onFiles={upload.add} disabled={upload.uploading > 0} />
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <span
            className={cn('text-sm tabular-nums text-muted-foreground', tooLong && 'font-semibold text-destructive')}
          >
            {draft.text.length.toLocaleString('en-US')} / {LINKEDIN_POST_CHAR_MAX.toLocaleString('en-US')}
            {tooLong ? <span className="sr-only"> characters, too long for LinkedIn</span> : null}
          </span>
          {options.profiles.length ? (
            <OptionSelect
              aria-label="LinkedIn profile"
              size="sm"
              className="max-w-56"
              options={[
                { value: NO_PROFILE, label: 'No profile' },
                ...options.profiles.map((p) => ({ value: p.id, label: p.name })),
              ]}
              value={draft.profileId ?? NO_PROFILE}
              onValueChange={(id) => change({ profileId: id === NO_PROFILE ? null : id }, 'now')}
              disabled={readOnly}
            />
          ) : null}
        </div>
      </footer>

      {upload.dialog}
      <ConflictDialog
        server={saveState.kind === 'conflict' ? saveState.server : null}
        mine={draft}
        onKeepMine={keepMine}
        onUseTheirs={takeServerPost}
      />
      <PostQualityScorePopover
        anchorEl={scoreAnchor}
        onClose={() => setScoreAnchor(null)}
        postText={draft.text}
        initialQualityReview={post.qualityReview}
        onReview={(text, signal) => postsService.qualityReview(workspaceId, post.id, text, signal)}
        onRemediate={(input, signal) => postsService.remediate(workspaceId, post.id, input, signal)}
        onReplacePostText={setTextFromAi}
        onReviewSaved={(qualityReview) => setPost((present) => ({ ...present, qualityReview }))}
      />
      {post.ideationSessionId && post.generationRunId ? (
        <EditorConversationFloatingCard
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          workspaceId={workspaceId}
          sessionId={post.ideationSessionId}
          runId={post.generationRunId}
          onPostTextRegenerated={setTextFromAi}
        />
      ) : null}
      <AlertDialog open={askLeave} onOpenChange={setAskLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              Your last change could not be saved. If you leave now, it is lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={leave}>
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
