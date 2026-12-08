#!/bin/sh
# Copies the mounted web files (and a mounted manifest, if any) into place and
# packages the VSIX. Ported from docgen-frontend/src/deployment/run-vsix-builder.sh.
set -eu

root_dir="${VSIX_ROOT_DIR:-/opt/ado-extension}"
src_dist="${VSIX_SRC_DIST:-/work/dist}"
src_manifest="${VSIX_SRC_MANIFEST:-/work/vss-extension.json}"

if [ ! -f "${src_dist}/index.html" ]; then
  echo "No web files at ${src_dist}: mount the files copied from the web container there." >&2
  exit 1
fi
# DEC-097: inside ADO there is no server, so the VSIX needs no RELAY_URL. config.js must be there (the files come from
# a configured web container); without OPENWEBUI_URL the VSIX simply has no AI.
if [ ! -f "${src_dist}/config.js" ]; then
  echo "${src_dist}/config.js is missing: copy the files from a running web container (it writes config.js at start)." >&2
  exit 1
fi
if ! grep -q 'OPENWEBUI_URL: "[^"]' "${src_dist}/config.js"; then
  echo "Note: config.js has no OPENWEBUI_URL, so this VSIX has no AI. Start the web container with OPENWEBUI_URL to add it." >&2
fi
if grep -q 'OPENWEBUI_URL: "http://' "${src_dist}/config.js"; then
  echo "Warning: OPENWEBUI_URL is http://. Inside an https ADO Server the browser blocks it (mixed content); use its https address." >&2
fi

mkdir -p "${root_dir}/dist"
rm -rf "${root_dir}/dist"/*
cp -R "${src_dist}/." "${root_dir}/dist/"
if [ -f "$src_manifest" ]; then
  cp "$src_manifest" "${root_dir}/vss-extension.json"
else
  cp /opt/vsix/vss-extension.json "${root_dir}/vss-extension.json"
fi

exec /bin/sh /opt/vsix/create-vsix.sh
