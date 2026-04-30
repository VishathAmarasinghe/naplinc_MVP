import {
  CONTENT_PLAN_STATUSES,
  type ContentPlanStatus,
  type CreateContentPlanInput,
  type CreateContentPlanRunInput,
  type ListContentPlansInput,
} from "./contentPlanning.types";

function sanitizeRequiredString(
  value: unknown,
  field: string,
  maxLength: number
): string {
  if (typeof value !== "string") {
    throw new Error(`${field} is required`);
  }
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${field} is required`);
  }
  if (normalized.length > maxLength) {
    throw new Error(`${field} must be at most ${maxLength} characters`);
  }
  return normalized;
}

function sanitizeOptionalString(
  value: unknown,
  field: string,
  maxLength: number
): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`${field} must be a string`);
  }
  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }
  if (normalized.length > maxLength) {
    throw new Error(`${field} must be at most ${maxLength} characters`);
  }
  return normalized;
}

export function sanitizeCreateContentPlanInput(
  input: unknown
): CreateContentPlanInput {
  if (!input || typeof input !== "object") {
    throw new Error("Request body is required");
  }
  const payload = input as Record<string, unknown>;
  const topic = sanitizeRequiredString(payload.topic, "topic", 200);
  const goal = sanitizeRequiredString(payload.goal, "goal", 160);
  const postCount = Number(payload.postCount);

  if (!Number.isInteger(postCount) || postCount < 1 || postCount > 30) {
    throw new Error("postCount must be an integer between 1 and 30");
  }

  const audienceNotes = sanitizeOptionalString(
    payload.audienceNotes,
    "audienceNotes",
    4000
  );

  let audiences: string[] | undefined;
  if (Array.isArray(payload.audiences)) {
    audiences = payload.audiences
      .filter((x) => typeof x === "string")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 20);
    audiences = audiences.length ? audiences : undefined;
  } else if (payload.audiences !== undefined) {
    throw new Error("audiences must be an array of strings");
  }

  return {
    topic,
    goal,
    postCount,
    audiences,
    audienceNotes,
  };
}

export function sanitizeListContentPlansInput(
  query: unknown
): ListContentPlansInput {
  const params = (query && typeof query === "object"
    ? query
    : {}) as Record<string, unknown>;

  const limitRaw = params.limit;
  const limit =
    typeof limitRaw === "string" || typeof limitRaw === "number"
      ? Number(limitRaw)
      : undefined;
  const normalizedLimit =
    limit === undefined
      ? undefined
      : Math.max(1, Math.min(50, Number.isFinite(limit) ? Math.floor(limit) : 10));

  const cursor =
    typeof params.cursor === "string" && params.cursor.trim()
      ? params.cursor.trim()
      : undefined;

  let status: ContentPlanStatus | undefined;
  if (typeof params.status === "string" && params.status.trim()) {
    const value = params.status.trim() as ContentPlanStatus;
    if (!CONTENT_PLAN_STATUSES.includes(value)) {
      throw new Error(
        `status must be one of: ${CONTENT_PLAN_STATUSES.join(", ")}`
      );
    }
    status = value;
  }

  return {
    limit: normalizedLimit,
    cursor,
    status,
  };
}

export function sanitizeCreateContentPlanRunInput(
  input: unknown
): CreateContentPlanRunInput {
  if (!input || typeof input !== "object") {
    throw new Error("Request body is required");
  }
  const payload = input as Record<string, unknown>;
  if (!payload.intake || typeof payload.intake !== "object") {
    throw new Error("intake is required");
  }
  const intake = payload.intake as Record<string, unknown>;
  const kb = intake.knowledgeBase;
  if (kb !== undefined) {
    if (!kb || typeof kb !== "object") {
      throw new Error("intake.knowledgeBase must be an object");
    }
    const knowledgeBase = kb as Record<string, unknown>;
    const validateStringArray = (value: unknown, field: string) => {
      if (value === undefined) return;
      if (!Array.isArray(value)) {
        throw new Error(`${field} must be an array of strings`);
      }
      if (!value.every((x) => typeof x === "string")) {
        throw new Error(`${field} must be an array of strings`);
      }
    };
    validateStringArray(knowledgeBase.notes, "intake.knowledgeBase.notes");
    validateStringArray(knowledgeBase.links, "intake.knowledgeBase.links");
    validateStringArray(knowledgeBase.assetIds, "intake.knowledgeBase.assetIds");
  }
  return {
    intake: intake as CreateContentPlanRunInput["intake"],
  };
}

export function sanitizeIdempotencyKey(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (Array.isArray(value)) {
    throw new Error("Idempotency-Key header must be a string");
  }
  if (typeof value !== "string") {
    throw new Error("Idempotency-Key header must be a string");
  }
  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }
  if (normalized.length > 128) {
    throw new Error("Idempotency-Key header must be at most 128 characters");
  }
  return normalized;
}
