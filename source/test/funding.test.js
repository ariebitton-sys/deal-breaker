// v160: Financing in the Flip analysis: the lender, the investor and Kappa side by side. Two of them have an amount and
// the third takes the rest, so the three always add up to the money needed to start. (Arie, December 26, 2026: "the
// flexibility to decide that in a certain deal I load more on the investor than on a lender or our own sources, and then
// the numbers balance by themselves, to all the money needed to start the deal".)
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
vm.runInContext(code + ";this.__g={DEFAULTS,inputsFromState,calcDeal,solvePurchaseFor,mergeMgmt,fcCtxOf,fcMain,finLenderOf,finPosition,finSpend,fundMove,fundRole,fundUsual,fundIsUsual,fundDraws,fundShares,dealChanges,undoLabel,mergeDeal,undoApply,fmt};", C);
const G = C.__g;
const J = (x) => JSON.parse(JSON.stringify(x));
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const txn = (o) => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0, ...((o || {})[k] || {}) }]));
const deal = (o) => ({
  address: "12 Split St, Indianapolis, IN 46201", sqft: 1300, yearBuilt: 1955, holdMonths: 4, arv: 240000, purchase: 125000, repairs: [], useRepairBuilder: false, manualRepair: 45000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.18, intRateRehab: 0.16, points: 0, investorAuto: true, investorAmount: 0, investorRate: 0.09, rehabFunding: "internal", purchaseLender: "lender", drawCount: 2, drawMonths: 2, drawFee: 100,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn({ escrow: { on: true, val: 2000 } }), sellTxn: txn(), actualSale: 0, stage: "analyzing", stageHistory: [], actuals: [], mgmt: {}, ...o,
});
const inp = (o) => G.inputsFromState(deal(o));
const fund = (i) => G.calcDeal(i).fund;
const three = (F) => [F.lender, F.investor, F.kappa].map((x) => Math.round(x));
const sums = (F) => near(F.lender + F.investor + F.kappa, F.need, 0.01) && Math.min(F.lender, F.investor, F.kappa) >= 0;

console.log("1. The usual split is what it always was");
let i = inp();
let m = G.calcDeal(i);
assert(m.fund.need === 172000 && three(m.fund).join() === "100000,27000,45000" && m.fund.auto === "investor" && G.fundIsUsual(i), "purchase $125,000, rehab $45,000 and closing $2,000: the lender 80% of the price, Kappa the rehab, the investor the rest");
assert(m.investorAmount === 27000 && near(m.interest, (100000 * 0.18 + 45000 * 0.16) / 3) && near(m.totalFinancing, 6000 + 2400 + 2430) && m.interestMore === 0, "the same costs as before: $6,000 to the lender, $2,400 on the rehab loan, $2,430 to the investor");
assert(!("fundAuto" in deal()) && G.DEFAULTS.fundAuto === "" && G.DEFAULTS.kappaAmount === null, "a deal from before says nothing about it, and it's the usual split");

console.log("2. More on the investor: the lender takes the rest");
let p = G.fundMove(i, "investor", 90000);
let j = { ...i, ...p };
m = G.calcDeal(j);
assert(three(m.fund).join() === "37000,90000,45000" && m.fund.auto === "lender" && sums(m.fund), "the investor at $90,000: the lender goes down to $37,000, and Kappa stays at the rehab");
assert(near(m.totalFinancing, (37000 * 0.18 + 45000 * 0.16) / 3 + 8100), "the costs follow: less interest, more to the investor");
j = { ...j, ...G.fundMove(j, "investor", 150000) };
assert(three(fund(j)).join() === "0,150000,22000" && fund(j).auto === "lender", "more than the lender had: it's at zero, and Kappa gives way for the rest");
j = { ...i, ...G.fundMove(i, "investor", 999999) };
assert(three(fund(j)).join() === "0,172000,0", "never more than the deal needs");
j = { ...i, ...G.fundMove(i, "investor", -5) };
assert(three(fund(j)).join() === "127000,0,45000" && fund(j).onPrice / 125000 > 1, "no investor at all: the lender would have to bring $127,000, more than the price");

