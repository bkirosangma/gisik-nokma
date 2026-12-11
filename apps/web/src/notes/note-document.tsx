'use client';

import { useEffect, useMemo, useRef, useState, type ComponentProps, type RefObject } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { TicketEditorSlotProps } from '@gisik-nokma/editor';
import { ReadingProgress, extractReadingMeta, readingTimeMinutes, type ReadingMeta } from '@gisik-nokma/editor/reading';
import { TicketEditorSlot, exportMarkdown, prefetchEditor, uploadAttachmentHttp } from '../editor-slot.js';
import { GraphPanel } from '../knowledge-graph/graph-panel.js';
import { TicketGraphTab } from '../knowledge-graph/ticket-graph-tab.js';
import { TicketWorkflowTab } from '../workflow-graph/ticket-workflow-tab.js';
import { TicketTimelineTab } from '../timeline-graph/ticket-timeline-tab.js';
import { Button, Sheet } from '@gisik-nokma/ui';
import { kgNodeId } from '@gisik-nokma/knowledge-graph/ids';
import {
  DeleteDialog,
  TicketSheet,
  actorLabelFrom,
  UNKNOWN_PERSON,
  LinkedFromSection,
  ConceptsRow,
  classifyBatch,
  linkedFromHref,
  makeSubmittedFactory,
  mentionCandidatesOf,
  restoreSeeds,
  restoreUnreachableLine,
  unansweredLine,
  useLiveQuery,
  usePurgedPredicate,
  writeFailureCopy,
  type Actor,
  type DataSource,
  type RosterMember,
  type WorkspaceRef,
} from '@gisik-nokma/app-core';
import { docToPlainText, type NoteDetail, type NoteSummary } from '@gisik-nokma/domain';
import { useAppServices, useCurrentUser, useSessionStatus } from '../providers.js';
import { ShellRefusal } from '../shell-refusal.js';
import { peopleProps } from '../people-props.js';
import { mayChangeConcepts } from '../workspace-viewer.js';
import { buildProjectPageQueryTickets, buildWorkspaceQueryTickets, ticketRefHrefIn } from '../ticket-ref-callbacks.js';
import { DraftRestoreBanner } from './draft-restore-banner.js';
import { HistoryPanel } from './history-panel.js';
import { writeLastNote } from './last-note.js';
import { NoteByline } from './note-byline.js';
import { NoteComments } from './note-comments.js';
import { forgetNoteHome, rememberNoteHome, rememberedNoteHome } from './note-homes.js';
import { NoteDocumentSkeleton, NoteEditorBand } from './note-skeletons.js';
import { ticketChipClickHandler } from './ticket-chip-click.js';
import { NoteTitle } from './note-title.js';
import { useNoteAutosave } from './use-note-autosave.js';

/**
 * What a ticket the locator will not place is told — the same frozen
 * sentence `app/my-work/page.tsx` uses for its own
 * unplaceable tickets, and for the same reason: a 404 that could mean "gone"
 * or "not yours" must not guess which of the two it was.
 */
const NOT_PLACEABLE =
  'That ticket cannot be opened from here. The server will not place it for you, and this page will not guess whether it is gone or simply not yours.';

/**
 * What the locator said about the currently open ticket — keyed by the
 * ticket it answers for, exactly as `MyWorkBoard`'s own `Placement` is: the
 * page asks the server about SOME ticket and the answer arrives a render
 * later, so the key travels with the answer and every read of it goes
 * through `asked` below, which is `null` unless the answer is about the
 * ticket on screen.
 */
type Placement = { ticketId: string; projectId: string | null; notice: string | null };

/**
 * Notes just created on this page, read by the NEXT mount of that note and cleared by it (smoothness G-3, 25.348):
 * a new note opens straight in edit mode, every other note opens to READ. `NotesPage` marks the id before it
 * navigates, and `/notes/<id>` mounts `NoteDocument` afresh, so the signal must outlive the component that raised
 * it — a module-level set, the same device as `pendingLostAccessToast` in `notes-page.tsx`.
 */
const newNoteIds = new Set<string>();

/** The empty-list fallback for the roster, the names and the tree while their reads answer: one array for every render. */
const NONE: never[] = [];
export function markNoteAsNew(noteId: string): void {
  newNoteIds.add(noteId);
}

/**
 * "Linked from" on a note (Knowledge Graph spec B §3.1). Its own component, not a
 * query in `NoteDocumentBody`: the body learns the note's workspace only once the
 * note has loaded, and its early returns come before this mount, so a hook there
 * would have no workspace to ask with on the first render.
 */
function NoteLinkedFrom({
  dataSource,
  workspaceId,
  noteId,
  nameOf,
  onNavigate,
}: {
  dataSource: DataSource;
  workspaceId: string;
  noteId: string;
  nameOf: (userId: string) => string;
  onNavigate: (href: string) => void;
}) {
  const linkedFrom = useLiveQuery(dataSource, workspaceId, `${noteId}:linked-from`, () =>
    dataSource.query.getLinkedFrom(workspaceId, { kind: 'note', id: noteId }),
  );
  return (
    <LinkedFromSection
      page={linkedFrom}
      loadMore={(cursor) => dataSource.query.getLinkedFrom(workspaceId, { kind: 'note', id: noteId }, cursor)}
      hrefOf={(row) => linkedFromHref(row, ticketRefHrefIn(workspaceId))}
      nameOf={nameOf}
      onNavigate={onNavigate}
    />
  );
}

/**
 * The note itself (notes series Plan 5, spec §9.2, §9.6).
 *
 * ## Finding the workspace, and why this iterates
 *
 * The route is `/notes/<id>` and the URL does not carry a workspace, but every
 * note read takes one. Read rather than assumed: `online-data-source.ts:387`'s
 * `getNote` names its first parameter `_workspaceId` and ignores it — the route
 * it calls is `GET /v1/notes/<noteId>`, which learns the workspace from the
 * note's own row — while the REPLICA implementation filters by workspace, so
 * the parameter is load-bearing offline. **So: try each workspace until one
 * answers non-null — all of them at once, the first non-null in the
 * person's own order winning (smoothness T9, 25.151).** Online one read answers and the rest say `null`; offline
 * each is a local lookup; and the alternative (guessing `workspaces[0]`) would answer `null`
 * for a note in the second workspace and draw "no longer shared" for a note that
 * is right there.
 *
 * ## `canEdit` is the client's copy of §4.2, and the server is the door
 *
 * `isAuthor || isAdminReader || isOwner` (spec §9.6). It decides paint, not
 * permission: every write below goes through `dataSource.ingest` and
 * `checkNotePermission` refuses at the door regardless. A client that computed
 * this wrongly loses a control, not a boundary.
 *
 * ## The ticket sheet opens HERE, not on the project page (owner request, 2026-09-24)
 *
 * A ticket badge's plain click no longer navigates — it opens that ticket's
 * `TicketSheet` in place, over this page, through the SAME `?ticket=` shape
 * My work shipped first (`app/my-work/page.tsx`, plus `&ws=` there; the three decisions it makes are argued
 * in `test-cases/13-owner-requests-and-backlog.md`, "Opening a ticket from My Work opens the sheet THERE",
 * and this file inherits all three rather than re-arguing them). The open ticket's PROJECT comes from
 * `note.attachedTickets` when the ticket is one of this note's own — no
 * request — and from `TicketLocator` otherwise (a reload on a stale
 * `?ticket=` after a detach, or the sheet's own parent chip naming a ticket
 * this note is not attached to), exactly the fallback My Work's resolver
 * uses for its `contested` section. A ticket the locator will not place
 * draws the same frozen sentence My Work draws, for the same reason: a 404
 * that could mean "gone" or "not yours" must not guess which.
 */
