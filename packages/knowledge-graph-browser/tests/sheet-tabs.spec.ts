import { expect, test, type Page } from '@playwright/test';
import { dropRules, dropSharedNowrap } from './css-controls.js';

/*
 * The ticket sheet's four sections in a real browser (kg-walk-fixes-2 item 1; the release walk's P2-1), on
 * `harness/sheet-tabs.html`: the REAL `TicketSheet` with the REAL Knowledge Graph in its fourth (Graph) tab, ui.css and the web
 * app's globals.css, neo light. Every leg sets a LITERAL viewport width and asserts `window.innerWidth` took it.
 *
 * - 27.680 / 27.681: with each section selected in turn, `.gn-sheet__body` never scrolls sideways, every label is ONE line
 *   (`Range.getClientRects()` of the tab's text, not the 44px button's height), and neo's selected bar lies below the whole
 *   label and within it. Below 40rem the track itself scrolls (overflow-x auto, wider than its box, 0.625rem a side); from
 *   641px it does not (overflow-x visible, 1rem a side). CONTROLs, same leg, on the live stylesheet: at 360 the sheet's
 *   phone arm deleted, the body scrolls sideways; at 1280 the shared item's `nowrap` removed (case 27.686, ui.css
 *   `.gn-segmented__item`), the old two-word label breaks onto two lines under the bar while the other three stay one line (since WTG3 T6 the label is `Graph`, so the control reads the computed `white-space`).
 * - 27.682: the keyboard alone (arrows with wraparound, Home, End) reaches all four at 360, and the selected tab is the
 *   focused one and wholly inside the track, clear of a faded edge.
 * - 27.683: a TAP on the visible sliver of the Graph tab at 360 brings it wholly into view, and the graph's
 *   Add link (the host taking the sheet back to Details) brings Details back. CONTROL, same legs: with the track's
 *   `scrollTo` stubbed out, Chrome leaves the tapped tab half hidden and Details off the start (measured: Chrome does not
 *   scroll a button focused by a click), so the reveal is what these legs witness.
 */

const NAMES = ['Details', 'History', 'Attachments', 'Graph'] as const;

type Tab = { name: string; selected: boolean; left: number; right: number; lines: number; textLeft: number; textRight: number; textBottom: number; padLeft: number; bar: { top: number; centre: number } | null };
type Measure = {
  body: { sw: number; cw: number };
  track: { left: number; right: number; sw: number; cw: number; sl: number; overflowX: string; scrollbar: string; overscroll: string; atStart: string | undefined; atEnd: string | undefined; fade: number };
  tabs: Tab[];
};

/** Everything the legs read, in one pass inside the page. */
function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const track = document.querySelector<HTMLElement>('[role="tablist"][aria-label="Ticket sections"]')!;
    const body = document.querySelector<HTMLElement>('.gn-sheet__body')!;
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const fadeRaw = getComputedStyle(track).getPropertyValue('--gn-scroll-fade-size').trim();
    const fade = fadeRaw.endsWith('rem') ? parseFloat(fadeRaw) * rootPx : parseFloat(fadeRaw) || 0;
    const t = track.getBoundingClientRect();
    const tabs = [...track.querySelectorAll<HTMLElement>('[role="tab"]')].map((tab) => {
      const box = tab.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(tab.querySelector('.gn-segmented__label') ?? tab);
      const text = range.getBoundingClientRect();
      const after = getComputedStyle(tab, '::after');
      const bar =
        after.content === 'none' || after.content === 'normal'
          ? null
          : { top: box.bottom - parseFloat(after.bottom) - parseFloat(after.height), centre: box.left + parseFloat(after.left) };
      return {
        name: tab.textContent ?? '',
        selected: tab.getAttribute('aria-selected') === 'true',
        left: box.left,
        right: box.right,
        lines: range.getClientRects().length,
        textLeft: text.left,
        textRight: text.right,
        textBottom: text.bottom,
        padLeft: parseFloat(getComputedStyle(tab).paddingLeft),
        bar,
      };
    });
    return {
      body: { sw: body.scrollWidth, cw: body.clientWidth },
      track: { left: t.left, right: t.right, sw: track.scrollWidth, cw: track.clientWidth, sl: track.scrollLeft, overflowX: getComputedStyle(track).overflowX, scrollbar: getComputedStyle(track).scrollbarWidth, overscroll: getComputedStyle(track).overscrollBehaviorX, atStart: track.dataset['atStart'], atEnd: track.dataset['atEnd'], fade },
      tabs,
    };
  });
}

