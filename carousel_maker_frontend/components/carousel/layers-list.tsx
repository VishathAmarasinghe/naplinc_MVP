'use client';

import type { Node } from '@vb/schema';
import { ChevronDown, ChevronRight, Eye, EyeOff, Lock, LockOpen, Type } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { rename, setHidden, setPinned } from '@/lib/carousel/actions';
import { boxOf, touches } from '@/lib/carousel/geometry';
import { inside, toLayer } from '@/lib/carousel/layers';
import { isElementNode } from '@/lib/carousel/part';
import { isText } from '@/lib/carousel/pick';
import { activeDoc, elementFor, nameOf } from '@/lib/carousel/slides';
import { chainNow, choose, pageNow, toggle, useCarousel, useLive } from '@/lib/carousel/store';
import { cn } from '@/lib/utils';

const wordsOf = (n: Node): string => (isElementNode(n) && n.runs ? n.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim() : '');
const openable = (n: Node) => isElementNode(n) && !!n.children?.some((c) => !('type' in c && c.type === 'spacer'));

/** Everything on the slide, what lies on top first. */
export function LayersList() {
  const chosen = useCarousel((s) => s.chosen);
  useCarousel((s) => s.view?.design);
  useLive((s) => s.drawn);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [overlapping, setOverlapping] = useState(false);
  const [dragged, setDragged] = useState<{ id: string; parent: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const page = pageNow();
  if (!page) return null;

  // What holds the selected part is always open.
  const holding = new Set(chosen.flatMap((id) => chainNow(id).slice(1).map((n) => n.id)));
  const areas = overlapping ? chosen.map(elementFor).filter((e) => !!e).map((e) => boxOf(e!)) : [];
  const meets = (el: Element) => areas.length === 0 || areas.some((a) => touches(a, boxOf(el)));

  const rows = (parent: Node, depth: number): React.ReactNode[] => {
    const order = inside(parent);
    return order.map((x, place) => ({ ...x, place })).reverse().filter((x) => meets(x.el)).flatMap(({ id, node, el, place }) => {
      const inner = openable(node);
      const shown = inner && (open.has(id) || holding.has(id));
      const row = (
        <li
          key={id} data-layer={id} draggable
          onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-layer', id); setDragged({ id, parent: parent.id }); }}
          onDragEnd={() => { setDragged(null); setOver(null); }}
          onDragOver={(e) => { if (dragged?.parent === parent.id && dragged.id !== id) { e.preventDefault(); setOver(id); } }}
          onDragLeave={() => setOver((o) => (o === id ? null : o))}
          onDrop={(e) => { e.preventDefault(); if (dragged?.parent === parent.id) toLayer(dragged.id, place); setDragged(null); setOver(null); }}
          className={cn('group/row flex h-9 items-center gap-1 rounded-md pr-1 text-sm', chosen.includes(id) ? 'bg-primary/15 text-primary' : 'hover:bg-muted', over === id && 'ring-1 ring-primary', node.hidden && 'opacity-50')}
          style={{ paddingLeft: depth * 12 }}
        >
          <button type="button" aria-label={shown ? 'Close' : 'Open'} disabled={!inner || holding.has(id)} onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; })} className={cn('flex size-5 shrink-0 items-center justify-center text-muted-foreground', !inner && 'invisible')}>
            {shown ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>
          <Row id={id} node={node} el={el} />
          <button type="button" aria-label={`${node.pinned ? 'Unlock' : 'Lock'} ${nameOf(id)}`} onClick={() => setPinned([id], !node.pinned)} className={cn('flex size-6 shrink-0 items-center justify-center rounded hover:text-primary', !node.pinned && 'opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100')}>{node.pinned ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}</button>
          <button type="button" aria-label={`${node.hidden ? 'Show' : 'Hide'} ${nameOf(id)}`} onClick={() => setHidden([id], !node.hidden)} className={cn('flex size-6 shrink-0 items-center justify-center rounded hover:text-primary', !node.hidden && 'opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100')}>{node.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}</button>
        </li>
      );
      return shown ? [row, ...rows(node, depth + 1)] : [row];
    });
  };

  const list = rows(page.root, 0);
  return (
    <div className="space-y-2">
      {chosen.length ? <button type="button" aria-pressed={overlapping} onClick={() => setOverlapping(!overlapping)} className={cn('rounded-md border border-border px-2 py-1 text-xs', overlapping ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-primary')}>Only what overlaps it</button> : null}
      {list.length ? <ul aria-label="Layers" className="-mx-1.5">{list}</ul> : <p className="text-sm text-muted-foreground">Nothing is on this slide yet.</p>}
    </div>
  );
}

function Row({ id, node, el }: { id: string; node: Node; el: Element }) {
  const [text, setText] = useState<string | null>(null);
  const label = node.name ?? (wordsOf(node) || nameOf(id));
  if (text !== null) {
    const send = () => { rename(id, text); setText(null); };
    return <input autoFocus aria-label="Name of the part" value={text} maxLength={40} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={send} onKeyDown={(e) => { if (e.key === 'Enter') send(); if (e.key === 'Escape') setText(null); }} className="h-7 min-w-0 flex-1 rounded border border-ring bg-background px-1.5 text-sm outline-none" />;
  }
  return (
    <button type="button" title={wordsOf(node) || label} onClick={(e) => (e.shiftKey ? toggle(id) : choose([id]))} onDoubleClick={() => setText(label)} className="flex h-full min-w-0 flex-1 items-center gap-2 text-left">
      {isText(el) ? <span className="flex size-7 shrink-0 items-center justify-center rounded border border-border bg-background text-muted-foreground"><Type className="size-3.5" /></span> : <Small el={el} />}
      <span className="truncate">{label}</span>
    </button>
  );
}

const SIZE = 28;
/** A small picture of the part: a copy of what is drawn, in a shadow root so that the page's own styles stay out. */
const Small = memo(function Small({ el }: { el: Element }) {
  const box = useRef<HTMLSpanElement>(null);
  const drawn = useLive((s) => s.drawn);
  useEffect(() => {
    const host = box.current;
    if (!host) return;
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    const b = boxOf(el);
    const css = (activeDoc()?.head.querySelector('style')?.textContent ?? '').replace(/@font-face\{[^}]*\}/g, '').replace(/:root|\bbody\b/g, ':host');
    const copy = el.cloneNode(true) as HTMLElement | SVGElement;
    const svg = (el as SVGElement).ownerSVGElement;
    const k = Math.min(1, (SIZE - 4) / Math.max(b.w, b.h, 1));
    const stage = document.createElement('div');
    stage.style.cssText = `position:absolute;left:${(SIZE - b.w * k) / 2}px;top:${(SIZE - b.h * k) / 2}px;width:${b.w}px;height:${b.h}px;transform:scale(${k});transform-origin:0 0;pointer-events:none`;
    if (svg) {
      const own = (el as SVGGraphicsElement).getBBox();
      stage.innerHTML = `<svg width="${b.w}" height="${b.h}" viewBox="${own.x} ${own.y} ${own.width || 1} ${own.height || 1}" style="overflow:visible"></svg>`;
      copy.removeAttribute('transform');
      copy.style.removeProperty('transform');
      stage.firstElementChild!.append(copy);
    } else {
      Object.assign(copy.style, { position: 'relative', left: '0', top: '0', right: 'auto', bottom: 'auto', margin: '0', transform: 'none', visibility: 'visible', width: `${(el as HTMLElement).offsetWidth || b.w}px`, height: `${(el as HTMLElement).offsetHeight || b.h}px` });
      stage.append(copy);
    }
    // The colours of the palette are variables on the slide itself.
    const page = el.closest<HTMLElement>('[data-vb-page]');
    for (const name of Array.from(page?.style ?? [])) if (name.startsWith('--')) stage.style.setProperty(name, page!.style.getPropertyValue(name));
    stage.style.color = 'var(--ink)';
    const style = document.createElement('style');
    style.textContent = css;
    root.replaceChildren(style, stage);
  }, [el, drawn]);
  return <span ref={box} aria-hidden className="relative block size-7 shrink-0 overflow-hidden rounded border border-border bg-neutral-200" />;
});
