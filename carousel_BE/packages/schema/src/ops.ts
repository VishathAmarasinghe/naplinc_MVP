import { z } from 'zod';
import {
  BackgroundLayerSchema, ClaimSchema, HexSchema, NodeSchema, PageSchema, RunSchema,
  type BackgroundLayer, type Claim, type Node, type Page, type Run,
} from './design.ts';
import { PAGE_LOCKS, type PageLock } from './design.ts';
import type { Hex } from './color.ts';
import { DesignFontsSchema, FONT_ROLES, FontChoiceSchema, type DesignFonts, type FontChoice, type FontRole } from './fonts.ts';
import { PaletteColorsSchema, type PaletteColors } from './palettes.ts';
import { FOOTER_NOTE_MAX_CHARS } from './constants.ts';

const Id = z.string().min(1);
const AfterId = Id.nullable();
const Fields = z.array(z.string().min(1)).min(1);

const FreePosition = z.object({
  x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive().optional(), z: z.number().int(),
}).strict();
const Placement = z.object({ parentId: Id, afterId: AfterId }).strict();

/**
 * Operation schemas. Fields marked "inverse" exist so that every op has an exact inverse;
 * the canvas and agent do not need to send them.
 */
const SetOp = z.object({ op: z.literal('set'), id: Id, path: z.string().min(1), value: z.unknown(), expect: z.unknown() }).strict();
const SetRunsOp = z.object({
  op: z.literal('setRuns'), id: Id, runs: z.array(RunSchema), expect: z.array(RunSchema).optional(),
  /** Written by code: a page or step number it counted, or the user's name from their brand. No hand edit, so it locks nothing. */
  counted: z.literal(true).optional(),
}).strict();
const InsertOp = z.object({
  op: z.literal('insert'), parentId: Id, index: z.number().int().min(0).optional(), afterId: AfterId.optional(), node: NodeSchema,
  /** What the words in the new part claim, for a copy of a part whose claims were checked. */
  claims: z.array(ClaimSchema).optional(),
}).strict();
const DeleteOp = z.object({ op: z.literal('delete'), id: Id }).strict();
const MoveOp = z.object({ op: z.literal('move'), id: Id, parentId: Id, afterId: AfterId }).strict();
const FreeOp = z.object({
  op: z.literal('free'), id: Id, position: FreePosition,
  spacer: z.object({ w: z.number().min(0), h: z.number().min(0) }).strict().nullable(),
  inherited: z.record(z.string()),
  spacerId: Id.optional(),          // inverse: reuse the spacer id
  home: Placement.optional(),       // inverse: restore the exact home
  at: Placement.optional(),         // inverse: where the free node sits (default: last child of the page root)
}).strict();
const AttachOp = z.object({ op: z.literal('attach'), id: Id }).strict();
/** One part with everything in it, larger or smaller: type, spacing, corners, lines, pictures and icons together. */
const ScaleOp = z.object({ op: z.literal('scale'), id: Id, by: z.number().min(0.01).max(100) }).strict();
const ReplaceOp = z.object({ op: z.literal('replace'), id: Id, node: NodeSchema }).strict();
const SetTokenOp = z.object({
  op: z.literal('setToken'), name: z.string().min(1), value: HexSchema, expect: HexSchema.optional(), deriveVariants: z.boolean().optional(),
}).strict();
const SetThemeOp = z.object({ op: z.literal('setTheme'), theme: z.string().min(1), tokens: z.record(HexSchema) }).strict();
/** All colours at once from the 3 or 4 main ones. */
const SetPaletteOp = z.object({ op: z.literal('setPalette'), palette: z.string().min(1), colors: PaletteColorsSchema }).strict();
/** The font of one job, on every page; null goes back to the fallback. */
const SetFontOp = z.object({ op: z.literal('setFont'), role: z.enum(FONT_ROLES), font: FontChoiceSchema.nullable() }).strict();
const LockOp = z.object({ op: z.literal('lock'), id: Id, fields: Fields }).strict();
const UnlockOp = z.object({ op: z.literal('unlock'), id: Id, fields: Fields }).strict();
const AddPageOp = z.object({ op: z.literal('addPage'), afterId: AfterId, page: PageSchema }).strict();
const DuplicatePageOp = z.object({
  op: z.literal('duplicatePage'), pageId: Id,
  /** The id of the copy; its parts are named after it. Ops of the same batch can then speak of them, also when the batch is put on a newer design. */
  as: z.string().regex(/^p[a-z0-9]*[a-z][a-z0-9]*$/).max(40).optional(),
}).strict();
const DeletePageOp = z.object({ op: z.literal('deletePage'), pageId: Id }).strict();
const MovePageOp = z.object({ op: z.literal('movePage'), pageId: Id, afterId: AfterId }).strict();
const SetBackgroundOp = z.object({ op: z.literal('setBackground'), pageId: Id, layers: z.array(BackgroundLayerSchema) }).strict();
const SetPageOp = z.object({
  op: z.literal('setPage'), pageId: Id,
  role: z.enum(['cover', 'content', 'closing']).nullable().optional(),   // null removes
  textTone: z.enum(['auto', 'light', 'dark']).nullable().optional(),     // null removes
  footerNote: z.string().min(1).max(FOOTER_NOTE_MAX_CHARS).nullable().optional(), // null removes; the footer is redrawn
  noteId: Id.optional(),            // inverse: reuse the footer note's id
  tokens: z.record(HexSchema).nullable().optional(),       // colours only this slide has; null removes
  fonts: DesignFontsSchema.nullable().optional(),          // fonts only this slide has; null removes
  locked: z.array(z.enum(PAGE_LOCKS)).nullable().optional(), // what an agent leaves as it is; null opens all
}).strict();
/**
 * Writes the names of palette colours and fonts where a slide has their fixed values (`#5B4BDB` that is the accent), so that
 * the slide follows when they change. Nothing looks different after it. It is no hand edit and locks nothing.
 */
