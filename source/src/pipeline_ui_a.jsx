// ============================================================================
// v26 — PIPELINE UI (part A): primitives, stage bar, transitions, conflicts
// ============================================================================
const lblSt = () => ({
  display: "block",
  fontSize: "calc(13px * var(--fs, 1))",
  color: T.txtDim,
  marginBottom: 5,
  letterSpacing: "0",
  fontWeight: 500,
});
const inSt = () => ({
  width: "100%",
  padding: "9px 10px",
  border: `1px solid ${T.border}`,
  borderRadius: 6,
  fontSize: "calc(14.5px * var(--fs, 1))",
  fontFamily: FONT,
  background: T.inputBg,
  color: T.txt,
  outline: "none",
  boxSizing: "border-box",
  colorScheme: "light",
});
const subHead = (color) => ({
  fontSize: "calc(12px * var(--fs, 1))",
  fontWeight: 700,
  letterSpacing: "0",
  color: color || T.tealLt,
  margin: "4px 0 8px",
});
const smallBtn = (bg, color) => ({ ...bs(bg, color), fontSize: "calc(12.5px * var(--fs, 1))", padding: "6px 11px" });
const iconBtn = (color) => ({
  background: "transparent",
  border: "none",
  cursor: "pointer",
  fontSize: "calc(15px * var(--fs, 1))",
  color: color || T.txtMute,
  padding: "2px 5px",
  lineHeight: 1,
});

function TextIn({ label, value, onChange, type = "text", placeholder, hint, style, onKeyDown, autoFocus, aria }) {
  return (
    <label style={{ display: "block", marginBottom: 12, ...style }}>
      {label && <span style={lblSt()}>{label}</span>}
      <input
        type={type}
        value={value || ""}
        placeholder={placeholder}
        aria-label={aria}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        style={{ ...inSt(), fontFamily: type === "date" || type === "time" ? MONO : FONT, fontSize: type === "date" || type === "time" ? "calc(13.5px * var(--fs, 1))" : "calc(14.5px * var(--fs, 1))" }}
      />
      {hint && <span style={{ display: "block", fontSize: "calc(11.5px * var(--fs, 1))", color: T.txtMute, marginTop: 4, fontFamily: MONO }}>{hint}</span>}
    </label>
  );
}
function SelectIn({ label, value, onChange, options, style, placeholder, aria }) {
  return (
    <label style={{ display: "block", marginBottom: 12, ...style }}>
      {label && <span style={lblSt()}>{label}</span>}
      <select value={value || ""} onChange={(e) => onChange(e.target.value)} aria-label={aria} style={{ ...inSt(), cursor: "pointer" }}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o];
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
    </label>
  );
}
function Chip({ color, children, solid, title }) {
  return (
    <span
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 9px",
        borderRadius: 999,
        fontSize: "calc(12.5px * var(--fs, 1))",
        fontWeight: 600,
        whiteSpace: "nowrap",
        background: solid ? color : `${color}12`,
        color: solid ? "#fff" : color,
        border: "none",
      }}
    >
      {children}
    </span>
  );
}
function Bar({ pct, color, h = 6, marker }) {
  const p = Math.max(0, Math.min(100, pct || 0));
  return (
    <div style={{ position: "relative", height: h, background: "#EEF0F3", borderRadius: 999, overflow: "hidden" }}>
      <div style={{ width: `${p}%`, height: "100%", background: color, transition: "width .3s" }} />
      {marker != null && <div style={{ position: "absolute", top: 0, bottom: 0, left: `${Math.max(0, Math.min(100, marker))}%`, width: 2, background: T.marker }} />}
    </div>
  );
}
// stick: a long window's buttons stay in sight at its bottom while its content scrolls
function Modal({ kicker, title, children, onClose, width = 480, footer, stick }) {
  useBackClose(true, () => onClose && onClose());
  return (
    <div
      className="no-print mdl"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(17,24,39,.36)",
        backdropFilter: "blur(2px)",
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        className="mdl-b"
        onClick={(e) => e.stopPropagation()}
        style={gp({
          padding: "22px 24px",
          maxWidth: width,
          width: "100%",
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 0 0 1px rgba(17,24,39,.06), 0 24px 60px rgba(17,24,39,.22)",
          borderRadius: 20,
          background: "#fff",
        })}
      >
        {kicker && <div className="mdl-k">{kicker}</div>}
        {title && <h3 style={{ margin: "4px 0 16px", fontSize: 21, fontWeight: 800, letterSpacing: "-0.018em", color: T.txt }}>{title}</h3>}
        {children}
        {footer && (
          <div className={stick ? "mdl-stick" : undefined} style={{ display: "flex", gap: 9, flexWrap: "wrap", justifyContent: "flex-end", marginTop: 16 }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
// v150: a question with more than one way forward (the browser's own window has only OK and Cancel).
// actions: [[label, onClick, "main" | "danger" | undefined]…], the recommended one last
function AskWindow({ kicker, title, children, actions, onClose }) {
  return (
    <Modal kicker={kicker} title={title} width={500} onClose={onClose}>
      <div className="ask-t">{children}</div>
      <div className="ask-a">
        <button style={btnGhost()} onClick={onClose}>
          Cancel
        </button>
        {actions.map(([l, fn, kind]) => (
          <button key={l} style={kind === "main" ? btnPrimary() : kind === "danger" ? { ...btnPrimary(), background: T.red, borderColor: T.red } : btnGhost()} onClick={fn}>
            {l}
          </button>
        ))}
      </div>
    </Modal>
  );
}
function Note({ children, tone }) {
  const c = tone || T.teal;
  return (
    <div
      style={{
        fontSize: "calc(13px * var(--fs, 1))",
        lineHeight: 1.55,
        color: T.txtDim,
        background: `${c}0d`,
        border: `1px solid ${c}2b`,
        borderRadius: 8,
        padding: "9px 11px",
        margin: "4px 0 12px",
      }}
    >
      {children}
    </div>
  );
}
function CheckRow({ checked, onChange, children, disabled }) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        fontSize: "calc(13.5px * var(--fs, 1))",
        color: disabled ? T.txtMute : T.txt,
        margin: "6px 0",
        cursor: disabled ? "default" : "pointer",
        lineHeight: 1.45,
      }}
    >
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 2 }} />
      <span>{children}</span>
    </label>
  );
}
const grid2 = { display: "grid", gap: 12 };

