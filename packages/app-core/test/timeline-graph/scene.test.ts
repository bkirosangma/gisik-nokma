import { describe, expect, it } from 'vitest';
import type { TimelineEntry, TimelineFlow, TimelineFlowNode } from '@gisik-nokma/domain';
import { applyInputEvent } from '../../src/timeline-graph/live-patch.js';
import type { DrawBar, DrawDiamond, DrawEdge } from '../../src/timeline-graph/draw-types.js';
import { buildScene, drawnSegments, type SceneEntry, type SceneOptions } from '../../src/timeline-graph/scene.js';
import { greedy, straight } from './helpers/greedy.js';

const TODAY = '2026-10-03';
const O: SceneOptions = { today: TODAY, originDay: '2026-09-28', spanDays: 60, ppd: 24, orientation: 'landscape', plannedVsActual: false, lanes: [{ id: 'flow', heading: null }], selectedId: null, edges: 'all', lit: null };
const ent = (id: string, segs: [string, string, 'actual' | 'planned' | 'stub' | 'ghost', number?][], over: Partial<SceneEntry> = {}): SceneEntry => ({
  id, key: `GN-${id}`, title: `Title ${id}`, draft: false, kind: 'ticket', lane: 'flow',
  segments: segs.map(([start, end, type, pass]) => ({ start, end, type, pass: pass ?? 1 })), pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId: null, ...over,
});
const bar = (s: ReturnType<typeof buildScene>, id: string): DrawBar => s.draws.find((d) => d.kind === 'bar' && d.ticketId === id) as DrawBar;

describe('29.314 x is the day', () => {
  it('29.314 inclusive end: a one-day bar is ppd wide; the next day touches; today line at today', () => {
    const s = buildScene([ent('A', [['2026-10-05', '2026-10-05', 'planned']]), ent('B', [['2026-10-06', '2026-10-07', 'planned']])], [], O, greedy, straight);
    const a = bar(s, 'A').b, b = bar(s, 'B').b;
    expect(a.x1 - a.x0).toBe(24);
    expect(b.x0).toBe(a.x1);
    expect(b.x1 - b.x0).toBe(48);
    expect(s.todayPx).toBe(5 * 24); // 28 Sep -> 3 Oct
    expect(a.y1 - a.y0).toBe(28);
  });
});

describe('29.315 chaining shows', () => {
  const node = (id: string, over: Partial<TimelineFlowNode> = {}): TimelineFlowNode => ({
    id, typeId: 'task', stateId: 'todo', category: 'open', closed: false, trashed: false, draft: false, parentId: null, isDecision: false, outcome: null, passes: [],
    notTaken: null, waitForAll: false, started: false, rounds: 1, periods: [], explicitStart: null, explicitDue: null, estimate: 2, reworkEstimate: null,
    initialStateId: 'todo', firstTerminalStateId: 'done', ...over,
  });
  const entry = (id: string, flowId: string | null, start: string, end: string): TimelineEntry => ({
    id, workspaceId: 'W', key: id, draft: false, kind: 'ticket', lane: 'P', segments: [{ start, end, pass: 1, type: 'planned' }], pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId,
  });
  const toScene = (items: TimelineEntry[]): SceneEntry[] => items.map((e) => ({ ...e, title: `T ${e.id}`, lane: 'flow' }));
  it('29.315 lengthening A moves B by the same days and nothing else; control: an explicit bar stays', () => {
    const items = [entry('A', 'A', '2026-10-05', '2026-10-06'), entry('B', 'A', '2026-10-07', '2026-10-08'), entry('X', null, '2026-10-12', '2026-10-13')];
    const flow: TimelineFlow = { id: 'A', workspaceId: 'W', truncated: false, edges: [{ from: 'A', to: 'B', kind: 'leads_to', label: null }], nodes: [node('A', { explicitStart: '2026-10-05' }), node('B')] };
    const before = buildScene(toScene(items), [], O, greedy, straight);
    const r = applyInputEvent({ items, flows: [flow], details: new Map() }, { type: 'ticket.field_set', entityId: 'A', payload: { fieldId: 'estimate', value: 5 } }, TODAY);
    const after = buildScene(toScene(r.next.items), [], O, greedy, straight);
    expect(bar(after, 'B').b.x0 - bar(before, 'B').b.x0).toBe(3 * 24);
    expect(bar(after, 'A').b.x0).toBe(bar(before, 'A').b.x0);
    expect(bar(after, 'X').b.x0).toBe(bar(before, 'X').b.x0);
  });
});

