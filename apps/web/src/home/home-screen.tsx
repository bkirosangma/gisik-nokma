'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import type { WorkspaceRef } from '@gisik-nokma/app-core';
import type { GraphItemView } from '@gisik-nokma/domain';
import { Button, SegmentedControl } from '@gisik-nokma/ui';
import { AppNav } from '../app-nav.js';
import { ExpiredSessionNotice, useSignInOnExpiredSession } from '../expired-session.js';
import { ConceptPanel } from '../knowledge-graph/graph-panel.js';
import { useGraphScope } from '../knowledge-graph/use-graph-scope.js';
import { useAppServices, useCurrentUser, useSessionStatus } from '../providers.js';
import { ShellRefusal } from '../shell-refusal.js';
import { useIsPhone } from '../use-is-phone.js';
import { ticketSheetPath } from '../ticket-location.js';
import { readLastWorkspace, type LastWorkspace } from '../use-last-workspace.js';
import { useIstToday } from '../use-ist-today.js';
import { useMyWorkspaces } from '../use-my-workspaces.js';
import { HomeGraph } from './home-graph.js';
import { HomeGraphPlaceholder } from './home-graph-canvas.js';
import { toNumbersData } from './home-copy.js';
import { HomeNumbers } from './home-numbers.js';
import { HomeScopeBar } from './home-scope-bar.js';
import { defaultScope, readScope, toScopeArg, writeScope, type HomeScope, type HomeView } from './home-scope.js';
import type { HomeTimelineTarget } from './home-timeline.js';
import { useRecordHomeWorkspace } from './record-home-workspace.js';
import { resolveHomeWorkspace } from './resolve-home-workspace.js';
import { useHomeHighlight } from './use-home-highlight.js';
import { useHomeSummary } from './use-home-summary.js';

/** Home (Knowledge Graph spec E): `/`. T2 is the frame; T3 adds the numbers and T4 the graph inside `.gn-home`. */
export function HomeScreen() {
  const { dataSource } = useAppServices();
  const session = useSessionStatus();
  const userId = session.kind === 'signed-in' ? session.user.id : null;
  // Read SYNCHRONOUSLY for the user who is signed in NOW — never `useLastWorkspace`'s state, which answers `none`
  // before the session lands and lags one render behind it (27.628). `AppNav` keeps its own hook, which a fallback
  // recorded below reaches through `rememberLastWorkspace`'s listeners.
  const remembered = useMemo<LastWorkspace>(
    () => (userId === null ? { status: 'unknown' } : readLastWorkspace(userId)),
    [userId],
  );
  const [workspaces, setWorkspaces] = useState<WorkspaceRef[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // The numbers' read error, lifted from `HomeBody` so a 401 there ends the session like one here (T3).
  const [homeError, setHomeError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setFailure(null);
    dataSource.query.getMyWorkspaces().then(setWorkspaces, (cause: unknown) => {
      setFailure(cause instanceof Error ? cause.message : String(cause));
    });
  }, [dataSource]);
  useEffect(() => reload(), [reload]);

  const expired = useSignInOnExpiredSession([failure, homeError]);
  const error = expired ? null : failure;
  const resolved = resolveHomeWorkspace(remembered, workspaces);
  // The workspace Home falls back to becomes the current one, so the nav names what the h1 does (spec E).
  useRecordHomeWorkspace(userId, remembered, resolved);

  return (
    <main id="gn-main" className="gn-shell">
      <AppNav />
      <div className="gn-home">
        <h1 className="gn-page-title">{resolved.status === 'ready' ? resolved.workspace.name : 'Home'}</h1>
        {expired ? <ExpiredSessionNotice /> : null}
        {error !== null ? (
          <div className="gn-home__refusal">
            <p>Couldn&apos;t load your workspaces.</p>
            <Button onClick={reload}>Retry</Button>
          </div>
        ) : null}
        {error === null && resolved.status === 'none' ? (
          <section className="gn-home__empty">
            <p>You are not in a workspace yet.</p>
            <Link className="gn-button gn-button--primary" href="/workspaces">Create or join a workspace</Link>
          </section>
        ) : null}
        {resolved.status === 'ready' ? (
          <HomeBody key={resolved.workspace.id} workspaceId={resolved.workspace.id} roster={workspaces ?? []} expired={expired} onError={setHomeError} />
        ) : null}
      </div>
    </main>
  );
}

