import type { LayoutEdge, LayoutInput, LayoutNode } from '../types.js';

const ticket = (id: string): LayoutNode => ({ id, shape: 'ticket', width: 140, height: 64 });
const decision = (id: string): LayoutNode => ({ id, shape: 'decision', width: 176, height: 108 });
const edge = (source: string, target: string, label: string | null = null, loop = false): LayoutEdge => ({
  id: `${source}>${target}`,
  source,
  target,
  label,
  loop,
});

/**
 * The approved mockup's flow (`Main.dc.html`): thirteen nodes, seventeen edges, two Decisions that branch and three loops
 * ('No' back to 141, 'Need more info' back to the draft, and 146 back to 143). Nodes are in FLOW ORDER and each `loop: true`
 * edge points to an earlier index, which is exactly FL-3's definition of a back edge over that order.
 */
export function mockupFlow(orientation: LayoutInput['orientation'] = 'landscape'): LayoutInput {
  return {
    orientation,
    nodes: [
      ticket('140'), ticket('141'), ticket('142'), ticket('143'), decision('144'), ticket('145'), ticket('147'),
      decision('d1'), ticket('146'), ticket('dA'), ticket('150'), decision('151'), ticket('dEnd'),
    ],
    edges: [
      edge('140', '141'), edge('141', '142'), edge('141', '143'), edge('142', '144'), edge('143', '144'),
      edge('144', '147', 'Yes'), edge('144', '145', 'No'), edge('147', 'd1'), edge('d1', '146', 'No'), edge('145', '146'),
      edge('d1', 'dA', 'Yes'), edge('dA', '150'), edge('150', '151'), edge('151', 'dEnd', 'Yes'),
      edge('151', '141', 'No', true), edge('151', 'dA', 'Need more info', true), edge('146', '143', null, true),
    ],
  };
}

/** A deterministic pseudo-random connected flow of `n` tickets and `m` edges (m >= n - 1), all forward in index order. */
export function syntheticFlow(n: number, m: number, seed: number, orientation: LayoutInput['orientation'] = 'landscape'): LayoutInput {
  let s = seed >>> 0;
  const next = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const nodes = Array.from({ length: n }, (_, i) => ticket(`n${i}`));
  const seen = new Set<string>();
  const edges: LayoutEdge[] = [];
  for (let i = 1; i < n; i += 1) {
    const from = Math.max(0, i - 1 - Math.floor(next() * 4));
    seen.add(`${from}>${i}`);
    edges.push(edge(`n${from}`, `n${i}`));
  }
  let guard = 0;
  while (edges.length < m && guard < m * 50) {
    guard += 1;
    const a = Math.floor(next() * n);
    const b = Math.floor(next() * n);
    if (a >= b || seen.has(`${a}>${b}`)) continue;
    seen.add(`${a}>${b}`);
    edges.push(edge(`n${a}`, `n${b}`));
  }
  return { orientation, nodes, edges };
}

/** `flow` plus one new ticket that `from` leads to. The new node is LAST in flow order, as a leaf added to the flow's tail would be. */
export function withLeaf(flow: LayoutInput, from: string, leafId = 'leaf'): LayoutInput {
  return { ...flow, nodes: [...flow.nodes, ticket(leafId)], edges: [...flow.edges, edge(from, leafId)] };
}