describe('29.316 Planned vs actual', () => {
  const worked = ent('W', [['2026-10-01', '2026-10-02', 'actual'], ['2026-10-05', '2026-10-06', 'planned']]);
  const reopened = ent('R', [['2026-09-29', '2026-09-30', 'actual', 1], ['2026-09-28', '2026-09-29', 'planned', 1], ['2026-10-05', '2026-10-06', 'planned', 2]]);
  it('29.316 OFF/ON follow the TG-3 table', () => {
    expect(drawnSegments(worked, false).map((s) => s.type)).toEqual(['actual']);
    expect(drawnSegments(worked, true).map((s) => s.type)).toEqual(['actual', 'planned']);
    expect(drawnSegments(reopened, false).map((s) => `${s.type}${s.pass}`)).toEqual(['actual1', 'planned2']);
    expect(drawnSegments(reopened, true)).toHaveLength(3);
    expect(drawnSegments(ent('N', [['2026-10-05', '2026-10-06', 'planned']]), false)).toHaveLength(1);
  });
  it('29.316 the toggle never moves a row', () => {
    // Y starts after W's ACTUAL end but inside W's pass-1 planned outline (drawn only when ON): packing W by its drawn segments would let Y share
    // W's row when OFF and not when ON.
    const items = [worked, reopened, ent('Z', [['2026-10-01', '2026-10-10', 'planned']]), ent('Y', [['2026-10-04', '2026-10-05', 'planned']])];
    const off = buildScene(items, [], { ...O, plannedVsActual: false }, greedy, straight);
    const on = buildScene(items, [], { ...O, plannedVsActual: true }, greedy, straight);
    expect([...on.rowOf]).toEqual([...off.rowOf]);
    expect(off.rowOf.get('Y')).toBe(3); // the union footprint: W (and R) end on 10-06, so Y cannot reuse a row
  });
});

describe('29.318 / 29.319 geometry and marks', () => {
  it('29.318 long at 150 px, not at 149; a draft shows Draft; accessible name has the title', () => {
    const wide = buildScene([ent('L', [['2026-10-05', '2026-10-10', 'planned']])], [], { ...O, ppd: 25 }, greedy, straight); // 6 d x 25 = 150
    expect(bar(wide, 'L').long).toBe(true);
    const w149 = buildScene([ent('S', [['2026-10-05', '2026-10-10', 'planned']])], [], { ...O, ppd: 24.9 }, greedy, straight); // 6 d x 24.9 = 149.4
    expect(bar(w149, 'S').long).toBe(false);
    const d = bar(buildScene([ent('D', [['2026-10-05', '2026-10-07', 'planned']], { draft: true, key: null })], [], O, greedy, straight), 'D');
    expect(d.draft).toBe(true);
    expect(d.ariaLabel).toContain('Draft');
    expect(d.ariaLabel).toContain('Title D');
  });
  it('29.319 done check, open period play mark, planned none; a diamond carries the same marks', () => {
    const s = buildScene([
      ent('A', [['2026-09-29', '2026-10-01', 'actual']], { category: 'terminal' }),
      ent('B', [['2026-10-01', TODAY, 'actual']], { category: 'active' }),
      ent('C', [['2026-10-06', '2026-10-07', 'planned']]),
      ent('D', [['2026-09-30', '2026-09-30', 'actual']], { kind: 'decision', category: 'terminal' }),
    ], [], O, greedy, straight);
    expect([bar(s, 'A'), bar(s, 'B'), bar(s, 'C')].map((b) => b.mark)).toEqual(['done', 'active', null]);
    expect(bar(s, 'B').ariaLabel).toContain('In progress');
    expect(bar(s, 'A').ariaLabel).toContain('Done');
    expect(bar(s, 'C').ariaLabel).toContain('Not started');
    expect((s.draws.find((d) => d.kind === 'diamond') as DrawDiamond).mark).toBe('done');
  });
});

