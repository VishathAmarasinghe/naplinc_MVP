'use client';

import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TextAlignment } from '@/lib/editor/slide-typography';
import { editorToolClass } from '@/lib/theme/editor-controls';
import { cn } from '@/lib/utils';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

const ALIGNMENTS: { value: TextAlignment; label: string; icon: typeof AlignLeft }[] = [
  { value: 'left', label: 'Align left', icon: AlignLeft },
  { value: 'center', label: 'Align center', icon: AlignCenter },
  { value: 'right', label: 'Align right', icon: AlignRight },
];

export function TextAlignmentControls() {
  const textAlign = useSlideTypographyStore((s) => s.textAlign);
  const setTextAlign = useSlideTypographyStore((s) => s.setTextAlign);

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-medium text-muted-foreground">Alignment</p>
      <div className="flex gap-1">
        {ALIGNMENTS.map(({ value, label, icon: Icon }) => {
          const active = textAlign === value;
          return (
            <Button
              key={value}
              type="button"
              variant="outline"
              size="sm"
              className={cn('flex-1 shadow-none', editorToolClass(active))}
              aria-label={label}
              aria-pressed={active}
              onClick={() => setTextAlign(value)}
            >
              <Icon className="size-4" />
            </Button>
          );
        })}
      </div>
    </div>
  );
}
