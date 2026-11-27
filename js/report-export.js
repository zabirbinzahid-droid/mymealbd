// report-export.js — v18: light colors matching template exactly, fixed Excel export

import { taka, takaF, pad, moName, dim, escapeHtml as _e, t, tf, catLabel } from './utils.js';
import { guestCount, splitGuestBySlot } from './meal-schema.js';
import { BRAND_LOGO_BASE64, APP_LOGO_BASE64 } from './brand-logo.js';

// ── SheetJS (XLSX) lazy loader ──────────────────────────────────────────────
// ~900KB লাইব্রেরি, শুধু Excel export চাইলেই লোড হবে — প্রতি পেজ লোডে না।
// (আগে index.html-এ <head>-এ blocking script হিসেবে থাকতো, যেটা মোবাইলে
//  প্রতিটা পেজ লোডে অপ্রয়োজনীয়ভাবে ডাউনলোড+পার্স হয়ে অ্যাপ স্লো করে দিতো)
let _xlsxLoadingPromise = null;
function _ensureXLSX() {
  if (typeof window.XLSX !== 'undefined') return Promise.resolve();
  if (_xlsxLoadingPromise) return _xlsxLoadingPromise;
  _xlsxLoadingPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = () => resolve();
    s.onerror = () => { _xlsxLoadingPromise = null; reject(new Error(t('report_export_411'))); };
    document.head.appendChild(s);
  });
  return _xlsxLoadingPromise;
}

const B = {
  name:    'My Meal BD',
  get tagline() { return t('rx_tagline'); },
  dev:     'EXIT EXCIT',
  green:   '#1f7a45',   // হালকা সবুজ (টেমপ্লেট অনুযায়ী)
  dark:    '#1a5c32',
  accent:  '#e8a838',
  light:   '#eaf5ee',   // হালকা ব্যাকগ্রাউন্ড
  border:  '#cfe6d8',
  grayBar: '#6b6b6b',
};

