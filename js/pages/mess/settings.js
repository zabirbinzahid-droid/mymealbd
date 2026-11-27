// settings.js — v12 fixed: App Update card in admin view, non-admin view clean

import { db } from '../../firebase.js';
import { toast, escapeHtml as _e, LANG, setLang, t, tf } from '../../utils.js';
import { logAction, newBatchId } from '../../activity-log.js';
import {
  doc, updateDoc, setDoc, getDoc, deleteDoc, serverTimestamp,
  Timestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

let _ctx={}, _settings={};

function _logSettings(action, path, before, after, batchId) {
  logAction({
    scope:'mess', messId:_ctx.messId, action, kind:'update',
    actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:_ctx.myMessRole,
    path, before, after, batchId,
  });
}

export async function render(root, ctx) {
  _ctx     = ctx;
  _settings = { ...ctx.messSettings };

  if (ctx.myMessRole !== 'mess-admin') {
    // Non-admin: App Update + Language (ভাষা যেকোনো ইউজার নিজের জন্য বদলাতে পারবে)
    root.innerHTML = `
<div>
  <h2 style="font-size:17px;font-weight:700;color:var(--ink);margin-bottom:14px">${t('settings_title')}</h2>
  <div class="card" style="margin-bottom:14px">
    <div class="cb" style="text-align:center;padding:20px;color:var(--ink3)">
      <div style="font-size:32px;margin-bottom:8px">🔒</div>
      <p>${t('settings_admin_only')}</p>
    </div>
  </div>
  ${_langCardHTML()}
  <div style="height:14px"></div>
  ${_updateCardHTML()}
</div>`;
    _attachLangListeners(root);
    _attachUpdateListeners(root);
    return;
  }

  _renderAll(root, ctx);
}

function _updateCardHTML() {
  return `
<div class="card" style="border-color:var(--b3)">
  <div class="ch"><h3 style="color:var(--b0)">${t('update_card_title')}</h3></div>
  <div class="cb">
    <p style="font-size:12px;color:var(--ink3);margin-bottom:12px;line-height:1.6">
      ${t('update_card_desc')}
    </p>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
      <button class="btn btn-sm" id="btn-check-update"
        style="background:var(--b0);color:#fff;border-color:var(--b0)">
        ${t('btn_check_update')}
      </button>
      <button class="btn btn-ghost btn-sm" id="btn-force-update">
        ${t('btn_force_reload')}
      </button>
    </div>
    <div id="update-status" style="font-size:11px;color:var(--ink3)"></div>
  </div>
</div>`;
}

function _attachUpdateListeners(root) {
  root.querySelector('#btn-check-update')?.addEventListener('click', () => _checkUpdate(root));
  root.querySelector('#btn-force-update')?.addEventListener('click', () => _forceUpdate(root));
}

function _langCardHTML() {
  const isBn = LANG !== 'en';
  return `
<div class="card" id="lang-card" style="border-color:var(--b3)">
  <div class="ch"><h3 style="color:var(--b0)">${t('settings_336')}</h3></div>
  <div class="cb">
    <p style="font-size:12px;color:var(--ink3);margin-bottom:12px">${t('settings_337')}</p>
    <div style="display:flex;gap:8px">
      <button class="btn btn-sm" data-set-lang="bn"
        style="${isBn?'background:var(--b0);color:#fff;border-color:var(--b0)':''}">${t('login_112')}</button>
      <button class="btn btn-sm" data-set-lang="en"
        style="${!isBn?'background:var(--b0);color:#fff;border-color:var(--b0)':''}">English</button>
    </div>
  </div>
</div>`;
}

function _attachLangListeners(root) {
  root.querySelectorAll('[data-set-lang]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      setLang(btn.dataset.setLang);
      toast(btn.dataset.setLang==='bn' ? t('settings_338') : 'Language set to English', 'ok');
      // এই কার্ডের বাটন-স্টেট রিফ্রেশ (nav sidebar আলাদাভাবে mm:langchange শুনে নিজে আপডেট হয়)
      const card = root.querySelector('#lang-card');
      if (card) { card.outerHTML = _langCardHTML(); _attachLangListeners(root); }
    });
  });
}

