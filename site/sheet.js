/* Rink Report: how the bottom sheet moves. It rises from the bottom edge, follows a finger pulling it down, and leaves the way it came.
   app.js keeps calling sheet.showModal() and sheet.close(); this file adds the motion around them. Loaded before app.js. */
(function () {
  'use strict';
  var sheet = document.getElementById('sheet');
  if (!sheet || typeof sheet.showModal !== 'function') return;
  var nativeShow = sheet.showModal, nativeClose = sheet.close;
  var scrim = document.createElement('div');
  scrim.id = 'scrim';
  document.body.appendChild(scrim);

  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 640px)');
  // On wide screens the sheet is a centred window, and with reduced motion nothing slides: both fade instead.
  function fades() { return still.matches || wide.matches; }

  // y is how far down the sheet is from fully open, in pixels, and v its speed in pixels a second.
  var y = 0, v = 0, raf = 0, SPRING = 2 * Math.PI / 0.3; // critically damped, 0.3 s response: quick, with no bounce
  function height() { return sheet.offsetHeight || 1; }
  function paint() {
    var gone = Math.min(1, Math.max(0, y / height()));
    sheet.style.transform = fades() || !y ? '' : 'translate3d(0,' + y + 'px,0)';
    sheet.style.opacity = fades() && gone ? 1 - gone : '';
    scrim.style.opacity = 1 - gone;
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  // Always starts from where the sheet is now, at the speed it has now, so it can be turned around at any moment.
  function spring(to, done) {
    stop();
    var from = y - to, b = v + SPRING * from, t0 = performance.now();
    (function step() {
      var t = Math.max(0, performance.now() - t0) / 1000, e = Math.exp(-SPRING * t);
      y = to + (from + b * t) * e;
      v = (b - SPRING * (from + b * t)) * e;
      if (Math.abs(y - to) < 0.5 && Math.abs(v) < 20) { y = to; v = 0; raf = 0; paint(); if (done) done(); return; }
      paint();
      raf = requestAnimationFrame(step);
    })();
  }

  sheet.showModal = function () {
    var leaving = sheet.classList.contains('leaving');
    sheet.classList.remove('leaving');
    nativeShow.call(sheet);
    sheet.focus({ preventScroll: true }); // the page itself, not the X, so the X doesn't open with a focus ring
    scrim.classList.add('on');
    if (!leaving) { y = height(); v = 0; }
    paint();
    spring(0);
  };
  sheet.close = function () {
    if (!sheet.open) return;
    // Closed for real straight away, so the page behind can be used while the sheet is still on its way out.
    sheet.classList.add('leaving');
    nativeClose.call(sheet);
    spring(height(), function () {
      sheet.classList.remove('leaving');
      scrim.classList.remove('on');
      y = 0; sheet.style.transform = ''; sheet.style.opacity = '';
    });
  };
  // The Esc key closes a dialog by itself, without the motion.
  sheet.addEventListener('cancel', function (e) { if (e.target === sheet) { e.preventDefault(); sheet.close(); } });

  // ---------- Pulling the sheet down ----------
  var touch = null, trail = [];
  // Someone who has typed something shouldn't lose it to a stray swipe: the sheet gives a little, then comes back.
  function holding() {
    return Array.prototype.some.call(sheet.querySelectorAll('textarea'), function (t) { return t.value.trim() !== ''; });
  }
  // Past its limit the sheet follows less and less, instead of stopping dead.
  function rubber(d) { var h = height(); return d * h * 0.55 / (h + 0.55 * Math.abs(d)); }
  sheet.addEventListener('touchstart', function (e) {
    touch = null;
    if (fades() || e.touches.length !== 1 || e.target.closest('textarea, input, select')) return;
    var p = e.touches[0];
    touch = { x: p.clientX, y: p.clientY, drag: false, from: 0, at: 0, hold: false };
    trail = [];
  }, { passive: true });
  sheet.addEventListener('touchmove', function (e) {
    if (!touch || !sheet.open) return;
    if (e.touches.length !== 1) { if (touch.drag) release(); touch = null; return; }
    var p = e.touches[0], dx = p.clientX - touch.x, dy = p.clientY - touch.y;
    if (!touch.drag) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { touch = null; return; } // sideways: a row of chips is scrolling
      if (sheet.scrollTop > 0 || dy < 0) { touch.x = p.clientX; touch.y = p.clientY; return; } // still scrolling the content
      if (dy === 0 || Math.abs(dx) > dy) return;
      if (!e.cancelable) { touch = null; return; }
      e.preventDefault();
      if (dy < 8) return;
      stop();
      touch.drag = true; touch.at = p.clientY; touch.from = y; touch.hold = holding();
      return;
    }
    if (e.cancelable) e.preventDefault();
    var to = touch.from + p.clientY - touch.at;
    y = to < 0 || touch.hold ? rubber(to) : to;
    trail.push({ y: y, t: e.timeStamp });
    while (trail.length > 2 && e.timeStamp - trail[0].t > 100) trail.shift();
    paint();
  }, { passive: false });
  function release(e) {
    var a = trail[0], b = trail[trail.length - 1];
    v = a && b && b.t > a.t && (!e || e.timeStamp - b.t < 80) ? (b.y - a.y) / (b.t - a.t) * 1000 : 0;
    // Where a flick would carry it, as scrolling does, decides whether it closes.
    if (!touch.hold && y + v / 1000 * 0.998 / (1 - 0.998) > height() / 2) sheet.close(); else spring(0);
  }
  function end(e) { if (touch && touch.drag && sheet.open) release(e); touch = null; }
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);

  // iPhones only show pressed buttons (:active) when the page listens for touches.
  document.addEventListener('touchstart', function () {}, { passive: true });
})();
