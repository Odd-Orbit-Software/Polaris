#!/usr/bin/env bash
# Build, copy to the TV and install Polaris (the same path the webOS dev tools use), then launch it.
# Usage: ./deploy.sh [--no-launch] [--servers] [host] [key]
#   --servers  copy servers.secret.json to the TV even if the TV already has server details
#              (by default it's only copied the first time, so setup done on the TV or by phone
#              in Settings → Servers isn't overwritten)
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

LAUNCH=1; PUSH_SERVERS=0
while [ "${1:-}" = "--no-launch" ] || [ "${1:-}" = "--servers" ]; do
  [ "$1" = "--no-launch" ] && LAUNCH=0
  [ "$1" = "--servers" ] && PUSH_SERVERS=1
  shift
done
CONF="../../tv.conf"   # TV_HOST / TV_KEY in the repo root (see tv.conf.example)
[ -f "$CONF" ] && . "$CONF"
HOST="${1:-${TV_HOST:-}}"
KEY="${2:-${TV_KEY:-$HOME/.ssh/id_ed25519}}"; KEY="${KEY/#\~/$HOME}"
[ -n "$HOST" ] || { echo "Set TV_HOST in tv.conf (see tv.conf.example) or pass the TV's address"; exit 1; }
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
  # Restart the service so the new code runs (it stays alive between calls), then start it again.
  "${SSH[@]}" "pkill -f '[s]ervices/$ID.service' || true"
  ssh -tt -i "$KEY" -o BatchMode=yes -o LogLevel=ERROR "root@$HOST" \
    "luna-send -n 1 -w 10000 luna://$ID.service/start '{}'; exit" </dev/null | sed 's/^/  /'
fi

if [ -f servers.secret.json ] && grep -q '"your-' servers.secret.json; then
  echo "[!] servers.secret.json still has placeholder values; not copying it (fill in your credentials first)"
elif [ -f servers.secret.json ]; then
  if [ $PUSH_SERVERS = 1 ] || ! "${SSH[@]}" "test -s /var/lib/polaris/servers.json"; then
    # Server credentials: copied straight to a root-only file on the TV, never printed.
    echo "[*] Copying server settings (root-only on the TV)"
    "${SSH[@]}" "umask 077; mkdir -p /var/lib/polaris && cat > /var/lib/polaris/servers.json && chmod 600 /var/lib/polaris/servers.json && rm -f /var/lib/polaris/jellyfin-session.json" < servers.secret.json
  else
    echo "[*] The TV already has server settings (Settings → Servers); not overwriting them (use --servers to)"
  fi
fi

if [ -f boot/60-polaris ]; then
  echo "[*] Installing the boot hook"
  "${SSH[@]}" "cat > /var/lib/webosbrew/init.d/60-polaris && chmod 755 /var/lib/webosbrew/init.d/60-polaris" < boot/60-polaris
fi

if [ $LAUNCH = 1 ]; then
  echo "[*] Launching $ID"
  ssh -tt -i "$KEY" -o BatchMode=yes -o LogLevel=ERROR "root@$HOST" \
    "luna-send -n 1 luna://com.webos.applicationManager/launch '{\"id\":\"$ID\"}'; exit" </dev/null
fi
