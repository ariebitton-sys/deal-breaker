// v88: the rehab start. Up to v48, moving a deal to Rehab set the start to the closing day by itself; such a start is
// flagged, and can be cleared (the deal waits for the work again) or kept. Until the rehab starts, the Schedule and
// the contractor's payments tied to it count from the planned start, set on the Stages, Lien waivers and agreement
// review screens (and filled in from the agreement's start date when it prints one); with none, from today.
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
vm.runInContext(code + ";this.__g={schedOf,rehabStartAuto,rehabStartActs,gtAnchor,lwMsChoices,fmtDate,rehabClock};", C);
const G = C.__g;

const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const T0 = day(0);
const CLOSED = day(-12);
const OLD_LOG = [{ id: "l1", ts: "2026-11-19T12:17:42.567Z", by: "arie@kappainv.com", text: `Closed on ${G.fmtDate(CLOSED)} at $145,000 — rehab started`, auto: true }];
const MS = [
  { id: "m1", label: "Demo & site protection", status: "todo", dur: 5, group: "g1" },
  { id: "m2", label: "Structural, framing & subfloor", status: "todo", dur: 6, group: "g1" },
  { id: "m3", label: "Kitchen", status: "todo", dur: 8, group: "g1" },
];
const legacy = () => ({ closing: { date: CLOSED, price: 145000 }, rehab: { startDate: CLOSED, targetEnd: "", endDate: "", milestones: MS.map((x) => ({ ...x })), groups: [{ id: "g1", label: "House" }] }, log: OLD_LOG.slice() });

console.log("1. A start nobody chose");
assert(G.rehabStartAuto(legacy()), "the start is the closing day and the log has the old 'Closed on … — rehab started': flagged");
let mg = legacy();
mg.log = [{ text: `Rehab started on ${G.fmtDate(CLOSED)}, the closing day (confirmed)` }, ...mg.log];
assert(!G.rehabStartAuto(mg), "confirmed since (Rehab started on …): not flagged");
mg = legacy();
mg.rehab.startDate = day(-8);
assert(!G.rehabStartAuto(mg), "a start on another day than the closing: someone chose it");
mg = legacy();
mg.rehab.milestones[0].status = "doing";
assert(!G.rehabStartAuto(mg), "a milestone in progress: the work did start");
mg = legacy();
mg.log = [{ text: `Closed on ${G.fmtDate(CLOSED)} at $145,000, rehab started ${G.fmtDate(CLOSED)}` }];
assert(!G.rehabStartAuto(mg), "today's closing ('Work has already started' ticked, with its date): not flagged");
mg = legacy();
mg.rehab.endDate = day(-1);
assert(!G.rehabStartAuto(mg), "the rehab is finished: left alone");

