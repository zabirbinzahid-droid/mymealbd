// bazar.js — v12: auto-deposit toggle when adding bazar

import { db } from '../../firebase.js';
import { toast, taka, pad, moName, CATS, CICO, catLabel, monthDateRange, t, tf, escapeHtml as _e } from '../../utils.js';
import { logAction, newBatchId } from '../../activity-log.js';
import { getCachedMonthExpenses, invalidateMessDataCache } from '../../mess-data-cache.js';
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, query, orderBy, where, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

function _logExpense(action, kind, id, before, after, batchId) {
  const role = _ctx.myMessRole;
  if (!['mess-admin','mess-co-admin'].includes(role)) return;
  logAction({
    scope:'mess', messId:_ctx.messId, action, kind,
    actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:role,
    path:['messes',_ctx.messId,'expenses',id], before, after, batchId,
  });
}
function _logLinkedDeposit(action, kind, id, before, after, batchId) {
  const role = _ctx.myMessRole;
  if (!['mess-admin','mess-co-admin'].includes(role)) return;
  logAction({
    scope:'mess', messId:_ctx.messId, action, kind,
    actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:role,
    path:['messes',_ctx.messId,'deposits',id], before, after, batchId,
    note:t('bazar_137'),
  });
}

const TODAY = new Date();
let _vy=TODAY.getFullYear(), _vm=TODAY.getMonth();
let _expenses=[], _view='tree', _ctx={};

export async function render(root, ctx) {
  _ctx = ctx;

  root.innerHTML = `
<div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="bz-prev">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="bz-month"></span>
    <button class="btn btn-ghost btn-sm" id="bz-next">▶</button>
    <div style="display:flex;gap:5px;margin-left:auto">
      <button class="btn btn-ghost btn-sm" id="bz-tree-btn">${t('bazar_view_date')}</button>
      <button class="btn btn-ghost btn-sm" id="bz-member-btn">${t('bazar_view_member')}</button>
      <button class="btn btn-ghost btn-sm" id="bz-list-btn">📋 List</button>
    </div>
  </div>

  <div class="card" style="margin-bottom:14px">
    <div class="ch"><h3>${t('bazar_add_new_title')}</h3></div>
    <div class="cb">
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px">
        <div class="field"><label class="lbl">${t('lbl_date')}</label>
          <input class="inp inp-sm" type="date" id="bz-date"
            value="${TODAY.getFullYear()}-${pad(TODAY.getMonth()+1)}-${pad(TODAY.getDate())}"/></div>
        <div class="field"><label class="lbl">${t('lbl_category')}</label>
          <select class="inp inp-sm" id="bz-cat">
            ${CATS.map(c=>`<option value="${c}">${CICO[c]||''} ${catLabel(c)}</option>`).join('')}
          </select></div>
        <div class="field"><label class="lbl">${t('lbl_item')}</label>
          <input class="inp inp-sm" id="bz-item" placeholder="${t('bazar_placeholder_item')}"/></div>
        <div class="field"><label class="lbl">${t('lbl_amount')}</label>
          <input class="inp inp-sm" id="bz-amount" type="number" min="0" placeholder="0"/></div>
        <div class="field" style="grid-column:1/-1"><label class="lbl">${t('lbl_note_optional')}</label>
          <input class="inp inp-sm" id="bz-note" placeholder="${t('placeholder_details')}"/></div>
      </div>

      <button class="btn btn-p btn-sm" style="margin-top:10px" id="bz-add-btn">${t('bazar_add_btn')}</button>
    </div>
  </div>

  <div class="gA" id="bz-summary" style="margin-bottom:14px"></div>

  <div class="card">
    <div class="ch">
      <h3>${t('bazar_list_title')}</h3>
      <div style="display:flex;align-items:center;gap:8px">
        <span style="font-size:12px;font-weight:700;color:var(--g1)" id="bz-total">৳0</span>
        <span style="font-size:11px;color:var(--ink3)" id="bz-pending-info"></span>
      </div>
    </div>
    <div id="bz-content">${t('loading')}</div>
  </div>
</div>
`;

  root.querySelector('#bz-prev').addEventListener('click', ()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _load(root); });
  root.querySelector('#bz-next').addEventListener('click', ()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _load(root); });
  root.querySelector('#bz-add-btn').addEventListener('click', ()=> _add(root));
  root.querySelector('#bz-tree-btn').addEventListener('click', ()=> _setView(root,'tree'));
  root.querySelector('#bz-list-btn').addEventListener('click', ()=> _setView(root,'list'));
  root.querySelector('#bz-member-btn').addEventListener('click', ()=> _setView(root,'member'));
  root.querySelector('#bz-content').addEventListener('click', e=>{
    const ap=e.target.closest('[data-approve]');
    const rj=e.target.closest('[data-reject]');
    const dl=e.target.closest('[data-delete]');
    if(ap) _approve(root, ap.dataset.approve);
    if(rj) _reject(root, rj.dataset.reject);
    if(dl) _delete(root, dl.dataset.delete);
  });

  _setView(root, _view, false);
  root.querySelector('#bz-month').textContent = `${moName(_vm)} ${_vy}`;
  await _load(root);
}

