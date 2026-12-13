#!/bin/bash
# Build the app and put it where the services run it. No root needed.
#   deploy/deploy.sh            build, copy, restart the app
#   deploy/deploy.sh --no-restart
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
dest=/data/offline/apps/local-library
bin=/data/offline/apps/bin

cd "$repo"
bun install --frozen-lockfile
bun run lint
bun run test

# An old build step drew the card's QR code into public/; the server draws it now.
rm -f public/qr.svg

NUXT_TELEMETRY_DISABLED=1 bun run build

mkdir -p "$dest/data" "$bin"
# Copy beside the live folder, then swap, so the running app never sees half a build.
rm -rf "$dest/app.new"
cp -r "$repo/.output" "$dest/app.new"
rm -rf "$dest/app.old"
[[ -d $dest/app ]] && mv "$dest/app" "$dest/app.old"
mv "$dest/app.new" "$dest/app"
git -C "$repo" rev-parse --short HEAD > "$dest/app/REVISION"

# The search tools, kept next to the library so the kit does not depend on ~/go.
# A new build is swapped in and its service restarted; the app's reader page needs the two
# to match.
if [[ -x $HOME/go/bin/kiwix-mcp ]] && ! cmp -s "$HOME/go/bin/kiwix-mcp" "$bin/kiwix-mcp"; then
  [[ -f $bin/kiwix-mcp ]] && cp -p "$bin/kiwix-mcp" "$bin/kiwix-mcp.old"
  install -m 755 "$HOME/go/bin/kiwix-mcp" "$bin/kiwix-mcp.new" && mv -f "$bin/kiwix-mcp.new" "$bin/kiwix-mcp"
  if [[ ${1:-} != --no-restart ]] && systemctl cat local-library-mcp.service >/dev/null 2>&1; then
    systemctl restart local-library-mcp.service
  fi
fi

# The library.local announcer (deploy/library-mdns.py).
if ! cmp -s "$repo/deploy/library-mdns.py" "$bin/library-mdns.py"; then
  install -m 755 "$repo/deploy/library-mdns.py" "$bin/library-mdns.py.new" && mv -f "$bin/library-mdns.py.new" "$bin/library-mdns.py"
  if [[ ${1:-} != --no-restart ]] && systemctl cat local-library-mdns.service >/dev/null 2>&1; then
    systemctl restart local-library-mdns.service
  fi
fi

if [[ ${1:-} != --no-restart ]] && systemctl cat local-library-app.service >/dev/null 2>&1; then
  systemctl restart local-library-app.service
  sleep 2
  systemctl --no-pager --lines=0 status local-library-app.service || true
fi
echo "deployed $(cat "$dest/app/REVISION") to $dest/app"

# The emergency guides are the part that must never break: open every one of them.
if [[ ${1:-} != --no-restart ]] && systemctl is-active --quiet local-library-app.service; then
  node scripts/check-emergency.mjs http://127.0.0.1
fi
