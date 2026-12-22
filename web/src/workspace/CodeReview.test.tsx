import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { CellReading, CellToRead } from '@vcrm-sync/shared';
import { CodeReview } from './CodeReview';
import type { CodeRow } from './model';

const F = 'Sample.Method';
const rows: CodeRow[] = [
  { field: F, code: 'T-X', rows: 1, source: 'none', state: 'unresolved' },
  { field: F, code: 'M-B', rows: 2, to: 'METHOD-B', source: 'rule', state: 'proposed' },
  { field: F, code: 'M-A', rows: 5, to: 'METHOD-A', source: 'dictionary', state: 'accepted' },
  { field: F, code: 'METHOD-B', rows: 3, to: 'METHOD-B', source: 'exact', state: 'accepted' },
];
const cell: CellToRead = { field: F, cell: 'M-B\nsample review', rows: 1, pieces: [{ text: 'M-B', kind: 'value' }, { text: 'sample review', kind: 'unsettled' }] };
const base = {
  fields: { [F]: rows }, cells: [cell], labels: { [F]: 'Method' }, listOf: () => ['METHOD-A', 'METHOD-B'], multiOf: () => true, pairsOf: () => ({}),
  onPair: () => true, onReject: () => {}, onConfirm: () => {}, project: 'Sample', storeOff: false,
};
const counts = () => screen.getByText(/in paired choice columns/).closest('p')!.textContent!.replace(/\s+/g, ' ');

