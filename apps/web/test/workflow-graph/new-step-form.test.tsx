// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import { NewStepForm } from '../../src/workflow-graph/new-step-form.js';

const read = decisionRead();
const node = (id: string) => read.nodes.find((n) => n.id === id)!;
const dialog = () => within(screen.getByRole('dialog'));

describe('29.268 the New draft form', () => {
  it('29.268 it is titled for its source, asks Title, Type, Estimate (days) with the helper, Start and Due, and sends a valid form once; control: a task source does not ask for an outcome label', async () => {
    const onSubmit = vi.fn(async () => ({ ok: true as const }));
    const onCancel = vi.fn();
    render(<NewStepForm read={read} source={node('C')} onSubmit={onSubmit} onCancel={onCancel} />);
    expect(screen.getByRole('dialog', { name: 'New draft after GN-165' })).toBeInTheDocument();
    expect(dialog().queryByLabelText('Outcome label')).toBeNull();
    expect(dialog().getByText('Starts when GN-165 is done, unless you give it dates.')).toBeInTheDocument();
    expect(dialog().getByRole('radio', { name: 'Task' })).toBeChecked();
    expect(dialog().getByRole('radio', { name: 'Decision' })).not.toBeChecked();
    await userEvent.type(dialog().getByLabelText('Title'), 'Book a follow-up call');
    await userEvent.type(dialog().getByLabelText('Estimate (days)'), '3');
    await userEvent.click(dialog().getByRole('radio', { name: 'Decision' }));
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ title: 'Book a follow-up call', kind: 'decision', estimate: 3, start: null, due: null, label: null });
    await waitFor(() => expect(onCancel).toHaveBeenCalledTimes(1));
  });

  it('29.268 a Decision source asks the outcome label first and refuses a blank or repeated one before anything is sent; control: a new name goes through with the label', async () => {
    const onSubmit = vi.fn(async () => ({ ok: true as const }));
    render(<NewStepForm read={read} source={node('D')} onSubmit={onSubmit} onCancel={vi.fn()} />);
    const inputs = dialog().getAllByRole('textbox');
    expect(inputs[0]).toBe(dialog().getByLabelText('Outcome label'));
    await userEvent.type(dialog().getByLabelText('Title'), 'Escalate');
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }));
    expect(dialog().getByText('Give this branch a name, such as Yes or No.')).toBeInTheDocument();
    await userEvent.type(dialog().getByLabelText('Outcome label'), ' no ');
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }));
    expect(dialog().getByText('Another branch of this decision already has that name.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.clear(dialog().getByLabelText('Outcome label'));
    await userEvent.type(dialog().getByLabelText('Outcome label'), 'Need more info');
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ label: 'Need more info', title: 'Escalate' }));
  });

  it('29.268 a blank title and a bad estimate are refused in place; a server refusal keeps the form open with its reason and the typed values; Cancel closes without sending', async () => {
    const onSubmit = vi.fn(async () => ({ ok: false as const, message: 'A task cannot sit under a task.' }));
    const onCancel = vi.fn();
    render(<NewStepForm read={read} source={node('C')} onSubmit={onSubmit} onCancel={onCancel} />);
    await userEvent.type(dialog().getByLabelText('Estimate (days)'), '0');
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }));
    expect(dialog().getByText('Give the step a title.')).toBeInTheDocument();
    expect(dialog().getByText('Use a number of days from 1 to 365.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.clear(dialog().getByLabelText('Estimate (days)'));
    await userEvent.type(dialog().getByLabelText('Title'), 'Hello');
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }));
    expect(await dialog().findByRole('alert')).toHaveTextContent('A task cannot sit under a task.');
    expect(onCancel).not.toHaveBeenCalled();
    expect(dialog().getByLabelText('Title')).toHaveValue('Hello');
    await userEvent.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('29.268 a second press while the first is in flight sends nothing more', async () => {
    let release: (() => void) | undefined;
    const onSubmit = vi.fn(() => new Promise<{ ok: true }>((resolve) => { release = () => resolve({ ok: true }); }));
    render(<NewStepForm read={read} source={node('C')} onSubmit={onSubmit} onCancel={vi.fn()} />);
    await userEvent.type(dialog().getByLabelText('Title'), 'Once');
    const create = dialog().getByRole('button', { name: 'Create draft' });
    await userEvent.click(create);
    await userEvent.click(create);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(create).toBeDisabled();
    // the disabled button stops a click but not the form's own submit event: only the in-flight guard does
    fireEvent.submit(dialog().getByLabelText('Title').closest('form')!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    release?.();
  });
});
