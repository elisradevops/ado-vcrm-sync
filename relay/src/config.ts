import { z } from 'zod';

const csv = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []));

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  RELAY_PUBLIC_URL: z.string().url(),
  // Exact http(s) origins allowed to open the sign-in popup and call the relay.
  RELAY_ALLOWED_OPENERS: csv,
  // The ADO Server 2022 hub iframe may report Origin "null" (sandbox without
  // allow-same-origin). Phase 0 item 1 decides whether this must be on.
  RELAY_ALLOW_NULL_OPENER: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  ENTRA_TENANT_ID: z.string().optional(),
  ENTRA_CLIENT_ID: z.string().optional(),
  ENTRA_CLIENT_SECRET: z.string().optional(),
  GRAPH_SCOPES: csv.default(['Files.Read.All']),
  OPENWEBUI_BASE_URL: z.string().url().optional(),
  // The address people open Open WebUI at, when it differs from the relay's own (Docker, cluster-internal names).
  // Shown as a link where the user pastes their key (DEC-090); falls back to OPENWEBUI_BASE_URL.
  OPENWEBUI_PUBLIC_URL: z.string().url().optional(),
  LLM_ALLOWED_MODELS: csv,
  LLM_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(600_000),
  // Standalone variant only: ADO collection URLs the relay may forward to
  // (exact, e.g. https://tfs.company.local/DefaultCollection). Empty = /ado off.
  ADO_ALLOWED_ORG_URLS: csv,
  ADO_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
});

export type RelayConfig = z.infer<typeof schema> & { entraEnabled: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RelayConfig {
  // Compose and Helm pass unset settings as empty strings: treat those as absent.
  const present = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ''));
  const parsed = schema.parse(present);
  const entraEnabled = Boolean(parsed.ENTRA_TENANT_ID && parsed.ENTRA_CLIENT_ID && parsed.ENTRA_CLIENT_SECRET);
  return { ...parsed, entraEnabled };
}
