// One package, no outside downloads (DEC-097, prod is a closed network): fails the build when the built app would
// load anything from outside the package, or names a host nobody has reviewed.
// Usage: node scripts/check-bundle.mjs <dist-dir>
import fs from 'node:fs';
import path from 'node:path';

const dist = process.argv[2] ?? 'ado-extension/dist';
// Hosts that may appear as text in the bundle, and why. None is fetched by the page itself, except Graph and
// SharePoint (the customer file, DEC-089), which the page calls only when SharePoint is on.
const KNOWN = {
  'www.w3.org': 'XML and SVG namespaces',
  'schemas.openxmlformats.org': 'Excel file format namespaces (SheetJS, the report)',
  'schemas.microsoft.com': 'Excel file format namespaces',
  'purl.oclc.org': 'Excel strict format namespaces',
  'sheetjs.openxmlformats.org': 'SheetJS namespace',
  'json-schema.org': 'JSON Schema identifiers (zod)',
  'react.dev': 'link in React error messages',
  'mui.com': 'link in MUI error messages',
  'developer.microsoft.com': 'Graph Explorer, opened by the user in a new tab',
  'graph.microsoft.com': 'Microsoft Graph, called for SharePoint files when SharePoint is on',
  'contoso.sharepoint.com': 'example link in a placeholder',
  'dev.azure.com': 'example address in a placeholder',
  'tfs.your-company.com': 'example address in a placeholder',
  'vcrm-relay.your-company.com': 'example address in a placeholder',
  'vcrm-relay.example.com': 'example address in a placeholder',
};

// The Open WebUI address a build bakes in (VITE_OPENWEBUI_URL) is configured on purpose: the page calls it.
for (const u of [process.env.VITE_OPENWEBUI_URL]) {
  try {
    if (u) KNOWN[new URL(u).hostname.toLowerCase()] = 'the configured Open WebUI (VITE_OPENWEBUI_URL)';
  } catch {
    /* not a URL: the app ignores it too */
  }
}

const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } };
walk(dist);
const problems = [];
for (const file of files) {
  if (!/\.(html|js|css|mjs)$/.test(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  const rel = path.relative(dist, file);
  // Anything the browser itself loads must come from the package.
  if (file.endsWith('.html')) for (const m of text.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)) if (/^(https?:)?\/\//i.test(m[1])) problems.push(`${rel}: loads ${m[1]} from outside the package`);
  if (file.endsWith('.css')) for (const m of text.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')]+)/g)) problems.push(`${rel}: loads ${m[1]} from outside the package`);
  if (/\.(m?js)$/.test(file)) for (const m of text.matchAll(/\bimport\s*\(\s*["'](https?:\/\/[^"']+)/g)) problems.push(`${rel}: imports ${m[1]} from outside the package`);
  for (const m of text.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)) {
    const host = m[1].toLowerCase();
    if (!KNOWN[host] && host !== 'localhost') problems.push(`${rel}: names ${host}, which is not on the reviewed list in scripts/check-bundle.mjs`);
  }
}
const unique = [...new Set(problems)];
if (unique.length) {
  console.error(`check-bundle: ${unique.length} problem(s) in ${dist}:\n  ${unique.join('\n  ')}`);
  process.exit(1);
}
console.log(`check-bundle: ${files.length} files, everything loads from the package; outside hosts named are only the reviewed ones.`);
