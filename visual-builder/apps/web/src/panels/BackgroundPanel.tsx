import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, LoaderCircle, Trash2 } from 'lucide-react';
import { readyPattern, readyTexture, withColor, withTexture } from '@vb/ops';
import { GRADIENTS, PATTERNS, TEXTURES, type BackgroundLayer, type Color, type Gradient } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { chooseFile, uploadPicture } from '../editor/add.ts';
import { pageNow, useEditor } from '../editor/store.ts';
import { addLayer, addPictureBehind, change, changeLayer, layersNow, looks, moveLayer, pointing, removeLayer } from '../editor/whole.ts';
import { ColorButton, GradientFields, LayerPicture, PatternFields, patternPicture, PictureButton, Some, Strength } from '../editor/ui/filling.tsx';
import { Slide } from '../editor/ui/fields.tsx';
import { useProject } from '../state/projectStore.ts';
import { BoxPanel } from './BoxPanel.tsx';
import { Fold, PanelTitle } from './controls.tsx';

const TONES = [{ value: 'auto', label: 'Fits the background' }, { value: 'light', label: 'Light text' }, { value: 'dark', label: 'Dark text' }];
const LAYER_NAMES: Record<BackgroundLayer['type'], string> = { solid: 'Colour', gradient: 'Gradient', dots: 'Dots', pattern: 'Pattern', texture: 'Texture', image: 'Picture', overlay: 'Colour over it' };
const nameOfLayer = (l: BackgroundLayer) => (l.type === 'pattern' ? PATTERNS.find((p) => p.slug === l.pattern)?.name : l.type === 'texture' ? TEXTURES.find((t) => t.slug === l.texture)?.name : undefined) ?? LAYER_NAMES[l.type];
/** The same gradient, whichever way it is turned and however strong. */
const sameGradient = (a: Gradient, b: Gradient) => JSON.stringify([a.shape ?? 'line', a.from, a.to, a.via ?? []]) === JSON.stringify([b.shape ?? 'line', b.from, b.to, b.via ?? []]);

