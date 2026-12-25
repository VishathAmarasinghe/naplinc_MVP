import { useEffect } from 'react';
import { ChartColumn, Image, Layers, LayoutTemplate, Palette, Shapes, Table2, Type, Wallpaper, X, ALargeSmall } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { nameAll } from '../editor/slides.ts';
import { useEditor } from '../editor/store.ts';
import { openPanel, openPart, useUi, type Panel } from '../editor/ui.ts';
import { endPreview } from '../editor/whole.ts';
import { LayersList } from '../editor/ui/layers-list.tsx';
import { useLeftOpen } from '../editor/ui/left-open.ts';
import { PositionPanel } from '../editor/ui/position-panel.tsx';
import { BackgroundPanel } from '../panels/BackgroundPanel.tsx';
import { ChartsPanel, TablesPanel } from '../panels/ChartsPanel.tsx';
import { ColoursPanel } from '../panels/ColoursPanel.tsx';
import { ElementsPanel } from '../panels/ElementsPanel.tsx';
import { FontsPanel } from '../panels/FontsPanel.tsx';
import { PartPanel } from '../panels/PartPanel.tsx';
import { PicturesPanel } from '../panels/PicturesPanel.tsx';
import { TextPanel } from '../panels/TextPanel.tsx';
import { TemplateGallery } from '../templates/TemplateGallery.tsx';

const PANELS: { id: Panel; name: string; Icon: typeof Image; line?: true }[] = [
  { id: 'templates', name: 'Templates', Icon: LayoutTemplate },
  { id: 'text', name: 'Text', Icon: Type },
  { id: 'elements', name: 'Elements', Icon: Shapes },
  { id: 'charts', name: 'Charts', Icon: ChartColumn },
  { id: 'tables', name: 'Tables', Icon: Table2 },
  { id: 'pictures', name: 'Photos', Icon: Image },
  { id: 'colours', name: 'Colours', Icon: Palette, line: true },
  { id: 'fonts', name: 'Fonts', Icon: ALargeSmall },
  { id: 'background', name: 'Background', Icon: Wallpaper },
  { id: 'layers', name: 'Layers', Icon: Layers, line: true },
];

function Body({ panel }: { panel: Panel }) {
  // Whatever was only shown by pointing at it goes with the panel.
  useEffect(() => endPreview, []);
  if (panel === 'templates') return <TemplateGallery />;
  if (panel === 'text') return <TextPanel />;
  if (panel === 'elements') return <ElementsPanel />;
  if (panel === 'charts') return <ChartsPanel />;
  if (panel === 'tables') return <TablesPanel />;
  if (panel === 'pictures') return <PicturesPanel />;
  if (panel === 'colours') return <ColoursPanel />;
  if (panel === 'fonts') return <FontsPanel />;
  if (panel === 'layers') return <LayersList />;
  return <BackgroundPanel />;
}

/**
 * The strip of icons at the left and the one panel beside it. A click on a part shows its settings over the panel; with
 * nothing selected the panel is back. A second click on an icon closes it. Below 1280px it lies over the canvas.
 */
export function SidePanel() {
  const open = useLeftOpen();
  const panel = useUi((s) => s.panel);
  const chosen = useEditor((s) => s.chosen);
  const part = useUi((s) => s.part);
  useEditor((s) => s.view?.design); // names change with it
  const shown = chosen.length ? part : null;
  const title = shown ? nameAll(chosen) : PANELS.find((p) => p.id === panel)!.name;
  return (
    <div className="relative flex shrink-0">
      <nav aria-label="Design tools" className="flex w-18 flex-col items-center gap-1 overflow-y-auto border-r bg-background py-2">
        {PANELS.map(({ id, name, Icon, line }) => {
          const on = open && !shown && panel === id;
          return (
            <div key={id} className="contents">
              {line ? <span aria-hidden className="my-1 h-px w-10 shrink-0 bg-border" /> : null}
              <button type="button" aria-expanded={on} aria-controls="side-panel" onClick={() => (on ? useUi.setState({ left: false }) : openPanel(id))}
                className={cn('flex w-16 shrink-0 flex-col items-center gap-1 rounded-lg py-2 text-[11px] outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50', on ? 'bg-muted text-foreground' : 'text-muted-foreground')}>
                <Icon className="size-5" /> {name}
              </button>
            </div>
          );
        })}
      </nav>
      {open && (
        <section id="side-panel" aria-label={shown ? 'Selected part' : title} className="absolute inset-y-0 left-full z-50 flex w-80 flex-col border-r bg-background shadow-lg xl:static xl:z-auto xl:shadow-none">
          <header className="flex items-center justify-between gap-2 py-2 pr-2 pl-4">
            <h2 className="truncate font-heading text-sm font-semibold">{title}</h2>
            <Button size="icon-sm" variant="ghost" aria-label={shown ? 'Close settings' : `Close ${title.toLowerCase()}`} onClick={() => useUi.setState({ left: false })}><X /></Button>
          </header>
          {shown ? (
            <div role="tablist" aria-label="Settings" className="mx-4 mb-2 flex shrink-0 rounded-lg border p-0.5 text-xs">
              {([['edit', 'Settings'], ['position', 'Position']] as const).map(([id, name]) => (
                <button key={id} type="button" role="tab" aria-selected={shown === id} onClick={() => openPart(id)} className={cn('flex-1 rounded-md py-1 font-medium', shown === id ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')}>{name}</button>
              ))}
            </div>
          ) : null}
          <div
            key={shown ? `${shown}/${chosen.join()}` : panel}
            className={cn('min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-6', shown === 'position' && 'space-y-6')}
            // The words chosen on the page stay chosen while a button here is used.
            onMouseDown={(e) => { if (shown && !(e.target as HTMLElement).closest('input, textarea, summary, [role=slider], [role=combobox]')) e.preventDefault(); }}
          >
            {shown === 'position' ? <PositionPanel ids={chosen} /> : shown ? <PartPanel /> : <Body panel={panel} />}
          </div>
        </section>
      )}
    </div>
  );
}
