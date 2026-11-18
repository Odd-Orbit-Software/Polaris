/* Starfield, tuned on the TV (webOS 6 renders at 4K, devicePixelRatio 2):
   - 260 still stars painted once onto a canvas;
   - 60 twinkling stars drawn on ONE canvas, repainted 30×/s (one layer: measured 57–58 fps with
     zero stutters, vs 52 fps for 60 separately animated star elements);
   - 6 logo-style sparkles (cheap: measured no cost).
   No drift: it cost little but looked like jumping on the TV. */
(function (global) {
  'use strict';

  var BASE_STARS = 260;
  var TWINKLE_STARS = 60;
  var TWINKLE_FPS = 30;
  var SPARKLES = [
    { x: 31, y: 7, s: 22, c: '#F2C078' }, { x: 58, y: 4, s: 14, c: '#8B7CF6' }, { x: 74, y: 40, s: 16, c: '#8B7CF6' },
    { x: 92, y: 30, s: 20, c: '#F2C078' }, { x: 49, y: 92, s: 12, c: '#8B7CF6' }, { x: 6, y: 52, s: 12, c: '#BFE9EA' }
  ];
  var COLORS = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#D9D2FF', '#BFE9EA', '#F2C078'];

  function rng(seed) {
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  }

  function paintBase(canvas, rnd) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    for (var i = 0; i < BASE_STARS; i++) {
      var r = rnd() < 0.85 ? 0.5 + rnd() * 0.7 : 1.1 + rnd() * 0.8;
      var x = rnd() * w, y = rnd() * h;
      ctx.globalAlpha = 0.25 + rnd() * 0.45;
      ctx.fillStyle = COLORS[Math.floor(rnd() * COLORS.length)];
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Twinkle: all twinkling stars on one canvas ----------
  // OLED-safe mode (idle screen): stars fade fully to black between twinkles and move to a new
  // random spot every cycle, so no pixel stays lit.
  var tw = { canvas: null, ctx: null, stars: [], raf: 0, last: 0, roaming: false };

  function buildTwinkles(rnd, w, h) {
    var list = [];
    for (var i = 0; i < TWINKLE_STARS; i++) {
      list.push({
        x: rnd() * w, y: rnd() * h,
        r: rnd() < 0.7 ? 0.9 + rnd() * 0.6 : 1.4 + rnd() * 0.8,
        color: COLORS[Math.floor(rnd() * COLORS.length)],
        period: 2500 + rnd() * 4500, phase: rnd() * Math.PI * 2
      });
    }
    return list;
  }

  function drawTwinkles(now) {
    tw.raf = global.requestAnimationFrame(drawTwinkles);
    if (now - tw.last < 1000 / TWINKLE_FPS - 2) return;
    tw.last = now;
    var ctx = tw.ctx;
    ctx.clearRect(0, 0, tw.canvas.width, tw.canvas.height);
    var floor = tw.roaming ? 0 : 0.12;
    for (var i = 0; i < tw.stars.length; i++) {
      var s = tw.stars[i];
      var turns = now / s.period + s.phase / (Math.PI * 2);
      var cycle = Math.floor(turns);
      if (tw.roaming && cycle !== s.cycle) { // star is at its darkest: move it
        s.x = Math.random() * tw.canvas.width;
        s.y = Math.random() * tw.canvas.height;
      }
      s.cycle = cycle;
      var a = floor + (0.95 - floor) * (0.5 - 0.5 * Math.cos(turns * Math.PI * 2));
      ctx.fillStyle = s.color;
      ctx.globalAlpha = a * 0.25; // soft glow
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = a;        // bright core
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function startTwinkle() {
    global.cancelAnimationFrame(tw.raf);
    tw.raf = global.requestAnimationFrame(drawTwinkles);
  }

  function stopTwinkle() { global.cancelAnimationFrame(tw.raf); }

  function addSparkles(layer) {
    var ns = 'http://www.w3.org/2000/svg';
    SPARKLES.forEach(function (k, i) {
      var svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'sparkle');
      svg.setAttribute('width', k.s); svg.setAttribute('height', k.s); svg.setAttribute('viewBox', '0 0 24 24');
      svg.style.left = k.x + '%'; svg.style.top = k.y + '%';
      svg.style.animationDuration = (4 + i * 0.7).toFixed(1) + 's';
      svg.style.animationDelay = (-i * 1.3).toFixed(1) + 's';
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', 'M12 1 L14 10 L23 12 L14 14 L12 23 L10 14 L1 12 L10 10 Z');
      p.setAttribute('fill', k.c);
      svg.appendChild(p);
      layer.appendChild(svg);
    });
  }

  global.Sky = {
    init: function () {
      var rnd = rng(7);
      paintBase(document.getElementById('sky-base'), rnd);
      tw.canvas = document.getElementById('sky-twinkle');
      tw.ctx = tw.canvas.getContext('2d');
      tw.stars = buildTwinkles(rnd, tw.canvas.width, tw.canvas.height);
      addSparkles(document.getElementById('sky-sparkles'));
      startTwinkle();
      document.body.addEventListener('polaris:screen', function (e) { tw.roaming = e.detail === 'idle'; });
      // Nothing to draw while another app is in front.
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) stopTwinkle(); else startTwinkle();
      });
    }
  };
})(window);