describe('CodeReview (DEC-104, 5A)', () => {
  it('lists codes and cells in one table per field; the counts add up to the rows', () => {
    render(<CodeReview {...base} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(1 + rows.length + 1);
    expect(counts()).toContain('5 values in paired choice columns: 2 accepted 1 proposed 2 unresolved');
    expect(within(table).getByText('Matching rule')).toBeTruthy();
    expect(within(table).getByText('Already a TFS value')).toBeTruthy();
  });

  it('accepts or rejects one proposed pair; Accept all takes only the proposed ones', () => {
    const paired: string[] = []; const rejected: string[] = [];
    render(<CodeReview {...base} cells={[]} onPair={(_f, c, t) => { paired.push(`${c}=${t}`); return true; }} onReject={(_f, c) => rejected.push(c)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Accept M-B as METHOD-B' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject M-B' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept all 1 proposed' }));
    expect(paired).toEqual(['M-B=METHOD-B', 'M-B=METHOD-B']);
    expect(rejected).toEqual(['M-B']);
  });

  it('says when a suggestion no longer matches the field\'s values', () => {
    render(<CodeReview {...base} cells={[]} onPair={() => false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Accept all 1 proposed' }));
    expect(screen.getByText(/no longer matches the field's values; not accepted/)).toBeTruthy();
  });

  it('reads a cell by hand once every unsettled piece is chosen', () => {
    const confirmed: CellReading[] = [];
    render(<CodeReview {...base} fields={{}} onConfirm={(_f, _c, r) => confirmed.push(r)} />);
    const use = screen.getByRole('button', { name: 'Use this reading' });
    expect(use).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '\u0000note' } });
    fireEvent.click(use);
    expect(confirmed).toEqual([{ values: ['M-B'], notes: [{ text: 'sample review', treatment: 'ignore' }], by: 'you' }]);
  });

  it('shows AI drafts as proposed, applied only when accepted; a rejected draft goes back to reading by hand', async () => {
    const confirmed: [string, string, CellReading][] = [];
    const reading: CellReading = { values: ['METHOD-B'], notes: [{ text: 'sample review', treatment: 'ignore' }], by: 'ai', reason: 'The code line is the value.' };
    const draftWith = vi.fn(async () => [{ cell: cell.cell, reading }]);
    render(<CodeReview {...base} fields={{}} draftWith={draftWith} onConfirm={(f, c, r) => confirmed.push([f, c, r])} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Ask AI to read 1 cell/ })); });
    expect(draftWith).toHaveBeenCalledWith(expect.objectContaining({ referenceName: F, allowed: ['METHOD-A', 'METHOD-B'], multi: true }), [cell.cell], expect.anything());
    expect(screen.getByText('AI draft')).toBeTruthy();
    expect(counts()).toContain('1 proposed');
    expect(confirmed).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: "Reject AI's reading" }));
    expect(screen.getByRole('button', { name: 'Use this reading' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Ask AI to read 1 cell/ })); });
    fireEvent.click(screen.getByRole('button', { name: "Accept AI's reading" }));
    expect(confirmed).toEqual([[F, cell.cell, reading]]);
  });

  it('says which notes AI keeps as part of the value and which it leaves out (DEC-103)', async () => {
    const reading: CellReading = { values: ['METHOD-B'], notes: [{ text: 'rev 2', treatment: 'part' }, { text: 'sample review', treatment: 'ignore' }], by: 'ai' };
    render(<CodeReview {...base} fields={{}} draftWith={async () => [{ cell: cell.cell, reading }]} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Ask AI to read 1 cell/ })); });
    const text = document.querySelector('.cell-draft')!.textContent!;
    expect(text).toContain('METHOD-B + kept as part of the value: rev 2');
    expect(text).toContain('+ note not compared: sample review');
  });

  it('offers no AI button when AI is not set up', () => {
    render(<CodeReview {...base} />);
    expect(screen.queryByRole('button', { name: /Ask AI/ })).toBeNull();
  });

  it('a code that is already a TFS value can be reassigned; choosing the default removes the pair', () => {
    const paired: string[] = [];
    const list: CodeRow[] = [
      { field: F, code: 'METHOD-B', rows: 3, to: 'METHOD-B', sameAs: 'METHOD-B', source: 'exact', state: 'accepted' },
      { field: F, code: 'METHOD-A', rows: 2, to: 'METHOD-B', sameAs: 'METHOD-A', source: 'dictionary', state: 'accepted' },
    ];
    render(<CodeReview {...base} cells={[]} fields={{ [F]: list }} onPair={(_f, c, t) => { paired.push(`${c}=${t}`); return true; }} />);
    const locked = screen.getByRole('combobox', { name: 'TFS value for METHOD-B' });
    expect((locked as HTMLSelectElement).value).toBe('');
    expect(within(locked).getByRole('option', { name: 'Same as TFS: METHOD-B' })).toBeTruthy();
    fireEvent.change(locked, { target: { value: 'METHOD-A' } });
    // A pair that reassigns a TFS value, then going back to the default: the pair is removed.
    const reassigned = screen.getByRole('combobox', { name: 'TFS value for METHOD-A' });
    expect((reassigned as HTMLSelectElement).value).toBe('METHOD-B');
    fireEvent.change(reassigned, { target: { value: '' } });
    fireEvent.change(reassigned, { target: { value: 'METHOD-A' } });
    expect(paired).toEqual(['METHOD-B=METHOD-A', 'METHOD-A=', 'METHOD-A=']);
  });

  it('without AI, a cell that needs reading says AI could draft it, with a way to set it up (2026-12-22)', () => {
    let opened = 0;
    render(<CodeReview {...base} onSetUp={() => opened++} />);
    const offer = screen.getByText(/AI can draft these readings/).closest('p')!;
    fireEvent.click(within(offer).getByRole('button', { name: 'Set up AI' }));
    expect(opened).toBe(1);
  });
  it('says nothing about AI when it is set up (the Ask AI button is there), or when no cell needs reading', () => {
    const { rerender } = render(<CodeReview {...base} draftWith={async () => []} onSetUp={() => {}} />);
    expect(screen.queryByText(/AI can draft these readings/)).toBeNull();
    expect(screen.getByRole('button', { name: /Ask AI to read 1 cell/ })).toBeTruthy();
    rerender(<CodeReview {...base} cells={[]} onSetUp={() => {}} />);
    expect(screen.queryByText(/AI can draft these readings/)).toBeNull();
  });
});
