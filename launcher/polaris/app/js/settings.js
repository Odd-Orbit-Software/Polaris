/* Settings: General (launcher options) and Show & hide apps. */
(function (global) {
  'use strict';

  var Catalog = global.Catalog, Store = global.Store;
  var tab = 'general';

  var IDLE_CHOICES = [1, 2, 3, 5, 10, 15, 30];
  var ARROW = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5 L8 12 L15 19"></path></svg>';

  // Each general setting: a switch (OK toggles) or a stepper (Left/Right step and stop at the
  // ends; OK steps forward and wraps).
  var GENERAL = [
    { key: 'showContinue', type: 'switch', name: 'Continue row', hint: 'Show Continue and Just added at the top of the home screen' },
    { key: 'showAppNames', type: 'switch', name: 'App names', hint: 'Show the name under each app icon. Off shows icons only' },
    { key: 'idleMinutes', type: 'stepper', name: 'Screensaver', hint: 'Left or right to change · OLED-safe idle screen after this long',
      choices: IDLE_CHOICES, label: function (v) { return v + (v === 1 ? ' minute' : ' minutes'); } },
    { key: 'replaceHome', type: 'switch', name: 'Replace LG home', hint: 'The remote’s Home button opens Polaris. Press Back twice to reach LG’s home' },
    { key: 'splash', type: 'switch', name: 'Welcome screen', hint: 'Show Orbi’s welcome when the TV turns on' },
    { key: 'clock24', type: 'switch', name: '24-hour clock', hint: 'Off shows 12-hour time with am / pm' },
    { key: 'showTips', type: 'switch', name: 'Tips from Orbi', hint: 'Tips and the Back hint on the home screen. Off for a cleaner screen' }
  ];

  var DESC = {
    general: 'How Polaris looks and behaves.',
    apps: 'Hidden apps stay installed. They just won’t appear on your launcher.'
  };

  function nearestChoice(choices, v) {
    var best = choices[0];
    choices.forEach(function (c) { if (Math.abs(c - v) < Math.abs(best - v)) best = c; });
    return best;
  }

  function focusKeyOf(el) { return el ? el.getAttribute('data-key') : null; }
  function refocus(container, key) {
    if (!key) return;
    var el = container.querySelector('[data-key="' + key + '"]');
    if (el) global.Nav.focus(el);
  }

  // ---------- General ----------
  function renderGeneral() {
    var list = document.getElementById('settings-general');
    var focused = focusKeyOf(global.Nav.current());
    list.textContent = '';
    GENERAL.forEach(function (s) {
      var value = Store.get(s.key);
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'setting-row focusable';
      row.setAttribute('data-group', 'settings-general');
      row.setAttribute('data-key', 'setting:' + s.key);
      row.innerHTML = '<span><span class="setting-name"></span><span class="setting-hint"></span></span>';
      row.querySelector('.setting-name').textContent = s.name;
      row.querySelector('.setting-hint').textContent = s.hint;

      if (s.type === 'switch') {
        var on = value !== false;
        if (!on) row.classList.add('is-off');
        row.setAttribute('aria-pressed', on ? 'true' : 'false');
        var sw = document.createElement('span');
        sw.className = 'switch'; sw.setAttribute('aria-hidden', 'true');
        row.appendChild(sw);
        row.addEventListener('click', function () { Store.set(s.key, !on); renderGeneral(); });
      } else {
        var current = nearestChoice(s.choices, Number(value) || s.choices[0]);
        if (current !== value) Store.set(s.key, current); // snap an unexpected stored value
        var idx = s.choices.indexOf(current);
        row.setAttribute('aria-label', s.name + ', ' + s.label(current) + '. Use left and right to change.');
        var stepper = document.createElement('span');
        stepper.className = 'stepper';
        stepper.innerHTML = '<span class="arrow arrow--prev" aria-hidden="true">' + ARROW + '</span><span class="value"></span><span class="arrow arrow--next" aria-hidden="true">' + ARROW + '</span>';
        stepper.querySelector('.value').textContent = s.label(current);
        stepper.querySelector('.arrow--prev').classList.toggle('is-end', idx === 0);
        stepper.querySelector('.arrow--next').classList.toggle('is-end', idx === s.choices.length - 1);
        row.appendChild(stepper);
        var set = function (next) { if (next !== idx) { Store.set(s.key, s.choices[next]); renderGeneral(); } };
        row.__adjust = function (dir) { set(Math.max(0, Math.min(s.choices.length - 1, idx + dir))); }; // Left/Right (main.js)
        row.addEventListener('click', function () { set((idx + 1) % s.choices.length); });
      }
      list.appendChild(row);
    });
    refocus(list, focused);
  }

  // ---------- Show & hide apps ----------
  function renderApps() {
    var grid = document.getElementById('settings-grid');
    var hidden = Catalog.hiddenIds();
    var focused = focusKeyOf(global.Nav.current());
    grid.textContent = '';
    Catalog.apps().forEach(function (app) {
      var on = hidden.indexOf(app.id) < 0;
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'toggle-row focusable' + (on ? '' : ' is-off');
      row.setAttribute('data-group', 'settings-grid');
      row.setAttribute('data-key', 'toggle:' + app.id);
      row.setAttribute('aria-pressed', on ? 'true' : 'false');
      row.innerHTML = '<span class="toggle-text"><span class="toggle-name"></span><span class="toggle-state"></span></span><span class="switch" aria-hidden="true"></span>';
      row.querySelector('.toggle-name').textContent = app.name;
      row.querySelector('.toggle-state').textContent = on ? 'Shown' : 'Hidden';
      row.addEventListener('click', function () { toggle(app.id); });
      grid.appendChild(row);
    });
    refocus(grid, focused);
    scrollGrid(global.Nav.current());
  }

  function toggle(id) {
    var hidden = Catalog.hiddenIds().slice();
    var i = hidden.indexOf(id);
    if (i >= 0) hidden.splice(i, 1); else hidden.push(id);
    Catalog.setHidden(hidden);
    renderApps();
    renderSummary();
    global.Home.refreshApps();
  }

  // The app grid shows 4 rows; with more apps it scrolls by whole rows to keep the focused one in view.
  function scrollGrid(focused) {
    var grid = document.getElementById('settings-grid');
    if (!focused || focused.parentNode !== grid) return;
    var viewport = grid.parentNode;
    var rowStep = grid.children.length > 4 ? grid.children[4].offsetTop - grid.children[0].offsetTop : 0;
    if (!rowStep) { grid.style.transform = ''; grid.__shift = 0; return; }
    var shift = grid.__shift || 0;
    var top = focused.offsetTop, bottom = top + focused.offsetHeight;
    var visible = viewport.clientHeight - 2 * 8;
    if (top - shift < 0) shift = Math.floor(top / rowStep) * rowStep;
    else if (bottom - shift > visible) shift = Math.ceil((bottom - visible) / rowStep) * rowStep;
    grid.__shift = Math.max(0, shift);
    grid.style.transform = grid.__shift ? 'translateY(' + (-grid.__shift) + 'px)' : '';
    viewport.classList.toggle('has-more-below', grid.offsetHeight - grid.__shift > visible + 4);
    viewport.classList.toggle('has-more-above', grid.__shift > 0);
  }

  function renderSummary() {
    var text = '';
    if (tab === 'apps') {
      var all = Catalog.apps(), hidden = Catalog.hiddenIds();
      var shown = all.filter(function (a) { return hidden.indexOf(a.id) < 0; }).length;
      text = shown + ' shown · ' + (all.length - shown) + ' hidden';
    }
    document.getElementById('settings-summary').textContent = text;
  }

  function setTab(name) {
    tab = name === 'apps' ? 'apps' : 'general';
    document.getElementById('screen-settings').setAttribute('data-tab', tab);
    ['general', 'apps'].forEach(function (t) {
      var b = document.getElementById(t === 'general' ? 'stab-general' : 'stab-apps');
      b.classList.toggle('is-selected', t === tab);
      b.setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    document.getElementById('settings-desc').textContent = DESC[tab];
    var grid = document.getElementById('settings-grid');
    grid.__shift = 0; grid.style.transform = '';
    renderGeneral(); renderApps(); renderSummary();
  }

  // Tabs switch when focused (after a short pause), like the home screen's shelves.
  var tabTimer = null;
  function onFocusChange(focused) {
    scrollGrid(focused);
    clearTimeout(tabTimer);
    var t = focused.getAttribute && focused.getAttribute('data-tab');
    if (t && t !== tab && document.body.getAttribute('data-screen') === 'settings') {
      tabTimer = setTimeout(function () { setTab(t); }, 250);
    }
  }

  global.Settings = {
    init: function () {
      document.getElementById('btn-done').addEventListener('click', function () { global.Polaris.show('home'); });
      document.getElementById('stab-general').addEventListener('click', function () { setTab('general'); });
      document.getElementById('stab-apps').addEventListener('click', function () { setTab('apps'); });
      global.Nav.onChange(onFocusChange);
      setTab('general');
    },
    setTab: setTab,
    tab: function () { return tab; },
    render: function () { setTab(tab); }
  };
})(window);
