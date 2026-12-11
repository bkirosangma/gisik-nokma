// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import { TimelineBottomCard } from '../../src/timeline-graph/ticket-timeline-tab.js';
import { fakeActions } from '../workflow-graph/support.js';

const mount = (selected: string | null) =>
  render(<TimelineBottomCard read={decisionRead()} selected={selected} actions={fakeActions()} onSelect={vi.fn()} onOpen={vi.fn()} />);

describe('29.323 selecting a Timeline bar shows the inspector as a bottom card', () => {
  it('29.323 a selected bar shows the card with its key and title; control: nothing selected, or a bar outside the flow, shows none', () => {
    const on = mount('C');
    const card = screen.getByRole('complementary', { name: 'Selected ticket' });
    expect(card).toHaveAttribute('data-placement', 'card');
    expect(card).toHaveTextContent('GN-165');
    expect(card).toHaveTextContent('Brief the agency');
    on.unmount();
    mount(null);
    expect(screen.queryByRole('complementary')).toBeNull();
    mount('gone');
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});
