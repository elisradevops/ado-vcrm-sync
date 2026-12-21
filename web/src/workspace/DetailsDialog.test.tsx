import { fireEvent, render, screen, within } from '@testing-library/react';
import { DetailsDialog } from './DetailsDialog';
import { choiceRows } from './valueRows';
import type { FieldView, ViewRow } from './model';
import type { FieldSpec } from '@vcrm-sync/shared';

// jsdom has no modal dialogs: the stub opens and closes the element, as showModal and close do.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open'); };
});

const desc: FieldView = {
  field: 'System.Description', label: 'Description', mark: 'differs', note: '', html: false,
  customer: 'The system shall store events.\nwithin 5 seconds.\nThe operator may clear the log.\nIt shall export CSV.\nExport within 10 seconds.',
  tfs: 'The system shall store events.\nwithin 3 seconds.\nthe operator may clear the log.\nIt shall export CSV.\nExport within 15 seconds.',
};
const phase: FieldView = {
  field: 'Custom.TestPhase', label: 'Test Phase', mark: 'differs', note: '', html: false, customer: 'QT; ATP', tfs: 'Qualification',
  choice: choiceRows('QT; ATP', 'Qualification', { field: 'Custom.TestPhase', kind: 'multi', pairs: { QT: 'Qualification', ATP: 'Acceptance' }, allowedValues: ['Qualification', 'Acceptance'] } as FieldSpec),
};
const level: FieldView = { field: 'Custom.Level', label: 'Verification Level', mark: 'equal', note: '', html: false, customer: 'Subsystem', tfs: 'Subsystem' };
const row = (over: Partial<ViewRow> = {}): ViewRow => ({
  key: 'FAL-2.1', customerId: 'FAL-2.1', customerTitle: 'Store events', requirementText: 'The system shall store events within 5 seconds.', tfsRequirementText: null, tfsTitle: 'Store events',
  row: 6, workItem: 51014, rev: 4, status: 'differs', provisional: false, hidden: false, fields: [level, desc, phase], exceptions: [], writes: [{ field: 'Custom.TestPhase', label: 'Test Phase', now: 'Qualification', value: 'Qualification;Acceptance', shown: 'Qualification; Acceptance' }], skipped: [], ...over,
}) as ViewRow;
const base = { index: 2, total: 5, onStep: () => {}, onClose: () => {} };
const dialog = () => screen.getByRole('dialog', { hidden: true });

