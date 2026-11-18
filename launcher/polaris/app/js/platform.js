/* Platform layer: Luna service calls on webOS, harmless fallbacks in a desktop browser.
   Chromium 79: no optional chaining / nullish coalescing. */
(function (global) {
  'use strict';

  var APP_ID = 'ie.oddorbit.polaris';
  var isWebOS = typeof global.PalmSystem !== 'undefined' || typeof global.webOSSystem !== 'undefined';
  var bridges = []; // keep bridges referenced while in use (otherwise they can be garbage-collected)

  function canCall() { return isWebOS && typeof global.PalmServiceBridge !== 'undefined'; }

  /** One-shot call → Promise of the response. */
  function luna(uri, params) {
    return new Promise(function (resolve, reject) {
      if (!canCall()) { reject(new Error('Luna is only available on the TV')); return; }
      var bridge = new global.PalmServiceBridge();
      bridges.push(bridge);
      bridge.onservicecallback = function (msg) {
        bridges.splice(bridges.indexOf(bridge), 1);
        var res;
        try { res = JSON.parse(msg); } catch (e) { reject(e); return; }
        if (res.returnValue === false) reject(new Error(res.errorText || 'Luna call failed: ' + uri));
        else resolve(res);
      };
      bridge.call(uri, JSON.stringify(params || {}));
    });
  }

  /** Subscription: onMessage(res) for every response; returns a cancel function. */
  function subscribe(uri, params, onMessage, onError) {
    if (!canCall()) { if (onError) onError(new Error('Luna is only available on the TV')); return function () {}; }
    var bridge = new global.PalmServiceBridge();
    bridges.push(bridge);
    bridge.onservicecallback = function (msg) {
      var res;
      try { res = JSON.parse(msg); } catch (e) { return; }
      if (res.returnValue === false) { if (onError) onError(new Error(res.errorText || 'Luna call failed: ' + uri)); return; }
      onMessage(res);
    };
    bridge.call(uri, JSON.stringify(Object.assign({ subscribe: true }, params || {})));
    return function () { try { bridge.cancel(); } catch (e) { /* already gone */ } bridges.splice(bridges.indexOf(bridge), 1); };
  }

  function systemObject() { return global.webOSSystem || global.PalmSystem || null; }

  var Platform = {
    APP_ID: APP_ID,
    isWebOS: isWebOS,
    luna: luna,
    subscribe: subscribe,

    /** Open another app. `params` are passed through (e.g. an item id for apps that support it later). */
    launchApp: function (id, params) {
      if (!isWebOS) return Promise.resolve({ simulated: true });
      return luna('luna://com.webos.applicationManager/launch', { id: id, params: params || {} });
    },

    /** Leave Polaris and show the stock LG home / previous input. */
    exitToTvHome: function () {
      var sys = systemObject();
      if (sys && typeof sys.platformBack === 'function') { sys.platformBack(); return Promise.resolve(); }
      if (!isWebOS) return Promise.resolve({ simulated: true });
      return luna('luna://com.webos.applicationManager/launch', { id: 'com.webos.app.home' });
    },

    /** Installed apps as the LG launcher sees them. The web app isn't allowed this call itself, so
        it goes through the elevated helper service (icons come back as data URIs). */
    listLaunchPoints: function () {
      return luna('luna://' + APP_ID + '.service/listApps', {})
        .catch(function () { return luna('luna://com.webos.applicationManager/listLaunchPoints', {}); })
        .then(function (res) { return res.launchPoints || []; });
    },

    /** HDMI / AV inputs with their user-visible labels. */
    listInputs: function () {
      return luna('luna://com.webos.service.eim/getAllInputStatus', {}).then(function (res) { return res.devices || []; });
    },

    /** Answer the TV's "may I start the screensaver?" questions. blockFn() → true to say "not now".
        Returns a Promise that rejects if the TV refuses Polaris this permission. */
    controlScreensaver: function (blockFn) {
      return new Promise(function (resolve, reject) {
        var settled = false;
        subscribe('luna://com.webos.service.tvpower/power/registerScreenSaverRequest', { clientName: APP_ID }, function (msg) {
          if (!settled) { settled = true; resolve(); }
          if (!msg.timestamp) return;
          luna('luna://com.webos.service.tvpower/power/responseScreenSaverRequest',
            { clientName: APP_ID, ack: !blockFn(), timestamp: msg.timestamp }).catch(function () {});
        }, function (err) { if (!settled) { settled = true; reject(err); } });
      });
    },

    /** Called once the first screen is painted, so webOS removes its own launch placeholder. */
    stageReady: function () {
      var sys = systemObject();
      if (sys && typeof sys.stageReady === 'function') { try { sys.stageReady(); } catch (e) { /* older firmware */ } }
    }
  };

  global.Platform = Platform;
})(window);
