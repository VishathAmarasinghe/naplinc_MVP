import type { z } from 'zod';
import type { CheckItem, LookChoices, RunEvent, SkippedOp } from '@vb/schema';
import type { Draft } from '../edit/draft.ts';
import type { RunBudget } from '../models/budget.ts';
import type { ImagePart } from '../models/messages.ts';
import type { Runtime } from '../runtime.ts';

export interface EventSink { emit(e: RunEvent): void }

export type AgentToolName = 'read_design' | 'read_part' | 'check_layout' | 'screenshot' | 'apply_edit' | 'undo_last_version' | 'load_skill' | 'generate' | 'restyle' | 'edit_slides' | 'draw_slide' | 'write_post_text' | 'export';

/** What every tool can see and change during one chat message. */
export type LoopState = {
  rt: Runtime; projectId: string; runId: string; message: string;
  /** Platform slug for a new design; default linkedin. */
  platform?: string;
  /** For a new carousel (see ChatInput). */
  files?: string[]; slides?: number; research?: 'auto' | 'off'; look?: LookChoices;
  draft: Draft; sink: EventSink; budget: RunBudget; screenshots: number; skipped: SkippedOp[];
  /** Slides drawn for this message. */
  draws?: number;
  /** After a failed design review: polish may not change text. */
  polishing: boolean;
  /** Measured problems the request is about: the gate confirms their ids are gone from a fresh check. */
  problems?: CheckItem[];
};

export type ToolOutput = { text: string; image: ImagePart | null; endTurn: boolean };

export type AgentTool<A> = {
  name: AgentToolName;
  description: string;
  schema: z.ZodType<A>;
  label(args: A, s: LoopState): string;
  run(args: A, s: LoopState): Promise<ToolOutput>;
};

export const textOutput = (text: string): ToolOutput => ({ text, image: null, endTurn: false });
