/* Rink Report avatars: drawn as SVG from a small settings object. Plain JavaScript, no build step.
   The shop list (ITEMS) is also copied into the database by scripts/shop_sql.js, which sets the prices people pay. */
(function () {
  'use strict';

  var SKIN = ['#F9D7C3', '#F1C27D', '#E0AC69', '#C68642', '#8D5524', '#5C3A21'];
  var HAIR = ['#2C1B10', '#5A3825', '#8B5A2B', '#C68E3F', '#E6C27A', '#B5482B', '#9A9A9A', '#2F5DA8', '#D9468F'];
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
    ['head-visor', 'head', 'Helmet and visor', 60], ['head-goalie', 'head', 'Goalie mask', 100], ['head-crown', 'head', 'Crown', 150],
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
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(x) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? x * (1 + amt) : x + (255 - x) * amt))); }
    return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  }
  var uid = 0;

  var SHOULDERS = 'M8 122 C8 101 27 88 60 88 C93 88 112 101 112 122 Z';

  function body(c, id, k) {
    var skin = SKIN[c.skin], h = '';
    if (isJersey(c.body)) {
      var J = JERSEY[c.jersey].c, m = J[0], s = J[1], t = J[2];
      h += '<defs><clipPath id="' + id + 'b"><path d="' + SHOULDERS + '"/></clipPath></defs>';
      h += '<path d="' + SHOULDERS + '" fill="' + m + '"/>';
      h += '<g clip-path="url(#' + id + 'b)">';
      if (c.body === 'body-jersey' || c.body === 'body-laceup') {
        h += '<rect x="0" y="113" width="120" height="7" fill="' + s + '"/><rect x="0" y="115.5" width="120" height="2" fill="' + t + '"/>';
        h += '<path d="M8 112 Q11 100 21 93 L25 97 Q16 104 14 114 Z" fill="' + s + '"/><path d="M112 112 Q109 100 99 93 L95 97 Q104 104 106 114 Z" fill="' + s + '"/>';
      } else if (c.body === 'body-yoke') {
        h += '<path d="M0 86 H120 V101 Q60 110 0 101 Z" fill="' + s + '"/><path d="M0 101 Q60 110 120 101" fill="none" stroke="' + t + '" stroke-width="2"/>';
      } else if (c.body === 'body-chest') {
        h += '<rect x="0" y="99" width="120" height="10" fill="' + s + '"/><rect x="0" y="101.5" width="120" height="1.6" fill="' + t + '"/><rect x="0" y="105" width="120" height="1.6" fill="' + t + '"/>';
      } else if (c.body === 'body-sash') {
        h += '<path d="M16 92 L34 89 L110 122 L86 122 Z" fill="' + s + '"/><path d="M20 91.5 L96 122" stroke="' + t + '" stroke-width="1.5"/>';
      }
      h += '</g>';
      // collar
      if (c.body === 'body-laceup') {
        h += '<path d="M50 88 Q60 92 70 88 L64 99 L56 99 Z" fill="' + skin + '"/>' +
          '<path d="M48 88 Q60 93 72 88" fill="none" stroke="' + s + '" stroke-width="3.5" stroke-linecap="round"/>' +
          '<path d="M56 99 L64 99" stroke="' + s + '" stroke-width="2"/><path d="M57 92 L63 96 M63 92 L57 96" stroke="' + t + '" stroke-width="1.2"/>';
      } else {
        h += '<path d="M50 88 L60 100 L70 88 Z" fill="' + skin + '"/><path d="M48.5 87.5 L60 101 L71.5 87.5" fill="none" stroke="' + s + '" stroke-width="3" stroke-linejoin="round"/>';
      }
      if (c.number) {
        h += '<text x="60" y="112" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="13" fill="' + s + '" stroke="' + t + '" stroke-width=".7" paint-order="stroke">' + c.number + '</text>';
      }
      if (c.patch !== 'patch-none') {
        h += '<text x="82" y="106" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="11" fill="' + s + '" stroke="' + t + '" stroke-width=".6" paint-order="stroke">' + (c.patch === 'patch-c' ? 'C' : 'A') + '</text>';
      }
      return h;
    }
    var col = CLOTH[c.color], dk = shade(col, -0.25);
    h += '<path d="' + SHOULDERS + '" fill="' + col + '"/>';
    if (c.body === 'body-tee') {
      h += '<path d="M50 88 Q60 99 70 88 Z" fill="' + skin + '" stroke="' + dk + '" stroke-width="1.6"/>';
    } else if (c.body === 'body-hoodie') {
      h += '<path d="M40 91 Q60 108 80 91 Q76 86 70 87 Q60 97 50 87 Q44 86 40 91 Z" fill="' + dk + '"/>' +
        '<path d="M50 87 Q60 96 70 87 Z" fill="' + skin + '"/>' +
        '<path d="M54 96 L53 110 M66 96 L67 110" stroke="#f4f4f4" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M40 112 Q60 106 80 112" fill="none" stroke="' + dk + '" stroke-width="1.4"/>';
    } else if (c.body === 'body-plaid') {
      h += '<defs><clipPath id="' + id + 'b"><path d="' + SHOULDERS + '"/></clipPath></defs><g clip-path="url(#' + id + 'b)" opacity=".55">';
      for (var x = 4; x < 120; x += 12) h += '<rect x="' + x + '" y="86" width="5" height="40" fill="' + dk + '"/>';
      for (var y = 92; y < 124; y += 12) h += '<rect x="0" y="' + y + '" width="120" height="5" fill="' + dk + '"/>';
      h += '</g><path d="M50 88 L60 100 L70 88 Z" fill="' + skin + '"/>' +
        '<path d="M49 87 L60 100 L53 104 L45 91 Z M71 87 L60 100 L67 104 L75 91 Z" fill="' + shade(col, 0.35) + '" stroke="' + dk + '" stroke-width=".8"/>' +
        '<circle cx="60" cy="107" r="1.3" fill="' + dk + '"/><circle cx="60" cy="115" r="1.3" fill="' + dk + '"/>';
    } else if (c.body === 'body-puffer') {
      h += '<path d="M16 100 Q60 92 104 100 M10 110 Q60 102 110 110 M8 120 Q60 112 112 120" fill="none" stroke="' + dk + '" stroke-width="1.4"/>' +
        '<path d="M60 92 V122" stroke="' + dk + '" stroke-width="1.6"/>' +
        '<path d="M47 82 L47 92 Q60 97 73 92 L73 82 Q60 87 47 82 Z" fill="' + shade(col, -0.1) + '" stroke="' + dk + '" stroke-width="1"/>';
    }
    return h;
  }

  function hairBack(c) {
    var col = HAIR[c.hairColor], dk = shade(col, -0.25);
    switch (c.hair) {
      case 'hair-long': return '<path d="M33 52 Q30 24 60 23 Q90 24 87 52 L91 98 Q78 102 74 86 L46 86 Q42 102 29 98 Z" fill="' + dk + '"/>';
      case 'hair-pony': return '<path d="M78 34 Q102 40 96 82 Q92 72 84 60 Q86 46 78 34 Z" fill="' + dk + '"/><rect x="80" y="36" width="6" height="5" rx="2" transform="rotate(30 83 38)" fill="' + CLOTH[1] + '"/>';
      case 'hair-braids': return '<g fill="' + dk + '">' + [0, 1, 2, 3, 4].map(function (i) {
        return '<ellipse cx="' + (35 - i * 0.6) + '" cy="' + (64 + i * 7) + '" rx="4.2" ry="4.6"/><ellipse cx="' + (85 + i * 0.6) + '" cy="' + (64 + i * 7) + '" rx="4.2" ry="4.6"/>';
      }).join('') + '</g>';
      case 'hair-afro': return '<circle cx="60" cy="46" r="33" fill="' + col + '"/><circle cx="60" cy="46" r="33" fill="none" stroke="' + dk + '" stroke-width="1.5" stroke-dasharray="2 4"/>';
      case 'hair-flow': return '<path d="M37 50 Q30 68 28 84 Q34 80 37 86 Q38 78 44 76 Q40 66 41 54 Z M83 50 Q90 68 92 84 Q86 80 83 86 Q82 78 76 76 Q80 66 79 54 Z" fill="' + col + '" stroke="' + dk + '" stroke-width="1"/>';
    }
    return '';
  }
  function hairFront(c) {
    var col = HAIR[c.hairColor], dk = shade(col, -0.25), s = ' fill="' + col + '"';
    switch (c.hair) {
      case 'hair-short': return '<path d="M36 55 Q33 28 60 27 Q87 28 84 55 Q81 42 72 38 Q62 45 47 39 Q40 44 36 55 Z"' + s + '/>';
      case 'hair-buzz': return '<path d="M37 50 Q38 29 60 29 Q82 29 83 50 Q75 38 60 38 Q45 38 37 50 Z"' + s + ' opacity=".9"/>';
      case 'hair-curly': return '<g' + s + '>' + [[38, 46], [41, 37], [48, 31], [56, 28], [64, 28], [72, 31], [79, 37], [82, 46], [50, 38], [60, 36], [70, 38]].map(function (p) {
        return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7"/>';
      }).join('') + '</g>';
      case 'hair-long': return '<path d="M35 60 Q31 27 60 26 Q89 27 85 60 Q82 44 74 40 Q62 48 52 40 Q42 44 35 60 Z"' + s + '/>';
      case 'hair-pony': return '<path d="M36 52 Q34 28 60 27 Q86 28 84 52 Q80 40 60 38 Q42 39 36 52 Z"' + s + '/>';
      case 'hair-braids': return '<path d="M36 54 Q34 28 60 27 Q86 28 84 54 Q78 38 61 37 L60 31 L59 37 Q42 38 36 54 Z"' + s + '/>';
      case 'hair-afro': return '<path d="M38 50 Q40 34 60 33 Q80 34 82 50 Q72 40 60 40 Q48 40 38 50 Z" fill="' + dk + '" opacity=".35"/>';
      case 'hair-mohawk': return '<path d="M38 50 Q39 30 60 29 Q81 30 82 50 Q74 38 60 38 Q46 38 38 50 Z"' + s + ' opacity=".3"/><path d="M53 40 Q52 18 60 10 Q68 18 67 40 Z"' + s + ' stroke="' + dk + '" stroke-width="1"/>';
      case 'hair-flow': return '<path d="M36 55 Q33 27 60 26 Q87 27 84 55 Q80 40 70 37 Q58 44 46 38 Q40 44 36 55 Z"' + s + '/>';
    }
    return '';
  }
  function brows(c) {
    var b = shade(HAIR[c.hairColor], -0.35);
    if (c.eyes === 'eyes-focus') return '<path d="M46 48 L55 51 M74 48 L65 51" stroke="' + b + '" stroke-width="2.6" stroke-linecap="round"/>';
    return '<path d="M46.5 49.5 Q51 47 55 49 M65 49 Q69 47 73.5 49.5" fill="none" stroke="' + b + '" stroke-width="2" stroke-linecap="round"/>';
  }
  function eyes(c) {
    var k = '#1d1d1d', dot = function (x) { return '<circle cx="' + x + '" cy="57" r="2.8" fill="' + k + '"/><circle cx="' + (x + 0.9) + '" cy="56" r=".9" fill="#fff"/>'; };
    var arc = function (x) { return '<path d="M' + (x - 3.5) + ' 58 Q' + x + ' 53.5 ' + (x + 3.5) + ' 58" fill="none" stroke="' + k + '" stroke-width="2" stroke-linecap="round"/>'; };
    switch (c.eyes) {
      case 'eyes-happy': return arc(51) + arc(69);
      case 'eyes-wink': return dot(51) + arc(69);
      case 'eyes-sleepy': return [51, 69].map(function (x) {
        return '<path d="M' + (x - 3) + ' 57 a3 3 0 0 0 6 0 Z" fill="' + k + '"/><path d="M' + (x - 3.6) + ' 57 H' + (x + 3.6) + '" stroke="' + k + '" stroke-width="1.6" stroke-linecap="round"/>';
      }).join('');
      case 'eyes-lashes': return dot(51) + dot(69) + '<path d="M47.5 55 L46 53.5 M48.6 54 L47.6 52.2 M72.5 55 L74 53.5 M71.4 54 L72.4 52.2" stroke="' + k + '" stroke-width="1.1" stroke-linecap="round"/>';
    }
    return dot(51) + dot(69);
  }
  function mouth(c) {
    var lip = '#7a2f2f';
    var grin = '<path d="M51.5 66 Q60 77 68.5 66 Z" fill="' + lip + '"/>';
    var teeth = '<path d="M53 66.4 H67 Q66.4 68.6 60 68.8 Q53.6 68.6 53 66.4 Z" fill="#fff"/>';
    switch (c.mouth) {
      case 'mouth-grin': return grin + teeth;
      case 'mouth-open': return '<ellipse cx="60" cy="69" rx="4.6" ry="5" fill="' + lip + '"/><path d="M56.4 71.5 Q60 69 63.6 71.5 Q60 74 56.4 71.5 Z" fill="#e06b7a"/>';
      case 'mouth-tongue': return '<path d="M53 66 Q60 71.5 67 66" fill="none" stroke="' + lip + '" stroke-width="2" stroke-linecap="round"/><path d="M57 68.6 Q57.5 75 60.5 74.6 Q63.5 74.4 63 68.2 Z" fill="#e06b7a" stroke="' + lip + '" stroke-width=".8"/>';
      case 'mouth-guard': return grin + '<path d="M53 66.4 H67 Q66.4 69.4 60 69.6 Q53.6 69.4 53 66.4 Z" fill="' + CLOTH[0] + '"/><path d="M56 66.6 V69 M60 66.6 V69.6 M64 66.6 V69" stroke="' + shade(CLOTH[0], -0.3) + '" stroke-width=".7"/>';
      case 'mouth-gap': return grin + teeth + '<rect x="60.6" y="66.2" width="3" height="2.8" fill="' + lip + '"/>';
    }
    return '<path d="M53 66 Q60 72 67 66" fill="none" stroke="' + lip + '" stroke-width="2.2" stroke-linecap="round"/>';
  }
  function extraUnder(c) {
    var col = HAIR[c.hairColor];
    if (c.extra === 'extra-beard') return '<path d="M37 55 Q37 81 60 86 Q83 81 83 55 Q82 70 75 73 Q68 65 60 65.5 Q52 65 45 73 Q38 70 37 55 Z" fill="' + col + '"/>';
    return '';
  }
  function extraOver(c) {
    var skin = SKIN[c.skin], col = HAIR[c.hairColor];
    switch (c.extra) {
      case 'extra-freckles': return '<g fill="' + shade(skin, -0.35) + '" opacity=".75"><circle cx="45" cy="63" r=".9"/><circle cx="48" cy="65" r=".9"/><circle cx="44" cy="66.5" r=".9"/><circle cx="75" cy="63" r=".9"/><circle cx="72" cy="65" r=".9"/><circle cx="76" cy="66.5" r=".9"/></g>';
      case 'extra-bandage': return '<g transform="rotate(-25 71 63)"><rect x="65" y="61" width="12" height="4.6" rx="1.6" fill="#f3d6a8" stroke="#c9a46b" stroke-width=".6"/><rect x="69.2" y="61" width="3.6" height="4.6" fill="#e9c48b"/></g>';
      case 'extra-glasses': return '<g fill="#ffffff" fill-opacity=".18" stroke="#222" stroke-width="1.7"><circle cx="51" cy="57" r="6"/><circle cx="69" cy="57" r="6"/></g><path d="M57 56.5 Q60 54.5 63 56.5 M45 56 L37.5 54.5 M75 56 L82.5 54.5" fill="none" stroke="#222" stroke-width="1.5"/>';
      case 'extra-shades': return '<path d="M43 53 H58 Q58 62 50.5 62 Q43 62 43 53 Z M62 53 H77 Q77 62 69.5 62 Q62 62 62 53 Z" fill="#111"/><path d="M58 54 H62 M43 53.5 L37.5 52.5 M77 53.5 L82.5 52.5" stroke="#111" stroke-width="1.6"/><path d="M46 55 L49 55" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".7"/>';
      case 'extra-eyeblack': return '<rect x="45.5" y="61.5" width="11" height="3" rx="1" fill="#111"/><rect x="63.5" y="61.5" width="11" height="3" rx="1" fill="#111"/>';
      case 'extra-stache': return '<path d="M51 66 Q55 60.5 60 63.5 Q65 60.5 69 66 Q64.5 64 60 65.5 Q55.5 64 51 66 Z" fill="' + col + '"/>';
    }
    return '';
  }
  function headwear(c, id) {
    var jc = JERSEY[c.jersey].c, col = isJersey(c.body) ? jc[0] : CLOTH[c.color], dk = shade(col, -0.3), lt = isJersey(c.body) ? jc[1] : '#ffffff';
    var helmet = function () {
      return '<path d="M33 62 L33 45 Q34 19 60 18 Q86 19 87 45 L87 62 L80 63 L79 49 Q72 44.5 60 44.5 Q48 44.5 41 49 L40 63 Z" fill="' + col + '" stroke="' + dk + '" stroke-width="1"/>' +
        '<path d="M52 22 L52 30 M60 20 L60 30 M68 22 L68 30" stroke="' + dk + '" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M41 49 Q60 42 79 49" fill="none" stroke="' + lt + '" stroke-width="1.6"/>' +
        '<path d="M37 62 Q44 80 56 85 M83 62 Q76 80 64 85" fill="none" stroke="#333" stroke-width="1.2"/>';
    };
    switch (c.head) {
      case 'head-headband': return '<path d="M35 47 Q60 37 85 47 L85 53 Q60 43 35 53 Z" fill="' + col + '"/><path d="M35 50 Q60 40 85 50" fill="none" stroke="' + lt + '" stroke-width="1.4"/>';
      case 'head-toque': case 'head-pompom':
        return (c.head === 'head-pompom' ? '<circle cx="60" cy="15" r="7.5" fill="' + lt + '" stroke="' + shade(lt, -0.2) + '" stroke-width="1"/>' : '') +
          '<path d="M34.5 46 Q33 18 60 17 Q87 18 85.5 46 Z" fill="' + col + '"/><path d="M44 22 V44 M52 19 V44 M60 18 V44 M68 19 V44 M76 22 V44" stroke="' + dk + '" stroke-width="1" opacity=".5"/>' +
          '<rect x="32" y="40" width="56" height="10" rx="4" fill="' + dk + '"/><rect x="32" y="43.5" width="56" height="2.5" fill="' + lt + '" opacity=".85"/>';
      case 'head-cap': return '<path d="M35 46 Q35 21 60 21 Q85 21 85 46 Z" fill="' + col + '"/><path d="M60 21 V46" stroke="' + dk + '" stroke-width="1" opacity=".6"/><circle cx="60" cy="21.5" r="2" fill="' + dk + '"/>' +
        '<path d="M33 45 Q60 39 87 45 Q90 53 60 56 Q30 53 33 45 Z" fill="' + dk + '"/><path d="M36 46 Q60 41 84 46" fill="none" stroke="' + lt + '" stroke-width="1.2" opacity=".7"/>';
      case 'head-backcap': return '<path d="M35 47 Q35 21 60 21 Q85 21 85 47 Z" fill="' + col + '"/><circle cx="60" cy="21.5" r="2" fill="' + dk + '"/>' +
        '<path d="M52 47 Q52 38 60 38 Q68 38 68 47 Z" fill="' + HAIR[c.hairColor] + '"/><path d="M51 42 H69" stroke="' + dk + '" stroke-width="2"/>' +
        '<path d="M82 30 Q100 28 104 36 Q96 38 84 38 Z" fill="' + dk + '"/>';
      case 'head-trapper': return '<path d="M33 44 Q30 66 38 72 L46 68 L43 44 Z M87 44 Q90 66 82 72 L74 68 L77 44 Z" fill="#d8c3a5" stroke="#b39b78" stroke-width="1"/>' +
        '<path d="M34.5 46 Q33 18 60 17 Q87 18 85.5 46 Z" fill="' + col + '"/><rect x="33" y="39" width="54" height="10" rx="5" fill="#d8c3a5" stroke="#b39b78" stroke-width="1"/>';
      case 'head-helmet': return helmet();
      case 'head-cage': {
        var g = '<g stroke="#c7ccd1" stroke-width="1.3" fill="none"><path d="M39 50 Q38 82 60 88 Q82 82 81 50"/>';
        for (var x = 44; x <= 76; x += 4) g += '<path d="M' + x + ' 49 V' + (84 - Math.abs(60 - x) * 0.35) + '"/>';
        for (var y = 58; y <= 82; y += 8) g += '<path d="M39.5 ' + y + ' H80.5"/>';
        return helmet() + g + '<path d="M54 86 Q60 91 66 86" stroke-width="3"/></g>';
      }
      case 'head-visor': return helmet() + '<path d="M38 47 H82 V60 Q60 67 38 60 Z" fill="#9cd3ff" fill-opacity=".45" stroke="#6b8da8" stroke-width="1"/><path d="M42 50 L50 50" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>';
      case 'head-goalie': {
        var m = '<path d="M33 58 Q31 20 60 18 Q89 20 87 58 Q85 84 60 90 Q35 84 33 58 Z" fill="#f2f2f2" stroke="#b9bec4" stroke-width="1"/>' +
          '<path d="M36 40 Q48 30 60 36 Q72 30 84 40 Q80 26 60 24 Q40 26 36 40 Z" fill="' + col + '"/>' +
          '<path d="M36 64 Q40 76 46 80 L44 66 Z M84 64 Q80 76 74 80 L76 66 Z" fill="' + col + '"/>' +
          '<path d="M43 48 H77 L75 80 Q60 88 45 80 Z" fill="#1d2730"/><g stroke="#c7ccd1" stroke-width="1.6">';
        for (var gx = 48; gx <= 72; gx += 6) m += '<path d="M' + gx + ' 48 V' + (gx === 60 ? 86 : 82) + '"/>';
        return m + '<path d="M43.5 56 H76.5 M44.2 66 H75.8 M45 76 H75"/></g>';
      }
      case 'head-crown': return '<path d="M37 40 L40 17 L50 29 L60 12 L70 29 L80 17 L83 40 Z" fill="#F7C531" stroke="#B8860B" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<rect x="36" y="36" width="48" height="7" rx="2" fill="#E3AE1F" stroke="#B8860B" stroke-width="1"/><circle cx="60" cy="39.5" r="2.4" fill="#C8102E"/><circle cx="48" cy="39.5" r="1.8" fill="#1B6FB5"/><circle cx="72" cy="39.5" r="1.8" fill="#16794C"/>';
    }
    return '';
  }
  function item(c) {
    var jc = JERSEY[c.jersey].c;
    switch (c.item) {
      case 'item-puck': return '<g transform="rotate(-12 94 106)"><rect x="84" y="103" width="20" height="6" fill="#111"/><ellipse cx="94" cy="109" rx="10" ry="3.4" fill="#111"/><ellipse cx="94" cy="103" rx="10" ry="3.4" fill="#2b2b2b"/></g>';
      case 'item-bottle': return '<rect x="88" y="90" width="12" height="26" rx="4" fill="#1B6FB5"/><rect x="88" y="98" width="12" height="9" fill="#fff" opacity=".8"/><rect x="91" y="85" width="6" height="6" rx="1.5" fill="#222"/><path d="M94 85 V80" stroke="#222" stroke-width="2" stroke-linecap="round"/>';
      case 'item-cocoa': return '<path d="M86 96 H102 L100 116 Q94 119 88 116 Z" fill="#C8102E"/><path d="M102 100 Q109 101 107 107 Q105 111 100.5 110" fill="none" stroke="#C8102E" stroke-width="2.4"/><ellipse cx="94" cy="96" rx="8" ry="2.4" fill="#6b3b1f"/>' +
        '<path d="M90 92 Q88 88 90 85 Q92 82 90 79 M96 92 Q94 88 96 85 Q98 82 96 79" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>';
      case 'item-foam': return '<path d="M86 122 L86 96 Q86 92 90 92 L92 92 L92 66 Q92 61 96 61 Q100 61 100 66 L100 92 Q106 92 106 98 L106 122 Z" fill="#F2B705" stroke="#c4920a" stroke-width="1.2"/><path d="M88 104 H104" stroke="#c4920a" stroke-width="1"/>';
      case 'item-stick': return '<path d="M84 124 L104 36" stroke="#d9b38c" stroke-width="5" stroke-linecap="round"/><path d="M84 124 L104 36" stroke="#b58a5e" stroke-width="1" opacity=".5"/>' +
        '<path d="M101 34 Q103 28 108 29 L118 33 Q120 38 115 39 L102 38 Z" fill="#222"/><path d="M93 84 L95 75" stroke="#fff" stroke-width="5.4"/><path d="M93 84 L95 75" stroke="#ddd" stroke-width="5.4" stroke-dasharray="1 1.6"/>';
      case 'item-glove': return '<g transform="rotate(-8 22 104)"><rect x="9" y="110" width="26" height="14" rx="3" fill="' + jc[1] + '" stroke="#333" stroke-width="1"/>' +
        '<path d="M10 111 L10 86 Q10 80 16 80 L30 80 Q36 80 36 86 L36 111 Z" fill="' + jc[0] + '" stroke="#333" stroke-width="1"/>' +
        '<path d="M15 81 V97 M21 80 V97 M27 80 V97 M33 81 V97" stroke="#333" stroke-width=".9"/><path d="M10 97 H36" stroke="#333" stroke-width="1"/><rect x="36" y="92" width="6" height="12" rx="3" fill="' + jc[0] + '" stroke="#333" stroke-width="1"/></g>';
      case 'item-skates': return '<path d="M88 88 Q94 70 100 88 M100 88 Q104 70 110 88" fill="none" stroke="#fff" stroke-width="1.4"/>' +
        ['86', '98'].map(function (x) { x = +x; return '<path d="M' + x + ' 88 H' + (x + 9) + ' L' + (x + 9) + ' 104 Q' + (x + 16) + ' 104 ' + (x + 16) + ' 110 L' + x + ' 110 Z" fill="#222"/><path d="M' + (x - 1) + ' 114 H' + (x + 18) + '" stroke="#c7ccd1" stroke-width="2.4" stroke-linecap="round"/><path d="M' + (x + 3) + ' 110 V114 M' + (x + 13) + ' 110 V114" stroke="#888" stroke-width="1.4"/>'; }).join('');
      case 'item-medal': return '<path d="M50 88 L58 108 M70 88 L62 108" stroke="#C8102E" stroke-width="4.5"/><path d="M50 88 L58 108 M70 88 L62 108" stroke="#fff" stroke-width="1.2"/><circle cx="60" cy="111" r="7" fill="#F7C531" stroke="#B8860B" stroke-width="1.4"/><path d="M60 107 L61.3 110 L64.4 110.1 L62 112.1 L62.8 115.2 L60 113.4 L57.2 115.2 L58 112.1 L55.6 110.1 L58.7 110 Z" fill="#B8860B"/>';
      case 'item-trophy': return '<path d="M84 74 H108 Q108 92 96 94 Q84 92 84 74 Z" fill="#d7dde2" stroke="#8d969e" stroke-width="1.2"/><path d="M84 78 Q78 78 79 84 Q80 88 86 88 M108 78 Q114 78 113 84 Q112 88 106 88" fill="none" stroke="#8d969e" stroke-width="1.6"/>' +
        '<rect x="93" y="94" width="6" height="8" fill="#c3cad0"/><rect x="88" y="102" width="16" height="6" rx="1" fill="#d7dde2" stroke="#8d969e" stroke-width="1"/><rect x="85" y="108" width="22" height="8" rx="1" fill="#c3cad0" stroke="#8d969e" stroke-width="1"/><path d="M88 80 Q89 88 94 90" stroke="#fff" stroke-width="1.6" fill="none" opacity=".8"/>';
    }
    return '';
  }

  function svg(cfg, opts) {
    opts = opts || {};
    var c = norm(cfg), id = 'av' + (++uid), skin = SKIN[c.skin], sk = shade(skin, -0.12);
    var covered = c.head === 'head-goalie';
    var h = '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" class="avatar"' + (opts.size ? ' width="' + opts.size + '" height="' + opts.size + '"' : '') +
      (opts.label ? ' role="img" aria-label="' + String(opts.label).replace(/"/g, '&quot;') + '"' : ' aria-hidden="true"') + '>';
    h += '<rect width="120" height="120" fill="' + BG[c.bg] + '"/>';
    h += '<rect x="51" y="70" width="18" height="22" fill="' + sk + '"/>';
    h += body(c, id);
    h += hairBack(c);
    h += '<circle cx="37" cy="59" r="5" fill="' + sk + '"/><circle cx="83" cy="59" r="5" fill="' + sk + '"/>';
    h += '<ellipse cx="60" cy="56" rx="23.5" ry="27" fill="' + skin + '"/>';
    h += '<ellipse cx="46" cy="66" rx="4" ry="2.4" fill="#e8798a" opacity=".22"/><ellipse cx="74" cy="66" rx="4" ry="2.4" fill="#e8798a" opacity=".22"/>';
    if (!covered) h += extraUnder(c) + mouth(c) + eyes(c) + brows(c) + extraOver(c);
    h += hairFront(c);
    h += headwear(c, id);
    h += item(c);
    return h + '</svg>';
  }

  window.Avatar = {
    ITEMS: BY_ID, LIST: ITEMS.map(function (x) { return BY_ID[x[0]]; }), SLOTS: SLOTS, DEFAULT: DEFAULT,
    SKIN: SKIN, HAIR: HAIR, CLOTH: CLOTH, BG: BG, JERSEY: JERSEY,
    norm: norm, svg: svg, isJersey: isJersey
  };
})();
