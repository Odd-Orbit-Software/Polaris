/* Apps and inputs.
   On the TV: the live list of launch points (with their real icons) and the real input labels.
   If the TV refuses the app list (it's a privileged call) or in a browser: the fixed list below. */
(function (global) {
  'use strict';

  var Store = global.Store, Platform = global.Platform;

  // Fallback monogram colours from the Odd Orbit palette, used when an icon can't be shown.
  var V = '#8B7CF6', T = '#59C3C3', G = '#F2C078', W = '#EAEAF2', M = '#A7ACC3', D = '#3A3F5C';
  var STYLE = {
    'org.moonfin.webos': { mono: 'M', color: V }, 'tonalo': { mono: 'T', color: T },
    'youtube.leanback.v4': { mono: 'Y', color: W }, 'com.crunchyroll.webapp': { mono: 'C', color: G },
    'amazon': { mono: 'P', color: M }, 'com.apple.appletv': { mono: 'A', color: W }, 'org.jellyfin.webos': { mono: 'J', color: V }
  };

  // Default visibility (until the user changes anything in Settings → Show & hide apps):
  // these are shown; other store apps are shown too, so newly installed apps appear; LG system apps
  // and the ones in DEFAULT_HIDDEN start hidden.
  var DEFAULT_SHOWN = ['org.moonfin.webos', 'tonalo', 'youtube.leanback.v4', 'com.crunchyroll.webapp', 'amazon', 'com.apple.appletv'];
  var DEFAULT_HIDDEN = ['org.webosbrew.hbchannel', 'org.jellyfin.webos'];
  // Never listed (Polaris itself; inputs have their own row).
  var EXCLUDE = [Platform.APP_ID, 'com.webos.app.hdmi1', 'com.webos.app.hdmi2', 'com.webos.app.hdmi3', 'com.webos.app.hdmi4'];

  var FALLBACK_APPS = [
    ['org.moonfin.webos', 'Moonfin'], ['tonalo', 'Tonalo'], ['youtube.leanback.v4', 'YouTube'],
    ['com.crunchyroll.webapp', 'Crunchyroll'], ['amazon', 'Prime Video'], ['com.apple.appletv', 'Apple TV'],
    ['org.jellyfin.webos', 'Jellyfin'], ['org.webosbrew.hbchannel', 'Homebrew Channel'], ['com.webos.app.lgchannels', 'LG Channels'],
    ['com.webos.app.browser', 'Web Browser'], ['com.webos.app.mediadiscovery', 'Media Player'], ['com.webos.app.igallery', 'Art Gallery'],
    ['com.webos.app.homeconnect', 'Home Dashboard'], ['com.webos.app.sportsteamsettings', 'Sports Alert'],
    ['amazon.alexa.view', 'Amazon Alexa'], ['com.webos.app.discovery', 'LG Store']
  ].map(function (a) { return decorate({ id: a[0], name: a[1] }); });

  var FALLBACK_INPUTS = [
    { id: 'com.webos.app.hdmi1', n: '1', name: 'HDMI 1', port: 'Input 1' },
    { id: 'com.webos.app.hdmi2', n: '2', name: 'HDMI 2', port: 'Input 2' },
    { id: 'com.webos.app.hdmi3', n: '3', name: 'HDMI 3', port: 'Input 3' },
    { id: 'com.webos.app.hdmi4', n: '4', name: 'HDMI 4', port: 'Input 4' }
  ];

  function decorate(app) {
    var s = STYLE[app.id] || {};
    app.mono = s.mono || (app.name || '?').charAt(0).toUpperCase();
    app.color = s.color || D;
    return app;
  }

  function fromLaunchPoint(lp) {
    return decorate({
      id: lp.id,
      name: lp.title || lp.id,
      icon: lp.icon && lp.icon.indexOf('data:') === 0 ? lp.icon : (lp.largeIcon || lp.icon || lp.mediumLargeIcon || null),
      iconBg: lp.iconColor || null,
      params: lp.params || null,
      systemApp: !!lp.systemApp
    });
  }

  var state = { apps: FALLBACK_APPS, inputs: FALLBACK_INPUTS, live: { apps: false, inputs: false }, errors: {} };

  function load() {
    var appsP = Platform.listLaunchPoints().then(function (lps) {
      var seen = {};
      var list = lps.filter(function (lp) {
        if (!lp.id || EXCLUDE.indexOf(lp.id) >= 0 || seen[lp.id]) return false;
        seen[lp.id] = true; // one tile per app (extra launch points of the same app are skipped)
        return true;
      }).map(fromLaunchPoint);
      if (list.length) { state.apps = list; state.live.apps = true; }
    }).catch(function (e) { state.errors.apps = e.message; });

    var inputsP = Platform.listInputs().then(function (devices) {
      var list = devices.filter(function (d) { return /^HDMI_\d$/.test(d.id) && d.appId; }).map(function (d) {
        var n = d.id.split('_')[1];
        var generic = d.label === 'HDMI ' + n || !d.label;
        return { id: d.appId, n: n, name: d.label || 'HDMI ' + n, port: generic ? 'Input ' + n : 'HDMI ' + n };
      });
      if (list.length) { state.inputs = list; state.live.inputs = true; }
    }).catch(function (e) { state.errors.inputs = e.message; });

    return Promise.all([appsP, inputsP]);
  }

  global.Catalog = {
    load: load,
    status: function () { return { live: state.live, errors: state.errors, appCount: state.apps.length }; },
    apps: function () { return state.apps; },
    inputs: function () { return state.inputs; },
    find: function (id) {
      for (var i = 0; i < state.apps.length; i++) if (state.apps[i].id === id) return state.apps[i];
      return null;
    },
    hiddenIds: function () {
      var h = Store.get('hidden');
      if (Array.isArray(h)) return h;
      return state.apps.filter(function (a) {
        if (DEFAULT_SHOWN.indexOf(a.id) >= 0) return false;
        // Live list: hide LG system apps; browser fallback list has no flag, so hide the non-defaults.
        return state.live.apps ? (a.systemApp || DEFAULT_HIDDEN.indexOf(a.id) >= 0) : true;
      }).map(function (a) { return a.id; });
    },
    setHidden: function (ids) { Store.set('hidden', ids); },
    visibleApps: function () {
      var hidden = this.hiddenIds();
      var order = Store.get('appOrder') || [];
      var list = state.apps.filter(function (a) { return hidden.indexOf(a.id) < 0; });
      // The user's order first; apps not in it (e.g. newly installed) keep the TV's order after them.
      return list.map(function (a, i) { var o = order.indexOf(a.id); return { a: a, k: o < 0 ? 100000 + i : o }; })
        .sort(function (x, y) { return x.k - y.k; }).map(function (x) { return x.a; });
    },
    /** Save the order of the visible apps (ids), keeping hidden apps' positions out of the way. */
    setOrder: function (ids) { Store.set('appOrder', ids); },
    lastInputId: function () { return Store.get('lastInput') || null; }
  };
})(window);
