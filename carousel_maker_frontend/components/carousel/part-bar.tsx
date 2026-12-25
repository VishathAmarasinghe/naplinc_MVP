'use client';

import { backToPlace, canMirror, fieldFor, fillingOf, fillTarget, group, isGroup, isPinned, isShifted, kindOf, linkOf, mirror, nameAll, nameOf, nodeOf, pageNow, setFilling, setPinned, slidesOf, styleKind, tokensNow, ungroup } from '@vb/hands';
import { EFFECT_LIMITS, type Color, type ElementNode, type IconNode, type ImageNode, type Run, type TextEffect } from '@vb/schema';
import {
  AlignCenter, AlignLeft, AlignRight, Baseline, Blend, Bold, CaseUpper, Check, ChevronDown, Crop, FlipHorizontal2, Group, Highlighter, ImageUp, Italic, Link2, List, ListOrdered, Lock, Minus, Move, PaintBucket, PaintRoller, Plus,
  Shapes, SlidersHorizontal, Square, SquareDashedBottom, SquareRoundCorner, MessageSquare, Sparkles, Strikethrough, Trash2, Underline, Undo2, Ungroup,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { deleteParts, setBackground } from '@/lib/carousel/actions';
import { learnIcons, notify, useCarousel, useLive } from '@/lib/carousel/store';
import { startCropping, stopCropping } from '@/lib/carousel/crop';
import { fontOptions, hasLine, lookOf, setColor, setEffect, setField, setLook, setWhole, toggleLine, type LookNow } from '@/lib/carousel/look';
import { pickPictureFor } from '@/lib/carousel/menu';
import { startPainting } from '@/lib/carousel/painting';
import { boxLook, drawnColors, setBorder, setDrawnColor, setFill, setIconColor, setRadius, setStroke, strokeOf } from '@/lib/carousel/surface';
import { setList, styleOfWords, styleWords } from '@/lib/carousel/typing';
import { useUi } from '@/lib/carousel/ui';
import { cn } from '@/lib/utils';
import { askInChat } from '@/lib/carousel/chat/chat';
import { ColorPicker } from './color-picker';
import { FillingChoice } from './filling';
import { onlyHere, takeForAll, useSame } from '@/lib/carousel/same';
import { Choice, Line, Slide, Tool, tool } from './fields';
import { IconSearch } from './icon-search';

function Pop({ label, icon, children, className, on }: { label: string; icon: React.ReactNode; children: React.ReactNode; className?: string; on?: boolean }) {
  return (
    <Popover>
      <PopoverTrigger className={tool(on)} title={label} aria-label={label}>{icon}</PopoverTrigger>
      <PopoverContent className={className ?? 'w-60'}>{children}</PopoverContent>
    </Popover>
  );
}
const Dot = ({ color }: { color: string | null }) => <span className={cn('size-5 rounded-full border border-border', !color && 'bg-[linear-gradient(135deg,transparent_46%,var(--color-destructive)_46%,var(--color-destructive)_54%,transparent_54%)]')} style={color ? { backgroundColor: color } : undefined} />;

/** The quick changes for what is selected, above the slide. It keeps the words that are chosen while its buttons are used. */
export function PartBar() {
  const chosen = useCarousel((s) => s.chosen);
  const design = useCarousel((s) => s.view?.design);
  const ready = useCarousel((s) => !!s.loaded);
  const ground = useCarousel((s) => s.ground);
  const cropping = useCarousel((s) => s.cropping);
  const painting = useCarousel((s) => s.painting);
  const busy = useLive((s) => s.busy);
  useLive((s) => s.drawn); // the tools read their values from the drawn slide
  if (!design || !ready || (busy && busy !== 'nudge' && busy !== 'crop')) return null;

  let tools: React.ReactNode = null;
  if (painting) tools = <><span className="px-2 text-xs text-muted-foreground">Click the part that gets this style</span><Tool label="Stop copying the style" onClick={() => useCarousel.setState({ painting: null })}><Check /></Tool></>;
  else if (cropping) tools = <CropTools id={cropping} />;
  else if (chosen.some(isPinned)) tools = <><span className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground"><Lock className="size-3.5" />{nameAll(chosen)}</span><button type="button" className={cn(tool(), 'px-2')} onClick={() => setPinned(chosen, false)}>Unlock</button></>;
  else if (chosen.length > 1) tools = <SeveralTools ids={chosen} />;
  else if (chosen.length === 1) tools = <PartTools id={chosen[0]!} />;
  else if (ground) tools = <GroundTools />;
  if (!tools) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex flex-col items-center gap-2 px-2">
      <div
        role="toolbar"
        aria-label="Selected part"
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-border bg-card/95 p-1 shadow-lg backdrop-blur-sm"
        onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); }}
      >
        {tools}
        {chosen.length && !painting && !cropping ? <><Line /><PositionButton /><Tool label="Ask in chat" onClick={() => askInChat()}><MessageSquare /></Tool></> : null}
      </div>
      {chosen.length === 1 && !painting && !cropping ? <OnlyHere id={chosen[0]!} /> : null}
    </div>
  );
}

