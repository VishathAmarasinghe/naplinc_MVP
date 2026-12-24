import { z } from 'zod';
import { BACKGROUND_KINDS, COMPOSITION_FAMILIES, CONCEPT_MATERIALS, CONTENT_SHAPES, POST_TYPES, STRATEGIES, WIREFRAME_MAX_COLS, WIREFRAME_MAX_LINES } from './constants.ts';
import { BACKGROUND_INKS, BACKGROUND_NAMES, SHEET_LIMITS, SHEET_SIZES, type SheetSize } from './styleSheet.ts';
import { BackgroundLayerLlmSchema } from './llm/design.ts';
import { LlmOpSchema } from './llm/edit.ts';

/**
 * The two-agent system (visual-builder/docs/two-agent-plan.md): the words the content agent hands over, the messages between the agents,
 * and the arguments of its tools. Tool schemas are plain (strict: no optional fields, no refinements); code checks the rest
 * and tells the agent in words what to correct.
 */

/** Limits of the two agents (plan A9): starting points, corrected by the test. */
export const TEAM_LIMITS = {
  /** Tool calls of the content agent from the input to the storyline: the research and a correction included. */
  contentFirstSteps: 10,
  /** Tool calls of the content agent when it answers one message or one comment of the user. */
  contentReplySteps: 5,
  /** Questions to the user before the drafts. */
  questionsBeforeDrafts: 2,
  /** A message between the agents below this many words is sent back once. */
  messageMinWords: 25,
  /** Tries of the design agent at three directions; then code settles what it can. Its planning turn has one step more per moodboard skill, to read them. */
  directionSteps: 3,
  /** Tool calls of the design agent for one look (the cover and the first content slide), and how many of them may draw a whole slide. */
  draftSteps: 14,
  fullDraws: 5,
  /** Time for one look; after it the agent is told to finish and has `lateSteps` steps left. A single page took 93 to 259 s. */
  draftMs: 4 * 60_000,
  lateSteps: 2,
  /** A review below this many words says nothing about the picture it looks at. */
  reviewMinWords: 12,
  /** Conversations of the designer with the content agent per design, the draft and its polish together. */
  exchanges: 3,
  /** After the pick, for each other slide: its tool calls, whole drawings and time; how many are drawn at once; and how often a slide that failed is tried in all. */
  slideSteps: 7,
  slideDraws: 3,
  slideMs: 2 * 60_000,
  slidesAtOnce: 3,
  slideTries: 2,
  /** The final review of all slides together: its tool calls, whole drawings and time. */
  polishSteps: 14,
  polishDraws: 3,
  polishMs: 4 * 60_000,
  /** Questions to the user after the pick: one the content agent noted during the draft, or one during the polish. */
  questionsAfterPick: 1,
  /** Parts of the page the designer can show the content agent with a message. */
  attachParts: 3,
} as const;

/** Limits of the words. A page at 22px and more holds no longer texts; the designer asks for fewer when it needs to. */
export const COPY_LIMITS = { textChars: 160, labelWords: 3, sourceWords: 10 } as const;

/** What a slide does in the story. The first is the cover, the last the closing; the ones between carry the content. `step`: one of several to do in order; code counts them, and the slide shows its number. */
export const SLIDE_JOBS = ['cover', 'step', 'point', 'comparison', 'data', 'story', 'closing'] as const;
export type SlideJob = (typeof SLIDE_JOBS)[number];
export const INNER_JOBS = ['step', 'point', 'comparison', 'data', 'story'] as const satisfies readonly SlideJob[];

/** Room on a slide by its job: words of the title and the required texts together, and texts besides the title. */
export const SLIDE_LIMITS: Record<SlideJob, { words: number; texts: number }> = {
  cover: { words: 20, texts: 3 }, step: { words: 45, texts: 8 }, point: { words: 45, texts: 8 }, comparison: { words: 50, texts: 10 },
  data: { words: 40, texts: 8 }, story: { words: 55, texts: 6 }, closing: { words: 30, texts: 4 },
};
export const STORYLINE_LIMITS = { coverOptions: 2, lineChars: 140 } as const;

