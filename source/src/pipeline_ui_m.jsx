// ============================================================================
// v62 — FORECAST: what-if scenarios after the purchase
// ============================================================================
// The Flip analysis stays the plan made before buying. A scenario starts from where the deal actually is
// (Position today: everything paid, owed and estimated so far, interest under the real loan terms) and adds
// what is still to come under its own assumptions: the sale price and date, the total rehab, the project
// manager's fee and any other changes. mgmt.scenarios = [{ id, name, price, saleDate, rehab, pm, extras,
// main }]; until one is saved, an "Expected" scenario is derived from the analysis and the deal's dates.
const FC_MAX = 4;
const FC_STAGES = ["contract", "rehab", "market"];
// v69: a scenario's sale date can follow the rehab schedule (saleFrom: "schedule"): the rehab's finish on the
// Schedule tab (or its actual completion) plus the days to sell (sellDays: listing, days on market, closing).
// It applies under contract and in rehab, once the schedule is set up; after that the stored date stands.
const FC_SELL_DAYS = 60;
// v151: what the forecast needs, built from the deal itself in one place. The Overview, Expenses, the Profit statement,
// this tab, the deal's stages and the summary the dashboards read all ask here, so they show the same profit.
// calc(over): the plan's own arithmetic (calcDeal) with other numbers in it.
function fcCtxOf({ stage, inputs, m, mgmt, actuals, uwBaseline, today }) {
  const t = today || todayISO();
  const acts = actuals || [];
  return {
    P: positionToday({ actuals: acts, mgmt, uw: inputs, m, stage, today: t }),
    actuals: acts, mgmt, uw: inputs, m, today: t, uwBaseline,
    holdMonths: inputs.holdMonths, arv: inputs.arv, purchase: inputs.purchase,
    calc: (over) => calcDeal({ ...inputs, ...over }),
    sellingAt: (price) => calcDeal({ ...inputs, arv: price }).totalSelling,
  };
}
// v151: the purchase. Until it closes (before) the plan stands in for it: the contract's price, closing on the expected
// day (today when there is none, or when it has passed).
function fcBuy(ctx) {
  const { mgmt, today, P } = ctx;
  const c = mgmt.contract || {},
    cl = mgmt.closing || {};
  const before = P.stage === "contract" && !(cl.date && cl.date <= today);
  const price = num(cl.price) || num(c.price) || num(ctx.purchase);
  if (before) {
    const on = cl.date || c.expectedClosing || "";
    return { before, price, start: on > today ? on : today };
  }
  const start = cl.date || (c.expectedClosing && c.expectedClosing <= today ? c.expectedClosing : "") || (mgmt.rehab && mgmt.rehab.startDate) || "";
  return { before, price, start };
}
// months between two dates, whole calendar months first: a deal planned for 8 months is 8, whatever their length
function fcMonths(a, b) {
  if (!a || !b || b <= a) return 0;
  let n = 0;
  while (n < 240 && addMonthsISO(a, n + 1) <= b) n++;
  return n + finDays(addMonthsISO(a, n), b) / 30.4375;
}
// v151: a buyer under contract: the main scenario takes the price and the closing date from their contract
function fcBuyer(ctx) {
  const b = ctx.mgmt.buyer || {};
  if (ctx.P.stage !== "market") return null;
  const price = num(b.price),
    date = b.expectedClosing || "";
  return (price > 0 || date) && (b.date || (price > 0 && date)) ? { price, date } : null;
}
function fcSchedSale(ctx, days) {
  const st = ctx.P && ctx.P.stage;
  const r = ctx.mgmt && ctx.mgmt.rehab;
  if (!["contract", "rehab"].includes(st) || !gtIsSet(r) || !(r.milestones || []).length) return null;
  const end = r.endDate || schedOf(ctx.mgmt, ctx.today).end;
  if (!end) return null;
  const d = Math.max(0, Math.round(days == null || days === "" ? FC_SELL_DAYS : num(days)));
  return { rehabEnd: end, actual: !!r.endDate, days: d, date: addDaysISO(end, d) };
}

