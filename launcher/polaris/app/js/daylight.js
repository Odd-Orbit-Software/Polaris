/* Time-of-day sky + night mode (Phase 7.6), following the real sunrise and sunset.
   Sun times are calculated on the TV (the standard sunrise equation, as NOAA uses; no network)
   from today's date and a location: the TV's time zone by default, or a city from Settings.
   The location is only kept in Store on the TV.
   Sky phases blend smoothly: night → dawn (from 45 min before sunrise) → day → dusk (from an hour
   before sunset) → twilight (after sunset) → night. A small sun crosses the top of the sky, from
   off the left edge at sunrise to off the right edge at sunset. All of it is painted into the still-star
   canvas once a minute (sky.js), so the TV's per-frame work doesn't change.
   Night mode dims Polaris (existing layers' opacity, no extra overlay) and slows the twinkle,
   from a set time or some hours after sunset, until sunrise or a set time.
   Settings → Sky & night. Testing: ?now=21:30 or ?now=2026-06-21T22:10 (launch or relaunch
   params too); now=off returns to the real time. */
(function (global) {
  'use strict';

  var Store = global.Store;
  var MIN = 60 * 1000, HOUR = 60 * MIN;
  var CHECK_MS = MIN;

  // Coarse places, enough for a sunset within a few minutes. [label, lat, lon (east +)]
  var CITIES = {
    dublin: ['Dublin', 53.35, -6.26], cork: ['Cork', 51.9, -8.47], galway: ['Galway', 53.27, -9.05],
    limerick: ['Limerick', 52.66, -8.63], donegal: ['Donegal', 54.65, -8.11], belfast: ['Belfast', 54.6, -5.93],
    london: ['London', 51.51, -0.13], manchester: ['Manchester', 53.48, -2.24], edinburgh: ['Edinburgh', 55.95, -3.19],
    paris: ['Paris', 48.86, 2.35], newyork: ['New York', 40.71, -74.01]
  };
  var CITY_IDS = ['auto'].concat(Object.keys(CITIES));
  // Time zone → city, for the automatic location.
  var ZONES = {
    'Europe/Dublin': 'dublin', 'Eire': 'dublin', 'Europe/Belfast': 'belfast', 'Europe/London': 'london', 'Europe/Paris': 'paris',
    'America/New_York': 'newyork'
  };

  // ---------- Where ----------
  function zone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
  }
  /** { id, name, lat, lon, auto } */
  function place() {
    var id = Store.get('skyCity');
    var auto = !CITIES[id];
    if (auto) id = ZONES[zone()] || 'dublin';
    var c = CITIES[id];
    return { id: id, name: c[0], lat: c[1], lon: c[2], auto: auto };
  }

  // ---------- When: sunrise and sunset for the local date of t ----------
  var RAD = Math.PI / 180;
  function sunTimes(t, lat, lon) {
    var d = new Date(t);
    var noon = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
    var n = Math.round(noon / 864e5 + 2440587.5 - 2451545.0 + 0.0008);
    var jStar = n - lon / 360;
    var M = (357.5291 + 0.98560028 * jStar) % 360;
    var C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
    var lambda = (M + C + 180 + 102.9372) % 360;
    var transit = 2451545.0 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
    var sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
    var cosDec = Math.cos(Math.asin(sinDec));
    var cosW = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) / (Math.cos(lat * RAD) * cosDec);
    var toMs = function (j) { return (j - 2440587.5) * 864e5; };
    if (cosW > 1) return { rise: null, set: null, polar: 'night' };
    if (cosW < -1) return { rise: null, set: null, polar: 'day' };
    var w = Math.acos(cosW) / RAD / 360;
    return { rise: toMs(transit - w), set: toMs(transit + w) };
  }

  // ---------- Testing: a pretend "now" ----------
  var relaunch = null, offset = 0;
  function param(name) {
    if (relaunch && relaunch[name] != null) return String(relaunch[name]);
    try {
      var sys = global.webOSSystem || global.PalmSystem;
      var lp = sys && sys.launchParams ? JSON.parse(sys.launchParams) : null;
      if (lp && lp[name] != null) return String(lp[name]);
    } catch (e) { /* no launch params */ }
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(global.location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }
  function readNowParam() {
    var v = param('now');
    offset = 0;
    if (!v || v === 'off') return;
    var hm = /^(\d{1,2}):(\d{2})$/.exec(v), t;
    if (hm) { var d = new Date(); d.setHours(+hm[1], +hm[2], 0, 0); t = d.getTime(); }
    else t = new Date(v).getTime(); // e.g. 2026-06-21T22:10 (local time)
    if (!isNaN(t)) offset = t - Date.now();
  }
  function now() { return Date.now() + offset; }

  // ---------- The look at time t: smooth weights, so a once-a-minute repaint never jumps ----------
  function ramp(t, from, to) { return t <= from ? 0 : t >= to ? 1 : (t - from) / (to - from); }
  function lookAt(t, sun) {
    var L = { dawn: 0, day: 0, dusk: 0, twilight: 0, stars: 1, sun: null, night: 0 };
    if (sun.polar === 'day') { L.day = 1; L.sun = { x: 960, y: 220, warm: 0 }; }
    else if (!sun.polar) {
      var r = sun.rise, st = sun.set;
      L.dawn = ramp(t, r - 45 * MIN, r) * (1 - ramp(t, r + 10 * MIN, r + 60 * MIN));
      L.day = ramp(t, r + 10 * MIN, r + 60 * MIN) * (1 - ramp(t, st - 60 * MIN, st - 15 * MIN));
      L.dusk = ramp(t, st - 60 * MIN, st - 15 * MIN) * (1 - ramp(t, st, st + 25 * MIN));
      L.twilight = ramp(t, st, st + 25 * MIN) * (1 - ramp(t, st + 25 * MIN, st + 60 * MIN));
      // The sun crosses the open band along the top (above the cards, clear of the planet): it comes
      // in from off the left edge at sunrise, peaks above the middle at midday, leaves right at sunset.
      var f = (t - r) / (st - r);
      if (f > -0.05 && f < 1.05) {
        var lift = Math.sin(Math.PI * Math.max(0, Math.min(1, f)));
        L.sun = { x: -60 + f * 2040, y: 240 - lift * 170, warm: 1 - Math.min(1, lift * 2.5) };
      }
    }
    L.stars = Math.max(0.3, 1 - 0.55 * L.day - 0.3 * (L.dawn + L.dusk) - 0.15 * L.twilight);
    return L;
  }
  function phaseOf(L) {
    var best = 'night', w = 0.35;
    ['dawn', 'day', 'dusk', 'twilight'].forEach(function (k) { if (L[k] > w) { w = L[k]; best = k; } });
    return best;
  }

  // nightFrom: 'off' | 'sunset+1'… | '22:00'…; nightUntil: 'sunrise' | '07:00'…
  var NIGHT_FROM = ['off', 'sunset+1', 'sunset+2', 'sunset+3', '21:00', '22:00', '23:00', '00:00'];
  var NIGHT_UNTIL = ['sunrise', '06:00', '07:00', '08:00'];
  function atClock(t, hhmm, dayShift) {
    var p = hhmm.split(':'), d = new Date(t);
    d.setHours(+p[0], +p[1], 0, 0);
    return d.getTime() + (dayShift || 0) * 864e5;
  }
  // Is t inside night mode? Checks the night that started yesterday evening and the one starting today.
  function isNight(t, loc) {
    var from = Store.get('nightFrom');
    if (!from || from === 'off') return false;
    var until = Store.get('nightUntil') || 'sunrise';
    for (var k = -1; k <= 0; k++) {
      var evening = t + k * 864e5, sun = sunTimes(evening, loc.lat, loc.lon);
      var start;
      if (from.indexOf('sunset+') === 0) {
        if (!sun.set) continue;
        start = sun.set + Number(from.slice(7)) * HOUR;
      } else {
        start = atClock(evening, from);
        if (from < '12:00') start += 864e5; // e.g. 00:00 = the midnight after that evening
      }
      var morning = evening + 864e5, end;
      if (until === 'sunrise') { var s2 = sunTimes(morning, loc.lat, loc.lon); end = s2.rise || atClock(morning, '07:00'); }
      else end = atClock(morning, until);
      if (t >= start && t < end) return true;
    }
    return false;
  }

  // ---------- Applying it ----------
  var shown = { phase: null, night: null }, timer = null;

  function update() {
    clearTimeout(timer);
    timer = setTimeout(update, CHECK_MS);
    if (document.hidden) return;
    var t = now(), loc = place();
    var L = Store.get('skyDaylight') === false
      ? { dawn: 0, day: 0, dusk: 0, twilight: 0, stars: 1, sun: null, night: 0 }
      : lookAt(t, sunTimes(t, loc.lat, loc.lon));
    var night = isNight(t, loc);
    L.night = night ? 1 : 0;
    shown.phase = phaseOf(L);
    if (night !== shown.night) { shown.night = night; document.body.classList.toggle('night-mode', night); }
    global.Sky.setDaylight(L);
  }

  function hhmm(ms) {
    var d = new Date(ms), h = d.getHours(), m = d.getMinutes();
    return Store.get('clock24') === false
      ? ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' am' : ' pm')
      : (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  global.Daylight = {
    CITY_IDS: CITY_IDS,
    NIGHT_FROM: NIGHT_FROM,
    NIGHT_UNTIL: NIGHT_UNTIL,
    cityName: function (id) { return CITIES[id] ? CITIES[id][0] : 'Auto · ' + CITIES[ZONES[zone()] || 'dublin'][0]; },
    /** "Today: sunrise 08:21 · sunset 16:14" for Settings. */
    todayText: function () {
      var loc = place(), sun = sunTimes(now(), loc.lat, loc.lon);
      if (sun.polar) return 'Today: the sun doesn’t ' + (sun.polar === 'day' ? 'set' : 'rise') + ' in ' + loc.name;
      return 'Today in ' + loc.name + ': sunrise ' + hhmm(sun.rise) + ' · sunset ' + hhmm(sun.set);
    },
    phase: function () { return shown.phase; },
    sunTimes: sunTimes,
    init: function () {
      readNowParam();
      update();
      Store.onChange(function (key) {
        if (key === 'skyDaylight' || key === 'skyCity' || key === 'nightFrom' || key === 'nightUntil') update();
      });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) update(); });
      document.addEventListener('webOSRelaunch', function (e) {
        relaunch = (e && e.detail) || null;
        if (relaunch && relaunch.now != null) readNowParam();
        update();
      });
    }
  };
})(window);
