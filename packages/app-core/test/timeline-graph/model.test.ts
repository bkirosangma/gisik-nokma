import { describe, expect, it } from 'vitest';
import { fromFlowRead, notTakenDay, readFlag, writeFlag } from '../../src/timeline-graph/model.js';
import { fedge, fflow, fnode } from './helpers/flow.js';

const TODAY = '2026-10-03';
const store = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

describe('29.316 the Planned vs actual flag is per browser and survives a blocked store', () => {
  it('29.316 reads 1 as on and 0 as off; a throwing store reads off and writing does not throw', () => {
    expect([readFlag('k', store({ k: '1' })), readFlag('k', store({ k: '0' })), readFlag('k', store())]).toEqual([true, false, false]);
    const s = store();
    writeFlag('k', true, s);
    expect(s.m.get('k')).toBe('1');
    writeFlag('k', false, s);
    expect(s.m.get('k')).toBe('0');
    expect(readFlag('k', blocked)).toBe(false);
    expect(() => writeFlag('k', true, blocked)).not.toThrow();
    expect(readFlag('k', null)).toBe(false);
  });
});

describe('29.322 / 29.318 fromFlowRead', () => {
  const d1 = fnode('D1', { kind: 'decision', planned: [], periods: [{ start: '2026-10-01', end: '2026-10-01', pass: 1 }] });
  const d0 = fnode('D0', { kind: 'decision', planned: [], periods: [{ start: '2026-10-01', end: '2026-10-01', pass: 1 }] }); // sorts first, edge unlabelled
  const dated = fnode('Y', { planned: [{ pass: 1, start: '2026-10-05', end: '2026-10-06', basis: 'explicit', pruned: false }] });
  const undated = fnode('U', { planned: [], tray: 'no-estimate' });
  const draft = fnode('Z', { draft: true, key: null });
  const flow = fflow(
    [d0, d1, dated, undated, draft],
    [fedge('D0', 'U'), fedge('D1', 'U', { label: 'Needs rework' }), fedge('D1', 'Y', { label: 'Yes', chosen: true, taken: 2 }), fedge('Y', 'Z', { kind: 'blocks' })],
  );
  it('29.322 an undated node goes to the tray with the LABELLED Decision that reaches it; control: the unlabelled edge from the lower id is not the one named', () => {
    const m = fromFlowRead(flow, TODAY);
    expect(m.entries.map((e) => e.id).sort()).toEqual(['D0', 'D1', 'Y', 'Z']);
    expect(m.tray.map((t) => t.id)).toEqual(['U']);
    expect(m.tray[0]?.reason).toBe('no-estimate');
    expect(m.tray[0]?.reachedBy).toEqual({ decisionTicketId: 'D1', decisionKey: 'GN-D1', decisionTitle: 'Title D1', outcome: 'Needs rework' });
    const none = fromFlowRead(fflow([d0, undated], [fedge('D0', 'U')]), TODAY);
    expect(none.tray[0]?.reachedBy).toBeNull(); // control: an unlabelled edge adds no sentence
  });
  it('29.318 a draft keeps no key; 29.321 an edge carries chosen as taken and the pass count as passes', () => {
    const m = fromFlowRead(flow, TODAY);
    expect(m.entries.find((e) => e.id === 'Z')?.key).toBeNull();
    expect(m.entries.find((e) => e.id === 'Z')?.draft).toBe(true);
    expect(m.edges.find((e) => e.to === 'Y')).toMatchObject({ label: 'Yes', taken: true, passes: 2, loop: false });
    expect(m.edges.find((e) => e.kind === 'blocks')).toMatchObject({ from: 'Y', to: 'Z' });
  });
  it('29.318 a never-started Not-taken node is a stub on the day its Decision chose (its latest revision), and none when the Decision is hidden', () => {
    const dec = fnode('Dn', { kind: 'decision', planned: [], periods: [{ start: '2026-09-30', end: '2026-09-30', pass: 1 }], passes: [{ pass: 1, outcome: 'No', by: 'u', at: '2026-10-01T04:00:00.000Z', revisions: [{ from: 'Yes', to: 'No', by: 'u', at: '2026-10-02T04:00:00.000Z' }] }] });
    const skipped = fnode('S', { planned: [], resolution: { kind: 'not-taken', decisionTicketId: 'Dn', outcome: 'No', pass: 1 } });
    const byId = new Map([[dec.id, dec]]);
    expect(notTakenDay(skipped, byId)).toBe('2026-10-02'); // the revision, not the first choice
    expect(notTakenDay({ ...skipped, resolution: { kind: 'not-taken', decisionTicketId: null, pass: 1 } }, byId)).toBeNull();
    expect(notTakenDay(fnode('W', {}), byId)).toBeNull();
    const m = fromFlowRead(fflow([dec, skipped], []), TODAY);
    expect(m.entries.find((e) => e.id === 'S')?.segments).toEqual([{ start: '2026-10-02', end: '2026-10-02', pass: 1, type: 'stub' }]);
  });
  it('29.321 a loop whose target has no bar is not drawn and its target is in the tray with the outcome named', () => {
    const decision = fnode('D', { kind: 'decision', planned: [], periods: [{ start: '2026-10-01', end: '2026-10-01', pass: 1 }], outcome: 'Needs rework' });
    const target = fnode('T', { planned: [], tray: 'no-estimate' });
    const m = fromFlowRead(fflow([decision, target], [fedge('D', 'T', { label: 'Needs rework', loop: true, chosen: true, taken: 1 })]), TODAY);
    expect(m.entries.map((e) => e.id)).toEqual(['D']);
    expect(m.tray.map((t) => t.id)).toEqual(['T']);
    expect(m.tray[0]?.reachedBy?.outcome).toBe('Needs rework'); // the tray says which outcome sent the work here (spec 29.321)
    expect(m.edges).toHaveLength(1); // the edge is kept; `buildScene` skips it for want of a bar (scene.test: 29.321)
  });
});

