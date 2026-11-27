// home.js — v11: fixed balance (user-specific), Promise.all slot summary, no window.__ globals

import { db } from '../../firebase.js';
import { toast, ld, uld, taka, takaF, pad, moName, t, tf, relTime, escapeHtml as _e } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { getCachedMonthMeals, getCachedMonthExpenses, getCachedMonthDeposits, getCachedMonthRentDeposits, getCachedNotices, getCachedPolls, getCacheTimestamp } from '../../mess-data-cache.js';
import { monthTotals, guestCount, splitGuestBySlot } from '../../meal-schema.js';
import { calcRent } from '../../rent-calc.js';
import {
  collection, getDocs, query, orderBy, limit, doc, getDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const TODAY = new Date();
let _ctx={}, _vy=TODAY.getFullYear(), _vm=TODAY.getMonth(), _members=[], _allMealsByUid={};

// ── ৩০-সেকেন্ডের "instant paint" স্ন্যাপশট ────────────────────────────────
// ডেটা read-নিয়ম (৫ মিনিট inactivity ইত্যাদি) এর সাথে এর কোনো সম্পর্ক নেই —
// এটা শুধু "প্রথম মুহূর্তে স্ক্রিনে কী দেখাবে" তার জন্য একটা UX layer।
// অ্যাপ বন্ধ করে আবার খুললে (বা reload করলে), যদি শেষ দেখা সংখ্যাগুলো
// ৩০ সেকেন্ডের কম পুরনো হয়, সেগুলো সাথে সাথে (কোনো loading spinner ছাড়াই)
// দেখানো হয়, আর ঠিক তার পাশাপাশি স্বাভাবিক নিয়মেই (mess-data-cache-এর
// ৫-মিনিট rule মেনে) আসল fresh read চলতে থাকে — fresh ডেটা এলে সংখ্যাগুলো
// নিঃশব্দে (কোনো flash/flicker ছাড়া) আপডেট হয়ে যায়। localStorage-এ রাখা
// হচ্ছে (module-variable না) যাতে পুরো পেজ reload-এর পরেও কাজ করে।
const HOME_SNAPSHOT_KEY = 'mm-home-snapshot';
let _myMealBal = 0; // ভাড়া কার্ডে "ভাড়াসহ মোট" বের করতে মিল-ব্যালেন্স লাগে
const HOME_SNAPSHOT_TTL_MS = 30_000;

function _saveHomeSnapshot(vals) {
  try {
    localStorage.setItem(HOME_SNAPSHOT_KEY, JSON.stringify({
      ts: Date.now(),
      messId: _ctx.messId,
      uid: _ctx.profile.uid,
      monthStr: `${_vy}-${pad(_vm+1)}`,
      ...vals,
    }));
  } catch {} // localStorage না থাকলে/ভরে গেলে চুপচাপ স্কিপ — এটা শুধু UX বোনাস, ব্যর্থ হলে সমস্যা নেই
}

function _readHomeSnapshot() {
  try {
    const raw = localStorage.getItem(HOME_SNAPSHOT_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw);
    if (snap.messId !== _ctx.messId) return null;
    if (snap.uid !== _ctx.profile.uid) return null; // একই ব্রাউজারে অন্য অ্যাকাউন্টের ডেটা যেন না দেখায়
    if (snap.monthStr !== `${_vy}-${pad(_vm+1)}`) return null; // শুধু চলতি মাসের জন্যই প্রযোজ্য
    if (Date.now() - snap.ts > HOME_SNAPSHOT_TTL_MS) return null;
    return snap;
  } catch { return null; }
}

// snapshot আর real-fetch — দুই জায়গা থেকেই একই ৪টা সংখ্যা বসাতে এই একটা
// ফাংশন ব্যবহার হয়, যাতে দুই জায়গার লজিক আলাদা হয়ে গিয়ে অসঙ্গতি না হয়
function _paintTotals(root, { totalMeals, rate, totalBazar, myBal }) {
  const _sv=(id,v)=>{ const el=root.querySelector('#'+id); if(el) el.textContent=v; };
  _sv('hc-meal',  String(totalMeals));
  _sv('hc-rate',  takaF(rate));
  _sv('hc-bazar', taka(totalBazar));
  _sv('hc-bal',   takaF(myBal));

  const balCard = root.querySelector('#hc-bal-card');
  const balNote = root.querySelector('#hc-bal-note');
  if (balCard) balCard.className = `sc ${myBal>=0?'sg':'sr'}`;
  if (balNote) balNote.textContent = myBal>=0
    ? `${taka(myBal)} ${t('home_receivable')}` : `${taka(Math.abs(myBal))} ${t('home_payable')}`;
}

export async function render(root, ctx) {
  _ctx = ctx;
  const slots  = ctx.messSettings?.slots || [t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const cutoff = ctx.messSettings?.cutoffHour ?? 10;
  const isPast = TODAY.getHours() >= cutoff;
  const SICO   = ['☀️','🌤','🌙','🍳','🍱','🌮'];

  root.innerHTML = `
<div>
  <div id="h-global-notice"></div>
  <div id="h-poll-card" style="margin-bottom:14px"></div>

  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="h-prev">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="h-lbl"></span>
    <button class="btn btn-ghost btn-sm" id="h-next">▶</button>
    <button class="btn btn-ghost btn-sm" id="h-today">${t('btn_today')}</button>
    <span style="margin-left:auto;font-size:10px;color:var(--ink4)" id="h-last-updated"></span>
    <button class="btn btn-ghost btn-sm" id="h-ref" title="${t('refresh_now')||'Refresh'}">🔄</button>
  </div>

  <!-- ✅ FIXED: 4th card shows MY balance, not mess-level balance -->
  <div class="gA" style="margin-bottom:14px">
    <div class="sc sg" data-go="report"><div class="sl">${t('home_total_meals')}</div><div class="sv" id="hc-meal">—</div><div class="ss">${t('home_this_month_mess')}</div></div>
    <div class="sc sa" data-go="report"><div class="sl">${t('home_meal_rate')}</div><div class="sv" id="hc-rate">—</div><div class="ss">${t('home_per_meal')}</div></div>
    <div class="sc sc-blue" data-go="bazar"><div class="sl">${t('home_total_bazar')}</div><div class="sv" id="hc-bazar">—</div><div class="ss">${t('home_this_month')}</div></div>
    <div class="sc" id="hc-bal-card" data-go="report" data-tab="mine">
      <div class="sl">${t('home_my_balance')}</div>
      <div class="sv" id="hc-bal">—</div>
      <div class="ss" id="hc-bal-note">${t('home_balance_note')}</div>
    </div>
  </div>

  <!-- 🏠 আমার ভাড়া (সংক্ষেপে) — সবসময় দেখাবে; কার্ডে ক্লিক করলে rent পেজ (খাতওয়ারি বিস্তারিত) খুলবে -->
  <div class="card" style="margin-bottom:14px;display:none" id="h-rent-section" data-go="rent">
    <div class="ch" id="h-rent-header">
      <h3 id="hr-title">🏠 ${t('home_my_rent')} — ${moName(_vm)} ${_vy}</h3>
      <span style="font-size:11px;font-weight:600;color:var(--g2)">${t('view_details')} →</span>
    </div>
    <div class="cb">
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
        <div class="sc sc-blue">
          <div class="sl">${t('home_my_rent')}</div>
          <div class="sv" id="hr-myrent">—</div>
        </div>
        <div class="sc sg">
          <div class="sl">${t('home_paid_short')}</div>
          <div class="sv" id="hr-mypaid">—</div>
        </div>
        <div class="sc sr" id="hr-due-card">
          <div class="sl">${t('home_rent_due_me')}</div>
          <div class="sv" id="hr-mydue">—</div>
          <div class="ss" id="hr-mydue-sub"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- 🧮 সর্বমোট: খাবারের ব্যালেন্স + ভাড়ার ব্যালেন্স = মোট +/− -->
  <div class="card" style="margin-bottom:14px;display:none" id="h-grand-section" data-go="report" data-tab="mine">
    <div class="ch"><h3>🧮 ${t('home_grand_title')}</h3></div>
    <div class="cb">
      <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px">
        <span>${t('home_grand_food')}</span><b style="font-family:var(--mono)" id="hg-food">—</b>
      </div>
      <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--line)">
        <span id="hg-rent-lbl">${t('home_grand_rent')}</span><b style="font-family:var(--mono)" id="hg-rent">—</b>
      </div>
      <div class="sc" id="hg-card" style="margin-top:10px">
        <div class="sl">${t('home_grand_total')}</div>
        <div class="sv" id="hg-total">—</div>
        <div class="ss" id="hg-note"></div>
      </div>
    </div>
  </div>

  <div class="card" style="margin-bottom:14px">
    <div class="ch">
      <h3>🍽 ${t('home_todays_meal')} — ${TODAY.getDate()} ${moName(TODAY.getMonth())}</h3>
      <span style="font-size:11px;font-weight:600;color:${isPast?'var(--r1)':'var(--g1)'}">
        ${isPast?t('home_closed'):tf('home_closes_at',{h:cutoff})}
      </span>
    </div>
    <div class="cb">
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px" id="h-slot-cards">
        ${slots.map((s,i)=>`
        <div style="background:var(--paper);border:1px solid var(--line);border-radius:12px;
          padding:10px 14px;text-align:center;min-width:85px;flex:1" id="hsc-card-${i}" data-go="meal">
          <div style="font-size:18px;margin-bottom:3px">${SICO[i]||'🍽'}</div>
          <div style="font-size:12px;font-weight:600;color:var(--ink)">${_e(s)}</div>
          <div style="font-size:26px;font-weight:700;color:var(--ink4);font-family:var(--mono)" id="hsc-${i}">—</div>
          <div style="font-size:10px;color:var(--ink4)" id="hsc-u-${i}">${t('unit_people')}</div>
        </div>`).join('')}
        <div style="background:var(--g7);border:1px solid var(--g5);border-radius:12px;
          padding:10px 14px;text-align:center;min-width:85px;flex:1" data-go="meal">
          <div style="font-size:18px;margin-bottom:3px">🍱</div>
          <div style="font-size:12px;font-weight:600;color:var(--g1)">${t('total_word')}</div>
          <div style="font-size:26px;font-weight:700;color:var(--g1);font-family:var(--mono)" id="hsc-total">—</div>
          <div style="font-size:10px;color:var(--ink4)">${t('unit_meal')}</div>
        </div>
      </div>

      <div style="border-top:1px solid var(--line);padding-top:12px">
        <p style="font-size:11px;font-weight:700;color:var(--ink3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">${t('home_member_wise')}</p>
        <div id="h-member-chips" style="display:flex;flex-wrap:wrap;gap:6px" data-go="meal">
          <p style="font-size:12px;color:var(--ink4)">${t('loading')}</p>
        </div>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="ch">
      <h3>📢 ${t('home_latest_notice')}</h3>
      <button class="btn btn-ghost btn-sm" id="h-notice-all">${t('view_all')}</button>
    </div>
    <div class="cb" id="h-notices" data-go="notice">${t('loading')}</div>
  </div>
</div>`;

  root.querySelector('#h-prev').addEventListener('click', ()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _load(root); });
  root.querySelector('#h-next').addEventListener('click', ()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _load(root); });
  root.querySelector('#h-today').addEventListener('click', ()=>{ _vy=TODAY.getFullYear();_vm=TODAY.getMonth(); _load(root); });
  root.querySelector('#h-ref').addEventListener('click', ()=> _load(root, true));
  root.querySelector('#h-notice-all').addEventListener('click', ()=>
    window.dispatchEvent(new CustomEvent('mm:navigate',{detail:{page:'notice'}}))
  );
  // হোমের যেকোনো কার্ডে ক্লিক করলে তার বিস্তারিত পেজ খুলবে (data-go = কোন পেজ, data-tab = রিপোর্টের কোন ট্যাব)
  if (!root._goBound) root.addEventListener('click', e=>{
    if (e.target.closest('button,a,input,select,textarea')) return;
    const go = e.target.closest('[data-go]');
    if (!go) return;
    if (go.dataset.tab) { try { sessionStorage.setItem('mm_report_tab', go.dataset.tab); } catch {} }
    window.dispatchEvent(new CustomEvent('mm:navigate',{detail:{page:go.dataset.go}}));
  });
  root._goBound = true;
  // Upgrade event from ad banner
  window.removeEventListener('mm:upgrade', _onUpgrade);
  _onUpgrade = ()=> {
    import('../../plan.js').then(m=>m.requestPayment(_ctx.messId, _ctx.profile));
  };
  window.addEventListener('mm:upgrade', _onUpgrade);

  await _load(root);
}

