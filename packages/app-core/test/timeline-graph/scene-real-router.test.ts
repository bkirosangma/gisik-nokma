import { describe, expect, it } from 'vitest';
import { packLanes, router } from '../../src/timeline-graph/bridge.js';
import type { Bounds, DrawBar, DrawDiamond, DrawEdge } from '../../src/timeline-graph/draw-types.js';
import { buildScene, type SceneEdge, type SceneEntry, type SceneOptions } from '../../src/timeline-graph/scene.js';

const TODAY = '2026-10-03';
const O: SceneOptions = { today: TODAY, originDay: '2026-09-28', spanDays: 60, ppd: 24, orientation: 'landscape', plannedVsActual: false, lanes: [{ id: 'flow', heading: null }], selectedId: null, edges: 'all', lit: null };
const ent = (id: string, segs: [string, string][], over: Partial<SceneEntry> = {}): SceneEntry => ({
  id, key: `GN-${id}`, title: `T ${id}`, draft: false, kind: 'ticket', lane: 'flow',
  segments: segs.map(([start, end]) => ({ start, end, pass: 1, type: 'planned' as const })), pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId: 'F', ...over,
});
const e = (from: string, to: string, over: Partial<SceneEdge> = {}): SceneEdge => ({ from, to, kind: 'leads_to', label: null, loop: false, taken: null, ...over });
const bars = (s: ReturnType<typeof buildScene>, id: string): Bounds[] => s.draws.filter((d): d is DrawBar | DrawDiamond => (d.kind === 'bar' || d.kind === 'diamond') && d.ticketId === id).map((d) => d.b);

type Pt = { x: number; y: number };
/** `M x y` then `H x` / `V y` steps (the router's axis-aligned path). */
function parse(d: string): Pt[] {
  const m = /^M(-?[\d.]+) (-?[\d.]+)((?:[HV]-?[\d.]+)*)$/.exec(d);
  if (m === null) throw new Error(`not an axis-aligned path: ${d}`);
  const pts: Pt[] = [{ x: Number(m[1]), y: Number(m[2]) }];
  for (const step of (m[3] ?? '').match(/[HV]-?[\d.]+/g) ?? []) {
    const last = pts[pts.length - 1] as Pt;
    pts.push(step[0] === 'H' ? { x: Number(step.slice(1)), y: last.y } : { x: last.x, y: Number(step.slice(1)) });
  }
  return pts;
}
const crosses = (a: Pt, b: Pt, r: Bounds): boolean =>
  a.y === b.y
    ? a.y > r.y0 && a.y < r.y1 && Math.max(a.x, b.x) > r.x0 && Math.min(a.x, b.x) < r.x1
    : a.x > r.x0 && a.x < r.x1 && Math.max(a.y, b.y) > r.y0 && Math.min(a.y, b.y) < r.y1;

describe('29.317 packing is Part 1 pack over the union of every non-ghost segment', () => {
  it('29.317 overlapping tickets take different rows; a gap holds another ticket; a Decision takes its end day; control: non-overlapping share row 0', () => {
    // every bar is 72 px or wider (3 days at 24 px), so a key fits INSIDE it and takes no room after it: the footprints are the days themselves
    const P = ent('P', [['2026-10-01', '2026-10-03'], ['2026-10-11', '2026-10-13']]);
    const Q = ent('Q', [['2026-10-05', '2026-10-07']]);
    const R = ent('R', [['2026-10-01', '2026-10-06']]);
    const D = ent('D', [['2026-10-08', '2026-10-15']], { kind: 'decision' }); // planned over 8 days, but a diamond on the end day only
    const N = ent('N', [['2026-10-20', '2026-10-22']]);
    const X = ent('X', [['2026-10-11', '2026-10-13']]); // inside P's SECOND period: P's gap holds Q, but its second period is not free
    const s = buildScene([P, Q, R, D, N, X], [], O, packLanes, router);
    expect(s.rowOf.get('P')).not.toBe(s.rowOf.get('R')); // overlap on 10-01
    expect(s.rowOf.get('Q')).toBe(s.rowOf.get('P')); // the gap between P's two periods holds Q
    expect(s.rowOf.get('X')).not.toBe(s.rowOf.get('P')); // every segment of an item counts, not only its first
    expect(s.rowOf.get('N')).toBe(0); // control: nothing overlaps it
    // a Decision occupies its END day (10-15), not its whole planned span (10-08..10-15): the full span would collide with P's second period
    // (10-11..10-13) and Q (10-05..10-07) on row 0 and be pushed to row 1
    expect(s.rowOf.get('D')).toBe(0);
    const d = bars(s, 'D')[0] as Bounds;
    expect(d.x1 - d.x0).toBe(28); // a diamond, not an eight-day bar
    expect((d.x0 + d.x1) / 2).toBe((17 + 0.5) * 24); // 28 Sep + 17 days is 15 Oct: that day's centre
  });
  it('29.317 each lane is packed alone: a second lane starts at its own row 0', () => {
    const a = ent('A', [['2026-10-01', '2026-10-05']], { lane: 'one' });
    const b = ent('B', [['2026-10-01', '2026-10-05']], { lane: 'one' });
    const c = ent('C', [['2026-10-01', '2026-10-05']], { lane: 'two' });
    const s = buildScene([a, b, c], [], { ...O, lanes: [{ id: 'one', heading: null }, { id: 'two', heading: null }] }, packLanes, router);
    expect([s.rowOf.get('A'), s.rowOf.get('B'), s.rowOf.get('C')]).toEqual([0, 1, 0]);
  });
});

