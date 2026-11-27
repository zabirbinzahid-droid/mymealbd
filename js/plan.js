// plan.js — v19: নতুন plan system

import { db } from './firebase.js';
import { toast, ld, uld, taka, t, tf } from './utils.js';
import { getCachedAppConfig } from './app-config-cache.js';
import {
  addDoc, collection, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const PLAN_META = {
  free:      { name:'Free',    maxMembers:10  },
  pro10:     { name:'Pro 10',  maxMembers:10  },
  pro15:     { name:'Pro 15',  maxMembers:15  },
  pro20plus: { name:'Custom', maxMembers:999 },
};

export function isPaid(messData) {
  if (!messData) return false;
  if (!messData.plan || messData.plan==='free') return false;
  if (!messData.planExpiry) return false;
  const exp = messData.planExpiry?.toDate ? messData.planExpiry.toDate()
    : new Date((messData.planExpiry?.seconds||0)*1000);
  return exp > new Date();
}

export function isPlanExpired(messData) {
  if (!messData) return false;
  const plan = messData.plan || 'free';
  if (plan === 'free') {
    // ✅ ফ্রি ট্রায়াল — মেস তৈরির সময় freeTrialExpiry snapshot করা থাকলেই
    // শুধু এক্সপায়ার হতে পারে। পুরনো মেস (এই ফিচারের আগে তৈরি, ফিল্ড নেই)
    // চিরস্থায়ী ফ্রি হিসেবেই থেকে যাবে — এখানে জোর করে expire করানো হয় না।
    if (!messData.freeTrialExpiry) return false;
    const exp = messData.freeTrialExpiry?.toDate ? messData.freeTrialExpiry.toDate()
      : new Date((messData.freeTrialExpiry?.seconds||0)*1000);
    return exp <= new Date();
  }
  if (!messData.planExpiry) return true;
  const exp = messData.planExpiry?.toDate ? messData.planExpiry.toDate()
    : new Date((messData.planExpiry?.seconds||0)*1000);
  return exp <= new Date();
}

// ✅ ফ্রি ট্রায়ালে কতদিন বাকি আছে (সিঙ্ক, cfg লাগে না — freeTrialExpiry
// creation-এর সময়েই absolute date হিসেবে snapshot করা থাকে)। ফ্রি প্ল্যানে
// না থাকলে বা ট্রায়াল ট্র্যাক না করা মেস হলে null রিটার্ন করে।
export function getFreeTrialDaysLeft(messData) {
  if (!messData || (messData.plan||'free')!=='free' || !messData.freeTrialExpiry) return null;
  const exp = messData.freeTrialExpiry?.toDate ? messData.freeTrialExpiry.toDate()
    : new Date((messData.freeTrialExpiry?.seconds||0)*1000);
  const DAY = 24*60*60*1000;
  return Math.ceil((exp - new Date())/DAY);
}

// ✅ appConfig-এ admin যত দিন সেট করে রেখেছেন (কম-বেশি করা যায়) — নতুন মেস
// তৈরির সময় এই মানটা snapshot করে মেসের নিজস্ব freeTrialExpiry-তে বসে
// যায়, তাই পরে admin এই সেটিং বদলালেও আগের মেসগুলোর মেয়াদ বদলাবে না।
export function getFreeTrialDays(cfg) {
  const v = parseInt(cfg?.freeTrialDays);
  return Number.isFinite(v) && v >= 0 ? v : 30;
}

// ✅ একই অ্যাকাউন্ট (uid) বারবার মেস ছেড়ে নতুন মেস বানিয়ে নতুন ফ্রি ট্রায়াল
// নেওয়া ঠেকাতে — users/{uid}.hasUsedFreeTrial ফ্ল্যাগ চেক করে ঠিক করা হয়
// এই uid নতুন মেস তৈরি করলে সত্যিকারের ট্রায়াল পাবে, নাকি সরাসরি
// "ট্রায়াল শেষ" অবস্থায় শুরু হবে (পুরনো মেসে ট্রায়াল ব্যবহার করে থাকলে)।
// রিটার্ন করে freeTrialExpiry-তে বসানোর জন্য উপযুক্ত Date — নতুন হলে
// future date, আগে ব্যবহার করে থাকলে past date (এখনই expired)।
export function computeFreeTrialExpiryFor(userDoc, cfg) {
  const now = Date.now();
  if (userDoc?.hasUsedFreeTrial) {
    // ইতিমধ্যে একবার ট্রায়াল ব্যবহার হয়ে গেছে — নতুন মেস সরাসরি
    // "ট্রায়াল শেষ" অবস্থায় শুরু হবে, নতুন করে ফ্রি সময় পাবে না।
    return new Date(now - 24*60*60*1000);
  }
  return new Date(now + getFreeTrialDays(cfg)*24*60*60*1000);
}

export async function getMemberLimit(messData) {
  const plan = messData?.plan||'free';
  try {
    const cfg = await getCachedAppConfig();
    if (plan==='free')  return cfg.freeMemberLimit||10;
    if (plan==='pro10') return cfg.pro10MemberLimit||10;
    if (plan==='pro15') return cfg.pro15MemberLimit||15;
    if (plan==='pro20plus') {
      // ✅ Custom Plan এখন প্রতি-মেস ভিত্তিক — প্রতিটা মেসের জন্য আলাদা সদস্য সীমা
      // (Admin পেমেন্ট অনুমোদনের সময় বা সরাসরি মেস এডিট করে ঠিক করেন)।
      // customMemberLimit না থাকলে config-এর base limit-এ পড়ে যাবে।
      return messData?.customMemberLimit || cfg.pro20BaseLimit || cfg.pro20MemberLimit || 20;
    }
  } catch {}
  return 10;
}

// ── Expired plan-এর জন্য বকেয়া হিসাব ──────────────────────
// মেয়াদ শেষ হয়ে গেলে, প্রতি মাস যে বাড়তি সময় পার হয়, সেটার জন্য একটা
// করে মাসের বিল "বকেয়া" (due) হিসেবে জমতে থাকে — renew করলে পুরো বকেয়া
// একসাথে দিতে হবে, শুধু ১ মাসের দাম দিলে চলবে না।

// sync ভার্সন — একাধিক মেস একসাথে চেক করার সময় (যেমন admin messes list এ)
// config একবার fetch করে সবার জন্য ব্যবহার করা যায়, বার বার fetch লাগে না।
// প্রতিটা plan এর মাসিক দাম বের করার শেয়ার্ড ফাংশন — বকেয়া হিসাব, নতুন
// পেমেন্ট, প্ল্যান পরিবর্তন — সব জায়গাতেই এই একই ফাংশন ব্যবহার হবে, যাতে
// কোথাও দাম-অসঙ্গতি না হয়।
export function getMonthlyPrice(plan, messData, cfg) {
  if (plan==='pro10') return cfg.pro10Price||199;
  if (plan==='pro15') return cfg.pro15Price||299;
  if (plan==='pro20plus') {
    const base     = cfg.pro20BasePrice||cfg.pro20Price||499;
    const baseLimit= cfg.pro20BaseLimit||cfg.pro20MemberLimit||20;
    const perExtra = cfg.pro20PerExtraMember??15;
    const limit    = messData?.customMemberLimit||baseLimit;
    return base + Math.max(0, limit-baseLimit)*perExtra;
  }
  return 0;
}

export function getPlanDueInfoSync(messData, cfg) {
  const plan = messData?.plan || 'free';

  if (plan === 'free') {
    // ✅ ফ্রি প্ল্যানে কখনো টাকা বকেয়া হয় না (কখনো বিলই হয়নি), কিন্তু ট্রায়াল
    // মেয়াদ শেষ হয়ে থাকতে পারে — সেটা আলাদা ফ্ল্যাগ দিয়ে জানানো হয়
    // (isFreeTrial/freeTrialExpired/freeTrialDaysLeft), dueAmount সবসময় ০।
    const base = { isExpired:false, monthsOverdue:0, dueAmount:0, monthlyPrice:0,
      isFreeTrial:true, freeTrialExpired:false, freeTrialDaysLeft:null };
    if (!messData?.freeTrialExpiry) return base; // পুরনো মেস — ট্রায়াল ট্র্যাক হচ্ছে না
    const trialExpiry = messData.freeTrialExpiry?.toDate ? messData.freeTrialExpiry.toDate()
      : new Date((messData.freeTrialExpiry?.seconds||0)*1000);
    const now = new Date();
    const DAY = 24*60*60*1000;
    return { ...base,
      freeTrialExpired: trialExpiry <= now,
      freeTrialDaysLeft: Math.max(0, Math.ceil((trialExpiry-now)/DAY)),
    };
  }

  if (!messData?.planExpiry) {
    return { isExpired:false, monthsOverdue:0, dueAmount:0, monthlyPrice:0, isFreeTrial:false };
  }
  const expiry = messData.planExpiry?.toDate ? messData.planExpiry.toDate() : new Date(messData.planExpiry);
  const now = new Date();
  if (expiry >= now) {
    return { isExpired:false, monthsOverdue:0, dueAmount:0, monthlyPrice:0, isFreeTrial:false };
  }

  const monthlyPrice = getMonthlyPrice(plan, messData, cfg);
  const DAY = 24*60*60*1000;
  const monthsOverdue = Math.max(1, Math.ceil((now-expiry)/(30*DAY)));
  return { isExpired:true, monthsOverdue, dueAmount: monthsOverdue*monthlyPrice, monthlyPrice, isFreeTrial:false };
}

const _dailyRate = monthlyPrice => monthlyPrice/30;

// ✅ প্ল্যান/ট্রায়াল মেয়াদ শেষ হওয়ার পর কতদিন গ্রেস পিরিয়ড (এখনো ব্যবহার করা
// যাবে, শুধু warning দেখাবে) — প্ল্যাটফর্ম অ্যাডমিন প্রতিটা প্ল্যানের জন্য
// আলাদা করে সেট করতে পারবেন। এটা "যখন তৈরি হয়েছিল তখনকার অফার" না — এটা
// একটা অপারেশনাল নীতি, তাই সব মেসের জন্য (পুরনো/নতুন) সবসময় বর্তমান মান
// প্রযোজ্য হয় (ট্রায়াল-দৈর্ঘ্যের মতো snapshot করা হয় না)।
export function getGraceDays(plan, cfg) {
  const map = { free: cfg?.graceDaysFree, pro10: cfg?.graceDaysPro10,
    pro15: cfg?.graceDaysPro15, pro20plus: cfg?.graceDaysPro20plus };
  const v = parseInt(map[plan]);
  return Number.isFinite(v) && v >= 0 ? v : 3;
}

// ✅ মেসের access পুরোপুরি বন্ধ (lock) হয়ে গেছে কিনা — মেয়াদ/ট্রায়াল শেষ +
// গ্রেস পিরিয়ডও পার হয়ে গেলে lock হয়। lock হলে মেসে শুধু Billing tab-ই
// অ্যাক্সেসযোগ্য থাকবে (mess-shell.js এটা ব্যবহার করে নিয়ন্ত্রণ করে)।
export function getAccessLockInfo(messData, cfg) {
  const plan = messData?.plan || 'free';
  const dueInfo = getPlanDueInfoSync(messData, cfg);
  const DAY = 24*60*60*1000;
  const now = new Date();

  let expiredSince = null;
  if (plan === 'free') {
    if (!dueInfo.freeTrialExpired) return { isLocked:false, graceDaysLeft:null, lockDate:null };
    expiredSince = messData.freeTrialExpiry?.toDate ? messData.freeTrialExpiry.toDate()
      : new Date((messData.freeTrialExpiry?.seconds||0)*1000);
  } else {
    if (!dueInfo.isExpired) return { isLocked:false, graceDaysLeft:null, lockDate:null };
    expiredSince = messData.planExpiry?.toDate ? messData.planExpiry.toDate() : new Date(messData.planExpiry);
  }

  const graceDays = getGraceDays(plan, cfg);
  const lockDate  = new Date(expiredSince.getTime() + graceDays*DAY);
  const isLocked  = now >= lockDate;
  return { isLocked, lockDate, graceDaysLeft: isLocked ? 0 : Math.max(0, Math.ceil((lockDate-now)/DAY)) };
}
const _DAY = 24*60*60*1000;

// ── কোনো পেমেন্টের জন্য দিন-ভিত্তিক হিসাব ──────────────────────
// এটাই একমাত্র জায়গা যেখানে "কত টাকায় কতদিন" হিসাব হয় — approve, manual
// entry, quote দেখানো, পেমেন্ট রিকোয়েস্ট — সব জায়গা এই একই ফাংশন ব্যবহার
// করবে, যাতে কোথাও অসঙ্গতি না হয়। মূলনীতি: ১ মাস = ৩০ দিন হিসাবে, টাকার
// পরিমাণ অনুযায়ী ঠিক ততদিনই মেয়াদ বাড়বে — "বকেয়া মাস + ১" এই ধরনের
// আন্দাজ-ভিত্তিক হিসাব আর হবে না।
export function computeRenewalQuote({ messData, cfg, targetPlan, amountPaid=0, targetMemberCount=null }) {
  const now = new Date();
  const oldPlan = messData?.plan || 'free';
  const dueInfo = getPlanDueInfoSync(messData, cfg);
  const oldExpiry = messData?.planExpiry?.toDate ? messData.planExpiry.toDate()
    : (messData?.planExpiry ? new Date(messData.planExpiry) : null);
  // ✅ Custom (pro20plus) প্ল্যানে সদস্য-সংখ্যা বদলালে দাম বদলায় — আগে এখানে
  // সবসময় messData.customMemberLimit (মেসের পুরনো/বিদ্যমান মান) ব্যবহার
  // হতো, requestPayment মডালে বা approve করার সময় admin যে নতুন
  // সদস্য-সংখ্যা confirm করছেন সেটা এই হিসাবে কখনো ঢুকতোই না — ফলে সদস্য
  // বাড়ালে/কমালে দাম ও carry-day হিসাব ভুল হতো। targetMemberCount দিলে
  // সেটাই ব্যবহার হবে।
  const targetMessData = (targetPlan==='pro20plus' && targetMemberCount!=null)
    ? { ...messData, customMemberLimit: targetMemberCount }
    : messData;
  const targetMonthlyPrice = getMonthlyPrice(targetPlan, targetMessData, cfg);

  let baseDate = now;
  let carryDays = 0;      // পুরনো plan-এর অব্যবহৃত সময় থেকে রূপান্তরিত দিন (প্ল্যান বদলালে)
  let carryValue = 0;     // সেই সময়ের টাকার মূল্য (তথ্যের জন্য, দেখানো যাবে)

  if (dueInfo.isExpired) {
    baseDate = oldExpiry || now;
  } else if (oldExpiry && oldExpiry > now) {
    if (targetPlan === oldPlan && targetMemberCount==null) {
      baseDate = oldExpiry;
    } else {
      const oldMonthlyPrice = getMonthlyPrice(oldPlan, messData, cfg);
      const remainingDays = Math.max(0, (oldExpiry-now)/_DAY);
      carryValue = remainingDays * _dailyRate(oldMonthlyPrice);
      carryDays  = targetMonthlyPrice>0 ? carryValue/_dailyRate(targetMonthlyPrice) : 0;
      baseDate = now;
    }
  }

  const daysFromPayment = targetMonthlyPrice>0 ? (amountPaid/_dailyRate(targetMonthlyPrice)) : 0;
  const totalDays = carryDays + daysFromPayment;
  const newExpiry = new Date(baseDate);
  newExpiry.setDate(newExpiry.getDate() + Math.round(totalDays));

  const suggestedAmount = Math.round(dueInfo.dueAmount + targetMonthlyPrice - carryValue);

  return {
    dueInfo, oldPlan, oldExpiry, targetMonthlyPrice,
    baseDate, carryDays: Math.round(carryDays), carryValue: Math.round(carryValue),
    daysFromPayment: Math.round(daysFromPayment), totalDays: Math.round(totalDays),
    newExpiry, suggestedAmount: Math.max(0, suggestedAmount),
  };
}

export async function getPlanDueInfo(messData) {
  let cfg = {};
  try {
    cfg = await getCachedAppConfig();
  } catch {}
  return getPlanDueInfoSync(messData, cfg);
}

async function _getConfig() {
  try {
    return await getCachedAppConfig();
  } catch { return {}; }
}

export async function requestPayment(messId, profile, messData=null) {
  const config = await _getConfig();
  const dueInfo = messData ? await getPlanDueInfo(messData) : { isExpired:false, monthsOverdue:0, dueAmount:0 };
  const methods = [
    { id:'bkash',  label:'bKash', number:config.bkashNumber||'',  type:config.bkashType||'Personal',  icon:'💚' },
    { id:'nagad',  label:t('plan_385'),  number:config.nagadNumber||'',   type:config.nagadType||'Personal',   icon:'🟠' },
    { id:'rocket', label:'Rocket',number:config.rocketNumber||'',  type:config.rocketType||'Personal',  icon:'🟣' },
  ].filter(m=>m.number&&m.number.length>5);

  const planOptions = [
    { id:'pro10',    name:'Pro 10',  price:config.pro10Price||199, limit:config.pro10MemberLimit||10,  desc:`${tf('plan_386',{0:(config.pro10MemberLimit||10)})}` },
    { id:'pro15',    name:'Pro 15',  price:config.pro15Price||299, limit:config.pro15MemberLimit||15,  desc:`${tf('plan_386',{0:(config.pro15MemberLimit||15)})}` },
    { id:'pro20plus',name:'Custom', price:config.pro20BasePrice||config.pro20Price||499,
      limit:config.pro20BaseLimit||config.pro20MemberLimit||20, custom:true,
      desc:`${t('plan_387')}` },
  ];
  const pro20BaseLimit    = config.pro20BaseLimit||config.pro20MemberLimit||20;
  const pro20BasePrice    = config.pro20BasePrice||config.pro20Price||499;
  const pro20PerExtra     = config.pro20PerExtraMember ?? 15;
  const _calcCustomPrice  = n => pro20BasePrice + Math.max(0, n-pro20BaseLimit)*pro20PerExtra;

  document.getElementById('__pay-modal')?.remove();
  const mo = document.createElement('div');
  mo.id = '__pay-modal';
  mo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  mo.innerHTML = `
<div style="background:#fff;border-radius:18px;padding:22px;max-width:420px;width:100%;box-shadow:0 24px 64px rgba(0,0,0,.28);max-height:92vh;overflow-y:auto">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
    <h3 style="font-size:16px;font-weight:700;color:#0a180e;margin:0">${t('plan_395')}</h3>
    <button id="__pay-close" style="background:none;border:none;font-size:22px;cursor:pointer;color:#4a7055">✕</button>
  </div>
  ${dueInfo.isExpired ? `
  <div style="background:#fee2e2;border:1px solid #dc2626;border-radius:10px;padding:10px 12px;margin-bottom:16px;font-size:12px;color:#991b1b;line-height:1.5">
    ${t('plan_388')} <strong>${tf('profile_289',{0:(dueInfo.monthsOverdue)})}</strong> ${t('plan_389')} <strong>৳${dueInfo.dueAmount}</strong> ${t('plan_390')}
  </div>` : `
  <div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:10px;padding:10px 12px;margin-bottom:16px;font-size:12px;color:#92400e;line-height:1.5">
    ${t('plan_391')} <strong>${t('plan_392')}</strong> ${t('plan_393')}
  </div>`}
  <p style="font-size:11px;font-weight:700;color:#4a7055;text-transform:uppercase;letter-spacing:.5px;margin-bottom:10px">${t('plan_396')}</p>
  <div id="__plan-options-list" style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px"></div>
  <div style="margin-bottom:16px" id="__plan-toggle-wrap"></div>
  ${methods.length>0?`
  <p style="font-size:11px;font-weight:700;color:#4a7055;text-transform:uppercase;letter-spacing:.5px;margin-bottom:10px">Payment Method</p>
  <div style="display:flex;gap:8px;margin-bottom:12px" id="__method-tabs">
    ${methods.map((m,i)=>`<button class="__mtab" data-method="${m.id}"
      style="flex:1;padding:8px 6px;border-radius:10px;border:2px solid ${i===0?'#146b40':'#d1d5db'};background:${i===0?'#e7f3e7':'#fff'};cursor:pointer;font-size:12px;font-weight:700;font-family:inherit">
      ${m.icon} ${m.label}</button>`).join('')}
  </div>
  <div style="background:#f1f5f2;border-radius:12px;padding:14px;margin-bottom:14px" id="__payment-info">
    <p style="font-size:12px;font-weight:700;color:#083d22;margin-bottom:8px">${methods[0]?.icon} ${methods[0]?.label} (${methods[0]?.type})</p>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
      <span style="font-size:22px;font-weight:700;color:#146b40;letter-spacing:2px">${methods[0]?.number}</span>
      <button id="__copy-num" class="btn btn-ghost btn-sm">📋 Copy</button>
    </div>
  </div>`:`
  <div style="background:#fde8e8;border-radius:10px;padding:12px;margin-bottom:14px;font-size:12px;color:#b83030;text-align:center">
    ${t('plan_394')}
  </div>`}
  <div style="background:#f1f5f2;border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:12px;color:#083d22">
    ${t('plan_397')} <input id="__pay-amount" type="number" min="0"
      style="width:100px;font-weight:700;border:1px solid #cfe6d8;border-radius:6px;padding:2px 6px;font-family:inherit"
      value="${messData ? computeRenewalQuote({messData,cfg:config,targetPlan:planOptions[0]?.id||'pro10',amountPaid:0}).suggestedAmount : (planOptions[0]?.price||199)}"/>
    · Reference: <strong>${messId.slice(0,8).toUpperCase()}</strong>
  </div>
  <div class="field" style="margin-bottom:16px">
    <label class="lbl">${t('plan_398')} <span id="__txn-req-mark">*</span></label>
    <input id="__txn-inp" class="inp inp-sm" placeholder="${t('plan_399')}" maxlength="30" style="font-family:monospace;letter-spacing:1px"/>
    <p style="font-size:10px;color:#8aaa90;margin-top:4px" id="__txn-hint"></p>
  </div>
  <div style="display:flex;gap:8px">
    <button id="__pay-cancel" class="btn btn-ghost" style="flex:1">${t('calendar_177')}</button>
    <button id="__pay-submit" class="btn btn-p" style="flex:1">${t('plan_400')}</button>
  </div>
  <p style="font-size:10px;color:#8aaa90;text-align:center;margin-top:10px">${t('plan_401')}</p>
</div>`;
  document.body.appendChild(mo);

  const lockedPlan = ['pro10','pro15','pro20plus'].includes(messData?.plan) ? messData.plan : null;
  let _showAllPlans = !lockedPlan;
  let selPlan = lockedPlan || planOptions[0]?.id || 'pro10', selMethod=methods[0]?.id||'bkash';

  const _planCardHtml = (p, isFirst) => `
    <label style="display:flex;align-items:center;gap:10px;border:2px solid ${p.id===selPlan?'#146b40':'#d1d5db'};border-radius:12px;padding:12px 14px;cursor:pointer" class="plan-opt-label" data-plan="${p.id}" data-price="${p.price}">
      <input type="radio" name="plan-sel" value="${p.id}" ${p.id===selPlan?'checked':''} style="accent-color:#146b40;width:16px;height:16px;flex-shrink:0"/>
      <div style="flex:1">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:14px;font-weight:700;color:#083d22">${p.name}</span>
          <span style="font-size:16px;font-weight:700;color:#146b40" ${p.custom?'id="__pro20-price"':''}>৳${p.price}<span style="font-size:10px;color:#4a7055">${t('plan_404')}</span></span>
        </div>
        <div style="font-size:11px;color:#4a7055;margin-top:2px">${p.desc}</div>
        ${p.custom ? `
        <div style="margin-top:8px;display:flex;align-items:center;gap:8px">
          <span style="font-size:11px;color:#4a7055">${t('plan_402')}</span>
          <input type="number" id="__pro20-members" min="${pro20BaseLimit}" value="${pro20BaseLimit}"
            style="width:64px;padding:4px 6px;border:1px solid #d1d5db;border-radius:6px;font-size:12px;font-family:monospace"/>
          <span style="font-size:10px;color:#8aaa90">${tf('plan_403',{0:(pro20BaseLimit),1:(pro20BasePrice),2:(pro20PerExtra)})}</span>
        </div>` : ''}
      </div>
    </label>`;

  function _renderPlanOptions() {
    const visible = _showAllPlans ? planOptions : planOptions.filter(p=>p.id===lockedPlan);
    const listEl = mo.querySelector('#__plan-options-list');
    if (listEl) listEl.innerHTML = visible.map(p=>_planCardHtml(p)).join('');

    const toggleWrap = mo.querySelector('#__plan-toggle-wrap');
    if (toggleWrap) {
      toggleWrap.innerHTML = lockedPlan ? (
        _showAllPlans
          ? `<button id="__plan-toggle-btn" class="btn btn-ghost btn-sm" style="width:100%">${t('plan_405')}</button>`
          : `<button id="__plan-toggle-btn" class="btn btn-ghost btn-sm" style="width:100%">${t('plan_406')}</button>`
      ) : '';
    }

    mo.querySelectorAll('.plan-opt-label').forEach(lbl=>{
      lbl.addEventListener('click',()=>{
        selPlan=lbl.dataset.plan;
        mo.querySelectorAll('.plan-opt-label').forEach(l=>l.style.borderColor=l.dataset.plan===selPlan?'#146b40':'#d1d5db');
        _refreshAmount();
      });
    });
    mo.querySelector('#__pro20-members')?.addEventListener('input', e=>{
      const n = Math.max(parseInt(e.target.value)||pro20BaseLimit, pro20BaseLimit);
      const priceEl = mo.querySelector('#__pro20-price');
      if (priceEl) priceEl.innerHTML = `৳${_calcCustomPrice(n)}<span style="font-size:10px;color:#4a7055">${t('plan_404')}</span>`;
      if (selPlan === 'pro20plus') _refreshAmount();
    });
    mo.querySelector('#__plan-toggle-btn')?.addEventListener('click', ()=>{
      _showAllPlans = !_showAllPlans;
      if (!_showAllPlans) selPlan = lockedPlan;
      _renderPlanOptions();
      _refreshAmount();
    });
  }

  const _suggestedAmount = () => {
    const targetMemberCount = selPlan==='pro20plus'
      ? Math.max(parseInt(mo.querySelector('#__pro20-members')?.value)||pro20BaseLimit, pro20BaseLimit)
      : null;
    if (!messData) {
      if (targetMemberCount!=null) return _calcCustomPrice(targetMemberCount);
      return planOptions.find(x=>x.id===selPlan)?.price || 0;
    }
    const q = computeRenewalQuote({ messData, cfg:config, targetPlan:selPlan, amountPaid:0, targetMemberCount });
    return q.suggestedAmount;
  };
  // ✅ ব্যবহারকারী যা টাইপ করেছেন সেটাই আসল amount — সাবমিট এই ইনপুট থেকেই পড়বে
  const _currentAmount = () => parseFloat(mo.querySelector('#__pay-amount')?.value) || 0;
  const _refreshAmount = () => {
    const amtEl = mo.querySelector('#__pay-amount');
    const amt = _suggestedAmount();
    if (amtEl) amtEl.value = amt;
    _refreshTxnRequirement(amt);
  };
  const _refreshTxnRequirement = amt => {
    const markEl = mo.querySelector('#__txn-req-mark');
    const hintEl = mo.querySelector('#__txn-hint');
    if (markEl) markEl.textContent = amt>0 ? '*' : '';
    if (hintEl) hintEl.textContent = amt>0 ? '' : t('plan_407');
  };

  // ✅ প্রথমবার প্ল্যান-কার্ড রেন্ডার — লক থাকলে শুধু বর্তমান প্ল্যান দেখাবে
  _renderPlanOptions();
  _refreshAmount();
  mo.querySelector('#__pay-amount')?.addEventListener('input', e=>{
    _refreshTxnRequirement(parseFloat(e.target.value)||0);
  });

  mo.querySelectorAll('.__mtab').forEach(btn=>{
    btn.addEventListener('click',()=>{
      selMethod=btn.dataset.method;
      mo.querySelectorAll('.__mtab').forEach(b=>{
        b.style.borderColor=b.dataset.method===selMethod?'#146b40':'#d1d5db';
        b.style.background=b.dataset.method===selMethod?'#e7f3e7':'#fff';
      });
      const m=methods.find(x=>x.id===selMethod);
      const infoEl=mo.querySelector('#__payment-info');
      if(infoEl&&m) infoEl.innerHTML=`<p style="font-size:12px;font-weight:700;color:#083d22;margin-bottom:8px">${m.icon} ${m.label} (${m.type})</p>
<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
<span style="font-size:22px;font-weight:700;color:#146b40;letter-spacing:2px">${m.number}</span>
<button id="__copy-num" class="btn btn-ghost btn-sm">📋 Copy</button></div>`;
      infoEl?.querySelector('#__copy-num')?.addEventListener('click',()=>navigator.clipboard?.writeText(m.number).then(()=>toast('Copied!','ok')));
    });
  });

  mo.querySelector('#__copy-num')?.addEventListener('click',()=>{
    const m=methods.find(x=>x.id===selMethod);
    if(m) navigator.clipboard?.writeText(m.number).then(()=>toast('Copied!','ok'));
  });

  const _close=()=>mo.remove();
  mo.querySelector('#__pay-close').addEventListener('click',_close);
  mo.querySelector('#__pay-cancel').addEventListener('click',_close);
  mo.addEventListener('click',e=>{if(e.target===mo)_close();});

  mo.querySelector('#__pay-submit').addEventListener('click',async()=>{
    const txnId=mo.querySelector('#__txn-inp')?.value.trim();
    const amount = _currentAmount();
    // ✅ amount ৳০ হলে (পুরনো প্ল্যানের carry-over credit দিয়ে পুরোটা কভার হয়ে
    // গেছে) — তখন সত্যিই কোনো টাকা পাঠানো হয়নি, তাই Transaction ID বাধ্যতামূলক
    // না রাখাই ঠিক। amount>0 হলে আগের মতোই সঠিক txnId লাগবে।
    if (amount>0 && (!txnId||txnId.length<6)) { toast(t('plan_408'),'er'); return; }
    const p=planOptions.find(x=>x.id===selPlan);
    const isCustom = selPlan === 'pro20plus';
    const requestedMemberCount = isCustom
      ? Math.max(parseInt(mo.querySelector('#__pro20-members')?.value)||pro20BaseLimit, pro20BaseLimit)
      : null;
    const btn=mo.querySelector('#__pay-submit');
    if(btn){btn.disabled=true;btn.textContent=t('contact_213');}
    ld(t('contact_213'));
    try {
      await addDoc(collection(db,'paymentRequests'),{
        messId, requestedBy:profile.uid,
        requesterName:profile.name||profile.email||'',
        amount, plan:selPlan, planName:p?.name||selPlan,
        ...(isCustom ? { requestedMemberCount } : {}),
        paymentMethod:selMethod, txnId: txnId||'(carry-over credit — no payment needed)', status:'pending', createdAt:serverTimestamp(),
      });
      _close(); toast(t('plan_409'),'ok');
    } catch(err){
      toast(''+t('plan_410')+' '+err.message,'er');
      if(btn){btn.disabled=false;btn.textContent=t('plan_400');}
    } finally{uld();}
  });
}

export function showUpgradeModal(messId, profile, messData) { requestPayment(messId, profile, messData); }
export function showAdBanner() {}