/** After a change that other slides could have too. Without an answer it stays on this slide. */
function OnlyHere({ id }: { id: string }) {
  const offer = useSame((s) => s.offer);
  if (offer?.id !== id) return null;
  return (
    <div role="group" aria-label="Where to change it" className="pointer-events-auto flex items-center gap-1 rounded-full border border-border bg-card/95 p-1 text-xs shadow-lg backdrop-blur-sm" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" className="rounded-full px-3 py-1 hover:bg-muted" onClick={onlyHere}>Only here</button>
      <button type="button" className="rounded-full bg-primary/15 px-3 py-1 font-medium text-primary hover:bg-primary/25" onClick={takeForAll}>All {offer.name}</button>
    </div>
  );
}

/** Place, size and alignment open on the left, over the panel that is there. */
function PositionButton() {
  const on = useUi((s) => s.position);
  return <button type="button" title="Place, size and alignment" aria-pressed={on} className={cn(tool(on), 'px-2 text-xs font-medium')} onClick={() => useUi.setState({ position: !on })}><Move />Position</button>;
}

function SeveralTools({ ids }: { ids: string[] }) {
  const together = isGroup(ids);
  return (
    <>
      <span className="px-2 text-xs text-muted-foreground">{ids.length} parts</span>
      <Line />
      <Tool label={together ? 'Ungroup' : 'Group'} onClick={() => (together ? ungroup(ids) : group(ids))}>{together ? <Ungroup /> : <Group />}</Tool>
      <Tool label="Delete" onClick={() => deleteParts(ids)}><Trash2 /></Tool>
    </>
  );
}

function PartTools({ id }: { id: string }) {
  const words = useLive((s) => s.words);
  const [node, look] = [nodeOf(id), lookOf(id)];
  if (!node || !look) return null;
  const kind = kindOf(node);
  const style = styleKind(id);
  const linked = linkOf(id);
  const see = Math.round((1 - look.opacity) * 100);
  return (
    <>
      {style === 'text' && (node as ElementNode).runs ? <TextTools key={`${id}${words ? 'w' : ''}`} id={id} look={look} /> : (
        <><span className="max-w-40 truncate px-2 text-xs text-muted-foreground">{nameOf(id)}</span><Line /></>
      )}
      {kind === 'image' ? <PictureTools id={id} node={node as ImageNode} /> : kind === 'icon' ? <IconTools id={id} node={node as IconNode} /> : style === 'shape' ? <BoxTools id={id} /> : style !== 'text' ? <DrawingTools id={id} /> : null}
      {style !== 'text' && fillTarget(id) ? <Pop label="Gradient or pattern" icon={<Blend />} className="max-h-[70vh] w-72 overflow-y-auto" on={!!fillingOf(id)}><FillingChoice value={fillingOf(id)} onValue={(f, slider) => setFilling(id, f, slider)} /></Pop> : null}
      {canMirror(id) ? <Tool label="Mirror" onClick={() => mirror(id)}><FlipHorizontal2 /></Tool> : null}
      {linked ? <button type="button" title="A change is made on all of them. Choose “only here” under Position." className={cn(tool(), 'px-2 text-xs')} onClick={() => useUi.setState({ position: true })}><Link2 />{slidesOf(linked.id).length} slides</button> : null}
      <Line />
      {kind === 'element' ? (
        <Pop label="Transparency" icon={<SquareDashedBottom />} className="w-56">
          <Slide label="Transparency" min={0} max={100} value={see} show={`${see}%`} onChange={(v) => setLook(id, { opacity: v === 0 ? undefined : String(Math.round(100 - v) / 100) }, 'Change transparency', 'opacity')} />
        </Pop>
      ) : null}
      {style ? <Tool label="Copy style" onClick={() => startPainting(id)}><PaintRoller /></Tool> : null}
      {isShifted(id) ? <Tool label="Back to its place" onClick={() => backToPlace(id)}><Undo2 /></Tool> : null}
      <Tool label="Delete" onClick={() => deleteParts([id])}><Trash2 /></Tool>
    </>
  );
}

