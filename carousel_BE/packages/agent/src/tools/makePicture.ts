import { processUpload } from '@vb/assets';
import { MakePictureForChatArgsSchema, pageTokens, type MakePictureForChatArgs } from '@vb/schema';
import { BudgetExceededError } from '../models/budget.ts';
import { IMAGE_RULES } from '../nodes/makeImages.ts';
import { styleSheetOf } from '../review/problems.ts';
import type { Runtime } from '../runtime.ts';
import { askedFor } from './asked.ts';
import { textOutput, type AgentTool } from './types.ts';

/** What one picture costs, from models.json. */
export const picturePrice = (rt: Pick<Runtime, 'modelsConfig'>): string => `$${(rt.modelsConfig.image?.usdPerImage ?? 0.06).toFixed(2)}`;

export const makePictureForChatTool: AgentTool<MakePictureForChatArgs> = {
  name: 'make_picture',
  description: 'Make one new picture with the image model. It costs money (about $0.06), so first tell the user the price and what the picture will show, and ask. Call this only after they said yes. It gives the id of the picture; put it on the slides with add_part, arrange or background. One per message. Text in a picture is not possible.',
  schema: MakePictureForChatArgsSchema,
  label: () => 'Making a picture',
  async run(a, s) {
    const { rt, projectId, runId, budget } = s;
    if (s.polishing) return textOutput('Not now: finish the polish with apply_edit.');
    if (!rt.models.canMakeImages) return textOutput('Pictures cannot be made here: that is turned off. The user can add one of their own to the message or in the Pictures panel.');
    const price = picturePrice(rt);
    // The price was said in the last answer, or the user names it now.
    const told = [s.lastReply, s.message].some((t) => t?.includes(price.slice(1)));
    // Code holds to it, not the instructions alone: nobody pays for a picture they did not say yes to.
    if (!askedFor(a.agreed, s.message).asked || !told) return textOutput(`Not made, nothing was paid. First tell the user in your answer that a new picture costs ${price}, say what it will show, and ask whether to make it. When they say yes, call this with their words in "agreed".`);
    if (s.pictureMade) return textOutput('Not made: one picture per message. Offer the next one in your answer, with its price.');
    // Also when it fails: a picture that timed out may be paid for.
    s.pictureMade = true;
    const page = s.draft.design.pages.find((p) => p.id === a.pageId);
    const sheet = await styleSheetOf(rt, projectId, s.draft.design, s.draft.sheet);
    const t = pageTokens(s.draft.design, page);
    const colours = ['bg', 'ink', 'accent'].flatMap((k) => t[k] ?? []).join(', ');
    const prompt = [a.brief.trim(), `Style: ${sheet?.pictures || rt.brand.imageStyle}`, `Colours that suit the slide: ${colours}.`, IMAGE_RULES].join('\n');
    try {
      const made = await rt.models.image({ runId, projectId, node: 'make_image', promptVersion: 'chat', budget }, { prompt, aspect: a.aspect });
      const up = await processUpload(made.png);
      const alt = a.shows.replace(/\s+/g, ' ').trim();
      const asset = await rt.store.saveAsset(projectId, { original: up.original, preview: up.preview, ext: up.ext }, { mime: up.mime, width: up.width, height: up.height, brightness: up.brightness, rights: 'generated', prompt, alt });
      return {
        text: `Made: picture ${asset.id}, ${asset.width}x${asset.height} px. It is in the Pictures panel too. It is on no slide yet: put it there now with add_part, with arrange (picture) in the place of another one, or with background.`,
        image: { png: made.png, detail: 'low', caption: asset.id }, endTurn: false,
      };
    } catch (e) {
      return textOutput(`Not made: ${e instanceof BudgetExceededError ? 'the cost cap of this message is reached' : e instanceof Error ? e.message : String(e)}.`);
    }
  },
};
