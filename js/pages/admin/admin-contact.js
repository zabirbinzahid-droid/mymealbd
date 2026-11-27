// admin-contact.js — v20: Platform admin views & replies to contact messages
// (contact email setting moved to admin-settings.js → App Config)

import { db } from '../../firebase.js';
import { toast, ld, uld, formatDate, escapeHtml as _e } from '../../utils.js';
import {
  collection, getDocs, doc, updateDoc, increment,
  query, orderBy, where, writeBatch
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// ✅ _threads — lightweight সামারি (contactThreads, প্রতি ইউজারে ১টা ডকুমেন্ট),
//    তালিকা-ভিউ এটা দিয়েই চলে, পুরো contactMessages কখনো একসাথে লোড হয় না।
// ✅ _threadMsgs — শুধু যে থ্রেড খোলা আছে তার আসল মেসেজগুলো (lazy — ক্লিক
//    করলে তখনই fetch হয়, অন্য কারো মেসেজ লোডই হয় না)
let _threads = [], _filter = 'all', _roleFilter = 'all';
let _view = 'list'; // 'list' | 'thread'
let _activeUserId = null;
let _threadMsgs = [];

export async function render(root, { profile }) {
  root.innerHTML = `
<div>
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:8px">
    <h2 style="font-size:17px;font-weight:700;color:#0a180e;margin:0">📩 যোগাযোগ বার্তা</h2>
    <button class="btn btn-ghost btn-sm" id="ac-refresh">🔄</button>
  </div>

  <!-- Filters -->
  <div class="adm-tabs" style="margin-bottom:8px">
    <button class="adm-tab active" data-f="all">সব</button>
    <button class="adm-tab" data-f="unread">⏳ অপেক্ষমান</button>
    <button class="adm-tab" data-f="read">👁 দেখা হয়েছে</button>
    <button class="adm-tab" data-f="replied">✓ উত্তর দেওয়া</button>
  </div>

  <!-- Source filter: Mess Admin vs Member -->
  <div class="adm-tabs" style="margin-bottom:12px">
    <button class="adm-role-tab active" data-r="all" style="background:var(--paper)">📨 সব উৎস</button>
    <button class="adm-role-tab" data-r="mess-admin">🔑 মেস অ্যাডমিন বার্তা</button>
    <button class="adm-role-tab" data-r="member">👤 সদস্য বার্তা</button>
  </div>

  <div id="ac-list" style="display:flex;flex-direction:column;gap:10px">
    <div style="padding:30px;text-align:center;color:#4a7055">লোড হচ্ছে…</div>
  </div>
</div>

<!-- Reply modal -->
<div id="ac-reply-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);
  z-index:1000;align-items:center;justify-content:center;padding:20px">
  <div style="background:#fff;border-radius:16px;padding:22px;max-width:480px;
    width:100%;max-height:85vh;overflow-y:auto">
    <h3 style="font-size:15px;font-weight:700;margin-bottom:4px">✍️ উত্তর দিন</h3>
    <p style="font-size:11px;color:#8aaa90;margin-bottom:14px" id="ac-reply-to"></p>
    <div style="background:#f1f5f2;border-radius:10px;padding:10px;margin-bottom:14px;
      font-size:12px;color:#243a2c;max-height:120px;overflow-y:auto" id="ac-reply-original"></div>
    <textarea id="ac-reply-text" rows="5" maxlength="1000"
      style="width:100%;border:1px solid #b0ceb8;border-radius:8px;padding:10px;
      font-family:inherit;font-size:13px;resize:vertical" placeholder="আপনার উত্তর লিখুন…"></textarea>
    <div style="display:flex;gap:8px;margin-top:14px">
      <button id="ac-reply-cancel" class="btn btn-ghost" style="flex:1">বাতিল</button>
      <button id="ac-reply-submit" class="btn btn-p" style="flex:1">✓ উত্তর পাঠান</button>
    </div>
  </div>
</div>`;

  root.querySelector('#ac-refresh').addEventListener('click', ()=> _load(root));
  root.querySelectorAll('.adm-tab').forEach(b=>
    b.addEventListener('click', ()=>{
      _filter = b.dataset.f;
      root.querySelectorAll('.adm-tab').forEach(x=>x.classList.toggle('active', x===b));
      _render(root);
    })
  );
  root.querySelectorAll('.adm-role-tab').forEach(b=>
    b.addEventListener('click', ()=>{
      _roleFilter = b.dataset.r;
      root.querySelectorAll('.adm-role-tab').forEach(x=>{
        const active = x===b;
        x.classList.toggle('active', active);
        x.style.background = active ? 'var(--g2)' : 'var(--paper)';
        x.style.color = active ? '#fff' : 'var(--ink2)';
      });
      _render(root);
    })
  );
  root.querySelector('#ac-list').addEventListener('click', e=>{
    const replyBtn  = e.target.closest('[data-reply]');
    const threadRow = e.target.closest('[data-open-thread]');
    if (replyBtn) { _openReply(root, replyBtn.dataset.reply); return; }
    if (threadRow) _openThread(root, threadRow.dataset.openThread);
  });
  root.querySelector('#ac-reply-cancel').addEventListener('click', ()=>{
    root.querySelector('#ac-reply-modal').style.display='none';
  });
  root.querySelector('#ac-reply-submit').addEventListener('click', ()=> _submitReply(root));

  await _load(root);
}

async function _load(root) {
  ld('বার্তা লোড হচ্ছে…');
  try {
    // ✅ শুধু সামারি কালেকশন — প্রতি ইউজারে ১টা ছোট ডকুমেন্ট, পুরো
    // মেসেজ ইতিহাস না। তালিকা তাই সবসময় হালকা/দ্রুত থাকে।
    const snap = await getDocs(query(collection(db,'contactThreads'), orderBy('lastMessageAt','desc')));
    _threads = snap.docs.map(d=>({id:d.id,...d.data()}));
    _render(root);
  } catch(err) {
    root.querySelector('#ac-list').innerHTML =
      `<div style="padding:20px;text-align:center;color:#b83030">⚠️ ${_e(err.message)}</div>`;
  } finally { uld(); }
}

function _render(root) {
  // ✅ থ্রেড-ভিউ এ থাকলে ফিল্টার ট্যাব লুকানো (ওগুলো conversation-list এর জন্য)
  root.querySelectorAll('.adm-tabs').forEach(el => {
    el.style.display = _view==='thread' ? 'none' : '';
  });
  if (_view === 'thread') _renderThread(root);
  else _renderConversationList(root);
}

function _renderConversationList(root) {
  const list = root.querySelector('#ac-list');
  if (!list) return;
  // ✅ থ্রেড-লেভেল ফিল্টার — lastStatus হলো সেই ব্যক্তির সবচেয়ে সাম্প্রতিক
  // মেসেজের অবস্থা (unread/read/replied), সামারি ডকুমেন্টেই সংরক্ষিত থাকে
  let filtered = _filter==='all' ? _threads : _threads.filter(t=>t.lastStatus===_filter);
  if (_roleFilter !== 'all') {
    filtered = filtered.filter(t => (t.userRole || 'member') === _roleFilter);
  }

  if (!filtered.length) {
    list.innerHTML = '<div style="padding:30px;text-align:center;color:#8aaa90">কোনো বার্তা নেই</div>';
    return;
  }

  list.innerHTML = filtered.map(t => {
    const isMessAdmin = (t.userRole||'member')==='mess-admin';
    const initial = (t.userName||t.userEmail||'?')[0].toUpperCase();
    const unread = (t.unreadCount||0) > 0;
    // ✅ অপঠিত থ্রেড আলাদা রঙে হাইলাইট — "সব" ফিল্টারে মিশে থাকলেও যেন
    // চোখে পড়ে কোনগুলো এখনো দেখা হয়নি
    return `
<div class="card" data-open-thread="${_e(t.id)}" style="cursor:pointer;${
      unread ? 'border-color:#7fb894;background:#f4faf6' : ''
    }">
  <div class="cb" style="display:flex;gap:10px;align-items:flex-start;padding:12px 14px">
    <div style="width:38px;height:38px;border-radius:50%;background:${isMessAdmin?'#e7f0fe':'#f0f7f2'};
      color:${isMessAdmin?'#1a3a8c':'#4a7055'};display:flex;align-items:center;justify-content:center;
      font-weight:700;font-size:15px;flex-shrink:0">${_e(initial)}</div>
    <div style="flex:1;min-width:0">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <strong style="font-size:13px;${unread?'color:#0f3d1f':''}">${_e(t.userName||'—')}</strong>
        <span style="font-size:10px;color:${unread?'#146b40':'#8aaa90'};font-weight:${unread?'700':'400'};flex-shrink:0">${t.lastMessageAt?formatDate(t.lastMessageAt):''}</span>
      </div>
      <p style="font-size:11px;color:#8aaa90;margin:1px 0 3px">
        ${_e(t.userEmail||'')}${t.messName?` · ${_e(t.messName)}`:''}
        <span class="badge" style="font-size:9px;margin-left:4px;${
          isMessAdmin ? 'background:#e7f0fe;color:#1a3a8c' : 'background:#f0f7f2;color:#4a7055'
        }">${isMessAdmin?'🔑 Mess Admin':'👤 সদস্য'}</span>
      </p>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <p style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;
          color:${unread?'#14361f':'#5a7562'};font-weight:${unread?'700':'400'}">
          ${t.lastStatus==='replied'?'✓ ':''}${_e(t.lastMessage||'')}
        </p>
        ${unread?`<span style="background:#dc2626;color:#fff;font-size:10px;font-weight:700;
          border-radius:10px;min-width:18px;height:18px;display:flex;align-items:center;justify-content:center;
          padding:0 5px;flex-shrink:0">${t.unreadCount}</span>`:''}
      </div>
    </div>
  </div>
</div>`;
  }).join('');
}

async function _openThread(root, userId) {
  _view = 'thread';
  _activeUserId = userId;
  const list = root.querySelector('#ac-list');
  root.querySelectorAll('.adm-tabs').forEach(el => el.style.display='none');
  if (list) list.innerHTML = '<div style="padding:30px;text-align:center;color:#4a7055">লোড হচ্ছে…</div>';

  try {
    // ✅ lazy-load — শুধু এই ইউজারের মেসেজ, single-field query (userId==)
    // তাই কোনো composite index লাগে না, আর অন্য কারো মেসেজ ছোঁয়াও হয় না
    const snap = await getDocs(query(collection(db,'contactMessages'), where('userId','==',userId)));
    _threadMsgs = snap.docs.map(d=>({id:d.id,...d.data()}));
    _renderThread(root);
  } catch(err) {
    if (list) list.innerHTML = `<div style="padding:20px;text-align:center;color:#b83030">⚠️ ${_e(err.message)}</div>`;
  }
}

function _renderThread(root) {
  const list = root.querySelector('#ac-list');
  if (!list) return;
  const msgs = [..._threadMsgs].sort((a,b) => (a.createdAt?.seconds||0) - (b.createdAt?.seconds||0)); // পুরনো থেকে নতুন — চ্যাটের মতো
  if (!msgs.length) { _view='list'; _render(root); return; }

  const first = msgs[0];
  const isMessAdmin = (first.userRole||'member')==='mess-admin';

  list.innerHTML = `
<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
  <button class="btn btn-ghost btn-sm" id="ac-thread-back">← ফিরে যান</button>
  <div>
    <strong style="font-size:13px">${_e(first.userName||'—')}</strong>
    <span class="badge" style="font-size:9px;margin-left:4px;${
      isMessAdmin ? 'background:#e7f0fe;color:#1a3a8c' : 'background:#f0f7f2;color:#4a7055'
    }">${isMessAdmin?'🔑 Mess Admin':'👤 সদস্য'}</span>
    <p style="font-size:11px;color:#8aaa90">${_e(first.userEmail||'')}${first.messName?` · মেস: ${_e(first.messName)}`:''}</p>
  </div>
</div>
<div style="display:flex;flex-direction:column;gap:10px">
${msgs.map(m => {
  const isUnread = m.status==='unread';
  return `
  <div style="align-self:flex-start;max-width:85%;border-radius:10px;
    border-top-left-radius:2px;padding:9px 12px;position:relative;
    ${isUnread ? 'background:#eaf7ef;border:1px solid #7fb894' : 'background:#f1f5f2'}">
    ${isUnread ? '<span style="position:absolute;top:6px;right:8px;font-size:9px;font-weight:700;color:#146b40">● নতুন</span>' : ''}
    ${m.subject?`<p style="font-size:11px;font-weight:700;color:#146b40;margin-bottom:3px">${_e(m.subject)}</p>`:''}
    <p style="font-size:13px;color:#243a2c;white-space:pre-wrap;line-height:1.5">${_e(m.message)}</p>
    <p style="font-size:10px;color:#8aaa90;margin-top:4px">${m.createdAt?formatDate(m.createdAt):''}</p>
  </div>
  ${m.adminReply ? `
  <div style="align-self:flex-end;max-width:85%;background:#dcf0e3;border-radius:10px;
    border-top-right-radius:2px;padding:9px 12px">
    <p style="font-size:13px;color:#14361f;white-space:pre-wrap;line-height:1.5">${_e(m.adminReply)}</p>
    <div style="display:flex;justify-content:flex-end;margin-top:4px">
      <button class="btn btn-xs btn-ghost" data-reply="${m.id}" style="font-size:10px">✍️ সম্পাদনা</button>
    </div>
  </div>` : `
  <div style="align-self:flex-end">
    <button class="btn btn-xs btn-p" data-reply="${m.id}">✍️ উত্তর দিন</button>
  </div>`}
`;
}).join('')}
</div>`;

  root.querySelector('#ac-thread-back').addEventListener('click', () => {
    _view = 'list'; _activeUserId = null; _threadMsgs = []; _load(root);
  });

  // ✅ WhatsApp-এর মতো — থ্রেড খুললেই সেই ব্যক্তির অপঠিত মেসেজগুলো read মার্ক হয়ে যাবে
  const unread = msgs.filter(m => m.status==='unread');
  if (unread.length) _markManyRead(root, unread.map(m=>m.id));
}

async function _markManyRead(root, ids) {
  try {
    const batch = writeBatch(db);
    ids.forEach(id => batch.update(doc(db,'contactMessages',id), { status:'read' }));
    await batch.commit();
    ids.forEach(id => { const m=_threadMsgs.find(x=>x.id===id); if (m && m.status==='unread') m.status='read'; });

    // ✅ সামারি ডকুমেন্টও সিঙ্কে রাখা — unreadCount শূন্য করা এবং সর্বশেষ
    // মেসেজের status যদি 'unread' ছিল সেটা 'read' এ আপডেট করা (ইতিমধ্যে
    // 'replied' হয়ে থাকলে সেটা বদলানো হবে না)
    const latest = [..._threadMsgs].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))[0];
    const patch = { unreadCount: 0 };
    if (latest && latest.status !== 'replied') patch.lastStatus = 'read';
    await updateDoc(doc(db,'contactThreads',_activeUserId), patch).catch(()=>{});
    const t = _threads.find(x=>x.id===_activeUserId);
    if (t) Object.assign(t, patch);
  } catch(err) { console.warn('Bulk mark-read failed:', err.message); }
}

function _openReply(root, id) {
  const m = _threadMsgs.find(x=>x.id===id);
  if (!m) return;
  root.querySelector('#ac-reply-to').textContent = `${m.userName||'—'} (${m.userEmail||''})`;
  root.querySelector('#ac-reply-original').textContent = m.message;
  root.querySelector('#ac-reply-text').value = m.adminReply||'';
  root.querySelector('#ac-reply-modal').dataset.msgId = id;
  root.querySelector('#ac-reply-modal').style.display = 'flex';
}

async function _submitReply(root) {
  const modal = root.querySelector('#ac-reply-modal');
  const id    = modal.dataset.msgId;
  const reply = root.querySelector('#ac-reply-text')?.value.trim();
  if (!reply) { toast('উত্তর লিখুন','er'); return; }

  const btn = root.querySelector('#ac-reply-submit');
  if (btn) { btn.disabled=true; btn.textContent='পাঠানো হচ্ছে…'; }
  try {
    await updateDoc(doc(db,'contactMessages',id), {
      adminReply: reply, status:'replied',
    });
    const m = _threadMsgs.find(x=>x.id===id);
    if (m) { m.adminReply=reply; m.status='replied'; }

    // ✅ যে মেসেজের উত্তর দেওয়া হলো সেটাই যদি এই থ্রেডের সবচেয়ে
    // সাম্প্রতিক মেসেজ হয়, সামারি ডকুমেন্টের lastStatus ও আপডেট করা
    const latest = [..._threadMsgs].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))[0];
    if (latest?.id === id) {
      await updateDoc(doc(db,'contactThreads',_activeUserId), { lastStatus:'replied' }).catch(()=>{});
      const t = _threads.find(x=>x.id===_activeUserId);
      if (t) t.lastStatus = 'replied';
    }

    modal.style.display='none';
    toast('উত্তর পাঠানো হয়েছে ✓','ok');
    _render(root);
  } catch(err) { toast('ব্যর্থ: '+err.message,'er'); }
  finally { if (btn) { btn.disabled=false; btn.textContent='✓ উত্তর পাঠান'; } }
}

