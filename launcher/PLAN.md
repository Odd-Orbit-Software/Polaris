# Polaris: custom launcher for the LG C1

Polaris is a custom home screen for a rooted LG C1 OLED (webOS 6.5.3). It uses the Odd Orbit
brand and Orbi the mascot. The TV's address and SSH key live in the git-ignored `tv.conf` (see
`tv.conf.example` in the repo root).

- **Design:** `design/canvas/project/` (`*.dc.html` + `assets/`), mirrored from a private design canvas.
- **Status (2026-11-19):**
  - Phases 0–4 are done and tested on the TV. Polaris opens at boot and on wake from standby, and the remote's Home button returns to Polaris.
  - Polaris runs at about 57 fps on home and settings and 60 on idle.
  - **Next:** Phase 5 (Jellyfin / Audiobookshelf / Navidrome rows; needs credentials).

---

## 1. What Polaris does

| Feature | Detail |
|---|---|
| Opens on power-on | Opens every time the TV turns on (Quick Start wake **and** cold boot) |
| Splash | Orbi waving, logo symbol + "Polaris", greeting by time of day, about 2 s or until data loads; any key skips it |
| Home | Continue / Just added rows, Apps row, Inputs row (HDMI 1–4), clock, "TV home" button |
| Close to TV home | Back button or the "TV home" button exits Polaris to the stock LG home and inputs, which stay untouched as a fallback |
| Show / hide | Settings screen with an on/off switch per app; hidden apps stay installed |
| Reorder | Hold OK on an app tile to move it |
| Idle | After about 3 min untouched: a dim screen with a drifting clock and sleeping Orbi; any key wakes it. Later the TV's own power-saving takes over |
| Server data | Jellyfin (resume, next up, latest), Audiobookshelf (in progress, recently added), Navidrome (recent, newest) |

### The four screens (as approved)

1. **Splash** (`Splash.dc.html`):
   - `orbi-welcome.png`, rises in from the bottom-left;
   - logo symbol and "Polaris" in 128 px Outfit, greeting, orbit loader;
   - starfield and planet the same as on Home, so the change to Home feels continuous.
2. **Home** (`Main.dc.html`):
   - **Header:** logo symbol and the name, clock and date, "TV home" pill, settings.
   - **Continue / Just added:** a toggle above 3 large cards. Each card shows the source app, a progress bar, a title and detail.
   - **Apps:** 196×124 tiles (Moonfin, Tonalo, YouTube, Crunchyroll, Prime Video, Apple TV, Show/hide).
   - **Inputs:** 4 pills with the TV's own input labels (renamed inputs show their names).
   - **Background:**
     - about 140 twinkling stars, 6 sparkles and a slow drift;
     - a ringed gas giant (SVG, logo style) in the bottom-right;
     - **Orbi (`orbi-sitting.png`) sitting on top of the planet**, 260 px tall.
3. **Settings** (`Edit.dc.html`): `orbi-tinkering-facing-right.png` floats on the left. The panel on the right has a 4-column grid of app switches and a Done button.
4. **Idle** (`Idle.dc.html`):
   - near-black background, dim stars;
   - the clock, date, sleeping Orbi (breathing, with floating "z z Z") and wake hint wander as one group to protect the OLED from burn-in;
   - drift loop of several minutes on the TV (60 s in the mockup).

