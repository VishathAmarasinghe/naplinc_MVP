import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { FOOTER_ZONE, type Concept } from '@vb/schema';
import type { Runtime } from '../runtime.ts';
import { pickConceptNode } from '../graph/interrupts.ts';
import { versionDir } from './design/page.ts';
import { currentOf, lookSlides } from './design/state.ts';
import type { ImageRef } from './history.ts';
import type { TeamState, TeamUpdate } from './state.ts';

/**
 * "The cover of look 1 with the slides of look 3" (docs/carousel-plan.md 3.3): the look named for the slides leads and gives
 * the style; the cover is drawn again to match it, as one more slide. The covers of the looks stay as they are.
 */

/** The user's pick; for a mix, the leading look with the title of the other cover, and where its cover comes from. */
export async function pickNode(s: TeamState, _config?: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const u = await pickConceptNode(s) as TeamUpdate;
  const { chosenConceptId: id, coverOf } = u;
  if (!id || !coverOf) return u;
  const lead = s.concepts.find((c) => c.id === id)!;
  const other = s.concepts.find((c) => c.id === coverOf)!;
  const talk = s.talks[id]!;
  const { title, coverOptions } = { title: talk.words.storyline.slides[0]!.title.text, coverOptions: talk.words.storyline.coverOptions };
  // The title of the other cover, unless that look's own conversation changed it to words this look does not have.
  const headline = [title, ...coverOptions.map((o) => o.text)].includes(other.headline) ? other.headline : lead.headline;
  const mixed: Concept = {
    ...lead, headline,
    style: { ...lead.style!, origin: { leader: null, lenders: [], why: '', ...lead.style!.origin, way: 'combined', coverFrom: coverOf } },
  };
  const swap = (all: Concept[]) => all.map((c) => (c.id === id ? mixed : c));
  return { ...u, concepts: swap(s.concepts), talks: { [id]: { ...talk, work: { ...talk.work, concepts: swap(talk.work.concepts) } } } };
}

/** Whether this slide is the cover the user wants from another look. */
export const coverToRedraw = (s: TeamState, slideId: string): string | null =>
  (s.coverOf && s.chosenConceptId && s.coverOf !== s.chosenConceptId && slideId === lookSlides(s)[0] ? s.coverOf : null);

/** What the designer of that cover starts from: the other cover, as a picture and as HTML, and what to do with it. */
export async function redrawTask(rt: Runtime, s: TeamState, from: string, lead: Concept): Promise<{ text: string; image: ImageRef }> {
  const { work } = s.talks[from]!;
  const [cover] = lookSlides(s);
  const now = currentOf(work, cover)!;
  let drawn = now;
  while (drawn.by === 'edit' && drawn.from !== null) drawn = work.versions.find((v) => v.slideId === cover && v.n === drawn.from)!;
  const html = await rt.store.readProjectFile(s.projectId, `${versionDir(from, 0, drawn.n)}/page.html`);
  const other = s.concepts.find((c) => c.id === from)!;
  return {
    image: { file: `${versionDir(from, 0, now.n)}/page.png`, detail: 'high', caption: `the cover of look ${from}, which the user wants here` },
    text: [
      `The user wants the cover of look ${from} with the slides of this look, ${lead.id}. Draw that cover again so that it belongs to these slides.`,
      `Keep what makes it that cover: its idea ("${other.idea}"), its main visual (${other.mainVisual}), its composition and its title "${lead.headline}".`,
      'Take from this look: the colours, the fonts, the sizes, the line width, the corners and the way of drawing. Beside the next slide it must look as if the same hand drew both.',
      `The footer zone (below y ${FOOTER_ZONE.top}) follows this look too.`,
      `Its HTML, in the style of ${from}:\n\`\`\`html\n${html?.toString('utf8') ?? '(missing)'}\n\`\`\`${now === drawn ? '' : '\nIt was changed after this HTML; the picture shows how it is now.'}`,
    ].join('\n'),
  };
}
