import { EQUAL_BY_RULES, fieldRows } from './detailsRows';
import type { FieldView } from './model';

const field = (over: Partial<FieldView>): FieldView => ({ field: 'F', label: 'F', mark: 'differs', note: '', html: false, customer: '', tfs: '', ...over });

describe('fieldRows', () => {
  it('turns a TFS HTML field into lines, so paragraphs line up with the customer text', () => {
    const rows = fieldRows(field({ html: true, customer: 'First.\nSecond.', tfs: '<p>First.</p><p>Second.</p>', mark: 'equal' }));
    expect(rows.map((r) => r.kind)).toEqual(['same', 'same']);
  });
  it('a text the core calls equal never shows a difference: one same-after-rules row, with the reason', () => {
    const rows = fieldRows(field({ mark: 'equal', customer: 'a\nb', tfs: 'a b' }));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'rules', note: EQUAL_BY_RULES });
  });
  it('a differing text shows its line differences', () => {
    expect(fieldRows(field({ customer: 'a\nb', tfs: 'a\nc' })).map((r) => r.kind)).toEqual(['same', 'changed']);
  });
  it('a side that is not there shows the other side\'s lines alone (a TFS only row keeps its data)', () => {
    expect(fieldRows(field({ mark: 'none', customer: null, tfs: 'x\ny' })).map((r) => r.kind)).toEqual(['right', 'right']);
  });
  it('a choice field uses its aligned values as they are', () => {
    const choice = [{ kind: 'same' as const, l: { n: 1, text: 'QT' }, r: { n: 1, text: 'Qualification' } }];
    expect(fieldRows(field({ choice }))).toBe(choice);
  });
});