function fcDefaults(ctx) {
  const { m, mgmt, uw, today, actuals } = ctx;
  const rehabIn = actuals.filter((a) => a.cat === "Rehab / Construction").reduce((t, a) => t + amtOf(a), 0);
  const fromSched = fcSchedSale(ctx);
  const buy = fcBuy(ctx);
  const fin = mgmt.financing || {};
  return {
    price: Math.round(num(mgmt.listing && mgmt.listing.price) || num(ctx.arv) || 0),
    // v151: before the purchase closes, the sale is the closing expected plus the plan's hold time
    saleDate: fromSched ? fromSched.date : buy.before && !fin.payoffDate ? addMonthsISO(buy.start, num(uw.holdMonths)) : finPayoffDefault(fin, mgmt, uw, today, true),
    saleFrom: fromSched ? "schedule" : undefined,
    sellDays: fromSched ? FC_SELL_DAYS : undefined,
    rehab: Math.round(Math.max(num(m.repair), rehabIn)),
    pm: Math.round(num(m.pmFee)),
    extras: [],
  };
}
function fcScenarios(ctx) {
  // a scenario that follows the schedule gets its sale date from it (sched: how it was worked out)
  const link = (s) => {
    if (s.saleFrom !== "schedule") return s;
    const x = fcSchedSale(ctx, s.sellDays);
    return x ? { ...s, saleDate: x.date, sched: x } : s;
  };
  // v151: the buyer's contract over the main scenario's own price and date (kept in own; they're back if it falls
  // through). ownSale: someone chose to keep the scenario's numbers.
  const buyer = fcBuyer(ctx);
  const sold = (s) =>
    s.main && buyer && !s.ownSale
      ? { ...s, price: buyer.price > 0 ? buyer.price : s.price, saleDate: buyer.date || s.saleDate, sched: undefined, buyer, own: { price: s.price, saleDate: s.saleDate } }
      : s;
  const saved = ctx.mgmt.scenarios;
  if (Array.isArray(saved) && saved.length) {
    const d = fcDefaults(ctx);
    delete d.saleFrom;
    delete d.sellDays;
    return saved.map((s, i) => sold(link({ ...d, ...s, main: saved.some((x) => x.main) ? !!s.main : i === 0 })));
  }
  return [sold(link({ id: "expected", name: "Expected", ...fcDefaults(ctx), main: true, derived: true }))];
}

