import { createIdGen } from '@vb/converter';
import { apply, deepEqual } from '@vb/ops';
import { isUserPart, keptParts, withKept, withoutKept } from './keepParts.ts';
import { renderPage, renderPageBody } from '@vb/renderer';
import {
  CLOSING_LAYOUT, ConceptSchema, COVER_LAYOUT, MAX_PAGES, PAGE_FOOTER_NAME, RUNNING_LINK, walkNodes,
  type CheckReport, type Concept, type CopyText, type Design, type DrawSlideArgs, type Fact, type Node, type Page, type RunEvent, type Source, type StorySlide, type StyleSheet,
} from '@vb/schema';
import type { RunInput } from '../nodes/ingest.ts';
import { savedLook } from '../look.ts';
import type { RunBudget } from '../models/budget.ts';
import { platformFor } from '../prompts/vars.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import { CONCEPT_FILE } from '../review/problems.ts';
import type { Runtime } from '../runtime.ts';
import { flat, fold, wordCount } from '../team/copy.ts';
import { footerGroup, stampFooter } from '../team/design/footer.ts';
import { loadDesign, versionDir } from '../team/design/page.ts';
import { addRunning, runningFrom, withoutRunning } from '../team/design/running.ts';
import { forSlide, newWork, slideKey, type PageVersion } from '../team/design/state.ts';
import { slideNode } from '../team/draft.ts';
import type { TeamState } from '../team/state.ts';
import { slideWords, wordLimit } from '../team/storyline.ts';
import { numberOps } from '@vb/ops';
import { carouselNow, isStepIn, lockedParts, pageRoleAt, type SavedSlide } from './carousel.ts';

/**
 * One slide of a finished carousel drawn again, or a new one, by the design agent that drew the others: it sees the cover, a
 * content slide and the slide as it is, and works with the style sheet as it is now. No other slide is touched, except for
 * its page number.
 */

export type Redrawn = { ok: false; why: string } | { ok: true; design: Design; pageId: string; /** The picture of the new slide. */ picture: string; blocked: string[]; notes: string[]; slides: Record<string, SavedSlide> };

const readJson = async <T>(rt: Runtime, projectId: string, file: string): Promise<T | null> => {
  const buf = await rt.store.readProjectFile(projectId, file);
  if (!buf) return null;
  try { return JSON.parse(buf.toString('utf8')) as T; } catch { return null; }
};

/** The slide with the words the chat agent wrote. Words that were there already keep their id and who wrote them. */
function wordsFrom(words: NonNullable<DrawSlideArgs['words']>, pageId: string, old: StorySlide | null): StorySlide {
  const had = new Map([...(old ? [old.title, ...old.texts] : [])].map((t) => [fold(t.text), t]));
  const text = (t: { text: string; factIds: string[] }, kind: CopyText['kind'], id: string): CopyText => {
    const same = had.get(fold(t.text));
    return { id: same?.id ?? id, text: flat(t.text), kind, required: true, factIds: t.factIds, note: '', ...(same?.byUser ? { byUser: true as const } : {}) };
  };
  const edge = old && (old.job === 'cover' || old.job === 'closing') ? old.job : null;
  const texts = words.texts.filter((t) => t.text.trim()).map((t, i) => text(t, t.kind, `${pageId}-new${i + 1}`));
  const ids = new Set(texts.map((t) => t.id));
  return {
    id: pageId, job: edge ?? words.job, message: flat(words.message), note: '', title: text({ text: words.title, factIds: words.titleFactIds }, edge === 'cover' ? 'headline' : 'title', `${pageId}-title`),
    texts, groups: (old?.groups ?? []).filter((g) => g.textIds.every((x) => ids.has(x))), showable: (old?.showable ?? []).filter((v) => v.labelIds.every((x) => ids.has(x))),
  };
}

const VISUAL_MAX = 300;
/** The plan of every slide for the sheet, by page id. A new slide gets the layout its neighbours use least. */
function planOf(sheet: StyleSheet, pageId: string, saved: SavedSlide | undefined, near: (string | undefined)[], at: { design: Design; page: Page | null; wish: string }): StyleSheet['slides'][number] {
  if (saved?.plan && sheet.layouts.some((l) => l.name === saved.plan!.layout)) return { ...saved.plan, slideId: pageId };
  const background = sheet.backgrounds.find((b) => deepEqual(b.layers, at.page?.background)) ?? sheet.backgrounds[0]!;
  return { slideId: pageId, layout: (sheet.layouts.find((l) => !near.includes(l.name)) ?? sheet.layouts[0]!).name, background: background.name, visual: at.wish };
}

