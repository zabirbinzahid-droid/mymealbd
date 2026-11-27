// billing.js — মেসের billing timeline হিসাব করার শেয়ারড লজিক
// billingHistory (past paid periods) + বর্তমান mess plan/expiry (running/due
// period) — দুটো মিলিয়ে একটা সম্পূর্ণ timeline বানানো হয়, মেস-সাইড ও
// Admin-সাইড দুই জায়গাতেই একই লজিক ব্যবহার হয়।

import { db } from './firebase.js';
import { getPlanDueInfoSync, getMonthlyPrice, computeRenewalQuote } from './plan.js';
import { getCachedAppConfig } from './app-config-cache.js';
import { moName, t } from './utils.js';
import {
  collection, getDocs, doc, getDoc, query, orderBy
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export { computeRenewalQuote };

export async function getBillingTimeline(messId) {
  const [messSnap, histSnap, cfg] = await Promise.all([
    getDoc(doc(db,'messes',messId)),
    getDocs(query(collection(db,'messes',messId,'billingHistory'), orderBy('periodStart','asc'))),
    getCachedAppConfig(),
  ]);

  const messData = messSnap.exists() ? { id:messSnap.id, ...messSnap.data() } : null;

  const history = histSnap.docs.map(d => {
    const x = d.data();
    return {
      id: d.id,
      plan: x.plan,
      periodStart: x.periodStart?.toDate ? x.periodStart.toDate() : null,
      periodEnd:   x.periodEnd?.toDate   ? x.periodEnd.toDate()   : null,
      monthsCovered: x.monthsCovered || 1,
      amount: x.amount || 0,
      wasOverdue: !!x.wasOverdue,
      monthsOverdueAtPayment: x.monthsOverdueAtPayment || 0,
      paymentMethod: x.paymentMethod || null,
      txnId: x.txnId || null,
      createdAt: x.createdAt?.toDate ? x.createdAt.toDate() : null,
    };
  });

  const dueInfo = messData ? getPlanDueInfoSync(messData, cfg) : { isExpired:false, monthsOverdue:0, dueAmount:0, monthlyPrice:0 };

  // চলতি "running" মাসের অবস্থা — মেয়াদ থাকতে থাকতেই (এখনো expired না) হলে
  // "চলমান, বকেয়া নেই" দেখাবে। মেয়াদ শেষ হয়ে গেলে dueInfo থেকে বকেয়া আসবে।
  const totalPaid = history.reduce((s,h)=>s+h.amount, 0);

  return {
    messData,
    history,       // পুরনো সব পরিশোধিত period, সময়ক্রম অনুযায়ী
    dueInfo,        // বর্তমান বকেয়া অবস্থা (isExpired, monthsOverdue, dueAmount, monthlyPrice)
    totalPaid,
    currentPlan: messData?.plan || 'free',
    currentExpiry: messData?.planExpiry?.toDate ? messData.planExpiry.toDate() :
      (messData?.planExpiry ? new Date(messData.planExpiry) : null),
  };
}

export const PLAN_LABEL = { free:'🆓 Free', pro10:'⭐ Pro 10', pro15:'⭐⭐ Pro 15', pro20plus:'⭐⭐⭐ Custom' };

// ── ক্যালেন্ডার-স্টাইল হরাইজন্টাল টাইমলাইন ─────────────────────
// প্রতিটা দিনের জন্য একটা সেল — যেদিন plan শুরু হয়েছিল সেদিন থেকে শুরু করে
// (কোনো billingHistory না থাকলে কিছুই দেখাবে না)। রঙ:
//  🟢 পরিশোধিত (paid period-এর ভেতরে, আজকের আগে/আজ)
//  🔵 অগ্রিম (paid period-এর ভেতরে কিন্তু আজকের পরে — ভবিষ্যতের জন্য আগে থেকেই পরিশোধিত)
//  🔴 বকেয়া (কোনো paid period-এর ভেতরে না, কিন্তু আজকের আগে/আজ — মানে চলতি বকেয়া দিন)
// পুরো স্ট্রিপ overflow-x:auto দিয়ে horizontally scroll করা যায়।
export function renderCalendarStrip(tl) {
  const { history } = tl;
  if (!history.length) {
    return `<p style="font-size:12px;color:var(--ink3);padding:12px 0">${t('billing_21')}</p>`;
  }

  const today = new Date(); today.setHours(0,0,0,0);
  const rangeStart = new Date(history[0].periodStart); rangeStart.setHours(0,0,0,0);
  const lastEnd = new Date(history[history.length-1].periodEnd); lastEnd.setHours(0,0,0,0);
  const rangeEnd = lastEnd > today ? lastEnd : today;

  // ✅ periodStart/periodEnd আসলে exact timestamp (যখন admin payment approve
  // করেছিলেন সেই মুহূর্তের সময়-সহ) — কিন্তু ক্যালেন্ডার দিন-ভিত্তিক (স্রেফ
  // তারিখ) হিসাব করে। আগে dayDate (মধ্যরাত ০০:০০) সরাসরি periodStart-এর
  // সাথে তুলনা হতো, যার সময়ও থাকতো (যেমন রাত ১১:২৬) — ফলে period-এর প্রথম
  // দিনটাই ভুলভাবে "বকেয়া" (লাল) দেখাতো। এখন দুই পাশই দিন-গ্র্যানুলারিটিতে
  // (মধ্যরাতে zero করে) তুলনা করা হচ্ছে, আর শেষ দিনটাও ইনক্লুসিভ ধরা হচ্ছে।
  const _zeroDay = dt => { const z = new Date(dt); z.setHours(0,0,0,0); return z; };
  const zHistory = history.map(h => ({ ...h, zStart: _zeroDay(h.periodStart), zEnd: _zeroDay(h.periodEnd) }));

  const groups = [];
  let curKey = null, curGroup = null;
  const d = new Date(rangeStart);
  while (d <= rangeEnd) {
    const dayDate = new Date(d);
    const period = zHistory.find(h => dayDate >= h.zStart && dayDate <= h.zEnd);
    const status = period ? (dayDate <= today ? 'paid' : 'advance') : 'due';

    const key = `${dayDate.getFullYear()}-${dayDate.getMonth()}`;
    if (key !== curKey) {
      curKey = key;
      curGroup = { label: `${moName(dayDate.getMonth())} ${dayDate.getFullYear()}`, cells: [] };
      groups.push(curGroup);
    }
    curGroup.cells.push({ date: new Date(dayDate), status });
    d.setDate(d.getDate()+1);
  }

  const COLORS = { paid:'#146b40', advance:'#4a78e8', due:'#dc2626' };
  const groupsHtml = groups.map(g => `
<div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0">
  <p style="font-size:10px;font-weight:700;color:var(--ink3);white-space:nowrap">${g.label}</p>
  <div style="display:flex;gap:2px">
    ${g.cells.map(c => `<div title="${c.date.getDate()} ${moName(c.date.getMonth())} ${c.date.getFullYear()} — ${c.status==='paid'?t('billing_22'):c.status==='advance'?t('billing_23'):t('billing_24')}"
      style="width:10px;height:22px;border-radius:2px;background:${COLORS[c.status]}"></div>`).join('')}
  </div>
</div>`).join('');

  return `
<div style="overflow-x:auto;padding-bottom:10px;-webkit-overflow-scrolling:touch;border:1px solid var(--line);
  border-radius:10px;padding:12px">
  <div style="display:flex;gap:12px">${groupsHtml}</div>
</div>
<div style="display:flex;gap:14px;margin-top:8px;flex-wrap:wrap">
  <span style="font-size:11px;color:var(--ink3)"><span style="display:inline-block;width:10px;height:10px;background:#146b40;border-radius:2px;margin-right:4px;vertical-align:middle"></span>${t('billing_22')}</span>
  <span style="font-size:11px;color:var(--ink3)"><span style="display:inline-block;width:10px;height:10px;background:#4a78e8;border-radius:2px;margin-right:4px;vertical-align:middle"></span>${t('billing_23')}</span>
  <span style="font-size:11px;color:var(--ink3)"><span style="display:inline-block;width:10px;height:10px;background:#dc2626;border-radius:2px;margin-right:4px;vertical-align:middle"></span>${t('billing_24')}</span>
</div>
<p style="font-size:10px;color:var(--ink4);margin-top:6px">${t('billing_25')}</p>`;
}