// What the financing costs by the sale. The terms entered on the Financing card count by their own amounts and dates;
// what nobody entered yet comes from the plan (v151; it was left out, so a deal bought exactly on plan showed more than
// the plan). notes: what came from the plan, for the line on the Forecast tab.
// x: { c: calcDeal at the scenario's numbers, buy, t0: the day the costs to come start, days: from t0 to the sale,
//      saleDate, acqToCome: the purchase not on the ledger yet, owed: the ledger's open bills, spread: the other costs to
//      come }
function fcFinancing(ctx, x) {
  const { P, mgmt, actuals, uw, today } = ctx;
  const { c, buy, t0, days, saleDate } = x;
  const L = P.L,
    kappa = L.kind === "kappa";
  const typedInv = Array.isArray((mgmt.financing || {}).investors);
  const F = actuals.filter((a) => a.cat === "Financing");
  const sum = (xs) => xs.reduce((t, a) => t + amtOf(a), 0);
  const tagged = (k) => sum(F.filter((a) => a.tag === k));
  // what the ledger has of the lender's own costs: interest (a line of the closing statement can hold fees and interest)
  // and everything else
  const lend = F.filter((a) => a.tag !== "investor_return" && a.tag !== "rehab_loan_interest" && !/investor/i.test(a.label || ""));
  const isInt = (l) => /interest/i.test(l || "");
  const intIn = lend.reduce((t, a) => t + (a.items && a.items.length ? a.items.reduce((n, i) => n + (isInt(i.label) ? num(i.amount) : 0), 0) : isInt(a.label) ? amtOf(a) : 0), 0);
  const feesIn = sum(lend) - intIn;
  const stmt = actuals.some((a) => a.tag === "stmt_buy");
  const notes = [];
  const plan = (label, v) => {
    const n = Math.max(0, v || 0);
    if (n > 0.5) notes.push({ label, amount: n });
    return n;
  };
  let v = sum(F);
  // the investors: entered, or the plan's. Money with no date yet comes in on the first day still ahead
  const inv = typedInv
    ? P.inv.map((i) => (i.date ? i : { ...i, date: t0 }))
    : c.investorAmount > 0
      ? [{ id: "inv", name: "Investors", amount: c.investorAmount, date: t0, rate: num(uw.investorRate), basis: "flat", paidBack: "" }]
      : [];
  const spend = x.acqToCome > 0.5 ? [...P.spend, { date: t0, amount: x.acqToCome }] : P.spend;
  const at = finPosition({ ...L, start: L.start || buy.start }, inv, mgmt.draws, saleDate, spend);
  const ret = at.inv.filter((i) => i.isIn && (!i.paidBack || i.paidBack > today)).reduce((t, i) => t + i.ret, 0);
  v += typedInv ? ret : plan("the investors' return", ret - tagged("investor_return"));
  // Kappa's own loan for the rehab, when another lender paid for the house: the Financing card has no line for it
  const byDraws = uw.rehabFunding === "draws" || (L.real && L.accrual === "funded" && num(L.note) > num(L.funded));
  // v160: and for the part of the purchase it pays, when the plan has some
  const kLoan = (byDraws ? 0 : c.interestRehab) + (c.interestMore || 0);
  const rehabLoan = () => plan(c.interestMore > 0.5 ? "interest on Kappa's loan" : "interest on Kappa's rehab loan", kLoan - tagged("rehab_loan_interest"));
  if (buy.before && !L.real) {
    // nothing bought and nothing entered: the plan's own loan costs, by the month
    const all = num(uw.points) + c.interestPurchase + c.drawFees + (byDraws || kappa ? c.interestRehab : 0) + (kappa ? c.interestMore || 0 : 0);
    v += plan(kappa ? "Kappa's interest" : "the lender's interest and fees", all - feesIn - intIn);
    if (!kappa && kLoan > 0) v += rehabLoan();
    return { total: v, notes };
  }
  // the loan as entered (or the plan's, from the closing), to the day of the sale, and interest on money still to be
  // spent, spread evenly until then, when it is borrowed: a Kappa loan, or a note not fully released yet
  const intDue = Math.max(0, at.interestDue - (L.real ? tagged("kappa_loan_interest") + tagged("purchase_loan_interest") : intIn));
  // v153: an open bill on the ledger is paid now, so a Kappa loan has it until the sale (it had no interest at all, and
  // logging an invoice that isn't paid yet made the profit go up)
  const borrowed = kappa ? x.spread + 2 * x.owed : L.accrual === "funded" ? at.undrawn : 0;
  v += intDue + at.feesDue + (at.started || kappa ? (borrowed * num(P.fp.curRate || L.rate) * (days / 2)) / 365 : 0);
  if (buy.before) v += Math.max(0, at.feesPaid - feesIn);
  else if (!L.real && !stmt) v += plan("the lender's points", num(uw.points) - feesIn);
  if (!L.real && uw.rehabFunding === "draws") v += plan("draw fees", c.drawFees - at.releases.reduce((t, r) => t + r.fee, 0));
  if (!kappa && kLoan > 0) v += rehabLoan();
  return { total: v, notes };
}
// One scenario's numbers: cost by category, profit, return, break-even and months held.
function fcCompute(sc, ctx) {
  const { P, actuals, mgmt, uw, sellingAt, today } = ctx;
  const catOf = (c) => P.cats.find((x) => x.cat === c) || { paid: 0, owed: 0, est: 0 };
  const tot = (c) => {
    const x = catOf(c);
    return x.paid + x.owed + x.est;
  };
  const price = num(sc.price);
  // v151: the costs to come are counted from today; before the purchase closes, from the day it's expected to
  const buy = fcBuy(ctx);
  const t0 = buy.before ? buy.start : today;
  const saleDate = sc.saleDate && sc.saleDate > t0 ? sc.saleDate : t0;
  const toSale = finDays(t0, saleDate);
  const held = !buy.start ? 0 : saleDate === addMonthsISO(buy.start, num(uw.holdMonths)) ? num(uw.holdMonths) : fcMonths(buy.start, saleDate);
  const rehabIn = tot("Rehab / Construction");
  const pmIn = actuals.filter((a) => a.tag === "pm_fee").reduce((t, a) => t + amtOf(a), 0);
  const rehabToCome = Math.max(0, num(sc.rehab) - rehabIn);
  const pmToCome = Math.max(0, num(sc.pm) - pmIn);
  const months = 30.4375;
  const holdDay = num(uw.taxAnnual) / 365 + (num(uw.insMonthly) + num(uw.utilGas) + num(uw.utilWater) + num(uw.utilElec) + num(uw.hoaMonthly) + num(uw.miscHold)) / months;
  const extras = (sc.extras || []).reduce((t, x) => t + num(x.amount), 0);
  // the plan's arithmetic at this scenario's numbers: what stands in for anything not recorded or entered yet
  const c = ctx.calc({ purchase: buy.price, repair: rehabIn + rehabToCome, holdMonths: held, arv: price });
  const holdIn = tot("Holding");
  const holdToCome = buy.before ? Math.max(0, c.totalHolding - holdIn) : holdDay * toSale;
  // the purchase: the contract's price and the plan's buying costs, until the ledger has them (the price alone, or only
  // the earnest money, isn't all of it; the closing statement is)
  const acqIn = tot("Acquisition");
  const acqAll = !buy.before && (acqIn > buy.price + 1 || actuals.some((a) => a.tag === "stmt_buy"));
  const acqToCome = acqAll ? 0 : Math.max(0, buy.price + c.totalBuying - acqIn);
  const owedNow = actuals.filter((a) => a.unpaid && a.cat !== "Selling" && a.cat !== "Financing").reduce((t, a) => t + amtOf(a), 0);
  const fin = fcFinancing(ctx, { c, buy, t0, days: toSale, saleDate, acqToCome, owed: owedNow, spread: rehabToCome + pmToCome + holdToCome + Math.max(0, extras) });
  const notes = [...(acqToCome > 0.5 && !buy.before ? [{ label: acqIn >= buy.price - 1 ? "the closing costs" : "the purchase price and closing costs", amount: acqToCome }] : []), ...fin.notes];
  const sellRecorded = tot("Selling");
  const sellAt = sellingAt ? sellingAt(price) : 0;
  const selling = Math.max(sellAt, sellRecorded);
  const rows = {
    acquisition: acqIn + acqToCome,
    rehab: rehabIn + rehabToCome,
    pm: pmIn + pmToCome,
    holding: holdIn + holdToCome,
    financing: fin.total,
    selling,
    other: tot("Services") - pmIn + tot("Other") + extras,
  };
  const total = Object.values(rows).reduce((t, v) => t + v, 0);
  const profit = price - total;
  const out = saleOutlook({ committed: total - selling + sellRecorded }, actuals, sellingAt, price);
  return {
    price, saleDate, rows, total, profit, roc: total > 0 ? profit / total : 0, breakEven: out.breakEven, held,
    rehabIn, pmIn, notes, buy,
  };
}
function fcPlan(ctx) {
  const { uwBaseline, m, holdMonths, arv } = ctx;
  const p = uwBaseline ? uwBaseline.m : m;
  const rows = {
    acquisition: num(p.purchase) + num(p.totalBuying),
    rehab: num(p.repair),
    pm: num(p.pmFee),
    holding: num(p.totalHolding),
    financing: num(p.totalFinancing),
    selling: num(p.totalSelling),
    other: 0,
  };
  const total = Object.values(rows).reduce((t, v) => t + v, 0);
  const price = uwBaseline ? num(uwBaseline.inputs.arv) : num(arv);
  return { price, breakEven: saleOutlook({ committed: total - rows.selling }, [], ctx.sellingAt, price).breakEven, rows, total, profit: num(p.netProfit), roc: total > 0 ? num(p.netProfit) / total : 0, held: uwBaseline ? num(uwBaseline.inputs.holdMonths) : num(holdMonths), saved: !!uwBaseline };
}
// the scenario marked as the deal's forecast (or the derived one): the deal's expected profit on every screen
function fcMain(ctx) {
  const list = fcScenarios(ctx);
  const sc = list.find((s) => s.main) || list[0];
  return { sc, f: fcCompute(sc, ctx) };
}
// what selling 30 days later costs, in interest and holding
const fcMonthCost = (ctx, { sc, f }) => f.profit - fcCompute({ ...sc, price: f.price, saleDate: addDaysISO(f.saleDate, 30) }, ctx).profit;
// where the forecast's price and date come from, for the screens that show only the result
// v155: a scenario's name says what it is ("400K, plan $72,655" read like a second number)
const fcScen = (name) => (name === "buyer's contract" ? "the buyer's contract" : `“${name}” scenario`);
const fcSource = (mgmt, sc) => (sc.buyer ? "buyer's contract" : Array.isArray(mgmt.scenarios) && mgmt.scenarios.length ? sc.name || "" : "");

