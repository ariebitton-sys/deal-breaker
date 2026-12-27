
// ============================================================================
// v160 — FINANCING in the Flip analysis: who brings the money to start the deal, side by side
// ============================================================================
// The arithmetic is fundSplit, fundMove and fundRole in pipeline_core.jsx. The colors are the ones of Capital deployed.
const FUND_LOOK = {
  lender: { name: "Lender", what: "An outside loan", color: "#F59E0B", ink: "#3B1D00" },
  investor: { name: "Investor", what: "A flat return", color: "#7C3AED", ink: "#FFFFFF" },
  kappa: { name: "Kappa", what: "Our own money", color: "#2563EB", ink: "#FFFFFF" },
};
const FUND_STEP = 500;
// whole percents that add up to 100
function fundShares(F) {
  const raw = FUND_KEYS.map((k) => (F.need > 0 ? (F[k] / F.need) * 100 : 0));
  const out = raw.map(Math.floor);
  let left = Math.round(raw.reduce((a, b) => a + b, 0)) - out.reduce((a, b) => a + b, 0);
  raw
    .map((v, j) => [v - Math.floor(v), j])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, j]) => left-- > 0 && out[j]++);
  return Object.fromEntries(FUND_KEYS.map((k, j) => [k, out[j]]));
}
// whether an element is narrower than px: a phone, or a small window on a computer
function useNarrow(ref, px) {
  const phone = usePhone();
  const [on, setOn] = useState(phone);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return setOn(phone);
    const look = () => el.clientWidth > 0 && setOn(el.clientWidth < px);
    look();
    const o = new ResizeObserver(look);
    o.observe(el);
    return () => o.disconnect();
  }, [phone]);
  return on;
}
// i: the deal's inputs, m: what calcDeal makes of them, onSet(patch): writes the fields that changed, inc: the deal is
// missing its price, ARV or hold time, so there's no profit to show yet
function FundingPanel({ i, m, onSet, inc }) {
  const box = useRef(null);
  const narrow = useNarrow(box, 540); // no room for three columns: one under the other, and the terms open on a tap
  const [open, setOpen] = useState("");
  const [again, setAgain] = useState({}); // a box is drawn again once it's typed in: an amount out of reach shows what it became
  // a slider on the move: the panel follows it, and the deal gets it when it's let go (one step to undo)
  const [live, setLive] = useState(null);
  const pend = useRef(null);
  const send = useRef(onSet);
  send.current = onSet;
  const ends = useRef(null);
  const end = (keep) => {
    if (ends.current) Object.keys(ends.current).forEach((e) => window.removeEventListener(e, ends.current[e]));
    ends.current = null;
    const p = pend.current;
    if (!p) return;
    pend.current = null;
    setLive(null);
    if (keep) send.current(p);
  };
  const done = () => end(true);
  const move = (k, v) => {
    if (!ends.current) {
      // it can be let go anywhere on the screen; a finger that was scrolling the page over it moved nothing
      ends.current = { pointerup: done, pointercancel: () => end(false) };
      Object.keys(ends.current).forEach((e) => window.addEventListener(e, ends.current[e]));
    }
    pend.current = fundMove(i, k, v);
    setLive(pend.current);
  };
  useEffect(() => () => done(), []);
  const now = live ? { ...i, ...live } : i;
  const M = live ? calcDeal(now) : m;
  const F = M.fund;
  const price = num(now.purchase);
  const has = price > 0;
  const share = fundShares(F);
  const draws = now.rehabFunding === "draws";
  const kappaOnPrice = now.purchaseLender === "kappa"; // a deal from before v160
  const usual = fundIsUsual(now);
  const costs = {
    lender: num(now.points) + (kappaOnPrice ? 0 : M.interestPurchase) + (draws ? M.interestRehab + M.drawFees : 0),
    investor: M.investorInterest,
    kappa: (draws ? 0 : M.interestRehab) + M.interestMore + (kappaOnPrice ? M.interestPurchase : 0),
  };
  const ofPrice = kappaOnPrice ? 0 : has ? F.onPrice / price : now.loanOnPurchasePct;
  const rate = (x) => `${+((x || 0) * 100).toFixed(2)}%`;
  const months = (h) => `${+(h || 0).toFixed(1)} ${h === 1 ? "month" : "months"}`;
  const brief = {
    lender: `${rate(now.intRatePurchase)} a year`,
    investor: `${rate(now.investorRate)} flat`,
    kappa: `${rate(fundKappaRate(now))} a year`,
  };
  const type = (box, p) => {
    onSet(p);
    setAgain((x) => ({ ...x, [box]: (x[box] || 0) + 1 }));
  };
  const pctIn = (label, value, onValue, step) => <Field label={label} value={+((value || 0) * 100).toFixed(4)} onChange={(v) => onValue(v / 100)} suffix="%" step={step} />;
  // the lender's draws for the rehab: under the three columns, or with its other terms when there's no room
  const drawTerms = draws ? (
    <div className="fund-dr">
      <b>
        The lender's draws for the rehab, {fmt(F.draws)}
        {F.draws > 0.5 && now.holdMonths > 0 && <small>interest from each draw's date, {months(M.rehabMonthsOutstanding)} on average</small>}
      </b>
      {pctIn("Of the rehab", now.loanOnRehabPct, (v) => onSet({ loanOnRehabPct: v }), 5)}
      {pctIn("Rate a year", now.intRateRehab, (v) => onSet({ intRateRehab: v }), 0.25)}
      <Field label="No. of draws" value={now.drawCount} onChange={(v) => onSet({ drawCount: Math.max(1, Math.round(v || 1)) })} step={1} hint={M.drawAmount > 0 ? `${fmt(M.drawAmount)} each` : undefined} />
      <Field label="Over" value={now.drawMonths} onChange={(v) => onSet({ drawMonths: v })} suffix="months" step={0.5} hint={now.drawMonths > now.holdMonths ? "capped at the hold time" : undefined} />
      <Field label="Fee per draw" value={now.drawFee} onChange={(v) => onSet({ drawFee: v })} prefix="$" step={25} />
    </div>
  ) : null;
  const terms = {
    lender: () => (
      <React.Fragment>
        <label className="fund-f">
          <span>Of the price</span>
          <FinNum
            key={"price" + (again.price || 0)}
            value={Math.round(ofPrice * 10000) / 10000}
            pct
            suffix="%"
            label="Loan, share of the price"
            onCommit={(p) => type("price", has ? { ...fundMove(i, "lender", price * p + F.draws), ...(price * p + F.draws <= F.need ? { loanOnPurchasePct: Math.max(0, p) } : {}) } : { loanOnPurchasePct: Math.max(0, p) })}
          />
        </label>
        {pctIn("Rate a year", now.intRatePurchase, (v) => onSet({ intRatePurchase: v }), 0.25)}
        <Field label="Points / lender fees" value={now.points} onChange={(v) => onSet({ points: v })} prefix="$" />
        <label className="fund-ck">
          <input type="checkbox" checked={draws} onChange={(e) => onSet(fundDraws(i, e.target.checked))} />
          <span>Pays the rehab too, in draws</span>
        </label>
        {narrow && drawTerms}
      </React.Fragment>
    ),
    investor: () => pctIn("Return, flat", now.investorRate, (v) => onSet({ investorRate: v }), 0.5),
    kappa: () => pctIn("Rate a year", fundKappaRate(now), (v) => onSet(draws ? { kappaRate: v } : { intRateRehab: v }), 0.25),
  };
  const notes = {
    lender: has && ofPrice > 1.0001 ? <p className="fund-n warn">More than the price itself.</p> : null,
    investor: null,
    kappa:
      F.old && F.cash > 0.5 ? (
        <p className="fund-n">{fmt(F.cash)} of it has no interest, as this deal was set up before.</p>
      ) : has && now.kappaAmount != null && F.auto !== "kappa" && !draws && num(now.repair) > 0 ? (
        <button type="button" className="link-btn fund-n" onClick={() => onSet({ kappaAmount: null, loanOnRehabPct: 1 })}>
          Back to the whole rehab, {fmt(num(now.repair))}
        </button>
      ) : null,
  };
  // over how long: a rate a year is easier to weigh against a flat return with it
  const costNote = (k) => (F[k] > 0.5 && costs[k] > 0.5 ? `${+((costs[k] / F[k]) * 100).toFixed(1)}% of its money${k !== "investor" && now.holdMonths > 0 ? ` in ${months(now.holdMonths)}` : ""}` : "");
  const need = [`purchase ${fmt(price)}`, `rehab ${fmt(num(now.repair))}`, `buying costs ${fmt(M.totalBuying)}`, ...(num(now.points) > 0 ? [`lender fees ${fmt(num(now.points))}`] : [])];
  return (
    <div className={"fund" + (narrow ? " narrow" : "")} ref={box}>
      <div className="fund-need">
        <span>Money needed to start</span>
        <b>{has ? fmt(F.need) : "—"}</b>
        <em>{has ? need.join(" + ") : "Fill in the purchase price and the rehab, and it's divided here."}</em>
      </div>
      {has && (
        <div className="fund-bar" role="img" aria-label={FUND_KEYS.map((k) => `${FUND_LOOK[k].name} ${share[k]}%`).join(", ")}>
          {FUND_KEYS.map((k) =>
            F[k] > 0.5 ? (
              <span key={k} className="keep-color" style={{ flexGrow: F[k], background: FUND_LOOK[k].color, color: FUND_LOOK[k].ink }}>
                {share[k] >= 9 ? `${share[k]}%` : ""}
              </span>
            ) : null,
          )}
        </div>
      )}
      <div className="fund-cols" role="group" aria-label="Who brings the money">
        {FUND_KEYS.map((k) => {
          const L = FUND_LOOK[k],
            rest = has && F.auto === k && !F.old,
            isOpen = !narrow || open === k;
          return (
            <section key={k} className={"fund-c" + (rest ? " rest" : "")} data-src={k} aria-label={L.name}>
              <div className="fund-h">
                <i className="keep-color" style={{ background: L.color }} />
                <b>{L.name}</b>
                <span>{has ? `${share[k]}%` : ""}</span>
                {!narrow && <small>{L.what}</small>}
              </div>
              <FinNum key={"amount" + (again[k] || 0)} value={has ? Math.round(F[k]) : ""} onCommit={(v) => type(k, fundMove(i, k, v))} prefix="$" label={`${L.name}, amount`} disabled={!has} />
              <input
                type="range"
                className="fund-sl"
                style={{ "--fund-c": L.color, "--fund-p": `${has ? (F[k] / F.need) * 100 : 0}%` }}
                min={0}
                max={has ? Math.max(FUND_STEP, Math.ceil(F.need / FUND_STEP) * FUND_STEP) : FUND_STEP}
                step={FUND_STEP}
                value={has ? Math.round(F[k]) : 0}
                disabled={!has}
                aria-label={`${L.name}, slider`}
                aria-valuetext={has ? fmt(F[k]) : ""}
                onChange={(e) => move(k, Number(e.target.value))}
                onKeyUp={done}
                onBlur={done}
              />
              <label className="fund-r" title={`${L.name} brings whatever the other two don't`}>
                <input type="radio" name="fund-rest" checked={rest} disabled={!has} onChange={() => onSet(fundRole(i, k, F))} />
                <span>Takes the rest</span>
              </label>
              {narrow && (
                <button type="button" className="fund-more" aria-expanded={isOpen} aria-label={`${L.name}'s terms: ${brief[k]}, ${fmt(costs[k])}`} onClick={() => setOpen(isOpen ? "" : k)}>
                  {brief[k]}, {fmt(costs[k])}
                  <Icon name="down" size={14} style={{ transform: isOpen ? "rotate(180deg)" : "none" }} />
                </button>
              )}
              {notes[k]}
              {isOpen && <div className="fund-t">{terms[k]()}</div>}
              {!narrow && (
                <div className="fund-cost">
                  <span>Costs the deal</span>
                  <b>{fmt(costs[k])}</b>
                  <em>{costNote(k)}</em>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {!narrow && drawTerms}
      {has && (
        <div className="fund-sum">
          <span>
            All the financing <b>{fmt(M.totalFinancing)}</b>
          </span>
          {!inc && (
            <span>
              Net profit <b className={M.netProfit < 0 ? "neg" : ""}>{fmt(M.netProfit)}</b>
            </span>
          )}
          {!usual && (
            <button type="button" className="link-btn" onClick={() => onSet(fundUsual(i))} title="The lender 80% of the price, Kappa the rehab, the investor the rest">
              Back to the usual split{!inc ? `, net profit ${fmt(calcDeal({ ...i, ...fundUsual(i) }).netProfit)}` : ""}
            </button>
          )}
        </div>
      )}
      {has &&
        (F.old && F.over > 0.5 ? (
          <p className="fund-foot warn">As this deal was set up before, the three add up to {fmt(F.over)} more than it needs. Change one of them and they balance.</p>
        ) : (
          <p className="fund-foot">Type an amount or move a slider. The one that takes the rest moves with it, so the three always add up to {fmt(F.need)}.</p>
        ))}
    </div>
  );
}
