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

export const statusWord = (style: 'done' | 'active' | 'planned' | 'ghost' | 'notTaken'): string =>
  style === 'done' ? 'Done' : style === 'active' ? 'In progress' : style === 'planned' ? 'Not started' : style === 'notTaken' ? 'Not taken' : 'Pruned';

export function barAria(b: { key: string | null; title: string | null; draft: boolean; style: 'done' | 'active' | 'planned' | 'ghost' | 'notTaken'; pass: number; pin: TimelinePin | null; chip: string | null }): string {
  return [`${b.draft ? 'Draft' : (b.key ?? '')} ${b.title ?? ''}`.trim(), statusWord(b.style), b.pass > 1 ? `pass ${b.pass}` : '', pinText(b.pin), b.chip ?? ''].filter(Boolean).join(', ');
}

/** TG-6 / TG-12 (D-W4-13). The title is dropped only when the viewer cannot read the Decision's title (it is then empty). */
export function reachedSentence(r: NonNullable<TimelineTrayItem['reachedBy']>): string {
  const who = [r.decisionKey, r.decisionTitle === '' ? null : r.decisionTitle].filter((x): x is string => x !== null).join(' ');
  return `Reached when ${who} chooses ${r.outcome}`;
}
export const trayActionLabel = (reason: TimelineTrayItem['reason']): string => (reason === 'no-estimate' ? COPY.addEstimate : COPY.addDates);
export const trayActionField = (reason: TimelineTrayItem['reason']): 'dates' | 'estimate' => (reason === 'no-estimate' ? 'estimate' : 'dates');

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2 Oct" from an IST day. */
export const dayLabel = (ymd: string): string => `${Number(ymd.slice(8, 10))} ${SHORT[Number(ymd.slice(5, 7)) - 1]}`;
/**
 * "2 Oct 18:04" from an instant, in IST by +330 minutes of arithmetic (no `Intl`). Not `formatIstInstant`: on this ref that prints
 * `20 Aug 2026, 05:30 IST`, and Part 2's History sentence carries neither the person nor the time (planner ruling 2026-10-04).
 */
export function istShort(iso: string): string {
  const d = new Date(Date.parse(iso) + 330 * 60_000);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getUTCDate()} ${SHORT[d.getUTCMonth()]} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

export const notTakenChip = (r: { pass: number } | null): string | null => (r === null ? null : r.pass > 1 ? `${COPY.notTaken} (pass ${r.pass})` : COPY.notTaken);
/** TG-10 tooltips (the mockup `Timeline-passes`): a worked Not-taken bar, and a never-started one's stub. */
export const notTakenBarTip = (key: string | null, title: string, start: string, end: string, chip: string): string =>
  `${key ?? 'Draft'} ${title}, ${dayLabel(start)} to ${dayLabel(end)}, ${chip}`;
export const stubTip = (key: string | null, title: string, day: string): string => `${key ?? 'Draft'} ${title}: ${COPY.notTaken}, ${dayLabel(day)}`;

type Rev = { from: string | null; to: string | null; by: string; at: string };
/** PS-6, the History sentence. `name` null leaves "by ..." out rather than printing an id. */
export function revisedSentence(r: Rev, name: string | null): string {
  if (r.to === null) return `Cleared the decision (was ${r.from ?? 'nothing'})`;
  return `Decision revised: ${r.from ?? 'none'} → ${r.to}${name === null ? '' : ` by ${name}`}, ${istShort(r.at)}`;
}
/** The mark belongs to the CURRENT (last) pass only. */
export function revisionOf(passes: readonly { revisions: readonly Rev[] }[] | null): Rev | null {
  const last = passes === null ? undefined : passes[passes.length - 1];
  return last === undefined ? null : (last.revisions[last.revisions.length - 1] ?? null);
}

/** TG-9: "Pass 1: 2 Oct → 5 Oct. Reopened by GN-145 (Needs rework), 6 Oct. Pass 2: 8 Oct →". `causes[pass]` is the sentence part after "Reopened by". */
export function passTooltip(periods: readonly { start: string; end: string | null; pass: number }[], causes: Record<number, string> = {}): string {
  const sorted = [...periods].sort((a, b) => a.pass - b.pass || (a.start < b.start ? -1 : 1));
  return sorted
    .map((p, i) => {
      const span = `Pass ${p.pass}: ${dayLabel(p.start)} →${p.end === null ? '' : ` ${dayLabel(p.end)}.`}`; // an open span ends at the arrow (TG-9)
      const next = sorted[i + 1];
      const cause = next === undefined ? undefined : causes[next.pass];
      return cause === undefined ? span : `${span} Reopened by ${cause}.`;
    })
    .join(' ');
}
