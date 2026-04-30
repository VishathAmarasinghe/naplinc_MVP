import { CanvasTemplatePublishStatus, CanvasTemplateVisibility } from "@prisma/client";

export type CanvasScenePayload = {
  elements: unknown[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
};

export const ensureScenePayload = (scene: unknown): CanvasScenePayload => {
  if (!scene || typeof scene !== "object") {
    throw new Error("scene must be an object");
  }
  const candidate = scene as Record<string, unknown>;
  if (!Array.isArray(candidate.elements)) {
    throw new Error("scene.elements must be an array");
  }
  return {
    elements: candidate.elements,
    appState:
      candidate.appState && typeof candidate.appState === "object"
        ? (candidate.appState as Record<string, unknown>)
        : undefined,
    files:
      candidate.files && typeof candidate.files === "object"
        ? (candidate.files as Record<string, unknown>)
        : undefined,
  };
};

export const sanitizeTemplateName = (name: unknown): string => {
  if (typeof name !== "string") {
    throw new Error("name is required");
  }
  const next = name.trim();
  if (!next) {
    throw new Error("name is required");
  }
  if (next.length > 160) {
    throw new Error("name must be at most 160 characters");
  }
  return next;
};

export const sanitizeCanvasTypeKey = (canvasTypeKey: unknown): string => {
  if (typeof canvasTypeKey !== "string") {
    throw new Error("canvasTypeKey is required");
  }
  const next = canvasTypeKey.trim();
  if (!next) {
    throw new Error("canvasTypeKey is required");
  }
  if (next.length > 80) {
    throw new Error("canvasTypeKey must be at most 80 characters");
  }
  return next;
};

export const sanitizeDescription = (description: unknown): string | null => {
  if (description == null) {
    return null;
  }
  if (typeof description !== "string") {
    throw new Error("description must be a string");
  }
  const next = description.trim();
  if (!next) {
    return null;
  }
  if (next.length > 2000) {
    throw new Error("description must be at most 2000 characters");
  }
  return next;
};

export const sanitizeTags = (tags: unknown): string[] => {
  if (!Array.isArray(tags)) {
    return [];
  }
  return tags
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((value) => value.length > 0)
    .slice(0, 20);
};

export const parseTemplateVisibility = (
  visibility: unknown,
): CanvasTemplateVisibility => {
  if (typeof visibility !== "string") {
    throw new Error("visibility is required");
  }
  if (
    visibility !== CanvasTemplateVisibility.PRIVATE &&
    visibility !== CanvasTemplateVisibility.WORKSPACE &&
    visibility !== CanvasTemplateVisibility.PUBLISHED
  ) {
    throw new Error("Invalid visibility");
  }
  return visibility;
};

export const parseTemplatePublishStatus = (
  value: unknown,
): CanvasTemplatePublishStatus => {
  if (typeof value !== "string") {
    throw new Error("publishStatus is required");
  }
  if (
    value !== CanvasTemplatePublishStatus.DRAFT &&
    value !== CanvasTemplatePublishStatus.PENDING &&
    value !== CanvasTemplatePublishStatus.APPROVED &&
    value !== CanvasTemplatePublishStatus.REJECTED
  ) {
    throw new Error("Invalid publishStatus");
  }
  return value;
};

export const parseLimit = (value: unknown, fallback = 20) => {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.max(1, Math.min(100, Math.floor(n)));
};
