import {
  allIds, arrangeFooter, DesignSchema, fontLock, fontProblem, FOOTER_NOTE_NAME, footerOf, footerParts, footerText, isFontLock, MAX_PAGES, mix, OperationSchema, paletteProblem, paletteTokens,
  type BlockName, type BlockNode, type Claim, type Design, type ElementNode, type Hex, type Node, type Operation,
  type Page, type PageLock, type SkippedOp, type SkipReason, type SpacerNode,
} from '@vb/schema';
import type { ZodError } from 'zod';
import { allocId, bumpNextId } from './ids.ts';
import { combineInverses, deepEqual } from './inverse.ts';
import { connectOps } from './connect.ts';
import { copyPage } from './copy.ts';
import { isEditorField, isLocked, isPlacement, subtreeHasLock, touchedField } from './locks.ts';
import { getAt, isAllowedPath, nodeKind, setAt } from './paths.ts';
import { isSvgTag, scaleNode, scaleProblem } from './scale.ts';
import { chainOf, findNode, findPage, isElement, isInSubtree, prevSiblingId, subtreeIds, walk, type NodeHit } from './tree.ts';

export type ApplyOptions = {
  author: 'user' | 'agent';
  /** User ops lock the fields they touch unless this is false (reverting an agent change). */
  autoLock?: boolean;
  /** Agent ops the user asked for in so many words: they change also what was edited by hand, never what was locked as a whole. */
  asked?: (op: Operation) => boolean;
  /** Returns an error message for invalid block data, or null. */
  validateBlock?: (block: BlockName, data: unknown) => string | null;
};

/** `design.version` is not changed here; the store sets it. */
export type ApplyOutcome = {
  design: Design; applied: Operation[]; skipped: SkippedOp[]; inverse: Operation[];
  /** Of the applied ones, those that changed something edited by hand because the user asked for it, and what that was. */
  opened: { op: Operation; message: string }[];
};

class OpError extends Error {
  constructor(readonly reason: SkipReason, message: string) {
    super(message);
  }
}

const fail = (reason: SkipReason, message: string): never => {
  throw new OpError(reason, message);
};

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function issueMessage(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'invalid';
  if (issue.code === 'custom' || issue.path.length === 0) return issue.message;
  return `${issue.path.join('.')}: ${issue.message}`;
}

/**
 * Apply operations in order to a copy of the design. Each op is validated, lock-checked (agent),
 * guarded by `expect`, executed and then the whole design is re-validated; a failing op is rolled
 * back and reported in `skipped`, and later ops still run.
 */
export function apply(design: Design, ops: Operation[], opts: ApplyOptions): ApplyOutcome {
  let current = structuredClone(design);
  const applied: Operation[] = [];
  const skipped: SkippedOp[] = [];
  const inverses: Operation[][] = [];
  const opened: ApplyOutcome['opened'] = [];

  for (const raw of ops) {
    const parsed = OperationSchema.safeParse(raw);
    if (!parsed.success) {
      skipped.push({ op: raw, reason: 'invalid', message: issueMessage(parsed.error) });
      continue;
    }
    const op = parsed.data as Operation;
    const draft = structuredClone(current);
    try {
      const held = opts.author === 'agent' ? heldBy(draft, op, opts.asked?.(raw) ?? false) : null;
      const { inverse, recorded } = execute(draft, op, opts);
      if (opts.author === 'user' && opts.autoLock !== false) autoLock(draft, recorded);
      bumpNextId(draft);
      const check = DesignSchema.safeParse(draft);
      if (!check.success) fail('invalid', issueMessage(check.error));
      current = draft;
      applied.push(recorded);
      if (held) opened.push({ op: recorded, message: held });
      inverses.push(inverse);
    } catch (e) {
      if (!(e instanceof OpError)) throw e;
      skipped.push({ op, reason: e.reason, message: e.message });
    }
  }
  return { design: current, applied, skipped, inverse: combineInverses(inverses), opened };
}

// ---------- locks ----------

