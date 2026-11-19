#!/usr/bin/env bash
# Backup of the writable state of a rooted LG webOS TV (LG C1, webOS 6).
# Read-only on the TV: nothing on the TV is modified.
#
# Usage: ./backup.sh [host] [key]
set -euo pipefail

CONF="$(dirname "$(readlink -f "$0")")/tv.conf"   # TV_HOST / TV_KEY (see tv.conf.example)
[ -f "$CONF" ] && . "$CONF"
HOST="${1:-${TV_HOST:-}}"
KEY="${2:-${TV_KEY:-$HOME/.ssh/id_ed25519}}"; KEY="${KEY/#\~/$HOME}"
[ -n "$HOST" ] || { echo "Set TV_HOST in tv.conf (see tv.conf.example) or pass the TV's address"; exit 1; }
SSH=(ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=10 -o LogLevel=ERROR "root@$HOST")
DEST="$(dirname "$(readlink -f "$0")")/backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DEST/inventory"
echo "[*] Backing up $HOST -> $DEST"

# --- 1. Inventory snapshot (for reference / diffing) -------------------------
"${SSH[@]}" 'cat /var/run/nyx/os_info.json' >"$DEST/inventory/os_info.json"
"${SSH[@]}" 'cat /proc/partitions; echo; mount' >"$DEST/inventory/partitions_mounts.txt"
"${SSH[@]}" 'ps -eo pid,args' >"$DEST/inventory/processes.txt"
"${SSH[@]}" 'netstat -tuln; netstat -tn' >"$DEST/inventory/sockets.txt" 2>/dev/null || true
"${SSH[@]}" 'cat /etc/hosts' >"$DEST/inventory/etc_hosts.txt"
"${SSH[@]}" 'ls -la /var/luna/preferences/ /var/lib/webosbrew/init.d/' >"$DEST/inventory/flag_files.txt"
"${SSH[@]}" 'for d in /usr/palm/applications/* /media/system/apps/usr/palm/applications/* /media/cryptofs/apps/usr/palm/applications/* /media/developer/apps/usr/palm/applications/*; do
  [ -f "$d/appinfo.json" ] && echo "$d|$(grep -o "\"title\"[^,]*" "$d/appinfo.json" | head -1 | cut -d\" -f4)|$(grep -o "\"version\"[^,]*" "$d/appinfo.json" | head -1 | cut -d\" -f4)"
done' >"$DEST/inventory/apps.txt"

# --- 2. File-level archives of the writable partitions ------------------------
# mmcblk0p55: /var (settings, homebrew config, /home, LG user data)
#   --one-file-system skips the app-jail bind mounts, tmpfs and /var/db.
echo "[*] Archiving /var (mmcblk0p55)..."
"${SSH[@]}" 'tar --one-file-system --numeric-owner -czpf - -C / var 2>/dev/null; true' >"$DEST/var.tar.gz"

# mmcblk0p54: /var/db (db8 database: launcher order, accounts, app data)
echo "[*] Archiving /var/db (mmcblk0p54)..."
"${SSH[@]}" 'tar --one-file-system --numeric-owner -czpf - -C / var/db 2>/dev/null; true' >"$DEST/var_db.tar.gz"

# mmcblk0p56: Homebrew Channel + developer apps (store apps are reinstallable; see apps.txt)
echo "[*] Archiving /media/developer..."
"${SSH[@]}" 'tar --numeric-owner -czpf - -C / media/developer 2>/dev/null; true' >"$DEST/media_developer.tar.gz"

# Small, high-value copy of the settings & homebrew config on their own (fast restore path).
# Includes Polaris's settings (/var/lib/polaris: config and server credentials) when present.
echo "[*] Archiving preferences + homebrew config..."
"${SSH[@]}" 'cd / && tar --numeric-owner -czpf - var/luna/preferences var/lib/webosbrew home/root $( [ -d var/lib/polaris ] && echo var/lib/polaris ) 2>/dev/null; true' >"$DEST/core.tar.gz"

# --- 3. Verify ----------------------------------------------------------------
for f in "$DEST"/*.tar.gz; do
  gzip -t "$f" || { echo "[!] Corrupt archive: $f"; exit 1; }
done
(cd "$DEST" && sha256sum ./*.tar.gz inventory/* >SHA256SUMS)
ln -sfn "$DEST" "$(dirname "$DEST")/latest"
du -sh "$DEST"/*.tar.gz
echo "[+] Backup complete: $DEST"
