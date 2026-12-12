import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Drafts T3, case 28.050 (spec §4.2): every `proj_tickets` / `proj_visibility` SQL literal and every `canSee(`,
 * `canSeeResolved(`, `getResolvedVisibility(` call in `apps/server/src` is accounted for, per file and per kind,
 * in groups A (the predicates), B (closed by A, no edit), C (edited: bypasses both), D (doors, T4; their door CALLS are
 * also counted by 28.084, `draft-doors-census.test.ts`) and E (no
 * viewer in scope). A new file, a moved count or a deleted site fails and prints the line to paste.
 */

type Group = 'A' | 'B' | 'C' | 'D' | 'E';
type Counts = { tickets: number; visibility: number; canSee: number; resolved: number; getResolved: number };
type Site = Counts & { groups: readonly Group[]; why: string };

const SRC = fileURLToPath(new URL('../../src', import.meta.url));
const SQL = (table: string): RegExp => new RegExp(`\\b(FROM|JOIN|INTO|UPDATE)\\s+${table}\\b`, 'i');

/** The five counts of one source text. Template expressions are not descended into (a nested literal is one site). */
export function countSites(text: string, fileName = 'x.ts'): Counts {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const counts: Counts = { tickets: 0, visibility: 0, canSee: 0, resolved: 0, getResolved: 0 };
  const visit = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) {
      const t = n.getText(sf);
      if (SQL('proj_tickets').test(t)) counts.tickets += 1;
      if (SQL('proj_visibility').test(t)) counts.visibility += 1;
      if (ts.isTemplateExpression(n)) return;
    }
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
      if (n.expression.text === 'canSee') counts.canSee += 1;
      if (n.expression.text === 'canSeeResolved') counts.resolved += 1;
      if (n.expression.text === 'getResolvedVisibility') counts.getResolved += 1;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return counts;
}

const total = (c: Counts): number => c.tickets + c.visibility + c.canSee + c.resolved + c.getResolved;
const line = (file: string, c: Counts): string =>
  `'${file}': { tickets: ${c.tickets}, visibility: ${c.visibility}, canSee: ${c.canSee}, resolved: ${c.resolved}, getResolved: ${c.getResolved}, groups: [], why: '' },`;

function scanSource(): Record<string, Counts> {
  const out: Record<string, Counts> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith('.ts')) {
        const c = countSites(readFileSync(path, 'utf8'), path);
        if (total(c) > 0) out[relative(SRC, path)] = c;
      }
    }
  };
  walk(SRC);
  return out;
}

/** What is wrong between the table and the source, one line each (empty when they agree). */
export function problems(table: Record<string, Counts>, scanned: Record<string, Counts>): string[] {
  const out: string[] = [];
  for (const [file, c] of Object.entries(scanned)) {
    const listed = table[file];
    if (listed === undefined) out.push(`UNLISTED ${line(file, c)}`);
    else if (JSON.stringify([listed.tickets, listed.visibility, listed.canSee, listed.resolved, listed.getResolved]) !== JSON.stringify([c.tickets, c.visibility, c.canSee, c.resolved, c.getResolved])) {
      out.push(`MOVED ${line(file, c)}  (table says ${JSON.stringify([listed.tickets, listed.visibility, listed.canSee, listed.resolved, listed.getResolved])})`);
    }
  }
  for (const file of Object.keys(table)) if (scanned[file] === undefined) out.push(`STALE ${file} has no site any more: delete its row`);
  return out;
}

/**
 * Measured on task/drafts-t3-projections after Steps 2 to 6 (the plan's 40 rows were measured on ec72d1f8;
 * the KG series added `read/graph-neighbours.ts` and `read/item-visibility.ts`, and the tipmerge of
 * release/workflow-graph f95c2fab brought in KG Home, `routes/home.ts`; KG->WG sync 4 brought in typed-links T4b,
 * `visibility/withhold-link-targets.ts` (whose `canSee` drafts T6 made `canOpen`: a doors-census row now), and KG-B Linked from, `read/linked-from.ts` and `routes/references.ts`). `projections/references.ts`
 * (errata E1) is not a row: its draft arm reads the ledger, not `proj_tickets`; 28.068 is its guard.
 */
