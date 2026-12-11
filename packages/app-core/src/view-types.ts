import type {
  FieldClaim,
  NoteScopeMode,
  Priority,
  StateCategory,
  TicketLinkKind,
  TicketState,
  VisibilityMode,
} from '@gisik-nokma/domain';

/**
 * The three levels, re-exported from their ONE origin (spec 2026-09-22): no
 * file in this package spells `P1`/`P2`/`P3` for itself. The views and the
 * filters import the vocabulary from here, which is a re-export of
 * `@gisik-nokma/domain`'s `PRIORITIES`, never a second list.
 */
export type { Priority };

/**
 * A ticket's priority as every client view holds it: the value plus the claim
 * that put it there, in `dueDate`'s own nested shape so the two cannot drift
 * into two ideas of what a claim is.
 *
 * **ALWAYS PRESENT, and never nullable** — unlike `BoardCard.dueDate` there is
 * no never-claimed and no cleared state to represent (spec 2026-09-22: priority
 * "is always there", born at P2). A reader that finds no claim THROWS rather
 * than substituting the default, because `applyTicketEvent` writes the claim on
 * every `ticket.created`: an absence means a projection or replica that predates
 * the field, which is a defect to surface and not a blank to fill.
 */
export type PriorityView = { value: Priority; claim: ClaimProvenance };

export type Actor = { id: string; name: string };
/**
 * A roster entry from `GET /v1/workspaces/:workspaceId/members`, as this client
 * holds it: `Actor` plus the `role` the server has always sent
 * (`routes/builder-reads.ts:254` selects it; `:266` returns it).
 *
 * ## Why a SEPARATE type rather than a third field on `Actor`
 *
 * `Actor` is not only the roster's shape. It is also a ticket's `assignee`
 * (`:110`, `:199`), and that value is produced two ways that cannot know a
 * role: `online/mappers.ts`'s `mapAssignee` resolves an id through the map
 * `rosterByActorId` builds (id → the member's LABEL, since 2026-09-22 —
 * `member-label.ts`), and `replica/replica-data-source.ts`'s `actorOf`
 * synthesises `{id, name: id}` for an actor the local ledger names but no roster
 * covers. A required `role` on `Actor` would oblige both to invent one — the
 * single move this client's mapper module refuses everywhere else — and would
 * then be printing a membership role on a value whose only claim is "this is
 * who moved the ticket". A required-role `Actor` would also oblige every
 * literal `Actor[]` in the test tree to carry one.
 *
 * `RosterMember` is `Actor` with a field ADDED, so it is assignable to `Actor`
 * everywhere: `rosterByActorId`, the board join, `visibility-editor.tsx` and the
 * project page's `members` prop all keep compiling and keep meaning what they
 * meant. Only a caller that wants the role names the narrower type.
 *
 * ## `role` is REQUIRED, and it is a plain `string`
 *
 * REQUIRED, because the two states must not be able to look alike. "The server
 * did not send a role" and "this person is a member" are different claims about
 * a person's standing in a workspace, and an optional field collapses them at
 * the first `?? 'member'` anyone writes. `mapActors` refuses an entry without
 * one rather than defaulting it, which is the same rule `mapCause` and
 * `mapRollup` above apply to their own required wire fields.
 *
 * A plain `string` rather than the domain's `WorkspaceRole` union, which is the
 * choice `WorkspaceRef.role` (`:52`) already makes for this same field out of
 * the same server vocabulary and for the same two reasons: validating here
 * would give this client a second copy of the role list free to drift from the
 * server's, and a role added server-side would blank the whole members screen —
 * every person taken off it — over the text inside one chip. The server is the
 * authority on its own vocabulary; this reads what it says.
 *
 * ## `email` is on THIS type for the same reason `role` is, and not on `Actor`
 *
 * The owner's instruction — *"on the member's page, member list, if the name is
 * absent, show the email instead"* — is a decision about the ROSTER screen, and
 * the argument above applies to it word for word. `Actor` is also a ticket's
 * `assignee` (`:167`, `:256`), produced on a replica by `actorOf`'s synthesised
 * `{id, name: id}` from a ledger that holds no addresses at all — so a required
 * `email` on `Actor` would oblige an offline device to invent one, and would put
 * an address inside a value whose only claim is "this is who moved the ticket".
 *
 * **Optional, and the absence is meaningful:** the server withholds a phone
 * member's synthetic address rather than sending a phone number under an
 * invalid domain (`WorkspaceMember.email` in `@gisik-nokma/domain` carries the
 * measurement). A consumer must therefore treat `undefined` as *nothing to
 * show*, never as *show an empty string*.
 */
export type RosterMember = Actor & { role: string; email?: string };
/**
 * `archived` and the two counts arrived with Task 16 (owner brief 2026-09-09).
 *
 * **`null` is WITHHELD, and it is not `0`.** The server omits the count keys
 * entirely when the caller is a guest in that workspace; the mapper turns that
 * absence into `null`, and the card renders "Restricted". A `0` that reached
 * here is a number somebody counted — "no work you can see in this project" —
 * and a renderer that treated the two the same would print a fact nobody
 * established. `archived` is never withheld: it is a property of a project whose
 * NAME the caller is already being told (`read/visible-projects.ts`).
 */
