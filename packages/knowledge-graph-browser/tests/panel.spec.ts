import { expect, test, type Page } from '@playwright/test';
import { waitStill } from './helpers.js';

/*
 * The view as the web hosts it (KG-C T9; case 27.342's browser half): `harness/main.tsx?panel=sheet` puts it in the ui `Sheet`
 * inside a `.gn-kg-panel`, as `apps/web/src/knowledge-graph/graph-panel.tsx` does for the ticket tab and the note panel. The
 * sheet is 40rem at any window width while the view picks its two-column body by the VIEWPORT, so the panel rules in
 * `packages/ui/src/ui.css` (`KG: T9 tab+panel`) stack it in one column. Measured from the laid-out boxes, at a desktop
 * viewport (1280 × 720) where the view's own two-column arm is on.
 */
type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const errors: string[] = [];
test.afterEach(() => {
  expect(errors.splice(0)).toEqual([]);
});

const stillView = (page: Page) => waitStill(page, () => page.evaluate(() => [window.__kgView.probe!.camera(), window.__kgView.probe!.frames()]));
async function openView(page: Page, query: string): Promise<void> {
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`/index.html${query}`);
  await page.waitForFunction(() => window.__kgView?.probe !== null && window.__kgView?.zones !== null, null, { timeout: 60_000 });
  await stillView(page);
}
const box = (page: Page, sel: string): Promise<Box> =>
  page.evaluate((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, sel);
/** The view's root, its canvas, its inspector and the keys line and list under them. */
async function layout(page: Page): Promise<{ view: Box; canvas: Box; insp: Box; below: Box }> {
  return { view: await box(page, '.gn-kg'), canvas: await box(page, '.gn-kg__canvas'), insp: await box(page, '.gn-kg-insp'), below: await box(page, '.gn-kg__below') };
}

test('27.342 (browser) in a sheet the panel stacks the view: the canvas is the panel\'s width, the inspector 18px under it, the list 10px under that; control: the same sheet without the panel class keeps the inspector beside a narrow canvas', async ({ page }) => {
  await openView(page, '?panel=sheet');
  const sheet = await box(page, '.gn-sheet');
  expect(sheet.width).toBeCloseTo(640, 0); // 40rem: the sheet, not the 1280px window, is what the view has
  const { view, canvas, insp, below } = await layout(page);
  expect(canvas.width).toBeCloseTo(view.width, 0);
  expect(insp.left).toBeCloseTo(canvas.left, 0);
  expect(insp.top - canvas.bottom).toBeCloseTo(18, 0); // the body's 1.125rem gap
  expect(below.top - insp.bottom).toBeCloseTo(10, 0); // 0.625rem: the view's own one-column stacking
  expect(below.left).toBeCloseTo(canvas.left, 0);

  // CONTROL, same test: the same Sheet without `.gn-kg-panel` is the viewport's two-column body squeezed into 40rem, the
  // inspector (18.75rem) beside a canvas of what is left.
  await openView(page, '?panel=bare');
  const bare = await layout(page);
  expect(bare.view.width).toBeCloseTo(view.width, 0);
  expect(bare.insp.left - bare.canvas.right).toBeCloseTo(18, 0);
  expect(bare.insp.width).toBeCloseTo(300, 0);
  expect(bare.canvas.width).toBeCloseTo(bare.view.width - 300 - 18, 0);
});

test('27.342 (browser) the phone view keeps its own stacking inside the panel; control: the same phone view outside a panel', async ({ page }) => {
  await openView(page, '?config=phone');
  const own = await layout(page);
  expect(own.insp.top - own.canvas.bottom).toBeCloseTo(10, 0);
  expect(own.below.top - own.insp.bottom).toBeCloseTo(10, 0);

  await openView(page, '?config=phone&panel=sheet');
  const inPanel = await layout(page);
  expect(inPanel.canvas.width).toBeCloseTo(inPanel.view.width, 0);
  expect(inPanel.insp.top - inPanel.canvas.bottom).toBeCloseTo(10, 0);
  expect(inPanel.below.top - inPanel.insp.bottom).toBeCloseTo(10, 0);
});

test('27.342 (browser) the loading box is the canvas\'s own height at four window heights, its clamp\'s floor and cap included, so the panel does not jump by a canvas when the view arrives', async ({ page }) => {
  // 600 and 1300 put the canvas on its clamp's 26rem floor (416px) and 46rem cap (736px). At 720 and 1100 alone neither bound
  // binds, so a loading box whose own floor or cap had moved (2.6rem, 460rem) measured the same (reviewer A, P44).
  for (const height of [600, 720, 1100, 1300]) {
    await page.setViewportSize({ width: 1280, height });
    await page.goto('/index.html?panel=loading');
    const loading = await box(page, '.gn-kg-panel--loading');
    await openView(page, '?panel=sheet');
    const { canvas } = await layout(page);
    expect(loading.height, `window height ${height}`).toBeCloseTo(canvas.height, 0);
    // CONTROL: the canvas follows the window (62vh) between its floor and its cap, so a fixed height could not pass every round.
    expect(canvas.height, `window height ${height}`).toBeCloseTo(Math.min(736, Math.max(416, height * 0.62)), 0);
  }
});

test('27.701 CONTROL (browser): the ticket tab and the note panel (the view in a sheet) keep the list unboxed, inside the sheet\'s own scroller; Home\'s box rule is in the same stylesheet', async ({ page }) => {
  await openView(page, '?panel=sheet');
  const list = await page.evaluate(() => {
    const ul = document.querySelector('.gn-kg-list .gn-kg-links')!;
    const cs = getComputedStyle(ul);
    return { boxed: ul.classList.contains('gn-kg-list__box'), maxHeight: cs.maxHeight, overflowY: cs.overflowY, scroller: getComputedStyle(document.querySelector('.gn-sheet__body')!).overflowY };
  });
  expect(list).toEqual({ boxed: false, maxHeight: 'none', overflowY: 'visible', scroller: 'auto' });
  // the haystack: the rule exists here, so `none` above is the sheet not taking it, not a stylesheet without it
  const ruled = await page.evaluate(() => [...document.styleSheets].some((s) => [...s.cssRules].some((r) => (r as CSSStyleRule).selectorText === '.gn-kg-list__box')));
  expect(ruled).toBe(true);
});

/*
 * 27.703–27.704 (release walk row 10): after a double-click the trail holds Back and two crumbs; Back (or the first crumb)
 * empties it, and the trail unmounts with the button that had focus. In the Sheet the ticket tab and the note panel use,
 * focus then fell to the sheet's first stop. The view hands it to its canvas first.
 */
async function centreOnT133(page: Page): Promise<void> {
  // After a Back the view re-centres and re-lays out; under load (a full gate) GN-133 was still moving when its point was
  // read, and the double-click landed on GN-160 / the GN-133→GN-142 edge (the failure snapshot). Wait for the view and
  // for GN-133's own point to hold still before reading it.
  await stillView(page);
  await waitStill(page, () => page.evaluate(() => window.__kgView.probe!.viewportOf('ticket:t133')));
  const p = await page.evaluate(() => {
    const s = document.querySelector('.gn-kg__stage')!.getBoundingClientRect();
    const v = window.__kgView.probe!.viewportOf('ticket:t133')!;
    return { x: s.left + v.x, y: s.top + v.y };
  });
  await page.mouse.dblclick(p.x, p.y);
  await expect(page.getByRole('button', { name: 'Back to GN-142' })).toBeVisible();
  await stillView(page);
}
const focusNow = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement!;
    return { mount: a.classList.contains('gn-kg__mount'), ring: a.matches(':focus-visible'), name: a.getAttribute('aria-label') };
  });

