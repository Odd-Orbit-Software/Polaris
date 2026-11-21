/* Polaris media shelves (Node 8): Continue and Just added from Jellyfin, Audiobookshelf and Navidrome.
   Credentials come from /var/lib/polaris/servers.json (root-only, copied by deploy.sh) and never
   leave this module: callers get titles, progress and cover images (as data URIs) only.
   Never log URLs (Navidrome puts its auth token in the query string), headers or credentials. */
'use strict';

var fs = require('fs');
var http = require('http');
var https = require('https');
var urlLib = require('url');
var crypto = require('crypto');

var DIR = '/var/lib/polaris';
var SERVERS_FILE = DIR + '/servers.json';
var TOKEN_FILE = DIR + '/jellyfin-session.json';
var CLIENT = 'Polaris', VERSION = '0.1.0';
var PER_SERVER = 12, SHELF_MAX = 12;
var MAX_JSON = 4 * 1024 * 1024, MAX_IMAGE = 600 * 1024;

var log = function () {};

// ---------- HTTP (Node 8: no url-first https.get signature; ecdhCurve 'auto' for P-384 certs) ----------
function request(method, url, opts) {
  opts = opts || {};
  return new Promise(function (resolve, reject) {
    var u = urlLib.parse(url);
    var lib = u.protocol === 'https:' ? https : http;
    var body = opts.body ? Buffer.from(typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)) : null;
    var headers = Object.assign({ 'User-Agent': CLIENT + '/' + VERSION, 'Accept': opts.binary ? '*/*' : 'application/json' }, opts.headers || {});
    if (body) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = body.length; }
    var req = lib.request({
      method: method, hostname: u.hostname, port: u.port, path: u.path, headers: headers,
      ecdhCurve: 'auto', timeout: opts.timeout || 10000
    }, function (res) {
      var limit = opts.binary ? MAX_IMAGE : MAX_JSON, size = 0, chunks = [];
      res.on('data', function (c) {
        size += c.length;
        if (size > limit) { req.abort(); reject(new Error('response too large')); return; }
        chunks.push(c);
      });
      res.on('end', function () {
        var buf = Buffer.concat(chunks);
        if (res.statusCode < 200 || res.statusCode >= 300) { reject(new Error('HTTP ' + res.statusCode)); return; }
        if (opts.binary) { resolve({ type: String(res.headers['content-type'] || 'image/jpeg').split(';')[0], data: buf }); return; }
        try { resolve(buf.length ? JSON.parse(buf.toString('utf8')) : {}); } catch (e) { reject(new Error('bad JSON')); }
      });
    });
    req.on('timeout', function () { req.abort(); reject(new Error('timeout')); });
    req.on('error', function (e) { reject(new Error(e.code || e.message)); });
    if (body) req.write(body);
    req.end();
  });
}

function dataUri(img) {
  if (!img || !/^image\//.test(img.type)) return null;
  return 'data:' + img.type + ';base64,' + img.data.toString('base64');
}
function image(url, headers) {
  return request('GET', url, { binary: true, headers: headers }).then(dataUri, function () { return null; });
}
function base(url) { return String(url || '').replace(/\/+$/, ''); }
function ts(v) { var t = Date.parse(v); return isNaN(t) ? 0 : t; }
function mins(seconds) {
  var m = Math.round(seconds / 60);
  return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min';
}

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; } }
function writePrivate(file, obj) {
  try {
    if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, 0o700);
    fs.writeFileSync(file, JSON.stringify(obj), { mode: 0o600 });
  } catch (e) { log('could not write ' + file + ': ' + e.message); }
}

// ---------- Jellyfin (user login → session token; no admin API key) ----------
function jfAuthHeader(token) {
  var deviceId = 'polaris-' + crypto.createHash('sha1').update('polaris-lg-tv').digest('hex').slice(0, 12);
  var h = 'MediaBrowser Client="' + CLIENT + '", Device="LG TV", DeviceId="' + deviceId + '", Version="' + VERSION + '"';
  return token ? h + ', Token="' + token + '"' : h;
}

// Newer Jellyfin reads client info from the standard Authorization header (the X-Emby-Authorization
// header is legacy and may be disabled); send both so old and new servers accept it.
function jfHeaders(token) {
  var h = jfAuthHeader(token);
  return { 'Authorization': h, 'X-Emby-Authorization': h };
}

