'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { formatDeadline } from '@/lib/posts/approvalText';
import { postTitle } from '@/lib/posts/postText';
import { postsService, type PostDetail } from '@/services/postsService';
import { DecisionBar } from './approval/DecisionBar';
import { LinkedInPreview } from './LinkedInPreview';
import { PostComments, usePostComments } from './PostComments';
import { StatusDot } from './StatusDot';

/** A post for a client: how it will look, the comments, and their answer. */
export function PostReview({
  workspaceId,
  initialPost,
  viewerId,
}: {
  workspaceId: string;
  initialPost: PostDetail;
  viewerId: string;
}) {
  const router = useRouter();
  const { setHideChrome } = useLayoutChrome();
  const [post, setPost] = React.useState(initialPost);
  const comments = usePostComments(workspaceId, post.id);
  const { mine, round } = post.approval;
  const { load } = comments;

  React.useLayoutEffect(() => {
    setHideChrome(true);
    return () => setHideChrome(false);
  }, [setHideChrome]);

  React.useEffect(() => {
    const refresh = () => void postsService.get(workspaceId, initialPost.id).then(setPost, () => {});
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [workspaceId, initialPost.id]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2">
        <Button variant="ghost" size="icon-sm" aria-label="Back to waiting posts" onClick={() => router.push('/approvals')}>
          <ArrowLeftIcon />
        </Button>
        <h1 className="min-w-0 flex-1 basis-40 truncate text-base font-semibold">{postTitle(post.text)}</h1>
        {mine && round?.dueAt ? (
          <span className={round.overdue ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
            {round.overdue ? 'Overdue since' : 'Due'} {formatDeadline(round.dueAt)}
          </span>
        ) : null}
        <Badge variant="outline">
          <StatusDot color={post.status.color} />
          {post.status.name}
        </Badge>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row md:overflow-hidden">
        <main className="min-w-0 shrink-0 bg-muted/30 p-4 md:flex-1 md:shrink md:overflow-auto sm:p-6">
          <LinkedInPreview
            text={post.text}
            media={post.media}
            mediaTitle={post.mediaTitle}
            authorName={post.profile?.name ?? post.author?.name ?? 'The author'}
            authorImageUrl={post.profile ? post.profile.avatarUrl : (post.author?.imageUrl ?? null)}
          />
        </main>
        <aside className="shrink-0 border-t p-4 md:w-96 md:overflow-auto md:border-t-0 md:border-l">
          <h2 className="mb-3 text-sm font-semibold">Comments</h2>
          <PostComments state={comments} viewerId={viewerId} canResolveAll={false} readOnly={!mine} />
        </aside>
      </div>
      <DecisionBar
        workspaceId={workspaceId}
        post={post}
        onPost={(next) => {
          setPost(next);
          void load();
        }}
      />
    </div>
  );
}
