// ============================================================================
// v26 — PIPELINE CORE: stages, deal model helpers, summaries, Drive & Claude
// ============================================================================

// ---------- small utils ----------
const pad2 = (n) => String(n).padStart(2, "0");
// v157: the libraries sit next to the app (lib/), so it opens without the outside site they came from, and offline; that
// site stands by for a page that doesn't have them
function loadLib(own, cdn, ready, sorry) {
  const get = (src) =>
    new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => (ready() ? res(ready()) : rej(new Error(sorry)));
      s.onerror = () => (s.remove(), rej(new Error(sorry)));
      document.head.appendChild(s);
    });
  return ready() ? Promise.resolve(ready()) : get(own).catch(() => get(cdn));
}
const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayISO = () => isoOf(new Date());
// v153: the day a moment falls on here ("2026-12-24T22:30:00Z" is the 25th in Israel); a plain date stays as it is
const dayOfTs = (ts) => {
  const s = String(ts || "");
  if (s.length <= 10) return s;
  const d = new Date(s);
  return isNaN(d) ? s.slice(0, 10) : isoOf(d);
};
const parseISO = (s) => {
  if (!s || typeof s !== "string") return null;
  const [y, mo, d] = s.slice(0, 10).split("-").map(Number);
  if (!y || !mo || !d) return null;
  return new Date(y, mo - 1, d);
};
const daysBetween = (a, b) => {
  const A = parseISO(a),
    B = parseISO(b);
  if (!A || !B) return null;
  return Math.round((B - A) / 86400000);
};
const monthsBetween = (a, b) => {
  const d = daysBetween(a, b);
  return d == null ? null : d / 30.4375;
};
const addDaysISO = (s, n) => {
  const d = parseISO(s);
  if (!d) return "";
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
const addMonthsISO = (s, n) => {
  const d = parseISO(s);
  if (!d) return "";
  const whole = Math.floor(n);
  const t = new Date(d.getFullYear(), d.getMonth() + whole, d.getDate());
  t.setDate(t.getDate() + Math.round((n - whole) * 30.4375));
  return isoOf(t);
};
// Dates read MM/DD/YYYY everywhere (MM/DD in compact rows)
const fmtDate = (s) => {
  const d = parseISO(s);
  return d ? `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}` : "—";
};
const fmtDateShort = (s) => {
  const d = parseISO(s);
  return d ? `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}` : "—";
};
// v155: a date is written one way everywhere, MM/DD/YYYY; where the weekday helps it comes before it ("Thu 12/24/2026")
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const fmtDay = (s, full) => {
  const d = parseISO(s);
  return d ? `${full ? `${WEEKDAYS[d.getDay()]},` : WEEKDAYS[d.getDay()].slice(0, 3)} ${fmtDate(s)}` : "—";
};
const fmtTs = (ts) => {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d)) return "";
  return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}, ` + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};
const relDays = (n) => {
  if (n == null) return "";
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const numId = (() => {
  let last = 0;
  return () => {
    const n = Math.max(Date.now(), last + 1);
    last = n;
    return n;
  };
})();
const R0 = (n) => (Number.isFinite(n) ? Math.round(n) : undefined);
const num = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);
const setIn = (obj, path, val) => {
  const keys = path.split(".");
  const out = { ...obj };
  let cur = out;
  for (let i = 0; i < keys.length - 1; i++) {
    cur[keys[i]] = { ...(cur[keys[i]] || {}) };
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = val;
  return out;
};
const nameOnly = (email) => (email ? String(email).split("@")[0] : "");
const fileNameFor = (address) => address.trim().replace(/[\/\\:*?"<>|]/g, "_") + ".json";
const splitAddress = (name) => {
  const s = (name || "").replace(/\.json$/, "");
  const i = s.indexOf(",");
  return i > 0 ? [s.slice(0, i).trim(), s.slice(i + 1).trim()] : [s, ""];
};

// ---------- stages ----------
const STAGES = [
  // v74: each stage has its own hue, used the same way everywhere (dot, tinted header, step card):
  // color = the dot and the strong accent; ink = text on the tint; tint / soft / line = backgrounds and border
  // (v99: On market pink, not teal, so it doesn't read as Sold green on the map and the pipeline)
  { key: "analyzing", label: "Analyzing", color: "#6D28D9", ink: "#5B21B6", tint: "#EDE9FE", soft: "#F7F5FF", line: "#DDD6FE", icon: "scan", dateLabel: "Analyzed" },
  // v162: the visit to the house, set or done, until there's a decision. Still before a contract (isEarly): the deal keeps
  // its grade and stays under Properties, with no plan, ledger or tasks yet. A deal can skip it.
  { key: "walk", label: "Walkthrough", color: "#0E7490", ink: "#155E75", tint: "#CFFAFE", soft: "#F0FDFF", line: "#A5F3FC", icon: "cal", dateLabel: "Walkthrough" },
  { key: "contract", label: "Under contract", color: "#1D4ED8", ink: "#1E40AF", tint: "#DBEAFE", soft: "#F3F8FF", line: "#BFDBFE", icon: "contract", dateLabel: "Contract" },
  { key: "rehab", label: "Rehab", color: "#B45309", ink: "#92400E", tint: "#FEF3C7", soft: "#FFFBEB", line: "#FDE68A", icon: "hammer", dateLabel: "Closed" },
  { key: "market", label: "On market", color: "#DB2777", ink: "#9D174D", tint: "#FCE7F3", soft: "#FDF2F8", line: "#FBCFE8", icon: "tag", dateLabel: "Listed" },
  { key: "sold", label: "Sold", color: "#15803D", ink: "#166534", tint: "#DCFCE7", soft: "#F0FDF4", line: "#BBF7D0", icon: "trophy", dateLabel: "Sold" },
];
const DEAD_STAGE = { key: "dead", label: "Dead", color: "#64748B", ink: "#475569", tint: "#F1F5F9", soft: "#F8FAFC", line: "#E2E8F0", icon: "x", dateLabel: "Dead" };
// CSS variables for a stage-colored element: style={stageVars("rehab")}
const stageVars = (k) => {
  const m = stageMeta(k);
  return { "--st-fg": m.color, "--st-ink": m.ink, "--st-tint": m.tint, "--st-soft": m.soft, "--st-line": m.line };
};
// a grade as a colored badge: A green, B blue, C amber, D and Reject red
const gradeTone = (g) => {
  const x = String(g || "").toUpperCase();
  return x.startsWith("A") ? "g-a" : x.startsWith("B") ? "g-b" : x.startsWith("C") ? "g-c" : x ? "g-d" : "";
};
const stageIdx = (k) => STAGES.findIndex((s) => s.key === k);
const stageMeta = (k) => STAGES.find((s) => s.key === k) || DEAD_STAGE;
const ACTIVE_STAGES = ["contract", "rehab", "market"];
// v162: before a contract: being analyzed, or with a walkthrough
const EARLY_STAGES = ["analyzing", "walk"];
const isEarly = (st) => EARLY_STAGES.includes(st);
// the stage a deal goes back to. A walkthrough can be skipped, so from a contract it's the one the deal came from
const stageBefore = (st, history) => {
  const i = stageIdx(st);
  if (i < 1) return null;
  if (st !== "contract") return STAGES[i - 1];
  const from = (history || []).filter((h) => h && isEarly(h.stage)).pop();
  return stageMeta(from ? from.stage : "analyzing");
};
// v159: the grade is there to decide whether to buy, so a deal has one only until there's a contract (a dead one, when
// it died before that). From the contract on it's judged by its forecast, and after the sale by what it made, against
// the plan. diedIn: the stage a dead deal was in. v162: a walkthrough is before the decision too, and often moves it.
const isGraded = (st, diedIn) => isEarly(st === "dead" ? diedIn || "analyzing" : st);
const DEAL_SOURCES = ["MLS", "Wholesaler", "Off-market / direct", "Agent", "Auction", "Facebook group", "Probate", "Other"];
const OFFER_STATUSES = ["Sent", "Countered", "Accepted", "Rejected", "Withdrawn"];
// v157: the buyer under contract now: not one from before the house was listed this time
const buyerNow = (mg) => !!(mg && mg.buyer && mg.buyer.date) && !(mg.listing && mg.listing.date && mg.buyer.date < mg.listing.date);
// v169: a house that went to somebody else is a reason of its own, with the price it went for (mgmt.lost)
const DEAD_TOOK = "Seller took a higher offer";
const DEAD_NO = "Offer rejected";
const DEAD_REASONS = [
  "Numbers don't work",
  DEAD_TOOK,
  DEAD_NO,
  "Inspection issues",
  "Title issues",
  "Financing fell through",
  "Seller backed out",
  "Other",
];
// a deal that died before v169 keeps the reason it was given ("Offer rejected / outbid")
const deadReasons = (cur) => (cur && !DEAD_REASONS.includes(cur) ? [cur, ...DEAD_REASONS] : DEAD_REASONS);
// ---------- v169: our offers that wait for an answer, and the offer the seller took instead ----------
// mgmt.lost: { price, date }, the offer of somebody else that the seller took (price 0: not known).
const openOffers = (offers) => (offers || []).filter((o) => /^(sent|countered)$/i.test(o.status || "") && num(o.amount) > 0);
const bestOffer = (offers) => (offers || []).reduce((mx, o) => Math.max(mx, num(o.amount)), 0);
// it says something only while it's so: on a dead deal, when that's the reason; on one that's still open, until we offer again
function lostNow(mg, dead) {
  const L = mg && mg.lost;
  if (!L) return null;
  const last = mg.offers[mg.offers.length - 1];
  if (dead ? !mg.dead || mg.dead.reason !== DEAD_TOOK : last && offerOut(last.amount, last.status)) return null;
  const price = num(L.price),
    best = bestOffer(mg.offers);
  return { price, best, gap: price > 0 && best > 0 && price > best ? price - best : 0, date: L.date || "" };
}
// how far we were: "$14,999 above our $115,000"
const lostGap = (price, best) => (price > 0 && best > 0 && price > best ? `${fmt(price - best)} above our ${fmt(best)}` : "");
const CONTACT_ROLES = [
  "Title company",
  "Lender",
  "Wholesaler",
  "Seller",
  "Seller's agent",
  "Listing agent",
  "Buyer's agent",
  "Project manager",
  "Contractor",
  "Subcontractor",
  "Supplier",
  "Inspector",
  "Insurance",
  "Investor",
  "Other",
];
const BUYER_FINANCING = ["Cash", "Conventional", "FHA", "VA", "Hard money", "Other"];
const DEFAULT_MILESTONES = [
  "Demo & cleanout",
  "Roof & exterior",
  "Rough-ins (plumbing / electric / HVAC)",
  "Permits & inspections",
  "Drywall",
  "Kitchen",
  "Bathrooms",
  "Flooring",
  "Paint",
  "Fixtures & finishes",
  "Landscaping",
  "Final clean & punch list",
];
const CHECKLIST_TEMPLATES = {
  contract: [
    "EMD deposited",
    "Inspection scheduled",
    "Inspection completed",
    "Title ordered",
    "Title commitment reviewed",
    "Lender approval / appraisal",
    "Investor funds confirmed",
    "Insurance bound",
    "Final walkthrough",
    "Closing funds wired",
  ],
  rehab: ["Utilities transferred", "Locks changed / lockbox", "Contractor agreement signed", "Permits pulled", "Before photos taken"],
  market: ["Listing agent signed", "Professional photos", "Listing live on MLS", "Disclosures prepared"],
};
// ---------- project manager fee and its installments ----------
const pmFeeOf = (pm, repair) => {
  if (!pm) return 0;
  const v = Math.max(0, parseFloat(pm.val) || 0);
  return pm.type === "flat" ? v : ((repair || 0) * v) / 100;
};
// when an installment falls due: a step of the flip
const PM_WHEN = [
  ["closing", "At the purchase closing"],
  ["rehabStart", "When the rehab starts"],
  ["rehabDone", "When the rehab is done"],
  ["listed", "When it's listed"],
  ["sold", "At the sale"],
];
// besides the flip steps: a set date ("date", with inst.on) or a rehab milestone being done ("ms:<id>")
const pmWhenLabel = (w, mg, inst) => {
  if (w === "date") return inst && inst.on ? `On ${fmtDate(inst.on)}` : "On a date";
  if (String(w || "").startsWith("ms:")) {
    const ms = mg && mg.rehab && (mg.rehab.milestones || []).find((x) => "ms:" + x.id === w);
    return ms ? `When "${ms.label}" is done` : "When a rehab milestone is done";
  }
  return (PM_WHEN.find((x) => x[0] === w) || [w, w])[1];
};
const PM_DEFAULT_PLAN = () => [
  { id: "pm1", when: "rehabStart", pct: 40 },
  { id: "pm2", when: "rehabDone", pct: 40 },
  { id: "pm3", when: "sold", pct: 20 },
];
const pmDueDate = (mg, when, inst) => {
  if (when === "date") return (inst && inst.on) || "";
  if (String(when || "").startsWith("ms:")) {
    const ms = (mg.rehab.milestones || []).find((x) => "ms:" + x.id === when);
    return ms && ms.status === "done" ? dayOfTs(ms.doneAt) || todayISO() : "";
  }
  return (
    {
      closing: mg.closing.date,
      rehabStart: mg.rehab.startDate,
      rehabDone: mg.rehab.endDate,
      listed: mg.listing.date,
      sold: mg.sale.date,
    }[when] || ""
  );
};
// Payment terms: nothing is due until they are agreed (or a payment has been logged, which means they were)
const pmAgreed = (mg, actuals) => {
  const t = mg.pm && mg.pm.terms;
  return t === "agreed" || (t !== "open" && (actuals || []).some((a) => a.tag === "pm_fee"));
};
const PM_PRESETS = (mg) => {
  const ms = (mg.rehab.milestones || []).filter((x) => x.label);
  const out = [
    ["stages", "In stages: 40 / 40 / 20", () => PM_DEFAULT_PLAN().map((x) => ({ ...x, id: uid() }))],
    ["sale", "All at the sale", () => [{ id: uid(), when: "sold", pct: 100 }]],
  ];
  if (ms.length >= 2 && ms.length <= 15) {
    out.push([
      "ms",
      `By rehab milestones (${ms.length})`,
      () => {
        const each = Math.floor((100 / ms.length) * 100) / 100;
        return ms.map((x, i) => ({ id: uid(), when: "ms:" + x.id, pct: i === ms.length - 1 ? Math.round((100 - each * (ms.length - 1)) * 100) / 100 : each }));
      },
    ]);
  }
  return out;
};
// each installment: its share of the fee, when it's due, and the ledger entry that paid it
function pmPlan(mg, actuals, fee, today) {
  const t = today || todayISO();
  const list = (mg.pm && mg.pm.installments) || [];
  const agreed = pmAgreed(mg, actuals);
  const rows = list.map((inst, i) => {
    const amount = Math.round((fee * (parseFloat(inst.pct) || 0)) / 100);
    const paid = (actuals || []).find((a) => a.tag === "pm_fee" && a.pmInst === inst.id) || null;
    const due = pmDueDate(mg, inst.when, inst);
    const status = paid ? "paid" : !agreed ? "draft" : due && due <= t ? "due" : "later";
    return { inst, i, amount, due, paid, status };
  });
  const paidTotal = (actuals || []).filter((a) => a.tag === "pm_fee").reduce((s, a) => s + (parseFloat(a.amount) || 0), 0);
  const dueTotal = rows.filter((r) => r.status === "due").reduce((s, r) => s + r.amount, 0);
  const pctTotal = list.reduce((s, x) => s + (parseFloat(x.pct) || 0), 0);
  return { rows, paidTotal, dueTotal, pctTotal, agreed };
}
// the project manager's fee: the forecast's once one is saved, else the Flip analysis's. v151: also after the sale (it
// went back to the Flip analysis's, and what was still owed could change)
const pmFeeFor = (mg, st, m) => {
  const f = forecastScenario(mg, st === "sold" ? "market" : st);
  return f ? num(f.pm) : num(m && m.pmFee);
};

// ---------- rehab clock ----------
// Rehab time runs from the day work actually starts. The days between the purchase closing and that
// start are measured on their own and are not rehab time (they are hold time).
function rehabClock(mg, today) {
  const t = today || todayISO();
  const cd = mg.closing.date,
    st = mg.rehab.startDate;
  const gap = cd ? daysBetween(cd, st || t) : null;
  const day = st ? daysBetween(st, mg.rehab.endDate || t) : null;
  const plan = st && mg.rehab.targetEnd ? daysBetween(st, mg.rehab.targetEnd) : null;
  return { waiting: !st, gap: gap != null ? Math.max(0, gap) : null, day: day != null ? Math.max(0, day) : null, plan };
}
// v88: a rehab start nobody chose. Up to v48, moving a deal to Rehab set the start to the closing day by itself
// (the log says "Closed on … — rehab started"), whether or not work had begun; v49 stopped that, but deals moved
// before it kept the date. Flagged while the rehab is on, no milestone has moved, and nobody has confirmed it since.
function rehabStartAuto(mg) {
  const r = (mg && mg.rehab) || {};
  if (!r.startDate || r.endDate || r.startDate !== (mg.closing && mg.closing.date)) return false;
  if ((r.milestones || []).some((x) => x.status && x.status !== "todo")) return false;
  const log = mg.log || [];
  return log.some((e) => /^Closed on .+ — rehab started$/.test(e.text || "")) && !log.some((e) => /^Rehab started on /.test(e.text || ""));
}
// what can be done about the start: clear it (the deal waits for the work again), keep it, or plan one
// (rehab.sched.start: what the Schedule, and the payments tied to it, count from until the work starts)
const rehabStartActs = (mg, setMgmt, addLog) => ({
  unstart: () => {
    const st = mg.rehab.startDate;
    setMgmt((mm) => ({ ...mm, rehab: { ...mm.rehab, startDate: "" } }));
    addLog(`Rehab start (${fmtDate(st)}) cleared: work hasn't started yet`);
  },
  keep: () => addLog(`Rehab started on ${fmtDate(mg.rehab.startDate)}, the closing day (confirmed)`),
  plan: (d) => setMgmt((mm) => ({ ...mm, rehab: { ...mm.rehab, sched: { ...(mm.rehab.sched || {}), start: d || undefined } } })),
});
const mkItems = (labels) => labels.map((label) => ({ id: uid(), label, done: false }));
const emptyMgmt = () => ({
  source: "",
  offers: [],
  contract: { date: "", price: 0, expectedClosing: "", inspectionEnd: "", emd: 0 },
  closing: { date: "", price: 0 },
  rehab: {
    startDate: "",
    targetEnd: "",
    endDate: "",
    milestones: DEFAULT_MILESTONES.map((label) => ({ id: uid(), label, status: "todo" })),
  },
  draws: [],
  listing: { date: "", price: 0, agent: "", prices: [], offers: [] },
  buyer: { date: "", price: 0, expectedClosing: "", financing: "", inspectionEnd: "" },
  sale: { date: "" },
  dead: null,
  lost: null,
  visit: null,
  compAfter: null,
  checklists: {
    contract: mkItems(CHECKLIST_TEMPLATES.contract),
    rehab: mkItems(CHECKLIST_TEMPLATES.rehab),
    market: mkItems(CHECKLIST_TEMPLATES.market),
  },
  contacts: [],
  docs: [],
  log: [],
  lessons: "",
  analyses: [],
  utilities: null,
  pm: { installments: PM_DEFAULT_PLAN() },
});
function mergeMgmt(x) {
  const e = emptyMgmt();
  if (!x || typeof x !== "object") return e;
  const o = (k) => ({ ...e[k], ...(x[k] || {}) });
  return {
    ...e,
    ...x,
    contract: o("contract"),
    closing: o("closing"),
    rehab: { ...o("rehab"), milestones: Array.isArray(x.rehab && x.rehab.milestones) ? x.rehab.milestones : e.rehab.milestones },
    listing: {
      ...o("listing"),
      prices: (x.listing && x.listing.prices) || [],
      offers: (x.listing && x.listing.offers) || [],
    },
    buyer: o("buyer"),
    sale: o("sale"),
    checklists: { ...e.checklists, ...(x.checklists || {}) },
    offers: x.offers || [],
    draws: x.draws || [],
    contacts: x.contacts || [],
    docs: x.docs || [],
    log: x.log || [],
    lessons: x.lessons || "",
    analyses: Array.isArray(x.analyses) ? x.analyses : [],
    credits: Array.isArray(x.credits) ? x.credits : [],
    pm: x.pm && Array.isArray(x.pm.installments) ? x.pm : { ...e.pm, ...(x.pm || {}), installments: e.pm.installments },
    utilities: x.utilities && Array.isArray(x.utilities.items) ? x.utilities : null,
    dead: x.dead || null,
    lost: syncObj(x.lost) ? x.lost : null,
    visit: syncObj(x.visit) ? x.visit : null,
    compAfter: syncObj(x.compAfter) ? x.compAfter : null,
  };
}
// Deals saved before v26 have no stage — infer one from what they hold.
const inferStage = (d) => {
  if (d && d.stage) return d.stage;
  if (d && d.actualSale > 0) return "sold";
  if (d && d.acquired) return "rehab";
  return "analyzing";
};
// % of rehab work done, by budget, so it compares like-for-like with "% of budget spent". v153: a stage with no budget
// counts only when none has one: the contractor's stages carry the money, and a template's tasks beside them used to turn
// the whole list into a head count (7% for 20%). It's 100% only when every stage is done.
const milestonePct = (ms) => {
  if (!ms || !ms.length) return null;
  const w = (x) => (x.status === "done" ? 1 : x.status === "doing" ? 0.5 : 0);
  const top = ms.every((x) => x.status === "done") ? 100 : 99;
  const tot = ms.reduce((t, x) => t + Math.max(0, Number(x.budget) || 0), 0);
  if (tot > 0) return Math.min(top, Math.round((ms.reduce((t, x) => t + w(x) * Math.max(0, Number(x.budget) || 0), 0) / tot) * 100));
  return Math.min(top, Math.round((ms.reduce((t, x) => t + w(x), 0) / ms.length) * 100));
};

