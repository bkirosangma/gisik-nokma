import type { ScopeArg } from '@gisik-nokma/app-core/timeline-graph';

export type StartFrom = 'me' | 'everyone';
export type HomeView = 'knowledge' | 'timeline';
export type HomeScope = { workspaceIds: string[]; projectIds: string[]; start: StartFrom; view: HomeView };
export type KnownWorkspace = { id: string; projects: readonly { id: string }[] };

const KEY = 'gn.home.scope.v1';
type StorageLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const store = (): StorageLike | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

/** The scope Home opens with: the current workspace, every project, Me, the Knowledge view (HM-1). */
export const defaultScope = (currentWorkspaceId: string): HomeScope => ({ workspaceIds: [currentWorkspaceId], projectIds: [], start: 'me', view: 'knowledge' });

/** The remembered scope, repaired against what the viewer can still reach (a revoked workspace, a deleted project). Never throws. */
export function readScope(current: string, known: readonly KnownWorkspace[], storage: StorageLike | null = store()): HomeScope {
  const fallback = defaultScope(current);
  try {
    const raw = storage?.getItem(KEY);
    if (raw === null || raw === undefined) return fallback;
    const o = JSON.parse(raw) as Partial<HomeScope>;
    const start: StartFrom = o.start === 'everyone' ? 'everyone' : 'me';
    const view: HomeView = o.view === 'timeline' ? 'timeline' : 'knowledge';
    const ids = new Set(known.map((k) => k.id));
    const workspaceIds = (Array.isArray(o.workspaceIds) ? o.workspaceIds : []).filter((w): w is string => typeof w === 'string' && ids.has(w));
    if (workspaceIds.length === 0) return { ...fallback, start, view };
    const projects = new Set(known.filter((k) => workspaceIds.includes(k.id)).flatMap((k) => k.projects.map((p) => p.id)));
    const projectIds = (Array.isArray(o.projectIds) ? o.projectIds : []).filter((p): p is string => typeof p === 'string' && projects.has(p));
    return { workspaceIds, projectIds, start, view };
  } catch {
    return fallback;
  }
}

export function writeScope(scope: HomeScope, storage: StorageLike | null = store()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(scope));
  } catch {
    /* a blocked store: the scope lasts for this page only */
  }
}

export const toScopeArg = (s: HomeScope): ScopeArg => ({ workspaceIds: s.workspaceIds, projectIds: s.projectIds, mine: s.start === 'me' });

/** HM-2: one N when every workspace has the same window, else null (the label reads "Due soon"). */
export function dueSoonDaysOf(map: Readonly<Record<string, number>>): number | null {
  const v = Object.values(map);
  return v.length > 0 && v.every((n) => n === v[0]) ? (v[0] as number) : null;
}
