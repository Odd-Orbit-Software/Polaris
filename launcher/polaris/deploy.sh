#!/usr/bin/env bash
# Build, copy to the TV and install Polaris (the same path the webOS dev tools use), then launch it.
# Usage: ./deploy.sh [--no-launch] [host] [key]
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

LAUNCH=1
[ "${1:-}" = "--no-launch" ] && { LAUNCH=0; shift; }
HOST="${1:-<tv-ip>}"
KEY="${2:-$HOME/.ssh/your_tv_key}"
SSH=(ssh -i "$KEY" -o BatchMode=yes -o LogLevel=ERROR "root@$HOST")

IPK=$(./build.sh | tail -1 | cut -d' ' -f1)
ID=$(python3 -I -c 'import json;print(json.load(open("app/appinfo.json"))["id"])')
NAME=$(basename "$IPK")

echo "[*] Copying $NAME to the TV"
"${SSH[@]}" "cat > /media/developer/temp/$NAME" < "$IPK"

echo "[*] Installing"
# luna-send only prints with a TTY, hence -tt
ssh -tt -i "$KEY" -o BatchMode=yes -o LogLevel=ERROR "root@$HOST" \
  "luna-send -i -w 120000 luna://com.webos.appInstallService/dev/install '{\"id\":\"com.ares.defaultName\",\"ipkUrl\":\"/media/developer/temp/$NAME\",\"subscribe\":true}' 2>&1 | while read -r l; do echo \"  \$l\"; case \"\$l\" in *installed*|*FAILED*|*failed*|*errorText*) break;; esac; done; rm -f /media/developer/temp/$NAME; exit" </dev/null

if [ -f service/services.json ]; then
  # Installing resets the service's permissions; let Homebrew elevate it again.
  echo "[*] Elevating the helper service"
  "${SSH[@]}" "/media/developer/apps/usr/palm/services/org.webosbrew.hbchannel.service/elevate-service $ID.service" 2>&1 | grep -E '^\[' | sed 's/^/  /' || true
fi

if [ $LAUNCH = 1 ]; then
  echo "[*] Launching $ID"
  ssh -tt -i "$KEY" -o BatchMode=yes -o LogLevel=ERROR "root@$HOST" \
    "luna-send -n 1 luna://com.webos.applicationManager/launch '{\"id\":\"$ID\"}'; exit" </dev/null
fi