function BoxTools({ id }: { id: string }) {
  const box = boxLook(id);
  if (!box) return null;
  const width = Math.round(box.border);
  return (
    <>
      <Pop label="Fill" icon={box.gradient ? <PaintBucket /> : <Dot color={box.fill} />}><ColorPicker now={box.fill ?? '#FFFFFF'} onPick={(v) => setFill(id, v)} onNone={() => setFill(id, undefined)} /></Pop>
      <Pop label="Border" icon={<Square />}>
        <Slide label="Thickness" min={0} max={24} value={width} show={`${width}`} onChange={(v) => setBorder(id, v, box.border ? box.borderColor : '$ink', true)} />
        {width ? <ColorPicker now={box.borderColor} onPick={(v) => setBorder(id, width, v)} /> : null}
      </Pop>
      <Pop label="Corners" icon={<SquareRoundCorner />} className="w-56"><Slide label="Round corners" min={0} max={box.radiusMax} value={Math.round(box.radius)} show={`${Math.round(box.radius)}`} onChange={(v) => setRadius(id, v)} /></Pop>
    </>
  );
}

/** So many colours of a drawing fit in the bar. */
const COLORS = 6;
function DrawingTools({ id }: { id: string }) {
  const colors = drawnColors(id).slice(0, COLORS);
  const stroke = strokeOf(id);
  return (
    <>
      {colors.map((c, i) => <Pop key={i} label={`Colour ${c.color}`} icon={<Dot color={c.color} />}><ColorPicker key={c.color} now={c.color} onPick={(v) => setDrawnColor(id, c.places, v)} /></Pop>)}
      {stroke ? <Pop label="Line thickness" icon={<Minus />} className="w-56"><Slide label="Line thickness" min={1} max={40} value={stroke.width} show={String(stroke.width)} onChange={(v) => setStroke(id, stroke.places, v)} /></Pop> : null}
    </>
  );
}

function IconTools({ id, node }: { id: string; node: IconNode }) {
  const tokens = tokensNow();
  const color = node.color.startsWith('$') ? tokens[node.color.slice(1)] ?? '#000000' : node.color;
  const replace = async (name: string) => { try { await learnIcons([name]); setField(id, 'icon', name, 'Replace icon'); } catch { notify('The icon could not be loaded.'); } };
  return (
    <>
      <Pop label="Colour" icon={<Dot color={color} />}><ColorPicker now={color} onPick={(v) => setIconColor(id, v)} /></Pop>
      <Pop label="Replace icon" icon={<Shapes />} className="w-72"><IconSearch onPick={(name) => void replace(name)} /></Pop>
    </>
  );
}

