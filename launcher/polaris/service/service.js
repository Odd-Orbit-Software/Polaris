/* Polaris helper service (Node 8 on the TV).
   Elevated by Homebrew's elevate-service so it can make calls the Polaris web app isn't allowed to.

   SECURITY: once elevated, ANY app on the TV can call these methods. Only expose read-only,
   harmless actions here — never "fetch any URL", "run a command" or "read any file". */
'use strict';

var Service = require('webos-service');
var fs = require('fs');

var service = new Service('ie.oddorbit.polaris.service');
var MAX_ICON_BYTES = 256 * 1024;
var MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

function call(uri, params) {
  return new Promise(function (resolve, reject) {
    service.call(uri, params || {}, function (msg) {
      var p = msg.payload || {};
      if (p.returnValue === false) reject(new Error(p.errorText || 'call failed: ' + uri));
      else resolve(p);
    });
  });
}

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

service.register('ping', function (msg) {
  msg.respond({ returnValue: true, version: require('./package.json').version });
});
