export type ContentPlanStatus = 'draft' | 'in_progress' | 'completed' | 'archived';

export type ContentPlanItemType = 'text' | 'carousel' | 'question';

export type ContentPlanItemStatus = 'idea' | 'writing' | 'ready' | 'scheduled' | 'published';

export interface KnowledgeBaseInput {
  notes?: string[];
  links?: string[];
  files?: File[];
}

export interface ContentPlanItem {
  id: string;
  dayLabel: string;
  title: string;
  type: ContentPlanItemType;
  description: string;
  status: ContentPlanItemStatus;
  /** The post that was written for this item. */
  post?: { id: string; statusName: string; statusGroup: string } | null;
}

/** Agent2 orchestrator output persisted on `ContentPlanRun` and sent in SSE `done.final`. */
export type Agent2PlanSnapshot = {
  strategy: Record<string, unknown> | null;
  /** Usually `{ posts: unknown[] }` matching the generator schema. */
  posts: Record<string, unknown> | null;
  errors?: unknown[];
  routerTrace?: unknown[];
  knowledgeEmbeddingCount?: number;
};

export interface ContentPlan {
  id: string;
  topic: string;
  goal: string;
  postCount: number;
  status: ContentPlanStatus;
  createdAt: string;
  audiences?: string[];
  audienceNotes?: string;
  knowledgeNotes?: string[];
  knowledgeLinks?: string[];
  knowledgeAssetIds?: string[];
  insight?: string;
  items: ContentPlanItem[];
  /** Latest completed agent2 bundle (strategy + post plan JSON). */
  agent2?: Agent2PlanSnapshot;
  lastRunId?: string;
  /** Where this plan object was built (for debugging / fallbacks). */
  source?: 'api' | 'mock' | 'session';
}

export interface CreateContentPlanPayload {
  topic: string;
  goal: string;
  postCount: number;
  audiences?: string[];
  audienceNotes?: string;
  knowledgeBase?: KnowledgeBaseInput;
}
