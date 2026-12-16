# §16 — the remaining doors

**Opened 2026-09-19 on the owner's ruling.** **`§13` IS CLOSED TO NEW IDS:** its remaining window is
`13.990`–`13.993`, `13.995`–`13.998` and `13.999`, and all of it sits inside executor 2's exhausted
block. **Nothing may be minted there, and nothing may be borrowed from it.**

**Why a new section rather than a wider pattern.** The next id after §13's window is four digits, and this
repo already documents `13.9999` — a user-agent pixel value — as a counting trap that has fooled a count
once before. Widening the id pattern to reach four digits would move that trap inside the guard instead of
leaving it outside, so the section was opened.

## THE BLOCKS — take from yours, never from the tip

| lane | block |
|---|---|
| **exec 1** | `16.1`–`16.30`, **then `16.32`–`16.40`** (taken 2026-09-19 late for `/v1/search`), **then `16.61`–`16.71`** (the `3b` allocation, **NARROWED 2026-09-21 — see the reallocation note below**), **then `16.81`–`16.99`** (taken 2026-09-20 for the sheet prototype parity) — of which **`16.96`–`16.99` are MINTED 2026-09-20 for the attachments leak** and **`16.91`–`16.95` are MINTED 2026-09-20 for the Add-subtask affordance**. ⚠ **THE BLOCK `16.81`–`16.99` IS NOW FULLY SPENT**; exec 1's next free ids are `16.63`–`16.71` (of which only `16.61`–`16.62` are minted) |
| **exec 2** | **`16.41`–`16.60`** (`16.31` spent on the evidence upload; `16.32`–`16.40` reallocated to exec 1) — ⚠ **`16.88`–`16.90` were minted from exec 1's block by the soft-delete lane on 2026-09-20, and its merged handoff records `16.88`–`16.99` as THAT lane's block**, which overlaps exec 1's. **The controller corrected the spent set (exec 1's next free is `16.91` — ⚠ **a reading SUPERSEDED by the reallocation note below**); the OVERLAP is flagged to the owner, not resolved here.** It is why the attachments lane minted from the TOP of the shared block instead of `16.91`: `16.91` is inside both claims and is the one id that can collide, and `exec2/comment-thread` was live in the tree at the time — **then `16.72`–`16.80`** (**REALLOCATED to exec 2 on 2026-09-21 — see the reallocation note below**), of which **`16.72`–`16.75` are MINTED 2026-09-21 for the comment thread** and **`16.76`–`16.80` are MINTED 2026-09-21 for the markdown-editing item** (the seeds parsed + `markdownLinks` on) — ⚠ **so exec 2's block is now FULLY SPENT and its next free ids are NOT `16.81`–`16.99` (exec 1's, fully spent too): it must be reallocated by the controller before the next mint** |
| **priority built-in** (`docs/superpowers/plans/2026-09-22-priority-builtin.md`, #672) | **`16.100`–`16.109`** — the sheet's Priority editor and Start row (Task 7 of that plan); allocated 2026-09-22 against the catalogue tip `16.99`. ⚠ `16.100` also appears in this file's own prose above and in `17-open-work.md` as a WIDTH example, not a case — a line-head declaration is the only claim |
| **sheet prototype parity** (`docs/superpowers/specs/2026-09-22-sheet-prototype-parity-design.md`, branch `owner/sheet-prototype-parity`) | **`16.110`–`16.129`** — allocated 2026-09-22 by the owner-side session, directly after the priority block. **Minted by lane B (`rel/sheet-parity-b`, the comments block): `16.126` and `16.128`.** ⚠ **`16.127` WAS RESERVED AND HELD, AND IS NOW MINTED (2026-09-22, by the tail lane):** it is *the posting sentence is handed to the composer as its footer note, and the thread draws no second copy*, and it could not be written until the sheet's comment `EditorSlot` mount passed `footerNote` in `ticket-sheet.tsx` — the collision surface lane B was barred from. Its entry below is `✅`; the reservation is discharged rather than left standing. **Next free: `16.129`.** ⚠ **MINTED 2026-09-22 by the tail lane (`rel/sheet-parity-tail`, Tasks 3, 4, 6, 8 and the held half of 7): `16.110`–`16.112` (Task 3 — the chips line, the parent line, the third tab), with `16.113`–`16.117` (Task 4), `16.123`–`16.125` (Task 6) and `16.127` (the held half of Task 7, un-held once the sheet's comment mount could pass `footerNote`) landing in this same lane's later commits. So this row's ids are now SPENT and `16.129` is the only free one.** ⚠ **AND `16.129` WAS TAKEN 2026-09-22 by the same tail lane**, as the witness for the grid's tint seam — minted when the constant it guards was measured unconstrained (`160/160` green under a mutation that ships a doubled band), and whose first run then caught a real off-by-one in the loop's tint index. **THE BLOCK IS NOW FULLY SPENT: `16.110`–`16.129` is exhausted and any further case needs a controller reallocation.** |

**✅ ANSWERED 2026-09-21 21:0x — THE PROPERTIES WERE MINTED IN §17, NOT HERE, AND THIS NOTE IS KEPT AS THE RECORD OF WHY (lane ds3 / batch B08).** The controller allocated `17.021`–`17.040` to this lane and directed the mint into `test-cases/17-open-work.md`; F3 is `17.021` and V4 is `17.022`, and each entry names **the §16 door it belongs to** (the comment thread, case `16.74`) so a reader arriving from this file's comments-thread section can find them. **§16 was not touched to mint them.** Original request follows, because a note that is deleted rather than discharged is how the next lane concludes the rule was never applied:

**⚠ A REQUEST, NOT A REALLOCATION — F3's property has no id, and this is where that is recorded (lane ds3 / batch B08, 2026-09-21).** The comment thread's body renderer was replaced (`packages/app-core/src/views/comment-body.tsx`): the composer offers bold, italic, code, link, list and quote, and the thread discarded the marks — including, worst, a link's destination, which was unrecoverable on screen. The tests for it were written and are green (`packages/app-core/test/views/comment-body.test.tsx` plus one arm in `comments-thread.test.tsx`), and **they carry a header saying the id is OWED rather than omitted** — the same discharge pattern `comments-thread.test.tsx` itself used before `16.74` was minted for it. Per this file's own rule — *"When your block is empty, STOP AND ASK. Do not mint from the tip and do not borrow a neighbour's"* — no id was minted: **exec 2's block is fully spent** (the row above says so), so the property needs a controller reallocation. The lane is ds3, which runs batch B08, whose §6 entry names the exec 2 worktree.

**⚠ REALLOCATION 2026-09-21, MADE BY THE CONTROLLER — the `3b` tail was a STALE RESERVATION, not a claim: exec 1 `16.61`–`16.80` → exec 1 `16.61`–`16.71`, exec 2 `16.72`–`16.80`.** ⚠ **THE AUTHORITY IS NAMED BECAUSE IT IS THE POINT: a lane may not reallocate its own block, and this file — not a handoff and not a message — is what a minting session trusts.** The `16.61`–`16.80` reservation was taken 2026-09-20 *for* `hig-per-screen/3b`, and **that block is 26/26 done** — so the reservation's purpose was complete, and **its eighteen unminted ids were a reservation nothing was waiting on rather than a claim to them**. Nine were reallocated to exec 2, which had no ids at all, leaving exec 1 `16.63`–`16.71`. ⚠ **THIS SENTENCE SAID THE OPPOSITE UNTIL CYCLE 30 LANDED, AND THE SUPERSESSION IS KEPT RATHER THAN ERASED.** It read *"`docs/lanes/controller-state.md` carries no entry for this reallocation … this entry is its only in-repo record"* — true when written, and **falsified by the controller 45 minutes later** when cycle 30 §3 recorded the identical split (`16.63`–`16.71` / `16.72`–`16.80` / exec 3 `17.001`–`17.020`). **A negative about another file cannot survive that file being written, and a lane cannot hold it.** ⚠ **ONE SURFACE IS STILL STALE, AND IT IS NOT THE CONTROLLER'S**: `docs/lanes/executor-state.md:31` — exec 1's LIVE top block — still reads *"exec 1's next free ids are **`16.63`–`16.80`**. The table in `test-cases/16-remaining-doors.md` says so"*, so it now refutes itself at the very line it cites. **That file is another lane's; named here with its owner rather than edited across lanes.** **Corrected here AND in the `3b` block heading below, in the same action** — which is this table's own rule, stated in the paragraph that follows.

**⚠ AND EXEC 1 SPENT NINE OF THOSE ELEVEN ON 2026-09-20: `16.63`–`16.71` are MINTED** for the breadcrumb ancestor chain and the parent-indicator merge, so **exec 1 has NO free ids left in this block and must ASK before minting.** ⚠ This lane had already minted to `16.75` when the 2026-09-21 reallocation arrived and **brought the work back inside the block by grouping arms of one property under one id — never by dropping an assertion.**
**⚠ THIS TABLE IS THE ALLOCATION, AND IT EXPIRES.** It read `exec 2: 16.31–16.60` for about forty
minutes on 2026-09-19 and was wrong for that whole time, because the controller reallocated in a message
rather than in this file — **and a table a minting session trusts is exactly the artifact that must not
be corrected only in prose elsewhere.** A number is a reading; a block lasts longer; **a block still
expires when the controller reallocates.** Re-read it before minting, and **if your own allocation
changes, change it HERE in the same action** — not only in a handoff, a queue note or a message.

**When your block is empty, STOP AND ASK.** Do not mint from the tip and do not borrow a neighbour's —
that is the rule whose breach made §13 go red twice.

## The id shape is `16.N`, with NO zero padding

`16.1`, `16.2`, … `16.30`. **Do not reintroduce the `{3}` width** that §13 used: that width existed to
stop `13.99` sorting above `13.649`, and ids here are not padded, so importing it would be the truncation
trap in a new costume. ⚠ **READ THE SCOPE WORD THAT WAS MISSING FROM THIS SENTENCE (added 2026-09-20,
executor 1, on cycle 29 §3):** the trap it names is **MIXING two widths inside ONE section** — `16.100`
sorting below `16.99` — and it is **NOT a prohibition on padding as such**. Beside a padded `17.NNN` this
read as forbidding §17's shape, and it does not. **§13 is the proof a uniform width works:** it ran
`13.001`–`13.999` and minted 882 ids with no sort trap.

## §17's SHAPE — ruled by the owner 2026-09-20 (cycle 29), recorded here because THIS file, not the controller's, is what a minting session trusts

**§17 is uniformly 3-digit padded: `17.001`–`17.999`, ceiling 999.** §16's own minted ids stay unpadded
and are NOT renumbered — 76 of them are merged, so padding is not retro-fittable. **The rule is therefore
one width per section, and the widening that matters is the one WITHIN a section.**

**✅ §17 HAS OPENED — 2026-09-21.** The controller exercised the standing grant *"open 17 if 16 runs out"*
and §17 opens with executor 3's sheet-`Visibility` styling task; **its file is
`test-cases/17-open-work.md`**, which now carries the shape above as its own primary source, the block
table, and this lane's block (`17.001`–`17.020`, of which `17.001`–`17.006` are minted). ⚠ **A reader
measuring §16 for themselves will find ids that look "not run out", and both readings are true of
different questions:** cycle 29 (`docs/lanes/controller-state.md`) measured **23 of §16's 99 ids
UNMINTED** (`16.91`–`16.95`, `16.63`–`16.80`) while **every one of the 99 is ALLOCATED** to a lane. The
standing order says *"runs out"*; the controller read it as allocation. **Recorded with both numbers so
the next reader meets the discrepancy rather than concluding the premise was false.**

## ⚠ THREE SPELLINGS `check-case-ids` CANNOT SEE — write cases as id LINES

The guard counts **id LINES** and nothing else. All three of the following are invisible to it, each
measured on 2026-09-19:

- a case written as a markdown **table row**;
- a case written under a **`##` heading**, with the id appearing only in prose;
- a **backticked** id inside the bold — ``- ✅ **`13.989` — …`` — which *looks* exactly like a proper id
  line, because the matcher demands a digit after the asterisks and the backtick stops it at the first
  character.

**So write cases as `- **16.N** ✅ …` lines**, and after adding any, **confirm the `check-case-ids` count
moved by exactly the number you added**. A green `ok` is not evidence that the guard saw them: twelve
cases written as a table left the sweep at 2433, unchanged, and reporting `ok`.

## The evidence upload — the rule that permanently blocked a move (executor 2, 2026-09-19)

**Owner's ruling: build it.** Dispatch `CTL-DISPATCH-2026-09-19-evidence-upload.md`. **This one was a
DEFECT rather than a gap:** `require-evidence` is authorable from a shipped screen
(`add-rule-menu.tsx:6-11`), the engine enforces it, and **no surface in the product could satisfy it** —
so an admin could configure a move that nobody, ever, could make. The dialog's own fallback said so:
*"Evidence upload is not available in this build yet."*
**Id `16.31`**, from this lane's block `13.988`–`13.999` (`13.988` = E, `13.989` = the description PR).
Swept in one invocation with `13.989` as its control.

### THE DOOR, MEASURED FIRST — and it is `SERVER EXISTS → SURFACE` for the THIRD task running

1. **What the rule reads:** `evaluateRequireEvidence` reads `input.payload.evidenceAttachmentId` and
   refuses when it is blank (`packages/rule-engine/src/rules/require-evidence.ts:9-15`).
2. **The payload field already existed.** `ticketTransitionedPayloadSchema` carries it
   (`packages/domain/src/workflow.ts:186`), the sheet already forwards it (`ticket-sheet.tsx`), and the
   dialog already sets it (`transition-dialog.tsx:377`). **⚠ This citation read `:270` until independent
   review re-measured it: the line moved by this very change, and the pointer resolved to
   `cancelled = true;`. A stale citation still RESOLVES, so a reader is misled rather than corrected.**
3. **⚠ THE DEAD END WAS ONE `undefined`.** `transition-dialog.tsx` renders the file input when
   `uploadEvidence !== undefined` and the dead-end sentence when it is not — **the whole upload path was
   already built.** The web simply never passed the prop, exactly as it never passed `editorSlot`.
4. **And the door to upload to already ships:** `POST /v1/attachments`, with its one client
   `uploadAttachmentHttp(file, ticketId)` (`packages/editor/src/upload.ts:44` — the ONLY caller of that
   route anywhere in the product). **No route was added.**
5. **The server's EVIDENCE GATE settles what "evidence" means:** `gates/evidence-gate.ts:44-50` admits an
   upload only when `attachments.id = $1 AND ticket_id = $2` — the id **and the ticket**. So a real
   `attachments` row is required and **an `attachment.added` ledger claim is not**; and an uploader that
   named the wrong ticket would not merely mis-file the bytes, it would refuse the very move it was meant
   to unblock.

### ⚠ TWO THINGS THE DISPATCH DID NOT NAME

- **`BoardMoveCapability.uploadEvidence` could not carry the ticket.** `Board` is mounted for the whole
  board and holds ONE capability object for every card, so it cannot close over "the ticket" the way
  `TicketSheet` can. The prop is widened to `(file, ticketId)` and `MoveArrows` binds each card's own id.
  **The board's arrows open the SAME dialog**, so fixing only the sheet would have left a second dead end
  standing.
- **The upload could now FAIL, and nothing said so.** `transition-dialog.tsx`'s handler was
  `void uploadEvidence(file).then(…)` with **no `.catch`** — unreachable while no caller supplied an
  uploader, and reachable the moment one did. A file over the ceiling would have left a rejected promise
  nobody handled and a Move button disabled with no sentence beside it. Now caught, and split the way
  Ruling 27 splits every other outcome in that dialog: **the server refusing to store the bytes** gets
  `--server`'s tone in the server's own words, **nothing reaching a server** gets `--transport`'s.

### The cases

- **16.31** ✅ **the page supplies an uploader, so the dead end is GONE.**
  `apps/web/test/evidence-upload.test.tsx`, rendering the **REAL** page, opening a **REAL** ticket,
  driving the **REAL** dialog. Its first assertion is an **ABSENCE** — the dead-end sentence is not on the
  page — and the second follows the upload to the **shipped door**: `/v1/attachments`, `POST`, and a
  form carrying **`ticketId` = the ticket the sheet is open on**. **Mutation-witnessed:** deleting the
  prop from the page reddens both arms.
- ✅ **`3.72`'s SIX new arms** — `packages/app-core/test/views/transition-dialog.test.tsx`, every one of
  them named `16.31` so a grep for the case finds all of its witnesses. **Three were added in the first
  pass**: a refused upload states the server's reason and keeps the move blocked; an upload that never
  reached a server says that instead and never claims a verdict (**mutation-witnessed:** deleting the
  `.catch` reddens both); and **evidence attached for one move does not satisfy another**
  (**mutation-witnessed:** deleting the `[toStateId]` reset reddens it). **Three more were added by the
  review round**, each one a hole the first pass left: an upload **still in flight** when the destination
  changes must not re-arm the new move (deleting the attempt token reddens it); the instant check
  **re-asks once evidence lands**, instead of printing a refusal beside the button it contradicts
  (dropping the id from the `precheck` call reddens it); and **closing and reopening drops the
  evidence**, rather than re-arming it invisibly behind an empty file input (deleting the `!open` effect
  reddens it). Files restored byte-identical, sha printed before and after, on every mutation.

#### ⚠ Why the dialog's own suite could not have caught the defect

`transition-dialog.test.tsx` already covered **both** branches — the dead end when `uploadEvidence` is
`undefined`, and the working path when it is supplied — and **both were green while the defect was live**,
because the working path was proven against a `vi.fn()` stub. *A mocked contract is the thing that
excuses the server from existing.* The new `apps/web` case is deliberately at the CALL SITE, which is the
only place this defect was ever visible.

### What is NOT covered, named rather than implied

- **`attachment.added` is not emitted for an evidence upload.** The gate does not require it (it queries
  the `attachments` table), so the move succeeds — but the file will not appear in the ticket's
  attachment list, which is built from `attachment.added` history. **That list is one of the two gaps the
  dispatch keeps open**, so this is the known `attachments` gap rather than a new one — recorded, with an
  owner: whoever wires the sheet's `attachments` prop should decide whether an evidence upload should also
  be claimed.
- **No browser run.** The dispatch asks for one; a routed `/p/:projectId?ticket=` needs a real session
  this lane cannot reach. The `apps/web` case drives the real components in jsdom, which has **no layout
  engine** — it cannot tell a rendered control from one drawn into nothing.
- **The Drive-reference refusal is not exercised.** The gate refuses a Drive reference as evidence
  (`attachment.evidence-drive-reference`); the transition dialog offers a plain file input, so no Drive
  reference can reach it from here.
- **⚠ THE IN-APP MANUAL NOW DESCRIBES A CONTROL THE PHONE DOES NOT HAVE.** The manual and FAQ are
  compiled once (`packages/app-core/src/help/content.generated.ts`) and **rendered by mobile too**
  (`apps/mobile/src/screens/help-screen.tsx`) — but `apps/mobile/src/screens/ticket-screen.tsx` has no
  move control at all. So *"The person moving the job picks the file on the job screen"* is true on the
  web and unreachable on the phone, where the sentence it replaced (*"It does not work"*) was true
  everywhere. **Found by independent review, recorded rather than fixed:** the fix is a platform
  qualifier in the help text, and the help system has no per-platform variant today — that is a bigger
  decision than this task. **Owner: whoever next touches the help content's platform story.**
## Door D — naming a connection (executor 1, 2026-09-19) — cases `16.1`–`16.14`

**The door.** `isMcpTokens`' row carries a NAME. The prototype leads each row with one —
`Claude Desktop — Anjali`, `CI — ticket sync` (`McpTokens.dc.html:100-112`) — over a second line of the
token's own facts. Ours listed only the approval date, so a person with three connections saw three
dates. The ruled-out issue-time flow is **not required**: a name is set ABOUT a token already held, so
this is a `migration` (`mcp_tokens.name`) plus a new owner-scoped write.

**`null` is NOT NAMED, and it is not `''`** — the same distinction `proj_projects.description` draws.
Every token minted before this column existed is unnamed in exactly that sense, and the row draws
NOTHING where a name would go rather than a blank line that reads as a name of zero length.

**⚠ The write is a `PUT` on the path the DELETE already owns, and that is the CSRF story.** The route-URL
matcher in `http-origin.ts` is **path-keyed with no method in the key**, so `/v1/me/mcp-tokens/:id` was
already protected and this route is covered **by construction** — no new entry, nothing to remember.
`16.5` asserts it with a forged-`Origin` write rather than by reading the set. `PUT` rather than `PATCH`
because `HttpClient` carries no `patch` and six files in the repo satisfy its shape; widening that
interface for one route was out of this row's scope.

- **16.1** ✅ A freshly minted token is NOT NAMED: the key is present and `null`, never `''`.
- **16.2** ✅ Naming sticks, and the LIST reads it back — the row is observed by re-reading, never by the client editing its own copy.
- **16.3** ✅ Refuses a blank, a spaces-only and a 61-character name with one fixed body; accepts exactly 60; and a refused write leaves the row unnamed.
- **16.4** ✅ The SAME 404 for a token that is not yours and one that never existed — identical bodies, and the refused write leaves the real owner's name alone.
- **16.5** ✅ CSRF-protected by construction: a forged-`Origin` write is refused, writes nothing, and the same write bearer-authenticated succeeds.
- **16.6** ✅ Needs a session, and the refusal writes nothing.
- **16.7** ✅ Naming changes the NAME and nothing else the row states — `createdAt` and `lastUsedAt` are untouched, since a rename is not a use.
- **16.8** ✅ Naming your own token names no other person's.
- **16.9** ✅ A named token still never returns the credential — a write path is a new chance for it to leak.
- **16.10** ✅ The row draws the name when there is one.
- **16.11** ✅ A connection nobody named draws NO name element at all — not an empty one — and its control says `Name`. **AMENDED 2026-10-02 (23.170):** the control says `Add a name` (accessible name `Add a name to the connection created <date>`), never the bare `Name`.
- **16.12** ✅ The control sends the draft AS TYPED, addressed to that row's id, and the list is re-read.
- **16.13** ✅ A refused name keeps the editor OPEN and shows the server's own sentence, so a fixable refusal does not discard the draft.
- **16.14** ✅ Cancel closes the editor and sends the server NOTHING — not merely "the editor closed".

**Mutation witnesses, run and recorded rather than predicted.** Defeating the UPDATE's tenant clause
(`user_id = $2` → `(user_id = $2 OR true)`, which keeps the parameter USED so the failure is the
property and not a 500) reddens **16.4 alone**, with `expected 204 to be 404` — A renamed B's token.
Collapsing `name: r.name` to `name: r.name ?? ''` reddens **16.1** with `expected '' to be null`.

### What is NOT covered

- **The CSS is a judgement, not a measurement.** jsdom loads no stylesheet, so nothing here shows that the name's 600 weight, its place above the dates, or the inline editor's wrap RENDER as drawn.
- **The accessible-name baseline was NOT re-run.** The row's naming control carries an `aria-label` naming the connection (`Name the connection approved 8 Sept 2026`) because a column of identical `Rename` buttons tells a screen-reader user nothing about which renames what. That baseline is generated from a live `e2e-stack` run, so this is a PREDICTION that it moves, not a measurement — and two connections approved on the SAME day are the one pair the label cannot separate, which is stated rather than hidden.

## Door F — the SUBTASKS section (executor 1, 2026-09-19) — cases `16.15`–`16.22`

**The door.** Our sheet drew only a COUNT (`2 of 4 done`, `formatRollup`). The prototype draws a section:
a heading carrying the count, the children, an empty state, and an add row (`desktop.dc.html:1238-1265`).

**⚠ THE QUEUE'S OWN QUESTION, ANSWERED BY MEASUREMENT: this is a SURFACE, not an architecture task.**
*"If a subtask is a ticket in our model too, this is a surface over data we already have; if not, it is an
architecture question."* **A subtask IS a ticket:** `TicketState.parentId` (`ticket-state.ts:139`) with a
`ticket.reparented` fold (`:284`), served as `parentId: string | null` (`view-types.ts:266`), read into
cards (`ticket-cards.ts:175`), and already rolled up as a count (`ticket-sheet.tsx`, `formatRollup`).

**And the prop is honest, which was the measurement that decided it.** Children are DERIVED from the list
read the client already makes, and three things had to hold before that was safe — all three measured:
the read **walks the server's cursor to exhaustion** (no single-page loss); the call passes an **EMPTY
`FilterSpec`**, which means "all" and so cannot exclude a closed child; and past `LIST_ROW_CAP` (2000
rows) it **throws `ServingGapError`** — *"never 'we happened to stop'"* — so a project too large to read
completely REFUSES rather than returning a short list. **No route, no migration:** `ticket.created`
already carries `parentId` (`packages/domain/src/events/ticket-events.ts:44`).

**⚠ AND A SECOND, INDEPENDENT GUARD.** The server already sends the number — `rollup.totalChildren` counts
them all and `restrictedCount` names the ones this viewer may not see — so the derivation is RECONCILED
against it on every render, and a disagreement is **said** rather than drawn. `16.17` is what makes that
falsifiable; `16.18` is its control, without which a section that refused everything would pass.

- **16.15** ✅ Lists this ticket's children, **each with its OWN state** — the empty state's claim ("a subtask is a ticket of its own") asserted in structure, not just in words. **And the ROW is read as a row** — `textContent` exactly `Order the brochures · To do`. The first version of this case did not, and that is the whole of the defect below: it queried each span's own text, so it passed while the row rendered `Order the brochuresTo do`. Two adjacent inline spans with no text between them are ONE RUN OF GLYPHS on screen and in the accessible name, and nothing in the case read the row as anything but two independent strings. **Found by the controller's browser pass on 2026-09-20** (`HSN codes for the real catalogueWaiting`); removing the separator now reddens this case with the defect itself in the message (`expected 'Order the brochuresTo do' to be 'Order the brochures · To do'`). **The treatment is TEXT rather than a CSS gap, deliberately**: this section declares no stylesheet rule at all and jsdom has no layout engine, so a gap would have been UNMEASURABLE — the unverifiable fix and the defect are the same shape. ⚠ **AMENDED 2026-09-22 (sheet prototype parity, Task 6): the ROW IS A CARD NOW and the whole-row `textContent` string it used to assert is unreachable.** It read `toBe('Order the brochures · To do')`; a card is a title element with a meta row BENEATH it, so the same correct rendering now reads `Order the brochuresTo do · task`. **The amendment keeps the property in both halves rather than dropping it:** the title and the meta row are asserted as separate ELEMENTS (a block boundary, not a run of glyphs), and WITHIN the meta row — where the chip and the detail DO share a line — the separator is still asserted as real characters, `To do · task` and not `To dotask`. That second half is the 2026-09-20 defect's exact shape one element to the right, and mutation `M8` (the leading glyph removed from the detail string) reddens this case, `16.124` and `16.124`'s control. — **The plan's Task 6 text claimed the pre-existing subtask cases would pass unchanged; this is the one that could not, and it is recorded rather than quietly edited.**
- **16.16** ✅ The empty state draws the prototype's sentence, verbatim, when `rollup` is null (the server's own spelling for "no children at all").
- **16.17** ✅ **Refuses to render a short list:** when the rollup counts more children than were read, the section says so in the server's numbers and **draws no rows**.
- **16.18** ✅ The control for 16.17 — with the count AGREEING, the list IS drawn and no refusal appears.
- **16.19** ✅ Lists **only this ticket's** children: a sibling's child in the same project is not one of them.
- **16.20** ✅ **Add subtask** sends `ticket.created` with **this ticket as `parentId`**, the title **as typed**, and `start: 'focus'` — the prototype births a subtask in the workflow's first state (`col: states[0].key`). **The form NAMES the type it will file (E5-22, 2026-09-21):** the child's type is `subtaskTypeFor`'s choice and the render said nothing about it — rule 1 takes the built-in `task` whenever it is legal, so under an Epic (rank 1) the child is a Task and the Story rank between them is SKIPPED — silently. The form now carries *"Adds a Task."*, asserted against the SAME type the submitted event carries rather than a retyped literal, so the sentence and the button cannot drift.
- **16.21** ✅ A refused title shows the **server's own sentence** and **keeps** what was typed. An `invalid` answer carries `message`, not `reason` — reading the wrong arm renders `undefined`.
- **16.22** ✅ **DRAWS the prototype's `Subtask of {parent}` chip — FLIPPED 2026-09-20.** The superseded claim is kept beside it because it is why the flip is a decision rather than a drift: *"Does **not** draw the prototype's `Subtask of {parent}` chip — out of the dispatch's row, and this case exists so adding it later is a decision rather than a drift."* The owner ruled it IN and the same id now records the decision. The owner ruled it IN, and the same id now records the decision, updated rather than deleted, which is exactly what a negative witness exists for. It also carries the OTHER ARM of the same property: a ticket with NO parent draws no chip at all, so "the chip appears exactly when there is a parent" is one assertion rather than a presence test a root ticket would also satisfy.

