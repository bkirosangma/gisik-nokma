import type { Page } from '@playwright/test';

/**
 * Where a finger can START on the timeline panel: inside the part of it that is on screen and not under the phone's fixed bottom bar.
 *
 * Why this is not `panel.y + panel.height - 40`: on a phone the panel is at least 320 px tall and sits below the numbers, so on CI's fresh
 * seed (run 48841797356, trace screenshots) its bottom edge was BELOW the 844 px fold, behind the fixed `Phone` nav. A touch begun there
 * is not on the panel: Chromium scrolled the PAGE (305 px) and the panel (`overscroll-behavior: contain`) never moved. That is the spec's
 * geometry, not the product: a finger on the visible panel scrolls the panel and nothing chains. The point is hit-tested so a layout that
 * leaves no visible panel fails here, with the reason, instead of as a scroll that "moved nothing".
 */
export async function visiblePanelTouchPoint(page: Page): Promise<{ x: number; y: number }> {
  const point = await page.evaluate(() => {
    const panel = document.querySelector('.gn-tlg-panel');
    if (panel === null) return null;
    const r = panel.getBoundingClientRect();
    const nav = document.querySelector('nav[aria-label="Phone"]');
    const navTop = nav === null ? window.innerHeight : nav.getBoundingClientRect().top;
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, window.innerHeight, navTop);
    const x = r.left + r.width / 2;
    const y = bottom - 24;
    const hit = document.elementFromPoint(x, y)?.closest('.gn-tlg-panel') != null;
    return { x, y, visible: bottom - top, hit };
  });
  if (point === null) throw new Error('no .gn-tlg-panel on the page');
  if (!point.hit || point.visible < 48) {
    throw new Error(`the timeline panel has no touchable part on screen (visible ${Math.round(point.visible)} px, point ${Math.round(point.x)},${Math.round(point.y)} hit it: ${String(point.hit)})`);
  }
  return { x: point.x, y: point.y };
}

/**
 * A finger drag up the page by `steps * stepPx`, one move per two animation frames (Chromium hands a CDP touchMove to the page a frame later; a
 * burst can end before the page has taken the scroll on a slow runner: the same pacing `timeline-stress.spec.ts` uses). Returns what the page
 * saw, so a drag that moved nothing says WHERE it landed instead of only "0".
 */
export async function dragUp(page: Page, cdp: { send(method: string, params: object): Promise<unknown> }, from: { x: number; y: number }, steps = 12, stepPx = 20): Promise<string> {
  await page.evaluate(() => {
    const w = window as unknown as { __touchLog: string[] };
    w.__touchLog = [];
    for (const type of ['touchstart', 'pointercancel', 'scroll'] as const) {
      document.addEventListener(type, (e) => {
        const t = e.target as Element | Document;
        w.__touchLog.push(`${type}:${t instanceof Element ? `${t.tagName.toLowerCase()}.${String(t.className).split(' ')[0]}` : 'document'}`);
      }, { capture: true, passive: true });
    }
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let i = 1; i <= steps; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x, y: from.y - i * stepPx }] });
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  const log = await page.evaluate(() => [...new Set((window as unknown as { __touchLog: string[] }).__touchLog)].join(' '));
  return `from ${Math.round(from.x)},${Math.round(from.y)} saw [${log}]`;
}