function jfSession(cfg, force) {
  var saved = readJson(TOKEN_FILE);
  if (!force && saved && saved.url === base(cfg.url) && saved.token && saved.userId) return Promise.resolve(saved);
  return request('POST', base(cfg.url) + '/Users/AuthenticateByName', {
    headers: jfHeaders(),
    body: { Username: cfg.username, Pw: cfg.password }
  }).then(function (r) {
    var s = { url: base(cfg.url), token: r.AccessToken, userId: r.User && r.User.Id };
    if (!s.token || !s.userId) throw new Error('login failed');
    writePrivate(TOKEN_FILE, s);
    log('jellyfin: signed in');
    return s;
  });
}

function jfGet(cfg, s, path) {
  return request('GET', s.url + path, { headers: jfHeaders(s.token) });
}

function jfCard(cfg, s, it, kind) {
  var isEp = it.Type === 'Episode';
  var title = isEp ? it.SeriesName : it.Name;
  var detail;
  var ud = it.UserData || {};
  var progress = null;
  if (kind === 'continue' && it.RunTimeTicks && ud.PlaybackPositionTicks) {
    progress = Math.min(100, Math.round(ud.PlaybackPositionTicks / it.RunTimeTicks * 100));
    var left = (it.RunTimeTicks - ud.PlaybackPositionTicks) / 1e7;
    detail = (isEp ? 'S' + (it.ParentIndexNumber || '?') + ' · E' + (it.IndexNumber || '?') + ' · ' : '') + mins(left) + ' left';
  } else if (kind === 'nextup') {
    detail = 'Next up · S' + (it.ParentIndexNumber || '?') + ' · E' + (it.IndexNumber || '?');
  } else {
    detail = isEp ? 'New episode · S' + (it.ParentIndexNumber || '?') + ' · E' + (it.IndexNumber || '?') : (it.ProductionYear ? 'Film · ' + it.ProductionYear : 'Film');
  }
  // 16:9 artwork: episode/film thumb or backdrop, falling back to the series' backdrop.
  var imgId = it.Id, imgType = 'Thumb';
  if (it.ImageTags && it.ImageTags.Thumb) { imgType = 'Thumb'; }
  else if (isEp && it.ImageTags && it.ImageTags.Primary) { imgType = 'Primary'; }
  else if (it.BackdropImageTags && it.BackdropImageTags.length) { imgType = 'Backdrop'; }
  else if (isEp && it.SeriesId) { imgId = it.SeriesId; imgType = 'Backdrop'; }
  else { imgType = 'Primary'; }
  return {
    key: 'jf:' + it.Id, source: 'Moonfin · Jellyfin', title: title || it.Name, detail: detail, progress: progress,
    app: 'org.moonfin.webos', params: { itemId: it.Id },
    ts: kind === 'added' ? ts(it.DateCreated) : ts(ud.LastPlayedDate),
    _img: s.url + '/Items/' + imgId + '/Images/' + imgType + '?maxWidth=480&quality=80',
    _imgHeaders: jfHeaders(s.token)
  };
}

function jellyfin(cfg) {
  var fields = '&Fields=DateCreated,UserData&EnableImageTypes=Primary,Backdrop,Thumb&ImageTypeLimit=1';
  function fetchAll(s) {
    return Promise.all([
      jfGet(cfg, s, '/Users/' + s.userId + '/Items/Resume?Limit=' + PER_SERVER + '&MediaTypes=Video' + fields),
      jfGet(cfg, s, '/Shows/NextUp?UserId=' + s.userId + '&Limit=' + PER_SERVER + fields),
      jfGet(cfg, s, '/Users/' + s.userId + '/Items/Latest?Limit=' + PER_SERVER + '&IncludeItemTypes=Movie,Episode&GroupItems=true' + fields)
    ]).then(function (r) {
      var resume = (r[0].Items || []).map(function (it) { return jfCard(cfg, s, it, 'continue'); });
      var seen = {};
      resume.forEach(function (c) { seen[c.title] = true; });
      var next = (r[1].Items || []).filter(function (it) { return !seen[it.SeriesName]; })
        .map(function (it) { return jfCard(cfg, s, it, 'nextup'); });
      var latest = (r[2] || []).map(function (it) { return jfCard(cfg, s, it, 'added'); });
      return { continue: resume.concat(next), added: latest };
    });
  }
  return jfSession(cfg).then(fetchAll).catch(function (e) {
    if (/HTTP 401/.test(e.message)) return jfSession(cfg, true).then(fetchAll); // session expired: sign in again
    throw e;
  });
}

