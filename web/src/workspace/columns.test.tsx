import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { clampWidth, ColumnHandle, COLUMNS, defaultWidths, gridTemplate, MAX_COL, readWidths, STORAGE_KEY, useColumns } from './columns';

const store = (value: string | null) => ({ getItem: () => value });

describe('ledger column widths (owner finding 2, 2026-12-21)', () => {
  it('starts from the defaults and clamps a width between its minimum and the maximum', () => {
    expect(defaultWidths()).toEqual({ id: 140, req: 420, cmp: 230, tfs: 260 });
    expect(clampWidth('req', 10)).toBe(180);
    expect(clampWidth('req', 99999)).toBe(MAX_COL);
    expect(clampWidth('id', 123.4)).toBe(123);
  });
  it('reads saved widths, and falls back per column for anything unusable', () => {
    expect(readWidths(store(JSON.stringify({ id: 200, req: 500, cmp: 300, tfs: 400 })))).toEqual({ id: 200, req: 500, cmp: 300, tfs: 400 });
    expect(readWidths(store('not json'))).toEqual(defaultWidths());
    expect(readWidths(store(null))).toEqual(defaultWidths());
    expect(readWidths(store(JSON.stringify({ id: 'wide', req: 5, cmp: null, tfs: Infinity })))).toEqual({ id: 140, req: 180, cmp: 230, tfs: 260 });
    expect(readWidths({ getItem: () => { throw new Error('blocked'); } })).toEqual(defaultWidths());
  });
  it('writes the grid template: three fixed columns and a last one that takes the rest', () => {
    expect(gridTemplate({ id: 140, req: 420, cmp: 230, tfs: 260 })).toBe('140px 420px 230px minmax(260px, 1fr)');
  });

  it('keeps a changed width in the browser, and Reset gives the defaults back', () => {
    localStorage.removeItem(STORAGE_KEY);
    const { result, unmount } = renderHook(() => useColumns());
    expect(result.current.changed).toBe(false);
    act(() => result.current.set('req', 500));
    expect(result.current.w.req).toBe(500);
    expect(result.current.changed).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).req).toBe(500);
    unmount();
    expect(renderHook(() => useColumns()).result.current.w.req).toBe(500); // the next visit
    const again = renderHook(() => useColumns()).result;
    act(() => again.current.reset());
    expect(again.current.w).toEqual(defaultWidths());
    expect(again.current.changed).toBe(false);
    localStorage.removeItem(STORAGE_KEY);
  });
  it('resets one column on its own', () => {
    localStorage.removeItem(STORAGE_KEY);
    const { result } = renderHook(() => useColumns());
    act(() => { result.current.set('req', 500); result.current.set('cmp', 300); });
    act(() => result.current.reset('req'));
    expect(result.current.w).toMatchObject({ req: 420, cmp: 300 });
    localStorage.removeItem(STORAGE_KEY);
  });
  it('carries on when the browser refuses to store', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    const { result } = renderHook(() => useColumns());
    act(() => result.current.set('id', 200));
    expect(result.current.w.id).toBe(200);
    spy.mockRestore();
    localStorage.removeItem(STORAGE_KEY);
  });

  it('a column border is a named separator that moves by keyboard and resets', () => {
    localStorage.removeItem(STORAGE_KEY);
    const col = COLUMNS.find((c) => c.key === 'req')!;
    function Harness() {
      const cols = useColumns();
      return <><span data-testid="w">{cols.w.req}</span><ColumnHandle col={col} cols={cols} /></>;
    }
    render(<Harness />);
    const handle = screen.getByRole('separator', { name: 'Resize the Requirement column' });
    expect(handle.getAttribute('aria-valuenow')).toBe('420');
    expect(handle.getAttribute('aria-valuemin')).toBe('180');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(screen.getByTestId('w').textContent).toBe('436');
    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    expect(screen.getByTestId('w').textContent).toBe('388');
    for (let i = 0; i < 40; i++) fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    expect(screen.getByTestId('w').textContent).toBe('180');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(screen.getByTestId('w').textContent).toBe('420');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    fireEvent.doubleClick(handle);
    expect(screen.getByTestId('w').textContent).toBe('420');
    localStorage.removeItem(STORAGE_KEY);
  });
});
