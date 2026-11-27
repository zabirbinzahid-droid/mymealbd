// meal.js — v13: per-user-per-month schema — ১ read/১ write দিয়ে পুরো মাসের
// meal-data লোড/সেভ হয় (আগে ছিল per-day doc, মাসে ৩০+ read/write)।

import { toast, ld, uld, pad, dim, moName, t, tf, escapeHtml as _e } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { invalidateMessDataCache } from '../../mess-data-cache.js';
import {
  getMemberMonthMeals, getAllMembersMonthMeals,
  saveOwnMealDays, saveMealDaysAsAdmin, guestCount, splitGuestBySlot,
} from '../../meal-schema.js';

const TODAY = new Date();
let _ctx={}, _vy=TODAY.getFullYear(), _vm=TODAY.getMonth(), _members=[];

// একজনের একটা মাসের ডেটা এই সেশনে ইতিমধ্যে আনা হয়ে থাকলে আবার read না করার
// জন্য হালকা module-level cache — শুধু এই পেজের ভেতরে date/uid পাল্টানোতে
// (একই মাসের মধ্যে) কাজে লাগে। মাস পাল্টালে বা নতুন uid সিলেক্ট করলে fresh read।
let _monthCache = { key: null, byUid: {}, all: null };
function _monthCacheKey(y, m) { return `${y}-${m}`; }
function _resetMonthCache() {
  _monthCache = { key: null, byUid: {}, all: null };
  Object.keys(_monthFetchInFlight).forEach(k=>delete _monthFetchInFlight[k]);
  _allFetchInFlight = null;
}
function _ensureMonthCacheFor(y, m) {
  const key = _monthCacheKey(y, m);
  if (_monthCache.key !== key) _monthCache = { key, byUid: {}, all: null };
}

// একজন member-এর মাসের ডেটা — ক্যাশে থাকলে read করবে না। _load() এ
// _openMulti/_loadTable/_loadGuestCount সমান্তরালে (Promise.all) চলে, তাই
// একই uid-এর জন্য একই সাথে ২বার fetch শুরু হয়ে যাওয়া ঠেকাতে in-flight
// promise-ও cache করা হচ্ছে (নাহলে double-read হয়ে যেত)।
const _monthFetchInFlight = {}; // uid -> Promise
async function _getMemberMonth(y, m, uid, force=false) {
  _ensureMonthCacheFor(y, m);
  if (!force && _monthCache.byUid[uid]) return _monthCache.byUid[uid];
  if (!force && _monthFetchInFlight[uid]) return _monthFetchInFlight[uid];
  const p = getMemberMonthMeals(_ctx.messId, y, m, uid).then(data=>{
    _monthCache.byUid[uid] = data;
    delete _monthFetchInFlight[uid];
    return data;
  });
  _monthFetchInFlight[uid] = p;
  return p;
}

// সব member-এর মাসের ডেটা একসাথে — "সবার তালিকা দেখুন" চাপলে একবারই read হবে,
// তারপর একই মাসের মধ্যে date পাল্টালেও আর নতুন read লাগবে না
let _allFetchInFlight = null;
async function _getAllMembersMonth(y, m, force=false) {
  _ensureMonthCacheFor(y, m);
  if (!force && _monthCache.all) return _monthCache.all;
  if (!force && _allFetchInFlight) return _allFetchInFlight;
  const uids = _members.map(mb=>mb.uid);
  _allFetchInFlight = getAllMembersMonthMeals(_ctx.messId, y, m, uids).then(data=>{
    _monthCache.all = data;
    Object.entries(data).forEach(([uid,d])=>{ _monthCache.byUid[uid] = d; });
    _allFetchInFlight = null;
    return data;
  });
  return _allFetchInFlight;
}

