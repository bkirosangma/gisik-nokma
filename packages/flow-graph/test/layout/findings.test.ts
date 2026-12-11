// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mockupFlow, syntheticFlow, withLeaf } from '../../src/testing/fixtures.js';
import { fromElkGraph } from '../../src/layout/from-elk.js';
import { toElkGraph } from '../../src/layout/graph-input.js';
import { layoutFlow } from '../../src/layout/layout.js';
import type { FlowLayout, LayoutInput } from '../../src/types.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';

const options = { labelSize };

/** Share of the nodes that did not move by more than a pixel (spec §13's bar is 0.9 for adding one leaf). */
function stableShare(before: FlowLayout, after: FlowLayout): number {
  const next = new Map(after.nodes.map((n) => [n.id, n]));
  const kept = before.nodes.filter((n) => {
    const m = next.get(n.id);
    return m !== undefined && Math.abs(m.x - n.x) <= 1 && Math.abs(m.y - n.y) <= 1;
  });
  return kept.length / before.nodes.length;
}

/** Defects in a laid-out graph: a route ELK did not give, a route with a diagonal segment. */
function defects(graph: { edges: { id: string; sections?: { startPoint: { x: number; y: number }; endPoint: { x: number; y: number }; bendPoints?: { x: number; y: number }[] }[] }[] }): number {
  let n = 0;
  for (const edge of graph.edges) {
    const section = edge.sections?.[0];
    if (section === undefined) {
      n += 1;
      continue;
    }
    const pts = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
    for (let i = 0; i + 1 < pts.length; i += 1) if (Math.abs(pts[i]!.x - pts[i + 1]!.x) > 0.01 && Math.abs(pts[i]!.y - pts[i + 1]!.y) > 0.01) n += 1;
  }
  return n;
}

/**
 * A random flow with Decisions: every fifth node (from the third) is a Decision, drawn as the 176 x 108 diamond with ports, and its
 * outgoing edges carry a label. MEASURED on elkjs 0.12.0: the plain label-less tickets-only flow of `syntheticFlow` wraps cleanly (0
 * defects in 30 seeds at 40 / 55, 60 / 80 and 100 / 140), so the wrapping defects only show once ports and labels are in the graph,
 * which is what the real flows have (the plan's text said the tickets-only flow shows them; it does not).
 */
function withDecisions(flow: LayoutInput): LayoutInput {
  const nodes = flow.nodes.map((n, i) => (i % 5 === 2 ? { ...n, shape: 'decision' as const, width: 176, height: 108 } : n));
  const decisions = new Set(nodes.filter((n) => n.shape === 'decision').map((n) => n.id));
  return { ...flow, nodes, edges: flow.edges.map((e) => (decisions.has(e.source) ? { ...e, label: 'Yes' } : e)) };
}

/**
 * These pin what T1 MEASURED (spec §13 and §9.3 left the answer to a measurement). If an ELK upgrade changes one, the test fails
 * loudly and the design choice it justifies (a plain strip plus our own fold; our own leaf placement) is reopened, not patched.
 */
describe('29.233 what ELK does, measured, and so what the layout does', () => {
  it('29.233 raw ELK moves more than 10% of the nodes for at least one leaf of the mockup flow; control: the same flow without a leaf is byte-identical', async () => {
    // RAW ELK, not `layoutFlow`: T2 adds the fold to `layoutFlow`, and this finding is about ELK's own re-layout.
    const raw = async (flow: LayoutInput): Promise<FlowLayout> => fromElkGraph(await inProcessEngine().layout(toElkGraph(flow, options)), flow);
    const base = mockupFlow();
    const before = await raw(base);
    const again = await raw(base);
    expect(JSON.stringify(again)).toBe(JSON.stringify(before));
    let worst = 1;
    for (const node of base.nodes) worst = Math.min(worst, stableShare(before, await raw(withLeaf(base, node.id))));
    expect(worst).toBeLessThan(0.9);
  }, 120_000); // 15 s on CI's runner against the 20 s default budget (run 48827048717)

  it('29.233 ELK wrapping (MULTI_EDGE) drops or bends routes or throws on random flows; the plain strip never does', async () => {
    let wrapped = 0;
    let plain = 0;
    const engine = inProcessEngine();
    for (let seed = 1; seed <= 30; seed += 1) {
      const flow: LayoutInput = withDecisions(syntheticFlow(40, 55, seed));
      plain += defects(await engine.layout(toElkGraph(flow, options)));
      // a FRESH graph for the wrapped run: the in-process ELK may write sections into the objects it is given, and a shallow
      // spread of the plain run's graph would hand the wrapped run edges that already carry the plain run's clean routes
      const graph = toElkGraph(flow, options);
      try {
        const out = await engine.layout({ ...graph, layoutOptions: { ...graph.layoutOptions, 'elk.layered.wrapping.strategy': 'MULTI_EDGE', 'elk.layered.wrapping.additionalEdgeSpacing': '10' } });
        wrapped += defects(out);
      } catch {
        wrapped += 1;
      }
    }
    expect(plain).toBe(0);
    expect(wrapped).toBeGreaterThan(0);
  }, 120_000); // 60 layouts of 40 nodes: about 3 s on the M2 Pro and over 20 s on CI's 2 to 4 core runner (run 48827048717)

  // planner ruling 2026-10-04: T1-Q3 (a smoke check, not the §13 bar). The leg is split: the routes are checked on every run, the clock only where
  // the machine is the one the number was measured on (FLOW_PERF=1, below). CI run 48827048717: this same layout took 8222 ms on a 2 to 4 core
  // runner (162 ms on the M2 Pro), so a wall-clock bar in the gate measured the runner, not the layout.
  it('29.233 150 nodes and 200 edges lay out in process: every node and all 200 routes come back drawn', async () => {
    const engine = inProcessEngine();
    const flow = syntheticFlow(150, 200, 3);
    const layout = await layoutFlow(engine, flow, options);
    expect(layout.nodes).toHaveLength(150);
    // `nodes` is mapped from the INPUT, so its length cannot fail; the routes are ELK's answer: all 200, each drawn
    expect(layout.edges).toHaveLength(200);
    expect(layout.edges.filter((e) => e.points.length < 2).map((e) => e.id)).toEqual([]);
  }, 60_000);
});

describe('29.233 the in-process smoke clock (FLOW_PERF=1; a LOCAL run)', () => {
  if (process.env['FLOW_PERF'] === undefined) { it.skip('29.233 150 nodes and 200 edges lay out in process inside two seconds: not measured (set FLOW_PERF=1)', () => undefined); return; } // one visible skipped leg, never a whole suite: the VP_PERF shape of 29.054
  it('29.233 150 nodes and 200 edges lay out in process inside two seconds (a smoke check; the §13 bar, 250 ms at p95, is the Worker harness\'s)', async () => {
    const engine = inProcessEngine();
    const flow = syntheticFlow(150, 200, 3);
    const started = performance.now();
    await layoutFlow(engine, flow, options);
    const ms = performance.now() - started;
    console.info(`flow-graph: 150 nodes / 200 edges laid out in ${ms.toFixed(0)} ms in process (LOCAL)`);
    expect(ms).toBeLessThan(2000);
  }, 60_000);
});
