// The prototype harness bar: states and theme for review. Not part of the product.
import type { ThemeChoice } from './useTheme';

export type RunState = 'complete' | 'incomplete' | 'loading' | 'error';

export function MockBar({ name, state, setState, theme, setTheme }: { name: string; state: RunState; setState: (s: RunState) => void; theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  return (
    <div className="mock" role="region" aria-label="Prototype controls">
      <strong>{name}, a prototype, not the product.</strong>
      <span>Example data only, generated: 2,000 rows through the real comparison core.</span>
      <label htmlFor="m-state">
        State{' '}
        <select id="m-state" value={state} onChange={(e) => setState(e.target.value as RunState)}>
          <option value="complete">Complete run</option>
          <option value="incomplete">Incomplete run</option>
          <option value="loading">Reading TFS items</option>
          <option value="error">Query could not be read</option>
        </select>
      </label>
      <label htmlFor="m-theme">
        Theme{' '}
        <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}>
          <option value="">Follow system</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <span>Keys: arrows or j/k move, / search, Enter opens details, Esc goes back.</span>
    </div>
  );
}