console.log("2. What the dates count from");
mg = legacy();
assert(G.gtAnchor(mg, T0).from === "rehab" && G.gtAnchor(mg, T0).iso === CLOSED, "with the start: the start");
mg.rehab.startDate = "";
assert(G.gtAnchor(mg, T0).from === "today", "no start, nothing planned, closing behind us: today");
mg.rehab.sched = { start: day(7) };
assert(G.gtAnchor(mg, T0).from === "plan" && G.gtAnchor(mg, T0).iso === day(7), "a planned start: from it");
const first = (m) => G.lwMsChoices(m, T0).find((x) => x.id === "m1").date;
const workday = (iso) => { const d = new Date(iso + "T00:00"); while (d.getDay() % 6 === 0) d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const plan1 = (m) => G.schedOf(m, T0).tasks.find((k) => k.id === "m1").plan.end;
assert(first(mg) > day(7) && plan1(legacy()) < T0 && first(legacy()) === workday(T0), "Demo's finish: planned in the past from the auto start and not done, so today at the earliest (v153); after the planned start once cleared");
let box = { mgmt: legacy(), log: [] };
const acts = G.rehabStartActs(box.mgmt, (fn) => (box.mgmt = fn(box.mgmt)), (t) => box.log.push(t));
acts.unstart();
assert(box.mgmt.rehab.startDate === "" && box.log[0] === `Rehab start (${G.fmtDate(CLOSED)}) cleared: work hasn't started yet` && G.rehabClock(box.mgmt, T0).waiting, "Not started yet: the start is cleared, logged, the deal waits again");
acts.plan(day(5));
assert(box.mgmt.rehab.sched.start === day(5) && box.mgmt.rehab.groups.length === 1, "plan: the Schedule's planned start, nothing else touched");

// ---------- the app ----------
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const dealOf = (address, mgmt) => ({
  address, sqft: 1300, holdMonths: 5, arv: 415000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 128000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "rehab", mgmt,
});
const withLiens = (m) => ({
  ...m,
  contacts: [],
  liens: {
    owner: "Kappa Flips LLC", threshold: 1000, signer: null,
    parties: [{ id: "gc", role: "contractor", company: "Blue Door Remodels LLC", name: "", email: "yc@example.com", phone: "", trade: "" }],
    payments: [
      { id: "p1", amount: 8454.55, note: "House wk 1", planned: "", ms: "m1", through: "", final: false, paidOn: "", subs: [] },
      { id: "p2", amount: 8454.55, note: "House wk 2", planned: "", ms: "m2", through: "", final: false, paidOn: "", subs: [] },
    ],
    waivers: [],
  },
});
const AI = (start) => ({
  document_type: "Final construction scope and pricing with draw plans",
  contractor: "Blue Door Remodels LLC", contact_name: "", email: "yc@example.com", phone: "",
  property_address: "4623 Start Ave, Indianapolis, IN 46205",
  document_date: "", signed: false, signed_by: "", signed_date: "", total: 128000, start_date: start, completion_date: "",
  payment_terms: "House renovation ($98,000) is paid in 12 weekly progress draws.",
  packages: [
    {
      name: "House renovation", kind: "work", in_document: "included", amount: 98000, start_date: "", completion_date: "", duration_weeks: 0, starts_after: "", sections: [], options: [],
      payments: [
        { covers: "House wk 1: Mobilization and demolition", amount: 8454.55, percent: 0, due: "stage", date: "", week: 0, stage: "Demo & site protection", trigger: "When demolition is complete", final: false },
        { covers: "House wk 2: Structural repairs", amount: 8454.55, percent: 0, due: "stage", date: "", week: 0, stage: "Structural, framing & subfloor", trigger: "When the structural work is complete", final: false },
      ],
    },
  ],
});

(async () => {
  const drive = makeDrive();
  const fA = drive.add("4623 Start Ave, Indianapolis, IN 46205.json", dealOf("4623 Start Ave, Indianapolis, IN 46205", withLiens(legacy())));
  const fB = drive.add("12 Keep St, Cleveland, OH 44102.json", dealOf("12 Keep St, Cleveland, OH 44102", { ...legacy(), contacts: [] }));
  const otherStart = { ...legacy(), contacts: [], log: [] };
  otherStart.rehab.startDate = day(-3);
  const fC = drive.add("7 Oops Rd, Cleveland, OH 44102.json", dealOf("7 Oops Rd, Cleveland, OH 44102", otherStart));
  let aiStart = "";
  const anthropic = async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(AI(aiStart)) }], stop_reason: "end_turn" }) });
  const t = await boot({ drive, anthropic, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-test", lienCfg: { owner: "Kappa Flips LLC", threshold: 1000 } } });
  const { doc: d, click, btn, modal, setVal, settle, sleep, nav } = t;
  const saved = (f) => JSON.parse(drive.files[f].content);
  const save = async () => {
    await click(btn("Save deal"));
    await sleep(40);
    await settle(8);
  };
  const open = async (name) => {
    await click(nav(/^Active projects/));
    await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(name)));
    await sleep(30);
    await settle(8);
  };
  const LW = () => d.querySelector(".lw");
  const payDate = (i) => LW().querySelectorAll(".lw-pay")[i].querySelector(".lw-when-d").textContent;

  console.log("3. The deal moved to Rehab by an older version");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);
  await open("4623 Start Ave");
  let fix = d.querySelector(".start-fix");
  assert(fix && /Has the rehab started\?/.test(fix.textContent) && fix.textContent.includes(G.fmtDate(CLOSED)) && /filled in automatically/.test(fix.textContent), "the project overview asks whether the rehab really started on the closing day");
  await click(nav(/^Lien waivers/));
  assert(LW().querySelector(".start-fix") && /The dates count from the rehab start/.test(LW().querySelector(".sched-from").textContent), "Lien waivers: the same question, and the payment dates count from that start");
  assert(payDate(0) === G.fmtDate(G.lwMsChoices(saved(fA).mgmt, T0).find((x) => x.id === "m1").date) && G.lwMsChoices(saved(fA).mgmt, T0)[0].date === workday(T0) && plan1(saved(fA).mgmt) < T0, "payment 1 (when Demo is done): it should have been done already, so today at the earliest");

  console.log("4. Not started yet");
  await click(btn("Not started yet", LW()));
  await settle(6);
  assert(!d.querySelector(".start-fix"), "the question is gone");
  let sf = LW().querySelector(".sched-from");
  assert(sf.classList.contains("warn") && /There's no start date, so the dates count from today/.test(sf.textContent) && sf.querySelector('[aria-label="Planned start"]').value === "", "no start date now: the dates count from today, and it says so");
  const fromToday = (() => {
    const m = saved(fA).mgmt;
    return G.lwMsChoices({ ...m, rehab: { ...m.rehab, startDate: "" } }, T0).find((x) => x.id === "m1").date;
  })();
  assert(payDate(0) === G.fmtDate(fromToday) && fromToday > T0, "payment 1 moves to Demo's finish counted from today");
  await setVal(sf.querySelector('[aria-label="Planned start"]'), day(9));
  await settle(4);
  sf = LW().querySelector(".sched-from");
  assert(!sf.classList.contains("warn") && /count from the planned start/.test(sf.textContent), "a planned start: the dates count from it");
  await save();
  let s = saved(fA);
  const R = G.lwMsChoices(s.mgmt, T0);
  assert(s.mgmt.rehab.startDate === "" && s.mgmt.rehab.sched.start === day(9) && R.find((x) => x.id === "m1").date > day(9), "saved: no start, the planned start; Demo finishes after it");
  assert(payDate(0) === G.fmtDate(R.find((x) => x.id === "m1").date) && payDate(1) === G.fmtDate(R.find((x) => x.id === "m2").date), "both payments follow the planned start");
  assert(s.mgmt.log.some((l) => l.text === `Rehab start (${G.fmtDate(CLOSED)}) cleared: work hasn't started yet`), "the activity log says the start was cleared");

  console.log("5. Stages and Schedule");
  await t.stagePanel("Rehab");
  const wait = d.querySelector(".rehab-wait");
  assert(wait && /The rehab hasn't started/.test(wait.textContent) && wait.querySelector(".rehab-plan [aria-label=\"Planned start\"]").value === day(9) && /count from it/.test(wait.querySelector(".rehab-plan").textContent), "the Rehab section waits for the work, with the planned start");
  await click(nav(/^Schedule/));
  assert(!d.querySelector(".start-fix") && d.querySelector(".gt-sum-date").value === day(9) && /planned start/.test(d.querySelector(".gt-sum").textContent), "Schedule: the same planned start");

  console.log("6. The agreement, with no start date");
  await click(nav(/^Lien waivers/));
  await click(btn("Read SOW / contract", LW()));
  let md = modal();
  let finput = md.querySelector('input[type="file"]');
  Object.defineProperty(finput, "files", { value: [new t.win.File(["%PDF-1.4 fake"], "4623-Start-Scope-and-Pricing.pdf", { type: "application/pdf" })], configurable: true });
  finput.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await settle(4);
  await click(btn("Read the document", md));
  await sleep(60);
  await settle(10);
  md = modal();
  sf = md.querySelector(".sched-from");
  assert(sf && /The document gives no start date\./.test(sf.textContent) && sf.querySelector('[aria-label="Planned start"]').value === day(9), "the review says the agreement has no start date and shows the planned start");
  await setVal(sf.querySelector('[aria-label="Planned start"]'), day(14));
  await settle(4);
  md = modal();
  const R2 = G.lwMsChoices({ ...s.mgmt, rehab: { ...s.mgmt.rehab, sched: { start: day(14) } } }, T0);
  const row0 = md.querySelector(".sc-paytab tr[data-pay]");
  assert(row0.querySelector("select").value === "mm1" && row0.querySelector(".lw-when-d").textContent === G.fmtDate(R2.find((x) => x.id === "m1").date), "changing it there moves the tied payment's date in the review");
  await click(btn("Close", md));
  await settle(4);

  console.log("7. The agreement, with a start date and nothing planned");
  await setVal(LW().querySelector('.sched-from [aria-label="Planned start"]'), "");
  await settle(4);
  aiStart = day(20);
  await click(btn("Read SOW / contract", LW()));
  md = modal();
  finput = md.querySelector('input[type="file"]');
  Object.defineProperty(finput, "files", { value: [new t.win.File(["%PDF-1.4 fake"], "4623-Start-Agreement-Signed.pdf", { type: "application/pdf" })], configurable: true });
  finput.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await settle(4);
  await click(btn("Read the document", md));
  await sleep(60);
  await settle(10);
  md = modal();
  sf = md.querySelector(".sched-from");
  assert(sf.querySelector('[aria-label="Planned start"]').value === day(20) && /the document's start date/.test(sf.textContent) && !/gives no start date/.test(sf.textContent), "the agreement's start date is proposed as the planned start");
  // v153: only a proposal until Apply (it was saved the moment the document was read)
  assert([...md.querySelectorAll("label")].some((l) => l.textContent.includes(`Set the planned start to ${G.fmtDate(day(20))}, the document's`)), "the Apply list says it will be set");
  await click(btn("Close", md));
  await settle(4);
  await save();
  assert(!saved(fA).mgmt.rehab.sched.start, "closed without applying: nothing changed on the deal");
  await click(btn("Read SOW / contract", LW()));
  await click(btn("Open", modal()));
  await settle(6);
  md = modal();
  assert(md.querySelector('.sched-from [aria-label="Planned start"]').value === day(20), "opened again: still proposed");
  await click(btn(/^Apply$/, md));
  await settle(6);
  await save();
  assert(saved(fA).mgmt.rehab.sched.start === day(20) && saved(fA).mgmt.log.some((l) => l.text.includes(`planned start ${G.fmtDate(day(20))}`)), "applied: saved, and in the log");

  console.log("8. It did start that day");
  await open("12 Keep St");
  fix = d.querySelector(".start-fix");
  assert(fix, "the other old deal is flagged too");
  await click(btn("It started that day", fix));
  await settle(6);
  assert(!d.querySelector(".start-fix") && /Rehab day/.test(t.text()), "kept: the question is gone, the rehab clock runs from the closing day");
  await save();
  s = saved(fB);
  assert(s.mgmt.rehab.startDate === CLOSED && s.mgmt.log.some((l) => l.text === `Rehab started on ${G.fmtDate(CLOSED)}, the closing day (confirmed)`), "saved: the start stays, confirmed in the log");

  console.log("9. Undo a start marked by mistake");
  await open("7 Oops Rd");
  assert(!d.querySelector(".start-fix"), "a start someone chose isn't questioned");
  await t.stagePanel("Rehab");
  await click(btn("Not started yet?", d.querySelector(".rehab-gap")));
  await settle(6);
  assert(d.querySelector(".rehab-wait") && /The rehab hasn't started/.test(d.querySelector(".rehab-wait").textContent), "Not started yet?: the deal waits for the work again");
  await save();
  assert(saved(fC).mgmt.rehab.startDate === "", "saved: no start");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL REHAB START TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