// ✅ Central rule: কে কোন দিনের মিল edit করতে পারবে
// - Admin/Co-admin: যেকোনো দিন, যেকোনো সময়
// - সাধারণ member: শুধু আজকের দিন, এবং cutoff সময়ের আগে
//   (গতদিনের বা cutoff পার হওয়া আজকের মিল member edit করতে পারবে না)
function _canEditDate(dateObj) {
  const isPrivileged = ['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);
  if (isPrivileged) return true;

  const cutoff  = _ctx.messSettings?.cutoffHour ?? 10;
  const today0  = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate());
  const target0 = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());

  if (target0 < today0) return false;             // অতীতের দিন — সবসময় lock
  if (target0 > today0) return true;               // ভবিষ্যতের দিন — খোলা
  return TODAY.getHours() < cutoff;                 // আজকের দিন — cutoff এর আগে পর্যন্ত খোলা
}

export async function render(root, ctx) {
  _ctx = ctx;
  const slots  = ctx.messSettings?.slots || [t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const SICO = ['☀️','🌤','🌙','🍳','🍱','🌮'];

  root.innerHTML = `
<div>
  <!-- Month nav for table -->
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="mp">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="m-lbl"></span>
    <button class="btn btn-ghost btn-sm" id="mn">▶</button>
    <button class="btn btn-ghost btn-sm" id="mt">${t('btn_today')}</button>
  </div>

  <!-- মিল দিন — এখন সরাসরি পেজেই, আলাদা popup লাগবে না -->
  <div class="card" style="margin-bottom:14px" id="md-mo">
    <div class="ch"><h3>${t('meal_day_title')}</h3></div>
    <div class="cb" style="padding:14px">
      ${ctx.myMessRole !== 'member' ? `
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px;
        padding-bottom:14px;border-bottom:1px solid var(--line)">
        <label class="lbl" style="margin:0">${t('meal_other_member_label')}</label>
        <select class="inp inp-sm" id="m-sel" style="max-width:180px"></select>
      </div>` : ''}
      <div id="md-content"></div>
      <div id="md-slot-area" style="margin-top:10px"></div>
      <div style="display:flex;gap:8px;margin-top:14px">
        <button class="btn btn-p" id="md-apply">${t('meal_apply_btn')}</button>
      </div>
    </div>
  </div>

  <!-- Day detail table -->
  <div class="card">
    <div class="ch">
      <h3>${t('meal_day_detail_title')}</h3>
      <input type="date" id="m-date" class="inp inp-sm" style="width:auto"/>
    </div>
    <div class="cb" style="overflow-x:auto" id="m-table">${t('loading')}</div>
  </div>
</div>`;

  root.querySelector('#mp')?.addEventListener('click', ()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _resetMonthCache(); _load(root); });
  root.querySelector('#mn')?.addEventListener('click', ()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _resetMonthCache(); _load(root); });
  root.querySelector('#mt')?.addEventListener('click', ()=>{ _vy=TODAY.getFullYear();_vm=TODAY.getMonth(); _resetMonthCache(); _load(root); });
  root.querySelector('#md-apply')?.addEventListener('click', ()=> _applyMulti(root));
  root.querySelector('#m-sel')?.addEventListener('change', ()=> _openMulti(root));

  const dp = root.querySelector('#m-date');
  if (dp) dp.value = `${TODAY.getFullYear()}-${pad(TODAY.getMonth()+1)}-${pad(TODAY.getDate())}`;
  root.querySelector('#m-date')?.addEventListener('change', e=> _loadTable(root, e.target.value, false));

  root.querySelector('#m-lbl').textContent = `${moName(_vm)} ${_vy}`;
  await _load(root);
}