// v151: what a sold deal's profit is still missing: it's final once nothing is. inputs: the deal's analysis.
function saleMissing({ mgmt, actuals, m, inputs }) {
  const acts = actuals || [];
  const sum = (xs) => xs.reduce((t, a) => t + amtOf(a), 0);
  const out = [];
  if (!acts.some((a) => a.cat === "Selling")) out.push({ key: "selling", text: "The costs of the sale: commission, title and transfer. Read the sale closing statement, or add them on Expenses." });
  const fee = pmFeeFor(mgmt, "sold", m),
    pmIn = sum(acts.filter((a) => a.tag === "pm_fee"));
  if (fee - pmIn > 1) out.push({ key: "pm", text: `The project manager's balance: ${fmt(fee - pmIn)} of ${fmt(fee)}.` });
  // the financing: nothing recorded at all though the house was bought with a loan, or an investor whose return isn't there
  const F = acts.filter((a) => a.cat === "Financing");
  const fin = mgmt.financing || {};
  const L = finLenderOf(fin, inputs || {}, m, mgmt);
  const inv = finInvestorsOf(fin, inputs || {}, m, mgmt).filter((i) => num(i.amount) > 0 && num(i.rate) > 0 && !i.paidBack);
  const invIn = F.some((a) => a.tag === "investor_return" || /investor/i.test(a.label || ""));
  if (!F.length && (num(L.note) > 0 || L.kind === "kappa")) out.push({ key: "financing", text: "The financing costs: interest, lender fees and the investors' return." });
  else if (inv.length && !invIn) out.push({ key: "investor", text: "The investors' return." });
  const due = acts.filter((a) => a.unpaid);
  if (due.length) out.push({ key: "unpaid", text: `${due.length} ${due.length === 1 ? "expense" : "expenses"} on the ledger marked not paid yet, ${fmt(sum(due))} (counted in the profit).` });
  return out;
}

