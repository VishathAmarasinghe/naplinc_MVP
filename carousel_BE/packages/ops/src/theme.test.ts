import { describe, expect, test } from 'vitest';
import { paletteTokens, type Operation } from '@vb/schema';
import { apply } from './apply.ts';
import { comparable, sample } from './testkit.ts';

const colors = { bg: '#F4EEE1', ink: '#1C1A17', accent: '#E08A5B' } as const;
const palette: Operation = { op: 'setPalette', palette: 'beige', colors };
const font = (role: 'heading' | 'accent', family: string, weight: number): Operation => ({ op: 'setFont', role, font: { family, weight } });

describe('setPalette and setFont', () => {
  test('one operation changes every colour, another the font; undo brings both back', () => {
    const d = sample();
    const out = apply(d, [palette, font('heading', 'Lora', 700), font('accent', 'Caveat', 700)], { author: 'user' });
    expect(out.skipped).toEqual([]);
    expect(out.design.theme).toBe('beige');
    expect(out.design.tokens).toMatchObject(paletteTokens(colors));
    expect(out.design.fonts).toEqual({ heading: { family: 'Lora', weight: 700 }, accent: { family: 'Caveat', weight: 700 } });
    expect(out.design.pages).toEqual(d.pages);
    const back = apply(out.design, out.inverse, { author: 'user', autoLock: false });
    expect(comparable(back.design)).toEqual(comparable(d));
  });

  test('null puts a font back to its default', () => {
    const one = apply(sample(), [font('heading', 'Lora', 700)], { author: 'agent' }).design;
    expect(apply(one, [{ op: 'setFont', role: 'heading', font: null }], { author: 'agent' }).design.fonts).toBeUndefined();
  });

  test('unreadable colours and unknown fonts are skipped with the reason', () => {
    const out = apply(sample(), [{ ...palette, colors: { ...colors, ink: '#E0D8C8' } }, font('heading', 'Comic Sans', 400), font('heading', 'Anton', 700)], { author: 'user' });
    expect(out.applied).toEqual([]);
    expect(out.skipped.map((s) => s.message)).toEqual([expect.stringContaining('contrast'), expect.stringContaining('not available'), expect.stringContaining('no weight 700')]);
  });

  test('the agent does not undo what the user picked, and a picked font does not lock the colours', () => {
    const picked = apply(sample(), [font('heading', 'Lora', 700)], { author: 'user' }).design;
    const agent = apply(picked, [font('heading', 'Anton', 400), font('accent', 'Caveat', 700), palette], { author: 'agent' });
    expect(agent.skipped.map((s) => s.reason)).toEqual(['locked']);
    expect(agent.applied).toHaveLength(2);
    const coloured = apply(agent.design, [palette], { author: 'user' }).design;
    expect(apply(coloured, [palette], { author: 'agent' }).skipped[0]!.reason).toBe('locked');
  });
});
