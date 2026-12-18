'use client';

import { useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MiddleSlideImageUploadRowProps {
  hasImage: boolean;
  onFileSelected: (file: File) => void | Promise<void>;
  onRemove: () => void;
}

export function MiddleSlideImageUploadRow({
  hasImage,
  onFileSelected,
  onRemove,
}: MiddleSlideImageUploadRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="min-w-0 flex-1 rounded-lg border border-dashed border-border px-3 py-2 text-xs"
          onClick={() => inputRef.current?.click()}
        >
          {hasImage ? 'Replace image' : 'Upload image'}
        </button>
        {hasImage ? (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="shrink-0 shadow-none"
            aria-label="Remove image"
            onClick={onRemove}
          >
            <Trash2 className="size-3.5" />
          </Button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          await onFileSelected(file);
          e.target.value = '';
        }}
      />
    </>
  );
}
