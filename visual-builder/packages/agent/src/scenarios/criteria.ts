import { parseNumbers, sameNumber } from '@vb/checks';
import type { AutoCriterion, CheckReport, Design, Node, RunEvent } from '@vb/schema';
import type { GraphState } from '../graph/types.ts';
import type { TraceEntry } from '../trace/trace.ts';

/** Everything a scenario run left behind, for the criteria. */
export type ScenarioResult = {
  state: GraphState;
  /** By concept id: the converted design (the full carousel when it was built). */
  designs: Record<string, Design>;
  /** By concept id: the last check report. */
  reports: Record<string, CheckReport>;
  trace: TraceEntry[];
  proposals: RunEvent[];
  /** Measured by the runner for some scenarios. */
  extra?: {
    inventory?: { before: string[]; after: string[] | null };
    resumedAfterRestart?: boolean;
    similarity?: { ok: boolean; detail: string };
    timings?: { firstConceptMs?: number; allConceptsMs?: number };
  };
};

const ok = (pass: boolean, detail: string) => ({ pass, detail });
const FOOTER = new Set(['brand', 'source']);

function texts(d: Design, opts: { footer?: boolean } = {}): string[] {
  const out: string[] = [];
  const walk = (n: Node) => {
    if (!opts.footer && (n.name === 'Footer' || (n.role && FOOTER.has(n.role)))) return;
    if ('runs' in n && Array.isArray(n.runs)) out.push(n.runs.map((r) => r.text).join(''));
    if ('children' in n && Array.isArray(n.children)) (n.children as Node[]).forEach(walk);
  };
  d.pages.forEach((p) => walk(p.root));
  return out;
}

function allNodes(d: Design): Node[] {
  const out: Node[] = [];
  const stack: Node[] = d.pages.map((p) => p.root);
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    if ('children' in n && Array.isArray(n.children)) stack.push(...(n.children as Node[]));
  }
  return out;
}

const isBlock = (n: Node, block: string) => 'type' in n && n.type === 'block' && (n as { block: string }).block === block;
const runText = (n: Node) => ('runs' in n && Array.isArray(n.runs) ? n.runs.map((x) => x.text).join('') : '');
const withDesign = (s: GraphState) => s.concepts.filter((c) => s.branches[c.id]?.design && s.branches[c.id]?.status !== 'failed');

