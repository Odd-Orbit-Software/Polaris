/* Persistent user settings (local to the TV). Phase 4 mirrors these into the helper service so
   they survive reinstalling the app; localStorage stays as the fast cache. */
(function (global) {
  'use strict';

  var KEY = 'polaris.settings.v1';
  var defaults = {
    hidden: null,         // app ids hidden from the launcher (null = defaults from catalog.js)
    mode: 'continue',     // 'continue' | 'added'
    showContinue: true,   // show the Continue / Just added row
    showAppNames: true,   // names under app icons (off = icons only)
    idleMinutes: 3,       // screensaver after N minutes untouched
    splash: true,         // welcome splash on start-up
    replaceHome: true,    // remote's Home button brings back Polaris (helper service)
    clock24: true,        // 24-hour clock
    appOrder: null,       // app ids in the user's chosen order (hold OK on an app to move it)
    showTips: true,       // Orbi's tips and the key hint
    tipsSeen: 0,          // how many of Orbi's tips have been shown
    seasonal: true,       // Orbi dresses up for Christmas, Halloween, birthdays… (seasons.js)
    birthdays: [],        // [{ name, day, month }] (month 1–12)
    lastInput: null,
    inputWake: 'offer'    // a device turns on while Polaris is showing: 'offer' | 'switch' | 'ignore' (inputs.js)
  };

  function read() {
    try {
      var raw = global.localStorage.getItem(KEY);
      var data = raw ? JSON.parse(raw) : {};
      return Object.assign({}, defaults, data);
    } catch (e) {
      return Object.assign({}, defaults);
    }
  }

  function write(data) {
    try { global.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable: keep in memory */ }
  }

  var state = read();
  var listeners = [];

  global.Store = {
    get: function (key) { return state[key]; },
    set: function (key, value) {
      state[key] = value;
      write(state);
      listeners.forEach(function (fn) { fn(key, value); });
    },
    onChange: function (fn) { listeners.push(fn); }
  };
})(window);
