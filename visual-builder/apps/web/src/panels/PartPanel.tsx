import { ArrowDown, ArrowUp, FlipHorizontal2, Group, LockOpen, Ungroup } from 'lucide-react';
import { isElement } from '@vb/ops';
import type { BlockNode, IconNode, Node } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { moveInRow, neighbourOps } from '../editor/order.ts';
import { group, isGroup, setPinned, ungroup } from '../editor/actions.ts';
import { canMirror, fillTarget, fillingOf, mirror, setFilling } from '../editor/decorate.ts';
import { lookOf, setField, setOpacity } from '../editor/look.ts';
import { kindOf } from '../editor/part.ts';
import { isPinned, learnIcons, nodeOf, notify, tokensNow, useEditor, useLive } from '../editor/store.ts';
import { styleKind } from '../editor/style.ts';
import { drawnColors, setDrawnColor, setIconColor, setStroke, strokeOf } from '../editor/surface.ts';
import { ColorPicker } from '../editor/ui/color-picker.tsx';
import { Slide } from '../editor/ui/fields.tsx';
import { FillingChoice } from '../editor/ui/filling.tsx';
import { LineFields } from '../editor/ui/line-fields.tsx';
import { BlockPanel } from './BlockPanel.tsx';
import { BoxPanel } from './BoxPanel.tsx';
import { ChartPanel } from './ChartPanel.tsx';
import { Fold, PanelTitle } from './controls.tsx';
import { IconPicker } from './IconPicker.tsx';
import { ImagePanel } from './ImagePanel.tsx';
import { TablePanel } from './TablePanel.tsx';
import { StylePanel } from './StylePanel.tsx';

/** Everything that can be set about the selected part, by its kind. */
export function PartPanel() {
  const chosen = useEditor((s) => s.chosen);
  const item = useEditor((s) => s.item);
  useEditor((s) => s.view?.design);
  useLive((s) => s.drawn);
  const id = chosen.length === 1 ? chosen[0]! : null;
  const node = nodeOf(id);
  if (chosen.some(isPinned)) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Locked: nothing changes it until it is unlocked.</p>
        <Button size="sm" variant="outline" onClick={() => setPinned(chosen, false)}><LockOpen /> Unlock</Button>
      </div>
    );
  }
  if (!id || !node) {
    const together = isGroup(chosen);
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{chosen.length} parts are selected. They move, scale and line up together: see Position.</p>
        <Button size="sm" variant="outline" onClick={() => (together ? ungroup(chosen) : group(chosen))}>{together ? <><Ungroup /> Ungroup</> : <><Group /> Group</>}</Button>
      </div>
    );
  }
  const kind = kindOf(node);
  const style = styleKind(id);
  const text = isElement(node) && !!node.runs;
  const look = lookOf(id);
  const see = look ? Math.round((1 - look.opacity) * 100) : 0;
  return (
    <div className="space-y-6">
      {text ? <StylePanel key={id} nodeId={id} /> : null}
      {kind === 'image' ? <ImagePanel nodeId={id} /> : null}
      {kind === 'icon' ? <IconSettings id={id} node={node as IconNode} /> : null}
      {kind !== 'block' ? null : (node as BlockNode).block === 'chart' ? <ChartPanel key={id} node={node as BlockNode} item={item} /> : (node as BlockNode).block === 'table' ? <TablePanel key={id} node={node as BlockNode} item={item} /> : <BlockPanel nodeId={id} {...(item ? { itemId: item } : {})} />}
      {isElement(node) && !look?.inDrawing && node.tag !== 'svg' ? <BoxPanel nodeId={id} isRoot={false} /> : null}
      {isElement(node) && !text && style !== 'shape' ? <DrawingSettings id={id} /> : null}
      {!text && fillTarget(id) ? <Fold label="Gradient or pattern" open={!!fillingOf(id)}><FillingChoice value={fillingOf(id)} onValue={(f, slider) => setFilling(id, f, slider)} /></Fold> : null}
      {canMirror(id) ? <Button size="sm" variant="outline" onClick={() => mirror(id)}><FlipHorizontal2 /> Mirror</Button> : null}
      {kind === 'element' ? <Slide label="Transparency" min={0} max={100} value={see} show={`${see}%`} onChange={(v) => setOpacity(id, v)} /> : null}
      <InRow node={node} />
    </div>
  );
}

function IconSettings({ id, node }: { id: string; node: IconNode }) {
  const color = node.color.startsWith('$') ? tokensNow()[node.color.slice(1)] ?? '#000000' : node.color;
  const replace = async (name: string) => { try { await learnIcons([name]); setField(id, 'icon', name, 'Icon'); } catch { notify('The icon could not be loaded.'); } };
  return (
    <section aria-label="Icon" className="space-y-4">
      <PanelTitle>Icon</PanelTitle>
      <IconPicker label="Icon" value={node.icon} onPick={(name) => void replace(name)} />
      <Slide label="Size" min={16} max={600} value={node.size} show={`${Math.round(node.size)}px`} onChange={(v) => setField(id, 'size', v, 'Icon size', true)} />
      <div className="space-y-1.5"><Label className="text-xs">Colour</Label><ColorPicker key={color} now={color} onPick={(v) => setIconColor(id, v)} /></div>
    </section>
  );
}

/** Every colour of a drawing, and how thick its lines are. */
function DrawingSettings({ id }: { id: string }) {
  const colors = drawnColors(id);
  const stroke = strokeOf(id);
  if (!colors.length && !stroke) return null;
  return (
    <section aria-label="Drawing" className="space-y-3">
      <PanelTitle>Drawing</PanelTitle>
      {colors.map((c, i) => (
        <details key={i} className="rounded-lg border" open={colors.length === 1}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs"><span className="size-5 rounded-full border" style={{ backgroundColor: c.color }} />{colors.length === 1 ? 'Colour' : `Colour ${i + 1}`}</summary>
          <div className="px-3 pb-3"><ColorPicker key={c.color} now={c.color} onPick={(v) => setDrawnColor(id, c.places, v)} /></div>
        </details>
      ))}
      <LineFields id={id} />
      {stroke ? <Slide label="Line thickness" min={1} max={40} value={stroke.width} show={String(stroke.width)} onChange={(v) => setStroke(id, stroke.places, v)} /> : null}
    </section>
  );
}

/** A part that stands in a row or stack changes places with the one before or after it. */
function InRow({ node }: { node: Node }) {
  const [earlier, later] = [neighbourOps(node.id, 'prev'), neighbourOps(node.id, 'next')];
  if (!earlier && !later) return null;
  return (
    <section aria-label="Order" className="space-y-2">
      <PanelTitle>Order in its row or stack</PanelTitle>
      <div className="flex gap-1.5">
        <Button size="sm" variant="outline" disabled={!earlier} onClick={() => moveInRow(node.id, 'prev')}><ArrowUp /> Earlier</Button>
        <Button size="sm" variant="outline" disabled={!later} onClick={() => moveInRow(node.id, 'next')}><ArrowDown /> Later</Button>
      </div>
    </section>
  );
}