/** Behind the parts of the open page: colour, gradient, pattern, texture and picture, each as a layer. What is on has its settings right below. */
export function BackgroundPanel() {
  useEditor((s) => s.view?.design);
  useEditor((s) => s.pageId);
  const assets = useEditor((s) => s.loaded?.assets);
  const ctx = useEditor((s) => s.loaded?.ctx);
  const [busy, setBusy] = useState(false);
  const page = pageNow();
  if (!page) return null;
  const layers = layersNow();
  const at = (type: BackgroundLayer['type']) => layers.findIndex((l) => l.type === type);
  const [solid, gradient, pattern, texture, image] = [layers[at('solid')], layers[at('gradient')], layers[at('pattern')], layers[at('texture')], layers[at('image')]];
  const pictures = Object.values(assets ?? {}).reverse();
  const upload = async () => {
    const file = await chooseFile();
    if (!file) return;
    setBusy(true);
    const asset = await uploadPicture(file);
    setBusy(false);
    if (asset) addPictureBehind(asset);
  };
  const choice = (key: string, label: string, make: ReturnType<typeof looks.ground>, shown: BackgroundLayer[], on: boolean) => <PictureButton key={key} label={label} on={on} onClick={() => change(make, label)} {...pointing(make)}><LayerPicture layers={shown} /></PictureButton>;
  const settings = (type: BackgroundLayer['type'], title: string) => {
    const index = at(type);
    const layer = layers[index];
    return layer ? (
      <div role="group" aria-label={title} className="space-y-3 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between text-xs font-medium"><span>{title}</span><button type="button" onClick={() => removeLayer(index)} className="font-normal text-primary hover:underline">Remove</button></div>
        <LayerFields layer={layer} set={(next, slider) => setLayer(index, next, slider)} />
      </div>
    ) : null;
  };

  return (
    <section aria-label="Background" className="space-y-6">
      <div className="space-y-2">
        <PanelTitle>Colour</PanelTitle>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2"><ColorButton label="Background colour of the page" value={solid?.type === 'solid' ? solid.color : '$bg'} onPick={(v) => change(looks.ground((l) => withColor(l, v as Color)), 'Background colour', 'ground:colour')} />Colour of the page</span>
          {layers.some((l) => l.type !== 'solid') ? <Button size="xs" variant="outline" onClick={() => change(looks.ground((l) => { const own = l.filter((x) => x.type === 'solid'); return own.length ? own : [{ type: 'solid', color: '$bg' }]; }), 'Only the colour')}>Only the colour</Button> : null}
        </div>
      </div>

      <div className="space-y-2"><PanelTitle>Patterns</PanelTitle>
        <Some list={PATTERNS} className="grid grid-cols-4 gap-1.5">{(p) => choice(p.slug, p.name, looks.pattern(readyPattern(p.slug, pattern?.type === 'pattern' ? pattern : null)), patternPicture(p.slug), pattern?.type === 'pattern' && pattern.pattern === p.slug)}</Some>
        {settings('pattern', 'Pattern settings')}{settings('dots', 'Dots settings')}
      </div>
      <div className="space-y-2"><PanelTitle>Gradients</PanelTitle>
        <Some list={GRADIENTS} className="grid grid-cols-4 gap-1.5">{(g) => choice(g.slug, g.name, looks.gradient(g.layer), [g.layer], gradient?.type === 'gradient' && sameGradient(gradient, g.layer))}</Some>
        {settings('gradient', 'Gradient settings')}
      </div>
      <div className="space-y-2"><PanelTitle>Textures</PanelTitle>
        <div className="grid grid-cols-5 gap-1.5">{TEXTURES.map((t) => {
          const layer = readyTexture(t.slug, texture?.type === 'texture' ? texture : null);
          return choice(t.slug, t.name, looks.ground((l) => withTexture(l, layer)), [{ ...readyTexture(t.slug), opacity: 0.6 }], texture?.type === 'texture' && texture.texture === t.slug);
        })}</div>
        {settings('texture', 'Texture settings')}
      </div>
      <div className="space-y-2"><PanelTitle>Picture</PanelTitle>
        {pictures.length ? (
          <Some list={pictures} className="grid grid-cols-4 gap-1.5">{(a) => (
            <PictureButton key={a.id} label={`Picture ${a.id.replace(/\D+/g, '')} behind the post`} on={image?.type === 'image' && image.asset === a.id} onClick={() => addPictureBehind(a)}><img src={ctx?.assetUrl(a.id)} alt="" loading="lazy" className="aspect-4/5 w-full object-cover" /></PictureButton>
          )}</Some>
        ) : null}
        <Button variant="secondary" size="sm" className="w-full" disabled={busy} onClick={() => void upload()}>{busy ? <LoaderCircle className="animate-spin" /> : <ImagePlus />} Upload a picture</Button>
        {settings('image', 'Place of the picture')}{settings('overlay', 'Colour over the picture')}
      </div>

      <div className="space-y-2">
        <PanelTitle>Layers</PanelTitle>
        <ul aria-label="Background layers" className="space-y-1.5">{layers.map((l, i) => <Layer key={`${i}${l.type}`} layer={l} index={i} last={layers.length - 1} />).reverse()}</ul>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {([['Colour', { type: 'overlay', color: '$accent', opacity: 0.2 }], ['Gradient', { ...GRADIENTS[0]!.layer, opacity: 0.5 }], ['Pattern', readyPattern('grid')]] as [string, BackgroundLayer][]).map(([name, layer]) => <button key={name} type="button" onClick={() => addLayer(layer)} className="rounded-md border border-border px-2 py-1 hover:border-primary">+ {name}</button>)}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Text on it</Label>
        <Select items={TONES} value={page.textTone ?? 'auto'} onValueChange={(t) => t && void useProject.getState().applyOps([{ op: 'setPage', pageId: page.id, textTone: t as 'auto' | 'light' | 'dark' }], 'Text tone')}>
          <SelectTrigger aria-label="Text tone" className="h-7 w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{TONES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <Fold label="Layout of the page"><BoxPanel nodeId={page.root.id} isRoot /></Fold>
    </section>
  );
}

