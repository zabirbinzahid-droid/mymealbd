// report.js — v12: merged with my-report (tabs: মেস রিপোর্ট | আমার রিপোর্ট)

import { db } from '../../firebase.js';
import { toast, taka, takaF, pad, moName, dim, monthDateRange, t, tf, relTime, escapeHtml as _e } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { getCachedMonthMeals, getCachedMonthExpenses, getCachedMonthDeposits, getCachedMonthRentDeposits, getCacheTimestamp } from '../../mess-data-cache.js';
import { getMemberMonthMeals, monthTotals, monthSlotTotals, guestCount, splitGuestBySlot } from '../../meal-schema.js';
import { calcRent } from '../../rent-calc.js';
import { exportPDF, exportExcel, exportBulkMemberPDF } from '../../report-export.js';
import {
  doc, getDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const TODAY = new Date();
let _ctx={};
let _vy=TODAY.getFullYear(), _vm=TODAY.getMonth();
// _mealsByUid: { uid: { uid, days:{ "01":{slots,guestSlots}, ... } } } — নতুন
// per-user-per-month schema, member সংখ্যক read (আগে ছিল member×days)
let _members=[], _mealsByUid={}, _expenses=[], _deposits=[];
let _rent={total:0, perHead:0, members:[], deposits:[], enabled:false};
let _activeTab = 'mess'; // 'mess' | 'mine'

export async function render(root, ctx) {
  _ctx = ctx;

  root.innerHTML = `
<div>
  <!-- Tab switcher -->
  <div style="display:flex;gap:0;margin-bottom:16px;background:var(--paper);
    border:1px solid var(--line);border-radius:12px;padding:4px;max-width:340px">
    <button class="rep-tab active" data-tab="mess"
      style="flex:1;padding:7px 0;border-radius:8px;border:none;font-size:13px;
      font-weight:700;cursor:pointer;transition:.15s;font-family:inherit">
      ${t('report_tab_mess')}
    </button>
    <button class="rep-tab" data-tab="mine"
      style="flex:1;padding:7px 0;border-radius:8px;border:none;font-size:13px;
      font-weight:700;cursor:pointer;transition:.15s;font-family:inherit;
      background:none;color:var(--ink3)">
      ${t('report_tab_mine')}
    </button>
  </div>

  <!-- Month nav (shared) -->
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="rep-prev">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="rep-lbl"></span>
    <button class="btn btn-ghost btn-sm" id="rep-next">▶</button>
    <button class="btn btn-ghost btn-sm" id="rep-today">${t('btn_today')}</button>
    <span style="font-size:10px;color:var(--ink4);margin-left:auto" id="rep-last-updated"></span>
    <button class="btn btn-ghost btn-sm" id="rep-refresh" title="${t('calendar_172')}">🔄</button>
    <div style="display:flex;gap:6px">
      <button class="btn btn-p btn-sm" id="rep-excel">📥 Excel</button>
      <button class="btn btn-ghost btn-sm" id="rep-pdf">🖨️ PDF</button>
      ${['mess-admin','mess-co-admin'].includes(ctx.myMessRole)
        ? `<button class="btn btn-ghost btn-sm" id="rep-pdf-all">${t('report_export_pdf_all')}</button>`
        : ''}
    </div>
  </div>

  <!-- Content area -->
  <div id="rep-body">${t('loading')}</div>
</div>

<style>
.rep-tab{background:none;color:var(--ink3)}
.rep-tab.active{background:var(--g2);color:#fff;box-shadow:0 2px 8px rgba(20,107,64,.25)}
</style>`;

  // হোমের কার্ড থেকে এলে সেই ট্যাব (মেস / আমার) আগে থেকে খোলা থাকবে
  try { _activeTab = sessionStorage.getItem('mm_report_tab')==='mine' ? 'mine' : 'mess'; sessionStorage.removeItem('mm_report_tab'); } catch { _activeTab='mess'; }
  root.querySelectorAll('.rep-tab').forEach(b=>{
    b.classList.toggle('active', b.dataset.tab===_activeTab);
    b.style.background = b.dataset.tab===_activeTab ? 'var(--g2)' : 'none';
    b.style.color      = b.dataset.tab===_activeTab ? '#fff' : 'var(--ink3)';
  });

  // Tab click
  root.querySelectorAll('.rep-tab').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      _activeTab = btn.dataset.tab;
      root.querySelectorAll('.rep-tab').forEach(b=>{
        b.classList.toggle('active', b.dataset.tab===_activeTab);
        b.style.background = b.dataset.tab===_activeTab ? 'var(--g2)' : 'none';
        b.style.color      = b.dataset.tab===_activeTab ? '#fff' : 'var(--ink3)';
      });
      _render(root);
    });
  });

  root.querySelector('#rep-prev').addEventListener('click', ()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _load(root); });
  root.querySelector('#rep-next').addEventListener('click', ()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _load(root); });
  root.querySelector('#rep-today').addEventListener('click', ()=>{ _vy=TODAY.getFullYear();_vm=TODAY.getMonth(); _load(root); });
  root.querySelector('#rep-refresh').addEventListener('click', ()=> _load(root, true));
  root.querySelector('#rep-excel').addEventListener('click', ()=> _export(root));
  root.querySelector('#rep-pdf').addEventListener('click', ()=> _exportPDFShared(root));
  root.querySelector('#rep-pdf-all')?.addEventListener('click', ()=> _exportBulkPDF(root));

  root.querySelector('#rep-lbl').textContent = `${moName(_vm)} ${_vy}`;
  await _load(root);
}

