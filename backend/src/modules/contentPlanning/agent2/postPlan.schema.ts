/**
 * Zod schemas for Agent2 Content Generator post plans (LinkedIn-aligned types + depth fields).
 */
import { z } from "zod";

/** LinkedIn-native / planner-supported delivery formats (see linkedin_post_types.txt). */
export const LINKEDIN_POST_FORMAT_TYPES = [
  "TEXT",
  "IMAGE",
  "MULTI_IMAGE",
  "CAROUSEL",
  "VIDEO",
  "ARTICLE",
  "DOCUMENT",
  "QUESTION",
  "POLL",
] as const;

export type LinkedInPostFormatType = (typeof LINKEDIN_POST_FORMAT_TYPES)[number];

export const linkedInPostFormatTypeSchema = z.enum(LINKEDIN_POST_FORMAT_TYPES);

const NARRATIVE_PHASE_ROTATION = ["awareness", "problem", "solution", "execution", "advanced"] as const;

const outlineSectionSchema = z.object({
  section: z.string().min(1).describe("Section name — be specific, not generic labels"),
  details: z.string().min(1).describe("What exactly to say in this section"),
});

const carouselSlideSchema = z.object({
  slide: z.number().int().min(1),
  type: z.string().min(1).describe("e.g. hook | problem | insight | framework | example | cta"),
  content: z.string().min(1),
  design: z.string().optional().describe("Layout/visual direction for this slide"),
});

const carouselDesignPerSlideSchema = z.object({
  slide: z.number().int().min(1),
  layout: z.string().min(1).describe("e.g. centered text, card-based, split"),
  typography: z.string().optional().describe("e.g. large bold heading — not pixel values"),
  background: z.string().optional().describe("contrast, minimal, gradient hint"),
  elements: z.array(z.string().min(1)).optional().describe("icon, short text, grid of cards"),
  composition: z.string().optional().describe("how elements relate on this slide"),
});

/**
 * Open design brief: LLM-authored JSON only (nested objects/arrays/strings allowed).
 * No fixed component taxonomy (cards/icons/etc.) — describe layout, visuals, and composition however fits the post.
 */
const designSpecSchema = z
  .record(z.string(), z.unknown())
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "design_spec must include at least one field describing visual/design intent.",
  })
  .describe(
    "Free-form design specification: any keys (e.g. visual_style, layout, typography_hints, palette, motifs, diagrams, composition). Use nesting as needed."
  );

const formatSpecSchema = z
  .object({
    text: z
      .object({
        writing_style: z.string().optional(),
        line_pattern: z.array(z.string()).optional(),
        formatting_rules: z.array(z.string()).optional(),
      })
      .optional(),
    carousel: z
      .object({
        slides_count: z.number().int().min(1).optional(),
        slides: z.array(carouselSlideSchema).optional(),
        design_per_slide: z.array(carouselDesignPerSlideSchema).optional(),
      })
      .optional(),
    image: z
      .object({
        layout_type: z.string().optional(),
        layout: z.string().optional().describe("single focal card | split | diagram"),
        visual_elements: z.array(z.string()).optional(),
        text_overlay: z.string().optional(),
        composition: z.string().optional(),
        visual_flow: z.string().optional().describe("headline → visual → supporting text"),
        background_style: z.string().optional(),
      })
      .optional(),
    multi_image: z
      .object({
        image_count: z.number().int().min(2).max(9).optional(),
        story_arc: z.string().optional(),
        per_image_caption_plan: z.array(z.string()).optional(),
      })
      .optional(),
    video: z
      .object({
        duration_seconds_hint: z.number().min(5).max(900).optional(),
        shot_plan: z.array(z.string()).optional(),
        caption_notes: z.string().optional(),
        thumbnail_direction: z.string().optional(),
        b_roll_ideas: z.array(z.string()).optional(),
      })
      .optional(),
    article: z
      .object({
        working_headline: z.string().optional(),
        estimated_words: z.number().optional(),
        section_outline: z.array(z.string()).optional(),
        embed_suggestions: z.array(z.string()).optional(),
      })
      .optional(),
    document: z
      .object({
        document_role: z.string().optional().describe("deck one-pager, PDF summary, etc."),
        slide_or_page_outline: z.array(z.string()).optional(),
      })
      .optional(),
    poll: z
      .object({
        poll_question: z.string().optional(),
        options: z.array(z.string().min(1)).max(4).optional(),
        runs_for_hint: z.string().optional(),
      })
      .optional(),
    question: z
      .object({
        conversation_goal: z.string().optional(),
        follow_up_in_comments: z.string().optional(),
      })
      .optional(),
  })
  .describe("Include the branch that matches `type`; populate format-specific delivery plus optional carousel design_per_slide / image visual_flow");

