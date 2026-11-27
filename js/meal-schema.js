// meal-schema.js — v1: per-user-per-month meal data structure
//
// ✅ কেন এই ফাইল:
// আগে meal doc ছিল per-user-PER-DAY (messes/{messId}/meals/{yyyy_mm_dd_uid}).
// মাসের ডেটা আনতে গেলে (members × days) সংখ্যক document পড়া হতো —
// ৭ জন member × ৩০ দিন = ~২১০ reads, শুধু Home/Report/Calendar পেজ খুললেই।
//
// এখন: প্রতিটা doc = per-user-PER-MONTH (messes/{messId}/meals/{yyyy_mm_uid}),
// ভেতরে days: { "01": {...}, "02": {...}, ... } ম্যাপ। ফলে:
//   - একজনের পুরো মাস        → ১ read
//   - সবার পুরো মাস          → member সংখ্যক read (days নয়!)
//   - একজনের একটা দিন সেভ    → ১ write (অন্য দিনের ডেটা অক্ষত থাকে, merge:true)
//   - একজনের একাধিক দিন সেভ  → এক কল-এ ১ write (আগে ছিল লুপে N-টা write)
//
// এই ফাইলটাই একমাত্র জায়গা যেখান থেকে meals collection পড়া/লেখা হওয়া উচিত —
// অন্য কোনো page থেকে সরাসরি doc(db,'messes',id,'meals',...) বানানো উচিত না,
// তাহলে key-format ভুল হওয়ার ঝুঁকি থাকে।

