// ---------- Contacts: the team's directory (v78) ----------
// One list for the whole team, kept as a JSON file in the deals folder next to the deal files (and left out of
// the deal list). Each deal still keeps its own copy of the people on it (mgmt.contacts); a copy linked to the
// directory (dirId) takes the directory's details when the deal is open (v150: not on a sold or dead deal).
const CONTACTS_FILE = "Deal Breaker contacts.json";
const DIR_CACHE_KEY = "kappa_contacts_dir_v1";
const readDirCache = () => {
  try {
    const o = JSON.parse(localStorage.getItem(DIR_CACHE_KEY) || "null");
    return o && Array.isArray(o.contacts) ? o : null;
  } catch (e) {
    return null;
  }
};
const writeDirCache = (d) => {
  try {
    localStorage.setItem(DIR_CACHE_KEY, JSON.stringify(d));
  } catch (e) {}
};
const ctNorm = (s) =>
  String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const ctDigits = (s) => String(s || "").replace(/\D/g, "");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// The same contact: an email in common when both have one (v102: the main or the secondary email); else the same
// phone; else the same name and company, where a contact with only one of the two ("Blue Door Remodels LLC")
// matches a person at that company.
const ctEmails = (c) => [c.email, c.email2].map(ctNorm).filter(Boolean);
// v157: a US number with or without its 1; a name and a company with the parts around "&", "+", a comma or "and" in any
// order ("Rosa & Grace" is "Grace & Rosa"), and a company with or without LLC or Inc.
const ctPhoneKey = (s) => {
  const d = ctDigits(s);
  return d.length === 11 && d[0] === "1" ? d.slice(1) : d;
};
const ctKeyMemo = new Map();
const ctNameKey = (s, co) => {
  const id = (co ? "c:" : "n:") + (s || "");
  if (ctKeyMemo.has(id)) return ctKeyMemo.get(id);
  const k =
    ctNorm(s)
      .split(/\s*[&+,]\s*|\s+and\s+/)
      .map((x) => (co ? ctCo(x) : x.replace(/[.'’]/g, "").trim()))
      .filter(Boolean)
      .sort()
      .join(" & ") || ctNorm(s);
  if (ctKeyMemo.size > 4000) ctKeyMemo.clear();
  ctKeyMemo.set(id, k);
  return k;
};
// v157: cards that were merged: the one kept has the other's id (was) and its name, company, phone and email (aka), so a
// deal that has the other one, linked or not, finds this one
const ctIdIs = (card, id) => !!(card && id) && (card.id === id || (Array.isArray(card.was) && card.was.includes(id)));
const ctCard = (dir, id) => (id && (dir || []).find((x) => ctIdIs(x, id))) || null;
const ctAll = (c) => (c && Array.isArray(c.aka) && c.aka.length ? [c, ...c.aka.filter(Boolean)] : [c]);
const ctMatch = (a, b) => !!a && !!b && ctAll(a).some((x) => ctAll(b).some((y) => ctMatchOne(x, y)));
const ctMatchOne = (a, b) => {
  const ea = ctEmails(a),
    eb = ctEmails(b);
  if (ea.length && eb.length) return ea.some((e) => eb.includes(e));
  const pa = ctPhoneKey(a.phone),
    pb = ctPhoneKey(b.phone);
  if (pa.length >= 7 && pb.length >= 7 && pa === pb) return true;
  const na = ctNameKey(a.name),
    nb = ctNameKey(b.name),
    ca = ctNameKey(a.company, true),
    cb = ctNameKey(b.company, true);
  if (!(na || ca) || !(nb || cb)) return false;
  if (na === nb && ca === cb) return true;
  // one of them with a name or a company only: the same as the other's name or company
  const oneA = !(na && ca),
    oneB = !(nb && cb);
  if (oneA === oneB) return false;
  const [o, f] = oneA ? [a, b] : [b, a];
  const one = o.name || o.company;
  return ctNameKey(one, true) === ctNameKey(f.company, true) || ctNameKey(one) === ctNameKey(f.name);
};
// v157: why a new contact looks like a card the team already has, "" when it doesn't: more is said than ctMatch would
// (two people at one office share a phone), since it's only a question
const ctLooksLike = (a, b) => {
  let why = "";
  ctAll(a).forEach((x) =>
    ctAll(b).forEach((y) => {
      if (why) return;
      const e = ctEmails(x).find((v) => ctEmails(y).includes(v));
      if (e) return void (why = `the same email, ${e}`);
      const p = ctPhoneKey(x.phone);
      if (p.length >= 7 && p === ctPhoneKey(y.phone)) return void (why = `the same phone, ${x.phone}`);
      const n = ctNameKey(x.name);
      if (n && n === ctNameKey(y.name)) return void (why = "the same name");
      const alone = !x.name || !y.name; // two people at one company aren't one contact
      const co = (z) => ctNameKey(z.company || z.name, true);
      if (alone && co(x) && (co(x) === co(y) || (!y.name && co(x) === ctNameKey(y.name, true)))) why = "the same company";
    }),
  );
  return why;
};
// the card a contact looks like: the one with the strongest reason
const CT_WHY = ["the same email", "the same phone", "the same name", "the same company"];
const ctTwin = (c, dir, own) =>
  (dir || [])
    .filter((x) => x.id !== own)
    .map((x) => ({ card: x, why: ctLooksLike(c, x) }))
    .filter((x) => x.why)
    .sort((a, b) => CT_WHY.findIndex((w) => a.why.startsWith(w)) - CT_WHY.findIndex((w) => b.why.startsWith(w)))[0] || null;
const ctLabel = (c) => c.name || c.company || c.email || c.phone || "Unnamed";

// ---------- v83: what in a deal belongs to a contact ----------
// Each link names who it's with (who: { name, company, email, phone, dirId }), matched to a contact the same way as
// everywhere else (the directory id, or ctMatch). A who known only by its company (an invoice's vendor, a bid's
// contractor) also matches that company with "LLC", "Inc." and punctuation left out.
const ctWho = (x) => ({ name: (x && x.name) || "", company: (x && x.company) || "", email: (x && x.email) || "", phone: (x && x.phone) || "", dirId: (x && x.dirId) || "" });
const ctCo = (s) =>
  ctNorm(s)
    .replace(/[.,&'’]/g, " ")
    .replace(/\b(llc|l l c|inc|incorporated|co|corp|corporation|ltd|company)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const ctIs = (who, c) => {
  if (!who || !c) return false;
  if (ctIdIs(c, who.dirId)) return true;
  if (ctMatch(who, c)) return true;
  if (who.company && !who.name && !who.email && !who.phone) {
    const k = ctNameKey(who.company, true);
    return !!k && ctAll(c).some((x) => k === ctNameKey(x.company, true) || (!x.company && k === ctNameKey(x.name, true)));
  }
  return false;
};
// everything in one deal that's with someone: lien waivers and payments, agreements and bids read with AI,
// documents tagged with a contact, invoices with a vendor. d: the deal file ({ mgmt, actuals }).
function contactLinksOf(d) {
  const mg = (d && d.mgmt) || {};
  const out = [];
  const day = (s) => String(s || "").slice(0, 10);
  const L = mg.liens;
  if (L) {
    const party = {};
    (L.parties || []).forEach((p) => (party[p.id] = p));
    // v89: planned dates as the Lien waivers tab shows them (tied to a milestone or so many weeks after the start)
    const pays = lwWithDirects(lwResolve(lwOf(mg), mg), d.actuals).payments || [];
    // v92: numbered within each contractor's payments for a package, as on the tab
    const payNo = {},
      seen = {};
    pays.forEach((p) => {
      const c = lwChainOf(L, p);
      payNo[p.id] = seen[c] = (seen[c] || 0) + 1;
    });
    (L.waivers || []).forEach((w) => {
      const p = party[w.party];
      if (!p || w.status === "void") return;
      out.push({ t: "waiver", who: ctWho(p), kind: w.kind || "", amount: num(w.amount), status: w.status || "", date: day(w.signedAt || w.sentAt), file: (w.file && w.file.driveFileId) || "", pay: payNo[w.payment] || payNo[w.about] || 0 });
    });
    // v92: each payment's own contractor (several when the garage went to another one)
    pays.forEach((p) => {
      const gc = lwPayee(L, p);
      // v115: what the contractor itself gets (less what was paid directly to suppliers for it)
      if (gc && num(p.amount) > 0) out.push({ t: "payment", who: ctWho(gc), n: payNo[p.id], amount: lwNet(p), paidOn: p.paidOn || "", planned: p.planned || "", note: p.note || "", final: !!p.final });
    });
    pays.forEach((p) =>
      (p.subs || []).forEach((s) => {
        const sp = party[s.party];
        if (sp && num(s.amount) > 0) out.push({ t: "sub", who: ctWho(sp), n: payNo[p.id], amount: num(s.amount), paidOn: p.paidOn || "" });
      }),
    );
  }
  (mg.analyses || []).forEach((a) => {
    const r = a.result || {};
    if (a.kind === "contract" && (r.contractor || r.email))
      out.push({ t: "agreement", who: ctWho({ name: r.contact_name, company: r.contractor, email: r.email, phone: r.phone }), name: a.fileName || "", file: a.driveFileId || "", date: day(a.date), total: num(r.contract_total), n: (r.payments || []).length });
    if (a.kind === "sow" && r.contractor) out.push({ t: "bid", who: ctWho({ company: r.contractor }), name: a.fileName || "", file: a.driveFileId || "", date: day(a.date), total: num(r.total), n: (r.milestones || []).length });
  });
  (mg.docs || []).forEach((x) => {
    if (x && x.who && (x.who.name || x.who.company || x.who.email)) out.push({ t: "doc", who: ctWho(x.who), name: x.name || "", kind: x.kind || "", file: x.driveFileId || "", url: x.type === "link" ? x.url || "" : "", date: x.date || "" });
  });
  // v107: who was paid, from the ledger: the project manager's fee (to the payee on the entry, else the deal's project
  // manager), any expense with a "Paid to", and invoices by their vendor. A lien waiver payment's entry (lwPay) is
  // already on the contact as that payment.
  const pm = (mg.contacts || []).find((c) => c && ctHas(c, "Project manager") && (c.name || c.company));
  const fileOf = (a) => ((a.files || []).find((x) => x && x.driveFileId) || {}).driveFileId || "";
  const has = (w) => w && (w.name || w.company || w.email);
  let pmPaid = 0;
  ((d && d.actuals) || []).forEach((a) => {
    if (!a) return;
    const base = { label: a.label || "", amount: num(a.amount), date: a.date || "", cat: a.cat || "", unpaid: !!a.unpaid, file: fileOf(a) };
    if (a.tag === "pm_fee") {
      pmPaid += num(a.amount);
      const w = has(a.payee) ? a.payee : pm;
      if (w) out.push({ t: "pmfee", who: ctWho(w), ...base });
      return;
    }
    if (has(a.payee)) return a.lwPay ? null : out.push({ t: "paid", who: ctWho(a.payee), ...base, inv: !!a.vendor });
    if (a.vendor) out.push({ t: "invoice", who: ctWho({ company: a.vendor }), ...base, lw: !!a.lwPay });
  });
  // the project manager's fee on this deal, and what's left of it
  // v157: worked out here, from the deal (it was written into the file just by opening Expenses, also on a deal still being
  // analyzed); a deal not bought has no fee to pay
  const st = d && d.purchase != null ? inferStage(d) : "";
  const fee = !st ? num(mg.pm && mg.pm.fee) : ["contract", "rehab", "market", "sold"].includes(st) ? pmFeeFor(mergeMgmt(mg), st, calcDeal(inputsFromState(d))) : 0;
  if (pm && fee > 0) out.push({ t: "pmplan", who: ctWho(pm), fee, paid: pmPaid });
  // v157: whose money is in the deal, from the Financing card: the outside lender's note and each investor (Kappa's own
  // loan is with no one). What's owed is worked out on the day it's shown, so the terms go along
  const fin = mg.financing || {};
  const L2 = fin.lender;
  if (L2 && L2.kind !== "kappa" && String(L2.name || "").trim() && num(L2.note) > 0) {
    const terms = {};
    ["note", "funded", "rate", "defaultRate", "paidInterest"].forEach((k) => (terms[k] = num(L2[k])));
    ["start", "maturity", "accrual", "dayCount"].forEach((k) => (terms[k] = L2[k] || ""));
    out.push({
      t: "loan", who: ctWho({ company: L2.name }), L: { ...terms, kind: "lender", fees: (L2.fees || []).map((x) => ({ amount: num(x.amount), paid: !!x.paid })) },
      dr: (mg.draws || []).filter((x) => x.received && num(x.amount) > 0).map((x) => ({ id: x.id, received: x.received, amount: num(x.amount), fee: num(x.fee) })), end: (mg.sale && mg.sale.date) || "",
    });
  }
  (Array.isArray(fin.investors) ? fin.investors : []).forEach((x) => {
    if (!x || !(num(x.amount) > 0) || !String(x.name || "").trim() || /^investors?$/i.test(String(x.name).trim())) return;
    out.push({ t: "invest", who: ctWho({ name: x.name }), amount: num(x.amount), date: x.date || "", rate: num(x.rate), basis: x.basis || "flat", back: x.paidBack || "", end: (mg.sale && mg.sale.date) || "" });
  });
  return out;
}
// A contact's own documents (insurance certificate, W-9, …), kept on the team's contacts
const CT_DOC_KINDS = ["Insurance certificate", "W-9", "License", "Agreement", "Bid / quote", "Other"];
const CT_EXPIRING = ["Insurance certificate", "License"];
// how a document with an expiry date stands today: null, or { bad, soon, days, text }
const ctExpiry = (doc, t) => {
  if (!doc || !doc.expires) return null;
  const days = daysBetween(t || todayISO(), doc.expires);
  if (days == null) return null;
  if (days < 0) return { bad: true, days, text: `Expired ${fmtDateShort(doc.expires)}` };
  if (days <= 30) return { soon: true, days, text: days === 0 ? "Expires today" : `Expires in ${days} day${days === 1 ? "" : "s"}` };
  return { days, text: `Valid until ${fmtDateShort(doc.expires)}` };
};
// the worst expiry among a contact's documents, for the list: { bad | soon, text } or null
const ctExpiryAlert = (c, t) => {
  let worst = null;
  ((c && c.docs) || []).forEach((d) => {
    const x = ctExpiry(d, t);
    if (!x || !(x.bad || x.soon)) return;
    if (!worst || x.days < worst.days) worst = { ...x, kind: d.kind };
  });
  return worst ? { ...worst, text: `${worst.kind || "Document"}: ${worst.bad ? "expired" : worst.days === 0 ? "expires today" : `expires in ${worst.days} day${worst.days === 1 ? "" : "s"}`}` } : null;
};
// v153: a contractor's insurance, as its card in the team's contacts has it: { st, text, expires, days }. st: "none" (no
// certificate on file), "expired", "soon" (within 30 days), "nodate" (on file, without its expiry date) or "ok". Of
// several certificates, the one that's good the longest.
const INS_DAYS = 30;
const ctInsurance = (c, t) => {
  const certs = ((c && c.docs) || []).filter((d) => d && d.kind === "Insurance certificate");
  if (!certs.length) return { st: "none", text: "no insurance certificate on file" };
  const best = certs.filter((d) => parseISO(d.expires)).sort((a, b) => (a.expires < b.expires ? 1 : -1))[0];
  if (!best) return { st: "nodate", text: "the insurance certificate on file has no expiry date" };
  const days = daysBetween(t || todayISO(), best.expires);
  const on = { expires: best.expires, days };
  if (days < 0) return { ...on, st: "expired", text: `insurance expired ${fmtDate(best.expires)}, ${-days} day${days === -1 ? "" : "s"} ago` };
  if (days <= INS_DAYS) return { ...on, st: "soon", text: days === 0 ? "insurance expires today" : `insurance expires ${fmtDate(best.expires)}, in ${days} day${days === 1 ? "" : "s"}` };
  return { ...on, st: "ok", text: `insurance valid until ${fmtDate(best.expires)}` };
};
// the key a contact screen is opened with (and kept in the browser history): a team contact by id; anyone else by
// their details, so the screen can be rebuilt from the key alone
const ctKeyOf = (c, dir) => {
  const d = c && (ctCard(dir, c.dirId) || ctCard(dir, c.id) || (dir || []).find((x) => ctMatch(x, c)) || (dir || []).find((x) => ctIs(ctWho(c), x)));
  if (d) return "d:" + d.id;
  return "p:" + JSON.stringify([c.role || "", c.name || "", c.company || "", c.email || "", c.phone || ""]);
};
const ctFromKey = (key, dir) => {
  if (!key) return null;
  if (key.startsWith("d:")) {
    const c = ctCard(dir, key.slice(2));
    return c ? { c, inDir: true } : { gone: true };
  }
  try {
    const [role, name, company, email, phone] = JSON.parse(key.slice(2));
    const c = { role: role || "Other", name, company, email, phone };
    const d = (dir || []).find((x) => ctMatch(x, c)) || (dir || []).find((x) => ctIs(ctWho(c), x)); // added to the team's contacts since
    return d ? { c: d, inDir: true } : { c, inDir: false };
  } catch (e) {
    return null;
  }
};
const ctInitials = (c) =>
  (ctLabel(c)
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("") || "?").toUpperCase();
const CT_FIELDS = ["name", "company", "phone", "email"];
// v150: surely the same card: the same person (or, with no person named on either, the same company), and no other
// company against it. An email or a phone in common isn't enough: two people at one office share a phone, and one man who
// is both the contractor and the agent, in two companies, has one email on both cards.
const ctSame = (a, b) => {
  const na = ctNorm(a.name),
    nb = ctNorm(b.name),
    ca = ctNorm(a.company),
    cb = ctNorm(b.company);
  if (na !== nb) return false;
  return na ? !ca || !cb || ca === cb : !!ca && ca === cb;
};
// A deal's contacts brought up to date from the directory; null when nothing changes.
// The directory wins where it has a value; a blank there keeps what the deal has.
// v150: a contact follows the card it's linked to (dirId). One that isn't linked, or whose card is gone, is linked only
// to a card that is surely the same one (ctMatch and ctSame), when that card has something newer; else it stays as the
// deal has it.
function syncDealContacts(list, dir) {
  if (!Array.isArray(list) || !list.length || !Array.isArray(dir) || !dir.length) return null;
  let changed = false;
  const out = list.map((c) => {
    const d = ctCard(dir, c.dirId) || dir.find((x) => ctAll(x).some((y) => ctMatch(y, c) && ctSame(y, c)));
    if (!d) return c;
    const n = { ...c, dirId: d.id };
    CT_FIELDS.forEach((k) => (n[k] = d[k] || c[k] || ""));
    if (!CT_FIELDS.some((k) => (n[k] || "") !== (c[k] || ""))) return c;
    changed = true;
    return n;
  });
  return changed ? out : null;
}
// what that changed, for the activity log: "Dan Kowalski's phone (was 216-555-0100)"
const CT_FIELD_WORD = { name: "name", company: "company", phone: "phone", email: "email" };
function ctSyncText(before, after) {
  const by = new Map((before || []).map((c) => [c.id, c]));
  const out = [];
  (after || []).forEach((c, i) => {
    const o = by.get(c.id) || (before || [])[i];
    if (!o || o === c) return;
    const f = CT_FIELDS.filter((k) => (o[k] || "") !== (c[k] || ""));
    if (f.length) out.push(`${ctLabel(c)}'s ${f.map((k) => `${CT_FIELD_WORD[k]}${o[k] ? ` (was ${o[k]})` : ""}`).join(", ")}`);
  });
  return out.join("; ");
}
// The role's color, as in the rest of the app
const CT_TONE = {
  Contractor: "amber",
  Subcontractor: "amber",
  Supplier: "orange",
  "Title company": "blue",
  Lender: "orange",
  "Seller's agent": "violet",
  "Listing agent": "violet",
  "Buyer's agent": "violet",
  "Project manager": "teal",
  Inspector: "teal",
  Insurance: "green",
  Investor: "green",
};
const ctTone = (role) => CT_TONE[role] || "gray";
// v106: a contact can have several roles (Mike: buyer's agent, listing agent and contractor). roles[] in order, the
// first the main one (its color); role = roles[0] stays for everything that reads one role. On a deal, a contact's
// roles are the ones they have on that deal.
const ctRoles = (c) => {
  const r = c && Array.isArray(c.roles) ? c.roles.filter(Boolean) : [];
  return r.length ? [...new Set(r)] : [(c && c.role) || "Other"];
};
const ctHas = (c, role) => ctRoles(c).includes(role);
const ctWithRoles = (c, roles) => {
  const r = [...new Set((roles || []).filter(Boolean))];
  const rr = r.length ? r : ["Other"];
  return { ...c, roles: rr, role: rr[0] };
};
// a person on a deal in one more role: added to their row when they're already on it, else a new row
// (card: the team's card they were picked from)
const ctOnDeal = (contacts, person, role, card) => {
  const i = contacts.findIndex((c) => (person.dirId && c.dirId === person.dirId) || ctIdIs(card, c.dirId) || ctMatch(c, card || person));
  if (i < 0) return [...contacts, ctWithRoles({ ...person, id: person.id || uid() }, [role])];
  const c = contacts[i];
  if (ctHas(c, role)) return contacts;
  return contacts.map((x, k) => (k === i ? ctWithRoles({ ...x, dirId: x.dirId || person.dirId }, [...ctRoles(x), role]) : x));
};
// one role off a deal's contact (they leave the deal when it was their only one)
const ctOffDeal = (contacts, id, role) =>
  contacts.flatMap((c) => {
    if (c.id !== id) return [c];
    const r = ctRoles(c).filter((x) => x !== role);
    return r.length ? [ctWithRoles(c, r)] : [];
  });
// v108: a contact in a picker: the name and the company, short enough that the list doesn't run off the card
const ctPick = (x, max = 38) => {
  const t = x && x.name && x.company ? `${x.name} · ${x.company}` : ctLabel(x);
  return t.length > max ? t.slice(0, max - 1).replace(/[\s·,]+$/, "") + "…" : t;
};
// the role badges
const CtRoles = ({ c }) =>
  ctRoles(c).map((r) => (
    <span key={r} className={"ct-role t-" + ctTone(r)}>
      {r}
    </span>
  ));
const CT_BLANK = { role: "Contractor", name: "", company: "", phone: "", email: "", email2: "", website: "", linkedin: "", facebook: "", notes: "" };
const ctEmailOk = (s) => !String(s || "").trim() || /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(s).trim());
// v86: a website and a LinkedIn profile, typed any common way, kept as full links
const ctUrl = (s) => {
  const v = String(s || "").trim();
  if (!v) return "";
  if (/\s/.test(v)) return null;
  const u = /^https?:\/\//i.test(v) ? v : "https://" + v.replace(/^\/+/, "");
  return /^https?:\/\/[^\/\s.]+(\.[^\/\s.]+)*\.[a-z]{2,}(?::\d+)?(\/\S*)?$/i.test(u) ? u : null;
};
const ctLinkedIn = (s) => {
  const v = String(s || "").trim();
  if (!v) return "";
  if (/linkedin\.com\//i.test(v)) return ctUrl(v.replace(/^(https?:\/\/)?(www\.)?/i, "https://www."));
  const h = v.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
  if (/^(in|company)\/[\w\-%.]+$/i.test(h)) return "https://www.linkedin.com/" + h;
  return /^[\w\-%.]+$/.test(h) ? "https://www.linkedin.com/in/" + h : null;
};
// v103: a Facebook profile or page, typed any common way (facebook.com/name, fb.com/name, m.facebook.com/…,
// profile.php?id=…, or the name alone), kept as a full link
const ctFacebook = (s) => {
  const v = String(s || "").trim();
  if (!v) return "";
  if (/(^|\/\/|\.)(facebook\.com|fb\.com|fb\.me)\//i.test(v)) {
    const u = ctUrl(v.replace(/^(https?:\/\/)?((www|m|web|mbasic)\.)?(facebook\.com|fb\.com)\//i, "https://www.facebook.com/"));
    return u && /^https:\/\/(www\.facebook\.com|fb\.me)\/./i.test(u) ? u : null;
  }
  const h = v.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
  return /^[\w.\-]{2,}$/.test(h) ? "https://www.facebook.com/" + h : null;
};
// v103: a contact's photo (uploaded or pasted, e.g. copied from their Facebook profile), kept small in the contact
// itself (a 128 px JPEG): it shows everywhere the contact does, for everyone on the team, with nothing to load
async function ctPhotoOf(file) {
  if (!file || !/^image\//i.test(file.type || "")) throw new Error("That isn't an image.");
  const readUrl = () =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result || ""));
      r.onerror = () => rej(new Error("Couldn't read the image."));
      r.readAsDataURL(file);
    });
  try {
    if (typeof createImageBitmap === "function") {
      const bmp = await createImageBitmap(file);
      const side = Math.min(bmp.width, bmp.height);
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d");
      if (g) {
        // the middle square, a little toward the top (faces sit high in a profile photo)
        g.drawImage(bmp, (bmp.width - side) / 2, Math.max(0, (bmp.height - side) / 3), side, side, 0, 0, 128, 128);
        const out = c.toDataURL("image/jpeg", 0.85);
        if (/^data:image\/jpeg/.test(out)) return out;
      }
    }
  } catch (e) {}
  const url = await readUrl();
  if (url.length > 90000) throw new Error("That image is too big to keep as a photo: try a smaller one.");
  return url;
}
// the round avatar: the photo, else the initials
const CtAv = ({ c, className }) => (
  <span className={"ct-av t-" + ctTone(c.role) + (c.photo ? " has-ph" : "") + (className ? " " + className : "")}>
    {c.photo ? <img src={c.photo} alt="" /> : ctInitials(c)}
  </span>
);
// what a link shows: the site without https://, www. or a trailing slash
const ctHost = (u) => String(u || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
const ctLinks = (c) => (
  <React.Fragment>
    {c.website && (
      <a href={c.website} target="_blank" rel="noopener noreferrer" title={c.website}>
        <Icon name="link" size={13} /> {ctHost(c.website)}
      </a>
    )}
    {c.linkedin && (
      <a href={c.linkedin} target="_blank" rel="noopener noreferrer" title={c.linkedin}>
        <Icon name="users" size={13} /> LinkedIn
      </a>
    )}
    {c.facebook && (
      <a href={c.facebook} target="_blank" rel="noopener noreferrer" title={c.facebook}>
        <Icon name="users" size={13} /> Facebook
      </a>
    )}
  </React.Fragment>
);

// v157: what a form changed on a card, from the card as it was when the form opened, and that change made on the card as
// it is now: a save doesn't put back what someone else changed on it meanwhile. null: nothing was changed
function ctEditOf(was, now) {
  const set = {};
  Object.keys(CT_BLANK).forEach((k) => k !== "role" && String(was[k] || "").trim() !== String(now[k] || "") && (set[k] = now[k] || ""));
  const a = ctRoles(was),
    b = ctRoles(now);
  const e = { set, add: b.filter((r) => !a.includes(r)), drop: a.filter((r) => !b.includes(r)), main: a[0] !== b[0] ? b[0] : "" };
  return Object.keys(set).length || e.add.length || e.drop.length || e.main ? e : null;
}
function ctEdited(x, e) {
  const r = [...ctRoles(x).filter((y) => !e.drop.includes(y)), ...e.add];
  return ctWithRoles({ ...x, ...e.set }, e.main ? [e.main, ...r.filter((y) => y !== e.main)] : r);
}
// one card changed in the latest list; a card that isn't there any more is said, not brought back
const ctPatchIn = (cur, c, fn) => {
  if (!ctCard(cur, c.id)) throw new Error(`${ctLabel(c)} isn't in the team's contacts any more: someone removed the card`);
  return cur.map((x) => (ctIdIs(x, c.id) ? { ...fn(x), updatedAt: new Date().toISOString() } : x));
};
// v157: two cards of one person, or of one company, made into one. pick[field] === "gone": the other card's value where
// both have one. Nothing is lost: roles and documents are joined, another email goes to the secondary one, and a phone or
// an email there's no field for goes to the notes
const CT_MERGE = [["name", "Name"], ["company", "Company"], ["phone", "Phone"], ["email", "Email"], ["website", "Website"], ["linkedin", "LinkedIn"], ["facebook", "Facebook"]];
const ctMergeAsks = (keep, gone) => CT_MERGE.filter(([k]) => keep[k] && gone[k] && (k === "phone" ? ctPhoneKey(keep[k]) !== ctPhoneKey(gone[k]) : ctNorm(keep[k]) !== ctNorm(gone[k])));
function ctMerged(keep, gone, pick) {
  const n = { ...keep };
  const p = pick || {};
  CT_MERGE.forEach(([k]) => (n[k] = (p[k] === "gone" && gone[k]) || keep[k] || gone[k] || ""));
  const mails = [keep.email, keep.email2, gone.email, gone.email2].map((x) => String(x || "").trim()).filter((x, i, l) => x && ctNorm(x) !== ctNorm(n.email) && l.findIndex((y) => ctNorm(y) === ctNorm(x)) === i);
  n.email2 = mails.shift() || "";
  const phones = [keep.phone, gone.phone].filter((x) => x && ctPhoneKey(x) !== ctPhoneKey(n.phone));
  const notes = [keep.notes, gone.notes].map((x) => String(x || "").trim()).filter((x, i, l) => x && l.indexOf(x) === i);
  if (phones.length) notes.push(`Another phone: ${phones[0]}`);
  if (mails.length) notes.push(`Another email: ${mails.join(", ")}`);
  n.notes = notes.join("; ");
  n.photo = keep.photo || gone.photo || "";
  const docs = [...(keep.docs || []), ...(gone.docs || [])];
  n.docs = docs.filter((x, i) => docs.findIndex((y) => y.id === x.id || (y.driveFileId && y.driveFileId === x.driveFileId)) === i);
  n.was = [...new Set([...(keep.was || []), gone.id, ...(gone.was || [])].filter(Boolean))];
  const me = (x) => ({ name: x.name || "", company: x.company || "", phone: x.phone || "", email: x.email || "", ...(x.email2 ? { email2: x.email2 } : {}) });
  const same = (x) => ctNorm(x.name) === ctNorm(n.name) && ctNorm(x.company) === ctNorm(n.company);
  n.aka = [...(keep.aka || []), me(keep), me(gone), ...(gone.aka || [])].filter((x, i, l) => (x.name || x.company) && !(same(x) && ctEmails(x).every((e) => ctEmails(n).includes(e))) && l.findIndex((y) => syncSame(y, x)) === i);
  if (!n.was.length) delete n.was;
  if (!n.aka.length) delete n.aka;
  if (!n.docs.length && !keep.docs) delete n.docs;
  return ctWithRoles(n, [...ctRoles(keep), ...ctRoles(gone)]);
}
// what the merge did to the list (gone: a card, or someone who is only on a project)
const ctMergeIn = (cur, keep, gone, pick) => {
  const k = ctCard(cur, keep.id);
  const g = gone.id ? cur.find((x) => x.id === gone.id) : gone;
  if (!k || !g) throw new Error(`${ctLabel(!k ? keep : gone)} isn't in the team's contacts any more: someone removed the card`);
  if (k.id === g.id) return cur;
  return cur.filter((x) => x.id !== g.id || !g.id).map((x) => (x.id === k.id ? { ...ctMerged(x, g, pick), updatedAt: new Date().toISOString() } : x));
};
// The window: `card` stays; the other is `gone` (someone on a project who has no card), or picked from the list
function ContactMerge({ card, gone, dir, projects, onMerge, onClose }) {
  const [id, setId] = useState(() => {
    const t = gone ? null : ctTwin(card, dir, card.id);
    return t ? t.card.id : "";
  });
  const [pick, setPick] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const other = gone || (dir || []).find((x) => x.id === id) || null;
  const list = (dir || [])
    .filter((x) => x.id !== card.id)
    .map((x) => ({ x, why: ctLooksLike(card, x) }))
    .sort((a, b) => (a.why ? 0 : 1) - (b.why ? 0 : 1) || ctLabel(a.x).localeCompare(ctLabel(b.x)));
  const asks = other ? ctMergeAsks(card, other) : [];
  const n = other ? ctMerged(card, other, pick) : null;
  const on = (c) => (projects || []).filter((p) => p.contacts.some((x) => ctIdIs(c, x.dirId) || ctMatch(x, c)) || (p.links || []).some((l) => ctIs(l.who, c))).length;
  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      await onMerge(card, other, pick);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };
  return (
    <Modal
      kicker="Team contacts"
      title={gone ? `Is this ${ctLabel(card)}?` : `Merge a contact into ${ctLabel(card)}`}
      width={560}
      onClose={busy ? () => {} : onClose}
      footer={
        <React.Fragment>
          {err && <span className="ct-err">{err}</span>}
          <button style={btnGhost()} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button style={{ ...btnPrimary(), ...(other && !busy ? {} : { opacity: 0.55 }) }} onClick={go} disabled={!other || busy}>
            {busy ? "Merging…" : gone ? "Same person, join them" : "Merge"}
          </button>
        </React.Fragment>
      }
    >
      <div className="cmg">
        {!gone && (
          <React.Fragment>
            <p>For one person, or one company, that is here twice. Both cards become this one.</p>
            <label className="cmg-pick">
              The other card
              <select value={id} onChange={(e) => (setId(e.target.value), setPick({}))} aria-label="The other card">
                <option value="">Choose a contact</option>
                {list.map(({ x, why }) => (
                  <option key={x.id} value={x.id}>
                    {ctPick(x, 44)}
                    {why ? ` (${why.split(",")[0]})` : ""}
                  </option>
                ))}
              </select>
            </label>
          </React.Fragment>
        )}
        {other && (
          <React.Fragment>
            {gone && (
              <p>
                {ctPick(gone, 60)} is on a project and has no card. {ctLabel(card)} has {ctLooksLike(gone, card) || "a card"}.
              </p>
            )}
            {asks.map(([k, l]) => (
              <div key={k} className="cmg-row" role="radiogroup" aria-label={l}>
                <span>{l}</span>
                {[["keep", card[k]], ["gone", other[k]]].map(([w, v]) => (
                  <label key={w} className={"cmg-opt" + ((pick[k] || "keep") === w ? " on" : "")}>
                    <input type="radio" name={"cmg-" + k} checked={(pick[k] || "keep") === w} onChange={() => setPick({ ...pick, [k]: w })} />
                    <SoftEmail v={v} />
                  </label>
                ))}
              </div>
            ))}
            <div className="cmg-sum">
              <b>{ctLabel(n)}</b>
              {n.name && n.company ? <span>{n.company}</span> : null}
              <span className="cmg-roles">
                <CtRoles c={n} />
              </span>
              <span>{[n.phone, n.email, n.email2].filter(Boolean).join(" · ")}</span>
              {n.notes && <em>{n.notes}</em>}
              <span className="cmg-n">
                {plural(on(n), "project")}, {plural((n.docs || []).length, "document")}
              </span>
            </div>
            <Note>{gone ? "The project follows this card from now on." : `The projects that have ${ctLabel(other)} follow this card from now on.`} Undo brings both back.</Note>
          </React.Fragment>
        )}
      </div>
    </Modal>
  );
}

function ContactForm({ value, onSave, onCancel, busy, title, twin, onOpenTwin }) {
  const from = useRef(value || null); // the card as it was when the form opened
  const [sure, setSure] = useState("");
  const [d, setD] = useState(() => ({ ...CT_BLANK, ...(value || {}), roles: value ? ctRoles(value) : [CT_BLANK.role] }));
  const [err, setErr] = useState("");
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  // v106: the main role (the select) and the others (chips)
  // a new main role: one of the others swaps with it (the old main stays as another role); else it replaces the main one
  const setMain = (r) => {
    const rest = d.roles.slice(1);
    setD({ ...d, role: r, roles: rest.includes(r) ? [r, d.roles[0], ...rest.filter((x) => x !== r)] : [r, ...rest] });
  };
  const addRole = (r) => r && !d.roles.includes(r) && setD({ ...d, roles: [...d.roles, r] });
  const dropRole = (r) => setD({ ...d, roles: d.roles.filter((x) => x !== r) });
  const save = (anyway) => {
    if (!d.name.trim() && !d.company.trim()) return setErr("Enter a name or a company.");
    if (!ctEmailOk(d.email)) return setErr("That email doesn't look right.");
    if (!ctEmailOk(d.email2)) return setErr("That secondary email doesn't look right.");
    const website = ctUrl(d.website),
      linkedin = ctLinkedIn(d.linkedin),
      facebook = ctFacebook(d.facebook);
    if (website === null) return setErr("That website doesn't look right.");
    if (linkedin === null) return setErr("That LinkedIn profile doesn't look right: paste the link to the profile.");
    if (facebook === null) return setErr("That Facebook profile doesn't look right: paste the link to the profile.");
    setErr("");
    const clean = {};
    Object.keys(CT_BLANK).forEach((k) => (clean[k] = String(d[k] || "").trim()));
    clean.website = website;
    clean.linkedin = linkedin;
    clean.facebook = facebook;
    const c = ctWithRoles(clean, d.roles);
    // v157: someone who looks like a card the team already has: asked once
    if (!from.current && twin && !anyway && twin(c)) return setSure(JSON.stringify(c));
    onSave(c, from.current ? ctEditOf(from.current, c) : null);
  };
  const like = sure && twin ? twin(JSON.parse(sure)) : null;
  const key = (e) => {
    if (e.key === "Enter" && e.target.tagName !== "BUTTON") save(false);
    if (e.key === "Escape") onCancel();
  };
  return (
    <div className="ct-form" onKeyDown={key}>
      {title && <div className="ct-form-t">{title}</div>}
      <div className="ct-form-g">
        <label>
          Role
          <select value={d.roles[0]} onChange={(e) => setMain(e.target.value)} aria-label="Role">
            {CONTACT_ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Name
          <input value={d.name} onChange={set("name")} placeholder="Marco Fuentes" aria-label="Name" autoFocus />
        </label>
        <label>
          Company
          <input value={d.company} onChange={set("company")} placeholder="Blue Door Remodels LLC" aria-label="Company" />
        </label>
        <div className="ct-also full">
          <span className="ct-also-l">Also</span>
          {d.roles.slice(1).map((r) => (
            <span key={r} className={"ct-role t-" + ctTone(r)}>
              {r}
              <button onClick={() => dropRole(r)} aria-label={`Remove ${r}`} title={`Remove ${r}`}>
                ×
              </button>
            </span>
          ))}
          <select value="" onChange={(e) => addRole(e.target.value)} aria-label="Another role">
            <option value="">{d.roles.length > 1 ? "+ another role" : "+ another role (e.g. also the listing agent)"}</option>
            {CONTACT_ROLES.filter((r) => !d.roles.includes(r)).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <label>
          Phone
          <input value={d.phone} onChange={set("phone")} placeholder="317-555-0100" aria-label="Phone" inputMode="tel" />
        </label>
        <label>
          Email
          <input value={d.email} onChange={set("email")} placeholder="name@company.com" aria-label="Email" inputMode="email" />
        </label>
        <label>
          Secondary email
          <input value={d.email2} onChange={set("email2")} placeholder="name@gmail.com" aria-label="Secondary email" inputMode="email" />
        </label>
        <label>
          Website
          <input value={d.website} onChange={set("website")} placeholder="company.com" aria-label="Website" inputMode="url" />
        </label>
        <label>
          LinkedIn
          <input value={d.linkedin} onChange={set("linkedin")} placeholder="linkedin.com/in/name" aria-label="LinkedIn" inputMode="url" />
        </label>
        <label>
          Facebook
          <input value={d.facebook} onChange={set("facebook")} placeholder="facebook.com/name" aria-label="Facebook" inputMode="url" />
        </label>
        <label className="wide full">
          Notes
          <input value={d.notes} onChange={set("notes")} placeholder="Trade, license, how we work with them…" aria-label="Notes" />
        </label>
      </div>
      {like && (
        <div className="ct-twin" role="status">
          <Icon name="alert" size={15} stroke={2} />
          <span>
            This looks like <b>{ctPick(like.card, 60)}</b>, already in the team's contacts: {like.why}.
          </span>
        </div>
      )}
      <div className="ct-form-f">
        {err && <span className="ct-err">{err}</span>}
        <button className="ct-btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        {like && onOpenTwin && (
          <button className="ct-btn" onClick={() => onOpenTwin(like.card)} disabled={busy}>
            Open that card
          </button>
        )}
        <button className="ct-btn primary" onClick={() => save(!!like)} disabled={busy}>
          {busy ? "Saving…" : like ? "Add anyway" : "Save contact"}
        </button>
      </div>
    </div>
  );
}

// The Contacts screen. `projects`: [{ fid, address, st, contacts }] from the cross-project index (the open deal live).
function ContactsScreen({ directory, projects, busy, connected, onSave, onOpenProject, onConnect, onOpenContact }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [form, setForm] = useState(null); // null | "new" | contact id
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [merge, setMerge] = useState(null); // v157: { card, gone } someone on a project who looks like a card
  const list = (directory && directory.contacts) || [];
  const say = (t) => {
    setMsg(t);
    if (t && !/^Couldn't/.test(t)) setTimeout(() => setMsg((m) => (m === t ? "" : m)), 3000);
  };
  // where each directory contact appears, and the people on projects the directory doesn't have yet
  // v157: a lender and an investor are on the projects their money is in, also when no one added them to the project team
  const onProjects = (c) => projects.filter((p) => p.contacts.some((x) => ctIdIs(c, x.dirId) || ctMatch(x, c)) || (p.links || []).some((l) => (l.t === "loan" || l.t === "invest") && ctIs(l.who, c)));
  const orphans = [];
  projects.forEach((p) =>
    p.contacts.forEach((x) => {
      if (!(x.name || x.company)) return;
      if (ctRoles(x).every((r) => r === "Seller")) return; // v100: an owner who sold to us stays with that deal
      if (list.some((c) => ctIdIs(c, x.dirId) || ctMatch(x, c))) return;
      const o = orphans.find((y) => ctMatch(y.c, x));
      if (o) {
        if (!o.projects.some((pp) => pp.fid === p.fid)) o.projects.push(p);
        CT_FIELDS.forEach((k) => (o.c[k] = o.c[k] || x[k] || ""));
      } else orphans.push({ c: ctWithRoles({ ...CT_BLANK, name: x.name || "", company: x.company || "", phone: x.phone || "", email: x.email || "" }, ctRoles(x).filter((r) => r !== "Seller")), projects: [p] });
    }),
  );
  const counts = {};
  list.forEach((c) => ctRoles(c).forEach((r) => (counts[r] = (counts[r] || 0) + 1)));
  const roles = CONTACT_ROLES.filter((r) => counts[r]);
  const qq = ctNorm(q);
  const shown = list
    .filter((c) => role === "all" || ctHas(c, role))
    .filter((c) => !qq || [c.name, c.company, c.email, c.email2, c.phone, c.role, c.notes, ctHost(c.website)].some((v) => ctNorm(v).includes(qq)) || (ctDigits(q).length >= 3 && ctDigits(c.phone).includes(ctDigits(q))))
    .sort((a, b) => ctLabel(a).localeCompare(ctLabel(b)));
  const run = async (fn, done) => {
    setSaving(true);
    try {
      await onSave(fn);
      setForm(null);
      if (done) say(done);
    } catch (e) {
      say("Couldn't save the contacts: " + e.message);
    }
    setSaving(false);
  };
  const stamp = () => new Date().toISOString();
  const addNew = (c) => run((cur) => [...cur, { ...c, id: uid(), addedAt: stamp() }], `${ctLabel(c)} added`);
  const update = (was, c, e) => (e ? run((cur) => ctPatchIn(cur, was, (x) => ctEdited(x, e)), `${ctLabel(c)} updated`) : setForm(null));
  const remove = (c) => {
    const n = onProjects(c).length;
    // v155: their own documents (insurance, W-9) are on this record, so they go with it
    const docs = (c.docs || []).length;
    if (!window.confirm(`Remove ${ctLabel(c)} from the team's contacts?${n ? ` The ${n === 1 ? "project keeps its" : `${n} projects keep their`} copy.` : ""}${docs ? ` ${docs === 1 ? "The document" : `The ${docs} documents`} on their page ${docs === 1 ? "goes" : "go"} too. Undo brings everything back.` : ""}`)) return;
    run((cur) => cur.filter((x) => x.id !== c.id), `${ctLabel(c)} removed`);
  };
  orphans.forEach((o) => (o.like = ctTwin(o.c, list)));
  // v157: "Add all" leaves out the ones that look like a card the team has: those are asked one by one
  const fresh = orphans.filter((o) => !o.like);
  const addOrphans = (os) =>
    run(
      (cur) => [...cur, ...os.filter((o) => !cur.some((x) => ctMatch(x, o.c))).map((o) => ({ ...o.c, id: uid(), addedAt: stamp() }))],
      os.length === 1 ? `${ctLabel(os[0].c)} added` : `${os.length} contacts added${orphans.length > os.length ? `. ${plural(orphans.length - os.length, "other")} below ${orphans.length - os.length === 1 ? "looks" : "look"} like a contact you have` : ""}`,
    );
  const join = async (card, gone, pick) => {
    await onSave((cur) => ctMergeIn(cur, card, gone, pick));
    setMerge(null);
    say(`${ctLabel(gone)} joined to ${ctLabel(card)}`);
  };
  const chips = (ps) => (
    <span className="ct-projs">
      {ps.map((p) => (
        <button key={p.fid} className="ct-proj" style={stageVars(p.st)} onClick={() => onOpenProject(p.fid)} title={`Open ${p.address}`}>
          {splitAddress(p.address)[0]}
        </button>
      ))}
    </span>
  );
  const sub = "Contractors, title companies, lenders, agents and everyone else Kappa works with. Shared with the team through the deals folder.";
  if (!connected)
    return (
      <div className="ct">
        <DashHead title="Contacts" sub={sub} />
        <section className="dcard ct-empty">
          <b>Connect Google to see the team's contacts.</b>
          <span>The list is kept in the deals folder, so everyone on the team works from the same one.</span>
          {onConnect && (
            <button className="ct-btn primary" onClick={onConnect}>
              Connect Google
            </button>
          )}
        </section>
      </div>
    );
  return (
    <div className="ct">
      <DashHead
        title="Contacts"
        sub={sub}
        right={
          <button className="band-btn primary" onClick={() => setForm("new")} disabled={saving}>
            <Icon name="plus" size={15} /> Add contact
          </button>
        }
      />
      {msg && <div className={"ct-msg" + (/^Couldn't/.test(msg) ? " bad" : "")}>{msg}</div>}
      {form === "new" && (
        <section className="dcard ct-new">
          <ContactForm title="New contact" onSave={addNew} onCancel={() => setForm(null)} busy={saving} twin={(c) => ctTwin(c, list)} onOpenTwin={onOpenContact} />
        </section>
      )}
      <div className="ct-bar">
        <div className="lg-chips" role="group" aria-label="Role">
          <button className={"lg-chip" + (role === "all" ? " on" : "")} onClick={() => setRole("all")} aria-pressed={role === "all"}>
            All <em>{list.length}</em>
          </button>
          {roles.map((r) => (
            <button key={r} className={"lg-chip" + (role === r ? " on" : "")} onClick={() => setRole(r)} aria-pressed={role === r}>
              {r} <em>{counts[r]}</em>
            </button>
          ))}
        </div>
        <span className="pf-search ct-search">
          <Icon name="search" size={15} />
          <input placeholder="Search name, company, phone, email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search contacts" />
        </span>
      </div>
      <section className="dcard ct-list">
        <div className="dcard-h">
          <span className="dp-ico t-teal">
            <Icon name="users" size={18} stroke={2} />
          </span>
          Team contacts
          <span className="dcard-r">{shown.length === list.length ? `${list.length} ${list.length === 1 ? "contact" : "contacts"}` : `${shown.length} of ${list.length}`}</span>
        </div>
        {list.length === 0 ? (
          <div className="ct-none">
            No contacts yet. Add the people you work with{orphans.length ? ", or bring in the ones already on your projects below" : ""}.
          </div>
        ) : shown.length === 0 ? (
          <div className="ct-none">No contact matches that search.</div>
        ) : (
          <div className="ct-rows">
            {shown.map((c) =>
              form === c.id ? (
                <div key={c.id} className="ct-row editing">
                  <ContactForm value={c} title={`Edit ${ctLabel(c)}`} onSave={(v, e) => update(c, v, e)} onCancel={() => setForm(null)} busy={saving} />
                </div>
              ) : (
                <div key={c.id} className="ct-row" data-contact={c.id}>
                  <CtAv c={c} />
                  <div className="ct-who">
                    <b>
                      {onOpenContact ? (
                        <button className="ct-name" onClick={() => onOpenContact(c)} title={`Open ${ctLabel(c)}`}>
                          {c.name || c.company}
                        </button>
                      ) : (
                        c.name || c.company
                      )}
                    </b>
                    {c.name && c.company && <span>{c.company}</span>}
                    {c.notes && <em>{c.notes}</em>}
                    {(() => {
                      const a = ctExpiryAlert(c);
                      return a ? (
                        <span className={"ct-exp " + (a.bad ? "bad" : "soon")}>
                          <Icon name="alert" size={12} /> {a.text}
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <span className="ct-roles">
                    <CtRoles c={c} />
                  </span>
                  <div className="ct-reach">
                    {c.phone && (
                      <a href={telHref(c.phone)}>
                        <Icon name="phone" size={13} /> {c.phone}
                      </a>
                    )}
                    {c.email && (
                      <a href={`mailto:${c.email}`}>
                        <Icon name="mail" size={13} /> <SoftEmail v={c.email} />
                      </a>
                    )}
                    {c.email2 && (
                      <a href={`mailto:${c.email2}`} className="ct-mail2" title="Secondary email">
                        <Icon name="mail" size={13} /> {c.email2}
                      </a>
                    )}
                    {(c.website || c.linkedin || c.facebook) && <span className="ct-web">{ctLinks(c)}</span>}
                    {c.phone && <PhoneActions phone={c.phone} who={ctLabel(c)} />}
                  </div>
                  {chips(onProjects(c))}
                  <span className="ct-acts">
                    <button className="ct-ib" onClick={() => setForm(c.id)} title="Edit" aria-label={`Edit ${ctLabel(c)}`} disabled={saving}>
                      <Icon name="edit" size={14} />
                    </button>
                    <button className="ct-ib del" onClick={() => remove(c)} title="Remove from the team's contacts" aria-label={`Remove ${ctLabel(c)}`} disabled={saving}>
                      <Icon name="x" size={14} />
                    </button>
                  </span>
                </div>
              ),
            )}
          </div>
        )}
      </section>
      {(orphans.length > 0 || busy) && (
        <section className="dcard ct-orph">
          <div className="dcard-h">
            <span className="dp-ico t-amber">
              <Icon name="briefcase" size={18} stroke={2} />
            </span>
            Not in Team contacts yet
            <span className="dcard-r">{busy ? `Reading the projects… ${busy.done} of ${busy.total}` : `${orphans.length}`}</span>
            {fresh.length > 1 && (
              <button className="dcard-link" onClick={() => addOrphans(fresh)} disabled={saving}>
                {fresh.length === orphans.length ? "Add all" : `Add the ${fresh.length} new ones`}
              </button>
            )}
          </div>
          <div className="ct-rows">
            {orphans.map((o, i) => (
              <div key={i} className={"ct-row orphan" + (o.like ? " like" : "")}>
                <span className={"ct-av t-" + ctTone(o.c.role)}>{ctInitials(o.c)}</span>
                <div className="ct-who">
                  <b>
                    {onOpenContact ? (
                      <button className="ct-name" onClick={() => onOpenContact(o.c)} title={`Open ${ctLabel(o.c)}`}>
                        {o.c.name || o.c.company}
                      </button>
                    ) : (
                      o.c.name || o.c.company
                    )}
                  </b>
                  {o.c.name && o.c.company && <span>{o.c.company}</span>}
                  {o.like && (
                    <span className="ct-like">
                      Looks like {ctLabel(o.like.card)}: {o.like.why.split(",")[0]}
                    </span>
                  )}
                </div>
                <CtRoles c={o.c} />
                <div className="ct-reach">
                  {o.c.phone && <span>{o.c.phone}</span>}
                  {o.c.email && <span>{o.c.email}</span>}
                </div>
                {chips(o.projects)}
                <span className="ct-acts">
                  {o.like && (
                    <button className="ct-btn" onClick={() => setMerge({ card: o.like.card, gone: o.c })} disabled={saving}>
                      Same person
                    </button>
                  )}
                  <button className="ct-btn" onClick={() => addOrphans([o])} disabled={saving}>
                    {o.like ? "Add as new" : "Add"}
                  </button>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      {merge && <ContactMerge card={merge.card} gone={merge.gone} dir={list} projects={projects} onMerge={join} onClose={() => setMerge(null)} />}
    </div>
  );
}

// ---------- v83: one contact's screen — their details and documents, and everything they're on across the projects ----------
// ctKey: from ctKeyOf. projects: [{ fid, address, st, contacts, links }] (links: contactLinksOf of each deal; the open
// deal live). onUpload(file) → { driveFileId, name, mimeType, size }. onOpenProject(fid, tab).
const cpDrive = (id) => `https://drive.google.com/file/d/${id}/view`;
const cpOpen = (l) =>
  l.file ? (
    <a className="cp-open" href={cpDrive(l.file)} target="_blank" rel="noopener noreferrer">
      Open
    </a>
  ) : l.url ? (
    <a className="cp-open" href={l.url} target="_blank" rel="noopener noreferrer">
      Open
    </a>
  ) : (
    <span className="cp-open none">No file</span>
  );
// "2 active, 1 sold"
const cpProjHint = (ps) => {
  const n = (f) => ps.filter(f).length;
  const parts = [
    [n((p) => ["contract", "rehab", "market"].includes(p.st)), "active"],
    [n((p) => p.st === "sold"), "sold"],
    [n((p) => p.st === "analyzing"), "analyzing"],
    [n((p) => p.st === "walk"), "with a walkthrough"],
    [n((p) => p.st === "dead"), "dead"],
  ].filter(([k]) => k > 0);
  return parts.map(([k, l]) => `${k} ${l}`).join(", ") || `${ps.length}`;
};
// v103: the contact page's avatar: a photo from a file or pasted (copy the picture on their Facebook or LinkedIn
// profile, then paste it here), changed or removed. Neither lets an app read someone else's profile picture.
function CtPhoto({ c, busy, onSet }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef(null);
  const boxRef = useRef(null);
  const pasteRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    if (pasteRef.current) pasteRef.current.focus();
    const away = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const take = async (file) => {
    setErr("");
    try {
      const url = await ctPhotoOf(file);
      if (await onSet(url, "Photo saved")) setOpen(false);
    } catch (e) {
      setErr(e.message);
    }
  };
  const paste = (e) => {
    const it = [...((e.clipboardData && e.clipboardData.items) || [])].find((x) => /^image\//.test(x.type));
    const f = it && it.getAsFile();
    if (f) {
      e.preventDefault();
      take(f);
    } else setErr("No image to paste: copy the photo first (right-click it, Copy image).");
  };
  return (
    <div className="cp-ph" ref={boxRef}>
      <button className="cp-ph-btn" onClick={() => setOpen(!open)} title={c.photo ? "Change the photo" : "Add a photo"} aria-label={c.photo ? "Change the photo" : "Add a photo"} aria-expanded={open}>
        <CtAv c={c} className="cp-av" />
        <span className="cp-ph-cam" aria-hidden="true">
          <Icon name="camera" size={12} />
        </span>
      </button>
      {open && (
        <div className="cp-ph-pop" role="dialog" aria-label="Contact photo" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
          <div className="cp-ph-paste" tabIndex={0} onPaste={paste} ref={pasteRef} aria-label="Paste a photo here">
            <b>Paste a photo here</b>
            <span>On their Facebook or LinkedIn profile, right-click the profile picture › Copy image, then click here and press Ctrl+V.</span>
          </div>
          <div className="cp-ph-row">
            <button className="ct-btn" onClick={() => fileRef.current && fileRef.current.click()} disabled={busy}>
              <Icon name="folder" size={13} /> Choose a file
            </button>
            {c.facebook && (
              <a className="ct-btn" href={c.facebook} target="_blank" rel="noopener noreferrer">
                Open Facebook
              </a>
            )}
            {c.linkedin && (
              <a className="ct-btn" href={c.linkedin} target="_blank" rel="noopener noreferrer">
                Open LinkedIn
              </a>
            )}
            {c.photo && (
              <button className="ct-btn" onClick={() => onSet("", "Photo removed").then(() => setOpen(false))} disabled={busy}>
                Remove
              </button>
            )}
          </div>
          {err && <div className="ct-err">{err}</div>}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            aria-label="Choose a photo"
            onChange={(e) => {
              const f = e.target.files && e.target.files[0];
              e.target.value = "";
              if (f) take(f);
            }}
          />
        </div>
      )}
    </div>
  );
}

function ContactPage({ ctKey, directory, projects, busy, connected, onSave, onUpload, driveApi, onOpenProject, onBack, onAddToDir, today }) {
  const t = today || todayISO();
  const dir = (directory && directory.contacts) || [];
  const res = ctFromKey(ctKey, dir);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [add, setAdd] = useState(null); // { kind, expires, source } while adding a document
  const [merge, setMerge] = useState(null); // v157: { gone } the window that joins another card to this one
  const say = (x) => {
    setMsg(x);
    if (x && !/^Couldn't/.test(x)) setTimeout(() => setMsg((m) => (m === x ? "" : m)), 3000);
  };
  if (!res || res.gone)
    return (
      <div className="ct cp">
        <section className="dcard ct-empty">
          <b>{res && res.gone ? "This contact was removed from the team's contacts." : "This contact couldn't be found."}</b>
          <button className="ct-btn" onClick={onBack}>
            Back
          </button>
        </section>
      </div>
    );
  const { c, inDir } = res;
  const isHim = (x) => ctIdIs(c, x.dirId) || ctMatch(x, c);
  const links = [];
  projects.forEach((p) => (p.links || []).forEach((l) => ctIs(l.who, c) && links.push({ ...l, p })));
  const onDeal = projects.filter((p) => p.contacts.some(isHim));
  const ids = new Set([...onDeal.map((p) => p.fid), ...links.map((l) => l.p.fid)]);
  const projs = projects.filter((p) => ids.has(p.fid));
  const of = (k) => links.filter((l) => l.t === k);
  const waivers = of("waiver"),
    payments = of("payment"),
    subs = of("sub"),
    agreements = of("agreement"),
    bids = of("bid"),
    invoices = of("invoice"),
    pmFees = of("pmfee"),
    paidTo = of("paid"),
    pmPlans = of("pmplan");
  // v157: what they lent or invested, as it stands today. open: money still to pay back
  const loans = [...of("loan"), ...of("invest")]
    .map((l) => {
      const over = l.p.st === "sold" ? l.end || " " : "";
      const dead = l.p.st === "dead";
      if (l.t === "invest") {
        const back = l.back || over;
        const st = back ? `Paid back${back.trim() ? ` ${fmtDate(back)}` : ""}` : dead ? "The deal is dead" : l.date && l.date <= t ? `Money in ${fmtDate(l.date)}` : "Not in yet";
        return { ...l, kind: "Investment", sub: l.rate > 0 ? `${finPctLabel(l.rate)} ${l.basis === "annual" ? "a year" : "flat"}` : "", open: !back && !dead && !!l.date && l.date <= t ? l.amount : 0, st, tone: back ? "ok" : "" };
      }
      const x = finPosition(l.L, [], l.dr, t);
      const mat = l.L.maturity;
      const late = !over && !dead && x.pastMaturity;
      const st = over ? `Paid off at the sale${over.trim() ? `, ${fmtDate(over)}` : ""}` : dead ? "The deal is dead" : !x.started ? "Not closed yet" : late ? `Past due since ${fmtDate(mat)}` : mat ? `Due ${fmtDate(mat)}` : "No due date";
      const terms = [l.L.start ? `From ${fmtDate(l.L.start)}` : "", l.L.rate > 0 ? `${finPctLabel(l.L.rate)} a year` : "", !over && !dead && x.started ? `${fmt(x.lenderPayoff)} to pay it off today` : ""];
      return { ...l, kind: "Loan", amount: l.L.note, sub: terms.filter(Boolean).join(", "), open: over || dead ? 0 : x.principal, due: mat, late, st, tone: over ? "ok" : late ? "bad" : "" };
    })
    .sort((a, b) => (b.open > 0 ? 1 : 0) - (a.open > 0 ? 1 : 0) || String(b.L ? b.L.start : b.date).localeCompare(String(a.L ? a.L.start : a.date)));
  const lent = loans.reduce((s, l) => s + l.open, 0);
  const lateLoan = loans.find((l) => l.late);
  const nextDue = loans.filter((l) => l.open > 0 && l.due).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  // a tagged document that is also an agreement or a bid read with AI shows once, as the agreement or bid
  const seen = new Set([...agreements, ...bids, ...invoices].map((l) => l.file).filter(Boolean));
  const dealDocs = of("doc").filter((l) => !l.file || !seen.has(l.file));
  const paidPays = [...payments, ...subs].filter((l) => l.paidOn);
  // v107: everything paid to them that the projects show: lien waiver payments, the project manager's fee, expenses
  // paid to them and their invoices (an invoice paid as a lien waiver payment counts once, as the payment)
  const ledgerPaid = [...pmFees, ...paidTo, ...invoices.filter((l) => !l.lw)];
  const paid = paidPays.reduce((s, l) => s + l.amount, 0) + ledgerPaid.filter((l) => !l.unpaid).reduce((s, l) => s + l.amount, 0);
  const pmLeft = pmPlans.reduce((s, l) => s + Math.max(0, l.fee - l.paid), 0);
  const owed = payments.filter((l) => !l.paidOn).reduce((s, l) => s + l.amount, 0) + ledgerPaid.filter((l) => l.unpaid).reduce((s, l) => s + l.amount, 0) + pmLeft;
  const nPaid = paidPays.length + ledgerPaid.filter((l) => !l.unpaid).length;
  const invTotal = invoices.reduce((s, l) => s + l.amount, 0);
  const signed = waivers.filter((l) => l.status === "signed" || l.status === "complete").length;
  const own = (inDir && c.docs) || [];
  const alert = ctExpiryAlert({ docs: own }, t);
  const run = async (fn, done) => {
    setSaving(true);
    try {
      await onSave(fn);
      if (done) say(done);
      return true;
    } catch (e) {
      say("Couldn't save: " + e.message);
      return false;
    } finally {
      setSaving(false);
    }
  };
  const patchMe = (fn) => (cur) => ctPatchIn(cur, c, fn);
  const like = !inDir ? ctTwin(c, dir) : null; // a project's person who looks like a card
  const others = inDir ? dir.filter((x) => x.id !== c.id) : [];
  const join = async (card, gone, pick) => {
    await onSave((cur) => ctMergeIn(cur, card, gone, pick));
    setMerge(null);
    say(`${ctLabel(gone)} joined to ${ctLabel(card)}`);
  };
  const saveDoc = async () => {
    const a = add;
    if (!a || !a.source) return;
    setSaving(true);
    let ref;
    try {
      if (a.source.kind === "drive") {
        const f = a.source.file;
        ref = { driveFileId: f.id, name: f.name, mimeType: f.mimeType || "", size: Number(f.size) || 0 };
      } else {
        const r = await onUpload(a.source.file);
        ref = { driveFileId: r.driveFileId, name: r.name, mimeType: r.mimeType || "", size: Number(r.size) || 0 };
      }
    } catch (e) {
      setSaving(false);
      return say("Couldn't upload the file: " + e.message);
    }
    setSaving(false);
    const doc = { id: uid(), kind: a.kind, ...ref, expires: CT_EXPIRING.includes(a.kind) ? a.expires || "" : "", date: todayISO() };
    if (await run(patchMe((x) => ({ ...x, docs: [...(x.docs || []), doc] })), `${a.kind} added`)) setAdd(null);
  };
  const setExpires = (d, v) => run(patchMe((x) => ({ ...x, docs: (x.docs || []).map((y) => (y.id === d.id ? { ...y, expires: v } : y)) })));
  const removeDoc = (d) => {
    if (!window.confirm(`Remove "${d.name}" from ${ctLabel(c)}? The file stays in Drive.`)) return;
    run(patchMe((x) => ({ ...x, docs: (x.docs || []).filter((y) => y.id !== d.id) })), "Document removed");
  };
  const roleOn = (p) => {
    const x = p.contacts.find(isHim);
    if (x) return ctRoles(x).join(", ");
    const l = links.find((y) => y.p.fid === p.fid);
    return l ? { waiver: "Lien waivers", payment: "Lien waivers", sub: "Lien waivers", agreement: "Agreement", bid: "Bid", doc: "Documents", invoice: "Invoices", pmfee: "Project manager", pmplan: "Project manager", paid: "Payments", loan: "Lender", invest: "Investor" }[l.t] : "";
  };
  const proj = (p, tab) => (
    <button className="ct-proj" style={stageVars(p.st)} onClick={() => onOpenProject(p.fid, tab)} title={`Open ${p.address}`}>
      {splitAddress(p.address)[0]}
    </button>
  );
  const tiles = [
    ["Projects", String(projs.length), projs.length ? cpProjHint(projs) : "None yet", "briefcase", "blue"],
    payments.length || subs.length || ledgerPaid.length || pmPlans.length ? ["Paid", fmt(paid), owed > 0 ? `${fmt(owed)} more to pay` : `${nPaid} payment${nPaid === 1 ? "" : "s"}`, "dollar", "green"] : null,
    loans.length
      ? [
          loans.every((l) => l.t === "invest") ? "Invested" : "Loans",
          fmt(lent || loans.reduce((s, l) => s + l.amount, 0)),
          lateLoan ? `past due since ${fmtDate(lateLoan.due)}` : lent > 0 ? (nextDue ? `open, due ${fmtDate(nextDue.due)}` : "open now") : "all paid back",
          "bank",
          lateLoan ? "red" : lent > 0 ? "orange" : "green",
        ]
      : null,
    invoices.length ? ["Invoices", fmt(invTotal), `${invoices.length} logged`, "receipt", "teal"] : null,
    waivers.length ? ["Lien waivers", `${signed} of ${waivers.length}`, signed === waivers.length ? "All signed" : `${waivers.length - signed} not signed yet`, "shield", signed === waivers.length ? "green" : "amber"] : null,
    ["Documents", String(own.length), alert ? alert.text : own.length ? "Nothing expiring" : inDir ? "None yet" : "Add them to the team first", "file", alert && alert.bad ? "red" : alert ? "amber" : "violet"],
  ].filter(Boolean);
  const nothing = !links.length && !onDeal.length;
  return (
    <div className="ct cp">
      {msg && <div className={"ct-msg" + (/^Couldn't/.test(msg) ? " bad" : "")}>{msg}</div>}
      <section className="dcard cp-head">
        {editing && inDir ? (
          <ContactForm
            value={c}
            title={`Edit ${ctLabel(c)}`}
            busy={saving}
            onCancel={() => setEditing(false)}
            onSave={async (v, e) => (!e || (await run(patchMe((x) => ctEdited(x, e)), `${ctLabel(v)} updated`))) && setEditing(false)}
          />
        ) : (
          <div className="cp-id">
            {inDir ? <CtPhoto c={c} busy={saving} onSet={(photo, done) => run(patchMe((x) => ({ ...x, photo })), done)} /> : <CtAv c={c} className="cp-av" />}
            <div className="cp-who">
              <h1>{c.name || c.company}</h1>
              {c.name && c.company && <span className="cp-co">{c.company}</span>}
              <div className="cp-line">
                <CtRoles c={c} />
                {c.phone && (
                  <a href={telHref(c.phone)}>
                    <Icon name="phone" size={13} /> {c.phone}
                  </a>
                )}
                {c.email && (
                  <a href={`mailto:${c.email}`}>
                    <Icon name="mail" size={13} /> <SoftEmail v={c.email} />
                  </a>
                )}
                {c.email2 && (
                  <a href={`mailto:${c.email2}`} className="ct-mail2" title="Secondary email">
                    <Icon name="mail" size={13} /> {c.email2}
                  </a>
                )}
                {ctLinks(c)}
              </div>
              {c.phone && <PhoneActions phone={c.phone} who={ctLabel(c)} />}
              {c.notes && <p className="cp-notes">{c.notes}</p>}
            </div>
            <div className="cp-acts">
              {inDir ? (
                <React.Fragment>
                  <button className="ct-btn" onClick={() => setEditing(true)} disabled={saving}>
                    <Icon name="edit" size={13} /> Edit
                  </button>
                  {others.length > 0 && (
                    <button className="ct-btn" onClick={() => setMerge({})} disabled={saving} title="For a person or a company that is in the team's contacts twice">
                      Merge with…
                    </button>
                  )}
                </React.Fragment>
              ) : (
                onAddToDir && (
                  <button className="ct-btn primary" onClick={() => onAddToDir(c)} disabled={!connected}>
                    <Icon name="plus" size={13} /> Add to team contacts
                  </button>
                )
              )}
            </div>
          </div>
        )}
        {!inDir && <div className="cp-note">On a project, but not in the team's contacts yet. Add them to keep documents like insurance certificates with them.</div>}
        {like && (
          <div className="ct-twin" role="status">
            <Icon name="alert" size={15} stroke={2} />
            <span>
              This looks like <b>{ctPick(like.card, 60)}</b>, already in the team's contacts: {like.why}.{" "}
              <button className="link-btn" onClick={() => setMerge({ card: like.card, gone: c })} disabled={!connected || saving}>
                Same person, join them
              </button>
            </span>
          </div>
        )}
      </section>
      {merge && <ContactMerge card={merge.card || c} gone={merge.gone} dir={dir} projects={projects} onMerge={join} onClose={() => setMerge(null)} />}
      <div className={"kpi-strip n" + tiles.length} role="list">
        {tiles.map(([k, v, h, icon, tone]) => (
          <div key={k} className={"kpi-tile t-" + tone} role="listitem">
            <span className="kpi-ico">
              <Icon name={icon} size={20} stroke={2} />
            </span>
            <span className="kpi-k">{k}</span>
            <b className="kpi-v">{v}</b>
            <span className={"kpi-h" + (tone === "red" ? " neg" : "")}>{h}</span>
          </div>
        ))}
      </div>
      <section className="dcard cp-sec" data-sec="docs">
        <div className="dcard-h">
          <span className="dp-ico t-violet">
            <Icon name="file" size={18} stroke={2} />
          </span>
          Documents
          <span className="dcard-r">Insurance, W-9, license…</span>
          {inDir && !add && (
            <button className="dcard-link" onClick={() => setAdd({ kind: CT_DOC_KINDS[0], expires: "", source: null })} disabled={!connected || saving}>
              + Add document
            </button>
          )}
        </div>
        {add && (
          <div className="cp-add">
            <div className="ct-form-g">
              <label>
                Type
                <select value={add.kind} onChange={(e) => setAdd({ ...add, kind: e.target.value })} aria-label="Document type">
                  {CT_DOC_KINDS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              {CT_EXPIRING.includes(add.kind) && (
                <label>
                  Expires
                  <input type="date" value={add.expires} onChange={(e) => setAdd({ ...add, expires: e.target.value })} aria-label="Expires" />
                </label>
              )}
            </div>
            <DocSourcePicker source={add.source} onSource={(s) => setAdd((a) => ({ ...a, source: s }))} connected={connected} driveApi={driveApi} dealDocs={[]} />
            <div className="ct-form-f">
              <button className="ct-btn" onClick={() => setAdd(null)} disabled={saving}>
                Cancel
              </button>
              <button className="ct-btn primary" onClick={saveDoc} disabled={saving || !add.source}>
                {saving ? "Saving…" : "Save document"}
              </button>
            </div>
          </div>
        )}
        {own.length === 0 && !add ? (
          <div className="ct-none">{inDir ? `No documents yet. Add ${c.name ? `${c.name.split(" ")[0]}'s` : "their"} insurance certificate, W-9 or license.` : "Add them to the team's contacts first."}</div>
        ) : (
          <div className="cp-rows">
            {own
              .slice()
              .sort((a, b) => String(b.date).localeCompare(String(a.date)))
              .map((d) => {
                const x = ctExpiry(d, t);
                return (
                  <div key={d.id} className="cp-row doc" data-doc={d.id}>
                    <span className="cp-kind">{d.kind}</span>
                    <b className="cp-name">{d.name}</b>
                    <span className="cp-date">Added {fmtDate(d.date)}</span>
                    {CT_EXPIRING.includes(d.kind) ? (
                      <span className="cp-exp">
                        <input type="date" value={d.expires || ""} onChange={(e) => setExpires(d, e.target.value)} aria-label={`${d.kind} expires`} disabled={saving} />
                        {x ? <em className={x.bad ? "bad" : x.soon ? "soon" : "ok"}>{x.text}</em> : <em className="none">No expiry date</em>}
                      </span>
                    ) : (
                      <span />
                    )}
                    <a className="cp-open" href={cpDrive(d.driveFileId)} target="_blank" rel="noopener noreferrer">
                      Open
                    </a>
                    <button className="ct-ib del" onClick={() => removeDoc(d)} title="Remove from this contact (the file stays in Drive)" aria-label={`Remove ${d.name}`} disabled={saving}>
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                );
              })}
          </div>
        )}
      </section>
      {projs.length > 0 && (
        <section className="dcard cp-sec" data-sec="projects">
          <div className="dcard-h">
            <span className="dp-ico t-blue">
              <Icon name="briefcase" size={18} stroke={2} />
            </span>
            Projects
            <span className="dcard-r">{projs.length}</span>
          </div>
          <div className="cp-rows">
            {projs.map((p) => (
              <div key={p.fid} className="cp-row proj">
                {proj(p, "overview")}
                <span className="cp-sub">{p.address}</span>
                <span className="cp-kind">{roleOn(p)}</span>
                <span className="cp-stage" style={stageVars(p.st)}>
                  {(STAGES.find((s) => s.key === p.st) || {}).label || (p.st === "dead" ? "Dead" : "")}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      {loans.length > 0 && (
        <section className="dcard cp-sec" data-sec="loans">
          <div className="dcard-h">
            <span className="dp-ico t-orange">
              <Icon name="bank" size={18} stroke={2} />
            </span>
            {loans.every((l) => l.t === "invest") ? "Investments" : "Loans"}
            <span className="dcard-r">{lent > 0 ? `${fmt(lent)} open` : "Nothing open"}</span>
          </div>
          <div className="cp-rows">
            {loans.map((l, i) => (
              <div key={"n" + i} className="cp-row pay loan">
                {proj(l.p, "overview")}
                <span className="cp-kind">{l.kind}</span>
                <span className="cp-sub">{l.sub}</span>
                <b className="cp-amt">{fmt(l.amount)}</b>
                <span className={"cp-st " + l.tone}>{l.st}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {(payments.length > 0 || subs.length > 0 || waivers.length > 0) && (
        <section className="dcard cp-sec" data-sec="liens">
          <div className="dcard-h">
            <span className="dp-ico t-green">
              <Icon name="shield" size={18} stroke={2} />
            </span>
            Payments and lien waivers
            <span className="dcard-r">{payments.length || subs.length ? `${fmt(paid)} paid${owed > 0 ? ` · ${fmt(owed)} planned` : ""}` : `${waivers.length} waivers`}</span>
          </div>
          <div className="cp-rows">
            {[...payments, ...subs].map((l, i) => (
              <div key={"p" + i} className="cp-row pay">
                {proj(l.p, "liens")}
                <span className="cp-kind">
                  Payment {l.n}
                  {l.final ? " (final)" : ""}
                  {l.t === "sub" ? ", through the contractor" : ""}
                </span>
                <span className="cp-sub">{l.note || ""}</span>
                <b className="cp-amt">{fmt(l.amount)}</b>
                <span className={"cp-st " + (l.paidOn ? "ok" : "")}>{l.paidOn ? `Paid ${fmtDate(l.paidOn)}` : l.planned ? `Planned ${fmtDate(l.planned)}` : "Not paid yet"}</span>
              </div>
            ))}
            {waivers.map((l, i) => {
              const done = l.status === "signed" || l.status === "complete";
              return (
                <div key={"w" + i} className="cp-row wv">
                  {proj(l.p, "liens")}
                  <span className="cp-kind">{(LW_KINDS[l.kind] || {}).short || "Lien waiver"}</span>
                  <span className="cp-sub">{l.pay ? `Payment ${l.pay}` : ""}</span>
                  <b className="cp-amt">{fmt(l.amount)}</b>
                  <span className={"cp-st " + (done ? "ok" : "wait")}>{done ? `Signed ${fmtDate(l.date)}` : `Sent ${fmtDate(l.date)}, not signed`}</span>
                  {done ? cpOpen(l) : <span className="cp-open none" />}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {(pmPlans.length > 0 || pmFees.length > 0 || paidTo.length > 0) && (
        <section className="dcard cp-sec" data-sec="ledgerpay">
          <div className="dcard-h">
            <span className="dp-ico t-green">
              <Icon name="dollar" size={18} stroke={2} />
            </span>
            {pmPlans.length || pmFees.length ? (paidTo.length ? "Fees and payments" : "Project manager fees") : "Payments"}
            <span className="dcard-r">
              {fmt([...pmFees, ...paidTo].filter((l) => !l.unpaid).reduce((s, l) => s + l.amount, 0))} paid
              {pmLeft > 0 ? ` · ${fmt(pmLeft)} of the fee to go` : ""}
            </span>
          </div>
          <div className="cp-rows">
            {pmPlans.map((l, i) => (
              <div key={"f" + i} className="cp-row pay">
                {proj(l.p, "expenses")}
                <span className="cp-kind">Project manager fee</span>
                <span className="cp-sub">{l.fee - l.paid > 0 ? `${fmt(l.paid)} paid, ${fmt(l.fee - l.paid)} to go` : "Paid in full"}</span>
                <b className="cp-amt">{fmt(l.fee)}</b>
                <span className={"cp-st " + (l.fee - l.paid > 0 ? "" : "ok")}>{l.fee - l.paid > 0 ? `${Math.round((l.paid / l.fee) * 100)}% paid` : "Done"}</span>
              </div>
            ))}
            {[...pmFees, ...paidTo]
              .sort((a, b) => String(b.date).localeCompare(String(a.date)))
              .map((l, i) => (
                <div key={"l" + i} className="cp-row pay">
                  {proj(l.p, "expenses")}
                  <span className="cp-kind">{l.t === "pmfee" ? "Project manager fee" : l.cat || "Payment"}</span>
                  <span className="cp-sub">{l.label.replace(/^Project manager( \([^)]*\))?: /, "")}</span>
                  <b className="cp-amt">{fmt(l.amount)}</b>
                  <span className={"cp-st " + (l.unpaid ? "" : "ok")}>{l.unpaid ? "Not paid yet" : l.date ? `Paid ${fmtDate(l.date)}` : "Paid"}</span>
                  {l.file ? cpOpen(l) : <span className="cp-open none" />}
                </div>
              ))}
          </div>
        </section>
      )}
      {(agreements.length > 0 || bids.length > 0) && (
        <section className="dcard cp-sec" data-sec="agreements">
          <div className="dcard-h">
            <span className="dp-ico t-orange">
              <Icon name="contract" size={18} stroke={2} />
            </span>
            Agreements and bids
            <span className="dcard-r">{agreements.length + bids.length}</span>
          </div>
          <div className="cp-rows">
            {[...agreements, ...bids].map((l, i) => (
              <div key={i} className="cp-row doc2">
                {proj(l.p, l.t === "agreement" ? "liens" : "overview")}
                <span className="cp-kind">{l.t === "agreement" ? "Contractor agreement" : "Bid / scope of work"}</span>
                <b className="cp-name">{l.name}</b>
                <b className="cp-amt">{l.total ? fmt(l.total) : ""}</b>
                <span className="cp-date">{l.date ? fmtDate(l.date) : ""}</span>
                {cpOpen(l)}
              </div>
            ))}
          </div>
        </section>
      )}
      {invoices.length > 0 && (
        <section className="dcard cp-sec" data-sec="invoices">
          <div className="dcard-h">
            <span className="dp-ico t-teal">
              <Icon name="receipt" size={18} stroke={2} />
            </span>
            Invoices
            <span className="dcard-r">{fmt(invTotal)}</span>
          </div>
          <div className="cp-rows">
            {invoices.map((l, i) => (
              <div key={i} className="cp-row inv">
                {proj(l.p, "expenses")}
                <span className="cp-sub">{l.label}</span>
                <span className="cp-date">{l.date ? fmtDate(l.date) : ""}</span>
                <b className="cp-amt">{fmt(l.amount)}</b>
                {cpOpen(l)}
              </div>
            ))}
          </div>
        </section>
      )}
      {dealDocs.length > 0 && (
        <section className="dcard cp-sec" data-sec="dealdocs">
          <div className="dcard-h">
            <span className="dp-ico t-gray">
              <Icon name="folder" size={18} stroke={2} />
            </span>
            Documents on projects
            <span className="dcard-r">{dealDocs.length}</span>
          </div>
          <div className="cp-rows">
            {dealDocs.map((l, i) => (
              <div key={i} className="cp-row doc2">
                {proj(l.p, "expenses")}
                <span className="cp-kind">{l.kind || "Document"}</span>
                <b className="cp-name">{l.name}</b>
                <span />
                <span className="cp-date">{l.date ? fmtDate(l.date) : ""}</span>
                {cpOpen(l)}
              </div>
            ))}
          </div>
        </section>
      )}
      {nothing && !busy && (
        <section className="dcard ct-none cp-nothing">
          Nothing on the projects with {ctLabel(c)} yet. Lien waivers, payments, agreements, invoices and documents tagged with them show up here on their own.
        </section>
      )}
      {busy && <div className="ct-none">Reading the projects… {busy.done} of {busy.total}</div>}
    </div>
  );
}

// ---------- v87: what a save of the team's contacts changed, for the activity log ----------
const CT_FIELD_LABEL = { role: "role", roles: "roles", name: "name", company: "company", phone: "phone", email: "email", email2: "secondary email", website: "website", linkedin: "LinkedIn", facebook: "Facebook", photo: "photo", notes: "notes" };
function dirChanges(a, b) {
  const out = [];
  const A = new Map((a || []).map((c) => [c.id, c]));
  const Bm = new Map((b || []).map((c) => [c.id, c]));
  const merged = new Set(); // v157: a merge (and its undo) is one line, not a card removed and another one changed
  Bm.forEach((c, id) => {
    if (A.has(id)) return;
    const k = [...A.values()].find((x) => ctIdIs(x, id));
    if (k) merged.add(k.id);
    out.push({ k: `ct:${id}${k ? ":merge" : ""}`, op: k ? "edit" : "add", label: "Team contacts", desc: ctLabel(c), text: `Team contacts: ${k ? `${ctLabel(c)} and ${ctLabel(k)} are two contacts again` : `added ${ctLabel(c)}`}` });
  });
  A.forEach((c, id) => {
    if (Bm.has(id)) return;
    const k = [...Bm.values()].find((x) => ctIdIs(x, id));
    if (k) merged.add(k.id);
    out.push({ k: `ct:${id}${k ? ":merge" : ""}`, op: k ? "edit" : "del", label: "Team contacts", desc: ctLabel(c), text: `Team contacts: ${k ? `merged ${ctLabel(c)} into ${ctLabel(k)}` : `removed ${ctLabel(c)}`}` });
  });
  Bm.forEach((c, id) => {
    const o = A.get(id);
    if (!o || syncSame(o, c) || merged.has(id)) return;
    const who = ctLabel(c);
    const joined = (c.aka || []).filter((x) => !(o.aka || []).some((y) => syncSame(x, y)));
    if (joined.length && !(c.was || []).some((x) => !(o.was || []).includes(x))) {
      const g = joined.find((x) => ctNorm(ctLabel(x)) !== ctNorm(ctLabel(o))) || joined[0];
      return void out.push({ k: `ct:${id}:m`, op: "edit", label: "Team contacts", desc: who, text: `Team contacts: joined ${ctLabel(g)} to ${who}` });
    }
    const f = Object.keys(CT_FIELD_LABEL).filter((k) => String(o[k] || "") !== String(c[k] || ""));
    if (f.length) out.push({ k: `ct:${id}:f`, op: "edit", label: who, desc: who, text: `${who}: ${f.map((k) => CT_FIELD_LABEL[k]).join(", ")} updated` });
    const od = new Map((o.docs || []).map((d) => [d.id, d]));
    const nd = new Map((c.docs || []).map((d) => [d.id, d]));
    nd.forEach((d, did) => {
      const p = od.get(did);
      if (!p) out.push({ k: `ct:${id}:d:${did}`, op: "add", label: who, desc: `${d.kind} (${d.name})`, text: `${who}: added ${d.kind} (${d.name})` });
      else if ((p.expires || "") !== (d.expires || "")) out.push({ k: `ct:${id}:d:${did}`, op: "edit", label: who, desc: d.kind, text: `${who}: ${d.kind} ${d.expires ? `expires ${fmtDate(d.expires)}` : "no expiry date"}` });
    });
    od.forEach((d, did) => {
      if (!nd.has(did)) out.push({ k: `ct:${id}:d:${did}`, op: "del", label: who, desc: `${d.kind} (${d.name})`, text: `${who}: removed ${d.kind} (${d.name})` });
    });
  });
  return out;
}

// ---------- v87: Activity — everything everyone did, across the projects and the team's contacts, newest first ----------
// rows: [{ id, ts, upd, by, text, kind, auto, changes, fid, address, st }] (fid null: the team's contacts)
const AC_PERIODS = [
  ["today", "Today", 0],
  ["7", "7 days", 7],
  ["30", "30 days", 30],
  ["all", "All", null],
];
const AC_TONES = ["teal", "violet", "amber", "blue", "green", "orange"];
// v95: what kind of thing an entry is, for the type filter. Older entries carry no type, so it's read from the text
// the app wrote (each automatic entry starts the same way); notes are what people typed, edits the saved changes.
const AC_KINDS = [
  ["note", "Notes"],
  ["stage", "Stages and offers"],
  ["money", "Money"],
  ["tasks", "Tasks and schedule"],
  ["docs", "Documents"],
  ["liens", "Lien waivers"],
  ["edit", "Edits"],
];
function acKind(r) {
  if (!r) return "other";
  if (r.kind === "edit" || r.kind === "clash") return "edit";
  if (!r.auto) return "note";
  const t = String(r.text || "").replace(/^(Undone|Redone): /, "");
  if (/lien waiver/i.test(t)) return "liens";
  if (/^(Task|Milestone|Schedule)\b/i.test(t)) return "tasks";
  if (/^(Walkthrough set|The walkthrough of|Under contract|Closed on|Listed at|List price|Sold on|Marked dead|Moved back|Restored|Rehab start|Buyer contract|Accepted offer|Offer |The seller (took|rejected) )/i.test(t)) return "stage";
  if (/^(Imported|Invoice|Draw #|Lender|Investor|Project manager|Contractor payment|Removed a duplicate|Forecast|Original (plan|underwriting))/i.test(t)) return "money";
  if (/^(Read |Work package)|photo|document|uploaded/i.test(t)) return "docs";
  return "other";
}
function ActivityScreen({ rows, names, me, busy, connected, onConnect, onOpenProject, onOpenContacts, project, cuts, onOpenLog }) {
  const [kind, setKind] = useState("all");
  const [note, setNote] = useState("");
  const [noteLink, setNoteLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [who, setWho] = useState("all");
  const [period, setPeriod] = useState("30");
  const [proj, setProj] = useState("all");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(150);
  const sub = project ? "Everything done on this project, newest first: stage changes, money, documents, tasks and the team's notes" : "Everything the team did on the projects and the contacts, newest first";
  const title = project ? "Activity log" : "Activity";
  if (!connected && !project)
    return (
      <div className="ct ac">
        <DashHead title="Activity" sub={sub} />
        <section className="dcard ct-empty">
          <b>Connect Google to see the team's activity.</b>
          {onConnect && (
            <button className="ct-btn primary" onClick={onConnect}>
              Connect Google
            </button>
          )}
        </section>
      </div>
    );
  const at = (r) => r.upd || r.ts || "";
  const all = rows.filter((r) => r && r.text && at(r)).sort((a, b) => at(b).localeCompare(at(a)));
  const people = [...new Set(all.map((r) => String(r.by || "").toLowerCase()))].filter(Boolean);
  // each person keeps one color: by their place in the team in a-to-z order (not by who acted last)
  const team = [...people].sort();
  const tone = (e) => AC_TONES[Math.max(0, team.indexOf(String(e || "").toLowerCase())) % AC_TONES.length];
  const today = todayISO();
  const p = AC_PERIODS.find((x) => x[0] === period);
  const from = p && p[2] != null ? addDaysISO(today, -p[2]) : "";
  const day = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const qq = String(q || "").trim().toLowerCase();
  const shown = all.filter(
    (r) =>
      (who === "all" || String(r.by || "").toLowerCase() === who) &&
      (kind === "all" || acKind(r) === kind) &&
      (proj === "all" || (proj === "contacts" ? !r.fid : r.fid === proj)) &&
      (!from || day(at(r)) >= from) &&
      (!qq || [r.text, r.address, ...(r.changes || []).map((c) => c.text)].some((v) => String(v || "").toLowerCase().includes(qq))),
  );
  const projects = [...new Map(all.filter((r) => r.fid).map((r) => [r.fid, r.address])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const dayLabel = (d) => (d === today ? "Today" : d === addDaysISO(today, -1) ? "Yesterday" : fmtDay(d));
  const time = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  };
  const groups = [];
  shown.slice(0, limit).forEach((r) => {
    const d = day(at(r));
    if (!groups.length || groups[groups.length - 1].d !== d) groups.push({ d, rows: [] });
    groups[groups.length - 1].rows.push(r);
  });
  const count = (e) => all.filter((r) => String(r.by || "").toLowerCase() === e && (!from || day(at(r)) >= from)).length;
  // the type chips count what the other filters leave
  const kindBase = all.filter((r) => (who === "all" || String(r.by || "").toLowerCase() === who) && (proj === "all" || (proj === "contacts" ? !r.fid : r.fid === proj)) && (!from || day(at(r)) >= from));
  const kindN = (k) => kindBase.filter((r) => acKind(r) === k).length;
  const addNote = () => {
    if (!note.trim() || !project) return;
    const l = noteLink.trim() ? (/^https?:\/\//i.test(noteLink.trim()) ? noteLink.trim() : "https://" + noteLink.trim()) : "";
    project.onAdd(note.trim(), l);
    setNote("");
    setNoteLink("");
    setShowLink(false);
  };
  return (
    <div className={"ct ac" + (project ? " ac-own" : "")}>
      {project ? <ProjHead icon="pulse" tone="gray" title={title} sub={sub} /> : <DashHead title={title} sub={sub} />}
      {project && (
        <section className="dcard ac-compose">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && addNote()}
            rows={2}
            placeholder="Site visit, contractor update, call with the title company"
            aria-label="New update"
          />
          {showLink && <input value={noteLink} onChange={(e) => setNoteLink(e.target.value)} placeholder="Photo or document link (optional)" aria-label="Link" />}
          <div className="ac-compose-acts">
            <button className="ct-btn" onClick={() => setShowLink((v) => !v)}>
              {showLink ? "Remove link" : "Add link"}
            </button>
            <button className="ct-btn primary" onClick={addNote} disabled={!note.trim()}>
              Add update
            </button>
          </div>
        </section>
      )}
      <div className="ct-bar ac-bar">
        <div className="lg-chips" role="group" aria-label="Who">
          <button className={"lg-chip" + (who === "all" ? " on" : "")} onClick={() => setWho("all")} aria-pressed={who === "all"}>
            Everyone
          </button>
          {people.map((e) => (
            <button key={e} className={"lg-chip" + (who === e ? " on" : "")} onClick={() => setWho(e)} aria-pressed={who === e} title={e}>
              {whoName(e, names)}
              {e === String(me || "").toLowerCase() ? " (you)" : ""} <em>{count(e)}</em>
            </button>
          ))}
        </div>
        <div className="lg-chips" role="group" aria-label="Period">
          {AC_PERIODS.map(([k, l]) => (
            <button key={k} className={"lg-chip" + (period === k ? " on" : "")} onClick={() => setPeriod(k)} aria-pressed={period === k}>
              {l}
            </button>
          ))}
        </div>
        {!project && (
        <select className="ac-proj" value={proj} onChange={(e) => setProj(e.target.value)} aria-label="Project">
          <option value="all">All projects and contacts</option>
          <option value="contacts">Team contacts</option>
          {projects.map(([fid, ad]) => (
            <option key={fid} value={fid}>
              {splitAddress(ad)[0]}
            </option>
          ))}
        </select>
        )}
        <span className="pf-search ct-search">
          <Icon name="search" size={15} />
          <input placeholder="Search what was done" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" />
        </span>
      </div>
      <div className="lg-chips ac-kinds" role="group" aria-label="Type">
        <button className={"lg-chip" + (kind === "all" ? " on" : "")} onClick={() => setKind("all")} aria-pressed={kind === "all"}>
          Every type <em>{kindBase.length}</em>
        </button>
        {AC_KINDS.map(([k, l]) => {
          const n = kindN(k);
          return (
            <button key={k} className={"lg-chip" + (kind === k ? " on" : "") + (n === 0 ? " zero" : "")} onClick={() => setKind(kind === k ? "all" : k)} aria-pressed={kind === k} data-kind={k}>
              {l} <em>{n}</em>
            </button>
          );
        })}
      </div>
      <section className="dcard ac-list">
        <div className="dcard-h">
          <span className="dp-ico t-gray">
            <Icon name="pulse" size={18} stroke={2} />
          </span>
          {title}
          <span className="dcard-r">{shown.length === 1 ? "1 entry" : `${shown.length} entries`}</span>
        </div>
        {shown.length === 0 && <div className="ct-none">{busy ? `Reading the projects… ${busy.done} of ${busy.total}` : all.length ? "Nothing matches these filters." : project ? "Nothing yet. Every stage change, expense, document and update on this project lands here, with who and when." : "Nothing yet. Every change on a project or a contact shows up here, with who made it and when."}</div>}
        {groups.map((g) => (
          <div key={g.d} className="ac-day">
            <div className="ac-day-h">{dayLabel(g.d)}</div>
            {g.rows.map((r) => {
              const e = String(r.by || "").toLowerCase();
              const nm = whoName(e, names);
              return (
                <div key={(r.fid || "ct") + ":" + r.id} className={"ac-row" + (r.kind === "clash" ? " clash" : "")} data-ac={r.id}>
                  <span className="ac-time">{time(at(r))}</span>
                  <span className={"ct-av ac-av t-" + tone(e)} title={r.by || ""}>
                    {nm.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="ac-what">
                    <div className="ac-line">
                      <b>{nm}</b>
                      {r.kind === "clash" && <span className="ac-tag clash">Saved at the same time</span>}
                      {!r.auto && r.kind !== "edit" && r.kind !== "clash" && <span className="ac-tag note">Note</span>}
                      <span className="ac-text">{r.text}</span>
                    </div>
                    {r.link && (
                      <a className="ac-link" href={r.link} target="_blank" rel="noopener noreferrer">
                        {r.link.replace(/^https?:\/\//, "").slice(0, 60)}
                      </a>
                    )}
                    <LogChanges e={r} />
                  </div>
                  {project ? (
                    !r.auto && r.kind !== "edit" && r.kind !== "clash" && (!r.by || e === String(me || "").toLowerCase()) ? (
                      <button className="ac-del" onClick={() => project.onDelete(r.id)} aria-label="Delete this note" title="Delete this note">
                        <Icon name="x" size={13} />
                      </button>
                    ) : (
                      <span />
                    )
                  ) : r.fid ? (
                    <button className="ct-proj ac-proj-b" style={stageVars(r.st)} onClick={() => onOpenProject(r.fid)} title={`Open ${r.address}`}>
                      {splitAddress(r.address)[0]}
                    </button>
                  ) : (
                    <button className="ct-proj ac-proj-b ac-ct" onClick={onOpenContacts} title="Open Contacts">
                      Team contacts
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {!project && period === "all" && shown.length <= limit &&
          (cuts || [])
            .filter((x) => proj === "all" || proj === x.fid)
            .map((x) => (
              <div key={x.fid} className="ac-cut">
                {splitAddress(x.address)[0]} has {plural(x.n, "older entry").replace("entrys", "entries")} that {x.n === 1 ? "isn't" : "aren't"} listed here.{" "}
                <button className="link-btn" onClick={() => onOpenLog(x.fid)}>
                  Open its own Activity log
                </button>
              </div>
            ))}
        {shown.length > limit && (
          <div className="ac-more">
            <button className="ct-btn" onClick={() => setLimit((n) => n + 150)}>
              Show more ({shown.length - limit} older)
            </button>
          </div>
        )}
      </section>
      {busy && shown.length > 0 && <div className="ct-none">Reading the projects… {busy.done} of {busy.total}</div>}
    </div>
  );
}
