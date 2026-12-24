// v72–v73: Lien waivers. The rules (which waivers each payment to the contractor needs), the documents and their
// fingerprint, the PDF, the tasks; and the tab: set up from the team defaults, parties, payments, e-signature
// through the n8n signing service (mocked), filing the signed PDF in Drive, paper uploads,
// paying with and without the waivers, team settings.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(C);
vm.runInContext(code + ";this.__g={sha256,lwRequired,lwView,lwDoc,lwTasks,lwPdfBuild,lwPayNeeds,dealTasks};", C);
const { sha256, lwRequired, lwView, lwDoc, lwTasks, lwPdfBuild } = C.__g;

// a stand-in for jsPDF: records what is written
const pdfs = [];
function FakePdf() {
  const texts = [],
    images = [];
  const api = {
    texts,
    images,
    setFont() {},
    setFontSize() {},
    setTextColor() {},
    setFillColor() {},
    setDrawColor() {},
    rect() {},
    line() {},
    addPage: () => texts.push("--page--"),
    splitTextToSize: (s) => [String(s)],
    text: (s) => texts.push(String(s)),
    addImage: (d) => images.push(d),
    output: () => ({ size: 100, arrayBuffer: async () => new TextEncoder().encode("%PDF " + texts.join("\n")).buffer }),
    save: (n) => (api.savedAs = n),
  };
  pdfs.push(api);
  return api;
}

