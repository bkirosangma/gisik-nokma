import { describe, expect, it } from 'vitest';
import { CONTEST_EVENT_TYPES, TICKET_EVENT_TYPES, TICKET_LINK_KINDS, withheldLinkPayload } from '@gisik-nokma/domain';
import type { TicketHistoryEvent } from '../../src/view-types.js';
import { describeEvent, historyRounds } from '../../src/views/history-copy.js';

/**
 * 3.183 / E5-8 — THE CENSUS: every event type that reaches the History tab is
 * NARRATED, and the list is the DOMAIN's rather than one retyped here.
 *
 * E5-8's own words for the property are *"the export narrates every row"*. The
 * first pass at `describeEvent` was a hand-written `switch`, and a hand-written
 * `switch` looks complete from the inside — it was in fact missing TWO of the
 * eighteen types registered against entity kind `ticket` (`attachment.added` and
 * `claim.contested_resolved`), both of which fell through to the wire name, which
 * is the exact defect the ruling is about, surviving in two rows.
 *
 * So the universe is read off the domain's own lists and never typed out below:
 * a type ADDED to either list reddens this case the day it lands, and a type
 * REMOVED shrinks the union, which its own assertion catches. That is the
 * difference between a census and a restatement.
 *
 * ## What this case cannot see, named rather than implied
 *
 * The two exported lists do not cover the whole entity-kind-`ticket` set:
 * `vocabulary.ts` registers 24 non-purge types against a ticket (27 name
 * `ticket`; the three `purge.*` are the exemption). This census covers 22 of
 * them: `TICKET_EVENT_TYPES` (19) ∪ `CONTEST_EVENT_TYPES` (2) ∪ {`visibility.set`},
 * and `visibility.set`, in NEITHER list, is the one member spelled by hand here.
 * The other two, `comment.edited` and `comment.deleted`, are registered against
 * a ticket and sit in neither list either; they are outside this census and are
 * narrated and pinned by case 26.117 below. **A NEW event type registered against
 * entity kind `ticket` and added to neither exported list would not be seen by
 * this case, and the blind spot is live today with those two members.** It is
 * stated rather than papered over. The count assertion below does NOT catch it:
 * the pinned number is the size of the derived union, so a type added to neither
 * list leaves it unchanged. It catches only a change to the exported lists
 * themselves, which sends the reader back to `vocabulary.ts`.
 */
const ENTITY_KIND_TICKET_UNIVERSE = [
  ...TICKET_EVENT_TYPES,
  ...CONTEST_EVENT_TYPES,
  // The one member in neither exported list — see the docblock.
  'visibility.set',
] as const;

/**
 * The size of the union above on 2026-10-03 (18 on 2026-09-21; the typed-links pair made it 20; the drafts pair, T1, made it 22; `ticket.decided`, wtg2 T5, made it 23). Pinned as a NUMBER so a
 * change to the domain's lists fails loudly here rather than quietly shrinking
 * what this census covers: the failure message says to re-read the
 * registrations, which is the actual remedy. It is not a count of the
 * registrations (25), as the docblock above says.
 */
const REGISTRATIONS_ON_2026_10_03 = 23;

/**
 * ONE VALID PAYLOAD PER TYPE, and the table is what makes this a census of
 * SENTENCES rather than a census of empty payloads.
 *
 * ⚠ **The first version of this case passed `{}` for every type and was
 * therefore measuring the wrong thing.** Eleven of the eighteen "fell through",
 * because a `describeEvent` that reads its payload defensively returns the wire
 * name when the payload is empty — which is correct behaviour, and which the
 * empty-payload version could not tell apart from a type that has no sentence
 * at all. A control that cannot distinguish the two cases it is sitting between
 * is not a weaker control, it is a different measurement. So each type gets a
 * payload shaped as the domain declares it, and the fall-through then means
 * exactly one thing: **this type has no sentence.**
 *
 * A type ADDED to the domain's lists has no entry here, gets `{}`, falls
 * through, and reddens the case below — which is the intended behaviour and
 * the reason the two assertions are separate: the first says which types have
 * no fixture, the second which have no sentence, and the remedy differs.
 */
