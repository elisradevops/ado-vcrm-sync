import { act, fireEvent, render, screen } from '@testing-library/react';
import type { CellReading, CellToRead } from '@vcrm-sync/shared';
import { CellReadingList } from './CellReadingList';

const FIELD = 'Sample.Method';
const cells: CellToRead[] = [
  { field: FIELD, cell: 'METHOD-A\nsample review', rows: 7, pieces: [{ text: 'METHOD-A', kind: 'value' }, { text: 'sample review', kind: 'unsettled' }] },
];
const props = {
  cells,
  labels: { [FIELD]: 'Method' },
  listOf: () => ['METHOD-A', 'METHOD-B'],
  pairsOf: () => ({}),
  multiOf: () => true,
};

describe('CellReadingList (DEC-103)', () => {
  it('confirms a reading only once every unsettled piece is chosen', () => {
    const confirmed: CellReading[] = [];
    render(<CellReadingList {...props} onConfirm={(_f, _c, r) => confirmed.push(r)} />);
    expect(screen.getByText(/1 cell to read/).closest('p')!.textContent).toContain('7 rows');
    const use = screen.getByRole('button', { name: 'Use this reading' });
    expect(use).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '\u0000note' } });
    fireEvent.click(use);
    expect(confirmed).toEqual([{ values: ['METHOD-A'], notes: [{ text: 'sample review', treatment: 'ignore' }], by: 'you' }]);
  });

  it('shows AI drafts without applying them, then applies them on Accept', async () => {
    const confirmed: [string, string, CellReading][] = [];
    const reading: CellReading = { values: ['METHOD-A', 'METHOD-B'], notes: [], by: 'ai', reason: 'Two methods.' };
    const draftWith = vi.fn(async () => [{ cell: cells[0].cell, reading }]);
    render(<CellReadingList {...props} draftWith={draftWith} onConfirm={(f, c, r) => confirmed.push([f, c, r])} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Ask AI to read 1 cell/ })); });
    expect(draftWith).toHaveBeenCalledWith(expect.objectContaining({ referenceName: FIELD, allowed: ['METHOD-A', 'METHOD-B'], multi: true }), [cells[0].cell], expect.anything());
    expect(screen.getByText(/AI reads it as/).closest('p')!.textContent).toContain('METHOD-A, METHOD-B');
    expect(confirmed).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /Accept 1 AI reading/ }));
    expect(confirmed).toEqual([[FIELD, cells[0].cell, reading]]);
  });

  it('offers no AI button when AI is not set up', () => {
    render(<CellReadingList {...props} onConfirm={() => {}} />);
    expect(screen.queryByRole('button', { name: /Ask AI/ })).toBeNull();
  });
});
