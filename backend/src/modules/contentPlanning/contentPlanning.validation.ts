import {
  CONTENT_PLAN_STATUSES,
  CONTENT_PLAN_MANUAL_POST_TYPES,
  CONTENT_PLAN_STATUS_UPDATE_VALUES,
  type ContentPlanStatus,
  type CreateContentPlanInput,
  type CreateContentPlanRunInput,
  type ListContentPlansInput,
  type UpdateContentPlanManualInput,
  type UpdateContentPlanStatusInput,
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
  const chatHistory = intake.chatHistory;
  if (chatHistory !== undefined) {
    if (!Array.isArray(chatHistory)) {
      throw new Error("intake.chatHistory must be an array");
    }
    const MAX_CHAT_HISTORY_ITEMS = 40;
    if (chatHistory.length > MAX_CHAT_HISTORY_ITEMS) {
      throw new Error(`intake.chatHistory must be at most ${MAX_CHAT_HISTORY_ITEMS} items`);
    }
    for (const [index, message] of chatHistory.entries()) {
      if (!message || typeof message !== "object") {
        throw new Error(`intake.chatHistory[${index}] must be an object`);
      }
      const row = message as Record<string, unknown>;
      if (
        row.role !== "user" &&
        row.role !== "assistant" &&
        row.role !== "system"
      ) {
        throw new Error(
          `intake.chatHistory[${index}].role must be one of user, assistant, system`
        );
      }
      if (typeof row.content !== "string" || !row.content.trim()) {
        throw new Error(`intake.chatHistory[${index}].content is required`);
      }
      if (row.content.trim().length > 4000) {
        throw new Error(
          `intake.chatHistory[${index}].content must be at most 4000 characters`
        );
      }
      if (row.timestamp !== undefined && typeof row.timestamp !== "string") {
        throw new Error(`intake.chatHistory[${index}].timestamp must be a string`);
      }
    }
  }

  let agent2: CreateContentPlanRunInput["agent2"];
  if (payload.agent2 !== undefined) {
    if (!payload.agent2 || typeof payload.agent2 !== "object") {
      throw new Error("agent2 must be an object");
    }
    const a2 = payload.agent2 as Record<string, unknown>;
    if (
      a2.includeKnowledgeIngestion !== undefined &&
      typeof a2.includeKnowledgeIngestion !== "boolean"
    ) {
      throw new Error("agent2.includeKnowledgeIngestion must be a boolean");
    }
    agent2 = {
      includeKnowledgeIngestion:
        typeof a2.includeKnowledgeIngestion === "boolean"
          ? a2.includeKnowledgeIngestion
          : undefined,
    };
  }

  return {
    intake: intake as CreateContentPlanRunInput["intake"],
    ...(agent2 !== undefined ? { agent2 } : {}),
  };
}

export function sanitizeUpdateContentPlanStatusInput(
  input: unknown
): UpdateContentPlanStatusInput {
  if (!input || typeof input !== "object") {
    throw new Error("Request body is required");
  }
  const payload = input as Record<string, unknown>;
  if (typeof payload.status !== "string" || !payload.status.trim()) {
    throw new Error("status is required");
  }
  const value = payload.status.trim().toLowerCase();
  if (
    !CONTENT_PLAN_STATUS_UPDATE_VALUES.includes(
      value as (typeof CONTENT_PLAN_STATUS_UPDATE_VALUES)[number]
    )
  ) {
    throw new Error(
      `status must be one of: ${CONTENT_PLAN_STATUS_UPDATE_VALUES.join(", ")}`
    );
  }
  return {
    status: value as UpdateContentPlanStatusInput["status"],
  };
}

export function sanitizeUpdateContentPlanManualInput(
  input: unknown
): UpdateContentPlanManualInput {
  if (!input || typeof input !== "object") {
    throw new Error("Request body is required");
  }
  const payload = input as Record<string, unknown>;
  const topic = sanitizeRequiredString(payload.topic, "topic", 200);
  const goal = sanitizeRequiredString(payload.goal, "goal", 160);
  if (!Array.isArray(payload.posts)) {
    throw new Error("posts is required");
  }
  if (payload.posts.length < 1 || payload.posts.length > 50) {
    throw new Error("posts must contain between 1 and 50 rows");
  }

  const posts = payload.posts.map((raw, index) => {
    if (!raw || typeof raw !== "object") {
      throw new Error(`posts[${index}] must be an object`);
    }
    const row = raw as Record<string, unknown>;
    const title = sanitizeRequiredString(row.title, `posts[${index}].title`, 500);
    const typeRaw = sanitizeRequiredString(row.type, `posts[${index}].type`, 32).toLowerCase();
    if (!CONTENT_PLAN_MANUAL_POST_TYPES.includes(typeRaw as (typeof CONTENT_PLAN_MANUAL_POST_TYPES)[number])) {
      throw new Error(
        `posts[${index}].type must be one of: ${CONTENT_PLAN_MANUAL_POST_TYPES.join(", ")}`
      );
    }
    const normalized: Record<string, unknown> = {
      ...row,
      title,
      type: typeRaw as (typeof CONTENT_PLAN_MANUAL_POST_TYPES)[number],
      angle: sanitizeOptionalString(row.angle, `posts[${index}].angle`, 4000),
      goal: sanitizeOptionalString(row.goal, `posts[${index}].goal`, 200),
      hook: sanitizeOptionalString(row.hook, `posts[${index}].hook`, 4000),
      cta: sanitizeOptionalString(row.cta, `posts[${index}].cta`, 4000),
      why_this_format: sanitizeOptionalString(
        row.why_this_format,
        `posts[${index}].why_this_format`,
        4000
      ),
      description: sanitizeOptionalString(
        row.description,
        `posts[${index}].description`,
        8000
      ),
    };
    return normalized as UpdateContentPlanManualInput["posts"][number];
  });

  let strategy: Record<string, unknown> | null | undefined = undefined;
  if (payload.strategy !== undefined) {
    if (payload.strategy === null) {
      strategy = null;
    } else if (typeof payload.strategy === "object" && !Array.isArray(payload.strategy)) {
      strategy = payload.strategy as Record<string, unknown>;
    } else {
      throw new Error("strategy must be an object or null");
    }
  }

  let knowledgeBase:
    | {
        notes?: string[];
        links?: string[];
        assetIds?: string[];
      }
    | undefined = undefined;
  if (payload.knowledgeBase !== undefined) {
    if (!payload.knowledgeBase || typeof payload.knowledgeBase !== "object" || Array.isArray(payload.knowledgeBase)) {
      throw new Error("knowledgeBase must be an object");
    }
    const kb = payload.knowledgeBase as Record<string, unknown>;
    const notes = Array.isArray(kb.notes)
      ? kb.notes.map((x) => sanitizeOptionalString(x, "knowledgeBase.notes[]", 8000)).filter(Boolean) as string[]
      : undefined;
    const links = Array.isArray(kb.links)
      ? kb.links.map((x) => sanitizeOptionalString(x, "knowledgeBase.links[]", 2000)).filter(Boolean) as string[]
      : undefined;
    const assetIds = Array.isArray(kb.assetIds)
      ? kb.assetIds.map((x) => sanitizeOptionalString(x, "knowledgeBase.assetIds[]", 128)).filter(Boolean) as string[]
      : undefined;
    knowledgeBase = {
      ...(notes?.length ? { notes } : {}),
      ...(links?.length ? { links } : {}),
      ...(assetIds?.length ? { assetIds } : {}),
    };
  }

  return {
    topic,
    goal,
    strategy,
    knowledgeBase,
    posts,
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
