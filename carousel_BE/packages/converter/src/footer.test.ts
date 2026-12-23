import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { MARGIN, loadBrand, type ElementNode, type Fact, type Source } from '@vb/schema';
import { ensureFooter, sourceLabel } from './footer.ts';
import { createIdGen } from './toDesign.ts';

const brand = loadBrand(JSON.parse(readFileSync(new URL('../../../workspace/brand.json', import.meta.url), 'utf8')));

test('ensureFooter adds Brand and Source nodes once; idempotent', () => {
  const ids = createIdGen(10);
  const root: ElementNode = { id: 'n1', tag: 'div', name: 'Page', children: [{ id: 'n2', tag: 'h1', runs: [{ text: 'Hi' }] }] };
  const once = ensureFooter(root, { brand, sourceLabel: 'Source: Sonar survey, Jan 2026', ids });
  const footer = once.children!.find((n) => n.name === 'Footer') as ElementNode;
  // on the page margins, so the margin check passes (the design prompt keeps 144px free at the bottom for it)
  expect(footer.style).toMatchObject({ position: 'absolute', bottom: `${MARGIN}px`, left: `${MARGIN}px`, right: `${MARGIN}px` });
  expect(footer.children).toEqual([
    expect.objectContaining({ role: 'brand', name: 'Brand', runs: [{ text: brand.name }] }),
    expect.objectContaining({ role: 'source', name: 'Source', runs: [{ text: 'Source: Sonar survey, Jan 2026' }] }),
  ]);
  const twice = ensureFooter(once, { brand, sourceLabel: 'Source: Sonar survey, Jan 2026', ids });
  expect(twice).toEqual(once);
  expect(twice.children!.filter((n) => n.name === 'Footer')).toHaveLength(1);
  // no source and no brand → no footer
  const bare = ensureFooter(root, { brand: { ...brand, footer: { showBrand: false, showSource: true } }, sourceLabel: null, ids });
  expect(bare.children!.some((n) => n.name === 'Footer')).toBe(false);
});

test('sourceLabel "Source: Sonar survey, Jan 2026"', () => {
  const sources: Source[] = [
    { id: 's1', kind: 'link', url: 'https://x.example.com', publisher: 'Sonar survey', publishedAt: '2026-01-14T09:00:00Z', role: 'original', paragraphs: [] },
    { id: 's2', kind: 'notes', role: 'unknown', paragraphs: [] },
  ];
  const fact = (id: string, sourceId: string): Fact => ({ id, claim: 'c', quote: 'q', sourceId, paragraphId: 'p1', numbers: [], approved: true });
  const facts = [fact('f1', 's1'), fact('f2', 's2')];
  expect(sourceLabel(sources, ['f1', 'f2'], facts)).toBe('Source: Sonar survey, Jan 2026');
  expect(sourceLabel(sources, ['f2'], facts)).toBeNull();
  expect(sourceLabel([{ ...sources[0]!, publisher: undefined, title: 'Reuse report', publishedAt: undefined }], ['f1'], facts)).toBe('Source: Reuse report');
});