console.log("1. The fingerprint and the rules");
assert(sha256("abc") === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" && sha256("") === "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "SHA-256 (standard test vectors)");
const L = {
  owner: "Kappa Flips LLC",
  county: "Marion",
  threshold: 1000,
  signer: { name: "Arie Bitton", email: "arie@kappainv.com" },
  parties: [
    { id: "gc", role: "contractor", company: "Marco Construction LLC", name: "Marco Lopez", email: "m@example.com" },
    { id: "el", role: "sub", company: "Bright Electric", email: "e@example.com" },
    { id: "pl", role: "sub", company: "Pipe Pros", email: "p@example.com" },
  ],
  payments: [
    { id: "p1", amount: 18000, planned: "2026-11-10", through: "2026-11-09", subs: [{ id: "s1", party: "el", amount: 6000 }, { id: "s2", party: "pl", amount: 500 }] },
    { id: "p2", amount: 24000, planned: "2026-12-01", subs: [{ id: "s3", party: "pl", amount: 3000 }] },
    { id: "p3", amount: 24000, planned: "2026-12-20", final: true, subs: [] },
  ],
  waivers: [],
};
const R = lwRequired(L);
const of = (pay, when = "before") => R.filter((r) => r.payment === pay && r.when === when).map((r) => `${r.kind}:${r.party}:${r.amount}`);
assert(of("p1").join() === "cp:gc:18000", "payment 1: the contractor's conditional waiver on it");
assert(of("p2").join() === "cp:gc:24000,up:gc:18000,up:el:6000", "payment 2: conditional on it; unconditional on payment 1 from the contractor and the electrician ($500 to the plumber is under the threshold)");
// v153: a sub with nothing more to get signs its final unconditional one before the final payment; it covers payment 2
assert(of("p3").join() === "cf:gc:24000,up:gc:24000,uf:el:6000,uf:pl:3500", "final payment: conditional final from the contractor, unconditional on payment 2, and final unconditional ones from the subs paid in full already");
assert(of("p3", "after").join() === "uf:gc:66000", "after it: the contractor's unconditional final, for everything it was paid");
{
  // the plumber still gets $2,500 of the final payment: conditional on that money only
  const Lf = { ...L, payments: L.payments.map((p) => (p.id === "p3" ? { ...p, subs: [{ id: "s4", party: "pl", amount: 2500 }] } : p)) };
  const Rf = lwRequired(Lf);
  const cf = Rf.find((r) => r.key === "cf|pl|p3");
  assert(cf && cf.amount === 2500 && cf.had === 3500 && cf.when === "before", "a sub still owed money: its conditional final is on the $2,500 it gets, not on all it was ever paid");
  assert(Rf.some((r) => r.key === "up|pl|p2" && r.payment === "p3") && Rf.some((r) => r.key === "uf|pl|final" && r.when === "after" && r.amount === 6000), "and it still waives payment 2, and signs the unconditional final afterwards, for $6,000");
  const dc = lwDoc(Lf, cf, { address: "x", state: "IN" });
  const fd = Object.fromEntries(dc.fields);
  assert(fd["Final payment"] === "$2,500" && fd["Paid before it"] === "$3,500" && /final payment from Marco Construction LLC in the sum of \$2,500/.test(dc.paras[0]) && /was paid \$3,500 before this payment and that, once this payment is received, it will have been paid in full, \$6,000 in total/.test(dc.paras[1]), "its wording: $2,500 now, $3,500 before, $6,000 in all");
  const sentUp = lwRequired({ ...L, waivers: [{ key: "up|pl|p2", status: "sent" }] });
  assert(sentUp.some((r) => r.key === "up|pl|p2"), "one that's out already stays on the list");
}
assert(of("p1", "paid").join() === "", "an unpaid payment: no unconditional on it yet");
const Lp = { ...L, payments: L.payments.map((p) => (p.id === "p1" ? { ...p, paidOn: "2026-11-10" } : p)) };
const Rp = lwRequired(Lp);
assert(
  Rp.filter((r) => r.payment === "p1" && r.when === "paid").map((r) => `${r.kind}:${r.party}:${r.amount}:${r.key}`).join() === "up:gc:18000:up|gc|p1,up:el:6000:up|el|p1" && Rp.some((r) => r.payment === "p2" && r.when === "before" && r.key === "up|gc|p1"),
  "once paid: the contractor's unconditional on it and the electrician's (v153), the same waivers payment 2 needs",
);
const Lgap = { ...L, payments: [{ ...L.payments[0], paidOn: "2026-11-10" }] };
let tkGap = lwTasks({ liens: Lgap }, "rehab", "2026-11-12");
assert(tkGap.some((x) => x.id === "lw-paid-p1" && x.label === "2 unconditional lien waivers on payment 1: not signed yet"), "paid, and no next payment yet: a task for the unconditional ones, the contractor's and the electrician's");
assert(!lwTasks({ liens: Lgap }, "rehab", "2026-11-11").some((x) => x.id === "lw-paid-p1"), "the day after paying: not yet (they sign once the money arrives)");
const upSigned = (party, amount) => ({ id: "u-" + party, key: `up|${party}|p1`, kind: "up", party, amount, status: "complete" });
tkGap = lwTasks({ liens: { ...Lgap, waivers: [upSigned("el", 6000)] } }, "rehab", "2026-11-12");
assert(tkGap.some((x) => x.id === "lw-paid-p1" && x.label === "Unconditional lien waiver on payment 1: not signed yet"), "the electrician signed: only the contractor's is left");
tkGap = lwTasks({ liens: { ...Lgap, waivers: [upSigned("gc", 18000)] } }, "rehab", "2026-11-12");
assert(tkGap.some((x) => x.label === "Unconditional lien waiver from Bright Electric on payment 1: not signed yet"), "the contractor signed: the electrician's, by name");
tkGap = lwTasks({ liens: { ...Lgap, waivers: [upSigned("gc", 18000), upSigned("el", 6000)] } }, "rehab", "2026-11-12");
assert(!tkGap.some((x) => x.id === "lw-paid-p1"), "both signed: no task");
{
  // v153: skipped once ("Pay without them"): it stays a task after the payments that follow
  const on = (n, d) => ({ ...L.payments[n], paidOn: d });
  const two = { ...L, payments: [on(0, "2026-11-10"), on(1, "2026-12-01"), L.payments[2]] };
  const tk = lwTasks({ liens: two }, "rehab", "2026-12-05").find((x) => x.lw === "paid");
  // the plumber isn't in it: with nothing to get from the final payment, it signs the final one, asked for before that payment
  assert(tk && tk.label === "3 unconditional lien waivers on payments 1 and 2: not signed yet", "payment 1 and 2 paid without them: one task for all three, whatever was paid since");
  const near = lwTasks({ liens: two }, "rehab", "2026-12-18");
  const own = near.find((x) => x.id === "lw-pay-p3"),
    old = near.find((x) => x.lw === "paid");
  assert(own && /before payment 3: 4 of 4 not signed/.test(own.label) && old && old.label === "2 unconditional lien waivers on payment 1: not signed yet", "3 days before payment 3: payment 2's is in that task, and only payment 1's stay in this one (nothing twice)");
  const all = { ...two, payments: [two.payments[0], two.payments[1], on(2, "2026-12-20")] };
  const fin = (party, amount) => ({ id: "f-" + party, key: `uf|${party}|final`, kind: "uf", party, amount, status: "complete" });
  const V1 = lwView({ ...all, waivers: [fin("gc", 66000)] });
  assert(V1.filter((r) => r.party === "gc" && r.kind === "up").every((r) => r.ok && r.covered) && V1.some((r) => r.key === "up|el|p1" && !r.ok), "a signed final waiver covers its party's earlier ones; the others' stay");
  assert(!lwTasks({ liens: { ...all, waivers: [fin("gc", 66000), fin("el", 6000), fin("pl", 3500)] } }, "rehab", "2026-12-28").length, "all final ones signed: nothing left to do");
}
let V = lwView({ ...L, waivers: [{ id: "w1", key: "cp|gc|p1", kind: "cp", party: "gc", amount: 18000, status: "complete" }] });
assert(V.find((r) => r.key === "cp|gc|p1").ok, "a signed waiver for the amount: done");
V = lwView({ ...L, waivers: [{ id: "w1", key: "cp|gc|p1", kind: "cp", party: "gc", amount: 17000, status: "complete" }] });
assert(!V.find((r) => r.key === "cp|gc|p1").ok && V.find((r) => r.key === "cp|gc|p1").changed, "signed for a different amount: not done, flagged");
// v80: Work through changed after the waiver went out
const vr = (Lx, key) => lwView(Lx).find((r) => r.key === key);
const signedW = (key, kind, amount, through) => ({ id: "w-" + key, key, kind, party: "gc", amount, through, status: "complete" });
let x = vr({ ...L, waivers: [signedW("cp|gc|p1", "cp", 18000, "2026-11-09")] }, "cp|gc|p1");
assert(x.ok && !x.changed, "signed through the date typed in Work through: done");
x = vr({ ...L, waivers: [signedW("cp|gc|p1", "cp", 18000, "2026-11-05")] }, "cp|gc|p1");
assert(!x.ok && x.changed && x.chDate && !x.chAmount, "Work through changed since it was signed: not done, flagged as a date change");
x = vr({ ...L, waivers: [signedW("cp|gc|p1", "cp", 17000, "2026-11-05")] }, "cp|gc|p1");
assert(!x.ok && x.chDate && x.chAmount, "both changed: both flagged");
x = vr({ ...L, waivers: [signedW("cp|gc|p2", "cp", 24000, "2026-12-01")] }, "cp|gc|p2");
const xPaid = vr({ ...L, payments: L.payments.map((p) => (p.id === "p2" ? { ...p, paidOn: "2026-12-03" } : p)), waivers: [signedW("cp|gc|p2", "cp", 24000, "2026-12-01")] }, "cp|gc|p2");
assert(x.ok && xPaid.ok && !xPaid.changed, "Work through left empty: the planned date it went out with, then the paid date standing in, never flag it");
x = vr({ ...L, payments: L.payments.map((p) => (p.id === "p2" ? { ...p, through: "2026-11-28" } : p)), waivers: [signedW("cp|gc|p2", "cp", 24000, "")] }, "cp|gc|p2");
assert(!x.ok && x.chDate, "sent with no work-through date, and one typed since: flagged");
x = vr({ ...L, waivers: [{ id: "old", key: "cp|gc|p1", kind: "cp", party: "gc", amount: 18000, status: "complete" }] }, "cp|gc|p1");
assert(x.ok, "a waiver saved without its date (older files): not flagged");
x = vr({ ...L, payments: L.payments.map((p) => (p.id === "p3" ? { ...p, through: "2026-12-19" } : p)), waivers: [signedW("cf|gc|p3", "cf", 24000, "2026-12-20")] }, "cf|gc|p3");
assert(x.ok, "a final waiver doesn't print the date: not flagged");
x = vr({ ...L, payments: L.payments.map((p) => (p.id === "p1" ? { ...p, through: "2026-11-12" } : p)), waivers: [{ ...signedW("up|el|p1", "up", 6000, "2026-11-09"), party: "el" }] }, "up|el|p1");
assert(!x.ok && x.chDate && x.payment === "p2", "a sub's unconditional on payment 1, needed before payment 2: payment 1's Work through is what counts");

