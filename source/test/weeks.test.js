// v89: weekly progress draws. A contractor payment can be planned "so many weeks after the start" (the start the
// Schedule counts from: the rehab start, else the planned start, else today). The agreement reader marks weekly draws
// (and finds them in readings saved before v89 from the printed condition, "work in week 3"); the review and the
// Lien waivers tab show the week and its date; the Tasks reminder and the contact screen read the same date.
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
vm.runInContext(code + ";this.__g={legacyWeek,normScope,scopeWhen,scopeOfRecord,scopePrompt,SCOPE_SCHEMA,lwResolve,lwWeekDate,lwTasks,lwOf,contactLinksOf,fmtDate,addDaysISO};", C);
const G = C.__g;

const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const T0 = day(0);

console.log("1. Which payments are weekly draws");
assert(G.legacyWeek({ due: "week", week: 3 }) === 3, "a reading from v89–v91: the reader said week 3");
assert(G.legacyWeek({ due: "milestone", trigger: "Progress invoice for completed, verified work in week 7" }) === 7, "a reading saved before v89: from the printed condition");
assert(G.legacyWeek({ due: "milestone", trigger: "Billed separately when listed work is complete and verified" }) === 0, "a draw when listed work is done (the garage): not weekly");
assert(G.legacyWeek({ due: "completion", trigger: "Due after walkthrough, week 12" }) === 0 && G.legacyWeek({ due: "milestone", final: true, trigger: "work in week 12" }) === 0, "the completion / final payment stays tied to the end of the work");
assert(G.legacyWeek({ due: "date", date: "2026-12-20", trigger: "week 2" }) === 0, "a printed date wins");
const n = G.normScope({ packages: [{ name: "House", amount: 20000, sections: [], payments: [{ covers: "House wk 1", amount: 8000, percent: 0, due: "week", week: 1, date: "", stage: "Demo", trigger: "Weekly draw", final: false }, { covers: "Final", amount: 12000, percent: 0, due: "completion", week: 0, date: "", stage: "", trigger: "After the punch list", final: true }] }] });
const np = n.packages[0].payments;
assert(np[0].week === 1 && np[0].due === "week" && np[1].week === 0, "normalized: the week kept");
assert(G.scopeWhen(np[0], "").wk === 1 && G.scopeWhen({ week: 0, date: "2026-12-21" }, "2026-12-07").wk === 2, "a weekly draw, or a printed date two weeks after the printed start: weeks after the start");
assert(/"week" when it is a draw for a numbered week/.test(G.scopePrompt([])) && G.SCOPE_SCHEMA.properties.packages.items.properties.payments.items.required.includes("week"), "the reader is asked for weekly draws");

console.log("2. The date: so many weeks after the start");
const mg = (rehab) => ({ closing: { date: day(-12) }, contract: {}, rehab: { milestones: [], ...rehab }, liens: { payments: [{ id: "p1", amount: 1000, wk: 3, planned: "", subs: [] }, { id: "p2", amount: 1000, planned: day(40), subs: [] }] } });
let m = mg({ startDate: day(-2) });
let R = G.lwResolve(G.lwOf(m), m, T0).payments;
assert(R[0].planned === G.addDaysISO(day(-2), 21) && R[1].planned === day(40), "started: start + 3 weeks; a payment on a date keeps it");
m = mg({ startDate: "", sched: { start: day(9) } });
assert(G.lwResolve(G.lwOf(m), m, T0).payments[0].planned === G.addDaysISO(day(9), 21), "not started: the planned start + 3 weeks");
m = mg({ startDate: "" });
assert(G.lwResolve(G.lwOf(m), m, T0).payments[0].planned === G.addDaysISO(T0, 21), "no start date at all: today + 3 weeks");
m = mg({ startDate: day(-19) });
m.liens.parties = [{ id: "gc", role: "contractor", company: "Your Choice Remodels LLC", email: "yc@example.com" }];
const tk = G.lwTasks(m, "rehab", T0);
assert(tk.some((x) => x.id === "lw-pay-p1" && x.due === day(2)), "the Tasks reminder for the week-3 payment, due in 2 days");
assert(G.contactLinksOf({ address: "1 A St", mgmt: m }).some((l) => l.t === "payment" && l.planned === day(2)), "the contact screen shows the same planned date");