/** The tab is wholly inside the track, and clear of the fade on any edge that is faded (`data-at-* = false`). */
function inView(m: Measure, name: string): boolean {
  const tab = m.tabs.find((x) => x.name === name)!;
  const start = m.track.left + (m.track.atStart === 'false' ? m.track.fade : 0);
  const end = m.track.right - (m.track.atEnd === 'false' ? m.track.fade : 0);
  return tab.left >= start - 0.5 && tab.right <= end + 0.5;
}

async function open(page: Page, width: number, query = ''): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/sheet-tabs.html${query}`);
  // Vite may discover a dependency on a fresh cache and reload the page once: read nothing before the load that sticks.
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => window.innerWidth), 'the literal viewport width took').toBe(width);
  await expect(page.getByRole('tablist', { name: 'Ticket sections' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Graph' })).toBeVisible();
}

/** Selects a section the way a reader does with a pointer, and waits for its panel. */
async function choose(page: Page, name: (typeof NAMES)[number]): Promise<void> {
  await page.getByRole('tab', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
  if (name === 'Graph') await expect(page.locator('.gn-kg__bar')).toBeVisible();
}

const WIDTHS = [360, 390, 640, 641, 768, 1280] as const;
for (const width of WIDTHS) {
  test(`27.680 / 27.681 at a literal ${width}px: the body never scrolls sideways and every label is one line under its bar`, async ({ page }) => {
    await open(page, width);
    const phone = width <= 640;
    for (const name of NAMES) {
      await choose(page, name);
      const m = await measure(page);
      expect(m.body.sw, `${name} selected: .gn-sheet__body scrollWidth == clientWidth`).toBe(m.body.cw);
      for (const tab of m.tabs) {
        expect(tab.lines, `${tab.name}: one line with ${name} selected`).toBe(1);
        expect(tab.padLeft, `${tab.name}: ${phone ? '0.625rem' : '1rem'} a side`).toBe(phone ? 10 : 16);
      }
      const on = m.tabs.find((x) => x.selected)!;
      expect(on.name).toBe(name);
      expect(on.bar, 'neo draws the selected bar').not.toBeNull();
      expect(on.bar!.top, `${name}: the bar starts below the label's last line`).toBeGreaterThanOrEqual(on.textBottom);
      expect(on.bar!.centre, `${name}: the bar is under the label`).toBeGreaterThanOrEqual(on.textLeft);
      expect(on.bar!.centre, `${name}: the bar is under the label`).toBeLessThanOrEqual(on.textRight);
      expect(m.track.overflowX, phone ? 'the track scrolls inside itself below 40rem' : 'no scroller from 641px').toBe(phone ? 'auto' : 'visible');
      // WTG3 T6: the fourth label is `Graph` (it was `Knowledge Graph`), so the four fit a 390px track; only 360 still overflows it.
      if (width <= 360) expect(m.track.sw, 'the four are wider than the track: it really scrolls').toBeGreaterThan(m.track.cw);
      // Headless Chromium hides every scrollbar and has no page to chain a sideways scroll into, so these two are read
      // off the computed style: the scroller draws no bar under the tabs and keeps a sideways pan to itself.
      if (phone) expect([m.track.scrollbar, m.track.overscroll], 'the phone scroller: no scrollbar, no scroll chaining').toEqual(['none', 'contain']);
      if (!phone) expect(m.track.sw, 'the four fit from 641px').toBe(m.track.cw);
    }
    if (width === 360) {
      // CONTROL, same leg: the sheet's phone arm gone, the walk's failure comes back. Graph is still the selected
      // section (the loop's last); layout is read synchronously after the deletion.
      expect(await dropRules(page, 'gn-ticket-sheet__sections'), 'the phone arm\'s two rules were found and deleted').toBe(2);
      const bare = await measure(page);
      expect(bare.tabs.find((x) => x.selected)!.name).toBe('Graph');
      expect(bare.body.sw, 'CONTROL: without the phone arm the body scrolls sideways at 360').toBeGreaterThan(bare.body.cw);
    }
    if (width === 1280) {
      // CONTROL, same leg: the shared item's nowrap gone (ui.css `.gn-segmented__item`). WTG3 T6: the label is the one word
      // `Graph` now (it was `Knowledge Graph`, which broke onto two lines without nowrap), so a wrap is no longer the witness;
      // the rule itself is: the computed `white-space` is `nowrap` with the rule and `normal` without it.
      const nowrap = () => page.evaluate(() => getComputedStyle(document.querySelector('[role="tab"]')!).whiteSpace);
      expect(await nowrap(), 'the shared item is nowrap').toBe('nowrap');
      expect(await dropSharedNowrap(page), 'the shared one-line declaration was found and removed').toBe(1);
      expect(await nowrap(), 'CONTROL: without the declaration the item is no longer nowrap').toBe('normal');
      const bare = await measure(page);
      const graph = bare.tabs.find((x) => x.name === 'Graph')!;
      expect(graph.selected).toBe(true);
      // the real labels stay on one line even without nowrap: no label is long enough to wrap in the 640px sheet
      for (const tab of bare.tabs) expect(tab.lines, `${tab.name} is one line with the real label`).toBe(1);
    }
  });
}

