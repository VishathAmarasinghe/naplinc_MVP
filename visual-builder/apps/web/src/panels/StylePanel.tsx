import { useMemo } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, CaseUpper, Italic, List, ListOrdered, Minus, Plus, Strikethrough, Underline } from 'lucide-react';
import { FONT_CATALOG, type ElementNode } from '@vb/schema';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fontOptions, hasLine, isBold, isItalic, lookOf, setCaps, setColor, setLook, setSize, setWhole, toggleBold, toggleItalic, toggleLine } from '../editor/look.ts';
import { nodeOf, tokensNow, useEditor, useLive } from '../editor/store.ts';
import { setList, styleOfWords } from '../editor/typing.ts';
import { ColorPicker } from '../editor/ui/color-picker.tsx';
import { Slide, Tool } from '../editor/ui/fields.tsx';
import { Highlighting, SizeField } from '../editor/ui/part-bar.tsx';
import { PanelTitle, Fold } from './controls.tsx';

const ALIGNS = [
  { value: 'left', label: 'Align left', Icon: AlignLeft },
  { value: 'center', label: 'Align centre', Icon: AlignCenter },
  { value: 'right', label: 'Align right', Icon: AlignRight },
  { value: 'justify', label: 'Justify', Icon: AlignJustify },
] as const;
const WEIGHTS: Record<number, string> = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Black', 900: 'Heavy' };

/** Everything about how a text looks. With words chosen on the page, colour, bold, italic, lines and highlight are theirs only. */
export function StylePanel({ nodeId: id }: { nodeId: string }) {
  const design = useEditor((s) => s.view!.design);
  const brand = useEditor((s) => s.loaded!.brand);
  const words = useLive((s) => s.words);
  useLive((s) => s.drawn); // the values are read from the drawn page
  const look = lookOf(id);
  const weight = look?.weight ?? 400;
  const fonts = useMemo(() => fontOptions(design, brand, weight), [design, brand, weight]);
  const node = nodeOf(id) as ElementNode | null;
  if (!node || !look) return null;

  const own = words ? styleOfWords(id, 'color') : undefined;
  const color = own ? (own.startsWith('$') ? tokensNow(id)[own.slice(1)] ?? look.color : own) : look.color;
  const size = Math.round(look.size * 10) / 10;
  const known = FONT_CATALOG.find((f) => f.family === look.family)?.weights ?? [400, 700];
  const weights = [...new Set([...known, weight])].sort((a, b) => a - b).map((w) => ({ value: String(w), label: WEIGHTS[w] ?? String(w) }));
  const list = (kind: 'bullet' | 'number') => setList(id, node.list === kind ? undefined : kind);

  return (
    <section aria-label="Style" className="space-y-4">
      <PanelTitle>Text</PanelTitle>
      <div className="space-y-1.5">
        <Label className="text-xs">Font</Label>
        <Select items={fonts.map((f) => ({ value: f.family, label: f.family }))} value={look.family} onValueChange={(v) => { const f = fonts.find((x) => x.family === v); if (f) setLook(id, f.values, 'Change font'); }}>
          <SelectTrigger aria-label="Font" className="h-8 w-full"><SelectValue placeholder={look.family} /></SelectTrigger>
          <SelectContent className="max-h-72">{fonts.map((f) => <SelectItem key={f.family} value={f.family}>{f.family}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Size</Label>
          <div className="flex items-center gap-1">
            <Tool label="Smaller text" onClick={() => setSize(id, Math.ceil(size) - 1)}><Minus /></Tool>
            <SizeField key={size} size={size} onSize={(v) => setSize(id, v)} />
            <Tool label="Larger text" onClick={() => setSize(id, Math.floor(size) + 1)}><Plus /></Tool>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Weight</Label>
          <Select items={weights} value={String(weight)} onValueChange={(w) => { if (w) setWhole(id, 'font-weight', w, 'bold', 'Text weight'); }}>
            <SelectTrigger aria-label="Weight" className="h-8 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{weights.map((w) => <SelectItem key={w.value} value={w.value}>{w.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div role="group" aria-label="Marks" className="-mx-1.5 flex flex-wrap">
        <Tool label="Bold" on={isBold(id, look)} onClick={() => toggleBold(id, look)}><Bold /></Tool>
        {look.inDrawing ? null : (
          <>
            <Tool label="Italic" on={isItalic(id, look)} onClick={() => toggleItalic(id, look)}><Italic /></Tool>
            <Tool label="Underline" on={hasLine(id, 'underline')} onClick={() => toggleLine(id, 'underline')}><Underline /></Tool>
            <Tool label="Strike through" on={hasLine(id, 'strike')} onClick={() => toggleLine(id, 'strike')}><Strikethrough /></Tool>
            <Tool label="Capitals" on={look.caps} onClick={() => setCaps(id, !look.caps)}><CaseUpper /></Tool>
            <Tool label="List with dots" on={node.list === 'bullet'} onClick={() => list('bullet')}><List /></Tool>
            <Tool label="List with numbers" on={node.list === 'number'} onClick={() => list('number')}><ListOrdered /></Tool>
          </>
        )}
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">{words ? 'Colour of the chosen words' : 'Colour'}</Label>
        <ColorPicker key={color} now={color} onPick={(v) => setColor(id, v)} />
      </div>
      {look.inDrawing ? null : (
        <>
          <div className="space-y-1.5">
            <Label className="text-xs">Alignment</Label>
            <div role="group" aria-label="Text alignment" className="-mx-1.5 flex">
              {ALIGNS.map(({ value, label, Icon }) => <Tool key={value} label={label} on={look.align === value} onClick={() => setLook(id, { 'text-align': value }, 'Text alignment')}><Icon /></Tool>)}
            </div>
          </div>
          <Slide label="Line spacing" min={0.7} max={2.5} step={0.01} value={look.line} show={look.line.toFixed(2)} onChange={(v) => setLook(id, { 'line-height': String(v) }, 'Line spacing', 'line')} />
          <Slide label="Letter spacing" min={-0.1} max={0.5} step={0.005} value={look.letter} show={`${Math.round(look.letter * 1000)}`} onChange={(v) => setLook(id, { 'letter-spacing': `${v}em` }, 'Letter spacing', 'letter')} />
          <Fold label={words ? 'Highlight the chosen words' : 'Highlight'}><Highlighting id={id} /></Fold>
        </>
      )}
    </section>
  );
}