export type ProjectRef = {
  id: string;
  name: string;
  archived: boolean;
  /**
   * A short prose description, or **absent for a project nobody has described**
   * (door A, owner ruling 2026-09-19).
   *
   * **`undefined` means NOT DESCRIBED — never "show an empty string".** That is
   * `RosterMember.email`'s rule above, on a different field: a consumer must
   * treat the absence as *nothing to show*, not as an empty value to render.
   * The server's column is nullable and the wire spells both of its states
   * explicitly (`string` or `null`), so this type's `undefined` is produced by
   * exactly one thing — a `null` on the wire — and the mapper refuses a wire row
   * that omits the key entirely rather than letting a forgotten construction
   * site read as "not described".
   *
   * Bounded at 500 characters by the domain schema, because the card renders it
   * on one line.
   */
  description?: string;
  /**
   * The second half of every ticket key in this project — `SO` in `CCSO-1183`
   * (owner spec 2026-09-20).
   *
   * **Never absent, and NOT `| undefined` like `description` above**, because
   * there is no third state to spell: the server resolves stored-or-derived
   * into one value before it answers, so "nobody entered a prefix" and "the
   * prefix is X" are the same field one layer down. A consumer composing a key
   * has nothing to branch on — which is the property that lets the display
   * sites be enumerated instead of each deciding for itself.
   */
  prefix: string;
  /**
   * The project group this project is filed under, `null` when ungrouped (prefixes and groups
   * plan Task 6). Always present on the wire (the mapper refuses a row without the key) — a null
   * is an answer, not a withholding. Optional in the TYPE only so hand-built fixtures and
   * offline rows that predate groups need not name it; read it as `groupId ?? null`.
   */
  groupId?: string | null;
  /** null = withheld (guest); a number is a count of what THIS caller may see. */
  ticketCount: number | null;
  /** null = withheld (guest). Counted by the same rule `FilterSpec.blocked` uses. */
  blockedCount: number | null;
};
/**
 * `role` (Task 15, the audit's one owner-approved invented row — the SAFE
 * form: real backing data, only the display was missing). The server has
 * disclosed it on `GET /v1/me/workspaces` since the route first answered
 * (`role: row.role` in `apps/server/src/routes/workspaces.ts`); `mapWorkspaceRefs`
 * never read it.
 *
 * **The "seven other invented rows stay unbuilt" sentence that stood here is
 * superseded (owner brief 2026-09-09).** The owner's `/workspaces` reference
 * turned three of them into real features with real data behind them: the
 * member count and the ticket/blocked chips are `memberCount` and the two
 * per-project counts below (Task 16), and the invitation banner is Task 17's
 * caller-scoped invitations read. Avatars are derived from data already served
 * (a monogram and a deterministic colour from the workspace id, Task 18) rather
 * than invented. Help/Account nav is Task 18 and carries no data at all. What
 * has NOT changed is the rule the old sentence was protecting: a field arrives
 * here only once a server read computes it, and a number nobody counted is
 * withheld rather than painted — which is what the `| null` below means.
 *
 * **Help/Account nav landed in Task 18** and still carries no data: `/help` was
 * already a route, and `/account` ships as a minimal stub in the same change
 * set so the new link is not dead. The one field Task 18 DID add is
 * `nameRestrictedProjectCount` below, and it is a computed server read like
 * every other — the owner ruled it before it was built.
 */
export type WorkspaceRef = {
  id: string;
  name: string;
  /**
   * The first half of every ticket key in this workspace — `CC` in `CCSO-1183`
   * (owner spec 2026-09-20). **Never absent and never empty**: the server
   * answers the prefix a person entered at creation, or one derived from the
   * workspace's name when nobody entered one, and it has no third state.
   *
   * A client that composed a key without it would render `SO-1` — a key with no
   * workspace half — so this is REQUIRED rather than optional, and the mapper
   * refuses a row that omits it rather than letting a forgotten construction
   * site read as "no prefix".
   */
  prefix: string;
  role: string;
  adminProjectIds?: string[];
  /**
   * Trash series, Plan 1 Task 5 (spec T8). **REQUIRED, never optional**: a
   * construction site that forgets it must fail to compile, the same
   * discipline `prefix` above states — the mapper refuses a wire row that
   * omits it. Served for every workspace the caller is told about at all,
   * archived or not: T8 says archive removes nobody's access, so this is
   * metadata every viewer sees, never a withholding like the counts below.
   */
  archived: boolean;
  /**
   * null = withheld (guest). When served it counts exactly the people
   * `GET /v1/workspaces/:id/members` would list for this caller — guests
   * included for an admin, excluded for anyone else — because a count and a
   * directory are one disclosure (`read/membership-roster.ts`).
   */
  memberCount: number | null;
  /**
   * How many projects this caller already holds the ID of and may not be told
   * the NAME of — the card's *"N project · name restricted"* (Task 18, owner
   * ruling 2026-09-09, "option 2").
   *
   * **A plain `number`, never `| null`, and served to a GUEST too.** It is the
   * one number on this route nobody is withheld from, because it is not a
   * disclosure of the same kind as the two beside it: those are VOLUME, this is
   * a count of ids the caller carries on their own ticket cards
   * (`read/ticket-cards.ts` puts `projectId` there), so it reveals a NAME
   * restriction rather than an existence — the P32 distinction
   * `read/visible-projects.ts` draws. An owner's is `0` by construction. What
   * it is NOT is a count of every project in the workspace; that was option 3
   * and the owner refused it. See `read/workspace-counts.ts`.
   */
  nameRestrictedProjectCount: number;
  projects: ProjectRef[];
};

/**
 * Who claimed it and when — both clocks, always (spec §3: both are true in
 * different senses, and conflating them is a small lie). `actorName` is a
 * display convenience; a null name NEVER means anonymous — rendering falls
 * back to the raw actorId (see provenance.ts).
 */
export type ClaimProvenance = {
  actorId: string;
  actorName: string | null;
  clientTime: string;
  serverTime: string;
  /**
   * Which event made a STATE claim: a creation ('created') or a transition ('moved'). Only the state claim fills it; the
   * board card's line reads it ("Created in Done by …"). Absent (an older server or snapshot) means 'moved'.
   */
  via?: 'created' | 'moved';
};

/**
 * Owner decision: a reopen carries its cause; boards render it, never an anonymous flip. The flow kinds (wtg2 T8) arrive
 * as their kind only (the server and the replica serve `viewerSafeCause`), and the board draws no chip for them yet.
 */
export type TransitionCause =
  | { kind: 'reopened-for-child'; childTicketId: string }
  | { kind: 'led-to' | 'reopened-by-flow' | 'branch-not-taken' };

/**
 * Derived child progress as shown to a viewer (prompt-pinned spelling).
 * Counts are over ALL direct children — visibility never shrinks them; the
 * children the viewer cannot see are NAMED in restrictedCount (spec §6).
 */
export type RollupToViewer = {
  totalChildren: number;
  /** Done children: terminal and not closed Not taken (wtg2 T17). */
  terminalChildren: number;
  /** wtg2 T17 (Q1): terminal children closed Not taken, counted APART from `terminalChildren`; ABSENT when 0. */
  notTakenChildren?: number;
  restrictedCount: number;
};

