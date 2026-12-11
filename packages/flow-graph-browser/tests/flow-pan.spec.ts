import { expect, test } from '@playwright/test';
import { judge } from '../harness/bars.js';
import type { StressRecord } from '../harness/results.js';

type Pan = { done: true; n: number; frames: number; fps: number; worstMs: number; p99Ms: number; moves: number; transform: string; nodes: number; edges: number; userAgent: string };
const URL = '/flow-pan.html'; // Vite's root is `harness/` (vite.config.ts `root: 'harness'`; the webServer probes `/stress.html`): keep in step with Step 0.2's Vite layout
// planner ruling 2026-10-04: T5-Q1/T5-Q2. The bar is asserted only on the owner's GPU run; a headless number is a floor.
const OWNER_GPU_RUN = process.env['FG_HEADED'] === '1';

async function run(page: import('@playwright/test').Page, n: number, throttle: number): Promise<Pan> {
  if (throttle > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  }
  await page.goto(`${URL}?n=${n}`);
  await page.waitForFunction(() => (window as unknown as { __flowPan?: { done: boolean } }).__flowPan?.done === true, undefined, { timeout: 60_000 });
  return (await page.evaluate(() => (window as unknown as { __flowPan: unknown }).__flowPan)) as Pan;
}

// The reasons a desktop record misses `BARS.flow.desktop` (judge reads `scene`, `touch`, `count` and `pan.fps` / `pan.worstMs`).
const missesOf = (r: Pan): string[] => judge({ scene: 'flow', touch: false, count: r.nodes, device: r.userAgent, clickToSettleMs: null, pan: { fps: r.fps, worstMs: r.worstMs } as StressRecord['pan'] });

test.describe('29.254 pan bars (spec §13)', () => {
  test('29.254 desktop: a 300-node flow pans the layer on every frame and, on the owner\'s FG_HEADED=1 run, meets BARS.flow.desktop; control: 13 nodes on the same page draws 13 and moves too', async ({ page }) => {
    await page.setViewportSize({ width: 1240, height: 800 });
    const big = await run(page, 300, 1);
    const misses = missesOf(big);
    console.log(`[wtg3 T5] desktop 300 nodes / ${big.edges} edges (${OWNER_GPU_RUN ? 'FG_HEADED=1, owner GPU' : 'LOCAL, headless floor'}): ${big.fps.toFixed(1)} fps, worst ${big.worstMs.toFixed(1)} ms, p99 ${big.p99Ms.toFixed(1)} ms; misses ${JSON.stringify(misses)}`);
    expect(big.nodes).toBe(300);
    expect(big.frames).toBeGreaterThan(0);
    // the pan really moved the layer on every tick (frames + 1 ticks; the first interval is dropped). A NaN camera writes a
    // transform the browser rejects, so the style keeps its old value and `moves` stays 0.
    expect(big.moves).toBeGreaterThanOrEqual(big.frames);
    expect([big.fps, big.worstMs, big.p99Ms].every((v) => Number.isFinite(v) && v > 0)).toBe(true);
    // the §13 bar: only on the owner's GPU run (a headless floor over the bar is a warning in the handoff, never a pass or a fail)
    if (OWNER_GPU_RUN) expect(misses).toEqual([]);
    const small = await run(page, 13, 1);
    expect(small.nodes).toBe(13);
    expect(small.moves).toBeGreaterThanOrEqual(small.frames);
  });

  test('29.254 phone width under 4x CPU throttling: a 100-node flow pans the layer on every frame (the phone bar is read on the real phone, Step 6.2)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    const result = await run(page, 100, 4);
    console.log(`[wtg3 T5] phone-emulated 100 nodes / ${result.edges} edges (LOCAL, headless floor): ${result.fps.toFixed(1)} fps, worst ${result.worstMs.toFixed(1)} ms`);
    expect(result.nodes).toBe(100);
    expect(result.frames).toBeGreaterThan(0);
    expect(result.moves).toBeGreaterThanOrEqual(result.frames);
  });
});
