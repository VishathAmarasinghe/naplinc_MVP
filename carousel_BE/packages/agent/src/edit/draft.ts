import { validateBlockData } from '@vb/blocks';
import { apply, findNode, type ApplyOptions, type ApplyOutcome } from '@vb/ops';
import { checkId, type CheckItem, type Design, type Operation, type PageMeasurement, type StyleSheet } from '@vb/schema';
import { layoutCheck, measureDesign } from '../renderCtx.ts';
import { roleWarnings, styleSheetOf } from '../review/problems.ts';
import { readingCheck, type HardToRead } from '../review/reading.ts';
import type { Runtime } from '../runtime.ts';

/** The in-memory working copy one chat message edits. Only applied ops are kept; they are committed once at the end. */
export class Draft {
  private _base: Design;
  private _design: Design;
  private _ops: Operation[] = [];
  private readonly _opened = new Set<Operation>();
  private baseErrors = new Map<string, CheckItem[]>();
  private baseBoxes = new Map<string, PageMeasurement>();
  private baseFaint = new Map<string, Set<string>>();

  /** The style sheet a restyle in this message gives the carousel; saved with the version. */
  sheet: StyleSheet | null = null;

  constructor(private readonly rt: Runtime, readonly projectId: string, base: Design) {
    this._base = base;
    this._design = base;
  }

  get base(): Design { return this._base; }
  get design(): Design { return this._design; }
  get ops(): Operation[] { return [...this._ops]; }
  /** Ops that change something edited by hand because the user asked for it: saving them must let them through too. */
  get opened(): ReadonlySet<Operation> { return this._opened; }
  get changed(): boolean { return this._ops.length > 0; }

  /** The state to go back to when a batch has to be undone (an edit that reached into the footer zone). */
  snapshot(): { design: Design; ops: number; sheet: StyleSheet | null } {
    return { design: this._design, ops: this._ops.length, sheet: this.sheet };
  }

  restore(snap: ReturnType<Draft['snapshot']>): void {
    this.sheet = snap.sheet;
    this._design = snap.design;
    this._ops = this._ops.slice(0, snap.ops);
  }

  apply(ops: Operation[], asked?: ApplyOptions['asked']): ApplyOutcome {
    const out = apply(this._design, ops, { author: 'agent', validateBlock: validateBlockData, ...(asked ? { asked } : {}) });
    this._design = out.design;
    this._ops.push(...out.applied);
    for (const x of out.opened) this._opened.add(x.op);
    return out;
  }

  /** Layout errors on these pages of the draft that the base did not have. */
  async newErrors(pageIds: string[]): Promise<CheckItem[]> {
    const ids = pageIds.filter((id) => this._design.pages.some((p) => p.id === id));
    if (!ids.length) return [];
    const missing = ids.filter((id) => !this.baseErrors.has(id));
    const inBase = missing.filter((id) => this._base.pages.some((p) => p.id === id));
    if (inBase.length) {
      for (const r of await layoutCheck(this.rt, this.projectId, this._base, inBase)) this.baseErrors.set(r.pageId, r.items.filter((i) => i.severity === 'error'));
    }
    for (const id of missing) if (!this.baseErrors.has(id)) this.baseErrors.set(id, []);
    const before = new Set(ids.flatMap((id) => this.baseErrors.get(id)!.map(checkId)));
    const now = (await layoutCheck(this.rt, this.projectId, this._design, ids)).flatMap((r) => r.items).filter((i) => i.severity === 'error');
    return now.filter((i) => !before.has(checkId(i)));
  }

  /** Texts on these pages that are hard to read now and were not before, read from the drawn pixels. */
  async newHardToRead(pageIds: string[]): Promise<HardToRead[]> {
    const ids = pageIds.filter((id) => this._design.pages.some((p) => p.id === id));
    if (!ids.length) return [];
    const now = await readingCheck(this.rt, this.projectId, this._design, ids);
    const ask = [...new Set(now.map((t) => t.pageId))].filter((id) => !this.baseFaint.has(id));
    const inBase = ask.filter((id) => this._base.pages.some((p) => p.id === id));
    for (const id of ask) this.baseFaint.set(id, new Set());
    if (inBase.length) for (const t of await readingCheck(this.rt, this.projectId, this._base, inBase)) this.baseFaint.get(t.pageId)!.add(t.nodeId);
    return now.filter((t) => !this.baseFaint.get(t.pageId)!.has(t.nodeId));
  }

  /**
   * Texts whose size or weight now differs from the others of their role, on any page, that did not before these ops
   * (SYSTEM-CHANGES §10). Nothing is measured when no op can change a text's size.
   */
  async newRoleProblems(before: Design, ops: Operation[]): Promise<CheckItem[]> {
    if (!ops.some(canResizeText)) return [];
    const inconsistent = async (d: Design) =>
      roleWarnings(Object.fromEntries(Object.entries(await measureDesign(this.rt, this.projectId, d)).map(([id, x]) => [id, x.m])), d, await styleSheetOf(this.rt, this.projectId, d, this.sheet));
    const now = await inconsistent(this._design);
    if (!now.length) return [];
    const had = new Set((await inconsistent(before)).map(checkId));
    return now.filter((i) => !had.has(checkId(i)));
  }