const VALID_PAYLOAD: Record<string, unknown> = {
  'ticket.created': { typeId: 'task', projectId: 'prj', parentId: null, title: 'HSN codes' },
  'ticket.transitioned': { to: 'doing' },
  'ticket.assigned': { assigneeId: 'user_anselma' },
  'ticket.collaborator_added': { userId: 'user_anselma' },
  'ticket.collaborator_removed': { userId: 'user_anselma' },
  // ⚠ `P1`, not the `'high'` this fixture carried until 2026-09-22, and the
  // value is corrected rather than the field id because of what this fixture IS:
  // its own contract, one paragraph up, is "a payload shaped as the domain
  // declares it". `priority` is a BUILT-IN since spec 2026-09-22 and its value
  // set is closed, so `{ fieldId: 'priority', value: 'high' }` is a payload the
  // engine REFUSES (`field.type-mismatch` — "Priority needs one of P1, P2 or
  // P3"); a census whose sample of a type is an event that cannot be written is
  // measuring a world the product no longer has. The custom-field case this
  // value used to stand for is not lost — `fields`-axis coverage lives in
  // `test/filter/list-filter.test.ts`, which reads `severity` for exactly this
  // reason.
  'ticket.field_set': { fieldId: 'priority', value: 'P1' },
  'ticket.reparented': { newParentId: null },
  'ticket.workflow_rebound': { toWorkflowId: 'wf-1', toStateId: 'doing' },
  'ticket.closed': {},
  'ticket.reopened': {},
  'ticket.ranked': { rank: 'a1' },
  'ticket.deleted': {},
  'ticket.restored': {},
  'ticket.link_added': { kind: 'blocks', targetId: '01J9GTKB000000000000000000' },
  'ticket.link_removed': { kind: 'relates', targetId: '01J9GTKB000000000000000000' },
  'ticket.published': { projectId: '01J9GPRJ000000000000000000' },
  'ticket.discarded': {},
  'ticket.decided': { outcome: 'Yes' },
  'comment.added': { body: {} },
  'attachment.added': { kind: 'upload', attachmentId: 'a1', filename: 'gst-return.pdf' },
  'claim.contested': { originalEvent: {}, rule: 'r', reason: 'why' },
  'claim.contested_resolved': { resolution: 'redone' },
  'visibility.set': { ticketId: 't1', mode: 'project' },
};

/** One event of `type`, carrying the fixture payload above when there is one. */
function eventOf(type: string): TicketHistoryEvent {
  return {
    id: `e-${type}`,
    type,
    version: 1,
    payload: VALID_PAYLOAD[type] ?? {},
    actorId: 'user_anselma',
    origin: 'web',
    clientTime: '2026-08-19T09:59:00.000Z',
    serverTime: '2026-08-19T10:00:00.000Z',
    seq: 1,
  };
}

describe('3.183 history copy — the census', () => {
  /**
   * The count first, so the blind spot above is loud: if this reddens, the
   * domain's registrations have moved and BOTH lists need re-reading.
   */
  it('CONTROL — the universe is the size the registrations actually are', () => {
    expect(
      TICKET_EVENT_TYPES.length,
      'TICKET_EVENT_TYPES changed shape: re-read packages/domain/src/vocabulary.ts and re-derive the universe',
    ).toBe(20);
    expect(CONTEST_EVENT_TYPES.length).toBe(2);
    expect(new Set(ENTITY_KIND_TICKET_UNIVERSE).size).toBe(REGISTRATIONS_ON_2026_10_03);
  });

  /**
   * The fixtures themselves, asserted before they are relied on — a type with
   * no payload would fall through for a reason that has nothing to do with the
   * sentence, and reporting it as "no sentence" is the misdiagnosis this whole
   * file was rewritten to stop making.
   */
  it('CONTROL — every type in the universe has a payload fixture', () => {
    const missing = ENTITY_KIND_TICKET_UNIVERSE.filter((type) => VALID_PAYLOAD[type] === undefined);
    expect(missing, `no payload fixture for: ${missing.join(', ')}`).toEqual([]);
  });

  /**
   * THE PROPERTY. `describeEvent` returns `event.type` for a type it does not
   * narrate, so "is this type narrated?" is exactly
   * `describeEvent(...) !== type` — and asserting it over the domain's own list
   * is what turns a hand-written switch into something that cannot silently
   * fall behind.
   */
  it('every type registered against a ticket is narrated — not one falls through to the wire name', () => {
    const falling = ENTITY_KIND_TICKET_UNIVERSE.filter((type) => describeEvent(eventOf(type)) === type);
    expect(falling, `these reach the History tab as raw slugs: ${falling.join(', ')}`).toEqual([]);
  });

  /**
   * And the fall-through is still THERE, on purpose — the census above must not
   * be satisfiable by removing it. A future event type this file has not learned
   * renders as the wire name, which is honest; a guessed sentence about a claim
   * nobody described would not be.
   */
  it('CONTROL — an unregistered type still falls back to the wire name', () => {
    expect(describeEvent({ ...eventOf('ticket.closed'), type: 'ticket.something_this_build_has_never_seen' })).toBe(
      'ticket.something_this_build_has_never_seen',
    );
  });
});

