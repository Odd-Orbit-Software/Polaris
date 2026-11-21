/* Home screen: clock, Continue / Just added cards, Apps and Inputs rows. */
(function (global) {
  'use strict';

  var Catalog = global.Catalog, Store = global.Store, Platform = global.Platform;

  // Until servers are connected there is no real data. `?demo=1` shows the design's placeholder
  // cards so the layout can be checked; `?demo=2` a long row (sideways scrolling).
  var demoMatch = /[?&]demo=(\d)\b/.exec(global.location.search);
  var demo = !!demoMatch;
  var DEMO = {
    continue: [
      { source: 'Moonfin · Jellyfin', art: '[Episode still]', title: '[Show title]', detail: '[Season · Episode] · [min] left', progress: 62, app: 'org.moonfin.webos' },
      { source: 'Tonalo · Audiobook', art: '[Book cover]', title: '[Book title]', detail: '[Chapter] · [h m] left', progress: 35, app: 'tonalo' },
      { source: 'Tonalo · Music', art: '[Album art]', title: '[Album title]', detail: '[Artist] · last played [when]', progress: 48, app: 'tonalo' }
    ],
    added: [
      { source: 'Moonfin · Jellyfin', art: '[Poster]', title: '[Film title]', detail: 'Film · added [when]', app: 'org.moonfin.webos' },
      { source: 'Tonalo · Navidrome', art: '[Album art]', title: '[Album title]', detail: 'Album · [Artist]', app: 'tonalo' },
      { source: 'Tonalo · Audiobook', art: '[Book cover]', title: '[Book title]', detail: 'Audiobook · [Author]', app: 'tonalo' }
    ]
  };
  if (demoMatch && demoMatch[1] === '2') {
    ['continue', 'added'].forEach(function (m) {
      var base = DEMO[m], many = [];
      for (var i = 0; i < 10; i++) many.push(Object.assign({}, base[i % base.length], { key: m + i, title: base[i % base.length].title + ' ' + (i + 1) }));
      DEMO[m] = many;
    });
  }

  var SERVER_NAMES = { jellyfin: 'Jellyfin', navidrome: 'Navidrome', audiobookshelf: 'Audiobookshelf' };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function timeText(d) {
    if (Store.get('clock24') !== false) return pad(d.getHours()) + ':' + pad(d.getMinutes());
    var h = d.getHours() % 12 || 12;
    return h + ':' + pad(d.getMinutes()) + (d.getHours() < 12 ? ' am' : ' pm');
  }
  function dateText(d) { return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function greeting(d) {
    var special = global.Seasons && global.Seasons.greeting(); // birthday, Christmas Day…
    if (special) return special;
    var h = d.getHours();
    return h < 5 ? 'Welcome back' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function appName(id) {
    var app = Catalog.find(id);
    if (app) return app.name;
    var inputs = Catalog.inputs();
    for (var i = 0; i < inputs.length; i++) if (inputs[i].id === id) return inputs[i].name;
    return id;
  }

  // Apps take 2–5 s to appear on webOS: confirm the press straight away so it isn't repeated.
  var launching = null;
  // Settings → Servers → Open Jellyfin items in: Moonfin (default) or the official Jellyfin app.
  // Settings → Servers → Open audiobooks in: Vox Folio (default; opens straight to the book via
  // params.abs) or Tonalo. Podcasts and music stay with Tonalo.
  var MOONFIN = 'org.moonfin.webos', JELLYFIN_APP = 'org.jellyfin.webos', VOX_FOLIO = 'software.oddorbit.voxfolio';
  function useVoxFolio(it) { return it.media === 'audiobook' && Store.get('audiobookApp') !== 'tonalo'; }
  function cardApp(it) {
    if (it.app === MOONFIN && Store.get('jellyfinApp') === 'jellyfin') return JELLYFIN_APP;
    if (useVoxFolio(it)) return VOX_FOLIO;
    return it.app;
  }
  function cardSource(it) {
    if (it.app === MOONFIN && Store.get('jellyfinApp') === 'jellyfin') return String(it.source || '').replace(/^Moonfin · /, '');
    if (useVoxFolio(it)) return 'Vox Folio · Audiobook';
    return it.source;
  }

  function launch(id, params) {
    if (launching === id) return;
    launching = id;
    setTimeout(function () { if (launching === id) launching = null; }, 4000);
    Catalog.recordLaunch(id); // smart app order
    global.Polaris.toast((Platform.isWebOS ? 'Opening ' : 'Would open ') + appName(id) + (Platform.isWebOS ? '…' : ''));
    Platform.launchApp(id, params).catch(function (err) {
      launching = null;
      global.Polaris.toast('Couldn’t open ' + appName(id) + '. Try again, or open it from the LG home.');
      console.error(err);
    });
  }

  // ---------- Clock ----------
  var clockTimer = null;
  function tickClock() {
    clearTimeout(clockTimer);
    var d = new Date();
    document.getElementById('home-time').textContent = timeText(d);
    document.getElementById('home-date').textContent = dateText(d);
    document.getElementById('idle-time').textContent = timeText(d);
    document.getElementById('idle-date').textContent = dateText(d);
    document.getElementById('splash-greeting').textContent = greeting(d);
    clockTimer = setTimeout(tickClock, (60 - d.getSeconds()) * 1000 + 50);
  }

  // A blurred, darkened copy of a cover, drawn once into a small canvas (cheap to show every frame).
  function blurredCover(src) {
    var c = document.createElement('canvas');
    c.className = 'cover-bg';
    c.width = 160; c.height = 90;
    var img = new Image();
    img.onload = function () {
      var ctx = c.getContext('2d');
      var hasFilter = typeof ctx.filter === 'string';
      var w = c.width * 1.15, h = w * img.naturalHeight / (img.naturalWidth || 1);
      if (hasFilter) ctx.filter = 'blur(7px)';
      ctx.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
      ctx.filter = 'none';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'; // brightness 0.45
      ctx.fillRect(0, 0, c.width, c.height);
    };
    img.src = src;
    return c;
  }

  // ---------- Shelves (Continue / Just added) from the helper service ----------
  var shelves = null;          // null = still loading; { continue, added, servers, errors }
  var shelvesAt = 0, shelvesTimer = null;
  var SHELF_REFRESH_MS = 10 * 60 * 1000;
  var shelfListeners = [];

  function loadShelves(force) {
    if (!Platform.isWebOS || demo) { notifyShelves(); return Promise.resolve(); }
    clearTimeout(shelvesTimer);
    shelvesTimer = setTimeout(function () { if (!document.hidden) loadShelves(true); }, SHELF_REFRESH_MS);
    return Platform.service('getShelves', { force: !!force }).then(function (res) {
      shelves = res; shelvesAt = Date.now();
      renderCards();
      if (global.OrbiReacts) global.OrbiReacts.shelvesLoaded(res);
      if (global.ServerStatus && res.errors && Object.keys(res.errors).length) global.ServerStatus.recheck();
    }).catch(function (e) {
      console.warn('Shelves unavailable:', e.message);
      if (!shelves) { shelves = { continue: [], added: [], servers: ['service'], errors: { service: e.message } }; renderCards(); }
    }).then(notifyShelves);
  }
  function notifyShelves() { var fns = shelfListeners; shelfListeners = []; fns.forEach(function (fn) { fn(); }); }

  function failedServers() {
    if (!shelves || !shelves.errors) return [];
    return Object.keys(shelves.errors).filter(function (k) { return k !== 'service'; });
  }

  // What the card row says when it has no cards, and what OK does there.
  function emptyState(mode) {
    if (!demo && Platform.isWebOS && !shelves) return { loading: true };
    if (shelves && shelves.errors && shelves.errors.service) {
      return { title: 'Polaris’s helper isn’t responding', body: 'Press OK to try again.', action: 'retry' };
    }
    if (!shelves || !shelves.servers || !shelves.servers.length) {
      return { title: 'Connect your servers', body: 'Press OK to add Jellyfin, Navidrome or Audiobookshelf, on the TV or with your phone.', action: 'servers' };
    }
    if (failedServers().length >= shelves.servers.length) {
      return { title: 'Can’t reach your servers', body: 'Check they’re on, then press OK to try again.', action: 'retry' };
    }
    return mode === 'continue'
      ? { title: 'Nothing to continue', body: 'Start something in Moonfin or Tonalo and it’ll show up here.', action: null }
      : { title: 'Nothing new yet', body: 'New films, episodes, albums and books will show up here.', action: null };
  }

  // A quiet note when some (not all) servers are unreachable.
  function renderStatus() {
    var status = document.getElementById('shelf-status');
    var failed = failedServers();
    var all = shelves && shelves.servers ? shelves.servers.length : 0;
    if (!failed.length || failed.length >= all) { status.textContent = ''; status.classList.remove('is-shown'); return; }
    var names = failed.map(function (k) { return SERVER_NAMES[k] || k; });
    status.textContent = names.join(' and ') + (names.length > 1 ? ' aren’t' : ' isn’t') + ' responding · showing your other servers';
    status.classList.add('is-shown');
  }

  // ---------- Cards ----------
  function renderCards() {
    document.getElementById('continue-row').style.display = Store.get('showContinue') === false ? 'none' : '';
    var mode = Store.get('mode') === 'added' ? 'added' : 'continue';
    var row = document.getElementById('row-cards');
    var cur = global.Nav.current();
    var hadFocus = !!(cur && row.contains(cur));
    var focusedKey = hadFocus ? cur.getAttribute('data-key') : null;
    var focusedIndex = hadFocus ? Array.prototype.indexOf.call(row.children, cur) : -1;
    row.textContent = '';
    row.style.transform = '';
    row.__shift = 0;
    ['continue', 'added'].forEach(function (m) {
      var tab = document.getElementById(m === 'continue' ? 'tab-continue' : 'tab-added');
      tab.classList.toggle('is-selected', m === mode);
      tab.setAttribute('aria-selected', m === mode ? 'true' : 'false');
    });
    renderStatus();

    var items = demo ? DEMO[mode] : ((shelves && shelves[mode]) || []);
    var focusTarget = null;
    if (!items.length) {
      var state = emptyState(mode);
      // Always focusable, so Up/Down through this row behaves the same with or without cards.
      var panel = el('button', 'cards-empty focusable' + (state.loading ? ' is-loading' : ''));
      panel.type = 'button';
      panel.setAttribute('data-group', 'cards');
      panel.setAttribute('data-key', 'cards-empty');
      if (state.loading) {
        panel.setAttribute('aria-label', 'Loading your shows');
        for (var s = 0; s < 3; s++) {
          var sk = el('span', 'skeleton-card');
          sk.appendChild(el('span', 'skeleton-art'));
          sk.appendChild(el('span', 'skeleton-line'));
          sk.appendChild(el('span', 'skeleton-line short'));
          panel.appendChild(sk);
        }
      } else {
        var text = el('span', 'cards-empty-text');
        text.appendChild(el('strong', null, state.title));
        text.appendChild(el('span', null, state.body));
        panel.appendChild(text);
        if (state.action === 'retry') {
          panel.addEventListener('click', function () { global.Polaris.toast('Checking your servers…'); loadShelves(true); });
        }
        if (state.action === 'servers') {
          panel.addEventListener('click', function () { global.Polaris.show('settings', { tab: 'servers' }); });
        }
      }
      row.appendChild(panel);
      if (hadFocus) focusTarget = panel;
    } else {
      items.forEach(function (it, i) {
        var card = el('button', 'card focusable');
        card.type = 'button';
        card.setAttribute('data-group', 'cards');
        card.setAttribute('data-key', 'card:' + (it.key || i));
        card.setAttribute('aria-label', it.title + ', ' + it.detail + ', ' + cardSource(it) + (typeof it.progress === 'number' ? ', ' + it.progress + '% watched' : ''));
        var art = el('div', 'card-art' + (it.square ? ' is-square' : ''), it.image ? null : (it.art || ''));
        if (it.image) {
          if (it.square) art.appendChild(blurredCover(it.image));
          var img = el('img', it.square ? 'cover-fg' : null); img.alt = ''; img.src = it.image; art.appendChild(img);
        }
        art.appendChild(el('span', 'card-source', cardSource(it)));
        if (typeof it.progress === 'number') {
          var bar = el('div', 'card-progress'), fill = el('span');
          fill.style.width = it.progress + '%';
          bar.appendChild(fill); art.appendChild(bar);
        }
        card.appendChild(art);
        var title = el('span', 'card-title');
        title.appendChild(el('span', null, it.title));
        card.appendChild(title);
        card.appendChild(el('span', 'card-detail', it.detail));
        card.addEventListener('click', function () { launch(cardApp(it), it.params); });
        row.appendChild(card);
        if (focusedKey && card.getAttribute('data-key') === focusedKey) focusTarget = card;
      });
      // The focused card left the shelf (e.g. you finished it): stay at the same position.
      if (hadFocus && !focusTarget) focusTarget = row.children[Math.min(Math.max(focusedIndex, 0), row.children.length - 1)];
    }
    if (focusTarget) global.Nav.focus(focusTarget);
    updateArrows(row);
  }

  // ---------- Sideways scrolling: whole items, focused item kept within the safe margins ----------
  // Visible area: viewport minus its 26 px left padding, minus a right margin (96 px safe area on
  // full-width rows; 16 px on the card row, which already ends before the 4th card / Orbi).
  function visibleWidth(viewport) {
    return viewport.clientWidth - 26 - (viewport.classList.contains('row-viewport--cards') ? 16 : 96);
  }
  function contentWidth(track) {
    var last = track.lastElementChild;
    return last ? last.offsetLeft + last.offsetWidth : 0;
  }
  function stepOf(track) {
    var a = track.children[0], b = track.children[1];
    return a && b ? b.offsetLeft - a.offsetLeft : (a ? a.offsetWidth : 0);
  }
  function maxShift(track, step) {
    return Math.max(0, Math.ceil((contentWidth(track) - visibleWidth(track.parentNode)) / step) * step);
  }
  function applyShift(track, shift) {
    if (shift === (track.__shift || 0)) { updateArrows(track); return; }
    track.__shift = shift;
    track.style.transform = shift ? 'translateX(' + (-shift) + 'px)' : '';
    updateArrows(track);
  }

  // "More this way" chevrons, outside the scrolling area. Not D-pad focusable; the Magic Remote
  // pointer can click them to step the row.
  var CHEVRON = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5 L16 12 L9 19"></path></svg>';
  function arrowsFor(viewport) {
    if (viewport.__arrows) return viewport.__arrows;
    var row = viewport.parentNode, track = viewport.firstElementChild;
    var make = function (side) {
      var a = el('span', 'row-arrow row-arrow--' + side);
      a.setAttribute('aria-hidden', 'true');
      a.innerHTML = CHEVRON;
      a.addEventListener('click', function () { stepRow(track, side === 'left' ? -1 : 1); });
      row.appendChild(a);
      return a;
    };
    viewport.__arrows = { left: make('left'), right: make('right') };
    return viewport.__arrows;
  }

  function updateArrows(track) {
    var viewport = track.parentNode;
    var arrows = arrowsFor(viewport);
    var first = track.querySelector('.card, .app-tile, .input-pill');
    var isCards = viewport.classList.contains('row-viewport--cards');
    var centre = viewport.offsetTop + 26 + (first ? (isCards ? 122 : first.offsetHeight / 2) : 60) - 20;
    arrows.left.style.top = arrows.right.style.top = centre + 'px';
    // Card row: in the gap before Orbi. Apps row: inside the right safe margin.
    arrows.right.style.left = (isCards ? viewport.offsetWidth - 26 + 8 : 1920 - 96 - 96 - 24) + 'px';
    var shift = track.__shift || 0;
    var more = first ? contentWidth(track) - shift - visibleWidth(viewport) : 0;
    arrows.left.classList.toggle('is-shown', !!first && shift > 0);
    arrows.right.classList.toggle('is-shown', more > 4);
  }

  // Pointer / wheel: step the row one item without moving focus.
  function stepRow(track, dir) {
    var step = stepOf(track);
    if (!step) return;
    applyShift(track, Math.max(0, Math.min((track.__shift || 0) + dir * step, maxShift(track, step))));
  }

  function scrollIntoView(item) {
    var track = item.parentNode;
    if (!track || !track.classList || !track.classList.contains('row-track')) return;
    var visible = visibleWidth(track.parentNode);
    var shift = track.__shift || 0;
    var left = item.offsetLeft, right = left + item.offsetWidth;
    var step = stepOf(track) || item.offsetWidth;
    if (left - shift < 0) shift = Math.floor(left / step) * step;
    else if (right - shift > visible) shift = Math.ceil((right - visible) / step) * step;
    applyShift(track, Math.max(0, Math.min(shift, maxShift(track, step))));
  }

  function setMode(mode) {
    if (Store.get('mode') === mode) return;
    Store.set('mode', mode);
    global.Nav.forget('cards');
    renderCards();
  }

  // Tabs switch when they get focus (LG / Google TV convention), after a short pause so passing
  // over a tab doesn't flicker the row.
  // Long titles on the focused card glide to show the rest (unfocused ones keep their ellipsis).
  var marqueeEl = null;
  function updateMarquee(focused) {
    if (marqueeEl) { marqueeEl.classList.remove('is-marquee'); marqueeEl = null; }
    var t = focused.classList && focused.classList.contains('card') ? focused.querySelector('.card-title') : null;
    if (!t) return;
    var over = t.scrollWidth - t.clientWidth;
    if (over > 4) {
      t.style.setProperty('--marquee', (-over) + 'px');
      t.style.setProperty('--marquee-dur', Math.max(3, over / 40).toFixed(1) + 's');
      t.classList.add('is-marquee');
      marqueeEl = t;
    }
  }

  var tabTimer = null;
  function onFocusChange(focused) {
    scrollIntoView(focused);
    updateMarquee(focused);
    clearTimeout(tabTimer);
    var mode = focused.getAttribute && focused.getAttribute('data-mode');
    if (mode) tabTimer = setTimeout(function () { setMode(mode); }, 250);
  }

  // ---------- Apps ----------
  function badge(app) {
    var b = el('span', 'app-badge', app.mono);
    b.style.background = app.color;
    if (app.color === '#3A3F5C' || app.color === '#2A2F4A') b.style.color = '#EAEAF2';
    return b;
  }

  function appVisual(app) {
    if (!app.icon) return badge(app);
    var box = el('span', 'app-icon');
    if (app.iconBg) box.style.background = app.iconBg;
    var img = el('img');
    img.alt = '';
    img.onerror = function () { box.parentNode.replaceChild(badge(app), box); };
    img.src = app.icon;
    box.appendChild(img);
    return box;
  }

  function renderApps(shownIds) { // shownIds: draw exactly this order (while moving an app)
    var row = document.getElementById('row-apps');
    var cur = global.Nav.current();
    var focusedKey = cur && row.contains(cur) ? cur.getAttribute('data-key') : null;
    row.textContent = '';
    row.__shift = 0;
    row.style.transform = '';
    var pins = Catalog.pins();
    var apps = shownIds ? shownIds.map(Catalog.find).filter(Boolean) : Catalog.visibleApps();
    apps.forEach(function (app) {
      var tile = el('button', 'app-tile focusable');
      tile.type = 'button';
      tile.setAttribute('data-group', 'apps');
      tile.setAttribute('data-key', 'app:' + app.id);
      tile.setAttribute('aria-label', app.name); // still announced when names are hidden
      tile.appendChild(appVisual(app));
      tile.appendChild(el('span', 'app-label', app.name));
      if (smart() && pins[app.id] != null) tile.classList.add('is-pinned');
      tile.addEventListener('mousedown', function (e) { pointerDown(tile, e); });
      tile.addEventListener('mouseleave', pointerCancel);
      tile.addEventListener('click', function () {
        if (swallowClick) { swallowClick = false; return; } // the release after a pointer hold
        if (movingKey) { endMove(); return; }                 // pointer click places a lifted app
        launch(app.id, app.params);
      });
      row.appendChild(tile);
    });
    var edit = el('button', 'app-tile app-tile--edit focusable');
    edit.type = 'button';
    edit.setAttribute('data-group', 'apps');
    edit.setAttribute('data-key', 'show-hide');
    edit.setAttribute('aria-label', 'Show or hide apps');
    edit.innerHTML = '<span class="app-badge app-badge--edit" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"></path><circle cx="16" cy="7" r="2"></circle><circle cx="8" cy="17" r="2"></circle></svg></span>';
    edit.appendChild(el('span', 'app-label', 'Show / hide'));
    edit.addEventListener('click', function () { global.Polaris.show('settings', { tab: 'apps' }); });
    row.appendChild(edit);
    if (focusedKey) {
      var same = row.querySelector('[data-key="' + focusedKey + '"]');
      if (same) global.Nav.focus(same);
    }
    updateArrows(row);
  }

  // ---------- Inputs ----------
  var INPUT_ICON = '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8 H21 V14 L18 17 H6 L3 14 Z"></path><path d="M7 11 H17"></path></svg>';

  function portText(inp, last) { return inp.port + (inp.id === last ? ' · last used' : ''); }

  function renderInputs() {
    var row = document.getElementById('row-inputs');
    var cur = global.Nav.current();
    var focusedKey = cur && row.contains(cur) ? cur.getAttribute('data-key') : null;
    row.textContent = '';
    var last = Catalog.lastInputId();
    Catalog.inputs().forEach(function (inp) {
      var pill = el('button', 'input-pill focusable' + (inp.id === last ? ' is-last' : '') + (inputsOn[inp.n] ? ' is-on' : ''));
      pill.type = 'button';
      pill.setAttribute('data-group', 'inputs');
      pill.setAttribute('data-key', 'input:' + inp.id);
      pill.innerHTML = INPUT_ICON;
      var text = el('span');
      text.appendChild(el('span', 'input-name', inp.name));
      text.appendChild(el('span', 'input-port', portText(inp, last)));
      pill.appendChild(text);
      pill.appendChild(el('span', 'input-on', 'On'));
      pill.addEventListener('click', function () { openInput(inp.id); });
      row.appendChild(pill);
      if (focusedKey === 'input:' + inp.id) global.Nav.focus(pill);
    });
    row.__shift = 0;
    row.style.transform = '';
    updateArrows(row);
  }

  function openInput(id) {
    Store.set('lastInput', id);
    markLastInput(id); // update in place: rebuilding the row would lose remote focus
    launch(id);
  }

  // Inputs whose device is on and sending a picture (inputs.js): { '2': true, … }
  var inputsOn = {};
  function setInputsOn(map) {
    inputsOn = map || {};
    Catalog.inputs().forEach(function (inp) {
      var pill = document.querySelector('#row-inputs [data-key="input:' + inp.id + '"]');
      if (pill) pill.classList.toggle('is-on', !!inputsOn[inp.n]);
    });
  }

  function markLastInput(id) {
    Catalog.inputs().forEach(function (inp) {
      var pill = document.querySelector('#row-inputs [data-key="input:' + inp.id + '"]');
      if (!pill) return;
      pill.classList.toggle('is-last', inp.id === id);
      pill.querySelector('.input-port').textContent = portText(inp, id);
    });
  }

  // ---------- Reordering apps: hold OK on an app, Left/Right to move, OK to place ----------
  // Smart order: holding OK pins the app to its slot (it stops moving with use); Back unpins it.
  // Fixed order: the classic manual reorder, saved as the whole order.
  var movingKey = null;
  function smart() { return Store.get('appOrderMode') !== 'fixed'; }

  // Magic Remote pointer: OK arrives as a mouse click, not the OK key, so a hold is timed here.
  var POINTER_HOLD_MS = 700, pointerHold = null, swallowClick = false;
  function pointerDown(tile, e) {
    swallowClick = false;
    if (e.button !== 0 || movingKey) return;
    pointerCancel();
    pointerHold = setTimeout(function () {
      pointerHold = null;
      global.Nav.focus(tile);
      if (startMove(tile)) swallowClick = true;
    }, POINTER_HOLD_MS);
  }
  function pointerCancel() { clearTimeout(pointerHold); pointerHold = null; }
  // The click (if any) follows mouseup in the same task; clear the flag after it either way.
  document.addEventListener('mouseup', function () { pointerCancel(); setTimeout(function () { swallowClick = false; }, 0); });
  // The row as shown. Launches change scores without re-sorting the row, so pin by what's on screen.
  function visibleIds() {
    return Array.prototype.map.call(document.querySelectorAll('#row-apps .app-tile:not(.app-tile--edit)'),
      function (t) { return t.getAttribute('data-key').slice('app:'.length); });
  }
  function pinAt(id, slot) { var p = Object.assign({}, Catalog.pins()); p[id] = slot; Catalog.setPins(p); }
  function isAppTile(t) { return !!(t && t.classList && t.classList.contains('app-tile') && !t.classList.contains('app-tile--edit')); }
  function tileFor(key) { return key ? document.querySelector('#row-apps [data-key="' + key + '"]') : null; }

  function startMove(tile) {
    if (!isAppTile(tile) || movingKey) return false;
    movingKey = tile.getAttribute('data-key');
    var id = movingKey.slice('app:'.length);
    if (smart()) {
      // Holding OK alone locks it where it is. Every other app also keeps its place while moving,
      // so the row doesn't re-sort under the remote; it re-sorts next time Polaris opens.
      var shown = visibleIds(), p0 = Object.assign({}, Catalog.pins());
      p0[id] = shown.indexOf(id);
      Catalog.setPins(p0);
      tile.classList.add('is-pinned');
      global.Polaris.toast('Pinned · left and right to move · OK to place · Back to unpin');
    } else {
      global.Polaris.toast('Move with left and right · OK to place');
    }
    tile.classList.add('is-moving');
    return true;
  }

  function moveBy(dir) {
    if (!movingKey) return;
    var ids = visibleIds();
    var id = movingKey.slice('app:'.length);
    var i = ids.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    if (smart()) {
      // Take slot j; a pinned app already there swaps into our old slot, unpinned ones flow around.
      var p = Object.assign({}, Catalog.pins());
      if (p[ids[j]] != null) p[ids[j]] = i;
      p[id] = j;
      Catalog.setPins(p);
      ids.splice(i, 1); ids.splice(j, 0, id);
      renderApps(ids); // swap with the neighbour on screen; a full re-sort waits until Polaris reopens
    } else {
      ids.splice(i, 1); ids.splice(j, 0, id);
      Catalog.setOrder(ids);
      renderApps(); // keeps focus on the same tile (by key)
    }
    var tile = tileFor(movingKey);
    if (tile) { tile.classList.add('is-moving'); global.Nav.focus(tile); }
  }

  function endMove(unpin) {
    if (!movingKey) return false;
    var id = movingKey.slice('app:'.length);
    var tile = tileFor(movingKey);
    if (tile) tile.classList.remove('is-moving');
    movingKey = null;
    if (!smart()) { global.Polaris.toast('Order saved'); return true; }
    if (unpin) {
      var p = Object.assign({}, Catalog.pins()); delete p[id]; Catalog.setPins(p);
      if (tile) tile.classList.remove('is-pinned'); // it finds its usual place next time Polaris opens
      global.Polaris.toast('Unpinned · it will move with how often you use it');
    } else {
      global.Polaris.toast('Pinned here');
    }
    return true;
  }

  // ---------- Back: start of the row, then the first app (only then does Back-twice exit) ----------
  function backToStart() {
    var cur = global.Nav.current();
    if (!cur || !cur.isConnected) return false;
    var track = cur.parentNode;
    if (track && track.classList && track.classList.contains('row-track') && track.firstElementChild !== cur) {
      global.Nav.focus(track.firstElementChild);
      return true;
    }
    var firstApp = document.querySelector('#row-apps .app-tile');
    if (firstApp && cur !== firstApp) { global.Nav.focus(firstApp); return true; }
    return false;
  }

  // ---------- Tips from Orbi: one per start, until each has been shown once ----------
  var TIPS = [
    'Hold OK on an app to pin it in place. The rest sort themselves by use.',
    'Press Back to jump to the start of a row.',
    'Press Back twice to go to the LG home.',
    'The gear opens Settings: hide apps, the screensaver and more.'
  ];
  var tipTimer = null;
  function showTip() {
    if (Store.get('showTips') === false) return;
    var n = Store.get('tipsSeen') || 0;
    if (n >= TIPS.length) return;
    document.getElementById('orbi-tip-text').textContent = TIPS[n];
    Store.set('tipsSeen', n + 1);
    document.getElementById('screen-home').classList.add('tip-shown');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(hideTip, 12000);
  }
  function hideTip() { document.getElementById('screen-home').classList.remove('tip-shown'); }
  function applyTips() {
    document.getElementById('screen-home').classList.toggle('no-tips', Store.get('showTips') === false);
    if (Store.get('showTips') === false) hideTip();
  }

  function applyAppNames() {
    document.getElementById('screen-home').classList.toggle('no-app-names', Store.get('showAppNames') === false);
  }

  global.Home = {
    init: function () {
      tickClock();
      document.getElementById('tab-continue').addEventListener('click', function () { setMode('continue'); });
      document.getElementById('tab-added').addEventListener('click', function () { setMode('added'); });
      document.getElementById('btn-settings').addEventListener('click', function () { global.Polaris.show('settings', { tab: 'general' }); });
      applyAppNames();
      applyTips();
      global.Nav.onChange(onFocusChange);
      // Magic Remote wheel: scroll the row under the pointer.
      document.addEventListener('wheel', function (e) {
        var vp = e.target && e.target.closest ? e.target.closest('#screen-home .row-viewport') : null;
        if (!vp) return;
        var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (d) stepRow(vp.firstElementChild, d > 0 ? 1 : -1);
      }, { passive: true });
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && Date.now() - shelvesAt > 2 * 60 * 1000) loadShelves();
      });
      Store.onChange(function (key) {
        if (key === 'showContinue' || key === 'jellyfinApp' || key === 'audiobookApp') renderCards();
        if (key === 'showAppNames') applyAppNames();
        if (key === 'showTips') applyTips();
        if (key === 'clock24') tickClock();
        if (key === 'appOrderMode') renderApps();
      });
      this.render();
    },
    render: function () { renderCards(); renderApps(); renderInputs(); },
    openInput: openInput,
    setInputsOn: setInputsOn,
    refreshApps: renderApps,
    loadShelves: loadShelves,
    isAppTile: isAppTile,
    startMove: startMove,
    moveBy: moveBy,
    endMove: endMove,
    isMoving: function () { return !!movingKey; },
    backToStart: backToStart,
    showTip: showTip,
    tickClock: tickClock,
    hideTip: hideTip,
    /** Calls fn once the current shelf load has finished (or straight away if none is running). */
    whenShelvesLoaded: function (fn) { if (shelves || demo || !Platform.isWebOS) fn(); else shelfListeners.push(fn); }
  };
})(window);
