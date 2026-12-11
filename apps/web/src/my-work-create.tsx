'use client';

import { useMemo } from 'react';
import { isCreatableState, type WorkflowDef } from '@gisik-nokma/domain';
import { Button } from '@gisik-nokma/ui';
import { CreateTicketFlow, memberLabel, useLiveQuery } from '@gisik-nokma/app-core';
import { NewTicketDescriptionSlot } from './new-ticket-description-slot.js';
import { peopleProps } from './people-props.js';
import { useAppServices, useSessionStatus } from './providers.js';

/** Where a My work board's "+ Create ticket" was clicked: the project, its workflow and the column's state. */
export type MyWorkCreateTarget = { workspaceId: string; projectId: string; workflowId: string; stateId: string };

/**
 * The New-ticket dialog opened from My work's board (spec R3, 2026-12-11). The page spans workspaces, so unlike the project
 * page it has no project of its own: this mounts for ONE target at a time and reads what that project's dialog needs (the
 * workspace's ticket types, its roster, the workflows' states, the project's tickets as parent candidates) by the same
 * reads the project page makes. It opens with the column's workflow and state selected and the signed-in person as the
 * assignee (`defaultAssigneeId`), changeable to another member or to nobody before creating; the project board keeps no
 * default.
 *
 * It renders nothing until the types, the roster and the workflows' states have answered, so the dialog never opens on a
 * roster that has not loaded and silently falls back to nobody, or on a state list that is still "Loading states…".
 */
export function MyWorkCreate({
  target,
  onClose,
  onCreated,
}: {
  target: MyWorkCreateTarget;
  onClose: () => void;
  /** The server committed this ticket; the page re-asks its reads and may open the ticket. */
  onCreated: (ticketId: string, workspaceId: string) => void;
}) {
  const { workspaceId, projectId, workflowId, stateId } = target;
  const { dataSource, cache, people } = useAppServices();
  const session = useSessionStatus();
  const currentUserId = session.kind === 'signed-in' ? session.user.id : '';

  const types = useLiveQuery(dataSource, workspaceId, `${workspaceId}:ticket-types`, () => dataSource.query.getTicketTypes(workspaceId), {
    cacheKey: `types:${workspaceId}`,
  });
  const members = useLiveQuery(dataSource, workspaceId, `${workspaceId}:members`, () => dataSource.query.getMembers(workspaceId), {
    cacheKey: `members:${workspaceId}`,
  });
  const tickets = useLiveQuery(dataSource, workspaceId, `${projectId}:my-work-create-parents`, () =>
    dataSource.query.getTickets(projectId, {}, 'flat'),
  );
  const workflowIds = useMemo(
    () => Array.from(new Set((types.data ?? []).map((type) => type.workflowId).filter((id) => id !== ''))).sort(),
    [types.data],
  );
  const defs = useLiveQuery(
    dataSource,
    workspaceId,
    `${workspaceId}:my-work-create-defs:${workflowIds.join(',')}`,
    async () => {
      const entries = await Promise.all(
        workflowIds.map(async (id): Promise<readonly [string, WorkflowDef | null]> => [id, await dataSource.query.getWorkflowDef(workspaceId, id)]),
      );
      const found = new Map<string, WorkflowDef>();
      for (const [id, def] of entries) if (def !== null) found.set(id, def);
      return found;
    },
    { cacheKey: `wf:types:${workflowIds.join(',')}` },
  );

  const workflowStates = (id: string) => {
    const def = defs.data?.get(id);
    if (def === undefined) return null;
    return {
      initialStateId: def.initialStateId,
      states: def.states.map((state) => ({ id: state.id, name: state.name, category: state.category, creatable: isCreatableState(def, state.id) })),
    };
  };

  const failure = types.error ?? null;
  if (failure !== null) {
    return (
      <p role="alert" className="gn-shell__refusal">
        <span className="gn-shell__refusal-what">The new-ticket form could not be opened. Close this and try again.</span>
        <span className="gn-shell__refusal-wire">{failure}</span>
        <Button onClick={onClose}>Close</Button>
      </p>
    );
  }
  // Types, roster and the workflows' states all answered: the dialog opens with its state, type and assignee already settled.
  if (types.data === null || (members.data === null && members.error === null) || defs.data === null) return null;

  return (
    <CreateTicketFlow
      {...peopleProps(people, workspaceId)}
      hideTrigger
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      dataSource={dataSource}
      cache={cache}
      workspaceId={workspaceId}
      projectId={projectId}
      currentUserId={currentUserId}
      typeOptions={types.data.map((type) => ({ id: type.id, name: type.name, rank: type.rank, workflowId: type.workflowId }))}
      parentCandidates={(tickets.data?.rows ?? []).map((row) => ({ id: row.ticketId, title: row.title }))}
      {...(tickets.data === null && tickets.error !== null ? { parentCandidatesUnavailable: tickets.error } : {})}
      editorSlot={NewTicketDescriptionSlot}
      assigneeCandidates={(members.data ?? []).map((member) => ({ id: member.id, name: memberLabel(member) }))}
      {...(members.error !== null ? { assigneeCandidatesUnavailable: members.error } : {})}
      workflowStates={workflowStates}
      initialSelection={{ workflowId, stateId }}
      {...(currentUserId === '' ? {} : { defaultAssigneeId: currentUserId })}
      onDraftSaved={() => onClose()}
      onCreated={(ticketId) => {
        onClose();
        onCreated(ticketId, workspaceId);
      }}
    />
  );
}
