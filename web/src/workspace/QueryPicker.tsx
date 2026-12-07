// The saved-query picker (as in DocGen's query tree, in our own headless
// style, DEC-078): a combobox over the project's queries. Typing filters by
// folder and name; arrows and Enter choose; a pasted path or link still works
// and is read with Enter or the Read button.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { m } from 'motion/react';
import { EASE, T } from '../fx/motion';
import { Spinner } from '../fx/busy';
import { useShownBusy } from '../fx/useShownBusy';
import { filterQueries, QUERY_TYPE_LABEL, type QueryEntry } from './projectCatalog';
import { FX } from '../fx/flag';

/** Options rendered at once; more matches ask for a narrower search. */
const SHOWN = 150;

export function QueryPicker({ queries, loading, error, cut, value, onChange, onPick, onEnter }: {
  queries: QueryEntry[];
  loading: boolean;
  error: string;
  cut: boolean;
  value: string;
  onChange: (text: string) => void;
  onPick: (q: QueryEntry) => void;
  onEnter: () => void;
}) {
  const listing = useShownBusy(loading);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [filter, setFilter] = useState('');
  const matches = useMemo(() => filterQueries(queries, filter), [queries, filter]);
  const shown = matches.slice(0, SHOWN);
  const input = useRef<HTMLInputElement>(null);

  function pick(q: QueryEntry) {
    setOpen(false);
    setActive(-1);
    setFilter('');
    onPick(q);
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => Math.max(0, Math.min(shown.length - 1, a + d)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && active >= 0 && shown[active]) pick(shown[active]);
      else if (value.trim()) {
        setOpen(false);
        onEnter();
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="qp">
      <label className="field" htmlFor="query-ref">Saved query</label>
      <div className="qp-box">
        {listing && <Spinner size={12} />}
        <input
          id="query-ref"
          ref={input}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls="query-list"
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `qp-opt-${active}` : undefined}
          autoComplete="off"
          placeholder={loading ? 'Loading the project’s queries…' : 'Search the project’s queries, or paste a query link'}
          value={value}
          onChange={(e) => { onChange(e.target.value); setFilter(e.target.value); setOpen(true); setActive(0); }}
          onClick={() => setOpen(true)}
          onFocus={(e) => e.target.select()} // a saved or pasted value is replaced by typing, not appended to
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
        />
        <button type="button" className="qp-toggle" tabIndex={-1} aria-label={open ? 'Hide the queries' : 'Show the queries'} onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen((o) => !o); input.current?.focus(); }}>
          <span aria-hidden="true">▾</span>
        </button>
        {open && (
          <ul className="qp-list" role="listbox" id="query-list" aria-label="Saved queries">
            {shown.map((q, i) => {
              const common = {
                id: `qp-opt-${i}`, role: 'option', 'aria-selected': i === active, className: i === active ? 'active' : undefined,
                onMouseDown: (e: React.MouseEvent) => e.preventDefault(), onClick: () => pick(q), onMouseEnter: () => setActive(i),
              } as const;
              const body = (
                <>
                  <span className="qp-folder">{q.folder}</span>
                  <span className="qp-name">{q.name}</span>
                  <span className="tag">{QUERY_TYPE_LABEL[q.queryType] ?? q.queryType}</span>
                </>
              );
              // Preview: the first options arrive in a quick stagger when the list opens.
              return FX ? (
                <m.li key={q.id} {...common} initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: T.fast2, delay: Math.min(i, 8) * 0.012, ease: EASE.enter }}>{body}</m.li>
              ) : (
                <li key={q.id} {...common}>{body}</li>
              );
            })}
            {!loading && !shown.length && <li className="qp-note" role="option" aria-disabled="true" aria-selected="false">{queries.length ? 'No query matches. Press Enter to read what you typed as a path or link.' : 'This project has no saved queries.'}</li>}
            {matches.length > SHOWN && <li className="qp-note" role="option" aria-disabled="true" aria-selected="false">{matches.length - SHOWN} more: type to narrow the list.</li>}
          </ul>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {cut && <p className="muted">Very many query folders: some deep folders are not listed. Search for the query, or paste its link.</p>}
    </div>
  );
}
