import type { TextPostGenerationPayload } from './postGenerationTypes';

export type FromScratchFormState = {
  idea: string;
  tone: string;
  length: string;
  audienceTags: string[];
};

/**
 * Request body for POST /workspaces/:id/post-generation-runs/stream (from-scratch UI).
 */
export function buildFromScratchPostPayload(
  form: FromScratchFormState
): TextPostGenerationPayload {
  const idea = form.idea.trim();
  return {
    idea,
    topic: idea,
    tone: form.tone,
    length: form.length,
    audience: form.audienceTags.length ? form.audienceTags : undefined,
    contentStyle: 'hook_insight_cta',
    locale: 'en-US',
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
  };
}
