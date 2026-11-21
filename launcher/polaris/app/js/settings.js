/* Settings: General (launcher options) and Show & hide apps. */
(function (global) {
  'use strict';

  var Catalog = global.Catalog, Store = global.Store, Platform = global.Platform;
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
    servers: 'Where Continue and Just added come from. Details are tested, then kept only on the TV.',
    apps: 'Hidden apps stay installed. They just won’t appear on your launcher.',
    seasons: 'On someone’s birthday Orbi dresses up and the welcome screen says happy birthday.'
  };
  var TABS = ['general', 'sky', 'servers', 'apps', 'seasons'];
  var TAB_IDS = { general: 'stab-general', sky: 'stab-sky', servers: 'stab-servers', apps: 'stab-apps', seasons: 'stab-seasons' };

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

  function row(key, name, hint, group) {
    var r = document.createElement('button');
    r.type = 'button';
    r.className = 'setting-row focusable';
    r.setAttribute('data-group', group || 'settings-seasons');
    r.setAttribute('data-key', key);
    r.innerHTML = '<span><span class="setting-name"></span><span class="setting-hint"></span></span>';
    r.querySelector('.setting-name').textContent = name;
    r.querySelector('.setting-hint').textContent = hint;
    return r;
  }

  function stepperRow(key, name, choices, value, label, onSet, group, hint) {
    var r = row(key, name, hint || 'Left or right to change', group);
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

  // ---------- Servers (Phase 7.8): set up Jellyfin, Navidrome, Audiobookshelf on the TV or by phone ----------
  // Details go straight to the helper service (tested, then saved root-only); this page never
  // keeps passwords or tokens, and the service never sends them back.
  var SERVERS = [
    { id: 'jellyfin', name: 'Jellyfin', user: 'username', secret: 'password', what: 'Films and shows' },
    { id: 'navidrome', name: 'Navidrome', user: 'username', secret: 'password', what: 'Music' },
    { id: 'audiobookshelf', name: 'Audiobookshelf', user: null, secret: 'token', what: 'Audiobooks and podcasts' }
  ];
  var srv = { list: null, editing: null, pairing: null, busy: false, pollTimer: null };
  var SG = 'settings-servers';

  function serverById(id) { for (var i = 0; i < SERVERS.length; i++) if (SERVERS[i].id === id) return SERVERS[i]; return null; }
  function hostOf(url) { var m = /^https?:\/\/([^\/:]+)/i.exec(url || ''); return m ? m[1] : url; }

  function loadServers() {
    if (!Platform.isWebOS) { srv.list = srv.list || { jellyfin: { url: 'https://jellyfin.example.com', username: 'me', hasSecret: true }, navidrome: null, audiobookshelf: null }; renderServers(); return; }
    Platform.service('getServers').then(function (r) { srv.list = r.servers || {}; renderServers(); })
      .catch(function () { srv.list = {}; renderServers(); });
  }

  function renderServers(focusKey) {
    var list = document.getElementById('settings-servers');
    var focused = focusKey || focusKeyOf(global.Nav.current());
    list.textContent = '';
    if (srv.pairing) renderPairing(list);
    else if (srv.editing) renderServerEditor(list);
    else renderServerList(list);
    refocus(list, focused);
    if (tab === 'servers' && document.body.getAttribute('data-screen') === 'settings' &&
        !(global.Nav.current() && list.contains(global.Nav.current())) && focusKey) {
      var first = list.querySelector('.focusable');
      if (first) global.Nav.focus(first);
    }
    renderSummary();
  }

  function renderServerList(list) {
    var status = global.ServerStatus ? global.ServerStatus.states() : {};
    SERVERS.forEach(function (sv) {
      var c = srv.list ? srv.list[sv.id] : null;
      var hint = !srv.list ? 'Checking…' : !c ? sv.what + ' · not set up'
        : hostOf(c.url) + ' · ' + (status[sv.id] && !status[sv.id].up ? 'not responding' : status[sv.id] ? 'connected' : 'set up');
      var r = row('srv:' + sv.id, sv.name, hint, SG);
      if (c && status[sv.id] && !status[sv.id].up) r.classList.add('is-warning');
      var act = document.createElement('span'); act.className = 'row-action'; act.textContent = c ? 'Edit' : 'Set up';
      r.appendChild(act);
      r.addEventListener('click', function () { openServerEditor(sv.id); });
      list.appendChild(r);
    });
    var phone = row('srv:phone', 'Set up with your phone', 'Scan a QR code and paste addresses, passwords and tokens on your phone', SG);
    var pa = document.createElement('span'); pa.className = 'row-action'; pa.textContent = 'Show code';
    phone.appendChild(pa);
    phone.addEventListener('click', startPairing);
    list.appendChild(phone);
    list.appendChild(stepperRow('srv:jfapp', 'Open Jellyfin items in', ['moonfin', 'jellyfin'], Store.get('jellyfinApp') === 'jellyfin' ? 'jellyfin' : 'moonfin',
      function (v) { return v === 'jellyfin' ? 'Jellyfin' : 'Moonfin'; },
      function (v) { Store.set('jellyfinApp', v); renderServers(); }, SG, 'Left or right to change · for Continue and Just added'));
    list.appendChild(stepperRow('srv:absapp', 'Open audiobooks in', ['voxfolio', 'tonalo'], Store.get('audiobookApp') === 'tonalo' ? 'tonalo' : 'voxfolio',
      function (v) { return v === 'tonalo' ? 'Tonalo' : 'Vox Folio'; },
      function (v) { Store.set('audiobookApp', v); renderServers(); }, SG, 'Left or right to change · Vox Folio opens the book itself; podcasts use Tonalo'));
  }

  // ----- On-TV editor -----
  function openServerEditor(id) {
    var sv = serverById(id), c = (srv.list && srv.list[id]) || {};
    srv.editing = { id: id, url: c.url || '', username: c.username || '', secret: '', hasSecret: !!c.hasSecret, exists: !!c.url };
    renderServers('srv-edit:url');
  }
  function closeServerEditor() { var id = srv.editing && srv.editing.id; srv.editing = null; renderServers(id ? 'srv:' + id : 'srv:jellyfin'); }

  function inputRow(key, label, value, type, placeholder, onInput) {
    var r = document.createElement('div');
    r.className = 'setting-row focusable name-row';
    r.tabIndex = -1;
    r.setAttribute('data-group', SG);
    r.setAttribute('data-key', key);
    r.innerHTML = '<span><span class="setting-name"></span><span class="setting-hint">Press OK to type</span></span>';
    r.querySelector('.setting-name').textContent = label;
    var input = document.createElement('input');
    input.type = type; input.className = 'name-input server-input'; input.value = value;
    input.setAttribute('aria-label', label); input.placeholder = placeholder || '';
    input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocomplete', 'off'); input.spellcheck = false;
    input.addEventListener('input', function () { onInput(input.value); });
    input.addEventListener('focus', function () { r.classList.add('is-typing'); });
    input.addEventListener('blur', function () { r.classList.remove('is-typing'); });
    r.appendChild(input);
    r.addEventListener('click', function (ev) {
      if (ev.target === input) return;
      input.focus();
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (err) { /* not supported */ }
    });
    return r;
  }

  function renderServerEditor(list) {
    var e = srv.editing, sv = serverById(e.id);
    list.appendChild(inputRow('srv-edit:url', sv.name + ' address', e.url, 'url', 'https://' + sv.id + '.example.com', function (v) { e.url = v; }));
    if (sv.user) list.appendChild(inputRow('srv-edit:user', 'User name', e.username, 'text', '', function (v) { e.username = v; }));
    list.appendChild(inputRow('srv-edit:secret', sv.secret === 'token' ? 'API token' : 'Password', '', 'password',
      e.hasSecret ? 'Saved · type to replace' : '', function (v) { e.secret = v; }));
    var actions = document.createElement('div');
    actions.className = 'bday-actions';
    function action(key, label, cls, fn) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = cls + ' focusable';
      btn.setAttribute('data-group', SG + '-actions');
      btn.setAttribute('data-key', key);
      btn.textContent = label;
      btn.addEventListener('click', fn);
      actions.appendChild(btn);
      return btn;
    }
    global.Nav.remember(SG + '-actions', action('srv-edit:save', srv.busy ? 'Testing…' : 'Test & save', 'done-btn', saveServerNow));
    if (e.exists) action('srv-edit:remove', 'Remove', 'ghost-btn', removeServerNow);
    action('srv-edit:cancel', 'Cancel', 'ghost-btn', closeServerEditor);
    list.appendChild(actions);
  }

  function saveServerNow() {
    var e = srv.editing, sv = serverById(e.id);
    if (srv.busy) return;
    var payload = { name: e.id, url: e.url.trim() };
    if (sv.user) payload[sv.user] = e.username.trim();
    if (e.secret) payload[sv.secret] = e.secret;
    if (!Platform.isWebOS) { global.Polaris.toast('Would test and save ' + sv.name); return; }
    srv.busy = true; renderServers('srv-edit:save');
    global.Polaris.toast('Testing ' + sv.name + '…');
    Platform.service('saveServer', payload).then(function (r) {
      srv.busy = false; srv.list = r.servers || srv.list; srv.editing = null;
      global.Polaris.toast(sv.name + ' connected and saved');
      afterServersChanged();
      renderServers('srv:' + sv.id);
    }).catch(function (err) {
      srv.busy = false;
      global.Polaris.toast(err.message || 'Couldn’t save');
      renderServers('srv-edit:save');
    });
  }

  function removeServerNow() {
    var e = srv.editing, sv = serverById(e.id);
    if (!Platform.isWebOS) { srv.editing = null; renderServers('srv:' + sv.id); return; }
    Platform.service('removeServer', { name: e.id }).then(function (r) {
      srv.list = r.servers || srv.list; srv.editing = null;
      global.Polaris.toast(sv.name + ' removed');
      afterServersChanged();
      renderServers('srv:' + sv.id);
    }).catch(function (err) { global.Polaris.toast(err.message || 'Couldn’t remove'); });
  }

  function afterServersChanged() {
    global.Home.loadShelves(true);
    if (global.ServerStatus) global.ServerStatus.recheck();
  }

  // ----- Phone setup: QR code for a page the helper serves on the home network -----
  function startPairing() {
    if (!Platform.isWebOS) { srv.pairing = { url: 'http://192.0.2.10:8730/s/demo-code-for-the-browser', expires: Date.now() + 600000, saved: [], errors: {} }; renderServers('srv-pair:done'); return; }
    Platform.service('startPairing').then(function (r) {
      srv.pairing = r.pairing; renderServers('srv-pair:done'); pollPairing();
    }).catch(function (err) { global.Polaris.toast(err.message || 'Couldn’t start phone setup'); });
  }
  function pollPairing() {
    clearTimeout(srv.pollTimer);
    if (!srv.pairing) return;
    srv.pollTimer = setTimeout(function () {
      Platform.service('pairingStatus').then(function (r) {
        if (!srv.pairing) return;
        srv.list = r.servers || srv.list;
        var p = r.pairing || {};
        var before = srv.pairing.saved.length;
        if (p.open) srv.pairing = p;
        else { srv.pairing.closed = p.closed || { reason: 'closed' }; srv.pairing.saved = (p.closed && p.closed.saved) || srv.pairing.saved; }
        if (srv.pairing.saved.length !== before) afterServersChanged();
        updatePairingStatus();
        if (p.open) pollPairing();
      }).catch(pollPairing);
    }, 2000);
  }
  function stopPairing() {
    clearTimeout(srv.pollTimer);
    var was = srv.pairing;
    srv.pairing = null;
    if (was && !was.closed && Platform.isWebOS) Platform.service('stopPairing').catch(function () {});
    renderServers('srv:phone');
  }

  function renderPairing(list) {
    var box = document.createElement('div');
    box.className = 'pair-box';
    var canvas = document.createElement('canvas');
    canvas.className = 'pair-qr';
    try { global.QR.draw(canvas, srv.pairing.url, 7); } catch (err) { /* link too long: the text below still works */ }
    box.appendChild(canvas);
    var text = document.createElement('div');
    text.className = 'pair-text';
    text.innerHTML = '<strong>Scan with your phone’s camera</strong>' +
      '<span>Your phone must be on the same Wi-Fi as the TV. Fill in your servers on the page that opens; each one is tested before it’s saved.</span>' +
      '<span class="pair-url"></span><span class="pair-status" id="pair-status" role="status"></span>';
    text.querySelector('.pair-url').textContent = srv.pairing.url.replace(/^http:\/\//, '');
    box.appendChild(text);
    list.appendChild(box);
    var actions = document.createElement('div');
    actions.className = 'bday-actions';
    var done = document.createElement('button');
    done.type = 'button'; done.className = 'done-btn focusable';
    done.setAttribute('data-group', SG + '-actions'); done.setAttribute('data-key', 'srv-pair:done');
    done.textContent = 'Close';
    done.addEventListener('click', stopPairing);
    actions.appendChild(done);
    list.appendChild(actions);
    updatePairingStatus();
  }

  function updatePairingStatus() {
    var el = document.getElementById('pair-status');
    if (!el || !srv.pairing) return;
    var p = srv.pairing, saved = (p.saved || []).map(function (id) { return serverById(id).name; });
    var errs = Object.keys(p.errors || {}).map(function (id) { return serverById(id).name + ': ' + p.errors[id]; });
    var msg;
    if (p.closed) {
      msg = p.closed.reason === 'saved' ? 'All set: ' + saved.join(', ') + ' saved. Press Close.'
        : p.closed.reason === 'expired' ? 'The code has expired. Press Close, then show a new one.'
        : 'Phone setup has closed. Press Close.';
    } else {
      var mins = Math.max(1, Math.round((p.expires - Date.now()) / 60000));
      msg = (saved.length ? 'Saved: ' + saved.join(', ') + '. ' : 'Waiting for your phone… ') + (errs.length ? errs.join(' · ') + '. ' : '') +
        'Open for ' + mins + ' more min.';
    }
    el.textContent = msg;
    el.classList.toggle('is-done', !!(p.closed && p.closed.reason === 'saved'));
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
    if (tab !== 'servers') { srv.editing = null; if (srv.pairing) stopPairing(); }
    if (tab === 'servers' && !srv.editing && !srv.pairing) loadServers();
    document.getElementById('screen-settings').setAttribute('data-tab', tab);
    TABS.forEach(function (t) {
      var b = document.getElementById(TAB_IDS[t]);
      b.classList.toggle('is-selected', t === tab);
      b.setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    document.getElementById('settings-desc').textContent = DESC[tab];
    var grid = document.getElementById('settings-grid');
    grid.__shift = 0; grid.style.transform = '';
    renderGeneral(); renderSky(); renderServers(); renderAppOrder(); renderApps(); renderSeasons(); renderSummary();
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
      document.getElementById('stab-servers').addEventListener('click', function () { setTab('servers'); });
      document.getElementById('stab-apps').addEventListener('click', function () { setTab('apps'); });
      document.getElementById('stab-seasons').addEventListener('click', function () { setTab('seasons'); });
      global.Nav.onChange(onFocusChange);
      if (global.ServerStatus) global.ServerStatus.onChange(function () { renderSummary(); if (tab === 'servers' && !srv.editing && !srv.pairing) renderServers(); });
      setTab('general');
    },
    setTab: setTab,
    /** Back while editing a birthday: close the editor instead of leaving Settings. */
    back: function () {
      if (tab === 'seasons' && editing) { closeEditor(editing.index >= 0 ? 'bday:' + editing.index : null); return true; }
      if (tab === 'servers' && srv.pairing) { stopPairing(); return true; }
      if (tab === 'servers' && srv.editing) { closeServerEditor(); return true; }
      return false;
    },
    tab: function () { return tab; },
    render: function () { setTab(tab); }
  };
})(window);