async function _load(root) {
  root.querySelector('#m-lbl').textContent = `${moName(_vm)} ${_vy}`;
  ld(t('meal_loading_members'));
  try {
    const dp = root.querySelector('#m-date');

    // ✅ ফিক্স: আগে _members লোড হওয়ার জন্য আলাদাভাবে অপেক্ষা করে, তারপর
    // বাকি fetch শুরু হতো (২-ধাপের waterfall)। কিন্তু ওইগুলো আসলে
    // _members-এর উপর নির্ভর করে না (#m-sel খালি থাকলে এমনিতেই নিজের
    // uid ব্যবহার করে) — তাই এখন সবগুলো একসাথে সমান্তরালে চলবে।
    const [members] = await Promise.all([
      getCachedMembers(_ctx.messId),
      _openMulti(root),
      dp ? _loadTable(root, dp.value) : Promise.resolve(),
    ]);
    _members = members;

    // ✅ _loadTable প্রথমবার _members রেডি হওয়ার আগেই render হতে পারে
    // (parallel fetch এর কারণে) — তাই "সবার তালিকা দেখুন" বাটনটা মিস হয়ে
    // থাকলে এখানে বসিয়ে দেওয়া হচ্ছে, নতুন করে fetch না করেই।
    if (!_tableShowAll && _members.length>1 && !root.querySelector('#m-show-all')) {
      const tableWrap = root.querySelector('#m-table');
      if (tableWrap && !tableWrap.querySelector('#m-show-all')) {
        const btnHtml = `<button class="btn btn-ghost btn-sm" id="m-show-all" style="margin-top:10px">${tf('meal_view_all_members',{n:_members.length})}</button>`;
        tableWrap.insertAdjacentHTML('beforeend', btnHtml);
        const dp = root.querySelector('#m-date');
        root.querySelector('#m-show-all')?.addEventListener('click', () => _loadTable(root, dp?.value, true));
      }
    }

    const sel = root.querySelector('#m-sel');
    if (sel) {
      sel.innerHTML = _members.map(m=>
        `<option value="${m.uid}">${_e(m.name||m.email)}${m.uid===_ctx.profile.uid?t('me_suffix'):''}</option>`
      ).join('');
      sel.value = _ctx.profile.uid;
    }
  } finally { uld(); }
}

let _tableShowAll = false;