/**
 * 3.184 / E5-8 — THE TWO THE FIRST PASS MISSED, read as sentences.
 *
 * The census above proves they are narrated; this proves they are narrated
 * CORRECTLY, because `!== type` would be satisfied by any sentence at all and
 * "Attached " with nothing after it would pass it.
 *
 * `attachment.added` is a discriminated union of exactly two kinds and the
 * sentence names the FILE — `filename` for an upload this product holds, `name`
 * for a Drive pointer it does not. Those are separate fields in the schema and
 * they stay separate here, including the case where the payload's `kind` is
 * right but the name field is absent (which the payload schema forbids, and
 * which the fallback covers anyway rather than printing an empty sentence).
 */
describe('3.184 history copy — the attachment and resolution sentences', () => {
  function withPayload(type: string, payload: unknown): TicketHistoryEvent {
    return { ...eventOf(type), payload };
  }

  it('names the file for an upload, and the file for a Drive reference — from their own fields', () => {
    expect(
      describeEvent(
        withPayload('attachment.added', { kind: 'upload', attachmentId: 'a1', filename: 'gst-return.pdf' }),
      ),
    ).toBe('Attached gst-return.pdf');
    expect(
      describeEvent(
        withPayload('attachment.added', { kind: 'drive-reference', attachmentId: 'a2', name: 'Q3 sheet' }),
      ),
    ).toBe('Linked Drive file Q3 sheet');
    // Neither field is a fallback for the other: an upload has no `name`, and
    // reading one would print the wrong thing rather than nothing.
    expect(
      describeEvent(withPayload('attachment.added', { kind: 'upload', name: 'wrong field' })),
    ).toBe('attachment.added');
  });

  it('reads the resolution through as the server wrote it, including a value this build does not enumerate', () => {
    expect(
      describeEvent(withPayload('claim.contested_resolved', { resolution: 'redone' })),
    ).toBe('Conflicting claim resolved: redone');
    expect(
      describeEvent(withPayload('claim.contested_resolved', { resolution: 'discarded' })),
    ).toBe('Conflicting claim resolved: discarded');
    // A FOURTH resolution — added to the domain later — reads as itself rather
    // than as a missing case. Same discipline the publish banner keeps for rule
    // names it has never heard of.
    expect(
      describeEvent(withPayload('claim.contested_resolved', { resolution: 'escalated-to-owner' })),
    ).toBe('Conflicting claim resolved: escalated-to-owner');
  });
});

/**
 * 3.973 — the `ticket.field_set` sentence, including the priority change that
 * the priority built-in (spec 2026-09-22) made an ordinary one.
 *
 * ⚠ **THIS BRANCH HAD NO TEXT ASSERTION UNTIL THIS CASE, and that is why it
 * exists.** `3.183`'s census asserts only `describeEvent(...) !== event.type`,
 * so it proves a sentence EXISTS for every registered type and says nothing
 * about what any of them SAY — and the plan that made priority a built-in
 * recorded, in its own self-review, that this line *"needs no task:
 * `describeEvent` already prints `Set priority to P1` for a string value
 * (`history-copy.ts:139`, verified)"*. Verified by READING, not by a test:
 * **nothing in this repo would have gone red had that sentence been wrong.**
 * A claim about the artifact that no instrument reads is the shape this file's
 * own case ids exist to replace with a measurement.
 */
describe('3.973 history copy — the field_set sentence', () => {
  /**
   * Local rather than the `withPayload` one describe up: that helper is scoped
   * to `3.184`, and hoisting it would rearrange a landed block for this one's
   * convenience. `eventOf` is module-scoped, so the one-liner is all this needs.
   */
  const fieldSet = (payload: unknown): TicketHistoryEvent => ({
    ...eventOf('ticket.field_set'),
    payload,
  });

  it('3.973 names the field and the value it was set to — priority included, with no new copy', () => {
    expect(describeEvent(fieldSet({ fieldId: 'priority', value: 'P1' }))).toBe('Set priority to P1');
    // The sentence is GENERIC over the field id, which is exactly why the new
    // built-in needed no copy of its own: a custom field reads the same way.
    // Both halves are here so the case cannot pass on a branch hard-coded for
    // the field this task happened to care about.
    expect(describeEvent(fieldSet({ fieldId: 'severity', value: 'high' }))).toBe('Set severity to high');
    // The CLEARING claim is the other arm — the SAME event carrying `null`,
    // never a second type — asserted on a field that can actually be cleared.
    // `priority` cannot be (the engine refuses `field.priority-required`), so
    // a `Cleared priority` assertion would pin a state the product forbids.
    // The id is RAW here rather than resolved to "Due date": that is the
    // shipped sentence, recorded rather than endorsed.
    expect(describeEvent(fieldSet({ fieldId: 'dueDate', value: null }))).toBe('Cleared dueDate');
  });
});

