#!/bin/sh
# Entry point of the VSIX builder (DEC-099): config.js from the environment into the baked web build, then the VSIX.
# Inside ADO there is no server (DEC-097), so no RELAY_URL is needed; without OPENWEBUI_URL the VSIX has no AI.
set -eu
root_dir="${VSIX_ROOT_DIR:-/opt/ado-extension}"

if [ -z "${OPENWEBUI_URL:-}" ]; then
  echo "Note: no OPENWEBUI_URL, so this VSIX has no AI. Run with -e OPENWEBUI_URL=https://<open-webui> to add it." >&2
fi
case "${OPENWEBUI_URL:-}" in
  http://*) echo "Warning: OPENWEBUI_URL is http://. Inside an https ADO Server the browser blocks it (mixed content); use its https address." >&2 ;;
esac

/bin/sh /opt/vsix/write-config.sh "${root_dir}/dist"
exec /bin/sh /opt/vsix/create-vsix.sh
