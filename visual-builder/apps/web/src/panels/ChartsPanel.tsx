import { CHART_KINDS, chartSample, TABLE_STYLES, tableSample } from '@vb/blocks';
import type { BlockNode } from '@vb/schema';
import { addDrawn } from '../editor/add.ts';
import { useEditor } from '../editor/store.ts';
import { PictureButton } from '../editor/ui/filling.tsx';
import { PartPicture } from './PartPicture.tsx';

const picture = (block: 'chart' | 'table', design: string, data: unknown) => ({ id: `sample-${block}-${design}`, type: 'block', block, design, data }) as BlockNode;
const CHARTS = CHART_KINDS.map((k) => ({ ...k, node: picture('chart', k.id, chartSample(k.id)) }));
const TABLES = TABLE_STYLES.map((s) => ({ ...s, node: picture('table', s.id, tableSample(s.id)) }));

/** Twelve kinds of charts, in the colours of the post. The panel stays after a click, as with all new parts. */
export function ChartsPanel() {
  useEditor((s) => s.view?.design);
  return (
    <section aria-label="Add charts" className="space-y-3">
      <p className="text-xs text-muted-foreground">The numbers are examples. Click a chart on the post to type or paste your own; the drawing follows them.</p>
      <div className="grid grid-cols-2 gap-2">
        {CHARTS.map((k) => (
          <PictureButton key={k.id} label={k.name} onClick={() => addDrawn('chart', k.id, k.name, chartSample(k.id))}>
            <PartPicture node={k.node} w={940} h={620} fit /><span className="block border-t px-2 py-1 text-left text-xs">{k.name}</span>
          </PictureButton>
        ))}
      </div>
    </section>
  );
}

export function TablesPanel() {
  useEditor((s) => s.view?.design);
  return (
    <section aria-label="Add tables" className="space-y-3">
      <p className="text-xs text-muted-foreground">The words are examples. Click a table on the post to type or paste your own.</p>
      <div className="grid gap-2">
        {TABLES.map((s) => (
          <PictureButton key={s.id} label={s.name} onClick={() => addDrawn('table', s.id, s.name, tableSample(s.id))}>
            <PartPicture node={s.node} w={940} h={480} fit /><span className="block border-t px-2 py-1 text-left text-xs">{s.name}</span>
          </PictureButton>
        ))}
      </div>
    </section>
  );
}
