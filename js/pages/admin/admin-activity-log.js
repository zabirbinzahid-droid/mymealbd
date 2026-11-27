// admin-activity-log.js — প্ল্যাটফর্ম admin/co-admin এর কার্যক্রম লগ + undo (শুধু admin)

import { toast, ld, uld, formatDate, escapeHtml as _e } from '../../utils.js';
import { loadLogs, undoLogEntry, actionLabel, isWithinUndoWindow, UNDO_WINDOW_DAYS } from '../../activity-log.js';
import { currentProfile } from '../../auth.js';

let _logs = [];

export async function render(root) {
  const isAdmin = currentProfile?.platformRole === 'admin';

  root.innerHTML = `
<div>
  <div class="adp-hd">
    <div>
      <h2 class="adp-h">🧾 কার্যক্রম লগ</h2>
      <p class="adp-sub">অ্যাডমিন/সহ-অ্যাডমিনের সব অ্যাকশনের রেকর্ড${isAdmin?` — ${UNDO_WINDOW_DAYS} দিনের মধ্যে আনডু করতে পারবেন`:''}</p>
    </div>
    <button class="btn btn-ghost btn-sm" id="al-refresh">🔄 রিফ্রেশ</button>
  </div>
  <div id="al-list" style="display:flex;flex-direction:column;gap:8px">
    <div class="adm-loading">লোড হচ্ছে…</div>
  </div>
</div>`;

  root.querySelector('#al-refresh').addEventListener('click', () => _load(root));
  root.querySelector('#al-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-undo]');
    if (btn) _undo(root, btn.dataset.undo);
  });

  await _load(root);
}

async function _load(root) {
  ld('লগ লোড হচ্ছে…');
  try {
    _logs = await loadLogs({ scope: 'platform' });
    _render(root);
  } catch (err) {
    root.querySelector('#al-list').innerHTML = `<div class="adm-loading">⚠️ ${_e(err.message)}</div>`;
  } finally { uld(); }
}

function _render(root) {
  const isAdmin = currentProfile?.platformRole === 'admin';
  const list = root.querySelector('#al-list');
  if (!list) return;
  if (!_logs.length) {
    list.innerHTML = '<div class="adm-loading">এখনো কোনো লগ নেই</div>';
    return;
  }
  list.innerHTML = _logs.map(l => `
<div class="req-card">
  <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap">
    <div style="min-width:0">
      <h3>${_e(actionLabel(l.action))}</h3>
      <p>👤 ${_e(l.actorName||'—')} (${l.actorRole==='admin'?'Admin':'Co-Admin'}) · ${l.createdAt?formatDate(l.createdAt):'—'}
      ${l.messId?` · মেস ID: ${_e(l.messId)}`:''}</p>
      ${l.note?`<p style="font-size:11px;color:var(--ink4);margin-top:4px">📝 ${_e(l.note)}</p>`:''}
    </div>
    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0">
      ${l.undone
        ? `<span class="badge b-muted" style="font-size:9px">↩️ আনডু করা হয়েছে</span>`
        : !l.undoable
          ? `<span class="badge b-amber" style="font-size:9px">আনডু-অযোগ্য</span>`
          : !isWithinUndoWindow(l)
            ? `<span class="badge b-muted" style="font-size:9px">⏰ মেয়াদ শেষ (${UNDO_WINDOW_DAYS} দিন)</span>`
            : isAdmin
              ? `<button class="btn btn-xs btn-danger" data-undo="${l.id}">↩️ আনডু</button>`
              : ''}
    </div>
  </div>
</div>`).join('');
}

async function _undo(root, logId) {
  const entry = _logs.find(l => l.id === logId);
  if (!entry) return;
  if (!window.confirm(`"${actionLabel(entry.action)}" — এই অ্যাকশনটি আনডু (আগের অবস্থায় ফেরানো) করবেন?`)) return;
  ld('আনডু হচ্ছে…');
  try {
    await undoLogEntry(entry, currentProfile?.uid, currentProfile?.name || currentProfile?.email || '');
    toast('আনডু সম্পন্ন হয়েছে ✓', 'ok');
    await _load(root);
  } catch (err) {
    toast('আনডু ব্যর্থ: ' + err.message, 'er');
  } finally { uld(); }
}
