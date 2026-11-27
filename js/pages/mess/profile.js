// My Meal BD — profile.js (no storage needed)

import { db, storage } from '../../firebase.js';
import { toast, taka, pad, moName, ini, avColor, LANG, setLang, escapeHtml as _e, t, tf } from '../../utils.js';
import { isPaid, isPlanExpired, requestPayment, getPlanDueInfo } from '../../plan.js';
import { compressImage } from '../../compress.js';
import { invalidateMembersCache } from '../../members-cache.js';
import { getCachedMonthDeposits } from '../../mess-data-cache.js';
import { getMemberMonthMeals, monthTotals } from '../../meal-schema.js';
import {
  doc, updateDoc, collection, getDocs, query, where, writeBatch, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
  ref, uploadBytes, getDownloadURL
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';

const TODAY = new Date();
let _ctx = {};

export async function render(root, ctx) {
  _ctx = ctx;
  const { profile } = ctx;
  const paid    = isPaid(ctx.messData);
  const expired = isPlanExpired(ctx.messData);
  const dueInfo = expired ? await getPlanDueInfo(ctx.messData) : { isExpired:false, monthsOverdue:0, dueAmount:0 };

  root.innerHTML = `
<div>
  <h2 style="font-size:17px;font-weight:700;color:var(--ink);margin-bottom:14px">${t('profile_295')}</h2>

  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:13px">

    <!-- Avatar — এখন সরাসরি ছবি upload করা যাবে -->
    <div class="card">
      <div class="ch"><h3>${t('profile_296')}</h3></div>
      <div class="cb" style="display:flex;flex-direction:column;align-items:center;gap:10px">
        <div id="prof-av-preview" style="width:80px;height:80px;border-radius:50%;border:3px solid var(--g4);
          overflow:hidden;display:flex;align-items:center;justify-content:center;
          font-size:28px;font-weight:700;background:var(--g7);color:var(--g1)">
          ${profile.avatar
            ? `<img src="${_e(profile.avatar)}" style="width:100%;height:100%;object-fit:cover" alt=""/>`
            : `<span>${ini(profile.name||profile.email)}</span>`}
        </div>
        <input type="file" id="prof-av-input" accept="image/*" style="display:none"/>
        <button class="btn btn-ghost btn-sm" id="prof-av-btn">${t('profile_297')}</button>
        <p style="font-size:11px;color:var(--ink4);text-align:center">${t('profile_298')}</p>
        <div id="prof-av-msg" style="font-size:12px"></div>
      </div>
    </div>

    <!-- Info -->
    <div class="card">
      <div class="ch"><h3>${t('profile_299')}</h3></div>
      <div class="cb">
        <div class="field">
          <label class="lbl">${t('profile_300')}</label>
          <input class="inp inp-sm" id="prof-name" value="${_e(profile.name||'')}" placeholder="${t('profile_301')}"/>
        </div>
        <div class="field">
          <label class="lbl">${t('profile_302')}</label>
          <input class="inp inp-sm" value="${_e(profile.email||'')}" disabled style="opacity:.6"/>
        </div>
        <div class="field">
          <label class="lbl">${t('profile_303')}</label>
          <select class="inp inp-sm" id="prof-lang">
            <option value="bn" ${LANG==='bn'?'selected':''}>${t('login_112')}</option>
            <option value="en" ${LANG==='en'?'selected':''}>English</option>
          </select>
        </div>
        <button class="btn btn-p btn-sm" id="prof-save-btn">${t('profile_304')}</button>
        <div id="prof-msg" style="font-size:12px;margin-top:6px"></div>
      </div>
    </div>

    <!-- Plan -->
    <div class="card" style="border-color:${paid?'var(--g4)':expired?'#dc2626':'var(--a2)'}">
      <div class="ch">
        <h3>${paid?'⭐ Pro Plan':expired?t('profile_283'):'🆓 Free Plan'}</h3>
        ${paid
          ? `<span class="badge b-green">${t('profile_284')}</span>`
          : expired
          ? `<span class="badge" style="background:#fee2e2;color:#dc2626">${t('profile_285')}</span>`
          : `<span class="badge b-amber">${t('profile_286')}</span>`}
      </div>
      <div class="cb">
        ${paid
          ? `<p style="font-size:12px;color:var(--ink3)">${tf('profile_287',{0:(_expiry(ctx.messData?.planExpiry))})}</p>`
          : expired
          ? `<p style="font-size:12px;color:var(--ink);margin-bottom:6px;line-height:1.6">
              ${t('profile_288')} <strong>${tf('profile_289',{0:(dueInfo.monthsOverdue)})}</strong> ${t('profile_290')}
            </p>
            <p style="font-size:13px;color:#dc2626;font-weight:700;margin-bottom:12px">
              ${tf('profile_291',{0:(dueInfo.dueAmount)})}
            </p>
            <button class="btn btn-p btn-sm" id="upgrade-btn">${t('profile_292')}</button>`
          : `<p style="font-size:12px;color:var(--ink3);margin-bottom:12px;line-height:1.6">
              ${t('profile_293')}
            </p>
            <button class="btn btn-p btn-sm" id="upgrade-btn">${t('profile_294')}</button>`}
      </div>
    </div>

    <!-- Monthly summary -->
    <div class="card">
      <div class="ch">
        <h3>${t('profile_305')}</h3>
        <span style="font-size:11px;color:var(--ink3)">${moName(TODAY.getMonth())} ${TODAY.getFullYear()}</span>
      </div>
      <div class="cb" id="prof-summary">${t('auth_10')}</div>
    </div>

    <!-- Leave mess -->
    <div class="card" style="border-color:var(--r3)">
      <div class="ch"><h3 style="color:var(--r1)">${t('profile_306')}</h3></div>
      <div class="cb">
        <p style="font-size:12px;color:var(--ink3);margin-bottom:12px;line-height:1.6">
          ${t('profile_307')}
        </p>
        <button class="btn btn-danger btn-sm" id="prof-leave-btn">${t('profile_308')}</button>
      </div>
    </div>

    <div style="text-align:center;margin-top:16px">
      <button id="prof-manual-btn" style="background:none;border:none;color:var(--ink3);
        font-size:11px;text-decoration:underline;cursor:pointer;font-family:inherit">${t('login_113')}</button>
      <span style="color:var(--ink4);font-size:11px"> · </span>
      <button id="prof-privacy-btn" style="background:none;border:none;color:var(--ink3);
        font-size:11px;text-decoration:underline;cursor:pointer;font-family:inherit">${t('legal_37')}</button>
      <span style="color:var(--ink4);font-size:11px"> · </span>
      <button id="prof-terms-btn" style="background:none;border:none;color:var(--ink3);
        font-size:11px;text-decoration:underline;cursor:pointer;font-family:inherit">${t('legal_38')}</button>
    </div>
  </div>
</div>`;

  root.querySelector('#prof-save-btn').addEventListener('click', () => _save(root));
  root.querySelector('#prof-leave-btn').addEventListener('click', () => _leave());
  root.querySelector('#prof-manual-btn').addEventListener('click', () => {
    location.hash = '#manual';
    window.dispatchEvent(new Event('hashchange'));
  });
  root.querySelector('#prof-privacy-btn').addEventListener('click', () => {
    location.hash = '#privacy';
    window.dispatchEvent(new Event('hashchange'));
  });
  root.querySelector('#prof-terms-btn').addEventListener('click', () => {
    location.hash = '#terms';
    window.dispatchEvent(new Event('hashchange'));
  });
  root.querySelector('#prof-av-btn')?.addEventListener('click', () => root.querySelector('#prof-av-input')?.click());
  root.querySelector('#prof-av-input')?.addEventListener('change', e => _uploadPhoto(root, e.target.files?.[0]));
  root.querySelector('#upgrade-btn')?.addEventListener('click', () =>
    requestPayment(ctx.messId, ctx.profile, ctx.messData)
  );

  await _loadSummary(root);
}

async function _uploadPhoto(root, file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast(t('profile_309'),'er'); return; }

  const msg = root.querySelector('#prof-av-msg');
  const btn = root.querySelector('#prof-av-btn');
  if (msg) { msg.textContent = t('profile_310'); msg.style.color='var(--ink3)'; }
  if (btn) btn.disabled = true;

  try {
    const blob = await compressImage(file, 200, 400);
    const fileRef = ref(storage, `avatars/${_ctx.profile.uid}/avatar.jpg`);
    await uploadBytes(fileRef, blob, { contentType:'image/jpeg' });
    const url = await getDownloadURL(fileRef);

    await Promise.all([
      updateDoc(doc(db,'users',_ctx.profile.uid), { avatar: url }),
      updateDoc(doc(db,'messes',_ctx.messId,'members',_ctx.profile.uid), { avatar: url }),
    ]);

    _ctx.profile.avatar = url;
    invalidateMembersCache();
    const preview = root.querySelector('#prof-av-preview');
    if (preview) preview.innerHTML = `<img src="${_e(url)}" style="width:100%;height:100%;object-fit:cover" alt=""/>`;
    // sidebar avatar update
    const sbAv = document.querySelector('.sb-av');
    if (sbAv) sbAv.innerHTML = `<img src="${_e(url)}" alt=""/>`;

    if (msg) { msg.textContent = t('profile_311'); msg.style.color='var(--g1)'; }
    toast(t('profile_312'), 'ok');
  } catch(err) {
    if (msg) { msg.textContent = ''+t('calendar_196')+' '+err.message; msg.style.color='var(--r2)'; }
    toast(''+t('profile_313')+' '+err.message, 'er');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function _save(root) {
  const name = root.querySelector('#prof-name')?.value.trim();
  const lang = root.querySelector('#prof-lang')?.value || 'bn';
  if (!name) { toast(t('profile_314'), 'er'); return; }

  const btn = root.querySelector('#prof-save-btn');
  if (btn) { btn.disabled=true; btn.textContent=t('profile_315'); }

  try {
    await Promise.all([
      updateDoc(doc(db,'users',_ctx.profile.uid), { name }),
      updateDoc(doc(db,'messes',_ctx.messId,'members',_ctx.profile.uid), { name }),
    ]);
    _ctx.profile.name = name;
    invalidateMembersCache();
    setLang(lang);
    const msg = root.querySelector('#prof-msg');
    if (msg) { msg.textContent=t('profile_316'); msg.style.color='var(--g1)'; }
    toast(t('profile_317'), 'ok');
    // sidebar name update
    const sbName = document.getElementById('sb-mess-name');
    if (sbName && _ctx.messData?.name) sbName.textContent = _ctx.messData.name;
  } catch(err) {
    toast(''+t('calendar_196')+' '+err.message, 'er');
  } finally {
    if (btn) { btn.disabled=false; btn.textContent=t('profile_304'); }
  }
}

async function _loadSummary(root) {
  const el = root.querySelector('#prof-summary');
  if (!el) return;
  const monthStr    = `${TODAY.getFullYear()}-${pad(TODAY.getMonth()+1)}`;

  try {
    // ✅ শুধু নিজের একটা মাসের doc — ১ read (আগে ছিল পুরো মেসের সবার এই
    // মাসের সব doc টেনে client-side এ নিজেরটুকু ফিল্টার করা — member সংখ্যক
    // read, তার জন্যই প্রোফাইল পেজ ধীর হতো)
    const myMonth = await getMemberMonthMeals(_ctx.messId, TODAY.getFullYear(), TODAY.getMonth(), _ctx.profile.uid);
    const { total: myMeals } = monthTotals(myMonth);

    // ✅ আলাদা read না করে — Home/Report পেজ ইতিমধ্যেই পুরো মাসের সব
    // সদস্যের ডিপোজিট cache-এ এনে রেখেছে (getCachedMonthDeposits), এখান
    // থেকে নিজের অংশটুকু ফিল্টার করলেই হয়ে যায়, নতুন read লাগে না
    const depAll = await getCachedMonthDeposits(_ctx.messId, TODAY.getFullYear(), TODAY.getMonth());
    let myDeposit = 0;
    depAll.forEach(d => {
      if (d.memberId === _ctx.profile.uid && d.status === 'approved' && d.date?.startsWith(monthStr))
        myDeposit += parseFloat(d.amount)||0;
    });

    el.innerHTML = `
<div class="g2" style="gap:8px">
  <div class="sc sg">
    <div class="sl">${t('profile_318')}</div>
    <div class="sv" style="font-size:20px">${myMeals}</div>
    <div class="ss">${t('profile_319')}</div>
  </div>
  <div class="sc sc-blue">
    <div class="sl">${t('profile_320')}</div>
    <div class="sv" style="font-size:20px">${taka(myDeposit)}</div>
    <div class="ss">${t('profile_319')}</div>
  </div>
</div>`;
  } catch(err) {
    el.innerHTML = `<p style="font-size:12px;color:var(--r1)">${t('profile_321')}</p>`;
  }
}

async function _leave() {
  // ✅ Loophole-প্রতিরোধ: কেউ যদি এই মেসের একমাত্র mess-admin হয়, তাকে
  // ছাড়তে দেওয়া হবে না — নাহলে trial/plan শেষ হওয়া মেস ছেড়ে সাথে সাথে
  // নতুন মেস বানিয়ে ফ্রেশ ফ্রি ট্রায়াল নেওয়া সম্ভব হতো, আর পুরনো মেসের
  // বাকি সদস্যরা কোনো অ্যাডমিন ছাড়াই আটকে যেত।
  if (_ctx.myMessRole === 'mess-admin') {
    try {
      const membersSnap = await getDocs(collection(db,'messes',_ctx.messId,'members'));
      const otherAdmins = membersSnap.docs.filter(d =>
        d.id !== _ctx.profile.uid && d.data().role === 'mess-admin');
      if (otherAdmins.length === 0) {
        toast(t('profile_322'), 'er');
        return;
      }
    } catch(err) {
      toast(''+t('profile_323')+' '+err.message, 'er');
      return;
    }
  }
  if (!window.confirm(t('profile_324'))) return;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db,'messes',_ctx.messId,'members',_ctx.profile.uid));
    batch.update(doc(db,'users',_ctx.profile.uid), { currentMessId:null, status:'pending' });
    await batch.commit();
    toast(t('profile_325'), 'ok');
    setTimeout(() => location.reload(), 800);
  } catch(err) {
    toast(''+t('calendar_196')+' '+err.message, 'er');
  }
}

function _expiry(ts) {
  if (!ts) return '—';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  return `${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}`;
}

