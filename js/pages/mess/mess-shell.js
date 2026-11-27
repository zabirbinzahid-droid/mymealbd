// mess-shell.js — v11: fixed desktop layout (uses .sb/.main CSS classes), all bugs fixed

import { db } from '../../firebase.js';
import { logout, LOCAL_VERSION } from '../../auth.js';
import { toast, ld, uld, escapeHtml as _e, t, tf } from '../../utils.js';
import { isPaid, isPlanExpired, showUpgradeModal, getFreeTrialDaysLeft, getAccessLockInfo } from '../../plan.js';
import { getCachedAppConfig } from '../../app-config-cache.js';
import { watchInactivityForMess } from '../../mess-data-cache.js';
import { BRAND_LOGO_BASE64 } from '../../brand-logo.js';
import {
  doc, getDoc, onSnapshot, collection, query, where
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export let messId       = null;
export let messData     = null;
// ডিফল্ট বেলার নাম (সকাল/দুপুর/রাত) ভাষা অনুযায়ী দেখানোর জন্য — অ্যাডমিন নিজে অন্য নাম দিলে সেটা যেমন আছে তেমনই থাকে
const _SLOT_DEFAULTS = {
  'সকাল':'home_default_morning', 'দুপুর':'home_default_noon', 'রাত':'home_default_night',
  'Morning':'home_default_morning', 'Noon':'home_default_noon', 'Night':'home_default_night',
};
function _localizeSlots(s) {
  if (!s || !Array.isArray(s.slots)) return s;
  return { ...s, slots: s.slots.map(n => _SLOT_DEFAULTS[n] ? t(_SLOT_DEFAULTS[n]) : n) };
}
export let messSettings = { slots:['সকাল','দুপুর','রাত'], cutoffHour:10, maxMealsPerDay:3, lang:'bn' };
export let myMessRole   = null;
let _accessLocked = false;

export const isMessAdmin   = () => myMessRole === 'mess-admin';
export const isMessCoAdmin = () => ['mess-admin','mess-co-admin'].includes(myMessRole);

const NAV = [
  { id:'home',        ico:'🏠', lbl:'হোম', key:'nav_home' },
  { id:'meal',        ico:'🍚', lbl:'মিল এন্ট্রি', key:'nav_meal' },
  { id:'bazar',       ico:'🛒', lbl:'বাজার হিসাব', key:'nav_bazar' },
  { id:'deposit',     ico:'💰', lbl:'জমা', key:'nav_deposit' },
  { id:'report',      ico:'📊', lbl:'রিপোর্ট / আমার রিপোর্ট', key:'nav_report' },
  { id:'notice',      ico:'📢', lbl:'নোটিশ বোর্ড', key:'nav_notice' },
  { id:'poll',        ico:'🗳️', lbl:'Meal Poll', key:'nav_poll' },
  { id:'requests',    ico:'✅', lbl:'অনুমোদন', key:'nav_requests', badge:true },
  { id:'members',     ico:'👥', lbl:'সদস্য', key:'nav_members' },
  { id:'rent',        ico:'🏡', lbl:'বাড়ি ভাড়া', key:'nav_rent' },
  { id:'month-close', ico:'🔒', lbl:'মাস সমাপ্তি', key:'nav_monthclose', adminOnly:true },
  { id:'activity-log',ico:'🧾', lbl:'কার্যক্রম লগ', key:'nav_activitylog', coAdminOnly:true },
  { id:'profile',     ico:'👤', lbl:'আমার প্রোফাইল', key:'nav_profile' },
  { id:'billing',     ico:'💳', lbl:'বিলিং', key:'nav_billing', adminOnly:true },
  { id:'contact',     ico:'📩', lbl:'Contact Us', key:'nav_contact' },
  { id:'help',        ico:'❓', lbl:'Help / FAQ', key:'nav_help' },
  { id:'settings',    ico:'⚙️', lbl:'সেটিংস', key:'nav_settings', adminOnly:true },
  { id:'bua-view',    ico:'🍚', lbl:'আজকের মিল', key:'nav_buaview' },
];

const FILE_MAP = {
  'home':'home','meal':'meal','bazar':'bazar','deposit':'deposit',
  'report':'report','notice':'notice','poll':'poll',
  'requests':'requests','members':'members','rent':'rent',
  'month-close':'month-close','profile':'profile','settings':'settings',
  'billing':'billing','activity-log':'activity-log',
  'contact':'contact','help':'help','bua-view':'bua-view',
};

let _profile = null;

export async function render(root, { profile }) {
  _profile  = profile;
  messId    = profile.currentMessId;

  // ✅ app অনেকক্ষণ ব্যাকগ্রাউন্ডে থাকার পর ফিরলে (visibilitychange) mess-এর
  // cache invalidate হবে — যাতে অন্য member-এর ততক্ষণে করা meal/bazar/
  // deposit এন্ট্রি বেশিক্ষণ চোখে না পড়া থেকে বাঁচা যায়। মাত্র একবারই bind হয়।
  if (messId) watchInactivityForMess(messId);

  // ✅ boot-time prefetch — messId জানার সাথে সাথেই Home-এর ডেটা আনা শুরু,
  // mess context (settings/role) লোড হওয়ার জন্য অপেক্ষা না করেই সমান্তরালে।
  // পরে navigate('home') এ এই promise-টা home.js কে পাস করে দেওয়া হয়।
  const _homePreload = messId
    ? import('./home.js').then(m => m.preloadHomeData(messId, new Date().getFullYear(), new Date().getMonth())).catch(()=>null)
    : null;

  ld(t('mess_shell_226'));
  await _loadMessContext();
  uld();

  document.body.style.margin  = '0';
  document.body.style.padding = '0';
  root.style.cssText = 'display:block;width:100%';

  root.innerHTML = `
<!-- Sidebar uses global .sb class so CSS media queries work -->
<div class="sb" id="mess-sb" style="position:fixed;top:0;left:0;bottom:0;width:228px;background:#011a0e;display:flex;flex-direction:column;z-index:100;box-shadow:2px 0 16px rgba(0,0,0,.18)">
  <div class="sb-logo">
    <div class="ic">🍽</div>
    <div class="brand" style="min-width:0">
      <h2 id="sb-mess-name">${_e(messData?.name||t('members_221'))}${isPlanExpired(messData)
        ? '<span style="font-size:9px;background:#fef3c7;color:#92400e;border-radius:4px;padding:2px 6px;margin-left:6px;font-weight:700;display:inline-block">⚠️ Expired</span>'
        : ''}</h2>
      <p id="sb-mess-addr">${_e(messData?.address||'')}</p>
    </div>
  </div>
  <div class="sb-user">
    <div class="sb-av">
      ${profile.avatar?`<img src="${_e(profile.avatar)}" alt=""/>`:(profile.name||'?')[0].toUpperCase()}
    </div>
    <div class="sb-info" style="min-width:0">
      <div class="uname">${_e(profile.name||profile.email)}</div>
      <div class="ubadge">${_roleBadge(myMessRole)}</div>
    </div>
  </div>
  <nav class="sb-nav" id="mess-nav">
    ${_renderNav()}
  </nav>
  <div class="sb-foot">
    <button class="nl" id="btn-logout">
      <span class="ico">🚪</span><span id="mess-logout-lbl">${t('nav_logout')}</span>
    </button>
    <div class="sb-credits">
      My Meal BD v${LOCAL_VERSION}
      ${isPlanExpired(messData)
        ? ' · <span style="color:#f59e0b;font-weight:700">⚠️ Plan Expired</span>'
        : isPaid(messData) ? '' :
          (() => { const d = getFreeTrialDaysLeft(messData);
            return ` · <span style="color:#86efac">${tf('mess_shell_228',{0:(d!=null?` ${tf('mess_shell_227',{0:(d)})}`:'')})}</span>`; })()}
    </div>
    ${isPlanExpired(messData) ? `
    <div style="margin-top:8px;padding:8px;background:#fef3c720;border:1px solid #f59e0b40;
      border-radius:8px;text-align:center">
      <p style="font-size:10px;color:#fbbf24;line-height:1.5;margin-bottom:5px">
        ⚠️ ${!isPaid(messData) ? t('mess_shell_229') : t('mess_shell_230')}
      </p>
      <button class="sb-upgrade-btn" style="background:#f59e0b;border:none;color:#1a1a1a;
        font-size:10px;font-weight:700;padding:5px 14px;border-radius:14px;cursor:pointer;
        font-family:inherit">${!isPaid(messData) ? t('mess_shell_231') : t('mess_shell_232')}</button>
    </div>` : !isPaid(messData) ? `
    <div style="margin-top:8px;padding:8px;background:#1f7a4520;border-radius:8px;
      text-align:center">
      <p style="font-size:10px;color:#86efac;line-height:1.5;margin-bottom:5px">
        🎯 ${(() => { const d = getFreeTrialDaysLeft(messData);
          return d!=null ? `${tf('mess_shell_233',{0:(d)})}` : t('mess_shell_234'); })()}
      </p>
      <button class="sb-upgrade-btn" style="background:none;border:1px solid #4ade80;
        color:#4ade80;font-size:10px;font-weight:700;padding:5px 14px;border-radius:14px;
        cursor:pointer;font-family:inherit">${t('mess_shell_231')}</button>
    </div>` : ''}
    <div style="display:flex;align-items:center;justify-content:center;gap:5px;margin-top:8px;opacity:.6">
      <img src="${BRAND_LOGO_BASE64}" alt="EXIT EXCIT" style="width:13px;height:13px;border-radius:3px"/>
      <span style="font-size:9px;color:#c8e6d0">Powered by EXIT EXCIT</span>
    </div>
  </div>
</div>

<div class="sb-overlay" id="mess-overlay"></div>

<!-- Main uses global .main class so CSS media queries work -->
<div class="main" id="mess-main" style="margin-left:228px;width:calc(100% - 228px);min-height:100vh;display:flex;flex-direction:column">
  <div class="topbar" id="mess-topbar">
    <button class="hbtn" id="mess-hbtn">☰</button>
    <span class="tbtit" id="mess-title">${t('mess_shell_235')}</span>
    <div id="mess-ctrl" style="display:flex;align-items:center;gap:5px;margin-left:auto"></div>
  </div>
  <div class="page" id="mess-page">
    <div style="padding:40px;text-align:center;color:#4a7055">${t('auth_10')}</div>
  </div>
</div>`;

  document.getElementById('btn-logout').addEventListener('click', ()=> logout());
  document.getElementById('mess-hbtn').addEventListener('click', ()=>{
    document.getElementById('mess-sb').classList.add('open');
    document.getElementById('mess-overlay').classList.add('on');
  });
  document.getElementById('mess-overlay').addEventListener('click', ()=>{
    document.getElementById('mess-sb').classList.remove('open');
    document.getElementById('mess-overlay').classList.remove('on');
  });
  document.getElementById('mess-nav').addEventListener('click', e=>{
    const btn = e.target.closest('[data-page]');
    if (btn) navigate(btn.dataset.page);
  });
  document.querySelector('.sb-foot')?.addEventListener('click', e=>{
    if (e.target.closest('.sb-upgrade-btn')) showUpgradeModal(messId, _profile, messData);
  });

  window.removeEventListener('mm:navigate', _onNav);
  window.addEventListener('mm:navigate', _onNav);
  window.removeEventListener('popstate', _onPopState);
  window.addEventListener('popstate', _onPopState);
  window.removeEventListener('hashchange', _onHashChange);
  window.addEventListener('hashchange', _onHashChange);
  window.removeEventListener('mm:langchange', _onLangChange);
  window.addEventListener('mm:langchange', _onLangChange);

  await navigate(myMessRole === 'bua' ? 'bua-view' : 'home', { homePreload: _homePreload });
  _watchBadge();
  if (myMessRole !== 'bua') _prefetchLikelyPages();
}

// ✅ Next-page prefetch — home লোড হওয়ার পর idle সময়ে সবচেয়ে বেশি ব্যবহৃত
// পেজগুলোর JS module ব্যাকগ্রাউন্ডে ডাউনলোড করে রাখে (browser এর module cache এ),
// যাতে ইউজার ক্লিক করার সাথে সাথেই খুলে যায় — নতুন করে নেটওয়ার্ক রাউন্ড-ট্রিপ লাগে না।
function _prefetchLikelyPages() {
  const likely = ['meal','bazar','deposit','report'];
  const run = () => {
    likely.forEach(id => {
      const file = FILE_MAP[id] || id;
      import(`./${file}.js`).catch(()=>{});
    });
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}

function _renderLockedMessage() {
  NAV.forEach(n=>document.getElementById(`nl-${n.id}`)?.classList.remove('active'));
  const title = document.getElementById('mess-title');
  if (title) title.textContent = t('mess_shell_236');
  document.getElementById('mess-sb')?.classList.remove('open');
  document.getElementById('mess-overlay')?.classList.remove('on');
  const ctrl = document.getElementById('mess-ctrl');
  if (ctrl) ctrl.innerHTML = '';
  const page = document.getElementById('mess-page');
  if (!page) return;
  page.innerHTML = `
<div style="padding:40px 20px;text-align:center">
  <p style="font-size:32px;margin-bottom:10px">🔒</p>
  <p style="font-size:15px;font-weight:700;color:var(--ink);margin-bottom:8px">${t('mess_shell_237')}</p>
  <p style="font-size:13px;color:var(--ink3);line-height:1.6">
    ${t('mess_shell_238')}
  </p>
</div>`;
}

function _onNav(e) { navigate(e.detail.page, e.detail.params); }

// ✅ router.js অন্য কোনো top-level পেজে (legal/login/adminShell) সরে যাওয়ার
// আগে এটা কল করে — নাহলে এই window-level listener গুলো লেগে থেকে যায় এবং
// পরের hashchange/popstate ইভেন্টে ভুলভাবে আবার mess-shell এর DOM
// রিফ্রেশ করার চেষ্টা করে (যেটা তখন আর DOM-এ নেই) — এটাই ছিল
// Privacy/Terms পেজ থেকে "ফিরে যান" বাটন ঠিকভাবে কাজ না করার আসল কারণ।
export function unmount() {
  window.removeEventListener('mm:navigate', _onNav);
  window.removeEventListener('popstate', _onPopState);
  window.removeEventListener('hashchange', _onHashChange);
  window.removeEventListener('mm:langchange', _onLangChange);
}

// ✅ Android/browser Back বাটন হ্যান্ডলার — history-তে ফিরে যাওয়া state
// অনুযায়ী সেই পেজে navigate করে (নতুন history entry push না করে, তাই লুপ হবে না)
function _onPopState(e) {
  const hash = location.hash.slice(1);
  if (hash === 'privacy' || hash === 'terms' || hash === 'manual') return; // router.js handles এই পাবলিক পেজ
  const page = e.state?.mmPage || hash || (myMessRole==='bua' ? 'bua-view' : 'home');
  navigate(page, {}, { fromPopState: true });
}

// ✅ কিছু WebView/browser এ popstate ঠিকমতো fire না করলেও hashchange নির্ভরযোগ্যভাবে
// fire করে — এটা একটা ব্যাকআপ হিসেবে রাখা হলো (একই পেজে দুইবার navigate হলেও ক্ষতি নেই)
function _onHashChange() {
  const hash = location.hash.slice(1);
  if (hash === 'privacy' || hash === 'terms' || hash === 'manual') return; // router.js হ্যান্ডেল করবে
  const page = hash || (myMessRole==='bua' ? 'bua-view' : 'home');
  navigate(page, {}, { fromPopState: true });
}

// ✅ ভাষা পরিবর্তন হলে — পুরো শেল রিসেট না করে শুধু sidebar-এর লেবেলগুলো
// আপডেট করা হয় (বর্তমান ট্যাব/অবস্থান অক্ষুণ্ণ থাকে)। বর্তমানে খোলা ট্যাবের
// ভেতরের কন্টেন্ট এখনো এই সিস্টেমে যুক্ত হয়নি — সেটা ধাপে ধাপে করা হবে।
function _onLangChange() {
  messSettings = _localizeSlots(messSettings);
  const navEl = document.getElementById('mess-nav');
  if (navEl) navEl.innerHTML = _renderNav();
  const logoutLbl = document.getElementById('mess-logout-lbl');
  if (logoutLbl) logoutLbl.textContent = t('nav_logout');
  // বর্তমানে খোলা পেজটাও নতুন ভাষায় আবার আঁকা (পেজের ভেতরের লেখাও এখন t()-এর মাধ্যমে আসে)
  if (_lastPushedPage) navigate(_lastPushedPage, {}, { fromPopState:true });
}

function _renderNav() {
  // ✅ বুয়া role — শুধু "আজকের মিল" দেখতে পারবে, বাকি সব sidebar আইটেম বাদ
  if (myMessRole === 'bua') {
    const n = NAV.find(x=>x.id==='bua-view');
    return `<button class="nl" data-page="bua-view" id="nl-bua-view">
  <span class="ico">${n.ico}</span><span>${t(n.key)}</span>
</button><div class="sb-sep"></div>`;
  }

  // ✅ Access lock — মেয়াদ/গ্রেস পিরিয়ড শেষ হলে mess-admin শুধু billing tab
  // দেখবে, বাকি সবাই কিছুই দেখবে না (navigate()-এ ব্লক-মেসেজ দেখানো হয়)
  if (_accessLocked) {
    if (!isMessAdmin()) return '';
    const n = NAV.find(x=>x.id==='billing');
    return `<button class="nl" data-page="billing" id="nl-billing">
  <span class="ico">${n.ico}</span><span>${t(n.key)}</span>
</button><div class="sb-sep"></div>`;
  }

  const groups = [
    ['home','meal','bazar'],
    ['deposit','report'],
    ['notice','poll'],
    ['requests','members'],
    ['rent'],
    ['month-close','activity-log','billing','profile','contact','help','settings'],
  ];

  return groups.map(group=>{
    const items = group.map(id=>{
      const n = NAV.find(x=>x.id===id);
      if (!n) return '';
      if (n.adminOnly && !isMessAdmin()) return '';
      if (n.coAdminOnly && !isMessCoAdmin()) return '';
      return `<button class="nl" data-page="${n.id}" id="nl-${n.id}">
  <span class="ico">${n.ico}</span><span>${t(n.key)}</span>
  ${n.badge?'<span class="bdot" id="req-badge-dot"></span>':''}
</button>`;
    }).join('');
    return items ? items+'<div class="sb-sep"></div>' : '';
  }).join('');
}

let _lastPushedPage = null;

export async function navigate(pageId, params={}, opts={}) {
  // ✅ বুয়া role অন্য কোনো পেজে যেতে পারবে না — শুধু আজকের মিল ভিউ
  if (myMessRole === 'bua' && pageId !== 'bua-view') pageId = 'bua-view';

  // ✅ Access lock — মেয়াদ/ট্রায়াল শেষ হয়ে গ্রেস পিরিয়ডও পার হয়ে গেলে মেসে
  // শুধু billing tab-ই খোলা যাবে (mess-admin-এর জন্য, যেহেতু billing এমনিতেই
  // adminOnly) — বাকি সবার জন্য একটা ব্লক-করা মেসেজ দেখাবে।
  if (_accessLocked && myMessRole !== 'bua') {
    if (isMessAdmin()) {
      if (pageId !== 'billing') pageId = 'billing';
    } else {
      _renderLockedMessage();
      return;
    }
  }

  // ✅ History API — Back বাটনে আগের পেজে ফিরে যাওয়া, Home এ থাকলে Back করলে অ্যাপ exit
  // (URL এ #pageId হ্যাশ যোগ করা হয় — এটা বেশিরভাগ WebView/browser এর back বাটন
  //  ইমপ্লিমেন্টেশনের সাথে সবচেয়ে বেশি compatible, আর ঠিকমতো কাজ করছে কিনা
  //  URL bar দেখে (থাকলে) verify করা যাবে)
  if (!opts.fromPopState) {
    const isRoot = pageId === 'home' || pageId === 'bua-view';
    const url = `${location.pathname}${location.search}#${pageId}`;
    if (isRoot) history.replaceState({ mmPage: pageId }, '', url);
    else if (pageId !== _lastPushedPage) history.pushState({ mmPage: pageId }, '', url);
  }
  _lastPushedPage = pageId;

  NAV.forEach(n=>document.getElementById(`nl-${n.id}`)?.classList.toggle('active', n.id===pageId));
  const nav   = NAV.find(n=>n.id===pageId);
  const title = document.getElementById('mess-title');
  if (title && nav) title.textContent = nav.key ? t(nav.key) : nav.lbl;

  document.getElementById('mess-sb')?.classList.remove('open');
  document.getElementById('mess-overlay')?.classList.remove('on');

  const ctrl = document.getElementById('mess-ctrl');
  if (ctrl) ctrl.innerHTML = '';

  const page = document.getElementById('mess-page');
  if (!page) return;
  page.innerHTML = `<div style="padding:40px;text-align:center;color:#4a7055">${t('auth_10')}</div>`;

  try {
    const file = FILE_MAP[pageId] || pageId;
    const mod  = await import(`./${file}.js`);
    await mod.render(page, { messId, messData, messSettings, profile:_profile, myMessRole, params });
  } catch(err) {
    console.error('Page error:', pageId, err);
    page.innerHTML = `
<div style="padding:30px;text-align:center;color:#b83030">
  <div style="font-size:28px;margin-bottom:8px">⚠️</div>
  <p style="font-size:13px;margin-bottom:12px">${_e(err.message)}</p>
  <button id="__retry-btn"
    style="height:30px;padding:0 14px;background:#f1f5f2;border:1px solid #b0ceb8;
    border-radius:6px;font-size:12px;cursor:pointer">${t('mess_shell_239')}</button>
</div>`;
    page.querySelector('#__retry-btn')?.addEventListener('click', ()=> navigate(pageId));
  }
}

async function _loadMessContext() {
  try {
    // ✅ appConfig fetch শুরু করে দিচ্ছি সবার আগে (এটা independent, exists()
    // চেক করে না, তাই parallel রাখা নিরাপদ) — কিন্তু নিচের ৩টা read
    // ⚠️ REVERTED: sequential-এ ফিরিয়ে আনা হয়েছে। এগুলো paid-gate করার
    // critical check (mess deleted / member removed হলে currentMessId
    // reset করে) — এই ধরনের destructive check-এ speed-এর সামান্য লাভের
    // চেয়ে নিশ্চিত সঠিকতা বেশি জরুরি।
    const cfgPromise = getCachedAppConfig().catch(()=>null);

    const mSnap = await getDoc(doc(db,'messes',messId));
    if (!mSnap.exists()) {
      const { updateDoc, doc:fDoc } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
      await updateDoc(fDoc(db,'users',_profile.uid), { currentMessId:null, status:'pending' });
      toast(t('mess_shell_240'),'er');
      setTimeout(()=>location.reload(), 1500);
      return;
    }
    const sSnap = await getDoc(doc(db,'messes',messId,'settings','main'));
    // ✅ Member document না থাকলে — Admin তাকে remove করে দিয়েছে
    const mbSnap = await getDoc(doc(db,'messes',messId,'members',_profile.uid));
    if (!mbSnap.exists()) {
      const { updateDoc, doc:fDoc } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
      await updateDoc(fDoc(db,'users',_profile.uid), { currentMessId:null, status:'pending' });
      toast(t('mess_shell_241'),'er');
      setTimeout(()=>location.reload(), 1500);
      return;
    }
    messData     = { id:mSnap.id, ...mSnap.data() };
    messSettings = _localizeSlots(sSnap.exists() ? sSnap.data() : messSettings);
    myMessRole   = mbSnap.data().role || 'member';

    // ✅ Access lock — মেয়াদ/ট্রায়াল শেষ হয়ে গ্রেস পিরিয়ডও পার হয়ে গেলে
    // মেসে শুধু Billing tab-ই খোলা যাবে (navigate()/renderNav() এটা ব্যবহার করে)
    try {
      const cfg = await cfgPromise;
      _accessLocked = cfg ? getAccessLockInfo(messData, cfg).isLocked : false;
    } catch { _accessLocked = false; }
  } catch(err) {
    console.error('Context error:', err);
    toast(t('mess_shell_242'),'er');
  }
}

function _watchBadge() {
  if (!isMessCoAdmin()) return;
  try {
    onSnapshot(
      query(collection(db,'messes',messId,'expenses'), where('status','==','pending')),
      snap=>document.getElementById('req-badge-dot')?.classList.toggle('show', snap.size>0)
    );
  } catch(e) {}
}

function _roleBadge(role) {
  const s={
    'mess-admin':    'font-size:9px;background:rgba(31,168,96,.2);color:#3fcf85;padding:2px 7px;border-radius:10px;font-weight:700',
    'mess-co-admin': 'font-size:9px;background:rgba(74,120,232,.2);color:#4a78e8;padding:2px 7px;border-radius:10px;font-weight:700',
    'member':        'font-size:9px;background:rgba(255,255,255,.1);color:rgba(255,255,255,.5);padding:2px 7px;border-radius:10px;font-weight:700',
    'bua':           'font-size:9px;background:rgba(245,158,11,.2);color:#fbbf24;padding:2px 7px;border-radius:10px;font-weight:700',
  };
  const l={'mess-admin':t('activity_log_131'),'mess-co-admin':t('activity_log_132'),'member':t('members_222'),'bua':t('mess_shell_243')};
  return role&&s[role]?`<span style="${s[role]}">${l[role]}</span>`:'';
}

