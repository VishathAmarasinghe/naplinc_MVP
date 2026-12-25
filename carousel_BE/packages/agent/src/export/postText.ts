import { FOOTER_NAME, isBrandPart, PAGE_FOOTER_NAME, StorylineSchema, type Design, type Node, type ProjectMeta, type Storyline } from '@vb/schema';
import { readSlides } from '../edit/carousel.ts';
import { withProjectLock } from '@vb/store';
import type { Runtime } from '../runtime.ts';

/** What goes with the slides when they are posted: the text of the post, and what each slide says and shows for people who cannot see it. */

/** The text of the post. The content agent writes it with the storyline; chat may change it. */
export const POST_TEXT_FILE = 'source/post.txt';
export const POST_LABEL = 'Text of the post';

/** For a carousel made before there was a post text: its promise, its message and what to do next. */
export const plainPostText = (s: Pick<Storyline, 'slides' | 'coreMessage' | 'callToAction'>): string => [s.slides[0]?.title.text, s.coreMessage, s.callToAction].filter(Boolean).join('\n\n');

async function saved<T>(rt: Runtime, projectId: string, file: string, schema: { safeParse(v: unknown): { success: boolean; data?: T } }): Promise<T | null> {
  const buf = await rt.store.readProjectFile(projectId, file);
  if (!buf) return null;
  try { return schema.safeParse(JSON.parse(buf.toString('utf8'))).data ?? null; } catch { return null; }
}

export async function readPostText(rt: Runtime, projectId: string): Promise<string> {
  const buf = await rt.store.readSide(projectId, 'post');
  // An empty one is the user's choice: they took the words out.
  if (buf) return buf.toString('utf8').trim();
  const story = await saved<Storyline>(rt, projectId, 'source/storyline.json', StorylineSchema);
  return story ? plainPostText(story) : '';
}

/** The new text as a version of the carousel, so that undo and the list of versions know it. Null: it was the same. */
export async function savePostText(rt: Pick<Runtime, 'store'>, projectId: string, text: string, author: 'user' | 'agent'): Promise<ProjectMeta | null> {
  return withProjectLock(rt.store, projectId, async () => {
    if ((await rt.store.readSide(projectId, 'post'))?.toString('utf8').trim() === text.trim()) return null;
    return rt.store.saveVersion(projectId, await rt.store.loadDesign(projectId), { author, label: POST_LABEL, sides: { post: `${text.trim()}\n` } });
  });
}

const wordsOf = (n: Node): string[] => {
  if (n.name === PAGE_FOOTER_NAME || n.name === FOOTER_NAME || n.name === 'Signature' || n.role === 'decoration' || isBrandPart(n) || n.hidden) return [];
  const x = n as Node & { runs?: { text: string }[]; children?: Node[] };
  const own = Array.isArray(x.runs) ? x.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim() : '';
  return [...(own ? [own] : []), ...(x.children ?? []).flatMap(wordsOf)];
};
const sentence = (t: string) => (/[.!?:…]$/.test(t) ? t : `${t}.`);

/** A bare step number says nothing to a listener. A person listening needs the words of the slide first, then what is drawn. Words come from the slide as it is; the drawing from its plan. */
export function altTexts(design: Design, visuals: Record<string, string>): { pageId: string; text: string }[] {
  return design.pages.map((p, i) => {
    const seen = new Set<string>();
    const words = wordsOf(p.root).filter((t) => !/^\d{1,2}$/.test(t) && !seen.has(t) && seen.add(t));
    const drawn = visuals[p.id]?.trim();
    return { pageId: p.id, text: [`Slide ${i + 1} of ${design.pages.length}.`, ...words.map(sentence), ...(drawn ? [`The picture: ${sentence(drawn)}`] : [])].join(' ') };
  });
}

export async function readAltTexts(rt: Runtime, projectId: string, design: Design): Promise<{ pageId: string; text: string }[]> {
  const [slides, concept] = await Promise.all([
    readSlides(rt, projectId),
    saved<{ mainVisual?: string }>(rt, projectId, 'source/concept.json', { safeParse: (v) => ({ success: true, data: v as { mainVisual?: string } }) }),
  ]);
  const cover = design.pages[0]?.id ?? '';
  return altTexts(design, { ...Object.fromEntries(Object.entries(slides).map(([id, x]) => [id, x.plan?.visual ?? ''])), ...(slides[cover]?.plan ? {} : { [cover]: concept?.mainVisual ?? '' }) });
}
