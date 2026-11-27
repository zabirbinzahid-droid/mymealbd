// admin-messes.js — fixed: tree view, members on click, cascade delete

import { db } from '../../firebase.js';
import { currentProfile } from '../../auth.js';
import { toast, ld, uld, formatDate, ini, avColor, escapeHtml as _e } from '../../utils.js';
import { getPlanDueInfoSync, isPlanExpired, getMonthlyPrice } from '../../plan.js';
import { getCachedAppConfig } from '../../app-config-cache.js';
import { getCachedMesses, invalidateMessesCache } from './admin-messes-cache.js';
import { logAction } from '../../activity-log.js';
import {
  collection, getDocs, doc, updateDoc, deleteDoc,
  query, orderBy, writeBatch
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

function _logMess(action, kind, path, before, after, undoable=true, note='') {
  logAction({
    scope:'platform', action, kind,
    actorUid:currentProfile?.uid, actorName:currentProfile?.name||currentProfile?.email||'', actorRole:currentProfile?.platformRole,
    path, before, after, undoable, note,
  });
}

let _all=[], _tab='all', _expanded=new Set(), _cfg={};

export async function render(root) {
  root.innerHTML = `
<div>
  <div class="adp-hd">
    <div><h2 class="adp-h">সব মেস</h2>
    <p class="adp-sub" id="mc">লোড হচ্ছে…</p></div>
    <button class="btn btn-ghost btn-sm" id="m-refresh">🔄 রিফ্রেশ</button>
  </div>
  <div class="adm-tabs" style="flex-wrap:wrap;gap:4px">
    <button class="adm-tab active" data-tab="all">সব</button>
    <button class="adm-tab" data-tab="active">সক্রিয়</button>
    <button class="adm-tab" data-tab="deactive">নিষ্ক্রিয়</button>
    <button class="adm-tab" data-tab="free">🆓 Free</button>
    <button class="adm-tab" data-tab="pro10">⭐ Pro 10</button>
    <button class="adm-tab" data-tab="pro15">⭐⭐ Pro 15</button>
    <button class="adm-tab" data-tab="pro20plus">⭐⭐⭐ কাস্টম</button>
    <button class="adm-tab" data-tab="expired">⚠️ Expired</button>
  </div>
  <input class="inp inp-sm" id="mess-search" placeholder="🔍 নম্বর বা মেসের নাম খুঁজুন…"
    style="margin-bottom:10px;width:100%;max-width:280px"/>
  <div id="mess-list" style="display:flex;flex-direction:column;gap:10px"></div>
</div>

<style>
.mc2{background:#fff;border:1px solid var(--line);border-radius:12px;
  box-shadow:var(--sh);overflow:hidden}
.mc2-hd{padding:12px 14px;display:flex;align-items:center;gap:10px;cursor:pointer;
  transition:background .12s}
.mc2-hd:hover{background:var(--g8)}
.mess-serial{font-size:11px;font-weight:700;color:var(--g3);background:var(--g8);
  border-radius:6px;padding:3px 7px;flex-shrink:0;min-width:28px;text-align:center}
.mc2-ic{width:38px;height:38px;background:var(--g7);border-radius:9px;
  display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0}
.mc2-info{flex:1;min-width:0}
.mc2-info h3{font-size:13px;font-weight:700;color:var(--ink);margin:0;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc2-info p{font-size:11px;color:var(--ink3);margin:2px 0 0}
.mc2-chevron{font-size:12px;color:var(--ink4);transition:transform .2s;flex-shrink:0}
.mc2-chevron.open{transform:rotate(90deg)}
.mc2-body{border-top:1px solid var(--line);padding:12px 14px;display:none}
.mc2-body.open{display:block}
.mc2-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;
  padding-top:10px;border-top:1px solid var(--line)}
/* Tree view */
.tree-member{display:flex;align-items:center;gap:8px;padding:6px 0;
  border-bottom:.5px solid var(--line)}
.tree-member:last-child{border-bottom:none}
.tree-av{width:32px;height:32px;border-radius:50%;flex-shrink:0;overflow:hidden;
  display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}
.tree-av img{width:100%;height:100%;object-fit:cover}
.tree-info{flex:1;min-width:0}
.tree-info p{font-size:12px;font-weight:600;color:var(--ink);margin:0;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tree-info span{font-size:10px;color:var(--ink3)}
.tree-loading{font-size:12px;color:var(--ink3);padding:8px 0}
</style>`;

  root.querySelector('#m-refresh').addEventListener('click', () => _load(root, { force:true }));
  root.querySelector('.adm-tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    _tab = b.dataset.tab;
    root.querySelectorAll('.adm-tab').forEach(x=>x.classList.toggle('active', x.dataset.tab===_tab));
    _render(root);
  });
  root.querySelector('#mess-search')?.addEventListener('input', () => _render(root));

  // Event delegation for mess cards
  root.querySelector('#mess-list').addEventListener('click', e => {
    const tog  = e.target.closest('[data-toggle-status]');
    const del  = e.target.closest('[data-delete]');
    const hd   = e.target.closest('[data-expand]');
    const ep   = e.target.closest('[data-edit-plan]');
    if (tog) { e.stopPropagation(); _toggleStatus(root, tog.dataset.toggleStatus, tog.dataset.status); }
    else if (del) { e.stopPropagation(); _delete(root, del.dataset.delete, del.dataset.name); }
    else if (ep)  { e.stopPropagation(); _editPlan(root, ep.dataset.editPlan, ep.dataset.currentPlan, ep.dataset.currentExpiry, ep.dataset.currentLimit); }
    else if (hd)  { _toggleExpand(root, hd.dataset.expand); }
  });

  await _load(root);
}

