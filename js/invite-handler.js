// ══════════════════════════════════════════════════════════
//  My Meal BD — js/invite-handler.js
//  URL invite link থেকে mess join করা
//  index.html এ import করা হয়েছে
// ══════════════════════════════════════════════════════════

import { db } from './firebase.js';
import { toast, t, tf } from './utils.js';
import { getMemberLimit } from './plan.js';
import {
  doc, getDoc, setDoc, updateDoc, writeBatch, serverTimestamp, getDocs, collection
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

/**
 * Login এর পর call করা হয় — pending invite থাকলে process করে
 * auth.js এর ensureUserDoc এর পরে call হয়
 */
export async function handleInviteLink() {
  // এই function index.html এ import হয় কিন্তু auth.js থেকে call হয়
}

/**
 * auth.js এ login এর পর pending invite check করে
 * localStorage এ mm_pending_invite থাকলে process করে
 */
export async function processPendingInvite(firebaseUser) {
  const raw = localStorage.getItem('mm_pending_invite');
  if (!raw) return false;

  let pending;
  try { pending = JSON.parse(raw); } catch { localStorage.removeItem('mm_pending_invite'); return false; }

  const { token, messId } = pending;
  if (!token || !messId) { localStorage.removeItem('mm_pending_invite'); return false; }

  try {
    // Invite doc check
    const tokenRef  = doc(db, 'messes', messId, 'invites', token);
    const tokenSnap = await getDoc(tokenRef);

    if (!tokenSnap.exists()) {
      toast(t('invite_handler_26'), 'er');
      localStorage.removeItem('mm_pending_invite');
      return false;
    }

    const inv = tokenSnap.data();

    if (inv.used) {
      toast(t('invite_handler_27'), 'er');
      localStorage.removeItem('mm_pending_invite');
      return false;
    }

    // Expiry check
    const expiresAt = inv.expiresAt?.toDate ? inv.expiresAt.toDate() : new Date(inv.expiresAt);
    if (expiresAt < new Date()) {
      toast(t('invite_handler_28'), 'er');
      localStorage.removeItem('mm_pending_invite');
      return false;
    }

    // Email match check (optional — যে email এ invite গেছে সে যদি অন্য email দিয়ে login করে)
    if (inv.email && inv.email.toLowerCase() !== firebaseUser.email?.toLowerCase()) {
      toast(`${tf('invite_handler_29',{0:(inv.email)})}`, 'er');
      localStorage.removeItem('mm_pending_invite');
      return false;
    }

    // ✅ Member limit check — mess এ কতজন আছে দেখো
    const currentMembers = await getDocs(collection(db,'messes',messId,'members'));
    const messSnap = await getDoc(doc(db,'messes',messId));
    const limit = await getMemberLimit(messSnap.data());
    if (currentMembers.size >= limit) {
      toast(`${tf('invite_handler_30',{0:(limit)})}`, 'er');
      localStorage.removeItem('mm_pending_invite');
      return false;
    }

    // Mess join
    const batch = writeBatch(db);

    batch.set(doc(db, 'messes', messId, 'members', firebaseUser.uid), {
      name:     firebaseUser.displayName || firebaseUser.email,
      email:    firebaseUser.email,
      avatar:   firebaseUser.photoURL || null,
      role:     inv.role || 'member',
      joinedAt: serverTimestamp()
    });

    batch.update(doc(db, 'users', firebaseUser.uid), {
      currentMessId: messId,
      status: 'active'
    });

    batch.update(tokenRef, {
      used:   true,
      usedBy: firebaseUser.uid,
      usedAt: serverTimestamp()
    });

    await batch.commit();

    // inviteIndex cleanup — batch এর বাইরে, fail হলেও join complete
    try {
      const { deleteDoc: delDoc } = await import(
        'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'
      );
      const idxKey = firebaseUser.email?.toLowerCase()
        .replace(/\./g,'_').replace(/@/g,'_at_');
      if (idxKey) await delDoc(doc(db, 'inviteIndex', idxKey));
    } catch(e) { console.warn('inviteIndex cleanup skipped:', e.code); }

    localStorage.removeItem('mm_pending_invite');
    toast(`${tf('invite_handler_32',{0:(inv.messName || t('invite_handler_31'))})}`, 'ok');
    return true;

  } catch (err) {
    console.error('Invite process error:', err);
    // Rules error হলে user কে জানাও
    if (err.code === 'permission-denied') {
      toast(t('invite_handler_33'), 'er');
    } else {
      toast(''+t('invite_handler_34')+' ' + err.message, 'er');
    }
    localStorage.removeItem('mm_pending_invite');
    return false;
  }
}