describe('29.161 history copy — the flow built-ins read by name', () => {
  it('29.161 estimate, rework estimate and wait-for-all sentences; priority and custom fields unchanged', () => {
    const set = (fieldId: string, value: unknown) => describeEvent({ ...eventOf('ticket.field_set'), payload: { fieldId, value } });
    expect(set('estimate', 3)).toBe('Set Estimate to 3 days');
    expect(set('estimate', 1)).toBe('Set Estimate to 1 day');
    expect(set('estimate', null)).toBe('Cleared Estimate');
    expect(set('reworkEstimate', 2)).toBe('Set Rework estimate to 2 days');
    expect(set('waitForAll', true)).toBe('Turned on Wait for all incoming');
    expect(set('waitForAll', null)).toBe('Turned off Wait for all incoming');
    // Only `true` reads "Turned on" and only a number reads "Set … to N days": any other stored value falls through to the
    // generic sentence (raw id), so a stray `false` or a string estimate is never narrated as something it is not.
    expect(set('waitForAll', false)).toBe('Set waitForAll to false');
    expect(set('estimate', '3')).toBe('Set estimate to 3');
    expect(set('priority', 'P1')).toBe('Set priority to P1'); // control
    expect(set('region', 'North')).toBe('Set region to North');
  });
});

describe('26.117 comment edits and deletions are narrated, never echoed', () => {
  const ev = (type: string, payload: unknown): TicketHistoryEvent => ({
    ...eventOf(type),
    payload,
  });
  it('26.117 says "Comment edited" / "Comment deleted", and leaves "Comment added" alone', () => {
    expect(describeEvent(ev('comment.edited', { commentId: '01C', body: { type: 'doc' } }))).toBe('Comment edited');
    expect(describeEvent(ev('comment.deleted', { commentId: '01C' }))).toBe('Comment deleted');
    expect(describeEvent(ev('comment.added', { body: { type: 'doc' } }))).toBe('Comment added'); // control
  });
});

/**
 * 27.005 (typed-links T1) — the link pair, read as sentences from the SOURCE's side. `linkTarget` is T4's
 * annotation: absent = unlabelled (an older server), `null` = the server withheld a target this viewer cannot see.
 * The payload's `targetId` is `null` in the withheld case, which the strict schema would refuse, so the sentence reads
 * only `kind` (a closed list) and never parses the payload whole.
 */
