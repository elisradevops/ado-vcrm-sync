// The VCRM Sync workspace, look "Clean" (DEC-080). Setup is one column of
// steps that can be filled in any order (PF-01: not a wizard) with a sticky
// Compare bar; Compare runs the real pipeline (sheet reading, column pairing,
// TFS retrieval, the comparison) and shows the results. The project's setup
// (pairs and the dictionary) is saved on Compare (DEC-081); the dictionary
// drawer saves the dictionary at once (DEC-087).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { applyMapping, compareRun, headersOf, readWorkbook, workbookFormatProblem, suggestColumnField, suggestHeaderRow, suggestIdColumn, suggestPairs, suggestValue, cascadedTargetFields, chooseIdField, type IdFieldChoice, readCustomerCells, cellsNeedingReading, type CellReading, type CellReadings, type CustomerWorkbook, type SheetGrid } from '@vcrm-sync/shared';

/** Saved readings under the ones confirmed in this session, per field. */
/** A sheet's name in a chooser, marked when the workbook hides it. */
const sheetLabel = (wb: CustomerWorkbook, sheet: string) => (wb.hidden.includes(sheet) ? `${sheet} (hidden)` : sheet);

const mergeReadings = (saved: CellReadings, mine: CellReadings): CellReadings =>
  Object.fromEntries([...new Set([...Object.keys(saved), ...Object.keys(mine)])].map((f) => [f, { ...(saved[f] ?? {}), ...(mine[f] ?? {}) }]));
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
import './palette.css';
import './workspace.css';
import type { AdoRest } from '../probe/adoRest';
import { AdoHttpError, adoErrorCode, describeError } from '../probe/adoRest';
import { isUnreachable } from '../update/updateTfs';
import { afterReread } from '../update/runOutcome';
import { fieldText, toTfsItems } from '../compare/retrieve';
import { Results } from './Ledger';
import { Trail } from './Trail';
import { AppFooter } from './AppFooter';
import { listWords, setupChanges, type SetupPart, type SetupSig } from './navState';
import { createResultStore } from './resultStore';
import { ALM_WHY, valuesFrom, buildFieldSpecs, columnsNotCompared, countDictChanges, fieldsToAddToQuery, notComparedNote, rebaseDraft, toView, valueUsage, valuesNeedingPairs, type Dict, type DictDraft, type RunView, isStalePair } from './model';
import { DictionaryDrawer, type DictFailure, type DictField, type DictSaveResult } from './DictionaryDrawer';
import { SharePointSource, type SpAccess } from './SharePointSource';
import type { SpFile } from '../source/sharepoint';
import { loadQuery, type QueryData } from './pipeline';
import { QueryPicker } from './QueryPicker';
import { listQueries, projectFields, type FieldRef, type QueryEntry } from './projectCatalog';
import { matchLayout, mergeSetup, restSetupStore, SetupConflictError, withValuePairs, type StoredSetup } from '../settings/setupStore';
import { formatDateTime } from './model';
import { m } from 'motion/react';
import { ENTER, nextPaint, SPRING } from '../fx/motion';
import { Spinner } from '../fx/busy';
import { useShownBusy } from '../fx/useShownBusy';
import { ToastProvider } from '../fx/fx';
import { BrandMark } from '../brand/BrandMark';
import { useToast } from '../fx/toast';
import { AiStudyPanel } from '../study/AiStudyPanel';
import { AiSettingsDialog, type AiStatus } from '../study/AiSettingsDialog';
import { AiContext } from '../study/aiContext';
import { checkAiSettings, createAiSettingsStore, type AiSettings } from '../study/aiSettings';
import { aiRouteFor, relayAi, routeScope, runCellStudy } from '../study/aiStudy';
import { CellReadingList } from './CellReadingList';
import { runtimeConfig, sharePointOn } from '../runtimeConfig';
import { canRemember } from '../session/sessionStore';
import { checkAll, historyNote, updateAll, type CheckOutcome, type UpdateItem, type UpdateOutcome } from '../update/updateTfs';
import type { Refusal, UpdateRun } from './Ledger';
import type { RuleRefusal } from '../report/report';
import type { StudyResult } from '../study/aiStudy';
import type { StudyApplied } from '../study/AiStudyPanel';
import { AiChip } from '../study/AiChip';
import { Guide, HelpButton, Info, Tip, Tour } from '../help/Help';
import { HelpContext, tourSeen } from '../help/helpContext';
import { Icon, type IconName } from '../icons/Icon';
import { AlmChip } from './marks';

interface FileState {
  name: string;
  wb: CustomerWorkbook;
  sheet: string;
  grid: SheetGrid;
  /** Read from SharePoint or OneDrive (DEC-089): where, and its latest version's date. */
  sp?: SpFile;
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** A CSV that was not UTF-8 says how it was read, so a wrong guess is visible (task 4). */
const ENCODING_NOTE: Record<string, string> = { 'utf-8': '', 'windows-1255': ' Read as Hebrew text (Windows-1255).', 'windows-1252': ' Read as Western text (Windows-1252).' };
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
/** The file's type for its chip: XLSX, XLS, XLSM or CSV. */
const fileKind = (name: string) => (name.split('.').pop() ?? '').toUpperCase();

function Step({ id, n, icon, state, title, info, changed, action, summary, onChange, children }: {
  id?: string;
  n: number;
  /** The step's own icon before its title (DEC-095). */
  icon: IconName;
  /** DEC-096: what in this step changed after the last comparison, while its results are out of date. */
  changed?: string;
  /** An info mark after the title: its guide topic and a one-line tooltip. */
  info?: { topic: string; text: string };
  state: 'done' | 'attention' | 'todo';
  title: string;
  action?: React.ReactNode;
  /** Done: one summary line with Change instead of the step's form (DEC-091, GOV.UK "check answers"). */
  summary?: React.ReactNode;
  onChange?: () => void;
  children: React.ReactNode;
}) {
  // Done and needs-attention show Fluent's filled checkmark and warning (DEC-095); a step not started shows its number.
  const mark = state === 'done' ? <Icon name="checkmark_circle" filled size={24} /> : state === 'attention' ? <Icon name="warning" filled size={24} /> : String(n);
  const clip = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useSmoothHeight(clip, body);
  // The info mark sits beside the heading, not in it, so the heading's name stays the step's title.
  const heading = <div className="step-title"><Icon name={icon} className="step-icon" /><h2>{title}</h2>{info && <Info topic={info.topic} text={info.text} />}{changed && <span className="changed-tag"><Icon name="history" size={16} />Changed: {changed}</span>}</div>;
  const head = summary ? (
    <div className="step-head">{heading}<button type="button" className="btn small" onClick={onChange}><Icon name="edit" size={16} />Change<span className="sr"> the {title.toLowerCase()}</span></button></div>
  ) : action ? <div className="step-head">{heading}{action}</div> : heading;
  // The mark is keyed by its state, so a new state checks in (a CSS pop).
  return (
    <li id={id} className={`step ${state}${summary ? ' step-summary' : ''}`}>
      <div key={state} className="step-mark" aria-hidden="true">{mark}</div>
      <div className="step-clip" ref={clip}>
        <div className="step-body" ref={body}>
          {head}
          {summary ?? children}
        </div>
      </div>
    </li>
  );
}

/** "Paired by" (DEC-094): AI with its reason on hover and focus, this project's saved setup, the header's name, or you. */
function PairedBy({ src }: { src?: { by: 'ai' | 'saved' | 'name' | 'you'; why?: string } }) {
  if (!src) return null;
  if (src.by === 'ai') return <Tip text={src.why ? `AI's reason: ${src.why}` : 'Suggested by AI'}><span className="src-tag ai" tabIndex={0}><Icon name="ai-read" size={16} />AI</span></Tip>;
  return <span className="src-tag">{src.by === 'saved' ? 'Saved' : src.by === 'name' ? 'Name' : 'You'}</span>;
}

/**
 * Owner, 2026-12-07 ("jumpy"): when a step's content grows or
 * shrinks (a query read, a file chosen, columns paired), the step eases to its
 * new height, so the steps below slide instead of jumping. Clipping is on only
 * while it moves (the query list must not be cut off). Reduced motion: no change.
 */
function useSmoothHeight(clip: React.RefObject<HTMLDivElement | null>, body: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const outer = clip.current;
    const inner = body.current;
    if (!outer || !inner || typeof ResizeObserver === 'undefined') return;
    let last = inner.offsetHeight;
    let timer = 0;
    const settle = () => {
      outer.style.height = '';
      outer.style.overflow = '';
      outer.style.transition = '';
    };
    const ro = new ResizeObserver(() => {
      const next = inner.offsetHeight;
      if (next === last) return;
      const from = outer.style.height ? outer.getBoundingClientRect().height : last;
      last = next;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      outer.style.transition = 'none';
      outer.style.overflow = 'hidden';
      outer.style.height = `${from}px`;
      void outer.offsetHeight; // start from the old height
      outer.style.transition = 'height var(--fx-t4) var(--fx-in)';
      outer.style.height = `${next}px`;
      clearTimeout(timer);
      timer = window.setTimeout(settle, 600);
    });
    const onEnd = (e: TransitionEvent) => {
      if (e.target === outer && e.propertyName === 'height') settle();
    };
    ro.observe(inner);
    outer.addEventListener('transitionend', onEnd);
    return () => {
      ro.disconnect();
      outer.removeEventListener('transitionend', onEnd);
      clearTimeout(timer);
    };
  }, [clip, body]);
}

type WorkspaceProps = {
  ado: AdoRest;
  project: string;
  standaloneBar?: React.ReactNode;
  relayUrl?: string;
  /** Whether results are on screen, so the app can ask before switching project (DEC-096). */
  onResultsChange?: (has: boolean) => void;
};

/** The workspace, with the toast region of the interaction layer around it. */
export function WorkspaceApp(props: WorkspaceProps) {
  return (
    <ToastProvider>
      <Workspace {...props} />
    </ToastProvider>
  );
}

