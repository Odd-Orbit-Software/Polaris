/* Server status dot (Phase 7.7). While Polaris is on screen it asks the helper service every
   3 minutes whether Jellyfin, Navidrome and Audiobookshelf answer (a light, read-only check;
   nothing runs while another app is in front). A small amber dot appears next to the clock when
   one or more can't be reached; Settings → General's footer says which, and since when.
   Testing in a browser: ServerStatus.simulate({ navidrome: false }). */
(function (global) {
  'use strict';

  var Platform = global.Platform, Store = global.Store;
  var POLL_MS = 3 * 60 * 1000;
  var NAMES = { jellyfin: 'Jellyfin', navidrome: 'Navidrome', audiobookshelf: 'Audiobookshelf' };
  var servers = {};    // { name: { up, since, error } }
  var timer = null;
  var listeners = [];

  function down() { return Object.keys(servers).filter(function (n) { return !servers[n].up; }); }

  function clock(ms) {
    var d = new Date(ms), h = d.getHours(), m = d.getMinutes(), mm = (m < 10 ? '0' : '') + m;
    var t = Store.get('clock24') === false ? ((h % 12) || 12) + ':' + mm + (h < 12 ? ' am' : ' pm') : (h < 10 ? '0' : '') + h + ':' + mm;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    if (ms >= today.getTime()) return t;
    if (ms >= today.getTime() - 864e5) return 'yesterday ' + t;
    return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + t;
  }

  /** "Navidrome hasn't responded since 14:05" / "All 3 servers OK" / '' (no servers). */
  function summary() {
    var all = Object.keys(servers), bad = down();
    if (!all.length) return '';
    if (!bad.length) return all.length === 1 ? NAMES[all[0]] + ' OK' : 'All ' + all.length + ' servers OK';
    return bad.map(function (n) { return NAMES[n] || n; }).join(' and ') + (bad.length > 1 ? ' haven’t' : ' hasn’t') +
      ' responded since ' + clock(Math.min.apply(null, bad.map(function (n) { return servers[n].since; })));
  }

  function render() {
    var dot = document.getElementById('server-dot'), bad = down();
    dot.classList.toggle('is-shown', bad.length > 0);
    dot.setAttribute('aria-label', bad.length ? summary() : '');
    dot.title = bad.length ? summary() : '';
    listeners.forEach(function (fn) { fn(); });
  }

  function poll(force) {
    clearTimeout(timer);
    timer = setTimeout(function () { poll(); }, POLL_MS);
    if (document.hidden || !Platform.isWebOS) return;
    Platform.service('serverStatus', { force: !!force }).then(function (res) {
      servers = res.servers || {};
      render();
    }).catch(function () { /* the helper itself is down: the home screen already says so */ });
  }

  global.ServerStatus = {
    init: function () {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(true); });
      poll(true);
    },
    summary: summary,
    /** { name: { up, since } } for Settings → Servers. */
    states: function () { return servers; },
    /** Settings re-renders its footer when the status changes. */
    onChange: function (fn) { listeners.push(fn); },
    /** home.js: a shelf refresh just failed or succeeded for some servers, so check now. */
    recheck: function () { poll(true); },
    simulate: function (map) {
      var now = Date.now();
      Object.keys(map).forEach(function (n) { servers[n] = { up: !!map[n], since: now - 47 * 60 * 1000, error: map[n] ? null : 'timeout' }; });
      render();
    }
  };
})(window);
