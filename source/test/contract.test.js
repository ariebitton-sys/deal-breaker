// v81: the contractor agreement → the payments in Lien waivers. Reading it (the model's answer normalized: percentages
// to dollars, the milestone each payment waits for, one final payment), a payment tied to a rehab milestone taking its
// planned date from the Schedule, and the tab: Read contract, review, apply (paid payments stay), the Tasks board.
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
vm.runInContext(code + ";this.__g={normContract,contractPrompt,lwResolve,lwMsChoices,lwMsDates,lwTasks,lwLocked,guessDocKind,docKindsFor,analysisKey,ANALYSIS_LABEL,schedOf,fmtDate};", C);
const G = C.__g;

const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const MS = [
  { id: "m1", label: "Demo & cleanout", dur: 5, status: "done", doneAt: day(-1) + "T15:00:00Z" },
  { id: "m2", label: "Plumbing rough-in", dur: 6 },
  { id: "m3", label: "Kitchen", dur: 8 },
  { id: "m4", label: "Final clean & punch list", dur: 3 },
];
const rehab = { startDate: day(-6), sched: { workdays: 5 }, milestones: MS };

console.log("1. Reading the agreement");
const AI = {
  document_type: "Construction Agreement",
  contractor: "Mauricio Construction LLC",
  contact_name: "Mauricio Lopez",
  email: "m@example.com",
  phone: "317-555-0101",
  property_address: "4623 Lien Ave, Indianapolis, IN 46205",
  contract_date: "2026-11-20",
  contract_total: 40000,
  start_date: "2026-11-23",
  completion_date: "",
  payment_terms: "10% at signing, $12,000 after plumbing rough-in, $14,000 on Dec 20, $10,000 after the final walkthrough.",
  payments: [
    { covers: "Deposit", amount: 0, percent: 10, due: "signing", date: "", milestone: "", trigger: "Upon signing", final: false },
    { covers: "Demo and rough plumbing", amount: 12000, percent: 0, due: "milestone", date: "", milestone: "plumbing rough-in", trigger: "Upon completion of plumbing rough-in", final: false },
    { covers: "Kitchen install", amount: 14000, percent: 0, due: "date", date: "2026-12-20", milestone: "", trigger: "December 20, 2026", final: false },
    { covers: "Final payment", amount: 10000, percent: 0, due: "completion", date: "", milestone: "", trigger: "After the final walkthrough", final: true },
  ],
};
const n = G.normContract(AI, MS);
assert(n.payments.length === 4 && n.payments[0].amount === 4000 && n.payments[0].percent === 10, "10% of a $40,000 contract: $4,000");
assert(n.payments[1].ms === "m2" && n.payments[1].due === "milestone", "the milestone it waits for, matched to the deal's own (any case)");
assert(n.payments[2].date === "2026-12-20" && !n.payments[2].ms, "a printed date stays a date");
assert(n.payments.map((x) => x.final).join() === "false,false,false,true" && n.email === "m@example.com" && n.contract_total === 40000, "the last payment is the final one; the contractor's email; the contract price");
const odd = G.normContract(
  {
    email: "not an email",
    contract_date: "Nov 20",
    payments: [
      { covers: "A", amount: 100, due: "whenever", date: "2026-02-30", milestone: "Roof", final: true },
      { covers: "", amount: 0, trigger: "" },
      { covers: "B", amount: 200, due: "completion", final: true },
    ],
  },
  MS,
);
assert(odd.payments.length === 2 && odd.payments[0].due === "other" && odd.payments[0].date === "" && odd.payments[0].ms === "" && !odd.payments[0].final && odd.payments[1].final, "unknown due → other; an impossible date, a milestone not on the deal, an empty row are dropped; one final payment, the last marked");
assert(odd.email === "" && odd.contract_date === "", "a malformed email or date isn't kept");
const prompt = G.contractPrompt(MS.map((x) => x.label));
assert(/- Plumbing rough-in/.test(prompt) && /copied exactly/.test(prompt) && /Never compute a date from a duration/.test(prompt), "the model gets the deal's milestones to match, and never makes up dates");
assert(/no rehab milestones yet/.test(G.contractPrompt([])), "a deal with no milestones: it's told to leave them empty");