/**
 * Client-only and out of the first load: a viewer who never opens Timeline downloads none of it (29.349). The placeholder holds the graph's box so
 * the swap moves nothing.
 */
const HomeTimelineLazy = dynamic(() => import('./home-timeline.js').then((m) => m.HomeTimeline), {
  ssr: false,
  loading: () => <div className="gn-home__tl-placeholder" aria-hidden="true" />,
});

/**
 * The numbers and the views for ONE scope (WTG Part 4 T7; HM-1): Workspaces, Projects and Start from drive both the six numbers and the graph
 * (Knowledge centred on the person for Me and on the first selected workspace for Everyone, D-W4-14; or the Timeline). Keyed by the workspace at its call
 * site, so a lit number never leaks from one workspace to the next. Its read error goes UP (`onError`): `HomeScreen` owns the expired-session
 * check and passes back `expired` so a 401 shows the notice and not "Couldn't load the numbers."
 *
 * The stored scope can only be repaired against a roster: the shared read's when it has answered, else the one `HomeScreen` read to pick the workspace
 * (27.719). The default (the current workspace, Me) is only what is used with NO roster, and NOTHING is written then: writing it would overwrite
 * the person's stored two-workspace scope with the default. Storage is written only by the
 * person's own change (29.335, D-W4-24).
 */
