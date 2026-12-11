import type { HomeNumberKey } from '@gisik-nokma/domain';
import { HOME_NUMBERS } from './home-copy.js';

/**
 * The note under the numbers while Home shows the Timeline (HM-2, case 29.342): how many of the pressed number's tickets are lit and how many have
 * no bar (undated, or out of the index). `lit` counts the lit ids that HAVE a bar; the rest of `total` is "not drawn".
 */
export function timelineNote(a: { key: HomeNumberKey; total: number; lit: number; dueSoonDays: number | null }): string {
  const spec = HOME_NUMBERS.find((n) => n.key === a.key);
  if (spec === undefined) return '';
  if (a.key === 'members' || a.key === 'notes') return `${a.key === 'members' ? 'Members' : 'Notes'} are not drawn on the timeline.`;
  if (a.total === 0) return '';
  if (a.lit === 0) return 'None are drawn on the timeline.';
  const head = `${a.lit} ${spec.noun(a.lit, a.dueSoonDays)}, lit up on the timeline.`;
  return a.total - a.lit > 0 ? `${head} ${a.total - a.lit} not drawn.` : head;
}