describe('DetailsDialog (the details window, 2026-12-21)', () => {
  it('names the requirement and where it is, and lists the differing fields first', () => {
    render(<DetailsDialog row={row()} {...base} />);
    expect(screen.getByRole('heading', { level: 2, hidden: true }).textContent).toContain('The system shall store events within 5 seconds.');
    expect(within(dialog()).getByText('3 of 5')).toBeTruthy();
    const names = within(screen.getByRole('navigation', { name: 'Fields', hidden: true })).getAllByRole('button', { hidden: true }).slice(2).map((b) => b.querySelector('.dd-fname')?.textContent);
    expect(names).toEqual(['Description', 'Test Phase']);
  });
  it('puts the focus on the title when it opens, not on a button with a tooltip', () => {
    render(<DetailsDialog row={row()} {...base} />);
    expect(document.activeElement?.id).toBe('dd-title');
  });
  it('compares the first differing field line by line, Customer left and TFS right, with the words marked', () => {
    render(<DetailsDialog row={row()} {...base} />);
    const pane = screen.getByRole('group', { name: /Description: Customer file on the left/, hidden: true });
    expect(pane.querySelectorAll('.dd-row.changed')).toHaveLength(2);
    expect(pane.querySelector('.dd-row.rules')).not.toBeNull(); // the case-only line is not a difference
    expect(pane.querySelector('del')?.textContent).toBe('5');
    expect(pane.querySelector('ins')?.textContent).toBe('3');
  });
  it('N and P walk the differences and wrap round', () => {
    render(<DetailsDialog row={row()} {...base} />);
    const count = () => screen.getByText(/Difference \d of \d/, { selector: 'b', exact: false }).textContent;
    expect(count()).toBe('Difference 1 of 2');
    fireEvent.keyDown(dialog(), { key: 'n' });
    expect(count()).toBe('Difference 2 of 2');
    fireEvent.keyDown(dialog(), { key: 'n' });
    expect(count()).toBe('Difference 1 of 2');
    fireEvent.keyDown(dialog(), { key: 'p' });
    expect(count()).toBe('Difference 2 of 2');
  });
  it('shows a choice field one value per row, naming the pair', () => {
    render(<DetailsDialog row={row()} {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /Test Phase/, hidden: true }));
    const pane = screen.getByRole('group', { name: /Test Phase: Customer file/, hidden: true });
    expect(pane.textContent).toContain('via your pair: QT = Qualification');
    expect(pane.querySelectorAll('.dd-row.left')).toHaveLength(1);
  });
  it('All fields lists the equal ones too; the field list starts on differences only', () => {
    render(<DetailsDialog row={row()} {...base} />);
    expect(screen.queryByRole('button', { name: /Verification Level/, hidden: true })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All fields', hidden: true }));
    expect(screen.getByRole('button', { name: /Verification Level/, hidden: true })).toBeTruthy();
  });
  it('folds identical lines, and a click opens the fold', () => {
    const long = Array.from({ length: 12 }, (_, i) => `same line ${i}`).join('\n');
    const f: FieldView = { ...desc, customer: `${long}\nold end`, tfs: `${long}\nnew end` };
    render(<DetailsDialog row={row({ fields: [f] })} {...base} />);
    const fold = screen.getByRole('button', { name: /identical lines/, hidden: true });
    expect(fold.textContent).toContain('11 identical lines');
    fireEvent.click(fold);
    expect(screen.queryByRole('button', { name: /identical lines/, hidden: true })).toBeNull();
  });
  it('steps to the previous and next requirement by button and by [ and ], and closes on Escape', () => {
    const steps: number[] = []; let closed = 0;
    render(<DetailsDialog row={row()} {...base} onStep={(d) => steps.push(d)} onClose={() => closed++} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next requirement', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous requirement', hidden: true }));
    fireEvent.keyDown(dialog(), { key: ']' });
    fireEvent.keyDown(dialog(), { key: '[' });
    expect(steps).toEqual([1, -1, 1, -1]);
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(closed).toBe(1);
  });
  it('keys typed in a field of the dialog are not shortcuts', () => {
    render(<DetailsDialog row={row({ exceptions: [{ kind: 'value-not-in-dictionary', scope: 'row', field: 'F', values: ['Sim'], detail: 'Sim has no pair.' }] })} pairing={{ allowed: { F: ['A'] }, labels: { F: 'F' }, onAddPair: () => {} }} {...base} />);
    const select = screen.getByRole('combobox', { hidden: true });
    fireEvent.keyDown(select, { key: 'n' });
    expect(screen.getByText(/Difference 1 of 2/, { selector: 'b', hidden: true } as never)).toBeTruthy();
  });
  it('the update bar offers the same ticks and button as the panel', () => {
    const toggled: string[] = []; let updated = 0;
    render(<DetailsDialog row={row()} {...base} update={{ picked: ['Custom.TestPhase'], busy: false, onToggle: (f) => toggled.push(f), onUpdate: () => updated++ }} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Test Phase/, hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: /^Update 1 field in TFS/, hidden: true }));
    expect(toggled).toEqual(['Custom.TestPhase']);
    expect(updated).toBe(1);
  });
  it('without an update (an exception, or results out of date) it says why nothing is written', () => {
    render(<DetailsDialog row={row({ status: 'exception', writes: [] })} {...base} />);
    expect(screen.getByText(/not written to TFS/, { hidden: true } as never)).toBeTruthy();
  });
  it('a TFS only requirement shows the work item\'s lines against nothing, and no difference walk', () => {
    const f: FieldView = { field: 'System.Description', label: 'Description', mark: 'none', note: '', html: false, customer: null, tfs: 'Mode shown on the display.' };
    render(<DetailsDialog row={row({ status: 'tfs', row: undefined, customerTitle: null, requirementText: null, tfsRequirementText: 'Mode shown on the display.', fields: [f], writes: [] })} {...base} />);
    const pane = screen.getByRole('group', { name: /Description: Customer file/, hidden: true });
    expect(pane.querySelectorAll('.dd-row.right')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Next difference', hidden: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'All fields', hidden: true })).toBeNull();
  });
  it('a field the core calls equal never shows a difference, even if its line breaks differ', () => {
    const f: FieldView = { ...level, field: 'System.Description', label: 'Description', customer: 'a\nb', tfs: 'a b' };
    render(<DetailsDialog row={row({ fields: [f] })} {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'All fields', hidden: true }));
    const pane = screen.getByRole('group', { name: /Description: Customer file/, hidden: true });
    expect(pane.querySelectorAll('.dd-row.changed, .dd-row.left, .dd-row.right')).toHaveLength(0);
    expect(pane.textContent).toContain('Equal after the comparison rules');
  });
});
