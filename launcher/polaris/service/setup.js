/* Phone setup for media servers (Phase 7.8).
   Settings → Servers → "Set up with your phone" shows a QR code for http://<TV>:8730/s/<code>.
   The phone gets a small form, served from here, to paste addresses, passwords and tokens
   (much easier than typing a token on a remote). Saved through media.saveServer, which tests
   each server and keeps the details root-only on the TV.
   Limits: the web server only runs while the QR code is showing (at most 10 min), the link has
   a random 128-bit code, it closes after 30 wrong requests, and stored passwords are never sent
   to the phone. It's plain HTTP on your home network, so only use it on a network you trust.
   Never log the code, URLs or anything typed into the form. */
'use strict';

var http = require('http');
var os = require('os');
var crypto = require('crypto');
var querystring = require('querystring');
var media = require('./media.js');

var PORT = 8730;
var OPEN_MS = 10 * 60 * 1000;
var MAX_BAD = 30;
var MAX_BODY = 16 * 1024;
var NAMES = { jellyfin: 'Jellyfin', navidrome: 'Navidrome', audiobookshelf: 'Audiobookshelf' };

var log = function () {};
var pairing = null; // { code, server, expires, timer, bad, saved: [], errors: {} }

function lanAddress() {
  var ifs = os.networkInterfaces(), best = null;
  Object.keys(ifs).forEach(function (name) {
    (ifs[name] || []).forEach(function (a) {
      if (a.family !== 'IPv4' || a.internal) return;
      if (!best || /^(eth|wlan)/.test(name)) best = a.address;
    });
  });
  return best;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

var CSS = 'body{margin:0;font:16px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#090B1D;color:#EAEAF2}' +
  'main{max-width:520px;margin:0 auto;padding:20px 16px 40px}h1{font-size:24px;margin:8px 0 4px}p{color:#A9AECB;margin:0 0 16px}' +
  'fieldset{border:1px solid #2E3352;border-radius:14px;margin:0 0 16px;padding:12px 14px 14px;background:#141730}' +
  'legend{padding:0 6px;font-weight:600}label{display:block;font-size:14px;color:#A9AECB;margin:10px 0 4px}' +
  'input{box-sizing:border-box;width:100%;padding:12px;border-radius:10px;border:1px solid #3A4066;background:#0D1024;color:#EAEAF2;font-size:16px}' +
  '.note{font-size:13px;color:#8389A8;margin-top:6px}button{width:100%;padding:14px;border:0;border-radius:24px;background:#59C3C3;color:#090B1D;font-size:17px;font-weight:600}' +
  '.ok{color:#59C3C3}.bad{color:#F2C078}li{margin:6px 0}a{color:#8B7CF6}';

function page(title, body) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="referrer" content="no-referrer"><title>' + esc(title) + '</title><style>' + CSS + '</style></head><body><main>' + body + '</main></body></html>';
}

function formPage() {
  var cur = media.serverSummary();
  function section(n) {
    var c = cur[n] || {}, f = media.SERVER_FIELDS[n], secretLabel = f.secret === 'token' ? 'API token' : 'Password';
    var h = '<fieldset><legend>' + NAMES[n] + (c.url ? ' · set up' : '') + '</legend>' +
      '<label for="' + n + '-url">Address</label><input id="' + n + '-url" name="' + n + '.url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://' + n + '.example.com" value="' + esc(c.url) + '">';
    if (f.user) h += '<label for="' + n + '-user">User name</label><input id="' + n + '-user" name="' + n + '.' + f.user + '" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" value="' + esc(c.username) + '">';
    h += '<label for="' + n + '-secret">' + secretLabel + '</label><input id="' + n + '-secret" name="' + n + '.' + f.secret + '" type="password" autocomplete="off" placeholder="' + (c.hasSecret ? 'Leave empty to keep the saved one' : '') + '">';
    if (n === 'audiobookshelf') h += '<div class="note">Audiobookshelf → Settings → Users → your user → API token (or Settings → API Keys).</div>';
    return h + '</fieldset>';
  }
  return page('Polaris · Servers',
    '<h1>Polaris · Servers</h1><p>Fill in the servers you use and leave the rest empty. Each one is tested before it’s saved on the TV. ' +
    'Changing an address needs its password or token again.</p>' +
    '<form method="post" autocomplete="off">' + section('jellyfin') + section('navidrome') + section('audiobookshelf') +
    '<button type="submit">Test and save</button></form>');
}