console.log("3. Who takes the rest");
j = { ...i, ...G.fundRole(i, "kappa", fund(i)) };
assert(three(fund(j)).join() === "100000,27000,45000" && fund(j).auto === "kappa", "chosen on its own, it moves no money");
j = { ...j, ...G.fundMove(j, "lender", 60000) };
m = G.calcDeal(j);
assert(three(m.fund).join() === "60000,27000,85000" && m.fund.more === 40000 && near(m.interestMore, (40000 * 0.16 * 4) / 12), "Kappa takes the rest: the lender at $60,000 puts $40,000 of the purchase on Kappa, at Kappa's own rate");
assert(m.kappaLoan === 85000 && near(m.kappaCash, 85000 + m.interest), "all of it counts as Kappa's money in the deal");
j = { ...j, ...G.fundMove(j, "kappa", 45000) };
assert(three(fund(j)).join() === "60000,67000,45000" && fund(j).auto === "investor" && j.kappaAmount === null, "Kappa set back to the rehab: the investor takes the rest, and Kappa follows the rehab again");
j = { ...j, ...G.fundRole(j, "lender", fund(j)) };
j = { ...j, ...G.fundMove(j, "kappa", 70000) };
assert(three(fund(j)).join() === "35000,67000,70000" && fund(j).auto === "lender", "with the lender taking the rest, Kappa's $70,000 comes off the loan and the investor's stays");
assert(G.fundIsUsual({ ...j, ...G.fundUsual(j) }) && three(fund({ ...j, ...G.fundUsual(j) })).join() === "100000,27000,45000", "one click back to the usual split");

console.log("4. The numbers of the deal change after the split was set");
j = { ...i, ...G.fundMove(i, "investor", 90000) };
assert(three(fund({ ...j, purchase: 135000 })).join() === "47000,90000,45000", "a price $10,000 higher: the lender, who takes the rest, brings it");
assert(three(fund({ ...j, repair: 60000 })).join() === "37000,90000,60000", "a bigger rehab: Kappa follows it");
j = { ...i, ...G.fundMove(i, "kappa", 70000) };
assert(three(fund({ ...j, repair: 60000 })).join() === "100000,17000,70000", "Kappa's money typed: it stays, and the investor brings the rest");
assert(three(fund({ ...j, purchase: 60000 })).join() === "48000,0,59000" && sums(fund({ ...j, purchase: 60000 })), "a price so low that the amounts are too much: nobody brings more than is needed");
const at = G.solvePurchaseFor(j, 30000);
assert(at > 0 && G.calcDeal({ ...j, purchase: at }).netProfit >= 30000 - 1 && G.calcDeal({ ...j, purchase: at + 500 }).netProfit < 30000, "the highest offer for a profit is worked out with the split");

console.log("5. The lender pays the rehab too, in draws");
j = { ...i, ...G.fundDraws(i, true) };
m = G.calcDeal(j);
assert(three(m.fund).join() === "145000,27000,0" && m.fund.draws === 45000 && j.intRateRehab === 0.18 && j.kappaRate === 0.16, "the rehab moves from Kappa to the lender, at the lender's rate; Kappa's is kept");
assert(near(m.interestRehab, ((45000 * 0.18) / 12) * 2.5) && m.drawFees === 200, "interest from each draw's own date, and the fees");
let k = { ...j, ...G.fundMove(j, "lender", 10000) };
assert(three(fund(k)).join() === "45000,127000,0", "the lender can't go under the draws it pays");
k = { ...j, ...G.fundMove(j, "kappa", 50000) };
m = G.calcDeal(k);
assert(three(m.fund).join() === "122000,0,50000" && m.fund.draws === 45000 && near(m.interestMore, (50000 * 0.16) / 3) && sums(m.fund), "Kappa's money then goes to the purchase, at its own rate, and what's too much comes off the loan on the house");
k = { ...j, ...G.fundDraws(j, false) };
assert(three(fund(k)).join() === "100000,27000,45000" && k.intRateRehab === 0.16, "switched back: Kappa pays the rehab at its own rate again");

console.log("6. A few thousand moves in a row: always balanced");
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
let bad = 0,
  moves = 0,
  exact = 0;
