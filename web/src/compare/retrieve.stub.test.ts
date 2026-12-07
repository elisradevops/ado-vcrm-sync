// @vitest-environment node
// Retrieval against the stub ADO collection over real HTTP (tools/stub-ado),
// then through the comparison core: an unread item must make the run
// incomplete and Customer only provisional (PF-04, DEC-051, DEC-052).
import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyMapping, compareRun, headersOf, readWorkbook, suggestHeaderRow, suggestIdColumn, suggestPairs, type FieldSpec } from '@vcrm-sync/shared';
import { createAdoRest, type AdoRest } from '../probe/adoRest';
import { retrieveQuery, toTfsItems } from './retrieve';
import { runIntegrityProbe } from '../probe/integrityProbe';

const serverPath = fileURLToPath(new URL('../../../tools/stub-ado/server.mjs', import.meta.url));
let stub: ChildProcess;
let ado: AdoRest;

beforeAll(async () => {
  stub = spawn(process.execPath, [serverPath], { env: { ...process.env, PORT: '0' } });
  const port = await new Promise<number>((resolve, reject) => {
    stub.stdout!.on('data', (d: Buffer) => {
      const m = /listening on :(\d+)/.exec(d.toString());
      if (m) resolve(Number(m[1]));
    });
    stub.on('exit', (code) => reject(new Error(`stub-ado exited with ${code}`)));
  });
  ado = createAdoRest({
    baseUrl: `http://127.0.0.1:${port}/DefaultCollection`,
    project: 'Falcon',
    headers: async () => ({ Authorization: `Basic ${Buffer.from(':stub-pat').toString('base64')}` }),
  });
});
afterAll(() => {
  stub?.kill();
});

describe('retrieval against the stub ADO', () => {
  it('a deleted item and a failing batch: retried, read alone, the deleted one listed unread', async () => {
    const out = await retrieveQuery({ ado, queryRef: 'Shared Queries/VCRM edge', extraFields: ['Custom.CustomerId'] });
    expect(out.retrieval).toEqual({ requestedIds: [1, 2, 3, 4, 5], returnedIds: [1, 2, 3, 5], truncated: false });
    expect(out.unread).toEqual([{ id: 4, code: '404 TF401232', reason: expect.stringContaining('TF401232') }]);

    const run = compareRun({
      customer: [
        { row: 2, id: 'SYS-1.0', values: { 'System.Title': 'Example requirement 1' } },
        { row: 3, id: 'SYS-4.0', values: { 'System.Title': 'Example requirement 4' } },
      ],
      tfs: toTfsItems(out.items, 'Custom.CustomerId'),
      fields: [{ field: 'System.Title', kind: 'text', isTitle: true }, { field: 'System.Description', kind: 'html' }],
      retrieval: out.retrieval,
      availableFields: out.columns.map((c) => c.referenceName),
    });
    expect(run.integrity).toMatchObject({ complete: false, unreadIds: [4] });
    expect(run.results.find((r) => r.key === 'SYS-4.0')).toMatchObject({ status: 'customer', provisional: true });
    expect(run.results.find((r) => r.key === 'SYS-1.0')!.status).toBe('matches');
    // Description is a query column that ADO left out of every response (empty): compared, not "out of date".
    expect(run.exceptions.filter((e) => e.kind === 'profile-out-of-date')).toEqual([]);
  });

  it('a query that fills the cap is truncated and the run incomplete', async () => {
    const out = await retrieveQuery({ ado, queryRef: 'Shared Queries/VCRM capped', cap: 2 });
    expect(out.retrieval).toMatchObject({ requestedIds: [1, 2], truncated: true });
    const run = compareRun({ customer: [{ row: 2, id: 'SYS-3.0', values: { 'System.Title': 'x' } }], tfs: toTfsItems(out.items, 'Custom.CustomerId'), fields: [{ field: 'System.Title', kind: 'text' }], retrieval: out.retrieval });
    expect(run.integrity.complete).toBe(false);
    expect(run.results[0]).toMatchObject({ status: 'customer', provisional: true });
  });

  it('the existing tree query still reads its three distinct items', async () => {
    const out = await retrieveQuery({ ado, queryRef: 'Shared Queries/VCRM' });
    expect(out.retrieval).toEqual({ requestedIds: [1, 2, 3], returnedIds: [1, 2, 3], truncated: false });
  });

  it('probe check 12 against the stub: cap honoured, deleted item reported by code only', async () => {
    const out = await runIntegrityProbe({ ado, queryRef: 'Shared Queries/VCRM edge', hiddenItemId: 4 });
    const detail = (name: string) => out.steps.find((s) => s.name === name)?.detail;
    expect(detail('result cap: $top=5 honoured')).toContain('5 row(s)');
    expect(detail('every item read')).toBe('4 of 5 · unread: 1 (404 TF401232)');
    expect(detail('hidden item: batch with errorPolicy Omit')).toBe('3 requested · value length 3 · entry for the hidden item: null at position 2');
    expect(detail('hidden item: read alone')).toBe('rejected: 404 TF401232');
    expect(JSON.stringify(out)).not.toContain('Example requirement');
  });

  it('the fixture project end to end over HTTP: retrieval, the workbook, pairing and the comparison give the intended statuses', async () => {
    const fx = (p: string) => readFileSync(fileURLToPath(new URL(`../../../fixtures/${p}`, import.meta.url)));
    const expected = JSON.parse(fx('expected/falcon-rev-c.json').toString());
    const adoFx = JSON.parse(fx('ado/falcon.json').toString());
    const out = await retrieveQuery({ ado, queryRef: 'Shared Queries/VCRM Falcon', extraFields: ['Custom.CustomerID'], requiredFields: ['Custom.CustomerID'] });
    expect(out.retrieval.returnedIds).toHaveLength(adoFx.items.length);
    const grid = readWorkbook(new Uint8Array(fx('vcrm/falcon-rev-c.xlsx'))).grid('VCRM');
    const headerRow = suggestHeaderRow(grid)!;
    const headers = headersOf(grid, headerRow);
    const pairs = [...suggestPairs(headers, out.columns.filter((c) => c.referenceName !== 'Custom.CustomerID')), { header: 'Requirement', field: 'System.Description' }];
    const mapped = applyMapping(grid, { headerRow, idColumn: suggestIdColumn(headers)!, pairs });
    const fields: FieldSpec[] = [
      { field: 'System.Title', kind: 'text', isTitle: true },
      { field: 'System.Description', kind: 'html' },
      { field: 'Custom.VerificationMethod', kind: 'single', pairs: expected.dictionary['Custom.VerificationMethod'], allowedValues: adoFx.allowedValues['Custom.VerificationMethod'] },
      { field: 'Custom.TestPhase', kind: 'multi', pairs: expected.dictionary['Custom.TestPhase'], allowedValues: adoFx.allowedValues['Custom.TestPhase'], openValues: true },
      { field: 'Custom.Level', kind: 'single', allowedValues: adoFx.allowedValues['Custom.Level'] },
    ];
    const run = compareRun({ customer: mapped.customer, tfs: toTfsItems(out.items, 'Custom.CustomerID'), fields, retrieval: out.retrieval, availableFields: out.columns.map((c) => c.referenceName) });
    expect(run.integrity.complete).toBe(true);
    for (const [id, status] of Object.entries(expected.statuses)) expect([id, run.results.find((r) => r.key === id)?.status]).toEqual([id, status]);
  });
});