function _renderAll(root, ctx) {
  root.innerHTML = `
<div>
  <h2 style="font-size:17px;font-weight:700;color:var(--ink);margin-bottom:14px">${t('settings_title')}</h2>
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:13px">

    <!-- Mess info -->
    <div class="card">
      <div class="ch"><h3>${t('mess_info_title')}</h3></div>
      <div class="cb">
        <div class="field"><label class="lbl">${t('lbl_mess_name')}</label>
          <input class="inp inp-sm" id="set-name" value="${_e(ctx.messData?.name||'')}"/></div>
        <div class="field"><label class="lbl">${t('lbl_address')}</label>
          <input class="inp inp-sm" id="set-addr" value="${_e(ctx.messData?.address||'')}"/></div>
        <button class="btn btn-p btn-sm" id="btn-save-name">${t('btn_confirm_save')}</button>
        <div id="name-msg" style="font-size:11px;margin-top:6px"></div>
      </div>
    </div>

    <!-- Join Code -->
    <div class="card">
      <div class="ch"><h3>${t('join_code_title')}</h3></div>
      <div class="cb">
        <p style="font-size:12px;color:var(--ink3);margin-bottom:12px;line-height:1.6">
          ${t('join_code_desc')}
        </p>
        <div id="join-code-display" style="margin-bottom:12px"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-p btn-sm" id="btn-gen-code">${t('btn_gen_new_code')}</button>
          <button class="btn btn-danger btn-sm" id="btn-revoke-code" style="display:none">${t('btn_revoke_code')}</button>
        </div>
      </div>
    </div>

    <!-- Slots -->
    <div class="card">
      <div class="ch"><h3>${t('slots_title')}</h3></div>
      <div class="cb">
        <p style="font-size:11px;color:var(--ink3);margin-bottom:10px">${t('slots_max_note')}</p>
        <div id="slot-list" style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px"></div>
        <button class="btn btn-ghost btn-sm" style="width:100%" id="btn-add-slot">${t('btn_add_slot')}</button>
        <hr style="margin:12px 0;border-color:var(--line)"/>
        <div class="field"><label class="lbl">${t('lbl_cutoff_hour')}</label>
          <input class="inp inp-sm" id="set-cutoff" type="number" min="0" max="23"
            value="${_settings.cutoffHour??10}"/></div>
        <div class="field"><label class="lbl">${t('lbl_max_meals_day')}</label>
          <input class="inp inp-sm" id="set-maxmeals" type="number" min="1" max="10"
            value="${_settings.maxMealsPerDay??3}"/></div>
        <hr style="margin:12px 0;border-color:var(--line)"/>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0">
          <div>
            <p style="font-size:13px;font-weight:600;color:var(--ink);margin:0">${t('auto_deposit_title')}</p>
            <p style="font-size:11px;color:var(--ink3);margin:3px 0 0">
              ${t('auto_deposit_desc')}
            </p>
          </div>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;flex-shrink:0;margin-left:12px">
            <input type="checkbox" id="set-auto-dep"
              style="accent-color:var(--g2);width:18px;height:18px"
              ${_settings.autoDeposit!==false?'checked':''}/>
            <span id="auto-dep-lbl" style="font-size:12px;font-weight:700;color:var(--g1)">
              ${_settings.autoDeposit!==false?t('toggle_on'):t('toggle_off')}
            </span>
          </label>
        </div>
        <button class="btn btn-p btn-sm" id="btn-save-slots">${t('btn_confirm_save')}</button>
        <div id="slot-msg" style="font-size:11px;margin-top:6px"></div>
      </div>
    </div>

    <!-- Rent -->
    <div class="card">
      <div class="ch"><h3>${t('rent_title')}</h3></div>
      <div class="cb">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
          <div><label class="lbl">${t('lbl_house_rent')}</label>
            <input class="inp inp-sm" id="set-house" type="number" value="${_settings.rentHouse||0}"/></div>
          <div><label class="lbl">${t('lbl_gas')}</label>
            <input class="inp inp-sm" id="set-gas" type="number" value="${_settings.rentGas||0}"/></div>
          <div><label class="lbl">${t('lbl_electric')}</label>
            <input class="inp inp-sm" id="set-elec" type="number" value="${_settings.rentElectric||0}"/></div>
          <div><label class="lbl">${t('lbl_water')}</label>
            <input class="inp inp-sm" id="set-water" type="number" value="${_settings.rentWater||0}"/></div>
          <div><label class="lbl">${t('lbl_bua_pay')}</label>
            <input class="inp inp-sm" id="set-bua" type="number" value="${_settings.rentBua||0}"/></div>
        </div>
        <button class="btn btn-p btn-sm" id="btn-save-rent">${t('btn_confirm_save')}</button>
        <div id="rent-msg" style="font-size:11px;margin-top:6px"></div>
      </div>
    </div>

    <!-- Language -->
    ${_langCardHTML()}

    <!-- App Update -->
    ${_updateCardHTML()}

  </div>
</div>`;

  _renderSlots(root);

  root.querySelector('#btn-gen-code').addEventListener('click', () => _generateJoinCode(root));
  root.querySelector('#btn-revoke-code').addEventListener('click', () => _revokeJoinCode(root));
  root.querySelector('#btn-save-name').addEventListener('click', () => _saveName(root));
  root.querySelector('#btn-save-slots').addEventListener('click', () => _saveSlots(root));
  root.querySelector('#btn-add-slot').addEventListener('click', () => _addSlot(root));
  root.querySelector('#btn-save-rent').addEventListener('click', () => _saveRent(root));
  root.querySelector('#set-auto-dep').addEventListener('change', e => {
    const lbl = root.querySelector('#auto-dep-lbl');
    if (lbl) { lbl.textContent = e.target.checked?t('toggle_on'):t('toggle_off'); lbl.style.color = e.target.checked?'var(--g1)':'var(--ink3)'; }
  });
  root.querySelector('#slot-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-del-slot]');
    if (btn) _delSlot(root, parseInt(btn.dataset.delSlot));
  });
  _attachLangListeners(root);
  _attachUpdateListeners(root);
}

