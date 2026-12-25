/* Skate Scout: Toronto drop-in skating schedules. Plain JavaScript, no build step. */
(function () {
  'use strict';

  var KIND = { shinny: 'Shinny & pick-up', leisure: 'Leisure skate', figure: 'Figure skating', ringette: 'Ringette' };
  var TYPE = { outdoor: 'Outdoor', indoor: 'Indoor arena', both: 'Indoor and outdoor' };
  var KSHORT = { shinny: 'Shinny', leisure: 'Leisure', figure: 'Figure', ringette: 'Ringette' };
  function icon(d) { return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var HEART = icon('<path d="M12 20.3s-7.6-4.7-7.6-10.4A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.6 2.6c0 5.7-7.6 10.4-7.6 10.4z"/>');
  var ICON = {
    person: icon('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.4-3.7 4.2-5.6 7.5-5.6s6.1 1.9 7.5 5.6"/>'),
    sliders: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    check: icon('<path d="M4.5 12.5l4.5 4.5L19.5 6.5"/>'),
    inbox: icon('<path d="M4 13.5L6.6 6h10.8L20 13.5V19H4z"/><path d="M4 13.5h4.8l1.2 2.2h4l1.2-2.2H20"/>'),
    share: icon('<path d="M12 15V4.5M8.2 8.2L12 4.5l3.8 3.7"/><path d="M5 12v7.5h14V12"/>'),
    chat: icon('<path d="M4.5 5.5h15v10.5H10l-5.5 4z"/>'),
    warn: icon('<path d="M12 4.5l8.5 15h-17z"/><path d="M12 10v4.2M12 17v.3"/>'),
    edit: icon('<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="M13 7l4 4"/>'),
    block: icon('<circle cx="12" cy="12" r="8"/><path d="M6.4 6.4l11.2 11.2"/>'),
    doc: icon('<path d="M6 3.8h8l4 4v12.4H6z"/><path d="M14 3.8v4h4M9 12h6M9 15.5h6"/>'),
    lock: icon('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
    bell: icon('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>'),
    code: icon('<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5"/>')
  };
  var REPO = 'zgraham92/rink-report';
  // The iPhone and Android apps (see capacitor.config.json) run this same code from a copy inside the app.
  // There, schedules, closures and City events come from the live site, so they stay fresh without an app update;
  // the copy inside the app is used when the phone is offline.
  var NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var LIVE = 'https://zgraham92.github.io/rink-report/';
  function getJSON(path) {
    function get(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    return NATIVE ? get(LIVE + path).catch(function () { return get(path); }) : get(path);
  }
  if (NATIVE) document.documentElement.classList.add('native');
  var STATUS_URL = 'https://www.toronto.ca/explore-enjoy/parks-recreation/places-spaces/parks-recreation-service-alerts/outdoor-rink-closures-service-alerts/';
  var LICENCE_URL = 'https://open.toronto.ca/open-data-licence/';

  var view = document.getElementById('view');
  var mapwrap = document.getElementById('mapwrap');
  var sheet = document.getElementById('sheet');
  // On iPhones #page scrolls; everywhere else the window does (see #page in styles.css). The one that doesn't scroll stays at 0.
  var page = document.getElementById('page');
  function pageScroll() { return window.scrollY || page.scrollTop; }
  function scrollPage(y) { window.scrollTo(0, y); page.scrollTop = y; }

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
    ages: Array.isArray(saved.ages) ? saved.ages : [],
    setting: saved.setting || 'any',
    sort: saved.sort || 'soon',
    q: '', day: null
  };

  // Age groups people can pick (the owner asked for this). A session fits a group when it takes ages in from-to.
  // Adults starts at 25 so "Youth" sessions the City runs for ages 13 to 24 stay out of it.
  var AGES = {
    kids: { short: 'Kids', name: 'Kids (12 and under)', from: 0, to: 12 },
    youth: { short: 'Youth', name: 'Youth (13 to 17)', from: 13, to: 17 },
    adult: { short: 'Adults', name: 'Adults (18+)', from: 25, to: 59 },
    older: { short: '60+', name: 'Older adults (60+)', from: 60, to: 200 }
  };

  // ---------- profiles ----------
  // Each profile is one person on this device, with their own saved rinks, activities and age groups to show.
  // A person's own age is not asked for (the owner dropped that), so any age saved earlier is cleared.
  // Kept in this browser only: there are no accounts.
  var profiles = store.get('rr:profiles', null);
  if (!Array.isArray(profiles) || !profiles.length) {
    profiles = [{ id: 'p1', name: 'Me', age: null, favs: store.get('rr:favs', []), kinds: F.kinds.slice(), ages: F.ages.slice() }];
  }
  profiles.forEach(function (p) { p.age = null; });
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
    F.ages = (Array.isArray(p.ages) ? p.ages : []).filter(function (g) { return AGES[g]; });
  }
  function saveProfiles() {
    store.set('rr:profiles', profiles); store.set('rr:profile', curId); store.set('rr:pmod', Date.now());
    push(); syncReminders(); syncAlerts();
  }
  useProfile(curId);
  var loc = null, locMsg = '';
  var homeDay = null, rinkDay = {}, exLimit = 40;
  // Rinks tab: search, what to show and "near me".
  var RF = { q: '', show: 'all', near: false }, rkLimit = 25;
  (function (o) { if (o && /^(all|saved|outdoor|indoor)$/.test(o.show)) RF.show = o.show; if (o && o.near) RF.near = true; })(store.get('rr:rinksf', null));
  function saveRF() { store.set('rr:rinksf', { show: RF.show, near: RF.near }); }
  var rinkTab = {};
  var map = null, layer = null, meMarker = null;
  var owner = store.get('rr:owner', false);

  // ---------- Sign-in (being tested: only shown on devices that opened #signin) ----------
  // Supabase project address and publishable key. Both are public by design: anyone can see them in this file.
  // The database only lets a signed-in person read and change their own row (see supabase/setup.sql).
  var SB_URL = 'https://heisohguzzrvsyzlciix.supabase.co';
  var SB_KEY = 'sb_publishable_E8c4DbE1-nabue0Ot0quwg_llkgkXYk';
  var SB_LIB = 'vendor/supabase.js'; // @supabase/supabase-js 2.120.1, dist/umd/supabase.js
  // In the phone apps, sign-in is always on; on the website it's still being tested (devices that opened #signin).
  var signinOn = NATIVE || store.get('rr:signin', false);
  var pBtn = document.querySelector('.pbtn');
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
  // The round button at the top right opens the profile. Signed in, it shows the person's avatar.
  var wasAdmin = false;
  function applySignin() {
    // Admins get an "Edit" link by a rink's amenities, so redraw it when that changes.
    var isAdmin = !!(me && me.admin && sb);
    if (isAdmin !== wasAdmin) { wasAdmin = isAdmin; refreshAmen(); drawEvents(); }
    if (!pBtn) return;
    var av = user && me && window.Avatar && !isGuest();
    var html = av ? Avatar.svg(me.avatar) : ICON.person;
    if (pBtn.dataset.k !== (av ? JSON.stringify(me.avatar) : 'icon')) { pBtn.innerHTML = html; pBtn.dataset.k = av ? JSON.stringify(me.avatar) : 'icon'; }
    if (hubOpen() && hubView === 'main') drawHub();
    if (av && rinkList.length && curHash() === 'home' && !homeNamed) { homeNamed = true; var y = pageScroll(); renderHome(); scrollPage(y); }
  }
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
    if (!user) { me = null; blocks = []; myPhotoUrl = null; acctView = 'main'; applySignin(); refreshAcct(); return; }
    // Guests (anonymous sign-in) keep their profiles on this phone only.
    if (before !== user.id) { me = null; if (!user.is_anonymous) pull(); loadMe(); loadBlocks().then(function () { if (blocks.length || isDemo()) reloadPosts(); }); }
  }
  function copyProfile(p) { return { id: p.id, name: p.name, age: null, favs: (p.favs || []).slice(), kinds: (p.kinds || []).slice(), ages: (p.ages || []).slice() }; }
  function mergeProfiles(remote, local) {
    // First sign-in on this device: keep the account's profiles and add this phone's, joining saved rinks.
    var out = remote.map(copyProfile);
    local.forEach(function (p) {
      var same = out.filter(function (x) { return x.id === p.id; })[0];
      if (!same) { out.push(copyProfile(p)); return; }
      (p.favs || []).forEach(function (id) { if (same.favs.indexOf(id) === -1) same.favs.push(id); });
      if (!same.ages.length) same.ages = (p.ages || []).slice();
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
      useProfile(curId); store.set('rr:profile', curId); syncReminders(); syncAlerts();
      acctMsg = '';
      if (upload) { store.set('rr:pmod', Date.now()); push(true); }
      rerender(); refreshAcct();
    }, function () { acctMsg = 'Couldn\u2019t reach your account. Your profiles are still on this phone.'; refreshAcct(); });
  }
  function push(now) {
    if (!sb || !user || user.is_anonymous || linked !== user.id) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      var row = { user_id: user.id, data: { v: 1, saved: store.get('rr:pmod', Date.now()), profiles: profiles }, updated_at: new Date().toISOString() };
      sb.from('rink_profiles').upsert(row).then(function (res) {
        acctMsg = res.error ? 'Couldn\u2019t save to your account (' + res.error.message + '). Your changes are kept on this phone.' : '';
        refreshAcct();
      }, function () { acctMsg = 'Couldn\u2019t save to your account. Your changes are kept on this phone.'; refreshAcct(); });
    }, now ? 0 : 700);
  }
  // The web address of the app, for sign-in links and sharing (inside the phone apps, the live site).
  function home() { return NATIVE ? LIVE : location.origin + location.pathname; }
  function acctOpen() { return sheet.open && document.getElementById('acct'); }
  function refreshAcct() { if (acctOpen()) renderAcct(); }
  function openAccount() {
    if (!sheet.open) hubEntry = 'main';
    document.getElementById('sheet-body').innerHTML = '<div id="acct"></div>';
    if (!sheet.open) { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
    renderAcct();
    if (!sb && SB_URL && SB_KEY) startAuth().then(renderAcct, function () { acctMsg = 'Sign-in couldn\u2019t load. Check your connection.'; renderAcct(); });
  }
  function renderAcct() {
    var el = document.getElementById('acct');
    if (!el) return;
    var h = acctView !== 'main' && user ? '' : hubEntry === 'prefs' ? HUBBACK.replace('"main"', '"prefs"').replace('Profile', 'My skater') : HUBBACK;
    if (!(user && sb)) h += '<h2 id="sheet-title" style="margin:0 0 6px">Sign in</h2>';
    var msg = acctMsg ? '<p class="warn" role="status">' + esc(acctMsg) + '</p>' : '';
    if (!SB_URL || !SB_KEY) {
      h += '<p class="muted">Sign-in isn\u2019t connected yet. It works once the Supabase project\u2019s address and key are added to the app.</p>';
    } else if (!sb) {
      h += msg + '<p class="muted">Loading\u2026</p>';
    } else if (user && acctView === 'delete') {
      h += renderDelete(msg);
    } else if (isGuest()) {
      h += guestView(msg);
    } else if (user) {
      h += renderProfile(msg);
      if (acctView === 'avatar' || acctView === 'photo') { el.innerHTML = h; bindFile('pphoto', uploadMyPhoto); return; }
    } else if (isDemoEmail(acctSent)) {
      h += '<p class="muted small" style="margin:0 0 12px">App store reviewer account. Enter the password from the review notes.</p>' + msg +
        '<form id="dform"><label class="flabel" for="demail">Email</label>' +
        '<input type="email" id="demail" autocomplete="username" value="' + DEMO_EMAIL + '" readonly>' +
        '<label class="flabel" for="apass" style="margin-top:12px">Password</label>' +
        '<input type="password" id="apass" autocomplete="current-password" autocapitalize="off" spellcheck="false" required>' +
        '<div class="btnrow"><button type="submit" class="btn pri">Sign in</button><button type="button" class="btn" data-act="acctretry">Use a different email</button></div></form>';
    } else if (acctSent && NATIVE) {
      // In the phone apps, people type the code from the email (a link in the email would open the website instead).
      h += msg + '<p>We emailed a sign-in code to <b>' + esc(acctSent) + '</b>. Type it here.</p>' +
        '<form id="cform"><label class="flabel" for="acode">Code from the email</label>' +
        '<input type="text" id="acode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required placeholder="123456">' +
        '<div class="btnrow"><button type="submit" class="btn pri">Sign in</button><button type="button" class="btn" data-act="acctretry">Use a different email</button></div></form>' +
        '<p class="muted small">No email after a few minutes? Check your junk folder, or try again.</p>';
    } else if (acctSent) {
      h += msg + '<p>We sent a sign-in link to <b>' + esc(acctSent) + '</b>. Open it on the device you want to sign in on.</p>' +
        '<p class="muted small">No email after a few minutes? Check your junk folder, or try again.</p>' +
        '<div class="btnrow"><button type="button" class="btn" data-act="acctretry">Use a different email</button><button type="button" class="btn" data-act="closesheet">Close</button></div>';
    } else {
      h += '<p class="muted small" style="margin:0 0 12px">Sign in to keep your profiles and saved rinks in an account, so they follow you to your other devices.</p>' + msg +
        // The app stores want people to accept the terms before they can post, so this sits above every way in (guests too).
        '<div class="agree"><input type="checkbox" id="agree" form="aform" required' + (agreed ? ' checked' : '') + '><label for="agree">I agree to the <a href="' + home() + 'terms.html" target="_blank" rel="noopener">Terms of use</a> and <a href="' + home() + 'privacy.html" target="_blank" rel="noopener">Privacy policy</a>.</label></div>' +
        // Google doesn't allow its sign-in inside phone apps' built-in browsers, so the apps use email only.
        (NATIVE ? '' : '<button type="button" class="btn gbtn" data-act="google">' + GLOGO + 'Continue with Google</button>' +
        '<p class="or"><span>or</span></p>') +
        '<form id="aform"><label class="flabel" for="aemail">Email</label>' +
        '<input type="email" id="aemail" autocomplete="email" required placeholder="you@example.com">' +
        '<div class="btnrow"><button type="submit" class="btn pri">' + (NATIVE ? 'Email me a sign-in code' : 'Email me a sign-in link') + '</button><button type="button" class="btn" data-act="closesheet">Cancel</button></div></form>' +
        '<p class="or"><span>or</span></p>' +
        '<button type="button" class="btn wide" data-act="guest">Continue as a guest</button>' +
        '<p class="muted small" style="margin:6px 0 0">No account needed: guests can send rink reports and write reviews. They show as a name like Guest48213, and don\u2019t earn icebucks or get an avatar.</p>' +
        '<p class="muted small" style="margin-top:14px">Signing in lets you send rink reports, earn icebucks and build your avatar. Your account stores your email and your profiles (names, activities and saved rinks). Without signing in, everything stays on this device.</p>';
    }
    if (!NATIVE && !user && !isDemoEmail(acctSent)) h += '<p class="small" style="margin-top:14px"><span class="muted">Sign-in is being tested, so only you can see it.</span> <button type="button" class="linkbtn" data-act="signinoff">Hide it on this device</button></p>';
    el.innerHTML = h;
  }
  var GLOGO = '<svg viewBox="0 0 48 48" aria-hidden="true" width="18" height="18"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  // App Store and Google Play reviewers can't get our emails, so typing this one address asks for a password instead
  // of sending a code. The address can't exist (.example is reserved), and its password is set in the Supabase
  // dashboard: never put it here. What it sends is hidden from everyone else by supabase/10_reviewer.sql.
  var DEMO_EMAIL = 'reviewer@skatescout.example';
  // Every way in waits for the "I agree" box. Unticked, the phone points at the box and says it has to be ticked.
  var agreed = false;
  function hasAgreed() { return document.getElementById('agree').reportValidity(); }
  function isDemoEmail(email) { return String(email || '').trim().toLowerCase() === DEMO_EMAIL; }
  function isDemo() { return !!user && isDemoEmail(user.email); }
  // The database hides the reviewer account's own posts. Show them to the reviewer as anyone else would see theirs, but labelled.
  function showDemo(list, mine) {
    if (isDemo()) list.forEach(function (x) { if (x.hidden && mine(x)) { x.hidden = false; x.demo = true; } });
    return list;
  }
  function ownRep(x) { return x.user_id === user.id; }
  function ownRev(x) { return x.mine; }
  var DEMO_TAG = '<span class="rt w">Demo: only you see this</span>';
  function signInGoogle() {
    acctMsg = '';
    sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home() } }).then(function (res) {
      if (res.error) { acctMsg = 'Google sign-in didn\u2019t start: ' + res.error.message; renderAcct(); }
    });
  }
  function signInEmail() {
    var email = document.getElementById('aemail').value.trim();
    if (!email) return;
    if (isDemoEmail(email)) { askPassword(); return; }
    var btn = document.querySelector('#aform button[type=submit]');
    btn.disabled = true; btn.textContent = 'Sending\u2026';
    sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: home() } }).then(function (res) {
      if (res.error) { acctMsg = 'Couldn\u2019t send the ' + (NATIVE ? 'code' : 'link') + ': ' + res.error.message; acctSent = ''; }
      else { acctMsg = ''; acctSent = email; }
      renderAcct();
    });
  }
  // Guests use Supabase's anonymous sign-in (switched on in the dashboard; see supabase/07_guests.sql).
  // loadMe() then gives them a guest name, and runs afterGuest: the report or review they were starting.
  var afterGuest = null;
  function startGuest() {
    acctMsg = '';
    var b = document.querySelector('[data-act="guest"]');
    if (b) { b.disabled = true; b.textContent = 'Starting\u2026'; }
    sb.auth.signInAnonymously().then(function (res) {
      if (!res.error) return;
      afterGuest = null;
      acctMsg = /anonymous/i.test(res.error.message || '') ? 'Guest mode isn\u2019t switched on yet. Sign in instead, or try again later.' : 'Guest mode couldn\u2019t start: ' + res.error.message;
      renderAcct();
    });
  }
  function guestView(msg) {
    var h = '<h2 id="sheet-title" style="margin:0 0 10px">You\u2019re a guest</h2>' + msg + warn(profMsg);
    if (!me || !me.username) return h + '<p class="muted">Loading\u2026</p>';
    return h + '<p>Your rink reports and reviews show as <b>' + esc(me.username) + '</b> ' + '<span class="gtag">Guest</span>. Guests don\u2019t earn icebucks or get an avatar.</p>' +
      '<p class="muted small">Want your own username, an avatar and icebucks? Sign in with ' + (NATIVE ? 'your email' : 'Google or your email') + '. Anything you sent as a guest stays up under your guest name, but you won\u2019t be able to change it after you sign in.</p>' +
      '<div class="btnrow"><button type="button" class="btn pri" data-act="guestout">Sign in or create an account</button><button type="button" class="btn" data-act="closesheet">Close</button></div>';
  }
  // Opens as soon as the reviewer address is complete, so nobody has to tap "Email me a sign-in link" to get to it.
  function askPassword() { acctMsg = ''; acctSent = DEMO_EMAIL; renderAcct(); document.getElementById('apass').focus(); }
  function signInPassword() {
    var input = document.getElementById('apass'), btn = document.querySelector('#dform button[type=submit]');
    if (!input.value) return;
    btn.disabled = true; btn.textContent = 'Checking\u2026';
    sb.auth.signInWithPassword({ email: DEMO_EMAIL, password: input.value }).then(function (res) {
      if (res.error) { acctMsg = /invalid/i.test(res.error.message) ? 'That password didn\u2019t work. Check it and try again.' : 'Sign-in didn\u2019t work: ' + res.error.message; renderAcct(); return; }
      acctMsg = ''; acctSent = ''; renderAcct();
    }, function (err) { acctMsg = errText(err); renderAcct(); });
  }
  function verifyCode() {
    var input = document.getElementById('acode'), btn = document.querySelector('#cform button[type=submit]');
    var code = input.value.replace(/\D/g, '');
    if (!code) return;
    btn.disabled = true; btn.textContent = 'Checking\u2026';
    sb.auth.verifyOtp({ email: acctSent, token: code, type: 'email' }).then(function (res) {
      if (res.error) { acctMsg = /expired|invalid/i.test(res.error.message) ? 'That code didn\u2019t work. It may have expired: ask for a new one.' : 'Sign-in didn\u2019t work: ' + res.error.message; renderAcct(); return; }
      acctMsg = ''; acctSent = ''; renderAcct();
    }, function (err) { acctMsg = errText(err); renderAcct(); });
  }

  // ---------- Deleting an account (the app stores require a way to do this inside the app) ----------
  function renderDelete(msg) {
    var guest = isGuest();
    return HUBBACK +
      '<h2 id="sheet-title" style="margin:0 0 10px">Delete your ' + (guest ? 'guest ' : '') + 'account</h2>' + msg + warn(profMsg) +
      '<p>This deletes your account for good: ' + (guest ? 'your guest name and' : 'your username, icebucks, avatar and items, the profiles and saved rinks stored in your account, and') +
      ' every rink report, photo and review you sent. It can\u2019t be undone.</p>' +
      '<p class="muted small">Your profile and saved rinks stay on this phone. Feedback you sent stays, without your account on it.</p>' +
      '<div class="btnrow"><button type="button" class="btn hold" data-act="acctdelete" aria-describedby="holdtip">Hold to delete<span class="holdfill" aria-hidden="true">Hold to delete</span></button><button type="button" class="btn" data-act="hub" data-v="main">Cancel</button></div>' +
      '<p class="muted small" id="holdtip">Press and hold for 2 seconds to delete. <button type="button" class="linkbtn" data-act="acctask">Can\u2019t hold? Confirm another way</button></p>';
  }
  // Deleting takes a 2-second press, so a slip can't do it. A keyboard (and the link under the button) asks instead.
  var hold = null, HOLD_MS = 2000; // the same as .holding .holdfill in styles.css
  function endHold() {
    if (!hold) return;
    clearTimeout(hold.timer); hold.btn.classList.remove('holding'); hold = null;
  }
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.hold');
    endHold();
    if (!b || b.disabled || e.button !== 0 || !e.isPrimary) return;
    hold = { btn: b, x: e.clientX, y: e.clientY, timer: setTimeout(function () {
      endHold();
      if (b.isConnected && sheet.open && sb && user) deleteAccount();
    }, HOLD_MS) };
    b.classList.add('holding');
  });
  // Letting go, sliding off, scrolling or leaving the app all call it off.
  document.addEventListener('pointermove', function (e) { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 24) endHold(); });
  ['pointerup', 'pointercancel', 'visibilitychange'].forEach(function (n) { document.addEventListener(n, endHold); });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest('.hold')) e.preventDefault(); });
  function askDelete() { if (sb && user && confirm('Delete your account for good? This can\u2019t be undone.')) deleteAccount(); }
  function deleteAccount() {
    var b = document.querySelector('[data-act="acctdelete"]');
    if (b) { b.disabled = true; b.textContent = 'Deleting\u2026'; }
    var uid = user.id;
    // Photos are removed through Storage first (Supabase doesn't let the database delete stored files),
    // then delete_my_account() (supabase/08_delete_account.sql) removes the account and everything tied to it.
    function wipe(bucket) {
      return sb.storage.from(bucket).list(uid, { limit: 1000 }).then(function (res) {
        var names = (res.data || []).map(function (f) { return uid + '/' + f.name; });
        return names.length ? sb.storage.from(bucket).remove(names) : null;
      }).catch(function () {});
    }
    Promise.all([wipe('profile-photos'), wipe('report-photos')]).then(function () { return sb.rpc('delete_my_account'); }).then(function (res) {
      if (res.error) throw res.error;
      linked = null; store.set('rr:linked', null);
      acctView = 'main'; me = null; profMsg = '';
      stopAlerts(); // not part of the account, but it should leave nothing behind
      return sb.auth.signOut({ scope: 'local' });
    }).then(function () { acctMsg = 'Your account was deleted.'; acctSent = ''; renderAcct(); },
      function (err) { profMsg = 'Couldn\u2019t delete your account: ' + errText(err); renderAcct(); });
  }
  function signOut() {
    // Profiles stay on this device; they just stop being saved to the account.
    sb.auth.signOut().then(function () {
      acctMsg = ''; acctSent = ''; renderAcct();
      if (hubOpen()) { hubNote = 'You\u2019re signed out. Your profile and saved rinks are still on this phone.'; drawHub(); sheet.scrollTop = 0; }
    });
  }

  // ---------- Player profile: username, avatar, icebucks and a private photo ----------
  var me = null, rewardsCfg = null, acctView = 'main', draft = null, draftTab = 'face', myPhotoUrl = null, profMsg = '';
  var IB = '<svg class="ib" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="#bfe6ff" stroke="#3a8fd0" stroke-width="1.3"/><path d="M4.6 5.4 L7.6 4.3" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function num(n) { return Number(n).toLocaleString('en-CA'); }
  function ibs(n) { return '<span class="ibs">' + IB + (typeof n === 'number' ? num(n) : n) + '</span>'; }
  // A writer's name on a report or review, with their icebucks beside it (guests get a "Guest" tag instead).
  function whoName(p, you) {
    var h = '<b>' + esc(p.username || 'Skater') + (you ? ' (you)' : '') + '</b>';
    if (p.guest) return h + ' <span class="gtag">Guest</span>';
    return p.icebucks != null ? h + ' <span class="ubal" title="' + num(p.icebucks) + ' icebucks">' + ibs(p.icebucks) + '</span>' : h;
  }
  function isGuest() { return !!(user && (user.is_anonymous || (me && me.guest))); }
  var REWARD_DEFAULTS = { welcome: 100, quick_report: 5, note: 10, first_at_rink: 5, photo_approved: 15, daily_cap: 60, flags_to_hide: 3, first_review: 10 };
  function rv(k) { return rewardsCfg && rewardsCfg[k] != null ? rewardsCfg[k] : (REWARD_DEFAULTS[k] || 0); }
  function errText(err) { return (err && err.message) || 'Something went wrong. Try again.'; }
  // A short message above the tab bar, in place of the browser's alert box.
  // ---------- Small moments of motion (the rest is in styles.css, and the sheet's own is in sheet.js) ----------
  var EASE_OUT = 'cubic-bezier(.23, 1, .32, 1)', calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  function play(el, from, to, ms) { if (el && el.animate) el.animate([from, to], { duration: ms, easing: EASE_OUT }); }
  // A new page in the open sheet comes in from the right, or from the left when going back. Reduced motion only fades it.
  function turnPage(back) {
    play(document.getElementById('sheet-body').firstElementChild,
      calm.matches ? { opacity: 0 } : { opacity: 0, transform: 'translateX(' + (back ? -12 : 12) + 'px)' },
      calm.matches ? { opacity: 1 } : { opacity: 1, transform: 'none' }, 200);
  }
  // Runs after the screen has been redrawn, because Home and the profile replace the heart that was tapped.
  function popFav(id) {
    var on = isFav(id);
    document.querySelectorAll('[data-act="fav"]').forEach(function (b) {
      if (b.dataset.id !== id) return;
      var ico = b.querySelector('.ico');
      play(ico, { fillOpacity: on ? 0 : 1 }, { fillOpacity: on ? 1 : 0 }, 160);
      if (on && !calm.matches) play(ico, { transform: 'scale(.85)' }, { transform: 'none' }, 200);
    });
  }

  var toastTimer = 0;
  function toast(text) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('p'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'alert'); }
    var host = document.querySelector('dialog[open]') || document.body;
    if (el.parentNode !== host) host.appendChild(el);
    el.textContent = text || 'Something went wrong. Try again.'; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.hidden = true; }, 5000);
  }
  function warn(text) { return text ? '<p class="warn" role="status">' + esc(text) + '</p>' : ''; }
  function loadMe() {
    if (!sb || !user) return Promise.resolve();
    if (!rewardsCfg) {
      sb.from('rewards').select('action,value').then(function (res) {
        if (res.error) return;
        rewardsCfg = {}; res.data.forEach(function (r) { rewardsCfg[r.action] = r.value; }); refreshAcct();
      });
    }
    return sb.rpc('my_player').then(function (res) {
      if (!res.error && res.data && !res.data.username && user && user.is_anonymous) return sb.rpc('start_guest');
      return res;
    }).then(function (res) {
      if (res.error) profMsg = 'Couldn\u2019t load your profile (' + res.error.message + ').';
      else { me = res.data; profMsg = ''; }
      applySignin(); refreshAcct();
      if (me && me.username && afterGuest) { var go = afterGuest; afterGuest = null; go(); }
    });
  }
  function setMe(data) { if (data) me = data; applySignin(); }
  function owns(id) { var it = Avatar.ITEMS[id]; return !!it && (it.price === 0 || (!!me && me.owned.indexOf(id) !== -1)); }
  function openProfileView(view) {
    acctView = view || 'main';
    if (acctView === 'avatar') { draft = Avatar.norm(me && me.avatar); draftTab = draftTab || 'face'; }
    if (acctView === 'photo') loadMyPhoto();
    profMsg = '';
    if (acctOpen()) renderAcct(); else openAccount();
    sheet.scrollTop = 0;
  }
  function renderProfile(msg) {
    if (acctView === 'avatar' && me && me.username) return renderAvatarEditor();
    if (acctView === 'photo') return renderPhotoView();
    // The owner wants this page to be only about icebucks: sign-out and "Delete my account" sit at the bottom of the profile (hubMain).
    var naming = !!me && (!me.username || acctView === 'name');
    var h = (acctView === 'name' ? HUBBACK.replace('"main"', '"prefs"').replace('Profile', 'My skater') : '') +
      '<h2 id="sheet-title" style="margin:0 0 10px">' + (!naming ? 'Icebucks' : me.username ? 'Edit username' : 'Pick a username') + '</h2>' + (me ? '' : msg) + warn(profMsg);
    if (!me) return h + '<p class="muted">Loading\u2026</p>';
    h += '<div class="phead"><div class="pav">' + Avatar.svg(me.avatar, { label: 'Your avatar' }) + '</div><div>' +
      (me.username ? '<div class="uname">' + esc(me.username) + '</div>' : '<div class="uname muted">No username yet</div>') +
      '<div class="bal">' + ibs(me.icebucks) + ' icebucks</div></div></div>';
    if (naming) {
      h += '<form id="uform" class="panel" style="margin-top:12px"><label class="flabel" for="uname">' + (me.username ? 'New username' : 'Pick a username') + '</label>' +
        '<input type="text" id="uname" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(me.username || '') + '" placeholder="For example: ShinnyKing19">' +
        '<p class="muted small" style="margin:4px 0 0">3 to 20 letters or numbers; dots and underscores are OK. Others see it next to your rink reports, so keep it friendly.' +
        (me.username ? '' : ' You get ' + rv('welcome') + ' icebucks to start.') + '</p>' +
        '<div class="btnrow"><button type="submit" class="btn pri">Save username</button>' + (me.username ? '<button type="button" class="btn" data-act="hub" data-v="prefs">Cancel</button>' : '') + '</div></form>';
      if (me.username) return h;
    } else {
      h += '<div class="btnrow"><button type="button" class="btn pri" data-act="pview" data-v="avatar">Change my look</button></div>';
    }
    h += '<h3 style="margin-top:18px">Earn icebucks</h3><ul class="earn">' +
      '<li><span>Send a rink report</span>' + ibs('+' + rv('quick_report')) + '</li>' +
      '<li><span>Add a note of 20 or more characters</span>' + ibs('+' + rv('note')) + '</li>' +
      '<li><span>Your first report at a rink</span>' + ibs('+' + rv('first_at_rink')) + '</li>' +
      '<li><span>Your photo gets approved</span>' + ibs('+' + rv('photo_approved')) + '</li>' +
      '<li><span>Your first review of a rink</span>' + ibs('+' + rv('first_review')) + '</li></ul>' +
      '<p class="muted small" style="margin:4px 0 0">Up to ' + rv('daily_cap') + ' icebucks a day from reports. Spend them on your look.</p>';
    return h;
  }
  function saveUsername() {
    var input = document.getElementById('uname'), btn = document.querySelector('#uform button[type=submit]');
    btn.disabled = true; btn.textContent = 'Saving\u2026';
    sb.rpc('set_username', { p_name: input.value.trim() }).then(function (res) {
      if (res.error) profMsg = res.error.message;
      else {
        var had = me && me.username;
        setMe(res.data); profMsg = ''; acctView = 'main';
        if (had) { openHub('prefs'); return; }
      }
      renderAcct();
    }, function (err) { profMsg = errText(err); renderAcct(); });
  }

  // Avatar editor
  var AVTABS = [['face', 'Face'], ['hair', 'Hair'], ['head', 'Hats & helmets'], ['clothes', 'Clothes'], ['jersey', 'Jerseys'], ['item', 'Gear'], ['bg', 'Background']];
  function needed(c) { return Avatar.SLOTS.map(function (s) { return c[s]; }).filter(function (id) { return !owns(id); }).map(function (id) { return Avatar.ITEMS[id]; }); }
  function renderAvatarEditor() {
    var c = Avatar.norm(draft), need = needed(c), cost = need.reduce(function (a, it) { return a + it.price; }, 0);
    var h = '<div class="avtop"><div class="pav big" id="avprev">' + Avatar.svg(c, { label: 'Your new look' }) + '</div><div><h2 id="sheet-title" style="margin:0">Your look</h2>' +
      '<div class="bal">' + ibs(me.icebucks) + ' icebucks</div></div></div>' + warn(profMsg);
    h += '<div class="chips avtabs" role="group" aria-label="Part to change">' + AVTABS.map(function (t) {
      return '<button type="button" class="chip" data-act="avtab" data-v="' + t[0] + '" aria-pressed="' + (draftTab === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div><div class="avpanel">' + avPanel(c) + '</div>';
    h += '<div class="avbar">';
    if (need.length) {
      h += '<p class="small" style="margin:0 0 6px">Not yours yet: ' + need.map(function (it) { return esc(it.name) + ' (' + num(it.price) + ')'; }).join(', ') + '</p>';
      h += cost <= me.icebucks ? '<button type="button" class="btn pri" data-act="avsave">Buy for ' + ibs(cost) + ' and save</button>'
        : '<button type="button" class="btn pri" disabled>You need ' + ibs(cost - me.icebucks) + ' more</button>';
    } else {
      h += '<button type="button" class="btn pri" data-act="avsave">Save my look</button>';
    }
    return h + '<button type="button" class="btn" data-act="pview" data-v="main">Cancel</button></div>';
  }
  function swatches(c, key, colors, label, names) {
    return '<span class="flabel">' + label + '</span><div class="sw" role="group" aria-label="' + label + '">' + colors.map(function (col, i) {
      var bg = Array.isArray(col) ? 'linear-gradient(135deg,' + col[0] + ' 0 50%,' + col[1] + ' 50% 100%)' : col;
      return '<button type="button" class="swb" data-act="avset" data-k="' + key + '" data-v="' + i + '" aria-pressed="' + (c[key] === i) + '" aria-label="' +
        esc(names ? names[i] : label + ' ' + (i + 1)) + '" style="background:' + bg + '"></button>';
    }).join('') + '</div>';
  }
  function grid(c, slot, label, keep) {
    var items = Avatar.LIST.filter(function (it) { return it.slot === slot && (!keep || keep(it)); });
    return '<span class="flabel">' + label + '</span><div class="avgrid">' + items.map(function (it) {
      var p = {}; Object.keys(c).forEach(function (k) { p[k] = c[k]; });
      p[slot] = it.id;
      if (slot === 'patch' && !Avatar.isJersey(p.body)) p.body = 'body-jersey';
      var tag = it.price === 0 ? 'Free' : (owns(it.id) ? 'Yours' : ibs(it.price));
      return '<button type="button" class="avopt" data-act="avset" data-k="' + slot + '" data-v="' + it.id + '" aria-pressed="' + (c[slot] === it.id) + '">' +
        Avatar.svg(p) + '<span class="avn">' + esc(it.name) + '</span><span class="avp' + (owns(it.id) ? ' own' : '') + '">' + tag + '</span></button>';
    }).join('') + '</div>';
  }
  function avPanel(c) {
    switch (draftTab) {
      case 'hair': return swatches(c, 'hairColor', Avatar.HAIR, 'Hair colour') + grid(c, 'hair', 'Style');
      case 'head': return grid(c, 'head', 'Hats and helmets');
      case 'clothes': return swatches(c, 'color', Avatar.CLOTH, 'Colour') + grid(c, 'body', 'Clothes', function (it) { return !Avatar.isJersey(it.id); });
      case 'jersey': return grid(c, 'body', 'Jersey style', function (it) { return Avatar.isJersey(it.id); }) +
        swatches(c, 'jersey', Avatar.JERSEY.map(function (j) { return j.c; }), 'Jersey colours (also colour your helmet)', Avatar.JERSEY.map(function (j) { return j.name; })) +
        '<label class="flabel" for="avnum">Number</label><input type="text" id="avnum" inputmode="numeric" maxlength="2" value="' + esc(c.number) + '" placeholder="00" style="max-width:6rem">' +
        grid(c, 'patch', 'Letter');
      case 'item': return grid(c, 'item', 'Gear and items');
      case 'bg': return swatches(c, 'bg', Avatar.BG, 'Background');
    }
    return swatches(c, 'skin', Avatar.SKIN, 'Skin tone') + grid(c, 'eyes', 'Eyes') + grid(c, 'mouth', 'Mouth') + grid(c, 'extra', 'Features');
  }
  function avRedraw() { var st = sheet.scrollTop; renderAcct(); sheet.scrollTop = st; }
  function saveLook() {
    var c = Avatar.norm(draft), need = needed(c), btn = document.querySelector('[data-act="avsave"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving\u2026'; }
    need.reduce(function (p, it) {
      return p.then(function () { return sb.rpc('buy_item', { p_item: it.id }).then(function (res) { if (res.error) throw res.error; setMe(res.data); }); });
    }, Promise.resolve()).then(function () {
      return sb.rpc('set_avatar', { p_avatar: c });
    }).then(function (res) {
      if (res.error) throw res.error;
      setMe(res.data); acctView = 'main'; profMsg = ''; renderAcct();
      var pav = document.querySelector('#acct .pav');
      if (need.length && pav) pav.classList.add('bought');
      sheet.scrollTop = 0;
      if (!need.length) turnPage(true);
    }).catch(function (err) { profMsg = errText(err); avRedraw(); });
  }

  // Private profile photo
  function loadMyPhoto(changed) {
    if (!sb || !user) return;
    var had = !!myPhotoUrl;
    sb.storage.from('profile-photos').createSignedUrl(user.id + '/me.jpg', 3600).then(function (res) {
      myPhotoUrl = res.error || !res.data ? null : res.data.signedUrl;
      if (changed || had !== !!myPhotoUrl) refreshAcct();
    }, function () {});
  }
  function renderPhotoView() {
    return '<h2 id="sheet-title" style="margin:0 0 4px">Profile photo</h2>' +
      '<p class="muted small" style="margin:0 0 12px">Only you can see this photo. Everyone else sees your avatar.</p>' + warn(profMsg) +
      '<div class="myphoto">' + (myPhotoUrl ? '<img src="' + esc(myPhotoUrl) + '" alt="Your profile photo">' : '<span class="muted small">No photo yet</span>') + '</div>' +
      '<div class="btnrow"><label class="btn pri"><input type="file" accept="image/*" id="pphoto" hidden>' + (myPhotoUrl ? 'Change photo' : 'Choose a photo') + '</label>' +
      (myPhotoUrl ? '<button type="button" class="btn" data-act="photodel">Remove</button>' : '') +
      '<button type="button" class="btn" data-act="pview" data-v="main">Back</button></div>';
  }
  // Shrinks a photo and saves it as a new JPEG, which also drops hidden details such as where it was taken.
  function shrinkPhoto(file, max, square) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, sx = 0, sy = 0, sw = w, sh = h;
        if (square) { var m = Math.min(w, h); sx = (w - m) / 2; sy = (h - m) / 2; sw = sh = m; }
        var k = Math.min(1, max / Math.max(sw, sh)), cv = document.createElement('canvas');
        cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
        cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { if (b) resolve(b); else reject(new Error('That photo couldn\u2019t be read.')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('That photo couldn\u2019t be read. Try a JPEG or PNG.')); };
      img.src = url;
    });
  }
  function uploadMyPhoto(file) {
    profMsg = 'Uploading\u2026'; renderAcct();
    shrinkPhoto(file, 512, true).then(function (blob) {
      return sb.storage.from('profile-photos').upload(user.id + '/me.jpg', blob, { upsert: true, contentType: 'image/jpeg' });
    }).then(function (res) {
      if (res.error) throw res.error;
      profMsg = ''; loadMyPhoto(true);
    }).catch(function (err) { profMsg = errText(err); renderAcct(); });
  }
  function deleteMyPhoto() {
    sb.storage.from('profile-photos').remove([user.id + '/me.jpg']).then(function (res) {
      if (res.error) { profMsg = errText(res.error); } else { myPhotoUrl = null; profMsg = ''; }
      renderAcct();
    });
  }

  // ---------- Rink reports ----------
  var ICE = { great: 'Great', ok: 'OK', rough: 'Rough', slushy: 'Slushy' };
  var CROWD = { quiet: 'Quiet', busy: 'Busy', packed: 'Packed' };
  var OPEN = { open: 'Open', closed: 'Closed' };
  // Short words for report tags, and their colour: green for good news, amber for a heads-up, red for packed or closed.
  var TAGWORD = { great: 'Ice great', ok: 'Ice OK', rough: 'Ice rough', slushy: 'Slushy ice', quiet: 'Quiet', busy: 'Busy', packed: 'Packed', open: 'Open', closed: 'Closed' };
  var TONE = { great: 'g', quiet: 'g', open: 'g', rough: 'w', slushy: 'w', busy: 'w', packed: 'r', closed: 'r' };
  var repCache = {}, repDraft = null;
  function ago(iso) {
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + ' h ago';
    var d = Math.round(h / 24);
    return d === 1 ? 'yesterday' : d + ' days ago';
  }
  // Toronto date and clock time of a moment: { date: '2026-12-19', time: '4:28 PM', day: 'Sat', md: 'Dec 19', mon: 'Dec 19' }.
  // mon adds the year ("Dec 19, 2025") when it's another year and more than about six months away, so it can't be mistaken for this one.
  function torTime(iso) {
    var p = {}, d = new Date(iso);
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
      .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    var md = d.toLocaleDateString('en-US', { timeZone: 'America/Toronto', month: 'short', day: 'numeric' });
    var far = p.year !== now().date.slice(0, 4) && Math.abs(Date.now() - d.getTime()) > 180 * 86400000;
    return {
      date: p.year + '-' + p.month + '-' + p.day, day: p.weekday, md: md, mon: far ? md + ', ' + p.year : md,
      time: d.toLocaleTimeString('en-US', { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit' })
    };
  }
  // When a report was sent: "4:28 PM" today, "Thu 4:28 PM" before that.
  function clockOf(iso) { var x = torTime(iso); return x.date === now().date ? x.time : x.day + ' ' + x.time; }
  function repKeys(r) { return [r.ice, r.crowd, r.open_status].filter(Boolean); }
  function reportTags(r) { return repKeys(r).map(function (k) { return TAGWORD[k]; }); }
  function tagChips(r, extra) {
    var t = repKeys(r).map(function (k) { return '<span class="rt ' + (TONE[k] || '') + '">' + TAGWORD[k] + '</span>'; }).concat(extra || []);
    return t.length ? '<div class="rts">' + t.join('') + '</div>' : '';
  }
  // Which reports tell you about a session today. On now: reports since an hour before it started (at most 3 hours back),
  // since conditions just before it still apply. Later today: reports from the last 2 hours. Other times: none.
  function sessWindow(s, t) {
    if (s.d !== t.date) return null;
    var st = state(s, t);
    if (st === 'on') return Math.max(Date.now() - (t.min - s.sm + 60) * 60000, Date.now() - 3 * 3600000);
    // Reviewers may be working when Toronto's rinks are done for the day, so they can report on a finished session too.
    if (st === 'later' || isDemo()) return Date.now() - 2 * 3600000;
    return null;
  }
  function since(list, from) { return (list || []).filter(function (x) { return new Date(x.created_at).getTime() >= from; }); }
  function visibleReps(list) { return list.filter(function (x) { return !x.hidden; }); }
  // The newest word on the ice, the crowd and whether it's open, from a list of reports (newest first).
  function summary(list) {
    var pick = {};
    list.forEach(function (x) { ['ice', 'crowd', 'open_status'].forEach(function (k) { if (x[k] && !pick[k]) pick[k] = x[k]; }); });
    return pick;
  }
  function windowWords(s, t, from) {
    return state(s, t) === 'on' ? 'since ' + torTime(new Date(from).toISOString()).time : 'in the last 2 hours';
  }

  // Recent reports at every rink (the last day), for the Rinks list and the map's pins. Kept for a minute.
  var live = { at: 0, by: {}, busy: false };
  // Who sent each report. Until supabase/07_guests.sql is run there's no guest column, so ask again without it.
  var PL = 'players(username,avatar,icebucks,guest)';
  function repQuery(cols, build) {
    return build(sb.from('reports').select(cols + ',' + PL)).then(function (res) {
      if (res.error && PL.indexOf('guest') !== -1 && /guest/.test(res.error.message || '')) { PL = 'players(username,avatar,icebucks)'; return build(sb.from('reports').select(cols + ',' + PL)); }
      return res;
    });
  }
  function loadLive(force) {
    if (!(signinOn && SB_URL) || live.busy || (!force && Date.now() - live.at < 60000)) return;
    live.busy = true;
    (sb ? Promise.resolve() : startAuth()).then(function () {
      var since = new Date(Date.now() - 86400000).toISOString();
      return repQuery('id,rink_id,user_id,ice,crowd,open_status,note,hidden,created_at', function (q) {
        return q.gte('created_at', since).order('created_at', { ascending: false }).limit(500);
      });
    }).then(function (res) {
      if (res.error) throw res.error;
      var by = {};
      showDemo(res.data, ownRep).forEach(function (x) { if (!x.hidden) (by[x.rink_id] = by[x.rink_id] || []).push(x); });
      live = { at: Date.now(), by: by, busy: false, pending: false };
      if (map && !mapwrap.hidden) drawMarkers();
      liveRefresh();
    }, function () { live.busy = false; live.at = Date.now() - 45000; });
  }
  // Shows new reports on the schedule on screen, but not while a sheet is open over it: that waits until it closes.
  function liveRefresh() {
    if (sheet.open) { live.pending = true; return; }
    live.pending = false;
    var h = curHash(), y = pageScroll();
    if (h === 'community') drawLatest();
    else if (h === 'home' && homeView() === 'all') renderResults();
    else if ((h === 'home' && homeView() === 'mine') || (h.indexOf('rink-') === 0 && (rinkTab[decodeURIComponent(h.slice(5))] || 'sched') === 'sched')) { rerender(); scrollPage(y); }
  }
  function latestRep(id) { return (live.by[id] || [])[0] || null; }

  // Star ratings for every rink: { rink id: [number of reviews, average] }. Kept for 5 minutes.
  var stats = null, statsAt = 0;
  function loadStats(force) {
    if (!(signinOn && SB_URL) || (!force && Date.now() - statsAt < 300000)) return;
    statsAt = Date.now();
    (sb ? Promise.resolve() : startAuth()).then(function () { return sb.rpc('review_stats'); }).then(function (res) {
      if (res.error) throw res.error;
      stats = res.data || {};
      if (curHash() === 'rinks') drawRinkList();
      var h = curHash();
      if (h.indexOf('rink-') === 0) {
        var rid = decodeURIComponent(h.slice(5));
        if (partRevs(rid)) drawReviews(rid); else refreshRinkBits(rid);
      }
    }, function () { statsAt = Date.now() - 240000; });
  }
  function starRow(n) {
    var full = Math.round(n), h = '<span class="stars" role="img" aria-label="' + n + ' out of 5 stars">';
    for (var i = 1; i <= 5; i++) h += '<i' + (i <= full ? ' class="on"' : '') + ' aria-hidden="true">\u2605</i>';
    return h + '</span>';
  }
  // "★★★★☆ 4.6 · 31 reviews". On a rink's page it's a button to its reviews, and says so when there are none yet.
  function rateLine(id, page) {
    var s = stats && stats[id];
    if (!s || !s[0]) return page && stats ? '<button type="button" class="rate ratebtn" data-act="rinktab" data-id="' + esc(id) + '" data-v="reviews">No reviews yet</button>' : '';
    var inner = starRow(s[1]) + '<b>' + (+s[1]).toFixed(1) + '</b> \u00b7 ' + num(s[0]) + (s[0] === 1 ? ' review' : ' reviews');
    return page ? '<button type="button" class="rate ratebtn" data-act="rinktab" data-id="' + esc(id) + '" data-v="reviews">' + inner + '</button>' : '<span class="rate">' + inner + '</span>';
  }

  // A rink's reports from the past week, for its Reports section.
  function loadReports(id, force) {
    var c = repCache[id];
    if (c && !force && Date.now() - c.at < 60000) { drawReports(id); return; }
    var ready = sb ? Promise.resolve() : startAuth();
    ready.then(function () {
      var since = new Date(Date.now() - 7 * 86400000).toISOString();
      return repQuery('id,user_id,ice,crowd,open_status,note,photo_path,photo_status,hidden,created_at', function (q) {
        return q.eq('rink_id', id).gte('created_at', since).order('created_at', { ascending: false }).limit(30);
      });
    }).then(function (res) {
      if (res.error) throw res.error;
      var entry = { at: Date.now(), list: showDemo(res.data, ownRep), urls: {} };
      repCache[id] = entry;
      var paths = res.data.filter(function (r) { return r.photo_path && (r.photo_status === 'approved' || (user && r.user_id === user.id && r.photo_status === 'pending')); })
        .map(function (r) { return r.photo_path; });
      if (!paths.length) return;
      return sb.storage.from('report-photos').createSignedUrls(paths, 3600).then(function (s) {
        (s.data || []).forEach(function (x) { if (x.signedUrl) entry.urls[x.path] = x.signedUrl; });
      });
    }).then(function () { drawReports(id); }, function (err) {
      var el = document.getElementById('sessreps');
      if (el && el.dataset.rink === id) el.innerHTML = '<p class="muted small">Reports couldn\u2019t load: ' + esc(errText(err)) + '</p>';
    });
  }
  // A session's reports in its sheet: "Right now", each report, and a button to send one.
  function drawReports(id) {
    var el = document.getElementById('sessreps'), c = repCache[id];
    if (!el || el.dataset.rink !== id || !c) return;
    var s = sessions[+el.dataset.i], t = now(), from = sessWindow(s, t);
    if (from == null) { el.innerHTML = ''; return; }
    var list = since(c.list, from), vis = visibleReps(list), words = windowWords(s, t, from), pick = summary(vis);
    var h = '<div class="nowbox' + (vis.length ? '' : ' none') + '"><h3>Right now</h3>' +
      (vis.length ? tagChips(pick) + '<p>From ' + vis.length + (vis.length === 1 ? ' report ' : ' reports ') + words + ' \u00b7 latest ' + ago(vis[0].created_at) + '</p>'
        : '<p>No reports ' + words + '. Here now? Send one.</p>') + '</div>' +
      '<button type="button" class="btn pri wide" data-act="report" data-id="' + esc(id) + '">+ Send a report</button>';
    h += list.map(function (x) { return repCard(x, c.urls); }).join('');
    el.innerHTML = h;
  }
  // What someone wrote, with their line breaks kept (no more than one blank line in a row) and in the direction their language reads.
  function noteP(text) { return text ? '<p class="repnote" dir="auto">' + esc(text.replace(/\r/g, '').replace(/\n\s*\n\s*/g, '\n\n')) + '</p>' : ''; }
  function repCard(r, urls) {
    var p = r.players || {}, mine = !!user && r.user_id === user.id, url = r.photo_path && urls[r.photo_path], extra = [];
    if (r.hidden) extra.push('<span class="rt w">Hidden after flags</span>');
    if (r.demo) extra.push(DEMO_TAG);
    if (mine && r.photo_status === 'pending') extra.push('<span class="rt w">Photo waiting for approval</span>');
    if (mine && r.photo_status === 'rejected') extra.push('<span class="rt w">Photo not approved</span>');
    return '<div class="rcard repc"><div class="repav">' + Avatar.svg(p.avatar) + '</div><div class="repbody">' +
      '<div class="rcmeta">' + whoName(p) + ' \u00b7 ' + esc(clockOf(r.created_at)) + ' \u00b7 ' + ago(r.created_at) + '</div>' +
      tagChips(r, extra) + noteP(r.note) +
      (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener"><img class="rphoto" src="' + esc(url) + '" alt="Photo from this report" loading="lazy"></a>' : '') +
      '<div class="repact">' + (mine ? '<button type="button" class="linkbtn" data-act="repdel" data-id="' + r.id + '">Delete</button>'
        : '<button type="button" class="linkbtn mutedbtn" data-act="flag" data-id="' + r.id + '">Flag</button>' + blockBtn('report', r.id, p.username)) + '</div></div></div>';
  }
  // Listens on the file picker itself, so a photo chosen while the screen redraws isn't lost.
  function bindFile(id, fn) {
    var input = document.getElementById(id);
    if (input) input.addEventListener('change', function () { if (input.files && input.files[0]) fn(input.files[0]); });
  }
  // Runs go() once the person is signed in and has a username; otherwise opens sign-in or the username form.
  function needPlayer(go) {
    var run = function () {
      if (!user) { profMsg = ''; openAccount(); afterGuest = run; return; }
      if (!me) { loadMe().then(function () { if (me) run(); }); return; }
      if (!me.username) { acctView = 'main'; profMsg = 'Pick a username first. Then you can send rink reports, write reviews and earn icebucks.'; openAccount(); return; }
      go();
    };
    if (!sb) startAuth().then(run, function () { openAccount(); }); else run();
  }
  function showSheet() { if (!sheet.open) { hubEntry = 'main'; if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); } }
  // Reports can only be sent from within 1 km of the rink, so they describe what's really there.
  // The phone checks its own location: it isn't sent with the report or saved anywhere.
  var NEAR_KM = 1, repFrom = null;
  // Closing a report returns to the session it was opened from.
  function backBtn(label, pri) {
    return '<button type="button" class="btn' + (pri ? ' pri' : '') + '" ' + (repFrom != null ? 'data-act="sess" data-i="' + repFrom + '"' : 'data-act="closesheet"') + '>' + label + '</button>';
  }
  // Works like navigator.geolocation.getCurrentPosition. The iPhone app asks the phone itself (RinkReminders.swift), because
  // its web view would ask for location a second time, in the name of a web page.
  var IOSAPP = NATIVE && window.Capacitor.getPlatform() === 'ios';
  var LOC_ON = NATIVE ? 'open Settings and allow location for Skate Scout' : 'allow location for this site in your browser settings';
  function getPos(ok, no, o) {
    if (IOSAPP) phone('locate', { precise: !!o.enableHighAccuracy, maxAge: o.maximumAge }).then(function (p) { ok({ coords: p, timestamp: p.timestamp }); }, function (e) { no({ code: e && e.code === 'DENIED' ? 1 : 2 }); });
    else if (navigator.geolocation) navigator.geolocation.getCurrentPosition(ok, no, o);
    else no({ code: 2 });
  }
  // Runs go() only when location is already allowed, so opening the app never asks for it.
  function ifLocAllowed(go) {
    if (NATIVE) phone('status').then(function (s) { if (/^(always|whenInUse|approx)$/.test(s.location)) go(); }, function () {});
    else if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(function (q) { if (q.state === 'granted') go(); }, function () {});
  }
  function checkNear(r, done) {
    // Reviewers are nowhere near Toronto, and nobody else sees what they send.
    if (isDemo()) { done(true, 0); return; }
    getPos(function (p) {
      loc = { lat: p.coords.latitude, lng: p.coords.longitude };
      var d = km(loc, r), acc = (p.coords.accuracy || 0) / 1000;
      if (d <= NEAR_KM) { done(true, d); return; }
      if (acc > NEAR_KM && d - acc <= NEAR_KM) { done(false, 'Your phone couldn\u2019t tell closely enough where you are. Turn on precise location, or step outside, and try again.'); return; }
      done(false, 'You\u2019re ' + fmtKm(d) + ' from ' + r.name + '. Reports can only be sent from within ' + NEAR_KM + ' km of the rink, so everyone can trust them.');
    }, function (err) {
      done(false, err && err.code === 1 ? 'To send a report, ' + LOC_ON + '. It\u2019s only used on your phone to check you\u2019re at the rink, and isn\u2019t sent or saved.'
        : 'Your location couldn\u2019t be found. Check that location is on and try again.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }
  function openReportForm(id) {
    var r = rinks[id], se = document.getElementById('sessreps');
    if (!r) return;
    if (se) repFrom = +se.dataset.i; else if (!document.getElementById('repform')) repFrom = null;
    needPlayer(function () {
      document.getElementById('sheet-body').innerHTML = '<div id="repform"><h2 id="sheet-title" style="margin:0">Rink report</h2><p class="muted" style="margin:6px 0 0">Checking you\u2019re at ' + esc(r.name) + '\u2026</p></div>';
      showSheet();
      checkNear(r, function (ok, info) {
        var el = document.getElementById('repform');
        if (!el) return;
        if (!ok) {
          el.innerHTML = '<h2 id="sheet-title" style="margin:0 0 8px">Are you at the rink?</h2><p>' + esc(info) + '</p>' +
            '<div class="btnrow"><button type="button" class="btn pri" data-act="report" data-id="' + esc(id) + '">Try again</button>' + backBtn('Back') + '</div>';
          return;
        }
        repDraft = { rink: id, ice: null, crowd: null, open: null, note: '', photo: null, photoUrl: null, more: false, sent: null, busy: false, err: '', near: info, checked: Date.now() };
        drawReportForm();
      });
    });
  }
  function estimate() { return rv('quick_report') + (repDraft.note.trim().length >= 20 ? rv('note') : 0); }
  function noteHint() {
    if (isGuest()) return 'What would help another skater know?';
    var n = repDraft.note.trim().length;
    return n >= 20 ? 'Nice: this note earns ' + rv('note') + ' more icebucks.' : 'Write 20 or more characters for ' + rv('note') + ' more icebucks.';
  }
  function tagGroup(key, label, opts) {
    return '<span class="flabel">' + label + '</span><div class="chips repg" role="group" aria-label="' + label + '">' + Object.keys(opts).map(function (k) {
      return '<button type="button" class="chip" data-act="reptag" data-k="' + key + '" data-v="' + k + '" aria-pressed="' + (repDraft[key] === k) + '">' + opts[k] + '</button>';
    }).join('') + '</div>';
  }
  function drawReportForm() {
    var d = repDraft, r = rinks[d.rink], el = document.getElementById('repform');
    if (!el) return;
    if (d.sent) {
      var s = d.sent;
      if (isGuest()) {
        el.innerHTML = '<h2 id="sheet-title" style="margin:0 0 8px">Thanks for the report!</h2><p>It\u2019s up now, helping other skaters know what\u2019s going on.</p>' +
          (s.photo_pending ? '<p class="muted small">Your photo shows once it\u2019s approved.</p>' : '') +
          '<p class="small">Something wrong at the rink? <button type="button" class="linkbtn" data-act="t311" data-id="' + esc(d.rink) + '" data-v="rep">Tell Toronto 311</button></p>' +
          '<p class="muted small">Want icebucks for your reports? <button type="button" class="linkbtn" data-act="account">Sign in or create an account</button></p>' +
          '<div class="btnrow">' + backBtn('Done', true) + '</div>';
        return;
      }
      el.innerHTML = '<h2 id="sheet-title" style="margin:0 0 8px">Thanks for the report!</h2>' +
        (s.earned > 0 ? '<p class="earned">' + ibs('+' + s.earned) + ' icebucks</p>' : '<p>You\u2019ve earned the most icebucks for today, but your report still helps other skaters.</p>') +
        (s.photo_pending ? '<p class="muted small">Your photo shows once it\u2019s approved. You\u2019ll get ' + rv('photo_approved') + ' more icebucks then.</p>' : '') +
        '<p class="small">You have ' + ibs(me.icebucks) + ' icebucks.</p>' +
        '<p class="small">Something wrong at the rink? <button type="button" class="linkbtn" data-act="t311" data-id="' + esc(d.rink) + '" data-v="rep">Tell Toronto 311</button></p>' +
        '<div class="btnrow"><button type="button" class="btn pri" data-act="pview" data-v="avatar">Spend icebucks</button>' + backBtn('Done') + '</div>';
      return;
    }
    el.innerHTML = '<h2 id="sheet-title" style="margin:0">Rink report</h2><p class="muted small" style="margin:2px 0 12px">' + esc(r ? r.name : '') +
      (isDemo() ? '</p><p class="note">Demo account: you can send a report from anywhere, and only you will see it. Everyone else has to be within ' + NEAR_KM + ' km of the rink.</p>'
        : ' \u00b7 you\u2019re ' + fmtKm(d.near) + ' away. Tap what you see, then send.</p>') + warn(d.err) +
      tagGroup('ice', 'Ice', ICE) + tagGroup('crowd', 'How busy', CROWD) + tagGroup('open', 'Is it open?', OPEN) +
      '<details class="more" id="repmore"' + (d.more || d.note || d.photo ? ' open' : '') + '><summary>Add a note or photo' + (isGuest() ? '' : ' for more icebucks') + '</summary>' +
      '<label class="flabel" for="repnote" style="margin-top:8px">Note</label><textarea id="repnote" maxlength="500" placeholder="For example: Nets are out and the ice was just flooded">' + esc(d.note) + '</textarea>' +
      '<p class="muted small" id="rephint" style="margin:4px 0 12px">' + noteHint() + '</p>' +
      '<span class="flabel">Photo</span>' +
      (d.photoUrl ? '<div class="rphotoprev"><img src="' + d.photoUrl + '" alt="Your photo"><button type="button" class="btn small" data-act="repphotodel">Remove photo</button></div>'
        : '<label class="btn small"><input type="file" accept="image/*" id="repphoto" hidden>Add a photo</label>') +
      '<p class="muted small" style="margin:6px 0 0">Photos show once they\u2019re approved' + (isGuest() ? '.' : ' (+' + rv('photo_approved') + ' icebucks).') + ' Show the rink, not people: no faces of people you don\u2019t know.</p></details>' +
      '<div class="btnrow"><button type="button" class="btn pri" id="repsend" data-act="repsend"' + (d.busy ? ' disabled' : '') + '>' +
      (d.busy ? 'Sending\u2026' : 'Send report' + (isGuest() ? '' : ' ' + ibs('+' + estimate()))) + '</button>' + backBtn('Cancel') + '</div>';
    var more = document.getElementById('repmore');
    more.addEventListener('toggle', function () { d.more = more.open; });
    bindFile('repphoto', function (f) {
      shrinkPhoto(f, 1280, false).then(function (blob) {
        d.photo = blob; d.photoUrl = URL.createObjectURL(blob); d.more = true; d.err = ''; drawReportForm();
      }, function (err) { d.err = errText(err); drawReportForm(); });
    });
  }
  function sendReport() {
    var d = repDraft, path = null;
    if (!d.ice && !d.crowd && !d.open && !d.note.trim() && !d.photo) { d.err = 'Pick at least one thing to report.'; drawReportForm(); return; }
    // If the form sat open for a while, check again that the person is still at the rink.
    if (Date.now() - d.checked > 10 * 60000) {
      d.busy = true; drawReportForm();
      checkNear(rinks[d.rink], function (ok, info) {
        d.busy = false;
        if (ok) { d.near = info; d.checked = Date.now(); sendReport(); } else { d.err = info; drawReportForm(); }
      });
      return;
    }
    d.busy = true; d.err = ''; drawReportForm();
    var upload = Promise.resolve();
    if (d.photo) {
      path = user.id + '/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '.jpg';
      upload = sb.storage.from('report-photos').upload(path, d.photo, { contentType: 'image/jpeg' }).then(function (res) { if (res.error) throw res.error; });
    }
    upload.then(function () {
      return sb.rpc('submit_report', { p_rink: d.rink, p_ice: d.ice, p_crowd: d.crowd, p_open: d.open, p_note: d.note.trim() || null, p_photo: path });
    }).then(function (res) {
      if (res.error) { if (path) sb.storage.from('report-photos').remove([path]); throw res.error; }
      d.sent = res.data; d.busy = false; setMe(res.data.player);
      delete repCache[d.rink];
      drawReportForm();
      loadReports(d.rink, true); loadLive(true);
    }).catch(function (err) { d.busy = false; d.err = errText(err); drawReportForm(); });
  }
  function flagReport(btn) {
    if (!user) { openAccount(); return; }
    if (!confirm('Flag this report as rude or inappropriate? You won\u2019t see it any more, and we\u2019ll check it within 24 hours.')) return;
    sendFlag('flag_report', btn);
  }
  // The database leaves out posts you flagged (supabase/12_moderation.sql), so everything on screen is simply loaded again.
  function sendFlag(name, btn) {
    btn.disabled = true;
    sb.rpc(name, { p_id: +btn.dataset.id }).then(function (res) {
      if (res.error) { btn.disabled = false; toast(res.error.message); return; }
      toast('Flagged. Thanks for letting us know.'); reloadPosts();
    }, function (err) { btn.disabled = false; toast(errText(err)); });
  }
  // Blocking someone hides their reports and reviews from the person who blocked them (supabase/09_blocks.sql).
  // The database leaves them out, so everything on screen is simply loaded again. The other person isn't told.
  var blocks = [];
  function blockBtn(kind, id, name) {
    return ' <button type="button" class="linkbtn mutedbtn" data-act="block" data-v="' + kind + '" data-id="' + id + '" data-n="' + esc(name || 'this skater') + '">Block</button>';
  }
  function loadBlocks() {
    if (!sb || !user) { blocks = []; return Promise.resolve(); }
    return sb.rpc('my_blocks').then(function (res) {
      blocks = (!res.error && res.data) || [];
      if (hubOpen() && (hubView === 'main' || hubView === 'blocks')) drawHub();
    });
  }
  function blockErr(m) { return /block_author|unblock_player|schema cache/i.test(m) ? 'Blocking isn\u2019t switched on yet. Please try again later.' : m; }
  function reloadPosts() {
    repCache = {}; revCache = {};
    loadLive(true);
    var box = document.getElementById('sessreps'), rl = document.getElementById('revlist');
    if (box) loadReports(box.dataset.rink, true);
    if (rl) loadReviews(rl.dataset.rink, true);
  }
  function blockAuthor(btn) {
    if (!user) { openAccount(); return; }
    var name = btn.dataset.n;
    if (!confirm('Block ' + name + '? You won\u2019t see their reports or reviews any more, and we\u2019ll check this post within 24 hours. They won\u2019t be told. You can unblock them in your profile.')) return;
    btn.disabled = true;
    sb.rpc('block_author', { p_kind: btn.dataset.v, p_id: +btn.dataset.id }).then(function (res) {
      if (res.error) { btn.disabled = false; toast(blockErr(res.error.message)); return; }
      loadBlocks(); reloadPosts();
    }, function (err) { btn.disabled = false; toast(errText(err)); });
  }
  function unblock(btn) {
    btn.disabled = true;
    sb.rpc('unblock_player', { p_user: btn.dataset.id }).then(function (res) {
      if (res.error) { btn.disabled = false; toast(blockErr(res.error.message)); return; }
      blocks = blocks.filter(function (x) { return x.id !== btn.dataset.id; }); drawHub(); reloadPosts();
    }, function (err) { btn.disabled = false; toast(errText(err)); });
  }
  function hubBlocks() {
    return HUBBACK + '<h2 id="sheet-title">Blocked people</h2>' + (blocks.length ?
      '<p class="muted small" style="margin:2px 0 12px">You don\u2019t see their reports or reviews. They aren\u2019t told.</p><div class="list">' + blocks.map(function (x) {
        return '<div class="rrow blkrow"><div class="repav sm">' + Avatar.svg(x.avatar) + '</div>' + '<div>' + whoName(x) + '</div>' +
          '<button type="button" class="btn small" data-act="unblock" data-id="' + esc(x.id) + '" aria-label="Unblock ' + esc(x.username) + '">Unblock</button></div>';
      }).join('') + '</div>' : '<p>You haven\u2019t blocked anyone.</p>');
  }
  function deleteReport(btn) {
    if (!confirm('Delete your report?')) return;
    var id = +btn.dataset.id, box = document.getElementById('sessreps');
    var r = null;
    Object.keys(repCache).forEach(function (k) { repCache[k].list.forEach(function (x) { if (x.id === id) r = x; }); });
    sb.rpc('delete_my_report', { p_id: id }).then(function (res) {
      if (res.error) { toast(res.error.message); return; }
      if (r && r.photo_path) sb.storage.from('report-photos').remove([r.photo_path]);
      loadLive(true);
      if (box) loadReports(box.dataset.rink, true);
    });
  }

  // ---------- Toronto 311: email or call the City about a problem at a rink ----------
  // The City has no way for apps to file rink requests directly (its old Open311 API is gone since 311 moved to a new system in 2026),
  // so this writes the request for the person and opens their own mail app, addressed to 311, or copies it and opens the City's own
  // online request form for that kind of rink. Nothing is sent by Skate Scout.
  // City form ids (from toronto.ca/home/311-toronto-at-your-service/parks-and-recreation/, Dec 2026): outdoor rinks use
  // "Sports Fields, Stadiums, Outdoor Ice Rinks and Golf Courses"; indoor arenas use "Building and Facility Issues".
  var T311_FORM = 'https://www.toronto.ca/home/311-toronto-at-your-service/create-a-service-request/service-request/?request=';
  var T311_FORMS = {
    outdoor: '0VSVt00000002YQOAY',
    indoor: '0VSVt0000000Df3OAE'
  };
  function form311(r) { return T311_FORMS[r && r.type === 'indoor' ? 'indoor' : 'outdoor']; }
  var T311 = { ice: 'Ice needs work', closed: 'Closed when it should be open', water: 'Snow or water on the ice', lights: 'Lights out',
    boards: 'Boards, nets or gates broken', rooms: 'Change room or washroom', unsafe: 'Something unsafe', other: 'Something else' };
  var T311_MAIL = '311@toronto.ca', T311_OUTSIDE = '416-392-2489', t3 = null;
  function open311(id, fromReport) {
    var r = rinks[id];
    if (!r) return;
    t3 = { rink: id, kinds: [], note: '' };
    if (fromReport && repDraft && repDraft.rink === id) {
      if (repDraft.ice === 'rough' || repDraft.ice === 'slushy') t3.kinds.push(repDraft.ice === 'slushy' ? 'water' : 'ice');
      if (repDraft.open === 'closed') t3.kinds.push('closed');
      t3.note = repDraft.note.trim();
    }
    document.getElementById('sheet-body').innerHTML = '<div id="t311" class="t311"></div>';
    draw311(); showSheet(); sheet.scrollTop = 0;
  }
  function mail311() {
    var r = rinks[t3.rink], when = new Date().toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    var lines = ['Rink: ' + r.name];
    if (r.address) lines.push('Address: ' + r.address);
    lines.push('Problem: ' + (t3.kinds.length ? t3.kinds.map(function (k) { return T311[k]; }).join('; ') : ''));
    lines.push('Details: ' + t3.note.trim(), 'Seen: ' + when, '');
    return { subject: 'Rink problem: ' + r.name, body: lines.join('\r\n') };
  }
  function mail311Href() {
    var m = mail311();
    return 'mailto:' + T311_MAIL + '?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body);
  }
  function draw311() {
    var el = document.getElementById('t311'), r = t3 && rinks[t3.rink];
    if (!el || !r) return;
    el.innerHTML = '<h2 id="sheet-title" style="margin:0">Tell Toronto 311</h2><p class="muted small" style="margin:2px 0 10px">' + esc(r.name) + (r.address ? ' \u00b7 ' + esc(r.address) : '') + '</p>' +
      '<p class="small" style="margin:0 0 12px">311 looks after City rinks. Pick what\u2019s wrong, add details, then email, use the City\u2019s online form, or call. The email opens in your own mail app, so 311 can reply to you.</p>' +
      '<span class="flabel">What\u2019s wrong?</span><div class="chips" role="group" aria-label="What\u2019s wrong?">' + Object.keys(T311).map(function (k) {
        return '<button type="button" class="chip" data-act="t311k" data-v="' + k + '" aria-pressed="' + (t3.kinds.indexOf(k) !== -1) + '">' + T311[k] + '</button>';
      }).join('') + '</div>' +
      '<label class="flabel" for="t311note">Details</label><textarea id="t311note" maxlength="1000" placeholder="For example: The rink was locked at 7 pm during public skating">' + esc(t3.note) + '</textarea>' +
      '<div class="btnrow"><a class="btn pri" id="t311mail" href="' + esc(mail311Href()) + '">Email 311</a>' +
      '<a class="btn" id="t311form" href="' + esc(T311_FORM + form311(r)) + '" target="_blank" rel="noopener">City\u2019s online form</a><a class="btn" href="tel:311">Call 311</a>' +
      '<button type="button" class="btn" data-act="closesheet">Close</button></div>' +
      '<p class="muted small" id="t311msg" role="status" style="margin:10px 0 0">Outside Toronto, call ' + T311_OUTSIDE + '. In an emergency, call 911.</p>';
    var ta = document.getElementById('t311note');
    ta.addEventListener('input', function () { t3.note = ta.value; document.getElementById('t311mail').href = mail311Href(); });
    // Copy the details as the City's form opens in a new tab, so they can be pasted into it. The owner
    // asked for no text about this; only a failed copy says so. The link still opens if copying fails.
    document.getElementById('t311form').addEventListener('click', copy311);
  }
  function copy311() {
    var m = mail311(), text = m.subject + '\n\n' + m.body.replace(/\r\n/g, '\n'), msg = document.getElementById('t311msg');
    var failed = function () { if (msg) msg.textContent = 'The City\u2019s form opened. Type your details there, or use Email 311.'; };
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(failed); else failed();
  }

  // ---------- "Are you at the rink?" prompt ----------
  // While the app is open, it asks for a report once someone has stayed within 100 m of a rink for 5 minutes without moving fast,
  // at most once per rink a day. That skips people driving past or walking by. It never asks for location by itself: it only watches
  // when location is already allowed, and the person can turn it off in the profile panel. The location stays on the phone.
  // nudgeStep() holds the rules with no browser code, so a phone app can reuse them with background location later.
  var NUDGE_M = 100, NUDGE_STAY = 5 * 60000, NUDGE_FAST = 3; // metres, milliseconds, metres per second (about 11 km/h)
  var nudge = { watch: null, timer: null, rink: null, since: 0, last: null };
  function nudgeOn() { return !!(signinOn && SB_URL) && store.get('rr:nudge', true) !== false; }
  // One location reading: { lat, lng, acc (m), speed (m/s or null), t (ms) }. Returns the rink to ask about, or null.
  function nudgeStep(st, fix, list) {
    if (fix.acc > NUDGE_M) return null; // too rough to tell; keep the timer as it is
    var sp = fix.speed;
    // Without a speed from the phone, work it out from the last reading at least 10 seconds ago (closer readings jitter too much).
    if (sp == null || isNaN(sp)) { sp = null; if (st.last && fix.t - st.last.t >= 10000) sp = km(st.last, fix) * 1000 / ((fix.t - st.last.t) / 1000); }
    if (!st.last || fix.t - st.last.t >= 10000) st.last = fix;
    if (sp != null && sp > NUDGE_FAST) { st.rink = null; return null; }
    var best = null, bd = Infinity;
    list.forEach(function (r) { if (r.lat == null) return; var d = km(fix, r) * 1000; if (d < bd) { bd = d; best = r; } });
    if (!best || bd > NUDGE_M) {
      if (st.rink && (!rinks[st.rink] || km(fix, rinks[st.rink]) * 1000 > NUDGE_M * 1.5)) st.rink = null;
      return null;
    }
    if (st.rink !== best.id) { st.rink = best.id; st.since = fix.t; return null; }
    return fix.t - st.since >= NUDGE_STAY ? best : null;
  }
  function onNudgeFix(p) {
    var c = p.coords;
    loc = { lat: c.latitude, lng: c.longitude };
    var r = nudgeStep(nudge, { lat: c.latitude, lng: c.longitude, acc: c.accuracy || 0, speed: c.speed, t: p.timestamp || Date.now() }, rinkList);
    if (r) showNudge(r);
  }
  function startNudge(force) {
    if (!nudgeOn() || !(IOSAPP || navigator.geolocation) || nudge.watch != null || document.hidden || !rinkList.length) return;
    var go = function () {
      if (nudge.watch != null || document.hidden) return;
      // The iPhone app looks every 30 seconds instead of watching, which is often enough to notice a 5-minute stay.
      var look = function () { getPos(function (p) { if (nudge.watch != null) onNudgeFix(p); }, function () {}, { enableHighAccuracy: true, maximumAge: 10000 }); };
      if (IOSAPP) { nudge.watch = 0; look(); }
      else nudge.watch = navigator.geolocation.watchPosition(onNudgeFix, function () {}, { enableHighAccuracy: true, maximumAge: 30000, timeout: 60000 });
      // Someone standing still may get no new readings, so check the clock as well.
      nudge.timer = setInterval(function () {
        if (IOSAPP) look();
        if (nudge.rink && nudge.last && Date.now() - nudge.since >= NUDGE_STAY) showNudge(rinks[nudge.rink]);
      }, 30000);
    };
    if (force) go(); else ifLocAllowed(go);
  }
  function stopNudge() {
    if (nudge.watch != null && !IOSAPP) navigator.geolocation.clearWatch(nudge.watch);
    if (nudge.timer) clearInterval(nudge.timer);
    nudge.watch = null; nudge.timer = null; nudge.rink = null; nudge.last = null;
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopNudge(); else startNudge(); });
  function hideNudge() {
    var n = document.getElementById('nudge');
    if (!n) return;
    n.removeAttribute('id'); n.inert = true; n.classList.add('bye'); // it leaves the way it came, then goes
    setTimeout(function () { n.remove(); }, 220);
  }
  function showNudge(r) {
    if (!r || sheet.open || document.getElementById('nudge')) return;
    var today = now().date, asked = store.get('rr:nudged', {});
    if (asked[r.id] === today) return;
    var keep = {}; Object.keys(asked).forEach(function (k) { if (asked[k] === today) keep[k] = today; });
    keep[r.id] = today; store.set('rr:nudged', keep);
    var n = document.createElement('div');
    n.className = 'nudge'; n.id = 'nudge'; n.setAttribute('role', 'dialog'); n.setAttribute('aria-label', 'Send a rink report');
    n.innerHTML = '<p><b>At ' + esc(r.name) + '?</b> Let other skaters know how the ice is and earn icebucks.</p>' +
      '<div class="btnrow"><button type="button" class="btn pri small" data-act="nudgego" data-id="' + esc(r.id) + '">Send a report</button>' +
      '<button type="button" class="btn small" data-act="nudgeno">Not now</button>' +
      '<button type="button" class="linkbtn mutedbtn" data-act="nudgeoff">Stop asking</button></div>';
    document.body.appendChild(n);
    setTimeout(function () { if (n.id) hideNudge(); }, 3 * 60000);
  }

  // ---------- Reminders with the app closed (phone apps only) ----------
  // The app hands the saved rinks to the phone, which watches a 100 m circle around each and shows a notification after 5 minutes
  // there. The native side is ios/App/App/RinkReminders.swift and RinkReminders.java; both have the same methods. bg is what the
  // phone allows: location 'always', 'whenInUse', 'approx', 'denied' or 'prompt'; notifications 'granted', 'denied' or 'prompt'.
  var bg = null, bgBusy = false, bgSent = null;
  function phone(method, options) { return window.Capacitor.nativePromise('RinkReminders', method, options || {}); }
  function bgReady() { return !!bg && bg.location === 'always' && bg.notifications === 'granted'; }
  function syncReminders() {
    if (!NATIVE || !rinkList.length) return;
    var list = !nudgeOn() ? [] : favs.map(function (id) { return rinks[id]; }).filter(function (r) { return r && r.lat != null; })
      .map(function (r) { return { id: String(r.id), name: r.name, lat: r.lat, lng: r.lng }; });
    var key = JSON.stringify(list) + (bg ? bg.location : '');
    if (key === bgSent) return;
    bgSent = key;
    phone('setRinks', { rinks: list }).catch(function () { bgSent = null; });
  }
  function setBg(s) { bg = s; syncReminders(); if (hubOpen() && (hubView === 'remind' || hubView === 'main')) drawHub(); }
  function checkBg() { if (NATIVE) phone('status').then(setBg, function () {}); }
  function openReminder(id) { if (id && rinks[id]) { hideNudge(); openReportForm(id); } }
  function startReminders() {
    if (!NATIVE) return;
    window.Capacitor.addListener('RinkReminders', 'reminderTap', function (e) { openReminder(e && e.rinkId); });
    phone('takeTapped').then(function (e) { openReminder(e && e.rinkId); }, function () {});
    checkBg();
    // Permissions may have changed in the phone's settings while the app was in the background.
    document.addEventListener('visibilitychange', function () { if (!document.hidden) checkBg(); });
  }
  function askReminders() {
    if (bgBusy) return;
    store.set('rr:nudge', true); bgBusy = true; drawHub();
    phone('ask').then(function (s) { bgBusy = false; store.set('rr:bgasked', true); setBg(s); startNudge(true); },
      function () { bgBusy = false; hubMsg = 'Reminders couldn\u2019t be turned on. Try again.'; if (hubOpen()) drawHub(); });
  }
  function hubRemind() {
    var on = nudgeOn(), ready = on && bgReady(), title = '<h2 id="sheet-title">Report reminders</h2>' + warn(hubMsg), h = HUBBACK + title;
    var about = '<p style="margin:6px 0 0">After 5 minutes at one of your saved rinks, your phone reminds you to send a rink report.</p>' +
      // Google Play and Apple both need this said before the phone's own location question appears.
      '<p style="margin:10px 0 0">Skate Scout collects location data to enable report reminders <b>even when the app is closed or not in use</b>. The check happens on your phone, and your location is never sent to us or saved.</p>';
    h += about;
    if (!favs.length) {
      return h + '<p class="note" style="margin-top:14px">Save a rink first, so your phone knows where to remind you.</p>' +
        '<div class="btnrow"><button type="button" class="btn pri" data-act="hub" data-v="rinks">Choose my rinks</button></div>';
    }
    if (ready) {
      return h + '<p class="note" role="status" style="margin-top:14px">Reminders are on for ' + (favs.length === 1 ? 'your saved rink' : 'your ' + favs.length + ' saved rinks') + '.</p>' +
        (window.Capacitor.getPlatform() === 'ios' && favs.length > 20 ? '<p class="muted small">iPhones can watch 20 places, so reminders cover the first 20 rinks you saved.</p>' : '') +
        '<div class="btnrow"><button type="button" class="btn" data-act="bgoff">Turn off reminders</button></div>';
    }
    var fix = '', loca = bg && bg.location;
    if (on && loca && loca !== 'prompt' && !bgBusy) {
      if (loca === 'denied') fix = 'Location is off for Skate Scout. In Settings, set Location to Always.';
      else if (loca === 'approx') fix = 'Reminders need your precise location. In Settings, turn on Precise Location for Skate Scout.';
      else if (loca === 'always') fix = bg.notifications === 'denied' ? 'Notifications are off for Skate Scout. Turn them on in Settings.' : '';
      else if (store.get('rr:bgasked', false)) fix = 'Right now reminders only work while the app is open. In Settings, set Location to Always.';
      if (window.Capacitor.getPlatform() === 'android') fix = fix.replace('to Always', 'to Allow all the time').replace('Precise Location', 'Use precise location');
    }
    if (fix) {
      return h + '<p class="warn" role="status" style="margin-top:14px">' + fix + '</p>' +
        '<div class="btnrow"><button type="button" class="btn pri" data-act="bgsettings">Open Settings</button>' +
        (on ? '<button type="button" class="btn" data-act="bgoff">Turn off reminders</button>' : '') + '</div>';
    }
    // Apple wants the screen before the phone's own questions to have one button that leads to them: no X (.preask hides it),
    // no way back and no advice on what to answer. The phone's question is where people say no. If asking failed, both return.
    return (hubMsg ? h : '<div class="preask"></div>' + title + about) +
      '<p class="muted small" style="margin:12px 0 0">Your phone asks about location first, then notifications.</p>' +
      '<div class="btnrow"><button type="button" class="btn pri" data-act="bgon"' + (bgBusy ? ' disabled' : '') + '>' + (bgBusy ? 'Waiting for your answer\u2026' : 'Continue') + '</button></div>';
  }
  function remindRow() {
    if (!NATIVE) {
      return mrow('nudgeset', '', ICON.check, 'Report reminders: ' + (nudgeOn() ? 'On' : 'Off'),
        nudgeOn() ? 'Asks for a report after 5 minutes at a rink, with the app open' : 'Tap to have the app ask when you\u2019re at a rink');
    }
    return mrow('hub', 'remind', ICON.check, 'Report reminders: ' + (nudgeOn() ? 'On' : 'Off'),
      !nudgeOn() ? 'Get reminded when you\u2019re at a saved rink' : bgReady() ? 'After 5 minutes at a saved rink, even with the app closed' : 'Only with the app open. Tap to change');
  }
  function setNudge(on) {
    store.set('rr:nudge', on); syncReminders();
    if (!on) { stopNudge(); hideNudge(); return; }
    // Turning it on is the one time it asks for location, so the phone's question comes right after the person's tap.
    getPos(function (p) { loc = { lat: p.coords.latitude, lng: p.coords.longitude }; startNudge(true); },
      function () { hubMsg = 'To be asked at a rink, ' + LOC_ON + '.'; if (hubOpen()) drawHub(); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  }

  // ---------- Closure alerts: a notification when a saved rink closes or gets a City notice ----------
  // Off until the person turns them on, and no sign-in needed. The phone's browser gives an address for notifications, which is
  // stored with the saved rinks (supabase/11_closure_alerts.sql); supabase/functions/closure-alerts sends the alerts and sw.js
  // shows them. Website only for now: the phone apps need Apple's and Google's own notification services instead.
  var alertBusy = false, alertTimer = 0;
  function alertsWork() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function alertsOn() { return !NATIVE && alertsWork() && store.get('rr:alerts', false) && Notification.permission === 'granted'; }
  // iPhones and iPads only allow notifications from a site that was added to the Home Screen and opened from there.
  function needsHomeScreen() {
    return !alertsWork() && !navigator.standalone && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  }
  function alertCall(name, args) {
    return fetch(SB_URL + '/rest/v1/rpc/' + name, { method: 'POST', body: JSON.stringify(args),
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); });
  }
  function pushManager() {
    return Promise.race([navigator.serviceWorker.ready, new Promise(function (_, no) { setTimeout(function () { no(new Error('not ready')); }, 10000); })])
      .then(function (reg) { return reg.pushManager; });
  }
  // Makes sure this phone has a notification address and that it is stored with the current saved rinks.
  function sendAlerts() {
    return pushManager().then(function (pm) {
      return pm.getSubscription().then(function (sub) {
        return sub || fetch(SB_URL + '/functions/v1/closure-alerts').then(function (r) { if (!r.ok) throw new Error('key ' + r.status); return r.json(); })
          .then(function (j) {
            var raw = atob(j.key.replace(/-/g, '+').replace(/_/g, '/'));
            return pm.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, function (c) { return c.charCodeAt(0); }) });
          });
      });
    }).then(function (sub) {
      var s = sub.toJSON(), list = favs.map(String).sort(), key = s.endpoint + list.join(), was = store.get('rr:alertsent', {});
      // Once a week even if nothing changed, because phones not heard from in a year are dropped.
      if (was.key === key && Date.now() - was.at < 7 * 86400000) return;
      return alertCall('set_closure_alerts', { p_endpoint: s.endpoint, p_p256dh: s.keys.p256dh, p_auth: s.keys.auth, p_rinks: list })
        .then(function () { store.set('rr:alertsent', { key: key, at: Date.now() }); });
    });
  }
  // After a rink is saved or removed, and each time the app opens. If it fails, the next one tries again.
  function syncAlerts() {
    if (!rinkList.length || !alertsOn()) return;
    clearTimeout(alertTimer);
    alertTimer = setTimeout(function () { if (alertsOn()) sendAlerts().catch(function () {}); }, 1000);
  }
  function startAlerts() {
    if (alertBusy) return;
    alertBusy = true; hubMsg = '';
    // The browser's question has to come straight from the tap, so ask before anything else.
    var asked = Notification.requestPermission();
    drawHub();
    asked.then(function (answer) {
      if (answer !== 'granted') return;
      return sendAlerts().then(function () { store.set('rr:alerts', true); });
    }).catch(function () { hubMsg = 'Alerts couldn\u2019t be turned on. Check your connection and try again.'; })
      .then(function () { alertBusy = false; if (hubOpen()) drawHub(); });
  }
  function stopAlerts() {
    clearTimeout(alertTimer);
    if (!store.get('rr:alerts', false)) return;
    store.set('rr:alerts', false); store.set('rr:alertsent', {});
    pushManager().then(function (pm) { return pm.getSubscription(); }).then(function (sub) {
      // If the first call fails, the address stops working anyway and is removed the next time an alert is tried.
      return sub && alertCall('stop_closure_alerts', { p_endpoint: sub.endpoint }).catch(function () {}).then(function () { return sub.unsubscribe(); });
    }).catch(function () {});
  }
  function hubAlerts() {
    var h = HUBBACK + '<h2 id="sheet-title">Closure alerts</h2>' + warn(hubMsg) +
      '<p style="margin:6px 0 0">Get a notification when the City closes one of your saved rinks or posts a service alert for it, even when Skate Scout isn\u2019t open.</p>';
    if (needsHomeScreen()) {
      return h + '<p style="margin:14px 0 0"><b>On an iPhone or iPad, add Skate Scout to your Home Screen first:</b></p>' +
        '<ol class="steps"><li>Open this page in Safari and tap the Share button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>' +
        '<li>Open Skate Scout from its new icon, then come back to this page to turn alerts on.</li></ol>' +
        '<p class="muted small">It starts fresh there, so you may need to save your rinks again.</p>';
    }
    if (!alertsWork()) return h + '<p class="note" style="margin-top:14px">This browser can\u2019t show notifications. Try Chrome, Edge, Firefox or Safari, outside a private window.</p>';
    if (alertsOn()) {
      h += '<p class="note" role="status" style="margin-top:14px">' + (favs.length ? 'Alerts are on for ' + (favs.length === 1 ? 'your saved rink' : 'your ' + favs.length + ' saved rinks') + '.' : 'Alerts are on, but you have no saved rinks yet.') + '</p>' +
        '<div class="btnrow">' + (favs.length ? '' : '<button type="button" class="btn pri" data-act="hub" data-v="rinks">Choose my rinks</button>') +
        '<button type="button" class="btn" data-act="alertsoff">Turn off alerts</button></div>';
    } else if (Notification.permission === 'denied') {
      h += '<p class="warn" role="status" style="margin-top:14px">Notifications are blocked for Skate Scout. Allow them in your phone or browser settings, then come back here.</p>';
    } else if (!favs.length) {
      h += '<p class="note" style="margin-top:14px">Save a rink first, so there\u2019s something to alert you about.</p>' +
        '<div class="btnrow"><button type="button" class="btn pri" data-act="hub" data-v="rinks">Choose my rinks</button></div>';
    } else {
      h += '<div class="btnrow"><button type="button" class="btn pri" data-act="alertson"' + (alertBusy ? ' disabled' : '') + '>' + (alertBusy ? 'Turning on\u2026' : 'Turn on alerts') + '</button></div>';
    }
    return h + '<p class="muted small" style="margin:14px 0 0">We check the City\u2019s list about every half hour and send alerts between 7 a.m. and 10 p.m. To do this we store your saved rinks and an address for this phone\u2019s notifications, without your name or account. Turning alerts off deletes both.</p>';
  }
  function alertRow() {
    if (NATIVE || !SB_URL) return '';
    return mrow('hub', 'alerts', ICON.bell, 'Closure alerts: ' + (alertsOn() ? 'On' : 'Off'), alertsOn() ? 'When a saved rink closes or has a service alert' : 'Get told when a saved rink closes or has a service alert');
  }

  // ---------- Rink reviews: stars, highlights and a few words, one per person per rink ----------
  // The highlight keys must match review_highlight_keys() in supabase/04_reviews.sql.
  var HL = { smooth: 'Smooth ice', kids: 'Good for kids', shinny: 'Great for shinny', staff: 'Friendly staff', rooms: 'Warm change rooms',
    washrooms: 'Clean washrooms', parking: 'Easy parking', transit: 'Near transit', quiet: 'Rarely crowded', busy: 'Gets busy' };
  var STARWORD = ['Tap a star to rate it', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  // rink_reviews() sends the newest 200 at most. At a rink with more, the count and average come from review_stats() instead.
  var revCache = {}, revDraft = null, REV_MAX = 200, REV_PAGE = 20, revShow = {};
  function partRevs(id) { var c = revCache[id]; return !!c && c.list.length >= REV_MAX; }
  function loadReviews(id, force) {
    var c = revCache[id];
    if (c && !force && Date.now() - c.at < 60000) { drawReviews(id); return; }
    (sb ? Promise.resolve() : startAuth()).then(function () { return sb.rpc('rink_reviews', { p_rink: id }); }).then(function (res) {
      if (res.error) throw res.error;
      var list = showDemo(res.data || [], ownRev), vis = list.filter(function (x) { return !x.hidden; });
      revCache[id] = { at: Date.now(), list: list };
      if (stats && !partRevs(id)) {
        var sum = 0; vis.forEach(function (x) { sum += x.stars; });
        if (vis.length) stats[id] = [vis.length, Math.round(sum / vis.length * 10) / 10]; else delete stats[id];
      }
      drawReviews(id);
    }).catch(function (err) {
      if (revPending[id]) { revPending[id] = 'failed'; refreshPopup(id); }
      var el = document.getElementById('revlist');
      if (el && el.dataset.rink === id) el.innerHTML = '<p class="muted small">Reviews couldn\u2019t load: ' + esc(errText(err)) + '</p>';
    });
  }
  function reviewsPane(id) { return '<div id="revlist" data-rink="' + esc(id) + '"><p class="muted small">Loading reviews\u2026</p></div>'; }
  function drawReviews(id) {
    refreshRinkBits(id); delete revPending[id]; refreshPopup(id);
    var el = document.getElementById('revlist'), c = revCache[id];
    if (!el || el.dataset.rink !== id || !c) return;
    var vis = c.list.filter(function (x) { return !x.hidden; }), mine = c.list.filter(function (x) { return x.mine; })[0], h = '';
    if (vis.length) {
      var sum = 0, dist = [0, 0, 0, 0, 0, 0], hl = {};
      vis.forEach(function (x) { sum += x.stars; dist[x.stars]++; (x.highlights || []).forEach(function (k) { if (HL[k]) hl[k] = (hl[k] || 0) + 1; }); });
      var part = partRevs(id), all = part && stats && stats[id], count = all ? +all[0] : vis.length;
      var avg = all ? +all[1] : Math.round(sum / vis.length * 10) / 10, top = Math.max.apply(null, dist);
      h += '<div class="revsum"><div class="revbig"><b>' + avg.toFixed(1) + '</b>' + starRow(avg) + '<small>' + num(count) + (part && !all ? '+' : '') + (count === 1 ? ' review' : ' reviews') + '</small></div>' +
        '<div class="revdist" aria-label="Reviews by stars">' + [5, 4, 3, 2, 1].map(function (k) {
          return '<span>' + k + '</span><i title="' + dist[k] + '"><b style="width:' + (top ? Math.round(dist[k] / top * 100) : 0) + '%"></b></i>';
        }).join('') + (part ? '<small>Newest ' + REV_MAX + ' reviews</small>' : '') + '</div></div>';
      var keys = Object.keys(hl).sort(function (a, b) { return hl[b] - hl[a]; }).slice(0, 6);
      if (keys.length) h += '<div class="says">' + keys.map(function (k) { return '<span>' + esc(HL[k]) + ' <b>' + hl[k] + '</b></span>'; }).join('') + '</div>';
    }
    h += '<button type="button" class="btn pri wide" data-act="revwrite" data-id="' + esc(id) + '">' + (mine ? 'Edit your review' : 'Write a review') + '</button>';
    if (!vis.length && !mine) h += '<p class="muted small">No reviews yet. Be the first: ' + (isGuest() ? 'your review helps other skaters pick a rink.' : 'your first review of a rink earns ' + ibs('+' + rv('first_review')) + ' icebucks.') + '</p>';
    var order = (mine ? [mine] : []).concat(c.list.filter(function (x) { return !x.mine; }));
    if (order.length) h += '<h3 class="revh">What people say</h3><div class="rcard">' + order.slice(0, revShow[id] || REV_PAGE).map(function (x) { return revRow(x, id); }).join('') + '</div>';
    var left = order.length - (revShow[id] || REV_PAGE);
    if (left > 0) h += '<div class="btnrow"><button type="button" class="btn" data-act="revmore" data-id="' + esc(id) + '">Show more (' + left + ' left)</button></div>';
    el.innerHTML = h;
  }
  function revRow(x, rink) {
    var made = torTime(x.created_at), edited = new Date(x.updated_at) - new Date(x.created_at) > 60000, extra = [];
    if (x.hidden) extra.push('<span class="rt w">Hidden after flags</span>');
    if (x.demo) extra.push(DEMO_TAG);
    return '<div class="rev"><div class="repav sm">' + Avatar.svg(x.avatar) + '</div><div class="repbody">' +
      '<div class="revby"><span class="who">' + whoName(x, x.mine) + '</span><span>' + esc(edited ? 'Edited ' + torTime(x.updated_at).mon : made.mon) + '</span></div>' +
      starRow(x.stars) +
      ((x.highlights || []).length || extra.length ? '<div class="rts">' + extra.join('') + (x.highlights || []).filter(function (k) { return HL[k]; }).map(function (k) { return '<span class="rt">' + esc(HL[k]) + '</span>'; }).join('') + '</div>' : '') +
      noteP(x.body) +
      '<div class="repact">' + (x.mine ? '<button type="button" class="linkbtn" data-act="revwrite" data-id="' + esc(rink) + '">Edit</button>'
        : '<button type="button" class="linkbtn mutedbtn" data-act="rvflag" data-id="' + x.id + '">Flag</button>' + blockBtn('review', x.id, x.username)) + '</div></div></div>';
  }
  function openReviewForm(id) {
    needPlayer(function () {
      var c = revCache[id], mine = c && c.list.filter(function (x) { return x.mine; })[0];
      revDraft = { rink: id, stars: mine ? mine.stars : 0, hl: mine ? (mine.highlights || []).filter(function (k) { return HL[k]; }) : [], body: mine ? mine.body || '' : '',
        editing: !!mine, busy: false, err: '', sent: null };
      document.getElementById('sheet-body').innerHTML = '<div id="revform"></div>';
      showSheet();
      drawReviewForm();
    });
  }
  function drawReviewForm() {
    var d = revDraft, r = rinks[d.rink], el = document.getElementById('revform');
    if (!el) return;
    if (d.sent) {
      var s = d.sent;
      if (isGuest()) s.earned = 0;
      el.innerHTML = '<h2 id="sheet-title" style="margin:0 0 8px">' + (s.updated ? 'Review updated' : 'Thanks for the review!') + '</h2>' +
        (isGuest() ? '<p>' + (s.updated ? 'Your changes are saved.' : 'Your review helps other skaters pick a rink.') + '</p>' : s.earned > 0 ? '<p class="earned">' + ibs('+' + s.earned) + ' icebucks</p><p class="small">You have ' + ibs(me.icebucks) + ' icebucks.</p>'
          : (s.updated ? '<p>Your changes are saved.</p>' : '<p>You\u2019ve already earned icebucks for reviewing this rink, but your review still helps other skaters.</p>')) +
        '<div class="btnrow">' + (s.earned > 0 ? '<button type="button" class="btn pri" data-act="pview" data-v="avatar">Spend icebucks</button>' : '') +
        '<button type="button" class="btn' + (s.earned > 0 ? '' : ' pri') + '" data-act="closesheet">Done</button></div>';
      return;
    }
    el.innerHTML = '<h2 id="sheet-title" style="margin:0">' + (d.editing ? 'Edit your review' : 'Review this rink') + '</h2>' +
      '<p class="muted small" style="margin:2px 0 12px">' + esc(r ? r.name : '') + '</p>' + warn(d.err) +
      '<span class="flabel">Your rating</span><div class="starpick" role="radiogroup" aria-label="Stars">' + [1, 2, 3, 4, 5].map(function (k) {
        return '<button type="button" role="radio" aria-checked="' + (d.stars === k) + '"' + (k <= d.stars ? ' class="on"' : '') + ' data-act="rvstar" data-v="' + k + '" aria-label="' + k + (k === 1 ? ' star' : ' stars') + '">\u2605</button>';
      }).join('') + '</div><p class="muted small" style="margin:0 0 12px">' + STARWORD[d.stars] + '</p>' +
      '<span class="flabel">What stands out? <small>Optional, up to 5</small></span><div class="chips repg" role="group" aria-label="Highlights">' + Object.keys(HL).map(function (k) {
        return '<button type="button" class="chip" data-act="rvhl" data-v="' + k + '" aria-pressed="' + (d.hl.indexOf(k) !== -1) + '">' + esc(HL[k]) + '</button>';
      }).join('') + '</div>' +
      '<label class="flabel" for="revbody">Your review <small>Optional</small></label>' +
      '<textarea id="revbody" maxlength="600" placeholder="What should other skaters know? For example: smooth ice on weekday mornings, warm change room">' + esc(d.body) + '</textarea>' +
      '<p class="muted small" id="revcount" style="margin:4px 0 0">' + d.body.length + ' of 600 characters. Be kind and keep it about the rink.</p>' +
      '<div class="btnrow"><button type="button" class="btn pri" data-act="revsend"' + (d.busy ? ' disabled' : '') + '>' +
      (d.busy ? 'Saving\u2026' : (d.editing ? 'Save changes' : (isGuest() ? 'Post review' : 'Post review ' + ibs('+' + rv('first_review'))))) + '</button>' +
      '<button type="button" class="btn" data-act="closesheet">Cancel</button></div>' +
      (d.editing ? '<p style="margin:14px 0 0"><button type="button" class="linkbtn mutedbtn" data-act="revdel">Delete my review</button></p>' : '');
  }
  function sendReview() {
    var d = revDraft;
    if (!d.stars) { d.err = 'Tap a star to rate the rink.'; drawReviewForm(); return; }
    d.busy = true; d.err = ''; drawReviewForm();
    sb.rpc('submit_review', { p_rink: d.rink, p_stars: d.stars, p_highlights: d.hl, p_body: d.body.trim() || null }).then(function (res) {
      if (res.error) throw res.error;
      d.sent = res.data; d.busy = false; setMe(res.data.player);
      statsAt = 0;
      drawReviewForm();
      loadReviews(d.rink, true); loadStats(true);
    }).catch(function (err) { d.busy = false; d.err = errText(err); drawReviewForm(); });
  }
  function deleteReview() {
    if (!confirm('Delete your review of this rink?')) return;
    var id = revDraft.rink;
    sb.rpc('delete_my_review', { p_rink: id }).then(function (res) {
      if (res.error) { revDraft.err = res.error.message; drawReviewForm(); return; }
      closeSheet(); loadReviews(id, true); loadStats(true);
    });
  }
  function flagReview(btn) {
    if (!user) { openAccount(); return; }
    if (!confirm('Flag this review as rude, untrue or inappropriate? You won\u2019t see it any more, and we\u2019ll check it within 24 hours.')) return;
    sendFlag('flag_review', btn);
  }

  // ---------- Review queue (app owner only) ----------
  var reviewList = [], reviewUrls = {}, flaggedRevs = [];
  function openReview() {
    document.getElementById('sheet-body').innerHTML = '<div id="review"><h2 id="sheet-title">Review</h2><p class="muted">Loading\u2026</p></div>';
    showSheet();
    // Flagged rink reviews come from supabase/04_reviews.sql; if that hasn't been run yet, there are none to show.
    Promise.all([sb.rpc('review_queue'), sb.rpc('flagged_reviews')]).then(function (rs) {
      var res = rs[0];
      if (res.error) throw res.error;
      reviewList = res.data || [];
      flaggedRevs = rs[1].error ? [] : (rs[1].data || []);
      var paths = reviewList.filter(function (r) { return r.photo_path && r.photo_status === 'pending'; }).map(function (r) { return r.photo_path; });
      if (!paths.length) return;
      return sb.storage.from('report-photos').createSignedUrls(paths, 3600).then(function (s) {
        (s.data || []).forEach(function (x) { if (x.signedUrl) reviewUrls[x.path] = x.signedUrl; });
      });
    }).then(drawReview, function (err) {
      document.getElementById('review').innerHTML = '<h2 id="sheet-title">Review</h2>' + warn(errText(err));
    });
  }
  function banBtn(kind, x) {
    return '<button type="button" class="btn small" data-act="ban" data-v="' + kind + '" data-id="' + x.id + '" data-n="' + esc(x.username) + '">Ban ' + esc(x.username) + '</button>';
  }
  function banAuthor(btn) {
    if (!confirm('Ban ' + btn.dataset.n + '? All their reports and reviews are hidden, and they can\u2019t post again.')) return;
    btn.disabled = true;
    sb.rpc('ban_author', { p_kind: btn.dataset.v, p_id: +btn.dataset.id }).then(function (res) {
      if (res.error) { btn.disabled = false; toast(res.error.message); return; }
      statsAt = 0; reloadPosts(); openReview();
    }, function (err) { btn.disabled = false; toast(errText(err)); });
  }
  function drawReview() {
    var el = document.getElementById('review');
    if (!el) return;
    var h = '<h2 id="sheet-title" style="margin:0 0 4px">Review reports and reviews</h2>' +
      '<p class="muted small" style="margin:0 0 12px">Photos stay hidden until you approve them. Reports and reviews flagged by ' + rv('flags_to_hide') + ' people are hidden until you choose. Blocking someone counts as a flag. Please check new ones within 24 hours: the terms promise it.</p>';
    if (!reviewList.length && !flaggedRevs.length) h += '<p>All caught up. Nothing to review.</p>';
    if (reviewList.length && flaggedRevs.length) h += '<h3 class="revh">Reports and photos</h3>';
    reviewList.forEach(function (r) {
      var rk = rinks[r.rink_id], url = reviewUrls[r.photo_path];
      var flagged = r.flags > 0 && !r.reviewed;
      h += '<div class="panel rvitem"><div class="repby"><b>' + esc(r.username) + '</b> <span class="muted small">' + ago(r.created_at) + ' at ' + esc(rk ? rk.name : r.rink_id) + '</span></div>' +
        '<div class="tg">' + reportTags(r).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') +
        (flagged ? '<span class="tag wn">' + (r.hidden ? 'Hidden after ' : 'Flagged by ') + r.flags + (r.flags === 1 ? ' person' : ' people') + '</span>' : '') + '</div>' +
        noteP(r.note) +
        (r.photo_status === 'pending' ? (url ? '<img class="rphoto big" src="' + esc(url) + '" alt="Photo waiting for approval">' : '<p class="muted small">Photo couldn\u2019t load.</p>') +
          '<div class="btnrow"><button type="button" class="btn pri small" data-act="rvphoto" data-id="' + r.id + '" data-v="1">Approve photo</button>' +
          '<button type="button" class="btn small" data-act="rvphoto" data-id="' + r.id + '" data-v="0">Reject photo</button></div>' : '') +
        (flagged ? '<div class="btnrow"><button type="button" class="btn small" data-act="rvmod" data-id="' + r.id + '" data-v="0">Keep report</button>' +
          '<button type="button" class="btn small" data-act="rvmod" data-id="' + r.id + '" data-v="1">Hide report</button></div>' : '') + '<div class="btnrow">' + banBtn('report', r) + '</div></div>';
    });
    if (flaggedRevs.length) h += '<h3 class="revh">Flagged reviews</h3>';
    flaggedRevs.forEach(function (x) {
      var rk = rinks[x.rink_id];
      h += '<div class="panel rvitem"><div class="repby"><b>' + esc(x.username) + '</b> <span class="muted small">' + ago(x.updated_at) + ' at ' + esc(rk ? rk.name : x.rink_id) + '</span></div>' +
        starRow(x.stars) + '<div class="tg">' + (x.highlights || []).map(function (k) { return '<span class="tag">' + esc(HL[k] || k) + '</span>'; }).join('') +
        '<span class="tag wn">' + (x.hidden ? 'Hidden after ' : 'Flagged by ') + x.flags + (x.flags === 1 ? ' person' : ' people') + '</span></div>' +
        noteP(x.body) +
        '<div class="btnrow"><button type="button" class="btn small" data-act="rvrev" data-id="' + x.id + '" data-v="0">Keep review</button>' +
        '<button type="button" class="btn small" data-act="rvrev" data-id="' + x.id + '" data-v="1">Hide review</button></div><div class="btnrow">' + banBtn('review', x) + '</div></div>';
    });
    el.innerHTML = h + '<div class="btnrow"><button type="button" class="btn" data-act="hub" data-v="main">Back to profile</button></div>';
  }
  function reviewRevAct(btn) {
    var id = +btn.dataset.id, yes = btn.dataset.v === '1';
    btn.disabled = true;
    sb.rpc('moderate_review', { p_id: id, p_hide: yes }).then(function (res) {
      if (res.error) { toast(res.error.message); btn.disabled = false; return; }
      flaggedRevs = flaggedRevs.filter(function (x) { return x.id !== id; });
      revCache = {}; statsAt = 0;
      drawReview();
    });
  }
  function reviewAct(btn, kind) {
    var id = +btn.dataset.id, yes = btn.dataset.v === '1', r = reviewList.filter(function (x) { return x.id === id; })[0];
    btn.disabled = true;
    var call = kind === 'photo' ? sb.rpc('review_photo', { p_id: id, p_approve: yes }) : sb.rpc('moderate_report', { p_id: id, p_hide: yes });
    call.then(function (res) {
      if (res.error) { toast(res.error.message); btn.disabled = false; return; }
      if (kind === 'photo' && !yes && r && r.photo_path) sb.storage.from('report-photos').remove([r.photo_path]);
      if (r) {
        if (kind === 'photo') r.photo_status = yes ? 'approved' : 'rejected'; else r.reviewed = true;
        if (r.photo_status !== 'pending' && !(r.flags > 0 && !r.reviewed)) reviewList = reviewList.filter(function (x) { return x !== r; });
      }
      repCache = {};
      drawReview();
    });
  }

  if (signinOn && SB_URL && SB_KEY) startAuth().catch(function () {});

  // ---------- Change this app (owner only) ----------
  // Opens Claude Code with this project selected and the request filled in.
  // Only the owner's Claude account can change the repository, so this is safe on a public site.
  function claudeLink(text) {
    var where = (location.hash.replace(/^#/, '') || 'mine');
    var q = text.trim() ? 'Change to the Skate Scout app (seen on the "' + where + '" screen): ' + text.trim() : '';
    return 'https://claude.ai/code/new?repo=' + REPO + (q ? '&q=' + encodeURIComponent(q) : '');
  }
  function openOwner() {
    document.getElementById('sheet-body').innerHTML = '<button type="button" class="hback" data-act="hub" data-v="main">\u2039 Profile</button>' +
      '<h2 id="sheet-title" style="margin:0 0 6px">Change this app</h2>' +
      '<p class="muted small" style="margin:0 0 10px">Describe what you want changed. This opens Claude Code with the Skate Scout project selected. Check the request there and send it. The site updates a few minutes after Claude saves the change.</p>' +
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
    store.set('rr:filters', { kinds: F.kinds, ages: F.ages, setting: F.setting, sort: F.sort });
    profile().kinds = F.kinds.slice(); profile().ages = F.ages.slice(); saveProfiles();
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
  // Sessions open to all ages fit every group.
  function ageOk(s) {
    return !F.ages.length || F.ages.some(function (g) { return (s.amin || 0) <= AGES[g].to && (s.amax == null || s.amax >= AGES[g].from); });
  }
  // The activities and age groups of the current profile.
  function kindOk(s) { return (!F.kinds.length || F.kinds.indexOf(s.a.kind) !== -1) && ageOk(s); }
  function picked() { return F.kinds.length || F.ages.length; }
  function pickNote() { return picked() ? ' for the ' + (F.kinds.length && F.ages.length ? 'activities and ages' : F.kinds.length ? 'activities' : 'ages') + ' you picked' : ''; }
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
  function fmtClock(t) { var h = +t.slice(0, 2); return (h % 12 || 12) + ':' + t.slice(3, 5) + ' ' + (h < 12 ? 'AM' : 'PM'); }
  function weekdayName(d) { return dateObj(d).toLocaleDateString('en-CA', { weekday: 'long', timeZone: 'UTC' }); }
  function longDate(d) { return weekdayName(d) + ', ' + dateObj(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  function dayLabel(d, today) { return d === today ? 'Today' : (d === addDays(today, 1) ? 'Tomorrow' : weekdayName(d)); }
  // One session on a timeline: start and end on the left, a card with what, where, ages and progress on the right.
  function tlItem(s, t, opts) {
    opts = opts || {};
    var st = state(s, t), d = distOf(s.r), extra = [];
    if (s.a.unsup) extra.push('Unsupervised');
    if (!opts.hideRink && s.r.type === 'outdoor') extra.push('Outdoor');
    var where = opts.hideRink ? esc(KIND[s.a.kind]) : esc(s.r.name) + (d != null ? ' \u00b7 ' + fmtKm(d) : '');
    // City closures and notices mark the card itself (red for closed, amber for a notice), so a closed rink's times stay in view.
    var today = s.d === t.date, cl = st !== 'past' ? closuresAt(s.r.id) : [], shut = cl.filter(function (c) { return c.closed; });
    var note = shut[0] || cl[0], flag = '';
    if (note) {
      var why = note.reason || note.note || '';
      flag = '<span class="tlx ' + (shut.length ? 'bad' : 'wn') + '"><b>' +
        (shut.length ? esc(closedWords(s.r, shut[0])) + (today ? '' : ' as of today') : 'City notice') + '</b>' +
        (why ? '<span>' + esc(why) + '</span>' : '') + '</span>';
    }
    var isShut = shut.length && today;
    var status = '';
    if (isShut) {
      status = extra.length ? '<span class="tls"><span>' + extra.join(' \u00b7 ') + '</span></span>' : '';
    } else if (st === 'on') {
      var pct = Math.max(3, Math.min(100, Math.round((t.min - s.sm) / Math.max(1, s.em - s.sm) * 100)));
      status = '<span class="tls"><b>In progress</b><span>Ends in ' + until(s.em - t.min) + '</span></span>' +
        '<span class="bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>';
    } else if (st === 'past') {
      status = '<span class="tls"><span>Finished</span></span>';
    } else if (today) {
      status = '<span class="tls"><b class="soon">Starts in ' + until(s.sm - t.min) + '</b>' + (extra.length ? '<span>' + extra.join(' \u00b7 ') + '</span>' : '') + '</span>';
    } else if (extra.length) {
      status = '<span class="tls"><span>' + extra.join(' \u00b7 ') + '</span></span>';
    }
    var o = Object.assign({ repShown: {} }, opts, isShut ? { ask: false } : {});
    return '<button type="button" class="tl ' + st + (isShut ? ' shut' : (shut.length ? ' shutsoon' : (note ? ' notice' : ''))) + '" data-act="sess" data-i="' + s.i + '"' +
      (isShut ? ' aria-label="' + esc(cleanName(s.a.name) + ' at ' + s.r.name + ', ' + fmtClock(s.s) + ': rink closed by the City') + '"' : '') + '>' +
      '<span class="tlt"><b>' + fmtClock(s.s) + '</b><small>' + fmtClock(s.e) + '</small>' + (isShut ? '<em>Closed</em>' : '') + '</span>' +
      '<span class="tlc"><span class="tlh"><b>' + esc(cleanName(s.a.name)) + '</b><span class="pill">' + esc(ages(s.amin, s.amax)) + '</span></span>' +
      '<span class="tlr">' + where + '</span>' + flag + status + tlReports(s, t, o) + '</span></button>';
  }
  function timeline(list, t, opts) {
    var o = Object.assign({ repShown: {} }, opts || {});
    return '<div class="tline">' + list.map(function (s) { return tlItem(s, t, o); }).join('') + '</div>';
  }
  // Live reports on a session card (people testing sign-in): every session on now, or else the next one today at that rink.
  // With opts.ask (a rink's own page, and saved rinks on Home), a session on now with no reports invites one.
  function tlReports(s, t, opts) {
    if (!(signinOn && SB_URL) || !live.at) return '';
    var from = sessWindow(s, t), st = state(s, t);
    if (from == null || (st !== 'on' && opts.repShown[s.r.id])) return '';
    opts.repShown[s.r.id] = 1;
    var list = since(live.by[s.r.id], from);
    if (!list.length) return st === 'on' && opts.ask ? '<span class="tlrep none">No reports yet. Here now? Tap to send one.</span>' : '';
    var x = list[0], p = x.players || {}, pick = summary(list);
    return '<span class="tlrep"><span class="tlrh"><span class="repav xs">' + Avatar.svg(p.avatar) + '</span>' + tagChips(pick).replace(/<div/g, '<span').replace(/<\/div>/g, '</span>') + '</span>' +
      (x.note ? '<span class="tlrn" dir="auto">\u201c' + esc(x.note) + '\u201d</span>' : '') +
      '<span class="tlrm">' + (list.length === 1 ? '1 report' : list.length + ' reports') + ' ' + windowWords(s, t, from) + ' \u00b7 latest ' + ago(x.created_at) + '</span></span>';
  }
  // Two weeks of days, seven on screen; a dot marks days with something on.
  function weekStrip(selected, today, act, marks) {
    var h = '<div class="week" role="group" aria-label="Day">';
    for (var i = 0; i < 14; i++) {
      var d = addDays(today, i), o = dateObj(d);
      h += '<button type="button" data-act="' + act + '" data-d="' + d + '" aria-pressed="' + (d === selected) + '" aria-label="' + esc(i < 2 ? dayLabel(d, today) : longDate(d)) + '">' +
        '<small>' + weekdayName(d).charAt(0) + '</small><b>' + o.getUTCDate() + '</b><i' + (marks && marks[d] ? ' class="on"' : '') + '></i></button>';
    }
    return h + '</div>';
  }
  function showSelectedDay() {
    var b = view.querySelector('.week [aria-pressed="true"]'), w = b && b.parentNode;
    if (w && (b.offsetLeft + b.offsetWidth > w.scrollLeft + w.clientWidth || b.offsetLeft < w.scrollLeft)) w.scrollLeft = b.offsetLeft - w.offsetLeft;
  }
  function seg(act, value, options) {
    return '<div class="seg" role="group">' + Object.keys(options).map(function (k) {
      return '<button type="button" data-act="' + act + '" data-v="' + k + '" aria-pressed="' + (String(value) === k) + '">' + options[k] + '</button>';
    }).join('') + '</div>';
  }
  function favBtn(r, big) {
    var on = isFav(r.id);
    return '<button type="button" class="' + (big ? 'savebtn' : 'heart') + '" data-act="fav" data-id="' + esc(r.id) + '" aria-pressed="' + on + '" aria-label="' +
      (on ? 'Remove ' + esc(r.name) + ' from' : 'Save ' + esc(r.name) + ' to') + ' My rinks">' + HEART + (big ? '<span>' + (on ? 'Saved' : 'Save rink') + '</span>' : '') + '</button>';
  }
  // Every heart for a rink on screen, in lists, pop-ups and the profile, shows the same thing.
  function syncFav(id) {
    var on = isFav(id), r = rinks[id];
    document.querySelectorAll('[data-act="fav"]').forEach(function (b) {
      if (b.dataset.id !== id) return;
      b.setAttribute('aria-pressed', String(on));
      if (r) b.setAttribute('aria-label', (on ? 'Remove ' + r.name + ' from' : 'Save ' + r.name + ' to') + ' My rinks');
      var sp = b.querySelector('span'); if (sp) sp.textContent = on ? 'Saved' : 'Save rink';
    });
  }
  // "kids", "kids and youth" or "kids, youth and adults"
  function andList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function prefLine() {
    var k = F.kinds.map(function (x) { return KIND[x]; }), g = F.ages.map(function (x) { return AGES[x].short.toLowerCase(); });
    return '<p class="prefline">Showing ' + esc((k.length ? andList(k) : 'all activities') + ' for ' + (g.length ? andList(g) : 'all ages')) +
      '. <button type="button" class="linkbtn" data-act="hub" data-v="prefs">Change</button></p>';
  }
  // The data notice and licence line live at the bottom of the profile panel (the owner asked to take them off the screens).
  // A screen only shows a warning when the schedules are out of date.
  function footer() {
    var when = generated ? new Date(generated) : null;
    if (when && (Date.now() - when.getTime()) > 3 * 86400000) {
      return '<div class="foot"><p class="warn">Schedules were last updated ' + when.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) + '. Some times may have changed.</p></div>';
    }
    return '';
  }
  // ---------- City closures and notices ----------
  // data/closures.json is copied from the City's "Ice Rink Closures & Service Alerts" page every half hour
  // by the publish workflow (scripts/build_closures.py), because the City's site can't be read from here directly.
  var closures = { by: {}, list: [], at: null, page: STATUS_URL };
  function setClosures(j) {
    if (!j || !j.closures) return;
    var by = {}, list = j.closures.filter(function (c) { return rinks[c.id]; });
    list.forEach(function (c) { (by[c.id] = by[c.id] || []).push(c); });
    closures = { by: by, list: list, at: j.generated || null, page: j.page || STATUS_URL };
    // A copy more than two days old is no use: say so rather than show old closures.
    if (closures.at && Date.now() - new Date(closures.at).getTime() > 2 * 86400000) closures = { by: {}, list: [], at: null, page: closures.page, stale: true };
  }
  function staleClosures() {
    return closures.stale ? '<p class="muted small clnone">Rink closures couldn\u2019t be checked lately. See the <a href="' + esc(closures.page) + '" target="_blank" rel="noopener">City\u2019s closures page</a>.</p>' : '';
  }
  function getClosures() {
    return getJSON('data/closures.json')
      .catch(function () { return null; });
  }
  function closuresAt(id) { return closures.by[id] || []; }
  function closedAt(id) { return closuresAt(id).filter(function (c) { return c.closed; }); }
  // "Closed" for a rink with one kind of ice; "Outdoor rink closed" where the notice is about one part of the place.
  function closedWords(r, c) { return r.type === 'both' || c.part === 'Skating trail' ? c.part + ' closed' : 'Closed'; }
  function postedWords(c) {
    if (!c.posted) return '';
    var d = new Date(c.posted.slice(0, 10) + 'T12:00:00Z');
    return 'Posted ' + d.toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  }
  function checkedWords() {
    if (!closures.at) return '';
    var w = new Date(closures.at), old = Date.now() - w.getTime() > 6 * 3600000;
    return (old ? 'Last checked ' : 'Checked ') + w.toLocaleString('en-CA', old ? { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit' });
  }
  function clItem(c, showRink) {
    var r = rinks[c.id], what = [c.reason, c.note].filter(Boolean).join('. ').replace(/\.\./g, '.');
    return '<li class="cl"><span class="badge ' + (c.closed ? 'bad">' + esc(closedWords(r, c)) : 'wn">' + 'Notice') + '</span> ' +
      (showRink ? '<a href="#rink-' + encodeURIComponent(c.id) + '"><b>' + esc(r.name) + '</b></a>' + (!c.closed && (r.type === 'both' || c.part === 'Skating trail') ? ' <span class="muted">(' + esc(c.part.toLowerCase()) + ')</span>' : '')
        : '<b>' + esc(c.part) + '</b>') +
      (what ? '<span class="clw">' + esc(what) + '</span>' : '') + (c.posted ? '<span class="clp muted">' + postedWords(c) + '</span>' : '') + '</li>';
  }
  function clSource() {
    return '<p class="muted small clsrc">From the <a href="' + esc(closures.page) + '" target="_blank" rel="noopener">City\u2019s closures page</a>' +
      (closures.at ? ' \u00b7 ' + checkedWords() : '') + '</p>';
  }
  // A rink's own page: its notices, or a line saying there are none.
  function rinkClosures(id) {
    if (!closures.at) return staleClosures();
    var list = closuresAt(id);
    if (!list.length) return '<p class="muted small clnone">No City closures or notices for this rink. ' + checkedWords().replace(/\.$/, '') + '.</p>';
    return '<div class="closures' + (closedAt(id).length ? ' isclosed' : '') + '"><h3>City notices</h3><ul class="cls">' +
      list.map(function (c) { return clItem(c, false); }).join('') + '</ul>' + clSource() + '</div>';
  }
  // Home: closures and notices show on each session card, not as a banner. Only say so when they couldn't be checked.
  function homeClosures() {
    return favs.length && !closures.at ? staleClosures() : '';
  }
  function clBadge(r) {
    var c = closedAt(r.id);
    if (c.length) return ' <span class="badge bad">' + esc(closedWords(r, c[0])) + '</span>';
    return closuresAt(r.id).length ? ' <span class="badge wn">City notice</span>' : '';
  }

  // ---------- Home: a greeting, the week, and what's on at your rinks ----------
  var homeNamed = false;
  function greeting() {
    var h = Math.floor(now().min / 60);
    return h >= 5 && h < 12 ? 'Good morning' : (h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening');
  }
  function helloName() {
    if (user && me && me.username && !isGuest()) return me.username;
    return '';
  }
  // There is no name to type in (the owner removed it): a person's name is their username once they sign in.
  function shownName() {
    if (user && me && me.username) return me.username;
    return 'You';
  }
  // Home shows "My rinks" (saved rinks) or "All rinks" (every drop-in session in the city, with search and filters).
  var HV = store.get('rr:homeview', null);
  function homeView() { return HV === 'mine' || HV === 'all' ? HV : (favs.length ? 'mine' : 'all'); }
  function renderHome() {
    var t = now();
    if (!homeDay || homeDay < t.date) homeDay = t.date;
    var day = homeDay, label = dayLabel(day, t.date), name = helloName(), hv = homeView();
    var h = '<div class="hello"><p class="hdate">' + esc(longDate(t.date)) + '</p><h1>' + greeting() + (name ? ', ' + esc(name) : '') + '</h1></div>' +
      '<div class="hvbar">' + seg('hview', hv, { mine: 'My rinks', all: 'All rinks' }) + '</div>';
    var marks = {};
    if (hv === 'mine') favs.forEach(function (id) { (byRink[id] || []).forEach(function (s) { if (kindOk(s)) marks[s.d] = 1; }); });
    h += weekStrip(day, t.date, 'homeday', marks);
    if (hv === 'all') {
      h += '<div class="sticky"><input type="search" id="q" placeholder="Search activities or rinks" aria-label="Search activities or rinks" value="' + esc(F.q) + '" autocomplete="off">' + xChips() + '</div>' + ageChips() +
        '<div class="row2 xtools">' + seg('setting', F.setting, { any: 'All', outdoor: 'Outdoor', indoor: 'Indoor' }) +
        seg('sort', F.sort, { soon: 'Soonest', close: 'Near me' }) + '</div>' +
        (locMsg ? '<p class="muted small" role="status">' + esc(locMsg) + '</p>' : '') +
        '<div id="results"></div>';
      view.innerHTML = h + footer();
      showSelectedDay();
      renderResults();
      loadLive();
      return;
    }
    h += homeClosures();
    if (!favs.length) {
      h += '<div class="panel pick"><h3>Pick your rinks</h3><p class="muted">Save the rinks you skate at and their times show up here, like a schedule made for you.</p>' +
        '<div class="btnrow"><button type="button" class="btn pri" data-act="hub" data-v="rinks">Choose my rinks</button><button type="button" class="btn" data-act="hview" data-v="all">See every rink\u2019s times</button></div></div>';
    } else {
      var list = (byDate[day] || []).filter(function (s) { return isFav(s.r.id) && kindOk(s); });
      var past = list.filter(function (s) { return state(s, t) === 'past'; });
      var rest = list.filter(function (s) { return state(s, t) !== 'past'; });
      h += '<h2>' + label + ' at your rinks</h2>' + prefLine();
      if (rest.length) h += timeline(rest, t, { ask: true });
      else h += '<p class="empty-line">' + (past.length ? 'Nothing more today at your rinks.' : 'Nothing at your rinks ' + (day === t.date ? 'today' : 'this day') + '.') + '</p>';
      if (past.length) h += '<details class="more"><summary>Earlier today (' + past.length + ')</summary>' + timeline(past, t) + '</details>';
    }
    var nd = addDays(day, 1);
    if (favs.length && nd <= addDays(t.date, 13)) {
      h += '<button type="button" class="nextday" data-act="homeday" data-d="' + nd + '"><span><small>That\u2019s everything ' + (day === t.date ? 'today' : 'for ' + label) + '</small>' +
        '<b>See ' + (nd === addDays(t.date, 1) ? 'tomorrow' : weekdayName(nd)) + '</b></span><span class="chev" aria-hidden="true">\u203a</span></button>';
    }
    view.innerHTML = h + footer();
    showSelectedDay();
    loadLive();
  }

  // ---------- Home, "All rinks": every drop-in session in the city on the chosen day ----------
  function xChips() {
    return '<div class="chips xchips" role="group" aria-label="Activity"><button type="button" class="chip" data-act="xkind" data-v="" aria-pressed="' + !F.kinds.length + '">All</button>' +
      Object.keys(KIND).map(function (k) {
        return '<button type="button" class="chip" data-act="xkind" data-v="' + k + '" aria-pressed="' + (F.kinds.indexOf(k) !== -1) + '">' + KSHORT[k] + '</button>';
      }).join('') + '</div>';
  }
  function ageChips() {
    return '<div class="chips xchips" role="group" aria-label="Ages"><button type="button" class="chip" data-act="xage" data-v="" aria-pressed="' + !F.ages.length + '">Any age</button>' +
      Object.keys(AGES).map(function (g) {
        return '<button type="button" class="chip" data-act="xage" data-v="' + g + '" aria-label="' + AGES[g].name + '" aria-pressed="' + (F.ages.indexOf(g) !== -1) + '">' + AGES[g].short + '</button>';
      }).join('') + '</div>';
  }
  function renderResults() {
    var t = now(), el = document.getElementById('results');
    if (!el) return;
    var day = homeDay || t.date, q = F.q.trim().toLowerCase();
    var on = byDate[day] || [], left = on.filter(function (s) { return state(s, t) !== 'past'; });
    var list = left.filter(function (s) {
      return kindOk(s) && settingOk(s.r, F.setting) && textOk(s, q);
    });
    if (F.sort === 'close' && loc) list = list.slice().sort(function (a, b) { return (distOf(a.r) || 999) - (distOf(b.r) || 999) || a.sm - b.sm; });
    var shown = list.slice(0, exLimit);
    var h = '<h2 class="xh">' + (day === t.date ? 'Still to come today' : esc(longDate(day))) + ' <small>' + list.length + '</small></h2>' +
      (F.sort === 'close' && !loc ? '<p class="muted small">Turn on your location to sort by distance.</p>' : '') +
      (shown.length ? timeline(shown, t) : '<p class="empty-line">' + (!on.length ? 'No drop-in sessions on this day.' : !left.length ? 'No more drop-in sessions today.' : 'Nothing matches. Try another day, activity or age.') + '</p>') +
      (list.length > shown.length ? '<div class="btnrow"><button type="button" class="btn" data-act="more">Show more (' + (list.length - shown.length) + ' left)</button></div>' : '');
    el.innerHTML = h;
  }

  // ---------- Community: events and the latest reports ----------
  // Events are posted by admins (supabase/06_community.sql) and shown to everyone, signed in or not.
  // The last copy is kept on the phone. Latest reports show where reports do (devices that opened #signin).
  var events = store.get('rr:events', []), evAt = 0, evDraft = null;
  function evEnd(ev) { return ev.ends_at ? new Date(ev.ends_at).getTime() : new Date(ev.starts_at).getTime() + 3 * 3600000; }
  function upcomingEvents() {
    var n = Date.now();
    return (events || []).filter(function (ev) { return evEnd(ev) > n; })
      .sort(function (a, b) { return new Date(a.starts_at) - new Date(b.starts_at); });
  }
  function loadEvents(force) {
    if (!SB_URL || !SB_KEY || (!force && Date.now() - evAt < 300000)) return;
    evAt = Date.now();
    fetch(SB_URL + '/rest/v1/events?select=id,title,rink_id,place,starts_at,ends_at,details,link&order=starts_at.asc&limit=100',
      { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } })
      .then(function (res) { if (!res.ok) throw new Error(res.status); return res.json(); })
      .then(function (rows) {
        if (JSON.stringify(rows) === JSON.stringify(events)) return;
        events = rows; store.set('rr:events', rows);
        drawEvents();
      }, function () { evAt = Date.now() - 240000; });
  }
  // Skating events from the City's Festivals & Events Calendar. data/city_events.json is copied from the City
  // every half hour by the publish workflow (scripts/build_city_events.py); each event lists its upcoming dates.
  var cityEv = { list: [], page: 'https://www.toronto.ca/explore-enjoy/festivals-events/festivals-events-calendar/', at: 0 }, cityAll = false;
  function loadCityEvents(force) {
    if (!force && Date.now() - cityEv.at < 300000) return;
    cityEv.at = Date.now();
    getJSON('data/city_events.json')
      .then(function (j) {
        // A copy more than three days old is no use.
        var list = j && j.events && !(j.generated && Date.now() - new Date(j.generated).getTime() > 3 * 86400000) ? j.events : [];
        if (j && j.page) cityEv.page = j.page;
        if (JSON.stringify(list) === JSON.stringify(cityEv.list)) return;
        cityEv.list = list;
        drawEvents();
      }, function () { cityEv.at = Date.now() - 240000; });
  }
  // Each City event as a card: its next date that hasn't ended, and how many more dates follow.
  function upcomingCity() {
    var n = Date.now(), out = [];
    (cityEv.list || []).forEach(function (ev) {
      var left = (ev.dates || []).filter(function (d) { return evEnd({ starts_at: d[0], ends_at: d[1] }) > n; });
      if (!left.length) return;
      out.push({ id: ev.id, city: true, title: ev.title, rink_id: ev.rink_id, place: ev.place, details: ev.details, link: ev.link, free: ev.free,
        starts_at: left[0][0], ends_at: left[0][1], more: left.length - 1, last: left[left.length - 1][0] });
    });
    return out.sort(function (a, b) { return new Date(a.starts_at) - new Date(b.starts_at); });
  }
  // "Sat, Dec 20 · 6:00 PM to 8:00 PM"
  function evWhen(ev) {
    var a = torTime(ev.starts_at), w = a.day + ', ' + a.mon + ' \u00b7 ' + a.time;
    if (ev.ends_at) { var b = torTime(ev.ends_at); w += ' to ' + (b.date === a.date ? b.time : b.day + ', ' + b.mon + ' ' + b.time); }
    return w;
  }
  function evCard(ev, admin) {
    var a = torTime(ev.starts_at), r = ev.rink_id && rinks[ev.rink_id], n = Date.now();
    var on = new Date(ev.starts_at).getTime() <= n && evEnd(ev) > n;
    return '<div class="evc"><div class="evd" aria-hidden="true"><small>' + esc(a.md.split(' ')[0]) + '</small><b>' + esc(a.md.split(' ')[1]) + '</b></div><div class="evb">' +
      '<b class="evt">' + esc(ev.title) + '</b>' +
      (ev.city ? '<span class="evtags"><span class="badge city">From the City</span>' + (ev.free ? ' <span class="badge soon">Free</span>' : '') + '</span>' : '') +
      '<span class="evw">' + (on ? '<span class="badge on">On now</span> ' : '') + esc(evWhen(ev)) + '</span>' +
      (ev.more ? '<span class="evw">+ ' + ev.more + (ev.more === 1 ? ' more date' : ' more dates') + ', until ' + esc(torTime(ev.last).mon) + '</span>' : '') +
      (r ? '<a class="evp" href="#rink-' + encodeURIComponent(r.id) + '">' + esc(r.name) + '</a>' : (ev.place ? '<span class="evw">' + esc(ev.place) + '</span>' : '')) +
      (ev.details ? '<p class="evx" dir="auto">' + esc(ev.details) + '</p>' : '') +
      ((ev.link || admin) ? '<div class="evact">' + (ev.link ? '<a href="' + esc(ev.link) + '" target="_blank" rel="noopener">More info</a>' : '') +
        (admin && !ev.city ? '<button type="button" class="linkbtn" data-act="evedit" data-id="' + ev.id + '">Edit</button>' : '') + '</div>' : '') +
      '</div></div>';
  }
  function eventsHtml() {
    var list = upcomingEvents(), city = upcomingCity(), admin = !!(me && me.admin && sb), CITY_FIRST = 5;
    var h = list.length ? list.map(function (ev) { return evCard(ev, admin); }).join('')
      : (city.length ? '' : '<p class="empty-line">No events coming up. Rink parties, skating lessons and city skating events will show here.</p>');
    if (city.length) {
      var shown = cityAll ? city : city.slice(0, CITY_FIRST);
      h += '<h3 class="evsub">From the City of Toronto</h3>' + shown.map(function (ev) { return evCard(ev, false); }).join('') +
        (city.length > shown.length ? '<div class="btnrow"><button type="button" class="btn" data-act="cityall">Show all ' + city.length + ' City events</button></div>' : '') +
        '<p class="muted small clsrc">Skating events from the <a href="' + esc(cityEv.page) + '" target="_blank" rel="noopener">City\u2019s Festivals &amp; Events Calendar</a></p>';
    }
    return h;
  }
  function drawEvents() { var el = document.getElementById('cevents'); if (el) el.innerHTML = eventsHtml(); }
  function latestHtml() {
    if (!live.at) return '<p class="muted small">Loading\u2026</p>';
    var all = [];
    Object.keys(live.by).forEach(function (id) { all = all.concat(live.by[id]); });
    all.sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
    if (!all.length) return '<p class="empty-line">No reports in the last day. At a rink? Tap one of its sessions to send one.</p>';
    return all.slice(0, 10).map(function (x) {
      var p = x.players || {}, r = rinks[x.rink_id];
      return '<div class="rcard repc"><div class="repav">' + Avatar.svg(p.avatar) + '</div><div class="repbody">' +
        (r ? '<a class="rn sm" href="#rink-' + encodeURIComponent(r.id) + '">' + esc(r.name) + '</a>' : '') +
        '<div class="rcmeta">' + whoName(p) + ' \u00b7 ' + ago(x.created_at) + '</div>' +
        tagChips(x) + noteP(x.note) + '</div></div>';
    }).join('');
  }
  function drawLatest() { var el = document.getElementById('creps'); if (el) el.innerHTML = latestHtml(); }
  function renderCommunity() {
    var tester = !!(signinOn && SB_URL);
    var h = '<div class="exhead"><h1>Community</h1></div>' +
      '<h2 class="xh">Events</h2><div id="cevents">' + eventsHtml() + '</div>';
    if (tester) {
      h += '<h2 class="xh">Latest reports</h2><div id="creps">' + latestHtml() + '</div>';
    }
    view.innerHTML = h + footer();
    loadEvents(); loadCityEvents();
    if (tester) loadLive();
  }
  // Admins add, change and remove events from a sheet.
  function torHM(iso) {
    return new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  }
  function openEventForm(id) {
    if (!(me && me.admin && sb)) return;
    var ev = id ? (events || []).filter(function (x) { return String(x.id) === String(id); })[0] : null;
    evDraft = ev ? { id: ev.id, title: ev.title, rink: ev.rink_id || '', place: ev.place || '', date: torTime(ev.starts_at).date, start: torHM(ev.starts_at),
      end: ev.ends_at ? torHM(ev.ends_at) : '', details: ev.details || '', link: ev.link || '' }
      : { id: null, title: '', rink: '', place: '', date: now().date, start: '18:00', end: '', details: '', link: '' };
    evDraft.busy = false; evDraft.err = ''; evDraft.sure = false;
    document.getElementById('sheet-body').innerHTML = '<div id="evform"></div>';
    showSheet();
    drawEventForm();
  }
  function drawEventForm() {
    var el = document.getElementById('evform'), d = evDraft;
    if (!el || !d) return;
    var opts = '<option value="">Not at one rink</option>' + rinkList.map(function (r) {
      return '<option value="' + esc(r.id) + '"' + (r.id === d.rink ? ' selected' : '') + '>' + esc(r.name) + '</option>';
    }).join('');
    el.innerHTML = '<h2 id="sheet-title" style="margin:0 0 12px">' + (d.id ? 'Edit event' : 'Add an event') + '</h2>' + warn(d.err) +
      '<label class="flabel" for="evtitle">What\u2019s happening</label><input type="text" id="evtitle" maxlength="80" value="' + esc(d.title) + '" placeholder="Family skate party">' +
      '<label class="flabel" for="evrink">Rink</label><select id="evrink">' + opts + '</select>' +
      '<label class="flabel" for="evplace">Place <small>If it isn\u2019t at one rink</small></label><input type="text" id="evplace" maxlength="80" value="' + esc(d.place) + '" placeholder="Nathan Phillips Square">' +
      '<div class="evtimes"><div><label class="flabel" for="evdate">Day</label><input type="date" id="evdate" value="' + esc(d.date) + '"></div>' +
      '<div><label class="flabel" for="evstart">Starts</label><input type="time" id="evstart" value="' + esc(d.start) + '"></div>' +
      '<div><label class="flabel" for="evend">Ends <small>Optional</small></label><input type="time" id="evend" value="' + esc(d.end) + '"></div></div>' +
      '<label class="flabel" for="evdetails">Details <small>Optional</small></label><textarea id="evdetails" maxlength="500" placeholder="Free hot chocolate, music and skate games.">' + esc(d.details) + '</textarea>' +
      '<label class="flabel" for="evlink">Link <small>Optional, starts with https://</small></label><input type="url" id="evlink" maxlength="300" value="' + esc(d.link) + '" placeholder="https://">' +
      '<div class="btnrow"><button type="button" class="btn pri" data-act="evsave"' + (d.busy ? ' disabled' : '') + '>' + (d.busy ? 'Saving\u2026' : (d.id ? 'Save' : 'Post event')) + '</button>' +
      '<button type="button" class="btn" data-act="closesheet">Cancel</button></div>' +
      (d.id ? '<p style="margin:14px 0 0"><button type="button" class="linkbtn mutedbtn" data-act="evdel"' + (d.busy ? ' disabled' : '') + '>' + (d.sure ? 'Tap again to delete this event' : 'Delete event') + '</button></p>' : '');
  }
  function readEventForm() {
    var g = function (id) { var x = document.getElementById(id); return x ? x.value : ''; };
    Object.assign(evDraft, { title: g('evtitle'), rink: g('evrink'), place: g('evplace'), date: g('evdate'), start: g('evstart'), end: g('evend'), details: g('evdetails'), link: g('evlink') });
  }
  function saveEvent() {
    var d = evDraft;
    if (!d || d.busy) return;
    readEventForm();
    var err = d.title.trim().length < 3 ? 'Give the event a name.' : (!d.date || !d.start) ? 'Pick the day and start time.'
      : (d.end && d.end <= d.start) ? 'The end time needs to be after the start.' : (d.link.trim() && !/^https:\/\/\S+$/.test(d.link.trim())) ? 'Links need to start with https://' : '';
    if (err) { d.err = err; drawEventForm(); return; }
    d.busy = true; d.err = ''; drawEventForm();
    sb.rpc('save_event', { p_id: d.id, p_title: d.title.trim(), p_rink: d.rink || null, p_place: d.place.trim() || null, p_day: d.date, p_start: d.start,
      p_end: d.end || null, p_details: d.details.trim() || null, p_link: d.link.trim() || null }).then(function (res) {
      if (res.error) throw res.error;
      closeSheet(); loadEvents(true);
    }).catch(function (e) { d.busy = false; d.err = errText(e); drawEventForm(); });
  }
  function deleteEvent() {
    var d = evDraft;
    if (!d || !d.id || d.busy) return;
    readEventForm();
    if (!d.sure) { d.sure = true; drawEventForm(); return; }
    d.busy = true; drawEventForm();
    sb.rpc('delete_event', { p_id: d.id }).then(function (res) {
      if (res.error) throw res.error;
      closeSheet(); loadEvents(true);
    }).catch(function (e) { d.busy = false; d.sure = false; d.err = errText(e); drawEventForm(); });
  }

  // ---------- Rinks: every rink, with live reports and star ratings, as a list or on the map ----------
  var RSHOW = { all: 'All', saved: '\u2665 Saved', outdoor: 'Outdoor', indoor: 'Indoor' };
  function rinksHead(v) { return '<div class="exhead"><h1>Rinks</h1>' + seg('rview', v, { list: 'List', map: 'Map' }) + '</div>'; }
  function renderRinks() {
    var tester = !!(signinOn && SB_URL);
    var h = rinksHead('list') +
      '<div class="sticky"><input type="search" id="rq" placeholder="Search rinks or areas" aria-label="Search rinks or areas" value="' + esc(RF.q) + '" autocomplete="off">' +
      '<div class="chips xchips rshow" role="group" aria-label="Show">' + Object.keys(RSHOW).map(function (k) {
        return '<button type="button" class="chip" data-act="rshow" data-v="' + k + '" aria-pressed="' + (RF.show === k) + '">' + RSHOW[k] + '</button>';
      }).join('') + '<button type="button" class="chip" data-act="rnear" aria-pressed="' + (RF.near && !!loc) + '">Near me</button></div></div>' +
      (RF.near && locMsg ? '<p class="muted small" role="status">' + esc(locMsg) + '</p>' : '') +
      '<div id="rlist"></div>';
    view.innerHTML = h + footer();
    drawRinkList();
    if (tester) loadStats();
  }
  function drawRinkList() {
    var el = document.getElementById('rlist');
    if (!el) return;
    var t = now(), q = RF.q.trim().toLowerCase();
    var list = rinkList.filter(function (r) {
      return (!q || (r.name + ' ' + (r.address || '') + ' ' + (r.district || '')).toLowerCase().indexOf(q) !== -1) &&
        (RF.show === 'all' || (RF.show === 'saved' ? isFav(r.id) : settingOk(r, RF.show)));
    });
    // Near me: closest first. Otherwise saved rinks first, then A to Z.
    list = list.slice().sort(function (a, b) {
      if (RF.near && loc) return (distOf(a) || 999) - (distOf(b) || 999);
      return (isFav(b.id) - isFav(a.id)) || a.name.localeCompare(b.name);
    });
    var h = '<p class="rlsum">' + list.length + (list.length === 1 ? ' rink' : ' rinks') + '</p>';
    if (!list.length) {
      h += '<p class="empty-line">' + (RF.show === 'saved' && !q ? 'You haven\u2019t saved any rinks yet. Tap the heart on a rink to save it.' : 'No rinks match. Try another search.') + '</p>';
    }
    var shown = list.slice(0, rkLimit);
    h += shown.map(function (r) { return rinkCard(r, t); }).join('');
    if (list.length > shown.length) h += '<div class="btnrow"><button type="button" class="btn" data-act="rkmore">Show more (' + (list.length - shown.length) + ' left)</button></div>';
    el.innerHTML = h;
  }
  function rinkCard(r, t) {
    var d = distOf(r), sub = [TYPE[r.type] || 'Rink'], S = rinkStatus(r, t), n = S.n;
    if (r.district) sub.push(r.district);
    if (d != null) sub.push(fmtKm(d));
    var next = !n ? '<span class="muted">No upcoming sessions' + (picked() ? ' that fit your picks' : '') + '</span>'
      : (S.st === 'on' ? '<span class="badge on">On now</span> ' + esc(cleanName(n.a.name)) + ' until ' + fmtTime(n.e)
        : 'Next: ' + esc(cleanName(n.a.name)) + ', ' + esc(n.d === t.date ? 'today' : dayLabel(n.d, t.date)) + ' at ' + fmtTime(n.s));
    var h = '<div class="rcard"><div class="rctop"><div><a class="rn" href="#rink-' + encodeURIComponent(r.id) + '">' + esc(r.name) + '</a>' +
      '<span class="sr">' + esc(sub.join(' \u00b7 ')) + clBadge(r) + '</span>' + rateLine(r.id) + '<span class="rcnext">' + next + '</span></div>' + favBtn(r) + '</div>';
    return h + '</div>';
  }

  // ---------- Profile: one place for saved rinks, who's skating, settings and help ----------
  var hubView = 'main', hubQ = '', hubMsg = '', hubNote = '', hubFrom = 'home', fbDraft = '', fbView = '', fbBusy = false, fbSent = '', inbox = null;
  function hubOpen() { return !!(sheet.open && document.getElementById('hub')); }
  function openHub(v) {
    if (!sheet.open) { hubFrom = curHash().slice(0, 60); hubEntry = v || 'main'; }
    hubView = v || 'main'; hubMsg = ''; hubNote = '';
    document.getElementById('sheet-body').innerHTML = '<div id="hub"></div>';
    if (!sheet.open) { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
    drawHub(); sheet.scrollTop = 0;
  }
  function drawHub() {
    var el = document.getElementById('hub');
    if (!el) return;
    var v = hubView;
    if (v === 'main') hubEntry = 'main';
    el.innerHTML = v === 'rinks' ? hubRinks() : (v === 'prefs' || v === 'new') ? hubPrefs(v === 'new') :
      (v === 'idea' || v === 'problem') ? hubFeedback(v) : v === 'support' ? hubSupport() : v === 'legal' ? hubLegal() : v === 'blocks' ? hubBlocks() : v === 'inbox' ? hubInbox() : v === 'remind' && NATIVE ? hubRemind() : v === 'alerts' ? hubAlerts() : hubMain();
  }
  var HUBBACK = '<button type="button" class="hback" data-act="hub" data-v="main">\u2039 Profile</button>';
  // Someone who came straight to a page from Home ("Change", "Choose my rinks") goes back to Home from it, not to the profile.
  // Seeing the main profile page makes the profile the way back again.
  var hubEntry = 'main';
  function hubBack() { return hubEntry === 'main' ? HUBBACK : ''; }
  function initial(name) { return esc((Array.from(name || '?')[0] || '?').toUpperCase()); }
  function mrow(act, v, ico, title, sub) {
    return '<button type="button" class="mrow" data-act="' + act + '"' + (v ? ' data-v="' + v + '"' : '') + '><span class="mi">' + ico + '</span>' +
      '<span class="mt"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><span class="chev" aria-hidden="true">\u203a</span></button>';
  }
  function hubMain() {
    var p = profile(), signed = !!(user && me && !isGuest()), guest = isGuest();
    var h = '<div class="hubtop">' +
      (signed ? '<span class="hubav">' + Avatar.svg(me.avatar, { label: 'Your avatar' }) + '</span>' : '<span class="hubav init" aria-hidden="true">' + initial(shownName()) + '</span>') +
      '<div class="hubname"><h2 id="sheet-title">' + esc(shownName()) + '</h2>' +
      '<p class="muted small">' + (signed ? ibs(me.icebucks) + ' icebucks' : guest ? 'Guest' + (me && me.username ? ' \u00b7 shows as ' + esc(me.username) : '') : (user ? 'Signed in' : 'Saved on this phone')) + '</p></div></div>' +
      warn(hubMsg) + warn(user && !/^Loading/.test(acctMsg) ? acctMsg : '') + (hubNote ? '<p class="note" role="status">' + esc(hubNote) + '</p>' : '');
    // One profile per phone (the owner removed the Who\u2019s skating list and + Add someone). Phones that already had
    // several keep them stored, on the one that was in use.
    var kinds = F.kinds.map(function (k) { return KSHORT[k]; });
    h += '<div class="menu">' +
      mrow('hub', 'rinks', HEART, 'My rinks', favs.length ? favs.length + ' saved' : 'None saved yet') +
      alertRow() +
      mrow('hub', 'prefs', ICON.person, 'My skater', (signed ? 'Your look \u00b7 ' : '') + (kinds.length ? kinds.join(', ') : 'All activities') + ' \u00b7 ' + (F.ages.length ? F.ages.map(function (g) { return AGES[g].short; }).join(', ') : 'All ages')) +
      (signinOn && SB_URL ? remindRow() : '') +
      (signinOn && !user ? mrow('account', '', ICON.person, 'Sign in', 'Earn icebucks, build an avatar and send rink reports, or continue as a guest') : '') +
      (signinOn && guest ? mrow('account', '', ICON.person, 'Sign in or create an account', 'Sign in to earn icebucks, build an avatar and more') : '') +
      (user && blocks.length ? mrow('hub', 'blocks', ICON.block, 'Blocked people', blocks.length === 1 ? '1 person' : blocks.length + ' people') : '') +
      (me && me.admin ? mrow('review', '', ICON.check, 'Review reports and reviews', 'Photos, flagged reports and flagged reviews') + mrow('hub', 'inbox', ICON.inbox, 'Feedback inbox', 'Messages sent from the app') : '') +
      '</div><div class="menu">' + mrow('hub', 'support', ICON.chat, 'Support', 'Share the app, send feedback, report a problem') +
      mrow('hub', 'legal', ICON.doc, 'Legal', 'Terms, privacy policy and data credits') +
      '</div><p class="muted small hubfoot">' + (signed && user.email ? 'Signed in as <b>' + esc(user.email) + '</b>. ' : '') +
      'Your profiles and saved rinks are kept on this phone' + (signed ? ' and in your account' : '') + '.</p>';
    // Last on the page, at the owner's request. Guests leave through "Sign in or create an account" above.
    if (user && sb) {
      h += (guest ? '' : '<div class="btnrow"><button type="button" class="btn" data-act="signout">Sign out</button><button type="button" class="btn" data-act="closesheet">Close</button></div>') +
        '<p class="small hubdel"><button type="button" class="linkbtn" data-act="pview" data-v="delete">Delete my ' + (guest ? 'guest ' : '') + 'account</button></p>';
    }
    // The copyright line closes the page for everyone (the owner asked for it, in this company's name).
    return h + '<p class="muted small hubcopy">Skate Scout \u00b7 \u00a9 2026 Gapp Works Inc</p>';
  }
  function pickRow(r) {
    var d = distOf(r), meta = [TYPE[r.type] || 'Rink'];
    if (d != null) meta.push(fmtKm(d));
    if (r.district) meta.push(r.district);
    return '<div class="rrow"><div><a class="rn" href="#rink-' + encodeURIComponent(r.id) + '" data-act="closesheet">' + esc(r.name) + '</a>' +
      '<span class="sr">' + esc(meta.join(' \u00b7 ')) + '</span></div>' + favBtn(r) + '</div>';
  }
  function hubList() {
    var q = hubQ.trim().toLowerCase();
    var rs = rinkList.filter(function (r) { return !isFav(r.id) && (!q || (r.name + ' ' + (r.address || '') + ' ' + (r.district || '')).toLowerCase().indexOf(q) !== -1); });
    if (loc) rs = rs.slice().sort(function (a, b) { return (distOf(a) || 999) - (distOf(b) || 999); });
    return rs.length ? '<div class="list">' + rs.map(pickRow).join('') + '</div>' : '<p class="muted small">No rinks match.</p>';
  }
  function hubRinks() {
    var p = profile(), mine = favs.filter(function (id) { return rinks[id]; }).map(function (id) { return rinks[id]; });
    return hubBack() + '<h2 id="sheet-title">My rinks</h2>' +
      '<p class="muted small" style="margin:2px 0 12px">' + 'Sessions at these rinks show up on Home. Tap the heart to add or remove a rink.</p>' +
      (mine.length ? '<div class="list">' + mine.map(pickRow).join('') + '</div>' : '<p class="empty-line">No rinks saved yet. Add some below.</p>') +
      '<p class="hubh">Add rinks</p><div class="hubsearch"><input type="search" id="hubq" placeholder="Search by name or area" aria-label="Search rinks" value="' + esc(hubQ) + '" autocomplete="off">' +
      (loc ? '' : '<button type="button" class="btn small" data-act="hublocate">Near me</button>') + '</div>' +
      (locMsg ? '<p class="muted small" role="status">' + esc(locMsg) + '</p>' : '') +
      '<div id="hublist">' + hubList() + '</div>';
  }
  // "My skater": the avatar, username and icebucks (when signed in) sit on top of the name and activities form.
  function skaterCard() {
    if (!(user && me)) return '';
    if (isGuest()) return '<p class="muted small" style="margin:0 0 14px">You\u2019re using the app as a guest. <button type="button" class="linkbtn" data-act="account">Sign in</button> to earn icebucks, build an avatar and more.</p>';
    if (!me.username) return '<div class="btnrow" style="margin-bottom:8px"><button type="button" class="btn pri" data-act="account">Pick a username and build your avatar</button></div>';
    return '<div class="phead"><div class="pav">' + Avatar.svg(me.avatar, { label: 'Your avatar' }) + '</div><div>' +
      '<div class="uname">' + esc(me.username) + '</div><div class="bal">' + ibs(me.icebucks) + ' icebucks</div></div></div>' +
      '<div class="btnrow"><button type="button" class="btn pri" data-act="pview" data-v="avatar">Change my look</button>' +
      '<button type="button" class="btn" data-act="pview" data-v="name">Edit username</button>' +
      '<button type="button" class="btn" data-act="account">Icebucks</button></div>' +
      '<div style="height:14px"></div>';
  }
  function hubPrefs(isNew) {
    var p = isNew ? { name: '', age: null, kinds: [] } : profile();
    return hubBack() + '<h2 id="sheet-title">' + (isNew ? 'Add someone' : 'My skater') + '</h2>' +
      (isNew ? '<p class="muted small" style="margin:2px 0 12px">Each person gets their own saved rinks and activities, so a family can share one phone. Kept on this phone only.</p>' : skaterCard()) +
      '<form id="pform" data-new="' + (isNew ? 1 : 0) + '">' +
      '<span class="flabel">Activities to show</span><div class="chips" role="group" aria-label="Activities">' +
      Object.keys(KIND).map(function (k) {
        return '<button type="button" class="chip" data-act="pkind" data-v="' + k + '" aria-pressed="' + ((p.kinds || []).indexOf(k) !== -1) + '">' + KIND[k] + '</button>';
      }).join('') + '</div><p class="muted small" style="margin:4px 0 14px">Pick none to see everything.</p>' +
      '<span class="flabel">Ages to show</span><div class="chips" role="group" aria-label="Ages">' +
      Object.keys(AGES).map(function (g) {
        return '<button type="button" class="chip" data-act="pkind" data-g="1" data-v="' + g + '" aria-pressed="' + ((p.ages || []).indexOf(g) !== -1) + '">' + AGES[g].name + '</button>';
      }).join('') + '</div><p class="muted small" style="margin:4px 0 0">Sessions open to all ages always show. Pick none to see every age.</p>' +
      '<div class="btnrow"><button type="submit" class="btn pri">' + (isNew ? 'Add' : 'Save') + '</button><button type="button" class="btn" data-act="' + (hubEntry === 'main' ? 'hub' : 'closesheet') + '" data-v="main">Cancel</button></div></form>' +
      '';
  }
  function saveProfileForm(form) {
    var name = form.dataset.new === '1' ? 'Me' : profile().name;
    var age = null;
    function on(sel) { return Array.prototype.map.call(form.querySelectorAll('[data-act="pkind"]' + sel + '[aria-pressed="true"]'), function (b) { return b.dataset.v; }); }
    var kinds = on(':not([data-g])'), groups = on('[data-g]');
    if (form.dataset.new === '1') {
      var p = { id: 'p' + Date.now().toString(36), name: name, age: age, favs: [], kinds: kinds, ages: groups };
      profiles.push(p); useProfile(p.id);
    } else {
      profile().name = name; profile().age = age; F.kinds = kinds.slice(); F.ages = groups; saveFilters();
    }
    saveProfiles();
    if (hubEntry !== 'main') { var y = pageScroll(); closeSheet(); rerender(); scrollPage(y); return; } // the same day and place on Home
    homeDay = null; hubView = 'main'; drawHub(); sheet.scrollTop = 0; turnPage(true); rerender();
  }
  function deleteProfile() {
    var p = profile();
    if (profiles.length < 2 || !confirm('Remove ' + p.name + ' and their saved rinks from this phone?')) return;
    profiles = profiles.filter(function (x) { return x.id !== p.id; });
    useProfile(profiles[0].id); saveProfiles(); hubView = 'main'; drawHub(); rerender();
  }
  // Share, feedback and problem reports have their own page behind the "Support" row (the owner asked for a page, not a drop-down).
  var SUPPORT = 'support@gappworks.ca';
  function hubSupport() {
    return HUBBACK + '<h2 id="sheet-title">Support</h2>' + (hubNote ? '<p class="note" role="status">' + esc(hubNote) + '</p>' : '') +
      '<div class="menu">' +
      mrow('shareapp', '', ICON.share, 'Share the app', 'Send Skate Scout to a friend') +
      mrow('hub', 'idea', ICON.chat, 'Send feedback', 'Ideas, likes and wishes') +
      mrow('hub', 'problem', ICON.warn, 'Report a problem', 'Something wrong or not working') +
      '<a class="mrow" href="mailto:' + SUPPORT + '"><span class="mi">' + ICON.inbox + '</span><span class="mt"><b>Email us</b><small>' + SUPPORT + '</small></span><span class="chev" aria-hidden="true">\u203a</span></a></div>';
  }
  // Everything the app must show by law or by a licence, in one place (the owner asked for a Legal page).
  function hubLegal() {
    function row(file, ico, title, sub) {
      return '<a class="mrow" href="' + home() + file + '" target="_blank" rel="noopener"><span class="mi">' + ico + '</span>' +
        '<span class="mt"><b>' + title + '</b><small>' + sub + '</small></span><span class="chev" aria-hidden="true">\u203a</span></a>';
    }
    function link(url, text) { return '<a href="' + url + '" target="_blank" rel="noopener">' + text + '</a>'; }
    var when = generated ? new Date(generated).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    return HUBBACK + '<h2 id="sheet-title">Legal</h2><div class="menu">' +
      row('terms.html', ICON.doc, 'Terms of use', 'The rules for using the app and posting') +
      row('privacy.html', ICON.lock, 'Privacy policy', 'What we keep and how to delete it') +
      row('licences.html', ICON.code, 'Open-source licences', 'Software and fonts the app uses') + '</div>' +
      '<div class="legal"><h3>City of Toronto data</h3>' +
      '<p>Schedules, closures and City events come from the City of Toronto. Contains information licensed under the ' + link(LICENCE_URL, 'Open Government Licence \u2013 Toronto') + '.</p>' +
      '<p>Skate Scout is not affiliated with or endorsed by the City of Toronto. Times can change at short notice, so check the City\u2019s page for a rink before you go.' +
      (when ? ' Schedules last updated ' + when.replace(/\.$/, '') + '.' : '') + '</p>' +
      '<h3>Maps</h3><p>\u00a9 ' + link('https://www.openstreetmap.org/copyright', 'OpenStreetMap') + ' contributors, under the Open Database Licence. Satellite and Simple maps are powered by ' +
      link('https://www.esri.com', 'Esri') + ', with data from Esri, Maxar, Earthstar Geographics, HERE, Garmin and OpenStreetMap contributors.</p>' +
      '<h3>Weather</h3><p>' + link('https://open-meteo.com/', 'Weather data by Open-Meteo.com') + ', under ' + link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0') + '. We round the numbers and describe conditions in words.</p></div>';
  }
  function hubFeedback(kind) {
    var idea = kind === 'idea', back = HUBBACK.replace('"main"', '"support"').replace('Profile', 'Support');
    if (fbSent === kind) {
      return back + '<h2 id="sheet-title">Thanks!</h2><p>Your ' + (idea ? 'feedback was' : 'problem report was') + ' sent to the person who runs Skate Scout.</p>' +
        '<div class="btnrow"><button type="button" class="btn pri" data-act="hub" data-v="support">Done</button></div>';
    }
    return back + '<h2 id="sheet-title">' + (idea ? 'Send feedback' : 'Report a problem') + '</h2>' +
      '<p class="muted small" style="margin:2px 0 12px">' + (idea ? 'Ideas, things you like, things you wish it did. It goes straight to the person who runs Skate Scout.' :
        'What went wrong, and what were you doing? We also send which screen you were on and your type of phone, to help fix it.') + '</p>' + warn(hubMsg) +
      '<label class="flabel" for="fbtext">' + (idea ? 'Your feedback' : 'What happened?') + '</label>' +
      '<textarea id="fbtext" maxlength="1000" placeholder="' + (idea ? 'For example: I wish I could see\u2026' : 'For example: the map stays blank when I\u2026') + '">' + esc(fbDraft) + '</textarea>' +
      '<p class="muted small" style="margin:4px 0 0">Please leave out personal details like your address or phone number.</p>' +
      '<div class="btnrow"><button type="button" class="btn pri" data-act="fbsend" data-v="' + kind + '"' + (fbBusy ? ' disabled' : '') + '>' + (fbBusy ? 'Sending\u2026' : 'Send') + '</button>' +
      '<button type="button" class="btn" data-act="hub" data-v="support">Cancel</button></div>';
  }
  function sendFeedback(kind) {
    var box = document.getElementById('fbtext'), text = (box ? box.value : fbDraft).trim();
    fbDraft = box ? box.value : fbDraft;
    if (text.length < 3) { hubMsg = 'Write a few words first.'; drawHub(); return; }
    fbBusy = true; hubMsg = ''; drawHub();
    startAuth().then(function () {
      return sb.rpc('send_feedback', { p_kind: kind, p_message: text.slice(0, 1000), p_screen: hubFrom, p_device: (navigator.userAgent || '').slice(0, 200) });
    }).then(function (res) {
      if (res.error) throw res.error;
      fbBusy = false; fbDraft = ''; fbSent = kind; drawHub();
    }).catch(function (err) {
      var m = errText(err);
      fbBusy = false;
      hubMsg = /send_feedback|schema cache|could not find/i.test(m) ? 'Sending isn\u2019t switched on yet. Please try again later.' : m;
      drawHub();
    });
  }
  function hubInbox() {
    var h = HUBBACK + '<h2 id="sheet-title">Feedback inbox</h2>';
    if (!inbox) { loadInbox(); return h + '<p class="muted">Loading\u2026</p>'; }
    if (inbox.error) return h + warn(inbox.error);
    if (!inbox.length) return h + '<p>All caught up. No new messages.</p>';
    return h + inbox.map(function (f) {
      return '<div class="panel rvitem"><div class="repby"><span class="tag' + (f.kind === 'problem' ? ' wn' : '') + '">' + (f.kind === 'problem' ? 'Problem' : 'Feedback') + '</span> ' +
        '<span class="muted small">' + ago(f.created_at) + (f.username ? ' from ' + esc(f.username) : '') + (f.screen ? ', on ' + esc(screenName(f.screen)) : '') + '</span></div>' +
        noteP(f.message) + (f.device ? '<p class="muted small fbdev" title="' + esc(f.device) + '">' + esc(deviceName(f.device)) + '</p>' : '') +
        '<div class="btnrow"><button type="button" class="btn small" data-act="fbdone" data-id="' + f.id + '">Mark as done</button></div></div>';
    }).join('');
  }
  function screenName(s) {
    if (!s) return '';
    if (s.indexOf('rink-') === 0) { var r = rinks[decodeURIComponent(s.slice(5))]; return r ? r.name : 'a rink page'; }
    return { home: 'Home', rinks: 'Rinks', community: 'Community', map: 'the map' }[s] || s;
  }
  function deviceName(ua) {
    if (!ua) return '';
    var dev = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' :
      /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
    var app = /EdgA?\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /FxiOS|Firefox/.test(ua) ? 'Firefox' :
      /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
    return [dev, app].filter(Boolean).join(', ') || ua.slice(0, 60);
  }
  function loadInbox() {
    startAuth().then(function () { return sb.rpc('feedback_list'); }).then(function (res) {
      inbox = res.error ? { error: errText(res.error) } : (res.data || []);
      if (hubView === 'inbox') drawHub();
    }, function (err) { inbox = { error: errText(err) }; if (hubView === 'inbox') drawHub(); });
  }
  function feedbackDone(btn) {
    var id = +btn.dataset.id;
    btn.disabled = true;
    sb.rpc('feedback_done', { p_id: id }).then(function (res) {
      if (res.error) { btn.disabled = false; toast(res.error.message); return; }
      inbox = inbox.filter(function (f) { return f.id !== id; }); drawHub();
    });
  }
  function shareApp() {
    var data = { title: 'Skate Scout', text: 'Toronto drop-in skating and shinny times, all in one place.', url: home() };
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    var done = function (msg) { hubNote = msg; drawHub(); };
    if (navigator.clipboard) navigator.clipboard.writeText(data.url).then(function () { done('Link copied. Paste it in a message to share Skate Scout.'); }, function () { done(data.url); });
    else done(data.url);
  }

  // ---------- Rink page: schedule (with live reports on today's sessions) and, for people testing sign-in, reviews ----------
  function rinkTabs(id, tab) {
    var rc = revCache[id];
    var nRev = rc && !(partRevs(id) && stats && stats[id]) ? rc.list.filter(function (x) { return !x.hidden; }).length : (stats && stats[id] ? stats[id][0] : 0);
    var o = { sched: 'Schedule', reviews: 'Reviews' + (nRev ? ' <small>' + num(nRev) + '</small>' : '') };
    return '<div class="seg rtabs" role="group" aria-label="Rink sections" id="rtabs">' + Object.keys(o).map(function (k) {
      return '<button type="button" data-act="rinktab" data-id="' + esc(id) + '" data-v="' + k + '" aria-pressed="' + (tab === k) + '">' + o[k] + '</button>';
    }).join('') + '</div>';
  }
  // Keeps the counts on the section buttons and the star line in step when reports, reviews or ratings arrive.
  function refreshRinkBits(id) {
    var h = curHash();
    if (h.indexOf('rink-') !== 0 || decodeURIComponent(h.slice(5)) !== id) return;
    var t = document.getElementById('rtabs'); if (t) t.outerHTML = rinkTabs(id, rinkTab[id] || 'sched');
    var rr = document.getElementById('rrate'); if (rr) rr.innerHTML = rateLine(id, true);
  }
  function renderRink(id) {
    var r = rinks[id], t = now(), tester = !!(signinOn && SB_URL);
    if (!r) { view.innerHTML = '<a class="back" href="#rinks">\u2039 Back</a><p>That rink isn\u2019t in this week\u2019s City schedules.</p>' + footer(); return; }
    var tab = tester && rinkTab[id] === 'reviews' ? 'reviews' : 'sched';
    var d = distOf(r);
    var facts = ['<span class="tag">' + esc(TYPE[r.type] || 'Rink') + '</span>'];
    if (r.district) facts.push('<span class="tag">' + esc(r.district) + '</span>');
    if (d != null) facts.push('<span class="tag">' + fmtKm(d) + ' away</span>');
    var h = '<a class="back" href="#rinks" data-act="back">\u2039 Back</a>' +
      '<div class="rhead"><div><h1>' + esc(r.name) + '</h1><div class="sr">' + esc(r.address || '') + '</div>' +
      (tester ? '<div id="rrate">' + rateLine(id, true) + '</div>' : '') + '</div>' + favBtn(r, true) + '</div>' +
      '<div class="facts">' + facts.join('') + '</div>' +
      '<div class="btnrow"><a class="btn pri small" href="' + directions(r) + '" target="_blank" rel="noopener">Directions</a>' +
      '<a class="btn small" href="' + cityPage(r) + '" target="_blank" rel="noopener">City page</a>' +
      '<button type="button" class="btn small" data-act="share" data-id="' + esc(r.id) + '">Share</button>' +
      '<button type="button" class="btn small" data-act="t311" data-id="' + esc(r.id) + '">Tell 311</button></div>' +
      amenLine(r) +
      (r.ttc ? '<p class="muted small">TTC: ' + esc(r.ttc) + '</p>' : '') + rinkClosures(id);
    if (tester) h += rinkTabs(id, tab);
    if (tab === 'reviews') h += reviewsPane(id);
    else h += (tester ? '' : '<h2 class="schedh">Schedule</h2>') + schedulePane(id, t);
    view.innerHTML = h + footer();
    if (tab === 'sched') showSelectedDay();
    if (tester) { loadStats(); loadReviews(id); loadLive(); }
  }
  function schedulePane(id, t) {
    var day = rinkDay[id] || t.date, marks = {};
    (byRink[id] || []).forEach(function (s) { if (ageOk(s)) marks[s.d] = 1; });
    var all = (byDate[day] || []).filter(function (s) { return s.r.id === id; }), list = all.filter(ageOk);
    var rest = all.filter(function (s) { return !ageOk(s); });
    return '<div class="schedpane">' + weekStrip(day, t.date, 'rinkday', marks) +
      '<h3 class="dayh">' + esc(day === t.date ? 'Today' : longDate(day)) + '</h3>' +
      (list.length ? timeline(list, t, { hideRink: true, ask: true }) : '<p class="empty-line">' + (rest.length ? 'Nothing for the ages you picked this day.' : 'No drop-in sessions scheduled this day.') + '</p>') +
      (rest.length ? '<details class="more"><summary>For other ages (' + rest.length + ')</summary>' + timeline(rest, t, { hideRink: true }) + '</details>' : '') + '</div>';
  }

  // ---------- Session sheet ----------
  function openSession(i) {
    var s = sessions[i], t = now(), r = s.r;
    var tags = [ages(s.amin, s.amax)].concat(s.a.tags);
    if (s.a.unsup) tags.push('Unsupervised');
    var st = state(s, t);
    var status = st === 'on' ? 'On now, ends in ' + until(s.em - t.min) : (s.d === t.date && st === 'later' ? 'Starts in ' + until(s.sm - t.min) : '');
    document.getElementById('sheet-body').innerHTML =
      '<div class="sesstop"><div><p class="muted small" style="margin:0">' + esc(KIND[s.a.kind]) + '</p>' +
      '<h2 id="sheet-title" style="margin:2px 0 0">' + esc(cleanName(s.a.name)) + '</h2></div></div>' +
      '<p class="when">' + esc(dayName(s.d, t.date)) + ', ' + fmtRange(s.s, s.e) + '</p>' +
      (status ? '<p style="margin:0 0 6px"><span class="badge ' + (st === 'on' ? 'on' : 'soon') + '">' + status + '</span></p>' : '') +
      '<div class="tg">' + tags.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>' +
      (s.a.unsup ? '<p class="muted small">Unsupervised: no City staff supervise this session.</p>' : '') +
      '<p style="margin:14px 0 0"><a href="#rink-' + encodeURIComponent(r.id) + '" data-act="closesheet"><b>' + esc(r.name) + '</b></a><br><span class="muted">' + esc(r.address || '') + (distOf(r) != null ? ', ' + fmtKm(distOf(r)) + ' away' : '') + '</span></p>' +
      '<div class="btnrow"><a class="btn pri" href="' + directions(r) + '" target="_blank" rel="noopener">Directions</a>' +
      '<a class="btn" href="' + cityPage(r) + '" target="_blank" rel="noopener">City page</a></div>' +
      (signinOn && SB_URL && sessWindow(s, t) != null ? '<section class="sessreps"><div id="sessreps" data-rink="' + esc(r.id) + '" data-i="' + s.i + '"><p class="muted small">Loading reports\u2026</p></div></section>' : '');
    showSheet();
    if (document.getElementById('sessreps')) loadReports(r.id);
  }
  function closeSheet() { if (sheet.open) { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); } }
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
  sheet.addEventListener('close', function () { afterGuest = null; if (live.pending) liveRefresh(); });

  // ---------- Map ----------
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css'; // 1.9.4
      document.head.appendChild(css);
      var js = document.createElement('script');
      js.src = 'vendor/leaflet/leaflet.js';
      js.onload = resolve; js.onerror = reject;
      document.head.appendChild(js);
    });
  }
  function darkMode() { return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
  // Map views. Satellite pictures come from Esri's free World Imagery service, with street and place names on top.
  var OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  var VIEWS = {
    // OpenStreetMap wants apps to name themselves (appendUserAgent in capacitor.config.json) and send no Referer, and websites to send one.
    map: function () { return [L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM, referrerPolicy: NATIVE ? 'no-referrer' : false })]; },
    satellite: function () {
      var o = { maxZoom: 20, maxNativeZoom: 19 };
      return [
        L.tileLayer(ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', L.extend({ zIndex: 1, attribution: '&copy; Esri, Maxar, Earthstar Geographics' }, o)),
        L.tileLayer(ESRI + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', L.extend({ zIndex: 2, opacity: 0.85 }, o)),
        L.tileLayer(ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', L.extend({ zIndex: 3 }, o))
      ];
    },
    // A quiet grey map (dark grey in dark mode) so the rink pins stand out. Esri's detail stops at zoom 16.
    simple: function () {
      var g = 'Canvas/World_' + (darkMode() ? 'Dark' : 'Light') + '_Gray_', o = { maxZoom: 20, maxNativeZoom: 16 };
      return [
        L.tileLayer(ESRI + g + 'Base/MapServer/tile/{z}/{y}/{x}', L.extend({ zIndex: 1,
          attribution: '&copy; Esri, HERE, Garmin, <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }, o)),
        L.tileLayer(ESRI + g + 'Reference/MapServer/tile/{z}/{y}/{x}', L.extend({ zIndex: 2 }, o))
      ];
    }
  };
  var mapView = VIEWS[store.get('rr:mapview', 'map')] ? store.get('rr:mapview', 'map') : 'map', baseLayers = [];
  function setMapView(v) {
    if (!VIEWS[v]) return;
    mapView = v; store.set('rr:mapview', v); press('mapview', v);
    if (!map) return;
    baseLayers.forEach(function (l) { map.removeLayer(l); });
    baseLayers = VIEWS[v]();
    baseLayers.forEach(function (l) { l.addTo(map); });
    map.getContainer().classList.toggle('sat', v === 'satellite');
  }
  // A box on the map. Presses on it don't drag the map, but clicks still reach the app's buttons.
  function mapBox(pos, cls, html) {
    var Box = L.Control.extend({
      onAdd: function () {
        var d = L.DomUtil.create('div', 'mapbox ' + cls);
        d.innerHTML = html;
        L.DomEvent.on(d, 'mousedown touchstart pointerdown dblclick', L.DomEvent.stopPropagation);
        L.DomEvent.disableScrollPropagation(d);
        return d;
      }
    });
    return new Box({ position: pos }).addTo(map).getContainer();
  }
  var wxBox = null;
  function showMap() {
    mapwrap.hidden = false;
    document.querySelectorAll('[data-act="mapset"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === F.setting)); });
    loadLeaflet().then(function () {
      if (!map) {
        map = L.map('map', { zoomControl: false }).setView([43.705, -79.4], 11);
        L.control.zoom({ position: 'bottomright' }).addTo(map);
        map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
        layer = L.layerGroup().addTo(map);
        mapBox('topright', 'mapviews', '<div class="seg" role="group" aria-label="Map view">' +
          [['map', 'Map'], ['satellite', 'Satellite'], ['simple', 'Simple']].map(function (v) {
            return '<button type="button" data-act="mapview" data-v="' + v[0] + '" aria-pressed="' + (mapView === v[0]) + '">' + v[1] + '</button>';
          }).join('') + '</div>');
        wxBox = mapBox('topleft', 'wx', '');
        mapBox('bottomleft', 'legend', '<span><i class="lg st-on"></i>On now</span><span><i class="lg st-today"></i>Later today</span>' +
          '<span><i class="lg st-later"></i>Another day</span><span><i class="lg shape"></i>Outdoor <i class="lg shape in"></i>Indoor</span>');
        map.on('popupopen popupclose', function (e) { map.getContainer().classList.toggle('popped', e.type === 'popupopen'); });
        map.on('zoomend', function () { map.getContainer().classList.toggle('far', map.getZoom() < 13); });
        map.getContainer().classList.toggle('far', map.getZoom() < 13);
        setMapView(mapView);
      }
      drawMarkers();
      loadWeather();
      loadLive(); loadStats();
      setTimeout(function () { map.invalidateSize(); }, 0);
    }, function () {
      var m = document.getElementById('mapmsg');
      m.hidden = false; m.textContent = 'The map couldn\u2019t load. Check your connection, or switch to List to browse rinks.';
    });
  }
  function shortDay(d, today) {
    if (d === addDays(today, 1)) return 'Tomorrow';
    return dateObj(d).toLocaleDateString('en-CA', { weekday: 'short', timeZone: 'UTC' });
  }
  // What's happening at a rink: on now, later today, another day, or nothing coming up.
  function rinkStatus(r, t) {
    var n = nextFor(r, t, true);
    if (!n) return { st: 'none', n: null, label: '' };
    if (state(n, t) === 'on') return { st: 'on', n: n, label: 'On now' };
    if (n.d === t.date) return { st: 'today', n: n, label: fmtTime(n.s) };
    return { st: 'later', n: n, label: shortDay(n.d, t.date) };
  }
  function drawMarkers() {
    if (!map) return;
    var t = now();
    layer.clearLayers(); pins = {};
    rinkList.forEach(function (r) {
      if (r.lat == null || !settingOk(r, F.setting)) return;
      var S = rinkStatus(r, t);
      if (picked() && !S.n) return;
      var rep = latestRep(r.id);
      var icon = L.divIcon({
        className: 'rpin st-' + S.st + (r.type === 'indoor' ? ' in' : ''),
        html: '<i></i>' + (S.label ? '<b>' + esc(S.label) + '</b>' : '') + (rep && rep.ice ? '<u class="ice-' + rep.ice + '"></u>' : ''),
        iconSize: [18, 18], iconAnchor: [9, 9], popupAnchor: [0, -10]
      });
      var m = L.marker([r.lat, r.lng], { icon: icon, title: r.name, zIndexOffset: { on: 900, today: 600, later: 300, none: 0 }[S.st] });
      // Never wider than the map, or taller than the room under its buttons: a long pop-up scrolls inside, with its links kept in view.
      m.bindPopup(function () { var o = m.getPopup().options, z = map.getSize(); o.maxHeight = Math.max(180, z.y - 190); o.maxWidth = Math.min(280, z.x - 62); return rinkPopup(r); }, { maxWidth: 280, autoPanPaddingTopLeft: [10, 125], autoPanPaddingBottomRight: [10, 20] });
      pins[r.id] = m;
      layer.addLayer(m);
    });
    if (loc) {
      if (meMarker) meMarker.remove();
      meMarker = L.circleMarker([loc.lat, loc.lng], { radius: 7, weight: 3, color: '#fff', fillColor: '#2f80ed', fillOpacity: 1 }).addTo(map).bindPopup('You are here');
    }
  }
  // Amenity keys, in the order they're shown. Keep them the same as amenity_keys() in supabase/05_amenities.sql.
  var AMEN = { washroom: 'Washrooms', change: 'Change rooms', house: 'Fieldhouse', parking: 'Parking', trail: 'Skating trail', proshop: 'Pro shop', rental: 'Skate rentals', snack: 'Snack bar',
    sharpen: 'Skate sharpening', lockers: 'Lockers', lights: 'Lights at night', water: 'Water fountain', accessible: 'Accessible', partacc: 'Partly accessible' };
  // Admins can fix a rink's amenities when the City's list is missing something (or lists something that isn't there).
  // Fixes live in Supabase (supabase/05_amenities.sql), everyone sees them, and the last copy is kept on the phone.
  var amenFix = store.get('rr:amenfix', {}), amenDraft = null;
  function amenKeys(r) {
    var f = amenFix[r.id], have = (r.amen || []).slice();
    if (f) {
      have = have.filter(function (k) { return (f.removed || []).indexOf(k) === -1; }).concat(f.added || []);
      // Fully and partly accessible can't both be true: an admin's choice wins over the City's.
      if ((f.added || []).indexOf('accessible') !== -1) have = have.filter(function (k) { return k !== 'partacc'; });
      if ((f.added || []).indexOf('partacc') !== -1) have = have.filter(function (k) { return k !== 'accessible'; });
    }
    return Object.keys(AMEN).filter(function (k) { return have.indexOf(k) !== -1; });
  }
  function amenText(r) {
    return amenKeys(r).map(function (k) { return AMEN[k]; }).join(' \u00b7 ');
  }
  function amenLine(r) {
    var txt = amenText(r), admin = !!(me && me.admin && sb);
    if (!txt && !admin) return '<span id="ramen"></span>';
    return '<p class="small amen" id="ramen">' + esc(txt || 'No amenities listed') +
      (admin ? ' <button type="button" class="linkbtn" data-act="amenedit" data-id="' + esc(r.id) + '">Edit</button>' : '') + '</p>';
  }
  var amenAt = 0;
  function loadAmenFix() {
    if (!SB_URL || !SB_KEY || Date.now() - amenAt < 600000) return;
    amenAt = Date.now();
    fetch(SB_URL + '/rest/v1/rink_amenities?select=rink_id,added,removed', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } })
      .then(function (res) { if (!res.ok) throw new Error(res.status); return res.json(); })
      .then(function (rows) {
        var next = {};
        rows.forEach(function (x) { next[x.rink_id] = { added: x.added || [], removed: x.removed || [] }; });
        if (JSON.stringify(next) === JSON.stringify(amenFix)) return;
        amenFix = next; store.set('rr:amenfix', next);
        refreshAmen();
      }, function () { amenAt = Date.now() - 540000; });
  }
  function refreshAmen() {
    var h = curHash();
    if (h.indexOf('rink-') === 0) { var r = rinks[decodeURIComponent(h.slice(5))], el = document.getElementById('ramen'); if (r && el) el.outerHTML = amenLine(r); }
    Object.keys(pins || {}).forEach(refreshPopup);
  }
  function openAmenEdit(id) {
    var r = rinks[id];
    if (!r || !(me && me.admin && sb)) return;
    amenDraft = { rink: id, keys: amenKeys(r), busy: false, err: '' };
    document.getElementById('sheet-body').innerHTML = '<div id="amenform"></div>';
    showSheet();
    drawAmenEdit();
  }
  function drawAmenEdit() {
    var d = amenDraft, r = d && rinks[d.rink], el = document.getElementById('amenform');
    if (!el || !r) return;
    var city = (r.amen || []).map(function (k) { return AMEN[k]; }).filter(Boolean);
    el.innerHTML = '<h2 id="sheet-title" style="margin:0">Amenities</h2>' +
      '<p class="muted small" style="margin:2px 0 12px">' + esc(r.name) + '</p>' + warn(d.err) +
      '<span class="flabel">What this rink has <small>Tap to turn on or off</small></span><div class="chips repg" role="group" aria-label="Amenities">' + Object.keys(AMEN).map(function (k) {
        return '<button type="button" class="chip" data-act="amenk" data-v="' + k + '" aria-pressed="' + (d.keys.indexOf(k) !== -1) + '">' + esc(AMEN[k]) + '</button>';
      }).join('') + '</div>' +
      '<p class="muted small" style="margin:10px 0 0">The City lists: ' + esc(city.length ? city.join(', ') : 'nothing') + '. Your changes show to everyone and stay even when the City\u2019s list updates.</p>' +
      '<div class="btnrow"><button type="button" class="btn pri" data-act="amensave"' + (d.busy ? ' disabled' : '') + '>' + (d.busy ? 'Saving\u2026' : 'Save') + '</button>' +
      '<button type="button" class="btn" data-act="closesheet">Cancel</button></div>' +
      (amenFix[r.id] ? '<p style="margin:14px 0 0"><button type="button" class="linkbtn mutedbtn" data-act="amenreset">Go back to the City\u2019s list</button></p>' : '');
  }
  function saveAmen(reset) {
    var d = amenDraft, r = rinks[d.rink], city = r.amen || [];
    var added = reset ? [] : d.keys.filter(function (k) { return city.indexOf(k) === -1; });
    var removed = reset ? [] : city.filter(function (k) { return d.keys.indexOf(k) === -1; });
    d.busy = true; d.err = ''; drawAmenEdit();
    sb.rpc('set_rink_amenities', { p_rink: r.id, p_added: added, p_removed: removed }).then(function (res) {
      if (res.error) throw res.error;
      if (added.length || removed.length) amenFix[r.id] = { added: added, removed: removed }; else delete amenFix[r.id];
      store.set('rr:amenfix', amenFix); amenAt = 0;
      closeSheet(); refreshAmen();
    }).catch(function (err) {
      d.busy = false;
      d.err = /set_rink_amenities|schema cache/.test(errText(err)) ? 'Amenity editing isn\u2019t set up yet: run supabase/05_amenities.sql in Supabase.' : errText(err);
      drawAmenEdit();
    });
  }
  // Reviews in a map pin's popup: the star line, the two newest reviews and a way to read or write more.
  var pins = {}, revPending = {};
  function popupReviews(id) {
    var c = revCache[id], st = stats && stats[id];
    if (!c && !revPending[id]) { revPending[id] = true; loadReviews(id); }
    var vis = c ? c.list.filter(function (x) { return !x.hidden; }) : [];
    if (c && !vis.length) return '<p class="pp small"><span class="muted">No reviews yet.</span> <button type="button" class="linkbtn" data-act="revwrite" data-id="' + esc(id) + '">Write the first</button></p>';
    var h = '<div class="pprev">';
    if (st && st[0]) h += '<p class="pp small">' + starRow(st[1]) + ' <b>' + (+st[1]).toFixed(1) + '</b> <span class="muted">\u00b7 ' + num(st[0]) + (st[0] === 1 ? ' review' : ' reviews') + '</span></p>';
    if (!c) return h + '<p class="pp small muted">' + (revPending[id] === 'failed' ? 'Reviews couldn\u2019t load.' : 'Loading reviews\u2026') + '</p></div>';
    vis.slice().sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); }).slice(0, 2).forEach(function (x) {
      var said = x.body ? (x.body.length > 90 ? Array.from(x.body).slice(0, 88).join('').trim() + '\u2026' : x.body) : (x.highlights || []).filter(function (k) { return HL[k]; }).map(function (k) { return HL[k]; }).join(', ');
      h += '<p class="pp small ppq">' + starRow(x.stars) + ' <span class="muted">' + esc(x.username || 'Skater') + '</span>' + (x.guest ? '' : x.icebucks != null ? ' ' + ibs(x.icebucks) : '') + (said ? '<br>' + esc(said) : '') + '</p>';
    });
    return h + '<p class="pp small"><button type="button" class="linkbtn" data-act="rinktab" data-id="' + esc(id) + '" data-v="reviews">Read all reviews</button> \u00b7 ' +
      '<button type="button" class="linkbtn" data-act="revwrite" data-id="' + esc(id) + '">Write one</button></p></div>';
  }
  function refreshPopup(id) {
    var m = pins[id];
    if (m && m.isPopupOpen && m.isPopupOpen()) m.getPopup().update();
  }
  function rinkPopup(r) {
    var t = now(), S = rinkStatus(r, t), n = S.n, h = '<b>' + esc(r.name) + '</b><br><span class="muted">' + esc(TYPE[r.type] || 'Rink') + (distOf(r) != null ? ', ' + fmtKm(distOf(r)) : '') + '</span>';
    closuresAt(r.id).forEach(function (c) { h += '<p class="pp small"><span class="badge ' + (c.closed ? 'bad">' + esc(closedWords(r, c)) : 'wn">City notice') + '</span> ' + esc(c.reason || c.note || '') + '</p>'; });
    if (!n) h += '<p class="pp">No upcoming sessions' + pickNote() + '</p>';
    else if (S.st === 'on') h += '<p class="pp"><span class="badge on">On now</span> ' + esc(cleanName(n.a.name)) + ', until ' + fmtTime(n.e) + '</p>';
    else h += '<p class="pp">Next: ' + esc(cleanName(n.a.name)) + ', ' + esc(dayName(n.d, t.date)) + ' ' + fmtTime(n.s) + '</p>';
    if (amenText(r)) h += '<p class="pp small">' + esc(amenText(r)) + '</p>';
    if (r.ttc) h += '<p class="pp small muted">TTC: ' + esc(r.ttc) + '</p>';
    var rep = latestRep(r.id);
    if (signinOn && SB_URL) h += popupReviews(r.id);
    if (rep) h += '<p class="pp small"><span class="muted">Report ' + esc(ago(rep.created_at)) + ':</span> ' + reportTags(rep).map(esc).join(' \u00b7 ') + '</p>';
    return h + '<div class="ppact"><span><a href="#rink-' + encodeURIComponent(r.id) + '">See schedule</a> \u00b7 <a href="' + directions(r) + '" target="_blank" rel="noopener">Directions</a></span>' + favBtn(r, true) + '</div>';
  }

  // Weather for Toronto from Open-Meteo (free, no account). Kept for 15 minutes.
  var WX = [[0, 'Clear'], [1, 'Mostly clear'], [2, 'Partly cloudy'], [3, 'Cloudy'], [48, 'Fog'], [55, 'Drizzle'], [57, 'Freezing drizzle'], [65, 'Rain'],
    [67, 'Freezing rain'], [75, 'Snow'], [77, 'Snow grains'], [82, 'Rain showers'], [86, 'Snow showers'], [99, 'Thunderstorm']];
  function wxWord(code) { for (var i = 0; i < WX.length; i++) if (code <= WX[i][0]) return WX[i][1]; return ''; }
  var wxOpen = false;
  function loadWeather() {
    var c = store.get('rr:wx', null);
    if (c && Date.now() - c.at < 900000) { drawWeather(c.w); return; }
    if (c) drawWeather(c.w);
    fetch('https://api.open-meteo.com/v1/forecast?latitude=43.70&longitude=-79.40&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FToronto&forecast_days=1')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var w = { t: j.current.temperature_2m, f: j.current.apparent_temperature, p: j.current.precipitation, code: j.current.weather_code, wind: j.current.wind_speed_10m,
          hi: j.daily.temperature_2m_max[0], lo: j.daily.temperature_2m_min[0], pop: j.daily.precipitation_probability_max[0] };
        store.set('rr:wx', { at: Date.now(), w: w }); drawWeather(w);
      }).catch(function () { if (!c && wxBox) wxBox.hidden = true; });
  }
  function deg(x) { return Math.round(x) + '\u00b0'; }
  function drawWeather(w) {
    if (!wxBox || !w) return;
    wxBox.hidden = false;
    var word = wxWord(w.code), wet = /Rain|Drizzle|Thunder|Freezing/.test(word) || (w.p > 0 && w.t > 0);
    var h = '<button type="button" data-act="wx" aria-expanded="' + wxOpen + '"><b>' + deg(w.t) + 'C</b> ' + esc(word) + '</button>';
    if (wxOpen) {
      h += '<div class="wxmore">Feels like ' + deg(w.f) + '. Today ' + deg(w.lo) + ' to ' + deg(w.hi) + ', ' + (w.pop || 0) + '% chance of rain or snow. Wind ' + Math.round(w.wind) + ' km/h.' +
        (wet || w.t >= 8 ? '<br><b>Rain or mild weather can close outdoor rinks.</b> City notices show on each rink\u2019s page.' : '') +
        '<br><span class="muted">Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></span></div>';
    }
    wxBox.innerHTML = h;
  }

  // ---------- location ----------
  function locate(after) {
    locMsg = 'Finding you…'; after && after();
    getPos(function (p) {
      loc = { lat: p.coords.latitude, lng: p.coords.longitude }; locMsg = '';
      after && after();
      if (map && !mapwrap.hidden) { drawMarkers(); map.setView([loc.lat, loc.lng], 13); }
    }, function (err) {
      locMsg = err && err.code === 1 ? 'Location is off. To sort by distance, ' + LOC_ON + '.' : 'Your location couldn\u2019t be found. Check that location is on and try again.';
      after && after();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  // ---------- routing ----------
  // Three tabs: Home (sessions at your rinks or all rinks), Rinks (a list or the map, and each rink's page) and Community.
  // Old addresses still work: #mine goes to Home, and #find and #explore (the old session list) go to Home's "All rinks".
  function curHash() {
    var h = location.hash.replace(/^#/, '') || 'home';
    return h === 'mine' || h === 'find' || h === 'explore' ? 'home' : h;
  }
  function route() {
    var hash = location.hash.replace(/^#/, '') || 'home';
    var showAcct = false, showHub = false;
    if (hash === 'signin') {
      // Visiting #signin once shows sign-in in the profile on this device (while sign-in is being tested).
      signinOn = true; store.set('rr:signin', true); applySignin(); showAcct = true;
      history.replaceState(null, '', '#home'); hash = 'home';
    }
    if (hash === 'owner') {
      // Visiting #owner once shows "Change app" in the profile on this device.
      owner = true; store.set('rr:owner', true); showHub = true;
      history.replaceState(null, '', '#home'); hash = 'home';
    }
    if (hash === 'find' || hash === 'explore') { HV = 'all'; store.set('rr:homeview', HV); }
    if (hash === 'mine' || hash === 'find' || hash === 'explore') { hash = 'home'; history.replaceState(null, '', '#home'); }
    if (['home', 'rinks', 'community', 'map'].indexOf(hash) === -1 && hash.indexOf('rink-') !== 0) hash = 'home';
    var tab = hash === 'home' || hash === 'community' ? hash : 'rinks';
    document.querySelectorAll('.tabs a').forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    closeSheet();
    if (hash === 'map') { view.hidden = true; showMap(); return; }
    mapwrap.hidden = true; view.hidden = false;
    if (hash.indexOf('rink-') === 0) renderRink(decodeURIComponent(hash.slice(5)));
    else if (hash === 'rinks') renderRinks();
    else if (hash === 'community') renderCommunity();
    else renderHome();
    scrollPage(0);
    if (showAcct) openAccount();
    else if (showHub) openHub('main');
  }
  function rerender() {
    var hash = curHash();
    if (hash === 'map') drawMarkers();
    else if (hash.indexOf('rink-') === 0) renderRink(decodeURIComponent(hash.slice(5)));
    else if (hash === 'rinks') renderRinks();
    else if (hash === 'community') renderCommunity();
    else renderHome();
  }
  window.addEventListener('hashchange', route);

  // ---------- events ----------
  function press(group, value) {
    document.querySelectorAll('[data-act="' + group + '"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(value))); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.dataset.act;
    var keepScroll = pageScroll(), inSheet = sheet.open;
    switch (act) {
      case 'sess': openSession(+b.dataset.i); return;
      case 'closesheet': closeSheet(); return;
      case 'back': e.preventDefault(); if (history.length > 1) history.back(); else location.hash = '#rinks'; return;
      case 'fav':
        toggleFav(b.dataset.id); syncFav(b.dataset.id);
        if (hubOpen()) { var hs = sheet.scrollTop; drawHub(); sheet.scrollTop = hs; }
        if (curHash() === 'home') { rerender(); scrollPage(keepScroll); }
        popFav(b.dataset.id);
        return;
      case 'homeday':
        homeDay = b.dataset.d; exLimit = 40; rerender();
        scrollPage(b.classList.contains('nextday') ? 0 : keepScroll); return;
      case 'rinkday': rinkDay[decodeURIComponent(location.hash.slice(6))] = b.dataset.d; rerender(); scrollPage(keepScroll); return;
      case 'hview': HV = b.dataset.v; store.set('rr:homeview', HV); exLimit = 40; rerender(); scrollPage(0); return;
      case 'evedit': openEventForm(b.dataset.id); return;
      case 'cityall': cityAll = true; drawEvents(); return;
      case 'evsave': saveEvent(); return;
      case 'evdel': deleteEvent(); return;
      case 'xkind':
        var xv = b.dataset.v;
        F.kinds = !xv || (F.kinds.length === 1 && F.kinds[0] === xv) ? [] : [xv];
        saveFilters(); exLimit = 40;
        document.querySelectorAll('[data-act="xkind"]').forEach(function (c) {
          c.setAttribute('aria-pressed', String(c.dataset.v ? F.kinds.indexOf(c.dataset.v) !== -1 : !F.kinds.length));
        });
        renderResults(); return;
      case 'xage':
        var xa = b.dataset.v;
        F.ages = !xa ? [] : F.ages.indexOf(xa) !== -1 ? F.ages.filter(function (g) { return g !== xa; }) : Object.keys(AGES).filter(function (g) { return g === xa || F.ages.indexOf(g) !== -1; });
        saveFilters(); exLimit = 40;
        document.querySelectorAll('[data-act="xage"]').forEach(function (c) {
          c.setAttribute('aria-pressed', String(c.dataset.v ? F.ages.indexOf(c.dataset.v) !== -1 : !F.ages.length));
        });
        renderResults(); return;
      case 'rview': location.hash = b.dataset.v === 'map' ? '#map' : '#rinks'; return;
      case 'rshow': RF.show = b.dataset.v; saveRF(); rkLimit = 25; press('rshow', RF.show); drawRinkList(); return;
      case 'rnear':
        RF.near = !(RF.near && loc); saveRF(); rkLimit = 25;
        if (RF.near && !loc) { locate(function () { if (curHash() === 'rinks') renderRinks(); }); return; }
        b.setAttribute('aria-pressed', String(RF.near)); drawRinkList(); return;
      case 'rkmore': rkLimit += 25; drawRinkList(); return;
      case 'rinktab':
        rinkTab[b.dataset.id] = b.dataset.v;
        if (curHash() === 'rink-' + b.dataset.id) { var ry = pageScroll(); renderRink(b.dataset.id); scrollPage(ry); }
        else location.hash = '#rink-' + encodeURIComponent(b.dataset.id);
        return;
      case 'revmore': revShow[b.dataset.id] = (revShow[b.dataset.id] || REV_PAGE) + REV_PAGE; drawReviews(b.dataset.id); return;
      case 'revwrite': openReviewForm(b.dataset.id); return;
      case 'rvstar': revDraft.stars = +b.dataset.v; revDraft.err = ''; drawReviewForm(); return;
      case 'rvhl':
        var hk = b.dataset.v, hi = revDraft.hl.indexOf(hk);
        if (hi !== -1) revDraft.hl.splice(hi, 1); else if (revDraft.hl.length < 5) revDraft.hl.push(hk); else { revDraft.err = 'Pick up to 5 highlights.'; drawReviewForm(); return; }
        revDraft.err = ''; drawReviewForm(); return;
      case 'revsend': sendReview(); return;
      case 'revdel': deleteReview(); return;
      case 'rvflag': flagReview(b); return;
      case 'rvrev': reviewRevAct(b); return;
      case 'ban': banAuthor(b); return;
      case 'sort':
        F.sort = b.dataset.v; saveFilters(); exLimit = 40;
        if (F.sort === 'close' && !loc) { locate(renderHome); return; }
        press('sort', F.sort); renderResults(); return;
      case 'setting':
        F.setting = b.dataset.v; saveFilters(); exLimit = 40;
        press('setting', F.setting); renderResults(); return;
      case 'more': exLimit += 40; renderResults(); return;
      case 'locate': locate(curHash() === 'home' ? renderHome : null); return;
      case 'mapset': F.setting = b.dataset.v; saveFilters(); press('mapset', F.setting); drawMarkers(); return;
      case 'mapview': setMapView(b.dataset.v); return;
      case 'wx': wxOpen = !wxOpen; var wc = store.get('rr:wx', null); if (wc) drawWeather(wc.w); return;
      case 'share': share(rinks[b.dataset.id]); return;
      case 'owner': openOwner(); return;
      case 'profile': useProfile(b.dataset.id); saveProfiles(); homeDay = null; rerender(); scrollPage(keepScroll); if (hubOpen()) drawHub(); return;
      case 'hub':
        var hv = b.dataset.v || 'main';
        if (hv === 'idea' || hv === 'problem') { if (fbSent !== hv) fbDraft = fbView === hv ? fbDraft : ''; fbView = hv; fbSent = ''; }
        if (hv === 'inbox') inbox = null;
        if (hubOpen()) { hubView = hv; hubMsg = ''; hubNote = ''; drawHub(); sheet.scrollTop = 0; } else openHub(hv);
        // Rows lead further in; every other button here goes back.
        if (inSheet) turnPage(!b.classList.contains('mrow'));
        return;
      case 'hublocate': locate(function () { if (hubOpen() && hubView === 'rinks') drawHub(); }); return;
      case 'pkind': b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); return;
      case 'fbsend': sendFeedback(b.dataset.v); return;
      case 'fbdone': feedbackDone(b); return;
      case 'shareapp': shareApp(); return;
      case 'pdel': deleteProfile(); return;
      case 'account': acctView = 'main'; profMsg = ''; afterGuest = null; openAccount(); if (inSheet) turnPage(false); return;
      case 'pview': openProfileView(b.dataset.v); if (inSheet) turnPage(b.dataset.v === 'main'); return;
      case 'avtab': draftTab = b.dataset.v; avRedraw(); return;
      case 'avset':
        draft[b.dataset.k] = /^(bg|skin|hairColor|color|jersey)$/.test(b.dataset.k) ? +b.dataset.v : b.dataset.v;
        if (b.dataset.k === 'patch' && b.dataset.v !== 'patch-none' && !Avatar.isJersey(draft.body)) draft.body = 'body-jersey';
        avRedraw(); return;
      case 'avsave': saveLook(); return;
      case 'photodel': if (confirm('Remove your profile photo?')) deleteMyPhoto(); return;
      case 'review': openReview(); if (inSheet) turnPage(false); return;
      case 'amenedit': openAmenEdit(b.dataset.id); return;
      case 'amenk':
        var ak = amenDraft.keys, ai = ak.indexOf(b.dataset.v);
        if (ai === -1) ak.push(b.dataset.v); else ak.splice(ai, 1);
        // Fully and partly accessible are either-or.
        if (ai === -1 && (b.dataset.v === 'accessible' || b.dataset.v === 'partacc')) amenDraft.keys = ak.filter(function (k) { return k !== (b.dataset.v === 'accessible' ? 'partacc' : 'accessible'); });
        drawAmenEdit(); return;
      case 'amensave': saveAmen(false); return;
      case 'amenreset': if (confirm('Remove your changes and show only what the City lists?')) saveAmen(true); return;
      case 'rvphoto': reviewAct(b, 'photo'); return;
      case 'rvmod': reviewAct(b, 'mod'); return;
      case 'report': openReportForm(b.dataset.id); return;
      case 't311': open311(b.dataset.id, b.dataset.v === 'rep'); return;
      case 't311k':
        var tk = t3.kinds.indexOf(b.dataset.v);
        if (tk === -1) t3.kinds.push(b.dataset.v); else t3.kinds.splice(tk, 1);
        b.setAttribute('aria-pressed', String(tk === -1)); document.getElementById('t311mail').href = mail311Href(); return;
      case 'nudgego': hideNudge(); openReportForm(b.dataset.id); return;
      case 'nudgeno': hideNudge(); return;
      case 'nudgeoff': hideNudge(); setNudge(false); return;
      case 'nudgeset': setNudge(!nudgeOn()); drawHub(); return;
      case 'bgon': askReminders(); return;
      case 'alertson': startAlerts(); return;
      case 'alertsoff': stopAlerts(); drawHub(); return;
      case 'bgoff': setNudge(false); drawHub(); return;
      case 'bgsettings': phone('openSettings').catch(function () {}); return;
      case 'reptag': repDraft[b.dataset.k] = repDraft[b.dataset.k] === b.dataset.v ? null : b.dataset.v; repDraft.err = ''; drawReportForm(); return;
      case 'repsend': sendReport(); return;
      case 'repphotodel': repDraft.photo = null; if (repDraft.photoUrl) URL.revokeObjectURL(repDraft.photoUrl); repDraft.photoUrl = null; drawReportForm(); return;
      case 'flag': flagReport(b); return;
      case 'block': blockAuthor(b); return;
      case 'unblock': unblock(b); return;
      case 'repdel': deleteReport(b); return;
      case 'google': if (sb && hasAgreed()) signInGoogle(); return;
      case 'signout': if (sb) signOut(); return;
      case 'acctdelete': if (e.detail === 0) askDelete(); return; // a keyboard; fingers and mice hold it instead
      case 'acctask': askDelete(); return;
      case 'guest': if (sb && hasAgreed()) startGuest(); return;
      case 'guestout': if (sb) { afterGuest = null; signOut(); } return;
      case 'acctretry': acctSent = ''; acctMsg = ''; renderAcct(); return;
      case 'signinoff': signinOn = false; store.set('rr:signin', false); applySignin(); closeSheet(); return;
      case 'owneroff': owner = false; store.set('rr:owner', false); closeSheet(); return;
    }
  });
  document.addEventListener('submit', function (e) {
    if (e.target.id === 'pform') { e.preventDefault(); saveProfileForm(e.target); }
    if (e.target.id === 'aform') { e.preventDefault(); if (sb) signInEmail(); }
    if (e.target.id === 'dform') { e.preventDefault(); if (sb) signInPassword(); }
    if (e.target.id === 'cform') { e.preventDefault(); if (sb) verifyCode(); }
    if (e.target.id === 'uform') { e.preventDefault(); if (sb) saveUsername(); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'aemail') { if (sb && agreed && isDemoEmail(e.target.value)) askPassword(); return; }
    if (e.target.id === 'agree') { agreed = e.target.checked; if (sb && agreed && isDemoEmail(document.getElementById('aemail').value)) askPassword(); return; }
    if (e.target.id === 'avnum') {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
      draft.number = e.target.value;
      var pv = document.getElementById('avprev');
      if (pv) pv.innerHTML = Avatar.svg(draft, { label: 'Your new look' });
      return;
    }
    if (e.target.id === 'repnote') {
      repDraft.note = e.target.value;
      var hint = document.getElementById('rephint'), send = document.getElementById('repsend');
      if (hint) hint.textContent = noteHint();
      if (send && !repDraft.busy) send.innerHTML = 'Send report' + (isGuest() ? '' : ' ' + ibs('+' + estimate()));
      return;
    }
    if (e.target.id === 'revbody') {
      revDraft.body = e.target.value;
      var rc = document.getElementById('revcount');
      if (rc) rc.textContent = revDraft.body.length + ' of 600 characters. Be kind and keep it about the rink.';
      return;
    }
    if (e.target.id === 'q') { F.q = e.target.value; exLimit = 40; renderResults(); }
    if (e.target.id === 'rq') { RF.q = e.target.value; rkLimit = 25; drawRinkList(); }
    if (e.target.id === 'hubq') { hubQ = e.target.value; var hl = document.getElementById('hublist'); if (hl) hl.innerHTML = hubList(); }
    if (e.target.id === 'fbtext') fbDraft = e.target.value;
  });
  function share(r) {
    if (!r) return;
    var url = home() + '#rink-' + encodeURIComponent(r.id);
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
      getJSON('data/rinks.json'),
      getJSON('data/sessions.json'),
      getClosures()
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
      setClosures(res[2]);
      useProfile(curId);
      route();
      loadAmenFix();
      startNudge();
      startReminders();
      syncAlerts();
      ifLocAllowed(function () { locate(rerender); });
      // Keep "on now" and countdowns current without disturbing what the person is doing.
      var ticks = 0;
      setInterval(function () {
        if (++ticks % 10 === 0) { getClosures().then(setClosures); loadAmenFix(); }
        var ch = curHash();
        if (ch === 'map') { loadLive(); return; }
        if (sheet.open) return;
        loadLive();
        if (ch === 'community') { loadEvents(); drawEvents(); drawLatest(); return; }
        if (ch === 'home' && homeView() === 'all') { renderResults(); return; }
        if (ch === 'rinks') { drawRinkList(); return; }
        if (ch.indexOf('rink-') === 0 && (rinkTab[decodeURIComponent(ch.slice(5))] || 'sched') !== 'sched') return;
        var y = pageScroll(); rerender(); scrollPage(y);
      }, 60000);
    }).catch(function () {
      view.innerHTML = '<div class="panel" style="margin-top:12px"><h3>Schedules didn\u2019t load</h3><p class="muted">Check your connection and reload the page.</p><div class="btnrow"><button type="button" class="btn pri" onclick="location.reload()">Reload</button></div></div>';
    });
  }

  // The apps carry their own copy of the site, so they don't need the offline cache.
  if (!NATIVE && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  load();
})();
