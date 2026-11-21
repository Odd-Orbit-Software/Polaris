# Polaris: custom launcher for the LG C1

Polaris is a custom home screen for a rooted LG C1 OLED (webOS 6.5.3). It uses the Odd Orbit
brand and Orbi the mascot. The TV's address and SSH key live in the git-ignored `tv.conf` (see
`tv.conf.example` in the repo root).

- **Design:** `design/canvas/project/` (`*.dc.html` + `assets/`), mirrored from a private design canvas.
- **Status (2026-11-19):**
  - Phases 0–5 are done and tested on the TV. Polaris opens at boot and on wake from standby, and the remote's Home button returns to Polaris.
  - Polaris runs at about 57 fps on home and settings and 60 on idle (re-checked 2026-11-20 after fixing the Phase 5 cover-blur regression).
  - Phase 5 done 2026-11-19: Continue and Just added from Jellyfin, Audiobookshelf and Navidrome are live on the TV.
  - **Next:** Phase 6 polish, then the Phase 7 backlog.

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
| 5 ✅ | Shelves from Jellyfin (user login; standard `Authorization` header), Audiobookshelf (token) and Navidrome (Subsonic salted token). Mixed by recency, 12 per shelf, covers as data URIs. Credentials root-only on the TV (`/var/lib/polaris/servers.json`, from the git-ignored `servers.secret.json`). Rows scroll sideways by whole items: 3 cards, no partial cards | — | Done 2026-11-19 |
| 6 | Polish ✅ (2026-11-19): `restore.sh`/`backup.sh` cover `/var/lib/polaris`; scrolling titles on the focused card; TV's own Japanese fonts in the font stacks; Inputs row scrolls with arrows. **Still to run separately:** overnight standby test and standby network capture | — | Code done; Magic Remote confirmed by user; overnight + network checks pending |
| 6a ✅ | UI/UX review fixes (critique 2026-11-19, 24/40): spatial nav (nearest row first, band-strict up/down, lost-focus recovery, selected-tab landing); loading skeletons and focusable empty/error panels with retry; partial-outage line; splash waits for shelves (1.8–3.5 s); 'Opening…' feedback; 20 px type floor and contrast-passing greys; tabs switch on focus with quiet selected style; TV home button removed (Back twice); clickable row arrows and wheel; scrolling settings grid; store apps shown by default | — | Done 2026-11-19 |
| 6b ✅ | Persona round: hold OK on an app to move it (acts on release; hold proven by key-repeat; 900 ms fallback if no release); Back goes to row start, then first app, then Back twice exits; focused app shows its name in icons-only mode; Orbi tips (one per start, 4 total) + 'Tips from Orbi' setting that also hides the Back hint; in-TV server setup stays backlog 7.8 | — | Done 2026-11-19; hold-to-move needs a real-remote test |
| 7 | Feature backlog (agreed 2026-11-19); see section 6 | per feature | Each feature tested on the TV |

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

---

## 6. Feature backlog: Phase 7 (agreed 2026-11-19)

Ordered **most → least complex**. Effort is a rough estimate for the build plus testing on the TV.

| # | Feature | Complexity | Depends on |
|---|---|---|---|
| 1 | Privacy shield | Large | — |
| 2 | Seasonal Orbi | Large (art + code) | Time-of-day sky (shared sky layer) |
| 3 | Input awareness | Medium–large | — |
| 4 | Smart app order | Medium | — |
| 5 | Orbi reacts | Medium | Input awareness (for the PS5 moment) |
| 6 | Time-of-day sky + night mode (real sunrise/sunset, calculated on the TV) | Small–medium | — |
| 7 | Server status dot | Small | Phase 5 (server connections) |
| 8 | Server setup and app choice in the UI | Medium | Phase 5 |

### 7.1 Privacy shield (large)
A Settings tab showing what's being blocked, and warning if an LG update undoes it.
- **Status checks**, run by the helper service, read-only:
  - telemetry hosts block present (`lg-telemetry-block` marker in `/etc/hosts`);
  - update block present;
  - Homebrew flags set (`webosbrew_block_updates`, `webosbrew_telnet_disabled`);
  - privacy settings still off (ad tracking, home promotions, etc. via `getSystemSettings`).
  - Each one is ✅ or ⚠ with a plain explanation.
- **"Blocked today" count:** the hosts file blocks silently, so counting needs a lightweight, always-on DNS counter, e.g. a slimmed `tools/dnslog.py` that only counts names matching the block list (RAM only, no logging of other lookups). Measure its CPU cost on the TV; drop the count if it's not negligible.
- **Alert:** a small ⚠ on the gear icon if any check fails, e.g. after an LG update.

