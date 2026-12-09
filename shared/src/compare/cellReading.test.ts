// Reading a cell of a choice field into values and notes (owner, 2026-12-09; DEC-103). Synthetic values only.
import { describe, expect, it } from 'vitest';
import { cellKey, cellsNeedingReading, readCell, readCustomerCells, type CellReading } from './cellReading';
import { compareRun, type CustomerRow, type FieldSpec } from './run';

const METHOD = ['METHOD-A', 'METHOD-B', 'Review'];
const method: FieldSpec = { field: 'Custom.Method', kind: 'multi', allowedValues: METHOD, pairs: { 'M-A': 'METHOD-A', 'M-B': 'METHOD-B' }, label: 'Method' };
const stage: FieldSpec = { field: 'Custom.Stage', kind: 'single', allowedValues: ['STAGE-A', 'STAGE-B'], label: 'Stage' };
const multi = { multi: true, mapping: method };

describe('readCell: values and notes by rule', () => {
  it('a value and a bracketed note on the next line', () => {
    expect(readCell('M-A\n(See sample section)', multi)).toMatchObject({ values: ['M-A'], notes: ['(See sample section)'], unsettled: [] });
  });
  it('two values on two lines', () => {
    expect(readCell('M-A\nM-B', multi)).toMatchObject({ values: ['M-A', 'M-B'], notes: [], unsettled: [] });
  });
  it('a value with a note in brackets on the same line', () => {
    expect(readCell('STAGE-A (Example note only)', { multi: false, mapping: stage })).toMatchObject({ values: ['STAGE-A'], notes: ['(Example note only)'] });
  });
  it('a sentence is a note, never a code', () => {
    expect(readCell('M-A\nTechnical description of the sample unit', multi)).toMatchObject({ values: ['M-A'], notes: ['Technical description of the sample unit'] });
    expect(readCell('See sample section for the review', multi)).toMatchObject({ values: [], notes: ['See sample section for the review'] });
  });
  it('an unknown code is a value that needs a pair, not a note', () => {
    expect(readCell('XQ-9', multi)).toMatchObject({ values: ['XQ-9'], unsettled: [] });
  });
  it('a short phrase that is neither a code nor a sentence is unsettled', () => {
    expect(readCell('M-A\nTechnical Description', multi)).toMatchObject({ values: ['M-A'], unsettled: ['Technical Description'] });
  });
  it('a confirmed reading for the exact cell text wins', () => {
    const reading: CellReading = { values: ['METHOD-A'], notes: [{ text: 'Technical Description', treatment: 'ignore' }], by: 'ai', reason: 'A document title after the code.' };
    expect(readCell('M-A\nTechnical Description', { ...multi, reading })).toMatchObject({ values: ['METHOD-A'], notes: ['Technical Description'], unsettled: [] });
    const part: CellReading = { values: ['METHOD-A'], notes: [{ text: 'Rev 2', treatment: 'part' }], by: 'you' };
    expect(readCell('M-A Rev 2', { ...multi, reading: part }).values).toEqual(['METHOD-A', 'Rev 2']);
  });
  it('the key is the cell as written: line ends unified, outer spaces trimmed, nothing else changed', () => {
    expect(cellKey('  M-A\r\nTechnical Description ')).toBe('M-A\nTechnical Description');
    expect(cellKey('m-a')).not.toBe(cellKey('M-A'));
  });
});

const row = (n: number, id: string, values: Record<string, string>): CustomerRow => ({ row: n, id, values });

describe('readCustomerCells and the comparison', () => {
  it('compares the values only; notes stay on the row; a plain cell is left as it was', () => {
    const input = [row(2, 'R-1', { 'Custom.Method': 'M-A\n(See sample section)' }), row(3, 'R-2', { 'Custom.Method': 'M-B' })];
    const rows = readCustomerCells(input, [method]);
    expect(rows[0].values['Custom.Method']).toBe('M-A');
    expect(rows[0].notes).toEqual({ 'Custom.Method': ['(See sample section)'] });
    expect(input[0].values['Custom.Method']).toBe('M-A\n(See sample section)'); // the input is not changed
    expect(rows[1]).toBe(input[1]); // a plain cell's row is passed through as it was
    const out = compareRun({ customer: rows, tfs: [{ id: 1, customerId: 'R-1', values: { 'Custom.Method': 'METHOD-A' } }, { id: 2, customerId: 'R-2', values: { 'Custom.Method': 'METHOD-B' } }], fields: [method], retrieval: { requestedIds: [1, 2], returnedIds: [1, 2] } });
    expect(out.results.map((r) => r.status)).toEqual(['matches', 'matches']);
  });
  it('an unread cell and two values in a single-value field are Exceptions that say so', () => {
    const rows = readCustomerCells([row(2, 'R-1', { 'Custom.Method': 'M-A\nTechnical Description' }), row(3, 'R-2', { 'Custom.Stage': 'STAGE-A\nSTAGE-B' })], [method, stage]);
    const out = compareRun({ customer: rows, tfs: [{ id: 1, customerId: 'R-1', values: { 'Custom.Method': 'METHOD-A' } }, { id: 2, customerId: 'R-2', values: { 'Custom.Stage': 'STAGE-A' } }], fields: [method, stage], retrieval: { requestedIds: [1, 2], returnedIds: [1, 2] } });
    expect(out.results.map((r) => r.status)).toEqual(['exception', 'exception']);
    expect(out.exceptions.map((e) => e.kind)).toEqual(['cell-not-read', 'several-values']);
    expect(out.exceptions[0].detail).toContain('"Technical Description"');
  });
});

describe('cellsNeedingReading', () => {
  it('lists each distinct unsettled cell once per field, with its row count, most-used first; readings settle them', () => {
    const rows = [row(2, 'a', { 'Custom.Method': 'M-A\nTechnical Description' }), row(3, 'b', { 'Custom.Method': 'M-A\nTechnical Description' }), row(4, 'c', { 'Custom.Method': 'M-B\nSample Annex' }), row(5, 'd', { 'Custom.Method': 'M-A\nM-B' })];
    const cells = cellsNeedingReading(rows, [method]);
    expect(cells.map((c) => [c.cell, c.rows])).toEqual([['M-A\nTechnical Description', 2], ['M-B\nSample Annex', 1]]);
    const readings = { 'Custom.Method': { 'M-A\nTechnical Description': { values: ['METHOD-A'], notes: [{ text: 'Technical Description', treatment: 'ignore' as const }], by: 'you' as const } } };
    expect(cellsNeedingReading(rows, [method], readings).map((c) => c.cell)).toEqual(['M-B\nSample Annex']);
  });
});
