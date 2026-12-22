import { z } from 'zod';
import { BACKGROUND_KINDS, COMPOSITION_FAMILIES, CONCEPT_MATERIALS, CONTENT_SHAPES, POST_TYPES, STRATEGIES } from './constants.ts';
import { BackgroundLayerLlmSchema } from './llm/design.ts';
import { LlmOpSchema } from './llm/edit.ts';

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
  /** Tries of the design agent at three directions; then code settles what it can. Its planning turn has one step more per moodboard skill, to read them. */
  directionSteps: 3,
  /** Tool calls of the design agent for one draft, and how many of them may draw the whole page. */
  draftSteps: 10,
  fullDraws: 3,
  /** Time for one draft; after it the agent is told to finish and has this many steps left. Measured in phase 3: a draft took 93 to 259 s with 4 minutes, so 2 keep a post near today's 165 s. */
  draftMs: 2 * 60_000,
  lateSteps: 2,
  /** A review below this many words says nothing about the picture it looks at. */
  reviewMinWords: 12,
  /** Conversations of the designer with the content agent per design, the draft and its polish together. */
  exchanges: 3,
  /** Tool calls of the design agent when it polishes the picked draft, how many may draw the page anew, and its time (phase 3: 19 to 51 s). */
  polishSteps: 8,
  polishDraws: 1,
  polishMs: 75_000,
  /** Questions to the user after the pick: one the content agent noted during the draft, or one during the polish. */
  questionsAfterPick: 1,
  /** Parts of the page the designer can show the content agent with a message. */
  attachParts: 3,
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

/** Arguments of message_content: the designer writes to the content agent; code attaches the page and the words. */
export const MessageContentArgsSchema = z.object({
  message: z.string().describe('The full message, in normal language: what you see, what the problem is, what you tried, what you need with its limits, and your own suggestion.'),
  attachParts: z.array(z.string()).describe(`Ids of up to ${TEAM_LIMITS.attachParts} parts of the page the content agent should look at closely, with their words; [] for none.`),
}).strict();
export type MessageContentArgs = z.infer<typeof MessageContentArgsSchema>;

const review = (what: string) => z.string().describe(what);

/** Arguments of plan_directions: three ways to show the same words (plan A12). */
export const PlanDirectionsArgsSchema = z.object({
  directions: z.array(z.object({
    idea: z.string().describe('The visual idea in one sentence, at most 120 characters: what the reader sees and why it makes the point.'),
    postType: z.enum(POST_TYPES),
    strategy: z.enum(STRATEGIES).describe('How the idea makes the point; different in each direction.'),
    headlineId: z.string().describe('The id of the approved headline it uses, e.g. "h1".'),
    mainVisual: z.string().describe('The main visual: what is drawn, its parts, where it stands and how much of the page it takes.'),
    whatItExplains: z.string().describe('What a reader understands from the main visual alone, with the words covered.'),
    backgroundKind: z.enum(BACKGROUND_KINDS).describe('How the background is built; each direction uses another.'),
    background: z.string().describe('The background in detail: its colours, where it is light and where calm, why it fits this idea, and how the words stay readable on it.'),
    textDesign: z.string().describe('How the headline is set: size, where its lines break, what stands out, how it meets the visual.'),
    markedWords: z.string().describe('The words that carry the message and are marked, exactly as approved; "" when none are.'),
    footer: z.string().describe('The footer you draw: what it holds (brand, handle, source line, an action) and how it is built and belongs to this idea; built another way in each direction. "none" when the post needs none.'),
    family: z.enum(COMPOSITION_FAMILIES),
    theme: z.string().describe('A theme name of the brand.'),
    material: z.enum(CONCEPT_MATERIALS).describe('What the main visual is made of.'),
    imageBrief: z.string().nullable().describe('With material "image": what the picture shows. Otherwise null.'),
    wireframe: z.string().describe('The page as a sketch in characters, at most 14 lines of 40.'),
  }).strict()).describe('Exactly three, the strongest first.'),
}).strict();
export type PlanDirectionsArgs = z.infer<typeof PlanDirectionsArgsSchema>;

/** Arguments of the design agent's load_skill: one of its moodboard skills. */
export const TeamLoadSkillArgsSchema = z.object({
  name: z.string().describe('A skill name from the Moodboards list in your instructions, e.g. "middle-types".'),
}).strict();
export type TeamLoadSkillArgs = z.infer<typeof TeamLoadSkillArgsSchema>;

/** Arguments of draw_page: today's page format, for one page without ready-made blocks. */
export const DrawPageArgsSchema = z.object({
  review: review('What you saw in the last picture, what is wrong with it, and what this page does about it. "" for the first page.'),
  layoutPlan: z.string().describe('The main visual first, then each zone from top to bottom with its y-range, the size and line count of its text, and the sum. At most 1,000 characters.'),
  html: z.string().describe('The page: one root element with inline styles.'),
  background: z.array(BackgroundLayerLlmSchema).describe('Layers behind the page from the bottom up; unused fields null.'),
}).strict();
export type DrawPageArgs = z.infer<typeof DrawPageArgsSchema>;

/** Adds a new part to the page. Only the design agent has it: today's chat agent works with the parts that are there. */
export const InsertHtmlOpSchema = z.object({
  op: z.literal('insertHtml'), parentId: z.string(), afterId: z.string().nullable(), html: z.string(),
}).strict();
export type InsertHtmlOp = z.infer<typeof InsertHtmlOpSchema>;

/** Arguments of edit_page: today's edit operations, and one that adds a part. */
export const EditPageArgsSchema = z.object({
  review: review('What you see in the last picture, what is wrong, what you change and why.'),
  summary: z.string().describe('The change in one short line.'),
  ops: z.array(z.discriminatedUnion('op', [...LlmOpSchema.options, InsertHtmlOpSchema])),
}).strict();
export type EditPageArgs = z.infer<typeof EditPageArgsSchema>;

export const GoBackArgsSchema = z.object({
  review: review('Why the earlier version is better than this one.'),
  version: z.number().describe('The version to go on from.'),
}).strict();
export type GoBackArgs = z.infer<typeof GoBackArgsSchema>;

export const FindIconArgsSchema = z.object({
  meaning: z.string().describe('What the icon must say, in 1 to 3 words, e.g. "empty shelf".'),
}).strict();
export type FindIconArgs = z.infer<typeof FindIconArgsSchema>;

export const MakePictureArgsSchema = z.object({
  brief: z.string().describe('What the picture shows, from where, in which light, and where it must stay calm for the words.'),
}).strict();
export type MakePictureArgs = z.infer<typeof MakePictureArgsSchema>;

export const SubmitDesignArgsSchema = z.object({
  review: review('Your last look at the current picture: the seven questions, answered honestly. Say here why a large empty area is deliberate.'),
}).strict();
export type SubmitDesignArgs = z.infer<typeof SubmitDesignArgsSchema>;