// ---------- defaults & pure deal inputs ----------
const DEFAULT_BUY_TXN = () => dTxn({ escrow: { on: true, val: 1200 }, transfer: { on: true, val: 0.45 } });
const DEFAULT_SELL_TXN = () =>
  dTxn({ escrow: { on: true, val: 1500 }, realtor: { on: true, val: 6 }, transfer: { on: true, val: 0.4 }, staging: { on: true, val: 1500 } });
const DEFAULTS = {
  loanOnPurchasePct: 0.8,
  loanOnRehabPct: 1.0,
  intRatePurchase: 0.18,
  intRateRehab: 0.16,
  points: 0,
  investorAuto: true,
  investorRate: 0.09,
  investorAmount: 0,
  taxAnnual: 0,
  insMonthly: 120,
  utilGas: 75,
  utilWater: 75,
  utilElec: 50,
  hoaMonthly: 0,
  miscHold: 0,
  rehabFunding: "internal",
  purchaseLender: "lender",
  drawCount: 4,
  drawMonths: 3,
  drawFee: 0,
  // v160: which source takes the rest of the money when it isn't the investor; Kappa's money when it was typed; its rate
  // when the lender pays the rehab (fundSplit)
  fundAuto: "",
  kappaAmount: null,
  kappaRate: 0.16,
  // project manager: a % of the rehab estimate or a fixed amount; paid out of pocket, no interest
  pm: { type: "pct", val: 0 },
};
// v142: a rehab line is a fixed amount, a count times a price, a price per square foot of the house ("sqft") or of its roof
// ("roof": the house over its levels), or a percent of the other lines ("pct", a contingency).
function repairLevels(mgmt) {
  const m = mgmt || {};
  const rs = (m.research && m.research.facts) || {};
  const v = num((m.compHome || {}).levels) || num(cmpLevels(rs.stories ? rs.stories.v : "")) || num(cmpLevels((m.found || {}).levels));
  return v >= 1 && v <= 4 ? v : 1;
}
// v166: "wall" is the outside walls, from the footprint: a rectangle's perimeter with a few corners, 9 ft a level, with the
// gables and without the windows and doors.
function repairArea(r, sqft, levels) {
  const s = num(sqft);
  const lv = num(levels) >= 1 ? num(levels) : 1;
  if (r.per === "roof") return s > 0 ? Math.round(s / lv) : 0;
  if (r.per === "wall") return s > 0 ? Math.round(36.8 * Math.sqrt(s / lv) * lv) : 0;
  return s > 0 ? s : 0;
}
// v166: on a line priced by area, a quantity under 1 is the part of the house it covers (0.3: floors in a third of it)
const repairShare = (r) => (num(r.qty) > 0 && num(r.qty) < 1 ? num(r.qty) : 1);
const repairUnit = (r) => (r.per === "pct" ? "% of the rest" : r.per === "roof" ? "per sq ft of roof" : r.per === "wall" ? "per sq ft of outside walls" : r.per === "sqft" ? "per sq ft" : r.lump ? "lump" : "each");
function repairPriced(repairs, sqft, levels) {
  const rs = repairs || [];
  const one = (r) => (!(num(r.qty) > 0) ? 0 : r.per === "sqft" || r.per === "roof" || r.per === "wall" ? Math.round(num(r.price) * repairArea(r, sqft, levels) * repairShare(r)) : r.lump ? num(r.price) : num(r.qty) * num(r.price));
  const base = rs.filter((r) => r.per !== "pct").reduce((t, r) => t + one(r), 0);
  const cost = (r) => (r.per === "pct" ? (num(r.qty) > 0 ? Math.round((base * num(r.price)) / 100) : 0) : one(r));
  return { total: rs.reduce((t, r) => t + cost(r), 0), cost, base };
}
// v166: a line's amount as material, labor and the general contractor. A price typed over the list's is split the same way.
// null for a line with no split (an allowance, or a deal saved before v166).
function repairSplit(r, amount) {
  const m = num(r.mat);
  const l = num(r.lab);
  if (!(m + l > 0) || !(num(amount) > 0)) return null;
  const all = (m + l) * (r.direct ? 1 : 1.15); // v167: direct: a trade hired without the general contractor
  const mat = Math.round((num(amount) * m) / all);
  const lab = Math.round((num(amount) * l) / all);
  return { mat, lab, gc: Math.round(num(amount)) - mat - lab };
}
// all the lines in use together, the contingency aside; rest: the lines with no split
function repairSplitAll(repairs, cost) {
  const t = { mat: 0, lab: 0, gc: 0, rest: 0 };
  for (const r of repairs || []) {
    if (r.per === "pct") continue;
    const s = repairSplit(r, cost(r));
    if (s) ["mat", "lab", "gc"].forEach((k) => (t[k] += s[k]));
    else t.rest += cost(r);
  }
  return t.mat + t.lab > 0 ? t : null;
}
const splitSays = (s) => `Material ${fmt(s.mat)} · labor ${fmt(s.lab)}${s.gc > 1 ? ` · general contractor ${fmt(s.gc)}` : ", hired directly"}`;
const repairTotalOf = (d) => {
  if (!d.useRepairBuilder) return d.manualRepair || 0;
  return repairPriced(d.repairs || DEFAULT_REPAIRS, d.sqft, repairLevels(d.mgmt)).total;
};
function inputsFromState(d) {
  const g = (k) => (d[k] !== undefined && d[k] !== null ? d[k] : DEFAULTS[k]);
  return {
    arv: d.arv || 0,
    purchase: d.purchase || 0,
    repair: repairTotalOf(d),
    holdMonths: d.holdMonths || 0,
    loanOnPurchasePct: g("loanOnPurchasePct"),
    loanOnRehabPct: g("loanOnRehabPct"),
    intRatePurchase: d.intRatePurchase !== undefined ? d.intRatePurchase : d.intRate !== undefined ? d.intRate : DEFAULTS.intRatePurchase,
    intRateRehab: d.intRateRehab !== undefined ? d.intRateRehab : d.intRate !== undefined ? d.intRate : DEFAULTS.intRateRehab,
    points: g("points"),
    investorAmount: g("investorAmount"),
    investorAuto: g("investorAuto"),
    investorRate: g("investorRate"),
    taxAnnual: g("taxAnnual"),
    insMonthly: g("insMonthly"),
    hoaMonthly: g("hoaMonthly"),
    utilGas: g("utilGas"),
    utilWater: g("utilWater"),
    utilElec: g("utilElec"),
    miscHold: g("miscHold"),
    buyTxn: d.buyTxn || DEFAULT_BUY_TXN(),
    sellTxn: d.sellTxn || DEFAULT_SELL_TXN(),
    sqft: d.sqft || 0,
    rehabFunding: g("rehabFunding"),
    purchaseLender: g("purchaseLender"),
    drawCount: g("drawCount"),
    drawMonths: g("drawMonths"),
    drawFee: g("drawFee"),
    fundAuto: g("fundAuto"),
    kappaAmount: g("kappaAmount"),
    kappaRate: g("kappaRate"),
    pm: d.pm && typeof d.pm === "object" ? d.pm : DEFAULTS.pm,
  };
}

// ---------- v160: who brings the money the deal needs to start (pure; calcDeal and the Financing panel share it) ----------
// What it takes to start: the price, the rehab, the buying costs and the lender's fees. Three sources bring it: the outside
// lender (a loan on the price, and on the rehab too when it pays it in draws), the investor, and Kappa, which lends its own
// money to the deal. Two of them have an amount and the third takes the rest, so the three always add up:
//   investorAuto                the investor takes the rest (as it always was)
//   fundAuto "lender", "kappa"  the lender's loan on the price does, or Kappa's money
// kappaAmount: Kappa's money, when it was typed. When it wasn't, it's the rehab (loanOnRehabPct of it), or nothing when the
// lender pays the rehab. A deal from before v160 whose investor amount was typed has nobody who takes the rest (old): what
// was missing came out of Kappa's pocket with no interest (cash), or there was too much (over). Its numbers stay as they were.
const FUND_KEYS = ["lender", "investor", "kappa"];
// The field of the one that takes the rest is worked out, not typed. It's in the file as it comes to, so an older version
// of the app has the same three amounts, and it doesn't count as a change
const fundWorked = (d, k) => (d.investorAuto ? k === "investorAmount" : (k === "loanOnPurchasePct" && d.fundAuto === "lender") || (k === "kappaAmount" && d.fundAuto === "kappa"));
const FUND_FIELDS = ["investorAmount", "loanOnPurchasePct", "kappaAmount"];
const fundTyped = (d) => Object.fromEntries(FUND_FIELDS.map((k) => [k, fundWorked(d, k) ? null : d[k]]));
// two versions of a deal about to be merged (or a step about to be undone): where one side typed an amount and on the
// other it was only worked out, all along, the typed one is the change
function fundCalm(base, mine, theirs) {
  let m = mine,
    t = theirs;
  FUND_FIELDS.forEach((k) => {
    if (!base || !m || !t || !fundWorked(base, k)) return;
    if (fundWorked(m, k) && !fundWorked(t, k)) m = { ...m, [k]: base[k] };
    else if (fundWorked(t, k) && !fundWorked(m, k)) t = { ...t, [k]: base[k] };
  });
  return [m, t];
}
function fundSplit(i, need) {
  const repair = i.repair || 0;
  const isDraws = i.rehabFunding === "draws";
  const typed = i.kappaAmount !== null && i.kappaAmount !== undefined;
  const auto = i.investorAuto ? "investor" : i.fundAuto === "lender" || i.fundAuto === "kappa" ? i.fundAuto : "";
  const onPrice = (i.purchase || 0) * i.loanOnPurchasePct,
    onRehab = repair * i.loanOnRehabPct;
  const kappaLends = i.purchaseLender === "kappa"; // the loan on the price is Kappa's (deals from before v160)
  const loans = onPrice + onRehab;
  if (!typed && (!auto || (auto === "investor" && loans <= need + 0.005))) {
    const investor = auto ? Math.max(0, need - loans) : i.investorAmount || 0;
    const cash = Math.max(0, need - loans - investor);
    return {
      need, auto: auto || "kappa", old: !auto, onPrice, onRehab, draws: isDraws ? onRehab : 0, more: 0, cash, over: Math.max(0, loans + investor - need), alone: false,
      lender: (kappaLends ? 0 : onPrice) + (isDraws ? onRehab : 0), investor, kappa: (kappaLends ? onPrice : 0) + (isDraws ? 0 : onRehab) + cash,
    };
  }
  const draws = isDraws ? Math.min(need, onRehab) : 0;
  const v = { lender: kappaLends ? 0 : onPrice, investor: num(i.investorAmount), kappa: typed ? Math.max(0, num(i.kappaAmount)) : (isDraws ? 0 : onRehab) + (kappaLends ? onPrice : 0) };
  const a = auto || "kappa";
  v[a] = 0;
  let left = need - draws - v.lender - v.investor - v.kappa;
  if (left >= 0) v[a] = left;
  // more than the deal needs (a loan over the price, or the price or the rehab came down since): Kappa's money is cut
  // first, then the loan
  else
    ["kappa", "lender", "investor"].forEach((k) => {
      const cut = Math.min(v[k], Math.max(0, -left));
      v[k] -= cut;
      left += cut;
    });
  const inRehab = isDraws ? 0 : Math.min(v.kappa, repair);
  const more = v.kappa - inRehab; // Kappa's money beyond the rehab: part of the purchase
  // alone: no outside lender, and Kappa pays part of the purchase too, so the deal's lender is Kappa
  return { need, auto: a, old: false, onPrice: v.lender, onRehab: isDraws ? draws : inRehab, draws, more, cash: 0, over: 0, alone: v.lender + draws < 0.5 && more > 0.5, lender: v.lender + draws, investor: v.investor, kappa: v.kappa };
}
// the fields that set a source to an amount
function fundPut(i, F, k, v) {
  if (k === "investor") return { investorAmount: v };
  if (k === "lender") return num(i.purchase) > 0 ? { loanOnPurchasePct: Math.max(0, v - F.draws) / i.purchase } : {};
  // Kappa's money set to the whole rehab follows it from here on
  return i.rehabFunding !== "draws" && Math.abs(v - num(i.repair)) < 1 ? { kappaAmount: null, loanOnRehabPct: 1 } : { kappaAmount: v };
}
// The deal's fields when a source is told to take the rest (F: the split as it is). Nobody's money moves by that: the two
// others keep what they bring now.
function fundRole(i, to, F) {
  const out = { investorAuto: to === "investor", fundAuto: to === "investor" ? "" : to };
  const typed = i.kappaAmount !== null && i.kappaAmount !== undefined,
    kappaLends = i.purchaseLender === "kappa";
  // what each one's own fields say, when it isn't the one that takes the rest
  const own = {
    lender: kappaLends ? null : num(i.purchase) * num(i.loanOnPurchasePct) + F.draws,
    investor: i.investorAuto ? null : num(i.investorAmount),
    kappa: kappaLends ? null : typed ? num(i.kappaAmount) : i.rehabFunding === "draws" ? 0 : num(i.repair) * num(i.loanOnRehabPct),
  };
  FUND_KEYS.forEach((k) => {
    if (k !== to && (own[k] == null || Math.abs(own[k] - F[k]) > 1)) Object.assign(out, fundPut(i, F, k, k === "lender" ? F[k] : Math.round(F[k])));
  });
  return kappaLends ? { ...out, purchaseLender: "lender" } : out;
}
// The deal's fields when a source is set to an amount: the one that takes the rest moves with it. When it's that one that
// was set, the role passes on: from the investor to the lender, from the others to the investor. The third stays, unless
// the two would be more than the deal needs. The draws the lender pays for the rehab always stay its own.
function fundMove(i, k, amount) {
  const F = calcDeal(i).fund;
  if (!(F.need > 0)) return {};
  const own = k === "lender" ? 0 : F.draws;
  const v = Math.max(F.draws - own, Math.min(F.need - own, Math.round(num(amount))));
  const auto = F.auto !== k ? F.auto : k === "investor" ? "lender" : "investor";
  const third = FUND_KEYS.find((x) => x !== k && x !== auto);
  const room = F.need - v - (third === "lender" ? 0 : own);
  return { ...fundRole(i, auto, F), ...fundPut(i, F, k, v), ...(F[third] > room + 0.5 ? fundPut(i, F, third, Math.floor(room)) : {}) };
}
// the usual split: the lender 80% of the price, Kappa the rehab, the investor the rest
const fundUsual = (i) => ({ purchaseLender: "lender", loanOnPurchasePct: DEFAULTS.loanOnPurchasePct, loanOnRehabPct: 1, kappaAmount: null, investorAuto: true, fundAuto: "" });
const fundIsUsual = (i) => !!i.investorAuto && i.kappaAmount == null && i.purchaseLender !== "kappa" && Math.abs(i.loanOnPurchasePct - DEFAULTS.loanOnPurchasePct) < 1e-9 && Math.abs(i.loanOnRehabPct - 1) < 1e-9;
// The lender pays the rehab too, in draws, at its own rate; or Kappa does again. Kappa keeps its part of the purchase, and
// its rate
function fundDraws(i, on) {
  const F = calcDeal(i).fund;
  const part = Math.round(on ? F.more : F.kappa);
  return on
    ? { rehabFunding: "draws", kappaRate: i.intRateRehab, intRateRehab: i.intRatePurchase, loanOnRehabPct: i.loanOnRehabPct > 0 ? i.loanOnRehabPct : 1, kappaAmount: part > 0 ? part : null }
    : { rehabFunding: "internal", intRateRehab: i.kappaRate, kappaRate: DEFAULTS.kappaRate, loanOnRehabPct: 1, kappaAmount: part > 0 ? part + Math.round(num(i.repair)) : null };
}
const fundKappaRate = (i) => (i.rehabFunding === "draws" ? i.kappaRate : i.intRateRehab);

