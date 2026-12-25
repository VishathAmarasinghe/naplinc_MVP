import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getBlock } from '@vb/blocks';
import { lineNode } from '@vb/ops';
import { renderNode, tokensCss } from '@vb/renderer';
import { BLOCK_NAMES, CURVES, DECORATIONS, LINES, SHAPE_GROUPS, SHAPES, type BlockName, type BlockNode, type Node, type ShapeGroup } from '@vb/schema';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { addBlock, addCurve, addEmoji, addIcon, addLine, addShape, iconsOf } from '../editor/add.ts';
import { addDecoration } from '../editor/decorate.ts';
import { blockName } from '../editor/names.ts';
import { learnIcons, tokensNow, useEditor } from '../editor/store.ts';
import { IconSearch } from '../editor/ui/icon-search.tsx';
import { PictureButton, Some } from '../editor/ui/filling.tsx';
import { PanelTitle } from './controls.tsx';

const EMOJI = [...'😀😍🤔🎉🔥✨💡🚀✅❌⚠️📌📈📉💰🎯👉👇👏💪❤️⭐🧠🛠️'.matchAll(/\p{Extended_Pictographic}️?/gu)].map((m) => m[0]);

const Drawing = ({ w, h, d, line }: { w: number; h: number; d: string; line?: number | undefined }) => (
  <svg viewBox={`${-w * 0.06} ${-h * 0.06} ${w * 1.12} ${h * 1.12}`} className="aspect-square w-full p-2 text-foreground/75" aria-hidden><path d={d} {...(line ? { fill: 'none', stroke: 'currentColor', strokeWidth: line * 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } : { fill: 'currentColor' })} /></svg>
);

/** A part drawn small, in the colours and fonts of the post. */
function PartPicture({ node, w, h, fit }: { node: Node; w: number; h: number; /** All of it is seen, in the middle. */ fit?: boolean }) {
  const ctx = useEditor((s) => s.loaded!.ctx);
  const tokens = tokensNow();
  const html = useMemo(() => renderNode(node, { ctx, tokens, isRoot: false }), [node, ctx, tokens]);
  const box = useRef<HTMLSpanElement>(null);
  const [inner, setInner] = useState(h);
  useLayoutEffect(() => { const all = box.current?.querySelector<HTMLElement>('[data-inner]'); if (fit && all) setInner(all.scrollHeight); }, [fit, html]);
  const k = Math.min(1, h / inner);
  return (
    <span className="relative flex w-full items-center justify-center overflow-hidden" style={{ aspectRatio: `${w} / ${h}`, containerType: 'inline-size' }}>
      <span
        ref={box} aria-hidden className="pointer-events-none absolute top-0 left-0 block text-left" style={{ width: w, height: h, transformOrigin: '0 0', transform: `scale(calc(100cqw / ${w}px))` }}
        // Our own sample parts through our own renderer.
        dangerouslySetInnerHTML={{ __html: `<div style="position:absolute;inset:0;overflow:hidden;${tokensCss(tokens)};background:var(--bg);color:var(--ink)">${fit ? `<div data-inner style="position:absolute;left:0;right:0;top:50%;padding:40px;transform:translateY(-50%) scale(${k})">${html}</div>` : html}</div>` }}
      />
    </span>
  );
}

const LINE_NODES = LINES.map((l) => ({ line: l, node: lineNode(l.name, l.look, `sample-${l.slug}`, { x: 40, y: 40, w: 200 }, '$ink') }));
/** Bars, rings and numbers are shown too: they are the charts there are today. */
const BLOCK_NODES = (BLOCK_NAMES as readonly BlockName[]).map((block) => ({ block, node: { id: `sample-${block}`, type: 'block', block, design: getBlock(block).designs[0]!, data: getBlock(block).sample } as BlockNode }));

type Kind = 'shapes' | 'lines' | 'decorations' | 'icons' | 'emoji' | 'blocks';
const KINDS: [Kind, string][] = [['shapes', 'Shapes'], ['lines', 'Lines'], ['icons', 'Icons'], ['blocks', 'Infographics'], ['decorations', 'Decorations'], ['emoji', 'Emoji']];

