// rent-calc.js — Home-এর ভাড়া কার্ডের হিসাব (কোনো import নেই, শুধু গণনা — তাই আলাদাভাবে টেস্ট করা যায়)
// rent.js-এর সূত্রই: মোট = বাসা+গ্যাস+বিদ্যুৎ+পানি+শেফ কুক; ভাগ হয় শুধু countInSplit!==false সদস্যদের মধ্যে;
// জমা ধরা হয় শুধু approved ভাড়া-জমা।
export function calcRent(data, members, rentDeposits, uid, mealBal) {
  const d = data || {};
  const total = (+d.house||0)+(+d.gas||0)+(+d.electric||0)+(+d.water||0)+(+d.bua||0);

  const splitMembers = (members||[]).filter(m => m.countInSplit !== false);
  const perHead = splitMembers.length>0 ? total/splitMembers.length : 0;

  const paidBy = {};
  (rentDeposits||[]).filter(x => x.status==='approved').forEach(x => {
    paidBy[x.memberId] = (paidBy[x.memberId]||0) + (parseFloat(x.amount)||0);
  });
  const totalPaid = Object.values(paidBy).reduce((a,b)=>a+b,0);
  const totalDue  = Math.max(0, total-totalPaid);

  // আমি কি ভাড়ার ভাগে আছি? না থাকলে আমার ভাড়া ০ (যেমন শেফ কুক/বাইরে থাকা অ্যাডমিন)
  const me      = (members||[]).find(m => m.uid===uid);
  const isSplit = !!me && me.countInSplit !== false;
  const myShare = isSplit ? perHead : 0;
  const myPaid  = paidBy[uid]||0;

  // প্রতিটা খাতের (বাসা/গ্যাস/বিদ্যুৎ/পানি/বুয়া) মোট আর আমার ভাগ — Home-এ আলাদা আলাদা লাইনে দেখানোর জন্য
  const mk = (key, v) => { const amt = +v||0; return { key, total: amt, mine: isSplit && splitMembers.length>0 ? amt/splitMembers.length : 0 }; };
  const items = [mk('house',d.house), mk('gas',d.gas), mk('electric',d.electric), mk('water',d.water), mk('bua',d.bua)];

  const myRentBal = myPaid - myShare;          // + = বেশি দিয়েছি, − = বাকি আছে
  const combined  = (+mealBal||0) + myRentBal; // মিল-ব্যালেন্স + ভাড়া-ব্যালেন্স

  return { items, total, perHead, totalPaid, totalDue, isSplit, myShare, myPaid, myRentBal, combined };
}