// ---------- the app ----------
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const P = day(9); // the planned start
const MS = [
  { id: "m1", label: "Demo & site protection", status: "todo", dur: 5 },
  { id: "m2", label: "Structural, framing & subfloor", status: "todo", dur: 6 },
  { id: "m9", label: "Landscaping, fence & final punch", status: "todo", dur: 4 },
  { id: "mg", label: "Detached one-car garage", status: "todo", dur: 15 },
];
// a reading saved by v81–v88: the weekly draws were tied to milestones
const SAVED = {
  document_type: "Final construction scope and pricing with draw plans", contractor: "Your Choice Remodels LLC", contact_name: "", email: "", phone: "",
  property_address: "4623 Week Ave, Indianapolis, IN 46205", contract_date: "", contract_total: 128000, start_date: "", completion_date: "",
  payment_terms: "House renovation ($98,000) is paid in 12 weekly progress draws, with the final $5,000 due after the walkthrough and punch list.",
  payments: [
    { covers: "House wk 1: Mobilization and demolition", amount: 8454.55, percent: 0, due: "milestone", date: "", ms: "m1", trigger: "Progress invoice for completed, verified work in week 1", final: false },
    { covers: "House wk 2: Structural repairs and framing", amount: 8454.55, percent: 0, due: "milestone", date: "", ms: "m2", trigger: "Progress invoice for completed, verified work in week 2", final: false },
    { covers: "House wk 3: Subfloor and rough trades", amount: 8454.55, percent: 0, due: "milestone", date: "", ms: "m2", trigger: "Progress invoice for completed, verified work in week 3", final: false },
    { covers: "House wk 12: Final payment after walkthrough and punch list", amount: 5000, percent: 0, due: "completion", date: "", ms: "m9", trigger: "Due after walkthrough and completion of agreed punch list", final: true },
    { covers: "Garage wk 1: Site prep, slab and foundation", amount: 8500, percent: 0, due: "milestone", date: "", ms: "mg", trigger: "Billed separately when listed work is complete and verified", final: false },
  ],
};
const deal = {
  address: "4623 Week Ave, Indianapolis, IN 46205", sqft: 1300, holdMonths: 5, arv: 415000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 128000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "rehab",
  mgmt: {
    closing: { date: day(-12), price: 145000 },
    rehab: { startDate: "", targetEnd: "", endDate: "", milestones: MS, groups: [{ id: "g1", label: "House" }], sched: { start: P } },
    contacts: [],
    log: [],
    analyses: [{ id: "an1", kind: "contract", date: "2026-11-30T09:52:00Z", by: "arie@kappainv.com", fileName: "4623-Week-Ave-Revised-Scope-and-Pricing.pdf", docType: SAVED.document_type, result: SAVED, review: null, appliedAt: null }],
    liens: { owner: "Kappa Flips LLC", threshold: 1000, signer: null, parties: [{ id: "gc", role: "contractor", company: "Your Choice Remodels LLC", name: "", email: "yc@example.com", phone: "", trade: "" }], payments: [], waivers: [] },
  },
};

