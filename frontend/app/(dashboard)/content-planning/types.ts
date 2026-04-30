export type ContentPlanStatus = 'draft' | 'in_progress' | 'completed';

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
}

export interface ContentPlan {
  id: string;
  topic: string;
  goal: string;
  postCount: number;
  status: ContentPlanStatus;
  createdAt: string;
  audiences?: string[];
  audienceNotes?: string;
  insight?: string;
  items: ContentPlanItem[];
}

export interface CreateContentPlanPayload {
  topic: string;
  goal: string;
  postCount: number;
  audiences?: string[];
  audienceNotes?: string;
  knowledgeBase?: KnowledgeBaseInput;
}
