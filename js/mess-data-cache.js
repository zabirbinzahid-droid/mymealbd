// mess-data-cache.js — session-level cache for একটা মেসের ঘন ঘন-পড়া কালেকশনগুলো
// (meals, expenses, deposits, rentDeposits, notices, polls)
//
// কেন: home.js, bazar.js, deposit.js, rent.js, month-close.js, report.js,
// mess/requests.js, notice.js, poll.js — প্রায় প্রতিটাই একই মাসের/একই
// কালেকশনের ডেটা আলাদা করে নিজে নিজে fetch করত। ট্যাব পাল্টানো (Home ↔
// Bazar ↔ Deposit ↔ Report) খুব ঘনঘন হয় — একই ডেটা বারবার পড়া হতো।
//
// ডিজাইন: প্রতিটা getCached* ফাংশন সেই কালেকশনের "superset" query করে
// (কোনো status ফিল্টার ছাড়া, শুধু date/month বাউন্ডারি) — যেটাতে
// pending/approved/rejected সব থাকে। যেসব পেজ শুধু approved চায় (home,
// month-close, report) তারা client-side এ `.filter(d=>d.status==='approved')`
// করে নেয়। এতে একই cached array সব consumer শেয়ার করতে পারে, status
// আলাদা হলেও নতুন query লাগে না।
//
// ✅ v2 — সেশন-স্কোপড ক্যাশ, কোনো time-based TTL নেই:
// আগে ৩০ সেকেন্ড TTL ছিল — মানে কেউ ৩০ সেকেন্ডের বেশি অ্যাপে থাকলেই পরের
// ট্যাব-সুইচে চুপচাপ আবার পুরো ডেটা re-fetch হয়ে যেত (extra reads, কোনো লাভ
// ছাড়াই)। এখন ডেটা শুধু ৩টা কারণে re-fetch হবে:
//   ১) পেজ/অ্যাপ fresh reload (F5) — এমনিতেই মেমরি খালি হয়ে যায়
//   ২) কোনো write হলে invalidateMessDataCache(messId) কল হয় (আগের মতোই)
//   ৩) ইউজার নিজে "রিফ্রেশ" বাটনে চাপলে ({force:true})
// এছাড়া markStaleIfInactive() — অ্যাপ ব্যাকগ্রাউন্ডে বহুক্ষণ থাকার পর ফিরলে
// (visibilitychange) হালকা করে cache invalidate করে দেয়, যাতে অন্য member-এর
// লেখা টাকার হিসাব বেশিক্ষণ stale না থাকে।

