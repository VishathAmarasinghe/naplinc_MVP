'use client';

import * as React from 'react';
import { BoldIcon, CopyIcon, ItalicIcon, ListIcon, ListOrderedIcon, SmileIcon } from 'lucide-react';
import { EditorEmojiPopover } from '@/components/contentCreation/EditorEmojiPopover';
import { useColorMode } from '@/components/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toLinkedInBoldUnicode, toLinkedInItalicUnicode } from '@/lib/linkedinUnicodeFormat';
import { emitToast } from '@/utils/toastEvents';

type TextAreaRef = React.RefObject<HTMLTextAreaElement | null>;

/** The text of the post. A text that is too long stays; only the counter says so. */
export function PostTextArea({
  ref,
  value,
  onChange,
  readOnly,
}: {
  ref: TextAreaRef;
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
}) {
  return (
    <Textarea
      ref={ref}
      aria-label="Post text"
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange(e.target.value)}
      placeholder={readOnly ? undefined : 'Write your post…'}
      className="min-h-60 resize-none rounded-none border-0 px-4 py-4 leading-relaxed shadow-none focus-visible:ring-0 sm:px-6 md:text-base dark:bg-transparent"
    />
  );
}

function ToolButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick} disabled={disabled} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Formatting for the text area. LinkedIn has no bold or italic, so letters are swapped for Unicode ones. */
export function PostTextToolbar({
  textareaRef,
  value,
  onChange,
}: {
  textareaRef: TextAreaRef;
  value: string;
  onChange: (next: string) => void;
}) {
  const { mode } = useColorMode();
  const [emojiAnchor, setEmojiAnchor] = React.useState<HTMLElement | null>(null);

  /** Puts `insert` in place of the selection and leaves the cursor there. */
  const replace = (insert: string, start: number, end: number, select: boolean) => {
    onChange(value.slice(0, start) + insert + value.slice(end));
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      el?.focus();
      el?.setSelectionRange(select ? start : start + insert.length, start + insert.length);
    });
  };
  const format = (map: (text: string) => string) => {
    const el = textareaRef.current;
    if (!el || el.selectionStart === el.selectionEnd) {
      emitToast('Select the text that you want to change first.', 'info');
      return;
    }
    replace(map(value.slice(el.selectionStart, el.selectionEnd)), el.selectionStart, el.selectionEnd, true);
  };
  const insert = (text: string) => {
    const el = textareaRef.current;
    if (el) replace(text, el.selectionStart, el.selectionEnd, false);
  };
  /** A new line with this mark, or only the mark when the line is still empty. */
  const insertLine = (mark: string) => {
    const at = textareaRef.current?.selectionStart ?? 0;
    insert(at === 0 || value[at - 1] === '\n' ? mark : `\n${mark}`);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      emitToast('Copied to clipboard.', 'success');
    } catch {
      emitToast('Copying did not work.', 'error');
    }
  };

  return (
    <>
      <ToolButton label="Bold" onClick={() => format(toLinkedInBoldUnicode)}>
        <BoldIcon />
      </ToolButton>
      <ToolButton label="Italic" onClick={() => format(toLinkedInItalicUnicode)}>
        <ItalicIcon />
      </ToolButton>
      <ToolButton label="Bullet list" onClick={() => insertLine('• ')}>
        <ListIcon />
      </ToolButton>
      <ToolButton label="Numbered list" onClick={() => insertLine('1. ')}>
        <ListOrderedIcon />
      </ToolButton>
      <ToolButton
        label="Emoji"
        onClick={({ currentTarget }) => setEmojiAnchor((open) => (open ? null : currentTarget))}
      >
        <SmileIcon />
      </ToolButton>
      <ToolButton label="Copy text" onClick={() => void copy()} disabled={!value.trim()}>
        <CopyIcon />
      </ToolButton>
      <EditorEmojiPopover
        anchorEl={emojiAnchor}
        open={Boolean(emojiAnchor)}
        onClose={() => setEmojiAnchor(null)}
        paletteMode={mode}
        onPickEmoji={insert}
      />
    </>
  );
}
