// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { LayoutEngine } from '../../src/layout/elk.js';
import { layoutKey, nextScene } from '../../src/scene/pipeline.js';
import type { SceneEdge, SceneInput, SceneNode } from '../../src/scene/types.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';
import { mockupScene } from './fixture.js';

const ctx = { measure: (text: string) => text.length * 6, labelSize };

/** The in-process engine with a call counter, so a test can say "ELK did not run". */
function counting(): { engine: LayoutEngine; calls: () => number } {
  const inner = inProcessEngine();
  let n = 0;
  return { engine: { layout: (g) => (n += 1, inner.layout(g)), terminate: () => inner.terminate() }, calls: () => n };
}

const leafAfter = (input: SceneInput, after: string, id: string): SceneInput => {
  const base = input.nodes.find((n) => n.id === after)!;
  const leaf: SceneNode = { ...base, id, key: null, draft: true, title: 'New step', statusWord: 'Backlog', category: 'open', assigneeInitials: null, start: false, end: true, notes: [] };
  const edge: SceneEdge = { id: `${after}>${id}`, kind: 'leads_to', source: after, target: id, label: null, loop: false, taken: 0, chosen: null, tooltip: null };
  return { ...input, nodes: [...input.nodes.map((n) => (n.id === after ? { ...n, end: false } : n)), leaf], edges: [...input.edges, edge] };
};

describe('the scene pipeline: reuse, place or lay out (spec §9.3, WG-5)', () => {
  it('29.261 the first draw lays out; the same shape again reuses the layout and ELK does not run; a status change moves nothing', async () => {
    const { engine, calls } = counting();
    const input = mockupScene('landscape');
    const first = await nextScene(engine, ctx, input, null);
    expect(first.mode).toBe('first');
    expect(first.diff).toBeNull();
    expect(first.scene.nodes).toHaveLength(13);
    expect(calls()).toBe(1);

    const changed = mockupScene('landscape', { '147': { statusWord: 'Done', category: 'terminal' } });
    const again = await nextScene(engine, ctx, changed, first);
    expect(again.mode).toBe('same');
    expect(calls()).toBe(1);
    expect(again.layout).toBe(first.layout);
    expect(again.diff?.moved).toEqual([]);
    expect(again.scene.nodes.find((n) => n.node.id === '147')?.node.statusWord).toBe('Done');
    // control: a loop that one more pass took has a longer label ("No ↺ 2"), the key differs and the layout is not reused
    const counted: SceneInput = { ...input, edges: input.edges.map((e) => (e.id === '151>141' ? { ...e, taken: 2 } : e)) };
    const relaid = await nextScene(engine, ctx, counted, first);
    expect(relaid.mode).toBe('relayout');
    expect(layoutKey(relaid.layoutInput)).not.toBe(layoutKey(first.layoutInput));
  });

  it('29.261 a lone new leaf is placed beside its source, ELK does not run, and no existing node moves; control: a leaf with two incomers is a full layout', async () => {
    const { engine, calls } = counting();
    const input = mockupScene('landscape');
    const first = await nextScene(engine, ctx, input, null);
    const withLeaf = leafAfter(input, '147', 'new1');
    const placed = await nextScene(engine, ctx, withLeaf, first);
    expect(placed.mode).toBe('placed');
    expect(calls()).toBe(1);
    expect(placed.diff?.added).toEqual(['new1']);
    expect(placed.diff?.moved).toEqual([]);
    expect(placed.diff?.stable).toBe(1);
    expect(placed.scene.nodes.some((n) => n.node.id === 'new1')).toBe(true);
    expect(placed.scene.edges.some((e) => e.edge.id === '147>new1')).toBe(true);

    const twoIn: SceneInput = { ...withLeaf, edges: [...withLeaf.edges, { ...withLeaf.edges.find((e) => e.id === '147>new1')!, id: '142>new1', source: '142' }] };
    const relaid = await nextScene(engine, ctx, twoIn, first);
    expect(relaid.mode).toBe('relayout');
    expect(calls()).toBe(2);
  });

  it('29.261 removing a node, or turning the flow sideways, is a full layout with a diff of what moved; control: both land on a layout with every remaining node', async () => {
    const { engine, calls } = counting();
    const input = leafAfter(mockupScene('landscape'), '147', 'new1');
    const first = await nextScene(engine, ctx, input, null);
    const smaller: SceneInput = { ...input, nodes: input.nodes.filter((n) => n.id !== 'new1'), edges: input.edges.filter((e) => e.target !== 'new1') };
    const removed = await nextScene(engine, ctx, smaller, first);
    expect(removed.mode).toBe('relayout');
    expect(removed.diff?.removed).toEqual(['new1']);
    expect(removed.scene.nodes).toHaveLength(13);

    const sideways = await nextScene(engine, ctx, mockupScene('portrait'), removed);
    expect(sideways.mode).toBe('relayout');
    expect(sideways.scene.orientation).toBe('portrait');
    expect(calls()).toBe(3);
  });
});
