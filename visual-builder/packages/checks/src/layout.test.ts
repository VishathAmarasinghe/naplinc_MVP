import { describe, expect, test } from 'vitest';
import { checkLineThrough, checkContrastEstimate, checkFooterClear, checkMargins, checkOverflow, checkOverlap, checkTextSize, pageColor, runLayoutChecks } from './layout.ts';
import { brand, node, page, sample } from './testkit.ts';

describe('overflow', () => {
  test('a box past the right edge names the part and the pixels', () => {
    const items = checkOverflow(page([node('n7', { name: 'Badge', kind: 'element', box: { x: 1000, y: 200, w: 120, h: 40 } })]));
    expect(items).toEqual([expect.objectContaining({ check: 'overflow', severity: 'error', pageId: 'p1', nodeId: 'n7', nodeName: 'Badge', message: 'Badge is 40px past the right edge', measured: { px: 40 } })]);
  });

  test('clipped text above 1px is cut off', () => {
    const items = checkOverflow(page([node('n2', { name: 'Headline', clipped: { x: 0, y: 37.6 } })]));
    expect(items.map((i) => i.message)).toEqual(['Headline text is cut off by 38px']);
  });

  test('a cropped picture or icon is not cut-off text', () => {
    const items = checkOverflow(page([
      node('n10', { name: 'Photo', kind: 'image', clipped: { x: 300, y: 124 } }),
      node('n6', { kind: 'icon', clipped: { x: 0, y: 4 } }),
    ]));
    expect(items).toEqual([]);
  });

  test('a decoration hanging off the page is fine; sub-pixel clipping is ignored', () => {
    const items = checkOverflow(page([
      node('n8', { name: 'Blob', kind: 'element', decoration: true, box: { x: -200, y: -200, w: 400, h: 400 } }),
      node('n2', { clipped: { x: 0.6, y: 0 } }),
    ]));
    expect(items).toEqual([]);
  });

  test('a free part hanging off the page is named, not reported as the page text cut off', () => {
    const m = page([node('n10', { name: 'Source', free: true, box: { x: 313, y: 1286, w: 952, h: 38 } })]);
    m.nodes[0]!.clipped = { x: 185, y: 0 };
    expect(checkOverflow(m).map((i) => i.message)).toEqual(['Source is 185px past the right edge']);
  });

  test('page clipping from laid-out parts still counts when a free part also hangs off', () => {
    const m = page([
      node('n10', { name: 'Source', free: true, box: { x: 313, y: 600, w: 952, h: 38 } }),
      node('n4', { name: 'Steps', kind: 'element', box: { x: 64, y: 1200, w: 952, h: 200 } }),
    ]);
    m.nodes[0]!.clipped = { x: 185, y: 50 };
    expect(checkOverflow(m).map((i) => i.message)).toEqual([
      'Page text is cut off by 50px',
      'Source is 185px past the right edge',
      'Steps is 50px past the bottom edge',
    ]);
  });
});

describe('margins', () => {
  test('caption 46px below the bottom margin -> "Caption is 46px past the bottom margin"', () => {
    const items = checkMargins(page([node('n9', { name: 'Caption', box: { x: 64, y: 1272, w: 400, h: 60 } })]), brand);
    expect(items.map((i) => i.message)).toEqual(['Caption is 46px past the bottom margin']);
    expect(items[0]).toMatchObject({ check: 'margin', severity: 'error', measured: { px: 46 } });
  });

  test('full-bleed photo is exempt from margins', () => {
    const photo = node('n10', { name: 'Photo', kind: 'image', box: { x: 0, y: 0, w: 1080, h: 700 } });
    expect(checkMargins(page([photo]), brand)).toEqual([]);
  });

  test('the page root and decorations are exempt; unnamed text falls back to "<kind> <id>"', () => {
    const items = checkMargins(page([
      node('n8', { kind: 'element', decoration: true, name: 'Blob', box: { x: 10, y: 10, w: 40, h: 40 } }),
      node('n12', { box: { x: 30, y: 300, w: 400, h: 60 } }),
    ]), brand);
    expect(items.map((i) => i.message)).toEqual(['text n12 is 34px past the left margin']);
  });
});

describe('text size', () => {
  test('18px body -> "Body text is 18px; minimum is 22px"', () => {
    const items = checkTextSize(page([node('n4', { name: 'Body', fontSizePx: 28, minFontSizePx: 18 })]), brand);
    expect(items).toEqual([expect.objectContaining({ check: 'textSize', message: 'Body text is 18px; minimum is 22px', measured: { px: 18 } })]);
  });

  test('decoration text may be small', () => {
    expect(checkTextSize(page([node('n4', { decoration: true, minFontSizePx: 12 })]), brand)).toEqual([]);
  });
});

