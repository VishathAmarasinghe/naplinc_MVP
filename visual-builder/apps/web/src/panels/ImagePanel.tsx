import { FlipHorizontal2, Move, RotateCcw } from 'lucide-react';
import { findNode } from '@vb/ops';
import { blurWarning, computeCrop } from '@vb/renderer';
import { EMPTY_PICTURE, pictureArea, type ImageNode, type Operation } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { replacePicture } from '../editor/add.ts';
import { startCropping, stopCropping } from '../editor/crop.ts';
import { commit as finish, live as show } from '../editor/live.ts';
import { colorName } from '../editor/names.ts';
import { useEditor } from '../editor/store.ts';
import { FrameChoice } from '../editor/ui/frame-choice.tsx';
import { CornerField } from '../editor/ui/part-bar.tsx';
import { useProject } from '../state/projectStore.ts';
import { PanelTitle, SliderRow } from './controls.tsx';
import { cropBox, frameForRatio, type Ratio } from './imageMath.ts';
import { UploadButton } from './UploadButton.tsx';

const RATIOS: Ratio[] = ['4:5', '1:1', '16:9'];
const NO_TINT = 'none';

/** Crop, frame, filters and tint for the selected image. Sliders preview while held and commit on release. */
export function ImagePanel({ nodeId }: { nodeId: string }) {
  const design = useProject((s) => s.design);
  const assets = useProject((s) => s.assets);
  const meta = useProject((s) => s.meta);
  const cropping = useEditor((s) => s.cropping === nodeId);
  const node = design ? (findNode(design, nodeId)?.node as ImageNode | undefined) : undefined;
  if (!design || !meta || !node || node.type !== 'image') return null;

  const asset = assets[node.asset];
  const natural = asset ? { w: asset.width, h: asset.height } : { w: node.frame.w, h: node.frame.h };
  const area = pictureArea(node.frame);
  const waiting = node.asset === EMPTY_PICTURE;
  const crop = computeCrop(natural, area, node.focus, node.zoom, node.flip);
  const warning = asset ? blurWarning(crop, area.w) : null;
  const box = cropBox(crop, area);
  const filters = node.filters ?? { brightness: 100, contrast: 100, saturation: 100 };
  const set = (path: string, value: unknown): Operation => ({ op: 'set', id: nodeId, path, value });
  const live = (op: Operation) => show([op]);
  const commit = (label: string) => () => finish(label);
  const now = (ops: Operation[], label: string) => void useProject.getState().applyOps(ops, label);
  const tokens = Object.keys(design.tokens).filter((k) => !/-(dark|light)$/.test(k));
  const flipped = node.flip ? { transform: 'scaleX(-1)' } : undefined;

  return (
    <section aria-label="Image" className="space-y-4">
      <PanelTitle>Image</PanelTitle>

      {asset ? (
        <div className="relative overflow-hidden rounded border bg-muted" style={{ aspectRatio: `${asset.width} / ${asset.height}` }}>
          <img alt="Original" src={`/files/projects/${encodeURIComponent(meta.id)}/assets/${encodeURIComponent(asset.preview)}`} className="h-full w-full" style={flipped} />
          <div
            data-testid="crop-box"
            className="pointer-events-none absolute outline-2 outline-sky-500 outline shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
            style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`, ...(node.flip ? { left: `${(1 - box.x - box.w) * 100}%` } : {}) }}
          />
        </div>
      ) : (
        <p className={waiting ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>{waiting ? 'This frame waits for its picture. Choose one here, click one under Photos, or drop a file on it.' : 'The image file is missing.'}</p>
      )}
      {warning && <p role="status" className="text-xs font-medium text-amber-600">{warning}</p>}

      <div className="flex flex-wrap gap-1.5">
        <UploadButton label={waiting ? 'Choose image' : 'Replace image'} onUploaded={(a) => replacePicture(nodeId, a)} />
        <Button
          size="sm" variant={cropping ? 'secondary' : 'outline'} aria-pressed={cropping} disabled={waiting}
          onClick={() => (cropping ? stopCropping() : startCropping(nodeId))}
        >
          <Move /> Reposition
        </Button>
      </div>

      <SliderRow label="Zoom" value={node.zoom} min={1} max={4} step={0.05} format={(v) => `${v.toFixed(2)}×`} onPreview={(v) => live(set('zoom', v))} onCommit={commit('Zoom')} />

      <div className="space-y-1.5">
        <Label className="text-xs">Frame</Label>
        <div className="flex gap-1.5">
          {RATIOS.map((r) => (
            <Button key={r} size="xs" variant="outline" onClick={() => now([set('frame', { ...node.frame, ...frameForRatio(node.frame.w, r) })], 'Frame ratio')}>{r}</Button>
          ))}
        </div>
        <FrameChoice id={nodeId} node={node} />
        <CornerField id={nodeId} node={node} />
        <label className="flex items-center gap-2 text-xs">
          <Switch aria-label="Flip" checked={!!node.flip} onCheckedChange={(v) => now([set('flip', v)], 'Flip')} />
          <FlipHorizontal2 className="size-3.5" /> Flip
        </label>
      </div>

      {(['brightness', 'contrast', 'saturation'] as const).map((k) => (
        <SliderRow
          key={k} label={k[0]!.toUpperCase() + k.slice(1)} value={filters[k]} min={0} max={200} step={1}
          onPreview={(v) => live(set('filters', { ...filters, [k]: v }))} onCommit={commit('Image filters')}
        />
      ))}

      <div className="space-y-1.5">
        <Label className="text-xs">Tint</Label>
        <Select
          items={[{ value: NO_TINT, label: 'No tint' }, ...tokens.map((t) => ({ value: t, label: colorName(t) }))]}
          value={node.tint ? node.tint.color.replace(/^\$/, '') : NO_TINT}
          onValueChange={(t) => now([set('tint', t === NO_TINT || !t ? undefined : { color: `$${t as string}`, opacity: node.tint?.opacity ?? 0.3 })], 'Tint')}
        >
          <SelectTrigger aria-label="Tint" className="h-7 w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_TINT}>No tint</SelectItem>
            {tokens.map((t) => <SelectItem key={t} value={t}><span className="size-3.5 rounded border border-border" style={{ backgroundColor: design.tokens[t] }} />{colorName(t)}</SelectItem>)}
          </SelectContent>
        </Select>
        <SliderRow
          label="Tint strength" value={node.tint?.opacity ?? 0} min={0} max={0.8} step={0.05} disabled={!node.tint} format={(v) => `${Math.round(v * 100)}%`}
          onPreview={(v) => node.tint && live(set('tint', { ...node.tint, opacity: v }))} onCommit={commit('Tint')}
        />
      </div>

      <Button
        size="sm" variant="ghost"
        onClick={() => now([set('zoom', 1), set('focus', { x: 0.5, y: 0.5 }), set('filters', { brightness: 100, contrast: 100, saturation: 100 }), set('tint', undefined), set('flip', false)], 'Reset image')}
      >
        <RotateCcw /> Reset
      </Button>
    </section>
  );
}
