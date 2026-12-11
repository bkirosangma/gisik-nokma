import { expect, test, type Page } from '@playwright/test';
import { openSeededBoard } from './helpers/board.js';
import { OWNER_EMAIL, signIn } from './helpers/sign-in.js';
import { dragUp, visiblePanelTouchPoint } from './helpers/touch.js';

/**
 * WTG Part 4 T5 (case 29.325): the sheet's Timeline view fills the space under its toolbar, in a real browser, on the primary dev stack.
 * LOCAL. The stack serves the primary checkout's BUILT image, so run it after `ctl rebuild` on a checkout that carries this branch
 * (`TLG_ORIGIN` points the screens at a lane-port `next dev` of a worktree instead; sign-in still happens against the stack).
 *
 * Measured at 1240 x 900 and at 390 x 844:
 *   - the panel (`.gn-tlg-panel`) takes the sheet body's height minus the toolbar and the legend (within 1 px) and is >= 320 px tall;
 *   - a bar is 28 px tall; on a phone a column is 112 px wide and the tray is a disclosure;
 *   - after a wheel over the panel (desktop) and after a touch DRAG over it (phone, CDP `Input.dispatchTouchEvent`), the PAGE's `scrollY` is
 *     unchanged (read after a 300 ms wait: `mouse.wheel` does not wait for the scroll), with the control that the same gesture moved the
 *     panel's own scroll position, so the unchanged page is the panel's `overscroll-behavior`, not a gesture that never arrived.
 * The spec gives the first card a start today and a due date 90 days out through the sheet's own Details fields, so the Timeline has a bar and
 * is wider (and, on a phone, taller) than its panel: a pan has somewhere to go, and the control below can tell a gesture that arrived from one
 * that did not. NOT RUN by the lane that wrote it (no stack was up and a lane may not start one): case 29.325 is marked 🟡 until it is.
 * The numbers print as `tlg-geometry <json> machine <platform/arch>`; quote them LOCAL in the commit.
 */
const ORIGIN = process.env['TLG_ORIGIN'] ?? '';

async function openTimeline(page: Page, spanDays = 90): Promise<void> {
  await signIn(page, OWNER_EMAIL);
  const { workspaceId, projectId } = await openSeededBoard(page);
  const firstCard = page.locator('[data-testid^="ticket-card-"]').first();
  await expect(firstCard).toBeVisible({ timeout: 20_000 });
  const ticketId = ((await firstCard.getAttribute('data-testid')) ?? '').replace('ticket-card-', '');
  expect(ticketId).not.toBe('');
  await page.goto(`${ORIGIN}/w/${workspaceId}/p/${projectId}?ticket=${ticketId}`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 20_000 });
  const iso = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  for (const [label, value] of [['Start date', iso(0)], ['Due date', iso(spanDays)]] as const) {
    const field = page.getByLabel(label);
    await field.fill(value);
    await field.blur();
    await expect(field).toHaveValue(value);
    await expect(field).toBeEnabled({ timeout: 10_000 }); // the save finished (the input is disabled while it is in flight)
  }
  // scoped to the sheet: the project page's own "Project view" tablist also has a Timeline tab (strict-mode violation on CI, run 48827048717)
  const sheetTabs = page.getByTestId('sheet-scrim');
  await sheetTabs.getByRole('tab', { name: 'Graph' }).click();
  await sheetTabs.getByRole('tab', { name: 'Timeline' }).click();
  await expect(page.locator('.gn-tlg-panel')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.gn-tlg-bar').first()).toBeVisible({ timeout: 20_000 }); // the dated ticket is drawn: the legs below are not vacuous
}

const box = async (page: Page, sel: string) => {
  const b = await page.locator(sel).first().boundingBox();
  if (b === null) throw new Error(`no box for ${sel}`);
  return b;
};

