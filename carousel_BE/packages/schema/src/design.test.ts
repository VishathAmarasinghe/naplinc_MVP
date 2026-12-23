import { describe, expect, test } from 'vitest';
import sampleJson from '../fixtures/sample-design.json' with { type: 'json' };
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { loadBrand } from './brand.ts';
import { DesignSchema, newDesign, type Design } from './design.ts';

const sample = sampleJson as unknown as Design;
const clone = (): Design => structuredClone(sample);
const message = (d: unknown) => {
  const r = DesignSchema.safeParse(d);
  expect(r.success).toBe(false);
  return r.success ? '' : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
};
const headline = (d: Design) => d.pages[0]!.root.children![0] as Record<string, unknown>;

describe('DesignSchema', () => {
  test('sample design parses', () => expect(DesignSchema.parse(sample)).toBeTruthy());

  test('element with both runs and children is rejected', () => {
    const d = clone();
    (headline(d) as { children?: unknown[] }).children = [];
    expect(message(d)).toMatch(/runs.*children|children.*runs/);
  });

  test('colour must be 6-digit hex or $token', () => {
    const withColor = (color: string) => {
      const d = clone();
      (headline(d).runs as { color?: string }[])[0]!.color = color;
      return DesignSchema.safeParse(d).success;
    };
    expect(withColor('#FFF')).toBe(false);
    expect(withColor('red')).toBe(false);
    expect(withColor('$accent')).toBe(true);
    expect(withColor('#00AA88')).toBe(true);
  });

  test('carousel allows 1–10 pages, single exactly 1', () => {
    const d = clone();
    expect(DesignSchema.safeParse(d).success).toBe(true);
    const single = { ...clone(), format: { kind: 'single', w: 1080, h: 1350 } };
    expect(message(single)).toMatch(/exactly 1 page/);
    const many = clone();
    const base = many.pages[1]!;
    for (let k = 0; k < 9; k++) {
      const copy = structuredClone(base);
      copy.id = `p${100 + k}`;
      copy.root = { id: `n${200 + k}`, tag: 'div', children: [] };
      many.pages.push(copy);
    }
    many.nextId = 300;
    expect(many.pages).toHaveLength(11);
    expect(message(many)).toMatch(/at most 10 pages/);
    many.pages.pop();
    expect(DesignSchema.safeParse(many).success).toBe(true);
    expect(message({ ...clone(), pages: [] })).toMatch(/page/);
  });

  test('style with a disallowed property fails', () => {
    const d = clone();
    (headline(d).style as Record<string, string>)['filter'] = 'blur(2px)';
    expect(message(d)).toContain('filter');
  });

  test('style value with url( or vw or javascript: fails', () => {
    for (const [prop, value] of [['background', 'url(x.png)'], ['width', '50vw'], ['background', 'javascript:x']]) {
      const d = clone();
      (headline(d).style as Record<string, string>)[prop!] = value!;
      expect(DesignSchema.safeParse(d).success, `${prop}: ${value}`).toBe(false);
    }
  });

  test('name longer than 40 chars fails', () => {
    const d = clone();
    headline(d).name = 'x'.repeat(41);
    expect(DesignSchema.safeParse(d).success).toBe(false);
    headline(d).name = 'x'.repeat(40);
    expect(DesignSchema.safeParse(d).success).toBe(true);
  });

  test('duplicate node ids fail with the id in the message', () => {
    const d = clone();
    headline(d).id = 'n3';
    expect(message(d)).toContain('duplicate id "n3"');
  });

  test('duplicate block item ids are caught too', () => {
    const d = clone();
    const items = ((d.pages[0]!.root.children![1] as { data: { items: { id: string }[] } }).data.items);
    items[1]!.id = 'n2';
    expect(message(d)).toContain('duplicate id "n2"');
  });

  test('motion must be null', () => {
    expect(message({ ...clone(), motion: { kind: 'fade' } })).toMatch(/motion/);
  });

  test('nextId must be greater than every numeric id suffix', () => {
    expect(message({ ...clone(), nextId: 21 })).toMatch(/nextId/);
  });

  test('claims must point at existing nodes', () => {
    const d = clone();
    d.claims[0]!.nodeId = 'n999';
    expect(message(d)).toContain('n999');
  });
});

describe('newDesign', () => {
  const brand = loadBrand(brandJson);
  test('creates a valid one-page design with the page root', () => {
    for (const format of ['single', 'carousel'] as const) {
      const d = newDesign(brand, format);
      expect(DesignSchema.parse(d)).toEqual(d);
      expect(d.format.kind).toBe(format);
      expect(d.version).toBe(1);
      expect(d.pages).toHaveLength(1);
      expect(d.pages[0]!.background).toEqual([{ type: 'solid', color: '$bg' }]);
      expect(d.pages[0]!.root).toMatchObject({
        tag: 'div', name: 'Page',
        style: { padding: '64px', display: 'flex', 'flex-direction': 'column', gap: '32px' },
      });
      expect(d.tokens['accent']).toBe('#FFC94A');
      expect(d.theme).toBe('night');
    }
  });
});