export type BoardCard = {
  ticketId: string;
  title: string;
  typeId: string;
  assignee: Actor | null;
  stateProvenance: ClaimProvenance;
  cause: TransitionCause | null;
  rollup: RollupToViewer | null;
  /**
   * The ticket's due date, in `ListRow.dueDate`'s OWN nested shape and read by
   * the SAME `mapDueDate` — so the two views cannot drift into two ideas of
   * what a claimed date is, and a card carries the claim with the date for the
   * reason that column's docblock gives: a date is a claim, and the claim's
   * actor travels with it.
   *
   * ⚠ **THE WIRE ALREADY CARRIED THIS AND THE BOARD DID NOT READ IT** (ruling
   * E5-2, 2026-09-21). `TicketCard.dueDate` (`packages/domain/src/read-models.ts`)
   * is the three-state union — `claimed` / `cleared` / `never-claimed` — and
   * `mapBoardCard` simply never read the field, so `BoardCard` had no due date
   * while `ListRow.dueDate` (`:353` below) had one off the same wire.
   * `cleared` and `never-claimed` both fold
   * to `null` here, exactly as they do on the list: "nobody is claiming a date
   * now" is one fact about this card, and which of the two ways it came to be
   * is the clearing claim's own business.
   *
   * **REQUIRED, NOT OPTIONAL** — and this is the finding's own point rather
   * than a style choice. The board is the DEFAULT project tab, and the defect
   * E5-2 records is precisely that an overdue ticket is indistinguishable there
   * from an undated one. An optional field would let any future constructor
   * answer "this card has nothing to say about a due date" by staying silent,
   * which is the same screen the ruling calls wrong. Both producers are this
   * repo's own code (`online/mappers.ts`, `replica/replica-data-source.ts`), so
   * there is no legacy literal to spare and the compiler names every one that
   * must decide.
   *
   * ⚠ **THE KEY IS NOT HERE, AND THAT HALF IS A REAL WIRE GAP.** The export's
   * meta line opens with `bits = [t.id]` — the `CCSO-3` form. That key is
   * composed on the SINGLE-TICKET read (`apps/server/src/routes/tickets.ts`,
   * `ticketKey(identity.prefix, projectPrefix, number)`), which is the sheet's
   * crumb and not this card's route: `TicketCard` carries no workspace prefix,
   * no project prefix and no per-project number, so a `BoardCard` has nothing
   * to compose one from. Drawing a key here would mean inventing it, so the
   * due label was built and the key left as a recorded gap — **closed on
   * 2026-09-22; see `key` below.**
   */
  dueDate: { date: string; claim: ClaimProvenance } | null;
  /** ALWAYS present (spec 2026-09-22): the mapper and the replica THROW rather than default. */
  priority: PriorityView;
  /**
   * The ticket's key (`GN-1101`), or `null`. **THE GAP THE `dueDate` DOCBLOCK ABOVE
   * RECORDED IS CLOSED (owner, 2026-09-22):** `TicketCard.key` now travels on the
   * wire, composed by `assembleTicketCards` from the same three ledger facts the
   * single-ticket read uses for its crumb. `null` is the ledger holding no
   * prefix — and the offline replica's own answer, since it holds no prefixes
   * and inventing one would be a key nobody minted. The card draws the key
   * first in its meta line, then the due label (`board.tsx`); a `null` key
   * draws no separator and no placeholder.
   */
  key: string | null;
  /** True only between submit and the server's answer (web is online-only). */
  pending: boolean;
  /**
   * Set ONLY on the ghost the board draws for a ticket whose `ticket.created` has not been answered yet
   * (smoothness T7, `applyPendingCreates` in `views/board-move-state.ts`). The mappers never set it. A ghost
   * has no key, no provenance and no arrows, and it cannot be opened: the ticket does not exist until the
   * server says so.
   */
  pendingCreate?: true;
  /**
   * The IMMEDIATE parent's key badge (owner request, 2026-09-23), or `null`
   * for a root ticket OR one whose parent this viewer may not see.
   *
   * **NO EXISTENCE LEAK, unlike `ParentRef` above.** That type's `restricted`
   * arm discloses the parent's ID even when the viewer may not open it — the
   * single deliberate leak spec §6 allows, reachable only through a child the
   * viewer already holds. A board badge is different: it is drawn on a GRID a
   * person scans, not read one ticket at a time, and a badge naming a ticket
   * that opens to nothing would be a leak with no bound on how many cards
   * carry it. So this field follows `epic`'s own rule below instead —
   * unreadable folds to `null`, indistinguishable from no parent at all.
   *
   * `key: null` on a NON-null `parent` is the ordinary "ledger holds no
   * prefix" case every other key on this card already has (see `key` above)
   * — the badge then has nothing to print and is not drawn, the same "a null
   * key draws no separator and no placeholder" rule.
   */
  parent: { ticketId: string; key: string | null } | null;
  /**
   * The nearest ancestor-or-self whose TYPE carries the epic rank, and which
   * this viewer may see — `null` when there is none or the walk is stopped by
   * a link this viewer may not follow (owner request, 2026-09-23; epics are
   * never drawn as cards of their own, owner ruling 2026-09-20, so this is
   * the board's only way to say which one a card belongs to).
   *
   * The SAME rule `parent` above follows and for the same reason: no
   * existence leak. `title` travels WITH the id, unlike `ListRow.epicId`
   * below (a bare id), because the list draws an epic's title exactly once,
   * on the GROUP heading; the board draws it once PER CARD, so the card
   * needs to carry it rather than the caller resolving it from a side map.
   */
  epic: { ticketId: string; key: string | null; title: string } | null;
};

/** Columns are exactly the attached workflow's states, never invented (spec §7). */
export type BoardColumn = {
  stateId: string;
  name: string;
  category: StateCategory;
  blocked: boolean;
  /**
   * Whether a NEW ticket may be born in this state (starting-status design,
   * 2026-09-23) — `isCreatableState(def, stateId)`, carried down from the
   * server's `BoardColumn` (`packages/domain/src/read-models.ts`) exactly as
   * `blocked` already is. `board.tsx`'s empty-column card reads this to decide
   * whether "Create ticket" renders at all.
   */
  creatable: boolean;
  cards: BoardCard[];
  /**
   * Whether the ONLY reason `cards` is empty is the epic rule (owner ruling,
   * 2026-09-20) — OPTIONAL and additive, so every existing constructor of this type
   * still compiles and every column built before it existed still renders
   * `EMPTY_COLUMN_COPY`.
   *
   * ⚠ **REQUIRED-NULLABLE WOULD HAVE BEEN THE WRONG SHAPE**: it would force every
   * existing caller to pass a value to say nothing had changed. Absence means exactly
   * that, and it is the same precedent `BoardProps`' `isNarrowed`/`epicsHidden` follow.
   *
   * It is carried on the COLUMN rather than computed in the view because `Board` is
   * handed an already-narrowed view: by the time a column reaches it, an epic removed
   * from that column is indistinguishable from a column that never held one — the
   * `BoardColumn` docblock on `EMPTY_COLUMN_COPY` records that same limitation for the
   * filter, one cause earlier.
   */
  epicsHidden?: boolean;
};