### 7.2 Seasonal Orbi (large: art + code)
- **Date-driven themes:** Christmas (1–26 Dec, snow on the sky canvas), Halloween (24–31 Oct), St Patrick's (14–17 Mar), Easter (Good Friday–Easter Monday, computed), New Year's Eve (31 Dec–1 Jan, fireworks on the sky canvas), Perseids (11–13 Aug: stargazing Orbi plus real shooting stars; the Geminids, 13–14 Dec, only add shooting stars over the Christmas theme) and Birthdays (Settings → Birthdays: name + date; beats any season). Each theme is an Orbi outfit variant for every pose (sitting, welcome, tinkering, sleeping), plus sky tweaks. Prompts: `design/orbi-seasonal-prompts.md`.
  - *Code done (2026-11-19):* `js/seasons.js` (dates, Easter, priority, greetings, art swap from `assets/img/seasonal/<theme>/<pose>.webp` with fallback), sky effects (snow, confetti, petals, fireworks, shooting stars) in the twinkle loop, Settings → Seasons & birthdays (switch, up to 5 birthdays, name/day/month editor). Test with `?date=YYYY-MM-DD` or `?season=<id>`. *Art done (2026-11-20):* all 7 themes × 4 poses in `assets/img/seasonal/`, made with `design/tools/seasonal_convert.py` (keys green incl. St Patrick's darker backdrop, drops Gemini ghost leftovers, aligns each image to the everyday cutout by face and body; `js/seasonal-art.js` says how far hats and props reach so she keeps her size and place).
  - *TV frame rate (2026-11-20, home / settings / idle):* no effects 47.5 / 55.5 / 59.8; fireworks 46.5 / 54.3 / 59.9; snow + Geminids 44 / 52.7 / 59.5; petals 45–47 / 53.9 / 59.1; Perseids 48 / 55.5 / 59.8. Effects cost 0–4 fps after drawing particles as cached glow sprites (fireworks were 41 on home with two arcs per spark). On-screen keyboard for birthday names confirmed on the TV by the user (2026-11-20). **7.2 complete.**
  - *Home fps regression found and fixed (2026-11-20):* bisected on the TV to Phase 5's blurred cover backdrops (`filter: blur(18px)` on square covers). The starfield behind redraws 30×/s, so the TV recomputed the blur every frame: home fell from ~57 to ~48 fps. Covers are now blurred once into a small canvas; home is back to 56–58.
- **Art:** generate with `design/orbi-launcher-prompts.md` (same pose, new outfit), key out with the green-screen recipe, then check against the Orbi consistency checklist.
- **Code:** a theme manifest (date ranges, then assets and sky options); Settings → General → Seasonal themes on/off. Snow must use the same one-canvas approach as the twinkles, to stay at about 57 fps.
- **First target:** Winter, for December 2026.

### 7.3 Input awareness (medium–large)
- **Live input status:** subscribe to `com.webos.service.eim` input status. Show each input's connected/active state, and a glowing "On" badge when a device (e.g. the PS5) is awake and sending a signal.
- **Prompt:** when a device turns on while Polaris is showing, Orbi offers "PS5 just turned on: switch to it?" (one OK). Settings let you choose: offer / switch automatically / ignore.
- **To investigate:** which `eim`/CEC fields reflect device power vs. a cable merely plugged in; whether a device can be woken over CEC from Polaris.
  - *Done (2026-11-20):* `eim/getAllInputStatus` only says what's configured (`connected` is always true, `hdmiPlugIn` goes stale); **`eim/getHDMISignalInfo`** gives each port's `5v` and `signal` (`"TRUE"`/`"FALSE"`, and the firmware sometimes spells it `"FASLE"`). `signal` = the device is on and sending a picture. It doesn't push updates, so `js/inputs.js` polls it every 3 s while Polaris is on screen (no fps cost: home 56 fps). Inputs show a glowing **On** badge; when a device wakes, Orbi offers "PS5 Game Console just turned on" with **Switch to it** focused (one OK; Back or 20 s dismisses). Settings → General → *When a device turns on*: Offer to switch / Switch to it / Do nothing. No offer for devices already on when Polaris appears or returns, or while in Settings.
  - *Not done:* waking a device over CEC from Polaris (`eim/cec/sendKeyEvent` exists; the PS5 reports `hasPowerKey: false`). Left untested so nothing on the TV gets switched on unasked.
  - *Confirmed on the TV by the user (2026-11-20):* turning the PS5 on brings up Orbi's offer and switching works. **7.3 complete.**

### 7.4 Smart app order (medium)
- **Usage counting:** count launches per app (decaying over about 2 weeks so habits can change).
- **Setting:** App order = Smart / Manual.
- **Manual mode** needs the reorder UI promised in the design: hold OK on a tile, move it with left/right, OK to drop. The order is saved in Store, then mirrored to the service.
- Show/hide stays independent.
  - *Done (2026-11-20), confirmed on the TV by the user (remote and Magic Remote pointer):* each launch from Polaris (app tiles and Continue cards) adds to a score that halves every 7 days (`appUsage`). **Smart** order (default): unpinned apps sort by score, ties keep the saved order, so nothing moves until there's real use. **Holding OK on an app pins it** to that slot (gold dot; `appPins`); moving it onto another pinned app swaps them; **Back in move mode unpins**. The row only re-sorts when Polaris is opened or comes back, never while browsing. Settings → Show & hide apps → *App order*: Most used first / As arranged (switching to As arranged freezes the current row). With the Magic Remote pointer OK arrives as a mouse click, so a 0.7 s pointer hold lifts/pins the app and a click places it. Also fixed: the Settings app grid measured from the panel instead of the grid, so it scrolled a row too early.

### 7.5 Orbi reacts (medium)
Small, occasional Orbi moments on the home screen:
- a wave (`orbi-welcome` art) when you come back after more than 4 h away;
- a cheer when a new episode or album lands (needs Phase 5);
- "PS5's on!" with input awareness.
- **Rate-limited:** at most one moment every 30 min; never during the first seconds of navigation.
- **Art:** reuse the existing poses where possible; new expressions via the prompts.
- **Setting:** Orbi reactions on/off.
- **Animation:** deferred to a possible future update (2026-11-21). Veo prompts for short clips of the sitting pose are kept in `design/orbi-animation-prompts.md`; for now Orbi stays static art.
  - *Built (2026-11-21), static art:* `js/reacts.js`. The sitting Orbi moves as a whole (CSS transform: a wiggle for welcome back, a double hop for something new, a single hop with the device-on offer) and a speech bubble with a tail appears in the empty sky above her (clear of the cards and of every seasonal outfit). **Welcome back** when the first key press, start-up or return to Polaris comes more than 4 h after the last key press (good morning / afternoon / evening, or night owl). **Something new**: the newest Just added date is remembered; anything newer on a later shelf load gets "New in Just added: <title>" or "N new things in Just added" (the first load only sets the baseline). At most one moment per 30 min; each waits for 4 s without key presses on the home screen, no tip or offer showing and no app being moved, and is dropped after 2 min. Any key hides the bubble. Settings → General → *Orbi reactions*. Testing: `OrbiReacts.test('welcome' | 'cheer' | 'hop')` in a browser, or launch params `{"react":"welcome"}` on the TV. *On the TV (2026-11-21):* home 55–57 / settings 57 / idle 60 fps (unchanged); welcome and new-item bubbles show above Orbi, clear of the row arrow. Reactions confirmed working on the TV by the user. **7.5 complete.**

### 7.6 Time-of-day sky + night mode, following real sunrise/sunset (small–medium)
- **Sun times calculated on the TV:** sunrise and sunset from the date plus latitude/longitude, using the standard NOAA solar-position formulas (about 40 lines of JS, no network, no weather API). Recompute once a day and at wake.
- **Location:**
  - **Default:** the TV's timezone (`Europe/Dublin` → Dublin's coordinates), within minutes of the real sunset across Ireland.
  - **Optional:** a coarse city picker in Settings → General.
  - **Stored only on the TV** (Store); never in the repo or sent anywhere.