test('27.703 (browser) in a sheet, Back by keyboard (Enter) and the first crumb by keyboard (Space) leave focus on the graph\'s canvas, ringed, naming the first centre again', async ({ page }) => {
  await openView(page, '?panel=sheet');
  await centreOnT133(page);
  await page.getByRole('button', { name: 'Back to GN-142' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.gn-kg__trail')).toHaveCount(0);
  expect(await focusNow(page)).toEqual({ mount: true, ring: true, name: 'Knowledge Graph of items linked to GN-142' });

  await centreOnT133(page);
  await page.locator('.gn-kg__crumb', { hasText: 'GN-142' }).focus();
  await page.keyboard.press(' ');
  await expect(page.locator('.gn-kg__trail')).toHaveCount(0);
  expect(await focusNow(page)).toEqual({ mount: true, ring: true, name: 'Knowledge Graph of items linked to GN-142' });
});

test('27.704 CONTROL (browser): a mouse Back shows no focus ring anywhere (as before: the click\'s focus fell with the trail); Esc from the canvas keeps focus where it was', async ({ page }) => {
  await openView(page, '?panel=sheet');
  await centreOnT133(page);
  await page.getByRole('button', { name: 'Back to GN-142' }).click();
  await expect(page.locator('.gn-kg__trail')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelectorAll(':focus-visible').length)).toBe(0);

  await centreOnT133(page);
  await page.locator('.gn-kg__mount').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gn-kg__trail')).toHaveCount(0);
  expect((await focusNow(page)).mount).toBe(true);
});
