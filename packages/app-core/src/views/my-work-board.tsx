import { useMemo, useState } from 'react';
import { Card, Chip } from '@gisik-nokma/ui';
import type { DataSource } from '../data-source.js';
import { formatDay } from '../provenance.js';
import type { AttentionItem, AttentionKind, BoardCard, BoardColumn, BoardGroup, WorkItem } from '../view-types.js';
import { ColumnCreateButton } from './column-create-button.js';
import { KIND_LABEL, KIND_TONE, severityOf } from './attention-strip.js';
import type { WorkspaceGroup } from './my-work-global.js';
import { usePhoneBoard } from './use-phone-board.js';
import { useLiveQuery } from './use-live-query.js';

/** What an empty column says on My work (the approved mockup's words). */
export const MY_WORK_BOARD_EMPTY_COPY = 'Nothing here.';

/** The create control's selection: the project's column the person clicked "+ Create ticket" in. */
export type MyWorkBoardCreate = { workspaceId: string; projectId: string; workflowId: string; stateId: string };

export type MyWorkBoardProps = {
  dataSource: DataSource;
  /**
   * THE TICKETS, already grouped: exactly the rows the list's "Assigned to me" section shows
   * (`groupByWorkspaceProject(myWork.assigned)`). The board draws nothing outside this set: a project's own board read
   * supplies the COLUMNS (its workflow's states, in order) and the card details, and every card is looked up in this set.
   */
  groups: WorkspaceGroup<WorkItem>[];
  /** The attention strip's rows, for the flag on a card (the strongest reason wins, as on the strip). */
  attention: readonly AttentionItem[];
  onOpenTicket: (ticketId: string) => void;
  /** Absent: no "+ Create ticket" is drawn anywhere. */
  onCreateTicket?: (selection: MyWorkBoardCreate) => void;
  projectHref: (workspaceId: string, projectId: string) => string;
  /** The IST day the shell hands in, so a day in this year prints without its year ("Due 18 Dec"). Absent keeps the year. */
  today?: string;
};

/**
 * At most this many project-board reads are in flight at once. A viewer with work in thirty projects would otherwise open
 * thirty full-board reads together, on every open and every stream refetch; the rest wait their turn (FIX 1, 2026-12-11).
 */
export const MY_WORK_BOARD_MAX_READS = 4;
let boardReadsInFlight = 0;
const boardReadQueue: Array<() => void> = [];
async function boundedBoardRead<T>(read: () => Promise<T>): Promise<T> {
  if (boardReadsInFlight >= MY_WORK_BOARD_MAX_READS) await new Promise<void>((resolve) => boardReadQueue.push(resolve));
  else boardReadsInFlight += 1;
  try {
    return await read();
  } finally {
    const next = boardReadQueue.shift();
    if (next === undefined) boardReadsInFlight -= 1;
    else next();
  }
}

const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

/** The strongest attention kind per ticket id, keyed by workspace and ticket so two workspaces never share a flag. */
function flagsOf(attention: readonly AttentionItem[]): Map<string, AttentionKind> {
  const flags = new Map<string, AttentionKind>();
  for (const item of attention) {
    const key = `${item.workspaceId}:${item.ticketId}`;
    const held = flags.get(key);
    if (held === undefined || severityOf(item.kind) < severityOf(held)) flags.set(key, item.kind);
  }
  return flags;
}

/**
 * My work as a board (spec R3, 2026-12-11; the owner-approved mockup): one band per workspace, one block per project,
 * that project's workflow states as columns.
 *
 * - **Which tickets:** `groups` only (the list's own set). A column is the project's own state, a card is one of the
 *   viewer's tickets found in it. A project's board read is `getBoard`, the viewer-scoped read the project page uses; no
 *   new read is added. A card is placed by the column its board card sits in, else by its `stateId` in the first
 *   workflow that has that state, so a ticket the board read hides (an epic) still appears where the list shows it.
 * - **Create:** the shared `ColumnCreateButton` (task B), so a column that cannot take a ticket (Backlog, `creatable:
 *   false`) draws none.
 * - **Phone:** per project, the states as tabs ("Doing · 1") and the chosen state's cards, with the + at the end.
 */
