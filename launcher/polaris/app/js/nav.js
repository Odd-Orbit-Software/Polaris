/* Spatial navigation for the TV remote.
   - Left/Right only move within the same visual row (elements that overlap vertically).
   - Up/Down pick the nearest element in that direction, and return to the element that was last
     focused in a row (data-group) when coming back to it.
   Focusable elements: `.focusable`, inside the active `.screen`. */
(function (global) {
  'use strict';

  var current = null;
  var memory = {}; // data-group -> last focused element
  var listeners = [];

  function activeScreen() {
    var id = 'screen-' + document.body.getAttribute('data-screen');
    return document.getElementById(id);
  }

  function isUsable(el) {
    if (!el || !el.isConnected || el.disabled) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function focusables() {
    var screen = activeScreen();
    if (!screen) return [];
    return Array.prototype.slice.call(screen.querySelectorAll('.focusable')).filter(isUsable);
  }

  function centre(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

  function setFocus(el) {
    if (!el) return;
    if (current && current !== el) current.classList.remove('is-focused');
    current = el;
    el.classList.add('is-focused');
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    var group = el.getAttribute('data-group');
    if (group) memory[group] = el;
    listeners.forEach(function (fn) { fn(el); });
  }

  function move(dir) {
    var list = focusables();
    if (!list.length) return false;
    if (!current || list.indexOf(current) < 0) { setFocus(list[0]); return true; }

    var from = current.getBoundingClientRect();
    var fc = centre(from);
    var horizontal = dir === 'left' || dir === 'right';
    var best = null, bestScore = Infinity;

    list.forEach(function (el) {
      if (el === current) return;
      var r = el.getBoundingClientRect();
      var c = centre(r);
      var dx = c.x - fc.x, dy = c.y - fc.y;
      var primary, secondary;
      if (horizontal) {
        var overlaps = r.top < from.bottom - 4 && r.bottom > from.top + 4;
        if (!overlaps) return;
        if (dir === 'left' && dx >= -1) return;
        if (dir === 'right' && dx <= 1) return;
        primary = Math.abs(dx); secondary = Math.abs(dy);
      } else {
        if (dir === 'up' && dy >= -1) return;
        if (dir === 'down' && dy <= 1) return;
        primary = Math.abs(dy); secondary = Math.abs(dx);
      }
      var score = primary + secondary * (horizontal ? 4 : 1.5);
      if (score < bestScore) { bestScore = score; best = el; }
    });

    if (!best) return false;

    // Coming back to a row: restore where you were in it.
    if (!horizontal) {
      var group = best.getAttribute('data-group');
      var remembered = group && memory[group];
      if (remembered && remembered !== best && group !== current.getAttribute('data-group') && list.indexOf(remembered) >= 0) {
        best = remembered;
      }
    }
    setFocus(best);
    return true;
  }

  function focusFirst(selector) {
    var screen = activeScreen();
    var el = selector && screen ? screen.querySelector(selector) : null;
    if (!isUsable(el)) el = focusables()[0];
    setFocus(el);
  }

  // Magic Remote / mouse pointer: hovering focuses.
  document.addEventListener('mouseover', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('.focusable') : null;
    if (el && el !== current && focusables().indexOf(el) >= 0) setFocus(el);
  });

  global.Nav = {
    move: move,
    focus: setFocus,
    focusFirst: focusFirst,
    current: function () { return current; },
    forget: function (group) { delete memory[group]; },
    onChange: function (fn) { listeners.push(fn); }
  };
})(window);
