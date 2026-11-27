// rent.js — বাড়ি ভাড়া, auto split by member count + রেন্ট জমা ট্র্যাকিং

import { db } from '../../firebase.js';
import { toast, taka, pad, moName, t, tf, escapeHtml as _e } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { logAction } from '../../activity-log.js';
import { getCachedMonthRentDeposits, invalidateMessDataCache } from '../../mess-data-cache.js';
import {
  doc, getDoc, setDoc, getDocs, collection, addDoc, updateDoc, deleteDoc,
  query, where, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

function _logRent(action, kind, path, before, after) {
  const role = _ctx.myMessRole;
  if (!['mess-admin','mess-co-admin'].includes(role)) return;
  logAction({
    scope:'mess', messId:_ctx.messId, action, kind,
    actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:role,
    path, before, after,
  });
}

const TODAY = new Date();
let _ctx={}, _vy=TODAY.getFullYear(), _vm=TODAY.getMonth();
let _rentDeposits=[], _splitMembers=[], _perHead=0, _rentDocExists=false, _rentDocData=null;

export async function render(root, ctx) {
  _ctx = ctx;
  const isAdmin   = ctx.myMessRole==='mess-admin';
  const canApprove = ['mess-admin','mess-co-admin'].includes(ctx.myMessRole);

  root.innerHTML = `
<div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="r-prev">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="r-lbl"></span>
    <button class="btn btn-ghost btn-sm" id="r-next">▶</button>
  </div>

  <div class="g4" style="margin-bottom:14px">
    <div class="sc sc-blue"><div class="sl">${t('lbl_house_rent')}</div><div class="sv" id="rc-house">—</div></div>
    <div class="sc sa"><div class="sl">${t('lbl_gas')}</div><div class="sv" id="rc-gas">—</div></div>
    <div class="sc sc-blue"><div class="sl">${t('lbl_electric')}</div><div class="sv" id="rc-elec">—</div></div>
    <div class="sc"><div class="sl">${t('lbl_water')}</div><div class="sv" id="rc-water">—</div></div>
    <div class="sc sg"><div class="sl">${t('lbl_bua_pay')}</div><div class="sv" id="rc-bua">—</div></div>
  </div>

  <div class="card" style="margin-bottom:14px">
    <div class="ch">
      <h3>${t('rent_total_title')}</h3>
      <span style="font-size:18px;font-weight:700;color:var(--g1);font-family:var(--mono)" id="r-total">৳0</span>
    </div>
  </div>

  <!-- জমা/বকেয়া সামারি -->
  <div class="g4" style="margin-bottom:14px">
    <div class="sc sg"><div class="sl">${t('rent_total_paid')}</div><div class="sv" id="rc-paid">৳0</div></div>
    <div class="sc sr"><div class="sl">${t('rent_total_due_short')}</div><div class="sv" id="rc-due">৳0</div></div>
  </div>

  <!-- Auto split + paid/due -->
  <div class="card" style="margin-bottom:14px;background:var(--g7);border-color:var(--g5)">
    <div class="ch"><h3>${t('rent_split_title')}</h3></div>
    <div class="cb" id="r-split">${t('loading')}</div>
  </div>

  <!-- ভাড়া জমা দিতে "জমা" পেজে যাওয়ার বোতাম (এই ট্যাবে সরাসরি জমা দেওয়ার ফর্ম নেই) -->
  <div class="card" style="margin-bottom:14px">
    <div class="cb" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
      <span style="font-size:12px;color:var(--ink3);flex:1;min-width:180px">${t('rent_pay_hint')}</span>
      <button class="btn btn-p btn-sm" id="rent-pay-btn">${t('rent_pay_btn')}</button>
    </div>
  </div>

  <!-- রেন্ট জমার তালিকা -->
  <div class="card" style="margin-bottom:14px">
    <div class="ch"><h3>${t('rent_deposit_list_title')}</h3></div>
    <div style="overflow-x:auto" id="rd-list">${t('loading')}</div>
  </div>

  ${isAdmin ? `
  <div class="card">
    <div class="ch"><h3>${t('rent_update_title')}</h3></div>
    <div class="cb">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">
        <div><label class="lbl">${t('lbl_house_rent')}</label><input class="inp inp-sm" id="r-house" type="number" min="0"/></div>
        <div><label class="lbl">${t('lbl_gas')}</label><input class="inp inp-sm" id="r-gas" type="number" min="0"/></div>
        <div><label class="lbl">${t('lbl_electric')}</label><input class="inp inp-sm" id="r-elec" type="number" min="0"/></div>
        <div><label class="lbl">${t('lbl_water')}</label><input class="inp inp-sm" id="r-water" type="number" min="0"/></div>
        <div><label class="lbl">${t('lbl_bua_pay')}</label><input class="inp inp-sm" id="r-bua" type="number" min="0"/></div>
      </div>
      <button class="btn btn-p btn-sm" id="r-save">${t('btn_confirm_save')}</button>
      <button class="btn btn-ghost btn-sm" id="r-copy-prev">${t('btn_copy_prev_month')}</button>
      <div id="r-msg" style="font-size:11px;margin-top:6px"></div>
    </div>
  </div>` : ''}
</div>`;

  root.querySelector('#r-prev').addEventListener('click',()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _load(root); });
  root.querySelector('#r-next').addEventListener('click',()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _load(root); });
  root.querySelector('#r-save')?.addEventListener('click',()=> _save(root));
  root.querySelector('#r-copy-prev')?.addEventListener('click',()=> _copyPrevMonth(root));
  root.querySelector('#rent-pay-btn').addEventListener('click', ()=>{
    try { sessionStorage.setItem('mm_dep_mode','rent'); } catch {}
    window.dispatchEvent(new CustomEvent('mm:navigate',{detail:{page:'deposit'}}));
  });
  root.querySelector('#rd-list').addEventListener('click', e=>{
    const ap = e.target.closest('[data-approve]');
    const rj = e.target.closest('[data-reject]');
    const dl = e.target.closest('[data-delete]');
    if (ap) _approveDeposit(root, ap.dataset.approve);
    if (rj) _rejectDeposit(root, rj.dataset.reject);
    if (dl) _deleteDeposit(root, dl.dataset.delete);
  });

  root.querySelector('#r-lbl').textContent = `${moName(_vm)} ${_vy}`;
  await _load(root);
}

