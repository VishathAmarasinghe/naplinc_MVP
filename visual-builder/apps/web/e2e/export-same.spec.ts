import { expect, test } from '@playwright/test';
import { sources } from './designs.ts';
import { boxes, choose, differs, drag, grip, mod, notices, openPosition, openPost, pageAt } from './kit.ts';

/** What the canvas shows is what the export gives, also after parts were moved, scaled and turned by hand. */
test.describe.configure({ timeout: 90_000 });

for (const source of sources()) {
  test(`the export of ${source.name} equals the canvas`, async ({ page, request, browser, baseURL }) => {
    const id = await source.make(request);
    const [pageId] = (await openPost(page, id)) as [string];
    const at = await pageAt(page);
    const parts = await page.evaluate((p) => window.__editor.ids(p), pageId);
    // The first part is turned, the last one that has a corner is scaled, one in the middle is moved.
    await choose(page, [parts[0]!]);
    await openPosition(page);
    const angle = page.getByLabel('Angle');
    if (await angle.count()) { await angle.fill('4'); await angle.press('Enter'); }
    await choose(page, [parts[Math.floor(parts.length / 2)]!]);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowUp');
    await choose(page, [parts.at(-1)!]);
    const corner = page.locator('[data-handle="1,1"]');
    if (await corner.count()) {
      await page.keyboard.down(mod);
      await drag(page, await grip(page, '1,1'), { x: -12 * at.scale, y: -12 * at.scale });
      await page.keyboard.up(mod);
    }
    await choose(page, []);
    expect(Object.keys(await boxes(page, pageId)).length).toBeGreaterThan(0);
    const share = await differs(page, request, browser, baseURL!, id);
    console.log(`${source.name}: ${(share * 100).toFixed(3)}% of the pixels differ`);
    expect(share).toBeLessThan(0.001);
    expect(await notices(page)).toEqual([]);
  });
}
