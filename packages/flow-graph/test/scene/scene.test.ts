// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { layoutFlow } from '../../src/layout/layout.js';
import { edgeLabelText, layoutInputOf, buildScene } from '../../src/scene/build-scene.js';
import { roundedPath } from '../../src/scene/geometry.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';
import { crossings } from '../layout/helpers.js';
import type { Rect } from '../../src/types.js';
import { mockupScene } from './fixture.js';

const ctx = { measure: (text: string) => text.length * 6, labelSize };
const build = async (input = mockupScene()) => buildScene(input, await layoutFlow(inProcessEngine(), layoutInputOf(input, ctx), ctx), ctx);

describe('the scene from layout (spec WG-1, WG-2)', () => {
  it('29.246 the layout input carries measured sizes and only the leads_to edges, with a loop count in its label; control: a blocks link is not laid out', () => {
    const input = mockupScene('landscape');
    const loop = input.edges.find((e) => e.id === '151>141')!;
    const counted = { ...input, edges: input.edges.map((e) => (e.id === '151>141' ? { ...e, taken: 2 } : e)) };
    const layoutInput = layoutInputOf(counted, ctx);
    expect(layoutInput.edges.map((e) => e.id)).not.toContain('150~144');
    expect(layoutInput.edges).toHaveLength(17);
    expect(layoutInput.edges.find((e) => e.id === '151>141')!.label).toBe('No ↺ 2');
    expect(layoutInput.edges.find((e) => e.id === '151>dA')!.label).toBe('Need more info');
    // 'Client approves scope?' wraps to two lines, the widest 'Client approves' (90 px); the rhombus fit is (18 + 2 × 16) / (1 - 90/176) = 102.3 → 103,
    // so the 108 here is the Decision's floor (planner ruling 2026-10-04: T2-Q1, T2's rhombus-fit formula)
    expect(layoutInput.nodes.find((n) => n.id === '144')).toMatchObject({ shape: 'decision', width: 176, height: 108 });
    expect(layoutInput.nodes.find((n) => n.id === '141')).toMatchObject({ shape: 'ticket', width: 140, height: 64 });
    expect(layoutInput.orientation).toBe('landscape');
    expect(layoutInputOf(mockupScene('portrait'), ctx).orientation).toBe('portrait');
    // measured, never a constant: a phone block is 156 wide, and a three-line title makes it 14 + 18 + 3 × 16 = 80 high
    const long = mockupScene('landscape', { '141': { title: 'Prepare the quarterly planning deck for the leadership review next week' } });
    expect(layoutInputOf({ ...long, phone: true }, ctx).nodes.find((n) => n.id === '141')).toMatchObject({ width: 156, height: 80 });
    // control: the same input without the blocks link gives the identical layout input
    expect(layoutInputOf({ ...counted, edges: counted.edges.filter((e) => e.kind !== 'blocks') }, ctx)).toEqual(layoutInput);
    // control: the count shows from 1 pass, is absent at 0 and never on a forward edge
    expect(edgeLabelText({ ...loop, taken: 1 })).toBe('No ↺ 1');
    expect(edgeLabelText({ ...loop, taken: 0 })).toBe('No');
    expect(edgeLabelText({ ...loop, loop: false, taken: 3 })).toBe('No');
    expect(edgeLabelText({ ...loop, label: null, taken: 3 })).toBeNull();
  });

  it('29.247 every node is drawn at its placed position, the Start and End pills sit on the nodes FL-3 names, blocks is drawn dashed and labelled, nothing overlaps or crosses', async () => {
    const input = mockupScene();
    const layout = await layoutFlow(inProcessEngine(), layoutInputOf(input, ctx), ctx);
    const scene = buildScene(input, layout, ctx);
    expect(scene.nodes).toHaveLength(13);
    const rectOf = (id: string): Rect => scene.nodes.find((n) => n.node.id === id)!.rect;
    // every node at its placed position; its shape is the measured block (every mockup ticket 140 x 64, every Decision 176 x 108)
    for (const n of scene.nodes) {
      const placed = layout.nodes.find((p) => p.id === n.node.id)!;
      expect(n.box, n.node.id).toEqual(placed);
      expect(n.rect, n.node.id).toEqual({ x: placed.x, y: placed.y, width: n.node.shape === 'decision' ? 176 : 140, height: n.node.shape === 'decision' ? 108 : 64 });
    }
    // the drawn title is the text the layout measured: 'Collect the references' is 132 px, over the 120 px line
    expect(scene.nodes.find((n) => n.node.id === '143')!.lines).toEqual(['Collect the', 'references']);
    expect(scene.pills.filter((p) => p.kind === 'start').map((p) => p.nodeId)).toEqual(['140']);
    expect(scene.pills.filter((p) => p.kind === 'end').map((p) => p.nodeId)).toEqual(['dEnd']);
    // a 40 x 22 pill on the shape's top corner, 6 px outside it and half its height above (end: 140 - 40 + 6 = 106)
    const r140 = rectOf('140');
    const rEnd = rectOf('dEnd');
    expect(scene.pills.find((p) => p.kind === 'start')!.rect).toEqual({ x: r140.x - 6, y: r140.y - 11, width: 40, height: 22 });
    expect(scene.pills.find((p) => p.kind === 'end')!.rect).toEqual({ x: rEnd.x + 106, y: rEnd.y - 11, width: 40, height: 22 });
    const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    for (const pill of scene.pills) for (const n of scene.nodes) if (n.node.id !== pill.nodeId) expect(overlaps(pill.rect, n.box), `${pill.kind} pill over ${n.node.id}`).toBe(false);
    const blocks = scene.edges.find((e) => e.edge.kind === 'blocks')!;
    expect(blocks.edge.id).toBe('150~144');
    expect(blocks.label?.text).toBe('blocks');
    expect(blocks.label!.rect).toMatchObject({ width: 58, height: 20 }); // labelSize('blocks'): 6 × 7 + 16
    expect(blocks.points.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i + 1 < blocks.points.length; i += 1) expect(blocks.points[i]!.x === blocks.points[i + 1]!.x || blocks.points[i]!.y === blocks.points[i + 1]!.y).toBe(true);
    // it leaves a side's midpoint of 150 (140 x 64) and ends on a side's midpoint of 144 (176 x 108)
    const r150 = rectOf('150');
    const r144 = rectOf('144');
    expect([{ x: r150.x + 70, y: r150.y }, { x: r150.x + 70, y: r150.y + 64 }, { x: r150.x + 140, y: r150.y + 32 }, { x: r150.x, y: r150.y + 32 }]).toContainEqual(blocks.points[0]);
    expect([{ x: r144.x + 88, y: r144.y }, { x: r144.x + 88, y: r144.y + 108 }, { x: r144.x + 176, y: r144.y + 54 }, { x: r144.x, y: r144.y + 54 }]).toContainEqual(blocks.points[blocks.points.length - 1]);
    const flowEdges = scene.edges.filter((e) => e.edge.kind === 'leads_to');
    expect(flowEdges).toHaveLength(17);
    expect(crossings({ width: 0, height: 0, orientation: 'landscape', nodes: scene.nodes.map((n) => ({ id: n.node.id, ...n.box })), edges: flowEdges.map((e) => ({ id: e.edge.id, points: e.points, label: null })) })).toEqual([]);
    // every drawn path starts on its first point and ends on its last
    for (const e of scene.edges) {
      const first = e.points[0]!;
      const last = e.points[e.points.length - 1]!;
      expect(e.path.startsWith(`M${first.x} ${first.y} `), `${e.edge.id} starts`).toBe(true);
      expect(e.path.endsWith(` L${last.x} ${last.y}`), `${e.edge.id} ends`).toBe(true);
    }
    expect(flowEdges.find((e) => e.edge.id === '144>147')!.label?.text).toBe('Yes');
    expect(flowEdges.find((e) => e.edge.id === '140>141')!.label).toBeNull();
    // the drawn pill carries the loop's count, not the bare label
    const looped = await build({ ...input, edges: input.edges.map((e) => (e.id === '151>141' ? { ...e, taken: 2 } : e)) });
    expect(looped.edges.find((e) => e.edge.id === '151>141')!.label?.text).toBe('No ↺ 2');
    // the scene holds every box and pill plus the 32 px padding, and is never smaller than the layout
    for (const r of [...scene.nodes.map((n) => n.box), ...scene.pills.map((p) => p.rect)]) {
      expect(r.x + r.width + 32).toBeLessThanOrEqual(scene.width);
      expect(r.y + r.height + 32).toBeLessThanOrEqual(scene.height);
    }
    expect(scene.width).toBeGreaterThanOrEqual(layout.width);
    expect(scene.height).toBeGreaterThanOrEqual(layout.height);
  });

  it('29.248 a Not-taken ticket mutes its edges; control: its neighbours\' other edges are not muted', async () => {
    const scene = await build(mockupScene('landscape', { '145': { notTaken: { chip: 'Not taken', tooltip: 'Not taken, pass 1, via GN-144 Client approves scope? · Yes' } } }));
    const muted = scene.edges.filter((e) => e.muted).map((e) => e.edge.id).sort();
    expect(muted).toEqual(['144>145', '145>146']);
    expect(scene.edges.find((e) => e.edge.id === '144>147')!.muted).toBe(false);
    // a blocks link that touches a Not-taken ticket is muted too ('>' sorts before '~')
    const viaBlocks = await build(mockupScene('landscape', { '150': { notTaken: { chip: 'Not taken', tooltip: 'Not taken, pass 1' } } }));
    expect(viaBlocks.edges.filter((e) => e.muted).map((e) => e.edge.id).sort()).toEqual(['150>151', '150~144', 'dA>150']);
  });

  it('29.249 the rounded path keeps its end points and rounds only the corners; control: a straight line has no curve', () => {
    expect(roundedPath([{ x: 0, y: 0 }, { x: 100, y: 0 }])).toBe('M0 0 L100 0');
    const d = roundedPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }], 6);
    expect(d).toBe('M0 0 L94 0 Q100 0 100 6 L100 50');
    // the default radius is 6
    expect(roundedPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }])).toBe('M0 0 L94 0 Q100 0 100 6 L100 50');
    // clamped to half of the short segment, whether it comes before the corner or after it
    expect(roundedPath([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 50 }], 6)).toBe('M0 0 L2 0 Q4 0 4 2 L4 50');
    expect(roundedPath([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 4 }], 6)).toBe('M0 0 L48 0 Q50 0 50 2 L50 4');
    // a zero-length segment is drawn straight, with no curve and no NaN
    expect(roundedPath([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }], 6)).toBe('M0 0 L0 0 L10 0');
  });
});