**Mutation witnesses, run and recorded rather than predicted.** Defeating the reconciliation
(`subtasksIncomplete = false && …`) reddens **16.17 alone**. Dropping the parent from the add payload
(`parentId: null`) reddens **16.20 alone**, on the payload comparison.

**⚠ A defect the cases found, recorded because it is a live trap in this file.** The subtasks live query
was first keyed `${ticketId}:subtasks`, which registers on the first render — while the ticket read is
still null — runs once, answers `[]`, and **never re-runs**, because nothing in the key changes when the
ticket arrives. Four cases caught it (they passed children in and the section listed none). The fix keys
on the **project id**, which only exists once the ticket has landed — the same dodge the workflow query
one screen up makes with `workflowId@version`.

### What is NOT covered

- **The CSS is not measured.** jsdom loads no stylesheet, so nothing here shows that the section's heading, list or add row RENDER as the prototype draws them.
- **The `Subtask of {parent}` chip is out of scope**, not tested and not built — see `16.22`, which asserted its ABSENCE rather than its behaviour — **UNTIL 2026-09-20, when the chip was ruled in and built; its behaviours are `16.38`–`16.40` below, and `16.22` flipped to assert its presence.**
- **The paste/move of a child between parents is not covered.** `ticket.reparented` exists and moves `parentId`, but nothing in this row changes a child's parent, so `16.19`'s filter is asserted for the CREATE path only.

## Door G — Priority, Due, Start and Type as rows (executor 1, 2026-09-19; extended 2026-09-22) — cases `16.23`–`16.30`, `16.100`–`16.105`

**The classification came first, and it is the deliverable the dispatch demanded.** The queue's row G
warns this is *"a difference in what the sheet CLAIMS TO BE, not just layout"*, and asks which of the
three are domain concepts, which are conventions, and which would need new schema. **Measured, not
inferred from the prototype:**

| field | bucket | evidence |
|---|---|---|
| **Type** | a **DOMAIN CONCEPT** | `TicketState.typeId` (`entity-state.ts:29`). Its NAME is not on the ticket; it comes from the ladder the sheet now reads — `getTicketTypes(workspaceId)` (`data-source.ts:147`), which already ships. |
| **Due** | a **DOMAIN CONCEPT** and a **BUILT-IN field** | `ticket-events.ts:66`: *"built-ins title/description/dueDate/startDate ride this same event"*. Typed `{date, note?}`, own schema, on `WorkItem` as `{date, claim} \| null`, and in `DEFAULT_LIST_COLUMNS`. Read through `dateClaimOf`, the declared single source of dates. |
| **Priority** | ⚠ **a CUSTOM-FIELD CONVENTION *when this table was written*, and a BUILT-IN since spec 2026-09-22** | The measurement stood when taken: **zero hits for `priority` in `packages/domain`**, against 9 files for `assignee` and 6 for `dueDate` in the same run. The owner's 2026-09-22 ruling made it the fifth built-in — `BUILTIN_FIELD_IDS`, `PRIORITIES`/`DEFAULT_PRIORITY`, a claim the REDUCER writes on `ticket.created` — so the zero is now a historical reading, and the row is an editor. **This table is kept with the superseded value struck rather than deleted**, because the classification was the deliverable the dispatch demanded and a table silently rewritten reads as though it had always said so. |
| **Start** | a **DOMAIN CONCEPT** and a **BUILT-IN field** — and it was on every ticket while this door was being built | Same line of `ticket-events.ts` as Due, and named in it. **It has no row in the table above because door G never drew it** — the gap spec 2026-09-22 closes. It reads through the same `dateClaimOf`, and it is Due's twin in every respect the spec names. |

**⛔ No migration, no route, no new schema** — so nothing here was a stop-and-ask.

**⚠ And two of the prototype's three are EDITORS there, which is a separate door.**
`desktop.dc.html:1192-1205` draws Priority as a segmented control whose options carry `on-click`
handlers, and Due as an `<input type="date">` **with a note line**; only Type is read-only
(`<span>{{ sheetType }}</span>`). The dispatch's scope is *the three ROWS … not editing them*, so
**this is the read half** and the editors are named as an unbuilt door. `16.29` asserts the read-only
half, the same way `16.22` ASSERTED F's chip absence. **(The door was built in two rulings, below —
E5-6 for Due, spec 2026-09-22 for Priority and Start. `16.29` was amended both times rather than
retired, which is the point of the sentence above.)**

**✅ THE DUE HALF OF THAT DOOR WAS BUILT BY RULING E5-6 (release 2026-09-22, batch B13).** The record
above is kept rather than deleted because it is what the ruling overrode: every surface in this product
READS a due date — My Work's overdue count, the List's due column, the Calendar, the Timeline, the
due-soon notification — and until E5-6 none could SET one, so the fact was visible in four places and
claimable in none. The job panel's **Due** row is now a date box mirroring the export's own
(`desktop.dc.html:3599`: `{ due: v || null }` — an emptied control CLEARS the claim, which is
`value: null` on `ticket.field_set`). The editor's write behaviour is **`13.1178`**.

**✅ AND THE DOOR IS NOW CLOSED — spec 2026-09-22 made PRIORITY an editor and gave START a row.** The
paragraph above ended, for one release, with *"PRIORITY IS STILL THE UNBUILT DOOR and is still the read
half only"*; that sentence is now false and is replaced rather than left standing, which is the outcome
`16.29`'s own suite docblock asked for (*"16.29 asserts the READ-ONLY half so that making them editable
later is a decision rather than a drift"* — the decision was taken). Priority renders the prototype's
segmented control (`desktop.dc.html:1192-1198`) with NO clear affordance, because it is a built-in that
is always present and the engine refuses `null` for it (`field.priority-required`), and Start is a date
editor between Due and Type. **The `No priority claimed` sentence is GONE** — it was the
custom-field-convention absence and there is no longer a ticket it is true of; the row's only absence
arm now names a stale projection and says so. **Type is the ONE row left read-only**, which is exactly
what the prototype draws there.

- **16.23** ✅ All rows are drawn **ALWAYS**, even on a ticket claiming none of them — the state this task exists to end. Each absence carries its own sentence. **AMENDED 2026-09-22:** it asserted `No priority claimed` inside `field-priority`; that sentence is gone, so the case now pins only that the row is DRAWN — its control is the prototype's `tablist` named `Priority` — and adds the new **Start** row and its `No date claimed`.
- **16.24** ✅ Due renders the claimed day **and** its claim line — a value is never a standing property, the rule every other row on this sheet keeps. **AMENDED BY E5-6:** the day half used to be `getByText('30 Aug 2026')` over a read-only span; the export's row draws a date input and no such span, so it is now asserted as that control's VALUE (`toHaveValue('2026-08-30')`). The "both halves" substance is unchanged.
- **16.25** ✅ Type renders the **NAME from the workspace ladder**, not the raw id.
- **16.26** ✅ Type **falls back to the id** when the ladder does not hold it — the control for 16.25, without which a hard-coded name would pass.
- **16.27** ✅ Priority renders the claim as the **SELECTED segment**, with its claim line. **AMENDED 2026-09-22** — it read *"it is a CONVENTION, so the claimed case arrives by the ticket carrying the field"*, and the retitle is the amendment: priority is a built-in, so the claimed case is the ORDINARY one, and the value renders through the control rather than as loose text. All three segments' `aria-selected` states are asserted, not only `P1`'s, so a control that marked every segment selected — or none — cannot pass.
- **16.28** ✅ **No second row for a field that now has its own** — `dueDate` is skipped by the generic field loop, so one claim is not drawn twice. **AMENDED BY E5-6:** the "one node, not two" assertion read `getAllByText('30 Aug 2026')` with a length of 1; the day is no longer loose text on this sheet, so the same property is now asserted on the nodes the row draws — ONE date control, and NO second rendering of the day as text. **AMENDED 2026-09-22:** `startDate` joins the exclusion, asserted as `queryByTestId('field-startDate')` being null, and `field-priority` is asserted to appear exactly ONCE via `getAllByTestId` — an absence assertion would pass for a sheet that drew no priority row at all.
- **16.29** ✅ Priority, Due and Start are **EDITORS**; **Type is the one row read-only**. **AMENDED TWICE:** by E5-6 (2026-09-21) this stopped pinning a uniform read-only absence and started pinning a split, and spec 2026-09-22 took the other half of the prototype's own shape — priority's segmented control and the Start row. Each editor is asserted POSITIVELY (its own control is present) so the case cannot pass by a control silently disappearing, and Type's read-only-ness is asserted as an absence the way `16.22` does for F's chip.
- **16.30** ✅ They are drawn in the prototype's **order** — Assignee, Priority, Due, Type — compared by document position, not by markup index. **EXTENDED 2026-09-22:** Start joins the rows between Due and Type, which is where the spec places it and where its twin is. ⚠ **This case is now the RELATIVE order of four rows inside a larger grid**, and it still holds: the full order — Description above the grid, then `State · Assignee · Priority · Due · Start · Estimate · Type · Visibility` (Estimate joined between Start and Type since wtg2 T4), then Subtasks and Comments — is `16.113`'s, one case owning the whole sequence rather than this one growing a clause per row added elsewhere. Neither case subsumes the other: this one reddens if two of ITS four swap, `16.113` reddens if a row moves around them.
- **16.100** ✅ Clicking a segment other than the selected one submits exactly ONE `ticket.field_set` carrying `{ fieldId: 'priority', value }`. The payload is asserted with `toEqual`, never `toMatchObject`, so a row that re-spelled the fieldId or wrapped the level in an object is a different claim about the ledger. — `packages/app-core/test/views/ticket-sheet.test.tsx`
- **16.101** ✅ CONTROL — clicking the segment ALREADY selected submits nothing. The ledger is append-only, so a commit that changed nothing would record a claim nobody made; and there is nothing to clear to, which is why priority has no clearing gesture at all while its twin Due does. — `packages/app-core/test/views/ticket-sheet.test.tsx`
- **16.102** ✅ A REFUSED priority prints the server's own sentence beside the row and leaves the PREVIOUS segment selected — a control that adopted the refused level would be showing a value nobody recorded. — `packages/app-core/test/views/ticket-sheet.test.tsx`
- **16.103** ✅ The Start row is a date editor: a changed day submits one `ticket.field_set` carrying `{ fieldId: 'startDate', value: { date } }`, committed on blur, exactly as Due's does. — `packages/app-core/test/views/ticket-sheet.test.tsx`
- **16.104** ✅ A ticket read with NO priority claim says the projection is stale — naming the rebuild — with NO segment selected, and never says `No priority claimed` and never preselects `P2`. Preselecting the birth default would print a level with no claim line beside it, which is the reader-side default the spec rejected; this is the visible half of that rejection. — `packages/app-core/test/views/ticket-sheet.test.tsx`
- **16.105** ✅ The Start row draws its claim line when the date is claimed — `set by Anselma Marak on 18 Aug 2026` — so a date on this sheet is never a standing property. — `packages/app-core/test/views/ticket-sheet.test.tsx`
- **13.1178** ✅ **The Due row's WRITE (ruling E5-6, 2026-09-21)** — the door this record's Due half was. Committing a changed day submits exactly one `ticket.field_set` carrying `{ fieldId: 'dueDate', value: { date } }`; **clearing the box submits `value: null`** — the clearing claim, which is the export's own reading of an emptied control (`desktop.dc.html:3599`, `{ due: v || null }`), never `{ date: '' }`; and Enter commits the draft exactly as the title field's own Enter does. The id is from **B13's allocated §13 block (13.1177–13.1186)**, not from this file's 16.x series, because §13 ids became per-release-batch — the case still lives here, beside the Door G record it belongs to. **Two controls, because the write path has two ways to be wrong and one of them was, measured:** an **UNCHANGED** day sends nothing at all (this event is append-only, so a commit of the value the ticket already has would put a history line in the ticket claiming a date nobody touched), and a ticket claiming **NO** date can still be given its **first** one — the arm the defect was loudest in, since a ticket born without a due date could never acquire one before this ruling. **⚠ THE UNCHANGED CONTROL WAS VACUOUS ON ITS FIRST WRITING AND THE MUTATION WITNESS FOUND IT:** it made ONE `change` to the value the input already held, which fires no React `onChange` at all, so the draft stayed `null`, `onBlur`'s `dueDraft !== null` gate short-circuited, `submitDueDate` was never called, and the case **passed against a `submitDueDate` with its no-op guard deleted**. It now makes TWO real changes — out to a different day and back — and a THIRD case exists purely as its precondition, proving the same two-change dance reaches the write when the final value differs. **Mutation-witnessed with two distinct signatures:** dropping the clearing arm reddens the clearing case alone (`Tests 1 failed | 113 passed`), and deleting the no-op guard reddens the unchanged case alone (`Tests 1 failed | 114 passed`). — (`packages/app-core/test/views/ticket-sheet.test.tsx`)

**Mutation witnesses, run and recorded rather than predicted.** Dropping `dueDate` from the generic
loop's exclusion reddens **16.28 alone** (a second row for one claim). Removing the Type row's `??
state.typeId` fallback reddens **16.26 alone** — the row renders an empty span, which is what the
ladder-miss case would look like undetected.

**⚠ The absent copy is the prototype's own.** `No date claimed` is transcribed
(`desktop.dc.html:2362`/`:2853`/`:3587`) and is now drawn by BOTH date rows, which is the prototype's own
behaviour for the pair. **`No priority claimed` is GONE (spec 2026-09-22):** it was the same construction
for the field the prototype always has and we often did not, worded to be TRUE of a ticket whose type
declares no such field — and there is no longer such a ticket, since every `ticket.created` writes a
claim. The row's only absence arm now reports a stale projection and names the repair, which is the one
condition that can still produce a missing claim.

**⚠ And the claim line uses the sheet's OWN wording.** The first draft said `claimed by …`; every other
field row on this sheet says `set by …`, and one surface with two provenance phrasings is the drift this
file's claim-line comment exists to prevent. The ABSENT copy stays the prototype's, because that
sentence is about the DATE and the claim line is about the ACTOR.

### What is NOT covered

- **The DUE editor was not built HERE, and is built now (ruling E5-6).** This bullet used to read *"the two editors are NOT built. Priority and Due are read-only rows here"*. **Due is no longer read-only** — the job panel's Due row is a date box, mirroring the export's own (`desktop.dc.html:1199-1203`, and `:3599` for the clearing semantics), asserted by `13.1178`; `16.24`, `16.28` and `16.29` were amended in that change set rather than left pinning a rendering the door replaces. **Priority is STILL not built** and remains a read-only row — Priority as a segmented control is a separate door, named and not taken, and `16.29` still asserts that absence rather than describing it.
- **The CSS is not measured.** jsdom loads no stylesheet.
- **`pendingFieldIds` is empty.** `ClientStateCache` exposes no pending surface (measured), so the Due row does not badge an in-flight claim. The sheet's other field rows do not badge one either — this is stated because an empty list is a value, not a placeholder.
## Door — `/v1/search`: `matchedIn` becomes derivable (executor 1, 2026-09-19) — cases `16.32`–`16.37`

**The owner's ruling, verbatim: _change the query so `matchedIn` is derivable._**

**The door.** `GET /v1/search` squashed three columns into one headline —
`ts_headline(cfg, s.title || ' — ' || s.description || ' — ' || s.comments, …) AS snippet` — so **which field
matched was not recoverable**, and the client REFUSED the answer rather than invent it
(`mapSearchHits(_raw): never`, registered in `SERVING_GAPS`). **⚠ And the distinction was in the data all
along:** `proj_search` stores the three columns separately and its generated `tsv` already weights them apart
(`setweight(… 'A') || setweight(… 'B') || setweight(… 'C')`). **No column, no migration — the SELECT was
throwing away what the projection had kept.**

**The derivation, and why this one:** **one `@@` per column, in a `CASE`.** Three `ts_headline` calls would
answer the same question at three times the cost and three ways for the snippet to disagree with the field;
one predicate per column asks exactly "did THIS column match" and nothing else. `setweight(…) @@ q` is
equivalent to `to_tsvector(…) @@ q` — weights affect RANKING, never MATCHING — so the three predicates
partition the very vector the `WHERE` already tested, and `ELSE` is a floor rather than a case (`16.37`).

**⚠ `matchedIn` IS ONE VALUE, SO THE PRECEDENCE IS A DECISION: title → description → comment.** That is the
order the weights already imply (A, B, C), and it is stated in the `CASE` so it is a rule rather than an
accident of how the expression was written. `16.34` and `16.35` measure both rungs.

**⚠ AND THE SNIPPET IS STILL COMBINED — deliberately.** Narrowing the headline to the matched column would
have been the easy way to make `matchedIn` "obvious", and it strips a comment's words out of the window,
which is the feature's reason to exist: a comment is where people put what they would not put in a title.
`16.36` is the case that would redden if someone narrowed it.

- **16.32** ✅ A description-only match answers `description` — and the word is in **no title anywhere**, so a constant answer fails it.
- **16.33** ✅ **The derivation is PER ROW**: one `quokka` query answers `title` for one hit and `comment` for another, in one run.
- **16.34** ✅ **PRECEDENCE rung one**: a ticket matching in TITLE **and** DESCRIPTION answers `title`.
- **16.35** ✅ **PRECEDENCE rung two**: a ticket matching in DESCRIPTION **and** COMMENT answers `description`.
- **16.36** ✅ **The snippet stays COMBINED**: a comment match still shows its comment's words, and a title match its own.
- **16.37** ✅ **The partition has no gap**: every hit of a broad query carries a value from the closed union, and all of them are `title` for a title-indexed word.

**Mutation witnesses, run and recorded rather than predicted.** Inverting the `CASE`'s precedence reddens
**16.34 alone** (`expected 'description' to be 'title'`). Making the answer a constant reddens **16.32, 16.33
and 16.35** — exactly the three cases that name a non-title column — while `16.34`, `16.36` and `16.37`
correctly stay green, because a constant `'title'` satisfies them.

**⚠ TWO EXISTING CASES WERE INVERTED RATHER THAN DELETED** (7.189's rule, which this repo applies): the app
core unit case `3.39` (*"search refuses, naming 1 absent fact"*) and the server contract case
(*"DATA GAP — `matchedIn` is on no hit"*). Both read the opposite way and now assert the field ARRIVES —
**and `3.39`'s register assertion became `[]`, because `search` was the last entry in `SERVING_GAPS`.** No
new ids were minted for that half: the property is `matchedIn` being served, and it is asserted where it was
already asserted.

**⚠ AND THE DOMAIN'S OWN `SearchHit` WAS MISSING THE FIELD.** `read-models.ts` declared
`{card, snippet}` — so the route would have served a key its own wire type did not name. **TypeScript did not
catch it**: `rows.map(…)` is not a fresh object literal in that position, so no excess-property check
applied. Declaring the field there is what made the compiler check the route's value, and typing the SQL
column as the union is what made the two agree.

### What is NOT covered

- **The client's presentation of a hit is not built.** This change makes the fact DERIVABLE and maps it; no view renders a search result yet, so nothing here shows `matchedIn` on a screen.
- **`description` and `comment` precedence is asserted through the two planted fixtures only** — a ticket matching all THREE columns is not in the seed, and the first rung's answer implies the third.

## The `Subtask of {parent}` chip (executor 1, 2026-09-20) — cases `16.38`–`16.40`

**The door, and it is F's inverse.** F lists a ticket's CHILDREN; this names a ticket's PARENT and offers
the way to it — `desktop.dc.html@6d7b67c0a52c:1237-1241`, a pill beside the section heading, drawn only
when the sheet's ticket is itself a subtask (`sheetIsSub`, `:3605`). **Owner ruling, relayed by the
controller: _"Door F's `Subtask of {parent}` chip — in."_**

**No route, no migration.** `ticketRead.parent` already carries `{kind, id, title}` for a parent the
viewer may see (`:144-168` at the read door). What the SHELL adds is the parent's PROJECT: `ParentRef`
carries none, so the chip cannot build a sheet URL itself, and a parent may sit in ANOTHER project
(6.57). The page asks the shipped `TicketLocator` — the same question the inbox asks — and answers
`null` honestly when the server will not place the ticket.

**⚠ ONE HOP, stated rather than accidental.** The prototype's `openParent` swaps the open sheet in place
(`:3611`), so the chip names the IMMEDIATE parent and a chain is walked one sheet per click. No traversal
lives in the chip, so no cycle is reachable.

- **16.38** ✅ Names the parent and **opens it** — and is a control **ONLY when it can be honoured**: with `onOpenTicket` a `BUTTON` carrying the immediate parent's id, without it the same label as a `SPAN`. A button that would do nothing is the failure the second arm exists to avoid.
- **16.39** ✅ **One hop** — exactly one chip, labelled with the immediate parent's title EXACTLY. A chain would have to append a second name and there is no second chip to append it with.
- **16.40** ✅ **A restricted parent wears a NON-CONTROL pill** — `Subtask of a restricted parent`, a `SPAN`, and the parent's id nowhere in the body. It cannot be the prototype's chip for three structural reasons: the read's restricted arm carries no title (`apps/server/src/routes/tickets.ts:144-168`), the title is read INSIDE the `canSee` branch that arm never reaches (`apps/server/src/routes/tickets.ts:353-372`) — the real reason, and **not** 6.66's "no table stores a ticket title", which is stale now that `proj_tickets` exists — and the prototype's own fallback — `p ? p.title : sheet.parentId` (`:3609`) — would print an ID where a name belongs.

**Mutation witnesses, run and recorded:** removing the restricted arm reddens **16.40 alone**; making the
label a constant reddens **16.38 and 16.39**; making the control open nothing reddens **16.38**; drawing a
chip for a ROOT ticket reddens **16.22**.

**⚠ THE LABEL WITNESS NAMES ITS ARM, AND THAT IS A CORRECTION.** The line above first read *"making the
label a constant reddens 16.38 and 16.39"* without saying WHICH of the chip's two label occurrences was
mutated. The independent review mutated the same sentence in the other arm, reddened **four** tests
(`16.22` among them, since that case asserts the span arm's label), and read the difference as an error in
this record. Both measurements are right; the record was ambiguous. **A witness is a fact about ONE
specific mutation, not about a sentence.**

**Two mutations the review round ADDED, and one green that is CORRECT.** Making the restricted arm render
`{parent.id}` — the prototype's own fallback — reddens **16.40** *and* the pre-existing planted-defect
case that asserts the parent's id is absent from the body, so **the leak guard can fail**; dropping the
state from a subtask row reddens **16.15**; and moving the separator INSIDE the title span stays **green**,
correctly — the row's text and its accessible name are byte-identical either way, so green is the right
answer there rather than a blind spot. ⚠ **The second reading EXPIRED ON 2026-09-22 with the card (Task 6):** the
separator now sits in a DIFFERENT element from the title, so moving it into the title span changes the meta
row's text and reddens `16.15` — the mutation's verdict is a fact about the markup it was run against, not
about the sentence, which is what the paragraph above this one already records.

**The review round's five findings, all applied BEFORE the PR opened:** the stale authority (this section's
`16.40` cited 6.66's *"no table stores a ticket title"*, true when written and false since `proj_tickets`
landed — the real reason is the `canSee` gate, and the authorities are `7.212` and `6.14`); the CSS comment
that falsified itself (it said `subtask` appears in NO rule, in the commit that added the first three); this
bullet's lead, which opened with the claim the flip superseded; **two `it`s sharing one id** (`16.38` twice,
invisible to `check-case-ids`, which counts catalogue lines — one case, one id, one test); and the flex row's
citation, off by one at `:1237` rather than `:1238`.

**⚠ AND THE SECTION'S OWN SEPARATOR DEFECT, found by the controller's browser pass and fixed here.**
`16.15`'s rows rendered `Order the brochuresTo do` until 2026-09-20 — two adjacent inline spans with no
text between them — and the controller saw `HSN codes for the real catalogueWaiting` in a browser. **The
case passed because it queried each span's own text; nothing read the row as a row.** It now does, and
removing the separator reddens it with the defect itself in the message. **The fix is TEXT rather than a
CSS gap on purpose**: this section declares no stylesheet rule at all and jsdom has no layout engine, so
a gap would have been unmeasurable — an unverifiable fix and the defect are the same shape.

## The inbox's bulk action and its Undo — one route, both directions (executor 2, 2026-09-20)

**Owner's ruling: option A — ONE bidirectional bulk route, id-scoped, bounded to the list page's own
size; Undo surface = a shared `packages/ui` toast; dismissal after 15 seconds; a non-id-scoped "mark all
read" stays OUT of scope.** Dispatch `CTL-DISPATCH-2026-09-19-c-inbox-bulk-undo.md`.

### THE DOOR WAS MEASURED FIRST, AND IT NEEDED A WRITE THAT DID NOT EXIST

`owner-holds.md:69` rules **"bulk + Undo"** BUILD with door `NEW ROUTE` + CSRF registration — ONE route —
and separately records that `markRead` is one-way with no unread door. **An honest Undo needs an unread
WRITE**, and the row did not name one. Measured with the control in the same invocation: the sweep for the
write shape `SET read` finds **exactly one** hit (`store.ts:145`, so the sweep can see writes), and the
sweep for `SET read = false` in any spelling finds **none**. The prototype's Undo proves nothing about
ours — it is a pure CLIENT snapshot restore (`desktop.dc.html:3029`) and the prototype has no server.

