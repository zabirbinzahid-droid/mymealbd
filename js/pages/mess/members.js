// members.js — fixed: EmailJS invite email, invite delete, link copy

import { db } from '../../firebase.js';
import { getMemberLimit } from '../../plan.js';
import { toast, ld, uld, formatDate, ini, avColor, t, tf, escapeHtml as _e } from '../../utils.js';
import { invalidateMembersCache } from '../../members-cache.js';
import { EMAILJS_PUBLIC_KEY, EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID } from '../../emailjs-config.js';
import { logAction, newBatchId } from '../../activity-log.js';
import {
  collection, getDocs, doc, query, orderBy, setDoc,
  where, writeBatch, serverTimestamp, getDoc, deleteDoc, updateDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// ✅ Member-level অ্যাকশনগুলো শুধু mess-admin থেকেই হয় (এই ফাইলের সব write
// isAdmin গেট করা), তাই role চেক ছাড়াই লগ করা যায়।
function _logMember(action, kind, path, before, after, batchId, note='') {
  logAction({
    scope:'mess', messId:_ctx.messId, action, kind,
    actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:_ctx.myMessRole,
    path, before, after, batchId, note,
  });
}

let _ctx={}, _members=[], _invites=[];

// EmailJS SDK লোড
let _ejsReady = false;
async function _loadEmailJS() {
  if (_ejsReady) return true;
  if (window.emailjs) { window.emailjs.init(EMAILJS_PUBLIC_KEY); _ejsReady=true; return true; }
  return new Promise(res => {
    const s  = document.createElement('script');
    s.src    = 'https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js';
    s.onload = () => {
      window.emailjs.init(EMAILJS_PUBLIC_KEY);
      _ejsReady = true;
      res(true);
    };
    s.onerror = () => res(false);
    document.head.appendChild(s);
  });
}

// ✅ Consistent key format
const _invKey = email => email.toLowerCase().replace(/\./g,'_').replace(/@/g,'_at_');

export async function render(root, ctx) {
  _ctx = ctx;
  const isAdmin = ctx.myMessRole==='mess-admin';

  root.innerHTML = `
<div>
  <div class="ptit">${t('members_title')}</div>
  <div class="psub" id="mem-count">${t('loading')}</div>

  ${isAdmin ? `
  <!-- Invite form -->
  <div class="card" style="margin-bottom:14px">
    <div class="ch"><h3>${t('members_invite_title')}</h3></div>
    <div class="cb">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        <div class="field" style="flex:2;min-width:180px;margin:0">
          <label class="lbl">${t('lbl_gmail_required')}</label>
          <input class="inp inp-sm" id="inv-email" type="email" placeholder="example@gmail.com"/>
        </div>
        <div class="field" style="flex:1;min-width:130px;margin:0">
          <label class="lbl">${t('lbl_role')}</label>
          <select class="inp inp-sm" id="inv-role">
            <option value="member">${t('role_member')}</option>
            <option value="mess-co-admin">${t('role_coadmin')}</option>
            <option value="bua">${t('role_bua_desc')}</option>
          </select>
        </div>
        <button class="btn btn-p btn-sm" id="inv-btn" style="flex-shrink:0">${t('btn_send_invite')}</button>
      </div>
      <p style="font-size:11px;color:var(--ink4);margin-top:8px">
        ${t('members_invite_note')}
      </p>
    </div>
  </div>

  <!-- Invite result -->
  <div id="inv-result-box" class="card" style="margin-bottom:14px;display:none;border-color:var(--g4)">
    <div class="ch"><h3>${t('members_invite_sent_title')}</h3></div>
    <div class="cb">
      <div id="inv-email-status" style="margin-bottom:10px;font-size:12px"></div>
      <label class="lbl">${t('lbl_invite_link')}</label>
      <div style="display:flex;gap:8px;align-items:center">
        <input class="inp inp-sm" id="inv-link-inp" readonly
          style="font-size:11px;font-family:var(--mono);background:#f8fdf8;flex:1"/>
        <button class="btn btn-p btn-sm" id="inv-copy-btn">${t('btn_copy')}</button>
      </div>
    </div>
  </div>

  <!-- Pending invites -->
  <div class="card" style="margin-bottom:14px">
    <div class="ch">
      <h3>${t('members_pending_invites_title')}</h3>
      <button class="btn btn-ghost btn-sm" id="inv-refresh">🔄</button>
    </div>
    <div id="inv-list" class="cb">${t('loading')}</div>
  </div>` : ''}

  <!-- Member list -->
  <div class="card">
    <div class="ch">
      <h3>${t('members_all_title')}</h3>
      <input class="inp inp-sm" id="mem-search" placeholder="${t('members_search_placeholder')}"
        style="width:auto;max-width:220px"/>
    </div>
    <div id="mem-list">${t('loading')}</div>
  </div>
</div>

<style>
.mem-row{display:flex;align-items:center;gap:8px 12px;padding:10px 14px;
  border-bottom:.5px solid var(--line);flex-wrap:wrap}
.mem-serial{font-size:11px;font-weight:700;color:var(--g3);background:var(--g8);
  border-radius:6px;padding:3px 7px;flex-shrink:0;min-width:28px;text-align:center}
.mem-row:last-child{border-bottom:none}
.mem-av{width:40px;height:40px;border-radius:50%;flex-shrink:0;display:flex;
  align-items:center;justify-content:center;font-size:15px;font-weight:700;overflow:hidden}
.mem-av img{width:100%;height:100%;object-fit:cover}
.mem-info{flex:1 1 140px;min-width:0}
.mem-info h3{font-size:13px;font-weight:600;color:var(--ink);margin:0;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mem-info p{font-size:11px;color:var(--ink3);margin:2px 0 0}
.mem-controls{display:flex;gap:8px;flex-wrap:wrap;align-items:center;flex-basis:100%;
  padding-left:52px}
@media(min-width:640px){.mem-controls{flex-basis:auto;padding-left:0;margin-left:auto}}
.inv-row{display:flex;align-items:center;justify-content:space-between;
  gap:8px;padding:8px 0;border-bottom:.5px solid var(--line);flex-wrap:wrap}
.inv-row:last-child{border-bottom:none}
</style>`;

  root.querySelector('#inv-btn')?.addEventListener('click', () => _invite(root));
  root.querySelector('#inv-copy-btn')?.addEventListener('click', () => _copyLink(root));
  root.querySelector('#inv-refresh')?.addEventListener('click', () => _loadInvites(root));
  root.querySelector('#mem-list')?.addEventListener('click', async e => {
    const rm   = e.target.closest('[data-remove]');
    const save = e.target.closest('.role-save-btn');
    if (rm)   { _remove(root, rm.dataset.remove); return; }
    if (save) { await _changeRole(root, save.dataset.uid); return; }
  });
  root.querySelector('#inv-list')?.addEventListener('click', e => {
    const dl = e.target.closest('[data-del-invite]');
    const lk = e.target.closest('[data-show-link]');
    if (dl) _deleteInvite(root, dl.dataset.delInvite);
    if (lk) _showExistingLink(root, lk.dataset.showLink);
  });
  root.querySelector('#mem-list')?.addEventListener('change', e => {
    const cb = e.target.closest('.count-toggle');
    if (cb) _toggleCount(root, cb.dataset.uid, cb.checked);
  });
  root.querySelector('#mem-search')?.addEventListener('input', e => _renderMembers(root, e.target.value));

  await _load(root);
  if (isAdmin) await _loadInvites(root);
}

async function _load(root) {
  ld(t('loading'));
  try {
    const snap = await getDocs(query(collection(db,'messes',_ctx.messId,'members'), orderBy('joinedAt')));
    _members = snap.docs.map((d,i)=>({uid:d.id, serial:i+1, ...d.data()}));

    const countEl = root.querySelector('#mem-count');
    if (countEl) countEl.textContent = tf('members_total_count',{n:_members.length});

    _renderMembers(root, root.querySelector('#mem-search')?.value||'');
  } finally { uld(); }
}

function _renderMembers(root, searchTerm='') {
  const isAdmin = _ctx.myMessRole==='mess-admin';
  const list = root.querySelector('#mem-list');
  if (!list) return;

  const term = searchTerm.trim().toLowerCase();
  const filtered = !term ? _members : _members.filter(m=>
    String(m.serial).includes(term) ||
    (m.name||'').toLowerCase().includes(term) ||
    (m.email||'').toLowerCase().includes(term)
  );

  if (!filtered.length) {
    list.innerHTML = `<div style="padding:20px;text-align:center;color:var(--ink3)">
      ${term?t('no_matches_found'):t('members_none')}</div>`;
    return;
  }

  list.innerHTML = filtered.map(m => {
    const isMe = m.uid===_ctx.profile.uid;
    const av   = m.avatar
      ? `<img src="${_e(m.avatar)}" alt=""/>`
      : `<span>${ini(m.name||m.email)}</span>`;
    const rb = {
      'mess-admin':    `<span class="badge b-admin">${t('role_admin_badge')}</span>`,
      'mess-co-admin': `<span class="badge b-coadmin">${t('role_coadmin_badge')}</span>`,
      'member':        `<span class="badge b-member">${t('role_member_badge')}</span>`,
      'bua':           `<span class="badge b-bua">${t('role_bua_badge')}</span>`,
    }[m.role]||'';
    return `
<div class="mem-row">
  <div class="mem-serial">#${m.serial}</div>
  <div class="mem-av ${m.avatar?'':avColor(m.name||m.email)}">${av}</div>
  <div class="mem-info">
    <h3>${_e(m.name||'—')}${isMe?`<span style="font-size:10px;color:var(--ink4)">${t('you_suffix')}</span>`:''}</h3>
    <p>${_e(m.email||'—')}</p>
  </div>
  ${rb}
  <div class="mem-controls">
    ${isAdmin ? `
      <label style="display:flex;align-items:center;gap:4px;font-size:11px;cursor:pointer;color:var(--ink3)"
        title="${t('members_count_toggle_title')}">
        <input type="checkbox" class="count-toggle" data-uid="${m.uid}"
          ${m.countInSplit!==false?'checked':''}
          style="width:14px;height:14px;accent-color:var(--g2)"/>
        ${t('members_count_toggle_label')}
      </label>
    ` : ''}
    ${isAdmin&&!isMe ? `
      <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">
        <select class="inp inp-sm role-sel" data-uid="${m.uid}"
          style="font-size:11px;padding:3px 6px;height:28px;width:auto">
          <option value="member"        ${m.role==='member'?'selected':''}>${t('role_member_badge')}</option>
          <option value="mess-co-admin" ${m.role==='mess-co-admin'?'selected':''}>${t('role_coadmin_badge')}</option>
          <option value="mess-admin"    ${m.role==='mess-admin'?'selected':''}>${t('role_admin_badge')}</option>
          <option value="bua"           ${m.role==='bua'?'selected':''}>${t('role_bua_badge')}</option>
        </select>
        <button class="btn btn-xs btn-p role-save-btn" data-uid="${m.uid}">${t('btn_save_short')}</button>
        <button class="btn btn-xs btn-danger" data-remove="${m.uid}">${t('btn_remove')}</button>
      </div>
    ` : ''}
  </div>
</div>`;
  }).join('');
}

async function _loadInvites(root) {
  const list = root.querySelector('#inv-list');
  if (!list) return;
  try {
    const snap = await getDocs(query(
      collection(db,'messes',_ctx.messId,'invites'), where('used','==',false)
    ));
    _invites = snap.docs.map(d=>({id:d.id,...d.data()}));
    if (!_invites.length) {
      list.innerHTML=`<p style="font-size:12px;color:var(--ink3)">${t('members_no_pending_invites')}</p>`;
      return;
    }
    list.innerHTML = _invites.map(inv => {
      const exp = inv.expiresAt?.toDate
        ? inv.expiresAt.toDate()<new Date()
        : new Date((inv.expiresAt?.seconds||0)*1000)<new Date();
      return `
<div class="inv-row">
  <div>
    <p style="font-size:13px;font-weight:600;color:var(--ink)">${_e(inv.email||'—')}</p>
    <p style="font-size:11px;color:var(--ink3)">
      ${inv.role==='mess-co-admin'?t('role_coadmin'):t('role_member')} ·
      ${exp?`<span style="color:var(--r1)">${t('expired_label')}</span>`:`<span style="color:var(--g1)">${t('active_label')}</span>`}
    </p>
  </div>
  <div style="display:flex;gap:6px">
    <button class="btn btn-xs btn-ghost" data-show-link="${inv.id}">${t('btn_link')}</button>
    <button class="btn btn-xs btn-danger" data-del-invite="${inv.id}">${t('btn_cancel_short')}</button>
  </div>
</div>`;
    }).join('');
  } catch(err) {
    list.innerHTML=`<p style="font-size:12px;color:var(--r1)">${t('home_load_failed')}</p>`;
  }
}

async function _invite(root) {
  const email = root.querySelector('#inv-email')?.value.trim().toLowerCase();
  const role  = root.querySelector('#inv-role')?.value||'member';

  if (!email||!email.includes('@')) { toast(t('members_enter_valid_gmail'),'er'); return; }
  if (_members.some(m=>m.email?.toLowerCase()===email)) { toast(t('members_email_already_member'),'er'); return; }

  // ✅ Member limit check
  const limit = await getMemberLimit(_ctx.messData);
  if (_members.length >= limit) {
    toast(tf('members_limit_reached',{limit}), 'er');
    return;
  }

  const btn = root.querySelector('#inv-btn');
  if (btn) { btn.disabled=true; btn.textContent=t('sending_label'); }

  ld(t('members_sending_invite'));
  try {
    const token     = _genToken();
    const expiresAt = new Date(Date.now()+7*24*60*60*1000);

    // Firestore এ save
    await setDoc(doc(db,'messes',_ctx.messId,'invites',token), {
      email, role,
      invitedBy:     _ctx.profile.uid,
      invitedByName: _ctx.profile.name||'',
      messId:        _ctx.messId,
      messName:      _ctx.messData?.name||'',
      createdAt:     serverTimestamp(),
      expiresAt,
      used: false
    });
    _logMember('member.invite','create',['messes',_ctx.messId,'invites',token], null,
      { email, role }, null, `${tf('members_220',{0:(email)})}`);

    // inviteIndex
    try {
      await setDoc(doc(db,'inviteIndex',_invKey(email)), {
        messId:_ctx.messId, token, role, email, expiresAt
      });
    } catch(e) { console.warn('inviteIndex write failed:', e.code); }

    // Invite link
    const base = window.location.origin + window.location.pathname.replace(/\/[^/]*$/,'/');
    const url  = `${base}?invite=${token}&mess=${_ctx.messId}`;

    // ✅ EmailJS দিয়ে email পাঠাও
    let emailStatus = '';
    const ejsOk = await _loadEmailJS();
    if (ejsOk && window.emailjs) {
      try {
        await window.emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
          to_email:     email,
          inviter_name: _ctx.profile.name || _ctx.profile.email,
          mess_name:    _ctx.messData?.name || t('members_221'),
          invite_link:  url,
          role_bn:      role==='mess-co-admin' ? t('activity_log_132') : t('members_222'),
          expires_days: t('members_223'),
        });
        emailStatus = `<p style="color:var(--g1);font-weight:600">${tf('members_email_sent',{email:_e(email)})}</p>`;
      } catch(ejsErr) {
        console.warn('EmailJS error:', ejsErr);
        emailStatus = `<p style="color:var(--a0)">${t('members_email_failed')}</p>`;
      }
    } else {
      emailStatus = `<p style="color:var(--a0)">${t('members_emailjs_not_loaded')}</p>`;
    }

    // Show result box
    const box    = root.querySelector('#inv-result-box');
    const inp    = root.querySelector('#inv-link-inp');
    const status = root.querySelector('#inv-email-status');
    if (box)    { box.style.display='block'; box.scrollIntoView({behavior:'smooth',block:'nearest'}); }
    if (inp)    inp.value = url;
    if (status) status.innerHTML = emailStatus;

    root.querySelector('#inv-email').value = '';
    toast(t('members_invite_created'),'ok');
    await _loadInvites(root);
  } catch(err) {
    toast(t('members_invite_failed_prefix')+err.message,'er');
    console.error(err);
  } finally {
    if (btn) { btn.disabled=false; btn.textContent=t('btn_send_invite'); }
    uld();
  }
}

