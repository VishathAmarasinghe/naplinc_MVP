'use client';

import type { ElementNode } from '@vb/schema';
import { AlignCenter, AlignLeft, AlignRight, Bold, CaseUpper, ChevronDown, Highlighter, Italic, Minus, Plus, SquareDashedBottom, Trash2, Undo2, WholeWord } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { backToPlace, deletePart, isShifted } from '@/lib/carousel/actions';
import { fieldFor, fontOptions, lookOf, setColor, setLook, setWhole } from '@/lib/carousel/look';
import { nameOf } from '@/lib/carousel/slides';
import { nodeOf, useCarousel, useLive } from '@/lib/carousel/store';
import { styleOfWords, styleWords } from '@/lib/carousel/typing';
import { cn } from '@/lib/utils';
import { ColorPicker } from './color-picker';

const tool = (on = false) => cn('flex h-8 min-w-8 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-sm transition-colors [&_svg]:size-4', on ? 'bg-primary/15 text-primary' : 'text-foreground hover:bg-primary/10 hover:text-primary', 'disabled:pointer-events-none disabled:opacity-40');

function Tool({ label, on, onClick, children, disabled }: { label: string; on?: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onClick} className={tool(on)}>{children}</button>;
}

const Line = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden />;

function Slide({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="block space-y-1.5 text-xs">
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-muted-foreground">{show}</span></span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-primary" />
    </label>
  );
}

/** The quick changes for the selected part, above the slide. It keeps the words that are chosen while its buttons are used. */
export function PartBar() {
  const selection = useCarousel((s) => s.selection);
  const design = useCarousel((s) => s.view?.design);
  const brand = useCarousel((s) => s.loaded?.brand);
  const drawn = useLive((s) => s.drawn);
  const words = useLive((s) => s.words);
  const busy = useLive((s) => s.busy);
  // Values are read from the drawn slide, so they are read again whenever it was drawn.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const look = useMemo(() => (selection ? lookOf(selection) : null), [selection, drawn, design]);
  if (!selection || !design || !brand || !look || busy === 'move' || busy === 'size') return null;
  const node = nodeOf(selection) as ElementNode | null;
  if (!node) return null;
  const id = selection;
  const isTextPart = node.runs !== undefined;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-4">
      <div
        role="toolbar"
        aria-label="Selected part"
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-border bg-card/95 p-1 shadow-lg backdrop-blur-sm"
        onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); }}
      >
        {isTextPart ? <TextTools key={`${id}${words ? 'w' : ''}`} id={id} look={look} /> : <span className="max-w-48 truncate px-2 text-xs text-muted-foreground">{nameOf(id)}</span>}
        <Line />
        <Popover>
          <PopoverTrigger className={tool()} title="Transparency" aria-label="Transparency"><SquareDashedBottom /></PopoverTrigger>
          <PopoverContent className="w-56">
            <Slide label="Transparency" min={0} max={100} step={1} value={Math.round((1 - look.opacity) * 100)} show={`${Math.round((1 - look.opacity) * 100)}%`} onChange={(v) => setLook(id, { opacity: v === 0 ? undefined : String(1 - v / 100) }, 'Change transparency', 'opacity')} />
          </PopoverContent>
        </Popover>
        {isShifted(id) ? <Tool label="Back to its place" onClick={() => backToPlace(id)}><Undo2 /></Tool> : null}
        <Tool label="Delete" onClick={() => deletePart(id)}><Trash2 /></Tool>
      </div>
    </div>
  );
}

