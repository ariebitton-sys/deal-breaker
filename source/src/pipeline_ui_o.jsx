// ============================================================================
// v72 — LIEN WAIVERS: what has to be waived before each payment to the contractor, the documents, the
// signatures (e-signed through Kappa's signing service in n8n, or on paper). Only the claimant signs a waiver.
// ============================================================================
// mgmt.liens = { owner, threshold, signer {name,email}, parties, payments, waivers } (v85: no county; older files may still have one, unused)
//   signer = who the waivers are sent by: named in the emails, and told when one is signed
//   parties  [{ id, role: "contractor" | "sub" | "supplier", company, name, email, phone, trade }]
//   payments [{ id, amount, note, planned, through, final, paidOn, subs: [{ id, party, amount }], override, pk, party, printed }]
//            to a contractor, in order; subs = who the contractor paid from it: they waive before the next one
//            note = what the payment covers; it goes into the Expenses line made when the payment is marked paid
//            v92: pk = the work package it's for (mgmt.rehab.packages), party = the contractor paid (default: the first
//            contractor), printed = the date the document printed for it. The waivers run per contractor and package:
//            each package has its own chain of payments and its own final payment and final waivers.
//            v153: dirId = the party's card in the team's contacts: its email and phone follow the card
//   waivers  [{ id, key, kind, party, payment, about, amount, through, status, via, token, to, sentAt, signedAt, signer, kappa, file, hash }]
//            v153: to = the address it was sent to
//            kind cp / up: conditional / unconditional on a progress payment; cf / uf: on the final payment.
//            status sent → complete once signed ("signed" in deals from v72: the same); void when replaced or cancelled
// v115: paid straight to a supplier for the contractor: a ledger expense with onBehalf = { pay, party } (see lwDirects)
// The team's defaults and the signing service (settings.lienCfg, kept in the team settings file):
//   { url, key, owner, threshold, signer {name,email} }
const LW_STAGES = ["contract", "rehab", "market", "sold"];
const LW_THRESHOLD = 1000;
const LW_KINDS = {
  cp: { short: "Conditional", title: "Conditional Waiver and Release on Progress Payment", cond: true, final: false },
  up: { short: "Unconditional", title: "Unconditional Waiver and Release on Progress Payment", cond: false, final: false },
  cf: { short: "Conditional final", title: "Conditional Waiver and Release on Final Payment", cond: true, final: true },
  uf: { short: "Unconditional final", title: "Unconditional Waiver and Release on Final Payment", cond: false, final: true },
};
const LW_ROLES = [
  ["contractor", "General contractor"],
  ["sub", "Subcontractor"],
  ["supplier", "Supplier"],
];
const LW_STATE_NAME = { IN: "Indiana", OH: "Ohio" };
// v84: the Tasks reminder for a payment's waivers opens this many days before its planned date (was 10)
const LW_REMIND_DAYS = 3;
// v79: what each payment date is for, shown when the mouse rests on the field (v82: shorter, plain words)
const LW_DATE_TIPS = {
  planned:
    "When you expect to pay. For planning only: it isn't printed on the waiver. Pick a date, link it to a rehab stage so it moves with the Schedule, or for weekly draws set it a number of weeks after the start: change the week and the later payments move with it. If waivers are still missing 3 days before, you get a reminder in Tasks.",
  through:
    "The last day of work this payment covers. It's printed on the waiver: the contractor gives up the right to put a claim (lien) on the house for work done up to this date. Usually the day that stage was finished. Change it after sending and the waiver must be sent again. Left empty, the payment date is used.",
  paidOn: "The day you actually paid, which may differ from the planned date. The payment, and its line in Expenses, are recorded on this date.",
};
const LW_JSPDF = "https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js";
const LW_SIGN_PAGE = "https://ariebitton-sys.github.io/deal-breaker/sign.html";
const LW_SIGN_HOST = "ariebitton.app.n8n.cloud"; // v153: the only host the signing page takes documents from (sign.html)
const lwEmpty = () => ({ owner: "", threshold: LW_THRESHOLD, signer: null, parties: [], payments: [], waivers: [] });
const lwOf = (mg) => ({ ...lwEmpty(), ...((mg && mg.liens) || {}) });
// v81: a payment tied to a rehab milestone (p.ms) takes its planned date from the Schedule tab: the day the
// milestone was finished, else the day it's expected to be (v153: late tasks before it push it; it was the first plan's). Until the Schedule is set up its dates are only defaults,
// so a tied payment has no date yet. Everything that reads Planned reads it through lwResolve.
function lwMsDates(mg, t) {
  const r = (mg && mg.rehab) || {};
  const out = {};
  if (!(r.milestones || []).length) return out;
  const set = gtIsSet(r);
  schedOf(mg, t || todayISO()).tasks.forEach((k) => {
    const doneOn = k.done ? dayOfTs(k.x.doneAt) : "";
    out[k.id] = { label: k.label, done: k.done, date: doneOn || (set ? k.end : "") };
  });
  return out;
}
// the milestones a payment can wait for, in Schedule order, with the date a tied payment would take
function lwMsChoices(mg, t) {
  const D = lwMsDates(mg, t);
  const known = ((mg && mg.rehab && mg.rehab.milestones) || []).filter((x) => x.label);
  if (!known.length) return [];
  const order = schedOf(mg, t || todayISO()).tasks.map((k) => k.id);
  const byId = {};
  known.forEach((x) => (byId[x.id] = x));
  return [...order.filter((id) => byId[id]), ...known.map((x) => x.id).filter((id) => !order.includes(id))].map((id) => ({
    id,
    label: byId[id].label,
    date: (D[id] && D[id].date) || "",
    done: !!(D[id] && D[id].done),
  }));
}
// the tab's first state, from the team's lien settings and the deal's contractor contact
function lwStartFrom(mg, C) {
  const gcContact = ((mg && mg.contacts) || []).find((c) => ctHas(c, "Contractor") && (c.name || c.company));
  return {
    ...lwEmpty(),
    owner: C.owner || "",
    threshold: C.threshold != null && C.threshold !== "" ? num(C.threshold) : LW_THRESHOLD,
    signer: C.signer && C.signer.name ? { ...C.signer } : null,
    parties: gcContact ? [{ id: uid(), role: "contractor", company: gcContact.company || gcContact.name || "", name: gcContact.company ? gcContact.name || "" : "", email: gcContact.email || "", phone: gcContact.phone || "", trade: "", ...(gcContact.dirId ? { dirId: gcContact.dirId } : {}) }] : [],
  };
}
// v92: the lien party for a package's contractor: one listed with that company, name or email (else null)
const lwPartyFor = (L, who) => (who && (who.company || who.name) ? (L.parties || []).find((x) => sameContact(x, who)) || null : null);
// v83: a lien party as a contact (to open their contact screen)
const lwContactOf = (p) => ({ role: p.role === "contractor" ? "Contractor" : p.role === "supplier" ? "Supplier" : "Subcontractor", name: p.name || "", company: p.company || "", email: p.email || "", phone: p.phone || "" });
// a payment that can't be replaced: paid, or with waivers sent or signed for it
const lwLocked = (L, p) => !!p.paidOn || (L.waivers || []).some((w) => (w.payment === p.id || w.about === p.id) && w.status !== "void");
// v92: who a payment goes to: its contractor, else the first general contractor listed (payments from before v92)
const lwGc = (L) => (L.parties || []).find((x) => x.role === "contractor") || null;
const lwPayee = (L, p) => (p && p.party && (L.parties || []).find((x) => x.id === p.party)) || lwGc(L);
// the chain a payment belongs to: its contractor and its package. Each chain has its own sequence and final payment.
const lwChainOf = (L, p) => `${(lwPayee(L, p) || {}).id || ""}|${(p && p.pk) || ""}`;
// v89: a weekly draw (p.wk = the week of work it pays for) is due that many weeks after the start the Schedule
// counts from: the rehab start, else the planned start (else the closing ahead, else today).
// v92: a package that starts later (the garage after the house) counts from its own start: the date set on it, else
// when the package it follows is done (its final payment's planned date; else a week after its last dated payment).
function lwPkStart(mg, pk, t, depth) {
  const t0 = t || todayISO();
  const p = pkById(mg, pk);
  const anchor = gtAnchor(mg, t0).iso;
  if (!p) return { iso: anchor, from: "rehab" };
  if (p.start) return { iso: p.start, from: "set" };
  if (!p.after || (depth || 0) > 4) return { iso: anchor, from: "rehab" };
  const prev = pkById(mg, p.after);
  if (!prev) return { iso: anchor, from: "rehab" };
  const L = lwOf(mg);
  const pays = lwResolve({ ...L, payments: (L.payments || []).filter((x) => x.pk === prev.id) }, mg, t0, (depth || 0) + 1).payments;
  const fin = pays.find((x) => x.final && x.planned);
  if (fin) return { iso: fin.planned, from: "after", of: prev.name };
  const last = pays.filter((x) => x.planned).map((x) => x.planned).sort().pop();
  if (last) return { iso: addDaysISO(last, 7), from: "after", of: prev.name };
  return { iso: anchor, from: "rehab" };
}
const lwWeekDate = (mg, n, t, pk) => addDaysISO(lwPkStart(mg, pk, t).iso, 7 * Math.max(1, Math.round(num(n))));
function lwResolve(L, mg, t, depth) {
  if (!(L.payments || []).some((p) => p.ms || p.wk)) return L;
  const D = lwMsDates(mg, t);
  const starts = {};
  const startOf = (pk) => (starts[pk || ""] = starts[pk || ""] || lwPkStart(mg, pk, t, depth).iso);
  return {
    ...L,
    payments: L.payments.map((p) => {
      if (p.wk > 0) return { ...p, planned: addDaysISO(startOf(p.pk), 7 * Math.max(1, Math.round(num(p.wk)))) };
      if (!p.ms) return p;
      const d = D[p.ms];
      // the milestone was removed: the date typed before it was tied stands
      return d ? { ...p, planned: d.date, msLabel: d.label, msDone: d.done } : { ...p, msGone: true };
    }),
  };
}
const lwState = (address) => {
  const m = String(address || "").match(/,\s*([A-Z]{2})\s+\d{5}/);
  return m ? m[1] : "";
};
const lwName = (p) => (p && (p.company || p.name)) || "Unnamed";
const lwSignLink = (url, token) => `${LW_SIGN_PAGE}#t=${token}&a=${encodeURIComponent(url)}`;
const lwStamp = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? String(iso || "") : d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
};
const lwSameEmail = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
// v153: a waiver's amount, with its cents when it has any (a payment of $8,080.83 went out as $8,081)
const lwMoney = (n) => fmt2(Math.round(num(n) * 100) / 100);
const lwCents = (n) => Math.round(num(n) * 100);
// v153: the address a request went to. It's kept on the waiver now; for one sent before that, the activity log has it
// ("Lien waiver sent to NAME (EMAIL): …", written the moment it was sent)
function lwSentTo(mg, w, name) {
  if (!w) return "";
  if (w.to) return w.to;
  const at = Date.parse(w.sentAt || "");
  const head = `Lien waiver sent to ${name || ""}${name ? " (" : ""}`;
  const e = ((mg && mg.log) || []).find((x) => x && String(x.text || "").startsWith(head) && Math.abs(Date.parse(x.ts) - at) < 120000 && x.text.includes(LW_KINDS[w.kind].title));
  const m = e && e.text.match(/\(([^()\s]+@[^()\s]+)\):/);
  return m ? m[1] : "";
}
// v153: the parties' email and phone brought up to date from the team's contacts; null when nothing changes. A party
// follows the card it's linked to (dirId), or a contact of this deal that had the party's own email until the card
// changed it (before / after: the deal's contacts before and after that change). The company's name stays as typed here:
// it's the claimant's name on the waivers.
function lwSyncParties(parties, dir, before, after) {
  if (!Array.isArray(parties) || !parties.length) return null;
  let changed = false;
  const out = parties.map((p) => {
    let d = (p.dirId && (dir || []).find((x) => x.id === p.dirId)) || null;
    if (!d && after) {
      const i = (before || []).findIndex((c, k) => after[k] && after[k] !== c && lwSameEmail(c.email, p.email) && ctSame(c, p));
      if (i >= 0) d = { id: after[i].dirId || "", email: after[i].email, phone: after[i].phone };
    }
    if (!d) return p;
    const n = { ...p, ...(d.id ? { dirId: d.id } : {}), email: d.email || p.email || "", phone: d.phone || p.phone || "" };
    if (ctNorm(n.email) === ctNorm(p.email) && (n.phone || "") === (p.phone || "")) return p;
    changed = true;
    return n;
  });
  return changed ? out : null;
}
// the party's card in the team's contacts: the one it's linked to, else the one that is surely the same
const lwCardOf = (p, dir) => (p && ((p.dirId && (dir || []).find((x) => x.id === p.dirId)) || (dir || []).find((x) => ctSame(x, p)))) || null;
function lwToken() {
  const a = new Uint8Array(20);
  try {
    crypto.getRandomValues(a);
  } catch (e) {
    for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(a, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

// SHA-256 of a string (UTF-8), hex: the fingerprint of the text a waiver's signer saw
function sha256(str) {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bytes = Array.from(new TextEncoder().encode(String(str)));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const w = new Array(64);
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => (H[i] = (H[i] + v) | 0));
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
}

// ---------- v115: paid straight to a supplier for the contractor ----------
// Kappa sometimes pays a supplier (or a sub) directly for something the contractor ordered (the contractor's order,
// Kappa's check). It's an expense in the ledger with onBehalf = { pay: <the contractor payment it's credited to>,
// party: <the supplier, in "Who can file a lien"> }. The contractor gets that much less in that payment (what goes
// past the payment's amount comes off the next one); its waivers on the payment say so; and the supplier gives an
// unconditional waiver for what it was paid, needed before that payment.
function lwDirects(actuals) {
  return (actuals || [])
    .filter((a) => a && a.onBehalf && a.onBehalf.pay && num(a.amount) > 0)
    .map((a) => {
      const who = (a.payee && (a.payee.company || a.payee.name)) || a.vendor || "";
      // what it paid for: as typed with it ("Windows, order 16004"), else the ledger line without the supplier's name
      let what = a.onBehalf.for != null ? String(a.onBehalf.for) : String(a.label || "").replace(/\s*\(paid directly for [^)]*\)\s*$/, "");
      if (a.onBehalf.for == null && who && what.toLowerCase().startsWith(who.toLowerCase() + ":")) what = what.slice(who.length + 1);
      return { id: String(a.id), pay: a.onBehalf.pay, party: a.onBehalf.party || "", amount: Math.round(num(a.amount) * 100) / 100, date: a.date || "", label: what.trim(), paid: !a.unpaid, who };
    });
}
// the payments, each with what's credited to it: dl (which direct payments, and how much of each), direct (their
// sum) and net (what the contractor itself gets)
function lwWithDirects(L, actuals) {
  const directs = lwDirects(actuals);
  if (!directs.length) return { ...L, directs };
  const r2 = (x) => Math.round(x * 100) / 100;
  const credit = {};
  const chains = {};
  (L.payments || []).forEach((p) => (chains[lwChainOf(L, p)] = chains[lwChainOf(L, p)] || []).push(p));
  Object.values(chains).forEach((pays) => {
    let carry = [];
    pays.forEach((p, i) => {
      const mine = [...carry, ...directs.filter((d) => d.pay === p.id).map((d) => ({ d, left: d.amount }))];
      let room = Math.max(0, num(p.amount));
      const dl = [];
      carry = [];
      mine.forEach((x) => {
        const take = r2(Math.min(room, x.left));
        if (take > 0) {
          dl.push({ ...x.d, part: take });
          room = r2(room - take);
        }
        if (r2(x.left - take) > 0) carry.push({ d: x.d, left: r2(x.left - take) });
      });
      // more than the last payment: it all stays on that one (nothing left to the contractor)
      if (i === pays.length - 1) carry.forEach((x) => dl.push({ ...x.d, part: x.left, over: true }));
      if (dl.length) credit[p.id] = dl;
    });
  });
  return {
    ...L,
    directs,
    payments: (L.payments || []).map((p) => {
      const dl = credit[p.id];
      if (!dl) return p;
      const direct = r2(dl.reduce((t, x) => t + x.part, 0));
      return { ...p, dl, direct, net: Math.max(0, r2(num(p.amount) - direct)) };
    }),
  };
}
// what the contractor itself gets for a payment
const lwNet = (p) => (p && p.net != null ? p.net : num(p && p.amount));
// the supplier a direct payment went to, as a party in "Who can file a lien": found by email or name, else added
function lwPartyForPayee(L, who) {
  if (!who || !(who.company || who.name || who.email)) return { id: "", add: null };
  const same = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const hit = (L.parties || []).find((x) => (who.email && lwSameEmail(x.email, who.email)) || (who.company && same(x.company, who.company)) || (!who.company && who.name && same(x.name, who.name) && !x.company));
  if (hit) return { id: hit.id, add: null };
  const add = { id: uid(), role: "supplier", company: who.company || "", name: who.name || "", email: who.email || "", phone: who.phone || "", trade: "" };
  return { id: add.id, add };
}

// the contractor payments an expense paid directly to a supplier can be credited to: those not paid yet (and the one
// it's on), "Blue Door Remodels LLC · payment 2 (12/14): $11,000"
function lwCreditChoices(mg, cur) {
  if (!(mg && mg.liens)) return [];
  const L = lwResolve(lwOf(mg), mg, todayISO());
  const chains = {};
  (L.payments || []).forEach((p) => (chains[lwChainOf(L, p)] = chains[lwChainOf(L, p)] || []).push(p));
  const many = Object.keys(chains).length > 1;
  const out = [];
  Object.values(chains).forEach((pays) => {
    const k = pays[0].pk ? pkById(mg, pays[0].pk) : null;
    const gc = lwPayee(L, pays[0]);
    pays.forEach((p, i) => {
      if (p.paidOn && p.id !== cur) return;
      out.push({ id: p.id, label: `${gc ? lwName(gc) + " · " : ""}${many && k ? k.name + " · " : ""}payment ${i + 1}${p.planned ? ` (${fmtDateShort(p.planned)})` : ""}: ${fmt(num(p.amount))}` });
    });
  });
  return out;
}

// ---------- what each payment needs ----------
function lwTotals(L, pays) {
  const t = {};
  (pays || L.payments || []).forEach((p) => (p.subs || []).forEach((s) => s.party && (t[s.party] = (t[s.party] || 0) + num(s.amount))));
  return t;
}
// Before payment n: the contractor's conditional waiver on it, and unconditional waivers on payment n−1 from the
// contractor and from everyone it paid from that payment (at or above the threshold). Once a progress payment is
// paid, the contractor's unconditional waiver on it is asked for at once (when: "paid"); it is the same waiver
// the next payment needs. The final payment takes final conditional waivers from everyone who worked on the house,
// and after it, final unconditional ones.
// v92: all of this runs per chain: one contractor's payments for one work package (the house, the garage). Each
// chain's final payment closes that package only: its final waivers cover that package's work.
// v153: a sub's final conditional waiver is conditional on what it still gets from the final payment (it was on all it
// ever got, a payment that never comes, so the waiver never took effect). One with nothing more to get signs its final
// unconditional one, before that payment. And a sub paid from a payment that's been made is asked for its unconditional
// waiver on it at once, like the contractor.
function lwRequired(L) {
  const th = L.threshold == null || L.threshold === "" ? LW_THRESHOLD : num(L.threshold);
  const thru = (p) => p.through || p.paidOn || p.planned || "";
  const out = [],
    seen = new Set();
  let ch = "";
  const add = (r) => {
    const key = `${r.kind}|${r.party}|${r.about}`;
    const once = key + (r.when === "paid" ? "|paid" : "");
    if (seen.has(once)) return;
    seen.add(once);
    out.push({ ...r, key, ch });
  };
  const c2 = (x) => Math.round(x * 100) / 100;
  const sent = (key) => (L.waivers || []).some((w) => w.key === key && w.status !== "void");
  // what each sub and supplier gets from a payment
  const from = (p) => lwTotals(L, [p]);
  const chains = {};
  (L.payments || []).forEach((p) => (chains[lwChainOf(L, p)] = chains[lwChainOf(L, p)] || []).push(p));
  Object.entries(chains).forEach(([chain, pays]) => {
    ch = chain;
    const gc = lwPayee(L, pays[0]);
    const pk = pays[0].pk || "";
    // the final waivers of a package: about "final" (before v92 there was one chain, and these keys stay as they were)
    const fin = pk ? `final:${pk}` : "final";
    const totals = lwTotals(L, pays);
    const others = (L.parties || []).filter((x) => (!gc || x.id !== gc.id) && x.role !== "contractor" && (totals[x.id] || 0) >= th && (totals[x.id] || 0) > 0);
    // v115: the contractor's waivers are for what it gets itself; what was paid directly for it is listed in them
    const gcTotal = pays.reduce((t, p) => t + lwNet(p), 0);
    const dTotal = pays.reduce((t, p) => t + (p.direct || 0), 0);
    const dl = (p) => (p.dl ? { gross: num(p.amount), dl: p.dl } : {});
    // all of a progress payment paid directly to suppliers: nothing for the contractor to waive on it
    const none = (p) => !!p.dl && !p.final && !(lwNet(p) > 0);
    // paid by the contractor from this payment, at or above the threshold: they waive on it. Not one that has nothing to
    // get from the final payment right after it: its final waiver covers this too (unless one is out already)
    const subsOn = (p, nx) =>
      (p.subs || []).filter((s) => s.party && s.party !== (gc && gc.id) && num(s.amount) >= th && num(s.amount) > 0 && !(nx && nx.final && !(from(nx)[s.party] > 0) && !sent(`up|${s.party}|${p.id}`)));
    pays.forEach((p, i) => {
      const prev = pays[i - 1];
      if (gc && !none(p)) add({ kind: p.final ? "cf" : "cp", party: gc.id, amount: lwNet(p), through: thru(p), payment: p.id, about: p.id, when: "before", pk, ...dl(p) });
      // v115: a supplier paid directly for the contractor (at or above the threshold): its unconditional waiver for
      // what it got, before the payment it's credited to
      (L.directs || [])
        .filter((d) => d.pay === p.id && d.party && d.paid && d.amount >= th && (!gc || d.party !== gc.id))
        .forEach((d) => add({ kind: "up", party: d.party, amount: d.amount, through: d.date || thru(p), payment: p.id, about: "d:" + d.id, when: "before", pk, sup: d }));
      if (prev) {
        if (gc && !none(prev)) add({ kind: "up", party: gc.id, amount: lwNet(prev), through: thru(prev), payment: p.id, about: prev.id, when: "before", pk, ...dl(prev) });
        subsOn(prev, p).forEach((s) => add({ kind: "up", party: s.party, amount: num(s.amount), through: thru(prev), payment: p.id, about: prev.id, when: "before", pk }));
      }
      if (p.paidOn && !p.final) {
        if (gc && !none(p)) add({ kind: "up", party: gc.id, amount: lwNet(p), through: thru(p), payment: p.id, about: p.id, when: "paid", pk, ...dl(p) });
        subsOn(p, pays[i + 1]).forEach((s) => add({ kind: "up", party: s.party, amount: num(s.amount), through: thru(p), payment: p.id, about: p.id, when: "paid", pk }));
      }
      if (p.final) {
        const now = from(p);
        const uf = (x, when) => add({ kind: "uf", party: x.id, amount: c2(totals[x.id]), through: thru(p), payment: p.id, about: fin, when, pk, ...(when === "before" ? { settled: true } : {}) });
        // had: what it was paid before this payment
        others.forEach((x) =>
          now[x.id] > 0 ? add({ kind: "cf", party: x.id, amount: c2(now[x.id]), had: c2(totals[x.id] - now[x.id]), through: thru(p), payment: p.id, about: p.id, when: "before", pk }) : uf(x, "before"),
        );
        if (gc) add({ kind: "uf", party: gc.id, amount: c2(gcTotal), through: thru(p), payment: p.id, about: fin, when: "after", pk, ...(dTotal ? { dTotal: c2(dTotal) } : {}) });
        others.filter((x) => now[x.id] > 0).forEach((x) => uf(x, "after"));
      }
    });
  });
  return out;
}
// each requirement with its waiver (the latest one not void) and where it stands
function lwView(L) {
  const byKey = {};
  (L.waivers || []).forEach((w) => w.status !== "void" && (byKey[w.key] = w));
  const pays = L.payments || [];
  const rows = lwRequired(L).map((r) => {
    const w = byKey[r.key] || null;
    const chAmount = !!w && lwCents(w.amount) !== lwCents(r.amount);
    // v80: Work through typed on the payment differs from the date the waiver went out with. Only a date typed in
    // the field counts: the paid or planned date standing in for an empty field doesn't (marking a payment paid
    // must not unsettle the waivers signed before it). Final waivers don't print the date.
    const typed = LW_KINDS[r.kind].final ? "" : (pays.find((p) => p.id === r.about) || {}).through || "";
    const chDate = !!w && w.through != null && !!typed && typed !== w.through;
    const changed = chAmount || chDate;
    const st = !w ? "none" : w.status;
    // v128: a waiver that went out shows the date printed in it, also after its payment was moved to another week
    const through = w && !changed && w.through != null ? w.through : r.through;
    return { ...r, through, w, st, changed, chAmount, chDate, ok: (st === "signed" || st === "complete") && !changed };
  });
  // v153: a signed final unconditional waiver covers everything its party was paid under that contract: its earlier
  // unconditional ones that were never signed aren't asked for any more
  const closed = new Set(rows.filter((r) => r.kind === "uf" && r.ok).map((r) => r.ch + "|" + r.party));
  return closed.size ? rows.map((r) => (r.kind === "up" && !r.sup && !r.ok && closed.has(r.ch + "|" + r.party) ? { ...r, ok: true, covered: true } : r)) : rows;
}
// v153: the unconditional waivers still missing on payments already made: skipped with "Pay without them", or never
// signed. They stay listed whatever was paid since. ch: the chain; skip: keys listed elsewhere (before the next payment)
function lwOwed(L, V, ch, skip) {
  const seen = new Set();
  return V.filter((r) => {
    if (r.ch !== ch || r.kind !== "up" || r.ok || seen.has(r.key) || (skip && skip.has(r.key))) return false;
    const p = (L.payments || []).find((x) => x.id === (r.sup ? r.payment : r.about));
    if (!p || !p.paidOn) return false;
    seen.add(r.key);
    return true;
  });
}
const LW_OWED_DAYS = 2; // days after a payment before its missing waivers are a task (the contractor signs once the money arrives)
// what no longer matches the waiver that went out, e.g. "for $17,000 through 11/28: the amount and Work through changed"
const lwWhatChanged = (r) => (r.chAmount && r.chDate ? "the amount and Work through changed" : r.chDate ? "Work through changed" : "the amount changed");
const lwWas = (r) => {
  const w = r.w || {};
  const as = [r.chAmount ? `for ${lwMoney(w.amount)}` : "", r.chDate ? (w.through ? `through ${fmtDateShort(w.through)}` : "with no work-through date") : ""].filter(Boolean).join(" ");
  return `${as}: ${lwWhatChanged(r)}`;
};
const lwPayNeeds = (V, p) => {
  const before = V.filter((r) => r.payment === p.id && r.when === "before");
  return { before, miss: before.filter((r) => !r.ok) };
};

// ---------- the document ----------
// v115: "$2,919.17 to Clear View Windows (Windows: order 16004)"
const dTxt = (dl) => dl.map((d) => `${fmt2(d.part)} to ${d.who || "a supplier"}${d.label ? ` (${d.label})` : ""}`).join(", ");
// Kappa's own wording (Indiana and Ohio have no statutory form): have an attorney or the title company review it.
function lwDoc(L, r, ctx) {
  const K = LW_KINDS[r.kind];
  const parties = L.parties || [];
  const party = parties.find((p) => p.id === r.party) || {};
  // the contractor who paid a sub or supplier: the payee of the payment the waiver is for (v92: there may be several)
  const gc = lwPayee(L, (L.payments || []).find((p) => p.id === r.payment)) || parties.find((p) => p.role === "contractor");
  const owner = String(L.owner || "").trim() || "the Owner";
  const claimant = lwName(party);
  // v115: a supplier paid directly for the contractor was paid by the owner
  const payer = r.sup || party.id === (gc && gc.id) || party.role === "contractor" || !gc ? owner : lwName(gc);
  // v92: a waiver on a package's payments names that package's contract; its final waivers cover that contract only
  const pkName = String((ctx && ctx.pkName) || "").trim();
  const amount = lwMoney(r.amount);
  const t = r.through ? fmtDate(r.through) : "the date this waiver is signed";
  // v85: the state only (the county isn't needed)
  const state = LW_STATE_NAME[ctx.state] || ctx.state || "";
  const fields = [
    ["Property", ctx.address || ""],
    ...(state ? [["State", state]] : []),
    ["Owner", owner],
    ["Claimant", claimant],
    ...(pkName ? [["Contract", pkName]] : []),
    ["Paid by", payer],
    [r.kind === "uf" ? "Total paid" : r.kind === "cf" ? "Final payment" : "Payment", amount],
    // v153: a sub's final conditional waiver: what it was paid before the final payment
    ...(r.kind === "cf" && num(r.had) > 0 ? [["Paid before it", lwMoney(r.had)]] : []),
    // v115: what the owner paid directly for the Claimant, toward this payment (or the contract)
    ...(r.dl ? [["Also paid for the Claimant", dTxt(r.dl)]] : r.dTotal ? [["Also paid for the Claimant", fmt2(r.dTotal) + " directly to suppliers"]] : []),
    ...(r.sup ? [["Paid for", `${gc ? lwName(gc) + ", " : ""}${r.sup.label || "materials and services"}`]] : []),
    K.final ? ["Disputed claims", "None"] : ["Covers work through", r.through ? fmtDate(r.through) : "The date this waiver is signed"],
  ];
  const notice = K.cond
    ? "NOTICE: This document waives the Claimant's lien rights only once the payment described in it has been received. If the payment is not received, it has no effect."
    : "NOTICE: This document waives and releases lien rights unconditionally and states that the Claimant has been paid. It binds the Claimant once signed, even if the Claimant has not in fact been paid. A Claimant that has not been paid should not sign it.";
  const lien = "any mechanic's lien and any other lien, claim or right to a lien the Claimant has on the Property";
  // v115: the direct payments, acknowledged as paid to the Claimant toward this payment
  const ack = r.dl
    ? `The Claimant agrees that ${owner}'s payment${r.dl.length === 1 ? "" : "s"} of ${dTxt(r.dl)}, made directly on the Claimant's account, count${r.dl.length === 1 ? "s" : ""} as paid to the Claimant toward this ${K.final ? "final" : "progress"} payment of ${fmt2(r.gross)} in total.`
    : r.dTotal
      ? `The Claimant agrees that ${owner}'s payments of ${fmt2(r.dTotal)} in total, made directly to suppliers on the Claimant's account, count as paid to the Claimant under this contract.`
      : "";
  const paras = {
    cp: [
      `Upon receipt by the Claimant of a payment from ${payer} in the sum of ${amount}, and once that payment has cleared the bank it is drawn on or the funds transfer has been received, this document becomes effective to waive and release ${lien} for labor, services, equipment and materials furnished through ${t}.`,
      `This waiver covers a progress payment only. It does not cover retention, extras for which the Claimant has not been paid, or labor, services, equipment and materials furnished after ${t}.`,
      "If the payment is not received, this document has no effect and the Claimant keeps all of its lien rights.",
    ],
    up: [
      `The Claimant has received a progress payment from ${payer} in the sum of ${amount}, and hereby waives and releases ${lien} for labor, services, equipment and materials furnished through ${t}.`,
      "The Claimant warrants that every laborer, subcontractor and supplier it engaged for the work covered by this payment has been paid for that work, or will be paid from this payment.",
      `This waiver does not cover retention, extras for which the Claimant has not been paid, or labor, services, equipment and materials furnished after ${t}.`,
    ],
    cf: [
      `Upon receipt by the Claimant of a final payment from ${payer} in the sum of ${amount}, and once that payment has cleared the bank it is drawn on or the funds transfer has been received, this document becomes effective to waive and release ${lien} for all labor, services, equipment and materials it has furnished to the Property${pkName ? ` under the ${pkName} contract` : ""}.`,
      num(r.had) > 0
        ? `The Claimant states that it was paid ${lwMoney(r.had)} before this payment and that, once this payment is received, it will have been paid in full, ${lwMoney(num(r.had) + num(r.amount))} in total, for all of its work on the Property${pkName ? ` under the ${pkName} contract` : ""}, except for the disputed claims listed above.`
        : `The Claimant states that, once this payment is received, it will have been paid in full for all of its work on the Property${pkName ? ` under the ${pkName} contract` : ""}, except for the disputed claims listed above.`,
      "If the payment is not received, this document has no effect and the Claimant keeps all of its lien rights.",
    ],
    uf: [
      `The Claimant has been paid in full, ${amount} in total, for all labor, services, equipment and materials it has furnished to the Property${pkName ? ` under the ${pkName} contract` : ""}, and hereby waives and releases ${lien}${pkName ? ` for that work` : ""}, except for the disputed claims listed above.`,
      `The Claimant warrants that every laborer, subcontractor and supplier it engaged for work on the Property${pkName ? ` under the ${pkName} contract` : ""} has been paid in full.`,
    ],
  }[r.kind];
  if (ack) paras.splice(1, 0, ack);
  // v115: a supplier paid directly by the owner for the contractor's order
  if (r.sup)
    paras[0] = `The Claimant has received a payment from ${owner} in the sum of ${amount}, made on the account of ${gc ? lwName(gc) : "the contractor"} for ${r.sup.label || "materials and services furnished for the Property"}, and hereby waives and releases ${lien} for labor, services, equipment and materials furnished through ${t}.`;
  const body = { title: K.title, notice, fields, paras };
  return { ...body, hash: sha256(JSON.stringify(body)) };
}

// ---------- the PDF ----------
function lwLoadPdf() {
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = LW_JSPDF;
    s.onload = () => (window.jspdf && window.jspdf.jsPDF ? res(window.jspdf.jsPDF) : rej(new Error("the PDF maker didn't load")));
    s.onerror = () => rej(new Error("the PDF maker didn't load"));
    document.head.appendChild(s);
  });
}
// o: { claimant {company,name,title,at,sig,email,ip,ua} | null, claimantCompany, ref, esign, logo (data URL; Kappa's logo by default) }
function lwPdfBuild(JsPDF, doc, o) {
  const pdf = new JsPDF({ unit: "pt", format: "letter" });
  const M = 56,
    W = 612 - 2 * M,
    BOT = 742;
  let y = 64;
  const logo = o.logo !== undefined ? o.logo : typeof window !== "undefined" ? window._KAPPA_LOGO : "";
  if (logo) {
    try {
      const ip = pdf.getImageProperties ? pdf.getImageProperties(logo) : null;
      const lh = 36;
      pdf.addImage(logo, "PNG", M, 36, ip && ip.height ? (lh * ip.width) / ip.height : 85, lh);
      y = 104;
    } catch (e) {}
  }
  const room = (h) => {
    if (y + h > BOT) {
      pdf.addPage();
      y = 64;
    }
  };
  const ink = (c) => pdf.setTextColor(c[0], c[1], c[2]);
  const write = (s, size, style, color, x = M, width = W) => {
    pdf.setFont("helvetica", style || "normal");
    pdf.setFontSize(size);
    ink(color || [17, 24, 39]);
    const lh = size * 1.4;
    pdf.splitTextToSize(String(s), width).forEach((ln) => {
      room(lh);
      pdf.text(ln, x, y);
      y += lh;
    });
  };
  write(doc.title, 15, "bold");
  y += 6;
  pdf.setFont("helvetica", "italic");
  pdf.setFontSize(9);
  const nl = pdf.splitTextToSize(doc.notice, W - 18);
  const nh = nl.length * 12.6 + 12;
  room(nh);
  pdf.setFillColor(243, 244, 246);
  pdf.rect(M, y - 9, W, nh, "F");
  ink([55, 65, 81]);
  nl.forEach((ln, i) => pdf.text(ln, M + 9, y + 4 + i * 12.6));
  y += nh + 8;
  doc.fields.forEach(([k, v]) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    const vl = pdf.splitTextToSize(String(v || ""), W - 150);
    const h = Math.max(1, vl.length) * 14 + 4;
    room(h);
    ink([17, 24, 39]);
    vl.forEach((ln, i) => pdf.text(ln, M + 150, y + i * 14));
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    ink([107, 114, 128]);
    pdf.text(k, M, y);
    y += h;
  });
  y += 8;
  doc.paras.forEach((p) => {
    write(p, 10.5, "normal");
    y += 5;
  });
  y += 12;
  const block = (head, s, company) => {
    room(140);
    write(head, 8.5, "bold", [107, 114, 128]);
    if (s && s.sig) {
      try {
        const ip = pdf.getImageProperties ? pdf.getImageProperties(s.sig) : null;
        pdf.addImage(s.sig, "PNG", M, y, ip && ip.height ? Math.min(250, (48 * ip.width) / ip.height) : 180, 48);
      } catch (e) {}
    } else if (s && s.name) {
      pdf.setFont("times", "italic");
      pdf.setFontSize(20);
      ink([17, 24, 39]);
      pdf.text(`/s/ ${s.name}`, M + 4, y + 34);
    }
    y += 52;
    pdf.setDrawColor(156, 163, 175);
    pdf.line(M, y, M + 260, y);
    y += 14;
    const row = (k, v) => {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      ink([107, 114, 128]);
      pdf.text(k, M, y);
      ink([17, 24, 39]);
      pdf.text(String(v || ""), M + 62, y);
      y += 14;
    };
    if (company != null) row("Company", company);
    row("Name", s ? s.name : "");
    row("Title", s ? s.title : "");
    row("Date", s && s.at ? fmtDate(String(s.at).slice(0, 10)) : "");
    y += 8;
  };
  block("CLAIMANT", o.claimant, (o.claimant && o.claimant.company) || o.claimantCompany || "");
  const grey = [120, 128, 140];
  if (o.esign && o.claimant) {
    const c = o.claimant;
    write(
      `Signed electronically by ${c.name}${c.email ? ` (${c.email})` : ""} on ${lwStamp(c.at)}${c.ip ? ` from IP ${c.ip}` : ""} on Kappa's signing page, after agreeing to sign electronically.${c.ua ? ` Browser: ${c.ua}.` : ""}`,
      7.5,
      "normal",
      grey,
    );
  }
  write(`${o.ref ? `Document ${o.ref} · ` : ""}Text fingerprint (SHA-256): ${doc.hash}`, 7, "normal", [156, 163, 175]);
  return pdf;
}
const lwPdfBlob = async (doc, o) => lwPdfBuild(await lwLoadPdf(), doc, o).output("blob");
const lwFile = (blob, name) => ({ name, type: "application/pdf", size: blob.size, arrayBuffer: () => (blob.arrayBuffer ? blob.arrayBuffer() : new Response(blob).arrayBuffer()) });
const lwFileName = (address, party, kind, amount) =>
  `${String(address || "").split(",")[0]} — lien waiver — ${lwName(party)} — ${LW_KINDS[kind].short} ${lwMoney(amount)} — ${todayISO()}.pdf`.replace(/[\\/:*?"<>|]/g, "-");

// ---------- the signing service (an n8n workflow): one endpoint for Deal Breaker ----------
// actions: request {token, to, toName, claimant, deal, subject, link, doc, hash, notify, from} → {ok}
//          remind {token} · void {token} · status {tokens} → {items: [{token, status, signedAt, name, title, email, ip, ua, signature, doc}]}
// The signing page (sign.html) uses <url>-doc?t=… and <url>-sign.
async function lwApi(cfg, action, body) {
  const r = await fetch(cfg.url, { method: "POST", headers: { "Content-Type": "application/json", "X-Kappa-Key": cfg.key || "" }, body: JSON.stringify({ action, ...body }) });
  if (!r.ok) throw new Error(`the signing service answered ${r.status}`);
  const j = await r.json().catch(() => ({}));
  if (j && j.ok === false) throw new Error(j.error || "the signing service refused it");
  return j || {};
}

// v153: a request taken back: the link in the email stops working. null once it is; the signed waiver when it was signed
// before it could be cancelled. Throws when the service can't be reached (then the link still works, and the app says so).
async function lwWithdraw(cfg, token) {
  await lwApi(cfg, "void", { token });
  let it = null;
  try {
    it = ((await lwApi(cfg, "status", { tokens: [token] })).items || []).find((x) => x.token === token) || null;
  } catch (e) {}
  return it && it.status === "signed" ? it : null;
}
// v153: the document a request was sent with, exactly as the claimant sees it on the signing page
async function lwSentDoc(cfg, token) {
  const r = await fetch(`${cfg.url}-doc?t=${encodeURIComponent(token)}`, { headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(`the signing service answered ${r.status}`);
  const j = await r.json();
  if (!j || j.ok === false || !j.doc || !Array.isArray(j.doc.paras)) throw new Error("the signing service doesn't have it");
  return j.doc;
}
// what a waiver's document needs: the property, the state, and (v92) the package's contract when there are several
function lwDocCtx(mg, L, r, address) {
  const pks = pkList(mg);
  const pay = (L.payments || []).find((x) => x.id === r.payment);
  const k = pks.filter((x) => x.status !== "dropped").length > 1 && pay && pay.pk ? pks.find((x) => x.id === pay.pk) : null;
  return { address, state: lwState(address), pkName: k ? k.name : "" };
}
// v153: a waiver signed on the signing page: its PDF is made and filed in Drive. Used by the Lien waivers tab and by the
// check of every project (checkSignatures). Returns what changes on the waiver, and its line for the activity log.
const lwFiling = new Set(); // tokens being filed right now, so one isn't filed twice
async function lwFileSigned({ mg, L, w, it, address, upload }) {
  const p = (L.parties || []).find((x) => x.id === w.party) || { company: "Removed party" };
  const doc = it.doc && it.doc.title ? it.doc : lwDoc(L, w, lwDocCtx(mg, L, w, address));
  const claimant = { company: lwName(p), name: it.name || "", title: it.title || "", at: it.signedAt || new Date().toISOString(), sig: it.signature || "", email: it.email || w.to || p.email || "", ip: it.ip || "", ua: it.ua || "" };
  const blob = await lwPdfBlob(doc, { claimant, ref: w.token, esign: true });
  const file = await upload(lwFile(blob, lwFileName(address, p, w.kind, w.amount)));
  return {
    patch: { status: "complete", signedAt: claimant.at, signer: { name: claimant.name, title: claimant.title, email: claimant.email, ip: claimant.ip, ua: claimant.ua }, file },
    text: `Lien waiver signed by ${claimant.name} for ${lwName(p)}: ${LW_KINDS[w.kind].title}, ${lwMoney(w.amount)}`,
    who: lwName(p),
  };
}
const lwPatchW = (mg, id, patch) => {
  const L = lwOf(mg);
  return { ...mg, liens: { ...L, waivers: (L.waivers || []).map((x) => (x.id === id ? { ...x, ...patch } : x)) } };
};
// the requests of a deal still waiting for a signature (their tokens)
const lwWaiting = (mg) => ((mg && mg.liens && mg.liens.waivers) || []).filter((w) => w.status === "sent" && w.via === "esign" && w.token);

// ---------- tasks for the Tasks board ----------
// v92: per chain (a contractor's payments for one package): its next payment, its last paid one, its final one
function lwTasks(mg, st, t, actuals) {
  if (!(mg && mg.liens)) return [];
  const L = lwWithDirects(lwResolve(lwOf(mg), mg, t), actuals);
  if (!LW_STAGES.includes(st) || !(L.payments || []).length) return [];
  const V = lwView(L);
  const out = [];
  const base = { ck: "liens", note: "", url: "", ut: "", custom: false, carried: false };
  const chains = {};
  L.payments.forEach((p) => (chains[lwChainOf(L, p)] = chains[lwChainOf(L, p)] || []).push(p));
  const many = Object.keys(chains).length > 1;
  Object.entries(chains).forEach(([ch, pays]) => {
    const pk = pays[0].pk ? pkById(mg, pays[0].pk) : null;
    const what = many && pk ? ` (${pk.name})` : "";
    const next = pays.find((p) => !p.paidOn);
    const listed = new Set();
    pays.forEach((p, i) => {
      if (p.paidOn) return;
      const { before, miss } = lwPayNeeds(V, p);
      if (!miss.length) return;
      if (p.planned ? p.planned > addDaysISO(t, LW_REMIND_DAYS) : p !== next) return;
      miss.forEach((r) => listed.add(r.key));
      out.push({ ...base, id: "lw-pay-" + p.id, lw: "pay", label: `Lien waivers before payment ${i + 1}${what}: ${miss.length} of ${before.length} not signed`, due: p.planned || "", dueSet: !!p.planned, at: p.planned ? addDaysISO(p.planned, -LW_REMIND_DAYS) : t });
    });
    // v153: everything still unsigned on payments already made, in one task that stays until it's in. It used to be the
    // last payment's only: one skipped with "Pay without them" left the list as soon as the next payment was made
    const payOf = (r) => pays.find((p) => p.id === (r.sup ? r.payment : r.about));
    const owed = lwOwed(L, V, ch, listed).filter((r) => addDaysISO(payOf(r).paidOn, LW_OWED_DAYS) <= t);
    if (owed.length) {
      const gc = lwPayee(L, pays[0]);
      const ns = [...new Set(owed.map((r) => pays.indexOf(payOf(r)) + 1))];
      const one = owed.length === 1 && owed[0];
      const who = one && gc && one.party !== gc.id ? lwName(L.parties.find((x) => x.id === one.party)) : "";
      const label = one
        ? `Unconditional lien waiver ${who ? `from ${who} ` : ""}on payment ${ns[0]}${what}: not signed yet`
        : `${owed.length} unconditional lien waivers on payment${ns.length === 1 ? "" : "s"} ${lwNos(ns)}${what}: not signed yet`;
      out.push({ ...base, id: "lw-paid-" + pays[0].id, lw: "paid", label, due: "", dueSet: false, at: addDaysISO(owed.map((r) => payOf(r).paidOn).sort()[0], LW_OWED_DAYS) });
    }
    const fin = pays.find((p) => p.final && p.paidOn);
    if (fin) {
      const after = V.filter((r) => r.kind === "uf" && r.payment === fin.id);
      const miss = after.filter((r) => !r.ok);
      // before v92 the one final task was "lw-final": a deal with no packages keeps that id
      if (miss.length) out.push({ ...base, id: pays[0].pk ? "lw-final-" + fin.id : "lw-final", lw: "final", label: `Final lien waivers${what}: ${miss.length} of ${after.length} not signed`, due: "", dueSet: false, at: fin.paidOn });
    }
  });
  return out;
}

// v128: a weekly payment moved to another week takes the payments after it along, by the same number of weeks, so the
// gaps between them stay. Only payments of the same contractor and package that aren't paid yet: weekly ones move by
// weeks, ones on a date by the same days; ones tied to a rehab stage follow the Schedule and stay.
// pays: the chain as resolved. Everything is worked out from the weeks before the edit (b), so typing "12" through
// "1" doesn't squash the later ones together.
const lwWk = (n) => Math.min(104, Math.max(1, Math.round(num(n)) || 1));
function lwMoveBase(pays, p) {
  const rest = pays.slice(pays.findIndex((x) => x.id === p.id) + 1).filter((x) => !x.paidOn);
  return {
    id: p.id,
    wk: p.wk,
    later: rest.filter((x) => x.wk > 0 || ((!x.ms || x.msGone) && x.planned)).map((x) => (x.wk > 0 ? { id: x.id, wk: x.wk } : { id: x.id, planned: x.planned })),
    tied: rest.filter((x) => !(x.wk > 0) && x.ms && !x.msGone).map((x) => x.id),
  };
}
const lwMovedTo = (l, d) => (l.wk ? { wk: lwWk(l.wk + d) } : { planned: addDaysISO(l.planned, 7 * d) });
// the payments with b's payment at week n, and the later ones moved with it (follow) or back where they were
function lwMoved(payments, b, n, follow) {
  const at = new Map(b.later.map((l) => [l.id, l]));
  return payments.map((x) => (x.id === b.id ? { ...x, wk: n, ms: "" } : at.has(x.id) && !x.paidOn ? { ...x, ...lwMovedTo(at.get(x.id), follow ? n - b.wk : 0) } : x));
}
// "4", "4 and 5", "4–9", "4, 6 and 7"
const lwNos = (ns) => {
  const a = [...ns].sort((x, y) => x - y);
  if (a.length > 2 && a[a.length - 1] - a[0] === a.length - 1) return `${a[0]}–${a[a.length - 1]}`;
  return a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : String(a[0]);
};

// ---------- v150: a contractor payment and its line in Expenses ----------
// The line carries the payment's id (lwPay), so a change to one asks about the other.
const lwEntryOf = (actuals, payId) => (actuals || []).find((a) => a && a.lwPay === payId) || null;
// an expense that may be this payment, logged by hand: the same amount within 10 days. The line of another payment (last
// week's equal draw) isn't it, nor one paid directly to a supplier, nor a line of a closing statement.
const lwLikeEntry = (actuals, net, date) =>
  (actuals || []).find((a) => a && !a.lwPay && !a.onBehalf && (!a.tag || a.tag === "invoice") && Math.round(num(a.amount)) === Math.round(net) && a.date && Math.abs(daysBetween(a.date, date) || 0) <= 10) || null;
// is it this contractor's by its "Paid to", its vendor or its description
const lwEntryIs = (a, who) => {
  if (!a || !who) return false;
  if (a.payee && ctIs(a.payee, who)) return true;
  if (a.vendor && ctIs({ company: a.vendor }, who)) return true;
  const t = ctNorm(a.label);
  return [ctCo(who.company), ctNorm(who.name)].some((x) => x && x.length > 3 && ctCo(t).includes(x));
};
// one payment as the Lien waivers tab knows it: { p, n (its number in its contractor's payments), who, up (its
// unconditional waiver still waiting for a signature) }
function lwPayInfo(mg, id) {
  if (!mg || !mg.liens || !id) return null;
  const L = lwOf(mg);
  const p = (L.payments || []).find((x) => x.id === id);
  if (!p) return null;
  const c = lwChainOf(L, p);
  const gc = lwPayee(L, p);
  return {
    p,
    n: L.payments.filter((x) => lwChainOf(L, x) === c).indexOf(p) + 1,
    who: gc ? lwName(gc) : "the contractor",
    up: (gc && (L.waivers || []).find((w) => w.key === `up|${gc.id}|${p.id}` && w.status === "sent")) || null,
  };
}
// the deal with that payment not paid after all. An unconditional waiver still waiting for a signature is void: at once
// when it was never at the signing service, else once the service has withdrawn it (v153: the link worked on when it
// couldn't be reached, and the app said it was withdrawn)
function lwUnpaid(mg, id) {
  const x = lwPayInfo(mg, id);
  if (!x) return mg;
  const L = lwOf(mg);
  return {
    ...mg,
    liens: {
      ...L,
      payments: L.payments.map((p) => (p.id === id ? { ...p, paidOn: "", override: undefined } : p)),
      waivers: x.up && !x.up.token ? L.waivers.map((w) => (w.id === x.up.id ? { ...w, status: "void" } : w)) : L.waivers,
    },
  };
}

// ---------- the tab ----------
function LienTab({ mgmt, setMgmt, addLog, userEmail, address, cfg, onSaveCfg, upload, live, removeFile, setActuals, actuals, onReadContract, onOpenContact, directory, onGo }) {
  const t0 = todayISO();
  // v147: what goes to the signing service (an email to the contractor) can't be called back: Undo stops there
  const U = React.useContext(UndoCtx);
  const sentOut = (what) => U && (!live || live()) && U.wall(what);
  const C = cfg || {};
  const esign = !!(C.url && C.key);
  const started = !!mgmt.liens;
  // v115: with what was paid directly to suppliers for the contractor, from the ledger
  const L = lwWithDirects(lwResolve(lwOf(mgmt), mgmt, t0), actuals);
  const msList = lwMsChoices(mgmt, t0);
  const parties = L.parties || [];
  const gc = lwGc(L);
  const partyOf = (id) => parties.find((p) => p.id === id) || { company: "Removed party" };
  // v153: moved: the request that's out went to an address this party no longer has. A reminder would go to the old one,
  // so a new request is offered instead
  const V = lwView(L).map((r) => {
    if (r.st !== "sent") return r;
    const p = partyOf(r.party);
    const to = lwSentTo(mgmt, r.w, lwName(p));
    return to && p.email && !lwSameEmail(to, p.email) ? { ...r, moved: to } : r;
  });
  const cards = (directory && directory.contacts) || [];
  // v92: payments are numbered within their chain (a contractor's payments for one package)
  const chainOf = (p) => lwChainOf(L, p);
  const chainPays = (p) => L.payments.filter((x) => chainOf(x) === chainOf(p));
  const payNo = (id) => {
    const p = L.payments.find((x) => x.id === id);
    return p ? chainPays(p).indexOf(p) + 1 : 0;
  };
  const pks = pkList(mgmt);
  const pkOf = (p) => (p && p.pk ? pks.find((x) => x.id === p.pk) || null : null);
  const manyPk = pks.filter((x) => x.status !== "dropped").length > 1;
  const dctx = (r) => lwDocCtx(mgmt, L, r, address);
  // to send now: not requested yet, or out of date (something changed since, or the address did)
  const needs = (r) => !r.ok && (r.st === "none" || r.changed || !!r.moved);
  const sendable = (r) => esign && !!partyOf(r.party).email && num(r.amount) > 0 && needs(r);
  const signer = L.signer || C.signer || null;
  const [preview, setPreview] = useState(null);
  const [paying, setPaying] = useState(null);
  const [direct, setDirect] = useState(null); // v115: { pay, party, name, email, amount, date, label } while adding one
  const [cfgOpen, setCfgOpen] = useState(false);
  const [signerOpen, setSignerOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(null); // v153: { k: "void", r } | { k: "del", id }: asked before voiding a signed waiver or deleting a payment
  // v110: payment rows open to show their details; the setup folds into a line once there's a contractor and a
  // payment; with several work packages, one shown at a time
  const [openPays, setOpenPays] = useState(() => new Set());
  const [setupOpen, setSetupOpen] = useState(() => !lwGc(L) || !(L.payments || []).length);
  const [grpSel, setGrpSel] = useState(null);
  const togglePay = (id) =>
    setOpenPays((cur) => {
      const nx = new Set(cur);
      if (nx.has(id)) nx.delete(id);
      else nx.add(id);
      return nx;
    });
  const fileRef = useRef(null);
  const uploadFor = useRef(null);
  const setL = (fn) => setMgmt((mm) => ({ ...mm, liens: { ...lwOf(mm), ...fn(lwOf(mm)) } }));
  const say = (text, bad) => setMsg({ text, bad: !!bad });
  useEffect(() => {
    if (!msg || msg.bad) return;
    const tm = setTimeout(() => setMsg(null), 6000);
    return () => clearTimeout(tm);
  }, [msg]);

  const start = () => {
    setMgmt((mm) => ({ ...mm, liens: lwStartFrom(mm, C) }));
    addLog("Lien waivers set up");
  };

  // ---------- parties ----------
  const setParty = (id, patch) => setL((cur) => ({ parties: cur.parties.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  // v153: an email typed here by hand is this deal's own: it follows the contact card only when it's the card's
  const setMail = (p, v) => {
    const c = lwCardOf(p, cards);
    setParty(p.id, { email: v, dirId: c && lwSameEmail(c.email, v) ? c.id : "" });
  };
  // the card has another email: { card, email }
  const mailHint = (p) => {
    const c = p.company || p.name ? lwCardOf(p, cards) : null;
    return c && c.email && !lwSameEmail(c.email, p.email) ? { card: c, email: c.email } : null;
  };
  const useCardMail = (p, h) => {
    setParty(p.id, { email: h.email, dirId: h.card.id });
    addLog(`Lien waivers for ${lwName(p)} go to ${h.email}${p.email ? ` (was ${p.email})` : ""}, from the team's contacts`);
  };
  const addParty = (from) =>
    setL((cur) => ({
      parties: [
        ...cur.parties,
        from
          ? { id: uid(), role: "sub", company: from.company || from.name || "", name: from.company ? from.name || "" : "", email: from.email || "", phone: from.phone || "", trade: "", ...(from.dirId ? { dirId: from.dirId } : {}) }
          : { id: uid(), role: cur.parties.some((p) => p.role === "contractor") ? "sub" : "contractor", company: "", name: "", email: "", phone: "", trade: "" },
      ],
    }));
  const used = (id) => (L.waivers || []).some((w) => w.party === id && w.status !== "void") || L.payments.some((p) => (p.subs || []).some((s) => s.party === id));
  const delParty = (id) => setL((cur) => ({ parties: cur.parties.filter((p) => p.id !== id) }));

  // ---------- payments ----------
  const setPay = (id, patch) =>
    setL((cur) => ({ payments: cur.payments.map((p) => (p.id === id ? { ...p, ...patch } : patch.final ? { ...p, final: false } : p)) }));
  // tie a payment to a rehab milestone (its date then follows the Schedule), or back to a date: the date it had
  // from the milestone stays, so nothing jumps
  const tieMs = (p, id) => setPay(p.id, id ? { ms: id, wk: undefined } : { ms: "", wk: undefined, planned: p.planned || "" });
  // v89: a weekly draw: N weeks after the start. Switched to from a date, it takes the week nearest that date; else
  // the week after the weekly draw before it
  const setWeeks = (p, n) => setPay(p.id, { wk: lwWk(n), ms: "" });
  // v128: the week changed by hand on a payment not paid yet: the later ones move with it. The weeks before the edit
  // are kept while the field is in use (wkBase), and for "Move only this one" (moved).
  const wkBase = useRef(null);
  const [moved, setMoved] = useState(null); // { b, n, follow }
  const moveWeeks = (p, v) => {
    if (p.paidOn) return setWeeks(p, v);
    if (!wkBase.current || wkBase.current.id !== p.id) wkBase.current = lwMoveBase(chainPays(p), p);
    const b = wkBase.current;
    const n = lwWk(v);
    setL((cur) => ({ payments: lwMoved(cur.payments, b, n, true) }));
    setMoved(n === b.wk ? null : { b, n, follow: true });
  };
  const followMove = (follow) => {
    wkBase.current = null;
    setL((cur) => ({ payments: lwMoved(cur.payments, moved.b, moved.n, follow) }));
    setMoved({ ...moved, follow });
  };
  // what moved, under the payment that was changed
  const movedNote = (p) => {
    if (!moved || moved.b.id !== p.id || p.paidOn || p.wk !== moved.n) return null;
    const { b, n, follow } = moved;
    const d = Math.abs(n - b.wk);
    const nos = b.later.map((l) => payNo(l.id)).filter(Boolean);
    const tied = b.tied.map(payNo).filter(Boolean);
    // a package that starts when this one is done (the garage after the house) counts from its final payment
    const last = chainPays(p).slice(-1)[0];
    const after = follow && last && b.later.some((l) => l.id === last.id) ? pks.filter((k) => p.pk && k.after === p.pk && !k.start && L.payments.some((x) => x.pk === k.id && x.wk > 0 && !x.paidOn)) : [];
    const pl = (a) => (a.length === 1 ? "Payment" : "Payments");
    return (
      <div className="lw-moved" role="status">
        <span>
          Payment {payNo(p.id)} moved {d} week{d === 1 ? "" : "s"} {n > b.wk ? "later" : "earlier"}, to {fmtDate(p.planned)}.
          {nos.length ? (follow ? ` ${pl(nos)} ${lwNos(nos)} moved with it.` : ` ${pl(nos)} ${lwNos(nos)} stayed where ${nos.length === 1 ? "it was" : "they were"}.`) : ""}
          {after.length ? ` ${after.map((k) => k.name).join(" and ")} starts after ${(pkOf(p) || {}).name || "it"}, so its payments moved too.` : ""}
          {follow && tied.length ? ` ${pl(tied)} ${lwNos(tied)} follow${tied.length === 1 ? "s" : ""} the Schedule and didn't move.` : ""}
        </span>
        {nos.length > 0 && (
          <button type="button" className="link-btn" onClick={() => followMove(!follow)}>
            {follow ? "Move only this one" : "Move the later ones too"}
          </button>
        )}
      </div>
    );
  };
  const toWeeks = (p) => {
    const a = lwPkStart(mgmt, p.pk, t0).iso;
    const prev = L.payments.slice(0, L.payments.indexOf(p)).filter((x) => x.wk > 0 && (x.pk || "") === (p.pk || "")).pop();
    const near = p.planned && !p.ms ? Math.round((daysBetween(a, p.planned) || 0) / 7) : 0;
    setWeeks(p, near > 0 ? near : prev ? prev.wk + 1 : 1);
  };
  // v92: a payment added under a package goes to the end of that package's payments, to its contractor
  const addPay = (pk) => {
    const id = uid();
    setL((cur) => {
      const k = pk ? pks.find((x) => x.id === pk) : null;
      const party = k ? lwPartyFor(cur, k.who) : null;
      const fresh = { id, amount: 0, planned: "", through: "", final: false, paidOn: "", subs: [], ...(pk ? { pk } : {}), ...(party ? { party: party.id } : {}) };
      const at = pk ? cur.payments.map((x) => x.pk).lastIndexOf(pk) : -1;
      return { payments: at >= 0 ? [...cur.payments.slice(0, at + 1), fresh, ...cur.payments.slice(at + 1)] : [...cur.payments, fresh] };
    });
    // a new payment opens, to fill in
    setOpenPays((cur) => new Set(cur).add(id));
    if (pk !== undefined) setGrpSel(pk || "");
  };
  // the contractor of a package's payments (the same for all of them that aren't paid or sent yet)
  const setPkPayee = (pk, partyId) => setL((cur) => ({ payments: cur.payments.map((x) => (x.pk === pk && !lwLocked(cur, x) ? { ...x, party: partyId } : x)) }));
  // v153: asked first when waivers were sent or signed for it, or it's in Expenses; the links that were sent stop working
  // (they used to stay open: the contractor could still sign for a payment that was gone)
  const payWaivers = (id) => (L.waivers || []).filter((w) => w.status !== "void" && (w.about === id || (LW_KINDS[w.kind].final && w.payment === id)));
  const dropPay = (id) => setL((cur) => ({ payments: cur.payments.filter((p) => p.id !== id) }));
  const delPay = (id) => (payWaivers(id).length || lwEntryOf(actuals, id) ? setAsk({ k: "del", id }) : dropPay(id));
  const delPayNow = async (id) => {
    setAsk(null);
    const n = payNo(id);
    const outs = payWaivers(id).filter((w) => w.status === "sent");
    setBusy("del");
    try {
      let late = 0;
      for (const w of outs) {
        if (await withdraw(w)) late++;
        else setL((cur) => ({ waivers: cur.waivers.map((x) => (x.id === w.id ? { ...x, status: "void" } : x)) }));
      }
      if (late) return say(`Payment ${n} wasn't deleted: its waiver was signed in the meantime, and it's filed. Delete it again if you still want to`, true);
      dropPay(id);
      addLog(`Contractor payment ${n} deleted${outs.length ? `; ${outs.length === 1 ? "its waiver request was" : `its ${outs.length} waiver requests were`} withdrawn` : ""}`);
      if (outs.some((w) => w.token) && esign) sentOut(`Lien waiver ${outs.length === 1 ? "request" : "requests"} withdrawn at the signing service (payment ${n})`);
    } catch (e) {
      say(`Payment ${n} wasn't deleted: its waiver request couldn't be cancelled (${e.message}), so the link in the email still works. Try again in a moment`, true);
    } finally {
      setBusy("");
    }
  };
  const setSub = (pid, sid, patch) => setL((cur) => ({ payments: cur.payments.map((p) => (p.id === pid ? { ...p, subs: (p.subs || []).map((s) => (s.id === sid ? { ...s, ...patch } : s)) } : p)) }));
  const addSub = (pid) => setL((cur) => ({ payments: cur.payments.map((p) => (p.id === pid ? { ...p, subs: [...(p.subs || []), { id: uid(), party: "", amount: 0 }] } : p)) }));
  const delSub = (pid, sid) => setL((cur) => ({ payments: cur.payments.map((p) => (p.id === pid ? { ...p, subs: (p.subs || []).filter((s) => s.id !== sid) } : p)) }));

  // ---------- sending ----------
  const record = (r, extra) => ({ id: uid(), key: r.key, kind: r.kind, party: r.party, payment: r.payment, about: r.about, amount: r.amount, through: r.through || "", ...(r.pk ? { pk: r.pk } : {}), ...(num(r.had) > 0 ? { had: r.had } : {}), ...extra });
  // v153: a request taken back at the signing service. true when it was signed before that: then it's filed. Throws when
  // the service can't be reached: nothing here says cancelled until the link has stopped working
  const withdraw = async (w) => {
    if (!esign || !w || !w.token) return false;
    const it = await lwWithdraw(C, w.token);
    if (it) await finalize(w, it);
    return !!it;
  };
  const sendOne = async (r) => {
    const p = partyOf(r.party);
    if (!esign || !p.email) return false;
    if (!(num(r.amount) > 0)) {
      say(`Enter the amount before sending ${lwName(p)} a waiver`, true);
      return false;
    }
    setBusy(r.key);
    const old = r.w && r.w.status === "sent" && r.w.token ? r.w : null; // the request that is out
    let step = "";
    try {
      if (old && !r.changed && !r.moved) {
        const to = lwSentTo(mgmt, old, lwName(p)) || p.email;
        await lwApi(C, "remind", { token: old.token });
        addLog(`Lien waiver reminder sent to ${lwName(p)} (${to})`);
        sentOut(`Lien waiver reminder sent to ${lwName(p)}`);
        say(`Reminder sent to ${lwName(p)}, ${to}`);
        return true;
      }
      // v153: the old link stops working first, so there are never two to sign
      if (old) {
        step = "old";
        if (await withdraw(old)) {
          say(`${lwName(p)} signed the earlier one in the meantime: it's filed. Send a new one if it still has to change`, true);
          return false;
        }
        setL((cur) => ({ waivers: cur.waivers.map((x) => (x.id === old.id ? { ...x, status: "void" } : x)) }));
        step = "new";
      }
      const doc = lwDoc(L, r, dctx(r));
      const token = lwToken();
      const short = String(address || "").split(",")[0];
      await lwApi(C, "request", {
        token,
        to: p.email,
        toName: p.name || lwName(p),
        claimant: lwName(p),
        deal: address,
        // v109: the kind and the payment in the subject: two waivers for the same amount can go out together
        subject: `${LW_KINDS[r.kind].short} lien waiver to sign: ${short}, ${lwMoney(r.amount)}${LW_KINDS[r.kind].final || !payNo(r.about) ? "" : ` (payment ${payNo(r.about)})`}`,
        link: lwSignLink(C.url, token),
        kind: r.kind,
        amount: r.amount,
        doc,
        hash: doc.hash,
        from: signer ? signer.name : "",
        notify: (signer && signer.email) || userEmail || "",
      });
      // the party is linked to its card in the team's contacts, when it surely is that one: a new email there reaches here
      const card = p.dirId ? null : lwCardOf(p, cards);
      setL((cur) => ({
        ...(card && lwSameEmail(card.email, p.email) ? { parties: cur.parties.map((x) => (x.id === p.id ? { ...x, dirId: card.id } : x)) } : {}),
        waivers: [...cur.waivers.map((x) => (x.key === r.key && x.status === "sent" ? { ...x, status: "void" } : x)), record(r, { status: "sent", via: "esign", token, to: p.email, sentAt: new Date().toISOString(), hash: doc.hash })],
      }));
      addLog(`Lien waiver sent to ${lwName(p)} (${p.email}): ${LW_KINDS[r.kind].title}, ${lwMoney(r.amount)}`);
      sentOut(`Lien waiver sent to ${lwName(p)}`);
      return true;
    } catch (e) {
      say(
        step === "old"
          ? `Nothing was sent to ${lwName(p)}: the earlier request couldn't be cancelled (${e.message}), and its link still works. Try again in a moment`
          : `Couldn't send to ${lwName(p)}: ${e.message}${step === "new" ? ". The earlier request is cancelled, so send it again" : ""}`,
        true,
      );
      return false;
    } finally {
      setBusy("");
    }
  };
  const sendMissing = async (list) => {
    let n = 0;
    for (const r of list) if (await sendOne(r)) n++;
    if (n) say(`${n} waiver${n === 1 ? "" : "s"} sent for signature`);
  };
  const copyLink = async (w) => {
    const link = lwSignLink(C.url, w.token);
    try {
      await navigator.clipboard.writeText(link);
      say("Signing link copied");
    } catch (e) {
      window.prompt("The signing link:", link);
    }
  };
  const markVoid = (id) => setL((cur) => ({ waivers: cur.waivers.map((x) => (x.id === id ? { ...x, status: "void" } : x)) }));
  // v153: a request that's out: cancelled here once the signing service has cancelled it (it used to say so either way)
  const cancelW = async (r) => {
    const w = r.w,
      who = lwName(partyOf(r.party));
    if (!w) return;
    setBusy(r.key);
    try {
      if (await withdraw(w)) return say(`Too late to cancel: ${who} had already signed it. It's filed`, true);
      markVoid(w.id);
      addLog(`Lien waiver request cancelled: ${who}, ${LW_KINDS[w.kind].title}, ${lwMoney(w.amount)}`);
      if (esign && w.token) sentOut(`Lien waiver cancelled at the signing service: ${who}`);
      say(esign || !w.token ? "Request cancelled: its link no longer works" : "Request cancelled here. The signing service isn't connected, so its link may still work", !(esign || !w.token));
    } catch (e) {
      say(`Couldn't cancel the request to ${who} (${e.message}). The link in the email still works: try again in a moment`, true);
    } finally {
      setBusy("");
    }
  };
  // a signed one is voided only after a question (AskWindow below)
  const voidSigned = (r) => {
    setAsk(null);
    markVoid(r.w.id);
    addLog(`Signed lien waiver voided: ${lwName(partyOf(r.party))}, ${LW_KINDS[r.w.kind].title}, ${lwMoney(r.w.amount)}`);
    say("Voided. The signed copy stays in Drive");
  };

  // ---------- coming back signed ----------
  const pending = lwWaiting(mgmt);
  const pendKey = pending.map((w) => w.token).join(",");
  const finalize = async (w, it) => {
    if (lwFiling.has(w.token)) return false;
    lwFiling.add(w.token);
    try {
      const x = await lwFileSigned({ mg: mgmt, L, w, it, address, upload });
      setMgmt((mm) => lwPatchW(mm, w.id, x.patch));
      addLog(x.text);
      sentOut(`Signed lien waiver from ${x.who} filed`);
      return true;
    } finally {
      lwFiling.delete(w.token);
    }
  };
  const poll = async (loud) => {
    if (!esign || !pending.length) return;
    try {
      const res = await lwApi(C, "status", { tokens: pending.map((w) => w.token) });
      let n = 0;
      for (const it of res.items || []) {
        const w = pending.find((x) => x.token === it.token);
        if (!w || it.status !== "signed") continue;
        try {
          if (await finalize(w, it)) n++;
        } catch (e) {
          say(`Couldn't file the signed waiver from ${lwName(partyOf(w.party))}: ${e.message}`, true);
        }
      }
      if (n) say(`${n} signed waiver${n === 1 ? "" : "s"} filed in Drive`);
      else if (loud) say("Nothing new signed yet");
    } catch (e) {
      if (loud) say(`Couldn't reach the signing service: ${e.message}`, true);
    }
  };
  useEffect(() => {
    poll(false);
    // v153: only while the page is in front (a tab left open asked every minute, day and night)
    const id = setInterval(() => !document.hidden && poll(false), 60000);
    return () => clearInterval(id);
  }, [pendKey, esign]);

  // ---------- on paper ----------
  const pickUpload = (r) => {
    uploadFor.current = r;
    if (fileRef.current) fileRef.current.click();
  };
  const onUpload = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    const r = uploadFor.current;
    if (!f || !r) return;
    setBusy(r.key);
    try {
      const file = await upload(f);
      // the emailed request is withdrawn; when the service can't be reached it stays "sent", and the message says so
      const out = r.w && r.w.status === "sent" && esign && r.w.token ? r.w : null;
      let still = "";
      if (out) await lwWithdraw(C, out.token).catch((er) => (still = er.message || "no answer"));
      setL((cur) => ({
        waivers: [...cur.waivers.map((x) => (x.key === r.key && x.status !== "void" && !(still && x.id === out.id) ? { ...x, status: "void" } : x)), record(r, { status: "complete", via: "paper", signedAt: new Date().toISOString(), file })],
      }));
      addLog(`Signed lien waiver uploaded for ${lwName(partyOf(r.party))}: ${LW_KINDS[r.kind].title}, ${lwMoney(r.amount)}`);
      if (out && !still) sentOut(`Lien waiver request withdrawn at the signing service: ${lwName(partyOf(r.party))}`);
      say(still ? `Signed copy saved. The emailed request couldn't be withdrawn (${still}), so its link still works` : "Signed copy saved", !!still);
    } catch (er) {
      say("Couldn't upload: " + er.message, true);
    } finally {
      setBusy("");
    }
  };
  const download = async (r, doc) => {
    const p = partyOf(r.party);
    try {
      const pdf = lwPdfBuild(await lwLoadPdf(), doc || lwDoc(L, r, dctx(r)), { claimant: null, claimantCompany: lwName(p), ref: "" });
      pdf.save(lwFileName(address, p, r.kind, r.amount).replace(/\.pdf$/, " (to sign).pdf"));
    } catch (e) {
      say("Couldn't make the PDF: " + e.message, true);
    }
  };

  // ---------- marking a payment paid ----------
  // the Expenses line of a contractor payment: "Contractor: payment 2 — what it covers"
  const ledgerLabel = (p) => {
    const note = String(p.note || "").trim();
    const who = lwPayee(L, p);
    const k = pkOf(p);
    return `${who ? lwName(who) : "Contractor"}: ${k && manyPk ? `${k.name} ` : ""}payment ${payNo(p.id)}${p.final ? " (final)" : ""}${note ? ` — ${note}` : ""}`;
  };
  // the contractor's unconditional waiver on a progress payment, asked for once it's paid
  const upKey = (p) => {
    const who = lwPayee(L, p);
    return who ? `up|${who.id}|${p.id}` : "";
  };
  const upOpen = (p) => !!lwPayee(L, p) && !p.final && !(L.waivers || []).some((w) => w.key === upKey(p) && w.status !== "void");
  // v109: the contractor's conditional waiver on the next progress payment, not sent yet: it can go out with the
  // unconditional one on the payment just made (it only takes effect once that next payment is made). Not the final
  // payment's: its amount usually moves with the punch list, and it needs the subs' final waivers too.
  const nextCond = (p) => {
    if (!esign || p.final) return null;
    const pays = chainPays(p);
    const nx = pays[pays.indexOf(p) + 1];
    if (!nx || nx.paidOn || nx.final) return null;
    const r = V.find((x) => x.kind === "cp" && x.payment === nx.id && x.about === nx.id);
    if (!r || !sendable(r)) return null;
    return { r, n: payNo(nx.id), who: partyOf(r.party) };
  };
  // v153: the final unconditional waivers, from the contractor and everyone it paid: they go out as the final payment is
  // marked paid, as the unconditional one does on every other payment
  const finalsOf = (p) => (p.final ? V.filter((r) => r.kind === "uf" && r.payment === p.id && !r.ok) : []);
  // v153: what to look at before paying this contractor (its insurance, and work marked done that the videos show going on)
  const payWarns = (p) => {
    const who = lwPayee(L, p);
    const out = [];
    const ins = who && directory && directory.contacts ? ctInsurance(lwCardOf(who, cards), t0) : null;
    if (ins && ins.st !== "ok")
      out.push({ k: "ins", bad: ins.st === "expired" || ins.st === "none", text: `${lwName(who)}: ${ins.text}`, act: onOpenContact ? [ins.st === "none" ? "Add the certificate" : "Open the contact", () => onOpenContact(lwContactOf(who))] : null });
    const vid = vcBeforePaying(mgmt, p.pk);
    if (vid) out.push({ k: "vid", bad: true, text: `Marked done, but ${vid.day ? `the video of ${fmtDateShort(vid.day)}` : "the newest video"} shows work still going on: ${vid.names}`, act: onGo ? ["Progress check", () => onGo("progress")] : null });
    return out;
  };
  // v153: the package a payment is for, while it isn't marked signed: paying it means it was
  const pkUnsigned = (p) => {
    const k = pkOf(p);
    return k && ["open", "optional"].includes(pkStatus(k)) ? k : null;
  };
  const signPk = (k) => {
    setMgmt((mm) => pkSetStatus(mm, k.id, "signed"));
    addLog(`${k.name}: marked signed with the contractor`);
  };
  // led: what happens in Expenses: { mode: "add" } a new line, "own" its line is there already (paid before, then marked
  // unpaid): it takes the date and the amount, "link" the line id was this payment all along, "none"
  const markPaid = async (p, date, led, why, sendUp, sendNext, sendFin, signIt) => {
    const n = payNo(p.id);
    const note = String(p.note || "").trim();
    const finals = sendFin ? finalsOf(p).filter(sendable) : [];
    const kSign = signIt ? pkUnsigned(p) : null;
    if (kSign) signPk(kSign);
    setL((cur) => ({ payments: cur.payments.map((x) => (x.id === p.id ? { ...x, paidOn: date, ...(why ? { override: why } : {}) } : x)) }));
    // v115: the contractor gets what's left after what was paid directly to suppliers for it
    const net = lwNet(p);
    if (led.mode === "add") setActuals((prev) => [...prev, { id: Date.now(), cat: "Rehab / Construction", label: ledgerLabel(p), amount: net, date, files: [], lwPay: p.id }]);
    else if (led.mode === "own" || led.mode === "link")
      setActuals((prev) => prev.map((a) => (a.id === led.id ? { ...a, lwPay: p.id, unpaid: undefined, ...(led.mode === "own" ? { amount: net, date } : {}) } : a)));
    addLog(`Contractor payment ${n} paid ${fmtDate(date)}: ${fmt2(net)}${p.direct ? ` (${fmt2(num(p.amount))} less ${fmt2(p.direct)} paid directly to suppliers)` : ""}${note ? ` (${note})` : ""}${why ? `, without ${why}` : ""}`);
    const who = lwPayee(L, p);
    const nx = sendNext ? nextCond(p) : null;
    const sent = [];
    if (
      sendUp &&
      upOpen(p) &&
      (await sendOne({ key: upKey(p), kind: "up", party: who.id, amount: net, through: p.through || date, payment: p.id, about: p.id, when: "paid", w: null, changed: false, ...(p.pk ? { pk: p.pk } : {}), ...(p.dl ? { gross: num(p.amount), dl: p.dl } : {}) }))
    )
      sent.push(`the unconditional waiver on payment ${n}`);
    if (nx && (await sendOne(nx.r))) sent.push(`the conditional waiver on payment ${nx.n}`);
    if (sent.length) say(`Sent to ${lwName(nx ? nx.who : who)} for signature: ${sent.join(" and ")}`);
    const fin = [];
    for (const r of finals) if (await sendOne(r)) fin.push(lwName(partyOf(r.party)));
    if (fin.length) say(`Final waiver${fin.length === 1 ? "" : "s"} sent for signature: ${fin.join(", ")}`);
  };
  // v115: paid straight to a supplier for the contractor: an expense in the ledger, credited to payment p
  const addDirect = (p) => {
    const f = direct;
    if (!f) return;
    let party = f.party ? partyOf(f.party) : null;
    if (!party) {
      const hit = lwPartyForPayee(L, { company: f.name.trim(), email: f.email.trim() });
      party = hit.add || partyOf(hit.id);
      if (hit.add) setL((cur) => ({ parties: [...cur.parties, hit.add] }));
      else if (f.email.trim() && !party.email) setParty(party.id, { email: f.email.trim() });
    }
    const amount = Math.round(num(f.amount) * 100) / 100;
    const gcName = lwName(lwPayee(L, p));
    const label = f.label.trim();
    setActuals((prev) => [
      ...prev,
      {
        id: Date.now(),
        cat: "Rehab / Construction",
        label: `${lwName(party)}${label ? `: ${label}` : ""} (paid directly for ${gcName})`,
        amount,
        date: f.date || t0,
        files: [],
        payee: { company: party.company || "", name: party.name || "", email: party.email || f.email.trim() || "", phone: party.phone || "" },
        onBehalf: { pay: p.id, party: party.id, for: label },
      },
    ]);
    addLog(`Paid ${fmt2(amount)} directly to ${lwName(party)}${label ? ` (${label})` : ""} for ${gcName}, credited to payment ${payNo(p.id)}`);
    say(`Added to Expenses. ${gcName} gets ${fmt2(Math.max(0, lwNet(p) - amount))} in payment ${payNo(p.id)}`);
    setDirect(null);
  };
  // not paid after all: an unconditional waiver still waiting for a signature is withdrawn
  // v150: its line in Expenses is asked about first (it used to stay, and the money still counted as spent)
  const [unpay, setUnpay] = useState(null); // the payment being asked about (its id)
  const markUnpaid = (p) => (lwEntryOf(actuals, p.id) ? setUnpay(p.id) : doUnpaid(p, false));
  const doUnpaid = async (p, dropLine) => {
    const n = payNo(p.id);
    const { up: w } = lwPayInfo(mgmt, p.id) || {};
    setUnpay(null);
    setMgmt((mm) => lwUnpaid(mm, p.id));
    if (dropLine) setActuals((prev) => prev.filter((a) => a.lwPay !== p.id));
    addLog(`Contractor payment ${n} marked unpaid${dropLine ? ", and its line taken off Expenses" : ""}`);
    if (!w || !w.token) return;
    if (!esign) return markVoid(w.id);
    try {
      if (await withdraw(w)) return say(`Payment ${n} is unpaid again, but its unconditional waiver was already signed: it's filed`, true);
      markVoid(w.id);
      addLog(`The unconditional waiver request on payment ${n} was withdrawn`);
      sentOut(`Lien waiver request withdrawn at the signing service (payment ${n})`);
    } catch (e) {
      say(`Payment ${n} is unpaid again, but its unconditional waiver request couldn't be withdrawn (${e.message}): its link still works. Use Cancel request on it in a moment`, true);
    }
  };
  // what a payment covers; once it's paid, its Expenses line follows (unless someone retitled that line by hand)
  const setNote = (p, v) => {
    const note = v.trim();
    if (note === String(p.note || "").trim()) return;
    if (p.paidOn) {
      const was = ledgerLabel(p);
      const now = ledgerLabel({ ...p, note });
      setActuals((prev) => prev.map((a) => ((a.lwPay === p.id || (!a.lwPay && a.date === p.paidOn && Math.round(num(a.amount)) === Math.round(num(p.amount)))) && a.label === was ? { ...a, label: now, lwPay: p.id } : a)));
    }
    setPay(p.id, { note });
  };

  // ---------- rendering ----------
  if (!started)
    return (
      <div className="lw">
        <div className="lw-head">
          <span className="dp-ico t-green page-ico">
            <Icon name="shield" size={20} stroke={2} />
          </span>
          <div className="page-head-t">
            <h2>Lien waivers</h2>
            <p>Before each payment to the contractor, collect a waiver for the money you are about to pay and for the payment before it, from the contractor and from every sub and supplier it paid. No payment without the paperwork.</p>
          </div>
        </div>
        <section className="dcard lw-start">
          <b>Not set up for this project yet.</b>
          <span>
            You'll list the contractor, its subs and suppliers, and the payment schedule. Deal Breaker works out which waivers each payment needs{esign ? ", sends them for e-signature" : ""} and keeps the signed copies in Drive.
          </span>
          <button style={btnPrimary()} onClick={start}>
            Set up lien waivers
          </button>
        </section>
      </div>
    );

  const statusOf = (r) => {
    const w = r.w;
    if (r.covered) return <span className="lw-st done">Covered by its final waiver</span>;
    if (r.st === "none") return <span className="lw-st none">Not requested</span>;
    if (r.st === "sent")
      return <span className={"lw-st sent" + (r.changed || r.moved ? " bad" : "")}>{r.changed ? `Sent ${lwWas(r)}` : `Sent ${fmtDateShort(String(w.sentAt).slice(0, 10))}${r.moved ? ` to the old address, ${r.moved}` : ""}`}</span>;
    return <span className={"lw-st done" + (r.changed ? " bad" : "")}>{r.changed ? `Signed ${lwWas(r)}` : `Signed ${fmtDateShort(String(w.signedAt).slice(0, 10))}${w.via === "paper" ? " (uploaded)" : ""}`}</span>;
  };
  const wRow = (r) => {
    const p = partyOf(r.party);
    const w = r.w;
    const what = r.sup
      ? `paid directly ${r.sup.date ? fmtDateShort(r.sup.date) : ""}${r.sup.label ? ` · ${r.sup.label}` : ""}`
      : r.kind === "uf"
        ? "the whole project"
        : r.kind === "cf"
          ? "final payment"
          : r.about === r.payment
            ? "this payment"
            : `payment ${payNo(r.about)}`;
    const signed = r.st === "signed" || r.st === "complete";
    const canSend = esign && num(r.amount) > 0 && !r.covered && (r.st === "none" || r.st === "sent" || r.changed);
    return (
      <div key={r.key} className={"lw-w" + (r.ok ? " ok" : "") + (busy === r.key ? " busy" : "")} data-key={r.key}>
        <span className={"lw-kind k-" + r.kind}>{LW_KINDS[r.kind].short}</span>
        <span className="lw-w-who">
          <b>
            {onOpenContact ? (
              <button className="ct-name" onClick={() => onOpenContact(lwContactOf(p))} title={`Open ${lwName(p)}`}>
                {lwName(p)}
              </button>
            ) : (
              lwName(p)
            )}
          </b>
          <em>
            {what}
            {r.settled ? " · nothing more to get from the final payment" : num(r.had) > 0 ? ` · ${lwMoney(r.had)} paid before it` : ""}
            {!LW_KINDS[r.kind].final && r.through && !r.sup ? ` · through ${fmtDateShort(r.through)}` : ""}
            {!p.email && esign && !r.ok ? " · no email" : ""}
            {!(num(r.amount) > 0) && !r.ok ? " · no amount yet" : ""}
          </em>
        </span>
        <span className="lw-w-amt">{lwMoney(r.amount)}</span>
        {statusOf(r)}
        <span className="lw-w-acts">
          {w && signed && w.file && w.file.driveFileId && (
            <a className="lw-a" href={`https://drive.google.com/file/d/${w.file.driveFileId}/view`} target="_blank" rel="noopener noreferrer">
              Open
            </a>
          )}
          {canSend && (
            <button className="lw-a strong" disabled={!p.email || !!busy} title={sendTip(r)} onClick={() => sendOne(r)}>
              {sendLabel(r)}
            </button>
          )}
          {r.st === "sent" && !r.changed && !r.moved && w.token && (
            <button className="lw-a" onClick={() => copyLink(w)}>
              Copy link
            </button>
          )}
          <button className="lw-a" onClick={() => setPreview(r)}>
            View
          </button>
          {(!r.ok || r.changed) && (
            <button className="lw-a" onClick={() => pickUpload(r)} title="Upload a copy signed on paper or elsewhere">
              Upload signed
            </button>
          )}
          {/* v153: a request that's out is cancelled; a signed waiver is voided, after a question (one click did it) */}
          {w && !signed && (
            <button className="lw-a dim" disabled={!!busy} onClick={() => cancelW(r)} title="The link in the email stops working. It's kept on record as void">
              Cancel request
            </button>
          )}
          {w && signed && (
            <button className="lw-a dim" onClick={() => setAsk({ k: "void", r })} title="Ask for this waiver again: the signed one is kept on record as void">
              Void this waiver
            </button>
          )}
        </span>
      </div>
    );
  };
  const sendLabel = (r) => (r.st === "none" ? "Send" : r.changed || r.moved ? "Send again" : "Remind");
  const sendTip = (r) => {
    const em = partyOf(r.party).email;
    return !em
      ? "Add this party's email first"
      : r.moved
        ? `It went to ${r.moved}. A new request goes to ${em}, and the old link stops working`
        : r.st === "sent" && !r.changed
          ? `Email a reminder to ${lwSentTo(mgmt, r.w, lwName(partyOf(r.party))) || em}`
          : `Email ${em} a link to sign`;
  };
  const contactsToAdd = (mgmt.contacts || []).filter((c) => (c.name || c.company) && !parties.some((p) => lwSameEmail(p.email, c.email) || (p.company && p.company === c.company)));
  // ---------- v110: one row per payment; each waiver once, on the payment it covers ----------
  // the waivers about a payment: conditional ones on it (before paying it), unconditional ones on it (after)
  const kindsOf = (p) => {
    const seen = new Set();
    const uniq = (list) => list.filter((r) => (seen.has(r.key) ? false : (seen.add(r.key), true)));
    return {
      c: uniq(V.filter((r) => r.about === p.id && LW_KINDS[r.kind].cond)),
      u: uniq(V.filter((r) => (r.kind === "up" && r.about === p.id) || (r.kind === "uf" && r.payment === p.id))),
    };
  };
  const dShort = (iso) => fmtDateShort(String(iso || "").slice(0, 10));
  const chipOf = (r) => {
    if (r.covered) return <span className="lw-chip ok" title="Its signed final waiver covers this payment too">Covered by the final one</span>;
    if (r.moved && !r.changed) return <span className="lw-chip bad" title={`It went to ${r.moved}, not to ${partyOf(r.party).email}`}>Sent to the old address</span>;
    if (r.changed) return <span className="lw-chip bad" title={lwWas(r)}>Changed: send again</span>;
    if (r.st === "none") return <span className="lw-chip none">Not requested</span>;
    if (r.st === "sent") return <span className="lw-chip sent">Waiting since {dShort(r.w.sentAt)}</span>;
    return <span className="lw-chip ok">Signed {dShort(r.w.signedAt)}</span>;
  };
  const stText = (r) => (r.covered ? "covered by its final waiver" : r.changed ? "changed, to send again" : r.moved ? "sent to the old address" : r.st === "none" ? "not requested" : r.st === "sent" ? `waiting since ${dShort(r.w.sentAt)}` : `signed ${dShort(r.w.signedAt)}`);
  const stCls = (r) => (r.covered ? "done" : r.changed || r.moved ? "bad" : r.st === "none" ? "none" : r.st === "sent" ? "sent" : "done");
  const chipsOf = (list) => {
    if (list.length === 1) return chipOf(list[0]);
    const ok = list.filter((r) => r.ok).length;
    const cls = ok === list.length ? "ok" : list.some((r) => !r.ok && (r.changed || r.moved)) ? "bad" : list.some((r) => r.st === "sent") ? "sent" : "none";
    return (
      <span className={"lw-chip " + cls} title={list.map((r) => `${lwName(partyOf(r.party))}: ${stText(r)}`).join("\n")}>
        {ok} of {list.length} signed
      </span>
    );
  };
  const subsChoices = parties.filter((p) => p.role !== "contractor");
  const contractors = parties.filter((x) => x.role === "contractor");
  // the payment to get ready now: its chain's next unpaid one, due within two weeks (or with no date), or its chain
  // under way (a payment of it paid already). A package that starts later waits its turn.
  const isDue = (p) => {
    if (p.paidOn) return false;
    const pays = chainPays(p);
    return pays.find((x) => !x.paidOn) === p && (!p.planned || p.planned <= addDaysISO(t0, 14) || pays.some((x) => x.paidOn));
  };
  const th = L.threshold == null || L.threshold === "" ? LW_THRESHOLD : num(L.threshold);

  const payRow = (p) => {
    const n = payNo(p.id);
    const { before, miss } = lwPayNeeds(V, p);
    const toSend = miss.filter(sendable);
    const { c, u } = kindsOf(p);
    const isNext = isDue(p);
    // an unconditional waiver is signed once the money arrives: before that, only one already sent shows
    // (v153: except a sub's final one when it has nothing more to get: it's asked for before the final payment)
    const uShown = p.paidOn ? u : u.filter((r) => r.st !== "none" || r.changed || r.settled);
    const prevNeeds = before.filter((r) => r.about !== p.id && !r.sup && !r.settled);
    // v115: the waivers of suppliers paid directly for the contractor, credited to this payment
    const sups = V.filter((r) => r.sup && r.payment === p.id);
    const open = openPays.has(p.id);
    const late = !p.paidOn && !!p.planned && p.planned < t0;
    const finOpen = p.final && p.paidOn ? u.filter(sendable) : [];
    const subsHere = (p.subs || []).some((s) => s.party && num(s.amount) >= th && num(s.amount) > 0);
    const cCell = !c.length ? (
      <span className="lw-cell-m">—</span>
    ) : !p.paidOn && !isNext && c.every((r) => r.st === "none" && !r.changed) ? (
      <span className="lw-cell-m">Not yet</span>
    ) : (
      chipsOf(c)
    );
    const uAll = [...uShown, ...sups];
    const uCell = uAll.length ? chipsOf(uAll) : <span className="lw-cell-m">{p.paidOn ? "—" : "After paying"}</span>;
    const status = p.paidOn ? (
      <span className="lw-pill ok">
        Paid
        {p.override ? " · without all waivers" : ""}
      </span>
    ) : before.length && !miss.length ? (
      <span className="lw-pill ok">Ready to pay</span>
    ) : isNext && before.length ? (
      <span className="lw-pill warn">
        {miss.length} of {before.length} missing
      </span>
    ) : null;
    return (
      <div key={p.id} className={"lw-pay" + (p.paidOn ? " paid" : "") + (isNext ? " next" : "") + (open ? " open" : "")} data-pay={p.id}>
        <button type="button" className="lw-pay-sum" onClick={() => togglePay(p.id)} aria-expanded={open} title={open ? "Hide the details" : "Edit it, see its waivers and who the contractor paid from it"}>
          <span className={"lw-ps-n" + (p.paidOn ? " paid" : isNext ? " next" : "")} aria-label={`Payment ${n}${p.final ? " (final)" : ""}`}>
            {n}
          </span>
          <span className={"lw-ps-d" + (late ? " late" : "")} title={p.paidOn ? `Paid ${fmtDate(p.paidOn)}` : p.planned ? `Planned for ${fmtDate(p.planned)}${late ? ": past due" : ""}` : "No date yet"}>
            {p.paidOn ? dShort(p.paidOn) : p.planned ? dShort(p.planned) : "No date"}
          </span>
          <span className="lw-ps-c" title={p.note || ""}>
            {p.final && <span className="lw-fin">Final</span>}
            {p.note || (p.final ? "" : "—")}
          </span>
          <span className="lw-ps-a" title={p.dl ? `${fmt2(num(p.amount))} less ${fmt2(p.direct)} paid directly to ${p.dl.map((d) => d.who || "a supplier").join(", ")}` : undefined}>
            {num(p.amount) > 0 ? lwMoney(lwNet(p)) : "—"}
            {p.dl && <em className="lw-ps-g">of {fmt(num(p.amount))}</em>}
          </span>
          <span className="lw-ps-k k1" data-l="Conditional">
            {cCell}
          </span>
          <span className="lw-ps-k k2" data-l="Unconditional">
            {uCell}
          </span>
          <span className="lw-pay-st">{status}</span>
          <Icon name="down" size={15} />
        </button>
        <div className="lw-pay-d">
          <div className="lw-pay-h">
            <label className="lw-f inline">
              <span>Amount</span>
              <FinNum value={num(p.amount)} onCommit={(v) => setPay(p.id, { amount: Math.max(0, v) })} prefix="$" label="Payment amount" />
            </label>
            <label className="lw-f inline lw-tip" data-tip={LW_DATE_TIPS.planned}>
              <span>Planned</span>
              <select
                className={"lw-when" + (p.wk > 0 ? " wk" : p.ms && !p.msGone ? " on" : "")}
                value={p.wk > 0 ? "wk" : p.ms && !p.msGone ? p.ms : ""}
                onChange={(e) => (e.target.value === "wk" ? toWeeks(p) : tieMs(p, e.target.value))}
                aria-label="Planned for"
              >
                <option value="">On a date</option>
                <option value="wk">Weeks after start</option>
                {msList.map((m) => (
                  <option key={m.id} value={m.id}>
                    When “{m.label}” is done
                  </option>
                ))}
              </select>
              {p.wk > 0 ? (
                <React.Fragment>
                  <input type="number" className="lw-wk" min={1} max={104} value={p.wk} onFocus={() => (wkBase.current = null)} onBlur={() => (wkBase.current = null)} onChange={(e) => e.target.value !== "" && moveWeeks(p, e.target.value)} aria-label="Weeks after the start" />
                  <span className="lw-when-d" aria-label="Planned date" title={`${p.wk} week${p.wk === 1 ? "" : "s"} after the start`}>
                    {fmtDate(p.planned)}
                  </span>
                  {p.printed && p.printed !== p.planned && (
                    <span className="lw-printed" title="The date printed in the contractor's document. It moves with the start, as the planned date does.">
                      doc: {fmtDateShort(p.printed)}
                    </span>
                  )}
                </React.Fragment>
              ) : p.ms && !p.msGone ? (
                <span className={"lw-when-d" + (p.planned ? "" : " none")} aria-label="Planned date" title={p.msDone ? "The day the milestone was marked done" : "The milestone's finish on the Schedule tab"}>
                  {p.planned ? fmtDate(p.planned) : "Set up the Schedule"}
                </span>
              ) : (
                <input type="date" value={p.planned || ""} onChange={(e) => setPay(p.id, { planned: e.target.value, ...(p.ms ? { ms: "" } : {}) })} aria-label="Planned date" />
              )}
            </label>
            <label className="lw-f inline lw-tip" data-tip={LW_DATE_TIPS.through}>
              <span>Work through</span>
              <input type="date" value={p.through || ""} onChange={(e) => setPay(p.id, { through: e.target.value })} aria-label="Work through" />
            </label>
            <label className="lw-check">
              <input type="checkbox" checked={!!p.final} onChange={(e) => setPay(p.id, { final: e.target.checked })} aria-label="Final payment" /> Final
            </label>
            <button className="lw-x lw-del" onClick={() => delPay(p.id)} title="Delete this payment" aria-label="Delete payment">
              <Icon name="trash" size={14} />
            </button>
          </div>
          {movedNote(p)}
          {p.msGone && <p className="lw-hint lw-ms-gone">The rehab milestone this payment was tied to was removed, so its planned date no longer follows the Schedule. Pick a date or another milestone.</p>}
          <label className="lw-f inline lw-pay-note">
            <span>What it covers</span>
            <FinText value={p.note || ""} onCommit={(v) => setNote(p, v)} placeholder="e.g. Demo, framing and rough plumbing" aria-label="What this payment covers" />
          </label>
          {c.length + uShown.length > 0 && (
            <div className="lw-ws">
              <div className="lw-sub-h">{p.final ? "Final waivers" : "Waivers on this payment"}</div>
              {[...c, ...uShown].map(wRow)}
            </div>
          )}
          {!p.paidOn && p.final && uShown.some((r) => r.settled) && (
            <p className="lw-hint lw-settled">
              {uShown
                .filter((r) => r.settled)
                .map((r) => lwName(partyOf(r.party)))
                .join(", ")}
              : not listed below as paid from this payment, so the waiver says they were paid in full. If one is still owed money, add it under “The contractor paid from it”.
            </p>
          )}
          {!p.paidOn && gc && (
            <p className="lw-hint">
              {p.final
                ? "Once it's paid: final unconditional waivers from the contractor and from every sub and supplier it paid."
                : `Once it's paid: the contractor's unconditional waiver on it${subsHere ? ", and from the subs and suppliers paid from it" : ""}.`}
            </p>
          )}
          {!p.paidOn && prevNeeds.length > 0 && (
            <p className="lw-hint lw-prev">
              Also needed before paying it:{" "}
              {prevNeeds.map((r, i) => (
                <React.Fragment key={r.key}>
                  {i ? "; " : ""}
                  {lwName(partyOf(r.party))}'s unconditional waiver on payment {payNo(r.about)}, <span className={"lw-st " + stCls(r)}>{stText(r)}</span>
                </React.Fragment>
              ))}
              .
            </p>
          )}
          {(p.dl || (direct && direct.pay === p.id) || !p.paidOn) && gc && (
            <div className="lw-direct">
              {(p.dl || (direct && direct.pay === p.id)) && <div className="lw-sub-h">Paid directly for the contractor</div>}
              {(p.dl || []).map((d) => (
                <div key={d.id} className="lw-dl" data-direct={d.id}>
                  <span className="lw-dl-w">
                    <b>{d.who || "A supplier"}</b>
                    {d.label ? ` · ${d.label}` : ""}
                    {d.date ? <em> · {d.paid ? "paid" : "to pay"} {fmtDateShort(d.date)}</em> : null}
                  </span>
                  <span className="lw-dl-a">
                    {d.over ? "+" : "−"}
                    {fmt2(d.part)}
                    {Math.abs(d.part - d.amount) > 0.004 && <em> of {fmt2(d.amount)}</em>}
                  </span>
                </div>
              ))}
              {p.dl && (
                <p className="lw-hint lw-dl-sum">
                  The contractor gets <b>{fmt2(lwNet(p))}</b> of the {fmt2(num(p.amount))}
                  {p.dl.some((d) => d.over) ? ": what's paid directly is more than this payment" : ""}. Its waivers on this payment list what was paid for it.
                  {p.dl.some((d) => !d.party) ? " Choose who was paid (Paid to) on the expense, to ask for their lien waiver." : ""}
                </p>
              )}
              {sups.map(wRow)}
              {direct && direct.pay === p.id ? (
                <div className="lw-dl-add">
                  <label className="lw-f inline">
                    <span>Paid to</span>
                    <select value={direct.party} onChange={(e) => setDirect({ ...direct, party: e.target.value })} aria-label="Paid directly to">
                      <option value="">New supplier…</option>
                      {subsChoices.map((x) => (
                        <option key={x.id} value={x.id}>
                          {lwName(x)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!direct.party && (
                    <React.Fragment>
                      <label className="lw-f inline">
                        <span>Company</span>
                        <input value={direct.name} onChange={(e) => setDirect({ ...direct, name: e.target.value })} placeholder="e.g. Clear View Windows" aria-label="Supplier name" />
                      </label>
                      <label className="lw-f inline">
                        <span>Email</span>
                        <input type="email" value={direct.email} onChange={(e) => setDirect({ ...direct, email: e.target.value })} placeholder="for its lien waiver" aria-label="Supplier email" />
                      </label>
                    </React.Fragment>
                  )}
                  <label className="lw-f inline">
                    <span>Amount</span>
                    <input type="number" step="0.01" min="0" value={direct.amount} onChange={(e) => setDirect({ ...direct, amount: e.target.value })} aria-label="Amount paid directly" />
                  </label>
                  <label className="lw-f inline">
                    <span>Paid on</span>
                    <input type="date" value={direct.date} onChange={(e) => setDirect({ ...direct, date: e.target.value })} aria-label="Paid directly on" />
                  </label>
                  <label className="lw-f inline lw-dl-for">
                    <span>For</span>
                    <input value={direct.label} onChange={(e) => setDirect({ ...direct, label: e.target.value })} placeholder="e.g. Windows, order 16004" aria-label="What it paid for" />
                  </label>
                  <div className="lw-dl-btns">
                    <button style={btnGhost()} onClick={() => setDirect(null)}>
                      Cancel
                    </button>
                    <button style={btnPrimary()} disabled={!(num(direct.amount) > 0) || !(direct.party || direct.name.trim())} onClick={() => addDirect(p)}>
                      Add
                    </button>
                  </div>
                </div>
              ) : (
                !p.paidOn && (
                  <button className="link-btn lw-addsub" onClick={() => setDirect({ pay: p.id, party: "", name: "", email: "", amount: "", date: t0, label: "" })}>
                    <Icon name="plus" size={12} /> Paid directly to a supplier for the contractor
                  </button>
                )
              )}
            </div>
          )}
          {subsChoices.length > 0 && (
            <div className="lw-subs">
              <div className="lw-sub-h">The contractor paid from it</div>
              {(p.subs || []).map((s) => (
                <div key={s.id} className="lw-subrow">
                  <select value={s.party || ""} onChange={(e) => setSub(p.id, s.id, { party: e.target.value })} aria-label="Paid to">
                    <option value="">Who…</option>
                    {subsChoices.map((x) => (
                      <option key={x.id} value={x.id}>
                        {lwName(x)}
                        {x.trade ? ` (${x.trade})` : ""}
                      </option>
                    ))}
                  </select>
                  <FinNum value={num(s.amount)} onCommit={(v) => setSub(p.id, s.id, { amount: Math.max(0, v) })} prefix="$" label="Amount paid to them" />
                  {s.party && num(s.amount) > 0 && num(s.amount) < num(L.threshold) && <em className="lw-hint">under {fmt(num(L.threshold))}: no waiver needed</em>}
                  <button className="lw-x" onClick={() => delSub(p.id, s.id)} aria-label="Remove">
                    <Icon name="x" size={13} />
                  </button>
                </div>
              ))}
              <button className="link-btn lw-addsub" onClick={() => addSub(p.id)}>
                <Icon name="plus" size={12} /> Sub or supplier paid from payment {n}
              </button>
            </div>
          )}
          <div className="lw-pay-f">
            {!p.paidOn && toSend.length > 0 && (
              <button style={btnGhost()} disabled={!!busy} onClick={() => sendMissing(toSend)}>
                Send the {toSend.length} missing for signature
              </button>
            )}
            {finOpen.length > 0 && (
              <button style={btnGhost()} disabled={!!busy} onClick={() => sendMissing(finOpen)}>
                Send the final waivers for signature
              </button>
            )}
            {p.paidOn ? (
              <button className="link-btn" onClick={() => markUnpaid(p)}>
                Mark unpaid
              </button>
            ) : (
              <button style={miss.length ? btnGhost() : btnPrimary()} disabled={!(num(p.amount) > 0)} onClick={() => setPaying(p.id)}>
                Mark paid…
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };
  // ---------- v110: what to do now, per chain: the next payment's waivers (or, after it, the ones still out) ----------
  const nowCards = (() => {
    const out = [];
    const chains = {};
    L.payments.forEach((p) => (chains[chainOf(p)] = chains[chainOf(p)] || []).push(p));
    Object.entries(chains).forEach(([ch, pays]) => {
      const k = pkOf(pays[0]);
      const what = manyPk && k ? k.name : "";
      const nx = pays.find((p) => !p.paidOn);
      const listed = new Set();
      if (nx) {
        const { before, miss } = lwPayNeeds(V, nx);
        if (before.length && isDue(nx)) {
          out.push({ type: "pay", p: nx, list: before, miss, what });
          before.forEach((r) => listed.add(r.key));
        }
      }
      // v153: every unconditional waiver still missing on a payment already made, not only the last one's: one skipped
      // with "Pay without them" stays here until it's signed
      const owed = lwOwed(L, V, ch, listed);
      if (owed.length) {
        const of = pays.filter((p) => owed.some((r) => (r.sup ? r.payment : r.about) === p.id));
        out.push({ type: "paid", p: of[of.length - 1], of, list: owed, miss: owed, what });
      }
      const fin = pays.find((p) => p.final && p.paidOn);
      if (fin) {
        const list = V.filter((r) => r.kind === "uf" && r.payment === fin.id);
        if (list.some((r) => !r.ok)) out.push({ type: "final", p: fin, list, miss: list.filter((r) => !r.ok), what });
      }
    });
    return out;
  })();
  const nowItem = (r, cd) => {
    const pt = partyOf(r.party);
    const payee = lwPayee(L, cd.p);
    const K = LW_KINDS[r.kind];
    const canSend = esign && !r.ok && num(r.amount) > 0 && !!pt.email && (r.st === "none" || r.st === "sent" || r.changed);
    const file = r.w && r.st !== "sent" && r.w.file && r.w.file.driveFileId ? r.w.file.driveFileId : "";
    return (
      <div key={r.key} className={"lw-now-w" + (r.ok ? " ok" : "")} data-key={r.key}>
        <span className="lw-now-t">
          {payee && pt.id !== payee.id && <b>{lwName(pt)}: </b>}
          {K.short} · {r.sup ? `paid directly${r.sup.label ? ` (${r.sup.label})` : ""}` : r.kind === "uf" ? "the whole contract" : `payment ${payNo(r.about)}`}
          {!K.final && r.through && !r.sup ? ` · through ${fmtDateShort(r.through)}` : ""}
        </span>
        {chipOf(r)}
        <span className="lw-now-a">
          {canSend ? (
            <button className="lw-a strong" disabled={!!busy} title={sendTip(r)} onClick={() => sendOne(r)}>
              {sendLabel(r)}
            </button>
          ) : r.ok && file ? (
            <a className="lw-a" href={`https://drive.google.com/file/d/${file}/view`} target="_blank" rel="noopener noreferrer">
              Open
            </a>
          ) : r.ok ? null : esign && !pt.email ? (
            <em>no email</em>
          ) : !(num(r.amount) > 0) ? (
            <em>no amount yet</em>
          ) : !esign ? (
            <button className="lw-a" onClick={() => pickUpload(r)}>
              Upload signed
            </button>
          ) : null}
        </span>
      </div>
    );
  };
  const nowCard = (cd) => {
    const p = cd.p;
    const n = payNo(p.id);
    const toSend = cd.miss.filter(sendable);
    const ready = !cd.miss.length;
    const warns = cd.type === "pay" ? payWarns(p) : [];
    const d = cd.type === "pay" && p.planned ? daysBetween(t0, p.planned) : null;
    const day = (iso) => `${new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })} ${fmtDateShort(iso)}`;
    const nos = (cd.of || []).map((x) => payNo(x.id));
    const when =
      cd.type !== "pay" ? `paid ${(cd.of || [p]).map((x) => fmtDateShort(x.paidOn)).join(", ")}` : p.planned ? `${day(p.planned)} (${d === 0 ? "today" : d > 0 ? `in ${d} day${d === 1 ? "" : "s"}` : `${-d} day${d === -1 ? "" : "s"} late`})` : "no date yet";
    const title =
      cd.type === "pay" ? (ready ? `Payment ${n} is ready to pay` : `Before payment ${n}`) : cd.type === "final" ? "After the final payment" : `Still unsigned on payment${nos.length === 1 ? "" : "s"} ${lwNos(nos)}`;
    return (
      <section key={cd.type + p.id} className={"dcard lw-now" + (ready ? " ready" : d != null && d < 0 ? " late" : "")} data-now={p.id}>
        <div className="lw-now-h">
          <div className="lw-now-hl">
            <div className="lw-now-k">
              {ready ? "Ready" : "Do now"}
              {cd.what ? ` · ${cd.what}` : ""}
            </div>
            <div className="lw-now-m">
              <b>{title}</b> · {when}
              {cd.type === "pay" ? ` · ${lwMoney(lwNet(p))}${p.direct ? ` to the contractor (+ ${lwMoney(p.direct)} paid directly)` : ""}` : ""}
              {cd.type === "paid" ? "" : ` · ${cd.list.filter((r) => r.ok).length} of ${cd.list.length} signed`}
            </div>
          </div>
          <div className="lw-now-acts">
            {toSend.length > 0 && (
              <button style={btnGhost()} disabled={!!busy} onClick={() => sendMissing(toSend)}>
                {cd.type === "final" ? "Send the final waivers" : `Send the ${toSend.length === 1 ? "missing one" : `${toSend.length} missing`}`}
              </button>
            )}
            {cd.type === "pay" && (
              <button style={ready ? btnPrimary() : btnGhost()} disabled={!(num(p.amount) > 0)} onClick={() => setPaying(p.id)}>
                Mark paid…
              </button>
            )}
          </div>
        </div>
        <PayWarns list={warns} />
        <div className="lw-now-l">{cd.list.map((r) => nowItem(r, cd))}</div>
      </section>
    );
  };
  const payGroups = (() => {
    // payments in no package (from before v92, or added by hand) first: they're usually the earlier ones
    const loose = L.payments.filter((p) => !p.pk || !pks.some((k) => k.id === p.pk));
    const out = loose.length ? [{ key: "", k: null, pays: loose }] : [];
    pks.forEach((k) => {
      const pays = L.payments.filter((p) => p.pk === k.id);
      if (pays.length || (k.status === "signed" && pkStages(mgmt, k.id).length)) out.push({ key: k.id, k, pays });
    });
    if (!out.length) out.push({ key: "", k: null, pays: [] });
    return out;
  })();
  // v110: several packages: one shown at a time, the one with something to do first
  const tabs = payGroups.length > 1;
  const grpKey = (() => {
    if (!tabs) return null;
    if (grpSel != null && payGroups.some((g) => g.key === grpSel)) return grpSel;
    const now = nowCards.find((cd) => cd.type === "pay") || nowCards[0];
    const g = (now && payGroups.find((x) => x.pays.includes(now.p))) || payGroups.find((x) => x.pays.some((p) => !p.paidOn)) || payGroups[0];
    return g.key;
  })();
  const progOf = (pays) => {
    if (pays.length < 2) return null;
    const tot = pays.reduce((t, p) => t + num(p.amount), 0);
    // v115: what was paid directly to suppliers toward a payment not made yet is paid already
    const ahead = pays.filter((p) => !p.paidOn && p.dl).reduce((t, p) => t + p.dl.filter((d) => d.paid).reduce((u, d) => u + d.part, 0), 0);
    const paid = pays.filter((p) => p.paidOn).reduce((t, p) => t + num(p.amount), 0) + ahead;
    const nx = pays.find((p) => !p.paidOn);
    const base = tot / pays.length / 3 || 1;
    return (
      <div className="lw-prog">
        <div className="lw-prog-bar">
          {pays.map((p) => (
            <span
              key={p.id}
              className={p.paidOn ? "paid" : p === nx ? (lwPayNeeds(V, p).miss.length ? "next" : "ready") : ""}
              style={{ flex: `${Math.max(num(p.amount), base)} 1 0` }}
              title={`Payment ${payNo(p.id)}: ${fmt(num(p.amount))}${p.paidOn ? `, paid ${fmtDateShort(p.paidOn)}` : p.planned ? `, ${fmtDateShort(p.planned)}` : ""}`}
            />
          ))}
        </div>
        <span>
          {fmt(paid)} of {fmt(tot)} paid{ahead ? ` (${fmt(ahead)} of it directly to suppliers)` : ""} · {pays.filter((p) => p.paidOn).length} of {pays.length} payments
        </span>
      </div>
    );
  };
  const groupBlock = (g) => {
    const k = g.k;
    const head = !!k && (manyPk || payGroups.length > 1);
    const payee = g.pays.length ? lwPayee(L, g.pays[g.pays.length - 1]) : k ? lwPartyFor(L, k.who) : null;
    const startsLater = !!k && !!k.after;
    const ps = k && g.pays.some((p) => p.wk > 0) ? lwPkStart(mgmt, k.id, t0) : null;
    const total = g.pays.reduce((t, p) => t + num(p.amount), 0);
    return (
      <div key={g.key || "loose"} className={"lw-grp" + (head || (!k && payGroups.length > 1 && g.pays.length > 0) ? " has-h" : "") + (tabs && g.key !== grpKey ? " lw-hide" : "")} data-pk={g.key} role={tabs ? "tabpanel" : undefined}>
        {head && (
          <div className="lw-grp-h">
            <div className="lw-grp-t">
              <b>{k.name}</b>
              <span className={"pk-st s-" + pkStatus(k)} title={PK_STATUS_TIP[pkStatus(k)]}>
                {PK_STATUS_LABEL[pkStatus(k)]}
              </span>
              <span className="lw-grp-sum">
                {g.pays.length} payment{g.pays.length === 1 ? "" : "s"}, {fmt(total)}
                {num(k.amount) > 0 && Math.abs(total - num(k.amount)) >= 1 ? ` of ${fmt(num(k.amount))}` : ""}
              </span>
            </div>
            <label className="lw-f inline">
              <span>Paid to</span>
              <select value={(payee && payee.id) || ""} onChange={(e) => setPkPayee(k.id, e.target.value)} aria-label={`${k.name}: paid to`} disabled={!contractors.length}>
                {!payee && <option value="">No contractor</option>}
                {contractors.map((x) => (
                  <option key={x.id} value={x.id}>
                    {lwName(x)}
                  </option>
                ))}
              </select>
            </label>
            {ps && (
              <span className="lw-grp-start" title={startsLater ? "Weekly draws count from this package's start. Set it on the package (Expenses & Documents → Rehab budget) once you know it." : "Weekly draws count from the rehab start (or the planned start)."}>
                Weeks count from {fmtDate(ps.iso)}
                {ps.from === "after" ? ` (after ${ps.of})` : ps.from === "set" ? " (set on the package)" : ""}
              </span>
            )}
            <button className="link-btn" onClick={() => addPay(k.id)}>
              <Icon name="plus" size={12} /> Payment
            </button>
          </div>
        )}
        {!k && payGroups.length > 1 && g.pays.length > 0 && (
          <div className="lw-grp-h">
            <div className="lw-grp-t">
              <b>Other payments</b>
              <span className="lw-grp-sum">not in a work package</span>
            </div>
          </div>
        )}
        {k &&
          pkStatus(k) !== "signed" &&
          g.pays.length > 0 &&
          (() => {
            // v153: payments were made on it, so it was agreed: one click marks it signed
            const paidN = g.pays.filter((p) => p.paidOn).length;
            if (!paidN) return head ? <p className="lw-hint">{PK_STATUS_LABEL[pkStatus(k)]}: not signed with the contractor yet. These payments are the bid's schedule.</p> : null;
            return (
              <p className="lw-hint lw-pksign">
                {k.name} is still marked {PK_STATUS_LABEL[pkStatus(k)]}, but {paidN === 1 ? "a payment was" : `${paidN} payments were`} made on it.{" "}
                <button type="button" className="link-btn" onClick={() => signPk(k)}>
                  Mark it signed
                </button>
              </p>
            );
          })()}
        {progOf(g.pays)}
        {g.pays.length > 0 && (
          <div className="lw-rows">
            <div className="lw-th" aria-hidden="true">
              <span>#</span>
              <span>Date</span>
              <span>Covers</span>
              <span>Amount</span>
              <span>Conditional</span>
              <span>Unconditional</span>
              <span />
              <span />
            </div>
            {g.pays.map(payRow)}
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="lw">
      <div className="lw-head">
        <span className="dp-ico t-green page-ico">
          <Icon name="shield" size={20} stroke={2} />
        </span>
        <div className="page-head-t">
          <h2>Lien waivers</h2>
          <p>Before each payment to the contractor: its conditional waiver on that payment, and unconditional ones on the payment before it, from the contractor and every sub and supplier it paid.</p>
        </div>
        <div className="lw-head-r">
          {esign && pending.length > 0 && (
            <button style={btnGhost()} onClick={() => poll(true)}>
              Check for signatures
            </button>
          )}
        </div>
      </div>
      {msg && (
        <div className={"lw-msg" + (msg.bad ? " bad" : "")} role="status">
          {msg.text}
          <button className="link-btn" onClick={() => setMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      {(() => {
        const owner = String(L.owner || "").trim();
        const noEmail = esign ? parties.filter((x) => (x.company || x.name) && !String(x.email || "").trim()) : [];
        const hints = esign ? parties.map((x) => [x, mailHint(x)]).filter(([, h]) => h) : [];
        const warns = [
          ...(owner ? [] : [["owner", "Owner of record missing: the waivers say “the Owner”"]]),
          ...noEmail.filter((x) => !hints.some(([y]) => y.id === x.id)).map((x) => ["mail" + x.id, `${lwName(x)}: no email`]),
          ...(esign && !signer ? [["signer", "Sent by: not set"]] : []),
        ];
        return (
          <section className="dcard lw-sum">
            <div className="lw-sum-l">
              <span>
                <em>Contractor</em>
                {contractors.length ? contractors.map(lwName).join(", ") : "none yet"}
              </span>
              <span>
                <em>Subs and suppliers</em>
                {subsChoices.length}
              </span>
              <span>
                <em>Owner</em>
                {owner || "—"}
              </span>
              <span>
                <em>Waivers from subs paid</em>
                {fmt(th)}+
              </span>
              <span>
                <em>E-signature</em>
                {esign ? "on" : "off: print and upload"}
              </span>
              {signer && (
                <span>
                  <em>Sent by</em>
                  {signer.name}
                </span>
              )}
            </div>
            {warns.length > 0 && (
              <div className="lw-sum-w">
                {warns.map(([k, t]) => (
                  <span key={k} className="lw-chip warn">
                    {t}
                  </span>
                ))}
              </div>
            )}
            <button className="link-btn lw-sum-b" onClick={() => setSetupOpen(!setupOpen)} aria-expanded={setupOpen}>
              <Icon name="settings" size={13} /> {setupOpen ? "Hide setup" : "Edit setup"}
            </button>
            {hints.map(([x, h]) => (
              <p key={x.id} className="lw-mailhint" data-party={x.id}>
                {x.email ? (
                  <React.Fragment>
                    {lwName(x)}: waivers go to <b>{x.email}</b>. Contacts has <b>{h.email}</b>.
                  </React.Fragment>
                ) : (
                  <React.Fragment>
                    {lwName(x)} has no email here. Contacts has <b>{h.email}</b>.
                  </React.Fragment>
                )}{" "}
                <button type="button" className="link-btn" onClick={() => useCardMail(x, h)}>
                  Use the one in Contacts
                </button>
              </p>
            ))}
          </section>
        );
      })()}

      <section className={"dcard lw-setup" + (setupOpen ? "" : " lw-hide")}>
        <label className="lw-f wide">
          <span>Owner of record (LLC)</span>
          <FinText className="lw-in" value={L.owner || ""} onCommit={(v) => setL(() => ({ owner: v.trim() }))} placeholder="The LLC on the deed" aria-label="Owner of record" />
        </label>
        <div className="lw-f">
          <span title="Subs and suppliers paid at least this much from a payment sign a waiver for it">Waivers from subs paid at least</span>
          <FinNum value={num(L.threshold)} onCommit={(v) => setL(() => ({ threshold: Math.max(0, Math.round(v)) }))} prefix="$" label="Threshold" />
        </div>
        <div className="lw-f">
          <span title="Named in the emails asking to sign, and told when a waiver is signed">Sent by</span>
          <span className="lw-signer">
            <b>{signer ? signer.name : "Nobody set"}</b>
            <button className="link-btn" onClick={() => setSignerOpen(true)}>
              {signer ? "Change" : "Set"}
            </button>
          </span>
        </div>
        <div className="lw-f">
          <span>E-signature</span>
          <span className={"lw-esign " + (esign ? "on" : "off")}>{esign ? "On: sent by email" : "Not connected: print and upload"}</span>
          <button className="link-btn" onClick={() => setCfgOpen(true)}>
            Team settings
          </button>
        </div>
      </section>

      <section className={"dcard lw-card" + (setupOpen ? "" : " lw-hide")}>
        <div className="lw-card-h">
          <span className="dp-ico t-teal">
            <Icon name="users" size={18} stroke={2} />
          </span>
          <div className="lw-card-t">
            <h3>Who can file a lien</h3>
            <p>The general contractor, and every sub and supplier it pays on credit. Not needed: purchases paid on the spot, like Home Depot.</p>
          </div>
          <div className="lw-card-acts">
            {contactsToAdd.length > 0 && (
              <select className="lw-sel" value="" onChange={(e) => e.target.value !== "" && addParty(contactsToAdd[Number(e.target.value)])} aria-label="Add from contacts">
                <option value="">Add from contacts…</option>
                {contactsToAdd.map((c, i) => (
                  <option key={i} value={i}>
                    {c.company || c.name} ({c.role})
                  </option>
                ))}
              </select>
            )}
            <button style={btnGhost()} onClick={() => addParty(null)}>
              <Icon name="plus" size={14} /> Add
            </button>
          </div>
        </div>
        {parties.length ? (
          <div className="lw-parties">
            <div className="lw-ph">
              <span>Role</span>
              <span>Company</span>
              <span>Contact</span>
              <span>Email</span>
              <span>Trade</span>
              <span />
              <span />
            </div>
            {parties.map((p) => (
              <div key={p.id} className="lw-pr" data-party={p.id}>
                <select value={p.role} onChange={(e) => setParty(p.id, { role: e.target.value })} aria-label="Role">
                  {LW_ROLES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                <FinText className="lw-in" value={p.company || ""} onCommit={(v) => setParty(p.id, { company: v.trim() })} placeholder="Company" aria-label="Company" />
                <FinText className="lw-in" value={p.name || ""} onCommit={(v) => setParty(p.id, { name: v.trim() })} placeholder="Name" aria-label="Contact name" />
                <FinText className="lw-in" value={p.email || ""} onCommit={(v) => setMail(p, v.trim())} placeholder="Email" aria-label="Email" title={p.dirId && lwCardOf(p, cards) ? "Follows the contact's card in Contacts" : undefined} />
                <FinText className="lw-in" value={p.trade || ""} onCommit={(v) => setParty(p.id, { trade: v.trim() })} placeholder="e.g. Electrical" aria-label="Trade" />
                {onOpenContact && (p.company || p.name) ? (
                  <button className="lw-x lw-ct" title={`Open ${lwName(p)}: documents, waivers and payments on every project`} onClick={() => onOpenContact(lwContactOf(p))} aria-label={`Open ${lwName(p)}`}>
                    <Icon name="users" size={14} />
                  </button>
                ) : (
                  <span />
                )}
                <button className="lw-x" title={used(p.id) ? "Has payments or waivers: can't be removed" : "Remove"} disabled={used(p.id)} onClick={() => delParty(p.id)} aria-label="Remove party">
                  <Icon name="x" size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="lw-empty">Add the general contractor first.</p>
        )}
      </section>

      {nowCards.map(nowCard)}
      {!nowCards.length &&
        gc &&
        (() => {
          const up = L.payments.filter((p) => !p.paidOn).sort((a, b) => String(a.planned || "9999").localeCompare(String(b.planned || "9999")))[0];
          if (!up) return null;
          const k = manyPk ? pkOf(up) : null;
          return (
            <p className="lw-now-calm">
              <Icon name="check" size={14} stroke={2.2} /> Nothing due now. Next: payment {payNo(up.id)}
              {k ? ` (${k.name})` : ""}
              {up.planned ? ` on ${fmtDate(up.planned)}` : ""}.
            </p>
          );
        })()}

      <section className="dcard lw-card lw-pays">
        <div className="lw-card-h">
          <span className="dp-ico t-green">
            <Icon name="dollar" size={18} stroke={2} />
          </span>
          <div className="lw-card-t">
            <h3>Payments to the contractor</h3>
            <p>In order{manyPk ? ", per work package" : ""}. Click a payment to edit it, see its waivers, and list who the contractor paid from it: they waive before the next one.</p>
          </div>
          <div className="lw-card-acts">
            {onReadContract && (
              <button style={btnGhost()} onClick={onReadContract} title="Read the payment schedule from the contractor's SOW, bid or agreement with AI. You review it before anything changes.">
                <Icon name="file" size={14} /> Read SOW / contract
              </button>
            )}
            {!payGroups.some((g) => g.k && (manyPk || payGroups.length > 1)) && (
              <button style={btnGhost()} onClick={() => addPay(payGroups.length === 1 && payGroups[0].k ? payGroups[0].k.id : "")}>
                <Icon name="plus" size={14} /> Payment
              </button>
            )}
          </div>
        </div>
        {!gc && <p className="lw-empty">Add the general contractor above to see which waivers each payment needs.</p>}
        {/* v88: payments tied to the Schedule: what their dates count from */}
        {(() => {
          const sa = rehabStartActs(mgmt, setMgmt, addLog);
          const tied = L.payments.some((p) => ((p.ms && !p.msGone) || p.wk > 0) && !p.paidOn);
          return (
            <React.Fragment>
              <RehabStartFix mgmt={mgmt} onUnstart={sa.unstart} onKeep={sa.keep} />
              {tied && <SchedFrom mgmt={mgmt} onPlan={sa.plan} today={t0} />}
            </React.Fragment>
          );
        })()}
        {tabs && (
          <div className="lw-tabs" role="tablist" aria-label="Work packages">
            {payGroups.map((g) => {
              const paidN = g.pays.filter((p) => p.paidOn).length;
              return (
                <button key={g.key || "loose"} role="tab" aria-selected={g.key === grpKey} className={"lw-tab" + (g.key === grpKey ? " on" : "")} onClick={() => setGrpSel(g.key)}>
                  <b>{g.k ? g.k.name : "Other payments"}</b>
                  <span>{g.pays.length ? `${paidN} of ${g.pays.length} paid` : "no payments yet"}</span>
                </button>
              );
            })}
          </div>
        )}
        {payGroups.map(groupBlock)}
        {!L.payments.length && gc && <p className="lw-empty">Add the payments from the contractor's contract: the amount and the planned date of each.</p>}
      </section>
      <p className="lw-note">The waiver wording is Kappa's own draft: Indiana and Ohio have no required form. Have an attorney or the title company review it before relying on it.</p>
      <input ref={fileRef} type="file" accept="application/pdf,image/*" style={{ display: "none" }} onChange={onUpload} aria-label="Signed waiver file" />

      {preview && <LienPreview r={preview} party={partyOf(preview.party)} draft={lwDoc(L, preview, dctx(preview))} cfg={esign ? C : null} onDownload={(doc) => download(preview, doc)} onClose={() => setPreview(null)} />}
      {paying &&
        (() => {
          const p = L.payments.find((x) => x.id === paying);
          if (!p) return null;
          return (
            <LienPaidWindow
              p={p}
              n={payNo(p.id)}
              miss={lwPayNeeds(V, p).miss}
              partyOf={partyOf}
              actuals={actuals}
              payee={lwPayee(L, p)}
              upTo={esign && upOpen(p) && (lwPayee(L, p) || {}).email ? lwPayee(L, p) : null}
              next={nextCond(p)}
              finals={esign ? finalsOf(p) : []}
              warns={payWarns(p)}
              pk={pkUnsigned(p)}
              onPaid={(date, led, why, sendUp, sendNext, sendFin, signIt) => (markPaid(p, date, led, why, sendUp, sendNext, sendFin, signIt), setPaying(null))}
              onClose={() => setPaying(null)}
            />
          );
        })()}
      {ask &&
        ask.k === "void" &&
        (() => {
          const w = ask.r.w,
            who = partyOf(ask.r.party);
          return (
            <AskWindow kicker={`${lwName(who)} · ${lwMoney(w.amount)}`} title="Void the signed waiver" onClose={() => setAsk(null)} actions={[["Void this waiver", () => voidSigned(ask.r), "danger"]]}>
              <p>
                {LW_KINDS[w.kind].title}, signed {w.signedAt ? fmtDate(String(w.signedAt).slice(0, 10)) : ""}
                {w.signer && w.signer.name ? ` by ${w.signer.name}` : ""}.
              </p>
              <p>Deal Breaker stops counting on it and asks for this waiver again. What was signed stays on record as void, and the PDF stays in Drive: this doesn't take back what {lwName(who)} signed.</p>
            </AskWindow>
          );
        })()}
      {ask &&
        ask.k === "del" &&
        (() => {
          const p = L.payments.find((x) => x.id === ask.id);
          if (!p) return null;
          const ws = payWaivers(p.id);
          const out = ws.filter((w) => w.status === "sent"),
            done = ws.filter((w) => w.status !== "sent");
          const e = lwEntryOf(actuals, p.id);
          return (
            <AskWindow kicker={`${lwName(lwPayee(L, p))} · ${lwMoney(p.amount)}`} title={`Delete payment ${payNo(p.id)}`} onClose={() => setAsk(null)} actions={[["Delete the payment", () => delPayNow(p.id), "danger"]]}>
              {out.length > 0 && (
                <p>
                  {out.length === 1 ? "A waiver request for it is" : `${out.length} waiver requests for it are`} waiting for a signature: {out.map((w) => lwName(partyOf(w.party))).join(", ")}. {out.length === 1 ? "Its link stops" : "Their links stop"} working.
                </p>
              )}
              {done.length > 0 && (
                <p>
                  {done.length === 1 ? "The waiver" : `The ${done.length} waivers`} already signed for it {done.length === 1 ? "stays" : "stay"} in Drive.
                </p>
              )}
              {e && (
                <React.Fragment>
                  <p>Its line stays in Expenses, and goes on counting as money spent:</p>
                  <LwEntryLine a={e} />
                </React.Fragment>
              )}
            </AskWindow>
          );
        })()}
      {unpay &&
        (() => {
          const p = L.payments.find((x) => x.id === unpay);
          const e = p && lwEntryOf(actuals, p.id);
          if (!e) return null;
          const nf = (e.files || []).length;
          return (
            <AskWindow
              kicker={`${lwName(lwPayee(L, p))} · payment ${payNo(p.id)}`}
              title={`Mark payment ${payNo(p.id)} unpaid`}
              onClose={() => setUnpay(null)}
              actions={[
                ["Keep the line", () => doUnpaid(p, false)],
                ["Take it off Expenses too", () => doUnpaid(p, true), "main"],
              ]}
            >
              <p>Expenses has this payment's line, and it counts as money spent:</p>
              <LwEntryLine a={e} />
              {nf > 0 && <p className="lw-hint">Its {nf === 1 ? "file stays" : `${nf} files stay`} in Drive. Undo brings the line back.</p>}
            </AskWindow>
          );
        })()}
      {signerOpen && (
        <LienSignerWindow
          cur={signer}
          team={C.signer || null}
          userEmail={userEmail}
          onSave={(s, asTeam) => {
            setL(() => ({ signer: s }));
            if (asTeam) onSaveCfg({ ...C, signer: s });
            addLog(`Lien waivers sent by: ${s ? s.name : "nobody"}`);
            setSignerOpen(false);
          }}
          onClose={() => setSignerOpen(false)}
        />
      )}
      {cfgOpen && (
        <LienCfgWindow
          cfg={C}
          onSave={(c) => {
            onSaveCfg(c);
            setCfgOpen(false);
          }}
          onClose={() => setCfgOpen(false)}
        />
      )}
    </div>
  );
}

// v153: what to look at before a payment: a line for each, with where to go
function PayWarns({ list }) {
  if (!list || !list.length) return null;
  return (
    <div className="lw-pwarn" role="note">
      {list.map((x) => (
        <div key={x.k} className={x.bad ? "bad" : ""} data-warn={x.k}>
          <Icon name="alert" size={15} stroke={2} />
          <span>{x.text}</span>
          {x.act && (
            <button type="button" className="link-btn" onClick={x.act[1]}>
              {x.act[0]}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
// v153: View shows the document itself: a signed one is the PDF that was signed; one that went out, the text it went out
// with (from the signing service); one not sent yet, what will be sent. It used to be written again from today's numbers,
// so after a change a signed waiver showed an owner or an amount nobody had signed.
function LienPreview({ r, party, draft, cfg, onDownload, onClose }) {
  const w = r.w && r.w.status !== "void" ? r.w : null;
  const file = w && w.status !== "sent" && w.file && w.file.driveFileId ? w.file : null;
  const out = !!w && w.status === "sent" && !!w.token && !!cfg;
  const [show, setShow] = useState(file ? "file" : out ? "sent" : "now");
  const [sent, setSent] = useState(null); // { doc } or { err }
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!out) return;
    let on = true;
    setSent(null);
    lwSentDoc(cfg, w.token)
      .then((d) => on && setSent({ doc: d }))
      .catch((e) => on && setSent({ err: e.message || "no answer" }));
    return () => (on = false);
  }, [again]);
  const doc = show === "sent" ? (sent && sent.doc) || null : draft;
  const day = w ? fmtDateShort(String((file ? w.signedAt : w.sentAt) || "").slice(0, 10)) : "";
  const same = show === "sent" && doc && doc.hash === draft.hash;
  return (
    <Modal kicker={`${lwName(party)} · ${lwMoney(w && show !== "now" ? w.amount : r.amount)}`} title="Lien waiver" width={file ? 760 : 680} onClose={onClose}>
      {(file || out) && !same && (r.changed || (sent && sent.doc)) && (
        <div className="seg lw-seg" role="group" aria-label="Which document">
          <button className={show !== "now" ? "on" : ""} aria-pressed={show !== "now"} onClick={() => setShow(file ? "file" : "sent")}>
            {file ? `As signed ${day}` : `As sent ${day}`}
          </button>
          <button className={show === "now" ? "on" : ""} aria-pressed={show === "now"} onClick={() => setShow("now")}>
            With today's details
          </button>
        </div>
      )}
      {show === "now" && w && <p className="lw-hint lw-now-note">This is how it would go out today. It isn't what was {file ? "signed" : w.status === "sent" ? "sent" : "signed"}.</p>}
      {show === "file" && (
        <div className="lw-pdf">
          <DriveDocView f={file} />
        </div>
      )}
      {show === "sent" && !doc && (
        <div className="lw-doc lw-doc-wait">
          {sent && sent.err ? (
            <React.Fragment>
              <p>Couldn't load the document that was sent ({sent.err}).</p>
              <button className="link-btn" onClick={() => setAgain(again + 1)}>
                Try again
              </button>{" "}
              <button className="link-btn" onClick={() => setShow("now")}>
                See how it would go out today
              </button>
            </React.Fragment>
          ) : (
            <p>Loading the document that was sent…</p>
          )}
        </div>
      )}
      {show !== "file" && doc && (
      <div className="lw-doc" data-hash={doc.hash}>
        {window._KAPPA_LOGO && <img className="lw-doc-logo" src={window._KAPPA_LOGO} alt="Kappa Real Estate Investments" />}
        <h4>{doc.title}</h4>
        <p className="lw-doc-n">{doc.notice}</p>
        <dl>
          {doc.fields.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </React.Fragment>
          ))}
        </dl>
        {doc.paras.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <div className="lw-doc-sig">
          <span>Claimant: {lwName(party)}</span>
          <span>By ______________________ Name ______________ Title ______________ Date ________</span>
        </div>
      </div>
      )}
      <div className="lw-win-f">
        {show !== "file" && doc && (
          <button style={btnGhost()} onClick={() => onDownload(doc)}>
            <Icon name="download" size={14} /> PDF to sign on paper
          </button>
        )}
        <button style={btnPrimary()} onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

// one expense in a line: what it was for, its date and its amount
function LwEntryLine({ a }) {
  return (
    <div className="lw-eline">
      <span>
        <b>{a.label || "No description"}</b>
        <em>{[a.date ? fmtDate(a.date) : "No date", a.cat].filter(Boolean).join(" · ")}</em>
      </span>
      <strong>{fmt2(num(a.amount))}</strong>
    </div>
  );
}
function LienPaidWindow({ p, n, miss, partyOf, payee, actuals, upTo, next, finals, warns, pk, onPaid, onClose }) {
  const [date, setDate] = useState(p.planned && p.planned <= todayISO() ? p.planned : todayISO());
  // v115: what the contractor itself gets (less what was paid directly to suppliers for it)
  const net = lwNet(p);
  // v150: each payment is its own expense, also when last week's was for the same amount. Only a line that isn't tied to
  // any payment may be this one, logged by hand: it's shown, with the choice, and never left out quietly.
  const own = lwEntryOf(actuals, p.id);
  const like = own ? null : lwLikeEntry(actuals, net, date);
  const [toLedger, setToLedger] = useState(true);
  const [isLike, setIsLike] = useState(null); // { id, yes }: what was chosen, for that line (another date may show another line)
  const same = !!like && (isLike && isLike.id === like.id ? isLike.yes : lwEntryIs(like, payee));
  const led = own ? { mode: "own", id: own.id } : same ? { mode: "link", id: like.id } : { mode: like || toLedger ? "add" : "none" };
  const [sendUp, setSendUp] = useState(!!upTo);
  const [sendNext, setSendNext] = useState(!!next);
  // v153: on the final payment, the final unconditional waivers; and the package marked signed, when it still isn't
  const finTo = (finals || []).filter((r) => partyOf(r.party).email && num(r.amount) > 0 && (r.st === "none" || r.changed || r.moved));
  const finNo = (finals || []).filter((r) => !partyOf(r.party).email);
  const [sendFin, setSendFin] = useState(finTo.length > 0);
  const [signIt, setSignIt] = useState(!!pk);
  const [anyway, setAnyway] = useState(false);
  const ok = !miss.length || anyway;
  return (
    <Modal kicker={p.dl ? `${fmt2(net)} to the contractor` : lwMoney(p.amount)} title={`Mark payment ${n} paid`} width={520} onClose={onClose}>
      <div className="lw-pw">
      <PayWarns list={warns} />
      {p.dl && (
        <p className="lw-hint lw-dl-pay">
          {fmt2(num(p.amount))} less {fmt2(p.direct)} paid directly to {p.dl.map((d) => d.who || "a supplier").join(", ")}: the contractor gets <b>{fmt2(net)}</b>.
        </p>
      )}
      {miss.length > 0 && (
        <div className="lw-warn" role="alert">
          <b>
            {miss.length} waiver{miss.length === 1 ? " isn't" : "s aren't"} signed yet:
          </b>
          <ul>
            {miss.map((r) => (
              <li key={r.key}>
                {lwName(partyOf(r.party))}: {LW_KINDS[r.kind].short.toLowerCase()}, {lwMoney(r.amount)}
                {r.changed ? ` (${lwWhatChanged(r)})` : ""}
              </li>
            ))}
          </ul>
          <label className="lw-check">
            <input type="checkbox" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} /> Pay without them: I accept the lien risk
          </label>
          {anyway && miss.some((r) => r.kind === "up") && <p className="lw-hint">The unconditional {miss.filter((r) => r.kind === "up").length === 1 ? "one stays" : "ones stay"} on the list until signed.</p>}
        </div>
      )}
      {p.note ? <p className="lw-hint">For: {p.note}</p> : null}
      <label className="lw-f lw-tip" data-tip={LW_DATE_TIPS.paidOn}>
        <span>Paid on</span>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Paid on" />
      </label>
      {own ? (
        <div className="lw-like">
          <b>Its line is already in Expenses. It takes this date and amount:</b>
          <LwEntryLine a={{ ...own, date, amount: net }} />
        </div>
      ) : like ? (
        <div className="lw-like" role="radiogroup" aria-label="Is this expense the payment?">
          <b>Expenses already has a line for the same amount. Is it this payment?</b>
          <LwEntryLine a={like} />
          <label className="lw-check">
            <input type="radio" name="lw-like" checked={same} onChange={() => setIsLike({ id: like.id, yes: true })} /> Yes: nothing is added, and the line is tied to this payment
          </label>
          <label className="lw-check">
            <input type="radio" name="lw-like" checked={!same} onChange={() => setIsLike({ id: like.id, yes: false })} /> No, it's something else: add this payment to Expenses too, {fmt2(net)}
          </label>
        </div>
      ) : (
        <label className="lw-check">
          <input type="checkbox" checked={toLedger} onChange={(e) => setToLedger(e.target.checked)} /> Add it to Expenses (Rehab / Construction){p.dl ? `: ${fmt2(net)}` : ""}
        </label>
      )}
      {upTo && (
        <>
          <label className="lw-check">
            <input type="checkbox" checked={sendUp} onChange={(e) => setSendUp(e.target.checked)} /> Email {lwName(upTo)} the unconditional waiver on this payment now
          </label>
          <p className="lw-hint">The contractor signs it once the money arrives. The next payment needs it too.</p>
        </>
      )}
      {finTo.length > 0 && (
        <>
          <label className="lw-check">
            <input type="checkbox" checked={sendFin} onChange={(e) => setSendFin(e.target.checked)} /> Email the final unconditional waiver{finTo.length === 1 ? "" : "s"} now: {finTo.map((r) => `${lwName(partyOf(r.party))} (${lwMoney(r.amount)})`).join(", ")}
          </label>
          <p className="lw-hint">Each says it was paid in full for its work on this contract. They sign once the money arrives.</p>
        </>
      )}
      {finNo.length > 0 && <p className="lw-hint">No email for {finNo.map((r) => lwName(partyOf(r.party))).join(", ")}: print the final waiver from the list, or add the email first.</p>}
      {next && (
        <>
          <label className="lw-check">
            <input type="checkbox" checked={sendNext} onChange={(e) => setSendNext(e.target.checked)} /> {upTo ? "With it, the" : `Email ${lwName(next.who)} the`} conditional waiver for payment {next.n}: {lwMoney(next.r.amount)}
            {next.r.through ? `, work through ${fmtDateShort(next.r.through)}` : ""}
          </label>
          <p className="lw-hint">It takes effect only once payment {next.n} is made, so it's safe to sign now{upTo ? ", in the same sitting as the unconditional one" : ""}. Payment {next.n} needs it.</p>
        </>
      )}
      {pk && (
        <label className="lw-check">
          <input type="checkbox" checked={signIt} onChange={(e) => setSignIt(e.target.checked)} /> Mark “{pk.name}” as signed with the contractor (it's still {PK_STATUS_LABEL[pkStatus(pk)]})
        </label>
      )}
      <div className="lw-win-f">
        <button style={btnGhost()} onClick={onClose}>
          Cancel
        </button>
        <button style={btnPrimary()} disabled={!ok} onClick={() => onPaid(date, led, miss.length ? `${miss.length} waiver${miss.length === 1 ? "" : "s"}` : "", !!upTo && sendUp, !!next && sendNext, finTo.length > 0 && sendFin, !!pk && signIt)}>
          Mark paid
        </button>
      </div>
      </div>
    </Modal>
  );
}

function LienSignerWindow({ cur, team, userEmail, onSave, onClose }) {
  const [s, setS] = useState({ name: "", title: "", email: "", ...(cur || team || {}) });
  const [asTeam, setAsTeam] = useState(!team);
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  return (
    <Modal kicker="Lien waivers" title="Who the waivers are sent by" width={500} onClose={onClose}>
      <p className="lw-hint">Their name is in the emails asking to sign, replies go to their email, and they're emailed when a waiver is signed.</p>
      <label className="lw-f">
        <span>Name</span>
        <input value={s.name} onChange={set("name")} aria-label="Signer name" autoFocus />
      </label>
      <label className="lw-f">
        <span>Email</span>
        <input value={s.email} onChange={set("email")} placeholder={userEmail || ""} aria-label="Signer email" />
      </label>
      <label className="lw-check">
        <input type="checkbox" checked={asTeam} onChange={(e) => setAsTeam(e.target.checked)} /> Make this the team's default for new projects
      </label>
      <div className="lw-win-f">
        {team && team.name && (!cur || cur.name !== team.name) && (
          <button className="link-btn" onClick={() => onSave({ ...team }, false)}>
            Use the team default ({team.name})
          </button>
        )}
        <button style={btnGhost()} onClick={onClose}>
          Cancel
        </button>
        <button style={btnPrimary()} disabled={!s.name.trim()} onClick={() => onSave({ name: s.name.trim(), email: s.email.trim() }, asTeam)}>
          Save
        </button>
      </div>
    </Modal>
  );
}

function LienCfgWindow({ cfg, onSave, onClose }) {
  const [c, setC] = useState({ url: "", key: "", owner: "", threshold: LW_THRESHOLD, ...cfg });
  const set = (k) => (e) => setC({ ...c, [k]: e.target.value });
  return (
    <Modal kicker="Lien waivers" title="Team settings" width={560} onClose={onClose}>
      <p className="lw-hint">Shared with everyone on the Kappa team through the team settings file in the deals folder.</p>
      <label className="lw-f">
        <span>Default owner of record (LLC)</span>
        <input value={c.owner || ""} onChange={set("owner")} aria-label="Default owner" />
      </label>
      <div className="lw-f2">
        <label className="lw-f">
          <span>Waivers from subs paid at least ($)</span>
          <input inputMode="numeric" value={c.threshold} onChange={set("threshold")} aria-label="Default threshold" />
        </label>
      </div>
      <div className="lw-cfg-svc">
        <b>E-signature service (n8n)</b>
        <span>The workflow that emails the signing links and keeps the signatures. Until it's set, waivers are printed, signed on paper and uploaded.</span>
        <label className="lw-f">
          <span>Webhook URL</span>
          <input value={c.url || ""} onChange={set("url")} placeholder={`https://${LW_SIGN_HOST}/webhook/kappa-lien-waivers`} aria-label="Webhook URL" />
        </label>
        {String(c.url || "").trim() && !String(c.url).trim().startsWith(`https://${LW_SIGN_HOST}/webhook`) && <p className="lw-hint bad">The signing page opens documents only from {LW_SIGN_HOST}. Links sent through another address won't open.</p>}
        <label className="lw-f">
          <span>Access key</span>
          <span className="lw-keyrow">
            <input value={c.key || ""} onChange={set("key")} aria-label="Access key" />
            <button className="link-btn" onClick={() => setC({ ...c, key: lwToken() })}>
              New key
            </button>
          </span>
        </label>
      </div>
      <div className="lw-win-f">
        <button style={btnGhost()} onClick={onClose}>
          Cancel
        </button>
        <button
          style={btnPrimary()}
          onClick={() => onSave({ ...c, url: String(c.url || "").trim(), key: String(c.key || "").trim(), owner: String(c.owner || "").trim(), threshold: Math.max(0, Math.round(num(c.threshold))) })}
        >
          Save for the team
        </button>
      </div>
    </Modal>
  );
}
