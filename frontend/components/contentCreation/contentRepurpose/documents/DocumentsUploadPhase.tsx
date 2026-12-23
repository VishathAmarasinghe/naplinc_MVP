'use client';

import * as React from 'react';
import { nanoid } from 'nanoid';
import { emitToast } from '@/utils/toastEvents';
import type { DocumentUploadItem } from './documentsTypes';
import {
  DOCUMENTS_ACCEPT,
  DOCUMENTS_ACCEPT_LABEL,
  DOCUMENTS_MAX_FILE_BYTES,
  DOCUMENTS_MAX_FILES,
} from './documentsConstants';
import { formatFileSize } from './documentsFormat';
import { CloudUploadIcon, FileTextIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

export type DocumentsUploadPhaseProps = {
  files: DocumentUploadItem[];
  saveToWorkspace: boolean;
  analyzing: boolean;
  onFilesChange: (files: DocumentUploadItem[]) => void;
  onSaveToWorkspaceChange: (value: boolean) => void;
  onAnalyze: () => void;
  latestSessionSlot?: React.ReactNode;
};

function isAcceptedFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const allowed = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'txt', 'md', 'rtf'];
  return allowed.includes(ext);
}

export function DocumentsUploadPhase({
  files,
  saveToWorkspace,
  analyzing,
  onFilesChange,
  onSaveToWorkspaceChange,
  onAnalyze,
  latestSessionSlot,
}: DocumentsUploadPhaseProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = React.useState(false);

  const addFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (!list.length) return;

    const next = [...files];
    for (const file of list) {
      if (next.length >= DOCUMENTS_MAX_FILES) {
        emitToast(`You can upload up to ${DOCUMENTS_MAX_FILES} files.`, 'warning');
        break;
      }
      if (!isAcceptedFile(file)) {
        emitToast(`"${file.name}" is not a supported format.`, 'warning');
        continue;
      }
      if (file.size > DOCUMENTS_MAX_FILE_BYTES) {
        emitToast(`"${file.name}" exceeds the 25 MB limit.`, 'warning');
        continue;
      }
      next.push({
        id: nanoid(),
        file,
        name: file.name,
        size: file.size,
      });
    }
    onFilesChange(next);
  };

  const removeFile = (id: string) => {
    onFilesChange(files.filter((f) => f.id !== id));
  };

  const canAnalyze = files.length > 0 && !analyzing;

  return (
    <div className="flex flex-col gap-6 max-w-none">
      {latestSessionSlot}

      <div
        className={cn(
          'bg-card text-card-foreground p-6 sm:p-8 rounded-xl border-dashed border-2 text-center',
          files.length >= DOCUMENTS_MAX_FILES ? 'cursor-default' : 'cursor-pointer',
          dragOver ? 'bg-primary/6' : 'bg-muted/4',
          dragOver ? 'border-primary' : 'border-border',
          files.length >= DOCUMENTS_MAX_FILES ? 'opacity-65' : 'opacity-100',
          files.length >= DOCUMENTS_MAX_FILES ? 'pointer-events-none' : 'pointer-events-auto',
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          hidden
          multiple
          accept={DOCUMENTS_ACCEPT}
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <CloudUploadIcon className="mx-auto mb-3 size-10 text-primary" />
        <h6 className="text-base font-medium mb-1">Drag and drop your documents</h6>
        <p className="text-sm text-muted-foreground">
          or click to browse · {DOCUMENTS_ACCEPT_LABEL} · max {DOCUMENTS_MAX_FILES} files
        </p>
      </div>

      {files.length > 0 ? (
        <div className="border bg-card text-card-foreground rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b">
            <span className="text-xs font-semibold uppercase">
              Selected files ({files.length}/{DOCUMENTS_MAX_FILES})
            </span>
          </div>
          <ItemGroup className="gap-0 p-1">
            {files.map((item) => (
              <Item key={item.id} size="sm">
                <ItemMedia variant="icon">
                  <FileTextIcon className="text-primary" />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle>{item.name}</ItemTitle>
                  <ItemDescription className="break-all">
                    {formatFileSize(item.size)}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeFile(item.id)}
                    disabled={analyzing}
                  >
                    <Trash2Icon />
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </div>
      ) : null}

      <Field orientation="horizontal" data-disabled={analyzing}>
        <Switch
          id="save-to-workspace"
          checked={saveToWorkspace}
          onCheckedChange={onSaveToWorkspaceChange}
          disabled={analyzing}
        />
        <FieldLabel htmlFor="save-to-workspace" className="font-normal text-muted-foreground">
          Save documents to workspace for future sessions
        </FieldLabel>
      </Field>

      <div>
        <Button size="lg" className="min-w-50" disabled={!canAnalyze} onClick={onAnalyze}>
          <SparklesIcon data-icon="inline-start" />
          {analyzing ? 'Analyzing…' : 'Analyze Documents'}
        </Button>
      </div>
    </div>
  );
}
