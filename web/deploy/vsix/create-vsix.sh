#!/bin/sh
# Packages the VSIX. The version is VERSION when set (release builds bake in the
# app's version, DEC-099), else date-based (YYYY.MMDD.HHMM, UTC), so every build
# installs over the last one. Ported from docgen-frontend/src/deployment/create-vsix.sh.
set -eu

root_dir="${VSIX_ROOT_DIR:-/opt/ado-extension}"
out_dir="${VSIX_OUT_DIR:-/opt/ado-extension/out}"
manifest_path="${root_dir}/vss-extension.json"
mkdir -p "$out_dir"

node - "$manifest_path" <<'NODE'
const fs = require('fs');
const p = process.argv[2];
const j = JSON.parse(fs.readFileSync(p, 'utf8'));
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const given = (process.env.VERSION || '').trim();
if (given && !/^\d+\.\d+\.\d+$/.test(given)) {
  console.error(`VERSION must look like 1.2.3, got "${given}"`);
  process.exit(1);
}
j.version = given || `${now.getUTCFullYear()}.${parseInt(pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()), 10)}.${parseInt(pad(now.getUTCHours()) + pad(now.getUTCMinutes()), 10)}`;
fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
console.log('Extension version', j.version);
NODE

rm -f "${out_dir}"/*.vsix
tfx extension create --manifest-globs vss-extension.json --root "$root_dir" --output-path "$out_dir" --no-prompt
ls -1 "${out_dir}"/*.vsix
