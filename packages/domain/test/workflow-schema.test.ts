import { describe, expect, it } from 'vitest';
import { newUlid } from '../src/ids.js';
import { parseEvent } from '../src/index.js';
import {
  foldStateIdForward,
  hasStateMapping,
  ruleSchema,
  ticketTransitionedPayloadSchema,
  workflowDefSchema,
  workflowDefinedPayloadSchema,
  workflowStateSchema,
  type WorkflowDef,
} from '../src/workflow.js';
import { bornFinishedBlock, isCreatableState } from '../src/workflow-helpers.js';

const validDef = {
  id: 'wf_basic',
  version: 1,
  name: 'Basic',
  initialStateId: 'todo',
  states: [
    { id: 'todo', name: 'To do', category: 'open' },
    { id: 'doing', name: 'Doing', category: 'active' },
    { id: 'done', name: 'Done', category: 'terminal' },
  ],
  transitions: [
    { from: 'todo', to: 'doing', rules: [] },
    { from: 'doing', to: 'done', rules: [{ kind: 'require-comment' }] },
  ],
};

describe('workflowDefSchema', () => {
  it('accepts a well-formed definition', () => {
    expect(workflowDefSchema.safeParse(validDef).success).toBe(true);
  });

  it('refuses a state with an invented category', () => {
    const bad = { ...validDef, states: [{ id: 's', name: 'S', category: 'paused' }] };
    expect(workflowDefSchema.safeParse(bad).success).toBe(false);
  });

  it('refuses a version below 1', () => {
    expect(workflowDefSchema.safeParse({ ...validDef, version: 0 }).success).toBe(false);
  });

  /**
   * 4.56 — E6-20, planted defect: a workflow named `" "` and a state named
   * `" "` or `"\t"` are refused with ruling P15's sentence — the one
   * `workspace.created`, `project.created` and the ticket title already read.
   * Before the fix both were `z.string().min(1)`: through `POST /v1/events` a
   * workflow named `" "` committed and `GET workflows` listed it, and a state
   * named `" "` was a board column with no header. RED: `success: true` on all
   * three. The padded control keeps this a refusal, not a trim: `"  Basic  "`
   * is stored verbatim.
   */
  it('planted defect: a workflow or state name of only spaces names nothing', () => {
    const blankWorkflow = { ...validDef, name: ' ' };
    const blankState = { ...validDef, states: [{ id: 'todo', name: ' ', category: 'open' }] };
    const tabState = { ...validDef, states: [{ id: 'todo', name: '\t', category: 'open' }] };
    for (const [label, bad] of [['workflow', blankWorkflow], ['state', blankState], ['tab state', tabState]] as const) {
      const result = workflowDefSchema.safeParse(bad);
      expect(result.success, label).toBe(false);
      expect(JSON.stringify(result.error?.issues), label).toContain('a name of only spaces names nothing');
    }
    expect(workflowDefSchema.safeParse({ ...validDef, name: '  Basic  ' }).success).toBe(true);
  });
});

describe('workflowStateSchema — amendment 9', () => {
  it('carries the blocked flag through the parse instead of stripping it', () => {
    // .success alone cannot see this: a schema without the field parses the
    // same input just as happily and silently drops the flag, which is exactly
    // how the attention strip's "blocked" bucket would end up always empty.
    const parsed = workflowStateSchema.parse({
      id: 'blocked',
      name: 'Blocked',
      category: 'active',
      blocked: true,
    });
    expect(parsed).toEqual({ id: 'blocked', name: 'Blocked', category: 'active', blocked: true });
  });

  it('refuses a non-boolean blocked flag', () => {
    expect(
      workflowStateSchema.safeParse({ id: 'b', name: 'B', category: 'active', blocked: 'yes' })
        .success,
    ).toBe(false);
  });

  /**
   * 4.57 — starting-status design: `creatable` carries through the parse
   * instead of being stripped, exactly the `blocked` case above proves for
   * its own flag — and this is what makes the flag survive
   * `workflowDefinedPayloadSchema`'s non-strict parse at publish, since that
   * schema strips any key `workflowStateSchema` does not declare.
   */
  it('4.57 carries the creatable flag through the parse instead of stripping it', () => {
    const parsed = workflowStateSchema.parse({
      id: 'done',
      name: 'Done',
      category: 'terminal',
      creatable: false,
    });
    expect(parsed).toEqual({ id: 'done', name: 'Done', category: 'terminal', creatable: false });
  });

  it('refuses a non-boolean creatable flag', () => {
    expect(
      workflowStateSchema.safeParse({ id: 'b', name: 'B', category: 'active', creatable: 'no' })
        .success,
    ).toBe(false);
  });
});

