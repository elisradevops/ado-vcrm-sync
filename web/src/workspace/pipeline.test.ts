// Plain query errors (task: "clear error if the query is invalid or the user
// has no permission"): the cause and the fix, plus the status and TF code.
import { describe, expect, it } from 'vitest';
import { AdoHttpError } from '../probe/adoRest';
import { explainQueryError } from './pipeline';

const http = (status: number, body = '') => new AdoHttpError(status, 'https://tfs.example/x', body);

describe('explainQueryError', () => {
  it('names the cause and the fix for each common failure, with the code', () => {
    expect(explainQueryError(http(404, '{"message":"TF401243: The query does not exist."}'))).toBe('The query was not found in this project. Check the path, ID or link, and that the query is in this project. (404 TF401243)');
    expect(explainQueryError(http(403))).toMatch(/^You do not have permission .+ \(403\)$/);
    expect(explainQueryError(http(401))).toMatch(/^Azure DevOps did not accept your sign-in\..+\(401\)$/);
    expect(explainQueryError(http(400, 'TF51005: bad wiql'))).toMatch(/could not run this query.+\(400 TF51005\)$/);
    expect(explainQueryError(http(503))).toMatch(/give your administrator this code: \(503\)$/);
  });
  it('does not repeat server text, which can name items or paths (DEC-063)', () => {
    expect(explainQueryError(http(404, 'TF401243: Shared Queries/Secret project/q does not exist'))).not.toContain('Secret');
  });
  it('a network failure says so; other errors keep their message', () => {
    expect(explainQueryError(new TypeError('Failed to fetch'))).toMatch(/could not be reached/);
    expect(explainQueryError(new Error('This link does not point to a saved query.'))).toBe('This link does not point to a saved query.');
  });
});
