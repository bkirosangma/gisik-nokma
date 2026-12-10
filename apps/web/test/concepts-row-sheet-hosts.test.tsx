import type { ComponentType } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TicketRead, WorkspaceRef } from '@gisik-nokma/app-core';
import { createClientStateCache } from '@gisik-nokma/app-core';
import type { ConceptSummary, NoteDetail, TicketState, WorkflowDef } from '@gisik-nokma/domain';
import { Providers, type AppServices } from '../src/providers.js';
import { clearMyWorkspacesCache } from '../src/use-my-workspaces.js';
import { clearWorkspaceNameCache } from '../src/use-workspace-name.js';
import { stubServices } from './helpers/stub-services.js';

/*
 * Knowledge Graph spec D §3.3 ("Guests: read only") on the ticket sheet's Concepts row, AT EACH WEB HOST: cases
 * 27.715 (the project page), 27.716 (My Work) and 27.717 (the note page's sheet). Every host mounts an editor for
 * every viewer, so the sheet's old `readOnly={editorSlot === undefined}` was never true on the web and a guest was
 * offered a Remove the ingest door refuses. The role is the host's (`mayChangeConcepts`, `workspace-viewer.ts`), so
 * each host's bind gets its own leg: a guest sees the pills and no Remove, and in the same `it()` a member has one.
 *
 * The guest leg asserts only after the role read has landed (the sheet's workspace crumb is drawn from the same
 * `getMyWorkspaces` rows), because the row is read only until the role is known: asserting earlier would pass on
 * a host whose bind ignores the role. The harnesses are `sheet-delete.test.tsx`'s (project page),
 * `my-work-sheet-in-place.test.tsx`'s (My Work) and `notes-ticket-sheet.test.tsx`'s (note page); the editor and the
 * canvas are mocked out as `concepts-row-note.test.tsx` does, since neither is this file's subject.
 */
const WS = '01J9WORKSPACE0000000000000';
const PROJECT = '01J9PROJECT000000000000000';
const TICKET = '01J9TICKET00000000000000000';
const NOTE = '01J9NOTECOLDROOM000000000000';
const USER = '01J9USER000000000000000000';
const WS_NAME = 'Garo Hills Logistics';
const TITLE = 'File the GST return';
const CP: ConceptSummary = { id: '01J9CONCEPTCOLDCHAIN000000', name: 'Cold chain', summary: '', itemCount: 3, createdBy: USER, origin: 'web' };

const nav = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  pathname: '/',
  search: new URLSearchParams(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => nav.params,
  usePathname: () => nav.pathname,
  useSearchParams: () => nav.search,
}));
vi.mock('next/dynamic', async () => {
  const { createElement, lazy, Suspense } = await import('react');
  return {
    default: (load: () => Promise<ComponentType<object>>) => {
      const Lazy = lazy(() => load().then((component) => ({ default: component })));
      return (props: object) => createElement(Suspense, { fallback: null }, createElement(Lazy, props));
    },
  };
});
vi.mock('@gisik-nokma/knowledge-graph', () => ({ KnowledgeGraph: () => <div data-testid="kg-view" /> }));
vi.mock('@gisik-nokma/editor', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@gisik-nokma/editor')>()),
  TicketEditorSlot: () => null,
}));
vi.mock('../src/auth-client.js', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: USER, name: 'Anselma Marak' } }, isPending: false }),
    signOut: async () => ({ data: {}, error: null }),
  },
}));

import ProjectPage from '../app/w/[workspaceId]/p/[projectId]/page.js';
import MyWorkPage from '../app/my-work/page.js';
import { NoteDocument } from '../src/notes/note-document.js';

const WF: WorkflowDef = {
  id: 'wf-errand',
  version: 1,
  name: 'Errand',
  initialStateId: 'todo',
  states: [
    { id: 'todo', name: 'To do', category: 'open' },
    { id: 'done', name: 'Done', category: 'terminal' },
  ],
  transitions: [{ from: 'todo', to: 'done', rules: [] }],
};
const CLAIM = { actorId: USER, actorName: 'Anselma Marak', clientTime: '2026-10-06T07:00:00.000Z', serverTime: '2026-10-06T07:00:01.000Z', cause: null };

function ticketRead(): TicketRead {
  const ticket: TicketState = {
    kind: 'ticket',
    id: TICKET,
    workspaceId: WS,
    projectId: PROJECT,
    typeId: 'task',
    parentId: null,
    workflowId: WF.id,
    workflowVersion: WF.version,
    stateId: 'todo',
    stateCategory: 'open',
    assigneeId: null,
    collaboratorIds: [],
    fields: { title: { value: TITLE, actorId: USER, clientTime: CLAIM.clientTime, serverTime: CLAIM.serverTime } },
    transitions: [],
    closed: null,
    rank: null,
    reopenedAt: null,
    deleted: null,
  };
  return { ticket, title: TITLE, stateProvenance: CLAIM, assignedProvenance: null, visibility: null, parent: null, rollup: null, key: null, epic: null };
}