- **16.41** ✅ — **the bulk write, at the route and at the call site.** `POST /v1/me/notifications/read`,
  `{ ids, read }` → `{ changed }`. **The property every arm is built around: the Undo must un-read exactly
  what the forward call CHANGED, not what it asked about.** The route suite
  (`apps/server/test/routes/notifications.test.ts`) covers the changed-set, the other-caller's-row
  indistinguishability, the round trip, the bound, and the malformed bodies; the page suite
  (`apps/web/test/inbox-bulk.test.tsx`) drives the real page and **its fake returns a SUBSET of what it was
  asked for on purpose**, so a page that discarded `changed` and un-read its own request fails there rather
  than in production. **⚠ MUTATION-WITNESSED TWICE, and the first caught a REAL BUG:** the store's
  statement was `UPDATE … RETURNING id` with no `IS DISTINCT FROM`, and `RETURNING` reports every row the
  `WHERE` **MATCHED** — so an already-read row came back in `changed` and **the Undo would have flipped it
  to unread, inventing a notification nobody un-read.** Removing `AND read IS DISTINCT FROM $1::boolean`
  reddens exactly the two arms that name the property; making the page store its requested ids instead of
  the server's `changed` reddens the call-site arm. **The CSRF registration is witnessed THREE ways:**
  unregistering the route reddens the 13.116 set-equality drift guard, the forged-Origin refusal, and the
  no-Origin refusal — `HTTP_ORIGIN_PROTECTED_ROUTES` is an **exact-match `Set`**, so the per-id neighbour
  string does not cover the bulk route.
- **16.42** ✅ — **the shared `Toast`.** `packages/ui/test/toast.test.tsx`. The product had **no transient
  surface at all** before this. ⚠ **The "zero `toast` hits across …" first written here was FALSE** —
  there are **five, in three files, all comments about the prototype's toast**, and the sweep's own
  `grep -viE` comment filter ate exactly the hits that existed: **a silent empty produced by the
  searcher.** The material claim (nothing SHIPS a transient message) survives; the quoted measurement
  did not, and is corrected rather than deleted. Covers the ruled 15 s window **at the boundary**
  (not-yet at `-1 ms`, fired at `+1 ms`), `null` meaning no timer, the Undo and Dismiss being two
  different calls, and the absence of an Undo button when none is offered. **Mutation-witnessed:** removing
  the timer reddens the two arms that name it. ⚠ **ONE ADDITION TO THE RULING, flagged rather than
  smuggled:** the countdown **pauses while the pointer or focus is inside the toast**. The ruling's 15 s is
  the default and unchanged; the pause exists because a timer that runs down while somebody is reading or
  tabbing toward the Undo makes the control vanish mid-use, and WCAG 2.2.1 asks for a time limit a person
  can extend. **Owner may veto; it is one effect and its own arm.**

### What is NOT done, named rather than implied

- **A non-id-scoped "mark all read" is NOT built** — excluded by the ruling. The control acts on the drawn
  rows and says so (`Mark N read`), which is also why its label departs from the prototype's *"Mark all
  read"*: that sentence would be a claim about the whole inbox for an action scoped to the page.
- **A page holding more rows than the bound cannot bulk-act.** The client sends exactly the ids it drew and
  the server refuses an over-long list WHOLE; with the read's 30-per-page default, four Load-mores reach
  101. Recorded rather than papered over — the ruling chose the bound and the refusal, and chunking would
  make one click several writes.
- **The toast is wired for the inbox ONLY.** The prototype's serves 66 call sites; the shared component is
  in place for the rest, and wiring them is other tasks'.
- **No browser run.** The dispatch asks for one; a routed `/inbox` needs a real session this lane cannot
  reach, and jsdom has no layout engine — it cannot tell a toast drawn at the foot of the screen from one
  drawn into nothing.

## The sheet footer — `Delete` BUILT and the navigation REMOVED (executor 2 measured the door 2026-09-20; executor 1 closed it the same day)

**The owner's ruling, verbatim (`controller-state.md:79`): _"The footer: Delete and ‹ Previous / Next ›:
build it."_** `CTL-QUEUE:131` rules the `Delete` half *a HISTORY-RETAINING removal with undo, NOT a hard
delete.* **Half of this row was then HELD on a measurement taken by executor 2, and the owner later RULED
THE OTHER HALF OUT — so both halves now move in opposite directions and neither is a gap.**

### ✅ THE HOLD IS DISCHARGED: the door was measured, the owner authorised it, and it is BUILT

Executor 2's hold was correct and is confirmed here rather than overturned — *"a history-retaining removal
has no door"*, measured as: no removal in the ticket vocabulary, `archived` project-scoped only,
`proj_tickets` carrying no removal column, and a controlled sweep reading `ticket.deleted` → 0 against
`ticket.closed` → 110. **What changed is the ruling, not the measurement.** The owner's 2026-09-20
*"yes i want the delete to exist (hoping it is a soft delete), build it"* authorises all of it.

**The shape, and it is the repo's own `closed`/`reopened` pattern copied piece for piece:**
`ticket.deleted` / `ticket.restored` (the pair named after the existing
`project.archived`/`project.restored`) → `TicketState.deleted` → `proj_tickets.deleted_at`/`deleted_by`
plus a partial index → a filter at every view-serving SELECT.

