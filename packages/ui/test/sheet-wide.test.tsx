// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Sheet } from '../src/index.js';

describe('29.255 the Sheet wide prop', () => {
  it('29.255 wide adds gn-sheet--wide and gn-sheet__body--wide; full adds its own; control: neither is set by default', () => {
    const { unmount } = render(<Sheet open title="Plain" onClose={() => undefined}>body</Sheet>);
    const plain = screen.getByRole('dialog', { name: 'Plain' });
    expect(plain.className).toBe('gn-sheet');
    expect(plain.querySelector('.gn-sheet__body')?.className).toBe('gn-sheet__body');
    unmount();
    const { unmount: again } = render(<Sheet open title="Wide" wide onClose={() => undefined}>body</Sheet>);
    const wide = screen.getByRole('dialog', { name: 'Wide' });
    expect(wide.className).toBe('gn-sheet gn-sheet--wide');
    expect(wide.querySelector('.gn-sheet__body')?.className).toBe('gn-sheet__body gn-sheet__body--wide');
    again();
    render(<Sheet open title="Both" wide full onClose={() => undefined}>body</Sheet>);
    const both = screen.getByRole('dialog', { name: 'Both' });
    expect(both.className).toBe('gn-sheet gn-sheet--full gn-sheet--wide');
    expect(both.querySelector('.gn-sheet__body')?.className).toBe('gn-sheet__body gn-sheet__body--full gn-sheet__body--wide');
  });
});
