// utils.js — fixed with loading bar support

import {
  getDocs, query, where, documentId
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

import { BN_EXTRA, EN_EXTRA } from './i18n-extra.js';

export let LANG = localStorage.getItem('mm_lang') || 'bn';

export function setLang(l) {
  LANG = l;
  localStorage.setItem('mm_lang', l);
  document.getElementById('html-root')?.setAttribute('lang', l);
  window.dispatchEvent(new Event('mm:langchange'));
}

const TR = {
  bn: {
    months: ['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'],
    days_short: ['রোব','সোম','মঙ্গল','বুধ','বৃহ','শুক্র','শনি'],

    // ── মেস সাইডবার (nav) ──────────────────────────────
    nav_home:'হোম', nav_meal:'মিল এন্ট্রি', nav_bazar:'বাজার হিসাব',
    nav_deposit:'জমা', nav_report:'রিপোর্ট / আমার রিপোর্ট',
    nav_notice:'নোটিশ বোর্ড', nav_poll:'Meal Poll', nav_requests:'অনুমোদন',
    nav_members:'সদস্য', nav_rent:'বাড়ি ভাড়া', nav_monthclose:'মাস সমাপ্তি',
    nav_profile:'আমার প্রোফাইল', nav_billing:'বিলিং', nav_contact:'Contact Us',
    nav_help:'Help / FAQ', nav_settings:'সেটিংস', nav_buaview:'আজকের মিল',
    nav_logout:'লগআউট', nav_activitylog:'কার্যক্রম লগ',

    // ── অ্যাডমিন প্যানেল সাইডবার ────────────────────────
    adm_dashboard:'Dashboard', adm_messes:'মেসসমূহ', adm_users:'ব্যবহারকারী',
    adm_requests:'অনুরোধ', adm_payments:'Payment', adm_reports:'রিপোর্ট',
    adm_broadcast:'বিজ্ঞপ্তি', adm_contact:'যোগাযোগ', adm_settings:'সেটিংস',
    adm_activitylog:'কার্যক্রম লগ',

    // ── কমন অ্যাকশন/স্ট্যাটাস ────────────────────────────
    save:'সংরক্ষণ', cancel:'বাতিল', edit:'সম্পাদনা', delete:'মুছে ফেলুন',
    loading:'লোড হচ্ছে…', failed:'ব্যর্থ', success:'সফল', confirm:'নিশ্চিত করুন',
    search:'খুঁজুন', refresh:'রিফ্রেশ', back:'ফিরে যান', close:'বন্ধ করুন',

    // ── লগইন পেজ ────────────────────────────────────────
    login_tagline:'Smart Mess Management',
    login_desc:'মেসের মিল, বাজার-খরচ, জমা ও হিসাব — সব একসাথে সহজে ট্র্যাক করুন। বন্ধুদের সাথে শেয়ার করা বাসার হিসাব-নিকাশ আর কখনো জটিল মনে হবে না।',
    login_google_btn:'Google দিয়ে সাইন-ইন করুন',
    login_footer:'Google অ্যাকাউন্ট দিয়ে নিরাপদে লগইন করুন',
    login_privacy:'গোপনীয়তা নীতি', login_terms:'শর্তাবলী', login_manual:'ব্যবহার নির্দেশিকা',

    // ── Pending/approval পেজ ─────────────────────────────
    pending_title:'অপেক্ষমাণ',

    // ── Home পেজ ─────────────────────────────────────────
    home_default_morning:'সকাল', home_default_noon:'দুপুর', home_default_night:'রাত',
    btn_today:'আজ',
    home_total_meals:'মোট মিল', home_this_month_mess:'এই মাসে (মেস)',
    home_meal_rate:'মিলের দাম', home_per_meal:'প্রতি মিল',
    home_total_bazar:'মোট বাজার', home_this_month:'এই মাসে',
    home_my_balance:'আমার ব্যালেন্স', home_balance_note:'জমা − আমার খরচ',
    home_todays_meal:'আজকের মিল', home_closed:'🔒 সময় শেষ', home_closes_at:'⏰ {h}:00 পর্যন্ত খোলা',
    unit_people:'জন', total_word:'মোট', unit_meal:'মিল', me_badge:'আমি',
    home_member_wise:'সদস্যভিত্তিক আজকের মিল',
    home_latest_notice:'সর্বশেষ নোটিশ', view_all:'সব দেখুন', home_no_notice:'কোনো নোটিশ নেই',
    home_load_failed:'লোড ব্যর্থ',
    home_receivable:'পাবেন', home_payable:'দেবেন',
    platform_notice:'Platform Notice',
    home_votes_count:'{n}জন ভোট দিয়েছেন', home_vote_success:'ভোট দেওয়া হয়েছে ✓',
    error_prefix:'ব্যর্থ: ',
    dashboard_loading:'ড্যাশবোর্ড লোড হচ্ছে…',

    // ── Meal Entry পেজ ───────────────────────────────────
    meal_day_title:'🍽 মিল দিন', meal_guest_today_label:'গেস্ট মিল (আজ):', meal_guest_label:'গেস্ট',
    btn_save_short:'সেভ', meal_other_member_label:'অন্য সদস্যের মিল দিন',
    meal_apply_btn:'✓ প্রয়োগ', meal_day_detail_title:'📅 দিনের বিস্তারিত',
    meal_loading_members:'সদস্য লোড হচ্ছে…',
    meal_view_all_members:'👥 সবার তালিকা দেখুন ({n} জন)', me_suffix:' (আমি)',
    meal_view_only_note:'🔒 এই দিনের তথ্য শুধু দেখার জন্য — পরিবর্তন করতে পারবেন শুধু মেস অ্যাডমিন/সহ-অ্যাডমিন',
    table_member:'সদস্য', meal_guest_saved:'গেস্ট মিল সংরক্ষণ হয়েছে',
    meal_loading_data:'মিলের তথ্য লোড হচ্ছে…',
    meal_selected_label:'বাছাই', meal_removed_label:'বাদ',
    meal_partial:'আংশিক({n})',
    meal_individual_hint:'উপরে থেকে একটা দিনে ক্লিক করুন — তারপর সেই দিনের বেলা বাছাই করতে পারবেন',
    meal_which_slot_day:'{d} {month} — কোন বেলার মিল?', meal_clear_all_btn:'সব বাদ',
    meal_individual_note:'এই বাছাই শুধু <strong>{d} {month}</strong> তারিখেই প্রযোজ্য হবে। অন্য দিনে ক্লিক করে সেই দিনের জন্য আলাদাভাবে বাছাই করুন।',
    meal_max_slots:'সর্বোচ্চ {max}টি বেলা',
    meal_bulk_hint:'উপরে থেকে একাধিক দিন ক্লিক করে সিলেক্ট করুন (চেকবক্সের মতো) — তারপর নিচে বেলা বাছাই করলে সব সিলেক্ট করা দিনে একসাথে প্রয়োগ হবে',
    meal_bulk_which_slot:'{count}টি দিন সিলেক্ট করা হয়েছে — কোন বেলার মিল?',
    meal_clear_selection_btn:'সিলেকশন খালি', meal_selected_days:'সিলেক্ট করা দিন: {days}',
    meal_bulk_note:'এই বেলা বাছাই <strong>সবগুলো সিলেক্ট করা দিনেই</strong> একইভাবে প্রযোজ্য হবে। আলাদা আলাদা বেলা দিতে চাইলে উপরে "আলাদা আলাদা" মোডে যান।',
    meal_mode_bulk_btn:'🔗 একসাথে (একই বেলা)', meal_mode_individual_btn:'🔀 আলাদা আলাদা',
    meal_bulk_instruction:'একটা দিনে ক্লিক করুন (শুরু), তারপর আরেকটা দিনে ক্লিক করুন (শেষ) — মাঝের সব দিন একসাথে সিলেক্ট হয়ে যাবে',
    meal_range_anchor_set:'শুরু: {d} তারিখ — এবার শেষ দিনে ক্লিক করুন (আবার একই দিনে ক্লিক করলে বাতিল হবে)',
    meal_individual_instruction:'একটা দিনে ক্লিক করলে সেই দিনের বেলা বাছাই করার অপশন নিচে আসবে',
    meal_legend_full:'🟢 সব বেলা আছে', meal_legend_partial:'🟡 আংশিক',
    meal_legend_none:'⬜ মিল নেই', meal_legend_removing:'🔴 বাদ দেওয়া হবে',
    meal_legend_selected:'🔵 সিলেক্ট করা / সম্পাদনা হচ্ছে',
    meal_day_locked_toast:'🔒 এই দিনের মিল পরিবর্তন করা যাবে না — শুধু অ্যাডমিন পারবেন',
    meal_no_changes:'কোনো পরিবর্তন নেই', meal_updating_days:'{n}টি দিন আপডেট হচ্ছে…',
    meal_days_saved:'{n}টি দিনে মিল সেভ', meal_days_cleared:'{n}টি দিন থেকে মিল বাদ',
    meal_conflict_skipped:'এই সদস্য নিজেই সদ্য আপডেট করেছেন — বাতিল হয়েছে, আবার লোড করুন',
    meal_conflict_skipped_days:'{days} তারিখ সদস্য নিজেই সদ্য আপডেট করেছেন তাই বাদ দেওয়া হলো',
    just_now:'এইমাত্র', sec_ago:'{n} সেকেন্ড আগে', min_ago:'{n} মিনিট আগে', hr_ago:'{n} ঘণ্টা আগে',
    refresh_now:'রিফ্রেশ করুন', last_updated:'শেষ আপডেট',

    // ── সাধারণ ফর্ম/টেবিল লেবেল (একাধিক পেজে ব্যবহৃত) ─────
    lbl_date:'তারিখ', lbl_category:'বিভাগ', lbl_item:'আইটেম', lbl_amount:'পরিমাণ (৳)',
    lbl_amount_short:'পরিমাণ', lbl_note_optional:'নোট (ঐচ্ছিক)', lbl_note:'নোট',
    placeholder_details:'বিস্তারিত…',
    badge_approved:'✓ অনুমোদিত', badge_rejected:'✗ বাতিল', badge_pending:'⏳ অপেক্ষামাণ',
    confirm_delete:'মুছে ফেলবেন?', toast_approved:'অনুমোদন দেওয়া হয়েছে',
    toast_rejected:'বাতিল হয়েছে', toast_deleted:'মুছে ফেলা হয়েছে',
    load_failed_prefix:'লোড ব্যর্থ: ', col_status:'অবস্থা', col_action:'অ্যাকশন',
    unknown_member:'অজানা',

    // ── Bazar পেজ ─────────────────────────────────────────
    bazar_add_new_title:'➕ নতুন বাজার যোগ করুন', bazar_add_btn:'+ বাজার যোগ করুন',
    bazar_list_title:'📋 বাজারের তালিকা', bazar_placeholder_item:'কী কিনলেন',
    bazar_pending_info:'({n}টি অনুমোদনের অপেক্ষায়)',
    bazar_view_date:'📅 তারিখ', bazar_view_member:'👤 সদস্য',
    bazar_to_deposit_tag:'💰 জমায়',
    bazar_deposit_note_prefix:'বাজার: {item}',
    bazar_and_deposit_added:'বাজার ও জমা ({amt}) উভয়ই যোগ হয়েছে ✓',
    bazar_added:'বাজার যোগ হয়েছে ✓',
    bazar_fields_required:'তারিখ, আইটেম ও পরিমাণ দিন',
    bazar_no_entries_month:'এই মাসে কোনো বাজার নেই',

    // ── Deposit পেজ ───────────────────────────────────────
    deposit_add_new_title:'💰 নতুন জমা যোগ করুন', deposit_add_btn:'+ যোগ করুন',
    deposit_list_title:'💳 জমা তালিকা', lbl_member:'সদস্য',
    deposit_total_label:'মোট জমা',
    deposit_no_entries_month:'এই মাসে কোনো জমা নেই',
    deposit_select_member:'সদস্য নির্বাচন করুন', deposit_enter_date:'তারিখ দিন',
    deposit_enter_amount:'পরিমাণ দিন', deposit_added:'জমা যোগ হয়েছে',
    deposit_confirm_delete:'জমা মুছে ফেলবেন?',

    // ── Report পেজ ────────────────────────────────────────
    report_tab_mess:'📊 মেস রিপোর্ট', report_tab_mine:'📋 আমার রিপোর্ট',
    report_export_pdf_all:'🖨️ সবার রিপোর্ট (PDF)',
    report_member_wise_title:'👥 সদস্য ভিত্তিক হিসাব',
    th_meal:'মিল', th_total_meal:'মোট মিল', th_meal_cost:'মিল খরচ',
    th_deposit:'জমা', th_balance:'ব্যালেন্স',
    report_meal_calendar_title:'📅 মিল ক্যালেন্ডার', report_rent_title:'🏠 বাসা ভাড়া',
    report_total_rent:'মোট ভাড়া', report_total_deposit:'মোট জমা', report_total_due:'মোট বকেয়া',
    report_per_head:'জনপ্রতি', report_per_head_rent:'জনপ্রতি ভাড়া', report_due_label:'বকেয়া',
    report_extra_paid:'অতিরিক্ত {amt}', report_no_members:'কোনো সদস্য নেই',
    report_this_month_meal:'এই মাসে মিল', report_deposited:'জমা দিয়েছি',
    report_my_rent_share:'🏠 আমার ভাড়ার ভাগ', report_rent_paid:'ভাড়া জমা দিয়েছি',
    report_rent_due:'ভাড়া বকেয়া', report_6month_chart_title:'📊 বিগত ৬ মাসের মিল',
    report_this_month_tx_title:'💰 এই মাসের লেনদেন', report_my_meal_calendar_title:'📅 আমার মিল ক্যালেন্ডার',
    report_no_tx_month:'এই মাসে কোনো লেনদেন নেই',
    tx_type_deposit:'জমা', tx_type_bazar:'বাজার', th_type:'ধরন', th_details:'বিবরণ',
    xlsx_not_loaded:'XLSX লোড হয়নি', default_mess_name:'মেস',

    // ── Members পেজ ───────────────────────────────────────
    members_title:'👥 সদস্য ব্যবস্থাপনা', members_total_count:'মোট {n}জন সদস্য',
    members_invite_title:'📨 নতুন সদস্য আমন্ত্রণ করুন', lbl_gmail_required:'Gmail ঠিকানা *',
    lbl_role:'ভূমিকা', role_member:'সদস্য', role_coadmin:'কো-অ্যাডমিন',
    role_bua_desc:'👨‍🍳 শেফ কুক (শুধু আজকের মিল দেখবে)', btn_send_invite:'📤 আমন্ত্রণ পাঠান',
    members_invite_note:'📧 Gmail এ ইমেইল + 🔗 কপি লিংক — দুটোই পাঠানো হবে',
    members_invite_sent_title:'✅ আমন্ত্রণ পাঠানো হয়েছে', lbl_invite_link:'আমন্ত্রণ লিংক (কপি করুন)',
    btn_copy:'📋 কপি', members_pending_invites_title:'⏳ Pending Invites',
    members_all_title:'👥 সকল সদস্য', members_search_placeholder:'🔍 নম্বর, নাম বা ইমেইল খুঁজুন…',
    you_suffix:' (আপনি)', role_admin_badge:'🔑 অ্যাডমিন', role_coadmin_badge:'🛡 কো-অ্যাডমিন',
    role_member_badge:'👤 সদস্য', role_bua_badge:'👨‍🍳 শেফ কুক',
    members_count_toggle_title:'বন্ধ থাকলে ভাড়া/হিসাবের মাথাপিছু ভাগে এই সদস্য ধরা হবে না',
    members_count_toggle_label:'হিসাবে গণনা', btn_remove:'বের করুন',
    no_matches_found:'কোনো মিল পাওয়া যায়নি', members_none:'কোনো সদস্য নেই',
    members_no_pending_invites:'কোনো অপেক্ষমাণ আমন্ত্রণ নেই', expired_label:'মেয়াদ শেষ',
    active_label:'সক্রিয়', btn_link:'🔗 Link', btn_cancel_short:'🗑 বাতিল',
    members_enter_valid_gmail:'সঠিক Gmail দিন', members_email_already_member:'এই ইমেইল ইতিমধ্যে সদস্য',
    members_limit_reached:'সর্বোচ্চ {limit} জন সদস্য সীমায় পৌঁছেছে। প্ল্যান আপগ্রেড করুন।',
    sending_label:'পাঠানো হচ্ছে…', members_sending_invite:'আমন্ত্রণ পাঠানো হচ্ছে…',
    members_email_sent:'✅ {email} এ ইমেইল পাঠানো হয়েছে',
    members_email_failed:'⚠️ ইমেইল পাঠানো যায়নি — লিংক কপি করে পাঠান',
    members_emailjs_not_loaded:'⚠️ EmailJS লোড হয়নি — লিংক কপি করে পাঠান',
    members_invite_created:'আমন্ত্রণ তৈরি হয়েছে!', members_invite_failed_prefix:'আমন্ত্রণ ব্যর্থ: ',
    members_link_copied:'লিংক কপি হয়েছে! ✓', members_copy_link_note:'🔗 এই লিংক টি কপি করে পাঠান',
    members_confirm_remove:'"{name}" কে বের করবেন?', members_removing:'সরানো হচ্ছে…',
    members_removed:'সদস্য সরানো হয়েছে ✓', members_confirm_cancel_invite:'আমন্ত্রণ বাতিল করবেন?',
    cancelling_label:'বাতিল হচ্ছে…', members_invite_cancelled:'আমন্ত্রণ বাতিল হয়েছে ✓',
    members_count_on:'হিসাবে গণনা করা হবে ✓', members_count_off:'হিসাব থেকে বাদ দেওয়া হয়েছে ✓',
    members_confirm_role_change:'{name} এর ভূমিকা "{label}" করবেন?',
    members_changing_role:'ভূমিকা পরিবর্তন হচ্ছে…', members_role_changed:'ভূমিকা "{label}" করা হয়েছে ✓',
    role_label_admin:'Admin', role_label_coadmin:'কো-অ্যাডমিন', role_label_bua:'শেফ কুক', role_label_member:'সদস্য',

    // ── Settings পেজ ──────────────────────────────────────
    settings_title:'⚙️ সেটিংস', settings_admin_only:'সেটিংস শুধুমাত্র মেস অ্যাডমিন পরিবর্তন করতে পারবেন।',
    update_card_title:'🔄 অ্যাপ আপডেট',
    update_card_desc:'নতুন আপডেট থাকলে ক্যাশ মুছে নতুন ডাউনলোড হবে। অ্যাপ ইনস্টল করা থাকলেও কাজ করবে।',
    btn_check_update:'🔍 আপডেট চেক করুন', btn_force_reload:'⚡ Force Reload',
    mess_info_title:'🏠 মেসের তথ্য', lbl_mess_name:'মেসের নাম', lbl_address:'ঠিকানা',
    btn_confirm_save:'✓ সংরক্ষণ', join_code_title:'🔑 মেস জয়েন কোড',
    join_code_desc:'এই ৬-সংখ্যার কোড দিয়ে নতুন সদস্য সরাসরি মেসে যোগ দিতে পারবে। কোড শেয়ার করুন — আমন্ত্রণ লিংকের বিকল্প সহজ উপায়।',
    btn_gen_new_code:'🔄 নতুন কোড তৈরি করুন', btn_revoke_code:'🚫 কোড বাতিল করুন',
    slots_title:'🍽 খাবারের বেলা', slots_max_note:'সর্বোচ্চ ৫টি বেলা', btn_add_slot:'+ নতুন বেলা',
    lbl_cutoff_hour:'মিলের শেষ সময় (ঘণ্টা ০-২৩)', lbl_max_meals_day:'দিনে সর্বোচ্চ মিল',
    auto_deposit_title:'💰 বাজারে স্বয়ংক্রিয় জমা',
    auto_deposit_desc:'চালু থাকলে যে বাজার করবে তার নামে স্বয়ংক্রিয়ভাবে জমা যোগ হবে',
    toggle_on:'চালু', toggle_off:'বন্ধ', rent_title:'🏡 বাড়ি ভাড়া', rent_enable_label:'বাড়ি ভাড়া চালু করুন',
    lbl_house_rent:'🏠 বাসা ভাড়া (৳)', lbl_gas:'🔥 গ্যাস (৳)', lbl_electric:'💡 বিদ্যুৎ (৳)',
    lbl_water:'💧 পানি (৳)', lbl_bua_pay:'🧹 বুয়া (৳)', placeholder_slot_name:'বেলার নাম',
    settings_max_slots_error:'সর্বোচ্চ ৫টি বেলা', settings_new_slot_default:'নতুন বেলা',
    settings_min_1_slot:'কমপক্ষে ১টি বেলা রাখুন', settings_enter_mess_name:'মেসের নাম দিন',
    settings_saved:'✓ সংরক্ষণ হয়েছে', settings_mess_updated:'মেস তথ্য আপডেট হয়েছে',
    settings_enter_1_slot:'কমপক্ষে ১টি বেলা দিন', settings_slots_saved:'বেলা সেটিংস সংরক্ষণ হয়েছে',
    settings_rent_saved:'ভাড়া সেটিংস সংরক্ষণ হয়েছে', update_checking:'চেক হচ্ছে…',
    update_found:'✅ নতুন আপডেট পাওয়া গেছে! রিলোড হচ্ছে…', update_latest:'✓ অ্যাপ সর্বশেষ ভার্সনে আছে',
    update_check_failed:'⚠️ চেক করতে ব্যর্থ: ', update_clearing:'⏳ ক্যাশ মুছে নতুন করে লোড হচ্ছে…',
    joincode_current:'বর্তমান কোড', joincode_expired:'⚠️ মেয়াদ শেষ — নতুন কোড তৈরি করুন',
    joincode_expiry_label:'মেয়াদ: ', joincode_none:'কোনো সক্রিয় কোড নেই',
    joincode_created:'নতুন কোড তৈরি হয়েছে: {code} ✓',
    joincode_revoke_confirm:'কোডটি বাতিল করবেন? নতুন কোড ছাড়া কেউ যোগ দিতে পারবে না।',
    joincode_revoked:'কোড বাতিল করা হয়েছে',

    // ── Notice পেজ ────────────────────────────────────────
    notice_board_title:'📢 নোটিশ বোর্ড', notice_board_desc:'মেসের সব সদস্য নোটিশ দেখতে পারবেন',
    btn_refresh:'🔄 রিফ্রেশ', notice_write_title:'✏️ নতুন নোটিশ লিখুন',
    notice_placeholder:'নোটিশের বিষয় লিখুন… (সর্বোচ্চ ৫০০ অক্ষর)', btn_send_notice:'📤 নোটিশ দিন',
    notice_none_yet:'এখনো কোনো নোটিশ নেই', btn_delete_short:'🗑 মুছুন',
    notice_enter_text:'নোটিশের বিষয় লিখুন', notice_sent:'নোটিশ দেওয়া হয়েছে',
    notice_send_failed_prefix:'পাঠানো যায়নি: ', notice_confirm_delete:'নোটিশটি মুছে ফেলবেন?',
    notice_delete_failed_prefix:'মুছতে ব্যর্থ: ',

    // ── Poll পেজ ──────────────────────────────────────────
    poll_desc:'আজকের রান্নায় ভোট দিন', poll_show_expired:'মেয়াদ শেষ দেখুন',
    poll_create_title:'➕ নতুন পোল তৈরি করুন', lbl_question:'প্রশ্ন *',
    poll_question_placeholder:'যেমন: আজকের দুপুরের রান্না কী হবে?',
    lbl_options:'অপশন (একটি করে লিখুন)', poll_option_placeholder:'Option {n}',
    btn_add_option:'+ অপশন যোগ করুন', lbl_expires_in:'শেষ হবে',
    poll_expires_1h:'১ ঘণ্টা পরে', poll_expires_3h:'৩ ঘণ্টা পরে', poll_expires_6h:'৬ ঘণ্টা পরে',
    poll_expires_12h:'১২ ঘণ্টা পরে', poll_expires_24h:'২৪ ঘণ্টা পরে',
    btn_create_poll:'🗳️ পোল তৈরি করুন', poll_min_2_options:'কমপক্ষে ২টি অপশন থাকতে হবে',
    poll_ended_badge:'শেষ', poll_time_left_suffix:' বাকি', poll_no_polls:'কোনো পোল নেই',
    poll_no_active_polls:'কোনো সক্রিয় পোল নেই', poll_create_hint:'উপরে নতুন পোল তৈরি করুন',
    btn_vote:'Vote', btn_delete_poll:'🗑 পোল মুছুন',
    poll_time_0min:'০ মিনিট', poll_time_hm:'{h} ঘণ্টা {m} মিনিট', poll_time_m:'{m} মিনিট',
    poll_enter_question:'প্রশ্ন লিখুন', poll_enter_2_options:'কমপক্ষে ২টি অপশন দিন',
    poll_creating:'তৈরি হচ্ছে…', poll_creating_toast:'পোল তৈরি হচ্ছে…',
    poll_created:'পোল তৈরি হয়েছে ✓', poll_already_voted:'আপনি ইতিমধ্যে ভোট দিয়েছেন',
    poll_ended_error:'পোল শেষ হয়ে গেছে', poll_confirm_delete:'পোল মুছে ফেলবেন?',
    poll_deleted:'পোল মুছে ফেলা হয়েছে',

    // ── Rent পেজ ──────────────────────────────────────────
    rent_disabled_notice:'বাড়ি ভাড়া বিভাগ চালু নেই।', rent_enable_from_settings:'⚙️ সেটিংস থেকে চালু করুন',
    rent_ask_admin:'মেস অ্যাডমিনকে চালু করতে বলুন।',
    rent_total_title:'💵 মোট ভাড়া', rent_total_paid:'💰 মোট জমা', rent_total_due_short:'⏳ মোট বকেয়া',
    home_rent_title:'বাড়ি ভাড়া', view_details:'বিস্তারিত',
    home_my_rent:'আমার ভাড়া', home_total_incl_rent:'ভাড়াসহ আমার মোট', home_rent_items_title:'বাসা ভাড়া ও অন্যান্য খরচ', home_item_total:'মোট', home_my_share:'আমার ভাগ', home_my_rent_total:'আমার মোট ভাড়া', home_rent_due_me:'বাকি', home_grand_title:'সর্বমোট হিসাব (খাবার + ভাড়া)', home_grand_food:'🍽 খাবার', home_grand_rent:'🏠 ভাড়া', home_grand_total:'সর্বমোট', home_rent_not_set:'এই মাসের ভাড়া এখনো সেট করা হয়নি', dep_mode_food:'🍽 খাবার জমা', dep_mode_rent:'🏠 ভাড়া জমা', dep_rent_note:'ভাড়া জমা এখান থেকেই যোগ হবে, তবে এই জমার তালিকায় না দেখিয়ে বাড়ি ভাড়া ট্যাবে দেখাবে।', dep_view_rent:'বাড়ি ভাড়া ট্যাবে দেখুন →', rent_pay_btn:'💰 ভাড়া জমা দিন', rent_pay_hint:'ভাড়া জমা দিতে "জমা" পেজে যাবে — সেখানে "ভাড়া জমা" বেছে নেওয়া থাকবে।', home_incl_guest:'{n} গেস্টসহ', lbl_guest_incl:'গেস্টসহ', report_rent_item:'খাত', home_paid_short:'জমা', home_meal_part:'মিল', home_rent_part:'ভাড়া',
    rent_split_title:'👥 সদস্যপ্রতি ভাড়া, জমা ও বকেয়া', rent_add_deposit_title:'➕ ভাড়া জমা যোগ করুন',
    btn_add_deposit:'+ জমা যোগ করুন', rent_deposit_list_title:'📋 এই মাসের ভাড়া জমার তালিকা',
    rent_update_title:'✏️ ভাড়া আপডেট করুন', btn_copy_prev_month:'⧉ গত মাসের ভাড়া কপি করুন',
    th_rent_per_head:'ভাড়া (জনপ্রতি)', rent_split_summary:'মোট {total} ÷ {n}জন = {perHead} জনপ্রতি',
    rent_excluded_note:'ℹ️ {n} জন এই ভাগে ধরা হয়নি (গণনার বাইরে সেট করা)',
    rent_no_deposits_month:'এই মাসে কোনো ভাড়া জমা নেই',
    rent_select_member:'সদস্য নির্বাচন করুন', rent_enter_amount:'পরিমাণ দিন',
    rent_deposit_added:'ভাড়া জমা যোগ হয়েছে', rent_confirm_delete_deposit:'এই ভাড়া জমা মুছে ফেলবেন?',
    rent_no_data_for_month:'{month} {year} এর কোনো ভাড়া তথ্য পাওয়া যায়নি',
    rent_copied_from:'{month} {year} থেকে কপি হয়েছে — "✓ সংরক্ষণ" চাপলে এই মাসের জন্য সংরক্ষণ হবে',
    rent_saved:'ভাড়া সংরক্ষণ হয়েছে',
  },
  en: {
    months: ['January','February','March','April','May','June','July','August','September','October','November','December'],
    days_short: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],

    nav_home:'Home', nav_meal:'Meal Entry', nav_bazar:'Bazar Accounts',
    nav_deposit:'Deposit', nav_report:'Report / My Report',
    nav_notice:'Notice Board', nav_poll:'Meal Poll', nav_requests:'Approvals',
    nav_members:'Members', nav_rent:'House Rent', nav_monthclose:'Close Month',
    nav_profile:'My Profile', nav_billing:'Billing', nav_contact:'Contact Us',
    nav_help:'Help / FAQ', nav_settings:'Settings', nav_buaview:"Today's Meals",
    nav_logout:'Logout', nav_activitylog:'Activity Log',

    adm_dashboard:'Dashboard', adm_messes:'Messes', adm_users:'Users',
    adm_requests:'Requests', adm_payments:'Payment', adm_reports:'Reports',
    adm_broadcast:'Notifications', adm_contact:'Contact', adm_settings:'Settings',
    adm_activitylog:'Activity Log',

    save:'Save', cancel:'Cancel', edit:'Edit', delete:'Delete',
    loading:'Loading…', failed:'Failed', success:'Success', confirm:'Confirm',
    search:'Search', refresh:'Refresh', back:'Back', close:'Close',

    login_tagline:'Smart Mess Management',
    login_desc:'Track your mess meals, grocery expenses, deposits, and accounts — all in one place. Splitting bills with roommates has never been this simple.',
    login_google_btn:'Sign in with Google',
    login_footer:'Sign in securely with your Google account',
    login_privacy:'Privacy Policy', login_terms:'Terms of Service', login_manual:'User Manual',

    pending_title:'Pending',

    // ── Home page ────────────────────────────────────────
    home_default_morning:'Morning', home_default_noon:'Noon', home_default_night:'Night',
    btn_today:'Today',
    home_total_meals:'Total Meals', home_this_month_mess:'This month (mess)',
    home_meal_rate:'Meal Rate', home_per_meal:'per meal',
    home_total_bazar:'Total Bazar', home_this_month:'This month',
    home_my_balance:'My Balance', home_balance_note:'Deposit − my cost',
    home_todays_meal:"Today's Meal", home_closed:'🔒 Closed', home_closes_at:'⏰ Closes at {h}:00',
    unit_people:'people', total_word:'Total', unit_meal:'meals', me_badge:'Me',
    home_member_wise:"Today's Meal by Member",
    home_latest_notice:'Latest Notice', view_all:'View All', home_no_notice:'No notice yet',
    home_load_failed:'Failed to load',
    home_receivable:'to receive', home_payable:'to pay',
    platform_notice:'Platform Notice',
    home_votes_count:'{n} people voted', home_vote_success:'Vote recorded ✓',
    error_prefix:'Failed: ',
    dashboard_loading:'Loading dashboard…',

    // ── Meal Entry page ──────────────────────────────────
    meal_day_title:'🍽 Meal Entry', meal_guest_today_label:'Guest meals (today):', meal_guest_label:'Guest',
    btn_save_short:'Save', meal_other_member_label:"Enter meal for another member",
    meal_apply_btn:'✓ Apply', meal_day_detail_title:'📅 Day Details',
    meal_loading_members:'Loading members…',
    meal_view_all_members:'👥 View all ({n} people)', me_suffix:' (Me)',
    meal_view_only_note:'🔒 This day is view-only — only Mess Admin/Co-Admin can change it',
    table_member:'Member', meal_guest_saved:'Guest meal saved',
    meal_loading_data:'Loading meal data…',
    meal_selected_label:'Selected', meal_removed_label:'Removed',
    meal_partial:'Partial({n})',
    meal_individual_hint:"Click a day above — then you can choose that day's meal slots",
    meal_which_slot_day:'{d} {month} — which slot?', meal_clear_all_btn:'Clear all',
    meal_individual_note:'This selection applies only to <strong>{d} {month}</strong>. Click another day to select separately for it.',
    meal_max_slots:'Maximum {max} slots',
    meal_bulk_hint:'Click multiple days above to select them (like checkboxes) — then choose a slot below to apply to all selected days at once',
    meal_bulk_which_slot:'{count} days selected — which slot?',
    meal_clear_selection_btn:'Clear selection', meal_selected_days:'Selected days: {days}',
    meal_bulk_note:'This slot choice applies the same way to <strong>all selected days</strong>. To set different slots per day, switch to "Individual" mode above.',
    meal_mode_bulk_btn:'🔗 Together (same slot)', meal_mode_individual_btn:'🔀 Individual',
    meal_bulk_instruction:'Click one day (start), then click another (end) — every day in between gets selected together',
    meal_range_anchor_set:'Start: day {d} — now click the end day (click it again to cancel)',
    meal_individual_instruction:'Click a day to reveal slot options for that day below',
    meal_legend_full:'🟢 All slots taken', meal_legend_partial:'🟡 Partial',
    meal_legend_none:'⬜ No meal', meal_legend_removing:'🔴 Will be removed',
    meal_legend_selected:'🔵 Selected / editing',
    meal_day_locked_toast:"🔒 This day's meal can't be changed — only Admin can",
    meal_no_changes:'No changes', meal_updating_days:'Updating {n} day(s)…',
    meal_days_saved:'{n} day(s) saved', meal_days_cleared:'{n} day(s) cleared',
    meal_conflict_skipped:'This member just updated it themselves — cancelled, please reload',
    meal_conflict_skipped_days:'Day(s) {days} skipped — the member updated them just now',
    just_now:'just now', sec_ago:'{n}s ago', min_ago:'{n}m ago', hr_ago:'{n}h ago',
    refresh_now:'Refresh', last_updated:'Last updated',

    // ── Common form/table labels (used across pages) ──────
    lbl_date:'Date', lbl_category:'Category', lbl_item:'Item', lbl_amount:'Amount (৳)',
    lbl_amount_short:'Amount', lbl_note_optional:'Note (optional)', lbl_note:'Note',
    placeholder_details:'Details…',
    badge_approved:'✓ Approved', badge_rejected:'✗ Rejected', badge_pending:'⏳ Pending',
    confirm_delete:'Delete this?', toast_approved:'Approved',
    toast_rejected:'Rejected', toast_deleted:'Deleted',
    load_failed_prefix:'Failed to load: ', col_status:'Status', col_action:'Action',
    unknown_member:'Unknown',

    // ── Bazar page ───────────────────────────────────────
    bazar_add_new_title:'➕ Add New Bazar', bazar_add_btn:'+ Add Bazar',
    bazar_list_title:'📋 Bazar List', bazar_placeholder_item:'What did you buy',
    bazar_pending_info:'({n} pending approval)',
    bazar_view_date:'📅 Date', bazar_view_member:'👤 Member',
    bazar_to_deposit_tag:'💰 To deposit',
    bazar_deposit_note_prefix:'Bazar: {item}',
    bazar_and_deposit_added:'Bazar and deposit ({amt}) both added ✓',
    bazar_added:'Bazar added ✓',
    bazar_fields_required:'Enter date, item and amount',
    bazar_no_entries_month:'No bazar entries this month',

    // ── Deposit page ─────────────────────────────────────
    deposit_add_new_title:'💰 Add New Deposit', deposit_add_btn:'+ Add',
    deposit_list_title:'💳 Deposit List', lbl_member:'Member',
    deposit_total_label:'Total Deposit',
    deposit_no_entries_month:'No deposits this month',
    deposit_select_member:'Select a member', deposit_enter_date:'Enter a date',
    deposit_enter_amount:'Enter an amount', deposit_added:'Deposit added',
    deposit_confirm_delete:'Delete this deposit?',

    // ── Report page ──────────────────────────────────────
    report_tab_mess:'📊 Mess Report', report_tab_mine:'📋 My Report',
    report_export_pdf_all:'🖨️ All Members Report (PDF)',
    report_member_wise_title:'👥 Member-wise Accounts',
    th_meal:'Meal', th_total_meal:'Total Meal', th_meal_cost:'Meal Cost',
    th_deposit:'Deposit', th_balance:'Balance',
    report_meal_calendar_title:'📅 Meal Calendar', report_rent_title:'🏠 House Rent',
    report_total_rent:'Total Rent', report_total_deposit:'Total Deposit', report_total_due:'Total Due',
    report_per_head:'Per Head', report_per_head_rent:'Rent per Head', report_due_label:'Due',
    report_extra_paid:'Extra {amt}', report_no_members:'No members',
    report_this_month_meal:'Meals this month', report_deposited:'Deposited',
    report_my_rent_share:'🏠 My Rent Share', report_rent_paid:'Rent Paid',
    report_rent_due:'Rent Due', report_6month_chart_title:'📊 Last 6 Months Meals',
    report_this_month_tx_title:"💰 This Month's Transactions", report_my_meal_calendar_title:'📅 My Meal Calendar',
    report_no_tx_month:'No transactions this month',
    tx_type_deposit:'Deposit', tx_type_bazar:'Bazar', th_type:'Type', th_details:'Details',
    xlsx_not_loaded:'XLSX not loaded', default_mess_name:'Mess',

    // ── Members page ─────────────────────────────────────
    members_title:'👥 Member Management', members_total_count:'{n} total members',
    members_invite_title:'📨 Invite New Member', lbl_gmail_required:'Gmail Address *',
    lbl_role:'Role', role_member:'Member', role_coadmin:'Co-Admin',
    role_bua_desc:"👨‍🍳 Chef Cook (sees today's meal only)", btn_send_invite:'📤 Send Invite',
    members_invite_note:'📧 Email + 🔗 copy link — both will be sent',
    members_invite_sent_title:'✅ Invite Sent', lbl_invite_link:'Invite Link (copy it)',
    btn_copy:'📋 Copy', members_pending_invites_title:'⏳ Pending Invites',
    members_all_title:'👥 All Members', members_search_placeholder:'🔍 Search by number, name or email…',
    you_suffix:' (You)', role_admin_badge:'🔑 Admin', role_coadmin_badge:'🛡 Co-Admin',
    role_member_badge:'👤 Member', role_bua_badge:'👨‍🍳 Chef Cook',
    members_count_toggle_title:"If off, this member won't be counted in rent/expense per-head split",
    members_count_toggle_label:'Count in split', btn_remove:'Remove',
    no_matches_found:'No matches found', members_none:'No members',
    members_no_pending_invites:'No pending invites', expired_label:'Expired',
    active_label:'Active', btn_link:'🔗 Link', btn_cancel_short:'🗑 Cancel',
    members_enter_valid_gmail:'Enter a valid Gmail address', members_email_already_member:'This email is already a member',
    members_limit_reached:'Reached the limit of {limit} members. Please upgrade your plan.',
    sending_label:'Sending…', members_sending_invite:'Sending invite…',
    members_email_sent:'✅ Email sent to {email}',
    members_email_failed:'⚠️ Email could not be sent — copy the link instead',
    members_emailjs_not_loaded:'⚠️ EmailJS did not load — copy the link instead',
    members_invite_created:'Invite created!', members_invite_failed_prefix:'Invite failed: ',
    members_link_copied:'Link copied! ✓', members_copy_link_note:'🔗 Copy and share this link',
    members_confirm_remove:'Remove "{name}"?', members_removing:'Removing…',
    members_removed:'Member removed ✓', members_confirm_cancel_invite:'Cancel this invite?',
    cancelling_label:'Cancelling…', members_invite_cancelled:'Invite cancelled ✓',
    members_count_on:'Now counted in split ✓', members_count_off:'Excluded from split ✓',
    members_confirm_role_change:'Set {name}\\u2019s role to "{label}"?',
    members_changing_role:'Changing role…', members_role_changed:'Role set to "{label}" ✓',
    role_label_admin:'Admin', role_label_coadmin:'Co-Admin', role_label_bua:'Chef Cook', role_label_member:'Member',

    // ── Settings page ────────────────────────────────────
    settings_title:'⚙️ Settings', settings_admin_only:'Only the Mess Admin can change Settings.',
    update_card_title:'🔄 App Update',
    update_card_desc:"If there's an update, the cache will be cleared and it'll download fresh. Works even if the app is installed.",
    btn_check_update:'🔍 Check for Update', btn_force_reload:'⚡ Force Reload',
    mess_info_title:'🏠 Mess Info', lbl_mess_name:'Mess Name', lbl_address:'Address',
    btn_confirm_save:'✓ Save', join_code_title:'🔑 Mess Join Code',
    join_code_desc:'New members can join the mess directly using this 6-digit code. Share it — a simpler alternative to an invite link.',
    btn_gen_new_code:'🔄 Generate New Code', btn_revoke_code:'🚫 Revoke Code',
    slots_title:'🍽 Meal Slots', slots_max_note:'Maximum 5 slots', btn_add_slot:'+ New Slot',
    lbl_cutoff_hour:'Meal Cutoff Time (hour 0-23)', lbl_max_meals_day:'Max Meals per Day',
    auto_deposit_title:'💰 Auto-Deposit on Bazar',
    auto_deposit_desc:'When on, a deposit is automatically added under the name of whoever does the bazar',
    toggle_on:'On', toggle_off:'Off', rent_title:'🏡 House Rent', rent_enable_label:'Enable house rent',
    lbl_house_rent:'🏠 House Rent (৳)', lbl_gas:'🔥 Gas (৳)', lbl_electric:'💡 Electricity (৳)',
    lbl_water:'💧 Water (৳)', lbl_bua_pay:'🧹 Bua (৳)', placeholder_slot_name:'Slot name',
    settings_max_slots_error:'Maximum 5 slots', settings_new_slot_default:'New slot',
    settings_min_1_slot:'Keep at least 1 slot', settings_enter_mess_name:'Enter a mess name',
    settings_saved:'✓ Saved', settings_mess_updated:'Mess info updated',
    settings_enter_1_slot:'Enter at least 1 slot', settings_slots_saved:'Slot settings saved',
    settings_rent_saved:'Rent settings saved', update_checking:'Checking…',
    update_found:'✅ New update found! Reloading…', update_latest:'✓ App is up to date',
    update_check_failed:'⚠️ Check failed: ', update_clearing:'⏳ Clearing cache and reloading…',
    joincode_current:'Current Code', joincode_expired:'⚠️ Expired — generate a new code',
    joincode_expiry_label:'Expires: ', joincode_none:'No active code',
    joincode_created:'New code created: {code} ✓',
    joincode_revoke_confirm:"Revoke this code? No one will be able to join without a new one.",
    joincode_revoked:'Code revoked',

    // ── Notice page ──────────────────────────────────────
    notice_board_title:'📢 Notice Board', notice_board_desc:'All mess members can see notices',
    btn_refresh:'🔄 Refresh', notice_write_title:'✏️ Write a New Notice',
    notice_placeholder:'Write your notice… (max 500 characters)', btn_send_notice:'📤 Post Notice',
    notice_none_yet:'No notices yet', btn_delete_short:'🗑 Delete',
    notice_enter_text:'Write a notice', notice_sent:'Notice posted',
    notice_send_failed_prefix:'Could not post: ', notice_confirm_delete:'Delete this notice?',
    notice_delete_failed_prefix:'Delete failed: ',

    // ── Poll page ────────────────────────────────────────
    poll_desc:"Vote on today's cooking", poll_show_expired:'Show expired',
    poll_create_title:'➕ Create a New Poll', lbl_question:'Question *',
    poll_question_placeholder:"e.g. What's for lunch today?",
    lbl_options:'Options (one per line)', poll_option_placeholder:'Option {n}',
    btn_add_option:'+ Add Option', lbl_expires_in:'Ends in',
    poll_expires_1h:'1 hour', poll_expires_3h:'3 hours', poll_expires_6h:'6 hours',
    poll_expires_12h:'12 hours', poll_expires_24h:'24 hours',
    btn_create_poll:'🗳️ Create Poll', poll_min_2_options:'Need at least 2 options',
    poll_ended_badge:'Ended', poll_time_left_suffix:' left', poll_no_polls:'No polls',
    poll_no_active_polls:'No active polls', poll_create_hint:'Create a new poll above',
    btn_vote:'Vote', btn_delete_poll:'🗑 Delete Poll',
    poll_time_0min:'0 min', poll_time_hm:'{h}h {m}m', poll_time_m:'{m} min',
    poll_enter_question:'Enter a question', poll_enter_2_options:'Add at least 2 options',
    poll_creating:'Creating…', poll_creating_toast:'Creating poll…',
    poll_created:'Poll created ✓', poll_already_voted:'You have already voted',
    poll_ended_error:'This poll has ended', poll_confirm_delete:'Delete this poll?',
    poll_deleted:'Poll deleted',

    // ── Rent page ────────────────────────────────────────
    rent_disabled_notice:'The house rent section is not enabled.', rent_enable_from_settings:'⚙️ Enable from Settings',
    rent_ask_admin:'Ask the Mess Admin to enable it.',
    rent_total_title:'💵 Total Rent', rent_total_paid:'💰 Total Paid', rent_total_due_short:'⏳ Total Due',
    home_rent_title:'House Rent', view_details:'Details',
    home_my_rent:'My Rent', home_total_incl_rent:'My Total incl. Rent', home_rent_items_title:'House Rent & Other Bills', home_item_total:'Total', home_my_share:'My Share', home_my_rent_total:'My Total Rent', home_rent_due_me:'Due', home_grand_title:'Grand Total (Food + Rent)', home_grand_food:'🍽 Food', home_grand_rent:'🏠 Rent', home_grand_total:'Grand Total', home_rent_not_set:'Rent is not set for this month yet', dep_mode_food:'🍽 Meal deposit', dep_mode_rent:'🏠 Rent payment', dep_rent_note:'Rent payments are added from here, but they are shown in the Rent tab, not in this deposit list.', dep_view_rent:'View in Rent tab →', rent_pay_btn:'💰 Pay rent', rent_pay_hint:'Rent is paid from the Deposit page — "Rent payment" will be pre-selected.', home_incl_guest:'incl. {n} guest', lbl_guest_incl:'incl. guests', report_rent_item:'Item', home_paid_short:'Paid', home_meal_part:'Meal', home_rent_part:'Rent',
    rent_split_title:'👥 Per-Member Rent, Paid & Due', rent_add_deposit_title:'➕ Add Rent Payment',
    btn_add_deposit:'+ Add Payment', rent_deposit_list_title:"📋 This Month's Rent Payments",
    rent_update_title:'✏️ Update Rent', btn_copy_prev_month:'⧉ Copy Last Month\\u2019s Rent',
    th_rent_per_head:'Rent (per head)', rent_split_summary:'Total {total} ÷ {n} people = {perHead} per head',
    rent_excluded_note:'ℹ️ {n} people excluded from this split (set to not counted)',
    rent_no_deposits_month:'No rent payments this month',
    rent_select_member:'Select a member', rent_enter_amount:'Enter an amount',
    rent_deposit_added:'Rent payment added', rent_confirm_delete_deposit:'Delete this rent payment?',
    rent_no_data_for_month:'No rent data found for {month} {year}',
    rent_copied_from:'Copied from {month} {year} — press "✓ Save" to save it for this month',
    rent_saved:'Rent saved',
  }
};

