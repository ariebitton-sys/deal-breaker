// v151: one profit on every screen, and a warning in time.
// The Forecast tab's main scenario is the deal's expected profit on the dashboards, the Overview, Expenses, the Profit
// statement and the On market panel. Until the purchase closes, and for terms nobody entered yet, the plan fills in; a
// buyer's contract sets the price and the date. After the sale there's only the actual profit, final once nothing is
// missing. A loan past its date, late tasks, a schedule past the target and an email's deadlines are on the dashboards.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const near = (a, b, e = 0.51) => Math.abs(a - b) <= e;
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, createContext() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(C);
vm.runInContext(code + ";this.__g={inputsFromState,calcDeal,gradeDeal,solvePurchaseFor,mergeMgmt,fcCtxOf,fcMain,fcPlan,fcMonths,summarizeDeal,summaryToProps,attentionFor,upcomingFor,foundDates,nextShowing,dealProfit,dealPlan,dealGrade,saleMissing,finPosition,finSpend,pmFeeFor,draftClean,fmt,fmtK};", C);
const G = C.__g;
const J = (x) => JSON.parse(JSON.stringify(x));
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (n, from) => {
  const d = from ? new Date(from + "T12:00:00") : new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
const addM = (s, n) => {
  const [y, m, d] = s.split("-").map(Number);
  return iso(new Date(y, m - 1 + n, d));
};
const T = day(0);
const txn = (o) => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0, ...((o || {})[k] || {}) }));
  return b;
};
// a plan like Kappa's own: a lender for the house, an investor for the rest, Kappa's loan for the rehab
const plan = (o) => ({
  address: "12 Plan St, Indianapolis, IN 46201", sqft: 1300, yearBuilt: 1955, holdMonths: 6, arv: 225000, purchase: 75000, repairs: [], useRepairBuilder: false, manualRepair: 75000, pm: { type: "flat", val: 3500 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.18, intRateRehab: 0.16, points: 1000, investorAuto: true, investorAmount: 1200, investorRate: 0.09, rehabFunding: "internal", purchaseLender: "lender", drawCount: 1, drawMonths: 3, drawFee: 0,
  taxAnnual: 1200, insMonthly: 120, utilGas: 50, utilWater: 25, utilElec: 25, hoaMonthly: 0, miscHold: 0, buyTxn: txn({ escrow: { on: true, val: 1200 }, transfer: { on: true, val: 0.45 } }), sellTxn: txn({ escrow: { on: true, val: 1500 }, realtor: { on: true, val: 6 } }),
  analysisDate: T, actualSale: 0, stage: "analyzing", stageHistory: [], uwBaseline: null, actuals: [], mgmt: {}, ...o,
});
const run = (d, today) => {
  const inputs = G.inputsFromState(d),
    m = G.calcDeal(inputs);
  const ctx = G.fcCtxOf({ stage: d.stage, inputs, m, mgmt: G.mergeMgmt(d.mgmt), actuals: d.actuals, uwBaseline: d.uwBaseline, grade: "", today });
  const { sc, f } = G.fcMain(ctx);
  return { sc, f, m, inputs, ctx };
};
const labels = (f) => f.notes.map((n) => n.label).join(", ");

console.log("1. Until the purchase closes, the forecast is the plan");
const under = (o, d) => plan({ stage: "contract", mgmt: { contract: { date: T, price: 75000, expectedClosing: day(30), ...o } }, ...d });
let r = run(under());
assert(near(r.f.profit, r.m.netProfit) && r.f.saleDate === addM(day(30), 6) && r.f.held === 6, `moved to Under contract: ${G.fmt(r.m.netProfit)}, as planned, and the sale six months after the closing expected (it left out the house: ${G.fmt(r.m.netProfit + 75000)} and more)`);
r = run(under({ expectedClosing: "" }));
assert(near(r.f.profit, r.m.netProfit) && r.f.saleDate === addM(T, 6), "no closing date yet: counted from today");
r = run(under({ expectedClosing: day(-4) }));
assert(near(r.f.profit, r.m.netProfit) && r.f.saleDate === addM(T, 6), "a closing date that passed: from today too");
r = run(under({}, { actuals: [{ id: 1, cat: "Acquisition", label: "Earnest money", amount: 2500, date: T, tag: "emd" }] }));
assert(near(r.f.profit, r.m.netProfit), "the earnest money on the ledger is part of the price, not on top of it");
r = run(under({ price: 70000 }));
const at70 = G.calcDeal({ ...r.inputs, purchase: 70000 }).netProfit;
assert(near(r.f.profit, at70) && r.f.buy.price === 70000 && at70 > r.m.netProfit + 5000, `signed for $5,000 less than the analysis: the contract's price counts (${G.fmt(at70)})`);

console.log("2. Bought: what nobody entered yet comes from the plan, and is named");
const bought = (more, acts) =>
  plan({
    stage: "rehab",
    mgmt: { contract: { date: day(-40), price: 75000, expectedClosing: T }, closing: { date: T, price: 75000 }, ...more },
    actuals: acts || [{ id: 1, cat: "Acquisition", label: "Purchase price", amount: 75000, date: T, tag: "purchase_price" }],
  });
r = run(bought());
assert(near(r.f.profit, r.m.netProfit, 60) && /closing costs/.test(labels(r.f)) && /investors' return/.test(labels(r.f)) && /Kappa's rehab loan/.test(labels(r.f)) && /points/.test(labels(r.f)), `bought exactly on plan: ${G.fmt(r.f.profit)} against ${G.fmt(r.m.netProfit)} (days for months); from the plan: ${labels(r.f)}`);
const stmt = [
  { id: 1, cat: "Acquisition", label: "Purchase price", amount: 75000, date: T, tag: "purchase_price" },
  { id: 2, cat: "Acquisition", label: "Closing costs from the purchase statement", amount: 900, date: T, tag: "stmt_buy" },
  { id: 3, cat: "Financing", label: "Lender fees and interest from the statement", amount: 1450, date: T, tag: "stmt_buy", items: [{ label: "Origination fee", amount: 1000 }, { label: "Daily interest charges", amount: 450 }] },
];
const s1 = run(bought({}, stmt));
assert(near(s1.f.rows.acquisition, 75900) && !/closing costs|points/.test(labels(s1.f)), "once the closing statement is read, its costs count as they are, and the points with them");
const fin = (more) => ({ financing: { lender: { kind: "lender", name: "Example Capital", note: 60000, funded: 60000, start: T, rate: 0.18, accrual: "full", dayCount: "month", maturity: "", defaultRate: 0, paidInterest: 0, fees: [{ id: "a", label: "Points", amount: 1000, paid: true }] }, ...more } });
const s2 = run(bought(fin({ investors: [{ id: "i", name: "A", amount: 17537.5, date: T, rate: 0.09, basis: "flat", paidBack: "" }] }), stmt));
assert(labels(s2.f) === "interest on Kappa's rehab loan", "the loan and the investor entered: only Kappa's own rehab loan is left from the plan, which the Financing card has no line for");
const s3 = run(bought(fin({ investors: [] }), stmt));
assert(near(s2.f.profit + 17537.5 * 0.09, s3.f.profit), "no investors, said on the Financing card: no return is added");
const k1 = run(bought({ financing: { lender: { kind: "kappa", name: "Kappa", rate: 0.16, dayCount: "365", fees: [] }, investors: [] } }, stmt));
assert(!k1.f.notes.length, "Kappa as the lender pays for everything as it's spent: nothing comes from the plan");

console.log("3. A buyer under contract");
const sc = [
  { id: "a", name: "Expected", price: 230000, saleDate: day(60), rehab: 75000, pm: 3500, extras: [], main: true },
  { id: "b", name: "Low", price: 210000, saleDate: day(90), rehab: 75000, pm: 3500, extras: [], main: false },
];
const listed = (buyer, scen) => plan({ stage: "market", mgmt: { closing: { date: day(-100), price: 75000 }, listing: { date: day(-10), price: 229000, prices: [] }, buyer: buyer || {}, scenarios: scen === undefined ? sc : scen }, actuals: stmt.map((a) => ({ ...a, date: day(-100) })) });
const b0 = run(listed()),
  b1 = run(listed({ date: T, price: 215000, expectedClosing: day(40) }));
assert(b0.f.price === 230000 && b1.f.price === 215000 && b1.f.saleDate === day(40) && b1.sc.own.price === 230000 && b1.f.profit < b0.f.profit, "the main scenario takes the contract's price and closing date (and remembers its own)");
assert(run(listed({ date: T, price: 215000, expectedClosing: "" })).f.saleDate === day(60), "a contract with no closing date: its price, and the scenario's date");
assert(run(listed({ date: T, price: 215000, expectedClosing: day(40) }, [{ ...sc[0], ownSale: true }, sc[1]])).f.price === 230000, "unlinked: the scenario keeps its own");
const b2 = run(listed({ date: T, price: 215000, expectedClosing: day(40) }, []));
assert(b2.f.price === 215000 && b2.sc.own.price === 229000, "with no saved scenarios too; before it, the list price");

console.log("4. Out of Reject, and Kappa's money");
const g = (h, p) => G.gradeDeal({ repair: 120000, holdMonths: h, netProfit: p, purchase: 75000, arv: 225000 });
assert(near(g(6, 0).clear, 33000) && near(g(8, 0).clear, 38500) && near(G.gradeDeal({ repair: 120000, holdMonths: 10, netProfit: 0, purchase: 1, arv: 1 }).clear, 60000), "60% of the target, 70% with a long hold (one grade off), 80% with a very long one");
assert(g(8, 38499).grade === "REJECT" && g(8, 38501).grade !== "REJECT" && /\$38,500 more profit needed to clear Reject/.test(g(8, 0).verdict), "at that profit the deal really leaves Reject, and the verdict says the same amount");
const heavy = (p) => G.gradeDeal({ repair: 160000, holdMonths: 8, netProfit: p, purchase: 75000, arv: 225000 });
assert(near(heavy(0).clear, 44000) && heavy(43900).grade === "REJECT" && heavy(44100).grade !== "REJECT", "with heavy construction taking one more: 80% of $55,000");
const pi = G.inputsFromState(plan({ holdMonths: 8, manualRepair: 120000, arv: 300000 }));
const walk = G.solvePurchaseFor(pi, G.gradeDeal({ repair: 120000, holdMonths: 8, netProfit: 0, purchase: 75000, arv: 300000 }).clear);
const atWalk = G.calcDeal({ ...pi, purchase: walk });
assert(G.gradeDeal({ repair: 120000, holdMonths: 8, netProfit: atWalk.netProfit, purchase: walk, arv: 300000 }).grade === "C-", "bought at the walk-away price, the deal is still a C-, not a Reject");
const mk = G.calcDeal(G.inputsFromState(plan()));
assert(mk.kappaLoan === 75000 && near(mk.kappaCash, mk.cashIn + 75000) && near(mk.cashOnCashAnnual, ((mk.netProfit / mk.kappaCash) * 12) / 6, 1e-9), `Kappa cash counts the rehab loan Kappa gives: ${G.fmt(mk.kappaCash)} (${G.fmt(mk.cashIn)} besides the loan), and the return is on all of it`);
assert(G.calcDeal(G.inputsFromState(plan({ purchaseLender: "kappa" }))).kappaLoan === 135000 && G.calcDeal(G.inputsFromState(plan({ rehabFunding: "draws" }))).kappaLoan === 0, "with the purchase loan when Kappa lends that too; none when the lender pays for the rehab");

console.log("5. The summary the dashboards read");
const active = bought(fin({}), stmt);
let s = J(G.summarizeDeal(active));
assert(s.fnp === Math.round(run(active).f.profit) && s.fgr === undefined && s.bgr === undefined && s.fd === T && s.fs === 4 && G.dealProfit(s) === s.fnp, "an active deal: the forecast's profit and the day it was worked out (v159: no grade past the analysis)");
assert(Object.keys(G.summaryToProps(s, true)).length <= 26, "and it still fits in the file's properties");
s = J(G.summarizeDeal(plan({ stage: "dead", holdMonths: 0, manualRepair: 0, mgmt: { dead: { date: T, reason: "Other", fromStage: "analyzing" } } })));
assert(s.np === undefined && G.dealProfit(s) === null && G.dealProfit({ st: "dead", gr: "—", np: 67433 }) === null, "a dead deal that was never filled in has no profit (nor one saved with a number by an older version)");
assert(G.dealProfit({ st: "sold", ap: 5, fnp: 7, np: 9 }) === 5 && G.dealProfit({ st: "rehab", fnp: 7, np: 9 }) === 7 && G.dealProfit({ st: "rehab", np: 9 }) === null && G.dealProfit({ st: "analyzing", gr: "B", np: 9 }) === 9 && G.dealPlan({ bnp: 4, np: 9 }) === 4, "sold: what it made; active: the forecast, never the analysis in its place; before that: the analysis");

console.log("6. Warnings in time");
const att = (s, t) => G.attentionFor(s, t || "2026-12-23").map((a) => `${a.lvl}: ${a.text}`).join(" | ");
const loan = bought(fin({}), stmt);
loan.mgmt.financing.lender.maturity = day(-22);
loan.mgmt.financing.lender.start = day(-200);
s = J(G.summarizeDeal(loan));
assert(s.lm === day(-22) && /^red: Loan past due: it matured 22 days ago, on /.test(att({ st: s.st, lm: s.lm }, T)), "a loan past its date: red, on every dashboard");
assert(/amber: Loan matures in 30 days/.test(att({ st: "market", lm: "2027-01-22" })) && att({ st: "market", lm: "2027-01-23" }) === "", "amber in its last 30 days, nothing before");
const up = (x, t) => G.upcomingFor([{ s: x, f: { id: "1" } }], t || "2026-12-23").map((u) => `${u.dd} ${u.label}`).join(" | ");
assert(up({ st: "market", lm: "2026-12-01" }) === "-22 Loan due back to the lender", "and on Coming up, late");
loan.mgmt.financing.lender.kind = "lender";
loan.stage = "sold";
loan.actualSale = 200000;
assert(J(G.summarizeDeal(loan)).lm === undefined, "not once it's sold");
const ms = (label, extra) => ({ id: label, label, status: "todo", budget: 0, ...extra });
const late = bought({ closing: { date: day(-40), price: 75000 }, rehab: { startDate: day(-30), targetEnd: day(-8 + 30), sched: { start: day(-30) }, milestones: [ms("Demo", { dur: 5, after: [] }), ms("Framing", { dur: 60, after: ["Demo"] })] } }, stmt);
s = J(G.summarizeDeal(late));
assert(s.tl >= 1 && s.tx > 10 && s.se > late.mgmt.rehab.targetEnd, `a rehab with a task past its day and a schedule past the target: ${s.tl} late, ${s.tx} days`);
assert(/red: The schedule ends \d+ days? after the target/.test(att(s, T)) && /amber: 1 task is \d+ days late/.test(att(s, T)), "red for the schedule, amber for the task: " + att(s, T));
assert(att({ st: "rehab", rs: "2026-12-01", tl: 5, tx: 6, rte: "2027-03-15", se: "2027-02-16" }) === "amber: 5 tasks are late, by up to 6 days", "late tasks alone: amber");
const D = (t, sent) => J(G.foundDates(t, sent || "2026-12-17")).join();
assert(D("12/29") === "2026-12-29" && D("12.16.2026 at 3:30pm") === "2026-12-16" && D("12/22/26") === "2026-12-22" && D("12/28 & 12/29 1-3pm") === "2026-12-28,2026-12-29" && D("Tuesday, Dec 29th 1-3pm") === "2026-12-29" && D("1/4") === "2027-01-04" && D("2026-12-30") === "2026-12-30", "the dates in what a wholesaler writes about visits, with the year they mean");
assert(D("Lockbox") === "" && D("Access with 24 hours notice") === "" && D("TBD") === "" && D("24/7 access") === "" && D("Vacant, call 317.555.0100") === "", "and none where there isn't one");
s = J(G.summarizeDeal(plan({ mgmt: { found: { sent: "2026-12-17", due: "2026-12-30", showing: "12/29" } } })));
assert(s.fdu === "2026-12-30" && s.fsh === "2026-12-29", "both are in the summary");
assert(att({ st: "analyzing", fdu: "2026-12-30", fsh: "2026-12-29" }, "2026-12-27") === "amber: Showing in 2 days" && att({ st: "analyzing", fdu: "2026-12-30", fsh: "2026-12-29" }, "2026-12-29") === "amber: Offers due tomorrow | amber: Showing today" && att({ st: "analyzing", fdu: "2026-12-30", fsh: "2026-12-29" }, "2026-12-31") === "", "a warning from two days before, and nothing after");
assert(att({ st: "analyzing", fdu: "2026-12-24", oa: 90000 }) === "", "no deadline warning once an offer is out");

console.log("7. What a sold deal's profit still waits for");
const sold = (acts, more) => ({ mgmt: G.mergeMgmt({ closing: { date: day(-200), price: 75000 }, sale: { date: T }, ...more }), actuals: acts, m: G.calcDeal(G.inputsFromState(plan())), inputs: G.inputsFromState(plan()) });
const miss = (x) => J(G.saleMissing(x)).map((k) => k.key).join();
const all = [...stmt, { id: 5, cat: "Financing", label: "Investor return", amount: 1500, date: T, tag: "investor_return" }, { id: 6, cat: "Selling", label: "Commission", amount: 12000, date: T }, { id: 7, cat: "Services", label: "PM", amount: 3500, date: T, tag: "pm_fee" }];
assert(miss(sold(all)) === "", "everything on the ledger: final");
assert(miss(sold(stmt)) === "selling,pm,investor", "no costs of the sale, no project manager, no investor's return: three things");
assert(miss(sold(all.map((a) => (a.id === 7 ? { ...a, amount: 1000 } : a)))) === "pm" && /\$2,500 of \$3,500/.test(G.saleMissing(sold(all.map((a) => (a.id === 7 ? { ...a, amount: 1000 } : a))))[0].text), "the project manager's balance: $2,500 of $3,500");
assert(miss(sold(all.map((a) => (a.id === 6 ? { ...a, unpaid: true } : a)))) === "unpaid", "a bill marked not paid yet");
assert(G.pmFeeFor({ scenarios: [{ id: "x", pm: 5000, main: true }] }, "sold", { pmFee: 9000 }) === 5000, "the project manager's fee stays the forecast's after the sale");

console.log("8. A blank deal after a refresh isn't unsaved work");
const blank = { address: "", arv: 0, investorAuto: true, investorAmount: 1200, mgmt: J(G.mergeMgmt({})) };
const older = J(blank);
delete older.mgmt.credits; // a version that didn't have this list yet
assert(G.draftClean({ state: { ...blank, savedAt: "x", savedBy: "y" }, baseline: JSON.stringify({ ...older, investorAmount: null }) }) && !G.draftClean({ state: { ...blank, arv: 250000 }, baseline: JSON.stringify({ ...older, investorAmount: null }) }), "a list a newer version added isn't a change; an ARV somebody typed is");

(async () => {
  const drive = makeDrive();
  const scen = [{ id: "a", name: "Careful", price: 200000, saleDate: day(120), rehab: 90000, pm: 3500, extras: [], main: true }];
  const base = (d) => {
    const inputs = G.inputsFromState(d),
      m = G.calcDeal(inputs);
    return { date: day(-60), by: "", inputs: { arv: inputs.arv, purchase: inputs.purchase, repair: m.repair, holdMonths: inputs.holdMonths }, m: { ...J(m) }, grade: G.gradeDeal({ repair: m.repair, holdMonths: inputs.holdMonths, netProfit: m.netProfit, purchase: inputs.purchase, arv: inputs.arv }).grade };
  };
  // a deal in rehab, its forecast far below the plan, with Kappa as the lender
  const rehab = bought({ closing: { date: day(-60), price: 75000 }, rehab: { startDate: day(-50), targetEnd: day(60) }, scenarios: scen, financing: { lender: { kind: "kappa", name: "Kappa internal loan", rate: 0.16, dayCount: "365", fees: [] }, investors: [{ id: "i", name: "A", amount: 15000, date: day(-60), rate: 0.09, basis: "flat", paidBack: "" }] } }, [...stmt.slice(0, 2).map((a) => ({ ...a, date: day(-60) })), { id: 9, cat: "Rehab / Construction", label: "Framing", amount: 20000, date: day(-30) }]);
  rehab.address = "4517 Number Ave, Indianapolis, IN 46205";
  rehab.uwBaseline = base(rehab);
  const fid = drive.add("4517 Number Ave, Indianapolis, IN 46205.json", rehab);
  const lead = plan({ address: "9 Email Ct, Whiteland, IN 46184", mgmt: { source: "Wholesaler", found: { sent: day(-3), due: day(1), showing: "Lockbox" } } });
  drive.add("9 Email Ct, Whiteland, IN 46184.json", lead);
  const losing = plan({ address: "5 Losing St, Akron, OH 44301", arv: 105000 });
  drive.add("5 Losing St, Akron, OH 44301.json", losing);
  drive.add("7 Unfinished Dr, Indianapolis, IN 46229.json", plan({ address: "7 Unfinished Dr, Indianapolis, IN 46229", stage: "dead", holdMonths: 0, manualRepair: 0, mgmt: { dead: { date: T, reason: "Other", fromStage: "analyzing" } } }));
  const lastYear = String(Number(T.slice(0, 4)) - 1);
  drive.add("3 Sold Rd, Parma, OH 44129.json", plan({ address: "3 Sold Rd, Parma, OH 44129", stage: "sold", actualSale: 200000, uwBaseline: base(plan()), mgmt: { closing: { date: lastYear + "-03-01", price: 75000 }, sale: { date: lastYear + "-09-01" } }, actuals: all }));
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, click, btn, settle, sleep, nav, setVal } = t;
  const until = async (f) => {
    for (let i = 0; i < 100 && !f(); i++) await sleep(40);
    return f();
  };
  const tile = (k) => [...doc.querySelectorAll(".pf-tile")].find((x) => x.querySelector(".pf-tile-b > span").textContent.startsWith(k));
  const val = (k) => tile(k).querySelector("b").textContent;
  const row = (re) => [...doc.querySelectorAll("tr.dt-row")].find((x) => re.test(x.textContent));
  const ptab = (l) => [...doc.querySelectorAll(".ptabs .ptab")].find((b) => b.textContent.startsWith(l));
  const wantF = G.fmt(run(rehab).f.profit),
    wantP = G.fmt(rehab.uwBaseline.m.netProfit);

  console.log("9. The same number on every screen");
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await until(() => row(/4517 Number/) && tile("Forecast profit") && val("Forecast profit") === wantF);
  assert(val("Forecast profit") === wantF && tile("Forecast profit").textContent.includes(`below the ${wantP} plan`), `the Overview's Forecast profit is the Forecast tab's, ${wantF}, against the ${wantP} plan`);
  assert(row(/4517 Number/).textContent.includes(wantF) && row(/4517 Number/).textContent.includes(`plan ${wantP}`), "the table: the forecast, with the plan under it");
  assert(new RegExp(`No sales yet this year, \\$[\\d,]+ in ${lastYear}`).test(tile("Realized in").textContent), "Realized: last year's sales stay beside a year with none yet");
  assert([...doc.querySelectorAll(".cu-row")].some((x) => /Offers due/.test(x.textContent) && /9 Email Ct/.test(x.textContent)) && [...doc.querySelectorAll(".att-row")].some((x) => /Offers due tomorrow/.test(x.textContent)), "an email's deadline: on Coming up, and a warning");
  const leadP = [lead, losing].map((d) => G.calcDeal(G.inputsFromState(d)).netProfit),
    leadStep = [...doc.querySelectorAll(".fn-step")].find((x) => x.querySelector(".fn-step-l").textContent === "Analyzing").querySelector("em").textContent;
  await t.dash(/^Properties/);
  assert(leadP[1] < 0 && val("Projected profit") === G.fmt(leadP[0] + leadP[1]) && leadStep === `${G.fmtK(leadP[0] + leadP[1])} forecast`, `the properties in analysis add up to the same ${G.fmt(leadP[0] + leadP[1])} on the Pipeline and on Properties, one that would lose included`);
  assert(/Offers by \d\d\/\d\d, tomorrow/.test(row(/9 Email Ct/).textContent) && /close to the target or above it/.test(tile("Grade B-").textContent), "and in the Properties table");
  await t.dash(/^Dead/);
  assert(/Not completed/.test(row(/7 Unfinished/).textContent) && !/\$\d/.test(row(/7 Unfinished/).textContent), "a dead deal with no estimate: Not completed, not a profit");
  const search = doc.querySelector(".pf-search input");
  await setVal(search, "unfinished");
  await t.dash(/^Active projects/);
  assert(doc.querySelector(".pf-search input").value === "" && row(/4517 Number/), "a search doesn't follow to another dashboard");
  assert(row(/4517 Number/).textContent.includes(wantF), "Active projects: the same profit");
  await click(row(/4517 Number/));
  await until(() => doc.querySelector(".ov-now"));
  assert(val("Forecast profit") === wantF && /\(forecast, plan \$75,000\)/.test(tile("Budget used").textContent), "the project's Overview, and whose budget the rehab is measured against");
  await click(ptab("Flip analysis"));
  assert(doc.querySelector(".baseline").textContent.includes(`The deal's forecast is ${wantF} (Careful)`) && !/current forecast/.test(doc.querySelector(".baseline").textContent), "the Flip analysis says where the forecast is, and doesn't call its own numbers one");
  assert(/Lent by Kappa\$75,000/.test(doc.querySelector(".rail-kc").textContent), "Kappa cash: the rehab loan on a line of its own");
  await click(ptab("Expenses"));
  assert(doc.querySelector(".xd-rail .xd-head-v").textContent === wantF && /Budget from the forecast \(Careful\); original plan \$75,000/.test(doc.querySelector(".xd-rail").textContent), "Expenses: the same profit, and the rehab's budget says it's the forecast's");
  await click(ptab("Profit statement"));
  assert(doc.querySelector(".ps-kpis b").textContent === wantF && doc.querySelector(".ps-badge").textContent === "Projected", "the Profit statement");

  console.log("10. An open dashboard follows the others");
  await t.dash(/^Overview/);
  const f0 = drive.files[fid];
  const d1 = JSON.parse(f0.content);
  d1.mgmt.scenarios[0].price = 215000;
  f0.content = JSON.stringify(d1);
  f0.modifiedTime = "2027-01-01T10:00:00.000Z";
  await sleep(5200);
  t.win.dispatchEvent(new t.win.Event("focus"));
  await sleep(10200);
  t.win.dispatchEvent(new t.win.Event("focus"));
  const want2 = G.fmt(run(d1).f.profit);
  await until(() => val("Forecast profit") === want2);
  assert(val("Forecast profit") === want2, `a partner raised the price: coming back to the window shows ${want2}, with no Refresh`);

  console.log("11. Selling it, with Kappa as the lender");
  await click(row(/4517 Number/));
  await until(() => doc.querySelector(".ov-now"));
  await click(btn("List on market"));
  await click(btn("Move to on market"));
  await settle(4);
  assert(val("Forecast profit") === want2 && !tile("Profit at list"), "on the market the Overview still shows the forecast");
  await click(doc.querySelector(".dv-x"));
  await click(btn("Mark as sold"));
  const lab = (re) => [...doc.querySelectorAll("label")].find((l) => re.test(l.textContent));
  const P = JSON.parse(drive.files[fid].content);
  const due = Math.round(G.finPosition(P.mgmt.financing.lender, P.mgmt.financing.investors, [], T, G.finSpend(P.actuals)).interestDue);
  assert(lab(/Log the interest on Kappa's loan/).textContent.includes(G.fmt(due)) && lab(/Log the interest on Kappa's loan/).querySelector("input").checked && !lab(/rehab-loan interest/) && !lab(/Log lender interest/), `one line, ticked: ${G.fmt(due)}, on what Kappa really paid and from the day it did`);
  assert(/project manager's balance: \$3,500 of \$3,500/.test(doc.body.textContent) && !/costs of the sale: commission/.test(doc.querySelector(".miss-list").textContent), "it says the profit won't be final while the project manager is owed");
  await click(lab(/Next, read the sale closing statement/).querySelector("input"));
  assert(/costs of the sale: commission/.test(doc.querySelector(".miss-list").textContent), "and, without the sale's statement, that the costs of the sale are missing");
  await click([...doc.querySelectorAll("button")].find((b) => b.textContent.trim() === "Mark as sold" && !b.closest(".pf-band")));
  await settle(4);
  await click(doc.querySelector(".dv-x"));
  assert(/not final, 2 things missing/.test(tile("Actual profit").textContent), "the Overview: not final, two things missing");
  await click(ptab("Expenses"));
  assert(!doc.querySelector(".xd-basis") && /Actual net profit/.test(doc.querySelector(".xd-head").textContent) && !/Projected/.test(doc.querySelector(".xd-rail").textContent), "Expenses: only the actual profit after the sale");
  await click(ptab("Profit statement"));
  assert(doc.querySelector(".ps-badge").textContent === "Not final" && /Still missing from this profit/.test(doc.querySelector(".ps-miss").textContent), "the Profit statement: Not final, with what's missing");
  await sleep(1800);
  await settle(5);
  let saved = JSON.parse(drive.files[fid].content);
  assert(saved.actuals.some((a) => a.tag === "kappa_loan_interest" && a.amount === due) && saved.actuals.some((a) => a.tag === "investor_return" && a.amount === 1350), "both are on the ledger");

  console.log("12. The sale fell through");
  await click(btn("More", doc.querySelector(".pf-band") || doc));
  await click(btn("Move back to on market"));
  assert(lab(/Remove what the sale added to the ledger/).querySelector("input").checked && lab(/Remove what the sale added/).textContent.includes(G.fmt(due)), "moving back offers to take off what the sale added");
  await click([...doc.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Move back").pop());
  await sleep(1800);
  await settle(5);
  saved = JSON.parse(drive.files[fid].content);
  assert(saved.stage === "market" && !saved.actuals.some((a) => /investor_return|kappa_loan/.test(a.tag || "")) && !saved.actualSale && !saved.mgmt.sale.date && saved.actuals.length === 3, "off the ledger, with the sale's price and date; the rest stays");
  assert(saved.mgmt.log.some((l) => /Moved back from Sold to On market; 2 ledger lines of the sale removed/.test(l.text)), "and the activity log says so");
  assert(!t.errors.length, "no errors " + t.errors.join(" | "));
  console.log("\nALL ONE-NUMBER TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
