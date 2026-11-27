// billing.js (mess page) — মেসের নিজের বিলিং টাইমলাইন ও বিস্তারিত হিসাব — view-only
// (পরিবর্তন/waive শুধু Platform Admin করতে পারবেন, Admin Payments পেজ থেকে)

import { getBillingTimeline, PLAN_LABEL, renderCalendarStrip } from '../../billing.js';
import { taka, moName, escapeHtml as _e, t, tf } from '../../utils.js';
import { requestPayment, getMemberLimit } from '../../plan.js';

let _ctx = {};

export async function render(root, ctx) {
  _ctx = ctx;
  root.innerHTML = `
<div>
  <h2 style="font-size:17px;font-weight:700;color:var(--ink);margin-bottom:4px">${t('billing_138')}</h2>
  <p style="font-size:13px;color:var(--ink3);margin-bottom:16px">${t('billing_139')}</p>
  <div id="bill-content">${t('auth_10')}</div>
</div>`;

  await _load(root);
}

async function _load(root) {
  const el = root.querySelector('#bill-content');
  try {
    const tl = await getBillingTimeline(_ctx.messId);
    const freeLimit = tl.currentPlan==='free' ? await getMemberLimit(tl.messData) : null;
    el.innerHTML = _renderTimeline(tl, freeLimit);
    root.querySelector('#bill-pay-btn')?.addEventListener('click', () =>
      requestPayment(_ctx.messId, _ctx.profile, _ctx.messData)
    );
  } catch(err) {
    el.innerHTML = `<p style="color:var(--r2);font-size:13px">${tf('billing_140',{0:(_e(err.message))})}</p>`;
  }
}