function _copyLink(root) {
  const inp = root.querySelector('#inv-link-inp');
  if (!inp?.value) return;
  navigator.clipboard?.writeText(inp.value)
    .then(()=>toast(t('members_link_copied'),'ok'))
    .catch(()=>{ inp.select(); document.execCommand('copy'); toast(t('members_link_copied'),'ok'); });
}

function _showExistingLink(root, token) {
  const base = window.location.origin + window.location.pathname.replace(/\/[^/]*$/,'/');
  const url  = `${base}?invite=${token}&mess=${_ctx.messId}`;
  const box  = root.querySelector('#inv-result-box');
  const inp  = root.querySelector('#inv-link-inp');
  const status = root.querySelector('#inv-email-status');
  if (box) { box.style.display='block'; }
  if (inp) inp.value = url;
  if (status) status.innerHTML = `<p style="color:var(--ink3)">${t('members_copy_link_note')}</p>`;
}

async function _remove(root, uid) {
  const m = _members.find(x=>x.uid===uid);
  if (!window.confirm(tf('members_confirm_remove',{name:m?.name||uid}))) return;
  ld(t('members_removing'));
  try {
    const batchId = newBatchId();
    // ✅ Step 1: User doc update FIRST (while member doc still exists,
    // so Firestore rules' isAdminOfUsersMess() check passes)
    try {
      const uSnap = await getDoc(doc(db,'users',uid));
      const uBefore = uSnap.exists() ? { currentMessId:uSnap.data().currentMessId??null, status:uSnap.data().status??null } : null;
      await updateDoc(doc(db,'users',uid), { currentMessId:null, status:'pending' });
      if (uBefore) _logMember('member.remove','update',['users',uid], uBefore, {currentMessId:null,status:'pending'}, batchId, `${tf('members_224',{0:(m?.name||uid)})}`);
    } catch(userErr) {
      console.warn('User doc update failed (non-critical):', userErr.code);
      // Continue anyway — member removal is more important
    }

    // ✅ Step 2: Remove from mess members
    if (m) { const { uid:_omit, serial:_s, ...data } = m; await deleteDoc(doc(db,'messes',_ctx.messId,'members',uid));
      _logMember('member.remove','delete',['messes',_ctx.messId,'members',uid], data, null, batchId, `${tf('members_224',{0:(m?.name||uid)})}`);
    } else {
      await deleteDoc(doc(db,'messes',_ctx.messId,'members',uid));
    }
    invalidateMembersCache();

    toast(t('members_removed'),'ok');
    await _load(root);
  } catch(err) {
    toast(t('error_prefix')+err.message,'er');
    console.error('Remove member error:', err);
  } finally { uld(); }
}

