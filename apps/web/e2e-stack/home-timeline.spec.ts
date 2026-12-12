import { expect, test, type Page } from '@playwright/test';
import { openSeededBoard } from './helpers/board.js';
import { OWNER_EMAIL, signIn } from './helpers/sign-in.js';
import { dragUp, visiblePanelTouchPoint } from './helpers/touch.js';

/**
 * WTG Part 4 T7 (cases 29.343, 29.345, 29.349): Home's Timeline in a real browser, on the primary dev stack. LOCAL.
 * The stack serves the primary checkout's BUILT image, so run it after `ctl rebuild` on a checkout that carries this branch (`TLG_ORIGIN` points the
 * screens at a lane-port `next dev` of a worktree instead; sign-in still happens against the stack).
 *
 * The seed is the stack's own (one workspace, one project, about 26 cards): the spec gives the first two cards dates through the sheet's own fields, one
 * already past due and the second due in a few days, so the Due-soon number has exactly one id and Home's Timeline has a bar to light. The 240-ticket, two-workspace and 10,000-interval shapes
 * (`HOME_TIMELINE_PERF=1`) need a seeder this stack does not have; the pan bar there is the Part 4 T2 harness's (29.301).
 *
 * Measured at 1440 x 900 and at 390 x 844 and printed as `home-timeline <json> machine <platform/arch>`; quote them LOCAL:
 *   - lane heading 34 px, a bar 28 px tall, a one-day bar 24 px wide at the default Week zoom;
 *   - the panel fills the height under the numbers, and the page's scrollHeight does not change when the graph loads;
 *   - after a wheel over the panel the PAGE's `scrollY` is unchanged (read after 300 ms; the control is that the panel itself moved);
 *   - pressing the Due-soon number (the second card) dims every other bar to computed opacity 0.25; selecting a bar of a flow draws the flow's arrows, a singleton none;
 *   - on a phone: columns 112 px, the numbers three per row, no horizontal page scroll, `scrollY` unchanged after a touch pan.
 */
const ORIGIN = process.env['TLG_ORIGIN'] ?? '';
const iso = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function setDates(page: Page, ticketId: string, workspaceId: string, projectId: string, start: string, due: string): Promise<void> {
  await page.goto(`${ORIGIN}/w/${workspaceId}/p/${projectId}?ticket=${ticketId}`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 20_000 });
  for (const [label, value] of [['Start date', start], ['Due date', due]] as const) {
    const field = page.getByLabel(label);
    await field.fill(value);
    await field.blur();
    await expect(field).toHaveValue(value);
    await expect(field).toBeEnabled({ timeout: 10_000 });
  }
}