for (let n = 0; n < 250; n++) {
  let s = deal({ purchase: Math.round(rnd() * 300000) + 1000, manualRepair: pick([0, 20000, 81250]), points: pick([0, 1500]), loanOnPurchasePct: pick([0, 0.8, 1]), investorAuto: rnd() > 0.2, investorAmount: pick([0, 54000]), rehabFunding: pick(["internal", "internal", "draws"]), purchaseLender: pick(["lender", "lender", "lender", "kappa"]), holdMonths: pick([1, 4, 9]) });
  for (let q = 0; q < 14; q++) {
    const x = G.inputsFromState(s),
      F0 = fund(x);
    const what = pick(["amount", "amount", "amount", "role", "price", "rehab", "draws", "usual"]);
    const who = pick(["lender", "investor", "kappa"]);
    let patch = {},
      want = null;
    if (what === "amount") {
      want = Math.round(rnd() * F0.need * 1.1);
      patch = G.fundMove(x, who, want);
    } else if (what === "role") patch = G.fundRole(x, who, F0);
    else if (what === "price") patch = { purchase: Math.round(rnd() * 300000) + 1000 };
    else if (what === "rehab") patch = { manualRepair: Math.round(rnd() * 90000) };
    else if (what === "draws") patch = G.fundDraws(x, x.rehabFunding !== "draws");
    else patch = G.fundUsual(x);
    s = J({ ...s, ...patch }); // as it's written to the file
    const y = G.inputsFromState(s),
      F1 = fund(y),
      M1 = G.calcDeal(y);
    moves++;
    if (!F1.old && !sums(F1)) bad++;
    if (F1.old && !near(F1.lender + F1.investor + F1.kappa - F1.over, F1.need, 0.01)) bad++;
    if (!Number.isFinite(M1.netProfit) || M1.totalFinancing < 0) bad++;
    if (want != null && y.purchase > 0) {
      const own = who === "lender" ? 0 : F0.draws; // the draws stay the lender's
      const v = Math.max(F0.draws - own, Math.min(F0.need - own, want));
      if (!near(F1[who], v, 1)) bad++;
      else exact++;
    }
    // a role that changes hands moves nobody's money
    if (what === "role" && (F1.auto !== who || (!F0.old && three(F0).some((v, z) => Math.abs(v - three(F1)[z]) > 1)))) bad++;
  }
}
assert(!bad && exact > 900, `${moves.toLocaleString("en-US")} random changes, each written and read again: the three add up to the money needed every time, and an amount that was typed is the amount that's there, and choosing who takes the rest moves nothing`);

console.log("7. Deals from before keep their numbers");
m = G.calcDeal(inp({ investorAuto: false, investorAmount: 20000 }));
assert(m.fund.old && m.fund.cash === 7000 && three(m.fund).join() === "100000,20000,52000" && m.interestMore === 0 && near(m.cashIn, 7000 + m.interest), "an investor typed by hand: the $7,000 gap is Kappa's cash, with no interest, as it was");
m = G.calcDeal(inp({ investorAuto: false, investorAmount: 40000 }));
assert(m.fund.over === 13000 && three(m.fund).join() === "100000,40000,45000" && m.investorInterest === 3600, "and one that's $13,000 too much stays, and is said");
j = inp({ investorAuto: false, investorAmount: 40000 });
j = { ...j, ...G.fundMove(j, "lender", 80000) };
assert(sums(fund(j)) && three(fund(j)).join() === "80000,40000,52000", "the first change balances it: Kappa takes the rest");
m = G.calcDeal(inp({ purchaseLender: "kappa" }));
assert(three(m.fund).join() === "0,27000,145000" && m.kappaLoan === 145000 && near(m.interestPurchase, 6000), "a purchase loan from Kappa counts as Kappa's money, at the rate it had");