function TextTools({ id, look }: { id: string; look: NonNullable<ReturnType<typeof lookOf>> }) {
  const design = useCarousel((s) => s.view!.design);
  const brand = useCarousel((s) => s.loaded!.brand);
  const words = useLive((s) => s.words);
  const [find, setFind] = useState('');
  const fonts = useMemo(() => fontOptions(design, brand, look.weight), [design, brand, look.weight]);
  const marked = styleOfWords(id, 'mark') === 'primary';
  const bold = words ? styleOfWords(id, 'bold') === true : look.weight >= 600;
  const italic = words ? styleOfWords(id, 'italic') === true : look.italic;
  const wordColor = words ? styleOfWords(id, 'color') : undefined;
  const color = typeof wordColor === 'string' ? (wordColor.startsWith('$') ? design.tokens[wordColor.slice(1)] ?? look.color : wordColor) : look.color;
  const size = Math.round(look.size * 10) / 10;
  const setSize = (v: number) => { if (v >= 6 && v <= 600) setLook(id, { 'font-size': fieldFor(id, 'font-size').startsWith('attrs') ? String(v) : `${v}px` }, 'Change text size', 'size'); };

  return (
    <>
      <Popover onOpenChange={() => setFind('')}>
        <PopoverTrigger className={cn(tool(), 'max-w-36 px-2')} aria-label="Font"><span className="truncate">{look.family}</span><ChevronDown className="opacity-60" /></PopoverTrigger>
        <PopoverContent className="w-60" align="start">
          <Input autoFocus placeholder="Find a font" aria-label="Find a font" value={find} onChange={(e) => setFind(e.target.value)} className="h-8" />
          <div className="max-h-64 overflow-y-auto">
            {fonts.filter((f) => f.family.toLowerCase().includes(find.trim().toLowerCase())).map((f) => (
              <button key={f.family} type="button" onClick={() => setLook(id, f.values, 'Change font')} className={cn('flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted', f.family === look.family && 'text-primary')}>
                {f.family}{f.use ? <span className="text-xs text-muted-foreground">{f.use}</span> : null}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <Line />
      <Tool label="Smaller" onClick={() => setSize(Math.ceil(size) - 1)}><Minus /></Tool>
      <SizeField key={size} size={size} onSize={setSize} />
      <Tool label="Larger" onClick={() => setSize(Math.floor(size) + 1)}><Plus /></Tool>
      <Line />
      <Popover>
        <PopoverTrigger className={tool()} title="Colour" aria-label="Colour"><span className="flex flex-col items-center gap-0.5 text-sm font-semibold leading-none">A<span className="h-1 w-4 rounded-sm border border-border" style={{ backgroundColor: color }} /></span></PopoverTrigger>
        <PopoverContent className="w-60"><ColorPicker now={color} onPick={(v) => setColor(id, v)} /></PopoverContent>
      </Popover>
      {look.inDrawing ? null : (
        <Tool label={words ? 'Highlight the chosen words' : 'Highlight'} on={marked} onClick={() => styleWords(id, 'mark', marked ? undefined : 'primary', marked ? 'Remove highlight' : 'Highlight')}><Highlighter /></Tool>
      )}
      <Tool label="Bold" on={bold} onClick={() => (words ? styleWords(id, 'bold', bold ? undefined : true, 'Bold') : setWhole(id, 'font-weight', bold ? '400' : '700', 'bold', 'Bold'))}><Bold /></Tool>
      {look.inDrawing ? null : (
        <>
          <Tool label="Italic" on={italic} onClick={() => (words ? styleWords(id, 'italic', italic ? undefined : true, 'Italic') : setWhole(id, 'font-style', italic ? 'normal' : 'italic', 'italic', 'Italic'))}><Italic /></Tool>
          <Tool label="Capitals" on={look.caps} onClick={() => setLook(id, { 'text-transform': look.caps ? 'none' : 'uppercase' }, 'Capitals')}><CaseUpper /></Tool>
          <Line />
          {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([a, Icon]) => (
            <Tool key={a} label={`Align ${a}`} on={look.align === a} onClick={() => setLook(id, { 'text-align': a }, 'Align text')}><Icon /></Tool>
          ))}
          <Popover>
            <PopoverTrigger className={tool()} title="Spacing" aria-label="Spacing"><WholeWord /></PopoverTrigger>
            <PopoverContent className="w-60">
              <Slide label="Between letters" min={-0.1} max={0.5} step={0.005} value={look.letter} show={`${Math.round(look.letter * 1000)}`} onChange={(v) => setLook(id, { 'letter-spacing': `${v}em` }, 'Change letter spacing', 'letter')} />
              <Slide label="Between lines" min={0.7} max={2.5} step={0.01} value={look.line} show={look.line.toFixed(2)} onChange={(v) => setLook(id, { 'line-height': String(v) }, 'Change line spacing', 'line')} />
            </PopoverContent>
          </Popover>
        </>
      )}
    </>
  );
}

function SizeField({ size, onSize }: { size: number; onSize: (v: number) => void }) {
  const [text, setText] = useState(String(size));
  const send = () => { const v = Number(text.replace(',', '.')); if (Number.isFinite(v) && v !== size) onSize(v); };
  return (
    <input
      aria-label="Text size" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={send}
      onKeyDown={(e) => { if (e.key === 'Enter') { send(); e.currentTarget.blur(); } }}
      className="h-7 w-12 rounded-md border border-input bg-transparent text-center text-sm tabular-nums outline-none focus-visible:border-ring"
    />
  );
}