// ---------- grading (pure; App and summaries share it) ----------
// The deal's forecast scenario (Forecast tab) once scenarios are saved, while the deal is between contract and
// sale: its rehab total and project-management fee are the budget from then on.
function forecastScenario(mg, st) {
  if (!mg || !Array.isArray(mg.scenarios) || !mg.scenarios.length || !["contract", "rehab", "market"].includes(st)) return null;
  return mg.scenarios.find((x) => x.main) || mg.scenarios[0];
}
function gradeDeal({ repair, holdMonths, netProfit, purchase, arv }) {
  const r = repair || 0,
    h = holdMonths || 0,
    p = netProfit;
  let rehabLvl;
  if (r < 20000) rehabLvl = 1;
  else if (r <= 50000) rehabLvl = 2;
  else if (r <= 100000) rehabLvl = 3;
  else if (r <= 175000) rehabLvl = 4;
  else rehabLvl = 5;
  let holdLvl;
  if (h <= 3) holdLvl = 1;
  else if (h <= 4) holdLvl = 2;
  else if (h <= 6) holdLvl = 3;
  else if (h <= 9) holdLvl = 4;
  else holdLvl = 5;
  const riskLevel = Math.max(rehabLvl, holdLvl);
  const TARGETS = [20000, 30000, 40000, 55000, 75000];
  const target = TARGETS[riskLevel - 1];
  const ratio = p / target;
  const LADDER = ["Reject", "C-", "C", "C+", "B-", "B", "B+", "A-", "A", "A+"];
  // the share of the target each step starts at
  const STEPS = [0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.25, 1.4, 1.6];
  const stepOf = (x) => STEPS.filter((s) => x >= s).length;
  let idx = stepOf(ratio);
  const initialGrade = LADDER[idx];
  const adj = [];
  if (h <= 2) {
    idx += 1;
    adj.push({ label: "Speed bonus (≤2 mo)", delta: 1 });
  } else if (h > 6 && h <= 9) {
    idx -= 1;
    adj.push({ label: "Long hold (7–9 mo)", delta: -1 });
  } else if (h > 9) {
    idx -= 2;
    adj.push({ label: "Very long hold (>9 mo)", delta: -2 });
  }
  if (purchase > 300000 && r < purchase * 0.1 && h <= 3) {
    idx += 1;
    adj.push({ label: "Capital efficiency", delta: 1 });
  }
  if (r > 150000 && h > 6 && p < 60000) {
    idx += -1;
    adj.push({ label: "Heavy construction risk", delta: -1 });
  }
  idx = Math.max(0, Math.min(9, idx));
  // v151: the profit that takes this deal out of Reject. A long hold or heavy construction takes grades off, so it can
  // need more than 60% of the target (the walk-away price and "more needed to clear Reject" used 60% for every deal)
  const heavy = r > 150000 && h > 6;
  const holdOff = h > 9 ? 2 : h > 6 ? 1 : 0;
  const clear = [...STEPS.map((s) => s * target), ...(heavy ? [60000] : [])]
    .sort((a, b) => a - b)
    .find((x) => stepOf(x / target + 1e-9) - holdOff - (heavy && x < 60000 ? 1 : 0) >= 1);
  const finalLetter = LADDER[idx];
  const grade = idx === 0 ? "REJECT" : finalLetter;
  const gradeColor = idx === 0 ? T.red : idx >= 7 ? T.green : idx >= 4 ? T.lime : T.amber;
  const RISK_COLORS = [T.green, T.lime, T.amber, T.violet, T.red];
  const tierColor = RISK_COLORS[riskLevel - 1];
  const tier = `Risk ${riskLevel}`;
  const pctTxt = `${Math.round(ratio * 100)}%`;
  let verdict = `Profit is ${pctTxt} of the Risk ${riskLevel} target (${fmt(target)}) → ${initialGrade}.`;
  if (adj.length) verdict += ` ${adj.map((a) => `${a.label} ${a.delta > 0 ? "+" : ""}${a.delta}`).join(", ")} → ${finalLetter}.`;
  if (idx === 0) verdict += ` ${fmt(Math.max(0, clear - p))} more profit needed to clear Reject.`;
  // A hold time of 0 would zero out interest and holding and add a speed bonus, so it can't be graded.
  const incomplete = !(arv > 0 && purchase > 0 && h > 0);
  return {
    tier,
    tierColor,
    grade: incomplete ? "—" : grade,
    gradeColor: incomplete ? T.txtMute : gradeColor,
    verdict: incomplete ? "Enter ARV, purchase price and hold time to grade this deal." : verdict,
    incomplete,
    threshold: target,
    clear,
    riskLevel,
    ratio,
    initialGrade,
    finalLetter,
    adj,
    rehabLvl,
    holdLvl,
  };
}

// ---------- original-underwriting snapshot ----------
function makeUwSnapshot(inputs, by, date) {
  const m = calcDeal(inputs);
  const g = gradeDeal({ repair: m.repair, holdMonths: inputs.holdMonths, netProfit: m.netProfit, purchase: inputs.purchase, arv: inputs.arv });
  const keep = {};
  [
    "purchase",
    "repair",
    "loanAmount",
    "interest",
    "drawFees",
    "investorAmount",
    "investorInterest",
    "totalFinancing",
    "totalMonthlyHold",
    "totalHolding",
    "pmFee",
    "totalBuying",
    "totalSelling",
    "totalCosts",
    "netProfit",
    "cashIn",
    "roi",
    "monthlyInterest",
  ].forEach((k) => (keep[k] = Number.isFinite(m[k]) ? Math.round(m[k] * 100) / 100 : null));
  return {
    date,
    frozenAt: new Date().toISOString(),
    by: by || "",
    inputs: { arv: inputs.arv, purchase: inputs.purchase, repair: m.repair, holdMonths: inputs.holdMonths },
    m: keep,
    grade: g.grade,
    riskLevel: g.riskLevel,
    threshold: g.threshold,
  };
}

// ---------- actuals helpers ----------
// the ledger lines "Mark as sold" adds by itself (v151: kappa_loan_interest, when Kappa is the lender)
const SALE_TAGS = ["investor_return", "rehab_loan_interest", "purchase_loan_interest", "kappa_loan_interest"];
const ACTUAL_CATS = ["Acquisition", "Rehab / Construction", "Financing", "Holding", "Services", "Selling", "Other"];
const sumActuals = (acts, cat) => (acts || []).filter((a) => !cat || a.cat === cat).reduce((s, a) => s + (parseFloat(a.amount) || 0), 0);

// v153: what people added to the lines a new reading replaces goes on with the lines that take their place: receipts, who
// was paid, the budget line, the invoice number, "not paid yet". (Reading a statement again used to drop them: the files
// stayed in Drive, tied to nothing.) Each old line goes to the new one with its tag and description, else its tag,
// category and amount, else its tag and category, else its tag, else the first.
function ledgerCarry(olds, news) {
  if (!news.length || !olds.length) return news;
  const out = news.map((n) => ({ ...n }));
  const to = new Map(out.map((n) => [n, []]));
  const c = (a) => Math.round((parseFloat(a.amount) || 0) * 100);
  olds.forEach((o) => {
    const t = out.filter((n) => n.tag === o.tag);
    const k = t.filter((n) => n.cat === o.cat);
    const hit = k.find((n) => ctNorm(n.label) === ctNorm(o.label)) || k.find((n) => c(n) === c(o)) || k[0] || t[0] || out[0];
    to.get(hit).push(o);
  });
  const key = (f) => f.driveFileId || f.url || f.name;
  out.forEach((n) => {
    const from = to.get(n);
    if (!from.length) return;
    from.forEach((o) => {
      const have = new Set((n.files || []).map(key));
      n.files = [...(n.files || []), ...(o.files || []).filter((f) => f && !have.has(key(f)))];
      ["payee", "bl", "inv", "emdOk"].forEach((x) => o[x] && !n[x] && (n[x] = o[x]));
    });
    if (from.every((o) => o.unpaid)) n.unpaid = true;
  });
  return out;
}

