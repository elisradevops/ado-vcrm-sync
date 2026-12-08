#!/bin/sh
# At container start: config.js from the environment (write-config.sh), then the
# Content-Security-Policy for nginx. Ported from docgen-frontend/src/deployment/env-uri-init.sh.
set -eu
target_dir="/usr/share/nginx/html"

RELAY_URL="${RELAY_URL:-}"
OPENWEBUI_URL="${OPENWEBUI_URL:-}"
SHAREPOINT="${SHAREPOINT:-}"
if [ -z "$RELAY_URL" ]; then
  echo "vcrm-web: RELAY_URL is not set: the standalone page cannot sign in to ADO (the VSIX does not need it)." >&2
fi
# config.js and its link in index.html: the same writer the VSIX builder uses (DEC-099).
/bin/sh /usr/local/bin/vcrm-write-config.sh "$target_dir"

# Content-Security-Policy (security brief, finding S-1): scripts from this
# site only; network calls to this site, the configured relay (the browser
# never calls ADO directly in the standalone variant), Open WebUI and, with
# SharePoint on, Microsoft Graph and the SharePoint/OneDrive download hosts
# (DEC-097); no framing. Inline styles stay allowed: MUI and the motion layer
# set them at run time.
origin_of() { printf '%s' "$1" | sed -E 's#^([a-z]+://[^/]+).*#\1#'; }
connect="'self'"
for u in "$RELAY_URL" "$OPENWEBUI_URL"; do
  [ -z "$u" ] && continue
  o=$(origin_of "$u")
  case "$o" in
    http://*|https://*) connect="$connect $o" ;;
    *) echo "An address is not an http(s) URL ($u); aborting." >&2; exit 1 ;;
  esac
done
# As the page decides (runtimeConfig.ts sharePointOn): any value but "off" is on; not set means on with a relay.
sp=$(printf '%s' "$SHAREPOINT" | tr 'A-Z' 'a-z')
sp_on=off
if [ -n "$sp" ]; then [ "$sp" != "off" ] && sp_on=on; elif [ -n "$RELAY_URL" ]; then sp_on=on; fi
if [ "$sp_on" = "on" ]; then
  connect="$connect https://graph.microsoft.com https://*.sharepoint.com https://*.sharepointonline.com https://*.sharepoint.us https://onedrive.live.com https://*.onedrive.com"
fi
mkdir -p /etc/nginx/snippets
cat > /etc/nginx/snippets/vcrm-csp.conf <<CSP
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src $connect; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'" always;
CSP
echo "vcrm-web: CSP allows connections to $connect"