const PLAIN = { brightness: 100, contrast: 100, saturation: 100 };
function PictureTools({ id, node }: { id: string; node: ImageNode }) {
  const f = node.filters ?? PLAIN;
  const tokens = tokensNow();
  const tint = node.tint && (node.tint.color.startsWith('$') ? tokens[node.tint.color.slice(1)] : node.tint.color);
  const filter = (key: keyof typeof PLAIN, name: string) => <Slide label={name} min={0} max={200} value={f[key]} show={`${Math.round(f[key])}%`} onChange={(v) => setField(id, 'filters', { ...f, [key]: v }, `Change ${name.toLowerCase()}`, true)} />;
  return (
    <>
      <Tool label="Replace picture" onClick={() => void pickPictureFor(id)}><ImageUp /></Tool>
      <Tool label="Move inside its frame" onClick={() => startCropping(id)}><Crop /></Tool>
      <Tool label="Flip" on={!!node.flip} onClick={() => setField(id, 'flip', node.flip ? undefined : true, 'Flip picture')}><FlipHorizontal2 /></Tool>
      <Pop label="Adjust" icon={<SlidersHorizontal />}>
        {filter('brightness', 'Brightness')}{filter('contrast', 'Contrast')}{filter('saturation', 'Saturation')}
        <button type="button" className="rounded-md border border-border py-1 text-xs hover:bg-muted disabled:opacity-50" disabled={!node.filters} onClick={() => setField(id, 'filters', undefined, 'Reset picture')}>As it was</button>
      </Pop>
      <Pop label="Tint" icon={<PaintBucket />} on={!!node.tint}>
        {node.tint ? <Slide label="Strength" min={0} max={100} value={Math.round(node.tint.opacity * 100)} show={`${Math.round(node.tint.opacity * 100)}%`} onChange={(v) => setField(id, 'tint', { ...node.tint, opacity: v / 100 }, 'Change tint', true)} /> : null}
        <ColorPicker now={tint ?? '#000000'} onPick={(color) => setField(id, 'tint', { color, opacity: node.tint?.opacity ?? 0.4 }, 'Change tint')} {...(node.tint ? { onNone: () => setField(id, 'tint', undefined, 'Remove tint') } : {})} />
      </Pop>
    </>
  );
}

function CropTools({ id }: { id: string }) {
  const node = nodeOf(id) as ImageNode | null;
  if (!node) return null;
  return (
    <div className="flex items-center gap-3 px-2">
      <span className="text-xs text-muted-foreground">Drag the picture</span>
      <div className="w-40"><Slide label="Zoom" min={1} max={4} step={0.01} value={node.zoom} show={`${Math.round(node.zoom * 100)}%`} onChange={(v) => setField(id, 'zoom', v, 'Zoom picture', true)} /></div>
      <button type="button" className={cn(tool(true), 'px-3')} onClick={stopCropping}>Done</button>
    </div>
  );
}

function GroundTools() {
  const open = useUi((s) => s.groundOpen);
  const margins = useUi((s) => s.margins);
  const tokens = tokensNow();
  const page = pageNow();
  if (!page) return null;
  const at = page.background.findIndex((l) => l.type === 'solid');
  const layer = page.background[at];
  const value = layer?.type === 'solid' ? layer.color : '$bg';
  const color = value.startsWith('$') ? tokens[value.slice(1)] ?? '#FFFFFF' : value;
  // A new colour takes the place of the old one or of a gradient; dots and pictures over it stay.
  const pick = (v: string) => {
    const solid = { type: 'solid' as const, color: v as `#${string}` };
    setBackground(page.id, at >= 0 ? page.background.map((l, i) => (i === at ? solid : l)) : [solid, ...page.background.filter((l) => l.type !== 'gradient')], true);
  };
  return (
    <>
      <span className="px-2 text-xs text-muted-foreground">Background</span>
      <Popover open={open} onOpenChange={(groundOpen) => useUi.setState({ groundOpen })}>
        <PopoverTrigger className={tool()} title="Background colour" aria-label="Background colour"><Dot color={layer ? color : null} /></PopoverTrigger>
        <PopoverContent className="w-60"><ColorPicker now={color} onPick={pick} /></PopoverContent>
      </Popover>
      <button type="button" aria-pressed={margins} className={cn(tool(margins), 'px-2 text-xs')} onClick={() => useUi.setState({ margins: !margins })}>Margins</button>
    </>
  );
}

const HIGHLIGHT = { color: '$accent', radius: 0, spread: 30 } as const;