let _onUpgrade = null;

// ✅ boot-time prefetch — mess-shell.js এই ফাংশনটা messId জানার সাথে সাথেই
// (mess context load হওয়ার অপেক্ষা না করে) সমান্তরালে কল করে রাখে, যাতে
// Home পেজে আসার আগেই ডেটা আনা শুরু হয়ে যায় — auth→profile→mess-context→
// home-data এই ৪-ধাপের waterfall থেকে একটা ধাপ কমে যায়।
export async function preloadHomeData(messId, year, month) {
  // ✅ members আগে লাগবে, কারণ per-user-per-month meal cache-এ uid list পাঠাতে
  // হয় (আগে ছিল documentId-range query, members দরকার হতো না — কিন্তু তার
  // বদলে members × days = ~২০০+ read হতো। এখন members সংখ্যক read।)
  const members = await getCachedMembers(messId);
  const [allMealsByUid, expAll, depAll] = await Promise.all([
    getCachedMonthMeals(messId, year, month, members.map(m=>m.uid)),
    getCachedMonthExpenses(messId, year, month),
    getCachedMonthDeposits(messId, year, month),
  ]);
  // home.js শুধু approved লেনদেন গোনে — cache-এ সব status থাকে, এখানে ফিল্টার
  const expSnap = expAll.filter(e => e.status === 'approved');
  const depSnap = depAll.filter(d => d.status === 'approved');
  return { members, allMealsByUid, expSnap, depSnap };
}

