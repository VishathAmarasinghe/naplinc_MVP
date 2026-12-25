import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { DesignSchema, firstBrand, loadBrand, newDesign, type Node } from '@vb/schema';
import { brandKit, FileStore } from '@vb/store';
import { lockChoices, madeLook, projectRuntime, settleLook } from './look.ts';
import { claimTexts } from './nodes/claimTexts.ts';
import type { Runtime } from './runtime.ts';

/** A new carousel is made with the user's own brand, and what is changed by hand later holds for the agents too. */

let root: string;
let rt: Runtime;
let id: string;
const brand = loadBrand(brandJson);
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-look-'));
  const store = new FileStore(root);
  rt = { store, brand } as unknown as Runtime;
  id = (await store.createProject({ name: 'One', design: newDesign(brand, 'carousel') })).id;
});
afterEach(() => rm(root, { recursive: true, force: true }));
const words = (w: object) => ({ name: '', handle: '', company: '', website: '', ...w });
const kit = () => brandKit(rt.store, firstBrand(brand));
const colors = { bg: '#FFFFFF', ink: '#111111', accent: '#5B4BDB' } as const;

test('nothing entered: as before', async () => {
  expect(await settleLook(rt, id, undefined)).toBeUndefined();
  expect(await madeLook(rt.store, id)).toBeUndefined();
});

test('name, colours and fonts come from the brand; what was said for this carousel wins', async () => {
  const fonts = { heading: { family: 'Lora', weight: 700 }, body: { family: 'Inter', weight: 400 } };
  await kit().save({ revision: 0, words: words({ name: 'Ann', handle: '@ann', company: 'Acme' }), colors, fonts });
  expect(await settleLook(rt, id, { templates: 'none' })).toEqual({ templates: 'none', name: 'Ann', handle: '@ann', colors, fonts });
  expect((await projectRuntime(rt, id)).brand).toMatchObject({ name: 'Ann', handle: '@ann' });
  expect(await settleLook(rt, id, { name: 'Bo', colors: { ...colors, accent: '#AA0000' } })).toMatchObject({ name: 'Bo', colors: { accent: '#AA0000' }, fonts });
  expect((await settleLook(rt, id, { name: 'Bo' }))!.handle).toBeUndefined();
});

test('a company signs with its logo; colours nobody can read are left out', async () => {
  const { revision } = await kit().save({ revision: 0, words: words({ company: 'Acme', website: 'acme.com' }), colors: { ...colors, ink: '#EEEEEE' } });
  expect(revision).toBe(1);
  await kit().setPicture('logo', { data: Buffer.from('png'), ext: 'png', mime: 'image/png', width: 300, height: 100, brightness: 0.5 });
  expect(await settleLook(rt, id, undefined)).toEqual({ name: 'Acme', handle: 'acme.com', logo: { asset: 'a1', width: 300, height: 100 } });
});

test('a name changed on the slides is the name the agents go on with, and needs no approval', async () => {
  const p = (nid: string, text: string, more: object = {}): Node => ({ id: nid, tag: 'p', runs: [{ text }], ...more }) as Node;
  const base = newDesign(brand, 'carousel');
  const design = DesignSchema.parse({ ...base, nextId: 99, pages: [{ ...base.pages[0]!, root: { id: 'r1', tag: 'div', children: [
    p('n1', 'Ann Lee', { brand: 'name' }), p('n2', '@ann', { brand: 'handle' }), p('n3', '1', { brand: 'page' }), { id: 'n4', tag: 'div', brand: 'swipe', children: [p('n5', 'Swipe')] },
    p('n6', '9 of 10 doctors agree', { brand: 'page' }), p('n7', 'Up 40% in a week', { brand: 'name' }), p('n8', 'Anything else'),
  ] } }] });
  const made = await rt.store.createProject({ name: 'Two', design });
  expect((await projectRuntime(rt, made.id)).brand).toMatchObject({ name: 'Ann Lee', handle: '@ann' });
  expect(claimTexts(design).map((t) => t.partId)).toEqual(['n6', 'n7', 'n8']);
});

test('the photo of the brand goes with the person\'s own name, unless they leave it out', async () => {
  await kit().save({ revision: 0, words: words({ name: 'Ann' }) });
  await kit().setPicture('photo', { data: Buffer.from('png'), ext: 'png', mime: 'image/png', width: 300, height: 300, brightness: 0.5 });
  expect(await settleLook(rt, id, undefined)).toMatchObject({ photo: { asset: 'a1' } });
  expect((await projectRuntime(rt, id)).photo).toMatchObject({ asset: 'a1' });
  expect((await settleLook(rt, id, { name: 'Bo' }))!.photo).toBeUndefined();
  expect((await settleLook(rt, id, { photo: false }))!.photo).toBe(false);
  expect((await projectRuntime(rt, id)).photo).toBeUndefined();
});

test('what was chosen at the start is locked like a choice in the panels, and nothing else', () => {
  const base = newDesign(brand, 'carousel');
  const design = DesignSchema.parse({ ...base, nextId: 99, pages: [{ ...base.pages[0]!, root: { id: 'r1', tag: 'div', children: [
    { id: 'n1', tag: 'h1', role: 'headline', runs: [{ text: 'What Ann says' }] }, { id: 'n2', tag: 'div', name: 'Page footer', children: [{ id: 'n3', tag: 'p', runs: [{ text: 'Ann' }] }] },
    { id: 'n4', type: 'image', asset: 'a7', frame: { w: 90, h: 90, shape: 'oval' }, focus: { x: 0.5, y: 0.5 }, zoom: 1 },
  ] } }] });
  const own = firstBrand(brand);
  expect(lockChoices(design, undefined, own)).toBe(design);
  const d = lockChoices(design, { name: 'Ann', colors, fonts: { heading: { family: 'Lora', weight: 700 } }, background: { kind: 'pattern', name: 'dots' }, photo: { asset: 'a7', width: 1, height: 1 } }, own);
  expect(d.lockedTokens).toEqual(expect.arrayContaining(['bg', 'ink', 'accent', 'font-heading']));
  expect(d.lockedTokens).not.toContain('font-body');
  expect(d.pages[0]!.locked).toEqual(['background']);
  const [title, footer, photo] = d.pages[0]!.root.children as { locked?: string[]; children?: { locked?: string[] }[] }[];
  expect([title!.locked, footer!.children![0]!.locked, photo!.locked]).toEqual([undefined, ['runs'], ['asset']]);
});