- **Sky phases:**
  - dawn: about 45 min before sunrise → sunrise;
  - day;
  - dusk: about 45 min before sunset → sunset, a warm horizon tint;
  - twilight: sunset → +45 min, cooling;
  - night: a deep palette.
  - Phases fade over minutes by recolouring the canvas layers (no new animated elements, so performance is unchanged).
  - Follows the seasons automatically, from Irish summer sunsets around 22:00 to winter ones before 16:30.
- **Night mode:** dims the whole UI by about 25% and slows the twinkle. It's easy on the eyes and on the OLED.
  - **Starts at a set time** (e.g. 23:00) **or** at an offset after sunset (e.g. "2 h after sunset").
  - Ends at sunrise or a set time.
- **Settings:**
  - Sky follows daylight: on/off.
  - Location: Auto (timezone) / city.
  - Night mode: off / from [time] / [n] h after sunset.
- **Testing aid:** a `?now=` override, to preview dusk and night without waiting.
  - *Built (2026-11-21), on the TV:* `js/daylight.js`. Sunrise/sunset from the sunrise equation (checked against Dublin: 04:56/21:56 at midsummer, 08:38/16:07 at midwinter). The TV reports `Europe/Dublin`, so Auto picks Dublin; Location can also be Dublin, Cork, Galway, Limerick, Donegal, Belfast, London, Manchester, Edinburgh, Paris or New York. Phases blend smoothly: dawn (from 45 min before sunrise), day (lifted deep blue, fewer stars), dusk (warm horizon, from an hour before sunset), twilight (purple, after sunset), night. **A small sun** (bright core, soft corona, faint four-point flare like the logo's sparkles) crosses the open band along the top: in from off the left edge at sunrise, highest and whitest at midday, out to the right at sunset, orange near the edges. Night mode: lowers the opacity of the home screen, planet and Orbi, dims the sky in its canvas and halves the twinkle speed; from 1/2/3 h after sunset or 21:00/22:00/23:00/00:00 (default 23:00), until sunrise (default) or 06:00/07:00/08:00. **Settings → Sky & night** (new tab): Sky follows daylight on/off, Location (hint shows today's sunrise and sunset), Night mode (with Off), Night mode ends. Testing: `now=HH:MM` or `now=2026-06-21T22:10` as a URL or launch/relaunch param; `now=off` resets.
  - *Performance lesson:* the first version used two full-screen tint layers (cross-fading) and a black night overlay: home fell to 46 fps by day and 50–53 at night. Painting the tint and sun into the still-star canvas (repainted once a minute) and dimming existing layers instead fixed it: day 55.5–56 / settings 56 / idle 60; night 57–58 / 57 / 60. Dimming the Settings panel too cost ~12 fps, so night mode leaves Settings at full brightness.