function _setView(root,v,doRender=true){
  _view=v;
  ['tree','member','list'].forEach(k=>{
    root.querySelector(`#bz-${k}-btn`)?.classList.toggle('btn-p', v===k);
    root.querySelector(`#bz-${k}-btn`)?.classList.toggle('btn-ghost', v!==k);
  });
  if(doRender) _render(root);
}

async function _load(root){
  root.querySelector('#bz-month').textContent=`${moName(_vm)} ${_vy}`;
  try {
    _expenses = await getCachedMonthExpenses(_ctx.messId, _vy, _vm);
    _render(root);
  } catch(err){
    toast(t('load_failed_prefix')+err.message,'er');
    const c=root.querySelector('#bz-content');
    if(c) c.innerHTML=`<div style="padding:20px;text-align:center;color:var(--r1)">⚠️ ${t('load_failed_prefix').replace(': ','')}</div>`;
  }
}

function _render(root){
  const canApprove=['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);
  const isAdmin=_ctx.myMessRole==='mess-admin';
  const approved=_expenses.filter(e=>e.status==='approved');
  const pending=_expenses.filter(e=>e.status==='pending');
  const catTotals={};
  approved.forEach(e=>{ catTotals[e.category]=(catTotals[e.category]||0)+(parseFloat(e.amount)||0); });
  const total=Object.values(catTotals).reduce((a,b)=>a+b,0);

  const totalEl=root.querySelector('#bz-total');
  if(totalEl) totalEl.textContent=taka(total);
  const pendEl=root.querySelector('#bz-pending-info');
  if(pendEl) pendEl.textContent=pending.length>0?tf('bazar_pending_info',{n:pending.length}):'';
  const sumEl=root.querySelector('#bz-summary');
  if(sumEl) sumEl.innerHTML=Object.keys(catTotals).length
    ? Object.entries(catTotals).map(([c,v])=>
        `<div class="sc"><div class="sl">${CICO[c]||''} ${catLabel(c)}</div><div class="sv">${taka(v)}</div></div>`
      ).join('') : '';

  const content=root.querySelector('#bz-content');
  if(!content) return;
  if(!_expenses.length){
    content.innerHTML=`<div style="padding:20px;text-align:center;color:var(--ink3)">${t('bazar_no_entries_month')}</div>`;
    return;
  }

  if(_view==='tree'){
    const byDate={};
    _expenses.forEach(e=>{ (byDate[e.date]=byDate[e.date]||[]).push(e); });
    const sorted=Object.entries(byDate).sort(([a],[b])=>b.localeCompare(a));
    content.innerHTML=sorted.map(([date,items])=>{
      const dayTotal=items.filter(i=>i.status==='approved').reduce((s,i)=>s+(parseFloat(i.amount)||0),0);
      return `<div style="border-bottom:1px solid var(--line)">
<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px 6px">
  <span style="font-size:12px;font-weight:700;color:var(--ink)">${date}</span>
  <span style="font-size:12px;color:var(--g1);font-weight:700">${taka(dayTotal)}</span>
</div>
${items.map(e=>`
<div style="display:flex;align-items:center;gap:8px;padding:6px 14px;border-top:.5px solid var(--line)">
  <span style="font-size:16px;flex-shrink:0">${CICO[e.category]||'📦'}</span>
  <div style="flex:1;min-width:0">
    <span style="font-size:12px;color:var(--ink)">${_e(e.item)}</span>
    ${e.note?`<span style="font-size:10px;color:var(--ink4)"> (${_e(e.note)})</span>`:''}
    ${e.autoDeposit?`<span style="font-size:9px;background:var(--g7);color:var(--g1);
      border-radius:4px;padding:1px 5px;margin-left:4px">${t('bazar_to_deposit_tag')}</span>`:''}
  </div>
  <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end">
    <span style="font-family:var(--mono);font-size:12px;font-weight:700">${taka(e.amount)}</span>
    ${_badge(e.status)}
    ${canApprove&&e.status==='pending'?`
      <button class="btn btn-xs btn-p" data-approve="${e.id}">✓</button>
      <button class="btn btn-xs btn-danger" data-reject="${e.id}">✗</button>`:''}
    ${isAdmin?`<button class="btn btn-xs btn-ghost" data-delete="${e.id}">🗑</button>`:''}
  </div>
</div>`).join('')}
</div>`;
    }).join('');
  } else if(_view==='member'){
    // সদস্য ভিত্তিক tree view
    const byMember={};
    _expenses.forEach(e=>{
      const key=e.addedByName||e.addedBy||t('unknown_member');
      (byMember[key]=byMember[key]||[]).push(e);
    });
    if(!Object.keys(byMember).length){
      content.innerHTML=`<div style="padding:20px;text-align:center;color:var(--ink3)">${t('bazar_no_entries_month')}</div>`;
      return;
    }
    content.innerHTML=Object.entries(byMember).map(([name,items])=>{
      const memberTotal=items.filter(i=>i.status==='approved').reduce((s,i)=>s+(parseFloat(i.amount)||0),0);
      const pending=items.filter(i=>i.status==='pending').length;
      return `<div style="border-bottom:1px solid var(--line)">
<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px 6px;background:var(--g8)">
  <div style="display:flex;align-items:center;gap:8px">
    <span style="font-size:18px">👤</span>
    <span style="font-size:13px;font-weight:700;color:var(--g1)">${_e(name)}</span>
    ${pending>0?`<span style="font-size:10px;background:var(--a3);color:var(--a0);border-radius:8px;padding:1px 7px">${pending} pending</span>`:''}
  </div>
  <span style="font-size:12px;font-weight:700;color:var(--g1)">${taka(memberTotal)}</span>
</div>
${items.map(e=>`
<div style="display:flex;align-items:center;gap:8px;padding:6px 14px 6px 36px;border-top:.5px solid var(--line)">
  <span style="font-size:14px;flex-shrink:0">${CICO[e.category]||'📦'}</span>
  <div style="flex:1;min-width:0">
    <span style="font-size:12px;color:var(--ink)">${_e(e.item)}</span>
    ${e.note?`<span style="font-size:10px;color:var(--ink4)"> (${_e(e.note)})</span>`:''}
    <span style="font-size:10px;color:var(--ink4);margin-left:6px">${e.date||''}</span>
    ${e.autoDeposit?`<span style="font-size:9px;background:var(--g7);color:var(--g1);border-radius:4px;padding:1px 5px;margin-left:4px">${t('bazar_to_deposit_tag')}</span>`:''}
  </div>
  <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
    <span style="font-family:var(--mono);font-size:12px;font-weight:700">${taka(e.amount)}</span>
    ${_badge(e.status)}
    ${canApprove&&e.status==='pending'?`
      <button class="btn btn-xs btn-p" data-approve="${e.id}">✓</button>
      <button class="btn btn-xs btn-danger" data-reject="${e.id}">✗</button>`:''}
    ${isAdmin?`<button class="btn btn-xs btn-ghost" data-delete="${e.id}">🗑</button>`:''}
  </div>
</div>`).join('')}
</div>`;
    }).join('');
  } else {
    content.innerHTML=`<div style="overflow-x:auto"><table class="dt">
<thead><tr>
  <th class="tl">${t('lbl_date')}</th><th class="tl">${t('lbl_category')}</th><th class="tl">${t('lbl_item')}</th>
  <th>${t('lbl_amount_short')}</th><th>Deposit</th><th>${t('col_status')}</th>
  ${canApprove?`<th>${t('col_action')}</th>`:''}
</tr></thead>
<tbody>
${_expenses.map(e=>`<tr>
  <td class="tl">${e.date||'—'}</td>
  <td class="tl">${CICO[e.category]||''} ${_e(catLabel(e.category))}</td>
  <td class="tl">${_e(e.item||'')}${e.note?`<br><span style="font-size:10px;color:var(--ink4)">${_e(e.note)}</span>`:''}</td>
  <td style="font-weight:700;font-family:var(--mono)">${taka(e.amount)}</td>
  <td style="text-align:center">${e.autoDeposit?'<span style="color:var(--g1)">✓</span>':'—'}</td>
  <td>${_badge(e.status)}</td>
  ${canApprove?`<td><div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap">
    ${e.status==='pending'?`
      <button class="btn btn-xs btn-p" data-approve="${e.id}">✓</button>
      <button class="btn btn-xs btn-danger" data-reject="${e.id}">✗</button>`:''}
    ${isAdmin?`<button class="btn btn-xs btn-ghost" data-delete="${e.id}">🗑</button>`:''}
  </div></td>`:''}
</tr>`).join('')}
</tbody></table></div>`;
  }
}

function _badge(s){
  if(s==='approved') return `<span class="badge b-green" style="font-size:9px;white-space:nowrap">${t('badge_approved')}</span>`;
  if(s==='rejected') return `<span class="badge b-red" style="font-size:9px;white-space:nowrap">${t('badge_rejected')}</span>`;
  return `<span class="badge b-amber" style="font-size:9px;white-space:nowrap">${t('badge_pending')}</span>`;
}

async function _add(root){
  const date   = root.querySelector('#bz-date')?.value;
  const cat    = root.querySelector('#bz-cat')?.value;
  const item   = root.querySelector('#bz-item')?.value.trim();
  const amount = parseFloat(root.querySelector('#bz-amount')?.value)||0;
  const note   = root.querySelector('#bz-note')?.value.trim();
  // ✅ Auto-deposit controlled by mess settings (not per-bazar toggle)
  const autoDep= _ctx.messSettings?.autoDeposit !== false;

  if(!date||!item||!amount){ toast(t('bazar_fields_required'),'er'); return; }

  const isCoAdmin=['mess-admin','mess-co-admin'].includes(_ctx.myMessRole);
  const status=isCoAdmin?'approved':'pending';

  try {
    // Add expense
    await addDoc(collection(db,'messes',_ctx.messId,'expenses'), {
      date, category:cat, item, amount, note:note||'',
      addedBy:_ctx.profile.uid, addedByName:_ctx.profile.name||'',
      status, autoDeposit: autoDep,
      createdAt:serverTimestamp()
    });

    // ✅ Auto-deposit: যে বাজার করেছে তার নামে deposit যোগ করো
    if(autoDep){
      await addDoc(collection(db,'messes',_ctx.messId,'deposits'), {
        memberId:   _ctx.profile.uid,
        memberName: _ctx.profile.name||_ctx.profile.email||'',
        date, amount,
        note:       tf('bazar_deposit_note_prefix',{item}),
        addedBy:    _ctx.profile.uid,
        status:     isCoAdmin ? 'approved' : 'pending',
        autoFromBazar: true,
        createdAt:  serverTimestamp()
      });
      toast(tf('bazar_and_deposit_added',{amt:taka(amount)}),'ok');
    } else {
      toast(t('bazar_added'),'ok');
    }

    root.querySelector('#bz-item').value='';
    root.querySelector('#bz-amount').value='';
    root.querySelector('#bz-note').value='';
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err){ toast(t('error_prefix')+err.message,'er'); }
}

async function _approve(root,id){
  try {
    const batchId = newBatchId();
    const exp=_expenses.find(e=>e.id===id);
    await updateDoc(doc(db,'messes',_ctx.messId,'expenses',id),
      {status:'approved',approvedBy:_ctx.profile.uid,approvedAt:serverTimestamp()});
    if (exp) _logExpense('bazar.approve','update',id,
      {status:exp.status, approvedBy:exp.approvedBy??null, approvedAt:exp.approvedAt??null},
      {status:'approved'}, batchId);

    // Also approve linked auto-deposit
    if(exp?.autoDeposit){
      const dSnap=await getDocs(query(
        collection(db,'messes',_ctx.messId,'deposits'),
        where('autoFromBazar','==',true),
        where('addedBy','==',exp.addedBy),
        where('date','==',exp.date),
        where('status','==','pending')
      ));
      for(const d of dSnap.docs){
        if(Math.abs(parseFloat(d.data().amount)-parseFloat(exp.amount))<0.01){
          const before = { status:d.data().status, approvedBy:d.data().approvedBy??null, approvedAt:d.data().approvedAt??null };
          await updateDoc(d.ref,{status:'approved',approvedBy:_ctx.profile.uid,approvedAt:serverTimestamp()});
          _logLinkedDeposit('deposit.approve','update',d.id,before,{status:'approved'},batchId);
        }
      }
    }

    toast(t('toast_approved'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err){ toast(t('error_prefix')+err.message,'er'); }
}

async function _reject(root,id){
  try {
    const exp=_expenses.find(e=>e.id===id);
    await updateDoc(doc(db,'messes',_ctx.messId,'expenses',id),{status:'rejected'});
    if (exp) _logExpense('bazar.reject','update',id,{status:exp.status},{status:'rejected'});
    toast(t('toast_rejected'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err){ toast(t('error_prefix')+err.message,'er'); }
}

async function _delete(root,id){
  if(!window.confirm(t('confirm_delete'))) return;
  try {
    const exp=_expenses.find(e=>e.id===id);
    await deleteDoc(doc(db,'messes',_ctx.messId,'expenses',id));
    if (exp) { const { id:_omit, ...data } = exp; _logExpense('bazar.delete','delete',id,data,null); }
    toast(t('toast_deleted'),'ok');
    invalidateMessDataCache(_ctx.messId);
    await _load(root);
  } catch(err){ toast(t('error_prefix')+err.message,'er'); }
}

