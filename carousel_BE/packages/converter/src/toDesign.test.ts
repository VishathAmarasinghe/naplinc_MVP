import { withRealIcons } from './placeholders.ts';
import { describe, expect, test } from 'vitest';
import type { ElementNode, IconNode, ImageNode, Node } from '@vb/schema';
import { sanitise } from './sanitise.ts';
import { createIdGen, toDesignPage } from './toDesign.ts';

const icons: Record<string, string> = { growth: 'tabler:trending-up', key: 'tabler:key' };
const opts = (over: Partial<Parameters<typeof toDesignPage>[1]> = {}) => ({
  ids: createIdGen(1), iconSearch: (q: string) => icons[q] ?? null, assetIds: new Set(['a1']), pageId: 'p1', ...over,
});
const kids = (n: Node) => (n as ElementNode).children ?? [];

describe('toDesignPage', () => {
  test('accent span becomes an accent run; <b> becomes bold run', () => {
    const { root } = toDesignPage('<div data-name="Page"><h1 data-name="Headline">One <span data-mark="accent">key</span> for <b>all</b><br>doors</h1></div>', opts());
    expect(kids(root)[0]).toEqual({ id: 'n2', tag: 'h1', name: 'Headline', runs: [
      { text: 'One ' }, { text: 'key', mark: 'accent' }, { text: ' for ' }, { text: 'all', bold: true }, { text: '\ndoors' },
    ] });
  });

  test('var(--accent) stored as $accent; data-name -> name; ids are n1.. regardless of HTML ids', () => {
    const { root } = toDesignPage('<div data-name="Page" data-role="group" style="padding:64px;color:var(--accent);border:2px solid var(--ink)"><p data-name="Label" data-role="label">Hi</p><svg viewBox="0 0 4 4"><defs><linearGradient id="g"></linearGradient></defs><rect width="4" height="4" fill="var(--accent)"/></svg></div>', opts());
    expect(root).toMatchObject({ id: 'n1', tag: 'div', name: 'Page', role: 'group', style: { padding: '64px', color: '$accent', border: '2px solid $ink' } });
    expect(kids(root)[0]).toEqual({ id: 'n2', tag: 'p', name: 'Label', role: 'label', runs: [{ text: 'Hi' }] });
    const svg = kids(root)[1] as ElementNode;
    expect(svg).toMatchObject({ id: 'n3', tag: 'svg', attrs: { viewBox: '0 0 4 4' } });
    expect(kids(svg)[1]).toEqual({ id: 'n6', tag: 'rect', attrs: { width: '4', height: '4', fill: '$accent' } });
  });

  test('three top-level elements are wrapped in a Page root with a wrapped lost item', () => {
    const r = toDesignPage('<h1>A</h1><p>B</p><p>C</p>', opts());
    expect(r.root).toMatchObject({ id: 'n1', tag: 'div', name: 'Page' });
    expect(kids(r.root).map((n) => (n as ElementNode).tag)).toEqual(['h1', 'p', 'p']);
    expect(r.lost).toEqual([expect.objectContaining({ kind: 'wrapped', what: '3 top-level elements' })]);
  });

  test('loose text beside a div is wrapped in a span node; loose text in the page root becomes a named paragraph', () => {
    const r = toDesignPage('<div data-name="Page">Intro words<section data-name="Box">Before <div style="width:10px;height:10px"></div> after</section></div>', opts());
    const [para, box] = kids(r.root) as ElementNode[];
    expect(para).toEqual({ id: 'n2', tag: 'p', name: 'Text', runs: [{ text: 'Intro words' }] });
    expect(kids(box!).map((n) => (n as ElementNode).tag)).toEqual(['span', 'div', 'span']);
    expect((kids(box!)[0] as ElementNode).runs).toEqual([{ text: 'Before ' }]);
    expect(r.lost.filter((l) => l.kind === 'wrapped').map((l) => l.where)).toEqual(['Page', 'Page > Box', 'Page > Box']);
  });

  test('whitespace between blocks and empty elements with no size or background are dropped', () => {
    const r = toDesignPage('<div data-name="Page">\n  <p>A</p>\n  <div data-name="Empty"></div>\n  <div data-name="Bar" style="height:4px;background:var(--accent)"></div>\n</div>', opts());
    expect(kids(r.root).map((n) => n.name ?? (n as ElementNode).tag)).toEqual(['p', 'Bar']);
    expect(r.lost).toEqual([expect.objectContaining({ kind: 'wrapped', what: 'empty <div>', where: 'Page > Empty' })]);
  });

  test('data-icon="growth" resolves through iconSearch; unknown meaning -> tabler:circle + placeholder lost', () => {
    const r = toDesignPage('<div data-name="Page"><span data-icon="growth" data-name="Up" style="font-size:96px;color:var(--accent)"></span><span data-icon="zzz"></span></div>', opts());
    const [up, unknown] = kids(r.root) as IconNode[];
    expect(up).toEqual({ id: 'n2', type: 'icon', name: 'Up', icon: 'tabler:trending-up', size: 96, color: '$accent' });
    expect(unknown).toMatchObject({ type: 'icon', icon: 'tabler:circle' });
    expect(r.lost).toEqual([expect.objectContaining({ kind: 'placeholder', what: 'data-icon="zzz"' })]);
  });

  test('an icon name a block invented is replaced by the best icon for its words; a real one stays (vb4 P3.1)', () => {
    const search = (q: string) => (q === 'tabler:key' ? 'tabler:key' : q === 'layers' ? ['tabler:stack-2'] : null);
    expect(withRealIcons({ items: [{ icon: 'tabler:key' }, { icon: 'tabler:layers', title: 'x' }, { icon: 'tabler:nothing' }, { icon: null }] }, search))
      .toEqual({ items: [{ icon: 'tabler:key' }, { icon: 'tabler:stack-2', title: 'x' }, { icon: 'tabler:nothing' }, { icon: null }] });
  });

  test('icon size: font-size, else width; kept within 32–480 px (vb4 P3.1)', () => {
    const r = toDesignPage('<div data-name="Page"><span data-icon="key" style="font-size:320px"></span><span data-icon="key" style="width:200px;height:200px"></span><span data-icon="key" style="font-size:900px"></span><span data-icon="key" style="font-size:16px"></span><span data-icon="key"></span></div>', opts());
    expect((kids(r.root) as IconNode[]).map((n) => n.size)).toEqual([320, 200, 480, 32, 48]);
  });

  test('two meanings never share an icon while another candidate is free; the same meaning keeps its icon (vb4 P3.1)', () => {
    const iconSearch = (q: string) => (q === 'none' ? [] : ['tabler:rocket', 'tabler:upload']);
    const r = toDesignPage('<div data-name="Page"><span data-icon="deploy"></span><span data-icon="release"></span><span data-icon="Deploy "></span><span data-icon="launch"></span><span data-icon="none"></span></div>', opts({ iconSearch }));
    expect((kids(r.root) as IconNode[]).map((n) => n.icon)).toEqual(['tabler:rocket', 'tabler:upload', 'tabler:rocket', 'tabler:rocket', 'tabler:circle']);
  });

  test('a placed picture, icon or block keeps its place in a box around it; one in the flow gets no box (vb4 P3.3)', () => {
    const r = toDesignPage('<div data-name="Page"><div data-image="a1" data-name="Photo" style="position:absolute;left:64px;top:320px;width:500px;height:750px"></div><span data-icon="key" style="margin-top:24px;font-size:96px"></span><div data-image="a1" style="position:relative;width:952px;height:500px"></div></div>', opts());
    const [photo, icon, flow] = kids(r.root) as ElementNode[];
    expect(photo).toMatchObject({ tag: 'div', name: 'Photo box', style: { position: 'absolute', left: '64px', top: '320px', width: '500px' } });
    expect(kids(photo!)).toEqual([expect.objectContaining({ type: 'image', name: 'Photo', frame: { w: 500, h: 750, shape: 'rect' } })]);
    expect(icon).toMatchObject({ tag: 'div', style: { 'margin-top': '24px', width: '96px' } });
    expect(flow).toMatchObject({ type: 'image' });
  });

  test('data-image: known asset -> image node with frame, shape and focus; unknown -> panel div + placeholder lost', () => {
    const r = toDesignPage('<div data-name="Page"><div data-image="a1" data-focus="0.3,0.2" data-name="Photo" style="width:952px;height:500px;border-radius:24px"></div><div data-image="a9" style="width:200px;height:200px;border-radius:50%"></div></div>', opts());
    const [img, missing] = kids(r.root) as [ImageNode, ElementNode];
    expect(img).toEqual({ id: 'n2', type: 'image', name: 'Photo', asset: 'a1', frame: { w: 952, h: 500, shape: 'rounded' }, focus: { x: 0.3, y: 0.2 }, zoom: 1 });
    expect(missing).toMatchObject({ tag: 'div', style: { width: '200px', height: '200px', 'border-radius': '50%', background: '$panel' } });
    expect(r.lost).toEqual([expect.objectContaining({ kind: 'placeholder', what: 'data-image="a9"' })]);
  });

  test('data-block becomes a block node; invalid data stays a block node', () => {
    const r = toDesignPage(`<div data-name="Page"><div data-name="Stat" data-block='{"block":"bigStat","design":"plain","data":{"value":"62%","label":"reuse","icon":null}}'></div><div data-block='{"block":"bigStat","design":"plain","data":{"nope":1}}'></div></div>`, opts());
    expect(kids(r.root)).toEqual([
      { id: 'n2', type: 'block', name: 'Stat', block: 'bigStat', design: 'plain', data: { value: '62%', label: 'reuse', icon: null } },
      { id: 'n3', type: 'block', block: 'bigStat', design: 'plain', data: { nope: 1 } },
    ]);
  });

  test('data-fact="f3,f5" creates a factual claim with both ids; untagged numbers get a claim with no facts; source text none', () => {
    const r = toDesignPage('<div data-name="Page"><h1 data-fact="f3,f5">62% reuse</h1><p>Up from 54%</p><p data-role="source">Source: X, 2026</p><p>No numbers here</p></div>', opts());
    expect(r.claims).toEqual([
      { nodeId: 'n2', factIds: ['f3', 'f5'], sentence: '62% reuse', kind: 'factual', status: 'unchecked' },
      { nodeId: 'n3', factIds: [], sentence: 'Up from 54%', kind: 'factual', status: 'unchecked' },
    ]);
  });

  test('keepIds: a listed data-vb-id is kept once; other elements get fresh ids', () => {
    const r = toDesignPage('<div data-vb-id="n1" data-name="Page"><p data-vb-id="n7">A</p><p data-vb-id="n7">B</p><p data-vb-id="n99">C</p></div>', opts({ ids: createIdGen(100), keepIds: new Set(['n1', 'n7']) }));
    expect([r.root.id, ...kids(r.root).map((n) => n.id)]).toEqual(['n1', 'n7', 'n100', 'n101']);
  });
});