async function _load(root) {
  root.querySelector('#r-lbl').textContent = `${moName(_vm)} ${_vy}`;
  const key = `${_vy}_${pad(_vm+1)}`;

  try {
    const [snap, allMembers, rentDeps] = await Promise.all([
      getDoc(doc(db,'messes',_ctx.messId,'rent',key)),
      getCachedMembers(_ctx.messId),
      getCachedMonthRentDeposits(_ctx.messId, _vy, _vm),
    ]);
    const s    = _ctx.messSettings;
    const data = snap.exists() ? snap.data() : {
      house:s.rentHouse||0, gas:s.rentGas||0, electric:s.rentElectric||0,
      water:s.rentWater||0, bua:s.rentBua||0
    };
    _rentDocExists = snap.exists();
    _rentDocData   = snap.exists() ? snap.data() : null;

    _rentDeposits = rentDeps;

    const _sv=(id,v)=>{ const el=root.querySelector('#'+id); if(el) el.textContent=taka(v); };
    _sv('rc-house',data.house||0);
    _sv('rc-gas',data.gas||0); _sv('rc-elec',data.electric||0);
    _sv('rc-water',data.water||0); _sv('rc-bua',data.bua||0);

    const total=(data.house||0)+(data.gas||0)+(data.electric||0)+(data.water||0)+(data.bua||0);
    const tot=root.querySelector('#r-total'); if(tot) tot.textContent=taka(total);

    // Auto split — শুধু countInSplit!==false এমন সদস্যদের মধ্যে ভাগ হবে
    // (যেমন — অ্যাডমিন নিজে যদি মেসে না থাকেন, বা বুয়া যেহেতু staff, তাদের
    //  ভাড়া ভাগে ধরা হবে না)
    const members = allMembers.filter(m => m.countInSplit !== false);
    const excluded = allMembers.length - members.length;
    const perHead = members.length>0 ? total/members.length : 0;
    _splitMembers = members;
    _perHead = perHead;

    // প্রতি সদস্যের এই মাসে অনুমোদিত রেন্ট জমা
    const approvedByMember = {};
    _rentDeposits.filter(d=>d.status==='approved').forEach(d=>{
      approvedByMember[d.memberId] = (approvedByMember[d.memberId]||0) + (parseFloat(d.amount)||0);
    });
    const totalPaid = Object.values(approvedByMember).reduce((a,b)=>a+b,0);
    const totalDue  = Math.max(0, total - totalPaid);
    root.querySelector('#rc-paid').textContent = taka(totalPaid);
    root.querySelector('#rc-due').textContent  = taka(totalDue);

    const splitEl = root.querySelector('#r-split');
    if(splitEl){
      splitEl.innerHTML = members.length>0 ? `
<p style="font-size:13px;color:var(--ink);margin-bottom:10px">
  ${tf('rent_split_summary',{total:taka(total), n:members.length, perHead:`<strong style="color:var(--g1);font-family:var(--mono)">${taka(perHead)}</strong>`})}
</p>
<div style="overflow-x:auto">
<table class="dt">
<thead><tr><th class="tl">${t('lbl_member')}</th><th>${t('th_rent_per_head')}</th><th>${t('th_deposit')}</th><th>${t('report_due_label')}</th></tr></thead>
<tbody>
${members.map(m=>{
  const paid = approvedByMember[m.uid]||0;
  const due  = perHead - paid;
  return `<tr>
    <td class="tl" style="font-weight:600">${_e(m.name||m.email)}</td>
    <td style="font-family:var(--mono)">${taka(perHead)}</td>
    <td style="font-family:var(--mono);color:var(--g1)">${taka(paid)}</td>
    <td style="font-family:var(--mono);font-weight:700;color:${due>0?'var(--r1)':'var(--g1)'}">
      ${due>0?taka(due):(due<0?tf('report_extra_paid',{amt:taka(-due)}):'৳0')}
    </td>
  </tr>`;
}).join('')}
</tbody>
</table>
</div>
${excluded>0 ? `<p style="font-size:11px;color:var(--ink4);margin-top:8px">${tf('rent_excluded_note',{n:excluded})}</p>` : ''}` : `<p style="font-size:12px;color:var(--ink3)">${t('report_no_members')}</p>`;
    }

    _renderDepositList(root);

    // Fill form
    const fill=(id,v)=>{ const el=root.querySelector('#'+id); if(el) el.value=v||0; };
    fill('r-house',data.house); fill('r-gas',data.gas); fill('r-elec',data.electric);
    fill('r-water',data.water); fill('r-bua',data.bua);
  } catch(err){ toast(t('load_failed_prefix')+err.message,'er'); }
}