async function _deleteInvite(root, inviteId) {
  if (!window.confirm(t('members_confirm_cancel_invite'))) return;
  ld(t('cancelling_label'));
  try {
    const inv = _invites.find(i=>i.id===inviteId);

    // Delete invite doc first
    await deleteDoc(doc(db,'messes',_ctx.messId,'invites',inviteId));
    if (inv) { const { id:_omit, ...data } = inv;
      _logMember('member.inviteDelete','delete',['messes',_ctx.messId,'invites',inviteId], data, null, null, `${tf('members_220',{0:(inv.email||'')})}`);
    }

    // Delete inviteIndex separately (non-critical, ignore failure)
    if (inv?.email) {
      try {
        await deleteDoc(doc(db,'inviteIndex',_invKey(inv.email)));
      } catch(e) { console.warn('inviteIndex delete skipped:', e.code); }
    }

    toast(t('members_invite_cancelled'),'ok');
    const box = root.querySelector('#inv-result-box');
    if (box) box.style.display='none';
    await _loadInvites(root);
  } catch(err) {
    toast(t('error_prefix')+err.message,'er');
    console.error('Delete invite error:', err);
  } finally { uld(); }
}

function _genToken() {
  if (typeof crypto!=='undefined'&&crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36)+Math.random().toString(36).slice(2);
}

