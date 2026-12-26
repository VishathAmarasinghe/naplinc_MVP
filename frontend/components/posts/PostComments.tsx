'use client';

import * as React from 'react';
import { CheckIcon, ChevronRightIcon, RotateCcwIcon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime } from '@/lib/posts/postText';
import { APIService } from '@/services/api';
import { notificationsService } from '@/services/notificationsService';
import { postsService, type PostComment } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';

const MAX_LENGTH = 2000;

/** The comments of a post, loaded on opening and whenever the window gets the focus again. */
export function usePostComments(workspaceId: string, postId: string) {
  const [comments, setComments] = React.useState<PostComment[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  /** An answer that was asked for before a newer one is not shown. */
  const newest = React.useRef(0);

  const run = React.useCallback(async (ask: () => Promise<PostComment[]>) => {
    const mine = ++newest.current;
    const next = await ask();
    if (mine !== newest.current) return;
    setComments(next);
    setFailed(false);
  }, []);
  const load = React.useCallback(
    () =>
      run(() => postsService.comments(workspaceId, postId)).then(
        // Whoever sees the post has read what the bell and the email told about it
        () => notificationsService.markRead({ postId }).catch(() => {}),
        () => setFailed(true),
      ),
    [run, workspaceId, postId],
  );

  React.useEffect(() => {
    const onFocus = () => void load();
    onFocus();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  /** Sends something and shows the answer. True when it worked. */
  const send = async (ask: () => Promise<PostComment[]>): Promise<boolean> => {
    try {
      await run(ask);
      return true;
    } catch (error) {
      emitToast(APIService.getErrorMessage(error), 'error');
      return false;
    }
  };

  return {
    comments,
    failed,
    load,
    open: comments?.filter((c) => !c.parentId && !c.resolvedAt).length ?? 0,
    add: (text: string, parentId?: string) =>
      send(() => postsService.addComment(workspaceId, postId, { text, parentId })),
    resolve: (commentId: string, resolved: boolean) =>
      send(() => postsService.resolveComment(workspaceId, postId, commentId, resolved)),
  };
}

function CommentForm({
  label,
  placeholder,
  button,
  onSend,
  onCancel,
}: {
  label: string;
  placeholder: string;
  button: string;
  onSend: (text: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [text, setText] = React.useState('');
  const [sending, setSending] = React.useState(false);

  const submit = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    const sent = await onSend(text.trim());
    setSending(false);
    if (sent) setText('');
  };

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Textarea
        aria-label={label}
        placeholder={placeholder}
        value={text}
        maxLength={MAX_LENGTH}
        autoFocus={Boolean(onCancel)}
        className="min-h-16 bg-card"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit();
        }}
      />
      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={!text.trim() || sending}>
          {button}
        </Button>
      </div>
    </form>
  );
}

function CommentText({ comment }: { comment: PostComment }) {
  const name = comment.author?.name ?? comment.linkEmail ?? 'Former member';
  return (
    <div className="flex gap-2.5">
      <Avatar className="size-7">
        {comment.author?.imageUrl ? <AvatarImage src={comment.author.imageUrl} alt="" /> : null}
        <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-semibold">{name}</span>
          <time dateTime={comment.createdAt} className="text-xs text-muted-foreground">
            {formatDateTime(comment.createdAt)}
          </time>
        </p>
        <p className="text-sm wrap-break-word whitespace-pre-wrap">{comment.text}</p>
      </div>
    </div>
  );
}

function Thread({
  comment,
  replies,
  canResolve,
  readOnly,
  onReply,
  onResolve,
}: {
  comment: PostComment;
  replies: PostComment[];
  canResolve: boolean;
  readOnly: boolean;
  onReply: (text: string) => Promise<boolean>;
  onResolve: (resolved: boolean) => void;
}) {
  const [replying, setReplying] = React.useState(false);
  const solved = Boolean(comment.resolvedAt);

  const body = (
    <div className="flex flex-col gap-3">
      <CommentText comment={comment} />
      {replies.length ? (
        <div className="ml-3.5 flex flex-col gap-3 border-l pl-4">
          {replies.map((reply) => (
            <CommentText key={reply.id} comment={reply} />
          ))}
        </div>
      ) : null}
      {replying ? (
        <CommentForm
          label="Your reply"
          placeholder="Reply…"
          button="Reply"
          onCancel={() => setReplying(false)}
          onSend={async (text) => {
            const sent = await onReply(text);
            if (sent) setReplying(false);
            return sent;
          }}
        />
      ) : readOnly ? null : (
        <div className="flex gap-1">
          <Button variant="ghost" size="xs" onClick={() => setReplying(true)}>
            Reply
          </Button>
          {canResolve ? (
            <Button variant="ghost" size="xs" onClick={() => onResolve(!solved)}>
              {solved ? <RotateCcwIcon data-icon="inline-start" /> : <CheckIcon data-icon="inline-start" />}
              {solved ? 'Open again' : 'Mark as solved'}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );

  if (!solved) return <li className="rounded-lg border bg-card p-3">{body}</li>;
  return (
    <li className="rounded-lg border bg-card">
      <Collapsible>
        <CollapsibleTrigger className="group flex w-full items-center gap-2 p-3 text-left text-sm text-muted-foreground">
          <ChevronRightIcon className="size-4 shrink-0 group-data-panel-open:rotate-90" />
          <span className="shrink-0">Solved:</span>
          <span className="min-w-0 truncate">{comment.text}</span>
        </CollapsibleTrigger>
        <CollapsibleContent className="px-3 pb-3">{body}</CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** Threads, oldest first; solved ones are folded. */
export function PostComments({
  state,
  viewerId,
  canResolveAll,
  readOnly,
  hint,
}: {
  state: ReturnType<typeof usePostComments>;
  viewerId: string;
  canResolveAll: boolean;
  readOnly: boolean;
  /** Who else reads what is written now. */
  hint?: string | null;
}) {
  const { comments, failed, load, add, resolve } = state;
  if (!comments) {
    return failed ? (
      <div className="flex flex-col items-center gap-3 py-8 text-sm text-muted-foreground">
        The comments could not be loaded.
        <Button variant="outline" size="sm" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    ) : (
      <p className="py-8 text-center text-sm text-muted-foreground">Loading comments…</p>
    );
  }

  const threads = comments.filter((comment) => !comment.parentId);
  return (
    <div className="flex flex-col gap-4">
      {threads.length ? (
        <ul className="flex flex-col gap-3">
          {threads.map((comment) => (
            <Thread
              key={comment.id}
              comment={comment}
              replies={comments.filter((reply) => reply.parentId === comment.id)}
              canResolve={canResolveAll || comment.author?.id === viewerId}
              readOnly={readOnly}
              onReply={(text) => add(text, comment.id)}
              onResolve={(resolved) => void resolve(comment.id, resolved)}
            />
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">No comments yet.</p>
      )}
      {readOnly ? null : (
        <div className="flex flex-col gap-2">
          {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
          <CommentForm
            label="New comment"
            placeholder="Write a comment…"
            button="Comment"
            onSend={(text) => add(text)}
          />
        </div>
      )}
    </div>
  );
}
