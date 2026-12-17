// ============================================================================
// v135 — The sales the state recorded, and Arie's two rules about price.
// Once a week a task on GitHub (sales/update.py) reads Indiana's sales disclosure file for Marion County and writes every
// house sale of the last three years, by map square and without names, into the branch "sales-data". Here the squares
// around the house are read, and each sale goes through the same checks as a comp.
// Rule 1: the smaller the house, the more it sells for per square foot (very likely, not always). So a comp's price is
// moved to this house's size before it says anything about this house.
// Rule 2: a house on a small lake may be worth more, so it's checked: houses on the water against houses that aren't, in
// the same subdivision, going further back when a year has too few.
// ============================================================================
const SL_URLS = ["https://raw.githubusercontent.com/ariebitton-sys/deal-breaker/sales-data/", "https://cdn.jsdelivr.net/gh/ariebitton-sys/deal-breaker@sales-data/"];
const SL_HOUSES = "https://gis.indy.gov/server/rest/services/MapIndy/IndyBrownfields/MapServer/31";
const SL_LAKES = "https://gis.indy.gov/server/rest/services/OpenData/OpenData_Hydro/MapServer/1";
const SL_WET_FT = 50; // a lot this close to the water is on it: past that the count falls to what chance gives
const SL_BIG_AC = 5; // a lake, not a pond
const SL_WIDE_MI = 1; // how far the sales are read: half a mile for comps, a mile for the water in the same subdivision
const SL_OLD_DAYS = 24; // the weekly task missed a few weeks
// a house 10% bigger sells for this much times 10% more (measured by the weekly task; this is for when it can't be read)
const SL_SIZE = 0.4;
const slSize = (index) => {
  const k = index && index.rules && Number(index.rules.size);
  return k > 0.2 && k < 0.9 ? k : SL_SIZE;
};
// what a house that sold for price at sqft would sell for at another size
const slAt = (price, sqft, to, k) => (num(price) > 0 && num(sqft) > 0 && num(to) > 0 ? num(price) * Math.pow(num(to) / num(sqft), k) : 0);

// ---------- the county's house record, in the app's words ----------
// a: [year, living area, first level, upper levels, finished half story or attic, basement, finished basement, garage kind, garage area]
function slHouse(a) {
  if (!a || !num(a[1])) return null;
  const [year, sqft, l1, l2, half, base, fin, gk, ga] = a.map((v, i) => (i === 7 ? v || "" : num(v)));
  const out = { year, sqft, levels: String((l2 > 0 ? 2 : 1) + (half > 0 ? 0.5 : 0)) };
  if (!base) out.base = "none";
  else {
    out.base = l1 > 0 && base < l1 * 0.75 ? "half" : "full";
    out.fin = fin < base * 0.1 ? "no" : fin >= base * 0.75 ? "yes" : "partly";
  }
  if (!ga) out.gar = gk ? "yes" : "0";
  else out.gar = ga <= 310 ? "1" : ga <= 379 ? "1.5" : ga <= 600 ? "2" : ga <= 780 ? "2.5" : ga <= 980 ? "3" : "4";
  if (out.gar !== "0" && gk) out.garKind = gk === "d" ? "detached" : "attached";
  return out;
}
// the county's record of one house (June 2009), by its parcel number; only the facts of the building are asked for
async function slCounty(parcel) {
  const id = String(parcel || "").trim();
  if (!id) return null;
  const fs = await prFeatures(SL_HOUSES, { where: `PARCEL_NUM='${prSql(id)}' AND PUSECODE LIKE '51%'`, outFields: "PARCCARD,YEARBUILT,LIVINGAR,LEV1AREA,LEV2AREA,LEV3AREA,HFSTRYFIN,ATICFINA,BSMTAREA,BSMTFINA,RECRMA,GAR1,GAR1A,INTGRLGAR,INTGRLGARA" });
  const r = fs.map((f) => f.attributes || {}).sort((a, b) => String(a.PARCCARD || "9").localeCompare(String(b.PARCCARD || "9")))[0];
  if (!r) return null;
  const g = num(r.GAR1A) || !num(r.INTGRLGARA) ? [String(r.GAR1 || "").toLowerCase(), num(r.GAR1A)] : ["attached", num(r.INTGRLGARA)];
  return slHouse([num(r.YEARBUILT), num(r.LIVINGAR), num(r.LEV1AREA), num(r.LEV2AREA) + num(r.LEV3AREA), num(r.HFSTRYFIN) + num(r.ATICFINA), num(r.BSMTAREA), num(r.BSMTFINA) + num(r.RECRMA), /detached/.test(g[0]) ? "d" : /attached|basement|integral/.test(g[0]) ? "a" : "", g[1]]);
}

