/* Polaris helper service (Node 8 on the TV).
   Elevated by Homebrew's elevate-service so it can make calls the Polaris web app isn't allowed to.

   What it does:
   - listApps: installed apps + icons for the launcher
   - Home button → Polaris: when the LG home comes to the front and the user didn't choose it
     (allowTvHome), it brings Polaris back. Loop-protected; can be switched off (setConfig).
   - Power-on → Polaris: when the TV wakes from standby (Quick Start), it opens Polaris.

   SECURITY: once elevated, ANY app on the TV can call these methods. Only expose read-only or
   harmless actions here — never "fetch any URL", "run a command" or "read any file". */
'use strict';

var Service = require('webos-service');
var fs = require('fs');
var media = require('./media.js');
var setup = require('./setup.js');

var POLARIS = 'ie.oddorbit.polaris';
var LG_HOME = 'com.webos.app.home';
var service = new Service(POLARIS + '.service');

// ---------- Helpers ----------
function call(uri, params) {
  return new Promise(function (resolve, reject) {
    service.call(uri, params || {}, function (msg) {
      var p = msg.payload || {};
      if (p.returnValue === false) reject(new Error(p.errorText || 'call failed: ' + uri));
      else resolve(p);
    });
  });
}

// Log to the console and to a small file in /tmp (RAM, cleared at boot) for troubleshooting.
var LOG_FILE = '/tmp/polaris-service.log';
function log(msg) {
  var line = new Date().toISOString() + ' ' + msg;
  console.log('[polaris] ' + line);
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 200000) fs.renameSync(LOG_FILE, LOG_FILE + '.1');
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch (e) { /* logging must never break the service */ }
}

// ---------- Config (kept outside the app folder so it survives reinstalls) ----------
var CONFIG_DIR = '/var/lib/polaris';
var CONFIG_FILE = CONFIG_DIR + '/config.json';
// redirectDelayMs: measured on the TV — 0 ms gives LG → Polaris → LG → Polaris (the LG home grabs
// the screen back at the end of its animation); 600 ms gives one clean LG → Polaris switch (~0.65 s).
var config = { replaceHome: true, redirectDelayMs: 600 };

function loadConfig() {
  try { config = Object.assign(config, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))); } catch (e) { /* first run */ }
}
function saveConfig() {
  try {
    if (!fs.existsSync(CONFIG_DIR)) fs.mkdirSync(CONFIG_DIR);
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config));
  } catch (e) { log('could not save config: ' + e.message); }
}

// ---------- Launching Polaris ----------
function launchPolaris(params, reason) {
  log('launching Polaris (' + reason + ')');
  call('luna://com.webos.applicationManager/launch', { id: POLARIS, params: params || {} })
    .then(function (r) { log('launch ok ' + JSON.stringify(r)); })
    .catch(function (e) { log('launch failed: ' + e.message); });
}

// ---------- Home button → Polaris ----------
var allowTvHome = false;       // set by Polaris's "TV home" button / Back twice
var allowSince = 0;
var redirects = [];            // timestamps, for loop protection
var pausedUntil = 0;
var foregroundApp = null;
var redirectTimer = null;
// The LG home re-takes the screen ~0.5 s after it opens (end of its launch animation), so a
// redirect that's too early gets undone. Wait this long before bringing Polaris back.
// Tunable via setConfig({ redirectDelayMs }) while testing.
var LOOP_LIMIT = 6;            // redirects per 10 s before backing off (a Home press can take 2)

function onForeground(appId) {
  if (!appId || appId === foregroundApp) return;
  log('foreground: ' + appId + (appId === LG_HOME ? ' (allow=' + allowTvHome + ', replaceHome=' + config.replaceHome + ')' : ''));
  foregroundApp = appId;
  clearTimeout(redirectTimer);
  if (appId !== LG_HOME) {
    // Leaving the LG home (to any app, including back to Polaris) ends the allowance. Polaris itself
    // is ignored for a few seconds after the allowance is given, while it hands over to the LG home.
    if (appId !== POLARIS || Date.now() - allowSince > 3000) allowTvHome = false;
    return;
  }
  if (!config.replaceHome || allowTvHome) return;
  redirectTimer = setTimeout(redirectHome, config.redirectDelayMs);
}

