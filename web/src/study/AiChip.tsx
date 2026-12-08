// The AI in use, always in view (DEC-094, mockup M09): the default model, or that AI is not set up; opens AI settings.
import { useAiControls } from './aiContext';

export function AiChip({ onBar }: { onBar?: boolean }) {
  const ai = useAiControls();
  if (!ai.available) return null;
  const label = ai.state === 'ok' ? (ai.reading ? `AI reading · ${ai.model}` : `AI · ${ai.model}`) : ai.state === 'problem' ? 'AI: key needs attention' : ai.state === 'checking' ? 'AI: checking…' : 'AI: not set up';
  return (
    <button type="button" id="ai-chip" className={`ai-chip${onBar ? ' on-bar' : ''} ${ai.state}`} onClick={ai.openSettings} aria-label={`${label}. Open AI settings`}>
      {ai.state === 'ok' && <span className="ai-ok" aria-hidden="true">✓</span>}
      {ai.state === 'problem' && <span className="ai-bad" aria-hidden="true">!</span>}
      {label}
    </button>
  );
}
