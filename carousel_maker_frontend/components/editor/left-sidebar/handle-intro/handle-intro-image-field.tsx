'use client';

import { useRef } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { readImageFileAsDataUrl } from '@/lib/editor/handle-intro-storage';
import { cn } from '@/lib/utils';

interface HandleIntroImageFieldProps {
  label: string;
  imageUrl: string | null;
  onImageChange: (url: string | null) => void;
  previewClassName?: string;
  previewStyle?: React.CSSProperties;
  /** How the sidebar preview fits the image. */
  previewFit?: 'cover' | 'contain';
}

export function HandleIntroImageField({
  label,
  imageUrl,
  onImageChange,
  previewClassName,
  previewStyle,
  previewFit = 'cover',
}: HandleIntroImageFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const dataUrl = await readImageFileAsDataUrl(file);
    onImageChange(dataUrl);
  };

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1 gap-1.5 shadow-none"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="size-3.5" />
          Upload
        </Button>
        {imageUrl ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 shadow-none"
            aria-label={`Remove ${label.toLowerCase()}`}
            onClick={() => onImageChange(null)}
          >
            <Trash2 className="size-3.5" />
            Delete
          </Button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {imageUrl ? (
        <div
          className={cn(
            'overflow-hidden border border-border bg-muted/30',
            previewClassName
          )}
          style={previewStyle}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt=""
            className={cn(
              'h-full w-full',
              previewFit === 'contain' ? 'object-contain object-left p-1' : 'object-cover'
            )}
          />
        </div>
      ) : null}
    </div>
  );
}
