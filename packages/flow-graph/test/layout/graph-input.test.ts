// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mockupFlow, syntheticFlow } from '../../src/testing/fixtures.js';
import { toElkGraph } from '../../src/layout/graph-input.js';
import { labelSize } from '../engine/inprocess.js';

const sidesOf = (graph: ReturnType<typeof toElkGraph>, nodeId: string): string[] =>
  (graph.children.find((c) => c.id === nodeId)?.ports ?? []).map((p) => `${p.id.split('#')[1]}:${p.layoutOptions['elk.port.side']}`);

describe('29.232 the ELK graph is built from the caller\'s order, with a Decision\'s branches on distinct sides', () => {
  it('29.232 landscape: in on WEST, forward branches then loops on EAST, NORTH, SOUTH; a plain ticket has no ports', () => {
    const graph = toElkGraph(mockupFlow('landscape'), { labelSize });
    // 151 has one forward edge (Yes -> dEnd) and two loops (No -> 141, Need more info -> dA): forward first, then loops.
    expect(sidesOf(graph, '151')).toEqual(['in:WEST', 'out0:EAST', 'out1:NORTH', 'out2:SOUTH']);
    const out = (id: string) => graph.edges.find((e) => e.id === id)!.sources[0];
    expect(out('151>dEnd')).toBe('151#out0');
    expect(out('151>141')).toBe('151#out1');
    expect(out('151>dA')).toBe('151#out2');
    expect(graph.edges.find((e) => e.id === '150>151')!.targets[0]).toBe('151#in');
    // forward-then-loops is the SORT, not the input order: the mockup already lists 151's forward edge first, so the same flow with
    // 151's two loops moved to the front of `edges` must still give the forward edge out0 and the loops out1, out2 in their order
    const flow = mockupFlow('landscape');
    const loopsFirst = toElkGraph({ ...flow, edges: [...flow.edges.filter((e) => e.source === '151' && e.loop), ...flow.edges.filter((e) => !(e.source === '151' && e.loop))] }, { labelSize });
    const outOf = (id: string) => loopsFirst.edges.find((e) => e.id === id)!.sources[0];
    expect([outOf('151>dEnd'), outOf('151>141'), outOf('151>dA')]).toEqual(['151#out0', '151#out1', '151#out2']);
    // control: a ticket carries no ports and edges name it directly
    expect(graph.children.find((c) => c.id === '141')!.ports).toBeUndefined();
    expect(graph.edges.find((e) => e.id === '140>141')!.sources[0]).toBe('140');
  });

  it('29.232 portrait turns the sides a quarter: in on NORTH, outs SOUTH, WEST, EAST; direction DOWN', () => {
    const graph = toElkGraph(mockupFlow('portrait'), { labelSize });
    expect(sidesOf(graph, '151')).toEqual(['in:NORTH', 'out0:SOUTH', 'out1:WEST', 'out2:EAST']);
    expect(graph.layoutOptions['elk.direction']).toBe('DOWN');
    // control: landscape is RIGHT
    expect(toElkGraph(mockupFlow('landscape'), { labelSize }).layoutOptions['elk.direction']).toBe('RIGHT');
  });

  it('29.232 children keep the flow order (ELK\'s model order), the seed is fixed, labels carry the measured size', () => {
    const flow = mockupFlow();
    const graph = toElkGraph(flow, { labelSize });
    expect(graph.children.map((c) => c.id)).toEqual(flow.nodes.map((n) => n.id));
    expect(graph.layoutOptions['elk.randomSeed']).toBe('7');
    expect(graph.edges.find((e) => e.id === '144>147')!.labels).toEqual([{ text: 'Yes', width: 37, height: 20 }]);
    expect(graph.edges.find((e) => e.id === '140>141')!.labels).toBeUndefined();
  });

  it('29.232 ELK is never asked to wrap (it dropped or diagonalised routes; the fold is ours); control: the options it IS given are present', () => {
    for (const flow of [syntheticFlow(8, 9, 1), syntheticFlow(40, 55, 1), mockupFlow('portrait')]) {
      const options = toElkGraph(flow, { labelSize }).layoutOptions;
      expect(Object.keys(options).filter((k) => k.includes('wrapping') || k.includes('aspectRatio'))).toEqual([]);
      expect(options['elk.layered.cycleBreaking.strategy']).toBe('MODEL_ORDER');
      // the option that makes the children's order ELK's model order (the 29.232 "children keep the flow order" leg is moot without it)
      expect(options['elk.layered.considerModelOrder.strategy']).toBe('NODES_AND_EDGES');
    }
  });
});
