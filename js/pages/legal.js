import { t } from '../utils.js';
// legal.js — গোপনীয়তা নীতি ও ব্যবহারের শর্তাবলী (লগইন করা থাকুক বা না থাকুক,
// দুই অবস্থাতেই খোলা যাবে — router.js এ auth-check এর আগেই এই পেজ চেক হয়)

export async function render(root, { page='privacy' } = {}) {
  const isPrivacy = page === 'privacy';
  root.innerHTML = `
<div class="lw" style="align-items:flex-start;overflow-y:auto">
  <div class="lw-orb o1"></div>
  <div class="lw-orb o2"></div>
  <div class="lc" style="max-width:640px;margin:24px auto;text-align:left;max-height:none">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:18px">
      <button id="__legal-back" style="background:none;border:1px solid #2a4a35;color:#c8e6d0;
        border-radius:8px;padding:6px 12px;font-size:13px;cursor:pointer;font-family:inherit">${t('legal_36')}</button>
      <div style="display:flex;gap:6px;margin-left:auto">
        <button id="__legal-tab-privacy" class="lb" style="${isPrivacy?'text-decoration:underline':''}">${t('legal_37')}</button>
        <span style="color:#8aaa90;font-size:12px">|</span>
        <button id="__legal-tab-terms" class="lb" style="${!isPrivacy?'text-decoration:underline':''}">${t('legal_38')}</button>
      </div>
    </div>
    <div style="color:#dcece0;font-size:13px;line-height:1.9">
      ${isPrivacy ? _privacyContent() : _termsContent()}
    </div>
  </div>
</div>`;

  root.querySelector('#__legal-back').addEventListener('click', () => {
    location.hash = '';
    window.dispatchEvent(new Event('hashchange'));
  });
  root.querySelector('#__legal-tab-privacy').addEventListener('click', () => {
    location.hash = '#privacy';
    window.dispatchEvent(new Event('hashchange'));
  });
  root.querySelector('#__legal-tab-terms').addEventListener('click', () => {
    location.hash = '#terms';
    window.dispatchEvent(new Event('hashchange'));
  });
}

function _h(text) { return `<h2 style="font-size:16px;font-weight:700;color:#fff;margin:22px 0 8px">${text}</h2>`; }
function _p(text) { return `<p style="margin-bottom:10px">${text}</p>`; }

function _privacyContent() {
  return `
<h1 style="font-size:20px;font-weight:700;color:#fff;margin-bottom:6px">${t('legal_71')}</h1>
<p style="font-size:11px;color:#8aaa90;margin-bottom:18px">${t('legal_72')}</p>

${_p(`${t('legal_39')} <strong>${t('legal_40')}</strong> ${t('legal_41')} <strong>${t('legal_42')}</strong> ${t('legal_43')}`)}

${_h(t('legal_44'))}
${_p(`• <strong>${t('legal_45')}</strong> ${t('legal_46')}`)}
${_p(`• <strong>${t('legal_47')}</strong> ${t('legal_48')}`)}
${_p(`• <strong>${t('legal_49')}</strong> ${t('legal_50')}`)}
${_p(`• <strong>${t('legal_51')}</strong> ${t('legal_52')}`)}

${_h(t('legal_53'))}
${_p(t('legal_54'))}

${_h(t('legal_55'))}
${_p(`${t('legal_56')} <strong>${t('legal_40')}</strong> ${t('legal_57')}`)}
${_p(t('legal_58'))}
${_p(t('legal_59'))}
${_p(t('legal_60'))}
${_p(t('legal_61'))}
${_p(t('legal_62'))}

${_h(t('legal_63'))}
${_p(t('legal_64'))}

${_h(t('legal_65'))}
${_p(t('legal_66'))}

${_h(t('legal_67'))}
${_p(t('legal_68'))}

${_h(t('legal_69'))}
${_p(t('legal_70'))}

<p style="font-size:10px;color:#7a9a80;margin-top:24px;border-top:1px solid #2a4a35;padding-top:10px">
${t('legal_73')}
</p>
`;
}

function _termsContent() {
  return `
<h1 style="font-size:20px;font-weight:700;color:#fff;margin-bottom:6px">${t('legal_104')}</h1>
<p style="font-size:11px;color:#8aaa90;margin-bottom:18px">${t('legal_72')}</p>

${_p(`${t('legal_74')} <strong>${t('legal_75')}</strong>, <strong>${t('legal_76')}</strong> ${t('legal_41')} <strong>${t('legal_40')}</strong> ${t('legal_77')}`)}

${_h(t('legal_78'))}
${_p(t('legal_79'))}

${_h(t('legal_80'))}
${_p(`${t('legal_56')} <strong>${t('legal_81')}</strong> ${t('legal_82')}`)}

${_h(t('legal_83'))}
${_p(t('legal_84'))}
${_p(t('legal_85'))}
${_p(t('legal_86'))}

${_h(t('legal_87'))}
${_p(`<strong>${t('legal_75')}</strong> ${t('legal_88')}`)}

${_h(t('legal_89'))}
${_p(t('legal_90'))}
${_p(t('legal_91'))}
${_p(t('legal_92'))}

${_h(t('legal_93'))}
${_p(t('legal_94'))}
${_p(t('legal_95'))}
${_p(t('legal_96'))}

${_h(t('legal_97'))}
${_p(t('legal_98'))}

${_h(t('legal_99'))}
${_p(t('legal_100'))}

${_h(t('legal_101'))}
${_p(t('legal_102'))}

${_h(t('legal_69'))}
${_p(t('legal_103'))}

<p style="font-size:10px;color:#7a9a80;margin-top:24px;border-top:1px solid #2a4a35;padding-top:10px">
${t('legal_105')}
</p>
`;
}