export const postItemSchema = z.object({
  title: z.string().min(1),
  type: linkedInPostFormatTypeSchema,
  pillar: z.string().min(1).describe("Must match one of the approved strategy content_pillars"),
  narrative_phase: z.enum(["awareness", "problem", "solution", "execution", "advanced"]),
  goal: z.string().min(1).describe("educate | challenge | convert | spark_discussion — be explicit"),
  target_pain_point: z.string().min(1),
  angle: z.string().min(1).describe("Specific, non-generic framing"),
  hook: z.string().min(1),
  hook_variations: z.array(z.string().min(1)).min(2).describe("At least 2 alternates for A/B testing"),
  content_outline: z.array(outlineSectionSchema).min(2),
  key_points: z.array(z.string().min(1)).min(2),
  supporting_ideas: z.array(z.string().min(1)).min(1),
  /** Format-specific execution (copy beats, slides, shots); pairs with design_spec for look/feel */
  format_spec: formatSpecSchema,
  /** Creative design brief as flexible JSON — not constrained to fixed component shapes */
  design_spec: designSpecSchema,
  cta: z.string().min(1),
  why_this_format: z.string().min(1).describe("Tie to pillar, narrative phase, and retrieval"),
  knowledge_used: z.array(z.string().min(1)).min(1).describe("Concrete ideas from retrieve_plan_knowledge or snapshot"),
});

/** Coerce a single string into a non-empty string array (LLM often sends one string). */
function stringToStringArray(v: unknown): string[] | undefined {
  if (typeof v === "string" && v.trim()) return [v.trim()];
  return undefined;
}

/** `content_outline`: models often send string[]; schema expects { section, details }[]. */
function normalizeContentOutline(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;

  const mapped = raw.map((item, idx) => {
    if (typeof item === "string") {
      const t = item.trim();
      const colon = t.indexOf(":");
      if (colon > 0 && colon < 100) {
        const section = t.slice(0, colon).trim();
        const details = t.slice(colon + 1).trim() || section;
        return { section: section || `Section ${idx + 1}`, details };
      }
      return { section: t.length > 72 ? `${t.slice(0, 69)}…` : t || `Section ${idx + 1}`, details: t };
    }
    if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      const section = o.section;
      const details = o.details;
      if (typeof section === "string" && typeof details === "string" && section.trim() && details.trim()) {
        return { section: section.trim(), details: details.trim() };
      }
      if (typeof section === "string" && section.trim())
        return { section: section.trim(), details: typeof details === "string" && details.trim() ? details.trim() : section.trim() };
      if (typeof details === "string" && details.trim())
        return { section: `Section ${idx + 1}`, details: details.trim() };
    }
    return item;
  });

  const valid = mapped.filter(
    (x): x is { section: string; details: string } =>
      !!x &&
      typeof x === "object" &&
      typeof (x as { section?: unknown }).section === "string" &&
      typeof (x as { details?: unknown }).details === "string" &&
      (x as { section: string }).section.trim().length > 0 &&
      (x as { details: string }).details.trim().length > 0
  );

  if (valid.length >= 2) return valid;
  if (valid.length === 1) return [valid[0], { section: "Closing", details: valid[0].details }];
  return [
    { section: "Main beat", details: "Deliver the core thesis and one concrete example." },
    { section: "Takeaway", details: "Land the implication and invite the reader to respond." },
  ];
}

function normalizeFormatSpecText(text: unknown): unknown {
  if (!text || typeof text !== "object") return text;
  const t = { ...(text as Record<string, unknown>) };
  const lp = t.line_pattern;
  const fr = t.formatting_rules;
  if (typeof lp === "string") t.line_pattern = stringToStringArray(lp);
  if (typeof fr === "string") t.formatting_rules = stringToStringArray(fr);
  return t;
}

/**
 * Normalizes common LLM mistakes before strict validation:
 * - Post: missing pillar/hook/narrative_phase/supporting_ideas; string-only content_outline and format_spec text arrays
 * - design_spec: lift from format_spec if misplaced; lift why_this_format / knowledge_used to post root; optional hoist of misplaced composition_rules
 */
export function normalizeSubmitPostPlanInput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const root = raw as Record<string, unknown>;
  const posts = root.posts;
  if (!Array.isArray(posts)) return raw;
  return {
    ...root,
    posts: posts.map((p, idx) => normalizePostPlanPostInput(p, idx)),
  };
}

