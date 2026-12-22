// The AI in use, always in view (DEC-094, mockup M09): the default model, or that AI is not set up; opens AI settings.
import { useAiControls } from './aiContext';
import { Tip } from '../help/Help';
import { Icon } from '../icons/Icon';

export function AiChip({ onBar }: { onBar?: boolean }) {
  const ai = useAiControls();
  if (!ai.available) return null;
  const label = ai.state === 'ok' ? (ai.reading ? `AI reading · ${ai.model}` : `AI · ${ai.model}`) : ai.state === 'problem' ? 'AI: key needs attention' : ai.state === 'checking' ? 'AI: checking…' : 'AI: not set up';
  return (
    <Tip text="AI reads new file layouts and drafts cells no rule can read. Click for its settings and the guide.">
      <button type="button" id="ai-chip" className={`ai-chip${onBar ? ' on-bar' : ''} ${ai.state}`} onClick={ai.openSettings} aria-label={`${label}. Open AI settings`}>
        {/* AI is shown as what it does here, reading the sheet (DEC-095), filled while it reads; a key problem shows the warning. */}
        {ai.state === 'problem' ? <Icon name="warning" filled size={16} className="ai-bad" /> : <Icon name="ai-read" size={16} filled={ai.state === 'ok' && ai.reading} />}
        {label}
      </button>
    </Tip>
  );
}
