import { LayoutTemplate, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { TemplateGallery } from '../templates/TemplateGallery.tsx';
import { useTemplates } from '../templates/templatesStore.ts';

/**
 * The strip of icons at the left and the one panel beside it. A second click closes the panel; selecting a part never
 * does. Below 1280px the panel lies over the canvas.
 */
export function SidePanel() {
  const { open, setOpen } = useTemplates();
  return (
    <div className="relative flex shrink-0">
      <nav aria-label="Design tools" className="flex w-18 flex-col items-center gap-1 border-r bg-background py-2">
        <button type="button" aria-expanded={open} aria-controls="side-panel" onClick={() => setOpen(!open)}
          className={cn('flex w-16 flex-col items-center gap-1 rounded-lg py-2 text-[11px] outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50', open ? 'bg-muted text-foreground' : 'text-muted-foreground')}>
          <LayoutTemplate className="size-5" /> Templates
        </button>
      </nav>
      {open && (
        <section id="side-panel" aria-label="Templates" className="absolute inset-y-0 left-full z-30 flex w-80 flex-col border-r bg-background shadow-lg xl:static xl:shadow-none">
          <header className="flex items-center justify-between py-2 pr-2 pl-4">
            <h2 className="font-heading text-sm font-semibold">Templates</h2>
            <Button size="icon-sm" variant="ghost" aria-label="Close templates" onClick={() => setOpen(false)}><X /></Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-4"><TemplateGallery /></div>
        </section>
      )}
    </div>
  );
}
