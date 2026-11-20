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
    if (fx.on) drawFx(ctx, now);
  }

  // ---------- Seasonal effects (seasons.js), drawn in the same loop on the same canvas ----------
  // snow / confetti / petals fall; geminids / perseids are occasional shooting stars;
  // fireworks are rockets that burst. Counts kept small: the canvas is 1920×1080 at dpr 2.
  var W = 1920, H = 1080;
  var FALL = {
    snow: { n: 80, colors: ['#FFFFFF', '#FFFFFF', '#D9D2FF', '#BFE9EA'], size: [2, 4.6], vy: [22, 58], sway: 18, shape: 'flake', alpha: [0.5, 0.95] },
    confetti: { n: 56, colors: ['#8B7CF6', '#59C3C3', '#F2C078', '#F48FB1', '#FFFFFF'], size: [5, 9], vy: [55, 105], sway: 26, shape: 'rect', alpha: [0.8, 1] },
    petals: { n: 36, colors: ['#F8BBD9', '#D9D2FF', '#FFF3B0', '#FFFFFF'], size: [4, 7], vy: [24, 48], sway: 34, shape: 'petal', alpha: [0.6, 0.9] }
  };
  var METEORS = { geminids: [6000, 14000], perseids: [2500, 8000] }; // ms between shooting stars
  var FIREWORK_COLORS = ['#8B7CF6', '#59C3C3', '#F2C078', '#F48FB1', '#FFFFFF'];
  var fx = { on: false, kinds: [], flakes: [], meteors: [], nextMeteor: 0, rockets: [], sparks: [], nextRocket: 0, prev: 0 };

  // Pre-drawn glow + core sprites: one drawImage per particle is much cheaper on the TV than two arcs.
  var SPRITE_R = 16, sprites = {};
  function sprite(color, core) {
    var key = color + core;
    if (sprites[key]) return sprites[key];
    var c = document.createElement('canvas');
    c.width = c.height = SPRITE_R * 2;
    var g = c.getContext('2d');
    g.fillStyle = color;
    g.globalAlpha = 0.3; g.beginPath(); g.arc(SPRITE_R, SPRITE_R, SPRITE_R, 0, 6.2832); g.fill();
    g.globalAlpha = 1; g.beginPath(); g.arc(SPRITE_R, SPRITE_R, SPRITE_R * core, 0, 6.2832); g.fill();
    sprites[key] = c;
    return c;
  }
  function blob(ctx, color, core, x, y, r) { ctx.drawImage(sprite(color, core), x - r, y - r, r * 2, r * 2); }

  function between(r) { return r[0] + Math.random() * (r[1] - r[0]); }

  function setEffects(kinds) {
    kinds = kinds || [];
    fx.kinds = kinds;
    fx.on = kinds.length > 0;
    fx.flakes = []; fx.meteors = []; fx.rockets = []; fx.sparks = [];
    fx.nextMeteor = 0; fx.nextRocket = 0; fx.prev = 0;
    kinds.forEach(function (k) {
      var cfg = FALL[k];
      if (!cfg) return;
      for (var i = 0; i < cfg.n; i++) {
        fx.flakes.push({ cfg: cfg, x: Math.random() * W, y: Math.random() * H, s: between(cfg.size), vy: between(cfg.vy),
          a: between(cfg.alpha), c: cfg.colors[Math.floor(Math.random() * cfg.colors.length)],
          ph: Math.random() * 6.3, spin: (Math.random() - 0.5) * 4, rot: Math.random() * 6.3 });
      }
    });
    if (!fx.on && tw.ctx) tw.ctx.clearRect(0, 0, W, H);
  }

  function drawFx(ctx, now) {
    var dt = fx.prev ? Math.min(0.1, (now - fx.prev) / 1000) : 0;
    fx.prev = now;
    var t = now / 1000, i, p;

    for (i = 0; i < fx.flakes.length; i++) {
      p = fx.flakes[i];
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.y > H + 12) { p.y = -12; p.x = Math.random() * W; }
      var x = p.x + Math.sin(t * 0.8 + p.ph) * p.cfg.sway;
      ctx.globalAlpha = p.a;
      if (p.cfg.shape === 'flake') { // soft halo + core, so snow doesn't read as stars
        blob(ctx, p.c, 0.53, x, p.y, p.s * 1.9);
      } else {
        ctx.fillStyle = p.c;
        var co = Math.cos(p.rot), si = Math.sin(p.rot);
        if (p.cfg.shape === 'rect') {
          ctx.setTransform(co, si, -si, co, x, p.y);
          ctx.fillRect(-p.s / 2, -p.s * 0.8, p.s, p.s * 1.6 * Math.abs(Math.cos(p.rot * 1.7)) + 1);
        } else {
          ctx.setTransform(co, si, -si * 0.55, co * 0.55, x, p.y);
          ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 6.2832); ctx.fill();
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Shooting stars: a bright head and a fading tail, heading down and to the left.
    fx.kinds.forEach(function (k) {
      var gap = METEORS[k];
      if (!gap) return;
      if (!fx.nextMeteor) fx.nextMeteor = now + between([800, gap[0]]);
      if (now >= fx.nextMeteor) {
        var ang = (155 + Math.random() * 25) * Math.PI / 180;
        fx.meteors.push({ x: 300 + Math.random() * 1500, y: 20 + Math.random() * 380, vx: Math.cos(ang) * 1100, vy: Math.sin(ang) * 1100,
          born: now, life: 650 + Math.random() * 450, len: 140 + Math.random() * 120 });
        fx.nextMeteor = now + between(gap);
      }
    });
    for (i = fx.meteors.length - 1; i >= 0; i--) {
      p = fx.meteors[i];
      var age = (now - p.born) / p.life;
      if (age >= 1) { fx.meteors.splice(i, 1); continue; }
      var hx = p.x + p.vx * (now - p.born) / 1000, hy = p.y + p.vy * (now - p.born) / 1000;
      var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      var tx = hx - p.vx / sp * p.len, ty = hy - p.vy / sp * p.len;
      var fade = age < 0.15 ? age / 0.15 : 1 - (age - 0.15) / 0.85;
      var g = ctx.createLinearGradient(hx, hy, tx, ty);
      g.addColorStop(0, 'rgba(255,255,255,' + fade + ')');
      g.addColorStop(0.3, 'rgba(191,233,234,' + fade * 0.5 + ')');
      g.addColorStop(1, 'rgba(139,124,246,0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    }

    // Fireworks: a rocket climbs, then bursts into sparks that fall and fade.
    if (fx.kinds.indexOf('fireworks') >= 0) {
      if (!fx.nextRocket) fx.nextRocket = now + 600;
      if (now >= fx.nextRocket) {
        // Burst where the home screen has open sky: the band along the top, or above the planet.
        var right = Math.random() < 0.5;
        var tx2 = right ? 1380 + Math.random() * 460 : 160 + Math.random() * 1600;
        var ty2 = right ? 150 + Math.random() * 240 : 60 + Math.random() * 130;
        fx.rockets.push({ x: tx2 + (Math.random() - 0.5) * 120, y: H + 10, tx: tx2, ty: ty2, born: now, dur: 900 + Math.random() * 400,
          c: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)] });
        fx.nextRocket = now + 1400 + Math.random() * 2400;
      }
      for (i = fx.rockets.length - 1; i >= 0; i--) {
        p = fx.rockets[i];
        var k2 = (now - p.born) / p.dur;
        if (k2 >= 1) {
          var n = 48;
          for (var j = 0; j < n; j++) {
            var a2 = j / n * 6.2832 + Math.random() * 0.1, v = 150 + Math.random() * 190;
            fx.sparks.push({ x: p.tx, y: p.ty, vx: Math.cos(a2) * v, vy: Math.sin(a2) * v, born: now, life: 1300 + Math.random() * 700,
              c: Math.random() < 0.8 ? p.c : '#FFFFFF' });
          }
          fx.rockets.splice(i, 1);
          continue;
        }
        var e = 1 - Math.pow(1 - k2, 2);
        var rx = p.x + (p.tx - p.x) * e, ry = p.y + (p.ty - p.y) * e;
        ctx.globalAlpha = 1; blob(ctx, '#FFF3D6', 0.43, rx, ry, 7);
        ctx.globalAlpha = 0.4; blob(ctx, '#FFF3D6', 0.43, rx, ry + 14, 4.6);
      }
      for (i = fx.sparks.length - 1; i >= 0; i--) {
        p = fx.sparks[i];
        var age2 = (now - p.born) / p.life;
        if (age2 >= 1) { fx.sparks.splice(i, 1); continue; }
        p.vx *= 1 - 1.2 * dt; p.vy = p.vy * (1 - 1.2 * dt) + 70 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        var fa = 1 - age2 * age2;
        ctx.globalAlpha = fa; blob(ctx, p.c, 0.43, p.x, p.y, 7);
      }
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
    setEffects: setEffects,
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
        if (document.hidden) stopTwinkle(); else { fx.prev = 0; startTwinkle(); }
      });
    }
  };
})(window);
