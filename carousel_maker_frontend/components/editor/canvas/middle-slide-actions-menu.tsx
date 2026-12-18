'use client';

import {
  ArrowDownToLine,
  ArrowUpToLine,
  CopyPlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { Menubar, MenubarSeparator } from '@/components/ui/menubar';
import { getMiddleSlidePosition } from '@/lib/editor/middle-slide-operations';
import { cn } from '@/lib/utils';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';
import { useEditorStore } from '@/store/editor-store';

interface MiddleSlideActionsMenuProps {
  slideId: string;
  /** Canvas scale (slide width / 1080) for sizing labels on the filmstrip. */
  scale?: number;
  className?: string;
}

interface MenubarAction {
  id: string;
  label: string;
  icon: typeof Plus;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}

function MenubarLabeledButton({
  action,
  compact,
}: {
  action: MenubarAction;
  compact: boolean;
}) {
  const Icon = action.icon;

  return (
    <button
      type="button"
      disabled={action.disabled}
      aria-label={action.label}
      onClick={(e) => {
        e.stopPropagation();
        action.onClick();
      }}
      className={cn(
        'flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 font-medium outline-none transition-colors',
        'hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50',
        'disabled:pointer-events-none disabled:opacity-40',
        compact ? 'text-[9px] leading-none' : 'text-[10px] leading-none',
        action.destructive
          ? 'text-destructive hover:bg-destructive/15'
          : 'text-foreground/90 hover:text-foreground'
      )}
    >
      <Icon className={cn(compact ? 'size-3' : 'size-3.5')} strokeWidth={2} />
      <span className="whitespace-nowrap">{action.label}</span>
    </button>
  );
}

export function MiddleSlideActionsMenu({
  slideId,
  scale = 1,
  className,
}: MiddleSlideActionsMenuProps) {
  const slides = useEditorStore((s) => s.slides);
  const moveToFront = useCarouselDocumentStore((s) => s.moveMiddleSlideToFront);
  const moveToBack = useCarouselDocumentStore((s) => s.moveMiddleSlideToBack);
  const duplicateSlide = useCarouselDocumentStore((s) => s.duplicateMiddleSlide);
  const addSlideAfter = useCarouselDocumentStore((s) => s.addMiddleSlideAfter);
  const deleteSlide = useCarouselDocumentStore((s) => s.deleteMiddleSlide);

  const position = getMiddleSlidePosition(slides, slideId);
  const compact = scale < 0.45;

  const orderFront: MenubarAction = {
    id: 'front',
    label: 'Order front',
    icon: ArrowUpToLine,
    onClick: () => moveToFront(slideId),
    disabled: position.isFirst,
  };
  const orderBack: MenubarAction = {
    id: 'back',
    label: 'Order back',
    icon: ArrowDownToLine,
    onClick: () => moveToBack(slideId),
    disabled: position.isLast,
  };
  const duplicate: MenubarAction = {
    id: 'duplicate',
    label: 'Duplicate slide',
    icon: CopyPlus,
    onClick: () => duplicateSlide(slideId),
  };
  const add: MenubarAction = {
    id: 'add',
    label: 'Add slide',
    icon: Plus,
    onClick: () => addSlideAfter(slideId),
  };
  const remove: MenubarAction = {
    id: 'delete',
    label: 'Delete slide',
    icon: Trash2,
    onClick: () => deleteSlide(slideId),
    disabled: !position.canDelete,
    destructive: true,
  };

  return (
    <div
      className={cn('pointer-events-auto absolute right-0 top-0 z-40', className)}
      style={{
        transform: `translateY(calc(-100% - ${compact ? 4 : 6}px))`,
        transformOrigin: 'top right',
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <Menubar
        className={cn(
          'h-auto w-max flex-nowrap items-center gap-0 rounded-lg border border-border/80',
          'bg-card px-0.5 py-0.5 shadow-lg ring-1 ring-foreground/5',
          'dark:border-neutral-700 dark:bg-neutral-950/95'
        )}
      >
        <MenubarLabeledButton action={orderFront} compact={compact} />
        <MenubarLabeledButton action={orderBack} compact={compact} />
        <MenubarSeparator className="mx-0 h-4" />
        <MenubarLabeledButton action={duplicate} compact={compact} />
        <MenubarLabeledButton action={add} compact={compact} />
        <MenubarSeparator className="mx-0 h-4" />
        <MenubarLabeledButton action={remove} compact={compact} />
      </Menubar>
    </div>
  );
}
