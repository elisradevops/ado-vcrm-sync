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
if [ ! -f "${src_dist}/config.js" ] || ! grep -q 'RELAY_URL: "[^"]' "${src_dist}/config.js"; then
  echo "${src_dist}/config.js has no RELAY_URL: copy the files from a web container started with RELAY_URL set." >&2
  exit 1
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
