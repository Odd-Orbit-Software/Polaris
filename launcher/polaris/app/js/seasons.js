/* Seasonal themes (Phase 7.2): picks today's theme, dresses Orbi up, sets the sky effect and the
   splash greeting. Priority: a birthday beats every season.
   Seasonal art lives in assets/img/seasonal/<theme>/<pose>.webp; a pose without art keeps the
   normal Orbi (the image is preloaded and only swapped in once it has loaded).
   Testing: ?date=2026-12-25 pretends it's that day; ?season=halloween forces a theme. */
(function (global) {
  'use strict';

  var Store = global.Store;
  // anchor: which edge the CSS pins the image by, so a taller costume grows the right way
  var POSES = [
    { pose: 'sitting', sel: '#planet-orbi', anchor: 'top' },
    { pose: 'welcome', sel: '.splash-orbi', anchor: 'bottom' },
    { pose: 'tinkering', sel: '.settings-orbi', anchor: 'bottom' },
    { pose: 'sleeping', sel: '.idle-orbi img', anchor: 'top' }
  ];

  var relaunch = null; // params of the latest relaunch, which win over the first launch's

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

  // Easter Sunday (Gregorian, Meeus/Jones/Butcher).
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var n = h + l - 7 * m + 114;
    return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  }
  function dayNumber(d) { return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5); }

  // m = month 1–12. Each theme: when it's on, the sky effect, and an optional greeting for the day.
  var THEMES = [
    { id: 'newyear', on: function (m, d) { return (m === 12 && d === 31) || (m === 1 && d === 1); },
      fx: function () { return ['fireworks']; },
      greet: function (m) { return m === 12 ? 'Happy New Year’s Eve' : 'Happy New Year'; } },
    { id: 'christmas', on: function (m, d) { return m === 12 && d <= 26; },
      fx: function (m, d) { return d === 13 || d === 14 ? ['snow', 'geminids'] : ['snow']; }, // Geminids peak
      greet: function (m, d) { return d === 24 ? 'Happy Christmas Eve' : d === 25 ? 'Merry Christmas' : d === 26 ? 'Happy St Stephen’s Day' : null; } },
    { id: 'halloween', on: function (m, d) { return m === 10 && d >= 24; },
      fx: function () { return []; },
      greet: function (m, d) { return d === 31 ? 'Happy Halloween' : null; } },
    { id: 'easter', on: function (m, d, date) { var e = dayNumber(easter(date.getFullYear())), t = dayNumber(date); return t >= e - 2 && t <= e + 1; },
      fx: function () { return ['petals']; },
      greet: function (m, d, date) { return dayNumber(date) === dayNumber(easter(date.getFullYear())) ? 'Happy Easter' : null; } },
    { id: 'stpatricks', on: function (m, d) { return m === 3 && d >= 14 && d <= 17; },
      fx: function () { return []; },
      greet: function (m, d) { return d === 17 ? 'Happy St Patrick’s Day' : null; } },
    { id: 'perseids', on: function (m, d) { return m === 8 && d >= 11 && d <= 13; },
      fx: function () { return ['perseids']; },
      greet: function (m, d, date) { return date.getHours() >= 18 ? 'Shooting stars tonight' : null; } }
  ];

  function today() {
    var fake = /^(\d{4})-(\d{2})-(\d{2})$/.exec(param('date') || '');
    var now = new Date();
    if (!fake) return now;
    return new Date(+fake[1], +fake[2] - 1, +fake[3], now.getHours(), now.getMinutes());
  }

  // Birthdays on this day (29 Feb counts on 28 Feb in other years).
  function birthdaysOn(date) {
    var m = date.getMonth() + 1, d = date.getDate();
    var leap = new Date(date.getFullYear(), 1, 29).getDate() === 29;
    return (Store.get('birthdays') || []).filter(function (b) {
      return b.month === m && (b.day === d || (!leap && m === 2 && d === 28 && b.day === 29));
    });
  }

  function joinNames(list) {
    var names = list.map(function (b) { return b.name; }).filter(Boolean);
    if (names.length < 2) return names[0] || '';
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  function pick(date) {
    var forced = param('season');
    if (Store.get('seasonal') === false && !forced) return null;
    var m = date.getMonth() + 1, d = date.getDate();
    var bdays = birthdaysOn(date);
    if (forced === 'birthday' || (!forced && bdays.length)) {
      var who = joinNames(bdays);
      return { id: 'birthday', fx: ['confetti'], greeting: who ? 'Happy birthday, ' + who + '!' : 'Happy birthday!' };
    }
    for (var i = 0; i < THEMES.length; i++) {
      var t = THEMES[i];
      if (forced ? t.id === forced : t.on(m, d, date)) {
        return { id: t.id, fx: t.fx(m, d, date), greeting: t.greet(m, d, date) };
      }
    }
    return null;
  }

  // ---------- Applying ----------
  var current = null, appliedKey = '';

  function showNormal(img) {
    img.style.height = img.style.marginLeft = img.style.marginTop = img.style.marginBottom = '';
    var normal = img.getAttribute('data-default-src');
    if (img.getAttribute('src') !== normal) img.setAttribute('src', normal);
  }

  // The costume art is drawn at Orbi's normal scale, but hats and props can reach past the normal
  // image's edges. SEASONAL_ART says by how much, so she stays the same size and in the same place.
  function showSeasonal(img, p, url, box) {
    img.style.height = img.style.marginLeft = img.style.marginTop = img.style.marginBottom = '';
    var h = parseFloat(global.getComputedStyle(img).height) || img.offsetHeight;
    if (box && h) {
      img.style.height = (box[3] * h) + 'px';
      img.style.marginLeft = (box[0] * h) + 'px';
      if (p.anchor === 'bottom') img.style.marginBottom = (-(box[1] + box[3] - 1) * h) + 'px';
      else img.style.marginTop = (box[1] * h) + 'px';
    }
    img.setAttribute('src', url);
  }

  function setArt(themeId) {
    var placed = (global.SEASONAL_ART || {})[themeId] || {};
    POSES.forEach(function (p) {
      var img = document.querySelector(p.sel);
      if (!img) return;
      if (!img.getAttribute('data-default-src')) img.setAttribute('data-default-src', img.getAttribute('src'));
      if (!themeId) { showNormal(img); return; }
      var url = 'assets/img/seasonal/' + themeId + '/' + p.pose + '.webp';
      var pre = new Image();
      pre.onload = function () { if (current && current.id === themeId) showSeasonal(img, p, url, placed[p.pose]); };
      pre.onerror = function () { showNormal(img); }; // no art for this pose yet
      pre.src = url;
    });
  }

  function refresh() {
    var date = today();
    var theme = pick(date);
    var key = theme ? theme.id + '|' + theme.fx.join(',') + '|' + (theme.greeting || '') : '';
    if (key === appliedKey) return;
    appliedKey = key;
    current = theme;
    if (theme) document.body.setAttribute('data-season', theme.id); else document.body.removeAttribute('data-season');
    setArt(theme && theme.id);
    if (global.Sky && global.Sky.setEffects) global.Sky.setEffects(theme ? theme.fx : []);
    if (global.Home && global.Home.tickClock) global.Home.tickClock(); // greeting
  }

  global.Seasons = {
    init: function () {
      refresh();
      setInterval(refresh, 60 * 1000); // midnight, and the Perseids' evening greeting
      Store.onChange(function (key) { if (key === 'seasonal' || key === 'birthdays') refresh(); });
      document.addEventListener('webOSRelaunch', function (e) { relaunch = (e && e.detail) || null; refresh(); });
    },
    refresh: refresh,
    current: function () { return current; },
    greeting: function () { return current ? current.greeting : null; },
    easter: easter
  };
})(window);
