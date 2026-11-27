// ══════════════════════════════════════════════════════════
//  My Meal BD — js/pages/login.js  (fixed v2)
//  সমস্যা সমাধান:
//  1. Mobile display — padding, font size ঠিক করা হয়েছে
//  2. Button re-enable করা হয় না — auth.js uld() handle করে
//  3. viewport height fix for mobile browsers
// ══════════════════════════════════════════════════════════

import { startAuth } from '../auth.js';
import { LANG, setLang, t } from '../utils.js';
import { BRAND_LOGO_BASE64 } from '../brand-logo.js';

// ✅ কোড-প্রিলোড: লগইন পেজ খোলার সাথে সাথেই পরের ধাপের পেজ-কোড (mess-shell,
// home) ব্যাকগ্রাউন্ডে ডাউনলোড শুরু হয়ে যায় — ইউজার সাবমিট বাটনে চাপার
// বা লগইন সফল হওয়ার জন্য অপেক্ষা করে না। এটা শুধু JS ফাইল ডাউনলোড করে
// (browser-এর module cache-এ বসে থাকে), কোনো Firestore read বা ব্যক্তিগত
// ডেটা আনে না — তাই লগইন ব্যর্থ হলে বা কেউ পেজ ছেড়ে চলে গেলেও কোনো ক্ষতি
// নেই। লগইন সফল হয়ে navigate করার সময় এই ফাইলগুলো ইতিমধ্যে ডাউনলোড হয়ে
// থাকলে সেই মুহূর্তের কোড-লোড-লেটেন্সি বেঁচে যায়।
import('./mess/mess-shell.js').catch(()=>{});
import('./mess/home.js').catch(()=>{});