async function _load(root, { force=false } = {}) {
  ld('মেস লোড হচ্ছে…');
  try {
    const [all, cfg] = await Promise.all([
      getCachedMesses({ force }),
      getCachedAppConfig({ force }),
    ]);
    _cfg = cfg;
    _all = all.map((m,i)=>({ ...m, serial:i+1 }));
    root.querySelector('#mc').textContent = `মোট ${_all.length}টি মেস`;
    _render(root);
  } catch(err) {
    root.querySelector('#mess-list').innerHTML =
      `<div class="adm-loading">⚠️ ${err.message}</div>`;
  } finally { uld(); }
}

function _render(root) {
  const list = root.querySelector('#mess-list');
  if (!list) return;
  let filtered;
  if (_tab==='all')      filtered = _all;
  else if (_tab==='active' || _tab==='deactive') filtered = _all.filter(m=>m.status===_tab);
  else if (_tab==='expired') filtered = _all.filter(m => isPlanExpired(m));
  else filtered = _all.filter(m=>m.plan===_tab);

  const term = root.querySelector('#mess-search')?.value.trim().toLowerCase() || '';
  if (term) {
    filtered = filtered.filter(m =>
      String(m.serial).includes(term) ||
      (m.name||'').toLowerCase().includes(term) ||
      (m.address||'').toLowerCase().includes(term)
    );
  }

  if (!filtered.length) {
    list.innerHTML = `<div class="adm-loading">${term?'কোনো মিল পাওয়া যায়নি':'কোনো মেস নেই'}</div>`;
    return;
  }

  list.innerHTML = filtered.map(m => {
    const isExpanded = _expanded.has(m.id);
    return `
<div class="mc2" id="mc2-${m.id}">
  <!-- Header — click করলে expand/collapse -->
  <div class="mc2-hd" data-expand="${m.id}">
    <div class="mess-serial">#${m.serial}</div>
    <div class="mc2-ic">🏠</div>
    <div class="mc2-info">
      <h3>${_e(m.name||'অজানা মেস')}</h3>
      <p>${_e(m.address||'—')} · ${m.createdAt?formatDate(m.createdAt):'—'}</p>
    </div>
    <span class="badge ${m.status==='active'?'b-green':'b-red'}" style="font-size:9px;flex-shrink:0">
      ${m.status==='active'?'● সক্রিয়':'○ নিষ্ক্রিয়'}
    </span>
    <span class="mc2-chevron${isExpanded?' open':''}">▶</span>
  </div>

  <!-- Body — expand হলে দেখাবে -->
  <div class="mc2-body${isExpanded?' open':''}" id="mc2-body-${m.id}">
    <p style="font-size:11px;font-weight:700;color:var(--ink3);text-transform:uppercase;
      letter-spacing:.5px;margin-bottom:8px">👥 সদস্য তালিকা</p>
    <div id="mc2-members-${m.id}" class="tree-loading">লোড হচ্ছে…</div>

    <!-- Plan info + date edit -->
    <div style="margin-bottom:10px;padding:10px;background:var(--g8);border-radius:8px;border:1px solid var(--g6)">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div>
          <p style="font-size:11px;font-weight:700;color:var(--ink3);margin-bottom:4px">💳 প্ল্যান</p>
          <span class="badge" style="font-size:10px;${isPlanExpired(m)?'background:#fef3c7;color:#92400e':m.plan&&m.plan!=='free'?'background:#e7f3e7;color:#146b40':'background:#f0f7f2;color:#4a7055'}">
            ${_planLabel(m)}
          </span>${_dueLabel(m)}
          ${m.plan==='paid'&&m.planExpiry?`
          <span style="font-size:11px;color:var(--ink3);margin-left:8px">
            মেয়াদ: <strong>${m.planExpiry?.toDate?m.planExpiry.toDate().toLocaleDateString('bn-BD'):m.planExpiry||'—'}</strong>
          </span>`:''}
        </div>
        <button class="btn btn-xs btn-ghost" data-edit-plan="${m.id}"
          data-current-plan="${m.plan||'free'}"
          data-current-limit="${m.customMemberLimit||''}"
          data-current-expiry="${m.planExpiry?.toDate?m.planExpiry.toDate().toISOString().split('T')[0]:(m.planExpiry||'')}">
          ✏️ প্ল্যান সম্পাদনা
        </button>
      </div>
    </div>

    <div class="mc2-actions">
      <button class="btn btn-sm ${m.status==='active'?'btn-amber':'btn-ghost'}"
        data-toggle-status="${m.id}" data-status="${m.status}">
        ${m.status==='active'?'⏸ নিষ্ক্রিয়':'▶ সক্রিয়'}
      </button>
      <button class="btn btn-sm btn-danger"
        data-delete="${m.id}" data-name="${_e(m.name||'')}">
        🗑 মুছুন
      </button>
    </div>
  </div>
</div>`;
  }).join('');

  // Auto-load expanded messes members
  _expanded.forEach(id => {
    if (filtered.find(m=>m.id===id)) _loadMembers(id);
  });
}