function _renderDepositList(root) {
  const list = root.querySelector('#rd-list');
  if (!list) return;
  const canApprove = ['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);
  const isAdmin    = _ctx.myMessRole==='mess-admin';

  if (!_rentDeposits.length) {
    list.innerHTML = `<div style="padding:20px;text-align:center;color:var(--ink3)">${t('rent_no_deposits_month')}</div>`;
    return;
  }
  const sorted = [..._rentDeposits].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  list.innerHTML = `<table class="dt">
<thead><tr>
  <th class="tl">${t('lbl_member')}</th><th>${t('lbl_amount_short')}</th><th>${t('lbl_note')}</th><th>${t('col_status')}</th>
  ${canApprove?`<th>${t('col_action')}</th>`:''}
</tr></thead>
<tbody>
${sorted.map(d=>`<tr>
  <td class="tl" style="font-weight:600">${_e(d.memberName||'—')}</td>
  <td style="font-weight:700;font-family:var(--mono)">${taka(d.amount)}</td>
  <td style="font-size:11px;color:var(--ink3)">${_e(d.note||'')}</td>
  <td>${_badge(d.status)}</td>
  ${canApprove?`<td><div style="display:flex;gap:4px;justify-content:center">
    ${d.status==='pending'?`
      <button class="btn btn-xs btn-p" data-approve="${d.id}">✓</button>
      <button class="btn btn-xs btn-danger" data-reject="${d.id}">✗</button>`:''}
    ${isAdmin?`<button class="btn btn-xs btn-ghost" data-delete="${d.id}">🗑</button>`:''}
  </div></td>`:''}
</tr>`).join('')}
</tbody>
</table>`;
}

function _badge(s) {
  if (s==='approved') return `<span class="badge b-green" style="font-size:9px">${t('badge_approved')}</span>`;
  if (s==='rejected') return `<span class="badge b-red" style="font-size:9px">${t('badge_rejected')}</span>`;
  return `<span class="badge b-amber" style="font-size:9px">${t('badge_pending')}</span>`;
}

async function _approveDeposit(root,id) {
  try {
    const d = _rentDeposits.find(x=>x.id===id);
    await updateDoc(doc(db,'messes',_ctx.messId,'rentDeposits',id),
      {status:'approved',approvedBy:_ctx.profile.uid,approvedAt:serverTimestamp()});
    if (d) _logRent('rent.deposit.approve','update',['messes',_ctx.messId,'rentDeposits',id],
      {status:d.status, approvedBy:d.approvedBy??null, approvedAt:d.approvedAt??null}, {status:'approved'});
    toast(t('toast_approved'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}
async function _rejectDeposit(root,id) {
  try {
    const d = _rentDeposits.find(x=>x.id===id);
    await updateDoc(doc(db,'messes',_ctx.messId,'rentDeposits',id),{status:'rejected'});
    if (d) _logRent('rent.deposit.reject','update',['messes',_ctx.messId,'rentDeposits',id],{status:d.status},{status:'rejected'});
    toast(t('toast_rejected'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}
async function _deleteDeposit(root,id) {
  if (!window.confirm(t('rent_confirm_delete_deposit'))) return;
  try {
    const d = _rentDeposits.find(x=>x.id===id);
    await deleteDoc(doc(db,'messes',_ctx.messId,'rentDeposits',id));
    if (d) { const { id:_omit, ...data } = d; _logRent('rent.deposit.delete','delete',['messes',_ctx.messId,'rentDeposits',id],data,null); }
    toast(t('toast_deleted'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

async function _copyPrevMonth(root) {
  let py = _vy, pm = _vm - 1;
  if (pm < 0) { pm = 11; py--; }
  const key = `${py}_${pad(pm+1)}`;
  const msg = root.querySelector('#r-msg');
  try {
    const snap = await getDoc(doc(db,'messes',_ctx.messId,'rent',key));
    if (!snap.exists()) {
      if (msg) { msg.textContent = tf('rent_no_data_for_month',{month:moName(pm), year:py}); msg.style.color='var(--r2)'; }
      return;
    }
    const data = snap.data();
    const fill=(id,v)=>{ const el=root.querySelector('#'+id); if(el) el.value=v||0; };
    fill('r-house',data.house); fill('r-gas',data.gas); fill('r-elec',data.electric);
    fill('r-water',data.water); fill('r-bua',data.bua);
    if (msg) { msg.textContent = tf('rent_copied_from',{month:moName(pm), year:py}); msg.style.color='var(--g1)'; }
  } catch(err) {
    if (msg) { msg.textContent = t('error_prefix')+err.message; msg.style.color='var(--r2)'; }
  }
}

async function _save(root) {
  const house   =parseFloat(root.querySelector('#r-house')?.value)||0;
  const gas     =parseFloat(root.querySelector('#r-gas')?.value)||0;
  const electric=parseFloat(root.querySelector('#r-elec')?.value)||0;
  const water   =parseFloat(root.querySelector('#r-water')?.value)||0;
  const bua     =parseFloat(root.querySelector('#r-bua')?.value)||0;
  const key     =`${_vy}_${pad(_vm+1)}`;
  try {
    const wasExisting = _rentDocExists;
    const before = wasExisting ? { ..._rentDocData } : null;
    await setDoc(doc(db,'messes',_ctx.messId,'rent',key),{house,gas,electric,water,bua,enabled:true});
    _logRent('rent.save', wasExisting?'update':'create', ['messes',_ctx.messId,'rent',key],
      wasExisting ? before : null, {house,gas,electric,water,bua,enabled:true});
    const msg=root.querySelector('#r-msg');
    if(msg){msg.textContent=t('settings_saved');msg.style.color='var(--g1)';}
    toast(t('rent_saved'),'ok');
    await _load(root);
  } catch(err){ toast(t('error_prefix')+err.message,'er'); }
}