describe('29.320 the real router', () => {
  it('29.320 arrows leave the source end, enter the target start, stay axis-aligned and cross no third bar', () => {
    // Part 1's router keeps an arrow off a third bar when the day after the source's end is free; two bars that touch on one row (B then F)
    // leave it no gutter, so the fixture keeps a free day between every pair that an arrow joins on a row.
    const items = [
      ent('A', [['2026-10-01', '2026-10-03']]),
      ent('B', [['2026-10-05', '2026-10-07']]),
      ent('C', [['2026-10-05', '2026-10-06']]), // the same days as B: a third bar beside the A to B run
      ent('E', [['2026-10-11', '2026-10-13']]),
      ent('F', [['2026-10-09', '2026-10-10']]),
      ent('G', [['2026-10-16', '2026-10-18']]),
    ];
    const edges = [e('A', 'B'), e('A', 'C'), e('B', 'E'), e('C', 'F'), e('F', 'G', { kind: 'blocks' }), e('E', 'G')];
    const s = buildScene(items, edges, O, packLanes, router);
    expect(s.linkCount).toBe(6);
    const drawn = s.draws.filter((d): d is DrawEdge => d.kind === 'edge');
    for (const ed of drawn) {
      const pts = parse(ed.d); // throws unless every step is M / H / V
      const from = bars(s, ed.from)[0] as Bounds, to = bars(s, ed.to)[0] as Bounds;
      expect(pts[0]?.x).toBe(from.x1); // leaves the source's END
      const last = pts[pts.length - 1] as Pt;
      expect(last.x).toBe(to.x0); // enters the target's START
      const third = items.filter((i) => i.id !== ed.from && i.id !== ed.to).flatMap((i) => bars(s, i.id));
      for (let i = 1; i < pts.length; i += 1) for (const r of third) expect(crosses(pts[i - 1] as Pt, pts[i] as Pt, r), `${ed.id} crosses a third bar`).toBe(false);
    }
  });
  it('29.321 the real loop is one cubic that arrives above the target', () => {
    const items = [ent('A', [['2026-10-01', '2026-10-02']]), ent('D', [['2026-10-05', '2026-10-05']], { kind: 'decision' })];
    const s = buildScene(items, [e('D', 'A', { loop: true, label: 'Needs rework', taken: true, passes: 2 })], O, packLanes, router);
    const loop = s.draws.find((d): d is DrawEdge => d.kind === 'edge') as DrawEdge;
    expect(loop.d).toMatch(/^M [\d.]+ [\d.]+ C /);
    expect(loop.label?.text).toBe('Needs rework ↺ 2');
    const a = bars(s, 'A')[0] as Bounds;
    const end = /([\d.]+) ([\d.]+)$/.exec(loop.d) as RegExpExecArray;
    expect(Number(end[2])).toBe(a.y0); // lands on the target's top edge
  });
});

describe('29.327 the gap between two periods is free for another ticket (real pack)', () => {
  it('29.327 P has two periods 6 days apart; Q inside the gap shares row 0 with P; control: Q overlapping a period takes another row', () => {
    const actual = (id: string, segs: [string, string, number][]): SceneEntry => ({ ...ent(id, []), segments: segs.map(([start, end, pass]) => ({ start, end, pass, type: 'actual' as const })) });
    const P = actual('P', [['2026-10-01', '2026-10-03', 1], ['2026-10-10', '2026-10-12', 2]]);
    const Q = ent('Q', [['2026-10-05', '2026-10-07']]);
    const s = buildScene([P, Q], [], O, packLanes, router);
    expect([s.rowOf.get('P'), s.rowOf.get('Q')]).toEqual([0, 0]);
    const Q2 = ent('Q', [['2026-10-02', '2026-10-05']]);
    const t = buildScene([P, Q2], [], O, packLanes, router);
    expect(t.rowOf.get('P')).not.toBe(t.rowOf.get('Q'));
  });
});
