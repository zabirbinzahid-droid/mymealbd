// calendar.js — v12: per-user-per-month schema — সিলেক্ট করা সদস্যের পুরো
// মাসের ডেটা ১ read (আগে ছিল সব সদস্যের সব দিনের ডেটা একসাথে — 200+ read)

import { toast, ld, uld, pad, moName, dim, relTime, t, tf, escapeHtml as _e } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { invalidateMessDataCache } from '../../mess-data-cache.js';
import { getMemberMonthMeals, saveOwnMealDays, saveMealDaysAsAdmin, guestCount, splitGuestBySlot } from '../../meal-schema.js';

const TODAY = new Date();
let _ctx={}, _vy=TODAY.getFullYear(), _vm=TODAY.getMonth();
let _members=[], _monthDoc={days:{}}, _loadedAt=0;
let _lastFetchTs = 0; // যখন সত্যিকারের network fetch হয়েছিলো (cache hit না)

// একই মাসের মধ্যে সদস্য পাল্টালে যাতে বারবার read না হয় — uid-ভিত্তিক ছোট cache
let _byUidCache = { key: null, data: {} };
function _cacheKey(y,m){ return `${y}-${m}`; }
function _resetByUidCache(){ _byUidCache = { key: _cacheKey(_vy,_vm), data: {} }; }
async function _fetchMonth(uid, force=false) {
  if (_byUidCache.key !== _cacheKey(_vy,_vm)) _resetByUidCache();
  if (!force && _byUidCache.data[uid]) return _byUidCache.data[uid];
  const data = await getMemberMonthMeals(_ctx.messId, _vy, _vm, uid);
  _byUidCache.data[uid] = data;
  _lastFetchTs = Date.now();
  return data;
}

export async function render(root, ctx) {
  _ctx = ctx;

  root.innerHTML = `
<div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="cal-prev">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="cal-lbl"></span>
    <button class="btn btn-ghost btn-sm" id="cal-next">▶</button>
    <button class="btn btn-ghost btn-sm" id="cal-today">${t('calendar_170')}</button>
    <div style="display:flex;gap:6px;margin-left:auto;align-items:center">
      <label class="lbl" style="margin:0">${t('calendar_171')}</label>
      <select class="inp inp-sm" id="cal-member" style="width:auto"></select>
    </div>
    <span style="font-size:10px;color:var(--ink4)" id="cal-last-updated"></span>
    <button class="btn btn-ghost btn-sm" id="cal-ref" title="${t('calendar_172')}">🔄</button>
  </div>

  <div class="card">
    <div class="ch">
      <h3>${t('calendar_173')}</h3>
      <div style="display:flex;gap:10px;font-size:11px;color:var(--ink3)">
        <span style="display:flex;align-items:center;gap:4px">
          <span style="width:12px;height:12px;background:var(--g2);border-radius:2px"></span> ${t('calendar_174')}
        </span>
        <span style="display:flex;align-items:center;gap:4px">
          <span style="width:12px;height:12px;background:var(--paper);border:1px solid var(--line2);border-radius:2px"></span> ${t('calendar_175')}
        </span>
      </div>
    </div>
    <div class="cb" style="padding:10px;overflow-x:auto">
      <div id="cal-grid"></div>
    </div>
  </div>

  <div class="card" style="margin-top:13px">
    <div class="ch"><h3>${t('calendar_176')}</h3></div>
    <div class="cb" id="cal-summary">${t('auth_10')}</div>
  </div>
</div>

<!-- Day edit modal -->
<div style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);
  z-index:300;align-items:center;justify-content:center;padding:20px" id="cal-modal">
  <div style="background:#fff;border-radius:16px;padding:22px;max-width:360px;
    width:100%;max-height:90vh;overflow-y:auto">
    <h3 style="font-size:15px;font-weight:700;margin-bottom:4px" id="cal-modal-title"></h3>
    <p style="font-size:12px;color:var(--ink3);margin-bottom:14px" id="cal-modal-sub"></p>
    <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px" id="cal-modal-slot-rows"></div>
    <div style="display:flex;gap:8px">
      <button class="btn btn-ghost" id="cal-modal-close">${t('calendar_177')}</button>
      <button class="btn btn-p" id="cal-modal-save">${t('calendar_178')}</button>
    </div>
  </div>
</div>`;

  root.querySelector('#cal-prev').addEventListener('click', ()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _resetByUidCache(); _load(root); });
  root.querySelector('#cal-next').addEventListener('click', ()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _resetByUidCache(); _load(root); });
  root.querySelector('#cal-today').addEventListener('click', ()=>{ _vy=TODAY.getFullYear();_vm=TODAY.getMonth(); _resetByUidCache(); _load(root); });
  root.querySelector('#cal-ref').addEventListener('click', ()=> _load(root, true));
  root.querySelector('#cal-member').addEventListener('change', ()=> _loadSelectedMember(root));
  root.querySelector('#cal-modal-close').addEventListener('click', ()=>{
    root.querySelector('#cal-modal').style.display='none';
  });
  root.querySelector('#cal-grid').addEventListener('click', e=>{
    const cell = e.target.closest('[data-day]');
    if (cell) _openModal(root, parseInt(cell.dataset.day));
  });

  await _load(root);
}