/** The design's page with new ids, so that nothing in the carousel has the same one. */
function withFreshIds(part: Design, nextId: number): { page: Page; nextId: number; ids: Map<string, string> } {
  const gen = createIdGen(nextId);
  const ids = new Map([...walkNodes(part.pages[0]!.root)].map((n) => [n.id, gen.next('n')]));
  const page = JSON.parse(JSON.stringify(part.pages[0]!), (k, v: unknown) => (typeof v === 'string' && ['id', 'forId', 'parentId', 'afterId'].includes(k) ? ids.get(v) ?? v : v)) as Page;
  return { page, nextId: gen.peek(), ids };
}

export async function redrawSlide(rt: Runtime, at: {
  projectId: string; runId: string; design: Design; sheet: StyleSheet; args: DrawSlideArgs; message: string; platform?: string; budget: RunBudget; emit(e: RunEvent): void; signal?: AbortSignal;
}): Promise<Redrawn> {
  const { projectId, design, args, emit } = at;
  const no = (why: string): Redrawn => ({ ok: false, why });
  const now = await carouselNow(rt, projectId, design);
  const isNew = args.pageId === null;
  const index = design.pages.findIndex((p) => p.id === (args.pageId ?? args.afterPageId));
  const last = design.pages.length - 1;
  if (index < 0) return no(`there is no slide "${args.pageId ?? args.afterPageId ?? ''}". The slides are ${design.pages.map((p) => p.id).join(', ')}.`);
  if (isNew && index === last) return no('a new slide comes before the closing: name the slide before it.');
  if (isNew && design.pages.length >= MAX_PAGES) return no(`a carousel has at most ${MAX_PAGES} slides. Ask the user which one should go.`);
  if (isNew && !args.words) return no('a new slide needs words. Write them from the approved facts or from what the user told you; when there is nothing to say yet, ask the user.');
  const facts = (await readJson<{ facts: Fact[] }>(rt, projectId, 'source/facts.json'))?.facts ?? [];
  const known = new Set(facts.filter((f) => f.approved).map((f) => f.id));
  const wrong = args.words ? [...args.words.titleFactIds, ...args.words.texts.flatMap((t) => t.factIds)].filter((id) => !known.has(id)) : [];
  if (wrong.length) return no(`these facts are not approved: ${[...new Set(wrong)].join(', ')}.`);

  // ── The carousel as the designer's run sees it ──
  const taken = [...design.pages.map((p) => p.id), ...Object.keys(now.saved)].map((id) => Number(/^p(\d+)$/.exec(id)?.[1] ?? 0));
  const pageId = args.pageId ?? `p${Math.max(...taken) + 1}`;
  const old = isNew ? null : design.pages[index]!;
  const place = isNew ? index + 1 : index;
  const kept = old ? keptParts(old) : { parts: [], stuck: [] };
  if (kept.stuck.length) return no(`the user locked ${kept.stuck.join(', ')} as a whole, inside the drawing of ${pageId}, so a new drawing cannot keep it. Ask them to unlock it, or to put it directly on the slide.`);
  const written = args.words ? wordsFrom(args.words, pageId, isNew ? null : now.story.slides[index]!) : now.story.slides[index]!;
  // Words on a part the user added are not the designer's to draw: code puts that part back.
  const mine = kept.parts.length ? { ...written, ...withoutWords(written, kept.parts) } : written;
  const slides = isNew ? [...now.story.slides.slice(0, place), mine, ...now.story.slides.slice(place)] : now.story.slides.map((x) => (x.id === pageId ? mine : x));
  const callToAction = place === last && !isNew && args.words ? [mine.title, ...mine.texts].some((t) => fold(t.text) === fold(now.story.callToAction ?? '')) ? null : now.story.callToAction : now.story.callToAction;
  const story = { ...now.story, slides, callToAction };
  const platform = platformFor(rt, at.platform ?? (await readJson<{ platform?: string }>(rt, projectId, 'source/brief.json'))?.platform);
  if (args.words) {
    const most = wordLimit(mine.job, platform);
    if (slideWords(story, mine) > most) return no(`the words are too many: ${slideWords(story, mine)}, and a ${mine.job} slide holds ${most}. Say less.`);
    if (!wordCount(mine.title.text)) return no('the slide needs a title.');
  }
  const plan = planOf(at.sheet, pageId, isNew ? undefined : now.saved[pageId], [slides[place - 1], slides[place + 1]].map((x) => x && now.saved[x.id]?.plan?.layout), { design, page: old, wish: args.wish.slice(0, VISUAL_MAX) });
  const pageOfSlide = new Map(design.pages.map((p) => [p.id, p]));
  // What runs through all slides is the user's by now: when they took it away, it stays away.
  const { running, ...rest } = at.sheet;
  const runs = running && design.pages.slice(0, -1).some((p) => p.root.children?.some((n) => n.link === RUNNING_LINK));
  const sheet: StyleSheet = { ...rest, ...(runs ? { running } : {}), slides: slides.slice(1, -1).map((x) => (x.id === pageId ? plan : planOf(at.sheet, x.id, now.saved[x.id], [], { design, page: pageOfSlide.get(x.id) ?? null, wish: x.message }))) };

  const conceptId = `edit-${at.runId}-${(await readJson<{ n: number }>(rt, projectId, `runs/${at.runId}/redraws.json`))?.n ?? 1}`;
  await rt.store.writeProjectFile(projectId, `runs/${at.runId}/redraws.json`, JSON.stringify({ n: Number(conceptId.split('-').at(-1)) + 1 }));
  const made = await readJson<{ concept?: Partial<Concept> }>(rt, projectId, CONCEPT_FILE);
  const concept = ConceptSchema.parse({
    strategy: 'metaphor', approach: 'free', borrows: [], newIdea: '', idea: now.story.coreMessage.slice(0, 120), headline: slides[0]!.title.text,
    direction: { family: 'type-poster', theme: sheet.theme, type: 'as on the cover', wireframe: '(see the pictures)', boldMove: sheet.drawing || '(none)', material: 'type', imageBrief: null, avoid: '' },
    ...made?.concept, id: conceptId, style: sheet,
  });

  // ── The slides that are there, as versions of this run ──
  const inner = slides.slice(1, -1).filter((x) => x.id !== pageId).map((x) => pageOfSlide.get(x.id)!);
  const hasFooter = (p: Page) => !!footerGroup({ ...design, pages: [p] });
  const model = inner.find(hasFooter) ?? inner[0] ?? old!;
  const cover = design.pages[0]!;
  // With one slide more, the slides the designer sees and the footer it gets already count it.
  const counted = isNew ? apply(design, numberOps(design, { ...design, pages: [...design.pages.slice(0, place), { id: pageId, background: [], root: { id: 'new', tag: 'div' } } as Page, ...design.pages.slice(place)] }, isStepIn(now.saved)), { author: 'agent' }).design : design;
  const seeded = [...new Set([cover, model, ...(old ? [old] : [])])];
  const ctx = await serverRenderCtx(rt, projectId, 'export');
  const versions = await Promise.all(seeded.map(async ({ id }): Promise<PageVersion> => {
    const page = counted.pages.find((p) => p.id === id)!;
    const i = slides.findIndex((x) => x.id === page.id);
    const dir = versionDir(conceptId, i, 1);
    const role = pageRoleAt(i, slides.length);
    const p = sheet.slides.find((x) => x.slideId === page.id);
    const drawnPage = old && id === old.id ? withoutKept(page, kept.parts) : page;
    const one: Design = { ...design, pages: [drawnPage], claims: design.claims.filter((c) => [...walkNodes(page.root)].some((n) => n.id === c.nodeId)) };
    const report: CheckReport = { target: {}, passed: true, items: [], claims: [], costUsd: 0 };
    const png = await rt.measurer.screenshot(renderPage(counted, page.id, ctx));
    const write = (file: string, data: string | Buffer) => rt.store.writeProjectFile(projectId, `${dir}/${file}`, data);
    await Promise.all([write('design.json', JSON.stringify(one)), write('checks.json', JSON.stringify(report)), write('page.html', renderPageBody(counted, drawnPage, ctx)), write('page.png', png)]);
    return { slideId: page.id, n: 1, by: 'draw', from: null, review: '', blocked: [], gap: null, added: [], layout: role === 'cover' ? COVER_LAYOUT : role === 'closing' ? CLOSING_LAYOUT : p!.layout, background: p?.background ?? sheet.backgrounds[0]!.name, lost: [] };
  }));
  const sources = await readJson<Source[]>(rt, projectId, 'source/source.json') ?? [];
  const look = await savedLook(rt, projectId);
  const input: RunInput = { kind: 'notes', text: at.message, platform: platform.slug, ...(look ? { look } : {}) };
  const words = { sources, facts, conflicts: [], dropped: [], storyline: story, searched: 0, found: [], judged: {}, questions: 0, pendingQuestion: null, askLimit: 0 };
  const state = {
    projectId, runId: at.runId, mode: 'interactive', input, sources, facts, conflicts: [], dropped: [], storyline: story, concepts: [concept], branches: {}, slides: {}, drafts: {}, messages: [], designTalk: [], contentTalk: [], copyOpen: [], copyChanges: [],
    modelSlide: model.id, chosenConceptId: conceptId,
    talks: { [conceptId]: { designTalk: [], contentTalk: [], words, messages: [], afterPick: null, work: newWork({ concepts: [concept], conceptId, slides: seeded.map((p) => p.id), versions, current: Object.fromEntries(versions.map((v) => [v.slideId, 1])) }) } },
  } as unknown as TeamState;
  const theirs = kept.parts.filter((p) => p.node.link !== RUNNING_LINK);
  const text = [
    isNew ? `The carousel is finished. The user wants one more slide, after ${args.afterPageId}: ${args.wish}` : `The carousel is finished. The user wants ${pageId} changed: ${args.wish}`,
    `Their message: "${flat(at.message)}"`,
    old && old !== cover && old !== model ? 'The third picture shows the slide as it is now. Keep of it what they did not ask to change.' : '',
    theirs.length ? `The user put these on the slide themselves. Code puts them back at the same place after you, so do not draw them and leave their places calm: ${placesOf(theirs)}.` : '',
    old && (old === cover || old === model) ? `The slide itself is among the pictures. Keep of it what they did not ask to change.` : '',
  ].filter(Boolean).join('\n');
  const image = old && old !== cover && old !== model ? { file: `${versionDir(conceptId, place, 1)}/page.png`, detail: 'high' as const, caption: `${pageId} as it is now` } : null;
  const u = await slideNode(rt, {}, state, conceptId, pageId, at.budget, { writer: (e: unknown) => emit(e as RunEvent), ...(at.signal ? { signal: at.signal } : {}) } as never, { text, image });
  const record = u.slides![slideKey(conceptId, pageId)]!;
  if (record.current === null) return no(`the slide could not be drawn (${record.failure}). The carousel is as it was.`);

  // ── The new slide in the carousel ──
  const slideCtx = forSlide({ rt, s: state, emit }, pageId);
  let drawn = await loadDesign(slideCtx, conceptId, record.current);
  const role = pageRoleAt(place, slides.length);
  // The only slide with the footer was drawn again: the others and the user know the footer as it was.
  if (old && role === 'content' && hasFooter(old)) {
    const ground = sheet.backgrounds.find((b) => b.name === plan.background) ?? sheet.backgrounds[0]!;
    if (model === old) drawn = stampFooter(drawn, { design: { ...design, pages: [old] }, index: place }, { index: place, total: slides.length, background: ground, modelBackground: ground });
  }
  const plainPage = withoutRunning(drawn.pages[0]!);
  const { page: bare, nextId: next0, ids } = withFreshIds({ ...drawn, pages: [plainPage] }, design.nextId);
  // On an old slide it is kept with the user's own parts; a new one gets it as the slide before it has it now.
  const gen = createIdGen(next0);
  const fresh = isNew ? addRunning(bare, runningFrom(design.pages[index], () => gen.next('n'))) : bare;
  const nextId = gen.peek();
  const page: Page = old ? withKept({ ...fresh, id: pageId, role }, old, kept.parts) : { ...fresh, id: pageId, role };
  const notes = old ? [
    ...(theirs.length ? [`Kept from the user: ${theirs.map((k) => k.node.name ?? k.node.id).join(', ')}.`] : []),
    ...(old.locked?.includes('background') ? ['The background they picked by hand was kept.'] : []),
    ...carryLocks(withoutKept(old, kept.parts), page), ...lostParts(withoutKept(old, kept.parts)),
  ] : [];
  const still = new Set([...walkNodes(page.root)].map((n) => n.id));
  const goneIds = new Set(old ? [...walkNodes(old.root)].map((n) => n.id).filter((id) => !still.has(id)) : []);
  const pages = isNew ? [...design.pages.slice(0, place), page, ...design.pages.slice(place)] : design.pages.map((p) => (p.id === pageId ? page : p));
  const joined: Design = {
    ...design, pages, nextId, claims: [...design.claims.filter((c) => !goneIds.has(c.nodeId)), ...drawn.claims.flatMap((c) => (ids.has(c.nodeId) ? [{ ...c, nodeId: ids.get(c.nodeId)! }] : []))],
  };
  const best = record.versions.find((v) => v.n === record.current)!;
  const saved = { ...now.saved, [pageId]: { slide: mine, plan: role === 'content' ? { ...plan, layout: best.layout, background: best.background as typeof plan.background } : null } };
  const next = isNew ? apply(joined, numberOps(design, joined, isStepIn(saved)), { author: 'agent' }).design : joined;
  return { ok: true, design: next, pageId, picture: `${versionDir(conceptId, place, record.current)}/page.png`, blocked: best.blocked, notes, slides: saved };
}

