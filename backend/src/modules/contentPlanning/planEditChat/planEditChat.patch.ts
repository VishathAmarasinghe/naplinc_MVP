import { createHash } from "crypto";
import type { PlanEditPatchOp } from "./planEditChat.types";

const POST_FIELD =
  "title|angle|goal|hook|cta|why_this_format|type|description|pillar|narrative_phase";
const POST_PATH_RE = new RegExp(
  `^\\/posts\\/posts\\/(\\d+)\\/(${POST_FIELD})$`
);
const STRATEGY_ROOT = /^\/strategy$/;
const ADD_POST_PATH = /^\/posts\/posts\/-$/;
/** Whole post removal: /posts/posts/{index} (0-based) */
const REMOVE_POST_PATH = /^\/posts\/posts\/(\d+)$/;

/**
 * Allow-listed JSON-pointer style paths for chat edits (architecture: patch constraints).
 */
export function isAllowListedPatchPath(path: string, op?: string): boolean {
  const p = path.startsWith("/") ? path : `/${path}`;
  if (op === "remove") {
    return REMOVE_POST_PATH.test(p);
  }
  if (POST_PATH_RE.test(p) || STRATEGY_ROOT.test(p) || ADD_POST_PATH.test(p)) return true;
  return false;
}

/**
 * Apply patch ops to draftFinal / draftStrategy. Mutates copies; returns changed paths.
 */
export function applyAllowListedPatches(
  draftFinal: Record<string, unknown>,
  draftStrategy: Record<string, unknown> | null,
  ops: PlanEditPatchOp[]
): { nextFinal: Record<string, unknown>; nextStrategy: Record<string, unknown> | null; changedPaths: string[] } {
  const nextFinal = JSON.parse(JSON.stringify(draftFinal)) as Record<string, unknown>;
  let nextStrategy = draftStrategy
    ? (JSON.parse(JSON.stringify(draftStrategy)) as Record<string, unknown>)
    : null;
  const changedPaths: string[] = [];

  for (const raw of ops) {
    const op = raw.op;
    const path = raw.path.startsWith("/") ? raw.path : `/${raw.path}`;
    if (!isAllowListedPatchPath(path, op)) {
      continue;
    }

    const removeMatch = path.match(REMOVE_POST_PATH);
    if (removeMatch && op === "remove") {
      const idx = Number(removeMatch[1]);
      const postsRootRm = nextFinal.posts;
      if (!postsRootRm || typeof postsRootRm !== "object" || Array.isArray(postsRootRm)) {
        continue;
      }
      const prRm = postsRootRm as Record<string, unknown>;
      if (!Array.isArray(prRm.posts)) continue;
      const arrRm = prRm.posts as unknown[];
      if (idx < 0 || idx >= arrRm.length) continue;
      arrRm.splice(idx, 1);
      changedPaths.push(`/posts/posts/${idx}`);
      continue;
    }
    if (STRATEGY_ROOT.test(path)) {
      if (op !== "replace") continue;
      if (raw.value !== undefined && typeof raw.value === "object" && !Array.isArray(raw.value)) {
        nextStrategy = { ...(raw.value as Record<string, unknown>) };
        changedPaths.push("/strategy");
      }
      continue;
    }

    if (ADD_POST_PATH.test(path)) {
      if (op !== "add") continue;
      const postsRoot = nextFinal.posts;
      if (!postsRoot || typeof postsRoot !== "object" || Array.isArray(postsRoot)) {
        nextFinal.posts = { posts: [] };
      }
      const pr = nextFinal.posts as Record<string, unknown>;
      if (!Array.isArray(pr.posts)) pr.posts = [];
      (pr.posts as unknown[]).push(raw.value ?? {});
      changedPaths.push(`/posts/posts/${(pr.posts as unknown[]).length - 1}`);
      continue;
    }

    const m = path.match(POST_PATH_RE);
    if (!m || op !== "replace") continue;
    const idx = Number(m[1]);
    const field = m[2]!;
    const postsRoot = nextFinal.posts;
    if (!postsRoot || typeof postsRoot !== "object" || Array.isArray(postsRoot)) {
      nextFinal.posts = { posts: [] };
    }
    const pr = nextFinal.posts as Record<string, unknown>;
    if (!Array.isArray(pr.posts)) pr.posts = [];
    const arr = pr.posts as Record<string, unknown>[];
    while (arr.length <= idx) {
      arr.push({ title: `Post ${arr.length + 1}`, type: "TEXT" });
    }
    arr[idx] = { ...arr[idx], [field]: raw.value };
    changedPaths.push(path);
  }

  return { nextFinal, nextStrategy, changedPaths };
}

export function hashJson(obj: unknown): string {
  return createHash("sha256").update(JSON.stringify(obj ?? null)).digest("hex");
}

export function extractPostsArray(
  finalJson: Record<string, unknown>
): unknown[] | null {
  const posts = finalJson.posts;
  if (!posts || typeof posts !== "object" || Array.isArray(posts)) return null;
  const inner = (posts as Record<string, unknown>).posts;
  return Array.isArray(inner) ? inner : null;
}

export function summarizePatchPaths(ops: PlanEditPatchOp[]): string[] {
  return ops.map((o) => o.path).filter(Boolean);
}

/** Read a post field for scope routing / previews */
export function getPostFieldAt(
  finalJson: Record<string, unknown>,
  index: number,
  field: string
): unknown {
  const arr = extractPostsArray(finalJson);
  if (!arr || !arr[index] || typeof arr[index] !== "object") return undefined;
  return (arr[index] as Record<string, unknown>)[field];
}