// ---------- the water ----------
// the nearest pond or lake to a lot: { ft: feet from the lot's line, ac: its size in acres }, or 0 when none is within 200 m
async function slWater(at, rings) {
  const lot = (rings || []).slice().sort((a, b) => b.length - a.length)[0];
  if (!lot) return 0;
  const fs = await prFeatures(SL_LAKES, { ...cmpPt(at), distance: "200", units: "esriSRUnit_Meter", returnGeometry: "true", outSR: "4326", geometryPrecision: "6", maxAllowableOffset: "0.00001", outFields: "OBJECTID" });
  let best = 0;
  fs.forEach((f) => {
    const ring = ((f.geometry && f.geometry.rings) || [])[0];
    const size = ring && cmpLot([ring]);
    if (!size || size.sqft < 4300) return; // a tenth of an acre: smaller is a pool or a garden pond
    const ft = Math.round(slGap(lot, ring) * 3.28084);
    if (!best || ft < best.ft) best = { ft, ac: +(size.sqft / 43560).toFixed(1) };
  });
  return best;
}
// meters between two outlines ([lon, lat] points), 0 when they touch or overlap
function slGap(a, b) {
  const ll = (r) => r.map((p) => [p[1], p[0]]);
  const A = ll(a),
    B = ll(b);
  const inside = (p, r) => {
    let hit = false;
    for (let i = 1; i < r.length; i++) {
      const [y1, x1] = r[i - 1],
        [y2, x2] = r[i];
      if (y1 > p[0] !== y2 > p[0] && p[1] < ((x2 - x1) * (p[0] - y1)) / (y2 - y1) + x1) hit = !hit;
    }
    return hit;
  };
  if (inside(A[0], B) || inside(B[0], A)) return 0;
  let m = Infinity;
  [
    [A, B],
    [B, A],
  ].forEach(([p, q]) => p.forEach((x) => { for (let i = 1; i < q.length; i++) m = Math.min(m, cmpToSeg(x, q[i - 1], q[i])); }));
  return m;
}
const slOn = (w) => (w === 0 ? "no" : w && w.ft != null ? (w.ft <= SL_WET_FT ? "yes" : "no") : "");
const slWhat = (w) => (w && num(w.ac) >= SL_BIG_AC ? "lake" : "pond");
const slAcres = (w) => (num(w.ac) < 0.95 ? `${num(w.ac).toFixed(1)}-acre` : `${num(w.ac) < 10 ? +num(w.ac).toFixed(1) : Math.round(num(w.ac))}-acre`);

