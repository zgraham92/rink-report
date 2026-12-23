/* Skate Scout avatars: soft 3D "clay" portraits drawn as SVG from a small settings object. Plain JavaScript, no build step.
   The shop list (ITEMS) is also copied into the database by scripts/shop_sql.js, which sets the prices people pay. */
(function () {
  'use strict';

  var SKIN = ['#F8DCCB', '#EFC4A4', '#DCA882', '#BD855F', '#8F5D3F', '#5F3C29'];
  var HAIR = ['#2A211C', '#4B3324', '#7B5236', '#B27D47', '#E6CB98', '#C65B2E', '#CFCBC4', '#4371D1', '#DA5C9C'];
  var CLOTH = ['#1B6FB5', '#C8102E', '#16794C', '#F2B705', '#5B2A86', '#222831', '#E8E8E8', '#F47A20'];
  var BG = ['#CFE3F2', '#F7D9C4', '#D7EFD9', '#E8DBF5', '#FFF1B8', '#1B6FB5', '#0F2230', '#C8102E'];
  // Jersey colours: main, trim, accent. Classic hockey colour pairs, with no team names or logos.
  var JERSEY = [
    { name: 'Blue and white', c: ['#00205B', '#FFFFFF', '#00205B'] },
    { name: 'Red and black', c: ['#C8102E', '#111111', '#FFFFFF'] },
    { name: 'Black and gold', c: ['#111111', '#FCB514', '#FFFFFF'] },
    { name: 'Red, white and blue', c: ['#AF1E2D', '#FFFFFF', '#192168'] },
    { name: 'Royal blue', c: ['#0038A8', '#FFFFFF', '#CE1126'] },
    { name: 'Orange and black', c: ['#F74902', '#111111', '#FFFFFF'] },
    { name: 'Green and navy', c: ['#00843D', '#041E42', '#FFFFFF'] },
    { name: 'Teal and black', c: ['#006D75', '#111111', '#E9E3D9'] },
    { name: 'Purple and gold', c: ['#4B2E83', '#FDB927', '#FFFFFF'] },
    { name: 'Navy and silver', c: ['#041E42', '#A2AAAD', '#FFFFFF'] },
    { name: 'Maroon and gold', c: ['#6F263D', '#FFB81C', '#FFFFFF'] },
    { name: 'Sky and navy', c: ['#6CACE4', '#041E42', '#FFFFFF'] },
    { name: 'Gold and blue', c: ['#FFB81C', '#002654', '#FFFFFF'] },
    { name: 'White and red', c: ['#F4F4F4', '#C8102E', '#111111'] }
  ];

  // [id, slot, name, price in icebucks]. Price 0 means everyone has it.
  var ITEMS = [
    ['eyes-dots', 'eyes', 'Classic', 0], ['eyes-happy', 'eyes', 'Happy', 0], ['eyes-wink', 'eyes', 'Wink', 15],
    ['eyes-sleepy', 'eyes', 'Sleepy', 15], ['eyes-lashes', 'eyes', 'Lashes', 15], ['eyes-focus', 'eyes', 'Game face', 20],
    ['mouth-smile', 'mouth', 'Smile', 0], ['mouth-grin', 'mouth', 'Big grin', 0], ['mouth-open', 'mouth', 'Cheering', 10],
    ['mouth-tongue', 'mouth', 'Silly', 15], ['mouth-guard', 'mouth', 'Mouthguard', 25], ['mouth-gap', 'mouth', 'Missing tooth', 35],
    ['extra-none', 'extra', 'None', 0], ['extra-freckles', 'extra', 'Freckles', 10], ['extra-bandage', 'extra', 'Bandage', 15],
    ['extra-glasses', 'extra', 'Glasses', 20], ['extra-eyeblack', 'extra', 'Eye black', 25], ['extra-shades', 'extra', 'Shades', 30],
    ['extra-stache', 'extra', 'Moustache', 30], ['extra-beard', 'extra', 'Playoff beard', 40],
    ['hair-short', 'hair', 'Short', 0], ['hair-buzz', 'hair', 'Buzz cut', 0], ['hair-none', 'hair', 'Bald', 0],
    ['hair-curly', 'hair', 'Curly', 15], ['hair-long', 'hair', 'Long', 15], ['hair-pony', 'hair', 'Ponytail', 20],
    ['hair-braids', 'hair', 'Braids', 25], ['hair-afro', 'hair', 'Afro', 25], ['hair-mohawk', 'hair', 'Mohawk', 35],
    ['hair-flow', 'hair', 'Hockey flow', 45],
    ['head-none', 'head', 'Nothing', 0], ['head-headband', 'head', 'Headband', 10], ['head-toque', 'head', 'Toque', 15],
    ['head-cap', 'head', 'Ball cap', 15], ['head-pompom', 'head', 'Pom-pom toque', 20], ['head-backcap', 'head', 'Backwards cap', 20],
    ['head-trapper', 'head', 'Trapper hat', 35], ['head-helmet', 'head', 'Helmet', 40], ['head-cage', 'head', 'Helmet and cage', 60],
    ['head-visor', 'head', 'Helmet and visor', 60], ['head-goalie', 'head', 'Goalie mask', 100], ['head-crown', 'head', 'Crown', 10000],
    ['body-tee', 'body', 'T-shirt', 0], ['body-hoodie', 'body', 'Hoodie', 20], ['body-plaid', 'body', 'Plaid shirt', 25],
    ['body-puffer', 'body', 'Puffer jacket', 30],
    ['body-jersey', 'body', 'Classic jersey', 50], ['body-yoke', 'body', 'Shoulder yoke jersey', 60],
    ['body-chest', 'body', 'Chest stripe jersey', 60], ['body-laceup', 'body', 'Lace-up jersey', 80], ['body-sash', 'body', 'Sash jersey', 80],
    ['patch-none', 'patch', 'No letter', 0], ['patch-a', 'patch', 'Assistant\u2019s A', 50], ['patch-c', 'patch', 'Captain\u2019s C', 75],
    ['item-none', 'item', 'Nothing', 0], ['item-puck', 'item', 'Puck', 10], ['item-bottle', 'item', 'Water bottle', 10],
    ['item-cocoa', 'item', 'Hot chocolate', 15], ['item-foam', 'item', 'Foam finger', 25], ['item-stick', 'item', 'Hockey stick', 30],
    ['item-glove', 'item', 'Hockey glove', 30], ['item-skates', 'item', 'Skates', 40], ['item-medal', 'item', 'Medal', 75],
    ['item-trophy', 'item', 'Big trophy', 200]
  ];
  var BY_ID = {};
  ITEMS.forEach(function (x) { BY_ID[x[0]] = { id: x[0], slot: x[1], name: x[2], price: x[3] }; });
  var SLOTS = ['eyes', 'mouth', 'extra', 'hair', 'head', 'body', 'patch', 'item'];
  var DEFAULT = {
    bg: 0, skin: 1, hairColor: 1, color: 0, jersey: 0, number: '',
    eyes: 'eyes-dots', mouth: 'mouth-smile', extra: 'extra-none', hair: 'hair-short',
    head: 'head-none', body: 'body-tee', patch: 'patch-none', item: 'item-none'
  };
  var RANGES = { bg: BG.length, skin: SKIN.length, hairColor: HAIR.length, color: CLOTH.length, jersey: JERSEY.length };

  function norm(cfg) {
    cfg = cfg || {};
    var c = {};
    Object.keys(DEFAULT).forEach(function (k) {
      var v = cfg[k];
      if (SLOTS.indexOf(k) !== -1) c[k] = BY_ID[v] && BY_ID[v].slot === k ? v : DEFAULT[k];
      else if (RANGES[k]) c[k] = (v >= 0 && v < RANGES[k] && v === Math.floor(v)) ? v : DEFAULT[k];
      else if (k === 'number') c[k] = /^[0-9]{0,2}$/.test(String(v == null ? '' : v)) ? String(v == null ? '' : v) : '';
    });
    return c;
  }
  function isJersey(id) { return /^body-(jersey|yoke|chest|laceup|sash)$/.test(id); }

  // Colour helpers
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) {
    var x = rgb(a), y = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o;
  }
  function shade(h, amt) { return amt < 0 ? mix(h, '#000000', -amt) : mix(h, '#ffffff', amt); }
  function lum(h) { var c = rgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function r2(n) { return Math.round(n * 100) / 100; }
  // Mirror a path drawn with absolute "x y" pairs (M, L, C, Q only) across the middle of the picture.
  function mir(d) { return d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, function (m, x, y) { return r2(120 - x) + ' ' + y; }); }
  var MIRROR = ' transform="matrix(-1 0 0 1 120 0)"';
  var uid = 0;

  // Drawing context: one per picture, so gradient ids never clash when many avatars share a page.
  function Pic(c) {
    this.c = c; this.id = 'av' + (++uid); this.defs = []; this.n = 0; this.soft = {};
    var s = SKIN[c.skin];
    this.skin = {
      s: s,
      hi: mix(s, '#fff7f0', 0.38),
      lo: mix(mix(s, '#b04a35', 0.22), '#1c0b06', 0.2),
      dk: mix(mix(s, '#8a3424', 0.3), '#140704', 0.42),
      blush: mix('#ff6b6f', s, 0.25 + 0.35 * (1 - lum(s))),
      nose: mix(s, '#ef7d6c', 0.28 - 0.12 * (1 - lum(s)))
    };
  }
  Pic.prototype.uid = function () { return this.id + 'x' + (++this.n); };
  Pic.prototype.lin = function (stops, x1, y1, x2, y2) {
    var id = this.uid();
    this.defs.push('<linearGradient id="' + id + '" x1="' + (x1 || 0) + '" y1="' + (y1 || 0) + '" x2="' + (x2 == null ? 0 : x2) + '" y2="' + (y2 == null ? 1 : y2) + '">' + stopList(stops) + '</linearGradient>');
    return 'url(#' + id + ')';
  };
  Pic.prototype.rad = function (stops, cx, cy, r, fx, fy) {
    var id = this.uid();
    this.defs.push('<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '"' + (fx != null ? ' fx="' + fx + '" fy="' + fy + '"' : '') + '>' + stopList(stops) + '</radialGradient>');
    return 'url(#' + id + ')';
  };
  // Same, measured in picture units, so two shapes can share one smooth light.
  Pic.prototype.radU = function (stops, cx, cy, r) {
    var id = this.uid();
    this.defs.push('<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + cx + '" cy="' + cy + '" r="' + r + '">' + stopList(stops) + '</radialGradient>');
    return 'url(#' + id + ')';
  };
  // A soft round glow or shadow (no blur filter needed, so it stays quick on phones).
  Pic.prototype.blob = function (cx, cy, rx, ry, col, op, rot) {
    var k = col + op, g = this.soft[k];
    if (!g) {
      g = this.soft[k] = this.uid();
      this.defs.push('<radialGradient id="' + g + '"><stop offset="0" stop-color="' + col + '" stop-opacity="' + op + '"/><stop offset=".4" stop-color="' + col + '" stop-opacity="' + r2(op * 0.75) + '"/><stop offset=".75" stop-color="' + col + '" stop-opacity="' + r2(op * 0.25) + '"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient>');
    }
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#' + g + ')"' + (rot ? ' transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')"' : '') + '/>';
  };
  Pic.prototype.clip = function (d) {
    var id = this.soft['clip' + d];
    if (!id) { id = this.soft['clip' + d] = this.uid(); this.defs.push('<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>'); }
    return 'url(#' + id + ')';
  };
  Pic.prototype.blur = function (sd) {
    var k = 'blur' + sd;
    if (!this.soft[k]) { this.soft[k] = this.uid(); this.defs.push('<filter id="' + this.soft[k] + '" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + sd + '"/></filter>'); }
    return 'url(#' + this.soft[k] + ')';
  };
  function stopList(a) {
    return a.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('');
  }
  // Clay fill: lit from the upper left, darker toward the edges.
  function clay(P, col, cx, cy, r) {
    return P.rad([[0, mix(col, '#ffffff', 0.3)], [0.5, col], [0.85, shade(col, -0.22)], [1, shade(col, -0.38)]], cx == null ? 0.4 : cx, cy == null ? 0.32 : cy, r || 0.78);
  }

  // Shapes shared by every look
  var HEAD = 'M60 15 C78.6 15 90 28 90 46 C90 60 86.6 71.6 79 79.4 C73.8 84.6 67.4 87.4 60 87.4 C52.6 87.4 46.2 84.6 41 79.4 C33.4 71.6 30 60 30 46 C30 28 41.4 15 60 15 Z';
  var NECK = 'M48 72 L48 94 C52 98 68 98 72 94 L72 72 Z';
  var TORSO = 'M-4 124 C-4 109 9 100.4 31 97.8 C41 96.6 46.4 94.8 48.6 91.4 L71.4 91.4 C73.6 94.8 79 96.6 89 97.8 C111 100.4 124 109 124 124 Z';
  var EAR = 'M31.6 50 C27.6 46.6 22.6 48 22.8 54.8 C23 61.4 26.8 66.6 32.4 66.4 Z';

  function background(P) {
    var b = BG[P.c.bg];
    return '<rect width="120" height="120" fill="' + P.rad([[0, mix(b, '#ffffff', 0.28)], [0.55, b], [1, shade(b, -0.22)]], 0.5, 0.42, 0.75) + '"/>';
  }

  function neckAndHead(P) {
    var k = P.skin, h = '';
    // neck, with the head's shadow falling on it
    h += '<path d="' + NECK + '" fill="' + P.lin([[0, k.lo], [0.45, k.s], [1, k.lo]], 0, 0, 1, 0) + '"/>';
    h += '<g clip-path="' + P.clip(NECK) + '">' + P.blob(60, 84, 17, 9, k.dk, 0.85) + '</g>';
    return h;
  }
  function ears(P) {
    var k = P.skin, f = clay(P, k.s, 0.55, 0.4, 0.8), inner = 'M29.6 52.6 C27 51 25.4 53 25.8 56.4 C26.2 59.6 28 62 30.6 62.2';
    var one = '<path d="' + EAR + '" fill="' + f + '"/>' +
      '<path d="' + inner + '" fill="none" stroke="' + k.lo + '" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>' +
      P.blob(28.6, 57.4, 2.6, 4, k.blush, 0.45);
    return one + '<g' + MIRROR + '>' + one + '</g>';
  }
  function face(P) {
    var k = P.skin, h = '';
    h += '<path d="' + HEAD + '" fill="' + P.rad([[0, k.hi], [0.42, k.s], [0.8, mix(k.s, k.lo, 0.65)], [1, k.lo]], 0.46, 0.38, 0.68) + '"/>';
    h += '<g clip-path="' + P.clip(HEAD) + '">';
    h += P.blob(60, 30, 18, 10, '#ffffff', 0.22); // forehead sheen
    h += P.blob(47.5, 53.5, 8.5, 6, k.lo, 0.35) + P.blob(72.5, 53.5, 8.5, 6, k.lo, 0.35); // eye sockets
    h += P.blob(42.5, 67, 8, 5.8, k.blush, 0.55) + P.blob(77.5, 67, 8, 5.8, k.blush, 0.55); // rosy cheeks
    h += P.blob(41.5, 63.5, 3.2, 2, '#ffffff', 0.3) + P.blob(76.5, 63.5, 3.2, 2, '#ffffff', 0.22);
    h += P.blob(60, 84.5, 9, 3, '#ffffff', 0.18); // chin
    h += '</g>';
    return h;
  }
  function nose(P) {
    var k = P.skin;
    return P.blob(60, 69.2, 7, 2.6, k.dk, 0.45) +
      P.blob(60.4, 58, 2.4, 6, '#ffffff', 0.18) +
      '<ellipse cx="60" cy="64.6" rx="5.6" ry="4.6" fill="' + P.rad([[0, mix(k.nose, '#ffffff', 0.25)], [0.55, k.nose], [1, mix(k.nose, k.lo, 0.6)]], 0.42, 0.35, 0.7) + '"/>' +
      '<path d="M55.6 66.6 C56.4 68.4 58 68.6 58.8 67.8 M64.4 66.6 C63.6 68.4 62 68.6 61.2 67.8" fill="none" stroke="' + k.dk + '" stroke-width=".9" stroke-linecap="round" opacity=".5"/>' +
      P.blob(58.4, 62.6, 2, 1.4, '#ffffff', 0.75);
  }

  // Eyes: drawn for the eye on the left, then mirrored.
  function eyeOpen(P, lid, lashes) {
    var k = P.skin, cx = 47.5, cy = 55;
    var h = '<ellipse cx="' + cx + '" cy="' + cy + '" rx="4.3" ry="4.7" fill="' + P.rad([[0, '#ffffff'], [0.7, '#f4eeea'], [1, '#d9cdc6']], 0.5, 0.6, 0.6) + '"/>';
    h += '<circle cx="' + (cx + 0.3) + '" cy="' + (cy + 0.5) + '" r="3.5" fill="' + P.rad([[0, '#7a5236'], [0.55, '#4a2f1f'], [1, '#1d120b']], 0.45, 0.55, 0.6) + '"/>';
    h += '<circle cx="' + (cx + 0.3) + '" cy="' + (cy + 0.6) + '" r="1.7" fill="#0d0806"/>';
    // eyelid: the skin over the top of the eye
    var ly = cy - 4.9 + lid;
    h += '<path d="M' + (cx - 5) + ' ' + (cy + 0.2) + ' C' + (cx - 5) + ' ' + (cy - 7) + ' ' + (cx + 5) + ' ' + (cy - 7) + ' ' + (cx + 5) + ' ' + (cy + 0.2) +
      ' C' + (cx + 3.4) + ' ' + r2(ly + 0.4) + ' ' + (cx - 3.4) + ' ' + r2(ly + 0.4) + ' ' + (cx - 5) + ' ' + (cy + 0.2) + ' Z" fill="' + P.lin([[0, k.s], [1, mix(k.s, k.lo, 0.5)]]) + '"/>';
    h += '<path d="M' + (cx - 4.6) + ' ' + r2(cy - 0.6 + lid * 0.3) + ' C' + (cx - 3.4) + ' ' + r2(ly + 0.5) + ' ' + (cx + 3.4) + ' ' + r2(ly + 0.5) + ' ' + (cx + 4.7) + ' ' + r2(cy - 0.6 + lid * 0.3) + '" fill="none" stroke="#2a1810" stroke-width="' + (lashes ? 1.5 : 1.05) + '" stroke-linecap="round"/>';
    if (lashes) h += '<path d="M' + (cx - 4.4) + ' ' + r2(cy - 1.4 + lid * 0.3) + ' L' + (cx - 6.6) + ' ' + r2(cy - 3 + lid * 0.3) + ' M' + (cx - 3.2) + ' ' + r2(cy - 3 + lid * 0.3) + ' L' + (cx - 4.8) + ' ' + r2(cy - 5.2 + lid * 0.3) + '" stroke="#2a1810" stroke-width="1" stroke-linecap="round"/>';
    h += '<path d="M' + (cx - 3.6) + ' ' + (cy + 4.4) + ' C' + (cx - 1.4) + ' ' + (cy + 5.6) + ' ' + (cx + 1.6) + ' ' + (cy + 5.6) + ' ' + (cx + 3.8) + ' ' + (cy + 4.2) + '" fill="none" stroke="' + k.lo + '" stroke-width=".8" stroke-linecap="round" opacity=".6"/>';
    return h;
  }
  function eyeShut(P) {
    var k = P.skin;
    return P.blob(47.5, 52.8, 5, 2.6, '#ffffff', 0.22) +
      '<path d="M42.6 55.4 C44.6 51.8 50.4 51.8 52.4 55.4" fill="none" stroke="#2a1810" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M43.4 57.6 C45.6 59 49.6 59 51.6 57.6" fill="none" stroke="' + k.lo + '" stroke-width=".9" stroke-linecap="round" opacity=".55"/>';
  }
  function sparkle(cx) { return '<circle cx="' + (cx - 1.1) + '" cy="54.2" r="1.15" fill="#fff"/><circle cx="' + (cx + 1.5) + '" cy="57.4" r=".5" fill="#fff" opacity=".85"/>'; }
  function eyes(P) {
    var e = P.c.eyes, h = '';
    if (e === 'eyes-happy') return eyeShut(P) + '<g' + MIRROR + '>' + eyeShut(P) + '</g>';
    var lid = e === 'eyes-sleepy' ? 3.8 : e === 'eyes-focus' ? 1.8 : 0;
    var one = eyeOpen(P, lid, e === 'eyes-lashes');
    if (e === 'eyes-wink') return one + '<g' + MIRROR + '>' + eyeShut(P) + '</g>' + sparkle(47.8);
    h += one + '<g' + MIRROR + '>' + one + '</g>';
    if (lid < 3) h += sparkle(47.8) + sparkle(72.8);
    return h;
  }
  function brows(P) {
    var c = P.c, col = c.hairColor >= 7 ? '#3c2a20' : shade(HAIR[c.hairColor], -0.18), d;
    if (c.eyes === 'eyes-focus') d = 'M41.6 44.6 C45 45 49 46.2 52.6 48.6';
    else if (c.eyes === 'eyes-happy' || c.eyes === 'eyes-sleepy') d = 'M41.8 46 C44.6 43.4 49.4 43 52.6 44.6';
    else d = 'M41.6 47 C44.4 44.6 49.4 44.2 52.8 45.8';
    var one = '<path d="' + d + '" fill="none" stroke="' + shade(col, -0.25) + '" stroke-width="3.6" stroke-linecap="round"/>' +
      '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2.8" stroke-linecap="round" transform="translate(0 -.3)"/>' +
      '<path d="' + d + '" fill="none" stroke="' + mix(col, '#ffffff', 0.35) + '" stroke-width=".9" stroke-linecap="round" opacity=".7" transform="translate(.3 -1)"/>';
    return one + '<g' + MIRROR + '>' + one + '</g>';
  }


  // Mouths
  function teeth(P, d, kind) {
    var h = '<path d="' + d + '" fill="' + P.lin([[0, '#5a1f22'], [1, '#2c0d0f']]) + '"/><g clip-path="' + P.clip(d) + '">';
    h += P.blob(60, 83, 9, 5, '#e0707a', 1);
    if (kind === 'mouth-guard') {
      h += '<path d="M46 70 H74 V77.4 C68 79.2 52 79.2 46 77.4 Z" fill="' + P.lin([[0, mix(CLOTH[0], '#ffffff', 0.45)], [1, CLOTH[0]]]) + '"/>';
      h += '<path d="M51 72.6 C56 73.6 64 73.6 69 72.6" stroke="#ffffff" stroke-width="1.2" opacity=".6" fill="none" stroke-linecap="round"/>';
    } else {
      h += '<path d="M46 70 H74 V76.6 C68 78.4 52 78.4 46 76.6 Z" fill="' + P.lin([[0, '#ffffff'], [0.7, '#f5f1ea'], [1, '#ddd4c9']]) + '"/>';
      h += '<path d="M55.2 72 V77.4 M60 72 V77.8 M64.8 72 V77.4" stroke="#e2d9ce" stroke-width=".5"/>';
      if (kind === 'mouth-gap') h += '<path d="M60.3 71 H64.6 V78 H60.3 Z" fill="#3a1214"/>';
      h += P.blob(48.6, 74, 2.6, 4, '#5a1f22', 0.55) + P.blob(71.4, 74, 2.6, 4, '#5a1f22', 0.55);
    }
    return h + '</g>';
  }
  function mouth(P) {
    var k = P.skin, m = P.c.mouth, lip = mix(k.s, '#c8545e', 0.42), h = '';
    var grin = 'M48.4 71 C53.4 72.8 66.6 72.8 71.6 71 C70.8 79.4 65.6 83 60 83 C54.4 83 49.2 79.4 48.4 71 Z';
    switch (m) {
      case 'mouth-grin': case 'mouth-guard': case 'mouth-gap':
        h += P.blob(60, 84.8, 9, 2.4, k.dk, 0.35) + teeth(P, grin, m);
        h += '<path d="' + grin + '" fill="none" stroke="' + lip + '" stroke-width="1.2"/>';
        return h + P.blob(60, 84, 5, 1.2, '#ffffff', 0.35);
      case 'mouth-open':
        var o = 'M60 70 C64.6 70 66.4 73.6 66.2 77.4 C66 81.4 63.4 84 60 84 C56.6 84 54 81.4 53.8 77.4 C53.6 73.6 55.4 70 60 70 Z';
        h += '<path d="' + o + '" fill="' + P.lin([[0, '#4a1719'], [1, '#2a0b0d']]) + '"/><g clip-path="' + P.clip(o) + '">' +
          '<path d="M52 69 H68 V72.8 C64 74 56 74 52 72.8 Z" fill="#f6f2ec"/>' + P.blob(60, 84, 6, 4, '#e0707a', 1) + '</g>';
        return h + '<path d="' + o + '" fill="none" stroke="' + lip + '" stroke-width="1.6"/>' + P.blob(60, 85.6, 3.4, 1, '#ffffff', 0.35);
      case 'mouth-tongue':
        h += '<path d="M51 73 C55 76.4 65 76.4 69 73" fill="none" stroke="#3a1214" stroke-width="1.6" stroke-linecap="round"/>';
        h += '<path d="M55.6 75 C55 80 57.2 83.4 60.4 83.4 C63.6 83.4 65.4 80 64.6 75 C62 76 58.4 76 55.6 75 Z" fill="' + P.rad([[0, '#ff9aa3'], [0.6, '#e9707c'], [1, '#c24f5e']], 0.45, 0.35, 0.7) + '"/>';
        return h + '<path d="M60.2 76.6 V80.6" stroke="#b9485a" stroke-width=".8" stroke-linecap="round"/>' + P.blob(58.4, 79, 1.6, 1.2, '#ffffff', 0.55);
    }
    h += '<path d="M50.6 72.6 C54.6 77.4 65.4 77.4 69.4 72.6" fill="none" stroke="#4a1a1c" stroke-width="1.5" stroke-linecap="round"/>';
    h += P.blob(60, 78.4, 6, 1.8, lip, 0.8) + P.blob(60, 77.8, 3, 0.8, '#ffffff', 0.35);
    return h + P.blob(50.2, 72.2, 1.6, 1.6, k.dk, 0.5) + P.blob(69.8, 72.2, 1.6, 1.6, k.dk, 0.5);
  }

  // Hair. Each style is made of clay clumps: a shaded fill, dark grooves between clumps and shiny ridges.
  function hairTone(P, dim) {
    var col = HAIR[P.c.hairColor];
    if (dim) col = shade(col, -dim);
    return { c: col, hi: mix(col, '#ffffff', 0.36), lo: shade(col, -0.32), dk: shade(col, -0.58) };
  }
  function mass(P, d, t, g, r, l, noRim) {
    l = l || [0.42, 0.25, 0.85];
    var f = l.length > 3 ? P.radU([[0, t.hi], [0.45, t.c], [0.85, t.lo], [1, t.dk]], l[0], l[1], l[2]) : P.rad([[0, t.hi], [0.45, t.c], [0.85, t.lo], [1, t.dk]], l[0], l[1], l[2]);
    var h = '<path d="' + d + '" fill="' + f + '"/><g clip-path="' + P.clip(d) + '">';
    if (g) h += '<path d="' + g + '" fill="none" stroke="' + t.dk + '" stroke-width="3.6" stroke-linecap="round" opacity=".45" filter="' + P.blur(1) + '"/><path d="' + g + '" fill="none" stroke="' + t.dk + '" stroke-width=".7" stroke-linecap="round" opacity=".55"/>';
    if (r) h += '<path d="' + r + '" fill="none" stroke="' + t.hi + '" stroke-width="2.6" stroke-linecap="round" opacity=".55" filter="' + P.blur(0.9) + '"/><path d="' + r + '" fill="none" stroke="#ffffff" stroke-width=".6" stroke-linecap="round" opacity=".4"/>';
    return h + (noRim ? '' : '<path d="' + d + '" fill="none" stroke="' + t.dk + '" stroke-width="3" opacity=".35" filter="' + P.blur(1) + '"/>') + '</g>';
  }
  function castShadow(P, d, dy, op) {
    return '<g clip-path="' + P.clip(HEAD) + '"><path d="' + d + '" fill="' + P.skin.dk + '" opacity="' + (op || 0.42) + '" filter="' + P.blur(1.6) + '" transform="translate(0 ' + (dy || 2.4) + ')"/></g>';
  }
  function balls(P, t, pts, r0, r1) {
    var f = P.rad([[0, t.hi], [0.5, t.c], [1, t.dk]], 0.38, 0.32, 0.7), h = '';
    pts.forEach(function (p, i) { h += '<circle cx="' + r2(p[0]) + '" cy="' + r2(p[1]) + '" r="' + r2(r0 + ((i * 7) % 5) / 4 * (r1 - r0)) + '" fill="' + f + '"/>'; });
    return h;
  }
  function ring(cx, cy, rx, ry, a0, a1, n) {
    var pts = [];
    for (var i = 0; i < n; i++) { var a = Math.PI * (a0 + (a1 - a0) * i / (n - 1)); pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    return pts;
  }
  // A round outline with soft bumps, for curly volume.
  function scallop(cx, cy, rx, ry, n, bump) {
    var d = '', step = 2 * Math.PI / n;
    for (var i = 0; i <= n; i++) {
      var a = i * step, x = r2(cx + Math.cos(a) * rx), y = r2(cy + Math.sin(a) * ry), m = a - step / 2;
      d += i === 0 ? 'M' + x + ' ' + y : ' Q' + r2(cx + Math.cos(m) * (rx + bump)) + ' ' + r2(cy + Math.sin(m) * (ry + bump)) + ' ' + x + ' ' + y;
    }
    return d + ' Z';
  }
  function curlTex(P, d, t) {
    var id = P.uid();
    P.defs.push('<pattern id="' + id + '" width="4.6" height="4.6" patternUnits="userSpaceOnUse"><path d="M.8 2.8 a1.3 1.3 0 1 1 2.2 1" fill="none" stroke="' + t.dk + '" stroke-width=".6" opacity=".5"/><path d="M3.2 .9 a1.1 1.1 0 1 1 .9 1.7" fill="none" stroke="' + t.hi + '" stroke-width=".5" opacity=".35"/></pattern>');
    return '<path d="' + d + '" fill="url(#' + id + ')"/>';
  }
  var AFRO_LIGHT = [48, 14, 50, 'u'];
  function afroFront() {
    var d = 'M28.4 46 C28.4 26.6 40.6 13.4 60 13.4 C79.4 13.4 91.6 26.6 91.6 46 L87.4 50', n = 11;
    for (var i = 1; i <= n; i++) {
      var a = -Math.PI * i / n, m = -Math.PI * (i - 0.5) / n;
      d += ' Q' + r2(60 + Math.cos(m) * 24.6) + ' ' + r2(50 + Math.sin(m) * 20.2) + ' ' + r2(60 + Math.cos(a) * 27.4) + ' ' + r2(50 + Math.sin(a) * 23);
    }
    return d + ' L28.4 46 Z';
  }
  var LONG_L = 'M60 9.6 C48 9.6 34.6 16 31 31 C28.4 42 29 56 28 72 C27.4 82 25 92 21.6 100 C27 102.4 33.4 101.6 37.4 98.8 C36.6 88 36.8 76 36.2 64 C35.6 52 35.4 42 37.8 35 C41.4 26 49 20 58.4 17.6 L60 13 Z';
  var LONG_G = 'M57 13 C48 16 39 24 35 37 C33 50 33.4 70 31 92 M50 13.6 C42 17 35 26 32.4 40';
  var LONG_R = 'M53.6 12.4 C44 16 36.6 25 34 38 M33.6 46 C33.2 62 32.6 80 28.6 96';
  var HAIRS = {
    'hair-short': {
      front: [['M30.4 52 C27.6 36 30.6 21.6 40.2 13.8 C46.4 8.8 53.4 6.6 61 6.6 C70.4 6.6 78.4 9.8 84 16.4 C90.6 24.2 92.2 37 89.6 52 L87.4 52 C87.2 46 86.2 41 84.2 37.6 C82.6 38.4 80.8 38.6 79.2 38.2 C80 35.6 79.6 33 78.6 31.2 C76.4 34.2 72.6 35.6 68.6 35.6 C69.6 33.6 69.8 31.4 69.4 29.6 C66.2 32.6 61 33.6 56.4 32.8 C57.4 31.2 57.8 29.4 57.6 27.8 C53.4 30.6 48 31.4 43.8 30.4 C38.6 33.8 34.4 40 32.6 47 L32.6 52 Z',
        'M44 15 C53 15.6 63 20.6 69.4 29.6 M50 11 C60 11.6 72 18.8 78.6 31.2 M40 19 C46 20.6 53.4 23.4 57.6 27.8 M36 29 C38 33 38.8 37 38.4 42',
        'M42 18 C50 17 58 21 63 27 M53 10 C62 10.4 71 15 76 23 M70 10.8 C78 14 84 20 86 29']]
    },
    'hair-long': {
      back: 'M30 40 C28 22 42 9 60 9 C78 9 92 22 90 40 C91 60 92 82 96 104 L24 104 C28 82 29 60 30 40 Z',
      front: [[LONG_L, LONG_G, LONG_R, [0.62, 0.1, 0.95]], [mir(LONG_L), mir(LONG_G), mir(LONG_R), [0.3, 0.1, 0.95]]]
    },
    'hair-flow': {
      back: 'M32 44 C30 54 29 62 25 68 C22.6 71.6 19 73.4 16 73.4 C19 76.6 24.6 77 28.6 75 C27.6 77.6 26.4 79.4 24.6 80.8 C30.4 81.6 35.6 79 38.6 74.6 C40 72.4 41 69.6 41.6 66 Z M88 44 C90 54 91 62 95 68 C97.4 71.6 101 73.4 104 73.4 C101 76.6 95.4 77 91.4 75 C92.4 77.6 93.6 79.4 95.4 80.8 C89.6 81.6 84.4 79 81.4 74.6 C80 72.4 79 69.6 78.4 66 Z',
      backG: 'M33 50 C31 60 27 68 20 72.6 M36 56 C35 66 32 74 27.6 78.6 M87 50 C89 60 93 68 100 72.6 M84 56 C85 66 88 74 92.4 78.6',
      front: [['M31.6 48 C29.4 34 32 21.6 41 14 C47 9 53.6 7 61 7 C70 7 77.6 10 83 16 C89.4 23 91.2 34 88.4 48 L86.4 48 C85.8 42 84.4 37 82 33 C78 27.4 70.4 23.6 60.4 23.2 C50 23.6 42 27.4 38 33 C35.6 37 34.2 42 33.6 48 Z',
        'M45 26 C43 20 45 14 50.6 10 M53.4 23.8 C52.6 18 55 12.6 60 8.6 M63 23.4 C64 17.8 67.4 12.6 72.4 9.8 M72 25.6 C74.6 20.6 78.6 17 83.4 15.8 M38.6 31 C37.4 26 38.4 21 41.6 17',
        'M40.6 29 C39.4 23 41.6 17 46.6 12.6 M49 25 C48.4 19 51 13 56 9.4 M58.4 23.4 C58.6 17.6 61.6 12 66.4 9 M67.6 24.4 C69.4 19 73.4 14.6 78.4 12.6']]
    },
    'hair-pony': {
      back: 'M82 20 C95 19 102 30 102 46 C102 62 98.6 76 94 88 C92.6 79 90.4 71 87.6 63 C85 55 84 45 84.6 34 Z',
      backG: 'M88 26 C96 34 98 52 95 74 M86 34 C90 46 91 58 91.6 70',
      front: [['M30.8 50 C29.2 30 41.8 12.4 60 12.4 C78.2 12.4 90.8 30 89.2 50 L87.4 50 C86.6 41 84.4 34.6 80.6 30.4 C74.4 25.6 67.4 24.2 60 24.2 C52.6 24.2 45.6 25.6 39.4 30.4 C35.6 34.6 33.4 41 32.6 50 Z',
        'M40 30 C46 22 60 16 80 18 M50 25.6 C58 19.6 68 17 82 20 M62 24.4 C68 21 74 20.6 84 23 M35.6 40 C38 30 46 21 58 15',
        'M44 27 C50 20 62 15.6 78 16.4 M56 24.6 C62 20 70 18.4 82 21.4 M38 34 C41 26 48 19.6 56 16']]
    },
    'hair-braids': {
      front: [['M30.8 52 C29.2 30 41.8 11.8 60 11.8 C78.2 11.8 90.8 30 89.2 52 L87.2 52 C86.8 42 84.4 34.4 80 30 C74 25.2 66.6 24 61 25.4 L60 18 L59 25.4 C53.4 24 46 25.2 40 30 C35.6 34.4 33.2 42 32.8 52 Z',
        'M59 18 C52 18 43 22 38 30 M61 18 C68 18 77 22 82 30 M55 14 C47 16 38 24 35 36 M65 14 C73 16 82 24 85 36',
        'M52 15 C45 18 39 24 36.6 32 M68 15 C75 18 81 24 83.4 32']]
    },
    'hair-mohawk': {
      front: [['M51 32 C49.6 24 50 15 52.6 6.4 C54.6 10.2 56.4 12.6 58.2 13.6 C58.6 8.4 60.4 3.6 63 0.4 C64.2 6 65.8 10.2 67.8 12.8 C69 10.4 71 8.6 73.6 7.6 C72 15 70.4 23 69 32 C63 30.6 57 30.6 51 32 Z',
        'M55 30 C54 22 54.6 14 56 10 M61.4 30 C61 20 62 10 63 3 M66.6 30 C67 24 68.4 16 71 10',
        'M53 29 C52 21 52.4 14 54 9 M59.4 29 C59 20 60 10 61.6 4 M64.6 29 C65.4 22 67 15 69.6 10', [0.35, 0.3, 0.9]]]
    }
  };
  var BUZZ = 'M30.8 50 C29.4 30 42 13.4 60 13.4 C78 13.4 90.6 30 89.2 50 L87.4 50 C86.8 42 84.8 36 81.4 32 C75 28.4 67.6 27.4 60 27.4 C52.4 27.4 45 28.4 38.6 32 C35.2 36 33.2 42 32.6 50 Z';
  function buzz(P, op) {
    var t = hairTone(P), id = P.uid();
    P.defs.push('<pattern id="' + id + '" width="1.8" height="1.8" patternUnits="userSpaceOnUse"><circle cx=".5" cy=".5" r=".35" fill="' + t.dk + '" opacity=".28"/><circle cx="1.4" cy="1.3" r=".3" fill="' + t.hi + '" opacity=".2"/></pattern>');
    return '<g opacity="' + op + '"><path d="' + BUZZ + '" fill="' + P.rad([[0, mix(t.c, P.skin.s, 0.15)], [0.7, t.c], [1, t.lo]], 0.42, 0.3, 0.8) + '" filter="' + P.blur(0.5) + '"/>' +
      '<path d="' + BUZZ + '" fill="url(#' + id + ')"/></g>';
  }
  function hairBack(P) {
    var c = P.c, s = HAIRS[c.hair], h = '';
    if (c.hair === 'hair-curly') {
      var pts = ring(60, 45, 31, 33, 1.02, 1.98, 15).concat([[28, 56], [92, 56], [27.6, 64], [92.4, 64]]);
      return balls(P, hairTone(P, 0.12), pts, 6.2, 7.6);
    }
    if (c.hair === 'hair-afro') {
      var ta = hairTone(P), da = scallop(60, 37, 40.6, 36.4, 26, 2.8);
      return mass(P, da, ta, null, null, AFRO_LIGHT) + curlTex(P, da, ta);
    }
    if (!s || !s.back) return '';
    var dim = hairTone(P, 0.25);
    h += mass(P, s.back, dim, s.backG || null, null, [0.5, 0.2, 0.9]);
    if (c.hair === 'hair-pony') h += '<ellipse cx="85.6" cy="23.6" rx="4.6" ry="3.6" fill="' + clay(P, CLOTH[c.color]) + '" transform="rotate(35 85.6 23.6)"/>';
    return h;
  }
  // Braids hang in front of the shoulders, behind the ears.
  function braids(P) {
    if (P.c.hair !== 'hair-braids') return '';
    var t = hairTone(P), f = P.rad([[0, t.hi], [0.5, t.c], [1, t.dk]], 0.4, 0.3, 0.75), one = '';
    for (var i = 0; i < 7; i++) {
      var y = 60 + i * 7.2, x = 31.6 - i * 0.3;
      one += '<ellipse cx="' + r2(x) + '" cy="' + r2(y) + '" rx="' + r2(4.8 - i * 0.15) + '" ry="4.6" fill="' + f + '" transform="rotate(' + (i % 2 ? 28 : -28) + ' ' + r2(x) + ' ' + r2(y) + ')"/>';
    }
    one += '<rect x="26.6" y="108.4" width="7.4" height="3.6" rx="1.8" fill="' + clay(P, CLOTH[P.c.color]) + '"/>';
    one += '<path d="M27.6 112 C27 116 28.6 120 30.4 121 C32 119.6 33.6 116 33 112 Z" fill="' + f + '"/>';
    return one + '<g' + MIRROR + '>' + one + '</g>';
  }
  function hairFront(P, hatLine) {
    var c = P.c, t = hairTone(P), s = HAIRS[c.hair], h = '';
    var wrap = function (x) { return hatLine ? '<g clip-path="' + P.clip('M0 ' + hatLine + ' H120 V120 H0 Z') + '">' + x + '</g>' : x; };
    switch (c.hair) {
      case 'hair-none': return hatLine ? '' : P.blob(52, 24, 11, 6.5, '#ffffff', 0.35);
      case 'hair-buzz': return wrap(buzz(P, 0.92));
      case 'hair-curly':
        h += castShadow(P, 'M33 44 C34 28 46 20 60 20 C74 20 86 28 87 44 C80 34 70 30 60 30 C50 30 40 34 33 44 Z', 2);
        return wrap(h + balls(P, t, [[36, 34], [42, 26], [50, 21], [60, 19.6], [70, 21], [78, 26], [84, 34], [38.4, 42], [81.6, 42], [46, 30], [54, 27], [62, 26.4], [70, 28.4], [76.4, 33]], 4.8, 6.2));
      case 'hair-afro':
        var af = afroFront();
        return wrap(castShadow(P, af, 2) + mass(P, af, t, null, null, AFRO_LIGHT, true) + curlTex(P, af, t));
      case 'hair-mohawk': h += buzz(P, 0.35);
    }
    if (!s) return '';
    s.front.forEach(function (p) { h += castShadow(P, p[0]); });
    s.front.forEach(function (p) { h += mass(P, p[0], t, p[1], p[2], p[3]); });
    return wrap(h);
  }

  // Facial hair and other face extras
  var BEARD = 'M30.6 54 C30.4 69 35.6 81.4 45.4 88.8 C50 92.2 55 94 60 94 C65 94 70 92.2 74.6 88.8 C84.4 81.4 89.6 69 89.4 54 C87.6 62 84 68.6 78.6 72 C73.8 68.2 67 66.4 60 66.6 C53 66.4 46.2 68.2 41.4 72 C36 68.6 32.4 62 30.6 54 Z';
  var STACHE = 'M49.4 72 C51 67.2 56.6 66.4 60 68.8 C63.4 66.4 69 67.2 70.6 72 C67.6 70.6 64 70.6 60 72.2 C56 70.6 52.4 70.6 49.4 72 Z';
  function extraUnder(P) {
    if (P.c.extra !== 'extra-beard') return '';
    return mass(P, BEARD, hairTone(P), 'M36 66 C39 76 44 83 50 87 M84 66 C81 76 76 83 70 87 M60 86 V94 M44 74 C47 80 51 84 55 86 M76 74 C73 80 69 84 65 86', 'M38 70 C41 78 46 84 52 88 M82 70 C79 78 74 84 68 88 M57 88 C59 90 61 90 63 88', [0.42, 0.5, 0.75]);
  }
  function stache(P) {
    var e = P.c.extra;
    if (e !== 'extra-stache' && e !== 'extra-beard') return '';
    return mass(P, STACHE, hairTone(P), 'M60 68.8 V72', 'M52 70 C54 68.4 57 68.4 59 69.6 M61 69.6 C63 68.4 66 68.4 68 70', [0.4, 0.3, 0.8]);
  }
  function extraOver(P) {
    var k = P.skin, h = '', one;
    switch (P.c.extra) {
      case 'extra-freckles':
        var dot = mix(k.s, '#7a3a1e', 0.5);
        [[39, 64], [42.6, 62.4], [44, 66.2], [40.4, 68], [46.6, 63.6], [43.2, 69.4], [54.4, 61], [56.6, 59.4]].forEach(function (p, i) {
          h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (0.55 + (i % 3) * 0.15) + '" fill="' + dot + '" opacity=".7"/><circle cx="' + r2(120 - p[0] + (i % 2) * 0.8) + '" cy="' + r2(p[1] + (i % 3) * 0.4) + '" r="' + (0.55 + ((i + 1) % 3) * 0.15) + '" fill="' + dot + '" opacity=".7"/>';
        });
        return h;
      case 'extra-bandage':
        return '<g transform="rotate(-28 77 64)"><rect x="69" y="61.4" width="16" height="6" rx="3" fill="#000" opacity=".18" transform="translate(.6 1.2)"/>' +
          '<rect x="69" y="61.4" width="16" height="6" rx="3" fill="' + P.lin([[0, '#f6d7ae'], [1, '#d9ae78']]) + '"/>' +
          '<rect x="74.2" y="61.4" width="5.6" height="6" fill="' + P.lin([[0, '#efc794'], [1, '#c99a62']]) + '"/>' +
          '<path d="M71 62.6 H83" stroke="#fff" stroke-width=".8" opacity=".5" stroke-linecap="round"/>' +
          '<g fill="#b98a55" opacity=".6"><circle cx="71.4" cy="64.4" r=".35"/><circle cx="72.8" cy="65.6" r=".35"/><circle cx="81.4" cy="64.4" r=".35"/><circle cx="82.8" cy="65.6" r=".35"/></g></g>';
      case 'extra-eyeblack':
        one = '<path d="M41.6 61.6 C45 60.6 50 60.6 53.4 61.6 L52.8 64.8 C49.6 64 45.4 64 42.2 64.8 Z" fill="' + P.lin([[0, '#2a2a2a'], [1, '#0a0a0a']]) + '"/><path d="M43.4 62 C46 61.4 49 61.4 51.6 62" stroke="#fff" stroke-width=".6" opacity=".4" fill="none" stroke-linecap="round"/>';
        return one + '<g' + MIRROR + '>' + one + '</g>';
      case 'extra-glasses':
        one = '<circle cx="47.5" cy="55.4" r="7.4" fill="#ffffff" fill-opacity=".14"/>' +
          '<path d="M43 51.4 L47.4 49.6" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".5"/>' +
          '<circle cx="47.5" cy="55.4" r="7.4" fill="none" stroke="#1f1f22" stroke-width="2.2"/><path d="M41.6 50.8 C43.4 48.6 46 47.8 48.4 48" fill="none" stroke="#8a8f99" stroke-width=".8" stroke-linecap="round"/>' +
          '<path d="M40.2 54 L31.4 51.6" stroke="#1f1f22" stroke-width="1.8" stroke-linecap="round"/>';
        return P.blob(47.5, 63.6, 6, 1.6, k.dk, 0.25) + P.blob(72.5, 63.6, 6, 1.6, k.dk, 0.25) + one + '<g' + MIRROR + '>' + one + '</g>' +
          '<path d="M54.8 54 C57.4 52 62.6 52 65.2 54" fill="none" stroke="#1f1f22" stroke-width="2"/>';
      case 'extra-shades':
        var lens = 'M39.6 51 C44 49.8 51 49.8 55.6 51 C56 56.6 54 61 47.6 61 C41.2 61 39 56.6 39.6 51 Z';
        var lf = P.lin([[0, '#2b3a5a'], [0.5, '#141a26'], [0.8, '#3d2e3f'], [1, '#8a5a4a']]);
        one = '<path d="' + lens + '" fill="' + lf + '"/><path d="M42 53 L45.6 52 M42 56.6 L49.6 53" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".4"/>' +
          '<path d="' + lens + '" fill="none" stroke="#0e0e10" stroke-width="1.4"/><path d="M39.8 51.6 L31.2 50.4" stroke="#0e0e10" stroke-width="2" stroke-linecap="round"/>';
        return P.blob(47.5, 63.6, 7, 1.8, k.dk, 0.3) + P.blob(72.5, 63.6, 7, 1.8, k.dk, 0.3) + one + '<g' + MIRROR + '>' + one + '</g>' +
          '<path d="M55.4 52 C58 50.4 62 50.4 64.6 52" fill="none" stroke="#0e0e10" stroke-width="2"/>';
    }
    return '';
  }

  // Hats and helmets
  function gearColor(c) { return isJersey(c.body) ? JERSEY[c.jersey].c[0] : CLOTH[c.color]; }
  function gearTrim(c) { return isJersey(c.body) ? JERSEY[c.jersey].c[1] : '#ffffff'; }
  function dome(P, d, col) {
    return '<path d="' + d + '" fill="' + clay(P, col, 0.4, 0.28, 0.82) + '"/><g clip-path="' + P.clip(d) + '"><path d="' + d + '" fill="none" stroke="' + shade(col, -0.5) + '" stroke-width="3" opacity=".3" filter="' + P.blur(1) + '"/></g>';
  }
  function toque(P, pom) {
    var c = P.c, col = gearColor(c), lt = gearTrim(c), h = '';
    var crown = 'M33.6 32 C31.8 14 43.6 2.6 60 2.6 C76.4 2.6 88.2 14 86.4 32 Z';
    var cuff = 'M31.4 27.4 C44 23.6 76 23.6 88.6 27.4 C89.8 31 89.8 35.4 88.8 39 C76 35.4 44 35.4 31.2 39 C30.2 35.4 30.2 31 31.4 27.4 Z';
    h += castShadow(P, cuff, 2.6);
    if (pom) {
      h += '<circle cx="60" cy="6.6" r="7.4" fill="' + clay(P, lt, 0.38, 0.32, 0.75) + '"/>';
      for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2; h += '<path d="M' + r2(60 + Math.cos(a) * 3) + ' ' + r2(6.6 + Math.sin(a) * 3) + ' L' + r2(60 + Math.cos(a) * 7) + ' ' + r2(6.6 + Math.sin(a) * 7) + '" stroke="' + shade(lt, -0.25) + '" stroke-width=".7" opacity=".45"/>'; }
    }
    h += dome(P, crown, col);
    var ribs = '';
    for (var x = 38; x <= 82; x += 4.4) ribs += 'M' + r2(x) + ' 30 C' + r2(x + (x - 60) * 0.1) + ' 20 ' + r2(60 + (x - 60) * 0.55) + ' 9 ' + r2(60 + (x - 60) * 0.3) + ' 4 ';
    h += '<g clip-path="' + P.clip(crown) + '"><path d="' + ribs + '" fill="none" stroke="' + shade(col, -0.35) + '" stroke-width="1.3" opacity=".45"/><path d="' + ribs + '" fill="none" stroke="' + mix(col, '#ffffff', 0.35) + '" stroke-width=".6" opacity=".35" transform="translate(-1.2 0)"/></g>';
    h += '<path d="' + cuff + '" fill="' + P.lin([[0, mix(col, '#ffffff', 0.2)], [0.5, col], [1, shade(col, -0.3)]]) + '"/>';
    var cr = '';
    for (var x2 = 33; x2 <= 87; x2 += 2.4) cr += 'M' + r2(x2) + ' ' + r2(25.6 + Math.abs(60 - x2) * 0.06) + ' V' + r2(37.4 + Math.abs(60 - x2) * 0.06) + ' ';
    return h + '<g clip-path="' + P.clip(cuff) + '"><path d="' + cr + '" stroke="' + shade(col, -0.35) + '" stroke-width="1" opacity=".5"/>' +
      '<path d="M28 31.6 C44 28 76 28 92 31.6" stroke="' + lt + '" stroke-width="2.2" fill="none" opacity=".9"/>' + P.blob(44, 29, 10, 3, '#ffffff', 0.3) + '</g>';
  }
  var SHELL = 'M28.4 56 C25.6 30 38.4 6.4 60 6 C81.6 6.4 94.4 30 91.6 56 L85 56.6 C85.4 47 84 41.4 80.6 37.6 C72 34.6 48 34.6 39.4 37.6 C36 41.4 34.6 47 35 56.6 Z';
  function helmet(P, extra) {
    var c = P.c, col = gearColor(c), h = '', ear = 'M27.6 49 L36.4 49.4 L37.6 65 C35 68.2 30.2 68 28.6 64.4 Z';
    h += castShadow(P, SHELL, 2.4);
    h += '<path d="' + ear + '" fill="' + clay(P, col, 0.4, 0.3, 0.9) + '"/><path d="' + mir(ear) + '" fill="' + clay(P, col, 0.4, 0.3, 0.9) + '"/>';
    h += '<circle cx="32.4" cy="58" r="1.6" fill="' + shade(col, -0.55) + '"/><circle cx="87.6" cy="58" r="1.6" fill="' + shade(col, -0.55) + '"/>';
    h += '<path d="' + SHELL + '" fill="' + clay(P, col, 0.38, 0.22, 0.85) + '"/><g clip-path="' + P.clip(SHELL) + '">';
    h += '<path d="M39.4 37.6 C48 34.6 72 34.6 80.6 37.6" fill="none" stroke="' + shade(col, -0.5) + '" stroke-width="3"/>';
    h += '<path d="M38 36 C47 32.6 73 32.6 82 36" fill="none" stroke="' + mix(col, '#ffffff', 0.25) + '" stroke-width="1" opacity=".6"/>';
    h += '<g fill="' + shade(col, -0.6) + '"><rect x="49.4" y="12" width="3.4" height="9" rx="1.7"/><rect x="58.3" y="9.6" width="3.4" height="10" rx="1.7"/><rect x="67.2" y="12" width="3.4" height="9" rx="1.7"/></g>';
    h += '<path d="M36 26 C40 16 48 10.6 57 9.6" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" opacity=".5"/>' + P.blob(44, 18, 6, 3.4, '#ffffff', 0.6, -35) + '</g>';
    if (extra === 'cage') {
      var frame = 'M36.6 44 C35.4 64 42 82.6 54.6 90 C58 91.6 62 91.6 65.4 90 C78 82.6 84.6 64 83.4 44 Z', bars = '';
      [52.4, 60.4, 68.4, 76.4, 84.4].forEach(function (y) { bars += 'M30 ' + y + ' C46 ' + (y + 2.6) + ' 74 ' + (y + 2.6) + ' 90 ' + y + ' '; });
      [43.2, 51.6, 60, 68.4, 76.8].forEach(function (x) { var bx = r2(60 + (x - 60) * 0.62); bars += 'M' + x + ' 40 C' + x + ' 62 ' + bx + ' 80 ' + bx + ' 94 '; });
      h += '<g clip-path="' + P.clip(frame) + '"><path d="' + bars + '" stroke="#000" stroke-opacity=".28" stroke-width="2" fill="none" transform="translate(.8 1.4)"/>' +
        '<path d="' + bars + '" stroke="#9aa3ab" stroke-width="1.5" fill="none"/><path d="' + bars + '" stroke="#f4f7f9" stroke-width=".55" fill="none" transform="translate(-.3 -.35)"/></g>';
      var rim = 'M36.6 44 C35.4 64 42 82.6 54.6 90 C58 91.6 62 91.6 65.4 90 C78 82.6 84.6 64 83.4 44';
      h += '<path d="' + rim + '" stroke="#7f8890" stroke-width="2.6" fill="none"/><path d="' + rim + '" stroke="#eef2f4" stroke-width=".8" fill="none" transform="translate(-.4 -.4)"/>';
      h += '<path d="M52.6 88.4 C55 93 65 93 67.4 88.4 L66.6 94 C63.4 96.6 56.6 96.6 53.4 94 Z" fill="' + P.lin([[0, '#4a4f55'], [1, '#1c1f22']]) + '"/>';
    } else {
      h += '<path d="M33.6 64 C37 74 44 81.6 52 85 M86.4 64 C83 74 76 81.6 68 85" fill="none" stroke="#2c2f33" stroke-width="1.4"/>';
    }
    if (extra === 'visor') {
      var v = 'M33.4 39.6 C46 36.2 74 36.2 86.6 39.6 L85.4 58.4 C76 64.4 44 64.4 34.6 58.4 Z';
      h += '<path d="' + v + '" fill="' + P.lin([[0, '#dff2ff', 0.42], [0.6, '#bfe3fb', 0.22], [1, '#ffffff', 0.32]]) + '"/>';
      h += '<path d="M38 43 L44 41.4 M37.6 50 L52 41.6" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>';
      h += '<path d="' + v + '" fill="none" stroke="#c9d6df" stroke-width="1.2"/><path d="M33.6 40.4 C46 37 74 37 86.4 40.4" fill="none" stroke="#6a7680" stroke-width="2.2"/>';
      h += '<circle cx="35.8" cy="44" r="1.3" fill="#c9d0d6"/><circle cx="84.2" cy="44" r="1.3" fill="#c9d0d6"/>';
    }
    return h;
  }
  function goalie(P) {
    var c = P.c, col = gearColor(c), lt = gearTrim(c), h = '';
    var mask = 'M60 6 C80 6 92 22 92 44 C92 66 86.4 83.6 74.6 91.6 C70.4 94.6 65.4 96.4 60 96.4 C54.6 96.4 49.6 94.6 45.4 91.6 C33.6 83.6 28 66 28 44 C28 22 40 6 60 6 Z';
    var hole = 'M39.4 44 C46 41 74 41 80.6 44 C80.6 64 76 80.4 60 89 C44 80.4 39.4 64 39.4 44 Z';
    h += '<path d="' + mask + '" fill="' + clay(P, '#f4f5f6', 0.4, 0.26, 0.85) + '"/><g clip-path="' + P.clip(mask) + '">';
    h += '<path d="M24 30 C36 18 50 22 60 34 C70 22 84 18 96 30 L96 6 L24 6 Z" fill="' + col + '"/>';
    h += '<path d="M24 31.6 C36 19.6 50 23.6 60 35.6 C70 23.6 84 19.6 96 31.6" fill="none" stroke="' + lt + '" stroke-width="1.8"/>';
    h += '<path d="M28 66 C32 78 38 86 46 90 L40 70 Z" fill="' + col + '"/><path d="' + mir('M28 66 C32 78 38 86 46 90 L40 70 Z') + '" fill="' + col + '"/>';
    h += '<path d="' + mask + '" fill="none" stroke="#000" stroke-width="3" opacity=".22" filter="' + P.blur(1.2) + '"/>';
    h += P.blob(46, 18, 9, 4, '#ffffff', 0.55, -25) + '</g>';
    h += '<path d="' + hole + '" fill="' + P.lin([[0, '#1d2228'], [1, '#2d343c']]) + '"/>';
    h += '<g clip-path="' + P.clip(hole) + '">' + P.blob(47.5, 56, 4, 3, '#000', 0.6) + P.blob(72.5, 56, 4, 3, '#000', 0.6) +
      '<circle cx="47.5" cy="56" r="1.2" fill="#f2efe9" opacity=".8"/><circle cx="72.5" cy="56" r="1.2" fill="#f2efe9" opacity=".8"/></g>';
    var bars = 'M39.4 48 H80.6 M39.6 60 H80.4 M41 72 H79 M44.6 82 H75.4 M50 42 V86 M60 42 V90 M70 42 V86';
    h += '<g clip-path="' + P.clip(hole) + '"><path d="' + bars + '" stroke="#000" stroke-opacity=".35" stroke-width="2" transform="translate(.7 1)"/><path d="' + bars + '" stroke="#b7bec5" stroke-width="1.7"/><path d="' + bars + '" stroke="#f6f8fa" stroke-width=".6" transform="translate(-.3 -.3)"/></g>';
    return h + '<path d="' + hole + '" fill="none" stroke="#a9b0b6" stroke-width="1.6"/>';
  }
  function headwear(P) {
    var c = P.c, col = gearColor(c), lt = gearTrim(c), h = '', d;
    switch (c.head) {
      case 'head-toque': return toque(P, false);
      case 'head-pompom': return toque(P, true);
      case 'head-helmet': return helmet(P, '');
      case 'head-cage': return helmet(P, 'cage');
      case 'head-visor': return helmet(P, 'visor');
      case 'head-goalie': return goalie(P);
      case 'head-headband':
        d = 'M29.8 35 C42 28 78 28 90.2 35 L90.6 43 C78 36 42 36 29.4 43 Z';
        h += castShadow(P, d, 2) + '<path d="' + d + '" fill="' + P.lin([[0, mix(col, '#ffffff', 0.25)], [0.5, col], [1, shade(col, -0.3)]]) + '"/>';
        var rib = '';
        for (var x = 31; x <= 89; x += 1.6) rib += 'M' + r2(x) + ' ' + r2(30 + Math.pow(Math.abs(60 - x) / 30, 2) * 5.6) + ' v8 ';
        return h + '<g clip-path="' + P.clip(d) + '"><path d="' + rib + '" stroke="' + shade(col, -0.3) + '" stroke-width=".6" opacity=".4"/>' +
          '<path d="M29.6 39 C42 32 78 32 90.4 39" fill="none" stroke="' + lt + '" stroke-width="2"/>' + P.blob(46, 32, 10, 2.4, '#ffffff', 0.3) + '</g>';
      case 'head-cap': case 'head-backcap':
        var crown = 'M30.4 40 C29 17 42 6.4 60 6.4 C78 6.4 91 17 89.6 40 Z';
        if (c.head === 'head-cap') h += castShadow(P, 'M29.2 38.4 C42 33.4 78 33.4 90.8 38.4 C93.4 42.4 89 48.6 60 49 C31 48.6 26.6 42.4 29.2 38.4 Z', 4, 0.5);
        else h += castShadow(P, crown, 2);
        h += dome(P, crown, col);
        h += '<g clip-path="' + P.clip(crown) + '"><path d="M60 6.6 C56 16 55 28 55.6 40 M60 6.6 C64 16 65 28 64.4 40 M60 6.6 C47 12 39 24 37 39 M60 6.6 C73 12 81 24 83 39" fill="none" stroke="' + shade(col, -0.45) + '" stroke-width=".8" opacity=".5"/>' +
          '<path d="M30 39 C42 35.6 78 35.6 90 39" fill="none" stroke="' + shade(col, -0.4) + '" stroke-width="2.4" opacity=".5"/></g>';
        h += '<circle cx="60" cy="7.4" r="2.2" fill="' + clay(P, col) + '"/>';
        if (c.head === 'head-cap') {
          var brim = 'M29.2 38.4 C42 33.4 78 33.4 90.8 38.4 C93.4 42.4 89 48.6 60 49 C31 48.6 26.6 42.4 29.2 38.4 Z';
          h += '<path d="' + brim + '" fill="' + P.lin([[0, mix(col, '#ffffff', 0.2)], [0.55, col], [1, shade(col, -0.45)]]) + '"/>';
          h += '<path d="M33 40 C44 36.4 76 36.4 87 40" fill="none" stroke="' + mix(col, '#ffffff', 0.4) + '" stroke-width=".6" stroke-dasharray="1.4 1" opacity=".7"/>' + P.blob(46, 39, 10, 2, '#ffffff', 0.3);
        } else {
          var gap = 'M49 40 C49 31.4 53.6 27.4 60 27.4 C66.4 27.4 71 31.4 71 40 Z';
          h += '<path d="' + gap + '" fill="' + (c.hair === 'hair-none' ? P.skin.s : HAIR[c.hairColor]) + '"/><path d="' + gap + '" fill="none" stroke="' + shade(col, -0.45) + '" stroke-width="1.6"/>';
          h += '<path d="M49.6 34.6 C55 33 65 33 70.4 34.6" fill="none" stroke="' + shade(col, -0.3) + '" stroke-width="1.8"/><rect x="57.6" y="32.6" width="4.8" height="3" rx=".8" fill="#c9cdd2"/>';
        }
        return h;
      case 'head-trapper':
        var fur = '#efe3cf', furF = P.lin([[0, '#fbf4e8'], [1, '#d9c7a8']]);
        var flap = 'M28 36 C26 50 26.2 64 29.6 74.6 C32.6 78 37.4 77.2 38.6 72.6 C37.6 62 37.2 50 37.6 38 Z';
        h += '<path d="' + flap + '" fill="' + clay(P, col, 0.4, 0.3, 0.9) + '"/><path d="' + mir(flap) + '" fill="' + clay(P, col, 0.4, 0.3, 0.9) + '"/>';
        h += '<path d="M28.6 66 C29.4 71 31 75 33.6 76.4 C36 76.6 37.6 75.2 38.2 72.4 C38 70 37.8 68 37.8 66 Z" fill="' + furF + '"/><path d="' + mir('M28.6 66 C29.4 71 31 75 33.6 76.4 C36 76.6 37.6 75.2 38.2 72.4 C38 70 37.8 68 37.8 66 Z') + '" fill="' + furF + '"/>';
        var tdome = 'M31.6 36 C30 14 43 4.4 60 4.4 C77 4.4 90 14 88.4 36 Z';
        h += castShadow(P, tdome, 3) + dome(P, tdome, col);
        h += '<g clip-path="' + P.clip(tdome) + '"><path d="M60 4.4 V36 M45 7.6 C41 16 40 26 41 36 M75 7.6 C79 16 80 26 79 36" fill="none" stroke="' + shade(col, -0.45) + '" stroke-width=".9" opacity=".45"/></g>';
        var band = 'M29.4 30 C42 24.6 78 24.6 90.6 30 C92.4 34.6 91.6 39.4 89.4 42 C78 37 42 37 30.6 42 C28.4 39.4 27.6 34.6 29.4 30 Z';
        h += '<path d="' + band + '" fill="' + furF + '"/>';
        var hairs = '';
        for (var i = 0; i < 34; i++) { var fx = 31 + i * 1.7, fy = 27.6 + Math.pow(Math.abs(60 - fx) / 30, 2) * 3 + (i % 3) * 3; hairs += 'M' + r2(fx) + ' ' + r2(fy) + ' l' + (i % 2 ? 0.8 : -0.8) + ' 2.4 '; }
        return h + '<g clip-path="' + P.clip(band) + '"><path d="' + hairs + '" stroke="#bfa985" stroke-width=".7" stroke-linecap="round" opacity=".7"/>' + P.blob(46, 30, 10, 3, '#ffffff', 0.5) + '</g>';
      case 'head-crown':
        var pts = 'M36.6 24 L34.6 7.4 L45.6 16.4 L52.6 3.6 L60 13.6 L67.4 3.6 L74.4 16.4 L85.4 7.4 L83.4 24 Z';
        var gold = P.lin([[0, '#fff1a8'], [0.35, '#f5c431'], [0.75, '#d99a14'], [1, '#a86e08']], 0, 0, 0.3, 1);
        h += castShadow(P, 'M36.4 22.4 C48 19.6 72 19.6 83.6 22.4 L84.4 31.4 C72 28.6 48 28.6 35.6 31.4 Z', 2);
        h += '<path d="' + pts + '" fill="' + gold + '" stroke="#a86e08" stroke-width=".8" stroke-linejoin="round"/>';
        h += '<path d="M36.4 22.4 C48 19.6 72 19.6 83.6 22.4 L84.4 31.4 C72 28.6 48 28.6 35.6 31.4 Z" fill="' + P.lin([[0, '#ffe07a'], [0.5, '#e2a91d'], [1, '#a86e08']]) + '"/>';
        [[34.6, 7.4], [52.6, 3.6], [67.4, 3.6], [85.4, 7.4]].forEach(function (p) { h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2" fill="' + clay(P, '#f5c431') + '"/>'; });
        [[48, 25.8, '#1B6FB5'], [60, 25, '#C8102E'], [72, 25.8, '#16794C']].forEach(function (g) { h += '<circle cx="' + g[0] + '" cy="' + g[1] + '" r="' + (g[0] === 60 ? 2.8 : 2.2) + '" fill="' + clay(P, g[2], 0.35, 0.3, 0.7) + '"/>'; });
        return h + '<path d="M40 22.6 C50 20.6 60 20.4 70 21" stroke="#fff" stroke-width="1" opacity=".6" fill="none" stroke-linecap="round"/>';
    }
    return '';
  }
  var HAT_LINE = { 'head-toque': 38, 'head-pompom': 38, 'head-helmet': 46, 'head-cage': 46, 'head-visor': 46, 'head-trapper': 40, 'head-cap': 38, 'head-backcap': 39, 'head-goalie': 200 };

  // Clothes
  var CREW = 'M-4 124 C-4 109 9 100.4 31 97.8 C39.6 96.8 45 95.2 47.6 92.4 C52 99.4 68 99.4 72.4 92.4 C75 95.2 80.4 96.8 89 97.8 C111 100.4 124 109 124 124 Z';
  var VEE = 'M-4 124 C-4 109 9 100.4 31 97.8 C39.6 96.8 45 95.2 47.6 92.4 L60 105.6 L72.4 92.4 C75 95.2 80.4 96.8 89 97.8 C111 100.4 124 109 124 124 Z';
  var STRIPE = 'M-6 106 C2 100 10 97.6 19 96.6 L22 104 C14 105.6 7 109 1 114 Z', PIPE = 'M-4 108.6 C3 103.4 10 101 18 100.2 L19 102.4 C11.6 103.4 4.6 106.4 -2.6 111 Z';
  function bodyBack(P) {
    if (P.c.body !== 'body-hoodie') return '';
    var col = CLOTH[P.c.color];
    return '<path d="M32 100 C32 88 41 81.6 49 83 L71 83 C79 81.6 88 88 88 100 Z" fill="' + clay(P, shade(col, -0.12), 0.5, 0.2, 0.9) + '"/>';
  }
  function text(x, y, size, fill, stroke, s) {
    return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="' + size + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width=".8" paint-order="stroke">' + s + '</text>';
  }
  function body(P) {
    var c = P.c, k = P.skin, h = '', b = c.body, jer = isJersey(b);
    var J = JERSEY[c.jersey].c, col = jer ? J[0] : CLOTH[c.color], trim = J[1], acc = J[2];
    var shape = (jer && b !== 'body-laceup') || b === 'body-plaid' ? VEE : CREW;
    h += '<path d="' + TORSO + '" fill="' + k.s + '"/>';
    if (b === 'body-plaid') h += '<path d="M47.6 92.4 L60 105.6 L72.4 92.4 Z" fill="' + P.lin([[0, '#f4f4f4'], [1, '#d6d6d6']]) + '"/>';
    h += '<path d="' + shape + '" fill="' + P.rad([[0, mix(col, '#ffffff', 0.22)], [0.55, col], [1, shade(col, -0.35)]], 0.42, 0.1, 0.9) + '"/>';
    h += '<g clip-path="' + P.clip(shape) + '">';
    if (b === 'body-plaid') {
      var pid = P.uid(), dk = shade(col, -0.45), lt2 = mix(col, '#ffffff', 0.55);
      P.defs.push('<pattern id="' + pid + '" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="3.4" height="9" fill="' + dk + '" opacity=".38"/><rect width="9" height="3.4" fill="' + dk + '" opacity=".38"/><rect x="6.2" width=".7" height="9" fill="' + lt2 + '" opacity=".5"/><rect y="6.2" width="9" height=".7" fill="' + lt2 + '" opacity=".5"/></pattern>');
      h += '<rect x="-4" y="88" width="128" height="36" fill="url(#' + pid + ')"/>';
    }
    if (b === 'body-puffer') {
      [101, 109.6, 118.2].forEach(function (y) {
        h += '<path d="M-4 ' + (y + 6) + ' C30 ' + (y - 1) + ' 90 ' + (y - 1) + ' 124 ' + (y + 6) + '" fill="none" stroke="' + shade(col, -0.5) + '" stroke-width="2.6" opacity=".5" filter="' + P.blur(0.8) + '"/>';
        h += '<path d="M-4 ' + (y + 2) + ' C30 ' + (y - 5) + ' 90 ' + (y - 5) + ' 124 ' + (y + 2) + '" fill="none" stroke="' + mix(col, '#ffffff', 0.4) + '" stroke-width="2.4" opacity=".35" filter="' + P.blur(1) + '"/>';
      });
      h += '<path d="M60 96 V124" stroke="' + shade(col, -0.5) + '" stroke-width="1.4"/>';
    }
    if (b === 'body-jersey' || b === 'body-laceup') h += '<path d="' + STRIPE + '" fill="' + trim + '"/><path d="' + PIPE + '" fill="' + acc + '"/><path d="' + mir(STRIPE) + '" fill="' + trim + '"/><path d="' + mir(PIPE) + '" fill="' + acc + '"/>';
    if (b === 'body-yoke') h += '<path d="M-6 88 H126 V104 C100 100.4 80 102 60 106 C40 102 20 100.4 -6 104 Z" fill="' + trim + '"/><path d="M-6 104 C20 100.4 40 102 60 106 C80 102 100 100.4 126 104" fill="none" stroke="' + acc + '" stroke-width="1.6"/>';
    if (b === 'body-chest') h += '<path d="M-6 103.4 C30 101.4 90 101.4 126 103.4 V111 C90 109 30 109 -6 111 Z" fill="' + trim + '"/><path d="M-6 104.6 C30 102.6 90 102.6 126 104.6 M-6 109.8 C30 107.8 90 107.8 126 109.8" fill="none" stroke="' + acc + '" stroke-width=".9"/>';
    if (b === 'body-sash') h += '<path d="M0 101 L16 97.6 L100 126 L76 126 Z" fill="' + trim + '"/><path d="M8 99.4 L88 126" stroke="' + acc + '" stroke-width="1.4"/>';
    h += P.blob(60, 92, 20, 7, '#000000', 0.35);
    h += P.blob(26, 103, 12, 4, '#ffffff', 0.2) + P.blob(94, 103, 12, 4, '#ffffff', 0.12);
    h += '<path d="M28 124 C30 114 33 106 37 100 M92 124 C90 114 87 106 83 100" fill="none" stroke="' + shade(col, -0.4) + '" stroke-width="3" opacity=".25" filter="' + P.blur(1.2) + '"/>';
    h += '</g>';
    var neck2 = 'M47.6 92.4 C52 99.4 68 99.4 72.4 92.4';
    if (shape === VEE && jer) {
      var v = 'M46.6 91.6 L60 106 L73.4 91.6';
      h += '<path d="' + v + '" fill="none" stroke="' + shade(trim, -0.3) + '" stroke-width="4.6" stroke-linejoin="round"/><path d="' + v + '" fill="none" stroke="' + trim + '" stroke-width="3.4" stroke-linejoin="round" transform="translate(0 -.4)"/>';
    } else if (b === 'body-plaid') {
      var flap = 'M46.8 91.4 L60 105.8 L53.4 109.6 L42.4 96.4 Z';
      h += '<path d="' + flap + '" fill="' + clay(P, col, 0.3, 0.2, 1) + '"/><path d="' + mir(flap) + '" fill="' + clay(P, col, 0.3, 0.2, 1) + '"/>';
      h += '<path d="' + flap + '" fill="none" stroke="' + shade(col, -0.45) + '" stroke-width=".7"/><path d="' + mir(flap) + '" fill="none" stroke="' + shade(col, -0.45) + '" stroke-width=".7"/>';
      h += '<circle cx="60" cy="111.6" r="1.4" fill="' + clay(P, '#eeeeee') + '"/><circle cx="60" cy="119" r="1.4" fill="' + clay(P, '#eeeeee') + '"/>';
    } else if (b === 'body-hoodie') {
      h += '<path d="M44.6 91.4 C47 100.4 53 105 60 106.6 C67 105 73 100.4 75.4 91.4" fill="none" stroke="' + shade(col, -0.15) + '" stroke-width="5" stroke-linecap="round"/>';
      h += '<path d="M44.6 91.4 C47 100.4 53 105 60 106.6 C67 105 73 100.4 75.4 91.4" fill="none" stroke="' + mix(col, '#ffffff', 0.25) + '" stroke-width="1.2" stroke-linecap="round" transform="translate(0 -1.6)"/>';
      h += '<path d="M55.4 104.4 C55 108 54.6 112 54.4 116.4 M64.6 104.4 C65 108 65.4 112 65.6 116.4" stroke="#f2f2f2" stroke-width="1.5" stroke-linecap="round" fill="none"/>';
      h += '<rect x="53.4" y="115.6" width="2" height="3.6" rx=".8" fill="#9aa0a6"/><rect x="64.6" y="115.6" width="2" height="3.6" rx=".8" fill="#9aa0a6"/>';
    } else if (b === 'body-puffer') {
      var coll = 'M46.6 84 C46 90 46.4 94 47.4 96.6 C53 100 67 100 72.6 96.6 C73.6 94 74 90 73.4 84 C67 87 53 87 46.6 84 Z';
      h += '<path d="' + coll + '" fill="' + clay(P, col, 0.4, 0.3, 0.9) + '"/><path d="M60 86.6 V99" stroke="' + shade(col, -0.55) + '" stroke-width="1.4"/>';
      h += '<rect x="58.4" y="93" width="3.2" height="6" rx="1.2" fill="' + clay(P, '#c9cdd2') + '"/>';
    } else if (b === 'body-laceup') {
      h += '<path d="' + neck2 + '" fill="none" stroke="' + shade(trim, -0.3) + '" stroke-width="4.4" stroke-linecap="round"/><path d="' + neck2 + '" fill="none" stroke="' + trim + '" stroke-width="3.2" stroke-linecap="round" transform="translate(0 -.4)"/>';
      h += '<path d="M60 98.6 V108.6" stroke="' + shade(col, -0.55) + '" stroke-width="1.6"/>';
      h += '<path d="M57.4 100 L62.6 103.2 M62.6 100 L57.4 103.2 M57.6 104.4 L62.4 107.4 M62.4 104.4 L57.6 107.4" stroke="' + (acc === col ? trim : acc) + '" stroke-width="1" stroke-linecap="round"/>';
    } else {
      h += '<path d="' + neck2 + '" fill="none" stroke="' + shade(col, -0.25) + '" stroke-width="3.4" stroke-linecap="round"/><path d="' + neck2 + '" fill="none" stroke="' + mix(col, '#ffffff', 0.25) + '" stroke-width="1" stroke-linecap="round" transform="translate(0 -1)"/>';
    }
    if (jer && c.number) h += text(60, b === 'body-chest' ? 119.4 : 118.6, 12, trim, acc, c.number);
    if (jer && c.patch !== 'patch-none') h += text(80, 111, 9.5, trim, acc, c.patch === 'patch-c' ? 'C' : 'A');
    return h;
  }

  // Things to hold or wear
  function item(P) {
    var c = P.c, J = JERSEY[c.jersey].c, h = '';
    switch (c.item) {
      case 'item-puck':
        return '<g transform="translate(94 96) scale(1.25) rotate(-14) translate(-94 -96)"><path d="M83 93 V99.6 C83 103.4 105 103.4 105 99.6 V93 Z" fill="' + P.lin([[0, '#3a3a3a'], [0.5, '#151515'], [1, '#2b2b2b']], 0, 0, 1, 0) + '"/>' +
          '<path d="M85 95 V101 M88.4 95.6 V102.2 M92 96 V102.6 M96 96 V102.6 M99.6 95.6 V102.2 M103 95 V101" stroke="#000" stroke-width=".6" opacity=".6"/>' +
          '<ellipse cx="94" cy="93" rx="11" ry="3.6" fill="' + P.rad([[0, '#4a4a4a'], [1, '#141414']], 0.4, 0.3, 0.8) + '"/><path d="M85.6 92.2 C88 90.4 93 90 97 90.4" stroke="#fff" stroke-width=".8" opacity=".35" fill="none" stroke-linecap="round"/></g>';
      case 'item-bottle':
        return '<rect x="86" y="84" width="14" height="30" rx="5" fill="' + P.lin([[0, '#5aa0e0'], [0.45, '#1B6FB5'], [1, '#0f3f6a']], 0, 0, 1, 0) + '"/>' +
          '<rect x="86" y="93" width="14" height="10" fill="' + P.lin([[0, '#ffffff'], [1, '#cfd6dc']], 0, 0, 1, 0) + '"/>' +
          '<rect x="88" y="78.6" width="10" height="6.4" rx="2" fill="' + P.lin([[0, '#444'], [1, '#111']], 0, 0, 1, 0) + '"/><rect x="91.4" y="73.6" width="3.2" height="5.4" rx="1.4" fill="#e9ecef"/>' +
          '<path d="M88.6 87 V110" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>';
      case 'item-cocoa':
        return '<path d="M100.6 89 C107.6 89 107.8 99.4 100 99.8" fill="none" stroke="' + shade(CLOTH[1], -0.2) + '" stroke-width="3"/>' +
          '<path d="M82 86 H102 L100.6 104 C100.4 106.6 98 108 95.4 108 H88.6 C86 108 83.6 106.6 83.4 104 Z" fill="' + P.lin([[0, '#e8475e'], [0.5, '#C8102E'], [1, '#7e0a1d']], 0, 0, 1, 0) + '"/>' +
          '<ellipse cx="92" cy="86" rx="10" ry="2.8" fill="' + P.rad([[0, '#8a5432'], [1, '#4e2b17']], 0.5, 0.4, 0.6) + '"/>' +
          '<rect x="87" y="83.4" width="3.6" height="3" rx=".8" fill="#fdfbf7"/><rect x="93.6" y="83" width="3.6" height="3" rx=".8" fill="#f3eee6"/>' +
          '<path d="M86 90 V104" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".4"/>' +
          '<path d="M88 80 C86.6 77 89 75.4 87.6 72.4 M95 80 C93.6 77 96 75.4 94.6 72.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".75"/>';
      case 'item-foam':
        var hand = 'M80 124 L80 92 C80 88.6 82.4 86.6 85.4 86.6 L85.4 64 C85.4 60.6 87.6 58.6 90.4 58.6 C93.2 58.6 95.4 60.6 95.4 64 L95.4 86.6 C99 86.6 102 89 102 93 L102 124 Z';
        return '<path d="' + hand + '" fill="' + P.lin([[0, '#ffe066'], [0.5, '#F2B705'], [1, '#b98400']], 0, 0, 1, 0) + '"/>' +
          '<path d="M85.4 92 C88 90.6 93 90.6 95.4 92" stroke="#b98400" stroke-width="1" fill="none" opacity=".6"/>' +
          '<path d="M87.6 64 V84" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".5"/>' + text(91, 103, 9, '#1B6FB5', '#ffffff', '#1');
      case 'item-stick':
        return '<path d="M78 124 L96 36" stroke="' + P.lin([[0, '#e6c08f'], [1, '#a9773f']], 0, 0, 1, 0) + '" stroke-width="5" stroke-linecap="round"/>' +
          '<path d="M77.4 120 L95.4 38" stroke="#fff" stroke-width="1" opacity=".35"/>' +
          '<path d="M93.4 34 C94 29.4 97.4 27.4 101.4 28.6 L109 31.4 C110.4 34.4 108.4 37 105 36.6 L95.6 37 Z" fill="' + P.lin([[0, '#3a3a3a'], [1, '#0e0e0e']]) + '"/>' +
          '<path d="M100 29.6 L98.4 36.6 M103 30.6 L101.6 36.8 M106 31.6 L104.8 36.8" stroke="#ffffff" stroke-width="1.6" opacity=".9"/>' +
          '<path d="M88.6 60 L91 49" stroke="#f4f4f4" stroke-width="5.6"/><path d="M88.6 60 L91 49" stroke="#cfcfcf" stroke-width="5.6" stroke-dasharray=".8 1.6"/>';
      case 'item-glove':
        var cuff = 'M18 104 H42 V116 C42 118 40 120 38 120 H22 C20 120 18 118 18 116 Z';
        var palm = 'M18.6 104.4 L18.6 82 C18.6 77 22 74 26.4 74 L35 74 C39.4 74 42.6 77 42.6 82 L42.6 104.4 Z';
        h += '<g transform="rotate(-8 30 100)"><path d="' + cuff + '" fill="' + clay(P, J[1], 0.4, 0.3, 0.9) + '"/>';
        h += '<path d="' + palm + '" fill="' + clay(P, J[0], 0.38, 0.25, 0.9) + '"/>';
        h += '<path d="M24.6 75 V92 M30.6 74 V92 M36.6 75 V92" stroke="#000" stroke-width="1.2" opacity=".35"/><path d="M18.6 92 H42.6" stroke="' + J[1] + '" stroke-width="2.2"/>';
        h += '<rect x="42" y="88" width="6" height="12" rx="3" fill="' + clay(P, J[0]) + '"/><path d="M21 80 C21 77.6 22.4 76.4 24 76.2" stroke="#fff" stroke-width="1.2" fill="none" opacity=".45" stroke-linecap="round"/></g>';
        return h;
      case 'item-skates':
        h += '<g transform="translate(-4 -6)">';
        var boot = 'M84 76 H96 V92 C100 92 104 94 104 98 L104 100 H84 Z';
        h += '<path d="M88 76 C88 70 92 66 98 64 C102 63 106 64 108 66" fill="none" stroke="#f4f4f4" stroke-width="1.4"/>';
        h += '<path d="' + boot + '" fill="' + P.lin([[0, '#3b3f44'], [0.5, '#1d2023'], [1, '#0c0d0e']], 0, 0, 1, 0) + '"/>';
        h += '<path d="M86 79 H94 M86 82.6 H94 M86 86.2 H94" stroke="#f4f4f4" stroke-width=".9" stroke-linecap="round"/>';
        h += '<rect x="83" y="100" width="22" height="2.6" rx="1" fill="#2a2d31"/><path d="M82 104.6 H106" stroke="' + P.lin([[0, '#f3f6f8'], [1, '#8d969e']]) + '" stroke-width="2.4" stroke-linecap="round"/>';
        return h + '<path d="M87 100 V104 M101 100 V104" stroke="#8d969e" stroke-width="1.4"/><path d="M85.6 78 V96" stroke="#fff" stroke-width="1" opacity=".3"/></g>';
      case 'item-medal':
        h += '<path d="M48.6 92 L57 108 M71.4 92 L63 108" stroke="#C8102E" stroke-width="5"/><path d="M48.6 92 L57 108 M71.4 92 L63 108" stroke="#fff" stroke-width="1.3"/>';
        h += '<circle cx="60" cy="111" r="7.6" fill="' + P.rad([[0, '#fff2a6'], [0.5, '#f5c431'], [1, '#a86e08']], 0.38, 0.32, 0.75) + '"/><circle cx="60" cy="111" r="5.6" fill="none" stroke="#b5800f" stroke-width=".8"/>';
        return h + '<path d="M60 107 L61.3 110 L64.4 110.1 L62 112.1 L62.8 115.2 L60 113.4 L57.2 115.2 L58 112.1 L55.6 110.1 L58.7 110 Z" fill="#c08a12"/>';
      case 'item-trophy':
        var silver = P.lin([[0, '#f6f8fa'], [0.35, '#c9d0d6'], [0.7, '#8d969e'], [1, '#e2e7eb']], 0, 0, 1, 0);
        h += '<path d="M84 72 C78 72 78.4 82 85.6 82.4 M106 72 C112 72 111.6 82 104.4 82.4" fill="none" stroke="#a7afb6" stroke-width="2.2"/>';
        h += '<path d="M83 66 H107 C107 80 102 86.6 95 87.4 C88 86.6 83 80 83 66 Z" fill="' + silver + '"/><ellipse cx="95" cy="66" rx="12" ry="2.4" fill="' + P.lin([[0, '#7d868e'], [1, '#c9d0d6']]) + '"/>';
        h += '<rect x="92.4" y="87" width="5.2" height="6" fill="' + silver + '"/><path d="M87 93 H103 L104.6 101 H85.4 Z" fill="' + silver + '"/>';
        return h + '<path d="M87 70 C87.6 78 90 83 93 85" stroke="#fff" stroke-width="1.8" fill="none" opacity=".8" stroke-linecap="round"/>';
    }
    return '';
  }

  function svg(cfg, opts) {
    opts = opts || {};
    var c = norm(cfg), P = new Pic(c), hat = HAT_LINE[c.head] || 0, covered = c.head === 'head-goalie', b = '';
    b += background(P) + bodyBack(P) + hairBack(P);
    if (c.head === 'head-backcap') b += '<path d="M80 18 C90 13 104 13 110 19 C106 25 96 27.6 86 26.6 Z" fill="' + shade(gearColor(c), -0.3) + '"/>';
    b += neckAndHead(P) + body(P) + braids(P) + ears(P) + face(P);
    if (!covered) b += extraUnder(P) + mouth(P) + stache(P) + nose(P) + eyes(P) + brows(P) + extraOver(P);
    b += hairFront(P, hat) + headwear(P) + item(P);
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" class="avatar"' + (opts.size ? ' width="' + opts.size + '" height="' + opts.size + '"' : '') +
      (opts.label ? ' role="img" aria-label="' + String(opts.label).replace(/"/g, '&quot;') + '"' : ' aria-hidden="true"') + '><defs>' + P.defs.join('') + '</defs>' + b + '</svg>';
  }

  window.Avatar = {
    ITEMS: BY_ID, LIST: ITEMS.map(function (x) { return BY_ID[x[0]]; }), SLOTS: SLOTS, DEFAULT: DEFAULT,
    SKIN: SKIN, HAIR: HAIR, CLOTH: CLOTH, BG: BG, JERSEY: JERSEY,
    norm: norm, svg: svg, isJersey: isJersey
  };
})();
