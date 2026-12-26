'use client';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { ServerPost } from '@/services/postsService';
import type { PostDraft } from './usePostEditor';

function Side({ title, text, mediaCount }: { title: string; text: string; mediaCount: number }) {
  return (
    <section className="flex min-w-0 flex-1 flex-col gap-1.5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="max-h-64 overflow-auto rounded-lg border bg-muted/40 p-3 text-sm wrap-break-word whitespace-pre-wrap">
        {text || <span className="text-muted-foreground">No text</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        {mediaCount === 1 ? '1 file' : `${mediaCount} files`} · {text.length.toLocaleString()} characters
      </p>
    </section>
  );
}

/** Someone else saved first. Nothing is saved until the person picks a side. */
export function ConflictDialog({
  server,
  mine,
  onKeepMine,
  onUseTheirs,
}: {
  server: ServerPost | null;
  mine: PostDraft;
  onKeepMine: (server: ServerPost) => void;
  onUseTheirs: (server: ServerPost) => void;
}) {
  return (
    <AlertDialog open={Boolean(server)}>
      <AlertDialogContent className="max-h-[90svh] overflow-y-auto data-[size=default]:max-w-[calc(100vw-2rem)] data-[size=default]:sm:max-w-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle>This post was changed in the meantime</AlertDialogTitle>
          <AlertDialogDescription>
            {server?.locked
              ? 'It was sent to review or approved while you were editing, so your last change cannot be saved. Copy it first if you still need it.'
              : 'Another version was saved while you were editing. Choose which one goes on. If you still need something from the other one, copy it first.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {server ? (
          <>
            <div className="flex flex-col gap-4 sm:flex-row">
              <Side title="Mine" text={mine.text} mediaCount={mine.media.length} />
              <Side title="Theirs" text={server.text} mediaCount={server.media.length} />
            </div>
            <AlertDialogFooter>
              <Button variant="outline" onClick={() => onUseTheirs(server)}>
                Use theirs
              </Button>
              {server.locked ? null : <Button onClick={() => onKeepMine(server)}>Keep mine</Button>}
            </AlertDialogFooter>
          </>
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}
