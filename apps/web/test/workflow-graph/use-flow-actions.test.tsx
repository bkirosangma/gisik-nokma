// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import { Providers } from '../../src/providers.js';
import { useFlowActions } from '../../src/workflow-graph/use-flow-actions.js';
import { stubServices } from '../helpers/stub-services.js';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({ workspaceId: 'w1' }),
  usePathname: () => '/w/w1',
  useSearchParams: () => new URLSearchParams(),
}));

let session: { user: { id: string; name: string } } | null = null;
vi.mock('../../src/auth-client.js', () => ({
  authClient: {
    useSession: () => ({ data: session, isPending: false }),
    signOut: async () => ({ data: {}, error: null }),
  },
}));

const PLAN = { moves: [], hiddenMoves: false, started: [], blocked: null };

describe('29.283 the Decide actions are part of every write the view can make', () => {
  it('29.283 signed in, previewDecide and decide reach the data source with the workspace; signed out, both answer "Sign in again to make changes." and send nothing', async () => {
    const previewDecide = vi.fn(async () => ({ ok: true as const, plan: PLAN }));
    const decide = vi.fn(async () => ({ ok: true as const, filed: ['ticket.decided'], pass: 1, revised: null }));
    const services = stubServices({ previewDecide, decide });
    const read = decisionRead();

    session = { user: { id: 'u1', name: 'Ama' } };
    const signedIn = renderHook(() => useFlowActions(read, 'w1'), {
      wrapper: ({ children }: { children: ReactNode }) => <Providers services={services}>{children}</Providers>,
    });
    expect(await signedIn.result.current.previewDecide('D', 'Yes')).toEqual({ ok: true, plan: PLAN });
    expect(await signedIn.result.current.decide('D', 'Yes', [])).toEqual({ ok: true });
    expect(previewDecide).toHaveBeenCalledWith('w1', 'D', { outcome: 'Yes', from: 'No' });
    expect(decide).toHaveBeenCalledWith('w1', 'D', { outcome: 'Yes', from: 'No' });

    previewDecide.mockClear();
    decide.mockClear();
    session = null;
    const signedOut = renderHook(() => useFlowActions(read, 'w1'), { wrapper: ({ children }: { children: ReactNode }) => <Providers services={services}>{children}</Providers> });
    expect(await signedOut.result.current.previewDecide('D', 'Yes')).toEqual({ ok: false, message: 'Sign in again to make changes.' });
    expect(await signedOut.result.current.decide('D', 'Yes', [])).toEqual({ ok: false, message: 'Sign in again to make changes.' });
    expect(previewDecide).not.toHaveBeenCalled();
    expect(decide).not.toHaveBeenCalled();
  });
});
