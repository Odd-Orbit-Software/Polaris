/* Input awareness (Phase 7.3): which HDMI devices are on, and what to do when one turns on.
   The TV doesn't push signal changes, so this polls getHDMISignalInfo every few seconds while
   Polaris is on screen (one small Luna call; nothing runs while another app is in front).
   Settings → "When a device turns on": offer to switch (Orbi asks, one OK) / switch / do nothing.
   Testing in a browser: InputWatch.simulate({ 2: true }). */
(function (global) {
  'use strict';

  var Store = global.Store, Platform = global.Platform;
  var POLL_MS = 3000, OFFER_MS = 20000;
  var state = null;            // last poll: { '1': false, '2': true, … }; null = no baseline yet
  var pollTimer = null;
  var offer = null;            // { inp, timer, returnTo } while Orbi is asking

  function screen() { return document.body.getAttribute('data-screen'); }
  function inputFor(n) {
    var list = global.Catalog.inputs();
    for (var i = 0; i < list.length; i++) if (String(list[i].n) === String(n)) return list[i];
    return null;
  }

  function poll() {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, POLL_MS);
    if (document.hidden) return;
    Platform.hdmiSignal().then(update).catch(function () { /* try again next time */ });
  }

  function update(now) {
    var before = state;
    state = now;
    global.Home.setInputsOn(now);
    if (offer && !now[offer.inp.n]) hideOffer(); // turned off again before anyone answered
    if (!before) return; // devices that were already on when Polaris appeared aren't news
    Object.keys(now).forEach(function (n) { if (now[n] && !before[n]) wokeUp(n); });
  }

  function wokeUp(n) {
    var inp = inputFor(n), mode = Store.get('inputWake');
    if (!inp || mode === 'ignore' || screen() === 'splash') return;
    if (mode === 'switch') { hideOffer(); global.Home.openInput(inp.id); return; }
    if (screen() === 'settings') return; // don't interrupt someone changing settings
    if (screen() === 'idle') global.Polaris.show('home');
    showOffer(inp);
  }

  // ---------- Orbi's offer: "PS5 just turned on" [Switch to it] ----------
  function showOffer(inp) {
    var box = document.getElementById('orbi-offer'), btn = document.getElementById('orbi-offer-switch');
    var cur = global.Nav.current();
    hideOffer(true);
    offer = { inp: inp, returnTo: cur !== btn ? cur : null, timer: setTimeout(function () { hideOffer(); }, OFFER_MS) };
    document.getElementById('orbi-offer-text').textContent = inp.name + ' just turned on';
    global.Home.hideTip();
    box.classList.add('is-shown');
    if (global.OrbiReacts) global.OrbiReacts.perk();
    document.getElementById('screen-home').classList.add('offer-shown');
    global.Nav.focus(btn); // one OK switches
  }

  function hideOffer(quiet) {
    if (!offer) return false;
    var btn = document.getElementById('orbi-offer-switch'), back = offer.returnTo;
    clearTimeout(offer.timer);
    offer = null;
    document.getElementById('orbi-offer').classList.remove('is-shown');
    document.getElementById('screen-home').classList.remove('offer-shown');
    if (!quiet && global.Nav.current() === btn) {
      if (back && back.isConnected) global.Nav.focus(back);
      else global.Nav.focusFirst('#row-apps .app-tile');
    }
    return true;
  }

  global.InputWatch = {
    init: function () {
      document.getElementById('orbi-offer-switch').addEventListener('click', function () {
        var inp = offer && offer.inp;
        hideOffer();
        if (inp) global.Home.openInput(inp.id);
      });
      // Back from another app: start a fresh baseline, so a device that turned on meanwhile
      // (probably the one just used) doesn't prompt.
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) { state = null; hideOffer(true); poll(); }
      });
      if (Platform.isWebOS) poll();
    },
    /** Back while Orbi is asking: dismiss the offer. */
    dismiss: function () { return hideOffer(); },
    isOffering: function () { return !!offer; },
    simulate: function (map) { if (!state) state = {}; update(Object.assign({}, state, map)); }
  };
})(window);