// ---------- Audiobookshelf (API token) ----------
function absGet(cfg, path) {
  return request('GET', base(cfg.url) + path, { headers: { Authorization: 'Bearer ' + cfg.token } });
}

function audiobookshelf(cfg) {
  var auth = { Authorization: 'Bearer ' + cfg.token };
  function card(item, kind, prog) {
    var md = (item.media && item.media.metadata) || {};
    var isPodcast = item.mediaType === 'podcast';
    var detail;
    if (kind === 'continue' && prog) {
      var left = prog.duration && prog.currentTime ? prog.duration - prog.currentTime : 0;
      detail = (md.authorName || md.author || (isPodcast ? 'Podcast' : 'Audiobook')) + (left > 0 ? ' · ' + mins(left) + ' left' : '');
    } else {
      detail = (isPodcast ? 'Podcast' : 'Audiobook') + (md.authorName ? ' · ' + md.authorName : '');
    }
    return {
      key: 'abs:' + item.id, source: 'Tonalo · ' + (isPodcast ? 'Podcast' : 'Audiobook'), title: md.title || 'Untitled',
      detail: detail, progress: prog && prog.progress != null ? Math.round(prog.progress * 100) : null,
      app: 'tonalo', params: { abs: item.id }, square: true,
      ts: kind === 'continue' ? (prog ? prog.lastUpdate || 0 : 0) : (item.addedAt || 0),
      _img: base(cfg.url) + '/api/items/' + item.id + '/cover?width=400', _imgHeaders: auth
    };
  }
  return Promise.all([absGet(cfg, '/api/me'), absGet(cfg, '/api/me/items-in-progress'), absGet(cfg, '/api/libraries')]).then(function (r) {
    var progressById = {};
    (r[0].mediaProgress || []).forEach(function (p) { if (!p.episodeId) progressById[p.libraryItemId] = p; });
    var cont = (r[1].libraryItems || []).slice(0, PER_SERVER).map(function (it) { return card(it, 'continue', progressById[it.id]); });
    var libs = (r[2].libraries || []);
    return Promise.all(libs.map(function (lib) {
      return absGet(cfg, '/api/libraries/' + lib.id + '/items?sort=addedAt&desc=1&limit=' + PER_SERVER).then(function (x) { return x.results || []; }, function () { return []; });
    })).then(function (lists) {
      var added = [].concat.apply([], lists).map(function (it) { return card(it, 'added'); });
      return { continue: cont, added: added };
    });
  });
}

// ---------- Navidrome (Subsonic API, salted token auth) ----------
function ndUrl(cfg, method, extra) {
  var salt = crypto.randomBytes(6).toString('hex');
  var token = crypto.createHash('md5').update(cfg.password + salt).digest('hex');
  return base(cfg.url) + '/rest/' + method + '?u=' + encodeURIComponent(cfg.username) + '&t=' + token + '&s=' + salt +
    '&v=1.16.1&c=' + CLIENT + '&f=json' + (extra || '');
}

function navidrome(cfg) {
  function list(type) {
    return request('GET', ndUrl(cfg, 'getAlbumList2', '&type=' + type + '&size=' + PER_SERVER)).then(function (r) {
      var sr = r['subsonic-response'] || {};
      if (sr.status !== 'ok') throw new Error((sr.error && sr.error.message) || 'Navidrome error');
      return (sr.albumList2 && sr.albumList2.album) || [];
    });
  }
  function card(a, kind) {
    return {
      key: 'nd:' + a.id, source: 'Tonalo · Music', title: a.name, detail: (a.artist || 'Album') + (a.year ? ' · ' + a.year : ''),
      progress: null, app: 'tonalo', params: { album: a.id }, square: true,
      ts: kind === 'continue' ? ts(a.played) : ts(a.created),
      _img: a.coverArt ? ndUrl(cfg, 'getCoverArt', '&id=' + encodeURIComponent(a.coverArt) + '&size=400') : null
    };
  }
  return Promise.all([list('recent'), list('newest')]).then(function (r) {
    return { continue: r[0].map(function (a) { return card(a, 'continue'); }), added: r[1].map(function (a) { return card(a, 'added'); }) };
  });
}

