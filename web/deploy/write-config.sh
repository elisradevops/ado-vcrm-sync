#!/bin/sh
# Writes config.js from the environment into <dir> and links it from <dir>/index.html (idempotent). One writer for
# the standalone image (env-uri-init.sh) and the VSIX builder (vsix/build-vsix.sh), so both carry the same settings
# (DEC-097, DEC-099). Usage: write-config.sh <dir>
set -eu
target_dir="${1:?usage: write-config.sh <dir>}"

RELAY_URL="${RELAY_URL:-}"
ADO_URL="${ADO_URL:-}"
# DEC-097: inside ADO the browser calls Open WebUI and Microsoft Graph directly, so the VSIX needs no relay. The relay
# is needed only by the standalone page, to reach ADO.
OPENWEBUI_URL="${OPENWEBUI_URL:-}"
LLM_ALLOWED_MODELS="${LLM_ALLOWED_MODELS:-}"
SHAREPOINT="${SHAREPOINT:-}"

# JSON-escape each value (backslash and double quote) before writing JS.
esc() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

cat > "$target_dir/config.js" <<CFG
window.APP_CONFIG = {
  RELAY_URL: "$(esc "$RELAY_URL")",
  ADO_URL: "$(esc "$ADO_URL")",
  OPENWEBUI_URL: "$(esc "$OPENWEBUI_URL")",
  LLM_ALLOWED_MODELS: "$(esc "$LLM_ALLOWED_MODELS")",
  SHAREPOINT: "$(esc "$SHAREPOINT")"
};
CFG

if ! grep -q 'config.js' "$target_dir/index.html"; then
  sed -i 's|<head>|<head><script src="./config.js"></script>|' "$target_dir/index.html"
fi
echo "vcrm: config.js written (RELAY_URL=$RELAY_URL, OPENWEBUI_URL=$OPENWEBUI_URL, SHAREPOINT=${SHAREPOINT:-default})"
