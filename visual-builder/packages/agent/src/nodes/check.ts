import { validateBlockData } from '@vb/blocks';
import { checkCoverItems, checkMustInclude, checkPageRepeats, checkRoleConsistency, checkWordPixels, checkWordsOnPicture, hasPicture, runCompositionChecks, runDesignChecks, runLayoutChecks, type CheckMode, type PictureShots } from '@vb/checks';
import { readPixels } from '@vb/measure/node';
import { PIXEL_DIFF_MAX_PERCENT, type CheckItem, type CheckReport, type Node } from '@vb/schema';
import type { BranchState, GraphState } from '../graph/types.ts';
import { measureDesign } from '../renderCtx.ts';
import { platformFor } from '../prompts/vars.ts';
import { familyOf } from './conceptsDiffer.ts';
import type { Runtime } from '../runtime.ts';

function* walk(n: Node): Generator<Node> {
  yield n;
  if ('children' in n && Array.isArray(n.children)) for (const c of n.children as Node[]) yield* walk(c);
}

/** The three screenshots checkWordsOnPicture compares; only pages with a picture pay for them. */
export async function pictureShots(rt: Pick<Runtime, 'measurer'>, html: string): Promise<PictureShots> {
  const [full, noText, onlyText] = await Promise.all([undefined, { hideText: true }, { onlyText: true }].map(async (o) => readPixels(await rt.measurer.screenshot(html, o))));
  return { full: full!, noText: noText!, onlyText: onlyText! };
}

/**
 * Check for a converted concept: sanitiser losses, block data, layout, design and composition checks per page
 * (SYSTEM-CHANGES §4: fill, gaps, group overlap, type ratio, word budget), role consistency across every page,
 * repeated carousel pages, must-include terms and the round trip. passed = no errors. `mode` is generation unless an edit re-checks.
 * `pixels` reads every text's contrast from the drawn page instead of estimating it (two-agent plan A11.4): only the
 * design agent's pages, so that the comparison with this system stays fair. `fill` holds those pages to a stricter fill
 * (TEAM_FILL_MAX_GAP, centred pages too).
 */
export async function checkNodeV1(
  rt: Runtime, b: BranchState, s: GraphState, mode: CheckMode = 'generation',
  { pixels = false, fill }: { pixels?: boolean; fill?: { maxGap: number; balanced: boolean } } = {},
): Promise<CheckReport> {
  const design = b.design!;
  const first = design.pages[0]!.id;
  // Page-wide problems point at the page's root part, so every item has an id the agent and the fix step can target.
  const rootOf = (pageId: string) => {
    const root = (design.pages.find((p) => p.id === pageId) ?? design.pages[0]!).root;
    return { nodeId: root.id, nodeName: root.name ?? 'Page' };
  };
  const items: CheckItem[] = [];
  if (b.overLimit) items.push({ check: 'sanitise', severity: 'error', pageId: first, ...rootOf(first), message: 'The HTML was over the element or size limit, so parts were cut' });
  for (const l of b.lost) {
    if (l.kind === 'limit') continue;
    items.push({ check: 'sanitise', severity: 'warning', pageId: first, ...rootOf(first), message: `${l.what} at ${l.where}: ${l.reason}` });
  }
  for (const page of design.pages) {
    for (const n of walk(page.root)) {
      if (!('type' in n) || n.type !== 'block') continue;
      const problem = validateBlockData(n.block, n.data);
      if (problem) items.push({ check: 'schema', severity: 'error', pageId: page.id, nodeId: n.id, nodeName: n.name ?? `block ${n.id}`, message: `Block ${n.block}: ${problem}` });
    }
  }
  const measured = await measureDesign(rt, s.projectId, design);
  const platform = platformFor(rt, s.brief?.platform ?? s.input?.platform);
  const opts = {
    mode, archetype: familyOf(b.concept), maxWords: platform.maxWords, strictWords: platform.strictWords, minBody: platform.minBody,
    ...(s.brief?.coreMessage ? { coreMessage: s.brief.coreMessage } : {}),
    ...(fill ? { fillMaxGap: fill.maxGap, balancedFill: fill.balanced } : {}),
  };
  for (const p of design.pages) {
    const m = measured[p.id]?.m;
    if (!m) continue;
    items.push(...runLayoutChecks(design, p.id, m, rt.brand, { estimate: !pixels }), ...runDesignChecks(design, p.id, m, rt.brand), ...runCompositionChecks(design, p.id, m, opts));
    if (pixels) items.push(...checkWordPixels(m, await pictureShots(rt, measured[p.id]!.html)));
    else if (hasPicture(p, m)) items.push(...checkWordsOnPicture(m, await pictureShots(rt, measured[p.id]!.html)));
  }
  items.push(...checkRoleConsistency(Object.fromEntries(Object.entries(measured).map(([id, x]) => [id, x.m])), design));
  const plan = b.draft?.pagePlan;
  items.push(...checkPageRepeats(design, mode), ...checkCoverItems(design, s.brief?.items ?? [], mode));
  items.push(...checkMustInclude(design, s.brief?.mustInclude ?? [], plan && { pages: plan, items: s.brief?.items ?? [] }));
  for (const t of b.roundTrip) {
    if (t.percent > PIXEL_DIFF_MAX_PERCENT) {
      items.push({ check: 'roundTrip', severity: 'warning', pageId: t.pageId, ...rootOf(t.pageId), message: `The converted page differs from the model's HTML by ${t.percent.toFixed(2)}%`, measured: { percent: t.percent } });
    }
  }
  return {
    target: { draftId: b.conceptId }, passed: !items.some((i) => i.severity === 'error'), items, claims: design.claims, costUsd: 0,
  };
}
