'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FileXIcon } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { APIService } from '@/services/api';
import { errorStatus, postsService, type PostDetail, type PostOptions } from '@/services/postsService';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectAuth, switchWorkspace } from '@/store/slices/auth';
import { PostEditor } from './PostEditor';
import { useWorkspaceRole } from './PostsList';
import { PostReview } from './PostReview';

type Loaded =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'post'; post: PostDetail; options: PostOptions };

function LoadedPost({ workspaceId, postId, viewerId }: { workspaceId: string; postId: string; viewerId: string }) {
  const [loaded, setLoaded] = React.useState<Loaded>({ kind: 'loading' });
  const [attempt, setAttempt] = React.useState(0);
  const { isClient } = useWorkspaceRole();

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([postsService.get(workspaceId, postId), postsService.options(workspaceId)]).then(
      ([post, options]) => !cancelled && setLoaded({ kind: 'post', post, options }),
      (error) => {
        if (cancelled) return;
        const missing = [403, 404].includes(errorStatus(error) ?? 0);
        setLoaded(missing ? { kind: 'missing' } : { kind: 'error', message: APIService.getErrorMessage(error) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, postId, attempt]);

  if (loaded.kind === 'post' && isClient) {
    return <PostReview workspaceId={workspaceId} initialPost={loaded.post} viewerId={viewerId} />;
  }
  if (loaded.kind === 'post') {
    return (
      <PostEditor
        workspaceId={workspaceId}
        initialPost={loaded.post}
        options={loaded.options}
        viewerId={viewerId}
      />
    );
  }
  if (loaded.kind === 'missing') return <PostMissing />;
  if (loaded.kind === 'error') {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>The post could not be loaded</EmptyTitle>
          <EmptyDescription>{loaded.message}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            onClick={() => {
              setLoaded({ kind: 'loading' });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  return <PostLoading />;
}

export function PostLoading() {
  return (
    <div className="flex flex-1 items-center justify-center" role="status" aria-label="Loading">
      <Spinner className="size-8 text-primary" />
    </div>
  );
}

export function PostMissing() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileXIcon />
        </EmptyMedia>
        <EmptyTitle>This post does not exist or was deleted</EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Link href="/posts" className={buttonVariants({ variant: 'outline' })}>
          All posts
        </Link>
      </EmptyContent>
    </Empty>
  );
}

/** The post of the address. `?workspace=` names its workspace, which becomes the active one. */
export function PostPage({ postId }: { postId: string }) {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector(selectAuth);
  const wanted = useSearchParams().get('workspace');
  const [failed, setFailed] = React.useState<string | null>(null);

  const active = user?.activeWorkspaceId as string | undefined;
  const isMember = ((user?.workspaces ?? []) as { id: string }[]).some(({ id }) => id === wanted);
  const target = wanted && wanted !== active && isMember ? wanted : null;

  React.useEffect(() => {
    if (!target) return;
    let cancelled = false;
    dispatch(switchWorkspace(target))
      .unwrap()
      .catch(() => !cancelled && setFailed(target));
    return () => {
      cancelled = true;
    };
  }, [dispatch, target]);

  if (!user || (target && failed !== target)) return <PostLoading />;
  if (!active || (wanted && wanted !== active)) return <PostMissing />;
  return (
    <LoadedPost key={`${active}/${postId}`} workspaceId={active} postId={postId} viewerId={user.id as string} />
  );
}
