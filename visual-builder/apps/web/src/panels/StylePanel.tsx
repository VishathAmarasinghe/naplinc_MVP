import { useEffect, useState } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Minus, Plus } from 'lucide-react';
import { findNode, isElement } from '@vb/ops';
import type { ElementNode, Hex, Operation } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCanvasStore } from '../canvas/canvasStore.ts';
import { usePreviewStore } from '../canvas/usePreview.ts';
import { useProject } from '../state/projectStore.ts';
import { SliderRow } from './controls.tsx';
import { nextSize, styleSizePx } from './typeSteps.ts';

const ALIGNS = [
  { value: 'left', label: 'Align left', Icon: AlignLeft },
  { value: 'center', label: 'Align centre', Icon: AlignCenter },
  { value: 'right', label: 'Align right', Icon: AlignRight },
  { value: 'justify', label: 'Justify', Icon: AlignJustify },
] as const;
const WEIGHTS = [
  { value: '400', label: 'Regular' },
  { value: '500', label: 'Medium' },
  { value: '600', label: 'Semibold' },
  { value: '700', label: 'Bold' },
  { value: '800', label: 'Black' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;
/** Base tokens only (variants follow their base). */
const baseTokens = (tokens: Record<string, Hex>) => Object.entries(tokens).filter(([k]) => !/-(dark|light)$/.test(k));

export function setStyle(nodeId: string, prop: string, value: string, label: string) {
  void useProject.getState().applyOps([{ op: 'set', id: nodeId, path: `style.${prop}`, value }], label);
}

/** Size steps, colour and font for the selected element (a group passes its style on to its children). */
export function StylePanel({ nodeId }: { nodeId: string }) {
  const design = useProject((s) => s.design);
  const brand = useProject((s) => s.brand);
  const bridge = useCanvasStore((s) => s.bridge);
  const preview = usePreviewStore((s) => s.previewDesign);
  const node = design ? findNode(preview ?? design, nodeId)?.node : undefined;
  const color = (node && isElement(node) ? node.style?.color : undefined) ?? '';
  const [hex, setHex] = useState(HEX.test(color) ? color : '');
  useEffect(() => setHex(HEX.test(color) ? color : ''), [color, nodeId]);
  if (!design || !brand || !node || !isElement(node)) return null;
  const el: ElementNode = node;

  const computedPx = () => {
    const e = bridge?.element(nodeId);
    const v = e ? Number.parseFloat(bridge!.doc.defaultView!.getComputedStyle(e).fontSize) : NaN;
    return Number.isFinite(v) ? v : brand.typeScale.body;
  };
  const step = (dir: 'up' | 'down') => {
    const px = nextSize(styleSizePx(el.style?.['font-size'], computedPx()), brand.typeScale, dir, el.role, brand.minBody);
    if (px !== null) setStyle(nodeId, 'font-size', `${px}px`, 'Text size');
  };
  const computed = (prop: 'textAlign' | 'fontWeight' | 'lineHeight' | 'fontSize' | 'letterSpacing') => {
    const e = bridge?.element(nodeId);
    return e ? bridge!.doc.defaultView!.getComputedStyle(e)[prop] : '';
  };
  const align = el.style?.['text-align'] ?? computed('textAlign');
  const weight = el.style?.['font-weight'] ?? (computed('fontWeight') || '400');
  const lineHeight = (() => {
    const own = Number.parseFloat(el.style?.['line-height'] ?? '');
    if (Number.isFinite(own) && !/px|em|%/.test(el.style?.['line-height'] ?? '')) return own;
    const lh = Number.parseFloat(computed('lineHeight'));
    const fs = Number.parseFloat(computed('fontSize'));
    return Number.isFinite(lh) && fs > 0 ? Math.round((lh / fs) * 20) / 20 : 1.2;
  })();
  const letterSpacing = (() => {
    const v = el.style?.['letter-spacing'] ?? '';
    const n = Number.parseFloat(v);
    return Number.isFinite(n) && v.endsWith('em') ? n : 0;
  })();
  const op = (prop: string, value: string): Operation => ({ op: 'set', id: nodeId, path: `style.${prop}`, value });
  const live = (prop: string, value: string) => usePreviewStore.getState().preview([op(prop, value)]);
  const commit = (label: string) => () => void usePreviewStore.getState().commit(label);
  const families = [...new Set([brand.fonts.heading.family, brand.fonts.body.family, brand.fonts.mono.family])];
  const fontValue = el.style?.['font-family']?.replace(/^['"]|['"]$/g, '') ?? null;

  return (
    <section aria-label="Style" className="space-y-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Text style</h3>
      <div className="flex items-center gap-2">
        <Label className="w-14">Size</Label>
        <Button size="icon-sm" variant="outline" aria-label="Smaller text" onClick={() => step('down')}><Minus /></Button>
        <span data-testid="font-size" className="w-14 text-center text-sm tabular-nums">{el.style?.['font-size'] ?? 'auto'}</span>
        <Button size="icon-sm" variant="outline" aria-label="Larger text" onClick={() => step('up')}><Plus /></Button>
      </div>
      <div className="space-y-1.5">
        <Label>Colour</Label>
        <div className="flex flex-wrap gap-1.5">
          {baseTokens(design.tokens).map(([name, value]) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={`Colour ${name}`}
              aria-pressed={color === `$${name}`}
              className="size-6 rounded-full border shadow-xs aria-pressed:ring-2 aria-pressed:ring-sky-600 aria-pressed:ring-offset-1"
              style={{ background: value }}
              onClick={() => setStyle(nodeId, 'color', `$${name}`, 'Text colour')}
            />
          ))}
        </div>
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (HEX.test(hex)) setStyle(nodeId, 'color', hex.toUpperCase(), 'Text colour');
          }}
        >
          <Input aria-label="Hex colour" placeholder="#RRGGBB" value={hex} onChange={(e) => setHex(e.target.value.trim())} aria-invalid={hex !== '' && !HEX.test(hex)} className="h-7" />
          <Button type="submit" size="sm" variant="outline" disabled={!HEX.test(hex)}>Set</Button>
        </form>
      </div>
      <div className="space-y-1.5">
        <Label>Alignment</Label>
        <div role="group" aria-label="Text alignment" className="flex gap-1">
          {ALIGNS.map(({ value, label, Icon }) => (
            <Button
              key={value} size="icon-sm" variant={align === value || (value === 'left' && align === 'start') ? 'secondary' : 'outline'}
              aria-label={label} aria-pressed={align === value} onClick={() => setStyle(nodeId, 'text-align', value, 'Text alignment')}
            >
              <Icon />
            </Button>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Weight</Label>
        <Select items={WEIGHTS} value={WEIGHTS.some((w) => w.value === weight) ? weight : null} onValueChange={(w) => w && setStyle(nodeId, 'font-weight', w as string, 'Text weight')}>
          <SelectTrigger aria-label="Weight" className="h-7 w-full"><SelectValue placeholder="Inherited" /></SelectTrigger>
          <SelectContent>
            {WEIGHTS.map((w) => <SelectItem key={w.value} value={w.value}>{w.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <SliderRow
        label="Line spacing" value={lineHeight} min={0.9} max={2} step={0.05} format={(v) => v.toFixed(2)}
        onPreview={(v) => live('line-height', String(Math.round(v * 100) / 100))} onCommit={commit('Line spacing')}
      />
      <SliderRow
        label="Letter spacing" value={letterSpacing} min={-0.05} max={0.3} step={0.01} format={(v) => `${v.toFixed(2)}em`}
        onPreview={(v) => live('letter-spacing', `${Math.round(v * 100) / 100}em`)} onCommit={commit('Letter spacing')}
      />
      <div className="space-y-1.5">
        <Label>Font</Label>
        <Select items={families.map((f) => ({ value: f, label: f }))} value={fontValue} onValueChange={(f) => f && setStyle(nodeId, 'font-family', `'${f as string}'`, 'Font')}>
          <SelectTrigger aria-label="Font" className="h-7 w-full"><SelectValue placeholder="Inherited" /></SelectTrigger>
          <SelectContent>
            {families.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}
