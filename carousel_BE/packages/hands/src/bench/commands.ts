import type { Asset, Design, Filling, Operation, OwnBrand, SkippedOp } from '@vb/schema';
import type { Spot } from '@vb/ops';
import type { Edge } from '../align.ts';
import type { Form, Shown, Sign } from '../brand.ts';
import type { LayerStep } from '../layers.ts';
import type { ShapeKind, TextKind } from '../parts.ts';
import type { Lines } from '../stage.ts';

/**
 * The hand tools as commands, for whoever has no canvas: the agent. The server draws the slides in its own browser and runs the
 * commands there with the code of the editor (./browser.ts), so a wish in the chat gives what the same click gives.
 */

/** Stands for the parts the last command made. */
export const NEW = '$new';
/** `pageId`: the slide it begins on; a command about parts goes to theirs. */
export type HandCommand = { pageId: string } & (
  | { do: 'decoration'; slug: string; everywhere: boolean }
  | { do: 'text'; kind: TextKind; words: string } | { do: 'shape'; kind: ShapeKind } | { do: 'icon'; icon: string } | { do: 'picture'; asset: string } | { do: 'emoji'; emoji: string }
  | { do: 'place'; ids: string[]; x?: number; y?: number } | { do: 'spot'; ids: string[]; spot: Spot }
  | { do: 'size'; ids: string[]; w?: number; h?: number } | { do: 'scale'; ids: string[]; by: number } | { do: 'turn'; ids: string[]; angle: number; /** So much more than it is turned now. */ more?: boolean }
  | { do: 'align'; ids: string[]; edge: Edge; toSlide?: boolean } | { do: 'spread'; ids: string[]; axis: 'x' | 'y' }
  | { do: 'layer'; ids: string[]; step: LayerStep }
  | { do: 'group' | 'ungroup' | 'hide' | 'show' | 'lock' | 'duplicate' | 'back_to_place' | 'mirror' | 'pair'; ids: string[] }
  | { do: 'slides'; ids: string[]; pageIds: string[] } | { do: 'over'; ids: string[]; on: boolean }
  | { do: 'fill'; ids: string[]; filling: Filling | null } | { do: 'paint'; ids: string[]; color: string } | { do: 'strength'; ids: string[]; opacity: number }
  | { do: 'style'; ids: string[]; from: string } | { do: 'replace'; ids: string[]; asset: string }
  | { do: 'brand' } | { do: 'who'; pageIds: string[]; what: Shown } | { do: 'sign'; sign: Sign; pageIds: string[]; on: boolean } | { do: 'form'; form: Form }
);

export type BenchInput = {
  design: Design; commands: HandCommand[];
  /** The user asked for it in so many words: also what they edited by hand may change. */
  asked: boolean;
  /** Linked parts change on this slide only. */
  here: boolean;
  sheet: Lines | null; signed: { name: string; handle: string } | null; assets: Record<string, Asset>; kit: OwnBrand | null; pictures: Partial<Record<'photo' | 'logo', Asset>>;
  /** What the slides are drawn with. */
  draw: { brand: unknown; icons: Record<string, string>; urls: Record<string, string>; filesBaseUrl: string };
};
export type BenchStep = { made: string[]; changed: boolean; notices: string[] };
export type BenchOutput = { steps: BenchStep[]; ops: Operation[]; opened: string[]; skipped: SkippedOp[] };
