// activity-log.js — Admin/co-admin কার্যক্রম লগ + Undo
//
// ডিজাইন: প্রতিটা privileged write-এর পর একটা log entry লেখা হয়, যেখানে
// থাকে kind ('create'|'update'|'delete'), path (Firestore doc path
// segments), before (আগের data — শুধু update-এ পরিবর্তিত fields, delete-এ
// পুরো doc), after (শুধু display-এর জন্য, undo-তে ব্যবহার হয় না)।
//
// Undo জেনেরিক ভাবে kind অনুযায়ী reverse করে:
//   create → deleteDoc         (এই action টাই doc বানিয়েছিল)
//   delete → setDoc(before)    (doc আবার তৈরি করা)
//   update → updateDoc(before) (শুধু বদলানো field(গুলো) আগের মানে ফেরানো)
//
// একই user-action-এর একাধিক write (যেমন bazar approve করলে লিংকড deposit-ও
// approve হয়) একই batchId দিয়ে গ্রুপ করা থাকে — undo করলে পুরো গ্রুপ একসাথে
// ফেরে।
//
// Permission (Firestore rules এ enforce করা — দেখো firestore.rules):
//   - মেস-লেভেল লগ create করতে পারে mess-admin/mess-co-admin
//   - প্ল্যাটফর্ম-লেভেল লগ create করতে পারে platform admin/co-admin
//   - undo (অর্থাৎ log-এর `undone` ফিল্ড বদলানো) করতে পারে শুধু
//     mess-admin (মেস-লগে) / platform admin (প্ল্যাটফর্ম-লগে) — co-admin
//     দেখতে পারবে কিন্তু undo করতে পারবে না।

import { t, tf } from './utils.js';
import { db } from './firebase.js';
import {
  collection, addDoc, doc, setDoc, updateDoc, deleteDoc,
  getDocs, query, where, orderBy, limit, serverTimestamp, writeBatch
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// অ্যাকশনের নাম ভাষা অনুযায়ী — i18n-extra.js-এর act.* key থেকে আসে
export function actionLabel(action) { const k = 'act.' + action; const v = t(k); return v === k ? action : v; }

export const UNDO_WINDOW_DAYS = 30;
const UNDO_WINDOW_MS = UNDO_WINDOW_DAYS * 24 * 60 * 60 * 1000;

// entry.createdAt Firestore Timestamp → JS Date (serverTimestamp() সবে লেখা
// হলে সাময়িকভাবে null থাকতে পারে, তখন "এখনই লেখা হয়েছে" ধরে নেওয়া হয়)
function _createdAtDate(entry) {
  if (!entry.createdAt) return new Date();
  return entry.createdAt.toDate ? entry.createdAt.toDate() : new Date(entry.createdAt.seconds * 1000);
}

// UI থেকে ব্যবহারের জন্য — এই entry-টা এখনো undo-windows এর ভেতরে আছে কিনা
export function isWithinUndoWindow(entry) {
  return (Date.now() - _createdAtDate(entry).getTime()) <= UNDO_WINDOW_MS;
}

export function newBatchId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// path: Firestore doc path সেগমেন্টের array, যেমন
//   ['messes', messId, 'deposits', depositId]  (মেস-লেভেল ডকুমেন্ট)
//   ['users', uid]                             (গ্লোবাল ডকুমেন্ট)
export async function logAction({
  scope,               // 'mess' | 'platform'
  messId = null,        // scope==='mess' হলে আবশ্যক
  action,               // ACTION_LABELS-এর key
  kind,                 // 'create' | 'update' | 'delete'
  actorUid, actorName = '', actorRole,
  path,
  before = null,         // update: শুধু বদলানো fields (আগের মান) | delete: পুরো doc
  after = null,          // শুধু দেখানোর জন্য — undo-তে ব্যবহার হয় না
  undoable = true,
  batchId = null,
  note = '',
}) {
  try {
    const col = scope === 'mess'
      ? collection(db, 'messes', messId, 'activityLogs')
      : collection(db, 'activityLogs');
    await addDoc(col, {
      scope, messId, action, kind,
      actorUid, actorName, actorRole,
      path, before, after,
      undoable, undone: false, undoneBy: null, undoneByName: null, undoneAt: null,
      batchId: batchId || newBatchId(),
      note,
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    // লগ লেখা ব্যর্থ হলেও মূল action যেন আটকে না যায় — non-fatal
    console.warn('Activity log write failed (non-fatal):', e.message);
  }
}

function _refFromPath(path) {
  return doc(db, ...path);
}

async function _undoSingle(entry) {
  const ref = _refFromPath(entry.path);
  if (entry.kind === 'create') {
    await deleteDoc(ref);
  } else if (entry.kind === 'delete') {
    await setDoc(ref, entry.before || {});
  } else if (entry.kind === 'update') {
    await updateDoc(ref, entry.before || {});
  }
}

// entry: log document ({id, ...data}) যেটা list পেজ থেকে পাওয়া
export async function undoLogEntry(entry, undoerUid, undoerName = '') {
  if (!entry.undoable) throw new Error(t('activity_log_1'));
  if (entry.undone)   throw new Error(t('activity_log_2'));
  if (!isWithinUndoWindow(entry)) throw new Error(`${tf('activity_log_3',{0:(UNDO_WINDOW_DAYS)})}`);

  const col = entry.scope === 'mess'
    ? collection(db, 'messes', entry.messId, 'activityLogs')
    : collection(db, 'activityLogs');

  // batchId দিয়ে সংযুক্ত সব entry (একই user-action এর অংশ) বের করা
  let group = [entry];
  if (entry.batchId) {
    const snap = await getDocs(query(col, where('batchId', '==', entry.batchId)));
    if (!snap.empty) group = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  if (group.some(g => g.undone)) throw new Error(t('activity_log_4'));
  if (group.some(g => g.undoable === false)) throw new Error(t('activity_log_5'));

  for (const g of group) await _undoSingle(g);

  const batch = writeBatch(db);
  group.forEach(g => {
    batch.update(doc(col, g.id), {
      undone: true, undoneBy: undoerUid, undoneByName: undoerName, undoneAt: serverTimestamp(),
    });
  });
  await batch.commit();
}

// লগ লিস্ট লোড করা — pageSize সহ, নতুন আগে
export async function loadLogs({ scope, messId = null, pageSize = 50 }) {
  const col = scope === 'mess'
    ? collection(db, 'messes', messId, 'activityLogs')
    : collection(db, 'activityLogs');
  const snap = await getDocs(query(col, orderBy('createdAt', 'desc'), limit(pageSize)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
