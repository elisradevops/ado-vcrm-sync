#!/bin/sh
# Production VSIX in one step (DEC-064):
#   1. copy the web files out of the running web container, whose config.js
#      already holds production's settings, written at container start
#      (DEC-097: OPENWEBUI_URL, LLM_ALLOWED_MODELS, SHAREPOINT; no relay needed);
#   2. package them with the vsix-builder image.
# Usage: build-extension-from-container.sh <web-container> [out-dir] [builder-image]
set -eu

container="${1:-}"
out_dir="${2:-$(pwd)/vcrm-vsix-out}"
builder="${3:-${VSIX_BUILDER_IMAGE:-elisradevops/vcrm-sync-vsix-builder:latest}}"
if [ -z "$container" ]; then
  echo "Usage: $0 <web-container> [out-dir] [builder-image]" >&2
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/dist" "$out_dir"
docker cp "${container}:/usr/share/nginx/html/." "$work/dist"
echo "Copied web files from ${container}"

docker run --rm -v "$work/dist:/work/dist:ro" -v "$out_dir:/opt/ado-extension/out" "$builder"
echo "VSIX written to ${out_dir}"
