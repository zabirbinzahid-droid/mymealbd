// help.js — v20: User Manual + FAQ accordion (in-app tab, light theme).
// FAQ কন্টেন্ট এখন শেয়ার্ড js/faq-data.js থেকে আসে — pages/manual.js (পাবলিক
// স্ট্যান্ডঅ্যালোন ভার্সন, লগইন ছাড়াই দেখা যায়) একই ডেটা ব্যবহার করে।
import { escapeHtml as _e, t } from '../../utils.js';
import { getFaq } from '../../faq-data.js';

export async function render(root, ctx) {
  const inMess = !!ctx?.messId;
  root.innerHTML = `
<div style="max-width:720px;margin:0 auto">
  <div style="text-align:center;margin-bottom:20px">
    <h2 style="font-size:19px;font-weight:700;color:var(--ink);margin-bottom:6px">${t('help_218')}</h2>
    <p style="font-size:13px;color:var(--ink3)">${t('help_219')}</p>
  </div>

  <div class="field" style="margin-bottom:20px">
    <input class="inp inp-sm" id="faq-search" placeholder="${t('manual_118')}" style="font-size:13px"/>
  </div>

  <div id="faq-list"></div>

  ${inMess ? `
  <div class="card" style="margin-top:20px">
    <div class="cb" style="text-align:center;padding:20px">
      <p style="font-size:13px;color:var(--ink3);margin-bottom:10px">
        ${t('help_216')}
      </p>
      <button class="btn btn-p btn-sm" id="faq-go-contact">${t('help_217')}</button>
    </div>
  </div>` : ''}
</div>

<style>
.faq-cat{font-size:12px;font-weight:700;color:var(--g1);text-transform:uppercase;
  letter-spacing:.5px;margin:18px 0 8px}
.faq-cat:first-child{margin-top:0}
.faq-item{background:#fff;border:1px solid var(--line);border-radius:10px;
  margin-bottom:8px;overflow:hidden}
.faq-q{display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:13px 16px;cursor:pointer;font-size:13px;font-weight:600;color:var(--ink)}
.faq-q:hover{background:var(--paper)}
.faq-arrow{transition:.2s;flex-shrink:0;color:var(--ink4);font-size:12px}
.faq-item.open .faq-arrow{transform:rotate(180deg)}
.faq-a{max-height:0;overflow:hidden;transition:max-height .25s ease}
.faq-item.open .faq-a{max-height:400px}
.faq-a-inner{padding:0 16px 14px;font-size:12.5px;color:var(--ink3);line-height:1.7}
</style>`;

  _renderList(root, getFaq());

  root.querySelector('#faq-search').addEventListener('input', e => {
    const term = e.target.value.trim().toLowerCase();
    if (!term) { _renderList(root, getFaq()); return; }
    const filtered = getFaq().map(cat => ({
      ...cat,
      items: cat.items.filter(i =>
        i.q.toLowerCase().includes(term) || i.a.toLowerCase().includes(term))
    })).filter(cat => cat.items.length > 0);
    _renderList(root, filtered, term);
  });

  root.querySelector('#faq-go-contact')?.addEventListener('click', () =>
    window.dispatchEvent(new CustomEvent('mm:navigate', { detail:{ page:'contact' } }))
  );
}

function _renderList(root, data, searchTerm = '') {
  const listEl = root.querySelector('#faq-list');
  if (!listEl) return;

  if (!data.length) {
    listEl.innerHTML = `<div style="text-align:center;padding:30px;color:var(--ink3);font-size:13px">
      ${t('manual_120')}</div>`;
    return;
  }

  listEl.innerHTML = data.map(cat => `
<div class="faq-cat">${cat.cat}</div>
${cat.items.map((item, i) => `
<div class="faq-item${searchTerm?' open':''}">
  <div class="faq-q" data-toggle>
    <span>${_e(item.q)}</span>
    <span class="faq-arrow">▼</span>
  </div>
  <div class="faq-a"><div class="faq-a-inner">${_e(item.a)}</div></div>
</div>`).join('')}
`).join('');

  listEl.querySelectorAll('[data-toggle]').forEach(q => {
    q.addEventListener('click', () => {
      q.closest('.faq-item').classList.toggle('open');
    });
  });
}

