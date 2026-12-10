// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mockupFlow, syntheticFlow } from '../../src/testing/fixtures.js';
import { FOLD_ASPECT, foldBands } from '../../src/layout/fold.js';
import { layoutFlow } from '../../src/layout/layout.js';
import type { FlowLayout, LayoutInput } from '../../src/types.js';
import { crossings } from './helpers.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';

const options = { labelSize };
const bandsOf = (layout: FlowLayout): number => new Set(layout.nodes.map((n) => Math.round(n.y / 1))).size;

describe('folding a strip into bands', () => {
  it('29.235 the mockup folds into bands near the target aspect; no route is diagonal, none runs through a node; control: a strip of eight is left alone', async () => {
    const flow = mockupFlow();
    const folded = await layoutFlow(inProcessEngine(), flow, options);
    expect(crossings(folded)).toEqual([]);
    expect(folded.width / folded.height).toBeGreaterThan(FOLD_ASPECT / 1.5);
    expect(folded.width / folded.height).toBeLessThan(FOLD_ASPECT * 1.5);
    expect(folded.edges.every((e) => e.points.length >= 2)).toBe(true);
    const small: LayoutInput = { ...syntheticFlow(8, 9, 3), orientation: 'landscape' };
    const strip = await layoutFlow(inProcessEngine(), small, options);
    expect(foldBands(strip, small.nodes.map((n) => n.id))).toBe(strip);
    // The boundary without ELK: one row of 140 x 64 boxes 72 px apart. Eight in a row would fold at k = 3 (aspect 1.35 against
    // 13.2 unfolded), so returning it untouched is FOLD_MIN_NODES at work; nine fold into three bands at three heights.
    const row = (n: number): FlowLayout => ({ width: 0, height: 0, orientation: 'landscape', edges: [], nodes: Array.from({ length: n }, (_, i) => ({ id: `r${i}`, x: 32 + i * 212, y: 32, width: 140, height: 64 })) });
    const eight = row(8);
    expect(foldBands(eight, eight.nodes.map((n) => n.id))).toBe(eight);
    const nine = row(9);
    expect(bandsOf(foldBands(nine, nine.nodes.map((n) => n.id)))).toBe(3);
    expect(bandsOf(nine)).toBe(1);
  });

  it('29.235 thirty random flows of 9 to 150 nodes: no overlap, no diagonal, no route through a node', async () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 30; seed += 1) {
      const n = [9, 14, 20, 40, 80, 150][seed % 6]!;
      const base = syntheticFlow(n, Math.round(n * 1.3), seed);
      // every fifth ticket carries a stack of note blocks, so the fold meets boxes taller than their shapes
      const flow = { ...base, nodes: base.nodes.map((node, i) => (i % 5 === 0 ? { ...node, notes: { width: 140, height: 88 } } : node)) };
      const layout = await layoutFlow(inProcessEngine(), flow, options);
      for (const c of crossings(layout)) bad.push(`seed ${seed} n ${n}: ${c}`);
      for (let i = 0; i < layout.nodes.length; i += 1)
        for (let j = i + 1; j < layout.nodes.length; j += 1) {
          const a = layout.nodes[i]!;
          const b = layout.nodes[j]!;
          if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) bad.push(`seed ${seed}: ${a.id} overlaps ${b.id}`);
        }
    }
    expect(bad).toEqual([]);
    // thirty ELK runs of up to 150 nodes: slow on a loaded machine, so the case carries its own budget (the package default is 20 s)
  }, 120_000);
});