const FC_ROWS = [
  ["acquisition", "Purchase and closing"],
  ["rehab", "Rehab"],
  ["pm", "Project management"],
  ["holding", "Holding"],
  ["financing", "Financing"],
  ["selling", "Selling"],
  ["other", "Other"],
];
const fcSigned = (v) => (v >= 0 ? "+" : "−") + fmt(Math.abs(v));

// a scenario as it's saved: without what was worked out for the screen, and with its own price and date
const fcOwn = ({ derived, sched, buyer, own, ...s }) => ({ ...s, ...(own || {}) });
// v151: what the forecast took from the plan, in a line: the whole purchase until it closes, then whatever isn't on the
// ledger or on the Financing card yet
function ForecastFrom({ mgmt, f, onGo }) {
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0] || "");
  if (f.buy.before) {
    const on = (mgmt.contract && mgmt.contract.expectedClosing) || "";
    const typed = !!(mgmt.financing && mgmt.financing.lender);
    return (
      <div className="fc-from">
        <Icon name="contract" size={15} />
        <span>
          <b>Not bought yet.</b> The price is {num(mgmt.contract && mgmt.contract.price) > 0 ? "the contract's" : "the plan's"}, {fmt(f.buy.price)}. The buying costs{typed ? " and the holding costs" : ", the holding costs and the financing"} come from the plan, and the time counts from{" "}
          {on && on === f.buy.start ? `the closing expected on ${fmtDate(on)}` : on ? `today, since the closing expected on ${fmtDate(on)} has passed` : "today, since there's no expected closing date"}.
        </span>
      </div>
    );
  }
  if (!f.notes.length) return null;
  return (
    <div className="fc-from">
      <Icon name="calc" size={15} />
      <span>
        <b>From the plan until it's entered:</b> {list(f.notes.map((n) => `${n.label} ${fmt(n.amount)}`))}.
        {onGo && (
          <React.Fragment>
            {" "}
            <button className="link-btn" onClick={() => onGo("expenses")}>
              Enter it on Expenses
            </button>
          </React.Fragment>
        )}
      </span>
    </div>
  );
}
function ForecastTab({ ctx, setMgmt, addLog, onGo }) {
  const today = ctx.today;
  const list = fcScenarios(ctx);
  const plan = fcPlan(ctx);
  const res = list.map((sc) => ({ sc, f: fcCompute(sc, ctx) }));
  const main = res.find((r) => r.sc.main) || res[0];
  // the first change saves the scenarios with the deal (the derived "Expected" one included)
  const save = (fn) =>
    setMgmt((mm) => {
      const cur = Array.isArray(mm.scenarios) && mm.scenarios.length ? mm.scenarios : list.map((s) => ({ ...fcOwn(s), id: s.id === "expected" ? uid() : s.id }));
      return { ...mm, scenarios: fn(cur) };
    });
  const upd = (i, patch) => save((cur) => cur.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  // a new scenario starts from the forecast one; Duplicate copies the one it is on
  const add = (from) =>
    save((cur) => {
      if (cur.length >= FC_MAX) return cur;
      // one started from the buyer's contract keeps its price and date as plain numbers
      const base = { ...(from || main.sc) };
      ["derived", "sched", "buyer", "own", "ownSale"].forEach((k) => delete base[k]);
      const names = ["Conservative", "Best case", "Worst case", "Scenario"];
      const name = from ? `${from.name} (copy)` : names.find((n) => !cur.some((s) => s.name === n)) || `Scenario ${cur.length + 1}`;
      return [...cur, { ...base, id: uid(), name, main: false, extras: (base.extras || []).map((x) => ({ ...x, id: uid() })) }];
    });
  const remove = (i) =>
    save((cur) => {
      const next = cur.filter((_, j) => j !== i);
      if (next.length && !next.some((s) => s.main)) next[0] = { ...next[0], main: true };
      return next;
    });
  const setMain = (i) => {
    save((cur) => cur.map((s, j) => ({ ...s, main: j === i })));
    addLog && addLog(`Forecast set to the "${list[i].name}" scenario`);
  };
  const reset = (i) => upd(i, { ...fcDefaults(ctx), ownSale: undefined });
  const schedAvail = fcSchedSale(ctx);
  const buyer = fcBuyer(ctx);
  const onOf = (d) => (d ? ` on ${fmtDate(d)}` : "");
  // sensitivity of the forecast scenario: sale price × rehab
  const priceSteps = [-0.1, -0.05, 0, 0.05];
  const rehabSteps = [0, 0.1, 0.2];
  const grid = rehabSteps.map((r) => priceSteps.map((p) => fcCompute({ ...main.sc, price: main.f.price * (1 + p), rehab: num(main.sc.rehab) * (1 + r) }, ctx).profit));
  const perK = fcCompute({ ...main.sc, price: main.f.price - 5000 }, ctx).profit - main.f.profit;
  const perDay = fcCompute({ ...main.sc, saleDate: addDaysISO(main.f.saleDate, 30) }, ctx).profit - main.f.profit;
  return (
    <div className="fc">
      <div className="fc-head">
        <span className="dp-ico t-green fc-head-ico">
          <Icon name="trend" size={20} stroke={2} />
        </span>
        <div className="fc-head-t">
          <h2>Forecast</h2>
          <p>What the deal makes from here: the actual costs so far, plus each scenario's assumptions until the sale. The Flip analysis stays the plan you bought on. The scenario marked Forecast is the deal's profit on every screen.</p>
        </div>
        {list.length < FC_MAX && (
          <button style={btnGhost()} onClick={() => add(null)}>
            <Icon name="plus" size={14} /> Add scenario
          </button>
        )}
      </div>
      <ForecastFrom mgmt={ctx.mgmt} f={main.f} onGo={onGo} />

      <div className="fc-cards">
        {res.map(({ sc, f }, i) => (
          <section key={sc.id} className={"dcard fc-card" + (sc.main ? " main" : "")}>
            <div className="fc-card-h">
              <FinText value={sc.name} onCommit={(v) => upd(i, { name: v || sc.name })} aria-label="Scenario name" className="fc-name" />
              {sc.main ? (
                <span className="fc-main">Forecast</span>
              ) : (
                <button className="link-btn fc-use" onClick={() => setMain(i)} title="Show this scenario on the project overview">
                  Use as forecast
                </button>
              )}
            </div>
            {/* v159: its color says how it stands against the plan, not a grade */}
            <div className={"fc-profit " + (f.profit < 0 ? "loss" : f.profit - plan.profit < -0.5 ? "down" : "up")}>
              <span>Net profit</span>
              <b className={f.profit < 0 ? "neg" : ""}>{fmt(f.profit)}</b>
              <em className={f.profit - plan.profit < 0 ? "neg" : "pos"}>{fcSigned(f.profit - plan.profit)} vs plan</em>
            </div>
            <div className="fc-fields">
              <label>
                Sale price
                {sc.buyer && sc.buyer.price > 0 ? <b className="fc-ro">{fmt(sc.price)}</b> : <FinNum value={sc.price} onCommit={(v) => upd(i, { price: v })} prefix="$" label="Sale price" />}
              </label>
              <label>
                Sale date
                {sc.buyer && sc.buyer.date ? (
                  <b className="fc-ro">{fmtDate(f.saleDate)}</b>
                ) : (
                  <input type="date" value={sc.saleDate || ""} onChange={(e) => e.target.value && upd(i, { saleDate: e.target.value, saleFrom: undefined })} aria-label="Sale date" />
                )}
              </label>
              {sc.buyer ? (
                <div className="fc-sched on fc-buy">
                  <Icon name="contract" size={14} />
                  <span>
                    From the buyer's contract{sc.buyer.date && f.saleDate !== sc.buyer.date ? `, closing ${fmtDate(sc.buyer.date)} (passed)` : ""}. This scenario had {fmt(sc.own.price)}
                    {onOf(sc.own.saleDate)}.
                  </span>
                  <button className="link-btn fc-sched-off" onClick={() => upd(i, { ownSale: true })} title="Keep this scenario's own price and date, and stop following the buyer's contract">
                    Unlink
                  </button>
                </div>
              ) : sc.main && buyer && sc.ownSale ? (
                <div className="fc-sched">
                  <Icon name="contract" size={14} />
                  <button className="link-btn fc-sched-use" onClick={() => upd(i, { ownSale: undefined })}>
                    From the buyer's contract: {[buyer.price > 0 ? fmt(buyer.price) : "", buyer.date ? fmtDate(buyer.date) : ""].filter(Boolean).join(", ")}
                  </button>
                </div>
              ) : sc.sched ? (
                <div className="fc-sched on">
                  <Icon name="gantt" size={14} />
                  <span>
                    Rehab {sc.sched.actual ? "finished" : "ends"} {fmtDateShort(sc.sched.rehabEnd)}
                    {sc.sched.actual ? "" : " on the schedule"} +
                  </span>
                  <FinNum value={sc.sched.days} onCommit={(v) => upd(i, { sellDays: Math.max(0, Math.round(v)) })} suffix="days" label="Days to sell" />
                  <span>to sell</span>
                  <button className="link-btn fc-sched-off" onClick={() => upd(i, { saleFrom: undefined, saleDate: sc.saleDate })} title="Keep this date and stop following the schedule">
                    Unlink
                  </button>
                </div>
              ) : schedAvail ? (
                <div className="fc-sched">
                  <Icon name="gantt" size={14} />
                  <button
                    className="link-btn fc-sched-use"
                    onClick={() => upd(i, { saleFrom: "schedule", sellDays: num(sc.sellDays) > 0 ? sc.sellDays : FC_SELL_DAYS, saleDate: fcSchedSale(ctx, num(sc.sellDays) > 0 ? sc.sellDays : FC_SELL_DAYS).date })}
                  >
                    From the schedule: {fmtDate(fcSchedSale(ctx, num(sc.sellDays) > 0 ? sc.sellDays : FC_SELL_DAYS).date)}
                  </button>
                  <span>
                    rehab ends {fmtDateShort(schedAvail.rehabEnd)} + {num(sc.sellDays) > 0 ? sc.sellDays : FC_SELL_DAYS} days to sell
                  </span>
                </div>
              ) : null}
              <label>
                Rehab, total
                <FinNum value={sc.rehab} onCommit={(v) => upd(i, { rehab: v })} prefix="$" label="Rehab, total" />
                <span className="fin-hint">{fmt(f.rehabIn)} spent so far{num(sc.rehab) < f.rehabIn ? ", more than this" : ""}</span>
              </label>
              <label>
                Project management
                <FinNum value={sc.pm} onCommit={(v) => upd(i, { pm: v })} prefix="$" label="Project management" />
                <span className="fin-hint">{fmt(f.pmIn)} paid so far</span>
              </label>
            </div>
            <div className="fc-extras">
              {(sc.extras || []).map((x) => (
                <div key={x.id} className="fc-extra">
                  <FinText value={x.label} onCommit={(v) => upd(i, { extras: sc.extras.map((y) => (y.id === x.id ? { ...y, label: v } : y)) })} placeholder="What changes" aria-label="Change" />
                  <FinNum value={x.amount} onCommit={(v) => upd(i, { extras: sc.extras.map((y) => (y.id === x.id ? { ...y, amount: v } : y)) })} prefix="$" label="Change amount" />
                  <button className="fin-x" aria-label="Remove change" onClick={() => upd(i, { extras: sc.extras.filter((y) => y.id !== x.id) })}>
                    <Icon name="x" size={13} />
                  </button>
                </div>
              ))}
              <button className="link-btn fc-addx" onClick={() => upd(i, { extras: [...(sc.extras || []), { id: uid(), label: "", amount: 0 }] })}>
                <Icon name="plus" size={13} /> Other change (a cost, or a negative amount for a saving)
              </button>
            </div>
            <div className="fc-card-f">
              {!sc.derived && (
                <button className="link-btn" onClick={() => reset(i)} title="Back to the Flip analysis numbers and the deal's dates">
                  Reset
                </button>
              )}
              {list.length < FC_MAX && (
                <button className="link-btn" onClick={() => add(sc)}>
                  Duplicate
                </button>
              )}
              {list.length > 1 && (
                <button className="link-btn fc-del" onClick={() => remove(i)}>
                  Delete
                </button>
              )}
            </div>
          </section>
        ))}
      </div>

      <section className="dcard fc-sens">
        <div className="dcard-h">
          <Icon name="chart" /> Sensitivity: {main.sc.name}
          <span className="dcard-r">net profit</span>
        </div>
        <div className="fc-tbl-wrap">
          <table className="fc-tbl fc-grid">
            <thead>
              <tr>
                <th>Rehab ↓ · Sale price →</th>
                {priceSteps.map((p) => (
                  <th key={p}>
                    {fmt(main.f.price * (1 + p))}
                    <em>{p ? `${p > 0 ? "+" : "−"}${Math.abs(p * 100)}%` : "as set"}</em>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rehabSteps.map((r, ri) => (
                <tr key={r}>
                  <td>
                    {fmt(num(main.sc.rehab) * (1 + r))}
                    <em>{r ? `+${r * 100}%` : "as set"}</em>
                  </td>
                  {grid[ri].map((v, pi) => (
                    <td key={pi} className={(v < 0 ? "neg " : v < plan.profit * 0.5 ? "warn " : "") + (r === 0 && priceSteps[pi] === 0 ? "base" : "")}>
                      {fmt(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="fc-note">
          Each $5,000 off the sale price costs {fmt(Math.abs(perK))} of profit; selling 30 days later than {fmtDate(main.f.saleDate)} costs {fmt(Math.abs(perDay))} in interest and holding.
        </div>
      </section>
    </div>
  );
}
