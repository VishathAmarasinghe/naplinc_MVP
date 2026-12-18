import type {
  ManualContentPlanPostInput,
  UpdateContentPlanManualInput,
} from "../contentPlanning.types";

const MANUAL_TYPES = ["text", "carousel", "question"] as const;

function mapLinkedInTypeToManual(
  t: unknown
): (typeof MANUAL_TYPES)[number] {
  const s = String(t || "TEXT").toUpperCase();
  if (s === "CAROUSEL") return "carousel";
  if (s === "QUESTION" || s === "POLL") return "question";
  return "text";
}

export function generatorPostToManualPost(
  post: Record<string, unknown>,
  index: number
): ManualContentPlanPostInput {
  const title =
    typeof post.title === "string" && post.title.trim()
      ? post.title.trim()
      : `Post ${index + 1}`;
  return {
    title,
    type: mapLinkedInTypeToManual(post.type),
    angle: typeof post.angle === "string" ? post.angle : "",
    goal: typeof post.goal === "string" ? post.goal : "",
    hook: typeof post.hook === "string" ? post.hook : "",
    cta: typeof post.cta === "string" ? post.cta : "",
    why_this_format:
      typeof post.why_this_format === "string" ? post.why_this_format : "",
    description: typeof post.description === "string" ? post.description : undefined,
  };
}

export function buildManualUpdateFromDraft(args: {
  planTopic: string;
  planGoal: string;
  draftFinal: Record<string, unknown>;
  draftStrategy: Record<string, unknown> | null;
}): UpdateContentPlanManualInput {
  const postsRoot = args.draftFinal.posts;
  let list: unknown[] = [];
  if (postsRoot && typeof postsRoot === "object" && !Array.isArray(postsRoot)) {
    const inner = (postsRoot as Record<string, unknown>).posts;
    if (Array.isArray(inner)) list = inner;
  }
  const posts = list.map((p, i) =>
    p && typeof p === "object"
      ? generatorPostToManualPost(p as Record<string, unknown>, i)
      : generatorPostToManualPost({}, i)
  );
  return {
    topic: args.planTopic,
    goal: args.planGoal,
    strategy: args.draftStrategy ?? undefined,
    posts,
  };
}
