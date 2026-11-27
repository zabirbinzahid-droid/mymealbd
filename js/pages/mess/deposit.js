// deposit.js — v11: added try/catch error handling

import { db } from '../../firebase.js';
import { toast, taka, pad, moName, monthDateRange, t, tf, escapeHtml as _e } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { logAction } from '../../activity-log.js';
import { getCachedMonthDeposits, invalidateMessDataCache } from '../../mess-data-cache.js';
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, query, orderBy, serverTimestamp, where
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

function _logDeposit(action, kind, id, before, after) {
  const role = _ctx.myMessRole;
  if (!['mess-admin','mess-co-admin'].includes(role)) return; // শুধু admin/co-admin এর অ্যাকশন লগ হয়
  logAction({
    scope:'mess', messId:_ctx.messId, action, kind,
    actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:role,
    path:['messes',_ctx.messId,'deposits',id], before, after,
  });
}

const TODAY = new Date();
let _vy=TODAY.getFullYear(), _vm=TODAY.getMonth();
let _deposits=[], _members=[], _ctx={};
let _mode='food';   // 'food' = খাবার জমা | 'rent' = ভাড়া জমা (ভাড়া জমা rentDeposits-এ যায়, এই পেজের তালিকায় দেখায় না)

export async function render(root, ctx) {
  _ctx = ctx;
  // বাড়ি ভাড়া ট্যাবের "ভাড়া জমা দিন" বোতাম থেকে এলে ভাড়া-মোড আগে থেকেই বাছা থাকবে
  try { _mode = sessionStorage.getItem('mm_dep_mode')==='rent' ? 'rent' : 'food'; sessionStorage.removeItem('mm_dep_mode'); } catch { _mode='food'; }

  root.innerHTML = `
<div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="dep-prev">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="dep-month"></span>
    <button class="btn btn-ghost btn-sm" id="dep-next">▶</button>
    <button class="btn btn-ghost btn-sm" style="margin-left:auto" id="dep-refresh">🔄</button>
  </div>

  <div class="card" style="margin-bottom:14px">
    <div class="ch"><h3 id="dep-form-title">${t('deposit_add_new_title')}</h3></div>
    <div class="cb">
      <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">
        <button class="btn btn-sm" id="dep-mode-food">${t('dep_mode_food')}</button>
        <button class="btn btn-sm" id="dep-mode-rent">${t('dep_mode_rent')}</button>
      </div>
      <div id="dep-mode-note" style="display:none;font-size:11.5px;color:var(--ink3);margin-bottom:10px;line-height:1.5">
        ${t('dep_rent_note')} <a href="#" id="dep-go-rent" style="color:var(--g2);font-weight:600">${t('dep_view_rent')}</a>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px">
        <div class="field"><label class="lbl">${t('lbl_member')}</label>
          <select class="inp inp-sm" id="dep-member"></select></div>
        <div class="field"><label class="lbl">${t('lbl_date')}</label>
          <input class="inp inp-sm" type="date" id="dep-date"
            value="${TODAY.getFullYear()}-${pad(TODAY.getMonth()+1)}-${pad(TODAY.getDate())}"/></div>
        <div class="field"><label class="lbl">${t('lbl_amount')}</label>
          <input class="inp inp-sm" id="dep-amount" type="number" min="0" placeholder="0"/></div>
        <div class="field" style="grid-column:1/-1"><label class="lbl">${t('lbl_note_optional')}</label>
          <input class="inp inp-sm" id="dep-note" placeholder="${t('placeholder_details')}"/></div>
      </div>
      <button class="btn btn-p btn-sm" style="margin-top:8px" id="dep-add-btn">${t('deposit_add_btn')}</button>
    </div>
  </div>

  <div class="gA" id="dep-summary" style="margin-bottom:14px"></div>

  <div class="card">
    <div class="ch">
      <h3>${t('deposit_list_title')}</h3>
      <span style="font-size:12px;font-weight:700;color:var(--g1)" id="dep-total">৳0</span>
    </div>
    <div style="overflow-x:auto" id="dep-content">${t('loading')}</div>
  </div>
</div>`;

  root.querySelector('#dep-prev').addEventListener('click', ()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _load(root); });
  root.querySelector('#dep-next').addEventListener('click', ()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _load(root); });
  root.querySelector('#dep-refresh').addEventListener('click', ()=> _load(root));
  root.querySelector('#dep-add-btn').addEventListener('click', ()=> _add(root));
  root.querySelector('#dep-mode-food').addEventListener('click', ()=> _setMode(root,'food'));
  root.querySelector('#dep-mode-rent').addEventListener('click', ()=> _setMode(root,'rent'));
  root.querySelector('#dep-go-rent').addEventListener('click', e=>{
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('mm:navigate',{detail:{page:'rent'}}));
  });
  root.querySelector('#dep-content').addEventListener('click', e=>{
    const ap = e.target.closest('[data-approve]');
    const rj = e.target.closest('[data-reject]');
    const dl = e.target.closest('[data-delete]');
    if (ap) _approve(root, ap.dataset.approve);
    if (rj) _reject(root, rj.dataset.reject);
    if (dl) _delete(root, dl.dataset.delete);
  });

  root.querySelector('#dep-month').textContent = `${moName(_vm)} ${_vy}`;
  await _load(root);
}

