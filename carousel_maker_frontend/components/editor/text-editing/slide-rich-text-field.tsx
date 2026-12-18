'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { SlideTextField } from '@/lib/editor/slide-text';
import type { TextAlignment } from '@/lib/editor/slide-typography';
import { toRichHtml } from '@/lib/editor/slide-text';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/store/editor-store';
import { useSlideTextEditStore } from '@/store/slide-text-edit-store';

interface SlideRichTextFieldProps {
  slideId: string;
  field: SlideTextField;
  html: string;
  editable: boolean;
  /** When false, field cannot be edited or focused. Defaults to true. */
  enabled?: boolean;
  variant: 'canvas' | 'inspector';
  /** Canvas: shrink wrap to text. Inspector: always full width. */
  canvasWidth?: 'fit' | 'full';
  /** Global slide text alignment (canvas only). */
  textAlign?: TextAlignment;
  /** Keep focus/edit outline inside overflow-hidden columns (e.g. text+image split). */
  containOutline?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onCanvasSelect?: () => void;
}

export function SlideRichTextField({
  slideId,
  field,
  html,
  editable,
  enabled = true,
  variant,
  canvasWidth = 'fit',
  textAlign = 'left',
  containOutline = false,
  className,
  style,
  onCanvasSelect,
}: SlideRichTextFieldProps) {
  const canvasUsesFullWidth =
    variant === 'canvas' && (canvasWidth === 'full' || textAlign !== 'left');
  const canEdit = editable && enabled;
  const ref = useRef<HTMLDivElement>(null);
  const updateSlideField = useEditorStore((s) => s.updateSlideField);
  const focused = useSlideTextEditStore((s) => s.focused);
  const hovered = useSlideTextEditStore((s) => s.hovered);
  const insertPickerOpen = useSlideTextEditStore((s) => s.insertPickerOpen);
  const pinnedTarget = useSlideTextEditStore((s) => s.pinnedTarget);
  const setFocused = useSlideTextEditStore((s) => s.setFocused);
  const setHovered = useSlideTextEditStore((s) => s.setHovered);

  const isFocused = focused?.slideId === slideId && focused.field === field;
  const isPinnedWhileInserting =
    insertPickerOpen &&
    pinnedTarget?.slideId === slideId &&
    pinnedTarget.field === field;
  const isEditing = isFocused || isPinnedWhileInserting;
  const isHovered = hovered?.slideId === slideId && hovered.field === field;

  const syncFromStore = useCallback(() => {
    const el = ref.current;
    if (!el || isFocused) return;
    const next = toRichHtml(html);
    if (el.innerHTML !== next) el.innerHTML = next;
  }, [html, isFocused]);

  useEffect(() => {
    syncFromStore();
  }, [syncFromStore]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = toRichHtml(html);
  }, [slideId, field]);

  const handleInput = () => {
    const el = ref.current;
    if (!el) return;
    updateSlideField(slideId, field, el.innerHTML);
  };

  const handleFocus = () => {
    if (!canEdit) return;
    setFocused({ slideId, field });
    onCanvasSelect?.();
  };

  const handleBlur = (event: React.FocusEvent) => {
    const related = event.relatedTarget as Node | null;
    const toolbar = document.getElementById('carousel-text-format-toolbar');
    const popover = document.querySelector('[data-carousel-insert-popover]');
    if (related && (toolbar?.contains(related) || popover?.contains(related))) {
      return;
    }

    window.setTimeout(() => {
      const { insertPickerOpen, pinnedTarget: pinned } =
        useSlideTextEditStore.getState();
      if (insertPickerOpen) return;
      if (
        pinned?.slideId === slideId &&
        pinned.field === field
      ) {
        return;
      }

      const active = document.activeElement;
      if (toolbar?.contains(active)) return;
      if (popover?.contains(active)) return;
      if (ref.current?.contains(active)) return;
      const current = useSlideTextEditStore.getState().focused;
      if (current?.slideId === slideId && current.field === field) {
        useSlideTextEditStore.getState().clearFocus();
      }
    }, 0);
  };

  const showCanvasChrome = variant === 'canvas' && canEdit;
  const showInspectorChrome = variant === 'inspector';

  return (
    <div
      ref={ref}
      contentEditable={canEdit}
      suppressContentEditableWarning
      role={canEdit ? 'textbox' : undefined}
      aria-multiline={canEdit ? true : undefined}
      aria-disabled={!enabled}
      spellCheck={canEdit}
      onInput={handleInput}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onMouseEnter={() => {
        if (canEdit) setHovered({ slideId, field });
      }}
      onMouseLeave={() => {
        const h = useSlideTextEditStore.getState().hovered;
        if (h?.slideId === slideId && h.field === field) setHovered(null);
      }}
      onPointerDown={(e) => {
        if (!canEdit && onCanvasSelect) {
          e.stopPropagation();
          onCanvasSelect();
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              ref.current?.focus();
            });
          });
          return;
        }
        if (canEdit) {
          e.stopPropagation();
          ref.current?.focus();
        }
      }}
      onClick={(e) => {
        if (canEdit) e.stopPropagation();
      }}
      className={cn(
        'carousel-rich-text transition-[outline-color,outline-width,border-color]',
        variant === 'canvas' &&
          (canvasUsesFullWidth
            ? cn(
                'block min-w-0 w-full max-w-full break-words [overflow-wrap:anywhere] outline-none',
                textAlign === 'center' && 'text-center',
                textAlign === 'right' && 'text-right'
              )
            : 'inline-block w-fit max-w-full break-words align-top outline-none'),
        showCanvasChrome &&
          containOutline &&
          'box-border rounded-sm border-2 border-transparent px-0.5 py-px',
        showCanvasChrome &&
          containOutline &&
          isEditing &&
          'border-dashed !border-current',
        showCanvasChrome &&
          containOutline &&
          isHovered &&
          !isEditing &&
          'border-dashed border-current opacity-90',
        showCanvasChrome &&
          !containOutline &&
          'rounded-sm px-0.5 py-px',
        showCanvasChrome &&
          !containOutline &&
          (isEditing
            ? 'outline outline-2 outline-dashed outline-offset-2 outline-current'
            : isHovered
              ? 'outline outline-1 outline-dashed outline-offset-2 outline-current opacity-90'
              : 'outline-none'),
        showInspectorChrome &&
          'min-h-[2.5rem] w-full rounded-lg border border-dashed border-transparent bg-background px-2.5 py-2 text-sm text-foreground outline-none',
        showInspectorChrome &&
          isEditing &&
          'border-current outline outline-1 outline-dashed outline-offset-1',
        showInspectorChrome &&
          !isEditing &&
          isHovered &&
          'border-current/70',
        !enabled && 'pointer-events-none cursor-not-allowed opacity-45',
        className
      )}
      style={
        variant === 'canvas' && textAlign !== 'left'
          ? { ...style, textAlign }
          : style
      }
      data-slide-id={slideId}
      data-slide-text-field={field}
      data-slide-text-variant={variant}
    />
  );
}
