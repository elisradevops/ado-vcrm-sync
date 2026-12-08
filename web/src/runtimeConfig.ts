// Runtime settings. The standalone image writes window.APP_CONFIG into config.js at container start (deploy:
// env-uri-init.sh, as DocGen does), and the production VSIX is packaged from those same files (DEC-064), so the
// VSIX carries them too. A build can also bake them in (VITE_*), which config.js overrides.
//
// DEC-097: inside ADO there is no server. The browser calls Open WebUI (OPENWEBUI_URL) and Microsoft Graph
// directly over HTTPS; the relay (RELAY_URL) is needed only by the standalone variant, to reach ADO.
interface AppConfig {
  RELAY_URL?: string;
  ADO_URL?: string; // optional default collection URL for the sign-in screen
  /** Open WebUI, called directly by the browser (its CORS must allow this page's origin). */
  OPENWEBUI_URL?: string;
  /** Comma-separated model ids offered; empty offers every model Open WebUI lists. */
  LLM_ALLOWED_MODELS?: string;
  /** "off" hides the SharePoint/OneDrive source (e.g. a network that cannot reach SharePoint Online). */
  SHAREPOINT?: string;
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
/** config.js first, then the build's VITE_ value; read when asked, so config.js set before the app starts counts. */
const pick = (k: keyof AppConfig) => {
  const cfg = ((globalThis as unknown as { APP_CONFIG?: AppConfig }).APP_CONFIG ?? {}) as AppConfig;
  return (cfg[k] ?? env[`VITE_${k}`] ?? '').trim();
};

/** Only http(s) addresses are used; anything else is treated as not set. */
function httpUrl(u: string): string {
  return /^https?:\/\/[^\s/]+/i.test(u) ? u.replace(/\/+$/, '') : '';
}

export function readRuntimeConfig() {
  const relayUrl = pick('RELAY_URL').replace(/\/+$/, '');
  return {
    relayUrl,
    adoUrl: pick('ADO_URL'),
    openWebUiUrl: httpUrl(pick('OPENWEBUI_URL')),
    allowedModels: pick('LLM_ALLOWED_MODELS').split(',').map((m) => m.trim()).filter(Boolean),
    /** "on", "off" or "" (not set): see sharePointOn. */
    sharePoint: pick('SHAREPOINT').toLowerCase(),
  };
}

/** The SharePoint/OneDrive source is offered when asked for ("on"), or, when not set, where it was before: with a relay. */
export function sharePointOn(setting: string, relayUrl?: string): boolean {
  return setting ? setting !== 'off' : !!relayUrl;
}

export const runtimeConfig = readRuntimeConfig();