// ── Data loading (shared, one fetch) ────────────────────────────────────────
async function _load(root, force=false) {
  root.querySelector('#rep-lbl').textContent = `${moName(_vm)} ${_vy}`;
  root.querySelector('#rep-body').innerHTML =
    `<div style="padding:30px;text-align:center;color:var(--ink3)">${t('loading')}</div>`;

  const monthStr = `${_vy}-${pad(_vm+1)}`;
  const { start:dStart, end:dEnd } = monthDateRange(_vy, _vm);

  try {
    const rentEnabled = true;   // ভাড়া এখন সবসময় চালু (Settings-এ চালু/বন্ধ করার অপশন নেই)
    const rentKey = `${_vy}_${pad(_vm+1)}`;
    const members = await getCachedMembers(_ctx.messId, { force });
    const [mealsByUid, expAll, depAll, rentSnap, rentDepAll] = await Promise.all([
      getCachedMonthMeals(_ctx.messId, _vy, _vm, members.map(m=>m.uid), { force }),
      getCachedMonthExpenses(_ctx.messId, _vy, _vm, { force }),
      getCachedMonthDeposits(_ctx.messId, _vy, _vm, { force }),
      rentEnabled ? getDoc(doc(db,'messes',_ctx.messId,'rent',rentKey)) : Promise.resolve(null),
      rentEnabled ? getCachedMonthRentDeposits(_ctx.messId, _vy, _vm, { force }) : Promise.resolve([]),
    ]);

    _members = [...members]
      .sort((a,b)=>(a.joinedAt?.seconds||0)-(b.joinedAt?.seconds||0));
    _mealsByUid = mealsByUid;
    _expenses = expAll.filter(e=>e.status==='approved' && e.date?.startsWith(monthStr));
    _deposits = depAll.filter(d=>d.status==='approved' && d.date?.startsWith(monthStr));

    // ✅ রেন্ট — rent.js এর মতোই হিসাব (countInSplit!==false সদস্যদের মধ্যে ভাগ)।
    // ⚠️ ফিক্স: আগে এখানে শুধু rentSnap.exists() হলেই তবে ভাড়ার amount
    // ধরা হতো — কিন্তু rent.js নিজে কোনো মাসের জন্য rent doc না থাকলে
    // messSettings-এর ডিফল্ট মান (rentHouse/rentGas/...) ব্যবহার করে দেখায়।
    // তাই যেসব মেস এই মাসের জন্য এখনো "✓ সংরক্ষণ" চাপেনি (শুধু Settings-এ
    // মান বসানো আছে), Rent ট্যাবে ভাড়া দেখাতো কিন্তু Report ট্যাবে ৳০
    // দেখাতো — এখন দুই জায়গাতেই একই fallback logic, তাই সবসময় মিলবে।
    _rent = { total:0, perHead:0, members:[], deposits:[], enabled:rentEnabled, items:[] };
    if (rentEnabled) {
      const s = _ctx.messSettings || {};
      const rd = rentSnap?.exists() ? rentSnap.data() : {
        house:s.rentHouse||0, gas:s.rentGas||0, electric:s.rentElectric||0,
        water:s.rentWater||0, bua:s.rentBua||0
      };
      const total = (rd.house||0)+(rd.gas||0)+(rd.electric||0)+(rd.water||0)+(rd.bua||0);
      const splitMembers = _members.filter(m => m.countInSplit !== false);
      const perHead = splitMembers.length>0 ? total/splitMembers.length : 0;
      const rentDeposits = rentDepAll || [];
      const rc = calcRent(rd, _members, rentDeposits, _ctx.profile.uid, 0);
      _rent = { total, perHead, members: splitMembers, deposits: rentDeposits, enabled:true, items: rc.items };
    }

    _render(root);

    const lu = root.querySelector('#rep-last-updated');
    if (lu) {
      const ts = getCacheTimestamp(`meals:${_ctx.messId}:${_vy}-${_vm}`);
      lu.textContent = ts ? `${t('last_updated')}: ${relTime(ts)}` : '';
    }
  } catch(err) {
    toast(t('load_failed_prefix')+err.message,'er');
    root.querySelector('#rep-body').innerHTML =
      `<div style="padding:20px;text-align:center;color:var(--r1)">⚠️ ${_e(err.message)}</div>`;
  }
}

function _calcMember(uid) {
  const { slotCount:total, guestCount:guest } = monthTotals(_mealsByUid[uid]);
  return { total, guest, all: total+guest };
}