test('27.682 at a literal 360px the keyboard reaches all four, and the selected tab is the focused one, wholly in view', async ({ page }) => {
  await open(page, 360);
  await page.getByRole('tab', { name: 'Details' }).focus();
  const step = async (key: string, name: (typeof NAMES)[number]) => {
    await page.keyboard.press(key);
    await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name })).toBeFocused();
    await expect.poll(async () => inView(await measure(page), name), `${key} → ${name} wholly in view`).toBe(true);
  };
  await step('ArrowRight', 'History');
  await step('ArrowRight', 'Attachments');
  await step('ArrowRight', 'Graph');
  // Back from the end: History sits under the START fade unless it is brought in clear of it (the scroll-padding).
  await step('ArrowLeft', 'Attachments');
  await step('ArrowLeft', 'History');
  // Whether the track is still scrolled here depends on the system font. With SF it is, and `step` has just asserted the reveal
  // cleared the start fade. With DejaVu Sans (Linux CI, measured: History starts 79px in) Chrome's own focus scroll returns the
  // track to 0 before the reveal runs, so there is no start fade to clear. Either way the fade must follow the scroll.
  await expect.poll(async () => {
    const { track } = await measure(page);
    return track.atStart === (track.sl > 1 ? 'false' : 'true');
  }, 'the start is faded exactly when the track is scrolled off it (the scroll event lags a smooth scroll)').toBe(true);
  await step('ArrowRight', 'Attachments');
  await step('ArrowRight', 'Graph');
  await step('ArrowRight', 'Details'); // wraps
  expect((await measure(page)).track.sl).toBe(0);
  await step('End', 'Graph');
  await step('Home', 'Details');
});

