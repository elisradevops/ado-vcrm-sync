import { describe, expect, it } from 'vitest';
import { controlsByField } from './formLayout';

describe('controlsByField', () => {
  const layout = {
    pages: [
      {
        sections: [
          {
            groups: [
              {
                controls: [
                  { id: 'System.Title', isContribution: false },
                  {
                    id: 'x1',
                    isContribution: true,
                    contribution: {
                      contributionId: 'ms-devlabs.vsts-extensions-multivalue-control.multivalue-form-control',
                      inputs: { FieldName: 'Custom.A', Values: 'P;Q', AllowCustom: 'true' },
                    },
                  },
                  {
                    id: 'x2',
                    isContribution: true,
                    contribution: { contributionId: 'elisradevops.fork.multivalue-form-control', inputs: { FieldName: 'Custom.B' } },
                  },
                  { id: 'x3', isContribution: true, contribution: { contributionId: 'other.ext.some-control', inputs: { FieldName: 'Custom.C' } } },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  it('finds multivalue controls for any field and any publisher', () => {
    const m = controlsByField(layout);
    expect(m.get('Custom.A')).toEqual({ multiValueControl: true, valuesInput: 'P;Q', allowCustom: true });
    expect(m.get('Custom.B')).toEqual({ multiValueControl: true, valuesInput: undefined, allowCustom: false });
  });
  it('records native controls as non-multi and ignores unrelated contributions', () => {
    const m = controlsByField(layout);
    expect(m.get('System.Title')).toEqual({ multiValueControl: false });
    expect(m.has('Custom.C')).toBe(false);
  });
  it('tolerates an empty layout', () => {
    expect(controlsByField({}).size).toBe(0);
  });
});