// ---------- deal summary (powers the Portfolio and Drive appProperties) ----------
// v151: the profit and the plan the dashboards show for a deal. Sold: what it made. Active: its forecast, the Forecast
// tab's main scenario, with the plan it was bought on beside it (it was the Flip analysis, a second number). Before that:
// the analysis, and nothing until it's filled in.
const dealProfit = (s) => (!s ? null : s.ap != null ? s.ap : ACTIVE_STAGES.includes(s.st) ? (s.fnp != null ? s.fnp : null) : s.gr === "—" || s.np == null ? null : s.np);
// an active deal whose summary is from before v151: its forecast is being read from the file
const dealWaiting = (s) => !!s && ACTIVE_STAGES.includes(s.st) && s.ap == null && !(s.fs >= 3);
const dealPlan = (s) => (!s ? null : s.bnp != null ? s.bnp : s.gr === "—" || s.np == null ? null : s.np);
const dealGrade = (s) => (s && isGraded(s.st, s.dfs) ? s.gr || "" : "");
// v151: the dates in what a wholesaler wrote about visits ("12/29", "12.16.2026 at 3:30pm", "Dec 28 and 1/3"), up to
// three; none in "Lockbox" or "TBD". A date with no year is the one nearest to the email.
function foundDates(text, sent) {
  const base = parseISO(String(sent || "").slice(0, 10)) ? String(sent).slice(0, 10) : todayISO();
  const out = [];
  const put = (y, mo, da) => {
    if (!(mo >= 1 && mo <= 12 && da >= 1 && da <= 31)) return " ";
    const yr = y ? (y < 100 ? 2000 + y : y) : Number(base.slice(0, 4));
    const at = (n) => `${n}-${pad2(mo)}-${pad2(da)}`;
    const iso = !y && daysBetween(base, at(yr)) < -60 ? at(yr + 1) : at(yr);
    if (isoOf(parseISO(iso)) === iso && !out.includes(iso)) out.push(iso);
    return " ";
  };
  const MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  String(text || "")
    .replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (_, y, a, b) => put(+y, +a, +b))
    .replace(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b/g, (_, a, b, y) => put(+y, +a, +b))
    .replace(/\b(\d{1,2})\/(\d{1,2})\b/g, (_, a, b) => put(0, +a, +b))
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(\d{4}))?/gi, (_, mn, b, y) => put(y ? +y : 0, MON.indexOf(mn.toLowerCase()) + 1, +b));
  return out.sort().slice(0, 3);
}
// v162: and its hour ("12.16.2026 at 3:30pm", "1230 to 1:30 PM": the start), as "15:30"; "" when there isn't one
function foundTime(text) {
  const m = /\b(\d{1,2})(?::?(\d{2}))?\s*(am|pm)?\s*(?:(?:-|–|to|until)\s*(\d{1,2})(?::?\d{2})?\s*(am|pm))?\b/gi;
  let x;
  while ((x = m.exec(String(text || "")))) {
    const half = (x[3] || x[5] || "").toLowerCase();
    let h = Number(x[1]);
    if (!half || h < 1 || h > 12) continue;
    // "11-1pm" starts in the morning
    const pm = x[3] ? half === "pm" : half === "pm" && !(h < 12 && h > Number(x[4]) % 12);
    h = (h % 12) + (pm ? 12 : 0);
    return `${pad2(h)}:${x[2] || "00"}`;
  }
  return "";
}
// what it says about getting in ("Vacant on Lockbox", "Access with 24 hours notice"), and nothing from a bare date
const foundAccess = (text) => (/lock\s*box|notice|appointment|\bkeys?\b|\bcode\b|\bcall\b|\btext\b|tenant|occupied/i.test(String(text || "")) ? String(text).trim() : "");
// ---------- v162: the walkthrough ----------
// mgmt.visit: { date, time ("12:30", by the clock at the house), going: [names], access, note (what was seen) }
const fmtClock = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ""));
  return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) < 12 ? "AM" : "PM"}` : "";
};
const visitWhen = (v, full) => (v && parseISO(v.date) ? `${(full ? fmtDate : fmtDateShort)(v.date)}${v.time ? `, ${fmtClock(v.time)}` : ""}` : "");
// who goes, by first name: "Dana, Rico"
const visitGoing = (l) => (Array.isArray(l) ? l : []).map((n) => String(n || "").trim().split(/\s+/)[0]).filter(Boolean).join(", ");
// The clock at the house. Ohio, and Indiana but for its corners by Chicago and Evansville, keep New York's time; where it
// isn't certain there's none, and the hour is just what was typed.
const houseZone = (address) => {
  const m = /,?\s(OH|IN)\b,?\s*(\d{5})?(?:-\d{4})?\s*(?:,?\s*(?:USA?|United States))?\s*$/i.exec(String(address || "").trim());
  if (!m) return "";
  if (m[1].toUpperCase() === "OH") return "America/New_York";
  const z = String(m[2] || "").slice(0, 3);
  if (["463", "464", "476", "477"].includes(z)) return "America/Chicago";
  return !z || z === "475" || z === "479" ? "" : "America/New_York";
};
// the moment it's that hour of that day there (ms); null when the zone isn't known or the browser doesn't have it
function zoneMs(date, time, zone) {
  const d = parseISO(date),
    m = /^(\d{1,2}):(\d{2})/.exec(String(time || ""));
  if (!d || !m || !zone) return null;
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    const wall = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), Number(m[1]), Number(m[2]));
    const off = (ms) => {
      const p = {};
      f.formatToParts(new Date(ms)).forEach((x) => (p[x.type] = Number(x.value)));
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms;
    };
    const near = wall - off(wall);
    return wall - off(near);
  } catch (e) {
    return null;
  }
}
// the same moment on this computer's clock, when it isn't the house's: "7:30 PM", with the day when that differs too
const visitHere = (v, address) => {
  const at = v ? zoneMs(v.date, v.time, houseZone(address)) : null;
  if (at == null) return "";
  const d = new Date(at);
  const t = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return isoOf(d) === String(v.date).slice(0, 10) && t === v.time ? "" : `${isoOf(d) === String(v.date).slice(0, 10) ? "" : `${fmtDateShort(isoOf(d))}, `}${fmtClock(t)}`;
};
// Where it stands: { set, date, time, days, past }. It's over an hour after it began, by the house's own clock (Israel is
// seven hours ahead of it); with no hour, the day after. today: another day than this one, for a test.
function visitState(v, zone, today) {
  const date = v && parseISO(v.date) ? String(v.date).slice(0, 10) : "";
  if (!date) return { set: false, past: false, days: null, date: "", time: "" };
  const t = today || todayISO();
  const at = zoneMs(date, v.time, zone);
  const now = t === todayISO() ? Date.now() : parseISO(t).getTime() + 12 * 3600000;
  const gap = daysBetween(t, date);
  const past = at != null ? now > at + 3600000 : gap < 0;
  return { set: true, date, time: v.time || "", past, days: past ? Math.min(0, gap) : Math.max(0, gap) };
}
const visitOf = (s, today) => visitState({ date: s && s.vd, time: s && s.vt }, s && s.vz, today);
// an offer of ours the seller has: the decision was made
const offerOut = (amount, status) => num(amount) > 0 && !/^(rejected|withdrawn)$/i.test(String(status || ""));
// the next of a deal's visit dates (fsh), today included
const nextShowing = (s, today) => String((s && s.fsh) || "").split(",").find((d) => d && d >= today) || "";
function summarizeDeal(d) {
  const inp = inputsFromState(d);
  const m = calcDeal(inp);
  const g = gradeDeal({ repair: m.repair, holdMonths: inp.holdMonths, netProfit: m.netProfit, purchase: inp.purchase, arv: inp.arv });
  const mg = mergeMgmt(d.mgmt);
  const acts = d.actuals || [];
  const spent = sumActuals(acts);
  const base = d.uwBaseline || null;
  const st = inferStage(d);
  const day = todayISO();
  const active = ["contract", "rehab", "market"].includes(st);
  const fsc = forecastScenario(mg, st);
  // v151: the forecast's profit. It moves a little every day (interest and holding until the sale), so fd is
  // the day it was worked out: on another day the dashboards read the file again
  const fcast = (() => {
    if (!active) return null;
    const { f } = fcMain(fcCtxOf({ stage: st, inputs: inp, m, mgmt: mg, actuals: acts, uwBaseline: base, today: day }));
    return f.price > 0 ? f : null;
  })();
  // v151: tasks past their date (the project manager's payments have an alert of their own), and when the rehab schedule ends
  const late = active ? dealTasks(d, day).open.filter((t) => !t.pm && t.due && t.due < day && (!t.from || t.from <= day)).map((t) => daysBetween(t.due, day)) : [];
  const schedEnd = st === "rehab" && !mg.rehab.endDate && gtIsSet(mg.rehab) && (mg.rehab.milestones || []).length ? schedOf(mg, day).end : "";
  const found = isEarly(st) ? mg.found || null : null;
  const visit = isEarly(st) || st === "dead" ? mg.visit || {} : {};
  const lastLog = mg.log.reduce((mx, l) => (l.ts && l.ts > mx ? l.ts : mx), "");
  const lu = [d.savedAt || "", lastLog].sort().pop() || "";
  const lastOffer = mg.offers.length ? mg.offers[mg.offers.length - 1] : null;
  // v71: where an active deal's money came from, as of today: investor money in (dated) and the outside
  // lender's principal received (at closing plus releases); Kappa (its own cash or internal loan) is the rest
  const fund = (() => {
    if (!active) return null;
    const fin = mg.financing || {};
    const L = finLenderOf(fin, inp, m, mg);
    const fp = finPosition(L, finInvestorsOf(fin, inp, m, mg), mg.draws || [], todayISO(), finSpend(acts));
    const cl = fp.kappa ? undefined : R0(fp.principal) || undefined;
    // v149: the outside lender's name, so the dashboard can say whose loan it is ("" when none was entered)
    const cln = cl ? String((L && L.name) || "").trim().slice(0, 40) || undefined : undefined;
    // v151: when the loan entered on the Financing card is due, while there's something to pay back
    const lm = L.real && L.maturity && fp.started && fp.principal > 0 ? L.maturity : undefined;
    return { ci: R0(fp.invIn) || undefined, cl, cln, lm };
  })();
  const s = {
    v: 2,
    st,
    gr: g.grade,
    // v132: a deal still being analyzed with no price, ARV or hold time has no projected profit yet (it has no grade
    // either); v151: nor does a dead one
    np: g.incomplete && (isEarly(st) || st === "dead") ? undefined : R0(m.netProfit),
    fnp: fcast ? R0(fcast.profit) : undefined,
    fd: active ? day : undefined,
    bnp: base && base.m ? R0(base.m.netProfit) : undefined,
    arv: R0(inp.arv),
    pp: R0(inp.purchase),
    rp: R0(m.repair),
    hm: inp.holdMonths,
    src: mg.source || undefined,
    oa: lastOffer ? R0(num(lastOffer.amount)) : undefined,
    os: lastOffer ? lastOffer.status : undefined,
    cd: mg.contract.date || undefined,
    cp: R0(num(mg.contract.price)) || undefined,
    ecd: mg.contract.expectedClosing || undefined,
    ied: mg.contract.inspectionEnd || undefined,
    emd: R0(num(mg.contract.emd)) || undefined,
    acd: mg.closing.date || undefined,
    rs: mg.rehab.startDate || undefined,
    rte: mg.rehab.targetEnd || undefined,
    red: mg.rehab.endDate || undefined,
    mp: milestonePct(mg.rehab.milestones),
    // open utility set-up tasks while under contract (for the "closing soon" warning)
    uo: (() => {
      const n = ((mg.checklists && mg.checklists.contract) || []).filter((i) => i.ut && /:buy$/.test(i.ut) && !i.done).length;
      return n || undefined;
    })(),
    nm: (() => {
      const ms = mg.rehab.milestones || [];
      const x = ms.find((y) => y.status === "doing") || ms.find((y) => y.status !== "done");
      return inferStage(d) === "rehab" && x ? String(x.label || "").slice(0, 40) : undefined;
    })(),
    pmd: (() => {
      const fee = pmFeeFor(mg, inferStage(d), m);
      if (!(fee > 0)) return undefined;
      return R0(pmPlan(mg, acts, fee).dueTotal) || undefined;
    })(),
    // paperwork on file: P purchase HUD-1, S scope of work, L sale HUD-1 ("-" none); powers the Docs column
    dk: (() => {
      const an = mg.analyses || [];
      const side = (a) => (a.review && a.review.side) || a.side;
      const kinds = (mg.docs || []).map((d) => String(d.kind || ""));
      const buy = an.some((a) => a.kind === "closing" && side(a) === "buy" && a.appliedAt) || kinds.some((k) => /purchase closing/i.test(k));
      const sow = an.some((a) => a.kind === "sow" && a.appliedAt) || kinds.some((k) => /scope of work/i.test(k));
      const sale = an.some((a) => a.kind === "closing" && side(a) === "sell" && a.appliedAt) || kinds.some((k) => /sale closing/i.test(k));
      return (buy ? "P" : "") + (sow ? "S" : "") + (sale ? "L" : "") || "-";
    })(),
    // rehab budget: the forecast's total rehab once saved, else the plan's; fr marks summaries made this way
    rb: R0(fsc ? num(fsc.rehab) : base ? base.m.repair : m.repair),
    rbf: fsc ? 1 : undefined,
    rbo: fsc && Math.abs(num(fsc.rehab) - num(base ? base.m.repair : m.repair)) >= 1 ? R0(num(base ? base.m.repair : m.repair)) : undefined,
    fr: 1,
    // fs 2 (v149): the summary also names the outside lender (cln). 3 (v151): it has the forecast, the loan's due date,
    // late tasks and the schedule's end; a deal from an email, its offer deadline and visits; a sold one, what's missing.
    // 4 (v153): the schedule's end follows what happened, and the forecast's sale with it
    fs: st !== "dead" ? 4 : undefined,
    ci: fund ? fund.ci : undefined,
    cl: fund ? fund.cl : undefined,
    cln: fund ? fund.cln : undefined,
    lm: fund ? fund.lm : undefined,
    tl: late.length || undefined,
    tx: late.length ? Math.max(...late) : undefined,
    se: schedEnd || undefined,
    // v153: work marked done that the newest video shows still going on (worth a look before anyone is paid for it)
    vp: (() => {
      const b = st === "rehab" ? vcBeforePaying(mg) : null;
      return b ? b.labels[0].slice(0, 44) + (b.n > 1 ? ` and ${b.n - 1} more` : "") : undefined;
    })(),
    fdu: found && parseISO(found.due) ? String(found.due).slice(0, 10) : undefined,
    fsh: found && st === "analyzing" ? foundDates(found.showing, found.sent || found.at).join(",") || undefined : undefined,
    // v162: the walkthrough: its day, its hour there, whose clock that is and who goes; a dead deal, the day it had one.
    // fv: a version that knows of it made this summary
    fv: st === "walk" ? 1 : undefined,
    vd: (st === "walk" || st === "dead") && parseISO(visit.date) ? String(visit.date).slice(0, 10) : undefined,
    vt: st === "walk" ? visit.time || undefined : undefined,
    vz: st === "walk" && visit.time ? houseZone(d.address) || undefined : undefined,
    vw: st === "walk" ? visitGoing(visit.going).slice(0, 44) || undefined : undefined,
    va: st === "walk" && String(visit.access || "").trim() ? 1 : undefined, // how they get in is written down
    // v151: how many things a sold deal's profit is still missing (saleMissing)
    nf: st === "sold" ? saleMissing({ mgmt: mg, actuals: acts, m, inputs: inp }).length || undefined : undefined,
    rsp: R0(sumActuals(acts, "Rehab / Construction")),
    ld: mg.listing.date || undefined,
    lp: R0(num(mg.listing.price)) || undefined,
    olp: mg.listing.prices.length ? R0(num(mg.listing.prices[0].price)) : undefined,
    ...(st !== "market" || buyerNow(mg) ? { bcd: mg.buyer.date || undefined, bec: mg.buyer.expectedClosing || undefined, bp: R0(num(mg.buyer.price)) || undefined } : {}),
    sd: mg.sale.date || undefined,
    sp: d.actualSale > 0 ? R0(d.actualSale) : undefined,
    ap: d.actualSale > 0 ? R0(d.actualSale - spent) : undefined,
    spent: R0(spent) || undefined,
    lu: lu ? lu.slice(0, 10) : undefined,
    lt: lu || undefined,
    dr: mg.dead ? mg.dead.reason : undefined,
    dd: mg.dead ? mg.dead.date : undefined,
    dfs: mg.dead ? mg.dead.fromStage : undefined,
    // v169: the seller took somebody else's offer: 1, what it was, and our best
    ...(() => {
      const L = isEarly(st) || st === "dead" ? lostNow(mg, st === "dead") : null;
      return L ? { lt1: 1, lpr: R0(L.price) || undefined, lbo: R0(L.best) || undefined } : {};
    })(),
  };
  Object.keys(s).forEach((k) => (s[k] === undefined || s[k] === null || s[k] === "") && delete s[k]);
  return s;
}
// Drive appProperties: max 30 per app, 124 bytes per key+value. The summary JSON is
// ASCII-escaped and split into chunks so it always fits.
const SUM_CHUNK = 118;
const SUM_MAX_CHUNKS = 24;
function summaryToProps(sum, forCreate) {
  const json = JSON.stringify(sum).replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  const n = Math.ceil(json.length / SUM_CHUNK);
  if (n > SUM_MAX_CHUNKS) return null;
  const props = { sv: "2", sn: String(n) };
  for (let i = 0; i < n; i++) props["s" + i] = json.slice(i * SUM_CHUNK, (i + 1) * SUM_CHUNK);
  if (!forCreate) for (let j = n; j < SUM_MAX_CHUNKS; j++) props["s" + j] = null;
  return props;
}
// v145: a summary older than the file. lt is the moment of the summary's last update (the app's save or the latest log
// line); the app writes the file seconds after, so Drive's time more than 5 minutes later means another app changed it.
// Summaries saved before v145 have only the day (lu): then a later day.
const summaryBehind = (sm, modifiedTime) => {
  if (!sm || !modifiedTime) return false;
  if (sm.lt) return Date.parse(modifiedTime) - Date.parse(sm.lt) > 5 * 60000;
  return !!sm.lu && String(modifiedTime).slice(0, 10) > sm.lu;
};
function propsToSummary(ap) {
  if (!ap || ap.sv !== "2") return null;
  const n = parseInt(ap.sn, 10);
  if (!(n > 0)) return null;
  let json = "";
  for (let i = 0; i < n; i++) {
    if (typeof ap["s" + i] !== "string") return null;
    json += ap["s" + i];
  }
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// ---------- paperwork each stage should have on file ----------
const DOC_NEEDS = { rehab: ["P", "S"], market: ["P", "S"], sold: ["P", "S", "L"] };
const DOC_NAMES = { P: "Purchase HUD", S: "SOW", L: "Sale HUD" };
function docsStatus(s) {
  const need = s && DOC_NEEDS[s.st];
  if (!need) return null;
  if (s.dk === undefined) return { unknown: true };
  const have = need.filter((k) => s.dk.includes(k));
  return { need: need.length, have: have.length, missing: need.filter((k) => !s.dk.includes(k)).map((k) => DOC_NAMES[k]) };
}

// ---------- needs-attention rules ----------
function attentionFor(s, today) {
  const out = [];
  if (!s) return out;
  const t = today || todayISO();
  const st = s.st;
  if (st === "contract") {
    const dc = daysBetween(t, s.ecd);
    if (dc != null && dc < 0) out.push({ lvl: "red", text: `Closing date passed ${-dc} day${dc === -1 ? "" : "s"} ago` });
    else if (dc != null && dc <= 7) out.push({ lvl: "amber", text: `Closing ${relDays(dc)}` });
    const di = daysBetween(t, s.ied);
    if (di != null && di >= 0 && di <= 3) out.push({ lvl: "amber", text: `Inspection period ends ${relDays(di)}` });
    if (s.uo && dc != null && dc <= 7) out.push({ lvl: "amber", text: `${s.uo} utility task${s.uo === 1 ? "" : "s"} still open before closing` });
  }
  // v151: a deal from an email: the last day for offers, and a visit, from two days before
  if (isEarly(st)) {
    const df = daysBetween(t, s.fdu);
    if (df != null && df >= 0 && df <= 2 && !s.oa) out.push({ lvl: "amber", text: `Offers due ${relDays(df)}` });
  }
  if (st === "analyzing") {
    const dv = daysBetween(t, nextShowing(s, t));
    if (dv != null && dv <= 2) out.push({ lvl: "amber", text: `Showing ${relDays(dv)}` });
  }
  // v162: the walkthrough, from two days before, with what's still missing for it; and after it, until there's a decision
  if (st === "walk") {
    const v = visitOf(s, today);
    if (!v.set) {
      if (s.os !== "Accepted") out.push({ lvl: "amber", text: "The walkthrough has no date" });
    } else if (v.past) {
      if (!offerOut(s.oa, s.os) && !s.lt1) out.push({ lvl: "amber", text: `The walkthrough was ${relDays(v.days)}: waiting for a decision` });
    } else if (v.days <= 2) {
      const miss = [v.time ? "" : "the time", s.vw ? "" : "who's going", s.va ? "" : "how to get in"].filter(Boolean);
      out.push({ lvl: "amber", text: `Walkthrough ${relDays(v.days)}${v.time ? `, ${fmtClock(v.time)}` : ""}${miss.length ? `. Missing: ${miss.join(", ")}` : ""}` });
    }
  }
  // v151: the lender's loan: past its date, or in its last 30 days
  if (ACTIVE_STAGES.includes(st) && s.lm) {
    const dm = daysBetween(t, s.lm);
    if (dm != null && dm < 0) out.push({ lvl: "red", text: `Loan past due: it matured ${-dm} day${dm === -1 ? "" : "s"} ago, on ${fmtDate(s.lm)}` });
    else if (dm != null && dm <= 30) out.push({ lvl: "amber", text: `Loan matures ${relDays(dm)}` });
  }
  if (st === "rehab" && !s.rs && s.acd) {
    const w = daysBetween(s.acd, t);
    if (w != null && w > 30) out.push({ lvl: "red", text: `Rehab not started, ${w} days after closing` });
    else if (w != null && w > 14) out.push({ lvl: "amber", text: `Rehab not started, ${w} days after closing` });
  }
  if (s.pmd > 0 && ACTIVE_STAGES.concat(["sold"]).includes(st)) out.push({ lvl: "amber", text: `Project manager payment due: $${Math.round(s.pmd).toLocaleString("en-US")}` });
  if (st === "rehab") {
    const of = s.rbf ? " (forecast)" : "";
    if (s.rb > 0 && s.rsp > s.rb * 1.1) out.push({ lvl: "red", text: `Rehab over budget${of} by ${Math.round((s.rsp / s.rb - 1) * 100)}%` });
    else if (s.rb > 0 && s.rsp > s.rb) out.push({ lvl: "amber", text: `Rehab at ${Math.round((s.rsp / s.rb) * 100)}% of budget${of}` });
    const dl = daysBetween(t, s.rte);
    // v151: also when the schedule, as it stands, ends after the target
    const de = s.red ? null : daysBetween(s.rte, s.se);
    if (dl != null && dl < 0) out.push({ lvl: "red", text: `Rehab ${-dl} days past target date` });
    else if (de != null && de > 0) out.push({ lvl: "red", text: `The schedule ends ${de} day${de === 1 ? "" : "s"} after the target, on ${fmtDate(s.se)}` });
    if (s.rb > 0 && s.mp != null && s.rsp / s.rb - s.mp / 100 > 0.25 && !(s.rsp > s.rb))
      out.push({ lvl: "amber", text: `Spent ${Math.round((s.rsp / s.rb) * 100)}% of budget, work ${s.mp}% done` });
  }
  if (st === "rehab" && s.vp) out.push({ lvl: "amber", text: `Marked done, but the last video shows work still going on: ${s.vp}` });
  if (st === "market") {
    if (s.bcd) {
      const db = daysBetween(t, s.bec);
      if (db != null && db < 0) out.push({ lvl: "red", text: `Buyer closing date passed ${-db} days ago` });
      else if (db != null && db <= 7) out.push({ lvl: "amber", text: `Buyer closing ${relDays(db)}` });
    } else {
      const dom = daysBetween(s.ld, t);
      if (dom != null && dom > 60) out.push({ lvl: "red", text: `${dom} days on market` });
      else if (dom != null && dom > 30) out.push({ lvl: "amber", text: `${dom} days on market` });
    }
  }
  if (ACTIVE_STAGES.includes(st) && s.tl > 0) out.push({ lvl: "amber", text: s.tl === 1 ? `1 task is ${s.tx} day${s.tx === 1 ? "" : "s"} late` : `${s.tl} tasks are late, by up to ${s.tx} day${s.tx === 1 ? "" : "s"}` });
  if (ACTIVE_STAGES.includes(st) && s.lu) {
    const stale = daysBetween(s.lu, t);
    if (stale != null && stale > 14) out.push({ lvl: "amber", text: `No update in ${stale} days` });
  }
  return out;
}

// v151: the deal kept in this browser, back after a refresh: did it have changes that weren't saved? Both sides get
// today's defaults first, so a field a newer version adds isn't taken for someone's change (a blank deal came back
// "changed", and the next deal opened asked to save it first)
const draftKey = (s) => JSON.stringify({ ...s, mgmt: mergeMgmt(s.mgmt), savedAt: undefined, savedBy: undefined, ...fundTyped(s) });
const draftClean = (draft) => {
  try {
    return draftKey(JSON.parse(draft.baseline)) === draftKey(draft.state);
  } catch (e) {
    return false;
  }
};

// ---------- v150: the deal on screen, as a token ----------
// id: its file in Drive (null until a new deal is saved for the first time). ops: what finished after another deal was
// opened (an upload, a lookup), waiting to be written to this deal's own file.
let dealTokSeq = 0;
const dealTokOf = (id, name) => ({ n: ++dealTokSeq, id: id || null, name: name || "", ops: [], busy: null });
// v150: refreshing the page (v26 to v149) put a blank deal's $1,200 over an investor amount typed by hand, and saved
// it. The activity log still has the amount it replaced: the last change of that amount, if it's that one. (Only what an
// older version saved: a tab left open may go on for a few days. After that, $1,200 is what someone typed.)
const INV_BLANK = 1200;
const INV_FIXED = "2026-12-31";
function investorLost(auto, amount, log) {
  if (auto !== false || num(amount) !== INV_BLANK) return null;
  for (const e of log || []) {
    const c = (e.changes || []).find((x) => x && x.k === "investorAmount");
    if (!c) continue;
    return num(c.to) === INV_BLANK && num(c.from) > 0 && num(c.from) !== INV_BLANK && String(e.ts || "") < INV_FIXED ? { amount: num(c.from), at: e.ts || "" } : null;
  }
  return null;
}

// ---------- Google Drive: metadata + multipart update ----------
// v157: what went wrong with Drive, in plain words (it said "Drive update: 403" or "Failed to fetch")
function driveSays(e) {
  const s = (e && e.status) || 0;
  const m = String((e && e.message) || e || "");
  if (!s && /failed to fetch|networkerror|load failed|network request|connection/i.test(m))
    return typeof navigator !== "undefined" && navigator.onLine === false ? "there's no internet connection" : "Google Drive couldn't be reached";
  if (!s || !/^(Drive|File upload)\b/.test(m)) return m || "Google Drive didn't answer";
  if (s === 401) return "the Google sign-in ran out";
  if (s === 403) return "Google Drive refused it (this account may not have permission to change the file)";
  if (s === 404) return "the file is no longer in Drive";
  if (s === 429) return "Google Drive is getting too many requests at the moment";
  if (s >= 500) return "Google Drive isn't working properly right now";
  return `Google Drive refused it (error ${s})`;
}
async function driveGetMeta(token, fileId) {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?fields=${encodeURIComponent("id,name,modifiedTime,trashed,lastModifyingUser(displayName,emailAddress)")}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!r.ok) {
    const e = new Error(`Drive meta: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
async function driveUpdateFull(token, fileId, data, meta) {
  const boundary = "kappa_upd_bnd";
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta || {})}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n--${boundary}--`;
  const r = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart&fields=${encodeURIComponent("id,name,modifiedTime")}`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary="${boundary}"` },
      body,
    },
  );
  if (!r.ok) {
    const e = new Error(`Drive update: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
const SUMMARY_CACHE_KEY = "kappa_summary_cache_v2";
const loadSummaryCache = () => {
  try {
    return JSON.parse(localStorage.getItem(SUMMARY_CACHE_KEY) || "{}") || {};
  } catch {
    return {};
  }
};
const saveSummaryCache = (c) => {
  try {
    localStorage.setItem(SUMMARY_CACHE_KEY, JSON.stringify(c));
  } catch {}
};

