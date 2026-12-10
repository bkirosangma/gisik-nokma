// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mockupFlow, withLeaf } from '../../src/testing/fixtures.js';
import { diffLayouts } from '../../src/layout/diff.js';
import { layoutFlow } from '../../src/layout/layout.js';
import { placeLeaves } from '../../src/layout/incremental.js';
import type { FlowLayout, Rect } from '../../src/types.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';
import { crossings } from './helpers.js';

const options = { labelSize };
const hit = (a: Rect, b: Rect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function overlapping(layout: FlowLayout): string[] {
  const out: string[] = [];
  for (let i = 0; i < layout.nodes.length; i += 1)
    for (let j = i + 1; j < layout.nodes.length; j += 1)
      if (hit(layout.nodes[i]!, layout.nodes[j]!)) out.push(`${layout.nodes[i]!.id}/${layout.nodes[j]!.id}`);
  return out;
}

describe('the mockup flow through ELK (in process)', () => {
  it('29.236 thirteen nodes lay out with no overlap, every route is axis-aligned and every label sits on its route; control: a deliberately overlapping layout is reported', async () => {
    const layout = await layoutFlow(inProcessEngine(), mockupFlow(), options);
    expect(layout.nodes).toHaveLength(13);
    expect(overlapping(layout)).toEqual([]);
    for (const edge of layout.edges) {
      expect(edge.points.length, edge.id).toBeGreaterThanOrEqual(2);
      for (let i = 0; i + 1 < edge.points.length; i += 1) {
        const a = edge.points[i]!;
        const b = edge.points[i + 1]!;
        expect(a.x === b.x || a.y === b.y, `${edge.id} segment ${i}`).toBe(true);
      }
    }
    const labelled = layout.edges.filter((e) => e.label !== null);
    expect(labelled.map((e) => e.id).sort()).toEqual(['144>145', '144>147', '151>141', '151>dA', '151>dEnd', 'd1>146', 'd1>dA'].sort());
    for (const edge of labelled) {
      const l = edge.label!;
      const c = { x: l.x + l.width / 2, y: l.y + l.height / 2 };
      const onSegment = edge.points.some((p, i) => {
        const q = edge.points[i + 1];
        if (q === undefined) return false;
        // 1e-6: snapLabel stores `y - height / 2`, and `(v - h/2) + h/2` is not exactly `v` for about 3 in 1000 two-decimal
        // values (measured in Python); ELK's unsnapped label sits pixels off its line, so the tolerance spares no mutant
        const near = (u: number, v: number): boolean => Math.abs(u - v) < 1e-6;
        return p.y === q.y
          ? near(c.y, p.y) && c.x >= Math.min(p.x, q.x) - 1e-6 && c.x <= Math.max(p.x, q.x) + 1e-6
          : near(c.x, p.x) && c.y >= Math.min(p.y, q.y) - 1e-6 && c.y <= Math.max(p.y, q.y) + 1e-6;
      });
      expect(onSegment, `label of ${edge.id} on its route`).toBe(true);
    }
    // control: the detector does see an overlap
    expect(overlapping({ ...layout, nodes: [layout.nodes[0]!, { ...layout.nodes[0]!, id: 'twin' }] })).toEqual(['140/twin']);
  });

  it('29.236 the same input lays out byte-identically twice; control: a different flow differs', async () => {
    const a = await layoutFlow(inProcessEngine(), mockupFlow(), options);
    const b = await layoutFlow(inProcessEngine(), mockupFlow(), options);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const c = await layoutFlow(inProcessEngine(), withLeaf(mockupFlow(), '142'), options);
    expect(JSON.stringify(c)).not.toBe(JSON.stringify(a));
  });

  it('29.236 a Decision\'s three outgoing routes leave from three distinct sides of the diamond', async () => {
    const layout = await layoutFlow(inProcessEngine(), mockupFlow(), options);
    const box = layout.nodes.find((n) => n.id === '151')!;
    const side = (p: { x: number; y: number }): string => (p.x >= box.x + box.width ? 'E' : p.x <= box.x ? 'W' : p.y <= box.y ? 'N' : 'S');
    const sides = ['151>dEnd', '151>141', '151>dA'].map((id) => side(layout.edges.find((e) => e.id === id)!.points[0]!));
    expect(new Set(sides).size).toBe(3);
  });

  it('29.236 portrait lays out too, flowing top to bottom for the first edge; control: landscape flows left to right', async () => {
    const portrait = await layoutFlow(inProcessEngine(), mockupFlow('portrait'), options);
    expect(overlapping(portrait)).toEqual([]);
    const p140 = portrait.nodes.find((n) => n.id === '140')!;
    const p141 = portrait.nodes.find((n) => n.id === '141')!;
    expect(p141.y).toBeGreaterThan(p140.y);
    const landscape = await layoutFlow(inProcessEngine(), mockupFlow('landscape'), options);
    const l140 = landscape.nodes.find((n) => n.id === '140')!;
    const l141 = landscape.nodes.find((n) => n.id === '141')!;
    expect(l141.x).toBeGreaterThan(l140.x);
  });
});

describe('adding one leaf (spec §13: at least 90% of nodes within 1 px)', () => {
  it('29.237 raw ELK moves more than 10% of the nodes for some source; placing the leaf moves none, for EVERY source; control: the placement overlaps nothing', async () => {
    const base = mockupFlow();
    const before = await layoutFlow(inProcessEngine(), base, options);
    let worstRaw = 1;
    for (const node of base.nodes) {
      const grown = withLeaf(base, node.id);
      const raw = await layoutFlow(inProcessEngine(), grown, options);
      worstRaw = Math.min(worstRaw, diffLayouts(before, raw).stable);
      const placed = placeLeaves(before, grown, options);
      expect(placed, `leaf after ${node.id}`).not.toBeNull();
      expect(diffLayouts(before, placed!).stable, `leaf after ${node.id}`).toBe(1);
      expect(overlapping(placed!), `leaf after ${node.id}`).toEqual([]);
      // the leaf sits on no existing route and its own route passes through no box (review FIX 1)
      expect(crossings(placed!), `leaf after ${node.id}`).toEqual([]);
      expect(placed!.edges.find((e) => e.id === `${node.id}>leaf`)!.points.length).toBeGreaterThanOrEqual(2);
    }
    // This is why `placeLeaves` exists: measured, raw ELK re-lays out a large part of the flow for at least one leaf.
    expect(worstRaw).toBeLessThan(0.9);
  });

  it('29.237 a change that is not a lone leaf returns null and the caller re-lays out and glides; control: the same flow plus a leaf is accepted', async () => {
    const base = mockupFlow();
    const before = await layoutFlow(inProcessEngine(), base, options);
    const extraEdge = { ...base, edges: [...base.edges, { id: '140>142', source: '140', target: '142', label: null, loop: false }] };
    expect(placeLeaves(before, extraEdge, options)).toBeNull();
    expect(placeLeaves(before, { ...base, nodes: base.nodes.slice(1), edges: base.edges.filter((e) => e.source !== '140') }, options)).toBeNull();
    expect(placeLeaves(before, { ...withLeaf(base, '142'), orientation: 'portrait' }, options)).toBeNull();
    // a new ticket nothing leads to is not a leaf (the per-node `incoming.length !== 1` check)
    expect(placeLeaves(before, { ...base, nodes: [...base.nodes, { id: 'orphan', shape: 'ticket', width: 140, height: 64 }] }, options)).toBeNull();
    // a leaf plus a new link between two old nodes is not a lone leaf
    const leafAndLink = withLeaf(extraEdge, '142');
    expect(placeLeaves(before, leafAndLink, options)).toBeNull();
    // a leaf hung off a leaf: its source is new too
    expect(placeLeaves(before, withLeaf(withLeaf(base, '142'), 'leaf', 'leaf2'), options)).toBeNull();
    expect(placeLeaves(before, withLeaf(base, '142'), options)).not.toBeNull();
    const moved = diffLayouts(before, await layoutFlow(inProcessEngine(), extraEdge, options));
    expect(moved.moved.length).toBeGreaterThan(0);
  });
});

describe('reserved note space (spec WG-7)', () => {
  const noted = (flow: ReturnType<typeof mockupFlow>, stacks: Record<string, { width: number; height: number }>) => ({
    ...flow,
    nodes: flow.nodes.map((n) => (stacks[n.id] === undefined ? n : { ...n, notes: stacks[n.id]! })),
  });
  it('29.239 a ticket and a Decision with a note stack keep their edges on the SHAPE, nothing overlaps, no route runs through a box; control: without the stack the box is the shape', async () => {
    // By hand: a ticket is 140 x 64, a Decision 176 x 108, NOTE_GAP 8. Landscape stacks under the shape, portrait beside it.
    const boxes = {
      landscape: { '141': { width: 140, height: 208 }, '144': { width: 176, height: 204 }, '151': { width: 176, height: 156 }, d1: { width: 176, height: 252 } },
      portrait: { '141': { width: 288, height: 136 }, '144': { width: 324, height: 108 }, '151': { width: 324, height: 108 }, d1: { width: 324, height: 136 } },
    } as const;
    for (const orientation of ['landscape', 'portrait'] as const) {
      const flow = noted(mockupFlow(orientation), { '141': { width: 140, height: 136 }, '144': { width: 140, height: 88 }, '151': { width: 140, height: 40 }, d1: { width: 140, height: 136 } });
      const layout = await layoutFlow(inProcessEngine(), flow, options);
      expect(overlapping(layout), orientation).toEqual([]);
      expect(crossings(layout), orientation).toEqual([]);
      const landscape = orientation === 'landscape';
      for (const id of ['141', '144', '151', 'd1'] as const) {
        const box = layout.nodes.find((n) => n.id === id)!;
        const spec = flow.nodes.find((n) => n.id === id)!;
        expect(box, `${id} box`).toMatchObject(boxes[orientation][id]);
        const out = layout.edges.filter((e) => e.id.startsWith(`${id}>`));
        expect(out.length, `${id} has outgoing routes`).toBeGreaterThan(0);
        for (const edge of out) {
          const p = edge.points[0]!;
          // the route leaves the SHAPE, never the note column
          expect(landscape ? p.y <= box.y + spec.height : p.x <= box.x + spec.width, `${edge.id} leaves the shape`).toBe(true);
        }
      }
      const plain = await layoutFlow(inProcessEngine(), mockupFlow(orientation), options);
      expect(plain.nodes.find((n) => n.id === '141')).toMatchObject({ width: 140, height: 64 });
    }
  });
});