export async function render(root) {
  root.innerHTML = `
<div class="lw">
  <div class="lw-orb o1"></div>
  <div class="lw-orb o2"></div>

  <div class="lc">
    <div class="ll">
      <div class="ll-ic"><img src="icons/icon-192.png?v=3" alt="My Meal BD" style="width:100%;height:100%;object-fit:contain"/></div>
      <div>
        <h1 class="ll-h">My Meal BD</h1>
        <p class="ll-s">${t('login_106')}</p>
      </div>
    </div>

    <p class="ll-d" id="ll-desc">${t('login_107')}</p>

    <div class="lf">
      <div class="lf-i"><span>🍚</span><span id="lf-meal">${t('login_108')}</span></div>
      <div class="lf-i"><span>🛒</span><span id="lf-bazar">${t('login_109')}</span></div>
      <div class="lf-i"><span>📊</span><span id="lf-report">${t('login_110')}</span></div>
    </div>

    <button class="lg-btn" id="btn-login">
      <svg width="18" height="18" viewBox="0 0 48 48" style="flex-shrink:0">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.2l6.8-6.8C35.7 2.3 30.2 0 24 0 14.7 0 6.7 5.5 2.8 13.5l7.9 6.2C12.5 13.3 17.8 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.9 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.9c-.6 3-2.4 5.5-5 7.2l7.8 6C43.9 37.5 46.9 31.5 46.9 24.5z"/>
        <path fill="#FBBC05" d="M10.7 28.3A14.5 14.5 0 0 1 9.5 24c0-1.5.2-3 .6-4.3l-7.9-6.2A23.9 23.9 0 0 0 0 24c0 3.9.9 7.5 2.5 10.8l8.2-6.5z"/>
        <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.8-6c-2 1.4-4.6 2.2-7.4 2.2-6.2 0-11.5-3.8-13.3-9.2l-8.2 6.5C6.7 42.5 14.7 48 24 48z"/>
      </svg>
      <span id="ll-btn">${t('login_111')}</span>
    </button>

    <div class="lang-row">
      <button class="lb" id="lb-bn">${t('login_112')}</button>
      <span style="color:#8aaa90;font-size:12px">|</span>
      <button class="lb" id="lb-en">English</button>
    </div>
    <div class="lang-row" style="margin-top:6px">
      <button class="lb" id="ll-manual-btn" style="font-size:11px">${t('login_113')}</button>
      <span style="color:#8aaa90;font-size:12px">|</span>
      <button class="lb" id="ll-privacy-btn" style="font-size:11px">${t('legal_37')}</button>
      <span style="color:#8aaa90;font-size:12px">|</span>
      <button class="lb" id="ll-terms-btn" style="font-size:11px">${t('legal_38')}</button>
    </div>

    <p class="ll-ft" id="ll-foot">${t('login_114')}</p>

    <div style="display:flex;align-items:center;justify-content:center;gap:6px;margin-top:14px;opacity:.75">
      <img src="${BRAND_LOGO_BASE64}" alt="EXIT EXCIT" style="width:16px;height:16px;border-radius:4px"/>
      <span style="font-size:10px;color:var(--g5)">Powered by <strong>EXIT EXCIT</strong></span>
    </div>
  </div>
</div>

<style>
/* ── লগইন পেজ-স্পেসিফিক CSS — শেয়ার্ড wrapper স্টাইল (.lw, .lw-orb, .o1,
     .o2, .lc, .lb) এখন style.css এ (legal.js ও একই ক্লাস ব্যবহার করে,
     তাই গ্লোবাল স্টাইলশিটে রাখা দরকার — এখানে রাখলে navigation এ হারিয়ে যেত) ── */

/* ── Logo row ─────────────────────────────────────────── */
.ll { display: flex; align-items: center; gap: 12px; margin-bottom: 16px }
.ll-ic {
  width: 46px; height: 46px; border-radius: 13px;
  background: var(--g2); display: flex; align-items: center;
  justify-content: center; font-size: 24px; flex-shrink: 0;
  box-shadow: 0 4px 16px rgba(20,107,64,.4);
  overflow: hidden;
}
.ll-h { color: var(--g6); font-size: 17px; font-weight: 700; margin: 0; line-height: 1.1 }
.ll-s { color: var(--g4); font-size: 11px; margin: 3px 0 0; font-family: var(--fe) }

/* ── Description ──────────────────────────────────────── */
.ll-d { color: var(--g5); font-size: 12px; margin-bottom: 16px; line-height: 1.6 }

/* ── Features ─────────────────────────────────────────── */
.lf { display: flex; gap: 7px; margin-bottom: 20px; flex-wrap: wrap }
.lf-i {
  display: flex; align-items: center; gap: 5px;
  background: rgba(255,255,255,.06);
  border: 1px solid rgba(255,255,255,.08);
  border-radius: 20px; padding: 4px 10px;
  font-size: 11px; color: var(--g5);
}

/* ── Google button ────────────────────────────────────── */
.lg-btn {
  width: 100%; height: 44px; border-radius: 11px;
  background: #fff; color: #1a1a1a; border: none;
  display: flex; align-items: center; justify-content: center; gap: 10px;
  font-size: 13px; font-weight: 600; cursor: pointer;
  font-family: var(--fe);
  box-shadow: 0 2px 12px rgba(0,0,0,.18);
  margin-bottom: 14px;
  transition: transform .15s, box-shadow .15s;
  /* touch এ tap highlight সরাও */
  -webkit-tap-highlight-color: transparent;
}
.lg-btn:hover  { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(0,0,0,.25) }
.lg-btn:active { transform: translateY(0) }
.lg-btn:disabled { opacity: .55; cursor: not-allowed; transform: none }

/* ── Lang row ─────────────────────────────────────────── */
.lang-row {
  display: flex; align-items: center; justify-content: center;
  gap: 8px; margin-bottom: 12px;
}

/* ── Footer text ──────────────────────────────────────── */
.ll-ft {
  text-align: center; font-size: 10px;
  color: rgba(255,255,255,.3); font-family: var(--fe);
  margin: 0;
}
</style>`;

  // Wire up button — click একবারই শুনবে
  const btn = document.getElementById('btn-login');
  if (btn) {
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      await startAuth();
      // NOTE: button re-enable করা হবে না —
      // startAuth() error হলে auth.js এ uld() + btn.disabled=false হয়
      // success হলে onAuthStateChanged page পরিবর্তন করবে
    });
  }

  // Lang buttons
  document.getElementById('lb-bn')?.addEventListener('click', () => _setLang('bn'));
  document.getElementById('lb-en')?.addEventListener('click', () => _setLang('en'));
  document.getElementById('ll-manual-btn')?.addEventListener('click', () => {
    location.hash = '#manual';
    window.dispatchEvent(new Event('hashchange'));
  });
  document.getElementById('ll-privacy-btn')?.addEventListener('click', () => {
    location.hash = '#privacy';
    window.dispatchEvent(new Event('hashchange'));
  });
  document.getElementById('ll-terms-btn')?.addEventListener('click', () => {
    location.hash = '#terms';
    window.dispatchEvent(new Event('hashchange'));
  });

  _updateLang();
}

function _setLang(l) {
  setLang(l);
  _updateLang();
}

function _updateLang() {
  const l  = LANG;
  const $  = id => document.getElementById(id);
  const st = (id, txt) => { const e = $(id); if (e) e.textContent = txt; };

  st('ll-desc',   t('login_desc'));
  st('lf-meal',   l==='en' ? 'Meal Tracking'   : t('login_108'));
  st('lf-bazar',  l==='en' ? 'Grocery'         : t('login_109'));
  st('lf-report', l==='en' ? 'Monthly Report'  : t('login_110'));
  st('ll-btn',    t('login_google_btn'));
  st('ll-foot',   t('login_footer'));
  st('ll-privacy-btn', t('login_privacy'));
  st('ll-terms-btn',   t('login_terms'));
  st('ll-manual-btn',  t('login_manual'));

  $('lb-bn')?.classList.toggle('active', l === 'bn');
  $('lb-en')?.classList.toggle('active', l === 'en');
}
