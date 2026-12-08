// "Setup › Results" (DEC-096, mockup M11): where you are, and the way between the two pages. Results can't be chosen
// before the first comparison; once the setup changed after a comparison, it is marked "out of date" in words.
import { Icon } from '../icons/Icon';

export function Trail({ at, results, onSetup, onResults }: { at: 'setup' | 'results'; results: 'none' | 'current' | 'stale'; onSetup: () => void; onResults: () => void }) {
  return (
    <nav className="trail" aria-label="Where you are">
      <ol>
        <li>{at === 'setup' ? <span aria-current="page">Setup</span> : <button type="button" className="link-btn" onClick={onSetup}>Setup</button>}</li>
        <li aria-hidden="true" className="sep">›</li>
        <li>
          {at === 'results' ? <span aria-current="page">Results</span>
            : results === 'none' ? <span className="off">Results<span className="sr"> (after the first comparison)</span></span>
            : <button type="button" className="link-btn" onClick={onResults}>Results</button>}
          {results === 'stale' && <span className="trail-tag"><Icon name="history" size={16} />out of date</span>}
        </li>
      </ol>
    </nav>
  );
}