### 7.7 Server status dot (small)
- **Check:** the helper service pings Jellyfin, Navidrome and Audiobookshelf every few minutes, using the Phase 5 connections and `ecdhCurve: 'auto'`.
- **Show:** a small dot next to the clock: hidden when everything is up, amber if one server is unreachable. In Settings, which one, and since when.
- Reuses the Phase 5 server code, so build it right after Phase 5.
  - *Built (2026-11-21), confirmed on the TV by the user (dot appears when a server is stopped; centred just left of the time):* service method `serverStatus` (`media.checkServers`): a light read-only check per configured server (Jellyfin `/System/Info/Public`, Audiobookshelf `/ping`, Navidrome authenticated `ping`, so a changed password shows too), 6 s timeout, cached 60 s, keeps each server's up/down and since-when in memory; no URLs or credentials in the reply or log. The app (`js/servers.js`) asks every 3 min only while Polaris is on screen (and at once when it comes back, or when a shelf refresh reports errors), so nothing runs in the background. An amber dot left of the clock when any server is down; Settings → General footer: "All 3 servers OK" or, in amber, "Navidrome hasn't responded since 14:05". Browser test: `ServerStatus.simulate({ navidrome: false })`.

### 7.8 Server setup and app choice in the Polaris UI (requested 2026-11-19)
- **Settings → Servers:** add or edit Jellyfin, Navidrome and Audiobookshelf from the TV, with an on-screen keyboard and a "Test connection" button. That replaces editing `servers.secret.json` and redeploying.
  - Credentials go straight to the helper service, which saves them root-only.
  - The web app never stores them.
  - Typing tokens on a remote is painful, so a phone-assisted option (scan a QR code, paste on the phone) is worth considering.