function HomeBody({
  workspaceId,
  roster,
  expired,
  onError,
}: {
  workspaceId: string;
  /** The roster `HomeScreen` read to pick the workspace: the scope's repair never waits for the shared read. */
  roster: readonly WorkspaceRef[];
  expired: boolean;
  onError: (error: string | null) => void;
}) {
  const { dataSource, graph } = useAppServices();
  const viewerId = useCurrentUser()?.id ?? ''; // Home is ready only signed in (`resolveHomeWorkspace`)
  const phone = useIsPhone();
  const today = useIstToday();
  const { scope: graphScope, guests, error: scopeError } = useGraphScope();
  const { rows } = useMyWorkspaces(); // `rows`: null until the roster is known
  // The roster this Home KNOWS: the shared read's, else the one `HomeScreen` read to resolve its workspace. The shared read is
  // null before it answers and after a refused refetch; a scope repaired against nothing falls to the default, so the six numbers would be asked for
  // the default scope and then again for the stored one (a blank between), or for a scope nobody picked after a transient refusal. The graph's own
  // refusal (`scopeError`) still shows in the graph's place.
  const settledRows = rows ?? roster;
  const workspaces = useMemo(() => (settledRows === null ? null : settledRows.filter((w) => !w.archived)), [settledRows]);
  const router = useRouter();
  const [chosen, setChosen] = useState<HomeScope | null>(null);
  const stored = useMemo(() => (workspaces === null ? null : readScope(workspaceId, workspaces)), [workspaces, workspaceId]);
  const scope = chosen ?? stored ?? defaultScope(workspaceId);
  const setScope = useCallback((next: HomeScope) => {
    setChosen(next);
    writeScope(next);
  }, []);
  const arg = useMemo(() => toScopeArg(scope), [scope]);
  const result = useHomeSummary(dataSource, arg);
  const numbers = useMemo(() => (result.summary === null ? null : toNumbersData(result.summary)), [result.summary]);
  const highlight = useHomeHighlight(numbers);
  const [tlNote, setTlNote] = useState('');
  // The last answer's window, so a failed reload keeps its label (planner ruling 2026-10-04 Q2).
  const [lastDueSoonDays, setLastDueSoonDays] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (numbers !== null) setLastDueSoonDays(numbers.dueSoonDays);
  }, [numbers]);
  useEffect(() => {
    onError(result.error);
  }, [onError, result.error]);
  useEffect(() => () => onError(null), [onError]);
  // The graph's pages, as `GraphPanel` opens them (C plan Task 9).
  const onOpen = (item: GraphItemView) => {
    if (item.kind === 'note') router.push(`/notes/${item.id}`);
    else if (item.kind === 'project' && item.workspaceId !== null) router.push(`/w/${item.workspaceId}/p/${item.id}`);
    else if (item.kind === 'workspace') router.push(`/w/${item.id}`);
  };
  // A Timeline bar opens its ticket's sheet on the project page (`?ticket=`); Home has no sheet of its own, so a tray row's Add dates / Add an
  // estimate opens the same sheet, where those fields are.
  const openTicket = (target: HomeTimelineTarget) => router.push(ticketSheetPath({ workspaceId: target.workspaceId, projectId: target.projectId }, target.ticketId));
  const firstWorkspace = scope.workspaceIds[0] ?? workspaceId;
  return (
    <>
      <HomeScopeBar workspaces={workspaces ?? []} scope={scope} onChange={setScope} />
      <HomeNumbers
        home={numbers}
        failed={!expired && result.error !== null && numbers === null}
        onRetry={result.reload}
        pressed={highlight.pressed}
        onToggle={highlight.toggle}
        dueSoonDays={lastDueSoonDays}
      />
      <SegmentedControl<HomeView>
        variant="radio"
        aria-label="Home views"
        value={scope.view}
        onChange={(view) => setScope({ ...scope, view })}
        options={[
          { value: 'knowledge', label: 'Knowledge' },
          { value: 'timeline', label: 'Timeline' },
        ]}
      />
      {scope.view === 'timeline' ? (
        <>
          <p className="gn-home__note" aria-live="polite">
            <span className="gn-home__note-text">{tlNote}</span>
          </p>
          <HomeTimelineLazy
            source={dataSource}
            scope={arg}
            summary={result.summary}
            pressed={highlight.pressed}
            dueSoonDays={numbers?.dueSoonDays ?? null}
            workspaces={workspaces ?? []}
            today={today}
            orientation={phone ? 'portrait' : 'landscape'}
            onNote={setTlNote}
            onOpenTicket={openTicket}
          />
        </>
      ) : scopeError !== null ? (
        <ShellRefusal what="Your workspaces" message={scopeError} />
      ) : graphScope === null ? (
        <HomeGraphPlaceholder />
      ) : (
        <HomeGraph
          key={scope.workspaceIds.join(',')}
          workspaceId={firstWorkspace}
          workspaceIds={scope.workspaceIds}
          start={scope.start}
          viewerId={viewerId}
          home={numbers}
          pressed={highlight.pressed}
          // Esc inside the graph: a lit number clears first and the view does nothing more; with none lit, the view's Back.
          onEscape={() => {
            if (highlight.pressed === null) return false;
            highlight.clear();
            return true;
          }}
          phone={phone}
          source={graph}
          scope={graphScope}
          onOpen={onOpen}
          canOpen={(item) => item.kind === 'note' || item.kind === 'project' || item.kind === 'workspace'}
          // Spec D §6: a concept picked on Home is the inspector the ticket and note hosts show (`GraphPanel`), guarded by
          // the role in the CONCEPT's workspace (planner ruling 2026-10-06 13:51 (B)(3), case 27.642).
          renderConceptPanel={(item, ctx) => {
            const conceptWorkspaceId = item.workspaceId ?? firstWorkspace;
            return <ConceptPanel item={item} workspaceId={conceptWorkspaceId} actorId={viewerId} readOnly={guests.has(conceptWorkspaceId)} refresh={ctx.refresh} />;
          }}
        />
      )}
    </>
  );
}