console.log("2. The documents");
const doc = lwDoc(L, R.find((r) => r.key === "up|el|p1"), { address: "4623 Carrollton Ave, Indianapolis, IN 46205", state: "IN" });
assert(doc.title === "Unconditional Waiver and Release on Progress Payment" && doc.hash === sha256(JSON.stringify({ title: doc.title, notice: doc.notice, fields: doc.fields, paras: doc.paras })), "the title, and the fingerprint of exactly what is shown");
const F = Object.fromEntries(doc.fields);
assert(F.Owner === "Kappa Flips LLC" && F.Claimant === "Bright Electric" && F["Paid by"] === "Marco Construction LLC" && F.Payment === "$6,000" && F.State === "Indiana" && !("County and state" in F) && !Object.values(F).some((v) => /Marion|County/.test(v)) && F["Covers work through"] === "11/09/2026", "the fields: owner, claimant, paid by the contractor, $6,000, the state only (a county on file isn't printed), through 11/09/2026");
assert(/has received a progress payment from Marco Construction LLC in the sum of \$6,000/.test(doc.paras[0]) && /has been paid for that work/.test(doc.paras[1]), "the wording: received, and its own subs and suppliers paid");
const fin = lwDoc(L, R.find((r) => r.key === "uf|gc|final"), { address: "x", state: "IN" });
assert(fin.title === "Unconditional Waiver and Release on Final Payment" && Object.fromEntries(fin.fields)["Total paid"] === "$66,000" && Object.fromEntries(fin.fields)["Disputed claims"] === "None", "the final unconditional: total paid, disputed claims");
let pdf = lwPdfBuild(FakePdf, doc, { claimant: null, claimantCompany: "Bright Electric", ref: "", logo: "data:image/png;base64,LOGO" });
assert(pdf.images[0] === "data:image/png;base64,LOGO" && pdf.texts[0] === doc.title && pdf.texts.includes("CLAIMANT") && !pdf.texts.some((x) => /OWNER/.test(x) && /RECEIVED/.test(x)) && !pdf.texts.some((x) => /Signed electronically/.test(x)), "the PDF to sign on paper: Kappa's logo on top, a line for the claimant only");
pdf = lwPdfBuild(FakePdf, doc, { claimant: { company: "Bright Electric", name: "Dana Volt", title: "Owner", at: "2026-11-20T15:04:00Z", sig: "", email: "e@example.com", ip: "203.0.113.7", ua: "Safari" }, ref: "tok1", esign: true, logo: "" });
assert(pdf.texts.includes("/s/ Dana Volt") && pdf.texts.some((x) => /Signed electronically by Dana Volt \(e@example\.com\) on 2026-11-20 15:04 UTC from IP 203\.0\.113\.7/.test(x)) && pdf.texts.some((x) => x.includes(doc.hash)), "e-signed with a typed name: /s/ Dana Volt, the audit line, the fingerprint");

