// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CLOCK_FREE_ROOTS, findClockReads, scanCalendarSurface } from '../helpers/clock-scan.js';

describe('29.311 timeline-graph is a clock-free root', () => {
  it('29.311 the scan walks timeline-graph and finds no clock read under it; control: the scan flags a probe line that reads the clock', () => {
    expect(CLOCK_FREE_ROOTS).toContain('timeline-graph');
    const { hits, scanned } = scanCalendarSurface();
    expect(scanned).toContain('timeline-graph/use-timeline-scope.ts');
    expect(scanned).toContain('timeline-graph/live-patch.ts');
    expect(hits.filter((h) => h.file.startsWith('timeline-graph/'))).toEqual([]);
    expect(findClockReads('const today = Date.now();')).toEqual(['clock read']); // the scan can fail
  });
});
