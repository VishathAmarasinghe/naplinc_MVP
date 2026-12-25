import { UseTemplateArgsSchema, type TemplateSlidePlan, type UseTemplateArgs } from '@vb/schema';
import type { CatalogEntry } from '@vb/templates';
import { untrusted } from '../prompts/untrusted.ts';
import { templateNamed } from '../template/cards.ts';
import { planTemplate } from '../template/plan.ts';
import { askedFor } from './asked.ts';
import { told } from './told.ts';
import { textOutput, type AgentTool } from './types.ts';

const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The one meant: by its folder, its name, or the only one whose name holds these words. */
function meant(list: CatalogEntry[], said: string): CatalogEntry | null {
  const want = flat(said.replace(/\btemplate\b/gi, ''));
  const exact = list.find((t) => flat(t.slug) === want || flat(t.name) === want);
  const near = list.filter((t) => want && flat(t.name).includes(want));
  return exact ?? (near.length === 1 ? near[0]! : null);
}
const listed = (list: CatalogEntry[]) => list.map((t) => `- ${t.name}: ${[...t.metadata.styleTags, ...t.metadata.colorFamily].join(', ')}`).join('\n');

/** Texts that do not go into their place on the template's slide as they are. */
const tooLong = (slides: TemplateSlidePlan[]): string[] => slides.flatMap((p, i) => p.texts.filter((t) => !t.picture).map((t) =>
  `slide ${i + 1} (${p.pageId}), ${t.id}: ${untrusted(`"${t.text}"`, 'words')} ${t.state === 'smaller' ? 'fits only in a smaller size' : t.state === 'extra' ? 'has no place of its own and gets an extra line' : 'has no place'}`));

export const useTemplateTool: AgentTool<UseTemplateArgs> = {
  name: 'use_template',
  description: 'Use one of the ready templates on this carousel. "look" takes its colours, fonts, background and decoration at once. "slides" also puts the words into its layouts: that opens a before and after view where the user decides, and tells you which texts are too long for it. Without a name it lists the templates.',
  schema: UseTemplateArgsSchema,
  label: (a) => (a.template ? a.summary || `Template ${a.template}` : 'Looking at the templates'),
  async run(a, s) {
    const shelf = s.rt.shelf ?? s.rt.templates;
    if (!shelf) return textOutput('The templates cannot be read now. The user finds them in the Templates panel.');
    const list = await shelf.list();
    if (!a.template) return textOutput(`The templates, with their style and colours:\n${listed(list)}`);
    const entry = meant(list, a.template);
    if (!entry) return textOutput(`There is no template "${a.template}". The templates are:\n${listed(list)}`);
    const found = await templateNamed(s.rt, shelf, entry);
    if (!found) return textOutput(`The template ${entry.name} cannot be read. Offer another one.`);
    const before = s.draft.design;
    if (a.pageId && !before.pages.some((p) => p.id === a.pageId)) return textOutput(`Nothing was changed. There is no slide "${a.pageId}".`);
    const plan = await planTemplate(s.rt, s.projectId, before, {
      ...found, take: a.take, ...(a.take === 'look' && a.pageId ? { scope: { pageId: a.pageId } } : {}),
      dataLayout: async (slug, slideId) => list.find((t) => t.slug === slug)?.slides.find((x) => x.id === slideId)?.needs === 'data',
    });
    const crowded = plan.slides.flatMap((p, i) => p.problems.map((x) => `slide ${i + 1} (${p.pageId}): ${x}`));
    if (a.take === 'slides') {
      // Nothing changes here: the view opens when the answer is there, and the user takes the slides or not.
      s.sink.emit({ type: 'template_view', slug: entry.slug, name: entry.name });
      const long = tooLong(plan.slides);
      const own = plan.slides.flatMap((p, i) => (p.layout ? [] : [`slide ${i + 1} (${p.pageId}) keeps its own layout${p.why ? `: ${p.why}` : ''}`]));
      return textOutput([
        `The before and after view of ${entry.name} opens for the user after your answer. Nothing on the slides was changed by this. They decide there, also slide by slide.`,
        long.length ? `Texts that do not fit as they are:\n${long.map((l) => `- ${l}`).join('\n')}\nShorten them with apply_edit only when the user asked for that; then call use_template again to see whether they fit.` : own.length ? '' : 'All texts fit.',
        own.length ? `Slides that would only take the look:\n${own.map((l) => `- ${l}`).join('\n')}\nWhere there is no room, shorter words on that slide may let it in.` : '',
        crowded.length ? `Not right in the template's slides:\n${crowded.map((l) => `- ${untrusted(l, 'checks')}`).join('\n')}` : '',
      ].filter(Boolean).join('\n\n'));
    }
    const wish = askedFor(a.asked, s.message);
    // The plan already says what happens on every slide, also to parts that go over several.
    const out = s.draft.apply(plan.ops, wish.asked ? () => true : undefined);
    return textOutput(await told(s, before, out, wish.note, [
      out.applied.length ? `The look of ${entry.name} is on ${a.pageId ? 'that slide' : 'the carousel'}: colours, fonts, background and decoration. Words and places stayed.` : '',
      ...plan.slides.flatMap((p, i) => p.notes.map((n) => `slide ${i + 1}: ${n}`)),
    ].filter(Boolean)));
  },
};
