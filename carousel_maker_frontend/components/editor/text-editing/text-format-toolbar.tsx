'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Bold,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Strikethrough,
  Subscript,
  Superscript,
  Type,
  Underline,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  execRichTextCommand,
  queryRichTextCommand,
  type RichTextCommand,
} from '@/lib/editor/rich-text-commands';
import {
  querySlideAccentHighlightActive,
  querySlideAccentTextActive,
  toggleSlideAccentHighlight,
  toggleSlideAccentText,
} from '@/lib/editor/accent-rich-text-format';
import { editorToolClass } from '@/lib/theme/editor-controls';
import { cn } from '@/lib/utils';
import { EmojiIconInsertPopover } from '@/components/editor/text-editing/emoji-icon-insert-popover';
import { syncFocusedFieldFromDom } from '@/lib/editor/insert-at-selection';
import { useSlideTextEditStore } from '@/store/slide-text-edit-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';

const STANDARD_TOOLBAR_ITEMS: {
  command: RichTextCommand;
  label: string;
  icon: typeof Bold;
}[] = [
  { command: 'bold', label: 'Bold', icon: Bold },
  { command: 'italic', label: 'Italic', icon: Italic },
  { command: 'underline', label: 'Underline', icon: Underline },
  { command: 'strikeThrough', label: 'Strikethrough', icon: Strikethrough },
  { command: 'subscript', label: 'Subscript', icon: Subscript },
  { command: 'superscript', label: 'Superscript', icon: Superscript },
  { command: 'insertOrderedList', label: 'Numbered list', icon: ListOrdered },
  { command: 'insertUnorderedList', label: 'Bullet list', icon: List },
];

export function TextFormatToolbar() {
  const focused = useSlideTextEditStore((s) => s.focused);
  const insertPickerOpen = useSlideTextEditStore((s) => s.insertPickerOpen);
  const pinnedTarget = useSlideTextEditStore((s) => s.pinnedTarget);
  const accentColor = useSlideThemeStore((s) => s.accentColor);
  const showToolbar = Boolean(focused || pinnedTarget || insertPickerOpen);
  const [active, setActive] = useState<Record<string, boolean>>({});

  const refreshActive = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const item of STANDARD_TOOLBAR_ITEMS) {
      next[item.command] = queryRichTextCommand(item.command);
    }
    next.accentText = querySlideAccentTextActive();
    next.accentHighlight = querySlideAccentHighlightActive();
    setActive(next);
  }, []);

  useEffect(() => {
    if (!showToolbar) return;

    refreshActive();
    document.addEventListener('selectionchange', refreshActive);
    return () => document.removeEventListener('selectionchange', refreshActive);
  }, [showToolbar, refreshActive]);

  if (!showToolbar) return null;

  const runStandard = (command: RichTextCommand) => {
    execRichTextCommand(command);
    syncFocusedFieldFromDom();
    refreshActive();
  };

  const runAccentText = () => {
    toggleSlideAccentText();
    syncFocusedFieldFromDom();
    refreshActive();
  };

  const runAccentHighlight = () => {
    toggleSlideAccentHighlight();
    syncFocusedFieldFromDom();
    refreshActive();
  };

  return (
    <div
      id="carousel-text-format-toolbar"
      className="pointer-events-none absolute inset-x-0 top-3 z-50 flex justify-center px-4"
    >
      <div
        role="toolbar"
        aria-label="Text formatting"
        className="pointer-events-auto flex flex-wrap items-center gap-0.5 rounded-xl border border-border bg-card/95 p-1 shadow-lg backdrop-blur-sm"
        onMouseDown={(e) => e.preventDefault()}
      >
        <EmojiIconInsertPopover />

        <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden />

        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            'size-8 shrink-0 border-transparent shadow-none',
            active.bold ? editorToolClass(true) : 'hover:bg-primary/10 hover:text-primary'
          )}
          aria-label="Bold"
          aria-pressed={active.bold}
          onClick={() => runStandard('bold')}
        >
          <Bold className="size-4" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            'size-8 shrink-0 border-transparent shadow-none',
            active.accentText
              ? editorToolClass(true)
              : 'hover:bg-primary/10 hover:text-primary'
          )}
          aria-label="Accent text color"
          aria-pressed={active.accentText}
          onClick={runAccentText}
        >
          <Type className="size-4" style={{ color: accentColor }} />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            'size-8 shrink-0 border-transparent shadow-none',
            active.accentHighlight
              ? editorToolClass(true)
              : 'hover:bg-primary/10 hover:text-primary'
          )}
          aria-label="Accent highlight"
          aria-pressed={active.accentHighlight}
          onClick={runAccentHighlight}
        >
          <span className="relative flex size-4 items-center justify-center">
            <Highlighter className="size-4" />
            <span
              className="absolute -bottom-0.5 left-0 right-0 h-1.5 rounded-sm"
              style={{ backgroundColor: accentColor }}
              aria-hidden
            />
          </span>
        </Button>

        {STANDARD_TOOLBAR_ITEMS.filter((item) => item.command !== 'bold').map(
          ({ command, label, icon: Icon }) => {
            const isActive = active[command];
            return (
              <Button
                key={command}
                type="button"
                variant="outline"
                size="icon"
                className={cn(
                  'size-8 shrink-0 border-transparent shadow-none',
                  isActive
                    ? editorToolClass(true)
                    : 'hover:bg-primary/10 hover:text-primary'
                )}
                aria-label={label}
                aria-pressed={isActive}
                onClick={() => runStandard(command)}
              >
                <Icon className="size-4" />
              </Button>
            );
          }
        )}
      </div>
    </div>
  );
}