/**
 * A project may hold ticket types on different workflows; merging their
 * states into one column set would invent columns no definition declares.
 * Boards therefore group by workflow.
 */
export type BoardGroup = {
  workflowId: string;
  workflowVersion: number;
  workflowName: string;
  columns: BoardColumn[];
};

export type BoardView = { projectId: string; groups: BoardGroup[] };

/**
 * The SEVEN id-shaped axes of a filter — every one a list, and an absent or
 * empty list narrows nothing. Declared ONCE and used twice (exclude-mode
 * spec §1, 2026-09-17): spread into `FilterSpec` as its include half, and as
 * the type of its `exclude` half — so the two halves cannot drift into two
 * vocabularies, the fork `matches-filter.ts`'s docblock forbids.
 */
export type IdAxes = {
  assigneeIds?: string[];
  collaboratorIds?: string[];
  typeIds?: string[];
  stateIds?: string[];
  stateCategories?: StateCategory[];
  /**
   * The priority levels (spec 2026-09-22). An ID-SHAPED axis like the five
   * above and for the same reason: it is a set of closed tokens, so it gets an
   * include half and an exclude half from `IdAxes` rather than a boolean of its
   * own — `closed` is the counter-example that has no such halves.
   */
  priorities?: Priority[];
  projectIds?: string[];
};

/** Composable filters (spec §7 Search): every axis optional, all AND-combined. */
export type FilterSpec = IdAxes & {
  text?: string;
  dueBefore?: string; // claimed dates only, YYYY-MM-DD — nothing estimated
  dueAfter?: string;
  fields?: Record<string, string>;
  /**
   * `true` closed only, `false` not closed, absent all (backlog/closed spec
   * §4, 2026-09-17) — NOT an id axis: a single boolean has no include/exclude
   * halves, unlike everything in `IdAxes`, so it carries no matching key under
   * `exclude` below.
   */
  closed?: boolean;
  /**
   * The exclude half (exclude-mode spec §1): a ticket matching ANY listed
   * value on an axis is dropped. Evaluated after the include half — a ticket
   * must match one of the includes (when any are set) AND none of the
   * excludes. The Filters sheet's cycler never leaves one id in both halves;
   * the predicates do not need to care. `text`, the due bounds and `fields`
   * have no exclude form. CLIENT-SIDE ONLY: the wire's `filterSpecSchema`
   * has no negation term, and `toServerFilterSpec` refuses a non-empty
   * exclude rather than silently dropping it (`online/mappers.ts`).
   */
  exclude?: IdAxes;
};

export type Grouping = 'epic' | 'status' | 'assignee' | 'type' | 'priority' | 'flat';

export type ListColumnId =
  | 'status'
  | 'assignee'
  | 'dueDate'
  | 'type'
  | 'progress'
  | 'priority'
  | `field:${string}`;

export type ListRow = {
  ticketId: string;
  title: string;
  /**
   * The ticket's key — `<workspace prefix><project prefix>-<number>`, the same
   * composition `TicketCard.key` makes server-side (`packages/domain/src/read-models.ts`)
   * and the same one the single-ticket read makes for its crumb (`ticketKey`,
   * `packages/domain/src/prefix.ts`) — or `null` when the ledger holds no
   * prefix. REQUIRED here on the same rule as `closed` and `rank` below, and for
   * the same reason: every producer of a row is this task's own code (the online
   * mapper, the replica), so there is no legacy literal to spare, and a reader
   * spells `… ?? null` at the boundary rather than inheriting an optionality
   * onto this type.
   *
   * `null` is a fact about the ledger and not a hole, and the two producers
   * reach it differently. The server answers `null` when it cannot compose one;
   * an ABSENT key is refused rather than defaulted by both card mappers, the
   * refusal `TicketCard.key`'s own docblock records, so a forgotten field cannot
   * pass for a prefix-less workspace. The OFFLINE replica answers `null` for
   * EVERY row — the number is derived from the ledger's order and cannot be
   * composed on the device (`replica-data-source.ts`'s `rowOf`), which is the
   * same under-claim its board cards make.
   *
   * The consumer is the List's fixed Key column, left of the title, where the
   * null draws an em dash — never a blank cell and never the ticket id.
   */
  key: string | null;
  typeId: string;
  typeRank: number;
  parentId: string | null;
  /** Nearest rank-1 ancestor, for grouping by epic; null when none. */
  epicId: string | null;
  stateId: string;
  stateName: string;
  stateCategory: StateCategory;
  stateProvenance: ClaimProvenance;
  assignee: Actor | null;
  assignedProvenance: ClaimProvenance | null;
  dueDate: { date: string; claim: ClaimProvenance } | null;
  /** ALWAYS present (spec 2026-09-22): the mapper and the replica THROW rather than default. */
  priority: PriorityView;
  fields: Record<string, FieldClaim>;
  rollup: RollupToViewer | null;
  hasRestrictedParent: boolean;
  /**
   * True only between submit and the server's answer — the SAME field, with the
   * same meaning, that `BoardCard` has carried since Plan 6.
   *
   * It was on the board and not on the list, and the asymmetry was silent: the
   * board could badge a claim in transit and the list could not, while Plan
   * 10's replica source pins its honesty contract as "how every board/list badge
   * renders". An offline list is the surface where a queued claim is most
   * common, so the half that was missing is the half that needed it most.
   * Ruling P30 permits this one widening for that reason — it mirrors a shipped
   * field rather than inventing one. **⚠ CORRECTED 2026-09-20:** this sentence read
   * *"the ONLINE mapper's answer was already written and already correct:
   * `online/mappers.ts` refuses `getTickets` outright, and an online-only shell has
   * no outbox, so nothing is ever in transit for it."* `getTickets` does **not**
   * refuse — ruling P25 clause 1 (`c86c4b5c`, 2026-09-06) served it, and the
   * register has been empty since 2026-09-19 — so the first half is gone. The
   * surviving half is the one that does the work: an online-only shell has no
   * outbox, so nothing is ever in transit for it.
   */
  pending: boolean;
  /**
   * REQUIRED here — the row is assembled by one mapper — while the domain
   * `TicketState.closed?` keeps it optional, because 441 fixtures predate the
   * flag and have no legacy literal to spare (backlog/closed spec §1.2,
   * 2026-09-17). Every producer of a row is this task's own code (the online
   * mapper, the replica), so there is no such debt here; a reader spells
   * `state.closed ?? null` at the boundary rather than inheriting the
   * optionality onto this type. `null` means never closed, or reopened.
   */
  closed: { actorId: string; at: string } | null;
  /**
   * The backlog rank key (spec §8.1, second wave 2026-09-18), or `null` when
   * nobody has ranked the ticket — REQUIRED here on the same rule as `closed`
   * above it, and for the same reason: every producer of a row (the online
   * mapper, the replica) is this task's own code, so there is no legacy literal
   * to spare, and a reader spells `state.rank ?? null` at the boundary rather
   * than inheriting `TicketState.rank?`'s optionality onto this type.
   *
   * `null` and a key are NOT the same claim to a consumer: the Backlog tab's
   * order (`compareByRank`) puts ranked rows first by key and unranked rows
   * after them by `ticketId`, so the distinction is the whole sort.
   */
  rank: string | null;
  /** wtg2 T17 (Q1): closed "Not taken" by the flow; ABSENT otherwise. Optional (unlike `closed`) so no legacy literal changes; read by `countRows` and `toTicketDatesInput` (the web Timeline's mark, 29.440). */
  notTaken?: true;
  /**
   * The paper pin's counts (Workflow and Timeline graphs, TG-11 and TV-10): the notes THIS viewer may read in the ticket's
   * workspace that are attached to it, and the attachments it owns there. OPTIONAL, unlike most fields above, and on purpose:
   * `undefined` means "this producer does not know" (the offline replica holds no attachments, so it leaves the field off rather
   * than claim zero), and `{ notes: 0, attachments: 0 }` means "known: none". The server always sends it (case 29.113).
   */
  pin?: TicketPin;
};