const ConnectOp = z.object({ op: z.literal('connect') }).strict();
const SetFormatOp = z.object({ op: z.literal('setFormat'), kind: z.enum(['single', 'carousel']) }).strict();
const BlockItemOp = z.object({
  op: z.literal('blockItem'), id: Id,
  path: z.string().regex(/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/).optional(),
  action: z.enum(['add', 'remove', 'move']),
  itemId: Id.optional(),
  item: z.record(z.unknown()).optional(),
  afterId: AfterId.optional(),
}).strict();
const SetClaimsOp = z.object({ op: z.literal('setClaims'), claims: z.array(ClaimSchema) }).strict();

export const OperationSchema = z.discriminatedUnion('op', [
  SetOp, SetRunsOp, InsertOp, DeleteOp, MoveOp, FreeOp, AttachOp, ScaleOp, ReplaceOp, SetTokenOp, SetThemeOp, SetPaletteOp, SetFontOp, LockOp, UnlockOp,
  AddPageOp, DuplicatePageOp, DeletePageOp, MovePageOp, SetBackgroundOp, SetPageOp, SetFormatOp, BlockItemOp, SetClaimsOp, ConnectOp,
]);

type Placed = { parentId: string; afterId: string | null };

/** Hand-written so recursive Node/Page types stay readable. Matches OperationSchema. */
export type Operation =
  | { op: 'set'; id: string; path: string; value?: unknown; expect?: unknown }
  | { op: 'setRuns'; id: string; runs: Run[]; expect?: Run[]; counted?: true }
  | { op: 'insert'; parentId: string; index?: number; afterId?: string | null; node: Node; claims?: Claim[] }
  | { op: 'delete'; id: string }
  | { op: 'move'; id: string; parentId: string; afterId: string | null }
  | {
    op: 'free'; id: string; position: { x: number; y: number; w: number; h?: number; z: number };
    spacer: { w: number; h: number } | null; inherited: Record<string, string>;
    spacerId?: string; home?: Placed; at?: Placed;
  }
  | { op: 'attach'; id: string }
  | { op: 'scale'; id: string; by: number }
  | { op: 'replace'; id: string; node: Node }
  | { op: 'setToken'; name: string; value: Hex; expect?: Hex; deriveVariants?: boolean }
  | { op: 'setTheme'; theme: string; tokens: Record<string, Hex> }
  | { op: 'setPalette'; palette: string; colors: PaletteColors }
  | { op: 'setFont'; role: FontRole; font: FontChoice | null }
  | { op: 'lock'; id: string; fields: string[] }
  | { op: 'unlock'; id: string; fields: string[] }
  | { op: 'addPage'; afterId: string | null; page: Page }
  | { op: 'duplicatePage'; pageId: string; as?: string }
  | { op: 'deletePage'; pageId: string }
  | { op: 'movePage'; pageId: string; afterId: string | null }
  | { op: 'setBackground'; pageId: string; layers: BackgroundLayer[] }
  | {
    op: 'setPage'; pageId: string; role?: 'cover' | 'content' | 'closing' | null; textTone?: 'auto' | 'light' | 'dark' | null;
    footerNote?: string | null; noteId?: string; tokens?: Record<string, Hex> | null; fonts?: DesignFonts | null; locked?: PageLock[] | null;
  }
  | { op: 'connect' }
  | { op: 'setFormat'; kind: 'single' | 'carousel' }
  | { op: 'blockItem'; id: string; path?: string; action: 'add' | 'remove' | 'move'; itemId?: string; item?: Record<string, unknown>; afterId?: string | null }
  | { op: 'setClaims'; claims: Claim[] };

export type OperationKind = Operation['op'];

export const OpBatchSchema = z.object({
  baseVersion: z.number().int().min(0),
  author: z.enum(['user', 'agent']),
  ops: z.array(z.unknown()).min(1),       // each op is validated by apply, so one bad op is reported, not the whole body
  label: z.string().max(200).optional(),
  /** Made by the sender. A batch sent again after a lost answer has the same one and is not applied twice. */
  batchId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
}).strict();
export type OpBatch = { baseVersion: number; author: 'user' | 'agent'; ops: Operation[]; label?: string; batchId?: string };

export type SkipReason = 'locked' | 'missing' | 'invalid' | 'conflict';
export type SkippedOp = { op: Operation; reason: SkipReason; message: string };
export type OpResult = { version: number; applied: Operation[]; skipped: SkippedOp[]; entryId: string | null };
export type OpsLogEntry = {
  id: string; version: number; baseVersion: number; author: 'user' | 'agent'; at: string; label?: string; batchId?: string;
  ops: Operation[]; applied: Operation[]; skipped: SkippedOp[]; inverse: Operation[];
};
