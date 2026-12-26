'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  MessageSquareIcon,
  PenLineIcon,
  Trash2Icon,
} from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatDateTime, postTitle } from '@/lib/posts/postText';
import { APIService } from '@/services/api';
import { postsService, type PostListItem, type PostOptions } from '@/services/postsService';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth';
import { emitToast } from '@/utils/toastEvents';
import { FILTERS, PostsFilters, toQuery, type PostFilters } from './PostsFilters';
import { ApprovalBadge } from './approval/ApprovalBadge';
import { StatusDot } from './StatusDot';

const PAGE_SIZE = 25;

type Page = { key: string; items: PostListItem[]; nextCursor: string | null; error?: string };

function PostRow({
  post,
  onArchive,
  onRestore,
  onDelete,
}: {
  post: PostListItem;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const title = postTitle(post.text);
  const rest = post.text.trim().slice(title.length).replace(/\s+/g, ' ').trim();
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
          {title}
        </Link>
        {rest ? <p className="truncate text-sm text-muted-foreground">{rest}</p> : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <Badge variant="outline">
            <StatusDot color={post.status.color} />
            {post.status.name}
          </Badge>
          <ApprovalBadge approval={post.approval} />
          <span>{post.author?.name ?? 'Former member'}</span>
          {post.profile ? <span>for {post.profile.name}</span> : null}
          <span>Changed {formatDateTime(post.updatedAt)}</span>
          {post.mediaCount > 1 ? <span>{post.mediaCount} images</span> : null}
          {post.commentCount ? (
            <span className="flex items-center gap-1">
              <MessageSquareIcon className="size-3.5" aria-label="Comments" /> {post.commentCount}
            </span>
          ) : null}
        </div>
      </div>
      {post.canEdit ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon-sm" className="relative z-1" aria-label={`More for ${title}`} />}
          >
            <EllipsisVerticalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            {post.archivedAt ? (
              <>
                <DropdownMenuItem onClick={onRestore}>
                  <ArchiveRestoreIcon /> Restore
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={onDelete}>
                  <Trash2Icon /> Delete for good
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem onClick={onArchive}>
                <ArchiveIcon /> Archive
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}

function List({ workspaceId, isClient }: { workspaceId: string; isClient: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const key = params.toString();
  const filters = React.useMemo(() => {
    const present = new URLSearchParams(key);
    return Object.fromEntries(FILTERS.flatMap((name) => (present.get(name) ? [[name, present.get(name)]] : []))) as PostFilters;
  }, [key]);
  const archived = filters.archived === 'true';
  const filtered = FILTERS.some((name) => name !== 'archived' && filters[name]);

  const [options, setOptions] = React.useState<PostOptions | null>(null);
  const [page, setPage] = React.useState<Page | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [toDelete, setToDelete] = React.useState<PostListItem | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    postsService.options(workspaceId).then(
      (next) => !cancelled && setOptions(next),
      () => {}, // The list itself says what is wrong
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, attempt]);

  React.useEffect(() => {
    const abort = new AbortController();
    postsService.list(workspaceId, { ...toQuery(filters), limit: PAGE_SIZE }, abort.signal).then(
      (next) => setPage({ key, ...next }),
      (error) => {
        if (abort.signal.aborted) return;
        setPage({ key, items: [], nextCursor: null, error: APIService.getErrorMessage(error) });
      },
    );
    return () => abort.abort();
  }, [workspaceId, filters, key, attempt]);

  const loading = page?.key !== key;

  const setFilters = (change: PostFilters) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(change)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const loadMore = async () => {
    if (!page?.nextCursor) return;
    setLoadingMore(true);
    try {
      const next = await postsService.list(workspaceId, {
        ...toQuery(filters),
        limit: PAGE_SIZE,
        cursor: page.nextCursor,
      });
      // The filters may have changed in the meantime
      setPage((present) => {
        if (present?.key !== key) return present;
        const known = new Set(present.items.map((item) => item.id));
        return { ...next, key, items: [...present.items, ...next.items.filter((item) => !known.has(item.id))] };
      });
    } catch (error) {
      emitToast(APIService.getErrorMessage(error), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  /** Does something with a post that takes it out of the present list. */
  const takeOut = async (post: PostListItem, act: () => Promise<unknown>, message: string) => {
    try {
      await act();
      setPage((present) => present && { ...present, items: present.items.filter((item) => item.id !== post.id) });
      emitToast(message, 'success');
    } catch (error) {
      emitToast(APIService.getErrorMessage(error), 'error');
    }
  };

  let body: React.ReactNode;
  if (!page || (loading && !page.items.length)) {
    body = (
      <div className="flex justify-center py-16" role="status" aria-label="Loading posts">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  } else if (page.error) {
    body = (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>The posts could not be loaded</EmptyTitle>
          <EmptyDescription>{page.error}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    );
  } else if (isClient && !filtered && !page.items.length) {
    body = <NoPostsForClient />;
  } else if (!page.items.length && !page.nextCursor) {
    body = (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">{archived ? <ArchiveIcon /> : <PenLineIcon />}</EmptyMedia>
          <EmptyTitle>{filtered ? 'No posts match' : archived ? 'The archive is empty' : 'No posts yet'}</EmptyTitle>
          {filtered || archived ? null : (
            <EmptyDescription>Everything you write or generate is kept here.</EmptyDescription>
          )}
        </EmptyHeader>
        {filtered || archived ? null : (
          <EmptyContent>
            <Link href="/posts/new" className={buttonVariants()}>
              Write post
            </Link>
          </EmptyContent>
        )}
      </Empty>
    );
  } else {
    body = (
      <div className={loading ? 'opacity-60' : undefined} aria-busy={loading}>
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {page.items.map((post) => (
            <PostRow
              key={post.id}
              post={post}
              onArchive={() => void takeOut(post, () => postsService.archive(workspaceId, post.id), 'Moved to the archive.')}
              onRestore={() => void takeOut(post, () => postsService.unarchive(workspaceId, post.id), 'The post is back in your list.')}
              onDelete={() => setToDelete(post)}
            />
          ))}
        </ul>
        {page.nextCursor ? (
          <div className="flex justify-center pt-4">
            <Button variant="outline" disabled={loadingMore || loading} onClick={() => void loadMore()}>
              {loadingMore ? 'Loading…' : 'Show more'}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <PostsFilters filters={filters} options={options} onChange={setFilters} />
        {isClient ? null : (
          <ToggleGroup
            variant="outline"
            spacing={0}
            aria-label="Which posts"
            value={[archived ? 'archived' : 'active']}
            onValueChange={([next]) => next && setFilters({ archived: next === 'archived' ? 'true' : undefined })}
          >
            <ToggleGroupItem value="active">Active</ToggleGroupItem>
            <ToggleGroupItem value="archived">Archived</ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>
      {body}
      <AlertDialog open={Boolean(toDelete)} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post for good?</AlertDialogTitle>
            <AlertDialogDescription>
              “{toDelete ? postTitle(toDelete.text).slice(0, 80) : ''}” and its comments and history are deleted. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (toDelete) {
                  void takeOut(toDelete, () => postsService.remove(workspaceId, toDelete.id), 'The post was deleted.');
                }
                setToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** What clients see until posts are sent to them for approval. */
export function NoPostsForClient() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileTextIcon />
        </EmptyMedia>
        <EmptyTitle>No posts were sent to you yet</EmptyTitle>
        <EmptyDescription>Posts that wait for your approval will be shown here.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function useWorkspaceRole(): {
  workspaceId: string | null;
  isClient: boolean;
  /** May change the settings of the workspace. */
  isManager: boolean;
} {
  const { user } = useAppSelector(selectAuth);
  const workspaceId = (user?.activeWorkspaceId as string | undefined) ?? null;
  const workspaces = (user?.workspaces ?? []) as { id: string; roleKey: string }[];
  const role = workspaces.find((w) => w.id === workspaceId)?.roleKey;
  return { workspaceId, isClient: role === 'CLIENT', isManager: role === 'OWNER' || role === 'ADMIN' };
}

/** All posts of the active workspace, with search and filters. */
export function PostsList() {
  const { workspaceId, isClient } = useWorkspaceRole();
  if (!workspaceId) return null;
  return <List key={workspaceId} workspaceId={workspaceId} isClient={isClient} />;
}