// WTG3 T6: 360 only. At 390 the four tabs now fit the track, so there is no sliver to tap.
for (const width of [360] as const) {
  test(`27.683 at a literal ${width}px a tap on the Graph tab's visible sliver brings it wholly into view; CONTROL: Chrome alone does not`, async ({ page }) => {
    const tapSliver = async () => {
      const at = await page.evaluate(() => {
        const track = document.querySelector('[role="tablist"][aria-label="Ticket sections"]')!.getBoundingClientRect();
        const graph = [...document.querySelectorAll('[role="tab"]')].find((x) => x.textContent === 'Graph')!.getBoundingClientRect();
        return { x: track.right - 4, y: (graph.top + graph.bottom) / 2, hidden: graph.right > track.right };
      });
      expect(at.hidden, 'the tab starts half hidden past the track end').toBe(true);
      await page.mouse.click(at.x, at.y);
      await expect(page.getByRole('tab', { name: 'Graph' })).toHaveAttribute('aria-selected', 'true');
    };
    // CONTROL first: the track's scrollTo stubbed out, the tap selects but the tab stays cut by the track end.
    await open(page, width);
    await page.evaluate(() => {
      HTMLElement.prototype.scrollTo = () => undefined;
    });
    await tapSliver();
    await page.waitForTimeout(500);
    expect(inView(await measure(page), 'Graph'), 'CONTROL: without the reveal the tapped tab stays half hidden').toBe(false);
    // The product: the same tap, the reveal brings it in.
    await open(page, width);
    await tapSliver();
    await expect.poll(async () => inView(await measure(page), 'Graph'), 'the tapped tab is wholly in view').toBe(true);
  });
}

test('27.683 at a literal 360px the graph\'s Add link takes the sheet back to Details and brings Details into view; CONTROL: not without the reveal', async ({ page }) => {
  for (const reveal of [false, true]) {
    await open(page, 360, '?world=lonely');
    await page.getByRole('tab', { name: 'Details' }).focus();
    await page.keyboard.press('End');
    await expect.poll(async () => inView(await measure(page), 'Graph')).toBe(true);
    expect((await measure(page)).track.sl, 'scrolled to the end: Details is off the start').toBeGreaterThan(0);
    if (!reveal) {
      await page.evaluate(() => {
        HTMLElement.prototype.scrollTo = () => undefined;
      });
    }
    await page.getByRole('button', { name: 'Add link' }).click();
    await expect(page.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
    if (reveal) {
      await expect.poll(async () => inView(await measure(page), 'Details'), 'Details is wholly in view').toBe(true);
    } else {
      await page.waitForTimeout(500);
      expect(inView(await measure(page), 'Details'), 'CONTROL: without the reveal Details stays off the start').toBe(false);
    }
  }
});

// WTG3 T6 (29.255, the manual half): the Graph tab's sheet is min(1240px, 94vw), the others stay min(40rem, 94vw), measured on
// the real TicketSheet and ui.css; the width settles after the slide timing and narrows again with the tab.
test('29.255 at 1440px the sheet measures 1240 on the Graph tab and 640 on Details and Attachments; at 1280 it is 94vw; full screen fills the viewport', async ({ page }) => {
  await open(page, 1440);
  const width = () => page.evaluate(() => document.querySelector<HTMLElement>('[role="dialog"]')!.getBoundingClientRect().width);
  await expect.poll(width, { message: 'Details: 40rem', timeout: 15_000 }).toBe(640);
  await page.getByRole('tab', { name: 'Graph' }).click();
  await expect.poll(width, { message: 'Graph: the wide sheet settles at 1240 after the slide timing', timeout: 15_000 }).toBe(1240);
  await expect(page.locator('.gn-kg__bar'), 'the Knowledge view still draws in the wide sheet').toBeVisible();
  await page.getByRole('tab', { name: 'Attachments' }).click();
  await expect.poll(width, { message: 'Attachments: back to 40rem at once with the tab', timeout: 15_000 }).toBe(640);
  await page.getByRole('tab', { name: 'Graph' }).click();
  await expect.poll(width, { timeout: 15_000 }).toBe(1240);
  // 94vw bound: at 1280 the 1240px rule yields to 94vw (1203.2)
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(width, { message: '94vw of 1280', timeout: 15_000 }).toBeCloseTo(1203.2, 0);
  // full screen on the Graph tab: the sheet fills the viewport and the body column has no 53.75rem cap
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(width, { message: 'full screen fills the viewport', timeout: 15_000 }).toBe(1280);
  const body = await page.evaluate(() => document.querySelector<HTMLElement>('.gn-sheet__body')!.getBoundingClientRect().width);
  expect(body, 'no 860px column on the Graph tab').toBeGreaterThan(860 + 100);
});