describe('29.320 / 29.321 edges and loops', () => {
  const a = ent('A', [['2026-10-05', '2026-10-06', 'planned']]);
  const dec = ent('D', [['2026-10-07', '2026-10-07', 'planned']], { kind: 'decision' });
  it('29.320 anchors, both kinds counted, an edge without a bar skipped', () => {
    // two bars each, so the source's LAST bar and the target's FIRST bar are not their only bar
    const a2 = ent('A', [['2026-10-01', '2026-10-01', 'actual'], ['2026-10-03', '2026-10-04', 'actual']], { category: 'terminal' });
    const b2 = ent('B', [['2026-10-08', '2026-10-08', 'actual'], ['2026-10-10', '2026-10-11', 'planned', 2]], { category: 'active' });
    const s = buildScene([a2, b2], [
      { from: 'A', to: 'B', kind: 'leads_to', label: null, loop: false, taken: null },
      { from: 'A', to: 'B', kind: 'blocks', label: null, loop: false, taken: null },
      { from: 'A', to: 'GHOST', kind: 'leads_to', label: null, loop: false, taken: null },
    ], O, greedy, straight);
    expect(s.linkCount).toBe(2);
    const boxes = (id: string) => s.draws.filter((d) => d.kind === 'bar' && d.ticketId === id).map((d) => d.b);
    expect([boxes('A').length, boxes('B').length]).toEqual([2, 2]);
    const e = s.draws.find((d) => d.kind === 'edge') as DrawEdge;
    expect(e.d.startsWith(`M${Math.max(...boxes('A').map((x) => x.x1))} `)).toBe(true); // leaves the source's LAST bar at its END
    expect(e.d.endsWith(`H${Math.min(...boxes('B').map((x) => x.x0))}`)).toBe(true); // enters the target's FIRST bar at its START
  });
  it('29.321 a loop is routed by the loop router, labelled with the outcome and passes; no pill; no bar, no loop', () => {
    const s = buildScene([a, dec], [{ from: 'D', to: 'A', kind: 'leads_to', label: 'Needs rework', loop: true, taken: true, passes: 2 }], O, greedy, straight);
    const e = s.draws.find((d) => d.kind === 'edge') as DrawEdge;
    expect(e.d).toContain('C'); // a cubic, not the axis-aligned run
    expect(e.label?.text).toBe('Needs rework ↺ 2');
    expect(s.draws.some((d) => (d.kind as string) === 'pill')).toBe(false);
    const one = buildScene([a, dec], [{ from: 'D', to: 'A', kind: 'leads_to', label: 'Needs rework', loop: true, taken: true, passes: 1 }], O, greedy, straight);
    expect((one.draws.find((d) => d.kind === 'edge') as DrawEdge).label?.text).toBe('Needs rework'); // control: one pass has no counter
    const none = buildScene([dec], [{ from: 'D', to: 'A', kind: 'leads_to', label: 'Needs rework', loop: true, taken: true }], O, greedy, straight);
    expect(none.linkCount).toBe(0);
  });
  it("29.320 Home scope: only the selected flow's edges; control: all", () => {
    const f = (id: string, flowId: string) => ent(id, [['2026-10-05', '2026-10-06', 'planned']], { flowId });
    const items = [f('A', 'F1'), f('B', 'F1'), f('C', 'F2'), f('D', 'F2')];
    const eds = [{ from: 'A', to: 'B', kind: 'leads_to' as const, label: null, loop: false, taken: null }, { from: 'C', to: 'D', kind: 'leads_to' as const, label: null, loop: false, taken: null }];
    expect(buildScene(items, eds, { ...O, edges: { flowId: 'F1' } }, greedy, straight).linkCount).toBe(1);
    expect(buildScene(items, eds, O, greedy, straight).linkCount).toBe(2);
  });
});