- ⚠ **THERE IS NO ROUTE TO ADD, and the dispatch's list of four guessed one.** The ingest door is generic
  (`POST /v1/events` → `evaluateEvent`'s switch, whose `default` arm accepts an unlisted type), so
  registering the event is the whole of it. **Three doors, not four.**
- ⚠ **THERE IS NO CHOKE POINT FOR THE READ FILTER EITHER, and the first reading of it was WRONG in
  writing.** The ASSEMBLER is shared; the SELECTs are not — hand-written, and independent review counted **14 statements carrying the rule**, which is why no number is given here — and the repo's own
  `closed_at IS NULL` exclusion lives inline at five separate sites with no helper. The filter is therefore
  a single exported constant, `LIVE_TICKET_WHERE`, AND-ed in at each view site so that `grep` enumerates
  the coverage.
  **The near-miss is worth recording: folding it into `visibleTicketsWhere` instead would have COMPILED
  and then died at runtime.** `visibility/visible-tickets.ts` selects `FROM proj_visibility v` with no `t`
  in its FROM at all, so the predicate would have raised Postgres *"missing FROM-clause entry for table
  t"* for that one caller. Verified at the line.
- ⛔ **THE ENGINE'S OWN BY-ID READS MUST NOT FILTER, and this is the trap in the feature.** `getTicketStateFromDb`
  feeds `EngineContext`; filter deleted rows there and `ticket.restored` — the UNDO — is refused with
  `unknown-ticket`, so the delete works and cannot be reversed. **The exclusion belongs to the views; a
  rule engine judging a claim ABOUT a ticket is not a view.**
- ⚠ **AN AUTHORIZATION DOOR THAT NEITHER THE DISPATCH NOR ITS FOUR NAMED.** Nothing gated `ticket.deleted`
  before this change: a workspace **guest named on one ticket could delete it**. It is now gated on
  `hasProjectAdminRights` — the same call `visibility.set`, the neighbouring ticket-scoped privileged act,
  already uses. **This is the executor's conservative default, and it is in the PR body for the owner to
  reverse.**

### What is BUILT, and the two cases that carry it

- **16.84** ✅ — **`Delete` is a history-retaining removal with an undo.** *Amended 2026-09-29 by 20.077: Delete is a pill (radius = height ÷ 2) with a soft hover fill; still danger ink on transparent, borderless, 44px.*
  `packages/app-core/test/views/ticket-sheet.test.tsx` (the sheet's half) and
  `apps/web/test/sheet-delete.test.tsx` (the CALL SITE's half — the sentence, and the Undo posting
  `ticket.restored` for the id it was offered for). **The sheet emits, closes ITSELF, and hands the
  committed fact to the host**, which owns the toast: an undo offered inside a component that has just
  removed itself is not an undo, and the close is the sheet's own so that a host which narrates nothing
  still cannot leave a reader on a sheet for a ticket that is now in no view. A REFUSED delete keeps the
  sheet open and shows the engine's own rule; a SILENT non-answer is a transport error and never a refusal.
  **Mutation-witnessed ten times (a count of MUTATIONS, not arms — M8 kills two and M21 three), every one killing an arm on its own assertion, every file restored from a
  checksum-verified copy** — the close removed, a refusal made to narrate, the emitted type swapped for
  `ticket.closed`, a nav button re-added, a `[data-style]` fork planted in the stylesheet that WINS, a
  duplicate rule appended at EOF, the nav rules restored, the wrong danger token, Dismiss wired to the
  restore, and the page dropping `onDeleted` entirely. **The last one is why the call-site file exists:**
  all three of its arms redden, while every assertion in the sheet's own suite stays green.
  ⚠ **A DEPARTURE FROM THE PROTOTYPE'S COPY, recorded rather than smuggled.** The prototype toasts
  `"GN-1183 deleted · its history is retained"` — a ticket KEY.
  ⚠ **CORRECTED 2026-09-20: THE PRODUCT NOW HAS A TICKET KEY.** This sentence read *"This product has no
  ticket key (its ids are ULIDs)"*, and that was true when written. The ticket key landed on
  `exec/ticket-key` (`CCSO-1183`: a workspace prefix, a project prefix, and a per-project number), so
  **the toast's sentence is now reachable as the prototype wrote it** — the remaining work is one
  interpolation in the host, which reads the key off the same read that already carries the title.
  **The interpolation LANDED 2026-09-21 (T-E6-14):** the sheet hands the host `key ?? title` — the same
  expression its own breadcrumb crumb already uses — so the toast reads the KEY wherever the workspace
  has a prefix and the title where it does not. `apps/web/test/sheet-delete.test.tsx` pins BOTH arms,
  the key-named sentence and the no-key fallback beside it, so a host interpolating `${title}`
  unconditionally reddens. **The departure is closed rather than live.** The parity list's note that
  the breadcrumb needs a ticket key is satisfied by the same change.
  - **The stylesheet half, and the ground the control really has.** It has a rule of its own: `packages/ui/test/components.test.tsx` pins the rule's existence, its roles, its 44px floor and
  its `justify-content: space-between`; `packages/ui/test/tokens.test.ts` pins the CONTRAST PAIR.
  **`--gn-danger` as TEXT measures 4.4013 on `surface` in hig/minimal light — below AA, a shortfall this
  repo already records.** It is safe here because the footer's ground is `surface-raised`
  (`.gn-sheet`'s own background), where the same ink measures **5.0511** and clears 4.5 in all six
  style×theme combinations (worst `hig`/`minimal` DARK at 5.0392). **Two controls bind the figure** —
  `colorOf` reproduces `tokens.test.ts`'s pinned primitives, and the same computation reproduces the
  recorded 4.4013 — and the pair is ENFORCED rather than written into a comment, which is the criticism
  16.83 earned.
  - ⚠ **AMENDED BY RULING E2-30 (2026-09-21) — THE TOAST'S SENTENCE, and the way back it did not name.**
  The sentence read `${title} deleted · its history is retained`. That is TRUE of the ledger and
  MISLEADING about what the person can do, because the retained history had no screen — no deleted view,
  no filter axis, no search arm — and the ONE producer of `ticket.restored` in the whole client was the
  Undo inside a toast that caps itself at the ruled 15 s. It now reads `${title} deleted · you can also
  undo this on the page`, naming the durable route the ruling added. The three assertions that pinned
  the old spelling were amended in the same change set, quoting what they used to assert. Amended 2026-09-29 by 19.229/19.233 (trash Plan 4): `onDeleted` carries `{ permanent }`, and after a permanent delete the Undo posts `purge.unmarked` then `ticket.restored` in one batch.

- **13.1180** ✅ **The DURABLE way back from a delete (ruling E2-30, 2026-09-21).** A delete now also puts
  a strip on the page — one slot, the last ticket deleted from this page — naming the ticket and offering
  its own Undo. **`role="status"` and a direct child of `.gn-project`, so it is on EVERY tab**: a delete
  removes the ticket from the Board, the List, the Calendar and the Timeline at once, so the route back
  belongs to the page rather than to whichever tab happened to be open. It does not expire, it is
  dismissible, a second delete REPLACES it (one slot, the same rule the toast keeps — and said plainly on
  the strip's own sentence, so nobody is told a ticket is reachable when it has been superseded), and a
  **COMMITTED** restore clears it — not the click, because a failed restore is exactly when the route
  proved useful. **The case that carries the ruling is the one the four `16.84` call-site cases cannot
  make:** they all act INSIDE the toast's window, so every one of them would pass against a product whose
  only route still lapses at 15 s. `13.1180` crosses the ruled window with fake timers, asserts the TOAST
  is gone (positively first, so it cannot pass by the timer simply not being wired), and then asserts the
  strip is still there **and still live** — the restore posts from the strip alone, carrying the id it was
  built for. Two controls: dismissing the STRIP posts nothing (without which a × wired to the restore
  would pass every case above), and a committed restore clears it. **Mutation-witnessed with two distinct
  signatures:** binding the strip to the toast — `setDurableUndo(null)` in the toast's own `onDismiss`,
  i.e. re-creating the defect — reddens the durability case alone (`Tests 1 failed | 7 passed`), and
  dropping the clear from the committed branch reddens the clearing control alone (`Tests 1 failed | 7
  passed`). The strip's Undo carries a **distinct accessible name** (`Undo the deletion of <title>`)
  because the toast's control is called "Undo" too; the visible word is unchanged and the accessible name
  contains it, so WCAG 2.5.3 holds, and a page-wide `getByRole('button', {name: 'Undo'})` stays
  unambiguous. **Flake fix (2026-10-01):** this case's fake clock was never uninstalled, and the timer it
  then owned is a LIBRARY one — Tiptap's deferred `useEditor` destroy (`@tiptap/react` `useEditor.ts`,
  `scheduleDestroy`, a 1 ms `setTimeout`), not one of the repo's own editor timers (`code-block-copy.ts`,
  `heading-anchors.ts`, `wiki-link.ts`) — so under load it fired after jsdom was torn down (`window is not
  defined` at `PasteRule.ts:282`, vitest exit 1 with every test green). The file's `afterEach` now
  unmounts, flushes that destroy inside `act()` while `window` exists, and restores real timers; a GUARD
  case straight after this one asserts `vi.isFakeTimers()` is `false`. — (`apps/web/test/sheet-delete.test.tsx`)

- **13.1183** ✅ **`Delete` ASKS FIRST (ruling E2-35, 2026-09-21).** The footer's control performed the
  delete on ONE press, while the product reaches **the same soft delete** on many tickets through a whole
  confirmation surface (`bulk-close-dialog.tsx`). It is now a `Dialog` in that shape: the ticket's title,
  the consequence (it leaves the Board, the List, the Calendar and the Timeline; nothing is erased), and
  **both** ways back — the toast's ruled 15 seconds and the page strip `13.1180` added. Three cases: the
  press opens the ask and posts **nothing** (the ask is not the act); a CONTROL that Cancel closes it and
  still posts nothing, with the sheet still standing (a Cancel wired to the delete would pass the first
  arm otherwise); and the confirm posts exactly one `ticket.deleted` for this ticket with `{}`.
  **Mutation-witnessed with two distinct signatures:** making the footer delete on the press again
  reddens all three (`Tests 3 failed | 116 skipped`), and wiring Cancel to the delete reddens the Cancel
  control ALONE (`Tests 1 failed | 2 passed | 116 skipped`). **The confirm is named `Delete ticket`, never
  a second bare "Delete"** — the case asserts exactly one button called "Delete" exists, which is the
  same collision `13.1180`'s Undo hit. **Two omissions are deliberate and stated in the code:** the
  control is NOT hidden, and the accept is NOT gated on a local `precheck` — the deletion door's own
  docblock (`packages/rule-engine/src/checks/deletion.ts`) says authority "is not a pure function of the
  envelope — this engine's context carries no membership at all", so a local gate would answer every
  question about this delete except the one that makes it consequential. The id is from **B13's allocated
  §13 block (13.1177–13.1186)**. — (`packages/app-core/test/views/ticket-sheet.test.tsx`) Amended 2026-09-29 by 19.228 (trash Plan 4): the confirmation is now the shared `DeleteDialog` — titled `Delete ticket “<title>”?`, an `alertdialog`, carrying spec §6.1's note instead of the 15-second sentence — and its confirm is still named `Delete ticket`.

### The sheet's three missing surfaces — the toolbar, the editable title, the breadcrumb

**Owner ruling, 2026-09-20: *"all 3 yes."*** Branch `exec/sheet-surfaces`, cut from `origin/main` =
`e9c1a04f` (the `#591` merge). ⚠ **The `#591` round changed this file's subject underneath the dispatch:**
the footer's `‹ Previous / Next ›` is GONE and `Delete` EXISTS, so `16.43` is a retired absence and `16.84`
is built. Nothing here re-adds, re-wires or re-tests the navigation.

- **16.85** ✅ — **The editor's rich-text toolbar: `B i code link list quote` and the markdown hint.**
  `packages/editor/test/editor-toolbar.test.tsx`. **No door, no migration, no schema change** — measured,
  not assumed: `StarterKit` carries bold/italic/code/bulletList/blockquote and all six commands were
  checked against the INSTALLED packages (`extension-bold`/`-italic`/`-code`/`-blockquote`/`-link` at
  3.30.5, `toggleBulletList` in `@tiptap/core` 3.30.5). **Ten cases, and NOT ONE asserts that a control is
  on screen** — the dispatch names the trap in one line (*"a test asserting a button exists proves nothing
  about whether pressing it changes the document"*), so **EIGHT of the ten** click a control and read the
  serialized ProseMirror JSON. A button that rendered and did nothing passes every "exists" assertion and
  fails all of these. (The other two read the strip itself — the control SET AND ORDER, and its absence on
  a read-only composer. This sentence said "not one" until an independent reviewer counted them.)
  ⚠ **THE ORDER CASE WAS NAMED FOR AN ORDER IT DID NOT ASSERT** until that same review: the strip rendered
  `B i code list quote link` while the case name, the component's comment and this file all said
  `B i code link list quote`. Fixed in the component, and the assertion now pins the prototype's order
  (`desktop.dc.html:3670-3678`). **Mutation-witnessed twice, each killing its own site and nothing else:** the bold
  command replaced with a no-op killed exactly the two bold cases; pointing `list` at
  `toggleBlockquote` killed exactly the bullet-list case. Both files restored from a checksum-verified
  copy. **`link` needs a destination, so it gets an inline URL field** (`toggleLink` with no `{href}`
  would leave an anchor going nowhere), and an EMPTY box is a cancel rather than a link to `''`. Active
  marks are reported through `aria-pressed`, asserted in BOTH directions so a hard-wired value cannot
  pass. A read-only composer gets neither the strip nor the hint.
- **16.86** ✅ — **The ticket sheet's inline title editor.** `packages/app-core/test/views/ticket-sheet.test.tsx`
  (the sheet's half) and `packages/ui/test/components.test.tsx` (the `Sheet` contract's half). **A surface
  over a door that already existed:** `ticket.field_set` with `fieldId: 'title'`, so the case asserts the
  EMITTED EVENT (`source.ingested`), not the input's presence — a field that rendered and sent nothing is
  the shape this could fail in. **Mutation-witnessed:** changing the payload's `fieldId` to `description`
  killed exactly the `ticket.field_set` case and nothing else. **An UNCHANGED title sends NOTHING** — the
  ledger is append-only, so re-sending the current title would put a line in the ticket's history saying
  somebody changed it to what it already said. **A refused title KEEPS the reader's words** beside the
  server's own sentence, and **no client-side blank rule is written**: the engine's
  `checks/fields.ts:118-123` already refuses a spaces-only title, so the value travels AS TYPED — the same
  reuse the New-ticket form's rule stands on. **The dialog's `aria-label` stays the SERVER's title while a
  draft is on screen**, which is the case that catches the tempting simplification of naming the sheet
  after a control's uncommitted value.
- **16.87** ✅ — **The location breadcrumb: the ancestor chain, `Workspace › Project › [epic] › [parent] › KEY`.** ⚠ **THIS ENTRY SAID "`Workspace › Project › State`, and no fourth crumb — THREE CRUMBS AND STOP" UNTIL 2026-09-20, and every clause of that was false by the time the change it describes landed.** The chain is the AUTHORITY's (`desktop.dc.html:3404-3425`), there is no state crumb in it, and the fourth crumb IS built. It was rewritten rather than deleted because the reasoning below about the NAV'S GATE is what the new derivation still rests on. **The state is not lost** — it is on its own chip, and `16.63` asserts both halves. The KEY crumb was a WIRE change rather than the read the dispatch assumed: `#595` shipped the composition and the two PREFIXES, and the NUMBER had no route consuming it (`Features.md:456`, and the enumeration there recorded this crumb as a `·` awaiting an owner). `TicketRead` gained `key` and `epic`; the authority's grandparent crumb is `16.63`, its link arms `16.64`, a restricted ancestor `16.65`, and the last crumb `16.66`.
  ⚠ **THE DISPATCH'S MEASUREMENT OF THE SOURCE WAS FALSE:** it said all three crumbs are *"already on the ticket read"*, and `TicketRead` was six fields at the time — `ticket`, `title`, `stateProvenance`, `assignedProvenance`, `parent`, `rollup` — carrying no workspace name, no project name and no state name; `BoardView` is `{projectId, groups}` and `DataSourceQuery` has no `getProjects`. **The two NAMES are host props** (`workspaceName`/`projectName`), which is recorded as the executor's conservative default on `TicketSheetProps.workspaceName` and in the PR body; the EPIC and the KEY come from the read. **The nav is drawn WHOLE or not at all**, and that half is unchanged. **Mutation-witnessed:** relaxing the nav's gate from
  `&&` to `||` killed exactly the half-path case — the version that drew `Workspace › Doing` for a caller
  that passed one name, a crumb list missing its MIDDLE level and stating a hierarchy the product does not
  have, with every crumb in it individually correct.

### 🚫 The navigation, RETIRED — a decided ABSENCE, not a gap and not a TODO

- **16.43** 🚫 **RETIRED BY OWNER RULING.** The owner ruled the pair out on 2026-09-20 — *"remove the
  navigation"*. **Its five arms retire with the control**, and `TicketSheetProps.navigation` no longer
  exists, so no caller can bring it back. The property they asserted was real when they were written —
  the list was the CALLER's, an end was a DISABLED button rather than an absent one, and a step reset the
  open tab to `details` — and none of it is false now: it is simply about a control the product does not
  draw. **What replaces it is the ABSENCE assertion in 16.84**, which reddens if a future edit re-adds the
  markup or the rules without a caller.
  ⚠ **Why it goes beyond unused: nothing computes a queue position.** `navigation` had ZERO call sites
  repo-wide, so the footer drew `null` on every mount in the product — the pair never rendered anywhere.
  **The prototype still draws them; the product does not, and that is the decision.**

**⚠ ONE DELIBERATE DEPARTURE, RESTATED FOR THE COMPLETE FOOTER.** The prototype grounds this strip in
`--fill4` and runs it to the sheet's edges. It is still a separator rule instead, and the reason is
unchanged — but it is now MEASURED rather than asserted: `ui.css` contains **zero** negative margins,
against 184 `margin` declarations in the same file, so reaching the edge for this one strip would be the
repo's first. **A true full-bleed footer is a `Sheet` API change** — a `footer` slot rendered as a SIBLING
of `.gn-sheet__body`, exactly the way `header` already is — and `justify-content: space-between` is kept
in the meantime because it is the structure a second, right-hand control lands in.

### ⚠ THE INDEPENDENT REVIEW, AND WHAT THE FIX ROUND CHANGED (2026-09-20)

One reviewer, dispatched per the brief's cap, with restore verified by checksum on 20/20 files. **No Critical.** It re-derived the read-path coverage independently and confirmed the two prohibitions hold (the engine's reads do not filter, enforced — filtering `getTicketStateFromDb` kills the suite in `beforeAll`), agreed with the permission LEVEL, and reproduced the contrast figures with its own WCAG implementation.

**Three Important, and all three are now fixed or recorded:**

1. **I1 — THE SWEEP'S OWN UNIVERSE WAS THE BUG, AGAIN, IN THE SAME FILE.** `Features.md` carried a SECOND bullet, 300 lines down, still saying the navigation was BUILT and `Delete` was HELD — in the file this branch had just added the opposite bullet to. **Deleted, not tombstoned**, per the workspace rule. Two survivors remain in `docs/lanes/executor-2-state.md` and `docs/lanes/controller-state.md`, **neither in this branch's diff** — recorded with a named owner rather than reached into across lanes.
2. **I2 — ELEVEN SITES CARRY THE PREDICATE AND NOTHING CONSTRAINS THEM.** The implementer disclosed this; the reviewer **proved it**: mutating each to `AND TRUE` leaves the whole server and app-core suites green, while `AND FALSE` reddens them — **so they are executed-but-unconstrained paths, not mutations that never ran**, which is the distinction that matters. **One is now covered:** a new `rollupFor` case makes `DELETED` and `RESTORED` children of `LIVE`, so a parent's child count is a reading of a real rollup, and mutating `visibility/rollup.ts`'s predicate now reddens it (`expected 2 to be 1`). **The other ten remain unconstrained**: `projections/rollups.ts:219`, `auto-close/sweep.ts:197`, `notifications/sweep.ts:187`/`:265`, `routes/builder-reads.ts:362`/`:438`, `read/workspace-counts.ts:226`, and `app-core/src/replica/replica-data-source.ts:888`/`:921`. **Named, not implied.**
3. **I3 — THE DELETE PATH NEVER RE-ASKED THE LIST OR THE BOARD, WHILE THE RESTORE DID.** `page.tsx`'s `onDeleted` only set the notice, so with the `/v1/stream` socket absent the list kept showing a row the toast had just said was deleted. **Fixed**, and the fix has its own witness: a `getTickets` call-count case that reddens when the reload is removed (`expected 2 to be greater than 2`), which no other case in that file can see.

**Four Minor were wrong COUNTS or wrong UNITS in this branch's own new prose, and each is corrected in place with the measurement and the reviewer's credit:**

- **"184 `margin` declarations"** was the **LINE** count. Measured: 161 `margin*:` declarations, 186 occurrences, **zero negative** — the substantive half was right and the unit was the thing that was wrong.
- **"eleven hand-written SELECTs"** is **withdrawn**: the reviewer measured 13 executable uses plus 1 hand-written predicate = **14 statements carry the rule**, and no reading of "hand-written" yields 11. **The grep is the enumeration; a bare number about an unpinned universe was the defect.**
- **"zero call sites repo-wide"** overreached — case `16.43`'s own arms passed one five times. The claim that holds is **one product call site, and it passed none**.
- **"Mutation-witnessed TEN ways, each killing its OWN arm"** conflated mutations with arms (M8 kills two, M21 three).

## The inviter card — ALREADY BUILT, and the half that was missing was the ABSENCE (executor 2, 2026-09-20)

**Queue Addendum 5; the doors-table row at `owner-holds.md:74`.** ⚠ **That row was carried as an
outstanding `BUILD`, and it is the FIFTH on that table written from a recommendation rather than a
measurement** — the `isInvite` decline row sits four lines above it, leaving exactly that lesson. **The
build had shipped before the ruling.**

### The half that WAS built, and it was built by `#400`

`apps/web/app/workspaces/page.tsx:507-515` renders

> `` `${inviter} invited you to ${workspace} ${ROLE_SENTENCE[invitation.role]}.` ``

— the prototype's own sentence (`desktop.dc.html:216`, *"Anjali invited you to Garo Hills Logistics as a
member."*), landed in **`d3d0abdd` — "Task 17: caller-scoped pending invitations + Accept/Decline
(#400)"**, with `invitedByName` resolved by the `LEFT JOIN "user"` on `proj_invites.invited_by`
(`apps/server/src/routes/my-invitations.ts:140-144`). **Already tested verbatim** at
`workspaces-invitation-banner.test.tsx:176`.

⚠ **AND `name + role` means the inviter's NAME plus the role OFFERED — settled by the design authority,
not by grammar.** The prototype draws *"…as a member"*, the role being offered, so **the inviter's own
workspace role is NOT built** — that reading would be a third-party disclosure the ruling does not name.
Recorded here so the next reader does not take the sentence the other way and build it.

### The half that was missing, and it was a TEST rather than code

- **16.44** ✅ — **the session-less token page names NO inviter, in ANY branch.**
  `apps/web/test/invite-page.test.tsx`. Before this case the file did not contain the word `inviter`
  anywhere, so the ruling's negative half was **true but unpinned**: a later edit could have put the
  inviter on the token page and nothing would have objected. ⚠ **The fixture supplies an inviter the
  CONTRACT does not carry** (`InviteSummary` is `{workspaceId, workspaceName, role}`) — without one the
  assertion could not fail, because a page rendering `summary.invitedByName` would pass against a fixture
  that never supplied it. **Mutation-witnessed:** rendering the inviter on the page reddens **both `16.44`
  arms and nothing else**. The **signed-in** branch is asserted deliberately — that is the reader an
  implementer would most reasonably decide is entitled to know who asked, and the ruling says no
  regardless, because this page's audience is whoever holds the URL, which `routes/invites.ts` records
  *"may have been forwarded"*.

## The calendar's empty month names the filter (executor 2, 2026-09-20) — case `16.45`

**The owner's ruling, against a measurement this lane filed the day before:** *"the message should name
the filter"*, on an item whose recorded shape was *"three sentences in code, two renderable;
`CALENDAR_NARROWED_MONTH_COPY` is dead"*.

- **16.45** ✅ — **the REACHABLE empty-month sentence names the filter.** `packages/app-core/test/claims/claim-labels.test.ts`.
  The three sentences were `CALENDAR_EMPTY_MONTH_COPY` (the fallback), `CALENDAR_ALL_HIDDEN_COPY` (the
  legend, driven by the view's own switch state) and the third, which no app could render: no production
  call site passes `filter` or `laneEpicId` to `CalendarView` — `apps/web`'s project page hands
  `datesNarrowing`-filtered rows to `dateInputs` and passes neither prop — so `visible === inputs` in
  every app and the fallback is what a filtered month reaches. **So the fix had to be the reachable
  sentence, not the dead one**, and that was not a preference: the common shape — *wire the dead
  constant* — is foreclosed by the owner's own second ruling in the same sitting (*"delete the copy"*)
  and could not have worked in any case, because the page filters UPSTREAM of the view, so passing the
  filter down would re-filter an already-filtered set and still exclude nothing. **A page-LEVEL "a filter
  is on" flag was considered and rejected with the reason recorded**: it cannot answer whether THIS month
  was emptied by the filter, so it would license a sentence that is false whenever the filter is simply
  irrelevant to the month.
  ⚠ **The assertion is on the WORD (`'your filter'`), and on the reference's honesty note surviving
  (`'Undated work is absent, not estimated'`).** Pinning the whole string would pin wording, not the
  ruling's property — and the second assertion is load-bearing for someone else's case: `11.186`/`11.187`
  assert that same substring is ABSENT while a read is in flight; **that one assertion** would have gone
  unfailable had this copy stopped containing the substring. (⚠ The first draft said "those cases would
  have gone vacuous" — the reviewer refuted it: the `.gn-calendar` / `.gn-timeline` assertions in the
  same cases still catch the defect they name. The refinement matters, because the stronger claim is the
  one that overstated.) Both `docs/manual.md` and `docs/faq.md` had **documented this
  sentence as the product's known lie** ("the first one is wrong more often than it looks … trust the
  count in the strip instead"); both are corrected in the same change set, and `content.generated.ts` is
  regenerated (`check:help` 231 entries, delta 0 — no heading moved).
  ⚠ **Corrected 2026-09-20 by the reviewer, and the correction is the point.** This paragraph first
  read *"No test watched the copied string before this case"* — **which was FALSE**, and false in the
  direction that flatters a change. `claim-labels.test.ts`'s **11.1 pinned this exact string** before
  the ruling, and this branch's diff *edits that expectation*: the sentence was watched, and the watch
  had to be updated. The true statement is about the OTHER sentence in this dispatch — the
  `page.tsx` project-creation refusal, for which **no test watched it in either direction** (measured
  with a control that fired, and separately by a reviewer's gibberish-probe). Two different strings,
  one paragraph, and conflating them is how a "nothing watched this" claim gets asserted where it
  isn't true.

## `hig-per-screen/3b` — Members states (executor 1, 2026-09-20) — cases `16.61`–`16.62`

⚠ **This heading read `16.61`–`16.80` until 2026-09-21, and that was the RESERVATION rather than this block's cases.** Only `16.61`–`16.62` were ever minted here; the block itself is 26/26 done, so the eighteen unminted ids were a stale reservation and were reallocated (`16.63`–`16.71` to exec 1, `16.72`–`16.80` to exec 2) — see THE BLOCKS at the top of this file, which is the authority and is corrected in the same change.

**The dispatch's decisive question, already answered before this branch opened:** *is `role` on the server's members
response and merely dropped by the mapper, or absent from the wire entirely?* — **on the wire, and already carried**
(`readMembers` selects `m.role`; `mapActors` maps it, case `13.760`). So the "carry it end to end in ONE task" half
was done long before this row, and the remaining work is the surface.

**Both changes the audit recorded for this screen are also already in the product**: the **conditional role cell**
(`adminGate === 'admin' && isEditableRole` → `Select`, else the chip) and the **invitation panel's gate** (the door's
own 403, argued in the page's docblock). Neither was re-built.

- **16.62** ✅ **The identity cell STACKS, and exactly one rule says so.** A source scan of `apps/web/app/globals.css` asserting the column's three declarations, plus the uniqueness claim (the class is named by exactly one rule) so a higher-specificity override cannot kill it silently. **Witnessed by deleting `flex-direction: column`** — which reddens this case and nothing else. **It is the ONLY instrument that can see the structure**: jsdom has no layout engine (two inline spans here render as one run of glyphs — the shape the subtask rows shipped), and the only real-browser instrument over `/members` measures colour, not geometry.
- **16.61** ✅ **The Person cell carries the address on a second line — and ONLY when the label is not already the address.** Two arms, because the line is honest in one of them: a person whose NAME is the label gets the address beneath it (`:675`), and the nameless population — a magic-link sign-up with no name, labelled *by* their address — gets one string, not two. **Mutation-witnessed:** drawing the line unconditionally reddens **2** (this case's second arm and the pre-existing nameless-roster case); never drawing it reddens **1**.

### What is NOT covered, and one omission the review FOUND

The reviewer re-read the authority's `isInviteAdmin` block against the page and confirmed both changes this row
was sent for are present and untouched. It also found a **thing the authority draws, that we do not, and that the
data already serves** — so it is named here with an owner rather than built on this row:

- **The pending-invitations HEADING — BUILT (executor 2, 2026-09-20, case `16.46`).** The authority draws
  `<p>{{ inviteHeading }}</p>` at `:725`, defined at `:3091` as `"Pending invitations · " + s.invites.length` —
  and the product rendered **no heading for the pending list at all** (`PendingList` emitted only the empty `<p>`
  or the `<ul>`, and the page's only `<h2>` **was** `Invite somebody`). `pending.length` was already in state, so this
  needed no read and no route. **It was in neither the page's absent-list docblock nor the audit's gap list — an
  unrecorded omission rather than a scope decision** — and the controller dispatched it. See the section below
  for what shipped and how it was witnessed.
  ⚠ **`(data :3096)` WAS A STALE CITATION and is corrected to `:3091` in this change set.** `:3096` is the
  `named` scope line *inside* `inviteRows`; it does not carry `inviteHeading`. Nothing depended on it — the
  omission it was cited for was real either way — but a citation that resolves to a different statement than the
  one it is cited for is the shape this repo keeps paying for.
- Also drawn and absent, in decreasing order of how data-backed they are: the pending row's **project scope**
  (`:732`; `PendingInvite.projectIds` is served, project *names* are not), the minted card's **`Copy link` and
  `Done`** (`:788-789`; the product renders the URL as inert text), and four static sentences the authority
  carries (`:726`, `:778`, `:780`, `:793`).

## The pending-invitations heading (executor 2, 2026-09-20) — case `16.46`

**The dispatch:** the omission recorded above, whose owner was "the controller, for a dispatch". One branch
(`exec2/pending-heading`), one PR, `--base main`.

**The authority draws the heading and the count was already in state, so this needed NO read and NO route.**
⚠ **The three other things the same paragraph names are deliberately NOT in this change set** — the pending
row's project scope (`:732`; needs project *names*, which are not served), the minted card's `Copy link`
and `Done` (`:788-789`), and the four static sentences. They are unaffected and still recorded above.

- **16.46** ✅ **The pending list carries its heading, and its count is the list it heads.** `PendingList` draws
  `<h2 className="gn-invite-pending__heading">` reading `` `Pending invitations (${rows.length})` `` — the SAME
  array the `<ul>` maps, read in the same expression, which is why the heading lives in the COMPONENT rather
  than beside it at the call site: a count fed from anywhere else is a second, weaker answer to a question the
  list already answers. **Four arms, each with a literal expectation and none built by calling the component's
  own code** — an expectation the implementation also produces cannot fail when the implementation changes.
  Two rows read `· 2` **and the list is asserted to draw exactly two rows**; one row reads `· 1`, so the
  number is a count and not a constant; no rows reads `· 0` **over** the `No invitations are outstanding.`
  sentence, which is the empty-case DECISION (the authority draws the heading unconditionally inside its
  `isInviteAdmin` block, and the empty sentence already makes the claim, so `· 0` repeats rather than adds
  one); and a member who meets the door's 403 gets **neither the heading nor the list it heads**.
  *Mutation-witnessed SEVEN ways, each declaring the arms it should redden BEFORE it ran, so a mutation that
  reddened nothing would be a reported survivor rather than a silent hole.* The middot swapped for a hyphen
  (A1/A2/A3); the count pinned to the constant `2` (A2/A3 — **and A1 stays green, which is exactly why A2
  exists**); the heading deleted outright (A1/A2/A3); the heading **hoisted out of the admin gate** so it
  renders for a member too (A4); the `<ul>` truncated to `rows.slice(0, 1)` while the heading still counts all
  of them (A1 — **the only arm that catches the LIST drawing fewer rows than the fixture holds**; a count PINNED
  to a constant leaves A1 green, which is exactly why A2 exists); the count off by one (A1/A2/A3).
  ⚠ **THE SEVENTH SURVIVED THE FIRST RUN, AND IT WAS MY OWN CLAIM THAT DIED WITH IT.** Rebuilding the string
  as `` {'Pending invitations · '}<span>{rows.length}</span> `` — the label-plus-span composition the dispatch
  warned about — left the accessible name `Pending invitations · 2` **unchanged** and **all four arms green**.
  So the docblock sentence "an accessible name inserts a space between sibling elements, so a composed name
  would not be the authority's string" was **false as stated in this case's own environment**: measured, a
  boundary between the text node and the span does not double the space the literal already ends with. (Whether
  a boundary adds no separator at all or the whitespace is collapsed, this measurement does not distinguish, and
  a real browser is not measured here.) **The one-node form is kept — it is still what the dispatch asked for —
  and the COMPOSITION is now pinned by an assertion instead of argued in prose:** the case asserts the heading
  has exactly one child node and holds no element, which is the only instrument that can see the difference.
  Re-run after the fix, the seventh mutation reddens A1. **A survivor with no explanation is either an
  unconstrained path or a mutation that never ran; this was neither — it was an assertion that could not make
  the distinction it was named for.**
  `<h2>` rather than the authority's `<p>` because this screen's other heading is the authority's own
  identically-styled `17px/600` heading (`:747`, `Invite someone`) and the product already renders it as an
  `<h2>` (`page.tsx:781`). ⚠ **The heading is ONE text node and not a label plus a `<span>`, deliberately** —
  **and the reason first written HERE was measured FALSE by this same bullet's seventh mutation, above: a
  two-node composition left the accessible name unchanged and every arm green.** The form is kept because it is
  what the dispatch asked for; what holds it is the case's **STRUCTURAL assertion, not the name**. The middot is
  pinned as a character, so a lookalike dot or a hyphen reddens. ⚠ **The
  heading carries NO `aria-label`, `role`, `aria-selected` or `aria-describedby`, which is why the `/members`
  accessible-name ratchet cannot move on it** — `sweepAccessibleNames` counts exactly those four attributes and
  `rawMatches` is its un-ratcheted control. **No baseline file was touched, and the case is not claimed to be
  seen by that ratchet.**
  `apps/web/app/w/[workspaceId]/members/page.tsx`, `apps/web/test/members-page.test.tsx`, `Features.md`

## Sheet prototype parity (executor 1, 2026-09-20) — cases `16.81`–`16.99`

**Owner: _"make our build like the prototype."_** **The authority is
`design-system/interactive/desktop.dc.html`** — NOT `design-system/prototypes/TicketSheet.dc.html`, which nothing in
the repo cites and which matches our build much more closely, so comparing against it concludes "we are nearly
there". **Every comparison is style-matched:** the prototype is drawn in the flat language, so `data-style="hig"`
comes first — at the app's default (`neo`) our screens are neumorphic and look like a different design.

**The work splits in two, and the split is the task's own rule:** *styled differently* is a restyle; *structured
differently* is a feature. The PR body must say which list each item is on, and anything needing a route, a
migration or a disclosure the table does not name is a **STOP AND ASK**.

- **16.82** ✅ **`Full screen`** — the authority's pill (`desktop.dc.html:1119-1120`: 32px minimum height, fully round, an icon and a label that BOTH change), toggling **the scrim, the panel and the body TOGETHER** (the prototype's own three-part treatment, `:3396-3400`: the scrim goes opaque, the panel fills the viewport, the body becomes a centred 860px column). **All three parts are one property**: any one alone is a panel that grew while the page behind it stayed visible, which is what each part looks like on its own. Mutation-witnessed both ways — the scrim alone left behind reddens it, and a label that never turns around reddens it.
- **16.81** ✅ The sheet's sections are **ONE segmented control** — the authority's shape (`:1134-1140`) — rendered by the SHARED `SegmentedControl`, carrying the same `tablist` / `tab` / `aria-selected` roles the two bordered buttons had, **plus a `aria-label` the tablist never carried** (see the correction below). **⚠ THREE tabs since 2026-09-22, and this line read "Two tabs exactly" with the `Attachments` tab's ABSENCE pinned.** That absence was correct while the question of drawing a third surface was open; **the owner ruled it in** (sheet-parity spec decision 5 — *"add the Attachments tab"*), so the case now asserts the ruled shape. **The mutation witness turns around with it:** adding a third tab reddened this case when two were right, and the way to redden it now is REMOVING one — the assertion is `toEqual(['Details', 'History', 'Attachments'])` plus a length, so neither direction of drift passes. **⚠ The added `aria-label` is NOT seen by the accessible-name ratchet, and an earlier version of this line claimed a "ratchet RISE": no suite renders the sheet** (the sweeps navigate `/p/:projectId` without `?ticket=`, and the sheet mounts only when it is present), so the number cannot move either way today — the witness is the unit assertion, and the rise would be exactly one `ariaLabel` the day something renders it. **Three tabs; a fourth, `Graph`, when the host mounts a graph view (27.341, 2026-10-06; 29.256, 2026-12-10):** the case's second mount passes `knowledgeGraphSlot` and asserts exactly `['Details', 'History', 'Attachments', 'Graph']`, a third passes `workflowGraphSlot` and asserts the same four; the first mount, with no slot, keeps the three. (The label was `Knowledge Graph` until WTG3 T6.)
- **16.83** ✅ **The ticket-type list's ↑/↓ reorder had NO CSS RULE AT ALL**, and now has one — which is the whole case, because the class rendered as raw user-agent chrome for as long as it existed. **Measured in Chromium against the real screen:** `button.ticket-type-list__move` appeared in `ui.css` and `globals.css` **zero times**, against a positive control of `.ticket-type-list__row` in the same sweep; it painted `border: 2px outset`, `background: rgba(239,239,239,0.3)`, `border-radius: 0px`, `font-weight: 400`, `28.2 × 29.2`. **⚠ AND THE FIRST REPORT OF IT WAS MISDIAGNOSED** — the controller told the owner it was a *contrast* regression at 1.41:1; a class with no rule has no ratio of its own to be below, and the 1.41 was the stripped UA border colour the roster had been recording all along. **So this case does not pin a colour and must not be read as fixing one.** It pins that the rule EXISTS, that it carries the repo's ruled borderless-control roles (`--gn-fill-tertiary` + `--gn-text-accent` + `--gn-radius-control`, the same pairing `.gn-button` and `.gn-board-card__move` resolve this identical prototype constant to), that **no `[data-style]` block forks it** (13.340's positive scan, repeated for this class), and that the **44px tap target is taken over the prototype's own `32px`/`36px`** — the recorded divergence `.gn-board-card__move` already made, pinned so a re-transcription cannot land quietly. Mutation-witnessed **six ways, and each mutation dies on ITS OWN assertion**: the rule deleted (`rule()` throws), the fill swapped, `2.75rem` → `32px`, a `[data-style="neo"]` override added, `:disabled` `0.4` → `0.55`, and the `<li>` taken back off `display: flex`. **The three styles resolve from ONE unconditional rule** — measured in Chromium: `hig`/`minimal` at `rgba(39,58,99,0.11)` + 8px, `neo` at `rgba(176,152,132,0.16)` + 14px. **The glyph clears 4.5 in all six style×theme combinations on its real painted composite** — worst **`hig`/`minimal` DARK at `4.75`** (the full set: 4.75 · 4.75 · 4.98 · 5.18 · 5.18 · 5.85; an earlier draft of this line named `neo` light's `4.98` as the worst, which is **not the minimum in the author's own table**) — measured rather than assumed because the button's ground is the card, not the `surface` the existing `fillTertiary` case pins, and **no case in `tokens.test.ts` asserts this pairing** (its composited check at `:588` uses the default style only, over `surface`). **The layout half is part of it:** `<li>` is now the flex row the component's own comment claims ("the controls sit beside the door") and nothing honoured while `<li>` was `display: list-item` and the row door is `width: 100%` — measured before: pair top `205.7` against row top `234.8`, i.e. the pair sat on its own line ABOVE the row it reorders. **What it does NOT settle, named rather than assumed:** the owner's 2026-09-20 ruling that *dense in-list* controls take 24px has a checker that does not exist yet, so 44 is taken here — matching the repo's only other instance of this exact control — and **24 would LOWER a floor a live gate currently enforces.** That question and the rule to change are named in `ui.css`'s own block. `packages/ui/src/ui.css`, `packages/ui/test/components.test.tsx` *Amended 2026-09-29 by 20.351 (styling refresh Plan B): the control is a P-GHOST icon — transparent ground, `text-subtle` ink, full-round radius, a `fill-tertiary` hover/focus wash — in place of the `fill-tertiary` + `text-accent` + control-radius constant; the 44px and no-style-fork arms are unchanged.*

## The attachments read — a route over the table that has been waiting for a caller (executor 2, 2026-09-20) — cases `16.47`–`16.58`

**Dispatch: the controller's cycle-25 dispatch, option (A) — a thin route over the existing
`listTicketAttachments`.** The owner's ruling is the one-line kind, and this section is that read: the route, the
seam behind it, and the mount that had never passed the prop.

**What was measured before building, and why the shortcut was refused.** `listTicketAttachments`
(`apps/server/src/attachments/attachment-repo.ts:76`) was written and TESTED by Plan 7 with **zero production
callers** — every reference in the tree was a test — while `TicketSheetProps` has accepted an `attachments`
prop since Plan 6 and the product's single mount
(`apps/web/app/w/[workspaceId]/p/[projectId]/page.tsx`) never passed it. ⚠ **CORRECTED
2026-09-20: this read `apps/web/app/w/[entry]./page.tsx`, which is not a path in this repository — the mount
this task wired is the one named above, the same one `Features.md` cites.** The
tempting alternative needs no wire change at all and is **wrong**: the sheet's own history read serves the
OLDEST 200 events (`ticket-history.ts`, `ORDER BY seq ASC LIMIT`, no paging on the wire) and
`AttachmentList` returns `null` on empty, so a long ticket's recent attachments would vanish as a **drawn
absence** — the product quietly claiming there are none. The route was built instead.

**THE LOAD-BEARING PROPERTY IS THE VISIBILITY PREDICATE, and it is proved by AGREEMENT rather than asserted.**
The events door (`routes/tickets.ts`, `/v1/workspaces/:ws/tickets/:id/events`) guards with
`loadTicketRow` → 404 and then `canSee` → 404. The new route is registered beside it with the same two guards,
in the same order, answering the same `NOT_FOUND_BODY`, so "may this caller see this ticket" is still asked in
exactly one function (`visibility/can-see.ts:227`). Case `16.52` holds the two doors to identical status and
identical bytes for an unseen ticket and a nonexistent one, behind a positive control proving neither door
merely 404s everything.

- **16.47** ✅ The door serves THIS ticket's attachments, in creation order, in the shape the client's `AttachmentListEntry` upload arm names; an unauthenticated caller is refused (401) before any of it. The positive control for everything below.
- **16.48** ✅ **Never another ticket's rows** — two tickets with attachments in the SAME workspace, each door held to a SET DIFFERENCE against the other's ids in both directions. A containment assertion over one ticket is passed by a door that returns every attachment in the database; this is the shape that catches a missing `ticket_id` predicate, which is the one way a file from an unseen ticket could reach a list for a seen one.
- **16.49** ✅ **An empty list and a refusal are different answers.** A visible ticket with no attachments answers `200 {attachments: []}`; the same call for an id naming no ticket answers `404 {error:'not_found'}` **in the same run**. This is the pair `AttachmentList`'s null-on-empty docblock depends on — the one answer this door must never give is `[]` for a ticket the caller may not see.
- **16.50** ✅ **An invisible ticket and a nonexistent one are byte-identical**: status, parsed body, raw payload, and the two headers Fastify derives from the body, behind a 200 positive control. A status-code assertion twice is not this property — a route that 404s everything passes it.
- **16.51** ✅ A real ticket in a DIFFERENT workspace, probed through THIS workspace's path, is refused with the same bytes as the ghost — and the positive control is the same caller reading the same ticket successfully at its own workspace's path, so the refusal is about the path and not the viewer.
- **16.52** ✅ **The two doors agree about who may see the ticket.** For an unseen ticket, a nonexistent one and a foreign-workspace one, the attachments door and the events door answer the same status and the same bytes; the control is that both doors DO answer for a ticket the caller may see. This is the "same predicate, not a second weaker answer" proof.
- **16.53** ✅ The filename is `sanitizeFilename`d at this door as it is at the download door, so the list cannot say `bad"name.pdf` while the download names the same object `badname.pdf`. Fixture is a row no upload path wrote — the "some other writer put it there" case the download door already argues.
- **16.54** ✅ **The seam keeps the two states apart.** `getTicketAttachments` resolves `[]` for an empty list and REJECTS with the status it was (404) on a refusal — written as a pair in one run, because either half alone passes for the wrong reason (a method that always throws passes the rejection half; one that never throws passes the resolution half). `[]` has exactly one meaning here, which is what lets the sheet draw silence for it and a sentence for the other.
- **16.55** ✅ The five served fields map onto the upload arm IN THE ORDER the route answered (the list renders that order), and a `sha256` that is neither a string nor `null` is REFUSED rather than mapped into the view as `undefined`, where it would render as nothing and read as "no hash known" — which is what `null` means.
- **16.56** ✅ **The offline replica refuses this read with a NAMED absence while `getTicketHistory` serves the same fact.** The local ledger really does carry `attachment.added`, so the list looks derivable on the spot; the case applies the event to a real replica, shows the history door serving it (the positive control that makes the refusal a DECISION rather than an inability), and holds the refusal to naming what cannot be filled, why the ledger cannot stand in, and who closes it. Case `12.185` was updated in the same change set: its enumeration moved EIGHT → NINE, and its `Object.keys(REPLICA_GAPS)` comparison is order-sensitive, so the entry is inserted where the registry inserts it.
- **16.57** ✅ **The sheet keeps an empty list and a failed read apart.** All three arms in one run — entries (drawn), empty list (nothing drawn, and no sentence: the component must not turn "there are none" into a warning), and a failed read (a sentence carrying the transport's own reason, deliberately NOT dressed as `Loading…`). `attachmentsUnavailable` mirrors `NewTicketDialogProps.parentCandidatesUnavailable`, which draws its reason the same way. ⚠ **Amended mechanically on 2026-09-22** (sheet-parity Task 3): each of the three arms now opens the Attachments tab first, because the owner's ruling moved this section out of Details and behind its own third tab. The claims are unchanged — only the tab they are read under.
- **16.58** ✅ **The page asks the read for the OPEN ticket.** The real page renders, opens a real ticket, and the assertion is on the ARGUMENTS the production caller passes — a page that read attachments for some OTHER ticket would draw a plausible list and pass every screen-level assertion in `16.57`. Delete the read from the page and this reddens while `16.57` stays green, which is exactly why `16.57` could not catch it (the same argument `evidence-upload.test.tsx` makes for `16.31`). ⚠ **Amended mechanically on 2026-09-22** for the same reason as `16.57`: both arms open the Attachments tab before reading the list or the failure sentence. **The id is unchanged and the case is still the one that proves the CALL SITE** — a tab click is not a page behaviour and the assertion on `asked` is untouched.

### What is NOT covered, named rather than implied

- **The Drive-reference arm is not served, and cannot be.** `attachment.added` is a discriminated union carrying a
  reference as well as an upload, and `AttachmentListEntry` renders both; the `attachments` table has no kind
  column and its only writer is the upload door. The row and the event are two facts — a row exists the moment
  bytes land, the event is the client's claim about them, which `routes/attachments.ts` expects afterwards and
  which `Features.md` §9 records the web client does not post at all today. **No producer emits the reference
  arm at this commit** (swept). It becomes a silent omission the day one lands. **RECORDED, not fixed — owner:
  whoever gives the `attachments` table a kind column, or emits the reference arm for the first time.**
- **No browser measurement was taken.** The sheet's own summary says no suite renders it, and this change does
  not alter that: the two suites here are jsdom. The new CSS rule is a one-line twin of
  `.gn-ticket-sheet__history-error` and is asserted by neither a viewport nor a contrast run.
- **`check:db-tz` was not run** — it requires a live database and this lane never runs `docker compose`.
- **The route's own rate-limit placement is a decision, stated:** it is NOT in the `events:` bucket, because the
  only sibling read of a ticket's ledger — `GET /v1/workspaces/:ws/tickets/:id/events` — is not in any bucket
  either. ⚠ **CORRECTED 2026-09-20: this read "and this read is strictly smaller than that one", which is
  unmeasured and false in general — NEITHER read is bounded.** The argument is PARITY and it stands without the
  size claim: an unbounded sibling door has never been rate-limited, so a bucket on the newer door alone would
  bound one of two comparable reads and leave the other open. It is also NOT added to
  `HTTP_ORIGIN_PROTECTED_ROUTES`, which is a set of MUTATIONS: the file's own docblock says `GET` routes are
  absent "by definition and not by oversight", and CSRF needs a state change.

## The viewport suite reaches a gate, and the body floor SPLITS rather than dropping (executor 2, 2026-09-20) — cases `16.59`–`16.60`

**Owner ruling, 2026-09-20, on executor 2's ruling request:** *"wire it into the gate"*, and for the one
pre-existing red that stood in the way, *"move the eyebrows into the ratcheted label population, by a
named membership rule — section 4's 16px floor stays hard and unchanged for anything not declared a
label."* Both halves are below. **The lane minted exactly these two ids and no others.**

- **16.59** ✅ **The signed-out viewport suite RUNS on CI's gate, and the assertion is on what the job runs rather than on the job's name.** `apps/web/playwright.viewport.config.ts` drives a real Chromium at 390 / 768 / 1512 against a `next dev` built from the working tree, and until this change it was reachable only by an explicit `-c` spelling that no turbo task defined and that `.github/workflows/ci.yml` never named: **the string `viewport` occurred 0 times in that file**, measured with a positive control in the same invocation (the same grep found `e2e` nine times, `test:e2e:stack` three). The bill was measured rather than argued — the `/help` tap-target ratchet sat at **25 / 23 / 25** offenders at 390 / 768 / 1512 against recorded baselines of **10 / 16 / 16**, red on `main`, for as long as the topic sidebar has existed, and nothing could see it. `ci.yml` now carries a `viewport` job whose steps invoke `pnpm run test:e2e:viewport`, and `gate` waits on it. **The first assertion is the load-bearing one**: a `viewport:` key whose steps run nothing satisfies every name-shaped check while covering nothing, and then reads as coverage — strictly worse than no job, which is the same reasoning the `e2e` job's own comment gives for refusing a file-presence gate. Mutation-witnessed in both directions: delete `viewport` from `gate`'s `needs` and the test reddens naming that list; change the job's step to `echo` and it reddens on the command. Deliberately NOT a turbo task — a turbo verdict can be replayed from CACHE, and `turbo.json` already records `#270` reaching `main` behind a replayed green log. — `apps/server/test/ci/ci-workflow-shape.test.ts`, `.github/workflows/ci.yml`, `apps/web/playwright.viewport.config.ts`
- **16.60** ✅ **The body-text floor SPLITS into two populations by a DECLARED membership rule, and a moved label is still covered afterwards.** `/help` at 390px was the single red the wiring above would have imported: 17 offenders, every one an uppercase eyebrow LABEL — `p.gn-help__eyebrow` at 12.48px ×1 and `p.gn-help__section-eyebrow` at 13px ×16. Both sizes are owner-directed guide values (`c21246b0` moved 0.8125rem → 0.78rem under *"lets move the styling towards the guide"*; the 13px is annotated "all from the reference"), both sit inside the `0.78rem-1.3rem` band `type-scale.ts` itself calls the legitimate scale, and both clear `LABEL_FLOOR_PX` — they were red only for being `<p>` elements. ⚠ **The ruling asked one thing be CHECKED rather than assumed, and it decided the shape of the fix**: `p` is in `BODY_SELECTOR` (`p, li, dd, dt, td, figcaption, label`) and **NOT** in `LABEL_SELECTOR` (`span, small, div, …`), intersection empty — so removing these from section 4 without adding them to section 4b would have left them with **no floor of any kind, silently**. The fix is therefore a **SECOND SELECTOR**, `LABEL_SELECTOR` built from the declared table rather than typed beside it, and the element is still covered rather than merely excused. **The dangerous direction is guarded by leaving it alone:** an element not declared in `LABEL_IN_BODY` is still judged at 16px, hard. Three mutations, each reddening for the property it names: undeclare a label and section 4 names it at 16px again (`{"selector":"p.gn-help__section-eyebrow","fontSizePx":13,…}`); rename a declared class and the stale-entry guard reddens — *"exempt from section 4's 16px floor and covered by NOTHING"* — isolated at a width where section 4 does not assert, so only the guard can fire; reduce `LABEL_SELECTOR` to its base (**the exemption the ruling forbade**) and the hand-off assertion reddens with *"section 4 handed 17 declared label(s)… but the label sweep says it received 0 by declaration"*. That last one is why the hand-off is measured from BOTH ends: an exemption leaves the element in NEITHER population, which reads green. Measured at this head: the suite is **31 passed / 0 failed / 2 skipped**, where it was 30 / 1 / 2. No skip, no widened timeout, and **no re-baselined number** — `type-scale-baseline.json` is untouched and every key in it is still 0. — `apps/web/e2e-viewport/type-scale.ts`, `apps/web/e2e-viewport/responsive.spec.ts`

### What is NOT covered, named rather than implied

- **The cold cost of the CI job was NOT measured.** The suite takes **67 s wall** on a warm `.next` (31 passed / 0 failed / 2 skipped, `EXIT=0`); the cold figure was declined at the permission layer rather than estimated, so the honest statement is that the warm number is measured and the cold one is not. What the job adds beyond the suite is the browser install and `pnpm turbo run build`, both of which the existing `e2e` job already pays.
- **The CI job has never executed, and cannot be verified in CI today.** GitHub Actions on this account fails every job before its first step (`steps: []`, `runner_name: ""`, ~3 s), under the owner-waived billing block `controller-state.md:4600` records. Measured: **200 CI runs since 2026-09-07, 200 failures, 0 successes**; the last successful run of any workflow is `34023679658`, 2026-09-06. The command the job runs was therefore executed **locally, at this head**, and that is the only evidence available for it.
- **`e2e-stack/viewport.spec.ts` gets the label sweep but not these two assertions.** It imports `type-scale.js` and never `measureBodyText`, so the hand-off equality has no second side there, and the declared labels are on the signed-out `/help` route it does not visit. The stale-entry guard is carried on its `TypeScale` return but is not asserted there. **Recorded rather than fixed**; owner: whoever next touches the signed-in suite.
- **`check:db-tz` was not run** — it requires a live database and this lane never runs `docker compose`.

## The delete filter becomes a TYPE-ENUMERATED behavioural invariant (executor 2, 2026-09-20) — cases `16.88`–`16.90`

**Owner, on the shape: *"suggestion of the constraint: sounds good. proceed with it."*** The `Delete` feature row says
the whole truth about what shipped and then admits the hole in the same sentence: the predicate has **no choke
point**, it is AND-ed into hand-written SELECTs, and `#591`'s own reviewer measured that mutating a site to
`AND TRUE` left the whole server and app-core suites **green**. So the filter was held by **convention**, and a
later edit could un-filter a tombstone with nothing anywhere to say so. These three cases are the constraint.
**This lane's id block is `16.88`–`16.99`; it minted `16.88`–`16.90` and no others.**

- **16.88** ✅ **The client read surface is walked BY TYPE against the real door, so a sixteenth read method is a COMPILE ERROR rather than a silent omission.** `apps/server/test/integration/soft-delete-client-surface.test.ts` founds a workspace, builds a project/parent/child through `POST /v1/events`, soft-deletes a marker-carrying child **through the same door**, and asks the **real** `createOnlineDataSource` every question it can ask. **The load-bearing half is the guard, not the walk:** `absenceTripwire(key: keyof DataSourceQuery): AbsenceDecision` copies `paginationTripwire`'s device (`packages/app-core/test/views/list-model.test.ts:68`), so widening the type past those fifteen members makes the return unassignable — **MEASURED**: adding a sixteenth member reddens `tsc` with `TS2322: Type 'keyof DataSourceQuery' is not assignable to type 'AbsenceDecision'`, and the two implementers besides. Two `Record<AbsenceDecision, …>` tables (**visit** it and **decide** it) plus the tripwire itself make a new member a compile error on all three counts at once, including whether the marker can reach it at all. **The absence assertion carries a POSITIVE CONTROL in the same run** — every declared carrier must carry the marker *before* the delete — because a reader that returned nothing satisfies every absence claim. **One surface is declared RETAINED on the record, not skipped:** `getTicketHistory` legitimately serves a deleted ticket (*"Its history is retained, because other events cite it"*; `read/visible-where.ts:137-139`), and asserting absence there would be asserting a lie. `getTicket` is constrained here but **by a different mechanism** — `routes/tickets.ts:366` 404s on the domain `deleted` flag, not on the constant. **Mutation-witnessed: EIGHT sites un-filtered one at a time**, every one reddening **naming the surface**, no skips — board, list, search, both halves of My Work, attention, the workspace directory's count, and the rollup. (⚠ This read "seven" when it was written; an independent reviewer counted eight and could not reproduce a seven from any partition. The count is of MUTATIONS, and the table in the PR body lists them.) — `apps/server/test/integration/soft-delete-client-surface.test.ts`
- **16.89** ✅ **The paths no client query can reach are covered by their own fixtures, and the enumeration is PUBLISHED WITH ITS SCOPE.** `apps/server/test/read/soft-delete-background-paths.test.ts` covers the five sites Arm 1 is **structurally blind** to rather than merely under-covering — `state-occupancy` and `ticket-types/:typeId/population` are admin-only routes with no `DataSourceQuery` member beside them, and the two sweeps are background jobs: `runAutoCloseSweep` (`auto-close/sweep.ts:197`), `runNotificationSweep`'s due and stale arms (`notifications/sweep.ts:187`, `:265`), `readStateOccupancy` (`builder-reads.ts:362`), `readTypePopulation` (`:438`) — plus `ticketVisibleProjectIds` (`read/workspace-counts.ts:226`), **whose own docblock said "No fixture separates the two today; stated here rather than left as an absence"** and which this case is. ⚠ **Nothing gives THIS arm completeness and the file says so** — it carries the full table of all **seventeen SQL statements** that carry the rule (13 uses of the named constant + **4 written LONGHAND**, found by a SECOND sweep), which arm constrains each, and which are constrained by neither. ⚠ **THE TABLE WAS WRONG TWICE AND BOTH CORRECTIONS CAME FROM SOMEONE WHO DID NOT WRITE IT**: it first said fourteen, from a sweep for the constant; a reviewer mutated a site that sweep could not see and found it a survivor, and widening the pattern found two more. **A sweep is only as complete as its pattern, and "the constant" is not "the rule"** — *the universe is the bug*. ⛔ **And one sentence in this case's own docblock was REFUTED outright**: it claimed *"there is no question the client can ask that reaches them"*, while the **shipped web client reaches all three admin routes** through `apps/web/src/authoring/data-source-gateway.ts` (`getStateOccupancy`, `getTypeWorkflowPopulation`, `getTicketCountsByType`). Arm 1's blindness is a property of the TYPE it walks, **not of the product**. Every case pairs its tombstone with a **LIVE twin differing in exactly one respect**, so an absence is a filter rather than an empty world: `readStateOccupancy` reads **2** against **5** unfiltered, `readTypePopulation` and `readTicketCounts` each read **3** against **7**. Mutation-witnessed: **seven sites**, each reddening naming its own case. — `apps/server/test/read/soft-delete-background-paths.test.ts`
- **16.90** ✅ **TWO applications of the delete rule that NO arm constrains, both MEASURED as survivors rather than suspected — (a) the attachments, and (b) a TypeScript gate.** ⚠ **STATUS CHANGED 2026-09-20: (a) is FIXED — cases `16.96`–`16.99` — and (b) and (c) were NOT. STATUS CHANGED AGAIN 2026-09-21 (release batch B07): (b) is witnessed by `17.124` and (c) by `17.125`, so all three parts are closed and the marker is ✅.** It was 🟡 between those two dates for exactly this reason: this case is a composite, two of its three parts were open under their own named owners, and flipping it to ✅ then would have reported a fix that covered two thirds of what the sentence asserts. **The (a) half below is kept as written, because it is the measurement the fix was made from; the entries at the end of this file carry what changed.** **(a)** A soft-deleted ticket's ATTACHMENTS are still served, while the ticket itself 404s. MEASURED, RECORDED WITH A NAMED OWNER, NOT FIXED.** One row from `insertAttachment`, one ticket, deleted through the real door: `GET …/tickets/:id` → **404**, `GET …/tickets/:id/attachments` → **200** carrying the file — both read in the same run, with the same pair answering 200/200 **before** the delete, so the refusal is a filter and not a route that 404s everything. **THREE doors, and the third serves the BYTES**: the **list** (`GET …/tickets/:id/attachments`, `routes/tickets.ts:628`) guards `loadTicketRow` + `canSee`; the **upload** (`POST /v1/attachments`, `routes/attachments.ts:285`, guard `:356`) and the **download** (`GET /v1/attachments/:id`, `:482`, guard `:486`) guard on `canSee` alone. None consults deletion, for one ruling: `canSee` does not mean "not deleted". The sibling detail route carries the third guard they lack (`routes/tickets.ts:366`). ⚠ **The LIST half is MEASURED; the upload and download doors are read at the line and NOT independently measured — named rather than folded into the measurement.** The control is a grep with a control: `routes/attachments.ts` contains the word `deleted` **ZERO** times while the same grep finds it **6** times in `routes/tickets.ts`. **This is NOT one of the fourteen sites** — there is no predicate to un-filter, so no mutation in either arm's battery can reach it, and it is invisible to both arms rather than covered by either. That is why it is published here instead of left as an absence. **Owner: whoever next picks up the attachment surface.** Write-up: `gisik-nokma-lanes/EXEC-2026-09-20-softdelete-attachment-leak.md`. **(b)** The **18th application** of the rule is not SQL at all: `routes/my-work.ts:364` gates a CONTESTED claim's title on `row.deleted_at === null && (await canSee(…))`, and the file's own docblock calls it *"`LIVE_TICKET_WHERE`'s rule reaching the one surface that cannot filter its row"*. **MEASURED SURVIVOR** when recorded — with that conjunct removed, **89 tests across 7 files stayed green**, while the same command run against `my-work.ts:141` reported 18 failures, so it *could* fail and an edit to that very file reached the compiled artifact; neither arm contained the word `contested` and `my-work.test.ts` never exercised a deleted ticket. ⚠ **(b) IS WITNESSED since 2026-09-21 (release batch B07, round-1 F4): case `17.124` in `my-work.test.ts` is the contested-claim fixture this arm asked for, and the same mutation against it reads `Tests 1 failed | 24 passed (25)` at its own title assertion. The owner line is discharged.** **(c)** The client has TWO implementations of `DataSource` and Arm 1 walks only the ONLINE one: Plan 10's **replica** applies the same rule in TypeScript in `packages/app-core/src/replica/replica-data-source.ts` at the `if ((state.deleted ?? null) !== null) continue;` in `getTickets`' ticket enumeration and the `(state.deleted ?? null) === null` conjunct beside `closed` in `getBoard`'s filter (cited by CONTENT since round-1 F5: this sentence carried `:947`/`:980`, which had come to rest on other lines), each docblock naming `LIVE_TICKET_WHERE` as the rule it carries. **BOTH MEASURED SURVIVORS** — remove each conjunct in turn and app-core's replica suite reads 27 passed / 0 failed; the mutation reached the artifact because THAT suite imports `../../src/replica/replica-data-source.js` by relative path. ⚠ **This sentence also published `apps/server`'s `test/dual-client` at 21 passed / 0 failed under the same warrant, and the warrant was false of it (round-1 F2, release batch B07): `test/dual-client/rig.ts` imports `@gisik-nokma/app-core` by PACKAGE NAME through a `dist` nothing rebuilt, so that half measured the built copy with both gates intact and is WITHDRAWN as evidence; the 27/0 half is the measurement and it is sufficient.** ⚠ **(c) IS WITNESSED since 2026-09-21 (release batch B07, round-1 F5): case `17.125` in `replica-deleted-reads.test.ts` holds the deleted-ticket fixture, and each of the two mutations reddens exactly its own case there (`Tests 1 failed | 5 passed (6)`, twice). The owner line is discharged.** ⚠ **The pre-existing I2 note above already named these two as unconstrained, at `:888`/`:921` — it was RIGHT about them and its line numbers had rotted**, which is the case for citing by what a line READS rather than by where it sat. **Owner: whoever next picks up Plan 10's replica reads.** — `apps/server/src/routes/tickets.ts`, `apps/server/src/routes/attachments.ts`, `apps/server/src/attachments/attachment-repo.ts`, `apps/server/src/routes/my-work.ts`, `packages/app-core/src/replica/replica-data-source.ts`

### What is NOT covered, named rather than implied

- **Arm 2's completeness is a LIST, not an inheritance.** Arm 1 cannot fall behind the type it walks; Arm 2 can fall behind the sweeps it lists. It is defended by the published table in its own docblock and by nothing else — a fifteenth site spelled into a SELECT tomorrow is invisible to both arms until someone re-runs the symbol sweep. The sweep is `git grep -n 'LIVE_TICKET_WHERE' -- apps/server/src`, and it must be run **for the SYMBOL**: a search for the literal `deleted_at` reports **ZERO** in `auto-close/sweep.ts` and `notifications/sweep.ts`, which splice the named constant, and that silent empty is how the dispatcher was first misled.
- **The marker is a TITLE; a surface carrying ticket content in another field is not covered by it.** That boundary is exactly what the attachments leak lives behind, and it is stated in Arm 1's decision table at the `getTicketAttachments` row rather than left for a reader to infer.
- **Neither arm runs the app.** Arm 1 drives the real route through `app.inject` (no socket, no browser) and Arm 2 calls the readers and the sweeps in-process. A web-layer consumer that re-implemented a filter would be outside both.

## The attachment doors and the tombstone (executor 1, 2026-09-20) — cases `16.96`–`16.99`

**Owner, on the recommendation: *"attachments leak: do as you recommend."*** `#591` gave a soft-DELETED ticket a
third guard on its DETAIL route and left the routes beside it carrying only `loadTicketRow` + `canSee`. `canSee`
is the VISIBILITY predicate and by its own written ruling does not mean "not deleted"
(`read/visible-where.ts`: *"Deletion is not visibility"*), so a ticket the product had removed from every view
kept serving its file list, kept serving **the bytes**, and kept **accepting uploads** — content accreting onto
a ticket nobody can see, which is the worse half of the disclosure.

**MEASURED at the base before any fix, one ticket, through the real doors**: live, the list answers 200 with the
row, the download door streams the exact bytes, and the upload door answers 201; after `ticket.deleted` through
`POST /v1/events`, the detail route 404s while the list still answers **200**, the download still answers
**200**, and the upload still answers **201**. Those four arms are the new suite's RED, and the two arms that
must NOT move — the empty list's 200 and a ticket the caller may not see — are green BEFORE the change, so a
fix that broke them could not be mistaken for one that worked.

**The fix is a THIRD GUARD AT THE ROUTE and never a widened `canSee`**: `read/live-ticket.ts` asks
`LIVE_TICKET_WHERE` — the constant this repo wrote so the rule has one spelling and stays greppable — and each
door calls it after `canSee`, answering the same 404 body it already answered. Folding deletion into the
visibility predicate would break the `canSeeResolved` cross-check AND make `listVisibleTickets`, whose SELECT
has no `proj_tickets` in its FROM, a runtime "missing FROM-clause entry for table t".

**This lane's id block is `16.96`–`16.99` and it minted all four. Why not from `16.91`:** the allocation table
above gives executor 1 `16.81`–`16.99`, and the merged soft-delete lane's own handoff claims `16.91`–`16.99` as
its block and is **live in the tree while this was written** (`exec2/comment-thread`). `16.91` is inside both
claims, so it is the one id that can collide; the top of the shared block cannot. Executor 2 spent `16.88`–`16.90`
and stopped there.

- **16.96** ✅ **A tombstoned ticket gets the SAME refusal from every refusing door within its family, and the two HISTORY doors still serve it — pinned rather than discovered.** The four doors that answer 404 for a deleted ticket are asserted against the ghost's own answer for their own door — the two `routes/tickets.ts` doors (detail, attachments list) against the ghost *list*, and the two `routes/attachments.ts` doors (upload, download) against the ghost *upload* and the ghost *attachment id* respectively — so neither can pass on the other's behaviour. **The asymmetry is the other half and is asserted**: `GET …/tickets/:id/events` answers 200 carrying the `ticket.deleted` event and `GET /v1/tickets/:id/history` answers 200, because *"Its history is retained, because other events cite it"*. The owner has ruled the FILES are not that question, and the attachments route's own docblock claim that the ledger and the files are *"one question about one ticket"* is corrected by this change rather than left standing beside it. A live ticket's events door answers 200 in the same run, so the two 200s are not an empty world. ⚠ **THE TWO FAMILIES DO NOT AGREE WITH EACH OTHER, and the suite does not assert that they do**: `routes/tickets.ts` refuses with `{error: 'not_found'}` and `routes/attachments.ts` with `{error: 'not-found'}` — MEASURED here, a recorded divergence whose owner is *"whoever next touches `attachments.ts`"*. **This lane IS that owner and declines it deliberately**: it is a wire-vocabulary change to a shipped API, not this leak, and six assertions in `attachments-{download,upload}.test.ts` pin the hyphen. Recorded in the PR body. — `apps/server/test/integration/soft-deleted-attachments.test.ts`
- **16.97** ✅ **The attachments LIST door refuses a tombstoned ticket, and refuses it byte-identically to a ticket that never existed.** Live, the door lists the ticket's file (the positive control, so a door that 404s everything cannot pass); then the tombstone, through `POST /v1/events`; then the detail route's 404 is read as the reference that the delete landed. The deleted answer is compared to the GHOST ticket's answer on the raw payload **and** every header but `date` — a status code alone is not this property. **The arm that must not regress is in the same run**: the same ticket, asked by a signed-in person with no membership anywhere, still answers 404 for the reason it always did, held against the ghost rather than against the tombstone's own answer. A second case keeps the **empty list at 200** with a live ticket holding no files — the pair case 16.49 pins, and the one that must not be folded into the new guard, because `AttachmentList` returns `null` on empty (*"must not promise there are none"*). — `apps/server/src/routes/tickets.ts`, `apps/server/src/read/live-ticket.ts`
- **16.98** ✅ **The UPLOAD door refuses a tombstoned ticket, and NOTHING ACCRETES — asserted at two levels, because "the request was refused" and "nothing was stored" are different claims.** The `beforeAll` uploads each fixture's file through the real door, so the 201 is the live control; after the tombstone the same upload is refused, byte-identically to the ghost ticket's upload. **The accrual proof is the load-bearing half**: the object store is counted before and after the refused upload and reads the same, AND the ticket is RESTORED through the product's own undo (`ticket.restored`) and its list read back — showing the refused file is absent from the list it would have joined. The store count alone would miss a row written without bytes; the list alone would miss an object written without a row. — `apps/server/src/routes/attachments.ts`, `apps/server/src/read/live-ticket.ts`
- **16.99** ✅ **The DOWNLOAD door, which serves the BYTES, is the one where a 200 after the delete is the whole disclosure rather than a hint of it.** Live, the exact bytes come back (`rawPayload.equals(FILE)`, not a status check — this door's whole job is the content). After the tombstone: the shared 404, byte-identical to a nonexistent attachment id, **asserted not to be the file**, and with `content-disposition` absent. ⚠ The door was asked whether it resolves through the ticket at all, because an attachment id is addressed on its own and a caller holding a pre-delete URL never passes a ticket-scoped route: **MEASURED, it does** — the handler reads the row, takes `row.ticketId`, and asks `canSee` about the TICKET, so the guard is the ticket's and is asked here as well as at the list door. ⚠ **`x-content-type-options` is deliberately NOT asserted absent here, and that is a measurement, not an omission**: `http/security-headers.ts:51` sets the same header on EVERY response of the assembled app, so in this suite its presence is the security surface's and says nothing about this handler. The route-isolated `attachments-download.test.ts` is where the handler's own header discipline is observable. — `apps/server/src/routes/attachments.ts`

**The independent review ran BEFORE the PR opened, told to falsify, and it earned its keep**: eight load-bearing claims, each answered `CONFIRMED / REFUTED / IMPRECISE` with the `file:line` it read — **6 confirmed, 2 imprecise, 0 refuted, plus five findings**, two of which needed action and were taken.

1. ⚠ **The refusal-ORDER note in `routes/attachments.ts` was left stale by this change.** Its own list said *"In the order they can actually fire"* and had seven steps; the tombstone 404 is a **second, distinct 404 reason** and appeared nowhere in it. Corrected — the list now has eight steps, with step 6 named as the tombstone and the reason it sits BELOW the visibility refusal (a caller who may not see the ticket must get that answer whether or not the ticket is also deleted, or deleted-ness becomes an inference they were never owed) and ABOVE the byte-decided refusals (a tombstone must not become detectable by uploading rubbish). The renumbering is called out in the text, because a reader comparing it to an older copy will find the numbers moved.
2. ⚠ **The equivalence paragraph in `read/live-ticket.ts` named ONE divergence where there are TWO.** It said the detail route and this reader differ in "ONE reachable-in-theory case"; the mapper's OR (`deleted_at === null || deleted_by === null`) makes a second — a row with `deleted_at` set and `deleted_by` NULL is SERVED by the detail route and REFUSED here. Both are unreachable through the writer, and both are now named, with the sentence that matters: **the equivalence is a fact about the WRITER, not about the schema.** No writer but `upsertTicket` reaches `proj_tickets` today; the day one exists, these doors can drift and nothing would notice.
3. **Confirmed rather than assumed, and the confirmation is the review's own best reading:** 16.98's two accrual levels are **complements, not redundancy.** Mutating an object write onto the refused path reddens the store count and leaves the restore-then-list arm GREEN; mutating a ROW write reddens the restore-then-list arm and leaves the store count GREEN; and with the store-count assertion neutralised, an object written on the refused path leaves the whole file **6 passed / 0 failed**. Each level is blind to the other's half, so neither alone is the property.
4. ⚠ **The review's own first row-mutation was invalid and it caught that itself**: inserting unconditionally produced a 500 and **six skipped**, the same "a mutation that never ran looks killed" shape this lane's own battery hit. Re-cut to act only on the refused path, which is what produced the reading above.
5. **All three restored files verified by checksum** (pre == post), tree left clean, HEAD unmoved — reported by the reviewer, which also independently confirmed the door sweep, the untouched `visible-where.ts`, and the history asymmetry.

**The mutation battery — four mutations, all four killed, control green before and after, restore verified by checksum.** M1 list-door guard disabled → **16.97** and **16.96** redden, nothing else. M2 upload-door guard disabled → **16.98** and **16.96**. M3 download-door guard disabled → **16.99** and **16.96**. M4 the RULE itself (`LIVE_TICKET_WHERE` → `TRUE`) → all four redden and **the two must-not-regress arms stay green**. Every mutation reddens its own door's case and the agreement case — which is what 16.96 asserts, so it is expected to move with any door — and leaves the other doors' cases untouched. ⚠ **The first run of this battery was INVALID and is recorded because the failure mode is the one this repo keeps meeting**: M1–M3 replaced the `if (…) {` LINE with a comment, leaving an orphaned block, so the file would not parse and the run reported **zero tests** — which the script's own verdict logic scored as a SURVIVOR, the damaging direction that condemns a check which is fine. Fixed twice: the mutation now disables the condition (`if (false)`) so the file still parses, and the runner refuses any run whose test count is not 6, because a mutation that never ran is not a mutation that survived.

**A SECOND suite's mutation battery covers the repair that rode along with this change** — `S1` empty the refusal pin, `S2` remove the tolerance, `S3` disable the list-door guard. All three killed; see 16.90's status note and the entry below.

### What is NOT covered, named rather than implied

- **`GET /v1/workspaces/:ws/tickets` (the workspace ticket list) has no soft-delete predicate**, and that is a RECORDED ruling rather than an omission (`visibility/visible-tickets.ts`): its SELECT has no `proj_tickets` in its FROM, so the column is unreachable without adding a join, and the same note records that the route has no client consumer, measured by a sweep of both clients against a positive control. Not touched here.
- **The two HISTORY doors** (`…/tickets/:id/events`, `/v1/tickets/:id/history`) are deliberately left serving — 16.96 asserts that rather than closing it.
- **`routes/my-work.ts`'s contested-claim title gate and the replica's two TypeScript applications of the rule** remained measured survivors under their own owners when this was written — 16.90 (b) and (c), unchanged by that lane. ⚠ **Both witnessed 2026-09-21 by release batch B07: `17.124` (b) and `17.125` (c).**
- **The refusal costs one extra query per request on three doors**, and nothing asserts the query count. `read/live-ticket.ts` records why it is a separate read rather than a field taken off the state the detail route already holds.
- ⚠ **`read/visible-where.ts`'s published COVERAGE COUNT is now stale, and this lane did not correct it.** Its docblock says *"**17 SQL statements carry the rule** (13 + 4)"*; this change adds one more (`read/live-ticket.ts` splices the constant against `proj_tickets t`), so the total is at least one short, and three of this change's applications are at ROUTES rather than in SQL, so the constant-vs-longhand axis is no longer the only split. **The dispatch forbids editing that file** — the fix is a guard at the route, never a change to the predicate — so the correction belongs to **whoever next touches `visible-where.ts`**, and the same docblock already says why a bare total is the wrong artifact to trust: three earlier versions of it (11, 14, 17) were each wrong, and *"the method is the thing that matters and the method is the grep."*

## The Add-subtask affordance (executor 1, 2026-09-20) — cases `16.91`–`16.95`

**The offering, not the refusal.** The owner pressed **Add subtask** on an Errand and was told
`"Errand" cannot go under "Errand": a ticket's parent must be a bigger kind of work.` **The refusal was
correct and the server was right.** What was wrong was the payload: `addSubtask` sent
`typeId: state.typeId` — the PARENT'S OWN type, which is what `typeId: state.typeId` sent — and
`checks/hierarchy.ts:133` refuses `type.rank <= parentType.rank`, which EQUAL RANKS satisfy. So the
control was dead on **every** ticket, in **every** workspace, for **every** type, and the owner's report
was one instance of a universal failure rather than a property of `errand`. MEASURED at the payload
before any fix: pressing the button on an `errand` produced `typeId: 'errand'`.

**Nobody chose that type; it was inherited.** `git blame` puts the line in door F's lane (`b6c88359`,
2026-09-19), whose docblock argues `start: 'focus'` and the title rule at length and **never mentions the
type**. The one case that covered it asserted `typeId: expect.any(String)` — it could see that a string
was there and not WHICH, so the field that was wrong was the field the case declined to name, and its
fake source always commits, so the refusal path was never reached from a test. The prototype names this
operand and gets it right: `type: "Task"` (`desktop.dc.html:3654`), a FIXED type, never the sheet's.

**The affordance and the payload now read ONE answer.** `subtaskTypeFor` asks the rank rule in the one
direction the client can answer — a legal child is a type whose rank is **strictly greater** than the
parent's — over the **workspace's own ladder**, never `BUILTIN_TICKET_TYPE_SEEDS`.

⚠ **`DEEPEST_RANK` is NOT a bound here, and reading it as one is the natural mistake.** The constant
(= 4, `packages/domain/src/ticket-types.ts:136`) governs ROOT creation alone — a type at that rank or
below may not sit at project root (`hierarchy.ts:108`) — while a child's rank is unbounded above, which
is that file's own reason for writing `>=`: *"a type DEEPER than sub-task is smaller still and cannot
coherently be exempt… `===` would leave an escape hatch where defining rank 5 floats your tickets free."*
The interval is `(parentRank, ∞)`, and the dispatch that opened this work wrote `(parentRank, DEEPEST_RANK]`.

**The ladder this was measured against is the owner's**, read READ-ONLY from the dev database
(`proj_ticket_types`, port 54330): workspace `0TZSS5W6ATCTF2YBPMWGGP9JF5` holds `epic 1 · story 2 ·
task 3 · errand 3 · sub-task 4`. **`errand` is workspace-defined at rank 3, sharing a built-in's rank**,
so a fix hard-coded to the built-ins would agree with a default workspace and disagree with the one the
owner is looking at. For an Errand a legal child **does** exist (`sub-task`, rank 4), so the dispatch's
proposed sentence — *"This is an Errand. Nothing smaller can sit under it"* — is **false of the ticket it
was written for**; the sentence now names THIS ticket's type, read off the ladder.

**Three LADDER states, but FIVE render outcomes, and the extra ones are the point.** *"No type is deeper"*
and *"the ladder has not been read"* are different facts, and rendering the first for the second asserts an
absence this client has not measured — `Features.md:88`'s rule for the New-ticket control, *"TOLD … rather
than handed an empty one"*. The outcomes: an unread ladder renders **nothing** and claims nothing; a ladder
read but unusable — **the read FAILED**, **this ticket's type is ABSENT from it**, or **no type is deeper** —
renders **its own sentence for each**, which is three distinct sentences and not one; and a READ ladder with
a legal child draws the form. **A disabled control is never one of the answers** — it
still asserts the action exists.

- **16.91** ✅ **The form is WITHHELD where no type in the workspace's ladder is deeper, and the sentence names THIS ticket's type.** The withheld arm is `sheet-subtask-withheld`, `role="status"` and not `alert` — nothing went wrong and nothing was attempted; it is the role the New-ticket dialog's unavailable-parent sentence already wears. **The control is in the same run**: one rank deeper and the form is back, so a withheld arm cannot pass for a component that never draws anything. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.92** ✅ **THE OWNER'S CASE: an Errand takes a subtask, and the child's type is LEGAL — asserted in both directions so a fix sending some OTHER illegal type cannot pass by differing.** `expect(payload.typeId).not.toBe('errand')` AND `.toBe('sub-task')`, plus the parent, on a ticket whose type shares a built-in's rank. `sub-task` (rank 4) is the shallowest type strictly deeper than rank 3. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.93** ✅ **An unreadable ladder and an UNKNOWN ticket type each withhold the form and SAY which question could not be answered — never a silent absence, and never each other's sentence.** Two arms, because a case that only threw would be satisfied by a fix that collapsed "could not read" and "this type is not in the ladder" into one state. Arm one carries the read's own words; arm two is the shape `16.26` already records — an empty or partial ladder is something the product really serves. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.94** ✅ **The built-in `Task` is preferred ONLY where it is legal, and its absence withholds nothing — both directions, because either arm alone is passed by a rule nobody wants.** Arm one: a ladder with no `task` in it at all still yields a legal child (`chore`), which a fix that looked up the built-in id and did not fall back would withhold. Arm two: under an `epic` (rank 1) with the owner's ladder the shallowest legal child is `story` (rank 2) and the answer is `task` (rank 3) — the prototype's own operand — which a rule that never preferred it would miss. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.95** ✅ **While the ladder is still unread NOTHING is offered and NOTHING is claimed — and it arrives.** An absent control may mean "not yet" or "not ever" and only the arrival distinguishes them, so both arms are in one case: the deferred ladder resolves and the form appears. Rendering the 16.91 sentence here would assert an absence the client has not read. — `packages/app-core/src/views/ticket-sheet.tsx`

**The mutation battery — five mutations, all five killed, and EVERY RUN ASSERTED ITS TEST COUNT (100), because a mutation that makes the file unparseable runs ZERO tests and a `failed`-only verdict scores that as a SURVIVOR — the damaging direction that condemns a check which is fine.** M1 the payload reverted to `state.typeId` → **16.20, 16.92, 16.94**. M2 the form drawn regardless of the answer → **16.91, 16.93, 16.95** — exactly the three withholding cases and nothing else. M3 the `task` preference dropped → **16.94 ONLY**, which is why arm two of that case exists. M4 `rank >` → `rank >=` → **16.20, 16.91, 16.92, 16.94**. M5 the unread state collapsed into the unknown-type state → **16.93, 16.95**. Each mutation reddens the cases that own its property and leaves the rest green; the file was restored and checksum-verified after every one.

**One judgement in this change is FLAGGED FOR A RULING rather than settled here.** Where the prototype's `Task` is not legal — under a `task`/`errand` parent (equal rank) and under a `sub-task` parent — the fallback is the **shallowest legal type**. Whether it should instead be the deepest is a product question and the owner's; `subtaskTypeFor` is a pure function with its own cases so the answer changes in one line. **The withheld sentence is likewise provisional and the owner's**, quoted verbatim in the PR body.

**Two cases moved with this change, and one of them was the check that let the defect ship.** `16.20`'s `typeId: expect.any(String)` is now the literal `'sub-task'`; and the shared `sheetSource` ladder gained `sub-task` (rank 4), because the default world must be one where the Add-subtask form can legitimately draw — with the ladder as it stood (`task` 3, `epic` 1) NOTHING could sit under the default ticket and every case that presses the button would have become a case about a correctly-withheld form. It changes no existing case's behaviour: the ladder is read for the `Type` row's NAME (which resolves off `task`, untouched) and for this decision.

### What is NOT covered, named rather than implied

- ⚠ **THE WITHHELD SENTENCE CLAIMS MORE THAN THE CLIENT MEASURED, AND THE REVIEW FOUND IT (F7).** *"This is a X. Nothing smaller can sit under it"* is a statement about the WHOLE WORKSPACE, computed from whatever `getTicketTypes` returned. If a ladder is PARTIAL — it holds this ticket's type but not a deeper type the workspace also has — the sentence asserts an absence out of a read that did not cover the world. **16.26 already records that a partial or empty ladder is a shape the product really serves**, and the docblock above argues only the unread-versus-empty distinction, not this one. **The failure direction is safe** — withholding can only UNDER-offer, and an offered form is always legal — so this is a product caveat and not a defect, and it is recorded rather than fixed because narrowing it would mean refusing to answer at all on a partial read, which is a worse screen. **Owner: whoever next touches this section's copy or its ladder read.**
- ⚠ **`errand` and `task` share rank 3, and nothing in the product prevents a workspace from defining two types at one rank.** This change reads that ladder correctly rather than assuming uniqueness; it does not add a constraint.
- ⚠ **The withheld sentence is single-line copy owned by the owner.** It ships as a default and is quoted verbatim in the PR body so it can be changed in one line.
- **`precheck.ts` still answers `not-evaluated` for both `ticket.created` and `ticket.reparented`**, and this change does NOT touch it: that module reads `ClientStateCache`, which holds no ticket-type store (`precheck.ts:251-267`), while the sheet reads the ladder over the wire. The two are different questions about different facts, and the sheet's answer decides only what to OFFER — never whether the event will be accepted, which stays the server's.
- ⚠ **A POPULATION OF `file:line` CITATIONS INTO `ticket-sheet.tsx` HAD ALREADY ROTTED, AND THIS LANE MEASURED IT RATHER THAN SWEPT IT.** Adding 171 lines to that file shifts every citation into it below the insertion. The population, counted with the unit NAMED because three units give three different numbers: **45 occurrences, 41 distinct (file, line) pointers, across 13 files** (one of the 13 is not Markdown — `packages/editor/src/components/TicketEditorSlot.tsx:35`). **Only TWO were live pointers, and both are repointed** — `docs/lanes/controller-state.md:116`'s `:1683-1693` (now `:1807-1817`) and `:1745-1778` (now `:1869-1902`) — each verified by re-reading the new line, which is `gn-ticket-sheet__parent` and the chip's own docblock respectively.
- ⛔ **AND A THIRD WAS REPOINTED, THEN WITHDRAWN — the independent review caught it and it is the most instructive thing in this change.** `docs/lanes/executor-2-state.md:1374`'s `:491` was repointed to `:554` on the strength of a PARTIAL read of its own prose. Read in full, that sentence is *"the comment is carried end-to-end (`transition-dialog.tsx:376` → `ticket-sheet.tsx:491` → `domain/src/workflow.ts:185`)"* — and old `:491` is `const page = await dataSource.query.getTickets(…)`, the SUBTASKS live query, not the comment carry (old `:617`, now `:680`). **So `:491` was ALREADY WRONG and repointing it was an arithmetic shift of a rotten pointer — precisely the practice this note says it refuses.** The file is reverted whole and carries no change from this lane. **Content plausibility is not liveness**, and a partial read of the citing sentence is not a read of it.
- ⚠ **A FOURTH CANDIDATE WAS WITHDRAWN before it was touched**, on the same rule: `docs/lanes/executor-state.md:693`'s `:1596-1607` reads as a live pointer to a component comment and is a HISTORICAL record of where a hold was written down.
- **The rest were ALREADY WRONG before this change.** The evidence is the cited lines themselves, and ⚠ **this list is a SAMPLE OF EIGHTEEN, not all 45 — I read the cited line for each one named here and for no others, and any not named is UNVERIFIED**: `docs/hig-second-audit.md:44` cites `:334-343` for the three self-describing parent branches and old `:334` is `canSetVisibility = true,` (the branches are at `:1679-1693`); `docs/product-coverage-map.md:239` and `docs/lanes/executor-2-state.md:1324` both cite `:979` for the Assignee picker and old `:979` is a docblock line about the prototype's handler (the picker is at `:1311`); `docs/lanes/controller-state.md:729` cites `:1135-1136` for the subtask row's two spans and old `:1135` is the refusal comment (the spans are at `:1800`); `test-cases/13-second-wave-board-actions.md:1105` cites `:429` for `TicketSheet` rendering `Sheet` and old `:429` is `);` (`<Sheet` is at `:516`); `docs/hig-reconciliation-audit.md` cites `:391-403`, `:480-509`, `:371-373`, `:170`, `:298-315` and `:324` for constructs that sit at `:1249`, `:2062`, `:1282`+, `:1521` and `:1653`+; `docs/lanes/owner-holds.md:128` cites `:486` and the `ticket.field_set` submit is at `:612`; `docs/superpowers/specs/2026-09-17-backlog-and-closed-design.md`'s `:195`, `:184` and `:279` are the `submitting` state at `:411`, `transportError` at `:361` and `submitTransition` at `:607`.
- ⚠ **AND THE BUCKET IS NOT ALL ROT: four of the rest are DELIBERATELY HISTORICAL and must not be counted as wrong.** `docs/lanes/executor-state.md:1011` names `:276` and lists the real sites in the same breath (*"resolved BY CONTENT … the real sites are `:501/:543/:585/:705/:868`"*); `:1979-1985` is a table whose own text records *"P25 deleted the absence"*; `docs/lanes/owner-holds.md:127` quotes a sentence that *"was TRUE when written"*; and `test-cases/13-owner-requests-and-backlog.md:1144` is a from→to repair mapping (`:276`→`:299`). **A citation that tells the reader to re-measure self-corrects**, and the same reasoning that withdrew `:693` applies to these.
- ⚠ **The rotted ones are NOT repointed, deliberately**: mechanically shifting an already-wrong citation relocates it and makes it look maintained — which is exactly what the withdrawn third repoint did before the review caught it. Nothing detects any of it: `check:citations` counts CASE-ID citations (this file: 79 cited / 0 uncited) and **no gate resolves a `file:line`**. **Owner: whoever next edits `ticket-sheet.tsx` at scale, or the owner of a future citation gate** — the old→new map is reproducible from `git show origin/main:packages/app-core/src/views/ticket-sheet.tsx` against the working tree.
- **The refusal path itself is unchanged and is still reachable from other clients**: a caller that POSTs `ticket.created` directly can still send a same-type child and still gets `hierarchy.rank`. This change removes the SHEET as a route to it, which is what the dispatch scoped; it does not make the refusal unreachable in the product.


## The breadcrumb ancestor chain and the parent-indicator merge (executor 1, 2026-09-20) — cases `16.63`–`16.71`

**The dispatch's §1 premise was MEASURABLY FALSE and this section records it rather than inheriting it.** The dispatch says
*"the owner says 'should show the ticket key' — and `#595` shipped the key, so use it."* What `#595` shipped is the key's
**composition** and the two **prefixes**; the NUMBER — a ticket's position among its project's creations — had **no route
consuming it**, and `Features.md:456` said so in as many words (*"NO SCREEN RENDERS IT YET"* — a sentence THIS change set replaced,
quoted in the past tense for that reason), with this very crumb enumerated
as a `·` site awaiting an owner. So the key crumb was a **wire-contract extension**, not a transcription — and the epic crumb
was the same: `TicketRead` is seven fields and carries no `epicId`, while the only walk that computes one (`routes/list.ts`'s
`epicAncestors`) carries a SQL visibility expression, in a route whose own docblock reads *"No SQL here re-states who may see
what."* Both were built; the two decisions taken are named in `16.69` and `16.70`.

**⚠ ONE ID CARRIES SEVERAL ASSERTIONS HERE, AND THAT IS DELIBERATE.** The controller reallocated this lane's upper block
(`16.72`–`16.80`) to exec 2 while this work was in flight, so thirteen assertions were brought inside a nine-id block **by
grouping arms of one property under one id** — never by dropping an arm. Which `it`s share an id is stated in each entry.

- **16.63** ✅ **The chain is the ANCESTOR CHAIN — `workspace › project › [epic] › [parent] › key` — and the STATE is not a crumb.** Two assertions under one id, because the second is the first's negative half. The order is `desktop.dc.html:3404-3425` transcribed rather than invented. ⚠ The state crumb is gone and should never have been there: the authority has none, and the sheet was built to `Workspace › Project › State` because the state was *"the one crumb whose source is IN this component"* while the ancestor chain *"would need a third host prop or a read"* — **the cheap reading was built and the authority's actual chain was not.** ⚠ **The removal carries a property it would otherwise have ORPHANED**: the old state crumb asserted *"the workflow's NAME for the state, not the raw id"* and was the only case in that file owning it, so both arms follow the element to the state chip in the same case. ⚠ **Amended on 2026-09-22** (sheet-parity Task 3): the positive-control arm is now scoped to `.gn-ticket-sheet__state` rather than the whole page, because the header's new chips line draws its OWN state chip and a page-wide `getByText('Doing')` would find two nodes. **The property — the workflow's NAME, never the raw id — is unchanged**; a body-wide query would have started failing for a reason that has nothing to do with what the arm names. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.64** ✅ **An ancestor crumb is a control ONLY where it can be honoured — a link that opens THAT ancestor's sheet with `onOpenTicket`, a plain pill without it.** Two assertions under one id. The LINK arm is asserted on the **ARGUMENT** and each crumb is clicked **SEPARATELY**: a crumb wired to the ticket's own id, or to one id shared by both crumbs, would satisfy *"the handler ran"*. The PILL arm asserts the ancestor is still NAMED. The last crumb is asserted a `SPAN`, so there is no click for a traversal to loop on. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.65** ✅ **A RESTRICTED ancestor is NAMED, NEVER DROPPED, and is never a control.** Dropping it would make a restricted chain render as a SHORTER one — the vanish `invariant 5` forbids, and the reason the parent indicator has a restricted arm at all. The chain is asserted to still be FIVE long, so the arm occupies its own place rather than collapsing the hierarchy; the id the read sent is asserted absent. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.66** ✅ **The last crumb is the ticket KEY; a `null` key falls back to the TITLE and never to `state.id`.** Two assertions under one id, because the fallback is the key arm's own edge. The wrong fallback is the plausible one: a ULID is not a key, and `my-work.tsx`'s *"id-only rather than blank"* rule does not license printing one here — that rule is for a SERVED withheld name, and a `null` key is a derivation this read could not complete. Scoped to the nav rather than to `document.body`, because the ticket's id legitimately appears elsewhere on the sheet. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.67** ✅ **The parent badge sits in the UPPER indicator and NOWHERE ELSE — one surface, not two.** The owner's merge ruling: the same three facts were rendered twice, with the restricted case worded differently in each place and the root case appearing in only one. ⚠ The two assertions are separated on purpose: *"nothing at the old site"* passes for the right reason only because the same case first proves the badge IS at the new one — an element that MOVED and an element that was DELETED are otherwise the same reading. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.68** ✅ **The indicator's other two arms, both asserted in ONE case so neither passes by the other's absence: a ROOT says `At project root` and wears no badge, and a RESTRICTED parent never reads as a root.** A root is not a subtask, so the `Subtask of …` badge would be a false statement about it — and the restricted arm must not read as *"no parent"* (invariant 5). This is the arm the owner's ruling left open (*"if the owner meant the chip's behaviour — nothing at root — that is this one arm"*), pinned so changing it is a decision rather than a drift. — `packages/app-core/src/views/ticket-sheet.tsx`
- **16.69** ✅ **The REAL ROUTE serves the composed KEY, and the number is the ticket's POSITION — proved against a real database through `app.inject`.** Two assertions. Two tickets in one project answer `1` and `2`, so a route answering a constant cannot pass; a SECOND workspace with a different founding prefix answers a different string, so the workspace half is the fold rather than a literal. The absence arm is beside it: a workspace with no founding claim answers `key: null` **while the rest of the read still serves**, because `read/ticket-numbers.ts` rules that a key is not worth refusing a read over. — `apps/server/src/routes/tickets.ts`, `apps/server/test/routes/ticket-crumbs.test.ts`
- **16.70** ✅ **The grandparent is the nearest PROPER ancestor of EPIC rank, and a restricted one is existence-without-title.** Two assertions. The walk is TWO HOPS (task → story → epic), so a version reporting the immediate parent fails; and **the epic's OWN read answers `null`**, which is what separates this from the board's ancestor-OR-SELF grouping — a lane legitimately holds an epic's own card, a crumb must not draw an epic one level above itself. The restricted arm asserts `toEqual({kind, id})` exactly, with the parent visible in the same run as the contrast. — `apps/server/src/routes/tickets.ts`
- **16.71** ✅ **`mapTicketRead` carries the key and the grandparent, and REFUSES a body that OMITS the key — absent is not `null`.** Four assertions under one id. The route's cases (`16.69`, `16.70`) prove the server sends the right bytes and say nothing about what the client makes of them. `null` means *"this read could not compose a key"* (no founding claim, an absent project prefix, or a number outside the snapshot) and has a defined absence rendering; an OMITTED field means a producer stopped sending it, which is a wire change this client has not agreed to read. **The control runs FIRST and differs only in that one key**, exactly as the sibling `assignedProvenance` case in the same describe does. The restricted grandparent arm is asserted with `toEqual`, so a title travelling on an arm that structurally has no field for one reddens. — `packages/app-core/src/online/mappers.ts`

**The mutation battery — TEN mutations, NINE killed and ONE SURVIVING WITH ITS EXPLANATION AND A CONTROL, EVERY RUN ASSERTING ITS TEST COUNT (109 sheet / 87 mapper / 4 door), restored and checksum-verified after each.** A mutation that makes a file unparseable runs ZERO tests, and a `failed`-only verdict scores that as a SURVIVOR — the damaging direction that condemns a check which is fine. M1 the ancestor crumb wired to the ticket's own id → **16.64 only**. M2 the epic crumb dropped → **16.63, 16.64, 16.65**. M3 the null-key fallback changed to `state.id` → **16.66 only**. M4 the restricted ancestor arm removed → **16.65 only**. M6 the project prefix dropped from the composition → **16.69**. M7 every ancestor treated as epic-rank → **16.70**, both arms. M8 the mapper's `null`-vs-absent discriminator inverted → **16.71** and every fixture that sends a null key. M9 the mapper's `epic` hard-coded to `null` → **16.71 only**, its two epic arms. M10 the walk's EXISTENCE TEST collapsed back into the `canSee` branch — the defect an independent reviewer found — → **case 6.68** and **16.70**'s dangling-`parent_id` arm, which are exactly the two assertions that did not exist before that review. ⚠ **M5 — the walk started at the ticket itself instead of at its parent — kills NOTHING, and it is recorded rather than dropped.** A survivor with no explanation is either an unconstrained path or a mutation that never ran, and those must be told apart before either is reported. **The control that separates them: M5 applied TOGETHER WITH the rank query's own guard removed DOES kill `16.70`'s `is null for the epic itself` arm** (1 failed / 3 passed), so the mutation reaches the code and this is an unconstrained path rather than a no-op. **The explanation is that two changes overlap:** the rank query is guarded on `state.parentId !== null`, so a ROOT ticket's set is empty and the walk finds nothing whatever it starts from; and a ticket that is itself epic-rank can only ever be a ROOT, because `hierarchy.rank` refuses a child whose rank is not strictly deeper and no rank is shallower than the epic's. **So for every ticket the door can produce, `state.parentId` and `state.id` are indistinguishable here** — the PROPER-versus-self property is held by the guard and by the ladder, not by the walk's starting point. The assertion stays because it pins the property and would redden if either of those moved; **the survivor is recorded because a battery reporting ten kills would have been reporting a check that cannot currently fail.**

### What is NOT covered, named rather than implied

- ⚠ **`epic` answers `null` OFFLINE, and the replica's own docblock says so with a named owner.** The walk needs each ancestor's TYPE RANK, a workspace-level read (`proj_ticket_types`) the local fold does not hold; climbing the local parent chain instead would resolve the chain by a partial graph and silently disagree with the server wherever an ancestor is undelivered. `key` is `null` offline for the same class of reason — re-deriving the number locally would be a SECOND implementation of `read/ticket-numbers.ts`. Both are the shape `visibility: null` and `rollup: null` already established. **Owner for delivering either offline: whoever owns the replica's snapshot payload.**
- ⚠ **The grandparent is served for the SHEET only.** `ListRow.epicId` still arrives by its own route, and the two are computed by different code paths — the list's recursive CTE and this route's `canSee`-per-hop walk. They agree on the shapes the door tests cover and **nothing asserts they agree in general**; a divergence would show as a sheet crumb naming a different epic from the board's lane.
- ⚠ **A graph CYCLE would be walked until `MAX_ANCESTRY_DEPTH` and then answer `null`.** Nothing in the door refuses a cycle; the walk is bounded rather than detecting one — the same cap the list route already uses, so the two cannot disagree about how deep the hierarchy goes.
- ⚠ **The `key` does not reach the `Delete` toast, which `Features.md` names as the site the key was invented for.** That toast is a separate display site with its own owner; this change wires the CRUMB only.
- **The `Features.md` sentences about the state crumb, the fourth crumb and the key's display sites are updated in the same change set**, not in a follow-up.
- ⚠ **EVERY `routes/tickets.ts:<line>` CITATION IN THE REPO WAS ALREADY STALE AT THIS CHANGE'S BASE, MEASURED RATHER THAN ASSUMED — AND THEY ARE DELIBERATELY NOT REPOINTED.** This change adds lines to that file (four imports near the top, and the key/epic block inside the detail handler), so every citation below them shifts again. **The population, counted with the unit named because three units give three different numbers: 50 occurrences, 27 distinct (single-line or ranged) pointers, across 24 files** — the sweep is `grep -rn "tickets.ts:"` over `packages apps docs test-cases Features.md` minus `dist/`.
  **The method had to be CONTENT, not arithmetic, and that is the finding rather than a detail:** the fold brought a second editor's changes into this same file, so the shift is `+4` above the handler and larger below it — a uniformly-shifted answer would have been wrong for most of the file. Resolving each cited line by its own text instead gives the verdict: **exactly ONE of the 27 still holds the same text at the same line number** (an import at `:6`, which this change did not move). **The other 26 were already wrong at the base**, by one line to thirty. ⚠ **And one was ALREADY KNOWN to be wrong**: `docs/lanes/executor-state.md:17225` records `tickets.ts:304` as *"which is now the LIST handler (the arm moved to `:373`)"* — a previous lane measured it and wrote it down.
  **They are not repointed, and the reason is this repo's own recorded practice**: *"mechanically shifting an already-wrong citation relocates it and makes it look maintained"* — the same rule that withdrew a repoint in the Add-subtask lane after its review caught it. **None of these was made newly-wrong by this change; all were wrong before it.** The content-resolved old→new map is reproducible: `/usr/bin/git show origin/main:apps/server/src/routes/tickets.ts` against the working tree, matching each cited line by its text rather than by arithmetic. **No gate resolves a `file:line`.** **Owner: whoever next edits `routes/tickets.ts` at scale, or the owner of a future citation gate.**

## The comment thread — the read `comment.added` never had (executor 2, 2026-09-21) — cases `16.72`–`16.75`

**`comment.added` was fully wired — vocabulary, reducer, mention fan-out, sync, a `require-comment` seed rule — and
reached no surface.** The only place a comment's text landed was `proj_search.comments`: a CONCATENATED TEXT column
built for full-text search, with no author, no time and no per-comment identity. It cannot serve a thread and is not
press-ganged into one. `proj_ticket_comments` + `GET /v1/workspaces/:workspaceId/tickets/:ticketId/comments` + the
mapper + the view type + the thread renderer + the composer close it.

⚠ **These four ids were OWED, and this block is the mint.** The controller ruled on 2026-09-20 that executor 2 had no
free ids, so the four test files shipped with a header saying so rather than with an id. The block was reallocated on
2026-09-21 (`16.72`–`16.80`) and the four owed ids are minted here — see THE BLOCKS above. **Each case is one FILE,
and the file's other assertions are its arms rather than separate ids**; the id-line in each test file names the file's
decisive property.

- **16.72** ✅ **The thread route answers through the PRODUCT'S OWN DOOR, and refuses a soft-deleted ticket with a LIVE CONTROL in the same run.** `POST /v1/workspaces` for the workspace — that is what runs the founding sequence and publishes the built-in types — then `POST /v1/events` for the project, the tickets and every comment **but two**, each asserted `committed`, so the projection under test is the one the ingest transaction runs. ⚠ **The two exceptions are the fixture's own labelled hand-writes, and the entry said "every comment" until an independent review measured it:** a comment whose embedded file cannot resolve, and one on another ticket, go in through `writeCommentRow` because no product door can produce them. The test file labels both where they occur; this entry did not. Served in `workspace_seq` order; an unauthenticated caller refused; **no other ticket's comments, asserted as a SET DIFFERENCE in both directions**; a file belonging to a different ticket is not resolved; and an invisible, a nonexistent and a foreign ticket are answered identically. ⚠ **`seedTicket` was the first attempt here and it was WRONG in a way worth naming**: it writes `proj_tickets` by hand and leaves `proj_entity_heads` empty, so the `ticket.deleted` the guard needs was refused `unknown-ticket` — the engine resolves a ticket through its HEAD row, not through `proj_tickets`, and a fixture built on the seed helper would have proved the guard against a ticket the engine does not believe exists. — `apps/server/test/routes/ticket-comments.test.ts`
- **16.73** ✅ **The wire→view mapper KEEPS an unresolved file entry with a `null` mime rather than failing the read.** `files[].mime` is `string | null` ON THE WIRE because `null` is the server saying an embedded attachment id resolved to no row — and the server renders the ID in place of a name rather than dropping the entry. **A mapper that demanded a string would turn that honest fallback into a thrown `MappingError`, so ONE unresolvable id would cost the reader the whole thread** — the assertion worth the most in this file. Both directions, so "keeps everything" is not passed by a mapper that invents: a mime that is neither a string nor `null` IS refused, and a row missing a field the mapper cannot invent IS refused. ⚠ `body` is deliberately NOT checked, and that is a contract rather than an omission — a comment body is a ProseMirror document, amendment 12 keeps it opaque outside `packages/editor`, and `docToPlainText` is total, so a malformed body renders as empty text; the last case pins it because it is the shape of decision a later reader will want to "fix". — `packages/app-core/test/online/comment-mapper.test.ts`
- **16.74** ✅ **The thread renderer draws TWO ABSENCES as themselves — a failed read is not an empty thread, and a comment's files are never dropped.** `[]` draws *"No comments yet."*, a sentence about the TICKET, so a failed read draws a different thing **and the heading drops its count**, because `Comments (0)` over a read that failed is a count nobody measured. A body renders through `docToPlainText`, which draws an `image` node as NOTHING, so the chip row is the only trace of a comment's file — **and the chip is NOT a link when the id is unresolvable**, because a link to bytes nobody holds is a control that does nothing; **a resolved file IS linked**, so that refusal is a decision and not a renderer that never links anything. The composer is drawn only when one is supplied. ⚠ **Amended 2026-09-22** (plan Task 7, the permitted fixture edit for `comments-thread.test.tsx`): the case that carried *"and always with the prototype's sentence"* dropped that clause, and the absence arm now reads `queryByRole('button', { name: 'Post' })` rather than a text query for the sentence. **The sentence is the COMPOSER's now** — it arrives as the host's `footerNote` and is drawn inside the slot's footer row — so a thread asserting it here would be asserting a fact about a control it does not own; `16.127` is where its passing is proved. The property this case owns is unchanged: a thread with no composer draws no control. — `packages/app-core/src/views/comments-thread.tsx`
- **16.75** ✅ **The composer is mounted AT THE SHEET, gated on the app having mounted an editor, and wired to the LEDGER.** The sheet reads the thread and **RELOADS it after a post** so the author sees their own comment; ⚠ `read` is deliberately NOT reloaded — a comment changes no head state, so that reload could not return a different answer — **which is design rationale rather than an asserted arm: the cited file's only read instrument counts `getTicketComments`, so nothing in that file can falsify the clause about `read`.** **What IS pinned rather than described is the THREAD's reload**, because an independent reviewer measured that commenting out `comments.reload()` left the three comment suites green — **107 tests at the tree that reviewer measured (`d89db1df`); re-measured at this head they are 113, so the figure travels with its tree rather than standing as a bare number.** The upload emits `attachment.added` from the **SERVER-SNIFFED** result and refuses one that did not land; a refused claim THROWS rather than leaving an unfinished picture in the document; a failed thread read draws a sentence, not *"No comments yet."* — `packages/app-core/src/views/ticket-sheet.tsx`

### What is NOT covered, named rather than implied

- ⚠ **The replica serves NO comments, and that is a stated choice rather than a gap.** `getTicketComments` refuses with a `ReplicaGapError`: a comment's FILES are resolved against a server table the replica does not hold, and the renderer draws an `image` node as nothing — so a ledger-derived thread would draw a comment that embeds a file as one that embeds none. The bodies alone are derivable; the attribution is not. **Owner: whoever next extends the replica's ticket read.**
- **A comment's files are CHIPS, not inline images.** `docToPlainText` draws an `image` node as nothing, which is exactly why the chip row is load-bearing and why dropping it would draw an absence as a fact.
- **The composer's footer sentence WAS rendered as a LINE UNDER the composer**, rather than inside a footer row with `Post` as the prototype draws it — because the composer is `packages/editor`'s `TicketEditorSlot`, which draws its own submit control. ⚠ **CORRECTED 2026-09-22 (sheet prototype parity, Task 7): this is no longer an absence.** `TicketEditorSlot` now draws a footer row whose LEFT is the `footerNote` slot, the comment mount passes *"Posting records an event citing you."* through it, and the thread's own `<p>` is deleted (case `16.127`). **This bullet was missed by the Task 8 sweep because the sweep searched for TERMS rather than for claims** — the plan listed *"Comment"* as a term and this bullet calls the control `Post`, so no pattern matched a sentence that says the opposite of the shipped tree. Recorded here rather than quietly deleted, because a NAMED ABSENCE that has stopped being absent is the exact drift this list exists to prevent.
- ⚠ **`.editor-slot` / `.editor-slot__submit` WERE UNSTYLED** — pre-existing, recorded at `apps/web/e2e-viewport/type-scale.ts:355-357`. The comment box inherited it exactly as the description row already did. Not introduced here. ⚠ **AND THEY ARE STYLED NOW, so both halves of this bullet are superseded (2026-09-22, sheet prototype parity Task 2).** `packages/editor/src/styles/editor.css` gives `.editor-slot` its sunken chrome and `.editor-slot__submit` the accent-filled control at the 44-px floor. **⚠ THE CITATION THIS BULLET POINTS AT HAS ALREADY BEEN CORRECTED AND THIS ONE HAD NOT**, which is the worse half: a reader following `type-scale.ts:355-357` now finds the original claim quoted WITH its correction beside it, and then reads here that the claim still holds. **The two are corrected in one change so they cannot disagree.**
- ⚠ **A PRE-EXISTING PROSE TOKEN NOW COLLIDES WITH A MINTED ID.** `test-cases/13-neomorphism-and-workspace-screens.md:769-770` reads *"19 elements across 7 routes, positive control 16.72"* — ⚠ **the quoted fragment WRAPS, so it spans two lines; the token itself is on `:770`** — added 2026-09-19, before this mint. Neither guard counts it (it is not an id line) so no ratchet moves, and it is almost certainly a CONTRAST RATIO rather than a citation — but it is now indistinguishable from a citation of this block's first case. **Not repointed here, because rewriting it would be guessing at its unit. Owner: whoever next edits that §13 entry.**

## The seeds are PARSED, and the typed link is ON (executor 2, 2026-09-21) — cases `16.76`–`16.80`

**Owner ruling 2026-09-20, verbatim: *"both"*.** Two written decisions, each citing spec §2 (*"nothing silently becomes
markup"*), were put to the owner and both were reversed: `markdownLinks` goes `false` → `true` so a typed
`[text](url)` becomes a link, and the seeds' record prose is parsed instead of rendered literally. **Each reversal is
recorded where its decision was written, and the record is superseded in place, never deleted** — `plainTextDoc`'s
docblock in `apps/server/src/seed/doc-text.ts` for the seed half, `packages/editor/src/schema/extensions.ts` for the
option. Which decision moved and where its record now lives is stated in the PR body.

**The measurement the parse had to survive.** Read READ-ONLY from the dev database (54330): **23 descriptions, ALL of
them literal-text docs, zero marks anywhere.** Counted in ONE unit — text nodes (each stored node is one line) — and
the unit is named because two different ones were mixed here until an independent review measured it: **111** nodes hold a
`**` PAIR, **135** hold **any** `*` at all (*bold's included*), and **24** hold an italic run with no bold pair; `` `code` `` in **34**; two `[text](url)`; **32** `#` heading lines, **15** dash-bullet lines, **17** numbered ones; and a
markdown **TABLE** in `ops:duns` — **8** lines beginning with `|`, the one refused construct the corpus really holds. The 23 strings
were also rebuilt from the frozen board (`reference/convenience-corner-tracker/board.data.js`) and matched the stored
docs **character for character in both directions**, which is what makes the corpus cases below run over the REAL
strings rather than a fixture.

- **16.76** ✅ **The parser handles exactly the constructs the shipped records were measured to hold, and REFUSES the rest.** `**bold**`, `*italic*`, `` `code` ``, `[text](url)`, `#` headings, `-`/`+`/`*` bullets, `1.` ordered items, blank line → empty paragraph. Refused and left as characters, each with a case: `_underscore_` emphasis (**the real records write `submitted_on` and `enroling_in_apple_developer_program` — a naive `_…_` rule would emphasise an intraword run nobody wrote as markup**), `__bold__`, `~~strike~~`, `> quote`, ``` fences ```, `---`, and a bare URL (nothing autolinks). ⚠ **And a markdown TABLE — which the corpus DOES hold** (`ops:duns`, 8 pipe lines): its lines stay paragraphs with their pipes intact, because a table is a whole-node construct this parser does not have. ⚠ **The parser's own docblock claimed tables were absent from the corpus; an independent review measured eight.** The claim is corrected there and the behaviour is a case here. ⚠ **An unmatched delimiter stays literal** — `2 * 3 * 4` is `2 * 3 * 4` — and a single `*` may not open with `*`, which is what stops a stray `**` being re-paired into an italic. — `apps/server/test/seed/markdown-doc.test.ts`
- **16.77** ✅ **THE PARSE IS LOSSLESS OVER THE 23 REAL DESCRIPTIONS**, asserted line-for-line against an oracle written from the SYNTAX RULES and never by calling the parser — a comparison against the parser's own output could not fail. Both halves: the prose (every character survives; the marks the corpus holds are produced, pinned per construct) and the record block (not one character touched, no mark gained). ⚠ **The oracle's precondition is asserted, not assumed** — it strips delimiters by count and is only valid where every `*` and backtick is PAIRED, which the corpus is (measured: zero odd-count lines) — and its **control runs FIRST, inside the same `it()`**. ⚠ **It was a sibling `it()` until an independent review measured that vitest reports them as separate rows — the guarded case reddened while the control stayed green, so it gated nothing.** ⚠ **And what this case cannot catch is named too: it compares TEXT, so a mark silently dropped leaves it GREEN — measured by mutation; the net for mark loss is the census, not this.** — `apps/server/test/seed/doc-text.test.ts`
- **16.78** ✅ **A description is split into markdown PROSE and a LITERAL record block by CONSTRUCTION — the builder says which lines are prose, never an inspection of the text.** The witness is a record note that looks like a list (`- first thing`): it stays characters, while the same two lines through the markdown renderer do become a `bulletList` — the control is in the same `it()`, so the case cannot pass by the renderer being broken. ⚠ **Scoped to RECORD lines: 64 PROSE lines in the corpus do start with a block marker, which is what the parser is FOR** — the earlier wording said "shipped corpus" and was refuted by measurement. — `apps/server/test/seed/cc-map.test.ts`
- **16.79** ✅ **THE REAL DOOR: the description the LEDGER holds is the parsed doc.** Seeded through `ingestClientBatch`, written by the projection registry, read back out of `proj_tickets` — the prose parsed (asterisks gone, a bold mark holding their run) and the record block byte-for-byte beside it, with every emitted node checked against the editor's closed schema vocabulary. ⚠ Two halves in one case, so a fix that parsed everything or nothing fails here. — `apps/server/test/seed/seed-cc.test.ts`
- **16.80** ✅ **The plan seed's own descriptions obey the same split** — 178 of them, one `Goal:` per plan and one `source:` per task — and the prose half is asserted on a plan that REALLY carries markdown: **3 of the 11 goals do** (measured), plan 06's backticked package names becoming `code` marks. ⚠ Corrected mid-write: the case first asserted against a fixture goal, and a fixture cannot show that the real series is parsed. — `apps/server/test/seed/seed-dev.test.ts`

**The mutation battery — six mutations, six killed, EVERY RUN ASSERTING ITS TEST COUNT (103), because a mutation that makes a file unparseable runs ZERO tests and a `failed`-only verdict scores that as a SURVIVOR.** M1 `plainTextDoc` reverted to the literal renderer → **10 cases**, including 16.79 and 16.80. M2 the record block marked `markdown` → **16.78 ONLY**, which is exactly why that case exists. M3 the bold rule disabled → **10 cases**, the census among them. M4 a heading keeps its structure and loses its text → **16.77 and the heading case** — a real loss, and the losslessness case caught it. M5 the link rule drops the destination → **16.77 (the link case) and the parser's link case**. M6 in the editor, `markdownLinks` back to `false` → **4 cases including 9.95**, the typed `[text](url)` case. Every mutation restored by copy from a snapshot with sha256 verified — **never `git checkout -- <file>`, which would have destroyed this uncommitted work and left a clean `git status` reading like success.**

### The existing 23 dev rows — measured, and NOT silently corrected

**They are the OLD shape, and re-seeding does not fix them.** The seed's ids are deterministic (`seedUlid`), so
`existingSeedEventIds` skips every already-present event — pinned by `13.83`/`13.84` — and a re-run of the corrected
seed commits nothing. The rows are dev-seed data and are reproducible from the frozen board, so the honest remedy is a
database seeded FRESH, not a corrective ingest: an ingest would mint event ids the seed can never reproduce on a ledger
whose whole premise is that the events are the record. **⚠ NOT PERFORMED HERE: 54330 is a live stack another lane is
using, and `docker compose` is forbidden in this topology. Owner: whoever next rebuilds the dev stack.**

### What is NOT covered, named rather than implied

- ⚠ **The parse is a one-way reader; nothing writes markdown back.** Markdown is NOT the stored format and this change
  does not make it one — the output is schema-v1 doc JSON and only that.
- ⚠ **The parser's vocabulary is closed at what the measured corpus holds.** A future record containing `_italic_`,
  `~~strike~~` or a fenced code block will render it LITERALLY. That is the conservative direction and it is a choice,
  not a gap: it is the same rule as the refusal list in 16.76.
- ⚠ **`plainTextDoc`'s name now under-describes it** (it parses). Kept deliberately — the reversal's record belongs on
  the symbol the decision was written about, and a rename detaches them — with the accurate spelling `markdownToDoc`
  named in its docblock. **Owner: whoever next renames the seed's doc layer.**
- ✅ **CLOSED 2026-09-21 by E2-46 — the link rule DOES offer an escape suggestion, exactly as the bold rule does, and this
  bullet used to say the opposite.** The recorded measurement (`9.95`) compared two probes that were not run under the same
  conditions: the link probe typed `see [the doc](https://gst.gov.in) now` — text AFTER the trigger — while the bold probe
  typed `x **b**` with nothing after, and continuing to type dismisses the suggestion by design (case `9.92`). The link chip
  was dismissed, not absent. Case `9.260` is the 2x2 that separates the trigger from the probe's conditions, and the typed
  link is now a row in `9.88`'s trigger table. No production behaviour changed — the mechanism was always generic; the record
  was the defect. Recorded in `packages/editor/src/schema/extensions.ts` and `packages/editor/test/schema.test.ts` (`9.95`).

## Sheet prototype parity, Task 5 — the visibility pill becomes a menu trigger (lane A / claude-sonnet, 2026-09-22) — cases `16.118`–`16.122`

Spec `docs/superpowers/specs/2026-09-22-sheet-prototype-parity-design.md`, decision 6–7; plan
`docs/superpowers/plans/2026-09-22-sheet-prototype-parity.md` Task 5. Drawn from this lane's block
`16.110`–`16.129`, minted `16.118`–`16.122`: `16.110`–`16.117` and `16.123`–`16.129` are Tasks 3, 4,
6 and 8's, which touch `ticket-sheet.tsx` and wait for the priority-built-in PR to land before
rebasing onto it — out of scope for this lane. The sheet-side mount of `VisibilityEditor` into the
`field-visibility` row is Task 4's, not this one's (the plan's own Task 5 header says so); this
component's tests drive it directly, as they always have.

`VisibilityEditor`'s standing chip (`packages/app-core/src/views/visibility-editor.tsx`) is now the
`aria-haspopup="dialog"` trigger for a `Popover` (Task 1) holding the SAME fieldset, people picker,
lockout warning, Apply button, refusal and unreached sentence this component always had — moved,
not rebuilt. Every pre-existing case in `visibility-editor.test.tsx` that touches one of those
controls now opens the menu first, via an `openMenu()` helper; the file's own `it(` count moved from
30 to 35 (5 new, 0 dropped) — see `test/views/visibility-editor.test.tsx`. `ticket-sheet.test.tsx`'s
four `.gn-visibility__standing`/`role=region` cases (3.116, 3.117, 3.174, 3.175) are untouched and
still pass: the trigger's dot/mode span nests inside `.gn-visibility__standing`, unchanged from
before, and the section keeps its `aria-label`.

- ✅ **16.118 — clicking the pill opens a `role="dialog"` named "Change who can see this", holding
  all four visibility-mode radios and Apply; Apply on a committed write closes it.** The success arm
  is asserted on TWO facts together — the dialog closes AND the write actually reached the source
  (`source.submitted`) — because either alone passes over the other: a component that closed on
  every click regardless of the write, or one that submitted but left the dialog stuck, would each
  satisfy one half.
- ✅ **16.119 — Apply on a REFUSAL leaves the menu open, with the refusal rendered inside it.** The
  refusal text and the dialog's continued presence are the same case: a component that closed on
  every Apply (success or not) would pass a "refusal renders" assertion taken alone, if the dialog
  vanished before the text could be read.
- ✅ **16.120 — an explicit, named audience draws one read-only chip per person under the pill, and
  none of them is a button.** The prototype's row (`desktop.dc.html:1214-1222`) carries a `×` and an
  `Add someone…` select; this build has neither, because both are per-person writes it does not
  have — the people checklist inside the menu is the one write path and stays there. Asserted as a
  `queryAllByRole('button')` count of zero, not as an absent class, so a future chip that grows a
  remove control without renaming anything still reddens here.
- ✅ **16.121 — with no served audience (`current: null`) the trigger still exists and still opens
  the menu.** The unserved sentence ("not being served yet") is not an excuse to make the control
  unreachable — a person on the offline replica still needs a way to set an audience going forward.
- ✅ **16.122 — Escape closes the menu and returns focus to the pill.** `FocusScope`'s restore is
  `requestAnimationFrame`-based (the same mechanism `Popover`'s own tests and `select.tsx`'s E4-17
  cases hit), so the focus assertion is `waitFor`-wrapped rather than synchronous — a synchronous
  read here is a timing race, not a measurement of the component being wrong, and the plan's own
  draft test read it synchronously and would have failed on its first run for exactly that reason.

`Features.md`'s visibility bullet is extended in the same commit: the pill is a menu trigger, the
controls move into the popover unchanged, and read-only viewer chips appear under an explicit named
audience. `docs/manual.md` §10 is rewritten to describe clicking the pill rather than a
static section. — `packages/app-core/src/views/visibility-editor.tsx`, `packages/app-core/test/views/visibility-editor.test.tsx`, `packages/ui/src/ui.css`

## The Comments heading takes the sheet's caption name, and the posting sentence's move is OWED (lane B, 2026-09-22) — cases `16.126`–`16.128`

**This is HALF of Task 7 of the sheet-prototype-parity plan, and the half is split by a rule rather than by
effort.** The task has two moves: give the Comments heading the sheet's shared caption class (`16.126`), and move
the posting sentence out of the thread and into the composer's footer (`16.127`). The first is here; the second
is HELD, and the reason is a measurement rather than a preference.

**The measured fact that decided it.** Handing the sentence over is a one-line edit passing
`footerNote="Posting records an event citing you."` at the sheet's comment `EditorSlot` mount in
`ticket-sheet.tsx` — the file this lane is explicitly barred from touching, because the priority built-in lane
and this plan's own tail lane both edit it. **Deleting the thread's hint paragraph WITHOUT that mount would lose
the sentence from the product**, since nothing else draws it: the tail lane's Task 7 text expects
`ticket-sheet-comments.test.tsx`'s pre-existing assertion at `:219` to keep passing while the stub editor draws
`props.footerNote`, and `footerNote` is `undefined` until the mount passes it. So the deletion and the mount are
ONE change and must land together. `16.127` is recorded `❌` with that reason rather than written as a case that
could only assert the opposite of its own name.

**The other half deserves its own paragraph because it changes nothing on screen, and saying so is the point.**
`.gn-comments__heading`'s rule (`packages/ui/src/ui.css:6449`) already declares the whole eyebrow —
`font-size: 0.8125rem`, `line-height: 1.125rem`, `text-transform: uppercase`, `letter-spacing: 0.6px`,
`var(--gn-text-muted)` — and the shared `.gn-ticket-sheet__caption` rule the plan gives Task 4 is a transcription
of exactly those declarations. **So this is a NAME being introduced and not a look being changed.** The shared
class carries no rule until Task 4 lands, which is why `16.128` exists: a class asserted in the absence of a rule
is a hook, and the thing a hook can be mistaken for is the look.

**Two claims this change set had to correct, both caused by the OTHER lane's Task 2** (which gave
`.editor-slot` and `.editor-slot__submit` their rules in `packages/editor/src/styles/editor.css`, closing a gap
both files recorded as open): the paragraph above `ui.css`'s comment-thread block and the paragraph in
`apps/web/e2e-viewport/type-scale.ts` both stated, as a measurement, that those two classes were unstyled and
fell back to user-agent styling. Neither is true any more. Both are corrected in place, quoting the original
claim, because a measurement that has gone false is a defect and not a footnote.

### The case

- **16.126** ✅ The Comments heading wears `gn-ticket-sheet__caption`, the name the sheet's `SUBTASKS` heading
  will share once Task 4 hangs a rule on it. Read at the SHEET, through the real `CommentsThread` mount, because
  the name is the sheet's caption contract and not the thread's private business.
  `packages/app-core/test/views/ticket-sheet-comments.test.tsx`.
- **16.127** ✅ **The posting sentence is handed to the composer as its `footerNote`, and the thread draws no
  second copy.** ⚠ **THIS WAS `❌` OWED UNTIL 2026-09-22 AND IS NOW WRITTEN, by the tail lane that holds
  `ticket-sheet.tsx`** — exactly the handoff the paragraph above describes, performed rather than reassigned.
  The mount passes `footerNote="Posting records an event citing you."`, `comments-thread.tsx` deleted its hint
  paragraph and the deviation comment above it, and `ui.css` deleted `.gn-comments__hint` and reduced
  `.gn-comments__composer` to its margin. **The case reads BOTH directions:** `seen.notes` contains the
  sentence (it reached the seam) AND the section shows it exactly once AND the copy on screen is contained by
  the composer element — a build that added `footerNote` without deleting the paragraph passes the first and
  draws the sentence twice, which is the shape the count and the containment arm exist for.
  `packages/app-core/test/views/ticket-sheet-comments.test.tsx`.
- **16.128** ✅ CONTROL — the heading ADOPTED the caption class; it was not RENAMED into it. Both class tokens
  are asserted on the same element, plus its tag and its exact text so neither reading can be of some other node
  starting with the word. `16.126`'s `toContain` passes just as happily over a heading whose own class was
  dropped, and dropping it **would have left the element with no effective style at all while the shared rule
  did not exist** — which is why this arm had to be written BEFORE the shared rule landed, and it is the reason
  it was not deferred: it is the guard that made the later removal safe. **The CSS half is deliberately not
  asserted here:** a case reading those declarations out of `ui.css` would have had to be rewritten when the
  tail lane removed them, and a case that exists to be edited is a liability rather than a guard.
  `packages/app-core/test/views/ticket-sheet-comments.test.tsx`.

**⚠ CLOSED 2026-09-22 — the two halves of Task 7 both landed, and this section's title is kept as the record of
the split rather than corrected.** The `❌`-with-a-reason was the right form for a case that could not be
written, and the reason it gives is what the tail lane followed. **The tail lane also did the one thing this
section handed it that was NOT in the plan's Task 7 step text:** the six duplicate declarations under
`.gn-comments__heading` were removed, because this section's own paragraph made that removal conditional on the
shared rule existing and the shared rule now does. **The stale source comment that stood over them ("the shared
class carries no rule yet … the duplicate declarations are the tail lane's to remove") and the matching
docblock over `16.126`/`16.128` were corrected in the same change** — a guard that has been discharged must stop
reading like a guard, or the next reader re-derives the same two-step dance for a rule that is now single.

**Mutation `M6` (the mount's `footerNote` line deleted), run: 2 failed / 18 passed in the two comment suites.**
It kills `16.127` **and** the pre-existing `mounts the composer in COMMENT mode, with the prototype's
sentence…` case — which is the coupling the paragraph above predicted and is why that case's fixture had to gain
`<p>{props.footerNote}</p>`: without it, the pre-existing assertion would have kept passing on a build that lost
the sentence entirely.

## Sheet prototype parity, Task 3 — the chips line, the parent line and the third tab (tail lane, 2026-09-22) — cases `16.110`–`16.112`

**The tail lane** (`rel/sheet-parity-tail`) of `docs/superpowers/plans/2026-09-22-sheet-prototype-parity.md`:
Tasks 3, 4, 6, 8 and the HELD half of Task 7. This section is Task 3, drawn from the lane's own block
`16.110`–`16.129`.

**What moved, and why the moves are one change rather than four.** The prototype draws, under the title,
a chips line carrying the state chip and the `Restricted` chip, then the tabs — Details · History ·
**Attachments** (`desktop.dc.html:1128-1140`). This build drew the state chip inside the Details body,
the parent indicator beneath it, and two tabs. Every one of those four facts was decided in ONE owner
ruling on 2026-09-22 (spec decisions 2, 3 and 5), so they land in one change: a chips line drawn without
removing the state line's own chip would put `Doing` on the page twice, and a third tab drawn without
moving the list out of Details would draw the list under two tabs at once.

**⚠ THE PROTOTYPE'S THIRD ELEMENT ON THAT LINE IS DELIBERATELY NOT DRAWN, and its absence is a
decision.** `:1128-1133` also carries *Recorded in this browser · 12:04:18*. **Nothing in our data is
that clock** — the sentence would have to be fabricated — and a made-up timestamp on a sheet whose whole
subject is per-field attribution is the one lie this file exists to refuse. No case asks for it, and the
omission is recorded at the render site too so a later reader does not read it as an oversight.

**⚠ AND THE `Closed by … on …` CHIP IS A MOVE, NOT A SECOND COPY.** The badge span inside the state line
was DELETED in the same change. Two identical sentences on one screen leave a reader no way to tell which
is the record, so `16.110` asserts the sentence appears exactly ONCE — the arm that a copy-left-behind
would redden and that a presence-only assertion cannot see.

### The case

- **16.110** ✅ The chips line sits under the title and above the tablist, carrying the state chip, the
  `Restricted` chip when the standing audience is `explicit`, and the `Closed by … on …` chip when the
  ticket is closed. **Three arms in one id**, and the third is the count: after the closed render,
  `getAllByText('Closed by Anselma Marak on 21 Aug 2026')` must be length **1**. `packages/app-core/test/views/ticket-sheet.test.tsx`.
- ✅ **The CONTROL arm of `16.110` — a project-visible ticket draws NO `Restricted` chip.** Written with the
  id in prose rather than at the line head, because **an id at a bullet's head IS a declaration and this
  would be a second one for the same number** — `scripts/check-case-ids.mjs` caught exactly that on the
  first run of this section. The control the first arm needs in the direction it cannot see:
  `getByText('Restricted')` passes just as happily on a build that draws the chip for EVERY ticket. The
  default seed is the ordinary `inherit`/`project` pair — a mode the projection really produces — not a
  convenient fixture. `packages/app-core/test/views/ticket-sheet.test.tsx`.
- **16.111** ✅ The attachment list renders under the Attachments tab and NOT under Details. Asserted
  **absence first**, under the tab a reader lands on, because a change that ADDED the third tab without
  removing the old mount would pass a presence-only case; then presence under the new tab; then that
  Details' own content is gone while Attachments is open, so the tab is a SWAP and not an addition.
- **16.112** ✅ The parent indicator follows the chips line and precedes the tabs — the placement the owner
  ruled on 2026-09-20 (*"put the badge in that position instead"*), re-seated under the new chips line.
  Its content and behaviour are unchanged, including the three arms and the restricted pill.

**The attachments cases this move forces — FOUR of them, across two packages, and only one was named in the
plan.** Moving the list behind its own tab is a change to EVERY case that reads it:

1. **`16.57`** (this file) — the three arms each open the Attachments tab first. The plan's permitted
   mechanical edit (b), named.
2. **`16.58`** (this file; the case lives in `apps/web/test/ticket-attachments.test.tsx`) — both arms open
   the tab before reading the list or the failure sentence. Same edit, and the plan's ratchet list did not
   name it either: it is the same case text's other half, one package over.
3. **`3.76` in `test-cases/03-foundation-ledger.md`** — the app-core attachment-list describe. This one
   needed MORE than a tab click: its claim was *"wired entries render inside the DETAILS tab and not the
   history tab"*, and **its old form passed over this move VACUOUSLY** — once the list is no longer in
   Details, a single "not under History" assertion is true of a build that draws it NOWHERE. The case gained
   a third arm (it draws under Attachments) so the property *one tab draws it and the others do not* is
   witnessed in both directions, and `3.76`'s catalogue prose is corrected in this same change set.
4. **`16.63`** — the scoping change described above.

**So the plan's permitted-edit list was short by three** (the `16.58` arm, the `3.76` re-statement and the
`16.63` scoping; only `16.57` was named). Each is recorded rather than passed over because a ratchet that
silently absorbs whatever the change broke is not a ratchet, and because a reader comparing this list to the
plan's will otherwise find three unexplained edits.

**One more pre-existing case was forced, and it is NOT in the plan's permitted list — recorded here rather
than passed over.** `16.63` in the breadcrumb block asserted `screen.getByText('Doing')` page-wide as its
positive control for *"the state chip still names it"*. The new chips line draws its own state chip, so the
query became ambiguous (`Found multiple elements`). The arm is now scoped to `.gn-ticket-sheet__state`; the
property it owns — the workflow's NAME for the state, never the raw id — is unchanged, and a body-wide query
would have started failing for a reason unrelated to what the arm names. `16.63`'s entry above records it in
place. **This is the plan's permitted-edit list being one entry short, not a case being "fixed" to suit new
code**: the new node is the spec's, the old query was only ever resolvable because no second state chip
existed, and the arm could not be left as written without deleting the property.

**Mutations — TWO, both run, both killed, and the first one corrected a claim I had written the wrong way
round.** (Suite count asserted beside each: 150 collected in every run, so a mutation that failed to parse
would have been visible rather than scored as a kill.)

- **M1 — the `explicit` condition removed, so the `Restricted` chip is drawn for every ticket. KILLS
  `16.110` CONTROL ONLY (1 failed / 149 passed).** ⚠ **I predicted this would kill `16.110` itself, and the
  measurement says the opposite** — and the reason is the point: `16.110`'s first arm asserts the chip IS
  present, which stays TRUE under the mutation. **The arm that can see the defect is the CONTROL**, which is
  exactly what a control is for, and the two are written as one positive/negative pair for this reason. A
  battery that had recorded only the primary arm would have reported this mutation as a SURVIVOR.
- **M2 — the deleted `gn-sheet__closed-badge` span restored in the state row, beside the new chip. KILLS
  `16.110` (3 failed / 147 passed), and the other two kills are the point of the count:** `13.586` and
  `13.726` fail with it, because both read the sentence page-wide and now find two nodes. That is the
  measurement behind the *"a move, not a second copy"* paragraph above — the pre-existing cases CAN see the
  duplication, and `16.110`'s third arm catches it at the count rather than at a `getByText`.

## Sheet prototype parity, Task 4 — the description above the grid, the State row, the deleted title row, the tinted rows (tail lane, 2026-09-22) — cases `16.113`–`16.117`

**Task 4 of the same plan, the next commit of the same lane.** The Details body is re-seated into the
prototype's order and the grid is redrawn: a full-width description block ABOVE the grid, a `State` row
carrying the state line, every second row tinted, and the sheet-side mount of `VisibilityEditor` into the
`field-visibility` row — Task 5's leftover, which the plan's own Task 5 header assigns to this task because
the sheet file is this lane's to touch.

**⚠ THE PLAN'S OWN `ids` ARRAY WAS STALE AND THE CASE IS BUILT FROM THE FILE.** The plan's `16.113` draft
listed `field-description · field-state · field-assignee · field-priority · field-due · field-type ·
field-visibility · sheet-subtasks · sheet-comments`. **`field-start` is absent from it**, and the reason is
sequencing rather than an oversight: the Start row was added by the PRIORITY BUILT-IN lane, whose Task 7
landed on this branch after the plan text was written, and it sits between Due and Type there. A case built
from the plan's array would have asserted an order that SKIPS a row the sheet really draws — and it would
have passed, because every pair it named is still in that relative order.

**The tint is by CLASS, not by `:nth-child`.** `ticket-sheet.tsx` computes it (`fieldRowClass`), with
`FIXED_FIELD_ROWS = 7` (8 since wtg2 T4, whose Estimate row joined the fixed rows) so the generic custom-field loop CONTINUES the alternation instead of restarting it
at zero — which would put two tinted rows side by side at the seam. A `:nth-child` rule would count the
wrapper `<div>`s rather than the rows and would agree with the class only by luck. ⚠ **`FIXED_FIELD_ROWS` IS A COUNT, and the sentence that stood here claimed `16.116` was its witness. THAT CLAIM WAS MEASURED FALSE AND IS CORRECTED RATHER THAN DELETED:** `16.116` renders the DEFAULT fixture, whose `state.fields` is `{title, dueDate}` and whose two entries are BOTH excluded — so the loop draws no rows, the constant is never read, and mutating it to `6` left **160 of 160 cases passing**. The witness is `16.129` (`16.129` below), added when that was measured, and whose first run then caught a REAL defect in this very index — see the section after the Task 6 entry.

**⚠ ONE PLAN-TEXT CORRECTION, in the CSS.** The plan's `.gn-ticket-sheet__field dt` draft carried
`min-height: 2.5rem; line-height: 2.5rem` BESIDE `padding: 0.75rem 0 0.75rem 0.75rem`. Those double-count
the row height — 2.5rem of line box plus 1.5rem of padding is roughly 64px against the prototype's ~48px
row — and a fixed `line-height` misaligns a two-line label inside a `flex-start` box. The padding alone
gives the row its height, so those two declarations are the one part of the plan's CSS this change does not
carry. **The pinned `13.1142` phone block is untouched and still declares both of its own clauses** — a
third package's gate reads that rule by regex, and it is why the label collapse was overridden in place
rather than rewritten.

### The case

- **16.113** ✅ The Details sections stand in the prototype order — Description, State, Assignee, Priority,
  Due, **Start**, **Estimate** (since wtg2 T4, between Start and Type), Type, Visibility, Subtasks, Comments — asserted PAIRWISE by `compareDocumentPosition`
  rather than by index into markup, which a whitespace or wrapper change would move. Includes
  `field-start`, which the plan's draft array omitted; see the note above. **EXTENDED 2026-12-17:** a pairwise
  walk over a named list cannot see an omission (a row added between two listed ones keeps every pair in order),
  so the case also reads the grid's `<dt>` labels from the DOM in document order and asserts the leading eight are
  exactly State, Assignee, Priority, Due, Start, Estimate, Type, Visibility. A row inserted among them fails the
  case even if nobody updates the list. Ported from an unmerged September commit on `rel/priority-builtin`.
  `packages/app-core/test/views/ticket-sheet.test.tsx`.
- **16.114** ✅ The State row holds the state chip, its provenance sentence and the `Move…` button, and
  carries **no `select` and no `combobox`**. The prototype's State row IS a `<select>` that sets a state
  directly, and that is the half of it this build refuses: a transition is rule-driven (`require-comment`,
  `require-evidence`, `require-field`), so a select would bypass the rules. **Both spellings are asserted
  absent**, because `combobox` and `select` are not the same query and a control could satisfy one.
- **16.115** ✅ The title is edited in the header and draws NO generic field row — the deletion of the
  duplicate `title` row's own case, with the header control asserted present as the positive control so a
  build that dropped the title altogether cannot pass.
- **16.116** ✅ Every second row of the grid is tinted, by class. **The count is asserted first**
  (`length >= 6`), because the alternation check is a `forEach` and a grid that rendered NO rows would pass
  it by running zero times — a check that cannot fail.
- **16.117** ✅ The description block precedes the grid and keeps its caption as the editor's name (the `id`
  the mounted `EditorSlot`'s `labelledBy` points at, so the words a sighted reader sees and the name a
  screen reader announces are the SAME NODE). **Its CONTROL is a separate arm**: the block is NOT inside the
  `<dl>`, read as `grid.contains(block) === false` — the direction the order assertion cannot see, since a
  block moved to the TOP of the `<dl>` would also precede `field-state` while no longer being full-width.
  `packages/app-core/test/views/ticket-sheet.test.tsx`.

**⚠ THREE PRE-EXISTING CASES WERE FORCED, and only one of them is inside the plan's own account of this
task.** Two assert the deleted `title` row, and they are case `3.73` in `test-cases/03-foundation-ledger.md`
(the file's own amendment records both arms):

1. `renders the state with its provenance line and each field with its claim` asserted
   `getByTestId('field-title')`. Rewritten to assert the title in the HEADER — keeping the property (the
   title is on the sheet) rather than leaving a bare absence query that a build which lost the title would
   pass.
2. `PLANTED DEFECT: every field carries a claim line` looped `['title', 'due']`. Now `['due']`, the one row
   left that carries a `set by …` line on this fixture, with the reason written at the site.
3. `16.63`'s scoping change landed in Task 3's commit and is recorded there.

**Mutations — THREE, all run, all killed, and ONE of my draft claims was wrong in a way worth keeping.**
(156 collected in every run, so a mutation that failed to parse would have been visible rather than scored
as a kill.)

- **M3 — `fieldId === 'title'` removed from the loop's exclusion list. KILLS `16.115` ONLY (1 failed /
  155 passed).** ⚠ **I predicted this would also redden `16.113`'s order, and it does not** — the reason is
  structural and worth stating, because it is the reason `16.113` is written as a pairwise walk over a
  NAMED list rather than as a walk over everything in the grid: the stale `field-title` row renders at the
  END of the loop, so every pair `16.113` names is still in that relative order. **A case that collected the
  grid's children and compared that list would have caught it; a case that names its ids does not**, and
  that is the trade this one takes deliberately — `16.115` is the arm that owns this defect.
- **M4 — `fieldRowClass` returning the untinted class for every index. KILLS `16.116` ONLY (1 failed /
  155 passed).**
- **M5 — the description block moved INSIDE the `<dl>`. KILLS BOTH arms of `16.117` (2 failed / 154
  passed).** ⚠ **I predicted only the CONTROL would redden, and the order assertion reddens too** — because
  the assertion is `block.compareDocumentPosition(grid)`, and a block placed inside the grid FOLLOWS the
  `<dl>` element it is measured against. **So the two arms are not redundant, and the reason I gave for the
  control was the weaker one:** it catches the case where the block is the grid's FIRST CHILD — a position
  where the order assertion alone would be ambiguous — and the order assertion catches the inside-anywhere
  case on its own.

## Sheet prototype parity, Task 6 — subtask cards, a caption heading, an inline add row (tail lane, 2026-09-22) — cases `16.123`–`16.125`

**Task 6 of the same plan, the next commit of the same lane.** The subtask rows become CARDS with the
prototype's clothes (`desktop.dc.html:3629`), the section heading takes the sheet's shared caption, and the
add row goes inline (`:1258-1261`).

**⚠ NO TICK BOX, AND ITS ABSENCE IS A DECISION RATHER THAN AN OMISSION.** The prototype's cards carry a box
that advances the child's state on click. Drawing one that does nothing would be a control that LIES, and
wiring it would be functionality this plan explicitly does not add (spec decision 10, and the plan's
out-of-scope list). Nothing asserts its absence, because there is no id allocated to it and a case for a
control nobody proposed is the inventing direction.

**⚠ THE SEPARATOR SURVIVES THE CARD, ONE ELEMENT TO THE RIGHT, AND THAT IS THE POINT OF THIS SECTION.** The
2026-09-20 defect in this very section was *"two adjacent inline spans with no text between them are one run
of glyphs"* — the row read `Order the brochuresTo do` on screen and in the accessible name. A card separates
the TITLE from the meta row by BLOCK, so no separator is needed there. But the meta row puts the state CHIP
and the `type · Due day` DETAIL on ONE line with only a CSS `gap` between them, and **a gap is not a glyph**
— so the markup carries a leading ` · ` inside the detail string, and the cases read `textContent` rather
than a normalizing text query, because the assertion's subject is a character. Mutation `M8` is the witness.

**⚠ THE PLAN SAID THE PRE-EXISTING SUBTASK CASES WOULD PASS UNCHANGED, AND ONE DOES NOT.** `16.15` asserted
the whole row's `textContent` as one exact string — precisely the assertion a card invalidates. It is
AMENDED rather than the card being bent to satisfy it, and its own entry (above) records the amendment with
both halves of the property it keeps. **This is the plan's own Task 6 note being one case short, not a test
edited to suit new code:** the old string is not reachable by ANY correct card rendering, and a case that
pinned the card back into three inline spans would be pinning the markup the owner ruled away.

**⚠ AND THE ADD ROW'S VISIBLE `<label>` IS GONE, WHICH IS THE ONE EDIT HERE THAT COULD HAVE BROKEN A DOZEN
CASES SILENTLY.** The label's words moved into the input's `placeholder` AND its `aria-label`; a placeholder
alone is not an accessible name (it disappears the moment something is typed), so every pre-existing
`getByLabelText('New subtask title')` keeps resolving through the `aria-label`. `16.125` asserts the two
agree, which is what makes the substitution checkable rather than assumed. **The `Adds a <type>.` sentence
stays** as the row's note, above input and button, and it keeps its `data-testid`.

### The case

- **16.123** ✅ The Subtasks heading wears `gn-ticket-sheet__caption` — and the words are NOT retyped:
  `textContent` still starts `Subtasks` and does not contain `SUBTASKS`, so the caps come from
  `text-transform` (paint, not content) and every existing `getByText` on this heading keeps matching.
- **16.124** ✅ Each subtask is a card — the `gn-ticket-sheet__subtask-card` class, the title in its own
  element, the state as a CHIP (asserted on the `gn-chip` class, because the chip is the change), and the
  detail line carrying `type · Due <day>` through the ONE date renderer rather than an ISO slice.
- ✅ **The CONTROL arm of `16.124`** — a child with NO due day draws the type alone and no dangling separator.
  Written with the id in prose rather than at the line head for the reason `16.110`'s control records: **an id
  at a bullet's head IS a declaration**, and this would be a second one for the same number
  (`scripts/check-case-ids.mjs` caught it on the first run, exactly as it did there). The
  direction the case above cannot see: its fixture HAS a date, so a build that rendered
  ` · task · Due ` unconditionally would print a separator with nothing after it and pass. It also asserts
  `Due` is absent from the card, so the control is about the string rather than about a class.
  `No date claimed` is deliberately NOT drawn on the card — the card is a summary and the child's own sheet
  is where an absence is stated.
- **16.125** ✅ The add row is one line — the input carries its former label as `placeholder` AND
  `aria-label`, it sits inside `.gn-ticket-sheet__subtask-add`, and the button shares that same parent.

**Mutations — TWO, both run, both killed (160 collected in each run).**

- **M7 — the caption class dropped from the Subtasks heading. KILLS `16.123` ONLY (1 failed / 159 passed).**
  Note the shape: the heading keeps its own class and its own text, so no other case can see this — which is
  why `16.123` reads the class off the element rather than trusting the shared rule's existence.
- **M8 — the leading separator glyph removed from the detail string (` · task` → `task`). KILLS THREE: `16.15`,
  `16.124` and `16.124` CONTROL (3 failed / 157 passed).** Three, because two of them read the character and
  the third reads the exact string it is part of — the same mutation, three independent readings, which is
  the arrangement the 2026-09-20 defect showed was missing in the other direction.

**⚠ ONE CROSS-PACKAGE COLLISION, MEASURED RATHER THAN AVOIDED.** The add row's input was first styled with
`.gn-ticket-sheet__subtask-add .gn-field__input`. That reddened `13.291` and `13.339` in
`packages/ui/test/components.test.tsx`: its `rule()` helper (`:548`) resolves a selector with a FIRST-MATCH
regex over `ui.css`, so a DESCENDANT selector ending in `.gn-field__input` becomes the rule it returns, and
those two cases then asserted against this row's `flex`/`min-width`. **Fixed by giving the input its own
class** (`.gn-ticket-sheet__subtask-input`), which keeps both rules addressable — `.gn-field__input` still
supplies the box. A third package's pinned case reading `ui.css` by selector is the trap the plan's Task 8
sweep exists for, and it fired here rather than at the gate.

## The tint seam: a case written to witness a constant, which then caught a real defect (tail lane, 2026-09-22) — case `16.129`

**`16.129` — the tint alternation continues across the seam into the custom-field loop.** The last id taken from this
lane's `16.110`–`16.129` block, which is now fully spent.

**Why it exists: a count with no fixture that exercises it is a number, not a guarantee.** `Task 4` put the grid's
alternating tint in a computed class (`fieldRowClass`) with a constant, `FIXED_FIELD_ROWS`, whose whole purpose is to
carry the alternation PAST the seven fixed rows (eight since wtg2 T4's Estimate row) and into the generic custom-field loop. `16.116` was the only case
reading the tint, and it renders the default fixture whose `state.fields` is `{title, dueDate}` — **both excluded by
the loop's own list** — so the loop draws nothing and the constant is never read.

**The measurement that established it, taken before the case was written:** mutating `FIXED_FIELD_ROWS = 7` to `6` —
a value that ships a doubled tint band on any ticket carrying a custom field — left **160 of 160 cases PASSING.** The
suite was green over the defect. The catalogue's own prose claimed `16.116` would catch exactly this; **that claim was
false and is corrected in place rather than deleted.**

**⚠ AND THE FIRST RUN OF THE NEW CASE FAILED — ON THE CODE, NOT ON THE TEST.** That is the part worth recording. The
loop's tint index came from `Object.entries(state.fields).map(([id, claim], rowIndex) => …)` with the exclusions as an
early `return null` INSIDE the map — and `Array.prototype.map` passes the index of the ORIGINAL array, so **every
excluded entry consumed a position.** With `fields` of `{title, counterparty}` the loop's first rendered row carried
`rowIndex === 1`, not 0, and `fieldRowClass(7 + 1)` returned an even index's class: an untinted row where the
alternation requires a tinted one. Measured on the fixture before the fix:

```
field-state / priority / start / visibility = plain   ·   assignee / due / type = tinted   ·   counterparty = PLAIN
```

two plain rows in a row at the seam. **`title` is the field EVERY ticket has**, so this was the normal case rather
than an edge one: any ticket with a custom field drew its first custom row on the wrong side, and every row after it
with it. Fixed by making the exclusions a `.filter(...)` over a declared `OWN_ROW_FIELD_IDS` set, so the index counts
RENDERED rows only.

**It also explains a mutation result that had looked reassuring.** The constant mutations `6` and `8` both left the
suite green BEFORE the fix — not because the constant was unconstrained, but because `6 + 1 = 7` and `8 + 1 = 9` are
both ODD and were **compensating for the off-by-one one index over**. A mutation that passes can be evidence of a
second defect rather than of a missing case.

### The case

- **16.129** ✅ The tint alternation continues across the seam. The fixture carries a CUSTOM field, so `rowIndex`
  really runs, and **the CONTROL comes first**: `field-counterparty` is asserted present and the grid is asserted to
  hold 9 rows (8 until wtg2 T4 added the fixed Estimate row) — without a rendered loop row there is no seam to read, and every remaining assertion would be about the
  fixed rows only, which is exactly how the constant went unconstrained. Then both directions: the grid alternates
  end to end, AND the seam is named on the two elements by id — the last fixed row (`field-visibility`, index 7 since wtg2 T4)
  tinted, the first loop row (`field-counterparty`, index 8) untinted (before wtg2 T4: index 6 untinted, index 7 tinted) — so a mis-set constant reports the seam rather
  than an opaque index. `packages/app-core/test/views/ticket-sheet.test.tsx`.

**Mutations, run AFTER the fix (161 collected in each run).** `FIXED_FIELD_ROWS = 6` → kills `16.129` alone.
`FIXED_FIELD_ROWS = 8` → kills `16.129` alone. **The constant is now pinned from both sides**, and each mutation
reports the failure at `row 7` — the seam — rather than at a count.
**Since wtg2 T4** the fixed rows are eight (Estimate at index 5) and the SHIPPED value is `FIXED_FIELD_ROWS = 8`, so the
pair pinned from both sides is now `7` and `9` (the T4 lane's S7 / S7b, both RED on `16.129`), and each reports the
failure at `row 8`. `80` keeps the parity and was judged EQUIVALENT (S7x10).

**⚠ NO RED WAS AVAILABLE FOR THIS CASE AND THAT IS STATED RATHER THAN GLOSSED.** The shipped behaviour was already
correct once the index bug was fixed, so the case was written green and its value is established by MUTATION, not by
a failing test. The RED it did produce was against the DEFECT — which is the stronger evidence of the two, and the
one that would have been lost had the case been written to match what the code happened to do.

## Add subtask under a TERMINAL parent offers the reopen (executor lane 4, 2026-09-30) — cases `16.130`–`16.132`

The sheet's Add subtask refused under a Done parent with *"…Adding live work reopens it — choose a state to
reopen it to…"* and drew no chooser; the create flow opened `ReopenDialog`. The sheet now takes the SAME guarded
path (`submitChildEvent` → `reopenAndProceed`, `flows/guarded-child-event.ts`), with the offer derived from the
parent's own definition (`reopenOfferFor`). Block `16.130`–`16.139`; `16.135`–`16.139` unspent.

- **16.130** ✅ Done parent → Add subtask → the "Reopen parent?" dialog names the parent and its state, carries the
  server's refusal, and offers exactly the parent's reopen states (Doing, To do; not Waiting, not Done). Choosing
  Doing → "Reopen and proceed" sends the parent `ticket.transitioned` (`reopened-for-child`) and THEN the same
  create event; the parent is Doing, the dialog closes, no refusal line, the title input is cleared. CONTROL in
  the same `it`: under a live parent no dialog appears and the subtask is added with one ingest.
- **16.131** ✅ Cancel adds nothing — one ingest only (the refused create), the parent stays Done, the dialog
  closes, the typed title is kept.
- **16.132** ✅ The refusal sentence is not the only surface: the dialog appears AND `sheet-subtask-refusal` is
  absent (the dialog replaces the dead-end line rather than sitting beside it).

**Mutations, run after the commit:** M-a skip the dialog branch (the `needs-reopen` arm falls to the refusal
line) → kills `16.130`, `16.131`, `16.132`; M-b dialog Cancel still adds → kills `16.131`; M-c accept without the
reopen batch (child event only) → kills `16.130`.

**Fix round 1 (controller, 2026-09-30) — the production path, `16.133`–`16.134`.** Two controller mutations survived
`16.130`–`16.132`: `parentClosed: false` at accept and dropping the `parentNoLongerClosed` re-arm. Cause: the Done
fixture carried no `closed` flag, so the accept batch never held the parent's `ticket.reopened` half. These two cases
use a door that models the flag (`closed-ticket` refuses a transition on a closed ticket; `ticket.reopened` on an
unclosed one is `not-closed`).

- **16.133** ✅ A CLOSED Done parent: choosing Doing sends, in order, the refused create, then ONE batch
  `[ticket.reopened (payload {}), ticket.transitioned (to Doing, cause reopened-for-child)]` on the parent, then the SAME
  child envelope; the parent ends live and unclosed, the dialog closes, the title clears. CONTROL in the same `it`: the
  unflagged fixture of `16.130` still sends `[ticket.transitioned]` alone.
- **16.134** ✅ A refused reopen (the parent's rules refuse Doing after the `ticket.reopened` committed) keeps the dialog
  open showing the refusal verbatim, adds nothing and keeps the title; the retry to To do sends
  `[ticket.transitioned]` ALONE (never a second `ticket.reopened` — `not-closed`) and then the child. CONTROL: the
  second target succeeds and adds the child.

**Mutations, run after the commit:** `parentClosed: false` at accept → kills `16.133` and `16.134`; the
`parentNoLongerClosed` re-arm dropped → kills `16.134`; the reopened half dropped from the batch → kills `16.133` and
`16.134`.