function workspaceRef(role: string): WorkspaceRef {
  return {
    id: WS,
    name: WS_NAME,
    // `mapWorkspaceRefs` refuses a row without the two prefixes (sheet-delete.test.tsx says so at length).
    prefix: 'GH',
    role,
    archived: false,
    memberCount: 2,
    nameRestrictedProjectCount: 0,
    projects: [{ id: PROJECT, name: 'Errand tracking', prefix: 'ET', archived: false, ticketCount: 1, blockedCount: 0 }],
  } as WorkspaceRef;
}

const NOTE_DETAIL: NoteDetail = {
  noteId: NOTE,
  workspaceId: WS,
  homeProjectId: PROJECT,
  authorId: USER,
  title: 'Compressor log',
  scope: { mode: 'private' },
  attachedTickets: [{ ticketId: TICKET, projectId: PROJECT, key: 'ET-1', title: TITLE }],
  deleted: false,
  createdAt: '2026-10-06T06:00:00.000Z',
  updatedAt: '2026-10-06T06:00:00.000Z',
  body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Compressor stopped' }] }] },
  schemaVersion: 2,
} as NoteDetail;

function services(role: string): AppServices {
  const ws = workspaceRef(role);
  const s = stubServices(
    {
      getMyWorkspaces: async () => [ws],
      getTicket: async () => ticketRead(),
      getTicketAttachments: async () => [],
      getWorkflowDef: async () => WF,
      getTicketHistory: async () => [],
      getTicketComments: async () => [],
      getMembers: async () => [{ id: USER, name: 'Anselma Marak', role: role === 'guest' ? 'guest' : 'member' }],
      getTickets: async () => ({ projectId: PROJECT, rows: [] }),
      getMyWork: async () => ({ assigned: [], inTransit: [], contested: [], shared: [] }),
      getAttention: async () => [],
      getNote: async (_ws: string, id: string) => (id === NOTE ? NOTE_DETAIL : null),
      getNotes: async () => [],
      getNoteComments: async () => [],
      getDeletedNotes: async () => [],
      getActorNames: async () => [],
      // Only the TICKET is in a concept, so the one row on screen is the sheet's (the note's own row draws nothing).
      getItemConcepts: async (_ws: string, item: { kind: string }) => (item.kind === 'ticket' ? [CP] : []),
    },
    { ticketLocation: { locate: async (workspaceId: string) => ({ workspaceId, projectId: PROJECT }) } },
  );
  // A REAL cache: the sheet's transition precheck reads it (sheet-delete.test.tsx).
  s.cache = createClientStateCache();
  return s;
}

type Host = 'project' | 'my-work' | 'note';
function mount(host: Host, role: string): void {
  const s = services(role);
  if (host === 'project') {
    nav.params = { workspaceId: WS, projectId: PROJECT };
    nav.pathname = `/w/${WS}/p/${PROJECT}`;
    nav.search = new URLSearchParams({ ticket: TICKET });
    render(
      <Providers services={s}>
        <ProjectPage />
      </Providers>,
    );
  } else if (host === 'my-work') {
    nav.params = {};
    nav.pathname = '/my-work';
    nav.search = new URLSearchParams({ ticket: TICKET, ws: WS });
    render(
      <Providers services={s}>
        <MyWorkPage />
      </Providers>,
    );
  } else {
    nav.params = {};
    nav.pathname = `/notes/${NOTE}`;
    nav.search = new URLSearchParams({ ticket: TICKET });
    render(
      <Providers services={s}>
        <NoteDocument noteId={NOTE} workspaces={[workspaceRef(role)]} />
      </Providers>,
    );
  }
}

const removeButtons = (row: HTMLElement) => within(row).queryAllByRole('button', { name: /^Remove from concept/ });

/** The sheet's Concepts row, once the sheet and its role read have both landed. */
async function sheetRow(): Promise<HTMLElement> {
  const sheet = await screen.findByRole('dialog');
  // The role read has answered: the crumb is drawn from the same workspaces rows the role comes from.
  await within(sheet).findByRole('link', { name: WS_NAME });
  await waitFor(() => expect(sheet.querySelector('.gn-concepts-row')).not.toBeNull());
  return sheet.querySelector<HTMLElement>('.gn-concepts-row')!;
}

beforeEach(() => {
  clearMyWorkspacesCache();
  clearWorkspaceNameCache();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each([
  ['27.715', 'project', 'the project page'],
  ['27.716', 'my-work', 'My Work'],
  ['27.717', 'note', 'the note page'],
] as const)('%s the ticket sheet on %s reads the viewer\'s workspace role for its Concepts row', (id, host, where) => {
  it(`${id} on ${where}, a guest sees the ticket's concepts with no remove button; CONTROL: a member has one`, async () => {
    mount(host, 'guest');
    const guestRow = await sheetRow();
    expect(within(guestRow).getByText(CP.name)).toBeInTheDocument(); // the haystack holds its subject
    expect(removeButtons(guestRow)).toHaveLength(0);
    cleanup();
    clearMyWorkspacesCache();
    clearWorkspaceNameCache();
    mount(host, 'member');
    const memberRow = await sheetRow();
    await waitFor(() => expect(removeButtons(memberRow)).toHaveLength(1));
    expect(within(memberRow).getByRole('button', { name: `Remove from concept ${CP.name}` })).toBeInTheDocument();
  });
});
