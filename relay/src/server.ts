import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { createAuthStores } from './auth/store.js';
import { createMsalGraphAuth } from './auth/graphAuth.js';
import { logger } from './logger.js';

const config = loadConfig();
const graph = config.entraEnabled ? createMsalGraphAuth(config) : null;
if (!graph) logger.warn('ENTRA_* not set: /auth and /sp answer 503 (upload-only mode)');
if (!config.OPENWEBUI_BASE_URL) logger.warn('OPENWEBUI_BASE_URL not set: /llm answers 503');

createApp({ config, graph, stores: createAuthStores() }).listen(config.PORT, () => {
  logger.info({ port: config.PORT, nullOpener: config.RELAY_ALLOW_NULL_OPENER }, 'vcrm relay listening');
});