async function _toggleExpand(root, messId) {
  const body    = document.getElementById(`mc2-body-${messId}`);
  const chevron = document.querySelector(`#mc2-${messId} .mc2-chevron`);
  if (!body) return;

  if (_expanded.has(messId)) {
    _expanded.delete(messId);
    body.classList.remove('open');
    if (chevron) chevron.classList.remove('open');
  } else {
    _expanded.add(messId);
    body.classList.add('open');
    if (chevron) chevron.classList.add('open');
    await _loadMembers(messId);
  }
}

async function _loadMembers(messId) {
  const el = document.getElementById(`mc2-members-${messId}`);
  if (!el) return;
  el.innerHTML = '<p class="tree-loading">সদস্য লোড হচ্ছে…</p>';
  try {
    const snap = await getDocs(query(
      collection(db,'messes',messId,'members'), orderBy('joinedAt')
    ));
    const members = snap.docs.map(d=>({uid:d.id,...d.data()}));
    if (!members.length) {
      el.innerHTML = '<p class="tree-loading">কোনো সদস্য নেই</p>';
      return;
    }
    const roleLabel = {
      'mess-admin':    '🔑 অ্যাডমিন',
      'mess-co-admin': '🛡 কো-অ্যাডমিন',
      'member':        '👤 সদস্য',
    };
    el.innerHTML = `
<div style="margin-bottom:6px;font-size:11px;color:var(--ink3)">
  মোট ${members.length}জন সদস্য
</div>
${members.map(m=>{
  const av = m.avatar
    ? `<img src="${_e(m.avatar)}" alt=""/>`
    : `<span>${ini(m.name||m.email)}</span>`;
  return `
<div class="tree-member">
  <div class="tree-av ${m.avatar?'':avColor(m.name||m.email)}">${av}</div>
  <div class="tree-info">
    <p>${_e(m.name||'—')}</p>
    <span>${_e(m.email||'—')} · ${roleLabel[m.role]||m.role}</span>
  </div>
  <span class="badge ${m.role==='mess-admin'?'b-green':m.role==='mess-co-admin'?'b-blue':'b-muted'}"
    style="font-size:9px">${roleLabel[m.role]||m.role}</span>
</div>`;
}).join('')}`;
  } catch(err) {
    el.innerHTML = `<p class="tree-loading" style="color:var(--r1)">লোড ব্যর্থ</p>`;
  }
}

async function _toggleStatus(root, id, cur) {
  const next = cur==='active' ? 'deactive' : 'active';
  try {
    await updateDoc(doc(db,'messes',id), {status:next});
    _logMess('platform.messStatus','update',['messes',id], {status:cur}, {status:next},
      true, _all.find(x=>x.id===id)?.name||'');
    const m = _all.find(x=>x.id===id);
    if (m) m.status = next;
    invalidateMessesCache();
    _render(root);
    toast(`মেস ${next==='active'?'সক্রিয়':'নিষ্ক্রিয়'} হয়েছে`, 'ok');
  } catch(err) { toast('ব্যর্থ: '+err.message,'er'); }
}