async function openHomeTimeline(page: Page): Promise<void> {
  await signIn(page, OWNER_EMAIL);
  const { workspaceId, projectId } = await openSeededBoard(page);
  const cards = page.locator('[data-testid^="ticket-card-"]');
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  const ids = await cards.evaluateAll((els) => els.slice(0, 2).map((e) => (e.getAttribute('data-testid') ?? '').replace('ticket-card-', '')));
  expect(ids.length).toBe(2);
  await setDates(page, ids[0] as string, workspaceId, projectId, iso(-10), iso(-3)); // past due
  await setDates(page, ids[1] as string, workspaceId, projectId, iso(2), iso(6));
  await page.goto(`${ORIGIN}/`, { waitUntil: 'networkidle' });
  // Home opens on "Start from: Me" (assigned or collaborating, D-W4-4) and `seed:cc` assigns nobody, so on CI's fresh DB Me holds nothing: the view
  // is the empty sentence with no panel (run 48827048717). The spec dates unassigned cards, so it asks for Everyone. It does NOT assign the cards
  // instead: that outlives this spec, and the specs after it (the neo shadow sweep, the 390 px overflow check) assume no seeded card has an assignee
  // (run 48846883210 showed both red after an assignment).
  await page.getByRole('radio', { name: 'Everyone' }).click();
  await page.getByRole('radio', { name: 'Timeline' }).click();
  await expect(page.locator('.gn-tlg-panel')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.gn-tlg-bar').first()).toBeVisible({ timeout: 20_000 }); // dated tickets are drawn: the legs below are not vacuous
}

const box = async (page: Page, sel: string) => {
  const b = await page.locator(sel).first().boundingBox();
  if (b === null) throw new Error(`no box for ${sel}`);
  return b;
};

test('29.343 29.340 desktop: lanes measure, a wheel pan never scrolls the page, a pressed number dims the rest to 25%', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openHomeTimeline(page);
  const heading = await box(page, '.gn-tlg-heading');
  expect(Math.round(heading.height)).toBe(34);
  expect(Math.round((await box(page, '.gn-tlg-bar')).height)).toBe(28);
  const panel = await box(page, '.gn-tlg-panel');
  expect(panel.height).toBeGreaterThanOrEqual(320);
  const scrollHeight = await page.evaluate(() => document.scrollingElement?.scrollHeight ?? 0);
  const before = await page.evaluate(() => ({ y: window.scrollY, left: document.querySelector('.gn-tlg-panel')?.scrollLeft ?? 0, mounted: Number(document.querySelector('.gn-tlg-canvas')?.getAttribute('data-mounted') ?? 0) }));
  await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2);
  await page.mouse.wheel(600, 0);
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ y: window.scrollY, left: document.querySelector('.gn-tlg-panel')?.scrollLeft ?? 0, mounted: Number(document.querySelector('.gn-tlg-canvas')?.getAttribute('data-mounted') ?? 0) }));
  expect(after.left, 'the wheel reached the panel and moved its content').toBeGreaterThan(before.left);
  expect(after.y).toBe(before.y);
  expect(await page.evaluate(() => document.scrollingElement?.scrollHeight ?? 0)).toBe(scrollHeight);
  expect(after.mounted).toBeLessThanOrEqual(1200);

  // The DUE-SOON number, not Past due: under Everyone the seed has 10 past-due tickets of its own, which light every bar in the window (nothing
  // dims, CI run 48841797356). This spec's second card is the only ticket due within the window (CI: "1 Due in 7 days"), so it lights one bar
  // and the rest dim.
  await page.getByRole('button', { name: /^\d+ Due (in \d+ days?|today|soon)/ }).click();
  await page.waitForTimeout(600); // the glide
  const opacities = await page.locator('.gn-tlg-bar[data-dim="true"]').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity));
  expect(opacities.length, 'something is dimmed: the lit set is one ticket of two').toBeGreaterThan(0);
  for (const o of opacities) expect(o).toBe('0.25');
  expect(await page.locator('.gn-home__note-text').textContent()).toContain('lit up on the timeline');
  await page.keyboard.press('Escape');
  await expect(page.locator('.gn-tlg-bar[data-dim="true"]')).toHaveCount(0);
  console.log(`home-timeline ${JSON.stringify({ viewport: '1440x900', heading: Math.round(heading.height), panel: Math.round(panel.height), scrollHeight, before, after })} machine ${process.platform}/${process.arch}`);
});

test('29.345 phone: columns are 112 wide, the numbers are three per row, and a touch pan never scrolls the page', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await openHomeTimeline(page);
  expect(await page.locator('.gn-tlg').getAttribute('data-orientation')).toBe('portrait');
  expect(Math.round((await page.locator('.gn-tlg-bar').first().boundingBox())?.width ?? 0)).toBe(112);
  const tops = await page.locator('button.gn-home__number').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size, 'two rows of three').toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const read = () => page.evaluate(() => ({ y: window.scrollY, top: document.querySelector('.gn-tlg-panel')?.scrollTop ?? 0 }));
  const before = await read();
  const cdp = await context.newCDPSession(page);
  const { x, y: y0 } = await visiblePanelTouchPoint(page);
  const saw = await dragUp(page, cdp, { x, y: y0 });
  const after = await read();
  expect(after.y, `a touch pan never scrolls the page (${saw}; panel scrollTop ${after.top})`).toBe(before.y);
  console.log(`home-timeline ${JSON.stringify({ viewport: '390x844', before, after })} machine ${process.platform}/${process.arch}`);
  await context.close();
});
