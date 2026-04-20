import { runBriefAgent } from './postGeneration.briefAgent';
import { normalizeTextPostIntake } from './postGeneration.normalize';
import type { NormalizedTextPostIntake, PipelineArtifacts, TextPostIntakeRaw } from './postGeneration.types';
import { validatePostText } from './postGeneration.validate';
import { runWriterAgent } from './postGeneration.writerAgent';

export async function runTextPostPipeline(raw: TextPostIntakeRaw): Promise<PipelineArtifacts> {
  const normalized: NormalizedTextPostIntake = normalizeTextPostIntake(raw);
  const brief = await runBriefAgent(normalized);
  const draft = await runWriterAgent(normalized, brief);
  const validation = validatePostText(draft, normalized);
  return {
    normalized,
    brief,
    draft,
    final: {
      postText: draft.post_text,
      hookLine: draft.hook_line,
      ctaLine: draft.cta_line,
      variants: draft.variants,
    },
    validation,
  };
}
