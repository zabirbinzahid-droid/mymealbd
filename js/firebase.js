// ══════════════════════════════════════════════════════════
//  My Meal BD — js/firebase.js  (fixed v3)
//  Fix: deprecated persistence, real config ঢোকানো হয়েছে
// ══════════════════════════════════════════════════════════

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
  getAuth,
  GoogleAuthProvider
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';
import {
  initializeAppCheck,
  ReCaptchaV3Provider
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js';

// ── Firebase Config ──────────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyBHkl-cFR7Z4ZhItYPNlh78vBuP0HngNQg",
  authDomain:        "mess-tracker-3b98a.firebaseapp.com",
  projectId:         "mess-tracker-3b98a",
  storageBucket:     "mess-tracker-3b98a.firebasestorage.app",
  messagingSenderId: "170556408162",
  appId:             "1:170556408162:web:21f198e1a07a2ddbc52c3b",
  measurementId:     "G-M5TVZW2G0W"
};

// ── Initialize App ───────────────────────────────────────
const app = initializeApp(firebaseConfig);

// ── App Check — script/bot দিয়ে সরাসরি Firestore API কল করে spam/abuse
//    (fake expenses, fake join-code brute-force, ইত্যাদি) ঠেকানোর জন্য।
//    কীভাবে চালু করবে:
//      ১. Firebase Console → Build → App Check → Apps → এই web app-এ
//         reCAPTCHA v3 রেজিস্টার করো (একটা site key পাবে)।
//      ২. নিচের RECAPTCHA_V3_SITE_KEY-তে সেই key বসাও।
//      ৩. Firebase Console → App Check → APIs ট্যাব → Cloud Firestore-এর
//         জন্য "Enforce" চালু করো (এটা না করলে App Check শুধু মনিটর করবে,
//         ব্লক করবে না — enforce করলেই আসল সুরক্ষা কার্যকর হবে)।
//    key বসানো না থাকলে (এখনো placeholder) App Check silently skip হয়ে
//    যাবে — অ্যাপ ভাঙবে না, শুধু এই সুরক্ষাটা কাজ করবে না।
const RECAPTCHA_V3_SITE_KEY = 'PASTE_YOUR_RECAPTCHA_V3_SITE_KEY_HERE';
if (RECAPTCHA_V3_SITE_KEY && !RECAPTCHA_V3_SITE_KEY.startsWith('PASTE_')) {
  try {
    // ✅ লোকাল ডেভেলপমেন্টে (localhost) App Check ভ্যালিডেট করতে পারবে না,
    // তাই debug token ব্যবহার করতে হয় — কনসোলে টোকেন প্রিন্ট হবে, সেটা
    // Firebase Console → App Check → Apps → Manage debug tokens এ যোগ করো।
    if (['localhost','127.0.0.1'].includes(location.hostname)) {
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(RECAPTCHA_V3_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (e) {
    console.warn('App Check init failed (non-fatal):', e.message);
  }
}

// ── Firestore — নতুন persistent cache API (deprecated warning নেই) ──
let db;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  });
} catch (e) {
  // Hot reload বা already initialized
  db = getFirestore(app);
}

// ── Auth ─────────────────────────────────────────────────
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// ── Storage ──────────────────────────────────────────────
const storage = getStorage(app);

export { app, db, auth, storage, googleProvider };
