'use client';

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  CANVAS_FORMATS,
  type CanvasFormatId,
} from '@/lib/editor/canvas-format';
import { useEditorStore } from '@/store/editor-store';

const FORMAT_OPTIONS = Object.values(CANVAS_FORMATS);

export function CanvasFormatSelect() {
  const canvasFormatId = useEditorStore((s) => s.canvasFormatId);
  const setCanvasFormatId = useEditorStore((s) => s.setCanvasFormatId);
  const [open, setOpen] = useState(false);

  const active = CANVAS_FORMATS[canvasFormatId];

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        className="h-auto w-full justify-start gap-2 py-2.5 text-left font-normal"
        size="sm"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="flex size-4 shrink-0 items-center justify-center rounded-sm bg-[#0A66C2] text-[9px] font-bold text-white">
          in
        </span>
        <span className="min-w-0 flex-1 truncate text-xs">{active.label}</span>
        <ChevronDown
          className={cn('ml-auto size-4 shrink-0 opacity-50 transition-transform', open && 'rotate-180')}
        />
      </Button>

      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close format menu"
            onClick={() => setOpen(false)}
          />
          <ul
            role="listbox"
            className="absolute top-full z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover py-1 shadow-lg"
          >
            {FORMAT_OPTIONS.map((format) => {
              const selected = format.id === canvasFormatId;
              return (
                <li key={format.id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted',
                      selected && 'bg-accent text-accent-foreground'
                    )}
                    onClick={() => {
                      setCanvasFormatId(format.id as CanvasFormatId);
                      setOpen(false);
                    }}
                  >
                    <span className="flex-1">{format.label}</span>
                    {selected ? <Check className="size-3.5 shrink-0" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
