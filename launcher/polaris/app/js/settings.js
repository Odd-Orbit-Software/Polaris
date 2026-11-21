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
    { key: 'showTips', type: 'switch', name: 'Tips from Orbi', hint: 'Tips and the Back hint on the home screen. Off for a cleaner screen' },
    { key: 'orbiReacts', type: 'switch', name: 'Orbi reactions', hint: 'Now and then Orbi says welcome back or cheers for something new' },
    { key: 'inputWake', type: 'stepper', name: 'When a device turns on', hint: 'Left or right to change · e.g. your PS5, while Polaris is showing',
      choices: ['offer', 'switch', 'ignore'], label: function (v) { return { offer: 'Offer to switch', 'switch': 'Switch to it', ignore: 'Do nothing' }[v]; } }
  ];

  var APP_ORDER = [
    { key: 'appOrderMode', type: 'stepper', name: 'App order', hint: 'Left or right to change · hold OK on a home-screen app to pin it',
      choices: ['smart', 'fixed'], label: function (v) { return v === 'fixed' ? 'As arranged' : 'Most used first'; } }
  ];

  // Sky & night (daylight.js)
  function clockLabel(hhmm) {
    if (Store.get('clock24') !== false) return hhmm;
    var h = +hhmm.split(':')[0], m = hhmm.split(':')[1];
    return ((h % 12) || 12) + (m === '00' ? '' : ':' + m) + (h < 12 ? ' am' : ' pm');
  }
  var SKY = [
    { key: 'skyDaylight', type: 'switch', name: 'Sky follows daylight', hint: 'Dawn, day, dusk and twilight colours from your sunrise and sunset. Off keeps the night sky' },
    { key: 'skyCity', type: 'stepper', name: 'Location', hint: function () { return 'Left or right to change · ' + global.Daylight.todayText(); },
      choices: global.Daylight.CITY_IDS, label: function (v) { return global.Daylight.cityName(v); } },
    { key: 'nightFrom', type: 'stepper', name: 'Night mode', hint: 'Left or right to change · dims Polaris by a quarter and slows the twinkle',
      choices: global.Daylight.NIGHT_FROM, label: function (v) {
        if (v === 'off') return 'Off';
        if (v.indexOf('sunset+') === 0) return v.slice(7) + ' h after sunset';
        return 'From ' + clockLabel(v);
      } },
    { key: 'nightUntil', type: 'stepper', name: 'Night mode ends', hint: 'Left or right to change · back to full brightness from then',
      choices: global.Daylight.NIGHT_UNTIL, label: function (v) { return v === 'sunrise' ? 'At sunrise' : 'At ' + clockLabel(v); } }
  ];
  var PHASE_NAMES = { dawn: 'dawn', day: 'day', dusk: 'dusk', twilight: 'twilight', night: 'night' };

  var DESC = {
    general: 'How Polaris looks and behaves.',
    sky: 'The sky follows the real sunrise and sunset. Worked out on the TV; your location never leaves it.',
    apps: 'Hidden apps stay installed. They just won’t appear on your launcher.',
    seasons: 'On someone’s birthday Orbi dresses up and the welcome screen says happy birthday.'
  };
  var TABS = ['general', 'sky', 'apps', 'seasons'];
  var TAB_IDS = { general: 'stab-general', sky: 'stab-sky', apps: 'stab-apps', seasons: 'stab-seasons' };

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
  function renderGeneral() { renderList('settings-general', GENERAL, renderGeneral); }
  function renderSky() { renderList('settings-sky', SKY, renderSky); }
  function renderAppOrder() { renderList('settings-apporder', APP_ORDER, renderAppOrder); }

  // A list of switch / stepper rows (General, and App order on the apps tab).
  function renderList(listId, items, rerender) {
    var list = document.getElementById(listId);
    var focused = focusKeyOf(global.Nav.current());
    list.textContent = '';
    items.forEach(function (s) {
      var value = Store.get(s.key);
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'setting-row focusable';
      row.setAttribute('data-group', listId);
      row.setAttribute('data-key', 'setting:' + s.key);
      row.innerHTML = '<span><span class="setting-name"></span><span class="setting-hint"></span></span>';
      row.querySelector('.setting-name').textContent = s.name;
      row.querySelector('.setting-hint').textContent = typeof s.hint === 'function' ? s.hint() : s.hint;

      if (s.type === 'switch') {
        var on = value !== false;
        if (!on) row.classList.add('is-off');
        row.setAttribute('aria-pressed', on ? 'true' : 'false');
        var sw = document.createElement('span');
        sw.className = 'switch'; sw.setAttribute('aria-hidden', 'true');
        row.appendChild(sw);
        row.addEventListener('click', function () { Store.set(s.key, !on); rerender(); });
      } else {
        var current = typeof s.choices[0] === 'string' ? (s.choices.indexOf(value) >= 0 ? value : s.choices[0])
          : nearestChoice(s.choices, Number(value) || s.choices[0]);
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
        var set = function (next) { if (next !== idx) { Store.set(s.key, s.choices[next]); rerender(); } };
        row.__adjust = function (dir) { set(Math.max(0, Math.min(s.choices.length - 1, idx + dir))); }; // Left/Right (main.js)
        row.addEventListener('click', function () { set((idx + 1) % s.choices.length); });
      }
      list.appendChild(row);
    });
    refocus(list, focused);
  }

  // ---------- Seasons & birthdays ----------
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MAX_BIRTHDAYS = 5;
  var PLUS = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"></path></svg>';
  var editing = null; // null = list; { index (-1 = new), name, day, month }

  function birthdays() { return (Store.get('birthdays') || []).slice(); }
  function daysIn(month) { return month === 2 ? 29 : [4, 6, 9, 11].indexOf(month) >= 0 ? 30 : 31; }
  function dateLabel(b) { return b.day + ' ' + MONTHS[b.month - 1]; }

  function row(key, name, hint) {
    var r = document.createElement('button');
    r.type = 'button';
    r.className = 'setting-row focusable';
    r.setAttribute('data-group', 'settings-seasons');
    r.setAttribute('data-key', key);
    r.innerHTML = '<span><span class="setting-name"></span><span class="setting-hint"></span></span>';
    r.querySelector('.setting-name').textContent = name;
    r.querySelector('.setting-hint').textContent = hint;
    return r;
  }

  function stepperRow(key, name, choices, value, label, onSet) {
    var r = row(key, name, 'Left or right to change');
    var idx = Math.max(0, choices.indexOf(value));
    var st = document.createElement('span');
    st.className = 'stepper';
    st.innerHTML = '<span class="arrow arrow--prev" aria-hidden="true">' + ARROW + '</span><span class="value"></span><span class="arrow arrow--next" aria-hidden="true">' + ARROW + '</span>';
    st.querySelector('.value').textContent = label(choices[idx]);
    st.querySelector('.arrow--prev').classList.toggle('is-end', idx === 0);
    st.querySelector('.arrow--next').classList.toggle('is-end', idx === choices.length - 1);
    r.appendChild(st);
    r.setAttribute('aria-label', name + ', ' + label(choices[idx]) + '. Use left and right to change.');
    r.__adjust = function (dir) { var n = Math.max(0, Math.min(choices.length - 1, idx + dir)); if (n !== idx) onSet(choices[n]); };
    r.addEventListener('click', function () { onSet(choices[(idx + 1) % choices.length]); });
    return r;
  }

  function renderSeasons(focusKey) {
    var list = document.getElementById('settings-seasons');
    var focused = focusKey || focusKeyOf(global.Nav.current());
    list.textContent = '';
    if (editing) renderEditor(list); else renderBirthdayList(list);
    refocus(list, focused);
    if (tab === 'seasons' && document.body.getAttribute('data-screen') === 'settings' &&
        !(global.Nav.current() && list.contains(global.Nav.current())) && focusKey) {
      var first = list.querySelector('.focusable');
      if (first) global.Nav.focus(first);
    }
    renderSummary();
  }

  function renderBirthdayList(list) {
    var on = Store.get('seasonal') !== false;
    var sw = row('season:switch', 'Seasonal themes', 'Orbi dresses up for Christmas, Halloween, birthdays and more');
    if (!on) sw.classList.add('is-off');
    sw.setAttribute('aria-pressed', on ? 'true' : 'false');
    var swEl = document.createElement('span'); swEl.className = 'switch'; swEl.setAttribute('aria-hidden', 'true');
    sw.appendChild(swEl);
    sw.addEventListener('click', function () { Store.set('seasonal', !on); renderSeasons(); });
    list.appendChild(sw);

    var all = birthdays();
    all.map(function (b, i) { return { b: b, i: i }; })
      .sort(function (x, y) { return (x.b.month - y.b.month) || (x.b.day - y.b.day); })
      .forEach(function (e) {
        var r = row('bday:' + e.i, e.b.name, dateLabel(e.b));
        r.classList.add('birthday-row');
        var edit = document.createElement('span'); edit.className = 'row-action'; edit.textContent = 'Edit';
        r.appendChild(edit);
        r.addEventListener('click', function () { openEditor(e.i); });
        list.appendChild(r);
      });

    if (all.length < MAX_BIRTHDAYS) {
      var add = row('bday:add', 'Add a birthday', all.length ? 'Up to ' + MAX_BIRTHDAYS + ' birthdays' : 'Name and date. No year needed');
      add.classList.add('add-row');
      var plus = document.createElement('span'); plus.className = 'row-action row-action--icon'; plus.innerHTML = PLUS;
      add.appendChild(plus);
      add.addEventListener('click', function () { openEditor(-1); });
      list.appendChild(add);
    }
  }

  function openEditor(index) {
    var b = index >= 0 ? birthdays()[index] : null;
    var now = new Date();
    editing = { index: index, name: b ? b.name : '', day: b ? b.day : now.getDate(), month: b ? b.month : now.getMonth() + 1 };
    renderSeasons('bday-edit:name');
  }

  function closeEditor(focusKey) {
    editing = null;
    renderSeasons(focusKey || 'bday:add');
  }

  function renderEditor(list) {
    var e = editing;
    // Name: OK on the row puts the cursor in the box (the TV's keyboard opens); OK or Back closes it.
    var nameRow = document.createElement('div');
    nameRow.className = 'setting-row focusable name-row';
    nameRow.tabIndex = -1;
    nameRow.setAttribute('data-group', 'settings-seasons');
    nameRow.setAttribute('data-key', 'bday-edit:name');
    nameRow.innerHTML = '<span><span class="setting-name">Name</span><span class="setting-hint">Press OK to type</span></span>';
    var input = document.createElement('input');
    input.type = 'text'; input.className = 'name-input'; input.maxLength = 24;
    input.setAttribute('aria-label', 'Name'); input.placeholder = 'Who’s it for?';
    input.value = e.name;
    input.addEventListener('input', function () { e.name = input.value; });
    input.addEventListener('focus', function () { nameRow.classList.add('is-typing'); });
    input.addEventListener('blur', function () { nameRow.classList.remove('is-typing'); });
    nameRow.appendChild(input);
    nameRow.addEventListener('click', function (ev) {
      if (ev.target === input) return;
      input.focus();
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (err) { /* not supported */ }
    });
    list.appendChild(nameRow);

    var days = []; for (var d = 1; d <= daysIn(e.month); d++) days.push(d);
    if (e.day > days.length) e.day = days.length;
    list.appendChild(stepperRow('bday-edit:day', 'Day', days, e.day, String, function (v) { e.day = v; renderSeasons(); }));
    list.appendChild(stepperRow('bday-edit:month', 'Month', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], e.month,
      function (m) { return MONTHS[m - 1]; }, function (v) { e.month = v; renderSeasons(); }));

    var actions = document.createElement('div');
    actions.className = 'bday-actions';
    function action(key, label, cls, fn) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = cls + ' focusable';
      btn.setAttribute('data-group', 'settings-seasons-actions');
      btn.setAttribute('data-key', key);
      btn.textContent = label;
      btn.addEventListener('click', fn);
      actions.appendChild(btn);
      return btn;
    }
    global.Nav.remember('settings-seasons-actions', action('bday-edit:save', 'Save', 'done-btn', saveBirthday)); // Down from Month lands on Save
    if (e.index >= 0) action('bday-edit:remove', 'Remove', 'ghost-btn', function () {
      var all = birthdays(); all.splice(e.index, 1);
      Store.set('birthdays', all);
      closeEditor();
    });
    action('bday-edit:cancel', 'Cancel', 'ghost-btn', function () { closeEditor(e.index >= 0 ? 'bday:' + e.index : null); });
    list.appendChild(actions);
  }

  function saveBirthday() {
    var e = editing;
    var name = e.name.replace(/\s+/g, ' ').trim();
    if (!name) {
      global.Polaris.toast('Type a name first');
      refocus(document.getElementById('settings-seasons'), 'bday-edit:name');
      return;
    }
    var all = birthdays();
    var b = { name: name, day: e.day, month: e.month };
    var index = e.index;
    if (index >= 0) all[index] = b; else { all.push(b); index = all.length - 1; }
    Store.set('birthdays', all);
    closeEditor('bday:' + index);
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
    // Measured from the grid's first item: offsetTop counts from the panel, not the grid.
    var top = focused.offsetTop - grid.children[0].offsetTop, bottom = top + focused.offsetHeight;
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
    if (tab === 'general') {
      text = global.ServerStatus ? global.ServerStatus.summary() : '';
    } else if (tab === 'apps') {
      var all = Catalog.apps(), hidden = Catalog.hiddenIds();
      var shown = all.filter(function (a) { return hidden.indexOf(a.id) < 0; }).length;
      text = shown + ' shown · ' + (all.length - shown) + ' hidden';
    } else if (tab === 'sky') {
      var ph = global.Daylight.phase();
      text = Store.get('skyDaylight') === false ? '' : 'Sky now: ' + (PHASE_NAMES[ph] || ph);
    } else if (tab === 'seasons' && !editing) {
      var n = birthdays().length;
      text = n ? n + (n === 1 ? ' birthday' : ' birthdays') : '';
    }
    var sum = document.getElementById('settings-summary');
    sum.textContent = text;
    sum.classList.toggle('is-warning', tab === 'general' && text.indexOf('responded since') >= 0);
  }

  function setTab(name) {
    tab = TABS.indexOf(name) >= 0 ? name : 'general';
    if (tab !== 'seasons') editing = null;
    document.getElementById('screen-settings').setAttribute('data-tab', tab);
    TABS.forEach(function (t) {
      var b = document.getElementById(TAB_IDS[t]);
      b.classList.toggle('is-selected', t === tab);
      b.setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    document.getElementById('settings-desc').textContent = DESC[tab];
    var grid = document.getElementById('settings-grid');
    grid.__shift = 0; grid.style.transform = '';
    renderGeneral(); renderSky(); renderAppOrder(); renderApps(); renderSeasons(); renderSummary();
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
      document.getElementById('stab-sky').addEventListener('click', function () { setTab('sky'); });
      document.getElementById('stab-apps').addEventListener('click', function () { setTab('apps'); });
      document.getElementById('stab-seasons').addEventListener('click', function () { setTab('seasons'); });
      global.Nav.onChange(onFocusChange);
      if (global.ServerStatus) global.ServerStatus.onChange(renderSummary);
      setTab('general');
    },
    setTab: setTab,
    /** Back while editing a birthday: close the editor instead of leaving Settings. */
    back: function () { if (tab === 'seasons' && editing) { closeEditor(editing.index >= 0 ? 'bday:' + editing.index : null); return true; } return false; },
    tab: function () { return tab; },
    render: function () { setTab(tab); }
  };
})(window);
