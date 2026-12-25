import { iconCandidates } from '@vb/assets';
import { NEW, type HandCommand } from '@vb/hands/node';
import { patternInside, type Spot } from '@vb/ops';
import { AddPartArgsSchema, ArrangeArgsSchema, DECORATIONS, GRADIENTS, walkNodes, type AddPartArgs, type ArrangeArgs, type ArrangeStep, type Color, type Design, type Filling, type PlaceName } from '@vb/schema';
import { findNode } from '@vb/ops';
import { cannot, useHands } from '../edit/hands.ts';
import { askedFor } from './asked.ts';
import { ONE_SLIDE_ONLY, pagesOf, slideNames, told } from './told.ts';
import { textOutput, type AgentTool, type LoopState } from './types.ts';

const spotOf = (name: PlaceName, over: boolean): Spot => ({
  x: name.endsWith('left') ? -1 : name.endsWith('right') ? 1 : 0, y: name.startsWith('top') ? -1 : name.startsWith('bottom') ? 1 : 0, ...(over ? { next: true } : {}),
});

/** Where each part is now, for the next step or the answer. */
const nameNow = (design: Design, id: string): string => { const n = findNode(design, id)?.node; return `${id}${n?.name ? ` "${n.name}"` : ''}`; };

// ── New parts ────────────────────────────────────────────────────────────────────────────────────────────────────

const NEEDS: Partial<Record<AddPartArgs['kind'], string>> = { decoration: 'the name of a decoration', title: 'the words', subtitle: 'the words', text: 'the words', icon: 'what the icon shows', picture: 'the id of the picture', emoji: 'the emoji' };

function newPart(a: AddPartArgs, pageId: string, everywhere: boolean, s: LoopState, assets: Record<string, unknown>): HandCommand | string {
  const value = a.value?.trim() ?? '';
  if (NEEDS[a.kind] && !value) return `"value" must hold ${NEEDS[a.kind]}.`;
  switch (a.kind) {
    case 'decoration': {
      const d = DECORATIONS.find((x) => x.slug === value.toLowerCase().replace(/\s+/g, '-') || x.name.toLowerCase() === value.toLowerCase());
      return d ? { do: 'decoration', slug: d.slug, everywhere, pageId } : `There is no decoration "${value}". They are: ${DECORATIONS.map((x) => x.slug).join(', ')}.`;
    }
    case 'title': case 'subtitle': return { do: 'text', kind: a.kind, words: value, pageId };
    case 'text': return { do: 'text', kind: 'body', words: value, pageId };
    case 'icon': { const icon = iconCandidates(s.rt.icons, value, 1)[0]; return icon ? { do: 'icon', icon, pageId } : `No icon for "${value}". Try a simpler word for the thing itself.`; }
    case 'picture': return assets[value] ? { do: 'picture', asset: value, pageId } : `There is no picture "${value}". Use the id of a picture the user sent, or of one that is on the slides.`;
    case 'emoji': return { do: 'emoji', emoji: value, pageId };
    default: return { do: 'shape', kind: a.kind, pageId };
  }
}

export const addPartTool: AgentTool<AddPartArgs> = {
  name: 'add_part',
  description: 'Put one new part on the slides: a decoration, a text, a shape, an icon, a picture or an emoji, free in place, size, angle and strength. On several slides it is one linked part. Without a place, a decoration goes into a corner behind the words, everything else into the middle.',
  schema: AddPartArgsSchema,
  label: (a) => a.summary || 'Adding a part',
  async run(a, s) {
    if (s.polishing) return textOutput('Not now: the polish adds nothing.');
    const before = s.draft.design;
    const on = pagesOf(before, a.pageIds);
    if ('why' in on) return textOutput(`Nothing was added. ${on.why}`);
    // It is made on the slide the user looks at, when it stands there too.
    const pageId = s.pageId && on.ids.includes(s.pageId) ? s.pageId : on.ids[0]!;
    const everywhere = on.ids.length === before.pages.length;
    const made = newPart(a, pageId, everywhere, s, await s.rt.store.listAssets(s.projectId));
    if (typeof made === 'string') return textOutput(`Nothing was added. ${made}`);
    const at = { pageId, ids: [NEW] };
    const commands: HandCommand[] = [
      made,
      ...(a.color ? [{ ...at, do: 'paint' as const, color: a.color }] : []),
      ...(a.width !== null || a.height !== null ? [{ ...at, do: 'size' as const, ...(a.width !== null ? { w: a.width } : {}), ...(a.height !== null ? { h: a.height } : {}) }] : []),
      ...(a.angle ? [{ ...at, do: 'turn' as const, angle: a.angle }] : []),
      ...(a.place || a.overEdge ? [{ ...at, do: 'spot' as const, spot: spotOf(a.place ?? 'middle', !!a.overEdge) }] : []),
      ...(a.x !== null || a.y !== null ? [{ ...at, do: 'place' as const, ...(a.x !== null ? { x: a.x } : {}), ...(a.y !== null ? { y: a.y } : {}) }] : []),
      ...(a.strength !== null ? [{ ...at, do: 'strength' as const, opacity: a.strength }] : []),
      ...(a.layer ? [{ ...at, do: 'layer' as const, step: a.layer }] : []),
      ...(on.ids.length > 1 && !(made.do === 'decoration' && everywhere) ? [{ ...at, do: 'slides' as const, pageIds: on.ids }] : []),
    ];
    const out = await useHands(s, commands, { asked: false, here: false });
    const id = out.steps[0]?.made[0];
    return textOutput(await told(s, before, out, '', [
      id ? `Added ${nameNow(s.draft.design, id)} on ${slideNames(before, on.ids)}${on.ids.length > 1 ? ', as one part: a change of one changes all' : ''}.` : '', ...out.notices,
    ].filter(Boolean)));
  },
};