// ---------- Closing statement extraction (Claude API, called from the browser) ----------
const CLAUDE_MODEL = "claude-sonnet-5-5";
// Pasted keys can carry invisible characters (spaces, line breaks, zero-width marks, quotes)
// that make the API reject them with 401 — strip them all.
const cleanApiKey = (k) =>
  String(k || "")
    .replace(/[\s\u00A0\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/^["'`\u201c\u201d]+|["'`\u201c\u201d]+$/g, "");
const looksLikeAnthropicKey = (k) => /^sk-ant-[A-Za-z0-9_-]{40,}$/.test(k);
const maskKey = (k) => (k ? `${k.slice(0, 14)}\u2026${k.slice(-4)}, ${k.length} characters` : "");
const ANTHROPIC_HEADERS = (apiKey) => ({
  "x-api-key": cleanApiKey(apiKey),
  "anthropic-version": "2023-06-01",
  "content-type": "application/json",
  "anthropic-dangerous-direct-browser-access": "true",
});
// Free check (no tokens used): list one model with the key.
async function testAnthropicKey(apiKey) {
  try {
    const r = await fetch("https://api.anthropic.com/v1/models?limit=1", { headers: ANTHROPIC_HEADERS(apiKey) });
    if (r.ok) return { ok: true, text: "\u2713 Key works" };
    let msg = "";
    try {
      const j = await r.json();
      msg = (j && j.error && j.error.message) || "";
    } catch {}
    if (r.status === 401) return { ok: false, text: "\u2715 Rejected (401) \u2014 this isn't a valid, active key. Create a new one and paste it in full." };
    if (r.status === 403) return { ok: false, text: "\u2715 Not allowed (403) \u2014 " + (msg || "check the key's workspace permissions.") };
    return { ok: false, text: `\u2715 ${r.status}${msg ? " \u2014 " + msg : ""}` };
  } catch (e) {
    return { ok: false, text: "\u2715 Couldn't reach the Anthropic API \u2014 " + (e.message || "network error") };
  }
}
const STMT_CATEGORIES = [
  "price",
  "assignment",
  "deposit",
  "loan",
  "payoff",
  "payoff_interest",
  "title_settlement",
  "recording",
  "transfer_tax",
  "commission",
  "home_warranty",
  "inspection",
  "lender_fees",
  "tax_proration",
  "insurance",
  "hoa",
  "utilities",
  "concession",
  "misc",
];
const STMT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["document_type", "closing_date", "property_address", "price", "totals", "lines"],
  properties: {
    document_type: { type: "string" },
    closing_date: { type: "string" },
    property_address: { type: "string" },
    price: { type: "number" },
    totals: {
      type: "object",
      additionalProperties: false,
      required: ["buyer_debits", "buyer_credits", "due_from_buyer", "seller_debits", "seller_credits", "due_to_seller"],
      properties: {
        buyer_debits: { type: "number" },
        buyer_credits: { type: "number" },
        due_from_buyer: { type: "number" },
        seller_debits: { type: "number" },
        seller_credits: { type: "number" },
        due_to_seller: { type: "number" },
      },
    },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["description", "category", "buyer_debit", "buyer_credit", "seller_debit", "seller_credit"],
        properties: {
          description: { type: "string" },
          category: { type: "string", enum: STMT_CATEGORIES },
          buyer_debit: { type: "number" },
          buyer_credit: { type: "number" },
          seller_debit: { type: "number" },
          seller_credit: { type: "number" },
        },
      },
    },
  },
};
const STMT_PROMPT = `You are reading a US real-estate closing / settlement statement (ALTA Settlement Statement, HUD-1, Closing Disclosure, or a title company's buyer/seller statement).

Extract EVERY individual charge or credit line into "lines". For each line give the amount in each party column exactly as printed:
- buyer_debit / buyer_credit = Borrower/Buyer columns; seller_debit / seller_credit = Seller columns. Use 0 for empty columns.
- Include items marked POC (paid outside of closing) in the column of the party that paid them.
- Do NOT include subtotals, totals, "cash to/from borrower/seller", "due from/to" summary lines or balance lines.
- Description: the line text, plus the payee if shown (e.g. "Settlement fee to ABC Title").

category (pick one):
price = contract sales price (what the seller sells for);
assignment = money the buyer pays for the right to buy the property, on top of the sales price: assignment fees, wholesale / wholesaler fees,
  "Joint Venture Agreement" (JV) payments, contract assignment or finder's fees paid to the assignor or JV partners. These are part of the
  buyer's real purchase price, NOT closing costs. Title, escrow, settlement or attorney services are never "assignment";
deposit = earnest money / deposit (EMD) the buyer paid before closing, usually a buyer credit such as "Deposit held by ...";
loan = new loan amount / principal;
payoff = payoff of an existing loan's principal (or a combined payoff total); payoff_interest = interest itemized on a payoff;
title_settlement = settlement/closing/escrow fees, title insurance premiums, endorsements, CPL, title search/exam, attorney/doc fees charged by title or attorney;
recording = recording fees; transfer_tax = transfer, conveyance or deed taxes; commission = real-estate commissions;
home_warranty = home warranty; inspection = inspections, survey, pest/sewer reports;
lender_fees = loan origination, points, underwriting, processing, lender doc fees, appraisal, credit report, lender's escrow holdbacks for fees;
tax_proration = property tax prorations/adjustments or delinquent taxes; insurance = hazard insurance premium;
hoa = HOA dues, transfer or estoppel fees; utilities = water/sewer/utility bills or escrows;
concession = seller credits, concessions, repair credits between buyer and seller; misc = anything else (courier, wire, notary, admin, municipal certs).

closing_date: settlement/closing date as YYYY-MM-DD ("" if not shown). price: the contract sales price (0 if not shown). document_type: a short name of the form.

totals: copy the statement's own summary rows exactly as printed (0 if not shown):
buyer_debits / buyer_credits = the Borrower/Buyer column Subtotals; due_from_buyer = "Due From Borrower", "Cash from Borrower" or "Cash to Close"
(what the buyer brings to closing); seller_debits / seller_credits = the Seller column Subtotals; due_to_seller = "Due To Seller" / "Cash to Seller".
These are used to check that every line was read, so never compute them yourself.
Return only the JSON object.`;
const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(",")[1] || "");
    fr.onerror = () => reject(new Error("Could not read the file"));
    fr.readAsDataURL(file);
  });
