import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { findNode, isElement } from '@vb/ops';
import type { ElementNode, Hex } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCanvasStore } from '../canvas/canvasStore.ts';
import { useProject } from '../state/projectStore.ts';
import { nextSize, styleSizePx } from './typeSteps.ts';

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
  const node = design ? findNode(design, nodeId)?.node : undefined;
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
