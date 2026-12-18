// Test helpers for the checks tests (not exported from the package).
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import sampleJson from '../../schema/fixtures/sample-design.json' with { type: 'json' };
import { loadBrand, type Design, type MeasuredNode, type PageMeasurement } from '@vb/schema';

export const brand = loadBrand(brandJson);
export const sample = (): Design => structuredClone(sampleJson) as unknown as Design;

export function node(id: string, over: Partial<MeasuredNode> = {}): MeasuredNode {
  return { id, kind: 'text', box: { x: 100, y: 100, w: 400, h: 60 }, clipped: { x: 0, y: 0 }, free: false, decoration: false, parentId: 'n1', fontSizePx: 28, minFontSizePx: 28, color: '#111111', bgColor: '#FFFFFF', textLength: 20, ...over };
}

export function page(nodes: MeasuredNode[], over: Partial<PageMeasurement> = {}): PageMeasurement {
  const root: MeasuredNode = { id: 'n1', name: 'Page', kind: 'element', box: { x: 0, y: 0, w: 1080, h: 1350 }, clipped: { x: 0, y: 0 }, free: false, decoration: false };
  return { pageId: 'p1', w: 1080, h: 1350, fontsReady: true, nodes: [root, ...nodes], ...over };
}
