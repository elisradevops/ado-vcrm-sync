// Fake ADO for unit tests: the first matching "METHOD path" regex wins; a
// handler may throw an AdoHttpError to simulate a failed call.
import { AdoHttpError, type AdoRest } from '../probe/adoRest';

export type FakeHandler = (body?: unknown, path?: string) => unknown;

export function fakeAdo(routes: [RegExp, FakeHandler][]): AdoRest & { calls: string[] } {
  const calls: string[] = [];
  const handle = (method: string, path: string, body?: unknown) => {
    const key = `${method} ${path}`;
    calls.push(key);
    const hit = routes.find(([re]) => re.test(key));
    if (!hit) return Promise.reject(new AdoHttpError(404, key, 'not mocked'));
    try {
      return Promise.resolve(hit[1](body, path));
    } catch (e) {
      return Promise.reject(e);
    }
  };
  return {
    collectionUri: 'https://tfs.example.com/Coll/',
    project: 'Falcon',
    calls,
    get: <T,>(p: string) => handle('GET', p) as Promise<T>,
    send: <T,>(m: 'POST' | 'PATCH', p: string, b: unknown) => handle(m, p, b) as Promise<T>,
  };
}