import { db } from './firebase.js';
import { pad, dim, getDocsByIds } from './utils.js';
import {
  collection, doc, getDoc, setDoc, runTransaction, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// ── Key builders ─────────────────────────────────────────────────────────
export function monthKey(year, monthIndex0) {
  return `${year}_${pad(monthIndex0 + 1)}`;
}
export function mealDocId(year, monthIndex0, uid) {
  return `${monthKey(year, monthIndex0)}_${uid}`;
}
export function dayKey(day) {
  return pad(day);
}

// একটা day-entry থেকে মোট মিল সংখ্যা (slots + guest) বের করা — helper,
// সব পেজে বারবার একই hisab-logic কপি-পেস্ট না হয়ে এক জায়গায় থাকুক।
//
// ✅ guestSlots-এর দুইটা ফরম্যাট সাপোর্ট করে (ব্যাকওয়ার্ড-কম্প্যাটিবল):
//   পুরনো: [true,true,false] — শুধু "মোট গেস্ট সংখ্যা কত" (boolean array,
//           কোন বেলায় জানা যেত না)
//   নতুন:  [2,0,1] — প্রতি বেলায় (সকাল/দুপুর/রাত) কতজন গেস্ট, index অনুযায়ী
// দুটোই reduce-sum দিয়ে গুণনা করা যায়, কারণ Number(true)===1, Number(false)===0
// — তাই পুরনো ডেটার উপর নতুন কোড চালালেও সংখ্যা ঠিকই আসবে।
export function guestCount(guestSlots) {
  return (guestSlots || []).reduce((sum, v) => sum + (Number(v) || 0), 0);
}

export function dayTotals(dayEntry) {
  const s = dayEntry?.slots || [];
  const slotCount  = s.filter(Boolean).length;
  const guestCnt   = guestCount(dayEntry?.guestSlots);
  return { slotCount, guestCount: guestCnt, total: slotCount + guestCnt };
}

// একটা month-doc থেকে প্রতি বেলার মোট মিল (গেস্টসহ) — রিপোর্ট/মাস-শেষের টেবিলে
// "সকাল / দুপুর / রাত" ধরে সংখ্যা দেখানোর জন্য। পুরনো ফরম্যাটের গেস্ট ডেটাও চলে।
export function monthSlotTotals(monthDoc, slotCount) {
  const out = new Array(slotCount).fill(0);
  Object.values(monthDoc?.days || {}).forEach(d => {
    const s  = d?.slots || [];
    const gs = splitGuestBySlot(d?.guestSlots, slotCount);
    for (let i = 0; i < slotCount; i++) out[i] += (s[i] ? 1 : 0) + (gs[i] || 0);
  });
  return out;
}

// একটা month-doc-এর সব দিন যোগ করে মোট মিল বের করা
export function monthTotals(monthDoc) {
  const days = monthDoc?.days || {};
  let slotCount = 0, guestCount = 0;
  Object.values(days).forEach(d => {
    const t = dayTotals(d);
    slotCount += t.slotCount; guestCount += t.guestCount;
  });
  return { slotCount, guestCount, total: slotCount + guestCount };
}

// ── ⚠️ ট্রানজিশন-fallback (temporary) ───────────────────────────────────
// migration script চলার আগে/সময়/আংশিক-অবস্থায় পুরনো ফরম্যাটের ({yyyy_mm_
// dd_uid}, প্রতিদিন আলাদা doc) ডেটা এখনো থাকতে পারে, যেটা নতুন কোড এমনিতে
// একদমই পড়ে না (উপরের getMemberMonthMeals/getAllMembersMonthMeals শুধু
// নতুন {yyyy_mm_uid} doc পড়ে)। এর ফলে migration সম্পূর্ণ হওয়ার আগ পর্যন্ত
// ইউজাররা শূন্য/ভুল হিসাব দেখতে পারতো — সেটা ঠেকাতেই এই fallback।
//
// কীভাবে কাজ করে: নতুন-format doc যদি খালি/অনুপস্থিত পাওয়া যায়, তাহলে
// সেই একজন member-এর সেই একটা মাসের পুরনো-format doc-গুলো (সর্বোচ্চ ৩১টা,
// একটাই batched 'in' query) খুঁজে merge করে দেখানো হয়। একবার migration
// script চলে গেলে নতুন doc-এ ডেটা পাওয়া যাবে, তাই fallback আর trigger হবে
// না — সেই সময় থেকে আবার ১-read-per-month এ ফিরে আসবে, কোনো কোড না বদলেই।
//
// ✅ Migration সম্পূর্ণ ও যাচাই করার পরে (এবং পুরনো doc মুছে ফেলার পরে)
// এই পুরো ব্লকটা (এবং নিচের ২টা ফাংশনে fallback-কল অংশ) safely সরিয়ে
// ফেলা যায় — আর দরকার পড়বে না। তার আগ পর্যন্ত রেখে দিন।
const ENABLE_LEGACY_FALLBACK = true;

function _hasAnyDay(monthDoc) {
  return !!(monthDoc && monthDoc.days && Object.keys(monthDoc.days).length);
}

async function _legacyMemberMonthMeals(messId, year, monthIndex0, uid) {
  // 🔍 DIAGNOSTIC: fallback কতবার ট্রিগার হচ্ছে সেটা browser console-এ দেখা
  // যাবে — migration script না চালানো থাকলে (বা ওই member/মাসের জন্য এখনো
  // migrate না হলে) প্রতিবার এখানে ঢুকবে, আর read-cost আগের মতোই (৩১-এর
  // কাছাকাছি) থেকে যাবে। migration সম্পূর্ণ যাচাই করার পর এই console.warn
  // (এবং পুরো legacy-fallback ব্লকটা) সরিয়ে ফেলা যায়।
  console.warn(`[meal-schema] LEGACY FALLBACK triggered — messId=${messId} uid=${uid} ${year}-${pad(monthIndex0+1)} (up to ${dim(year,monthIndex0)} reads). এটা ঘন ঘন দেখলে বুঝবেন migration script এখনো চলেনি বা এই member/মাসের জন্য migrate হয়নি।`);
  const days = dim(year, monthIndex0);
  const ids = [];
  for (let d = 1; d <= days; d++) ids.push(`${year}_${pad(monthIndex0+1)}_${pad(d)}_${uid}`);
  const dataMap = await getDocsByIds(collection(db, 'messes', messId, 'meals'), ids);
  const out = { uid, year, month: monthIndex0 + 1, days: {} };
  Object.entries(dataMap).forEach(([id, data]) => {
    const d = id.split('_')[2];
    out.days[d] = { slots: data.slots || [], guestSlots: data.guestSlots || [] };
  });
  return out;
}

// legacy guestSlots ("মোট গেস্ট সংখ্যা", boolean array) থেকে নতুন per-slot
// ফরম্যাটে (প্রতি বেলায় সংখ্যা) রূপান্তর — day-editor খোলার সময় প্রিফিল
// করতে লাগে। যদি length ইতিমধ্যে slotCount-এর সমান হয়, ধরে নিই এটা আগে
// থেকেই নতুন ফরম্যাটে আছে। নাহলে পুরনো "মোট সংখ্যা" পুরোটা প্রথম বেলায়
// বসানো হয় (টোটাল অক্ষত থাকে, শুধু বেলা-ভিত্তিক বিভাজন অনুমানভিত্তিক)।
export function splitGuestBySlot(guestSlots, slotCount) {
  const arr = guestSlots || [];
  if (arr.length === slotCount) return arr.map(v => Number(v) || 0);
  const total = guestCount(arr);
  const out = new Array(slotCount).fill(0);
  if (total > 0) out[0] = total;
  return out;
}

// ── Reads ────────────────────────────────────────────────────────────────
// একজনের একটা মাসের ডেটা — ১ read (migrated হয়ে থাকলে), নাহলে fallback
export async function getMemberMonthMeals(messId, year, monthIndex0, uid) {
  const ref  = doc(db, 'messes', messId, 'meals', mealDocId(year, monthIndex0, uid));
  const snap = await getDoc(ref);
  const fresh = snap.exists() ? snap.data() : null;
  if (_hasAnyDay(fresh)) return fresh;
  if (!ENABLE_LEGACY_FALLBACK) return fresh || { uid, days: {} };
  return _legacyMemberMonthMeals(messId, year, monthIndex0, uid);
}

// একাধিক member-এর একটা মাসের ডেটা একসাথে — member সংখ্যক read (in-query batched),
// যেসব member এখনো migrate হয়নি তাদের জন্যই শুধু ফলব্যাক ট্রিগার হয়
export async function getAllMembersMonthMeals(messId, year, monthIndex0, uids) {
  const ids = uids.map(uid => mealDocId(year, monthIndex0, uid));
  const dataMap = await getDocsByIds(collection(db, 'messes', messId, 'meals'), ids);
  const out = {};
  const needsFallback = [];
  uids.forEach(uid => {
    const fresh = dataMap[mealDocId(year, monthIndex0, uid)] || null;
    if (_hasAnyDay(fresh)) { out[uid] = fresh; }
    else if (ENABLE_LEGACY_FALLBACK) { needsFallback.push(uid); }
    else { out[uid] = fresh || { uid, days: {} }; }
  });
  if (needsFallback.length) {
    const legacyResults = await Promise.all(
      needsFallback.map(uid => _legacyMemberMonthMeals(messId, year, monthIndex0, uid))
    );
    needsFallback.forEach((uid, i) => { out[uid] = legacyResults[i]; });
  }
  return out;
}

// ── Writes ───────────────────────────────────────────────────────────────
// একটা day-update অবজেক্ট থেকে merge-payload বানানো — যেসব field (slots/
// guestSlots) caller পাঠায়নি, সেগুলো payload-এ একদমই থাকবে না, যাতে
// merge:true সেই field স্পর্শ না করেই থেকে যায় (অন্যথায় undefined→[] করে
// দিলে বিদ্যমান ডেটা মুছে যেত)।
function _dayPayload(val, extra) {
  const p = { ...extra };
  if (val.slots      !== undefined) p.slots      = val.slots;
  if (val.guestSlots !== undefined) p.guestSlots = val.guestSlots;
  return p;
}

// নিজের data — কোনো conflict check লাগে না, নিজের write সবসময় priority পায়।
// dayUpdates: { [day]: { slots?, guestSlots? } }  — একাধিক দিন একসাথে দিলেও ১টাই write।
export async function saveOwnMealDays(messId, year, monthIndex0, uid, dayUpdates) {
  const ref  = doc(db, 'messes', messId, 'meals', mealDocId(year, monthIndex0, uid));
  const days = {};
  for (const [day, val] of Object.entries(dayUpdates)) {
    days[dayKey(day)] = _dayPayload(val, { updatedBy: uid, updatedAt: serverTimestamp() });
  }
  await setDoc(ref, { uid, year, month: monthIndex0 + 1, days }, { merge: true });
}

// Admin/Co-admin অন্য member-এর হয়ে একাধিক দিন সেভ করছে — conflict-guard সহ।
// নিয়ম: যদি টার্গেট member নিজেই সেই দিনটা (admin যখন data লোড করেছিলো তার
// পরে) নিজে আপডেট করে থাকে, admin-এর ওই নির্দিষ্ট দিনটার write বাদ যাবে —
// বাকি দিনগুলো ঠিকমতো সেভ হবে। পুরো check + write একটাই transaction-এ
// (১ read + ১ write, day সংখ্যা যাই হোক না কেন)।
//
// loadedAtMillis: admin যখন এই member-এর মাসের ডেটা fetch করেছিলো তখনকার
// Date.now() — meal.js-এ _openMulti() কল করার সময় capture করা হয়।
export async function saveMealDaysAsAdmin(
  messId, year, monthIndex0, targetUid, actorUid, dayUpdates, loadedAtMillis
) {
  const ref = doc(db, 'messes', messId, 'meals', mealDocId(year, monthIndex0, targetUid));
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const curDays = snap.exists() ? (snap.data().days || {}) : {};
    const toWrite = {};
    const skippedDays = [];

    for (const [day, val] of Object.entries(dayUpdates)) {
      const dk  = dayKey(day);
      const cur = curDays[dk];
      const memberEditedSince =
        cur?.updatedBy === targetUid &&
        (cur.updatedAt?.toMillis?.() ?? 0) > (loadedAtMillis || 0);

      if (memberEditedSince) { skippedDays.push(Number(day)); continue; }

      toWrite[dk] = _dayPayload(val, { updatedBy: actorUid, updatedAt: serverTimestamp() });
    }

    if (Object.keys(toWrite).length) {
      tx.set(ref, { uid: targetUid, year, month: monthIndex0 + 1, days: toWrite }, { merge: true });
    }
    return { skippedDays, savedCount: Object.keys(toWrite).length };
  });
}
