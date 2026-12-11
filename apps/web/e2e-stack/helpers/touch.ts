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
