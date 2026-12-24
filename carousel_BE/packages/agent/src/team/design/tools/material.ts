import { iconCandidates } from '@vb/assets';
import { FindIconArgsSchema, MAX_GENERATED_IMAGES, MakePictureArgsSchema, type FindIconArgs, type MakePictureArgs } from '@vb/schema';
import { makePicture } from '../../../nodes/makeImages.ts';
import type { TeamTool } from '../../loop.ts';
import { pictureOnce } from '../pictures.ts';
import { conceptOf, type DesignCtx, type DesignWork } from '../state.ts';

const ICONS_SHOWN = 3;

export function findIconTool(ctx: DesignCtx): TeamTool<FindIconArgs, DesignWork> {
  return {
    name: 'find_icon',
    description: 'Find real icons for a meaning when an icon matters to the slide or the one you got does not fit. For ordinary icons you do not need this: data-icon with 1 to 3 words picks the best one.',
    schema: FindIconArgsSchema,
    label: (a) => `Looking for an icon: ${a.meaning}`,
    run: async ({ meaning }) => {
      const names = iconCandidates(ctx.rt.icons, meaning, ICONS_SHOWN);
      return { text: names.length ? `Icons for "${meaning}", best first: ${names.join(', ')}. Use one as data-icon="${names[0]}".` : `No icon for "${meaning}". Try a simpler word for the thing itself.` };
    },
  };
}

export function makePictureTool(ctx: DesignCtx): TeamTool<MakePictureArgs, DesignWork> {
  return {
    name: 'make_picture',
    description: `Make one picture, for people, hands, food, rooms and real objects: what cannot be drawn with clean shapes. It costs money and the whole carousel has at most ${MAX_GENERATED_IMAGES}, so describe it well the first time. Its style comes from the style sheet; describe only what it shows. Text in a picture is not possible.`,
    schema: MakePictureArgsSchema,
    label: () => 'Making a picture',
    run: async ({ brief }, w, { callId, budget }) => {
      if (!w.conceptId) return { text: 'Plan the three directions first, with plan_directions.' };
      const { rt, s } = ctx;
      const concept = conceptOf(w);
      const picture = await pictureOnce(rt, s.projectId, s.runId, callId, async () =>
        (await makePicture(rt, s, { ...concept, direction: { ...concept.direction!, material: 'image', imageBrief: brief } }, { budget })).picture);
      if (!picture) return { text: 'Not made: this carousel has no picture left. Use a drawing, an icon or type.' };
      if (!picture.assetId) return { text: `Not made: ${picture.reason}. Go on without a picture, or describe a simpler one.` };
      const asset = (await rt.store.listAssets(s.projectId))[picture.assetId]!;
      return {
        text: `Made: image ${picture.assetId}, ${picture.width}×${picture.height} px. It shows: ${picture.alt}\nPlace it with <div data-image="${picture.assetId}" data-focus="0.5,0.4" style="width:…px;height:…px"></div>; for a picture behind the whole slide, place it first in the root at 0,0 with 1080×1350. Look where it is calm before you put words on it.`,
        images: [{ file: `assets/${asset.preview}`, detail: 'low', caption: `image ${picture.assetId}` }], patch: { pictures: [...w.pictures, picture.assetId] },
      };
    },
  };
}
