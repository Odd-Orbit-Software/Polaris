/* Home screen: clock, Continue / Just added cards, Apps and Inputs rows. */
(function (global) {
  'use strict';

  var Catalog = global.Catalog, Store = global.Store, Platform = global.Platform;

  // Until Phase 5 connects the servers there is no real data. `?demo=1` shows the design's
  // placeholder cards so the layout can be checked.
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
  if (demoMatch && demoMatch[1] === '2') { // ?demo=2: a long row, to test sideways scrolling
    ['continue', 'added'].forEach(function (m) {
      var base = DEMO[m], many = [];
      for (var i = 0; i < 10; i++) many.push(Object.assign({}, base[i % base.length], { key: m + i, title: base[i % base.length].title + ' ' + (i + 1) }));
      DEMO[m] = many;
    });
  }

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

  function launch(id, params) {
    Platform.launchApp(id, params).then(function (res) {
      if (res && res.simulated) global.Polaris.toast('Would open ' + appName(id));
    }).catch(function (err) {
      global.Polaris.toast('Couldn’t open ' + appName(id));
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

  // ---------- Shelves (Continue / Just added) from the helper service ----------
  var shelves = null;          // { continue: [], added: [], servers: [], errors: {} }
  var shelvesAt = 0, shelvesTimer = null;
  var SHELF_REFRESH_MS = 10 * 60 * 1000;

  function loadShelves(force) {
    if (!Platform.isWebOS || demo) return Promise.resolve();
    clearTimeout(shelvesTimer);
    shelvesTimer = setTimeout(function () { if (!document.hidden) loadShelves(true); }, SHELF_REFRESH_MS);
    return Platform.service('getShelves', { force: !!force }).then(function (res) {
      shelves = res; shelvesAt = Date.now();
      renderCards();
    }).catch(function (e) {
      console.warn('Shelves unavailable:', e.message);
      if (!shelves) { shelves = { continue: [], added: [], servers: [], errors: { service: e.message } }; renderCards(); }
    });
  }

  function emptyMessage(mode) {
    if (!shelves || !shelves.servers || !shelves.servers.length) {
      return ['Connect your servers', 'Your Jellyfin, Navidrome and Audiobookshelf rows will appear here once they’re set up.'];
    }
    var failed = Object.keys(shelves.errors || {});
    if (failed.length && failed.length >= shelves.servers.length) {
      return ['Can’t reach your servers', 'Polaris will try again in a few minutes.'];
    }
    return mode === 'continue' ? ['Nothing to continue', 'Start something in Moonfin or Tonalo and it’ll show up here.']
      : ['Nothing new yet', 'New films, episodes, albums and books will show up here.'];
  }

  // ---------- Cards ----------
  function renderCards() {
    document.getElementById('continue-row').style.display = Store.get('showContinue') === false ? 'none' : '';
    var mode = Store.get('mode') === 'added' ? 'added' : 'continue';
    var row = document.getElementById('row-cards');
    var focusedKey = (global.Nav.current() && row.contains(global.Nav.current())) ? global.Nav.current().getAttribute('data-key') : null;
    row.textContent = '';
    row.style.transform = '';
    document.getElementById('tab-continue').classList.toggle('is-selected', mode === 'continue');
    document.getElementById('tab-added').classList.toggle('is-selected', mode === 'added');

    var items = demo ? DEMO[mode] : ((shelves && shelves[mode]) || []);
    if (!items.length) {
      var msg = emptyMessage(mode);
      var empty = el('div', 'cards-empty');
      var text = el('div');
      text.appendChild(el('strong', null, msg[0]));
      text.appendChild(el('span', null, msg[1]));
      empty.appendChild(text);
      row.appendChild(empty);
      updateArrows(row);
      return;
    }

    items.forEach(function (it, i) {
      var card = el('button', 'card focusable');
      card.type = 'button';
      card.setAttribute('data-group', 'cards');
      card.setAttribute('data-key', 'card:' + (it.key || i));
      card.setAttribute('aria-label', it.title + ', ' + it.detail);
      var art = el('div', 'card-art' + (it.square ? ' is-square' : ''), it.image ? null : (it.art || ''));
      if (it.image) {
        if (it.square) { var bg = el('img', 'cover-bg'); bg.alt = ''; bg.src = it.image; art.appendChild(bg); }
        var img = el('img', it.square ? 'cover-fg' : null); img.alt = ''; img.src = it.image; art.appendChild(img);
      }
      art.appendChild(el('span', 'card-source', it.source));
      if (typeof it.progress === 'number') {
        var bar = el('div', 'card-progress'), fill = el('span');
        fill.style.width = it.progress + '%';
        bar.appendChild(fill); art.appendChild(bar);
      }
      card.appendChild(art);
      card.appendChild(el('span', 'card-title', it.title));
      card.appendChild(el('span', 'card-detail', it.detail));
      card.addEventListener('click', function () { launch(it.app, it.params); });
      row.appendChild(card);
      if (focusedKey && card.getAttribute('data-key') === focusedKey) global.Nav.focus(card);
    });
    updateArrows(row);
  }

  // ---------- Sideways scrolling: keep the focused item within the 96 px safe margins ----------
  // Visible area: viewport minus its 26 px left padding, minus a right margin (96 px safe area on
  // full-width rows; 16 px on the card row, which already ends before the 4th card / Orbi).
  function visibleWidth(viewport) {
    return viewport.clientWidth - 26 - (viewport.classList.contains('row-viewport--cards') ? 16 : 96);
  }

  // "More this way" chevrons, placed outside the scrolling area so they never cover an item.
  var CHEVRON = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5 L16 12 L9 19"></path></svg>';
  function arrowsFor(viewport) {
    if (viewport.__arrows) return viewport.__arrows;
    var row = viewport.parentNode;
    var make = function (side) {
      var a = el('span', 'row-arrow row-arrow--' + side);
      a.setAttribute('aria-hidden', 'true');
      a.innerHTML = CHEVRON;
      row.appendChild(a);
      return a;
    };
    viewport.__arrows = { left: make('left'), right: make('right') };
    return viewport.__arrows;
  }

  // Width of the items themselves (the track box can be wider than its content).
  function contentWidth(track) {
    var last = track.lastElementChild;
    return last ? last.offsetLeft + last.offsetWidth : 0;
  }

  function updateArrows(track) {
    var viewport = track.parentNode;
    var arrows = arrowsFor(viewport);
    var first = track.querySelector('.focusable');
    var isCards = viewport.classList.contains('row-viewport--cards');
    // Vertically centred on the artwork (cards) or the tile (apps).
    var centre = viewport.offsetTop + 26 + (first ? (isCards ? 122 : first.offsetHeight / 2) : 60) - 20;
    arrows.left.style.top = arrows.right.style.top = centre + 'px';
    arrows.right.style.left = (isCards ? viewport.offsetWidth - 26 + 8 : 1920 - 96 - 52) + 'px';
    var shift = track.__shift || 0;
    var more = first ? contentWidth(track) - shift - visibleWidth(viewport) : 0;
    arrows.left.classList.toggle('is-shown', !!first && shift > 0);
    arrows.right.classList.toggle('is-shown', more > 4);
  }

  function scrollIntoView(item) {
    var track = item.parentNode;
    if (!track || !track.classList || !track.classList.contains('row-track')) return;
    var viewport = track.parentNode;
    var visible = visibleWidth(viewport);
    var shift = track.__shift || 0;
    var left = item.offsetLeft, right = left + item.offsetWidth;
    // Scroll by whole items so cards always line up with the margin.
    var sib = item.nextElementSibling || item.previousElementSibling;
    var step = sib ? Math.abs(sib.offsetLeft - item.offsetLeft) : item.offsetWidth;
    if (left - shift < 0) shift = Math.floor(left / step) * step;
    else if (right - shift > visible) shift = Math.ceil((right - visible) / step) * step;
    var max = Math.max(0, Math.ceil((contentWidth(track) - visible) / step) * step);
    shift = Math.max(0, Math.min(shift, max));
    if (shift !== track.__shift) { track.__shift = shift; track.style.transform = shift ? 'translateX(' + (-shift) + 'px)' : ''; }
    updateArrows(track);
  }

  function setMode(mode) {
    Store.set('mode', mode);
    global.Nav.forget('cards');
    var track = document.getElementById('row-cards');
    track.__shift = 0;
    renderCards();
  }

  // ---------- Apps ----------
  function badge(app) {
    var b = el('span', 'app-badge', app.mono);
    b.style.background = app.color;
    if (app.color === '#3A3F5C') b.style.color = '#EAEAF2';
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

  function renderApps() {
    var row = document.getElementById('row-apps');
    row.textContent = '';
    row.__shift = 0;
    row.style.transform = '';
    Catalog.visibleApps().forEach(function (app) {
      var tile = el('button', 'app-tile focusable');
      tile.type = 'button';
      tile.setAttribute('data-group', 'apps');
      tile.setAttribute('data-key', 'app:' + app.id);
      tile.setAttribute('aria-label', app.name); // still announced when names are hidden
      tile.appendChild(appVisual(app));
      tile.appendChild(el('span', 'app-label', app.name));
      tile.addEventListener('click', function () { launch(app.id, app.params); });
      row.appendChild(tile);
    });
    var edit = el('button', 'app-tile focusable');
    edit.type = 'button';
    edit.setAttribute('data-group', 'apps');
    edit.setAttribute('data-key', 'show-hide');
    edit.appendChild(badge({ mono: '+', color: '#2A2F4A' }));
    edit.lastChild.style.color = '#EAEAF2';
    edit.setAttribute('aria-label', 'Show or hide apps');
    edit.appendChild(el('span', 'app-label', 'Show / hide'));
    edit.addEventListener('click', function () { global.Polaris.show('settings', { tab: 'apps' }); });
    row.appendChild(edit);
    updateArrows(row);
  }

  // ---------- Inputs ----------
  var INPUT_ICON = '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8 H21 V14 L18 17 H6 L3 14 Z"></path><path d="M7 11 H17"></path></svg>';

  function renderInputs() {
    var row = document.getElementById('row-inputs');
    row.textContent = '';
    var last = Catalog.lastInputId();
    Catalog.inputs().forEach(function (inp) {
      var pill = el('button', 'input-pill focusable' + (inp.id === last ? ' is-last' : ''));
      pill.type = 'button';
      pill.setAttribute('data-group', 'inputs');
      pill.setAttribute('data-key', 'input:' + inp.id);
      pill.innerHTML = INPUT_ICON;
      var text = el('span');
      text.appendChild(el('span', 'input-name', inp.name));
      text.appendChild(el('span', 'input-port', inp.port + (inp.id === last ? ' · last used' : '')));
      pill.appendChild(text);
      pill.addEventListener('click', function () {
        Store.set('lastInput', inp.id);
        renderInputs();
        launch(inp.id);
      });
      row.appendChild(pill);
    });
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
      document.getElementById('btn-tvhome').addEventListener('click', function () { global.Polaris.exit(); });
      applyAppNames();
      global.Nav.onChange(scrollIntoView);
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && Date.now() - shelvesAt > 2 * 60 * 1000) loadShelves();
      });
      Store.onChange(function (key) {
        if (key === 'showContinue') renderCards();
        if (key === 'showAppNames') applyAppNames();
        if (key === 'clock24') tickClock();
      });
      this.render();
    },
    render: function () { renderCards(); renderApps(); renderInputs(); },
    refreshApps: renderApps,
    loadShelves: loadShelves
  };
})(window);
