import type { Design, Node, Operation, SkippedOp } from '@vb/schema';
import { findNode, findPage } from './tree.ts';

const nameOf = (n: Node): string => n.name ?? (n.role ? n.role.charAt(0).toUpperCase() + n.role.slice(1) : n.id);
const partName = (design: Design, id: string): string => {
  const hit = findNode(design, id);
  return hit ? nameOf(hit.node) : `part ${id}`;
};
const pageName = (design: Design, pageId: string): string => {
  const p = findPage(design, pageId);
  return p ? `page ${p.index + 1}` : `page ${pageId}`;
};
const field = (path: string) => path.split('.').pop() ?? path;
const short = (s: string, n = 60) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const show = (v: unknown) => short(typeof v === 'string' ? v : JSON.stringify(v));

/** A move offset (style shift from the part's place in the layout) in words: 'Shifted Key 24px left of its place'. */
function describeMove(name: string, value: unknown): string {
  const v = (value ?? {}) as { x?: number; y?: number };
  const x = Math.round(v.x ?? 0), y = Math.round(v.y ?? 0);
  if (!x && !y) return `Put ${name} back in its place`;
  const parts = [x ? `${Math.abs(x)}px ${x < 0 ? 'left' : 'right'}` : '', y ? `${Math.abs(y)}px ${y < 0 ? 'up' : 'down'}` : ''].filter(Boolean);
  return `Shifted ${name} ${parts.join(' and ')} ${y ? 'from' : 'of'} its place`;
}

const SWITCHES: Record<string, [string, string]> = { hidden: ['Hid', 'Showed'], pinned: ['Locked', 'Unlocked'], group: ['Grouped', 'Ungrouped'], link: ['Linked', 'Unlinked'] };

/** One plain line per operation, naming the part: 'Set Headline font-size to 96px'. */
export function describeOp(op: Operation, design: Design): string {
  switch (op.op) {
    case 'set': {
      if (op.path === 'move') return describeMove(partName(design, op.id), op.value);
      const [on, off] = SWITCHES[op.path] ?? [];
      if (on) return `${op.value === undefined ? off : on} ${partName(design, op.id)}`;
      return op.value === undefined ? `Removed ${partName(design, op.id)} ${field(op.path)}` : `Set ${partName(design, op.id)} ${field(op.path)} to ${show(op.value)}`;
    }
    case 'setRuns': return `Changed ${partName(design, op.id)} text to "${short(op.runs.map((r) => r.text).join(''))}"`;
    case 'insert': return `Added ${nameOf(op.node)} to ${partName(design, op.parentId)}`;
    case 'delete': return `Deleted ${partName(design, op.id)}`;
    case 'move': return `Moved ${partName(design, op.id)} in ${partName(design, op.parentId)}`;
    case 'free': return `Moved ${partName(design, op.id)} freely to ${Math.round(op.position.x)}, ${Math.round(op.position.y)}`;
    case 'attach': return `Put ${partName(design, op.id)} back in the layout`;
    case 'scale': return `Scaled ${partName(design, op.id)} to ${Math.round(op.by * 100)}%`;
    case 'replace': return `Replaced ${partName(design, op.id)}`;
    case 'setToken': return `Set colour ${op.name} to ${op.value}`;
    case 'setTheme': return `Switched the theme to ${op.theme}`;
    case 'setPalette': return `Switched the colours to ${op.palette}`;
    case 'setFont': return op.font ? `Set the ${op.role} font to ${op.font.family} ${op.font.weight}` : `Put the ${op.role} font back to its default`;
    case 'lock': return `Locked ${partName(design, op.id)} ${op.fields.join(', ')}`;
    case 'unlock': return `Unlocked ${partName(design, op.id)} ${op.fields.join(', ')}`;
    case 'addPage': return 'Added a page';
    case 'duplicatePage': return `Duplicated ${pageName(design, op.pageId)}`;
    case 'deletePage': return `Deleted ${pageName(design, op.pageId)}`;
    case 'movePage': return `Moved ${pageName(design, op.pageId)}`;
    case 'setBackground': return `Changed the background of ${pageName(design, op.pageId)}`;
    case 'connect': return 'Connected fixed colours with the palette';
    case 'setPage':
      if (op.tokens !== undefined) return `Changed the colours of ${pageName(design, op.pageId)}`;
      if (op.fonts !== undefined) return `Changed the fonts of ${pageName(design, op.pageId)}`;
      if (op.footerNote !== undefined && op.role === undefined && op.textTone === undefined) {
        return op.footerNote ? `Set the footer note of ${pageName(design, op.pageId)} to "${op.footerNote}"` : `Removed the footer note of ${pageName(design, op.pageId)}`;
      }
      return `Changed the settings of ${pageName(design, op.pageId)}`;
    case 'setFormat': return `Changed the format to ${op.kind}`;
    case 'blockItem': return `${op.action === 'add' ? 'Added' : op.action === 'remove' ? 'Removed' : 'Moved'} an item in ${partName(design, op.id)}`;
    case 'setClaims': return 'Updated the claims';
  }
}

/** Why an operation was skipped, for the change card: 'Skipped: Headline text is hand-edited (locked)'. */
/** A validation message without its schema path, in plain words. */
function plainReason(message: string): string {
  const m = message.replace(/^[\w.]+: /, '');
  return m === 'Invalid input' ? 'that value is not allowed here' : m;
}

export function describeSkipped(s: SkippedOp, design: Design): string {
  const op = s.op;
  const id = 'id' in op ? op.id : null;
  switch (s.reason) {
    case 'locked':
      if (op.op === 'setRuns') return `Skipped: ${partName(design, op.id)} text is hand-edited (locked)`;
      if (op.op === 'set') return `Skipped: ${partName(design, op.id)} ${field(op.path)} is hand-edited (locked)`;
      if (op.op === 'setToken') return `Skipped: colour ${op.name} is hand-edited (locked)`;
      if (op.op === 'setFont') return `Skipped: the ${op.role} font is hand-picked (locked)`;
      if (op.op === 'setTheme' || op.op === 'setPalette') return 'Skipped: some colours are hand-edited (locked)';
      if (id) return `Skipped: ${partName(design, id)} has hand-edited parts (locked)`;
      return `Skipped: ${describeOp(op, design)} touches hand-edited parts (locked)`;
    case 'missing':
      return id && !findNode(design, id) ? `Skipped: part ${id} does not exist` : `Skipped: ${describeOp(op, design)} (${s.message})`;
    case 'invalid':
      return `Skipped: ${describeOp(op, design)} (${plainReason(s.message)})`;
    case 'conflict':
      return `Skipped: ${id ? partName(design, id) : describeOp(op, design)} changed meanwhile`;
  }
}