async function _loadTable(root, dateStr, showAll=_tableShowAll) {
  const wrap = root.querySelector('#m-table');
  if (!wrap) return;
  if (showAll && !_members.length) return; // সবার তালিকা দেখাতে হলে অবশ্যই member list লাগবে
  _tableShowAll = showAll;
  const [y,m,d] = dateStr.split('-').map(Number);
  const slots = _ctx.messSettings?.slots || [t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const SICO  = ['☀️','🌤','🌙','🍳','🍱'];
  const dateObj = new Date(y, m-1, d);
  const editable = _canEditDate(dateObj);

  // ✅ পুরো মাসের doc-ই ১ read (per-user-per-month) — "সবার তালিকা দেখুন"
  // চাপলে member-সংখ্যক read, কিন্তু একই মাসের মধ্যে date পাল্টালে সেটাও
  // module-cache থেকে আসে, নতুন read লাগে না।
  // (own-only ভিউ এর জন্য _members লাগে না — _ctx.profile থেকেই নাম/uid
  // পাওয়া যায়, তাই এটা members fetch এর জন্য অপেক্ষা করে না)
  const myUid = _ctx.profile.uid;
  const rowMembers = showAll ? _members : [{ uid:myUid, name:_ctx.profile.name, email:_ctx.profile.email }];
  const dk = pad(d);

  let mealMap = {};
  if (showAll) {
    const allData = await _getAllMembersMonth(y, m-1);
    _members.forEach(mb=>{ mealMap[mb.uid] = allData[mb.uid]?.days?.[dk] || {}; });
  } else {
    const own = await _getMemberMonth(y, m-1, myUid);
    mealMap[myUid] = own?.days?.[dk] || {};
  }

  wrap.innerHTML = `
  ${!editable ? `
  <div style="background:var(--paper);border:1px solid var(--line2);border-radius:8px;
    padding:8px 12px;margin-bottom:10px;font-size:11px;color:var(--ink3);display:flex;align-items:center;gap:6px">
    ${t('meal_view_only_note')}
  </div>` : ''}
  <table class="dt">
<thead><tr>
  <th class="tl">${t('table_member')}</th>
  ${slots.map((s,i)=>`<th>${SICO[i]||''} ${_e(s)}</th>`).join('')}
  <th>${t('total_word')}</th>
</tr></thead><tbody>
${rowMembers.map(mb=>{
  const md=mealMap[mb.uid]||{};
  const s=md.slots||[];
  const g=guestCount(md.guestSlots);
  const gs=splitGuestBySlot(md.guestSlots, slots.length);
  const t2=s.filter(Boolean).length+g;
  return `<tr>
  <td class="tl" style="font-weight:600">${_e(mb.name||mb.email)}${mb.uid===myUid?t('me_suffix'):''}</td>
  ${slots.map((_,i)=>`<td><div class="mdot ${s[i]?'don':'doff'}">${s[i]?'✓':''}</div>${gs[i]>0?`<div style="font-size:10px;font-weight:700;color:var(--b0);margin-top:2px">+${gs[i]}👤</div>`:''}</td>`).join('')}
  <td style="font-weight:700">${t2||'—'}</td>
</tr>`;
}).join('')}
</tbody></table>
${!showAll && _members.length>1 ? `
<button class="btn btn-ghost btn-sm" id="m-show-all" style="margin-top:10px">${tf('meal_view_all_members',{n:_members.length})}</button>
` : ''}`;

  root.querySelector('#m-show-all')?.addEventListener('click', () => _loadTable(root, dateStr, true));
}

// ── Meal entry — per-day independent slot selection ────
// ── Meal entry — রেঞ্জ-সিলেক্ট করে একাধিক দিনে একই বেলা+গেস্ট apply করা ──
// (আগে "individual" মোড আলাদা ছিল, প্রতিটা দিন আলাদাভাবে এডিট করার জন্য —
// সেটা সরিয়ে দেওয়া হয়েছে, এখন এই রেঞ্জ-সিলেক্ট-ই একমাত্র উপায়)
let _msOriginal = {};   // day -> slots[bool...]  (server-এ যা আছে)
let _msGuestOriginal = {}; // day -> guestSlots[number...] (server-এ যা আছে, প্রতি বেলায়)
let _msState    = {};   // day -> slots[bool...]  (এই সেশনে preview, শুধু touched দিনের জন্য)
let _msGuestState = {}; // day -> guestSlots[number...] (এই সেশনে preview)
let _msTouched  = new Set();

let _msSelectedDays = new Set();     // রেঞ্জ-সিলেক্ট করা দিনগুলো
let _msRangeAnchor  = null;          // ১ম ক্লিকের দিন — ২য় ক্লিকে রেঞ্জ সম্পূর্ণ হয়
let _msBulkSlots    = [];            // সিলেক্ট করা দিনগুলোতে যে বেলা apply হবে
let _msBulkGuest    = [];            // সিলেক্ট করা দিনগুলোতে প্রতি বেলায় যত গেস্ট apply হবে

// admin যখন এই editor খুলে অন্য member-এর মাসের ডেটা fetch করে, তখনকার সময় —
// _applyMulti() এ conflict-guard এর জন্য লাগবে (নিচে দেখুন)
let _msLoadedAt = 0;

async function _openMulti(root) {
  const slots     = _ctx.messSettings?.slots||[t('home_default_morning'),t('home_default_noon'),t('home_default_night')];
  const days      = dim(_vy,_vm);
  const todayD    = TODAY.getDate();
  const isThisMonth = _vy===TODAY.getFullYear() && _vm===TODAY.getMonth();
  const uid       = root.querySelector('#m-sel')?.value || _ctx.profile.uid;

  root.querySelector('#md-content').innerHTML = `
    <div style="padding:30px;text-align:center;color:var(--ink3)">
      <div style="font-size:24px;margin-bottom:8px">⏳</div>
      ${t('meal_loading_data')}
    </div>`;
  root.querySelector('#md-slot-area').innerHTML = '';

  // Reset session state every time the editor (re)opens
  _msOriginal = {};
  _msGuestOriginal = {};
  _msState    = {};
  _msGuestState = {};
  _msTouched  = new Set();
  _msSelectedDays = new Set();
  _msRangeAnchor  = null;
  _msBulkSlots    = new Array(slots.length).fill(false);
  _msBulkGuest    = new Array(slots.length).fill(0);

  // ✅ ১টা read — পুরো মাস একটাই doc (আগে ছিল মাসের প্রতিটা দিনের জন্য আলাদা
  // batched getDoc, ৩০ read/open)
  const monthDoc = await _getMemberMonth(_vy, _vm, uid);
  _msLoadedAt = Date.now();
  const dayList = Array.from({length:days},(_,i)=>i+1);
  dayList.forEach(d=>{
    _msOriginal[d]      = (monthDoc?.days?.[pad(d)]?.slots) || [];
    _msGuestOriginal[d] = (monthDoc?.days?.[pad(d)]?.guestSlots) || [];
  });

  const isPrivileged = ['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);

  function _curArr(d) {
    return _msTouched.has(d) ? _msState[d] : (_msOriginal[d]||[]);
  }
  function _curGuestArr(d) {
    return _msTouched.has(d) ? (_msGuestState[d]||[]) : (_msGuestOriginal[d]||[]);
  }

  function _dayColor(d) {
    const s = _curArr(d);
    const total = s.filter(Boolean).length;
    const gTotal = guestCount(_curGuestArr(d));
    const max   = _ctx.messSettings?.maxMealsPerDay ?? slots.length;
    const dateObj = new Date(_vy, _vm, d);
    const editable = isPrivileged || _canEditDate(dateObj);
    const touched = _msTouched.has(d);

    if (!editable) {
      return { bg:'#e8e8e8', color:'#999', border:'#d0d0d0', label:total>0?`✓(${total})`:'🔒', locked:true };
    }
    if (_msSelectedDays.has(d)) {
      return { bg:'#0b3d91', color:'#fff', border:'#0b3d91', label: total>0?`✓(${total})`:t('meal_selected_label') };
    }
    const base = (d === todayD && isThisMonth)
      ? { onBg:'#1a8a50', onBorder:'#1a8a50' }
      : { onBg:'#146b40', onBorder:'#146b40' };

    const guestTag = gTotal>0 ? `+${gTotal}👤` : '';
    if (total === 0) {
      return { bg: touched?'#fee2e2':'#f1f5f2', color: touched?'#cc0000':'#243a2c',
        border: touched?'#fca5a5':'#b0ceb8', label: touched?t('meal_removed_label'):(guestTag||(d===todayD&&isThisMonth?t('btn_today'):'')) };
    }
    if (total < max) return { bg:'#e8a838', color:'#fff', border: touched?'#0b3d91':'#d4922a', label:tf('meal_partial',{n:total})+guestTag };
    return { bg: base.onBg, color:'#fff', border: touched?'#0b3d91':base.onBorder, label: (total>1?`✓(${total})`:'✓')+guestTag };
  }

  function _renderGrid() {
    root.querySelector('#md-days-grid').innerHTML = Array.from({length:days},(_,i)=>i+1).map(d=>{
      const c = _dayColor(d);
      return `<button
        class="md-day"
        data-day="${d}"
        data-locked="${c.locked?'1':'0'}"
        ${c.locked?'disabled':''}
        style="height:40px;background:${c.bg};color:${c.color};
          border:2px solid ${c.border};border-radius:8px;font-size:12px;
          font-weight:700;cursor:${c.locked?'not-allowed':'pointer'};display:flex;flex-direction:column;
          align-items:center;justify-content:center;gap:1px;transition:.1s;
          opacity:${c.locked?'.7':'1'}">
        <span>${d}</span>
        ${c.label ? `<span style="font-size:8px;opacity:.9">${c.label}</span>` : ''}
      </button>`;
    }).join('');
  }

  function _renderDayEditor() {
    _renderBulkEditor();
  }

  function _renderBulkEditor() {
    const area = root.querySelector('#md-slot-area');
    const count = _msSelectedDays.size;
    const max = _ctx.messSettings?.maxMealsPerDay ?? slots.length;

    if (count === 0) {
      area.innerHTML = `
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line);
        text-align:center;color:var(--ink3);font-size:12px;padding-bottom:6px">
        ${t('meal_bulk_hint')}
      </div>`;
      return;
    }

    const daysList = [..._msSelectedDays].sort((a,b)=>a-b).join(', ');

    // ✅ প্রতি বেলার (সকাল/দুপুর/রাত) পাশেই গেস্ট-স্টেপার — আলাদা কোনো
    // "Guest" বাটন/ইনপুট লাগে না, যেই বেলায় গেস্ট সেই বেলার সারিতেই ১ ট্যাপ দূরত্বে
    const guestWrapHtml = (i) => {
      const n = _msBulkGuest[i]||0;
      if (n>0) return `
        <div class="md-guest-pill" data-idx="${i}" style="display:flex;align-items:center;gap:4px;background:var(--b4);border:1px solid var(--b3);border-radius:8px;padding:2px">
          <button class="md-guest-minus" data-idx="${i}" style="width:24px;height:24px;border:none;background:none;color:var(--b0);font-weight:700;font-size:14px;cursor:pointer;border-radius:6px">−</button>
          <span style="font-size:12.5px;font-weight:700;min-width:14px;text-align:center;color:var(--b0)">${n}</span>
          <button class="md-guest-plus" data-idx="${i}" style="width:24px;height:24px;border:none;background:none;color:var(--b0);font-weight:700;font-size:14px;cursor:pointer;border-radius:6px">+</button>
        </div>`;
      return `<button class="md-guest-add" data-idx="${i}"
        style="height:26px;padding:0 9px;border:1px solid var(--b3);background:var(--b4);border-radius:8px;font-size:11px;color:var(--b0);cursor:pointer;white-space:nowrap">👤+ ${t('meal_guest_label')}</button>`;
    };

    area.innerHTML = `
<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px">
    <label class="lbl" style="margin:0">${tf('meal_bulk_which_slot',{count})}</label>
    <div style="display:flex;gap:6px">
      <button class="btn btn-ghost btn-xs" id="md-bulk-clear-slots">${t('meal_clear_all_btn')}</button>
      <button class="btn btn-ghost btn-xs" id="md-bulk-clear-sel">${t('meal_clear_selection_btn')}</button>
    </div>
  </div>
  <p style="font-size:10px;color:var(--ink3);margin-bottom:8px">${tf('meal_selected_days',{days:daysList})}</p>
  <div style="display:flex;flex-direction:column;gap:6px" id="md-bulk-slots-row">
    ${slots.map((s,i)=>`
    <div style="display:flex;align-items:center;gap:8px">
      <button class="slt md-slot${_msBulkSlots[i]?' on':''}" data-idx="${i}" style="flex:1;text-align:left">${_e(s)}</button>
      <span id="md-guest-wrap-${i}">${guestWrapHtml(i)}</span>
    </div>`).join('')}
  </div>
  <p style="font-size:10px;color:var(--ink3);margin-top:6px">
    ${t('meal_bulk_note')}
  </p>
</div>`;

    function _applyBulkPreview() {
      _msSelectedDays.forEach(d=>{
        _msState[d]      = _msBulkSlots.slice();
        _msGuestState[d] = _msBulkGuest.slice();
        _msTouched.add(d);
      });
    }

    root.querySelector('#md-bulk-slots-row')?.addEventListener('click', e=>{
      const slotBtn  = e.target.closest('.md-slot');
      const minusBtn = e.target.closest('.md-guest-minus');
      const plusBtn  = e.target.closest('.md-guest-plus');
      const addBtn   = e.target.closest('.md-guest-add');

      if (slotBtn) {
        const i = parseInt(slotBtn.dataset.idx);
        const willTurnOn = !_msBulkSlots[i];
        const newBulk = _msBulkSlots.slice();
        newBulk[i] = willTurnOn;
        if (willTurnOn && newBulk.filter(Boolean).length > max) {
          toast(tf('meal_max_slots',{max}),'er');
          return;
        }
        _msBulkSlots = newBulk;
        _applyBulkPreview();
        slotBtn.classList.toggle('on', willTurnOn);
        _renderGrid();
        return;
      }

      let idx = null, delta = 0;
      if (minusBtn) { idx = parseInt(minusBtn.dataset.idx); delta = -1; }
      else if (plusBtn) { idx = parseInt(plusBtn.dataset.idx); delta = 1; }
      else if (addBtn) { idx = parseInt(addBtn.dataset.idx); delta = 1; }
      if (idx == null) return;

      const cur = _msBulkGuest.slice();
      cur[idx] = Math.max(0, Math.min(30, (cur[idx]||0)+delta));
      _msBulkGuest = cur;
      _applyBulkPreview();
      const wrap = root.querySelector(`#md-guest-wrap-${idx}`);
      if (wrap) wrap.innerHTML = guestWrapHtml(idx);
      _renderGrid();
    });

    root.querySelector('#md-bulk-clear-slots')?.addEventListener('click', ()=>{
      _msBulkSlots = new Array(slots.length).fill(false);
      _msBulkGuest = new Array(slots.length).fill(0);
      _applyBulkPreview();
      _renderGrid();
      _renderDayEditor();
    });

    root.querySelector('#md-bulk-clear-sel')?.addEventListener('click', ()=>{
      _msSelectedDays.clear();
      _msRangeAnchor = null;
      _renderInstruction();
      _renderGrid();
      _renderDayEditor();
    });
  }

  root.querySelector('#md-content').innerHTML = `
<div style="margin-bottom:8px">
  <label class="lbl" id="md-instruction"></label>
  <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:8px" id="md-days-grid"></div>
  <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap">
    <span style="font-size:10px;color:var(--ink3)">${t('meal_legend_full')}</span>
    <span style="font-size:10px;color:var(--ink3)">${t('meal_legend_partial')}</span>
    <span style="font-size:10px;color:var(--ink3)">${t('meal_legend_none')}</span>
    <span style="font-size:10px;color:#cc0000">${t('meal_legend_removing')}</span>
    <span style="font-size:10px;color:#0b3d91">${t('meal_legend_selected')}</span>
  </div>
</div>`;

  function _renderInstruction() {
    const instr = root.querySelector('#md-instruction');
    if (!instr) return;
    instr.textContent = _msRangeAnchor != null
      ? tf('meal_range_anchor_set',{d:_msRangeAnchor})
      : t('meal_bulk_instruction');
  }

  _renderInstruction();
  _renderGrid();

  root.querySelector('#md-days-grid')?.addEventListener('click', e=>{
    const btn = e.target.closest('.md-day');
    if (!btn || btn.dataset.locked === '1') {
      if (btn?.dataset.locked === '1') {
        toast(t('meal_day_locked_toast'), 'er');
      }
      return;
    }
    const d = parseInt(btn.dataset.day);
    // ✅ রেঞ্জ-সিলেক্ট: ১ম ক্লিক = শুরুর দিন (anchor), ২য় ক্লিক = শেষের
    // দিন — মাঝের সব দিন (locked বাদে) একসাথে সিলেক্ট হয়ে যায়। এরপর
    // আবার যেকোনো দিনে ক্লিক করলে নতুন রেঞ্জ শুরু হয় (আগেরটা রিসেট)।
    // Anchor-দিনেই আবার ক্লিক করলে সেটা বাতিল হয়ে যায় (ভুল ক্লিক ঠিক করার জন্য)।
    if (_msRangeAnchor === d) {
      _msSelectedDays = new Set();
      _msRangeAnchor  = null;
    } else if (_msRangeAnchor == null) {
      _msSelectedDays = new Set([d]);
      _msRangeAnchor  = d;
    } else {
      const lo = Math.min(_msRangeAnchor, d), hi = Math.max(_msRangeAnchor, d);
      const newSel = new Set();
      for (let i = lo; i <= hi; i++) {
        const editable = isPrivileged || _canEditDate(new Date(_vy, _vm, i));
        if (editable) newSel.add(i);
      }
      _msSelectedDays = newSel;
      _msRangeAnchor  = null;
    }
    _renderInstruction();
    _renderGrid();
    _renderDayEditor();
  });

  _renderDayEditor();
}

async function _applyMulti(root) {
  const uid = root.querySelector('#m-sel')?.value || _ctx.profile.uid;
  const isPrivileged = ['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);
  const slotCount = _ctx.messSettings?.slots?.length || 3;

  // ✅ দিন সিলেক্ট করলেই (রেঞ্জ-সিলেক্ট), কোনো বেলা/গেস্ট বাটনে আলাদা করে ক্লিক
  // না করলেও, সেই দিনগুলোতে বর্তমান বাল্ক-প্যাটার্ন (ডিফল্ট: সব বেলা বন্ধ,
  // গেস্ট ০) apply হবে। এতে শুধু দিন সিলেক্ট করে সরাসরি Apply করলেও
  // "মিল বন্ধ করতে চাই" ঠিকমতো সেভ হয়।
  _msSelectedDays.forEach(d => {
    _msState[d]      = _msBulkSlots.slice();
    _msGuestState[d] = _msBulkGuest.slice();
    _msTouched.add(d);
  });

  const touchedDays = [..._msTouched];
  const validDays = touchedDays.filter(d => isPrivileged || _canEditDate(new Date(_vy,_vm,d)));

  if (!validDays.length) { toast(t('meal_no_changes'),'er'); return; }

  ld(tf('meal_updating_days',{n:validDays.length}));
  try {
    // ✅ সব touched day একটা মাত্র payload-এ একসাথে — ১টা write, দিন-সংখ্যা
    // যাই হোক না কেন (আগে ছিল প্রতিদিনের জন্য আলাদা await setDoc, N writes)
    const dayUpdates = {};
    let addedCount = 0, clearedCount = 0;
    validDays.forEach(d => {
      const arr = new Array(slotCount).fill(false);
      (_msState[d]||[]).forEach((v,i)=>{ if(i<slotCount) arr[i]=!!v; });
      const garr = new Array(slotCount).fill(0);
      (_msGuestState[d]||[]).forEach((v,i)=>{ if(i<slotCount) garr[i]=Number(v)||0; });
      dayUpdates[d] = { slots: arr, guestSlots: garr };
      if (arr.some(Boolean) || garr.some(v=>v>0)) addedCount++; else clearedCount++;
    });

    let skippedDays = [];
    if (uid === _ctx.profile.uid) {
      await saveOwnMealDays(_ctx.messId, _vy, _vm, uid, dayUpdates);
    } else {
      // Admin/Co-admin অন্য member-এর হয়ে সেভ করছে — conflict-guard সহ:
      // মাঝে ওই member নিজে যদি কোনো দিন touch করে থাকে (_openMulti এ ডেটা
      // লোড করার পর থেকে), সেই দিনটার write বাতিল হয়ে যাবে, বাকিগুলো ঠিকমতো
      // সেভ হবে।
      const res = await saveMealDaysAsAdmin(
        _ctx.messId, _vy, _vm, uid, _ctx.profile.uid, dayUpdates, _msLoadedAt);
      skippedDays = res.skippedDays;
    }

    const msg = [];
    if (addedCount)   msg.push(tf('meal_days_saved',{n:addedCount}));
    if (clearedCount) msg.push(tf('meal_days_cleared',{n:clearedCount}));
    toast(msg.join(', ') + ' ✓','ok');
    if (skippedDays.length) {
      toast(tf('meal_conflict_skipped_days',{days:skippedDays.sort((a,b)=>a-b).join(', ')}),'er');
    }

    invalidateMessDataCache(_ctx.messId);
    _resetMonthCache();
    await _openMulti(root);
    const dp = root.querySelector('#m-date');
    if (dp) await _loadTable(root, dp.value);
  } finally { uld(); }
}