const parseJsonLoose = (text) => {
  const t = (text || "").replace(/```json|```/g, "");
  const a = t.indexOf("{"),
    b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("The model did not return JSON");
  return JSON.parse(t.slice(a, b + 1));
};
// ---------- AI documents: source loading (computer or Google Drive) ----------
// Claude reads PDFs as documents and JPG/PNG/WEBP/GIF as images. Google Docs are exported to PDF.
const AI_DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/gif"];
const GDOC_MIME = "application/vnd.google-apps.document";
const AI_ACCEPT = "application/pdf,.pdf,image/jpeg,image/png,image/webp,image/gif";
const MAX_PDF_BYTES = 24 * 1024 * 1024; // request limit is 32 MB after base64 (+33%)
const MAX_IMG_BYTES = 5 * 1024 * 1024; // API limit per image
const docKindIcon = (mime) => <span style={{ display: "inline-flex", color: SITE_T.txtMute }}><Icon name={mime && mime.startsWith("image/") ? "dot" : "file"} /></span>;
const bufToBase64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
};
const checkDocSize = (mediaType, bytes, name) => {
  if (!AI_DOC_TYPES.includes(mediaType)) throw new Error(`${name || "This file"} is ${mediaType || "an unsupported type"} — use a PDF, JPG, PNG, WEBP or a Google Doc`);
  if (mediaType === "application/pdf" && bytes > MAX_PDF_BYTES) throw new Error(`PDF is ${Math.round(bytes / 1048576)} MB — the limit is 24 MB`);
  if (mediaType !== "application/pdf" && bytes > MAX_IMG_BYTES) throw new Error(`Image is ${(bytes / 1048576).toFixed(1)} MB — the limit is 5 MB (export it as PDF instead)`);
};
// v153: a phone's photo of a receipt is often over the 5 MB Claude takes, and was refused: it's sent smaller, as the app
// does with the photos it uploads. The file kept with the deal is the one that was chosen
const isPic = (type) => /^image\//.test(type || "");
async function payloadFromLocal(file) {
  const f = isPic(file.type) ? await shrinkImage(file) : file;
  const mediaType = f.type || (/\.pdf$/i.test(file.name) ? "application/pdf" : "");
  checkDocSize(mediaType, f.size, file.name);
  return { b64: await fileToBase64(f), mediaType, name: file.name, size: file.size };
}
// Drive: search files the user can open (PDF, images, Google Docs)
async function driveSearchDocs(token, query) {
  const types = `(mimeType='application/pdf' or mimeType contains 'image/' or mimeType='${GDOC_MIME}')`;
  const nameQ = query && query.trim() ? ` and name contains '${query.trim().replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'` : "";
  const q = encodeURIComponent(`trashed=false and ${types}${nameQ}`);
  const fields = encodeURIComponent("files(id,name,mimeType,size,modifiedTime)");
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=${encodeURIComponent("modifiedTime desc")}&pageSize=30&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!r.ok) {
    const e = new Error(`Drive search: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return (await r.json()).files || [];
}
async function driveFileInfo(token, fileId) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=${encodeURIComponent("id,name,mimeType,size,modifiedTime")}&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) {
    const e = new Error(r.status === 404 ? "File not found — check the link and that you have access" : `Drive: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
const driveIdFromLink = (s) => {
  const t = String(s || "").trim();
  const m = t.match(/\/(?:file|document|presentation|spreadsheets)\/d\/([A-Za-z0-9_-]{15,})/) || t.match(/[?&]id=([A-Za-z0-9_-]{15,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(t) ? t : null;
};
async function payloadFromDrive(token, f) {
  const isGdoc = f.mimeType === GDOC_MIME;
  const mediaType = isGdoc ? "application/pdf" : f.mimeType;
  if (!isGdoc && !isPic(mediaType)) checkDocSize(mediaType, Number(f.size) || 0, f.name);
  const url = isGdoc
    ? `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=application%2Fpdf`
    : `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    const e = new Error(`Drive download: ${r.status}`);
    e.status = r.status;
    throw e;
  }
  const buf = await r.arrayBuffer();
  if (isGdoc) checkDocSize(mediaType, buf.byteLength, f.name);
  if (isPic(mediaType)) {
    const g = await shrinkImage(new File([buf], f.name || "photo.jpg", { type: mediaType }));
    checkDocSize(g.type, g.size, f.name);
    return { b64: await fileToBase64(g), mediaType: g.type, name: f.name, size: buf.byteLength, driveFileId: f.id, driveSourceId: f.id, sourceMime: f.mimeType };
  }
  return { b64: bufToBase64(buf), mediaType, name: f.name, size: buf.byteLength, driveFileId: isGdoc ? null : f.id, driveSourceId: f.id, sourceMime: f.mimeType };
}

// ---------- AI documents: one generic Claude call ----------
// v153: what went wrong with a reading, in plain words, and what to do now. key: the key is the problem (Settings is
// offered). The window used to show the API's own text, "Claude API 404: model …"
function docError(e) {
  const m = String((e && e.message) || e || "").trim();
  const st = e && e.status;
  if (e && e.timeout) return { text: `Claude hadn't finished after ${e.timeout} minutes, so the reading was stopped. Try again. If it happens again, read a file with fewer pages.` };
  if (e && e.claude) {
    if (/credit balance|billing|purchase credits/i.test(m)) return { text: "The Anthropic account is out of credit. Add credit at console.anthropic.com, under Billing, and try again." };
    if (st === 401 || /invalid x-api-key/i.test(m)) return { text: "Anthropic rejected the key (401).", key: true };
    if (st === 403) return { text: "Anthropic doesn't let this key read documents (403).", key: true };
    if (st === 404) return { text: "The Claude model this version of Deal Breaker uses isn't available any more. Refresh the page to get the newest version, then try again." };
    if (st === 413) return { text: "The file is too big for Claude. Read a file with fewer pages, or a smaller scan." };
    if (st === 429) return { text: "Too many readings at once for this key. Wait a minute and try again." };
    if (st === 529 || st >= 500) return { text: "Claude is overloaded right now. Wait a minute or two and try again." };
    if (/password|encrypted/i.test(m)) return { text: "The PDF is locked with a password. Save a copy without it, and read that one." };
    if (st === 400) return { text: `Claude couldn't open this file. Check that it opens on your computer, or save it again as a PDF. (${m.replace(/^Claude API 400:?\s*/, "").slice(0, 160)})` };
  }
  if (/failed to fetch|networkerror|load failed|network request/i.test(m)) return { text: "No connection. Check the internet and try again." };
  if (/^Drive[^:]*: 40[34]/.test(m)) return { text: "Drive didn't give the file. Check that it's still there and shared with you, and try again." };
  return { text: m || "Something went wrong. Try again." };
}
// one reading at a time in a window: Cancel stops it, and so does the time limit (one that hung left nothing to press
// but the browser's refresh). A window closed another way lets its reading finish: the result goes to its own deal
const READ_OFF = {}; // what a cancelled reading gives back
function useReading(minutes) {
  const ctl = useRef(null);
  return {
    cancel: () => ctl.current && ctl.current.abort(),
    read: async (fn) => {
      const c = new AbortController();
      ctl.current = c;
      const lim = (typeof window !== "undefined" && window.__DB_READ_MIN) || minutes; // tests shorten it
      let late = false;
      const tm = setTimeout(() => ((late = true), c.abort()), lim * 60000);
      const off = new Promise((_, no) => c.signal.addEventListener("abort", () => no(new Error("stopped"))));
      try {
        return await Promise.race([fn(c.signal), off]);
      } catch (e) {
        if (late) throw Object.assign(new Error("timeout"), { timeout: minutes });
        if (c.signal.aborted) return READ_OFF;
        throw e;
      } finally {
        clearTimeout(tm);
        if (ctl.current === c) ctl.current = null;
      }
    },
  };
}
// signal: stops the request (Cancel, or the time limit)
async function callClaudeDoc(apiKey, payload, prompt, schema, structured, signal) {
  const block =
    payload.mediaType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: payload.b64 } }
      : { type: "image", source: { type: "base64", media_type: payload.mediaType, data: payload.b64 } };
  const body = {
    model: CLAUDE_MODEL,
    max_tokens: 24000,
    messages: [{ role: "user", content: [block, { type: "text", text: prompt }] }],
  };
  if (structured) body.output_config = { format: { type: "json_schema", schema } };
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: ANTHROPIC_HEADERS(apiKey),
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  if (!r.ok) {
    let msg = `Claude API ${r.status}`;
    try {
      const j = await r.json();
      if (j && j.error && j.error.message) msg += ": " + j.error.message;
    } catch {}
    const e = new Error(msg);
    e.status = r.status;
    e.claude = true;
    throw e;
  }
  const j = await r.json();
  if (j.stop_reason === "max_tokens") throw new Error("The document is too long to read in one pass");
  if (j.stop_reason === "refusal") throw new Error("The model declined to read this document");
  const text = (j.content || [])
    .filter((c) => c.type === "text")
    .map((c) => c.text)
    .join("");
  return parseJsonLoose(text);
}
async function callClaudeDocWithFallback(apiKey, payload, prompt, schema, signal) {
  try {
    return await callClaudeDoc(apiKey, payload, prompt, schema, true, signal);
  } catch (e) {
    // If this account/API version rejects structured outputs, ask for plain JSON instead.
    if (e.status === 400 && /output_config|format|schema/i.test(e.message)) return callClaudeDoc(apiKey, payload, prompt, schema, false, signal);
    throw e;
  }
}
async function extractClosingStatement(apiKey, payload, signal) {
  const out = await callClaudeDocWithFallback(apiKey, payload, STMT_PROMPT, STMT_SCHEMA, signal);
  if (!out || !Array.isArray(out.lines)) throw new Error("No line items found in this document");
  out.lines = out.lines.map((l) => ({
    description: String(l.description || "").trim(),
    category: STMT_CATEGORIES.includes(l.category) ? l.category : "misc",
    buyer_debit: num(l.buyer_debit),
    buyer_credit: num(l.buyer_credit),
    seller_debit: num(l.seller_debit),
    seller_credit: num(l.seller_credit),
  }));
  out.price = num(out.price);
  out.closing_date = /^\d{4}-\d{2}-\d{2}$/.test(out.closing_date || "") ? out.closing_date : "";
  const tt = out.totals || {};
  out.totals = {
    buyer_debits: num(tt.buyer_debits),
    buyer_credits: num(tt.buyer_credits),
    due_from_buyer: num(tt.due_from_buyer),
    seller_debits: num(tt.seller_debits),
    seller_credits: num(tt.seller_credits),
    due_to_seller: num(tt.due_to_seller),
  };
  return out;
}
// v150: a document with no statement line in it (no amount for the buyer or the seller) isn't a closing statement
const stmtHasLines = (o) => !!o && (o.lines || []).some((l) => l.buyer_debit || l.buyer_credit || l.seller_debit || l.seller_credit);
// Where each statement category lands, per side. "txn:<key>" = a Buying/Selling cost row.
const STMT_TARGETS = {
  buy: [
    ["price", "Purchase price (incl. assignment / JV)"],
    ["deposit", "EMD / deposit, paid before closing"],
    ["credit", "Credit to us (lowers what we paid)"],
    ["txn:escrow", "Escrow / Title / Attorney"],
    ["txn:recording", "Recording Fees"],
    ["txn:transfer", "Transfer & Conveyance"],
    ["txn:realtor", "Realtor Fees"],
    ["txn:warranty", "Home Warranty"],
    ["txn:staging", "Inspections"],
    ["txn:marketing", "Marketing"],
    ["txn:misc", "Miscellaneous (closing)"],
    ["points", "Lender fees / points"],
    ["holding", "Holding (prorations, insurance)"],
    ["interest", "Loan interest"],
    ["ignore", "Not a cost — skip"],
  ],
  sell: [
    ["txn:escrow", "Escrow / Title / Attorney"],
    ["txn:recording", "Recording Fees"],
    ["txn:transfer", "Transfer & Conveyance"],
    ["txn:realtor", "Realtor Fees"],
    ["txn:warranty", "Home Warranty"],
    ["txn:staging", "Staging"],
    ["txn:marketing", "Marketing"],
    ["txn:misc", "Miscellaneous (closing)"],
    ["holding", "Holding (tax prorations, utilities)"],
    ["interest", "Loan interest"],
    ["ignore", "Not a cost — skip"],
  ],
};
const STMT_DEFAULT_TARGET = {
  price: "ignore",
  assignment: "txn:misc",
  deposit: "ignore",
  loan: "ignore",
  payoff: "ignore",
  payoff_interest: "interest",
  title_settlement: "txn:escrow",
  recording: "txn:recording",
  transfer_tax: "txn:transfer",
  commission: "txn:realtor",
  home_warranty: "txn:warranty",
  inspection: "txn:staging",
  lender_fees: "points",
  tax_proration: "holding",
  insurance: "holding",
  hoa: "holding",
  utilities: "holding",
  concession: "txn:misc",
  misc: "txn:misc",
};
// Text cues for what the model may have filed elsewhere (and for statements read before v41).
const STMT_ASSIGNMENT_RE = /\bassign(ment|or)?\b|joint\s*venture|\bJ\.?V\.?\b|wholesal|finder'?s?\s+fee|contract\s+fee/i;
const STMT_DEPOSIT_RE = /\bdeposit\b|earnest|\bEMD\b/i;
const stmtCategory = (l) => {
  if (l.category === "assignment" || l.category === "price" || l.category === "loan" || l.category === "payoff") return l.category;
  if (l.buyer_debit > 0 && STMT_ASSIGNMENT_RE.test(l.description) && !/title|escrow|settlement|recording|attorney/i.test(l.description)) return "assignment";
  if (l.buyer_credit > 0 && STMT_DEPOSIT_RE.test(l.description)) return "deposit";
  return l.category;
};
// One row per statement line, with where it goes. On the purchase side the price, assignment / JV
// fees and the EMD make up the purchase price; they are not closing costs.
function stmtLinesForSide(out, side) {
  return out.lines
    .map((l, i) => {
      const category = stmtCategory(l);
      const amount = side === "buy" ? l.buyer_debit - l.buyer_credit : l.seller_debit - l.seller_credit;
      let target = STMT_DEFAULT_TARGET[category] || "txn:misc";
      if (side === "buy" && (category === "price" || category === "assignment")) target = "price";
      if (side === "buy" && category === "deposit") target = "deposit";
      // a credit to the buyer (tax proration, seller credit) isn't a cost: it lowers what we paid at closing
      if (side === "buy" && amount < 0 && target !== "ignore" && target !== "deposit" && target !== "price" && category !== "loan" && category !== "payoff") target = "credit";
      if (side === "sell" && target === "points") target = "txn:misc";
      if (side === "sell" && category === "inspection") target = "txn:misc";
      return { id: i, description: l.description, category, amount: Math.round(amount * 100) / 100, target, include: target !== "ignore" && amount !== 0 };
    })
    .filter((l) => l.amount !== 0);
}
function stmtPriceForSide(out, side) {
  const priceLine = out.lines.find((l) => l.category === "price");
  if (priceLine) {
    const v = side === "buy" ? priceLine.buyer_debit : priceLine.seller_credit;
    if (v > 0) return v;
  }
  return out.price || 0;
}
const r2 = (v) => Math.round(v * 100) / 100;
// The money picture of a purchase statement, from the reviewed lines:
// price = sales price + assignment / JV; costs = title & closing fees; credits = prorations and the like.
// Paid = cash at closing + EMD paid earlier + loans. "check" compares the lines with the statement's own total.
function stmtBuySummary(lines, out) {
  const inc = lines.filter((l) => l.include);
  const sum = (f) => r2(inc.filter(f).reduce((t, l) => t + l.amount, 0));
  const price = sum((l) => l.target === "price");
  const sellerPrice = sum((l) => l.target === "price" && l.category === "price");
  const assignment = r2(price - sellerPrice);
  const deposit = -sum((l) => l.target === "deposit");
  const closing = sum((l) => l.target.startsWith("txn:") || l.target === "points");
  const other = sum((l) => l.target === "holding" || l.target === "interest");
  const credits = sum((l) => l.target === "credit"); // negative
  const creditLines = inc.filter((l) => l.target === "credit");
  const taxCredit = creditLines.some((l) => l.category === "tax_proration");
  const taxCredits = r2(creditLines.filter((l) => l.category === "tax_proration").reduce((t, l) => t + l.amount, 0)); // negative
  const otherCredits = r2(credits - taxCredits); // negative
  // the cost of the purchase: price + closing costs (+ anything else we paid). The seller's credits count
  // too, as their own ledger entries: a property-tax credit under Holding (it's the seller's share of the
  // taxes we pay later, at the tax bill or at the sale), any other credit under Acquisition.
  const total = r2(price + closing + other);
  const net = r2(total + credits);
  const allLines = r2(lines.reduce((t, l) => t + l.amount, 0)); // every line, whatever its mapping = cash due at closing
  const loans = -r2(lines.filter((l) => l.category === "loan").reduce((t, l) => t + l.amount, 0));
  const due = out && out.totals ? out.totals.due_from_buyer : 0;
  const check = due > 0 ? (Math.abs(allLines - due) < 1 ? "ok" : "off") : "none";
  return { price, sellerPrice, assignment, deposit, closing, other, credits, creditLines, taxCredit, taxCredits, otherCredits, total, net, cashAtClosing: due > 0 ? due : allLines, linesCash: allLines, loans, check };
}
function stmtSellSummary(lines, out) {
  const allLines = r2(lines.reduce((t, l) => t + l.amount, 0)); // seller debits − credits = −(cash to seller)
  const due = out && out.totals ? out.totals.due_to_seller : 0;
  const check = due > 0 ? (Math.abs(-allLines - due) < 1 ? "ok" : "off") : "none";
  // property taxes we owe up to the sale (a seller debit; a credit if we'd paid ahead), counted under Holding
  const taxes = r2(lines.filter((l) => l.include && l.category === "tax_proration" && l.target !== "ignore").reduce((t, l) => t + l.amount, 0));
  return { proceeds: due > 0 ? due : -allLines, linesProceeds: -allLines, check, taxes };
}
// The seller's credits on a purchase statement, as ledger entries (amounts negative: they lower the cost).
const STMT_CREDIT_TAG = "stmt_buy_credit";
const creditEntryFor = (c, date) => ({
  cat: c.kind === "tax" ? "Holding" : "Acquisition",
  label: c.kind === "tax" ? `Property tax credit from the seller at closing (${c.label})` : `Credit from the seller at closing (${c.label})`,
  amount: -Math.abs(r2(c.amount)),
  date,
  tag: STMT_CREDIT_TAG,
});
// EMD the user already logged in the ledger (by hand or from an earlier import).
const ledgerEmd = (actuals) =>
  r2(
    (actuals || [])
      .filter((a) => a.tag === "emd" || (a.cat === "Acquisition" && !a.tag && STMT_DEPOSIT_RE.test(a.label || "")))
      .reduce((t, a) => t + num(a.amount), 0),
  );
const ledgerCatForTarget = (target, side) => {
  if (target === "points" || target === "interest") return "Financing";
  if (target === "holding") return "Holding";
  return side === "buy" ? "Acquisition" : "Selling";
};
const houseNo = (s) => {
  const m = String(s || "").match(/^\s*(\d+)/);
  return m ? m[1] : null;
};

// ---------- v92: contractor documents (SOW, bid, proposal, agreement) → work packages ----------
// One reader for every contractor document. It keeps the document's own structure, exactly as printed: the
// packages the job is priced in (e.g. the house and a detached garage, each with its own price, agreement and
// draws; permits billed separately), each package's sections and line items with their amounts, its payment
// schedule, the start and completion dates, and whether the document was signed. Nothing is regrouped or renamed.
const SCOPE_DUE = ["date", "week", "stage", "signing", "start", "completion", "other"];
const SCOPE_IN_DOC = ["included", "optional", "separate", "excluded"];
const SCOPE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "document_type",
    "contractor",
    "contact_name",
    "email",
    "phone",
    "property_address",
    "document_date",
    "signed",
    "signed_by",
    "signed_date",
    "start_date",
    "completion_date",
    "total",
    "payment_terms",
    "packages",
  ],
  properties: {
    document_type: { type: "string" },
    contractor: { type: "string" },
    contact_name: { type: "string" },
    email: { type: "string" },
    phone: { type: "string" },
    property_address: { type: "string" },
    document_date: { type: "string" },
    signed: { type: "boolean" },
    signed_by: { type: "string" },
    signed_date: { type: "string" },
    start_date: { type: "string" },
    completion_date: { type: "string" },
    total: { type: "number" },
    payment_terms: { type: "string" },
    packages: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "kind", "in_document", "amount", "start_date", "completion_date", "duration_weeks", "starts_after", "sections", "options", "payments"],
        properties: {
          name: { type: "string" },
          kind: { type: "string", enum: ["work", "fees"] },
          in_document: { type: "string", enum: SCOPE_IN_DOC },
          amount: { type: "number" },
          start_date: { type: "string" },
          completion_date: { type: "string" },
          duration_weeks: { type: "number" },
          starts_after: { type: "string" },
          sections: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "amount", "items"],
              properties: {
                name: { type: "string" },
                amount: { type: "number" },
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["name", "amount", "scope"],
                    properties: { name: { type: "string" }, amount: { type: "number" }, scope: { type: "string" } },
                  },
                },
              },
            },
          },
          options: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "amount", "scope"],
              properties: { name: { type: "string" }, amount: { type: "number" }, scope: { type: "string" } },
            },
          },
          payments: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["covers", "amount", "percent", "due", "date", "week", "stage", "trigger", "final"],
              properties: {
                covers: { type: "string" },
                amount: { type: "number" },
                percent: { type: "number" },
                due: { type: "string", enum: SCOPE_DUE },
                date: { type: "string" },
                week: { type: "number" },
                stage: { type: "string" },
                trigger: { type: "string" },
                final: { type: "boolean" },
              },
            },
          },
        },
      },
    },
  },
};
const scopePrompt = (labels) => `You are reading a contractor's document for the rehab of a single-family house: a scope of work (SOW), bid, proposal, estimate, invoice or construction agreement between the owner (a real estate investor) and the contractor.

Copy the document's own structure exactly as printed. Never regroup, merge, split, rename or reorder the contractor's work, and never invent amounts or dates.

PACKAGES: the parts of the job the document prices separately, each with its own price, agreement or payment schedule (e.g. "House renovation" and "Detached garage"). A document with one price for all the work has one package. A fixed charge billed separately from construction (e.g. permits, plans and fees) is its own package with kind "fees"; everything else is kind "work". List a package the document names even when it gives no price for it (amount 0). For each package:
- name: as printed, short (max 60 characters).
- amount: the package's price as printed, without optional add-ons; 0 if none.
- in_document: "included" when this document prices or commits to it; "optional" when it is offered as an option the owner may take, decline or give to another contractor; "separate" when the document says it is handled under a separate agreement or contract and does not commit to it here; "excluded" when listed as not included.
- sections: the package's sections (categories) in the printed order, with the printed name (max 60 characters) and subtotal. A package with no sections has one section named like the package.
  - items: every line of the section in order: name as printed (max 80 characters); amount: the line's amount as printed (0 when it says "included above" or has no price); scope: what it includes, one or two sentences with the quantities, sizes and materials the document gives.
- options: add-ons offered for this package with their price (e.g. "Optional gutters: add $500"); not part of amount.
- payments: this package's payment or draw schedule in order, wherever the document prints it (payment plan, draw plan, payment terms). For each payment:
  - covers: the work it pays for, as printed, short (max 90 characters), e.g. "Mobilization, protection, and selective demolition".
  - amount: the dollar amount as printed (0 when only a percentage is given); percent: the percentage of the package price as printed (0 if none).
  - due: "date" when a calendar date is printed for it; "week" when it is a draw for a numbered week of the package's work (week 1, week 2...); "stage" when it is due once a section of the work is finished; "signing" at signing; "start" when work starts; "completion" at completion or closeout of the package (final inspection, punch list, cleanup); "other" for anything else.
  - date: YYYY-MM-DD when a calendar date is printed for this payment, otherwise "". Never compute a date from a duration.
  - week: for "week", the week number (1 = the first week of this package's work); otherwise 0.
  - stage: for "stage", the section of this package it waits for, copied exactly as in sections; when it waits for a stage of work that isn't one of this package's sections, that stage's name (from the deal's stages below, copied exactly, when one matches); otherwise "".
  - trigger: the condition as printed, condensed (max 160 characters).
  - final: true only for the package's last payment (final payment, completion payment or retainage release).
- start_date, completion_date: the package's start and target completion as printed (YYYY-MM-DD), "" if none or only a duration.
- duration_weeks: the package's duration in weeks when one is given (e.g. "approximately one month" = 4); 0 if none.
- starts_after: when the document says this package starts after another one finishes (e.g. "The garage begins after house completion"), that package's name exactly as in packages; otherwise "".

The whole document:
- total: the largest grand total printed (all packages and separate charges together); 0 if none.
- start_date, completion_date: the work's start and target completion as printed (YYYY-MM-DD), "" if none.
- signed: true only when the document shows the owner or customer signed or accepted it (a signature, "Signed on", an e-signature record); false for an unsigned proposal or blank signature lines. signed_by: who signed for the owner; signed_date: YYYY-MM-DD ("" if not signed). document_date: the date the document is dated (YYYY-MM-DD, "" if none).
- contractor: the contractor's company name. contact_name: the contractor's signer or contact person. email, phone: the contractor's ("" when not shown). property_address: as printed.
- payment_terms: how and when payments are made, condensed to one or two sentences ("" if none). document_type: a short name of the document.

${(labels || []).length ? `The deal's rehab stages so far:\n${labels.map((l) => "- " + l).join("\n")}` : "The deal has no rehab stages yet."}
Return only the JSON object.`;
// a real calendar day as YYYY-MM-DD, else "" (Feb 30 isn't one, though Date.parse rolls it over to March 2)
const isoDay = (s) => {
  const v = String(s || "").trim();
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? v : "";
};
const r2c = (v) => Math.round(Math.max(0, num(v)) * 100) / 100;
// words that say which part of a job a name is about ("house", "garage", "permits"), to match a package by name
const PK_NOISE = new Set(["work", "works", "scope", "phase", "package", "total", "price", "subtotal", "construction", "renovation", "rehab", "separate", "project", "with", "and", "the", "for", "from", "under"]);
const pkWords = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !PK_NOISE.has(w));
// how well two package names match: 3 = the same name, otherwise the words they share
const pkScore = (a, b) => {
  const x = String(a || "").trim().toLowerCase(),
    y = String(b || "").trim().toLowerCase();
  if (x && x === y) return 3;
  const wb = new Set(pkWords(b));
  const shared = [...new Set(pkWords(a))].filter((w) => wb.has(w)).length;
  return shared ? Math.min(2, shared) : 0;
};
// the package (from list) that a name refers to, or null
const pkFind = (name, list, nameOf) => {
  let best = null,
    bs = 0;
  (list || []).forEach((p) => {
    const s = pkScore(name, nameOf ? nameOf(p) : p.name);
    if (s > bs) (best = p), (bs = s);
  });
  return best;
};
const sumBy = (xs, f) => (xs || []).reduce((t, x) => t + f(x), 0);
// what the model returned → packages ready for review
function normScope(out) {
  const o = out || {};
  let pks = (Array.isArray(o.packages) ? o.packages : []).map((p, i) => {
    const sections = (Array.isArray(p.sections) ? p.sections : [])
      .map((s) => {
        const items = (Array.isArray(s.items) ? s.items : [])
          .map((it) => ({ name: String(it.name || "").trim().slice(0, 120), amount: r2c(it.amount), scope: String(it.scope || "").trim() }))
          .filter((it) => it.name || it.amount > 0);
        const amount = r2c(s.amount) || r2c(sumBy(items, (it) => it.amount));
        return { name: String(s.name || "").trim().slice(0, 80), amount, items };
      })
      .filter((s) => s.name || s.amount > 0 || s.items.length);
    const name = String(p.name || "").trim().slice(0, 80) || (sections.length === 1 && sections[0].name) || `Package ${i + 1}`;
    sections.forEach((s) => (s.name = s.name || name));
    const amount = r2c(p.amount) || r2c(sumBy(sections, (s) => s.amount));
    const secByName = (v) => {
      const k = String(v || "").trim().toLowerCase();
      if (!k) return -1;
      const exact = sections.findIndex((s) => s.name.toLowerCase() === k);
      if (exact >= 0) return exact;
      const s = pkFind(v, sections);
      return s ? sections.indexOf(s) : -1;
    };
    let payments = (Array.isArray(p.payments) ? p.payments : [])
      .map((x) => {
        const due = SCOPE_DUE.includes(x.due) ? x.due : x.due === "milestone" ? "stage" : "other";
        const percent = Math.max(0, num(x.percent));
        let amt = r2c(x.amount);
        if (!amt && percent && amount) amt = Math.round((amount * percent) / 100);
        const wk = Math.round(num(x.week));
        const stage = due === "stage" || due === "completion" ? secByName(x.stage) : -1;
        return {
          covers: String(x.covers || "").trim().slice(0, 120),
          amount: amt,
          percent,
          due,
          date: isoDay(x.date),
          week: due === "week" && wk > 0 ? Math.min(wk, 104) : 0,
          stage,
          // a stage of the deal it waits for (not one of this package's sections): matched to the deal's stages later
          stageName: stage < 0 && (due === "stage" || due === "completion") ? String(x.stage || "").trim().slice(0, 120) : "",
          trigger: String(x.trigger || "").trim().slice(0, 200),
          final: !!x.final,
        };
      })
      .filter((x) => x.amount > 0 || x.covers || x.trigger);
    // one final payment per package at most: the last one the document marks
    const lastFinal = payments.map((x) => x.final).lastIndexOf(true);
    payments = payments.map((x, j) => ({ ...x, final: j === lastFinal }));
    return {
      name,
      kind: p.kind === "fees" ? "fees" : "work",
      in_document: SCOPE_IN_DOC.includes(p.in_document) ? p.in_document : "included",
      amount,
      start_date: isoDay(p.start_date),
      completion_date: isoDay(p.completion_date),
      duration_weeks: Math.max(0, Math.round(num(p.duration_weeks))),
      starts_after: String(p.starts_after || "").trim(),
      sections,
      options: (Array.isArray(p.options) ? p.options : []).map((x) => ({ name: String(x.name || "").trim().slice(0, 120), amount: r2c(x.amount), scope: String(x.scope || "").trim() })).filter((x) => x.name),
      payments,
    };
  });
  pks = pks.filter((p) => p.name && (p.amount > 0 || p.sections.length || p.payments.length || p.in_document !== "included"));
  // "starts after": the index of the package it follows
  pks.forEach((p, i) => {
    const a = p.starts_after ? pkFind(p.starts_after, pks.filter((q) => q !== p)) : null;
    p.after = a ? pks.indexOf(a) : -1;
    delete p.starts_after;
    if (p.after === i) p.after = -1;
  });
  const email = String(o.email || "").trim();
  const signed = !!o.signed;
  return {
    v: 2,
    document_type: String(o.document_type || "").trim(),
    contractor: String(o.contractor || "").trim(),
    contact_name: String(o.contact_name || "").trim(),
    email: /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) ? email : "",
    phone: String(o.phone || "").trim(),
    property_address: String(o.property_address || "").trim(),
    document_date: isoDay(o.document_date),
    signed,
    signed_by: signed ? String(o.signed_by || "").trim() : "",
    signed_date: signed ? isoDay(o.signed_date) : "",
    start_date: isoDay(o.start_date),
    completion_date: isoDay(o.completion_date),
    total: r2c(o.total),
    payment_terms: String(o.payment_terms || "").trim(),
    packages: pks,
  };
}
// labels: the deal's rehab stages, for payments that wait for one of them
async function extractScope(apiKey, payload, labels, signal) {
  const o = normScope(await callClaudeDocWithFallback(apiKey, payload, scopePrompt(labels), SCOPE_SCHEMA, signal));
  if (!o.packages.length || !o.packages.some((p) => p.sections.length || p.payments.length || p.amount > 0)) throw new Error("No scope of work or payment schedule found in this document");
  return o;
}
// v89: a weekly progress draw in a reading saved before v92: the week from the reader, else (readings before v89) from
// the condition as printed ("verified work in week 3"). 0 = not a weekly draw.
const legacyWeek = (x) => {
  if (!x) return 0;
  const n = Math.round(num(x.week));
  if (x.due === "week" && n > 0) return Math.min(n, 104);
  if (["date", "signing", "start", "completion"].includes(x.due) || x.final || x.date) return 0;
  const m = String(x.trigger || "").match(/\bweek\s*#?\s*(\d{1,3})\b/i);
  return m && +m[1] > 0 && +m[1] <= 104 ? +m[1] : 0;
};
// A reading saved before v92 (an SOW's milestones, or a contractor agreement's payments) in the v92 shape, so it
// still opens in the review window.
function scopeOfRecord(a) {
  const r = (a && a.result) || {};
  if (r.v === 2) return r;
  const base = {
    v: 2,
    legacy: true,
    document_type: String(r.document_type || "").trim(),
    contractor: String(r.contractor || "").trim(),
    contact_name: String(r.contact_name || "").trim(),
    email: String(r.email || "").trim(),
    phone: String(r.phone || "").trim(),
    property_address: String(r.property_address || "").trim(),
    document_date: r.contract_date || "",
    signed: false,
    signed_by: "",
    signed_date: "",
    start_date: r.start_date || "",
    completion_date: r.completion_date || "",
    payment_terms: String(r.payment_terms || "").trim(),
  };
  if (a && a.kind === "contract") {
    const total = num(r.contract_total);
    return {
      ...base,
      total,
      packages: [
        {
          name: "Rehab",
          kind: "work",
          in_document: "included",
          amount: total || sumBy(r.payments, (x) => num(x.amount)),
          start_date: base.start_date,
          completion_date: base.completion_date,
          duration_weeks: 0,
          after: -1,
          sections: [],
          options: [],
          payments: (r.payments || []).map((x) => {
            const wk = legacyWeek(x);
            return {
              covers: x.covers || "",
              amount: num(x.amount),
              percent: num(x.percent),
              due: wk ? "week" : x.due === "milestone" ? "stage" : SCOPE_DUE.includes(x.due) ? x.due : "other",
              date: x.date || "",
              week: wk,
              stage: -1,
              stageName: "",
              ms: wk ? "" : x.ms || "", // the deal's milestone it was tied to
              trigger: x.trigger || "",
              final: !!x.final,
            };
          }),
        },
      ],
    };
  }
  const ms = Array.isArray(r.milestones) ? r.milestones : [];
  return {
    ...base,
    total: num(r.total),
    packages: [
      {
        name: "Rehab",
        kind: "work",
        in_document: "included",
        amount: num(r.total) || sumBy(ms, (x) => num(x.cost)),
        start_date: "",
        completion_date: "",
        duration_weeks: 0,
        after: -1,
        sections: ms.map((x) => ({ name: x.name || "Milestone", amount: num(x.cost), items: x.scope ? [{ name: x.name || "", amount: num(x.cost), scope: x.scope }] : [] })),
        options: [],
        payments: [],
      },
    ],
  };
}
// When a payment printed on a calendar date is a whole number of weeks after the package's printed start, it's
// kept as that many weeks after the start: the document's dates are targets that move with the work (the start
// slips a week, so do the draws). The printed date stays with it, for reference.
function scopeWhen(pay, start) {
  if (pay.week > 0) return { wk: pay.week, date: "", printed: "" };
  if (pay.date && start) {
    const d = daysBetween(start, pay.date);
    if (d > 0 && d % 7 === 0 && d / 7 <= 104) return { wk: d / 7, date: "", printed: pay.date };
  }
  return { wk: 0, date: pay.date || "", printed: "" };
}
// A package paid in weekly draws (by date or by week) with a payment at closeout: that payment is planned the week after
// the last draw (it waits for the work to be finished, inspected and cleaned up), so it moves with the draws. Tied to
// the last stage instead, its date would come from the Schedule's default durations, often before the last draws.
// raw: the payments as read; pays: when each one is planned ({ wk, date, stage, ms, ... })
function scopeCloseoutWeek(raw, pays) {
  const last = Math.max(0, ...pays.map((y) => y.wk || 0));
  if (!last) return pays;
  // (a reading saved before v92 keeps the stage its payment was tied to: someone chose it)
  return pays.map((y, k) => (raw[k] && raw[k].due === "completion" && !raw[k].ms && !y.wk && !y.date ? { ...y, wk: Math.min(104, last + 1), stage: -1, ms: "" } : y));
}
// the start a package's printed dates count from: its own, else the document's (for the first package of work)
const scopeStartOf = (o, p, i) => p.start_date || (i === o.packages.findIndex((q) => q.kind === "work") ? o.start_date : "");

// ---------- v92: work packages on the deal ----------
// mgmt.rehab.packages = [{ id, name, kind: "work" | "fees", status: "signed" | "open" | "dropped", optional,
//   who {company, name, email, phone}: the contractor doing it (or bidding for it), bid {company, amount, src}: the
//   offer it was first read from, amount: the price, signedOn, start (a date), after (the id of the package it
//   starts after), src (the reading it came from), parked: the stages put aside while it's "Not doing" }]
// Each rehab milestone (a stage: one of the contractor's sections) may carry pk (its package) and items (the
// section's line items as printed: [{ name, amount, scope }]). A dropped package's stages leave the milestones
// (pk.parked), so the budget, the Schedule and the % done leave them out; they come back when it's picked up again.
const pkList = (mg) => ((mg && mg.rehab && mg.rehab.packages) || []).filter((x) => x && x.id);
const pkById = (mg, id) => (id ? pkList(mg).find((x) => x.id === id) || null : null);
const pkStatus = (p) => (!p ? "" : p.status === "signed" ? "signed" : p.status === "dropped" ? "dropped" : p.optional ? "optional" : "open");
const PK_STATUS_LABEL = { signed: "Signed", open: "Proposed", optional: "Optional", dropped: "Not doing" };
const PK_STATUS_TIP = {
  signed: "Signed with the contractor: committed work.",
  open: "Offered, not signed yet. Counts in the budget at its price.",
  optional: "Optional: you may take it, give it to another contractor, or drop it. Counts in the budget at its price until you decide.",
  dropped: "Not doing it: left out of the budget, the Schedule and the payments.",
};
const pkWho = (p) => (p && p.who && (p.who.company || p.who.name)) || "";
// the stages of a package (on the deal; a dropped one's are parked)
const pkStages = (mg, id) => {
  const p = pkById(mg, id);
  if (p && p.status === "dropped") return p.parked || [];
  return ((mg && mg.rehab && mg.rehab.milestones) || []).filter((x) => x.pk === id);
};
const pkBudget = (mg, id) => sumBy(pkStages(mg, id), (x) => num(x.budget));
// set a package's status; "Not doing" parks its stages and removes its payments nothing was sent or paid for
function pkSetStatus(mm, id, status, optional) {
  const p = pkById(mm, id);
  if (!p) return mm;
  const was = p.status;
  let rehab = { ...mm.rehab };
  let pk = { ...p, status, optional: status === "open" ? !!optional : status === "signed" ? false : !!p.optional };
  if (status === "dropped" && was !== "dropped") {
    pk.parked = rehab.milestones.filter((x) => x.pk === id);
    rehab.milestones = rehab.milestones.filter((x) => x.pk !== id);
  } else if (status !== "dropped" && was === "dropped") {
    rehab.milestones = [...rehab.milestones, ...(p.parked || []).filter((x) => !rehab.milestones.some((y) => y.id === x.id))];
    delete pk.parked;
  }
  rehab.packages = pkList(mm).map((x) => (x.id === id ? pk : x));
  let next = { ...mm, rehab };
  if (status === "dropped" && mm.liens) {
    const L = mm.liens;
    next = { ...next, liens: { ...L, payments: (L.payments || []).filter((q) => q.pk !== id || lwLocked(L, q)) } };
  }
  return next;
}
// set a package's price: its stages' budgets (and their line items) scale to it, so the budget follows the price
function pkScale(milestones, id, amount) {
  const ms = milestones.filter((x) => x.pk === id);
  const was = sumBy(ms, (x) => num(x.budget));
  if (!ms.length || !(was > 0) || Math.abs(was - amount) < 0.5) return milestones;
  const f = amount / was;
  let left = Math.round(amount);
  const last = ms[ms.length - 1].id;
  return milestones.map((x) => {
    if (x.pk !== id) return x;
    const b = x.id === last ? left : Math.round(num(x.budget) * f);
    if (x.id !== last) left -= b;
    return { ...x, budget: b, scaled: true };
  });
}
// a contact already on the deal for this contractor? (by company, or by the person's name)
const sameContact = (c, who) => {
  const lc = (v) => String(v || "").trim().toLowerCase();
  const co = lc(who.company),
    nm = lc(who.name);
  return (co && (lc(c.company) === co || lc(c.name) === co)) || (nm && lc(c.name) === nm) || (!!who.email && (lc(c.email) === lc(who.email) || lc(c.email2) === lc(who.email)));
};

// ---------- Saved AI analyses (kept on the deal so they can be reopened for free) ----------
const ANALYSIS_LABEL = { closing_buy: "Purchase closing statement", closing_sell: "Sale closing statement", sow: "Scope of work", contract: "Contractor agreement" };
const analysisKey = (a) => (a.kind === "closing" ? `closing_${a.side}` : a.kind);

// ---------- v87: two people editing the same deal — merge instead of overwrite ----------
// Each save writes the whole file. When someone else saved after us, their version (theirs) and ours (mine) are
// merged against the version both started from (base): what only one side changed is kept; lists of records with
// ids are merged record by record (both sides' additions kept, a deletion kept unless the other side edited that
// record); when both changed the same value, ours wins (the later save) and it's reported as a clash.
const SYNC_SKIP = { savedAt: 1, savedBy: 1, saves: 1 };
const syncSame = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const syncObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
// v157: lists whose records have no id, by the name of the list: what tells one record from another. (They were one
// value: a quantity changed on one computer and a price on the other, in two lines of the rehab estimate, and one of
// the two was thrown away.)
const SYNC_KEYS = {
  repairs: (x) => `${x.group || ""}|${x.label || ""}`,
  files: (x) => x.driveFileId || x.url || x.name,
  items: (x) => x.type || x.label || x.name, // v158: the utilities by what they are: gas, water and sewer can be one company, with that company's id
  prices: (x) => `${x.date || ""}|${x.price || ""}`,
  stageHistory: (x) => x.ts || `${x.stage || ""}|${x.date || ""}`,
};
// one key for each record of a list (two records with the same key are told apart by their order), or null when the
// list can only be taken as a whole
function syncKeys(a, name) {
  if (!Array.isArray(a) || !a.every(syncObj)) return null;
  if (a.every((x) => x.id != null && x.id !== "") && !(name === "items" && a.every((x) => x.type))) return a.map((x) => String(x.id));
  const f = SYNC_KEYS[name];
  if (!f) return null;
  const seen = {};
  const keys = a.map((x) => {
    const k = String(f(x) || "").trim();
    seen[k] = (seen[k] || 0) + 1;
    return k && k !== "|" ? (seen[k] > 1 ? `${k}#${seen[k]}` : k) : "";
  });
  return keys.every(Boolean) ? keys : null;
}
// a set of words (a contact's roles): what either side added stays, what either side took off goes
const SYNC_SETS = { roles: 1, was: 1, going: 1 };
const syncWords = (a) => Array.isArray(a) && a.every((x) => typeof x === "string");
// rec: inside a record of a list (a document, a contact, an expense). There a key one side removed is a deletion
// (untagging a document removes its "who"); elsewhere in the deal a key one side lacks is no opinion (a file saved
// by an older version of the app doesn't have the newer fields).
function syncMerge(base, mine, theirs, path, clashes, rec) {
  if (syncSame(mine, theirs)) return mine;
  const objs = syncObj(mine) && syncObj(theirs);
  if (!(objs && !rec)) {
    if (base !== undefined && syncSame(base, mine)) return theirs;
    if (base !== undefined && syncSame(base, theirs)) return mine;
  }
  if (objs) {
    const b = syncObj(base) ? base : {};
    const out = {};
    const keys = [...new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(b)])];
    keys.forEach((k) => {
      const inM = Object.prototype.hasOwnProperty.call(mine, k),
        inT = Object.prototype.hasOwnProperty.call(theirs, k),
        inB = Object.prototype.hasOwnProperty.call(b, k);
      if (!path.length && SYNC_SKIP[k]) {
        if (inM) out[k] = mine[k];
        return;
      }
      if (!inM && !inT) return;
      if (!inM) {
        if (!(rec && inB && syncSame(b[k], theirs[k]))) out[k] = theirs[k]; // in a record: I removed it, they didn't touch it
        return;
      }
      if (!inT) {
        if (!(rec && inB && syncSame(b[k], mine[k]))) out[k] = mine[k];
        return;
      }
      out[k] = syncMerge(inB ? b[k] : undefined, mine[k], theirs[k], path.concat(k), clashes, rec);
    });
    return out;
  }
  const list = path[path.length - 1];
  const mk = syncKeys(mine, list),
    tk = mk && syncKeys(theirs, list),
    bk = tk && (base === undefined ? [] : syncKeys(base, list));
  if (bk) {
    const B = new Map(bk.map((k, i) => [k, base[i]]));
    const T = new Map(tk.map((k, i) => [k, theirs[i]]));
    const M = new Set(mk);
    const out = [],
      outK = [];
    const put = (k, x, at) => (outK.splice(at, 0, k), out.splice(at, 0, x));
    mine.forEach((m, i) => {
      const k = mk[i];
      if (T.has(k)) put(k, syncMerge(B.get(k), m, T.get(k), path.concat(k), clashes, true), out.length);
      else if (B.has(k) && syncSame(B.get(k), m)) return; // they removed it, I didn't change it
      // an undo: what was changed by this step and removed since stays removed
      else if (B.has(k) && clashes.undo) clashes.push({ path: path.concat(k), mine: m, theirs: undefined, base: B.get(k), gone: true });
      else put(k, m, out.length); // mine, or edited by me after they removed it
    });
    // theirs that I don't have: new on their side (kept, next to where they put it), or removed by me (gone unless they edited it)
    theirs.forEach((t, i) => {
      const k = tk[i];
      if (M.has(k)) return;
      if (B.has(k) && syncSame(B.get(k), t)) return;
      if (B.has(k) && clashes.undo) clashes.push({ path: path.concat(k), mine: undefined, theirs: t, base: B.get(k) });
      let at = 0;
      for (let j = i - 1; j >= 0; j--) {
        const p = outK.indexOf(tk[j]);
        if (p >= 0) {
          at = p + 1;
          break;
        }
      }
      put(k, t, at);
    });
    return out;
  }
  if (SYNC_SETS[list] && syncWords(mine) && syncWords(theirs) && (base === undefined || syncWords(base))) {
    const b = base || [];
    return [...mine.filter((x) => theirs.includes(x) || !b.includes(x)), ...theirs.filter((x) => !mine.includes(x) && !b.includes(x))];
  }
  clashes.push({ path, mine, theirs, base });
  return clashes.undo ? theirs : mine;
}
// the whole deal: merged data, and the clashes (same value changed on both sides) — ours kept
function mergeDeal(base, mine, theirs) {
  const clashes = [];
  const [m, t] = fundCalm(base, mine, theirs);
  const data = syncMerge(base == null ? undefined : base, m, t, [], clashes);
  // the activity log reads newest first, whoever wrote what
  if (data && data.mgmt && Array.isArray(data.mgmt.log)) data.mgmt = { ...data.mgmt, log: data.mgmt.log.slice().sort((a, b) => String(b.upd || b.ts || "").localeCompare(String(a.upd || a.ts || ""))) };
  return { data, clashes: clashes.filter((c) => !(c.path.length === 1 && fundWorked(data || {}, c.path[0]))) };
}