const CENSUS: Record<string, Site> = {
  'auto-close/sweep.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'C'], why: "the candidate query ANDs LIVE_TICKET_WHERE; C7 adds 'ticket.published' to the entered-state read (:181); the NOT EXISTS child clause excludes draft children (28.096)" },
  'concepts/merge.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "the concept merge's ticket-member existence check ANDs LIVE_TICKET_WHERE, so a draft is no live member" },
  'flow/flow-facts.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: "the Workflow graph's facts (wtg3 T3, 29.243): a by-id fetch, in the path's workspace, of the ids Part 2's walk already admitted for this viewer (LIVE_TICKET_WHERE and visibleTicketsWhere, or their own drafts); it names tickets and never widens the set" },
  'flow/promote.ts': { tickets: 2, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'E'], why: "the promoter (wtg2 T13, 29.212/29.215): retargetsOf ANDs LIVE_TICKET_WHERE, so a draft target is never re-read (R39); terminalInitial fetches by id the targets promotionsFor named from a viewerId null read, which never admits a draft; the system acts for nobody, so no viewer" },
  'flow/read-flow.ts': { tickets: 2, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'D'], why: "the flow read (wtg2 T12, 29.187-29.189): each ring statement admits a ticket through LIVE_TICKET_WHERE AND visibleTicketsWhere, OR as one of the viewer's own drafts from listMyDrafts (R18 is held there); viewerId null (the system read) drops the visibility half but keeps LIVE_TICKET_WHERE, so it reads no draft (29.188); the row fetch reads only the ids the ring statements admitted" },
  'flow/settle.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: "the settle listener (wtg2 T16, 29.368): isDecisionTicket reads one row's type_id by id, to skip a non-Decision before its flow is walked; a draft Decision passes that test and is then skipped, because the settler's flow read (viewerId null) keeps LIVE_TICKET_WHERE and never admits a draft; the system acts for nobody, so no viewer" },
  'flow/sweep.ts': { tickets: 2, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'E'], why: "the flow sweep (wtg2 T14, 29.226; T16, 29.369): the promote half's candidate statement ANDs LIVE_TICKET_WHERE on the target, so a draft or trashed target is never offered (the source side joins proj_tickets for its terminal category and deleted_at; the rule's own read, promoteTargets, keeps LIVE_TICKET_WHERE); the settle half's candidate statement ANDs LIVE_TICKET_WHERE on the Decision, and its EXISTS returns no row of the Not-taken ticket it reads, only whether one names this Decision; settleDecision then plans from a viewerId null read, which admits no draft; the system acts for nobody, so no viewer" },
  'gates/decision-gates.ts': { tickets: 0, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B', 'E'], why: "the Decision gates (wtg2 T16, 29.370): the flow is read with viewerId null (LIVE_TICKET_WHERE, no draft); a cascade refusal names the blocking ticket by key and title only when canSee(filer, it) holds, else a fixed phrase (29.370 (d)); the close-list refusal names no id" },
  'ingest/ingest-service.ts': { tickets: 3, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B', 'E'], why: "the publish re-file (drafts T6): incomingDraftLinks (:210) and pendingDraftChildren (:240) read the publishing draft's own from entries and pending children by id inside its transaction, no viewer; a refusal names the other ticket by title (:291) only when the door is internal or canSee(publisher, it) holds (:289), else a fixed phrase (28.122, 28.128)" },
  'notifications/fanout.ts': { tickets: 0, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B'], why: "every recipient is gated by canSeeTicket (:85), so no draft notice leaves the author's hands; the publish arm tells the assignee and the mentioned people once, through the same gate" },
  'notifications/sweep.ts': { tickets: 3, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B', 'C'], why: "the due and stale queries AND LIVE_TICKET_WHERE; C7 adds 'ticket.published' to the entered-state read (:259)" },
  'permissions/check-concept.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "the concept gate's ticket-exists probe ANDs LIVE_TICKET_WHERE, so a draft ticket cannot be attached to a concept" },
  'permissions/check-lifecycle.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'engine: the project id of the ticket a lifecycle mark names; no viewer' },
  'permissions/check-permission.ts': { tickets: 0, visibility: 0, canSee: 1, resolved: 0, getResolved: 1, groups: ['B', 'D', 'E'], why: 'canSee at :1583 (note create-with-ticket, kept closed by T9: a creation event cannot be withheld from the note\'s other readers, 28.191); G1 is ticketAccess, G11 (the note.attached / note.detached gate, :1616) is canOpen (T9, 28.191), and the typed-links link block is canOpen on every other end (:1702, drafts T6, 28.114: only the author\'s own draft opens; another person\'s, a discarded one and an unknown id read the same), as is the pending child of the childId form (:1717, 28.128), all counted by 28.084; getResolvedVisibility at :1768 is the visibility.set authority read, behind G1' },
  'projections/backfill-note-search-binds.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: "the one-off note-search bind backfill (18.500): joins proj_tickets only to find notes attached across workspaces and reindexes them; it names note ids, serves no viewer, and reindexNote reads ticket text through LIVE_TICKET_WHERE (projections/note-search.ts)" },
  'projections/note-search.ts': { tickets: 2, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'E'], why: 'ticketTextOf ANDs LIVE_TICKET_WHERE (:259); the project reindex (:218) selects note ids only' },
  'projections/proj-visibility.ts': { tickets: 0, visibility: 7, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'the projection itself; T3 writes draft_author_id here' },
  'projections/rollups.ts': { tickets: 7, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['C'], why: 'C1: recomputeParent and recomputeProject count children' },
  'projections/tickets.ts': { tickets: 4, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: "the projection and the engine's by-id readers; they must see drafts (R40)" },
  'purge/discard-draft.ts': { tickets: 2, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'the draft gate reads the discard flag and pendingDraftDiscards lists flagged rows; both are the erasure itself, no viewer' },
  'purge/erasure.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'erasure set and table rules; no viewer' },
  'purge/purge-item.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'the purge transaction; no viewer' },
  'purge/sweep.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'the scheduled purge; its draft arm reads no table itself, it calls purge/discard-draft.ts' },
  'read/ancestry.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'ancestor chain through visibleTicketsWhere and LIVE_TICKET_WHERE; no legal ledger holds a published ticket under a draft (R4)' },
  'read/concepts.ts': { tickets: 2, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'E'], why: "liveTicketIds (:70) ANDs LIVE_TICKET_WHERE, so a draft is no live member; itemLabels (:198) is a by-id label fetch with no draft filter, called only with ids from already-filtered reads (concept members and suggestions, both live-only)" },
  'read/deleted-items.ts': { tickets: 3, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'C'], why: 'C3: containedCount; the listing at :178 reads soft-deleted rows, which a draft never is' },
  'read/drafts.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['D'], why: 'G8: listMyDrafts reads the caller\'s own drafts by draft_author_id = viewer; no other reader may call it with another id (28.084 lists its callers)' },
  'read/graph-neighbours.ts': { tickets: 5, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "the KG ring: every edge end passes createGraphVisibility.resolve (LIVE_TICKET_WHERE and visibleTicketsWhere) before it is shown or walked, and no hidden-link count exists (27.293); the raw proj_tickets edge reads (parent, assignee, project) only propose ends and the notes-attachment join is the note's own; every end is resolved before it is shown" },
  'read/graph-trace.ts': { tickets: 2, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "the KG trace's parent step reads proj_tickets unfiltered, but traceChain keeps a step's far end only when createGraphVisibility.resolve returns it (LIVE_TICKET_WHERE and visibleTicketsWhere) and the start must resolve too, so a draft is never returned or walked past, the author's included" },
  'read/history-causes.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['D'], why: "the History route's flow-cause annotation (wtg2 T17): the owner-row lookup of each cause's ticket is keyed only for ids the page's targetSight (canOpen, 28.084) admits, so a draft cause ticket is named to its author only and served to everyone else as causeTicket null with its ids nulled" },
  'read/item-search.ts': { tickets: 2, visibility: 2, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "both item-search reads (ticket text and comment chunks) AND LIVE_TICKET_WHERE and visibleTicketsWhere, so a draft's chunks are never returned" },
  'read/item-visibility.ts': { tickets: 2, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'hiddenItems: the live set and the visible set both AND LIVE_TICKET_WHERE, so a draft is neither live nor hidden (a concept is not refused over it)' },
  'read/linked-from.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "Linked from (KG-B T2): a ticket source, or a comment on one, is listed and counted only through LIVE_TICKET_WHERE and visibleTicketsWhere (:65), so a draft source never appears, the author's included; the target is the caller's check (routes/references.ts:21)" },
  'read/live-ticket.ts': { tickets: 2, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'D'], why: 'ticketIsLive asks LIVE_TICKET_WHERE; ticketIsOpenable (T9, G10) asks LIVE_BASE_WHERE and is called only after canOpen, at the three attachment doors (28.180)' },
  'read/notes.ts': { tickets: 2, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'D'], why: 'attachedTicketsByNote ANDs LIVE_TICKET_WHERE and visibleTicketsWhere; with ownDrafts (the note detail only) it is LIVE_BASE_WHERE and visibleTicketsWhere OR the viewer\'s own undiscarded draft, held to R18 (28.186); the second site (:290) is an EXISTS that only requires the ticket to be in the note\'s own workspace (18.522), it returns no ticket data' },
  'read/publish-ranks.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'the publisher\'s visible Backlog rows through LIVE_TICKET_WHERE and visibleTicketsWhere, for the rank events of a publish (28.189)' },
  'read/restricted-parents.ts': { tickets: 0, visibility: 1, canSee: 0, resolved: 1, getResolved: 0, groups: ['C'], why: 'the canSeeResolved literal carries draftAuthorId; a draft parent is never offered to the assignee arm' },
  'read/ticket-cards.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'a by-id fetch whose callers carry the predicates (its docblock, :80-97)' },
  'read/ticket-links.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'D'], why: 'the link read joins the other end through LIVE_TICKET_WHERE and visibleTicketsWhere; on a draft\'s own sheet it adds the author\'s own drafts (listMyDrafts), nowhere else (28.117); routes/ticket-links.ts guards with ticketAccess first (28.084)' },
  'read/visible-where.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['A', 'B'], why: 'A3 and A4 live here; the note inherit arm (:327) ANDs LIVE_TICKET_WHERE' },
  'read/workspace-counts.ts': { tickets: 2, visibility: 2, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'visibleProjectCounts and ticketVisibleProjectIds use both predicates' },
  'routes/attachments.ts': { tickets: 0, visibility: 0, canSee: 0, resolved: 0, getResolved: 1, groups: ['D'], why: 'G10: upload and download are canOpen then ticketIsOpenable (28.180, counted by 28.084); getResolvedVisibility (:415) only reads the workspace the object key is filed under' },
  'routes/attention.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'both predicates are ANDed into the read' },
  'routes/board.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'both predicates are ANDed into the read' },
  'routes/builder-reads.ts': { tickets: 6, visibility: 1, canSee: 1, resolved: 0, getResolved: 0, groups: ['B', 'C'], why: 'C5 at :1084 and the hidden loop at :1105, the longhand twin at :604; the rest use LIVE_TICKET_WHERE or visibleTicketsWhere' },
  'routes/drafts-publish.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['D', 'E'], why: 'reads project_id of the ids it was sent, scoped to the workspace, for the ticket.published payload only; the first id with no row or ticketAccess none is refused with the unknown-ticket cause before ingest (a door, 28.084 counts it); no response carries project_id' },
  'routes/flow.ts': { tickets: 0, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B'], why: "the Decide POST asks ticketIsLive (LIVE_TICKET_WHERE, which refuses every draft) and then canSee, so a draft Decision is the one 404 for every caller, its author too; the flow it plans over is read with viewerId null (no drafts) and the caller's own walk (wtg3 T11, 29.277)" },
  'routes/home.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "Home's one ticket read ANDs visibleTicketsWhere (:52) and LIVE_TICKET_WHERE (:54), so its counts and ids carry no draft (28.069)" },
  'routes/list.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'both predicates are ANDed into the read' },
  'routes/my-work.ts': { tickets: 3, visibility: 2, canSee: 1, resolved: 0, getResolved: 0, groups: ['B'], why: 'assigned, shared and titles use both predicates; the contest roster (:333) is gated by canSee (:367)' },
  'routes/references.ts': { tickets: 0, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B'], why: 'GET references: the target must be ticketIsLive and canSee (:21), so a draft target is the one 404 for every viewer, the author too, before read/linked-from.ts runs' },
  'routes/search.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: 'both predicates; proj_search rows exist for drafts and are read only through this join' },
  'routes/similar.ts': { tickets: 0, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B'], why: "GET similar: a ticket source must pass canSee (:33), which is false for a draft, the author too; the neighbours come from the item-search reads, which filter drafts" },
  'routes/ticket-history.ts': { tickets: 1, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['B'], why: "canSee (:330): closed for the author too, a draft's History is not shown until publish (spec §4.3, ruling 5); every event is served through withholdEvent with the reader's targetSight (:369, typed-links T4b; its predicate is canOpen since drafts T6), so a draft end is withheld from everyone but its author and renders as linkTarget null (:396); the owner-row lookup (:386) keys only the other ends that survived (`from ?? targetId`, drafts T6 FIX 1); the flow causes are annotated with the same targetSight (:403, read/history-causes.ts, wtg2 T17)" },
  'routes/tickets.ts': { tickets: 0, visibility: 1, canSee: 2, resolved: 0, getResolved: 0, groups: ['B', 'D'], why: "G7 (the detail read and its two crumbs, T4) and G10 (the attachments list, :902, T9) are canOpen (28.084); the detail's state.links go through withholdLinks with the reader's targetSight (:723, typed-links T4b; since drafts T6 it asks canOpen of each entry's OTHER end, from ?? targetId, 28.118), so a draft end reaches its author's detail only; canSee at :750 (events, each served through withholdEvent, :770) and :991 (comments) stay closed for the author" },
  'search/embed-worker.ts': { tickets: 4, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: "the item embedding pass EXCLUDES drafts: draft_author_id IS NULL on the staleness pick (ticket and comment arms), on the FOR SHARE recheck and on the cleanup DELETE, which also removes pre-fix residue; a publish nudges the worker (28.200). No viewer in scope, so group E stays" },
  'semantic/suggestion-job.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "the suggestion job's item set ANDs LIVE_TICKET_WHERE, so a draft is no item; fail-closed on a ticket with no proj_visibility row" },
  'sync/contests-route.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['D'], why: 'G6: the roster joins proj_tickets for titles and gates each row by canOpen (28.084)' },
  'sync/snapshot-refresh.ts': { tickets: 1, visibility: 0, canSee: 0, resolved: 0, getResolved: 0, groups: ['E'], why: 'the workflow-publish refresh folds every ticket forward, drafts included (R40, 28.066)' },
  'timeline/load.ts': { tickets: 2, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B', 'D'], why: "the Timeline load (wtg4 T1, 29.296): the scope statement admits a ticket through visibleTicketsWhere AND LIVE_TICKET_WHERE (no draft); the viewer's OWN drafts come from listMyDrafts (R18 is held there) and the row fetch reads only those ids, live (deleted_at IS NULL); nobody else's draft is loaded, so none is an item, a flow node or a tray row" },
  'visibility/assignee-arm.ts': { tickets: 2, visibility: 2, canSee: 0, resolved: 0, getResolved: 0, groups: ['A'], why: 'the arm; canSee returns before it for a draft and visibleTicketsWhere ANDs the draft clause around it' },
  'visibility/can-open.ts': { tickets: 2, visibility: 0, canSee: 1, resolved: 0, getResolved: 0, groups: ['D'], why: 'the door predicate (canSee, then the draft head read for the author: isOpenableDraft, R18 through holdsDraftRights) and isClosedOrErasedDraft, the same head read for the note-event filter and the ticket notes list (28.186)' },
  'visibility/can-read-note.ts': { tickets: 0, visibility: 0, canSee: 0, resolved: 1, getResolved: 1, groups: ['B'], why: 'spreads getResolvedVisibility, so the flag arrives with no edit; attached tickets pass ticketIsLive first' },
  'visibility/can-see.ts': { tickets: 0, visibility: 1, canSee: 0, resolved: 1, getResolved: 1, groups: ['A'], why: 'A1 canSeeResolved and A2 canSee, edited in this task' },
  'visibility/grant-backfill.ts': { tickets: 0, visibility: 1, canSee: 1, resolved: 0, getResolved: 0, groups: ['B'], why: 'every id in a reach notice passes canSee (:363)' },
  'visibility/rollup.ts': { tickets: 1, visibility: 1, canSee: 0, resolved: 1, getResolved: 0, groups: ['C'], why: "C2: the viewer's child tally and restrictedCount" },
  'visibility/visible-events-for.ts': { tickets: 0, visibility: 2, canSee: 0, resolved: 0, getResolved: 0, groups: ['C', 'D'], why: "C4 nowInvisibleTicketsInScope (:357, :361) names an own draft only when ticketAccess is none (:372); G2 the stream is canOpen (:514), and each admitted event is served through withholdEvent with the reader's targetSight (:597)" },
  'visibility/visible-tickets.ts': { tickets: 0, visibility: 1, canSee: 0, resolved: 0, getResolved: 0, groups: ['B'], why: "listVisibleTickets is visibleTicketsWhere; G4 (sync/sync-routes.ts) appends the author's own drafts through listMyDrafts (T4, 28.075)" },
};

describe('28.050 the draft census', () => {
  it('reports a planted site, ignores prose, and accounts for every site in apps/server/src', () => {
    // CONTROL first: the machinery can fail. A planted reader of the table is UNLISTED; prose naming the table is not a site.
    const planted = countSites(
      "const q = 'SELECT 1 FROM proj_tickets t'; await canSee(db, u, id); const prose = 'proj_tickets holds the tickets'; const w = `UPDATE proj_visibility SET x = ${y}`;",
    );
    expect(planted).toEqual({ tickets: 1, visibility: 1, canSee: 1, resolved: 0, getResolved: 0 });
    expect(problems({}, { 'routes/planted.ts': planted })).toEqual([expect.stringContaining('UNLISTED')]);
    const listed: Site = { ...planted, groups: ['B'], why: 'x' };
    expect(problems({ 'routes/planted.ts': listed }, {})).toEqual([expect.stringContaining('STALE')]);

    expect(problems(CENSUS, scanSource())).toEqual([]);
  });

  it('every row names a group and a reason', () => {
    for (const [file, site] of Object.entries(CENSUS)) {
      expect(site.groups.length, file).toBeGreaterThan(0);
      expect(site.why.length, `${file}: say why`).toBeGreaterThanOrEqual(20);
    }
  });
});
