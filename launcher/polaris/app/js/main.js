/* Polaris controller: screens, remote keys, splash and idle timing, TV screensaver hand-off.
   Testing in a desktop browser: arrow keys, Enter = OK, Escape/Backspace = Back.
   Options (URL in a browser, or launch params on the TV):
     demo=1           placeholder Continue / Just added cards
     screen=home|settings|idle   skip the splash
     idle=SECONDS     override the screensaver delay
     splash=MS        splash length (default 2200)
     keys=up,ok,...   replay remote presses at start-up (automated screenshots)
     perf=URL         tour the screens, POST frame-rate results to URL
     diag=URL         POST which TV services Polaris may use (app list, inputs, screensaver, icons) */
(function (global) {
  'use strict';

  var Nav = global.Nav, Platform = global.Platform, Store = global.Store, Catalog = global.Catalog;
  var query = global.location.search;
  var launchParams = {};
  try {
    var sys = global.webOSSystem || global.PalmSystem;
    if (sys && sys.launchParams) launchParams = JSON.parse(sys.launchParams) || {};
  } catch (e) { launchParams = {}; }
  function param(name) {
    if (launchParams[name] != null) return String(launchParams[name]);
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(query);
    return m ? decodeURIComponent(m[1]) : null;
  }

  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, ESC: 27, BACKSPACE: 8 };
  // Splash: at least SPLASH_MIN_MS (Orbi's wave), then as soon as the shelves are loaded, at most SPLASH_MAX_MS.
  var SPLASH_MIN_MS = 1800;
  var SPLASH_MAX_MS = Number(param('splash')) || 3500;
  var SPLASH_MS = SPLASH_MAX_MS; // used by the perf test's start delay
  var BACK_TWICE_MS = 2000;
  var TV_SCREENSAVER_AFTER_MS = 60 * 60 * 1000; // after 1 h on Polaris's idle screen, let the TV's own power-saving take over
  var FOCUS_IN = { home: '#row-apps .focusable', general: '#settings-general .focusable', sky: '#settings-sky .focusable', servers: '#settings-servers .focusable', seasons: '#settings-seasons .focusable', apps: '#settings-grid .focusable' };

  var screen = document.body.getAttribute('data-screen');
  var lastFocus = {};
  var beforeIdle = 'home', idleSince = 0, lastBack = 0;
  var idleTimer = null, splashTimer = null, toastTimer = null;

  function idleMs() {
    var override = Number(param('idle'));
    if (override) return override * 1000;
    return (Number(Store.get('idleMinutes')) || 3) * 60 * 1000;
  }

  // ---------- Screens ----------
  function show(name, opts) {
    opts = opts || {};
    var cur = Nav.current();
    if (cur && screen !== 'idle' && screen !== 'splash' && name !== screen) lastFocus[screen] = cur;
    if (name === 'idle') { beforeIdle = screen === 'settings' ? 'settings' : 'home'; idleSince = Date.now(); }
    var fromIdle = screen === 'idle';
    var changed = name !== screen;
    screen = name;
    document.body.setAttribute('data-screen', name);
    document.body.dispatchEvent(new CustomEvent('polaris:screen', { detail: name }));

    if (name === 'settings') {
      if (opts.tab) global.Settings.setTab(opts.tab); else global.Settings.render();
      var restore = fromIdle || !opts.tab ? lastFocus.settings : null;
      if (restore && restore.isConnected) Nav.focus(restore);
      else Nav.focusFirst(FOCUS_IN[global.Settings.tab()]);
    } else if (name === 'home' && (changed || !Nav.current())) {
      var remembered = lastFocus.home;
      // Rows get rebuilt (e.g. after hiding an app), so fall back to the same tile by its key.
      if (remembered && !remembered.isConnected && remembered.getAttribute('data-key')) {
        remembered = document.querySelector('#screen-home [data-key="' + remembered.getAttribute('data-key') + '"]');
      }
      if (remembered && remembered.isConnected) Nav.focus(remembered);
      else Nav.focusFirst(FOCUS_IN.home);
    }
    resetIdle();
  }

  // The splash's loading line: one silly line per start, never the same twice in a row.
  var SPLASH_LINES = [
    'Hijacking the airwaves…',
    'Unsquaring Orbi’s eyes…',
    'Polishing the planet’s rings…',
    'Counting the stars (twice)…',
    'Untangling the HDMI cables…',
    'Warming up the cathode rays…',
    'Bribing the satellites…',
    'Asking the remote nicely…',
    'Adjusting the rabbit ears…',
    'Feeding Orbi’s cat…',
    'Shooing gremlins out of the wires…',
    'Tuning in to the cosmic channel…',
    'Waking up the pixels…',
    'Rewinding the tapes…',
    'Fluffing the cushions…',
    'Calibrating the vibes…',
    'Hoovering up stray photons…',
    'Convincing the planet to sit still…',
    'Charting a course to the sofa…',
    'Finding the good snacks…'
  ];
  function pickSplashLine() {
    var last = Store.get('splashLine');
    var i;
    do { i = Math.floor(Math.random() * SPLASH_LINES.length); } while (SPLASH_LINES.length > 1 && i === last);
    Store.set('splashLine', i);
    document.getElementById('splash-line').textContent = SPLASH_LINES[i];
  }

  function startSplash() {
    pickSplashLine();
    clearTimeout(splashTimer);
    if (Store.get('splash') === false) { show('home'); global.Home.showTip(); return; }
    screen = 'splash';
    document.body.setAttribute('data-screen', 'splash');
    var started = Date.now();
    splashTimer = setTimeout(endSplash, SPLASH_MAX_MS);
    global.Home.whenShelvesLoaded(function () {
      var wait = SPLASH_MIN_MS - (Date.now() - started);
      clearTimeout(splashTimer);
      splashTimer = setTimeout(endSplash, Math.max(0, Math.min(wait, SPLASH_MAX_MS)));
    });
  }

  function endSplash() {
    clearTimeout(splashTimer);
    if (screen === 'splash') { show('home'); global.Home.showTip(); }
  }

  // ---------- Idle ----------
  function resetIdle() {
    clearTimeout(idleTimer);
    if (screen === 'home' || screen === 'settings') idleTimer = setTimeout(function () { show('idle'); }, idleMs());
  }
  Store.onChange(function (key) {
    if (key === 'idleMinutes') resetIdle();
    if (key === 'replaceHome') syncService();
  });

  // Make sure the helper service is running and has the user's "Replace LG home" choice.
  function syncService() {
    if (!Platform.isWebOS) return;
    Platform.service('setConfig', { replaceHome: Store.get('replaceHome') !== false })
      .catch(function (e) { console.warn('Polaris helper service unavailable:', e.message); });
  }

  // Answer the TV's "may I start the screensaver?": not while Polaris is showing — Polaris has its
  // own OLED-safe idle screen — except after a long idle, so the TV's power-saving still kicks in.
  function blockTvScreensaver() {
    if (document.hidden) return false;
    if (screen === 'idle' && Date.now() - idleSince > TV_SCREENSAVER_AFTER_MS) return false;
    return true;
  }
  var screensaverControl = Platform.isWebOS ? Platform.controlScreensaver(blockTvScreensaver) : Promise.reject(new Error('not on a TV'));
  screensaverControl.catch(function (e) { console.warn('Polaris can’t control the TV screensaver:', e.message); });

  // ---------- Exit ----------
  function exit() {
    Platform.exitToTvHome().then(function (res) {
      if (res && res.simulated) toast('Would close to the TV home');
    }).catch(function (err) { console.error(err); toast('Couldn’t close Polaris'); });
  }

  function back() {
    if (screen === 'settings') { if (!global.Settings.back()) show('home'); return; }
    if (global.InputWatch.dismiss()) { lastBack = 0; return; } // Orbi's "switch to it?" offer
    if (global.Home.isMoving()) { global.Home.endMove(true); return; } // Back = unpin (smart order)
    // Back first takes you to the start of the row, then to your first app…
    if (global.Home.backToStart()) { lastBack = 0; return; }
    // …and only from there does Back twice go to the LG home.
    var now = Date.now();
    if (now - lastBack < BACK_TWICE_MS) { lastBack = 0; hideToast(); exit(); return; }
    lastBack = now;
    toast('Press Back again to go to the LG home');
  }

  // ---------- Keys ----------
  document.addEventListener('keydown', function (e) { handleKey(e.keyCode, e); });
  document.addEventListener('keyup', function (e) { if (e.keyCode === KEY.OK) okUp(); });

  // OK on an app tile acts on release, so holding OK can pick the app up to move it instead.
  // A hold only counts once the remote's key-repeat proves the button is held; if a remote never
  // sends the release, the press still acts after 900 ms.
  var okPress = null;
  function okDown(cur, e) {
    if (e.repeat) {
      if (okPress && !okPress.held && global.Home.startMove(okPress.el)) { okPress.held = true; clearTimeout(okPress.timer); }
      return;
    }
    if (global.Home.isMoving()) { global.Home.endMove(); return; }
    // The focused element was rebuilt away (e.g. a shelf refresh): recover focus, don't act.
    if (cur && !cur.isConnected) { Nav.recover(); return; }
    if (!cur) return;
    if (screen === 'home' && global.Home.isAppTile(cur)) {
      okPress = { el: cur, held: false };
      okPress.timer = setTimeout(function () { var p = okPress; okPress = null; if (p && !p.held && p.el.isConnected) p.el.click(); }, 900);
      return;
    }
    cur.click();
  }
  function okUp() {
    var p = okPress; okPress = null;
    if (!p) return;
    clearTimeout(p.timer);
    if (!p.held && p.el.isConnected) p.el.click();
  }

  function handleKey(code, e) {
    if (screen === 'idle') { e.preventDefault(); show(beforeIdle); return; }
    if (screen === 'splash') { e.preventDefault(); endSplash(); return; }
    resetIdle();
    // Typing in a text box (birthday name): letters, Backspace and Left/Right belong to the box.
    // Up/Down leave it, OK or Back finish typing.
    var active = document.activeElement;
    if (active && active.tagName === 'INPUT') {
      var row = Nav.current();
      if (code === KEY.UP || code === KEY.DOWN) {
        e.preventDefault(); active.blur(); if (row) Nav.focus(row); Nav.move(code === KEY.UP ? 'up' : 'down');
      } else if (code === KEY.OK || code === KEY.BACK || code === KEY.ESC) {
        e.preventDefault(); active.blur(); if (row) Nav.focus(row);
      }
      return;
    }
    if (code !== KEY.BACK && code !== KEY.ESC && code !== KEY.BACKSPACE) lastBack = 0;
    global.Home.hideTip();

    var cur = Nav.current();
    var moving = global.Home.isMoving();
    switch (code) {
      case KEY.LEFT: case KEY.RIGHT:
        e.preventDefault();
        if (moving) global.Home.moveBy(code === KEY.LEFT ? -1 : 1);
        else if (cur && typeof cur.__adjust === 'function') cur.__adjust(code === KEY.LEFT ? -1 : 1);
        else Nav.move(code === KEY.LEFT ? 'left' : 'right');
        break;
      case KEY.UP: e.preventDefault(); if (!moving) Nav.move('up'); break;
      case KEY.DOWN: e.preventDefault(); if (!moving) Nav.move('down'); break;
      case KEY.OK:
        e.preventDefault(); // stop the browser's own Enter-click so actions don't fire twice
        okDown(cur, e);
        break;
      case KEY.BACK: case KEY.ESC: case KEY.BACKSPACE:
        e.preventDefault();
        if (!e.repeat) back();
        break;
      default: break;
    }
  }

  // Testing aid: ?keys=up,right,ok,hold,back replays remote presses after start-up
  // (ok = press and release; hold = press, key-repeat, release).
  function replayKeys(list) {
    var map = { left: KEY.LEFT, right: KEY.RIGHT, up: KEY.UP, down: KEY.DOWN, back: KEY.ESC };
    var press = { preventDefault: function () {} };
    var repeat = { preventDefault: function () {}, repeat: true };
    list.split(',').forEach(function (k) {
      if (k === 'ok') { handleKey(KEY.OK, press); okUp(); }
      else if (k === 'hold') { handleKey(KEY.OK, press); handleKey(KEY.OK, repeat); okUp(); }
      else if (map[k]) handleKey(map[k], press);
    });
  }

  ['mousemove', 'mousedown', 'wheel'].forEach(function (type) {
    document.addEventListener(type, function () {
      if (screen === 'idle') show(beforeIdle); else resetIdle();
    }, { passive: true });
  });

  // Brought back to the front (from another app, or by the power-on service in Phase 4).
  document.addEventListener('webOSRelaunch', function (e) {
    var params = (e && e.detail) || {};
    if (params.splash) startSplash();
    else if (screen === 'idle' || screen === 'splash') show('home');
    else resetIdle();
    global.Home.loadShelves();
    refreshCatalog().then(function () { // pick up apps installed meanwhile
      if (params.keys) replayKeys(String(params.keys)); // testing aid, also on relaunch
    });
    if (params.perf) setTimeout(function () { runPerf(String(params.perf)); }, 2500);
    if (params.react) setTimeout(function () { global.OrbiReacts.test(String(params.react)); }, 1500); // testing aid
  });

  // Reload apps/inputs and redraw, keeping the remote's focus on the same tile.
  function refreshCatalog() {
    return Catalog.load().then(function () {
      var cur = Nav.current();
      var key = cur ? cur.getAttribute('data-key') : null;
      global.Home.render();
      if (screen === 'settings') global.Settings.render();
      if (screen === 'home') {
        var same = key ? document.querySelector('#screen-home [data-key="' + key + '"]') : null;
        if (same) Nav.focus(same);
        else if (!cur || !cur.isConnected) Nav.focusFirst(FOCUS_IN.home);
      }
    });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearTimeout(idleTimer); else resetIdle();
  });

  // ---------- Toast ----------
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, BACK_TWICE_MS + 400);
  }
  function hideToast() { document.getElementById('toast').classList.remove('is-shown'); }

  // ---------- Desktop testing: fit the 1920×1080 stage into the window ----------
  function fit() {
    var stage = document.getElementById('stage');
    var s = Math.min(global.innerWidth / 1920, global.innerHeight / 1080);
    stage.style.transform = Math.abs(s - 1) < 0.001 ? '' : 'scale(' + s + ')';
  }

  // ---------- Test aids: performance tour and permission diagnostics ----------
  function post(url, data) {
    var xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Content-Type', 'text/plain');
    xhr.send(JSON.stringify(data));
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function measure(ms) {
    return new Promise(function (resolve) {
      var frames = 0, slow = 0, worst = 0, start = performance.now(), last = start;
      function step(now) {
        var gap = now - last; last = now; frames++;
        if (gap > 34) slow++;
        if (gap > worst) worst = gap;
        if (now - start < ms) global.requestAnimationFrame(step);
        else resolve({ fps: Math.round(frames / ((now - start) / 1000) * 10) / 10, slowFrames: slow, worstFrameMs: Math.round(worst), frames: frames });
      }
      global.requestAnimationFrame(step);
    });
  }
  function runPerf(url) {
    var results = { userAgent: navigator.userAgent, window: global.innerWidth + 'x' + global.innerHeight, dpr: global.devicePixelRatio, screens: {} };
    var order = ['home', 'settings', 'idle', 'home'];
    var chain = Promise.resolve();
    order.forEach(function (name, i) {
      chain = chain.then(function () { show(name); return wait(2000); })
        .then(function () { return measure(10000); })
        .then(function (r) { results.screens[(i + 1) + '-' + name] = r; });
    });
    chain.then(function () { show('home'); post(url, results); toast('Performance test finished'); });
  }
  function runDiag(url) {
    var report = { catalog: Catalog.status(), screensaver: null, icon: null, firstApps: Catalog.apps().slice(0, 8).map(function (a) { return { id: a.id, name: a.name, icon: a.icon }; }) };
    var iconTest = new Promise(function (resolve) {
      var withIcon = Catalog.apps().filter(function (a) { return a.icon; })[0];
      if (!withIcon) { resolve('no icon paths'); return; }
      var img = new Image();
      img.onload = function () { resolve('loaded ' + img.naturalWidth + 'x' + img.naturalHeight + ' ' + withIcon.icon); };
      img.onerror = function () { resolve('FAILED ' + withIcon.icon); };
      img.src = withIcon.icon;
    });
    var ssTest = Promise.race([
      screensaverControl.then(function () { return 'ok'; }, function (e) { return 'FAILED ' + e.message; }),
      wait(4000).then(function () { return 'no answer in 4 s'; })
    ]);
    Promise.all([iconTest, ssTest]).then(function (r) { report.icon = r[0]; report.screensaver = r[1]; post(url, report); });
  }

  global.Polaris = { show: show, exit: exit, toast: toast };

  // ---------- Start ----------
  fit();
  global.addEventListener('resize', fit);
  global.Sky.init();
  global.Home.init();
  global.Settings.init();
  global.Seasons.init();
  global.Daylight.init();
  global.InputWatch.init();
  global.OrbiReacts.init();
  global.ServerStatus.init();

  var start = param('screen');
  if (start === 'home' || start === 'settings' || start === 'idle' || param('from') === 'home') {
    // Opened by the remote's Home button (helper service): straight to the home screen, no splash.
    screen = 'splash';
    show(start === 'idle' ? 'home' : (start || 'home'));
    if (start === 'idle') show('idle');
  } else {
    startSplash();
  }
  syncService();
  global.Home.loadShelves();

  // Live app list and inputs from the TV (falls back to the built-in list).
  refreshCatalog().then(function () {
    if (param('keys')) replayKeys(param('keys'));
    if (param('diag')) runDiag(param('diag'));
  });
  if (param('perf')) setTimeout(function () { runPerf(param('perf')); }, SPLASH_MS + 1500);
  global.requestAnimationFrame(function () { Platform.stageReady(); });
})(window);