console.log("8. After the purchase, the plan's split is what the forecast goes by");
const T = day(0);
const bought = (o) => deal({ stage: "rehab", mgmt: { contract: { date: day(-30), price: 125000, expectedClosing: T }, closing: { date: T, price: 125000 } }, actuals: [{ id: 1, cat: "Acquisition", label: "Purchase price", amount: 125000, date: T, tag: "purchase_price" }], ...o });
const fc = (d) => {
  const inputs = G.inputsFromState(d),
    mm = G.calcDeal(inputs),
    mg = G.mergeMgmt(d.mgmt);
  const ctx = G.fcCtxOf({ stage: d.stage, inputs, m: mm, mgmt: mg, actuals: d.actuals, uwBaseline: d.uwBaseline, grade: "", today: T });
  return { ...G.fcMain(ctx), m: mm, L: G.finLenderOf(mg.financing || {}, inputs, mm, mg) };
};
let r = fc(bought());
const gap0 = r.f.profit - r.m.netProfit;
r = fc(bought(G.fundMove(inp(), "investor", 90000)));
assert(near(r.f.profit - r.m.netProfit, gap0, 60) && r.L.kind === "lender" && r.L.note === 37000, `bought on plan with the investor at $90,000: ${G.fmt(r.f.profit)} against ${G.fmt(r.m.netProfit)}, and the loan is $37,000`);
const kap = { ...G.fundRole(inp(), "kappa", fund(inp())), loanOnPurchasePct: 0.48 };
r = fc(bought(kap));
assert(near(r.f.profit - r.m.netProfit, gap0, 60) && /interest on Kappa's loan/.test(r.f.notes.map((x) => x.label).join()), `Kappa pays part of the purchase: its interest is in the forecast too, ${G.fmt(r.f.profit)} against ${G.fmt(r.m.netProfit)}`);
r = fc(bought({ ...kap, loanOnPurchasePct: 0 }));
assert(r.L.kind === "kappa" && r.L.rate === 0.16 && r.m.fund.alone, "no outside lender, and Kappa pays for the house: the deal's lender is Kappa");
r = fc({ ...bought({ ...kap, loanOnPurchasePct: 0 }), stage: "contract", actuals: [], mgmt: { contract: { date: T, price: 125000, expectedClosing: day(20) } } });
assert(near(r.f.profit, r.m.netProfit), "and before the closing the forecast is the plan, to the dollar");

console.log("9. In words, for the activity and for Undo");
const was = { ...deal(), investorAmount: 27000 };
const words = G.dealChanges(was, { ...was, ...G.fundMove(inp(), "investor", 90000) }).map((c) => c.text || `${c.label}: ${c.from} → ${c.to}`);
console.log("     " + JSON.stringify(words));
assert(words.some((x) => /Investor amount/.test(x) && /\$27,000/.test(x) && /\$90,000/.test(x)) && words.some((x) => /rest of the money/.test(x) && /the lender/.test(x)) && !words.some((x) => /automatic/.test(x)), "who brings what, and who takes the rest");

console.log("10. Two people, and Undo after someone else's change");
{
  // the deal as the file has it: the amount of the one that takes the rest is written as it comes to
  const file = (d) => {
    const y = G.inputsFromState(d),
      F = fund(y);
    return J({ ...d, ...(d.investorAuto ? { investorAmount: F.investor } : d.fundAuto === "lender" ? { loanOnPurchasePct: F.onPrice / y.purchase } : d.fundAuto === "kappa" ? { kappaAmount: Math.round(F.kappa) } : {}) });
  };
  const start = file({ ...deal(), ...G.fundMove(inp(), "investor", 90000) });
  const his = file({ ...start, purchase: 135000 });
  const mine = file({ ...start, ...G.fundUsual(G.inputsFromState(start)) });
  let x = G.mergeDeal(start, mine, his);
  assert(three(fund(G.inputsFromState(x.data))).join() === "108000,29000,45000" && !x.clashes.length, "I go back to the usual split while he changes the price: both are in, and nothing is said to clash");
  x = G.mergeDeal(start, file({ ...start, manualRepair: 60000 }), his);
  assert(three(fund(G.inputsFromState(x.data))).join() === "47000,90000,60000" && !x.clashes.length, "the rehab and the price, one each: the lender takes the rest of both");
  const undone = G.undoApply(start, file(deal()), his);
  assert(three(fund(G.inputsFromState(undone))).join() === "108000,29000,45000" && undone.purchase === 135000, "my split undone after his price: the usual split, at his price");
}

// ---------- the app ----------
(async () => {
  console.log("11. The section on the screen");
  const A = "12 Split St, Indianapolis, IN 46201",
    B = "14 Older Way, Indianapolis, IN 46201";
  const drive = makeDrive();
  const fA = drive.add(A + ".json", deal({ address: A }));
  const fB = drive.add(B + ".json", deal({ address: B, investorAuto: false, investorAmount: 40000 }));
  const before = { [fA]: drive.files[fA].content, [fB]: drive.files[fB].content };
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { win, doc, click, btn, nav, settle, sleep, setVal, errors } = t;
  const wait = async (ms = 60) => (await sleep(ms), await settle(8));
  const saved = (id) => JSON.parse(drive.files[id].content);
  const open = async (a) => {
    await click(nav(/^Properties/));
    await wait();
    await click([...doc.querySelectorAll("tr.dt-row")].find((x) => x.textContent.includes(a.split(",")[0])));
    await wait(100);
    await click(nav(/^Flip analysis/));
    await wait();
    const g = [...doc.querySelectorAll("section.grp")].find((x) => x.querySelector(".grp-title").textContent === "Financing");
    if (!g.querySelector(".fund")) await click(g.querySelector(".grp-head"));
    await wait();
  };
  const grp = () => [...doc.querySelectorAll("section.grp")].find((x) => x.querySelector(".grp-title").textContent === "Financing");
  const el = (l) => grp().querySelector(`[aria-label="${l}"]`);
  const shown = () => ["Lender", "Investor", "Kappa"].map((n) => el(n + ", amount").value).join(" / ");
  const rest = () => (grp().querySelector(".fund-c.rest") || { dataset: {} }).dataset.src;
  const type = async (l, v) => {
    const x = el(l);
    await setVal(x, String(v));
    x.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true }));
    await wait(20);
  };
  const profit = () => doc.querySelector(".rail-profit").textContent;
  const undoB = () => doc.querySelector('[data-act="app-undo"]');
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait();
  await open(A);
  assert(/Money needed to start\$172,000purchase \$125,000 \+ rehab \$45,000 \+ buying costs \$2,000/.test(grp().textContent), "the money needed to start, and what it's made of");
  assert(shown() === "100,000 / 27,000 / 45,000" && rest() === "investor" && grp().querySelector(".grp-sub").textContent === "Lender $100K, Investor $27K, Kappa $45K", "the three side by side, the investor taking the rest; the closed section says it too");
  assert(grp().querySelector(".fund-bar").textContent === "58%16%26%" && /Costs the deal\$6,0006% of its money in 4 months/.test(grp().querySelector('[data-src="lender"]').textContent) && /Costs the deal\$2,4309% of its money/.test(grp().querySelector('[data-src="investor"]').textContent), "each one's share, and what it costs the deal");
  await wait(1900);
  assert(drive.files[fA].content === before[fA], "opening it writes nothing");

  const p0 = profit();
  await type("Investor, amount", 90000);
  assert(shown() === "37,000 / 90,000 / 45,000" && rest() === "lender" && profit() !== p0, "the investor typed at $90,000: the lender gives way, and the profit follows");
  assert(el("Loan, share of the price").value === "29.6" && /\$37,000|37K/.test(grp().querySelector(".grp-sub").textContent), "the loan is 29.6% of the price now");
  await wait(1900);
  let s = saved(fA);
  assert(s.fundAuto === "lender" && s.investorAuto === false && s.investorAmount === 90000 && s.loanOnPurchasePct === 0.296 && s.kappaAmount === null, "saved: the investor's amount, who takes the rest, and the loan as it is now");
  // the arithmetic of the versions before v160, on the same file
  const before160 = (d) => ({ loans: 125000 * d.loanOnPurchasePct + 45000 * d.loanOnRehabPct, inv: d.investorAuto ? 0 : d.investorAmount });
  assert(before160(s).loans + before160(s).inv === 172000, "so an older version of the app, open on another computer, has the same three amounts");
  const { fundAuto: _f, kappaAmount: _k, kappaRate: _r, ...older } = s;
  assert(three(fund(G.inputsFromState(older))).join() === "37000,90000,45000", "and if it saves the deal without the new fields, the amounts stay");
  const log = (s.mgmt.log || []).map((x) => x.text + " " + JSON.stringify(x.changes || "")).join(" ");
  assert(/Investor amount: \$27,000 → \$90,000/.test(log) && !/Kappa's money|Kappa's loan rate/.test(log), "the activity says it too, and nothing about what didn't change");
  assert(/Undo: .*Investor amount: \$27,000 → \$90,000/.test(undoB().title), "Undo names it");
  await click(undoB());
  await wait(1900);
  assert(shown() === "100,000 / 27,000 / 45,000" && rest() === "investor" && profit() === p0, "one step back undoes all of it");

  await type("Investor, amount", 999999);
  assert(shown() === "0 / 172,000 / 0", "more than the deal needs: the box shows what it became");
  await type("Investor, amount", 888888);
  assert(shown() === "0 / 172,000 / 0", "also when that's what it already was");
  const back = () => [...grp().querySelectorAll("button")].find((x) => /^Back to the usual split/.test(x.textContent));
  assert(back() && back().textContent.includes("net profit " + p0), "the way back says the profit there");
  await click(back());
  assert(shown() === "100,000 / 27,000 / 45,000" && !back(), "back to the usual split");
  await wait(1900);
  s = saved(fA);
  assert(s.investorAuto === true && !s.fundAuto && s.kappaAmount === null && s.loanOnPurchasePct === 0.8, "and the file is as it was");

  console.log("12. A slider");
  const slide = async (l, v) => {
    const x = el(l);
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(x, String(v));
    x.dispatchEvent(new win.Event("input", { bubbles: true }));
    await wait(5);
  };
  await slide("Kappa, slider", 60000);
  await slide("Kappa, slider", 65000);
  assert(shown() === "100,000 / 7,000 / 65,000" && profit() === p0, "on the move: the three follow it, and the deal waits until it's let go");
  el("Kappa, slider").dispatchEvent(new win.Event("pointerup", { bubbles: true }));
  await wait();
  assert(shown() === "100,000 / 7,000 / 65,000" && profit() !== p0, "let go: it's the deal's");
  await wait(1900);
  await click(undoB());
  await wait(1900);
  assert(shown() === "100,000 / 27,000 / 45,000", "one step back, however far it was dragged");
  const radios = () => [...grp().querySelectorAll('.fund-r input[type="radio"]')];
  await click(radios()[2]);
  assert(rest() === "kappa" && shown() === "100,000 / 27,000 / 45,000", "Kappa takes the rest from here: no money moved");
  await type("Loan, share of the price", 50);
  assert(shown() === "62,500 / 27,000 / 82,500" && /16% a year|Rate a year/.test(grp().textContent), "the loan at 50% of the price: Kappa brings the difference");
  const whole = [...grp().querySelectorAll('[data-src="kappa"] button')].find((x) => /Back to the whole rehab/.test(x.textContent));
  assert(!whole, "nothing to put back while Kappa takes the rest");

  console.log("13. The lender's draws");
  await click(grp().querySelector(".fund-ck input"));
  await wait();
  assert(/The lender's draws for the rehab, \$45,000/.test(grp().textContent) && el("Lender, amount").value === "107,500" && el("Kappa, amount").value === "37,500", "the lender pays the rehab too: $45,000 more from it, and Kappa keeps its part of the purchase");
  await wait(1900);
  s = saved(fA);
  assert(s.rehabFunding === "draws" && s.fundAuto === "kappa" && s.intRateRehab === 0.18 && s.kappaRate === 0.16, "saved, with Kappa's own rate kept");
  await click(grp().querySelector(".fund-ck input"));
  await wait();
  assert(shown() === "62,500 / 27,000 / 82,500", "and back");

  console.log("14. On paper and in the CSV");
  win.dispatchEvent(new win.Event("beforeprint"));
  const paper = (doc.querySelector(".prt") || {}).textContent || "";
  win.dispatchEvent(new win.Event("afterprint"));
  await settle(4);
  assert(/\$62,500 \(50% of the price\) at 18% a year for 4 months, an outside lender/.test(paper) && /Interest on Kappa's part of the purchase/.test(paper) && /\$37,500 at 16% a year for 4 months, a loan from Kappa/.test(paper), "the printed analysis has each loan as it is, Kappa's part of the purchase too");
  let csv = "";
  win.Blob = class { constructor(x) { csv = x.join(""); } };
  win.URL.createObjectURL = () => "blob:x";
  win.URL.revokeObjectURL = () => {};
  await click([...doc.querySelectorAll("button")].find((x) => /^\s*Export\s*$/.test(x.textContent)));
  await click(btn(/Download CSV/));
  assert(/Money needed to start/.test(csv) && /Lender[^\n]*62,?500/.test(csv) && /Kappa[^\n]*82,?500/.test(csv), "and the CSV the three amounts");

  console.log("15. A deal from before");
  await open(B);
  assert(shown() === "100,000 / 40,000 / 45,000" && !rest() && /the three add up to \$13,000 more than it needs/.test(grp().textContent), "an investor typed by hand and too much: the same numbers, and it's said");
  await wait(1900);
  assert(drive.files[fB].content === before[fB], "opening it writes nothing");
  await type("Lender, amount", 80000);
  assert(shown() === "80,000 / 40,000 / 52,000" && rest() === "kappa", "the first change balances it");
  assert(!errors.length, "no errors " + errors.slice(0, 3).join(" | "));
  console.log("\nALL FUNDING TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