async function _load(root) {
  root.querySelector('#dep-month').textContent = `${moName(_vm)} ${_vy}`;

  try {
    const [members, deps] = await Promise.all([
      getCachedMembers(_ctx.messId),
      getCachedMonthDeposits(_ctx.messId, _vy, _vm),
    ]);

    _members  = members;
    _deposits = deps;

    _setMode(root, _mode);
    _render(root);
  } catch(err) {
    console.error('Deposit load error:', err);
    toast(t('load_failed_prefix')+err.message,'er');
    const content = root.querySelector('#dep-content');
    if (content) content.innerHTML = `<div style="padding:20px;text-align:center;color:var(--r1)">⚠️ ${t('load_failed_prefix').replace(': ','')}</div>`;
  }
}

// খাবার/ভাড়া মোড বদলানো — ফর্মের শিরোনাম, বোতামের রং আর সদস্য-তালিকা ঠিক করে
function _setMode(root, mode) {
  _mode = mode;
  const f = root.querySelector('#dep-mode-food'), r = root.querySelector('#dep-mode-rent');
  if (f) f.className = 'btn btn-sm ' + (mode==='food' ? 'btn-p' : 'btn-ghost');
  if (r) r.className = 'btn btn-sm ' + (mode==='rent' ? 'btn-p' : 'btn-ghost');
  const title = root.querySelector('#dep-form-title');
  if (title) title.textContent = mode==='rent' ? t('rent_add_deposit_title') : t('deposit_add_new_title');
  const note = root.querySelector('#dep-mode-note');
  if (note) note.style.display = mode==='rent' ? '' : 'none';
  const sel = root.querySelector('#dep-member');
  if (sel) {
    // ভাড়া-মোডে শুধু যাদের ভাড়ার ভাগে ধরা হয় (countInSplit বন্ধ করা নেই)
    const list = mode==='rent' ? _members.filter(m=>m.countInSplit!==false) : _members;
    const keep = sel.value;
    sel.innerHTML = list.map(m=>
      `<option value="${m.uid}" data-name="${_e(m.name||m.email)}">${_e(m.name||m.email)}</option>`
    ).join('');
    sel.value = list.some(m=>m.uid===keep) ? keep : (list.some(m=>m.uid===_ctx.profile.uid) ? _ctx.profile.uid : (list[0]?.uid||''));
  }
}