function _renderSlots(root) {
  const slots  = _settings.slots || [];
  const listEl = root.querySelector('#slot-list');
  if (!listEl) return;
  listEl.innerHTML = slots.map((s,i) => `
<div style="display:flex;gap:6px;align-items:center">
  <input class="inp inp-sm slot-inp" style="flex:1" data-slot-i="${i}"
    value="${_e(s)}" placeholder="${t('placeholder_slot_name')}"/>
  <button class="btn btn-xs btn-danger" data-del-slot="${i}">✕</button>
</div>`).join('');
  const addBtn = root.querySelector('#btn-add-slot');
  if (addBtn) addBtn.style.display = slots.length >= 5 ? 'none' : '';
}

function _addSlot(root) {
  if ((_settings.slots||[]).length >= 5) { toast(t('settings_max_slots_error'),'er'); return; }
  _settings.slots = [...(_settings.slots||[]), t('settings_new_slot_default')];
  _renderSlots(root);
}

function _delSlot(root, i) {
  if ((_settings.slots||[]).length <= 1) { toast(t('settings_min_1_slot'),'er'); return; }
  _settings.slots.splice(i, 1);
  _renderSlots(root);
}

async function _saveName(root) {
  const name = root.querySelector('#set-name')?.value.trim();
  const addr = root.querySelector('#set-addr')?.value.trim();
  if (!name) { toast(t('settings_enter_mess_name'),'er'); return; }
  try {
    const before = { name: _ctx.messData?.name||'', address: _ctx.messData?.address||'' };
    await updateDoc(doc(db,'messes',_ctx.messId), { name, address: addr||'' });
    _logSettings('settings.name', ['messes',_ctx.messId], before, {name, address:addr||''});
    if (_ctx.messData) { _ctx.messData.name=name; _ctx.messData.address=addr; }
    const msg = root.querySelector('#name-msg');
    if (msg) { msg.textContent=t('settings_saved'); msg.style.color='var(--g1)'; }
    document.getElementById('sb-mess-name') && (document.getElementById('sb-mess-name').textContent=name);
    document.getElementById('sb-mess-addr') && (document.getElementById('sb-mess-addr').textContent=addr||'');
    toast(t('settings_mess_updated'),'ok');
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

async function _saveSlots(root) {
  const inputs = root.querySelectorAll('.slot-inp');
  const slots  = [...inputs].map(i => i.value.trim()).filter(Boolean);
  if (!slots.length) { toast(t('settings_enter_1_slot'),'er'); return; }
  const cutoff   = parseInt(root.querySelector('#set-cutoff')?.value)||10;
  const maxMeals = parseInt(root.querySelector('#set-maxmeals')?.value)||3;
  try {
    const autoDep = root.querySelector('#set-auto-dep')?.checked ?? true;
    const before = {
      slots:_settings.slots||[], cutoffHour:_settings.cutoffHour??10,
      maxMealsPerDay:_settings.maxMealsPerDay??3, autoDeposit:_settings.autoDeposit!==false,
    };
    await updateDoc(doc(db,'messes',_ctx.messId,'settings','main'),
      { slots, cutoffHour:cutoff, maxMealsPerDay:maxMeals, autoDeposit:autoDep });
    _logSettings('settings.slots', ['messes',_ctx.messId,'settings','main'], before,
      {slots, cutoffHour:cutoff, maxMealsPerDay:maxMeals, autoDeposit:autoDep});
    _settings.slots=slots; _settings.cutoffHour=cutoff; _settings.maxMealsPerDay=maxMeals; _settings.autoDeposit=autoDep;
    Object.assign(_ctx.messSettings, {slots, cutoffHour:cutoff, maxMealsPerDay:maxMeals, autoDeposit:autoDep});
    const msg = root.querySelector('#slot-msg');
    if (msg) { msg.textContent=t('settings_saved'); msg.style.color='var(--g1)'; }
    toast(t('settings_slots_saved'),'ok');
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

async function _saveRent(root) {
  const house    = parseFloat(root.querySelector('#set-house')?.value)||0;
  const gas      = parseFloat(root.querySelector('#set-gas')?.value)||0;
  const electric = parseFloat(root.querySelector('#set-elec')?.value)||0;
  const water    = parseFloat(root.querySelector('#set-water')?.value)||0;
  const bua      = parseFloat(root.querySelector('#set-bua')?.value)||0;
  try {
    const before = {
      rentHouse:_settings.rentHouse||0, rentGas:_settings.rentGas||0,
      rentElectric:_settings.rentElectric||0, rentWater:_settings.rentWater||0, rentBua:_settings.rentBua||0,
    };
    await updateDoc(doc(db,'messes',_ctx.messId,'settings','main'),
      { rentHouse:house, rentGas:gas, rentElectric:electric, rentWater:water, rentBua:bua });
    _logSettings('settings.rentConfig', ['messes',_ctx.messId,'settings','main'], before,
      {rentHouse:house,rentGas:gas,rentElectric:electric,rentWater:water,rentBua:bua});
    Object.assign(_settings, {rentHouse:house,rentGas:gas,rentElectric:electric,rentWater:water,rentBua:bua});
    Object.assign(_ctx.messSettings, {rentHouse:house,rentGas:gas,rentElectric:electric,rentWater:water,rentBua:bua});
    const msg = root.querySelector('#rent-msg');
    if (msg) { msg.textContent=t('settings_saved'); msg.style.color='var(--g1)'; }
    toast(t('settings_rent_saved'),'ok');
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

async function _checkUpdate(root) {
  const statusEl = root.querySelector('#update-status');
  const btn      = root.querySelector('#btn-check-update');
  if (btn) { btn.disabled=true; btn.textContent=t('update_checking'); }
  if (statusEl) statusEl.textContent = '';
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          if (statusEl) statusEl.innerHTML =
            `<span style="color:var(--g1);font-weight:700">${t('update_found')}</span>`;
          setTimeout(() => _forceUpdate(root), 1200);
          return;
        }
      }
    }
    if (statusEl) statusEl.innerHTML =
      `<span style="color:var(--g1)">${t('update_latest')}</span>`;
  } catch(err) {
    if (statusEl) statusEl.innerHTML =
      `<span style="color:var(--r1)">${t('update_check_failed')}${err.message}</span>`;
  } finally {
    if (btn) { btn.disabled=false; btn.textContent=t('btn_check_update'); }
  }
}

async function _forceUpdate(root) {
  const statusEl = root.querySelector('#update-status');
  if (statusEl) statusEl.innerHTML =
    `<span style="color:var(--b0);font-weight:700">${t('update_clearing')}</span>`;
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map(n => caches.delete(n)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
    setTimeout(() => location.reload(true), 400);
  } catch { location.reload(true); }
}

async function _loadJoinCode(root) {
  const display = root.querySelector('#join-code-display');
  const revokeBtn = root.querySelector('#btn-revoke-code');
  if (!display) return;
  try {
    const messSnap = await getDoc(doc(db,'messes',_ctx.messId));
    const code = messSnap.exists() ? messSnap.data().joinCode : null;
    const expiry = messSnap.exists() ? messSnap.data().joinCodeExpiry : null;

    if (code) {
      const expDate = expiry?.toDate ? expiry.toDate() : (expiry ? new Date(expiry.seconds*1000) : null);
      const isExpired = expDate && expDate < new Date();
      display.innerHTML = `
<div style="background:${isExpired?'var(--r4)':'var(--g8)'};border:1.5px solid ${isExpired?'var(--r3)':'var(--g5)'};
  border-radius:10px;padding:14px;text-align:center">
  <p style="font-size:11px;color:var(--ink3);font-weight:700;margin-bottom:6px">${t('joincode_current')}</p>
  <p style="font-size:28px;font-weight:700;font-family:var(--mono);letter-spacing:4px;
    color:${isExpired?'var(--r1)':'var(--g1)'}">${code}</p>
  ${isExpired ? `<p style="font-size:11px;color:var(--r1);margin-top:4px">${t('joincode_expired')}</p>`
    : expDate ? `<p style="font-size:11px;color:var(--ink3);margin-top:4px">${t('joincode_expiry_label')}${expDate.toLocaleDateString(LANG==='en'?'en-US':'bn-BD')}</p>` : ''}
</div>`;
      if (revokeBtn) revokeBtn.style.display = isExpired ? 'none' : '';
    } else {
      display.innerHTML = `
<div style="background:var(--paper);border:1px dashed var(--line2);border-radius:10px;
  padding:14px;text-align:center;color:var(--ink4);font-size:12px">
  ${t('joincode_none')}
</div>`;
      if (revokeBtn) revokeBtn.style.display = 'none';
    }
  } catch(err) { console.warn('Join code load error:', err); }
}

async function _generateJoinCode(root) {
  const code = String(Math.floor(100000 + Math.random()*900000));
  const expiry = Timestamp.fromDate(new Date(Date.now() + 7*24*60*60*1000)); // 7 days

  try {
    const batchId = newBatchId();
    const messSnap = await getDoc(doc(db,'messes',_ctx.messId));
    const before = { joinCode: messSnap.data()?.joinCode??null, joinCodeExpiry: messSnap.data()?.joinCodeExpiry??null };
    await updateDoc(doc(db,'messes',_ctx.messId), {
      joinCode: code, joinCodeExpiry: expiry,
    });
    _logSettings('settings.joinCodeGenerate', ['messes',_ctx.messId], before, {joinCode:code}, batchId);
    // Global lookup collection — joinCodes/{code} → messId
    await setDoc(doc(db,'joinCodes',code), {
      messId: _ctx.messId,
      messName: _ctx.messData?.name||t('default_mess_name'),
      createdAt: serverTimestamp(),
      expiresAt: expiry,
    });
    logAction({
      scope:'mess', messId:_ctx.messId, action:'settings.joinCodeGenerate', kind:'create',
      actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:_ctx.myMessRole,
      path:['joinCodes',code], before:null, after:{messId:_ctx.messId}, batchId,
    });
    toast(tf('joincode_created',{code}),'ok');
    await _loadJoinCode(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

async function _revokeJoinCode(root) {
  if (!window.confirm(t('joincode_revoke_confirm'))) return;
  try {
    const batchId = newBatchId();
    const messSnap = await getDoc(doc(db,'messes',_ctx.messId));
    const code = messSnap.data()?.joinCode;
    const before = { joinCode: code??null, joinCodeExpiry: messSnap.data()?.joinCodeExpiry??null };
    await updateDoc(doc(db,'messes',_ctx.messId), {
      joinCode: null, joinCodeExpiry: null,
    });
    _logSettings('settings.joinCodeRevoke', ['messes',_ctx.messId], before, {joinCode:null}, batchId);
    if (code) {
      try {
        const jcSnap = await getDoc(doc(db,'joinCodes',code));
        await deleteDoc(doc(db,'joinCodes',code));
        if (jcSnap.exists()) {
          logAction({
            scope:'mess', messId:_ctx.messId, action:'settings.joinCodeRevoke', kind:'delete',
            actorUid:_ctx.profile.uid, actorName:_ctx.profile.name||_ctx.profile.email||'', actorRole:_ctx.myMessRole,
            path:['joinCodes',code], before:jcSnap.data(), after:null, batchId,
          });
        }
      } catch(e) {}
    }
    toast(t('joincode_revoked'),'ok');
    await _loadJoinCode(root);
  } catch(err) { toast(t('error_prefix')+err.message,'er'); }
}

