import { expect, test } from '@playwright/test';

type Row = { name: string; nodes: number; edges: number; cold: number | null; p50: number; p95: number; max: number };
type Bars = { done: boolean; phone: boolean; rows: Row[]; longTasks: number[]; userAgent: string };

// planner ruling 2026-10-04: T1-Q2. Headless Chromium is a floor, never the §13 bar (README:14, playwright.config.ts:3-5):
// this spec checks the record's SHAPE; the bars are recorded from the owner's GPU run and the real phone (Steps 7 to 9).
test('29.233 ELK in a Worker: the harness records the §13 layout rows on this machine (desktop; a headless floor, never the bar)', async ({ page }) => {
  // the config's per-test timeout is 120 s (playwright.config.ts:8 on the ref), which would cut the 360 s wait below short. Measured: the whole run took 144 to 180 s on a loaded machine (load1 8 to 75), so the plan's 180 s wait sat on the edge of a timeout and a shared gate runner is such a machine.
  test.setTimeout(420_000);
  // the Vite root is `harness/` (vite.config.ts:46 on the ref; Part 1's own page is `/stress.html`), so the page is served at the root
  await page.goto('/elk-bars.html');
  await page.waitForFunction(() => (window as unknown as { __elkBars?: { done: boolean } }).__elkBars?.done === true, undefined, { timeout: 360_000 });
  const bars = (await page.evaluate(() => (window as unknown as { __elkBars: Bars }).__elkBars)) as Bars;
  // Printed so the floor reaches the handoff, named as what it is (README:14: "LOCAL, headless", never a pass).
  console.info(`elk-bars (LOCAL, headless floor) ${JSON.stringify(bars.rows)} longTasks>50ms=${JSON.stringify(bars.longTasks.filter((d) => d > 50))} ${bars.userAgent}`);
  // the record's shape: the four desktop rows, in order, at the sizes they claim
  expect(bars.phone).toBe(false);
  expect(bars.rows.map((r) => [r.name, r.nodes, r.edges])).toEqual([['13/17 mockup', 13, 17], ['60/80', 60, 80], ['150/200', 150, 200], ['300/400', 300, 400]]);
  // only the first row carries the cold (worker-load) figure
  expect(bars.rows.map((r) => r.cold === null)).toEqual([false, true, true, true]);
  // every timing is a measured number, ordered as percentiles are
  for (const r of bars.rows) {
    expect([r.p50, r.p95, r.max].every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
    expect(r.p50).toBeLessThanOrEqual(r.p95);
    expect(r.p95).toBeLessThanOrEqual(r.max);
  }
  // the long-task observer is LIVE (the harness swallows an `observe()` failure, and an unknown entry type only warns), so the
  // owner's run can read its long tasks from this record. `result.longTasks` is the observer's own array: a task queued now lands in it.
  await page.evaluate(() => {
    setTimeout(() => {
      const end = performance.now() + 120;
      while (performance.now() < end);
    }, 0);
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __elkBars: Bars }).__elkBars.longTasks.some((d) => d >= 100))).toBe(true);
});