describe('27.005 history copy — link sentences', () => {
  const linkEvent = (type: string, kind: string, linkTarget?: { key: string | null } | null): TicketHistoryEvent => ({
    ...eventOf(type),
    payload: { kind, targetId: linkTarget === null ? null : '01J9GTKB000000000000000000' },
    ...(linkTarget === undefined ? {} : { linkTarget }),
  });

  it('27.005 link sentences, three kinds, both events, withheld and unlabelled targets', () => {
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks', { key: 'GN-142' }))).toBe('Linked: blocks GN-142');
    expect(describeEvent(linkEvent('ticket.link_added', 'relates', { key: 'GN-120' }))).toBe('Linked: relates to GN-120');
    expect(describeEvent(linkEvent('ticket.link_added', 'duplicates', { key: 'GN-142' }))).toBe('Linked: duplicates GN-142');
    expect(describeEvent(linkEvent('ticket.link_removed', 'blocks', { key: 'GN-142' }))).toBe('Removed link: blocks GN-142');
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks', null))).toBe("Linked: blocks a ticket you can't see");
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks'))).toBe('Linked: blocks another ticket');
    // a payload this build cannot label (an unknown kind) falls back to the wire name
    expect(describeEvent(linkEvent('ticket.link_added', 'parent', { key: 'GN-1' }))).toBe('ticket.link_added');
    // control: an unknown type still falls back
    expect(describeEvent({ ...eventOf('ticket.closed'), type: 'ticket.never_seen' })).toBe('ticket.never_seen');
  });

  /**
   * 29.126 (wtg2 T2) — a `leads_to` reads "leads to" / "comes after" and carries its branch label, except on a copy whose
   * hidden end is the SOURCE: `withheldLinkPayload` drops it there (planner ruling 2026-10-05 00:13), so the line has no
   * "(Yes)". The withheld legs are built from the helper itself; `describeEvent` prints whatever label the payload holds.
   */
  describe('29.126 history copy — leads_to and its label', () => {
    const leadEvent = (
      type: string,
      linkTarget: { key: string | null } | null,
      label?: string,
      linkDirection?: 'out' | 'in',
    ): TicketHistoryEvent => {
      const base = linkEvent(type, 'leads_to', linkTarget);
      return {
        ...base,
        payload: { ...(base.payload as Record<string, unknown>), ...(label === undefined ? {} : { label }) },
        ...(linkDirection === undefined ? {} : { linkDirection }),
      };
    };

    const withheldLead = (direction: 'out' | 'in'): TicketHistoryEvent => ({
      ...eventOf('ticket.link_added'),
      payload: withheldLinkPayload('leads_to', direction, 'Yes'),
      linkTarget: null,
      linkDirection: direction,
    });

    it("29.126 Linked: leads to GN-147 (Yes); a withheld target keeps (Yes), a withheld source drops it; no label reads as before; 29.127 every kind has a sentence", () => {
      expect(describeEvent(leadEvent('ticket.link_added', { key: 'GN-147' }, 'Yes'))).toBe('Linked: leads to GN-147 (Yes)');
      // the LK-6 control: a hidden TARGET keeps the visible source's branch label
      expect(describeEvent(withheldLead('out'))).toBe("Linked: leads to a ticket you can't see (Yes)");
      expect(describeEvent(leadEvent('ticket.link_added', { key: 'GN-147' }))).toBe('Linked: leads to GN-147'); // control: no label, no suffix
      expect(describeEvent(leadEvent('ticket.link_removed', { key: 'GN-147' }))).toBe('Removed link: leads to GN-147');
      // From the end it points into (a draft-side entry), its source hidden: "comes after", and NO label (the source's branch text)
      expect(describeEvent(withheldLead('in'))).toBe("Linked: comes after a ticket you can't see");
      // ... and with the source visible, the same reading keeps its label
      expect(describeEvent(leadEvent('ticket.link_added', { key: 'GN-144' }, 'Yes', 'in'))).toBe('Linked: comes after GN-144 (Yes)');
      // 29.127: every kind in the list has a sentence, never the wire name
      for (const kind of TICKET_LINK_KINDS) {
        expect(describeEvent(linkEvent('ticket.link_added', kind, { key: 'GN-1' }))).not.toBe('ticket.link_added');
      }
    });
  });
});

/**
 * 28.196 (drafts T6 FIX 1) — a link read from the end it points INTO: a draft-side `from` entry kept on a published
 * draft's stream. The server's History route and the replica set `linkDirection` from the domain's
 * `linkPayloadDirection`; an omitted one reads `'out'`, so an older server's labels read as before.
 */
describe('28.196 history copy — a link read from the end it points into', () => {
  const D = '01J9GTKD000000000000000000';
  const S = '01J9GTKS000000000000000000';
  const linkEvent = (
    type: string,
    kind: string,
    linkTarget: { key: string | null } | null | undefined,
    linkDirection: 'out' | 'in' | undefined,
  ): TicketHistoryEvent => ({
    ...eventOf(type),
    payload:
      linkDirection === 'in'
        ? { kind, targetId: linkTarget === null ? null : D, from: linkTarget === null ? null : S }
        : { kind, targetId: linkTarget === null ? null : S },
    ...(linkTarget === undefined ? {} : { linkTarget }),
    ...(linkDirection === undefined ? {} : { linkDirection }),
  });

  it("28.196 'in' reads each kind's in-word, keyed, withheld and keyless; CONTROL: 'out' and an omitted direction read the out-word", () => {
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks', { key: 'GN-6' }, 'in'))).toBe('Linked: is blocked by GN-6');
    expect(describeEvent(linkEvent('ticket.link_added', 'duplicates', { key: 'GN-6' }, 'in'))).toBe('Linked: is duplicated by GN-6');
    expect(describeEvent(linkEvent('ticket.link_added', 'relates', { key: 'GN-6' }, 'in'))).toBe('Linked: relates to GN-6');
    expect(describeEvent(linkEvent('ticket.link_removed', 'blocks', { key: 'GN-6' }, 'in'))).toBe('Removed link: is blocked by GN-6');
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks', null, 'in'))).toBe("Linked: is blocked by a ticket you can't see");
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks', undefined, 'in'))).toBe('Linked: is blocked by another ticket'); // the replica's keyless label
    // CONTROL: the same event read out, and with no direction at all
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks', { key: 'GN-6' }, 'out'))).toBe('Linked: blocks GN-6');
    expect(describeEvent(linkEvent('ticket.link_added', 'blocks', { key: 'GN-6' }, undefined))).toBe('Linked: blocks GN-6');
  });
});

