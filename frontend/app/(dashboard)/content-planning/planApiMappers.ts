import { normalizeNarrativeArcValue, normalizeStrategyNarrativeArc } from './narrativeArcNormalize';
import type {
  Agent2PlanSnapshot,
  ContentPlan,
  ContentPlanItem,
  ContentPlanItemStatus,
  ContentPlanItemType,
  ContentPlanStatus,
} from './types';

function toIso(d: unknown): string {
  if (typeof d === 'string') return d;
  if (d instanceof Date) return d.toISOString();
  return new Date().toISOString();
}

function mapDbStatus(s: unknown): ContentPlanStatus {
  const u = String(s ?? 'DRAFT').toUpperCase();
  if (u === 'IN_PROGRESS') return 'in_progress';
  if (u === 'COMPLETED') return 'completed';
  if (u === 'ARCHIVED') return 'archived';
  return 'draft';
}

function mapDbItemType(t: unknown): ContentPlanItemType {
  const u = String(t ?? 'TEXT').toUpperCase();
  if (u === 'CAROUSEL') return 'carousel';
  if (u === 'QUESTION') return 'question';
  return 'text';
}

function mapDbItemStatus(s: unknown): ContentPlanItemStatus {
  const u = String(s ?? 'IDEA').toUpperCase();
  if (u === 'WRITING') return 'writing';
  if (u === 'READY') return 'ready';
  if (u === 'SCHEDULED') return 'scheduled';
  if (u === 'PUBLISHED') return 'published';
  return 'idea';
}

function extractRunPostsArray(value: unknown): Record<string, unknown>[] {
  if (!value || typeof value !== 'object') return [];
  const root = value as Record<string, unknown>;
  if (Array.isArray(root.posts)) {
    return root.posts.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
  }
  if (root.posts && typeof root.posts === 'object') {
    const nested = (root.posts as Record<string, unknown>).posts;
    if (Array.isArray(nested)) {
      return nested.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
    }
  }
  return [];
}

function insightFromLatestRun(latest: Record<string, unknown> | undefined): string | undefined {
  if (!latest) return undefined;
  const strat = latest.strategy;
  if (strat && typeof strat === 'object') {
    const r = (strat as Record<string, unknown>).reasoning;
    if (typeof r === 'string' && r.trim()) return r.trim().slice(0, 380);
    const arc = normalizeNarrativeArcValue((strat as Record<string, unknown>).narrative_arc);
    if (typeof arc === 'string' && arc.trim()) return arc.trim().slice(0, 380);
    if (arc && typeof arc === 'object' && !Array.isArray(arc)) {
      const first = Object.values(arc as Record<string, unknown>).find((v) => typeof v === 'string' && String(v).trim());
      if (typeof first === 'string') return first.trim().slice(0, 380);
    }
  }
  const fin = latest.final;
  if (fin && typeof fin === 'object') {
    const count = extractRunPostsArray(fin).length;
    if (count > 0) {
      return `Series ready: ${count} generated post${count === 1 ? '' : 's'}. Open the plan for full rationale and outlines.`;
    }
  }
  return undefined;
}

function agent2FromLatestRun(latest: Record<string, unknown> | undefined): {
  snapshot?: Agent2PlanSnapshot;
  lastRunId?: string;
} {
  if (!latest) return {};
  const lastRunId = typeof latest.id === 'string' ? latest.id : undefined;
  const strategy =
    latest.strategy && typeof latest.strategy === 'object'
      ? normalizeStrategyNarrativeArc(latest.strategy as Record<string, unknown>)
      : null;
  const finalRoot =
    latest.final && typeof latest.final === 'object' ? (latest.final as Record<string, unknown>) : null;
  const posts = extractRunPostsArray(finalRoot);
  const postsBlob = posts.length ? { posts } : null;
  const hasStrategy = strategy && Object.keys(strategy).length > 0;
  const hasPosts = posts.length > 0;
  if (!hasStrategy && !hasPosts) return { lastRunId };

  const snapshot: Agent2PlanSnapshot = {
    strategy,
    posts: postsBlob,
    errors: Array.isArray(latest.errors) ? latest.errors : undefined,
    routerTrace: Array.isArray(latest.routerTrace) ? latest.routerTrace : undefined,
    knowledgeEmbeddingCount:
      typeof latest.knowledgeEmbeddingCount === 'number' ? latest.knowledgeEmbeddingCount : undefined,
  };
  return { snapshot, lastRunId };
}