console.log("2. A payment tied to a milestone follows the Schedule");
const mg = { rehab, liens: { payments: [{ id: "p1", amount: 4000, planned: "2026-11-20" }, { id: "p2", amount: 12000, planned: "", ms: "m2" }, { id: "p3", amount: 5000, planned: "2026-12-01", ms: "gone" }, { id: "p4", amount: 1, ms: "m1" }], waivers: [] } };
const S = G.schedOf(mg, day(0));
const end = (id) => S.tasks.find((k) => k.id === id).end;
let R = G.lwResolve(mg.liens, mg, day(0));
assert(R.payments[0].planned === "2026-11-20" && R.payments[1].planned === end("m2") && R.payments[1].msLabel === "Plumbing rough-in", "tied to Plumbing rough-in: its scheduled finish; a dated payment keeps its date");
assert(R.payments[3].planned === day(-1) && R.payments[3].msDone, "tied to a milestone already done: the day it was marked done");
assert(R.payments[2].msGone && R.payments[2].planned === "2026-12-01", "the milestone was removed: the date it had before stands, flagged");
const longer = { ...mg, rehab: { ...rehab, milestones: MS.map((x) => (x.id === "m2" ? { ...x, dur: 12 } : x)) } };
assert(G.lwResolve(mg.liens, longer, day(0)).payments[1].planned > R.payments[1].planned, "the rough-in takes longer on the Schedule: the payment moves with it");
const unset = { ...mg, rehab: { startDate: day(-6), milestones: MS.map(({ dur, ...x }) => x) } };
assert(G.lwResolve(mg.liens, unset, day(0)).payments[1].planned === "", "the Schedule isn't set up yet: no date (its defaults aren't a plan)");
assert(G.lwResolve(mg.liens, unset, day(0)).payments[3].planned === day(-1), "…but a milestone marked done still gives its day");
const ch = G.lwMsChoices(mg, day(0));
assert(ch.map((x) => x.id).join() === "m1,m2,m3,m4" && ch[1].date === end("m2") && ch[0].done, "the milestones to choose from, in Schedule order, with their dates");
// the Tasks board reads the date from the Schedule
const soon = { rehab: { ...rehab, milestones: MS.map((x) => (x.id === "m2" ? { ...x, dur: 2 } : x)) }, liens: { parties: [{ id: "gc", role: "contractor", company: "Mauricio Construction LLC" }], payments: [{ id: "q1", amount: 12000, planned: "", ms: "m2" }], waivers: [] } };
const due = G.lwResolve(soon.liens, soon, day(0)).payments[0].planned;
const tk = G.lwTasks(soon, "rehab", day(0));
assert(tk.some((x) => x.id === "lw-pay-q1" && x.due === due && x.dueSet), "a task on the board, due when the milestone is scheduled to finish");
assert(G.lwLocked({ waivers: [{ payment: "p1", status: "sent" }] }, { id: "p1" }) && G.lwLocked({ waivers: [] }, { id: "p2", paidOn: day(-1) }) && !G.lwLocked({ waivers: [{ payment: "p1", status: "void" }] }, { id: "p1" }), "a payment paid, or with waivers sent, is locked; a cancelled waiver doesn't lock it");

console.log("3. Dropping it on Expenses & Documents");
assert(G.guessDocKind("Construction Agreement - 4623 Lien.pdf", "rehab") === "contract" && G.guessDocKind("Draw schedule.pdf", "contract") === "contract", "a construction agreement or a draw schedule: read as the contractor agreement");
assert(G.guessDocKind("Purchase Agreement.pdf", "contract") !== "contract" && G.guessDocKind("Construction Agreement.pdf", "analyzing") !== "contract", "a purchase agreement isn't; and not before the deal is under contract");
assert(G.docKindsFor("rehab").some(([k]) => k === "contract") && !G.docKindsFor("analyzing").some(([k]) => k === "contract"), "offered from Under contract on");
assert(G.analysisKey({ kind: "contract" }) === "contract" && G.ANALYSIS_LABEL.contract === "Contractor agreement" && G.analysisKey({ kind: "closing", side: "buy" }) === "closing_buy" && G.analysisKey({ kind: "sow" }) === "sow", "saved readings: the agreement has its own label; statements and SOWs as before");