async function _load(root, force=false) {
  root.querySelector('#h-lbl').textContent = `${moName(_vm)} ${_vy}`;

  const isCurrentMonth = _vy===TODAY.getFullYear() && _vm===TODAY.getMonth();

  // ✅ ৩০-সেকেন্ড instant-paint: fresh snapshot থাকলে সাথে সাথে সংখ্যাগুলো
  // দেখিয়ে দাও, blocking loading spinner লাগবে না — নিচে fresh fetch তো
  // হচ্ছেই, শেষে আসল সংখ্যা এসে এটাই নিঃশব্দে overwrite করে দেবে।
  const snap = (!force && isCurrentMonth) ? _readHomeSnapshot() : null;
  if (snap) _paintTotals(root, snap);
  else ld(t('dashboard_loading'));

  try {
    const monthStr = `${_vy}-${pad(_vm+1)}`;
    const uid      = _ctx.profile.uid;
    let members, allMealsByUid, expSnap, depSnap;
    if (!force && isCurrentMonth && _ctx.params?.homePreload) {
      const preloaded = await _ctx.params.homePreload.catch(()=>null);
      _ctx.params.homePreload = null; // একবারই ব্যবহার হবে
      if (preloaded) ({ members, allMealsByUid, expSnap, depSnap } = preloaded);
    }
    if (!members) {
      members = await getCachedMembers(_ctx.messId, { force });
      const [mealsRes, expAll, depAll] = await Promise.all([
        getCachedMonthMeals(_ctx.messId, _vy, _vm, members.map(m=>m.uid), { force }),
        getCachedMonthExpenses(_ctx.messId, _vy, _vm, { force }),
        getCachedMonthDeposits(_ctx.messId, _vy, _vm, { force }),
      ]);
      allMealsByUid = mealsRes;
      expSnap = expAll.filter(e => e.status === 'approved');
      depSnap = depAll.filter(d => d.status === 'approved');
    }

    _members = members;
    _allMealsByUid = allMealsByUid;

    // Mess-level totals — প্রতিটা member-এর মাসের doc-এ সব দিন যোগ করে বের হয়
    let totalMeals=0, myMeals=0;
    Object.entries(allMealsByUid).forEach(([mUid, monthDoc])=>{
      const { total } = monthTotals(monthDoc);
      totalMeals += total;
      if (mUid === uid) myMeals = total;
    });

    let totalBazar=0;
    expSnap.forEach(d=>{ if(d.date?.startsWith(monthStr)) totalBazar+=parseFloat(d.amount)||0; });

    // ✅ FIXED: My balance = my deposit - my meal cost
    let myDep=0, totalDep=0;
    depSnap.forEach(d=>{
      if (!d.date?.startsWith(monthStr)) return;
      totalDep += parseFloat(d.amount)||0;
      if (d.memberId===uid) myDep += parseFloat(d.amount)||0;
    });

    const rate    = totalMeals>0 ? totalBazar/totalMeals : 0;
    const myCost  = myMeals*rate;
    const myBal   = myDep-myCost;

    _myMealBal = myBal;
    _paintTotals(root, { totalMeals, rate, totalBazar, myBal });
    if (isCurrentMonth) _saveHomeSnapshot({ totalMeals, rate, totalBazar, myBal });

    // ✅ মূল সংখ্যা (রেট/মিল/বাজার/ব্যালেন্স) রেডি হলেই loading spinner সরে
    // যাবে — Notice/Poll/আজকের মিল সামারি এগুলো সেকেন্ডারি কনটেন্ট, এগুলোর
    // জন্য পুরো পেজ আটকে রাখার দরকার নেই, এরা নিজেদের জায়গায় আলাদাভাবে
    // (নিজস্ব "লোড হচ্ছে…" দেখিয়ে) ব্যাকগ্রাউন্ডে লোড হবে।
    _loadTodaySlotSummary(root);
    _loadNotices(root);
    _loadGlobalNotice(root);
    _loadActivePoll(root);
    _loadRentSummary(root);

    // "শেষ আপডেট: X আগে" — meals cache-এর timestamp representative হিসেবে
    // ব্যবহার করা হচ্ছে, যেহেতু এটাই সবচেয়ে বেশি read-খরচ করা ডেটা
    const lu = root.querySelector('#h-last-updated');
    if (lu) {
      const ts = getCacheTimestamp(`meals:${_ctx.messId}:${_vy}-${_vm}`);
      lu.textContent = ts ? `${t('last_updated')}: ${relTime(ts)}` : '';
    }
  } catch(err) { console.error(err); toast(t('home_load_failed'),'er'); }
  finally { uld(); }
}

