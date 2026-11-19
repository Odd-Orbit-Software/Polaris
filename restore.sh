#!/usr/bin/env bash
# Restore a backup made by backup.sh to a rooted LG webOS TV.
#
# Usage:
#   ./restore.sh [--full] [--yes] [backup_dir] [host] [key]
#
#   (default) core restore: /var/luna/preferences, /var/lib/webosbrew, /home/root and
#             /var/lib/polaris (Polaris settings + server credentials) exactly as backed up (extra files added since, e.g. new flag files or
#             init.d hooks, are removed). Undoes all settings/hook-level changes.
#   --full    additionally overwrites /var, /var/db (db8 database) and
#             /media/developer from the archives. Use only if the core restore
#             did not fix things.
#   --yes     don't ask for confirmation.
#
# Never restores kernel/rootfs/system partitions - those are read-only and were
# not touched; writing them is how webOS TVs get bricked.
#
# If SSH is broken but the TV boots: telnet <host> (Homebrew root telnet, if
# enabled) or re-enable SSH in the Homebrew Channel app, then rerun this.
# If the TV boot-loops: Homebrew's failsafe mode triggers after a crashed boot
# and disables all root customisations for one boot; reconnect and restore then.
set -euo pipefail

FULL=0; YES=0; ARGS=()
for a in "$@"; do
  case "$a" in
    --full) FULL=1 ;;
    --yes|-y) YES=1 ;;
    *) ARGS+=("$a") ;;
  esac
done
HERE="$(dirname "$(readlink -f "$0")")"
SRC="$(readlink -f "${ARGS[0]:-$HERE/backups/latest}")"
CONF="$HERE/tv.conf"   # TV_HOST / TV_KEY (see tv.conf.example)
[ -f "$CONF" ] && . "$CONF"
HOST="${ARGS[1]:-${TV_HOST:-}}"
KEY="${ARGS[2]:-${TV_KEY:-$HOME/.ssh/id_ed25519}}"; KEY="${KEY/#\~/$HOME}"
[ -n "$HOST" ] || { echo "Set TV_HOST in tv.conf (see tv.conf.example) or pass the TV's address"; exit 1; }
SSH=(ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=10 -o LogLevel=ERROR "root@$HOST")

[ -f "$SRC/core.tar.gz" ] || { echo "[!] No backup at $SRC"; exit 1; }
echo "[*] Verifying checksums in $SRC"
(cd "$SRC" && sha256sum -c --quiet SHA256SUMS)

echo "[*] Target: $HOST   Backup: $SRC   Mode: $([ $FULL = 1 ] && echo FULL || echo core)"
if [ $YES = 0 ]; then
  read -r -p "This overwrites TV state and reboots the TV. Continue? [y/N] " r
  [[ "$r" =~ ^[Yy]$ ]] || exit 1
fi

"${SSH[@]}" 'mkdir -p /tmp/restore && rm -rf /tmp/restore/*'

# Stage on the TV (in tmpfs) first, so a dropped connection can't leave a half-written state.
echo "[*] Uploading core archive..."
"${SSH[@]}" 'cat > /tmp/restore/core.tar.gz' <"$SRC/core.tar.gz"
"${SSH[@]}" 'mkdir -p /tmp/restore/core && tar -xzpf /tmp/restore/core.tar.gz -C /tmp/restore/core'

if [ $FULL = 1 ]; then
  for a in var var_db media_developer; do
    echo "[*] Uploading $a.tar.gz..."
    "${SSH[@]}" "cat > /tmp/restore/$a.tar.gz" <"$SRC/$a.tar.gz"
    "${SSH[@]}" "gzip -t /tmp/restore/$a.tar.gz"
  done
fi

echo "[*] Applying..."
"${SSH[@]}" FULL=$FULL 'sh -s' <<'EOF'
set -e
S=/tmp/restore/core
if [ "$FULL" = 1 ]; then
  tar -xzpf /tmp/restore/var.tar.gz -C / --overwrite 2>/dev/null || true
  tar -xzpf /tmp/restore/media_developer.tar.gz -C / --overwrite
  tar -xzpf /tmp/restore/var_db.tar.gz -C / --overwrite
fi
# Polaris's settings didn't exist at backup time: remove them (config, server credentials).
[ -d "$S/var/lib/polaris" ] || { [ -d /var/lib/polaris ] && echo "  removing /var/lib/polaris (added since backup)"; rm -rf /var/lib/polaris; }
# Remove files added since the backup, then put back the originals.
for d in var/luna/preferences var/lib/webosbrew home/root var/lib/polaris; do
  [ -d "$S/$d" ] || continue
  ( cd "/$d" && find . -type f -o -type l ) | while read -r f; do
    [ -e "$S/$d/$f" ] || [ -L "$S/$d/$f" ] || { echo "  removing added /$d/${f#./}"; rm -f "/$d/$f"; }
  done
  cp -a "$S/$d/." "/$d/"
done
chmod 600 /home/root/.ssh/authorized_keys 2>/dev/null || true
sync
echo "  restored; rebooting"
EOF
# Force reboot immediately so running services don't flush their in-memory state over the restored files.
"${SSH[@]}" 'sync; (sleep 1; reboot -f) >/dev/null 2>&1 &' || true
echo "[+] Restore applied. TV is rebooting (~1 min)."