function _renderTimeline(tl, freeLimit) {
  const { history, dueInfo, currentPlan, currentExpiry, messData } = tl;

  // ✅ এই নির্দিষ্ট মেসের জন্য মোট কতদিনের ফ্রি ট্রায়াল দেওয়া হয়েছিল —
  // মেস তৈরির সময় snapshot করা freeTrialExpiry ও createdAt থেকে হিসাব করা,
  // appConfig-এর বর্তমান (হয়তো পরে বদলানো) মান থেকে না — যাতে admin পরে
  // সেটিং বদলালেও এই মেসের আসল প্রতিশ্রুতি ভুল না দেখায়।
  const totalTrialDays = (() => {
    if (currentPlan!=='free' || !messData?.freeTrialExpiry || !messData?.createdAt) return null;
    const exp = messData.freeTrialExpiry?.toDate ? messData.freeTrialExpiry.toDate() : new Date((messData.freeTrialExpiry?.seconds||0)*1000);
    const created = messData.createdAt?.toDate ? messData.createdAt.toDate() : new Date((messData.createdAt?.seconds||0)*1000);
    return Math.round((exp-created)/(24*60*60*1000));
  })();
  const freeInfoLine = currentPlan==='free'
    ? `<p style="font-size:11px;color:var(--ink3);margin-top:4px">
        ${freeLimit!=null?`${tf('billing_141',{0:(freeLimit)})}`:''}
        ${totalTrialDays!=null?` ${tf('billing_142',{0:(totalTrialDays)})}`:''}
      </p>`
    : '';

  // ── স্ট্যাটাস কার্ড ──
  const statusCard = dueInfo.isExpired ? `
<div class="card" style="border-color:#dc2626;margin-bottom:16px">
  <div class="cb" style="padding:16px">
    <p style="font-size:12px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">
      ${t('billing_143')}
    </p>
    <p style="font-size:24px;font-weight:700;color:#dc2626;font-family:var(--mono);margin-bottom:4px">
      ৳${dueInfo.dueAmount}
    </p>
    <p style="font-size:12px;color:var(--ink3);margin-bottom:12px">
      ${tf('billing_144',{0:(dueInfo.monthsOverdue),1:(dueInfo.monthlyPrice)})}
    </p>
    <button class="btn btn-p btn-sm" id="bill-pay-btn">${t('billing_145')}</button>
  </div>
</div>` : currentPlan!=='free' ? `
<div class="card" style="border-color:var(--g4);margin-bottom:16px">
  <div class="cb" style="padding:16px">
    <p style="font-size:12px;font-weight:700;color:var(--g1);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">
      ${t('billing_146')}
    </p>
    <p style="font-size:16px;font-weight:700;color:var(--ink);margin-bottom:12px">
      ${tf('billing_147',{0:(PLAN_LABEL[currentPlan]||currentPlan),1:(currentExpiry ? _fmt(currentExpiry) : '—')})}
    </p>
    <button class="btn btn-ghost btn-sm" id="bill-pay-btn">${t('billing_148')}</button>
  </div>
</div>` : dueInfo.freeTrialExpired ? `
<div class="card" style="border-color:#dc2626;margin-bottom:16px">
  <div class="cb" style="padding:16px">
    <p style="font-size:12px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">
      ${t('billing_150')}
    </p>
    <p style="font-size:13px;color:var(--ink3);margin-bottom:12px">
      ${tf('billing_151',{0:(totalTrialDays!=null?` ${tf('billing_149',{0:(totalTrialDays)})}`:'')})}
    </p>
    <button class="btn btn-p btn-sm" id="bill-pay-btn">${t('billing_152')}</button>
  </div>
</div>` : dueInfo.freeTrialDaysLeft!=null ? `
<div class="card" style="margin-bottom:16px">
  <div class="cb" style="padding:16px;text-align:center;color:var(--ink3);font-size:13px">
    <p style="margin-bottom:4px">${t('billing_153')}</p>
    <p style="font-size:20px;font-weight:700;color:var(--g1);margin-bottom:4px">${tf('billing_154',{0:(dueInfo.freeTrialDaysLeft)})}</p>
    ${freeInfoLine}
    <div style="margin-top:10px"><button class="btn btn-p btn-sm" id="bill-pay-btn">⭐ Pro Upgrade</button></div>
  </div>
</div>` : `
<div class="card" style="margin-bottom:16px">
  <div class="cb" style="padding:16px;text-align:center;color:var(--ink3);font-size:13px">
    <p style="margin-bottom:4px">${t('billing_155')}</p>
    ${freeInfoLine}
    <div style="margin-top:10px"><button class="btn btn-p btn-sm" id="bill-pay-btn">⭐ Pro Upgrade</button></div>
  </div>
</div>`;

  // ── টাইমলাইন (বার আকারে) ──
  const timelineBars = history.map(h => `
<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)">
  <div style="width:10px;height:10px;border-radius:50%;background:var(--g1);flex-shrink:0"></div>
  <div style="flex:1;min-width:0">
    <p style="font-size:12px;font-weight:600;color:var(--ink)">
      ${_fmt(h.periodStart)} — ${_fmt(h.periodEnd)}
      ${h.wasOverdue ? `<span style="color:#dc2626;font-weight:700"> ${tf('billing_156',{0:(h.monthsOverdueAtPayment)})}</span>` : ''}
    </p>
    <p style="font-size:11px;color:var(--ink3)">${tf('billing_157',{0:(PLAN_LABEL[h.plan]||h.plan),1:(h.monthsCovered),2:(h.txnId?` · TxnID: ${_e(h.txnId)}`:'')})}</p>
  </div>
  <div style="font-weight:700;color:var(--g1);font-family:var(--mono);white-space:nowrap">৳${h.amount}</div>
</div>`).join('');

  const dueBar = dueInfo.isExpired ? `
<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)">
  <div style="width:10px;height:10px;border-radius:50%;background:#dc2626;flex-shrink:0"></div>
  <div style="flex:1;min-width:0">
    <p style="font-size:12px;font-weight:600;color:#dc2626">
      ${tf('billing_158',{0:(_fmt(currentExpiry)),1:(dueInfo.monthsOverdue)})}
    </p>
    <p style="font-size:11px;color:var(--ink3)">${t('billing_159')}</p>
  </div>
  <div style="font-weight:700;color:#dc2626;font-family:var(--mono);white-space:nowrap">৳${dueInfo.dueAmount}</div>
</div>` : '';

  const calendarSection = `
<div class="card" style="margin-bottom:16px">
  <div class="ch"><h3>${t('billing_160')}</h3></div>
  <div class="cb">${renderCalendarStrip(tl)}</div>
</div>`;

  const timelineSection = (history.length || dueInfo.isExpired) ? `
<div class="card">
  <div class="ch"><h3>${t('billing_161')}</h3></div>
  <div class="cb" style="padding:6px 16px">
    ${timelineBars}
    ${dueBar}
  </div>
</div>` : `
<div class="card"><div class="cb" style="padding:20px;text-align:center;color:var(--ink3);font-size:13px">
  ${t('billing_162')}
</div></div>`;

  return statusCard + calendarSection + timelineSection;
}

function _fmt(d) {
  if (!d) return '—';
  return `${d.getDate()} ${moName(d.getMonth())} ${d.getFullYear()}`;
}

