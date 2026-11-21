# Enact investigation (Phase 8.3)

**Status:** paused, to revisit. Started 2026-11-21.
**Question:** would LG's Enact framework suit Polaris better than its current hand-built setup?
**Why it came up:** Vox Folio (Odd Orbit's audiobook app, built with Enact) feels better with the Magic Remote than Polaris does, and seems better integrated with the TV.

## Short answer so far

- Don't rewrite Polaris in Enact yet. The better Magic Remote feel comes from Enact's **Spotlight** focus system and from a lighter focus style, not from React or the rest of Enact.
- Polaris's Homebrew hooks would all keep working with Enact, so they don't rule it out.
- Next step when we revisit: **Option A** below (port Spotlight's behaviours into Polaris and lighten the focus style), compared side by side with Vox Folio on the TV. If Polaris still feels worse, try **Option B** (Spotlight itself, without React). A full move to Enact only comes back if B also falls short.

## The two apps compared

| | Polaris (today) | Vox Folio |
|---|---|---|
| Stack | Plain ES5 JavaScript, hand-built DOM, own spatial navigation (`app/js/nav.js`), no build step | Enact 5.7 (`@enact/core`, `ui`, `spotlight`, `webos`) with React 19, TypeScript; no Sandstone (custom-styled) |
| Browser target | Chromium 79, ES5 | `browserslist: chrome 79`, plus an acorn ES2019 check on the built bundle (`tools/check-es.mjs`), because some `node_modules` ship `?.` / `??` untranspiled |
| JavaScript size (minified) | **~90 KB**, everything included (nav, sky, seasons, settings, QR, …), ~3,500 source lines | **483 KB** |
| Memory on the TV (per-app cgroup RSS, 2026-11-21) | ~37 MB on screen | 8 MB in the background (not comparable: it wasn't on screen) |
| For reference | LG home 57 MB, YouTube 46 MB, Prime Video 63 MB | |

Memory read from `/sys/fs/cgroup/memory/<app id>/memory.stat` (`total_rss`), read-only. A fair comparison needs both apps measured while on screen.

## What Enact would bring

- **Spotlight:** focus management for the remote (5-way and Magic Remote pointer), containers, focus restore, and it follows the TV's own pointer state.
- **React components:** would mostly tidy Settings, the most hand-built, DOM-heavy part of Polaris.
- **Tooling:** Enact CLI (webpack), Jest tests, lint, TypeScript.
- **Sandstone:** LG's TV look. Not wanted: Polaris has its own brand, and Vox Folio doesn't use it either.

## What it would cost

- A rewrite of the whole interface.
- Redoing the fps work: home runs at ~57 fps with the animated star sky because per-frame DOM work is kept near zero. React re-rendering on every focus change would need care.
- About five times more JavaScript to parse at start-up, and a build step for every change.
- Little code to share with Vox Folio: Polaris's media-server code lives in its Node 8 helper service, Vox Folio's in its browser TypeScript.

## Why Vox Folio feels better with the Magic Remote

Found by reading `@enact/spotlight` (`src/spotlight.js`, `src/pointer.js`, `Accelerator`) in Vox Folio's `node_modules`, and comparing with Polaris's `nav.js` and `home.js`.

1. **The highlight clears when the pointer isn't on anything.** When the pointer is over empty space, or leaves the screen (the TV's `webOSMouse` event with `type: 'Leave'`), Spotlight blurs the focused element. Polaris keeps the last tile highlighted, so there are two "cursors": the pointer and a highlight elsewhere.
2. **Arrow keys continue from where the pointer was.** After pointing, the first arrow press moves from the item nearest the last pointer position (`spotNextFromPoint`). Polaris moves from whatever was focused before, which can be far away.
3. **Nothing moves the highlight while the pointer is showing.** In pointer mode, Spotlight ignores programmatic focus (it only remembers it for later). Polaris can move the highlight on its own while the pointer is visible, for example when a row re-renders.
4. **Any pointer movement takes focus.** Spotlight reacts on `mousemove` whenever the target differs from the focused element. Polaris only reacts on `mouseover`, which fires when the pointer *enters* an element. So after using the arrows, moving the pointer within the tile it's already on doesn't take the highlight back. This is a real Polaris bug.
5. **Held arrows are paced.** Spotlight's `Accelerator` skips key-repeat events on a schedule (`[3, 3, 3, 2, 2, 2, 1]`: one move per 3 repeats in the first seconds, speeding up the longer the key is held), so holding an arrow is controlled. Polaris moves on every repeat and tends to overshoot.
6. **It asks the TV directly.** Spotlight reads `webOSSystem.cursor.visibility` for the pointer state, listens for `keyboardStateChange` (the TV's on-screen keyboard closing), and restores focus properly on window focus/blur (for example after system pop-ups).
7. **A lighter focus style.** Polaris's highlight is a 44 px blurred glow (`box-shadow … 0 0 44px`) plus a scale, transitioned over 0.15 s, drawn over a canvas sky that redraws 30 times a second, so every focus move repaints a large blur. Vox Folio uses crisp rings (`0 0 0 5px` ground + `0 0 0 9px` brass, `scale(1.06)`, 140 ms) and has no animated background.

## Options

- **A. Port the behaviours into Polaris (recommended first).** About a hundred lines in `nav.js`: clear the highlight when the pointer is off targets or leaves the screen; continue from the pointer position on the first arrow press; ignore programmatic focus while the pointer shows; take focus on `mousemove`; pace held arrows; read `webOSSystem.cursor.visibility`; handle `webOSMouse` and `keyboardStateChange`. Plus a lighter focus style (crisp ring, no large blur), measured for fps on the TV. Then compare Polaris and Vox Folio side by side.
- **B. Use Spotlight itself, without React.** Spotlight's core is plain JavaScript (`@enact/spotlight` plus parts of `@enact/core`). It could be bundled into one ES5 file for Polaris to get LG's exact behaviour. The catch: it has its own rules for moving between rows, so Polaris's tuned navigation (nearest row first, band-strict up/down, row memory, lost-focus recovery, hold-to-pin) would need redoing on top of it. Adds a build step.
- **C. Full move to Enact.** Only if A and B don't get Polaris to feel as good as Vox Folio. Prototype one slice first (the Apps row with the sky behind it) and measure it on the TV: fps, start-up time and memory.

## Would Polaris's Homebrew hooks still work in an Enact app?

Yes. None of them depend on how the interface is built.

| Hook | What it is | With Enact |
|---|---|---|
| Helper service (Home button and power-on redirect, app list, server checks, phone setup) | A separate Node 8 program (`service/`, `webos-service`) packaged next to the app | Unchanged |
| Elevation (Homebrew's `elevate-service`) | Gives the helper service root access, by service name | Unchanged: it acts on the service, not the app |
| Boot hook (`/var/lib/webosbrew/init.d/60-polaris`) | Shell script Homebrew runs at start-up | Unchanged |
| Calls from the app to the TV (launch apps, HDMI status, the helper) | Polaris uses `PalmServiceBridge` directly (`app/js/platform.js`) | Enact's `LS2Request` wraps the same bridge (`WebOSServiceBridge` or `PalmServiceBridge`); Vox Folio already uses it |
| Launch parameters, relaunch, back to the foreground | `webOSSystem` / `PalmSystem`, `webOSRelaunch`, `visibilitychange` | Same events and globals; Vox Folio handles them |
| "Only Polaris" check on server setup | The helper checks the caller's app ID (`msg.sender`) | Unchanged, as long as the app ID stays `ie.oddorbit.polaris` |

Only the packaging changes: `enact pack` builds the interface into `dist/`, and `build.sh` would package that instead of `app/`, next to the same `service/`, carrying over the current `appinfo.json` settings (`noSplashOnLaunch`, `disableBackHistoryAPI`).

## Sources

- Vox Folio: `../vox-folio/package.json`, `tools/check-es.mjs`, `src/styles/screens.css`, `src/App/App.tsx`, `src/platform/webos.ts`
- Enact source in `../vox-folio/node_modules/@enact/`: `spotlight/src/spotlight.js`, `spotlight/src/pointer.js`, `spotlight/Accelerator/Accelerator.js`, `webos/LS2Request/LS2Request.js`
- [Enact Spotlight guide](https://enactjs.com/docs/developer-guide/spotlight)
- [LG webOS TV: Magic Remote guide](https://webostv.developer.lge.com/develop/guides/magic-remote)
- [Oxagile: Magic Remote UX on webOS](https://www.oxagile.com/article/magic-remote-ux-webos/)
