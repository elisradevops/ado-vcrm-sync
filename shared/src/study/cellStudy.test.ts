// AI drafts for unsettled cells (DEC-103): the model may only use the field's TFS values or dictionary codes; every
// other answer is refused per cell, and nothing is applied here. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { cellStudyMessages, checkCellAnswer, parseCellAnswer, type CellStudyField } from './cellStudy';

const field: CellStudyField = { referenceName: 'Custom.Method', name: 'Method', allowed: ['METHOD-A', 'METHOD-B'], multi: true, pairs: { 'M-A': 'METHOD-A' } };
const cells = ['M-A\nTechnical Description', 'Sample Annex only', 'M-B\nSample Annex'];

describe('cell study', () => {
  it('sends the field name, its TFS values, the dictionary codes and the distinct cells, nothing else', () => {
    const user = JSON.parse(cellStudyMessages(field, cells)[1].content);
    expect(Object.keys(user).sort()).toEqual(['allowed', 'cells', 'field', 'pairs']);
    expect(user.cells).toEqual(cells.map((text, id) => ({ id, text })));
  });
  it('keeps a draft whose values are TFS values (in TFS spelling) or codes, and notes from the cell itself', () => {
    const answer = parseCellAnswer('```json\n' + JSON.stringify({ cells: [
      { id: 0, values: ['m-a'], notes: [{ text: 'Technical Description', treatment: 'ignore' }, { text: 'invented note', treatment: 'ignore' }], reason: 'A code and a document title.' },
      { id: 1, values: [], notes: [], reason: 'Only a reference.' },
      { id: 2, values: ['method-b'], notes: [{ text: 'Sample Annex', treatment: 'ignore' }], reason: '' },
    ] }) + '\n```');
    const drafts = checkCellAnswer(answer, field, cells);
    expect(drafts[0].reading).toEqual({ values: ['M-A'], notes: [{ text: 'Technical Description', treatment: 'ignore' }], by: 'ai', reason: 'A code and a document title.' });
    expect(drafts[1]).toEqual({ cell: 'Sample Annex only', problem: 'AI was not sure: Only a reference.' });
    expect(drafts[2].reading?.values).toEqual(['METHOD-B']);
  });
  it('refuses a cell whose answer names a value TFS does not list, and a cell with no answer', () => {
    const drafts = checkCellAnswer({ cells: [{ id: 0, values: ['METHOD-C'], notes: [], reason: '' }] }, field, cells);
    expect(drafts[0].reading).toBeUndefined();
    expect(drafts[0].problem).toMatch(/not a value of Method in TFS/);
    expect(drafts[1].problem).toBe('AI gave no reading for this cell.');
  });
  it('an answer that is not JSON is an error, not a guess', () => {
    expect(() => parseCellAnswer('I think the first cell is METHOD-A.')).toThrow(/did not answer with JSON/);
  });
});
