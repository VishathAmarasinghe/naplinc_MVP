import { z } from 'zod';
import { CONTENT_SHAPES } from './constants.ts';

/**
 * The two-agent system (docs/two-agent-plan.md): the words the content agent hands over, the messages between the agents,
 * and the arguments of its tools. Tool schemas are plain (strict: no optional fields, no refinements); code checks the rest
 * and tells the agent in words what to correct.
 */

/** The system that makes the posts: today's chain of steps, or the two agents. */
export const ENGINES = ['classic', 'team'] as const;
export type Engine = (typeof ENGINES)[number];

/** Limits of the two agents (plan A9): starting points, corrected by the test. */
export const TEAM_LIMITS = {
  /** Tool calls of the content agent from the input to the words. */
  contentFirstSteps: 8,
  /** Tool calls of the content agent when it answers one message or one comment of the user. */
  contentReplySteps: 4,
  /** Questions to the user before the drafts. */
  questionsBeforeDrafts: 2,
  /** A message between the agents below this many words is sent back once. */
  messageMinWords: 25,
} as const;

/** Limits of the words. A page at 22px and more holds no longer texts; the designer asks for fewer when it needs to. */
export const COPY_LIMITS = { headlineOptions: 2, texts: 16, textChars: 160, labelWords: 3 } as const;

/**
 * `item`: one of the parallel points; `detail`: the sentence under an item; `label`: 1–3 words for a part of the picture;
 * `source`: where the facts come from; `example`: realistic sample words inside a drawn panel, labelled "Example" there.
 */
export const COPY_KINDS = ['headline', 'subtitle', 'item', 'detail', 'label', 'small', 'source', 'example'] as const;
export type CopyKind = (typeof COPY_KINDS)[number];

/** Made anew for each place: a schema object used twice becomes a "$ref" into the first place, which OpenAI refuses in a tool. */
const copyTextLlm = () => z.object({
  id: z.string().describe('A short id of your own, unique in the words, e.g. "h1", "t3". Keep the id when you change a text.'),
  text: z.string().describe('The words exactly as they appear on the page.'),
  kind: z.enum(COPY_KINDS),
  required: z.boolean().describe('true: the page is wrong without it. false: the designer may leave it out.'),
  factIds: z.array(z.string()).describe('Ids of the saved facts behind this text; [] when it claims nothing.'),
  note: z.string().describe('For the designer: why it is here or how to treat it. "" when there is nothing to say.'),
}).strict();

/** Arguments of save_copy: the whole set of words, every time. */
export const SaveCopyArgsSchema = z.object({
  audience: z.string().describe('Who the post is for, specific.'),
  coreMessage: z.string().describe('The one thing the reader should remember: one sentence, at most 140 characters.'),
  angle: z.string().describe('The tension or pattern that makes it worth reading.'),
  tone: z.string().describe('Two or three words.'),
  contentShape: z.enum(CONTENT_SHAPES),
  topicTags: z.array(z.string()).describe('1 to 6 lowercase topic tags.'),
  headline: copyTextLlm().describe('Your best headline, kind "headline".'),
  headlineOptions: z.array(copyTextLlm()).describe('Up to 2 other headlines, each on a different pattern, kind "headline".'),
  texts: z.array(copyTextLlm()).describe('Every other text, in reading order.'),
  groups: z.array(z.object({
    name: z.string(), textIds: z.array(z.string()), note: z.string().describe('Why these belong together.'),
  }).strict()),
  showable: z.array(z.object({
    what: z.string().describe('What could be drawn: what connects to what, what changes, which parts it has.'),
    labelIds: z.array(z.string()).describe('Ids of the texts (kind "label" or "example") that name its parts.'),
    factIds: z.array(z.string()).describe('The saved facts that say this relation is true.'),
    note: z.string(),
  }).strict()),
  callToAction: z.string().nullable(),
  mustInclude: z.array(z.string()).describe('Numbers, times, names and short terms that must appear exactly as written. Each one stands in a required text, or in every headline you offer, because only one headline is used. Never a whole headline. [] when there are none.'),
  priorities: z.string().describe('What matters most on the page and what may go first when space is short, in your own words.'),
}).strict();
export type SaveCopyArgs = z.infer<typeof SaveCopyArgsSchema>;

export const CopyTextSchema = copyTextLlm().extend({
  /** The user wrote these words: they are not checked against the facts, and the agents do not change them. */
  byUser: z.literal(true).optional(),
}).strict();
export type CopyText = z.infer<typeof CopyTextSchema>;

/** The words of the post. `version` goes up with every accepted save and every edit of the user. */
export const CopySheetSchema = SaveCopyArgsSchema.extend({
  headline: CopyTextSchema, headlineOptions: z.array(CopyTextSchema), texts: z.array(CopyTextSchema),
  /** The user wrote the call to action. */
  callToActionByUser: z.literal(true).optional(),
  version: z.number().int().min(1),
}).strict();
export type CopySheet = z.infer<typeof CopySheetSchema>;

/** One text that differs between two versions of the words; null: it was not there. */
export type CopyChange = { id: string; before: string | null; after: string | null; byUser?: true };

/** A message from one agent to the other, in its own words. What code attaches is added when it is delivered. */
export const TeamMessageSchema = z.object({
  id: z.string().min(1),
  from: z.enum(['content', 'design']), to: z.enum(['content', 'design']),
  text: z.string().min(1),
  /** The message this one answers. */
  replyTo: z.string().nullable(),
}).strict();
export type TeamMessage = z.infer<typeof TeamMessageSchema>;

export const ReadSourceArgsSchema = z.object({
  target: z.string().describe('A saved source id, e.g. "s1", or a link the user gave you.'),
}).strict();
export type ReadSourceArgs = z.infer<typeof ReadSourceArgsSchema>;

export const AskUserArgsSchema = z.object({
  question: z.string().describe('One short question.'),
  reason: z.string().describe('Why the post needs it, in a few words.'),
}).strict();
export type AskUserArgs = z.infer<typeof AskUserArgsSchema>;

export const MessageArgsSchema = z.object({
  message: z.string().describe('The full message, in normal language.'),
}).strict();
export type MessageArgs = z.infer<typeof MessageArgsSchema>;