// ---------- Stage bar (deal workspace) ----------
const NEXT_ACTION_LABEL = {
  walk: "Schedule a walkthrough",
  contract: "Mark under contract",
  rehab: "Mark purchase closed",
  market: "List on market",
  sold: "Mark as sold",
};
// Stage actions live in the project header on every project page: the next stage (the one filled button), plus
// "Move back" and "Mark dead" under More. A dead deal offers "Restore deal".
// v162: a walkthrough isn't a must, so from the analysis there are two ways on: the filled button is the walkthrough and
// the contract is under More (also), and the other way round once the seller accepted an offer.
function stageActs(stage, history, offers) {
  if (stage === "dead") return { restore: true };
  const i = Math.max(0, stageIdx(stage));
  const act = { next: i < STAGES.length - 1 ? STAGES[i + 1] : null, prev: stageBefore(stage, history), kill: stage !== "sold" };
  if (stage !== "analyzing") return act;
  const ways = [stageMeta("walk"), stageMeta("contract")];
  if (acceptedOffer(offers)) ways.reverse();
  return { ...act, next: ways[0], also: ways[1] };
}

// ---------- v157: dates that can't be ----------
// Said in amber where they're typed (a stage's window and its own panel), and nothing is blocked: a date can be odd and
// right. d: ISO days by name; keys: the ones on screen, so only what can be fixed there is said.
const DATE_NAMES = {
  contract: "the contract date",
  inspection: "the end of the inspection period",
  expected: "the expected closing",
  closing: "the purchase closing",
  start: "the rehab's start",
  target: "the target completion",
  end: "the rehab's completion",
  list: "the list date",
  buyer: "the buyer's contract",
  buyerExpected: "the sale's expected closing",
  sale: "the sale",
};
const DATE_ORDER = [
  ["inspection", "contract"],
  ["expected", "contract"],
  ["closing", "contract"],
  ["start", "closing"],
  ["target", "start"],
  ["target", "closing"],
  ["end", "start"],
  ["end", "closing"],
  ["list", "closing"],
  ["buyer", "list"],
  ["buyerExpected", "buyer"],
  ["sale", "buyer"],
  ["sale", "list"],
  ["sale", "closing"],
];
const DATE_DONE = ["contract", "closing", "start", "end", "sale"]; // what has happened can't be ahead
const stageDates = (mg) => ({
  contract: mg.contract.date, inspection: mg.contract.inspectionEnd, expected: mg.contract.expectedClosing, closing: mg.closing.date,
  start: mg.rehab.startDate, target: mg.rehab.targetEnd, end: mg.rehab.endDate, list: mg.listing.date, buyer: mg.buyer.date, buyerExpected: mg.buyer.expectedClosing, sale: mg.sale.date,
});
function dateNotes(d, keys, today) {
  const t = today || todayISO();
  const ok = (k) => !!parseISO(d[k]);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const out = [];
  const said = {};
  DATE_ORDER.forEach(([a, b]) => {
    if (!ok(a) || !ok(b) || !(d[a] < d[b]) || !(keys.includes(a) || keys.includes(b)) || said[a]) return;
    said[a] = 1; // one line for each date that's off
    out.push(`${cap(DATE_NAMES[a])} (${fmtDate(d[a])}) is before ${DATE_NAMES[b]} (${fmtDate(d[b])}).`);
  });
  DATE_DONE.forEach((k) => keys.includes(k) && ok(k) && d[k] > t && out.push(`${cap(DATE_NAMES[k])} (${fmtDate(d[k])}) is in the future.`));
  return out;
}
function DateNotes({ dates, keys }) {
  const l = dateNotes(dates, keys);
  if (!l.length) return null;
  return (
    <div className="date-notes" role="status">
      <Icon name="alert" size={15} stroke={2} />
      <div>
        {l.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
    </div>
  );
}
// the last offer of ours the seller accepted, and the buyer's offer we did
const acceptedOffer = (offers) => (offers || []).filter((o) => o.status === "Accepted").pop() || null;

// v169: the price the house went for, with how far our best offer was from it
function TookField({ value, onChange, mgmt }) {
  const ask = num(mgmt.found && mgmt.found.ask),
    v = num(value),
    best = bestOffer(mgmt.offers);
  const hint = v > 0 ? [ask > 0 && v === ask ? "The asking price" : "", lostGap(v, best)].filter(Boolean).join(", ") : "Leave it at 0 if you don't know";
  return <Field label="The price the seller took" value={v} onChange={onChange} prefix="$" step={1000} hint={hint} />;
}
const moneyList = (l) => uwList(l.map((o) => fmt(num(o.amount))));

// ---------- Stage transition modal ----------
function TransitionModal({ kind, ctx, onConfirm, onClose }) {
  const { mgmt, purchase, arv, holdMonths, m, actuals, stage, preview, rehabFunding, intRatePurchase, inputs } = ctx;
  const t = todayISO();
  const hasTag = (tag) => (actuals || []).some((a) => a.tag === tag);
  // v151: the loan as entered on the Financing card (else the plan's). When Kappa is the lender it pays for everything
  // as it's spent, so there's one interest line, on what was really paid and from the day it was
  const saleL = finLenderOf(mgmt.financing || {}, inputs || {}, m, mgmt);
  const saleInv = finInvestorsOf(mgmt.financing || {}, inputs || {}, m, mgmt);
  const kappaLender = saleL.kind === "kappa";
  // what Kappa lends beside another lender: the rehab, and the part of the purchase it pays
  const inRehab = rehabFunding === "draws" ? 0 : m.loanAmountRehab || 0;
  const kappaLends = inRehab + num(m.fund && m.fund.more);
  const loanAt = (date) => finPosition(saleL, saleInv, mgmt.draws, date, finSpend(actuals));
  const [f, setF] = useState(() => {
    switch (kind) {
      case "walk":
        return visitStart(mgmt, t);
      // v157: every window opens with what the deal already has: moved back and forward again, a stage keeps its dates and
      // prices (the rehab's start was erased, and its target replaced)
      case "contract": {
        // the price: the offer that was accepted, unless the deal was already under contract after it; else the analysis
        const C = mgmt.contract;
        const o = acceptedOffer(mgmt.offers);
        const was = num(C.price) > 0 && !!C.date;
        const byOffer = !!o && num(o.amount) > 0 && !(was && String(C.date) >= String(o.date || ""));
        const date = (was && !byOffer && C.date) || t;
        return {
          date,
          price: byOffer ? num(o.amount) : was ? num(C.price) : purchase || 0,
          offer: byOffer ? o : null,
          was: was && !byOffer ? C.date : "",
          expectedClosing: C.expectedClosing || addDaysISO(date, 30),
          inspectionEnd: C.inspectionEnd || addDaysISO(date, 10),
          emd: num(C.emd),
          updatePurchase: true,
          logEmd: !(ledgerEmd(actuals) > 0),
        };
      }
      case "rehab": {
        const ec = mgmt.contract.expectedClosing;
        const was = mgmt.closing.date;
        const cd = was || (ec && ec <= t ? ec : t);
        return {
          closingDate: cd,
          was,
          price: (was && num(mgmt.closing.price)) || num(mgmt.contract.price) || purchase || 0,
          started: !!mgmt.rehab.startDate,
          startDate: mgmt.rehab.startDate || cd,
          targetEnd: mgmt.rehab.targetEnd || addMonthsISO(cd, Math.max(1, (holdMonths || 4) - 2)),
          logPurchase: !hasTag("purchase_price"),
          readStmt: !hasTag("stmt_buy"),
        };
      }
      case "market":
        return {
          listDate: mgmt.listing.date || t,
          was: mgmt.listing.date,
          listPrice: num(mgmt.listing.price) || arv || 0,
          agent: mgmt.listing.agent || "",
          rehabEnd: mgmt.rehab.endDate || t,
          rehabStart: mgmt.rehab.startDate || "",
          dropBuyer: !!mgmt.buyer.date,
          doneStages: false,
        };
      case "sold": {
        const be = mgmt.buyer.expectedClosing;
        const saleDate = be && be <= t ? be : t;
        // the investors' return from the deal's financing terms when they were entered, else the plan's
        const realInv = mgmt.financing && Array.isArray(mgmt.financing.investors) ? mgmt.financing.investors : null;
        const invRet = realInv ? finPosition({}, realInv, [], saleDate).inv.filter((x) => !x.paidBack).reduce((s, x) => s + x.ret, 0) : m.investorInterest || 0;
        return {
          saleDate,
          salePrice: num(mgmt.buyer.price) || num(mgmt.listing.price) || arv || 0,
          addInvestor: !hasTag("investor_return") && invRet > 0,
          investorAmt: Math.round(invRet),
          addKappaInt: kappaLender && !hasTag("kappa_loan_interest"),
          kappaIntAmt: null,
          addRehabInt: !kappaLender && !hasTag("rehab_loan_interest") && kappaLends > 0,
          rehabIntAmt: null,
          addPurchInt: false,
          purchIntAmt: null,
          readStmt: !hasTag("stmt_sell"),
        };
      }
      case "dead":
        return { reason: DEAD_REASONS[0], note: "", took: num(mgmt.lost && mgmt.lost.price) || num(mgmt.found && mgmt.found.ask), no: true };
      case "rejected":
        return { reason: DEAD_TOOK, note: "", took: num(mgmt.lost && mgmt.lost.price) || num(mgmt.found && mgmt.found.ask), no: true, go: "dead" };
      case "back":
        return { dropSale: true, dropStmt: false, dropEnd: true, fell: false };
      default:
        return {};
    }
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const meta = stageMeta(kind === "back" || kind === "restore" || kind === "dead" || kind === "rejected" ? stage : kind);
  // sold: interest actually accrued from purchase closing to the sale
  const heldFrom = mgmt.closing.date || mgmt.contract.expectedClosing || mgmt.contract.date;
  const heldMonths = kind === "sold" ? monthsBetween(heldFrom, f.saleDate) : null;
  // v151: Kappa's rehab loan is what the rehab really cost (its share of the plan's), not the estimate
  const rehabIn = sumActuals(actuals, "Rehab / Construction");
  // v160: with its part of the purchase, when the plan has one
  const rehabLoan = (rehabIn > 0 && m.repair > 0 ? rehabIn * (inRehab / m.repair) : inRehab) + num(m.fund && m.fund.more);
  const kappaRate = fundKappaRate(inputs);
  const autoRehabInt = heldMonths != null ? Math.round((rehabLoan * kappaRate) / 12 * Math.max(0, heldMonths)) : 0;
  const loanSale = kind === "sold" && f.saleDate ? loanAt(f.saleDate) : null;
  const autoPurchInt = saleL.real && loanSale ? Math.round(loanSale.interestDue) : heldMonths != null ? Math.round(((m.loanAmountPurchase || 0) * intRatePurchase) / 12 * Math.max(0, heldMonths)) : 0;
  const autoKappaInt = kappaLender && loanSale ? Math.round(loanSale.interestDue) : 0;
  const rehabIntAmt = f.rehabIntAmt == null ? autoRehabInt : f.rehabIntAmt;
  const purchIntAmt = f.purchIntAmt == null ? autoPurchInt : f.purchIntAmt;
  const kappaIntAmt = f.kappaIntAmt == null ? autoKappaInt : f.kappaIntAmt;
  let valid = true,
    title = "",
    body = null,
    cta = "Confirm";
  if (kind === "walk") {
    valid = !!f.date;
    title = "Schedule a walkthrough";
    cta = "Move to walkthrough";
    body = (
      <React.Fragment>
        {f.said && (
          <Note>
            The deal email says: “{f.said}”.{f.fromMail ? " Its date is filled in: check it's the one you agreed on." : ""}
          </Note>
        )}
        <VisitFields v={f} set={(k, x) => setF((p) => ({ ...p, [k]: x }))} address={ctx.address} people={visitPeople(mgmt.contacts, ctx.directory)} />
        {f.date && f.date < t && <Note tone={T.amber}>This date has passed. To plan a new visit, change it.</Note>}
        <Note>The deal stays under Properties and keeps its grade until there's a contract. The visit is on the Overview, with an alert from two days before.</Note>
      </React.Fragment>
    );
  } else if (kind === "contract") {
    valid = !!f.date && f.price > 0 && !!f.expectedClosing;
    const pv = preview(f.updatePurchase ? f.price : purchase);
    title = "Move to under contract";
    cta = "Move to under contract";
    body = (
      <React.Fragment>
        {f.offer ? (
          <Note>
            The price is the offer that was accepted{f.offer.date ? ` on ${fmtDate(f.offer.date)}` : ""}, {fmt(num(f.offer.amount))}.
          </Note>
        ) : f.was ? (
          <Note>Filled in from the last time this deal was under contract, on {fmtDate(f.was)}. For a new contract, change the date and the price.</Note>
        ) : null}
        <div className="field-grid-2" style={grid2}>
          <TextIn label="Contract date" type="date" value={f.date} onChange={set("date")} />
          <Field label="Contract price" value={f.price} onChange={set("price")} prefix="$" step={1000} accent={meta.color} />
          <TextIn label="Inspection period ends" type="date" value={f.inspectionEnd} onChange={set("inspectionEnd")} />
          <TextIn label="Expected closing" type="date" value={f.expectedClosing} onChange={set("expectedClosing")} />
          <Field label="Earnest money (EMD)" value={f.emd} onChange={set("emd")} prefix="$" step={500} />
        </div>
        <DateNotes dates={{ contract: f.date, inspection: f.inspectionEnd, expected: f.expectedClosing }} keys={["contract", "inspection", "expected"]} />
        {f.price !== purchase && (
          <CheckRow checked={f.updatePurchase} onChange={set("updatePurchase")}>
            Update the underwriting purchase price from {fmt(purchase)} to {fmt(f.price)}
          </CheckRow>
        )}
        {f.emd > 0 && (
          <CheckRow checked={f.logEmd && !(ledgerEmd(actuals) > 0)} onChange={set("logEmd")} disabled={ledgerEmd(actuals) > 0}>
            Log the {fmt(f.emd)} EMD in the Actuals Ledger, paid {fmtDate(f.date)}. At closing it comes off the purchase price, so it counts once
            {ledgerEmd(actuals) > 0 ? " — already logged" : ""}
          </CheckRow>
        )}
        <Note>
          The underwriting will be saved as the <b>original underwriting</b> ({fmt(pv.netProfit)} projected profit). Later edits to the
          Flip analysis don't change it: the forecast and the final results always compare against this snapshot.
        </Note>
      </React.Fragment>
    );
  } else if (kind === "rehab") {
    valid = !!f.closingDate && f.price > 0;
    title = "Closed on the purchase";
    cta = "Move to rehab";
    body = (
      <React.Fragment>
        <div className="field-grid-2" style={grid2}>
          <TextIn label="Actual closing date" type="date" value={f.closingDate} onChange={set("closingDate")} />
          <Field label="Final purchase price" value={f.price} onChange={set("price")} prefix="$" step={1000} accent={meta.color} />
          <TextIn label="Target completion" type="date" value={f.targetEnd} onChange={set("targetEnd")} />
          {f.started && <TextIn label="Rehab started on" type="date" value={f.startDate} onChange={set("startDate")} />}
        </div>
        <DateNotes dates={{ contract: mgmt.contract.date, closing: f.closingDate, target: f.targetEnd, start: f.started ? f.startDate : "" }} keys={["closing", "target", "start"]} />
        <CheckRow checked={f.started} onChange={set("started")}>
          Work has already started
        </CheckRow>
        {!f.started && (
          <Note>
            The rehab clock starts when work does. Until then the deal shows the days since closing as waiting time; mark the start in the Rehab
            section when the crew begins.
          </Note>
        )}
        <CheckRow checked={f.logPurchase} onChange={set("logPurchase")} disabled={hasTag("purchase_price")}>
          Log the purchase price ({fmt(f.price)}) in the Actuals Ledger as Acquisition
          {ledgerEmd(actuals) > 0 && !hasTag("purchase_price") ? `: ${fmt(f.price - ledgerEmd(actuals))} at closing, since the ${fmt(ledgerEmd(actuals))} EMD is already logged` : ""}
          {hasTag("purchase_price") ? " — already logged" : ""}
        </CheckRow>
        <CheckRow checked={f.readStmt} onChange={set("readStmt")}>
          Next, read the purchase closing statement (HUD-1 / settlement statement) with AI and add its lines to the Actuals Ledger
          {hasTag("stmt_buy") ? " — one was already imported" : ""}
        </CheckRow>
        <Note>Buying costs in Flip analysis stay as your estimate; the actual closing costs go to the ledger.</Note>
      </React.Fragment>
    );
  } else if (kind === "market") {
    valid = !!f.listDate && f.listPrice > 0;
    title = "List the property";
    cta = "Move to on market";
    const left = (mgmt.rehab.milestones || []).filter((x) => x.status !== "done");
    const B = mgmt.buyer;
    body = (
      <React.Fragment>
      {f.was && (
        <Note>
          This house was listed before, on {fmtDate(f.was)}{num(mgmt.listing.price) > 0 ? ` at ${fmt(num(mgmt.listing.price))}` : ""}. If this is a new listing, change the date: the days on the market count from it.
        </Note>
      )}
      <div className="field-grid-2" style={grid2}>
        <TextIn label="List date" type="date" value={f.listDate} onChange={set("listDate")} />
        <Field label="List price" value={f.listPrice} onChange={set("listPrice")} prefix="$" step={1000} accent={meta.color} />
        {!mgmt.rehab.startDate && (
          <TextIn label="Rehab started on" type="date" value={f.rehabStart} onChange={set("rehabStart")} hint="not marked yet: needed to measure the rehab time" />
        )}
        <TextIn label="Rehab completed on" type="date" value={f.rehabEnd} onChange={set("rehabEnd")} />
        <TextIn label="Listing agent" value={f.agent} onChange={set("agent")} placeholder="Name / brokerage" />
      </div>
      <DateNotes dates={{ closing: mgmt.closing.date, start: f.rehabStart, end: f.rehabEnd, list: f.listDate, buyer: f.dropBuyer ? "" : B.date }} keys={["list", "end", "start", "buyer"]} />
      {B.date && (
        <CheckRow checked={f.dropBuyer} onChange={set("dropBuyer")}>
          Clear the earlier buyer (contract {fmtDate(B.date)}{num(B.price) > 0 ? `, ${fmt(num(B.price))}` : ""}): that sale didn't go through
        </CheckRow>
      )}
      {left.length > 0 && (
        <React.Fragment>
          <Note tone={T.amber}>
            {left.length} of {mgmt.rehab.milestones.length} rehab stages {left.length === 1 ? "isn't" : "aren't"} marked done: {left.slice(0, 4).map((x) => x.label || "a stage").join(", ")}
            {left.length > 4 ? ` and ${left.length - 4} more` : ""}.
          </Note>
          <CheckRow checked={f.doneStages} onChange={set("doneStages")}>
            The work is finished: mark {left.length === 1 ? "it" : "them"} done{f.rehabEnd ? ` on ${fmtDate(f.rehabEnd)}` : ""}
          </CheckRow>
        </React.Fragment>
      )}
      </React.Fragment>
    );
  } else if (kind === "sold") {
    valid = !!f.saleDate && f.salePrice > 0;
    title = "Record the final sale";
    cta = "Mark as sold";
    body = (
      <React.Fragment>
        <div className="field-grid-2" style={grid2}>
          <TextIn label="Sale closing date" type="date" value={f.saleDate} onChange={set("saleDate")} />
          <Field label="Final sale price (gross)" value={f.salePrice} onChange={set("salePrice")} prefix="$" step={1000} accent={meta.color} />
        </div>
        <DateNotes dates={{ ...stageDates(mgmt), sale: f.saleDate }} keys={["sale"]} />
        <div style={subHead(T.violet)}>Financing costs not on the closing statement</div>
        {(m.investorInterest > 0 || f.investorAmt > 0) && (
          <CheckRow checked={f.addInvestor} onChange={set("addInvestor")} disabled={hasTag("investor_return")}>
            Log investor return {fmt(f.investorAmt)} (Financing){hasTag("investor_return") ? " — already logged" : ""}
          </CheckRow>
        )}
        {kappaLender && (
          <CheckRow checked={f.addKappaInt} onChange={set("addKappaInt")} disabled={hasTag("kappa_loan_interest")}>
            Log the interest on Kappa's loan, {fmt(kappaIntAmt)} — {finPctLabel(saleL.rate)} a year on what Kappa paid for the deal, each amount from the day it was paid until the sale
            {hasTag("kappa_loan_interest") ? " — already logged" : ""}
          </CheckRow>
        )}
        {!kappaLender && kappaLends > 0 && (
          <CheckRow checked={f.addRehabInt} onChange={set("addRehabInt")} disabled={hasTag("rehab_loan_interest")}>
            Log {num(m.fund && m.fund.more) > 0 ? "the interest on Kappa's loan" : "internal rehab-loan interest"} {fmt(rehabIntAmt)} — {fmt(rehabLoan)} at {(kappaRate * 100).toFixed(2).replace(/\.?0+$/, "")}% for{" "}
            {heldMonths != null ? heldMonths.toFixed(1) : "?"} months{hasTag("rehab_loan_interest") ? " — already logged" : ""}
          </CheckRow>
        )}
        {!kappaLender && m.loanAmountPurchase > 0 && (
          <CheckRow checked={f.addPurchInt} onChange={set("addPurchInt")} disabled={hasTag("purchase_loan_interest")}>
            Log lender interest {fmt(purchIntAmt)}{saleL.real ? ", owed on the loan at the sale" : ` for ${heldMonths != null ? heldMonths.toFixed(1) : "?"} months`} — only if it isn't on the sale
            closing statement or already logged monthly
          </CheckRow>
        )}
        {(f.addKappaInt || f.addRehabInt || f.addPurchInt) && (
          <div className="field-grid-2" style={grid2}>
            {f.addKappaInt && <Field label="Kappa's loan interest" value={kappaIntAmt} onChange={set("kappaIntAmt")} prefix="$" />}
            {f.addRehabInt && <Field label="Rehab-loan interest" value={rehabIntAmt} onChange={set("rehabIntAmt")} prefix="$" />}
            {f.addPurchInt && <Field label="Lender interest" value={purchIntAmt} onChange={set("purchIntAmt")} prefix="$" />}
          </div>
        )}
        <CheckRow checked={f.readStmt} onChange={set("readStmt")}>
          Next, read the sale closing statement with AI so commissions, title and transfer fees go to the Actuals Ledger
          {hasTag("stmt_sell") ? " — one was already imported" : ""}
        </CheckRow>
        {(() => {
          // v151: what will still be missing from the profit after this, so nobody takes the first number as the last one
          const fin = (tag) => ({ cat: "Financing", tag, amount: 1, label: "" });
          const after = [...(actuals || []), ...(f.addInvestor ? [fin("investor_return")] : []), ...(f.addKappaInt ? [fin("kappa_loan_interest")] : []), ...(f.addRehabInt ? [fin("rehab_loan_interest")] : []), ...(f.addPurchInt ? [fin("purchase_loan_interest")] : [])];
          const miss = saleMissing({ mgmt, actuals: after, m, inputs }).filter((x) => x.key !== "selling" || !f.readStmt);
          return miss.length ? (
            <Note tone={T.amber}>
              The profit will say <b>Not final</b> until {miss.length === 1 ? "this is" : "these are"} on the ledger:
              <ul className="miss-list">
                {miss.map((x) => (
                  <li key={x.key}>{x.text}</li>
                ))}
              </ul>
            </Note>
          ) : null;
        })()}
      </React.Fragment>
    );
  } else if (kind === "dead") {
    title = "Mark this deal as dead";
    cta = "Mark as dead";
    valid = !!f.reason;
    body = (
      <React.Fragment>
        <SelectIn label="Reason" value={f.reason} onChange={set("reason")} options={DEAD_REASONS} />
        {f.reason === DEAD_TOOK && <TookField value={f.took} onChange={set("took")} mgmt={mgmt} />}
        {[DEAD_TOOK, DEAD_NO].includes(f.reason) && openOffers(mgmt.offers).length > 0 && (
          <CheckRow checked={f.no} onChange={set("no")}>
            Mark {openOffers(mgmt.offers).length === 1 ? "our offer" : "our offers"} of {moneyList(openOffers(mgmt.offers))} as rejected
          </CheckRow>
        )}
        <TextIn label="Note (optional)" value={f.note} onChange={set("note")} placeholder="What happened?" />
        <Note>Nothing is deleted. The deal moves to the Dead archive and can be restored at any time.</Note>
      </React.Fragment>
    );
  } else if (kind === "rejected") {
    // v169: the seller's answer, the price that beat us and what happens to the deal, in one go
    const o = openOffers(mgmt.offers);
    title = o.length > 1 ? "Our offers were rejected" : "Our offer was rejected";
    cta = f.go === "dead" ? "Save and mark dead" : "Save";
    body = (
      <React.Fragment>
        <SelectIn
          label="What happened"
          value={f.reason}
          onChange={(v) => setF((p) => ({ ...p, reason: v }))}
          options={[[DEAD_TOOK, "The seller took a higher offer"], [DEAD_NO, "The seller said no to ours"]]}
        />
        {f.reason === DEAD_TOOK && <TookField value={f.took} onChange={set("took")} mgmt={mgmt} />}
        <SelectIn
          label="What happens to the deal"
          value={f.go}
          onChange={set("go")}
          options={[["dead", "It's dead"], ["on", f.reason === DEAD_TOOK ? "Keep it open, in case theirs falls through" : "Keep it open, to offer again"]]}
        />
        <TextIn label="Note (optional)" value={f.note} onChange={set("note")} placeholder="What did they say?" />
        <Note>
          {o.length === 1 ? "Our offer" : "Our offers"} of {moneyList(o)} {o.length === 1 ? "is" : "are"} marked rejected.
          {f.go === "dead" ? " Nothing is deleted: the deal moves to Dead deals, and can be restored at any time." : ""}
        </Note>
      </React.Fragment>
    );
  } else if (kind === "back") {
    const prev = stageBefore(stage, ctx.history);
    title = `Move back to ${prev ? prev.label.toLowerCase() : ""}?`;
    cta = "Move back";
    // v151: what the sale put on the ledger: left there, a second sale found it "already logged" and didn't add the rest
    const added = stage === "sold" ? (actuals || []).filter((a) => SALE_TAGS.includes(a.tag)) : [];
    const stmt = stage === "sold" ? (actuals || []).filter((a) => a.tag === "stmt_sell") : [];
    body = (
      <React.Fragment>
        <Note tone={T.amber}>
          {stage === "sold" ? "The sale's price and date are cleared. Everything else you've recorded stays as it is." : "Dates and details you've recorded stay as they are."}
          {prev && isEarly(prev.key) && !isEarly(stage)
            ? " The Original Underwriting snapshot will be cleared and re-taken the next time the deal goes under contract."
            : ""}
        </Note>
        {added.length > 0 && (
          <CheckRow checked={f.dropSale} onChange={set("dropSale")}>
            Remove what the sale added to the ledger, so the next sale works it out again: {added.map((a) => `${entryTitle(a).title} ${fmt(amtOf(a))}`).join(", ")}
          </CheckRow>
        )}
        {/* v157: what the later stage had said, that isn't so any more */}
        {stage === "market" && mgmt.rehab.endDate && (
          <CheckRow checked={f.dropEnd} onChange={set("dropEnd")}>
            The rehab isn't finished: clear its completion date, {fmtDate(mgmt.rehab.endDate)}
          </CheckRow>
        )}
        {stage === "contract" && acceptedOffer(mgmt.offers) && (
          <CheckRow checked={f.fell} onChange={set("fell")}>
            The contract fell through: the {fmt(num(acceptedOffer(mgmt.offers).amount))} offer stops being marked Accepted
          </CheckRow>
        )}
        {stmt.length > 0 && (
          <CheckRow checked={f.dropStmt} onChange={set("dropStmt")}>
            Remove the {stmt.length} {stmt.length === 1 ? "line" : "lines"} read from the sale closing statement too, {fmt(stmt.reduce((n, a) => n + amtOf(a), 0))}: only if that sale didn't go through
          </CheckRow>
        )}
      </React.Fragment>
    );
  } else if (kind === "restore") {
    const to = stageMeta((mgmt.dead && mgmt.dead.fromStage) || "analyzing");
    title = `Restore this deal to ${to.label.toLowerCase()}?`;
    cta = "Restore";
    body = <Note>The deal returns to {to.label} with everything it had before.</Note>;
  }
  return (
    <Modal
      kicker={kind === "dead" || kind === "rejected" || kind === "back" || kind === "restore" ? "Deal stage" : `Stage ${stageIdx(kind) + 1} of ${STAGES.length}`}
      title={title}
      onClose={onClose}
      width={kind === "sold" ? 560 : 500}
      footer={
        <React.Fragment>
          <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
            Cancel
          </button>
          <button
            disabled={!valid}
            onClick={() => onConfirm({ ...f, rehabIntAmt, purchIntAmt, kappaIntAmt })}
            style={{
              ...bs(valid ? (kind === "dead" || (kind === "rejected" && f.go === "dead") ? T.red : T.go) : T.glass, valid ? "#fff" : T.txtMute),
              border: "none",
              cursor: valid ? "pointer" : "not-allowed",
            }}
          >
            {cta}
          </button>
        </React.Fragment>
      }
    >
      {body}
    </Modal>
  );
}

// ---------- another deal already has this address ----------
// v150: it used to offer "Overwrite with mine", which wrote this deal into the other one's file and lost it. Now both can
// be kept (each in its own file, marked on the lists), and nothing is ever written over another deal.
function ConflictModal({ conflict, onKeepBoth, onOpenTheirs, onClose }) {
  const u = (conflict.meta && conflict.meta.lastModifyingUser) || {};
  const who = u.displayName || u.emailAddress || "";
  const when = conflict.meta && conflict.meta.modifiedTime ? fmtTs(conflict.meta.modifiedTime) : "";
  return (
    <Modal
      kicker="Save to Drive"
      title="A deal with this address already exists"
      onClose={onClose}
      width={520}
      footer={
        <React.Fragment>
          <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
            Cancel
          </button>
          <button onClick={onKeepBoth} style={bs(T.glass, T.teal)}>
            Keep both
          </button>
          <button onClick={onOpenTheirs} style={{ ...bs(T.go, "#fff"), border: "none" }}>
            Open the existing deal
          </button>
        </React.Fragment>
      }
    >
      <p style={{ fontSize: "calc(14.5px * var(--fs, 1))", lineHeight: 1.6, color: T.txtDim, margin: "0 0 8px" }}>
        “{conflict.name.replace(/\.json$/, "")}” is already in Drive{who || when ? ", last saved" : ""}
        {who ? (
          <React.Fragment>
            {" "}
            by <b>{who}</b>
          </React.Fragment>
        ) : null}
        {when ? ` on ${when}` : ""}.
        {/* v157: the same house, with its address written another way */}
        {conflict.typed && conflict.typed.toLowerCase() !== conflict.name.toLowerCase() ? ` It's the same house as “${conflict.typed.replace(/\.json$/, "")}”, written another way.` : ""}
      </p>
      <p style={{ fontSize: "calc(14.5px * var(--fs, 1))", lineHeight: 1.6, color: T.txtDim, margin: 0 }}>
        <b>Open the existing deal</b> leaves {conflict.saved ? "the change of address and anything typed after it" : "what you typed here"} unsaved. <b>Keep both</b> saves this one in its own file and marks the two on the lists. The existing deal isn't changed either way.
      </p>
    </Modal>
  );
}

// ---------- v150: a deal on its way from Drive ----------
// The deal it replaces stays under it, but nothing can be typed there any more. It shows after a moment, so a quick load
// doesn't flash.
function OpeningCover({ name, onCancel }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 350);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={"opn no-print" + (show ? " on" : "")} role="status" aria-live="polite">
      {show && (
        <div className="opn-c">
          <span className="ib-spin" />
          <div>
            <b>Opening {name || "the deal"}</b>
            <span>Reading it from Google Drive…</span>
          </div>
          <button className="link-btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- v150: the open deal was deleted ----------
function GoneBanner({ gone, dirty, onRestore, onKeepNew, onLeave }) {
  const noFile = gone.missing;
  return (
    <div className="gone no-print" role="alert">
      <Icon name="alert" size={20} stroke={2} />
      <div className="gone-t">
        <b>{gone.mine ? "You deleted this deal" : noFile ? "This deal is no longer in Google Drive" : "This deal was deleted"}</b>
        <span>
          {noFile ? "Its file isn't in Drive any more, or isn't shared with you now, so nothing you change here is saved." : "It's in Google Drive's trash, where it's kept for 30 days. Nothing you change here is saved."}
          {dirty ? " Your last changes aren't saved." : ""}
        </span>
        {gone.err && <em>{gone.err}</em>}
      </div>
      <div className="gone-a">
        {!noFile && (
          <button style={btnPrimary()} onClick={onRestore} disabled={gone.busy}>
            {gone.busy ? "Restoring…" : "Restore the deal"}
          </button>
        )}
        {(noFile || gone.err) && (
          <button style={noFile ? btnPrimary() : btnGhost()} onClick={onKeepNew} disabled={gone.busy}>
            Save it as a new file
          </button>
        )}
        <button style={btnGhost()} onClick={onLeave} disabled={gone.busy}>
          Close it
        </button>
      </div>
    </div>
  );
}

// ---------- Original-underwriting banner (Underwrite tab) ----------
// v151: result: what the deal is expected to make now (the Forecast tab's profit), or what it made once sold. The numbers
// on the Flip analysis are not the forecast: they used to be called that here, beside another number on the Forecast tab
function BaselineBanner({ uwBaseline, current, stage, onRefreeze, onFreeze, result, onForecast }) {
  const now = !result ? null : result.sold ? (
    <React.Fragment>
      {" "}
      The deal made <b style={{ color: T.txt, fontWeight: 600 }}>{fmt(result.profit)}</b>.
    </React.Fragment>
  ) : (
    <React.Fragment>
      {" "}
      The deal's forecast is <b style={{ color: T.txt, fontWeight: 600 }}>{fmt(result.profit)}</b>
      {result.name ? ` (${result.name})` : ""}, on the{" "}
      <button className="link-btn" onClick={onForecast}>
        Forecast tab
      </button>
      .
    </React.Fragment>
  );
  // a deal past analysis that never froze a plan (it skipped "under contract", or predates v40)
  if (!uwBaseline)
    return stage && !isEarly(stage) && stage !== "dead" && onFreeze ? (
      <div className="no-print baseline">
        <span className="dp-ico t-amber">
          <Icon name="alert" size={18} stroke={2} />
        </span>
        <div style={{ flex: "1 1 300px", fontSize: "calc(14.5px * var(--fs, 1))", color: T.txtDim, lineHeight: 1.5 }}>
          <b style={{ color: T.txt, fontWeight: 600 }}>No original plan is saved for this deal.</b> Save the current numbers ({fmt(current)}) as the plan; the overview and dashboards will show the change against it.
          {now}
        </div>
        <button onClick={onFreeze} title="Freeze the current underwriting as this deal's original plan" style={btnGhost()}>
          <Icon name="save" size={14} /> Save as original plan
        </button>
      </div>
    ) : null;
  const diff = current - uwBaseline.m.netProfit;
  const changed = Math.abs(diff) >= 1;
  return (
    <div className="no-print baseline">
      <span className="dp-ico t-violet">
        <Icon name="calc" size={18} stroke={2} />
      </span>
      <div style={{ flex: "1 1 300px", fontSize: "calc(14.5px * var(--fs, 1))", color: T.txtDim, lineHeight: 1.5 }}>
        <b style={{ color: T.txt, fontWeight: 600 }}>Original underwriting</b>, frozen {fmtDate(uwBaseline.date)}
        {uwBaseline.by ? ` by ${nameOnly(uwBaseline.by)}` : ""}: <b style={{ color: T.txt, fontWeight: 600 }}>{fmt(uwBaseline.m.netProfit)}</b>.
        {changed ? (
          <React.Fragment>
            {" "}
            The numbers on this page now give <b style={{ color: T.txt, fontWeight: 600 }}>{fmt(current)}</b>,{" "}
            <b style={{ color: diff >= 0 ? T.green : T.red, fontWeight: 600 }}>
              {fmt(Math.abs(diff))} {diff >= 0 ? "better" : "worse"}
            </b>
            .
          </React.Fragment>
        ) : (
          " The numbers on this page match it."
        )}
        {now}
      </div>
      {stage === "contract" && (
        <button onClick={onRefreeze} title="Renegotiated during the contract period? Replace the original underwriting with the current numbers." style={btnGhost()}>
          <Icon name="refresh" size={14} /> Re-freeze with current numbers
        </button>
      )}
    </div>
  );
}
