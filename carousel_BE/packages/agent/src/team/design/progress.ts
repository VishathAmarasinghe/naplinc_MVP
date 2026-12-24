import { currentOf, type DesignWork, type PageVersion } from './state.ts';

/**
 * What makes the designer's turn think, do, look and decide (docs/carousel-plan.md phase 3): each slide has goals, each
 * change says what it should do, and the next look is asked about both before the measurements. Code keeps the record, so
 * the designer always knows what it tried and what is left.
 */

const GOALS_MAX = 4;
const TRAIL_MAX = 6;
/** What the designer says with a change: how the one before turned out, what this one should do, and the slide's goals. */
export type Intent = { outcome: 'first' | 'better' | 'same' | 'worse'; expect: string; goals?: string[] };

export const cleanGoals = (goals: string[] | undefined): string[] => (goals ?? []).map((g) => g.trim()).filter(Boolean).slice(0, GOALS_MAX);
/** The goals of a slide: the last ones written for it. */
export const goalsOf = (w: Pick<DesignWork, 'versions'>, slideId: string): string[] => w.versions.filter((v) => v.slideId === slideId && v.goals?.length).at(-1)?.goals ?? [];

/** The versions with what the designer now says about the one it looked at. */
export const withOutcome = (w: DesignWork, slideId: string, outcome: Intent['outcome']): PageVersion[] => {
  const seen = currentOf(w, slideId);
  return seen && outcome !== 'first' ? w.versions.map((v) => (v === seen ? { ...v, outcome } : v)) : w.versions;
};

/** The questions a new picture is looked at with, before anything measured. */
export function lookFirst(v: PageVersion, goals: string[], keep: string | null = null): string {
  return [
    'First judge the picture as a stranger who swipes past it:',
    ...(v.expect ? [`- You expected of this change: "${v.expect}" Did it happen? Is the slide better, the same or worse than before?`] : []),
    ...(goals.length ? [`- The goals of ${v.slideId}: ${goals.map((g, i) => `(${i + 1}) ${g}`).join(' ')} Which does the picture reach, which not?`] : []),
    ...(keep ? [`- The template of this look is known by this: ${keep} Is it still on the slide, drawn for your subject?`] : []),
    '- What is the one thing that weakens it most now: the idea, the drawing, the composition, the type or a detail?',
  ].join('\n');
}

const step = (v: PageVersion) => `v${v.n} ${v.expect || (v.by === 'draw' ? 'drawn' : 'changed')}${v.blocked.length ? ` (${v.blocked.length} blocked)` : ''}${v.outcome ? `: ${v.outcome}` : ''}`;

/** What was done so far and what is left, after every change. */
export function progress(w: DesignWork, left: number): string {
  const lines = w.slides.map((id) => {
    const mine = w.versions.filter((v) => v.slideId === id);
    const now = currentOf(w, id);
    if (!now) return `- ${id}: not drawn yet`;
    const older = mine.length > TRAIL_MAX ? `${mine.length - TRAIL_MAX} earlier, ` : '';
    return `- ${id}, at version ${now.n}: ${older}${mine.slice(-TRAIL_MAX).map(step).join('; ')}`;
  });
  return [
    `### Where you are\n${lines.join('\n')}`,
    ...(w.findings.length ? [`The other designer's open points:\n${w.findings.map((f) => `- ${f}`).join('\n')}`] : []),
    `Left: ${left} step${left === 1 ? '' : 's'}, ${Math.max(0, w.drawLimit - w.draws)} whole drawings. Decide what is worth doing next: the largest weakness, another slide, back to a better version, or finished.`,
  ].join('\n');
}
