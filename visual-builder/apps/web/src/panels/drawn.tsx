import { CHART_KINDS, chartColors, chartKind, chartProblem, chartSample, paletteFor, PALETTES, partPaints, TABLE_STYLES, type ChartData, type TableData } from '@vb/blocks';
import type { BlockNode, Color, Design } from '@vb/schema';
import { allocId } from '@vb/ops';
import { cn } from '@/lib/utils';
import { setField } from '../editor/look.ts';
import { plainName } from '../editor/names.ts';
import { design as designNow, edit, tokensNow } from '../editor/store.ts';
import { ColorButton, PictureButton } from '../editor/ui/filling.tsx';
import { PartPicture } from './PartPicture.tsx';

/** What the panel and the bar above the page share for charts and tables. */

export const chartOf = (node: BlockNode) => node.data as ChartData;
export const tableOf = (node: BlockNode) => node.data as TableData;

/** Changes the shape of the numbers or words: all of the data at once, in one step. */
export const setData = (node: BlockNode, data: ChartData | TableData, label: string): boolean => edit([{ op: 'set', id: node.id, path: 'data', value: data }], { label });
/** Ids that are free in this post, one after the other. */
export function freeIds(): () => string {
  const draft = structuredClone(designNow()) as Design;
  return () => allocId(draft, 'i');
}
export const setOne = (node: BlockNode, field: string, value: unknown, label: string, slider = false): void => setField(node.id, `data.${field}`, value, label, slider);

/** The kinds, drawn with the numbers that are there; one that cannot draw them says why. */
export function KindChoice({ node, className }: { node: BlockNode; className?: string }) {
  const data = chartOf(node);
  return (
    <div role="group" aria-label="Kind of chart" className={cn('grid grid-cols-4 gap-1.5', className)}>
      {CHART_KINDS.map((k) => {
        const no = chartProblem(data, k.id);
        const sample = { ...node, id: `kind-${k.id}`, name: undefined, position: undefined, design: k.id, data: no ? chartSample(k.id) : { ...data, ink: undefined, note: null } } as unknown as BlockNode;
        return (
          <span key={k.id} title={no ?? undefined} className={cn('contents', no && '[&>button]:pointer-events-none [&>button]:opacity-35')}>
            <PictureButton label={no ?? k.name} on={node.design === k.id} onClick={() => { if (!no && node.design !== k.id) setField(node.id, 'design', k.id, `Change to ${k.name.toLowerCase()}`); }}>
              <PartPicture node={sample} w={940} h={760} fit />
            </PictureButton>
          </span>
        );
      })}
    </div>
  );
}

export function StyleChoice({ node }: { node: BlockNode }) {
  return (
    <div role="group" aria-label="Style of table" className="grid grid-cols-3 gap-1.5">
      {TABLE_STYLES.map((s) => (
        <PictureButton key={s.id} label={s.name} on={node.design === s.id} onClick={() => { if (node.design !== s.id) setField(node.id, 'design', s.id, `Change to ${s.name.toLowerCase()}`); }}>
          <PartPicture node={{ ...node, id: `style-${s.id}`, position: undefined, design: s.id, data: { ...tableOf(node), ink: undefined, note: null } } as unknown as BlockNode} w={940} h={620} fit />
          <span className="block truncate border-t px-1 py-0.5 text-left text-[11px]">{s.name}</span>
        </PictureButton>
      ))}
    </div>
  );
}

const Row = ({ name, children }: { name: string; children: React.ReactNode }) => <div className="flex items-center gap-2 text-xs">{children}<span className="min-w-0 truncate">{name}</span></div>;
const reset = 'w-full rounded-md border border-border py-1 text-xs hover:bg-muted';

function PaletteChoice({ node }: { node: BlockNode }) {
  const tokens = tokensNow(node.id);
  return (
    <div role="radiogroup" aria-label="Palette" className="flex flex-wrap gap-1.5">
      {Object.keys(PALETTES).map((p) => {
        const name = p === 'brand' ? 'Of the post' : plainName(p);
        return (
          <button key={p} type="button" role="radio" aria-checked={(node.palette ?? 'brand') === p} aria-label={name} title={name} onClick={() => setField(node.id, 'palette', p, 'Change palette')}
            className={cn('flex overflow-hidden rounded-md border border-border', (node.palette ?? 'brand') === p && 'ring-2 ring-primary')}>
            {partPaints(3, { tokens, palette: paletteFor(p as NonNullable<BlockNode['palette']>) }).map((c, i) => <span key={i} className="h-6 w-4" style={{ backgroundColor: c.hex }} />)}
          </button>
        );
      })}
    </div>
  );
}

/** Every colour of a chart. What was not chosen here goes on following the post. */
export function ChartColours({ node }: { node: BlockNode }) {
  const data = chartOf(node);
  const kind = chartKind(node.design)!;
  const colors = chartColors(data, node.design, { tokens: tokensNow(node.id), palette: paletteFor(node.palette) });
  const own = !!data.ink || !!data.track || data.series.some((s) => s.color) || data.items.some((it) => it.color);
  const plain = (): ChartData => {
    const { ink: _i, track: _t, ...rest } = data;
    return { ...rest, series: data.series.map(({ color: _c, ...s }) => s), items: data.items.map(({ color: _c, ...it }) => it) };
  };
  return (
    <div className="space-y-3">
      <PaletteChoice node={node} />
      <div className="grid grid-cols-2 gap-1.5">
        {colors.map((c) => <Row key={c.path} name={c.name}><ColorButton label={`Colour of ${c.name}`} value={c.hex} onPick={(v) => setOne(node, c.path, v, 'Change colour')} /></Row>)}
        {kind.whole ? <Row name="Empty part"><ColorButton label="Colour of the empty part" value={data.track ?? '$panel'} onPick={(v) => setOne(node, 'track', v, 'Change colour')} /></Row> : null}
        <Row name="Words"><ColorButton label="Colour of the words" value={(data.ink ?? '$ink') as Color} onPick={(v) => setOne(node, 'ink', v, 'Change colour')} /></Row>
      </div>
      {own ? <button type="button" className={reset} onClick={() => setData(node, plain(), 'Colours of the post')}>Back to the colours of the post</button> : null}
    </div>
  );
}

export function TableColours({ node }: { node: BlockNode }) {
  const data = tableOf(node);
  const main = data.color ?? partPaints(1, { tokens: tokensNow(node.id), palette: paletteFor(node.palette) })[0]!.hex;
  const { ink: _i, color: _c, ...plain } = data;
  return (
    <div className="space-y-3">
      <PaletteChoice node={node} />
      <div className="grid grid-cols-2 gap-1.5">
        <Row name="Table"><ColorButton label="Colour of the table" value={main} onPick={(v) => setOne(node, 'color', v, 'Change colour')} /></Row>
        <Row name="Words"><ColorButton label="Colour of the words" value={(data.ink ?? '$ink') as Color} onPick={(v) => setOne(node, 'ink', v, 'Change colour')} /></Row>
      </div>
      {data.ink || data.color ? <button type="button" className={reset} onClick={() => setData(node, plain, 'Colours of the post')}>Back to the colours of the post</button> : null}
    </div>
  );
}
