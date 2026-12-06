// Port of docgen-api-gate/src/util/authCallbackPage.ts. The popup page only
// posts a boolean, the caller's request id and a one-time handle code back
// to its opener — never a Graph token or the session token itself.
import { randomBytes } from 'node:crypto';

export const AUTH_MESSAGE_TYPE = 'vcrm-sync:auth';

export interface AuthCallbackPayload {
  type: typeof AUTH_MESSAGE_TYPE;
  ok: boolean;
  requestId?: string;
  handleCode?: string;
  error?: string;
}

const escapeForInlineScript = (value: string): string => JSON.stringify(value).replace(/</g, '\\u003C');

/**
 * `openerOrigin` is an exact http(s) origin from the allowlist, or 'null'
 * when the ADO iframe is sandboxed without allow-same-origin. postMessage
 * cannot target the opaque origin by name, so that case uses '*'; the
 * message still only reaches window.opener, and its handle code is
 * single-use, 60-second, and bound to the requestId the iframe generated.
 */
export function buildCallbackPage(openerOrigin: string, payload: AuthCallbackPayload): { html: string; headers: Record<string, string> } {
  const nonce = randomBytes(16).toString('base64');
  const targetOrigin = openerOrigin === 'null' ? '*' : openerOrigin;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>Signing in…</title></head>
<body>
<script nonce="${nonce}">
  (function () {
    var targetOrigin = ${escapeForInlineScript(targetOrigin)};
    var payload = JSON.parse(${escapeForInlineScript(JSON.stringify(payload))});
    if (window.opener) { window.opener.postMessage(payload, targetOrigin); }
    window.close();
  })();
</script>
</body></html>`;
  return {
    html,
    headers: {
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'`,
      'X-Frame-Options': 'DENY',
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  };
}
