/* Orbi reacts (Phase 7.5): small, occasional moments from Orbi on the planet.
     - welcome back (a wiggle) when you return after more than 4 h away;
     - a cheer (a double hop) when something new lands in Just added;
     - a hop alongside the "device just turned on" offer (inputs.js).
   Static art only: the sitting image moves as a whole (CSS transform, so no fps cost) and a
   speech bubble appears above her. At most one moment every 30 min, and never while someone
   is pressing keys or has only just arrived on the home screen.
   Settings → General → Orbi reactions. Testing in a browser: OrbiReacts.test('welcome' | 'cheer' | 'hop'). */
(function (global) {
  'use strict';

  var Store = global.Store;
  var AWAY_MS = 4 * 60 * 60 * 1000;   // "welcome back" after this long without a key press
  var GAP_MS = 30 * 60 * 1000;        // at most one moment per 30 min
  var QUIET_MS = 4000;                // wait this long after the last key press / arriving on home
  var EXPIRE_MS = 2 * 60 * 1000;      // a moment that couldn't show within 2 min is dropped
  var SAY_MS = 6000;                  // speech bubble time on screen
  var ACTIVE_SAVE_MS = 60 * 1000;     // lastActiveAt is written at most once a minute

  var pending = null;                 // { kind, text, at }
  var retryTimer = null, sayTimer = null, motionTimer = null;
  var lastKeyAt = 0, homeAt = Date.now();

  function enabled() { return Store.get('orbiReacts') !== false; }
  function screen() { return document.body.getAttribute('data-screen'); }
  function orbi() { return document.getElementById('planet-orbi'); }

  // ---------- Showing a moment ----------
  function move(kind) {
    var img = orbi();
    clearTimeout(motionTimer);
    img.classList.remove('react-wiggle', 'react-cheer', 'react-hop');
    void img.offsetWidth; // restart the animation if one is already running
    img.classList.add('react-' + kind);
    motionTimer = setTimeout(function () { img.classList.remove('react-' + kind); }, 2000);
  }

  function say(text) {
    var box = document.getElementById('orbi-say');
    document.getElementById('orbi-say-text').textContent = text;
    box.classList.add('is-shown');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(hideSay, SAY_MS);
  }
  function hideSay() { clearTimeout(sayTimer); document.getElementById('orbi-say').classList.remove('is-shown'); }

  // ---------- Queue: wait for a quiet moment on the home screen ----------
  function queue(kind, text) {
    if (!enabled()) return;
    if (pending && pending.kind === 'welcome' && kind !== 'welcome') return; // welcome wins
    pending = { kind: kind, text: text, at: Date.now() };
    tryShow();
  }

  function tryShow() {
    clearTimeout(retryTimer);
    if (!pending) return;
    var now = Date.now();
    if (!enabled() || now - pending.at > EXPIRE_MS) { pending = null; return; }
    if (now - (Store.get('lastReactAt') || 0) < GAP_MS) { pending = null; return; }
    var home = document.getElementById('screen-home');
    var busy = document.hidden || screen() !== 'home' ||
      now - lastKeyAt < QUIET_MS || now - homeAt < QUIET_MS ||
      home.classList.contains('tip-shown') || home.classList.contains('offer-shown') ||
      (global.Home.isMoving && global.Home.isMoving());
    if (busy) { retryTimer = setTimeout(tryShow, 1000); return; }
    var p = pending;
    pending = null;
    Store.set('lastReactAt', now);
    move(p.kind === 'welcome' ? 'wiggle' : 'cheer');
    say(p.text);
  }

  // ---------- Welcome back ----------
  function greeting() {
    var h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning! Welcome back';
    if (h >= 12 && h < 18) return 'Good afternoon! Welcome back';
    if (h >= 18 && h < 23) return 'Good evening! Welcome back';
    return 'Welcome back, night owl';
  }
  // Called when Polaris comes back to the front or someone wakes it from the idle screen.
  function checkAway() {
    var last = Store.get('lastActiveAt') || 0;
    if (last && Date.now() - last > AWAY_MS) queue('welcome', greeting());
    markActive(true);
  }
  function markActive(force) {
    var now = Date.now();
    if (force || now - (Store.get('lastActiveAt') || 0) > ACTIVE_SAVE_MS) Store.set('lastActiveAt', now);
  }

  // ---------- Something new in Just added ----------
  function shelvesLoaded(shelves) {
    var added = (shelves && shelves.added) || [];
    var newest = 0;
    added.forEach(function (it) { if (it.ts > newest) newest = it.ts; });
    if (!newest) return;
    var seen = Store.get('addedSeenTs') || 0;
    Store.set('addedSeenTs', Math.max(seen, newest));
    if (!seen || newest <= seen) return; // first run sets the baseline quietly
    var fresh = added.filter(function (it) { return it.ts > seen; });
    var text = fresh.length === 1 && fresh[0].title
      ? 'New in Just added: ' + fresh[0].title
      : fresh.length + ' new things in Just added';
    queue('cheer', text);
  }

  global.OrbiReacts = {
    init: function () {
      // Every key press counts as activity; the first one after a long time away is the "return".
      document.addEventListener('keydown', function () {
        var last = Store.get('lastActiveAt') || 0;
        if (last && Date.now() - last > AWAY_MS) checkAway(); else markActive();
        lastKeyAt = Date.now();
        hideSay();
      }, true);
      document.addEventListener('mousedown', function () { lastKeyAt = Date.now(); markActive(); hideSay(); }, true);
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { markActive(true); hideSay(); pending = null; clearTimeout(retryTimer); }
        else checkAway();
      });
      var shown = null;
      document.body.addEventListener('polaris:screen', function (e) {
        if (e.detail !== shown && e.detail === 'home') { homeAt = Date.now(); tryShow(); }
        if (e.detail !== 'home') hideSay();
        shown = e.detail;
      });
      Store.onChange(function (key) { if (key === 'orbiReacts' && !enabled()) { pending = null; hideSay(); } });
      checkAway(); // start-up (e.g. the TV turning on in the morning)
    },
    /** home.js: fresh shelves. */
    shelvesLoaded: shelvesLoaded,
    /** inputs.js: Orbi perks up with the "device turned on" offer (not rate-limited; the offer is useful). */
    perk: function () { if (enabled()) move('hop'); },
    test: function (kind) {
      Store.set('lastReactAt', 0);
      if (kind === 'hop') { move('hop'); return; }
      pending = { kind: kind, text: kind === 'welcome' ? greeting() : '3 new things in Just added', at: Date.now() };
      lastKeyAt = 0; homeAt = 0;
      tryShow();
    }
  };
})(window);
