import { describe, expect, test } from 'vitest';
import { EMPTY_PICTURE, PICTURE_FRAMES, type ImageNode } from '@vb/schema';
import { sample, testCtx } from '../testkit.ts';
import { renderNode, type NodeEnv } from './index.ts';

const d = sample();
const photo = d.pages[0]!.root.children![2] as ImageNode;
const env: NodeEnv = { ctx: testCtx(), tokens: d.tokens, isRoot: false };

describe('image nodes', () => {
  test('frame, cropped img, tint and fade', () => {
    const html = renderNode(photo, env);
    expect(html.startsWith('<div data-vb-id="n4" data-name="Photo" style="position:relative;overflow:hidden;width:952px;height:500px;border-radius:24px;flex:none">')).toBe(true);
    expect(html).toContain('<img src="/files/projects/p/assets/a1.preview.jpg" alt="" draggable="false" style="position:absolute;');
    expect(html).toContain('max-width:none;filter:brightness(100%) contrast(110%) saturate(90%)"');
    expect(html).toContain('<div style="position:absolute;inset:0;background:var(--accent);opacity:0.1"></div>');
    expect(html).toContain('<div style="position:absolute;inset:0;background:linear-gradient(to bottom, transparent 60%, var(--bg) 100%)"></div>');
    expect(html.endsWith('</div>')).toBe(true);
  });

  test('img geometry comes from computeCrop on the asset natural size', () => {
    // a1 is 2000x1000; frame 952x500 -> scale max(0.476, 0.5) * 1.2 = 0.6 -> 1200x600; top 250-240=10 clamps to 0
    expect(renderNode(photo, env)).toContain('left:-124px;top:0px;width:1200px;height:600px;');
  });

  test('filters 100/100/100 emit no filter property', () => {
    const n = { ...photo, filters: { brightness: 100, contrast: 100, saturation: 100 } };
    expect(renderNode(n, env)).not.toContain('filter:');
    const { filters: _f, ...noFilters } = photo;
    expect(renderNode(noFilters as ImageNode, env)).not.toContain('filter:');
  });

  test('flip mirrors the img', () => {
    expect(renderNode({ ...photo, flip: true }, env)).toContain(';transform:scaleX(-1)"');
  });

  test('missing asset renders "Missing image" frame without throwing', () => {
    const n = { ...photo, asset: 'a404' };
    const html = renderNode(n, env);
    expect(html).toContain('data-vb-missing-image="a404"');
    expect(html).toContain('background:var(--panel)');
    expect(html).toContain('Missing image');
    expect(html).not.toContain('<img');
  });

  test('a free image keeps page coordinates before its frame style', () => {
    const n = { ...photo, position: { x: 10, y: 20, w: 952, z: 2, home: { parentId: 'n1', afterId: null } } };
    expect(renderNode(n, env)).toContain('style="position:absolute;left:10px;top:20px;width:952px;z-index:2;overflow:hidden;height:500px;');
  });
});

describe('frames', () => {
  const framed = (frame: ImageNode['frame'], more: Partial<ImageNode> = {}) => renderNode({ ...photo, frame, ...more }, env);
  test('a radius of its own wins over that of the shape, and only square and round frames have one', () => {
    expect(framed({ w: 400, h: 300, shape: 'rect', radius: 33 })).toContain('border-radius:33px');
    expect(framed({ w: 400, h: 300, shape: 'rounded', radius: 0 })).not.toContain('border-radius:24px');
    expect(framed({ w: 400, h: 300, shape: 'oval', radius: 33 })).not.toContain('border-radius:33px');
  });
  test('every shape is drawn in the size of the whole frame, with its picture and while it waits for one', () => {
    for (const f of PICTURE_FRAMES) {
      const html = framed({ w: f.w, h: f.h, shape: f.shape });
      expect(html, f.slug).toContain(`width:${f.w}px;height:${f.h}px`);
      expect(html, f.slug).toContain('a1.preview.jpg');
      const waits = framed({ w: f.w, h: f.h, shape: f.shape }, { asset: EMPTY_PICTURE });
      expect(waits, f.slug).toContain('data-vb-waiting');
      expect(waits, f.slug).not.toContain('<img');
    }
  });
});
