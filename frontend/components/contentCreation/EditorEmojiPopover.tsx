'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import type { EmojiClickData } from 'emoji-picker-react';
import { Theme as EmojiPickerTheme } from 'emoji-picker-react';
import { Popover, PopoverContent } from '@/components/ui/popover';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), { ssr: false });

export type EditorEmojiPopoverProps = {
  anchorEl: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  onPickEmoji: (emoji: string) => void;
  paletteMode: 'light' | 'dark';
};

export function EditorEmojiPopover({
  anchorEl,
  open,
  onClose,
  onPickEmoji,
  paletteMode,
}: EditorEmojiPopoverProps) {
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        // The toolbar button toggles the popover itself.
        if (!next && !anchorEl?.contains(details.event.target as Node | null)) onClose();
      }}
    >
      <PopoverContent
        anchor={anchorEl}
        align="start"
        className="w-auto overflow-hidden p-0"
        aria-label="Emoji picker"
      >
        <EmojiPicker
          width={320}
          height={380}
          theme={paletteMode === 'dark' ? EmojiPickerTheme.DARK : EmojiPickerTheme.LIGHT}
          lazyLoadEmojis
          searchPlaceholder="Search Emojis"
          onEmojiClick={(emojiData: EmojiClickData) => {
            onPickEmoji(emojiData.emoji);
            onClose();
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