/** A part the user locked as a whole, or one inside it. */
function pinnedAt(d: Design, id: string): Node | undefined {
  const hit = findNode(d, id);
  return hit ? chainOf(hit.page.root, id).find((n) => n.pinned) : undefined;
}

const hasPinned = (n: Node): boolean => !!n.pinned || (isElement(n) && (n.children ?? []).some(hasPinned));

/** Fails on a locked part. What was only edited by hand is changed when the user `asked` for it: then the return value says what it was. */
function heldBy(d: Design, op: Operation, asked: boolean): string | null {
  checkPinned(d, op);
  try { checkLocks(d, op); } catch (e) {
    if (asked && e instanceof OpError) return e.message;
    throw e;
  }
  return null;
}

function checkPinned(d: Design, op: Operation): void {
  const named = 'id' in op ? [op.id] : op.op === 'insert' ? [op.parentId] : [];
  for (const id of op.op === 'move' ? [op.id, op.parentId] : named) {
    const pinned = pinnedAt(d, id);
    if (pinned) fail('locked', `${pinned.id} was locked by the user`);
  }
  const inside = op.op === 'deletePage' ? findPage(d, op.pageId)?.page.root : op.op === 'delete' || op.op === 'replace' || op.op === 'scale' ? findNode(d, op.id)?.node : undefined;
  if (inside && hasPinned(inside)) fail('locked', `${'id' in op ? op.id : op.op === 'deletePage' ? op.pageId : ''} holds a part that the user locked`);
}

function checkLocks(d: Design, op: Operation): void {
  switch (op.op) {
    case 'setBackground': case 'setPage': {
      const locked = findPage(d, op.pageId)?.page.locked ?? [];
      const held = op.op === 'setBackground' ? (locked.includes('background') ? 'background' : null) : (['tokens', 'fonts'] as const).find((k) => op[k] !== undefined && locked.includes(k));
      if (held) fail('locked', `the ${held === 'tokens' ? 'colours' : held} of ${op.pageId} ${held === 'background' ? 'was' : 'were'} chosen by hand`);
      return;
    }
    case 'delete': case 'replace': case 'scale': {
      const hit = findNode(d, op.id);
      if (hit && subtreeHasLock(hit.node)) fail('locked', `${op.op} of ${op.id} touches locked parts`);
      return;
    }
    case 'deletePage': {
      const p = findPage(d, op.pageId);
      if (p && subtreeHasLock(p.page.root)) fail('locked', `page ${op.pageId} has locked parts`);
      return;
    }
    case 'setToken':
      if (d.lockedTokens.includes(op.name)) fail('locked', `token "${op.name}" was edited by hand`);
      return;
    case 'setTheme': case 'setPalette': {
      const colours = d.lockedTokens.filter((n) => !isFontLock(n));
      if (colours.length > 0) fail('locked', `tokens edited by hand: ${colours.join(', ')}`);
      return;
    }
    case 'setFont':
      if (d.lockedTokens.includes(fontLock(op.role))) fail('locked', `the ${op.role} font was chosen by hand`);
      return;
    default: {
      const field = touchedField(op);
      if (field === null || !('id' in op)) return;
      const hit = findNode(d, op.id);
      if (hit && isLocked(hit.node, field)) fail('locked', `${op.id}.${field} was edited by hand`);
    }
  }
}

