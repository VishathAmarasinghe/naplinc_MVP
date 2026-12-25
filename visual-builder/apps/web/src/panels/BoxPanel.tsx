import {
  AlignEndHorizontal, AlignEndVertical, AlignHorizontalJustifyCenter, AlignStartHorizontal, AlignStartVertical,
  AlignVerticalJustifyCenter, Columns3, Rows3,
} from 'lucide-react';
import { findNode, isElement } from '@vb/ops';
import type { ElementNode, Operation } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { commit, live } from '../editor/live.ts';
import { elementFor } from '../editor/slides.ts';
import { useLive } from '../editor/store.ts';
import { boxLook } from '../editor/surface.ts';
import { ColorPicker } from '../editor/ui/color-picker.tsx';
import { useProject } from '../state/projectStore.ts';
import { alignOps, borderOps, directionOps, px, readLayout, type Align, type Style } from './boxStyle.ts';
import { PanelTitle, SliderRow } from './controls.tsx';

const H: { value: Align; label: string; Icon: typeof AlignStartVertical }[] = [
  { value: 'start', label: 'Parts left', Icon: AlignStartVertical },
  { value: 'center', label: 'Parts centre', Icon: AlignHorizontalJustifyCenter },
  { value: 'end', label: 'Parts right', Icon: AlignEndVertical },
];
const V: typeof H = [
  { value: 'start', label: 'Parts top', Icon: AlignStartHorizontal },
  { value: 'center', label: 'Parts middle', Icon: AlignVerticalJustifyCenter },
  { value: 'end', label: 'Parts bottom', Icon: AlignEndHorizontal },
];

/**
 * Layout and surface of the selected part: how its children are arranged and aligned, the gap between them,
 * padding, rounded corners, background and border. The page itself gets layout and padding only (its background has its own panel).
 */
export function BoxPanel({ nodeId, isRoot }: { nodeId: string; isRoot: boolean }) {
  const design = useProject((s) => s.design);
  useLive((s) => s.drawn);
  const node = design ? findNode(design, nodeId)?.node : undefined;
  if (!design || !node || !isElement(node)) return null;
  const el: ElementNode = node;
  const style = (el.style ?? {}) as Style;
  const cs = (() => {
    const e = elementFor(nodeId);
    return e ? e.ownerDocument.defaultView!.getComputedStyle(e) : null;
  })();
  const display = cs?.display ?? 'block';
  const layout = readLayout(style, display);
  const hasChildren = (el.children?.length ?? 0) > 0;

  const set = (prop: string, value: string | undefined): Operation => ({ op: 'set', id: nodeId, path: `style.${prop}`, value });
  const now = (ops: Operation[], label: string) => void useProject.getState().applyOps(ops, label);
  const done = (label: string) => () => commit(label);

  const gap = px(style.gap, px(cs?.rowGap));
  const padding = px(style.padding, px(cs?.paddingTop));
  const radius = px(style['border-radius'], px(cs?.borderTopLeftRadius));
  const border = px(style['border-width'], 0);
  // A shorthand or gradient that is there would win over the colour.
  const plain = ['background', 'background-image'].filter((k) => style[k] !== undefined).map((k) => set(k, undefined));

  const alignRow = (axis: 'h' | 'v', items: typeof H) => (
    <div role="group" aria-label={axis === 'h' ? 'Align parts horizontally' : 'Align parts vertically'} className="flex gap-1">
      {items.map(({ value, label, Icon }) => {
        const on = layout.flex && layout[axis] === value;
        return (
          <Button key={value} size="icon-sm" variant={on ? 'secondary' : 'outline'} aria-label={label} aria-pressed={on} onClick={() => now(alignOps(nodeId, style, display, axis, value), 'Align parts')}>
            <Icon />
          </Button>
        );
      })}
    </div>
  );

  const look = boxLook(nodeId);
  return (
    <section aria-label="Box" className="space-y-3">
      <PanelTitle>{isRoot ? 'Page layout' : 'Box'}</PanelTitle>
      {hasChildren && (
        <>
          <div className="space-y-1.5">
            <Label>Arrange</Label>
            <div role="group" aria-label="Arrange parts" className="flex gap-1">
              <Button size="sm" variant={layout.flex && layout.dir === 'column' ? 'secondary' : 'outline'} aria-pressed={layout.flex && layout.dir === 'column'} onClick={() => now(directionOps(nodeId, style, display, 'column'), 'Arrange parts')}>
                <Rows3 /> Stack
              </Button>
              <Button size="sm" variant={layout.flex && layout.dir === 'row' ? 'secondary' : 'outline'} aria-pressed={layout.flex && layout.dir === 'row'} onClick={() => now(directionOps(nodeId, style, display, 'row'), 'Arrange parts')}>
                <Columns3 /> Row
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Align parts</Label>
            {alignRow('h', H)}
            {alignRow('v', V)}
          </div>
          <SliderRow label="Gap" value={gap} min={0} max={120} step={4} format={(v) => `${v}px`} onPreview={(v) => live([set('gap', `${v}px`)])} onCommit={done('Gap')} />
        </>
      )}
      <SliderRow label="Padding" value={padding} min={0} max={160} step={4} format={(v) => `${v}px`} onPreview={(v) => live([set('padding', `${v}px`)])} onCommit={done('Padding')} />
      {!isRoot && (
        <>
          <SliderRow label="Corner radius" value={radius} min={0} max={120} step={2} format={(v) => `${v}px`} onPreview={(v) => live([set('border-radius', `${v}px`)])} onCommit={done('Corner radius')} />
          <div className="space-y-1.5">
            <Label className="text-xs">Background</Label>
            <ColorPicker key={look?.fill} label="Background" now={look?.fill ?? '#FFFFFF'} onPick={(v) => now([...plain, set('background-color', v)], 'Box background')} {...(look?.fill || look?.gradient ? { onNone: () => now([...plain, set('background-color', undefined)], 'Box background') } : {})} />
          </div>
          <SliderRow label="Border" value={border} min={0} max={12} step={1} format={(v) => `${v}px`} onPreview={(v) => live(borderOps(nodeId, style, v))} onCommit={done('Border')} />
          {border > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs">Border colour</Label>
              <ColorPicker key={look?.borderColor} label="Border colour" now={look?.borderColor ?? '#000000'} onPick={(v) => now([set('border-color', v)], 'Border colour')} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
