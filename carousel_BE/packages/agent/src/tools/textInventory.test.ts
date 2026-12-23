import { expect, test } from 'vitest';
import type { ElementNode } from '@vb/schema';
import { sampleDesign } from '../../test/helpers.ts';
import { textInventory } from './textInventory.ts';

test('textInventory ignores footer and is order-independent', () => {
  const d = sampleDesign();
  expect(textInventory(d)).toEqual([
    '38% faster', 'One key opens all your doors', 'Pick the task you repeat most. Automate that first.', 'Start with one door', 'Your key',
  ]);
  // a footer group (and loose brand/source roles) is left out
  const root = d.pages[0]!.root;
  root.children!.push({ id: 'n30', tag: 'div', name: 'Footer', children: [{ id: 'n31', tag: 'p', name: 'Brand', role: 'brand', runs: [{ text: 'Your brand' }] }] });
  expect(textInventory(d)).not.toContain('Your brand');
  // reordering parts and changing marks or spacing does not change the inventory
  const shuffled = sampleDesign((x) => {
    const r = x.pages[0]!.root;
    r.children!.reverse();
    const h = r.children!.find((n) => n.id === 'n2') as ElementNode;
    h.runs = [{ text: 'One key   opens ' }, { text: 'all your doors', mark: 'accent' }];
  });
  expect(textInventory(shuffled)).toEqual(textInventory(sampleDesign()));
});