function TextTools({ id, look }: { id: string; look: LookNow }) {
  const design = useCarousel((s) => s.view!.design);
  const brand = useCarousel((s) => s.loaded!.brand);
  const words = useLive((s) => s.words);
  const [find, setFind] = useState('');
  const fonts = useMemo(() => fontOptions(design, brand, look.weight), [design, brand, look.weight]);
  const node = nodeOf(id) as ElementNode;
  const marked = styleOfWords(id, 'mark') === 'primary';
  const highlight = styleOfWords(id, 'highlight');
  const bold = words ? styleOfWords(id, 'bold') === true || look.weight >= 600 : look.weight >= 600;
  const italic = words ? styleOfWords(id, 'italic') === true : look.italic;
  const wordColor = words ? styleOfWords(id, 'color') : undefined;
  const real = (c: string) => (c.startsWith('$') ? tokensNow(id)[c.slice(1)] ?? look.color : c);
  const color = wordColor ? real(wordColor) : look.color;
  const size = Math.round(look.size * 10) / 10;
  const setSize = (v: number) => { if (v >= 6 && v <= 600) setLook(id, { 'font-size': fieldFor(id, 'font-size').startsWith('attrs') ? String(v) : `${v}px` }, 'Change text size', 'size'); };
  const paint = (h: Run['highlight'], label = 'Highlight') => styleWords(id, { highlight: h, mark: undefined }, label, { key: `highlight:${id}` });
  const list = (kind: 'bullet' | 'number') => setList(id, node.list === kind ? undefined : kind);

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
      <Pop label="Colour" icon={<span className="flex flex-col items-center gap-0.5 text-sm font-semibold leading-none">A<span className="h-1 w-4 rounded-sm border border-border" style={{ backgroundColor: color }} /></span>}>
        <ColorPicker now={color} onPick={(v) => setColor(id, v)} />
      </Pop>
      {look.inDrawing ? null : (
        <Pop label={words ? 'Highlight the chosen words' : 'Highlight'} icon={<Highlighter />} on={marked || !!highlight}>
          <button type="button" className="rounded-md border border-border py-1 text-xs hover:bg-muted" onClick={() => (marked || highlight ? styleWords(id, { mark: undefined, highlight: undefined }, 'Remove highlight') : styleWords(id, { mark: 'primary' }, 'Highlight'))}>{marked || highlight ? 'Remove the highlight' : 'Highlight in the accent colour'}</button>
          <ColorPicker now={real(highlight?.color ?? '$accent')} onPick={(v) => paint({ ...HIGHLIGHT, ...highlight, color: v as `#${string}` })} />
          {highlight ? (
            <>
              <Slide label="Roundness" min={0} max={100} value={highlight.radius} show={`${highlight.radius}`} onChange={(radius) => paint({ ...highlight, radius })} />
              <Slide label="Spread" min={0} max={100} value={highlight.spread} show={`${highlight.spread}`} onChange={(spread) => paint({ ...highlight, spread })} />
            </>
          ) : null}
        </Pop>
      )}
      <Tool label="Bold" on={bold} onClick={() => (words ? styleWords(id, { bold: styleOfWords(id, 'bold') ? undefined : true }, 'Bold') : setWhole(id, 'font-weight', bold ? '400' : '700', 'bold', 'Bold'))}><Bold /></Tool>
      {look.inDrawing ? null : (
        <>
          <Tool label="Italic" on={italic} onClick={() => (words ? styleWords(id, { italic: italic ? undefined : true }, 'Italic') : setWhole(id, 'font-style', italic ? 'normal' : 'italic', 'italic', 'Italic'))}><Italic /></Tool>
          <Tool label="Underline" on={hasLine(id, 'underline')} onClick={() => toggleLine(id, 'underline')}><Underline /></Tool>
          <Line />
          <Pop label="Alignment and spacing" icon={look.align === 'center' ? <AlignCenter /> : look.align === 'right' ? <AlignRight /> : <AlignLeft />}>
            <div className="flex items-center gap-0.5">
              {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([a, Icon]) => (
                <Tool key={a} label={`Align ${a}`} on={look.align === a} onClick={() => setLook(id, { 'text-align': a }, 'Align text')}><Icon /></Tool>
              ))}
              <Line />
              <Tool label="Strike through" on={hasLine(id, 'strike')} onClick={() => toggleLine(id, 'strike')}><Strikethrough /></Tool>
              <Tool label="Capitals" on={look.caps} onClick={() => setLook(id, { 'text-transform': look.caps ? 'none' : 'uppercase' }, 'Capitals')}><CaseUpper /></Tool>
            </div>
            <Slide label="Between letters" min={-0.1} max={0.5} step={0.005} value={look.letter} show={`${Math.round(look.letter * 1000)}`} onChange={(v) => setLook(id, { 'letter-spacing': `${v}em` }, 'Change letter spacing', 'letter')} />
            <Slide label="Between lines" min={0.7} max={2.5} step={0.01} value={look.line} show={look.line.toFixed(2)} onChange={(v) => setLook(id, { 'line-height': String(v) }, 'Change line spacing', 'line')} />
          </Pop>
          <Tool label="List with dots" on={node.list === 'bullet'} onClick={() => list('bullet')}><List /></Tool>
          <Tool label="List with numbers" on={node.list === 'number'} onClick={() => list('number')}><ListOrdered /></Tool>
          <Pop label="Text box" icon={<Baseline />}><TextBox id={id} /></Pop>
          <Pop label="Text effect" icon={<Sparkles />} on={!!node.effect}><Effects id={id} now={node.effect} /></Pop>
        </>
      )}
    </>
  );
}

