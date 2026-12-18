'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Popover from '@mui/material/Popover';
import Box from '@mui/material/Box';
import type { EmojiClickData } from 'emoji-picker-react';
import { Theme as EmojiPickerTheme } from 'emoji-picker-react';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), { ssr: false });

export type EditorEmojiPopoverProps = {
  anchorEl: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  onPickEmoji: (emoji: string) => void;
  paletteMode: 'light' | 'dark';
};

export function EditorEmojiPopover({ anchorEl, open, onClose, onPickEmoji, paletteMode }: EditorEmojiPopoverProps) {
  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        paper: {
          sx: { overflow: 'hidden', mt: 0.5 },
        },
      }}
    >
      <Box sx={{ p: 0.5 }}>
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
      </Box>
    </Popover>
  );
}
