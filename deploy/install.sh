#!/bin/bash
# One-time setup, as root: pkexec /path/to/deploy/install.sh
# Installs the system services and the polkit rule, then starts them. Safe to run again.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
[[ $EUID -eq 0 ]] || { echo "run with pkexec" >&2; exit 1; }
[[ -f /data/offline/apps/local-library/app/server/index.mjs ]] || { echo "run deploy.sh first: the app is not in /data/offline/apps/local-library" >&2; exit 1; }
[[ -x /data/offline/apps/bin/library-mdns.py ]] || { echo "run deploy.sh first: library-mdns.py is not in /data/offline/apps/bin" >&2; exit 1; }
[[ -x /data/offline/apps/bin/kiwix-mcp ]] || { echo "run deploy.sh first: kiwix-mcp is not in /data/offline/apps/bin" >&2; exit 1; }

# The names before the rename. Two sets would fight for the same ports.
for old in library-kiwix library-mcp library-llama library-app; do
  if [[ -e /etc/systemd/system/$old.service ]]; then
    systemctl disable --now "$old.service" || true
    rm -f "/etc/systemd/system/$old.service"
  fi
done

install -m 644 "$here"/local-library-{kiwix,mcp,llama,app,mdns}.service /etc/systemd/system/
install -m 644 "$here"/50-local-library.rules /etc/polkit-1/rules.d/
rm -f /etc/polkit-1/rules.d/50-home-library.rules   # the name before the rename
systemctl daemon-reload
systemctl enable --now local-library-kiwix.service local-library-mcp.service local-library-llama.service local-library-app.service local-library-mdns.service
# The app is cheap to restart and may have new paths; the others keep running.
systemctl restart local-library-app.service
systemctl --no-pager --lines=0 status 'local-library-*.service' || true