async function _delete(root, id, name) {
  if (!window.confirm(`"${name}" মেস মুছে ফেলবেন?\nসব সদস্য অপেক্ষমাণ হয়ে যাবে।`)) return;
  ld('মুছে ফেলা হচ্ছে…');
  try {
    const membersSnap = await getDocs(collection(db,'messes',id,'members'));
    const batch = writeBatch(db);
    membersSnap.docs.forEach(d => {
      batch.update(doc(db,'users',d.id), { currentMessId:null, status:'pending' });
    });
    batch.delete(doc(db,'messes',id));
    await batch.commit();
    _logMess('platform.messDelete','delete',['messes',id], { name, memberCount:membersSnap.size }, null,
      false, `"${name}" — এই কাজ আনডু করা যায় না`);
    _all = _all.filter(m=>m.id!==id);
    _expanded.delete(id);
    invalidateMessesCache();
    root.querySelector('#mc').textContent = `মোট ${_all.length}টি মেস`;
    _render(root);
    toast('মেস মুছে ফেলা হয়েছে','ok');
  } catch(err) { toast('মুছতে ব্যর্থ: '+err.message,'er'); }
  finally { uld(); }
}

async function _editPlan(root, messId, currentPlan, currentExpiry, currentCustomLimit) {
  document.getElementById('__plan-modal')?.remove();
  const mo = document.createElement('div');
  mo.id = '__plan-modal';
  mo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px';
  mo.innerHTML = `
<div style="background:#fff;border-radius:16px;padding:22px;max-width:360px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.2)">
  <h3 style="font-size:15px;font-weight:700;margin-bottom:16px;color:#0a180e">💳 প্ল্যান সম্পাদনা</h3>
  <div style="margin-bottom:12px">
    <label style="font-size:11px;font-weight:700;color:#4a7055;text-transform:uppercase;display:block;margin-bottom:5px">প্ল্যান</label>
    <select class="inp inp-sm" id="__plan-sel">
      <option value="free"      ${!currentPlan||currentPlan==='free'?'selected':''}>🆓 Free (Trial)</option>
      <option value="pro10"     ${currentPlan==='pro10'?'selected':''}>⭐ Pro 10</option>
      <option value="pro15"     ${currentPlan==='pro15'?'selected':''}>⭐⭐ Pro 15</option>
      <option value="pro20plus" ${currentPlan==='pro20plus'?'selected':''}>⭐⭐⭐ কাস্টম</option>
    </select>
    <p style="font-size:12px;font-weight:700;color:#146b40;margin-top:6px" id="__plan-price-hint"></p>
  </div>
  <div style="margin-bottom:16px">
    <label style="font-size:11px;font-weight:700;color:#4a7055;text-transform:uppercase;display:block;margin-bottom:5px">প্রো মেয়াদ শেষ তারিখ</label>
    <input class="inp inp-sm" type="date" id="__plan-expiry" value="${currentExpiry||''}"/>
    <p style="font-size:11px;color:#8aaa90;margin-top:4px">ফ্রি প্ল্যানে খালি রাখুন</p>
  </div>
  <div id="__plan-custom-limit-wrap" style="margin-bottom:16px;${currentPlan==='pro20plus'?'':'display:none'}">
    <label style="font-size:11px;font-weight:700;color:#b45309;text-transform:uppercase;display:block;margin-bottom:5px">কাস্টম সদস্য সীমা (কাস্টম প্ল্যান)</label>
    <input class="inp inp-sm" type="number" id="__plan-custom-limit" min="1" value="${currentCustomLimit||20}"/>
    <p style="font-size:11px;color:#8aaa90;margin-top:4px">এই মেসের জন্য নির্দিষ্ট সদস্য সীমা</p>
  </div>
  <div style="display:flex;gap:8px">
    <button id="__plan-cancel" class="btn btn-ghost" style="flex:1">বাতিল</button>
    <button id="__plan-save" class="btn btn-p" style="flex:1">✓ সংরক্ষণ করুন</button>
  </div>
</div>`;
  document.body.appendChild(mo);

  const close = () => mo.remove();
  mo.querySelector('#__plan-cancel').addEventListener('click', close);
  mo.addEventListener('click', e=>{ if(e.target===mo) close(); });

  const _refreshPriceHint = () => {
    const plan = mo.querySelector('#__plan-sel').value;
    const hint = mo.querySelector('#__plan-price-hint');
    if (!hint) return;
    if (plan === 'free') { hint.textContent = '🆓 বিনামূল্যে'; return; }
    const limit = plan==='pro20plus'
      ? (parseInt(mo.querySelector('#__plan-custom-limit')?.value)||currentCustomLimit||20)
      : null;
    const price = getMonthlyPrice(plan, { customMemberLimit: limit }, _cfg);
    hint.textContent = `৳${price} / মাস (১ মাসের মূল্য)`;
  };
  _refreshPriceHint();

  mo.querySelector('#__plan-sel').addEventListener('change', e=>{
    const wrap = mo.querySelector('#__plan-custom-limit-wrap');
    if (wrap) wrap.style.display = e.target.value==='pro20plus' ? '' : 'none';
    _refreshPriceHint();
  });
  mo.querySelector('#__plan-custom-limit')?.addEventListener('input', _refreshPriceHint);

  mo.querySelector('#__plan-save').addEventListener('click', async ()=>{
    const plan   = mo.querySelector('#__plan-sel').value;
    const expiry = mo.querySelector('#__plan-expiry').value;
    const customLimit = plan==='pro20plus'
      ? parseInt(mo.querySelector('#__plan-custom-limit')?.value)||20
      : null;
    const btn    = mo.querySelector('#__plan-save');
    btn.disabled=true; btn.textContent='সেভ হচ্ছে…';
    try {
      const { Timestamp, updateDoc:upd, doc:fDoc, deleteField } =
        await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
      const m0 = _all.find(x=>x.id===messId);
      const before = {
        plan: m0?.plan||'free',
        planExpiry: m0?.planExpiry ? (m0.planExpiry.toDate?m0.planExpiry.toDate().toISOString():m0.planExpiry) : null,
        customMemberLimit: m0?.customMemberLimit ?? null,
      };
      const data = { plan };
      // ✅ ফিক্স: আগে 'paid' এর সাথে তুলনা করা হতো যা কখনো মিলত না (plan এর মান
      //    আসলে pro10/pro15/pro20plus/free) — ফলে Pro plan-এ মেয়াদ সেভই হতো না।
      if (plan!=='free' && expiry) {
        data.planExpiry = Timestamp.fromDate(new Date(expiry + 'T23:59:59'));
      } else if (plan==='free') {
        data.planExpiry = deleteField();
      }
      // ✅ Custom Plan সদস্য সীমা — অন্য plan এ সরিয়ে গেলে ফিল্ডটা মুছে দেওয়া হয়
      if (plan==='pro20plus') data.customMemberLimit = customLimit;
      else data.customMemberLimit = deleteField();
      await upd(fDoc(db,'messes',messId), data);
      _logMess('platform.messPlan','update',['messes',messId], before,
        { plan, planExpiry: data.planExpiry instanceof Timestamp ? expiry : null, customMemberLimit: plan==='pro20plus'?customLimit:null },
        true, m0?.name||'');
      const m = _all.find(x=>x.id===messId);
      if (m) {
        m.plan=plan;
        m.planExpiry = (plan!=='free'&&expiry) ? new Date(expiry) : null;
        m.customMemberLimit = plan==='pro20plus' ? customLimit : null;
      }
      invalidateMessesCache();
      toast('প্ল্যান আপডেট হয়েছে ✓','ok');
      close();
      _render(root);
    } catch(err) {
      toast('ব্যর্থ: '+err.message,'er');
      console.error(err);
      btn.disabled=false; btn.textContent='✓ সংরক্ষণ করুন';
    }
  });
}

function _planLabel(m) {
  const plan = m.plan||'free';
  if (isPlanExpired(m)) return '⚠️ Expired';
  if (plan==='pro10')     return '⭐ Pro 10';
  if (plan==='pro15')     return '⭐⭐ Pro 15';
  if (plan==='pro20plus') return `⭐⭐⭐ কাস্টম${m.customMemberLimit?` (${m.customMemberLimit} জন)`:''}`;
  return '🆓 Free';
}

function _dueLabel(m) {
  const info = getPlanDueInfoSync(m, _cfg);
  if (!info.isExpired || !info.dueAmount) return '';
  return `<span style="font-size:10px;font-weight:700;color:#dc2626;background:#fee2e2;
    padding:2px 7px;border-radius:8px;margin-left:6px">
    ৳${info.dueAmount} বকেয়া (${info.monthsOverdue} মাস)
  </span>`;
}