async function _load(root, force=false) {
  root.querySelector('#cal-lbl').textContent = `${moName(_vm)} ${_vy}`;
  ld(t('calendar_179'));
  try {
    _members = await getCachedMembers(_ctx.messId, { force });

    const sel = root.querySelector('#cal-member');
    if (sel) {
      const curVal = sel.value || _ctx.profile.uid;
      sel.innerHTML = _members.map(m=>
        `<option value="${m.uid}">${_e(m.name||m.email)}${m.uid===_ctx.profile.uid?' '+t('calendar_180')+'':''}</option>`
      ).join('');
      sel.value = _members.find(m=>m.uid===curVal) ? curVal : _ctx.profile.uid;
    }

    await _loadSelectedMember(root, force);
  } finally { uld(); }
}

// ✅ শুধু সিলেক্ট করা সদস্যের মাসের ডেটা — ১ read (আগে ছিল সব সদস্যের সব
// দিনের ডেটা একসাথে টানা, member×days read)
async function _loadSelectedMember(root, force=false) {
  const uid = root.querySelector('#cal-member')?.value || _ctx.profile.uid;
  _monthDoc = await _fetchMonth(uid, force);
  _loadedAt = Date.now();
  _renderCalendar(root);
  _renderSummary(root);
  const lu = root.querySelector('#cal-last-updated');
  if (lu) lu.textContent = _lastFetchTs ? `${t('last_updated')}: ${relTime(_lastFetchTs)}` : '';
}