console.log("3. Tasks");
const mg = { liens: { ...L, waivers: [{ id: "w9", key: "cp|gc|p1", kind: "cp", party: "gc", amount: 18000, status: "signed", signedAt: "2026-11-08T10:00:00Z" }] } };
let tk = lwTasks({ liens: L }, "rehab", "2026-11-06");
assert(!tk.some((x) => x.id === "lw-pay-p1"), "4 days before the payment: no task yet (v84: 3 days, was 10)");
tk = lwTasks({ liens: L }, "rehab", "2026-11-07");
assert(tk.some((x) => x.id === "lw-pay-p1" && x.due === "2026-11-10" && x.at === "2026-11-07" && /before payment 1: 1 of 1 not signed/.test(x.label)) && !tk.some((x) => x.id === "lw-pay-p2"), "3 days before, with a waiver missing: a task; the later one waits");
tk = lwTasks(mg, "rehab", "2026-11-07");
assert(!tk.some((x) => x.id === "lw-pay-p1") && !tk.some((x) => /Sign for Kappa/.test(x.label)), "once the contractor signed: no task for the payment, and nothing for Kappa to sign");
assert(lwTasks({}, "rehab", "2026-11-05").length === 0 && lwTasks(mg, "analyzing", "2026-11-05").length === 0, "no lien waivers, or a deal in analysis: none");

// ---------- the app ----------
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const deal = {
  address: "4623 Lien Ave, Indianapolis, IN 46205", sqft: 1300, holdMonths: 5, arv: 300000, purchase: 140000, repairs: [], useRepairBuilder: false, manualRepair: 80000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "rehab",
  mgmt: { closing: { date: day(-30), price: 140000 }, rehab: { startDate: day(-25) }, contacts: [{ role: "Contractor", name: "Marco Lopez", company: "Marco Construction LLC", phone: "", email: "m@example.com" }] },
};
const N8N = "https://kappa.app.n8n.cloud/webhook/kappa-lien-waivers";
const KEY = "k3y";
const lienCfg = { url: N8N, key: KEY, owner: "Kappa Flips LLC", threshold: 1000, signer: { name: "Arie Bitton", email: "arie@kappainv.com" } };

