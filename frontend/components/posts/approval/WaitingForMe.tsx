'use client';

import * as React from 'react';
import Link from 'next/link';
import { ClipboardCheckIcon, FileTextIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { formatDeadline } from '@/lib/posts/approvalText';
import { postTitle } from '@/lib/posts/postText';
import { APIService } from '@/services/api';
import { postsService, type PostListItem } from '@/services/postsService';
import { useWorkspaceRole } from '../PostsList';

type Loaded = { items: PostListItem[] } | { error: string } | null;

function WaitingPost({ post }: { post: PostListItem }) {
  const { approval } = post;
  return (
    <li className="relative flex items-start gap-3 p-3 hover:bg-muted/50 sm:gap-4">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
        {post.thumbnailUrl ? (
          <img src={post.thumbnailUrl} alt="" className="size-full object-cover" />
        ) : (
          <FileTextIcon className="size-5 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <Link
          href={`/posts/${post.id}`}
          className="block truncate text-sm font-semibold outline-none after:absolute after:inset-0 focus-visible:underline"
        >
          {postTitle(post.text)}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{post.author?.name ?? 'Former member'}</span>
          {approval?.stepName ? <span>{approval.stepName}</span> : null}
          {approval?.dueAt ? <span>Due {formatDeadline(approval.dueAt)}</span> : null}
          {approval?.overdue ? <Badge variant="destructive">Overdue</Badge> : null}
        </div>
      </div>
    </li>
  );
}

function List({ workspaceId }: { workspaceId: string }) {
  const [loaded, setLoaded] = React.useState<Loaded>(null);

  const load = React.useCallback(
    () =>
      postsService.waiting(workspaceId).then(
        ({ items }) => setLoaded({ items }),
        // A list that is on the screen stays there
        (error) => setLoaded((present) => (present && 'items' in present ? present : { error: APIService.getErrorMessage(error) })),
      ),
    [workspaceId],
  );
  React.useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  if (!loaded) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  }
  if ('error' in loaded) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>The posts could not be loaded</EmptyTitle>
          <EmptyDescription>{loaded.error}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  if (!loaded.items.length) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ClipboardCheckIcon />
          </EmptyMedia>
          <EmptyTitle>Nothing waits for you</EmptyTitle>
          <EmptyDescription>When someone asks you to review a post, it is shown here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {loaded.items.map((post) => (
        <WaitingPost key={post.id} post={post} />
      ))}
    </ul>
  );
}

/** The posts that wait for the answer of the person who is signed in. */
export function WaitingForMe() {
  const { workspaceId } = useWorkspaceRole();
  return workspaceId ? <List key={workspaceId} workspaceId={workspaceId} /> : null;
}
