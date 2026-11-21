/* Minimal QR code encoder (byte mode, error correction level M, versions 1–10: up to 213 bytes),
   for the phone-setup link in Settings → Servers. No dependencies; checked against zbarimg.
   QR.matrix(text) → array of rows of booleans (true = dark), without the quiet zone.
   QR.draw(canvas, text, px) draws it with a 4-module quiet zone, dark on white. */
(function (global) {
  'use strict';

  // Level M: [EC codewords per block, [blocks, data codewords]...] for versions 1–10.
  var EC_M = [null,
    [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]],
    [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  // ---------- GF(256) and Reed–Solomon ----------
  var EXP = [], LOG = [];
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function rsGenerator(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var next = [];
      for (var j = 0; j <= g.length; j++) next[j] = (g[j] || 0) ^ (j > 0 ? mul(g[j - 1], EXP[i]) : 0);
      g = next;
    }
    return g; // highest degree first: g[0] = 1
  }
  function rsRemainder(data, n) {
    var g = rsGenerator(n), r = data.slice();
    for (var k = 0; k < n; k++) r.push(0);
    for (var i = 0; i < data.length; i++) {
      var c = r[i];
      if (c) for (var j = 0; j < g.length; j++) r[i + j] ^= mul(g[j], c);
    }
    return r.slice(data.length);
  }

  // ---------- Data codewords ----------
  function utf8(text) {
    var out = [], s = unescape(encodeURIComponent(text));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }
  function capacity(v) { var e = EC_M[v], n = 0; for (var i = 1; i < e.length; i++) n += e[i][0] * e[i][1]; return n; }

  function codewords(bytes, v) {
    var bits = [], cap = capacity(v) * 8;
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4);                              // byte mode
    put(bytes.length, v < 10 ? 8 : 16);     // character count
    bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, cap - bits.length)); // terminator
    while (bits.length % 8) bits.push(0);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
    for (var pad = 0; data.length < cap / 8; pad++) data.push(pad % 2 ? 0x11 : 0xEC);
    // Split into blocks, add error correction, interleave.
    var e = EC_M[v], blocks = [], ecs = [], pos = 0;
    for (var g = 1; g < e.length; g++) {
      for (var k = 0; k < e[g][0]; k++) {
        var blk = data.slice(pos, pos + e[g][1]); pos += e[g][1];
        blocks.push(blk); ecs.push(rsRemainder(blk, e[0]));
      }
    }
    var out = [], maxLen = 0;
    blocks.forEach(function (b) { maxLen = Math.max(maxLen, b.length); });
    for (i = 0; i < maxLen; i++) blocks.forEach(function (b) { if (i < b.length) out.push(b[i]); });
    for (i = 0; i < e[0]; i++) ecs.forEach(function (c) { out.push(c[i]); });
    return out;
  }

  // ---------- Matrix ----------
  function bch(value, poly, polyBits) {
    var v = value << (polyBits - 1);
    for (var i = 31; i >= polyBits - 1; i--) if ((v >>> i) & 1) v ^= poly << (i - (polyBits - 1));
    return (value << (polyBits - 1)) | v;
  }

  function build(v, cw, mask) {
    var n = 17 + 4 * v, m = [], fixed = [], r, c, i;
    for (r = 0; r < n; r++) { m.push([]); fixed.push([]); for (c = 0; c < n; c++) { m[r][c] = false; fixed[r][c] = false; } }
    function set(row, col, dark) { if (row >= 0 && row < n && col >= 0 && col < n) { m[row][col] = dark; fixed[row][col] = true; } }

    // Finder patterns + separators
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (p) {
      for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
        var inR = dr >= 0 && dr <= 6, inC = dc >= 0 && dc <= 6;
        var dark = inR && inC && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        set(p[0] + dr, p[1] + dc, dark);
      }
    });
    // Timing patterns
    for (i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    // Alignment patterns
    var al = ALIGN[v];
    al.forEach(function (ar) {
      al.forEach(function (ac) {
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === n - 7) || (ar === n - 7 && ac === 6)) return;
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) {
          set(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      });
    });
    // Dark module and reserved format/version areas (filled in below)
    set(n - 8, 8, true);
    for (i = 0; i < 9; i++) { if (!fixed[8][i]) set(8, i, false); if (!fixed[i][8]) set(i, 8, false); }
    for (i = 0; i < 8; i++) { set(8, n - 1 - i, false); set(n - 1 - i, 8, false); }
    set(n - 8, 8, true);
    if (v >= 7) for (i = 0; i < 18; i++) { set(Math.floor(i / 3), n - 11 + i % 3, false); set(n - 11 + i % 3, Math.floor(i / 3), false); }

    // Data, zigzag from the bottom right, two columns at a time, skipping the timing column.
    var bitIdx = 0, total = cw.length * 8, up = true;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var k = 0; k < n; k++) {
        r = up ? n - 1 - k : k;
        for (var j = 0; j < 2; j++) {
          c = right - j;
          if (fixed[r][c]) continue;
          var bit = bitIdx < total ? (cw[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1 : 0;
          bitIdx++;
          m[r][c] = !!bit !== maskBit(mask, r, c);
        }
      }
      up = !up;
    }

    // Format information (level M = 00)
    var fmt = bch((0 << 3) | mask, 0x537, 11) ^ 0x5412;
    function fb(k) { return ((fmt >>> k) & 1) === 1; }
    for (i = 0; i <= 5; i++) m[i][8] = fb(i);          // first copy, around the top-left finder
    m[7][8] = fb(6); m[8][8] = fb(7); m[8][7] = fb(8);
    for (i = 9; i < 15; i++) m[8][14 - i] = fb(i);
    for (i = 0; i < 8; i++) m[8][n - 1 - i] = fb(i);   // second copy: top-right…
    for (i = 8; i < 15; i++) m[n - 15 + i][8] = fb(i); // …and bottom-left
    m[n - 8][8] = true;
    // Version information (v ≥ 7)
    if (v >= 7) {
      var ver = bch(v, 0x1F25, 13);
      for (i = 0; i < 18; i++) {
        var vb = ((ver >>> i) & 1) === 1;
        m[Math.floor(i / 3)][n - 11 + i % 3] = vb;
        m[n - 11 + i % 3][Math.floor(i / 3)] = vb;
      }
    }
    return m;
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return (r * c) % 2 + (r * c) % 3 === 0;
      case 6: return ((r * c) % 2 + (r * c) % 3) % 2 === 0;
      default: return ((r + c) % 2 + (r * c) % 3) % 2 === 0;
    }
  }

  // Standard penalty score, to pick the mask that's easiest to read.
  function penalty(m) {
    var n = m.length, score = 0, r, c, i, dark = 0;
    for (var pass = 0; pass < 2; pass++) {
      for (r = 0; r < n; r++) {
        var run = 1;
        for (c = 1; c <= n; c++) {
          var same = c < n && (pass ? m[c][r] === m[c - 1][r] : m[r][c] === m[r][c - 1]);
          if (same) run++; else { if (run >= 5) score += run - 2; run = 1; }
        }
      }
    }
    for (r = 0; r < n - 1; r++) for (c = 0; c < n - 1; c++) {
      if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
    }
    var pat = [true, false, true, true, true, false, true, false, false, false, false];
    for (r = 0; r < n; r++) for (c = 0; c <= n - 11; c++) {
      var a = true, b = true, a2 = true, b2 = true;
      for (i = 0; i < 11; i++) {
        if (m[r][c + i] !== pat[i]) a = false;
        if (m[r][c + i] !== pat[10 - i]) b = false;
        if (m[c + i][r] !== pat[i]) a2 = false;
        if (m[c + i][r] !== pat[10 - i]) b2 = false;
      }
      score += 40 * ((a ? 1 : 0) + (b ? 1 : 0) + (a2 ? 1 : 0) + (b2 ? 1 : 0));
    }
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (m[r][c]) dark++;
    score += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return score;
  }

  function matrix(text) {
    var bytes = utf8(text), v;
    for (v = 1; v <= 10; v++) if (capacity(v) >= bytes.length + (v < 10 ? 2 : 3)) break;
    if (v > 10) throw new Error('QR: text too long');
    var cw = codewords(bytes, v), best = null, bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var m = build(v, cw, mask), s = penalty(m);
      if (s < bestScore) { bestScore = s; best = m; }
    }
    return best;
  }

  function draw(canvas, text, px) {
    var m = matrix(text), n = m.length, q = 4, size = (n + 2 * q) * px;
    canvas.width = canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (m[r][c]) ctx.fillRect((c + q) * px, (r + q) * px, px, px);
    return size;
  }

  global.QR = { matrix: matrix, draw: draw };
})(typeof window !== 'undefined' ? window : this);