async function _loadTodaySlotSummary(root) {
  const slots = _ctx.messSettings?.slots || [t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const SICO  = ['☀️','🌤','🌙','🍳','🍱'];
  const counts = new Array(Math.max(slots.length,1)).fill(0);
  let gTotal=0;

  // ✅ "আজকের মিল" যে মাসেই পড়ুক (viewed month যাই হোক না কেন), সেই মাসের
  // ডেটা ইতিমধ্যে _load() এ fetch করা থাকলে (সাধারণত চলতি মাস দেখলে হয়েই
  // থাকে) এখানে আর নতুন read লাগবে না — cache থেকেই আসবে। শুধু অন্য কোনো
  // মাস browse করার সময় TODAY আলাদা মাসে পড়লে (rare) একটা extra fetch হবে,
  // সেটাও shared mess-data-cache থেকে আসবে বলে সেশনে একবারের বেশি না।
  const isCurrentMonth = _vy===TODAY.getFullYear() && _vm===TODAY.getMonth();
  const todayMealsByUid = isCurrentMonth
    ? _allMealsByUid
    : await getCachedMonthMeals(_ctx.messId, TODAY.getFullYear(), TODAY.getMonth(), _members.map(m=>m.uid));

  const dk = pad(TODAY.getDate());
  const gcounts = new Array(counts.length).fill(0);   // প্রতি বেলায় কতজন গেস্ট
  const ICO = ['☀️','🌤','🌙','🍳','🍱'];
  const chips = _members.map(m=>{
    const name = m.name||m.email.split('@')[0];
    const day = todayMealsByUid[m.uid]?.days?.[dk];
    if (!day) return {name,icons:'',g:0,t:0};
    const s=day.slots||[];
    const gs=splitGuestBySlot(day.guestSlots, counts.length);
    const g=guestCount(day.guestSlots);
    s.forEach((on,i)=>{ if(on) counts[i]++; });
    // ✅ গেস্ট মিল এখন যে বেলায় আছে সেই বেলার সংখ্যার সাথেই যোগ হয়
    gs.forEach((n,i)=>{ if(i<counts.length){ counts[i]+=n; gcounts[i]+=n; } });
    gTotal+=g;
    const icons = counts.map((_,i)=>{
      const on=!!s[i], n=gs[i]||0;
      if(!on && !n) return '';
      return (ICO[i]||'🍽') + (n>0?`+${n}👤`:'');
    }).filter(Boolean).join(' ');
    return {name,icons,g,t:s.filter(Boolean).length+g};
  });

  const grand = counts.reduce((a,b)=>a+b,0);   // counts-এ গেস্ট আগেই যোগ হয়েছে
  slots.forEach((_,i)=>{
    const el   = root.querySelector(`#hsc-${i}`);
    const card = root.querySelector(`#hsc-card-${i}`);
    const ue   = root.querySelector(`#hsc-u-${i}`);
    if(el)  { el.textContent=counts[i]; el.style.color=counts[i]>0?'var(--g1)':'var(--ink4)'; }
    if(card){ card.style.background=counts[i]>0?'var(--g7)':'var(--paper)'; card.style.borderColor=counts[i]>0?'var(--g5)':'var(--line)'; }
    if(ue)  { ue.textContent = gcounts[i]>0 ? tf('home_incl_guest',{n:gcounts[i]}) : t('unit_people'); }
  });
  const tot=root.querySelector('#hsc-total'); if(tot) tot.textContent=isNaN(grand)?0:grand;

  const chipsEl=root.querySelector('#h-member-chips');
  if (chipsEl) chipsEl.innerHTML=chips.map(c=>`
<div style="display:flex;align-items:center;gap:6px;
  background:${c.t>0?'var(--g7)':'var(--paper)'};
  border:1px solid ${c.t>0?'var(--g5)':'var(--line)'};
  border-radius:20px;padding:4px 11px;font-size:12px">
  <span style="font-weight:600;color:${c.t>0?'var(--g1)':'var(--ink3)'}">${_e(c.name)}</span>
  <span>${c.icons||'—'}</span>
  <span style="font-weight:700;font-family:var(--mono);color:${c.t>0?'var(--g1)':'var(--ink4)'}">${c.t}</span>
</div>`).join('');
}

// 🏠 ভাড়ার খাতওয়ারি হিসাব + সর্বমোট — rent.js-এর সাথে হুবহু একই হিসাব-লজিক (calcRent),
// যাতে Home আর Rent পেজের সংখ্যা কখনো আলাদা না হয়।
async function _loadRentSummary(root) {
  const section = root.querySelector('#h-rent-section');
  const grand   = root.querySelector('#h-grand-section');
  if (!section) return;
  const ttl = root.querySelector('#hr-title');
  if (ttl) ttl.textContent = `🏠 ${t('home_my_rent')} — ${moName(_vm)} ${_vy}`;

  try {
    const key = `${_vy}_${pad(_vm+1)}`;
    const [rentSnap, rentDeps] = await Promise.all([
      getDoc(doc(db,'messes',_ctx.messId,'rent',key)),
      getCachedMonthRentDeposits(_ctx.messId, _vy, _vm),
    ]);
    const s = _ctx.messSettings;
    const data = rentSnap.exists() ? rentSnap.data() : {
      house: s.rentHouse||0, gas: s.rentGas||0, electric: s.rentElectric||0,
      water: s.rentWater||0, bua: s.rentBua||0,
    };

    const r = calcRent(data, _members, rentDeps, _ctx.profile.uid, _myMealBal);

    const _sv=(id,v)=>{ const el=root.querySelector('#'+id); if(el) el.textContent=v; };
    const sgn = v => Math.abs(v)<0.005 ? takaF(0) : (v>0 ? `+${takaF(v)}` : `−${takaF(-v)}`);

    // আমার ভাড়া / জমা / বাকি — খাতওয়ারি বিস্তারিত Rent পেজে (কার্ডে ক্লিক করলে খোলে)
    const due = r.myShare - r.myPaid;
    _sv('hr-myrent', taka(r.myShare));
    _sv('hr-mypaid', taka(r.myPaid));
    _sv('hr-mydue',  taka(Math.max(0, due)));
    _sv('hr-mydue-sub', due < -0.005 ? tf('report_extra_paid',{amt:taka(-due)}) : '');
    const dc = root.querySelector('#hr-due-card');
    if (dc) dc.className = `sc ${due>0.005?'sr':'sg'}`;

    // সর্বমোটের ভাড়া-লাইনে শুধু যে খাতগুলোতে টাকা আছে সেগুলোর নাম, যেমন "গ্যাস + পানি"
    const LABELS = { house:'lbl_house_rent', gas:'lbl_gas', electric:'lbl_electric', water:'lbl_water', bua:'lbl_bua_pay' };
    const lbl = k => t(LABELS[k]).replace(/^\S+\s+/,'').replace(/\s*\(৳\)/,'');
    const names = r.items.filter(i => i.total>0).map(i => lbl(i.key));
    const rl = root.querySelector('#hg-rent-lbl');
    if (rl) rl.textContent = names.length ? `🏠 ${names.join(' + ')}` : `🏠 ${t('home_grand_rent').replace(/^\S+\s+/,'')}`;

    // সর্বমোট = খাবারের ব্যালেন্স + ভাড়ার ব্যালেন্স (জমা − ভাগ)
    _sv('hg-food',  sgn(_myMealBal));
    _sv('hg-rent',  sgn(r.myRentBal));
    _sv('hg-total', sgn(r.combined));
    _sv('hg-note',  r.combined>=0
      ? `${taka(r.combined)} ${t('home_receivable')}` : `${taka(Math.abs(r.combined))} ${t('home_payable')}`);
    const gc = root.querySelector('#hg-card');
    if (gc) gc.className = `sc ${r.combined>=0?'sg':'sr'}`;
    const colorOf = v => v>=0 ? 'var(--g1)' : 'var(--r1)';
    const fe = root.querySelector('#hg-food'); if (fe) fe.style.color = colorOf(_myMealBal);
    const re = root.querySelector('#hg-rent'); if (re) re.style.color = colorOf(r.myRentBal);

    section.style.display = '';
    if (grand) grand.style.display = '';
  } catch(err) {
    console.error('rent summary load error:', err);
    section.style.display = 'none'; // ব্যর্থ হলে ভুল সংখ্যা না দেখিয়ে কার্ডটাই লুকানো নিরাপদ
    if (grand) grand.style.display = 'none';
  }
}

async function _loadNotices(root) {
  const el=root.querySelector('#h-notices'); if(!el) return;
  try {
    const all = await getCachedNotices(_ctx.messId);
    const top3 = all.slice(0,3);
    if(!top3.length){ el.innerHTML=`<p style="font-size:12px;color:var(--ink4)">${t('home_no_notice')}</p>`; return; }
    el.innerHTML=top3.map(n=>{
      return `<div style="padding:8px 0;border-bottom:.5px solid var(--line)">
<p style="font-size:13px;color:var(--ink);line-height:1.5">${_e(n.text||'')}</p>
<p style="font-size:10px;color:var(--ink4);margin-top:3px">— ${_e(n.addedByName||'—')}</p>
</div>`;
    }).join('');
  } catch { el.innerHTML=`<p style="color:var(--r1);font-size:12px">${t('home_load_failed')}</p>`; }
}

async function _loadGlobalNotice(root) {
  const el=root.querySelector('#h-global-notice'); if(!el) return;
  try {
    const snap=await getDocs(query(collection(db,'globalNotices'),orderBy('createdAt','desc'),limit(1)));
    if(snap.empty){ el.innerHTML=''; return; }
    const n=snap.docs[0].data();
    if(n.targetMessId&&n.targetMessId!=='all'&&n.targetMessId!==_ctx.messId){ el.innerHTML=''; return; }
    el.innerHTML=`
<div style="background:var(--b4);border:1px solid var(--b3);border-radius:12px;
  padding:12px 14px;margin-bottom:14px;display:flex;gap:10px;align-items:flex-start">
  <span style="font-size:20px;flex-shrink:0">📣</span>
  <div>
    <p style="font-size:11px;font-weight:700;color:var(--b0);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">${t('platform_notice')}</p>
    <p style="font-size:13px;color:var(--ink);line-height:1.5">${_e(n.text||'')}</p>
  </div>
</div>`;
  } catch { el.innerHTML=''; }
}

async function _loadActivePoll(root) {
  const el=root.querySelector('#h-poll-card'); if(!el) return;
  try {
    const all=await getCachedPolls(_ctx.messId);
    const now=new Date();
    const active=all.find(p=>{
      const exp=p.expiresAt?.toDate?p.expiresAt.toDate():new Date((p.expiresAt?.seconds||0)*1000);
      return exp>now;
    });
    if(!active){ el.innerHTML=''; return; }

    const uid=_ctx.profile.uid;
    const myVote=active.votes?.[uid];
    const totalVotes=Object.keys(active.votes||{}).length;

    el.innerHTML=`
<div style="background:var(--a4);border:1px solid var(--a3);border-radius:12px;padding:14px;margin-bottom:14px">
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
    <span style="font-size:18px">🗳️</span>
    <p style="font-size:13px;font-weight:700;color:var(--a0);flex:1">${_e(active.question)}</p>
    <button class="btn btn-ghost btn-sm" id="h-go-poll">${t('view_all')}</button>
  </div>
  <div style="display:flex;flex-wrap:wrap;gap:6px" id="h-poll-opts">
    ${(active.options||[]).map((opt,i)=>{
      const count=Object.values(active.votes||{}).filter(v=>v===i).length;
      const voted=myVote===i;
      return `<button
        class="h-poll-vote-btn"
        data-poll-id="${active.id}" data-opt="${i}"
        ${myVote!==undefined?'disabled':''}
        style="padding:6px 14px;border-radius:20px;font-size:12px;font-weight:600;
          background:${voted?'var(--a2)':myVote!==undefined?'var(--paper)':'var(--a3)'};
          color:${voted?'#fff':'var(--a0)'};
          border:1.5px solid ${voted?'var(--a1)':'var(--a3)'};cursor:${myVote!==undefined?'default':'pointer'};
          opacity:${myVote!==undefined&&!voted?.7:1}">
        ${voted?'✓ ':''} ${_e(opt)} ${myVote!==undefined?`(${count})`:''}</button>`;
    }).join('')}
  </div>
  <p style="font-size:10px;color:var(--a0);margin-top:8px">${tf('home_votes_count',{n:totalVotes})}</p>
</div>`;

    // ✅ FIXED: addEventListener, no window.__ global
    root.querySelector('#h-go-poll')?.addEventListener('click', ()=>
      window.dispatchEvent(new CustomEvent('mm:navigate',{detail:{page:'poll'}}))
    );
    el.querySelectorAll('.h-poll-vote-btn').forEach(btn=>{
      btn.addEventListener('click', async ()=>{
        if (myVote!==undefined) return;
        const {updateDoc, doc:fDoc} = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
        try {
          await updateDoc(fDoc(db,'messes',_ctx.messId,'polls',active.id),{[`votes.${uid}`]:parseInt(btn.dataset.opt)});
          toast(t('home_vote_success'),'ok');
          await _loadActivePoll(root);
        } catch(e) { toast(t('error_prefix')+e.message,'er'); }
      });
    });

  } catch { el.innerHTML=''; }
}