/** The web research of a run (docs/carousel-plan.md 3.1). */
export const RESEARCH_LIMITS = {
  /** Questions searched at the same time, and in one run together. */
  questionsPerCall: 4, questionsPerRun: 6,
  /** Findings kept from one question, and pages opened to prove them. */
  findings: 4, pagesPerQuestion: 3,
  questionChars: 200,
} as const;

/**
 * `item`: one of the parallel points; `detail`: the sentence under an item; `label`: 1–3 words for a part of the picture;
 * `source`: where the facts come from; `example`: realistic sample words inside a drawn panel, labelled "Example" there.
 */
export const TEXT_KINDS = ['subtitle', 'item', 'detail', 'label', 'small', 'source', 'example'] as const;
/** `headline`: the cover's title (on a single page: its title); `title`: the title of another slide. Code sets both. */
export const COPY_KINDS = ['headline', 'title', ...TEXT_KINDS] as const;
export type CopyKind = (typeof COPY_KINDS)[number];

const textFields = () => ({
  id: z.string().describe('A short id of your own, unique in the whole carousel, e.g. "p3-t1". Keep the id when you change a text.'),
  text: z.string().describe('The words exactly as they appear on the slide.'),
  factIds: z.array(z.string()).describe('Ids of the saved facts behind this text; [] when it claims nothing.'),
  note: z.string().describe('For the designer: why it is here or how to treat it. "" when there is nothing to say.'),
});
// Made anew for each place: a schema object used twice becomes a "$ref" into the first place, which OpenAI refuses in a tool.
const titleLlm = () => z.object(textFields()).strict();
const slideTextLlm = () => z.object({
  ...textFields(), kind: z.enum(TEXT_KINDS),
  required: z.boolean().describe('true: the slide is wrong without it. false: the designer may leave it out.'),
}).strict();
const groupLlm = () => z.object({ name: z.string(), textIds: z.array(z.string()), note: z.string().describe('Why these belong together.') }).strict();
const showableLlm = () => z.object({
  what: z.string().describe('What could be drawn: what connects to what, what changes, which parts it has.'),
  labelIds: z.array(z.string()).describe('Ids of texts of this slide (kind "label" or "example") that name its parts.'),
  factIds: z.array(z.string()).describe('The saved facts that say this relation is true.'),
  note: z.string(),
}).strict();

const storyFields = () => ({
  audience: z.string().describe('Who the carousel is for, specific.'),
  coreMessage: z.string().describe(`The one thing the reader should remember: one sentence, at most ${STORYLINE_LIMITS.lineChars} characters.`),
  angle: z.string().describe('The tension or pattern that makes it worth reading.'),
  tone: z.string().describe('Two or three words.'),
  contentShape: z.enum(CONTENT_SHAPES),
  topicTags: z.array(z.string()).describe('1 to 6 lowercase topic tags.'),
  promise: z.string().describe('What the cover makes the reader expect from the slides.'),
  payoff: z.string().describe('How the closing slide keeps that promise.'),
  callToAction: z.string().nullable().describe('One line on the closing slide, or null.'),
  mustInclude: z.array(z.string()).describe('Numbers, times, names and short terms that must appear exactly as written, each in a title or a required text. Never a whole title. [] when there are none.'),
  priorities: z.string().describe('What matters most in the carousel and what may go first when space is short, in your own words.'),
});
const slideFields = () => ({
  id: z.string().describe('"p1", "p2" and so on. A slide keeps its id when you change it.'),
  job: z.enum(SLIDE_JOBS),
  message: z.string().describe(`What this slide says, in one sentence of at most ${STORYLINE_LIMITS.lineChars} characters. No other slide says it.`),
  note: z.string().describe('For the designer: how this slide follows from the one before it. "" when there is nothing to say.'),
});

/** Arguments of save_storyline: the whole carousel, every time. */
export const SaveStorylineArgsSchema = z.object({
  ...storyFields(),
  coverOptions: z.array(titleLlm()).describe(`Up to ${STORYLINE_LIMITS.coverOptions} other cover titles, each on a different pattern.`),
  slides: z.array(z.object({
    ...slideFields(), title: titleLlm(),
    texts: z.array(slideTextLlm()).describe('Every other text of the slide, in reading order; [] when the title says it all.'),
    groups: z.array(groupLlm()),
    showable: z.array(showableLlm()),
  }).strict()).describe('In reading order: the cover first, the closing last.'),
}).strict();
export type SaveStorylineArgs = z.infer<typeof SaveStorylineArgsSchema>;