/** How many notes and attachments a ticket has, as the viewer is allowed to count them (TG-11). */
export type TicketPin = { notes: number; attachments: number };

export type TicketListView = { projectId: string; rows: ListRow[] };

/**
 * Plan 4's read shape: a restricted parent is existence-without-title,
 * structurally.
 *
 * ## `key` — P3, and why it is OPTIONAL here and required on the ticket itself
 *
 * The prototype labels its PARENT crumb `p.id + " " + p.title`
 * (`desktop.dc.html:3417`) and its EPIC crumb `e.title` — title only
 * (`:3410-3413`). The product rendered `title` for both, because the wire
 * carried no key for an ancestor, so a parent and an epic sharing a title drew
 * two IDENTICAL crumbs. The parent ref now carries one.
 *
 * **`key?: string | null` has three states and each means something different,
 * which is why the field is not simply required:**
 *
 * - a STRING — the composed key; the parent crumb reads `KEY Title`, as the
 *   prototype's does.
 * - `null` — a key was attempted and could not be composed. `ticketNumber`
 *   answers `null` for a ticket whose creation position falls outside the
 *   snapshot the number is derived from, and `read/ticket-numbers.ts` records
 *   the ruling that a key is not worth refusing a read over. The crumb falls
 *   back to the title alone.
 * - ABSENT — **this ref does not carry a key at all.** The GRANDPARENT ref is
 *   the case, and it is the prototype's own asymmetry rather than an omission:
 *   its epic crumb is `e.title` and never a key. Serving one for the epic would
 *   put a field on the wire for a crumb that does not read it — the same
 *   objection `routes/tickets.ts`'s `AncestorRef` docblock records for the
 *   audience roster.
 *
 * So `undefined` and `null` are told apart here deliberately, and NOT collapsed
 * into one value: they are different facts about two different crumbs. `null`
 * and absent render identically (title alone), and that is the only thing they
 * share.
 */
export type ParentRef =
  | { kind: 'ticket'; id: string; title: string; key?: string | null }
  | { kind: 'restricted'; id: string }
  | null;

/**
 * The audience in force — three-valued, and the missing fourth is the point.
 *
 * `proj_visibility` walks the inherit chain at write time, so `resolved_mode`
 * never holds `inherit`: it always lands on one of the three real audiences.
 * Carrying `VisibilityMode` here instead would make `inherit` a value a reader
 * had to handle and a value no row can produce.
 */
export type ResolvedVisibilityMode = Exclude<VisibilityMode, 'inherit'>;

/**
 * The ticket's standing audience, as the READ serves it — the MODE, and only
 * the mode.
 *
 * ## Why this is NOT a `VisibilityClaim`
 *
 * `proj_visibility` holds five columns of interest and this shape carries two.
 * `own_user_ids` / `resolved_user_ids` are CUT from the route by a standing
 * disclosure ruling — `routes/tickets.ts`: an explicit audience ROSTER
 * is *"a disclosure no plan authorized"* — and the row carries no provenance at
 * all: who set the mode, and when, is on the LEDGER, not in this projection. So
 * the two members below are the two the wire actually has.
 *
 * `VisibilityClaim` (`views/visibility-editor.tsx`) is the WIDER shape — this
 * plus an optional roster and an optional claim — and it is what the editor
 * takes. The sheet builds one from this, filling both extra members with `null`
 * rather than with an invented list or an invented actor.
 *
 * ## The two modes are not interchangeable, and swapping them is a real defect
 *
 * - `ownMode` — what THIS ticket itself claims. `inherit` means it defers to
 *   its parent. **This is what an editor's control must be seeded from:**
 *   seeding from `resolvedMode` shows a mode the ticket never claimed, and
 *   applying it FILES that claim — the invented-default failure this client
 *   refuses everywhere else.
 * - `resolvedMode` — the audience actually in force, after the inherit chain is
 *   walked. **This is what "who can see this" renders**, because it is the
 *   answer to that question. `ownMode: 'inherit'` on a root ticket is a ticket
 *   that has never been given an audience of its own, and it resolves to
 *   `project` (`proj-visibility.ts`'s `ROOT_DEFAULT_MODE`) — a ticket nobody
 *   could see would be the alternative.
 */
export type TicketVisibility = {
  ownMode: VisibilityMode;
  /** Never `inherit`; see `ResolvedVisibilityMode`. */
  resolvedMode: ResolvedVisibilityMode;
};

