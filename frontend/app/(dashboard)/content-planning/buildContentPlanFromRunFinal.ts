import { normalizeNarrativeArcValue, normalizeStrategyNarrativeArc } from './narrativeArcNormalize';
import type {
  Agent2PlanSnapshot,
  ContentPlan,
  ContentPlanItem,
  ContentPlanItemType,
  CreateContentPlanPayload,
} from './types';

function mapLinkedInFormatToItemType(format: unknown): ContentPlanItemType {
  const u = String(format ?? '').toUpperCase();
  if (u === 'QUESTION') return 'question';
  if (u === 'CAROUSEL' || u === 'MULTI_IMAGE' || u === 'IMAGE' || u === 'VIDEO' || u === 'DOCUMENT') {
    return 'carousel';
  }
  return 'text';
}

export type BuildContentPlanFromRunOptions = {
  runId?: string;
};

/**
 * Maps agent2 `done.final` (esp. `final.posts.posts[]`) into the content-planning UI model.
 */
export function buildContentPlanFromRunFinal(
  planId: string,
  brief: CreateContentPlanPayload,
  final: Record<string, unknown> | null | undefined,
  options?: BuildContentPlanFromRunOptions
): ContentPlan {
  const postsEnvelope = final?.posts as { posts?: unknown[] } | undefined;
  const raw = Array.isArray(postsEnvelope?.posts) ? postsEnvelope.posts : [];

  const items: ContentPlanItem[] = raw.map((entry, index) => {
    const o = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const title =
      typeof o.title === 'string' && o.title.trim()
        ? o.title.trim()
        : `Post ${index + 1}`;
    const hook = typeof o.hook === 'string' ? o.hook.trim() : '';
    const angle = typeof o.angle === 'string' ? o.angle.trim() : '';
    const description = hook || angle || title;

    return {
      id: `${planId}-item-${index + 1}`,
      dayLabel: `Day ${index + 1}`,
      title,
      type: mapLinkedInFormatToItemType(o.type),
      description,
      status: 'idea',
    };
  });

  const strategy = final?.strategy as Record<string, unknown> | undefined;
  let insight: string | undefined;
  if (strategy && typeof strategy === 'object') {
    const r = strategy.reasoning;
    if (typeof r === 'string' && r.trim()) insight = r.trim().slice(0, 420);
    const arc = normalizeNarrativeArcValue(strategy.narrative_arc);
    if (!insight && typeof arc === 'string' && arc.trim()) insight = arc.trim().slice(0, 420);
    if (!insight && arc && typeof arc === 'object' && !Array.isArray(arc)) {
      const first = Object.values(arc as Record<string, unknown>).find((v) => typeof v === 'string' && String(v).trim());
      if (typeof first === 'string') insight = first.trim().slice(0, 420);
    }
  }

  if (!insight) {
    insight =
      items.length > 0
        ? `Generated ${items.length} post outline${items.length === 1 ? '' : 's'} aligned to your brief.`
        : 'Your series shell was created; generation did not return post rows — try again or adjust inputs.';
  }

  let agent2: Agent2PlanSnapshot | undefined;
  if (final && typeof final === 'object') {
    const strat = final.strategy;
    const postsRoot = final.posts;
    agent2 = {
      strategy: strat && typeof strat === 'object' ? normalizeStrategyNarrativeArc(strat as Record<string, unknown>) : null,
      posts: postsRoot && typeof postsRoot === 'object' ? (postsRoot as Record<string, unknown>) : null,
      errors: Array.isArray(final.errors) ? final.errors : undefined,
      routerTrace: Array.isArray(final.routerTrace) ? final.routerTrace : undefined,
      knowledgeEmbeddingCount:
        typeof final.knowledgeEmbeddingCount === 'number' ? final.knowledgeEmbeddingCount : undefined,
    };
  }

  return {
    id: planId,
    topic: brief.topic,
    goal: brief.goal,
    postCount: brief.postCount,
    status: items.length ? 'in_progress' : 'draft',
    createdAt: new Date().toISOString(),
    audiences: brief.audiences,
    audienceNotes: brief.audienceNotes,
    knowledgeNotes: Array.isArray(brief.knowledgeBase?.notes) ? brief.knowledgeBase?.notes : undefined,
    knowledgeLinks: Array.isArray(brief.knowledgeBase?.links) ? brief.knowledgeBase?.links : undefined,
    insight,
    lastRunId: options?.runId,
    agent2,
    source: 'session',
    items:
      items.length > 0
        ? items
        : Array.from({ length: brief.postCount }).map((_, index) => ({
            id: `${planId}-item-${index + 1}`,
            dayLabel: `Day ${index + 1}`,
            title: `Post idea ${index + 1}: ${brief.topic}`,
            type: 'text' as const,
            description: 'Placeholder — generation returned no structured posts.',
            status: 'idea' as const,
          })),
  };
}
