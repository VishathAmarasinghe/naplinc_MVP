import { cn } from '@/lib/utils';

/** Active segment in a pill group (e.g. Built-in / Custom). */
export const editorSegmentActive =
  'bg-primary/15 text-primary shadow-none';

export const editorSegmentInactive =
  'text-muted-foreground hover:bg-primary/10 hover:text-primary';

/** Icon / tool button (size, alignment). */
export const editorToolActive =
  'border-primary bg-primary/15 text-primary hover:bg-primary/15 hover:text-primary';

export const editorToolInactive =
  'border-border bg-background text-muted-foreground hover:border-primary/35 hover:bg-primary/8 hover:text-primary';

export function editorSegmentClass(active: boolean, className?: string) {
  return cn(
    'transition-colors',
    active ? editorSegmentActive : editorSegmentInactive,
    className
  );
}

export function editorToolClass(active: boolean, className?: string) {
  return cn(
    'border transition-colors',
    active ? editorToolActive : editorToolInactive,
    className
  );
}