describe('29.323 phones', () => {
  it('29.323 portrait: 112 px columns, time down, bar grows to 3 title lines', () => {
    const long = ent('A', [['2026-10-05', '2026-10-05', 'planned']], { title: 'A very long ticket title that should wrap into three lines at most and then stop with an ellipsis here' });
    const s = buildScene([long, ent('B', [['2026-10-05', '2026-10-05', 'planned']])], [], { ...O, orientation: 'portrait' }, greedy, straight);
    const a = bar(s, 'A').b, b = bar(s, 'B').b;
    expect(a.x1 - a.x0).toBe(112);
    expect(b.x0 - a.x0).toBe(120); // second column, 120 px pitch
    expect(a.y0).toBe(7 * 24); // 28 Sep -> 5 Oct, time runs down
    expect(a.y1 - a.y0).toBe(16 + 12 * 4); // key + 3 lines (>= 28)
    expect(b.y1 - b.y0).toBeGreaterThanOrEqual(28);
  });
  it('29.323 a phone bar that grew holds its column: the next bar starts below it, not under it', () => {
    const long = ent('A', [['2026-10-05', '2026-10-05', 'planned']], { title: 'A very long ticket title that should wrap into three lines at most and then stop with an ellipsis here' });
    const next = ent('N', [['2026-10-06', '2026-10-06', 'planned']]);
    const s = buildScene([long, next], [], { ...O, orientation: 'portrait' }, greedy, straight);
    // greedy packs by the spans it is given: A reaches ceil(64 / 24) - 1 = 2 days past its start, so N cannot share A's column
    expect(bar(s, 'N').b.x0).not.toBe(bar(s, 'A').b.x0);
  });
});

