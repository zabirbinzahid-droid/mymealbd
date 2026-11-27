import { t } from './utils.js';
import { isPlatformCoAdmin, startVersionWatch } from './auth.js';
import { db } from './firebase.js';
import { onSnapshot, doc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const PAGE_LOADERS = {
  login:      () => import('./pages/login.js'),
  pending:    () => import('./pages/pending.js'),
  adminShell: () => import('./pages/admin/admin-shell.js'),
  messShell:  () => import('./pages/mess/mess-shell.js'),
  legal:      () => import('./pages/legal.js'),
  manual:     () => import('./pages/manual.js'),
};

let _maintUnsub = null;
let _lastAuth = { firebaseUser: null, profile: null };
let _wasPublicPage = false;
let _currentModule = null; // ✅ যে module সবশেষ mount হয়েছে — পেজ বদলানোর আগে এর unmount() কল হবে (থাকলে)

function _unmountCurrent() {
  try { _currentModule?.unmount?.(); } catch(e) { console.warn('Unmount error:', e); }
  _currentModule = null;
}

// ✅ শুধু privacy/terms/manual পেজে ঢোকা বা সেখান থেকে বেরোনোর সময়ই react
// করবে — mess-shell.js এর নিজস্ব ট্যাব-নেভিগেশন hashchange listener এর
// সাথে যাতে সংঘর্ষ না হয় (সেই ভেতরের হ্যাশ পরিবর্তনগুলো এখানে ছোঁয়া হবে না)।
const PUBLIC_INFO_PAGES = { privacy:'legal', terms:'legal', manual:'manual' };

window.addEventListener('hashchange', () => {
  const hash = location.hash.replace('#','');
  const isPublicPage = hash in PUBLIC_INFO_PAGES;
  if (isPublicPage || _wasPublicPage) {
    renderRouter(_lastAuth.firebaseUser, _lastAuth.profile);
  }
});

function startMaintenanceWatch() {
  if (_maintUnsub) _maintUnsub();
  _maintUnsub = onSnapshot(doc(db,'appConfig','main'), snap => {
    if (!snap.exists()) return;
    if (isPlatformCoAdmin()) { _hideMaintenance(); return; }
    if (snap.data().maintenanceMode) _showMaintenance(snap.data().maintenanceMsg||t('router_452'));
    else _hideMaintenance();
  }, () => {});
}

function _showMaintenance(msg) {
  if (document.getElementById('__maintenance-overlay')) {
    document.getElementById('__maintenance-msg').textContent = msg; return;
  }
  const div = document.createElement('div');
  div.id = '__maintenance-overlay';
  div.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0a1a0f;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Hind Siliguri,sans-serif;padding:32px;text-align:center';
  div.innerHTML = `<div style="font-size:56px;margin-bottom:20px">🔧</div>
<h1 style="font-size:22px;font-weight:700;color:#fff;margin-bottom:12px">${t('router_453')}</h1>
<p id="__maintenance-msg" style="font-size:15px;color:#86efac;max-width:380px;line-height:1.7;margin-bottom:28px">${msg}</p>
<div style="display:flex;align-items:center;gap:10px;background:#1f7a4520;border:1px solid #1f7a45;border-radius:12px;padding:12px 20px">
  <div style="width:8px;height:8px;border-radius:50%;background:#4ade80;animation:blink 1.5s infinite"></div>
  <span style="font-size:13px;color:#4ade80;font-weight:600">${t('router_454')}</span>
</div>
<p style="font-size:11px;color:#4ade8060;margin-top:24px">Developed by EXIT EXCIT</p>
<style>@keyframes blink{0%,100%{opacity:1}50%{opacity:.3}}</style>`;
  document.body.appendChild(div);
}

function _hideMaintenance() {
  document.getElementById('__maintenance-overlay')?.remove();
}

export async function renderRouter(firebaseUser, profile) {
  const root = document.getElementById('app');
  if (!root) return;
  _lastAuth = { firebaseUser, profile };
  startMaintenanceWatch();

  // ✅ Privacy/Terms/Manual — লগইন করা থাকুক বা না থাকুক, সব অবস্থাতেই খোলা
  // যাবে, তাই auth-gate logic এর আগেই চেক করা হচ্ছে।
  const hash = location.hash.replace('#','');
  if (hash in PUBLIC_INFO_PAGES) {
    _wasPublicPage = true;
    _unmountCurrent();
    root.innerHTML = '';
    try {
      const mod = await PAGE_LOADERS[PUBLIC_INFO_PAGES[hash]]();
      await mod.render(root, { page: hash });
      _currentModule = mod;
    } catch(err) { console.error('Public info page error:', err); }
    return;
  }
  _wasPublicPage = false;

  let targetPage;
  if (!firebaseUser || !profile)  targetPage = 'login';
  else if (isPlatformCoAdmin())   targetPage = 'adminShell';
  else if (profile.currentMessId) targetPage = 'messShell';
  else                            targetPage = 'pending';
  if (firebaseUser && profile) startVersionWatch();
  _unmountCurrent();
  root.innerHTML = '';
  try {
    const mod = await PAGE_LOADERS[targetPage]?.();
    if (mod?.render) await mod.render(root, { firebaseUser, profile });
    _currentModule = mod;
  } catch(err) {
    console.error('Router error:', err);
    root.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;gap:16px;font-family:Hind Siliguri,sans-serif;padding:24px;text-align:center">
<div style="font-size:40px">⚠️</div><h2 style="font-size:18px;font-weight:700">${t('router_455')}</h2>
<p style="font-size:13px;color:#4a7055">${err.message}</p>
<button onclick="location.reload()" style="height:40px;padding:0 20px;background:#146b40;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">${t('router_456')}</button></div>`;
  }
}
