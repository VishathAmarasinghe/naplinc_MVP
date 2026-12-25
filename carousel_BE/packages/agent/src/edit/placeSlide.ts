import { createIdGen } from '@vb/converter';
import { apply, deepEqual, isPageNumber, isStepNumber, numberOps, stepAmong } from '@vb/ops';
import { MAX_PAGES, walkNodes, type Design, type Page } from '@vb/schema';

type IsStep = (pageId: string) => boolean;
const wordsOf = (runs: unknown) => (Array.isArray(runs) ? (runs as { text?: string }[]).map((r) => r.text ?? '').join('') : '');

/** The slide without its own page and step number: those change when other slides move, and that is no edit of this one. */
function withoutNumbers(page: Page, designs: Design[], isStep: IsStep): unknown {
  const places = designs.map((d) => { const order = d.pages.map((p) => p.id); return { index: order.indexOf(page.id), total: order.length, step: stepAmong(order, isStep, page.id) }; });
  const isNumber = (text: string) => places.some((at) => isPageNumber(text, at) || isStepNumber(text, at.step));
  return JSON.parse(JSON.stringify(page, (k, v: unknown) => (k === 'runs' && isNumber(wordsOf(v)) ? 'number' : v)));
}

/**
 * A slide that was drawn for `base`, put into the carousel as it is now: the user may have worked on other slides in the
 * minutes it took. Null when this slide itself was changed or removed, so that nothing of theirs is overwritten.
 */
export function placeSlide(at: { base: Design; now: Design; drawn: Design; pageId: string; /** For a new slide: the one before it. */ afterPageId: string | null; isStep: IsStep }): Design | null {
  const { base, now, drawn, pageId, isStep } = at;
  const [was, is] = [base, now].map((d) => d.pages.find((p) => p.id === pageId));
  const made = drawn.pages.find((p) => p.id === pageId)!;
  if (was ? !is || !deepEqual(withoutNumbers(was, [base, now], isStep), withoutNumbers(is, [base, now], isStep)) : !!is || now.pages.length >= MAX_PAGES) return null;

  // The user's new parts may have taken the same ids.
  const others = now.pages.filter((p) => p.id !== pageId);
  const taken = new Set(others.flatMap((p) => [...walkNodes(p.root)].map((n) => n.id)));
  const gen = createIdGen(Math.max(now.nextId, drawn.nextId));
  const ids = new Map([...walkNodes(made.root)].filter((n) => taken.has(n.id)).map((n) => [n.id, gen.next('n')]));
  const page = JSON.parse(JSON.stringify(made), (k, v: unknown) => (typeof v === 'string' && ['id', 'forId', 'parentId', 'afterId'].includes(k) ? ids.get(v) ?? v : v)) as Page;
  const mine = new Set([...walkNodes(page.root)].map((n) => n.id));

  const before = now.pages.findIndex((p) => p.id === at.afterPageId);
  // The slide it was to follow is gone: it goes before the closing.
  const place = before < 0 ? now.pages.length - 1 : Math.min(before + 1, now.pages.length - 1);
  const pages = was ? now.pages.map((p) => (p.id === pageId ? page : p)) : [...now.pages.slice(0, place), page, ...now.pages.slice(place)];
  const old = new Set(is ? [...walkNodes(is.root)].map((n) => n.id) : []);
  const joined: Design = {
    ...now, pages, nextId: gen.peek(),
    claims: [...now.claims.filter((c) => !old.has(c.nodeId)), ...drawn.claims.flatMap((c) => { const nodeId = ids.get(c.nodeId) ?? c.nodeId; return [...walkNodes(made.root)].some((n) => n.id === c.nodeId) ? [{ ...c, nodeId }] : []; })],
  };
  const isMine = (op: { id?: string }) => mine.has(op.id ?? '');
  const ops = [...numberOps(now, joined, isStep).filter((op) => !isMine(op as { id?: string })), ...numberOps(drawn, joined, isStep).filter((op) => isMine(op as { id?: string }))];
  return ops.length ? apply(joined, ops, { author: 'agent' }).design : joined;
}