export const CopyTextSchema = z.object({
  ...textFields(), kind: z.enum(COPY_KINDS), required: z.boolean(),
  /** The user wrote these words: they are not checked against the facts, and the agents do not change them. */
  byUser: z.literal(true).optional(),
}).strict();
export type CopyText = z.infer<typeof CopyTextSchema>;

export const StorySlideSchema = z.object({
  ...slideFields(), title: CopyTextSchema, texts: z.array(CopyTextSchema), groups: z.array(groupLlm()), showable: z.array(showableLlm()),
}).strict();
export type StorySlide = z.infer<typeof StorySlideSchema>;

/** The words of a carousel, slide by slide. `version` goes up with every accepted save and every edit of the user. */
export const StorylineSchema = z.object({
  ...storyFields(), coverOptions: z.array(CopyTextSchema), slides: z.array(StorySlideSchema),
  /** The user wrote the call to action. */
  callToActionByUser: z.literal(true).optional(),
  version: z.number().int().min(1),
}).strict();
export type Storyline = z.infer<typeof StorylineSchema>;

/** Words as one list: those of one slide for the designer's page, or of the whole carousel for a card, a comparison or a check. */
export const CopySheetSchema = z.object({
  ...storyFields(), headline: CopyTextSchema, headlineOptions: z.array(CopyTextSchema), texts: z.array(CopyTextSchema),
  groups: z.array(groupLlm()), showable: z.array(showableLlm()),
  callToActionByUser: z.literal(true).optional(), version: z.number().int().min(1),
}).strict().omit({ promise: true, payoff: true });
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

/** Arguments of research: different questions, searched at the same time. */
export const ResearchArgsSchema = z.object({
  questions: z.array(z.object({
    question: z.string().describe('One question a web page could answer, complete in itself. No private names or details from the user\'s notes.'),
    why: z.string().describe('Which slide or claim needs the answer.'),
  }).strict()).describe(`1 to ${RESEARCH_LIMITS.questionsPerCall} questions, each about something else.`),
}).strict();
export type ResearchArgs = z.infer<typeof ResearchArgsSchema>;

export const ReadSourceArgsSchema = z.object({
  target: z.string().describe('A saved source id, e.g. "s1", a link the user gave you, or a page the research found.'),
}).strict();
export type ReadSourceArgs = z.infer<typeof ReadSourceArgsSchema>;

export const AskUserArgsSchema = z.object({
  question: z.string().describe('One short question.'),
  reason: z.string().describe('Why the carousel needs it, in a few words.'),
}).strict();
export type AskUserArgs = z.infer<typeof AskUserArgsSchema>;

export const MessageArgsSchema = z.object({
  message: z.string().describe('The full message, in normal language.'),
}).strict();
export type MessageArgs = z.infer<typeof MessageArgsSchema>;

/** Arguments of message_content: the designer writes to the content agent; code attaches the page and the words. */
export const MessageContentArgsSchema = z.object({
  slideId: z.string().describe('The slide it is about; its picture and words are attached.'),
  message: z.string().describe('The full message, in normal language: what you see, what the problem is, what you tried, what you need with its limits, and your own suggestion.'),
  attachParts: z.array(z.string()).describe(`Ids of up to ${TEAM_LIMITS.attachParts} parts of the page the content agent should look at closely, with their words; [] for none.`),
}).strict();
export type MessageContentArgs = z.infer<typeof MessageContentArgsSchema>;

const review = (what: string) => z.string().describe(what);

const range = ([lo, hi]: readonly [number, number]) => `${lo} to ${hi}`;
const px = (n: SheetSize, what: string) => z.number().describe(`${what}: ${range(SHEET_SIZES[n])}.`);
const font = (what: string) => z.object({ family: z.string(), weight: z.number() }).strict().describe(what);
const sketch = `at most ${WIREFRAME_MAX_LINES} lines of ${WIREFRAME_MAX_COLS} characters`;