/** New parts for the open page, in the colours of the post. The panel stays, because whoever adds one often adds another. */
export function ElementsPanel() {
  const [kind, setKind] = useState<Kind>('shapes');
  useEditor((s) => s.view?.design);
  useEffect(() => { if (kind === 'blocks') void learnIcons(BLOCK_NODES.flatMap((b) => iconsOf(b.node))).catch(() => undefined); }, [kind]);
  return (
    <section aria-label="Add elements" className="space-y-5">
      <div role="tablist" aria-label="Kinds of elements" className="flex flex-wrap gap-1">
        {KINDS.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={cn('rounded-full border border-border px-2.5 py-1 text-xs hover:border-primary', kind === k && 'bg-primary/15 text-primary')}>{name}</button>)}
      </div>
      {kind === 'shapes' ? SHAPE_GROUPS.map((g) => <ShapeList key={g} group={g} />) : null}
      {kind === 'lines' ? (
        <>
          <div className="space-y-2">
            <PanelTitle>Straight</PanelTitle>
            <div className="grid grid-cols-3 gap-1.5">{LINE_NODES.map(({ line, node }) => <PictureButton key={line.slug} label={line.name} onClick={() => addLine(line)}><PartPicture node={node} w={280} h={120} /></PictureButton>)}</div>
          </div>
          <div className="space-y-2">
            <PanelTitle>Curved</PanelTitle>
            <div className="grid grid-cols-4 gap-1.5">{CURVES.map((c) => <PictureButton key={c.slug} label={c.name} onClick={() => addCurve(c)}><Drawing {...c} /></PictureButton>)}</div>
          </div>
          <p className="text-xs text-muted-foreground">Dashes, thickness and the ends can be changed once a line is on the post.</p>
        </>
      ) : null}
      {kind === 'decorations' ? (
        <>
          <p className="text-xs text-muted-foreground">A click puts it into a free corner, behind the words. Then drag, turn and scale it as you like, also over the edge.</p>
          <Some list={DECORATIONS} first={20} className="grid grid-cols-4 gap-1.5">{(d) => <PictureButton key={d.slug} label={d.name} onClick={() => addDecoration(d)}><Drawing {...d} /></PictureButton>}</Some>
        </>
      ) : null}
      {kind === 'icons' ? <IconSearch onPick={(name) => void addIcon(name)} /> : null}
      {kind === 'emoji' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-8 gap-1">{EMOJI.map((e) => <button key={e} type="button" aria-label={`Add ${e}`} onClick={() => addEmoji(e)} className="flex aspect-square items-center justify-center rounded-md text-lg hover:bg-muted">{e}</button>)}</div>
          <form onSubmit={(e) => { e.preventDefault(); const field = new FormData(e.currentTarget).get('emoji'); if (typeof field === 'string' && field.trim()) addEmoji(field.trim()); e.currentTarget.reset(); }}>
            <Input name="emoji" aria-label="Any other emoji" placeholder="Any other emoji, then Enter" maxLength={16} className="h-8" />
          </form>
        </div>
      ) : null}
      {kind === 'blocks' ? (
        <>
          <p className="text-xs text-muted-foreground">The words and numbers are examples. Change them under Settings, with the block selected.</p>
          <div className="grid grid-cols-2 gap-2">{BLOCK_NODES.map(({ block, node }) => <PictureButton key={block} label={blockName(block)} onClick={() => addBlock(block)}><PartPicture node={node} w={940} h={700} fit /><span className="block border-t px-2 py-1 text-left text-xs">{blockName(block)}</span></PictureButton>)}</div>
        </>
      ) : null}
    </section>
  );
}

function ShapeList({ group }: { group: ShapeGroup }) {
  return (
    <div className="space-y-2">
      <PanelTitle>{group}</PanelTitle>
      <div className="grid grid-cols-5 gap-1.5">{SHAPES.filter((s) => s.group === group).map((s) => <PictureButton key={s.slug} label={s.name} onClick={() => addShape(s)}><Drawing {...s} /></PictureButton>)}</div>
    </div>
  );
}