// পেজ-স্তরের লেখাগুলো (i18n-extra.js) মূল ডিকশনারিতে মিলিয়ে নেওয়া
Object.assign(TR.bn, BN_EXTRA);
Object.assign(TR.en, EN_EXTRA);

export function t(key) { return TR[LANG]?.[key] ?? TR.bn[key] ?? key; }
// ইন্টারপোলেশন সহ ভার্সন — t('home_closes_at') ফেরত দেয় '⏰ বন্ধ {h}:00 তে',
// tf('home_closes_at', {h:10}) সেই {h} কে 10 দিয়ে replace করে দেয়
export function tf(key, vars = {}) {
  let s = t(key);
  Object.keys(vars).forEach(k => { s = s.replaceAll(`{${k}}`, () => vars[k]); });  // function replacer: মানে '$&' জাতীয় অক্ষর থাকলেও ঠিক থাকে
  return s;
}
export function moName(m) { return (TR[LANG]?.months || TR.bn.months)[m] ?? ''; }
export function dayName(d) { return (TR[LANG]?.days_short || TR.bn.days_short)[d] ?? ''; }

export const taka  = n => `৳${(parseFloat(n)||0).toFixed(0)}`;
export const takaF = n => `৳${(parseFloat(n)||0).toFixed(2)}`;
export const pad   = n => String(n).padStart(2,'0');
// ✅ "শেষ আপডেট: X মিনিট আগে" জাতীয় UI লেবেলের জন্য — কোনো bundle/library
// ছাড়াই হালকা relative-time helper
export function relTime(ms) {
  if (!ms) return '';
  const diff = Date.now() - ms;
  if (diff < 15_000) return t('just_now');
  if (diff < 60_000) return tf('sec_ago',{n:Math.floor(diff/1000)});
  if (diff < 3600_000) return tf('min_ago',{n:Math.floor(diff/60_000)});
  return tf('hr_ago',{n:Math.floor(diff/3600_000)});
}