function redirectHome() {
  if (foregroundApp !== LG_HOME || allowTvHome || !config.replaceHome) return;
  var now = Date.now();
  if (now < pausedUntil) return;
  redirects = redirects.filter(function (t) { return now - t < 10000; });
  redirects.push(now);
  if (redirects.length > LOOP_LIMIT) { // something keeps bringing the LG home back: stop fighting it for a minute
    pausedUntil = now + 60000;
    log('Home redirect paused (loop protection)');
    return;
  }
  launchPolaris({ from: 'home' }, 'Home button');
}

function watchForeground() {
  var sub = service.subscribe('luna://com.webos.applicationManager/getForegroundAppInfo', { subscribe: true });
  sub.on('response', function (msg) {
    var p = msg.payload || {};
    var info = p.foregroundAppInfo;
    var appId = Array.isArray(info) ? (info[0] && info[0].appId) : p.appId;
    onForeground(appId);
  });
  sub.on('cancel', function () { log('foreground watch cancelled; retrying'); setTimeout(watchForeground, 5000); });
}

// ---------- Power-on (wake from standby) → Polaris ----------
// Measured on the TV (Quick Start wake): "Suspend" + processing "Screen On" arrives ~4 s before
// state "Active", and the last input (e.g. HDMI) is already on screen by then — so launch on
// "Screen On", once per wake, with "Active" as the fallback.
var powerState = null;
var asleep = false;
function watchPower() {
  var sub = service.subscribe('luna://com.webos.service.tvpower/power/getPowerState', { subscribe: true });
  sub.on('response', function (msg) {
    var p = msg.payload || {};
    var state = p.state;
    if (!state) return;
    log('power: ' + JSON.stringify(p));
    if (state === 'Suspend' || state === 'Active Standby' || state === 'Screen Off') {
      if (!p.processing) asleep = true;
    }
    var waking = p.onOff === 'on' && p.processing === 'Screen On';
    var awake = state === 'Active' && !p.processing;
    powerState = state;
    if (asleep && (waking || awake)) {
      asleep = false;
      launchPolaris({ splash: true }, 'power on');
    }
  });
  sub.on('cancel', function () { log('power watch cancelled; retrying'); setTimeout(watchPower, 5000); });
}

// ---------- Icons for listApps ----------
var MAX_ICON_BYTES = 256 * 1024;
var MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
// Icons are read only from the app install folders, never from an arbitrary path.
var ICON_ROOTS = ['/usr/palm/applications/', '/media/cryptofs/apps/usr/palm/applications/',
  '/media/developer/apps/usr/palm/applications/', '/media/system/apps/usr/palm/applications/'];

function iconDataUri(path) {
  try {
    if (typeof path !== 'string' || path.indexOf('..') >= 0) return null;
    if (!ICON_ROOTS.some(function (root) { return path.indexOf(root) === 0; })) return null;
    var mime = MIME[(path.split('.').pop() || '').toLowerCase()];
    if (!mime) return null;
    var stat = fs.statSync(path);
    if (!stat.isFile() || stat.size > MAX_ICON_BYTES) return null;
    return 'data:' + mime + ';base64,' + fs.readFileSync(path).toString('base64');
  } catch (e) {
    return null;
  }
}

// ---------- Methods ----------
/** Installed apps as the LG launcher lists them, with icons embedded as data URIs. */
service.register('listApps', function (msg) {
  call('luna://com.webos.applicationManager/listLaunchPoints', {}).then(function (res) {
    var launchPoints = (res.launchPoints || []).map(function (lp) {
      return {
        id: lp.id,
        title: lp.title,
        iconColor: lp.iconColor || null,
        params: lp.params || null,
        systemApp: !!lp.systemApp,
        icon: iconDataUri(lp.largeIcon || lp.icon || lp.mediumLargeIcon)
      };
    });
    msg.respond({ returnValue: true, launchPoints: launchPoints });
  }).catch(function (e) {
    msg.respond({ returnValue: false, errorText: String(e && e.message || e) });
  });
});

/** The user chose the LG home (Polaris's "TV home" button / Back twice): let it through until they leave it. */
service.register('allowTvHome', function (msg) {
  allowTvHome = true;
  allowSince = Date.now();
  log('LG home allowed by the user');
  msg.respond({ returnValue: true });
});