/**
 * 4.57 — `isCreatableState` tested ALONE (the ONE HELPER, USED EVERYWHERE
 * design note): the reducer, the rule engine, the client precheck, board
 * columns and the New-ticket form all assert THROUGH this function rather
 * than re-deriving its four conditions, so a defect in any of them would show
 * up here first.
 */
describe('4.57 isCreatableState', () => {
  const wf: WorkflowDef = {
    id: 'wf_creatable',
    version: 1,
    name: 'Creatable',
    initialStateId: 'todo',
    states: [
      { id: 'todo', name: 'To do', category: 'open' },
      { id: 'doing', name: 'Doing', category: 'active' },
      { id: 'done', name: 'Done', category: 'terminal' },
      { id: 'archived', name: 'Archived', category: 'active', creatable: false },
    ],
    transitions: [],
  };

  it('accepts an ordinary open state whose creatable flag is absent', () => {
    expect(isCreatableState(wf, 'todo')).toBe(true);
  });

  it('refuses the universal Backlog state — a backlog ticket has no starting status', () => {
    expect(isCreatableState(wf, 'backlog')).toBe(false);
  });

  it('29.460 accepts a terminal state — a ticket may be born finished (owner ruling 2026-12-11); Backlog and creatable:false stay refused', () => {
    expect(isCreatableState(wf, 'done')).toBe(true);
    expect(isCreatableState(wf, 'backlog')).toBe(false);
    expect(isCreatableState(wf, 'archived')).toBe(false);
    // a terminal state whose author said no stays no
    expect(isCreatableState({ ...wf, states: [...wf.states, { id: 'shipped', name: 'Shipped', category: 'terminal', creatable: false }] }, 'shipped')).toBe(false);
  });

  it('refuses a state whose creatable flag is explicitly false', () => {
    expect(isCreatableState(wf, 'archived')).toBe(false);
  });

  it('refuses a state id the workflow does not declare', () => {
    expect(isCreatableState(wf, 'nonexistent')).toBe(false);
  });
});

/**
 * 29.461 — what stops a ticket being BORN finished: a Decision (its finish is the act of deciding) and a finish that
 * would carry authored rules from the initial state (a birth must not be a way round them). `null` = nothing stops it.
 */
describe('29.461 bornFinishedBlock', () => {
  const wf = (rules: WorkflowDef['transitions'][number]['rules'] = []): WorkflowDef => ({
    id: 'wf_born', version: 1, name: 'Born', initialStateId: 'todo',
    states: [
      { id: 'todo', name: 'To do', category: 'open' },
      { id: 'doing', name: 'Doing', category: 'active' },
      { id: 'done', name: 'Done', category: 'terminal' },
    ],
    transitions: [{ from: 'todo', to: 'done', rules }, { from: 'doing', to: 'done', rules: [{ kind: 'require-comment' }] }],
  });
  it('a plain ticket into a rule-free finish: nothing blocks it', () => {
    expect(bornFinishedBlock(wf(), 'done', 'task')).toBeNull();
  });
  it('a Decision is blocked, whatever the rules', () => {
    expect(bornFinishedBlock(wf(), 'done', 'decision')).toBe('decision');
  });
  it('a finish from the initial state that carries a rule is blocked; a rule on another edge is not asked', () => {
    expect(bornFinishedBlock(wf([{ kind: 'require-comment' }]), 'done', 'task')).toBe('rules');
    expect(bornFinishedBlock(wf(), 'done', 'task')).toBeNull();
  });
  it('a "from any state" edge carrying a rule blocks the same way', () => {
    const star: WorkflowDef = { ...wf(), transitions: [{ from: '*', to: 'done', rules: [{ kind: 'restrict-to', roles: ['admin'] }] }] };
    expect(bornFinishedBlock(star, 'done', 'task')).toBe('rules');
  });
  it('a non-terminal state is never blocked (this gate is about birth into a finished state)', () => {
    expect(bornFinishedBlock(wf([{ kind: 'require-comment' }]), 'doing', 'decision')).toBeNull();
  });
});