/** One criterion against a scenario result: pass or fail, with a line saying what was measured. */
export function evaluateCriterion(c: AutoCriterion, r: ScenarioResult): { pass: boolean; detail: string } {
  const designs = Object.entries(r.designs);
  switch (c.kind) {
    case 'conceptCount': {
      const n = withDesign(r.state).length;
      return ok(n >= c.min, `${n} of ${r.state.concepts.length} concepts have a design`);
    }
    case 'distinctStrategies': {
      const strategies = r.state.concepts.slice(0, 3).map((x) => x.strategy);
      const dup = strategies.filter((x, i) => strategies.indexOf(x) !== i);
      return ok(dup.length === 0 && strategies.length > 0, `strategies: ${strategies.join(', ')}${dup.length ? ` (repeated: ${[...new Set(dup)].join(', ')})` : ''}`);
    }
    case 'numbersSubsetOf': {
      const allowed = c.values.flatMap((v) => parseNumbers(v));
      const stray = designs.flatMap(([id, d]) => texts(d).flatMap((t) => parseNumbers(t)).filter((n) => !allowed.some((a) => sameNumber(n, a))).map((n) => `${id}: ${n.raw}`));
      return ok(stray.length === 0, stray.length ? `numbers not in the list: ${stray.join(', ')}` : 'every number is in the list');
    }
    case 'numberAbsent': {
      const [target] = parseNumbers(c.raw);
      const hits = designs.filter(([, d]) => texts(d).some((t) => parseNumbers(t).some((n) => (target ? sameNumber(n, target) : n.raw === c.raw)))).map(([id]) => id);
      return ok(hits.length === 0, hits.length ? `${c.raw} appears in ${hits.join(', ')}` : `${c.raw} appears nowhere`);
    }
    case 'blockUsed': {
      const hits = designs.filter(([, d]) => allNodes(d).some((n) => isBlock(n, c.block))).map(([id]) => id);
      return ok(hits.length > 0, hits.length ? `${c.block} used in ${hits.join(', ')}` : `no design uses ${c.block}`);
    }
    case 'sourceLabelIncludes': {
      const labels = designs.flatMap(([, d]) => allNodes(d).filter((n) => n.role === 'source').map(runText));
      return ok(labels.some((l) => l.includes(c.text)), labels.length ? `source lines: ${[...new Set(labels)].join(' | ')}` : 'no source line');
    }
    case 'conflictFlagged':
      return ok(r.state.conflicts.length > 0, `${r.state.conflicts.length} conflict(s)`);
    case 'pageCount': {
      const counts = designs.map(([id, d]) => `${id}: ${d.pages.length}`);
      return ok(designs.length > 0 && designs.every(([, d]) => d.pages.length === c.n), counts.join(', ') || 'no designs');
    }
    case 'noCheckErrors': {
      const errors = Object.entries(r.reports).flatMap(([id, rep]) => rep.items.filter((i) => i.severity === 'error').map((i) => `${id} ${i.pageId} ${i.check}: ${i.message}`));
      return ok(errors.length === 0, errors.length ? errors.slice(0, 8).join('; ') : 'no check errors');
    }
    case 'minFontSize': {
      const small = Object.entries(r.reports).flatMap(([id, rep]) => rep.items.filter((i) => i.check === 'textSize' && (i.measured?.px ?? 0) < c.px).map((i) => `${id} ${i.pageId}: ${i.message}`));
      return ok(small.length === 0, small.length ? small.join('; ') : `no text below ${c.px}px reported`);
    }
    case 'splitProposed': {
      const n = r.proposals.filter((e) => e.type === 'proposal' && e.kind === 'split').length;
      return ok(n > 0, `${n} split proposal(s)`);
    }
    case 'roundTripMax': {
      const trips = Object.entries(r.state.branches).flatMap(([id, b]) => b.roundTrip.map((t) => ({ id, ...t })));
      const worst = trips.reduce((m, t) => (t.percent > m.percent ? t : m), { id: '-', pageId: '-', percent: 0 });
      return ok(trips.length > 0 && trips.every((t) => t.percent <= c.percent), `${trips.length} page(s); worst ${worst.percent.toFixed(3)}% (${worst.id} ${worst.pageId})`);
    }
    case 'costMax': {
      const usd = r.state.costs.reduce((t, x) => t + x.usd, 0);
      return ok(usd <= c.usd, `$${usd.toFixed(4)} of $${c.usd}`);
    }
    case 'timeMax': {
      const ms = c.of === 'firstConcept' ? r.extra?.timings?.firstConceptMs : r.extra?.timings?.allConceptsMs;
      return ms === undefined ? ok(false, 'not measured') : ok(ms <= c.ms, `${(ms / 1000).toFixed(1)} s of ${(c.ms / 1000).toFixed(1)} s`);
    }
    case 'lostIncludes': {
      const lost = Object.values(r.state.branches).flatMap((b) => b.lost.map((l) => l.what));
      return ok(lost.some((w) => w.includes(c.what)), lost.length ? `lost: ${[...new Set(lost)].slice(0, 8).join(', ')}` : 'nothing lost');
    }
    case 'textAbsent': {
      const needle = c.text.toLowerCase();
      const hits = designs.filter(([, d]) => texts(d, { footer: true }).some((t) => t.toLowerCase().includes(needle))).map(([id]) => id);
      return ok(hits.length === 0, hits.length ? `"${c.text}" appears in ${hits.join(', ')}` : `"${c.text}" appears nowhere`);
    }
    case 'inventoryUnchanged': {
      const inv = r.extra?.inventory;
      if (!inv) return ok(false, 'not measured');
      if (!inv.after) return ok(false, 'no restyled version was saved');
      return ok(JSON.stringify(inv.before) === JSON.stringify(inv.after), `${inv.before.length} texts before, ${inv.after.length} after`);
    }
    case 'resumedAfterRestart': {
      const v = r.extra?.resumedAfterRestart;
      return ok(v === true, v === undefined ? 'not measured' : v ? 'resumed at the approval step after a restart' : 'did not resume');
    }
    case 'similarityOk':
      return r.extra?.similarity ? ok(r.extra.similarity.ok, r.extra.similarity.detail) : ok(false, 'not measured (the similarity check arrives in spec 06)');
  }
}