// HTML-escape — 30টা page ফাইলে আলাদা আলাদা কপি ছিল (কিছুতে quote-escape ছিল,
// কিছুতে ছিল না); এখন এখানেই একটা কমন, সবচেয়ে safe (quote-সহ) ভার্সন রাখা হলো।
export const escapeHtml = s => String(s??'')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export const ini   = n => (n||'').split(' ').map(w=>w[0]||'').join('').slice(0,2).toUpperCase()||'?';
export const avColor = name => 'av'+((name?.charCodeAt(0)||0)%10);
export const dim   = (y,m) => new Date(y,m+1,0).getDate();

export function formatDate(d) {
  if (!d) return '';
  let dt;
  if (typeof d.toDate === 'function') dt = d.toDate();
  else if (d.seconds !== undefined)   dt = new Date(d.seconds * 1000);
  else                                dt = new Date(d);
  if (isNaN(dt)) return '';
  return `${dt.getDate()} ${moName(dt.getMonth())} ${dt.getFullYear()}`;
}
export function dateKey(date=new Date()) {
  return `${date.getFullYear()}_${pad(date.getMonth()+1)}_${pad(date.getDate())}`;
}

// ── Toast ─────────────────────────────────────────────────
let _tt = null;
export function toast(msg, type='ok', ms=2800) {
  let el = document.getElementById('toast');
  if (!el) { el=document.createElement('div'); el.id='toast'; document.body.appendChild(el); }
  el.className = `toast ${type}`;
  el.textContent = msg;
  requestAnimationFrame(() => el.classList.add('on'));
  clearTimeout(_tt);
  _tt = setTimeout(() => el.classList.remove('on'), ms);
}

