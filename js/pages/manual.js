// manual.js — পাবলিক User Manual / FAQ পেজ (legal.js এর মতোই — লগইন করা
// থাকুক বা না থাকুক দুই অবস্থাতেই খোলা যাবে, router.js এ auth-check এর
// আগেই চেক হয়)। কন্টেন্ট শেয়ার্ড js/faq-data.js থেকে আসে — mess/help.js
// (in-app ট্যাব, হালকা থিম) একই ডেটা ব্যবহার করে, যাতে দুই জায়গায় আলাদা
// করে লিখতে/মেলাতে না হয়। styling ইচ্ছাকৃতভাবে legal.js এর সাথে হুবহু
// মেলানো (.lw/.lc/.lb — style.css এর গ্লোবাল ক্লাস) যাতে Privacy, Terms ও
// Manual — এই তিনটা পাবলিক পেজ একই অ্যাপের অংশ মনে হয়।

import { escapeHtml as _e, t } from '../utils.js';
import { getFaq } from '../faq-data.js';

export async function render(root) {
  root.innerHTML = `
<div class="lw" style="align-items:flex-start;overflow-y:auto">
  <div class="lw-orb o1"></div>
  <div class="lw-orb o2"></div>
  <div class="lc" style="max-width:720px;margin:24px auto;text-align:left;max-height:none">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:18px">
      <button id="__man-back" style="background:none;border:1px solid #2a4a35;color:#c8e6d0;
        border-radius:8px;padding:6px 12px;font-size:13px;cursor:pointer;font-family:inherit">${t('legal_36')}</button>
      <span style="margin-left:auto;font-size:11px;color:#8aaa90">${t('manual_116')}</span>
    </div>

    <h1 style="font-size:20px;font-weight:700;color:#fff;margin-bottom:6px">${t('login_113')}</h1>
    <p style="font-size:12.5px;color:#8aaa90;margin-bottom:18px">${t('manual_117')}</p>

    <div style="margin-bottom:18px">
      <input id="man-search" placeholder="${t('manual_118')}" style="width:100%;height:42px;padding:0 14px;
        background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:10px;
        color:#fff;font-size:13px;font-family:inherit"/>
    </div>

    <div id="man-list"></div>

    <p style="font-size:10px;color:#7a9a80;margin-top:24px;border-top:1px solid #2a4a35;padding-top:10px">
      ${t('manual_119')}
    </p>
  </div>
</div>

<style>
.man-cat{font-size:11px;font-weight:700;color:#7ee2a8;text-transform:uppercase;
  letter-spacing:.5px;margin:18px 0 8px}
.man-cat:first-child{margin-top:0}
.man-item{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);
  border-radius:10px;margin-bottom:8px;overflow:hidden}
.man-q{display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:13px 16px;cursor:pointer;font-size:13px;font-weight:600;color:#fff}
.man-q:hover{background:rgba(255,255,255,.04)}
.man-arrow{transition:.2s;flex-shrink:0;color:#8aaa90;font-size:12px}
.man-item.open .man-arrow{transform:rotate(180deg)}
.man-a{max-height:0;overflow:hidden;transition:max-height .25s ease}
.man-item.open .man-a{max-height:400px}
.man-a-inner{padding:0 16px 14px;font-size:12.5px;color:#c8e6d0;line-height:1.7}
</style>`;

  _renderList(root, getFaq());

  root.querySelector('#man-search').addEventListener('input', e => {
    const term = e.target.value.trim().toLowerCase();
    if (!term) { _renderList(root, getFaq()); return; }
    const filtered = getFaq().map(cat => ({
      ...cat,
      items: cat.items.filter(i =>
        i.q.toLowerCase().includes(term) || i.a.toLowerCase().includes(term))
    })).filter(cat => cat.items.length > 0);
    _renderList(root, filtered, term);
  });

  root.querySelector('#__man-back').addEventListener('click', () => {
    location.hash = '';
    window.dispatchEvent(new Event('hashchange'));
  });
}

function _renderList(root, data, searchTerm = '') {
  const listEl = root.querySelector('#man-list');
  if (!listEl) return;

  if (!data.length) {
    listEl.innerHTML = `<div style="text-align:center;padding:30px;color:#8aaa90;font-size:13px">
      ${t('manual_120')}</div>`;
    return;
  }

  listEl.innerHTML = data.map(cat => `
<div class="man-cat">${cat.cat}</div>
${cat.items.map(item => `
<div class="man-item${searchTerm?' open':''}">
  <div class="man-q" data-toggle>
    <span>${_e(item.q)}</span>
    <span class="man-arrow">▼</span>
  </div>
  <div class="man-a"><div class="man-a-inner">${_e(item.a)}</div></div>
</div>`).join('')}
`).join('');

  listEl.querySelectorAll('[data-toggle]').forEach(q => {
    q.addEventListener('click', () => {
      q.closest('.man-item').classList.toggle('open');
    });
  });
}
