// bua-view.js — বুয়া role এর জন্য restricted view: শুধু আজকের মিল (কোন বেলায় কতজন)
// কোনো এডিট/লিংক/অন্য পেজে যাওয়ার অপশন নেই — একদম read-only

import { pad, moName, escapeHtml as _e, t, tf } from '../../utils.js';
import { getCachedMembers } from '../../members-cache.js';
import { getAllMembersMonthMeals, splitGuestBySlot } from '../../meal-schema.js';

const TODAY = new Date();

export async function render(root, ctx) {
  root.innerHTML = `
<div>
  <h2 style="font-size:17px;font-weight:700;color:var(--ink);margin-bottom:4px">${t('bua_view_163')}</h2>
  <p style="font-size:13px;color:var(--ink3);margin-bottom:16px">
    ${TODAY.getDate()} ${moName(TODAY.getMonth())} ${TODAY.getFullYear()}
  </p>
  <div id="bua-slots">${t('auth_10')}</div>
</div>`;

  const slots = ctx.messSettings?.slots || [t('bua_view_164'),t('bua_view_165'),t('bua_view_166')];
  const SICO  = ['☀️','🌤','🌙','🍳','🍱','🌮'];
  const el = root.querySelector('#bua-slots');

  try {
    const members = await getCachedMembers(ctx.messId);
    // ✅ member সংখ্যক read (প্রতি member-এর মাসের doc), আগে ছিল একই — কিন্তু
    // এখন এই একই fetch home.js/meal.js এর সাথে shared cache-ভিত্তিক নয় কারণ
    // bua role আলাদা, তবু schema বদলের কারণে key-format এখন সঠিক।
    const mealsByUid = await getAllMembersMonthMeals(ctx.messId, TODAY.getFullYear(), TODAY.getMonth(), members.map(m=>m.uid));
    const dk = pad(TODAY.getDate());

    const counts = new Array(slots.length).fill(0);
    const gcounts = new Array(slots.length).fill(0);
    members.forEach(m=>{
      const data = mealsByUid[m.uid]?.days?.[dk];
      if (!data) return;
      (data.slots||[]).forEach((on,i)=>{ if(on) counts[i]++; });
      // ✅ গেস্ট যে বেলার সেই বেলার সংখ্যার সাথেই যোগ — রান্নার জন্য ঠিক সংখ্যা দরকার
      splitGuestBySlot(data.guestSlots, slots.length).forEach((n,i)=>{ counts[i]+=n; gcounts[i]+=n; });
    });

    el.innerHTML = `
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px">
  ${slots.map((s,i)=>`
  <div class="card" style="text-align:center;padding:20px 10px">
    <div style="font-size:26px;margin-bottom:6px">${SICO[i]||'🍽'}</div>
    <div style="font-size:13px;color:var(--ink3);margin-bottom:8px">${_e(s)}</div>
    <div style="font-size:28px;font-weight:700;color:var(--g1);font-family:var(--mono)">${counts[i]}</div>
    <div style="font-size:11px;color:var(--ink4)">${tf('bua_view_168',{0:(gcounts[i]>0?` ${tf('bua_view_167',{0:(gcounts[i])})}`:'')})}</div>
  </div>`).join('')}
</div>
<p style="margin-top:20px;font-size:12px;color:var(--ink4);text-align:center">
  ${t('bua_view_169')}
</p>`;
  } catch(err) {
    el.innerHTML = `<p style="font-size:13px;color:var(--r1);text-align:center">${tf('billing_140',{0:(_e(err.message))})}</p>`;
  }
}