describe('ruleSchema', () => {
  it('accepts each member of the closed vocabulary', () => {
    const rules = [
      { kind: 'restrict-to', assignee: true, roles: ['admin'], userIds: ['user_a'] },
      { kind: 'require-comment' },
      { kind: 'require-evidence' },
      { kind: 'require-field', field: 'due_date' },
      { kind: 'require-different-user', thanActorOf: { to: 'review' } },
    ];
    for (const rule of rules) {
      expect(ruleSchema.safeParse(rule).success).toBe(true);
    }
  });

  it('refuses a kind outside the vocabulary — the vocabulary is closed', () => {
    expect(ruleSchema.safeParse({ kind: 'run-webhook', url: 'https://x' }).success).toBe(false);
  });

  it('refuses require-field without a field name', () => {
    expect(ruleSchema.safeParse({ kind: 'require-field' }).success).toBe(false);
  });
});

describe('workflowDefinedPayloadSchema', () => {
  it('accepts a definition with a stateMapping', () => {
    const payload = { ...validDef, version: 2, stateMapping: { doing: 'todo' } };
    expect(workflowDefinedPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it('accepts a definition without a stateMapping', () => {
    expect(workflowDefinedPayloadSchema.safeParse(validDef).success).toBe(true);
  });

  it('keeps the stateMapping in the parsed payload — it is what gets stored and served', () => {
    // The plain WorkflowDef schema also reports success on this input and
    // returns it without the mapping; only reading the output can tell the two
    // apart, and a dropped mapping is a ticket stranded at the next publish.
    const parsed = workflowDefinedPayloadSchema.parse({
      ...validDef,
      version: 2,
      stateMapping: { doing: 'todo' },
    });
    expect(parsed.stateMapping).toEqual({ doing: 'todo' });
    expect(hasStateMapping(parsed)).toBe(true);
    expect(hasStateMapping(workflowDefSchema.parse(validDef))).toBe(false);
  });
});

describe('ticketTransitionedPayloadSchema', () => {
  it('requires the target state', () => {
    expect(ticketTransitionedPayloadSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a move with comment and evidence', () => {
    const payload = { to: 'done', comment: { text: 'Shipped.' }, evidenceAttachmentId: 'att_1' };
    expect(ticketTransitionedPayloadSchema.safeParse(payload).success).toBe(true);
  });
});

/**
 * 4.38 — cited on the block: the version walk lives ONCE, in `@gisik-nokma/domain`. It follows mappings through every intermediate version rather than only the last, reports the id at the point the chain BROKE rather than the one it started from, and refuses a state the latest definition no longer has.
 */
describe('foldStateIdForward — the one version walk', () => {
  const v1 = workflowDefSchema.parse(validDef);
  const v2 = workflowDefinedPayloadSchema.parse({
    ...validDef,
    version: 2,
    states: [
      { id: 'todo', name: 'To do', category: 'open' },
      { id: 'done', name: 'Done', category: 'terminal' },
    ],
    transitions: [{ from: 'todo', to: 'done', rules: [] }],
    stateMapping: { doing: 'todo' },
  });
  const v3 = workflowDefinedPayloadSchema.parse({
    ...validDef,
    version: 3,
    states: [
      { id: 'queued', name: 'Queued', category: 'open' },
      { id: 'done', name: 'Done', category: 'terminal' },
    ],
    transitions: [{ from: 'queued', to: 'done', rules: [] }],
    stateMapping: { todo: 'queued' },
  });
  const chain = new Map([
    [1, v1],
    [2, v2],
  ]);
  const intermediate = (version: number): typeof v1 | null => chain.get(version) ?? null;

  it('leaves a state the later versions still have exactly where it is', () => {
    expect(foldStateIdForward('done', 1, v2, intermediate)).toEqual({ ok: true, stateId: 'done' });
  });

  it('follows one mapping', () => {
    expect(foldStateIdForward('doing', 1, v2, intermediate)).toEqual({ ok: true, stateId: 'todo' });
  });

  it('follows mappings through every intermediate version, not just the last', () => {
    // doing → todo (v2) → queued (v3): the intermediate hop is where a walk
    // that only consulted the newest definition would silently lose the ticket.
    expect(foldStateIdForward('doing', 1, v3, intermediate)).toEqual({ ok: true, stateId: 'queued' });
  });

  it('reports the id at the point the chain broke, not the one it started from', () => {
    const orphan = workflowDefinedPayloadSchema.parse({
      ...validDef,
      version: 3,
      states: [{ id: 'done', name: 'Done', category: 'terminal' }],
      transitions: [],
    });
    expect(foldStateIdForward('doing', 1, orphan, intermediate)).toEqual({
      ok: false,
      unmappedStateId: 'todo',
    });
  });

  it('a state the latest version no longer has is unmapped even with no versions to walk', () => {
    const dropped = workflowDefSchema.parse({
      ...validDef,
      states: [{ id: 'done', name: 'Done', category: 'terminal' }],
      transitions: [],
    });
    expect(foldStateIdForward('todo', 1, dropped, intermediate)).toEqual({
      ok: false,
      unmappedStateId: 'todo',
    });
  });

  it('stops at a version the caller cannot supply rather than skipping over it', () => {
    // intermediate() answers null for version 2 here. Skipping the gap and
    // carrying on would land this ticket in "queued" via v3's mapping — an
    // answer arrived at by never reading the version that may well have moved
    // it somewhere else first. A fold nobody can justify is not a fold.
    expect(foldStateIdForward('todo', 1, v3, () => null)).toEqual({
      ok: false,
      unmappedStateId: 'todo',
    });
  });
});

/**
 * 4.40 — cited on the block: `workflow.defined` is bound to entity kind `workflow` AT THE DOOR, so an envelope naming this type against any other kind is refused `entity-kind-mismatch` — the general type↔kind binding every entity-kind-declaring registration gets, layered beneath the engine’s own kind checks rather than replacing them.
 */
describe('workflow.defined registration', () => {
  function rawWorkflowDefined(): Record<string, unknown> {
    const workflowId = newUlid();
    return {
      id: newUlid(),
      workspaceId: newUlid(),
      entity: { kind: 'workflow', id: workflowId },
      type: 'workflow.defined',
      version: 1,
      payload: { ...validDef, id: workflowId },
      actorId: newUlid(),
      origin: 'web',
      clientTime: '2026-08-20T09:00:00.000Z',
    };
  }

  it('parseEvent accepts a workflow.defined envelope', () => {
    expect(parseEvent(rawWorkflowDefined()).ok).toBe(true);
  });

  it('planted defect: an unregistered workflow type is still refused', () => {
    // The positive case above passes just as well against a registry that
    // admits everything; this is the half that proves registration is what
    // opened the door.
    const result = parseEvent({ ...rawWorkflowDefined(), type: 'workflow.undefined' });
    expect(result).toMatchObject({ ok: false, code: 'unknown-event-type' });
  });

  it('planted defect: a workflow.defined payload missing its states is refused', () => {
    const raw = rawWorkflowDefined();
    const payload = { ...(raw['payload'] as Record<string, unknown>) };
    delete payload['states'];
    const result = parseEvent({ ...raw, payload });
    expect(result).toMatchObject({ ok: false, code: 'invalid-payload' });
  });
});
