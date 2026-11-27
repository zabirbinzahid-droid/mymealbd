// faq-data.js — User Manual/FAQ কন্টেন্ট, শেয়ার্ড — mess/help.js (in-app tab) ও
// pages/manual.js (পাবলিক স্ট্যান্ডঅ্যালোন পেজ, লগইন ছাড়াই দেখা যায়) দুটোই এই
// একই ডেটা ব্যবহার করে, যাতে কনটেন্ট দুই জায়গায় আলাদা করে রাখতে/মেলাতে না হয়।

import { LANG } from './utils.js';

const FAQ_BN = [
  {
    cat: '🏠 শুরু করা',
    items: [
      { q: 'নতুন মেস কীভাবে তৈরি করব?',
        a: '"নতুন মেস তৈরির অনুরোধ" ফর্মে মেসের নাম, ঠিকানা দিয়ে সাবমিট করুন। স্বয়ংক্রিয় অনুমোদন চালু থাকলে সাথে সাথে মেস হয়ে যাবে, না থাকলে অ্যাডমিন অনুমোদন করলে সক্রিয় হবে।' },
      { q: 'অন্য মেসে কীভাবে যোগ দেব?',
        a: 'দুই উপায়ে: (১) অ্যাডমিনের পাঠানো আমন্ত্রণ লিংকে ক্লিক করুন, (২) সেটিংস থেকে অ্যাডমিনের দেওয়া ৬-সংখ্যার যোগদানের কোড লিখে যোগ দিন।' },
      { q: 'একই সাথে একাধিক মেসে থাকা যাবে কি?',
        a: 'না, একটি অ্যাকাউন্ট একসাথে শুধু একটি মেসের সদস্য হতে পারবে। নতুন মেসে যোগ দিতে আগেরটি থেকে বের হতে হবে।' },
    ]
  },
  {
    cat: '🍽 মিল ব্যবস্থাপনা',
    items: [
      { q: 'মিল এন্ট্রি করব কীভাবে?',
        a: '"মিল এন্ট্রি" পেজে গিয়ে আজকের দিনের বেলা (সকাল/দুপুর/রাত) এ ক্লিক করুন। একাধিক দিনের জন্য একাধিক দিন বোতাম ব্যবহার করুন।' },
      { q: 'একসাথে অনেকগুলো দিনে একই বেলা কীভাবে দিব?',
        a: '"📅 একাধিক দিন" বোতামে ক্লিক করুন। মোডাল খুললে "🔗 একসাথে (একই বেলা)" মোড ডিফল্ট ভাবে চালু থাকবে — যত খুশি দিন (যেমন ১০-২০টা) ক্লিক করে সিলেক্ট করুন (চেকবক্সের মতো), তারপর নিচে একবার বেলা বাছাই করলে সিলেক্ট করা সব দিনে একসাথে সেই বেলা বসে যাবে। শেষে "✓ প্রয়োগ" চাপুন।' },
      { q: 'ভিন্ন ভিন্ন দিনে ভিন্ন ভিন্ন বেলা (যেমন আজ সকাল, কাল দুপুর) কীভাবে দিব?',
        a: '"📅 একাধিক দিন" মোডালে "🔀 আলাদা আলাদা" মোডে সুইচ করুন। একটা একটা দিন ক্লিক করে সেই দিনের জন্য আলাদাভাবে বেলা বাছাই করুন — একদিনের বাছাই শেষ করে অন্য দিনে ক্লিক করলে আগেরটা মুছে যায় না, শুধু আপাতত আড়ালে থাকে। শেষে "✓ প্রয়োগ" চাপলে সবগুলো একসাথে সংরক্ষণ হবে।' },
      { q: 'গতকালের বা পুরনো দিনের মিল পরিবর্তন করতে পারব কি?',
        a: 'সাধারণ সদস্য শুধু আজকের মিল (নির্দিষ্ট সময়ের আগে) পরিবর্তন করতে পারবে। পুরনো দিনের মিল শুধুমাত্র মেস অ্যাডমিন বা সহ-অ্যাডমিন সংশোধন করতে পারবেন।' },
      { q: 'মিল দেওয়ার শেষ সময় কী?',
        a: 'প্রতিদিন একটি নির্দিষ্ট সময়ের পর (অ্যাডমিন সেট করেন, যেমন সকাল ১০টা) ওইদিনের মিল এন্ট্রি বন্ধ হয়ে যায় — অ্যাডমিন ছাড়া কেউ পরিবর্তন করতে পারে না।' },
    ]
  },
  {
    cat: '🛒 বাজার ও টাকা',
    items: [
      { q: 'বাজার করলে কীভাবে হিসাব হয়?',
        a: 'বাজার যোগ করলে সেটিংসে "স্বয়ংক্রিয় জমা" চালু থাকলে সেই টাকা স্বয়ংক্রিয়ভাবে আপনার জমায় যুক্ত হয়ে যায়। সহ-অ্যাডমিন/অ্যাডমিন অনুমোদন করলে এটি চূড়ান্ত হয়।' },
      { q: 'মিল রেট কীভাবে হিসাব হয়?',
        a: 'মিল রেট = মোট অনুমোদিত বাজার ÷ মোট মিল সংখ্যা। প্রতি মাসে এটি স্বয়ংক্রিয়ভাবে আপডেট হয়।' },
      { q: 'ব্যালেন্স ঋণাত্মক (নেগেটিভ) হলে কী হয়?',
        a: 'এর মানে আপনার মিল খরচ আপনার জমার চেয়ে বেশি — অর্থাৎ আপনাকে মেসে আরও টাকা জমা দিতে হবে।' },
      { q: 'বাড়ি ভাড়া কীভাবে হিসাব হয়?',
        a: 'সেটিংসে অ্যাডমিন বাসা ভাড়া, গ্যাস, বিদ্যুৎ, পানি ও শেফ কুকের বেতন — এই ৫টি আলাদা করে বসান। সব যোগ করে মোট থেকে সদস্যপ্রতি সমান ভাগ (স্বয়ংক্রিয় ভাগ) হিসাব করে "বাড়ি ভাড়া" ট্যাবে দেখানো হয়।' },
      { q: 'বাড়ি ভাড়া কীভাবে জমা দেব?',
        a: '"জমা" পেজে গিয়ে উপরের "🏠 ভাড়া জমা" বেছে পরিমাণ লিখে যোগ করুন। ভাড়া জমা খাবারের জমার তালিকায় দেখায় না — দেখায় "বাড়ি ভাড়া" ট্যাবে। "বাড়ি ভাড়া" ট্যাবের "ভাড়া জমা দিন" বোতামে ক্লিক করলেও সরাসরি জমা পেজে চলে যাবেন।' },
      { q: 'ভাড়ার হিসাবে সবাইকে কি সমান ভাগে ধরা হয়?',
        a: 'ডিফল্ট ভাবে হ্যাঁ, প্রত্যেক সদস্যকে সমান ভাগে ধরা হয়। তবে "সদস্য" পেজে অ্যাডমিন প্রতিটা সদস্যের পাশে "হিসাবে গণনা" নামে একটা টগল দেখবেন — সেটা বন্ধ করলে সেই সদস্যকে ভাড়ার ভাগে আর ধরা হবে না (যেমন অ্যাডমিন নিজে মেসে না থাকলে, বা শেফ কুক যেহেতু স্টাফ)।' },
    ]
  },
  {
    cat: '👥 সদস্য ও ভূমিকা',
    items: [
      { q: 'অ্যাডমিন, সহ-অ্যাডমিন, সদস্যের মধ্যে পার্থক্য কী?',
        a: 'অ্যাডমিন: সব নিয়ন্ত্রণ, ভূমিকা পরিবর্তন, মাস সমাপ্ত করা। সহ-অ্যাডমিন: বাজার/জমা অনুমোদন, নোটিশ দেওয়া। সদস্য: মিল এন্ট্রি, বাজার যোগ, রিপোর্ট দেখা।' },
      { q: 'একজন সদস্যের ভূমিকা কীভাবে পরিবর্তন করব?',
        a: '"সদস্য" পেজে গিয়ে সেই সদস্যের পাশের ড্রপডাউন থেকে নতুন ভূমিকা বেছে "💾 সেভ" বোতামে ক্লিক করুন। শুধু অ্যাডমিন এই কাজ করতে পারবেন।' },
      { q: 'কোনো সদস্যকে মেস থেকে বের করলে কী হয়?',
        a: 'সেই সদস্যের অ্যাকাউন্ট থেকে মেস প্রবেশাধিকার সাথে সাথে বাতিল হয়ে যায়, এবং সে নতুন মেস তৈরি বা যোগ দেওয়ার পেজে চলে যায়।' },
      { q: 'শেফ কুকের জন্য আলাদা অ্যাকাউন্ট দেওয়া যায় কি?',
        a: 'হ্যাঁ। "সদস্য" পেজে আমন্ত্রণ করার সময় বা কোনো সদস্যের ভূমিকা পরিবর্তনের ড্রপডাউনে "👨‍🍳 শেফ কুক" অপশন বেছে নিন। শেফ কুক ভূমিকার অ্যাকাউন্টে লগইন করলে শুধু "আজকের মিল" — কোন বেলায় কতজনের মিল আছে — সেটাই দেখতে পাবে, অন্য কোনো পেজ বা তথ্য দেখতে/পরিবর্তন করতে পারবে না।' },
      { q: 'শেফ কুককে কি ভাড়া বা মিলের হিসাবে ধরা হয়?',
        a: 'ডিফল্ট ভাবে শেফ কুককে বাড়ি ভাড়ার সমান-ভাগের হিসাবে ধরা হয় না (যেহেতু সে স্টাফ, বোর্ডার না)। চাইলে অ্যাডমিন "সদস্য" পেজ থেকে তার পাশের "হিসাবে গণনা" টগল চালু করে দিতে পারেন। প্ল্যানের সদস্য সীমার হিসাবে অবশ্য শেফ কুক ও অ্যাডমিন — উভয়েই অন্য সবার মতোই গণনা হবে।' },
    ]
  },
  {
    cat: '💳 প্ল্যান ও পেমেন্ট',
    items: [
      { q: 'ফ্রি প্ল্যানে কী কী সীমাবদ্ধতা আছে?',
        a: 'ফ্রি প্ল্যানে সব ফিচার (মিল, বাজার, রিপোর্ট ইত্যাদি) সম্পূর্ণ চালু থাকে — শুধুমাত্র সর্বোচ্চ সদস্য সংখ্যার একটি সীমা থাকে (অ্যাডমিন নির্ধারণ করেন)।' },
      { q: 'প্রো প্ল্যান কীভাবে কিনব?',
        a: 'সেটিংস বা সাইডবার থেকে "প্রো প্ল্যান নিন" বাটনে ক্লিক করুন, পছন্দের প্ল্যান (প্রো 10/15/কাস্টম) ও পেমেন্ট পদ্ধতি (bKash/নগদ/Rocket) বেছে লেনদেন আইডি দিয়ে পাঠান। অ্যাডমিন যাচাই করলে প্ল্যান চালু হবে।' },
      { q: 'প্ল্যানের মেয়াদ শেষ হলে কী হবে?',
        a: 'মেসের নামের পাশে হলুদ "⚠️ মেয়াদ শেষ" ব্যাজ দেখাবে, এবং নির্ধারিত সদস্য সীমার বেশি নতুন সদস্য যোগ করা যাবে না — নবায়ন করতে হবে।' },
    ]
  },
  {
    cat: '📊 রিপোর্ট',
    items: [
      { q: 'মাসিক রিপোর্ট কীভাবে দেখব/ডাউনলোড করব?',
        a: '"রিপোর্ট" পেজে "মেস রিপোর্ট" বা "আমার রিপোর্ট" ট্যাব বেছে নিন, তারপর 📥 Excel বা 🖨️ PDF বোতামে ক্লিক করে ডাউনলোড করুন।' },
      { q: '"মাস সমাপ্ত" করলে কী হয়?',
        a: 'মাস সমাপ্ত করলে সেই মাসের চূড়ান্ত হিসাব সংরক্ষিত হয় এবং কেউ মিল, বাজার বা জমা পরিবর্তন করতে পারবে না। শুধুমাত্র অ্যাডমিন এই কাজ করতে পারবেন।' },
    ]
  },
  {
    cat: '👤 প্রোফাইল',
    items: [
      { q: 'প্রোফাইল ছবি কীভাবে পরিবর্তন করব?',
        a: '"আমার প্রোফাইল" পেজে "📷 ছবি পরিবর্তন করুন" বোতামে ক্লিক করে যেকোনো ছবি বেছে নিন। ছবি স্বয়ংক্রিয়ভাবে ছোট (সংকুচিত) হয়ে আপলোড হয়ে যাবে — Google অ্যাকাউন্টের ছবির উপর নির্ভর করার প্রয়োজন নেই।' },
      { q: 'নাম পরিবর্তন করা যাবে কি?',
        a: 'হ্যাঁ, "আমার প্রোফাইল" পেজে নাম লিখে "✓ আপডেট করুন" চাপলেই নতুন নাম সব জায়গায় (সদস্য তালিকা, রিপোর্ট ইত্যাদি) আপডেট হয়ে যাবে।' },
    ]
  },
  {
    cat: '🆕 সাম্প্রতিক আপডেট',
    items: [
      { q: 'সম্প্রতি অ্যাপে কী কী নতুন যোগ হয়েছে?',
        a: 'প্রোফাইল ছবি আপলোড, বাড়ি ভাড়ায় "বাসা ভাড়া" ফিল্ড, একসাথে অনেক দিনে একই বেলা মিল দেওয়ার বাল্ক অপশন, অ্যাডমিন/শেফ কুকের জন্য ভাড়ার হিসাব থেকে বাদ দেওয়ার টগল, শেফ কুকের জন্য শুধু আজকের মিল দেখার সীমিত অ্যাকাউন্ট, এবং মোবাইলে অ্যাপ দ্রুত চালানোর জন্য বেশ কিছু পারফরম্যান্স উন্নয়ন।' },
    ]
  },
];