function NoteDocumentBody({
  noteId,
  workspaces,
  editorRootRef,
  onHeadingsChange,
  onLostAccess,
}: {
  noteId: string;
  workspaces: WorkspaceRef[];
  /** Task 9: `NotesPage`'s TOC column needs the SAME scroll container `ReadingTOC` observes — supplied here rather than exposed via `forwardRef`, since nothing else needs imperative access to it. */
  editorRootRef?: RefObject<HTMLDivElement | null>;
  onHeadingsChange?: (headings: ReadingMeta['headings']) => void;
  /**
   * Spec §9.7: an open note whose live query answers `null` AFTER having
   * already answered non-null — not a note that was never readable, which
   * the existing inline "no longer shared" state below already covers.
   */
  onLostAccess?: () => void;
}) {
  const { dataSource, cache, ticketLocation, people } = useAppServices();
  const user = useCurrentUser();
  /**
   * `useSessionStatus`, not `useCurrentUser`, for the reason
   * `app/my-work/page.tsx`'s own mount states: this value
   * reaches a WRITE — `TicketSheet` builds submitted events from
   * `currentUserId`, and `useCurrentUser()` answers `null` both while the
   * session request is in flight and when nobody is signed in.
   */
  const session = useSessionStatus();
  const currentUserId = session.kind === 'signed-in' ? session.user.id : '';
  const router = useRouter();
  const searchParams = useSearchParams();
  // The editor is its own chunk (smoothness T10) and every note opens it, so start the fetch with the page, not when the editor's
  // gates (the note's own read, the purged-chip read) first let the slot render (25.166).
  useEffect(() => prefetchEditor(), []);

  // The workspace that holds this note. A note opened before on this device starts from the one that answered (`note-homes.ts`),
  // so a remount knows its cache key on the first render and paints the cached note at once; otherwise every workspace is asked.
  const [resolvedWorkspaceId, setResolvedWorkspaceId] = useState<string | null>(() => rememberedNoteHome(noteId));
  const [fanOut, setFanOut] = useState(() => rememberedNoteHome(noteId) === null);
  const [searched, setSearched] = useState(false);
  // The search could not tell "not found" from "could not ask": at least one workspace's read failed and none had the note.
  const [searchFailure, setSearchFailure] = useState<string | null>(null);
  // The note the search below FOUND, keyed by the live query it belongs to. The
  // search used to discard it, and the key change it caused reset the document
  // to null for one round trip — "That note is no longer shared with you." on
  // EVERY open (R7, case 18.460). Handed to `useLiveQuery` as its initial answer,
  // and — since smoothness T9 (25.151) — as the answer to the live query's FIRST read, so the found note is read once.
  const [found, setFound] = useState<{ key: string; data: NoteDetail } | null>(null);
  const seedRef = useRef<{ key: string; data: NoteDetail } | null>(null);

  const workspaceKey = workspaces.map((workspace) => workspace.id).join(',');
  // The IDS, held in a ref, are what the effect walks — NOT the `workspaces`
  // prop itself. A caller that passes a fresh array of the same workspaces on
  // every render (the page does, and so does every test) would otherwise restart
  // this read on every paint, resetting `searched` to false each time and
  // leaving the document stuck on its loading band forever. `workspaceKey` is the
  // dependency because it is the VALUE the read depends on, and a ref is how the
  // effect reads that value without listing the array.
  const workspacesRef = useRef(workspaces);
  workspacesRef.current = workspaces;
  useEffect(() => {
    if (!fanOut) return;
    let cancelled = false;
    setSearched(false);
    setSearchFailure(null);
    void (async () => {
      // EVERY workspace is asked at once (25.151); the first non-null in the person's own order wins. A workspace whose read
      // fails answers "not here" for this purpose, and is remembered: if nobody has the note, a failure means "could not ask",
      // which is not the sentence "no longer shared with you".
      const hits = await Promise.all(
        workspacesRef.current.map(async (workspace) => {
          try {
            return { workspace, hit: await dataSource.query.getNote(workspace.id, noteId), failure: null };
          } catch (cause: unknown) {
            return { workspace, hit: null, failure: cause instanceof Error ? cause.message : String(cause) };
          }
        }),
      );
      if (cancelled) return;
      const first = hits.find(({ hit }) => hit !== null);
      if (first !== undefined && first.hit !== null) {
        const seed = { key: `note:${first.workspace.id}:${noteId}`, data: first.hit };
        seedRef.current = seed;
        rememberNoteHome(noteId, first.workspace.id);
        setFound(seed);
        setResolvedWorkspaceId(first.workspace.id);
        setSearched(true);
        return;
      }
      setSearchFailure(hits.find(({ failure }) => failure !== null)?.failure ?? null);
      setResolvedWorkspaceId(null);
      setSearched(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [dataSource, noteId, workspaceKey, fanOut]);

  const readWorkspaceId = resolvedWorkspaceId ?? workspaces[0]?.id ?? '';
  const liveKey = `note:${resolvedWorkspaceId ?? ''}:${noteId}`;
  const live = useLiveQuery(
    dataSource,
    readWorkspaceId,
    // THE KEY CARRIES THE RESOLVED WORKSPACE, and it is not decoration.
    // `useLiveQuery` reloads on a KEY change and on stream frames, not on a
    // changed closure — so a key of `note:<id>` alone would run `load` once,
    // while the workspace was still unresolved, get `null`, and never ask
    // again: the document would sit on "no longer shared" for a note it had
    // just found. Measured, not reasoned about.
    liveKey,
    () => {
      if (resolvedWorkspaceId === null) return Promise.resolve<NoteDetail | null>(null);
      // The search's own answer is this key's first read (25.151); every later load (a stream frame, a write) asks.
      const seed = seedRef.current;
      if (seed !== null && seed.key === liveKey) {
        seedRef.current = null;
        return Promise.resolve<NoteDetail | null>(seed.data);
      }
      return dataSource.query.getNote(resolvedWorkspaceId, noteId);
    },
    { ...(found === null ? {} : { initial: found }), ...(resolvedWorkspaceId === null ? {} : { cacheKey: `note:${noteId}` }) },
  );
  // A workspace that was remembered and now answers nothing is not yet "no longer shared": the note may have another home. Ask all.
  useEffect(() => {
    if (fanOut || !live.settled || live.data !== null || live.error !== null) return;
    forgetNoteHome(noteId);
    setResolvedWorkspaceId(null);
    setFanOut(true);
  }, [fanOut, live.settled, live.data, live.error, noteId]);

  const note = live.data;
  const workspace = workspaces.find((candidate) => candidate.id === note?.workspaceId) ?? null;

  const openTicketId = searchParams.get('ticket');
  const [placement, setPlacement] = useState<Placement | null>(null);

  /**
   * THE OPEN TICKET'S PROJECT, off this note's own attached tickets — no
   * request, since `note.attachedTickets` already carries `projectId`
   * (Plan 6 of 7, spec §10 Task 3; see `NoteByline`'s own docblock). A MISS
   * answers `null`, never a fallback project: only the locator below is
   * licence to ask the server, and a project read off a different ticket
   * would be the wrong-project answer one row over.
   */
  const attachedTicketProjectId =
    note?.attachedTickets.find((ticket) => ticket.ticketId === openTicketId)?.projectId ?? null;
  /** The locator's answer, but only when it is about the ticket on screen. */
  const asked = placement !== null && placement.ticketId === openTicketId ? placement : null;
  const openTicketProjectId = attachedTicketProjectId ?? asked?.projectId ?? null;
  const openNotice = asked?.notice ?? null;

  /**
   * ASK THE SERVER ONLY WHEN THIS NOTE CANNOT ANSWER — and only once per
   * ticket. `asked` is what stops a re-render turning one click into a
   * stream of requests; a ticket this note attaches needs no request at all
   * (`attachedTicketProjectId`), so the locator is asked only for a ticket
   * this note does not carry — a stale `?ticket=` after a detach, or the
   * mounted sheet's own parent chip naming a ticket outside this note.
   */
  useEffect(() => {
    if (openTicketId === null || note === null) return;
    if (attachedTicketProjectId !== null) return;
    if (asked !== null) return;
    const workspaceId = note.workspaceId;
    let cancelled = false;
    void ticketLocation.locate(workspaceId, openTicketId).then(
      (located) => {
        if (cancelled) return;
        setPlacement(
          located === null
            ? { ticketId: openTicketId, projectId: null, notice: NOT_PLACEABLE }
            : { ticketId: openTicketId, projectId: located.projectId, notice: null },
        );
      },
      (cause: unknown) => {
        if (cancelled) return;
        setPlacement({
          ticketId: openTicketId,
          projectId: null,
          notice: `That ticket could not be opened: ${cause instanceof Error ? cause.message : String(cause)}`,
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [asked, attachedTicketProjectId, note, openTicketId, ticketLocation]);

  /**
   * THE OPEN TICKET'S FILES — the read behind `TicketSheet`'s `attachments`
   * prop, keyed on the ticket id so swapping to a second ticket refetches
   * rather than showing the first one's files under the new heading (the
   * same key My Work's own mount uses, for the same reason).
   */
  const openTicketAttachments = useLiveQuery(
    dataSource,
    resolvedWorkspaceId ?? workspaces[0]?.id ?? '',
    `${openTicketId ?? 'none'}:attachments`,
    async () =>
      openTicketId === null || note === null
        ? []
        : dataSource.query.getTicketAttachments(note.workspaceId, openTicketId),
  );

  /**
   * THE ONE DOOR EVERY BADGE AND THE MOUNTED SHEET'S OWN PARENT CHIP GO
   * THROUGH. It sets the param and nothing else — which project the ticket
   * is in is answered above. `{ scroll: false }` for the reason the project
   * page and My Work both record: the sheet is a query on the page under the
   * reader, so a navigation that stays on it must not move it.
   */
  const openTicket = (ticketId: string) => {
    router.push(`/notes/${noteId}?ticket=${ticketId}`, { scroll: false });
  };

  /**
   * Every badge's own DOM node, by ticket id — `NoteByline`'s `onBadgeRef`
   * populates it. This is what makes "focus returns to the badge on close"
   * (owner request, 2026-09-24) a fact this page controls, rather than a bet
   * on a third-party `FocusScope`'s own restore surviving the SHEET's full
   * unmount (this page's own conditional render, not an internal open flag
   * `Sheet` keeps toggled) — measured to not reach the badge reliably.
   */
  const badgeRefs = useRef(new Map<string, HTMLSpanElement>());

  /** Closing is the same navigation with the param gone. */
  const closeTicket = () => {
    router.push(`/notes/${noteId}`, { scroll: false });
  };

  /**
   * THE REFOCUS ITSELF — deliberately NOT inline in `closeTicket` above.
   * `Sheet`'s `FocusScope` uses `contain`, which redirects any focus attempt
   * OUTSIDE the scope back into it for as long as the scope is still
   * mounted — measured: an inline `.focus()` called from the Close button's
   * own click handler loses to it every time, because the sheet has not
   * unmounted yet at that point (`router.push` is async in the real app, and
   * this page's own render has not dropped `openTicketId` yet either). This
   * effect instead fires the render AFTER `openTicketId` actually becomes
   * `null` — by which point `TicketSheet` (and its `FocusScope`) is gone
   * from the tree — and reads the ticket id from a ref because the id
   * itself, and therefore the lookup key, is what just disappeared.
   */
  const lastOpenTicketIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (openTicketId === null && lastOpenTicketIdRef.current !== null) {
      badgeRefs.current.get(lastOpenTicketIdRef.current)?.querySelector('a')?.focus();
    }
    lastOpenTicketIdRef.current = openTicketId;
  }, [openTicketId]);

  /**
   * Whether THIS `noteId` has ever answered non-null, reset per note. Without
   * it, a `null` on the very FIRST answer (a stale link, a note that was
   * never shared) would ALSO fire `onLostAccess` — the wrong copy for that
   * case, which the inline "no longer shared" state below already draws.
   * `onLostAccess` is for a note that WAS open and then stopped being
   * readable — a purge, a scope change — which only a note this ref has
   * already seen non-null can mean.
   */
  const everLoadedRef = useRef(false);
  useEffect(() => {
    everLoadedRef.current = false;
  }, [noteId]);
  useEffect(() => {
    if (note !== null) {
      everLoadedRef.current = true;
      return;
    }
    if (!live.settled || !everLoadedRef.current) return;
    onLostAccess?.();
  }, [note, live.settled, onLostAccess]);

  // The roster, the names-only read and the note list ride the read cache, so a remount paints them at once (25.152). Held
  // by the workspace the note resolved to; with none yet they ask nothing.
  const membersRead = useLiveQuery<RosterMember[]>(
    dataSource,
    readWorkspaceId,
    `note-members:${resolvedWorkspaceId ?? ''}`,
    async () => (resolvedWorkspaceId === null ? [] : dataSource.query.getMembers(resolvedWorkspaceId).catch(() => [])),
    resolvedWorkspaceId === null ? {} : { cacheKey: 'note-members' },
  );
  const members: RosterMember[] = membersRead.data ?? NONE;

  /**
   * The names-only read, for the people the roster omits — a guest author, for a
   * member's roster. Kept apart from `members` on purpose: `members` feeds the
   * scope picker and the mention list, which must not offer a guest; this feeds
   * labels only (`actorLabelFrom`). A refusal is an empty list.
   */
  const actorNamesRead = useLiveQuery<Actor[]>(
    dataSource,
    readWorkspaceId,
    `note-actor-names:${resolvedWorkspaceId ?? ''}`,
    async () => (resolvedWorkspaceId === null ? [] : dataSource.query.getActorNames(resolvedWorkspaceId).catch(() => [])),
    resolvedWorkspaceId === null ? {} : { cacheKey: 'note-actor-names' },
  );
  const actorNames: Actor[] = actorNamesRead.data ?? NONE;

  /**
   * The document as the editor last reported it. `onDraft` fires on every
   * change in note mode, and this is what "Copy as Markdown" and the reading
   * time read — WITHOUT it they would serialise the body the note was LOADED
   * with, which is the note as it was, not as it is.
   */
  // A REF, not state (smoothness T9, 25.160): every keystroke reports a draft, and a state write here re-rendered the byline,
  // the comments and the History panel for a value only a click reads (Copy as Markdown). The reading time and the
  // headings follow the DOM through the observer below, so no draft state is needed to refresh them either.
  const draftRef = useRef<unknown>(null);
  const ownEditorRoot = useRef<HTMLDivElement | null>(null);
  const editorRoot = editorRootRef ?? ownEditorRoot;
  const [wordCount, setWordCount] = useState(0);

  /**
   * Imperative access to the live Tiptap instance (owner, 2026-09-23: the
   * page should "feel like its a note" — the editor field's own
   * `min-height` (`globals.css`, 23.162) makes the area tall, and this is what a click
   * on the wrapper's own padding does). Threaded through `TicketEditorSlot`'s existing `editorRef`
   * prop rather than a new one, so the twin-contract tests
   * (`ticket-editor-slot.test.tsx`) see no new surface.
   */
  const editorInstanceRef = useRef<NonNullable<TicketEditorSlotProps['editorRef']>['current']>(null);

  // The reading time AND the TOC's headings come off the RENDERED node
  // (`extractReadingMeta` reads a DOM element), so both are recomputed after
  // each paint that changed it (the observer below). The headings are reported UP to
  // `NotesPage` — its `<aside>` column is a sibling of this component, not a
  // descendant, so it cannot read this ref itself.
  //
  // A read-only editor never emits a draft, and a browser paints the editor a frame after this effect first ran,
  // so the root is also watched: whatever the editor draws (or redraws) afterwards is read again, once per frame,
  // and reported only when the headings actually differ (stamping ids is an attribute write, which is not observed).
  useEffect(() => {
    const root = editorRoot.current;
    if (root === null) return;
    let reported = '';
    const read = (): void => {
      const meta = extractReadingMeta(root);
      setWordCount(meta.wordCount);
      const key = JSON.stringify(meta.headings);
      if (key === reported) return;
      reported = key;
      onHeadingsChange?.(meta.headings);
    };
    read();
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [note?.noteId, editorRoot, onHeadingsChange]);

  // A link to a heading (`/notes/<id>#slug`, copied from the heading's button or
  // typed by hand) arrives at a page whose headings do not exist yet: the note
  // loads, then the editor mounts, then the ids are stamped. So the browser's
  // own jump-to-fragment finds nothing, and this waits for the target — once
  // per note, so a reader who has scrolled away is not pulled back by a later
  // re-render.
  useEffect(() => {
    if (note?.noteId === undefined) return;
    const raw = window.location.hash.slice(1);
    if (raw === '') return;
    const root = editorRoot.current;
    if (root === null) return;
    let id = raw;
    try {
      id = decodeURIComponent(raw);
    } catch {
      // a malformed escape: use it as typed
    }
    const find = (): Element | null => root.querySelector(`#${CSS.escape(id)}`);
    const reveal = (target: Element): void => target.scrollIntoView?.({ block: 'start' });
    const now = find();
    if (now !== null) {
      reveal(now);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new MutationObserver(() => {
      const target = find();
      if (target === null) return;
      observer.disconnect();
      if (timer !== null) clearTimeout(timer);
      reveal(target);
    });
    observer.observe(root, { childList: true, subtree: true });
    // Give up after a while: a fragment naming no heading must not watch forever.
    timer = setTimeout(() => observer.disconnect(), 5000);
    return () => {
      observer.disconnect();
      if (timer !== null) clearTimeout(timer);
    };
    // Once per note: `note` itself changes on every autosave and live update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.noteId, editorRoot]);

  /** The loaded list for `queryNotes` and `resolveNoteTitle`: the tree's own read and cache key, so a remount shares it. */
  const treeNotesRead = useLiveQuery<NoteSummary[]>(
    dataSource,
    readWorkspaceId,
    `note-tree:${resolvedWorkspaceId ?? ''}`,
    async () => (resolvedWorkspaceId === null ? [] : dataSource.query.getNotes(resolvedWorkspaceId).catch(() => [])),
    resolvedWorkspaceId === null ? {} : { cacheKey: 'notes' },
  );
  const treeNotes: NoteSummary[] = treeNotesRead.data ?? NONE;

  const canEdit =
    note !== null &&
    user !== null &&
    (note.authorId === user.id || workspace?.role === 'owner' || workspace?.role === 'admin');
  /**
   * A deleted note is read-only for EVERYONE, including its own author,
   * until Restore brings it back — editing a note that is not there is not a
   * state this page draws. `canEdit` itself stays the "may this person act
   * on this note at all" fact (the banner's own Restore button reads it
   * directly), and this is the narrower "may they type right now" fact the
   * editor/title/byline read instead.
   */
  const canEditNow = canEdit && note?.deleted !== true;

  async function write(eventType: string, payload: Record<string, unknown>): Promise<boolean> {
    if (user === null || note === null) return false;
    const make = makeSubmittedFactory({ actorId: user.id, origin: 'web' });
    const event = make({
      workspaceId: note.workspaceId,
      entity: { kind: 'note', id: note.noteId },
      type: eventType,
      payload,
    });
    const results = await dataSource.ingest([event]);
    if (results[0]?.status === 'committed') {
      live.reload();
      return true;
    }
    return false;
  }

  /**
   * The deleted banner's Restore (trash Plan 4 Task 6). Not `write`: that
   * returns `false` on any refusal and shows nothing, and once this page can
   * mark a note, Restore is refused for a marked one (`UNMARK_FIRST_REASON`) —
   * the button would silently do nothing. So it goes through `restoreSeeds`
   * (unmark first after a permanent delete made HERE) and shows the reason.
   */
  async function restoreNote(): Promise<void> {
    if (user === null || note === null) return;
    const make = makeSubmittedFactory({ actorId: user.id, origin: 'web' });
    const seeds = restoreSeeds({ kind: 'note', workspaceId: note.workspaceId, entityId: note.noteId }, markedHere);
    try {
      const results = await dataSource.ingest(seeds.map(make));
      const outcome = classifyBatch(results, seeds.length);
      if (outcome.status === 'committed') {
        setMarkedHere(false);
        setRestoreRefusal(null);
        live.reload();
        setEditorGeneration((generation) => generation + 1);
        return;
      }
      if (outcome.status === 'partly') {
        // One of the pair landed: the unmark (still deleted, no longer
        // marked). Re-read, and say what was refused.
        setMarkedHere(false);
        live.reload();
      }
      setRestoreRefusal(
        outcome.status === 'unanswered' ? unansweredLine(outcome.answered, seeds.length) : outcome.reason,
      );
    } catch (cause) {
      setRestoreRefusal(writeFailureCopy(cause, restoreUnreachableLine));
    }
  }

  /** Any author's name from the roster, then the names-only read — History rows and comments name whoever wrote them, not just the note's own author. */
  const nameOf = useMemo(
    () => (authorId: string) => actorLabelFrom(authorId, members, actorNames) ?? UNKNOWN_PERSON,
    [members, actorNames],
  );

  const authorName = useMemo(() => (note === null ? '' : nameOf(note.authorId)), [note, nameOf]);

  const [historyOpen, setHistoryOpen] = useState(false);
  /** Spec C §1: the note's Knowledge Graph panel, a byline action like History. Closed, the graph is not mounted. */
  const [graphOpen, setGraphOpen] = useState(false);
  /**
   * Bumped on any write whose effect a mounted `NoteEditorPane` cannot pick
   * up from a changed PROP alone, and folded into the pane's `key` below —
   * neither write changes `noteId`, so without this the pane would not
   * remount:
   *
   * - a History **Restore** (`note.body_set`): `useNoteAutosave`'s
   *   lazy-state `initialDoc` (see its own docblock) and `TicketEditor`'s
   *   one-time `useEditor` mount would both keep showing the PRE-restore
   *   body forever — `live.reload()` updates the `note` PROP, but nothing
   *   downstream of the pane's own mount ever reads a prop change again.
   *   Found by an advisor review, not by 18.212 (`HistoryPanel`'s own
   *   case), which only proves `onRestore` is called with the right bytes —
   *   never that they reach the screen.
   * - the deleted banner's **Restore** (`note.restored`): `TicketEditor`'s
   *   own docblock states `editable` is read ONCE, at mount, exactly like
   *   `content` — *"a host that needs it to change must remount"* — so
   *   flipping `note.deleted` back to `false` would leave the editor
   *   read-only until the person reloaded the page, without this.
   */
  const [editorGeneration, setEditorGeneration] = useState(0);
  /** The delete dialog's open state (trash Plan 4, D2). */
  const [deleting, setDeleting] = useState(false);
  /**
   * True after a PERMANENT delete made on this page, so the banner's Restore
   * unmarks before it restores (the server refuses a restore while marked).
   * `NoteDetail` carries no mark, so a mark made elsewhere is not known here —
   * that Restore is refused with the server's reason, shown in the banner, and
   * Deleted items on the Account page is where it can be unmarked.
   */
  const [markedHere, setMarkedHere] = useState(false);
  const [restoreRefusal, setRestoreRefusal] = useState<string | null>(null);
  /** The Concepts row's refused write (KG-D Task 9), in the page's one server-refusal shape. */
  const [conceptRefusal, setConceptRefusal] = useState<string | null>(null);

  /**
   * READ or EDIT (smoothness G-3, 25.340–25.349). An existing note opens to read: the rendered document, no
   * toolbar, no caret. "Edit" switches to the editor and "Done" back. The mode lives here, one per note
   * (`NoteDocument` is keyed by the note), and starts as `edit` only for a note this page just created.
   * `editing` is the narrower fact the pane, the title and the Edit button read: allowed AND asked for.
   */
  const [mode, setMode] = useState<'read' | 'edit'>(() => (newNoteIds.has(noteId) ? 'edit' : 'read'));
  useEffect(() => {
    newNoteIds.delete(noteId);
  }, [noteId]);
  const editing = canEditNow && mode === 'edit';

  // Remember the note for this device whenever it is open, reading or editing (G-3 addendum, 25.350). A deleted
  // note is not remembered: re-entering the Notes area must not land a reader on a Restore banner.
  const rememberUserId = user?.id ?? null;
  const rememberWorkspaceId = note?.workspaceId ?? null;
  const rememberNoteId = note?.noteId ?? null;
  const rememberDeleted = note?.deleted === true;
  useEffect(() => {
    if (rememberUserId === null || rememberWorkspaceId === null || rememberNoteId === null || rememberDeleted) return;
    writeLastNote(rememberUserId, rememberWorkspaceId, rememberNoteId);
  }, [rememberUserId, rememberWorkspaceId, rememberNoteId, rememberDeleted]);

  if (note === null) {
    if (searched && searchFailure !== null) return <ShellRefusal what="This note" message={searchFailure} />;
    if (!searched && live.error !== null) return <ShellRefusal what="This note" message={live.error} />;
    // The wait is the document's own box (25.152), not a sentence: the editor's band is reserved from the first frame.
    if (!searched) return <NoteDocumentSkeleton />;
    return (
      <p className="gn-notes__hint" data-testid="note-document-missing">
        That note is no longer shared with you.
      </p>
    );
  }

  /**
   * The MIDDLE crumb, and why it can legitimately be absent (owner report,
   * 2026-09-24: a note's breadcrumb showed "Convenience Corner /  /
   * Furniture" — an empty segment with its own separator either side).
   *
   * `homeProjectId` is a plain `string`, and `''` is not a bug in it: a
   * WORKSPACE-scoped note (`CreateNoteDialog`'s own default home,
   * `{ projectId: '' }`) has no project, ever — `note-state.ts` refuses an
   * EMPTY `homeProjectId` only for `scope.mode === 'project'`, which is the
   * domain's own confirmation that the workspace level is real and not an
   * oversight. `.find()` over `''` naturally finds nothing, so this was
   * ALWAYS `undefined` for such a note; the defect was `?? ''` painting
   * over that with an EMPTY STRING instead of leaving the crumb unrendered,
   * and the OLD JSX always rendering the `<li>` regardless. (The planner's
   * own alternate guess — a reserved `parent_note_id` column — does not
   * exist anywhere in this codebase; ruled out, not merely unmentioned.)
   */
  const homeProjectName =
    workspace?.projects.find((project) => project.id === note.homeProjectId)?.name ?? null;

  return (
    <div className="gn-note-document" data-testid="note-document" onClick={ticketChipClickHandler(openTicket)}>
      {/* An absent level renders NO `<li>` at all, not an empty one — the
          stylesheet's own separator rule (`.gn-breadcrumb__item +
          .gn-breadcrumb__item::before`) draws `/` only BETWEEN two
          rendered siblings, so omitting the `<li>` is what removes its
          separator too, with no second rule needed. */}
      <div className="gn-note-document__head">
        <nav aria-label="Breadcrumb" className="gn-breadcrumb">
          <ol className="gn-breadcrumb__list">
            {workspace !== null && workspace.name !== '' ? (
              <li className="gn-breadcrumb__item">{workspace.name}</li>
            ) : null}
            {homeProjectName !== null ? <li className="gn-breadcrumb__item">{homeProjectName}</li> : null}
            <li className="gn-breadcrumb__item gn-breadcrumb__item--current">{note.title}</li>
          </ol>
        </nav>
        {/* Top right of the header, at every width (owner ruling (a): "All screens, Edit button"). Absent for a
            person who may not edit (`canEditNow` is the editor's own permission) and for a deleted note. */}
        {canEditNow ? (
          editing ? (
            <Button className="gn-note-document__mode" data-testid="note-done" onClick={() => setMode('read')}>
              Done
            </Button>
          ) : (
            <Button
              className="gn-note-document__mode"
              data-testid="note-edit"
              aria-label="Edit note"
              onClick={() => setMode('edit')}
            >
              Edit
            </Button>
          )
        ) : null}
      </div>

      <NoteTitle
        title={note.title}
        canEdit={editing}
        onRename={(next) => void write('note.renamed', { title: next })}
      />

      <NoteByline
        note={note}
        workspace={workspace ?? { id: note.workspaceId, name: '', prefix: '', role: 'member', archived: false, memberCount: null, nameRestrictedProjectCount: 0, projects: [] }}
        members={members}
        authorName={authorName}
        editedLabel={editedLabel(note.updatedAt)}
        canEdit={canEditNow}
        onScopeChanged={() => live.reload()}
        onDetach={(ticketId) => void write('note.detached', { ticketId })}
        onOpenTicket={openTicket}
        onBadgeRef={(ticketId, element) => {
          if (element === null) badgeRefs.current.delete(ticketId);
          else badgeRefs.current.set(ticketId, element);
        }}
        readingLabel={readingLabel(wordCount)}
        onCopyMarkdown={() => {
          // Written in the click's own task when the editor chunk is already in memory (Safari ties the clipboard to the gesture).
          const markdown = exportMarkdown(draftRef.current ?? note.body);
          if (typeof markdown === 'string') void navigator.clipboard.writeText(markdown);
          else void markdown.then((text) => navigator.clipboard.writeText(text));
        }}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenGraph={() => setGraphOpen(true)}
        {...(canEditNow ? { onDelete: () => setDeleting(true) } : {})}
      />

      {/* Knowledge Graph spec D §6 (KG-D Task 9): the note's concepts, directly under the byline on every width. Removing
          is a member's (spec D §3.3), not only the author's, so it is the workspace role that withholds it, never
          `canEdit`; a concept's name opens this note's Knowledge Graph, where the concept sits on the first ring. */}
      {user === null ? null : (
        <ConceptsRow
          workspaceId={note.workspaceId}
          item={{ kind: 'note', id: note.noteId }}
          dataSource={dataSource}
          make={makeSubmittedFactory({ actorId: user.id, origin: 'web' })}
          onRefusal={(r) => setConceptRefusal(r.reason)}
          readOnly={!mayChangeConcepts(workspace?.role)}
          onOpenConcept={() => setGraphOpen(true)}
        />
      )}
      {conceptRefusal === null ? null : (
        <p role="alert" className="gn-refusal gn-refusal--server">
          {conceptRefusal}
        </p>
      )}

      {note.deleted ? (
        <div className="gn-notes__deleted-banner" role="status" data-testid="note-deleted-banner">
          <p>This note was deleted</p>
          {canEdit ? (
            <Button onClick={() => void restoreNote()}>Restore</Button>
          ) : (
            <Button variant="ghost" onClick={() => router.push('/notes')}>
              Back
            </Button>
          )}
          {restoreRefusal !== null ? (
            <p role="alert" className="gn-refusal gn-refusal--server">
              {restoreRefusal}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* `onClick` only when the click LANDS ON THIS DIV — a click inside the
          editor's own content has `event.target` somewhere in `.ProseMirror`
          or the toolbar, never this element, so ProseMirror's own
          click-to-position-caret is untouched; what this catches is the
          padded empty space the `min-height` rule adds below short text. */}
      {/* No read/edit toggle here, so the note page IS the reading surface
          and every viewer gets the bar (the KB source mounts it in read mode
          only). Bound to the same element as the table of contents; it works
          out for itself that the WINDOW scrolls (`findScroller`). */}
      <ReadingProgress scrollContainerRef={editorRoot} resetKey={note.noteId} />
      <div
        className="gn-notes__editor"
        ref={editorRoot}
        data-testid="note-editor"
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          editorInstanceRef.current?.commands.focus('end');
        }}
      >
        {/* The editor reads its body ONCE, at mount (`TicketEditor`, `useNoteAutosave`), so it must not mount over the
            CACHED note (25.152, 25.162): the byline, title and breadcrumb paint from the cache at once, and the editor's band is
            held until this mount's own read has answered, so the body it opens with is not a minute-old one. */}
        {live.hasAnswered ? (
          <NoteEditorPane
            key={`${note.noteId}:${editorGeneration}:${editing ? 'edit' : 'read'}`}
            note={note}
            treeNotes={treeNotes}
            canEdit={canEditNow}
            editing={editing}
            dataSource={dataSource}
            userId={user?.id ?? ''}
            onDraftChange={(doc) => {
              draftRef.current = doc;
            }}
            onNavigateNote={(id) => router.push(`/notes/${id}`)}
            editorRef={editorInstanceRef}
            members={members}
            onDraftDiscarded={() => setEditorGeneration((generation) => generation + 1)}
          />
        ) : (
          <NoteEditorBand label="Loading the editor" readOnly={!editing} />
        )}
      </div>

      {/* "Linked from" (Knowledge Graph spec B §3.1): in the document flow, desktop and phone.
          The page's only side column is the `On this page` TOC (notes-page.tsx), empty on a phone;
          spec C's tabbed side panel is where this moves. */}
      <NoteLinkedFrom
        dataSource={dataSource}
        workspaceId={note.workspaceId}
        noteId={note.noteId}
        nameOf={nameOf}
        onNavigate={(href) => router.push(href)}
      />

      <NoteComments
        workspaceId={note.workspaceId}
        noteId={note.noteId}
        nameOf={nameOf}
        canComment
        canModerate={workspace?.role === 'owner' || workspace?.role === 'admin'}
        notes={treeNotes}
        members={members}
      />

      <HistoryPanel
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        workspaceId={note.workspaceId}
        noteId={note.noteId}
        canEdit={canEdit}
        nameOf={nameOf}
        onRestore={(body) => {
          void write('note.body_set', { body }).then((wrote) => {
            if (wrote) {
              setHistoryOpen(false);
              setEditorGeneration((generation) => generation + 1);
            }
          });
        }}
      />

      {/* The note's Knowledge Graph (spec C §1). The note has no tabbed side panel, so it is built as History is: a byline
          action that opens a Sheet. `Sheet` renders nothing while closed (`packages/ui/src/components/sheet.tsx:117`), so
          the graph mounts when it opens and unmounts when it closes: closed, it costs nothing. A ticket opened from it
          closes the Sheet and opens on this page, as every badge does. */}
      <Sheet open={graphOpen} title="Knowledge Graph" onClose={() => setGraphOpen(false)}>
        <GraphPanel
          centre={kgNodeId('note', note.noteId)}
          workspaceId={note.workspaceId}
          onOpenTicket={(id) => {
            setGraphOpen(false);
            openTicket(id);
          }}
        />
      </Sheet>

      {/* A ticket the locator will not place mounts no sheet at all and
          leaves this sentence in its place — the same arm My Work draws for
          its own `contested` section. */}
      {openNotice !== null ? (
        <p role="alert" className="gn-notes__refusal">
          {openNotice}
        </p>
      ) : null}

      {/*
        THE TICKET SHEET, ON THE PAGE THE CLICK HAPPENED ON.

        Gated on the param, on the ticket having a project, and on the
        session — the third for the reason `app/my-work/page.tsx`'s own
        mount states: a sheet that would write with an ended
        session is a refusal the reader has to read twice.
      */}
      {openTicketId !== null && openTicketProjectId !== null && session.kind === 'signed-in' ? (
        <TicketSheet
          {...peopleProps(people, note.workspaceId)}
          dataSource={dataSource}
          cache={cache}
          workspaceId={note.workspaceId}
          ticketId={openTicketId}
          currentUserId={currentUserId}
          canModerateComments={workspace?.role === 'owner' || workspace?.role === 'admin'}
          canChangeConcepts={mayChangeConcepts(workspace?.role)}
          attachments={openTicketAttachments.data ?? undefined}
          attachmentsUnavailable={openTicketAttachments.error ?? undefined}
          onClose={closeTicket}
          editorSlot={TicketEditorSlot}
          // spec C §1: the fourth tab
          knowledgeGraphSlot={TicketGraphTab}
          // Workflow graph, Part 3: the Graph tab's Workflow view
          workflowGraphSlot={TicketWorkflowTab}
          timelineGraphSlot={TicketTimelineTab}
          queryTickets={buildProjectPageQueryTickets(dataSource, note.workspaceId, openTicketProjectId)}
          resolveTicketHref={ticketRefHrefIn(note.workspaceId)}
          workspaceName={workspace?.name ?? null}
          projectName={workspace?.projects.find((project) => project.id === openTicketProjectId)?.name ?? null}
          workspaceHref={`/w/${note.workspaceId}`}
          projectHref={`/w/${note.workspaceId}/p/${openTicketProjectId}`}
          onNavigate={(href) => router.push(href, { scroll: true })}
          uploadEvidence={(file: File) => uploadAttachmentHttp(file, openTicketId)}
          uploadAttachment={(file: File) => uploadAttachmentHttp(file, openTicketId)}
          /*
            THE PARENT CHIP'S DOOR, and it is this page's own `openTicket` —
            the same door every badge already uses, so a parent chip inside
            this mounted sheet swaps `?ticket=` in place too, placed by
            `attachedTicketProjectId` when the parent happens to be attached
            to this note and by the locator effect above otherwise.
          */
          onOpenTicket={openTicket}
          /*
            THE SOFT DELETE. A deleted ticket stays attached — Features.md
            §15 records that deleting a job does not detach it — so nothing
            here removes the badge; reloading is only for whatever ELSE the
            delete may have changed about this note's own reach (a `Same as
            the ticket` scope tied to the now-deleted job).
          */
          onDeleted={() => live.reload()}
        />
      ) : null}

      {user !== null ? (
        <DeleteDialog
          open={deleting}
          kind="note"
          name={note.title}
          workspaceId={note.workspaceId}
          entityId={note.noteId}
          dataSource={dataSource}
          make={makeSubmittedFactory({ actorId: user.id, origin: 'web' })}
          onCancel={() => setDeleting(false)}
          onDeleted={({ permanent }) => {
            setDeleting(false);
            setMarkedHere(permanent);
            setRestoreRefusal(null);
            // The deleted banner reads \`note.deleted\`; \`TicketEditor\` reads
            // \`editable\` once at mount, so the pane is remounted too (the
            // same reason the banner's Restore bumps it).
            live.reload();
            setEditorGeneration((generation) => generation + 1);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * `NoteDocumentBody` keyed by the note. Its Delete dialog, its
 * "deleted here on purpose" memory and a refused Restore's sentence belong to
 * ONE note; a route change to another note (browser Back included) must not
 * carry them over — the dialog would delete the new note, and a Restore would
 * send an unmark the new note was never given.
 */
export function NoteDocument(props: ComponentProps<typeof NoteDocumentBody>) {
  return <NoteDocumentBody key={props.noteId} {...props} />;
}

/**
 * The editor mount, and the ONLY thing `useNoteAutosave` is ever called
 * from — `NoteDocument` renders this keyed by `note.noteId`, so a different
 * note REMOUNTS this component rather than handing the hook a new `note`
 * prop on an existing instance. That remount is what makes the hook's own
 * lazy-state draft recovery run with the right note already in hand (see its
 * docblock), and its unmount is spec §9.4's "flush on route change".
 */
function NoteEditorPane({
  note,
  treeNotes,
  canEdit,
  editing,
  dataSource,
  userId,
  onDraftChange,
  onNavigateNote,
  editorRef,
  members,
  onDraftDiscarded,
}: {
  note: NoteDetail;
  treeNotes: NoteSummary[];
  canEdit: boolean;
  /**
   * May the person type right now: `canEdit` AND the page is in edit mode. `canEdit` alone keeps deciding who
   * sees the recovered-draft banner (a draft is theirs to keep or discard in either mode); `editing` decides
   * only what the editor does. The pane is remounted when it flips — `TicketEditor` reads `editable` once.
   */
  editing: boolean;
  dataSource: DataSource;
  userId: string;
  onDraftChange: (doc: unknown) => void;
  onNavigateNote: (id: string) => void;
  editorRef: TicketEditorSlotProps['editorRef'];
  /**
   * The workspace roster `NoteDocument` already loads for the byline — the
   * `@` picker's people (`mentionCandidatesOf`, the SAME source the ticket
   * sheet's editors use). Read through a closure at query time, and
   * `TicketEditor` threads `queryUsers` through a props ref, so a roster that
   * arrives after the editor mounted is still what the picker searches.
   */
  members: RosterMember[];
  /** The banner's Discard: the parent remounts this pane, which then recovers nothing and mounts with the server's body. */
  onDraftDiscarded: () => void;
}) {
  const autosave = useNoteAutosave({
    dataSource,
    userId,
    workspaceId: note.workspaceId,
    noteId: note.noteId,
    note,
  });

  // Seeds the PARENT's `draft` (Copy as Markdown, reading time) with a
  // recovered draft, once — without it, opening a note with an unsaved draft
  // would copy and measure the SERVER'S body until the person typed a single
  // character. One render behind `initialDoc` itself: acceptable here, unlike
  // the editor's own content, because nothing renders `draft` before an
  // effect gets a turn to run.
  useEffect(() => {
    onDraftChange(autosave.initialDoc);
    // Runs once, at mount — this component is remounted per note (see the
    // docblock above), so there is no later `note` to reseed from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep only hides the banner; the draft stays live and saves as any edit.
  const [bannerKept, setBannerKept] = useState(false);

  // Trash Plan 3 (D7): chips in the stored body that point at erased items. The
  // editor mounts on `ready` — a node view is built once, and the autosave must
  // never see a remount mid-edit, so the wait happens before the first draw.
  const purged = usePurgedPredicate(dataSource.query, [autosave.initialDoc]);

  return (
    <>
      {autosave.restoredAt !== null && !bannerKept && canEdit ? (
        <DraftRestoreBanner
          savedAt={autosave.restoredAt}
          onKeep={() => setBannerKept(true)}
          onDiscard={() => {
            autosave.discardDraft();
            onDraftDiscarded();
          }}
        />
      ) : null}
      {purged.ready ? (
      <TicketEditorSlot
        mode="note"
        doc={autosave.initialDoc}
        readOnly={!editing}
        workspaceId={note.workspaceId}
        ticketId=""
        noteId={note.noteId}
        submitSlot="none"
        editorRef={editorRef}
        onDraft={(doc) => {
          onDraftChange(doc);
          autosave.onDraft(doc);
        }}
        onSave={autosave.onSave}
        saveState={autosave.saveState}
        placeholder="Write the note…"
        queryUsers={async (query: string) => mentionCandidatesOf(members, query)}
        queryNotes={async (query: string) => {
          const needle = query.trim().toLowerCase();
          const hits: Array<{ noteId: string; title: string }> = [];
          for (const candidate of [note, ...treeNotes]) {
            if (needle !== '' && !candidate.title.toLowerCase().includes(needle)) continue;
            if (hits.some((hit) => hit.noteId === candidate.noteId)) continue;
            hits.push({ noteId: candidate.noteId, title: candidate.title });
            if (hits.length === 8) break;
          }
          return hits;
        }}
        resolveNoteTitle={(id: string) => {
          if (id === note.noteId) return note.title;
          return treeNotes.find((candidate) => candidate.noteId === id)?.title ?? null;
        }}
        previewNote={async (id: string) => {
          const target = id === note.noteId ? note : await dataSource.query.getNote(note.workspaceId, id);
          if (target === null) return null;
          return docToPlainText(target.body).slice(0, 200);
        }}
        onNavigateNote={onNavigateNote}
        headingLink={(id: string) => `${window.location.origin}/notes/${note.noteId}#${id}`}
        queryTickets={buildWorkspaceQueryTickets(dataSource, note.workspaceId)}
        resolveTicketHref={ticketRefHrefIn(note.workspaceId)}
        isPurged={purged.isPurged}
      />
      ) : (
        // Held open while the purged-chip read is out: the editor mounts on `ready`, and a bare nothing here collapsed the
        // band to its siblings and pushed it back out when the editor arrived (25.165).
        <NoteEditorBand label="Loading the editor" readOnly={!editing} />
      )}
    </>
  );
}

/**
 * "edited N min ago", and it is deliberately COARSE.
 *
 * A note's byline is not a log line: the precision a person needs from it is
 * "just now / this hour / today / older", and a timestamp to the second would be
 * a claim of precision nobody asked for. The boundary cases are chosen so the
 * label never reads "0 min ago" — under a minute is "just now".
 */
export function editedLabel(iso: string, now: number = Date.now()): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return 'edited';
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return 'edited just now';
  if (minutes < 60) return `edited ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `edited ${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `edited ${days} d ago`;
}

/** "N min read", or nothing at all for an empty document. */
export function readingLabel(wordCount: number): string {
  const minutes = readingTimeMinutes(wordCount);
  return minutes === 0 ? '' : `${minutes} min read`;
}