// ── Parts that are there ─────────────────────────────────────────────────────────────────────────────────────────

const fillingOf = (x: Extract<ArrangeStep, { do: 'fill' }>, now: Filling | null): Filling | null => {
  const strength = x.strength === null ? {} : { opacity: x.strength };
  if (x.gradient) return { ...GRADIENTS.find((g) => g.slug === x.gradient)!.layer, ...strength };
  if (x.pattern) return { ...patternInside(x.pattern, now), ...(x.color ? { color: x.color as Color } : {}), ...strength };
  return null;
};

function command(x: ArrangeStep, pageId: string, slides: string[], filled: Filling | null): HandCommand {
  const at = { pageId, ids: x.ids };
  switch (x.do) {
    case 'place': return { ...at, do: 'place', ...(x.x !== null ? { x: x.x } : {}), ...(x.y !== null ? { y: x.y } : {}) };
    case 'spot': return { ...at, do: 'spot', spot: spotOf(x.place, x.overEdge) };
    case 'size': return { ...at, do: 'size', ...(x.width !== null ? { w: x.width } : {}), ...(x.height !== null ? { h: x.height } : {}) };
    case 'scale': return { ...at, do: 'scale', by: x.by };
    case 'turn': return { ...at, do: 'turn', angle: x.angle, more: x.more };
    case 'align': return { ...at, do: 'align', edge: x.edge, toSlide: x.to === 'slide' };
    case 'spread': return { ...at, do: 'spread', axis: x.way === 'side_by_side' ? 'x' : 'y' };
    case 'layer': return { ...at, do: 'layer', step: x.step };
    case 'slides': return { ...at, do: 'slides', pageIds: slides };
    case 'over_edge': return { ...at, do: 'over', on: x.on };
    case 'fill': return { ...at, do: 'fill', filling: fillingOf(x, filled) };
    case 'paint': return { ...at, do: 'paint', color: x.color };
    case 'strength': return { ...at, do: 'strength', opacity: x.strength };
    case 'copy_style': return { ...at, do: 'style', from: x.from };
    case 'picture': return { ...at, do: 'replace', asset: x.asset };
    default: return { ...at, do: x.do };
  }
}

export const arrangeTool: AgentTool<ArrangeArgs> = {
  name: 'arrange',
  description: 'Change how parts stand: place, size, angle, alignment, layer, group, hidden, locked, copied, mirrored, filled, on which slides, over the edge into the next slide, another picture in the same frame. Measured on the drawn slide, so you give the aim and code finds the numbers. Steps run in the order given.',
  schema: ArrangeArgsSchema,
  label: (a) => a.summary || 'Arranging the parts',
  async run(a, s) {
    const before = s.draft.design;
    const refuse = (why: string) => textOutput(`Nothing was changed. ${why}`);
    if (!a.steps.length) return refuse('No steps given.');
    const no = cannot(s, a.steps.flatMap((x) => [...x.ids, ...(x.do === 'copy_style' ? [x.from] : [])]));
    const missing = no.filter((l) => l.startsWith('there is'));
    if (missing.length) return refuse(`${missing.join('; ')}. The ids are in the outline.`);
    const assets = await s.rt.store.listAssets(s.projectId);
    const commands: HandCommand[] = [];
    for (const x of a.steps) {
      if (x.do === 'picture' && !assets[x.asset]) return refuse(`There is no picture "${x.asset}".`);
      const on = pagesOf(before, x.do === 'slides' ? x.pageIds : null);
      if ('why' in on) return refuse(on.why);
      const { node, page } = findNode(before, x.ids[0]!)!;
      const filled = [...walkNodes(node)].map((n) => ('filling' in n && n.filling) || null).find((f) => f) ?? null;
      commands.push(command(x, page.id, on.ids, filled));
    }
    const wish = askedFor(a.asked, s.message);
    const here = ONE_SLIDE_ONLY.test(s.message);
    const out = await useHands(s, commands, { asked: wish.asked, here });
    const did = a.steps.flatMap((x, i) => {
      const step = out.steps[i];
      const names = x.ids.map((id) => nameNow(before, id)).join(', ');
      return step?.changed ? [`${x.do}: ${names}${step.made.length ? `; new: ${step.made.map((id) => nameNow(s.draft.design, id)).join(', ')}` : ''}`] : [`${x.do}: ${names} did not change (it is so already, or this part cannot do that)`];
    });
    return textOutput(await told(s, before, out, wish.note, [...did, ...no.filter((l) => !missing.includes(l)), ...out.notices]));
  },
};
