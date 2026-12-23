import { processUpload } from '@vb/assets';
import { ImageBriefLlmSchema, IMAGE_PROMPT_MAX_CHARS, MAX_GENERATED_IMAGES, themeTokens, untrusted, type Concept, type CostEntry } from '@vb/schema';
import type { BranchPicture, GraphState, NodeCtx } from '../graph/types.ts';
import { BudgetExceededError } from '../models/budget.ts';
import { assertFilled } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { conceptTheme } from './design.ts';

/** Said to the image model whatever the brief call wrote. */
export const IMAGE_RULES = 'No text, letters, numbers, signs or logos anywhere in the picture. No real or recognisable people.';

/** The concept's direction asks for a generated picture (vb4 P3.3). */
export const wantsPicture = (c: Concept): boolean => c.direction?.material === 'image' && !!c.direction.imageBrief;

/** Pictures this run may still make: 0 when image generation is off; "three more" shares the run's limit. */
export function picturesLeft(rt: Runtime, s: Pick<GraphState, 'branches'>): number {
  if (!rt.models.canMakeImages) return 0;
  return Math.max(0, MAX_GENERATED_IMAGES - Object.values(s.branches).filter((b) => b.picture?.assetId).length);
}

/** The concepts still to draw that get a picture: the first ones in order, within what the run may still make. */
export function pictureConcepts(rt: Runtime, s: Pick<GraphState, 'branches' | 'concepts'>): string[] {
  return s.concepts.filter((c) => wantsPicture(c) && !s.branches[c.id]).slice(0, picturesLeft(rt, s)).map((c) => c.id);
}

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
    const system = assertFilled(rt.prompts.fill(prompt.text, { imageStyle: rt.brand.imageStyle }), 'image_brief prompt');
    const call = { runId: s.runId, projectId: s.projectId, branch: c.id, promptVersion: prompt.version, budget: ctx.budget };
    const theme = conceptTheme(rt.brand, c);
    const user = [
      untrusted([
        `Image brief: ${d.imageBrief}`, `Idea: ${c.idea}`, `Headline set beside or over the picture: "${c.headline}"`,
        `Direction: family ${d.family}. Bold move: ${d.boldMove}`, `Wireframe:\n${d.wireframe}`, ...(d.avoid ? [`Avoid: ${d.avoid}`] : []),
      ].join('\n'), 'concept'),
      `Theme "${theme}": ${Object.entries(themeTokens(rt.brand, theme)).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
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
