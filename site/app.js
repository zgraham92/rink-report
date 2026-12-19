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
  function applySignin() {
    if (!acctBtn) return;
    acctBtn.hidden = !signinOn;
    if (user && me && me.username) acctBtn.innerHTML = '<span class="hav">' + Avatar.svg(me.avatar) + '</span>' + esc(me.username);
    else acctBtn.textContent = user ? 'Profile' : 'Sign in';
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
    if (!user) { me = null; myPhotoUrl = null; acctView = 'main'; applySignin(); refreshAcct(); return; }
    if (before !== user.id) { me = null; pull(); loadMe(); }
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
    if (!sheet.open) { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
    renderAcct();
    if (!sb && SB_URL && SB_KEY) startAuth().then(renderAcct, function () { acctMsg = 'Sign-in couldn\u2019t load. Check your connection.'; renderAcct(); });
  }
  function renderAcct() {
    var el = document.getElementById('acct');
    if (!el) return;
    var h = user && sb ? '' : '<h2 id="sheet-title" style="margin:0 0 6px">Sign in</h2>';
    var msg = acctMsg ? '<p class="warn" role="status">' + esc(acctMsg) + '</p>' : '';
    if (!SB_URL || !SB_KEY) {
      h += '<p class="muted">Sign-in isn\u2019t connected yet. It works once the Supabase project\u2019s address and key are added to the app.</p>';
    } else if (!sb) {
      h += msg + '<p class="muted">Loading\u2026</p>';
    } else if (user) {
      h += renderProfile(msg);
      if (acctView === 'avatar' || acctView === 'photo') { el.innerHTML = h; bindFile('pphoto', uploadMyPhoto); return; }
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
        '<p class="muted small" style="margin-top:14px">Signing in lets you send rink reports, earn icebucks and build your avatar. Your account stores your email and your profiles (names, ages and saved rinks). Without signing in, everything stays on this device.</p>';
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

  // ---------- Player profile: username, avatar, icebucks and a private photo ----------
  var me = null, rewardsCfg = null, acctView = 'main', draft = null, draftTab = 'face', myPhotoUrl = null, profMsg = '';
  var IB = '<svg class="ib" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="#bfe6ff" stroke="#3a8fd0" stroke-width="1.3"/><path d="M4.6 5.4 L7.6 4.3" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function ibs(n) { return '<span class="ibs">' + IB + n + '</span>'; }
  var REWARD_DEFAULTS = { welcome: 25, quick_report: 5, note: 10, first_at_rink: 5, photo_approved: 15, daily_cap: 60, flags_to_hide: 3 };
  function rv(k) { return rewardsCfg && rewardsCfg[k] != null ? rewardsCfg[k] : (REWARD_DEFAULTS[k] || 0); }
  function errText(err) { return (err && err.message) || 'Something went wrong. Try again.'; }
  function warn(text) { return text ? '<p class="warn" role="status">' + esc(text) + '</p>' : ''; }
  function loadMe() {
    if (!sb || !user) return Promise.resolve();
    if (!rewardsCfg) {
      sb.from('rewards').select('action,value').then(function (res) {
        if (res.error) return;
        rewardsCfg = {}; res.data.forEach(function (r) { rewardsCfg[r.action] = r.value; }); refreshAcct();
      });
    }
    loadMyPhoto();
    return sb.rpc('my_player').then(function (res) {
      if (res.error) profMsg = 'Couldn\u2019t load your profile (' + res.error.message + ').';
      else { me = res.data; profMsg = ''; }
      applySignin(); refreshAcct();
    });
  }
  function setMe(data) { if (data) me = data; applySignin(); }
  function owns(id) { var it = Avatar.ITEMS[id]; return !!it && (it.price === 0 || (!!me && me.owned.indexOf(id) !== -1)); }
  function openProfileView(view) {
    acctView = view || 'main';
    if (acctView === 'avatar') { draft = Avatar.norm(me && me.avatar); draftTab = draftTab || 'face'; }
    if (acctView === 'photo') loadMyPhoto();
    profMsg = '';
    if (acctOpen()) { renderAcct(); sheet.scrollTop = 0; } else openAccount();
  }
  function renderProfile(msg) {
    if (acctView === 'avatar' && me && me.username) return renderAvatarEditor();
    if (acctView === 'photo') return renderPhotoView();
    var h = '<h2 id="sheet-title" style="margin:0 0 10px">Your profile</h2>' + msg + warn(profMsg);
    if (!me) return h + '<p class="muted">Loading\u2026</p>';
    h += '<div class="phead"><div class="pav">' + Avatar.svg(me.avatar, { label: 'Your avatar' }) + '</div><div>' +
      (me.username ? '<div class="uname">' + esc(me.username) + '</div>' : '<div class="uname muted">No username yet</div>') +
      '<div class="bal">' + ibs(me.icebucks) + ' icebucks</div></div>' +
      (myPhotoUrl ? '<button type="button" class="pmini" data-act="pview" data-v="photo" aria-label="Your profile photo, only you can see it"><img src="' + esc(myPhotoUrl) + '" alt=""></button>' : '') + '</div>';
    if (!me.username || acctView === 'name') {
      h += '<form id="uform" class="panel" style="margin-top:12px"><label class="flabel" for="uname">' + (me.username ? 'New username' : 'Pick a username') + '</label>' +
        '<input type="text" id="uname" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(me.username || '') + '" placeholder="For example: ShinnyKing19">' +
        '<p class="muted small" style="margin:4px 0 0">3 to 20 letters or numbers; dots and underscores are OK. Others see it next to your rink reports, so keep it friendly.' +
        (me.username ? '' : ' You get ' + rv('welcome') + ' icebucks to start.') + '</p>' +
        '<div class="btnrow"><button type="submit" class="btn pri">Save username</button>' + (me.username ? '<button type="button" class="btn" data-act="pview" data-v="main">Cancel</button>' : '') + '</div></form>';
    } else {
      h += '<div class="btnrow"><button type="button" class="btn pri" data-act="pview" data-v="avatar">Change my look</button>' +
        '<button type="button" class="btn" data-act="pview" data-v="name">Edit username</button>' +
        '<button type="button" class="btn" data-act="pview" data-v="photo">Profile photo</button></div>';
    }
    if (me.admin) h += '<div class="btnrow"><button type="button" class="btn" data-act="review">Review reports and photos</button></div>';
    h += '<h3 style="margin-top:18px">Earn icebucks</h3><ul class="earn">' +
      '<li><span>Send a rink report</span>' + ibs('+' + rv('quick_report')) + '</li>' +
      '<li><span>Add a note of 20 or more characters</span>' + ibs('+' + rv('note')) + '</li>' +
      '<li><span>Your first report at a rink</span>' + ibs('+' + rv('first_at_rink')) + '</li>' +
      '<li><span>Your photo gets approved</span>' + ibs('+' + rv('photo_approved')) + '</li></ul>' +
      '<p class="muted small" style="margin:4px 0 0">Up to ' + rv('daily_cap') + ' icebucks a day from reports. Spend them on your look.</p>';
    h += '<p class="small" style="margin-top:16px">Signed in as <b>' + esc(user.email || 'you') + '</b>. Your profiles and saved rinks are saved to your account.</p>' +
      '<div class="btnrow"><button type="button" class="btn" data-act="signout">Sign out</button><button type="button" class="btn" data-act="closesheet">Close</button></div>';
    return h;
  }
  function saveUsername() {
    var input = document.getElementById('uname'), btn = document.querySelector('#uform button[type=submit]');
    btn.disabled = true; btn.textContent = 'Saving\u2026';
    sb.rpc('set_username', { p_name: input.value.trim() }).then(function (res) {
      if (res.error) profMsg = res.error.message;
      else { setMe(res.data); profMsg = ''; acctView = 'main'; }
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
      h += '<p class="small" style="margin:0 0 6px">Not yours yet: ' + need.map(function (it) { return esc(it.name) + ' (' + it.price + ')'; }).join(', ') + '</p>';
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
      setMe(res.data); acctView = 'main'; profMsg = ''; renderAcct(); sheet.scrollTop = 0;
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
  function reportTags(r) {
    var t = [];
    if (r.ice) t.push('Ice: ' + ICE[r.ice]);
    if (r.crowd) t.push(CROWD[r.crowd]);
    if (r.open_status) t.push(OPEN[r.open_status]);
    return t;
  }
  function reportsBlock(id) {
    setTimeout(function () { loadReports(id); }, 0);
    return '<section class="reps" id="reps" data-rink="' + esc(id) + '"><div class="rephead"><h2>Rink reports</h2>' +
      '<button type="button" class="btn pri small" data-act="report" data-id="' + esc(id) + '">Report this rink</button></div>' +
      '<div id="replist"><p class="muted small">Loading reports\u2026</p></div></section>';
  }
  function loadReports(id, force) {
    var c = repCache[id];
    if (c && !force && Date.now() - c.at < 60000) { drawReports(id); return; }
    var ready = sb ? Promise.resolve() : startAuth();
    ready.then(function () {
      var since = new Date(Date.now() - 7 * 86400000).toISOString();
      return sb.from('reports').select('id,user_id,ice,crowd,open_status,note,photo_path,photo_status,hidden,created_at,players(username,avatar)')
        .eq('rink_id', id).gte('created_at', since).order('created_at', { ascending: false }).limit(30);
    }).then(function (res) {
      if (res.error) throw res.error;
      var entry = { at: Date.now(), list: res.data, urls: {} };
      repCache[id] = entry;
      var paths = res.data.filter(function (r) { return r.photo_path && (r.photo_status === 'approved' || (user && r.user_id === user.id && r.photo_status === 'pending')); })
        .map(function (r) { return r.photo_path; });
      if (!paths.length) return;
      return sb.storage.from('report-photos').createSignedUrls(paths, 3600).then(function (s) {
        (s.data || []).forEach(function (x) { if (x.signedUrl) entry.urls[x.path] = x.signedUrl; });
      });
    }).then(function () { drawReports(id); }, function (err) {
      var el = document.getElementById('replist');
      if (el) el.innerHTML = '<p class="muted small">Reports couldn\u2019t load: ' + esc(errText(err)) + '</p>';
    });
  }
  function drawReports(id) {
    var el = document.getElementById('replist'), box = document.getElementById('reps'), c = repCache[id];
    if (!el || !box || box.dataset.rink !== id || !c) return;
    if (!c.list.length) { el.innerHTML = '<p class="muted small">No reports this week. Be the first: it earns icebucks.</p>'; return; }
    var row = function (r) { return repRow(r, c.urls); };
    var first = c.list.slice(0, 3), rest = c.list.slice(3);
    el.innerHTML = '<div class="list">' + first.map(row).join('') + '</div>' +
      (rest.length ? '<details class="more"><summary>Older reports (' + rest.length + ')</summary><div class="list">' + rest.map(row).join('') + '</div></details>' : '');
  }
  function repRow(r, urls) {
    var p = r.players || {}, mine = !!user && r.user_id === user.id, url = r.photo_path && urls[r.photo_path];
    var tags = reportTags(r).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; });
    if (mine && r.hidden) tags.push('<span class="tag wn">Hidden after flags</span>');
    if (mine && r.photo_status === 'pending') tags.push('<span class="tag wn">Photo waiting for approval</span>');
    if (mine && r.photo_status === 'rejected') tags.push('<span class="tag wn">Photo not approved</span>');
    return '<div class="rep"><div class="repav">' + Avatar.svg(p.avatar) + '</div><div class="repbody">' +
      '<div class="repby"><b>' + esc(p.username || 'Skater') + '</b> <span class="muted small">' + ago(r.created_at) + '</span></div>' +
      (tags.length ? '<div class="tg">' + tags.join('') + '</div>' : '') +
      (r.note ? '<p class="repnote">' + esc(r.note) + '</p>' : '') +
      (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener"><img class="rphoto" src="' + esc(url) + '" alt="Photo from this report" loading="lazy"></a>' : '') +
      '<div class="repact">' + (mine ? '<button type="button" class="linkbtn" data-act="repdel" data-id="' + r.id + '">Delete</button>'
        : '<button type="button" class="linkbtn mutedbtn" data-act="flag" data-id="' + r.id + '">Flag</button>') + '</div></div></div>';
  }
  // Listens on the file picker itself, so a photo chosen while the screen redraws isn't lost.
  function bindFile(id, fn) {
    var input = document.getElementById(id);
    if (input) input.addEventListener('change', function () { if (input.files && input.files[0]) fn(input.files[0]); });
  }
  function openReportForm(id) {
    var go = function () {
      if (!user) { profMsg = ''; openAccount(); return; }
      if (!me) { loadMe().then(function () { if (me) go(); }); return; }
      if (!me.username) { acctView = 'main'; profMsg = 'Pick a username first. Then you can send rink reports and earn icebucks.'; openAccount(); return; }
      repDraft = { rink: id, ice: null, crowd: null, open: null, note: '', photo: null, photoUrl: null, more: false, sent: null, busy: false, err: '' };
      document.getElementById('sheet-body').innerHTML = '<div id="repform"></div>';
      if (!sheet.open) { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
      drawReportForm();
    };
    if (!sb) startAuth().then(go, function () { openAccount(); }); else go();
  }
  function estimate() { return rv('quick_report') + (repDraft.note.trim().length >= 20 ? rv('note') : 0); }
  function noteHint() {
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
      el.innerHTML = '<h2 id="sheet-title" style="margin:0 0 8px">Thanks for the report!</h2>' +
        (s.earned > 0 ? '<p class="earned">' + ibs('+' + s.earned) + ' icebucks</p>' : '<p>You\u2019ve earned the most icebucks for today, but your report still helps other skaters.</p>') +
        (s.photo_pending ? '<p class="muted small">Your photo shows once it\u2019s approved. You\u2019ll get ' + rv('photo_approved') + ' more icebucks then.</p>' : '') +
        '<p class="small">You have ' + ibs(me.icebucks) + ' icebucks.</p>' +
        '<div class="btnrow"><button type="button" class="btn pri" data-act="pview" data-v="avatar">Spend icebucks</button><button type="button" class="btn" data-act="closesheet">Done</button></div>';
      return;
    }
    el.innerHTML = '<h2 id="sheet-title" style="margin:0">Rink report</h2><p class="muted small" style="margin:2px 0 12px">' + esc(r ? r.name : '') + '. Tap what you see, then send.</p>' + warn(d.err) +
      tagGroup('ice', 'Ice', ICE) + tagGroup('crowd', 'How busy', CROWD) + tagGroup('open', 'Is it open?', OPEN) +
      '<details class="more" id="repmore"' + (d.more || d.note || d.photo ? ' open' : '') + '><summary>Add a note or photo for more icebucks</summary>' +
      '<label class="flabel" for="repnote" style="margin-top:8px">Note</label><textarea id="repnote" maxlength="500" placeholder="For example: Nets are out and the ice was just flooded">' + esc(d.note) + '</textarea>' +
      '<p class="muted small" id="rephint" style="margin:4px 0 12px">' + noteHint() + '</p>' +
      '<span class="flabel">Photo</span>' +
      (d.photoUrl ? '<div class="rphotoprev"><img src="' + d.photoUrl + '" alt="Your photo"><button type="button" class="btn small" data-act="repphotodel">Remove photo</button></div>'
        : '<label class="btn small"><input type="file" accept="image/*" id="repphoto" hidden>Add a photo</label>') +
      '<p class="muted small" style="margin:6px 0 0">Photos show once they\u2019re approved (+' + rv('photo_approved') + ' icebucks). Show the rink, not people: no faces of people you don\u2019t know.</p></details>' +
      '<div class="btnrow"><button type="button" class="btn pri" id="repsend" data-act="repsend"' + (d.busy ? ' disabled' : '') + '>' +
      (d.busy ? 'Sending\u2026' : 'Send report ' + ibs('+' + estimate())) + '</button><button type="button" class="btn" data-act="closesheet">Cancel</button></div>';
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
      if (document.getElementById('reps')) loadReports(d.rink, true);
    }).catch(function (err) { d.busy = false; d.err = errText(err); drawReportForm(); });
  }
  function flagReport(btn) {
    if (!user) { openAccount(); return; }
    if (!confirm('Flag this report as rude or inappropriate? Reports flagged by a few people are hidden until they\u2019re checked.')) return;
    sb.rpc('flag_report', { p_id: +btn.dataset.id }).then(function (res) {
      btn.outerHTML = '<span class="muted small">' + (res.error ? esc(res.error.message) : 'Flagged. Thanks for letting us know.') + '</span>';
    });
  }
  function deleteReport(btn) {
    if (!confirm('Delete your report?')) return;
    var id = +btn.dataset.id, rink = (document.getElementById('reps') || {}).dataset;
    var r = null;
    Object.keys(repCache).forEach(function (k) { repCache[k].list.forEach(function (x) { if (x.id === id) r = x; }); });
    sb.rpc('delete_my_report', { p_id: id }).then(function (res) {
      if (res.error) { alert(res.error.message); return; }
      if (r && r.photo_path) sb.storage.from('report-photos').remove([r.photo_path]);
      if (rink) loadReports(rink.rink, true);
    });
  }

  // ---------- Review queue (app owner only) ----------
  var reviewList = [], reviewUrls = {};
  function openReview() {
    document.getElementById('sheet-body').innerHTML = '<div id="review"><h2 id="sheet-title">Review</h2><p class="muted">Loading\u2026</p></div>';
    if (!sheet.open) { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
    sb.rpc('review_queue').then(function (res) {
      if (res.error) throw res.error;
      reviewList = res.data || [];
      var paths = reviewList.filter(function (r) { return r.photo_path && r.photo_status === 'pending'; }).map(function (r) { return r.photo_path; });
      if (!paths.length) return;
      return sb.storage.from('report-photos').createSignedUrls(paths, 3600).then(function (s) {
        (s.data || []).forEach(function (x) { if (x.signedUrl) reviewUrls[x.path] = x.signedUrl; });
      });
    }).then(drawReview, function (err) {
      document.getElementById('review').innerHTML = '<h2 id="sheet-title">Review</h2>' + warn(errText(err));
    });
  }
  function drawReview() {
    var el = document.getElementById('review');
    if (!el) return;
    var h = '<h2 id="sheet-title" style="margin:0 0 4px">Review reports and photos</h2>' +
      '<p class="muted small" style="margin:0 0 12px">Photos stay hidden until you approve them. Reports flagged by ' + rv('flags_to_hide') + ' people are hidden until you choose.</p>';
    if (!reviewList.length) h += '<p>All caught up. Nothing to review.</p>';
    reviewList.forEach(function (r) {
      var rk = rinks[r.rink_id], url = reviewUrls[r.photo_path];
      var flagged = r.flags > 0 && !r.reviewed;
      h += '<div class="panel rvitem"><div class="repby"><b>' + esc(r.username) + '</b> <span class="muted small">' + ago(r.created_at) + ' at ' + esc(rk ? rk.name : r.rink_id) + '</span></div>' +
        '<div class="tg">' + reportTags(r).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') +
        (flagged ? '<span class="tag wn">' + (r.hidden ? 'Hidden after ' : 'Flagged by ') + r.flags + (r.flags === 1 ? ' person' : ' people') + '</span>' : '') + '</div>' +
        (r.note ? '<p class="repnote">' + esc(r.note) + '</p>' : '') +
        (r.photo_status === 'pending' ? (url ? '<img class="rphoto big" src="' + esc(url) + '" alt="Photo waiting for approval">' : '<p class="muted small">Photo couldn\u2019t load.</p>') +
          '<div class="btnrow"><button type="button" class="btn pri small" data-act="rvphoto" data-id="' + r.id + '" data-v="1">Approve photo</button>' +
          '<button type="button" class="btn small" data-act="rvphoto" data-id="' + r.id + '" data-v="0">Reject photo</button></div>' : '') +
        (flagged ? '<div class="btnrow"><button type="button" class="btn small" data-act="rvmod" data-id="' + r.id + '" data-v="0">Keep report</button>' +
          '<button type="button" class="btn small" data-act="rvmod" data-id="' + r.id + '" data-v="1">Hide report</button></div>' : '') + '</div>';
    });
    el.innerHTML = h + '<div class="btnrow"><button type="button" class="btn" data-act="pview" data-v="main">Back to profile</button></div>';
  }
  function reviewAct(btn, kind) {
    var id = +btn.dataset.id, yes = btn.dataset.v === '1', r = reviewList.filter(function (x) { return x.id === id; })[0];
    btn.disabled = true;
    var call = kind === 'photo' ? sb.rpc('review_photo', { p_id: id, p_approve: yes }) : sb.rpc('moderate_report', { p_id: id, p_hide: yes });
    call.then(function (res) {
      if (res.error) { alert(res.error.message); btn.disabled = false; return; }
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
      (amenText(r) ? '<p class="small amen">' + esc(amenText(r)) + '</p>' : '') +
      (r.ttc ? '<p class="muted small">TTC: ' + esc(r.ttc) + '</p>' : '') +
      (signinOn && SB_URL ? reportsBlock(id) + '<h2 class="schedh">Schedule</h2>' : '') +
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
      (signinOn && SB_URL ? '<button type="button" class="btn" data-act="report" data-id="' + esc(r.id) + '">Report rink</button>' : '') +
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
  function darkMode() { return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
  // Map views. Satellite pictures come from Esri's free World Imagery service, with street and place names on top.
  var OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  var VIEWS = {
    map: function () { return [L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM })]; },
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
        map.on('zoomend', function () { map.getContainer().classList.toggle('far', map.getZoom() < 13); });
        map.getContainer().classList.toggle('far', map.getZoom() < 13);
        setMapView(mapView);
      }
      drawMarkers();
      loadWeather();
      if (signinOn && SB_URL) loadMapReports();
      setTimeout(function () { map.invalidateSize(); }, 0);
    }, function () {
      var m = document.getElementById('mapmsg');
      m.hidden = false; m.textContent = 'The map couldn\u2019t load. Check your connection, or use Find to browse rinks.';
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
    layer.clearLayers();
    rinkList.forEach(function (r) {
      if (r.lat == null || !settingOk(r, F.setting)) return;
      var S = rinkStatus(r, t);
      if (F.kinds.length && !S.n) return;
      var rep = mapReports[r.id];
      var icon = L.divIcon({
        className: 'rpin st-' + S.st + (r.type === 'indoor' ? ' in' : ''),
        html: '<i></i>' + (S.label ? '<b>' + esc(S.label) + '</b>' : '') + (rep && rep.ice ? '<u class="ice-' + rep.ice + '"></u>' : ''),
        iconSize: [18, 18], iconAnchor: [9, 9], popupAnchor: [0, -10]
      });
      var m = L.marker([r.lat, r.lng], { icon: icon, title: r.name, zIndexOffset: { on: 900, today: 600, later: 300, none: 0 }[S.st] });
      m.bindPopup(function () { return rinkPopup(r); }, { maxWidth: 280, autoPanPaddingTopLeft: [10, 125], autoPanPaddingBottomRight: [10, 20] });
      layer.addLayer(m);
    });
    if (loc) {
      if (meMarker) meMarker.remove();
      meMarker = L.circleMarker([loc.lat, loc.lng], { radius: 7, weight: 3, color: '#fff', fillColor: cssVar('--red'), fillOpacity: 1 }).addTo(map).bindPopup('You are here');
    }
  }
  var AMEN = { washroom: 'Washrooms', change: 'Change rooms', house: 'Fieldhouse', parking: 'Parking', trail: 'Skating trail', proshop: 'Pro shop', accessible: 'Accessible', partacc: 'Partly accessible' };
  function amenText(r) {
    return (r.amen || []).map(function (k) { return AMEN[k]; }).filter(Boolean).join(' \u00b7 ');
  }
  function rinkPopup(r) {
    var t = now(), S = rinkStatus(r, t), n = S.n, h = '<b>' + esc(r.name) + '</b><br><span class="muted">' + esc(TYPE[r.type] || 'Rink') + (distOf(r) != null ? ', ' + fmtKm(distOf(r)) : '') + '</span>';
    if (!n) h += '<p class="pp">No upcoming sessions' + pickNote() + '</p>';
    else if (S.st === 'on') h += '<p class="pp"><span class="badge on">On now</span> ' + esc(cleanName(n.a.name)) + ', until ' + fmtTime(n.e) + '</p>';
    else h += '<p class="pp">Next: ' + esc(cleanName(n.a.name)) + ', ' + esc(dayName(n.d, t.date)) + ' ' + fmtTime(n.s) + '</p>';
    if (amenText(r)) h += '<p class="pp small">' + esc(amenText(r)) + '</p>';
    if (r.ttc) h += '<p class="pp small muted">TTC: ' + esc(r.ttc) + '</p>';
    var rep = mapReports[r.id];
    if (rep) h += '<p class="pp small"><span class="muted">Report ' + esc(ago(rep.created_at)) + ':</span> ' + reportTags(rep).map(esc).join(' \u00b7 ') + '</p>';
    return h + '<p class="pp"><a href="#rink-' + encodeURIComponent(r.id) + '">See schedule</a> \u00b7 <a href="' + directions(r) + '" target="_blank" rel="noopener">Directions</a></p>';
  }

  // Latest rink report per rink in the last day (people with sign-in only, while it's being tested).
  var mapReports = {}, mapReportsAt = 0;
  function loadMapReports() {
    if (Date.now() - mapReportsAt < 120000) return;
    mapReportsAt = Date.now();
    (sb ? Promise.resolve() : startAuth()).then(function () {
      var since = new Date(Date.now() - 86400000).toISOString();
      return sb.from('reports').select('rink_id,ice,crowd,open_status,hidden,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(500);
    }).then(function (res) {
      if (res.error) throw res.error;
      var latest = {};
      res.data.forEach(function (x) { if (!x.hidden && !latest[x.rink_id]) latest[x.rink_id] = x; });
      mapReports = latest;
      drawMarkers();
    }, function () { mapReportsAt = 0; });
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
        (wet || w.t >= 8 ? '<br><b>Rain or mild weather can close outdoor rinks.</b> <a href="' + STATUS_URL + '" target="_blank" rel="noopener">Check closures</a>' : '') +
        '<br><span class="muted">Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></span></div>';
    }
    wxBox.innerHTML = h;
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
      case 'mapview': setMapView(b.dataset.v); return;
      case 'wx': wxOpen = !wxOpen; var wc = store.get('rr:wx', null); if (wc) drawWeather(wc.w); return;
      case 'share': share(rinks[b.dataset.id]); return;
      case 'owner': openOwner(); return;
      case 'profile': useProfile(b.dataset.id); saveProfiles(); mineDay = null; rerender(); window.scrollTo(0, keepScroll); return;
      case 'padd': openProfile(true); return;
      case 'pedit': openProfile(false); return;
      case 'pdel': deleteProfile(); return;
      case 'account': acctView = 'main'; profMsg = ''; openAccount(); return;
      case 'pview': openProfileView(b.dataset.v); return;
      case 'avtab': draftTab = b.dataset.v; avRedraw(); return;
      case 'avset':
        draft[b.dataset.k] = /^(bg|skin|hairColor|color|jersey)$/.test(b.dataset.k) ? +b.dataset.v : b.dataset.v;
        if (b.dataset.k === 'patch' && b.dataset.v !== 'patch-none' && !Avatar.isJersey(draft.body)) draft.body = 'body-jersey';
        avRedraw(); return;
      case 'avsave': saveLook(); return;
      case 'photodel': if (confirm('Remove your profile photo?')) deleteMyPhoto(); return;
      case 'review': openReview(); return;
      case 'rvphoto': reviewAct(b, 'photo'); return;
      case 'rvmod': reviewAct(b, 'mod'); return;
      case 'report': openReportForm(b.dataset.id); return;
      case 'reptag': repDraft[b.dataset.k] = repDraft[b.dataset.k] === b.dataset.v ? null : b.dataset.v; repDraft.err = ''; drawReportForm(); return;
      case 'repsend': sendReport(); return;
      case 'repphotodel': repDraft.photo = null; if (repDraft.photoUrl) URL.revokeObjectURL(repDraft.photoUrl); repDraft.photoUrl = null; drawReportForm(); return;
      case 'flag': flagReport(b); return;
      case 'repdel': deleteReport(b); return;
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
    if (e.target.id === 'uform') { e.preventDefault(); if (sb) saveUsername(); }
  });
  document.addEventListener('input', function (e) {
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
      if (send && !repDraft.busy) send.innerHTML = 'Send report ' + ibs('+' + estimate());
      return;
    }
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