function _buildCSS() {
  return `
@import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&family=Roboto:wght@400;700&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
@page{ size:A4; margin:0; }
html,body{font-family:'Hind Siliguri','Roboto',Arial,sans-serif;font-size:10.5px;color:#2a2a2a;background:#fff}

/* ── HEADER/FOOTER প্রতি প্রিন্টেড পেজে সঠিকভাবে repeat + স্পেস reserve
      করার জন্য পুরো ডকুমেন্ট একটা <table>-এ wrap করা হয়েছে (thead/tfoot
      ব্যবহার করে) — এটাই ব্রাউজারের নেটিভ, নির্ভরযোগ্য pagination কৌশল।
      (আগে position:fixed ব্যবহার হতো — সেটা প্রতি পেজে header/footer
      *দেখাতো* ঠিকই, কিন্তু body-র padding-top/bottom মাত্র একবারই effect
      করতো (পেজ ১-এ), তাই পেজ ২+ এ content header/footer-এর নিচে/পেছনে
      চাপা পড়ে যেত — thead/tfoot ব্যবহার করলে ব্রাউজার নিজেই প্রতি পেজে
      সঠিক জায়গা reserve করে, কোনো manual height-measurement লাগে না।) ── */
#print-shell{ width:100%; border-collapse:collapse; }
#print-shell > thead{ display:table-header-group; }
#print-shell > tfoot{ display:table-footer-group; }
#print-shell td{ padding:0; }
/* outer shell-এর tbody row-টা পুরো রিপোর্ট বডি ধারণ করে (বহু পেজ জুড়ে) —
   তাই সাধারণ 'tr{page-break-inside:avoid}' rule (নিচে, ইনার ডেটা-টেবিলের
   row-এর জন্য) এখানে override করা দরকার, নাহলে পুরো বডি এক পেজে রাখার
   চেষ্টা হতো */
#print-shell > tbody > tr, #print-shell > tbody > tr > td{ page-break-inside:auto; }

/* HEADER — exactly like template */
.hdr{
  display:flex;align-items:center;
  padding:14px 22px;
  background:${B.light};
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
.hdr-logo{
  width:58px;height:58px;margin-right:14px;flex-shrink:0;
  border-radius:10px;overflow:hidden;
  background:${B.green};
  display:flex;align-items:center;justify-content:center;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
.hdr-logo img{width:78%;height:78%;object-fit:contain}
.hdr-mid{flex:1}
.hdr-title{font-size:21px;font-weight:700;color:#1a1a1a;line-height:1.15}
.hdr-sub{font-size:10px;color:#4a7055;margin-top:3px}
.hdr-right{text-align:right;flex-shrink:0}
.hdr-report{font-size:12px;font-weight:700;color:#1a1a1a;letter-spacing:.3px}
.hdr-gen{font-size:9.5px;color:#777;margin-top:5px}

.divider{height:4px;background:${B.grayBar};-webkit-print-color-adjust:exact;print-color-adjust:exact}

/* META ROW — light green like template */
.meta{
  display:grid;grid-template-columns:1fr 1fr 1fr;
  background:${B.light};
  padding:14px 22px 18px;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
.mc{padding-right:14px}
.ml{font-size:10.5px;font-weight:700;color:#1a1a1a;margin-bottom:8px}
.mline{border-bottom:1px solid #888;height:16px}
.mv{font-size:11px;color:#1a1a1a;padding-bottom:2px}

/* BODY */
.body{padding:18px 22px}

/* SUMMARY — very light pastel boxes */
.sum{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}
.sb2{
  border:1px solid ${B.border};border-radius:8px;
  padding:10px 12px;background:#f7fbf8;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
.sl{font-size:9px;font-weight:700;color:#5a8a6a;text-transform:uppercase;letter-spacing:.3px}
.sv{font-size:18px;font-weight:700;color:#1a5c32;margin-top:3px;font-family:'Roboto',sans-serif}
.ss{font-size:9px;margin-top:2px;color:#888}
.pos{color:#1f7a45;font-weight:700}
.neg{color:#c0504d;font-weight:700}

.sec{
  font-size:12px;font-weight:700;color:#1a1a1a;
  border-bottom:2px solid ${B.green};
  padding-bottom:5px;margin:18px 0 10px;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}

table{width:100%;border-collapse:collapse;font-size:10px;margin-bottom:16px}
thead tr{background:${B.green};-webkit-print-color-adjust:exact;print-color-adjust:exact}
thead th{color:#fff;padding:6px 8px;text-align:left;font-weight:700;font-size:9.5px}
th.r,td.r{text-align:right}
th.c,td.c{text-align:center}
tbody tr:nth-child(even){background:#f5faf6;-webkit-print-color-adjust:exact;print-color-adjust:exact}
tbody td{padding:5px 8px;border-bottom:1px solid #ebf3ed;vertical-align:top}
tfoot tr{background:#e3f0e7;-webkit-print-color-adjust:exact;print-color-adjust:exact}
tfoot td{padding:6px 8px;font-weight:700;border-top:1.5px solid ${B.green}}
.don{
  display:inline-block;width:14px;height:14px;border-radius:50%;
  background:${B.green};color:#fff;font-size:8px;text-align:center;line-height:14px;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
.doff{
  display:inline-block;width:14px;height:14px;border-radius:50%;
  background:#f0f0f0;border:1px solid #ddd;font-size:8px;text-align:center;line-height:14px;
}

.sign{display:grid;grid-template-columns:repeat(3,1fr);gap:32px;margin-top:30px;padding-top:14px}
.sign-box{text-align:center}
.sign-line{border-bottom:1px solid #555;height:30px;margin-bottom:5px}
.sign-lbl{font-size:9.5px;color:#555}

/* FOOTER — exactly like template: light green bar + logo right */
.ftr-page{padding:0 22px 4px;text-align:right}
.ftr-page span{font-size:9px;color:${B.accent}}
.ftr{
  background:${B.light};
  display:flex;align-items:center;justify-content:space-between;
  padding:10px 22px;
  border-top:1px solid ${B.border};
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
.fl{font-size:13px;font-weight:700;color:#1a1a1a}
.fm{font-size:10px;color:#4a4a4a}
.fr{display:flex;align-items:center;gap:8px}
.fd{font-size:9.5px;color:#4a4a4a}
.fd strong{color:#e09a2e;font-weight:700}
.flogo{
  width:30px;height:30px;border-radius:6px;overflow:hidden;
  display:flex;align-items:center;justify-content:center;
  background:${B.green};flex-shrink:0;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
.flogo img{width:82%;height:82%;object-fit:contain}

@media print{
  tr{page-break-inside:avoid}
  thead{display:table-header-group}
  tfoot{display:table-footer-group}
  .sec{page-break-after:avoid}
}
@media screen{
  /* স্ক্রিনে preview দেখার সময়ও ঠিকভাবে দেখানোর জন্য */
  body{ max-width:210mm; margin:0 auto; box-shadow:0 0 12px rgba(0,0,0,.15); }
}`;
}


// ── মিলের হিসাবের সাধারণ helper ───────────────────────────────────────────
// প্রতি সদস্যের মাসের হিসাব: মোট মিল, গেস্ট কত, আর প্রতি বেলার সংখ্যা (গেস্টসহ)
function _memberStats(meals, monthPfx, uid, slotCount) {
  let ml=0, gl=0;
  const slotTot = new Array(slotCount).fill(0);
  Object.entries(meals||{}).forEach(([key,data]) => {
    if (key.startsWith(monthPfx) && key.endsWith('_'+uid)) {
      const s  = data.slots||[];
      const gs = splitGuestBySlot(data.guestSlots, slotCount);
      ml += s.filter(Boolean).length;
      gl += guestCount(data.guestSlots);
      for (let i=0;i<slotCount;i++) slotTot[i] += (s[i]?1:0) + (gs[i]||0);
    }
  });
  return { ml, gl, slotTot };
}

