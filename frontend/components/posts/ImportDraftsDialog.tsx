'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { UploadIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { APIService } from '@/services/api';
import { postsService, type ImportedDraft, type ImportFile } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';

const MAX_BYTES = 5 * 1024 * 1024;

/** Reads CSV or text files, shows the drafts in them, and creates a post from each. */
export function ImportDraftsDialog({
  workspaceId,
  open,
  onClose,
}: {
  workspaceId: string;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const input = React.useRef<HTMLInputElement>(null);
  const [files, setFiles] = React.useState<ImportFile[]>([]);
  const [drafts, setDrafts] = React.useState<ImportedDraft[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const close = () => {
    if (busy) return;
    setFiles([]);
    setDrafts([]);
    setError(null);
    onClose();
  };

  const read = async (chosen: File[]) => {
    if (!chosen.length) return;
    setDrafts([]);
    setError(null);
    if (chosen.reduce((sum, file) => sum + file.size, 0) > MAX_BYTES) {
      setError('These files are larger than 5 MB together.');
      return;
    }
    setBusy(true);
    try {
      const next = await Promise.all(chosen.map(async (file) => ({ name: file.name, content: await file.text() })));
      const found = await postsService.import(workspaceId, next, true);
      setFiles(next);
      setDrafts(found.drafts);
    } catch (e) {
      setError(APIService.getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    setBusy(true);
    try {
      const { created } = await postsService.import(workspaceId, files, false);
      emitToast(created === 1 ? '1 post was created.' : `${created} posts were created.`, 'success');
      router.push('/posts');
    } catch (e) {
      setError(APIService.getErrorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[90svh] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Upload several drafts</DialogTitle>
          <DialogDescription>
            Text files (.txt, .md) become one post each. In a CSV file every row becomes a post; it needs a column with
            the name “text”.
          </DialogDescription>
        </DialogHeader>

        <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          <UploadIcon data-icon="inline-start" />
          {drafts.length ? 'Choose other files' : 'Choose files'}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".csv,.txt,.md"
          multiple
          hidden
          aria-label="Draft files"
          onChange={(e) => {
            void read(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {drafts.length ? (
          <>
            <ol className="flex max-h-[45svh] flex-col divide-y overflow-auto rounded-lg border" aria-label="Drafts">
              {drafts.map((draft, i) => (
                <li key={i} className="px-3 py-2">
                  <p className="line-clamp-3 text-sm wrap-break-word whitespace-pre-wrap">{draft.text}</p>
                  <p className="text-xs text-muted-foreground">
                    {draft.source} · {draft.text.length.toLocaleString('en-US')} characters
                  </p>
                </li>
              ))}
            </ol>
            <DialogFooter>
              <Button disabled={busy} onClick={() => void create()}>
                {drafts.length === 1 ? 'Create 1 post' : `Create ${drafts.length} posts`}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
