/* Settings: General (launcher options) and Show & hide apps. */
(function (global) {
  'use strict';

  var Catalog = global.Catalog, Store = global.Store;
  var tab = 'general';

  var IDLE_CHOICES = [1, 2, 3, 5, 10, 15, 30];

  // Each general setting: a switch (OK toggles) or a stepper (OK / Right = next, Left = previous).
  var GENERAL = [
    { key: 'showContinue', type: 'switch', name: 'Continue row', hint: 'Show Continue and Just added at the top of the home screen' },
    { key: 'showAppNames', type: 'switch', name: 'App names', hint: 'Show the name under each app icon. Off shows icons only' },
    { key: 'idleMinutes', type: 'stepper', name: 'Screensaver', hint: 'Polaris’s OLED-safe idle screen after this long untouched',
      choices: IDLE_CHOICES, label: function (v) { return v + (v === 1 ? ' minute' : ' minutes'); } },
    { key: 'replaceHome', type: 'switch', name: 'Replace LG home', hint: 'The remote’s Home button opens Polaris. Reach LG’s home with TV home or Back twice' },
    { key: 'splash', type: 'switch', name: 'Welcome screen', hint: 'Show Orbi’s welcome when the TV turns on' },
    { key: 'clock24', type: 'switch', name: '24-hour clock', hint: 'Off shows 12-hour time with am / pm' }
  ];

  var DESC = {
    general: 'How Polaris looks and behaves.',
    apps: 'Hidden apps stay installed. They just won’t appear on your launcher.'
  };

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
        var idx = Math.max(0, s.choices.indexOf(value));
        var stepper = document.createElement('span');
        stepper.className = 'stepper';
        stepper.innerHTML = '<span class="arrow" aria-hidden="true">◀</span><span class="value"></span><span class="arrow" aria-hidden="true">▶</span>';
        stepper.querySelector('.value').textContent = s.label(s.choices[idx]);
        row.appendChild(stepper);
        var step = function (dir) {
          var next = (idx + dir + s.choices.length) % s.choices.length;
          Store.set(s.key, s.choices[next]);
          renderGeneral();
        };
        row.__adjust = step; // Left/Right on the remote (see main.js)
        row.addEventListener('click', function () { step(1); });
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
    document.getElementById('stab-general').classList.toggle('is-selected', tab === 'general');
    document.getElementById('stab-apps').classList.toggle('is-selected', tab === 'apps');
    document.getElementById('settings-desc').textContent = DESC[tab];
    renderGeneral(); renderApps(); renderSummary();
  }

  global.Settings = {
    init: function () {
      document.getElementById('btn-done').addEventListener('click', function () { global.Polaris.show('home'); });
      document.getElementById('stab-general').addEventListener('click', function () { setTab('general'); });
      document.getElementById('stab-apps').addEventListener('click', function () { setTab('apps'); });
      setTab('general');
    },
    setTab: setTab,
    tab: function () { return tab; },
    render: function () { setTab(tab); }
  };
})(window);