/** Continue / Just added shelves from your media servers (titles, progress, covers; never credentials). */
service.register('getShelves', function (msg) {
  var force = !!(msg.payload && msg.payload.force);
  media.getShelves(force).then(function (s) {
    msg.respond({ returnValue: true, continue: s.continue, added: s.added, servers: s.servers, errors: s.errors, updated: s.updated });
  }).catch(function (e) {
    msg.respond({ returnValue: false, errorText: String(e && e.message || e) });
  });
});

/** Server status for the home screen's dot: { name: { up, since, error } } (no URLs or credentials). */
service.register('serverStatus', function (msg) {
  media.checkServers(!!(msg.payload && msg.payload.force)).then(function (st) {
    msg.respond({ returnValue: true, servers: st, checked: Date.now() });
  }).catch(function (e) {
    msg.respond({ returnValue: false, errorText: String(e && e.message || e) });
  });
});

// ---------- Server setup (Phase 7.8) ----------
// Elevated methods can be called by any app on the TV, so the ones that change or reveal setup
// details only answer Polaris itself. Secrets never leave the service in any reply.
function fromPolaris(msg) {
  var sender = String(msg.sender || '');
  if (sender === POLARIS || sender.indexOf(POLARIS + ' ') === 0 || sender.indexOf(POLARIS + '-') === 0) return true;
  log('setup: refused a call from ' + (sender || 'an unknown sender'));
  msg.respond({ returnValue: false, errorText: 'Only Polaris can change server settings' });
  return false;
}

/** { jellyfin: { url, username, hasSecret } | null, … } — never passwords or tokens. */
service.register('getServers', function (msg) {
  msg.respond({ returnValue: true, servers: media.serverSummary() });
});

/** Test and save one server: { name, url, username?, password? | token? }. */
service.register('saveServer', function (msg) {
  if (!fromPolaris(msg)) return;
  var p = msg.payload || {};
  media.saveServer(String(p.name || ''), p).then(function () {
    msg.respond({ returnValue: true, servers: media.serverSummary() });
  }, function (e) {
    msg.respond({ returnValue: false, errorText: e.message });
  });
});

service.register('removeServer', function (msg) {
  if (!fromPolaris(msg)) return;
  var ok = media.removeServer(String((msg.payload || {}).name || ''));
  msg.respond({ returnValue: ok, servers: media.serverSummary() });
});

/** Phone setup: open (or extend) the setup page and return its link for the QR code. */
service.register('startPairing', function (msg) {
  if (!fromPolaris(msg)) return;
  setup.start().then(function (info) { msg.respond({ returnValue: true, pairing: info }); },
    function (e) { msg.respond({ returnValue: false, errorText: e.message }); });
});
service.register('pairingStatus', function (msg) {
  if (!fromPolaris(msg)) return;
  msg.respond({ returnValue: true, pairing: setup.info(), servers: media.serverSummary() });
});
service.register('stopPairing', function (msg) {
  if (!fromPolaris(msg)) return;
  setup.stop('closed on the TV');
  msg.respond({ returnValue: true });
});

service.register('getConfig', function (msg) {
  msg.respond({ returnValue: true, config: config });
});

/** Only known boolean options are accepted. */
service.register('setConfig', function (msg) {
  var p = msg.payload || {};
  if (typeof p.replaceHome === 'boolean') { config.replaceHome = p.replaceHome; saveConfig(); }
  if (typeof p.redirectDelayMs === 'number' && p.redirectDelayMs >= 0 && p.redirectDelayMs <= 3000) {
    config.redirectDelayMs = Math.round(p.redirectDelayMs); saveConfig();
  }
  msg.respond({ returnValue: true, config: config });
});

/** Called at boot (init.d hook) and by Polaris on start-up, to make sure the watchers are running. */
service.register('start', function (msg) {
  msg.respond({ returnValue: true, running: true, version: require('./package.json').version });
});

service.register('ping', function (msg) {
  msg.respond({ returnValue: true, version: require('./package.json').version, config: config, foreground: foregroundApp, power: powerState });
});

// ---------- Start ----------
setup.setLogger(log);
media.setLogger(log);
loadConfig();
// Stay running (services otherwise exit after a few idle seconds).
service.activityManager.create('keepAlive', function () {});
watchForeground();
watchPower();
log('started; replaceHome=' + config.replaceHome);