/** The style sheet of a look as the designer writes it. Code turns it into a StyleSheet and names what cannot work. */
const styleLlm = () => z.object({
  mood: z.string().describe('The mood in two or three words.'),
  theme: z.string().describe('A theme name of the brand, or "own" for colours of your own.'),
  colors: z.object({ bg: z.string(), ink: z.string(), accent: z.string(), accent2: z.string() }).strict().describe('With theme "own": four six-digit hex colours. Otherwise four empty strings.'),
  fonts: z.object({
    heading: font('Titles.'), secondary: font('Subtitles and headings inside a slide.'), body: font('Running text: easy to read when small.'), accent: font('Marked words, numbers, labels.'),
  }).strict(),
  sizes: z.object({
    coverTitle: px('coverTitle', 'The title of the cover'), title: px('title', 'The title of every other slide'), item: px('item', 'Headings inside a slide'),
    body: px('body', 'Running text'), label: px('label', 'Labels, source, footer'), number: px('number', 'A number that carries a slide'),
  }).strict().describe('One size in px for each job. Code sets it on every slide.'),
  margin: z.number().describe(`The free edge on every side: ${range(SHEET_LIMITS.margin)}.`),
  titleAlign: z.enum(['left', 'center']), titleTop: z.number().describe(`Where the title starts on every slide between the cover and the closing: y ${range(SHEET_LIMITS.titleTop)}.`),
  lineWidth: z.number().describe(`The width of drawn lines: ${range(SHEET_LIMITS.line)}.`), corner: z.number().describe(`The corner radius of panels: ${range(SHEET_LIMITS.corner)}.`),
  drawing: z.string().describe('How things are drawn: filled or outlined, flat or with depth, the kind of shapes, how icons are treated.'),
  pictures: z.string().describe('The one style every generated picture has: medium, light, colours, level of detail. "none" when the look uses no pictures.'),
  footer: z.string().describe('The footer of the slides between the cover and the closing: what it holds (brand, handle, page number, a swipe sign) and how it is built. You draw it once; code copies it to every slide. "none" when there is none.'),
  backgrounds: z.array(z.object({
    use: z.string().describe('What it is and which slides stand on it.'), ink: z.enum(BACKGROUND_INKS).describe('The colour of words on it.'),
    layers: z.array(BackgroundLayerLlmSchema).describe('Layers from the bottom up; unused fields null.'),
  }).strict()).describe(`1 or ${SHEET_LIMITS.backgrounds} backgrounds of one family; the first is named ${BACKGROUND_NAMES[0]}, the second ${BACKGROUND_NAMES[1]}.`),
  closing: z.string().describe('The closing slide: how it answers the cover.'),
  layouts: z.array(z.object({
    name: z.string().describe('A short name, e.g. "big number".'), use: z.string().describe('For which slides it is made.'), sketch: z.string().describe(`The slide as a sketch in characters, ${sketch}.`),
  }).strict()).describe(`${SHEET_LIMITS.layoutsMin} to ${SHEET_LIMITS.layoutsMax} layouts for the slides between the cover and the closing, all with the title in the same place.`),
  slides: z.array(z.object({
    slideId: z.string(), layout: z.string().describe('The name of one of your layouts.'), background: z.enum(BACKGROUND_NAMES),
    visual: z.string().describe('What is drawn on this slide and what it explains.'),
  }).strict()).describe('Every slide between the cover and the closing, in order.'),
}).strict();
export type StyleLlm = z.infer<ReturnType<typeof styleLlm>>;

/** Arguments of plan_directions: three looks for the same words, each with its style sheet. */
export const PlanDirectionsArgsSchema = z.object({
  directions: z.array(z.object({
    idea: z.string().describe('The visual idea that runs through all slides, in one sentence of at most 120 characters: what the reader sees and why it makes the point.'),
    postType: z.enum(POST_TYPES),
    strategy: z.enum(STRATEGIES).describe('How the idea makes the point; different in each look.'),
    family: z.enum(COMPOSITION_FAMILIES).describe('The composition of the cover.'),
    material: z.enum(CONCEPT_MATERIALS).describe('What the main visuals are made of.'),
    headlineId: z.string().describe('The id of the approved cover title it uses.'),
    mainVisual: z.string().describe('The main visual of the cover: what is drawn, its parts, where it stands and how much of the slide it takes.'),
    whatItExplains: z.string().describe('What a reader understands from it with the words covered.'),
    textDesign: z.string().describe('How the cover title is set: where its lines break, what stands out, how it meets the visual.'),
    markedWords: z.string().describe('The words of the cover title that are marked, exactly as approved; "" when none are.'),
    backgroundKind: z.enum(BACKGROUND_KINDS).describe('How the backgrounds are built; each look uses another kind.'),
    imageBrief: z.string().nullable().describe('With material "image": what the cover picture shows. Otherwise null.'),
    wireframe: z.string().describe(`The cover as a sketch in characters, ${sketch}.`),
    style: styleLlm().describe('The style sheet: what every slide of this look shares.'),
  }).strict()).describe('Exactly three, the strongest first.'),
}).strict();
export type PlanDirectionsArgs = z.infer<typeof PlanDirectionsArgsSchema>;

