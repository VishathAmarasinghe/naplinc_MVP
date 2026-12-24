import { processUpload } from '@vb/assets';
import { ImageBriefLlmSchema, IMAGE_PROMPT_MAX_CHARS, themeTokens, untrusted, type Concept, type CostEntry } from '@vb/schema';
import type { BranchPicture, GraphState, NodeCtx } from '../graph/types.ts';
import { BudgetExceededError } from '../models/budget.ts';
import { assertFilled } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { conceptTheme } from '../team/design/draftPage.ts';

/** Said to the image model whatever the brief call wrote. */
export const IMAGE_RULES = 'No text, letters, numbers, signs or logos anywhere in the picture. No real or recognisable people.';

/**
 * One picture for one concept, before its design call: a cheap call writes the image prompt from the concept's
 * direction, the brand's image style and the theme colours; the picture is stored as a project asset. Never throws: a
 * concept whose picture failed, or for which the money is out, is designed without one.
 */
export async function makePicture(rt: Runtime, s: GraphState, c: Concept, ctx: NodeCtx = {}): Promise<{ picture: BranchPicture; costs: CostEntry[] }> {
  const costs: CostEntry[] = [];
  const d = c.direction!;
  try {
    const prompt = rt.prompts.load('image_brief');
    const system = assertFilled(rt.prompts.fill(prompt.text, { imageStyle: c.style?.pictures || rt.brand.imageStyle }), 'image_brief prompt');
    const call = { runId: s.runId, projectId: s.projectId, branch: c.id, promptVersion: prompt.version, budget: ctx.budget };
    const theme = c.style?.theme ?? conceptTheme(rt.brand, c);
    const user = [
      untrusted([
        `Image brief: ${d.imageBrief}`, `Idea: ${c.idea}`, `Headline set beside or over the picture: "${c.headline}"`,
        `Direction: family ${d.family}. Bold move: ${d.boldMove}`, `Wireframe:\n${d.wireframe}`, ...(d.avoid ? [`Avoid: ${d.avoid}`] : []),
      ].join('\n'), 'concept'),
      `Theme "${theme}": ${Object.entries(c.style?.tokens ?? themeTokens(rt.brand, theme)).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
    ].join('\n\n');
    const brief = await rt.models.structured({ ...call, node: 'image_brief' }, { schema: ImageBriefLlmSchema, schemaName: 'image_brief', system, user });
    costs.push(brief.cost);
    const text = `${brief.data.prompt.trim().slice(0, IMAGE_PROMPT_MAX_CHARS)}\n${IMAGE_RULES}`;
    const made = await rt.models.image({ ...call, node: 'make_image' }, { prompt: text, aspect: brief.data.aspect });
    costs.push(made.cost);
    const up = await processUpload(made.png);
    const alt = brief.data.alt.replace(/\s+/g, ' ').trim();
    const asset = await rt.store.saveAsset(s.projectId, { original: up.original, preview: up.preview, ext: up.ext }, {
      mime: up.mime, width: up.width, height: up.height, brightness: up.brightness, rights: 'generated', prompt: text, alt,
    });
    return { picture: { assetId: asset.id, alt, width: asset.width, height: asset.height }, costs };
  } catch (err) {
    return { picture: { reason: err instanceof BudgetExceededError ? 'the cost cap of the run' : err instanceof Error ? err.message : String(err) }, costs };
  }
}
