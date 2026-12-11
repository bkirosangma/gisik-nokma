import { describe, expect, it } from 'vitest';
import { COPY, barAria, linkChip, pinText, reachedSentence, statusWord, trayActionField, trayActionLabel } from '../../src/timeline-graph/labels.js';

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