const EFFECTS: Record<TextEffect['kind'], TextEffect> = {
  shadow: { kind: 'shadow', color: '$ink', distance: 0.05, blur: 0.08, strength: 0.35 },
  // Not the first accent colour: words are often marked with it, and would run together.
  outline: { kind: 'outline', color: '$accent2', width: 0.03 },
  hollow: { kind: 'hollow', width: 0.025 },
};
/** Under pale letters a shadow in the colour of the text would only blur them. */
function startOf(kind: TextEffect['kind'], id: string): TextEffect {
  const e = EFFECTS[kind];
  const [r, g, b] = [1, 3, 5].map((i) => parseInt((tokensNow(id).ink ?? '#000000').slice(i, i + 2), 16));
  return e.kind === 'shadow' && r! * 0.3 + g! * 0.59 + b! * 0.11 > 128 ? { ...e, color: '$accent2', strength: 0.8 } : e;
}
const EFFECT_NAMES = [{ value: 'none', name: 'None' }, { value: 'shadow', name: 'Shadow' }, { value: 'outline', name: 'Outline' }, { value: 'hollow', name: 'Hollow' }] as const;
function Effects({ id, now }: { id: string; now: TextEffect | undefined }) {
  const real = (c: string) => (c.startsWith('$') ? tokensNow(id)[c.slice(1)] ?? '#000000' : c);
  const slide = (label: string, key: 'width' | 'distance' | 'blur' | 'strength', value: number, next: (v: number) => TextEffect) => {
    const [min, max] = EFFECT_LIMITS[key];
    return <Slide label={label} min={min} max={max} step={0.005} value={value} show={`${Math.round(value * 100)}%`} onChange={(v) => setEffect(id, next(v), true)} />;
  };
  return (
    <>
      <Choice label="Text effect" value={now?.kind ?? 'none'} options={EFFECT_NAMES} onValue={(v) => setEffect(id, v === 'none' ? undefined : startOf(v, id))} />
      {now?.kind === 'shadow' ? <>{slide('Distance', 'distance', now.distance, (distance) => ({ ...now, distance }))}{slide('Softness', 'blur', now.blur, (blur) => ({ ...now, blur }))}{slide('Strength', 'strength', now.strength, (strength) => ({ ...now, strength }))}</> : null}
      {now?.kind === 'outline' || now?.kind === 'hollow' ? slide('Thickness', 'width', now.width, (width) => ({ ...now, width })) : null}
      {now && 'color' in now ? <ColorPicker now={real(now.color)} onPick={(v) => setEffect(id, { ...now, color: v as Color })} /> : null}
      {now?.kind === 'hollow' ? <p className="text-xs text-muted-foreground">Its line has the colour of the text. Best for large titles.</p> : null}
    </>
  );
}

/** The box a text stands in: a fill of its own, as Canva's "background". */
function TextBox({ id }: { id: string }) {
  const box = boxLook(id);
  if (!box) return null;
  return (
    <>
      <p className="text-xs text-muted-foreground">Colour behind the whole text</p>
      <ColorPicker now={box.fill ?? '#FFFFFF'} onPick={(v) => setFill(id, v)} {...(box.fill || box.gradient ? { onNone: () => setFill(id, undefined) } : {})} />
      {box.fill ? <Slide label="Round corners" min={0} max={box.radiusMax} value={Math.round(box.radius)} show={`${Math.round(box.radius)}`} onChange={(v) => setRadius(id, v)} /> : null}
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