// ---------- reading the recorded sales ----------
const slKept = {}; // what was read in this session, by file
function slRead(file) {
  if (!slKept[file])
    slKept[file] = (async () => {
      let err;
      for (const u of SL_URLS) {
        try {
          const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
          const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
          const r = await fetch(u + file, ctl ? { signal: ctl.signal } : undefined);
          if (timer) clearTimeout(timer);
          if (!r.ok) throw new Error(`answered ${r.status}`);
          return await r.json();
        } catch (e) {
          err = e;
        }
      }
      delete slKept[file];
      throw err;
    })();
  return slKept[file];
}
// one row of a square, with names
function slSale(row, index) {
  const g = (k) => row[index.fields.indexOf(k)];
  const at = [g("lat"), g("lon")];
  const ft = num(g("water_ft"));
  const s = {
    id: `${g("address")}|${g("date")}`,
    address: g("address"),
    zip: g("zip") || "",
    at,
    price: num(g("price")),
    date: g("date"),
    dom: num(g("dom")),
    lot: num(g("lot")),
    sub: g("sub") || "",
    school: cmpSchool((index.schools || [])[g("school")] || ""),
    water: Number(g("water_ft")) >= 0 ? { ft, ac: num(g("water_acres")) } : 0,
    type: "sf",
    ...(slHouse(["year", "sqft", "lev1", "lev2", "half", "base", "base_fin", "gar_kind", "gar_sqft"].map(g)) || { year: 0, sqft: 0 }),
  };
  if (num(g("before_price"))) s.before = { price: num(g("before_price")), date: g("before_date") };
  if (num(g("resold_price"))) s.later = { price: num(g("resold_price")), date: g("resold_date") };
  return s;
}
// every recorded sale within so many miles, the nearest first
async function slNear(at, mi) {
  const index = await slRead("index.json");
  const dy = (mi * CMP_MILE) / 110574,
    dx = (mi * CMP_MILE) / (111320 * Math.cos((at[0] * Math.PI) / 180));
  const [ty, tx] = index.tile;
  const have = new Set(index.tiles);
  const want = [];
  for (let a = Math.floor((at[0] - dy) / ty); a <= Math.floor((at[0] + dy) / ty); a++) for (let b = Math.floor((at[1] - dx) / tx); b <= Math.floor((at[1] + dx) / tx); b++) if (have.has(`${a}_${b}`)) want.push(`${a}_${b}`);
  const rows = await Promise.all(want.map((k) => slRead(`t/${k}.json`)));
  const list = [];
  rows.forEach((v) =>
    v.forEach((r) => {
      const s = slSale(r, index);
      s.mi = cmpMiles(at, s.at);
      if (s.mi <= mi) list.push(s);
    }),
  );
  return { index, list: list.sort((a, b) => a.mi - b.mi) };
}
// { index, list } once read; off: not Marion County
function useSales(place) {
  const marion = !!place && place.st === "IN" && prUp(place.county) === "MARION" && !place.at[2];
  const key = marion ? place.at.slice(0, 2).join(",") : "";
  const [st, setSt] = useState({});
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!key) return;
    let stop = false;
    setSt({ key, busy: true });
    slNear(place.at, SL_WIDE_MI).then(
      (d) => !stop && setSt({ key, ...d }),
      () => !stop && setSt({ key, err: true }),
    );
    return () => {
      stop = true;
    };
  }, [key, again]);
  const mine = st.key === key ? st : {};
  return { off: !!place && !marion, busy: !!key && !mine.list && !mine.err, err: !!mine.err, index: mine.index || null, list: mine.list || null, retry: () => setAgain((n) => n + 1) };
}

