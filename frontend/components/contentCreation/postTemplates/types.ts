export type PostTemplateSharedSettings = {
  tone: string;
  length: string;
  audienceTags: string[];
};

export type PostTemplateUiPhase = 'form' | 'agents';

export const POST_TEMPLATE_SOURCE = 'post_template' as const;
