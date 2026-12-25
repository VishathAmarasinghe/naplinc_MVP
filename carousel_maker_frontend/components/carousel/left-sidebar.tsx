'use client';

import { ArrowLeft, Blocks, Image as Picture, Layers, LayoutTemplate, PaintbrushVertical, Palette, Type, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect } from 'react';
import { ThemeToggle } from '@/components/app-shell/theme-toggle';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { nameAll } from '@/lib/carousel/slides';
import { useCarousel } from '@/lib/carousel/store';
import { openPanel, useUi, type Panel } from '@/lib/carousel/ui';
import { cn } from '@/lib/utils';
import { ElementsPanel, PicturesPanel } from './add-panels';
import { BrandSection } from './brand-section';
import { LayersList } from './layers-list';
import { Background, Colours, Fonts } from './look-panels';
import { PositionPanel } from './position-panel';
import { ScopeChoice } from './scope-choice';
import { TemplateSection } from './template-section';

type Entry = { panel: Panel; name: string; icon: typeof Type; body: React.ComponentType; /** It changes all slides or only the open one. */ scoped?: true };

/** By what the user wants to do: change the look, add something, find what is there. */
const GROUPS: Entry[][] = [
  [
    { panel: 'templates', name: 'Templates', icon: LayoutTemplate, body: TemplateSection, scoped: true },
    { panel: 'colours', name: 'Colours', icon: Palette, body: Colours, scoped: true },
    { panel: 'fonts', name: 'Fonts', icon: Type, body: Fonts, scoped: true },
    { panel: 'background', name: 'Background', icon: PaintbrushVertical, body: Background, scoped: true },
    { panel: 'brand', name: 'Brand', icon: UserRound, body: BrandSection, scoped: true },
  ],
  [
    { panel: 'elements', name: 'Elements', icon: Blocks, body: ElementsPanel },
    { panel: 'pictures', name: 'Pictures', icon: Picture, body: PicturesPanel },
  ],
  [{ panel: 'layers', name: 'Layers', icon: Layers, body: LayersList }],
];
const ENTRIES = GROUPS.flat();
const PANEL_ID = 'side-panel';

/** The icons are always there; the panel beside them shows one thing at a time. On a very small screen it is not `beside` the canvas but over it. */
export function LeftSidebar({ open, beside }: { open: boolean; beside: boolean }) {
  const ready = useCarousel((s) => !!s.view);
  const chosen = useCarousel((s) => s.chosen);
  const panel = useUi((s) => s.panel);
  const position = useUi((s) => s.position) && chosen.length > 0;
  // When nothing is selected any more, the panel from before is back, and the next selection leaves it alone.
  useEffect(() => { if (!chosen.length) useUi.setState({ position: false }); }, [chosen]);
  const entry = ENTRIES.find((e) => e.panel === panel)!;
  const Body = entry.body;
  return (
    <div className="relative z-[45] flex h-full shrink-0">
      <nav aria-label="Tools" className="flex h-full w-[76px] shrink-0 flex-col items-center border-r border-border bg-card">
        <div className="flex h-[57px] w-full shrink-0 items-center justify-center border-b border-border">
          <Button asChild variant="ghost" size="icon"><Link href="/" aria-label="Your carousels" title="Your carousels"><ArrowLeft /></Link></Button>
        </div>
        <div className="flex min-h-0 w-full flex-1 flex-col gap-0.5 overflow-y-auto px-1 py-2 [scrollbar-width:none]">
          {GROUPS.map((group, i) => (
            <Fragment key={i}>
              {i ? <span className="mx-3 my-1.5 h-px shrink-0 bg-border" aria-hidden /> : null}
              {group.map((e) => {
                const on = open && !position && panel === e.panel;
                return (
                  <button
                    key={e.panel} type="button" aria-expanded={on} aria-controls={on ? PANEL_ID : undefined}
                    onClick={() => (on ? useUi.setState({ left: false }) : openPanel(e.panel))}
                    className={cn('flex h-[52px] w-full shrink-0 flex-col items-center justify-center gap-1 rounded-lg text-[11px] leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', on ? 'bg-primary/12 font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
                  >
                    <e.icon className="size-5" strokeWidth={1.75} aria-hidden />{e.name}
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>
        <div className="shrink-0 py-3"><ThemeToggle /></div>
      </nav>
      {ready && (open || position) ? (
        <aside id={PANEL_ID} aria-label={position ? 'Position' : entry.name} className={cn('flex h-full w-[281px] flex-col border-r border-border bg-card', !beside && 'absolute inset-y-0 left-full shadow-xl')}>
          <div className="flex h-[57px] shrink-0 items-center justify-between gap-2 border-b border-border pr-2 pl-4">
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold">{position ? 'Position' : entry.name}</h1>
              {position ? <p className="truncate text-xs text-muted-foreground">{nameAll(chosen)}</p> : null}
            </div>
            <Button variant="ghost" size="icon" aria-label="Close the panel" onClick={() => useUi.setState(position ? { position: false } : { left: false })}><X /></Button>
          </div>
          {entry.scoped && !position ? <div className="shrink-0 px-4 pt-4"><ScopeChoice /></div> : null}
          <ScrollArea key={position ? 'position' : panel} className="min-h-0 flex-1">
            <div className={cn('px-4 pt-4 pb-8 text-sm [&_[data-slot=button]]:h-8 [&_[data-slot=button]]:bg-clip-border', position ? 'space-y-6' : 'space-y-5')}>{position ? <PositionPanel ids={chosen} /> : <Body />}</div>
          </ScrollArea>
        </aside>
      ) : null}
    </div>
  );
}