const setLayer = (index: number, next: BackgroundLayer, slider?: boolean) => changeLayer(index, next, `Change ${nameOfLayer(next).toLowerCase()}`, slider ? `layer:${index}` : undefined);

function Layer({ layer, index, last }: { layer: BackgroundLayer; index: number; last: number }) {
  const [open, setOpen] = useState(false);
  const name = nameOfLayer(layer);
  const icon = 'flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-primary disabled:opacity-30 [&_svg]:size-3.5';
  return (
    <li className="rounded-lg border border-border" data-ground-layer={layer.type}>
      <div className="flex items-center gap-0.5 p-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn('min-w-0 flex-1 truncate px-1.5 text-left text-xs hover:text-primary', layer.off && 'opacity-50')}>{name}</button>
        <button type="button" aria-label={`Move ${name} up`} disabled={index === last} onClick={() => moveLayer(index, 1)} className={icon}><ArrowUp /></button>
        <button type="button" aria-label={`Move ${name} down`} disabled={index === 0} onClick={() => moveLayer(index, -1)} className={icon}><ArrowDown /></button>
        <button type="button" aria-label={`${layer.off ? 'Show' : 'Hide'} ${name}`} onClick={() => { const { off, ...rest } = layer; setLayer(index, (off ? rest : { ...layer, off: true }) as BackgroundLayer); }} className={icon}>{layer.off ? <EyeOff /> : <Eye />}</button>
        <button type="button" aria-label={`Remove ${name}`} onClick={() => removeLayer(index)} className={icon}><Trash2 /></button>
      </div>
      {open ? <div className="border-t border-border p-2.5"><LayerFields layer={layer} set={(next, slider) => setLayer(index, next, slider)} /></div> : null}
    </li>
  );
}

const share = (v: number) => `${Math.round(v * 100)}%`;
function LayerFields({ layer: l, set }: { layer: BackgroundLayer; set: (next: BackgroundLayer, slider?: boolean) => void }) {
  if (l.type === 'gradient') return <GradientFields value={l} onValue={set} />;
  if (l.type === 'pattern') return <PatternFields value={l} onValue={set} />;
  const strength = <Strength value={l.opacity ?? 1} onValue={(opacity) => set({ ...l, opacity } as BackgroundLayer, true)} />;
  if (l.type === 'image') {
    return (
      <div className="space-y-3">
        <Slide label="From the left" min={0} max={1} step={0.01} value={l.focus.x} show={share(l.focus.x)} onChange={(x) => set({ ...l, focus: { ...l.focus, x } }, true)} />
        <Slide label="From the top" min={0} max={1} step={0.01} value={l.focus.y} show={share(l.focus.y)} onChange={(y) => set({ ...l, focus: { ...l.focus, y } }, true)} />
        {strength}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs"><ColorButton label={`Colour of ${nameOfLayer(l).toLowerCase()}`} value={l.color} onPick={(color) => set({ ...l, color }, true)} />Colour</div>
      {strength}
      {l.type === 'texture' ? <Slide label="Size" min={0.25} max={5} step={0.05} value={l.scale ?? 1} show={share(l.scale ?? 1)} onChange={(scale) => set({ ...l, scale }, true)} /> : null}
      {l.type === 'dots' ? <Slide label="Distance" min={8} max={160} value={l.gap} show={String(l.gap)} onChange={(gap) => set({ ...l, gap }, true)} /> : null}
    </div>
  );
}