(async () => {
  const drive = makeDrive();
  const fid = drive.add("4623 Week Ave, Indianapolis, IN 46205.json", deal);
  const anthropic = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const t = await boot({ drive, anthropic, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-test", lienCfg: { owner: "Kappa Flips LLC", threshold: 1000 } } });
  const { doc: d, click, btn, modal, setVal, settle, sleep, nav } = t;
  const saved = () => JSON.parse(drive.files[fid].content);
  const LW = () => d.querySelector(".lw");
  const pay = (i) => LW().querySelectorAll(".lw-pay")[i];
  const wkDate = (n, from) => G.fmtDate(G.addDaysISO(from || P, 7 * n));

  console.log("3. The saved reading reopens with the weekly draws by week");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Week Ave")));
  await sleep(30);
  await settle(8);
  await click(nav(/^Lien waivers/));
  await click(btn("Read SOW / contract", LW()));
  let md = modal();
  await click(btn("Open", md));
  await settle(4);
  md = modal();
  const rows = () => [...modal().querySelectorAll(".sc-paytab tr[data-pay]")];
  const sel = (i) => rows()[i].querySelector("select");
  const chip = (i) => rows()[i].querySelector(".lw-when-d").textContent;
  assert(t.anthropicCalls.length === 0, "no new AI read");
  assert(/from before Deal Breaker kept the contractor's own sections/.test(md.textContent), "an old reading: it says reading it again gets the sections");
  assert([0, 1, 2].every((i) => sel(i).value === "wk") && rows()[2].querySelector('[aria-label="Payment 3: weeks"]').value === "3", "house weeks 1–3: Weeks after the start, week 1, 2, 3");
  assert(chip(0) === wkDate(1) && chip(1) === wkDate(2) && chip(2) === wkDate(3), "each a week apart from the planned start (no two on the same day any more)");
  assert(sel(3).value === "mm9" && sel(4).value === "mmg", "the final payment stays on the punch list; the garage draw on the garage");
  assert(/count from the planned start/.test(md.querySelector(".sched-from").textContent), "says what the weeks count from");
  await setVal(rows()[1].querySelector('[aria-label="Payment 2: weeks"]'), "4");
  assert(chip(1) === wkDate(4), "week 2 changed to 4: its date follows");
  await setVal(sel(1), "date");
  assert(rows()[1].querySelector('[aria-label="Payment 2: date"]'), "On a date: a date field instead");
  await setVal(sel(1), "wk");
  assert(rows()[1].querySelector('[aria-label="Payment 2: weeks"]').value === "2", "back to weeks: the week after the draw before it");
  await click(btn(/^Apply$/, modal()));
  await sleep(40);
  await settle(10);

  console.log("4. On the tab");
  assert(!modal() && LW().querySelectorAll(".lw-pay").length === 5, "5 payments");
  assert(pay(0).querySelector('[aria-label="Planned for"]').value === "wk" && pay(0).querySelector('[aria-label="Weeks after the start"]').value === "1" && pay(0).querySelector(".lw-when-d").textContent === wkDate(1), "payment 1: 1 week after the start, with its date");
  assert(pay(2).querySelector(".lw-when-d").textContent === wkDate(3) && pay(4).querySelector('[aria-label="Planned for"]').value === "mg", "payment 3: week 3; the garage draw still on the garage");
  assert(LW().querySelector(".sched-from") && /Planned start/.test(LW().querySelector(".sched-from").textContent), "the planned start is right there");
  await click(btn("Save deal"));
  await sleep(40);
  await settle(8);
  let s = saved();
  assert(s.mgmt.liens.payments.slice(0, 3).map((p) => p.wk).join() === "1,2,3" && s.mgmt.liens.payments[0].planned === "" && !s.mgmt.liens.payments[0].ms, "saved: the week, not a copied date");
  await setVal(pay(1).querySelector('[aria-label="Weeks after the start"]'), "5");
  assert(pay(1).querySelector(".lw-when-d").textContent === wkDate(5), "change the week on the tab: the date follows");
  assert(pay(2).querySelector(".lw-when-d").textContent === wkDate(6) && pay(0).querySelector(".lw-when-d").textContent === wkDate(1), "v128: the payment after it moves by the same weeks; the one before doesn't");
  await click(btn("Move only this one", pay(1)));
  assert(pay(1).querySelector(".lw-when-d").textContent === wkDate(5) && pay(2).querySelector(".lw-when-d").textContent === wkDate(3), "Move only this one: the later one goes back");
  await setVal(pay(1).querySelector('[aria-label="Planned for"]'), "m2");
  assert(!pay(1).querySelector('[aria-label="Weeks after the start"]') && pay(1).querySelector('[aria-label="Planned for"]').value === "m2", "tied to a milestone instead");
  await setVal(pay(1).querySelector('[aria-label="Planned for"]'), "wk");
  assert(pay(1).querySelector('[aria-label="Weeks after the start"]').value === "2", "back to weeks: the week after payment 1's");
  await setVal(LW().querySelector('.sched-from [aria-label="Planned start"]'), day(14));
  await settle(4);
  assert(pay(0).querySelector(".lw-when-d").textContent === wkDate(1, day(14)) && pay(2).querySelector(".lw-when-d").textContent === wkDate(3, day(14)), "a later planned start: every weekly date moves with it");

  console.log("5. The rehab starts");
  await t.stagePanel("Rehab");
  const wait = d.querySelector(".rehab-wait");
  await setVal(wait.querySelector('[aria-label="Rehab start date"]'), day(-1));
  await click(btn("Mark rehab started", wait));
  await settle(6);
  await click(nav(/^Lien waivers/));
  assert(pay(0).querySelector(".lw-when-d").textContent === wkDate(1, day(-1)) && /count from the rehab start/.test(LW().querySelector(".sched-from").textContent), "from the real start now");

  console.log("6. v128: moving a payment takes the later ones along (the house and then the garage, two already paid)");
  {
    const S = day(-9);
    const at = (n) => G.fmtDate(G.addDaysISO(S, 7 * n));
    const w = (id, pk, wk, x) => ({ id, pk, party: "gc", amount: 11000, note: id, planned: "", ms: "", wk, through: "", final: false, paidOn: "", subs: [], ...x });
    const pays = [
      w("h1", "house", 0, { wk: undefined, planned: S, paidOn: S, through: day(-2) }),
      w("h2", "house", 1, { paidOn: day(-2), through: day(5) }),
      w("h3", "house", 3),
      w("h4", "house", 4),
      w("h5", "house", 0, { wk: undefined, planned: day(26) }),
      w("h6", "house", 0, { wk: undefined, ms: "m9" }),
      w("h7", "house", 9, { final: true, amount: 10000 }),
      w("g1", "garage", 1),
      w("g2", "garage", 2, { final: true }),
    ];
    const cpw = { id: "w3", key: "cp|gc|h3", kind: "cp", party: "gc", payment: "h3", about: "h3", amount: 11000, through: G.addDaysISO(S, 21), pk: "house", status: "complete", via: "paper", signedAt: day(-1) + "T10:00:00Z" };
    const D2 = JSON.parse(JSON.stringify(deal));
    D2.address = "11 Move Ave, Indianapolis, IN 46205";
    D2.mgmt.analyses = [];
    D2.mgmt.rehab = { startDate: S, targetEnd: "", endDate: "", milestones: MS, groups: [{ id: "g1", label: "House" }], sched: { start: S }, packages: [{ id: "house", name: "House renovation", kind: "work", status: "open", amount: 98000, who: { company: "Your Choice Remodels LLC" } }, { id: "garage", name: "Detached garage", kind: "work", status: "open", amount: 25000, after: "house", who: { company: "Your Choice Remodels LLC" } }] };
    D2.mgmt.liens.payments = pays;
    D2.mgmt.liens.waivers = [cpw];
    const dr = makeDrive();
    const f2 = dr.add(D2.address + ".json", D2);
    const u = await boot({ drive: dr, settings: { clientId: "c", folderId: "f", lienCfg: { owner: "Kappa Flips LLC", threshold: 1000 } } });
    const X = u.doc;
    await u.click(u.btn("Connect Google", X.querySelector(".pf-empty")));
    await u.sleep(80);
    await u.settle(14);
    await u.click(u.nav(/^Active projects/));
    await u.click([...X.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("11 Move Ave")));
    await u.sleep(30);
    await u.settle(8);
    await u.click(u.nav(/^Lien waivers/));
    const R2 = (id) => X.querySelector(`.lw-pay[data-pay="${id}"]`);
    const wk = (id) => R2(id).querySelector('[aria-label="Weeks after the start"]');
    const note = (id) => ((R2(id) || X).querySelector(".lw-moved") || { textContent: "" }).textContent;
    const weeksNow = () => ["h3", "h4", "h7"].map((id) => wk(id).value).join();
    const type = async (el, v) => {
      // typing on in a field already in use: no new focus
      Object.getOwnPropertyDescriptor(u.win.HTMLInputElement.prototype, "value").set.call(el, String(v));
      el.dispatchEvent(new u.win.Event("input", { bubbles: true }));
      await u.settle(2);
    };
    assert(weeksNow() === "3,4,9" && !X.querySelector(".lw-moved"), "house: weeks 3, 4, …, final in week 9");
    await u.setVal(wk("h3"), "4");
    assert(weeksNow() === "4,5,10", "payment 3 from week 3 to 4: payment 4 to week 5, the final one to week 10");
    assert(R2("h5").querySelector('[aria-label="Planned date"]').value === G.addDaysISO(day(26), 7), "one planned on a date moves 7 days");
    assert(new RegExp(`Payment 3 moved 1 week later, to ${at(4)}\\. Payments 4, 5 and 7 moved with it\\. Detached garage starts after House renovation, so its payments moved too\\. Payment 6 follows the Schedule and didn't move\\.`).test(note("h3")), "says what moved: " + note("h3"));
    assert(R2("h3").querySelector(".k1").textContent.match(/Signed/i) && !/changed/i.test(R2("h3").textContent), "its signed conditional waiver stays signed: nothing to sign again");
    const md8 = (n) => at(n).slice(0, 5);
    assert(R2("h3").querySelector(".lw-ws").textContent.includes("through " + md8(3)) && !R2("h3").querySelector(".lw-ws").textContent.includes("through " + md8(4)), "and shows the date printed in it (week 3), not the payment's new one");
    await u.setVal(wk("h3"), "3");
    assert(weeksNow() === "3,4,9" && R2("h5").querySelector('[aria-label="Planned date"]').value === day(26), "back to week 3: the later ones come back too");
    await u.setVal(wk("h3"), "1");
    await type(wk("h3"), "12");
    assert(weeksNow() === "12,13,18" && /moved 9 weeks later/.test(note("h3")), "typing 12 (through 1): the gaps stay as they were");
    await type(wk("h3"), "4");
    assert(weeksNow() === "4,5,10", "corrected to 4");
    await u.click(u.btn("Move only this one", R2("h3")));
    assert(weeksNow() === "4,4,9" && /Payments 4, 5 and 7 stayed where they were/.test(note("h3")) && !/garage/i.test(note("h3")), "Move only this one: the rest go back");
    await u.click(u.btn("Move the later ones too", R2("h3")));
    assert(weeksNow() === "4,5,10", "and with the later ones again");
    await u.setVal(wk("h4"), "6");
    assert(weeksNow() === "4,6,11" && !R2("h3").querySelector(".lw-moved") && /Payment 4 moved 1 week later/.test(note("h4")), "then payment 4: only what comes after it; payment 3 stays");
    await u.sleep(2200);
    await u.settle(10);
    const L2 = JSON.parse(dr.files[f2].content).mgmt;
    const pv = (id) => L2.liens.payments.find((x) => x.id === id);
    assert(pv("h1").planned === S && pv("h2").wk === 1 && pv("h2").paidOn === day(-2), "the paid ones didn't move");
    assert(pv("g1").wk === 1 && pv("g2").wk === 2 && pv("h6").ms === "m9", "the garage keeps its own weeks (they count from the house's final payment)");
    assert(L2.log.some((l) => (l.changes || []).some((c) => /payment 3 \(h3\) moved from week 3 to week 4/.test(c.text))), "the Activity log says from which week to which");
    if (u.errors.length) throw new Error("page errors: " + u.errors.join(" | "));
  }

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL WEEKLY DRAW TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
