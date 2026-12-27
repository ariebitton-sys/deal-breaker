const { useState, useMemo, useEffect, useRef } = React;
const LOGO = window._KAPPA_LOGO;
// v141: the text size picked on this device (Settings › Text size). Every font size up to 17px is that many times its size.
const FS_SIZES = [
  ["Standard", "1"],
  ["Large", "1.1"],
  ["Larger", "1.2"],
];
const FS_KEY = "db-text-size";
const FS_START = "1.1";
function fsNow() {
  try {
    const v = localStorage.getItem(FS_KEY);
    return FS_SIZES.some((x) => x[1] === v) ? v : FS_START;
  } catch (e) {
    return FS_START;
  }
}
function fsApply(v) {
  if (typeof document !== "undefined" && document.documentElement) document.documentElement.style.setProperty("--fs", v);
}
fsApply(fsNow());
function TextSize() {
  const [v, setV] = useState(fsNow);
  const pick = (x) => {
    try {
      localStorage.setItem(FS_KEY, x);
    } catch (e) {}
    fsApply(x);
    setV(x);
  };
  return (
    <div className="set-fs">
      <span>
        <b>Text size</b>
        <small>On this device</small>
      </span>
      <div className="set-fs-opts" role="radiogroup" aria-label="Text size">
        {FS_SIZES.map(([label, x]) => (
          <button key={x} role="radio" aria-checked={v === x} className={v === x ? "on" : ""} onClick={() => pick(x)} style={{ fontSize: `${(13 * Number(x)).toFixed(1)}px` }}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
const fmt = (n) =>
  isFinite(n)
    ? n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      })
    : "—";
const fmt1 = (n) =>
  isFinite(n)
    ? n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
      })
    : "—";
const pct = (n) => (isFinite(n) ? (n * 100).toFixed(1) + "%" : "—");
const fmtK = (n) => {
  if (!isFinite(n)) return "—";
  const a = Math.abs(n),
    s = n < 0 ? "-" : "";
  if (a >= 999500) return s + "$" + (a / 1e6).toFixed(a >= 9.95e6 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (a >= 9950) return s + "$" + Math.round(a / 1e3) + "K";
  if (a >= 1000) return s + "$" + (a / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return s + "$" + Math.round(a);
};
// v142: Kappa's price list, checked in Dec 2026 against two Indianapolis contractor quotes (J and M for 7555 Haven Ct,
// a contractor's bid for a house in Indianapolis) and published Indianapolis prices. per "sqft": the price is per square foot
// of the house; per "roof": per square foot of the house over its levels; per "pct": a percent of the other lines.
const DEFAULT_REPAIRS = [
  { group: "Exterior", label: "Clean landscape", price: 1000, lump: true, qty: 1 },
  { group: "Exterior", label: "All new landscape", price: 2000, lump: true, qty: 0 },
  { group: "Exterior", label: "Windows ($600 ea)", price: 600, lump: false, qty: 0 },
  { group: "Exterior", label: "New garage door", price: 1700, lump: false, qty: 0 },
  { group: "Exterior", label: "Siding and trim", price: 7500, lump: true, qty: 0 },
  { group: "Exterior", label: "Exterior paint", price: 4000, lump: true, qty: 0 },
  { group: "Interior", label: "Kitchen", price: 12000, lump: true, qty: 1 },
  { group: "Interior", label: "Light kitchen update", price: 6000, lump: true, qty: 0 },
  { group: "Interior", label: "Full bathroom ($5k ea)", price: 5000, lump: false, qty: 1 },
  { group: "Interior", label: "Tile shower bath ($6.5k ea)", price: 6500, lump: false, qty: 0 },
  { group: "Interior", label: "Half bathroom ($3k ea)", price: 3000, lump: false, qty: 0 },
  { group: "Interior", label: "Flooring", price: 5, per: "sqft", lump: true, qty: 1 },
  { group: "Interior", label: "Tile work", price: 3500, lump: true, qty: 0 },
  { group: "Interior", label: "Drywall repair and finish", price: 5000, lump: true, qty: 0 },
  { group: "Interior", label: "Interior paint", price: 2.75, per: "sqft", lump: true, qty: 1 },
  { group: "Interior", label: "New doors and trim", price: 3000, lump: true, qty: 0 },
  { group: "Mechanicals", label: "Furnace and A/C", price: 8500, lump: true, qty: 0 },
  { group: "Mechanicals", label: "Roof", price: 6, per: "roof", lump: true, qty: 0 },
  { group: "Mechanicals", label: "All new lighting", price: 2500, lump: true, qty: 1 },
  { group: "Mechanicals", label: "New panel", price: 3000, lump: true, qty: 0 },
  { group: "Mechanicals", label: "Rewire with 200A panel", price: 9000, lump: true, qty: 0 },
  { group: "Mechanicals", label: "Plumbing relocation", price: 3000, lump: true, qty: 0 },
  { group: "Mechanicals", label: "New PEX lines and drains", price: 8900, lump: true, qty: 0 },
  { group: "Mechanicals", label: "New hot water tank", price: 1500, lump: true, qty: 0 },
  { group: "Other", label: "Finish basement", price: 8000, lump: true, qty: 0 },
  { group: "Other", label: "Cosmetic demo", price: 3000, lump: true, qty: 1 },
  { group: "Other", label: "Cleaning", price: 350, lump: true, qty: 1 },
  { group: "Other", label: "Permits (allowance)", price: 2000, lump: true, qty: 0 },
  { group: "Other", label: "Contingency", price: 10, per: "pct", lump: true, qty: 1 },
];
const DARK_T = {
  teal: "#21b0bf",
  tealLt: "#46d0dd",
  txt: "#f3f7f9",
  txtDim: "#a7b4be",
  txtMute: "#6f7d88",
  green: "#34d99b",
  lime: "#bdf04a",
  amber: "#f5b53d",
  red: "#ff6b61",
  violet: "#9d8bf5",
  blue: "#5ab0ff",
  glass: "rgba(255,255,255,0.06)",
  glassHi: "rgba(255,255,255,0.10)",
  border: "rgba(255,255,255,0.12)",
  borderHi: "rgba(255,255,255,0.22)",
  inputBg: "rgba(0,0,0,0.22)",
  bg: "radial-gradient(1100px 700px at 78% -12%, #2a4d52, #10171c 60%, #0a0e12)",
  shadow: "0 8px 32px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.08)",
};
const LIGHT_T = {
  teal: "#0b7a85",
  tealLt: "#0b7a85",
  txt: "#1e293b",
  txtDim: "#475569",
  txtMute: "#94a3b8",
  green: "#15803d",
  lime: "#4d7c0f",
  amber: "#b45309",
  red: "#dc2626",
  violet: "#6d28d9",
  blue: "#1d4ed8",
  glass: "rgba(255,255,255,0.92)",
  glassHi: "rgba(255,255,255,1)",
  border: "rgba(0,0,0,0.10)",
  borderHi: "rgba(0,0,0,0.18)",
  inputBg: "rgba(0,0,0,0.04)",
  bg: "linear-gradient(150deg,#e8f4f8 0%,#f0f9ff 40%,#f8fafc 100%)",
  shadow: "0 2px 12px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.05)",
};
// v50 "Deal room" palette: neutral slate ink on an airy canvas. Emerald only for credits, verified
// documents and positive variance; amber / crimson only for overruns and overdue items.
const ELEV = "0 0 0 1px rgba(17,24,39,.05), 0 1px 2px rgba(17,24,39,.04), 0 2px 6px rgba(17,24,39,.03)";
const SITE_T = {
  teal: "#2563EB",
  tealLt: "#1D4ED8",
  txt: "#111827",
  txtDim: "#4B5563",
  txtMute: "#6B7280",
  green: "#047857",
  lime: "#047857",
  amber: "#B45309",
  red: "#B91C1C",
  violet: "#2563EB",
  blue: "#2563EB",
  glass: "#FFFFFF",
  glassHi: "#F9FAFB",
  border: "#E5E7EB",
  borderHi: "#D1D5DB",
  inputBg: "#FFFFFF",
  bg: "#FAFAFB",
  shadow: ELEV,
  marker: "#111827",
  navy: "#111827",
  go: "#0E7C86", // v155: the main button of every screen, as on the header and the rail (it was black, blue or teal)
};
let T = SITE_T;
const FONT = "'Inter',system-ui,-apple-system,'Segoe UI',sans-serif";
const MONO = FONT; // numbers use tabular figures (set globally in CSS) instead of a monospace face
const LFONT = FONT;
const txnSummary = (items, basisLabel) => {
  const on = TXN_TEMPLATE.filter((t) => items && items[t.key] && items[t.key].on).length;
  return on ? `${on} of ${TXN_TEMPLATE.length} lines on, % ${basisLabel}` : "No lines turned on";
};
const BUY_LABEL_OVERRIDES = {
  staging: "Inspections",
};
const BUY_TYPE_OVERRIDES = {
  realtor: "flat",
};
const RISK_LEVELS = [
  {
    level: 1,
    target: 20000,
    color: "#16a34a",
    criteria: "Rehab under $20k, hold \u2264 3 months",
  },
  {
    level: 2,
    target: 30000,
    color: "#65a30d",
    criteria: "Rehab $20k\u2013$50k, hold 3\u20134 months",
  },
  {
    level: 3,
    target: 40000,
    color: "#d97706",
    criteria: "Rehab $50k\u2013$100k, hold 4\u20136 months",
  },
  {
    level: 4,
    target: 55000,
    color: "#7c3aed",
    criteria: "Rehab $100k\u2013$175k, hold 6\u20139 months",
  },
  {
    level: 5,
    target: 75000,
    color: "#dc2626",
    criteria: "Rehab over $175k, hold over 9 months",
  },
];
const GRADE_BANDS = [
  {
    g: "A+",
    label: "\u2265 160%",
  },
  {
    g: "A",
    label: "140\u2013159%",
  },
  {
    g: "A-",
    label: "125\u2013139%",
  },
  {
    g: "B+",
    label: "110\u2013124%",
  },
  {
    g: "B",
    label: "100\u2013109%",
  },
  {
    g: "B-",
    label: "90\u201399%",
  },
  {
    g: "C+",
    label: "80\u201389%",
  },
  {
    g: "C",
    label: "70\u201379%",
  },
  {
    g: "C-",
    label: "60\u201369%",
  },
  {
    g: "Reject",
    label: "< 60%",
  },
];
function GradeExplainer({ deal, repair, holdMonths, netProfit, visible, anchorRef }) {
  // Open beside the results rail (to its left) so the explanation sits next to the grade it explains.
  let pos;
  if (visible && anchorRef && anchorRef.current && typeof window !== "undefined" && window.innerWidth > 980) {
    const rail = anchorRef.current.closest(".rail") || anchorRef.current;
    const r = rail.getBoundingClientRect();
    pos = { left: Math.max(16, r.left - 296 - 14) };
  }
  return (
    <div className={"grade-explain no-print" + (visible ? " is-on" : "")} style={pos}>
      <div className="ge-title">
        Why is this deal{" "}
        <b
          style={{
            color: deal.gradeColor,
          }}
        >
          {deal.grade}
        </b>
        ?
      </div>
      <div className="ge-sec">
        <div className="ge-h">1. Risk level</div>
        <div className="ge-note">
          Risk is the <b>higher</b> of the rehab-cost tier and the hold-time tier. Each level sets a minimum target profit.
        </div>
        {RISK_LEVELS.map((rl) => (
          <div key={rl.level} className={"ge-row" + (rl.level === deal.riskLevel ? " is-active" : "")}>
            <span
              className="ge-badge"
              style={{
                background: rl.color + "22",
                color: rl.color,
              }}
            >
              {rl.level}
            </span>
            <span className="ge-body">
              <span className="ge-crit">{rl.criteria}</span>
              <span className="ge-sub">target {fmt(rl.target)}</span>
            </span>
          </div>
        ))}
        <div className="ge-calc">
          rehab {fmt(repair)} → tier {deal.rehabLvl}
          <br />
          hold {holdMonths} mo → tier {deal.holdLvl}
          <br />= <b>Risk {deal.riskLevel}</b>, target <b>{fmt(deal.threshold)}</b>
        </div>
      </div>
      <div className="ge-sec">
        <div className="ge-h">2. Profit against the target</div>
        <div className="ge-calc">
          {fmt(netProfit)} ÷ {fmt(deal.threshold)} = <b>{Math.round(deal.ratio * 100)}%</b> → <b>{deal.initialGrade}</b>
        </div>
        <div className="ge-bands">
          {GRADE_BANDS.map((b) => (
            <span key={b.g} className={"ge-band" + (b.g === deal.initialGrade ? " is-active" : "")}>
              <span className="ge-bg">{b.g}</span>
              <span className="ge-bl">{b.label}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="ge-sec">
        <div className="ge-h">3. Adjustments</div>
        {deal.adj.length === 0 ? (
          <div className="ge-note">None apply to this deal.</div>
        ) : (
          deal.adj.map((a, i) => (
            <div key={i} className="ge-adj">
              <span className={a.delta > 0 ? "ge-up" : "ge-down"}>{a.delta > 0 ? "▲ +" + a.delta : "▼ " + a.delta}</span>
              <span className="ge-adjlabel">{a.label}</span>
            </div>
          ))
        )}
        <div className="ge-rules">
          Hold ≤2 mo <b>+1</b>; hold 7–9 mo <b>−1</b>
          {"; hold >9 mo "}
          <b>−2</b>
          {"; purchase >$300k with rehab under 10% and hold ≤3 mo "}
          <b>+1</b>
          {"; rehab >$150k with hold >6 mo and profit under $60k "}
          <b>−1</b>
        </div>
      </div>
      <div className="ge-final">
        <span className="ge-fl">Final grade</span>
        <span
          className="ge-fg"
          style={{
            color: deal.gradeColor,
          }}
        >
          {deal.grade}
        </span>
      </div>
    </div>
  );
}
const TXN_TEMPLATE = [
  {
    key: "escrow",
    label: "Escrow / Attorney Fees",
    type: "flat",
  },
  {
    key: "recording",
    label: "Recording Fees",
    type: "flat",
  },
  {
    key: "realtor",
    label: "Realtor Fees",
    type: "pct",
  },
  {
    key: "transfer",
    label: "Transfer & Conveyance",
    type: "pct",
  },
  {
    key: "warranty",
    label: "Home Warranty",
    type: "flat",
  },
  {
    key: "staging",
    label: "Staging Costs",
    type: "flat",
  },
  {
    key: "marketing",
    label: "Marketing Costs",
    type: "flat",
  },
  {
    key: "misc",
    label: "Miscellaneous",
    type: "flat",
  },
];
const gp = (e) => ({
  background: "#FFFFFF",
  border: "none",
  borderRadius: 10,
  boxShadow: ELEV,
  ...e,
});
const bs = (bg, color) => ({
  padding: "7px 12px",
  borderRadius: 6,
  border: `1px solid ${T.border}`,
  cursor: "pointer",
  fontSize: "calc(14px * var(--fs, 1))",
  fontWeight: 600,
  fontFamily: FONT,
  background: bg === T.glass ? "#FFFFFF" : bg,
  color,
  lineHeight: 1.25,
});
const ss = {
  width: "100%",
  padding: "8px 10px",
  border: `1px solid ${SITE_T.border}`,
  borderRadius: 6,
  fontSize: "calc(14.5px * var(--fs, 1))",
  fontFamily: FONT,
  background: SITE_T.inputBg,
  color: SITE_T.txt,
  outline: "none",
  boxSizing: "border-box",
};
// v155: a number that's shown with its separators ("425,000") and typed without them. ↑ and ↓ step it, and "$425,000"
// can be pasted in. plain: a year, which has none.
function NumInput({ value, onValue, plain, step = 1, onFocus, onBlur, ...rest }) {
  const [draft, setDraft] = useState(null); // what's being typed, as it was typed
  const clean = Number.isFinite(value) ? Math.round(value * 1e6) / 1e6 : "";
  const read = (s) => {
    const v = parseFloat(String(s).replace(/[^0-9.-]/g, ""));
    return Number.isFinite(v) ? v : 0;
  };
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={draft !== null ? draft : clean === "" || plain ? String(clean) : clean.toLocaleString("en-US", { maximumFractionDigits: 6 })}
      onFocus={(e) => {
        const el = e.target;
        setDraft(String(clean));
        setTimeout(() => document.activeElement === el && el.select(), 0);
        if (onFocus) onFocus(e);
      }}
      onBlur={(e) => {
        setDraft(null);
        if (onBlur) onBlur(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (document.activeElement === e.target) setDraft(raw);
        onValue(raw.trim() === "" ? 0 : read(raw));
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const v = Math.round((read(e.target.value) + (e.key === "ArrowUp" ? step : -step)) * 1e6) / 1e6;
        setDraft(String(v));
        onValue(v);
      }}
    />
  );
}
function Field({ label, value, onChange, prefix, suffix, step = 1, hint, accent, plain }) {
  const [focus, setFocus] = useState(false);
  return (
    <label
      style={{
        display: "block",
        marginBottom: 12,
      }}
    >
      {label ? (
        <span
          style={{
            display: "block",
            fontSize: "calc(13.5px * var(--fs, 1))",
            color: T.txtDim,
            marginBottom: 5,
            fontWeight: 500,
            fontFamily: LFONT,
          }}
        >
          {sentenceCase(label)}
        </span>
      ) : null}
      <div
        style={{
          display: "flex",
          alignItems: "stretch",
          border: `1px solid ${focus ? T.teal : T.border}`,
          borderRadius: 6,
          overflow: "hidden",
          background: "#FFFFFF",
          transition: "border-color .15s, box-shadow .15s",
          boxShadow: focus ? `0 0 0 3px ${T.teal}1f` : "none",
        }}
      >
        {prefix && (
          <span
            style={{
              padding: "9px 9px",
              color: T.txtMute,
              fontSize: "calc(14px * var(--fs, 1))",
              fontFamily: MONO,
              display: "flex",
              alignItems: "center",
            }}
          >
            {prefix}
          </span>
        )}
        <NumInput
          value={value}
          plain={plain}
          step={step}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onValue={onChange}
          style={{
            flex: 1,
            border: "none",
            outline: "none",
            padding: "8px 8px",
            fontSize: "calc(16px * var(--fs, 1))",
            fontWeight: 500,
            fontFamily: MONO,
            background: "transparent",
            color: T.txt,
            minWidth: 0,
          }}
        />
        {suffix && (
          <span
            style={{
              padding: "9px 10px",
              color: T.txtMute,
              fontSize: "calc(13px * var(--fs, 1))",
              display: "flex",
              alignItems: "center",
            }}
          >
            {suffix}
          </span>
        )}
      </div>
      {hint && (
        <span
          style={{
            display: "block",
            fontSize: "calc(11.5px * var(--fs, 1))",
            color: T.txtMute,
            marginTop: 4,
            fontFamily: MONO,
          }}
        >
          {hint}
        </span>
      )}
    </label>
  );
}
function LR({ label, value, strong, accent, neg }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "6px 0",
        borderBottom: `1px solid ${T.border}`,
      }}
    >
      <span
        style={{
          fontSize: "calc(14px * var(--fs, 1))",
          color: strong ? T.txt : T.txtDim,
          fontWeight: strong ? 600 : 400,
        }}
      >
        {neg && (
          <span
            style={{
              color: T.txtMute,
            }}
          >
            −{" "}
          </span>
        )}
        {sentenceCase(label)}
      </span>
      <span
        style={{
          fontSize: strong ? "calc(16px * var(--fs, 1))" : "calc(14.5px * var(--fs, 1))",
          fontWeight: strong ? 700 : 500,
          color: accent || T.txt,
          fontFamily: MONO,
        }}
      >
        {value}
      </span>
    </div>
  );
}
function Panel({ title, kicker, children, accent, right, icon, tone }) {
  return (
    <section
      className="panel"
      style={gp({
        padding: "18px 22px",
        marginBottom: 16,
        border: "1px solid #E3E8EF",
        borderRadius: 18,
        boxShadow: "none",
      })}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 14,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: icon ? "center" : "baseline",
            gap: 10,
            minWidth: 0,
          }}
        >
          {icon && (
            <span className={"dp-ico t-" + (tone || "blue")} style={{ alignSelf: "center" }}>
              <Icon name={icon} size={18} stroke={2} />
            </span>
          )}
          <h2
            style={{
              margin: 0,
              fontSize: "calc(16.5px * var(--fs, 1))",
              color: T.txt,
              fontWeight: 700,
              letterSpacing: "-0.005em",
              alignSelf: "center",
            }}
          >
            {sentenceCase(title)}
          </h2>
          {kicker && (
            <span
              style={{
                fontSize: "calc(13.5px * var(--fs, 1))",
                color: T.txtMute,
              }}
            >
              {kicker}
            </span>
          )}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}
function Kpi({ label, value, tone, big, hint, desc }) {
  return (
    <div
      className={desc ? "kpi-tooltip" : undefined}
      data-tip={desc}
      style={gp({
        padding: "14px 16px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
      })}
    >
      <div
        style={{
          fontSize: "calc(13.5px * var(--fs, 1))",
          color: T.txtDim,
          fontWeight: 500,
          marginBottom: 4,
          fontFamily: LFONT,
        }}
      >
        {sentenceCase(label)}
      </div>
      <div
        style={{
          fontSize: big ? 23 : 19,
          fontWeight: 700,
          color: tone === T.txtDim ? T.txt : tone,
          fontFamily: MONO,
          letterSpacing: "-0.01em",
        }}
      >
        {value}
      </div>
      {hint && (
        <div
          style={{
            fontSize: "calc(12.5px * var(--fs, 1))",
            color: T.txtMute,
            marginTop: 3,
          }}
        >
          {hint}
        </div>
      )}
    </div>
  );
}
function TxnEditor({ side, items, setItems, basis, basisLabel, accent, excludeKeys = [], typeOverrides = {}, labelOverrides = {} }) {
  const update = (key, patch) =>
    setItems((p) => ({
      ...p,
      [key]: {
        ...p[key],
        ...patch,
      },
    }));
  return (
    <div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 70px 88px",
          gap: 8,
          padding: "0 2px 6px",
          fontSize: "calc(11px * var(--fs, 1))",
          color: T.txtMute,
          letterSpacing: "0",
          fontWeight: 700,
        }}
      >
        <span>{side} item</span>
        <span
          style={{
            textAlign: "center",
          }}
        >
          On/Off
        </span>
        <span
          style={{
            textAlign: "right",
          }}
        >
          Value
        </span>
      </div>
      {TXN_TEMPLATE.filter((t) => !excludeKeys.includes(t.key)).map((t) => {
        const it = items[t.key];
        if (!it) return null;
        const effType = it.type || typeOverrides[t.key] || t.type;
        const computed = it.on ? (effType === "pct" ? (it.val / 100) * basis : it.val) : 0;
        return (
          <div
            key={t.key}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 70px 88px",
              gap: 8,
              alignItems: "center",
              padding: "5px 2px",
              borderBottom: `1px solid ${T.border}`,
              opacity: it.on ? 1 : 0.62,
            }}
          >
            <span
              style={{
                fontSize: "calc(13.5px * var(--fs, 1))",
                color: T.txt,
              }}
            >
              {labelOverrides[t.key] || t.label}
            </span>
            <button
              onClick={() =>
                update(t.key, {
                  on: !it.on,
                })
              }
              style={{
                justifySelf: "center",
                width: 38,
                height: 22,
                borderRadius: 4,
                border: it.on ? "none" : `1px solid ${T.border}`,
                cursor: "pointer",
                position: "relative",
                background: it.on ? "#0f172a" : "#e7ecf1",
                transition: "background .15s, border .15s",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 2,
                  left: it.on ? 18 : 2,
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  background: "#fff",
                  boxShadow: it.on ? "0 1px 2px rgba(0,0,0,.25)" : "0 0 0 1px rgba(15,23,42,.08)",
                  transition: "left .15s",
                }}
              />
            </button>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                justifySelf: "end",
              }}
            >
              <NumInput
                value={num(it.val)}
                step={effType === "pct" ? 0.1 : 100}
                aria-label={`${labelOverrides[t.key] || t.label}, ${effType === "pct" ? "percent" : "dollars"}`}
                onValue={(v) => {
                  update(
                    t.key,
                    v > 0 && !it.on
                      ? {
                          val: v,
                          on: true,
                        }
                      : {
                          val: v,
                        },
                  );
                }}
                style={{
                  width: 68,
                  padding: "5px 6px",
                  border: `1px solid ${T.border}`,
                  borderRadius: 7,
                  fontSize: "calc(13px * var(--fs, 1))",
                  fontFamily: MONO,
                  background: T.inputBg,
                  color: T.txt,
                  textAlign: "right",
                }}
              />
              <button
                onClick={() =>
                  update(t.key, {
                    type: effType === "pct" ? "flat" : "pct",
                  })
                }
                title={
                  effType === "pct" ? "Percentage \u2014 click to switch to a flat $ amount" : "Flat $ amount \u2014 click to switch to a percentage"
                }
                style={{
                  width: 20,
                  height: 20,
                  padding: 0,
                  flexShrink: 0,
                  borderRadius: 6,
                  border: `1px solid ${T.border}`,
                  background: T.glass,
                  color: effType === "pct" ? accent : T.txtDim,
                  fontSize: "calc(12px * var(--fs, 1))",
                  fontWeight: 800,
                  fontFamily: MONO,
                  cursor: "pointer",
                  lineHeight: 1,
                }}
              >
                {effType === "pct" ? "%" : "$"}
              </button>
            </div>
            {it.on && effType === "pct" && (
              <span
                style={{
                  gridColumn: "1 / -1",
                  fontSize: "calc(11px * var(--fs, 1))",
                  color: T.txtMute,
                  fontFamily: MONO,
                  textAlign: "right",
                  marginTop: -2,
                }}
              >
                = {fmt(computed)} ({basisLabel})
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
const dTxn = (o) => {
  const b = {};
  TXN_TEMPLATE.forEach((t) => {
    b[t.key] = {
      on: false,
      val: 0,
    };
  });
  return {
    ...b,
    ...o,
  };
};
async function driveList(token, folderId) {
  // Paginates (the API returns at most 100 files per page by default) and pulls each file's
  // appProperties, where v26 keeps a compact deal summary for the Portfolio screen.
  const q = encodeURIComponent(`'${folderId}' in parents and mimeType='application/json' and trashed=false`);
  const fields = encodeURIComponent("nextPageToken,files(id,name,modifiedTime,appProperties,lastModifyingUser(displayName,emailAddress))");
  let files = [],
    pageToken = "";
  do {
    const r = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=${encodeURIComponent("modifiedTime desc")}&pageSize=1000${
        pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""
      }`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );
    if (!r.ok) {
      const e = new Error(`Drive list: ${r.status}`);
      e.status = r.status;
      throw e;
    }
    const j = await r.json();
    files = files.concat(j.files || []);
    pageToken = j.nextPageToken || "";
  } while (pageToken);
  return files;
}
async function driveRead(token, fileId) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!r.ok) {
    const e = new Error(`Drive read: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
async function driveCreate(token, folderId, name, data, appProperties) {
  const boundary = "kappa_bnd";
  const meta = JSON.stringify({
    name,
    mimeType: "application/json",
    parents: [folderId],
    ...(appProperties ? { appProperties } : {}),
  });
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n--${boundary}--`;
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=" + encodeURIComponent("id,name,modifiedTime"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary="${boundary}"`,
    },
    body,
  });
  if (!r.ok) {
    const e = new Error(`Drive create: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
async function driveUpdate(token, fileId, data) {
  const r = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  if (!r.ok) {
    const e = new Error(`Drive update: ${r.status}`);
    e.status = r.status;
    throw e;
  }
}
// v146: a file to Drive's trash (kept there 30 days, restorable), for the Photo log's Delete
// v147: on = false takes it back out of the trash (Undo)
async function driveTrash(token, fileId, on = true) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: !!on }),
  });
  if (!r.ok && !(r.status === 404 && on)) {
    const e = new Error(`Drive trash: ${r.status}`);
    e.status = r.status;
    throw e;
  }
}
async function driveDelete(token, fileId) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!r.ok && r.status !== 404) {
    const e = new Error(`Drive delete: ${r.status}`);
    e.status = r.status;
    throw e;
  }
}
// v90: a folder in Drive (the project's photos folder, made the first time photos are added from the phone)
async function driveCreateFolder(token, parentId, name) {
  const r = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [parentId] }),
  });
  if (!r.ok) {
    const e = new Error(`Drive folder: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
// v96: the photos in a folder (the Photo log), with Drive's thumbnail and when each was taken
// v101: the photos in a project's photos folder and in its subfolders ("Before", "In the process / 20.11.2026", …).
// Each photo carries the folders it's in below the top one (path) and its top-level subfolder (sec, secId).
async function driveListImages(token, folderId) {
  // v113: videos too (the project manager's video updates), with their length
  const fields = encodeURIComponent("nextPageToken,files(id,name,mimeType,createdTime,modifiedTime,thumbnailLink,imageMediaMetadata(time),videoMediaMetadata(durationMillis),size)");
  const listIn = async (id) => {
    const q = encodeURIComponent(`'${id}' in parents and trashed=false and (mimeType contains 'image/' or mimeType contains 'video/' or mimeType = 'application/vnd.google-apps.folder')`);
    let files = [],
      pageToken = "";
    do {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) {
        const e = new Error(`Drive photos: ${r.status}`);
        e.status = r.status;
        throw e;
      }
      const j = await r.json();
      files = files.concat(j.files || []);
      pageToken = j.nextPageToken || "";
    } while (pageToken);
    return files;
  };
  const out = [];
  let level = [{ id: folderId, path: [], secId: "" }],
    seen = 0;
  // a level at a time, a few folders at once; deep or huge trees stop at 5 levels / 80 folders
  for (let depth = 0; level.length && depth < 5; depth++) {
    const next = [];
    for (let i = 0; i < level.length; i += 4) {
      const batch = level.slice(i, i + 4);
      const lists = await Promise.all(batch.map((f) => listIn(f.id)));
      lists.forEach((files, k) => {
        const f = batch[k];
        files.forEach((x) => {
          if (x.mimeType === "application/vnd.google-apps.folder") {
            if (++seen <= 80) next.push({ id: x.id, path: [...f.path, x.name], secId: f.secId || x.id });
          } else out.push({ ...x, path: f.path, sec: f.path[0] || "", secId: f.secId });
        });
      });
    }
    level = next;
  }
  return out;
}
// a file's bytes, for a photo whose Drive thumbnail the browser can't show
async function driveBlob(token, fileId) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    const e = new Error(`Drive read: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.blob();
}
const blobUrls = {};
// v123: an attached file for the app's own viewer (DriveDocView). Drive's viewer in a frame needs Google's
// cookies inside this site; phone browsers block them and Drive answers "401. That's an error", so the file is
// read through the Drive API with the app's sign-in. A Google Doc, Sheet or Slides comes as a PDF.
const DV_GAPPS_PDF = /^application\/vnd\.google-apps\.(document|spreadsheet|presentation|drawing)$/;
const DV_IMG = /^image\/(jpeg|jpg|pjpeg|png|gif|webp|bmp|avif|svg\+xml)$/i;
async function driveDocMeta(token, fileId) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=${encodeURIComponent("id,name,mimeType,size,thumbnailLink")}&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) {
    const e = new Error(`Drive: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
async function driveDocBytes(token, fileId, asPdf) {
  const url = asPdf
    ? `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=application%2Fpdf`
    : `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    const e = new Error(`Drive read: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.arrayBuffer();
}
// set by the App with its sign-in: load(file) → { kind: "pdf", data } | { kind: "img", data, mime } | { kind: "other", mime, thumb }
const docView = { load: null };
async function driveUploadFile(token, folderId, file) {
  const arrayBuffer = await file.arrayBuffer();
  const boundary = "kappa_file_bnd_xyz";
  const meta = JSON.stringify({
    name: file.name,
    mimeType: file.type,
    parents: [folderId],
  });
  const enc = new TextEncoder();
  const part1 = enc.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`,
  );
  const part2 = enc.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(part1.length + arrayBuffer.byteLength + part2.length);
  body.set(part1, 0);
  body.set(new Uint8Array(arrayBuffer), part1.length);
  body.set(part2, part1.length + arrayBuffer.byteLength);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary="${boundary}"`,
    },
    body,
  });
  if (!r.ok) {
    const e = new Error(`File upload: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
// v113: a big file (a video) in one resumable session: Drive takes only small files in one request, and this one
// reports its progress (0–1) as it goes
async function driveUploadResumable(token, folderId, file, onProgress) {
  const type = file.type || "application/octet-stream";
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,size", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(file.size) },
    body: JSON.stringify({ name: file.name, mimeType: type, parents: [folderId] }),
  });
  const at = r.ok && r.headers.get("Location");
  if (!at) {
    const e = new Error(`File upload: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open("PUT", at);
    x.setRequestHeader("Content-Type", type);
    x.upload.onprogress = (ev) => ev.lengthComputable && onProgress && onProgress(ev.loaded / ev.total);
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) {
        try {
          res(JSON.parse(x.responseText || "{}"));
        } catch (e) {
          res({});
        }
      } else {
        const e = new Error(`File upload: ${x.status}`);
        e.status = x.status;
        rej(e);
      }
    };
    x.onerror = () => rej(new Error("File upload: the connection dropped"));
    x.send(file);
  });
}
// v113: a video read whole with the sign-in (when the app's worker can't stream it), with its progress (0–1)
async function driveVideoBlob(token, fileId, onProgress) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    const e = new Error(`Drive read: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  const total = +r.headers.get("Content-Length") || 0;
  if (!r.body || !r.body.getReader || !total) return r.blob();
  const rd = r.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (onProgress) onProgress(Math.min(1, got / total));
  }
  return new Blob(parts, { type: r.headers.get("Content-Type") || "video/mp4" });
}
// v113: is the app's worker here, and able to stream a video? It also takes the current sign-in with the question
function dvReady(token) {
  return new Promise((res) => {
    const c = typeof navigator !== "undefined" && navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!c || typeof MessageChannel === "undefined") return res(false);
    const ch = new MessageChannel();
    const t = setTimeout(() => res(false), 800);
    ch.port1.onmessage = (e) => (clearTimeout(t), res(!!(e.data && e.data.dv)));
    try {
      c.postMessage({ type: "dv-ping", token: token || "" }, [ch.port2]);
    } catch (e) {
      clearTimeout(t);
      res(false);
    }
  });
}
function SettingsModal({ settings, connected, stay, stayReady, userEmail, onSignOut, onStayNow, team, onSave, onClose }) {
  const [cid, setCid] = useState(settings.clientId || "");
  const [fid, setFid] = useState(settings.folderId || "");
  const [mapsKey, setMapsKey] = useState(settings.mapsApiKey || "");
  const [aiKey, setAiKey] = useState(settings.anthropicKey || "");
  const [keyTest, setKeyTest] = useState(null);
  const [share, setShare] = useState(true);
  const cleanKey = cleanApiKey(aiKey);
  const formKeys = { anthropicKey: cleanKey, mapsApiKey: mapsKey.trim() };
  const teamKeys = settings.teamKeys || {};
  const hasKeys = TEAM_KEYS.some((k) => !!formKeys[k]);
  const differs = TEAM_KEYS.some((k) => formKeys[k] && formKeys[k] !== (teamKeys[k] || ""));
  const canShare = connected && !!fid.trim() && fid.trim() === (settings.folderId || "") && hasKeys && (!team || differs);
  const teamDate = team && team.modifiedTime ? fmtDate(isoOf(new Date(team.modifiedTime))) : "";
  const builtIn = cid.trim() === KAPPA_CLIENT_ID;
  const [copied, setCopied] = useState(null); // null | "ok" | link text when the clipboard isn't available
  const link = settings.folderId ? inviteLink(settings.folderId) : "";
  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("ok");
    } catch (e) {
      setCopied(link);
    }
  };
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        zIndex: 999,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: 20,
        overflowY: "auto",
      }}
    >
      <div
        style={gp({
          padding: 28,
          maxWidth: 500,
          width: "100%",
          margin: "auto 0",
          borderRadius: 20,
          border: `1px solid ${T.borderHi}`,
        })}
      >
        <h2
          style={{
            fontSize: "calc(16px * var(--fs, 1))",
            fontWeight: 800,
            marginBottom: 20,
            color: T.teal,
          }}
        >
          Settings
        </h2>
        <TextSize />
        {/* v94: staying signed in to Google on this device */}
        {(stay || (connected && stayReady)) && (
          <div className="set-stay">
            {stay ? (
              <React.Fragment>
                <span>
                  <b>Stays signed in to Google</b> on this device{stay.email || userEmail ? ` as ${stay.email || userEmail}` : ""}: no more sign-in windows.
                </span>
                <button className="link-btn" onClick={onSignOut} data-no-autoconnect>
                  Sign out on this device
                </button>
              </React.Fragment>
            ) : (
              <React.Fragment>
                <span>
                  <b>Signed in for an hour at a time.</b> Sign in once more to stay signed in on this device.
                </span>
                <button className="link-btn" onClick={onStayNow}>
                  Stay signed in
                </button>
              </React.Fragment>
            )}
          </div>
        )}
        <details className="set-conn" open={!builtIn}>
          <summary>
            <span>Google connection</span>
            <small>{builtIn ? "Kappa's sign-in is built in. " : ""}{fid ? "Deals folder set." : "The deals folder is found when you connect Google."}</small>
          </summary>
        <label
          style={{
            display: "block",
            marginBottom: 14,
          }}
        >
          <span
            style={{
              display: "block",
              fontSize: "calc(12px * var(--fs, 1))",
              color: T.txtDim,
              marginBottom: 5,
              fontWeight: 600,
              letterSpacing: "0",
            }}
          >
            Google Client ID
          </span>
          <input
            value={cid}
            onChange={(e) => setCid(e.target.value)}
            placeholder="xxxxx.apps.googleusercontent.com"
            style={{
              ...ss,
              fontFamily: MONO,
              fontSize: "calc(13px * var(--fs, 1))",
            }}
          />
        </label>
        <label
          style={{
            display: "block",
            marginBottom: 14,
          }}
        >
          <span
            style={{
              display: "block",
              fontSize: "calc(12px * var(--fs, 1))",
              color: T.txtDim,
              marginBottom: 5,
              fontWeight: 600,
              letterSpacing: "0",
            }}
          >
            Shared Drive Folder ID
          </span>
          <input
            value={fid}
            onChange={(e) => setFid(e.target.value)}
            placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
            style={{
              ...ss,
              fontFamily: MONO,
              fontSize: "calc(13px * var(--fs, 1))",
            }}
          />
          <span
            style={{
              display: "block",
              fontSize: "calc(11.5px * var(--fs, 1))",
              color: T.txtMute,
              marginTop: 4,
            }}
          >
            From Drive URL: drive.google.com/drive/folders/<strong>THIS_PART</strong>
          </span>
        </label>
        </details>
        <label
          style={{
            display: "block",
            marginBottom: 22,
          }}
        >
          <span
            style={{
              display: "block",
              fontSize: "calc(12px * var(--fs, 1))",
              color: T.txtDim,
              marginBottom: 5,
              fontWeight: 600,
              letterSpacing: "0",
            }}
          >
            Google Maps API Key
          </span>
          <input
            value={mapsKey}
            onChange={(e) => setMapsKey(e.target.value)}
            placeholder="AIzaSy..."
            style={{
              ...ss,
              fontFamily: MONO,
              fontSize: "calc(13px * var(--fs, 1))",
            }}
          />
          <span
            style={{
              display: "block",
              fontSize: "calc(11.5px * var(--fs, 1))",
              color: T.txtMute,
              marginTop: 4,
            }}
          >
            Enable "Maps Embed API" for this key — free, no billing card required.
          </span>
        </label>
        <label
          style={{
            display: "block",
            marginBottom: 22,
          }}
        >
          <span
            style={{
              display: "block",
              fontSize: "calc(12px * var(--fs, 1))",
              color: T.txtDim,
              marginBottom: 5,
              fontWeight: 600,
              letterSpacing: "0",
            }}
          >
            Anthropic API Key (closing statement import)
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              type="password"
              name="anthropic-api-key"
              value={aiKey}
              onChange={(e) => {
                setAiKey(e.target.value);
                setKeyTest(null);
              }}
              placeholder="sk-ant-..."
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              spellCheck={false}
              style={{
                ...ss,
                fontFamily: MONO,
                fontSize: "calc(13px * var(--fs, 1))",
              }}
            />
            <button
              type="button"
              disabled={!cleanKey || (keyTest && keyTest.busy)}
              onClick={async () => {
                setKeyTest({ busy: true, text: "Testing\u2026" });
                setKeyTest(await testAnthropicKey(cleanKey));
              }}
              style={{ ...bs(T.glass, T.teal), whiteSpace: "nowrap", fontSize: "calc(13px * var(--fs, 1))", padding: "6px 12px" }}
            >
              Test key
            </button>
          </div>
          {cleanKey && (
            <span style={{ display: "block", fontSize: "calc(11.5px * var(--fs, 1))", color: looksLikeAnthropicKey(cleanKey) ? T.txtMute : T.red, marginTop: 4, fontFamily: MONO }}>
              {maskKey(cleanKey)}
              {!looksLikeAnthropicKey(cleanKey) &&
                " \u2014 doesn't look like a full key. Keys start with sk-ant- and are about 100 characters; the keys list in the Console shows only a shortened version."}
            </span>
          )}
          {keyTest && (
            <span
              style={{
                display: "block",
                fontSize: "calc(12.5px * var(--fs, 1))",
                fontWeight: 700,
                marginTop: 4,
                color: keyTest.busy ? T.txtDim : keyTest.ok ? T.green : T.red,
              }}
            >
              {keyTest.text}
            </span>
          )}
          <span
            style={{
              display: "block",
              fontSize: "calc(11.5px * var(--fs, 1))",
              color: T.txtMute,
              marginTop: 4,
              lineHeight: 1.5,
            }}
          >
            Create one at console.anthropic.com → API Keys. Kept in this browser, and in the deals folder if you share it with the team below. Each statement costs a few cents to read.
          </span>
        </label>
        <div className="set-team">
          <div className="set-team-h">Kappa team</div>
          {!connected ? (
            <p>Connect Google to share these keys with the team. Team members then only connect Google: no codes to type.</p>
          ) : !team ? (
            <React.Fragment>
              <label className="set-check">
                <input type="checkbox" checked={share && hasKeys} disabled={!hasKeys} onChange={(e) => setShare(e.target.checked)} />
                <span>Share the Maps and Anthropic keys with the team</span>
              </label>
              <p>
                Saved as “{TEAM_FILE.replace(/\.json$/, "")}” in the deals folder. Anyone you share that folder with gets the keys and the
                folder when they connect Google, with nothing to type. Anyone with access to the folder can read the keys.
              </p>
            </React.Fragment>
          ) : (
            <React.Fragment>
              <p>
                Shared with the team{teamDate ? `, last updated ${teamDate}` : ""}
                {team.by ? ` by ${team.by}` : ""}. Members who connect Google get the keys and the deals folder automatically.
              </p>
              {differs ? (
                <label className="set-check">
                  <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
                  <span>Update the team's keys with these (everyone gets them on their next visit)</span>
                </label>
              ) : (
                <p className="set-ok">The team uses these keys.</p>
              )}
            </React.Fragment>
          )}
          {link && (
            <div className="set-invite">
              <button type="button" onClick={copyInvite} style={{ ...bs(T.glass, T.teal), fontSize: "calc(13px * var(--fs, 1))", padding: "6px 12px" }}>
                {copied === "ok" ? "Invite link copied" : "Copy invite link"}
              </button>
              <span>For a new member: share the deals folder with their Kappa Google account, then send them this link.</span>
              {copied && copied !== "ok" && <input readOnly value={copied} onFocus={(e) => e.target.select()} />}
            </div>
          )}
          {!builtIn && cid.trim() && (
            <p className="set-warn">New team members sign in with the app's built-in Client ID, which isn't the one above, so they can't connect yet. Ask Claude to update the built-in one.</p>
          )}
        </div>
        <div
          style={{
            display: "flex",
            gap: 10,
            justifyContent: "flex-end",
          }}
        >
          <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
            Cancel
          </button>
          <button
            onClick={() =>
              onSave(
                {
                  clientId: cid.trim(),
                  folderId: fid.trim(),
                  mapsApiKey: mapsKey.trim(),
                  anthropicKey: cleanKey,
                },
                { share: canShare && share },
              )
            }
            style={bs(T.go, "#FFFFFF")}
          >
            Save settings
          </button>
        </div>
      </div>
    </div>
  );
}
function PropertyMapCard({ address, apiKey }) {
  const [debounced, setDebounced] = useState(address);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(address), 700);
    return () => clearTimeout(t);
  }, [address]);
  const wrap = (inner) => (
    <div
      className="map-card"
      style={gp({
        padding: 0,
        overflow: "hidden",
        height: 260,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      {inner}
    </div>
  );
  if (!apiKey) {
    return wrap(
      <div
        style={{
          padding: 20,
          textAlign: "center",
          color: T.txtMute,
          fontSize: "calc(13px * var(--fs, 1))",
          lineHeight: 1.6,
        }}
      >
        Add a Google Maps API key in Settings to see the property on a map.
      </div>,
    );
  }
  if (!debounced || !debounced.trim()) {
    return wrap(
      <div
        style={{
          padding: 20,
          textAlign: "center",
          color: T.txtMute,
          fontSize: "calc(13px * var(--fs, 1))",
        }}
      >
        Enter a property address above to preview the map.
      </div>,
    );
  }
  const src = `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(debounced)}`;
  return wrap(
    <iframe
      title="Property location"
      width="100%"
      height="260"
      style={{
        border: 0,
        display: "block",
      }}
      loading="lazy"
      src={src}
    />,
  );
}
function ResourcesPanel({ address, photosUrl, setPhotosUrl }) {
  const trimmed = (address || "").trim();
  const zillowUrl = trimmed ? `https://www.zillow.com/homes/${encodeURIComponent(trimmed)}_rb/` : null;
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(photosUrl || "");
  React.useEffect(() => {
    setDraft(photosUrl || "");
  }, [photosUrl]);
  const normalize = (u) => {
    const t = (u || "").trim();
    if (!t) return "";
    return /^https?:\/\//i.test(t) ? t : "https://" + t;
  };
  const save = () => {
    setPhotosUrl(normalize(draft));
    setEditing(false);
  };
  const linkCardStyle = {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "14px 16px",
    borderRadius: 4,
    border: `1px solid ${T.border}`,
    textDecoration: "none",
    color: T.txt,
    background: T.inputBg,
    transition: "border-color .15s",
  };
  return (
    <div
      style={gp({
        padding: "16px 18px",
        minHeight: 260,
        display: "flex",
        flexDirection: "column",
      })}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 9,
          marginBottom: 14,
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: 2,
            background: T.blue,
            boxShadow: `0 0 10px ${T.blue}`,
          }}
        />
        <h2
          style={{
            margin: 0,
            fontSize: "calc(13.5px * var(--fs, 1))",
            letterSpacing: "0",
            color: T.txt,
            fontWeight: 700,
          }}
        >
          Resources
        </h2>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          flex: 1,
          justifyContent: "center",
        }}
      >
        {zillowUrl ? (
          <a href={zillowUrl} target="_blank" rel="noopener noreferrer" style={linkCardStyle}>
            <span
              style={{
                fontSize: 30,
              }}
            >
              <Icon name="link" size={24} stroke={1.5} />
            </span>
            <div
              style={{
                minWidth: 0,
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "calc(16px * var(--fs, 1))",
                }}
              >
                View on Zillow
              </div>
              <div
                style={{
                  fontSize: "calc(13px * var(--fs, 1))",
                  color: T.txtMute,
                  marginTop: 3,
                }}
              >
                {"Comps, listing history & Zestimate"}
              </div>
            </div>
          </a>
        ) : (
          <div
            style={{
              color: T.txtMute,
              fontSize: "calc(13px * var(--fs, 1))",
              textAlign: "center",
              padding: "0 10px",
            }}
          >
            Enter a property address to see resource links.
          </div>
        )}
        {editing ? (
          <div
            style={{
              ...linkCardStyle,
              gap: 10,
            }}
          >
            <span
              style={{
                fontSize: 30,
              }}
            >
              <Icon name="camera" size={26} stroke={1.5} />
            </span>
            <div
              style={{
                flex: 1,
                minWidth: 0,
              }}
            >
              <input
                autoFocus={true}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") save();
                  if (e.key === "Escape") {
                    setDraft(photosUrl || "");
                    setEditing(false);
                  }
                }}
                placeholder="Paste photos folder link (Drive, Dropbox…)"
                style={{
                  width: "100%",
                  background: T.glass,
                  border: `1px solid ${T.border}`,
                  borderRadius: 8,
                  color: T.txt,
                  padding: "7px 9px",
                  fontSize: "calc(13.5px * var(--fs, 1))",
                  boxSizing: "border-box",
                }}
              />
            </div>
            <button
              onClick={save}
              style={{
                ...bs(T.go, "#FFFFFF"),
                fontSize: "calc(12px * var(--fs, 1))",
                padding: "6px 11px",
              }}
            >
              Save
            </button>
            <button
              onClick={() => {
                setDraft(photosUrl || "");
                setEditing(false);
              }}
              style={{
                ...bs(T.glass, T.txtDim),
                fontSize: "calc(12px * var(--fs, 1))",
                padding: "6px 9px",
              }}
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        ) : photosUrl ? (
          <div
            style={{
              ...linkCardStyle,
              gap: 14,
            }}
          >
            <a
              href={photosUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                textDecoration: "none",
                color: T.txt,
                flex: 1,
                minWidth: 0,
              }}
            >
              <span
                style={{
                  fontSize: 30,
                }}
              >
                <Icon name="camera" size={26} stroke={1.5} />
              </span>
              <div
                style={{
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: "calc(16px * var(--fs, 1))",
                  }}
                >
                  Photos folder
                </div>
                <div
                  style={{
                    fontSize: "calc(13px * var(--fs, 1))",
                    color: T.txtMute,
                    marginTop: 3,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {photosUrl.replace(/^https?:\/\//, "")}
                </div>
              </div>
            </a>
            <button
              onClick={() => setEditing(true)}
              title="Edit link"
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                fontSize: "calc(14px * var(--fs, 1))",
                color: T.txtMute,
                padding: 2,
              }}
            >
              <Icon name="edit" size={14} />
            </button>
            <button
              onClick={() => setPhotosUrl("")}
              title="Remove"
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                fontSize: "calc(16px * var(--fs, 1))",
                color: T.txtMute,
                padding: 2,
              }}
            >
              ×
            </button>
          </div>
        ) : (
          <button
            onClick={() => setEditing(true)}
            style={{
              ...linkCardStyle,
              cursor: "pointer",
              width: "100%",
              textAlign: "left",
              borderStyle: "dashed",
            }}
          >
            <span
              style={{
                fontSize: 30,
                opacity: 0.7,
              }}
            >
              <Icon name="camera" size={26} stroke={1.5} />
            </span>
            <div
              style={{
                minWidth: 0,
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "calc(16px * var(--fs, 1))",
                  color: T.txtDim,
                }}
              >
                Add photos folder
              </div>
              <div
                style={{
                  fontSize: "calc(13px * var(--fs, 1))",
                  color: T.txtMute,
                  marginTop: 3,
                }}
              >
                Link a Drive / Dropbox folder of property photos
              </div>
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
function ProfitBar({ m, arv }) {
  if (!arv || arv <= 0) return null;
  const segs = [
    {
      l: "Purchase",
      v: Math.max(0, m.purchase || 0),
      c: T.amber,
    },
    {
      l: "Repairs",
      v: Math.max(0, m.repair || 0),
      c: T.violet,
    },
    {
      l: "Financing",
      v: Math.max(0, m.totalFinancing),
      c: T.blue,
    },
    {
      l: "Holding",
      v: Math.max(0, m.totalHolding),
      c: "#7a8893",
    },
    {
      l: "PM",
      v: Math.max(0, m.pmFee || 0),
      c: "#94a3b8",
    },
    {
      l: "Txn",
      v: Math.max(0, m.totalBuying + m.totalSelling),
      c: "#566069",
    },
    {
      l: "Profit",
      v: Math.max(0, m.netProfit),
      c: T.green,
    },
  ];
  const loss = m.netProfit < 0 ? -m.netProfit : 0;
  const total =
    Math.max(
      arv,
      segs.reduce((s, x) => s + x.v, 0),
    ) || 1;
  const arvPct = Math.min(100, (arv / total) * 100);
  const chip = {
    display: "flex",
    alignItems: "center",
    gap: 5,
    fontSize: "calc(11.5px * var(--fs, 1))",
    color: T.txtDim,
  };
  return (
    <div
      style={{
        marginTop: 14,
      }}
    >
      <div
        style={{
          position: "relative",
          display: "flex",
          height: 12,
          borderRadius: 6,
          overflow: "hidden",
          background: T.inputBg,
        }}
      >
        {segs.map(
          (s, i) =>
            s.v > 0 && (
              <div
                key={i}
                title={`${s.l}: ${fmt(s.v)}`}
                style={{
                  width: `${(s.v / total) * 100}%`,
                  background: s.c,
                }}
              />
            ),
        )}
        {loss > 0 && (
          <div
            title={`Loss: ${fmt(loss)} \u2014 costs exceed ARV`}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${arvPct}%`,
              right: 0,
              background: `repeating-linear-gradient(135deg, ${T.red}dd 0 5px, ${T.red}77 5px 10px)`,
            }}
          />
        )}
        {loss > 0 && (
          <div
            title={`ARV ${fmt(arv)}`}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${arvPct}%`,
              width: 2,
              marginLeft: -1,
              background: "#ffffff",
            }}
          />
        )}
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          marginTop: 8,
        }}
      >
        {segs.map(
          (s, i) =>
            s.v > 0 && (
              <span key={i} style={chip}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 2,
                    background: s.c,
                  }}
                />
                {s.l}
                <span
                  style={{
                    fontFamily: MONO,
                    color: T.txtMute,
                  }}
                >
                  {Math.round((s.v / arv) * 100)}%
                </span>
              </span>
            ),
        )}
        {loss > 0 && (
          <span
            style={{
              ...chip,
              color: T.red,
              fontWeight: 700,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: T.red,
              }}
            />
            Loss {fmt(loss)}
          </span>
        )}
      </div>
    </div>
  );
}
const sumTxnPure = (items, basis, typeOverrides = {}) =>
  TXN_TEMPLATE.reduce((s, t) => {
    const it = items && items[t.key];
    if (!it || !it.on) return s;
    const val = parseFloat(it.val) || 0;
    const effType = it.type || typeOverrides[t.key] || t.type;
    return s + (effType === "pct" ? (val / 100) * basis : val);
  }, 0);
const DRAFT_KEY = "kappa_draft_v1";
function calcDeal(i) {
  const purchase = i.purchase || 0,
    repair = i.repair || 0,
    h = i.holdMonths || 0,
    arv = i.arv || 0,
    points = i.points || 0;
  const loanAmountPurchase = purchase * i.loanOnPurchasePct;
  const loanAmountRehab = repair * i.loanOnRehabPct;
  const loanAmount = loanAmountPurchase + loanAmountRehab;
  const interestPurchase = ((loanAmountPurchase * i.intRatePurchase) / 12) * h;
  // Rehab funding: "internal" = Kappa internal loan advanced in full at closing (interest on the full
  // amount for the whole hold). "draws" = lender reimburses in N equal draws spread over the rehab
  // period; each draw accrues interest only from its draw date until the sale.
  const isDraws = i.rehabFunding === "draws";
  const drawCount = Math.max(1, Math.round(i.drawCount || 1));
  const drawMonths = Math.max(0, Math.min(i.drawMonths || 0, h));
  const rehabMonthsOutstanding = isDraws ? Math.max(0, h - (drawMonths * (drawCount + 1)) / (2 * drawCount)) : h;
  const interestRehab = ((loanAmountRehab * i.intRateRehab) / 12) * rehabMonthsOutstanding;
  const drawFees = isDraws && loanAmountRehab > 0 ? drawCount * (i.drawFee || 0) : 0;
  const interest = interestPurchase + interestRehab;
  const totalBuying = sumTxnPure(i.buyTxn, purchase, BUY_TYPE_OVERRIDES);
  const totalSelling = sumTxnPure(i.sellTxn, arv);
  // Investor funds everything due at closing that the lender doesn't: down payment, closing costs
  // and lender fees/points (rehab is covered by the internal loan or the lender's draws).
  const investorAmount = i.investorAuto ? Math.max(0, purchase + repair + totalBuying + points - loanAmount) : i.investorAmount || 0;
  const investorInterest = investorAmount * i.investorRate;
  const totalFinancing = points + interest + investorInterest + drawFees;
  const totalMonthlyHold =
    (i.taxAnnual || 0) / 12 +
    (i.insMonthly || 0) +
    (i.hoaMonthly || 0) +
    (i.utilGas || 0) +
    (i.utilWater || 0) +
    (i.utilElec || 0) +
    (i.miscHold || 0);
  const totalHolding = totalMonthlyHold * h;
  // project manager: not part of the rehab budget (so it doesn't move the deal's size class);
  // paid out of pocket in installments, no interest
  const pmFee = pmFeeOf(i.pm, repair);
  const totalCosts = purchase + repair + totalFinancing + totalHolding + totalBuying + totalSelling + pmFee;
  const netProfit = arv - totalCosts;
  const cashIn = Math.max(0, purchase + repair + totalBuying + points - loanAmount - investorAmount) + interest + drawFees + totalHolding + pmFee;
  // v151: Kappa's money in the deal is that, and what Kappa itself lends: the internal rehab loan, and the purchase loan
  // when Kappa is the lender. The cash-on-cash return is on all of it (it was on the out-of-pocket part alone: 400% a year)
  const kappaLoan = (isDraws ? 0 : loanAmountRehab) + (i.purchaseLender === "kappa" ? loanAmountPurchase : 0);
  const kappaCash = cashIn + kappaLoan;
  const roi = totalCosts > 0 ? netProfit / totalCosts : NaN;
  return {
    purchase,
    repair,
    loanAmount,
    loanAmountPurchase,
    loanAmountRehab,
    interest,
    interestPurchase,
    interestRehab,
    drawFees,
    drawAmount: isDraws ? loanAmountRehab / drawCount : 0,
    rehabMonthsOutstanding,
    investorAmount,
    investorInterest,
    monthlyInterest: ((loanAmountPurchase * i.intRatePurchase) / 12) + ((loanAmountRehab * i.intRateRehab) / 12),
    totalFinancing,
    totalMonthlyHold,
    totalHolding,
    pmFee,
    totalBuying,
    totalSelling,
    totalCosts,
    netProfit,
    cashIn,
    kappaLoan,
    kappaCash,
    roi,
    roiAnnual: h > 0 ? (roi * 12) / h : NaN,
    cashOnCashAnnual: kappaCash > 0 && h > 0 ? ((netProfit / kappaCash) * 12) / h : NaN,
    costPerSqft: i.sqft ? (purchase + repair) / i.sqft : NaN,
  };
}
function solvePurchaseFor(inputs, goal) {
  if (!(inputs.arv > 0) || !Number.isFinite(goal)) return null;
  const at = (p) =>
    calcDeal({
      ...inputs,
      purchase: p,
    }).netProfit;
  if (at(0) < goal) return null;
  let lo = 0,
    hi = Math.max(inputs.arv, inputs.purchase || 0) * 2;
  if (at(hi) >= goal) return Math.floor(hi);
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (at(mid) >= goal) lo = mid;
    else hi = mid;
  }
  return Math.floor(lo);
}
// Comps (CMA) used to have their own list under Flip analysis; they now sit in the deal's documents.
function compsIntoDocs(mg, cma) {
  if (!Array.isArray(cma) || !cma.length) return mg;
  const docs = Array.isArray(mg.docs) ? mg.docs : [];
  const same = (a, b) => (a.driveFileId && a.driveFileId === b.driveFileId) || (a.url && a.url === b.url);
  const list = cma.filter((f) => f && (f.driveFileId || f.url));
  // a comps file already filed with the documents gets the Comps label instead of a second copy
  const labeled = docs.map((x) => (!x.kind && list.some((f) => same(x, f)) ? { ...x, kind: "Comps" } : x));
  const add = list.filter((f) => !docs.some((x) => same(x, f))).map((f) => ({ ...f, id: uid(), kind: "Comps", date: f.date || "" }));
  return { ...mg, docs: [...labeled, ...add] };
}
// ---- Kappa team setup ----
// Kappa's Google sign-in app. Not a secret: it's in every Google sign-in page, and Google lets only
// kappainv.com accounts through (Internal app). Built in so a team member doesn't type it.
const KAPPA_CLIENT_ID = "297783038765-bhfkd9b5ik3phs5pi1r4kdv8mqcpqj3o.apps.googleusercontent.com";
// The Maps and Anthropic keys are shared through a small file in the deals folder; whoever the folder is
// shared with finds it when they connect Google, and with it the folder itself. Never in this public code.
const TEAM_FILE = "Deal Breaker team settings.json";
const TEAM_KEYS = ["anthropicKey", "mapsApiKey"];
// the team's keys as kept in the team file
const teamKeysOf = (o) => Object.fromEntries(TEAM_KEYS.map((k) => [k, String((o && o[k]) || "").trim()]));
const withBuiltIns = (s) => ({ ...s, clientId: (s && s.clientId) || KAPPA_CLIENT_ID });
async function driveFindTeamFile(token) {
  const q = encodeURIComponent(`name='${TEAM_FILE}' and trashed=false`);
  const fields = encodeURIComponent("files(id,name,parents,modifiedTime,appProperties,lastModifyingUser(displayName,emailAddress))");
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=${encodeURIComponent("modifiedTime desc")}&pageSize=10&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!r.ok) {
    const e = new Error(`Drive search: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  const j = await r.json();
  const list = (j.files || []).filter((f) => f.parents && f.parents.length);
  return list.find((f) => f.appProperties && f.appProperties.dbTeam === "1") || list[0] || null;
}
// Invite link: …/deal-breaker/#join=<deals folder ID>. The folder ID isn't a secret (Drive only opens it
// for people it's shared with); with it the app opens the folder directly instead of searching Drive.
const INVITE_KEY = "kappa_invite_folder";
const inviteLink = (folderId) => window.location.origin + window.location.pathname + "#join=" + encodeURIComponent(folderId);
(function readInvite() {
  try {
    const m = String(window.location.hash || "").match(/^#join=([\w-]{4,})$/);
    if (!m) return;
    const cur = JSON.parse(localStorage.getItem("kappa_settings") || "{}") || {};
    if (!cur.folderId) localStorage.setItem(INVITE_KEY, m[1]); // someone already set up keeps their folder
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  } catch (e) {}
})();
const pendingInvite = () => {
  try {
    return localStorage.getItem(INVITE_KEY) || null;
  } catch (e) {
    return null;
  }
};
// No team file yet: the deals themselves show where the folder is (saved deals carry summary properties).
async function driveFindDealsFolder(token) {
  const q = encodeURIComponent("appProperties has { key='sv' and value='2' } and trashed=false");
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=${encodeURIComponent("files(id,parents)")}&pageSize=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) {
    const e = new Error(`Drive search: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  const n = {};
  ((await r.json()).files || []).forEach((f) => (f.parents || []).slice(0, 1).forEach((p) => (n[p] = (n[p] || 0) + 1)));
  const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  return best || null;
}
const TOKEN_KEY = "kappa_google_token";
function readStoredToken(clientId) {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
    if (t && t.token && t.cid === clientId && t.exp - Date.now() > 60 * 1000) return t;
  } catch (e) {}
  return null;
}
function storeToken(clientId, token, exp) {
  try {
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp, cid: clientId }));
  } catch (e) {}
}
function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch (e) {}
}
// v94: stay signed in. Google gives a browser an access token for an hour, and renewing it opens Google's window,
// which the browser allows only on a click. So the first sign-in on a device now goes through Google's own page
// with a lasting permission (offline access): Kappa's sign-in service on n8n keeps it, and renews the access token
// whenever the app asks, with no window and no click. This device keeps only a random session key. Until the service
// is set up (or if it fails) sign-in works as before.
const STAY_URL = "https://ariebitton.app.n8n.cloud/webhook/kappa-google-token";
const STAY_REDIRECT = "https://ariebitton-sys.github.io/deal-breaker/oauth.html";
const STAY_KEY = "kappa_google_stay";
const STAY_RESULT = "kappa_oauth_result";
const DRIVE_SCOPES = "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email";
function readStay() {
  try {
    const v = JSON.parse(localStorage.getItem(STAY_KEY) || "null");
    return v && v.key ? v : null;
  } catch (e) {
    return null;
  }
}
function writeStay(v) {
  try {
    if (v) localStorage.setItem(STAY_KEY, JSON.stringify(v));
    else localStorage.removeItem(STAY_KEY);
  } catch (e) {}
}
const stayRand = (n) => {
  const a = new Uint8Array(n || 32);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode.apply(null, Array.from(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function stayCall(body) {
  let j = null;
  try {
    const r = await fetch(STAY_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    j = await r.json();
  } catch (e) {}
  if (!j || typeof j !== "object") {
    const e = new Error("The sign-in service didn't answer");
    e.offline = true;
    throw e;
  }
  return j;
}
// is the service set up (its Google credential works)? Asked once per page load.
const stayHealth = () =>
  stayCall({ action: "health" }).then(
    (j) => !!(j && j.ok),
    () => false,
  );
// Google's sign-in page in a window. It comes back to oauth.html (this site), which hands the code over through
// localStorage (and a message when it can). Returns { promise, cancel }.
function stayPopup(clientId, hint) {
  const state = stayRand(18);
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: STAY_REDIRECT,
    response_type: "code",
    scope: DRIVE_SCOPES + " openid email",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  if (hint) q.set("login_hint", hint);
  try {
    localStorage.removeItem(STAY_RESULT);
  } catch (e) {}
  const w = window.open("https://accounts.google.com/o/oauth2/v2/auth?" + q.toString(), "kappa-google-signin", "width=520,height=680");
  let cancel = () => {};
  const promise = new Promise((resolve, reject) => {
    if (!w) return reject(new Error("popup_blocked"));
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearInterval(iv);
      clearTimeout(to);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("message", onMsg);
      try {
        localStorage.removeItem(STAY_RESULT);
      } catch (e) {}
      if (res.code) resolve(res.code);
      else reject(new Error(res.error === "access_denied" ? "Sign-in cancelled" : res.error || "auth_failed"));
    };
    const take = (res) => res && res.state === state && finish(res);
    const read = () => {
      try {
        take(JSON.parse(localStorage.getItem(STAY_RESULT) || "null"));
      } catch (e) {}
    };
    const onStorage = (e) => e.key === STAY_RESULT && read();
    const onMsg = (e) => e.origin === location.origin && e.data && e.data.type === "kappa-oauth" && take(e.data);
    window.addEventListener("storage", onStorage);
    window.addEventListener("message", onMsg);
    const iv = setInterval(read, 400);
    const to = setTimeout(() => finish({ error: "Sign-in took too long" }), 10 * 60 * 1000);
    cancel = () => finish({ error: "cancelled" });
  });
  return { promise, cancel };
}
// v157: a refresh comes back to the project's screen it was on (it always opened Flip analysis). In this tab the history
// says which; reopened, the last one shown for this deal does. A deal that was never saved starts on its analysis.
const MODE_KEY = "kappa_mode";
const bootScreen = () => {
  try {
    if (localStorage.getItem("kappa_view") !== "deal") return { mode: "underwrite" };
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    const id = (d && d.loaded && d.loaded.id) || null;
    const hide = d && d.state ? projectHidden(inferStage(d.state)) : [];
    const at = [window.history.state, JSON.parse(localStorage.getItem(MODE_KEY) || "null")].find((s) => s && s.v === "deal" && (s.f || null) === id && s.m);
    const k = at ? normMode(at.m) : id ? "overview" : "underwrite";
    return { mode: hide.includes(k) ? "overview" : k, y: at && at.key ? at.y || 0 : 0 };
  } catch (e) {
    return { mode: "underwrite" };
  }
};
function App() {
  T = SITE_T;
  const bootRef = useRef(null);
  if (!bootRef.current) bootRef.current = bootScreen();
  const [mode, setMode] = useState(bootRef.current.mode);
  const printing = usePrinting(); // v155: the printed page's head, or a page of its own
  const [address, setAddress] = useState("");
  const [sqft, setSqft] = useState(0);
  const [holdMonths, setHoldMonths] = useState(0);
  const [arv, setArv] = useState(0);
  const [yearBuilt, setYearBuilt] = useState(0);
  const [purchase, setPurchase] = useState(0);
  const [repairs, setRepairs] = useState(DEFAULT_REPAIRS);
  const [useRepairBuilder, setUseRepairBuilder] = useState(false);
  const [manualRepair, setManualRepair] = useState(0);
  const [loanOnPurchasePct, setLoanOnPurchasePct] = useState(0.8);
  const [loanOnRehabPct, setLoanOnRehabPct] = useState(1.0);
  const [intRatePurchase, setIntRatePurchase] = useState(0.18);
  const [intRateRehab, setIntRateRehab] = useState(0.16);
  const [points, setPoints] = useState(0);
  const [taxAnnual, setTaxAnnual] = useState(0);
  const [insMonthly, setInsMonthly] = useState(120);
  const [utilGas, setUtilGas] = useState(75);
  const [utilWater, setUtilWater] = useState(75);
  const [utilElec, setUtilElec] = useState(50);
  const [hoaMonthly, setHoaMonthly] = useState(0);
  const [miscHold, setMiscHold] = useState(0);
  const [buyTxn, setBuyTxn] = useState(
    dTxn({
      escrow: {
        on: true,
        val: 1200,
      },
      transfer: {
        on: true,
        val: 0.45,
      },
    }),
  );
  const [sellTxn, setSellTxn] = useState(
    dTxn({
      escrow: {
        on: true,
        val: 1500,
      },
      realtor: {
        on: true,
        val: 6,
      },
      transfer: {
        on: true,
        val: 0.4,
      },
      staging: {
        on: true,
        val: 1500,
      },
    }),
  );
  const [investorAmount, setInvestorAmount] = useState(0);
  const [investorAuto, setInvestorAuto] = useState(true);
  const autoInvRef = useRef(0); // v150: what the automatic amount comes to now
  const [investorRate, setInvestorRate] = useState(0.09);
  const [analysisDate, setAnalysisDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cmaFiles, setCmaFiles] = useState([]);
  const cmaFileInputRef = useRef(null);
  const [actuals, setActualsRaw] = useState([]);
  // ---- v26 pipeline state ----
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem("kappa_view") === "deal" ? "deal" : "portfolio";
    } catch {
      return "portfolio";
    }
  });
  const [stage, setStage] = useState("analyzing");
  const [stageHistory, setStageHistory] = useState([]);
  const [uwBaseline, setUwBaseline] = useState(null);
  const [mgmt, setMgmtRaw] = useState(emptyMgmt);
  const [rehabFunding, setRehabFunding] = useState(DEFAULTS.rehabFunding);
  const [purchaseLender, setPurchaseLender] = useState(DEFAULTS.purchaseLender);
  const [drawCount, setDrawCount] = useState(DEFAULTS.drawCount);
  const [drawMonths, setDrawMonths] = useState(DEFAULTS.drawMonths);
  const [drawFee, setDrawFee] = useState(DEFAULTS.drawFee);
  const [pm, setPm] = useState(DEFAULTS.pm);
  const [transition, setTransition] = useState(null);
  const [aiModal, setAiModal] = useState(null); // {kind:'closing'|'sow'|'contract'|'invoice', side, origin, existing, targetPk}
  const [pkWin, setPkWin] = useState(null); // v92: the work package open in its window (an id)
  const setImportSide = (sd, origin) => setAiModal(sd ? { kind: "closing", side: sd, origin: origin || "" } : null);
  const [conflict, setConflict] = useState(null);
  const [summaries, setSummaries] = useState(() => {
    const c = loadSummaryCache();
    const out = {};
    Object.keys(c).forEach((id) => (out[id] = c[id].sum));
    return out;
  });
  const summaryCacheRef = useRef(loadSummaryCache());
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [docUploading, setDocUploading] = useState(null); // v150: the deal (its token) a document is being uploaded to
  const loadedRef = useRef(null); // Drive file this deal was opened from: {id, name, modifiedTime}
  const acquired = ["rehab", "market", "sold"].includes(stage) || (stage === "dead" && mgmt.dead && ["rehab", "market"].includes(mgmt.dead.fromStage));
  const [actualSale, setActualSale] = useState(0);
  const [settings, setSettings] = useState(() => {
    try {
      return withBuiltIns(JSON.parse(localStorage.getItem("kappa_settings") || "{}") || {});
    } catch {
      return withBuiltIns({});
    }
  });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const persistSettings = (s) => {
    try {
      localStorage.setItem("kappa_settings", JSON.stringify(s));
    } catch (e) {}
    settingsRef.current = s;
    setSettings(s);
  };
  const [teamFile, setTeamFile] = useState(null); // the team settings file in the deals folder: {id, modifiedTime, by}
  // v78: the team's contacts directory, a file in the deals folder: { id, mt, contacts }
  const [directory, setDirectoryState] = useState(readDirCache);
  const directoryRef = useRef(directory);
  const [dirFresh, setDirFresh] = useState(false); // v150: read from Drive (or found unchanged) since the app opened, not only this browser's copy
  const setDirectory = (d) => {
    directoryRef.current = d;
    setDirectoryState(d);
    writeDirCache(d);
  };
  const [teamSetup, setTeamSetup] = useState(null); // signed in without a deals folder: {status: "searching"|"notfound"|"error"}
  const [showSettings, setShowSettings] = useState(false);
  // Google access token: valid for about an hour. Kept in localStorage with its expiry so a refresh,
  // an app update or a second tab doesn't disconnect; renewed on the user's next click near expiry.
  const [accessToken, setAccessToken] = useState(() => {
    const t = readStoredToken(settings.clientId);
    return t ? t.token : null;
  });
  const [userEmail, setUserEmail] = useState(() => {
    try {
      return localStorage.getItem("kappa_user_email") || null;
    } catch {
      return null;
    }
  });
  const [driveFiles, setDriveFiles] = useState([]);
  // v87: the open deal as it was loaded or last saved (what both editors started from), the latest getState, and
  // the team's names by email (from who last saved each file in Drive)
  const baseDataRef = useRef(null);
  // v158: two saves at the same moment (saveLost in pipeline_core.jsx)
  const trailRef = useRef([]); // the saves in the version this deal was opened or last saved as
  const chainRef = useRef([]); // this window's last saves of it that may still be written over: [{ id, prev, base, at }]
  const lookRef = useRef(null);
  const rebaseRef = useRef(false); // take the base from the screen once a loaded version is shown (defaults filled in)
  const getStateRef = useRef(null);
  const teamNamesRef = useRef({});
  const freshNamesRef = useRef({}); // names learned from the latest saves (newer than the deal list)
  const learnName = (u) => {
    if (u && u.emailAddress && u.displayName) {
      freshNamesRef.current = { ...freshNamesRef.current, [u.emailAddress.toLowerCase()]: u.displayName };
      teamNamesRef.current = { ...teamNamesRef.current, ...freshNamesRef.current };
    }
  };
  const [pfFilter, setPfFilterRaw] = useState(() => {
    try {
      return normDash(localStorage.getItem("kappa_pf_filter") || "overview");
    } catch (e) {
      return "overview";
    }
  });
  const setPfFilter = (k) => {
    setPfFilterRaw(normDash(k));
    try {
      localStorage.setItem("kappa_pf_filter", k);
    } catch (e) {}
  };
  const [driveMsg, setDriveMsgState] = useState("");
  // v87: a toast clears only itself — a timer from an earlier message doesn't cut a newer one short
  const msgRef = useRef("");
  const setDriveMsg = (m) =>
    typeof m === "function"
      ? setDriveMsgState((cur) => {
          const v = m(cur);
          msgRef.current = v;
          return v;
        })
      : ((msgRef.current = m), setDriveMsgState(m));
  const clearMsgLater = (ms) => {
    const m = msgRef.current;
    setTimeout(() => setDriveMsg((cur) => (cur === m ? "" : cur)), ms);
  };
  const [loadOpen, setLoadOpen] = useState(false);
  const [dealSearch, setDealSearch] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const afterSaveRef = useRef(null);
  const [photosUrl, setPhotosUrlRaw] = useState("");
  // ---- v150: which deal an action belongs to ----
  // Every deal opened or started gets a token (dealTokOf). What takes time (a save, an upload, a reading by Claude, a
  // lookup, an email for signature) belongs to the deal it began in: the functions of a render write through the
  // setters below, tied to the deal that render showed. When another deal is on screen by the time it ends, its result
  // goes to its own deal's file (lateWrite) and the deal on screen isn't touched.
  const dealTokRef = useRef(null);
  if (!dealTokRef.current) dealTokRef.current = dealTokOf(null, "");
  const dealTok = dealTokRef.current;
  const lateRef = useRef(null);
  if (!dealTok.set) {
    const tok = dealTok;
    const live = () => dealTokRef.current === tok || (!!tok.id && dealTokRef.current.id === tok.id);
    const to = (k, set) => (fn) => (live() ? set(fn) : lateRef.current(tok, k, fn));
    tok.live = live;
    tok.set = { mgmt: to("mgmt", setMgmtRaw), actuals: to("actuals", setActualsRaw), photosUrl: to("photosUrl", setPhotosUrlRaw) };
  }
  const setMgmt = dealTok.set.mgmt,
    setActuals = dealTok.set.actuals,
    setPhotosUrl = dealTok.set.photosUrl;
  // the deal on its way from Drive ({ name }), and the open deal found in Drive's trash or gone from Drive ({ id, … })
  const [opening, setOpening] = useState(null);
  const openSeq = useRef(0);
  const [gone, setGone] = useState(null);
  const goneRef = useRef(null);
  goneRef.current = gone;
  const [gradeHover, setGradeHover] = useState(false);
  const [driveLoading, setDriveLoading] = useState(false);
  const [autoSave, setAutoSave] = useState({ status: "idle" }); // idle | saving | saved | error | conflict | exists
  const fileIdMap = useRef({});
  const pendingSave = useRef(false);
  const saveSettings = (form, opts = {}) => {
    const s = withBuiltIns({ ...settings, ...form });
    const authChanged = s.clientId !== settings.clientId || s.folderId !== settings.folderId;
    persistSettings(s);
    setShowSettings(false);
    if (opts.share && accessToken && s.folderId && !authChanged) shareTeamKeys(s);
    if (!authChanged) return; // e.g. only the Maps or Anthropic key changed — stay connected
    clearStoredToken();
    setAccessToken(null);
    setUserEmail(null);
    try {
      localStorage.removeItem("kappa_user_email");
    } catch {}
    setDriveFiles([]);
  };
  const tokenRef = useRef({ exp: (readStoredToken(settings.clientId) || {}).exp || 0, inflight: null, connecting: null });
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;
  const userEmailRef = useRef(userEmail);
  userEmailRef.current = userEmail;
  const dropToken = () => {
    tokenRef.current.exp = 0;
    clearStoredToken();
    setAccessToken(null);
  };
  // One token request at a time: a click that renews and a Connect button pressed together share it.
  // v94: with a stay-signed-in session, the token is renewed by Kappa's sign-in service: no window, no click
  // (silent: never open a window). Without one, a click opens Google's page: the stay-signed-in one when the
  // service is set up, else Google's hour-long sign-in as before (the browser allows a window only from a click).
  const stayReadyRef = useRef(null);
  const took = (token, expiresIn, email) => {
    const exp = Date.now() + (Number(expiresIn) || 3599) * 1000;
    tokenRef.current.exp = exp;
    storeToken(settings.clientId, token, exp);
    setAccessToken(token);
    accessTokenRef.current = token;
    if (email) {
      setUserEmail(email);
      userEmailRef.current = email;
      try {
        localStorage.setItem("kappa_user_email", email);
      } catch {}
    }
    return token;
  };
  const gisToken = () =>
    new Promise((resolve, reject) => {
      if (!window.google || !google.accounts || !google.accounts.oauth2) return reject(new Error("Google script not loaded"));
      const hint = userEmailRef.current || undefined;
      const tc = google.accounts.oauth2.initTokenClient({
        client_id: settings.clientId,
        scope: DRIVE_SCOPES,
        login_hint: hint,
        hint,
        callback: (resp) => {
          if (resp.error) {
            reject(new Error(resp.error));
            return;
          }
          resolve(took(resp.access_token, resp.expires_in));
        },
        error_callback: (err) => reject(new Error(err && err.type === "popup_failed_to_open" ? "popup_blocked" : (err && err.type) || "auth_failed")),
      });
      tc.requestAccessToken({ prompt: "" });
    });
  // Google's stay-signed-in page (opened now, while the click lets the browser open a window), then the code is
  // traded at the service for the token; the device keeps the session key
  const stayToken = () => {
    const r = tokenRef.current;
    if (r.cancelPopup) r.cancelPopup(); // a second click: start over (the first window may have been closed)
    const key = stayRand(32);
    const pop = stayPopup(settings.clientId, userEmailRef.current || "");
    r.cancelPopup = pop.cancel;
    return pop.promise
      .then((code) => stayCall({ action: "exchange", code, session: key, device: String(navigator.userAgent || "").slice(0, 160) }))
      .then((j) => {
        if (!j.ok || !j.access_token) {
          const e = new Error(
            j.error === "not_kappa" ? "Sign in with your Kappa (kappainv.com) Google account" : j.error === "no_refresh_token" ? "Google didn't give a lasting sign-in. Try again." : "The sign-in service couldn't sign you in (" + (j.error || "error") + ")",
          );
          throw e;
        }
        writeStay({ key, email: j.email || "", since: new Date().toISOString() });
        return took(j.access_token, j.expires_in, j.email);
      })
      .finally(() => r.cancelPopup === pop.cancel && (r.cancelPopup = null));
  };
  const requestToken = (opts) => {
    const silent = !!(opts && opts.silent);
    const r = tokenRef.current;
    // a window already open from this click is shared (the click listener and the button); a later click starts
    // over (the first window may have been closed)
    const again = () => r.inflightPopup && !silent && Date.now() - (r.popupAt || 0) > 1500;
    if (r.inflight && !again()) return r.inflight;
    if (!settings.clientId) return Promise.reject(new Error("No client ID configured"));
    const stay = readStay();
    let p, popup = false;
    if (stay) {
      p = stayCall({ action: "refresh", session: stay.key }).then((j) => {
        if (j.ok && j.access_token) return took(j.access_token, j.expires_in, j.email);
        // the lasting permission was withdrawn (signed out elsewhere, removed in Google): sign in again
        if (j.error === "signin_required") writeStay(null);
        throw new Error("signin_needed");
      });
    } else if (silent) p = Promise.reject(new Error("signin_needed"));
    else {
      popup = true;
      r.popupAt = Date.now();
      p = stayReadyRef.current ? stayToken() : gisToken();
    }
    r.inflight = p;
    r.inflightPopup = popup;
    p.then(
      () => r.inflight === p && ((r.inflight = null), (r.inflightPopup = false)),
      () => r.inflight === p && ((r.inflight = null), (r.inflightPopup = false)),
    );
    return p;
  };
  const getFreshToken = requestToken;
  const withAuthRetry = async (action, token) => {
    let tok = token || accessTokenRef.current;
    const r = tokenRef.current;
    // a renewal is already under way (e.g. started by this click): wait for it
    if (!token && r.inflight) tok = await r.inflight.catch(() => tok);
    try {
      return await action(tok);
    } catch (err) {
      if (err && err.status === 401) {
        let fresh;
        try {
          fresh = await requestToken();
        } catch (e) {
          dropToken();
          throw new Error("Google sign-in expired. Click anywhere to reconnect.");
        }
        return await action(fresh);
      }
      throw err;
    }
  };
  // Take the team's keys from the team file. A key this browser got from the team (or doesn't have)
  // follows the team's; a key someone typed in themselves stays theirs. Returns true if a key changed.
  const applyTeam = (content, meta) => {
    const s = { ...settingsRef.current };
    const last = s.teamKeys || {};
    let changed = false;
    TEAM_KEYS.forEach((k) => {
      const tv = String((content && content[k]) || "").trim();
      if (!tv) return;
      if (!s[k] || s[k] === last[k]) {
        if (s[k] !== tv) changed = true;
        s[k] = tv;
      }
    });
    s.teamKeys = teamKeysOf(content);
    if (content && content.liens && typeof content.liens === "object") s.lienCfg = content.liens;
    s.teamSync = meta.modifiedTime;
    if (!s.folderId) {
      s.folderId = String(content.folderId || "").trim() || (meta.parents || [])[0];
      changed = true;
    }
    persistSettings(withBuiltIns(s));
    setTeamFile({ id: meta.id, modifiedTime: meta.modifiedTime, by: meta.lastModifyingUser ? meta.lastModifyingUser.displayName || meta.lastModifyingUser.emailAddress : "" });
    return changed;
  };
  // v151: quiet: an open dashboard keeping up by itself. It only uses the sign-in it has (it never asks Google for another,
  // which could open a window), changes nothing on screen when nothing changed, and steps aside for a save
  const listSeqRef = useRef(0); // the last read of the list that started
  const listAtRef = useRef(0); // when the list was last read
  // v157: how the last read of the deals' folder went: at = when it last worked, err = why it didn't, n = how many times
  // in a row
  const [listState, setListState] = useState({ at: 0, err: "", n: 0, quiet: false, busy: false });
  const saveCountRef = useRef(0); // deals written since the page opened
  const refreshFiles = async (token, quiet) => {
    if (!settingsRef.current.folderId) return;
    const seq = ++listSeqRef.current;
    const saves = saveCountRef.current;
    setListState((s) => (s.err ? { ...s, busy: true } : s));
    try {
      const all = quiet ? await driveList(token, settingsRef.current.folderId) : await withAuthRetry((tok) => driveList(tok, settingsRef.current.folderId), token);
      if (quiet && (seq !== listSeqRef.current || savingRef.current || saves !== saveCountRef.current)) return;
      const team = all.find((f) => f.name === TEAM_FILE);
      const files = all.filter((f) => f.name !== TEAM_FILE && f.name !== CONTACTS_FILE);
      const dirF = all.find((f) => f.name === CONTACTS_FILE);
      const cur = directoryRef.current;
      if (!dirF) {
        if (cur && cur.id) setDirectory({ id: null, mt: null, contacts: [] }); // removed from the folder
        else if (!cur) setDirectory({ id: null, mt: null, contacts: [] });
        setDirFresh(true);
      } else if (!cur || cur.id !== dirF.id || cur.mt !== dirF.modifiedTime) {
        try {
          const content = await withAuthRetry((tok) => driveRead(tok, dirF.id), token);
          setDirectory({ id: dirF.id, mt: dirF.modifiedTime, contacts: (content && Array.isArray(content.contacts) ? content.contacts : []).filter((c) => c && c.id), log: (content && Array.isArray(content.log) && content.log) || [] });
          setDirFresh(true);
        } catch (e) {
          console.error(e);
        }
      } else setDirFresh(true);
      if (!team) setTeamFile(null);
      else if (team.modifiedTime === settingsRef.current.teamSync)
        setTeamFile({ id: team.id, modifiedTime: team.modifiedTime, by: team.lastModifyingUser ? team.lastModifyingUser.displayName || team.lastModifyingUser.emailAddress : "" });
      else {
        try {
          const content = await withAuthRetry((tok) => driveRead(tok, team.id), token);
          if (applyTeam(content, team)) {
            setDriveMsg("✓ Team keys updated");
            clearMsgLater(2500);
          }
        } catch (e) {
          console.error(e);
        }
      }
      const key = (f) => [f.id, f.name, f.modifiedTime, f.lastModifyingUser ? f.lastModifyingUser.displayName || f.lastModifyingUser.emailAddress : ""].join("|");
      setDriveFiles((cur) => (quiet && cur.length === files.length && cur.every((f, i) => key(f) === key(files[i])) ? cur : files));
      const m = {};
      files.forEach((f) => {
        m[f.name] = f.id;
      });
      fileIdMap.current = m;
      listAtRef.current = Date.now();
      setListState((s) => (s.err || s.busy || !s.at || Date.now() - s.at > 60000 ? { at: Date.now(), err: "", n: 0, quiet: false, busy: false } : s));
    } catch (e) {
      if (!quiet) console.error(e);
      // (a sign-in that ran out is renewed on its own way, and has its own words)
      if (quiet && e.status === 401) return void setListState((s) => ({ ...s, busy: false }));
      setListState((s) => ({ ...s, err: driveSays(e), n: s.n + 1, quiet: !!quiet, busy: false }));
    }
  };
  // v157: a list that couldn't be read is read again: after 5 seconds, then 10, 20, 40 and every minute, and as soon as
  // the internet is back (an unsaved deal is saved then too)
  useEffect(() => {
    if (!listState.err || !accessToken) return;
    const again = () => accessTokenRef.current && refreshFiles(accessTokenRef.current, true);
    const id = setTimeout(again, Math.min(60000, 5000 * Math.pow(2, Math.max(0, listState.n - 1))) * ((typeof window !== "undefined" && window.__DB_RETRY) || 1));
    window.addEventListener("online", again);
    return () => {
      clearTimeout(id);
      window.removeEventListener("online", again);
    };
  }, [listState.err, listState.n, accessToken]);
  useEffect(() => {
    const h = () => setRetryTick((t) => t + 1);
    window.addEventListener("online", h);
    return () => window.removeEventListener("online", h);
  }, []);
  const afterConnect = async (token) => {
    try {
      const info = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).then((r) => r.json());
      setUserEmail(info.email);
      userEmailRef.current = info.email;
      try {
        localStorage.setItem("kappa_user_email", info.email || "");
      } catch {}
      if (!settingsRef.current.folderId) await findTeamFolder(token); // says what it found
      else {
        await refreshFiles(token);
        setDriveMsg("✓ Connected");
        clearMsgLater(2000);
      }
    } catch (e) {
      setDriveMsg("❌ " + e.message);
    }
    if (pendingSave.current) {
      pendingSave.current = false;
      const cb = afterSaveRef.current;
      afterSaveRef.current = null;
      await doSave(token, { cb });
    }
  };
  // Connect (or reconnect) once, however many clicks ask for it. silent: only with a stay-signed-in session.
  const connect = (opts) => {
    const r = tokenRef.current;
    if (r.connecting && !(r.inflightPopup && !(opts && opts.silent) && Date.now() - (r.popupAt || 0) > 1500)) return r.connecting;
    const p = requestToken(opts).then(async (tok) => {
      await afterConnect(tok);
      return tok;
    });
    r.connecting = p;
    p.then(
      () => (r.connecting = null),
      () => (r.connecting = null),
    );
    return p;
  };
  const signIn = () => {
    if (!settings.clientId) {
      setDriveMsg("⚠ Configure settings first");
      clearMsgLater(3000);
      return;
    }
    if (!window.google && !stayReadyRef.current && !readStay()) {
      setDriveMsg("⚠ Google script not loaded");
      clearMsgLater(3000);
      return;
    }
    connect().catch((e) => {
      if (e.message === "cancelled") return; // a second click started over
      setDriveMsg(e.message === "popup_blocked" ? "⚠ The browser blocked Google's sign-in window. Allow pop-ups for this site and try again." : "❌ " + e.message);
      pendingSave.current = false;
      afterSaveRef.current = null;
    });
  };
  // A team member's first sign-in: the team settings file shared with them points to the deals folder
  // and carries the keys, so there's nothing to type.
  const findTeamFolder = async (token) => {
    setTeamSetup({ status: "searching" });
    const useFolder = async (folderId) => {
      persistSettings(withBuiltIns({ ...settingsRef.current, folderId }));
      setTeamSetup(null);
      await refreshFiles(token); // the folder's listing brings the team file, and with it the keys
      const ok = !!settingsRef.current.teamSync;
      setDriveMsg(ok ? "✓ Kappa team settings loaded" : "✓ Deals folder found. The team keys aren't shared yet: Arie shares them from Settings");
      setTimeout(() => setDriveMsg(""), ok ? 3000 : 8000);
    };
    try {
      // 1. an invite link: open that folder directly
      const invite = pendingInvite();
      if (invite) {
        try {
          await withAuthRetry((tok) => driveGetMeta(tok, invite), token);
        } catch (e) {
          if (e.status === 404 || e.status === 403) return setTeamSetup({ status: "noaccess" });
          throw e;
        }
        try {
          localStorage.removeItem(INVITE_KEY);
        } catch (e) {}
        return await useFolder(invite);
      }
      // 2. the team settings file shared with this account
      const meta = await withAuthRetry((tok) => driveFindTeamFile(tok), token);
      if (meta) {
        const content = await withAuthRetry((tok) => driveRead(tok, meta.id), token);
        applyTeam(content, meta);
        setTeamSetup(null);
        await refreshFiles(token);
        setDriveMsg("✓ Kappa team settings loaded");
        clearMsgLater(3000);
        return;
      }
      // 3. Kappa deals shared with this account
      const folder = await withAuthRetry((tok) => driveFindDealsFolder(tok), token);
      if (folder) return await useFolder(folder);
      setTeamSetup({ status: "notfound" });
    } catch (e) {
      console.error(e);
      setTeamSetup({ status: "error", msg: e.message });
    }
  };
  // Share this browser's Maps and Anthropic keys with the team: written to the team file in the deals folder.
  const shareTeamKeys = async (s) => {
    const data = {
      kind: "deal-breaker-team-settings",
      v: 1,
      note: "Read by Deal Breaker: team members get these keys when they connect Google. Anyone with access to this folder can read them.",
      folderId: s.folderId,
      ...teamKeysOf(s),
      ...(s.lienCfg ? { liens: s.lienCfg } : {}),
      updatedBy: userEmailRef.current || "",
      updatedAt: new Date().toISOString(),
    };
    try {
      const res = await withAuthRetry(async (tok) => {
        if (teamFile && teamFile.id) {
          try {
            return await driveUpdateFull(tok, teamFile.id, data, { name: TEAM_FILE });
          } catch (e) {
            if (e.status !== 404) throw e;
          }
        }
        return driveCreate(tok, s.folderId, TEAM_FILE, data, { dbTeam: "1" });
      });
      persistSettings({ ...settingsRef.current, teamKeys: teamKeysOf(data), teamSync: res.modifiedTime });
      setTeamFile({ id: res.id, modifiedTime: res.modifiedTime, by: userEmailRef.current || "" });
      setDriveMsg("✓ Keys shared with the Kappa team");
      clearMsgLater(3000);
    } catch (e) {
      setDriveMsg("❌ Couldn't share the keys with the team: " + e.message);
    }
  };
  // The contacts directory: read the latest copy, apply the change, write it back (two people may edit it)
  const saveDirectory = async (mutate, opts) => {
    const s = settingsRef.current;
    if (!s.folderId || !accessToken) throw new Error("connect Google first");
    return withAuthRetry(async (tok) => {
      let cur = directoryRef.current;
      let id = cur && cur.id;
      if (!id) {
        const all = await driveList(tok, s.folderId);
        const f = all.find((x) => x.name === CONTACTS_FILE);
        if (f) id = f.id;
      }
      let base = (cur && cur.contacts) || [];
      let baseLog = (cur && cur.log) || [];
      let under = [];
      if (id) {
        try {
          const latest = await driveRead(tok, id);
          under = savesIn(latest, latest && latest.updatedAt);
          base = latest && Array.isArray(latest.contacts) ? latest.contacts.filter((c) => c && c.id) : [];
          baseLog = (latest && Array.isArray(latest.log) && latest.log) || [];
        } catch (e) {
          if (e.status !== 404) throw e;
          id = null;
        }
      }
      const next = mutate(base);
      // v87: who changed which contact, in the file's own log (for the Activity screen)
      const log = logChanges(baseLog, dirChanges(base, next), { email: userEmailRef.current || "" }).slice(0, 500);
      const sid = uid();
      const data = {
        kind: "deal-breaker-contacts",
        saves: savesWith(sid, [], under),
        v: 1,
        note: "The Kappa team's contacts, read and written by Deal Breaker (Contacts).",
        contacts: next,
        log,
        updatedBy: userEmailRef.current || "",
        updatedAt: new Date().toISOString(),
      };
      const res = id ? await driveUpdateFull(tok, id, data, { name: CONTACTS_FILE }) : await driveCreate(tok, s.folderId, CONTACTS_FILE, data, { dbContacts: "1" });
      const d = { id: res.id, mt: res.modifiedTime, contacts: next, log };
      setDirectory(d);
      setDirFresh(true);
      if (id && under.length) confirmDirectory({ id, sid, prev: under[0], base, next, mt: res.modifiedTime });
      // v147: Undo puts back only what this change did to the team's contacts (someone else's edits since stay)
      if (!(opts && opts.noHist)) {
        const ch = dirChanges(base, next);
        if (ch.length)
          histPush({
            label: ch.length === 1 ? ch[0].text : `${ch[0].text}, and ${ch.length - 1} more`,
            undo: () => saveDirectory((cur) => undoList(next, base, cur), { noHist: true }),
            redo: () => saveDirectory((cur) => undoList(base, next, cur), { noHist: true }),
          });
      }
      return d;
    });
  };
  // v158: the same look after a save of the team's contacts: a change that another save covered is made again
  const confirmDirectory = (w, n = 0) => {
    if (n >= LOOKS.length) return;
    setTimeout(async () => {
      try {
        const tok = accessTokenRef.current;
        const meta = tok ? await driveGetMeta(tok, w.id) : null;
        if (meta && meta.trashed) return;
        if (meta && meta.modifiedTime !== w.mt) {
          const latest = await driveRead(tok, w.id);
          if (saveLost([{ id: w.sid, prev: w.prev, base: true }], latest)) await saveDirectory((cur) => undoList(w.base, w.next, cur), { noHist: true });
          return;
        }
      } catch (e) {}
      confirmDirectory(w, n + 1);
    }, lookIn(n));
  };
  // a contact added on a deal joins the directory too, unless it's already there
  // v106: someone already in the team's contacts in another role gets this one too (Mike, the agent, is also our contractor)
  const addToDirectory = (c) => {
    if (!c || !(c.name || c.company) || !accessToken || !settingsRef.current.folderId) return;
    const roles = ctRoles(c);
    // v150: the contact on the deal is linked to its card right here (it used to be when the deal was next opened)
    const link = (cards) =>
      setMgmt((mm) => {
        const list = mm.contacts || [];
        const idOf = (x) => (cards.find((y) => ctMatch(y, x) && ctSame(y, x)) || {}).id;
        const n = list.map((x) => (!x.dirId && ctMatch(x, c) && idOf(x) ? { ...x, dirId: idOf(x) } : x));
        return n.some((x, k) => x !== list[k]) ? { ...mm, contacts: n } : mm;
      });
    const ex = ((directoryRef.current && directoryRef.current.contacts) || []).find((x) => ctMatch(x, c));
    if (ex && roles.every((r) => ctHas(ex, r))) return void link([ex]);
    saveDirectory((cur) => {
      const i = cur.findIndex((x) => ctMatch(x, c));
      if (i < 0) return [...cur, ctWithRoles({ name: c.name || "", company: c.company || "", phone: c.phone || "", email: c.email || "", notes: "", id: uid(), addedAt: new Date().toISOString() }, roles)];
      return cur.map((x, k) => (k === i ? ctWithRoles(x, [...ctRoles(x), ...roles]) : x));
    })
      .then((d) => link(d.contacts))
      .catch((e) => setDriveMsg("❌ The contact is on the deal, but couldn't be added to the team's contacts (" + e.message + ")"));
  };
  // Lien waiver settings (the signing service, the defaults): kept in this browser and in the team settings file,
  // next to the team's keys (which are left as the team has them)
  const saveLienCfg = async (cfg) => {
    const s = { ...settingsRef.current, lienCfg: cfg };
    persistSettings(s);
    if (!s.folderId || !accessToken) return;
    const tk = s.teamKeys || {};
    const data = {
      kind: "deal-breaker-team-settings",
      v: 1,
      note: "Read by Deal Breaker: team members get these keys when they connect Google. Anyone with access to this folder can read them.",
      folderId: s.folderId,
      ...teamKeysOf(tk),
      liens: cfg,
      updatedBy: userEmailRef.current || "",
      updatedAt: new Date().toISOString(),
    };
    try {
      const res = await withAuthRetry(async (tok) => {
        if (teamFile && teamFile.id) {
          try {
            return await driveUpdateFull(tok, teamFile.id, data, { name: TEAM_FILE });
          } catch (e) {
            if (e.status !== 404) throw e;
          }
        }
        return driveCreate(tok, s.folderId, TEAM_FILE, data, { dbTeam: "1" });
      });
      persistSettings({ ...settingsRef.current, teamSync: res.modifiedTime });
      setTeamFile({ id: res.id, modifiedTime: res.modifiedTime, by: userEmailRef.current || "" });
      setDriveMsg("✓ Lien waiver settings saved for the team");
      clearMsgLater(3000);
    } catch (e) {
      setDriveMsg("❌ Saved in this browser only: couldn't update the team settings file (" + e.message + ")");
    }
  };
  // signed lien waivers go to the deals folder, like the other documents
  const lienUpload = (file) =>
    withAuthRetry(async (tok) => {
      const r = await driveUploadFile(tok, settings.folderId, file);
      if (dealTok.live()) histUploaded([r.id]);
      return { driveFileId: r.id, name: r.name, mimeType: r.mimeType };
    });
  // v147: to Drive's trash (it used to be deleted for good), so Undo can bring it back
  const lienRemove = (id) =>
    withAuthRetry((tok) => driveTrash(tok, id))
      .then(() => dealTok.live() && histFx({ undo: () => histTrash([id], false), redo: () => histTrash([id], true) }))
      .catch(() => {});
  // A token saved by an earlier page load: load the deal list straight away. v94: none (or it ran out) but this
  // device stays signed in: a new one from the sign-in service, with no window.
  useEffect(() => {
    stayHealth().then((ok) => (stayReadyRef.current = ok));
    if (!accessToken) {
      if (readStay() && settings.clientId) connect({ silent: true }).catch(() => {});
      return;
    }
    if (settings.folderId) refreshFiles(accessToken);
    else findTeamFolder(accessToken);
  }, []);
  // v94: a device that stays signed in renews the token a few minutes before the hour is up, and when the app
  // comes back on screen (after the computer slept), with no window and no click
  useEffect(() => {
    const tick = () => {
      if (!readStay() || !settingsRef.current.clientId) return;
      const r = tokenRef.current;
      if (r.inflight || r.connecting) return;
      if (!accessTokenRef.current) connect({ silent: true }).catch(() => {});
      else if (r.exp - Date.now() < 5 * 60 * 1000) requestToken({ silent: true }).catch(() => {});
    };
    const iv = setInterval(tick, 60 * 1000);
    const vis = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);
  // v94: sign out of Google on this device: the service forgets it and Google withdraws the lasting permission
  const signOut = async () => {
    const stay = readStay();
    writeStay(null);
    if (stay) stayCall({ action: "signout", session: stay.key }).catch(() => {});
    dropToken();
    setUserEmail(null);
    userEmailRef.current = null;
    try {
      localStorage.removeItem("kappa_user_email");
    } catch {}
    setDriveFiles([]);
    setShowSettings(false);
    setDriveMsg("Signed out of Google on this device");
    clearMsgLater(3000);
  };
  // v94: a device connected the old way (an hour at a time) moves to staying signed in: one sign-in on Google's page
  const stayNow = () => {
    setShowSettings(false);
    connect()
      .then(() => {
        setDriveMsg(readStay() ? "✓ This device stays signed in to Google" : "✓ Connected");
        clearMsgLater(3000);
      })
      .catch((e) => {
        setDriveMsg(e.message === "popup_blocked" ? "⚠ The browser blocked Google's sign-in window. Allow pop-ups for this site and try again." : "❌ " + e.message);
      });
  };
  // Renew on the user's click: when the hour is nearly up, or after it ran out for someone who was
  // connected before. A click is the only moment the browser lets Google open its window.
  const clickRenewRef = useRef(null);
  clickRenewRef.current = (e) => {
    if (!settings.clientId || showSettings) return;
    const r = tokenRef.current;
    if (r.inflight || r.connecting) return;
    // v94: a device that stays signed in renews by itself: never a window for it
    if (readStay()) {
      if (!accessTokenRef.current) connect({ silent: true }).catch(() => {});
      return;
    }
    if (!stayReadyRef.current && (!window.google || !google.accounts)) return;
    const left = r.exp - Date.now();
    if (accessTokenRef.current) {
      if (r.exp && left < 10 * 60 * 1000) requestToken().catch(() => (left <= 0 ? dropToken() : null));
    } else if (userEmailRef.current && !(e.target && e.target.closest && e.target.closest("[data-no-autoconnect]"))) {
      connect().catch(() => {});
    }
  };
  useEffect(() => {
    const h = (e) => clickRenewRef.current && clickRenewRef.current(e);
    window.addEventListener("click", h, true);
    return () => window.removeEventListener("click", h, true);
  }, []);
  // v157: another deal at the same house, its address written another way
  const twinOf = (name, ownId) => {
    const a = name.replace(/\.json$/i, "");
    const f = Object.entries(fileIdMap.current).find(([n, id]) => id !== ownId && slSameAt(a, n.replace(/\.json$/i, "")));
    return f ? f[1] : null;
  };
  // Save with conflict protection: never silently overwrite a deal someone else saved after we
  // opened it, or a different deal that already uses this address. Renaming the address renames
  // the Drive file instead of leaving a duplicate behind.
  const doSave = async (token, opts = {}) => {
    const cb = typeof opts.cb === "function" ? opts.cb : null;
    const auto = !!opts.auto; // autosave: quiet, no toast, no full list reload
    if (!address.trim()) {
      if (!auto) {
        setDriveMsg("⚠ Enter address first");
        clearMsgLater(3000);
      }
      return false;
    }
    // v150: the values here are those of the deal this render showed; if another one is on screen by now, it isn't theirs
    const own = dealTok;
    const here = () => dealTokRef.current === own;
    if (!here() || goneRef.current) return false;
    const savedKey = dealKey;
    const before = loadedRef.current ? { ...loadedRef.current } : null;
    const chain = chainRef.current,
      trail = trailRef.current;
    if (auto) setAutoSave({ status: "saving" });
    else setDriveLoading(true);
    const name = fileNameFor(address);
    try {
      const data0 = getState();
      const me = { email: userEmailRef.current || userEmail || "" };
      // v87: the version this deal was loaded or last saved as — what both editors started from
      const base = before && before.id ? baseDataRef.current : null;
      // v87: what this save changes goes in the activity log (one entry per editing session)
      const ch = base ? logUntold(dealChanges(base, data0), base, data0) : []; // v157: not what a line of its own already tells
      const data = ch.length ? { ...data0, mgmt: { ...data0.mgmt, log: logChanges(data0.mgmt.log, ch, me) } } : data0;
      const result = await withAuthRetry(async (tok) => {
        const loaded = before;
        let out = data;
        let mergedBy = null;
        let under = { saves: savesIn({ saves: trail }, loaded && loaded.modifiedTime), base }; // the version this save goes on
        const targetId = loaded && loaded.id ? loaded.id : null;
        // v157: the same house written another way ("Ave" and "Avenue", "IN" and "Indiana") is that house too
        const sameNameId = fileIdMap.current[name] || twinOf(name, targetId);
        // v150: a deal is always saved to its own file. Only a new deal, or one whose address was just changed, is
        // stopped at another deal's address, and what it's offered is to keep both, never to write over the other one.
        const newName = !targetId || loaded.name !== name;
        if (newName && !opts.keepBoth && sameNameId && sameNameId !== targetId) {
          const meta = await driveGetMeta(tok, sameNameId);
          return { conflict: { type: "exists", meta, name: meta.name || name, typed: name, saved: !!targetId } };
        }
        if (targetId) {
          let meta = null;
          try {
            meta = await driveGetMeta(tok, targetId);
          } catch (e) {
            if (e.status !== 404) throw e;
          }
          // v150: deleted meanwhile (here or by a teammate): a file in the trash still takes saves, so nothing is written
          // and the deal says so, with a way back
          if (!meta || meta.trashed) return { gone: { id: targetId, name: loaded.name || name, missing: !meta } };
          if (loaded.modifiedTime && meta.modifiedTime !== loaded.modifiedTime) {
            // v87: someone else saved this deal meanwhile → merge their changes with ours (no prompt); where both
            // changed the same value, ours is the later save and stays, and the log says so
            const theirs = await driveRead(tok, targetId);
            learnName(meta.lastModifyingUser);
            // v158: their version may have been written over my last save, without it: then both started from the one before
            const m = mergeDeal(saveLost(chain, theirs) || base, data, theirs);
            out = m.data;
            under = { saves: savesIn(theirs, meta.modifiedTime), base: theirs, theirs: true };
            mergedBy = (meta.lastModifyingUser && meta.lastModifyingUser.emailAddress) || "someone";
            if (m.clashes.length) out = { ...out, mgmt: { ...out.mgmt, log: [syncClashEntry(m.clashes, mergedBy, me, teamNamesRef.current), ...(out.mgmt.log || [])] } };
          }
        }
        const sum = summarizeDeal(out);
        // v157: the address is part of what was merged: when the other person changed it, the file keeps their new name
        // (the next save here used to put the old one back)
        const as = mergedBy && String(out.address || "").trim() ? fileNameFor(out.address) : name;
        const sid = uid();
        const saves = savesWith(sid, chain.map((x) => x.id), targetId ? under.saves : []);
        const full = { ...out, saves };
        const res = targetId
          ? await driveUpdateFull(tok, targetId, full, { name: as, appProperties: summaryToProps(sum, false) || { sv: null } })
          : await driveCreate(tok, settings.folderId, name, full, summaryToProps(sum, true) || undefined);
        const step = targetId ? [{ id: sid, prev: under.saves[0], base: under.base, at: Date.now() }, ...(under.theirs ? [] : chain)].slice(0, 8) : [];
        return { res, tok, out, sum, mergedBy, as, saves, step };
      }, token);
      if (result.gone) {
        if (here()) {
          setGone(result.gone);
          setAutoSave({ status: "idle" });
        }
        return false;
      }
      if (result.conflict) {
        if (!here()) return false;
        // autosave: another deal already has this address → just say so (no popup on every pause in typing)
        if (auto) {
          setAutoSave({ status: "exists", key: savedKey, name });
          return false;
        }
        setConflict({ ...result.conflict, cb });
        return false;
      }
      const res = result.res;
      const written = result.out;
      const sum = result.sum;
      const as = result.as;
      if (before && before.name && before.name !== as && fileIdMap.current[before.name] === res.id) delete fileIdMap.current[before.name];
      own.id = res.id;
      own.name = as;
      if (here()) {
        loadedRef.current = { id: res.id, name: as, modifiedTime: res.modifiedTime };
        baseDataRef.current = written;
        trailRef.current = result.saves;
        chainRef.current = result.step;
        lookAgain();
      } else confirmSave({ fid: res.id, chain: result.step, out: written, mt: res.modifiedTime });
      fileIdMap.current[as] = res.id;
      summaryCacheRef.current[res.id] = { modifiedTime: res.modifiedTime, sum };
      saveSummaryCache(summaryCacheRef.current);
      setSummaries((s) => ({ ...s, [res.id]: sum }));
      taskIndexPut({ id: res.id, name: as }, written, res.modifiedTime);
      ledgerIndexPut({ id: res.id, name: as }, written, res.modifiedTime);
      // a new or renamed file changes the deal list; a plain update only changes this deal's entry
      if (!auto || !before || before.id !== res.id || before.name !== as) await refreshFiles(result.tok);
      else setDriveFiles((fs) => fs.map((f) => (f.id === res.id ? { ...f, name: as, modifiedTime: res.modifiedTime } : f)));
      // v150: another deal was opened while this one was being saved: it's in its own file, and what's on screen stays
      if (!here()) return true;
      if (written === data0) setBaseline(savedKey);
      else {
        // v87: what was written has more than the screen (the log line, the other person's changes): show it. If
        // something was typed while saving, it's kept on top and saved next.
        const now = getStateRef.current();
        if (syncSame({ ...now, savedAt: 0, savedBy: 0 }, { ...data0, savedAt: 0, savedBy: 0 })) {
          applyState(written);
          rebaseRef.current = true;
          markClean();
        } else applyState(mergeDeal(data0, now, written).data);
      }
      if (result.mergedBy && result.mergedBy !== me.email) {
        const note = `↻ Merged with ${whoName(result.mergedBy, teamNamesRef.current)}'s changes`;
        setDriveMsg(note);
        setTimeout(() => setDriveMsg((m) => (m === note ? "" : m)), 3500);
      }
      if (auto) setAutoSave({ status: "saved", at: Date.now() });
      else {
        setAutoSave({ status: "saved", at: Date.now() });
        setDriveMsg("✓ Saved to Drive");
        clearMsgLater(2500);
      }
      if (cb) cb(result.tok);
      return true;
    } catch (e) {
      const why = driveSays(e);
      if (!here()) setDriveMsg(`❌ The last change to ${name.replace(/\.json$/i, "")} wasn't saved: ${why}`);
      else if (auto) setAutoSave({ status: "error", msg: why });
      else setDriveMsg(e.message.includes("expired") ? "❌ " + e.message : `❌ Not saved: ${why}. What you typed is still here, try Save deal again`);
      return false;
    } finally {
      if (!auto) setDriveLoading(false);
    }
  };
  const resetFields = () => {
    setAddress("");
    setSqft(0);
    setHoldMonths(0);
    setArv(0);
    setYearBuilt(0);
    setPurchase(0);
    setRepairs(DEFAULT_REPAIRS);
    setUseRepairBuilder(false);
    setManualRepair(0);
    setLoanOnPurchasePct(0.8);
    setLoanOnRehabPct(1.0);
    setIntRatePurchase(0.18);
    setIntRateRehab(0.16);
    setPoints(0);
    setInvestorAmount(0);
    setInvestorAuto(true);
    setInvestorRate(0.09);
    setTaxAnnual(0);
    setInsMonthly(120);
    setUtilGas(75);
    setUtilWater(75);
    setUtilElec(50);
    setHoaMonthly(0);
    setMiscHold(0);
    setBuyTxn(
      dTxn({
        escrow: {
          on: true,
          val: 1200,
        },
        transfer: {
          on: true,
          val: 0.45,
        },
      }),
    );
    setSellTxn(
      dTxn({
        escrow: {
          on: true,
          val: 1500,
        },
        realtor: {
          on: true,
          val: 6,
        },
        transfer: {
          on: true,
          val: 0.4,
        },
        staging: {
          on: true,
          val: 1500,
        },
      }),
    );
    setActualsRaw([]);
    setActualSale(0);
    setCmaFiles([]);
    setPhotosUrlRaw("");
    setAnalysisDate(todayISO());
    setStage("analyzing");
    setStageHistory([]);
    setUwBaseline(null);
    setMgmtRaw(emptyMgmt());
    setRehabFunding(DEFAULTS.rehabFunding);
    setPurchaseLender(DEFAULTS.purchaseLender);
    setDrawCount(DEFAULTS.drawCount);
    setDrawMonths(DEFAULTS.drawMonths);
    setDrawFee(DEFAULTS.drawFee);
    setPm(DEFAULTS.pm);
  };
  const clearDeal = () => {
    openSeq.current++; // a deal still on its way from Drive isn't put over this one
    setOpening(null);
    leaveSaves();
    resetFields();
    histReset();
    loadedRef.current = null;
    baseDataRef.current = null;
    dealTokRef.current = dealTokOf(null, "");
    closeDealWindows();
    markClean();
  };
  const resetDeal = () => {
    clearDeal();
    setView("deal");
    setMode("underwrite");
    setDriveMsg("\u2728 New deal \u2014 fresh start");
    clearMsgLater(2500);
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };
  // the windows of the deal that was on screen (a reading by Claude, a stage move) don't stay over another one
  const closeDealWindows = () => {
    setGone(null);
    setConflict(null);
    setAiModal(null);
    setPkWin(null);
    setTransition(null);
    setStagePanel(null);
    setBriefOpen(false);
    setAutoSave({ status: "idle" });
  };
  const proceed = (action, token) => {
    if (!action) return;
    if (action.kind === "load") openDeal(action.file, token, { discard: true });
    else resetDeal();
  };
  const requestNewDeal = async () => {
    if (dirty && !(await flushSave())) {
      if (!conflictRef.current) setPendingAction({ kind: "new" });
      return;
    }
    resetDeal();
  };
  const saveThenProceed = async () => {
    const action = pendingAction;
    setPendingAction(null);
    if (goneRef.current && !(await restoreGone())) return;
    await saveDeal((token) => proceed(action, token));
  };
  const discardThenProceed = () => {
    const action = pendingAction;
    setPendingAction(null);
    proceed(action);
  };
  const saveDeal = async (onSuccess) => {
    const cb = typeof onSuccess === "function" ? onSuccess : null;
    if (goneRef.current) {
      setDriveMsg("⚠ This deal was deleted, so it can't be saved. Restore it first, on top of the page");
      clearMsgLater(4500);
      return;
    }
    if (!address.trim()) {
      setDriveMsg("⚠ Enter address first");
      clearMsgLater(3000);
      return;
    }
    if (!accessToken) {
      if (!settings.clientId) {
        setDriveMsg("⚠ Configure settings first");
        clearMsgLater(3000);
        return;
      }
      pendingSave.current = true;
      afterSaveRef.current = cb;
      setDriveMsg("Reconnecting…");
      signIn();
      return;
    }
    // let an autosave that's already running finish first, so the two never write at once
    while (savingRef.current) await new Promise((r) => setTimeout(r, 80));
    if (!dirtyRef.current && loadedRef.current) {
      setDriveMsg("✓ Saved to Drive");
      clearMsgLater(2500);
      if (cb) cb(accessTokenRef.current || accessToken);
      return;
    }
    savingRef.current = true;
    try {
      await doSaveRef.current(accessTokenRef.current || accessToken, { cb });
    } finally {
      savingRef.current = false;
      saveCountRef.current++;
    }
  };
  const getState = () => ({
    address,
    sqft,
    holdMonths,
    arv,
    yearBuilt,
    purchase,
    repairs,
    useRepairBuilder,
    manualRepair,
    loanOnPurchasePct,
    loanOnRehabPct,
    intRatePurchase,
    intRateRehab,
    points,
    investorAmount: investorAuto ? autoInvRef.current : investorAmount,
    investorAuto,
    investorRate,
    analysisDate,
    taxAnnual,
    insMonthly,
    utilGas,
    utilWater,
    utilElec,
    hoaMonthly,
    miscHold,
    buyTxn,
    sellTxn,
    acquired,
    actuals,
    actualSale,
    cmaFiles,
    photosUrl,
    stage,
    stageHistory,
    uwBaseline,
    mgmt,
    rehabFunding,
    purchaseLender,
    drawCount,
    drawMonths,
    drawFee,
    pm,
    schema: 2,
    savedBy: userEmail || "",
    savedAt: new Date().toISOString(),
  });
  const applyStateRaw = (d) => {
    if (d.address !== undefined) setAddress(d.address);
    if (d.sqft !== undefined) setSqft(d.sqft);
    if (d.holdMonths !== undefined) setHoldMonths(d.holdMonths);
    if (d.arv !== undefined) setArv(d.arv);
    setYearBuilt(d.yearBuilt !== undefined ? d.yearBuilt : 0);
    if (d.purchase !== undefined) setPurchase(d.purchase);
    if (d.repairs !== undefined) setRepairs(d.repairs);
    if (d.useRepairBuilder !== undefined) setUseRepairBuilder(d.useRepairBuilder);
    if (d.manualRepair !== undefined) setManualRepair(d.manualRepair);
    if (d.loanOnPurchasePct !== undefined) setLoanOnPurchasePct(d.loanOnPurchasePct);
    if (d.loanOnRehabPct !== undefined) setLoanOnRehabPct(d.loanOnRehabPct);
    if (d.intRatePurchase !== undefined) setIntRatePurchase(d.intRatePurchase);
    else if (d.intRate !== undefined) setIntRatePurchase(d.intRate);
    if (d.intRateRehab !== undefined) setIntRateRehab(d.intRateRehab);
    else if (d.intRate !== undefined) setIntRateRehab(d.intRate);
    if (d.points !== undefined) setPoints(d.points);
    if (d.taxAnnual !== undefined) setTaxAnnual(d.taxAnnual);
    if (d.insMonthly !== undefined) setInsMonthly(d.insMonthly);
    if (d.utilGas !== undefined) setUtilGas(d.utilGas);
    if (d.utilWater !== undefined) setUtilWater(d.utilWater);
    if (d.utilElec !== undefined) setUtilElec(d.utilElec);
    if (d.hoaMonthly !== undefined) setHoaMonthly(d.hoaMonthly);
    if (d.miscHold !== undefined) setMiscHold(d.miscHold);
    if (d.buyTxn !== undefined) setBuyTxn(d.buyTxn);
    if (d.sellTxn !== undefined) setSellTxn(d.sellTxn);
    if (d.investorAmount !== undefined) setInvestorAmount(d.investorAmount);
    if (d.investorAuto !== undefined) setInvestorAuto(d.investorAuto);
    if (d.investorRate !== undefined) setInvestorRate(d.investorRate);
    if (d.analysisDate !== undefined) setAnalysisDate(d.analysisDate);
    if (d.actuals !== undefined) setActualsRaw(d.actuals);
    if (d.actualSale !== undefined) setActualSale(d.actualSale);
    // v38: comps (CMA) live with the deal's other files in Documents
    setCmaFiles([]);
    setPhotosUrlRaw(d.photosUrl || "");
    setStage(inferStage(d));
    setStageHistory(Array.isArray(d.stageHistory) ? d.stageHistory : []);
    setUwBaseline(d.uwBaseline || null);
    setMgmtRaw(compsIntoDocs(mergeMgmt(d.mgmt), d.cmaFiles));
    setRehabFunding(d.rehabFunding || DEFAULTS.rehabFunding);
    setPurchaseLender(d.purchaseLender || DEFAULTS.purchaseLender);
    setDrawCount(d.drawCount !== undefined ? d.drawCount : DEFAULTS.drawCount);
    setDrawMonths(d.drawMonths !== undefined ? d.drawMonths : DEFAULTS.drawMonths);
    setDrawFee(d.drawFee !== undefined ? d.drawFee : DEFAULTS.drawFee);
    setPm(d.pm && typeof d.pm === "object" ? d.pm : DEFAULTS.pm);
  };
  getStateRef.current = getState;
  const dealKey = JSON.stringify({
    ...getState(),
    savedAt: undefined,
    savedBy: undefined,
    investorAmount: investorAuto ? null : investorAmount,
  });
  // ---- v147: Undo / Redo for every change (see pipeline_ui_z.jsx) ----
  // A deal applied from outside (opened, another person's save, the save's own log line) isn't a step: the history
  // takes it as the new starting point. It rides on the same render as the deal's values (histSync).
  const applyState = (d) => {
    histFlush();
    applyStateRaw(d);
    setHistSync((n) => n + 1);
  };
  const histRef = useRef({ undo: [], redo: [], base: null, baseKey: "", timer: null, fx: [], now: false, busy: false, hold: 0, run: 0 });
  const [histSync, setHistSync] = useState(0);
  const [histTick, setHistTick] = useState(0);
  const histBump = () => setHistTick((n) => n + 1);
  const histCommit = () => {
    const H = histRef.current;
    clearTimeout(H.timer);
    H.timer = null;
    if (H.hold) return;
    H.now = false;
    if (H.base === null) return;
    const now = getStateRef.current();
    const k = undoKeyOf(now);
    if (k === H.baseKey && !H.fx.length) return;
    const fx = H.fx;
    H.fx = [];
    const lbl = [undoLabel(H.base, now), ...fx.map((f) => f.label).filter(Boolean)].filter(Boolean);
    H.undo.push({ before: k === H.baseKey ? null : H.base, after: k === H.baseKey ? null : now, fx, label: fx.length && fx[0].label ? fx[0].label : lbl[0] || "", at: Date.now() });
    if (H.undo.length > UNDO_MAX) H.undo.shift();
    H.redo = [];
    H.base = now;
    H.baseKey = k;
    histBump();
  };
  // close the step being made now (before an action that is a step of its own)
  const histFlush = () => {
    const H = histRef.current;
    if (H.timer || H.fx.length) histCommit();
  };
  // the next change is a step of its own, closed as soon as it shows (a button press, not typing)
  const histStep = () => {
    histFlush();
    histRef.current.now = true;
  };
  // what an action did in Drive, undone and redone with its step
  const histFx = (fx) => {
    const H = histRef.current;
    H.fx.push(fx);
    clearTimeout(H.timer);
    if (!H.hold) H.timer = setTimeout(histCommit, UNDO_PAUSE);
  };
  // an action made of several changes over time (uploading photos): one step, closed when it ends
  const histBegin = () => {
    histFlush();
    histRef.current.hold++;
    return histRef.current.run;
  };
  const histEnd = (run) => {
    const H = histRef.current;
    if (run !== H.run) return; // v150: it began on another deal, whose history is gone
    H.hold = Math.max(0, H.hold - 1);
    if (H.hold) return;
    H.now = true;
    clearTimeout(H.timer);
    H.timer = setTimeout(histCommit, 150);
  };
  // files to Drive's trash (on) or back out of it; every file is tried, and one Drive refuses makes it fail (it can be
  // tried again: a file already where it should be is no harm)
  const histTrash = async (ids, on) => {
    const bad = [];
    for (const id of ids) {
      try {
        await withAuthRetry((tok) => driveTrash(tok, id, on));
      } catch (e) {
        bad.push(e);
      }
    }
    if (typeof photoRefreshAll === "function") photoRefreshAll();
    if (bad.length) {
      const s = bad[0].status;
      throw new Error(`Drive refused ${bad.length === ids.length ? (ids.length === 1 ? "the file" : "the files") : `${bad.length} of ${ids.length} files`}${s === 404 ? " (no longer in the trash: Drive empties it after 30 days)" : s === 403 ? " (only the file's owner can do that)" : ""}`);
    }
  };
  // a file just uploaded: Undo moves it to Drive's trash, Redo brings it back
  const histUploaded = (ids, label) => ids.length && histFx({ label, undo: () => histTrash(ids, true), redo: () => histTrash(ids, false) });
  // a step that is only in Drive or in another file (a deleted deal, a team contact, another deal's task)
  const histPush = (fx) => {
    histFlush();
    const H = histRef.current;
    H.undo.push({ before: null, after: null, fx: [fx], label: fx.label || "", keep: true });
    if (H.undo.length > UNDO_MAX) H.undo.shift();
    H.redo = [];
    histBump();
  };
  // sent outside the app: nothing before it can be undone (the change that records the send is part of it)
  const histWall = (label) => {
    histFlush();
    histRef.current.wallNext = label || "a message sent outside the app";
    setHistSync((n) => n + 1);
  };
  // a different deal on screen: a fresh history
  const histReset = () => {
    const H = histRef.current;
    clearTimeout(H.timer);
    Object.assign(H, { undo: H.undo.filter((e) => e.keep), redo: [], timer: null, fx: [], now: false, hold: 0, run: H.run + 1 });
    setHistSync((n) => n + 1);
    histBump();
  };
  useEffect(() => {
    const H = histRef.current;
    clearTimeout(H.timer);
    H.timer = null;
    H.base = getStateRef.current();
    H.baseKey = undoKeyOf(H.base);
    // what the app fills in by itself right after (its standard tasks, the stage), before anyone touches anything,
    // belongs to the same starting point
    H.syncAt = Date.now();
    histBump();
    if (H.wallNext) {
      H.undo = [{ wall: true, label: H.wallNext }];
      H.redo = [];
      H.wallNext = null;
      histBump();
    }
  }, [histSync]);
  useEffect(() => {
    const H = histRef.current;
    if (H.base === null || H.busy) return;
    if (H.hold) return void clearTimeout(H.timer);
    if (Date.now() - (H.syncAt || 0) < 1500 && (H.lastInput || 0) < H.syncAt && !H.fx.length) {
      H.base = getStateRef.current();
      H.baseKey = dealKey;
      histBump();
      return;
    }
    if (dealKey === H.baseKey && !H.fx.length) {
      clearTimeout(H.timer);
      H.timer = null;
      return;
    }
    clearTimeout(H.timer);
    if (H.now || H.fx.length) histCommit();
    else H.timer = setTimeout(histCommit, UNDO_PAUSE);
  }, [dealKey]);
  const histGo = async (dir) => {
    const H = histRef.current;
    if (H.busy) return;
    histFlush();
    const from = dir === "undo" ? H.undo : H.redo;
    const e = from[from.length - 1];
    if (!e || e.wall) return;
    H.busy = true;
    histBump();
    try {
      const fx = dir === "undo" ? e.fx.slice().reverse() : e.fx;
      for (const f of fx) await f[dir]();
    } catch (err) {
      H.busy = false;
      histBump();
      setDriveMsg(`❌ Couldn't ${dir} ${e.label ? `"${undoClip(e.label, 60)}"` : "the change"}: ${err.message}`);
      clearMsgLater(6000);
      return;
    }
    from.pop();
    // (H.busy stays on until the deal shows the step undone, so that isn't taken for a new change)
    let stays = "",
      none = false;
    if (e.before) {
      const cur = getStateRef.current();
      const r = dir === "undo" ? undoMerge(e.after, e.before, cur) : undoMerge(e.before, e.after, cur);
      applyStateRaw(r.data);
      // v157: what someone changed again since this step stays as it is now, and that's said
      if (r.kept.length) {
        const me = String(userEmailRef.current || "").toLowerCase();
        const other = ((cur.mgmt && cur.mgmt.log) || []).find((x) => x.by && String(x.by).toLowerCase() !== me && Date.parse(x.upd || x.ts) > (e.at || 0));
        stays = `${undoKeptText(r.kept)} ${other ? `was changed since by ${whoName(other.by, teamNamesRef.current)}` : "was changed again since"}, so it stays`;
        none = undoKeyOf(r.data) === undoKeyOf(cur);
      }
    }
    // what came back from (or went back to) Drive's trash is a line in the activity log
    e.fx.forEach((f) => f[dir + "Log"] && addLogEntry(f[dir + "Log"]));
    // v157: and an action that has a line there ("Task done: …"): it stayed, with the task open again
    if (e.before && !none) undoLines(e.before.mgmt, e.after.mgmt).forEach((t) => addLogEntry(`${dir === "undo" ? "Undone" : "Redone"}: ${t}`));
    setHistSync((n) => n + 1);
    (dir === "undo" ? H.redo : H.undo).push(e);
    H.busy = false;
    histBump();
    setDriveMsg(none ? `⚠ Not ${dir === "undo" ? "undone" : "redone"}: ${stays}` : `${dir === "undo" ? "↶ Undone" : "↷ Redone"}${e.label ? `: ${undoClip(e.label, 80)}` : ""}${stays ? `. ${stays}` : ""}`);
    clearMsgLater(stays ? 7000 : 3500);
  };
  const histUndo = () => histGo("undo");
  const histRedo = () => histGo("redo");
  const histTop = (a) => a[a.length - 1];
  const histView = (() => {
    const H = histRef.current;
    const u = histTop(H.undo),
      r = histTop(H.redo);
    // a step still being made (typing) can be undone too: it closes first
    const pending = H.base !== null && dealKey !== H.baseKey;
    return {
      canUndo: pending || (!!u && !u.wall),
      canRedo: !pending && !!r,
      undoLabel: pending ? "" : u && !u.wall ? u.label : "",
      redoLabel: r ? r.label : "",
      wallLabel: u && u.wall ? u.label : "",
      busy: H.busy,
      undo: histUndo,
      redo: histRedo,
    };
  })();
  const histApi = useMemo(() => ({}), []);
  Object.assign(histApi, { ...histView, step: histStep, flush: histFlush, fx: histFx, push: histPush, wall: histWall, tick: histTick });
  if (typeof window !== "undefined") window.__undoApi = histApi; // for the tests
  // when the person last touched anything (a change right after the deal was applied, with no touch, is the app's own)
  useEffect(() => {
    const mark = () => (histRef.current.lastInput = Date.now());
    const evs = ["pointerdown", "mousedown", "touchstart", "keydown", "input", "change", "click", "drop"];
    evs.forEach((n) => window.addEventListener(n, mark, true));
    return () => evs.forEach((n) => window.removeEventListener(n, mark, true));
  }, []);
  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y anywhere but in a text box (there they undo the typing, as usual)
  useEffect(() => {
    const k = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return;
      const key = String(e.key).toLowerCase();
      if (key !== "z" && key !== "y") return;
      const tag = (e.target && e.target.tagName) || "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable)) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) histApi.redo();
      else histApi.undo();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const [baseline, setBaseline] = useState(null);
  const [cleanTick, setCleanTick] = useState(0);
  const restoreBaselineRef = useRef(undefined);
  const markClean = () => setCleanTick((t) => t + 1);
  useEffect(() => {
    if (cleanTick === 0) return;
    // v87: the version both editors start from is the one on screen, defaults filled in, so they don't count as changes
    if (rebaseRef.current) {
      rebaseRef.current = false;
      if (loadedRef.current) baseDataRef.current = getStateRef.current();
    }
    if (restoreBaselineRef.current !== undefined) {
      setBaseline(restoreBaselineRef.current);
      restoreBaselineRef.current = undefined;
    } else setBaseline(dealKey);
  }, [cleanTick]);
  const dirty = baseline !== null && dealKey !== baseline;
  // ---- Autosave: every change goes to Drive shortly after it's made ----
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const doSaveRef = useRef(null);
  doSaveRef.current = doSave;
  const conflictRef = useRef(null);
  conflictRef.current = conflict;
  const savingRef = useRef(false);
  const [retryTick, setRetryTick] = useState(0);
  // a new deal is created in Drive once its address looks complete (a number and a street), not mid-typing
  const addressReady = loadedRef.current ? !!address.trim() : /\d/.test(address) && /\s/.test(address.trim()) && address.trim().length >= 8;
  const canAutosave = !!accessToken && !!settings.folderId && addressReady && !conflict && !gone;
  const runSave = async (again) => {
    while (savingRef.current) await new Promise((r) => setTimeout(r, 80));
    if (!dirtyRef.current && again !== true) return true;
    savingRef.current = true;
    try {
      return await doSaveRef.current(accessTokenRef.current, { auto: true });
    } finally {
      savingRef.current = false;
      saveCountRef.current++;
    }
  };
  // before switching to another deal: save what's pending; false when it can't be saved
  // v114: a new version deployed while the app stays open (a phone keeps it open for days): offer to refresh. The site
  // has version.json next to the app; it's read when the app comes back to the screen (at most every 5 minutes) and
  // every 15 minutes while it's in front.
  const [newVer, setNewVer] = useState("");
  useEffect(() => {
    if (typeof APP_VERSION === "undefined" || !/^https?:$/.test(window.location.protocol)) return;
    const vn = (v) => parseInt(String(v || "").replace(/\D/g, ""), 10) || 0;
    let last = 0;
    const check = async () => {
      if (document.visibilityState === "hidden" || Date.now() - last < 5 * 60000) return;
      last = Date.now();
      try {
        const r = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const v = String((await r.json()).version || "");
        if (vn(v) <= vn(APP_VERSION)) return;
        // refreshed for it a moment ago and still served the old one (the site's cache): don't ask again for a while
        let tried = null;
        try {
          tried = JSON.parse(sessionStorage.getItem("kappa_reload_for") || "null");
        } catch (e) {}
        if (tried && tried.v === v && Date.now() - tried.at < 10 * 60000) return;
        setNewVer(v);
      } catch (e) {}
    };
    check();
    const id = setInterval(check, 15 * 60000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  const [reloading, setReloading] = useState(false);
  const refreshApp = async () => {
    setReloading(true);
    // unsaved changes go to Drive first
    if (dirtyRef.current && !(await flushSave())) {
      setReloading(false);
      setDriveMsg("⚠ Couldn't save your changes first: save the deal, then refresh");
      clearMsgLater(5000);
      return;
    }
    try {
      sessionStorage.setItem("kappa_reload_for", JSON.stringify({ v: newVer, at: Date.now() }));
    } catch (e) {}
    window.location.reload();
  };
  const flushSave = async () => {
    if (!dirtyRef.current) return true;
    if (!accessTokenRef.current || !settings.folderId || !addressReady || conflictRef.current || goneRef.current || autoHeld) return false;
    return runSave();
  };
  const flushRef = useRef(null);
  flushRef.current = flushSave;
  // autosave holds off after "another deal has this address" until the address changes
  const autoHeld = autoSave.status === "exists" && autoSave.name === fileNameFor(address);
  // what keeps the open deal's changes from being saved, for its header and (v157) for the top bar of every other screen
  const saveBlock = gone ? "gone" : !dirty ? null : !accessToken ? "connect" : !addressReady ? "address" : !settings.folderId ? "folder" : conflict || autoHeld ? "exists" : null;
  useEffect(() => {
    if (!dirty || !canAutosave || autoHeld) return;
    // a new deal, or an address being edited (it renames the file), waits for a longer pause in typing
    const renaming = !loadedRef.current || fileNameFor(address) !== loadedRef.current.name;
    const id = setTimeout(() => runSave(), renaming ? 4000 : 1500);
    return () => clearTimeout(id);
  }, [dealKey, baseline, canAutosave, retryTick]);
  // a failed autosave tries again after a while (and on the next change)
  useEffect(() => {
    if (autoSave.status !== "error") return;
    const id = setTimeout(() => setRetryTick((t) => t + 1), 20000);
    return () => clearTimeout(id);
  }, [autoSave]);
  // v87: the team's names by email, from who last saved each deal
  const teamNames = useMemo(() => {
    const m = {};
    driveFiles.forEach((f) => {
      const u = f.lastModifyingUser;
      if (u && u.emailAddress && u.displayName) m[u.emailAddress.toLowerCase()] = u.displayName;
    });
    return m;
  }, [driveFiles]);
  teamNamesRef.current = { ...teamNames, ...freshNamesRef.current };
  // v87: the open deal follows the other person's saves: every half minute (and on coming back to the tab) it asks
  // Drive; their version is shown as is when nothing here is waiting to be saved, else the next save merges it
  const checkRemote = async (hiddenToo) => {
    const L = loadedRef.current;
    const tok = accessTokenRef.current;
    if (!L || !L.id || !tok || savingRef.current || conflictRef.current || (hiddenToo !== true && typeof document !== "undefined" && document.hidden)) return;
    if (goneRef.current) return;
    let meta;
    try {
      meta = await driveGetMeta(tok, L.id);
    } catch (e) {
      // v150: no longer in Drive at all
      if (e.status === 404 && loadedRef.current === L && !savingRef.current) setGone({ id: L.id, name: L.name, missing: true });
      return;
    }
    if (meta && meta.trashed && loadedRef.current === L) return void setGone({ id: L.id, name: meta.name || L.name });
    if (!meta || loadedRef.current !== L) return;
    if (meta.modifiedTime === L.modifiedTime) {
      // v158: still my save, and long enough after it: it stayed
      if (chainRef.current.length && Date.now() - chainRef.current[0].at > 15000) chainRef.current = [];
      return;
    }
    learnName(meta.lastModifyingUser);
    if (dirtyRef.current) return void runSave();
    let theirs;
    try {
      theirs = await driveRead(tok, L.id);
    } catch (e) {
      return;
    }
    if (loadedRef.current !== L || savingRef.current) return;
    if (dirtyRef.current) return void runSave();
    // v158: written over my last save at the same moment: it goes in again, merged with theirs
    if (saveLost(chainRef.current, theirs)) return void runSave(true);
    applyState(theirs);
    const name = meta.name || L.name;
    loadedRef.current = { ...L, name, modifiedTime: meta.modifiedTime };
    baseDataRef.current = theirs;
    trailRef.current = savesIn(theirs, meta.modifiedTime);
    chainRef.current = [];
    ledgerIndexPut({ id: L.id, name }, theirs, meta.modifiedTime);
    taskIndexPut({ id: L.id, name }, theirs, meta.modifiedTime);
    const sum = summarizeDeal(theirs);
    summaryCacheRef.current[L.id] = { modifiedTime: meta.modifiedTime, sum };
    setSummaries((x) => ({ ...x, [L.id]: sum }));
    setDriveFiles((fs) => fs.map((f) => (f.id === L.id ? { ...f, name, modifiedTime: meta.modifiedTime, lastModifyingUser: meta.lastModifyingUser || f.lastModifyingUser } : f)));
    rebaseRef.current = true;
    markClean();
    const by = meta.lastModifyingUser && meta.lastModifyingUser.emailAddress;
    if (view === "deal" && by && by.toLowerCase() !== String(userEmailRef.current || "").toLowerCase()) {
      const top = ((theirs.mgmt && theirs.mgmt.log) || [])[0];
      const note = `↻ ${whoName(by, teamNamesRef.current)} updated this deal${top && top.by === by ? `: ${top.text}` : ""}`;
      setDriveMsg(note);
      setTimeout(() => setDriveMsg((m) => (m === note ? "" : m)), 6000);
    }
  };
  const checkRemoteRef = useRef(null);
  checkRemoteRef.current = checkRemote;
  // v158: after a save the file is looked at three more times, 3 to 25 seconds later (not at the same second in two
  // windows): long enough for a save that was on its way at that moment to land
  const LOOKS = [3000, 6000, 8000];
  const lookIn = (n) => ((typeof window !== "undefined" && window.__DB_LOOK_MS) || LOOKS[n]) * (1 + Math.random() / 2);
  const lookAgain = (n = 0) => {
    clearTimeout(lookRef.current);
    if (n >= LOOKS.length || !chainRef.current.length) return;
    lookRef.current = setTimeout(async () => {
      if (checkRemoteRef.current) await checkRemoteRef.current(true);
      lookAgain(n + 1);
    }, lookIn(n));
  };
  // ... and the same for a save of a deal that isn't on the screen: w = { fid, chain, out: what was written, mt }
  const confirmSave = (w, n = 0) => {
    if (n >= LOOKS.length || !w.chain.length) return;
    setTimeout(async () => {
      let next = w,
        at = n + 1;
      try {
        const tok = accessTokenRef.current;
        const meta = tok ? await driveGetMeta(tok, w.fid) : null;
        if (meta && meta.trashed) return;
        if (meta && meta.modifiedTime !== w.mt) {
          const theirs = await driveRead(tok, w.fid);
          const base = saveLost(w.chain, theirs);
          if (!base) return; // it's in there, or that version doesn't say
          const m = mergeDeal(base, w.out, theirs);
          const by = (meta.lastModifyingUser && meta.lastModifyingUser.emailAddress) || "someone";
          const mg = m.data.mgmt;
          const out = { ...m.data, savedAt: new Date().toISOString(), savedBy: w.out.savedBy || "", ...(m.clashes.length && mg ? { mgmt: { ...mg, log: [syncClashEntry(m.clashes, by, { email: userEmailRef.current || "" }, teamNamesRef.current), ...(mg.log || [])] } } : {}) };
          const under = savesIn(theirs, meta.modifiedTime),
            sid = uid(),
            sum = summarizeDeal(out),
            props = summaryToProps(sum, false),
            name = String(out.address || "").trim() ? fileNameFor(out.address) : meta.name;
          const res = await driveUpdateFull(tok, w.fid, { ...out, saves: savesWith(sid, w.chain.map((x) => x.id), under) }, { name, appProperties: props || { sv: null } });
          wroteDeal({ id: w.fid, name }, out, sum, props, res.modifiedTime);
          next = { fid: w.fid, chain: [{ id: sid, prev: under[0], base: theirs }], out, mt: res.modifiedTime };
          at = 0;
        }
      } catch (e) {} // no answer: the next look asks again
      confirmSave(next, at);
    }, lookIn(n));
  };
  // the deal on the screen is about to be another one: its last save is still watched
  const leaveSaves = () => {
    const L = loadedRef.current;
    clearTimeout(lookRef.current);
    if (L && L.id && chainRef.current.length && baseDataRef.current && !goneRef.current) confirmSave({ fid: L.id, chain: chainRef.current, out: baseDataRef.current, mt: L.modifiedTime });
    chainRef.current = [];
    trailRef.current = [];
  };
  const syncId = loadedRef.current ? loadedRef.current.id : null;
  // v150: a deal brought back from this browser's own copy is compared with Drive right away (it may have been saved, or
  // deleted, somewhere else meanwhile), not half a minute later
  const restoredRef = useRef(false);
  useEffect(() => {
    if (!restoredRef.current || !accessToken || !syncId) return;
    restoredRef.current = false;
    checkRemote();
  }, [accessToken, syncId]);
  useEffect(() => {
    if (view !== "deal" || !syncId) return;
    const ms = (typeof window !== "undefined" && window.__DB_SYNC_MS) || 30000;
    const tick = () => checkRemoteRef.current && checkRemoteRef.current();
    const id = setInterval(tick, ms);
    const onBack = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, [view, syncId]);

  useEffect(() => {
    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    } catch {}
    if (draft && draft.state) {
      applyState(draft.state);
      loadedRef.current = draft.loaded || null;
      if (draft.loaded && draft.loaded.id) {
        Object.assign(dealTokRef.current, { id: draft.loaded.id, name: draft.loaded.name || "" });
        restoredRef.current = true;
      }
      baseDataRef.current = draft.loaded ? draft.base || null : null;
      trailRef.current = (draft.loaded && Array.isArray(draft.trail) && draft.trail) || [];
      restoreBaselineRef.current = typeof draft.baseline === "string" && !draftClean(draft) ? draft.baseline : undefined;
      setDriveMsg("\u21ba Restored your last session");
      clearMsgLater(3000);
    }
    markClean();
  }, []);
  useEffect(() => {
    if (baseline === null) return;
    const id = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({
            state: getState(),
            baseline,
            loaded: loadedRef.current,
            base: loadedRef.current ? baseDataRef.current : null,
            trail: loadedRef.current ? trailRef.current : [],
            ts: Date.now(),
          }),
        );
      } catch {}
    }, 600);
    return () => clearTimeout(id);
  }, [dealKey, baseline]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = "";
      return "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  const saveRef = useRef(null);
  saveRef.current = saveDeal;
  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        if (saveRef.current) saveRef.current();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const loadDeal = async (file, opts) => {
    setLoadOpen(false);
    if (dirty && !(await flushSave())) {
      if (!conflictRef.current) setPendingAction({ kind: "load", file });
      return false;
    }
    return openDeal(file, null, opts);
  };
  const openDeal = async (file, token, opts) => {
    if (!(token || accessToken)) return;
    // v150: while it's on its way the screen is covered (OpeningCover), so nothing is typed into the deal it replaces;
    // picking another deal, or Cancel, drops this one
    const seq = ++openSeq.current;
    const label = String(file.name || "").replace(/\.json$/i, "");
    setOpening({ name: label });
    if (typeof document !== "undefined" && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    try {
      const [data, meta] = await withAuthRetry((tok) => Promise.all([driveRead(tok, file.id), driveGetMeta(tok, file.id)]), token);
      if (openSeq.current !== seq) return;
      if (meta.trashed) throw new Error(`${label} was deleted: it's in Drive's trash`);
      // what changed meanwhile on the deal still on screen (a lookup that came back, a file that finished uploading) is
      // saved to it first
      if (!(opts && opts.discard) && dirtyRef.current && !goneRef.current && !(await flushRef.current())) {
        if (openSeq.current === seq && !conflictRef.current) setPendingAction({ kind: "load", file });
        return;
      }
      if (openSeq.current !== seq) return;
      leaveSaves();
      resetFields();
      applyState(data);
      histReset();
      dealTokRef.current = dealTokOf(file.id, meta.name || file.name);
      closeDealWindows();
      loadedRef.current = { id: file.id, name: meta.name || file.name, modifiedTime: meta.modifiedTime };
      baseDataRef.current = data;
      trailRef.current = savesIn(data, meta.modifiedTime);
      rebaseRef.current = true;
      ledgerIndexPut(file, data, meta.modifiedTime);
      taskIndexPut(file, data, meta.modifiedTime);
      const st = inferStage(data);
      setMode((opts && opts.mode) || "overview");
      setView("deal");
      window.scrollTo({ top: 0 });
      markClean();
      setLoadOpen(false);
      setDriveMsg("✓ Loaded");
      clearMsgLater(2000);
    } catch (e) {
      if (openSeq.current !== seq) return;
      setDriveMsg("❌ " + (e.status === 404 ? `${label} is no longer in Drive` : e.message));
      if (e.status === 404 || /deleted/.test(e.message)) refreshFiles();
    } finally {
      if (openSeq.current === seq) setOpening(null);
    }
  };
  const cancelOpening = () => {
    openSeq.current++;
    setOpening(null);
  };
  // v150: what finished after its deal left the screen, written to that deal's own file: read fresh, changed, written
  // back with its summary. One write at a time for a deal, and what comes together goes together.
  const lateWrite = (tok, k, fn) => {
    tok.ops.push({ k, fn });
    if (!tok.busy) lateRun(tok);
  };
  const lateRun = (tok) => {
    tok.busy = (async () => {
      await new Promise((r) => setTimeout(r, 200));
      while (tok.ops.length) {
        const ops = tok.ops.splice(0);
        // back on screen meanwhile: there
        if (tok.live()) {
          ops.forEach((o) => dealTokRef.current.set[o.k](o.fn));
          continue;
        }
        const name = String(tok.name || "").replace(/\.json$/i, "") || "the deal it belongs to";
        if (!tok.id) {
          setDriveMsg("⚠ What just finished belongs to a deal that was never saved, so it isn't kept with any deal");
          clearMsgLater(6000);
          continue;
        }
        try {
          const done = await writeDeal(tok.id, (d) => ops.reduce((x, o) => ({ ...x, [o.k]: typeof o.fn === "function" ? o.fn(x[o.k]) : o.fn }), d));
          if (done) {
            setDriveMsg(`✓ Saved to ${name}`);
            clearMsgLater(4000);
          }
        } catch (e) {
          setDriveMsg(`❌ Couldn't save what just finished to ${name}: ${e.message}`);
        }
      }
    })().finally(() => {
      tok.busy = null;
      if (tok.ops.length) lateRun(tok);
    });
  };
  lateRef.current = lateWrite;
  // v150: the open deal is in Drive's trash (deleted here or by a teammate), or gone from Drive: nothing is saved until
  // it's restored, or kept as a new file
  const restoreGone = async () => {
    const g = goneRef.current;
    if (!g || g.busy) return false;
    setGone({ ...g, busy: true, err: "" });
    try {
      await withAuthRetry((t) => driveTrash(t, g.id, false));
      const meta = await withAuthRetry((t) => driveGetMeta(t, g.id));
      if (meta.trashed) throw new Error("Drive kept it in the trash");
      goneRef.current = null;
      setGone(null);
      await refreshFiles();
      setDriveMsg("✓ Deal restored");
      clearMsgLater(3000);
      return true;
    } catch (e) {
      setGone({ ...g, busy: false, missing: g.missing || e.status === 404, err: e.status === 403 ? "Only the person who owns the file can take it out of Drive's trash." : e.status === 404 ? "It's no longer in Drive's trash." : e.message });
      return false;
    }
  };
  const keepGoneAsNew = async () => {
    const g = goneRef.current;
    if (!g || g.busy) return false;
    setGone({ ...g, busy: true, err: "" });
    await refreshFiles();
    loadedRef.current = null;
    baseDataRef.current = null;
    trailRef.current = [];
    chainRef.current = [];
    dealTok.id = null;
    goneRef.current = null;
    setGone(null);
    while (savingRef.current) await new Promise((r) => setTimeout(r, 80));
    savingRef.current = true;
    try {
      return await doSaveRef.current(accessTokenRef.current, {});
    } finally {
      savingRef.current = false;
      saveCountRef.current++;
    }
  };
  const leaveGone = () => {
    if (dirtyRef.current && !confirm("Your last changes aren't saved. Close it anyway?")) return;
    clearDeal();
    goPortfolio();
  };
  const deleteDeal = async (file, e) => {
    e.stopPropagation();
    if (!accessToken) return;
    if (!confirm(`Delete "${file.name.replace(".json", "")}"? It moves to the trash in Google Drive, and Undo brings it back.`)) return;
    // v147: to Drive's trash (it used to be deleted for good), so Undo can bring the deal back
    const toTrash = async () => {
      await withAuthRetry((tok) => driveTrash(tok, file.id));
      if (fileIdMap.current[file.name] === file.id) delete fileIdMap.current[file.name];
      delete summaryCacheRef.current[file.id];
      saveSummaryCache(summaryCacheRef.current);
      // v150: still on screen: it says it was deleted, and nothing more is saved to it (or, as before, to a new copy)
      if (loadedRef.current && loadedRef.current.id === file.id) setGone({ id: file.id, name: file.name, mine: true });
      await refreshFiles();
    };
    try {
      await toTrash();
      const label = `Deal deleted: ${file.name.replace(/\.json$/i, "")}`;
      histPush({
        label,
        undo: async () => {
          await withAuthRetry((tok) => driveTrash(tok, file.id, false));
          setGone((g) => (g && g.id === file.id ? null : g));
          await refreshFiles();
        },
        redo: toTrash,
      });
    } catch (e) {
      setDriveMsg("❌ " + e.message);
    }
  };
  // v142: lines priced per square foot or as a percent need the house's size and levels
  const repairLevelsNow = repairLevels(mgmt);
  const priced = useMemo(() => repairPriced(repairs, sqft, repairLevelsNow), [repairs, sqft, repairLevelsNow]);
  const repairTotal = useMemo(() => {
    if (!useRepairBuilder) return manualRepair;
    return priced.total;
  }, [priced, useRepairBuilder, manualRepair]);
  const repairsPriced = useMemo(() => repairs.map((r) => ({ ...r, amount: priced.cost(r) })), [repairs, priced]);
  const dealInputs = {
    rehabFunding,
    purchaseLender,
    drawCount,
    drawMonths,
    drawFee,
    pm,
    arv,
    purchase,
    repair: repairTotal,
    holdMonths,
    loanOnPurchasePct,
    loanOnRehabPct,
    intRatePurchase,
    intRateRehab,
    points,
    investorAmount,
    investorAuto,
    investorRate,
    taxAnnual,
    insMonthly,
    hoaMonthly,
    utilGas,
    utilWater,
    utilElec,
    miscHold,
    buyTxn,
    sellTxn,
    sqft,
  };
  const m = useMemo(
    () => calcDeal(dealInputs),
    [
      repairTotal,
      purchase,
      loanOnPurchasePct,
      loanOnRehabPct,
      intRatePurchase,
      intRateRehab,
      points,
      investorAmount,
      investorAuto,
      investorRate,
      holdMonths,
      taxAnnual,
      insMonthly,
      hoaMonthly,
      utilGas,
      utilWater,
      utilElec,
      miscHold,
      buyTxn,
      sellTxn,
      arv,
      sqft,
      rehabFunding,
      purchaseLender,
      drawCount,
      drawMonths,
      drawFee,
      pm,
    ],
  );
  // v150: an automatic investor amount is worked out where it's needed (calcDeal) and only written to the file as
  // information; investorAmount holds what was typed by hand and nothing else sets it. It used to be set from here, and
  // on a page refresh that ran before the deal was back on screen: a typed amount became the blank deal's $1,200.
  autoInvRef.current = m.investorAmount;
  useEffect(() => {
    const lost = investorLost(investorAuto, investorAmount, mgmt.log);
    if (!lost) return;
    setInvestorAmount(lost.amount);
    addLogEntry(`Investor amount put back to ${fmt(lost.amount)}: a page refresh${lost.at ? ` on ${fmtDate(isoOf(new Date(lost.at)))}` : ""} had replaced it with ${fmt(INV_BLANK)}`);
    const b = baseDataRef.current;
    if (b && num(b.investorAmount) === INV_BLANK) baseDataRef.current = { ...b, investorAmount: lost.amount };
  }, [investorAuto, investorAmount, dealTok]);
  const deal = useMemo(
    () => gradeDeal({ repair: m.repair, holdMonths, netProfit: m.netProfit, purchase, arv }),
    [m.repair, m.netProfit, holdMonths, purchase, arv],
  );
  const graded = isGraded(stage, mgmt.dead && mgmt.dead.fromStage); // v159: past the analysis the deal has no grade
  const mao = useMemo(
    () => ({
      target: solvePurchaseFor(dealInputs, deal.threshold),
      walk: solvePurchaseFor(dealInputs, deal.clear),
    }),
    [m, deal.threshold, deal.clear],
  );
  const pctNum = (x) => `${+((x || 0) * 100).toFixed(2)}%`;
  // the terms the Financing card and the Position today statement read
  const posUw = { intRatePurchase, intRateRehab, rehabFunding, purchaseLender, investorRate, points, holdMonths, taxAnnual, insMonthly, utilGas, utilWater, utilElec, hoaMonthly, miscHold };
  const positionProps = {
    uw: posUw,
    sellingAt: (price) => calcDeal({ ...dealInputs, arv: price }).totalSelling,
    defaultPrice: num(mgmt.buyer && mgmt.buyer.price) || num(mgmt.listing && mgmt.listing.price) || arv,
  };
  // Health of the open deal, from the same summary the dashboards use (so the two always agree).
  const liveHealth = useMemo(() => (view === "deal" ? healthOf(summarizeDeal(getState()), todayISO()) : null), [dealKey, view]);
  const financingSub = `${pctNum(loanOnPurchasePct)} purchase loan${purchaseLender === "kappa" ? " from Kappa" : ""}, rehab ${rehabFunding === "draws" ? `in ${drawCount} lender draws` : `on Kappa loan at ${pctNum(intRateRehab)}`}`;
  // v155: it sits beside the stage's pill, so it doesn't say the stage again ("Analyzing Analyzing")
  const dealContext = (() => {
    const t = todayISO();
    if (stage === "dead") return (mgmt.dead && mgmt.dead.reason) || "";
    if (stage === "sold") return mgmt.sale.date ? fmtDate(mgmt.sale.date) : "";
    if (stage === "market") {
      if (buyerNow(mgmt)) return `Sale pending${mgmt.buyer.expectedClosing ? `, closing ${fmtDate(mgmt.buyer.expectedClosing)}` : ""}`;
      const d = daysBetween(mgmt.listing.date, t);
      return d != null && d >= 0 ? `${d} day${d === 1 ? "" : "s"} listed` : "";
    }
    if (stage === "rehab") {
      const rc = rehabClock(mgmt, t);
      if (rc.waiting) return rc.gap != null ? `Closed ${rc.gap} day${rc.gap === 1 ? "" : "s"} ago, rehab not started` : "Rehab not started";
      if (rc.day != null) return rc.plan ? `Day ${rc.day} of ${rc.plan}` : `Day ${rc.day}`;
      return "";
    }
    if (stage === "contract") {
      const c = mgmt.contract.expectedClosing;
      return c ? `Closing ${fmtDate(c)}` : "No closing date yet";
    }
    return analysisDate ? `Since ${fmtDate(analysisDate)}` : "";
  })();
  const groups = ["Exterior", "Interior", "Mechanicals", "Other"];
  const updateRepair = (i, f, v) =>
    setRepairs((p) =>
      p.map((r, idx) =>
        idx === i
          ? {
              ...r,
              [f]: v,
            }
          : r,
      ),
    );
  const actualsTotal = actuals.reduce((s, a) => s + (parseFloat(a.amount) || 0), 0);
  const actualProfit = actualSale - actualsTotal;
  // Variance is measured against the ORIGINAL underwriting (frozen at contract) when one exists,
  // so edits to the forecast during the flip can't hide a miss.
  const planNet = uwBaseline ? uwBaseline.m.netProfit : m.netProfit;
  const variance = actualProfit - planNet;
  const salePending = !(actualSale > 0);
  const spendBudget = uwBaseline ? uwBaseline.m.totalCosts - uwBaseline.m.totalSelling : m.totalCosts - m.totalSelling;
  const actualCats = ACTUAL_CATS;
  // ---------------- v26: pipeline actions ----------------
  useEffect(() => {
    try {
      localStorage.setItem("kappa_view", view);
    } catch {}
  }, [view]);
  // Portfolio summaries: Drive appProperties first, then the local cache, then read the file.
  // ---- cross-project expense index (Expense search): one compact ledger per deal, per file version ----
  const [ledgerIndex, setLedgerIndex] = useState(readLedgerIndex);
  const [indexBusy, setIndexBusy] = useState(null); // { done, total } while reading
  const [costQuery, setCostQuery] = useState("");
  const [ledgerFocus, setLedgerFocus] = useState(null); // { id, n }: open this expense on Expenses & Documents
  // v95: a stage's details over the Overview ({ key }), and the list open on the project's Tasks
  const [stagePanel, setStagePanel] = useState(null);
  const [taskList, setTaskList] = useState("all");
  const [docFolderSel, setDocFolderSel] = useState("all");
  // v83: the contact whose screen is open under Contacts (ctKeyOf), part of the browser history
  const [ctSel, setCtSel] = useState(null);
  const ledgerIndexPut = (f, d, mt) => setLedgerIndex((ix) => ({ ...ix, [f.id]: ledgerIndexEntry(d, mt || f.modifiedTime, f.name) }));
  useEffect(() => {
    const t = setTimeout(() => writeLedgerIndex(ledgerIndex), 600);
    return () => clearTimeout(t);
  }, [ledgerIndex]);
  const costsOpen = view === "portfolio" && normDash(pfFilter) === "costs";
  const contactsOpen = view === "portfolio" && normDash(pfFilter) === "contacts";
  const activityOpen = view === "portfolio" && normDash(pfFilter) === "activity";
  useEffect(() => {
    if (!(costsOpen || contactsOpen || activityOpen) || !accessToken || !driveFiles.length) return;
    const ids = new Set(driveFiles.map((f) => f.id));
    if (Object.keys(ledgerIndex).some((id) => !ids.has(id)))
      setLedgerIndex((ix) => Object.fromEntries(Object.entries(ix).filter(([id]) => ids.has(id)))); // deleted deals
    const toRead = driveFiles.filter((f) => !ledgerIndex[f.id] || ledgerIndex[f.id].mt !== f.modifiedTime || ledgerIndex[f.id].v !== LEDGER_INDEX_V);
    if (!toRead.length) return;
    let cancelled = false;
    const queue = [...toRead];
    let done = 0;
    setIndexBusy({ done: 0, total: toRead.length });
    (async () => {
      const worker = async () => {
        while (queue.length && !cancelled) {
          const f = queue.shift();
          try {
            const d = await withAuthRetry((tok) => driveRead(tok, f.id));
            if (!cancelled) ledgerIndexPut(f, d);
          } catch (e) {}
          done++;
          if (!cancelled) setIndexBusy({ done, total: toRead.length });
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (!cancelled) setIndexBusy(null);
    })();
    return () => {
      cancelled = true;
      setIndexBusy(null);
    };
  }, [costsOpen, contactsOpen, activityOpen, accessToken, driveFiles]);
  // a deal's contacts linked to the directory take its latest details
  // v150: only the ones linked to a team card (or surely the same person), never on a sold or dead deal, and with a line
  // in the activity log saying what changed
  useEffect(() => {
    const dir = directory && directory.contacts;
    if (!dir || !dir.length || !dirFresh || stage === "sold" || stage === "dead") return;
    // v153: and whoever signs its lien waivers: a contractor's new email in Contacts reached the deal's contacts, and
    // the waivers went on to the old one
    const sync = (mm) => {
      const cs = syncDealContacts(mm.contacts || [], dir);
      const ps = mm.liens ? lwSyncParties(mm.liens.parties, dir, mm.contacts || [], cs) : null;
      return cs || ps ? { ...mm, ...(cs ? { contacts: cs } : {}), ...(ps ? { liens: { ...mm.liens, parties: ps } } : {}) } : null;
    };
    const next = sync(mgmt);
    if (!next) return;
    setMgmt((mm) => sync(mm) || mm);
    const was = (mgmt.liens && mgmt.liens.parties) || [];
    const mails = next.liens === mgmt.liens ? [] : next.liens.parties.filter((p, k) => (p.email || "") !== (was[k].email || "")).map((p) => `lien waivers for ${lwName(p)} go to ${p.email} (was ${(was.find((x) => x.id === p.id) || {}).email || "none"})`);
    const what = [next.contacts === mgmt.contacts ? "" : ctSyncText(mgmt.contacts || [], next.contacts), ...mails].filter(Boolean).join("; ");
    if (what) addLogEntry(`From the team's contacts: ${what}`);
    // v87: the same update on the last-saved version, so the save doesn't log it a second time as somebody's edit
    const b = baseDataRef.current;
    const bn = b && b.mgmt && sync(b.mgmt);
    if (bn) baseDataRef.current = { ...b, mgmt: bn };
  }, [directory, dirFresh, mgmt.contacts, mgmt.liens, stage]);
  // v150: a contractor payment marked unpaid from Expenses (its line was deleted, or set to Not paid yet), as the Lien
  // waivers tab does it: an unconditional waiver still waiting for a signature is withdrawn at the signing service
  // (v153: void here once the service has withdrawn it; when it can't be reached, that's said, and the request stays)
  const unpayLien = async (payId) => {
    const x = lwPayInfo(mgmt, payId);
    if (!x || !x.p.paidOn) return;
    const C = settings.lienCfg || {};
    const out = !!(x.up && x.up.token && C.url && C.key);
    const gone = (mm) => lwPatchW(mm, x.up.id, { status: "void" });
    setMgmt((mm) => (x.up && !out ? gone(lwUnpaid(mm, payId)) : lwUnpaid(mm, payId)));
    addLogEntry(`Contractor payment ${x.n} marked unpaid`);
    if (!out) return;
    try {
      if (await lwWithdraw(C, x.up.token)) return void signRef.current.run(); // signed before that: filed like the others
      setMgmt(gone);
      addLogEntry(`The unconditional waiver request on payment ${x.n} was withdrawn`);
      if (dealTok.live()) histWall(`Lien waiver request withdrawn at the signing service (payment ${x.n})`);
    } catch (e) {
      setDriveMsg(`⚠ Payment ${x.n} is unpaid again, but its unconditional waiver request couldn't be withdrawn (${e.message}): its link still works. Cancel it on Lien waivers`);
    }
  };
  const openCostResult = async (fid, entryId, item) => {
    const f = driveFiles.find((x) => x.id === fid);
    if (!f) return;
    if (!(loadedRef.current && loadedRef.current.id === fid)) await loadDeal(f, { mode: "expenses" });
    if (loadedRef.current && loadedRef.current.id === fid) {
      goProject("expenses");
      setLedgerFocus({ id: entryId, item: item || null, n: Date.now() });
    }
  };
  // ---- tasks: every active deal's open checklist tasks, per file version; the bell's "seen" mark ----
  const [taskIndex, setTaskIndex] = useState(readTaskIndex);
  const [taskBusy, setTaskBusy] = useState(null);
  const [tasksSeen, setTasksSeen] = useState(readTasksSeen);
  const [taskFocus, setTaskFocus] = useState(null);
  const taskIndexPut = (f, d, mt) => setTaskIndex((ix) => ({ ...ix, [f.id]: taskIndexEntry(d, mt || f.modifiedTime, f.name) }));
  useEffect(() => {
    const t = setTimeout(() => writeTaskIndex(taskIndex), 600);
    return () => clearTimeout(t);
  }, [taskIndex]);
  const markTasksSeen = () => {
    const now = new Date().toISOString();
    setTasksSeen(now);
    writeTasksSeen(now);
  };
  useEffect(() => {
    if (!accessToken || !driveFiles.length) return;
    const ids = new Set(driveFiles.map((f) => f.id));
    if (Object.keys(taskIndex).some((id) => !ids.has(id))) setTaskIndex((ix) => Object.fromEntries(Object.entries(ix).filter(([id]) => ids.has(id))));
    // read the deals that can have tasks (by their summary's stage) when their version isn't indexed yet
    const toRead = driveFiles.filter((f) => summaries[f.id] && TASK_STAGES.includes(summaries[f.id].st) && (!taskIndex[f.id] || taskIndex[f.id].mt !== f.modifiedTime || taskIndex[f.id].v !== TASK_INDEX_V));
    if (!toRead.length) return;
    let cancelled = false;
    const queue = [...toRead];
    let done = 0;
    setTaskBusy({ done: 0, total: toRead.length });
    (async () => {
      const worker = async () => {
        while (queue.length && !cancelled) {
          const f = queue.shift();
          try {
            const d = await withAuthRetry((tok) => driveRead(tok, f.id));
            if (!cancelled) taskIndexPut(f, d);
          } catch (e) {}
          done++;
          if (!cancelled) setTaskBusy({ done, total: toRead.length });
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (!cancelled) setTaskBusy(null);
    })();
    return () => {
      cancelled = true;
      setTaskBusy(null);
    };
  }, [accessToken, driveFiles, summaries]);
  // One deal's file (not the one on screen): read fresh from Drive, changed by fn and written back with its summary, so
  // nothing else in it is touched. Returns the deal before and after, or null when fn changed nothing.
  const writeDeal = async (fid, fn) => {
    const out = await withAuthRetry(async (tok) => {
      const [d0, meta] = await Promise.all([driveRead(tok, fid), driveGetMeta(tok, fid)]);
      if (meta.trashed) throw new Error("the deal was deleted");
      const d = { ...d0, mgmt: withStandardTasks(mergeMgmt(d0.mgmt), inferStage(d0)), actuals: Array.isArray(d0.actuals) ? d0.actuals : [] };
      const next = fn(d);
      if (next.mgmt === d.mgmt && next.actuals === d.actuals && next.photosUrl === d.photosUrl) return null;
      const under = savesIn(d0, meta.modifiedTime),
        sid = uid();
      const data = { ...next, savedAt: new Date().toISOString(), savedBy: userEmail || d.savedBy || "", saves: savesWith(sid, [], under) };
      const sum = summarizeDeal(data);
      const props = summaryToProps(sum, false);
      const res = await driveUpdateFull(tok, fid, data, { name: meta.name, appProperties: props || { sv: null } });
      return { before: d, data, sum, props, res, f: { id: fid, name: meta.name }, chain: [{ id: sid, prev: under[0], base: d }] };
    });
    if (!out) return null;
    wroteDeal(out.f, out.data, out.sum, out.props, out.res.modifiedTime);
    confirmSave({ fid, chain: out.chain, out: out.data, mt: out.res.modifiedTime });
    return out;
  };
  // a deal's file was written: its summary, its line in the lists, its tasks and expenses
  const wroteDeal = (f, data, sum, props, mt) => {
    saveCountRef.current++;
    summaryCacheRef.current[f.id] = { modifiedTime: mt, sum };
    saveSummaryCache(summaryCacheRef.current);
    setSummaries((s2) => ({ ...s2, [f.id]: sum }));
    setDriveFiles((fs) => fs.map((x) => (x.id === f.id ? { ...x, modifiedTime: mt, appProperties: props || x.appProperties } : x)));
    taskIndexPut(f, data, mt);
    ledgerIndexPut(f, data, mt);
  };
  // Change one deal's management data. The open deal changes in place (autosave writes it); any other deal in its file.
  const patchDealFile = async (fid, fn, opts) => {
    if (loadedRef.current && loadedRef.current.id === fid) {
      if (!(opts && opts.noHist)) histStep();
      setMgmtRaw((mg) => fn(mg));
      return;
    }
    const f = driveFiles.find((x) => x.id === fid);
    if (!f) throw new Error("This project is no longer in the Drive folder.");
    const out = await writeDeal(fid, (d) => ({ ...d, mgmt: fn(d.mgmt) }));
    const mBefore = out && out.before.mgmt,
      mAfter = out && out.data.mgmt;
    // v147: Undo reads that deal again and puts back only what this change did (its activity log stays)
    if (!(opts && opts.noHist) && mBefore && mAfter) {
      const b = mBefore,
        a = mAfter;
      const said = undoLines(b, a);
      const back = (from, to, word) => (cur) => ({ ...undoList(from, to, cur), log: [...said.map((t) => logLine(`${word}: ${t}`)), ...cur.log] });
      const what = (() => {
        const ch = dealChanges({ mgmt: b }, { mgmt: a });
        return ch.length ? ch[0].text : "a change";
      })();
      histPush({
        label: `${f.name.replace(/\.json$/i, "")}: ${what}`,
        undo: () => patchDealFile(fid, back(a, b, "Undone"), { noHist: true }),
        redo: () => patchDealFile(fid, back(b, a, "Redone"), { noHist: true }),
      });
    }
  };
  const logLine = (text) => ({ id: uid(), ts: new Date().toISOString(), by: userEmail || "", text, auto: true });
  const setChecklistItem = (ck, id, patch) => (mg) => ({ ...mg, checklists: { ...mg.checklists, [ck]: (mg.checklists[ck] || []).map((i) => (i.id === id ? { ...i, ...patch } : i)) } });
  const toggleTaskFn = (t, done) => (mg) => {
    // a rehab schedule task is the milestone itself
    if (t.ck === "sched") {
      const ms = (mg.rehab.milestones || []).map((x) => (x.id === t.ms ? { ...x, status: done ? "done" : "todo", doneAt: done ? new Date().toISOString() : "", by: done ? userEmail || "" : "" } : x));
      return { ...mg, rehab: { ...mg.rehab, milestones: ms }, log: [logLine(done ? `Milestone done: ${t.label}` : `Milestone reopened: ${t.label}`), ...mg.log] };
    }
    // v157: one task that stands for several (the utilities of a house on the market)
    const next = (t.uts || [{ ck: t.ck, id: t.id }]).reduce((x, u) => setChecklistItem(u.ck, u.id, { done, doneAt: done ? new Date().toISOString() : "", by: done ? userEmail || "" : "" })(x), mg);
    return { ...next, log: [logLine(done ? `Task done: ${t.label}` : `Task reopened: ${t.label}`), ...next.log] };
  };
  const toggleTaskAnywhere = (t, done) => patchDealFile(t.fid, toggleTaskFn(t, done));
  // v95: the open deal's own task lists (its Tasks screen and the Overview's Next up)
  const toggleTaskLive = (t, done) => setMgmt(toggleTaskFn(t, done));
  const setTaskDueLive = (ck, id, due) => setMgmt(setChecklistItem(ck, id, { due: due || undefined }));
  const setTaskWhoLive = (ck, id, who) => setMgmt(setChecklistItem(ck, id, { who: who || undefined }));
  const addTaskLive = (ck, label, due, who) =>
    setMgmt((mg) => ({
      ...mg,
      checklists: { ...mg.checklists, [ck]: [...(mg.checklists[ck] || []), { id: uid(), label, done: false, custom: true, addedAt: new Date().toISOString(), ...(due ? { due } : {}), ...(who ? { who } : {}) }] },
      log: [logLine(`Task added: ${label}`), ...mg.log],
    }));
  const removeTaskLive = (ck, id) => setMgmt((mg) => ({ ...mg, checklists: { ...mg.checklists, [ck]: (mg.checklists[ck] || []).filter((i) => i.id !== id) } }));
  const setTaskDueAnywhere = (t, due) => patchDealFile(t.fid, setChecklistItem(t.ck, t.id, { due: due || undefined }));
  const addTaskAnywhere = (fid, label, due) => {
    const live = loadedRef.current && loadedRef.current.id === fid;
    const st = live ? stage : (summaries[fid] && summaries[fid].st) || (taskIndex[fid] && taskIndex[fid].st);
    const ck = CHECKLIST_OF[st];
    if (!ck || st === "sold") throw new Error("Tasks can be added to deals under contract, in rehab or on the market.");
    return patchDealFile(fid, (mg) => ({
      ...mg,
      checklists: { ...mg.checklists, [ck]: [...(mg.checklists[ck] || []), { id: uid(), label, done: false, custom: true, addedAt: new Date().toISOString(), ...(due ? { due } : {}) }] },
      log: [logLine(`Task added: ${label}`), ...mg.log],
    }));
  };
  const liveTasks = loadedRef.current && loadedRef.current.id && address.trim() && !gone ? { id: loadedRef.current.id, entry: taskIndexEntry(getState(), loadedRef.current.modifiedTime, "") } : null;
  const cards = directory && Array.isArray(directory.contacts) && (dirFresh || directory.contacts.length) ? directory.contacts : null;
  const allTasks = collectTasks(taskIndex, driveFiles, liveTasks, undefined, cards);
  const ownTasks = (() => {
    if (view !== "deal") return { open: [], done: [] };
    const e = liveTasks ? liveTasks.entry : taskIndexEntry(getState(), "", "");
    return { ...e, open: [...e.open, ...insuranceTasks(e.con, cards)] };
  })();
  // v153: signatures of every project's lien waivers: checked when the app opens, on coming back to it, and every 15
  // minutes while it's in front; the signed PDF is filed in Drive and the project's file updated. (It happened only while
  // that project's Lien waivers screen was open: till then its tasks said "not signed", and the PDF wasn't in Drive.)
  const signRef = useRef({ at: 0, busy: false });
  signRef.current.run = async () => {
    const R = signRef.current;
    const C = settingsRef.current.lienCfg || {};
    if (R.busy || !C.url || !C.key || !accessTokenRef.current) return;
    const openId = loadedRef.current && loadedRef.current.id;
    const own = address.trim() || openId ? lwWaiting(mgmt) : [];
    const at = {}; // token -> the project's file
    Object.entries(taskIndex).forEach(([fid, e]) => fid !== openId && ((e && e.sg) || []).forEach((k) => (at[k] = fid)));
    const tokens = [...new Set([...own.map((w) => w.token), ...Object.keys(at)])];
    R.at = Date.now();
    if (!tokens.length) return;
    R.busy = true;
    const tok = dealTok;
    const line = (text) => ({ id: uid(), ts: new Date().toISOString(), by: userEmail || "", text, auto: true });
    const filed = [];
    try {
      const res = await lwApi(C, "status", { tokens });
      for (const it of res.items || []) {
        if (it.status !== "signed" || lwFiling.has(it.token)) continue;
        lwFiling.add(it.token);
        try {
          const w = own.find((x) => x.token === it.token);
          if (w && tok.live()) {
            const x = await lwFileSigned({ mg: mgmt, L: lwOf(mgmt), w, it, address, upload: lienUpload });
            setMgmt((mm) => {
              const n = lwPatchW(mm, w.id, x.patch);
              return { ...n, log: [line(x.text), ...(n.log || [])] };
            });
            if (tok.live()) histWall(`Signed lien waiver from ${x.who} filed`);
            filed.push(`${x.who}, ${splitAddress(address)[0]}`);
          } else {
            const fid = at[it.token] || tok.id;
            const x = fid && (await fileSignedIn(fid, it, line));
            if (x) filed.push(`${x.who}, ${x.where}`);
          }
        } catch (e) {
          console.error(e);
        } finally {
          lwFiling.delete(it.token);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      R.busy = false;
    }
    if (filed.length) {
      setDriveMsg(`✓ Signed lien waiver${filed.length === 1 ? "" : "s"} filed in Drive: ${filed.join("; ")}`);
      clearMsgLater(6000);
    }
  };
  // a waiver signed on a project that isn't on screen: its PDF, then its own file, read fresh. null when someone else's
  // app filed it first
  const fileSignedIn = async (fid, it, line) => {
    const d = await withAuthRetry((t) => driveRead(t, fid));
    const mg = mergeMgmt(d.mgmt);
    const find = (m) => lwWaiting(m).find((x) => x.token === it.token);
    const w = find(mg);
    if (!w) return null;
    let up = null;
    const x = await lwFileSigned({
      mg,
      L: lwOf(mg),
      w,
      it,
      address: d.address || "",
      upload: (file) =>
        withAuthRetry(async (t) => {
          const r = await driveUploadFile(t, settingsRef.current.folderId, file);
          up = r.id;
          return { driveFileId: r.id, name: r.name, mimeType: r.mimeType };
        }),
    });
    const put = (m) => {
      const cur = find(m);
      if (!cur) return m;
      const n = lwPatchW(m, cur.id, x.patch);
      return { ...n, log: [line(x.text), ...(n.log || [])] };
    };
    const where = splitAddress(d.address || "")[0];
    // opened meanwhile: there (autosave writes it)
    if (loadedRef.current && loadedRef.current.id === fid) {
      dealTokRef.current.set.mgmt(put);
      return { ...x, where };
    }
    const out = await writeDeal(fid, (dd) => ({ ...dd, mgmt: put(dd.mgmt) }));
    if (!out && up) withAuthRetry((t) => driveTrash(t, up)).catch(() => {});
    return out ? { ...x, where } : null;
  };
  const signKey = Object.entries(taskIndex)
    .flatMap(([, e]) => (e && e.sg) || [])
    .concat(view === "deal" ? lwWaiting(mgmt).map((w) => w.token) : [])
    .sort()
    .join(",");
  const signOn = !!(accessToken && settings.lienCfg && settings.lienCfg.url && settings.lienCfg.key);
  useEffect(() => {
    if (!signOn || !signKey) return;
    const ms = (typeof window !== "undefined" && window.__DB_SIGN_MS) || 60000; // tests shorten it
    const go = (gap) => !document.hidden && Date.now() - signRef.current.at >= gap && signRef.current.run();
    const first = setTimeout(() => go(2 * ms), Math.min(3000, ms / 4));
    const id = setInterval(() => go(15 * ms), ms);
    const back = () => go(10 * ms);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [signOn, signKey]);
  // who a task can be given to: the team as the app knows it (names from Drive, the people in this deal's log)
  const projectTeam = view === "deal" ? [...new Set([userEmail, ...Object.keys(teamNamesRef.current || {}), ...(mgmt.log || []).map((e) => e.by)].map((e) => String(e || "").toLowerCase()).filter((e) => /@/.test(e)))].sort() : [];
  const doneTasks = [];
  Object.entries(taskIndex).forEach(([fid, e]) => {
    if (!e || !e.done || (liveTasks && liveTasks.id === fid) || !driveFiles.some((f) => f.id === fid)) return;
    e.done.forEach((t) => doneTasks.push({ ...t, fid, key: fid + ":" + t.id, address: e.address || (e.name || "").replace(/\.json$/i, ""), st: e.st }));
  });
  if (liveTasks) liveTasks.entry.done.forEach((t) => doneTasks.push({ ...t, fid: liveTasks.id, key: liveTasks.id + ":" + t.id, address, st: stage }));
  const openTasksScreen = (t) => {
    setPfFilter("tasks");
    goPortfolio();
    if (t) setTaskFocus({ key: t.key, n: Date.now() });
  };
  // a project manager task opens that deal's payments panel on the Expenses page
  const openPmPanel = async (t) => {
    const scroll = () =>
      setTimeout(() => {
        const el = document.getElementById("pm-payments");
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "start", behavior: "smooth" });
      }, 350);
    if (loadedRef.current && loadedRef.current.id === t.fid) {
      goProject("expenses");
      return scroll();
    }
    const f = driveFiles.find((x) => x.id === t.fid);
    if (f) {
      await loadDeal(f, { mode: "expenses" });
      scroll();
    }
  };
  // v83: someone's contact screen, from any name in the app
  const openContact = (c) => {
    if (!c) return;
    setCtSel(ctKeyOf(c, (directoryRef.current && directoryRef.current.contacts) || []));
    setPfFilter("contacts");
    goPortfolio();
  };
  // every project for Contacts: the people on it and what in it is with whom (the open deal live, the rest from the index)
  const contactProjects = () =>
    driveFiles.map((f) => {
      const live = loadedRef.current && loadedRef.current.id === f.id;
      const ix = ledgerIndex[f.id];
      const cs = live ? mgmt.contacts || [] : ix && ix.c ? ix.c.map(([role, name, company, phone, email, dirId, roles]) => ({ role, roles: roles || undefined, name, company, phone, email, dirId })) : [];
      return {
        fid: f.id,
        address: (live && address.trim()) || (ix && ix.ad) || f.name.replace(/\.json$/i, ""),
        st: live ? stage : (summaries[f.id] && summaries[f.id].st) || (ix && ix.st),
        contacts: cs,
        links: live ? contactLinksOf(getState()) : (ix && ix.k) || [],
      };
    });
  // v87: every project's log (the open deal live, the rest from the index) and the team's contacts log, for Activity
  const activityRows = () => {
    const rows = [];
    driveFiles.forEach((f) => {
      const live = loadedRef.current && loadedRef.current.id === f.id;
      const ix = ledgerIndex[f.id];
      const log = live ? mgmt.log || [] : (ix && ix.g) || [];
      const ad = (live && address.trim()) || (ix && ix.ad) || f.name.replace(/\.json$/i, "");
      const st = live ? stage : (summaries[f.id] && summaries[f.id].st) || (ix && ix.st);
      logTidy(log).forEach((e) => rows.push({ ...e, fid: f.id, address: ad, st }));
    });
    ((directory && directory.log) || []).forEach((e) => rows.push({ ...e, fid: null, address: "Team contacts" }));
    return rows;
  };
  // v157: a very long log: its oldest entries aren't in the index, and the screen says so
  const activityCuts = () =>
    driveFiles
      .filter((f) => !(loadedRef.current && loadedRef.current.id === f.id) && ledgerIndex[f.id] && ledgerIndex[f.id].gx > 0)
      .map((f) => ({ fid: f.id, n: ledgerIndex[f.id].gx, address: ledgerIndex[f.id].ad || f.name.replace(/\.json$/i, "") }));
  const openTaskProject = async (fid, mode = "tasks") => {
    if (loadedRef.current && loadedRef.current.id === fid) return goProject(mode);
    const f = driveFiles.find((x) => x.id === fid);
    if (f) await loadDeal(f, { mode });
  };
  const searchAllProjects = (q) => {
    setCostQuery(q || "");
    setPfFilter("costs");
    goPortfolio();
  };
  const summaryReadsRef = useRef(new Set());
  // v151: today, as the dashboards count it: an active deal's summary is good for the day it was worked out on
  const [day, setDay] = useState(todayISO);
  useEffect(() => {
    if (!accessToken || !driveFiles.length) return;
    const cache = summaryCacheRef.current;
    const next = {};
    const toRead = [];
    driveFiles.forEach((f) => {
      // summaries written before v50 have no paperwork flags (dk): re-read those deals once if the flags matter
      // and summaries before v65 don't know the forecast's rehab budget (fr): re-read the active deals once
      // and summaries before v71 don't say where an active deal's money came from (fs): re-read those once too
      // and summaries before v149 (fs 1) don't name the outside lender: re-read the active deals once
      // and summaries before v151 (fs 2) have no forecast, loan date or late tasks: re-read every live deal once; an
      // active one again each day, since its forecast and what's late depend on the date
      // and an active deal's from before v153 (fs 3) has the schedule's first dates: re-read once
      const fresh = (sm) =>
        sm && (sm.dk !== undefined || !DOC_NEEDS[sm.st]) && (sm.st === "dead" || sm.fs >= (ACTIVE_STAGES.includes(sm.st) ? 4 : 3)) && (!ACTIVE_STAGES.includes(sm.st) || sm.fd === day);
      const readKey = f.id + f.modifiedTime + day;
      const fromProps = propsToSummary(f.appProperties);
      const cached = cache[f.id] && cache[f.id].modifiedTime === f.modifiedTime ? cache[f.id].sum : null;
      // v145: the summary in appProperties is the one this app wrote at its last save. appProperties are private to each
      // app, so a file another app changed (n8n drafting the rehab from the seller's photos) keeps the old summary there.
      // When Drive changed the file after the summary's last update, the file is read again.
      if (fresh(fromProps) && !summaryBehind(fromProps, f.modifiedTime)) next[f.id] = fromProps;
      else if (fresh(cached)) next[f.id] = cached;
      else {
        // show what's there while the file is read: of the two, the one worked out last
        const had = [fromProps, cached].filter(Boolean).sort((a, b) => String(b.fd || "").localeCompare(String(a.fd || "")))[0];
        if (had) next[f.id] = had;
        if (!summaryReadsRef.current.has(readKey)) toRead.push(f);
      }
    });
    setSummaries((s) => ({ ...s, ...next }));
    if (!toRead.length) return;
    let cancelled = false;
    toRead.forEach((f) => summaryReadsRef.current.add(f.id + f.modifiedTime + day));
    setSummaryBusy(true);
    const queue = [...toRead];
    (async () => {
      const worker = async () => {
        while (queue.length && !cancelled) {
          const f = queue.shift();
          try {
            const d = await withAuthRetry((tok) => driveRead(tok, f.id));
            ledgerIndexPut(f, d);
            taskIndexPut(f, d);
            const sum = summarizeDeal(d);
            cache[f.id] = { modifiedTime: f.modifiedTime, sum };
            setSummaries((s) => ({ ...s, [f.id]: sum }));
          } catch (e) {
            summaryReadsRef.current.delete(f.id + f.modifiedTime + day);
          }
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      saveSummaryCache(cache);
      if (!cancelled) setSummaryBusy(false);
    })();
    return () => {
      cancelled = true;
      queue.splice(0).forEach((f) => summaryReadsRef.current.delete(f.id + f.modifiedTime + day)); // let the next run pick these up
      setSummaryBusy(false);
    };
  }, [driveFiles, accessToken, day]);
  useEffect(() => {
    if (view === "portfolio" && accessToken) refreshFiles();
  }, [view, accessToken]);
  // v151: an open dashboard follows what the others do, and the deals that come in by email: the list is read again on
  // coming back to the window, on changing dashboards, and every minute and a half while it's in front
  const peekRef = useRef(null);
  peekRef.current = (gap) => {
    const d = todayISO();
    if (d !== day) setDay(d);
    const tok = accessTokenRef.current;
    if (!tok || document.hidden || savingRef.current || Date.now() - listAtRef.current < gap) return;
    listAtRef.current = Date.now();
    refreshFiles(tok, true);
  };
  useEffect(() => {
    if (view !== "portfolio" || !accessToken) return;
    const every = (typeof window !== "undefined" && window.__DB_LIST_MS) || 90000;
    const back = () => peekRef.current(Math.min(15000, every / 2));
    const id = setInterval(() => peekRef.current(every / 2), every);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [view, accessToken]);
  const dashRef = useRef(pfFilter);
  useEffect(() => {
    if (dashRef.current === pfFilter) return;
    dashRef.current = pfFilter;
    if (view === "portfolio" && accessToken) peekRef.current(5000);
  }, [pfFilter]);
  const addLogEntry = (text, extra) =>
    setMgmt((mm) => ({ ...mm, log: [{ id: uid(), ts: new Date().toISOString(), by: userEmail || "", text, auto: true, ...(extra || {}) }, ...mm.log] }));
  const pushActuals = (entries) => setActuals((p) => [...p, ...entries.map((e) => ({ files: [], ...e, id: numId() }))]);
  const snapshotFor = (overrides) => makeUwSnapshot({ ...dealInputs, ...(overrides || {}) }, userEmail, todayISO());
  const refreezeBaseline = () => {
    if (!confirm("Replace the original underwriting with the current numbers?")) return;
    const snap = snapshotFor();
    setUwBaseline({ ...snap, date: (uwBaseline && uwBaseline.date) || todayISO() });
    addLogEntry(`Original underwriting re-frozen: ${fmt(snap.m.netProfit)} projected profit`);
  };
  // deals that reached a later stage without a frozen plan can freeze the current numbers as it
  const freezeBaseline = () => {
    if (uwBaseline) return;
    const snap = snapshotFor();
    setUwBaseline(snap);
    addLogEntry(`Original plan saved from the current numbers: ${fmt(snap.m.netProfit)} projected profit`);
  };
  const applyTransition = (kind, f) => {
    const now = new Date().toISOString();
    const by = userEmail || "";
    const hist = (st, date) => setStageHistory((h) => [...h, { stage: st, date: date || todayISO(), ts: now, by }]);
    if (kind === "contract") {
      const p = f.updatePurchase ? f.price : purchase;
      if (f.updatePurchase && f.price !== purchase) setPurchase(f.price);
      setUwBaseline({ ...snapshotFor({ purchase: p }), date: f.date });
      setMgmt((mm) => ({
        ...mm,
        contract: { ...mm.contract, date: f.date, price: f.price, expectedClosing: f.expectedClosing, inspectionEnd: f.inspectionEnd, emd: f.emd },
        // the last offer becomes the accepted one, unless one of them already is
        offers: acceptedOffer(mm.offers) ? mm.offers : mm.offers.map((o, i) => (i === mm.offers.length - 1 ? { ...o, status: "Accepted" } : o)),
      }));
      // v153: the EMD goes into the ledger the day it's paid, with its own tag, so the closing takes it off the price
      const emdNow = f.logEmd && f.emd > 0 && !(ledgerEmd(actuals) > 0);
      if (emdNow) pushActuals([{ cat: "Acquisition", label: "Earnest money (EMD)", amount: f.emd, date: f.date, tag: "emd" }]);
      setStage("contract");
      hist("contract", f.date);
      addLogEntry(`Under contract at ${fmt(f.price)} — closing expected ${fmtDate(f.expectedClosing)}${emdNow ? `; ${fmt(f.emd)} EMD logged` : ""}`);
    } else if (kind === "rehab") {
      // the final price is an actual: it goes to the closing record and the ledger, not to Flip analysis
      setMgmt((mm) => ({
        ...mm,
        closing: { date: f.closingDate, price: f.price },
        rehab: { ...mm.rehab, startDate: f.started ? f.startDate : "", targetEnd: f.targetEnd },
      }));
      if (f.logPurchase) {
        const emd = ledgerEmd(actuals);
        pushActuals([
          {
            cat: "Acquisition",
            label: emd > 0 ? `Purchase price ${fmt(f.price)}, paid at closing (EMD ${fmt(emd)} logged separately)` : "Purchase price",
            amount: Math.round((f.price - emd) * 100) / 100,
            date: f.closingDate,
            tag: "purchase_price",
          },
        ]);
      }
      setStage("rehab");
      hist("rehab", f.closingDate);
      addLogEntry(
        `Closed on ${fmtDate(f.closingDate)} at ${fmt(f.price)}` +
          (f.started && f.startDate ? `, rehab started ${fmtDate(f.startDate)}` : ", rehab not started yet"),
      );
    } else if (kind === "market") {
      setMgmt((mm) => ({
        ...mm,
        rehab: {
          ...mm.rehab,
          startDate: mm.rehab.startDate || f.rehabStart || "",
          endDate: f.rehabEnd || mm.rehab.endDate,
          // v157: the stages that weren't ticked, when the window was told they're finished
          ...(f.doneStages ? { milestones: (mm.rehab.milestones || []).map((x) => (x.status === "done" ? x : { ...x, status: "done", doneAt: f.rehabEnd && f.rehabEnd < todayISO() ? f.rehabEnd + "T12:00:00.000Z" : now, by })) } : {}),
        },
        listing: {
          ...mm.listing,
          date: f.listDate,
          price: f.listPrice,
          agent: f.agent,
          // the same price on the same day isn't a change of price (back and forward again added it a second time)
          prices: mm.listing.prices.some((x) => x.date === f.listDate && num(x.price) === num(f.listPrice)) ? mm.listing.prices : [...mm.listing.prices, { date: f.listDate, price: f.listPrice }],
          offers: f.dropBuyer ? mm.listing.offers.map((o) => (o.status === "Accepted" ? { ...o, status: "Fell through" } : o)) : mm.listing.offers,
        },
        // v157: a buyer from an earlier time on the market (it gave "-242 days on market" and a closing long past)
        ...(f.dropBuyer ? { buyer: emptyMgmt().buyer } : {}),
      }));
      setStage("market");
      hist("market", f.listDate);
      addLogEntry(`Listed at ${fmt(f.listPrice)}${f.agent ? ` with ${f.agent}` : ""}${f.dropBuyer ? `; the earlier buyer (${fmtDate(mgmt.buyer.date)}) cleared` : ""}${f.doneStages ? "; the open rehab stages marked done" : ""}`);
    } else if (kind === "sold") {
      setActualSale(f.salePrice);
      setMgmt((mm) => ({ ...mm, sale: { ...mm.sale, date: f.saleDate } }));
      const add = [];
      if (f.addInvestor && f.investorAmt > 0)
        add.push({ cat: "Financing", label: "Investor return", amount: f.investorAmt, date: f.saleDate, tag: "investor_return" });
      if (f.addKappaInt && f.kappaIntAmt > 0)
        add.push({ cat: "Financing", label: "Interest on Kappa's loan", amount: f.kappaIntAmt, date: f.saleDate, tag: "kappa_loan_interest" });
      if (f.addRehabInt && f.rehabIntAmt > 0)
        add.push({ cat: "Financing", label: "Internal rehab-loan interest", amount: f.rehabIntAmt, date: f.saleDate, tag: "rehab_loan_interest" });
      if (f.addPurchInt && f.purchIntAmt > 0)
        add.push({ cat: "Financing", label: "Lender interest (purchase loan)", amount: f.purchIntAmt, date: f.saleDate, tag: "purchase_loan_interest" });
      if (add.length) pushActuals(add);
      setStage("sold");
      hist("sold", f.saleDate);
      addLogEntry(`Sold on ${fmtDate(f.saleDate)} for ${fmt(f.salePrice)}${add.length ? `; added to Expenses: ${add.map((x) => `${x.label} ${fmt(x.amount)}`).join(", ")}` : ""}`);
    } else if (kind === "dead") {
      setMgmt((mm) => ({ ...mm, dead: { date: todayISO(), reason: f.reason, note: f.note, fromStage: stage } }));
      setStage("dead");
      hist("dead");
      addLogEntry(`Marked dead — ${f.reason}${f.note ? `: ${f.note}` : ""}`);
    } else if (kind === "back") {
      const prev = STAGES[stageIdx(stage) - 1];
      if (!prev) return;
      if (prev.key === "analyzing") setUwBaseline(null);
      let gone = [];
      if (stage === "sold") {
        setActualSale(0);
        setMgmt((mm) => ({ ...mm, sale: { ...mm.sale, date: "" } }));
        // v151: and, unless told not to, the interest and returns the sale had added
        const drop = (a) => (f && f.dropSale && SALE_TAGS.includes(a.tag)) || (f && f.dropStmt && a.tag === "stmt_sell");
        gone = actuals.filter(drop);
        if (gone.length) setActuals((p) => p.filter((a) => !drop(a)));
      }
      // v157: and what the stage it leaves had said: the rehab's completion, and an offer whose contract fell through
      const end = stage === "market" && f && f.dropEnd ? mgmt.rehab.endDate : "";
      if (end) setMgmt((mm) => ({ ...mm, rehab: { ...mm.rehab, endDate: "" } }));
      const fell = stage === "contract" && f && f.fell ? acceptedOffer(mgmt.offers) : null;
      if (fell) setMgmt((mm) => ({ ...mm, offers: mm.offers.map((o) => (o.status === "Accepted" ? { ...o, status: "Withdrawn" } : o)) }));
      setStage(prev.key);
      hist(prev.key);
      addLogEntry(
        `Moved back from ${stageMeta(stage).label} to ${prev.label}` +
          (fell ? `: the contract at ${fmt(num(fell.amount))} fell through` : "") +
          (end ? `; the rehab's completion date (${fmtDate(end)}) cleared` : "") +
          (gone.length ? `; ${gone.length} ledger ${gone.length === 1 ? "line" : "lines"} of the sale removed: ${gone.map((a) => `${entryTitle(a).title} ${fmt(amtOf(a))}`).join(", ")}` : ""),
      );
    } else if (kind === "restore") {
      const to = (mgmt.dead && mgmt.dead.fromStage) || "analyzing";
      setMgmt((mm) => ({ ...mm, dead: null }));
      setStage(to);
      hist(to);
      addLogEntry(`Restored to ${stageMeta(to).label}`);
    }
    setTransition(null);
    // v95: a new stage opens its details (prices, dates) over the Overview
    if (kind === "analyzing") setMode("underwrite");
    else if (kind !== "dead" && kind !== "back" && kind !== "restore") {
      setMode("overview");
      setStagePanel(kind);
    }
    // the actual closing costs come from the closing statement, into the ledger
    if (kind === "rehab" && f.readStmt) setImportSide("buy", "ledger");
    if (kind === "sold" && f.readStmt) setImportSide("sell", "ledger");
  };
  // v157: files sent together go one by one: one that fails doesn't stop the rest, and what wasn't uploaded stays on the
  // screen by name, with a button that sends only those again
  const [upFail, setUpFail] = useState(null); // { ok, n, bad: [{ file, name, err }], where, again }
  const sendFiles = async (files, one, again) => {
    const tok = dealTok;
    const bad = [];
    let ok = 0;
    for (let i = 0; i < files.length; i++) {
      try {
        await one(files[i], i);
        ok++;
      } catch (e) {
        bad.push({ file: files[i], name: files[i].name || "a file", err: driveSays(e) });
      }
    }
    if (bad.length) {
      setDriveMsg("");
      setUpFail({ ok, n: files.length, bad, where: tok.live() ? "" : splitAddress(String(tok.name || "").replace(/\.json$/i, ""))[0], again });
    }
    return { ok, bad };
  };
  const retryUpload = () => {
    const f = upFail;
    setUpFail(null);
    if (f) f.again(f.bad.map((x) => x.file));
  };
  // a file into the project's documents; it throws when Drive doesn't take it
  const sendDoc = async (file, kind, extra) => {
    const r = await withAuthRetry((tok) => driveUploadFile(tok, settings.folderId, file));
    const doc = { id: uid(), type: "drive_file", driveFileId: r.id, name: r.name, mimeType: r.mimeType, size: r.size, kind: kind || "", date: todayISO(), ...(extra || {}) };
    // v150: another deal opened while it was on its way: it still goes to the deal it was uploaded to (setMgmt)
    if (dealTok.live()) histUploaded([r.id]);
    setMgmt((mm) => ({ ...mm, docs: [...mm.docs, doc] }));
    return doc;
  };
  const uploadDealDocs = async (files, kindOf) => {
    if (!accessToken || !settings.folderId) {
      setDriveMsg("⚠ Connect Google Drive first");
      clearMsgLater(3000);
      return 0;
    }
    setDocUploading(dealTok);
    try {
      if (dealTok.live()) histFlush();
      const into = new Set();
      const r = await sendFiles(files, async (f) => into.add(docFolderFor(await sendDoc(f, kindOf(f)))), (l) => uploadDealDocs(l, kindOf));
      if (dealTok.live() && r.ok && !r.bad.length) {
        setDriveMsg(`✓ ${r.ok === 1 ? "File" : `${r.ok} files`} uploaded${into.size === 1 ? ` to ${docFolder([...into][0]).l}` : ""}`);
        clearMsgLater(2500);
      }
      return r.ok;
    } finally {
      setDocUploading((c) => (c === dealTok ? null : c));
    }
  };
  const uploadDealDoc = async (file, kind, extra) => {
    if (!accessToken || !settings.folderId) {
      setDriveMsg("⚠ Connect Google Drive first");
      clearMsgLater(3000);
      return null;
    }
    setDocUploading(dealTok);
    try {
      if (dealTok.live()) histFlush();
      const doc = await sendDoc(file, kind, extra);
      if (dealTok.live()) {
        setDriveMsg("✓ File uploaded");
        clearMsgLater(2000);
      }
      return doc;
    } catch (e) {
      setDriveMsg(`❌ ${file.name} wasn't uploaded${dealTok.live() ? "" : ` to ${String(dealTok.name).replace(/\.json$/i, "")}`}: ${driveSays(e)}`);
      return null;
    } finally {
      setDocUploading((c) => (c === dealTok ? null : c));
    }
  };
  // ---- saved AI analyses ----
  const saveAnalysis = (r) => {
    const rec = { id: uid(), date: new Date().toISOString(), by: userEmail || "", appliedAt: null, review: null, ...r };
    setMgmt((mm) => ({ ...mm, analyses: [rec, ...(mm.analyses || [])] }));
    return rec;
  };
  const updateAnalysis = (id, patch) =>
    id && setMgmt((mm) => ({ ...mm, analyses: (mm.analyses || []).map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  const deleteAnalysis = (a) => {
    if (!confirm(`Delete the saved analysis of "${a.fileName}"? The document itself and anything already applied stay.`)) return;
    setMgmt((mm) => ({ ...mm, analyses: (mm.analyses || []).filter((x) => x.id !== a.id) }));
  };
  const openAnalysis = (a) => setAiModal({ kind: a.kind, side: a.side, existing: a });
  // Keep the analysed document with the deal: upload a local file, or list a Drive file under Documents.
  // v83: who: the contact the document is with (the contractor of an agreement or a bid), so it shows on their screen
  const attachSource = async (source, analysisId, kindLabel, who) => {
    if (!source) return;
    const tag = who && (who.name || who.company || who.email) ? { who: ctWho(who) } : {};
    if (source.kind === "drive") {
      const f = source.file;
      setMgmt((mm) =>
        mm.docs.some((d) => d.driveFileId === f.id)
          ? { ...mm, docs: mm.docs.map((d) => (d.driveFileId === f.id && !d.who && tag.who ? { ...d, ...tag } : d)) }
          : { ...mm, docs: [...mm.docs, { id: uid(), type: "drive_file", driveFileId: f.id, name: f.name, mimeType: f.mimeType, size: f.size, kind: kindLabel, date: todayISO(), ...tag }] },
      );
      updateAnalysis(analysisId, { driveFileId: f.id });
    } else {
      const doc = await uploadDealDoc(source.file, kindLabel, tag);
      if (doc) updateAnalysis(analysisId, { driveFileId: doc.driveFileId });
    }
  };
  const driveApi = {
    search: (q) => withAuthRetry((tok) => driveSearchDocs(tok, q)),
    info: (id) => withAuthRetry((tok) => driveFileInfo(tok, id)),
    download: (f) => withAuthRetry((tok) => payloadFromDrive(tok, f)),
  };
  // An invoice becomes one ledger entry; the file is kept with the deal and attached to it.
  const applyInvoice = async ({ entry, source, keep }) => {
    const id = numId();
    setActuals((p) => [...p, { ...entry, tag: "invoice", files: [], id }]);
    setAiModal(null);
    addLogEntry(`Invoice logged: ${entry.label}, ${fmt2(entry.amount)}${entry.inv ? `, no. ${entry.inv}` : ""}${entry.unpaid ? ", not paid yet" : ""}`);
    setDriveMsg("✓ Added to the ledger");
    clearMsgLater(2500);
    if (!keep || !source) return;
    const vendorTag = entry.vendor ? { who: ctWho({ company: entry.vendor }) } : {};
    let ref = null;
    if (source.kind === "drive") {
      const f = source.file;
      ref = { type: "drive_file", driveFileId: f.id, name: f.name, mimeType: f.mimeType, size: f.size };
      setMgmt((mm) => (mm.docs.some((d) => d.driveFileId === f.id) ? mm : { ...mm, docs: [...mm.docs, { id: uid(), ...ref, kind: "Invoice", date: todayISO(), ...vendorTag }] }));
    } else {
      const doc = await uploadDealDoc(source.file, "Invoice", vendorTag);
      if (doc) ref = { type: "drive_file", driveFileId: doc.driveFileId, name: doc.name, mimeType: doc.mimeType, size: doc.size };
    }
    if (ref) setActuals((p) => p.map((a) => (a.id === id ? { ...a, files: [...(a.files || []), ref] } : a)));
  };
  // v92: a contractor's SOW, bid or agreement → work packages (mgmt.rehab.packages), their stages (the contractor's
  // sections, with the line items as printed) and their payments in Lien waivers, to the package's contractor.
  // Payments already paid, or with waivers sent, are never replaced. A stage read again under the same name keeps its
  // id and progress (so expenses assigned to it, the Schedule and payments tied to it stay).
  // v153: so does one whose name changed: each new stage says which old ones it takes over (st.takes, from the review).
  // It keeps the first one's id and progress; what was tied to the others moves to it. planStart: the document's start
  // date, saved only here, with the rest
  const applyScope = ({ analysisId, kind, packages, review, opts, repairTotal: rt, signed, planStart, contractor, source, docType }) => {
    const c = contractor || {};
    const today = todayISO();
    const known = new Set([...(mgmt.rehab.milestones || []), ...pkList(mgmt).flatMap((k) => k.parked || [])].map((x) => x.id));
    const moved = {}; // old stage id -> the stage that took it over
    packages.forEach((P) =>
      ((P.stagesMode === "replace" && P.stages) || []).forEach((st) => {
        const ids = (st.takes || []).filter((x) => known.has(x));
        ids.slice(1).forEach((x) => (moved[x] = ids[0]));
      }),
    );
    const now = (id) => moved[id] || id;
    if (Object.keys(moved).length) setActuals((p) => p.map((a) => (a.bl && moved[String(a.bl).slice(3)] && /^ms:/.test(a.bl) ? { ...a, bl: "ms:" + now(a.bl.slice(3)) } : a)));
    setMgmt((mm) => {
      let ms = [...mm.rehab.milestones];
      let pkl = pkList(mm).map((x) => ({ ...x }));
      const anyPays = packages.some((P) => P.pays && P.pays.length && P.status !== "dropped");
      let L = mm.liens ? lwOf(mm) : anyPays ? lwStartFrom(mm, settings.lienCfg || {}) : null;
      // stages from an earlier reading, in no package: replaced (one with the same name passes on its progress)
      let legacyAt = -1;
      const legacyPool = [];
      if (opts.legacyMs && packages.some((P) => P.stages && P.stagesMode === "replace")) {
        legacyAt = ms.findIndex((x) => !x.pk);
        ms.forEach((x) => !x.pk && legacyPool.push(x));
        ms = ms.filter((x) => !!x.pk);
      }
      // payments from an earlier reading, in no package, with nothing sent or paid: replaced by the document's
      if (L && anyPays && opts.payMode === "replace") L = { ...L, payments: L.payments.filter((q) => q.pk || lwLocked(L, q)) };
      const carry = ({ id, label, budget, scope, items, pk, src, scaled, ...rest }) => rest;
      const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
      const ids = [];
      const statusTo = [];
      let lastAt = -1;
      packages.forEach((P, n) => {
        const ex = P.match ? pkl.find((x) => x.id === P.match) : null;
        const id = ex ? ex.id : uid();
        ids[n] = id;
        const keep = P.status === "keep";
        const pk = ex ? { ...ex } : { id, name: P.name, kind: P.kind, status: "open", optional: false, amount: 0, who: null, bid: null };
        if (!keep) {
          if (P.amount > 0) pk.amount = P.amount;
          if (c.company || c.name) pk.who = { company: c.company || "", name: c.name || "", email: c.email || "", phone: c.phone || "" };
          if (!pk.bid && P.amount > 0) pk.bid = { company: c.company || c.name || "", amount: P.amount, src: analysisId || "" };
          if (analysisId) pk.src = analysisId;
          pk.kind = P.kind;
          if (P.status === "signed") pk.signedOn = (signed && signed.date) || pk.signedOn || today;
          statusTo[n] = P.status;
        }
        const parked = pk.status === "dropped";
        // the stages: the contractor's sections
        let stages = parked ? pk.parked || [] : ms.filter((x) => x.pk === id);
        if (P.stages && P.stagesMode === "replace") {
          const own = [...stages];
          const pull = (list, f) => {
            const k = list.findIndex(f);
            return k >= 0 ? list.splice(k, 1)[0] : null;
          };
          const fresh = P.stages.map((st) => {
            const tk = (st.takes || []).filter((x) => known.has(x));
            // others that go into it: their progress counts as part of it done, never as all of it
            const more = tk.slice(1).map((id) => pull(own, (y) => y.id === id) || pull(legacyPool, (y) => y.id === id));
            const prev = tk.length ? pull(own, (y) => y.id === tk[0]) || pull(legacyPool, (y) => y.id === tk[0]) : pull(own, (y) => same(y.label, st.label)) || pull(legacyPool, (y) => same(y.label, st.label));
            const begun = (y) => !!y && (y.status === "done" || y.status === "doing");
            return { ...(prev ? carry(prev) : { status: "todo" }), ...(!begun(prev) && more.some(begun) ? { status: "doing" } : {}), id: prev ? prev.id : uid(), label: st.label, budget: st.budget, scope: st.scope, items: st.items, pk: id, src: "sow" };
          });
          if (parked) pk.parked = fresh;
          else {
            let at = ms.findIndex((x) => x.pk === id);
            ms = ms.filter((x) => x.pk !== id);
            if (at < 0) at = lastAt >= 0 ? lastAt : legacyAt >= 0 ? legacyAt : ms.length;
            at = Math.min(at, ms.length);
            ms = [...ms.slice(0, at), ...fresh, ...ms.slice(at)];
            lastAt = at + fresh.length;
          }
          stages = fresh;
        } else if (!parked && stages.length) lastAt = ms.lastIndexOf(stages[stages.length - 1]) + 1;
        // the payments, to the package's contractor (listed in Who can file a lien, or added)
        if (P.pays && P.pays.length && L && P.status !== "dropped") {
          const w = pk.who || c;
          let party = lwPartyFor(L, w);
          if (!party && (w.company || w.name)) {
            party = { id: uid(), role: "contractor", company: w.company || w.name || "", name: w.company ? w.name || "" : "", email: w.email || "", phone: w.phone || "", trade: "" };
            L = { ...L, parties: [...L.parties, party] };
          } else if (party) {
            const fill = { email: party.email || w.email || "", phone: party.phone || w.phone || "", name: party.name || (party.company ? w.name || "" : "") };
            L = { ...L, parties: L.parties.map((x) => (x.id === party.id ? { ...x, ...fill } : x)) };
          }
          const msFor = (x) => x.ms || (x.stage >= 0 && P.stagesMode === "replace" ? (stages[x.stage] || {}).id || "" : (stages.find((y) => same(y.label, x.stageName)) || {}).id || "");
          const fresh = P.pays.map((x) => ({
            id: uid(),
            pk: id,
            ...(party ? { party: party.id } : {}),
            amount: x.amount,
            note: x.note,
            planned: x.wk ? "" : x.date || "",
            ms: x.wk ? "" : msFor(x),
            ...(x.wk > 0 ? { wk: x.wk } : {}),
            ...(x.printed ? { printed: x.printed } : {}),
            through: "",
            final: !!x.final,
            paidOn: "",
            subs: [],
          }));
          let pays = L.payments.filter((q) => !(opts.payMode === "replace" && q.pk === id && !lwLocked(L, q)));
          if (fresh.some((x) => x.final)) pays = pays.map((q) => (q.pk === id && q.final && !q.paidOn ? { ...q, final: false } : q));
          const at = pays.map((q) => q.pk).lastIndexOf(id);
          L = { ...L, payments: at >= 0 ? [...pays.slice(0, at + 1), ...fresh, ...pays.slice(at + 1)] : [...pays, ...fresh] };
        }
        pkl = ex ? pkl.map((x) => (x.id === id ? pk : x)) : [...pkl, pk];
      });
      // a package that starts after another one (the garage after the house): its weekly draws count from there
      packages.forEach((P, n) => {
        if (P.after == null || P.after < 0 || P.status === "keep") return;
        const m = packages.findIndex((Q) => Q.idx === P.after);
        if (m >= 0 && ids[m] !== ids[n]) pkl = pkl.map((x) => (x.id === ids[n] && !x.start ? { ...x, after: ids[m] } : x));
      });
      if (Object.keys(moved).length) {
        ms = ms.map((x) => (Array.isArray(x.after) && x.after.some((y) => moved[y]) ? { ...x, after: [...new Set(x.after.map(now))].filter((y) => y !== x.id) } : x));
        if (L) L = { ...L, payments: L.payments.map((q) => (q.ms && moved[q.ms] ? { ...q, ms: now(q.ms) } : q)) };
      }
      let next = { ...mm, rehab: { ...mm.rehab, milestones: ms, packages: pkl, ...(planStart ? { sched: { ...(mm.rehab.sched || {}), start: planStart } } : {}) }, ...(L ? { liens: L } : {}) };
      if (Object.keys(moved).length && next.pm && (next.pm.installments || []).some((x) => moved[String(x.when || "").slice(3)]))
        next = { ...next, pm: { ...next.pm, installments: next.pm.installments.map((x) => (moved[String(x.when || "").slice(3)] ? { ...x, when: "ms:" + now(String(x.when).slice(3)) } : x)) } };
      // statuses last: "Not doing" puts the stages aside and drops its unsent payments; picking one up brings them back
      packages.forEach((P, n) => {
        if (!statusTo[n]) return;
        next = pkSetStatus(next, ids[n], statusTo[n] === "optional" ? "open" : statusTo[n], statusTo[n] === "optional");
      });
      if (opts.addContact && (c.company || c.name) && !next.contacts.some((x) => sameContact(x, c)))
        next = { ...next, contacts: [...next.contacts, { id: uid(), role: "Contractor", name: c.name || "", company: c.company || "", phone: c.phone || "", email: c.email || "" }] };
      return next;
    });
    if (opts.setRepair && rt > 0) {
      setUseRepairBuilder(false);
      setManualRepair(Math.round(rt));
    }
    const what = packages
      .map((P) => {
        const st = P.status === "keep" ? "" : ` ${PK_STATUS_LABEL[P.status === "optional" ? "optional" : P.status] || ""}`.toLowerCase();
        const bits = [P.stages && P.stagesMode === "replace" ? `${P.stages.length} stage${P.stages.length === 1 ? "" : "s"}` : "", P.pays && P.pays.length && P.status !== "dropped" ? `${P.pays.length} payment${P.pays.length === 1 ? "" : "s"}` : ""].filter(Boolean);
        return `${P.name}${st}${P.amount > 0 && P.status !== "keep" ? ` ${fmt(P.amount)}` : ""}${bits.length ? ` (${bits.join(", ")})` : ""}`;
      })
      .join("; ");
    addLogEntry(`Read ${kind === "contract" ? "the contractor agreement" : "the scope of work"}${c.company ? ` from ${c.company}` : ""}${signed ? " (signed)" : ""}: ${what}${opts.setRepair && rt > 0 ? `; rehab estimate set to ${fmt(rt)}` : ""}${planStart ? `; planned start ${fmtDate(planStart)}` : ""}`);
    updateAnalysis(analysisId, { review, appliedAt: new Date().toISOString(), appliedBy: userEmail || "" });
    setAiModal(null);
    if (opts.saveDoc && source) attachSource(source, analysisId, `${kind === "contract" ? "Contractor agreement" : "Scope of Work"}${docType ? ` (${docType})` : ""}`, c.company || c.name ? c : null);
    setDriveMsg("✓ Applied");
    clearMsgLater(2500);
  };
  const applyImport = ({ analysisId, side, lines, review, price, purchaseEntry, credits, closingDate, opts, source, docType }) => {
    const date = closingDate || todayISO();
    // Flip analysis (the estimate) is never changed by a statement: only the actuals are.
    const fixPurchase = side === "buy" && purchaseEntry && (opts.addPurchase || opts.replacePurchase);
    if (opts.addLedger || fixPurchase) {
      const tag = `stmt_${side}`;
      let entries = [];
      if (opts.addLedger) {
        const items = lines.map((l) => ({ cat: ledgerCatForTarget(l.target, side), label: l.description, amount: Math.round(l.amount * 100) / 100 }));
        if (opts.combine && items.length > 1) {
          // one entry per category; a category with a single line keeps that line's text
          const name = {
            Acquisition: "Closing costs from the purchase statement",
            Selling: "Closing costs from the sale statement",
            Holding: "Prorations and adjustments from the statement",
            Financing: "Lender fees and interest from the statement",
          };
          const by = {};
          items.forEach((it) => (by[it.cat] = by[it.cat] || []).push(it));
          entries = Object.entries(by).map(([cat, its]) => ({
            cat,
            label: its.length === 1 ? its[0].label : `${name[cat] || "From the statement"} (${its.length} items)`,
            amount: Math.round(its.reduce((t, x) => t + x.amount, 0) * 100) / 100,
            items: its.length > 1 ? its.map((x) => ({ label: x.label, amount: x.amount })) : undefined,
            date,
            tag,
          }));
        } else entries = items.map((it) => ({ ...it, date, tag }));
      }
      if (fixPurchase)
        entries.unshift({
          cat: "Acquisition",
          label: purchaseEntry.label,
          amount: purchaseEntry.amount,
          items: purchaseEntry.items && purchaseEntry.items.length > 1 ? purchaseEntry.items : undefined,
          date,
          tag: "purchase_price",
        });
      // v150: the previous import's lines go only when this one has lines to put in their place
      const swap = opts.addLedger && opts.replacePrev && lines.length > 0;
      const goes = (a) => (swap && a.tag === tag) || (fixPurchase && a.tag === "purchase_price");
      const ids = entries.map(() => numId());
      setActuals((p) => [...p.filter((a) => !goes(a)), ...ledgerCarry(p.filter(goes), entries.map((e, k) => ({ files: [], ...e, id: ids[k] })))]);
    }
    // the seller's credits count in the ledger as credits (a re-import with credits replaces the previous ones)
    if (side === "buy" && opts.countCredits && (credits || []).some((c) => c.amount > 0)) {
      const add = credits.filter((c) => c.amount > 0).map((c) => ({ files: [], ...creditEntryFor(c, date), id: numId() }));
      setActuals((p) => [...p.filter((a) => a.tag !== STMT_CREDIT_TAG), ...ledgerCarry(p.filter((a) => a.tag === STMT_CREDIT_TAG), add)]);
      // credits kept aside by v43-v47 are now covered by these entries: the migration must not add them again
      setMgmt((mm) => (mm.credits && mm.credits.length ? { ...mm, credits: mm.credits.map((c) => ({ ...c, used: null, counted: true })) } : mm));
    }
    if (side === "sell" && opts.setPrice && price > 0) {
      setActualSale(price);
      setMgmt((mm) => ({ ...mm, sale: { ...mm.sale, date: mm.sale.date || closingDate || "" } }));
    }
    const costs = lines.reduce((s, l) => s + l.amount, 0);
    addLogEntry(`Imported ${side === "buy" ? "purchase" : "sale"} closing statement — ${lines.length} lines, ${fmt(costs)} in costs`);
    updateAnalysis(analysisId, { side, review, appliedAt: new Date().toISOString(), appliedBy: userEmail || "" });
    setAiModal(null);
    if (opts.saveDoc && source) attachSource(source, analysisId, `${side === "buy" ? "Purchase" : "Sale"} closing statement${docType ? ` (${docType})` : ""}`);
    setDriveMsg("✓ Statement applied");
    clearMsgLater(2500);
  };
  const openFromPortfolio = (f, opts) => loadDeal(f, opts);
  const navCounts = stageCounts(driveFiles, summaries);
  // standard tasks a purchased property gets (insurance), as soon as the deal is in rehab
  useEffect(() => {
    setMgmt((mg) => withStandardTasks(mg, stage));
  }, [stage, mgmt.checklists]);
  // the Forecast tab is for deals between contract and sale
  const hiddenRef = useRef(false);
  useEffect(() => {
    // the first time the stage isn't the deal's yet (bootScreen checked it)
    if (!hiddenRef.current) return void (hiddenRef.current = true);
    if (projectHidden(stage).includes(mode)) setMode("overview");
  }, [mode, stage]);
  const goProject = (k, anchor) => {
    setView("deal");
    setMode(normMode(k));
    setStagePanel(null);
    if (anchor)
      setTimeout(() => {
        const el = document.getElementById(anchor);
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "start", behavior: "smooth" });
      }, 60);
    else window.scrollTo({ top: 0 });
  };
  const [railCollapsed, setRailCollapsed] = useState(readRailCollapsed);
  const toggleRail = () =>
    setRailCollapsed((c) => {
      try {
        localStorage.setItem(RAIL_KEY, c ? "0" : "1");
      } catch (e) {}
      return !c;
    });
  const goPortfolio = () => {
    setLoadOpen(false);
    setView("portfolio");
    window.scrollTo({ top: 0 });
  };
  // ---- Back / Forward: each screen (dashboard, deal + tab) is a browser history entry ----
  // The URL doesn't change; the screen lives in history.state, with the scroll position.
  const loadedId = loadedRef.current ? loadedRef.current.id : null;
  const screen = view === "deal" ? { v: "deal", f: loadedId, m: mode } : { v: "portfolio", d: normDash(pfFilter), ...(normDash(pfFilter) === "contacts" && ctSel ? { c: ctSel } : {}) };
  const screenKey = JSON.stringify(screen);
  const navRef = useRef({ ready: false, target: null, timer: null });
  const [navIndex, setNavIndex] = useState(0);
  const [navTick, setNavTick] = useState(0);
  useEffect(() => {
    const n = navRef.current;
    const hs = window.history.state || {};
    const st = { ...screen, key: screenKey, i: hs.i || 0, y: 0 };
    try {
      if (!n.ready) {
        // first render (or a reload): keep the position in the history stack
        n.ready = true;
        try {
          window.history.scrollRestoration = "manual";
        } catch (e) {}
        const y = bootRef.current.y || 0;
        window.history.replaceState({ ...st, y: hs.key === screenKey ? hs.y || 0 : y }, "");
        setNavIndex(st.i);
        if (y && view === "deal") setTimeout(() => window.scrollTo(0, y), 60);
        return;
      }
      // v157: a window that just closed is still taking its entry back: after it
      if (OV.self) return void (OV.after = () => setNavTick((x) => x + 1));
      if (n.target) {
        // restoring an entry after Back / Forward: update it, don't add one
        window.history.replaceState({ ...st, y: hs.y || 0 }, "");
        if (n.target === screenKey) n.target = null;
        return;
      }
      if (hs.key === screenKey) return;
      // a new deal that was just saved for the first time is still the same screen
      if (hs.v === "deal" && !hs.f && screen.v === "deal" && screen.f && hs.m === screen.m) {
        window.history.replaceState({ ...st, y: hs.y || 0 }, "");
        return;
      }
      // v157: opened from a window or a panel: it takes that entry's place. One that stays open gets its entry back
      window.history[hs.ov ? "replaceState" : "pushState"]({ ...st, i: (hs.i || 0) + 1 }, "");
      if (hs.ov) OV.open.forEach(ovPush);
      setNavIndex((hs.i || 0) + 1);
    } catch (e) {}
  }, [screenKey, navTick]);
  useEffect(() => {
    try {
      if (view === "deal") localStorage.setItem(MODE_KEY, JSON.stringify({ v: "deal", f: loadedId, m: mode }));
    } catch (e) {}
  }, [screenKey]);
  // remember the scroll position of the current entry
  useEffect(() => {
    let t = null;
    const h = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        try {
          const hs = window.history.state;
          if (hs && hs.key) window.history.replaceState({ ...hs, y: Math.round(window.scrollY) }, "");
        } catch (e) {}
      }, 400);
    };
    window.addEventListener("scroll", h, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", h);
    };
  }, []);
  const popRef = useRef(null);
  popRef.current = (e) => {
    const s = e.state;
    if (!s || !s.v || OV.self) return;
    if (s.key === screenKey) return setNavIndex(s.i || 0); // back from something that covered this same screen
    const n = navRef.current;
    const restoreScroll = () => setTimeout(() => window.scrollTo(0, s.y || 0), 60);
    const settle = () => {
      clearTimeout(n.timer);
      n.timer = setTimeout(() => (n.target = null), 3000);
    };
    setNavIndex(s.i || 0);
    if (s.v === "portfolio") {
      n.target = s.key;
      setLoadOpen(false);
      setView("portfolio");
      setPfFilter(s.d);
      setCtSel(s.c || null);
      restoreScroll();
      return;
    }
    const cur = loadedRef.current ? loadedRef.current.id : null;
    if (s.f === cur) {
      n.target = s.key;
      setView("deal");
      setMode(normMode(s.m));
      restoreScroll();
      return;
    }
    // a different deal: open it from Drive (asking first if this one has unsaved changes)
    const file = s.f ? driveFiles.find((x) => x.id === s.f) : null;
    if (!file || !accessToken) {
      n.target = JSON.stringify({ v: "portfolio", d: normDash(pfFilter) });
      setView("portfolio");
      return;
    }
    const go = () => {
      n.target = s.key;
      openDeal(file).then(() => {
        if (loadedRef.current && loadedRef.current.id === s.f && s.m !== "overview") setMode(normMode(s.m));
        settle();
      });
    };
    if (!dirty) return go();
    const here = { ...screen, key: screenKey, i: (s.i || 0) + 1, y: Math.round(window.scrollY) };
    flushSave().then((ok) => {
      if (ok) return go();
      // can't save: stay on this deal until the user decides; put its entry back
      try {
        window.history.pushState(here, "");
        setNavIndex(here.i);
      } catch (err) {}
      if (!conflictRef.current) setPendingAction({ kind: "load", file });
    });
  };
  useEffect(() => {
    const h = (e) => popRef.current && popRef.current(e);
    window.addEventListener("popstate", h);
    return () => window.removeEventListener("popstate", h);
  }, []);
  const goBack = () => window.history.back();
  useEffect(() => {
    setStagePanel(null);
    setTaskList("all");
    setDocFolderSel("all");
    setBriefOpen(false);
  }, [loadedId, view]);
  // v98: public records from the county as soon as the deal has a full address (free, no key). One lookup per
  // address, kept with the deal (mgmt.records); the size and year built fill in when the deal has none yet.
  const [recStatus, setRecStatus] = useState({ busy: false, err: "", for: "" });
  const recTried = useRef({});
  const recAddr = useRef("");
  recAddr.current = view === "deal" ? address.trim() : "";
  const lookupRecords = async (a) => {
    if (!a) return;
    recTried.current[a.toLowerCase()] = true;
    setRecStatus({ busy: true, err: "", for: a });
    try {
      const r = await fetchPublicRecords(a);
      if (recAddr.current !== a) return; // another deal (or address) by now
      // v154: the county didn't answer and the state's copy did: what the county said before is worth more
      const had = mgmt.records;
      if (r.instead && had && !had.none && !had.partial && String(had.for || "").toLowerCase() === a.toLowerCase())
        return setRecStatus({ busy: false, err: `${r.instead} didn't answer. This is its record from ${fmtDate(String(had.at).slice(0, 10))}.`, for: a });
      setMgmt((mm) => ({ ...mm, records: r }));
      // v154: only a record that is surely of this house fills the deal's size and year
      if (prSure(r, a)) {
        if (r.sqft) setSqft((v) => (num(v) ? v : r.sqft));
        if (r.year) setYearBuilt((v) => (num(v) ? v : r.year));
      }
      setRecStatus({ busy: false, err: "", for: a });
    } catch (e) {
      if (recAddr.current === a) setRecStatus({ busy: false, err: e.message || "The county's records didn't answer.", for: a });
    }
  };
  const recFor = mgmt.records && mgmt.records.for ? String(mgmt.records.for).toLowerCase() : "";
  useEffect(() => {
    const a = address.trim();
    if (typeof window !== "undefined" && window.__recordsAuto === false) return;
    if (view !== "deal" || !prReady(a) || recFor === a.toLowerCase() || recTried.current[a.toLowerCase()]) return;
    const id = setTimeout(() => lookupRecords(a), 2500);
    return () => clearTimeout(id);
  }, [address, view, recFor]);
  // v116: web research (Perplexity, through Kappa's n8n, with the user's Google sign-in): beds, baths, basement,
  // parking… with their sources, and a neighborhood overview. Once per address, after the county's records (they tell
  // it which parcel to look for), kept with the deal (mgmt.research). Not by itself for sold or dead deals.
  const [rsStatus, setRsStatus] = useState({ busy: false, err: "", for: "" });
  const rsTried = useRef({});
  const lookupResearch = async (a) => {
    if (!a) return;
    rsTried.current[a.toLowerCase()] = true;
    setRsStatus({ busy: true, err: "", for: a });
    try {
      const rec = mgmt.records && mgmt.records.for && mgmt.records.for.toLowerCase() === a.toLowerCase() ? mgmt.records : null;
      const j = await withAuthRetry((tok) => fetchResearch(tok, a, rec));
      if (recAddr.current !== a) return; // another deal (or address) by now
      const r = rsNormalize(j, a);
      setMgmt((mm) => ({ ...mm, research: r }));
      const lv = r.facts.living_sqft ? rsNum(r.facts.living_sqft.v) : 0;
      const yb = r.facts.year_built ? rsNum(r.facts.year_built.v) : 0;
      if (lv > 100) setSqft((v) => (num(v) ? v : lv));
      if (yb > 1700) setYearBuilt((v) => (num(v) ? v : yb));
      setRsStatus({ busy: false, err: "", for: a });
    } catch (e) {
      if (recAddr.current === a) setRsStatus({ busy: false, err: e.message || "The web research didn't come back.", for: a });
    }
  };
  const rsFor = mgmt.research && mgmt.research.for ? String(mgmt.research.for).toLowerCase() : "";
  useEffect(() => {
    const a = address.trim();
    if (typeof window !== "undefined" && window.__researchAuto === false) return;
    if (view !== "deal" || !accessToken || !prReady(a) || rsFor === a.toLowerCase() || rsTried.current[a.toLowerCase()]) return;
    if (stage === "sold" || stage === "dead") return;
    const recAuto = !(typeof window !== "undefined" && window.__recordsAuto === false);
    const recDone = recFor === a.toLowerCase() || (recStatus.for === a && !recStatus.busy && !!recStatus.err) || !recAuto;
    if (!recDone) return;
    const id = setTimeout(() => lookupResearch(a), 1500);
    return () => clearTimeout(id);
  }, [address, view, rsFor, recFor, recStatus.busy, recStatus.err, accessToken, stage]);
  const [briefOpen, setBriefOpen] = useState(false);
  // v150: what happened to the brief's link (created, updated, removed) is a fact outside the app, like a line of the
  // activity log: Undo doesn't take it back
  const setBriefPub = (pub, text) => {
    const on = dealTok.live();
    if (on) histFlush();
    setMgmt((mm) => ({ ...mm, brief: { ...(mm.brief || {}), pub: pub || undefined }, log: [logLine(text), ...mm.log] }));
    if (on) setHistSync((n) => n + 1);
  };
  const sameAddr = (x) => (x && x.for && x.for.toLowerCase() === address.trim().toLowerCase() ? x : null);
  const gradeCardRef = useRef(null);
  const [showStickyGrade, setShowStickyGrade] = useState(false);
  useEffect(() => {
    const el = gradeCardRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => setShowStickyGrade(!entry.isIntersecting), {
      threshold: 0,
      rootMargin: "-8px 0px 0px 0px",
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [mode, view]);
  const STICKY_COLLAPSED_KEY = "kappa_sticky_grade_collapsed";
  const [stickyCollapsed, setStickyCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STICKY_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(STICKY_COLLAPSED_KEY, stickyCollapsed ? "1" : "0");
    } catch {}
  }, [stickyCollapsed]);
  const stickyFullRef = useRef(null);
  const stickyTabRef = useRef(null);
  const stickyViaKey = useRef(false);
  const stickyFullOn = showStickyGrade && !stickyCollapsed;
  const stickyTabOn = showStickyGrade && stickyCollapsed;
  const toggleStickyGrade = (e) => {
    if (e && e.type === "click" && e.currentTarget) e.currentTarget.blur();
    setStickyCollapsed((c) => !c);
  };
  const stickyKey = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      stickyViaKey.current = true;
      toggleStickyGrade();
    }
  };
  useEffect(() => {
    if (!stickyViaKey.current) return;
    stickyViaKey.current = false;
    const t = stickyCollapsed ? stickyTabRef.current : stickyFullRef.current;
    if (t)
      t.focus({
        preventScroll: true,
      });
  }, [stickyCollapsed]);
  // Deals from v43-v47 kept the seller's credit aside for the tax bill. It counts in the ledger now:
  // an unused one becomes a credit entry (once), a used one is already inside its tax bill entry.
  // A credit already in the ledger (a later statement import re-adds them) is never added twice; and a credit
  // entry the migration added beside an identical imported one (v48-v52 could do that) is removed once.
  useEffect(() => {
    const credits = mgmt.credits || [];
    if (!credits.length) return;
    const same = (e, c) => e.tag === STMT_CREDIT_TAG && Math.abs(num(e.amount) + Math.abs(num(c.amount))) < 0.005 && e.label === creditEntryFor(c, "").label;
    const twin = (e, c) => actuals.find((x) => x.id !== e.id && same(x, c));
    const dupes = credits.map((c) => { const e = c.used && actuals.find((x) => x.id === c.used && same(x, c)); return e && twin(e, c) ? { c, e, keep: twin(e, c) } : null; }).filter(Boolean);
    const open = credits.filter((c) => !c.counted && (!c.used || !actuals.some((x) => x.id === c.used)));
    const found = open.map((c) => actuals.find((x) => same(x, c)) || null);
    if (!dupes.length && !open.length) return;
    const add = open.map((c, i) => (found[i] ? null : { files: [], ...creditEntryFor(c, c.date || todayISO()), id: numId() }));
    const drop = new Set(dupes.map((x) => x.e.id));
    // the kept entry takes over any files attached to the one removed
    const moveFiles = (x) => { const d = dupes.find((y) => y.keep.id === x.id && (y.e.files || []).length); return d ? { ...x, files: [...(x.files || []), ...d.e.files] } : x; };
    setActuals((p) => [...p.filter((x) => !drop.has(x.id)).map(moveFiles), ...add.filter(Boolean)]);
    setMgmt((mm) => ({
      ...mm,
      credits: (mm.credits || []).map((x) => {
        const d = dupes.find((y) => y.c.id === x.id);
        if (d) return { ...x, used: d.keep.id, counted: true };
        const i = open.findIndex((c) => c.id === x.id);
        return i < 0 ? x : { ...x, used: (found[i] || add[i]).id, counted: true };
      }),
    }));
    dupes.forEach((d) => addLogEntry(`Removed a duplicate ledger entry: ${d.e.label} (${fmt2(d.e.amount)})`));
  }, [mgmt.credits]);
  const [fileUploading, setFileUploading] = useState(null);
  // attach files to a ledger entry (from the document viewer)
  const uploadEntryFiles = async (entryId, files) => {
    if (!files.length || !entryId) return;
    if (!accessToken) {
      setDriveMsg("⚠ Connect Google Drive first");
      clearMsgLater(3000);
      return;
    }
    if (!settings.folderId) {
      setDriveMsg("⚠ Set folder ID first");
      clearMsgLater(3000);
      return;
    }
    setFileUploading(entryId);
    try {
      // v157: the ones that got there are attached even when another one failed (they were left in Drive, on no expense)
      const uploaded = [];
      const r = await sendFiles(
        files,
        async (file) => {
          const x = await withAuthRetry((tok) => driveUploadFile(tok, settings.folderId, file));
          uploaded.push({ type: "drive_file", driveFileId: x.id, name: x.name, mimeType: x.mimeType, size: x.size });
        },
        (l) => uploadEntryFiles(entryId, l),
      );
      const on = dealTok.live(); // v150: else it goes to the expense in its own deal's file (setActuals)
      if (uploaded.length) {
        if (on) {
          histFlush();
          histUploaded(uploaded.map((u) => u.driveFileId));
        }
        setActuals((prev) => prev.map((a) => (a.id === entryId ? { ...a, files: [...(a.files || []), ...uploaded] } : a)));
      }
      if (on && !r.bad.length) {
        setDriveMsg(`✓ ${uploaded.length === 1 ? "File" : `${uploaded.length} files`} uploaded`);
        clearMsgLater(2500);
      }
      return !r.bad.length;
    } finally {
      setFileUploading(null);
    }
  };
  // ---- v90: the phone's Add sheet: an expense with its receipt photo, photos, a document ----
  const [quickAdd, setQuickAdd] = useState(null); // null | { start: "expense" | "photos" | "doc" | "menu" }
  const [drawer, setDrawer] = useState(false);
  useBackClose(drawer, () => setDrawer(false));
  const qaStreet = splitAddress(address)[0] || "Project";
  const qaDeals = driveFiles
    .map((f) => ({ f, name: f.name.replace(/\.json$/i, ""), st: summaries[f.id] && summaries[f.id].st }))
    .filter((d) => ACTIVE_STAGES.includes(d.st))
    .sort((a, b) => QA_STAGE_ORDER[a.st] - QA_STAGE_ORDER[b.st] || a.name.localeCompare(b.name));
  const qaDeal =
    loadedRef.current && ACTIVE_STAGES.includes(stage)
      ? {
          id: loadedRef.current.id,
          name: address,
          street: qaStreet,
          photosNote: driveFolderId(photosUrl)
            ? "Photos go to the project's photos folder in Drive."
            : photosUrl
            ? "The project's photos link isn't a Drive folder, so the photos are kept with its documents."
            : "The project has no photos folder yet: one is made in the deals folder on Drive and linked to the project.",
        }
      : null;
  const qaAddExpense = async (entry, files) => {
    const id = numId();
    setActuals((p) => [...p, { files: [], ...entry, id }]);
    if (!files.length) return true;
    const ready = [];
    for (let i = 0; i < files.length; i++) {
      const f = await shrinkImage(files[i]);
      ready.push(cameraNamed(f) ? renamed(f, `${qaStreet} - receipt - ${entry.label || entry.cat} - ${entry.date}${files.length > 1 ? ` (${i + 1})` : ""}`) : f);
    }
    return !!(await uploadEntryFiles(id, ready));
  };
  const qaUploadDocs = async (files, kind) => {
    const ready = [];
    for (let i = 0; i < files.length; i++) {
      const f = await shrinkImage(files[i]);
      ready.push(cameraNamed(f) ? renamed(f, `${qaStreet} - ${kind}${files.length > 1 ? ` (${i + 1})` : ""}`) : f);
    }
    return uploadDealDocs(ready, () => kind);
  };
  // v113: videos too (resumable, with progress: onProgress(index, share of it sent)); photos are shrunk, videos go as they are
  const qaUploadPhotos = async (files, into, onProgress) => {
    if (!accessToken || !settings.folderId) {
      setDriveMsg("⚠ Connect Google Drive first");
      clearMsgLater(3000);
      return 0;
    }
    let folder = driveFolderId(photosUrl);
    const asDocs = !folder && !!photosUrl;
    if (folder && into) folder = into; // v101: a subfolder of it, chosen on the Photo log
    let n = 0;
    const days = new Set(); // v157: the days they were taken, which is where the Photo log puts them
    const upIds = []; // v147: what Undo moves to Drive's trash (a folder made for them goes with them)
    const hold = histBegin();
    try {
      if (!folder && !asDocs) {
        const r = await withAuthRetry((tok) => driveCreateFolder(tok, settings.folderId, `${qaStreet} - Photos`));
        folder = r.id;
        upIds.push(r.id);
        setPhotosUrl(`https://drive.google.com/drive/folders/${r.id}`);
      }
      let nv = 0;
      const list = files.filter((f) => !(asDocs && /^video\//.test(f.type || ""))); // an album link: videos can't be kept as documents
      const sent = await sendFiles(list, async (raw, i) => {
        const vid = /^video\//.test(raw.type || "");
        // when it was taken is read before the photo is made smaller, and goes in its name
        const at = await takenOf(raw);
        const f = vid ? raw : await shrinkImage(raw);
        const camVid = vid && /^(img|vid|video|pxl|mov|\d{6,}|\d{8}_)/i.test(f.name || "video");
        const when = (at || dayTime(new Date())).replace("T", " ").replace(":", "");
        const no = list.length > 1 ? `-${i + 1}` : "";
        const own = cameraNamed(f) || camVid;
        const named = own ? renamed(f, `${qaStreet} - ${when}${no}`) : f !== raw && !photoNameDate(f.name) ? renamed(f, `${String(f.name).replace(/\.[a-z0-9]+$/i, "")} - ${when}`) : f;
        if (onProgress) onProgress(i, 0);
        if (asDocs) {
          await sendDoc(named, "Site photo");
          n++;
        } else {
          const up = await withAuthRetry((tok) => (vid && named.size > 4000000 ? driveUploadResumable(tok, folder, named, (x) => onProgress && onProgress(i, x)) : driveUploadFile(tok, folder, named)));
          if (up && up.id && !upIds.includes(folder)) upIds.push(up.id);
          n++;
          if (vid) nv++;
        }
        days.add(when.slice(0, 10));
      }, (l) => qaUploadPhotos(l, into, onProgress));
      const np = n - nv;
      const what = [np ? `${np} photo${np === 1 ? "" : "s"}` : "", nv ? `${nv} video${nv === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ") || "0 photos";
      if (np) addLogEntry(`${np} site photo${np === 1 ? "" : "s"} added`);
      if (nv) addLogEntry(`${nv} site video${nv === 1 ? "" : "s"} added`);
      if (!sent.bad.length) {
        const d = days.size === 1 ? [...days][0] : "";
        setDriveMsg(`✓ ${what} uploaded${d && d !== todayISO() ? `, under the day taken, ${fmtDate(d)}` : ""}`);
        clearMsgLater(d && d !== todayISO() ? 4000 : 2500);
      }
    } catch (e) {
      setDriveMsg("❌ The photos folder couldn't be made in Drive: " + driveSays(e));
    } finally {
      if (upIds.length && dealTok.live()) histFx({ label: `Site ${n === 1 ? "photo" : "photos"} added (${n})`, undo: () => histTrash(upIds, true), redo: () => histTrash(upIds, false), undoLog: `${n} site photo${n === 1 ? "" : "s"} or video${n === 1 ? "" : "s"} taken off (Undo: moved to Drive's trash)`, redoLog: `${n} site photo${n === 1 ? "" : "s"} or video${n === 1 ? "" : "s"} put back (Redo)` });
      histEnd(hold);
    }
    return n;
  };
  // v146: the Photo log's Delete: each marked photo or video to Drive's trash; one kept as a document also leaves the
  // project's documents. Returns what was deleted and what Drive refused.
  const qaDeletePhotos = async (items) => {
    histFlush();
    const ok = [],
      failed = [];
    for (const p of items) {
      try {
        await withAuthRetry((tok) => driveTrash(tok, p.id));
        ok.push(p.id);
      } catch (e) {
        failed.push({ id: p.id, name: p.name, err: e.message || "" });
      }
    }
    if (ok.length) {
      setMgmt((mm) => (mm.docs || []).some((d) => d.type === "drive_file" && ok.includes(d.driveFileId)) ? { ...mm, docs: mm.docs.filter((d) => !(d.type === "drive_file" && ok.includes(d.driveFileId))) } : mm);
      const gone = items.filter((p) => ok.includes(p.id));
      const nv = gone.filter((p) => /^video\//.test(p.mimeType || "")).length,
        np = gone.length - nv;
      const what = [np ? `${np} site photo${np === 1 ? "" : "s"}` : "", nv ? `${nv} site video${nv === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
      addLogEntry(`${what} deleted (moved to Drive's trash)`);
      // v147: Undo takes them back out of the trash (and a photo kept as a document goes back to the documents)
      const ids = ok.slice();
      if (dealTok.live()) histFx({ label: `${what} deleted`, undo: () => histTrash(ids, false), redo: () => histTrash(ids, true), undoLog: `${what} brought back from Drive's trash (Undo)`, redoLog: `${what} deleted again (moved to Drive's trash)` });
      setDriveMsg(`✓ ${ok.length} deleted`);
      clearMsgLater(2500);
    }
    return { ok, failed };
  };
  // v96: the Photo log reads the project's photos folder with the signed-in account
  const photoApi = useMemo(
    () => ({
      listImages: (folderId) => withAuthRetry((tok) => driveListImages(tok, folderId)),
      blobUrl: async (id) => {
        if (blobUrls[id]) return blobUrls[id];
        const b = await withAuthRetry((tok) => driveBlob(tok, id));
        return (blobUrls[id] = URL.createObjectURL(b));
      },
      // v113: a video: streamed through the app's worker when it's there, else read whole (with its progress)
      streamUrl: async (p) => ((await dvReady(accessTokenRef.current)) ? `./__dv/${encodeURIComponent(p.id)}?s=${num(p.size) || 0}&m=${encodeURIComponent(p.mimeType || "video/mp4")}` : ""),
      videoUrl: async (p, onProgress) => {
        if (blobUrls[p.id]) return blobUrls[p.id];
        const b = await withAuthRetry((tok) => driveVideoBlob(tok, p.id, onProgress));
        return (blobUrls[p.id] = URL.createObjectURL(b));
      },
    }),
    [accessToken],
  );
  // v124: the Progress check's calls to n8n (Gemini watches a video), with the signed-in account
  const vcApi = useMemo(() => ({ start: (body) => withAuthRetry((tok) => vcStart(tok, body)), get: (job) => withAuthRetry((tok) => vcGet(tok, job)) }), [accessToken]);
  // v123: a file attached to an expense or a document, read with the signed-in account for the app's own viewer
  docView.load = (f) =>
    withAuthRetry(async (tok) => {
      const id = f.driveFileId;
      let mime = String(f.mimeType || "");
      let meta = null;
      if (mime !== "application/pdf" && !DV_IMG.test(mime)) {
        meta = await driveDocMeta(tok, id);
        mime = meta.mimeType || mime;
      }
      if (mime === "application/pdf" || DV_GAPPS_PDF.test(mime)) return { kind: "pdf", data: await driveDocBytes(tok, id, mime !== "application/pdf") };
      if (DV_IMG.test(mime)) return { kind: "img", data: await driveDocBytes(tok, id, false), mime };
      return { kind: "other", mime, thumb: meta && meta.thumbnailLink ? meta.thumbnailLink.replace(/=s\d+$/, "=s1600") : "" };
    });
  // v113: the app's worker asks for the sign-in when it has none (it restarted) or Drive said it expired (fresh)
  const authRetryRef = useRef(null);
  authRetryRef.current = withAuthRetry;
  useEffect(() => {
    const sw = typeof navigator !== "undefined" && navigator.serviceWorker;
    if (!sw || !sw.addEventListener) return;
    const onMsg = (e) => {
      const d = e.data || {};
      const port = e.ports && e.ports[0];
      if (d.type !== "dv-token" || !port) return;
      const check = (tok) =>
        fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)", { headers: { Authorization: `Bearer ${tok}` } }).then((r) => {
          if (r.status === 401) {
            const er = new Error("expired");
            er.status = 401;
            throw er;
          }
          return tok;
        });
      (d.fresh ? authRetryRef.current(check) : Promise.resolve(accessTokenRef.current)).then(
        (tok) => port.postMessage({ token: tok || "" }),
        () => port.postMessage({ token: "" }),
      );
    };
    sw.addEventListener("message", onMsg);
    return () => sw.removeEventListener("message", onMsg);
  }, []);
  // the scenario the project manager's fee comes from, once one is saved: also after the sale (pmFeeFor)
  const pmFrom = forecastScenario(mgmt, stage === "sold" ? "market" : stage);
  // v96: the Forecast tab's numbers (its main scenario) and the plan, for the Overview and the Profit statement
  // v151: and for every other screen that shows the deal's expected profit
  const forecastCtx = () => fcCtxOf({ stage, inputs: dealInputs, m, mgmt, actuals, uwBaseline });
  const forecastNow = () => {
    const ctx = forecastCtx();
    const plan = fcPlan(ctx);
    if (!FC_STAGES.includes(stage)) return { ctx, plan, fc: null };
    const main = fcMain(ctx);
    return { ctx, plan, fc: { ...main.f, sc: main.sc, name: fcSource(mgmt, main.sc), monthCost: fcMonthCost(ctx, main) } };
  };
  // the link investors have shows other figures than the deal has now (a mark on the Investor brief button). v154: against
  // the numbers that were chosen for it; the forecast's have to move by 1% (or $500), since they shift a little every day
  const briefOld = (() => {
    const b = mgmt.brief || {},
      p = b.pub;
    if (!p || !p.id || !p.n || stage === "sold" || stage === "dead") return false;
    const later = b.nums === "fc" ? briefNumbersFc(forecastNow().fc) : null;
    const n = later || briefNumbersOf(m, arv, holdMonths);
    const off = (x, y) => Math.abs(x - num(y)) > (later ? Math.max(500, num(y) * 0.01) : 0.5);
    return off(n.sale, p.n.v) || off(n.buy, p.n.b) || off(n.rehab, p.n.r) || off(n.hold, p.n.h) || n.months !== num(p.n.m);
  })();
  // the app's shortcuts (long-press its icon): Add an expense, Tasks, Contacts
  useEffect(() => {
    if (LAUNCH_GO === "expense") setQuickAdd({ start: "expense" });
    else if (LAUNCH_GO === "tasks" || LAUNCH_GO === "contacts") {
      setPfFilter(LAUNCH_GO);
      setCtSel(null);
      goPortfolio();
    }
  }, []);
  const mnavGo = (k) => {
    setDrawer(false);
    setPfFilter(k);
    setCtSel(null);
    goPortfolio();
  };
  const addEntryLink = (entryId, url, label) => {
    const u = String(url || "").trim();
    if (!u) return;
    const href = /^https?:\/\//i.test(u) ? u : "https://" + u;
    const entry = { type: "link", url: href, name: String(label || "").trim() || href.replace(/.*\//, "").slice(0, 40) || "Link" };
    setActuals((prev) => prev.map((a) => (a.id === entryId ? { ...a, files: [...(a.files || []), entry] } : a)));
  };
  const removeAttachment = async (entryId, fileRef) => {
    // v147: to Drive's trash (it used to be deleted for good), so Undo can bring it back
    histFlush();
    if (fileRef.driveFileId && accessToken) {
      try {
        await withAuthRetry((tok) => driveTrash(tok, fileRef.driveFileId));
        const ids = [fileRef.driveFileId];
        if (dealTok.live()) histFx({ undo: () => histTrash(ids, false), redo: () => histTrash(ids, true) });
      } catch {}
    }
    setActuals((prev) =>
      prev.map((a) =>
        a.id === entryId
          ? {
              ...a,
              files: (a.files || []).filter((f) => f !== fileRef),
            }
          : a,
      ),
    );
  };
  const openAttachment = (f) => {
    if (f.type === "link") window.open(f.url, "_blank");
    else window.open(`https://drive.google.com/file/d/${f.driveFileId}/view`, "_blank");
  };
  const handleCMAFileSelect = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    if (!accessToken) {
      setDriveMsg("⚠ Connect Google Drive first");
      clearMsgLater(3000);
      return;
    }
    setDriveLoading(true);
    try {
      const uploaded = await withAuthRetry(async (tok) => {
        const results = [];
        for (const file of files) {
          const result = await driveUploadFile(tok, settings.folderId, file);
          results.push({
            type: "drive_file",
            driveFileId: result.id,
            name: result.name,
            mimeType: result.mimeType,
            size: result.size,
          });
        }
        return results;
      });
      setCmaFiles((prev) => [...prev, ...uploaded]);
      setDriveMsg(`✓ CMA uploaded`);
      clearMsgLater(2000);
    } catch (err) {
      setDriveMsg("❌ " + err.message);
    } finally {
      setDriveLoading(false);
      e.target.value = "";
    }
  };
  const exportCSV = () => {
    const n = (v) => (typeof v === "number" && isFinite(v) ? Math.round(v * 100) / 100 : "");
    const pc = (v) => (typeof v === "number" && isFinite(v) ? (v * 100).toFixed(1) + "%" : "");
    const txnRows = (items, basis, typeOv = {}, labelOv = {}) =>
      TXN_TEMPLATE.filter((t) => items[t.key] && items[t.key].on).map((t) => {
        const it = items[t.key];
        const typ = it.type || typeOv[t.key] || t.type;
        const val = parseFloat(it.val) || 0;
        return [labelOv[t.key] || t.label, typ === "pct" ? val + "%" : "flat", n(typ === "pct" ? (val / 100) * basis : val)];
      });
    const repairRows = useRepairBuilder
      ? repairs.filter((r) => r.qty > 0).map((r) => [r.group, r.label, r.per ? repairUnit(r) : r.lump ? "lump" : r.qty, n(r.price), n(priced.cost(r))])
      : [["Manual total", "", "", "", n(manualRepair)]];
    const zillow = address.trim() ? `https://www.zillow.com/homes/${encodeURIComponent(address.trim())}_rb/` : "";
    const rows = [
      ["KAPPA REAL ESTATE \u2014 Deal Breaker"],
      ["Property", address],
      ["Stage", stageMeta(stage).label, "Source", mgmt.source || ""],
      ["Analysis date", analysisDate, "Exported", new Date().toISOString().slice(0, 10)],
      ["Year built", yearBuilt || "", "Sq ft", sqft || "", "Hold (months)", holdMonths],
      [],
      ...(graded
        ? [
            ["GRADE"],
            ["Grade", deal.grade, "Risk level", deal.riskLevel, "Target profit", n(deal.threshold)],
            ["Profit vs target", pc(deal.ratio), "Base grade", deal.initialGrade, "Adjustments", deal.adj.map((a) => `${a.label} ${a.delta > 0 ? "+" : ""}${a.delta}`).join("; ") || "none"],
            ["Verdict", deal.verdict],
            [],
          ]
        : []),
      ["KEY METRICS"],
      ["Net profit", n(m.netProfit), "ROI", pc(m.roi), "ROI annualized", pc(m.roiAnnual)],
      ["Cash-on-cash (ann.)", pc(m.cashOnCashAnnual), "Kappa cash in", n(m.kappaCash), "Loan amount", n(m.loanAmount)],
      ["Of it, lent by Kappa", n(m.kappaLoan), "Other cash", n(m.cashIn)],
      // v151: an active deal's expected profit is the forecast's; the numbers above are the Flip analysis's
      ...(FC_STAGES.includes(stage)
        ? (() => {
            const { fc } = forecastNow();
            return [["Forecast profit (Forecast tab)", n(fc.profit), "Sale price", n(fc.price), "Sale date", fc.saleDate]];
          })()
        : []),
      ["Max allowable offer", n(mao.target), "Walk-away price", n(mao.walk), "Cost per sq ft", n(m.costPerSqft)],
      [],
      ["PROFIT & LOSS"],
      ["After repair value", n(arv)],
      ["Purchase price", n(-purchase)],
      ["Repairs", n(-m.repair)],
      ["Financing", n(-m.totalFinancing), "interest", n(m.interest), "investor return", n(m.investorInterest), "points", n(points)],
      ["Holding", n(-m.totalHolding), "per month", n(m.totalMonthlyHold)],
      ["Project manager", n(-(m.pmFee || 0)), pm.type === "flat" ? "fixed amount" : `${pm.val || 0}% of rehab`],
      ["Buying costs", n(-m.totalBuying)],
      ["Selling costs", n(-m.totalSelling)],
      ["NET PROFIT", n(m.netProfit)],
      [],
      ["FINANCING"],
      ["Loan on purchase", pc(loanOnPurchasePct), "Purchase rate", pc(intRatePurchase)],
      [
        "Loan on rehab",
        pc(loanOnRehabPct),
        "Rehab rate",
        pc(intRateRehab),
        "Funding",
        rehabFunding === "draws" ? `Lender draws (${drawCount} over ${drawMonths} mo, fee ${n(drawFee)})` : "Kappa internal loan",
      ],
      ["Purchase loan from", purchaseLender === "kappa" ? "Kappa internal loan" : "Outside lender"],
      ["Investor amount", n(m.investorAmount), "Investor return", pc(investorRate)],
      [],
      ["HOLDING (monthly)"],
      ["Property taxes", n(taxAnnual / 12), "Insurance", n(insMonthly), "HOA", n(hoaMonthly)],
      ["Gas", n(utilGas), "Water", n(utilWater), "Electric", n(utilElec), "Misc", n(miscHold)],
      [],
      ["BUYING TRANSACTION COSTS", "basis", "amount"],
      ...txnRows(buyTxn, purchase, BUY_TYPE_OVERRIDES, BUY_LABEL_OVERRIDES),
      [],
      ["SELLING TRANSACTION COSTS", "basis", "amount"],
      ...txnRows(sellTxn, arv),
      [],
      ["REPAIRS", "item", "qty", "unit price", "total"],
      ...repairRows,
      ["Total repairs", "", "", "", n(m.repair)],
      [],
      ["ACTUALS LEDGER", "category", "description", "amount"],
      ...[...actuals]
        .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
        .map((a) => [a.date || "", a.cat, a.label, n(parseFloat(a.amount) || 0)]),
      ["Total spent", "", "", n(actualsTotal)],
      ["Actual sale price", "", "", salePending ? "pending" : n(actualSale)],
      ["Actual profit", "", "", salePending ? "pending" : n(actualProfit)],
      [uwBaseline ? "Variance vs original underwriting" : "Variance vs underwrite", "", "", salePending ? "pending" : n(variance)],
      [],
      ["ORIGINAL UNDERWRITING"],
      uwBaseline
        ? ["Frozen", uwBaseline.date, "Net profit", n(uwBaseline.m.netProfit), "By", uwBaseline.by || ""]
        : ["Not frozen yet (taken when the deal goes under contract)"],
      [],
      ["FLIP TIMELINE", "date"],
      ["Contract signed", mgmt.contract.date || "", "price", n(num(mgmt.contract.price))],
      ["Inspection period ends", mgmt.contract.inspectionEnd || ""],
      ["Expected closing", mgmt.contract.expectedClosing || "", "EMD", n(num(mgmt.contract.emd))],
      ["Purchase closed", mgmt.closing.date || "", "price", n(num(mgmt.closing.price))],
      ["Rehab start", mgmt.rehab.startDate || "", "target", mgmt.rehab.targetEnd || "", "completed", mgmt.rehab.endDate || ""],
      ["Milestones complete", (milestonePct(mgmt.rehab.milestones) || 0) + "%"],
      ["Listed", mgmt.listing.date || "", "list price", n(num(mgmt.listing.price))],
      ...mgmt.listing.prices.map((p, i) => [i === 0 ? "Original list price" : "Price change", p.date, "", n(num(p.price))]),
      ["Buyer under contract", mgmt.buyer.date || "", "price", n(num(mgmt.buyer.price)), "expected closing", mgmt.buyer.expectedClosing || ""],
      ["Sold", mgmt.sale.date || "", "price", salePending ? "" : n(actualSale)],
      ...(rehabFunding === "draws" ? [[], ["DRAWS", "requested", "received", "amount", "fee"], ...mgmt.draws.map((d, i) => [`#${i + 1}`, d.requested, d.received || "pending", n(num(d.amount)), n(num(d.fee))])] : []),
      [],
      ["ACTIVITY LOG", "when", "by"],
      ...mgmt.log.map((l) => [l.text, l.ts ? l.ts.slice(0, 16).replace("T", " ") : "", l.by || ""]),
      [],
      ["LINKS"],
      ["Zillow", zillow],
      ["Photos folder", photosUrl || ""],
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kappa_${(address || "deal").replace(/[^a-z0-9]/gi, "_").toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  return (
    <div
      className="kappa-root"
      onFocus={(e) => {
        if (e.target && e.target.tagName === "INPUT" && e.target.type === "number") {
          e.target.select();
        }
      }}
      style={{
        background: T.bg,
        color: T.txt,
        minHeight: "100vh",
        fontFamily: FONT,
      }}
    >
      {view === "deal" && mode === "underwrite" && graded && (
        <GradeExplainer deal={deal} repair={m.repair} holdMonths={holdMonths} netProfit={m.netProfit} visible={gradeHover && !deal.incomplete} anchorRef={gradeCardRef} />
      )}
      {view === "deal" && briefOpen && (
        <InvestorBrief
          address={address}
          m={m}
          arv={arv}
          holdMonths={holdMonths}
          fc={forecastNow().fc}
          mgmt={mgmt}
          rs={sameAddr(mgmt.research)}
          rec={sameAddr(mgmt.records)}
          sqft={sqft}
          yearBuilt={yearBuilt}
          brief={mgmt.brief}
          setBrief={(fn, typed) =>
            setMgmt((mm) => {
              const next = { ...mm, brief: fn(mm.brief || {}) };
              // v154: the bedrooms or bathrooms typed in the brief replace what was typed on the house
              if (!typed || !mm.compHome || !(typed in mm.compHome)) return next;
              const own = { ...mm.compHome };
              delete own[typed];
              return { ...next, compHome: Object.keys(own).length ? own : null };
            })
          }
          setPub={setBriefPub}
          saveBrief={(id, data) => withAuthRetry((tok) => saveBriefOnline(tok, id, address.trim(), data))}
          askBrief={(id) => withAuthRetry((tok) => briefCall(tok, { action: "status", id }))}
          removeBrief={(id) => withAuthRetry((tok) => briefCall(tok, { action: "remove", id }))}
          googleOn={!!accessToken}
          apiKey={settings.anthropicKey}
          userEmail={userEmail}
          onLog={(text) => addLogEntry(text)}
          onClose={() => setBriefOpen(false)}
          onNote={(text) => {
            setDriveMsg("⚠ " + text);
            clearMsgLater(7000);
          }}
          onGoResearch={() => {
            setBriefOpen(false);
            goProject("property");
          }}
          onGoNumbers={() => {
            setBriefOpen(false);
            goProject("underwrite");
          }}
        />
      )}
      {opening && <OpeningCover key={openSeq.current} name={opening.name} onCancel={cancelOpening} />}
      {pendingAction && (
        <div
          className="no-print"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,.55)",
            backdropFilter: "blur(4px)",
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
          onClick={() => setPendingAction(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={gp({
              padding: "26px 28px",
              maxWidth: 460,
              width: "100%",
              boxShadow: "0 20px 60px rgba(0,0,0,.3)",
            })}
          >
            <div
              style={{
                fontSize: "calc(12px * var(--fs, 1))",
                letterSpacing: "0",
                color: T.txtDim,
                fontWeight: 700,
              }}
            >
              {pendingAction.kind === "load" ? "Open Saved Deal" : "Start New Deal"}
            </div>
            <h3
              style={{
                margin: "8px 0 6px",
                fontSize: 19,
                fontWeight: 800,
                color: T.txt,
              }}
            >
              Save the current deal first?
            </h3>
            <p
              style={{
                margin: "0 0 20px",
                fontSize: "calc(14.5px * var(--fs, 1))",
                lineHeight: 1.55,
                color: T.txtDim,
              }}
            >
              {(gone
                ? `\u201c${address.trim()}\u201d was deleted from Drive, so your last changes to it aren't saved.`
                : address.trim()
                ? `\u201c${address.trim()}\u201d has changes that aren't saved to Drive.`
                : "This analysis has unsaved work \u2014 add an address to save it.") +
                (pendingAction.kind === "load"
                  ? ` ${gone ? "Restore it and save" : "Save"} before opening \u201c${pendingAction.file.name.replace(/\.json$/, "")}\u201d, or discard them.`
                  : ` ${gone ? "Restore it and save" : "Save"} before clearing, or discard and start fresh.`)}
            </p>
            <div
              style={{
                display: "flex",
                gap: 9,
                flexWrap: "wrap",
              }}
            >
              <button
                onClick={saveThenProceed}
                disabled={!address.trim()}
                style={{
                  ...bs(address.trim() ? T.teal + "1f" : T.glass, address.trim() ? T.teal : T.txtMute),
                  fontWeight: 700,
                  cursor: address.trim() ? "pointer" : "not-allowed",
                  flex: "1 1 auto",
                }}
              >
                {(gone ? "Restore, save" : "Save") + (pendingAction.kind === "load" ? " and open" : " and start new")}
              </button>
              <button
                onClick={discardThenProceed}
                style={{
                  ...bs(T.glass, T.red),
                  fontWeight: 700,
                  flex: "1 1 auto",
                }}
              >
                {pendingAction.kind === "load" ? "Discard and open" : "Discard and start new"}
              </button>
              <button
                onClick={() => setPendingAction(null)}
                style={{
                  ...bs(T.glass, T.txtDim),
                  flex: "0 0 auto",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {showSettings && (
        <SettingsModal
          settings={settings}
          connected={!!accessToken}
          stay={readStay()}
          stayReady={!!stayReadyRef.current}
          userEmail={userEmail}
          onSignOut={signOut}
          onStayNow={stayNow}
          team={teamFile}
          onSave={saveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
      {transition && (
        <TransitionModal
          kind={transition}
          ctx={{
            mgmt,
            purchase,
            arv,
            holdMonths,
            m,
            actuals,
            stage,
            rehabFunding,
            purchaseLender,
            intRateRehab,
            intRatePurchase,
            inputs: dealInputs,
            preview: (p) => {
              return { netProfit: snapshotFor({ purchase: p }).m.netProfit };
            },
          }}
          onConfirm={(f) => applyTransition(transition, f)}
          onClose={() => setTransition(null)}
        />
      )}
      {conflict && (
        <ConflictModal
          conflict={conflict}
          onClose={() => setConflict(null)}
          onKeepBoth={() => {
            const c = conflict;
            setConflict(null);
            conflictRef.current = null;
            doSave(accessToken, { keepBoth: true, cb: c.cb });
          }}
          onOpenTheirs={() => {
            const c = conflict;
            setConflict(null);
            conflictRef.current = null;
            openDeal({ id: c.meta.id, name: c.meta.name || c.name, modifiedTime: c.meta.modifiedTime }, null, { discard: true });
          }}
        />
      )}
      {aiModal && aiModal.kind === "closing" && (
        <ClosingImportModal
          initialSide={aiModal.side}
          initialSource={aiModal.source || null}
          existing={aiModal.existing || null}
          apiKey={settings.anthropicKey}
          driveApi={driveApi}
          ctx={{
            stage,
            actuals,
            address,
            purchase,
            origin: aiModal.origin,
            analyses: mgmt.analyses,
            dealDocs: mgmt.docs,
            connected: !!accessToken && !!settings.folderId,
            hasBaseline: !!uwBaseline,
          }}
          onAnalyzed={saveAnalysis}
          onApply={applyImport}
          onClose={() => setAiModal(null)}
          onOpenSettings={() => {
            setAiModal(null);
            setShowSettings(true);
          }}
        />
      )}
      {aiModal && (aiModal.kind === "sow" || aiModal.kind === "contract") && (
        <ScopeImportModal
          initialSource={aiModal.source || null}
          existing={aiModal.existing || null}
          docKind={aiModal.kind}
          apiKey={settings.anthropicKey}
          driveApi={driveApi}
          ctx={{
            stage,
            address,
            repair: repairTotal,
            mgmt,
            contacts: mgmt.contacts,
            analyses: mgmt.analyses,
            dealDocs: mgmt.docs,
            connected: !!accessToken && !!settings.folderId,
            hasBaseline: !!uwBaseline,
            actuals,
            targetPk: aiModal.targetPk || "",
            ...(() => {
              const sa = rehabStartActs(mgmt, setMgmt, addLogEntry);
              return { onUnstart: sa.unstart, onKeep: sa.keep };
            })(),
          }}
          onAnalyzed={saveAnalysis}
          onApply={applyScope}
          onClose={() => setAiModal(null)}
          onOpenSettings={() => {
            setAiModal(null);
            setShowSettings(true);
          }}
        />
      )}
      {pkWin && pkById(mgmt, pkWin) && (
        <PackageWindow
          mgmt={mgmt}
          setMgmt={setMgmt}
          addLog={addLogEntry}
          pkId={pkWin}
          analyses={mgmt.analyses}
          lienCfg={settings.lienCfg || {}}
          onReadOffer={(id) => setAiModal({ kind: "sow", targetPk: id })}
          onClose={() => setPkWin(null)}
        />
      )}
      {aiModal && aiModal.kind === "invoice" && (
        <InvoiceImportModal
          apiKey={settings.anthropicKey}
          initialSource={aiModal.source || null}
          driveApi={driveApi}
          ctx={{ connected: !!accessToken && !!settings.folderId, dealDocs: mgmt.docs, actuals, address }}
          budgetLines={rehabBudgetLines({ milestones: mgmt.rehab.milestones, repairs: repairsPriced, useRepairBuilder, repairTotal }).lines}
          onApply={applyInvoice}
          onClose={() => setAiModal(null)}
          onOpenSettings={() => {
            setAiModal(null);
            setShowSettings(true);
          }}
        />
      )}
      {newVer && (
        <div className="upd-bar no-print" role="status">
          <Icon name="refresh" size={15} />
          <span className="upd-long">
            A new version of Deal Breaker is ready <em>({newVer})</em>
          </span>
          <span className="upd-short">New version ready</span>
          <button onClick={refreshApp} disabled={reloading}>
            {reloading ? "Refreshing…" : "Refresh"}
          </button>
          <button className="upd-x" onClick={() => setNewVer("")} aria-label="Later" title="Later">
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
      <UploadFail f={upFail} onRetry={retryUpload} onClose={() => setUpFail(null)} />
      {driveMsg && (
        <div className="toast no-print" role="status">
          <i style={{ background: driveMsg.startsWith("✓") ? "#6FD3A0" : driveMsg.startsWith("⚠") ? "#F4C430" : /^[↻↺]/.test(driveMsg) ? "#7CC4FA" : "#FF8A80" }} />
          {driveMsg.replace(/^[✓⚠❌↻↺]\s*/, "")}
        </div>
      )}
      <MobileNav
        current={view === "portfolio" ? normDash(pfFilter) : ACTIVE_STAGES.includes(stage) ? "active" : ""}
        tasks={allTasks.length}
        onGo={mnavGo}
        onAdd={() => {
          setDrawer(false);
          setQuickAdd({ start: "menu" });
        }}
      />
      <QuickAddSheet
        open={!!quickAdd}
        start={quickAdd ? quickAdd.start : "menu"}
        deals={qaDeals}
        deal={qaDeal}
        connected={!!accessToken && !!settings.folderId}
        onConnect={signIn}
        onPickDeal={(f) => loadDeal(f, { mode: "expenses" })}
        onAddExpense={qaAddExpense}
        dupOf={(e) => dupEntry(actuals, e)}
        onUploadDocs={qaUploadDocs}
        onUploadPhotos={qaUploadPhotos}
        onClose={() => setQuickAdd(null)}
      />
      {drawer && <div className="sb-scrim no-print" onClick={() => setDrawer(false)} />}
      <div className={"app-shell" + (railCollapsed ? " rail-collapsed" : "")}>
        <Sidebar
          logo={LOGO}
          view={view}
          filter={normDash(pfFilter)}
          drawer={drawer}
          onCloseDrawer={() => setDrawer(false)}
          onFilter={(k) => {
            setDrawer(false);
            setPfFilter(k);
            setCtSel(null);
            goPortfolio();
          }}
          counts={{ ...navCounts, tasks: allTasks.length, contacts: ((directory && directory.contacts) || []).length }}
          projectMenu={
            view === "deal"
              ? {
                  name: address.trim() ? splitAddress(address)[0] : "New deal",
                  address,
                  stage,
                  mode,
                  dirty,
                  hide: projectHidden(stage),
                  counts: { tasks: ownTasks.open.filter((t) => !t.from || t.from <= todayISO()).length, comps: cmpCount(mgmt) },
                  backLabel: DASH_META[dashOfStage(stage)].title,
                  onBack: () => {
                    setDrawer(false);
                    setPfFilter(dashOfStage(stage));
                    goPortfolio();
                  },
                  go: (k) => {
                    setDrawer(false);
                    goProject(k);
                  },
                }
              : null
          }
          project={
            view !== "deal" && address.trim()
              ? {
                  name: splitAddress(address)[0],
                  mode,
                  dirty,
                  go: (k) => {
                    setDrawer(false);
                    goProject(k);
                  },
                }
              : null
          }
          onNew={() => {
            setDrawer(false);
            requestNewDeal();
          }}
          onSettings={() => {
            setDrawer(false);
            setShowSettings(true);
          }}
          collapsed={railCollapsed}
          onToggle={toggleRail}
        />
        <UndoCtx.Provider value={histApi}>
        <main className="app-main">
          <TopBar
            crumbs={
              view === "portfolio" && normDash(pfFilter) === "contacts" && ctSel
                ? [
                    { label: "Dashboards" },
                    { label: "Contacts", onClick: () => setCtSel(null) },
                    {
                      label: (() => {
                        const r = ctFromKey(ctSel, (directory && directory.contacts) || []);
                        return r && r.c ? ctLabel(r.c) : "Contact";
                      })(),
                    },
                  ]
                : view === "portfolio"
                ? [{ label: "Dashboards" }, { label: DASH_META[normDash(pfFilter)].title }]
                : [
                    {
                      label: DASH_META[dashOfStage(stage)].title,
                      onClick: () => {
                        setPfFilter(dashOfStage(stage));
                        goPortfolio();
                      },
                    },
                    { label: address.trim() ? splitAddress(address)[0] : "New deal", switcher: true },
                  ]
            }
            connected={!!accessToken}
            userEmail={userEmail}
            onConnect={signIn}
            onMenu={() => setDrawer(true)}
            onBack={navIndex > 0 ? goBack : null}
            undo={histApi}
            unsaved={
              view !== "deal" && dirty && address.trim() && (saveBlock || autoSave.status === "error")
                ? {
                    name: splitAddress(address)[0],
                    why: saveBlock ? AUTO_BLOCKED[saveBlock].replace(/^Not saved( yet)?: /, "").replace(/\. Click.*$/, "") : autoSave.msg || "Google Drive didn't take it",
                    go: () => goProject(mode),
                  }
                : null
            }
            finder={{ files: driveFiles, summaries, onOpen: (f) => loadDeal(f), onDelete: deleteDeal, onRefresh: () => refreshFiles() }}
            bell={accessToken ? <TaskBell tasks={allTasks} seenAt={tasksSeen} onSeen={markTasksSeen} onOpenTask={openTasksScreen} onOpenAll={() => openTasksScreen(null)} /> : null}
            tabs={view === "deal" ? <ProjectTabs mode={mode} go={goProject} counts={{ expenses: actuals.length, comps: cmpCount(mgmt) }} hide={projectHidden(stage)} /> : null}
          />
          <div className={"app-main-inner" + (view === "deal" && mode === "schedule" ? " wide" : "")}>
        {view === "portfolio" && accessToken && settings.folderId && (driveFiles.length > 0 || ["tasks", "contacts", "activity", "costs"].includes(normDash(pfFilter))) && (
          <ListNote state={listState} have={driveFiles.length > 0} onRetry={() => refreshFiles()} />
        )}
        {view === "portfolio" && normDash(pfFilter) === "tasks" ? (
          <TasksScreen
            tasks={allTasks}
            done={doneTasks}
            files={driveFiles.map((f) => ({ id: f.id, address: f.name.replace(/\.json$/i, ""), st: summaries[f.id] && summaries[f.id].st }))}
            busy={taskBusy}
            onSeen={markTasksSeen}
            onToggle={toggleTaskAnywhere}
            onDue={setTaskDueAnywhere}
            onAdd={addTaskAnywhere}
            onOpen={openTaskProject}
            onOpenPm={openPmPanel}
            onOpenSchedule={(t) => openTaskProject(t.fid, "schedule")}
            onOpenLiens={(t) => openTaskProject(t.fid, "liens")}
            onOpenContact={openContact}
            focus={taskFocus}
          />
        ) : view === "portfolio" && normDash(pfFilter) === "contacts" && ctSel ? (
          <ContactPage
            key={ctSel}
            ctKey={ctSel}
            directory={directory}
            projects={contactProjects()}
            busy={indexBusy}
            connected={!!accessToken && !!settings.folderId}
            onSave={saveDirectory}
            onUpload={(file) =>
              withAuthRetry(async (tok) => {
                const r = await driveUploadFile(tok, settings.folderId, file);
                return { driveFileId: r.id, name: r.name, mimeType: r.mimeType, size: r.size };
              })
            }
            driveApi={driveApi}
            onOpenProject={(fid, tab) => openTaskProject(fid, tab || "overview")}
            onBack={navIndex > 0 ? goBack : () => setCtSel(null)}
            onAddToDir={addToDirectory}
          />
        ) : view === "portfolio" && normDash(pfFilter) === "activity" ? (
          <ActivityScreen
            rows={activityRows()}
            cuts={activityCuts()}
            onOpenLog={(fid) => openTaskProject(fid, "activity")}
            names={teamNamesRef.current}
            me={userEmail}
            busy={indexBusy}
            connected={!!accessToken && !!settings.folderId}
            onConnect={signIn}
            onOpenProject={(fid) => openTaskProject(fid, "overview")}
            onOpenContacts={() => {
              setPfFilter("contacts");
              setCtSel(null);
              goPortfolio();
            }}
          />
        ) : view === "portfolio" && normDash(pfFilter) === "contacts" ? (
          <ContactsScreen
            directory={directory}
            projects={contactProjects()}
            busy={indexBusy}
            connected={!!accessToken && !!settings.folderId}
            onSave={saveDirectory}
            onConnect={signIn}
            onOpenProject={(fid) => {
              const f = driveFiles.find((x) => x.id === fid);
              if (f) openFromPortfolio(f);
            }}
            onOpenContact={openContact}
          />
        ) : view === "portfolio" && normDash(pfFilter) === "costs" ? (
          <CostSearch
            files={driveFiles}
            index={ledgerIndex}
            live={
              loadedRef.current && address.trim() && !gone
                ? { ...ledgerIndexEntry({ address, actuals, mgmt, stage }, loadedRef.current.modifiedTime, ""), st: stage, id: loadedRef.current.id }
                : null
            }
            busy={indexBusy}
            query={costQuery}
            setQuery={setCostQuery}
            onOpen={openCostResult}
          />
        ) : view === "portfolio" ? (
          <React.Fragment>
          <Dashboard
            filter={pfFilter}
            files={driveFiles}
            summaries={summaries}
            busy={summaryBusy}
            connected={!!accessToken}
            hasClientId={!!settings.clientId}
            teamSetup={accessToken && !settings.folderId ? teamSetup || { status: "searching" } : null}
            userEmail={userEmail}
            onRetrySetup={() => findTeamFolder()}
            invited={!!pendingInvite()}
            onConnect={signIn}
            onOpenSettings={() => setShowSettings(true)}
            onOpen={openFromPortfolio}
            onNew={requestNewDeal}
            onRefresh={() => refreshFiles()}
            listState={listState}
          />
          </React.Fragment>
        ) : (
        <React.Fragment>
        {gone && <GoneBanner gone={gone} dirty={dirty} onRestore={restoreGone} onKeepNew={keepGoneAsNew} onLeave={leaveGone} />}
        {printing &&
          mode !== "overview" &&
          mode !== "profit" &&
          (() => {
            const active = FC_STAGES.includes(stage);
            const fc = active ? forecastNow().fc : null;
            if (mode === "underwrite")
              return <PrintDoc doc={printAnalysisDoc({ address, stage, mgmt, date: analysisDate, yearBuilt, m, deal, mao, uw: dealInputs, repairs: repairsPriced, itemized: useRepairBuilder, fc, baseline: uwBaseline })} />;
            if (mode === "expenses") return <PrintDoc doc={printLedgerDoc({ address, stage, actuals, m, baseline: uwBaseline, fsc: forecastScenario(mgmt, stage), fc })} />;
            return <PrintHead address={address} title={(PROJECT_NAV.find((x) => x[0] === mode) || PROJECT_NAV[0])[1]} sub={[stageMeta(stage).label, dealContext].filter(Boolean).join(", ")} />;
          })()}
        <ProjectHeader
          address={address}
          setAddress={setAddress}
          stage={stage}
          health={liveHealth}
          context={dealContext}
          dirty={dirty}
          saving={driveLoading}
          autoSave={dirty && canAutosave && !autoHeld ? (autoSave.status === "error" ? autoSave : { status: "saving" }) : autoSave}
          autoBlocked={saveBlock}
          onSave={saveDeal}
          onExportCsv={exportCSV}
          onPrint={() => window.print()}
          onBrief={address.trim() ? () => setBriefOpen(true) : null}
          briefOld={briefOld}
          onStage={(k) => setTransition(k)}
          slim={mode !== "overview"}
        />
        {mode === "overview" ? (
          <ProjectOverview
            address={address}
            stage={stage}
            context={dealContext}
            mgmt={mgmt}
            setMgmt={setMgmt}
            m={m}
            deal={deal}
            mao={mao}
            uwBaseline={uwBaseline}
            actuals={actuals}
            actualSale={actualSale}
            analysisDate={analysisDate}
            health={liveHealth}
            onGo={goProject}
            onOpenStage={(k) => setStagePanel(k)}
            addLog={addLogEntry}
            dealInputs={dealInputs}
            projected={(() => {
              // the Forecast tab's projected profit (its main scenario), as on the Expenses numbers
              if (!FC_STAGES.includes(stage)) return null;
              try {
                const { fc } = forecastNow();
                return fc && fc.price > 0 ? { profit: fc.profit, name: fc.name, saleDate: fc.saleDate, price: fc.price, monthCost: fc.monthCost } : null;
              } catch (e) {
                return null;
              }
            })()}
            photosCard={<LatestPhotos photosUrl={photosUrl} api={photoApi} connected={!!accessToken && !!settings.folderId} onGo={goProject} />}
            photosUrl={photosUrl}
            tasks={ownTasks.open}
            onToggleTask={toggleTaskLive}
            directory={directory}
            onDirAdd={accessToken && settings.folderId ? addToDirectory : null}
            onOpenDirectory={() => {
              setPfFilter("contacts");
              setCtSel(null);
              goPortfolio();
            }}
            onOpenContact={openContact}
          />
        ) : mode === "activity" ? (
          <ActivityScreen
            rows={logTidy(mgmt.log || []).map((e) => ({ ...e, fid: (loadedRef.current && loadedRef.current.id) || "live", address, st: stage }))}
            names={teamNamesRef.current}
            me={userEmail}
            connected={true}
            project={{
              onAdd: (text, link) => setMgmt((mm) => ({ ...mm, log: [{ id: uid(), ts: new Date().toISOString(), by: userEmail || "", text, link: link || "" }, ...mm.log] })),
              onDelete: (id) => setMgmt((mm) => ({ ...mm, log: mm.log.filter((x) => x.id !== id) })),
            }}
          />
        ) : mode === "property" ? (
          <PropertyData
            address={address}
            mapsKey={settings.mapsApiKey}
            recStatus={recStatus.for === address.trim() ? recStatus : null}
            onRecords={() => lookupRecords(address.trim())}
            rsStatus={rsStatus.for === address.trim() ? rsStatus : null}
            onResearch={() => lookupResearch(address.trim())}
            googleOn={!!accessToken}
            sqft={sqft}
            setSqft={setSqft}
            yearBuilt={yearBuilt}
            setYearBuilt={setYearBuilt}
            photosUrl={photosUrl}
            setPhotosUrl={setPhotosUrl}
            mgmt={mgmt}
            setMgmt={setMgmt}
            stage={stage}
            userEmail={userEmail}
            addLog={addLogEntry}
            onUploadDoc={(f, kind) => uploadDealDoc(f, kind)}
            openAttachment={openAttachment}
            connected={!!accessToken && !!settings.folderId}
            onGo={goProject}
            onOpenFolder={(k) => {
              setDocFolderSel(k);
              goProject("docs");
            }}
            directory={directory}
            onDirAdd={accessToken && settings.folderId ? addToDirectory : null}
            onOpenContact={openContact}
          />
        ) : mode === "docs" ? (
          <DocumentsScreen
            mgmt={mgmt}
            upd={(path, val) => setMgmt((mm) => setIn(mm, path, val))}
            actuals={actuals}
            setActuals={setActuals}
            onUploadDocs={uploadDealDocs}
            openAttachment={openAttachment}
            connected={!!accessToken && !!settings.folderId}
            uploading={docUploading === dealTok}
            directory={directory}
            onOpenContact={openContact}
            onOpenAnalysis={openAnalysis}
            onDeleteAnalysis={deleteAnalysis}
            onRead={(k) =>
              k === "buy" || k === "sell"
                ? setAiModal({ kind: "closing", side: k, origin: "ledger", source: null })
                : k === "sow"
                  ? setAiModal({ kind: "sow", origin: "ledger", source: null })
                  : setAiModal({ kind: k, source: null })
            }
            onGo={goProject}
            folder={docFolderSel}
            setFolder={setDocFolderSel}
          />
        ) : mode === "comps" ? (
          <CompsScreen
            key={(loadedRef.current && loadedRef.current.id) || "new"}
            address={address}
            mgmt={mgmt}
            upd={(path, val) => setMgmt((mm) => setIn(mm, path, val))}
            onHome={(v) => setMgmt((mm) => hfKeep(mm, v))}
            sqft={sqft}
            yearBuilt={yearBuilt}
            arv={arv}
            onGo={goProject}
            onUploadDocs={uploadDealDocs}
            openAttachment={openAttachment}
            connected={!!accessToken && !!settings.folderId}
            uploading={docUploading === dealTok}
          />
        ) : mode === "progress" && GT_STAGES.includes(stage) ? (
          <ProgressCheck photosUrl={photosUrl} mgmt={mgmt} setMgmt={setMgmt} api={photoApi} vc={vcApi} connected={!!accessToken && !!settings.folderId} address={address} userEmail={userEmail} addLog={addLogEntry} onGo={goProject} />
        ) : mode === "photos" ? (
          <PhotoLog photosUrl={photosUrl} docs={mgmt.docs} api={photoApi} connected={!!accessToken && !!settings.folderId} onUpload={qaUploadPhotos} onDelete={qaDeletePhotos} onGo={goProject} />
        ) : mode === "profit" && !projectHidden(stage).includes("profit") ? (
          (() => {
            const { plan, fc } = forecastNow();
            return <ProfitStatement address={address} stage={stage} mgmt={mgmt} actuals={actuals} actualSale={actualSale} m={m} uwBaseline={uwBaseline} fc={stage === "sold" ? null : fc} plan={plan} inputs={dealInputs} onGo={goProject} />;
          })()
        ) : mode === "tasks" && PT_STAGES.includes(stage) ? (
          <ProjectTasks
            stage={stage}
            mgmt={mgmt}
            open={ownTasks.open.filter((t) => !t.from || t.from <= todayISO())}
            done={ownTasks.done}
            team={projectTeam}
            names={teamNamesRef.current}
            onToggle={toggleTaskLive}
            onDue={setTaskDueLive}
            onAdd={addTaskLive}
            onRemove={removeTaskLive}
            onWho={setTaskWhoLive}
            onGo={goProject}
            onOpenContact={openContact}
            list={taskList}
            setList={setTaskList}
          />
        ) : mode === "underwrite" ? (
          <React.Fragment>
            <BaselineBanner
              uwBaseline={uwBaseline}
              current={m.netProfit}
              stage={stage}
              onRefreeze={refreezeBaseline}
              onFreeze={freezeBaseline}
              result={stage === "sold" && actualSale > 0 ? { sold: true, profit: actualProfit } : forecastNow().fc}
              onForecast={() => goProject("forecast")}
            />
            <div className="uw-layout">
              <div className="uw-main">
                <section className="uw-basics">
                  <div className="uw-basics-head">
                    <span className="dp-ico t-navy">
                      <Icon name="home" size={18} stroke={2} />
                    </span>
                    <h2>The deal</h2>
                    <span>{arv > 0 && sqft > 0 ? `${fmt(arv / sqft)} per sq ft after repair` : ""}</span>
                  </div>
                  <div className="uw-basics-grid">
                    <Field label="After repair value (ARV)" value={arv} onChange={setArv} prefix="$" step={1000} />
                    <Field label="Purchase price" value={purchase} onChange={setPurchase} prefix="$" step={1000} />
                    <Field label="Hold time" value={holdMonths} onChange={setHoldMonths} suffix="months" />
                    <Field label="Square footage" value={sqft} onChange={setSqft} suffix="sq ft" />
                    <Field label="Year built" value={yearBuilt} onChange={setYearBuilt} step={1} hint="reference only" plain />
                    <TextIn label="Analysis date" type="date" value={analysisDate} onChange={setAnalysisDate} />
                  </div>
                </section>
                {mgmt.found && <UwFound found={mgmt.found} photosUrl={photosUrl} repair={m.repair} />}
                <Group
                  id="rehab"
                  title="Rehab estimate"
                  sub={useRepairBuilder ? `${repairs.filter((r) => r.qty > 0).length} line items` : "One total amount"}
                  total={fmt(repairTotal)}
                  actions={
                    <button className="no-print grp-btn" onClick={() => setAiModal({ kind: "sow" })} title="Read a contractor's scope of work: milestones and rehab budget">
                      Read SOW
                    </button>
                  }
                >
                  <div
                    style={{
                      display: "flex",
                      gap: 14,
                      marginBottom: 14,
                    }}
                  >
                    {[
                      ["Manual total", false],
                      ["Itemized", true],
                    ].map(([lbl, val]) => (
                      <button
                        key={lbl}
                        onClick={() => setUseRepairBuilder(val)}
                        style={{
                          padding: "7px 16px",
                          borderRadius: 4,
                          fontSize: "calc(13.5px * var(--fs, 1))",
                          fontWeight: 700,
                          cursor: "pointer",
                          fontFamily: FONT,
                          border: `1px solid ${useRepairBuilder === val ? T.teal : T.border}`,
                          background: useRepairBuilder === val ? `${T.teal}26` : "transparent",
                          color: useRepairBuilder === val ? T.tealLt : T.txtDim,
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  {!useRepairBuilder ? (
                    <div
                      style={{
                        maxWidth: 320,
                      }}
                    >
                      <Field label="Total repair estimate" value={manualRepair} onChange={setManualRepair} prefix="$" step={500} />
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))",
                        gap: 20,
                      }}
                    >
                      {groups.map((g) => (
                        <div key={g}>
                          <div
                            style={{
                              fontSize: "calc(12px * var(--fs, 1))",
                              fontWeight: 700,
                              letterSpacing: "0",
                              color: T.tealLt,
                              marginBottom: 8,
                              paddingBottom: 5,
                              borderBottom: `1px solid ${T.border}`,
                            }}
                          >
                            {g}
                          </div>
                          {repairs.map(
                            (r, i) =>
                              r.group === g && (
                                <div
                                  key={i}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 6,
                                    padding: "4px 0",
                                    borderBottom: `1px solid ${T.border}44`,
                                  }}
                                >
                                  <input
                                    type="number"
                                    onFocus={(e) => e.target.select()}
                                    value={r.qty}
                                    min={0}
                                    onChange={(e) => updateRepair(i, "qty", e.target.value === "" ? 0 : parseFloat(e.target.value))}
                                    style={{
                                      width: 40,
                                      padding: "4px 5px",
                                      border: `1px solid ${T.border}`,
                                      borderRadius: 7,
                                      fontSize: "calc(13px * var(--fs, 1))",
                                      fontFamily: MONO,
                                      background: T.inputBg,
                                      color: T.txt,
                                      textAlign: "center",
                                    }}
                                  />
                                  <span
                                    style={{
                                      flex: 1,
                                      fontSize: "calc(13px * var(--fs, 1))",
                                      color: r.qty > 0 ? T.txt : T.txtMute,
                                      minWidth: 0,
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                    }}
                                    title={r.note ? `${r.label}: ${r.likely ? "likely. " : ""}${r.note}` : r.label}
                                  >
                                    {r.label}
                                    {r.likely && <em className="rp-likely">Likely</em>}
                                    {r.per && (
                                      <small className="rp-per">
                                        {r.per === "pct"
                                          ? `${num(r.price)}% of the other lines`
                                          : `$${num(r.price)} a sq ft × ${repairArea(r, sqft, repairLevelsNow) ? repairArea(r, sqft, repairLevelsNow).toLocaleString("en-US") : "?"} sq ft${r.per === "roof" ? (repairLevelsNow > 1 ? `, the house over ${repairLevelsNow} levels` : ", one level") : ""}`}
                                      </small>
                                    )}
                                    {/* v143: why the line is in, from the seller's photos (the daily deal email workflow) */}
                                    {r.note && num(r.qty) > 0 && <small className="rp-note">{r.note}</small>}
                                  </span>
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 1,
                                      flexShrink: 0,
                                    }}
                                    title={r.per === "pct" ? "Percent of the other lines — click to edit" : r.per ? "Price per square foot — click to edit" : "Unit price — click to edit"}
                                  >
                                    <span
                                      style={{
                                        fontSize: "calc(10px * var(--fs, 1))",
                                        color: T.txtMute,
                                      }}
                                    >
                                      {r.per === "pct" ? "%" : "$"}
                                    </span>
                                    <NumInput
                                      value={num(r.price)}
                                      step={r.per === "pct" ? 1 : r.per ? 0.25 : 100}
                                      aria-label={`${r.label}, price`}
                                      onValue={(v) => updateRepair(i, "price", v)}
                                      style={{
                                        width: 66,
                                        padding: "3px 5px",
                                        border: `1px solid ${T.border}`,
                                        borderRadius: 6,
                                        fontSize: "calc(12px * var(--fs, 1))",
                                        fontFamily: MONO,
                                        background: T.inputBg,
                                        color: T.txtDim,
                                        textAlign: "right",
                                      }}
                                    />
                                  </div>
                                  <span
                                    style={{
                                      fontSize: "calc(13px * var(--fs, 1))",
                                      color: r.qty > 0 ? T.teal : T.txtMute,
                                      fontFamily: MONO,
                                      width: 54,
                                      textAlign: "right",
                                      flexShrink: 0,
                                    }}
                                  >
                                    {fmt(priced.cost(r))}
                                  </span>
                                </div>
                              ),
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                                </Group>
                <Group
                  id="pm"
                  title="Project manager"
                  sub={!(m.pmFee > 0) ? "No fee" : pm.type === "flat" ? "Fixed amount, paid out of pocket" : `${+(pm.val || 0)}% of the rehab estimate, paid out of pocket`}
                  total={fmt(m.pmFee || 0)}
                >
                  <div className="pm-row">
                    {/* v112: Fixed amount first; labelled like the fee field beside it, so the two line up */}
                    <div className="pm-how">
                      <span style={{ display: "block", fontSize: "calc(13.5px * var(--fs, 1))", color: T.txtDim, marginBottom: 5, fontWeight: 500, fontFamily: LFONT }}>Fee set as</span>
                      <div className="seg" role="group" aria-label="How the fee is set">
                        <button className={pm.type === "flat" ? "on" : ""} onClick={() => setPm({ type: "flat", val: pm.type === "flat" ? pm.val : 0 })}>
                          Fixed amount
                        </button>
                        <button className={pm.type !== "flat" ? "on" : ""} onClick={() => setPm({ type: "pct", val: pm.type === "flat" ? 0 : pm.val })}>
                          % of rehab
                        </button>
                      </div>
                    </div>
                    {pm.type === "flat" ? (
                      <Field label="Fee for this project" value={pm.val || 0} onChange={(v) => setPm({ type: "flat", val: v })} prefix="$" step={500} />
                    ) : (
                      <Field
                        label="Fee"
                        value={pm.val || 0}
                        onChange={(v) => setPm({ type: "pct", val: v })}
                        suffix="% of rehab"
                        step={1}
                        hint={`${fmt(m.pmFee || 0)} on a ${fmt(m.repair || 0)} rehab`}
                      />
                    )}
                  </div>
                  <p className="pm-note">
                    Paid out of pocket in installments as the flip moves along (set them on the Expenses page), so no interest. It isn't part of the rehab
                    {graded ? " budget, so it doesn't change the deal's size class; it does lower the profit, ROI and grade." : " budget; it does lower the profit and the ROI."}
                  </p>
                </Group>
                <Group id="financing" title="Financing" sub={financingSub} total={fmt(m.totalFinancing)}>
                  <div style={{ marginBottom: 12 }}>
                    <span style={{ display: "block", fontSize: "calc(12px * var(--fs, 1))", color: T.txtDim, marginBottom: 5, fontWeight: 600 }}>Purchase loan from</span>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label="Purchase loan from">
                      {[
                        ["lender", "Outside lender"],
                        ["kappa", "Kappa internal loan"],
                      ].map(([k, l]) => (
                        <button
                          key={k}
                          aria-pressed={purchaseLender === k}
                          onClick={() => {
                            setPurchaseLender(k);
                            // the deal's own loan terms, if entered, follow the choice
                            setMgmt((mm) => {
                              const L = mm.financing && mm.financing.lender;
                              if (!L) return mm;
                              const name = k === "kappa" ? "Kappa internal loan" : L.name === "Kappa internal loan" ? "" : L.name;
                              return { ...mm, financing: { ...mm.financing, lender: { ...L, kind: k, name } } };
                            });
                          }}
                          style={{
                            padding: "7px 14px",
                            borderRadius: 4,
                            fontSize: "calc(13.5px * var(--fs, 1))",
                            fontWeight: 700,
                            cursor: "pointer",
                            fontFamily: FONT,
                            border: `1px solid ${purchaseLender === k ? T.violet : T.border}`,
                            background: purchaseLender === k ? `${T.violet}1a` : "transparent",
                            color: purchaseLender === k ? T.violet : T.txtDim,
                          }}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                    {purchaseLender === "kappa" && (
                      <span style={{ display: "block", fontSize: "calc(11.5px * var(--fs, 1))", color: T.txtMute, marginTop: 4, fontFamily: MONO }}>
                        the Financing card tracks Kappa's balance: what is spent, from each payment's date
                      </span>
                    )}
                  </div>
                  <div
                    className="field-grid-2"
                    style={{
                      display: "grid",
                      gap: 12,
                    }}
                  >
                    <Field
                      label="Loan on Purchase"
                      value={loanOnPurchasePct * 100}
                      onChange={(v) => setLoanOnPurchasePct(v / 100)}
                      suffix="%"
                      step={5}
                      accent={T.violet}
                      hint={`= ${fmt(purchase * loanOnPurchasePct)}`}
                    />
                    <Field
                      label="Loan on Rehab"
                      value={loanOnRehabPct * 100}
                      onChange={(v) => setLoanOnRehabPct(v / 100)}
                      suffix="%"
                      step={5}
                      accent={T.violet}
                      hint={`= ${fmt(m.repair * loanOnRehabPct)}`}
                    />
                  </div>
                  <div
                    className="field-grid-2"
                    style={{
                      display: "grid",
                      gap: 12,
                    }}
                  >
                    <Field
                      label="Purchase Rate"
                      value={intRatePurchase * 100}
                      onChange={(v) => setIntRatePurchase(v / 100)}
                      suffix="%"
                      step={0.25}
                      accent={T.violet}
                    />
                    <Field
                      label="Rehab Rate"
                      value={intRateRehab * 100}
                      onChange={(v) => setIntRateRehab(v / 100)}
                      suffix="%"
                      step={0.25}
                      accent={T.violet}
                    />
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <span
                      style={{
                        display: "block",
                        fontSize: "calc(12px * var(--fs, 1))",
                        color: T.txtDim,
                        marginBottom: 5,
                        letterSpacing: "0",
                        fontWeight: 600,
                      }}
                    >
                      Rehab funding
                    </span>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {[
                        ["internal", "Kappa internal loan"],
                        ["draws", "Lender draws"],
                      ].map(([k, l]) => (
                        <button
                          key={k}
                          onClick={() => setRehabFunding(k)}
                          style={{
                            padding: "7px 14px",
                            borderRadius: 4,
                            fontSize: "calc(13.5px * var(--fs, 1))",
                            fontWeight: 700,
                            cursor: "pointer",
                            fontFamily: FONT,
                            border: `1px solid ${rehabFunding === k ? T.violet : T.border}`,
                            background: rehabFunding === k ? `${T.violet}1a` : "transparent",
                            color: rehabFunding === k ? T.violet : T.txtDim,
                          }}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                    <span style={{ display: "block", fontSize: "calc(11.5px * var(--fs, 1))", color: T.txtMute, marginTop: 4, fontFamily: MONO }}>
                      {rehabFunding === "draws"
                        ? `interest only from each draw date, avg ${Number.isFinite(m.rehabMonthsOutstanding) ? m.rehabMonthsOutstanding.toFixed(1) : "—"} of ${holdMonths} mo outstanding`
                        : `full rehab amount advanced at closing, interest for all ${holdMonths} mo`}
                    </span>
                  </div>
                  {rehabFunding === "draws" && (
                    <div className="field-grid-3" style={{ display: "grid", gap: 10 }}>
                      <Field label="No. of draws" value={drawCount} onChange={(v) => setDrawCount(Math.max(1, Math.round(v || 1)))} step={1} accent={T.violet} />
                      <Field
                        label="Rehab period"
                        value={drawMonths}
                        onChange={setDrawMonths}
                        suffix="mo"
                        step={0.5}
                        accent={T.violet}
                        hint={drawMonths > holdMonths ? "capped at hold time" : undefined}
                      />
                      <Field
                        label="Fee per draw"
                        value={drawFee}
                        onChange={setDrawFee}
                        prefix="$"
                        step={25}
                        hint={m.drawAmount > 0 ? `${fmt(m.drawAmount)} per draw` : undefined}
                      />
                    </div>
                  )}
                  <Field label="Points / Lender Fees" value={points} onChange={setPoints} prefix="$" hint="paid at closing, funded by the investor (auto)" />
                  <div
                    style={{
                      marginTop: 4,
                      paddingTop: 12,
                      borderTop: `1px solid ${T.border}`,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 10,
                      }}
                    >
                      <span
                        style={{
                          fontSize: "calc(12px * var(--fs, 1))",
                          fontWeight: 700,
                          letterSpacing: "0",
                          color: T.violet,
                        }}
                      >
                        Investor Capital
                      </span>
                      {investorAuto ? (
                        <span
                          style={{
                            fontSize: "calc(10px * var(--fs, 1))",
                            fontWeight: 800,
                            letterSpacing: "0",
                            padding: "2px 7px",
                            borderRadius: 20,
                            background: `${T.violet}22`,
                            color: T.violet,
                          }}
                        >
                          AUTO
                        </span>
                      ) : (
                        <button
                          onClick={() => setInvestorAuto(true)}
                          title="Re-enable automatic calculation"
                          style={{
                            fontSize: "calc(10px * var(--fs, 1))",
                            fontWeight: 800,
                            letterSpacing: "0",
                            padding: "2px 7px",
                            borderRadius: 20,
                            background: "transparent",
                            border: `1px solid ${T.border}`,
                            color: T.txtMute,
                            cursor: "pointer",
                          }}
                        >
                          ↺ AUTO
                        </button>
                      )}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "baseline",
                        padding: "6px 10px",
                        marginBottom: 10,
                        background: T.inputBg,
                        borderRadius: 4,
                      }}
                    >
                      <span
                        style={{
                          fontSize: "calc(12px * var(--fs, 1))",
                          color: T.txtDim,
                        }}
                      >
                        Buying Costs + Lender Fees{" "}
                        <span
                          style={{
                            color: T.txtMute,
                          }}
                        >
                          (mirrored, funded by investor)
                        </span>
                      </span>
                      <span
                        style={{
                          fontSize: "calc(14px * var(--fs, 1))",
                          fontWeight: 700,
                          color: T.violet,
                          fontFamily: MONO,
                        }}
                      >
                        {fmt(m.totalBuying + points)}
                      </span>
                    </div>
                    <div
                      className="field-grid-2"
                      style={{
                        display: "grid",
                        gap: 12,
                      }}
                    >
                      <Field
                        label="Investor Amount"
                        value={m.investorAmount}
                        onChange={(v) => {
                          setInvestorAmount(v);
                          setInvestorAuto(false);
                        }}
                        prefix="$"
                        step={5000}
                        accent={T.violet}
                        hint={
                          investorAuto
                            ? "= down payment + closing costs + lender fees"
                            : m.investorAmount > 0
                              ? `Flat return: ${fmt(m.investorInterest)}`
                              : "manual override"
                        }
                      />
                      <Field
                        label="Investor Return %"
                        value={investorRate * 100}
                        onChange={(v) => setInvestorRate(v / 100)}
                        suffix="%"
                        step={0.5}
                        accent={T.violet}
                      />
                    </div>
                  </div>
                  <div
                    style={{
                      background: T.inputBg,
                      borderRadius: 4,
                      padding: "10px 14px",
                      marginTop: 4,
                    }}
                  >
                    <LR label="Total Loan Amount" value={fmt(m.loanAmount)} accent={T.violet} />
                    <LR label={`Purchase-loan interest (${holdMonths} mo)`} value={fmt(m.interestPurchase)} />
                    <LR
                      label={rehabFunding === "draws" ? `Rehab draws interest (avg ${m.rehabMonthsOutstanding.toFixed(1)} mo)` : `Rehab-loan interest (${holdMonths} mo)`}
                      value={fmt(m.interestRehab)}
                    />
                    {points > 0 && <LR label="Points / lender fees" value={fmt(points)} />}
                    {m.drawFees > 0 && <LR label="Draw fees" value={fmt(m.drawFees)} />}
                    {m.investorAmount > 0 && <LR label="Investor flat return" value={fmt(m.investorInterest)} />}
                    <LR label="Total Financing Cost" value={fmt(m.totalFinancing)} strong={true} accent={T.violet} />
                  </div>
                                </Group>
                <Group id="holding" title="Holding costs" sub={`${fmt(m.totalMonthlyHold)} a month for ${holdMonths || 0} months`} total={fmt(m.totalHolding)}>
                  <Field label="Property Taxes (annual)" value={taxAnnual} onChange={setTaxAnnual} prefix="$" hint={`${fmt(taxAnnual / 12)}/mo`} />
                  <div
                    className="field-grid-2"
                    style={{
                      display: "grid",
                      gap: 12,
                    }}
                  >
                    <Field label="Insurance /mo" value={insMonthly} onChange={setInsMonthly} prefix="$" />
                    <Field label="HOA /mo" value={hoaMonthly} onChange={setHoaMonthly} prefix="$" />
                  </div>
                  <div
                    className="field-grid-3"
                    style={{
                      display: "grid",
                      gap: 10,
                    }}
                  >
                    <Field label="Gas" value={utilGas} onChange={setUtilGas} prefix="$" />
                    <Field label="Water" value={utilWater} onChange={setUtilWater} prefix="$" />
                    <Field label="Electric" value={utilElec} onChange={setUtilElec} prefix="$" />
                  </div>
                  <Field label="Misc holding /mo" value={miscHold} onChange={setMiscHold} prefix="$" />
                  <div
                    style={{
                      background: T.inputBg,
                      borderRadius: 4,
                      padding: "10px 14px",
                    }}
                  >
                    <LR label="Monthly holding" value={fmt(m.totalMonthlyHold)} />
                    <LR label={`Total holding × ${holdMonths} mo`} value={fmt(m.totalHolding)} strong={true} />
                  </div>
                                </Group>
                <Group
                  id="buying"
                  title="Buying costs"
                  sub={txnSummary(buyTxn, "of purchase")}
                  total={fmt(m.totalBuying)}
                >
                  <TxnEditor
                    side="Buying"
                    items={buyTxn}
                    setItems={setBuyTxn}
                    basis={purchase}
                    basisLabel="of purchase"
                    accent={T.blue}
                    typeOverrides={BUY_TYPE_OVERRIDES}
                    labelOverrides={BUY_LABEL_OVERRIDES}
                  />
                                </Group>
                <Group
                  id="selling"
                  title="Selling costs"
                  sub={txnSummary(sellTxn, "of ARV")}
                  total={fmt(m.totalSelling)}
                >
                  <TxnEditor side="Selling" items={sellTxn} setItems={setSellTxn} basis={arv} basisLabel="of ARV" accent={T.blue} />
                                </Group>
              </div>
              <ResultsRail
                deal={deal}
                graded={graded}
                m={m}
                mao={mao}
                purchase={purchase}
                arv={arv}
                investorAmount={m.investorAmount}
                sqft={sqft}
                gradeRef={gradeCardRef}
                onGradeHover={setGradeHover}
              />
            </div>
          </React.Fragment>
        ) : mode === "forecast" && FC_STAGES.includes(stage) ? (
          <ForecastTab ctx={forecastCtx()} setMgmt={setMgmt} addLog={addLogEntry} onGo={goProject} />
        ) : mode === "liens" && LW_STAGES.includes(stage) ? (
          <LienTab
            key={(loadedRef.current && loadedRef.current.id) || "new"}
            mgmt={mgmt}
            setMgmt={setMgmt}
            addLog={addLogEntry}
            userEmail={userEmail}
            address={address}
            cfg={settings.lienCfg || {}}
            onSaveCfg={saveLienCfg}
            upload={lienUpload}
            live={dealTok.live}
            removeFile={lienRemove}
            actuals={actuals}
            setActuals={setActuals}
            onReadContract={() => setAiModal({ kind: "contract" })}
            onOpenContact={openContact}
            directory={directory}
            onGo={goProject}
          />
        ) : mode === "schedule" && GT_STAGES.includes(stage) ? (
          <GanttTab key={(loadedRef.current && loadedRef.current.id) || "new"} mgmt={mgmt} setMgmt={setMgmt} actuals={actuals} addLog={addLogEntry} userEmail={userEmail} address={address} stage={stage} />
        ) : (
          <React.Fragment>
          <ExpensesDocs
            strip={<MoneyStrip ctx={forecastCtx()} stage={stage} actualSale={actualSale} />}
            contacts={mgmt.contacts || []}
            directory={directory}
            railExtra={<FinancingPanel mgmt={mgmt} setMgmt={setMgmt} uw={posUw} m={m} stage={stage} actuals={actuals} addLog={addLogEntry} />}
            actuals={actuals}
            setActuals={setActuals}
            pushActuals={pushActuals}
            actualsTotal={actualsTotal}
            actualSale={actualSale}
            setActualSale={setActualSale}
            m={m}
            uwBaseline={uwBaseline}
            arv={arv}
            stage={stage}
            mgmt={mgmt}
            upd={(path, val) => setMgmt((mm) => setIn(mm, path, val))}
            repairs={repairsPriced}
            useRepairBuilder={useRepairBuilder}
            repairTotal={repairTotal}
            onGo={goProject}
            onImportClosing={(sd, source) => setAiModal({ kind: "closing", side: sd, origin: "ledger", source: source || null })}
            onImportSow={(source) => setAiModal({ kind: "sow", origin: "ledger", source: source || null })}
            onReadInvoice={(source) => setAiModal({ kind: "invoice", source: source || null })}
            onReadContract={(source) => setAiModal({ kind: "contract", source: source || null })}
            onEditPk={(id) => setPkWin(id)}
            onUnpayLien={unpayLien}
            directory={directory}
            onOpenContact={openContact}
            onOpenAnalysis={openAnalysis}
            onDeleteAnalysis={deleteAnalysis}
            onUploadDoc={(f) => uploadDealDoc(f, "")}
            openAttachment={openAttachment}
            connected={!!accessToken && !!settings.folderId}
            docUploading={docUploading === dealTok}
            entryTools={{ upload: uploadEntryFiles, addLink: addEntryLink, remove: removeAttachment, uploading: fileUploading, connected: !!accessToken && !!settings.folderId }}
            focus={ledgerFocus}
            onFocused={() => setLedgerFocus(null)}
            position={positionProps}
            fc={forecastNow().fc}
            setMgmt={setMgmt}
            onSearchAll={accessToken ? searchAllProjects : null}
            onShowDocs={() => {
              setDocFolderSel("claude");
              goProject("docs");
            }}
            pmPanel={
              pmFeeFor(mgmt, stage, m) > 0 || actuals.some((a) => a.tag === "pm_fee") ? (
                <PmPayments
                  mgmt={mgmt}
                  onGo={goProject}
                  directory={directory}
                  onOpenContact={openContact}
                  upd={(path, val) => setMgmt((mm) => setIn(mm, path, val))}
                  actuals={actuals}
                  pushActuals={pushActuals}
                  fee={pmFeeFor(mgmt, stage, m)}
                  feeNote={
                    pmFrom
                      ? `from the forecast (${pmFrom.name || "scenario"})`
                      : pm.type === "flat"
                        ? "fixed amount"
                        : `${+(pm.val || 0)}% of the ${fmt(m.repair || 0)} rehab estimate`
                  }
                  addLog={addLogEntry}
                  onFee={
                    stage === "sold" && pmFrom
                      ? (v) => {
                          setMgmt((mm) => ({ ...mm, scenarios: (mm.scenarios || []).map((s) => (s.id === pmFrom.id ? { ...s, pm: v } : s)) }));
                          addLogEntry(`Project manager's fee: ${fmt(num(pmFrom.pm))} → ${fmt(v)}`);
                        }
                      : null
                  }
                  onEditFee={() => {
                    // with a forecast the fee is the forecast's: change it there
                    if (forecastScenario(mgmt, stage)) return goProject("forecast");
                    // open the Project manager group in Flip analysis and bring it into view
                    try {
                      localStorage.setItem(GROUPS_KEY, JSON.stringify({ ...loadGroups(), pm: true }));
                    } catch (e) {}
                    setMode("underwrite");
                    setTimeout(() => {
                      const el = document.getElementById("grp-pm");
                      if (el && el.scrollIntoView) el.scrollIntoView({ block: "start", behavior: "smooth" });
                    }, 60);
                  }}
                />
              ) : null
            }
          />
          </React.Fragment>
        )}
        {stagePanel && (
          <StagePanel
            stageKey={stagePanel}
            stage={stage}
            mgmt={mgmt}
            setMgmt={setMgmt}
            m={m}
            uwBaseline={uwBaseline}
            actuals={actuals}
            actualSale={actualSale}
            setActualSale={setActualSale}
            purchase={purchase}
            arv={arv}
            holdMonths={holdMonths}
            dealInputs={dealInputs}
            fcCtx={FC_STAGES.includes(stage) ? forecastCtx() : null}
            rehabFunding={rehabFunding}
            userEmail={userEmail}
            onImportSow={() => setAiModal({ kind: "sow" })}
            onSchedule={GT_STAGES.includes(stage) ? () => (setStagePanel(null), goProject("schedule")) : null}
            onGoTasks={PT_STAGES.includes(stage) ? (ck) => (setStagePanel(null), setTaskList(ck), goProject("tasks")) : null}
            onPick={(k) => setStagePanel(k)}
            onClose={() => setStagePanel(null)}
          />
        )}
        </React.Fragment>
        )}
        <footer
          className="no-print"
          style={{
            textAlign: "center",
            fontSize: "calc(12px * var(--fs, 1))",
            color: T.txtMute,
            marginTop: 14,
            fontFamily: MONO,
          }}
        >
          Kappa Real Estate Investments, Deal Breaker {typeof APP_VERSION !== "undefined" ? APP_VERSION : ""}
        </footer>
          </div>
        </main>
        </UndoCtx.Provider>
      </div>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById("root")).render(<App />);