function autoLock(d: Design, op: Operation): void {
  const names = op.op === 'setToken' ? [op.name] : op.op === 'setPalette' ? Object.keys(op.colors) : op.op === 'setFont' ? [fontLock(op.role)] : null;
  if (names) {
    for (const name of names) if (!d.lockedTokens.includes(name)) d.lockedTokens.push(name);
    return;
  }
  if (op.op === 'insert') { const added = findNode(d, op.node.id)?.node; if (added) added.mine = true; return; }
  if (op.op === 'setBackground' || op.op === 'setPage') {
    const page = findPage(d, op.pageId)?.page;
    if (!page) return;
    const [on, off]: [PageLock[], PageLock[]] = op.op === 'setBackground' ? [['background'], []] : [(['tokens', 'fonts'] as const).filter((k) => op[k]), (['tokens', 'fonts'] as const).filter((k) => op[k] === null)];
    const locked = [...new Set([...(page.locked ?? []).filter((k) => !off.includes(k)), ...on])];
    if (locked.length) page.locked = locked; else delete page.locked;
    return;
  }
  if (!['set', 'setRuns', 'blockItem', 'move', 'free', 'attach'].includes(op.op)) return;
  if (op.op === 'setRuns' && op.counted) return;
  const touched = touchedField(op);
  const hit = 'id' in op ? findNode(d, op.id) : null;
  if (!touched || !hit || isEditorField(touched)) return;
  const field = isPlacement(touched) ? 'position' : touched;
  const locked = hit.node.locked ?? [];
  if (!locked.includes(field)) hit.node.locked = [...locked, field];
}

// ---------- footer ----------

/**
 * Set the page's footerNote and redraw its footer row (brand left, note right, source line above when both). Returns the
 * id of a note part it removed, so the inverse can bring it back with the same id.
 */
function syncFooterNote(d: Design, page: Page, note: string | null, noteId?: string): string | null {
  if (note) page.footerNote = note; else delete page.footerNote;
  const root = page.root;
  const old = footerOf(root);
  const parts = footerParts(old);
  const like = parts.brand ?? parts.source;
  const next = note
    ? (parts.note ? { ...parts.note, runs: [{ text: note }] } : footerText(noteId ?? allocId(d, 'n'), FOOTER_NOTE_NAME, 'caption', note, like))
    : undefined;
  const footer = arrangeFooter(old?.id ?? allocId(d, 'n'), { ...parts, note: next });
  const rest = (root.children ?? []).filter((n) => n !== old);
  root.children = footer ? [...rest, footer] : rest;
  return !note && parts.note ? parts.note.id : null;
}

// ---------- helpers ----------

function need(d: Design, id: string): NodeHit {
  return findNode(d, id) ?? fail('missing', `node ${id} not found`);
}

function needPage(d: Design, pageId: string): { page: Page; index: number } {
  return findPage(d, pageId) ?? fail('missing', `page ${pageId} not found`);
}

function needContainer(d: Design, id: string): ElementNode {
  const { node } = need(d, id);
  if (!isElement(node)) fail('invalid', `${id} is a ${nodeKind(node)} node and cannot hold children`);
  const el = node as ElementNode;
  if (el.runs !== undefined) fail('invalid', `${id} holds text and cannot hold children`);
  el.children ??= [];
  return el;
}

/** Index to insert at: afterId null = first, a sibling id = after it, undefined = end. */
function insertIndex(parent: ElementNode, afterId: string | null | undefined): number {
  const kids = parent.children ?? [];
  if (afterId === undefined) return kids.length;
  if (afterId === null) return 0;
  const i = kids.findIndex((c) => c.id === afterId);
  if (i < 0) fail('missing', `${afterId} is not a child of ${parent.id}`);
  return i + 1;
}

function removeAt(hit: NodeHit): void {
  hit.parent!.children!.splice(hit.index, 1);
}

function expectGuard(op: { expect?: unknown }, current: unknown, what: string): void {
  if (has(op, 'expect') && !deepEqual(op.expect, current)) fail('conflict', `${what} changed since this edit`);
}

function dropMissingClaims(d: Design): Claim[] | null {
  const ids = new Set(allIds(d.pages));
  const before = d.claims;
  const after = before.filter((c) => ids.has(c.nodeId));
  if (after.length === before.length) return null;
  d.claims = after;
  return before;
}

function validateBlockData(node: BlockNode, opts: ApplyOptions): void {
  const msg = opts.validateBlock?.(node.block, node.data);
  if (msg) fail('invalid', msg);
}

/** What a part's own style says about its place: a free part stands on page coordinates, and its own style would win over them. */
const OWN_PLACE = ['position', 'left', 'top', 'right', 'bottom', 'width', 'margin', 'margin-left', 'margin-top', 'margin-right', 'margin-bottom'];

