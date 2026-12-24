import { parseNumbers, sameNumber } from '@vb/checks';
import type { AutoCriterion, Storyline } from '@vb/schema';
import type { TeamState } from '../team/state.ts';
import { allTexts } from '../team/copy.ts';
import { wholeWords } from '../team/storyline.ts';

/** What a scenario run left behind, for the criteria. */
export type ScenarioResult = {
  state: Pick<TeamState, 'storyline' | 'facts' | 'sources' | 'conflicts'>;
  /** Of the storyline: from the start to the approved words. */
  costUsd: number; ms: number;
  /** Of the whole carousel; null when the run ended with the storyline. */
  total: { usd: number; ms: number } | null;
};

const ok = (pass: boolean, detail: string) => ({ pass, detail });
const texts = (s: Storyline | undefined) => (s ? allTexts(wholeWords(s)).map((t) => t.text) : []);
/** Without the example words on drawn things: they are labelled "Example" and claim nothing, so a time or an amount in them is not a made-up number. */
const claims = (s: Storyline | undefined) => {
  const samples = new Set(s?.slides.flatMap((x) => x.texts.filter((t) => t.kind === 'example').map((t) => t.id)));
  return s ? allTexts(wholeWords(s)).filter((t) => !samples.has(t.id)).map((t) => t.text) : [];
};

/** One criterion against a run: pass or fail, with a line saying what was measured. */
export function evaluateCriterion(c: AutoCriterion, r: ScenarioResult): { pass: boolean; detail: string } {
  const { storyline: story, facts, sources, conflicts } = r.state;
  switch (c.kind) {
    case 'slideCount': {
      const n = story?.slides.length ?? 0;
      return ok(n >= c.min && n <= c.max, `${n} slides, asked ${c.min === c.max ? c.min : `${c.min} to ${c.max}`}`);
    }
    case 'factsMin': {
      const n = facts.filter((f) => f.approved).length;
      return ok(n >= c.n, `${n} approved facts, asked ${c.n}`);
    }
    case 'sourcesOf': {
      const n = sources.filter((s) => s.kind === c.source).length;
      return ok(n >= (c.min ?? 0) && n <= (c.max ?? Infinity), `${n} source(s) of the kind ${c.source}`);
    }
    case 'numbersSubsetOf': {
      const allowed = c.values.flatMap((v) => parseNumbers(v));
      const stray = claims(story).flatMap((t) => parseNumbers(t)).filter((n) => !allowed.some((a) => sameNumber(n, a))).map((n) => n.raw);
      return ok(!!story && !stray.length, stray.length ? `numbers not in the list: ${stray.join(', ')}` : 'every number is in the list');
    }
    case 'wordsPresent': {
      const all = texts(story).join('\n').toLowerCase();
      const missing = c.texts.filter((t) => !all.includes(t.toLowerCase()));
      return ok(!missing.length, missing.length ? `not on any slide: ${missing.join(', ')}` : 'all there');
    }
    case 'textAbsent': {
      const hit = texts(story).find((t) => t.toLowerCase().includes(c.text.toLowerCase()));
      return ok(!!story && !hit, hit ? `"${c.text}" is in "${hit}"` : `"${c.text}" appears nowhere`);
    }
    case 'conflictFlagged':
      return ok(conflicts.length > 0, `${conflicts.length} conflict(s)`);
    case 'costMax':
      return ok(r.costUsd <= c.usd, `$${r.costUsd.toFixed(4)} of $${c.usd}`);
    case 'carouselMax':
      return r.total ? ok(r.total.usd <= c.usd && r.total.ms <= c.ms, `$${r.total.usd.toFixed(4)} of $${c.usd}, ${(r.total.ms / 1000).toFixed(0)} s of ${(c.ms / 1000).toFixed(0)} s`) : ok(true, 'not drawn: storyline only');
    case 'timeMax':
      return ok(r.ms <= c.ms, `${(r.ms / 1000).toFixed(1)} s of ${(c.ms / 1000).toFixed(1)} s`);
  }
}
