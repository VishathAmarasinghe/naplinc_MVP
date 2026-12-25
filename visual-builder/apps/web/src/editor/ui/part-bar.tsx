import { groundLayers, isLine, withColor } from '@vb/ops';
import { pictureRadius } from '@vb/renderer';
import { TABLE_COLUMNS_MAX, TABLE_ROWS_MAX } from '@vb/blocks';
import { type BlockNode, type Color, type ElementNode, type IconNode, type ImageNode, type Run } from '@vb/schema';
import {
  AlignCenter, AlignLeft, AlignRight, BetweenHorizontalEnd, BetweenVerticalEnd, Blend, Bold, CaseUpper, ChartColumn, Palette, Table2, Check, ChevronDown, Crop, FlipHorizontal2, Group, Highlighter, ImageUp, Italic, List, Lock, Minus, Move, PaintBucket, PaintRoller, Plus,
  Settings2, Shapes, SlidersHorizontal, Square, SquareDashedBottom, SquareRoundCorner, MessageSquare, Spline, Wallpaper, Strikethrough, Trash2, Undo2, Ungroup,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { backToPlace, deleteParts, group, isGroup, isShifted, setPinned, ungroup } from '../actions.ts';
import { isWaiting } from '../add.ts';
import { change, looks } from '../whole.ts';
import { learnIcons, isPinned, nodeOf, notify, pageNow, tokensNow, useEditor, useLive } from '../store.ts';
import { startCropping, stopCropping } from '../crop.ts';
import { fontOptions, hasLine, isBold, isItalic, lookOf, setCaps, setColor, setField, setLook, setOpacity, setSize, toggleBold, toggleItalic, toggleLine, type LookNow } from '../look.ts';
import { pickPictureFor } from '../menu.ts';
import { kindOf } from '../part.ts';
import { nameAll, nameOf } from '../slides.ts';
import { startPainting, styleKind } from '../style.ts';
import { boxLook, drawnColors, lineStyleNow, setBorder, setDrawnColor, setFill, setIconColor, setRadius, setStroke, strokeOf } from '../surface.ts';
import { setList, styleOfWords, styleWords } from '../typing.ts';
import { openPanel, openPart, useUi } from '../ui.ts';
import { cn } from '@/lib/utils';
import { useLeftOpen } from './left-open.ts';
import { askInChat } from '../chat.ts';
import { fillTarget, fillingOf, setFilling, canMirror, mirror } from '../decorate.ts';
import { ChartColours, KindChoice, StyleChoice, TableColours, tableOf } from '../../panels/drawn.tsx';
import { addTableColumn, addTableRow } from '../../panels/TablePanel.tsx';
import { ColorPicker } from './color-picker.tsx';
import { FillingChoice } from './filling.tsx';
import { Line, Slide, Tool, tool } from './fields.tsx';
import { LineFields } from './line-fields.tsx';
import { IconSearch } from './icon-search.tsx';

/** Left out when the canvas is narrow, so that the bar stays one row: the panel at the left, the small bar at the part or the right-click menu has it too. */
const ROOMY = '@max-2xl:hidden';

function Pop({ label, icon, children, className, on }: { label: string; icon: React.ReactNode; children: React.ReactNode; className?: string; on?: boolean }) {
  return (
    <Popover>
      <PopoverTrigger className={tool(on)} title={label} aria-label={label}>{icon}</PopoverTrigger>
      <PopoverContent className={className ?? 'w-60'}>{children}</PopoverContent>
    </Popover>
  );
}
const Dot = ({ color }: { color: string | null }) => <span className={cn('size-5 rounded-full border border-border', !color && 'bg-[linear-gradient(135deg,transparent_46%,var(--color-destructive)_46%,var(--color-destructive)_54%,transparent_54%)]')} style={color ? { backgroundColor: color } : undefined} />;

/** The quick changes for what is selected, above the page. It keeps the words that are chosen while its buttons are used. */
export function PartBar() {
  const chosen = useEditor((s) => s.chosen);
  const design = useEditor((s) => s.view?.design);
  const ready = useEditor((s) => !!s.loaded);
  const ground = useEditor((s) => s.ground);
  const cropping = useEditor((s) => s.cropping);
  const painting = useEditor((s) => s.painting);
  const busy = useLive((s) => s.busy);
  useLive((s) => s.drawn); // the tools read their values from the drawn page
  if (!design || !ready || (busy && busy !== 'nudge' && busy !== 'crop')) return null;

  let tools: React.ReactNode = null;
  if (painting) tools = <><span className="px-2 text-xs text-muted-foreground">Click the part that gets this style</span><Tool label="Stop copying the style" onClick={() => useEditor.setState({ painting: null })}><Check /></Tool></>;
  else if (cropping) tools = <CropTools id={cropping} />;
  else if (chosen.some(isPinned)) tools = <><span className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground"><Lock className="size-3.5" />{nameAll(chosen)}</span><button type="button" className={cn(tool(), 'px-2')} onClick={() => setPinned(chosen, false)}>Unlock</button></>;
  else if (chosen.length > 1) tools = <SeveralTools ids={chosen} />;
  else if (chosen.length === 1) tools = <PartTools id={chosen[0]!} />;
  else if (ground) tools = <GroundTools />;
  if (!tools) return null;

  return (
    <div className="@container pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-2">
      <div
        role="toolbar"
        aria-label="Selected part"
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-border bg-card/95 p-1 shadow-lg backdrop-blur-sm"
        onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); }}
      >
        {tools}
        {chosen.length && !painting && !cropping ? <><Line /><PartButton part="edit" label="Edit" title="All settings of this part" icon={<Settings2 />} /><PartButton part="position" title="Place, size and alignment" icon={<Move />} /><Tool label="Ask in chat" onClick={() => askInChat()}><MessageSquare /></Tool></> : null}
      </div>
    </div>
  );
}

