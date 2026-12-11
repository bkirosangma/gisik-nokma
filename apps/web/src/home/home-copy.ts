import type { HomeNumberKey, HomeResponse, HomeSummaryResponse } from '@gisik-nokma/domain';
import { dueSoonDaysOf } from './home-scope.js';

/**
 * The Due tile's label for a window of `n` days (spec E §2.2): "Due today" when the window is today only. `null` is a scope whose workspaces
 * keep different windows (HM-2, case 29.339): it reads `Due soon`, never one workspace's number.
 */
export function dueSoonLabel(n: number | null): string {
  return n === null ? 'Due soon' : n === 0 ? 'Due today' : n === 1 ? 'Due in 1 day' : `Due in ${n} days`;
}
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** What the numbers and the lighting read: Spec E's `HomeResponse` widened so one `dueSoonDays` may be absent (mixed windows). */
export type HomeNumbersData = Pick<HomeResponse, 'counts' | 'ids'> & { dueSoonDays: number | null };
export const toNumbersData = (s: HomeSummaryResponse): HomeNumbersData => ({ counts: s.counts, ids: s.ids, dueSoonDays: dueSoonDaysOf(s.dueSoonDays) });

/** The six numbers, in the spec's order (E §2.2), with the noun the highlight note uses (T4). */
export const HOME_NUMBERS: ReadonlyArray<{
  key: HomeNumberKey;
  /** `undefined`: no `dueSoonDays` has ever arrived (a failed first load; planner ruling 2026-10-04 Q2). `null`: mixed windows. Both read `Due soon`. */
  label: (dueSoonDays: number | null | undefined) => string;
  noun: (n: number, dueSoonDays: number | null) => string;
}> = [
  { key: 'tickets', label: () => 'Tickets', noun: (n) => plural(n, 'ticket', 'tickets') },
  { key: 'open', label: () => 'Open', noun: (n) => plural(n, 'open ticket', 'open tickets') },
  { key: 'pastDue', label: () => 'Past due', noun: () => 'past due' },
  { key: 'dueSoon', label: (d) => (d === undefined ? 'Due soon' : dueSoonLabel(d)), noun: (_n, d) => dueSoonLabel(d).toLowerCase() },
  { key: 'members', label: () => 'Members', noun: (n) => plural(n, 'member', 'members') },
  { key: 'notes', label: () => 'Notes', noun: (n) => plural(n, 'note', 'notes') },
];