describe('28.006 draft history sentences', () => {
  it('28.006 drafted, published, discarded; control: a creation without draft reads Created', () => {
    const typeName = (id: string): string => (id === 'task' ? 'Task' : id);
    const created = (payload: Record<string, unknown>): TicketHistoryEvent => ({ ...eventOf('ticket.created'), payload });
    expect(describeEvent(created({ typeId: 'task', draft: true }), { typeName })).toBe('Drafted as Task');
    expect(describeEvent(created({ typeId: 'task' }), { typeName })).toBe('Created as Task'); // control
    expect(describeEvent(eventOf('ticket.published'))).toBe('Published');
    expect(describeEvent(eventOf('ticket.discarded'))).toBe('Discarded');
  });
});

/** Case 28.176 (drafts T8; planner ruling 2026-10-04: trimmed to the one leg 28.006 lacks). */
describe('28.176 draft history copy', () => {
  // The `draft: true` line is the CONTROL, first and in the same `it`: without it the leg also passes on a renderer
  // that never says "Drafted".
  it('28.176 a draft flag that is not exactly true reads the old sentence', () => {
    const typeName = (id: string): string => (id === 'task' ? 'Task' : id);
    const created = (payload: Record<string, unknown>): TicketHistoryEvent => ({ ...eventOf('ticket.created'), payload });
    expect(describeEvent(created({ typeId: 'task', draft: true }), { typeName })).toBe('Drafted as Task');
    expect(describeEvent(created({ typeId: 'task', draft: 'yes' }), { typeName })).toBe('Created as Task');
  });
});

describe('29.469 a ticket created in a named status reads where it was born', () => {
  const typeName = (id: string): string => (id === 'task' ? 'Task' : id);
  const stateName = (id: string): string => (id === 'done' ? 'Done' : id);
  const created = (payload: Record<string, unknown>): TicketHistoryEvent => ({ ...eventOf('ticket.created'), payload });
  it('29.469 "Created as Task in Done", one sentence and no "Moved to"; CONTROL: no stateId reads the old sentence', () => {
    expect(describeEvent(created({ typeId: 'task', stateId: 'done' }), { typeName, stateName })).toBe('Created as Task in Done');
    expect(describeEvent(created({ typeId: 'task', stateId: 'done' }), { typeName, stateName })).not.toContain('Moved to');
    expect(describeEvent(created({ typeId: 'task' }), { typeName, stateName })).toBe('Created as Task');
  });
  it('29.469 a state the resolver does not know reads its id; a draft never names a state', () => {
    expect(describeEvent(created({ typeId: 'task', stateId: 'gone' }), { typeName })).toBe('Created as Task in gone');
    expect(describeEvent(created({ typeId: 'task', draft: true }), { typeName, stateName })).toBe('Drafted as Task');
  });
});

describe('29.137 ticket.decided in History', () => {
  it('29.137 Decided, revised and cleared read as sentences; an empty or unreadable payload falls back to the wire name', () => {
    const said = (payload: Record<string, unknown>) => describeEvent({ ...eventOf('ticket.decided'), payload });
    expect(said({ outcome: 'Yes' })).toBe('Decided: Yes');
    expect(said({ outcome: 'No', from: 'Yes' })).toBe('Decision revised: Yes → No');
    expect(said({ outcome: null, from: 'Yes' })).toBe('Cleared the decision (was Yes)');
    expect(said({ outcome: null })).toBe('Cleared the decision');
    expect(said({ outcome: null, from: null })).toBe('Cleared the decision');
    expect(said({ outcome: 'Yes', from: null })).toBe('Decided: Yes'); // a fill-in after a clear reads as a choice
    expect(said({ outcome: 'Yes', from: '' })).toBe('Decided: Yes'); // a blank from reads as none
    expect(said({})).toBe('ticket.decided'); // control: no payload, the wire name
    expect(said({ outcome: '' })).toBe('ticket.decided');
    expect(said({ outcome: 3 })).toBe('ticket.decided');
  });
});