// ---------- one house in two lists ----------
// "1230 South Pine Street, Indianapolis" and "1230 S Pine St" are one house; "1230 N Pine St" and "1230 Pine Ct" aren't
const SL_SUF = { STREET: "ST", AVENUE: "AVE", AV: "AVE", DRIVE: "DR", ROAD: "RD", LANE: "LN", COURT: "CT", CIRCLE: "CIR", PLACE: "PL", BOULEVARD: "BLVD", PARKWAY: "PKWY", TRAIL: "TRL", TERRACE: "TER", HIGHWAY: "HWY", SQUARE: "SQ", POINT: "PT", COVE: "CV", WAY: "WAY", RUN: "RUN", PIKE: "PIKE", CROSSING: "XING", PASS: "PASS", LOOP: "LOOP", TURN: "TURN" };
const SL_SUFS = new Set(Object.values(SL_SUF));
function slStreet(address) {
  const t = prUp(String(address || "").split(",")[0].replace(/[.#]/g, " ")).split(/\s+/).filter(Boolean);
  const no = /^\d+/.test(t[0] || "") ? t.shift().match(/^\d+/)[0] : "";
  let pre = "",
    suf = "";
  if (t.length > 1 && prDirs[t[0]]) pre = prDirs[t.shift()];
  if (t.length > 1 && prDirs[t[t.length - 1]]) pre = pre || prDirs[t[t.length - 1]];
  if (t.length > 1 && prDirs[t[t.length - 1]]) t.pop();
  if (t.length > 1) {
    const last = SL_SUF[t[t.length - 1]] || t[t.length - 1];
    if (SL_SUFS.has(last)) {
      suf = last;
      t.pop();
    }
  }
  return { no, pre, suf, name: t.map(prCore).join(" ") };
}
const slSame = (a, b) => !!a.no && a.no === b.no && !!a.name && a.name === b.name && (!a.pre || !b.pre || a.pre === b.pre) && (!a.suf || !b.suf || a.suf === b.suf);
// the recorded sale behind a comp: the same house, the nearest date (the state writes the closing, listings often the month)
function slMatch(c, list) {
  const k = slStreet(c.address);
  if (!k.no || !list) return null;
  const same = list.filter((s) => slSame(k, slStreet(s.address)));
  if (!same.length) return null;
  const t = (d) => (/^\d{4}-\d{2}/.test(d || "") ? Date.parse((d + "-15").slice(0, 10)) : 0);
  const days = (s) => (t(c.date) ? Math.abs(t(s.date) - t(c.date)) / 86400000 : 0);
  const s = same.sort((a, b) => days(a) - days(b))[0];
  const off = num(c.price) > 0 ? num(c.price) / s.price - 1 : 0;
  // far apart in time: another sale of the same house, which says nothing about this one
  return days(s) > 120 ? null : { s, same: num(c.price) > 0 && Math.abs(off) <= 0.02 };
}
// bought cheap and sold for much more within a year and a half: it was most likely fixed up in between
const slFlip = (c) => !!(c.before && num(c.price) >= num(c.before.price) * 1.35 && daysBetween(c.before.date, c.date) <= 550);

// ---------- rule 2: what the water is worth here ----------
const slMid = (v) => {
  const s = v.slice().sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};
// A price far above what its neighbors sold for at one size: the house was most likely rebuilt or extended since the
// county measured it in 2009, so its size can't be used.
const SL_ODD = 2.5;
const slRate = (v, k) => slMid(v.filter((s) => s.sqft).map((s) => slAt(s.price, s.sqft, 1400, k)));
const slOdd = (s, rate, k) => s.sqft > 0 && rate > 0 && slAt(s.price, s.sqft, 1400, k) > rate * SL_ODD;
// Houses on the water against houses that aren't, each at this house's size: the same subdivision first, a year back, then
// two, then three; then everything within half a mile. { where, months, on: [], off: [], diff, clear } — clear when the
// difference is bigger than what the spread of the prices would give by chance.
function slWaterTest(h, list, k, today) {
  const size = num(h.sqft) || slMid((list || []).filter((s) => s.sqft).map((s) => s.sqft));
  const ok = (list || []).filter((s) => s.price > 0 && s.sqft > 0 && !s.later && size > 0 && Math.abs(s.sqft / size - 1) <= 0.6).map((s) => ({ ...s, worth: slAt(s.price, s.sqft, size, k), on: slOn(s.water) === "yes", months: daysBetween(s.date, today) / 30.44 }));
  const sub = cmpSub(h.sub);
  const areas = [...(sub ? [["sub", ok.filter((s) => cmpSub(s.sub) === sub)]] : []), ["near", ok.filter((s) => s.mi <= CMP_MAX_MI)]];
  let best = null;
  for (const [where, w] of areas) {
    const rate = slRate(w, k);
    const v = w.filter((s) => !slOdd(s, rate, k));
    for (const months of [12, 24, 36]) {
      const now = v.filter((s) => s.months <= months + 0.1);
      const on = now.filter((s) => s.on),
        off = now.filter((s) => !s.on);
      const r = { where, months, on, off, size };
      if (on.length >= 3 && off.length >= 3) {
        const ln = (x) => x.map((s) => Math.log(s.worth));
        const vr = (x) => {
          const m = x.reduce((a, b) => a + b, 0) / x.length;
          return x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1) / x.length;
        };
        const a = ln(on),
          b = ln(off);
        const d = a.reduce((x, y) => x + y, 0) / a.length - b.reduce((x, y) => x + y, 0) / b.length;
        return { ...r, diff: Math.exp(d) - 1, clear: Math.abs(d) > 1.7 * Math.sqrt(vr(a) + vr(b)) };
      }
      if (!best || on.length > best.on.length) best = r;
    }
  }
  return best && best.on.length ? { ...best, diff: null, clear: false } : null;
}

// ---------- the recorded sales near this house, graded ----------
// rows: [{ s, g, worth }], the best matches first. One whose price can't fit its old size (slOdd) is shown without it. The house's own sales and the comps already added aren't in the list.
function slRows({ list, h, homeAt, homeOn, roads, address, comps, k }) {
  const size = num(h.sqft);
  const me = slStreet(address);
  const have = (comps || []).map((c) => slStreet(c.address));
  const near = (list || []).filter((s) => Math.round(s.mi * 10) / 10 <= CMP_MAX_MI && cmpMonths(s.date) <= CMP_MAX_MONTHS + 0.1 && !slSame(me, slStreet(s.address)));
  const rate = slRate(near, k);
  return near
    .filter((s) => !have.some((x) => slSame(x, slStreet(s.address))))
    .map((s) => {
      const odd = slOdd(s, rate, k);
      const c = odd ? { ...s, sqft: 0, year: 0, levels: "", base: "", fin: "", gar: "", garKind: "", odd: true } : { ...s };
      if (!s.sqft) c.newer = true;
      const x = { mi: s.mi, roads: !!roads, homeOn, between: roads ? cmpBetween(homeAt, s.at, roads) : [], on: roads ? cmpOnRoad(s.at, s.address, roads) : null };
      const g = cmpGrade(h, c, x);
      // without a size and a year little was checked, so it goes after the ones that were
      return { s: c, g, worth: slAt(c.price, c.sqft, size, k), rank: g.score - (c.sqft ? 0 : 30) };
    })
    .sort((a, b) => (a.g.v === "weak") - (b.g.v === "weak") || b.rank - a.rank || b.s.date.localeCompare(a.s.date));
}
// What a fixed-up house like this one sells for here. Most recorded sales weren't renovated, so the middle of them is too
// low: the weekly task checked where houses that were bought, fixed and sold landed among the similar sales around them
// (rules.fixed_up.at: a quarter of them below the first, half below the second, a quarter above the third).
const SL_FIXED = [0.55, 0.75, 0.89];
function slRange(rows, h, index) {
  const v = rows
    .filter((r) => r.g.v !== "weak" && r.worth > 0 && !r.s.later && Math.abs(r.s.sqft / num(h.sqft) - 1) <= 0.3 && !(num(h.year) && r.s.year && Math.abs(r.s.year - num(h.year)) > 25))
    .map((r) => r.worth)
    .sort((a, b) => a - b);
  if (v.length < 6) return null;
  const fx = (index && index.rules && index.rules.fixed_up) || null;
  const at = (q) => {
    const i = (v.length - 1) * q;
    return Math.round((v[Math.floor(i)] + (v[Math.ceil(i)] - v[Math.floor(i)]) * (i % 1)) / 1000) * 1000;
  };
  const [a, b, c] = (fx && fx.at) || SL_FIXED;
  return { n: v.length, lo: at(a), mid: at(b), hi: at(c), seen: fx ? fx.n : 0 };
}
const CMP_NONE = { beds: 0, baths: 0, url: "", note: "", style: "", cond: "" };
const slToComp = (s) => ({
  id: uid(),
  address: `${s.address}, Indianapolis, IN${s.zip ? ` ${s.zip}` : ""}`,
  price: s.price,
  date: s.date,
  ...CMP_NONE,
  sqft: s.sqft || 0,
  year: s.year || 0,
  type: "sf",
  levels: s.levels || "",
  base: s.base || "",
  fin: s.fin || "",
  gar: s.gar || "",
  garKind: s.garKind || "",
  lot: s.lot || 0,
  dom: s.dom || 0,
  sub: s.sub,
  src: "rec",
  ...(s.before ? { before: s.before } : {}),
  ...(s.later ? { later: s.later } : {}),
});
// what the house was bought for before, or resold for after: the sign of a flip
const slStory = (c) => (c.later ? `Resold ${fmtDate(c.later.date)} for ${fmt(num(c.later.price))}` : c.before ? `Bought ${fmtDate(c.before.date)} for ${fmt(num(c.before.price))}${slFlip(c) ? ", likely renovated" : ""}` : "");

const SL_FIRST = 8;
function RecordedSales({ sales, rows, k, h, onAdd }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(null);
  const ix = sales.index;
  const r = slRange(rows, h, ix);
  const old = ix && daysBetween(ix.made, todayISO()) > SL_OLD_DAYS;
  const shown = all ? rows : rows.slice(0, SL_FIRST);
  return (
    <section className="dcard cmp-rec">
      <div className="dcard-h">
        <Icon name="building" size={18} />
        Recorded sales within half a mile
        {sales.busy && <span className="dcard-r">Reading the county's sales…</span>}
        {sales.err && (
          <button className="link-btn dcard-r" onClick={sales.retry}>
            Try again
          </button>
        )}
        {ix && <span className="dcard-r">{`${cmpN(rows.length, "more sale", "more sales")} in the last 12 months`}</span>}
      </div>
      {sales.err && <div className="dcard-empty">The recorded sales didn't load.</div>}
      {ix && (
        <div className="cmp-rec-top">
          {r && (
            <p className="cmp-rec-r" title={r.seen ? `Measured on ${r.seen.toLocaleString("en-US")} houses in Marion County that were bought, fixed and sold within a year and a half, against the similar sales around each one` : undefined}>
              {"Fixed up, this house would likely sell for about "}
              <b>{fmt(r.mid)}</b>
              {`. Half of fixed-up houses land between ${fmt(r.lo)} and ${fmt(r.hi)} by the ${r.n} similar sales here.`}
            </p>
          )}
          <p className="cmp-hint">
            {`Every house sale the state recorded, up to ${fmtDate(ix.last)}. Beds, baths, style and condition aren't in it, so open the house on Zillow before you count on it. Size, levels, basement and garage are from the county's 2009 records.`}
            {old && <b>{` The weekly update hasn't run since ${fmtDate(ix.made)}.`}</b>}
          </p>
        </div>
      )}
      {ix && rows.length === 0 && <div className="dcard-empty">No other house sale was recorded within half a mile in the last 12 months.</div>}
      {shown.length > 0 && (
        <div className="dt-wrap flush">
          <table className="dt cmp-t">
            <thead>
              <tr>
                <th>House</th>
                <th>Match</th>
                <th className="num">Distance</th>
                <th className="num">Sold</th>
                <th className="num">Size</th>
                <th className="num">At this house's size</th>
                <th aria-label="Add to the comps" />
              </tr>
            </thead>
            <tbody>
              {shown.map(({ s, g, worth }) => (
                <React.Fragment key={s.id}>
                  <tr className={(g.v === "weak" ? "cmp-off" : "") + (open === s.id ? " cmp-open" : "")} data-sale={s.id}>
                    <td className="cmp-house">
                      <a href={cmpUrl({ address: `${s.address}, Indianapolis, IN ${s.zip}` })} target="_blank" rel="noopener noreferrer">
                        {s.address}
                      </a>
                      {g.why.length > 0 && <div className="cmp-why">{g.why.slice(0, 3).join(" · ")}</div>}
                      {(slStory(s) || s.odd || s.newer) && (
                        <div className="cmp-sub">
                          {slStory(s) && <span className={slFlip(s) ? "cmp-flip" : ""}>{slStory(s)}</span>}
                          {s.newer && <span>Not in the county's 2009 records, so it was likely built later</span>}
                          {s.odd && <span>The price doesn't fit its 2009 size, so it was likely rebuilt or extended</span>}
                        </div>
                      )}
                    </td>
                    <td>
                      <button className={"cmp-v " + g.v} onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id} aria-label={`${CMP_V[g.v]} match, all checks of ${s.address}`}>
                        {CMP_V[g.v]}
                        <Icon name="chevron" size={12} stroke={2.4} style={{ transform: open === s.id ? "rotate(90deg)" : "none" }} />
                      </button>
                      <span className="cmp-kn">{`${g.known} of ${g.total} checked`}</span>
                    </td>
                    <td className="num">{cmpMi(s.mi)}</td>
                    <td className="num">
                      <b>{fmt(s.price)}</b>
                      <span>{cmpDate(s.date)}</span>
                    </td>
                    <td className="num">
                      <b>{s.sqft ? `${s.sqft.toLocaleString("en-US")} sq ft` : "—"}</b>
                      <span>{[s.sqft ? `${fmt(s.price / s.sqft)} per sq ft` : "", s.year ? `built ${s.year}` : ""].filter(Boolean).join(", ")}</span>
                    </td>
                    <td className="num">
                      <b>{worth ? fmt(Math.round(worth / 1000) * 1000) : "—"}</b>
                    </td>
                    <td className="num cmp-acts">
                      <button className="cmp-add" onClick={() => onAdd(slToComp(s))} aria-label={`Add ${s.address} to the comps`}>
                        <Icon name="plus" size={13} /> Add
                      </button>
                    </td>
                  </tr>
                  {open === s.id && (
                    <tr className="cmp-ckr">
                      <td colSpan={7}>
                        <CompChecks g={g} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > SL_FIRST && (
        <button className="link-btn cmp-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}

// ---------- what the water is worth, on the sales themselves ----------
// Shown when this house, a comp or a recorded sale near it is on the water.
function WaterCheck({ h, sales, k, wetComps }) {
  const t = useMemo(() => slWaterTest(h, sales.list, k, todayISO()), [h.sqft, h.sub, sales.list, k]);
  const mine = slOn(h.water);
  if (!sales.list || (mine !== "yes" && !wetComps && !(t && t.on.some((s) => s.mi <= CMP_MAX_MI)))) return null;
  const pct = (d) => `${Math.abs(Math.round(d * 100))}%`;
  const where = t ? (t.where === "sub" ? `In ${h.sub}` : "Within half a mile") : "";
  const time = t ? (t.months === 12 ? "in the last year" : `in the last ${t.months / 12} years`) : "";
  const rule = (sales.index.rules || {}).water || {};
  const small = rule["1_to_5_acres"],
    big = rule.over_5_acres;
  const col = (title, v) => (
    <div>
      <h4>{`${title} (${v.length})`}</h4>
      <ul>
        {v
          .slice()
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 6)
          .map((s) => (
            <li key={s.id}>
              <a href={cmpUrl({ address: `${s.address}, Indianapolis, IN ${s.zip}` })} target="_blank" rel="noopener noreferrer">
                {s.address}
              </a>
              <span>{`${fmt(s.price)}, ${cmpDate(s.date)}, ${s.sqft.toLocaleString("en-US")} sq ft`}</span>
              <b>{fmt(Math.round(s.worth / 1000) * 1000)}</b>
            </li>
          ))}
      </ul>
    </div>
  );
  const enough = t && t.diff != null;
  return (
    <section className="dcard cmp-water">
      <div className="dcard-h">
        <Icon name="wave" size={18} />
        Is the water worth more here?
      </div>
      <div className="dcard-b">
        <p className="cmp-water-a">
          {!t
            ? "No house on the water was sold here in the last three years, so there's nothing to compare."
            : !enough
              ? `${where}, too few sales to tell: ${t.on.length} on the water and ${t.off.length} not, even going back ${t.months / 12} ${t.months === 12 ? "year" : "years"}.`
              : t.clear
                ? `${where}, houses on the water sold for about ${pct(t.diff)} ${t.diff > 0 ? "more" : "less"} at the same size ${time}.`
                : `${where}, no clear difference ${time}${Math.abs(t.diff) >= 0.01 ? `: ${pct(t.diff)} ${t.diff > 0 ? "more" : "less"} on the water, which is within the usual spread of prices` : ""}.`}
        </p>
        {enough && (
          <div className="cmp-water-g">
            {col("On the water", t.on)}
            {col("Not on the water", t.off)}
          </div>
        )}
        <p className="cmp-hint">
          {enough && "The price on the right is each sale moved to this house's size. "}
          {small && big && `Across Marion County: ${Math.abs(small[0]) <= small[1] ? "ponds up to 5 acres made no clear difference" : `ponds of 1 to 5 acres added about ${pct(small[0])}`}, lakes over 5 acres added about ${pct(big[0])}.`}
        </p>
      </div>
    </section>
  );
}
