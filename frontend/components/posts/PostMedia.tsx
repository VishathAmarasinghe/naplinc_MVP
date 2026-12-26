'use client';

import * as React from 'react';
import { ArrowLeftIcon, ArrowRightIcon, FileTextIcon, ImagePlusIcon, XIcon } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { imageToPng } from '@/lib/posts/imageToPng';
import { APIService } from '@/services/api';
import { postsService, type PostMediaItem } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';
import type { PostEditorState } from './usePostEditor';

const MAX_IMAGES = 20;
const MAX_BYTES = 25 * 1024 * 1024;
const PDF = 'application/pdf';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const ACCEPT = [...IMAGE_TYPES, PDF].join(',');

const isPdf = (media: PostMediaItem[]) => media[0]?.mimeType === PDF;

/** Why these files cannot be added together, as a sentence for the user. */
function filesProblem(files: File[]): string | null {
  const pdfs = files.filter((file) => file.type === PDF).length;
  if (files.some((file) => file.type !== PDF && !IMAGE_TYPES.includes(file.type))) {
    return 'Choose JPG, PNG, GIF or WebP images, or a PDF.';
  }
  if (pdfs && files.length > 1) return 'Choose either images or one PDF.';
  if (files.some((file) => file.size > MAX_BYTES)) return 'A file can be at most 25 MB.';
  return null;
}

/** Uploads files and puts them on the post. Images are added; a PDF takes the place of images, and the other way round. */
export function usePostMediaUpload(workspaceId: string, { latest, change }: PostEditorState) {
  const [uploading, setUploading] = React.useState(0);
  const [toReplace, setToReplace] = React.useState<File[] | null>(null);

  const upload = async (files: File[]) => {
    setUploading((n) => n + files.length);
    const results = await Promise.allSettled(
      files.map(async (file) =>
        postsService.uploadMedia(workspaceId, file.type === 'image/webp' ? await imageToPng(file) : file),
      ),
    );
    setUploading((n) => n - files.length);

    const failed = results.find((result) => result.status === 'rejected');
    if (failed) emitToast(`A file was not uploaded. ${APIService.getErrorMessage(failed.reason)}`, 'error');
    const added = results.flatMap((result) =>
      result.status === 'fulfilled' ? [{ ...result.value, altText: '' }] : [],
    );
    if (!added.length) return;

    // The draft may have changed during the upload
    const present = latest().media;
    if (isPdf(added)) {
      const mediaTitle = files[0].name.replace(/\.pdf$/i, '').trim().slice(0, 200) || 'Document';
      change({ media: added, mediaTitle }, 'now');
      return;
    }
    const media = [...(isPdf(present) ? [] : present), ...added];
    if (media.length > MAX_IMAGES) emitToast(`Only the first ${MAX_IMAGES} images were kept.`, 'warning');
    change({ media: media.slice(0, MAX_IMAGES), mediaTitle: null }, 'now');
  };

  const add = (files: File[]) => {
    if (!files.length) return;
    const present = latest().media;
    const pdf = files[0].type === PDF;
    const kept = pdf || isPdf(present) ? 0 : present.length;
    const problem =
      filesProblem(files) ??
      (kept + files.length > MAX_IMAGES ? `A post can have at most ${MAX_IMAGES} images.` : null);
    if (problem) emitToast(problem, 'error');
    else if (present.length && (pdf || isPdf(present))) setToReplace(files);
    else void upload(files);
  };

  const dialog = (
    <AlertDialog open={Boolean(toReplace)} onOpenChange={(open) => !open && setToReplace(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Replace the files of this post?</AlertDialogTitle>
          <AlertDialogDescription>
            A post has either images or one PDF. The present files are taken off the post.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (toReplace) void upload(toReplace);
              setToReplace(null);
            }}
          >
            Replace
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { add, uploading, dialog };
}

/** The button that opens the file chooser. */
export function AddMediaButton({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled?: boolean }) {
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="ghost" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
        <ImagePlusIcon data-icon="inline-start" />
        Media
      </Button>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        aria-label="Add images or a PDF"
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
    </>
  );
}

function PdfCard({ item, editor, readOnly }: { item: PostMediaItem; editor: PostEditorState; readOnly: boolean }) {
  const { draft, change } = editor;
  const id = React.useId();
  // An empty title is not sent: LinkedIn needs one, and the last one stays saved
  const [title, setTitle] = React.useState(draft.mediaTitle ?? '');
  const [known, setKnown] = React.useState(draft.mediaTitle);
  if (known !== draft.mediaTitle) {
    setKnown(draft.mediaTitle);
    setTitle(draft.mediaTitle ?? '');
  }
  return (
    <div className="flex items-start gap-3 rounded-lg border p-3">
      <a href={item.url} target="_blank" rel="noreferrer" aria-label="Open the PDF" className="mt-5">
        <FileTextIcon className="size-8 text-muted-foreground" />
      </a>
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="mb-1 text-xs">
          Title of the PDF
        </Label>
        <Input
          id={id}
          value={title}
          maxLength={200}
          readOnly={readOnly}
          aria-invalid={!title.trim()}
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) {
              setKnown(e.target.value);
              change({ mediaTitle: e.target.value });
            }
          }}
        />
        {!title.trim() ? <p className="mt-1 text-xs text-destructive">The PDF needs a title.</p> : null}
      </div>
      {readOnly ? null : (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Remove the PDF"
          onClick={() => change({ media: [], mediaTitle: null }, 'now')}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}

/** The files of the post: images with order and description, or one PDF with its title. */
export function PostMedia({
  editor,
  uploading,
  readOnly,
}: {
  editor: PostEditorState;
  uploading: number;
  readOnly: boolean;
}) {
  const { draft, change } = editor;
  const { media } = draft;

  const move = (from: number, to: number) => {
    const next = [...media];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    change({ media: next }, 'now');
  };

  if (!media.length && !uploading) return null;
  return (
    <section aria-label="Media" className="flex flex-col gap-3 px-4 pb-4 sm:px-6">
      {isPdf(media) ? (
        <PdfCard key={media[0].assetId} item={media[0]} editor={editor} readOnly={readOnly} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {media.map((item, i) => (
            <li key={`${item.assetId}-${i}`} className="flex flex-col overflow-hidden rounded-lg border">
              <div className="relative aspect-video bg-muted">
                <img src={item.url} alt={item.altText} className="size-full object-contain" />
                {readOnly ? null : (
                  <div className="absolute inset-x-1 top-1 flex gap-1">
                    <Button
                      variant="secondary"
                      size="icon-xs"
                      aria-label={`Move image ${i + 1} forward`}
                      disabled={i === 0}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowLeftIcon />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon-xs"
                      aria-label={`Move image ${i + 1} back`}
                      disabled={i === media.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowRightIcon />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon-xs"
                      className="ml-auto"
                      aria-label={`Remove image ${i + 1}`}
                      onClick={() => change({ media: media.filter((_, at) => at !== i) }, 'now')}
                    >
                      <XIcon />
                    </Button>
                  </div>
                )}
              </div>
              <Input
                className="rounded-none border-0 shadow-none"
                aria-label={`Description of image ${i + 1} for blind readers`}
                placeholder={readOnly ? 'No description' : 'Describe for blind readers'}
                value={item.altText}
                maxLength={4000}
                readOnly={readOnly}
                onChange={(e) => {
                  const altText = e.target.value;
                  change({ media: media.map((other, at) => (at === i ? { ...other, altText } : other)) });
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {uploading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> {uploading === 1 ? 'Uploading 1 file…' : `Uploading ${uploading} files…`}
        </p>
      ) : null}
    </section>
  );
}