async function _toggleCount(root, uid, checked) {
  try {
    const m0 = _members.find(x=>x.uid===uid);
    const before = { countInSplit: m0?.countInSplit !== false };
    await updateDoc(doc(db,'messes',_ctx.messId,'members',uid), { countInSplit: checked });
    _logMember('member.toggleCount','update',['messes',_ctx.messId,'members',uid], before, {countInSplit:checked}, null, `${tf('members_224',{0:(m0?.name||uid)})}`);
    invalidateMembersCache();
    const m = _members.find(x=>x.uid===uid);
    if (m) m.countInSplit = checked;
    toast(checked ? t('members_count_on') : t('members_count_off'), 'ok');
  } catch(err) {
    toast(t('error_prefix')+err.message, 'er');
    console.error(err);
  }
}

async function _changeRole(root, uid) {
  const sel     = root.querySelector(`.role-sel[data-uid="${uid}"]`);
  const newRole = sel?.value;
  if (!newRole) return;
  const member  = _members.find(m=>m.uid===uid);
  const label   = newRole==='mess-admin'?t('role_label_admin'):newRole==='mess-co-admin'?t('role_label_coadmin'):newRole==='bua'?t('role_label_bua'):t('role_label_member');
  if (!window.confirm(tf('members_confirm_role_change',{name:_e(member?.name||uid), label}))) return;
  ld(t('members_changing_role'));
  try {
    const { updateDoc, doc:fDoc } = await import(
      'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'
    );
    const patch = { role: newRole };
    // ✅ প্রথমবার বুয়া বানালে ডিফল্টভাবে হিসাব-ভাগ থেকে বাদ (staff, meal/rent split করার কথা না) —
    //    admin চাইলে পরে "হিসাবে গণনা" চেকবক্স দিয়ে আবার চালু করতে পারবেন
    if (newRole === 'bua' && member?.countInSplit === undefined) patch.countInSplit = false;
    const before = { role: member?.role };
    if ('countInSplit' in patch) before.countInSplit = member?.countInSplit ?? true;
    await updateDoc(fDoc(db,'messes',_ctx.messId,'members',uid), patch);
    _logMember('member.roleChange','update',['messes',_ctx.messId,'members',uid], before, patch, null, `${tf('members_225',{0:(member?.name||uid),1:(label)})}`);
    invalidateMembersCache();
    toast(tf('members_role_changed',{label}),'ok');
    if (member) Object.assign(member, patch);
    await _load(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); console.error(err); }
  finally { uld(); }
}

