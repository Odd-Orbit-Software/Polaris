/* Home screen: clock, Continue / Just added cards, Apps and Inputs rows. */
(function (global) {
  'use strict';

  var Catalog = global.Catalog, Store = global.Store, Platform = global.Platform;

  // Until Phase 5 connects the servers there is no real data. `?demo=1` shows the design's
  // placeholder cards so the layout can be checked.
  var demo = /[?&]demo=1\b/.test(global.location.search);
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

  // ---------- Cards ----------
  function renderCards() {
    document.getElementById('continue-row').style.display = Store.get('showContinue') === false ? 'none' : '';
    var mode = Store.get('mode') === 'added' ? 'added' : 'continue';
    var row = document.getElementById('row-cards');
    row.textContent = '';
    document.getElementById('tab-continue').classList.toggle('is-selected', mode === 'continue');
    document.getElementById('tab-added').classList.toggle('is-selected', mode === 'added');

    var items = demo ? DEMO[mode] : [];
    if (!items.length) {
      var empty = el('div', 'cards-empty');
      var text = el('div');
      text.appendChild(el('strong', null, mode === 'continue' ? 'Nothing to continue yet' : 'Nothing new yet'));
      text.appendChild(el('span', null, 'Your Jellyfin, Navidrome and Audiobookshelf rows will appear here once they’re connected.'));
      empty.appendChild(text);
      row.appendChild(empty);
      return;
    }

    items.forEach(function (it) {
      var card = el('button', 'card focusable');
      card.type = 'button';
      card.setAttribute('data-group', 'cards');
      var art = el('div', 'card-art', it.art);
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
    });
  }

  function setMode(mode) {
    Store.set('mode', mode);
    global.Nav.forget('cards');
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
      Store.onChange(function (key) {
        if (key === 'showContinue') renderCards();
        if (key === 'showAppNames') applyAppNames();
        if (key === 'clock24') tickClock();
      });
      this.render();
    },
    render: function () { renderCards(); renderApps(); renderInputs(); },
    refreshApps: renderApps
  };
})(window);