export type TicketRead = {
  ticket: TicketState;
  title: string;
  stateProvenance: ClaimProvenance;
  /**
   * Who assigned the ticket, and when — the claim behind `ticket.assigneeId`,
   * or `null` when nobody is assigned.
   *
   * **The SAME field `ListCard` has carried since the list existed** (`:257`),
   * and it reached this read only when the sheet gained an editable assignee:
   * an edited field that does not say who set it is the one row on that sheet
   * which cannot be trusted, and every sibling row there already carries its
   * own `set by {actor} on {date}`.
   *
   * `null` is the whole truth for TWO different situations and they are not
   * telling-apart-able here, deliberately and by the server's own decision
   * (`read/assigned-provenance.ts`): never assigned, and assigned-then-cleared
   * by a `ticket.assigned` carrying `null`. Both leave `assigneeId === null`,
   * and a claim with no actor does not exist — so there is nothing to hang the
   * second on. The claim itself survives in the ledger and in this sheet's own
   * history tab.
   */
  assignedProvenance: ClaimProvenance | null;
  /**
   * The ticket's standing audience, or `null` when this read carried no
   * visibility row.
   *
   * ## `null` here does NOT mean "no audience"
   *
   * Every ticket has an audience — `proj_visibility` resolves one for every row
   * in the workspace, and a ticket with none would be invisible to everybody
   * including its author. So `null` can only mean **this read did not carry the
   * row**, which is what the local replica answers (the offline read models are
   * folded from the event stream, and `visibility.set` is deliberately not one
   * of the fifteen types that reducer folds — see `TicketStateDeps`' neighbour
   * in `ticket-state.ts`).
   *
   * **A body that OMITS the key is NOT this `null`, and it is refused.** The
   * route emits the row on every answer, so `mapTicketVisibility` throws by path
   * name rather than answering `null` — precisely so that "the field was
   * missing" cannot arrive wearing the one meaning `null` is reserved for.
   * ⚠ An earlier draft of this docblock said `null` is *"what any body without a
   * `ticket` key means"*, which is the opposite of what the mapper beside it
   * does. Corrected here rather than deleted, because the two must not drift
   * back apart.
   *
   * REQUIRED and nullable rather than optional, on the rule this module states
   * for `WorkItem.projectName`: *"an optional key would let a mapper that simply
   * forgot the field look the same as the rule applying."* A producer that
   * cannot know the mode must SAY so; it must not be able to omit the question.
   */
  visibility: TicketVisibility | null;
  parent: ParentRef;
  rollup: RollupToViewer | null;
  /**
   * The ticket's key — `CCSO-1183` — or `null` when one could not be composed.
   *
   * **This field is the whole reason the sheet's fourth crumb was not built
   * before 2026-09-20.** `Features.md` enumerated it as a display site
   * *"awaiting the key"* with the note that the key *"composes, is served and
   * is enforced; NO SCREEN RENDERS IT YET"* — and the missing half was exactly
   * this one: the number is a fact about the ledger's own order
   * (`read/ticket-numbers.ts`), so no client can compose the key from what it
   * holds, and no read carried it until this one did.
   *
   * ## Why `null` and not a refusal
   *
   * `read/ticket-numbers.ts` records the ruling: *"a key is not worth refusing a
   * ticket read over, and inventing a number would make the key name a ticket
   * that does not exist."* So a ticket whose creation position is outside the
   * snapshot the number is derived from answers `null` here, and the crumb
   * renders an absence rather than a key assembled from a hole. The two
   * prefixes are checked the same way and for the same reason: a workspace with
   * no `workspace.created` at all, or a project absent from the prefix map,
   * leaves the key uncomposed rather than half-composed.
   *
   * ⚠ **A client must NOT fall back to `state.id` when this is `null`.** A ULID
   * is not a key; printing one where a key goes would answer the crumb's
   * question with a different kind of thing, which is the substitution
   * `my-work.tsx`'s *"id-only rather than blank"* rule does NOT license — that
   * rule is for a SERVED withheld name, and this absence is a derivation this
   * read could not complete.
   *
   * REQUIRED and nullable rather than optional, on this module's standing rule
   * for `visibility` above: an optional key would let a producer that forgot
   * the field look identical to one reporting an uncomposable key.
   */
  key: string | null;
  /**
   * The ticket's GRANDPARENT — the nearest PROPER ancestor whose type carries
   * the workspace's epic rank — for the sheet's breadcrumb chain, or `null`
   * when there is none.
   *
   * ## Why this is a READ and not a client-side walk
   *
   * The sheet holds `parent` (one hop) and the workspace's ticket types (it
   * reads them for the subtask form), so in principle it could climb. It must
   * not: each hop is a round trip, a hop through an ancestor this viewer may
   * not see has to be gated per ancestor, and the offline replica would answer
   * a different chain from the online one. The server already resolves this
   * question for a whole page (`routes/list.ts`) and now resolves it for one
   * ticket through the SAME `canSee` the `parent` arm above uses.
   *
   * ## PROPER ancestor, unlike the board's grouping
   *
   * `epicAncestorOf` is ancestor-OR-SELF, because a board lane legitimately
   * groups an epic's own card under that epic. A crumb is not a lane: the
   * chain names the layers ABOVE the ticket, so a ticket that IS an epic must
   * not appear as its own grandparent. The walk starts at `parentId`.
   *
   * The three answers are `ParentRef`'s three — visible, restricted, none —
   * minus the visibility row the client never reads. `mapParentRef` maps it
   * unchanged.
   */
  epic: ParentRef;
  /**
   * Drafts plan, Task 8: `true` exactly when the ticket is an unpublished draft the reader may open (its author).
   * Mapped from `ticketState.draft` (`mapTicketRead`), never read from a second wire field. Absent for every
   * other ticket, so a published ticket's read is byte-identical to what it was.
   */
  draft?: true;
};

