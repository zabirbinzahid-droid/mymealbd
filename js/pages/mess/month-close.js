// month-close.js — v11: data lock enforced, currentProfile import fixed

import { db } from '../../firebase.js';
import { toast, ld, uld, taka, takaF, pad, moName, monthDateRange, escapeHtml as _e, t, tf } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { logAction } from '../../activity-log.js';
import { getCachedMonthMeals, getCachedMonthExpenses, getCachedMonthDeposits } from '../../mess-data-cache.js';
import { monthTotals, monthSlotTotals } from '../../meal-schema.js';
import {
  collection, getDocs, doc, setDoc, getDoc,
  query, where, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const TODAY = new Date();
let _ctx={}, _vy=TODAY.getFullYear(), _vm=TODAY.getMonth();

export async function render(root, ctx) {
  _ctx = ctx;

  if (!['mess-admin','mess-co-admin'].includes(ctx.myMessRole)) {
    root.innerHTML = `
<div class="card">
  <div class="cb" style="text-align:center;padding:30px;color:var(--ink3)">
    <div style="font-size:32px;margin-bottom:8px">🔒</div>
    <p>${t('month_close_244')}</p>
  </div>
</div>`;
    return;
  }

  root.innerHTML = `
<div>
  <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
    <button class="btn btn-ghost btn-sm" id="mc-prev">◀</button>
    <span style="font-size:14px;font-weight:700;min-width:130px;text-align:center" id="mc-lbl"></span>
    <button class="btn btn-ghost btn-sm" id="mc-next">▶</button>
    <span style="font-size:10px;color:var(--ink4);margin-left:auto" id="mc-last-updated"></span>
    <button class="btn btn-ghost btn-sm" id="mc-refresh" title="${t('calendar_172')}">🔄</button>
  </div>

  <div id="mc-status-banner" style="margin-bottom:14px"></div>

  <div class="g4" style="margin-bottom:14px">
    <div class="sc sg"><div class="sl">${t('month_close_245')}</div><div class="sv" id="mc-total-meal">—</div></div>
    <div class="sc sa"><div class="sl">${t('month_close_246')}</div><div class="sv" id="mc-rate">—</div><div class="ss">${t('month_close_247')}</div></div>
    <div class="sc sc-blue"><div class="sl">${t('month_close_248')}</div><div class="sv" id="mc-bazar">—</div></div>
    <div class="sc sr"><div class="sl">${t('month_close_249')}</div><div class="sv" id="mc-dep">—</div></div>
  </div>

  <div class="card" style="margin-bottom:14px">
    <div class="ch"><h3>${t('month_close_250')}</h3></div>
    <div class="cb" id="mc-settlement">${t('auth_10')}</div>
  </div>

  <div class="card" style="margin-bottom:14px">
    <div class="ch">
      <h3>${t('month_close_251')}</h3>
      <button class="btn btn-p btn-sm" id="mc-export">📥 Excel</button>
    </div>
    <div style="overflow-x:auto" id="mc-table">${t('auth_10')}</div>
  </div>

  <div id="mc-close-area"></div>
</div>

<style>
.settle-row{display:flex;align-items:center;gap:10px;padding:10px;
  background:var(--r4);border:1px solid var(--r3);border-radius:10px;margin-bottom:8px;flex-wrap:wrap}
.settle-from{font-weight:700;color:var(--r1);font-size:13px}
.settle-to{font-weight:700;color:var(--g1);font-size:13px}
.settle-amt{font-family:var(--mono);font-weight:700;font-size:14px;color:var(--ink);margin-left:auto;flex-shrink:0}
</style>`;

  root.querySelector('#mc-prev').addEventListener('click', ()=>{ _vm--; if(_vm<0){_vm=11;_vy--} _load(root); });
  root.querySelector('#mc-next').addEventListener('click', ()=>{ _vm++; if(_vm>11){_vm=0;_vy++} _load(root); });
  root.querySelector('#mc-refresh').addEventListener('click', ()=> _load(root));
  root.querySelector('#mc-export').addEventListener('click', ()=> _export(root));

  root.querySelector('#mc-lbl').textContent = `${moName(_vm)} ${_vy}`;
  await _load(root);
}

async function _load(root) {
  root.querySelector('#mc-lbl').textContent = `${moName(_vm)} ${_vy}`;
  ld(`${tf('month_close_252',{0:(moName(_vm)),1:(_vy)})}`);

  try {
    const monthStr = `${_vy}-${pad(_vm+1)}`;
    const closeKey = `${_vy}_${pad(_vm+1)}`;

    const closeSnap = await getDoc(doc(db,'messes',_ctx.messId,'monthClose',closeKey));
    const isClosed  = closeSnap.exists();

    // Banner
    const banner = root.querySelector('#mc-status-banner');
    if (banner) {
      banner.innerHTML = isClosed
        ? `<div style="background:var(--g7);border:1px solid var(--g5);border-radius:10px;
            padding:10px 14px;display:flex;align-items:center;gap:10px">
            <span style="font-size:20px">✅</span>
            <div>
              <p style="font-size:13px;font-weight:700;color:var(--g1)">${tf('month_close_253',{0:(moName(_vm)),1:(_vy)})}</p>
              <p style="font-size:11px;color:var(--ink3)">${tf('month_close_254',{0:(_e(closeSnap.data().closedByName||'Admin'))})}</p>
              <p style="font-size:11px;color:var(--r1);margin-top:4px;font-weight:600">
                ${t('month_close_255')}
              </p>
            </div>
          </div>`
        : `<div style="background:var(--a4);border:1px solid var(--a3);border-radius:10px;
            padding:10px 14px;font-size:12px;color:var(--a0)">
            ${t('month_close_256')}
          </div>`;
    }

    // If closed, load from saved snapshot
    if (isClosed) {
      const saved = closeSnap.data();
      const _sv=(id,v)=>{ const el=root.querySelector('#'+id); if(el) el.textContent=v; };
      _sv('mc-total-meal', saved.grandMeals||0);
      _sv('mc-rate',  takaF(saved.mealRate||0));
      _sv('mc-bazar', taka(saved.totalBazar||0));
      _sv('mc-dep',   taka(saved.totalDep||0));

      const settleEl = root.querySelector('#mc-settlement');
      if (settleEl) {
        settleEl.innerHTML = (saved.settlements||[]).length
          ? saved.settlements.map(s=>`
<div class="settle-row">
  <span class="settle-from">😟 ${_e(s.from)}</span>
  <span style="color:var(--ink3)">→</span>
  <span class="settle-to">😊 ${_e(s.to)}</span>
  <span class="settle-amt">${takaF(s.amount)}</span>
</div>`).join('')
          : `<p style="color:var(--g1);font-weight:600">${t('month_close_257')}</p>`;
      }

      const tableEl = root.querySelector('#mc-table');
      if (tableEl) {
        const slotsNow = saved.slots || _ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
        tableEl.innerHTML = _mcSummaryHtml(
          (saved.memberSummary||[]).map(m=>({
            name:m.name, all:m.meals, guest:m.guest||0, slotTotals:m.slotTotals,
            cost:m.cost, dep:m.dep, balance:m.balance,
          })), slotsNow, null);
      }
      root._mcData = { ...saved, memberData: saved.memberSummary||[], settlements: saved.settlements||[] };
      root.querySelector('#mc-close-area').innerHTML = '';
      return;
    }

    // Not closed — load fresh
    const members  = await getCachedMembers(_ctx.messId, { force:true });
    const [mealsByUid, expAll, depAll] = await Promise.all([
      getCachedMonthMeals(_ctx.messId, _vy, _vm, members.map(m=>m.uid), { force:true }),
      getCachedMonthExpenses(_ctx.messId, _vy, _vm, { force:true }),
      getCachedMonthDeposits(_ctx.messId, _vy, _vm, { force:true }),
    ]);
    const expSnap = expAll.filter(e=>e.status==='approved');
    const depSnap = depAll.filter(d=>d.status==='approved');

    let totalBazar=0, totalDep=0;
    expSnap.forEach(d=>{ if(d.date?.startsWith(monthStr)) totalBazar+=parseFloat(d.amount)||0; });
    depSnap.forEach(d=>{ if(d.date?.startsWith(monthStr)) totalDep+=parseFloat(d.amount)||0; });

    const slots = _ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
    let grandMeals=0;
    const memberData = members.map(m=>{
      const { slotCount:ml, guestCount:gl, total:all } = monthTotals(mealsByUid[m.uid]);
      grandMeals+=all;
      const dep=depSnap.filter(d=>d.memberId===m.uid&&d.date?.startsWith(monthStr))
        .reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
      const slotTotals = monthSlotTotals(mealsByUid[m.uid], slots.length);
      return {...m, meals:ml, guest:gl, all, dep, slotTotals};
    });

    const rate=grandMeals>0 ? totalBazar/grandMeals : 0;
    memberData.forEach(m=>{ m.cost=m.all*rate; m.balance=m.dep-m.cost; });

    const _sv=(id,v)=>{ const el=root.querySelector('#'+id); if(el) el.textContent=v; };
    _sv('mc-total-meal', grandMeals);
    _sv('mc-rate',  takaF(rate));
    _sv('mc-bazar', taka(totalBazar));
    _sv('mc-dep',   taka(totalDep));

    const settlements = _calcSettlements(memberData);
    const settleEl    = root.querySelector('#mc-settlement');
    if (settleEl) {
      settleEl.innerHTML = settlements.length
        ? settlements.map(s=>`
<div class="settle-row">
  <span class="settle-from">😟 ${_e(s.from)}</span>
  <span style="color:var(--ink3)">${t('month_close_258')}</span>
  <span class="settle-to">😊 ${_e(s.to)}</span>
  <span class="settle-amt">${takaF(s.amount)}</span>
</div>`).join('')
        : `<p style="color:var(--g1);font-size:13px;font-weight:600">${t('month_close_259')}</p>`;
    }

    const tableEl = root.querySelector('#mc-table');
    if (tableEl) {
      tableEl.innerHTML = _mcSummaryHtml(
        memberData.map(m=>({
          name:m.name||m.email, all:m.all, guest:m.guest, slotTotals:m.slotTotals,
          cost:m.cost, dep:m.dep, balance:m.balance,
        })), slots, { grandMeals, totalBazar, totalDep });
    }

    root._mcData = { memberData, rate, totalBazar, totalDep, grandMeals, settlements, slots };

    const closeArea = root.querySelector('#mc-close-area');
    if (closeArea) {
      closeArea.innerHTML = `
<div class="card" style="border-color:var(--r3)">
  <div class="ch"><h3 style="color:var(--r1)">${t('month_close_260')}</h3></div>
  <div class="cb">
    <p style="font-size:12px;color:var(--ink3);margin-bottom:12px;line-height:1.6">
      ${t('month_close_261')}
      <strong style="color:var(--r1)">${t('month_close_262')}</strong>
      ${t('month_close_263')}
    </p>
    <button class="btn btn-danger btn-sm" id="mc-close-btn">
      ${tf('month_close_264',{0:(moName(_vm)),1:(_vy)})}
    </button>
  </div>
</div>`;
      root.querySelector('#mc-close-btn').addEventListener('click', ()=>
        _closeMonth(root, memberData, rate, totalBazar, totalDep, grandMeals, settlements)
      );
    }

  } catch(err) {
    toast(''+t('month_close_265')+' '+err.message,'er');
    console.error(err);
  } finally { uld(); }
}

// সদস্যওয়ার হিসাবের টেবিল — প্রতি বেলার মিল (গেস্টসহ) আলাদা কলামে, গেস্ট আলাদা কলামে নয়
// (পুরনো সমাপ্ত মাসে বেলার তথ্য না থাকলে শুধু মোট মিল দেখায়)
function _mcSummaryHtml(rows, slots, foot) {
  const hasSlots = slots.length>0 && rows.length>0 &&
    rows.every(m=>Array.isArray(m.slotTotals) && m.slotTotals.length===slots.length);
  return `
<table class="dt">
<thead><tr>
  <th class="tl">${t('members_222')}</th>${hasSlots ? slots.map(x=>`<th>${_e(x)}</th>`).join('') : ''}<th>${t('month_close_245')}</th>
  <th>${t('month_close_266')}</th><th>${t('month_close_267')}</th><th>${t('month_close_268')}</th>
</tr></thead>
<tbody>
${rows.map(m=>`<tr>
  <td class="tl" style="font-weight:600">${_e(m.name||'')}</td>
  ${hasSlots ? slots.map((_,i)=>`<td>${m.slotTotals[i]||'—'}</td>`).join('') : ''}
  <td style="font-weight:700">${m.all}${m.guest>0?`<div style="font-size:10px;font-weight:400;color:var(--ink3)">${tf('bua_view_167',{0:(m.guest)})}</div>`:''}</td>
  <td style="font-family:var(--mono)">${takaF(m.cost)}</td>
  <td style="font-family:var(--mono)">${taka(m.dep)}</td>
  <td style="font-weight:700;font-family:var(--mono);color:${m.balance>=0?'var(--g1)':'var(--r1)'}">
    ${takaF(m.balance)}
  </td>
</tr>`).join('')}
${foot ? `<tr class="tf">
  <td class="tl">${t('calendar_189')}</td>${hasSlots ? slots.map((_,i)=>`<td>${rows.reduce((a,m)=>a+(m.slotTotals[i]||0),0)||'—'}</td>`).join('') : ''}<td>${foot.grandMeals}</td>
  <td>${takaF(foot.totalBazar)}</td><td>${taka(foot.totalDep)}</td>
  <td style="color:${foot.totalDep-foot.totalBazar>=0?'var(--g1)':'var(--r1)'}">
    ${takaF(foot.totalDep-foot.totalBazar)}
  </td>
</tr>` : ''}
</tbody>
</table>`;
}

function _calcSettlements(members) {
  const bal = members.map(m=>({name:m.name||m.email, bal:m.balance}));
  const debts = bal.filter(m=>m.bal<-0.01).sort((a,b)=>a.bal-b.bal);
  const creds = bal.filter(m=>m.bal>0.01).sort((a,b)=>b.bal-a.bal);
  const res=[]; let di=0,ci=0;
  while(di<debts.length&&ci<creds.length){
    const d=debts[di], c=creds[ci];
    const amt=Math.min(Math.abs(d.bal),c.bal);
    if(amt>0.01) res.push({from:d.name,to:c.name,amount:parseFloat(amt.toFixed(2))});
    d.bal+=amt; c.bal-=amt;
    if(Math.abs(d.bal)<0.01)di++;
    if(Math.abs(c.bal)<0.01)ci++;
  }
  return res;
}

async function _closeMonth(root, memberData, rate, totalBazar, totalDep, grandMeals, settlements) {
  if (!window.confirm(`${tf('month_close_269',{0:(moName(_vm)),1:(_vy)})}`)) return;
  ld(t('month_close_270'));
  try {
    const closeKey = `${_vy}_${pad(_vm+1)}`;
    await setDoc(doc(db,'messes',_ctx.messId,'monthClose',closeKey), {
      year:_vy, month:_vm, grandMeals, totalBazar, totalDep, mealRate:rate,
      slots: _ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')],
      memberSummary: memberData.map(m=>({
        uid:m.uid, name:m.name||m.email,
        meals:m.all, guest:m.guest||0, slotTotals:m.slotTotals||[],
        cost:m.cost, dep:m.dep, balance:m.balance
      })),
      settlements,
      closedBy:     _ctx.profile.uid,
      closedByName: _ctx.profile.name||'Admin',
      closedAt:     serverTimestamp(),
    });
    logAction({
      scope:'mess', messId:_ctx.messId, action:'month.close', kind:'create',
      actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:_ctx.myMessRole,
      path:['messes',_ctx.messId,'monthClose',closeKey], before:null,
      after:{year:_vy,month:_vm,grandMeals,totalBazar,totalDep,mealRate:rate},
      undoable:false, note:`${tf('month_close_271',{0:(moName(_vm)),1:(_vy)})}`,
    });
    toast(`${tf('month_close_272',{0:(moName(_vm)),1:(_vy)})}`,'ok');
    await _load(root);
  } catch(err) { toast(''+t('calendar_196')+' '+err.message,'er'); }
  finally { uld(); }
}

function _export(root) {
  if (!window.XLSX) { toast(t('month_close_273'),'er'); return; }
  const d = root._mcData;
  if (!d) { toast(t('month_close_274'),'er'); return; }
  const slots = d.slots || _ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
  const sheet = [
    [`${tf('month_close_275',{0:(moName(_vm)),1:(_vy)})}`],
    [`${tf('month_close_276',{0:(d.grandMeals),1:(takaF(d.mealRate||d.rate)),2:(taka(d.totalBazar)),3:(taka(d.totalDep))})}`],
    [],
    [t('members_222'),...slots,t('month_close_245'),t('month_close_277'),t('month_close_266'),t('month_close_267'),t('month_close_268')],
    ...(d.memberData||[]).map(m=>[m.name||m.email, ...slots.map((_,i)=>(m.slotTotals||[])[i]||0), m.all ?? m.meals, m.guest||0, parseFloat((m.cost||0).toFixed(2)), m.dep||0, parseFloat((m.balance||0).toFixed(2))]),
    [],[t('month_close_278')],[t('month_close_279'),t('month_close_280'),t('month_close_281')],
    ...(d.settlements||[]).map(s=>[s.from,s.to,s.amount]),
  ];
  const wb=window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb,window.XLSX.utils.aoa_to_sheet(sheet),`${moName(_vm)}-${_vy}`);
  window.XLSX.writeFile(wb,`month-close-${moName(_vm)}-${_vy}.xlsx`);
  toast(t('month_close_282'),'ok');
}

