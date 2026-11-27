// activity-log.js (mess) — admin/co-admin এর কার্যক্রম লগ + undo (শুধু mess-admin)

import { toast, ld, uld, formatDate, escapeHtml as _e, t, tf } from '../../utils.js';
import { loadLogs, undoLogEntry, actionLabel, isWithinUndoWindow, UNDO_WINDOW_DAYS } from '../../activity-log.js';

let _ctx = {}, _logs = [];

export async function render(root, ctx) {
  _ctx = ctx;
  const isAdmin = ctx.myMessRole === 'mess-admin';

  root.innerHTML = `
<div>
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:8px">
    <div>
      <h2 style="font-size:17px;font-weight:700;color:var(--ink);margin:0">${t('activity_log_122')}</h2>
      <p style="font-size:12px;color:var(--ink3);margin:3px 0 0">
        ${tf('activity_log_123',{0:(isAdmin?` ${tf('activity_log_121',{0:(UNDO_WINDOW_DAYS)})}`:'')})}
      </p>
    </div>
    <button class="btn btn-ghost btn-sm" id="al-refresh">${t('activity_log_124')}</button>
  </div>
  <div id="al-list" style="display:flex;flex-direction:column;gap:8px">
    <div style="padding:20px;text-align:center;color:var(--ink3)">${t('auth_10')}</div>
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
  ld(t('activity_log_125'));
  try {
    _logs = await loadLogs({ scope: 'mess', messId: _ctx.messId });
    _render(root);
  } catch (err) {
    root.querySelector('#al-list').innerHTML =
      `<div style="padding:20px;text-align:center;color:var(--r1)">⚠️ ${_e(err.message)}</div>`;
  } finally { uld(); }
}

function _render(root) {
  const isAdmin = _ctx.myMessRole === 'mess-admin';
  const list = root.querySelector('#al-list');
  if (!list) return;
  if (!_logs.length) {
    list.innerHTML = `<div style="padding:20px;text-align:center;color:var(--ink3)">${t('activity_log_126')}</div>`;
    return;
  }
  list.innerHTML = _logs.map(l => `
<div class="card" style="padding:0">
  <div class="cb" style="padding:12px 14px">
    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div style="min-width:0">
        <p style="font-size:13px;font-weight:700;color:var(--ink);margin:0">${_e(actionLabel(l.action))}</p>
        <p style="font-size:11px;color:var(--ink3);margin:3px 0 0">
          👤 ${_e(l.actorName||'—')} (${_roleBn(l.actorRole)}) · ${l.createdAt?formatDate(l.createdAt):'—'}
        </p>
        ${l.note?`<p style="font-size:11px;color:var(--ink4);margin:3px 0 0">📝 ${_e(l.note)}</p>`:''}
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0">
        ${l.undone
          ? `<span class="badge b-muted" style="font-size:9px">${t('activity_log_127')}</span>`
          : !l.undoable
            ? `<span class="badge b-amber" style="font-size:9px">${t('activity_log_128')}</span>`
            : !isWithinUndoWindow(l)
              ? `<span class="badge b-muted" style="font-size:9px">${tf('activity_log_129',{0:(UNDO_WINDOW_DAYS)})}</span>`
              : isAdmin
                ? `<button class="btn btn-xs btn-danger" data-undo="${l.id}">${t('activity_log_130')}</button>`
                : ''}
      </div>
    </div>
  </div>
</div>`).join('');
}

function _roleBn(r) {
  return { 'mess-admin':t('activity_log_131'), 'mess-co-admin':t('activity_log_132') }[r] || r || '—';
}

async function _undo(root, logId) {
  const entry = _logs.find(l => l.id === logId);
  if (!entry) return;
  if (!window.confirm(`${tf('activity_log_133',{0:(actionLabel(entry.action))})}`)) return;
  ld(t('activity_log_134'));
  try {
    await undoLogEntry(entry, _ctx.profile.uid, _ctx.profile.name || _ctx.profile.email || '');
    toast(t('activity_log_135'), 'ok');
    await _load(root);
  } catch (err) {
    toast(''+t('activity_log_136')+' ' + err.message, 'er');
  } finally { uld(); }
}
