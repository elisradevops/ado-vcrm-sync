// The saved setup per ADO project (DEC-081, DEC-082): value pairs, column
// pairs, the query and Customer ID field, and the header row and Customer ID
// column per file layout. Kept in the extension's data storage, which has no
// project scope, so each project gets one document in a collection-scoped
// store, keyed by the project's ID. The same REST calls work inside ADO and
// through the relay standalone. Concurrency: the document's __etag; a save
// over someone else's newer save is refused, never silently overwritten.
import type { CellReadings } from '@vcrm-sync/shared';
import { AdoHttpError, type AdoRest } from '../probe/adoRest';

const PUBLISHER = 'elisradevops';
const EXTENSION = 'ado-vcrm-sync';
const COLLECTION = 'setups';
const DATA_API = '7.0-preview.1';
/** Saved layouts kept per project; the oldest drop off. */
export const MAX_LAYOUTS = 10;

export interface SavedLayout {
  /** The headers in that row, to recognize the layout in a later file. */
  headers: string[];
  headerRow: number;
  idColumn: string;
}

export interface SavedSetup {
  version: 1;
  queryRef: string;
  idField: string;
  /** TFS field -> customer value -> TFS value. */
  valuePairs: Record<string, Record<string, string>>;
  /** Customer column header -> TFS field ('' = not compared). */
  columnPairs: Record<string, string>;
  /** TFS field -> exact cell text -> its confirmed reading (DEC-103); absent in setups saved before 0.1.2. */
  cellReadings?: CellReadings;
  layouts: SavedLayout[];
  /** The customer file's SharePoint/OneDrive link, from the last run that used one (DEC-089). Never a token. */
  sourceLink?: string;
  savedAt: string;
}

export interface StoredSetup {
  setup: SavedSetup;
  /** The stored document's version, needed to save over it. */
  etag: string;
}

export class SetupConflictError extends Error {
  constructor() {
    super('The saved setup for this project was changed by someone else after you loaded it.');
  }
}

const docsPath = (scope = 'Default/Current') => `_apis/ExtensionManagement/InstalledExtensions/${PUBLISHER}/${EXTENSION}/Data/Scopes/${scope}/Collections/${COLLECTION}/Documents`;

interface Doc extends SavedSetup {
  id: string;
  __etag?: string | number;
}

export interface SetupStore {
  load(): Promise<StoredSetup | null>;
  /** Saves over `etag` (or creates the document when there is none). Returns the new etag. */
  save(setup: SavedSetup, etag: string | null): Promise<string>;
}

export function restSetupStore(ado: AdoRest): SetupStore {
  let docId: string | null = null;
  const id = async () => {
    if (!docId) {
      const p = await ado.get<{ id: string }>(`_apis/projects/${encodeURIComponent(ado.project)}?api-version=7.0`);
      docId = `setup-${p.id}`; // project IDs are GUIDs: well within the 50-character document ID limit
    }
    return docId;
  };
  const fromDoc = (d: Doc): StoredSetup => {
    const { id: _id, __etag, ...setup } = d;
    void _id;
    return { setup: setup as SavedSetup, etag: String(__etag ?? '') };
  };
  return {
    async load() {
      try {
        const d = await ado.get<Doc>(`${docsPath()}/${await id()}?api-version=${DATA_API}`);
        return d && d.version === 1 ? fromDoc(d) : null;
      } catch (err) {
        if (err instanceof AdoHttpError && err.status === 404) return null; // nothing saved yet
        throw err;
      }
    },
    async save(setup, etag) {
      const doc: Doc = { ...setup, id: await id(), ...(etag ? { __etag: Number.isNaN(Number(etag)) ? etag : Number(etag) } : {}) };
      try {
        const out = await ado.send<Doc>(etag ? 'PATCH' : 'POST', `${docsPath()}?api-version=${DATA_API}`, doc);
        return String(out.__etag ?? '');
      } catch (err) {
        // A stale __etag (PATCH) or a document someone else created first (POST).
        if (err instanceof AdoHttpError && (err.status === 409 || (err.status === 400 && /etag|version|exist/i.test(err.body)))) throw new SetupConflictError();
        throw err;
      }
    },
  };
}

/** The saved layout this sheet matches: its ID column is in the saved header row, and most saved headers are too. */
export function matchLayout(layouts: SavedLayout[], headersAt: (row: number) => string[]): SavedLayout | null {
  for (const l of layouts) {
    const hs = headersAt(l.headerRow);
    if (!hs.includes(l.idColumn)) continue;
    const found = l.headers.filter((h) => hs.includes(h)).length;
    if (found >= Math.ceil(l.headers.length * 0.8)) return l;
  }
  return null;
}

/** Merges this run's choices into the saved setup: this run wins; pairs for columns not in this file are kept. */
/** The dictionary screen saves every pair at once (DEC-087): the value pairs are replaced as a whole; the rest is kept. */
export function withValuePairs(prev: SavedSetup, valuePairs: SavedSetup['valuePairs'], at: Date): SavedSetup {
  return { ...prev, valuePairs, savedAt: at.toISOString() };
}

export function mergeSetup(prev: SavedSetup | null, run: Omit<SavedSetup, 'version' | 'savedAt' | 'layouts' | 'cellReadings'> & { layout: SavedLayout; cellReadings?: CellReadings }, at: Date): SavedSetup {
  // Readings merge per field and cell: this run's confirmed readings over the saved ones, never dropping others.
  const cellReadings: CellReadings = { ...(prev?.cellReadings ?? {}) };
  for (const [field, byCell] of Object.entries(run.cellReadings ?? {})) cellReadings[field] = { ...(cellReadings[field] ?? {}), ...byCell };
  const layouts = [run.layout, ...(prev?.layouts ?? []).filter((l) => !(l.headerRow === run.layout.headerRow && l.idColumn === run.layout.idColumn && l.headers.join('\u0001') === run.layout.headers.join('\u0001')))].slice(0, MAX_LAYOUTS);
  return {
    version: 1,
    queryRef: run.queryRef,
    idField: run.idField,
    valuePairs: { ...(prev?.valuePairs ?? {}), ...run.valuePairs },
    columnPairs: { ...(prev?.columnPairs ?? {}), ...run.columnPairs },
    ...(Object.keys(cellReadings).length ? { cellReadings } : {}),
    layouts,
    ...((run.sourceLink ?? prev?.sourceLink) ? { sourceLink: run.sourceLink ?? prev?.sourceLink } : {}),
    savedAt: at.toISOString(),
  };
}