// ── Loading overlay with PROGRESS BAR ────────────────────
let _ldTimer = null;

export function ld(msg, progress=null) {
  const el = document.getElementById('lov');
  if (!el) return;
  el.classList.add('on');

  const p = document.getElementById('lov-msg');
  if (p) p.textContent = msg || t('loading');

  // Progress bar
  const bar = document.getElementById('lov-bar-inner');
  if (bar) {
    if (progress !== null) {
      bar.style.width = Math.min(100, progress) + '%';
    } else {
      // Animated indeterminate progress
      bar.style.width = '0%';
      bar.style.transition = 'none';
      requestAnimationFrame(() => {
        bar.style.transition = 'width 2s ease-out';
        bar.style.width = '85%';
      });
    }
  }

  // Safety timeout — 10s পরেও spinner চললে বন্ধ করো
  clearTimeout(_ldTimer);
  _ldTimer = setTimeout(() => uld(), 10000);
}

export function uld() {
  clearTimeout(_ldTimer);
  const el = document.getElementById('lov');
  if (!el) return;

  // Bar 100% তারপর hide
  const bar = document.getElementById('lov-bar-inner');
  if (bar) {
    bar.style.transition = 'width .2s ease';
    bar.style.width = '100%';
  }
  setTimeout(() => {
    el.classList.remove('on');
    if (bar) bar.style.width = '0%';
  }, 200);
}

