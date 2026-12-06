// Runtime settings injected by the standalone image (deploy: env-uri-init.sh
// writes window.APP_CONFIG into config.js at container start, as DocGen does).
// The VSIX has no config.js; there everything stays empty and is typed in.
interface AppConfig {
  RELAY_URL?: string;
  ADO_URL?: string; // optional default collection URL for the sign-in screen
}

const cfg: AppConfig = ((globalThis as unknown as { APP_CONFIG?: AppConfig }).APP_CONFIG ?? {}) as AppConfig;

export const runtimeConfig = {
  relayUrl: (cfg.RELAY_URL ?? '').replace(/\/+$/, ''),
  adoUrl: cfg.ADO_URL ?? '',
};
