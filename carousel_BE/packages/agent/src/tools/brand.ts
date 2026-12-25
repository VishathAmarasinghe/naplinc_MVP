import { myLookOps, type HandCommand } from '@vb/hands/node';
import { BrandArgsSchema, firstBrand, type BrandArgs } from '@vb/schema';
import { brandKit } from '@vb/store';
import { useHands } from '../edit/hands.ts';
import { askedFor } from './asked.ts';
import { pagesOf, told } from './told.ts';
import { textOutput, type AgentTool } from './types.ts';

const EMPTY = 'The user has not entered their brand yet. They do that once, in the Brand panel on the left: name, handle, photo, company, logo, colours and fonts. Tell them; do not write a name for them.';

export const brandTool: AgentTool<BrandArgs> = {
  name: 'brand',
  description: 'Put the user\'s own brand on the slides, as in the Brand panel: their name, photo or logo, their colours and fonts, and which slides show the name line, the page number, the swipe sign and the like and comment icons, and in which form.',
  schema: BrandArgsSchema,
  label: (a) => a.summary || 'Putting your brand on the slides',
  async run(a, s) {
    const before = s.draft.design;
    const kit = await brandKit(s.rt.store, firstBrand(s.rt.brand)).read();
    if (!a.steps.length) return textOutput('Nothing was changed. No steps given.');
    const wish = askedFor(a.asked, s.message);
    const all = { applied: [], opened: [], skipped: [] } as Parameters<typeof told>[2];
    const lines: string[] = [];
    const add = (out: Parameters<typeof told>[2]) => { all.applied.push(...out.applied); all.opened.push(...out.opened); all.skipped.push(...out.skipped); };
    for (const x of a.steps) {
      const on = pagesOf(s.draft.design, 'pageIds' in x ? x.pageIds : null);
      if ('why' in on) { lines.push(on.why); continue; }
      if (!kit.revision && (x.do === 'use' || x.do === 'look')) { lines.push(EMPTY); continue; }
      if (x.do === 'look') {
        if (!kit.colors && !kit.fonts) { lines.push('The user saved no colours and fonts of their own. The Brand panel can keep the ones of this carousel.'); continue; }
        const scopes = x.pageIds?.length ? on.ids.map((pageId) => ({ pageId })) : ['all' as const];
        for (const scope of scopes) add(s.draft.apply(myLookOps(s.draft.design, kit, scope), wish.asked ? () => true : undefined));
        lines.push('Their colours and fonts are on it.');
        continue;
      }
      const pageId = on.ids[0]!;
      const command: HandCommand = x.do === 'use' ? { pageId, do: 'brand' }
        : x.do === 'name_line' ? { pageId, do: 'who', pageIds: on.ids, what: x.show }
          : x.do === 'sign' ? { pageId, do: 'sign', sign: { swipe: 'swipe', page_number: 'page', like_and_comment: 'engage' }[x.sign] as 'swipe' | 'page' | 'engage', pageIds: on.ids, on: x.on }
            : { pageId, do: 'form', form: { shape: x.shape, fill: x.fill } };
      const out = await useHands(s, [command], { asked: wish.asked, here: false });
      add(out);
      lines.push(...out.notices, out.applied.length ? `Done: ${x.do.replace('_', ' ')}.` : `${x.do.replace('_', ' ')}: nothing changed, it is so already.`);
    }
    return textOutput(await told(s, before, all, wish.note, lines));
  },
};