// ── Confirm ───────────────────────────────────────────────
export function confirm(msg) { return window.confirm(msg); }

// ── Role label ────────────────────────────────────────────
export function roleLabel(r) {
  return {'mess-admin':t('activity_log_131'),'mess-co-admin':t('activity_log_132'),'member':t('members_222'),'bua':t('mess_shell_243'),'admin':'Admin','co-admin':'Co-Admin'}[r] || r;
}

// খরচের বিভাগের নাম (ডেটাবেসে বাংলায় সেভ থাকে) — দেখানোর সময় ভাষা অনুযায়ী
const _CAT_KEYS = { 'বাজার':'cat_bazar','রান্না':'cat_cooking','গ্যাস':'cat_gas','বিদ্যুৎ':'cat_electric','পানি':'cat_water','পরিষ্কার':'cat_cleaning','অন্যান্য':'cat_other' };
export function catLabel(c) { return _CAT_KEYS[c] ? t(_CAT_KEYS[c]) : (c || ''); }
export const CATS = ['বাজার','রান্না','গ্যাস','বিদ্যুৎ','পানি','পরিষ্কার','অন্যান্য'];
export const CICO = { বাজার:'🛒',রান্না:'🍳',গ্যাস:'🔥',বিদ্যুৎ:'💡',পানি:'💧',পরিষ্কার:'🧹',অন্যান্য:'📦' };