describe('29.333 / 29.328 the revised mark and the pass tooltip come from the flow', () => {
  const rev = (to: string, at: string) => ({ from: 'Yes', to, by: 'u1', at });
  const pass = (n: number, outcome: string, revisions: ReturnType<typeof rev>[] = []) => ({ pass: n, outcome, by: 'u1', at: `2026-10-0${n}T04:00:00.000Z`, revisions });
  it('29.333 an earlier pass\'s revision marks no diamond; revising the current pass gives the sentence; control: no passes none', () => {
    const periods = [{ start: '2026-10-01', end: '2026-10-01', pass: 1 }, { start: '2026-10-04', end: '2026-10-04', pass: 2 }];
    const earlier = fnode('D', { kind: 'decision', planned: [], periods, passes: [pass(1, 'No', [rev('No', '2026-10-02T12:34:00.000Z')]), pass(2, 'Yes')] });
    const current = fnode('D', { kind: 'decision', planned: [], periods, passes: [pass(1, 'No'), pass(2, 'No', [rev('No', '2026-10-02T12:34:00.000Z')])] });
    const bare = fnode('D', { kind: 'decision', planned: [], periods, passes: [] });
    const of = (n: ReturnType<typeof fnode>, nameOf?: (id: string) => string | null) => fromFlowRead(fflow([n], []), TODAY, nameOf).entries[0]?.revised;
    expect(of(earlier)).toBeNull();
    expect(of(current, () => 'Ama Rangsa')).toBe('Decision revised: Yes → No by Ama Rangsa, 2 Oct 18:04');
    expect(of(current)).toBe('Decision revised: Yes → No, 2 Oct 18:04');
    expect(of(bare)).toBeNull();
  });
  it('29.328 a reopened ticket carries the per-period sentence with the Decision that reopened it; one period in round 1 carries none', () => {
    const dec = fnode('D', { kind: 'decision', planned: [], periods: [{ start: '2026-10-05', end: '2026-10-05', pass: 1 }], passes: [{ pass: 1, outcome: 'Needs rework', by: 'u', at: '2026-10-05T12:00:00.000Z', revisions: [] }] });
    const t = fnode('T', { planned: [], round: 2, periods: [{ start: '2026-10-02', end: '2026-10-05', pass: 1 }, { start: '2026-10-08', end: null, pass: 2 }] });
    const once = fnode('O', { planned: [], periods: [{ start: '2026-10-02', end: '2026-10-05', pass: 1 }] });
    const m = fromFlowRead(fflow([dec, t, once], [fedge('D', 'T', { label: 'Needs rework', loop: true, chosen: true, taken: 1, takenPasses: [1] })]), TODAY);
    expect(m.entries.find((e) => e.id === 'T')?.tooltip).toBe('Pass 1: 2 Oct → 5 Oct. Reopened by GN-D (Needs rework), 5 Oct. Pass 2: 8 Oct →');
    expect(m.entries.find((e) => e.id === 'O')?.tooltip).toBeNull();
  });
});