// দিনের টেবিলের একটা বেলার ঘর: মিল থাকলে ✓, গেস্ট থাকলে একই ঘরে "+n গেস্ট"
function _slotCellHtml(on, g) {
  return `<td class="c"><span class="${on?'don':'doff'}">${on?'✓':''}</span>${g>0?`<div style="font-size:8px;font-weight:700;color:#0b3d91">${tf('report_export_414',{0:(g)})}</div>`:''}</td>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// PDF Export
// ─────────────────────────────────────────────────────────────────────────────
export function exportPDF({ messName, messAddress, month, year, members,
  meals, expenses, deposits, slots, profile, isMessTab, rent }) {

  try {
    const moLabel   = `${moName(month)} ${year}`;
    const monthPfx  = `${year}_${pad(month+1)}`;
    const generated = new Date().toLocaleDateString('en-GB');
    const uid       = profile?.uid;

    const SL = (slots && slots.length) ? slots : [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
    let grandMeals = 0;
    const memberData = (members||[]).map(m => {
      const { ml, gl, slotTot } = _memberStats(meals, monthPfx, m.uid, SL.length);
      const all=ml+gl; grandMeals+=all;
      const dep=(deposits||[]).filter(d=>d.memberId===m.uid)
        .reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
      return {...m,meals:ml,guest:gl,all,dep,slotTot};
    });
    const totalBazar   = (expenses||[]).reduce((s,e)=>s+(parseFloat(e.amount)||0),0);
    const totalDeposit = (deposits||[]).reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
    const mealRate     = grandMeals>0 ? totalBazar/grandMeals : 0;
    memberData.forEach(m=>{ m.cost=m.all*mealRate; m.balance=m.dep-m.cost; });

    const myData   = !isMessTab ? memberData.find(m=>m.uid===uid)||{} : null;
    const metaName = isMessTab ? (messName||t('members_221')) : (profile?.name||'—');
    const metaMem  = isMessTab ? `${members.length}` : '—';

    const bazarList = isMessTab ? (expenses||[]) : (expenses||[]).filter(e=>e.addedBy===uid);
    const depList   = isMessTab ? (deposits||[]) : (deposits||[]).filter(d=>d.memberId===uid);

    const CSS = _buildCSS();

    // ── Build body sections ──
    let body = `<div class="body">`;
    body += `<div class="sum">
<div class="sb2"><div class="sl">${t('month_close_245')}</div>
  <div class="sv">${isMessTab?grandMeals:(myData?.all||0)}</div>
  <div class="ss">${isMessTab?t('report_export_415'):t('profile_319')}</div></div>
<div class="sb2"><div class="sl">${t('month_close_246')}</div>
  <div class="sv">${takaF(mealRate)}</div>
  <div class="ss">${t('month_close_247')}</div></div>
<div class="sb2"><div class="sl">${isMessTab?t('month_close_248'):t('month_close_266')}</div>
  <div class="sv">${isMessTab?taka(totalBazar):takaF(myData?.cost||0)}</div></div>
<div class="sb2"><div class="sl">${isMessTab?t('month_close_249'):t('profile_320')}</div>
  <div class="sv">${isMessTab?taka(totalDeposit):taka(myData?.dep||0)}</div>
  ${myData?`<div class="ss ${(myData.balance||0)>=0?'pos':'neg'}">${tf('report_export_416',{0:(takaF(myData.balance||0))})}</div>`:''}
</div></div>`;

    if (isMessTab) {
      body += `<div class="sec">${t('report_export_417')}</div>
<table>
<thead><tr>
  <th>${t('members_222')}</th>${SL.map(x=>`<th class="r">${_e(x)}</th>`).join('')}
  <th class="r">${t('month_close_245')}</th><th class="r">${t('report_export_418')}</th>
  <th class="r">${t('report_export_419')}</th><th class="r">${t('report_export_420')}</th>
</tr></thead>
<tbody>
${memberData.map(m=>`<tr>
<td style="font-weight:600">${_e(m.name||m.email)}</td>
${SL.map((_,i)=>`<td class="r">${m.slotTot[i]||'—'}</td>`).join('')}
<td class="r" style="font-weight:700">${m.all}${m.guest>0?`<br><span style="font-weight:400;font-size:8px;color:#555">${tf('bua_view_167',{0:(m.guest)})}</span>`:''}</td>
<td class="r">৳${m.cost.toFixed(2)}</td>
<td class="r">৳${m.dep.toFixed(2)}</td>
<td class="r ${m.balance>=0?'pos':'neg'}">৳${m.balance.toFixed(2)}</td>
</tr>`).join('')}
</tbody>
<tfoot><tr>
<td>${t('calendar_189')}</td>${SL.map((_,i)=>`<td class="r">${memberData.reduce((a,m)=>a+(m.slotTot[i]||0),0)||'—'}</td>`).join('')}
<td class="r">${grandMeals}</td>
<td class="r">৳${totalBazar.toFixed(2)}</td>
<td class="r">৳${totalDeposit.toFixed(2)}</td>
<td class="r ${totalDeposit>=totalBazar?'pos':'neg'}">৳${(totalDeposit-totalBazar).toFixed(2)}</td>
</tr></tfoot>
</table>`;

      // ✅ বাসা ভাড়া — মেস রিপোর্টে সবসময় দেখাবে
      if (rent && rent.enabled) {
        const rentApprovedByMember = {};
        (rent.deposits||[]).filter(d=>d.status==='approved').forEach(d=>{
          rentApprovedByMember[d.memberId] = (rentApprovedByMember[d.memberId]||0) + (parseFloat(d.amount)||0);
        });
        const rentTotalPaid = Object.values(rentApprovedByMember).reduce((a,b)=>a+b,0);
        const rentTotalDue  = Math.max(0, (rent.total||0) - rentTotalPaid);
        body += `<div class="sec">${t('report_export_421')}</div>
<div class="sum">
<div class="sb2"><div class="sl">${t('report_export_422')}</div><div class="sv">৳${(rent.total||0).toFixed(2)}</div></div>
<div class="sb2"><div class="sl">${t('report_export_423')}</div><div class="sv">৳${(rent.perHead||0).toFixed(2)}</div></div>
<div class="sb2"><div class="sl">${t('month_close_249')}</div><div class="sv">৳${rentTotalPaid.toFixed(2)}</div></div>
<div class="sb2"><div class="sl">${t('report_export_424')}</div><div class="sv">৳${rentTotalDue.toFixed(2)}</div></div>
</div>
<table>
<thead><tr><th>${t('members_222')}</th><th class="r">${t('report_export_425')}</th><th class="r">${t('report_export_419')}</th><th class="r">${t('report_export_426')}</th></tr></thead>
<tbody>
${(rent.members||[]).map(m=>{
  const paid = rentApprovedByMember[m.uid]||0;
  const due  = (rent.perHead||0) - paid;
  return `<tr>
<td style="font-weight:600">${_e(m.name||m.email)}</td>
<td class="r">৳${(rent.perHead||0).toFixed(2)}</td>
<td class="r">৳${paid.toFixed(2)}</td>
<td class="r ${due>0?'neg':'pos'}">৳${due.toFixed(2)}</td>
</tr>`;
}).join('')}
</tbody>
</table>`;
      }
    } else {
      const sl   = SL;
      const days = dim(year, month);
      const pfx  = `${year}_${pad(month+1)}`;
      let total  = 0, rows = '';
      const slotTotals = new Array(sl.length).fill(0);
      for (let d=1;d<=days;d++){
        const key  = `${pfx}_${pad(d)}_${uid}`;
        const data = (meals||{})[key]||{};
        const s    = data.slots||[];
        const g    = guestCount(data.guestSlots);
        const gs   = splitGuestBySlot(data.guestSlots, sl.length);
        const t    = s.filter(Boolean).length+g; total+=t;
        sl.forEach((_,i)=>{ slotTotals[i] += (s[i]?1:0)+(gs[i]||0); });
        rows+=`<tr>
<td>${d} ${moName(month)}</td>
${sl.map((_,i)=>_slotCellHtml(s[i], gs[i])).join('')}
<td class="r" style="font-weight:${t?'700':'400'}">${t||'—'}</td>
</tr>`;
      }
      body += `<div class="sec">${tf('report_export_427',{0:(moLabel)})}</div>
<table>
<thead><tr>
<th>${t('report_export_428')}</th>
${sl.map(x=>`<th class="c" style="font-size:9px">${_e(x)}</th>`).join('')}
<th class="r">${t('calendar_189')}</th>
</tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr>
<td>${t('month_close_245')}</td>${slotTotals.map(n=>`<td class="c">${n||'—'}</td>`).join('')}<td class="r">${total}</td>
</tr></tfoot>
</table>`;
    }

    if (bazarList.length) {
      body += `<div class="sec">${t('report_export_429')}</div>
<table>
<thead><tr>
<th>${t('report_export_428')}</th><th>${t('report_export_430')}</th><th>${t('report_export_431')}</th><th>${t('report_export_432')}</th><th class="r">${t('report_export_433')}</th>
</tr></thead>
<tbody>
${bazarList.map(e=>`<tr>
<td>${e.date||'—'}</td>
<td>${_e(catLabel(e.category))}</td>
<td>${_e(e.item||'')}${e.note?`<br><span style="color:#777;font-size:9px">${_e(e.note)}</span>`:''}</td>
<td>${_e(e.addedByName||'—')}</td>
<td class="r" style="font-weight:700">৳${parseFloat(e.amount||0).toFixed(2)}</td>
</tr>`).join('')}
</tbody>
<tfoot><tr>
<td colspan="4">${t('month_close_248')}</td>
<td class="r">৳${bazarList.reduce((s,e)=>s+(parseFloat(e.amount)||0),0).toFixed(2)}</td>
</tr></tfoot>
</table>`;
    }

    if (depList.length) {
      body += `<div class="sec">${t('report_export_434')}</div>
<table>
<thead><tr>
<th>${t('report_export_428')}</th><th>${t('members_222')}</th><th>${t('report_export_435')}</th><th class="r">${t('report_export_433')}</th>
</tr></thead>
<tbody>
${depList.map(d=>`<tr>
<td>${d.date||'—'}</td>
<td>${_e(d.memberName||'—')}</td>
<td>${_e(d.note||'')}</td>
<td class="r" style="font-weight:700">৳${parseFloat(d.amount||0).toFixed(2)}</td>
</tr>`).join('')}
</tbody>
<tfoot><tr>
<td colspan="3">${t('month_close_249')}</td>
<td class="r">৳${depList.reduce((s,d)=>s+(parseFloat(d.amount)||0),0).toFixed(2)}</td>
</tr></tfoot>
</table>`;
    }

    body += `<div class="sign">
<div class="sign-box"><div class="sign-line"></div><div class="sign-lbl">Manager Signature</div></div>
<div class="sign-box"><div class="sign-line"></div><div class="sign-lbl">Member Representative</div></div>
<div class="sign-box"><div class="sign-line"></div><div class="sign-lbl">Date</div></div>
</div>`;
    body += `</div>`;

    const html = `<!DOCTYPE html>
<html lang="bn"><head>
<meta charset="UTF-8"/>
<title>${_e(metaName)} — ${moLabel}</title>
<style>${CSS}</style>
</head><body>

<table id="print-shell">
  <!-- HEADER (টেমপ্লেট অনুযায়ী) — thead হওয়ায় ব্রাউজার নিজে থেকেই প্রতি
       প্রিন্টেড পেজে এটা repeat করবে এবং body-র জন্য সঠিক জায়গা reserve করবে -->
  <thead><tr><td>
    <div class="hdr">
      <div class="hdr-logo"><img src="${APP_LOGO_BASE64}" alt="app logo"/></div>
      <div class="hdr-mid">
        <div class="hdr-title">${_e(B.name)}</div>
        <div class="hdr-sub">${_e(B.tagline)}</div>
      </div>
      <div class="hdr-right">
        <div class="hdr-report">MONTHLY REPORT</div>
        <div class="hdr-gen">Generated: ${generated}</div>
      </div>
    </div>
    <div class="divider"></div>
    <div class="meta">
      <div class="mc">
        <div class="ml">Mess Name / Name:</div>
        <div class="mv">${_e(metaName)}</div>
        <div class="mline"></div>
      </div>
      <div class="mc">
        <div class="ml">Month / Year:</div>
        <div class="mv">${moLabel}</div>
        <div class="mline"></div>
      </div>
      <div class="mc">
        <div class="ml">Total Members:</div>
        <div class="mv">${metaMem}</div>
        <div class="mline"></div>
      </div>
    </div>
  </td></tr></thead>

  <!-- FOOTER (টেমপ্লেট অনুযায়ী) — tfoot হওয়ায় প্রতি প্রিন্টেড পেজের নিচে repeat হবে -->
  <tfoot><tr><td>
    <div class="ftr">
      <div class="fl">${_e(B.name)}</div>
      <div class="fm">Smart Mess Management Solution</div>
      <div class="fr">
        <div class="fd">Developed by <strong>${_e(B.dev)}</strong></div>
        <div class="flogo"><img src="${BRAND_LOGO_BASE64}" alt="logo"/></div>
      </div>
    </div>
  </td></tr></tfoot>

  <!-- BODY — single continuous content; browser নিজেই একাধিক পেজে ভাগ করবে -->
  <tbody><tr><td>
    ${body}
  </td></tr></tbody>
</table>

</body></html>`;

    const w = window.open('','_blank','width=960,height=820');
    if (!w) { alert(t('report_export_436')); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 1000);

  } catch(err) {
    console.error('PDF export error:', err);
    alert(''+t('report_export_437')+' ' + err.message);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Bulk PDF — প্রতিটা সদস্যের নিজস্ব রিপোর্ট একটাই PDF-এ, একজনের পর একজন
// (mess-admin/co-admin যাতে এক ক্লিকে সবার রিপোর্ট প্রিন্ট করতে পারে)
// ─────────────────────────────────────────────────────────────────────────────
export function exportBulkMemberPDF({ messName, messAddress, month, year,
  members, meals, expenses, deposits, slots, rent }) {

  try {
    const moLabel   = `${moName(month)} ${year}`;
    const monthPfx  = `${year}_${pad(month+1)}`;
    const generated = new Date().toLocaleDateString('en-GB');
    const sl        = slots||[t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
    const days      = dim(year, month);
    const pfx       = `${year}_${pad(month+1)}`;

    // ✅ মিল-রেট পুরো মেসের জন্য একবারই হিসাব হয় (সব সদস্যের রিপোর্টে একই
    // রেট ব্যবহৃত হবে) — exportPDF-এর mess-tab হিসাবের মতোই
    const SL = (slots && slots.length) ? slots : [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
    let grandMeals = 0;
    const memberData = (members||[]).map(m => {
      const { ml, gl, slotTot } = _memberStats(meals, monthPfx, m.uid, SL.length);
      const all=ml+gl; grandMeals+=all;
      const dep=(deposits||[]).filter(d=>d.memberId===m.uid)
        .reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
      return {...m,meals:ml,guest:gl,all,dep,slotTot};
    });
    const totalBazar = (expenses||[]).reduce((s,e)=>s+(parseFloat(e.amount)||0),0);
    const mealRate   = grandMeals>0 ? totalBazar/grandMeals : 0;
    memberData.forEach(m=>{ m.cost=m.all*mealRate; m.balance=m.dep-m.cost; });

    // ✅ রেন্ট — প্রতি সদস্যের অনুমোদিত জমা (rent.js/exportPDF এর মতোই হিসাব)
    const rentApprovedByMember = {};
    if (rent && rent.enabled) {
      (rent.deposits||[]).filter(d=>d.status==='approved').forEach(d=>{
        rentApprovedByMember[d.memberId] = (rentApprovedByMember[d.memberId]||0) + (parseFloat(d.amount)||0);
      });
    }

    const sections = memberData.map((m, idx) => {
      const bazarList = (expenses||[]).filter(e=>e.addedBy===m.uid);
      const depList   = (deposits||[]).filter(d=>d.memberId===m.uid);
      const inRent    = rent && rent.enabled && (rent.members||[]).some(rm=>rm.uid===m.uid);

      let rows='', total=0;
      const slotTotals = new Array(sl.length).fill(0);
      for (let d=1; d<=days; d++) {
        const key  = `${pfx}_${pad(d)}_${m.uid}`;
        const data = (meals||{})[key]||{};
        const s    = data.slots||[];
        const g    = guestCount(data.guestSlots);
        const gs   = splitGuestBySlot(data.guestSlots, sl.length);
        const t    = s.filter(Boolean).length+g; total+=t;
        sl.forEach((_,i)=>{ slotTotals[i] += (s[i]?1:0)+(gs[i]||0); });
        rows += `<tr>
<td>${d} ${moName(month)}</td>
${sl.map((_,i)=>_slotCellHtml(s[i], gs[i])).join('')}
<td class="r" style="font-weight:${t?'700':'400'}">${t||'—'}</td>
</tr>`;
      }

      let sec = `<div class="body">`;
      sec += `<div class="sec" style="background:${B.light};padding:8px 12px;margin:-18px -22px 14px;
        font-size:14px;-webkit-print-color-adjust:exact;print-color-adjust:exact">
        👤 ${_e(m.name||m.email)}
      </div>`;
      sec += `<div class="sum">
<div class="sb2"><div class="sl">${t('month_close_245')}</div><div class="sv">${m.all}</div><div class="ss">${t('profile_319')}</div></div>
<div class="sb2"><div class="sl">${t('month_close_246')}</div><div class="sv">${takaF(mealRate)}</div><div class="ss">${t('month_close_247')}</div></div>
<div class="sb2"><div class="sl">${t('month_close_266')}</div><div class="sv">${takaF(m.cost)}</div></div>
<div class="sb2"><div class="sl">${t('report_export_438')}</div><div class="sv">${taka(m.dep)}</div>
  <div class="ss ${m.balance>=0?'pos':'neg'}">${tf('report_export_416',{0:(takaF(m.balance))})}</div>
</div></div>`;

      sec += `<div class="sec">${tf('report_export_427',{0:(moLabel)})}</div>
<table>
<thead><tr>
<th>${t('report_export_428')}</th>
${sl.map(x=>`<th class="c" style="font-size:9px">${_e(x)}</th>`).join('')}
<th class="r">${t('calendar_189')}</th>
</tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr>
<td>${t('month_close_245')}</td>${slotTotals.map(n=>`<td class="c">${n||'—'}</td>`).join('')}<td class="r">${total}</td>
</tr></tfoot>
</table>`;

      if (bazarList.length) {
        sec += `<div class="sec">${t('report_export_429')}</div>
<table>
<thead><tr>
<th>${t('report_export_428')}</th><th>${t('report_export_430')}</th><th>${t('report_export_431')}</th><th>${t('report_export_432')}</th><th class="r">${t('report_export_433')}</th>
</tr></thead>
<tbody>
${bazarList.map(e=>`<tr>
<td>${e.date||'—'}</td>
<td>${_e(catLabel(e.category))}</td>
<td>${_e(e.item||'')}${e.note?`<br><span style="color:#777;font-size:9px">${_e(e.note)}</span>`:''}</td>
<td>${_e(e.addedByName||'—')}</td>
<td class="r" style="font-weight:700">৳${parseFloat(e.amount||0).toFixed(2)}</td>
</tr>`).join('')}
</tbody>
<tfoot><tr>
<td colspan="4">${t('month_close_248')}</td>
<td class="r">৳${bazarList.reduce((s,e)=>s+(parseFloat(e.amount)||0),0).toFixed(2)}</td>
</tr></tfoot>
</table>`;
      }

      if (depList.length) {
        sec += `<div class="sec">${t('report_export_434')}</div>
<table>
<thead><tr>
<th>${t('report_export_428')}</th><th>${t('members_222')}</th><th>${t('report_export_435')}</th><th class="r">${t('report_export_433')}</th>
</tr></thead>
<tbody>
${depList.map(d=>`<tr>
<td>${d.date||'—'}</td>
<td>${_e(d.memberName||'—')}</td>
<td>${_e(d.note||'')}</td>
<td class="r" style="font-weight:700">৳${parseFloat(d.amount||0).toFixed(2)}</td>
</tr>`).join('')}
</tbody>
<tfoot><tr>
<td colspan="3">${t('month_close_249')}</td>
<td class="r">৳${depList.reduce((s,d)=>s+(parseFloat(d.amount)||0),0).toFixed(2)}</td>
</tr></tfoot>
</table>`;
      }

      if (inRent) {
        const paid = rentApprovedByMember[m.uid]||0;
        const due  = (rent.perHead||0) - paid;
        sec += `<div class="sec">${t('report_export_421')}</div>
<div class="sum">
<div class="sb2"><div class="sl">${t('report_export_439')}</div><div class="sv">৳${(rent.perHead||0).toFixed(2)}</div></div>
<div class="sb2"><div class="sl">${t('report_export_438')}</div><div class="sv">৳${paid.toFixed(2)}</div></div>
<div class="sb2"><div class="sl">${t('billing_24')}</div><div class="sv ${due>0?'neg':'pos'}">৳${due.toFixed(2)}</div></div>
</div>`;
      }

      sec += `</div>`;
      const pageBreak = idx>0 ? ' style="page-break-before:always"' : '';
      return `<div${pageBreak}>${sec}</div>`;
    }).join('');

    const CSS = _buildCSS();
    const html = `<!DOCTYPE html>
<html lang="bn"><head>
<meta charset="UTF-8"/>
<title>${tf('report_export_440',{0:(_e(messName||t('members_221'))),1:(moLabel)})}</title>
<style>${CSS}</style>
</head><body>

<table id="print-shell">
  <thead><tr><td>
    <div class="hdr">
      <div class="hdr-logo"><img src="${APP_LOGO_BASE64}" alt="app logo"/></div>
      <div class="hdr-mid">
        <div class="hdr-title">${_e(B.name)}</div>
        <div class="hdr-sub">${_e(B.tagline)}</div>
      </div>
      <div class="hdr-right">
        <div class="hdr-report">${t('report_export_441')}</div>
        <div class="hdr-gen">Generated: ${generated}</div>
      </div>
    </div>
    <div class="divider"></div>
    <div class="meta">
      <div class="mc">
        <div class="ml">Mess Name:</div>
        <div class="mv">${_e(messName||t('members_221'))}</div>
        <div class="mline"></div>
      </div>
      <div class="mc">
        <div class="ml">Month / Year:</div>
        <div class="mv">${moLabel}</div>
        <div class="mline"></div>
      </div>
      <div class="mc">
        <div class="ml">Total Members:</div>
        <div class="mv">${members.length}</div>
        <div class="mline"></div>
      </div>
    </div>
  </td></tr></thead>

  <tfoot><tr><td>
    <div class="ftr">
      <div class="fl">${_e(B.name)}</div>
      <div class="fm">Smart Mess Management Solution</div>
      <div class="fr">
        <div class="fd">Developed by <strong>${_e(B.dev)}</strong></div>
        <div class="flogo"><img src="${BRAND_LOGO_BASE64}" alt="logo"/></div>
      </div>
    </div>
  </td></tr></tfoot>

  <tbody><tr><td>
    ${sections}
  </td></tr></tbody>
</table>

</body></html>`;

    const w = window.open('','_blank','width=960,height=820');
    if (!w) { alert(t('report_export_436')); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 1000);

  } catch(err) {
    console.error('Bulk PDF export error:', err);
    alert(''+t('report_export_442')+' ' + err.message);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Excel Export
// ─────────────────────────────────────────────────────────────────────────────
export async function exportExcel({ messName, month, year, members, meals,
  expenses, deposits, slots, profile, isMessTab, rent }) {

  try {
    if (typeof window.XLSX === 'undefined') {
      try {
        await _ensureXLSX();
      } catch (e) {
        alert(t('report_export_443'));
        console.error('XLSX lazy-load failed:', e);
        return;
      }
    }

    const moLabel  = `${moName(month)} ${year}`;
    const monthPfx = `${year}_${pad(month+1)}`;
    const uid      = profile?.uid;

    const SL = (slots && slots.length) ? slots : [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
    let grandMeals = 0;
    const memberData = (members||[]).map(m => {
      const { ml, gl, slotTot } = _memberStats(meals, monthPfx, m.uid, SL.length);
      const all=ml+gl; grandMeals+=all;
      const dep=(deposits||[]).filter(d=>d.memberId===m.uid)
        .reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
      return {...m,meals:ml,guest:gl,all,dep,slotTot};
    });
    const totalBazar   = (expenses||[]).reduce((s,e)=>s+(parseFloat(e.amount)||0),0);
    const totalDeposit = (deposits||[]).reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
    const mealRate     = grandMeals>0?totalBazar/grandMeals:0;
    memberData.forEach(m=>{ m.cost=m.all*mealRate; m.balance=m.dep-m.cost; });

    const wb = window.XLSX.utils.book_new();

    // Header rows used on every sheet — matches PDF branding
    const brandHdr = [
      [B.name, '', '', '', '', '', `MONTHLY REPORT`],
      [B.tagline],
      [`Mess Name: ${isMessTab?(messName||t('members_221')):(profile?.name||'—')}    |    Month/Year: ${moLabel}    |    Total Members: ${isMessTab?members.length:'—'}`],
      [`Generated: ${new Date().toLocaleDateString('en-GB')}    |    Developed by ${B.dev}`],
      [],
    ];

// Sheet 1 — Summary (প্রতি বেলার মিল, গেস্টসহ)
    const target = isMessTab ? memberData : [memberData.find(m=>m.uid===uid)||{}];
    const slotGrand  = SL.map((_,i)=>target.reduce((a,m)=>a+((m.slotTot||[])[i]||0),0));
    const guestGrand = target.reduce((a,m)=>a+(m.guest||0),0);
    const allGrand   = target.reduce((a,m)=>a+(m.all||0),0);
    const ws1 = window.XLSX.utils.aoa_to_sheet([
      ...brandHdr,
      [t('members_222'),...SL,t('month_close_245'),t('month_close_277'),t('report_export_418'),t('report_export_419'),t('report_export_420')],
      ...target.map(m=>[m.name||m.email||'—',...SL.map((_,i)=>(m.slotTot||[])[i]||0),m.all||0,m.guest||0,
        +((m.cost||0).toFixed(2)),m.dep||0,+((m.balance||0).toFixed(2))]),
      [],
      [t('calendar_189'),...slotGrand,allGrand,guestGrand,+totalBazar.toFixed(2),+totalDeposit.toFixed(2),+(totalDeposit-totalBazar).toFixed(2)],
      [],
      [`${tf('report_export_444',{0:(mealRate.toFixed(2))})}`],
      [],
      [t('report_export_445'),'',t('report_export_446'),'',t('report_export_428')],
    ]);
    ws1['!cols']=[{wch:20},...SL.map(()=>({wch:8})),{wch:10},{wch:12},{wch:14},{wch:12},{wch:14}];
    window.XLSX.utils.book_append_sheet(wb,ws1,t('report_export_447'));

    // Sheet 2 — Bazar
    const bl = isMessTab?(expenses||[]):(expenses||[]).filter(e=>e.addedBy===uid);
    const ws2 = window.XLSX.utils.aoa_to_sheet([
      ...brandHdr,
      [t('report_export_428'),t('report_export_430'),t('report_export_431'),t('report_export_435'),t('report_export_432'),t('report_export_433')],
      ...bl.map(e=>[e.date||'',catLabel(e.category),e.item||'',e.note||'',e.addedByName||'',parseFloat(e.amount)||0]),
      [],['','','','',t('calendar_189'),+bl.reduce((s,e)=>s+(parseFloat(e.amount)||0),0).toFixed(2)],
    ]);
    ws2['!cols']=[{wch:12},{wch:12},{wch:22},{wch:16},{wch:16},{wch:12}];
    window.XLSX.utils.book_append_sheet(wb,ws2,t('report_export_448'));

    // Sheet 3 — Deposit
    const dl = isMessTab?(deposits||[]):(deposits||[]).filter(d=>d.memberId===uid);
    const ws3 = window.XLSX.utils.aoa_to_sheet([
      ...brandHdr,
      [t('report_export_428'),t('members_222'),t('report_export_435'),t('report_export_433')],
      ...dl.map(d=>[d.date||'',d.memberName||'',d.note||'',parseFloat(d.amount)||0]),
      [],['','',t('calendar_189'),+dl.reduce((s,d)=>s+(parseFloat(d.amount)||0),0).toFixed(2)],
    ]);
    ws3['!cols']=[{wch:12},{wch:18},{wch:22},{wch:12}];
    window.XLSX.utils.book_append_sheet(wb,ws3,t('month_close_267'));

    // Sheet 4 — বাসা ভাড়া (শুধু মেস রিপোর্ট ট্যাবে)
    if (isMessTab && rent && rent.enabled) {
      const rentApprovedByMember = {};
      (rent.deposits||[]).filter(d=>d.status==='approved').forEach(d=>{
        rentApprovedByMember[d.memberId] = (rentApprovedByMember[d.memberId]||0) + (parseFloat(d.amount)||0);
      });
      const rentTotalPaid = Object.values(rentApprovedByMember).reduce((a,b)=>a+b,0);
      const rentTotalDue  = Math.max(0, (rent.total||0) - rentTotalPaid);
      const ws4 = window.XLSX.utils.aoa_to_sheet([
        ...brandHdr,
        [`${tf('report_export_449',{0:((rent.total||0).toFixed(2)),1:((rent.perHead||0).toFixed(2)),2:(rentTotalPaid.toFixed(2)),3:(rentTotalDue.toFixed(2))})}`],
        [],
        [t('members_222'),t('report_export_425'),t('report_export_419'),t('report_export_426')],
        ...(rent.members||[]).map(m=>{
          const paid = rentApprovedByMember[m.uid]||0;
          const due  = (rent.perHead||0) - paid;
          return [m.name||m.email||'—', +((rent.perHead||0).toFixed(2)), +(paid.toFixed(2)), +(due.toFixed(2))];
        }),
      ]);
      ws4['!cols']=[{wch:20},{wch:14},{wch:12},{wch:12}];
      window.XLSX.utils.book_append_sheet(wb,ws4,t('report_export_421'));
    }

    // Sheet 5 — Calendar (my report) — গেস্ট যে বেলার সেই বেলার ঘরেই
    if (!isMessTab) {
      const days=dim(year,month); const pfx=`${year}_${pad(month+1)}`;
      const rows=[...brandHdr,[t('report_export_428'),...SL,t('calendar_189')]];
      const slotTotals = new Array(SL.length).fill(0);
      let total=0;
      for(let d=1;d<=days;d++){
        const key=`${pfx}_${pad(d)}_${uid}`;
        const data=(meals||{})[key]||{};
        const s=data.slots||[]; const g=guestCount(data.guestSlots);
        const gs=splitGuestBySlot(data.guestSlots, SL.length);
        const t=s.filter(Boolean).length+g; total+=t;
        SL.forEach((_,i)=>{ slotTotals[i]+=(s[i]?1:0)+(gs[i]||0); });
        rows.push([`${d} ${moName(month)}`,...SL.map((_,i)=>[s[i]?'✓':'', gs[i]>0?`${tf('report_export_414',{0:(gs[i])})}`:''].filter(Boolean).join(' ')),t]);
      }
      rows.push([]);
      rows.push([t('month_close_245'),...slotTotals,total]);
      const ws5=window.XLSX.utils.aoa_to_sheet(rows);
      ws5['!cols']=[{wch:14},...SL.map(()=>({wch:12})),{wch:8}];
      window.XLSX.utils.book_append_sheet(wb,ws5,t('report_export_450'));
    }

    const fname=`${isMessTab?(messName||'mess'):(profile?.name||'user')}-${moName(month)}-${year}.xlsx`;
    window.XLSX.writeFile(wb, fname.replace(/\s+/g,'-'));

  } catch(err) {
    console.error('Excel export error:', err);
    alert(''+t('report_export_451')+' ' + err.message);
  }
}