function knowledgeFromLatestRun(latest: Record<string, unknown> | undefined): {
  notes?: string[];
  links?: string[];
  assetIds?: string[];
} {
  if (!latest) return {};
  const intake = latest.intake;
  if (!intake || typeof intake !== 'object') return {};
  const kb = (intake as Record<string, unknown>).knowledgeBase;
  if (!kb || typeof kb !== 'object') return {};

  const notesRaw = (kb as Record<string, unknown>).notes;
  const linksRaw = (kb as Record<string, unknown>).links;
  const assetIdsRaw = (kb as Record<string, unknown>).assetIds;
  const notes = Array.isArray(notesRaw) ? notesRaw.map((x) => String(x).trim()).filter(Boolean) : [];
  const links = Array.isArray(linksRaw) ? linksRaw.map((x) => String(x).trim()).filter(Boolean) : [];
  const assetIds = Array.isArray(assetIdsRaw) ? assetIdsRaw.map((x) => String(x).trim()).filter(Boolean) : [];
  return {
    notes: notes.length ? notes : undefined,
    links: links.length ? links : undefined,
    assetIds: assetIds.length ? assetIds : undefined,
  };
}

function mapApiItem(row: Record<string, unknown>, index: number): ContentPlanItem {
  const seq = typeof row.sequence === 'number' ? row.sequence : index;
  return {
    id: typeof row.id === 'string' ? row.id : `item-${index}`,
    dayLabel: `Day ${seq + 1}`,
    title: typeof row.title === 'string' ? row.title : `Post ${index + 1}`,
    type: mapDbItemType(row.type),
    description: typeof row.description === 'string' ? row.description : '',
    status: mapDbItemStatus(row.status),
    post: (row.post as ContentPlanItem['post']) ?? null,
  };
}

/**
 * Full plan row from `GET .../content-plans/:planId` (includes `items` + latest `runs[]`).
 */
export function mapApiContentPlanDetail(row: Record<string, unknown>): ContentPlan {
  const runs = Array.isArray(row.runs) ? (row.runs as Record<string, unknown>[]) : [];
  const latest = runs[0];
  const { snapshot, lastRunId } = agent2FromLatestRun(latest);
  const knowledge = knowledgeFromLatestRun(latest);
  const itemsRaw = Array.isArray(row.items) ? row.items : [];
  const items = itemsRaw.map((it, i) => mapApiItem(it as Record<string, unknown>, i));

  const insight =
    insightFromLatestRun(latest) ??
    (items.length
      ? `${items.length} post outline${items.length === 1 ? '' : 's'} in this series.`
      : 'Content plan — add a run to generate outlines.');

  return {
    id: String(row.id ?? ''),
    topic: String(row.topic ?? ''),
    goal: String(row.goal ?? ''),
    postCount: Number(row.postCount ?? items.length ?? 0) || 0,
    status: mapDbStatus(row.status),
    createdAt: toIso(row.createdAt),
    audiences: Array.isArray(row.audiences) ? (row.audiences as string[]) : undefined,
    audienceNotes: typeof row.audienceNotes === 'string' ? row.audienceNotes : undefined,
    knowledgeNotes: knowledge.notes,
    knowledgeLinks: knowledge.links,
    knowledgeAssetIds: knowledge.assetIds,
    insight,
    items,
    agent2: snapshot,
    lastRunId,
    source: 'api',
  };
}

/**
 * List row from `GET .../content-plans` (includes latest `runs[]` for card subtitle).
 */
export function mapApiContentPlanListRow(row: Record<string, unknown>): ContentPlan {
  const runs = Array.isArray(row.runs) ? (row.runs as Record<string, unknown>[]) : [];
  const latest = runs[0];
  const knowledge = knowledgeFromLatestRun(latest);
  const insight =
    insightFromLatestRun(latest) ??
    `${Number(row.postCount ?? 0) || 0} planned posts — ${String(row.goal ?? 'Series')}.`;

  return {
    id: String(row.id ?? ''),
    topic: String(row.topic ?? ''),
    goal: String(row.goal ?? ''),
    postCount: Number(row.postCount ?? 0) || 0,
    status: mapDbStatus(row.status),
    createdAt: toIso(row.createdAt),
    audiences: Array.isArray(row.audiences) ? (row.audiences as string[]) : undefined,
    audienceNotes: typeof row.audienceNotes === 'string' ? row.audienceNotes : undefined,
    knowledgeNotes: knowledge.notes,
    knowledgeLinks: knowledge.links,
    knowledgeAssetIds: knowledge.assetIds,
    insight,
    items: [],
    agent2: agent2FromLatestRun(latest).snapshot,
    lastRunId: agent2FromLatestRun(latest).lastRunId,
    source: 'api',
  };
}
