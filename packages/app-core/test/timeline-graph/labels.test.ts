import { describe, expect, it } from 'vitest';
import { COPY, barAria, dayLabel, linkChip, notTakenBarTip, notTakenChip, passTooltip, pinText, revisedSentence, revisionOf, stubTip, reachedSentence, statusWord, trayActionField, trayActionLabel } from '../../src/timeline-graph/labels.js';

describe('29.324 toolbar and legend copy', () => {
  it('29.324 every string is exact, and none holds a spaced em dash', () => {
    expect(COPY).toEqual({
      today: 'Today', zoomLabel: 'Timeline zoom', day: 'Day', week: 'Week', month: 'Month', plannedVsActual: 'Planned vs actual',
      legendDone: 'Done (actual dates)', legendActive: 'In progress (actual start)', legendPlanned: 'Not started (planned dates)', legendWaitAll: 'Waits for all incoming',
      trayHeading: 'Not on the timeline yet', addDates: 'Add dates', addEstimate: 'Add an estimate',
      pruned: 'Pruned', ghost: 'pruned', revised: 'revised', notTaken: 'Not taken',
      legendNotTakenWorked: 'Not taken, after its work', legendNotTakenStub: 'Not taken, never started',
      empty: 'Nothing scheduled in these projects', error: "Couldn't load the timeline.", retry: 'Retry',
    });
    expect(Object.values(COPY).every((s) => !/\s—\s/.test(s))).toBe(true);
    expect([linkChip(0), linkChip(1), linkChip(2)]).toEqual(['0 links', '1 link', '2 links']);
  });
});
describe('29.319 / 29.318 status words and the accessible name', () => {
  it('29.319 pinText prints only what exists; barAria carries the status word, the pass and the pin', () => {
    expect([pinText({ notes: 2, attachments: 1 }), pinText({ notes: 1, attachments: 0 }), pinText({ notes: 0, attachments: 3 }), pinText(null), pinText({ notes: 0, attachments: 0 })])
      .toEqual(['2 notes, 1 attachment', '1 note', '3 attachments', '', '']);
    expect(['done', 'active', 'planned', 'ghost'].map((s) => statusWord(s as 'done'))).toEqual(['Done', 'In progress', 'Not started', 'Pruned']);
    expect(barAria({ key: 'GN-1', title: 'Ship', draft: false, style: 'done', pass: 2, pin: { notes: 1, attachments: 0 }, chip: null })).toBe('GN-1 Ship, Done, pass 2, 1 note');
    expect(barAria({ key: null, title: 'Idea', draft: true, style: 'planned', pass: 1, pin: null, chip: null })).toBe('Draft Idea, Not started');
  });
});
describe('29.322 the tray sentences and actions', () => {
  it('29.322 reachedSentence names the Decision with and without a visible title; actions follow the reason', () => {
    expect(reachedSentence({ decisionTicketId: 'd', decisionKey: 'GN-151', decisionTitle: 'Client decides', outcome: 'Needs rework' })).toBe('Reached when GN-151 Client decides chooses Needs rework');
    expect(reachedSentence({ decisionTicketId: 'd', decisionKey: 'GN-151', decisionTitle: '', outcome: 'Needs rework' })).toBe('Reached when GN-151 chooses Needs rework');
    expect([trayActionLabel('no-estimate'), trayActionLabel('no-dates'), trayActionLabel('start-after-due')]).toEqual(['Add an estimate', 'Add dates', 'Add dates']);
    expect([trayActionField('no-estimate'), trayActionField('no-dates'), trayActionField('start-after-due')]).toEqual(['estimate', 'dates', 'dates']);
  });
});

describe('29.328 / 29.331 / 29.333 passes, Not taken and revised sentences', () => {
  const rev = (over: Partial<{ from: string | null; to: string | null; by: string; at: string }> = {}) => ({ from: 'Yes', to: 'No', by: 'U', at: '2026-10-02T12:34:00.000Z', ...over });
  it('29.331 notTakenChip names the RESOLUTION pass; the tooltips are the mockup\'s words', () => {
    expect([notTakenChip(null), notTakenChip({ pass: 1 }), notTakenChip({ pass: 2 })]).toEqual([null, 'Not taken', 'Not taken (pass 2)']);
    expect(notTakenBarTip('GN-163', 'Build page', '2026-09-26', '2026-09-28', 'Not taken (pass 2)')).toBe('GN-163 Build page, 26 Sep to 28 Sep, Not taken (pass 2)');
    expect(stubTip('GN-165', 'Brief', '2026-09-25')).toBe('GN-165 Brief: Not taken, 25 Sep');
    expect(dayLabel('2026-10-02')).toBe('2 Oct');
  });
  it('29.333 the revised sentence, the clearing, and the current-pass rule (control: an earlier pass gives none)', () => {
    expect(revisedSentence(rev(), 'Ama Rangsa')).toBe('Decision revised: Yes → No by Ama Rangsa, 2 Oct 18:04');
    expect(revisedSentence(rev(), null)).toBe('Decision revised: Yes → No, 2 Oct 18:04');
    expect(revisedSentence(rev({ to: null }), 'Ama Rangsa')).toBe('Cleared the decision (was Yes)');
    const last = rev({ to: 'Maybe' });
    expect(revisionOf([{ revisions: [rev()] }, { revisions: [] }])).toBeNull();
    expect(revisionOf([{ revisions: [] }, { revisions: [rev(), last] }])).toBe(last);
    expect(revisionOf([])).toBeNull();
    expect(revisionOf(null)).toBeNull();
  });
  it('29.328 passTooltip: causes attach to the NEXT pass; the open span ends at the arrow; a closed final span ends with a stop', () => {
    const periods = [{ start: '2026-10-02', end: '2026-10-05', pass: 1 }, { start: '2026-10-08', end: null, pass: 2 }];
    expect(passTooltip(periods, { 2: 'GN-145 (Needs rework), 6 Oct' })).toBe('Pass 1: 2 Oct → 5 Oct. Reopened by GN-145 (Needs rework), 6 Oct. Pass 2: 8 Oct →');
    expect(passTooltip(periods)).toBe('Pass 1: 2 Oct → 5 Oct. Pass 2: 8 Oct →');
    expect(passTooltip([periods[0] as never, { start: '2026-10-08', end: '2026-10-12', pass: 2 }])).toBe('Pass 1: 2 Oct → 5 Oct. Pass 2: 8 Oct → 12 Oct.');
  });
  it('29.331 the Not taken status word reads in the accessible name', () => {
    expect(barAria({ key: 'GN-1', title: 'X', draft: false, style: 'notTaken', pass: 1, pin: null, chip: 'Not taken' })).toBe('GN-1 X, Not taken, Not taken');
  });
});