import { db } from './firebase.js';
import {
  collection, getDocs, query, where, orderBy, limit
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { monthDateRange, pad } from './utils.js';
import { getAllMembersMonthMeals } from './meal-schema.js';

let _store = {}; // key -> { data, ts, promise }

function _getCached(key, fetcher, force) {
  const entry = _store[key];
  if (!force && entry?.data) return Promise.resolve(entry.data);
  if (!force && entry?.promise) return entry.promise;
  const p = (async () => {
    const data = await fetcher();
    _store[key] = { data, ts: Date.now(), promise: null };
    return data;
  })();
  _store[key] = { data: entry?.data ?? null, ts: entry?.ts ?? 0, promise: p };
  return p;
}

// শেষবার সফল ফেচ কখন হয়েছিলো — UI-তে "শেষ আপডেট: X মিনিট আগে" দেখানোর জন্য।
export function getCacheTimestamp(key) {
  return _store[key]?.ts || null;
}

// ── মাস-ভিত্তিক meals — per-user-per-month doc, member সংখ্যক read ─────────
// uids না দিলে caller নিজে members list জোগাড় করে দিতে হবে (আলাদা read
// এড়াতে এই ফাংশন নিজে members fetch করে না — caller members-cache থেকে আনুক)।
export async function getCachedMonthMeals(messId, year, month, uids, { force = false } = {}) {
  const key = `meals:${messId}:${year}-${month}`;
  return _getCached(key, async () => getAllMembersMonthMeals(messId, year, month, uids), force);
}

// ── মাস-ভিত্তিক (date রেঞ্জ, সব status) — expenses/deposits ───────────────
export async function getCachedMonthExpenses(messId, year, month, { force = false } = {}) {
  const key = `expenses:${messId}:${year}-${month}`;
  return _getCached(key, async () => {
    const { start, end } = monthDateRange(year, month);
    const snap = await getDocs(query(collection(db, 'messes', messId, 'expenses'),
      where('date', '>=', start), where('date', '<', end), orderBy('date', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }, force);
}

export async function getCachedMonthDeposits(messId, year, month, { force = false } = {}) {
  const key = `deposits:${messId}:${year}-${month}`;
  return _getCached(key, async () => {
    const { start, end } = monthDateRange(year, month);
    const snap = await getDocs(query(collection(db, 'messes', messId, 'deposits'),
      where('date', '>=', start), where('date', '<', end), orderBy('date', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }, force);
}

// ── মাস-ভিত্তিক (month==key, সব status) — rentDeposits ────────────────────
export async function getCachedMonthRentDeposits(messId, year, month, { force = false } = {}) {
  const rentKey = `${year}_${pad(month + 1)}`;
  const key = `rentDeposits:${messId}:${rentKey}`;
  return _getCached(key, async () => {
    const snap = await getDocs(query(collection(db, 'messes', messId, 'rentDeposits'), where('month', '==', rentKey)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }, force);
}

// ── সব মাস মিলিয়ে pending-only (mess/requests.js) ─────────────────────────
export async function getCachedPendingExpenses(messId, { force = false } = {}) {
  const key = `pendingExp:${messId}`;
  return _getCached(key, async () => {
    const snap = await getDocs(query(collection(db, 'messes', messId, 'expenses'), where('status', '==', 'pending')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }, force);
}
export async function getCachedPendingDeposits(messId, { force = false } = {}) {
  const key = `pendingDep:${messId}`;
  return _getCached(key, async () => {
    const snap = await getDocs(query(collection(db, 'messes', messId, 'deposits'), where('status', '==', 'pending')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }, force);
}

// ── পুরো লিস্ট (notices/polls) — home.js শুধু প্রথম কয়েকটা দেখাতে চাইলে
//    ফেরত-আসা array থেকে .slice(0,N) করে নেবে, আলাদা limit() query লাগবে না ─
export async function getCachedNotices(messId, { force = false } = {}) {
  const key = `notices:${messId}`;
  return _getCached(key, async () => {
    const snap = await getDocs(query(collection(db, 'messes', messId, 'notices'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }, force);
}
export async function getCachedPolls(messId, { force = false } = {}) {
  const key = `polls:${messId}`;
  return _getCached(key, async () => {
    const snap = await getDocs(query(collection(db, 'messes', messId, 'polls'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }, force);
}

// একটা মেসের যেকোনো write (approve/reject/delete/add) হলে পুরো cache-এর
// সেই মেসের অংশটুকু ফেলে দেওয়া হয় — পরের read fresh যাবে। গ্র্যানুলার
// invalidation (শুধু নির্দিষ্ট collection/month) না করে পুরোটা ফেলে দেওয়া
// ইচ্ছাকৃত: লেখা কালেভদ্রে হয় (দিনে হাতে গোনা কয়েকবার), তাই এক্সট্রা একটা
// refetch-এর খরচ নগণ্য — কিন্তু ভুল করে কোনো cache invalidate করতে ভুলে
// গিয়ে stale data দেখানোর ঝুঁকি এতে থাকে না।
export function invalidateMessDataCache(messId) {
  Object.keys(_store).forEach(k => {
    if (k.includes(`:${messId}:`) || k.endsWith(`:${messId}`)) delete _store[k];
  });
}

// ✅ App/tab অনেকক্ষণ ব্যাকগ্রাউন্ডে থাকার পর ফিরলে (visibilitychange) cache
// invalidate করে দেয় — যাতে ওই সময়ের মধ্যে অন্য member-এর করা meal/bazar/
// deposit এন্ট্রি বেশিক্ষণ চোখে না পড়া থেকে বাঁচা যায়। এটা প্রতি tab-switch-এ
// চলে না, শুধু "অনেকক্ষণ পর app আবার active হলে" — তাই read cost বাড়ে না,
// শুধু stale-data window ছোট হয়। index.html/mess-shell.js বুট হওয়ার সময়
// একবার messId জানার পর কল করে দিলেই যথেষ্ট।
const STALE_AFTER_MS = 5 * 60 * 1000; // ৫ মিনিট
let _lastActiveAt = Date.now();
let _watchingMessId = null;

export function watchInactivityForMess(messId) {
  _watchingMessId = messId;
  if (_watchingMessId && !_visibilityBound) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - _lastActiveAt > STALE_AFTER_MS && _watchingMessId) {
        invalidateMessDataCache(_watchingMessId);
      }
      _lastActiveAt = now;
    });
    _visibilityBound = true;
  }
}
let _visibilityBound = false;
