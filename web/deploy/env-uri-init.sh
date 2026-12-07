#!/bin/sh
# Writes config.js from the container environment and links it from
# index.html (idempotent). Ported from docgen-frontend/src/deployment/env-uri-init.sh.
set -eu
target_dir="/usr/share/nginx/html"

RELAY_URL="${RELAY_URL:-}"
ADO_URL="${ADO_URL:-}"
if [ -z "$RELAY_URL" ]; then
  echo "RELAY_URL is not set; aborting." >&2
  exit 1
fi

# JSON-escape the two values (backslash and double quote) before writing JS.
esc() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

cat > "$target_dir/config.js" <<CFG
window.APP_CONFIG = {
  RELAY_URL: "$(esc "$RELAY_URL")",
  ADO_URL: "$(esc "$ADO_URL")"
};
CFG

if ! grep -q 'config.js' "$target_dir/index.html"; then
  sed -i 's|<head>|<head><script src="./config.js"></script>|' "$target_dir/index.html"
fi
echo "vcrm-web: config.js written (RELAY_URL=$RELAY_URL)"

# Content-Security-Policy (security brief, finding S-1): scripts from this
# site only; network calls to this site and the configured relay only (the
# browser never calls ADO directly in the standalone variant); no framing.
# Inline styles stay allowed: MUI and the motion layer set them at run time.
relay_origin=$(printf '%s' "$RELAY_URL" | sed -E 's#^([a-z]+://[^/]+).*#\1#')
case "$relay_origin" in
  http://*|https://*) ;;
  *) echo "RELAY_URL is not an http(s) URL; aborting." >&2; exit 1 ;;
esac
mkdir -p /etc/nginx/snippets
cat > /etc/nginx/snippets/vcrm-csp.conf <<CSP
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' $relay_origin; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'" always;
CSP
echo "vcrm-web: CSP allows connections to $relay_origin"