/** Plan 3's history event: the ledger filtered, both clocks, no summarising. */
export type TicketHistoryEvent = {
  id: string;
  type: string;
  version: number;
  payload: unknown;
  actorId: string;
  origin: string;
  clientTime: string;
  serverTime: string;
  seq: number;
  /**
   * Link events only (typed-links T4's history route): the other end's key,
   * `null` when the server withheld a target this viewer cannot see, absent
   * when this event was not labelled (any other type, or an older server).
   */
  linkTarget?: { key: string | null } | null;
  /**
   * Flow-caused events only (wtg2 T17's History route): the key of the ticket the cause names (the finished source, or
   * the Decision), `null` when the server withheld a ticket this viewer cannot see (and nulled the cause's ids), absent
   * for an event with no flow cause, an older server, or the offline replica (all three read as "cannot name it").
   */
  causeTicket?: { key: string | null } | null;
  /**
   * Link events only (drafts T6 FIX 1): which way the link reads from THIS
   * ticket. `'in'` is a draft-side `from` entry on a published draft's stream
   * ("is blocked by"), `'out'` every other link. Absent from an older server
   * or on any other type, and `describeEvent` reads that as `'out'`.
   */
  linkDirection?: 'out' | 'in';
};

/**
 * One typed link as a ticket's Links section reads it (typed-links T4; spec A
 * §2.4), from either end: `direction: 'out'` is stored on this ticket, `'in'`
 * on the other. REDECLARES the server's `TicketLinkWire`
 * (`apps/server/src/read/ticket-links.ts`), which this package cannot import.
 * Only links whose other end the viewer can see exist; `key` is `null` offline.
 */
export type TicketLinkView = {
  kind: TicketLinkKind;
  direction: 'out' | 'in';
  ticket: { id: string; projectId: string; key: string | null; title: string; stateCategory: StateCategory };
  /** A `leads_to` branch name (workflow-timeline-graphs LK-2), in both directions; ABSENT when none. */
  label?: string;
};

export type WorkItem = {
  ticketId: string;
  workspaceId: string;
  projectId: string;
  /**
   * `null` when this viewer may not be told the project's NAME (rulings
   * P32/P38) — they still have `projectId`, so the item renders id-only rather
   * than blank. Nullable rather than absent, because "no name for you" is a
   * fact the renderer must be able to act on; an optional key would let a
   * mapper that simply forgot the field look the same as the rule applying.
   */
  projectName: string | null;
  title: string;
  stateId: string;
  stateName: string;
  stateCategory: StateCategory;
  stateProvenance: ClaimProvenance;
  dueDate: { date: string; claim: ClaimProvenance } | null;
};

/**
 * What a refused claim honestly has (ruling P39).
 *
 * **This is deliberately NOT a `ClaimProvenance`, and the difference is the one
 * fact a contest is about.** `ClaimProvenance` requires both clocks because a
 * committed claim HAS both: the device said when it made the claim, and the
 * server stamped when it accepted it. A contested claim was refused at the door,
 * so it was never committed and never stamped — `SubmittedEvent` is
 * `Omit<EventEnvelope, 'serverTime' | 'seq'>` by construction — and **no row in
 * this system records a server instant for the claim itself.**
 *
 * So there is no `serverTime` member at all. The two alternatives were both
 * refused in writing:
 *
 * - **Copying `contestedAt` into it** would attribute one event's instant to
 *   another — the CONTEST event's stamp presented as the claim's. That is the
 *   same move refused on the snapshot's state provenance (ruling P36's option
 *   3), and it is the one that would pass a gate.
 * - **A bare `serverTime?` on `ClaimProvenance`** would make every consumer of a
 *   REAL claim's provenance handle an absence that can never occur there, and
 *   the type would stop saying which shapes have a server instant and which
 *   cannot have one.
 *
 * `contestedAt` is carried under its own name — the server's instant for the
 * CONTEST, which is a real recorded fact about a real event — so a renderer can
 * say when the refusal was filed without any reader mistaking it for when the
 * claim was made. *If a consumer needs a server instant for a contested claim,
 * that consumer is wrong about what a contested claim is.*
 *
 * No `actorName`: unlike `ClaimProvenance`, nothing here is resolved through the
 * member roster. `renderContestedClaimText` already renders this shape's facts
 * from the raw `actorId`, which is the fallback `ClaimProvenance` documents for
 * a null name anyway.
 */
export type ContestedClaimProvenance = {
  actorId: string;
  /** The claimant's DEVICE instant, recorded on the refused envelope. */
  clientTime: string;
  /** The SERVER's instant for the `claim.contested` event — when the refusal was filed. */
  contestedAt: string;
};

export type ContestedClaim = {
  ticketId: string;
  /**
   * `null` when this viewer may no longer see the contested TICKET (ruling P40,
   * constraint b) — they still have `ticketId`, so the row renders id-only
   * rather than vanishing.
   *
   * A contest outlives the visibility of its ticket. The claim is this viewer's
   * own, so the refusal is always theirs to see; whether they may still read the
   * ticket is a separate question, answered by `canSee` at read time, and it can
   * have changed since the claim was refused. Losing the row would lose the
   * record of their own claim; inventing a title would be the disclosure.
   *
   * Nullable rather than absent, the same register as `WorkItem.projectName`:
   * "no title for you" is a fact the renderer must act on, and an optional key
   * would let a mapper that simply forgot the field look identical to the rule
   * applying.
   */
  title: string | null;
  rule: string;
  reason: string;
  claim: ContestedClaimProvenance;
};

export type MyWorkView = {
  assigned: WorkItem[];
  inTransit: WorkItem[];
  contested: ContestedClaim[];
  /**
   * Handed to this viewer BY NAME — the ticket's resolved audience lists them
   * (case 13.176). A fourth section rather than more rows in `assigned`, because
   * *you are doing this* and *you were handed this* are different claims and a
   * ticket can carry the second without the first.
   *
   * **A ticket in both is in both**, deliberately: de-duplicating would drop the
   * only claim a non-assignee can ever have. `MyWork` labels the sections so the
   * repeat reads as two facts about one errand rather than as a doubled row.
   *
   * Unlike `inTransit`, this is READ OFF THE WIRE (`MyWorkResponse.shared`) —
   * who may see a ticket is a server fact, and the replica has no visibility
   * table at all, which is why `getMyWork` refuses there outright rather than
   * serving a narrowed version of this.
   */
  shared: WorkItem[];
};

export type AttentionKind = 'overdue' | 'blocked' | 'stale' | 'due-soon' | 'contested';

/** Computed, never authored (spec §7). `claim` is the underlying claim's provenance when one exists. */
export type AttentionItem = {
  kind: AttentionKind;
  ticketId: string;
  /**
   * The workspace the item belongs to (my-work-global T3): the global My work page merges
   * every workspace's strip into one, and groups and opens each row by its OWN workspace.
   * Read off the swept card (`TicketCard.workspaceId`) or the contest row, never the
   * workspace that was asked, so a row cannot be filed under the wrong one.
   */
  workspaceId: string;
  projectId: string;
  title: string;
  reason: string;
  claim: ClaimProvenance | null;
};

