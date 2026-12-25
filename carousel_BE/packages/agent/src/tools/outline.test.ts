import { describe, expect, test } from 'vitest';
import { nodeById, sampleDesign } from '../../test/helpers.ts';
import { outlineDesign } from './outline.ts';

describe('outlineDesign', () => {
  test('outline lists every named and text node with id, role, size, colour and text', () => {
    const out = outlineDesign(sampleDesign((d) => { nodeById(d, 'n9').style = { color: '$accent', 'font-size': '30px' }; }));
    const lines = out.split('\n');
    expect(lines[0]).toMatch(/^page p1 \(1 of 2\); background: /);
    expect(out).toContain('n1 "Page" div');
    expect(out).toContain('  n2 [title] "Headline" h1 72px — "One key opens all your doors"');
    expect(out).toContain('    n9 [label] p 30px $accent — "Your key"');
    expect(out).toContain('page p11 (2 of 2); background: ');
    expect(out).toContain('n16 [body] "Body" p — "Pick the task you repeat most. Automate that first."');
    expect(out).not.toMatch(/\bn6\b/);   // an unnamed icon carries no text
  });

  test('outline marks locked fields and summarises blocks', () => {
    const out = outlineDesign(sampleDesign((d) => { nodeById(d, 'n2').locked = ['runs']; }));
    expect(out).toContain('"Headline" h1 72px — "One key opens all your doors" (locked: runs)');
    expect(out).toContain('n3 "Steps" block timeline/circles 2 items');
  });

  test('outline lists each block item with its text fields, so text edits need no read_part', () => {
    const out = outlineDesign(sampleDesign());
    expect(out).toContain('  n3 "Steps" block timeline/circles 2 items\n    item i20 at data.items.0 — title "Research", text "Talk to five real users."\n    item i21 at data.items.1 — title "Build", text "Ship the smallest useful thing."');
  });

  test('outline truncates long text to 120 characters', () => {
    const long = 'word '.repeat(60).trim();
    const out = outlineDesign(sampleDesign((d) => { (nodeById(d, 'n2') as { runs?: { text: string }[] }).runs = [{ text: long }]; }));
    const line = out.split('\n').find((l) => l.includes('n2 '))!;
    const quoted = line.split(' — ')[1]!;
    expect(quoted.length).toBeLessThanOrEqual(122);
    expect(quoted.endsWith('…"')).toBe(true);
  });

  test('the footer is one locked line, "Footer (code)", whatever it holds; a page shows its footerNote', () => {
    const out = outlineDesign(sampleDesign((d) => {
      d.pages[0]!.footerNote = 'Save this';
      d.pages[0]!.root.children!.push({ id: 'n80', tag: 'div', name: 'Footer', role: 'group', children: [{ id: 'n81', tag: 'p', role: 'brand', name: 'Brand', runs: [{ text: 'Your brand' }] }] });
      d.nextId = 82;
    }));
    expect(out).toContain('page p1 (1 of 2) footerNote "Save this"');
    expect(out).toContain('n80 "Footer (code)" locked');
    expect(out).not.toContain('n81');
  });
});