// ---------- v158: two saves at the same moment ----------
// Drive has no "write only if nobody wrote since": two windows can each look at the file, see nothing new and write, and
// the second write has nothing of the first. So every version says which saves are in it (saves, the newest first), and
// after a save the file is looked at again: a version that misses the save, and has the one under it, was written over it.
const SAVES_MAX = 30;
// the saves in a version; one from before v158 is known by the time Drive gave it
const savesIn = (d, mt) => (d && Array.isArray(d.saves) && d.saves.length ? d.saves : mt ? ["m:" + mt] : []);
const savesWith = (id, mine, under) => [...new Set([id, ...(mine || []), ...(under || [])])].slice(0, SAVES_MAX);
// chain: this window's last saves of a deal, the newest first: [{ id, prev, base }] (prev: the save under it, base: the
// deal as it was then). When theirs was written over the newest of them: what both sides started from, to merge again.
// null when it's in there, or when that version doesn't say
function saveLost(chain, theirs) {
  const has = theirs && Array.isArray(theirs.saves) ? theirs.saves : [];
  if (!chain || !chain.length || !has.length || has.includes(chain[0].id)) return null;
  const under = chain.find((x) => has.includes(x.prev));
  return (under && under.base) || null;
}

// ---------- v87: what a save changed, in plain words (for the activity log) ----------
const CH_MONEY = (v) => fmt(num(v));
const CH_PCT = (v) => `${Math.round(num(v) * 10000) / 100}%`;
const CH_PLAIN = (v) => (v === true ? "on" : v === false ? "off" : v == null || v === "" ? "empty" : String(v));
const CH_DATE = (v) => (v ? fmtDate(v) : "empty");
// the deal's own fields: label and how to show a value
const CH_FIELDS = {
  address: ["Address", CH_PLAIN], sqft: ["Square feet", CH_PLAIN], holdMonths: ["Hold (months)", CH_PLAIN], arv: ["ARV", CH_MONEY], yearBuilt: ["Year built", CH_PLAIN],
  purchase: ["Purchase price", CH_MONEY], manualRepair: ["Rehab budget", CH_MONEY], useRepairBuilder: ["Repair builder", CH_PLAIN],
  loanOnPurchasePct: ["Loan on purchase", CH_PCT], loanOnRehabPct: ["Loan on rehab", CH_PCT], intRatePurchase: ["Purchase loan rate", CH_PCT], intRateRehab: ["Rehab loan rate", CH_PCT],
  points: ["Points", CH_PCT], investorAmount: ["Investor amount", CH_MONEY], investorAuto: ["Investor amount automatic", CH_PLAIN], investorRate: ["Investor return", CH_PCT],
  analysisDate: ["Analysis date", CH_DATE], taxAnnual: ["Property tax (year)", CH_MONEY], insMonthly: ["Insurance (month)", CH_MONEY], utilGas: ["Gas (month)", CH_MONEY],
  utilWater: ["Water (month)", CH_MONEY], utilElec: ["Electric (month)", CH_MONEY], hoaMonthly: ["HOA (month)", CH_MONEY], miscHold: ["Other holding (month)", CH_MONEY],
  actualSale: ["Actual sale price", CH_MONEY], photosUrl: ["Photos link", CH_PLAIN], stage: ["Stage", (v) => (STAGES.find((s) => s.key === v) || (v === DEAD_STAGE.key ? DEAD_STAGE : { label: CH_PLAIN(v) })).label],
  drawCount: ["Draws", CH_PLAIN], drawMonths: ["Draw months", CH_PLAIN], drawFee: ["Draw fee", CH_MONEY],
  fundAuto: ["Takes the rest of the money", (v) => (v === "lender" ? "the lender" : v === "kappa" ? "Kappa" : "the investor")],
  kappaAmount: ["Kappa's money", (v) => (v == null ? "the rehab" : fmt(num(v)))], kappaRate: ["Kappa's loan rate", CH_PCT],
  // v162: the walkthrough's, which sit in mgmt.visit (VISIT_CH reads them)
  "visit.when": ["Walkthrough", (v) => visitWhen(v, true) || "no date"],
  "visit.going": ["Going to the walkthrough", (v) => (v && v.length ? v.join(", ") : "nobody")],
  "visit.access": ["Getting in to the house", CH_PLAIN],
  "visit.note": ["What the walkthrough found", (v) => (v ? `“${String(v).length > 80 ? String(v).slice(0, 79) + "…" : v}”` : "empty")],
  // v169: mgmt.lost
  "lost.price": ["The offer the seller took", (v) => (v == null ? "none" : num(v) > 0 ? fmt(num(v)) : "price not known")],
  // v163: mgmt.compAfter, in words
  compAfter: ["Comps: the house after the rehab", (v) => v || "as it is today"],
};
const VISIT_CH = {
  "visit.when": (v) => ({ date: (v && v.date) || "", time: (v && v.time) || "" }),
  "visit.going": (v) => (v && v.going) || [],
  "visit.access": (v) => (v && v.access) || "",
  "visit.note": (v) => (v && v.note) || "",
};
const CH_SECTIONS = {
  buyTxn: "Buying costs", sellTxn: "Selling costs", repairs: "Repair estimate", rehabFunding: "Rehab funding", purchaseLender: "Purchase lender", pm: "Project manager pay",
  uwBaseline: "Original underwriting", stageHistory: null, acquired: "Acquisition", cmaFiles: null, mgmt: null, actuals: null, schema: null, savedAt: null, savedBy: null,
};
const CH_MGMT = {
  closing: "Closing", listing: "Listing", sale: "Sale", buyer: "Buyer", contract: "Contract", offers: "Offers", prices: "Price changes",
  draws: "Draws", credits: "Credits", lessons: "Lessons learned", analyses: "AI readings", liens: "Lien waivers", tasks: "Tasks", pmPay: "Project manager pay",
  compHome: "Comps: this house's details", compLook: "Comps: what was seen on the map",
};
const chName = (x) => (x && (x.label || x.name || x.company || x.title || x.text || x.kind)) || "an item";
// one list of records: added, removed, edited — each { k, op, label, desc, text } (k: the record, so the same
// person's edits to it collapse)
function chList(k0, label, a, b, describe) {
  const out = [];
  const d = (x) => (describe ? describe(x) : chName(x));
  const A = new Map((a || []).filter((x) => x && x.id != null).map((x) => [String(x.id), x]));
  const Bm = new Map((b || []).filter((x) => x && x.id != null).map((x) => [String(x.id), x]));
  Bm.forEach((x, id) => {
    if (!A.has(id)) out.push({ k: `${k0}:${id}`, op: "add", label, desc: d(x), text: `${label}: added ${d(x)}` });
  });
  A.forEach((x, id) => {
    if (!Bm.has(id)) out.push({ k: `${k0}:${id}`, op: "del", label, desc: d(x), text: `${label}: removed ${d(x)}` });
  });
  Bm.forEach((x, id) => {
    const o = A.get(id);
    if (!o || syncSame(o, x)) return;
    const what = [];
    if (o.status !== x.status && x.status != null) what.push(`${x.status}`);
    if (!!o.done !== !!x.done && x.done != null) what.push(x.done ? "done" : "not done");
    if (o.amount !== x.amount && x.amount != null) what.push(`${fmt(num(o.amount))} → ${fmt(num(x.amount))}`);
    if (o.budget !== x.budget && x.budget != null) what.push(`budget ${fmt(num(o.budget))} → ${fmt(num(x.budget))}`);
    if ((o.paidOn || "") !== (x.paidOn || "") && x.paidOn) what.push(`paid ${fmtDate(x.paidOn)}`);
    if (o.wk !== x.wk && o.wk > 0 && x.wk > 0) what.push(`moved from week ${o.wk} to week ${x.wk}`);
    if (k0 === "docs" && o.name && x.name && o.name !== x.name) what.push(`renamed from ${o.name}`);
    out.push({ k: `${k0}:${id}`, op: "edit", label, desc: d(x), text: `${label}: ${d(x)}${what.length ? " " + what.join(", ") : " edited"}` });
  });
  return out;
}
// everything a save changed between the last saved version (a) and the one being saved (b)
function dealChanges(a, b) {
  if (!a || !b) return [];
  const out = [];
  // the numbers that matter most come first, so they lead the log line
  const lead = ["address", "stage", "purchase", "arv", "manualRepair", "actualSale", "holdMonths"];
  [...lead, ...Object.keys(CH_FIELDS).filter((k) => !lead.includes(k))].forEach((k) => {
    if (syncSame(a[k], b[k]) || (a[k] == null && b[k] == null)) return;
    if (a[k] === undefined && ["fundAuto", "kappaAmount", "kappaRate"].includes(k) && syncSame(b[k], DEFAULTS[k])) return; // a file from before v160
    if (fundWorked(b, k)) return; // worked out from the other numbers, not typed
    if (k === "investorAuto" && (a.fundAuto || "") !== (b.fundAuto || "")) return; // fundAuto says who takes the rest
    const [label, show] = CH_FIELDS[k];
    out.push({ k, text: `${label}: ${show(a[k])} → ${show(b[k])}`, from: a[k], to: b[k], show: k });
  });
  Object.keys(CH_SECTIONS).forEach((k) => {
    if (!CH_SECTIONS[k] || syncSame(a[k], b[k])) return;
    out.push({ k, text: `${CH_SECTIONS[k]} updated` });
  });
  out.push(...chList("actuals", "Expenses", a.actuals, b.actuals, (x) => `${x.label || "an expense"} (${fmt(num(x.amount))})`));
  const ma = a.mgmt || {},
    mb = b.mgmt || {};
  out.push(...chList("contacts", "Contacts", ma.contacts, mb.contacts));
  out.push(...chList("docs", "Documents", ma.docs, mb.docs, (x) => x.name || "a document"));
  out.push(...chList("comps", "Comps", ma.comps, mb.comps, (x) => x.address || "a sold house"));
  const ra = ma.rehab || {},
    rb = mb.rehab || {};
  out.push(...chList("ms", "Rehab", ra.milestones, rb.milestones, (x) => x.label || "a milestone"));
  if (!syncSame({ ...ra, milestones: 0 }, { ...rb, milestones: 0 })) out.push({ k: "rehab", text: "Rehab schedule updated" });
  const la = ma.liens || {},
    lb = mb.liens || {};
  const payNo = (L, p) => (L.payments || []).findIndex((x) => x.id === p.id) + 1;
  out.push(...chList("lpay", "Lien waivers", la.payments, lb.payments, (x) => `payment ${payNo(lb, x) || payNo(la, x)}${x.note ? ` (${x.note})` : ""}`));
  out.push(...chList("lparty", "Who can file a lien", la.parties, lb.parties, (x) => x.company || x.name || "a party"));
  if (!syncSame({ ...la, payments: 0, parties: 0, waivers: 0 }, { ...lb, payments: 0, parties: 0, waivers: 0 })) out.push({ k: "liens", text: "Lien waiver settings updated" });
  // the stage checklists: a task ticked, added or removed (the standard insurance task the app adds on its own isn't anyone's change)
  const cla = ma.checklists || {},
    clb = mb.checklists || {};
  [...new Set([...Object.keys(cla), ...Object.keys(clb)])].forEach((st) => {
    const before = cla[st] || [];
    const after = (clb[st] || []).filter((i) => !(typeof STD_INSURANCE !== "undefined" && i.id === STD_INSURANCE.id && !i.done && !before.some((x) => x.id === i.id)));
    out.push(...chList("cl:" + st, "Checklist", before, after, (x) => x.label || "a task"));
  });
  Object.keys(CH_MGMT).forEach((k) => {
    if (k === "liens" || syncSame(ma[k], mb[k])) return;
    out.push({ k: "m:" + k, text: `${CH_MGMT[k]} updated` });
  });
  const [afA, afB] = [afterSay(ma.compAfter), afterSay(mb.compAfter)];
  if (afA !== afB) out.push({ k: "compAfter", text: `${CH_FIELDS.compAfter[0]}: ${CH_FIELDS.compAfter[1](afA)} → ${CH_FIELDS.compAfter[1](afB)}`, from: afA, to: afB, show: "compAfter" });
  const [loA, loB] = [ma, mb].map((x) => (x.lost ? num(x.lost.price) : null));
  if (loA !== loB) out.push({ k: "lost.price", text: `${CH_FIELDS["lost.price"][0]}: ${CH_FIELDS["lost.price"][1](loA)} → ${CH_FIELDS["lost.price"][1](loB)}`, from: loA, to: loB, show: "lost.price" });
  Object.keys(VISIT_CH).forEach((k) => {
    const x = VISIT_CH[k](ma.visit),
      y = VISIT_CH[k](mb.visit);
    if (syncSame(x, y)) return;
    const [label, show] = CH_FIELDS[k];
    out.push({ k, text: `${label}: ${show(x)} → ${show(y)}`, from: x, to: y, show: k });
  });
  return out;
}
// a save's changes in the log: one entry per editing session — the same person's edits within 10 minutes collapse
// into the entry they opened (a value typed in steps shows its first and last value; a record added then edited
// shows as added, as it is now; added then removed, not at all)
const LOG_SESSION_MS = 10 * 60 * 1000;
function logChanges(log, changes, who, now) {
  if (!changes.length) return log || [];
  const t = now || new Date().toISOString();
  const top = (log || [])[0];
  let prev = [];
  let keep = log || [];
  const session = top && top.kind === "edit" && top.by === (who.email || "") && Date.parse(t) - Date.parse(top.upd || top.ts) < LOG_SESSION_MS;
  if (session) {
    prev = top.changes || [];
    keep = log.slice(1);
  }
  const byK = new Map(prev.map((c) => [c.k, c]));
  changes.forEach((c) => {
    const o = byK.get(c.k);
    if (!o) return byK.set(c.k, c);
    if (c.show && CH_FIELDS[c.show]) {
      const [label, show] = CH_FIELDS[c.show];
      if (syncSame(o.from, c.to)) byK.delete(c.k);
      else byK.set(c.k, { ...c, from: o.from, text: `${label}: ${show(o.from)} → ${show(c.to)}` });
    } else if (o.op === "add" && c.op === "del") byK.delete(c.k);
    else if (o.op === "add") byK.set(c.k, { ...c, op: "add", text: `${c.label}: added ${c.desc}` });
    else byK.set(c.k, c);
  });
  const all = [...byK.values()];
  if (!all.length) return keep;
  const text = all.length === 1 ? all[0].text : `${all[0].text}, and ${all.length - 1} more change${all.length === 2 ? "" : "s"}`;
  const entry = { id: session ? top.id : uid(), kind: "edit", ts: session ? top.ts : t, upd: t, by: who.email || "", text, changes: all.slice(0, 40), auto: true };
  return [entry, ...keep];
}
// ---------- v157: one action, one line ----------
// What the app does in one step it tells in a line of its own ("Task done: …", "Under contract at …", "Contractor payment
// 2 paid …"). The save then compared the deal before and after and told the same thing again. logTells: does this line
// already tell this change? A rule names the line and what comes with it. rec: the ledger entry of an expense's change;
// without it (an entry read back from the log) its description says which one it is.
const LOG_STAGE_TELLS = [
  [/^Walkthrough set for /, ["stage", "visit.when", "visit.going", "visit.access"], []],
  [/^The walkthrough of .+ didn't take place/, ["visit.when"], []],
  [/^Under contract at /, ["stage", "uwBaseline", "m:contract", "m:offers"], ["emd"]],
  [/^Closed on /, ["stage", "m:closing", "rehab"], ["purchase_price"]],
  [/^Listed at /, ["stage", "m:listing", "m:buyer", "rehab"], []],
  [/^Sold on /, ["stage", "actualSale", "m:sale"], ["sale"]],
  [/^Marked dead/, ["stage", "m:offers", "lost.price"], []],
  [/^The seller (took|rejected) /, ["m:offers", "lost.price"], []],
  [/^Moved back from /, ["stage", "actualSale", "uwBaseline", "m:sale", "m:offers", "rehab"], ["sale", "stmt"]],
  [/^Restored to /, ["stage"], []],
];
const logEntryKind = (c, rec) => {
  if (rec) return rec.lwPay || rec.onBehalf ? "lw" : SALE_TAGS.includes(rec.tag) ? "sale" : /^stmt_/.test(rec.tag || "") ? "stmt" : rec.tag || "";
  const d = c.desc || "";
  if (/^Purchase price/.test(d)) return "purchase_price";
  if (/^Earnest money/.test(d)) return "emd";
  if (/^Project manager/.test(d)) return "pm_fee";
  if (/^(Investor return|Interest on Kappa's loan|Internal rehab-loan interest|Lender interest \(purchase loan\))/.test(d)) return "sale";
  return /(^|\s)payment \d+\b|\(paid directly for /.test(d) ? "lw" : "";
};
function logTells(line, c, rec) {
  const un = /^(Undone|Redone): /.test(line);
  const t = un ? line.replace(/^(Undone|Redone): /, "") : line;
  const k = c.k || "";
  const d = c.desc || "";
  const what = String(c.text || "");
  const named = (s) => !!s && t.includes(s);
  const money = k.startsWith("actuals:") ? logEntryKind(c, rec) || "other" : "";
  const after = (re) => t.replace(re, "");
  if (/^Task (done|reopened|added): /.test(t)) {
    if (!k.startsWith("cl:")) return false;
    return after(/^Task \w+: /) === d || (typeof UT_CHECK !== "undefined" && named(UT_CHECK) && / (not )?done$/.test(what));
  }
  if (/^Milestone (done|reopened): /.test(t)) return k.startsWith("ms:") && after(/^Milestone \w+: /) === d;
  const st = LOG_STAGE_TELLS.find(([re]) => re.test(t));
  if (st) return st[1].includes(k) || (!!money && st[2].includes(money)) || (k.startsWith("ms:") && /stages marked done/.test(t) && / (not )?done$/.test(what));
  if (/^Contractor payment \d+ (paid|marked unpaid|deleted)/.test(t)) {
    if (money) return money === "lw";
    if (!k.startsWith("lpay:") || /→/.test(what)) return false;
    return un || (/ paid /.test(t) ? / paid \d/.test(what) : / deleted/.test(t) ? c.op === "del" : / edited$/.test(what));
  }
  if (/^Paid .+ directly to /.test(t)) return money === "lw" || (k.startsWith("lpay:") && / edited$/.test(what)) || (k.startsWith("lparty:") && named(d));
  if (/^Project manager paid /.test(t)) return money === "pm_fee" || k === "m:pmPay";
  if (/^Project manager payment terms /.test(t)) return k === "m:pmPay";
  if (/^Project manager's fee: /.test(t)) return k === "pm";
  if (/^(Wholesaler|Seller's agent|Owner \(seller\)|Project manager): /.test(t)) return k.startsWith("contacts:") && named(d);
  if (/^From the team's contacts: /.test(t)) return /^(contacts|lparty):/.test(k) && c.op === "edit" && named(d);
  if (/^Invoice logged: /.test(t)) return k === "m:analyses" || (c.op !== "del" && !!money && named(d.replace(/ \([^()]*\)$/, "")));
  if (/^(Read (the|a) |Created \d+ milestones|Added \d+ payments)/.test(t))
    return /^(ms|lpay|lparty):/.test(k) || ["m:analyses", "rehab", "liens"].includes(k) || (/rehab estimate set/.test(t) && /^(manualRepair|useRepairBuilder)$/.test(k));
  if (/^Imported (purchase|sale) closing statement/.test(t)) return ["m:credits", "m:analyses", "m:closing"].includes(k) || money === "stmt";
  if (/^Removed a duplicate ledger entry: /.test(t)) return c.op === "del" && !!money && named(d.replace(/ \([^()]*\)$/, ""));
  if (/^Offer received: |^List price /.test(t)) return k === "m:listing";
  if (/^Offer \w+: /.test(t)) return k === "m:offers";
  if (/^(Accepted offer |Buyer contract cancelled)/.test(t)) return k === "m:buyer" || k === "m:listing";
  if (/^(Draw #|Lender released )/.test(t)) return k === "m:draws";
  if (/^Rehab start/.test(t)) return k === "rehab";
  if (/^(Schedule: |Target completion set)/.test(t)) return k === "rehab" || (k.startsWith("ms:") && c.op !== "edit");
  if (/^Lien waivers set up/.test(t)) return k === "liens" || (/^(lpay|lparty):/.test(k) && c.op === "add");
  if (/^Lien waivers for /.test(t)) return k.startsWith("lparty:") && named(d);
  if (/^(Lien waiver|Signed lien waiver)/.test(t)) return k === "liens";
  if (/^Work package |: marked signed with the contractor$/.test(t)) return k === "liens" || k === "rehab";
  if (/^Original (underwriting|plan) /.test(t)) return k === "uwBaseline";
  if (/^Investor amount put back/.test(t)) return k === "investorAmount";
  return false;
}
// the lines the app wrote since the last save, and this save's changes without what they tell
const logLinesSince = (base, now) => {
  const had = new Set((((base && base.mgmt) || {}).log || []).map((e) => e && e.id));
  return (((now && now.mgmt) || {}).log || []).filter((e) => e && e.text && e.kind !== "edit" && e.kind !== "clash" && !had.has(e.id)).map((e) => String(e.text));
};
function logUntold(changes, base, now) {
  const lines = logLinesSince(base, now);
  if (!lines.length) return changes;
  const recOf = (k) => {
    const id = k.slice(8);
    const of = (s) => ((s && s.actuals) || []).find((x) => x && String(x.id) === id);
    return of(now) || of(base) || null;
  };
  return changes.filter((c) => !lines.some((t) => logTells(t, c, c.k.startsWith("actuals:") ? recOf(c.k) : null)));
}
// The log as it's shown: the entries saved before v157 told twice, so what a line of the same person at the same moment
// already tells is left out of the changes beside it (the file keeps them)
function logTidy(log) {
  const said = (log || []).filter((e) => e && e.text && e.kind !== "edit" && e.kind !== "clash").map((e) => ({ at: Date.parse(e.ts), by: e.by || "", t: String(e.text) }));
  if (!said.length) return log || [];
  return log.flatMap((e) => {
    if (!e || e.kind !== "edit" || !Array.isArray(e.changes) || !e.changes.length) return [e];
    const from = Date.parse(e.ts) - 90000,
      to = Date.parse(e.upd || e.ts) + 30000;
    const lines = said.filter((x) => x.by === (e.by || "") && x.at >= from && x.at <= to);
    if (!lines.length) return [e];
    const left = e.changes.filter((c) => !lines.some((x) => logTells(x.t, c, null)));
    if (left.length === e.changes.length) return [e];
    if (!left.length) return [];
    // an entry keeps 40 of its changes; the count goes on saying how many there were
    const m = /, and (\d+) more changes?$/.exec(e.text || "");
    const n = left.length + Math.max(0, (m ? Number(m[1]) + 1 : e.changes.length) - e.changes.length);
    return [{ ...e, changes: left, text: n === 1 ? left[0].text : `${left[0].text}, and ${n - 1} more change${n === 2 ? "" : "s"}` }];
  });
}
// who, for the log: a name from Drive when one is known, else the start of the email ("ofer@…" → "Ofer")
const whoName = (email, names) => {
  const e = String(email || "").toLowerCase();
  if (!e) return "Someone";
  const n = names && names[e];
  if (n) return String(n).split(/\s+/)[0];
  const l = e.split("@")[0].replace(/[._-]+/g, " ").trim();
  return l ? l.charAt(0).toUpperCase() + l.slice(1).split(" ")[0] : e;
};
// the log line when both saved the same value at once: what each side had, and that ours stays
function syncClashEntry(clashes, by, me, names) {
  const them = whoName(by, names),
    us = whoName(me.email, names);
  const show = (c) => {
    const k = c.path[0];
    if (c.path.length === 1 && CH_FIELDS[k]) {
      const [label, f] = CH_FIELDS[k];
      return { k: "clash:" + k, text: `${label}: ${them} had ${f(c.theirs)}, ${us}'s ${f(c.mine)} kept` };
    }
    // v157: a line of the rehab estimate, by its name
    if (k === "repairs" && c.path.length === 3) {
      const line = String(c.path[1]).replace(/^[^|]*\|/, "").replace(/#\d+$/, "");
      const f = (v) => (c.path[2] === "price" ? fmt(num(v)) : CH_PLAIN(v));
      return { k: "clash:" + c.path.join("."), text: `${line} (${{ qty: "quantity", price: "price" }[c.path[2]] || c.path[2]}): ${them} had ${f(c.theirs)}, ${us}'s ${f(c.mine)} kept` };
    }
    const where = c.path.filter((x) => typeof x === "string" && !/^[a-z0-9]{8,}$/i.test(x) && !/^\d+$/.test(x)).join(" › ") || "a value";
    return { k: "clash:" + c.path.join("."), text: `${where}: ${them}'s and ${us}'s versions differed, ${us}'s kept` };
  };
  const changes = clashes.slice(0, 40).map(show);
  return {
    id: uid(),
    kind: "clash",
    ts: new Date().toISOString(),
    by: me.email || "",
    text: changes.length === 1 ? `Saved at the same time as ${them}. ${changes[0].text}` : `Saved at the same time as ${them}: ${changes.length} values both changed, ${us}'s kept`,
    changes,
    auto: true,
  };
}
