// Setting up AI (DEC-090): on the first sign-in ("Set up AI", with "Not now")
// and later from AI settings. The user pastes their Open WebUI key, the app
// checks it and lists the models, and the user picks the default model. The
// key is stored encrypted in this browser; the dialog never shows it again.
import { useEffect, useRef, useState } from 'react';
import { Spinner } from '../fx/busy';
import { Icon } from '../icons/Icon';
import { listModels, type AiRoute } from './aiStudy';
import type { AiSettings } from './aiSettings';

export type AiStatus =
  | { state: 'checking' }
  | { state: 'none' }
  | { state: 'ok'; settings: AiSettings; models: string[] }
  | { state: 'problem'; settings?: AiSettings; models?: string[]; message: string };

export function AiSettingsDialog({ mode, route, openWebUiUrl, status, onSave, onRemove, onLater, onClose, onHelp }: {
  mode: 'first' | 'settings';
  /** The way to Open WebUI: direct (DEC-097) or through the relay. */
  route: AiRoute;
  /** Where people open Open WebUI (the relay's OPENWEBUI_PUBLIC_URL, else its BASE_URL), linked so the key is one click away. */
  openWebUiUrl?: string;
  status: AiStatus;
  /** The settings, and the models the key was offered (shown next time without loading them again). */
  onSave: (s: AiSettings, models: string[]) => Promise<void>;
  onRemove: () => void;
  onLater: () => void;
  onClose: () => void;
  /** Opens the guide's topic on what AI does and sees (the dialog closes first: it is modal). */
  onHelp?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      // Close first (the page behind a modal dialog is inert), then give focus back.
      if (dialog?.open) dialog.close();
      requestAnimationFrame(() => opener?.focus());
    };
  }, []);
  const stored = status.state === 'ok' || (status.state === 'problem' && status.settings) ? (status as { settings: AiSettings }).settings : undefined;
  const [key, setKey] = useState('');
  const [models, setModels] = useState<string[] | null>(status.state === 'ok' ? status.models : status.state === 'problem' ? status.models ?? null : null);
  const [model, setModel] = useState(stored?.model ?? '');
  const [busy, setBusy] = useState<'' | 'checking' | 'saving'>('');
  const [error, setError] = useState('');
  const newKey = key.trim();
  const keyToUse = newKey || stored?.key || '';

  async function check() {
    setError('');
    setBusy('checking');
    try {
      const list = await listModels({ route, key: keyToUse });
      setModels(list);
      setModel((m) => (list.includes(m) ? m : list[0] ?? ''));
      if (!list.length) setError('Open WebUI offers no models for this key. Ask your administrator which models you may use.');
    } catch (err) {
      setModels(null);
      setError((err as Error).message);
    }
    setBusy('');
  }
  async function save() {
    setBusy('saving');
    await onSave({ key: keyToUse, model }, models ?? [model]);
    setBusy('');
  }
  // A new key must be checked before it is saved; a stored one was checked when the workspace opened.
  const canSave = !!keyToUse && !!model && !!models?.includes(model) && !busy;

  return (
    <dialog ref={ref} className="ai-dialog" aria-labelledby="ai-dialog-title" aria-describedby="ai-dialog-why" onCancel={(e) => { e.preventDefault(); if (mode === 'first') onLater(); else onClose(); }}>
      <h2 id="ai-dialog-title">{mode === 'first' ? 'Set up AI' : 'AI settings'}</h2>
      <p id="ai-dialog-why" className="muted">
        AI reads the layout of each new customer file (the header row, the Customer ID column and which column is which field) so you only confirm it. It sends the header rows and 10 sample rows to your Open WebUI through the relay, with your own key.
      </p>
      {status.state === 'ok' && !newKey && <p className="ai-state ok" role="status"><Icon name="checkmark_circle" filled size={16} /> Working. Default model: <b>{status.settings.model}</b>.</p>}
      {status.state === 'problem' && <p className="ai-state warn-text" role="status">{status.message}</p>}
      <label className="field" htmlFor="ai-key">
        {stored ? 'Replace the Open WebUI key' : 'Open WebUI key'}
        <input id="ai-key" type="password" autoComplete="off" spellCheck={false} placeholder={stored ? 'A key is stored. Paste a new one to replace it.' : 'Paste your key, for example sk-…'} value={key} onChange={(e) => { setKey(e.target.value); setModels(null); setError(''); }} />
      </label>
      <p className="note" id="ai-key-help">
        In {openWebUiUrl ? <a href={openWebUiUrl} target="_blank" rel="noopener noreferrer" id="open-webui-link">Open WebUI ↗</a> : 'Open WebUI'}: your name › Settings › Account › API keys › Create new secret key. It is stored encrypted in this browser until Open WebUI stops accepting it, or until you remove it here.
      </p>
      <div className="inline">
        <button type="button" className={models ? 'btn' : 'btn primary'} disabled={!keyToUse || !!busy} onClick={() => void check()}>{busy === 'checking' && <Spinner />}{busy === 'checking' ? 'Checking the key…' : newKey || !models ? 'Check the key and load models' : 'Load the models again'}</button>
      </div>
      {models && models.length > 0 && (
        <label className="field" htmlFor="ai-model">
          Default model
          <select id="ai-model" value={model} onChange={(e) => setModel(e.target.value)}>
            {models.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {onHelp && <p className="note"><button type="button" className="link-btn" id="ai-help-link" onClick={onHelp}>How AI helps, and what it sees</button></p>}
      <div className="ai-actions">
        {mode === 'first' ? <button type="button" className="btn" onClick={onLater}>Not now</button> : <button type="button" className="btn" onClick={onClose}>Close</button>}
        {mode === 'settings' && stored && <button type="button" className="btn" onClick={onRemove}>Remove the key</button>}
        <span className="spacer" />
        <button type="button" className="btn primary" disabled={!canSave} onClick={() => void save()}>{busy === 'saving' ? 'Saving…' : 'Save'}</button>
      </div>
    </dialog>
  );
}