describe('overlap', () => {
  test('two overlapping titles -> overlap error naming both', () => {
    const items = checkOverlap(page([
      node('n2', { name: 'Title', box: { x: 100, y: 100, w: 400, h: 80 } }),
      node('n5', { name: 'Subtitle', box: { x: 300, y: 150, w: 400, h: 80 } }),
    ]));
    expect(items.map((i) => i.message)).toEqual(['Title overlaps Subtitle by 200×30px']);
  });

  test('touching boxes and a box inside another do not count', () => {
    const items = checkOverlap(page([
      node('n2', { box: { x: 100, y: 100, w: 400, h: 80 } }),
      node('n5', { box: { x: 100, y: 180, w: 400, h: 80 } }),
      node('n6', { box: { x: 120, y: 110, w: 50, h: 20 } }),
    ]));
    expect(items.map((i) => i.message)).toEqual([]);
  });
});

describe('contrast estimate', () => {
  test('a page with no background is drawn white, so light text on it is an error (live run 2026-12-20)', () => {
    const d = sample();
    d.pages[0]!.background = [];
    expect(pageColor(d, d.pages[0]!)).toBe('#FFFFFF');
  });

  test('#777777 on #FFFFFF -> contrast 4.48:1 error, estimated true', () => {
    const d = sample();
    const items = checkContrastEstimate(page([node('n2', { name: 'Note', color: '#777777', bgColor: '#FFFFFF' })]), d, d.pages[0]!);
    expect(items).toEqual([expect.objectContaining({ check: 'contrast', message: 'Note contrast is 4.48:1; needs 4.5:1', measured: { ratio: 4.48 }, estimated: true })]);
  });

  test('with no opaque parent it uses the page colour, and says nothing over a photo', () => {
    const d = sample();
    d.tokens.bg = '#FFFFFF';
    d.pages[0]!.background = [{ type: 'solid', color: '$bg' }];
    const m = page([node('n2', { name: 'Note', color: '#999999', bgColor: null })]);
    expect(checkContrastEstimate(m, d, d.pages[0]!).map((i) => i.nodeId)).toEqual(['n2']);
    d.pages[0]!.background = [{ type: 'image', asset: 'a1', overlay: null }] as never;
    expect(checkContrastEstimate(m, d, d.pages[0]!)).toEqual([]);
  });
});

test('a line through words is an error that names the line and the text', () => {
  const items = checkLineThrough(page([node('a', { name: 'Stop 2 text', lineThrough: 'Connecting line' }), node('b')]));
  expect(items).toEqual([expect.objectContaining({ check: 'lineThrough', severity: 'error', nodeId: 'a', message: 'Connecting line runs through the words of Stop 2 text' })]);
});

test('runLayoutChecks puts overflow first', () => {
  const d = sample();
  const items = runLayoutChecks(d, 'p1', page([
    node('n4', { name: 'Body', minFontSizePx: 18 }),
    node('n2', { name: 'Headline', clipped: { x: 0, y: 12 } }),
  ]), brand);
  expect(items.map((i) => i.check)).toEqual(['overflow', 'textSize']);
});

describe('footer zone (SYSTEM-CHANGES §5)', () => {
  const footer = [
    node('n50', { kind: 'element', name: 'Footer', box: { x: 64, y: 1240, w: 952, h: 46 } }),
    node('n51', { name: 'Brand', parentId: 'n50', box: { x: 64, y: 1256, w: 200, h: 30 } }),
  ];

  test('nothing but the footer may be drawn in y 1206–1286; decoration may pass through', () => {
    const m = page([
      ...footer,
      node('n2', { name: 'Body', box: { x: 64, y: 1100, w: 952, h: 130 } }),           // bottom 1230: 24px into the zone
      node('n3', { name: 'Fits', box: { x: 64, y: 900, w: 952, h: 306 } }),            // bottom 1206: on the line
      node('n4', { kind: 'element', name: 'Glow', decoration: true, box: { x: 0, y: 1000, w: 1080, h: 350 } }),
    ]);
    expect(checkFooterClear(m)).toEqual([
      { check: 'footerClear', severity: 'error', pageId: 'p1', nodeId: 'n2', nodeName: 'Body', message: 'Body reaches 24px into the footer zone (y 1206–1286)', measured: { px: 24 } },
    ]);
    expect(runLayoutChecks(sample(), 'p1', m, brand).some((i) => i.check === 'footerClear')).toBe(true);
  });

  test('a Footer that is not a child of the page root is not the footer', () => {
    const m = page([node('n60', { kind: 'element', name: 'Footer', parentId: 'n9', box: { x: 64, y: 1240, w: 952, h: 46 } })]);
    expect(checkFooterClear(m).map((i) => i.nodeId)).toEqual(['n60']);
  });
});