type Exec = { inverse: Operation[]; recorded: Operation };

// ---------- execute ----------

function execute(d: Design, op: Operation, opts: ApplyOptions): Exec {
  const done = (inverse: Operation[]): Exec => ({ inverse, recorded: op });
  switch (op.op) {
    case 'set': {
      const { node } = need(d, op.id);
      if (!isAllowedPath(node, op.path)) fail('invalid', `path "${op.path}" is not allowed on ${nodeKind(node)} node ${op.id}`);
      const segs = op.path.split('.');
      const old = clone(getAt(node, segs));
      expectGuard(op, old, `${op.id}.${op.path}`);
      setAt(node as unknown as Record<string, unknown>, segs, clone(op.value));
      if (op.value === undefined && segs.length === 2 && (segs[0] === 'style' || segs[0] === 'attrs')) {
        const container = (node as unknown as Record<string, Record<string, unknown> | undefined>)[segs[0]];
        if (container && Object.keys(container).length === 0) delete (node as unknown as Record<string, unknown>)[segs[0]];
      }
      if (nodeKind(node) === 'block' && segs[0] === 'data') validateBlockData(node as BlockNode, opts);
      return done([{ op: 'set', id: op.id, path: op.path, value: old, expect: clone(op.value) }]);
    }

    case 'setRuns': {
      const { node } = need(d, op.id);
      if (!isElement(node)) fail('invalid', `${op.id} is not a text element`);
      const el = node as ElementNode;
      if (el.children !== undefined) fail('invalid', `${op.id} has children; setRuns needs a text node`);
      expectGuard(op, el.runs, `${op.id}.runs`);
      const oldNode = clone(el);
      const oldRuns = clone(el.runs);
      el.runs = clone(op.runs);
      const oldClaims = clone(d.claims);
      let claimsChanged = false;
      for (const c of d.claims) {
        if (c.nodeId === op.id && c.status !== 'unchecked') {
          c.status = 'unchecked';
          delete c.reason;
          claimsChanged = true;
        }
      }
      const inverse: Operation[] = oldRuns === undefined
        ? [{ op: 'replace', id: op.id, node: oldNode }]
        : [{ op: 'setRuns', id: op.id, runs: oldRuns, expect: clone(op.runs) }];
      if (claimsChanged) inverse.push({ op: 'setClaims', claims: oldClaims });
      return done(inverse);
    }

    case 'insert': {
      const parent = needContainer(d, op.parentId);
      let index: number;
      if (op.afterId !== undefined) index = insertIndex(parent, op.afterId);
      else if (op.index !== undefined) index = Math.min(op.index, parent.children!.length);
      else index = parent.children!.length;
      parent.children!.splice(index, 0, clone(op.node));
      if (op.claims?.length) {
        const own = new Set(subtreeIds(op.node));
        if (op.claims.some((c) => !own.has(c.nodeId))) fail('invalid', 'a claim speaks of a part that is not in the new one');
        d.claims.push(...clone(op.claims));
      }
      return done([{ op: 'delete', id: op.node.id }]);
    }

    case 'delete': {
      const hit = need(d, op.id);
      if (!hit.parent) fail('invalid', `${op.id} is the page root and cannot be deleted`);
      const ids = new Set(subtreeIds(hit.node));
      // Spacers elsewhere that hold a place for a node in this subtree go too.
      const spacers: { parentId: string; afterId: string | null; node: SpacerNode }[] = [];
      for (;;) {
        let found: NodeHit | null = null;
        walk(d, (n, ctx) => {
          if (!found && (n as SpacerNode).type === 'spacer' && ids.has((n as SpacerNode).forId) && !ids.has(n.id)) found = { node: n, ...ctx };
        });
        if (!found) break;
        const f = found as NodeHit;
        spacers.push({ parentId: f.parent!.id, afterId: prevSiblingId(f.parent!, f.index), node: clone(f.node as SpacerNode) });
        removeAt(f);
      }
      const at = need(d, op.id);
      const placed = { parentId: at.parent!.id, afterId: prevSiblingId(at.parent!, at.index) };
      const oldNode = clone(at.node);
      removeAt(at);
      const oldClaims = clone(d.claims);
      d.claims = d.claims.filter((c) => !ids.has(c.nodeId));
      const inverse: Operation[] = [{ op: 'insert', parentId: placed.parentId, afterId: placed.afterId, node: oldNode }];
      for (const s of [...spacers].reverse()) inverse.push({ op: 'insert', parentId: s.parentId, afterId: s.afterId, node: s.node });
      if (d.claims.length !== oldClaims.length) inverse.push({ op: 'setClaims', claims: oldClaims });
      return done(inverse);
    }

    case 'move': {
      const hit = need(d, op.id);
      if (!hit.parent) fail('invalid', `${op.id} is the page root and cannot move`);
      if (op.afterId === op.id) fail('invalid', `${op.id} cannot be placed after itself`);
      const target = needContainer(d, op.parentId);
      if (isInSubtree(hit.node, op.parentId)) fail('invalid', `${op.id} cannot move inside itself`);
      const back = { parentId: hit.parent!.id, afterId: prevSiblingId(hit.parent!, hit.index) };
      removeAt(hit);
      target.children!.splice(insertIndex(target, op.afterId), 0, hit.node);
      return done([{ op: 'move', id: op.id, parentId: back.parentId, afterId: back.afterId }]);
    }

    case 'free': {
      const hit = need(d, op.id);
      if (!hit.parent) fail('invalid', `${op.id} is the page root and cannot be freed`);
      const node = hit.node;
      if (node.position) fail('invalid', `${op.id} is already free`);
      const home = op.home ?? { parentId: hit.parent!.id, afterId: prevSiblingId(hit.parent!, hit.index) };
      if (op.spacer) {
        const spacer: SpacerNode = { id: op.spacerId ?? allocId(d, 'n'), type: 'spacer', forId: op.id, w: op.spacer.w, h: op.spacer.h };
        hit.parent!.children![hit.index] = spacer;
      } else {
        removeAt(hit);
      }
      if (op.at) {
        const parent = needContainer(d, op.at.parentId);
        parent.children!.splice(insertIndex(parent, op.at.afterId), 0, node);
      } else {
        const root = hit.page.root;
        root.children ??= [];
        root.children.push(node);
      }
      node.position = { ...clone(op.position), home: clone(home) };
      const added: string[] = [];
      const dropped: [string, string][] = [];
      if (isElement(node)) {
        for (const k of op.position.h === undefined ? OWN_PLACE : [...OWN_PLACE, 'height']) {
          const old = node.style?.[k];
          if (old === undefined) continue;
          dropped.push([k, old]);
          delete node.style![k];
        }
        for (const [k, v] of Object.entries(op.inherited)) {
          if (node.style?.[k] === undefined) {
            node.style = { ...(node.style ?? {}), [k]: v };
            added.push(k);
          }
        }
      }
      return done([
        { op: 'attach', id: op.id },
        ...added.map((k): Operation => ({ op: 'set', id: op.id, path: `style.${k}`, value: undefined })),
        ...dropped.map(([k, value]): Operation => ({ op: 'set', id: op.id, path: `style.${k}`, value })),
      ]);
    }

    case 'attach': {
      const hit = need(d, op.id);
      const node = hit.node;
      const pos = node.position ?? fail('invalid', `${op.id} is not free`);
      if (!hit.parent) fail('invalid', `${op.id} is a page root`);
      const at = { parentId: hit.parent!.id, afterId: prevSiblingId(hit.parent!, hit.index) };
      const { home, ...xy } = pos;
      let spacer: NodeHit | null = null;
      walk(d, (n, ctx) => {
        if (!spacer && (n as SpacerNode).type === 'spacer' && (n as SpacerNode).forId === op.id) spacer = { node: n, ...ctx };
      });
      let inverseSpacer: { w: number; h: number } | null = null;
      let spacerId: string | undefined;
      if (spacer) {
        const s = (spacer as NodeHit).node as SpacerNode;
        inverseSpacer = { w: s.w, h: s.h };
        spacerId = s.id;
        removeAt(hit);
        const sh = need(d, s.id);
        sh.parent!.children![sh.index] = node;
      } else {
        const parent = findNode(d, home.parentId) ? needContainer(d, home.parentId) : fail('missing', `home ${home.parentId} of ${op.id} not found`);
        removeAt(hit);
        const kids = parent.children!;
        const i = home.afterId === null ? 0 : kids.findIndex((c) => c.id === home.afterId) + 1 || kids.length;
        kids.splice(i, 0, node);
      }
      delete node.position;
      const inverse: Operation = {
        op: 'free', id: op.id, position: clone(xy), spacer: inverseSpacer, inherited: {}, home: clone(home), at,
        ...(spacerId ? { spacerId } : {}),
      };
      return done([inverse]);
    }

    case 'scale': {
      const hit = need(d, op.id);
      if (!hit.parent) fail('invalid', `${op.id} is the page root and cannot be scaled`);
      const problem = scaleProblem(hit.node) ?? (isElement(hit.parent!) && isSvgTag(hit.parent!.tag) ? `${op.id} is inside a drawing` : null);
      if (problem) fail('invalid', problem);
      const old = clone(hit.node);
      hit.parent!.children![hit.index] = scaleNode(hit.node, op.by);
      return done([{ op: 'replace', id: op.id, node: old }]);
    }

    case 'replace': {
      const hit = need(d, op.id);
      const old = clone(hit.node);
      if (hit.parent) hit.parent.children![hit.index] = clone(op.node);
      else {
        if (!isElement(op.node)) fail('invalid', 'a page root must be an element');
        hit.page.root = clone(op.node) as ElementNode;
      }
      const oldClaims = dropMissingClaims(d);
      const inverse: Operation[] = [{ op: 'replace', id: op.node.id, node: old }];
      if (oldClaims) inverse.push({ op: 'setClaims', claims: oldClaims });
      return done(inverse);
    }

    case 'setToken': {
      if (!has(d.tokens, op.name)) fail('invalid', `unknown token "${op.name}"`);
      expectGuard(op, d.tokens[op.name], `token ${op.name}`);
      const changes: [string, Hex][] = [[op.name, op.value]];
      if (op.deriveVariants !== false) {
        if (has(d.tokens, `${op.name}-dark`)) changes.push([`${op.name}-dark`, mix(op.value, '#000000', 0.25)]);
        if (has(d.tokens, `${op.name}-light`)) changes.push([`${op.name}-light`, mix(op.value, '#FFFFFF', 0.6)]);
      }
      const inverse: Operation[] = changes.map(([name, value], i) => ({
        op: 'setToken', name, value: d.tokens[name]!, deriveVariants: false, ...(i === 0 ? { expect: value } : {}),
      }));
      for (const [name, value] of changes) d.tokens[name] = value;
      return done(inverse);
    }

    case 'setTheme': {
      const inverse: Operation = { op: 'setTheme', theme: d.theme, tokens: clone(d.tokens) };
      d.theme = op.theme;
      d.tokens = clone(op.tokens);
      return done([inverse]);
    }

    case 'setPalette': {
      const problem = paletteProblem(op.colors);
      if (problem) fail('invalid', problem);
      const inverse: Operation = { op: 'setTheme', theme: d.theme, tokens: clone(d.tokens) };
      d.theme = op.palette;
      // Colours a palette does not know (a brand's own extra ones) stay.
      d.tokens = { ...d.tokens, ...paletteTokens(op.colors) };
      return done([inverse]);
    }

    case 'setFont': {
      const problem = op.font && fontProblem(op.font);
      if (problem) fail('invalid', problem);
      const inverse: Operation = { op: 'setFont', role: op.role, font: clone(d.fonts?.[op.role]) ?? null };
      const { [op.role]: _old, ...rest } = d.fonts ?? {};
      const fonts = op.font ? { ...rest, [op.role]: clone(op.font) } : rest;
      if (Object.keys(fonts).length) d.fonts = fonts;
      else delete d.fonts;
      return done([inverse]);
    }

    case 'lock': case 'unlock': {
      const { node } = need(d, op.id);
      const locked = node.locked ?? [];
      if (op.op === 'lock') {
        const added = op.fields.filter((f, i) => !locked.includes(f) && op.fields.indexOf(f) === i);
        if (added.length) node.locked = [...locked, ...added];
        return done(added.length ? [{ op: 'unlock', id: op.id, fields: added }] : []);
      }
      const removed = locked.filter((f) => op.fields.includes(f));
      const rest = locked.filter((f) => !op.fields.includes(f));
      if (rest.length) node.locked = rest;
      else delete node.locked;
      return done(removed.length ? [{ op: 'lock', id: op.id, fields: removed }] : []);
    }

    case 'addPage': {
      if (d.format.kind === 'single') fail('invalid', 'a single design has exactly 1 page');
      if (d.pages.length >= MAX_PAGES) fail('invalid', `a carousel has at most ${MAX_PAGES} pages`);
      const index = op.afterId === null ? 0 : needPage(d, op.afterId).index + 1;
      d.pages.splice(index, 0, clone(op.page));
      return done([{ op: 'deletePage', pageId: op.page.id }]);
    }

    case 'duplicatePage': {
      const { page, index } = needPage(d, op.pageId);
      if (d.format.kind === 'single') fail('invalid', 'a single design has exactly 1 page');
      if (d.pages.length >= MAX_PAGES) fail('invalid', `a carousel has at most ${MAX_PAGES} pages`);
      const { page: copy, ids } = copyPage(page, op.as ?? allocId(d, 'p'), op.as ? undefined : (kind) => allocId(d, kind));
      if (op.as && allIds(d.pages).includes(op.as)) fail('invalid', `duplicate id "${op.as}"`);
      d.claims.push(...d.claims.filter((c) => ids.has(c.nodeId)).map((c) => ({ ...clone(c), nodeId: ids.get(c.nodeId)! })));
      d.pages.splice(index + 1, 0, copy);
      return done([{ op: 'deletePage', pageId: copy.id }]);
    }

    case 'deletePage': {
      const { page, index } = needPage(d, op.pageId);
      if (d.pages.length === 1) fail('invalid', 'cannot delete the last page');
      const ids = new Set(subtreeIds(page.root));
      const oldClaims = clone(d.claims);
      d.pages.splice(index, 1);
      d.claims = d.claims.filter((c) => !ids.has(c.nodeId));
      const inverse: Operation[] = [{ op: 'addPage', afterId: index > 0 ? d.pages[index - 1]!.id : null, page: clone(page) }];
      if (d.claims.length !== oldClaims.length) inverse.push({ op: 'setClaims', claims: oldClaims });
      return done(inverse);
    }

    case 'movePage': {
      const { page, index } = needPage(d, op.pageId);
      if (op.afterId === op.pageId) fail('invalid', `${op.pageId} cannot be placed after itself`);
      const back = index > 0 ? d.pages[index - 1]!.id : null;
      d.pages.splice(index, 1);
      const to = op.afterId === null ? 0 : (findPage(d, op.afterId) ?? fail('missing', `page ${op.afterId} not found`)).index + 1;
      d.pages.splice(to, 0, page);
      return done([{ op: 'movePage', pageId: op.pageId, afterId: back }]);
    }

    case 'setBackground': {
      const { page } = needPage(d, op.pageId);
      const old = clone(page.background);
      page.background = clone(op.layers);
      return done([{ op: 'setBackground', pageId: op.pageId, layers: old }]);
    }

    case 'setPage': {
      const { page } = needPage(d, op.pageId);
      const inverse: Extract<Operation, { op: 'setPage' }> = { op: 'setPage', pageId: op.pageId };
      for (const key of ['role', 'textTone'] as const) {
        if (!has(op, key)) continue;
        (inverse as Record<string, unknown>)[key] = page[key] ?? null;
        const value = op[key];
        if (value === null || value === undefined) delete page[key];
        else (page as Record<string, unknown>)[key] = value;
      }
      if (has(op, 'footerNote')) {
        inverse.footerNote = page.footerNote ?? null;
        const removed = syncFooterNote(d, page, op.footerNote ?? null, op.noteId);
        if (removed) inverse.noteId = removed;
      }
      for (const key of ['tokens', 'fonts', 'locked'] as const) {
        if (!has(op, key)) continue;
        (inverse as Record<string, unknown>)[key] = clone(page[key]) ?? null;
        const value = op[key];
        if (value) (page as Record<string, unknown>)[key] = clone(value);
        else delete page[key];
      }
      return done([inverse]);
    }

    case 'connect': {
      const inverse: Operation[] = [];
      for (const page of [...d.pages]) for (const one of connectOps(d, page)) inverse.unshift(...execute(d, one, opts).inverse.map((x) => (x.op === 'setRuns' ? { ...x, counted: true as const } : x)));
      return done(inverse);
    }

    case 'setFormat': {
      if (op.kind === 'single' && d.pages.length > 1) fail('invalid', `a single design has exactly 1 page; this one has ${d.pages.length}`);
      const old = d.format.kind;
      d.format = { ...d.format, kind: op.kind };
      return done([{ op: 'setFormat', kind: old }]);
    }

    case 'blockItem':
      return blockItem(d, op, opts);

    case 'setClaims': {
      const old = clone(d.claims);
      d.claims = clone(op.claims);
      return done([{ op: 'setClaims', claims: old }]);
    }
  }
}

