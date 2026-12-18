/* Rink Report: Toronto drop-in skating schedules. Plain JavaScript, no build step. */
(function () {
  'use strict';

  var KIND = { shinny: 'Shinny & pick-up', leisure: 'Leisure skate', figure: 'Figure skating', ringette: 'Ringette' };
  var TYPE = { outdoor: 'Outdoor', indoor: 'Indoor arena', both: 'Indoor and outdoor' };
  var TIME = { any: 'Any time', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };
  var DIST = [0, 2, 5, 10];
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
  var REPO = 'zgraham92/rink-report';
  var STATUS_URL = 'https://www.toronto.ca/explore-enjoy/recreation/outdoor-rinks-listings/';
  var LICENCE_URL = 'https://open.toronto.ca/open-data-licence/';

  var view = document.getElementById('view');
  var mapwrap = document.getElementById('mapwrap');
  var sheet = document.getElementById('sheet');

  // ---------- small helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  function now() {
    var p = {};
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return { date: p.year + '-' + p.month + '-' + p.day, min: (+p.hour % 24) * 60 + (+p.minute) };
  }
  function toMin(t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); }
  function fmtTime(t, noAp) {
    var h = +t.slice(0, 2), m = t.slice(3, 5), ap = h < 12 ? 'AM' : 'PM';
    h = h % 12 || 12;
    return (m === '00' ? String(h) : h + ':' + m) + (noAp ? '' : ' ' + ap);
  }
  function fmtRange(s, e) {
    var same = (+s.slice(0, 2) < 12) === (+e.slice(0, 2) < 12);
    return fmtTime(s, same) + '–' + fmtTime(e);
  }
  function addDays(d, n) { var t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function dateObj(d) { return new Date(d + 'T12:00:00Z'); }
  function dayName(d, today) {
    if (d === today) return 'Today';
    if (d === addDays(today, 1)) return 'Tomorrow';
    return dateObj(d).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function ages(a, b) {
    if ((a == null || a === 0) && b == null) return 'All ages';
    if (b == null) return 'Ages ' + a + '+';
    return 'Ages ' + (a || 0) + '–' + b;
  }
  function cleanName(n) { return n.replace(/\s*-?\s*\((unsupervised)\)/i, '').trim(); }
  function km(a, b) {
    var R = 6371, toR = Math.PI / 180, dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function distOf(r) { return loc && r.lat != null ? km(loc, r) : null; }
  function fmtKm(k) { return k < 1 ? Math.max(50, Math.round(k * 20) * 50) + ' m' : (k < 10 ? k.toFixed(1) : Math.round(k)) + ' km'; }
  function until(mins) {
    if (mins < 60) return mins + ' min';
    var h = Math.floor(mins / 60), m = mins % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }
  function directions(r) {
    var dest = r.lat != null ? r.lat + ',' + r.lng : encodeURIComponent(r.name + ', ' + (r.address || '') + ', Toronto');
    return 'https://www.google.com/maps/dir/?api=1&destination=' + dest;
  }
  function cityPage(r) { return 'https://www.toronto.ca/data/parks/prd/facilities/complex/' + encodeURIComponent(r.id) + '/index.html'; }

  // ---------- state ----------
  var rinks = {}, rinkList = [], sessions = [], byDate = {}, byRink = {}, generated = null;
  var saved = store.get('rr:filters', {});
  var F = {
    kinds: Array.isArray(saved.kinds) ? saved.kinds : [],
    setting: saved.setting || 'any',
    time: saved.time || 'any',
    dist: saved.dist || 0,
    sort: saved.sort || 'soon',
    mode: saved.mode || 'sessions',
    q: '', day: null
  };

  // ---------- profiles ----------
  // Each profile is one person on this device, with their own saved rinks, activities and (optional) age.
  // Kept in this browser only: there are no accounts.
  var profiles = store.get('rr:profiles', null);
  if (!Array.isArray(profiles) || !profiles.length) {
    profiles = [{ id: 'p1', name: 'Me', age: null, favs: store.get('rr:favs', []), kinds: F.kinds.slice() }];
  }
  var curId = store.get('rr:profile', profiles[0].id);
  var favs = [];
  function profile() {
    for (var i = 0; i < profiles.length; i++) if (profiles[i].id === curId) return profiles[i];
    return profiles[0];
  }
  function useProfile(id) {
    curId = id;
    var p = profile();
    curId = p.id;
    favs = (Array.isArray(p.favs) ? p.favs : []).slice();
    if (rinkList.length) favs = favs.filter(function (x) { return rinks[x]; });
    F.kinds = (Array.isArray(p.kinds) ? p.kinds : []).slice();
  }
  function saveProfiles() {
    store.set('rr:profiles', profiles); store.set('rr:profile', curId); store.set('rr:pmod', Date.now());
    push();
  }
  useProfile(curId);
  var loc = null, locMsg = '';
  var mineDay = null, rinkDay = {}, findLimit = 60;
  var map = null, layer = null, meMarker = null;
  var owner = store.get('rr:owner', false);
  var ownerBtn = document.querySelector('.ownerbtn');
  function applyOwner() { if (ownerBtn) ownerBtn.hidden = !owner; }
  applyOwner();

  // ---------- Sign-in (being tested: only shown on devices that opened #signin) ----------
  // Supabase project address and publishable key. Both are public by design: anyone can see them in this file.
  // The database only lets a signed-in person read and change their own row (see supabase/setup.sql).
  var SB_URL = 'https://heisohguzzrvsyzlciix.supabase.co';
  var SB_KEY = 'sb_publishable_E8c4DbE1-nabue0Ot0quwg_llkgkXYk';
  var SB_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js';
  var signinOn = store.get('rr:signin', false);
  var acctBtn = document.querySelector('.acctbtn');
  var sb = null, user = null, linked = store.get('rr:linked', null), pushTimer = null, acctMsg = '', acctSent = '';
  (function () {
    // Coming back from a sign-in link or Google: the details arrive after the # in the address.
    var hp = new URLSearchParams(location.hash.slice(1));
    if (hp.get('access_token') || hp.get('error_description')) { signinOn = true; store.set('rr:signin', true); }
    if (hp.get('error_description')) {
      acctMsg = hp.get('error_code') === 'otp_expired' ? 'That sign-in link has expired or was already used. Ask for a new one.' : 'Sign-in didn\u2019t work: ' + hp.get('error_description');
      history.replaceState(null, '', location.pathname + location.search + '#signin');
    }
  })();
  function applySignin() { if (acctBtn) { acctBtn.hidden = !signinOn; acctBtn.textContent = user ? 'Account' : 'Sign in'; } }
  applySignin();
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var js = document.createElement('script');
      js.src = src; js.onload = resolve; js.onerror = reject;
      document.head.appendChild(js);
    });
  }
  function startAuth() {
    if (sb) return Promise.resolve(sb);
    if (!SB_URL || !SB_KEY) return Promise.reject(new Error('not set up'));
    return (window.supabase ? Promise.resolve() : loadScript(SB_LIB)).then(function () {
      if (sb) return sb;
      sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: 'implicit', storageKey: 'rr:auth' } });
      // Supabase asks that no other Supabase call runs inside this callback, hence the timeout.
      sb.auth.onAuthStateChange(function (event, session) { setTimeout(function () { onAuth(event, session); }, 0); });
      return sb;
    });
  }
  function onAuth(event, session) {
    var before = user && user.id;
    user = session ? session.user : null;
    applySignin();
    // Only signing out unlinks this device; an expired sign-in keeps the link so the newer copy still wins later.
    if (event === 'SIGNED_OUT') { linked = null; store.set('rr:linked', null); }
    if (!user) { refreshAcct(); return; }
    if (before !== user.id) pull();
  }
  function copyProfile(p) { return { id: p.id, name: p.name, age: p.age == null ? null : p.age, favs: (p.favs || []).slice(), kinds: (p.kinds || []).slice() }; }
  function mergeProfiles(remote, local) {
    // First sign-in on this device: keep the account's profiles and add this phone's, joining saved rinks.
    var out = remote.map(copyProfile);
    local.forEach(function (p) {
      var same = out.filter(function (x) { return x.id === p.id; })[0];
      if (!same) { out.push(copyProfile(p)); return; }
      (p.favs || []).forEach(function (id) { if (same.favs.indexOf(id) === -1) same.favs.push(id); });
      if (same.age == null && p.age != null) same.age = p.age;
    });
    return out;
  }
  function pull() {
    acctMsg = 'Loading your account\u2026'; refreshAcct();
    sb.from('rink_profiles').select('data').eq('user_id', user.id).maybeSingle().then(function (res) {
      if (res.error) { acctMsg = 'Couldn\u2019t reach your account (' + res.error.message + '). Your profiles are still on this phone.'; refreshAcct(); return; }
      var data = res.data && res.data.data, remote = data && Array.isArray(data.profiles) && data.profiles.length ? data.profiles : null;
      var upload = true;
      if (remote && linked === user.id && (data.saved || 0) >= store.get('rr:pmod', 0)) { profiles = remote.map(copyProfile); upload = false; }
      else if (remote && linked !== user.id) profiles = mergeProfiles(remote, profiles);
      linked = user.id; store.set('rr:linked', linked);
      store.set('rr:profiles', profiles);
      useProfile(curId); store.set('rr:profile', curId);
      acctMsg = '';
      if (upload) { store.set('rr:pmod', Date.now()); push(true); }
      rerender(); refreshAcct();
    }, function () { acctMsg = 'Couldn\u2019t reach your account. Your profiles are still on this phone.'; refreshAcct(); });
  }
  function push(now) {
    if (!sb || !user || linked !== user.id) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      var row = { user_id: user.id, data: { v: 1, saved: store.get('rr:pmod', Date.now()), profiles: profiles }, updated_at: new Date().toISOString() };
      sb.from('rink_profiles').upsert(row).then(function (res) {
        acctMsg = res.error ? 'Couldn\u2019t save to your account (' + res.error.message + '). Your changes are kept on this phone.' : '';
        refreshAcct();
      }, function () { acctMsg = 'Couldn\u2019t save to your account. Your changes are kept on this phone.'; refreshAcct(); });
    }, now ? 0 : 700);
  }
  function home() { return location.origin + location.pathname; }
  function acctOpen() { return sheet.open && document.getElementById('acct'); }
  function refreshAcct() { if (acctOpen()) renderAcct(); }
  function openAccount() {
    document.getElementById('sheet-body').innerHTML = '<div id="acct"></div>';
    if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
    renderAcct();
    if (!sb && SB_URL && SB_KEY) startAuth().then(renderAcct, function () { acctMsg = 'Sign-in couldn\u2019t load. Check your connection.'; renderAcct(); });
  }
  function renderAcct() {
    var el = document.getElementById('acct');
    if (!el) return;
    var h = '<h2 id="sheet-title" style="margin:0 0 6px">' + (user ? 'Your account' : 'Sign in') + '</h2>';
    var msg = acctMsg ? '<p class="warn" role="status">' + esc(acctMsg) + '</p>' : '';
    if (!SB_URL || !SB_KEY) {
      h += '<p class="muted">Sign-in isn\u2019t connected yet. It works once the Supabase project\u2019s address and key are added to the app.</p>';
    } else if (!sb) {
      h += msg + '<p class="muted">Loading\u2026</p>';
    } else if (user) {
      h += '<p style="margin:0 0 4px">Signed in as <b>' + esc(user.email || 'you') + '</b></p>' + msg +
        (acctMsg ? '' : '<p class="muted small" style="margin:0">Your profiles and saved rinks are saved to your account. Sign in on another device to see them there.</p>') +
        '<div class="btnrow"><button type="button" class="btn" data-act="signout">Sign out</button><button type="button" class="btn" data-act="closesheet">Close</button></div>';
    } else if (acctSent) {
      h += msg + '<p>We sent a sign-in link to <b>' + esc(acctSent) + '</b>. Open it on the device you want to sign in on.</p>' +
        '<p class="muted small">No email after a few minutes? Check your junk folder, or try again.</p>' +
        '<div class="btnrow"><button type="button" class="btn" data-act="acctretry">Use a different email</button><button type="button" class="btn" data-act="closesheet">Close</button></div>';
    } else {
      h += '<p class="muted small" style="margin:0 0 12px">Sign in to keep your profiles and saved rinks in an account, so they follow you to your other devices.</p>' + msg +
        '<button type="button" class="btn gbtn" data-act="google">' + GLOGO + 'Continue with Google</button>' +
        '<p class="or"><span>or</span></p>' +
        '<form id="aform"><label class="flabel" for="aemail">Email</label>' +
        '<input type="email" id="aemail" autocomplete="email" required placeholder="you@example.com">' +
        '<div class="btnrow"><button type="submit" class="btn pri">Email me a sign-in link</button><button type="button" class="btn" data-act="closesheet">Cancel</button></div></form>' +
        '<p class="muted small" style="margin-top:14px">Your account stores your email and your profiles (names, ages and saved rinks). Without signing in, everything stays on this device.</p>';
    }
    h += '<p class="small" style="margin-top:14px"><span class="muted">Sign-in is being tested, so only you can see it.</span> <button type="button" class="linkbtn" data-act="signinoff">Hide it on this device</button></p>';
    el.innerHTML = h;
  }
  var GLOGO = '<svg viewBox="0 0 48 48" aria-hidden="true" width="18" height="18"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  function signInGoogle() {
    acctMsg = '';
    sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home() } }).then(function (res) {
      if (res.error) { acctMsg = 'Google sign-in didn\u2019t start: ' + res.error.message; renderAcct(); }
    });
  }
  function signInEmail() {
    var email = document.getElementById('aemail').value.trim();
    if (!email) return;
    var btn = document.querySelector('#aform button[type=submit]');
    btn.disabled = true; btn.textContent = 'Sending\u2026';
    sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: home() } }).then(function (res) {
      if (res.error) { acctMsg = 'Couldn\u2019t send the link: ' + res.error.message; acctSent = ''; }
      else { acctMsg = ''; acctSent = email; }
      renderAcct();
    });
  }
  function signOut() {
    // Profiles stay on this device; they just stop being saved to the account.
    sb.auth.signOut().then(function () { acctMsg = ''; acctSent = ''; renderAcct(); });
  }
  if (signinOn && SB_URL && SB_KEY) startAuth().catch(function () {});

  // ---------- Change this app (owner only) ----------
  // Opens Claude Code with this project selected and the request filled in.
  // Only the owner's Claude account can change the repository, so this is safe on a public site.
  function claudeLink(text) {
    var where = (location.hash.replace(/^#/, '') || 'mine');
    var q = text.trim() ? 'Change to the Rink Report app (seen on the "' + where + '" screen): ' + text.trim() : '';
    return 'https://claude.ai/code/new?repo=' + REPO + (q ? '&q=' + encodeURIComponent(q) : '');
  }
  function openOwner() {
    document.getElementById('sheet-body').innerHTML =
      '<h2 id="sheet-title" style="margin:0 0 6px">Change this app</h2>' +
      '<p class="muted small" style="margin:0 0 10px">Describe what you want changed. This opens Claude Code with the rink-report project selected. Check the request there and send it. The site updates a few minutes after Claude saves the change.</p>' +
      '<label class="flabel" for="ochange">What should change?</label>' +
      '<textarea id="ochange" placeholder="For example: show the rink\u2019s distance in big type on the map popup"></textarea>' +
      '<div class="btnrow"><a class="btn pri" id="ogo" href="' + claudeLink('') + '" target="_blank" rel="noopener">Open in Claude</a>' +
      '<button type="button" class="btn" data-act="closesheet">Close</button></div>' +
      '<p class="small" style="margin-top:14px"><button type="button" class="btn small" data-act="owneroff">Hide this button on this device</button></p>';
    if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
    var t = document.getElementById('ochange');
    t.addEventListener('input', function () { document.getElementById('ogo').href = claudeLink(t.value); });
    t.focus();
  }

  function saveFilters() {
    store.set('rr:filters', { kinds: F.kinds, setting: F.setting, time: F.time, dist: F.dist, sort: F.sort, mode: F.mode });
    profile().kinds = F.kinds.slice(); saveProfiles();
  }
  function isFav(id) { return favs.indexOf(id) !== -1; }
  function toggleFav(id) {
    if (isFav(id)) favs = favs.filter(function (x) { return x !== id; });
    else favs.push(id);
    profile().favs = favs.slice(); saveProfiles();
  }

  // ---------- filtering ----------
  function settingOk(r, setting) {
    if (setting === 'outdoor') return r.type === 'outdoor' || r.type === 'both';
    if (setting === 'indoor') return r.type === 'indoor' || r.type === 'both';
    return true;
  }
  function ageOk(s) {
    var a = profile().age;
    return a == null || (a >= (s.amin || 0) && (s.amax == null || a <= s.amax));
  }
  // The activities and age of the current profile.
  function kindOk(s) { return (!F.kinds.length || F.kinds.indexOf(s.a.kind) !== -1) && ageOk(s); }
  function picked() { return F.kinds.length || profile().age != null; }
  function pickNote() {
    var a = profile().age;
    if (F.kinds.length && a != null) return ' for the activities and age you picked';
    if (F.kinds.length) return ' for the activities you picked';
    return a != null ? ' for age ' + a : '';
  }
  function timeOk(s) {
    if (F.time === 'morning') return s.sm < 720;
    if (F.time === 'afternoon') return s.sm >= 720 && s.sm < 1020;
    if (F.time === 'evening') return s.sm >= 1020;
    return true;
  }
  function distOk(r) { if (!F.dist || !loc) return true; var d = distOf(r); return d != null && d <= F.dist; }
  function textOk(s, q) {
    if (!q) return true;
    return (s.a.name + ' ' + s.r.name + ' ' + (s.r.address || '') + ' ' + (s.r.district || '')).toLowerCase().indexOf(q) !== -1;
  }
  function state(s, t) {
    if (s.d < t.date) return 'past';
    if (s.d > t.date) return 'later';
    if (t.min >= s.em) return 'past';
    if (t.min >= s.sm) return 'on';
    return 'later';
  }
  function nextFor(r, t, useKinds) {
    var list = byRink[r.id] || [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (state(s, t) === 'past') continue;
      if (useKinds && !kindOk(s)) continue;
      return s;
    }
    return null;
  }

  // ---------- shared pieces ----------
  function badge(s, t) {
    var st = state(s, t);
    if (st === 'on') return '<span class="badge on">On now</span>';
    if (s.d === t.date && st === 'later' && s.sm - t.min <= 120) return '<span class="badge soon">In ' + until(s.sm - t.min) + '</span>';
    return '';
  }
  function sessRow(s, t, opts) {
    opts = opts || {};
    var st = state(s, t), d = distOf(s.r);
    var tags = ['<span class="tag">' + esc(ages(s.amin, s.amax)) + '</span>'];
    if (s.a.unsup) tags.push('<span class="tag">Unsupervised</span>');
    if (s.r.type === 'outdoor' && !opts.hideRink) tags.push('<span class="tag">Outdoor</span>');
    var sub = opts.hideRink ? KIND[s.a.kind] : esc(s.r.name) + (d != null ? ', ' + fmtKm(d) : '');
    if (opts.showDay) sub = esc(dayName(s.d, t.date)) + ', ' + sub;
    return '<button type="button" class="srow' + (st === 'past' ? ' past' : '') + '" data-act="sess" data-i="' + s.i + '">' +
      '<span class="st"><b>' + fmtTime(s.s) + '</b><small>to ' + fmtTime(s.e) + '</small></span>' +
      '<span><span class="sn">' + esc(cleanName(s.a.name)) + '</span><span class="sr">' + sub + '</span><span class="tg">' + tags.join('') + '</span></span>' +
      badge(s, t) + '</button>';
  }
  function dayStrip(selected, today, act) {
    var h = '<div class="days" role="group" aria-label="Day">';
    for (var i = 0; i < 14; i++) {
      var d = addDays(today, i), o = dateObj(d);
      var top = i === 0 ? 'Today' : o.toLocaleDateString('en-CA', { weekday: 'short', timeZone: 'UTC' });
      h += '<button type="button" data-act="' + act + '" data-d="' + d + '" aria-pressed="' + (d === selected) + '"><small>' + top + '</small><b>' + o.getUTCDate() + '</b></button>';
    }
    return h + '</div>';
  }
  function kindChips() {
    return '<div class="chips" role="group" aria-label="Activity">' + Object.keys(KIND).map(function (k) {
      return '<button type="button" class="chip" data-act="kind" data-v="' + k + '" aria-pressed="' + (F.kinds.indexOf(k) !== -1) + '">' + KIND[k] + '</button>';
    }).join('') + '</div>';
  }
  function seg(act, value, options) {
    return '<div class="seg" role="group">' + Object.keys(options).map(function (k) {
      return '<button type="button" data-act="' + act + '" data-v="' + k + '" aria-pressed="' + (String(value) === k) + '">' + options[k] + '</button>';
    }).join('') + '</div>';
  }
  function starBtn(r) {
    var on = isFav(r.id);
    return '<button type="button" class="star" data-act="fav" data-id="' + esc(r.id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Remove ' : 'Save ') + esc(r.name) + (on ? ' from' : ' to') + ' My rinks">' + STAR + '</button>';
  }
  function footer() {
    var when = generated ? new Date(generated) : null, h = '<div class="foot">';
    if (when && (Date.now() - when.getTime()) > 3 * 86400000) {
      h += '<p class="warn">Schedules were last updated ' + when.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) + '. Some times may have changed.</p>';
    }
    h += '<p>Schedules from City of Toronto Open Data' + (when ? ', updated ' + when.toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') +
      '. Times can change at short notice, so check the City\u2019s page for a rink before you go.</p>' +
      '<p>Contains information licensed under the <a href="' + LICENCE_URL + '" target="_blank" rel="noopener">Open Government Licence \u2013 Toronto</a>. Not affiliated with the City of Toronto.</p></div>';
    return h;
  }

  // ---------- My rinks ----------
  function renderMine() {
    var t = now(), day = mineDay || t.date;
    var h = '<h1>My rinks</h1>' + profileBar();
    if (!favs.length) {
      var who = profiles.length > 1 ? esc(profile().name) + '\u2019s' : 'the';
      h += '<div class="panel empty" style="margin-top:12px"><h3>Save ' + who + ' rinks</h3>' +
        '<p class="muted">Tap the star on any rink and its sessions show up here in one timeline, with what\u2019s on now and what\u2019s next.</p>' +
        '<div class="btnrow"><a class="btn pri" href="#find" data-mode="rinks">Browse rinks</a><a class="btn" href="#map">Open the map</a></div></div>';
      view.innerHTML = h + nearSoon(t) + footer();
      return;
    }
    h += dayStrip(day, t.date, 'mineday') + kindChips();
    var list = (byDate[day] || []).filter(function (s) { return isFav(s.r.id) && kindOk(s); });
    if (!list.length) {
      h += '<p class="count">No sessions at your rinks ' + (day === t.date ? 'today' : 'on ' + dayName(day, t.date)) + pickNote() + '.</p>';
    } else if (day === t.date) {
      var on = list.filter(function (s) { return state(s, t) === 'on'; });
      var next = list.filter(function (s) { return state(s, t) === 'later'; });
      var past = list.filter(function (s) { return state(s, t) === 'past'; });
      if (on.length) h += '<h2>On now</h2><div class="list">' + on.map(function (s) { return sessRow(s, t); }).join('') + '</div>';
      h += '<h2>' + (on.length ? 'Later today' : 'Up next') + '</h2>' + (next.length ? '<div class="list">' + next.map(function (s) { return sessRow(s, t); }).join('') + '</div>' : '<p class="muted">Nothing else today at your rinks.</p>');
      if (past.length) h += '<details class="more"><summary>Earlier today (' + past.length + ')</summary><div class="list">' + past.map(function (s) { return sessRow(s, t); }).join('') + '</div></details>';
    } else {
      h += '<h2>' + esc(dayName(day, t.date)) + '</h2><div class="list">' + list.map(function (s) { return sessRow(s, t); }).join('') + '</div>';
    }
    h += '<h2>Your rinks</h2><div class="list">' + favs.filter(function (id) { return rinks[id]; }).map(function (id) { return rinkRow(rinks[id], t); }).join('') + '</div>';
    view.innerHTML = h + footer();
  }
  function profileBar() {
    var p = profile();
    var h = '<div class="profiles"><div class="chips" role="group" aria-label="Profile">';
    profiles.forEach(function (x) {
      var first = Array.from(x.name)[0] || '?';
      h += '<button type="button" class="chip pchip" data-act="profile" data-id="' + esc(x.id) + '" aria-pressed="' + (x.id === p.id) + '">' +
        '<span class="av" aria-hidden="true">' + esc(first.toUpperCase()) + '</span>' + esc(x.name) + '</button>';
    });
    h += '<button type="button" class="chip padd" data-act="padd">+ Add profile</button></div>' +
      '<button type="button" class="linkbtn" data-act="pedit" aria-label="Edit ' + esc(p.name) + '\u2019s profile">Edit</button></div>';
    if (p.age != null) h += '<p class="muted small" style="margin:0">Showing sessions open to age ' + p.age + '.</p>';
    return h;
  }
  function openProfile(isNew) {
    var p = isNew ? { name: '', age: null } : profile();
    document.getElementById('sheet-body').innerHTML =
      '<h2 id="sheet-title" style="margin:0 0 6px">' + (isNew ? 'Add a profile' : 'Edit profile') + '</h2>' +
      '<p class="muted small" style="margin:0 0 12px">' + (isNew ? 'Each profile has its own saved rinks and activities, so everyone who uses this phone can keep their own list. ' : '') +
      'Profiles are kept on this device only.</p>' +
      '<form id="pform" data-new="' + (isNew ? 1 : 0) + '">' +
      '<label class="flabel" for="pname">Name</label>' +
      '<input type="text" id="pname" maxlength="24" autocomplete="off" required value="' + esc(p.name) + '" placeholder="For example: Sam">' +
      '<label class="flabel" for="page" style="margin-top:12px">Age (optional)</label>' +
      '<input type="number" id="page" inputmode="numeric" min="1" max="99" value="' + (p.age != null ? p.age : '') + '" style="max-width:8rem">' +
      '<p class="muted small" style="margin:4px 0 0">With an age, only sessions open to that age show up.</p>' +
      '<div class="btnrow"><button type="submit" class="btn pri">' + (isNew ? 'Add profile' : 'Save') + '</button>' +
      '<button type="button" class="btn" data-act="closesheet">Cancel</button></div></form>' +
      (!isNew && profiles.length > 1 ? '<p style="margin-top:16px"><button type="button" class="btn small" data-act="pdel">Delete this profile</button></p>' : '');
    if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
    document.getElementById('pname').focus();
  }
  function saveProfileForm(form) {
    var name = document.getElementById('pname').value.trim().slice(0, 24);
    if (!name) { document.getElementById('pname').focus(); return; }
    var raw = document.getElementById('page').value.trim(), age = raw === '' ? null : Math.round(+raw);
    if (age != null && !(age >= 1 && age <= 99)) age = null;
    if (form.dataset.new === '1') {
      var p = { id: 'p' + Date.now().toString(36), name: name, age: age, favs: [], kinds: [] };
      profiles.push(p); useProfile(p.id);
    } else {
      profile().name = name; profile().age = age;
    }
    saveProfiles(); closeSheet(); rerender();
  }
  function deleteProfile() {
    var p = profile();
    if (profiles.length < 2 || !confirm('Delete ' + p.name + '\u2019s profile and saved rinks from this device?')) return;
    profiles = profiles.filter(function (x) { return x.id !== p.id; });
    useProfile(profiles[0].id); saveProfiles(); closeSheet(); rerender();
  }
  function nearSoon(t) {
    // A taste of what's on, so the first screen is useful before any rink is saved.
    var list = (byDate[t.date] || []).filter(function (s) { return state(s, t) !== 'past' && kindOk(s); });
    if (loc) list.sort(function (a, b) { return (distOf(a.r) || 99) - (distOf(b.r) || 99) || a.sm - b.sm; });
    list = list.slice(0, 8);
    if (!list.length) return '';
    return '<h2>' + (loc ? 'Coming up near you' : 'Coming up today') + '</h2><div class="list">' + list.map(function (s) { return sessRow(s, t); }).join('') + '</div>';
  }

  // ---------- Find ----------
  function renderFind() {
    var t = now();
    if (!F.day || F.day < t.date) F.day = t.date;
    var active = F.kinds.length + (F.setting !== 'any') + (F.time !== 'any') + (F.dist ? 1 : 0);
    var h = '<h1>Find a skate</h1>' +
      '<div class="sticky"><input type="search" id="q" placeholder="Search rinks or activities" aria-label="Search rinks or activities" value="' + esc(F.q) + '" autocomplete="off">' +
      '<div class="row2" style="margin-top:10px">' + seg('mode', F.mode, { sessions: 'Sessions', rinks: 'Rinks' }) +
      seg('sort', F.sort, { soon: F.mode === 'rinks' ? 'A–Z' : 'Soonest', close: 'Closest' }) + '</div></div>';
    h += '<div id="daywrap"' + (F.mode === 'rinks' ? ' hidden' : '') + '>' + dayStrip(F.day, t.date, 'findday') + '</div>';
    h += '<details class="more" id="fdetails"' + (store.get('rr:fopen', false) ? ' open' : '') + '><summary>Filters' + (active ? ' (' + active + ')' : '') + '</summary><div class="filters">' +
      '<div><span class="flabel">Activity</span>' + kindChips() + '</div>' +
      '<div class="row2"><div><span class="flabel">Rink</span>' + seg('setting', F.setting, { any: 'Any', outdoor: 'Outdoor', indoor: 'Indoor' }) + '</div>' +
      '<div><span class="flabel">Time</span>' + seg('time', F.time, { any: 'Any', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }) + '</div></div>' +
      '<div><span class="flabel">Distance</span><div class="row2">' + seg('dist', F.dist, { 0: 'Any', 2: '2 km', 5: '5 km', 10: '10 km' }) +
      (loc ? '<span class="muted small">Using your location</span>' : '<button type="button" class="btn small" data-act="locate">Use my location</button>') + '</div>' +
      (locMsg ? '<p class="muted small" role="status">' + esc(locMsg) + '</p>' : '') + '</div>' +
      (active ? '<div><button type="button" class="btn small" data-act="clear">Clear filters</button></div>' : '') +
      '</div></details><div id="results"></div>';
    view.innerHTML = h + footer();
    var d = document.getElementById('fdetails');
    d.addEventListener('toggle', function () { store.set('rr:fopen', d.open); });
    renderResults();
  }
  function renderResults() {
    var t = now(), el = document.getElementById('results');
    if (!el) return;
    var q = F.q.trim().toLowerCase();
    if (F.mode === 'rinks') {
      var rs = rinkList.filter(function (r) {
        return settingOk(r, F.setting) && distOk(r) && (!q || (r.name + ' ' + (r.address || '') + ' ' + (r.district || '')).toLowerCase().indexOf(q) !== -1);
      });
      if (F.sort === 'close' && loc) rs.sort(function (a, b) { return (distOf(a) || 999) - (distOf(b) || 999); });
      el.innerHTML = '<p class="count">' + rs.length + ' rink' + (rs.length === 1 ? '' : 's') + (F.sort === 'close' && !loc ? '. Turn on your location to sort by distance.' : '') + '</p>' +
        (rs.length ? '<div class="list">' + rs.map(function (r) { return rinkRow(r, t); }).join('') + '</div>' : '<p class="muted">No rinks match. Try a different search or clear the filters.</p>');
      return;
    }
    var list = (byDate[F.day] || []).filter(function (s) {
      return state(s, t) !== 'past' && kindOk(s) && timeOk(s) && settingOk(s.r, F.setting) && distOk(s.r) && textOk(s, q);
    });
    if (F.sort === 'close' && loc) list = list.slice().sort(function (a, b) { return (distOf(a.r) || 999) - (distOf(b.r) || 999) || a.sm - b.sm; });
    var shown = list.slice(0, findLimit);
    el.innerHTML = '<p class="count">' + list.length + ' session' + (list.length === 1 ? '' : 's') + ' ' + (F.day === t.date ? 'still to come today' : dayName(F.day, t.date)) +
      (profile().age != null ? ' for ' + esc(profile().name) + ', age ' + profile().age : '') +
      (F.sort === 'close' && !loc ? '. Turn on your location to sort by distance.' : '') + '</p>' +
      (shown.length ? '<div class="list">' + shown.map(function (s) { return sessRow(s, t); }).join('') + '</div>' : '<p class="muted">Nothing matches. Try another day or clear the filters.</p>') +
      (list.length > shown.length ? '<div class="btnrow"><button type="button" class="btn" data-act="more">Show more (' + (list.length - shown.length) + ' left)</button></div>' : '');
  }
  function rinkRow(r, t) {
    var n = nextFor(r, t, true), d = distOf(r);
    var meta = [TYPE[r.type] || 'Rink'];
    if (d != null) meta.push(fmtKm(d));
    var next = n ? 'Next: ' + esc(cleanName(n.a.name)) + ', ' + esc(n.d === t.date ? 'today' : dayName(n.d, t.date)) + ' at ' + fmtTime(n.s) : 'No upcoming sessions' + (picked() ? ' that fit your picks' : '');
    return '<div class="rrow"><div><a class="rn" href="#rink-' + encodeURIComponent(r.id) + '">' + esc(r.name) + '</a>' +
      '<span class="sr">' + esc(meta.join(', ')) + (r.district ? ', ' + esc(r.district) : '') + '</span><span class="sr">' + next + '</span></div>' + starBtn(r) + '</div>';
  }

  // ---------- Rink page ----------
  function renderRink(id) {
    var r = rinks[id], t = now();
    if (!r) { view.innerHTML = '<a class="back" href="#find">Back</a><p>That rink isn\u2019t in this week\u2019s City schedules.</p>' + footer(); return; }
    var day = rinkDay[id] || t.date;
    var d = distOf(r);
    var facts = ['<span class="tag">' + esc(TYPE[r.type] || 'Rink') + '</span>'];
    if (r.district) facts.push('<span class="tag">' + esc(r.district) + '</span>');
    if (d != null) facts.push('<span class="tag">' + fmtKm(d) + ' away</span>');
    var h = '<a class="back" href="#find" data-act="back">Back</a>' +
      '<div class="rhead"><div><h1>' + esc(r.name) + '</h1><div class="sr">' + esc(r.address || '') + '</div></div>' + starBtn(r) + '</div>' +
      '<div class="facts">' + facts.join('') + '</div>' +
      '<div class="btnrow"><a class="btn pri small" href="' + directions(r) + '" target="_blank" rel="noopener">Directions</a>' +
      '<a class="btn small" href="' + cityPage(r) + '" target="_blank" rel="noopener">City page</a>' +
      (r.type !== 'indoor' ? '<a class="btn small" href="' + STATUS_URL + '" target="_blank" rel="noopener">Outdoor rink closures</a>' : '') +
      '<button type="button" class="btn small" data-act="share" data-id="' + esc(r.id) + '">Share</button></div>' +
      (r.ttc ? '<p class="muted small">TTC: ' + esc(r.ttc) + '</p>' : '') +
      dayStrip(day, t.date, 'rinkday');
    var list = (byDate[day] || []).filter(function (s) { return s.r.id === id; });
    h += '<h2>' + esc(dayName(day, t.date)) + '</h2>' +
      (list.length ? '<div class="list">' + list.map(function (s) { return sessRow(s, t, { hideRink: true }); }).join('') + '</div>' : '<p class="muted">No drop-in sessions scheduled this day.</p>');
    view.innerHTML = h + footer();
  }

  // ---------- Session sheet ----------
  function openSession(i) {
    var s = sessions[i], t = now(), r = s.r;
    var tags = [ages(s.amin, s.amax)].concat(s.a.tags);
    if (s.a.unsup) tags.push('Unsupervised');
    var st = state(s, t);
    var status = st === 'on' ? 'On now, ends in ' + until(s.em - t.min) : (s.d === t.date && st === 'later' ? 'Starts in ' + until(s.sm - t.min) : '');
    document.getElementById('sheet-body').innerHTML =
      '<p class="muted small" style="margin:0">' + esc(KIND[s.a.kind]) + '</p>' +
      '<h2 id="sheet-title" style="margin:2px 0 0">' + esc(cleanName(s.a.name)) + '</h2>' +
      '<p class="when">' + esc(dayName(s.d, t.date)) + ', ' + fmtRange(s.s, s.e) + '</p>' +
      (status ? '<p style="margin:0 0 6px"><span class="badge ' + (st === 'on' ? 'on' : 'soon') + '">' + status + '</span></p>' : '') +
      '<div class="tg">' + tags.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>' +
      (s.a.unsup ? '<p class="muted small">Unsupervised: no City staff supervise this session.</p>' : '') +
      '<p style="margin:14px 0 0"><a href="#rink-' + encodeURIComponent(r.id) + '" data-act="closesheet"><b>' + esc(r.name) + '</b></a><br><span class="muted">' + esc(r.address || '') + (distOf(r) != null ? ', ' + fmtKm(distOf(r)) + ' away' : '') + '</span></p>' +
      '<div class="btnrow"><a class="btn pri" href="' + directions(r) + '" target="_blank" rel="noopener">Directions</a>' +
      '<a class="btn" href="' + cityPage(r) + '" target="_blank" rel="noopener">City page</a>' +
      '<button type="button" class="btn" data-act="closesheet">Close</button></div>';
    if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
  }
  function closeSheet() { if (sheet.open) { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); } }
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });

  // ---------- Map ----------
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);
      var js = document.createElement('script');
      js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      js.onload = resolve; js.onerror = reject;
      document.head.appendChild(js);
    });
  }
  function showMap() {
    mapwrap.hidden = false;
    document.querySelectorAll('[data-act="mapset"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === F.setting)); });
    loadLeaflet().then(function () {
      if (!map) {
        map = L.map('map').setView([43.705, -79.4], 11);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(map);
        layer = L.layerGroup().addTo(map);
      }
      drawMarkers();
      setTimeout(function () { map.invalidateSize(); }, 0);
    }, function () {
      var m = document.getElementById('mapmsg');
      m.hidden = false; m.textContent = 'The map couldn\u2019t load. Check your connection, or use Find to browse rinks.';
    });
  }
  function drawMarkers() {
    if (!map) return;
    var t = now();
    layer.clearLayers();
    rinkList.forEach(function (r) {
      if (r.lat == null || !settingOk(r, F.setting)) return;
      var n = nextFor(r, t, true);
      if (F.kinds.length && !n) return;
      var color = r.type === 'indoor' ? cssVar('--in') : cssVar('--out');
      var m = L.circleMarker([r.lat, r.lng], { radius: 8, weight: 2, color: cssVar('--card') || '#fff', fillColor: color, fillOpacity: 1 });
      var next = n ? (state(n, t) === 'on' ? 'On now: ' : 'Next: ') + esc(cleanName(n.a.name)) + ', ' + esc(n.d === t.date ? 'today' : dayName(n.d, t.date)) + ' ' + fmtTime(n.s) : 'No upcoming sessions';
      m.bindPopup('<b>' + esc(r.name) + '</b><br><span class="muted">' + esc(TYPE[r.type] || 'Rink') + (distOf(r) != null ? ', ' + fmtKm(distOf(r)) : '') + '</span><br>' + next +
        '<br><a href="#rink-' + encodeURIComponent(r.id) + '">See schedule</a>');
      layer.addLayer(m);
    });
    if (loc) {
      if (meMarker) meMarker.remove();
      meMarker = L.circleMarker([loc.lat, loc.lng], { radius: 7, weight: 3, color: '#fff', fillColor: cssVar('--red'), fillOpacity: 1 }).addTo(map).bindPopup('You are here');
    }
  }

  // ---------- location ----------
  function locate(after) {
    if (!navigator.geolocation) { locMsg = 'Your browser can\u2019t share a location.'; after && after(); return; }
    locMsg = 'Finding you…'; after && after();
    navigator.geolocation.getCurrentPosition(function (p) {
      loc = { lat: p.coords.latitude, lng: p.coords.longitude }; locMsg = '';
      after && after();
      if (map && !mapwrap.hidden) { drawMarkers(); map.setView([loc.lat, loc.lng], 13); }
    }, function () {
      locMsg = 'Location is off. Allow location for this site in your browser settings to sort by distance.';
      after && after();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  // ---------- routing ----------
  function route() {
    var hash = location.hash.replace(/^#/, '') || 'mine';
    var showAcct = false;
    if (hash === 'signin') {
      // Visiting #signin once shows the "Sign in" button on this device (while sign-in is being tested).
      signinOn = true; store.set('rr:signin', true); applySignin(); showAcct = true;
      history.replaceState(null, '', '#mine'); hash = 'mine';
    }
    if (hash === 'owner') {
      // Visiting #owner once shows the "Change app" button on this device.
      owner = true; store.set('rr:owner', true); applyOwner();
      history.replaceState(null, '', '#mine'); hash = 'mine';
    }
    var tab = hash.indexOf('rink-') === 0 ? 'find' : hash;
    if (['mine', 'find', 'map'].indexOf(tab) === -1) tab = 'mine';
    document.querySelectorAll('.tabs a').forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    closeSheet();
    if (hash === 'map') { view.hidden = true; showMap(); return; }
    mapwrap.hidden = true; view.hidden = false;
    if (hash.indexOf('rink-') === 0) renderRink(decodeURIComponent(hash.slice(5)));
    else if (hash === 'find') renderFind();
    else renderMine();
    window.scrollTo(0, 0);
    if (showAcct) openAccount();
  }
  function rerender() {
    var hash = location.hash.replace(/^#/, '') || 'mine';
    if (hash === 'map') drawMarkers();
    else if (hash.indexOf('rink-') === 0) renderRink(decodeURIComponent(hash.slice(5)));
    else if (hash === 'find') renderFind();
    else renderMine();
  }
  window.addEventListener('hashchange', route);

  // ---------- events ----------
  function press(group, value) {
    document.querySelectorAll('[data-act="' + group + '"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(value))); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act], a[data-mode]');
    if (!b) return;
    if (b.dataset.mode) { F.mode = b.dataset.mode; saveFilters(); return; }
    var act = b.dataset.act;
    var keepScroll = window.scrollY;
    switch (act) {
      case 'sess': openSession(+b.dataset.i); return;
      case 'closesheet': closeSheet(); return;
      case 'back': if (history.length > 1) { e.preventDefault(); history.back(); } else { e.preventDefault(); location.hash = '#find'; } return;
      case 'fav': toggleFav(b.dataset.id); b.setAttribute('aria-pressed', String(isFav(b.dataset.id))); if ((location.hash || '#mine') === '#mine') { rerender(); window.scrollTo(0, keepScroll); } return;
      case 'mineday': mineDay = b.dataset.d; rerender(); window.scrollTo(0, keepScroll); return;
      case 'rinkday': rinkDay[decodeURIComponent(location.hash.slice(6))] = b.dataset.d; rerender(); window.scrollTo(0, keepScroll); return;
      case 'findday': F.day = b.dataset.d; findLimit = 60; press('findday', null); b.setAttribute('aria-pressed', 'true'); renderResults(); return;
      case 'kind':
        var k = b.dataset.v;
        F.kinds = F.kinds.indexOf(k) === -1 ? F.kinds.concat(k) : F.kinds.filter(function (x) { return x !== k; });
        saveFilters(); b.setAttribute('aria-pressed', String(F.kinds.indexOf(k) !== -1));
        if (location.hash === '#find') { findLimit = 60; renderResults(); refreshFilterCount(); } else { rerender(); window.scrollTo(0, keepScroll); }
        return;
      case 'mode': F.mode = b.dataset.v; saveFilters(); findLimit = 60; renderFind(); return;
      case 'sort':
        F.sort = b.dataset.v; saveFilters(); findLimit = 60;
        if (F.sort === 'close' && !loc) { locate(renderFind); return; }
        press('sort', F.sort); renderResults(); return;
      case 'setting': case 'time':
        F[act] = b.dataset.v; saveFilters(); findLimit = 60;
        press(act, F[act]); renderResults(); refreshFilterCount(); return;
      case 'dist':
        F.dist = +b.dataset.v; saveFilters(); findLimit = 60;
        if (F.dist && !loc) { locate(renderFind); return; }
        press('dist', F.dist); renderResults(); refreshFilterCount(); return;
      case 'clear': F.kinds = []; F.setting = 'any'; F.time = 'any'; F.dist = 0; saveFilters(); renderFind(); return;
      case 'more': findLimit += 60; renderResults(); return;
      case 'locate': locate(location.hash === '#find' ? renderFind : null); return;
      case 'mapset': F.setting = b.dataset.v; saveFilters(); press('mapset', F.setting); drawMarkers(); return;
      case 'share': share(rinks[b.dataset.id]); return;
      case 'owner': openOwner(); return;
      case 'profile': useProfile(b.dataset.id); saveProfiles(); mineDay = null; rerender(); window.scrollTo(0, keepScroll); return;
      case 'padd': openProfile(true); return;
      case 'pedit': openProfile(false); return;
      case 'pdel': deleteProfile(); return;
      case 'account': openAccount(); return;
      case 'google': if (sb) signInGoogle(); return;
      case 'signout': if (sb) signOut(); return;
      case 'acctretry': acctSent = ''; acctMsg = ''; renderAcct(); return;
      case 'signinoff': signinOn = false; store.set('rr:signin', false); applySignin(); closeSheet(); return;
      case 'owneroff': owner = false; store.set('rr:owner', false); applyOwner(); closeSheet(); return;
    }
  });
  function refreshFilterCount() {
    var s = document.querySelector('#fdetails summary');
    if (!s) return;
    var n = F.kinds.length + (F.setting !== 'any') + (F.time !== 'any') + (F.dist ? 1 : 0);
    s.textContent = 'Filters' + (n ? ' (' + n + ')' : '');
  }
  document.addEventListener('submit', function (e) {
    if (e.target.id === 'pform') { e.preventDefault(); saveProfileForm(e.target); }
    if (e.target.id === 'aform') { e.preventDefault(); if (sb) signInEmail(); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'q') { F.q = e.target.value; findLimit = 60; renderResults(); }
  });
  function share(r) {
    if (!r) return;
    var url = location.href.split('#')[0] + '#rink-' + encodeURIComponent(r.id);
    var data = { title: r.name + ' skating schedule', url: url };
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { alertLine('Link copied'); }, function () { alertLine(url); });
    else alertLine(url);
  }
  function alertLine(text) {
    var p = document.createElement('p');
    p.className = 'muted small'; p.setAttribute('role', 'status'); p.textContent = text;
    var row = view.querySelector('.btnrow');
    if (row) row.insertAdjacentElement('afterend', p);
    setTimeout(function () { p.remove(); }, 4000);
  }

  // ---------- data ----------
  function load() {
    Promise.all([
      fetch('data/rinks.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
      fetch('data/sessions.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    ]).then(function (res) {
      generated = res[1].generated || res[0].generated;
      res[0].rinks.forEach(function (r) { rinks[r.id] = r; });
      rinkList = res[0].rinks.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var acts = res[1].activities;
      res[1].sessions.forEach(function (row) {
        var r = rinks[row[1]];
        if (!r) return;
        var s = { i: sessions.length, a: acts[row[0]], r: r, d: row[2], s: row[3], e: row[4], sm: toMin(row[3]), em: toMin(row[4]), amin: row[5], amax: row[6] };
        sessions.push(s);
        (byDate[s.d] = byDate[s.d] || []).push(s);
        (byRink[r.id] = byRink[r.id] || []).push(s);
      });
      useProfile(curId);
      route();
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' }).then(function (p) { if (p.state === 'granted') locate(rerender); }, function () {});
      }
      // Keep "on now" and countdowns current without disturbing what the person is doing.
      setInterval(function () {
        if (sheet.open || location.hash === '#map') return;
        if (location.hash === '#find') { renderResults(); return; }
        var y = window.scrollY; rerender(); window.scrollTo(0, y);
      }, 60000);
    }).catch(function () {
      view.innerHTML = '<div class="panel" style="margin-top:12px"><h3>Schedules didn\u2019t load</h3><p class="muted">Check your connection and reload the page.</p><div class="btnrow"><button type="button" class="btn pri" onclick="location.reload()">Reload</button></div></div>';
    });
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  load();
})();