describe('29.327 / 29.328 periods and passes', () => {
  const reopened = ent('R', [['2026-10-01', '2026-10-02', 'actual', 1], ['2026-10-06', '2026-10-08', 'actual', 2]], { category: 'active' });
  it('29.327 one row, a dashed connector at mid-height across the gap, labels with the pass suffix; control: one period, no connector', () => {
    const s = buildScene([reopened], [], { ...O, today: '2026-10-08' }, greedy, straight);
    const bars = s.draws.filter((d) => d.kind === 'bar') as DrawBar[];
    expect(bars.map((b) => b.key)).toEqual(['GN-R', 'GN-R ↺2']);
    expect(new Set(bars.map((b) => b.b.y0)).size).toBe(1);
    const c = s.draws.find((d) => d.kind === 'connector') as Extract<(typeof s.draws)[number], { kind: 'connector' }>;
    expect(c.b.x0).toBe((bars[0] as DrawBar).b.x1);
    expect(c.b.x1).toBe((bars[1] as DrawBar).b.x0);
    expect(c.b.y0).toBe((bars[0] as DrawBar).b.y0 + 14);
    expect(c.dashed).toBe(true);
    const one = buildScene([ent('O', [['2026-10-01', '2026-10-02', 'actual']])], [], O, greedy, straight);
    expect(one.draws.some((d) => d.kind === 'connector')).toBe(false);
  });
  it('29.328 a planned segment does not join the connector chain (only work periods)', () => {
    const e = ent('P', [['2026-10-01', '2026-10-02', 'actual', 1], ['2026-10-10', '2026-10-12', 'planned', 2]]);
    const s = buildScene([e], [], O, greedy, straight);
    expect(s.draws.some((d) => d.kind === 'connector')).toBe(false);
    expect((s.draws.filter((d) => d.kind === 'bar') as DrawBar[]).map((b) => [b.key, b.style])).toEqual([['GN-P', 'done'], ['GN-P ↺2', 'planned']]);
  });
  it('29.329 with the toggle ON each pass\'s planned outline carries its pass rank, behind the actual bars; OFF only the current pass\'s plan draws', () => {
    const e = ent('Q', [['2026-09-29', '2026-09-30', 'actual', 1], ['2026-09-28', '2026-09-29', 'planned', 1], ['2026-10-05', '2026-10-06', 'planned', 2], ['2026-10-12', '2026-10-13', 'planned', 3]]);
    const on = buildScene([e], [], { ...O, plannedVsActual: true }, greedy, straight).draws.filter((d) => d.kind === 'bar') as DrawBar[];
    expect(on.filter((b) => b.style === 'planned').map((b) => b.passRank)).toEqual([0, 1, 2]);
    const maxPlanned = Math.max(...on.filter((b) => b.style === 'planned').map((b) => b.z));
    expect(on.find((b) => b.style === 'done')?.z).toBeGreaterThan(maxPlanned);
    const off = buildScene([e], [], O, greedy, straight).draws.filter((d) => d.kind === 'bar') as DrawBar[];
    expect(off.filter((b) => b.style === 'planned').map((b) => b.pass)).toEqual([2, 3]);
  });
  it('29.329 the "+N earlier" summary draws as a bar chipped with the count, no pass suffix', () => {
    const base = ent('E', [['2026-09-28', '2026-09-30', 'actual', 0], ['2026-10-01', '2026-10-02', 'actual', 3]]);
    const e = { ...base, segments: base.segments.map((s, i) => (i === 0 ? { ...s, earlier: 2 } : s)) };
    const bars = buildScene([e], [], O, greedy, straight).draws.filter((d) => d.kind === 'bar') as DrawBar[];
    expect(bars.map((b) => [b.key, b.chip])).toEqual([['GN-E', '+2 earlier'], ['GN-E ↺3', null]]);
  });
});
describe('29.330 diamonds per closed period', () => {
  it('29.330 two closed periods: two diamonds, the second ↺2; the revised mark on the last only; an open one is ▶ at today', () => {
    const d = ent('D', [['2026-10-01', '2026-10-01', 'actual', 1], ['2026-10-06', '2026-10-06', 'actual', 2]], { kind: 'decision', category: 'terminal' });
    const ds = buildScene([d], [], O, greedy, straight).draws.filter((x) => x.kind === 'diamond') as DrawDiamond[];
    expect(ds).toHaveLength(2);
    expect(ds[1]?.key).toBe('GN-D ↺2');
    expect(ds.map((x) => x.revised)).toEqual([null, null]); // 29.333: no revision, no mark
    const rev = buildScene([{ ...d, revised: 'Decision revised: Yes → No' }], [], O, greedy, straight).draws.filter((x) => x.kind === 'diamond') as DrawDiamond[];
    expect(rev.map((x) => x.revised)).toEqual([null, 'Decision revised: Yes → No']);
    const openScene = buildScene([ent('E', [['2026-10-01', '2026-10-03', 'actual']], { kind: 'decision', category: 'active' })], [], O, greedy, straight);
    const open = openScene.draws.find((x) => x.kind === 'diamond') as DrawDiamond;
    expect(open.mark).toBe('active');
    expect((open.b.x0 + open.b.x1) / 2).toBe(openScene.todayPx + O.ppd / 2);
  });
});
describe('29.331 Not taken', () => {
  const nt = { kind: 'not-taken' as const, decisionTicketId: 'D', outcome: 'No', pass: 2 };
  it('29.331 worked: notTaken style, chip and tooltip, in a row; never started: a 6 px stub that holds its day; control: no resolution, done style, no chip', () => {
    const worked = ent('W', [['2026-10-01', '2026-10-02', 'actual', 1]], { resolution: nt, category: 'terminal' });
    const stubbed = ent('S', [['2026-10-02', '2026-10-02', 'stub', 2]], { resolution: nt, category: 'terminal' });
    const rival = ent('R', [['2026-10-02', '2026-10-03', 'planned']]);
    const s = buildScene([worked, stubbed, rival], [], O, greedy, straight);
    const b = bar(s, 'W');
    expect([b.style, b.chip, b.mark]).toEqual(['notTaken', 'Not taken (pass 2)', null]);
    expect(b.tooltip).toBe('GN-W Title W, 1 Oct to 2 Oct, Not taken (pass 2)');
    expect(s.rowOf.has('W')).toBe(true);
    const stub = s.draws.find((d) => d.kind === 'stub') as Extract<(typeof s.draws)[number], { kind: 'stub' }>;
    expect(stub.b.x1 - stub.b.x0).toBe(6);
    expect(stub.tooltip).toBe('GN-S Title S: Not taken, 2 Oct');
    expect(s.rowOf.get('S')).not.toBe(s.rowOf.get('R'));
    const free = bar(buildScene([ent('F', [['2026-10-01', '2026-10-02', 'actual']], { category: 'terminal' })], [], O, greedy, straight), 'F');
    expect([free.style, free.chip, free.tooltip ?? null]).toEqual(['done', null, null]);
  });
  it('29.331 with the toggle ON a pruned never-started ticket shows its ghost instead of the stub, and no live row moves', () => {
    const pruned = ent('P', [['2026-10-02', '2026-10-02', 'stub', 1], ['2026-10-05', '2026-10-06', 'ghost', 1]], { resolution: { ...nt, pass: 1 } });
    const live = ent('L', [['2026-10-05', '2026-10-07', 'planned']]);
    const off = buildScene([live, pruned], [], { ...O, plannedVsActual: false }, greedy, straight);
    const on = buildScene([live, pruned], [], { ...O, plannedVsActual: true }, greedy, straight);
    expect(off.draws.some((d) => d.kind === 'stub')).toBe(true);
    expect(on.draws.some((d) => d.kind === 'stub')).toBe(false);
    expect(bar(on, 'P').tooltip).toBe('Not taken');
    expect([...on.rowOf]).toEqual([...off.rowOf]);
  });
});
describe('29.332 ghosts', () => {
  const live = ent('L', [['2026-10-05', '2026-10-07', 'planned']]);
  const pruned = ent('P', [['2026-10-05', '2026-10-07', 'ghost']], { resolution: { kind: 'not-taken', decisionTicketId: 'D', outcome: 'No', pass: 1 } });
  it('29.332 the strip only with the toggle ON; no live row moves; ghosts have no anchors and take no live row; control: a lane without ghosts has no strip', () => {
    const off = buildScene([live, pruned], [], { ...O, plannedVsActual: false }, greedy, straight);
    const on = buildScene([live, pruned], [], { ...O, plannedVsActual: true }, greedy, straight);
    expect(off.draws.some((d) => d.kind === 'strip')).toBe(false);
    const strip = on.draws.find((d) => d.kind === 'strip') as Extract<(typeof on.draws)[number], { kind: 'strip' }>;
    expect(strip.text).toBe('Pruned');
    expect([...on.rowOf]).toEqual([...off.rowOf]);
    const ghost = on.draws.find((d) => d.kind === 'bar' && d.style === 'ghost') as DrawBar;
    expect(ghost.chip).toBe('pruned');
    expect(ghost.b.y0).toBeGreaterThan(strip.b.y0);
    expect(on.anchors.has('P')).toBe(false);
    expect([off.rowOf.has('P'), on.rowOf.has('P')]).toEqual([false, false]);
    const clean = buildScene([live], [], { ...O, plannedVsActual: true }, greedy, straight);
    expect(clean.draws.some((d) => d.kind === 'strip')).toBe(false);
  });
});
describe('29.334 the pin sits on the last period only', () => {
  it('29.334 a two-period ticket and a two-period Decision carry the pin on exactly one bar / diamond, the last', () => {
    const pin = { notes: 1, attachments: 0 };
    const t = buildScene([ent('T', [['2026-10-01', '2026-10-03', 'actual', 1], ['2026-10-08', '2026-10-10', 'actual', 2]], { pin })], [], O, greedy, straight);
    const tb = t.draws.filter((d) => d.kind === 'bar') as DrawBar[];
    expect(tb.map((b) => b.pin !== null)).toEqual([false, true]);
    const d = buildScene([ent('D', [['2026-10-01', '2026-10-01', 'actual', 1], ['2026-10-08', '2026-10-08', 'actual', 2]], { kind: 'decision', pin })], [], O, greedy, straight);
    expect((d.draws.filter((x) => x.kind === 'diamond') as DrawDiamond[]).map((x) => x.pin !== null)).toEqual([false, true]);
  });
});
describe('29.334 the pin', () => {
  it('29.334 inside on a wide bar, after the key (+14) on a short one, text and a11y; control: no counts, no pin', () => {
    const wide = ent('W', [['2026-10-05', '2026-10-09', 'planned']], { pin: { notes: 2, attachments: 1 } });
    const short = ent('S', [['2026-10-12', '2026-10-12', 'planned']], { pin: { notes: 1, attachments: 0 } });
    const none = ent('N', [['2026-10-12', '2026-10-13', 'planned']]);
    const s = buildScene([wide, short, none], [], O, greedy, straight);
    expect([bar(s, 'W').pinAt, bar(s, 'S').pinAt, bar(s, 'N').pin]).toEqual(['inside', 'after-key', null]);
    expect(bar(s, 'S').labelPx).toBe(78);
    expect(bar(s, 'W').ariaLabel).toContain('2 notes, 1 attachment');
    expect(bar(s, 'S').ariaLabel).toContain('1 note');
  });
});
