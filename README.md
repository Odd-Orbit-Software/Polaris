# LG C1 (rooted): privacy clean-up and Polaris launcher

TV: LG C1 OLED, webOS 6.5.3, rooted with Homebrew Channel, SSH as `root`.

**Setup:** copy `tv.conf.example` to `tv.conf` (git-ignored) and set the TV's address and your SSH key.
All scripts read it.

## Scripts
| Path | What it does |
|---|---|
| `backup.sh` | Backs up everything writable on the TV (`/var`, `/var/db`, `/media/developer`) plus a snapshot of the TV's setup, to `backups/<timestamp>/` (+ `latest` link) |
| `restore.sh [--full] [--yes] [dir]` | Core: puts back `/var/luna/preferences`, `/var/lib/webosbrew`, `/home/root` and Polaris's settings (`/var/lib/polaris`) exactly as backed up, then reboots. It removes the Polaris boot hook and settings if they weren't there at backup time. `--full` also restores all of `/var`, the TV's internal database and Homebrew |
| `tools/50-block-lg-telemetry` | Homebrew startup script: blocks 16 LG ad and tracking servers through the hosts file (installed at `/var/lib/webosbrew/init.d/`) |
| `tools/dnslog.py` | Passive DNS logger (Python 2.7 on the TV); writes to RAM only and stops after a time limit |

Backups contain SSH keys. Keep them private.

## What's been changed on the TV (2026-11-18)
- **Homebrew:** telnet off; firmware update servers blocked.
- **Privacy settings off:** ad tracking ID (Limit Ad Tracking on), screensaver ads, home and live promotions, promo videos, AI suggestion pop-ups, watch-history collection, HbbTV device ID, voice consent, Sports Alert.
- **Blocked:** LG ad and telemetry servers (tiers A + B).
- **Uninstalled:** 8 Ball Pool, LG Gaming Portal, LG Sports Playbook, Paramount+, NOW, Rakuten TV, Netflix, Disney+, HBO Max.
- **Installed:** Moonfin (Jellyfin) and Tonalo (Navidrome + Audiobookshelf).
- **Launcher:** LG tiles moved to the end of the stock launcher.

## Notes
- **`luna-send` prints nothing without a terminal:** use `ssh -tt ... '<cmd>; exit' </dev/null`.
- **The TV's Node is v8.12 (OpenSSL 1.0.2):** https requests need `ecdhCurve: 'auto'` for this server's P-384 certificates.

## Launcher
See `launcher/PLAN.md` (Polaris) and `launcher/design/`. Install or update with
`launcher/polaris/deploy.sh`. That also installs the boot hook `60-polaris` into
`/var/lib/webosbrew/init.d/`, which opens Polaris at start-up and keeps its helper service running.

**To stop Polaris taking over:**
- **Temporarily:** switch off Settings → General → Replace LG home.
- **Completely:** delete that hook, or run `./restore.sh`, then uninstall Polaris from the TV.