export type SearchHit = {
  ticketId: string;
  projectId: string;
  title: string;
  snippet: string;
  matchedIn: 'title' | 'description' | 'comment';
  /** The ticket's key, or `null` when the ledger holds no prefix (Plan 7 Task 4, spec §14.2). */
  key: string | null;
};

/**
 * A note in a search answer, as every client view holds it (notes series,
 * Plan 3 of 6, spec §2).
 *
 * **`source` is the field that makes this a VIEW model and not the wire shape.**
 * The server's `NoteSearchHit` (`@gisik-nokma/domain`) has no such field: the
 * mode is the REQUEST's parameter, so a per-row copy on the wire would be the
 * caller's own word echoed back on every row. Here it is set from the `mode`
 * that was asked for, which is what lets the search screen label a result
 * "spelling" or "meaning" without a second call to find out which list it is in.
 *
 * The merge rule (spec §7.8) puts BOTH kinds in one list, so `source` is the
 * only thing that distinguishes them once they are merged — and it is why the
 * field is required here rather than optional.
 */
export type NoteSearchHit = {
  noteId: string;
  title: string;
  snippet: string;
  homeProjectId: string;
  scopeMode: NoteScopeMode;
  attachedTicketKeys: string[];
  authorId: string;
  updatedAt: string;
  source: 'lexical' | 'meaning';
};

export type SavedFilter = { id: string; name: string; filter: FilterSpec };

/**
 * Whether what is on screen is the user's own choice or this client's stock
 * value. One vocabulary for the whole surface: `TicketList` re-exports this
 * name rather than declaring a second spelling of it.
 */
export type PrefsOrigin = 'stored' | 'default';

/**
 * One half of an arrangement, carrying WHO chose it — and the `default` arm
 * carries NO VALUE, on purpose.
 *
 * Ruling P24 (coordination doc): server → client is not total. The client pairs
 * `{columns, grouping}` under one project key and the server keeps two parallel
 * records, so a project present in `listColumns` and absent from `grouping` has
 * no faithful representation as a plain pair — and *"reaching for
 * `DEFAULT_VIEW_PREFS` there invents a preference the user never set … a project
 * missing from `grouping` surfaces as **not set**, never as a default wearing a
 * user's authority."*
 *
 * A `{ value, origin }` record would express that and still let a consumer read
 * `.value` while ignoring `.origin` — the ruling would hold by convention, which
 * is the same standing the substitution had before it was caught. Here the
 * `default` arm has no `value` member at all, so reading a value without first
 * narrowing on `origin` is a COMPILE ERROR, and the only way to put a stock
 * value on screen is to reach for `DEFAULT_LIST_COLUMNS` / `DEFAULT_GROUPING`
 * by name, with the origin in hand to say so.
 */
export type Chosen<T> = { origin: 'stored'; value: T } | { origin: 'default' };

export type ProjectViewPrefs = { columns: Chosen<ListColumnId[]>; grouping: Chosen<Grouping> };

/**
 * Server-owned per-user rows, NOT ledger events (amendment 14). View
 * preferences arrange truth; they never change it — proven in Task 10.
 */
export type UserPreferences = {
  version: 1;
  projects: Record<string, ProjectViewPrefs>;
  savedFilters: SavedFilter[];
};

/**
 * A workspace's own thresholds and auto-close window (second wave, Task 6) —
 * what `/settings`'s Workspace tab shows and what the attention strip's reasons
 * are computed from server-side.
 *
 * `autoCloseAfterDays: number | null` is the whole reason this type exists as a
 * client type rather than the domain's `WorkspaceSettings` being re-used
 * directly: the field is a UNION of "a number of days" and "off", and `null` is
 * a CLAIM rather than an absence. The settings form renders `null` as the `Off`
 * checkbox being ticked — not as an empty input, and not as a zero — so a mapper
 * that normalised it away would put the form one state behind the server.
 *
 * `provenance` is the DOMAIN's shape, whole: `null` means nobody has ever
 * claimed these settings and the numbers above are defaults rather than choices,
 * which is the distinction the server keeps (`provenance: null`) and which this
 * client would destroy by substituting an actor.
 */
export type WorkspaceSettings = {
  staleDays: number;
  dueSoonDays: number;
  autoCloseAfterDays: number | null;
  provenance: ClaimProvenance | null;
};

/**
 * The stock arrangement's VALUES — what a view renders when the user has chosen
 * nothing. Split out from `DEFAULT_VIEW_PREFS` because the two are different
 * facts and fusing them is what let a default wear a user's authority: these
 * constants are a client's stock answer, `DEFAULT_VIEW_PREFS` is the statement
 * that NOTHING IS SET. A consumer that wants the former must name it.
 */
export const DEFAULT_LIST_COLUMNS: ListColumnId[] = ['status', 'assignee', 'dueDate', 'progress'];
export const DEFAULT_GROUPING: Grouping = 'epic';

/** Neither half chosen — the arrangement of a project nobody has arranged. */
export const DEFAULT_VIEW_PREFS: ProjectViewPrefs = {
  columns: { origin: 'default' },
  grouping: { origin: 'default' },
};

/**
 * The PROJECT-level origin, derived from the halves and stored nowhere.
 *
 * `'default'` means the user has arranged NEITHER half — which, coming out of
 * `mapPreferences`, is exactly the project that appears in neither of the
 * server's two records, i.e. the project absent from the document. Kept as one
 * exported function because both `useTicketList` and `TicketList` need the rule
 * and a second copy of it is how the two would come to disagree.
 */
export function prefsOriginOf(prefs: ProjectViewPrefs): PrefsOrigin {
  return prefs.columns.origin === 'stored' || prefs.grouping.origin === 'stored'
    ? 'stored'
    : 'default';
}

/**
 * One row of the Drafts page (drafts plan, Task 8). Never carries a key: a draft has none. `projectName` and
 * `attachmentCount` are `null` when the source cannot say (the offline copy has neither); `pending` is true while a
 * claim about the draft is still in transit.
 */
export type DraftRow = {
  ticketId: string;
  projectId: string;
  projectName: string | null;
  typeId: string;
  title: string;
  parentId: string | null;
  updatedAt: string;
  attachmentCount: number | null;
  pending: boolean;
};