/** Arguments of the design agent's load_skill: one of its moodboard skills. */
export const TeamLoadSkillArgsSchema = z.object({
  name: z.string().describe('A skill name from the Moodboards list in your instructions, e.g. "middle-types".'),
}).strict();
export type TeamLoadSkillArgs = z.infer<typeof TeamLoadSkillArgsSchema>;

const slideId = () => z.string().describe('The slide, e.g. "p1".');

/** Arguments of draw_page: one slide. */
export const DrawPageArgsSchema = z.object({
  slideId: slideId(),
  review: review('What you saw in the last picture, what is wrong with it, and what this page does about it. "" for the first page.'),
  layoutPlan: z.string().describe('The main visual first, then each zone from top to bottom with its y-range, the size and line count of its text, and the sum. At most 1,000 characters.'),
  layout: z.string().describe('"cover", "closing", or the name of the layout of the style sheet it uses.'),
  background: z.enum(BACKGROUND_NAMES).describe('The background of the style sheet it stands on.'),
  html: z.string().describe('The slide: one root element with inline styles, without its background.'),
}).strict();
export type DrawPageArgs = z.infer<typeof DrawPageArgsSchema>;

/** Adds a new part to the page. Only the design agent has it: today's chat agent works with the parts that are there. */
export const InsertHtmlOpSchema = z.object({
  op: z.literal('insertHtml'), parentId: z.string(), afterId: z.string().nullable(), html: z.string(),
}).strict();
export type InsertHtmlOp = z.infer<typeof InsertHtmlOpSchema>;

/** Arguments of edit_page: today's edit operations, and one that adds a part. */
export const EditPageArgsSchema = z.object({
  slideId: slideId(),
  review: review('What you see in the last picture, what is wrong, what you change and why.'),
  summary: z.string().describe('The change in one short line.'),
  ops: z.array(z.discriminatedUnion('op', [...LlmOpSchema.options, InsertHtmlOpSchema])),
}).strict();
export type EditPageArgs = z.infer<typeof EditPageArgsSchema>;

export const GoBackArgsSchema = z.object({
  slideId: slideId(),
  review: review('Why the earlier version is better than this one.'),
  version: z.number().describe('The version to go on from.'),
}).strict();
export type GoBackArgs = z.infer<typeof GoBackArgsSchema>;

/** Arguments of see_carousel: nothing to choose, it always shows every slide. */
export const SeeCarouselArgsSchema = z.object({
  lookFor: z.string().describe('What you want to check in the picture of all slides, in one line.'),
}).strict();
export type SeeCarouselArgs = z.infer<typeof SeeCarouselArgsSchema>;

export const FindIconArgsSchema = z.object({
  meaning: z.string().describe('What the icon must say, in 1 to 3 words, e.g. "empty shelf".'),
}).strict();
export type FindIconArgs = z.infer<typeof FindIconArgsSchema>;

export const MakePictureArgsSchema = z.object({
  brief: z.string().describe('What the picture shows, from where, in which light, and where it must stay calm for the words.'),
}).strict();
export type MakePictureArgs = z.infer<typeof MakePictureArgsSchema>;

export const SubmitDesignArgsSchema = z.object({
  review: review('Your last look at the current pictures: what works, what you changed, what is still weak. Say here why a large empty area is deliberate.'),
}).strict();
export type SubmitDesignArgs = z.infer<typeof SubmitDesignArgsSchema>;
