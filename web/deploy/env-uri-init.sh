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
