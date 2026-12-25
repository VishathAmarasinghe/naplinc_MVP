import { expect, test } from 'vitest';
import { cssGradient } from './cssGradient.ts';

test('straight gradients are understood: degrees, sides, tokens, steps between', () => {
  expect(cssGradient('linear-gradient(135deg, $accent 0%, #aabbcc 100%)')).toEqual({ type: 'gradient', angle: 135, from: '$accent', to: '#AABBCC' });
  expect(cssGradient('linear-gradient(var(--bg), $ink)')).toEqual({ type: 'gradient', angle: 180, from: '$bg', to: '$ink' });
  for (const [side, angle] of [['to right', 90], ['to top', 0], ['to left top', 315], ['to bottom right', 135]] as const) expect(cssGradient(`linear-gradient(${side}, #000000, #FFFFFF)`)?.angle, side).toBe(angle);
  expect(cssGradient('linear-gradient(-90deg, #000000, #FFFFFF)')?.angle).toBe(270);
  expect(cssGradient('linear-gradient(0deg, #000000, $accent 30%, #FFFFFF)')?.via).toEqual([{ color: '$accent', at: 0.3 }]);
  expect(cssGradient('linear-gradient(0deg, #000000, $accent, #FFFFFF)')?.via).toEqual([{ color: '$accent', at: 0.5 }]);
});

test('what it cannot say exactly is left alone', () => {
  for (const v of [undefined, '', '$accent', 'radial-gradient(#000000, #FFFFFF)', 'linear-gradient(#000000 20%, #FFFFFF)', 'linear-gradient(rgba(0,0,0,0.5), #FFFFFF)', 'linear-gradient(#000000 0%, transparent 100%)', 'linear-gradient(#000000, #FFFFFF), $bg', 'linear-gradient(#000000)']) expect(cssGradient(v), String(v)).toBeNull();
});
