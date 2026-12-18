import type { Asset, BackgroundLayer, Design, Hex, Page } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePreviewStore } from '../canvas/usePreview.ts';
import { useProject } from '../state/projectStore.ts';
import { PanelTitle, SliderRow } from './controls.tsx';
import { ColorInput } from './ThemePanel.tsx';
import { UploadButton } from './UploadButton.tsx';

export const PRESETS = {
  plain: (): BackgroundLayer[] => [{ type: 'solid', color: '$bg' }],
  gradient: (): BackgroundLayer[] => [{ type: 'gradient', angle: 155, from: '$bg', to: '$bg-dark' }],
  dots: (): BackgroundLayer[] => [
    { type: 'gradient', angle: 155, from: '$bg', to: '$bg-dark' },
    { type: 'dots', gap: 54, color: '$ink', opacity: 0.16 },
  ],
  picture: (asset: string): BackgroundLayer[] => [
    { type: 'image', asset, focus: { x: 0.5, y: 0.5 } },
    { type: 'overlay', color: '#000000', opacity: 0.55 },
  ],
};

const TONES = [
  { value: 'auto', label: 'Auto' },
  { value: 'light', label: 'Light text' },
  { value: 'dark', label: 'Dark text' },
];

/** `$token` or hex as hex, for a colour input. */
const resolve = (design: Design, c: string): string => (c.startsWith('$') ? design.tokens[c.slice(1)] ?? '#000000' : c);

/** Page background: presets, the colours of its solid or gradient layer, the darkening, and the text tone. */
export function BackgroundPanel({ pageId }: { pageId: string }) {
  const design = useProject((s) => s.design);
  const assets = useProject((s) => s.assets);
  const preview = usePreviewStore((s) => s.previewDesign);
  const shown = preview ?? design;
  const page: Page | undefined = shown?.pages.find((p) => p.id === pageId);
  if (!design || !shown || !page) return null;

  const layers = page.background;
  const apply = (next: BackgroundLayer[], label: string) => void useProject.getState().applyOps([{ op: 'setBackground', pageId, layers: next }], label);
  const live = (next: BackgroundLayer[]) => usePreviewStore.getState().preview([{ op: 'setBackground', pageId, layers: next }]);
  const commit = () => void usePreviewStore.getState().commit('Background');
  const withLayer = (i: number, patch: Partial<BackgroundLayer>) => layers.map((l, j) => (j === i ? ({ ...l, ...patch } as BackgroundLayer) : l));
  const latestAsset = (): Asset | undefined => Object.values(assets).at(-1);
  const colorLayer = layers.findIndex((l) => l.type === 'solid' || l.type === 'gradient');
  const overlay = layers.findIndex((l) => l.type === 'overlay');

  return (
    <section aria-label="Background" className="space-y-3">
      <PanelTitle>Background</PanelTitle>
      <div className="grid grid-cols-2 gap-1.5">
        <Button size="xs" variant="outline" onClick={() => apply(PRESETS.plain(), 'Background')}>Plain</Button>
        <Button size="xs" variant="outline" onClick={() => apply(PRESETS.gradient(), 'Background')}>Gradient</Button>
        <Button size="xs" variant="outline" onClick={() => apply(PRESETS.dots(), 'Background')}>Gradient with dots</Button>
        {latestAsset() ? (
          <Button size="xs" variant="outline" onClick={() => apply(PRESETS.picture(latestAsset()!.id), 'Background')}>Picture</Button>
        ) : (
          <UploadButton label="Picture" onUploaded={(a) => apply(PRESETS.picture(a.id), 'Background')} />
        )}
      </div>

      {colorLayer >= 0 && (() => {
        const l = layers[colorLayer]!;
        return (
          <div className="flex items-center gap-2">
            <Label className="text-xs">Colours</Label>
            {l.type === 'solid' && (
              <ColorInput label="Background colour" value={resolve(shown, l.color)} onPreview={(hex: Hex) => live(withLayer(colorLayer, { color: hex }))} onCommit={commit} />
            )}
            {l.type === 'gradient' && (
              <>
                <ColorInput label="Gradient from" value={resolve(shown, l.from)} onPreview={(hex: Hex) => live(withLayer(colorLayer, { from: hex }))} onCommit={commit} />
                <ColorInput label="Gradient to" value={resolve(shown, l.to)} onPreview={(hex: Hex) => live(withLayer(colorLayer, { to: hex }))} onCommit={commit} />
              </>
            )}
          </div>
        );
      })()}

      {overlay >= 0 && (
        <SliderRow
          label="Darken" min={0} max={0.9} step={0.05} value={(layers[overlay] as { opacity: number }).opacity} format={(v) => `${Math.round(v * 100)}%`}
          onPreview={(v) => live(withLayer(overlay, { opacity: v }))} onCommit={commit}
        />
      )}

      <div className="space-y-1.5">
        <Label className="text-xs">Text</Label>
        <Select items={TONES} value={page.textTone ?? 'auto'} onValueChange={(t) => t && void useProject.getState().applyOps([{ op: 'setPage', pageId, textTone: t as 'auto' | 'light' | 'dark' }], 'Text tone')}>
          <SelectTrigger aria-label="Text tone" className="h-7 w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{TONES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
    </section>
  );
}
