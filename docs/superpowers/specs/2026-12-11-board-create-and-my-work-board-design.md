# Create in every column, born-finished tickets, and My work as a board

Status: owner-approved direction, 2026-12-11. Inputs:
- The owner approved the mockup at https://claude.ai/artifact/NdYamrH8MpRuPAvqAJrHr6 ("my work looks good. make that").
- The owner's request: "create ticket button … at the bottom of the list of each status … even if they already have tickets … in the new My work section as well … tasks created from my work will be automatically assigned to themselves, unless they manually assign it to someone else".
- The owner ruled "Allow creating into Done" (AskUserQuestion, 2026-12-11).

Ships on `release/workflow-graph`.

## R1. A ticket may be created directly in a finished (terminal) state

Today `isCreatableState` (`packages/domain/src/workflow-helpers.ts:45`) refuses Backlog, terminal states, and states with `creatable: false`. It is enforced in:
- `ticket-state.ts:223` (domain reducer);
- `rule-engine/checks/hierarchy.ts:115`;
- `app-core/precheck.ts:421`;
- `server routes/board.ts:168` and the web project `page.tsx:2004` (the `creatable` flag on columns);
- the replica (`replica-data-source.ts:1781`).

Change: a **terminal** state becomes creatable. **Backlog** stays not creatable, and so does any state with `creatable: false` (a workflow author's explicit choice).

Semantics of a born-finished ticket. One rule: it is exactly as if the ticket were created in the initial state and immediately finished by the same person at the same instant, minus the intermediate history. Concretely:
- **Closed bookkeeping:** whatever a normal finish sets (closedAt / resolution 'done', the projection's closed columns, rollup counts) is set at creation. Find every place the fold or projections derive "finished" from a transition and make `ticket.created` in a terminal state produce the same derived state. A census (grep `category === 'terminal'` readers plus the 29.150 terminal-category census) decides which readers need it.
- **Work periods / actual dates (WTG P2 T9):** no work period. The ticket never started, so `actual` is null. Planned dates stay whatever the dialog set.
- **Flow (leads_to) promotion (P2 T13/T14):** a born-finished ticket that leads to others counts as a finished source. The promoter or sweep treats it the same as a ticket finished by a transition, so the next step can auto-promote. Test this.
- **Hierarchy rules:** creating a born-finished CHILD under a finished parent is allowed (a finished child does not reopen anything). Creating a born-finished PARENT with open children is impossible at creation (it has no children yet). The reopen-for-child rules are unchanged.
- **Decisions:** a Decision (type `decision`) can NOT be born finished, because its finish is the act of deciding. Refuse with a clear rule code and sentence. Wait-for-all is unaffected.
- **Drafts:** a draft can be created in a terminal state only if publish handles it. Otherwise refuse born-finished drafts with a clear sentence. Decide in the plan by reading drafts publish (D5).
- **History:** "Created in Done" (state name), one entry. No "Moved to …" entry.
- **Notifications and attention:** no "assigned" or "flow-ready" noise beyond what a normal create plus finish would send. Never "stale" or "overdue" (it is closed).
- **MCP:** `create_ticket` accepts a terminal state. Update its description, the D2 audit and the manual.
- **Undo / reopen:** reopening works exactly as for any finished ticket.

## R2. "+ Create ticket" at the bottom of every column that can take a ticket

The project board (`packages/app-core/src/views/board.tsx`; web project page) gets one "+ Create ticket" control at the BOTTOM of every column whose state is creatable after R1. That is every state except Backlog and `creatable: false` states. It shows whether or not the column has tickets.
- It calls the existing `onCreateTicket({ workflowId, stateId })`, so the dialog opens with that column's state preselected.
- The empty-column message stays ("No tickets in this column." / the Epics variant). The empty column's separate "Create ticket" button is replaced by the shared bottom control, so there is one control, not two.
- Phone: the same control at the end of each column, or of the state tab's list.
- Accessible name "Create ticket in <state>", 44 px target, keyboard reachable.

## R3. My work moves next to Notes and becomes a board (the approved mockup)

**Nav:** the My work link leaves the left nav and sits in the corner immediately before Notes. It is shown whenever signed in and goes to the global `/my-work`. Phone bottom bar: My work sits next to Notes (read the real bottom bar first and keep its other items).

**Page:**
- Title row with a **Board | List** switch. Board is the default; the choice is remembered per browser.
- The Show filters and Needs your attention are unchanged.
- **Board:** one band per workspace (labelled "Workspace", name, counts). Inside, one block per project (labelled "Project", name, "Workflow: <name>" chip, "Open project board →"). Its columns are that project's workflow states in order, each column with its category dot, count, cards and the R2 "+ Create ticket" at the bottom.
  - Cards: key, title, the due / started line, and the attention flag (Stale / Overdue / Blocked / Due soon) when present.
  - Which tickets: those the Show filters select (default: Assigned to me), the same set the list shows.
  - Empty columns show "Nothing here."
- **List:** today's grouped or flat list, unchanged.
- My claims in transit and My contested claims are unchanged, below.
- **Phone:** a workspace band, then per project its states as tabs ("Doing · 1") with that state's cards and the + at the end.

**Create from My work:** the dialog opens with the project, workflow and state preselected, and the **assignee preselected to the signed-in person**. The person can change it to someone else or to nobody before creating. Creating from the project board keeps today's default (no assignee).

**Privacy:** the board shows only tickets the existing My work reads return (viewer-scoped). It adds no new unbound read. The workspace and project names come from the same reads.

## Out of scope
Drag and drop between columns on My work, and changing the Show filter semantics.

## Tasks
- **A (domain/server):** R1 + tests + census + MCP + manual + catalogue (new test-case ids).
- **B (board):** R2 on the project board, web + phone.
- **C (My work):** R3, reusing B's column component and its + control. C depends on B.
