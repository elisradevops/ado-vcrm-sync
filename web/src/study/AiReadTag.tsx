// The Customer file's summary line says when AI read the layout (2026-12-22): the file summary used to say only "Layout ready", so
// AI's work (applied on its own, with Undo in the panel below) was not visible where the person looks at the file.
import { Icon } from '../icons/Icon';

export interface AiApplied { model: string; pairs: number }

export function AiReadTag({ applied }: { applied: AiApplied | null }) {
  if (!applied) return null;
  return (
    <span className="ai-tag" id="ai-read-tag">
      <Icon name="ai-read" size={16} />read by AI ({applied.model}) · {applied.pairs} {applied.pairs === 1 ? 'pair' : 'pairs'} applied
    </span>
  );
}