  /**
   * Pages among `pageIds` where a part moved or resized by more than 1px compared with the base, or a part appeared or
   * disappeared. Pages new to the draft count as moved; pages it deleted do not.
   */
  async moved(pageIds: string[]): Promise<string[]> {
    if (!this.changed || this._ops.every((op) => colourOnly(op) || orderOnly(op))) return [];
    const ids = pageIds.filter((id) => this._design.pages.some((p) => p.id === id));
    if (!ids.length) return [];
    const missing = ids.filter((id) => !this.baseBoxes.has(id) && this._base.pages.some((p) => p.id === id));
    if (missing.length) for (const [id, { m }] of Object.entries(await measureDesign(this.rt, this.projectId, this._base, missing))) this.baseBoxes.set(id, m);
    const now = await measureDesign(this.rt, this.projectId, this._design, ids);
    return ids.filter((id) => {
      const before = this.baseBoxes.get(id);
      return !before || boxesDiffer(before, now[id]!.m);
    });
  }

  /** After undo_last_version: start again from the restored design. Only while nothing is pending. */
  rebase(design: Design): void {
    if (this.changed) throw new Error('Draft.rebase: the draft has pending changes');
    this.reset(design);
  }

  /** After a commit: the saved design becomes the base and nothing is pending. */
  reset(design: Design): void {
    this._base = design;
    this._design = design;
    this._ops = [];
    this._opened.clear();
    this.sheet = null;
    this.baseErrors.clear();
    this.baseBoxes.clear();
    this.baseFaint.clear();
  }
}

const MOVE_TOLERANCE_PX = 1;
/** Slides in another order, and the numbers that follow from it: every slide looks as it did. */
const orderOnly = (op: Operation) => op.op === 'movePage' || op.op === 'deletePage' || (op.op === 'setRuns' && /^\s*(step\s*)?\d{1,2}(\s*(\/|of|·|–|—|-)\s*\d{1,2})?\s*[.:)]?\s*$/i.test(op.runs.map((r) => r.text).join('')));
const COLOUR_PATHS = new Set(['style.color', 'style.background-color', 'color', 'palette', 'attrs.fill', 'attrs.stroke', 'filling', /* how the editor handles a part */ 'name', 'group', 'pinned']);
/** Ops that only recolour, so nothing can move: skip measuring (a theme colour touches every page). */
const colourOnly = (op: Operation) => op.op === 'connect' || (op.op === 'setPage' && op.tokens !== undefined && op.fonts === undefined && op.footerNote === undefined) || op.op === 'setToken' || op.op === 'setTheme' || op.op === 'setPalette' || op.op === 'setBackground' || (op.op === 'set' && COLOUR_PATHS.has(op.path));
/** Ops that can leave one text of a role at another size: its own size or weight, or new parts. */
const canResizeText = (op: Operation) =>
  (op.op === 'set' && /^style(\.font(-size|-weight)?)?$/.test(op.path)) || op.op === 'insert' || op.op === 'replace' || op.op === 'addPage';
const boxKey = (n: PageMeasurement['nodes'][number]) => `${n.id}|${n.itemId ?? ''}`;

function boxesDiffer(a: PageMeasurement, b: PageMeasurement): boolean {
  if (a.nodes.length !== b.nodes.length) return true;
  const before = new Map(a.nodes.map((n) => [boxKey(n), n.box]));
  return b.nodes.some((n) => {
    const o = before.get(boxKey(n));
    return !o || (['x', 'y', 'w', 'h'] as const).some((k) => Math.abs(o[k] - n.box[k]) > MOVE_TOLERANCE_PX);
  });
}

/** Pages holding any op's target node (in either design); every page for colours, fonts and setFormat. */
export function touchedPages(design: Design, ops: Operation[]): string[] {
  const out = new Set<string>();
  const pageOf = (id: string) => findNode(design, id)?.page.id;
  for (const op of ops) {
    switch (op.op) {
      case 'setToken': case 'setTheme': case 'setPalette': case 'setFont': case 'setFormat':
        design.pages.forEach((p) => out.add(p.id));
        break;
      case 'insert': { const p = pageOf(op.parentId); if (p) out.add(p); break; }
      case 'move': { for (const id of [op.id, op.parentId]) { const p = pageOf(id); if (p) out.add(p); } break; }
      case 'addPage': out.add(op.page.id); break;
      case 'duplicatePage': case 'deletePage': case 'movePage': case 'setBackground': case 'setPage':
        out.add(op.pageId);
        break;
      case 'setClaims': break;
      case 'connect': design.pages.forEach((p) => out.add(p.id)); break;
      default: { const p = pageOf(op.id); if (p) out.add(p); }
    }
  }
  return design.pages.map((p) => p.id).filter((id) => out.has(id));
}
