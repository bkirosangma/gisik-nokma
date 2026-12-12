import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceRef } from '@gisik-nokma/app-core';
import { HomeScopeBar } from '../src/home/home-scope-bar.js';
import { defaultScope, type HomeScope } from '../src/home/home-scope.js';

afterEach(() => cleanup());

const ws = (id: string, name: string, projects: { id: string; name: string; archived?: boolean }[]): WorkspaceRef =>
  ({ id, name, prefix: id.toUpperCase(), role: 'owner', archived: false, memberCount: 2, nameRestrictedProjectCount: 0, projects: projects.map((p) => ({ archived: false, ...p })) }) as unknown as WorkspaceRef;
const A = ws('ws_a', 'Kalita Tea', [{ id: 'p_a1', name: 'Harvest' }, { id: 'p_a2', name: 'Packing' }, { id: 'p_a3', name: 'Old', archived: true }]);
const B = ws('ws_b', 'Studio', [{ id: 'p_b1', name: 'Brand' }]);

function setup(scope: HomeScope, workspaces = [A, B]) {
  const onChange = vi.fn();
  render(<HomeScopeBar workspaces={workspaces} scope={scope} onChange={onChange} />);
  return onChange;
}

describe('29.335 the scope bar', () => {
  it('29.335 Start from is a labelled radio group, Me | Everyone, default Me; choosing Everyone emits start everyone', async () => {
    const onChange = setup(defaultScope('ws_a'));
    const group = screen.getByRole('radiogroup', { name: 'Start from' });
    expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Me', 'Everyone']);
    expect(screen.getByRole('radio', { name: 'Me' }).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(screen.getByRole('radio', { name: 'Everyone' }));
    expect(onChange).toHaveBeenCalledWith({ ...defaultScope('ws_a'), start: 'everyone' });
  });

  it('29.335 a multi-select opens, checks, and closes with Escape; that Escape is marked handled so the highlight listener skips it', async () => {
    setup(defaultScope('ws_a'));
    const button = screen.getByRole('button', { name: /Projects/ });
    expect(screen.queryByRole('group', { name: 'Projects' })).toBeNull();
    await userEvent.click(button);
    expect(screen.getByRole('group', { name: 'Projects' })).toBeTruthy();
    // Archived projects are not offered.
    expect(screen.queryByRole('checkbox', { name: /Old/ })).toBeNull();
    // A listener registered BEFORE the panel opened (the highlight's) sees the key AFTER the panel's own capture listener.
    let seen: boolean | null = null;
    const highlightLike = (e: KeyboardEvent): void => { seen = e.defaultPrevented; };
    window.addEventListener('keydown', highlightLike);
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    window.removeEventListener('keydown', highlightLike);
    expect(event.defaultPrevented).toBe(true);
    expect(seen).toBe(true);
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Projects' })).toBeNull());
    // control: with the panel closed an Escape is left alone
    const again = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(again);
    expect(again.defaultPrevented).toBe(false);
  });

  it('29.335 unchecking the last workspace is ignored (control: unchecking one of two works)', async () => {
    const onChange = setup({ ...defaultScope('ws_a'), workspaceIds: ['ws_a', 'ws_b'] });
    await userEvent.click(screen.getByRole('button', { name: /Workspaces/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Studio' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ workspaceIds: ['ws_a'] }));
    cleanup();
    const onLast = setup(defaultScope('ws_a'));
    await userEvent.click(screen.getByRole('button', { name: /Workspaces/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Kalita Tea' }));
    expect(onLast).not.toHaveBeenCalled();
  });

  it('29.335 choosing every project emits [] ("all projects"); control: one of two emits the list', async () => {
    const onChange = setup({ ...defaultScope('ws_a'), projectIds: ['p_a1'] });
    await userEvent.click(screen.getByRole('button', { name: /Projects/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Packing' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ projectIds: [] }));
    cleanup();
    const onOne = setup(defaultScope('ws_a'));
    await userEvent.click(screen.getByRole('button', { name: /Projects/ }));
    expect(screen.getByRole('checkbox', { name: 'Harvest' })).toHaveProperty('checked', true); // "all" shows every box checked
    await userEvent.click(screen.getByRole('checkbox', { name: 'Packing' }));
    expect(onOne).toHaveBeenLastCalledWith(expect.objectContaining({ projectIds: ['p_a1'] }));
  });

  it('29.335 changing the workspaces resets the projects', async () => {
    const onChange = setup({ ...defaultScope('ws_a'), projectIds: ['p_a1'] });
    await userEvent.click(screen.getByRole('button', { name: /Workspaces/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Studio' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ workspaceIds: ['ws_a', 'ws_b'], projectIds: [] }));
  });

  it('29.335 with two workspaces the project labels carry the workspace name (control: with one they do not)', async () => {
    setup({ ...defaultScope('ws_a'), workspaceIds: ['ws_a', 'ws_b'] });
    await userEvent.click(screen.getByRole('button', { name: /Projects/ }));
    expect(screen.getByRole('checkbox', { name: 'Kalita Tea / Harvest' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Studio / Brand' })).toBeTruthy();
    cleanup();
    setup(defaultScope('ws_a'));
    await userEvent.click(screen.getByRole('button', { name: /Projects/ }));
    expect(screen.getByRole('checkbox', { name: 'Harvest' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Kalita Tea \//})).toBeNull();
  });
});

describe('29.335 FIX 2: the multi-select returns focus and closes when focus leaves', () => {
  it('29.335 Escape hands focus back to the trigger button (not the body); aria-expanded and aria-controls name the panel and there is no aria-haspopup', async () => {
    setup(defaultScope('ws_a'));
    const button = screen.getByRole('button', { name: /Projects/ });
    expect(button.hasAttribute('aria-haspopup')).toBe(false);
    expect(button.hasAttribute('aria-controls')).toBe(false);
    await userEvent.click(button);
    const panel = screen.getByRole('group', { name: 'Projects' });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.id).not.toBe('');
    screen.getByRole('checkbox', { name: 'Harvest' }).focus();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Projects' })).toBeNull());
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('29.335 focus moving to something outside closes the panel; control: moving between its own rows keeps it open', async () => {
    setup(defaultScope('ws_a'));
    await userEvent.click(screen.getByRole('button', { name: /Projects/ }));
    const first = screen.getByRole('checkbox', { name: 'Harvest' });
    const second = screen.getByRole('checkbox', { name: 'Packing' });
    first.focus();
    fireEvent.blur(first, { relatedTarget: second });
    expect(screen.getByRole('group', { name: 'Projects' })).toBeTruthy();
    fireEvent.blur(first, { relatedTarget: null }); // a click on a checkbox the browser does not focus
    expect(screen.getByRole('group', { name: 'Projects' })).toBeTruthy();
    const outside = screen.getByRole('radio', { name: 'Me' });
    fireEvent.blur(second, { relatedTarget: outside });
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Projects' })).toBeNull());
  });
});
