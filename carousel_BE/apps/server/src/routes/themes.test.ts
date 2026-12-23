import { expect, test } from 'vitest';
import { themeRoutes } from './themes.ts';

test('GET /api/themes lists palettes, font jobs, pairs and fonts', async () => {
  const res = await themeRoutes().request('/');
  expect(res.status).toBe(200);
  const body = await res.json() as Record<string, unknown[]>;
  expect(body.palettes).toHaveLength(15);
  expect(body.fontPairs).toHaveLength(51);
  expect(body.fontRoles).toEqual(['heading', 'secondary', 'body', 'accent']);
  expect(body.fonts).toContainEqual({ family: 'DM Serif Display', generic: 'serif', weights: [400] });
});
