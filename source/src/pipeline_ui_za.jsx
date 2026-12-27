// ============================================================================
// v155 — the printed pages. "Print or save as PDF" printed the screen as it stood: the address lost its first digit,
// names and columns were cut, and nothing said whose page it was or of what day. Every deal page now prints under a
// head (Kappa, the address, the screen, the date), and the Flip analysis and the Expenses print pages of their own,
// with every line in full tables. They're made when the browser is about to print and never show on the screen.
// ============================================================================
function usePrinting() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // the page has to be there before the browser takes its picture of it, so this change isn't put off
    const start = () => (ReactDOM.flushSync ? ReactDOM.flushSync(() => setOn(true)) : setOn(true));
    const end = () => setOn(false);
    window.addEventListener("beforeprint", start);
    window.addEventListener("afterprint", end);
    return () => {
      window.removeEventListener("beforeprint", start);
      window.removeEventListener("afterprint", end);
    };
  }, []);
  return on;
}
function PrintHead({ address, title, sub }) {
  return (
    <header className="prt-head">
      {window._KAPPA_LOGO && <img className="keep-color" src={window._KAPPA_LOGO} alt="Kappa Real Estate Investments" />}
      <div>
        <h1 dir="auto">{String(address || "").trim() || "New deal"}</h1>
        <p>
          <b>{title}</b>
          {sub ? `. ${sub}` : ""}
        </p>
      </div>
      <span>
        As of
        <b>{fmtDate(todayISO())}</b>
      </span>
    </header>
  );
}
// t: { h, note, cols, al ("l" text, "w" text on one line, "n" number, one letter a column), rows, total }
function PrintTable({ t }) {
  const cls = (i) => (t.al[i] === "l" ? undefined : t.al[i]);
  const row = (r, k, c) => (
    <tr key={k} className={c}>
      {r.map((x, i) => (
        <td key={i} className={cls(i)} dir={t.al[i] === "n" ? undefined : "auto"}>
          {x}
        </td>
      ))}
    </tr>
  );
  return (
    <section className="prt-t">
      <h2>
        {t.h}
        {t.note && <small>{t.note}</small>}
      </h2>
      <table>
        {t.cols && (
          <thead>
            <tr>
              {t.cols.map((c, i) => (
                <th key={i} className={cls(i)}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {t.rows.map((r, i) => row(r, i, r.k))}
          {t.total && row(t.total, "t", "sum")}
        </tbody>
      </table>
    </section>
  );
}
// a page of its own instead of the screen: { address, title, sub, facts: [[label, value, note]], lines, rows }; a row is a
// table, or two columns of them. A table with no lines is left out.
function PrintDoc({ doc }) {
  const has = (t) => t && t.rows.length > 0;
  const colsOf = (r) => (Array.isArray(r) ? r.map((c) => (Array.isArray(c) ? c : [c]).filter(has)) : [[r].filter(has)]).filter((c) => c.length);
  useEffect(() => {
    document.body.classList.add("prt-on");
    return () => document.body.classList.remove("prt-on");
  }, []);
  return ReactDOM.createPortal(
    <div className="prt">
      <PrintHead address={doc.address} title={doc.title} sub={doc.sub} />
      {doc.facts.length > 0 && (
        <div className="prt-facts">
          {doc.facts.map(([k, v, s]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{v}</b>
              {s && <em>{s}</em>}
            </div>
          ))}
        </div>
      )}
      {(doc.lines || []).map((l, i) => (
        <p key={i} className="prt-line">
          {l}
        </p>
      ))}
      {doc.rows.map((r, i) => {
        const cs = colsOf(r);
        return cs.length ? (
          <div key={i} className={"prt-row" + (cs.length > 1 ? " c2" : "")}>
            {cs.map((c, j) => (
              <div key={j}>
                {c.map((t) => (
                  <PrintTable key={t.h} t={t} />
                ))}
              </div>
            ))}
          </div>
        ) : null;
      })}
    </div>,
    document.body,
  );
}

const prtMoney = (v) => (v < 0 ? "−" : "") + fmt(Math.abs(v));

// ---------- the project at a glance, from its Overview ----------
function printOverviewDoc({ address, stage, context, health, alerts, kpis, dates, pays, tasks, contacts, today }) {
  const open = (tasks || []).filter((t) => !t.from || t.from <= today).slice().sort(sortTasks);
  return {
    address,
    title: "Project status",
    sub: [stageMeta(stage).label, context].filter(Boolean).join(", "),
    facts: kpis.map(([l, v, , hint]) => [l, v, hint]),
    lines: health ? [`${health.label}${alerts.length ? `: ${alerts.map((a) => a.text).join(". ")}.` : ". Nothing needs attention."}`] : [],
    rows: [
      [
        { h: "Key dates", al: "ln", rows: dates.filter((x) => x[1]).map(([l, d]) => [l, fmtDate(d)]) },
        { h: "Open tasks", al: "ln", rows: open.map((t) => [t.label, t.due ? `${fmtDate(t.due)}${t.due < today ? ", late" : ""}` : "no date"]) },
      ],
      { h: "Payments ahead", cols: ["Payment", "For", "Date", "Amount"], al: "llwn", rows: pays.map((x) => [x.l, x.sub || "", x.date ? `${x.est ? "about " : ""}${fmtDate(x.date)}` : "no date yet", fmt(x.amt)]), total: pays.length > 1 ? ["Total", "", "", fmt(pays.reduce((t, x) => t + x.amt, 0))] : null },
      { h: "Project team", cols: ["Role", "Name", "Phone", "Email"], al: "llwl", rows: (contacts || []).map((c) => [ctRoles(c).join(", "), [c.name, c.company].filter(Boolean).join(", "), c.phone || "", c.email || ""]) },
    ],
  };
}

// ---------- the Flip analysis ----------
function printAnalysisDoc({ address, stage, mgmt, date, yearBuilt, m, deal, mao, uw, repairs, itemized, fc, baseline }) {
  const inc = deal.incomplete;
  const h = num(uw.holdMonths);
  const mo = `${h} ${h === 1 ? "month" : "months"}`;
  const rate = (x) => `${+((x || 0) * 100).toFixed(2)}%`;
  const share = (v) => (num(uw.arv) > 0 ? `${((v / uw.arv) * 100).toFixed(1)}%` : "—");
  const plain = (v) => num(v).toLocaleString("en-US");
  const draws = uw.rehabFunding === "draws";
  const txn = (items, basis, of, types, labels) =>
    TXN_TEMPLATE.filter((t) => items && items[t.key] && items[t.key].on).map((t) => {
      const it = items[t.key];
      const pctd = (it.type || (types && types[t.key]) || t.type) === "pct";
      const v = parseFloat(it.val) || 0;
      return [(labels && labels[t.key]) || t.label, pctd ? `${v}% ${of}` : "Fixed amount", fmt(pctd ? (v / 100) * basis : v)];
    });
  const parts = [
    ["Purchase price", m.purchase],
    ["Rehab", m.repair],
    ["Project manager", m.pmFee || 0],
    ["Financing", m.totalFinancing],
    ["Holding", m.totalHolding],
    ["Buying costs", m.totalBuying],
    ["Selling costs", m.totalSelling],
  ];
  const gap = num(m.netProfit) - num(deal.threshold);
  const graded = isGraded(stage, mgmt.dead && mgmt.dead.fromStage);
  const lines = [];
  if (fc && fc.price > 0) lines.push(`The forecast today: ${fmt(fc.profit)} profit, selling for ${fmt(fc.price)}${fc.saleDate ? ` on ${fmtDate(fc.saleDate)}` : ""}, with what was spent so far.`);
  if (baseline && baseline.m) lines.push(`The plan the deal was bought on, saved ${fmtDate(baseline.date)}: ${fmt(baseline.m.netProfit)} profit.`);
  const holdRows = [
    ["Property taxes", num(uw.taxAnnual) / 12],
    ["Insurance", num(uw.insMonthly)],
    ["HOA", num(uw.hoaMonthly)],
    ["Gas", num(uw.utilGas)],
    ["Water", num(uw.utilWater)],
    ["Electric", num(uw.utilElec)],
    ["Other holding", num(uw.miscHold)],
  ].filter((x) => x[1] > 0);
  const fix = (repairs || []).filter((r) => num(r.qty) > 0);
  return {
    address,
    title: "Flip analysis",
    sub: [stageMeta(stage).label, mgmt.source].filter(Boolean).join(", "),
    facts: [
      ["Net profit", inc ? "—" : fmt(m.netProfit), inc || !graded ? "" : gap >= 0 ? `${fmt(gap)} above the target` : `${fmt(-gap)} short of the target`],
      ...(graded ? [["Grade", inc ? "—" : deal.grade === "REJECT" ? "Reject" : deal.grade, `risk level ${deal.riskLevel} of 5, target ${fmt(deal.threshold)}`]] : []),
      ["Return on cost", inc ? "—" : pct(m.roi), inc ? "" : `${pct(m.roiAnnual)} a year`],
      ["Max offer", inc || mao.target == null ? "—" : fmt(mao.target), inc || mao.walk == null ? "" : `walk away above ${fmt(mao.walk)}`],
      ["Kappa cash", inc ? "—" : fmt(m.kappaCash), !inc && m.kappaLoan > 0 ? `${fmt(m.kappaLoan)} of it lent by Kappa` : ""],
    ],
    lines,
    rows: [
      [{
        h: "The deal",
        al: "ln",
        rows: [
          ["After repair value (ARV)", fmt(uw.arv)],
          ["Purchase price", fmt(uw.purchase)],
          ["Rehab estimate", fmt(m.repair)],
          ["Hold time", mo],
          ["Square footage", num(uw.sqft) > 0 ? plain(uw.sqft) : "—"],
          ["ARV per sq ft", num(uw.sqft) > 0 && num(uw.arv) > 0 ? fmt(uw.arv / uw.sqft) : "—"],
          ["Purchase and rehab per sq ft", num(uw.sqft) > 0 && Number.isFinite(m.costPerSqft) ? fmt(m.costPerSqft) : "—"],
          ["Year built", yearBuilt || "—"],
          ["Analysis date", date ? fmtDate(date) : "—"],
        ],
      },
      {
        h: `Where the ${fmt(uw.arv)} goes`,
        cols: ["", "Of the ARV", "Amount"],
        al: "lnn",
        rows: [...parts.map(([l, v]) => [l, share(v), fmt(v)]), Object.assign(["Total cost", share(m.totalCosts), fmt(m.totalCosts)], { k: "sub" })],
        total: [inc ? "Left after these costs" : "Net profit", share(m.netProfit), fmt(m.netProfit)],
      }],
      {
        h: "Financing",
        cols: ["", "Terms", "Cost"],
        al: "lln",
        rows: [
          // v160: each share as it really is: one of the three sources may be taking the rest
          ...(m.loanAmountPurchase > 0 ? [["Interest on the purchase loan", `${fmt(m.loanAmountPurchase)} (${rate(m.loanAmountPurchase / (num(uw.purchase) || 1))} of the price) at ${rate(uw.intRatePurchase)} a year for ${mo}, ${uw.purchaseLender === "kappa" ? "a loan from Kappa" : "an outside lender"}`, fmt(m.interestPurchase)]] : []),
          ...(m.loanAmountRehab > 0 ? [["Interest on the rehab loan", `${fmt(m.loanAmountRehab)} (${rate(m.loanAmountRehab / (num(m.repair) || 1))} of the rehab) at ${rate(uw.intRateRehab)} a year${draws ? `, in ${plain(uw.drawCount)} draws over ${plain(uw.drawMonths)} months` : `, a loan from Kappa for ${mo}`}`, fmt(m.interestRehab)]] : []),
          ...(m.fund.more > 0.5 ? [["Interest on Kappa's part of the purchase", `${fmt(m.fund.more)} at ${rate(fundKappaRate(uw))} a year for ${mo}, a loan from Kappa`, fmt(m.interestMore)]] : []),
          ...(num(uw.points) > 0 ? [["Points and lender fees", "Paid at closing", fmt(uw.points)]] : []),
          ...(m.drawFees > 0 ? [["Draw fees", `${plain(uw.drawCount)} draws at ${fmt(uw.drawFee)}`, fmt(m.drawFees)]] : []),
          ...(m.investorAmount > 0 ? [["Investor return", `${rate(uw.investorRate)} of ${fmt(m.investorAmount)}`, fmt(m.investorInterest)]] : []),
        ],
        total: ["Financing", `Loans ${fmt(m.loanAmount)}`, fmt(m.totalFinancing)],
      },
      [{
        h: "Holding costs",
        cols: ["", "A month", `For ${mo}`],
        al: "lnn",
        rows: holdRows.map(([l, v]) => [l, fmt(v), fmt(v * h)]),
        total: ["Holding", fmt(m.totalMonthlyHold), fmt(m.totalHolding)],
      },
      [{ h: "Buying costs", cols: ["", "Set as", "Amount"], al: "lln", rows: txn(uw.buyTxn, num(uw.purchase), "of the price", BUY_TYPE_OVERRIDES, BUY_LABEL_OVERRIDES), total: ["Buying costs", "", fmt(m.totalBuying)] },
      { h: "Selling costs", cols: ["", "Set as", "Amount"], al: "lln", rows: txn(uw.sellTxn, num(uw.arv), "of the ARV"), total: ["Selling costs", "", fmt(m.totalSelling)] }]],
      itemized && {
        h: "Rehab estimate",
        note: `${fix.length} ${fix.length === 1 ? "line" : "lines"}`,
        cols: ["Item", "Group", "How it's priced", "Amount"],
        al: "llln",
        rows: fix.map((r) => [
          r.note ? (
            <React.Fragment>
              {r.label}
              <small>{r.note}</small>
            </React.Fragment>
          ) : (
            r.label
          ),
          r.group,
          r.per === "pct" ? `${plain(r.price)}% of the other lines` : r.per ? `${fmt2(r.price)} ${repairUnit(r)}` : r.lump ? "Lump sum" : `${plain(r.qty)} at ${fmt(r.price)}`,
          fmt(r.amount),
        ]),
        total: ["Rehab estimate", "", "", fmt(m.repair)],
      },
    ],
  };
}

// ---------- Expenses: the ledger, line by line ----------
function printLedgerDoc({ address, stage, actuals, m, baseline, fsc, fc }) {
  const list = [...(actuals || [])].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")) || (a.id || 0) - (b.id || 0));
  const owed = list.filter((a) => a.unpaid).reduce((t, a) => t + amtOf(a), 0);
  const total = list.reduce((t, a) => t + amtOf(a), 0);
  const cats = budgetCats(baseline ? baseline.m : m, actuals, fsc);
  const budget = cats.reduce((t, c) => t + c.budget, 0);
  const paidTo = (a) => (a.payee ? ctLabel(a.payee) : a.vendor || "");
  return {
    address,
    title: "Expenses",
    sub: stageMeta(stage).label,
    facts: [
      ["Paid so far", fmt(total - owed), `${list.length} ${list.length === 1 ? "line" : "lines"} on the ledger`],
      ["Not paid yet", fmt(owed), ""],
      ["Budget to the sale", fmt(budget), fsc ? "rehab and project manager from the forecast" : baseline ? "from the original plan" : "from the analysis"],
      ...(fc && fc.price > 0 ? [["Forecast profit", fmt(fc.profit), `selling for ${fmt(fc.price)}`]] : []),
    ],
    rows: [
      {
        h: "Every line",
        cols: ["Date", "What for", "Paid to", "Category", "Amount"],
        al: "wllln",
        rows: list.map((a) => [
          a.date ? fmtDate(a.date) : "—",
          <React.Fragment>
            {a.label || entryTitle(a).title}
            {a.unpaid && <small>Not paid yet</small>}
          </React.Fragment>,
          paidTo(a),
          catShort(catOf(a)),
          fmt2(amtOf(a)),
        ]),
        total: ["", "Total", "", "", fmt2(total)],
      },
      {
        h: "By category",
        cols: ["", "Spent", "Budget", "Left"],
        al: "lnnn",
        rows: cats.filter((c) => c.actual || c.budget).map((c) => [catShort(c.cat), prtMoney(c.actual), c.budget ? fmt(c.budget) : "—", c.budget ? prtMoney(c.budget - c.actual) : "—"]),
        total: ["Total", prtMoney(total), fmt(budget), prtMoney(budget - total)],
      },
    ],
  };
}