describe('29.371 history copy: flow and decision sentences', () => {
  const ev = (type: string, payload: unknown, causeTicket?: { key: string | null } | null): TicketHistoryEvent => ({
    ...eventOf(type), payload, ...(causeTicket === undefined ? {} : { causeTicket }),
  });
  const names: Record<string, string> = { todo: 'To do', backlog: 'Backlog', done: 'Done' };
  const ctx = { stateName: (id: string): string => names[id] ?? id };
  const SRC = '01J9GTKB000000000000000000';
  const ledTo = { kind: 'led-to', sourceTicketId: SRC, triggeredBy: 'user_anselma' };
  const decision = (kind: string) => ({ kind, decisionTicketId: SRC, outcome: 'Yes', pass: 1, decidedBy: 'user_anselma', decisionEventId: 'dec-1' });

  it('29.371 narrates led-to, reopened-by-flow and branch-not-taken, with the key, without it, and with an old server', () => {
    const move = (cause: unknown, key?: { key: string | null } | null) => describeEvent(ev('ticket.transitioned', { to: 'todo', cause }, key), ctx);
    expect(move(ledTo, { key: 'GN-145' })).toBe('Moved to To do automatically, because GN-145 was closed');
    expect(move({ ...ledTo, label: 'Yes' }, { key: 'GN-145' })).toBe('Moved to To do automatically, because GN-145 was closed (Yes)');
    expect(move(ledTo, null)).toBe('Moved to To do automatically, because an earlier step was finished');
    expect(move(ledTo)).toBe('Moved to To do automatically, because an earlier step was finished'); // causeTicket absent
    // what the route serves a viewer who cannot see the source (AMEND 2: the ids nulled, the keys kept; the label gone, planner 2026-10-06 05:46)
    expect(move({ kind: 'led-to', sourceTicketId: null, triggeredBy: null }, null)).toBe('Moved to To do automatically, because an earlier step was finished');
    expect(describeEvent(ev('ticket.transitioned', { to: 'backlog', cause: decision('reopened-by-flow') }, { key: 'GN-151' }), ctx)).toBe('Moved to Backlog by the flow, because GN-151 was decided Yes');
    expect(describeEvent(ev('ticket.transitioned', { to: 'done', cause: decision('branch-not-taken') }, { key: 'GN-151' }), ctx)).toBe('Moved to Done as not taken, because GN-151 was decided Yes');
    expect(describeEvent(ev('ticket.reopened', { cause: decision('reopened-by-flow') }, { key: 'GN-151' }))).toBe('Reopened by the flow, because GN-151 was decided Yes');
    expect(describeEvent(ev('ticket.closed', { cause: decision('branch-not-taken') }, { key: 'GN-151' }))).toBe('Closed as not taken, because GN-151 was decided Yes');
    // what the route serves a viewer who cannot see the Decision: no Decision, no decider and no outcome (planner 05:46),
    // still the flow's, with neither the Decision nor its branch named
    const hidden = { kind: 'branch-not-taken', decisionTicketId: null, pass: 1, decidedBy: null, decisionEventId: 'dec-1' };
    expect(describeEvent(ev('ticket.closed', { cause: hidden }, null))).toBe('Closed as not taken, because of an earlier decision');
    expect(describeEvent(ev('ticket.reopened', { cause: { ...hidden, kind: 'reopened-by-flow' } }, null))).toBe('Reopened by the flow, because of an earlier decision');
    expect(describeEvent(ev('ticket.transitioned', { to: 'done', cause: hidden }, null), ctx)).toBe('Moved to Done as not taken, because of an earlier decision');
    expect(describeEvent(ev('ticket.transitioned', { to: 'backlog', cause: { ...hidden, kind: 'reopened-by-flow' } }, null), ctx)).toBe('Moved to Backlog by the flow, because of an earlier decision');
    // control: an older server's cause with no causeTicket still names the branch it chose
    expect(describeEvent(ev('ticket.closed', { cause: decision('branch-not-taken') }))).toBe('Closed as not taken, because an earlier decision chose Yes');
    // controls: no cause, a cause of the wrong kind for the event, and the pre-existing cause read as before
    expect(describeEvent(ev('ticket.closed', {}))).toBe('Closed');
    expect(describeEvent(ev('ticket.reopened', {}))).toBe('Reopened');
    expect(describeEvent(ev('ticket.closed', { cause: decision('reopened-by-flow') }, { key: 'GN-151' }))).toBe('Closed');
    expect(describeEvent(ev('ticket.reopened', { cause: decision('branch-not-taken') }, { key: 'GN-151' }))).toBe('Reopened');
    expect(describeEvent(ev('ticket.transitioned', { to: 'todo', cause: { kind: 'reopened-for-child', childTicketId: SRC } }), ctx)).toBe('Moved to To do');
    // a decision cause with no outcome is not one the copy can phrase: the plain flag
    const noOutcome = { kind: 'branch-not-taken', decisionTicketId: SRC, pass: 1, decidedBy: 'user_anselma', decisionEventId: 'dec-1' };
    expect(describeEvent(ev('ticket.closed', { cause: noOutcome }, { key: 'GN-151' }))).toBe('Closed');
  });

  it('29.371 narrates the decision: first choice, revision, clearing, and a payload it cannot read', () => {
    expect(describeEvent(ev('ticket.decided', { outcome: 'Yes' }))).toBe('Decided: Yes');
    expect(describeEvent(ev('ticket.decided', { outcome: 'No', from: 'Yes' }))).toBe('Decision revised: Yes → No');
    expect(describeEvent(ev('ticket.decided', { outcome: null, from: 'Yes' }))).toBe('Cleared the decision (was Yes)');
    expect(describeEvent(ev('ticket.decided', { outcome: null }))).toBe('Cleared the decision');
    expect(describeEvent(ev('ticket.decided', { outcome: 7 }))).toBe('ticket.decided');
  });

  it('29.371 the pass suffix is added from round 2 and never to the raw-type fallback', () => {
    expect(describeEvent(ev('ticket.closed', {}), { round: 2 })).toBe('Closed (pass 2)');
    expect(describeEvent(ev('ticket.closed', {}), { round: 1 })).toBe('Closed');
    expect(describeEvent(ev('ticket.never_seen', {}), { round: 2 })).toBe('ticket.never_seen');
  });
});