// ---------- the app ----------
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const deal = {
  address: "4623 Lien Ave, Indianapolis, IN 46205", sqft: 1300, holdMonths: 5, arv: 300000, purchase: 140000, repairs: [], useRepairBuilder: false, manualRepair: 40000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "rehab",
  mgmt: {
    closing: { date: day(-30), price: 140000 },
    rehab,
    contacts: [],
    liens: {
      owner: "Kappa Flips LLC", county: "", threshold: 1000, signer: null, parties: [],
      payments: [
        { id: "old1", amount: 3000, planned: day(-10), through: "", final: false, paidOn: day(-9), subs: [], note: "Early cleanout" },
        { id: "old2", amount: 0, planned: "", through: "", final: false, paidOn: "", subs: [] },
      ],
      waivers: [],
    },
  },
};

(async () => {
  const drive = makeDrive();
  const fid = drive.add("4623 Lien Ave, Indianapolis, IN 46205.json", deal);
  const anthropic = async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(AI) }], stop_reason: "end_turn" }) });
  const t = await boot({ drive, anthropic, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-test", lienCfg: { owner: "Kappa Flips LLC", threshold: 1000 } } });
  const { doc: d, click, btn, modal, setVal, settle, sleep, nav } = t;
  const saved = () => JSON.parse(drive.files[fid].content);
  const LW = () => d.querySelector(".lw");
  const pay = (i) => LW().querySelectorAll(".lw-pay")[i];

  console.log("4. Read contract");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Lien Ave")));
  await sleep(30);
  await settle(8);
  await click(nav(/^Lien waivers/));
  assert(LW().querySelectorAll(".lw-pay").length === 2 && btn("Read contract", LW()), "the Payments card has Read contract");
  await click(btn("Read contract", LW()));
  let md = modal();
  assert(/Read the payment schedule from the contractor agreement/.test(md.textContent), "the window asks for the agreement");
  const finput = md.querySelector('input[type="file"]');
  Object.defineProperty(finput, "files", { value: [new t.win.File(["%PDF-1.4 fake"], "Construction Agreement 4623.pdf", { type: "application/pdf" })], configurable: true });
  finput.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await settle(4);
  await click(btn("Read the agreement", md));
  await sleep(60);
  await settle(10);
  md = modal();
  const sent = t.anthropicCalls[t.anthropicCalls.length - 1].body;
  assert(/- Plumbing rough-in\n- Kitchen/.test(sent.messages[0].content[1].text) && sent.output_config, "the deal's milestones go with the request, in Schedule order; structured output");
  const rows = [...md.querySelectorAll("tr[data-ct]")];
  const R0 = G.lwMsChoices(saved().mgmt, day(0));
  const dateOf = (id) => R0.find((x) => x.id === id).date;
  assert(rows.length === 4 && /Payments from the contractor agreement/.test(md.textContent) && /Contract price\s*\$40,000/.test(md.textContent), "4 payments, the contract price");
  assert(rows[0].querySelector('[aria-label="Payment 1: amount"]').value === "4000" && rows[0].querySelector('[aria-label="Payment 1: planned date"]').value === "2026-11-20" && /10% of the contract · Upon signing/.test(rows[0].textContent), "the deposit: 10% → $4,000, at signing: the agreement's date");
  assert(rows[1].querySelector("select").value === "m2" && rows[1].querySelector(".lw-when-d").textContent === G.fmtDate(dateOf("m2")), "after the rough-in: tied to Plumbing rough-in, with its date from the Schedule");
  assert(rows[2].querySelector('[aria-label="Payment 3: planned date"]').value === "2026-12-20", "a printed date");
  assert(rows[3].querySelector("select").value === "m4" && rows[3].querySelector('[aria-label="Payment 4: final"]').checked, "the final payment at completion: tied to the last milestone, marked final");
  assert(!/Difference from the contract price/.test(md.textContent) && /4 payments selected\s*\$40,000/.test(md.textContent), "they add up to the contract price");
  assert(/Replace the payment with nothing sent yet/.test(md.textContent) && /1 payment is paid or has waivers sent: it stays as it is, and these come after/.test(md.textContent), "the empty payment is replaced; the paid one stays");
  const addGc = [...md.querySelectorAll("label")].find((l) => /Add Mauricio Construction LLC as the general contractor in Who can file a lien \(m@example\.com\)/.test(l.textContent));
  assert(addGc && addGc.querySelector("input").checked, "offers to add the contractor to Who can file a lien");
  // the reviewer moves the kitchen payment onto the Kitchen milestone
  await setVal(rows[2].querySelector("select"), "m3");
  assert(rows[2].querySelector(".lw-when-d").textContent === G.fmtDate(dateOf("m3")), "tie a row to another milestone: its date follows");
  await click(btn("Add 4 payments", md));
  await sleep(40);
  await settle(10);

  console.log("5. On the tab");
  assert(!modal() && LW().querySelectorAll(".lw-pay").length === 5, "the paid payment, then the 4 from the agreement");
  assert(/Paid/.test(pay(0).querySelector(".lw-pay-st").textContent), "the paid payment is untouched, first");
  assert(pay(1).querySelector('[aria-label="Planned date"]').value === "2026-11-20" && pay(1).querySelector('[aria-label="Planned for"]').value === "", "payment 2: on a date");
  assert(pay(2).querySelector('[aria-label="Planned for"]').value === "m2" && pay(2).querySelector(".lw-when-d").textContent === G.fmtDate(dateOf("m2")), "payment 3: when Plumbing rough-in is done, the date from the Schedule");
  assert(/final/.test(pay(4).querySelector("b").textContent) && pay(4).querySelector('[aria-label="Planned for"]').value === "m4", "payment 5: the final one, when the punch list is done");
  assert(/Mauricio Construction LLC/.test(LW().textContent) && [...LW().querySelectorAll("select")].some((s) => s.value === "contractor"), "the contractor is in Who can file a lien");
  await click(btn("Save deal"));
  await sleep(40);
  await settle(8);
  let s = saved();
  const P = s.mgmt.liens.payments;
  assert(P.length === 5 && P[0].id === "old1" && P[2].ms === "m2" && P[2].planned === "" && P[2].note === "Demo and rough plumbing" && P[1].amount === 4000 && P[4].final, "saved: the tie to the milestone, not a copied date; what each covers; the final payment");
  const gc = s.mgmt.liens.parties.find((p) => p.role === "contractor");
  assert(gc && gc.company === "Mauricio Construction LLC" && gc.email === "m@example.com" && gc.phone === "317-555-0101" && gc.name === "Mauricio Lopez", "the contractor with the agreement's contact, email and phone");
  const an = (s.mgmt.analyses || []).find((a) => a.kind === "contract");
  assert(an && an.appliedAt && an.result.payments.length === 4, "the reading is saved on the deal, applied");
  assert((s.mgmt.log || []).some((l) => /Added 4 payments from the contractor agreement \(Mauricio Construction LLC\) — \$40,000/.test(l.text || l.msg || l.label || JSON.stringify(l))), "the activity log says so");
  assert(Object.values(drive.files).some((f) => f.name === "Construction Agreement 4623.pdf"), "the agreement is kept with the deal's documents");

  console.log("6. Changing your mind on the tab");
  await setVal(pay(2).querySelector('[aria-label="Planned for"]'), "");
  assert(pay(2).querySelector('input[aria-label="Planned date"]').value === dateOf("m2"), "back to a date: the date it had stays, nothing jumps");
  await setVal(pay(2).querySelector('[aria-label="Planned for"]'), "m3");
  assert(pay(2).querySelector(".lw-when-d").textContent === G.fmtDate(dateOf("m3")), "tied to another milestone: its date");
  const tip = pay(2).querySelector("label.lw-tip").getAttribute("data-tip");
  assert(/tie it to a rehab milestone/.test(tip) && /follows the Schedule tab/.test(tip), "hovering Planned says it can follow the Schedule");

  console.log("7. The saved reading reopens for free");
  const before = t.anthropicCalls.length;
  await click(btn("Read contract", LW()));
  md = modal();
  assert(/Already read for this deal/.test(md.textContent) && /Contractor agreement/.test(md.textContent) && /4 payments, \$40,000, Mauricio Construction LLC/.test(md.textContent), "listed: Contractor agreement, 4 payments, $40,000, the contractor");
  await click(btn("Open", md));
  await settle(4);
  md = modal();
  assert([...md.querySelectorAll("tr[data-ct]")][2].querySelector("select").value === "m3" && t.anthropicCalls.length === before, "the review as it was applied (the kitchen payment on Kitchen), no new AI read");
  assert(/Replace the 4 payments with nothing sent yet/.test(md.textContent) && /1 payment is paid or has waivers sent: it stays/.test(md.textContent), "applying it again replaces the 4 it added (nothing sent for them yet): no duplicates; the paid one stays");
  await click(btn("Close", md));
  await settle(3);

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL CONTRACT TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
