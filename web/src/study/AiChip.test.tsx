import { render, screen } from '@testing-library/react';
import { AiContext, type AiControls } from './aiContext';
import { AiChip } from './AiChip';

const show = (over: Partial<AiControls>) => render(<AiContext.Provider value={{ available: true, state: 'ok', model: 'fixture-good', reading: false, openSettings: () => {}, ...over }}><AiChip /></AiContext.Provider>);

describe('AiChip tooltip (2026-12-22)', () => {
  it('says what AI does here, whatever the state, so the chip is not a bare label', () => {
    for (const state of ['ok', 'none', 'problem', 'checking'] as const) {
      const { unmount } = show({ state });
      expect(screen.getByRole('tooltip', { hidden: true }).textContent).toContain('reads new file layouts');
      unmount();
    }
  });
  it('still names its state and the action in its own name', () => {
    show({ state: 'none' });
    expect(screen.getByRole('button', { name: 'AI: not set up. Open AI settings' })).toBeTruthy();
  });
  it('is not shown where the server has no AI', () => {
    const { container } = show({ available: false });
    expect(container.textContent).toBe('');
  });
});
