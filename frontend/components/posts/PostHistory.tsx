'use client';

import * as React from 'react';
import { FileClockIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { approvalEventText, eventActor } from '@/lib/posts/approvalText';
import { formatDateTime, postTitle } from '@/lib/posts/postText';
import { APIService } from '@/services/api';
import {
  conflictPost,
  postsService,
  type PostEvent,
  type PostOrigin,
  type PostVersion,
} from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';
import type { PostEditorState } from './usePostEditor';

const CREATED_FROM: Record<PostOrigin, string> = {
  MANUAL: 'created the post',
  GENERATION: 'created the post with AI',
  PLAN_ITEM: 'created the post from the content plan',
  REPURPOSE: 'created the post from a document or link',
  IMPORT: 'uploaded the draft',
};

function describe({ type, data }: PostEvent): string {
  switch (type) {
    case 'CREATED':
      return CREATED_FROM[data.origin ?? 'MANUAL'];
    case 'EDITED':
      return 'changed the post';
    case 'STATUS_CHANGED':
      return `moved the post from ${data.from} to ${data.to}`;
    case 'RESTORED':
      return data.versionCreatedAt
        ? `restored the version of ${formatDateTime(data.versionCreatedAt)}`
        : 'restored an old version';
    case 'ARCHIVED':
      return 'archived the post';
    case 'UNARCHIVED':
      return 'took the post out of the archive';
    default:
      return approvalEventText({ type, data }) ?? 'changed the post';
  }
}

type Entry = { at: string } & ({ event: PostEvent } | { version: PostVersion });

function VersionDialog({
  version,
  onClose,
  onRestore,
  restoring,
}: {
  version: PostVersion | null;
  onClose: () => void;
  onRestore: ((version: PostVersion) => void) | null;
  restoring: boolean;
}) {
  return (
    <Dialog open={Boolean(version)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        {version ? (
          <>
            <DialogHeader>
              <DialogTitle>Version of {formatDateTime(version.createdAt)}</DialogTitle>
              <DialogDescription>Written by {version.author?.name ?? 'a former member'}</DialogDescription>
            </DialogHeader>
            <div className="rounded-lg border bg-muted/40 p-3 text-sm wrap-break-word whitespace-pre-wrap">
              {version.content.text || <span className="text-muted-foreground">No text</span>}
            </div>
            {version.content.media.length ? (
              <ul className="grid grid-cols-4 gap-2">
                {version.content.media.map((item, i) => (
                  <li key={`${item.assetId}-${i}`} className="overflow-hidden rounded-md border text-xs">
                    {item.mimeType.startsWith('image/') ? (
                      <img src={item.url} alt={item.altText} className="aspect-square w-full object-cover" />
                    ) : (
                      <a href={item.url} target="_blank" rel="noreferrer" className="block p-2 underline">
                        {version.content.mediaTitle || 'PDF'}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            {onRestore ? (
              <DialogFooter>
                <Button disabled={restoring} onClick={() => onRestore(version)}>
                  Restore this version
                </Button>
              </DialogFooter>
            ) : null}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Who did what, together with the kept versions, newest first. */
export function PostHistory({
  workspaceId,
  editor,
  readOnly,
}: {
  workspaceId: string;
  editor: PostEditorState;
  readOnly: boolean;
}) {
  const { post, flush, revision, takeServerPost } = editor;
  const [entries, setEntries] = React.useState<Entry[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [shown, setShown] = React.useState<PostVersion | null>(null);
  const [restoring, setRestoring] = React.useState(false);

  // Loaded again after each save, so the list is never behind the text
  React.useEffect(() => {
    let cancelled = false;
    Promise.all([postsService.events(workspaceId, post.id), postsService.versions(workspaceId, post.id)]).then(
      ([events, versions]) => {
        if (cancelled) return;
        const next: Entry[] = [
          ...events.map((event) => ({ at: event.createdAt, event })),
          ...versions.map((version) => ({ at: version.createdAt, version })),
        ];
        setEntries(next.sort((a, b) => b.at.localeCompare(a.at)));
        setError(null);
      },
      (e) => !cancelled && setError(APIService.getErrorMessage(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, post.id, post.revision]);

  const restore = async (version: PostVersion) => {
    setRestoring(true);
    try {
      // The text on the screen becomes a version first
      await flush();
    } catch {
      emitToast('Your last change is not saved yet. Save it first, then restore.', 'warning');
      setRestoring(false);
      return;
    }
    try {
      takeServerPost(await postsService.restore(workspaceId, post.id, version.id, revision()));
      setShown(null);
      emitToast('The version was restored.', 'success');
    } catch (e) {
      const present = conflictPost(e);
      if (present) {
        takeServerPost(present);
        emitToast('Someone else changed the post just now. Look at it, then try again.', 'warning');
      } else emitToast(APIService.getErrorMessage(e), 'error');
    } finally {
      setRestoring(false);
    }
  };

  if (error && !entries) return <p className="py-8 text-center text-sm text-muted-foreground">{error}</p>;
  if (!entries) return <p className="py-8 text-center text-sm text-muted-foreground">Loading history…</p>;

  return (
    <>
      <ol className="flex flex-col gap-1">
        {entries.map((entry) =>
          'event' in entry ? (
            <li key={entry.event.id} className="px-2 py-1.5 text-sm wrap-break-word">
              <span className="font-semibold">{eventActor(entry.event)}</span>{' '}
              {describe(entry.event)}
              <time dateTime={entry.at} className="block text-xs text-muted-foreground">
                {formatDateTime(entry.at)}
              </time>
            </li>
          ) : (
            <li key={entry.version.id}>
              <Button
                variant="outline"
                className="h-auto w-full justify-start gap-2 py-2 text-left font-normal"
                onClick={() => setShown(entry.version)}
              >
                <FileClockIcon className="text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{postTitle(entry.version.content.text)}</span>
                  <span className="block text-xs text-muted-foreground">Version · {formatDateTime(entry.at)}</span>
                </span>
              </Button>
            </li>
          ),
        )}
      </ol>
      <VersionDialog
        version={shown}
        onClose={() => setShown(null)}
        onRestore={readOnly ? null : (version) => void restore(version)}
        restoring={restoring}
      />
    </>
  );
}
