// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { layoutFlow } from '../../src/layout/layout.js';
import { buildScene, layoutInputOf } from '../../src/scene/build-scene.js';
import { nextScene } from '../../src/scene/pipeline.js';
import { NOTES_SHOWN, planNoteBlocks } from '../../src/scene/notes.js';
import type { Rect } from '../../src/types.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';
import { mockupScene } from './fixture.js';

const ctx = { measure: (text: string) => text.length * 6, labelSize };
const hit = (a: Rect, b: Rect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const note = (id: string, title = `Note ${id}`) => ({ id, title });

async function sceneWith(notes: Record<string, ReturnType<typeof note>[]>, orientation: 'landscape' | 'portrait' = 'landscape', phone = false) {
  const input = { ...mockupScene(orientation, Object.fromEntries(Object.entries(notes).map(([id, list]) => [id, { notes: list }]))), phone };
  const layoutInput = layoutInputOf(input, ctx);
  return { input, layoutInput, scene: buildScene(input, await layoutFlow(inProcessEngine(), layoutInput, ctx), ctx) };
}

describe('note blocks (spec WG-7)', () => {
  it('29.270 each note is its own 140 x 40 block under its ticket, joined by a dotted tree with no arrowhead; at most three, then "+N notes"; control: a ticket without notes has none', async () => {
    const { scene } = await sceneWith({ '141': [note('n1'), note('n2')], '147': [note('a'), note('b'), note('c'), note('d'), note('e')] });
    const of = (ticketId: string) => scene.notes.filter((n) => n.ticketId === ticketId);
    expect(of('141').map((n) => n.id)).toEqual(['n1', 'n2']);
    expect(of('141').every((n) => n.rect.width === 140 && n.rect.height === 40 && n.more === null)).toBe(true);
    expect(of('147').map((n) => n.id)).toEqual(['a', 'b', 'c', 'more']);
    expect(of('147').at(-1)).toMatchObject({ more: 2, lines: ['+2 notes'] });
    expect(of('140')).toEqual([]);
    // below the shape, 8 px apart, indented under it
    const shape = scene.nodes.find((n) => n.node.id === '141')!.rect;
    expect(of('141')[0]!.rect.y).toBe(shape.y + shape.height + 8);
    expect(of('141')[1]!.rect.y).toBe(of('141')[0]!.rect.y + 40 + 8);
    expect(of('141')[0]!.rect.x).toBe(shape.x + 24);
    // dotted tree: a connector per ticket plus one stub per block; every one an orthogonal polyline
    const connectors = scene.connectors.filter((c) => c.ticketId === '141' || c.ticketId.startsWith('141:'));
    expect(connectors).toHaveLength(1 + 2);
    for (const c of scene.connectors) for (let i = 0; i + 1 < c.points.length; i += 1) expect(c.points[i]!.x === c.points[i + 1]!.x || c.points[i]!.y === c.points[i + 1]!.y).toBe(true);
    // the stem starts on the shape's bottom edge
    expect(connectors[0]!.points[0]).toEqual({ x: shape.x + 12, y: shape.y + shape.height });
    // ...and runs down the trunk to the last block's middle (64 + 8 + 40 + 8 + 20 = 140 below the shape's top)
    expect(connectors[0]!.points.at(-1)).toEqual({ x: shape.x + 12, y: shape.y + 140 });
    // the first stub: trunk to the block's left edge at its middle (64 + 8 + 20 = 92)
    expect(connectors[1]).toEqual({ ticketId: '141:n1', points: [{ x: shape.x + 12, y: shape.y + 92 }, { x: shape.x + 24, y: shape.y + 92 }] });
    // control: a ticket without notes has no dotted line either
    expect(scene.connectors.filter((c) => c.ticketId === '140' || c.ticketId.startsWith('140:'))).toEqual([]);
  });

  it('29.271 a note is not a node of the flow: the layout input, the flow edges and the node list are identical with and without notes, and no note overlaps a node, a pill or another note; control: the node boxes grew by the stack', async () => {
    const withNotes = await sceneWith({ '141': [note('n1'), note('n2'), note('n3')], '144': [note('d1')], '151': [note('x'), note('y')] });
    const without = await sceneWith({});
    expect(withNotes.layoutInput.edges).toEqual(without.layoutInput.edges);
    expect(withNotes.scene.nodes.map((n) => n.node.id)).toEqual(without.scene.nodes.map((n) => n.node.id));
    // the overlap loop below runs over these six blocks (input order: 141, then 144, then 151)
    expect(withNotes.scene.notes.map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'd1', 'x', 'y']);
    for (const n of withNotes.scene.notes) {
      for (const other of withNotes.scene.nodes) expect(hit(n.rect, other.rect), `${n.id} vs ${other.node.id}`).toBe(false);
      for (const p of withNotes.scene.pills) expect(hit(n.rect, p.rect), `${n.id} vs pill`).toBe(false);
      for (const m of withNotes.scene.notes) if (m !== n) expect(hit(n.rect, m.rect), `${n.id} vs ${m.id}`).toBe(false);
    }
    expect(withNotes.layoutInput.nodes.find((n) => n.id === '141')!.notes).toEqual({ width: 164, height: 3 * 40 + 2 * 8 });
    expect(without.layoutInput.nodes.find((n) => n.id === '141')!.notes).toBeUndefined();
  });

  it('29.272 portrait puts the stack to the right of the shape; a phone note title wraps to two lines and its block grows; control: a desktop title stays one line', async () => {
    const long = 'Client call notes from the second kick-off meeting in March';
    const portrait = await sceneWith({ '141': [note('n1'), note('n2')] }, 'portrait');
    const shape = portrait.scene.nodes.find((n) => n.node.id === '141')!.rect;
    expect(portrait.scene.notes.map((n) => n.id)).toEqual(['n1', 'n2']);
    for (const n of portrait.scene.notes) expect(n.rect.x).toBe(shape.x + shape.width + 8 + 24);
    expect(portrait.scene.notes[0]!.rect.y).toBe(shape.y);
    // portrait's stem leaves the shape's right edge 12 px down, turns onto the trunk (140 + 8 + 12 = 160) and runs to n2's middle (40 + 8 + 20 = 68)
    expect(portrait.scene.connectors[0]).toEqual({ ticketId: '141', points: [{ x: shape.x + 140, y: shape.y + 12 }, { x: shape.x + 160, y: shape.y + 12 }, { x: shape.x + 160, y: shape.y + 68 }] });
    const phone = planNoteBlocks([note('p', long)], true, ctx.measure);
    const desktop = planNoteBlocks([note('p', long)], false, ctx.measure);
    // by hand: the line is 140 - 24 - 14 = 102 px, 17 characters at 6 px; the phone keeps two lines, the second ellipsised
    expect(phone[0]!.lines).toEqual(['Client call notes', 'from the second…']);
    expect(phone[0]!.height).toBe(56); // 40 + one more 16 px line
    expect(desktop[0]!.lines).toEqual(['Client call note…']);
    expect(desktop[0]!.height).toBe(40);
    expect(NOTES_SHOWN).toBe(3);
  });

  it('29.271 turning notes on or off after the first draw is a full layout, because the boxes the layout reserves changed; the same notes again is not', async () => {
    const inner = inProcessEngine();
    let runs = 0;
    const engine = { layout: (g: Parameters<typeof inner.layout>[0]) => (runs += 1, inner.layout(g)), terminate: () => inner.terminate() };
    const bare = mockupScene('landscape');
    const noted = mockupScene('landscape', { '141': { notes: [note('n1'), note('n2')] } });
    const first = await nextScene(engine, ctx, bare, null);
    const on = await nextScene(engine, ctx, noted, first);
    expect(on.mode).toBe('relayout');
    expect(on.scene.notes).toHaveLength(2);
    expect(runs).toBe(2);
    const same = await nextScene(engine, ctx, noted, on);
    expect(same.mode).toBe('same');
    expect(runs).toBe(2);
    const off = await nextScene(engine, ctx, bare, on);
    expect(off.mode).toBe('relayout');
    expect(off.scene.notes).toHaveLength(0);
  });
});
