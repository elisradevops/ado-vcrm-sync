#!/usr/bin/env bash
# From .github/workflows/release.yml: version, then the three images. The VSIX is a separate step in release.yml.
set -euo pipefail
# Azure passes booleans as True/False. Only an explicit false publishes anything.
DRY_RUN="$(echo "${DRY_RUN:-true}" | tr '[:upper:]' '[:lower:]')"
[ "$DRY_RUN" = "false" ] || DRY_RUN=true
export DRY_RUN
. "$(dirname "$0")/publish-image.sh"
version="$(bash "$(dirname "$0")/bump-version.sh")"
echo "##vso[task.setvariable variable=releaseVersion]$version"
commit="$(git rev-parse HEAD)"
failed=0
for image in web:web/Dockerfile relay:relay/Dockerfile vsix-builder:web/deploy/vsix/dockerfile.vsix-builder; do
  publish_image "vcrm-sync-${image%%:*}" "$version" "${image#*:}" . \
    --build-arg "VERSION=$version" --build-arg "APP_COMMIT=$commit" || failed=1
done
exit "$failed"