function handleSave(body, res) {
  var form = querystring.parse(body), jobs = [];
  Object.keys(NAMES).forEach(function (n) {
    var f = media.SERVER_FIELDS[n], input = {
      url: form[n + '.url'] || '', username: f.user ? form[n + '.' + f.user] || '' : undefined
    };
    input[f.secret] = form[n + '.' + f.secret] || '';
    var cur = media.serverSummary()[n];
    var touched = input.url.trim() && (!cur || input[f.secret] || input.url.trim().replace(/\/+$/, '') !== cur.url ||
      (f.user && input.username.trim() !== cur.username));
    if (!touched) return; // empty, or unchanged
    jobs.push(media.saveServer(n, input).then(function () { return { n: n, ok: true }; }, function (e) { return { n: n, ok: false, msg: e.message }; }));
  });
  Promise.all(jobs).then(function (results) {
    var list = results.map(function (r) {
      if (r.ok && pairing && pairing.saved.indexOf(r.n) < 0) pairing.saved.push(r.n);
      if (pairing) { if (r.ok) delete pairing.errors[r.n]; else pairing.errors[r.n] = r.msg; }
      return '<li class="' + (r.ok ? 'ok' : 'bad') + '">' + NAMES[r.n] + ': ' + (r.ok ? 'connected and saved ✓' : esc(r.msg)) + '</li>';
    });
    var allOk = results.length && results.every(function (r) { return r.ok; });
    send(res, 200, page('Polaris · Saved',
      '<h1>' + (!results.length ? 'Nothing to save' : allOk ? 'All set' : 'Almost there') + '</h1>' +
      (results.length ? '<ul>' + list.join('') + '</ul>' : '<p>No server details were changed.</p>') +
      (allOk ? '<p>You can close this page. Polaris on the TV has the new details.</p>' : '<p><a href="">Back to the form</a></p>')));
    if (allOk) setTimeout(function () { stop('saved'); }, 2000);
  });
}

function send(res, code, html) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  res.end(html);
}

function onRequest(req, res) {
  if (!pairing) { res.writeHead(404); res.end(); return; }
  var path = (req.url || '').split('?')[0];
  if (path !== '/s/' + pairing.code) {
    if (path !== '/favicon.ico' && ++pairing.bad >= MAX_BAD) { log('setup: too many wrong requests, closing'); stop('locked'); }
    res.writeHead(404); res.end(); return;
  }
  if (req.method === 'GET') { send(res, 200, formPage()); return; }
  if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
  var size = 0, chunks = [];
  req.on('data', function (c) { size += c.length; if (size > MAX_BODY) { req.destroy(); return; } chunks.push(c); });
  req.on('end', function () { if (size <= MAX_BODY) handleSave(Buffer.concat(chunks).toString('utf8'), res); });
}

function start() {
  var ip = lanAddress();
  if (!ip) return Promise.reject(new Error('The TV isn’t on a network'));
  if (pairing) { // already open: extend it
    clearTimeout(pairing.timer);
    pairing.expires = Date.now() + OPEN_MS;
    pairing.timer = setTimeout(function () { stop('expired'); }, OPEN_MS);
    return Promise.resolve(info());
  }
  return new Promise(function (resolve, reject) {
    var server = http.createServer(onRequest);
    server.on('error', function (e) { pairing = null; reject(new Error('Couldn’t open the setup page (' + e.code + ')')); });
    server.listen(PORT, '0.0.0.0', function () {
      pairing = { code: crypto.randomBytes(16).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
        server: server, ip: ip, expires: Date.now() + OPEN_MS, bad: 0, saved: [], errors: {}, closed: null };
      pairing.timer = setTimeout(function () { stop('expired'); }, OPEN_MS);
      log('setup: phone page open');
      resolve(info());
    });
  });
}

var lastClosed = null; // why the last pairing ended, and what it saved, for the TV to show
function stop(reason) {
  if (!pairing) return;
  clearTimeout(pairing.timer);
  try { pairing.server.close(); } catch (e) { /* already closed */ }
  lastClosed = { reason: reason || 'stopped', saved: pairing.saved.slice(), errors: pairing.errors };
  pairing = null;
  log('setup: phone page closed (' + (reason || 'stopped') + ')');
}

function info() {
  if (!pairing) return { open: false, closed: lastClosed };
  return { open: true, url: 'http://' + pairing.ip + ':' + PORT + '/s/' + pairing.code, expires: pairing.expires,
    saved: pairing.saved.slice(), errors: pairing.errors };
}

module.exports = {
  setLogger: function (fn) { log = fn; },
  start: start,
  stop: stop,
  info: info
};
