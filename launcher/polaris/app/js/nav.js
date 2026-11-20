/* Spatial navigation for the TV remote.
   - Left/Right only move within the same visual row (elements that overlap vertically).
   - Up/Down only consider elements entirely above/below the current one (so a focused card's
     scale-up can't make its neighbour look "above"), skip items scrolled out of their row's view,
     and return to the element last focused in a row (data-group) when coming back to it.
   - If the focused element disappears (rows get rebuilt), the next move starts from the element
     nearest to where it was — never from the first element on the page.
   Focusable elements: `.focusable`, inside the active `.screen`. */
(function (global) {
  'use strict';

  var current = null;
  var lastRect = null;      // where the focused element was, for recovering lost focus
  var memory = {};          // data-group -> last focused element
  var listeners = [];
  var lastPointerMove = 0;  // real Magic Remote / mouse movement, see the mouseover handler

  function activeScreen() {
    return document.getElementById('screen-' + document.body.getAttribute('data-screen'));
  }

  function isUsable(el) {
    if (!el || !el.isConnected || el.disabled) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // Inside a scrolling row/grid: is the element within the part currently shown?
  function inView(el) {
    var vp = el.closest('.row-viewport, .scroll-viewport');
    if (!vp) return true;
    var r = el.getBoundingClientRect(), v = vp.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return cx > v.left && cx < v.right && cy > v.top && cy < v.bottom;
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
    lastRect = el.getBoundingClientRect();
  }

  function nearestTo(rect, list) {
    var c = centre(rect), best = null, bestD = Infinity;
    list.forEach(function (el) {
      var d = centre(el.getBoundingClientRect());
      var dist = Math.abs(d.x - c.x) + Math.abs(d.y - c.y) * 2;
      if (dist < bestD) { bestD = dist; best = el; }
    });
    return best;
  }

  /** Focus lost (element removed)? Put it back near where it was. Returns true if it recovered. */
  function recover() {
    if (current && current.isConnected) return false;
    var list = focusables();
    if (!list.length) return false;
    setFocus(lastRect ? nearestTo(lastRect, list) : list[0]);
    return true;
  }

  function move(dir) {
    var list = focusables();
    if (!list.length) return false;
    if (!current || list.indexOf(current) < 0) { recover(); return true; }

    var from = current.getBoundingClientRect();
    var fc = centre(from);
    var horizontal = dir === 'left' || dir === 'right';
    var best = null, bestScore = Infinity;

    // Up/Down go to the nearest row first (TV convention), then the closest item within it.
    if (!horizontal) {
      var gaps = [];
      list.forEach(function (el) {
        if (el === current || !inView(el)) return;
        var r = el.getBoundingClientRect();
        var gap = dir === 'up' ? from.top - r.bottom : r.top - from.bottom;
        if (gap >= -4) gaps.push({ el: el, gap: gap, dx: Math.abs(centre(r).x - fc.x) });
      });
      if (!gaps.length) return false;
      var nearest = Math.min.apply(null, gaps.map(function (g) { return g.gap; }));
      gaps.filter(function (g) { return g.gap <= nearest + 40; }).forEach(function (g) {
        if (g.dx < bestScore) { bestScore = g.dx; best = g.el; }
      });
      return finishVertical(best, list);
    }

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
        // Entirely above / below the current element, and not scrolled out of view.
        if (dir === 'up' && r.bottom > from.top + 4) return;
        if (dir === 'down' && r.top < from.bottom - 4) return;
        if (!inView(el)) return;
        primary = Math.abs(dy); secondary = Math.abs(dx);
      }
      var score = primary + secondary * (horizontal ? 4 : 1.5);
      if (score < bestScore) { bestScore = score; best = el; }
    });

    if (!best) return false;
    setFocus(best);
    return true;
  }

  // Coming back to a row: restore where you were in it (if it's still in view).
  function finishVertical(best, list) {
    if (!best) return false;
    // Entering a tab row (tabs switch on focus): land on the selected tab, so moving up or down
    // never changes what's shown by accident.
    if (best.getAttribute('role') === 'tab' && best.parentNode) {
      var selected = best.parentNode.querySelector('[role="tab"].is-selected');
      if (selected && list.indexOf(selected) >= 0) { setFocus(selected); return true; }
    }
    var group = best.getAttribute('data-group');
    var remembered = group && memory[group];
    if (remembered && remembered !== best && group !== current.getAttribute('data-group') &&
        list.indexOf(remembered) >= 0 && inView(remembered)) {
      best = remembered;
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

  // Magic Remote / mouse pointer: hovering focuses — but only after the pointer really moved, so
  // rows sliding under a parked cursor (D-pad scrolling) can't steal focus.
  document.addEventListener('mousemove', function (e) {
    if (e.movementX || e.movementY) lastPointerMove = Date.now();
  }, { passive: true });
  document.addEventListener('mouseover', function (e) {
    if (Date.now() - lastPointerMove > 300) return;
    var el = e.target && e.target.closest ? e.target.closest('.focusable') : null;
    if (el && el !== current && focusables().indexOf(el) >= 0) setFocus(el);
  });

  global.Nav = {
    move: move,
    focus: setFocus,
    focusFirst: focusFirst,
    recover: recover,
    current: function () { return current; },
    forget: function (group) { delete memory[group]; },
    /** Make `el` the one a row returns to (e.g. Save rather than whichever button is nearest). */
    remember: function (group, el) { memory[group] = el; },
    onChange: function (fn) { listeners.push(fn); }
  };
})(window);