function Workspace({ ado, standaloneBar, relayUrl, onResultsChange }: WorkspaceProps) {
  const toast = useToast();

  // AI settings (DEC-090): the Open WebUI key and default model, stored encrypted in this browser, checked when the
  // workspace opens. None stored: "Set up AI" opens once per sign-in. A key Open WebUI no longer accepts asks for a new one.
  const aiStore = useMemo(() => (canRemember() ? createAiSettingsStore() : null), []);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [openWebUiUrl, setOpenWebUiUrl] = useState<string | undefined>(); // the address people open Open WebUI at, from the relay
  const [aiStatus, setAiStatus] = useState<AiStatus>({ state: 'checking' });
  const [aiSession, setAiSession] = useState<AiSettings | null>(null); // where the browser cannot store it: this page only
  const [aiDialog, setAiDialog] = useState<'' | 'first' | 'settings'>('');
  // The way to Open WebUI (DEC-097): direct when its address is set (inside ADO there is no server), else the relay.
  const aiRoute = useMemo(() => aiRouteFor(runtimeConfig, relayUrl), [relayUrl]);
  // The SharePoint/OneDrive source: a pasted token goes straight to Graph, so it needs no relay (DEC-097).
  const spOn = sharePointOn(runtimeConfig.sharePoint, relayUrl);
  const [aiKnown, setAiKnown] = useState(!aiRoute); // whether it is known if AI is set up here (the tour waits for it)
  const [aiReading, setAiReading] = useState(false);
  useEffect(() => {
    if (!aiRoute) return;
    let live = true;
    void (async () => {
      const info = aiRoute.kind === 'direct' ? { configured: true, url: aiRoute.url } : await relayAi(aiRoute.relayUrl);
      if (!live) return;
      setAiKnown(true);
      if (info.configured === false) return;
      setAiAvailable(true);
      setOpenWebUiUrl(info.url);
      const stored = aiStore ? await aiStore.load(routeScope(aiRoute)) : aiSession ? { settings: aiSession } : { none: 'none' as const };
      if (!live) return;
      if (!('settings' in stored)) {
        setAiStatus({ state: 'none' });
        if (!aiStore?.askedLater()) setAiDialog('first');
        return;
      }
      const check = await checkAiSettings(aiRoute, stored.settings);
      if (!live) return;
      setAiStatus(check.ok ? { state: 'ok', settings: stored.settings, models: check.models } : { state: 'problem', settings: stored.settings, models: check.models, message: check.message });
    })();
    return () => {
      live = false;
    };
  }, [aiRoute, aiStore]); // eslint-disable-line react-hooks/exhaustive-deps
  async function saveAi(s: AiSettings, models: string[]) {
    if (!aiRoute) return;
    if (aiStore) await aiStore.save(routeScope(aiRoute), s);
    else setAiSession(s);
    setAiStatus({ state: 'ok', settings: s, models });
    setAiDialog('');
    toast(`AI is set up with ${s.model}`);
  }
  function removeAi() {
    if (aiRoute) aiStore?.clear(routeScope(aiRoute));
    setAiSession(null);
    setAiStatus({ state: 'none' });
    setAiDialog('');
    toast('The Open WebUI key was removed from this browser');
  }
  const aiControls = useMemo(() => ({
    available: aiAvailable,
    state: aiStatus.state,
    model: aiStatus.state === 'ok' ? aiStatus.settings.model : undefined,
    reading: aiReading,
    openSettings: () => setAiDialog(aiStatus.state === 'none' ? 'first' : 'settings'),
  }), [aiAvailable, aiStatus, aiReading]);
  // Help (DEC-094): the guide for the screen in view, and the tour on the first visit in this browser.
  const [helpAt, setHelpAt] = useState<string | null>(null);
  // Escape closes the open guide wherever the focus is (UX review VCRM-07), unless a dialog or the tour is above it.
  // Captured first, so the same key does not also close the details panel underneath.
  useEffect(() => {
    if (helpAt === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open], .tour')) return;
      // The guide's own handler closes it; an open list, a picker or a tooltip takes its Escape first.
      if ((e.target as HTMLElement | null)?.closest?.('#guide, [aria-expanded="true"], [role="listbox"], [role="combobox"], .tip-wrap:not(.tip-hidden)')) return;
      e.stopPropagation();
      setHelpAt(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [helpAt]);
  const [tourOn, setTourOn] = useState(() => !tourSeen());
  const [queryRef, setQueryRef] = useState('');
  const [query, setQuery] = useState<{ busy: boolean; data?: QueryData; error?: string }>({ busy: false });
  const [readProgress, setReadProgress] = useState<{ read: number; total: number } | null>(null);
  const queryShown = useShownBusy(query.busy);
  const [fileReading, setFileReading] = useState<{ name: string; now: boolean } | null>(null);
  const fileShown = useShownBusy(!!fileReading) || !!fileReading?.now;
  const [comparingNow, setComparingNow] = useState(false);
  const [idField, setIdField] = useState('');
  /** How the Customer ID field was decided (A4): by the file's IDs, the saved setup, or the person ('you' stands). */
  const [idChoice, setIdChoice] = useState<IdFieldChoice | null>(null);
  const [idByYou, setIdByYou] = useState(false);
  const chooseId = (f: string) => { setIdField(f); setIdByYou(true); };
  const [file, setFile] = useState<FileState | null>(null);
  /** A workbook with several sheets waits here until the person chooses one (A1): nothing is read, suggested or sent
   *  to AI from a sheet nobody chose. */
  const [book, setBook] = useState<Omit<FileState, 'sheet' | 'grid'> | null>(null);
  // The customer file comes from an upload or a SharePoint/OneDrive link (DEC-089); the link is kept in the saved setup.
  const [source, setSource] = useState<'upload' | 'sharepoint'>('upload');
  const [spLink, setSpLink] = useState('');
  const [spAccess, setSpAccess] = useState<SpAccess>({ token: '', session: null });
  const [fileError, setFileError] = useState('');
  // DEC-102: the name of a file that could not be read, shown where the file's state shows.
  const [fileFailed, setFileFailed] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [headerRow, setHeaderRow] = useState(1);
  const [idColumn, setIdColumn] = useState('');
  const [pairs, setPairs] = useState<Record<string, string>>({});
  /** Where each column pair came from, shown as "Paired by" (DEC-094); AI's pairs keep its reason. */
  const [pairBy, setPairBy] = useState<Record<string, { by: 'ai' | 'saved' | 'name' | 'you'; why?: string }>>({});
  const [dictionary, setDictionary] = useState<Record<string, Record<string, string>>>({});
  /** Confirmed readings of cells no rule could read (DEC-103), per field and cell text; saved with the setup. */
  const [readings, setReadings] = useState<CellReadings>({});
  const [view, setView] = useState<RunView | null>(null);
  const [comparedAt, setComparedAt] = useState(() => new Date());
  const [showSetup, setShowSetup] = useState(true);
  // Navigation (DEC-096): the setup the shown results ran with (results are out of date once it changes); a new
  // comparison under way (the next customer file, keeping the rest); a returning user who chose to start fresh.
  const [comparedWith, setComparedWith] = useState<SetupSig | null>(null);
  const [newRun, setNewRun] = useState(false);
  const [fresh, setFresh] = useState(false);
  // The last comparison, kept for this tab so a reload does not lose it (DEC-096). Restored results can be read and
  // exported; the customer file is not kept, so they are not written to TFS until a new comparison with the file.
  const resultStore = useMemo(() => (canRemember() ? createResultStore(`${ado.collectionUri}|${ado.project}`) : null), [ado]);
  const [restored, setRestored] = useState<{ fileName: string; sheetName: string; queryPath: string } | null>(null);
  const [kept, setKept] = useState(false);
  useEffect(() => {
    let live = true;
    void resultStore?.load().then((r) => {
      if (!live || !r) return;
      setView((v) => v ?? r.view);
      setComparedAt(new Date(r.comparedAt));
      setComparedWith(r.comparedWith);
      setRestored({ fileName: r.fileName, sheetName: r.sheetName, queryPath: r.queryPath });
      setQueryRef((q) => q || r.queryRef);
      setKept(true);
      setShowSetup(false);
    });
    return () => {
      live = false;
    };
  }, [resultStore]);

  const columns = useMemo(() => query.data?.columns ?? [], [query.data]);
  const pairable = columns.filter((c) => c.referenceName !== idField && c.referenceName !== 'System.Id' && c.referenceName !== 'System.WorkItemType');
  /** What AI may pair with (A3, A7): the query's fields but the work item type, each choice field with its values. */
  const studyFields = useMemo(() => {
    const specs = new Map(buildFieldSpecs(columns, columns.map((c) => c.referenceName), dictionary).map((x) => [x.field, x]));
    return columns.filter((c) => c.referenceName !== 'System.WorkItemType').map((c) => {
      const spec = specs.get(c.referenceName);
      return { referenceName: c.referenceName, name: c.name, allowed: spec?.allowedValues, pairs: dictionary[c.referenceName], multi: spec?.kind === 'multi' };
    });
  }, [columns, dictionary]);
  const headers = useMemo(() => (file ? headersOf(file.grid, headerRow) : []), [file, headerRow]);

  // The saved setup for this ADO project (DEC-081, DEC-082): loaded once, applied over the suggestions.
  const store = useMemo(() => restSetupStore(ado), [ado]);
  const saved = useRef<StoredSetup | null>(null);
  const [savedInfo, setSavedInfo] = useState<{ kind: 'loading' | 'none' | 'loaded' | 'error'; text?: string }>({ kind: 'loading' });
  const savedShown = useShownBusy(savedInfo.kind === 'loading');
  const [saveNote, setSaveNote] = useState<{ kind: 'ok' | 'off' | 'conflict' | 'error'; text: string } | null>(null);
  // U1: the extension's data storage is not there (not installed in this collection, or Azure DevOps Services):
  // said once, quietly; no more save attempts in this session.
  const [storeOff, setStoreOff] = useState(false);
  const STORE_OFF_TEXT = 'Setups are not saved here: the VCRM Sync extension is not installed in this collection';
  useEffect(() => {
    let live = true;
    store.load().then(
      (s) => {
        if (!live) return;
        saved.current = s;
        if (!s) return setSavedInfo({ kind: 'none' });
        setQueryRef((q) => q || s.setup.queryRef);
        lateSetup.current(); // a file read before the setup arrived is read again with its saved layout
        setDictionary((d) => ({ ...s.setup.valuePairs, ...d }));
        setReadings((r) => mergeReadings(s.setup.cellReadings ?? {}, r));
        if (s.setup.sourceLink && spOn) {
          setSpLink((l) => l || s.setup.sourceLink!);
          setSource('sharepoint');
        }
        setSavedInfo({ kind: 'loaded', text: `Loaded the saved setup for ${ado.project}, saved ${formatDateTime(s.setup.savedAt)}.` });
      },
      (err) => live && setSavedInfo({ kind: 'error', text: `The saved setup could not be loaded, so nothing was filled in. (${describeError(err).slice(0, 120)})` }),
    );
    return () => {
      live = false;
    };
  }, [store, ado.project, spOn]);

  /** Reads the current file again once the saved setup arrives, unless the person has already paired a column. */
  const lateSetup = useRef(() => {});
  lateSetup.current = () => {
    if (file && !Object.values(pairBy).some((p) => p.by === 'you')) suggest(file.grid);
  };

  function suggest(grid: SheetGrid, cols = columns, idf = idField) {
    const s = saved.current?.setup;
    const layout = s ? matchLayout(s.layouts, (r) => headersOf(grid, r)) : null;
    setLayoutKnown(!!layout); // a saved layout: no need to ask AI
    const hr = layout?.headerRow ?? suggestHeaderRow(grid) ?? 1;
    const hs = headersOf(grid, hr);
    setHeaderRow(hr);
    setIdColumn(layout?.idColumn ?? suggestIdColumn(hs) ?? '');
    const usable = cols.filter((c) => c.referenceName !== idf && c.referenceName !== 'System.Id');
    const next: Record<string, string> = Object.fromEntries(suggestPairs(hs, usable).map((p) => [p.header, p.field]));
    const by: Record<string, { by: 'saved' | 'name' }> = Object.fromEntries(Object.keys(next).map((h) => [h, { by: 'name' }]));
    // Saved column pairs win over name suggestions, for the headers this file has and fields this query has.
    for (const h of hs) {
      const f = s?.columnPairs[h];
      if (f !== undefined && (f === '' || usable.some((c) => c.referenceName === f))) {
        next[h] = f;
        by[h] = { by: 'saved' };
      }
    }
    setPairs(next);
    setPairBy(by);
  }

  async function saveSetup(force = false, dict = dictionary) {
    if (storeOff) {
      setSaveNote({ kind: 'off', text: STORE_OFF_TEXT });
      return;
    }
    const layout = { headers: headers.filter(Boolean), headerRow, idColumn };
    const run = { queryRef: queryRef.trim(), idField, valuePairs: dict, cellReadings: readings, columnPairs: Object.fromEntries(headers.filter((h) => h && h !== idColumn).map((h) => [h, pairs[h] ?? ''])), layout, sourceLink: file?.sp ? spLink.trim() : undefined };
    try {
      if (force) saved.current = await store.load(); // take the newer version's etag, then save over it knowingly
      const merged = mergeSetup(saved.current?.setup ?? null, run, new Date());
      const etag = await store.save(merged, saved.current?.etag || null);
      saved.current = { setup: merged, etag };
      setDictFailure(null); // the dictionary went with it
      setSaveNote({ kind: 'ok', text: `Setup saved for ${ado.project}` }); // shown under the summary bar, so no toast
    } catch (err) {
      // The pairs went unsaved too: the dictionary says so until a save succeeds (VCRM-E03).
      if (!(err instanceof AdoHttpError && err.status === 404) && countDictChanges(saved.current?.setup.valuePairs ?? {}, { draft: dict, removed: {} })) {
        setDictFailure({ text: `Azure DevOps did not save the setup, so these pairs apply to this session only. Save again to keep them for ${ado.project}.`, detail: describeError(err) });
      }
      if (err instanceof SetupConflictError) setSaveNote({ kind: 'conflict', text: `${err.message} Your comparison ran; your setup was not saved.` });
      else if (err instanceof AdoHttpError && err.status === 404) {
        setStoreOff(true);
        setSaveNote({ kind: 'off', text: STORE_OFF_TEXT });
      } else setSaveNote({ kind: 'error', text: `The setup could not be saved; the comparison is not affected. (${describeError(err).slice(0, 120)})` });
    }
  }

  // The project's queries and its Customer ID fields, read once when the workspace opens (as in DocGen).
  const [catalog, setCatalog] = useState<{ loading: boolean; queries: QueryEntry[]; cut: boolean; error: string }>({ loading: true, queries: [], cut: false, error: '' });
  const [projectIdFields, setProjectIdFields] = useState<{ loading: boolean; fields: FieldRef[]; all: FieldRef[]; error: string }>({ loading: true, fields: [], all: [], error: '' });
  const fieldsShown = useShownBusy(projectIdFields.loading);
  useEffect(() => {
    let live = true;
    listQueries(ado).then(
      (r) => live && setCatalog({ loading: false, queries: r.queries, cut: r.cut, error: '' }),
      (err) => live && setCatalog({ loading: false, queries: [], cut: false, error: `The project's queries could not be listed; you can still paste a query path or link. (${describeError(err).slice(0, 100)})` }),
    );
    projectFields(ado).then(
      (r) => live && setProjectIdFields({ loading: false, fields: r.customerIdFields, all: r.fields, error: '' }),
      (err) => live && setProjectIdFields({ loading: false, fields: [], all: [], error: describeError(err).slice(0, 100) }),
    );
    return () => {
      live = false;
    };
  }, [ado]);

  /** A4: the Customer ID field by how many of the file's IDs each candidate holds; never just the first listed. */
  function decideIdField(data: QueryData, rows = mapped?.customer): IdFieldChoice {
    const fileIds = rows?.length ? rows.map((r) => r.id ?? '') : null;
    return chooseIdField(data.idFields, (f) => data.retrieval.items.map((i) => fieldText(i.fields[f])), fileIds, saved.current?.setup.idField);
  }

  async function readQuery(ref = queryRef) {
    setQuery({ busy: true });
    setReadProgress(null);
    try {
      const data = await loadQuery(ado, ref.trim(), (read, total) => setReadProgress({ read, total }));
      setQuery({ busy: false, data });
      setEditQuery(false);
      setQueryRef(data.retrieval.query.path || ref.trim()); // a pasted link or ID reads back as the query's path
      const c = decideIdField(data);
      setIdChoice(c);
      setIdByYou(false);
      setIdField(c.field);
      if (file) suggest(file.grid, data.columns, c.field);
    } catch (err) {
      setQuery({ busy: false, error: describeError(err) });
    }
    setReadProgress(null);
  }

  async function pickFile(f: File | undefined) {
    setFileError('');
    if (!f) return;
    await loadFile(f.name, f.size, () => f.arrayBuffer());
  }

  /** From SharePoint or OneDrive: the latest version, read like an upload. */
  async function pickSharePointFile(sp: SpFile, bytes: ArrayBuffer) {
    setFileError('');
    await loadFile(sp.name, bytes.byteLength, async () => bytes, sp);
  }

  async function loadFile(name: string, size: number, bytes: () => Promise<ArrayBuffer>, sp?: SpFile) {
    // A file that can't be read leaves the current file and results as they are (UX review VCRM-03): only a file
    // that reads replaces them.
    setFileFailed('');
    if (size === 0) {
      setFileError(`${name} is empty. Choose the customer's VCRM file.`);
      setFileFailed(name);
      return;
    }
    // A large workbook is parsed on this thread: say so first, and let that paint before the parse starts.
    const big = size > 512 * 1024;
    setFileReading({ name, now: big });
    if (big) await nextPaint();
    try {
      const data = await bytes();
      const wrong = workbookFormatProblem(name, data);
      if (wrong) {
        setFileError(`${wrong} It may be damaged or another kind of file. Choose the customer's VCRM workbook.`);
        setFileFailed(name);
        setFileReading(null);
        return;
      }
      const wb = readWorkbook(data);
      if (view) dropResults(); // results belong to the file they compared (DEC-096)
      setNewRun(false);
      setLeftOut([]);
      if (wb.sheets.length > 1) {
        setFile(null);
        setBook({ name, wb, sp });
        setEditFile(true);
      } else {
        const sheet = wb.sheets[0];
        const grid = wb.grid(sheet);
        setBook(null);
        setFile({ name, wb, sheet, grid, sp });
        setEditFile(false);
        suggest(grid);
      }
    } catch (err) {
      setFileError(`${name} could not be read as an Excel workbook or CSV file. It may be damaged or in another format. (${describeError(err)})`);
      setFileFailed(name);
    }
    setFileReading(null);
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    void pickFile(e.dataTransfer.files[0]);
  }

  /** The first sheet choice of a workbook with several sheets. */
  function chooseSheet(sheet: string) {
    if (!book || !sheet) return;
    const grid = book.wb.grid(sheet);
    setFile({ ...book, sheet, grid });
    setBook(null);
    setEditFile(false);
    suggest(grid);
  }

  function pickSheet(sheet: string) {
    if (!file) return;
    const grid = file.wb.grid(sheet);
    if (view && sheet !== file.sheet) dropResults();
    setFile({ ...file, sheet, grid });
    suggest(grid);
  }

  /** The first non-empty value under a header, shown as an example next to each column pair. */
  function sampleOf(header: string): string {
    if (!file) return '';
    const i = headers.indexOf(header);
    for (let r = headerRow - file.grid.firstRow + 1; r < file.grid.rows.length; r++) if (file.grid.rows[r]?.[i]?.trim()) return file.grid.rows[r][i];
    return '';
  }

  const pairList = Object.entries(pairs).filter(([h, f]) => f && h !== idColumn).map(([header, field]) => ({ header, field }));
  const mapped = useMemo(() => (file && idColumn ? applyMapping(file.grid, { headerRow, idColumn, pairs: pairList }) : null), [file, idColumn, headerRow, JSON.stringify(pairList)]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cells are read before their codes are listed (DEC-103): a note is never offered as a code, and a cell no rule could
  // read waits in the reading list instead of appearing as one long code.
  const readSpecs = useMemo(() => buildFieldSpecs(columns, pairList.map((p) => p.field), dictionary), [columns, JSON.stringify(pairList), dictionary]); // eslint-disable-line react-hooks/exhaustive-deps
  const readRows = useMemo(() => (mapped ? readCustomerCells(mapped.customer, readSpecs, readings) : null), [mapped, readSpecs, readings]);
  const cellsToRead = useMemo(() => (mapped ? cellsNeedingReading(mapped.customer, readSpecs, readings) : []), [mapped, readSpecs, readings]);
  const pending = useMemo(() => (readRows ? valuesNeedingPairs(readRows, buildFieldSpecs(columns, pairList.map((p) => p.field), {})) : {}), [readRows, columns]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each field's acceptable values, as fetched from ADO and resolved once (the picklist, the multivalue control's own
  // Values): the same list for every picker, suggestion and check, so a value chosen here is never refused later (DEC-098).
  const fieldLists = useMemo(() => new Map(buildFieldSpecs(columns, columns.map((c) => c.referenceName), {}).map((sp) => [sp.field, sp.allowedValues ?? []])), [columns]);
  const listOf = (field: string) => fieldLists.get(field) ?? [];
  /** A saved pair that leads to a value the field's list no longer holds: it needs pairing again. */
  const stalePair = (field: string, code: string) => isStalePair(dictionary[field]?.[code], listOf(field));
  const needsPair = (field: string, code: string) => !dictionary[field]?.[code] || stalePair(field, code);
  const unpairedValues = Object.entries(pending).reduce((n, [f, vs]) => n + vs.filter((v) => needsPair(f, v.value)).length, 0);
  const ready = !!query.data && !!idField && !!mapped && mapped.customer.length > 0;
  // A4: once the file's IDs are known, the field is decided again from them, unless the person chose it.
  useEffect(() => {
    if (!query.data || idByYou || !mapped?.customer.length) return;
    const c = decideIdField(query.data, mapped.customer);
    setIdChoice(c);
    setIdField(c.field);
  }, [query.data, mapped?.customer, idByYou]); // eslint-disable-line react-hooks/exhaustive-deps
  const labels = Object.fromEntries(columns.map((c) => [c.referenceName, c.name]));
  const idNote = idChoice && !idByYou && query.data ? (() => {
    const [a, b] = idChoice.scores;
    const name = (f: string) => labels[f] ?? f;
    if (idChoice.by === 'overlap') return <p className="note" id="id-why">{name(a.referenceName)} holds {plural(a.overlap, 'ID')} of the file{b ? `; ${name(b.referenceName)} holds ${fmt(b.overlap)}` : ''}. Chosen for that.</p>;
    if (idChoice.by === 'ask') return <p className="warn-text hang" id="id-why"><Icon name="warning" filled size={16} /><span>Choose the field that holds the Customer ID.{mapped?.customer.length ? ` No field clearly holds the file's IDs (${idChoice.scores.map((x) => `${name(x.referenceName)}: ${fmt(x.overlap)}`).join(', ')}).` : ''}</span></p>;
    return null;
  })() : null;
  // A3: each column says where its values come from and how many; the query says which type gave them and what
  // could not be read. Nothing about the metadata is decided silently.
  const meta = query.data?.meta;
  const cascadedFields = cascadedTargetFields(query.data?.manifest ?? null);
  const queryColumns = columns.filter((c) => c.referenceName !== 'System.Id').map((c) => {
    const from = valuesFrom(c, listOf(c.referenceName), meta?.workItemType, cascadedFields.includes(c.referenceName));
    return (
      <li key={c.referenceName} className={c.referenceName === idField ? 'key' : undefined}>
        {c.referenceName === idField ? <><Icon name="checkmark_circle" size={16} />{c.name}<span className="sr"> (the Customer ID)</span></> : c.name}
        {from && <span className="muted values-from"> · values from {from}</span>}
      </li>
    );
  });
  const metaNote = meta && (meta.types.length > 1 || meta.problems.length > 0) ? (
    <div className="meta-note" id="query-meta">
      {meta.types.length > 1 && <p className="warn-text hang"><Icon name="warning" filled size={16} /><span>The query holds {listWords(meta.types.map(([t, n]) => `${plural(n, t)}`))}. Allowed values come from <b>{meta.workItemType}</b>, the most common type.</span></p>}
      {meta.problems.map((m) => <p key={m} className="warn-text hang"><Icon name="warning" filled size={16} /><span>{m}</span></p>)}
    </div>
  ) : null;
  /** The setup as it is now, in the parts a comparison depends on (DEC-096). */
  const setupNow = (dict = dictionary, data = query.data): SetupSig => ({
    query: data?.retrieval.query.path || queryRef.trim(), idField, headerRow, idColumn,
    pairs: Object.fromEntries(pairList.map((p) => [p.header, p.field])), dictionary: dict, readings,
  });
  // Restored results have no file in memory: they are marked as restored, not as out of date.
  const changes = view && comparedWith && !restored ? setupChanges(comparedWith, setupNow()) : [];
  const stale = changes.length > 0;
  /** The change mark of a step: the parts of the setup it holds that changed after the last comparison (DEC-096). */
  const changedIn = (parts: SetupPart[]) => listWords(changes.filter((c) => parts.includes(c.part)).map((c) => c.label)) || undefined;

  // The calmer setup (DEC-091, mockup M08): finished steps collapse to a summary with Change; what the app worked out
  // is one sentence; only open questions are asked; likely value pairs are offered to accept, never applied by themselves.
  const [editQuery, setEditQuery] = useState(false);
  const [editFile, setEditFile] = useState(false);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const freeFieldSpecs = useMemo(() => buildFieldSpecs(columns, pairable.map((c) => c.referenceName), {}), [columns, idField]); // eslint-disable-line react-hooks/exhaustive-deps
  const columnQuestions = useMemo(() => {
    if (!file || !query.data || !idColumn) return [];
    const used = new Set(Object.values(pairs).filter(Boolean));
    const free = freeFieldSpecs.filter((x) => !used.has(x.field)).map((x) => ({ referenceName: x.field, name: labels[x.field] ?? x.field, kind: x.kind, allowedValues: x.allowedValues }));
    const below = file.grid.rows.slice(headerRow - file.grid.firstRow + 1);
    return headers
      .filter((h) => h && h !== idColumn && !pairs[h] && !leftOut.includes(h))
      .map((h) => ({ header: h, field: suggestColumnField(below.map((r) => r[headers.indexOf(h)] ?? ''), free) }))
      .filter((q): q is { header: string; field: string } => !!q.field);
  }, [file, query.data, idColumn, headerRow, headers, pairs, leftOut, freeFieldSpecs]); // eslint-disable-line react-hooks/exhaustive-deps
  const codes = Object.entries(pending).flatMap(([field, vs]) => {
    const allowed = listOf(field);
    return vs.filter((v) => needsPair(field, v.value)).map((v) => {
      const stale = stalePair(field, v.value) ? dictionary[field]![v.value] : undefined;
      // A stale pair is asked again, never re-suggested silently: the PM chose it once.
      return { field, code: v.value, rows: v.rows, allowed, stale, to: stale ? undefined : suggestValue(v.value, allowed) };
    });
  });
  const suggestedCodes = codes.filter((c) => c.to);
  const codeQuestions = codes.filter((c) => !c.to);
  /** Accepts the offered pairs, each checked again against its field's list as it is now; a stale one is skipped and said. */
  const [skippedNote, setSkippedNote] = useState('');
  const acceptSuggestions = () => {
    const fresh = suggestedCodes.filter((c) => listOf(c.field).includes(c.to!) && suggestValue(c.code, listOf(c.field)) === c.to);
    const skipped = suggestedCodes.length - fresh.length;
    setSkippedNote(skipped ? `${skipped} ${skipped === 1 ? 'suggestion no longer matches its field\'s values' : 'suggestions no longer match their fields\' values'}; not accepted.` : '');
    setDictionary((d) => {
      const next = { ...d };
      for (const c of fresh) next[c.field] = { ...(next[c.field] ?? {}), [c.code]: c.to! };
      return next;
    });
  };
  const confirmReading = (field: string, cell: string, reading: CellReading) => setReadings((r) => ({ ...r, [field]: { ...(r[field] ?? {}), [cell]: reading } }));
  const pickup = !fresh && !view && !!saved.current && savedInfo.kind === 'loaded' && !query.data && !query.busy && !file;
  /** In a new comparison the file step asks for the next file: the drop shows empty (DEC-096). */
  const dropFile = newRun ? null : file;
  /** "Start fresh" (DEC-096): nothing prefilled from the saved setup, which is kept; the project's dictionary still applies. */
  function startFresh() {
    setFresh(true);
    setQueryRef('');
    setSpLink('');
    setSource('upload');
  }
  const layoutNeedsReview = !idColumn || !mapped?.customer.length || columnQuestions.length > 0;
  const nextStep = !query.data ? 'Next: choose the TFS query.' : !file ? 'Next: choose the customer file.' : !idColumn ? 'Next: choose the Customer ID column.' : !idField ? 'Next: choose the field that holds the Customer ID.'
    : !mapped?.customer.length ? 'The sheet has no rows under the header row.'
    : columnQuestions.length ? `Next: pair the ${columnQuestions[0].header} column, or leave it out.`
    : suggestedCodes.length ? `Next: check ${plural(suggestedCodes.length, 'suggested value pair')}.`
    : cellsToRead.length ? `Next: read ${plural(cellsToRead.length, 'cell')} under Customer codes.` : null;

  // The dictionary drawer (task 6, DEC-087): every field with saved pairs or codes in the file that need one.
  const [dictOpen, setDictOpen] = useState(false);
  const [dictDraft, setDictDraft] = useState<DictDraft | null>(null);
  // VCRM-E03: the session uses pairs the project does not have until a save succeeds, also across reopening.
  const [dictFailure, setDictFailure] = useState<DictFailure | null>(null);
  /** Discard after a failed save: back to the project's saved pairs, in the draft and in this session. */
  function discardDictionary() {
    const last = saved.current?.setup.valuePairs ?? {};
    setDictionary(last);
    setDictDraft({ draft: last, removed: {} });
    setDictFailure(null);
  }
  const dictFields = useMemo<DictField[]>(() => {
    const refs = [...new Set([...Object.keys(dictionary).filter((f) => Object.keys(dictionary[f]).length), ...Object.keys(pending)])];
    const specs = buildFieldSpecs(columns, refs, {});
    return refs.map((field) => {
      const spec = specs.find((x) => x.field === field);
      return {
        field,
        label: columns.find((c) => c.referenceName === field)?.name ?? field,
        allowed: spec?.allowedValues ?? [],
        open: !!spec?.openValues,
        usage: readRows && spec ? valueUsage(readRows, spec) : undefined,
        unpaired: (pending[field] ?? []).map((v) => v.value),
      };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [dictionary, pending, columns, readRows]);
  const dictPairs = Object.values(dictionary).reduce((n, m) => n + Object.keys(m).length, 0);
  function openDictionary() {
    setDictDraft((d) => (d && countDictChanges(dictionary, d) ? rebaseDraft(dictionary, d) : { draft: dictionary, removed: {} }));
    setDictOpen(true);
  }
  /** Saves the whole dictionary into the project's setup at once (DEC-087), with the setup's version check. */
  async function saveDictionary(dict: Dict, force = false): Promise<DictSaveResult> {
    setDictionary(dict);
    setDictDraft({ draft: dict, removed: {} });
    if (storeOff) return { ok: true, text: 'Pairs applied for this session.' };
    try {
      if (force) saved.current = await store.load();
      const base = saved.current?.setup ?? { version: 1 as const, queryRef: queryRef.trim(), idField, valuePairs: {}, columnPairs: {}, layouts: [], savedAt: '' };
      const next = withValuePairs(base, dict, new Date());
      const etag = await store.save(next, saved.current?.etag || null);
      saved.current = { setup: next, etag };
      setDictFailure(null);
      toast(`Dictionary saved for ${ado.project}`);
      return { ok: true, text: `Dictionary saved for ${ado.project}.` };
    } catch (err) {
      if (err instanceof AdoHttpError && err.status === 404) {
        setStoreOff(true);
        return { ok: true, text: `Pairs applied for this session. ${STORE_OFF_TEXT}.` };
      }
      const failure: DictFailure = err instanceof SetupConflictError
        ? { text: `${err.message} Your pairs apply to this session; they were not saved.`, conflict: true }
        : { text: `${isUnreachable(err) ? 'Azure DevOps could not be reached.' : 'Azure DevOps did not save it.'} Your pairs apply to this session only. Save again to keep them for ${ado.project}.`, detail: describeError(err) };
      setDictFailure(failure);
      return { ok: false, ...failure };
    }
  }

  /**
   * Compare from the button. The comparison runs on this thread, so a large
   * one says "Comparing…" first and lets that paint (the work itself would
   * hold back a delayed indicator). A normal one runs at once: the button's
   * press is already on screen from the mouse-down.
   */
  async function runCompare() {
    const heavy = (mapped?.customer.length ?? 0) + (query.data?.retrieval.items.length ?? 0) > 1000;
    if (heavy) {
      setComparingNow(true);
      await nextPaint();
    }
    try {
      compare();
    } finally {
      if (heavy) setComparingNow(false);
    }
    // DEC-102: after an explicit Compare the focus goes to the results heading (the beam acknowledges the run).
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('results-title')?.focus()));
  }

  function compare(dict = dictionary, data = query.data, keepUpdateRun = false) {
    if (!data || !mapped) return;
    const cols = data.columns;
    const specs = buildFieldSpecs(cols, pairList.map((p) => p.field), dict);
    const tfs = toTfsItems(data.retrieval.items, idField);
    const customer = readCustomerCells(mapped.customer, specs, readings);
    const out = compareRun({ customer, tfs, fields: specs, retrieval: data.retrieval.retrieval, availableFields: cols.map((c) => c.referenceName), manifest: data.manifest });
    const v = toView(out, customer, tfs, specs, Object.fromEntries(cols.map((c) => [c.referenceName, c.name])));
    const note = notComparedNote(columnsNotCompared(cols, pairList.map((p) => p.field), idField));
    const shown = note ? { ...v, runNotes: [...v.runNotes, note] } : v;
    const ranWith = setupNow(dict, data);
    const at = new Date();
    setView(shown);
    setComparedWith(ranWith);
    setNewRun(false);
    setRestored(null);
    setComparedAt(at);
    if (resultStore && file) {
      void resultStore.save({ version: 1, view: shown, comparedAt: at.toISOString(), comparedWith: ranWith, fileName: file.name, sheetName: file.sheet, queryPath: data.retrieval.query.path, queryRef: queryRef.trim() || data.retrieval.query.path }).then(setKept);
    }
    setShowSetup(false);
    setSaveNote(null);
    if (!keepUpdateRun) {
      setOutcomes({});
      setLastRun(null);
      setRuleRefusals([]);
    }
    void saveSetup(false, dict);
  }

  /** Another file or sheet: the results compared the earlier one, so they go (DEC-096). */
  function dropResults() {
    setView(null);
    setComparedWith(null);
    setRestored(null);
    resultStore?.clear();
    setKept(false);
    setOutcomes({});
    setLastRun(null);
    setRuleRefusals([]);
  }
  /** "New comparison" (DEC-096): the next customer file, keeping the query, column pairs and dictionary. */
  /** Restored results: the setup reads the query again, since only the results were kept. */
  function openSetup() {
    if (restored && !query.data && !query.busy && queryRef.trim()) void readQuery();
    setShowSetup(true);
  }
  function newComparison() {
    setFileError('');
    setFileFailed('');
    openSetup();
    setNewRun(true);
    setEditFile(true);
    setShowSetup(true);
  }
  function keepResults() {
    setFileError('');
    setFileFailed('');
    setNewRun(false);
    setEditFile(false);
    setShowSetup(false);
  }

  // Updating TFS (DEC-084, DEC-085): one item at a time, each outcome shown as it lands.
  const [outcomes, setOutcomes] = useState<Record<string, UpdateOutcome>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [comparing, setComparing] = useState(false);
  // Reading TFS again failed (VCRM-E02, E04): why, in a few words, shown beside the action that retries it.
  const [readFail, setReadFail] = useState('');
  // VCRM-E02: results from before a confirmed update; no writes from them until new query data arrives.
  const [tfsOutdated, setTfsOutdated] = useState(false);
  useEffect(() => setTfsOutdated(false), [query.data]);
  const [lastRun, setLastRun] = useState<UpdateRun | null>(null);
  // The rule refusals of the updates since this comparison (DEC-100): the report lists them even after the banner goes.
  const [ruleRefusals, setRuleRefusals] = useState<RuleRefusal[]>([]);
  const stopUpdate = useRef<AbortController | null>(null);
  const noteRuleRefusals = (done: UpdateRun['items']) =>
    setRuleRefusals((prev) => [...prev.filter((p) => !done.some((d) => d.customerId === p.customerId)), ...done.flatMap((i) => (i.outcome.kind === 'failed' && i.outcome.rule ? [{ customerId: i.customerId, workItem: i.workItem, reason: i.outcome.reason }] : []))]);
  const noteFor = (i: UpdateItem) => historyNote(file?.name ?? 'the customer file', formatDateTime(comparedAt.toISOString()), i.writes.map((w) => w.label));
  /** ADO's dry run for the confirmation (DEC-100): the same patch with validateOnly, nothing saved. */
  async function runCheck(items: UpdateItem[], onOutcome: (key: string, o: CheckOutcome) => void, signal: AbortSignal) {
    await checkAll(ado, items, noteFor, (key, o) => onOutcome(key, o), signal);
  }
  async function runUpdate(items: UpdateItem[], refused: Refusal[] = []) {
    const rowByKey = new Map(view?.rows.map((r) => [r.key, r]));
    const entry = (key: string, outcome: UpdateOutcome) => {
      const row = rowByKey.get(key);
      return { key, outcome, workItem: row?.workItem, customerId: row?.customerId ?? key };
    };
    // What the dry run refused is listed with the results, and never sent.
    const done: UpdateRun['items'] = refused.map((r) => ({ ...entry(r.key, r.outcome), known: true }));
    if (refused.length) setOutcomes((prev) => ({ ...prev, ...Object.fromEntries(refused.map((r) => [r.key, r.outcome])) }));
    if (!items.length) {
      setLastRun({ items: done, stopped: false }); // nothing written, so nothing read again
      noteRuleRefusals(done);
      return;
    }
    stopUpdate.current = new AbortController();
    setProgress({ done: 0, total: items.length });
    await updateAll(ado, items, noteFor, (key, o, n) => {
      done.push(entry(key, o));
      setOutcomes((prev) => ({ ...prev, [key]: o }));
      setProgress({ done: n, total: items.length });
    }, stopUpdate.current.signal);
    setProgress(null);
    setLastRun({ items: done, stopped: done.length - refused.length < items.length });
    noteRuleRefusals(done);
    const updatedCount = done.filter((d) => d.outcome.kind === 'updated').length;
    if (updatedCount) toast(`${updatedCount} work item${updatedCount === 1 ? '' : 's'} updated in TFS`);
    // U6: read TFS again right away, so updated items show as they are now; refused items keep their outcome.
    // If that read fails, the write outcomes stand and the results are marked as from before the update (VCRM-E02).
    const after = afterReread(done, await compareAgain(true));
    if (after.outcomes) setOutcomes(after.outcomes);
    if (after.tfsOutdated) setTfsOutdated(true);
    setLastRun((r) => r && { ...r, refresh: after.refresh });
  }
  /** After a fresh read: updated items now show as TFS has them, so only the other outcomes stay on their rows. */
  function afterFreshRead() {
    setOutcomes((prev) => Object.fromEntries(Object.entries(prev).filter(([, o]) => o.kind !== 'updated')));
    setLastRun((r) => r && { ...r, refresh: 'read' });
  }
  /** Reads the query again and compares with the same setup, so the results show TFS as it is now. False when it failed. */
  async function compareAgain(keepUpdateRun = false): Promise<boolean> {
    setComparing(true);
    try {
      const data = await loadQuery(ado, queryRef.trim(), undefined, query.data);
      setQuery({ busy: false, data });
      compare(dictionary, data, keepUpdateRun);
      setReadFail('');
      return true;
    } catch (err) {
      // loadQuery wraps ADO's error with its own explanation; a gateway or network failure gets the short form.
      const cause = err instanceof Error && err.cause ? err.cause : err;
      setReadFail(isUnreachable(cause) ? `Azure DevOps did not answer (${adoErrorCode(cause)}).` : describeError(err));
      return false;
    } finally {
      setComparing(false);
    }
  }
  /** "Read TFS again" (VCRM-E02) and "Retry TFS read" (VCRM-E04): only reads, then compares with the same file and setup. */
  async function readTfsAgain() {
    if (!(await compareAgain(true))) return;
    afterFreshRead();
    requestAnimationFrame(() => document.getElementById('results-title')?.focus());
  }

  const [layoutKnown, setLayoutKnown] = useState(false);
  /** AI layout suggestions (task 5, DEC-090), already checked against the sheet: applied over the current choices; returns the undo. */
  /**
   * A7: applies AI's reading except pairs kept for review, and never over a column the person paired themselves; those
   * differing from AI's are returned as kept. The undo restores the setup as it was.
   */
  function applyStudy(r: StudyResult): StudyApplied {
    const before = { headerRow, idColumn, pairs, pairBy };
    if (r.headerRow !== undefined) setHeaderRow(r.headerRow);
    if (r.idColumn) setIdColumn(r.idColumn);
    const mine = (h: string) => pairBy[h]?.by === 'you';
    const applied = r.pairs.filter((x) => !x.review && !mine(x.header));
    const kept = r.pairs.filter((x) => !x.review && mine(x.header) && (pairs[x.header] ?? '') !== x.field).map((x) => x.header);
    setPairs((p) => ({ ...p, ...Object.fromEntries(applied.map((x) => [x.header, x.field])) }));
    setPairBy((b) => ({ ...b, ...Object.fromEntries(applied.filter((x) => x.field).map((x) => [x.header, { by: 'ai' as const, why: x.reason }])) }));
    return { applied: applied.map((x) => x.header), kept, undo: () => {
      setHeaderRow(before.headerRow);
      setIdColumn(before.idColumn);
      setPairs(before.pairs);
      setPairBy(before.pairBy);
    } };
  }

  /** From the inspector (task 9): pair a customer value, then compare again with the pair in place. */
  function addPair(field: string, value: string, to: string) {
    const dict = { ...dictionary, [field]: { ...(dictionary[field] ?? {}), [value]: to } };
    setDictionary(dict);
    compare(dict);
  }

  const setPair = (header: string, field: string) => {
    setPairs((p) => ({ ...p, [header]: field }));
    setPairBy((b) => ({ ...b, [header]: { by: 'you' } }));
  };
  const setValue = (field: string, value: string, to: string) =>
    setDictionary((d) => {
      const next = { ...(d[field] ?? {}) };
      if (to) next[value] = to;
      else delete next[value];
      return { ...d, [field]: next };
    });
  const problemText = (kind: string, header: string) =>
    kind === 'id-column-not-found' ? `There is no "${header}" column in row ${headerRow}.` : kind === 'header-ambiguous' ? `"${header}" appears twice in row ${headerRow}; it is not compared.` : `There is no "${header}" column any more.`;

  const setup = (
    // data-saved: whether the saved setup has loaded ("loading", "none", "loaded", "error"); tests wait on it.
    <main className="steps" data-saved={savedInfo.kind}>
      <Trail at="setup" results={!view ? 'none' : stale ? 'stale' : 'current'} onSetup={() => undefined} onResults={() => setShowSetup(false)} />
      <header className="steps-head">
        <h1>Compare a customer VCRM with TFS</h1>
        <p>See what matches, what changed, and what is only on one side. TFS changes only if you choose to update it.</p>
        {/* One line kept for the saved-setup status, so the steps do not jump when it arrives or goes. */}
        <div className="head-status">
          {(savedInfo.kind === 'error' || (savedInfo.kind === 'loaded' && !pickup)) && !storeOff && <p className={savedInfo.kind === 'error' ? 'warn-text' : 'muted'} role="status" id="saved-status">{fresh && savedInfo.kind === 'loaded' ? `Starting fresh. The dictionary of ${ado.project} still applies; the saved setup is kept.` : savedInfo.text}</p>}
          {savedShown && <p className="muted" role="status" id="saved-loading"><Spinner size={12} /> Loading the saved setup for {ado.project}…</p>}
          {storeOff && <p className="muted" role="status" id="saved-status">{STORE_OFF_TEXT} (or this is Azure DevOps Services). Your choices last for this session.</p>}
        </div>
      </header>
      {/* A returning user: two clear starts, the steps once one is chosen (DEC-091, DEC-096; M11 variant B). */}
      {pickup && saved.current && (() => {
        const s = saved.current.setup;
        const name = s.queryRef.split('/').pop();
        const colPairs = Object.values(s.columnPairs).filter(Boolean).length;
        const valuePairs = Object.values(s.valuePairs).reduce((n, m) => n + Object.keys(m).length, 0);
        return (
          <section className="choose" aria-labelledby="choose-title">
            <h2 id="choose-title">How do you want to start?</h2>
            <div className="options">
              <button type="button" className="option primary-option" id="pickup-continue" onClick={() => { if (s.sourceLink && spOn) setSource('sharepoint'); void readQuery(s.queryRef); }}>
                <span className="opt-title"><Icon name="history" />Continue with {name}</span>
                <span className="muted">Last setup in {ado.project}, saved {formatDateTime(s.savedAt)}.</span>
                <span className="keeps"><Icon name="text_bullet_list_tree" size={16} />The query <Icon name="column-pair" size={16} />{plural(colPairs, 'column pair')} <Icon name="book_letter" size={16} />Dictionary, {plural(valuePairs, 'pair')}{s.sourceLink && spOn ? <><Icon name="cloud" size={16} />The SharePoint link</> : null}</span>
                <span className="note">Then add the new customer file.</span>
              </button>
              <button type="button" className="option" id="pickup-fresh" onClick={startFresh}>
                <span className="opt-title"><Icon name="vcrm-file" />Start fresh</span>
                <span className="muted">Choose any query and file.</span>
                <span className="note">The dictionary of {ado.project} still applies. The saved setup is kept.</span>
              </button>
            </div>
          </section>
        );
      })()}
      {/* After "New comparison" (DEC-096): what is kept, said once, and the way back. */}
      {newRun && view && (
        <section className="kept" aria-labelledby="kept-title" id="kept">
          <div>
            <h2 id="kept-title"><Icon name="vcrm-file" />New comparison</h2>
            {restored ? (
              <p>Kept from the last one: the query <b>{query.data?.retrieval.query.name ?? queryRef}</b> and the <b>dictionary</b>. The column pairs come back from the saved setup when the file's layout matches. Choose the customer file to compare.</p>
            ) : <p>Kept from the last one: the query <b>{query.data?.retrieval.query.name ?? queryRef}</b>, <b>{plural(pairList.length, 'column pair')}</b> and the <b>dictionary</b> ({plural(Object.values(dictionary).reduce((n, m) => n + Object.keys(m).length, 0), 'value pair')}). Choose the customer file to compare.</p>}
          </div>
          <button type="button" className="btn" onClick={keepResults}>Keep the current results</button>
        </section>
      )}
      {/* At the start only the two inputs, side by side (DEC-091); the reading and the codes follow once a file is chosen. */}
      {!pickup && <ol className={!query.data && !file ? 'step-list two-up' : 'step-list'}>
        <Step id="step-query" changed={changedIn(['query', 'id'])} n={1} icon="text_bullet_list_tree" title="TFS query" info={{ topic: 'query', text: 'The work items it returns are compared; its columns are the fields compared.' }} state={query.data ? (query.data.retrieval.unread.length ? 'attention' : 'done') : 'todo'} onChange={() => setEditQuery(true)}
          summary={query.data && idField && !editQuery && !query.busy ? (
            <>
              <p className="summary-line" role="status" id="query-status">
                <b>{query.data.retrieval.query.name}</b> · {plural(query.data.retrieval.retrieval.returnedIds.length, 'work item')} · matched on <b>{labels[idField] ?? idField}</b>
                {query.data.retrieval.unread.length > 0 && <span className="warn-text"> · {plural(query.data.retrieval.unread.length, 'item')} could not be read</span>}
              </p>
              {metaNote}
              <details className="more">
                <summary>Query details</summary>
                <ul className="col-check" aria-label="Query columns">
                  {queryColumns}
                </ul>
                <label className="field" htmlFor="id-field" style={{ maxWidth: 320 }}>
                  Field that holds the Customer ID
                  <select id="id-field" value={idField} required onChange={(e) => chooseId(e.target.value)}>
                    {!idField && <option value="">Choose the field that holds the Customer ID</option>}
                    {query.data.idFields.map((f) => <option key={f} value={f}>{labels[f] ?? f}</option>)}
                  </select>
                </label>
                {idNote}
              </details>
            </>
          ) : undefined}>
          <p className={projectIdFields.fields.length || projectIdFields.loading ? 'muted' : 'warn-text'} role="status" id="project-fields">
            {projectIdFields.loading ? <>{fieldsShown && <Spinner size={12} />} Checking the fields of {ado.project}…</>
              : projectIdFields.error ? `The fields of ${ado.project} could not be checked (${projectIdFields.error}).`
              : projectIdFields.fields.length === 1 ? <>Customer ID field in {ado.project}: <b>{projectIdFields.fields[0].name}</b> <span className="mono">({projectIdFields.fields[0].referenceName})</span>.</>
              : projectIdFields.fields.length > 1 ? <>Fields in {ado.project} that can hold the Customer ID: <b>{projectIdFields.fields.map((f) => `${f.name} (${f.referenceName})`).join(', ')}</b>. Pick the one your query uses after reading it.</>
              : <><Icon name="warning" size={16} /> {ado.project} has no field that looks like a Customer ID. The comparison matches on it: add one to the requirement work item type first.</>}
          </p>
          {/* One line: the picker shrinks rather than push the button under it, where its list would cover it. */}
          <div className="inline qp-row">
            <div className="qp-wrap">
              <QueryPicker queries={catalog.queries} loading={catalog.loading} error={catalog.error} cut={catalog.cut} value={queryRef}
                onChange={setQueryRef} onPick={(q) => { setQueryRef(q.path); void readQuery(q.path); }} onEnter={() => void readQuery()} />
            </div>
            <button className="btn" type="button" disabled={!queryRef.trim() || query.busy} onClick={() => void readQuery()}>
              {queryShown && <Spinner />}
              {query.busy ? (queryShown && readProgress?.total ? `Reading ${fmt(readProgress.read)} of ${plural(readProgress.total, 'work item')}…` : 'Reading the query…') : query.data ? 'Read again' : 'Read the query'}
            </button>
          </div>
          {query.error && <p className="error" role="alert">{query.error}</p>}
          {query.data && (
            <>
              <p className="muted" role="status" id="query-status">
                <b>{query.data.retrieval.query.name}</b>: {plural(query.data.retrieval.retrieval.returnedIds.length, 'work item')}, {plural(columns.length, 'column')}.
                {query.data.retrieval.unread.length > 0 && <span className="warn-text"> {plural(query.data.retrieval.unread.length, 'item')} could not be read.</span>}
              </p>
              {metaNote}
              <ul className="col-check" aria-label="Query columns">
                {queryColumns}
              </ul>
              <label className="field" htmlFor="id-field" style={{ maxWidth: 320 }}>
                Field that holds the Customer ID
                <select id="id-field" value={idField} required onChange={(e) => chooseId(e.target.value)}>
                    {!idField && <option value="">Choose the field that holds the Customer ID</option>}
                  {query.data.idFields.map((f) => <option key={f} value={f}>{labels[f] ?? f}</option>)}
                </select>
              </label>
              {idNote}
            </>
          )}
        </Step>

        <Step id="step-file" n={2} icon="vcrm-file" title="Customer file" info={{ topic: 'file', text: 'An Excel workbook or CSV from the customer, read in this browser.' }} state={file && !newRun ? 'done' : 'todo'} onChange={() => setEditFile(true)}
          summary={file && !editFile && !fileReading ? (
            <>
              <p className="summary-line" role="status" id="file-status">
                <span className="file-chip"><Icon name="document_table" size={16} />{fileKind(file.name)}</span><b>{file.name}</b>
                {/* DEC-102: the file's state beside its name. */}
                {layoutNeedsReview ? <span className="file-state warn"><Icon name="warning" filled size={16} />Needs review</span> : <span className="file-state ok"><Icon name="checkmark_circle" filled size={16} />Layout ready</span>}
                {' '}· {plural(file.grid.rows.length, 'row')} on sheet {file.sheet}{mapped ? `, ${plural(mapped.customer.length, 'requirement row')} below the header` : ''}{file.sp ? ' · from SharePoint' : ''}
              </p>
              {!file.grid.rows.some((r) => r.some((c) => c.trim())) && (
                <p className="error" role="alert">The sheet {file.sheet} is empty.{file.wb.sheets.length > 1 ? ' Choose another sheet under File details.' : ' Choose another file.'}</p>
              )}
              {fileFailed && (
                <>
                  <p className="summary-line" id="file-failed"><span className="file-chip"><Icon name="document_table" size={16} />{fileKind(fileFailed)}</span><b>{fileFailed}</b><span className="file-state bad"><Icon name="warning" filled size={16} />Not read</span></p>
                  {fileError && <p className="error" role="alert">{fileError}</p>}
                </>
              )}
              <details className="more">
                <summary>File details</summary>
                <p className="note">
                  {file.grid.hiddenRows.length ? `${plural(file.grid.hiddenRows.length, 'hidden row')} (compared anyway). ` : ''}
                  {file.grid.warnings.length ? `${plural(file.grid.warnings.length, 'formula')} without a saved value (not compared). ` : ''}
                  {ENCODING_NOTE[file.wb.encoding ?? 'utf-8']}
                  {file.sp?.lastModified ? ` Latest version from SharePoint, ${formatDateTime(file.sp.lastModified)}${file.sp.modifiedBy ? ` by ${file.sp.modifiedBy}` : ''}.` : ''}
                  {file.sp?.webUrl?.startsWith('https://') && <> <a href={file.sp.webUrl} target="_blank" rel="noopener noreferrer">Open in SharePoint ↗</a></>}
                </p>
                {file.wb.sheets.length > 0 && (
                  <label className="field" htmlFor="sheet" style={{ maxWidth: 320 }}>
                    Sheet
                    <select id="sheet" value={file.sheet} onChange={(e) => pickSheet(e.target.value)}>
                      {file.wb.sheets.map((sh) => <option key={sh} value={sh}>{sheetLabel(file.wb, sh)}</option>)}
                    </select>
                  </label>
                )}
              </details>
              {/* Kept so another file can still be dropped in or chosen; Change shows the full step. */}
              <input id="vcrm-file" className="sr" type="file" tabIndex={-1} aria-label="Customer file" accept=".xlsx,.xlsm,.xls,.csv" onChange={(e) => void pickFile(e.target.files?.[0])} />
            </>
          ) : undefined}
          action={spOn ? (
            <div className="seg" role="group" aria-label="Where the customer file comes from">
              <button type="button" aria-pressed={source === 'upload'} onClick={() => setSource('upload')}>{source === 'upload' && <span className="fx-seg-bg" aria-hidden="true" />}<Icon name="arrow_upload" size={16} filled={source === 'upload'} /><span>Upload</span></button>
              <button type="button" aria-pressed={source === 'sharepoint'} onClick={() => setSource('sharepoint')}>{source === 'sharepoint' && <span className="fx-seg-bg" aria-hidden="true" />}<Icon name="cloud" size={16} filled={source === 'sharepoint'} /><span>SharePoint / OneDrive</span></button>
            </div>
          ) : undefined}>
          {source === 'sharepoint' && spOn ? (
            <>
              <SharePointSource relayUrl={relayUrl} link={spLink} setLink={setSpLink} access={spAccess} setAccess={setSpAccess} onFile={pickSharePointFile} />
              {file?.sp && (
                <p className="sp-file" role="status">
                  <b>{file.name}</b> · {fmt(file.grid.rows.length)} rows on this sheet{file.sp.lastModified ? ` · latest version, ${formatDateTime(file.sp.lastModified)}` : ''}{file.sp.modifiedBy ? ` by ${file.sp.modifiedBy}` : ''}.{ENCODING_NOTE[file.wb.encoding ?? 'utf-8']}
                  {file.sp.webUrl?.startsWith('https://') && <> <a href={file.sp.webUrl} target="_blank" rel="noopener noreferrer">Open in SharePoint ↗</a></>}
                </p>
              )}
            </>
          ) : (
          <>
          {newRun && (file?.name ?? restored?.fileName) && (() => {
            const last = file?.name ?? restored!.fileName;
            return <p className="was" id="last-file"><span>Last compared:</span><span className="file-chip"><Icon name="document_table" size={16} />{fileKind(last)}</span><span><b>{last}</b>. Choose the next revision.</span></p>;
          })()}
          <label className={`drop${dragOver ? ' over' : ''}${dropFile || fileReading ? '' : ' drop-empty'}`} htmlFor="vcrm-file" onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}>
            <input id="vcrm-file" className="sr" type="file" accept=".xlsx,.xlsm,.xls,.csv" onChange={(e) => void pickFile(e.target.files?.[0])} />
            {!dropFile && !fileReading && <Icon name="vcrm-file" size={48} className="drop-ic" />}
            {fileShown && fileReading ? <b className="file-reading">{fileReading.name}<span className="file-state"><Spinner /> Reading workbook…</span></b> : fileFailed ? <b className="file-reading">{fileFailed}<span className="file-state bad"><Icon name="warning" filled size={16} />Not read</span></b> : book ? <b className="file-reading">{book.name}</b> : dropFile && file ? <m.b key={file.name} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING.pop}>{file.name}</m.b> : <b>Drop the VCRM workbook here or <u>choose a file</u></b>}
            <span>{dropFile && file ? `${fmt(file.grid.rows.length)} rows on this sheet${file.grid.hiddenRows.length ? `, ${file.grid.hiddenRows.length} hidden` : ''}${file.grid.warnings.length ? `, ${plural(file.grid.warnings.length, 'formula')} without a saved value` : ''}.${ENCODING_NOTE[file.wb.encoding ?? 'utf-8']} Choose another file to replace it.` : book ? 'Choose its worksheet below, or another file to replace it.' : 'Excel workbook (.xlsx, .xls) or CSV. It is read in this browser and not uploaded anywhere.'}</span>
          </label>
          </>
          )}
          {!file && aiAvailable && (
            aiStatus.state === 'ok' ? (
              <p className="note ai-before hang" id="ai-before"><Icon name="ai-read" size={16} className="accent-ic" /><span><b>AI reads new layouts.</b> When you add a file whose layout {ado.project} has not seen, {aiStatus.settings.model} reads its top rows (down to 10 below the header) to suggest how to read it. The rest stays in this browser. <button type="button" className="link-btn" onClick={() => setHelpAt('ai')}>How AI helps</button></span></p>
            ) : aiStatus.state === 'none' ? (
              <p className="note ai-before hang" id="ai-before"><Icon name="ai-read" size={16} className="accent-ic" /><span>AI can read a new file's layout for you. <button type="button" className="link-btn" onClick={() => setAiDialog('first')}>Set up AI</button></span></p>
            ) : null
          )}
          {fileError && <p className="error" role="alert">{fileError}</p>}
          {file && !file.grid.rows.some((r) => r.some((c) => c.trim())) && (
            <p className="error" role="alert">The sheet {file.sheet} is empty.{file.wb.sheets.length > 1 ? ' Choose another sheet.' : ' Choose another file.'}</p>
          )}
          {book && (
            <label className="field" htmlFor="choose-sheet" style={{ maxWidth: 320 }} id="sheet-choice">
              <span><b>{book.name}</b> has {plural(book.wb.sheets.length, 'worksheet')}. Which one holds the requirements?</span>
              <select id="choose-sheet" required value="" onChange={(e) => chooseSheet(e.target.value)}>
                <option value="">Choose a worksheet</option>
                {book.wb.sheets.map((s) => <option key={s} value={s}>{sheetLabel(book.wb, s)}</option>)}
              </select>
            </label>
          )}
          {file && file.wb.sheets.length > 0 && (
            <label className="field" htmlFor="sheet" style={{ maxWidth: 320 }}>
              Sheet
              <select id="sheet" value={file.sheet} onChange={(e) => pickSheet(e.target.value)}>
                {file.wb.sheets.map((s) => <option key={s} value={s}>{sheetLabel(file.wb, s)}</option>)}
              </select>
            </label>
          )}
        </Step>

        {file && <>
        <Step id="step-read" changed={changedIn(['header', 'pairs', 'id'])} n={3} icon="column-pair" title="How we read the file" info={{ topic: 'ai', text: 'Which row holds the headers, which column is the Customer ID, and which column is which TFS field.' }} state={mapped && !mapped.problems.length && pairList.length && !columnQuestions.length ? 'done' : mapped?.problems.length || columnQuestions.length ? 'attention' : 'todo'}>
          {!file ? (
            <p className="muted">Choose the customer file: its header row, Customer ID column and column pairs are worked out for you.</p>
          ) : (
            <>
              {query.data && aiRoute && (
                <AiStudyPanel key={`${file.name}|${file.sheet}`} route={aiRoute} available={aiAvailable} settings={aiStatus.state === 'ok' ? aiStatus.settings : null} auto={!layoutKnown}
                  grid={file.grid} sheet={file.sheet} fields={studyFields} idField={idField} onApply={applyStudy} onReading={setAiReading} onSetUp={() => setAiDialog(aiStatus.state === 'none' ? 'first' : 'settings')} />
              )}
              {query.data && mapped && !pairList.some((p) => p.field === 'System.Description' || p.field === 'System.Title') && (
                <p className="warn-text hang" id="no-requirement-text"><Icon name="warning" filled size={16} /><span>No column gives the requirement text. Pair the Requirement column with Description (or Title), or results show no requirement text.</span></p>
              )}
              {query.data && (
                <p id="read-sentence">
                  Headers on row <b>{headerRow}</b>, Customer ID in <b>{idColumn || 'no column yet'}</b>, <b>{pairList.length} of {headers.filter((h) => h && h !== idColumn).length}</b> columns paired with TFS fields.
                </p>
              )}
              {columnQuestions.map((q, i) => (
                <div key={q.header} className="ask" role="group" aria-labelledby={`ask-col-${i}`}>
                  <p id={`ask-col-${i}`}><b>{q.header}</b> isn't paired yet. Its text looks like <b>{labels[q.field] ?? q.field}</b>.</p>
                  <div className="inline">
                    <button type="button" className={i === 0 ? 'btn primary' : 'btn'} onClick={() => setPair(q.header, q.field)}>Pair with {labels[q.field] ?? q.field}</button>
                    <button type="button" className="btn" onClick={() => setLeftOut((l) => [...l, q.header])}>Leave it out</button>
                  </div>
                </div>
              ))}
              <details className="more" id="columns-details" open={!query.data || !idColumn || !!mapped?.problems.length || undefined}>
              <summary>Review every column and the header row</summary>
              <div className="row2">
                <label className="field" htmlFor="header-row">
                  Header row
                  <input id="header-row" type="number" min={file.grid.firstRow} value={headerRow} onChange={(e) => setHeaderRow(Number(e.target.value) || file.grid.firstRow)} />
                </label>
                <label className="field" htmlFor="id-column">
                  Customer ID column
                  <select id="id-column" value={idColumn} onChange={(e) => setIdColumn(e.target.value)}>
                    <option value="">Choose a column</option>
                    {headers.filter(Boolean).map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              </div>
              {!query.data ? (
                <p className="muted">Read the query to pair the other columns with its fields.</p>
              ) : (
                // VCD-01: when narrow, the example and the pair's source fold under the TFS field (container query).
                <div className="pairs-box">
                <table className="pairs">
                  <caption className="sr">Column pairs</caption>
                  <thead><tr><th scope="col"><Icon name="side-customer" size={16} className="th-ic" />Customer column</th><th scope="col"><span className="sr">Pairs with</span></th><th scope="col"><Icon name="side-tfs" size={16} className="th-ic" />TFS field</th><th scope="col">Paired by <Info topic="pairs" text="Where each pair came from: AI, this project's saved setup, the header's name, or you." /></th><th scope="col">Example</th></tr></thead>
                  <tbody>
                    {headers.filter((h) => h && h !== idColumn).map((h) => (
                      <tr key={h}>
                        <td>{h}</td>
                        <td className="arrow" aria-hidden="true"><Icon name="arrow_right" size={16} /></td>
                        <td>
                          <select id={`pair-${h}`} aria-label={`TFS field for ${h}`} value={pairs[h] ?? ''} onChange={(e) => setPair(h, e.target.value)}>
                            <option value="">Not compared</option>
                            {pairable.map((c) => <option key={c.referenceName} value={c.referenceName}>{c.name} ({c.referenceName})</option>)}
                          </select>
                          <span className="pair-meta">
                            {pairs[h] && <PairedBy src={pairBy[h]} />}
                            {sampleOf(h) && <span className="sample-line" dir="auto"><span className="muted">Example: </span>{sampleOf(h)}</span>}
                          </span>
                        </td>
                        <td className="paired-by">{pairs[h] ? <PairedBy src={pairBy[h]} /> : null}</td>
                        <td className="sample" dir="auto" title={sampleOf(h)}>{sampleOf(h)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
              {query.data && (() => {
                const left = columnsNotCompared(columns, pairList.map((p) => p.field), idField);
                // Customer columns left unpaired whose name matches a project field the query lacks: say which field to add.
                const unpaired = headers.filter((h) => h && h !== idColumn && !pairs[h]);
                const addable = fieldsToAddToQuery(unpaired, projectIdFields.all, columns);
                return (
                  <>
                    {unpaired.length > 0 && (
                      <p className="callout info" role="status" id="add-columns">
                        <Icon name="info" size={16} />
                        <span>
                          Only the query's columns can be paired.
                          {addable.length > 0 && <> These customer columns match fields of {ado.project} that the query does not show: <b>{addable.map((a) => (a.header === a.name ? a.name : `${a.header} → ${a.name}`)).join(', ')}</b>.</>}
                          {' '}To compare a field, add it to the query's columns in Azure DevOps, then select Read again.
                        </span>
                      </p>
                    )}
                    {left.length > 0 && <p className="muted" role="status">Not compared, no customer column paired: <b>{left.map((c) => c.name).join(', ')}</b>.</p>}
                  </>
                );
              })()}
              {mapped && mapped.problems.length > 0 && (
                <ul className="problems">{mapped.problems.map((p, i) => <li key={i}>{problemText(p.kind, p.header)}</li>)}</ul>
              )}
              </details>
            </>
          )}
        </Step>

        <Step id="step-codes" changed={changedIn(['dictionary'])} n={4} icon="book_letter" title="Customer codes" info={{ topic: 'codes', text: 'Codes in the file paired with TFS values, saved per ADO project.' }} state={!mapped ? 'todo' : unpairedValues ? 'attention' : 'done'}
          action={<button type="button" className="btn" id="open-dictionary" disabled={!query.data} title={query.data ? undefined : 'Read the query first: its fields give the TFS values'} onClick={openDictionary}><Icon name="book_letter" size={16} />Dictionary · {plural(dictPairs, 'pair')}</button>}>
          {!mapped || (!Object.keys(pending).length && !cellsToRead.length) ? (
            <p className="muted">{mapped ? 'Every value in the file is already a TFS value.' : 'Values that need a TFS equivalent appear here once columns are paired.'}</p>
          ) : (
            <>
              {cellsToRead.length > 0 && (
                <CellReadingList key={file ? `${file.name}|${file.sheet}` : ''} cells={cellsToRead} labels={labels} listOf={listOf}
                  pairsOf={(f) => dictionary[f] ?? {}} multiOf={(f) => readSpecs.find((x) => x.field === f)?.kind === 'multi'}
                  draftWith={aiAvailable && aiRoute && aiStatus.state === 'ok' ? (field, cells, signal) => runCellStudy({ route: aiRoute, key: aiStatus.settings.key }, aiStatus.settings.model, field, cells, signal) : undefined}
                  onConfirm={confirmReading} />
              )}
              {suggestedCodes.length > 0 && (
                <div className="suggest">
                  <p className="hang"><Icon name="lightbulb" size={16} className="accent-ic" /><span>Likely TFS values for {plural(suggestedCodes.length, 'code')}, <b>suggested by matching rules</b> (not AI):</span></p>
                  <ul className="suggest-groups">
                    {[...new Set(suggestedCodes.map((c) => c.field))].map((field) => (
                      <li key={field}><span className="gfield">{labels[field] ?? field}</span> {suggestedCodes.filter((c) => c.field === field).map((c, i) => <span key={c.code}>{i ? ', ' : ''}<b className="mono">{c.code}</b> → {c.to}</span>)}</li>
                    ))}
                  </ul>
                  <div className="inline"><button type="button" className={columnQuestions.length ? 'btn' : 'btn primary'} id="accept-suggestions" onClick={acceptSuggestions}><Icon name="checkmark_circle" size={20} />Accept {plural(suggestedCodes.length, 'suggestion')}</button></div>
                </div>
              )}
              {skippedNote && <p className="note warn-text" role="status">{skippedNote}</p>}
              {codeQuestions.map((c) => (
                <div key={`${c.field}|${c.code}`} className="ask">
                  <label className="inline" htmlFor={`ask-${c.field}-${c.code}`}>
                    {c.stale
                      ? <span><b className="mono">{c.code}</b> in {labels[c.field] ?? c.field} ({plural(c.rows, 'row')}) was paired with <b>{c.stale}</b>, which {labels[c.field] ?? c.field} no longer accepts in TFS. It means</span>
                      : <span><b className="mono">{c.code}</b> in {labels[c.field] ?? c.field} ({plural(c.rows, 'row')}) has no likely TFS value. It means</span>}
                    <select id={`ask-${c.field}-${c.code}`} value="" onChange={(e) => setValue(c.field, c.code, e.target.value)}>
                      <option value="">Not paired</option>
                      {c.allowed.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </label>
                </div>
              ))}
              <details className="more" id="values-details">
              <summary>Choose each one</summary>
              <p className="muted">Customer codes and the TFS values they mean. {storeOff ? 'Pairs last for this session.' : `Pairs are saved with ${ado.project}'s setup when you compare; the Dictionary lists them all.`}</p>
              {Object.entries(pending).map(([field, values]) => {
                const allowed = listOf(field);
                return (
                  <table className="pairs values" key={field}>
                    <caption>{labels[field] ?? field}</caption>
                    <tbody>
                      {values.map((v) => (
                        <tr key={v.value} className={needsPair(field, v.value) ? 'unpaired' : undefined}>
                          <td className="value-code"><b>{v.value}</b> <span className="muted">· {plural(v.rows, 'row')}</span></td>
                          <td className="arrow" aria-hidden="true"><Icon name="arrow_right" size={16} /></td>
                          <td>
                            <select id={`val-${field}-${v.value}`} aria-label={`TFS value for ${v.value}`} value={stalePair(field, v.value) ? '' : dictionary[field]?.[v.value] ?? ''} onChange={(e) => setValue(field, v.value, e.target.value)}>
                              <option value="">{stalePair(field, v.value) ? `Not paired (${dictionary[field]![v.value]} is no longer accepted)` : 'Not paired'}</option>
                              {allowed.map((a) => <option key={a} value={a}>{a}</option>)}
                            </select>
                            {stalePair(field, v.value) && <AlmChip why={ALM_WHY['not-in-tfs']} />}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })}
              </details>
            </>
          )}
        </Step>
        </>}
      </ol>}
      {dictOpen && dictDraft && (
        <DictionaryDrawer project={ado.project} fileName={file?.name} fields={dictFields} applied={dictionary} saved={storeOff ? null : saved.current?.setup.valuePairs ?? {}} failure={dictFailure} onDiscardSaved={discardDictionary} state={dictDraft} setState={setDictDraft} storeOff={storeOff} onSave={saveDictionary} onClose={() => setDictOpen(false)} />
      )}
      {!pickup && <div className="actionbar" id="compare-bar">
        <span className="ready" role="status">
          {stale && !nextStep ? <><b>The setup changed</b> after the last comparison. Compare again to see results for it.</>
            : nextStep ?? (unpairedValues ? <><b className="warn-text">{plural(unpairedValues, 'value')} not paired.</b> Rows that use {unpairedValues === 1 ? 'it' : 'them'} will show as exceptions.</> : 'Every value has a TFS value.')}
        </span>
        {view && !newRun && <button className="btn" type="button" id="back-to-results" onClick={() => setShowSetup(false)}>{stale ? <><Icon name="history" />Back to the earlier results</> : 'Back to the results'}</button>}
        {/* One primary action at a time: Compare is primary once nothing above is waiting (DEC-091). */}
        <button className={nextStep && ready ? 'btn' : 'btn primary'} type="button" disabled={!ready || comparingNow} onClick={() => void runCompare()}>
          {comparingNow ? <Spinner /> : <Icon name="arrow_swap" />}
          {comparingNow ? 'Comparing…' : ready ? `Compare ${plural(mapped!.customer.length, 'row')}` : 'Compare'}
        </button>
      </div>}
    </main>
  );

  const helpScreen = showSetup || !view ? 'setup' : 'results';

  // Browser Back between setup and results, standalone only (DEC-096): inside ADO the hash waits for V-014.
  const page = helpScreen;
  const firstPage = useRef(true);
  useEffect(() => {
    if (!standaloneBar) return;
    const want = `#${page}`;
    if (location.hash !== want) {
      if (firstPage.current || !location.hash) history.replaceState(history.state, '', want);
      else history.pushState(null, '', want);
    }
    firstPage.current = false;
  }, [page, standaloneBar]);
  useEffect(() => {
    if (!standaloneBar) return;
    const onPop = () => setShowSetup(location.hash !== '#results');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [standaloneBar]);
  // Leaving with results on screen asks first, unless they are kept for this tab (a reload brings them back; DEC-096).
  useEffect(() => {
    onResultsChange?.(!!view);
  }, [view, onResultsChange]);
  useEffect(() => {
    if (!view || kept) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [view, kept]);
  const helpControls = { screen: helpScreen, open: setHelpAt, isOpen: helpAt !== null } as const;

  const results = view && (
    <Results
            view={view}
            report={{
              fileName: file?.name ?? restored?.fileName ?? '',
              sheetName: file?.sheet ?? restored?.sheetName ?? '',
              queryPath: query.data?.retrieval.query.path ?? restored?.queryPath ?? '',
              idField: labels[idField] ?? idField,
              // The dictionary the results ran with, also when the setup changed since (DEC-096).
              valuePairs: Object.values(comparedWith?.dictionary ?? dictionary).reduce((n, m) => n + Object.keys(m).length, 0),
              comparedAt,
            }}
            onChangeSetup={openSetup}
            onNewComparison={newComparison}
            onCompareAgain={() => void runCompare()}
            readAgain={{ run: () => void readTfsAgain(), busy: comparing, error: readFail }}
            trail={<Trail at="results" results={stale ? 'stale' : 'current'} onSetup={() => setShowSetup(true)} onResults={() => undefined} />}
            stale={stale ? `${listWords(changes.map((c) => c.label))} changed` : undefined}
            blocked={stale ? { label: 'Compare again to update TFS', reason: 'Compare again first: these results use the earlier setup.' }
              : tfsOutdated ? { label: 'Read TFS again to update', reason: 'Read TFS again first: these results show TFS from before the update.' }
              : restored ? { label: 'Add the file again to update TFS', reason: "Add the customer file again and compare: the file isn't kept after a reload." } : undefined}
            workItemUrl={(id) => `${ado.collectionUri}${encodeURIComponent(ado.project)}/_workitems/edit/${id}`}
            updating={{ outcomes, progress, comparing, lastRun, onUpdate: (items, refused) => void runUpdate(items, refused), onCheck: runCheck, ruleRefusals, onDismiss: () => setLastRun(null), onCancel: () => stopUpdate.current?.abort() }}
            pairing={{ allowed: Object.fromEntries(columns.map((c) => [c.referenceName, listOf(c.referenceName)])), labels, onAddPair: addPair }}
            savedText={saveNote?.kind === 'ok' ? saveNote.text : saveNote?.kind === 'off' ? 'Setup not saved here' : undefined}
            notice={<>
              {restored && (
                <p className="callout info" role="status" id="restored-note">
                  <Icon name="history" size={16} /> <span>Restored after a reload. The customer file isn't kept: add it again to compare or update TFS.</span>
                </p>
              )}
              {saveNote && saveNote.kind !== 'ok' && saveNote.kind !== 'off' && (
                <p className="callout warn" role="alert" id="save-note">
                  <Icon name="warning" filled size={16} /> <span>{saveNote.text}</span>
                  {saveNote.kind === 'conflict' && <button type="button" className="btn small" onClick={() => void saveSetup(true)}>Save mine anyway</button>}
                </p>
              )}
            </>}
    />
  );

  return (
    // `fx` scopes the interaction styles (hover, press, motion) in workspace.css.
    <AiContext.Provider value={aiControls}>
    <HelpContext.Provider value={helpControls}>
    {/* Inside ADO the page wears ADO's blue, font and flat panels; the Elbit colours stay on the mark (DEC-094). */}
    <div className={`vcrm fx${standaloneBar ? '' : ' in-ado'}`}>
      {standaloneBar ?? (
        // Inside ADO, under ADO's own header (DEC-074): a slim title row, not a product bar.
        <header className="titlerow" aria-label="VCRM Sync">
          <BrandMark size={20} /><b>VCRM Sync</b><span className="muted">Compare a customer VCRM with a TFS query</span>
          <span className="spacer" /><AiChip /><HelpButton />
        </header>
      )}
      {aiStatus.state === 'problem' && (
        <p className="callout warn ai-problem" role="alert"><Icon name="warning" filled size={16} /> <span>{aiStatus.message}</span> <button type="button" className="btn small" onClick={() => setAiDialog('settings')}>AI settings</button></p>
      )}
      {aiDialog && aiRoute && (
        <AiSettingsDialog mode={aiDialog} route={aiRoute} openWebUiUrl={openWebUiUrl} status={aiStatus} onSave={saveAi} onRemove={removeAi}
          onLater={() => { aiStore?.later(); setAiDialog(''); }} onClose={() => setAiDialog('')} />
      )}
      <div className="scroll">
        {/* The new page fades in at once; it never waits for the old one to leave. */}
        <m.div key={showSetup || !view ? 'setup' : 'results'} className="fx-page" {...ENTER}>
          {showSetup || !view ? setup : results}
        </m.div>
      </div>
      <AppFooter />
      {helpAt !== null && <Guide at={helpAt} screen={helpScreen} onClose={() => setHelpAt(null)} onTour={() => { setHelpAt(null); if (helpScreen !== 'setup') openSetup(); setTourOn(true); }} />}
      {tourOn && helpScreen === 'setup' && aiKnown && !aiDialog && (!aiAvailable || aiStatus.state !== 'checking') && <Tour onEnd={() => setTourOn(false)} />}
    </div>
    </HelpContext.Provider>
    </AiContext.Provider>
  );
}