(async () => {
  const drive = makeDrive();
  const fid = drive.add("4623 Lien Ave, Indianapolis, IN 46205.json", deal);
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f", lienCfg } });
  const { doc: d, win, click, btn, setVal, settle, sleep, nav } = t;
  win.jspdf = { jsPDF: FakePdf };
  // the n8n signing service
  const store = {},
    calls = [];
  const orig = win.fetch;
  win.fetch = async (url, opts) => {
    if (String(url) !== N8N) return orig(url, opts);
    const b = JSON.parse(opts.body);
    calls.push({ ...b, key: opts.headers["X-Kappa-Key"] });
    const ok = (j) => ({ ok: true, status: 200, json: async () => j });
    if (opts.headers["X-Kappa-Key"] !== KEY) return { ok: false, status: 401, json: async () => ({ ok: false }) };
    if (b.action === "request") return (store[b.token] = { ...b, status: "sent" }), ok({ ok: true });
    if (b.action === "void") return (store[b.token] && (store[b.token].status = "void"), ok({ ok: true }));
    if (b.action === "remind") return ok({ ok: true });
    if (b.action === "status") return ok({ ok: true, items: b.tokens.filter((x) => store[x]).map((x) => ({ token: x, ...store[x] })) });
    return ok({ ok: false, error: "unknown action" });
  };
  const saved = () => JSON.parse(drive.files[fid].content);
  const blur = async (el) => {
    el.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true }));
    await settle(3);
  };
  const type = async (el, v) => {
    await setVal(el, v);
    await blur(el);
  };
  const LW = () => d.querySelector(".lw");
  const pay = (i) => LW().querySelectorAll(".lw-pay")[i];
  const row = (key) => LW().querySelector(`.lw-w[data-key="${key}"]`);
  const keyOf = (i, kind, partyRe) => [...pay(i).querySelectorAll(".lw-w")].find((r) => r.dataset.key.startsWith(kind + "|") && partyRe.test(r.querySelector(".lw-w-who b").textContent)).dataset.key;

  console.log("4. Set up from the team defaults");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Lien Ave")));
  await sleep(30);
  await settle(8);
  assert([...d.querySelectorAll(".ptabs button")].some((b) => b.textContent === "Lien waivers"), "a Lien waivers tab");
  await click(nav(/^Lien waivers/));
  await click(btn("Set up lien waivers", LW()));
  assert(LW().querySelector('[aria-label="Owner of record"]').value === "Kappa Flips LLC" && /Arie Bitton/.test(LW().querySelector(".lw-signer").textContent) && /On: sent by email/.test(LW().textContent), "set up: the team's owner LLC, sent by Arie, e-signature on");
  const pr = () => [...LW().querySelectorAll(".lw-pr")];
  assert(pr().length === 1 && pr()[0].querySelector('[aria-label="Company"]').value === "Marco Construction LLC" && pr()[0].querySelector("select").value === "contractor", "the contractor from the contacts");
  await click(btn(/Add$/, LW().querySelectorAll(".lw-card")[0]));
  await type(pr()[1].querySelector('[aria-label="Company"]'), "Bright Electric");
  await type(pr()[1].querySelector('[aria-label="Email"]'), "e@example.com");
  assert(pr()[1].querySelector("select").value === "sub", "a subcontractor added");

  console.log("5. Payments and what they need");
  await click(btn(/Payment$/, LW().querySelectorAll(".lw-card")[1]));
  await click(btn(/Payment$/, LW().querySelectorAll(".lw-card")[1]));
  assert(/no amount yet/.test(pay(0).textContent) && ![...pay(0).querySelectorAll("button")].some((b) => /^Send/.test(b.textContent)), "a payment with no amount: its waiver can't be sent yet");
  await type(pay(0).querySelector('[aria-label="Payment amount"]'), "18000");
  await setVal(pay(0).querySelector('[aria-label="Planned date"]'), day(3));
  await type(pay(1).querySelector('[aria-label="Payment amount"]'), "24000");
  await click(btn(/Sub or supplier paid from payment 1/, pay(0)));
  await setVal(pay(0).querySelector(".lw-subrow select"), pr()[1].dataset.party);
  await type(pay(0).querySelector('[aria-label="Amount paid to them"]'), "6000");
  // v110: each waiver once, under the payment it covers; what payment 2 needs on payment 1 is listed under it
  assert(
    pay(0).querySelectorAll(".lw-w").length === 1 &&
      pay(1).querySelectorAll(".lw-w").length === 1 &&
      /Also needed before paying it: Marco Construction LLC's unconditional waiver on payment 1, not requested; Bright Electric's unconditional waiver on payment 1, not requested\./.test(pay(1).textContent),
    "payment 1 needs 1 waiver; payment 2 its own, and the contractor's and the electrician's on payment 1, listed under it",
  );
  const now = () => LW().querySelector(".lw-now");
  assert(now() && /Do now/.test(now().textContent) && /Before payment 1/.test(now().textContent) && /0 of 1 signed/.test(now().textContent) && now().querySelectorAll(".lw-now-w").length === 1, "Do now: payment 1, 0 of 1 signed");
  assert(pay(0).querySelector(".lw-ps-k.k1").textContent === "Not requested" && /1 of 1 missing/.test(pay(0).querySelector(".lw-pay-st").textContent) && pay(1).querySelector(".lw-ps-k.k1").textContent === "Not yet", "the rows: payment 1 next, its conditional waiver not requested; payment 2's not yet");
  const tipOf = (input) => {
    const l = input && input.closest("label.lw-tip");
    return (l && l.getAttribute("data-tip")) || "";
  };
  const tPlanned = tipOf(pay(0).querySelector('[aria-label="Planned date"]')),
    tThrough = tipOf(pay(0).querySelector('[aria-label="Work through"]'));
  assert(/expect to pay/.test(tPlanned) && /isn't printed on the waiver/.test(tPlanned) && /3 days before/.test(tPlanned) && /reminder in Tasks/.test(tPlanned), "hovering Planned explains it: when you expect to pay, not in the waiver, the task 3 days before");
  assert(/last day of work this payment covers/.test(tThrough) && /printed on the waiver/.test(tThrough) && /claim \(lien\) on the house/.test(tThrough) && /must be sent again/.test(tThrough), "hovering Work through explains it: the date printed in the waivers, set before sending");

  console.log("6. Send for e-signature; it comes back signed");
  const k1 = keyOf(0, "cp", /Marco/);
  await click(btn("Send", row(k1)));
  await settle(4);
  const req = calls.find((c) => c.action === "request");
  assert(req && req.key === KEY && req.to === "m@example.com" && req.doc.title === "Conditional Waiver and Release on Progress Payment" && req.hash === sha256(JSON.stringify({ title: req.doc.title, notice: req.doc.notice, fields: req.doc.fields, paras: req.doc.paras })), "sent to the contractor: the document and its fingerprint");
  assert(req.link === `https://ariebitton-sys.github.io/deal-breaker/sign.html#t=${req.token}&a=${encodeURIComponent(N8N)}` && req.notify === "arie@kappainv.com", "with the signing link, and Arie to notify");
  assert(/^Sent /.test(row(k1).querySelector(".lw-st").textContent) && row(k1).querySelector(".lw-a") && btn("Remind", row(k1)), "status: Sent; Remind and Copy link offered");
  Object.assign(store[req.token], { status: "signed", signedAt: new Date().toISOString(), name: "Marco Lopez", title: "Owner", email: "m@example.com", ip: "203.0.113.7", ua: "Mobile Safari", signature: "data:image/png;base64,SIG" });
  await click(btn("Check for signatures", LW()));
  await sleep(30);
  await settle(8);
  const filed = Object.values(drive.files).find((f) => /lien waiver — Marco Construction LLC — Conditional \$18,000/.test(f.name));
  assert(filed && /Signed electronically by Marco Lopez \(m@example\.com\)/.test(filed.content) && !/RECEIVED ON BEHALF OF THE OWNER/.test(filed.content) && /SIG/.test(pdfs[pdfs.length - 1].images.join()) && /^data:image\/png;base64,iVBOR/.test(pdfs[pdfs.length - 1].images[0]), "the signed PDF filed in Drive: Kappa's logo, the signature and the audit line, no line for the owner");
  assert(/^Signed /.test(row(k1).querySelector(".lw-st").textContent) && !/waiting/.test(row(k1).querySelector(".lw-st").textContent) && ![...LW().querySelectorAll("button")].some((b) => /Sign for Kappa/.test(b.textContent)) && /Ready to pay/.test(pay(0).textContent), "signed: done, nothing for Kappa to sign, payment 1 is ready to pay");
  // v80: Work through changed after it was signed (it went out with the planned date standing in)
  const stOf = () => row(k1).querySelector(".lw-st").textContent;
  await setVal(pay(0).querySelector('[aria-label="Work through"]'), day(2));
  assert(/^Signed through \d\d?\/\d\d?: Work through changed$/.test(stOf()) && btn("Send again", row(k1)) && !/Ready to pay/.test(pay(0).textContent), "Work through changed after signing: flagged with the date it was signed through, Send again offered, payment 1 not ready");
  await setVal(pay(0).querySelector('[aria-label="Work through"]'), day(3));
  assert(/^Signed \d\d?\/\d\d?$/.test(stOf()) && /Ready to pay/.test(pay(0).textContent), "set to the date it was signed through: done again");
  await setVal(pay(0).querySelector('[aria-label="Work through"]'), day(2));
  const n0 = calls.length;
  await click(btn("Send again", row(k1)));
  await settle(4);
  const re = calls.slice(n0).find((c) => c.action === "request");
  const us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
  assert(re && re.token !== req.token && Object.fromEntries(re.doc.fields)["Covers work through"] === us(day(2)) && /^Sent /.test(stOf()) && !/changed/.test(stOf()), "Send again: a new waiver through the new date goes out");
  Object.assign(store[re.token], { status: "signed", signedAt: new Date().toISOString(), name: "Marco Lopez", title: "Owner", email: "m@example.com", ip: "203.0.113.7", ua: "Mobile Safari", signature: "data:image/png;base64,SIG" });
  await click(btn("Check for signatures", LW()));
  await sleep(30);
  await settle(8);
  assert(/^Signed \d\d?\/\d\d?$/.test(stOf()) && /Ready to pay/.test(pay(0).textContent), "signed again through the new date: done, ready to pay");
  await setVal(pay(0).querySelector('[aria-label="Work through"]'), "");
  assert(/^Signed \d\d?\/\d\d?$/.test(stOf()) && /Ready to pay/.test(pay(0).textContent), "cleared: the planned date stands in, nothing flagged");

  console.log("8. Pay, on paper, and paying without");
  await type(pay(0).querySelector('[aria-label="What this payment covers"]'), "Demo and framing");
  await click(btn("Mark paid…", pay(0)));
  assert(/For: Demo and framing/.test(d.body.textContent), "the Mark paid window says what the payment covers");
  assert(/actually paid/.test(tipOf(d.body.querySelector('[aria-label="Paid on"]'))), "hovering Paid on explains it: the day the money actually went out");
  assert(/Email Marco Construction LLC the unconditional waiver on this payment now/.test(d.body.textContent), "it offers to email the contractor's unconditional waiver at once");
  // v109: and the next payment's conditional waiver with it, ticked
  const nextBox = [...d.body.querySelectorAll(".lw-check")].find((l) => /With it, the conditional waiver for payment 2: \$24,000/.test(l.textContent));
  assert(nextBox && nextBox.querySelector("input").checked && /safe to sign now, in the same sitting/.test(d.body.textContent), "it offers the conditional waiver for payment 2 too, ticked");
  const nCalls = calls.length;
  await click(btn(/^Mark paid$/, d.body));
  await sleep(1700);
  await settle(6);
  let s = saved();
  assert(
    s.mgmt.liens.payments[0].paidOn && s.mgmt.liens.payments[0].note === "Demo and framing" && s.actuals.some((a) => a.cat === "Rehab / Construction" && a.amount === 18000 && a.label === "Marco Construction LLC: payment 1 — Demo and framing"),
    "paid: recorded, and added to Expenses with what it covers",
  );
  const p1 = s.mgmt.liens.payments[0].id;
  const upW = () => saved().mgmt.liens.waivers.filter((w) => w.kind === "up" && w.key.endsWith("|" + p1));
  const sentUp = upW().find((w) => w.status === "sent");
  assert(sentUp && calls.some((c) => c.action === "request" && c.token === sentUp.token && c.amount === 18000 && c.to === "m@example.com" && /Unconditional Waiver and Release on Progress Payment/.test(c.doc.title)), "paid: the contractor's unconditional waiver on payment 1 goes out at once");
  const both = calls.slice(nCalls).filter((c) => c.action === "request");
  assert(
    both.length === 2 && /^Unconditional lien waiver to sign: .*, \$18,000 \(payment 1\)$/.test(both[0].subject) && /^Conditional lien waiver to sign: .*, \$24,000 \(payment 2\)$/.test(both[1].subject) && /Progress Payment/.test(both[1].doc.title) && both[1].amount === 24000,
    "both go out, one after the other, each subject naming the kind and the payment",
  );
  assert(/Sent to Marco Construction LLC for signature: the unconditional waiver on payment 1 and the conditional waiver on payment 2/.test(LW().textContent), "and it says so");
  assert(/^Sent /.test(row(keyOf(1, "cp", /Marco/)).querySelector(".lw-st").textContent), "payment 2's conditional waiver: sent");
  assert(/Waivers on this payment/.test(pay(0).textContent) && !/Not requested/.test(pay(0).querySelector(`.lw-w[data-key="${sentUp.key}"]`).textContent) && pay(0).querySelector(".lw-ps-k.k2").textContent === "0 of 2 signed" && pay(0).querySelector(".lw-ps-k.k2 .lw-chip.sent"), "it shows under payment 1, once, with the electrician's: 0 of 2 signed, one waiting");
  assert(
    /Marco Construction LLC's unconditional waiver on payment 1, waiting since/.test(pay(1).textContent) && now().querySelector(`.lw-now-w[data-key="${sentUp.key}"]`) && /Before payment 2/.test(now().textContent),
    "and it's the same waiver payment 2 needs: listed under it, and on the Do now card",
  );
  await type(pay(0).querySelector('[aria-label="What this payment covers"]'), "Demo, framing and rough plumbing");
  await sleep(1700);
  await settle(6);
  s = saved();
  assert(s.actuals.filter((a) => a.amount === 18000).length === 1 && s.actuals.some((a) => a.label === "Marco Construction LLC: payment 1 — Demo, framing and rough plumbing"), "a later change follows into the Expenses line");
  await click(btn("Mark unpaid", pay(0)));
  // v150: its line in Expenses is asked about first
  const askW = () => t.modal();
  assert(askW() && /Mark payment 1 unpaid/.test(askW().textContent) && /it counts as money spent/.test(askW().textContent) && /\$18,000/.test(askW().querySelector(".lw-eline").textContent), "Mark unpaid asks about the payment's line in Expenses");
  await click(btn("Cancel", askW()));
  assert(saved().mgmt.liens.payments[0].paidOn && !askW(), "Cancel: nothing changes");
  await click(btn("Mark unpaid", pay(0)));
  await click(btn("Keep the line", askW()));
  await sleep(1700);
  await settle(6);
  assert(upW().find((w) => w.token === sentUp.token).status === "void" && calls.some((c) => c.action === "void" && c.token === sentUp.token), "marked unpaid: the unconditional waiver request is withdrawn");
  assert(!saved().mgmt.liens.payments[0].paidOn && saved().actuals.filter((a) => a.amount === 18000).length === 1, "Keep the line: it stays in Expenses");
  await click(btn("Mark paid…", pay(0)));
  assert(/Its line is already in Expenses\. It takes this date and amount/.test(d.body.textContent) && ![...d.body.querySelectorAll(".lw-check")].some((l) => /Add it to Expenses/.test(l.textContent)), "paid again: the window says its line is there already");
  await click(btn(/^Mark paid$/, d.body));
  await sleep(1700);
  await settle(6);
  assert(upW().filter((w) => w.status === "sent").length === 1 && saved().actuals.filter((a) => a.amount === 18000).length === 1, "paid again: a new request, and no second Expenses line");
  await click(btn("Mark unpaid", pay(0)));
  await click(btn("Take it off Expenses too", askW()));
  await sleep(1700);
  await settle(6);
  assert(!saved().mgmt.liens.payments[0].paidOn && !saved().actuals.some((a) => a.amount === 18000) && saved().mgmt.log.some((l) => /payment 1 marked unpaid, and its line taken off Expenses/.test(l.text)), "Take it off Expenses too: both go, and the log says so");
  await click(btn("Mark paid…", pay(0)));
  await click(btn(/^Mark paid$/, d.body));
  await sleep(1700);
  await settle(6);
  assert(saved().actuals.filter((a) => a.amount === 18000 && a.lwPay === p1).length === 1, "paid once more: one line again, tied to the payment");
  const kUp = keyOf(0, "up", /Marco/);
  const input = LW().querySelector('input[type="file"]');
  await click(btn("Upload signed", row(kUp)));
  Object.defineProperty(input, "files", { configurable: true, value: [{ name: "waiver-scan.pdf", type: "application/pdf", size: 3, arrayBuffer: async () => new Uint8Array([37, 80, 68]).buffer }] });
  input.dispatchEvent(new win.Event("change", { bubbles: true }));
  await sleep(30);
  await settle(6);
  assert(/\(uploaded\)/.test(row(kUp).querySelector(".lw-st").textContent) && Object.values(drive.files).some((f) => f.name === "waiver-scan.pdf"), "uploaded a paper copy: signed (uploaded), in Drive");
  await click(btn("Mark paid…", pay(1)));
  const warn = d.querySelector(".lw-warn");
  assert(warn && /2 waivers aren't signed yet/.test(warn.textContent) && btn(/^Mark paid$/, d.body).disabled, "2 still missing: a warning, and Mark paid is off");
  await click(warn.querySelector("input"));
  assert(!btn(/^Mark paid$/, d.body).disabled, "until 'Pay without them' is ticked");
  await click(btn(/^Cancel$/, d.body));
  await type(pay(1).querySelector('[aria-label="Payment amount"]'), "25000");
  const kCp2 = keyOf(1, "cp", /Marco/);
  assert(/Sent for \$24,000: the amount changed/.test(row(kCp2).textContent) && /\$25,000/.test(row(kCp2).textContent) && btn("Send again", row(kCp2)), "the new amount: payment 2's conditional waiver went out for $24,000, so it's flagged and Send again is offered");

  console.log("9. Tasks and team settings");
  await t.dash(/^Tasks/);
  await sleep(20);
  await settle(6);
  const lwTask = [...d.querySelectorAll(".tk-row")].find((r) => /Lien waivers before payment 2: 2 of 3 not signed/.test(r.textContent));
  assert(lwTask && /Open lien waivers/.test(lwTask.textContent) && !lwTask.querySelector('input[type="checkbox"]'), "the next payment (no date yet): a task on the board, 2 of 3 not signed, no tick box");
  await click(lwTask.querySelector(".tk-lw-link"));
  await sleep(20);
  await settle(6);
  assert(LW() && d.querySelector('.ptabs [aria-selected="true"]').textContent === "Lien waivers", "Open lien waivers: the project's tab");
  await click(btn("Team settings", LW()));
  await setVal(d.querySelector('[aria-label="Default threshold"]'), "1500");
  await click(btn("Save for the team", d.body));
  await sleep(30);
  await settle(6);
  const team = Object.values(drive.files).find((f) => f.name === "Deal Breaker team settings.json");
  assert(team && JSON.parse(team.content).liens.threshold === 1500 && JSON.parse(team.content).liens.url === N8N, "saved in the team settings file, for everyone");
  assert(!t.errors.length, "no errors " + t.errors.join(" | "));
  console.log("\nALL LIEN WAIVER TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