// ── report-export.js compatibility shim ─────────────────────────────────
// exportPDF/exportExcel/exportBulkMemberPDF এখনো পুরনো flat key ফরম্যাট
// আশা করে ({ "yyyy_mm_dd_uid": {slots,guestSlots} }) — এখানে ইতিমধ্যে
// মেমরিতে থাকা _mealsByUid থেকে সেটা বানিয়ে দেওয়া হচ্ছে, কোনো নতুন Firestore
// read ছাড়াই (আসল read-savings তো _load() এই হয়ে গেছে)।
function _flatMealsForExport() {
  const days = dim(_vy, _vm);
  const flat = {};
  _members.forEach(m=>{
    const monthDoc = _mealsByUid[m.uid];
    for (let d=1; d<=days; d++) {
      const dayData = monthDoc?.days?.[pad(d)];
      if (dayData) flat[`${_vy}_${pad(_vm+1)}_${pad(d)}_${m.uid}`] = dayData;
    }
  });
  return flat;
}

function _render(root) {
  if (_activeTab==='mess') _renderMess(root);
  else                     _renderMine(root);
}

// ── TAB 1: মেস রিপোর্ট ─────────────────────────────────────────────────────
function _renderMess(root) {
  const body = root.querySelector('#rep-body');

  let grandMeals=0;
  _members.forEach(m=>{ grandMeals+=_calcMember(m.uid).all; });
  const totalBazar   = _expenses.reduce((s,e)=>s+(parseFloat(e.amount)||0),0);
  const totalDeposit = _deposits.reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
  const mealRate     = grandMeals>0 ? totalBazar/grandMeals : 0;
  const slots        = _ctx.messSettings?.slots || [t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const slotTotalsBy = {};   // সদস্যওয়ার প্রতি বেলার মিল (গেস্টসহ)
  _members.forEach(m=>{ slotTotalsBy[m.uid] = monthSlotTotals(_mealsByUid[m.uid], slots.length); });

  // প্রতি সদস্যের খাবারের ব্যালেন্স (জমা − মিল খরচ) — নিচের "সর্বমোট" টেবিলে লাগে
  const foodBal = {};
  _members.forEach(m=>{
    const {all}=_calcMember(m.uid);
    const dep=_deposits.filter(d=>d.memberId===m.uid).reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
    foodBal[m.uid]=dep-all*mealRate;
  });

  body.innerHTML = `
<!-- Summary cards -->
<div class="g4" style="margin-bottom:14px">
  <div class="sc sg"><div class="sl">${t('home_total_meals')}</div><div class="sv">${grandMeals||'—'}</div></div>
  <div class="sc sa"><div class="sl">${t('home_meal_rate')}</div><div class="sv">${takaF(mealRate)}</div><div class="ss">${t('home_per_meal')}</div></div>
  <div class="sc sc-blue"><div class="sl">${t('home_total_bazar')}</div><div class="sv">${taka(totalBazar)}</div></div>
  <div class="sc sr"><div class="sl">${t('report_total_deposit')}</div><div class="sv">${taka(totalDeposit)}</div></div>
</div>

<!-- Member table -->
<div class="card" style="margin-bottom:14px">
  <div class="ch"><h3>${t('report_member_wise_title')}</h3></div>
  <div style="overflow-x:auto">
    <table class="dt">
    <thead><tr>
      <th class="tl">${t('lbl_member')}</th>${slots.map(x=>`<th>${_e(x)}</th>`).join('')}<th>${t('th_total_meal')}</th>
      <th>${t('th_meal_cost')}</th><th>${t('th_deposit')}</th><th>${t('th_balance')}</th>
    </tr></thead>
    <tbody>
    ${_members.map(m=>{
      const {total,guest,all}=_calcMember(m.uid);
      const mealCost  = all*mealRate;
      const deposited = _deposits.filter(d=>d.memberId===m.uid).reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
      const balance   = deposited-mealCost;
      const isMe      = m.uid===_ctx.profile.uid;
      return `<tr style="${isMe?'background:var(--g8);':''}">
<td class="tl" style="font-weight:700">${_e(m.name||m.email)}${isMe?`<span style="font-size:9px;background:var(--g5);color:var(--g1);border-radius:4px;padding:1px 5px;margin-left:5px">${t('me_badge')}</span>`:''}</td>
${slots.map((_,i)=>`<td>${slotTotalsBy[m.uid][i]||'—'}</td>`).join('')}<td style="font-weight:700">${all}${guest>0?`<div style="font-size:10px;font-weight:400;color:var(--ink3)">(${guest} ${t('lbl_guest_incl')})</div>`:''}</td>
<td style="font-family:var(--mono)">${takaF(mealCost)}</td>
<td style="font-family:var(--mono)">${taka(deposited)}</td>
<td style="font-weight:700;font-family:var(--mono);color:${balance>=0?'var(--g1)':'var(--r1)'}">
  ${takaF(balance)}
</td>
</tr>`;
    }).join('')}
    <tr class="tf">
      <td class="tl">${t('total_word')}</td>${slots.map((_,i)=>`<td>${_members.reduce((a,m)=>a+(slotTotalsBy[m.uid][i]||0),0)||'—'}</td>`).join('')}<td>${grandMeals}</td>
      <td>${takaF(totalBazar)}</td><td>${taka(totalDeposit)}</td>
      <td style="font-weight:700;color:${totalDeposit-totalBazar>=0?'var(--g1)':'var(--r1)'}">
        ${takaF(totalDeposit-totalBazar)}
      </td>
    </tr>
    </tbody>
    </table>
  </div>
</div>

<!-- Meal calendar -->
<div class="card"${_rent.enabled ? ' style="margin-bottom:14px"' : ''}>
  <div class="ch">
    <h3>${t('report_meal_calendar_title')}</h3>
    <select class="inp inp-sm" id="rep-cal-mem" style="width:auto">
      ${_members.map(m=>`<option value="${m.uid}" ${m.uid===_ctx.profile.uid?'selected':''}>${_e(m.name||m.email)}</option>`).join('')}
    </select>
  </div>
  <div style="overflow-x:auto;padding:10px" id="rep-cal"></div>
</div>
${_rent.enabled ? _renderRentSection() + _renderGrandSection(foodBal) : ''}`;

  root.querySelector('#rep-rent-link')?.addEventListener('click', _goRent);
  root.querySelector('#rep-cal-mem').addEventListener('change', ()=> _renderCalendar(root));
  _renderCalendar(root);
}

// ── ভাড়া: সাধারণ helper ────────────────────────────────────────────────
const RENT_LABELS = { house:'lbl_house_rent', gas:'lbl_gas', electric:'lbl_electric', water:'lbl_water', bua:'lbl_bua_pay' };
const _rentLbl  = k => t(RENT_LABELS[k]).replace(/\s*\(৳\)/,'');
const _rentNames = () => {
  const n = (_rent.items||[]).filter(i=>i.total>0).map(i=>_rentLbl(i.key).replace(/^\S+\s+/,''));
  return n.length ? n.join(' + ') : t('home_grand_rent').replace(/^\S+\s+/,'');
};
const _sgn = v => Math.abs(v)<0.005 ? takaF(0) : (v>0 ? `+${takaF(v)}` : `−${takaF(-v)}`);
const _col = v => v>=0 ? 'var(--g1)' : 'var(--r1)';
const _goRent = () => window.dispatchEvent(new CustomEvent('mm:navigate',{detail:{page:'rent'}}));
const _approvedRentPaid = () => {
  const by = {};
  (_rent.deposits||[]).filter(d=>d.status==='approved').forEach(d=>{
    by[d.memberId] = (by[d.memberId]||0) + (parseFloat(d.amount)||0);
  });
  return by;
};

// খাতওয়ারি টেবিল: খাত | মোট | জনপ্রতি (শুধু যে খাতে টাকা আছে)
function _rentItemsTable() {
  const rows = (_rent.items||[]).filter(i=>i.total>0);
  if (!rows.length) return '';
  const n = _rent.members.length;
  return `
    <div style="overflow-x:auto;margin-bottom:12px">
    <table class="dt">
    <thead><tr><th class="tl">${t('report_rent_item')}</th><th>${t('home_item_total')}</th><th>${t('report_per_head')}</th></tr></thead>
    <tbody>
    ${rows.map(i=>`<tr>
<td class="tl" style="font-weight:600">${_rentLbl(i.key)}</td>
<td style="font-family:var(--mono)">${taka(i.total)}</td>
<td style="font-family:var(--mono);font-weight:700;color:var(--b0)">${taka(n>0?i.total/n:0)}</td>
</tr>`).join('')}
    <tr class="tf"><td class="tl">${t('total_word')}</td><td>${taka(_rent.total)}</td><td>${taka(_rent.perHead)}</td></tr>
    </tbody>
    </table>
    </div>`;
}

function _renderRentSection() {
  const approvedByMember = _approvedRentPaid();
  const totalPaid = Object.values(approvedByMember).reduce((a,b)=>a+b,0);
  const totalDue  = Math.max(0, _rent.total - totalPaid);

  return `
<div class="card" style="margin-bottom:14px">
  <div class="ch">
    <h3>${t('report_rent_title')} — ${moName(_vm)} ${_vy}</h3>
    <button class="btn btn-ghost btn-sm" id="rep-rent-link">${t('view_details')} →</button>
  </div>
  <div class="cb">
    <div class="g4" style="margin-bottom:12px">
      <div class="sc sc-blue"><div class="sl">${t('report_total_rent')}</div><div class="sv">${taka(_rent.total)}</div></div>
      <div class="sc sg"><div class="sl">${t('report_total_deposit')}</div><div class="sv">${taka(totalPaid)}</div></div>
      <div class="sc ${totalDue>0?'sr':'sg'}"><div class="sl">${t('report_total_due')}</div><div class="sv">${taka(totalDue)}</div></div>
      <div class="sc"><div class="sl">${t('report_per_head')}</div><div class="sv">${taka(_rent.perHead)}</div></div>
    </div>
    ${_rentItemsTable()}
    ${_rent.members.length ? `
    <div style="overflow-x:auto">
    <table class="dt">
    <thead><tr><th class="tl">${t('lbl_member')}</th><th>${t('report_per_head_rent')}</th><th>${t('th_deposit')}</th><th>${t('report_due_label')}</th></tr></thead>
    <tbody>
    ${_rent.members.map(m=>{
      const paid = approvedByMember[m.uid]||0;
      const due  = _rent.perHead - paid;
      const isMe = m.uid===_ctx.profile.uid;
      return `<tr style="${isMe?'background:var(--g8);':''}">
<td class="tl" style="font-weight:600">${_e(m.name||m.email)}${isMe?`<span style="font-size:9px;background:var(--g5);color:var(--g1);border-radius:4px;padding:1px 5px;margin-left:5px">${t('me_badge')}</span>`:''}</td>
<td style="font-family:var(--mono)">${taka(_rent.perHead)}</td>
<td style="font-family:var(--mono);color:var(--g1)">${taka(paid)}</td>
<td style="font-family:var(--mono);font-weight:700;color:${due>0?'var(--r1)':'var(--g1)'}">
  ${due>0?taka(due):(due<0?tf('report_extra_paid',{amt:taka(-due)}):'৳0')}
</td>
</tr>`;
    }).join('')}
    </tbody>
    </table>
    </div>` : `<p style="font-size:12px;color:var(--ink3)">${t('report_no_members')}</p>`}
  </div>
</div>`;
}

// 🧮 সর্বমোট: প্রতি সদস্যের খাবারের ব্যালেন্স + ভাড়ার ব্যালেন্স = মোট
function _renderGrandSection(foodBal) {
  const paid = _approvedRentPaid();
  const splitIds = new Set(_rent.members.map(m=>m.uid));
  let sumFood=0, sumRent=0;
  const rows = _members.map(m=>{
    const food = foodBal[m.uid]||0;
    const rent = (paid[m.uid]||0) - (splitIds.has(m.uid) ? _rent.perHead : 0);
    sumFood+=food; sumRent+=rent;
    const tot = food+rent;
    const isMe = m.uid===_ctx.profile.uid;
    return `<tr style="${isMe?'background:var(--g8);':''}">
<td class="tl" style="font-weight:600">${_e(m.name||m.email)}${isMe?`<span style="font-size:9px;background:var(--g5);color:var(--g1);border-radius:4px;padding:1px 5px;margin-left:5px">${t('me_badge')}</span>`:''}</td>
<td style="font-family:var(--mono);color:${_col(food)}">${_sgn(food)}</td>
<td style="font-family:var(--mono);color:${_col(rent)}">${_sgn(rent)}</td>
<td style="font-family:var(--mono);font-weight:700;color:${_col(tot)}">${_sgn(tot)}</td>
</tr>`;
  }).join('');
  const sumTot = sumFood+sumRent;
  return `
<div class="card">
  <div class="ch"><h3>🧮 ${t('home_grand_title')}</h3></div>
  <div style="overflow-x:auto">
  <table class="dt">
  <thead><tr>
    <th class="tl">${t('lbl_member')}</th><th>${t('home_grand_food')}</th><th>🏠 ${_e(_rentNames())}</th><th>${t('home_grand_total')}</th>
  </tr></thead>
  <tbody>
  ${rows}
  <tr class="tf">
    <td class="tl">${t('total_word')}</td>
    <td style="color:${_col(sumFood)}">${_sgn(sumFood)}</td>
    <td style="color:${_col(sumRent)}">${_sgn(sumRent)}</td>
    <td style="font-weight:700;color:${_col(sumTot)}">${_sgn(sumTot)}</td>
  </tr>
  </tbody>
  </table>
  </div>
</div>`;
}

function _renderCalendar(root) {
  const uid   = root.querySelector('#rep-cal-mem')?.value || _ctx.profile.uid;
  const slots = _ctx.messSettings?.slots || [t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const days  = dim(_vy, _vm);
  let html=`<table class="dt" style="min-width:${90+slots.length*46}px">
<thead><tr><th class="tl">${t('lbl_date')}</th>
${slots.map(s=>`<th style="font-size:10px">${_e(s)}</th>`).join('')}
<th>${t('total_word')}</th></tr></thead><tbody>`;
  let monthTotal=0;
  const slotTot = new Array(slots.length).fill(0);
  const monthDoc = _mealsByUid[uid];
  for(let d=1;d<=days;d++){
    const data=monthDoc?.days?.[pad(d)]||{};
    const s=data.slots||[]; const g=guestCount(data.guestSlots);
    const gs=splitGuestBySlot(data.guestSlots, slots.length);
    const tot=s.filter(Boolean).length+g; monthTotal+=tot;
    slots.forEach((_,i)=>{ slotTot[i]+=(s[i]?1:0)+(gs[i]||0); });
    html+=`<tr${tot>0?' style="background:var(--g8)"':''}>
<td class="tl" style="font-size:12px">${d} ${moName(_vm).slice(0,3)}</td>
${slots.map((_,i)=>`<td><div class="mdot ${s[i]?'don':'doff'}" style="margin:0 auto">${s[i]?'✓':''}</div>${gs[i]>0?`<div style="font-size:10px;font-weight:700;color:var(--b0);margin-top:2px">+${gs[i]}👤</div>`:''}</td>`).join('')}
<td style="font-weight:${tot>0?'700':'400'};color:${tot>0?'var(--g1)':'var(--ink4)'}">${tot||'—'}</td>
</tr>`;
  }
  html+=`<tr class="tf"><td class="tl">${t('total_word')}</td>${slotTot.map(n=>`<td>${n||'—'}</td>`).join('')}<td>${monthTotal}</td></tr></tbody></table>`;
  const el=root.querySelector('#rep-cal');
  if(el) el.innerHTML=html;
}

// ── TAB 2: আমার রিপোর্ট ────────────────────────────────────────────────────
function _renderMine(root) {
  const body = root.querySelector('#rep-body');
  const uid  = _ctx.profile.uid;
  const monthStr = `${_vy}-${pad(_vm+1)}`;

  // Current month stats
  let myMeals=0, totalMeals=0;
  Object.entries(_mealsByUid).forEach(([mUid,monthDoc])=>{
    const { total } = monthTotals(monthDoc);
    totalMeals += total;
    if (mUid===uid) myMeals = total;
  });
  const totalBazar = _expenses.reduce((s,e)=>s+(parseFloat(e.amount)||0),0);
  const rate       = totalMeals>0 ? totalBazar/totalMeals : 0;
  const myCost     = myMeals*rate;
  const myDep      = _deposits.filter(d=>d.memberId===uid).reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
  const myBal      = myDep-myCost;

  // ✅ আমার রেন্ট (বাসা ভাড়া) — এই মাসে আমি countInSplit-এ আছি কিনা তার উপর নির্ভর করে
  const myInRentSplit = _rent.enabled && _rent.members.some(m=>m.uid===uid);
  const myRentPaid = _rent.enabled
    ? _rent.deposits.filter(d=>d.memberId===uid && d.status==='approved')
        .reduce((s,d)=>s+(parseFloat(d.amount)||0),0)
    : 0;
  const myRentDue = myInRentSplit ? Math.max(0, _rent.perHead - myRentPaid) : 0;
  const myRentBal = myRentPaid - (myInRentSplit ? _rent.perHead : 0);
  const myGrand   = myBal + myRentBal;

  body.innerHTML = `
<!-- My current month summary -->
<div class="g4" style="margin-bottom:14px">
  <div class="sc sg"><div class="sl">${t('report_this_month_meal')}</div><div class="sv">${myMeals}</div></div>
  <div class="sc sa"><div class="sl">${t('home_meal_rate')}</div><div class="sv">${takaF(rate)}</div><div class="ss">${t('home_per_meal')}</div></div>
  <div class="sc sc-blue"><div class="sl">${t('report_deposited')}</div><div class="sv">${taka(myDep)}</div></div>
  <div class="sc ${myBal>=0?'sg':'sr'}" id="mine-bal-card">
    <div class="sl">${t('home_my_balance')}</div>
    <div class="sv">${takaF(myBal)}</div>
    <div class="ss">${myBal>=0?taka(myBal)+' '+t('home_receivable'):taka(Math.abs(myBal))+' '+t('home_payable')}</div>
  </div>
</div>

${myInRentSplit ? `
<!-- 🏠 আমার ভাড়া — খাতওয়ারি -->
<div class="card" style="margin-bottom:14px">
  <div class="ch">
    <h3>🏠 ${t('home_my_rent')} — ${moName(_vm)} ${_vy}</h3>
    <button class="btn btn-ghost btn-sm" id="mine-rent-link">${t('view_details')} →</button>
  </div>
  <div class="cb">
    <div class="g4" style="margin-bottom:12px">
      <div class="sc sc-blue"><div class="sl">${t('report_my_rent_share')}</div><div class="sv">${taka(_rent.perHead)}</div></div>
      <div class="sc sg"><div class="sl">${t('report_rent_paid')}</div><div class="sv">${taka(myRentPaid)}</div></div>
      <div class="sc ${myRentDue>0?'sr':'sg'}"><div class="sl">${t('report_rent_due')}</div><div class="sv">${taka(myRentDue)}</div>${myRentPaid>_rent.perHead+0.005?`<div class="ss">${tf('report_extra_paid',{amt:taka(myRentPaid-_rent.perHead)})}</div>`:''}</div>
    </div>
    ${_rentItemsTable()}
  </div>
</div>

<!-- 🧮 সর্বমোট: খাবার + ভাড়া -->
<div class="card" style="margin-bottom:14px">
  <div class="ch"><h3>🧮 ${t('home_grand_title')}</h3></div>
  <div class="cb">
    <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px">
      <span>${t('home_grand_food')}</span><b style="font-family:var(--mono);color:${_col(myBal)}">${_sgn(myBal)}</b>
    </div>
    <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--line)">
      <span>🏠 ${_e(_rentNames())}</span><b style="font-family:var(--mono);color:${_col(myRentBal)}">${_sgn(myRentBal)}</b>
    </div>
    <div class="sc ${myGrand>=0?'sg':'sr'}" style="margin-top:10px">
      <div class="sl">${t('home_grand_total')}</div>
      <div class="sv">${_sgn(myGrand)}</div>
      <div class="ss">${myGrand>=0?taka(myGrand)+' '+t('home_receivable'):taka(Math.abs(myGrand))+' '+t('home_payable')}</div>
    </div>
  </div>
</div>` : ''}

<!-- 6-month bar chart — using stored data -->
<div class="card" style="margin-bottom:14px">
  <div class="ch"><h3>${t('report_6month_chart_title')}</h3></div>
  <div class="cb">
    <div id="mine-chart" style="display:flex;align-items:flex-end;gap:6px;height:120px;padding-bottom:4px"></div>
    <div id="mine-chart-lbl" style="display:flex;gap:6px;margin-top:6px"></div>
  </div>
</div>

<!-- Month detail deposit/expense breakdown -->
<div class="card" style="margin-bottom:14px">
  <div class="ch">
    <h3>${t('report_this_month_tx_title')}</h3>
    <span style="font-size:11px;color:var(--ink3)">${moName(_vm)} ${_vy}</span>
  </div>
  <div style="overflow-x:auto" id="mine-tx-table">${t('loading')}</div>
</div>

<!-- My meal calendar -->
<div class="card">
  <div class="ch">
    <h3>${t('report_my_meal_calendar_title')}</h3>
    <span style="font-size:11px;font-weight:700;color:var(--g1)">${myMeals} ${t('unit_meal')}</span>
  </div>
  <div style="overflow-x:auto;padding:10px" id="mine-cal"></div>
</div>`;

  root.querySelector('#mine-rent-link')?.addEventListener('click', _goRent);

  // Render 6-month chart — we only have current month data loaded
  // Show current month bar + placeholder for others
  _renderMineChart(root, uid);
  _renderMineCal(root, uid);
  _renderMineTx(root, uid);
}

// ✅ আগে এই চার্টে শুধু "চলতি মাস"-এর সঠিক সংখ্যা দেখাতো, বাকি ৫ মাস সবসময়
// ০ দেখাতো — কারণ পুরনো schema-তে একবারে শুধু ১ মাসের ডেটাই মেমরিতে থাকত।
// এখন per-user-per-month schema-তে নিজের ৬ মাসের ডেটা মাত্র ৫টা অতিরিক্ত
// read-এ আনা সম্ভব (এই ট্যাব খুললেই শুধু, প্রতিটা page-load-এ না) — তাই
// এখন সত্যিকারের ৬ মাসের ট্রেন্ড দেখানো হচ্ছে।
async function _renderMineChart(root, uid) {
  const chartEl = root.querySelector('#mine-chart');
  const lblEl   = root.querySelector('#mine-chart-lbl');
  if (!chartEl) return;
  chartEl.innerHTML = `<div style="width:100%;text-align:center;color:var(--ink4);font-size:11px">${t('loading')}</div>`;

  const range = [];
  for (let i=5; i>=0; i--) {
    const d = new Date(TODAY.getFullYear(), TODAY.getMonth()-i, 1);
    range.push({ vy: d.getFullYear(), vm: d.getMonth(), isCurrent: i===0 });
  }

  const monthDocs = await Promise.all(range.map(({vy,vm,isCurrent})=>
    // চলতি viewed month হলে আগে থেকেই মেমরিতে থাকা _mealsByUid ব্যবহার —
    // extra read লাগবে না
    (vy===_vy && vm===_vm) ? Promise.resolve(_mealsByUid[uid])
    : getMemberMonthMeals(_ctx.messId, vy, vm, uid)
  ));

  const months = range.map((r,i)=>({
    label: `${moName(r.vm).slice(0,3)} ${r.vy}`,
    meals: monthTotals(monthDocs[i]).total,
    isCurrent: r.isCurrent,
  }));

  const max = Math.max(...months.map(m=>m.meals), 1);
  chartEl.innerHTML = months.map(m => {
    const h = Math.round((m.meals/max)*100);
    return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px">
  <span style="font-size:10px;font-weight:700;color:${m.isCurrent?'var(--g1)':'var(--ink4)'}">
    ${m.meals||''}
  </span>
  <div style="width:100%;height:${Math.max(h,4)}px;
    background:${m.isCurrent?'var(--g2)':'var(--g6)'};
    border-radius:4px 4px 0 0;transition:.3s"></div>
</div>`;
  }).join('');

  if (lblEl) lblEl.innerHTML = months.map(m =>
    `<div style="flex:1;text-align:center;font-size:10px;overflow:hidden;
      color:${m.isCurrent?'var(--g1)':'var(--ink4)'};
      font-weight:${m.isCurrent?'700':'400'}">
      ${m.label.split(' ')[0]}
    </div>`
  ).join('');
}

function _renderMineCal(root, uid) {
  const slots = _ctx.messSettings?.slots||[t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const days  = dim(_vy,_vm);
  const el    = root.querySelector('#mine-cal');
  if(!el) return;

  let html=`<table class="dt" style="min-width:${90+slots.length*46}px">
<thead><tr><th class="tl">${t('lbl_date')}</th>
${slots.map(s=>`<th style="font-size:10px">${_e(s)}</th>`).join('')}
<th>${t('total_word')}</th></tr></thead><tbody>`;
  let total=0;
  const slotTot = new Array(slots.length).fill(0);
  const monthDoc = _mealsByUid[uid];
  for(let d=1;d<=days;d++){
    const data=monthDoc?.days?.[pad(d)]||{};
    const s=data.slots||[]; const g=guestCount(data.guestSlots);
    const gs=splitGuestBySlot(data.guestSlots, slots.length);
    const t2=s.filter(Boolean).length+g; total+=t2;
    slots.forEach((_,i)=>{ slotTot[i]+=(s[i]?1:0)+(gs[i]||0); });
    html+=`<tr${t2>0?' style="background:var(--g8)"':''}>
<td class="tl" style="font-size:12px">${d} ${moName(_vm).slice(0,3)}</td>
${slots.map((_,i)=>`<td><div class="mdot ${s[i]?'don':'doff'}" style="margin:0 auto">${s[i]?'✓':''}</div>${gs[i]>0?`<div style="font-size:10px;font-weight:700;color:var(--b0);margin-top:2px">+${gs[i]}👤</div>`:''}</td>`).join('')}
<td style="font-weight:${t2>0?'700':'400'};color:${t2>0?'var(--g1)':'var(--ink4)'}">${t2||'—'}</td>
</tr>`;
  }
  html+=`<tr class="tf"><td class="tl">${t('total_word')}</td>${slotTot.map(n=>`<td>${n||'—'}</td>`).join('')}<td>${total}</td></tr></tbody></table>`;
  el.innerHTML=html;
}

function _renderMineTx(root, uid) {
  const el=root.querySelector('#mine-tx-table');
  if(!el) return;

  const myDeps=_deposits.filter(d=>d.memberId===uid);
  const myExps=_expenses.filter(e=>e.addedBy===uid);

  if(!myDeps.length && !myExps.length){
    el.innerHTML=`<div style="padding:14px;text-align:center;color:var(--ink4)">${t('report_no_tx_month')}</div>`;
    return;
  }

  const rows=[
    ...myDeps.map(d=>({date:d.date, type:t('tx_type_deposit'), note:_e(d.note||''), amount:parseFloat(d.amount)||0, sign:1, autoFromBazar:d.autoFromBazar})),
    ...myExps.map(e=>({date:e.date, type:t('tx_type_bazar'), note:_e(e.item||''), amount:parseFloat(e.amount)||0, sign:-1})),
  ].sort((a,b)=>b.date?.localeCompare(a.date||'')||0);

  el.innerHTML=`<table class="dt">
<thead><tr><th class="tl">${t('lbl_date')}</th><th class="tl">${t('th_type')}</th><th class="tl">${t('th_details')}</th><th>${t('lbl_amount_short')}</th></tr></thead>
<tbody>
${rows.map(r=>`<tr>
  <td class="tl">${r.date||'—'}</td>
  <td class="tl">
    <span style="font-size:11px;padding:2px 7px;border-radius:6px;font-weight:700;
      background:${r.sign>0?'var(--g7)':'var(--r4)'};color:${r.sign>0?'var(--g1)':'var(--r1)'}">
      ${r.sign>0?'⬆ '+r.type:'⬇ '+r.type}
    </span>
    ${r.autoFromBazar?'<span style="font-size:9px;color:var(--ink3)"> (auto)</span>':''}
  </td>
  <td class="tl">${r.note}</td>
  <td style="font-weight:700;font-family:var(--mono);color:${r.sign>0?'var(--g1)':'var(--r1)'}">
    ${r.sign>0?'+':'-'}${taka(r.amount)}
  </td>
</tr>`).join('')}
</tbody>
</table>`;
}

// ── Export ───────────────────────────────────────────────────────────────────
function _export(root) {
  if(!window.XLSX){ toast(t('xlsx_not_loaded'),'er'); return; }
  exportExcel({
    messName:  _ctx.messData?.name||t('default_mess_name'),
    month: _vm, year: _vy,
    members: _members, meals: _flatMealsForExport(),
    expenses: _expenses, deposits: _deposits,
    slots: _ctx.messSettings?.slots||[t('home_default_morning'),t('home_default_noon'),t('home_default_night')],
    profile: _ctx.profile,
    isMessTab: _activeTab==='mess',
    rent: _rent,
  });
}

function _exportPDFShared(root) {
  exportPDF({
    messName:    _ctx.messData?.name||t('default_mess_name'),
    messAddress: _ctx.messData?.address||'',
    month: _vm, year: _vy,
    members: _members, meals: _flatMealsForExport(),
    expenses: _expenses, deposits: _deposits,
    slots: _ctx.messSettings?.slots||[t('home_default_morning'),t('home_default_noon'),t('home_default_night')],
    profile: _ctx.profile,
    isMessTab: _activeTab==='mess',
    rent: _rent,
  });
}

// ✅ mess-admin/co-admin — এক ক্লিকে সব সদস্যের নিজস্ব রিপোর্ট একটাই PDF-এ,
// প্রতিটা সদস্যের রিপোর্ট আলাদা পেজ থেকে শুরু হবে
function _exportBulkPDF(root) {
  exportBulkMemberPDF({
    messName:    _ctx.messData?.name||t('default_mess_name'),
    messAddress: _ctx.messData?.address||'',
    month: _vm, year: _vy,
    members: _members, meals: _flatMealsForExport(),
    expenses: _expenses, deposits: _deposits,
    slots: _ctx.messSettings?.slots||[t('home_default_morning'),t('home_default_noon'),t('home_default_night')],
    rent: _rent,
  });
}

