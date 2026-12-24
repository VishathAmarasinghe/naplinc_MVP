import { SeeCarouselArgsSchema, type SeeCarouselArgs } from '@vb/schema';
import type { ImageRef } from '../../history.ts';
import type { TeamTool } from '../../loop.ts';
import { allSlidesPicture, drawnSlides } from '../carousel.ts';
import { currentOf, type DesignCtx, type DesignWork } from '../state.ts';

/** Which version of every slide is current: equal while nothing changed. */
export const versionsKey = (w: Pick<DesignWork, 'slides' | 'current'>): string => w.slides.map((id) => `${id}.${w.current[id] ?? 0}`).join(' ');

/** All slides side by side, as they stand now. The file is named by the versions, so an older picture stays what it was. */
export async function carouselPicture(ctx: DesignCtx, w: DesignWork): Promise<ImageRef> {
  const file = `concepts/${w.conceptId}/together/${w.slides.map((id) => w.current[id] ?? 0).join('-')}.png`;
  await ctx.rt.store.writeProjectFile(ctx.s.projectId, file, await allSlidesPicture(ctx, w));
  return { file, detail: 'high', caption: `all slides together (${versionsKey(w)})` };
}

/** Every slide in one picture (docs/carousel-plan.md 3.2): drawn apart, they are judged together. */
export function seeCarouselTool(ctx: DesignCtx): TeamTool<SeeCarouselArgs, DesignWork> {
  return {
    name: 'see_carousel',
    description: 'See all your slides in one picture, in their order, as a person swipes through them. Use it to judge what no single slide shows: whether they look like one carousel, whether the rhythm changes, and which one is weakest.',
    schema: SeeCarouselArgsSchema,
    label: () => 'Looking at all slides together',
    run: async (_args, w) => {
      if (!w.conceptId) return { text: 'Plan the three directions first, with plan_directions.' };
      const drawn = drawnSlides(w);
      if (!drawn.length) return { text: 'No slide is drawn yet.' };
      const line = (id: string) => {
        const v = currentOf(w, id);
        return `- ${id}: ${v ? `version ${v.n}, ${v.layout}, background ${v.background}${v.blocked.length ? `, blocked: ${v.blocked.join(' ')}` : ''}` : 'not drawn yet'}`;
      };
      return { text: `All slides, left to right and top to bottom:\n${w.slides.map(line).join('\n')}`, images: [await carouselPicture(ctx, w)], patch: { seen: versionsKey(w) } };
    },
  };
}