// ---------- Shelves ----------
var SOURCES = { jellyfin: jellyfin, audiobookshelf: audiobookshelf, navidrome: navidrome };
var cache = null, cacheAt = 0, pending = null;
var CACHE_MS = 2 * 60 * 1000;

// Music can flood a shelf (e.g. a library rescan makes every album "new"), so cap albums per shelf.
var MUSIC_CAP = { continue: 4, added: 3 };

function mix(lists, shelf) {
  var all = [].concat.apply([], lists);
  var seen = {}, music = 0;
  return all.filter(function (c) { if (seen[c.key]) return false; seen[c.key] = true; return true; })
    .sort(function (a, b) { return b.ts - a.ts; })
    .filter(function (c) { return c.key.indexOf('nd:') !== 0 || ++music <= MUSIC_CAP[shelf]; })
    .slice(0, SHELF_MAX);
}

function attachImages(cards) {
  return Promise.all(cards.map(function (c) {
    var url = c._img, headers = c._imgHeaders;
    delete c._img; delete c._imgHeaders;
    return url ? image(url, headers).then(function (d) { c.image = d; return c; }) : Promise.resolve(c);
  }));
}

function buildShelves() {
  var servers = readJson(SERVERS_FILE) || {};
  var names = Object.keys(SOURCES).filter(function (n) { return servers[n] && servers[n].url; });
  var errors = {};
  return Promise.all(names.map(function (n) {
    return SOURCES[n](servers[n]).catch(function (e) {
      errors[n] = e.message;
      log(n + ': ' + e.message);
      return { continue: [], added: [] };
    });
  })).then(function (results) {
    var cont = mix(results.map(function (r) { return r.continue; }), 'continue');
    var added = mix(results.map(function (r) { return r.added; }), 'added');
    return Promise.all([attachImages(cont), attachImages(added)]).then(function (x) {
      return { continue: x[0], added: x[1], servers: names, errors: errors, updated: Date.now() };
    });
  });
}

function getShelves(force) {
  if (!force && cache && Date.now() - cacheAt < CACHE_MS) return Promise.resolve(cache);
  if (pending) return pending;
  pending = buildShelves().then(function (s) { cache = s; cacheAt = Date.now(); pending = null; return s; },
    function (e) { pending = null; throw e; });
  return pending;
}

// ---------- Server status (Phase 7.7): a light, read-only check of each server ----------
// Jellyfin and Audiobookshelf have public JSON endpoints; Navidrome's ping is authenticated, so it
// also catches a changed password. Results are reachable / not plus since when (in memory only).
var PINGS = {
  jellyfin: function (cfg) { return request('GET', base(cfg.url) + '/System/Info/Public', { timeout: 6000 }); },
  audiobookshelf: function (cfg) { return request('GET', base(cfg.url) + '/ping', { timeout: 6000 }); },
  navidrome: function (cfg) {
    return request('GET', ndUrl(cfg, 'ping'), { timeout: 6000 }).then(function (r) {
      var sr = r['subsonic-response'] || {};
      if (sr.status !== 'ok') throw new Error((sr.error && sr.error.message) || 'Navidrome error');
    });
  }
};
var status = {}, statusAt = 0, statusPending = null;
var STATUS_CACHE_MS = 60 * 1000;

function checkServers(force) {
  if (!force && statusAt && Date.now() - statusAt < STATUS_CACHE_MS) return Promise.resolve(status);
  if (statusPending) return statusPending;
  var servers = readJson(SERVERS_FILE) || {};
  var names = Object.keys(PINGS).filter(function (n) { return servers[n] && servers[n].url; });
  statusPending = Promise.all(names.map(function (n) {
    return PINGS[n](servers[n]).then(function () { return null; }, function (e) { return e.message; });
  })).then(function (errs) {
    var now = Date.now(), next = {};
    names.forEach(function (n, i) {
      var up = !errs[i], before = status[n];
      next[n] = { up: up, since: before && before.up === up ? before.since : now, error: errs[i] || null };
      if (!before || before.up !== up) log('status: ' + n + (up ? ' reachable' : ' unreachable (' + errs[i] + ')'));
    });
    status = next; statusAt = now; statusPending = null;
    return status;
  }, function (e) { statusPending = null; throw e; });
  return statusPending;
}

module.exports = {
  setLogger: function (fn) { log = fn; },
  getShelves: getShelves,
  checkServers: checkServers,
  configured: function () { var s = readJson(SERVERS_FILE); return !!s; }
};