test('Review Focus 3 through sanitise: nested duplicate names, an empty <p> and loose root text give unique names, each listed in lost (review)', () => {
  const model = '<div data-name="Page">Loose words<div data-name="Card"><p data-name="Text">x</p><div data-name="Card"><p data-name="Text">y</p></div><p data-name="Empty"></p></div></div>';
  const clean = sanitise(model);
  const { root, lost } = toDesignPage(clean.html, opts());
  const names: string[] = [];
  const walk = (n: Node) => { if ((n as ElementNode).name) names.push((n as ElementNode).name!); kids(n).forEach(walk); };
  walk(root);
  expect(new Set(names).size).toBe(names.length);
  expect(names).not.toContain('Empty');
  const all = [...clean.lost, ...lost].map((l) => l.what + ' ' + l.reason);
  expect(all.some((x) => /loose text in the page/.test(x))).toBe(true);
  expect(all.some((x) => /empty <p>/.test(x))).toBe(true);
  expect(clean.lost.some((l) => /Card|Text/.test(l.what))).toBe(true);
});

test('a span that only sets a colour is a coloured run, so the headline stays one text (example groups-keep-cut)', () => {
  const { root, lost } = toDesignPage('<div data-name="Page"><h1 data-name="Headline" data-role="headline">Better meetings:<br><span style="color:var(--accent2)">keep 2,</span> <span data-mark="accent">cut 2.</span></h1></div>', opts());
  expect(lost).toEqual([]);
  expect(root.children![0]).toMatchObject({
    name: 'Headline', role: 'headline',
    runs: [{ text: 'Better meetings:\n' }, { text: 'keep 2,', color: '$accent2' }, { text: ' ' }, { text: 'cut 2.', mark: 'accent' }],
  });
  // a span with a name or other styles is still its own part
  const named = toDesignPage('<div data-name="Page"><p data-name="T">a <span data-name="X" style="color:var(--accent)">b</span></p></div>', opts());
  expect((named.root.children![0] as { children?: unknown[] }).children).toBeTruthy();
});

  test('a decoration by its name keeps its place, colour and proportions; a pattern fills a box', () => {
    const r = toDesignPage('<div data-name="Page"><div data-decoration="ring" data-name="Sun" style="position:absolute;left:800px;top:-60px;width:300px;color:var(--ink);opacity:0.3"></div><div data-name="Panel" data-pattern="dots" style="width:200px;height:90px;background:var(--panel)"></div></div>', opts());
    const [sun, panel] = kids(r.root) as ElementNode[];
    expect(sun).toMatchObject({ tag: 'svg', name: 'Sun', role: 'decoration', style: { position: 'absolute', left: '800px', top: '-60px', width: '300px', height: '300px', opacity: '0.3' } });
    expect(JSON.stringify(sun!.children)).toContain('$ink');
    expect(JSON.stringify(sun!.children)).not.toContain('$accent');
    expect(panel!.filling).toMatchObject({ type: 'pattern', pattern: 'dots' });
    expect(r.lost).toEqual([]);
  });

  test('a decoration or a pattern that does not exist is named, with the names there are', () => {
    const r = toDesignPage('<div data-name="Page"><div data-decoration="unicorn"></div><div data-name="Panel" data-pattern="fur" style="width:200px;height:200px;background:var(--accent)"></div></div>', opts());
    expect(r.lost.map((l) => l.what)).toEqual(['data-decoration="unicorn"', 'data-pattern="fur"']);
    expect(r.lost[0]!.reason).toContain('half-circle');
  });