function blockItem(d: Design, op: Extract<Operation, { op: 'blockItem' }>, opts: ApplyOptions): Exec {
  const { node } = need(d, op.id);
  if (nodeKind(node) !== 'block') fail('invalid', `${op.id} is not a smart block`);
  const block = node as BlockNode;
  const path = op.path ?? 'items';
  const list = getAt(block.data, path.split('.'));
  if (!Array.isArray(list)) fail('invalid', `data.${path} is not a list`);
  const items = list as { id?: unknown }[];
  const indexOf = (id: string) => items.findIndex((it) => it && it.id === id);
  const prevOf = (i: number) => (i > 0 ? String(items[i - 1]!.id) : null);
  const at = (afterId: string | null | undefined) => {
    if (afterId === undefined) return items.length;
    if (afterId === null) return 0;
    const i = indexOf(afterId);
    if (i < 0) fail('missing', `item ${afterId} not found in data.${path}`);
    return i + 1;
  };
  let recorded: Operation = op;
  let inverse: Operation[];

  if (op.action === 'add') {
    if (!op.item) fail('invalid', 'blockItem add needs an item');
    const id = typeof op.item!.id === 'string' ? (op.item!.id as string) : allocId(d, 'i');
    const item = { ...clone(op.item!), id };
    items.splice(at(op.afterId), 0, item);
    recorded = { ...op, item };
    inverse = [{ op: 'blockItem', id: op.id, path, action: 'remove', itemId: id }];
  } else {
    if (!op.itemId) fail('invalid', `blockItem ${op.action} needs an itemId`);
    const i = indexOf(op.itemId!);
    if (i < 0) fail('missing', `item ${op.itemId} not found in data.${path}`);
    const back = prevOf(i);
    const [item] = items.splice(i, 1);
    if (op.action === 'remove') {
      inverse = [{ op: 'blockItem', id: op.id, path, action: 'add', item: clone(item) as Record<string, unknown>, afterId: back }];
    } else {
      if (op.afterId === undefined) fail('invalid', 'blockItem move needs an afterId');
      if (op.afterId === op.itemId) fail('invalid', 'an item cannot be placed after itself');
      items.splice(at(op.afterId), 0, item!);
      inverse = [{ op: 'blockItem', id: op.id, path, action: 'move', itemId: op.itemId!, afterId: back }];
    }
  }
  validateBlockData(block, opts);
  return { inverse, recorded };
}
