import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { renderNode, tokensCss } from '@vb/renderer';
import type { Node } from '@vb/schema';
import { tokensNow, useEditor } from '../editor/store.ts';

/** A part drawn small, in the colours and fonts of the post. */
export function PartPicture({ node, w, h, fit }: { node: Node; w: number; h: number; /** All of it is seen, in the middle. */ fit?: boolean }) {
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
