import pino from 'pino';

// Never log request bodies, Authorization headers, PATs or user Open WebUI keys.
export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: ['req.headers.authorization', 'req.headers["x-openwebui-key"]', 'req.headers["x-ado-pat"]', 'req.headers["x-graph-token"]', '*.accessToken', '*.sessionToken'],
});