function normalizePostPlanPostInput(raw: unknown, index: number): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const post = { ...(raw as Record<string, unknown>) };

  const title = typeof post.title === "string" ? post.title.trim() : "";
  const phaseDefault = NARRATIVE_PHASE_ROTATION[index % NARRATIVE_PHASE_ROTATION.length];

  if ((typeof post.pillar !== "string" || !post.pillar.trim()) && title) post.pillar = title;
  else if (typeof post.pillar === "string") post.pillar = post.pillar.trim();

  if (typeof post.narrative_phase === "string") {
    const np = post.narrative_phase.trim().toLowerCase();
    if ((NARRATIVE_PHASE_ROTATION as readonly string[]).includes(np))
      post.narrative_phase = np as (typeof NARRATIVE_PHASE_ROTATION)[number];
    else post.narrative_phase = phaseDefault;
  } else post.narrative_phase = phaseDefault;

  if (typeof post.hook !== "string" || !post.hook.trim()) {
    if (title) post.hook = title;
    else if (typeof post.angle === "string" && post.angle.trim()) post.hook = post.angle.trim();
    else post.hook = "Hook";
  } else post.hook = post.hook.trim();

  if (
    !Array.isArray(post.supporting_ideas) ||
    post.supporting_ideas.filter((x) => typeof x === "string" && x.trim().length > 0).length === 0
  ) {
    const fromKeys = Array.isArray(post.key_points)
      ? post.key_points.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : [];
    if (fromKeys.length > 0) post.supporting_ideas = [...fromKeys];
    else if (typeof post.angle === "string" && post.angle.trim()) post.supporting_ideas = [post.angle.trim()];
    else if (title) post.supporting_ideas = [title];
    else post.supporting_ideas = ["Supporting angle for this post"];
  }

  if (post.content_outline !== undefined) post.content_outline = normalizeContentOutline(post.content_outline);

  const fs = post.format_spec;
  if (fs && typeof fs === "object") {
    const spec = { ...(fs as Record<string, unknown>) };
    if (spec.text !== undefined) spec.text = normalizeFormatSpecText(spec.text);
    // LLMs often nest design_spec under format_spec (next to carousel/text); schema requires it as a post sibling.
    if (post.design_spec === undefined && spec.design_spec !== undefined && spec.design_spec !== null) {
      const nested = spec.design_spec;
      delete spec.design_spec;
      if (typeof nested === "object" && !Array.isArray(nested)) {
        post.design_spec = nested;
      } else if (typeof nested === "string" && nested.trim()) {
        post.design_spec = { design_notes: nested.trim() };
      } else {
        post.design_spec = { notes: nested };
      }
    }
    post.format_spec = spec;
  }

  const ds = post.design_spec;
  if (typeof ds === "string" && ds.trim()) {
    post.design_spec = { design_notes: ds.trim() };
    return post;
  }
  if (Array.isArray(ds)) {
    post.design_spec = { ideas: ds };
    return post;
  }
  if (!ds || typeof ds !== "object") return post;

  let designSpec = { ...(ds as Record<string, unknown>) };

  if (post.why_this_format === undefined && typeof designSpec.why_this_format === "string") {
    post.why_this_format = designSpec.why_this_format;
    delete designSpec.why_this_format;
  }
  if (post.knowledge_used === undefined && Array.isArray(designSpec.knowledge_used)) {
    post.knowledge_used = designSpec.knowledge_used;
    delete designSpec.knowledge_used;
  }

  const components = designSpec.components;
  if (components && typeof components === "object") {
    const comp = { ...(components as Record<string, unknown>) };
    if (
      designSpec.composition_rules === undefined &&
      comp.composition_rules !== undefined &&
      comp.composition_rules !== null &&
      typeof comp.composition_rules === "object"
    ) {
      designSpec.composition_rules = comp.composition_rules;
      delete comp.composition_rules;
    }
    designSpec.components = comp;
  }

  post.design_spec = designSpec;
  return post;
}

const submitPostPlanObjectSchema = z.object({
  posts: z.array(postItemSchema).min(1).max(100),
});

/**
 * The model sees the whole post format; its common mistakes are normalized before the check. The type is kept shallow,
 * because LangChain's `createAgent` cannot infer through the deep one.
 */
export const submitPostPlanSchema = z.preprocess(
  normalizeSubmitPostPlanInput,
  submitPostPlanObjectSchema
) as unknown as z.ZodType<ContentGeneratorOutput, z.ZodTypeDef, { posts: Record<string, unknown>[] }>;

export type ContentGeneratorPostItem = z.infer<typeof postItemSchema>;
export type ContentGeneratorOutput = z.infer<typeof submitPostPlanObjectSchema>;
