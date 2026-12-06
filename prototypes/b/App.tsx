// Prototype B: Fluent UI React v9 (Microsoft's library, close to the ADO host)
import type React from 'react';
// with the Fluent-contrib virtualized DataGrid (PF-07, DEC-P08).
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import {
  Button,
  createTableColumn,
  FluentProvider,
  MessageBar,
  MessageBarBody,
  MessageBarTitle,
  ProgressBar,
  SearchBox,
  Text,
  ToggleButton,
  webDarkTheme,
  webLightTheme,
  type TableColumnDefinition,
  type TableColumnSizingOptions,
} from '@fluentui/react-components';
import { DataGrid, DataGridBody, DataGridCell, DataGridHeader, DataGridHeaderCell, DataGridRow, type RowRenderer } from '@fluentui-contrib/react-data-grid-react-window';
import type { TableRowData } from '@fluentui/react-components';
import { MockBar, type RunState } from '../common/MockBar';
import { FieldMark, PairMark, ValuePair } from '../common/marks';
import { applyFilter, countBy, FILTERS, generate, MARK_FIELDS, type Filter, type ViewRow } from '../common/model';
import { useTheme, type ThemeChoice } from '../common/useTheme';

const ROW = 30;
const INSP_MIN = 320;
const INSP_MAX = 720;
// Fluent's selection column (44 px) comes first, so it is pinned too and shifts the others.
const SELECT_W = 44;
const PIN_LEFT: Record<string, number> = { id: SELECT_W, title: SELECT_W + 120 };
const pin = (id: string) => (id in PIN_LEFT ? { className: 'pin', style: { left: PIN_LEFT[id] } } : MARK_FIELDS.some((f) => f.field === id) ? { className: 'center' } : {});
const selectionCell = { className: 'pin', style: { left: 0 }, radioIndicator: { 'aria-label': 'Select requirement' } } as const;

const columns: TableColumnDefinition<ViewRow>[] = [
  createTableColumn<ViewRow>({ columnId: 'id', renderHeaderCell: () => 'Customer ID', renderCell: (r) => <bdi className="mono">{r.customerId}</bdi> }),
  createTableColumn<ViewRow>({ columnId: 'title', renderHeaderCell: () => 'Title', renderCell: (r) => <span dir="auto">{r.title}</span> }),
  createTableColumn<ViewRow>({
    columnId: 'status',
    renderHeaderCell: () => 'Status',
    renderCell: (r) => (
      <>
        <PairMark status={r.status} />
        {r.provisional && <span className="prov">provisional</span>}
      </>
    ),
  }),
  ...MARK_FIELDS.map((f, i) =>
    createTableColumn<ViewRow>({ columnId: f.field, renderHeaderCell: () => f.label, renderCell: (r) => <FieldMark mark={r.fields[i].mark} label={f.label} /> }),
  ),
  createTableColumn<ViewRow>({ columnId: 'wi', renderHeaderCell: () => 'Work item', renderCell: (r) => <span className="mono">{r.workItem ?? ''}</span> }),
];
const sizing: TableColumnSizingOptions = { id: { idealWidth: 120, minWidth: 120 }, title: { idealWidth: 280, minWidth: 160 }, status: { idealWidth: 140, minWidth: 120 }, wi: { idealWidth: 90, minWidth: 80 } };
for (const f of MARK_FIELDS) sizing[f.field] = { idealWidth: 84, minWidth: 64 };

