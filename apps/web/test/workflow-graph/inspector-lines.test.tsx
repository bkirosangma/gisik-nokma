import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import { mountView } from './support.js';

const drawn = async (c: HTMLElement, n: number) => waitFor(() => expect(c.querySelectorAll('.gn-flow-node')).toHaveLength(n));
const panel = () => within(screen.getByRole('complementary', { name: 'Selected ticket' }));

describe('29.286 the inspector lists passes, names the alternate branch and says why a ticket was not taken', () => {
  it('29.286 a Decision lists its passes with the person and the time, in order, under Passes; a name nobody gives is left out; control: an ordinary ticket has no Passes', async () => {
    const names: Record<string, string> = { u1: 'Ama Rangsa' };
    const { container, update } = mountView(decisionRead(), { selected: 'D', nameOf: (id) => names[id] ?? null });
    await drawn(container, 8);
    const passes = within(panel().getByLabelText('Passes'));
    expect(passes.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Pass 1, Yes, chosen by Ama Rangsa, 25 Sep 11:40', 'Pass 2, No, chosen by Ama Rangsa, 2 Oct 16:05']);
    update({ selected: 'D', nameOf: () => null });
    expect(within(panel().getByLabelText('Passes')).getAllByRole('listitem')[0]).toHaveTextContent(/^Pass 1, Yes, 25 Sep 11:40$/);
    update({ selected: 'C' });
    expect(panel().queryByLabelText('Passes')).toBeNull();
  });

  it('29.286 a ticket closed Not taken says which pass and which Decision chose what; control: its neighbour on the taken branch says nothing of the kind', async () => {
    const { container, update } = mountView(decisionRead(), { selected: 'B' });
    await drawn(container, 8);
    expect(panel().getByText('Not taken, pass 2, via GN-162 Build the page in-house? (chose No)')).toBeInTheDocument();
    update({ selected: 'C' });
    expect(panel().queryByText(/^Not taken/)).toBeNull();
  });

  it('29.286 a ticket on exactly one branch names the other branch\'s first ticket and selects it on a press; a branch the viewer cannot see is not named', async () => {
    const read = decisionRead();
    read.nodes = read.nodes.map((n) =>
      n.id === 'B' ? { ...n, alternates: [{ viaDecisionId: 'D', outcome: 'No', firstTicketId: 'C' }, { viaDecisionId: 'D', outcome: 'Later', firstTicketId: 'hidden' }] } : n,
    );
    const onSelect = vi.fn();
    const { container } = mountView(read, { selected: 'B', onSelect });
    await drawn(container, 8);
    const rows = panel().getAllByRole('button', { name: /^Alternate of/ });
    expect(rows.map((r) => r.textContent)).toEqual(['Alternate of GN-165 Brief the agency, via GN-162 Build the page in-house? (No)']);
    await userEvent.click(rows[0]!);
    expect(onSelect).toHaveBeenCalledWith('C');
  });
});
