'use client';

import { newPartId } from '@vb/hands';
import { apply, templateLookOps } from '@vb/ops';
import { collectIconNames, type RenderCtx } from '@vb/renderer';
import type { Design, GalleryTemplate, SlideChoices, TemplatePlan } from '@vb/schema';
import { create } from 'zustand';
import { api, ApiError } from './api';
import { settleGestures } from './gestures';
import { askReading } from './reading';
import { allSaved, design, edit, learnIcons, makeCtx, notify, useCarousel } from './store';
import { stopTyping } from './typing';
import { endPreview, pointing, scopeNow } from './whole';

/** Templates: the gallery, and one of them on the open carousel. The server works out what changes; here it is shown and applied. */

type Gallery = { list: GalleryTemplate[] | null; failed: boolean; /** The template whose look is being worked out. */ taking: string | null };
export const useTemplates = create<Gallery>()(() => ({ list: null, failed: false, taking: null }));

let asking = false;
export async function loadTemplates(): Promise<void> {
  if (asking || useTemplates.getState().list) return;
  asking = true;
  useTemplates.setState({ failed: false });
  try { useTemplates.setState({ list: await api.templates() }); } catch { useTemplates.setState({ failed: true }); } finally { asking = false; }
}

/** What a filter offers: every value that some template has. */
export const FILTERS: { key: 'style' | 'colour' | 'use'; name: string; of: (t: GalleryTemplate) => string[] }[] = [
  { key: 'style', name: 'Style', of: (t) => t.styleTags },
  { key: 'colour', name: 'Colour', of: (t) => [t.colorFamily].flat() },
  { key: 'use', name: 'Use', of: (t) => t.useCaseTags },
];
export type Filter = Partial<Record<'style' | 'colour' | 'use', string | undefined>>;
export const filtered = (list: GalleryTemplate[], by: Filter): GalleryTemplate[] => list.filter((t) => FILTERS.every((f) => !by[f.key] || f.of(t).includes(by[f.key]!)));
/** The values of one filter that still find something beside the other filters. */
export const valuesOf = (list: GalleryTemplate[], by: Filter, key: keyof Filter): string[] => [...new Set(filtered(list, { ...by, [key]: undefined }).flatMap(FILTERS.find((f) => f.key === key)!.of))].sort();
export const tagName = (tag: string): string => { const s = tag.replace(/[-_]/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

const why = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : String(e));

/** Shows the look on the open slide while something points at the template. */
export const pointingAt = (t: GalleryTemplate) => pointing((d, scope) => templateLookOps(d, t.look, scope, { newId: newPartId }));

/** What the template changes on the carousel as it is now, with every edit saved first. */
export async function askPlan(t: GalleryTemplate, take: 'look' | 'slides', choices: SlideChoices = {}): Promise<{ plan: TemplatePlan; before: Design; after: Design }> {
  stopTyping();
  settleGestures();
  endPreview();
  if (!(await allSaved())) throw new Error('Your last changes are not saved yet. Try again when the connection is back.');
  const [before, { loaded }] = [design(), useCarousel.getState()];
  if (!before || !loaded) throw new Error('The carousel was closed');
  const scope = take === 'look' ? scopeNow() : 'all';
  const plan = await api.planTemplate(loaded.projectId, { template: t.slug, take, choices, version: before.version, ...(scope === 'all' ? {} : { pageId: scope.pageId }) });
  const after = apply(before, plan.ops, { author: 'user' }).design;
  if (useCarousel.getState().loaded?.projectId === loaded.projectId) await learnIcons(collectIconNames(after));
  return { plan, before, after };
}

/** One undo step. Refused when the carousel is not the one the plan was made for. */
export function takePlan(t: GalleryTemplate, { plan, before }: { plan: TemplatePlan; before: Design }): boolean {
  if (design() !== before) { notify('The carousel was changed meanwhile, so the template was not used. Try it again.'); return false; }
  // The plan already says what happens on every slide, also to parts that go over several.
  if (plan.ops.length && !edit(plan.ops, { label: `Template ${t.name}`, raw: true })) return false;
  askReading();
  return true;
}

export async function takeLook(t: GalleryTemplate): Promise<void> {
  if (useTemplates.getState().taking) return;
  useTemplates.setState({ taking: t.slug });
  try {
    const found = await askPlan(t, 'look');
    if (!takePlan(t, found)) return;
    const pages = found.before.pages.map((p) => p.id);
    const crowded = found.plan.slides.filter((s) => s.problems.length).map((s) => pages.indexOf(s.pageId) + 1);
    if (crowded.length) notify(`Look at slide ${crowded.join(', ')}: with these fonts some words have too little room.`);
  } catch (e) { notify(`The template could not be used: ${why(e)}`); } finally { useTemplates.setState({ taking: null }); }
}

/** What slides are drawn with that belong to no carousel yet. */
export async function looseCtx(d: Design): Promise<RenderCtx> {
  const names = collectIconNames(d);
  const [brand, icons] = await Promise.all([api.brand(), names.length ? api.iconSvgs(names) : {}]);
  return makeCtx('', brand, {}, icons);
}