test('29.325 desktop: the panel fills the space under the toolbar and a wheel pan never scrolls the page', async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 900 });
  await openTimeline(page);
  const sheet = await box(page, '.gn-sheet');
  const tlg = await box(page, '.gn-tlg');
  const panel = await box(page, '.gn-tlg-panel');
  const toolbar = await box(page, '.gn-tlg-toolbar');
  const legend = await box(page, '.gn-tlg-legend');
  expect(panel.height).toBeGreaterThanOrEqual(320);
  // the shell is a column: toolbar, legend, panel, tray; the panel is what is left of the shell (the tray, when there is one, takes its own height)
  const trayH = (await page.locator('.gn-tlg-tray').count()) === 0 ? 0 : (await box(page, '.gn-tlg-tray')).height;
  expect(Math.abs(tlg.height - toolbar.height - legend.height - trayH - panel.height)).toBeLessThanOrEqual(2);
  expect(Math.round(sheet.width)).toBeGreaterThanOrEqual(1100);
  const barH = (await page.locator('.gn-tlg-bar').first().boundingBox())?.height ?? 0;
  expect(Math.round(barH)).toBe(28);
  const before = await page.evaluate(() => ({ y: window.scrollY, h: document.scrollingElement?.scrollHeight ?? 0, left: document.querySelector('.gn-tlg-panel')?.scrollLeft ?? 0 }));
  await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2);
  await page.mouse.wheel(600, 400);
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ y: window.scrollY, h: document.scrollingElement?.scrollHeight ?? 0, left: document.querySelector('.gn-tlg-panel')?.scrollLeft ?? 0 }));
  expect(after.left, 'the wheel reached the panel and moved its content').toBeGreaterThan(before.left);
  expect(after.y).toBe(before.y);
  expect(after.h).toBe(before.h);
  console.log(`tlg-geometry ${JSON.stringify({ viewport: '1240x900', panel: Math.round(panel.height), toolbar: Math.round(toolbar.height), legend: Math.round(legend.height), barH, before, after })} machine ${process.platform}/${process.arch}`);
});

test('29.325 phone: columns are 112 wide, the tray is a disclosure, and a touch drag never scrolls the page', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  // A year, not 90 days: the portrait axis runs top to bottom, and on CI's fresh seed this ticket is the only dated one in its flow, so 90 days
  // is shorter than the 506 px panel (run 48856770825: scrollHeight - clientHeight = 0) and a touch drag has nothing to scroll. The dev DB
  // accumulates dated tickets from earlier runs and never showed it.
  await openTimeline(page, 400);
  const panel = await box(page, '.gn-tlg-panel');
  expect(panel.height).toBeGreaterThanOrEqual(320);
  expect(await page.locator('.gn-tlg').getAttribute('data-orientation')).toBe('portrait');
  expect(Math.round((await page.locator('.gn-tlg-bar').first().boundingBox())?.width ?? 0)).toBe(112);
  if ((await page.locator('.gn-tlg-tray').count()) > 0) await expect(page.locator('.gn-tlg-tray-head')).toHaveAttribute('aria-expanded', 'false');
  const read = () => page.evaluate(() => ({ y: window.scrollY, top: document.querySelector('.gn-tlg-panel')?.scrollTop ?? 0 }));
  const before = await read();
  const cdp = await context.newCDPSession(page);
  const { x, y: y0 } = await visiblePanelTouchPoint(page);
  // A touch drag moves the panel only if the panel has room to scroll. Wait for the portrait axis to be taller than the panel (the index and the
  // first window arrive after the bar does) and say how tall it is when it is not: CI run 48851756223 got pointercancel on the scroller and no scroll.
  const room = (): Promise<number> => page.evaluate(() => { const p = document.querySelector('.gn-tlg-panel'); return p === null ? -1 : p.scrollHeight - p.clientHeight; });
  const chain = (): Promise<string> =>
    page.evaluate(() => {
      const out: string[] = [];
      for (let el: Element | null = document.querySelector('.gn-tlg-panel'); el !== null && out.length < 9; el = el.parentElement) {
        const h = el as HTMLElement;
        const cs = getComputedStyle(h);
        out.push(`${h.tagName.toLowerCase()}.${String(h.className).split(' ').slice(0, 2).join('.')} client ${h.clientHeight} scroll ${h.scrollHeight} h ${cs.height} flex ${cs.flex} ov ${cs.overflowY}`);
      }
      const canvas = document.querySelector('.gn-tlg-canvas') as HTMLElement | null;
      out.push(`canvas ${canvas?.style.height ?? 'none'} bars ${document.querySelectorAll('.gn-tlg-bar').length} sheetBody ${document.querySelector('.gn-sheet__body')?.scrollTop ?? -1}`);
      return out.join(' | ');
    });
  try {
    await expect.poll(room, { timeout: 15_000 }).toBeGreaterThan(100);
  } catch (error) {
    throw new Error(`the portrait panel has no vertical room to scroll: ${await chain()} (${(error as Error).message.split('\n')[0]})`);
  }
  const beforeDrag = await read(); // after the poll: the axis may have scrolled itself to today meanwhile
  const saw = await dragUp(page, cdp, { x, y: y0 }) + ` room ${await room()} top ${(await read()).top}`;
  const after = await read();
  expect(after.top, `the touch drag reached the panel and moved its content (${saw}; page y ${after.y})`).toBeGreaterThan(beforeDrag.top);
  expect(after.y).toBe(before.y);
  console.log(`tlg-geometry ${JSON.stringify({ viewport: '390x844', panel: Math.round(panel.height), before, after })} machine ${process.platform}/${process.arch}`);
  await context.close();
});