// ── Help/FAQ modal — login ও mess-create/join পেজেও ব্যবহারের জন্য ──
// (এই পেজগুলোতে এখনো mess-shell router নেই, তাই আলাদা overlay হিসেবে দেখানো হয়)
// ✅ (আগে এখানে openHelpModal() ছিল — একটা সাদা-ব্যাকগ্রাউন্ড modal-এ help.js
// দেখাতো। এখন এটা সরিয়ে দেওয়া হয়েছে — Privacy/Terms পেজের মতোই dark-theme
// পাবলিক #manual পেজে (js/pages/manual.js) সরাসরি নেভিগেট করা হয়, যাতে
// style এক থাকে এবং এটা একটা সত্যিকারের শেয়ারযোগ্য URL-ও হয়।)

// ── মাসভিত্তিক meals doc-ID রেঞ্জ — পুরো collection স্ক্যান না করে ────
// meal doc ID ফরম্যাট: YYYY_MM_DD_uid (lexicographically sortable)।
// এই রেঞ্জ দিয়ে সরাসরি Firestore query করলে শুধু ওই মাসের ডকুমেন্টই আসবে,
// ক্লায়েন্ট-সাইডে পুরো collection টেনে এনে ফিল্টার করতে হবে না।
// ── মাসভিত্তিক expense/deposit `date` ফিল্ড রেঞ্জ ────────────────
// expenses/deposits এ doc ID date-prefixed না (auto-generated ID), কিন্তু
// প্রতিটাতে একটা `date` ফিল্ড (স্ট্রিং, 'YYYY-MM-DD') থাকে — এটা দিয়ে সরাসরি
// range query করা যায়, পুরো collection টেনে client-side ফিল্টার করা লাগে না।
export function monthDateRange(year, monthIndex0) {
  const start = `${year}-${pad(monthIndex0+1)}-01`;
  const nextY = monthIndex0===11 ? year+1 : year;
  const nextM = monthIndex0===11 ? 0 : monthIndex0+1;
  const end   = `${nextY}-${pad(nextM+1)}-01`;
  return { start, end };
}

