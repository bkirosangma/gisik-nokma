/** One Home / graph scope: workspaces, optional projects, Me or Everyone (HM-1). */
export type ScopeArg = { workspaceIds: readonly string[]; projectIds: readonly string[]; mine: boolean };

/** One 28-day chunk window, inclusive IST days. A named type, not an inline literal: `client-contract.test.ts` (7.201) reads `DataSourceQuery` with a brace-free regex. */
export type TimelineWindow = { from: string; to: string };

const canon = (ids: readonly string[]): string[] => [...new Set(ids)].sort();

/** The query string every timeline / summary read uses; ids sorted so one scope is one URL (and one server-side cache key). */
export function scopeQuery(s: ScopeArg): string {
  const parts = [`ws=${canon(s.workspaceIds).join(',')}`];
  if (s.projectIds.length > 0) parts.push(`proj=${canon(s.projectIds).join(',')}`);
  parts.push(`mine=${s.mine ? 1 : 0}`);
  return parts.join('&');
}
export const scopeKey = (s: ScopeArg): string => scopeQuery(s);
