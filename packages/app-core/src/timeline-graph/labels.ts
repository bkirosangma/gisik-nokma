import type { TimelinePin, TimelineTrayItem } from '@gisik-nokma/domain';

/** The Timeline graph's copy, in one place (WTG Part 4 T5; cases 29.322, 29.324). No spaced em dash. */
export const COPY = {
  today: 'Today', zoomLabel: 'Timeline zoom', day: 'Day', week: 'Week', month: 'Month', plannedVsActual: 'Planned vs actual',
  legendDone: 'Done (actual dates)', legendActive: 'In progress (actual start)', legendPlanned: 'Not started (planned dates)', legendWaitAll: 'Waits for all incoming',
  trayHeading: 'Not on the timeline yet', addDates: 'Add dates', addEstimate: 'Add an estimate',
  pruned: 'Pruned', ghost: 'pruned', revised: 'revised', notTaken: 'Not taken',
  legendNotTakenWorked: 'Not taken, after its work', legendNotTakenStub: 'Not taken, never started',
  empty: 'Nothing scheduled in these projects', error: "Couldn't load the timeline.", retry: 'Retry',
} as const;

export const linkChip = (n: number): string => (n === 1 ? '1 link' : `${n} links`);

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** "2 notes, 1 attachment"; empty when there is neither. */
export function pinText(pin: TimelinePin | null): string {
  if (pin === null) return '';
  return [pin.notes > 0 ? plural(pin.notes, 'note', 'notes') : '', pin.attachments > 0 ? plural(pin.attachments, 'attachment', 'attachments') : ''].filter(Boolean).join(', ');
}

export const statusWord = (style: 'done' | 'active' | 'planned' | 'ghost'): string =>
  style === 'done' ? 'Done' : style === 'active' ? 'In progress' : style === 'planned' ? 'Not started' : 'Pruned';

export function barAria(b: { key: string | null; title: string | null; draft: boolean; style: 'done' | 'active' | 'planned' | 'ghost'; pass: number; pin: TimelinePin | null; chip: string | null }): string {
  return [`${b.draft ? 'Draft' : (b.key ?? '')} ${b.title ?? ''}`.trim(), statusWord(b.style), b.pass > 1 ? `pass ${b.pass}` : '', pinText(b.pin), b.chip ?? ''].filter(Boolean).join(', ');
}

/** TG-6 / TG-12 (D-W4-13). The title is dropped only when the viewer cannot read the Decision's title (it is then empty). */
export function reachedSentence(r: NonNullable<TimelineTrayItem['reachedBy']>): string {
  const who = [r.decisionKey, r.decisionTitle === '' ? null : r.decisionTitle].filter((x): x is string => x !== null).join(' ');
  return `Reached when ${who} chooses ${r.outcome}`;
}
export const trayActionLabel = (reason: TimelineTrayItem['reason']): string => (reason === 'no-estimate' ? COPY.addEstimate : COPY.addDates);
export const trayActionField = (reason: TimelineTrayItem['reason']): 'dates' | 'estimate' => (reason === 'no-estimate' ? 'estimate' : 'dates');
