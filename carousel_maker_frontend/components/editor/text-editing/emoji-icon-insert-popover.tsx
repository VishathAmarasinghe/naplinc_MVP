'use client';

import dynamic from 'next/dynamic';
import { useCallback, useState } from 'react';
import { Smile } from 'lucide-react';
import type { EmojiClickData } from 'emoji-picker-react';
import { Button } from '@/components/ui/button';
import { IconPicker, type IconName } from '@/components/ui/icon-picker';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { buildLucideIconHtml } from '@/lib/editor/lucide-icon-html';
import {
  getFocusedEditableElement,
  insertHtmlAtSelection,
  insertTextAtSelection,
  saveTextSelection,
} from '@/lib/editor/insert-at-selection';
import { useSlideTextEditStore } from '@/store/slide-text-edit-store';
import { cn } from '@/lib/utils';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] w-[320px] items-center justify-center text-xs text-muted-foreground">
      Loading emojis…
    </div>
  ),
});

type InsertTab = 'emoji' | 'icon';

function pinFocusedFieldForInsert(): void {
  saveTextSelection();
  const focused = useSlideTextEditStore.getState().focused;
  if (focused) {
    useSlideTextEditStore.getState().setPinnedTarget(focused);
  }
}

export function EmojiIconInsertPopover() {
  const open = useSlideTextEditStore((s) => s.insertPickerOpen);
  const [tab, setTab] = useState<InsertTab>('emoji');
  const setInsertPickerOpen = useSlideTextEditStore((s) => s.setInsertPickerOpen);
  const setFocused = useSlideTextEditStore((s) => s.setFocused);

  const handleTriggerMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    pinFocusedFieldForInsert();
  }, []);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) {
        pinFocusedFieldForInsert();
      }
      setInsertPickerOpen(next);
    },
    [setInsertPickerOpen]
  );

  const refocusField = useCallback(() => {
    const pinned = useSlideTextEditStore.getState().pinnedTarget;
    requestAnimationFrame(() => {
      const el = getFocusedEditableElement();
      el?.focus();
      if (pinned) {
        setFocused(pinned);
      }
      saveTextSelection();
    });
  }, [setFocused]);

  const handleEmojiClick = useCallback(
    (data: EmojiClickData) => {
      insertTextAtSelection(data.emoji);
      handleOpenChange(false);
      refocusField();
    },
    [handleOpenChange, refocusField]
  );

  const handleIconSelect = useCallback(
    async (name: IconName) => {
      const html = await buildLucideIconHtml(name);
      insertHtmlAtSelection(html);
      handleOpenChange(false);
      refocusField();
    },
    [handleOpenChange, refocusField]
  );

  const handlePopoverMouseDown = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, [contenteditable="true"]')) return;
    e.preventDefault();
  }, []);

  return (
    <Popover open={open} onOpenChange={handleOpenChange} modal={false}>
      <Button
        asChild
        variant="outline"
        size="icon"
        className={cn(
          'size-8 shrink-0 border-transparent shadow-none',
          'hover:bg-primary/10 hover:text-primary'
        )}
      >
        <PopoverTrigger
          aria-label="Insert emoji or icon"
          onMouseDown={handleTriggerMouseDown}
        >
          <Smile className="size-4" />
        </PopoverTrigger>
      </Button>
      <PopoverContent
        data-carousel-insert-popover
        className="w-auto max-w-[calc(100vw-2rem)] p-0"
        align="center"
        side="bottom"
        sideOffset={8}
        initialFocus={false}
        finalFocus={false}
        onMouseDown={handlePopoverMouseDown}
      >
        <div className="flex border-b border-border">
          <button
            type="button"
            className={cn(
              'flex-1 px-3 py-2 text-xs font-medium transition-colors',
              tab === 'emoji'
                ? 'border-b-2 border-primary text-primary'
                : 'text-muted-foreground hover:text-foreground'
            )}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setTab('emoji')}
          >
            Emoji
          </button>
          <button
            type="button"
            className={cn(
              'flex-1 px-3 py-2 text-xs font-medium transition-colors',
              tab === 'icon'
                ? 'border-b-2 border-primary text-primary'
                : 'text-muted-foreground hover:text-foreground'
            )}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setTab('icon')}
          >
            Icons
          </button>
        </div>

        {tab === 'emoji' ? (
          <EmojiPicker
            onEmojiClick={handleEmojiClick}
            width={320}
            height={380}
            searchPlaceHolder="Search emoji"
            previewConfig={{ showPreview: true }}
            lazyLoadEmojis
          />
        ) : (
          <div className="p-2">
            <IconPicker
              inline
              searchable
              categorized
              searchPlaceholder="Search icons…"
              onIconSelect={handleIconSelect}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