/** What opens on the left, over the panel that is there. */
function PartButton({ part, label, title, icon }: { part: 'edit' | 'position'; label?: string; title: string; icon: React.ReactNode }) {
  const [open, now] = [useLeftOpen(), useUi((s) => s.part)];
  const on = open && now === part;
  return <button type="button" title={title} aria-label={label ?? 'Position'} aria-pressed={on} className={cn(tool(on), label && 'px-2 text-xs font-medium')} onClick={() => (on ? useUi.setState({ part: null }) : openPart(part))}>{icon}{label ? <span className={ROOMY}>{label}</span> : null}</button>;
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
  const see = Math.round((1 - look.opacity) * 100);
  return (
    <>
      {style === 'text' && (node as ElementNode).runs ? <TextTools key={`${id}${words ? 'w' : ''}`} id={id} look={look} /> : (
        <><span className="max-w-40 truncate px-2 text-xs text-muted-foreground">{nameOf(id)}</span><Line /></>
      )}
      {kind === 'image' ? <PictureTools id={id} node={node as ImageNode} /> : kind === 'icon' ? <IconTools id={id} node={node as IconNode} /> : kind === 'block' && (node as BlockNode).block === 'chart' ? <ChartTools node={node as BlockNode} /> : kind === 'block' && (node as BlockNode).block === 'table' ? <TableTools node={node as BlockNode} /> : style === 'shape' ? <BoxTools id={id} /> : style !== 'text' ? <DrawingTools id={id} /> : null}
      {style !== 'text' && fillTarget(id) ? <Pop label="Gradient or pattern" icon={<Blend />} className="max-h-[70vh] w-72 overflow-y-auto" on={!!fillingOf(id)}><FillingChoice value={fillingOf(id)} onValue={(f, slider) => setFilling(id, f, slider)} /></Pop> : null}
      {canMirror(id) ? <Tool label="Mirror" onClick={() => mirror(id)}><FlipHorizontal2 /></Tool> : null}
      <Line />
      {kind === 'element' && style !== 'text' ? (
        <Pop label="Transparency" icon={<SquareDashedBottom />} className="w-56">
          <Slide label="Transparency" min={0} max={100} value={see} show={`${see}%`} onChange={(v) => setOpacity(id, v)} />
        </Pop>
      ) : null}
      {style ? <span className={ROOMY}><Tool label="Copy style" onClick={() => startPainting(id)}><PaintRoller /></Tool></span> : null}
      {isShifted(id) ? <Tool label="Back to its place" onClick={() => backToPlace(id)}><Undo2 /></Tool> : null}
      <span className={ROOMY}><Tool label="Delete" onClick={() => deleteParts([id])}><Trash2 /></Tool></span>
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

function ChartTools({ node }: { node: BlockNode }) {
  return (
    <>
      <Pop label="Kind of chart" icon={<ChartColumn />} className="max-h-[70vh] w-80 overflow-y-auto"><KindChoice node={node} className="grid-cols-3" /></Pop>
      <Pop label="Colours of the chart" icon={<Palette />} className="max-h-[70vh] w-72 overflow-y-auto"><ChartColours node={node} /></Pop>
    </>
  );
}
function TableTools({ node }: { node: BlockNode }) {
  const { rows, columns } = tableOf(node);
  return (
    <>
      <Pop label="Style of table" icon={<Table2 />} className="max-h-[70vh] w-96 overflow-y-auto"><StyleChoice node={node} /></Pop>
      <Pop label="Colours of the table" icon={<Palette />} className="w-72"><TableColours node={node} /></Pop>
      <Tool label={rows.length < TABLE_ROWS_MAX ? 'Add row' : `At most ${TABLE_ROWS_MAX} rows`} disabled={rows.length >= TABLE_ROWS_MAX} onClick={() => addTableRow(node)}><BetweenHorizontalEnd /></Tool>
      <Tool label={columns.length < TABLE_COLUMNS_MAX ? 'Add column' : `At most ${TABLE_COLUMNS_MAX} columns`} disabled={columns.length >= TABLE_COLUMNS_MAX} onClick={() => addTableColumn(node)}><BetweenVerticalEnd /></Tool>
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
      {isLine(nodeOf(id)) || lineStyleNow(id) ? <Pop label="Kind of line" icon={<Spline />} className="w-64"><LineFields id={id} /></Pop> : null}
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
  const corners = pictureRadius(node.frame, useEditor((s) => s.loaded!.brand));
  const filter = (key: keyof typeof PLAIN, name: string) => <Slide label={name} min={0} max={200} value={f[key]} show={`${Math.round(f[key])}%`} onChange={(v) => setField(id, 'filters', { ...f, [key]: v }, `Change ${name.toLowerCase()}`, true)} />;
  return (
    <>
      <Tool label={isWaiting(id) ? 'Choose a picture' : 'Replace picture'} onClick={() => void pickPictureFor(id)}><ImageUp /></Tool>
      {corners === null ? null : <Pop label="Corners" icon={<SquareRoundCorner />} className="w-56"><CornerField id={id} node={node} /></Pop>}
      {isWaiting(id) ? null : <>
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
      </>}
    </>
  );
}

/** How round the corners of a picture are. Only square and round frames have corners. */
export function CornerField({ id, node }: { id: string; node: ImageNode }) {
  const brand = useEditor((s) => s.loaded!.brand);
  const now = pictureRadius(node.frame, brand);
  if (now === null) return null;
  const max = Math.round(Math.min(node.frame.w, node.frame.h) / 2);
  return <Slide label="Round corners" min={0} max={max} value={Math.round(now)} show={`${Math.round(now)}`} onChange={(v) => setField(id, 'frame.radius', v, 'Change corners', true)} />;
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
  const layer = groundLayers(page).find((l) => l.type === 'solid');
  const value = layer?.type === 'solid' ? layer.color : '$bg';
  const color = value.startsWith('$') ? tokens[value.slice(1)] ?? '#FFFFFF' : value;
  // A new colour takes the place of the old one or of a gradient; dots and pictures over it stay.
  const pick = (v: string) => change(looks.ground((l) => withColor(l.some((x) => x.type === 'solid') ? l : l.filter((x) => x.type !== 'gradient'), v as Color)), 'Background colour', 'ground:colour');
  return (
    <>
      <span className="px-2 text-xs text-muted-foreground">Background</span>
      <Popover open={open} onOpenChange={(groundOpen) => useUi.setState({ groundOpen })}>
        <PopoverTrigger className={tool()} title="Background colour" aria-label="Background colour"><Dot color={layer ? color : null} /></PopoverTrigger>
        <PopoverContent className="w-60"><ColorPicker now={color} onPick={pick} /></PopoverContent>
      </Popover>
      <button type="button" title="Gradients, patterns, textures and pictures" className={cn(tool(), 'px-2 text-xs')} onClick={() => openPanel('background')}><Wallpaper /> More</button>
      <button type="button" aria-pressed={margins} className={cn(tool(margins), 'px-2 text-xs')} onClick={() => useUi.setState({ margins: !margins })}>Margins</button>
    </>
  );
}

const HIGHLIGHT = { color: '$accent', radius: 0, spread: 30 } as const;
/** A colour behind the chosen words, or all of them. */
export function Highlighting({ id }: { id: string }) {
  const marked = styleOfWords(id, 'mark') === 'primary';
  const highlight = styleOfWords(id, 'highlight');
  const paint = (h: Run['highlight']) => styleWords(id, { highlight: h, mark: undefined }, 'Highlight', { key: `highlight:${id}` });
  const now = highlight?.color ?? '$accent';
  return (
    <div className="space-y-3">
      <button type="button" className="w-full rounded-md border border-border py-1 text-xs hover:bg-muted" onClick={() => (marked || highlight ? styleWords(id, { mark: undefined, highlight: undefined }, 'Remove highlight') : styleWords(id, { mark: 'primary' }, 'Highlight'))}>{marked || highlight ? 'Remove the highlight' : 'Highlight in the accent colour'}</button>
      <ColorPicker label="Highlight" now={now.startsWith('$') ? tokensNow(id)[now.slice(1)] ?? '#000000' : now} onPick={(v) => paint({ ...HIGHLIGHT, ...highlight, color: v as `#${string}` })} />
      {highlight ? (
        <>
          <Slide label="Roundness" min={0} max={100} value={highlight.radius} show={`${highlight.radius}`} onChange={(radius) => paint({ ...highlight, radius })} />
          <Slide label="Spread" min={0} max={100} value={highlight.spread} show={`${highlight.spread}`} onChange={(spread) => paint({ ...highlight, spread })} />
        </>
      ) : null}
    </div>
  );
}

function TextTools({ id, look }: { id: string; look: LookNow }) {
  const design = useEditor((s) => s.view!.design);
  const brand = useEditor((s) => s.loaded!.brand);
  const words = useLive((s) => s.words);
  const [find, setFind] = useState('');
  const fonts = useMemo(() => fontOptions(design, brand, look.weight), [design, brand, look.weight]);
  const node = nodeOf(id) as ElementNode;
  const marked = !!styleOfWords(id, 'mark') || !!styleOfWords(id, 'highlight');
  const wordColor = words ? styleOfWords(id, 'color') : undefined;
  const real = (c: string) => (c.startsWith('$') ? tokensNow(id)[c.slice(1)] ?? look.color : c);
  const color = wordColor ? real(wordColor) : look.color;
  const size = Math.round(look.size * 10) / 10;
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
      <Tool label="Smaller" onClick={() => setSize(id, Math.ceil(size) - 1)}><Minus /></Tool>
      <SizeField key={size} size={size} onSize={(v) => setSize(id, v)} />
      <Tool label="Larger" onClick={() => setSize(id, Math.floor(size) + 1)}><Plus /></Tool>
      <Line />
      <Pop label="Colour" icon={<span className="flex flex-col items-center gap-0.5 text-sm font-semibold leading-none">A<span className="h-1 w-4 rounded-sm border border-border" style={{ backgroundColor: color }} /></span>}>
        <ColorPicker now={color} onPick={(v) => setColor(id, v)} />
      </Pop>
      {look.inDrawing ? null : (
        <span className={ROOMY}><Pop label={words ? 'Highlight the chosen words' : 'Highlight'} icon={<Highlighter />} on={marked}><Highlighting id={id} /></Pop></span>
      )}
      <Tool label="Bold" on={isBold(id, look)} onClick={() => toggleBold(id, look)}><Bold /></Tool>
      {look.inDrawing ? null : (
        <>
          <Tool label="Italic" on={isItalic(id, look)} onClick={() => toggleItalic(id, look)}><Italic /></Tool>
          <Line />
          <Pop label="Alignment and spacing" icon={look.align === 'center' ? <AlignCenter /> : look.align === 'right' ? <AlignRight /> : <AlignLeft />}>
            <div className="flex items-center gap-0.5">
              {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([a, Icon]) => (
                <Tool key={a} label={`Align ${a}`} on={look.align === a} onClick={() => setLook(id, { 'text-align': a }, 'Align text')}><Icon /></Tool>
              ))}
              <Line />
              <Tool label="Strike through" on={hasLine(id, 'strike')} onClick={() => toggleLine(id, 'strike')}><Strikethrough /></Tool>
              <Tool label="Capitals" on={look.caps} onClick={() => setCaps(id, !look.caps)}><CaseUpper /></Tool>
            </div>
            <Slide label="Between letters" min={-0.1} max={0.5} step={0.005} value={look.letter} show={`${Math.round(look.letter * 1000)}`} onChange={(v) => setLook(id, { 'letter-spacing': `${v}em` }, 'Change letter spacing', 'letter')} />
            <Slide label="Between lines" min={0.7} max={2.5} step={0.01} value={look.line} show={look.line.toFixed(2)} onChange={(v) => setLook(id, { 'line-height': String(v) }, 'Change line spacing', 'line')} />
          </Pop>
          <span className={ROOMY}><Tool label="List with dots" on={node.list === 'bullet'} onClick={() => list('bullet')}><List /></Tool></span>
        </>
      )}
    </>
  );
}

export function SizeField({ size, onSize }: { size: number; onSize: (v: number) => void }) {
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
