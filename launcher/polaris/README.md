# Polaris (app)

The webOS web app for the Polaris launcher. See `../PLAN.md` for the full plan.

## Try it in a browser
Open `app/index.html` in any browser. The 1920×1080 screen scales down to fit the window.

| Key | Remote button |
|---|---|
| Arrow keys | D-pad |
| Enter | OK |
| Escape / Backspace | Back |

URL options (combine with `&`):

| Option | Effect |
|---|---|
| `?demo=1` | Placeholder Continue / Just added cards, as in the design |
| `?screen=home` / `settings` / `idle` | Skip the splash |
| `?idle=15` | Idle screen after 15 s, instead of 180 s |
| `?splash=5000` | Splash length in ms |
| `?keys=up,right,ok,back` | Replays remote presses at start-up (for automated screenshots) |

Show/hide choices are saved in the browser's localStorage under `polaris.settings.v1`.

## Layout
```
app/
  appinfo.json        webOS manifest (id ie.oddorbit.polaris — confirm before release)
  index.html          all four screens (splash, home, settings, idle)
  css/polaris.css     styles; Chromium 79-safe (no flex gap / inset / ?. / ??)
  js/platform.js      Luna calls (PalmServiceBridge); desktop fallbacks
  js/store.js         saved settings
  js/catalog.js       apps and inputs (fixed list until Phase 3)
  js/sky.js           starfield: canvas + 60 twinkle stars + 6 sparkles
  js/nav.js           spatial navigation for the remote
  js/home.js          clock, cards, apps, inputs
  js/settings.js      show / hide
  js/main.js          screens, keys, splash and idle timing
  assets/fonts/       Outfit + Inter (SIL OFL 1.1, licences included)
  assets/img/         WebP art (Orbi, logo symbol)
```