const saysOf = (n: Node): string[] => [...walkNodes(n)].flatMap((x) => { const runs = (x as { runs?: { text: string }[] }).runs; return runs?.length ? [fold(runs.map((r) => r.text).join(''))] : []; });
function withoutWords(slide: StorySlide, parts: { node: Node }[]): Pick<StorySlide, 'texts' | 'groups' | 'showable'> {
  const said = new Set(parts.flatMap((p) => saysOf(p.node)));
  const texts = slide.texts.filter((t) => !said.has(fold(t.text)));
  const ids = new Set([slide.title, ...texts].map((t) => t.id));
  return {
    texts, groups: slide.groups.map((g) => ({ ...g, textIds: g.textIds.filter((x) => ids.has(x)) })).filter((g) => g.textIds.length),
    showable: slide.showable.map((v) => ({ ...v, labelIds: v.labelIds.filter((x) => ids.has(x)) })),
  };
}
const placesOf = (parts: { node: Node }[]): string => parts.map(({ node }) => {
  const s = (node as { style?: Record<string, string> }).style ?? {};
  const at = node.position ? `x ${Math.round(node.position.x)}, y ${Math.round(node.position.y)}, ${Math.round(node.position.w)} wide` : ['left', 'top', 'width', 'height'].flatMap((k) => (s[k] ? [`${k} ${s[k]}`] : [])).join(', ');
  return `"${flat(node.name ?? node.role ?? 'a part')}"${at ? ` (${at})` : ''}`;
}).join('; ');
/** Parts of the user that stood inside the old drawing and went with it. */
function lostParts(old: Page): string[] {
  const footer = new Set([...walkNodes(old.root)].filter((n) => n.name === PAGE_FOOTER_NAME).flatMap((n) => [...walkNodes(n)]));
  const names = [...walkNodes(old.root)].filter((n) => isUserPart(n) && !footer.has(n)).map((n) => n.name ?? n.role ?? n.id);
  return names.length ? [`The user had put these inside the old drawing, and they are gone with it: ${names.join(', ')}. Tell the user.`] : [];
}

/** Words the user wrote keep their lock on the new slide; places and sizes set by hand belong to the old drawing, and are named. */
function carryLocks(old: Page, page: Page): string[] {
  const lost: string[] = [];
  const parts = [...walkNodes(page.root)] as (Node & { runs?: { text: string }[] })[];
  for (const l of lockedParts(old)) {
    const target = l.text ? parts.find((n) => Array.isArray(n.runs) && fold(n.runs.map((r) => r.text).join('')) === fold(l.text)) : undefined;
    // The logo or the photo of the user, drawn again at another place.
    const same = l.asset && l.fields.includes('asset') ? parts.find((n) => (n as { asset?: string }).asset === l.asset) : undefined;
    if (same) same.locked = [...new Set([...(same.locked ?? []), 'asset'])];
    if (l.fields.includes('runs') && target) target.locked = [...new Set([...(target.locked ?? []), 'runs'])];
    const rest = l.fields.filter((f) => (f === 'runs' ? !target : f === 'asset' ? !same : true));
    if (rest.length) lost.push(`${l.name} (${rest.join(', ')})`);
  }
  return lost.length ? [`Set by hand on the old drawing and not on the new one: ${lost.join('; ')}. Tell the user.`] : [];
}