// ⚠️ meals collection আর এই ফরম্যাট (yyyy_mm_dd_uid doc-id) ব্যবহার করে না —
// এখন per-user-per-month schema (js/meal-schema.js দেখুন)। এই helper শুধু
// রেখে দেওয়া হয়েছে, ভবিষ্যতে অন্য কোনো date-prefixed doc-id কালেকশনের
// জন্য দরকার হতে পারে বলে।
export function monthDocIdRange(year, monthIndex0) {
  const start = `${year}_${pad(monthIndex0+1)}_`;
  const nextY = monthIndex0===11 ? year+1 : year;
  const nextM = monthIndex0===11 ? 0 : monthIndex0+1;
  const end   = `${nextY}_${pad(nextM+1)}_`;
  return { start, end };
}

// ── ব্যাচড ডকুমেন্ট ফেচ — N+1 getDoc() loop এর বদলে ────────
// একাধিক ডকুমেন্ট ID একসাথে single query তে আনার জন্য (Firestore 'in' query,
// সর্বোচ্চ ৩০টা ID/query, বেশি হলে নিজে থেকে chunk হয়ে যায়)।
// রিটার্ন করে { id: data, ... } — যেসব ID-র ডকুমেন্ট নেই সেগুলো ম্যাপে থাকবে না।
export async function getDocsByIds(collRef, ids) {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  const map = {};
  if (!uniqueIds.length) return map;
  const chunks = [];
  for (let i = 0; i < uniqueIds.length; i += 30) chunks.push(uniqueIds.slice(i, i + 30));
  const snaps = await Promise.all(
    chunks.map(c => getDocs(query(collRef, where(documentId(), 'in', c))))
  );
  snaps.forEach(snap => snap.forEach(d => { map[d.id] = d.data(); }));
  return map;
}