### Brand
- **Palette:**

  | Role | Hex |
  |---|---|
  | Background | `#090B1D` (matches the logo's background) |
  | Surface | `#171A2B` |
  | Violet | `#8B7CF6` |
  | Teal (focus/accent) | `#59C3C3` |
  | Gold | `#F2C078` |
  | Text | `#EAEAF2` |
  | Muted text | `#A7ACC3` |

- **Type:** Outfit (headings, the name), Inter (text). These must be **bundled in the app**, since the TV shouldn't fetch Google Fonts.
- **Logo:** the symbol only (`odd-orbit-mark.png`, cut out from the brand avatar), never the "Odd Orbit Software" banner.
- **App tiles** use letter monograms, never other companies' logos.
- **Mirroring:** the settings Orbi is mirrored, so her orbit emblems tilt the opposite way to the logo. Accepted for now; a "facing right" generation prompt is optional.

---

## 2. Architecture

```
polaris/                          (webOS IPK, id: ie.oddorbit.polaris — to confirm)
├── app/        web app (HTML/CSS/JS, no framework, 1920×1080)
│   ├── index.html, css/, js/
│   ├── assets/  (Orbi PNGs → WebP, mark, fonts)
│   └── appinfo.json
└── service/    JS service (ie.oddorbit.polaris.service), elevated by Homebrew
    └── service.js
```

### Web app
- Plain JS. Spatial navigation for the remote: arrow keys, OK = 13, Back = 461.
- Calls Luna through `webOS.service.request` / `PalmServiceBridge`.
- **Launch an app:** `luna://com.webos.applicationManager/launch {id}`.
- **Switch input:** launch `com.webos.app.hdmi1`…`hdmi4`.
- **Exit to TV home:** `webOS.platformBack()`, or launch `com.webos.app.home`.
- **Stored settings** (shown/hidden apps, order): in the service, so they survive app reinstalls, plus localStorage as a cache.

### Helper service (Node **v8.12**)
1. **Opens Polaris on power-on.** It subscribes to `luna://com.webos.service.tvpower/power/getPowerState` and launches Polaris on the change to "Active". This covers Quick Start wake-ups, which never reboot the TV.
   - **Cold boots:** a Homebrew `init.d` hook launches Polaris once at boot. It's about 40 s late, because Homebrew's startup runs after LG's app manager (`sam`) has already started.
2. **Fetches server data**, so the browser engine's cross-site restrictions don't apply. Every https request must use **`ecdhCurve: 'auto'`**, because Node 8 offers only P-256 by default and the Nginx Proxy Manager certificates are ECDSA P-384. Audiobookshelf was re-issued as RSA; the others may not be.
   - **Jellyfin:** `/Users/{id}/Items/Resume`, `/Shows/NextUp`, `/Users/{id}/Items/Latest` (API key header)
   - **Audiobookshelf:** `/api/me/items-in-progress`, `/api/libraries/{id}/personalized` (Bearer token)
   - **Navidrome (Subsonic):** `getAlbumList2?type=recent|newest` (token = md5(password+salt))
   - Artwork is proxied or cached as needed.
3. **Lists apps:** `listApps` / `listLaunchPoints` need elevated permissions, which is why the service is elevated.
4. Node 8 has no `https.get(url, options, cb)` form; use `url.parse` and an options object.

### Home button → Polaris and power-on (built and tested 2026-11-19)
**As built:**
- **Redirect delay 600 ms.** Measured:
  - redirecting immediately gives LG → Polaris → LG → Polaris, because the LG home grabs the screen back at the end of its animation;
  - 600 ms gives one clean LG → Polaris switch, with the LG home on screen for about 0.65 s.
  - Tunable via `setConfig({redirectDelayMs})`.
- **Ending the allowance:** it ends when any other app comes to the front, including Polaris more than 3 s after the allowance was given.
- **Loop limit:** 6 redirects per 10 s, then a 60 s pause.
- **Power-on:** the service launches Polaris on `Suspend` → processing `"Screen On"`, about 4 s before `state: "Active"`. Measured: screen on → Polaris on screen in about 3.6 s, with the last input (e.g. HDMI 2) visible meanwhile.
- **Boot:** `boot/60-polaris` (installed into Homebrew's `init.d` by `deploy.sh`) re-elevates the service, starts it and opens Polaris about 40 s into the boot.
- **Debug log:** `/tmp/polaris-service.log` on the TV (RAM, cleared at boot).
- **Standby test without the remote:** `luna://com.webos.service.tvpower/power/powerOff {"reason":"remoteKey"}`, then a Wake-on-LAN magic packet to the TV's wired MAC.

**Original plan:**
The remote's Home button is handled by the TV itself; apps never receive it.

**What a test showed:** pressing Home (sent via `networkinput/sendSpecialKey HOME`) brings
`com.webos.app.home` to the front as an ordinary card window. `applicationManager/getForegroundAppInfo`
(subscribed) reports the change.

**Plan:**
- **Redirect:** the elevated helper service subscribes to foreground changes. When `com.webos.app.home` comes to the front and the user didn't choose it, it launches Polaris.
- **Visible flash:** the LG home shows for a moment first. It's drawn before anyone can react, so the flash can't be avoided without modifying the TV's system software, which we won't do (see constraints below).
- **Deliberate access:** Polaris's "TV home" button and Back-twice call a service method that allows the LG home through until the user leaves it.
- **Safety:**
  - a "Replace LG home" switch in Settings → General (default on);
  - loop protection: more than 3 redirects in 10 s means stop and leave the LG home alone;
  - if Polaris fails to launch, the user simply stays on the LG home.
- **Power-on:** the same redirect replaces the LG home bar that opens at power-on.

### Future investigations (not started)

#### A. Intercept the Home button at the input level: no LG home flash at all
**Goal:** the remote's Home press never reaches the TV, so the LG home is never triggered (today it flashes for about 0.65 s before the redirect).

**Idea:** a small root daemon (started by the boot hook)
- opens the remote's Linux input device (`/dev/input/event*`) and grabs it exclusively (`EVIOCGRAB`);
- re-emits every event unchanged through a virtual device (`/dev/uinput`), **except Home**;
- on Home, launches Polaris instead (`applicationManager/launch`).

**Why this one:**
- **Nothing of LG's is modified.**
- **Safe failure mode:** if the daemon dies, the kernel drops the grab and the remote works normally again (Home → LG home, then the current redirect as a fallback).

**To check first (read-only):**
1. Which input devices exist (`/proc/bus/input/devices`), and whether the IR remote and the Magic Remote (Bluetooth) appear as evdev devices or go through LG's own path (`lginput2`).
2. Which key code Home sends (e.g. `KEY_HOMEPAGE`/172 or an LG-specific code).
3. Whether `/dev/uinput` exists, or the `uinput` module can be loaded.
4. Whether a grab disturbs the pointer, voice or number keys.
5. How to write it: probably a small C or Python 2.7 program (both are on the TV).

**Keep:** the current foreground redirect as the fallback.

#### B. Cold boot straight into Polaris
**Today:**
- **Wake from standby (Quick Start, the normal case):** last input, then Polaris about 3.6 s after the screen comes on.
- **Cold boot** (power cut, update, reboot): LG logo, then last input / LG home, then Polaris about 40 s in, because Homebrew's `init.d` hooks run late (`devmode.service`).

**Cheap experiment:** the TV reopens `general.lastInputApp` (currently `com.webos.app.hdmi2`) at boot. Set it to `ie.oddorbit.polaris` via `setSystemSettings` and reboot.
- If it's accepted, the TV itself opens Polaris right after the logo.
- If it's rejected, the TV most likely falls back to the LG home.
- Low risk: `restore.sh` reverts it.

**Not worth it:** anything earlier means injecting into system services' start-up (e.g. `/var/systemd/system/env/*.env`, read by `sam.service`), which risks an unbootable UI for a rare event.

### Settings to change on the TV (via `restore.sh`-covered paths only)
- `general.homeAutoLaunch` → `off`, so the LG home bar doesn't pop up over Polaris. Confirm with the user first.
- Optionally hide the LG screensaver while Polaris is active (register a screensaver request, as Tonalo does).

---

## 3. Constraints and decisions already made

- **Opening a specific item in another app isn't possible:** Moonfin, Tonalo and the official Jellyfin app ignore launch parameters, so Continue cards open the app's home (one extra OK press).
  - **Planned:** upstream PRs adding launch-to-item support to Moonfin (`Moonfin-Client/Smart-TV`) and Tonalo (`Wzkiie/tonalo`). Polaris passes `{itemId}` in its launch parameters anyway, so it works once those apps support it.
  - **Fallback (untested):** Jellyfin "play on session" remote control.
- **The system partition is read-only.** LG's own tiles can't be removed or hidden in the stock home; Polaris hides them in its own UI only.
- **Never restart `sam`:** it would wipe Homebrew's in-memory patch (`sampatcher.py`) and risk a boot loop.
- **OLED:** nothing static and bright for long. Idle drifts; after a longer idle period, let the TV's power-saving take over.
- **Performance** (measured on the TV, 2026-11-18):
  - **Engine and resolution:** webOS 6 runs Chromium 79 and renders apps at **4K** (`devicePixelRatio` 2), so there are 4× the pixels to draw.
  - **Many small animated elements are expensive:** 60 star `<span>`s each animating opacity gave **52 fps**. The cost scaled with the number of star *elements on the page*, not the number animating at once; rotating which stars twinkle didn't help, and the glow made no difference.
  - **The fix:** all 60 twinkling stars on **one canvas** redrawn at 30 fps gives **57–58 fps with no stutters**. Redrawing at 60 fps or drawing 100 stars was worse.
  - **Cheap:** six SVG sparkles (scale/opacity) cost nothing measurable.
  - **Drift removed:** the full-sky drift cost about 1 fps and looked like jumping on the TV.
  - **How to measure:** launch with params `{"perf":"http://<pc>:8765/"}` while running `polaris/tools/perf_listener.py <out.json>`. The app tours every screen and POSTs fps, stutters and worst frame.
- **Packaging:** the webOS installer rejects GNU `ar`'s `name/` members ("ipk verified failed", errorCode -5). `build.sh` writes a plain BSD-style ar archive instead.
- **Credentials** (Jellyfin API key, Navidrome user + password/token, ABS token) are stored only on the TV, in the service's data folder. Never in the repository or the design.

---

## 4. Build phases

| # | Phase | Estimate | Done when |
|---|---|---|---|
| 0 | Backup (`./backup.sh`) and create `launcher/polaris/` | 10 min | Backup verified |
| 1 | Static app: 4 screens from the design, spatial navigation, real clock, bundled fonts, WebP assets | 2–3 h | Runs in a desktop browser at 1920×1080 with the keyboard |
| 2 | IPK packaging and install on the TV (Homebrew install service); check animation frame rate | 30 min | Polaris launches from the LG home |
| 3 ✅ | Live app list with real icons (via elevated service), launching apps and inputs, show/hide saved; Settings (General + Apps); Back twice to close | — | Done 2026-11-18 |
| 4 ✅ | Service: elevation, `listApps`, persistent (keep-alive activity), Home-button redirect, power-on launch, "Replace LG home" setting; boot hook; TV screensaver hold | — | Done 2026-11-19. Tested: Home → Polaris; "TV home" → LG home stays; reboot; wake from standby |
| 5 | Service: Jellyfin / ABS / Navidrome rows (needs credentials from the user) | 1–1.5 h | Real Continue / Just added cards with artwork |
| 6 | Polish, reboot test, standby-overnight test; update `restore.sh` coverage | 30 min | Survives reboot and Quick Start wake |

**Rollback:**
1. Uninstall the Polaris IPK.
2. Remove its `init.d` hook.
3. Turn `homeAutoLaunch` back on.

`./restore.sh` (core) undoes steps 2–3.

---

## 5. Asset inventory

| File (in `design/cutouts/` or `design/canvas/project/assets/`) | Used on |
|---|---|
| `odd-orbit-mark.png` | Header and splash |
| `orbi-welcome.png` | Splash |
| `orbi-sitting.png` | Home (on the planet) |
| `orbi-tinkering-facing-right.png` | Settings |
| `orbi-sleeping.png` | Idle |
| `orbi-chibi-*.png` (small, from the emote sheet) | Spare; e.g. loading or empty states |
| `design/raw/*.jpg` | User-generated originals on a green background |
| `design/orbi-launcher-prompts.md` | Prompts used to generate them |

**Re-keying a raw image:**
```bash
magick raw/X.jpg -resize 1400x1400\> \
  \( +clone -fx "1-min(1,max(0,(g-max(r,b)-0.10)/0.28))" -blur 0x0.6 \) \
  \( -clone 0 -channel G -fx "min(g,max(r,b)*1.04)" +channel \) \
  -delete 0 +swap -compose CopyOpacity -composite -trim +repage cutouts/X.png
```