describe('29.372 historyRounds', () => {
  const e = (id: string, type: string, payload: unknown): TicketHistoryEvent => ({ ...eventOf(type), id, payload });
  const reset = (n: number) => ({ kind: 'reopened-by-flow', decisionTicketId: '01J9GTKB000000000000000000', outcome: 'No', pass: n, decidedBy: 'u', decisionEventId: `dec-${n}` });
  // what the route leaves a viewer who cannot see the Decision (AMEND 2: the ids nulled, the keys kept; no outcome, planner 2026-10-06 05:46)
  const withheld = { kind: 'reopened-by-flow', decisionTicketId: null, pass: 2, decidedBy: null, decisionEventId: 'dec-2' };

  it('29.372 counts a reset once, however its pair is split, and nothing else', () => {
    const events = [
      e('a', 'ticket.created', { typeId: 'task' }),
      e('b', 'ticket.transitioned', { to: 'done' }),
      e('c', 'ticket.reopened', { cause: reset(1) }),
      e('d', 'ticket.transitioned', { to: 'backlog', cause: reset(1) }),
      e('f', 'ticket.reopened', {}), // a person's reopen
      e('g', 'ticket.transitioned', { to: 'todo', cause: { kind: 'led-to', sourceTicketId: 'x', triggeredBy: 'u' } }),
      e('h', 'ticket.closed', { cause: { ...reset(1), kind: 'branch-not-taken' } }),
      e('i', 'ticket.reopened', { cause: withheld }),
      e('j', 'ticket.transitioned', { to: 'backlog', cause: withheld }),
    ];
    expect(Object.fromEntries(historyRounds(events))).toEqual({ a: 1, b: 1, c: 2, d: 2, f: 2, g: 2, h: 2, i: 3, j: 3 });
    expect(historyRounds([])).toEqual(new Map());
  });

  it('29.372 a reset filed as a transition alone counts; a cause without its event id counts once per event', () => {
    // a loop reset whose ticket was not finished files no reopen, only the move to Backlog
    const lone = [e('a', 'ticket.created', { typeId: 'task' }), e('b', 'ticket.transitioned', { to: 'backlog', cause: reset(1) })];
    expect(Object.fromEntries(historyRounds(lone))).toEqual({ a: 1, b: 2 });
    // no decisionEventId to pair on: each event is its own reset
    const bare = { kind: 'reopened-by-flow', decisionTicketId: '01J9GTKB000000000000000000', outcome: 'No', pass: 1, decidedBy: 'u' };
    const unpaired = [e('c', 'ticket.transitioned', { to: 'backlog', cause: bare }), e('d', 'ticket.transitioned', { to: 'backlog', cause: bare })];
    expect(Object.fromEntries(historyRounds(unpaired))).toEqual({ c: 2, d: 3 });
  });
});