const FAQ_EN = [
  {
    cat: "🏠 Getting started",
    items: [
      { q: "How do I create a new mess?",
        a: "Fill in the \"Request to create a new mess\" form with the mess name and address and submit it. If auto-approval is on, the mess is created immediately; otherwise it becomes active once the admin approves." },
      { q: "How do I join another mess?",
        a: "Two ways: (1) click the invite link sent by the admin, or (2) enter the 6-digit join code the admin gives you." },
      { q: "Can I be in more than one mess at the same time?",
        a: "No, one account can be a member of only one mess at a time. To join a new mess you must leave the previous one." }
    ]
  },
  {
    cat: "🍽 Meal management",
    items: [
      { q: "How do I enter my meals?",
        a: "Go to the \"Meal entry\" page and click the slot (morning/noon/night) for today. For several days, use the multi-day button." },
      { q: "How do I set the same slot on many days at once?",
        a: "Click the \"📅 Multi-day\" button. When the modal opens, \"🔗 Together (same slot)\" mode is on by default — click as many days as you like (for example 10–20), like checkboxes, then choose the slot once below and it is applied to all the selected days. Finally press \"✓ Apply\"." },
      { q: "How do I set different slots on different days (for example morning today, noon tomorrow)?",
        a: "In the \"📅 Multi-day\" modal, switch to \"🔀 Separate\" mode. Click one day at a time and choose slots for that day separately — when you finish one day and click another, the earlier choice is not lost, it is just hidden for now. Press \"✓ Apply\" at the end to save all of them together." },
      { q: "Can I change yesterday's or an older day's meal?",
        a: "A regular member can change only today's meal (before the cut-off time). Meals of older days can be corrected only by the mess admin or co-admin." },
      { q: "What is the last time to give a meal?",
        a: "After a fixed time each day (set by the admin, for example 10 AM), meal entry for that day closes — nobody except the admin can change it." }
    ]
  },
  {
    cat: "🛒 Bazar and money",
    items: [
      { q: "How is bazar accounted for?",
        a: "When you add a bazar expense and \"Auto deposit\" is on in Settings, that money is automatically added to your deposit. It becomes final once a co-admin/admin approves it." },
      { q: "How is the meal rate calculated?",
        a: "Meal rate = total approved bazar ÷ total number of meals. It updates automatically every month." },
      { q: "What happens if my balance is negative?",
        a: "It means your meal cost is more than your deposit — in other words, you need to deposit more money in the mess." },
      { q: "How is house rent calculated?",
        a: "The admin enters the house rent, gas, electricity, water and cook's salary separately in Settings. They are added up and the total is divided equally per member (auto split) and shown in the \"House rent\" tab." },
      { q: "How do I pay my house rent?",
        a: "Go to the \"Deposit\" page, choose \"🏠 Rent payment\" at the top, enter the amount and add it. Rent payments do not appear in the meal deposit list — they appear in the \"House rent\" tab. You can also click the \"Pay rent\" button in the \"House rent\" tab to go straight to the Deposit page." },
      { q: "Is everyone counted equally in the rent?",
        a: "By default yes, every member is counted equally. But on the \"Members\" page the admin will see a toggle called \"Count in accounts\" next to each member — turning it off means that member is no longer counted in the rent split (for example if the admin does not live in the mess, or the cook because he is staff)." }
    ]
  },
  {
    cat: "👥 Members and roles",
    items: [
      { q: "What is the difference between admin, co-admin and member?",
        a: "Admin: full control, changing roles, closing the month. Co-admin: approving bazar/deposits, posting notices. Member: meal entry, adding bazar, viewing reports." },
      { q: "How do I change a member's role?",
        a: "Go to the \"Members\" page, choose the new role from the dropdown next to that member and click the \"💾 Save\" button. Only the admin can do this." },
      { q: "What happens if I remove a member from the mess?",
        a: "That member's access to the mess is cancelled immediately, and they are taken to the page for creating or joining a mess." },
      { q: "Can the cook have a separate account?",
        a: "Yes. When inviting from the \"Members\" page, or in the role-change dropdown of a member, choose the \"👨‍🍳 Chef/Cook\" option. Someone logged in with the cook role sees only \"Today's meal\" — how many people have a meal in each slot — and cannot see or change any other page or information." },
      { q: "Is the cook counted in rent or meal accounts?",
        a: "By default the cook is not counted in the equal split of house rent (since he is staff, not a boarder). If you want, the admin can turn on the \"Count in accounts\" toggle next to him on the \"Members\" page. For the plan's member limit, however, the cook and the admin are counted just like everyone else." }
    ]
  },
  {
    cat: "💳 Plan and payment",
    items: [
      { q: "What limits does the Free plan have?",
        a: "On the Free plan all features (meals, bazar, reports etc.) are fully on — there is only a limit on the maximum number of members (set by the admin)." },
      { q: "How do I buy the Pro plan?",
        a: "Click the \"Get Pro plan\" button in Settings or the sidebar, choose your plan (Pro 10/15/Custom) and payment method (bKash/Nagad/Rocket), then send it with the transaction ID. The plan is activated once the admin verifies it." },
      { q: "What happens when the plan expires?",
        a: "A yellow \"⚠️ Expired\" badge appears next to the mess name, and new members beyond the set member limit cannot be added — you need to renew." }
    ]
  },
  {
    cat: "📊 Reports",
    items: [
      { q: "How do I view/download the monthly report?",
        a: "On the \"Report\" page choose the \"Mess report\" or \"My report\" tab, then click the 📥 Excel or 🖨️ PDF button to download." },
      { q: "What happens when I \"close the month\"?",
        a: "Closing the month saves that month's final accounts, and nobody can change meals, bazar or deposits. Only the admin can do this." }
    ]
  },
  {
    cat: "👤 Profile",
    items: [
      { q: "How do I change my profile picture?",
        a: "On the \"My profile\" page click the \"📷 Change picture\" button and choose any picture. The picture is automatically resized (compressed) and uploaded — you do not need to depend on your Google account picture." },
      { q: "Can I change my name?",
        a: "Yes, enter the name on the \"My profile\" page and press \"✓ Update\" — the new name is updated everywhere (member list, reports etc.)." }
    ]
  },
  {
    cat: "🆕 Recent updates",
    items: [
      { q: "What has been added to the app recently?",
        a: "Profile picture upload, a \"House rent\" field in rent, a bulk option to give the same slot on many days at once, a toggle to exclude the admin/cook from the rent accounts, a limited account for the cook that shows only today's meals, and several performance improvements to make the app faster on mobile." }
    ]
  }
];

// বর্তমান ভাষা অনুযায়ী FAQ — help.js ও manual.js এটাই ব্যবহার করে
export function getFaq() { return LANG === 'en' ? FAQ_EN : FAQ_BN; }