export function App() {
  const [runState, setRunState] = useState<RunState>('complete');
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>('');
  const dark = useTheme(themeChoice);
  const run = useMemo(() => generate(2000, runState === 'incomplete'), [runState]);
  const counts = useMemo(() => countBy(run.rows), [run]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const rows = useMemo(() => applyFilter(run.rows, filter, query), [run, filter, query]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspWidth, setInspWidth] = useState(420);
  const selectedIndex = rows.findIndex((r) => r.key === selectedKey);
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;

  // The virtualized body needs a pixel height.
  const matrixRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(400);
  useEffect(() => {
    const el = matrixRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(Math.max(120, el.clientHeight - 44)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [runState]);

  useEffect(() => {
    if (rows.length && !(window as any).__firstRowsAt) (window as any).__firstRowsAt = performance.now();
  }, [rows.length]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !(t instanceof HTMLInputElement) && !(t instanceof HTMLSelectElement)) {
        e.preventDefault();
        document.getElementById('q')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // j and k move like the arrow keys, which Fluent's focus management handles itself.
  const pendingFocus = useRef<string | null>(null);
  function focusPending() {
    const key = pendingFocus.current;
    if (!key) return;
    const el = matrixRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      pendingFocus.current = null;
    }
  }
  useEffect(focusPending);
  function moveTo(index: number) {
    if (!rows.length) return;
    const i = Math.max(0, Math.min(rows.length - 1, index));
    pendingFocus.current = rows[i].key;
    setSelectedKey(rows[i].key);
    requestAnimationFrame(focusPending); // also when the selection did not change, so nothing re-renders
    const list = listRef.current;
    if (list) {
      const top = i * ROW;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (top + ROW > list.scrollTop + list.clientHeight) list.scrollTop = top + ROW - list.clientHeight;
    }
  }
  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'j' || e.key === 'k') {
      e.preventDefault();
      moveTo((selectedIndex < 0 ? 0 : selectedIndex) + (e.key === 'j' ? 1 : -1));
    } else if (e.key === 'Enter' && selected) {
      e.preventDefault();
      document.getElementById('insp-title')?.focus();
    }
  }

  function onSepKey(e: KeyboardEvent<HTMLDivElement>) {
    const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0;
    if (d) {
      e.preventDefault();
      setInspWidth((w) => Math.max(INSP_MIN, Math.min(INSP_MAX, w + d)));
    }
  }
  function onSepDrag(e: RPointerEvent<HTMLDivElement>) {
    const startX = e.clientX;
    const start = inspWidth;
    const move = (ev: PointerEvent) => setInspWidth(Math.max(INSP_MIN, Math.min(INSP_MAX, start + (startX - ev.clientX))));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // A new render function on every render makes the virtualized body remount
  // every row, which drops keyboard focus; it has to be stable.
  const renderRow = useCallback<RowRenderer<ViewRow>>(
    ({ item, rowId }: TableRowData<ViewRow>, style: CSSProperties) => (
      <DataGridRow<ViewRow> key={rowId} style={style} data-key={String(rowId)} selectionCell={selectionCell} onFocus={() => setSelectedKey(String(rowId))} onClick={(e: React.MouseEvent<HTMLDivElement>) => e.currentTarget.focus()}>
        {({ renderCell, columnId }) => <DataGridCell {...pin(String(columnId))}>{renderCell(item)}</DataGridCell>}
      </DataGridRow>
    ),
    [],
  );

  return (
    <FluentProvider theme={dark ? webDarkTheme : webLightTheme}>
      <MockBar name="Prototype B (Fluent UI v9)" state={runState} setState={setRunState} theme={themeChoice} setTheme={setThemeChoice} />
      <header className="bar">
        <Text weight="bold" size={400}>VCRM Sync</Text>
        <Text>
          Customer project <b>Falcon (example)</b>
        </Text>
        <div className="spacer" />
        <Text className={`integrity${run.complete ? '' : ' bad'}`} role="status">
          {runState === 'loading' ? 'Reading TFS items' : runState === 'error' ? 'Not compared' : run.complete ? `Complete run: ${counts.all.toLocaleString()} requirements` : '! Incomplete run'}
        </Text>
      </header>
      <main style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <h1 className="sr">Reconciliation workspace</h1>
        {runState === 'loading' ? (
          <div className="state" role="status">
            <Text weight="semibold">Reading TFS items: 1,200 of 2,000</Text>
            <ProgressBar value={0.6} thickness="large" style={{ width: 320 }} aria-label="TFS items read" />
            <Text>The comparison starts when every item is read.</Text>
          </div>
        ) : runState === 'error' ? (
          <div className="state">
            <MessageBar intent="error" role="alert">
              <MessageBarBody>
                <MessageBarTitle>The query could not be read.</MessageBarTitle>
                ADO answered 404 TF401243: the query does not exist. Check the query in the comparison settings, then try again.
              </MessageBarBody>
            </MessageBar>
            <Button onClick={() => setRunState('complete')}>Try again</Button>
          </div>
        ) : (
          <>
            {!run.complete && (
              <MessageBar intent="warning" role="alert" shape="square">
                <MessageBarBody>
                  <MessageBarTitle>{run.unread} work items could not be read.</MessageBarTitle>
                  The comparison is incomplete: Customer only results are provisional until every item is read.
                </MessageBarBody>
              </MessageBar>
            )}
            <div className="filters" role="group" aria-label="Filter by status">
              {FILTERS.map((f) => (
                <ToggleButton key={f} size="small" appearance="outline" checked={filter === f} data-filter={f} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : <PairMark status={f} />}
                  <span className="cnt">{counts[f].toLocaleString()}</span>
                </ToggleButton>
              ))}
              <SearchBox className="search" id="q" size="small" placeholder="Customer ID or title" aria-label="Search Customer ID or title" value={query} onChange={(_, d) => setQuery(d.value)} />
            </div>
            <div className="work" style={{ ['--insp' as any]: `${inspWidth}px` }}>
              <section className="matrix" aria-label="Comparison" ref={matrixRef} id="view">
                {rows.length === 0 ? (
                  <div className="empty" role="status">
                    <Text>No requirements match this filter and search.</Text>
                    <Button onClick={() => { setFilter('all'); setQuery(''); }}>Show all requirements</Button>
                  </div>
                ) : (
                  <DataGrid
                    items={rows}
                    columns={columns}
                    getRowId={(r: ViewRow) => r.key}
                    size="extra-small"
                    resizableColumns
                    columnSizingOptions={sizing}
                    focusMode="composite"
                    selectionMode="single"
                    selectedItems={selectedKey ? new Set([selectedKey]) : new Set()}
                    onSelectionChange={(_, d) => setSelectedKey((d.selectedItems.values().next().value as string | undefined) ?? null)}
                    aria-label="Requirements"
                    onKeyDownCapture={onGridKey} // Fluent's row focus group would take Enter first
                  >
                    <DataGridHeader>
                      <DataGridRow selectionCell={selectionCell}>{({ renderHeaderCell, columnId }) => <DataGridHeaderCell {...pin(String(columnId))}>{renderHeaderCell()}</DataGridHeaderCell>}</DataGridRow>
                    </DataGridHeader>
                    <DataGridBody<ViewRow> itemSize={ROW} height={height} listProps={{ outerRef: listRef, overscanCount: 12 }}>
                      {renderRow}
                    </DataGridBody>
                  </DataGrid>
                )}
              </section>
              <div
                role="separator"
                id="sep"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Resize details panel"
                aria-valuemin={INSP_MIN}
                aria-valuemax={INSP_MAX}
                aria-valuenow={inspWidth}
                onKeyDown={onSepKey}
                onPointerDown={onSepDrag}
              />
              <aside className="insp" id="insp" aria-label="Requirement details" onKeyDown={(e) => e.key === 'Escape' && selected && moveTo(selectedIndex)}>
                {selected ? <Inspector row={selected} /> : <Text className="note">Select a requirement to see its fields side by side.</Text>}
              </aside>
            </div>
          </>
        )}
      </main>
    </FluentProvider>
  );
}

function Inspector({ row }: { row: ViewRow }) {
  return (
    <>
      <h2 id="insp-title" tabIndex={-1}>
        <bdi className="mono">{row.customerId}</bdi>
        <Text dir="auto" weight="semibold" size={400}>{row.title}</Text>
      </h2>
      <div className="meta">
        <PairMark status={row.status} />
        {row.row !== undefined && <Text size={200}>Row {row.row} in the customer file</Text>}
        {row.workItem !== undefined && <Text size={200}>Work item <span className="mono">{row.workItem}</span></Text>}
      </div>
      {row.provisional && (
        <MessageBar intent="warning">
          <MessageBarBody>Provisional: some work items could not be read, so this item may exist in TFS.</MessageBarBody>
        </MessageBar>
      )}
      {row.exceptions.length > 0 && (
        <ul className="exc" aria-label="Exceptions">
          {row.exceptions.map((e, i) => (
            <li key={i}><Text>! {e.detail}</Text></li>
          ))}
        </ul>
      )}
      {row.fields.map((f) => (
        <section className="field" key={f.field} aria-label={f.label}>
          <h3>
            {f.mark !== 'none' && <FieldMark mark={f.mark} label={f.label} />}
            <Text weight="semibold">{f.label}</Text>
          </h3>
          <ValuePair customer={f.customer} tfs={f.tfs} html={f.field === 'System.Description'} differs={f.mark === 'differs'} />
          {f.note && <Text className="note" size={200}>{f.note}</Text>}
        </section>
      ))}
    </>
  );
}