export function MyWorkBoard({ dataSource, groups, attention, onOpenTicket, onCreateTicket, projectHref, today }: MyWorkBoardProps) {
  const flags = useMemo(() => flagsOf(attention), [attention]);
  return (
    <div className="gn-my-board">
      {groups.map((workspace) => {
        const tickets = workspace.projects.reduce((sum, project) => sum + project.items.length, 0);
        return (
          <section
            key={workspace.workspaceId}
            role="region"
            aria-label={`${workspace.workspaceName} workspace`}
            className="gn-my-board__workspace"
          >
            <header className="gn-my-board__workspace-header">
              <div className="gn-my-board__workspace-title">
                <span className="gn-my-board__kicker">Workspace</span>
                <h3 className="gn-my-board__workspace-name">{workspace.workspaceName}</h3>
              </div>
              <span className="gn-my-board__counts">
                {`${plural(workspace.projects.length, 'project')}, ${plural(tickets, 'ticket')}`}
              </span>
            </header>
            <div className="gn-my-board__projects">
              {workspace.projects.map((project) => (
                <ProjectBlock
                  key={project.projectId}
                  dataSource={dataSource}
                  workspaceId={workspace.workspaceId}
                  projectId={project.projectId}
                  projectName={project.projectName}
                  items={project.items}
                  flags={flags}
                  onOpenTicket={onOpenTicket}
                  onCreateTicket={onCreateTicket}
                  today={today}
                  href={projectHref(workspace.workspaceId, project.projectId)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

type PlacedColumn = { column: BoardColumn; items: WorkItem[] };
type PlacedGroup = { group: BoardGroup; columns: PlacedColumn[] };

/** Places each of the viewer's items into one workflow group's column; groups holding none of them are dropped. */
function place(groups: readonly BoardGroup[], items: readonly WorkItem[]): PlacedGroup[] {
  const byTicket = new Map<string, { group: number; state: string }>();
  groups.forEach((group, g) => {
    for (const column of group.columns) for (const card of column.cards) byTicket.set(card.ticketId, { group: g, state: column.stateId });
  });
  const placed = groups.map((group) => ({ group, columns: group.columns.map((column): PlacedColumn => ({ column, items: [] })) }));
  for (const item of items) {
    const found = byTicket.get(item.ticketId);
    const g = found?.group ?? groups.findIndex((group) => group.columns.some((column) => column.stateId === item.stateId));
    if (g < 0) continue;
    const target = placed[g]?.columns.find((entry) => entry.column.stateId === (found?.state ?? item.stateId));
    target?.items.push(item);
  }
  return placed.filter((entry) => entry.columns.some((column) => column.items.length > 0));
}

function ProjectBlock({
  dataSource,
  workspaceId,
  projectId,
  projectName,
  items,
  flags,
  onOpenTicket,
  onCreateTicket,
  today,
  href,
}: {
  dataSource: DataSource;
  workspaceId: string;
  projectId: string;
  projectName: string;
  items: WorkItem[];
  flags: Map<string, AttentionKind>;
  onOpenTicket: (ticketId: string) => void;
  onCreateTicket: ((selection: MyWorkBoardCreate) => void) | undefined;
  today: string | undefined;
  href: string;
}) {
  // `board:<projectId>` is the project board's own cache key (`useBoard`): a second render, or the project page, reuses the answer.
  const board = useLiveQuery(dataSource, workspaceId, `${projectId}:my-work-board`, () => boundedBoardRead(() => dataSource.query.getBoard(projectId)), {
    cacheKey: `board:${projectId}`,
  });
  const placed = useMemo(() => (board.data === null ? null : place(board.data.groups, items)), [board.data, items]);
  const cardOf = useMemo(() => {
    const cards = new Map<string, BoardCard>();
    for (const group of board.data?.groups ?? []) for (const column of group.columns) for (const card of column.cards) cards.set(card.ticketId, card);
    return cards;
  }, [board.data]);
  return (
    <div className="gn-my-board__project" role="group" aria-label={`${projectName} project`}>
      <div className="gn-my-board__project-header">
        <span className="gn-my-board__kicker">Project</span>
        <a className="gn-my-board__project-name" href={href}>
          {projectName}
        </a>
        {placed?.map(({ group }) => (
          <span key={group.workflowId} className="gn-my-board__workflow">{`Workflow: ${group.workflowName}`}</span>
        ))}
        <a className="gn-my-board__open" href={href}>
          Open project board →
        </a>
      </div>
      {board.error !== null ? (
        // The product's read-refusal wording (`shellRefusalCopy`); the wire string is not shown.
        <p role="status" className="gn-shell__refusal">
          <span className="gn-shell__refusal-what">{`${projectName} could not be loaded. Reload to try again.`}</span>
        </p>
      ) : placed === null ? (
        <p role="status" className="gn-my-work__empty">Loading this project's columns…</p>
      ) : (
        placed.map(({ group, columns }) => (
          <Columns
            key={group.workflowId}
            workspaceId={workspaceId}
            projectId={projectId}
            workflowId={group.workflowId}
            columns={columns}
            cardOf={cardOf}
            flags={flags}
            onOpenTicket={onOpenTicket}
            onCreateTicket={onCreateTicket}
            today={today}
          />
        ))
      )}
    </div>
  );
}

function Columns({
  workspaceId,
  projectId,
  workflowId,
  columns,
  cardOf,
  flags,
  onOpenTicket,
  onCreateTicket,
  today,
}: {
  workspaceId: string;
  projectId: string;
  workflowId: string;
  columns: PlacedColumn[];
  cardOf: Map<string, BoardCard>;
  flags: Map<string, AttentionKind>;
  onOpenTicket: (ticketId: string) => void;
  onCreateTicket: ((selection: MyWorkBoardCreate) => void) | undefined;
  today: string | undefined;
}) {
  const phone = usePhoneBoard();
  const firstWithCards = columns.find((entry) => entry.items.length > 0)?.column.stateId ?? columns[0]?.column.stateId;
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const chosen = columns.some((entry) => entry.column.stateId === picked) ? picked : firstWithCards;

  const body = (entry: PlacedColumn) => (
    <>
      {entry.items.length === 0 ? (
        <p className="gn-my-board__empty">{MY_WORK_BOARD_EMPTY_COPY}</p>
      ) : (
        <ul className="gn-board__cards">
          {entry.items.map((item) => (
            <li key={item.ticketId}>
              <BoardItem item={item} card={cardOf.get(item.ticketId)} flag={flags.get(`${workspaceId}:${item.ticketId}`)} today={today} onOpenTicket={onOpenTicket} />
            </li>
          ))}
        </ul>
      )}
      <ColumnCreateButton
        stateName={entry.column.name}
        creatable={entry.column.creatable}
        onCreate={
          onCreateTicket === undefined
            ? undefined
            : () => onCreateTicket({ workspaceId, projectId, workflowId, stateId: entry.column.stateId })
        }
      />
    </>
  );

  if (phone) {
    const current = columns.find((entry) => entry.column.stateId === chosen);
    return (
      <div className="gn-my-board__phone">
        <div role="tablist" aria-label="States" className="gn-my-board__tabs">
          {columns.map((entry) => (
            <button
              key={entry.column.stateId}
              type="button"
              role="tab"
              id={`my-board-tab-${projectId}-${workflowId}-${entry.column.stateId}`}
              aria-selected={entry.column.stateId === chosen}
              className="gn-my-board__tab"
              onClick={() => setPicked(entry.column.stateId)}
            >
              {entry.column.name} <span className="gn-my-board__tab-count">{entry.items.length}</span>
            </button>
          ))}
        </div>
        {current === undefined ? null : (
          <div
            role="tabpanel"
            aria-labelledby={`my-board-tab-${projectId}-${workflowId}-${current.column.stateId}`}
            className="gn-my-board__panel"
          >
            {body(current)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="gn-my-board__columns" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
      {columns.map((entry) => (
        <section key={entry.column.stateId} aria-label={entry.column.name} className="gn-board__column gn-my-board__column">
          <div className="gn-board__column-header">
            <Chip tone={entry.column.blocked ? 'waiting' : entry.column.category}>{entry.column.name}</Chip>
            <span className="gn-board__count">{entry.items.length}</span>
          </div>
          {body(entry)}
        </section>
      ))}
    </div>
  );
}

function BoardItem({
  item,
  card,
  flag,
  today,
  onOpenTicket,
}: {
  item: WorkItem;
  card: BoardCard | undefined;
  flag: AttentionKind | undefined;
  today: string | undefined;
  onOpenTicket: (ticketId: string) => void;
}) {
  const due = item.dueDate !== null ? `Due ${formatDay(item.dueDate.date, today)}` : null;
  const started = due === null && item.stateCategory === 'active' ? `Started ${formatDay(item.stateProvenance.serverTime, today)}` : null;
  const when = due ?? started;
  return (
    <Card className="gn-my-board__card">
      {card?.key != null ? <span className="gn-my-board__key">{card.key}</span> : null}
      <button type="button" className="gn-my-work__title" onClick={() => onOpenTicket(item.ticketId)}>
        {item.title}
      </button>
      {when === null ? null : <span className="gn-my-board__when">{when}</span>}
      {flag === undefined ? null : <Chip tone={KIND_TONE[flag]}>{KIND_LABEL[flag]}</Chip>}
    </Card>
  );
}