function _render(root) {
  const canApprove = ['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);
  const isAdmin    = _ctx.myMessRole==='mess-admin';

  const memberTotals={};
  _deposits.filter(d=>d.status==='approved').forEach(d=>{
    memberTotals[d.memberId]=(memberTotals[d.memberId]||0)+(parseFloat(d.amount)||0);
  });
  const grand = Object.values(memberTotals).reduce((a,b)=>a+b,0);
  const totalEl = root.querySelector('#dep-total');
  if (totalEl) totalEl.textContent = taka(grand);

  const sumEl = root.querySelector('#dep-summary');
  if (sumEl) {
    sumEl.innerHTML = _members
      .filter(m=>memberTotals[m.uid]>0)
      .map(m=>
        `<div class="sc sg"><div class="sl">${_e(m.name||m.email)}</div>
        <div class="sv">${taka(memberTotals[m.uid]||0)}</div>
        <div class="ss">${t('deposit_total_label')}</div></div>`
      ).join('');
  }

  const content = root.querySelector('#dep-content');
  if (!content) return;
  if (!_deposits.length) {
    content.innerHTML=`<div style="padding:20px;text-align:center;color:var(--ink3)">${t('deposit_no_entries_month')}</div>`;
    return;
  }

  content.innerHTML = `<table class="dt">
<thead><tr>
  <th class="tl">${t('lbl_member')}</th><th>${t('lbl_date')}</th><th>${t('lbl_amount_short')}</th><th>${t('lbl_note')}</th><th>${t('col_status')}</th>
  ${canApprove?`<th>${t('col_action')}</th>`:''}
</tr></thead>
<tbody>
${_deposits.map(d=>`<tr>
  <td class="tl" style="font-weight:600">${_e(d.memberName||'—')}</td>
  <td>${d.date||'—'}</td>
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

async function _add(root) {
  const sel        = root.querySelector('#dep-member');
  const memberId   = sel?.value;
  const memberName = sel?.options[sel.selectedIndex]?.dataset?.name||'';
  const date   = root.querySelector('#dep-date')?.value;
  const amount = parseFloat(root.querySelector('#dep-amount')?.value)||0;
  const note   = root.querySelector('#dep-note')?.value.trim();
  if (!memberId) { toast(t('deposit_select_member'),'er'); return; }
  if (!date)     { toast(t('deposit_enter_date'),'er'); return; }
  if (!amount)   { toast(t('deposit_enter_amount'),'er'); return; }

  const isCoAdmin = ['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);
  try {
    if (_mode==='rent') {
      // ভাড়া জমা — আলাদা rentDeposits-এ যায়, তাই খাবারের জমা/ব্যালেন্সে মিশে না; দেখা যায় বাড়ি ভাড়া ট্যাবে
      await addDoc(collection(db,'messes',_ctx.messId,'rentDeposits'), {
        memberId, memberName, month:`${date.slice(0,4)}_${date.slice(5,7)}`, amount, note:note||'',
        addedBy:  _ctx.profile.uid,
        status:   isCoAdmin?'approved':'pending',
        approvedBy:null, approvedAt:null,
        createdAt:serverTimestamp()
      });
      toast(t('rent_deposit_added'),'ok');
      root.querySelector('#dep-amount').value='';
      root.querySelector('#dep-note').value='';
      invalidateMessDataCache(_ctx.messId);
      return;
    }
    await addDoc(collection(db,'messes',_ctx.messId,'deposits'), {
      memberId, memberName, date, amount, note:note||'',
      addedBy:  _ctx.profile.uid,
      status:   isCoAdmin?'approved':'pending',
      approvedBy:null, approvedAt:null,
      createdAt:serverTimestamp()
    });
    toast(t('deposit_added'),'ok');
    root.querySelector('#dep-amount').value='';
    root.querySelector('#dep-note').value='';
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

async function _approve(root,id) {
  try {
    const d = _deposits.find(x=>x.id===id);
    await updateDoc(doc(db,'messes',_ctx.messId,'deposits',id),
      {status:'approved',approvedBy:_ctx.profile.uid,approvedAt:serverTimestamp()});
    if (d) _logDeposit('deposit.approve','update',id,
      {status:d.status, approvedBy:d.approvedBy??null, approvedAt:d.approvedAt??null},
      {status:'approved'});
    toast(t('toast_approved'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}
async function _reject(root,id) {
  try {
    const d = _deposits.find(x=>x.id===id);
    await updateDoc(doc(db,'messes',_ctx.messId,'deposits',id),{status:'rejected'});
    if (d) _logDeposit('deposit.reject','update',id, {status:d.status}, {status:'rejected'});
    toast(t('toast_rejected'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}
async function _delete(root,id) {
  if (!window.confirm(t('deposit_confirm_delete'))) return;
  try {
    const d = _deposits.find(x=>x.id===id);
    await deleteDoc(doc(db,'messes',_ctx.messId,'deposits',id));
    if (d) { const { id:_omit, ...data } = d; _logDeposit('deposit.delete','delete',id, data, null); }
    toast(t('toast_deleted'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