function _renderCalendar(root) {
  const uid   = root.querySelector('#cal-member')?.value || _ctx.profile.uid;
  const slots = _ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
  const SICO  = ['☀️','🌤','🌙','🍳','🍱'];
  const days  = dim(_vy, _vm);
  const first = new Date(_vy, _vm, 1).getDay();
  const canEdit = uid===_ctx.profile.uid || ['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);

  let html = `
<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;min-width:280px">
  ${[t('calendar_181'),t('calendar_182'),t('calendar_183'),t('calendar_184'),t('calendar_185'),t('calendar_186'),t('calendar_187')].map(d=>
    `<div style="text-align:center;font-size:10px;font-weight:700;color:var(--ink3);padding:4px 0">${d}</div>`).join('')}`;

  for (let i=0; i<first; i++) html += `<div></div>`;

  for (let d=1; d<=days; d++) {
    const dk     = pad(d);
    const data   = _monthDoc.days?.[dk]||{};
    const s      = data.slots||[];
    const g      = guestCount(data.guestSlots);
    const gs     = splitGuestBySlot(data.guestSlots, slots.length);
    const total  = s.filter(Boolean).length+g;
    const isToday= d===TODAY.getDate() && _vy===TODAY.getFullYear() && _vm===TODAY.getMonth();
    const isPast = new Date(_vy,_vm,d) < new Date(TODAY.getFullYear(),TODAY.getMonth(),TODAY.getDate());
    const hasMeal= total>0;

    html += `
<div data-day="${d}" ${canEdit?'style="cursor:pointer"':''}
  style="border-radius:8px;padding:4px;
    border:1.5px solid ${isToday?'var(--g3)':hasMeal?'var(--g5)':'var(--line)'};
    background:${hasMeal?'var(--g7)':isToday?'var(--g8)':'var(--paper)'};
    min-height:52px;transition:.12s">
  <div style="font-size:11px;font-weight:${isToday?'700':'500'};
    color:${isToday?'var(--g1)':hasMeal?'var(--g2)':'var(--ink4)'};
    margin-bottom:2px">${d}</div>
  ${hasMeal?`
  <div style="display:flex;flex-wrap:wrap;gap:1px">
    ${slots.map((_,i)=>{ const on=!!s[i], n=gs[i]||0; if(!on&&!n) return '';
      return `<span style="font-size:10px">${SICO[i]||'🍽'}${n>0?`<span style="font-size:9px;background:var(--b3);color:var(--b0);border-radius:3px;padding:0 2px;margin-left:1px">+${n}</span>`:''}</span>`; }).join('')}
  </div>
  <div style="font-size:10px;font-weight:700;color:var(--g1)">${tf('calendar_188',{0:(total)})}</div>`
  :`<div style="font-size:10px;color:var(--ink4)">${isPast?'—':''}</div>`}
</div>`;
  }
  html += '</div>';
  root.querySelector('#cal-grid').innerHTML = html;
}

function _renderSummary(root) {
  const slots = _ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
  const SICO  = ['☀️','🌤','🌙','🍳','🍱'];
  const days  = dim(_vy, _vm);
  let totalMeal=0, guestTotal=0;
  const slotCounts = new Array(slots.length).fill(0);
  const slotGuest  = new Array(slots.length).fill(0);

  for (let d=1; d<=days; d++) {
    const data = _monthDoc.days?.[pad(d)]||{};
    (data.slots||[]).forEach((on,i)=>{ if(on){ slotCounts[i]++; totalMeal++; } });
    // ✅ গেস্ট যে বেলার সেই বেলার সংখ্যার সাথেই যোগ হয়
    splitGuestBySlot(data.guestSlots, slots.length).forEach((n,i)=>{ slotGuest[i]+=n; slotCounts[i]+=n; });
    const g = guestCount(data.guestSlots);
    guestTotal += g;
    totalMeal  += g;
  }

  const el = root.querySelector('#cal-summary');
  if (!el) return;
  el.innerHTML = `
<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
  ${slots.map((s,i)=>`
  <div style="background:${slotCounts[i]>0?'var(--g7)':'var(--paper)'};
    border:1px solid ${slotCounts[i]>0?'var(--g5)':'var(--line)'};
    border-radius:10px;padding:8px 12px;text-align:center;min-width:75px">
    <div style="font-size:16px">${SICO[i]||'🍽'}</div>
    <div style="font-size:11px;color:var(--ink)">${_e(s)}</div>
    <div style="font-size:18px;font-weight:700;color:${slotCounts[i]>0?'var(--g1)':'var(--ink4)'};font-family:var(--mono)">${slotCounts[i]}</div>
    ${slotGuest[i]>0?`<div style="font-size:10px;color:var(--b0)">${tf('home_incl_guest',{n:slotGuest[i]})}</div>`:''}
  </div>`).join('')}
  <div style="background:var(--g2);border-radius:10px;padding:8px 12px;text-align:center;min-width:75px">
    <div style="font-size:16px">🍱</div>
    <div style="font-size:11px;color:#c0f0d8">${t('calendar_189')}</div>
    <div style="font-size:18px;font-weight:700;color:#fff;font-family:var(--mono)">${totalMeal}</div>
  </div>
</div>`;
}

async function _openModal(root, day) {
  const uid    = root.querySelector('#cal-member')?.value || _ctx.profile.uid;
  const slots  = _ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
  const SICO   = ['☀️','🌤','🌙','🍳','🍱'];
  const cutoff = _ctx.messSettings?.cutoffHour ?? 10;
  const isToday= day===TODAY.getDate() && _vy===TODAY.getFullYear() && _vm===TODAY.getMonth();
  const locked = isToday && TODAY.getHours()>=cutoff && !['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);

  const dk   = pad(day);
  const data = _monthDoc.days?.[dk]||{};
  // এই দুটো লোকাল কপি — মডালের ভেতরেই এডিট হবে, সেভ করার সময় পাঠানো হবে
  let slotState  = (data.slots||[]).slice();
  let guestState = splitGuestBySlot(data.guestSlots, slots.length);

  const member = _members.find(m=>m.uid===uid);
  root.querySelector('#cal-modal-title').textContent = `${day} ${moName(_vm)} — ${_e(member?.name||t('calendar_190'))}`;
  root.querySelector('#cal-modal-sub').textContent   = locked?t('calendar_191'):t('calendar_192');

  // ✅ প্রতি বেলার সাথেই গেস্ট-স্টেপার — আলাদা কোনো "Guest" ইনপুট লাগে না
  const rowsEl = root.querySelector('#cal-modal-slot-rows');

  function _guestWrapHtml(i) {
    const n = guestState[i]||0;
    if (n>0) return `
      <div class="cal-guest-pill" data-idx="${i}" style="display:flex;align-items:center;gap:4px;background:var(--b4);border:1px solid var(--b3);border-radius:8px;padding:2px">
        <button class="cal-guest-minus" data-idx="${i}" ${locked?'disabled':''} style="width:24px;height:24px;border:none;background:none;color:var(--b0);font-weight:700;font-size:14px;cursor:pointer;border-radius:6px">−</button>
        <span style="font-size:12.5px;font-weight:700;min-width:14px;text-align:center;color:var(--b0)">${n}</span>
        <button class="cal-guest-plus" data-idx="${i}" ${locked?'disabled':''} style="width:24px;height:24px;border:none;background:none;color:var(--b0);font-weight:700;font-size:14px;cursor:pointer;border-radius:6px">+</button>
      </div>`;
    return `<button class="cal-guest-add" data-idx="${i}" ${locked?'disabled':''}
      style="height:26px;padding:0 9px;border:1px solid var(--b3);background:var(--b4);border-radius:8px;font-size:11px;color:var(--b0);cursor:pointer;white-space:nowrap">${t('calendar_193')}</button>`;
  }

  function _renderRows() {
    rowsEl.innerHTML = slots.map((s,i)=>`
      <div style="display:flex;align-items:center;gap:8px">
        <button class="slt${slotState[i]?' on':''}${locked?' locked':''}" data-modal-si="${i}" style="flex:1;text-align:left">
          ${SICO[i]||'🍽'} ${_e(s)}
        </button>
        <span id="cal-guest-wrap-${i}">${_guestWrapHtml(i)}</span>
      </div>`).join('');
  }
  _renderRows();

  // ✅ FIXED: Replace entire rowsEl to clear old listeners, use fresh node
  const newRowsEl = rowsEl.cloneNode(true);
  rowsEl.parentNode.replaceChild(newRowsEl, rowsEl);
  newRowsEl.addEventListener('click', e=>{
    if (locked) return;
    const slotBtn  = e.target.closest('[data-modal-si]');
    const minusBtn = e.target.closest('.cal-guest-minus');
    const plusBtn  = e.target.closest('.cal-guest-plus');
    const addBtn   = e.target.closest('.cal-guest-add');

    if (slotBtn) {
      const i = parseInt(slotBtn.dataset.modalSi);
      slotState[i] = !slotState[i];
      slotBtn.classList.toggle('on', slotState[i]);
      return;
    }
    let idx = null, delta = 0;
    if (minusBtn) { idx = parseInt(minusBtn.dataset.idx); delta = -1; }
    else if (plusBtn) { idx = parseInt(plusBtn.dataset.idx); delta = 1; }
    else if (addBtn) { idx = parseInt(addBtn.dataset.idx); delta = 1; }
    if (idx == null) return;
    guestState[idx] = Math.max(0, Math.min(30, (guestState[idx]||0)+delta));
    const wrap = newRowsEl.querySelector(`#cal-guest-wrap-${idx}`);
    if (wrap) wrap.innerHTML = _guestWrapHtml(idx);
  });

  // ✅ FIXED: Replace save button to clear old onclick listeners
  const oldSave = root.querySelector('#cal-modal-save');
  const newSave = oldSave.cloneNode(true);
  oldSave.parentNode.replaceChild(newSave, oldSave);
  newSave.addEventListener('click', async ()=>{
    const update = { [day]: { slots: slotState.slice(), guestSlots: guestState.slice() } };
    try {
      if (uid === _ctx.profile.uid) {
        await saveOwnMealDays(_ctx.messId, _vy, _vm, uid, update);
      } else {
        // Admin/Co-admin অন্য member-এর হয়ে সেভ করছে — conflict-guard সহ
        const { skippedDays } = await saveMealDaysAsAdmin(
          _ctx.messId, _vy, _vm, uid, _ctx.profile.uid, update, _loadedAt);
        if (skippedDays.length) {
          toast(t('calendar_194'),'er');
          root.querySelector('#cal-modal').style.display='none';
          await _loadSelectedMember(root, true);
          return;
        }
      }
      _monthDoc.days = _monthDoc.days || {};
      _monthDoc.days[dk] = { slots: slotState.slice(), guestSlots: guestState.slice() };
      if (_byUidCache.key === _cacheKey(_vy,_vm)) _byUidCache.data[uid] = _monthDoc;
      invalidateMessDataCache(_ctx.messId);
      root.querySelector('#cal-modal').style.display='none';
      _renderCalendar(root);
      _renderSummary(root);
      toast(t('calendar_195'),'ok');
    } catch(err) { toast(''+t('calendar_196')+' '+err.message,'er'); }
  });

  root.querySelector('#cal-modal').style.display='flex';
}