- **Settings → Open Jellyfin items in:** Moonfin (default) / Jellyfin. Applies to the Continue and Just added cards.
  - *Built (2026-11-21), confirmed on the TV by the user (removed Navidrome on the TV, re-added it by phone; a call from outside Polaris is refused):* **Settings → Servers** tab. Each server row shows its host and connected / not responding / not set up; OK opens an editor (address, user name, password or token, using the TV's keyboard) with **Test & save** (a real sign-in before saving), Remove, Cancel. **Set up with your phone** shows a QR code (`js/qr.js`, a small dependency-free encoder checked with zbarimg) for a form the helper serves at `http://<TV>:8730/s/<code>` (`service/setup.js`): open only while the code is on screen (max 10 min), 128-bit one-time link, closes after 30 wrong requests or 2 s after a successful save; stored secrets are never sent to the phone; plain HTTP, so home network only. **Safety:** the helper's setup methods only answer Polaris itself (caller check); changing a server's address or user always needs its password/token again, so a stored secret can't be redirected to another server; replies never contain secrets. **Open Jellyfin items in:** Moonfin / Jellyfin (card label follows). Home's "Connect your servers" panel now opens this tab. `deploy.sh` only copies `servers.secret.json` when the TV has none (`--servers` to replace), so TV-side setup isn't overwritten.
  - *Vox Folio (2026-11-21):* audiobook cards now open **Vox Folio** (`software.oddorbit.voxfolio`, the user's own app) straight to the book via `params.abs` (it reads them on cold launch and relaunch). The helper tags each Audiobookshelf card `media: audiobook | podcast`; podcasts and music stay in Tonalo. Settings → Servers → *Open audiobooks in*: Vox Folio (default) / Tonalo; card label "Vox Folio · Audiobook". Vox Folio added to the known apps (monogram, shown by default). Tested on the TV: cold launch opens the book; relaunch with the same book keeps the player; another book switches cleanly. (It resumes at the position of the Audiobookshelf user Vox Folio is signed in as.)

---

## 7. Next steps: Phase 8 (agreed 2026-11-21)

Phase 7 is complete. In priority order:

### 8.1 Keep the LG home out of the way (major importance)
Goal: the LG home should almost never be seen. Today the helper watches the foreground app and brings Polaris back about 0.65 s after the LG home appears (Home button, power-on); Back twice in Polaris deliberately allows the LG home.
- **First finding to check:** the helper's log on 2026-11-21 shows `replaceHome=false` while the LG home came to the front, so the Home-button redirect was off on the TV. Find out why (a Settings → General *Replace LG home* toggle that was switched off, or the setting not reaching the helper after reinstalls) and make sure it can't silently turn off.
- **Map every way onto the LG home** and time each one on the TV: Home button (short and long press), leaving an app with Back or Exit, an app crashing, power-on (cold boot and Quick Start wake), input switching and devices turning off, the Settings/launcher bar, voice, notifications, firmware prompts, and the screensaver.
- **Shorten or remove the flash:** look for an earlier signal than "the LG home is now in front" (e.g. the Home key itself, or the app being closed), and test lower redirect delays per path (0 ms looped before because the LG home grabs the screen back at the end of its animation).
- **Investigate replacing the home app outright** on a rooted TV (what the system launches as "home", whether it can point at Polaris), with a reliable way back: Back twice → LG home, the helper's switch, and `restore.sh`. Only with a backup first, and nothing that can stop the TV from booting.
- **Done when:** in normal use the LG home doesn't appear, or only as a brief flash on paths that can't be intercepted, each one listed and measured.

### 8.2 Docs site, releases, CI and a public README (important)
Goal: someone else with a rooted LG TV can find, understand and install Polaris; eventually listed in the Homebrew Channel (as its own repository first, then in the official one).
- **GitHub Pages docs** (the detailed reference): what Polaris is; features; how it works and **every hook it uses** (elevated helper service via Homebrew's `elevate-service`, the `init.d` boot hook, the Luna services it calls: application manager, `eim` HDMI signal, TV power/foreground, settings, screen capture only in dev tools); install (requirements: rooted TV with Homebrew Channel; install the IPK; elevation; first run); set up servers (on the TV or by phone); every setting; privacy and security model (what's stored where, the phone-setup page, what the helper will and won't do); uninstall and rollback; troubleshooting; FAQ; supported TVs/firmware (tested: LG C1, webOS 6.5.3).
- **Releases:** GitHub Actions builds the IPK on a version tag (`build.sh`, BSD-style `ar`) and attaches it to a GitHub Release with its SHA-256 and changelog.
- **Homebrew Channel repository:** publish a repo manifest (app id, version, IPK URL, hash, source link, icon, description) on GitHub Pages, so users can add it in the Homebrew Channel and get updates; later, submit to the official webosbrew repository.
- **CI** on every push and PR: syntax checks for the app (ES5-safe for Chromium 79: no `?.`, `??`, flex `gap`, `:has()`) and the Node 8 helper; the existing browser tests (home, settings, sky phases, reactions, QR decode with zbarimg, server setup against fake servers) run headless; IPK build. Badges for the latest release, CI status and docs.
- **README** (an advert, not the manual): Orbi and the Polaris branding up front, a short pitch, screenshots from demo mode (never real media), the headline features, then links to the latest release, the docs and the Homebrew repo; badges at the top.
- **To decide before the first public release:**
  - a licence (there's none yet), and the licence/credit for the Orbi art;
  - whether the personal TV tooling (privacy scripts, backup/restore, DNS logger) stays in this repo or moves out;
  - the app ID (`ie.oddorbit.polaris` vs the `software.oddorbit.*` style Vox Folio uses), since changing it after release means a reinstall;
  - generalising user-specific defaults (the app list and colours, Moonfin/Tonalo/Vox Folio routing, the city list).

### 8.3 Technology review (important)
Goal: confirm Polaris is on the right stack, or plan a move. Vox Folio uses LG's **Enact** (React, Sandstone, Spotlight focus management).
- **Today:** plain ES5 JavaScript, hand-built DOM and spatial navigation, CSS, no build step; Node 8 helper using `webos-service`; packaged by `build.sh`. Strengths: tiny, fast to start, every frame measured (57 fps home with the animated sky). Weaknesses: no types, more hand-written focus and UI code, no shared components with Vox Folio.
- **Options to compare:** stay vanilla but add types (TypeScript checking via JSDoc) and a test runner; a small framework (Preact or Lit) with a spatial-navigation library; Enact with Spotlight (Sandstone or custom-styled to keep Polaris's look).
- **Criteria, measured on the TV:** fps on home with the sky (baseline 57), cold start and splash time, memory, bundle size; plus remote/pointer focus behaviour, maintainability, testability, and code sharing with Vox Folio (Audiobookshelf client, webOS platform glue).
- **Method:** rebuild one slice (the home screen's Apps row with focus, hold-to-pin and the sky behind it) in the leading option, measure it against the current build on the TV, then decide: stay, migrate step by step, or migrate fully.
- **Order:** the build tooling chosen here affects 8.2's CI and release pipeline, so settle the decision (at least the build step) before building out CI, or keep CI build-agnostic until then.
  - *Review (2026-11-21), focused on Enact:*
    - **Measured:** Polaris's app is ~3,500 lines, **90 KB minified JS** for everything (nav, sky, seasons, settings, QR…). Vox Folio (Enact 5.7 + React 19, `@enact/core/ui/spotlight/webos`, no Sandstone, custom-styled, browserslist `chrome 79` plus an acorn ES2019 gate on the bundle) is **483 KB minified JS**. On the TV (per-app memory cgroups) Polaris on screen uses ~37 MB RSS, less than the LG home (57 MB), YouTube (46 MB) and Prime Video (63 MB). Vox Folio proves Enact 5 runs on webOS 6.
    - **What Enact would add:** Spotlight (spatial focus, containers, focus restore, and it follows the platform's pointer/5-way mode for the Magic Remote); React components (would tidy Settings, the most DOM-heavy part); Enact CLI tooling (webpack, Jest, lint, TypeScript); Sandstone (LG's own look; not wanted: Polaris has its own brand, and Vox Folio skips it too).
    - **What it would cost:** a rewrite of the whole UI; re-tuning the fps work (57 fps home with the animated sky depends on keeping per-frame DOM work near zero; React re-renders on focus changes would need care); ~5× more JS to parse at start-up; a build step for every change. Little code to share: Polaris's media code lives in the Node 8 helper, Vox Folio's in its browser TS.
    - **Recommendation: don't move to Enact now.** Polaris is a branded, always-on, perf-critical launcher with a small UI; Enact's biggest assets are either unwanted (Sandstone) or already covered (Polaris's tuned nav handles remote and pointer). Instead adopt Vox Folio's good tooling without a framework: type-check the existing JS (TypeScript `checkJs` with JSDoc, no build step), the same ES2019/Chrome 79 syntax gate, unit tests for the pure logic (sun times, smart order, seasons, QR) and the existing Playwright tests, all in CI (feeds 8.2).
    - **Follow-up (same day):** the user finds Vox Folio's Magic Remote handling clearly better. The cause is Enact's Spotlight focus behaviour and Polaris's heavier focus glow, not React; and all of Polaris's Homebrew hooks would keep working with Enact. Full findings, options A/B/C and next steps: [`research/enact-investigation.md`](research/enact-investigation.md). **Paused, to revisit.**
    - **Revisit if:** Settings keeps growing into many forms, or Odd Orbit wants shared TV components across apps. Then try Preact (~4 KB) for Settings only, or the Enact slice prototype (Apps row + sky, measured on the TV) before any wider move.
