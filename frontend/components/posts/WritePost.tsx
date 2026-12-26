'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { FileUpIcon, PenLineIcon, RefreshCwIcon, SparklesIcon } from 'lucide-react';
import { APIService } from '@/services/api';
import { postsService } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';
import { ImportDraftsDialog } from './ImportDraftsDialog';
import { NoPostsForClient, useWorkspaceRole } from './PostsList';

/** The four ways to start a post. */
export function WritePost() {
  const router = useRouter();
  const { workspaceId, isClient } = useWorkspaceRole();
  const [importing, setImporting] = React.useState(false);
  /** A double click must not make two posts. */
  const [creating, setCreating] = React.useState(false);

  if (!workspaceId) return null;
  if (isClient) return <NoPostsForClient />;

  const writeByHand = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const post = await postsService.create(workspaceId);
      router.push(`/posts/${post.id}`);
    } catch (error) {
      setCreating(false);
      emitToast(APIService.getErrorMessage(error), 'error');
    }
  };

  const ways = [
    {
      icon: PenLineIcon,
      title: 'Write by hand',
      description: 'Start with an empty post.',
      start: () => void writeByHand(),
    },
    {
      icon: SparklesIcon,
      title: 'Generate with AI',
      description: 'From an idea, a template, an interview or a chat.',
      start: () => router.push('/content-creation/post-generation'),
    },
    {
      icon: RefreshCwIcon,
      title: 'Repurpose a document or link',
      description: 'Turn something you already have into a post.',
      start: () => router.push('/content-creation/content-repurpose'),
    },
    {
      icon: FileUpIcon,
      title: 'Upload several drafts',
      description: 'From CSV or text files.',
      start: () => setImporting(true),
    },
  ];

  return (
    <>
      <div className="grid grid-cols-1 gap-4 @xl/page:grid-cols-2 @min-[100rem]/page:grid-cols-4">
        {ways.map(({ icon: Icon, title, description, start }) => (
          <button
            key={title}
            type="button"
            onClick={start}
            className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 text-left outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">{title}</span>
              <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
          </button>
        ))}
      </div>
      <ImportDraftsDialog workspaceId={workspaceId} open={importing} onClose={() => setImporting(false)} />
    </>
  );
}
