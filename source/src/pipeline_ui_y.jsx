// ============================================================================
// v135 — The sales the state recorded, and Arie's two rules about price.
// Once a week a task on GitHub (sales/update.py) reads Indiana's sales disclosure file for Marion, Hamilton, Hendricks and
// Johnson counties (v136) and writes every house sale of the last three years, by map square and without names, into the
// branch "sales-data". Here the squares
// around the house are read, and each sale goes through the same checks as a comp.
// Rule 1: the smaller the house, the more it sells for per square foot (very likely, not always). So a comp's price is
// moved to this house's size before it says anything about this house.
// Rule 2: a house on a small lake may be worth more, so it's checked: houses on the water against houses that aren't, in
// the same subdivision, going further back when a year has too few.
// ============================================================================
const SL_URLS = ["https://raw.githubusercontent.com/ariebitton-sys/deal-breaker/{b}/", "https://cdn.jsdelivr.net/gh/ariebitton-sys/deal-breaker@{b}/"];
const SL_COUNTIES = ["Marion", "Hamilton", "Hendricks", "Johnson"];
const slCovered = (p) => !!p && p.st === "IN" && SL_COUNTIES.some((c) => prUp(c) === prUp(p.county));
const SL_HAM = "https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoParcelsPublic/MapServer/0";
const SL_ADDR = "https://gisdata.in.gov/server/rest/services/Hosted/Address_Points_of_Indiana_Current/FeatureServer/0";
const SL_PARCELS = "https://gisdata.in.gov/server/rest/services/Hosted/Parcel_Boundaries_of_Indiana_Current/FeatureServer/0";
const SL_HOUSES = "https://gis.indy.gov/server/rest/services/MapIndy/IndyBrownfields/MapServer/31";
// each county's own map of its ponds and lakes, and the state's copy of the national one where there is none (it misses some
// small ponds): [layer, which shapes]
const SL_LAKES = {
  MARION: [["https://gis.indy.gov/server/rest/services/OpenData/OpenData_Hydro/MapServer/1", ""]],
  HAMILTON: [["https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoHydro/FeatureServer/14", "FCode=39000"], ["https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoHydro/FeatureServer/16", ""]],
  other: [["https://gisdata.in.gov/server/rest/services/Hosted/NHD_Local_Resolution/FeatureServer/1", "ftype IN (390,436)"]],
};
const SL_WET_FT = 50; // a lot this close to the water is on it: past that the count falls to what chance gives
const SL_BIG_AC = 5; // a lake, not a pond
const SL_WIDE_MI = 1; // how far the sales are read: half a mile for comps, a mile for the water in the same subdivision
const SL_OLD_DAYS = 24; // the weekly task missed a few weeks
// a house 10% bigger sells for this much times 10% more (measured by the weekly task; this is for when it can't be read)
const SL_SIZE = 0.4;
// What the weekly task measured, in this county when it has enough sales, else in Marion County: { v, county }
function slRule(index, county, key) {
  if (!index) return null;
  const mine = index.info && index.info[county] && index.info[county].rules;
  const enough = mine && mine[key] && (key === "fixed_up" ? mine[key].n >= 100 : mine.n >= 1500) && (key !== "water" || (mine.water["1_to_5_acres"] && mine.water.over_5_acres));
  if (enough) return { v: mine[key], county };
  return index.rules && index.rules[key] != null ? { v: index.rules[key], county: "Marion" } : null;
}
function slSize(index, county) {
  const r = slRule(index, county, "size");
  const k = r ? Number(r.v) : 0;
  return k > 0.2 && k < 0.9 ? k : SL_SIZE;
}
// what a house that sold for price at sqft would sell for at another size
const slAt = (price, sqft, to, k) => (num(price) > 0 && num(sqft) > 0 && num(to) > 0 ? num(price) * Math.pow(num(to) / num(sqft), k) : 0);

// ---------- the county's house record, in the app's words ----------
// a: [year, living area, first level, upper levels, finished half story or attic, basement, finished basement, garage kind,
// garage area, source]. Source 0: Marion County, June 2009. 1: Hamilton County, current. 2: the National Structure Inventory
// (Army Corps of Engineers): the year is the middle of the block's, and a house with a basement can have some of it in its
// area. In 1 and 2 the garage isn't known, and the basement is -1 for yes, 0 for none, -2 for not known.
const SL_SRC = ["2009 record", "county record", "federal list"];
function slHouse(a) {
  if (!a || !num(a[1])) return null;
  const [year, sqft, l1, l2, half, base, fin, gk, ga, src] = a.map((v, i) => (i === 7 ? v || "" : Number(v) || 0));
  const out = { year, sqft, levels: String((l2 > 0 ? 2 : 1) + (half > 0 ? 0.5 : 0)), src: src || 0 };
  if (src) {
    if (base > -2) out.base = base ? "yes" : "none";
    if (src === 2 && year) out.yearAbout = true;
    if (src === 2 && base) out.sqftBase = true;
    return out;
  }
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
async function slWater(at, rings, county) {
  const lot = (rings || []).slice().sort((a, b) => b.length - a.length)[0];
  if (!lot) return 0;
  const layers = SL_LAKES[prUp(county)] || SL_LAKES.other;
  const q = { ...cmpPt(at), distance: "200", units: "esriSRUnit_Meter", returnGeometry: "true", outSR: "4326", geometryPrecision: "6", maxAllowableOffset: "0.00001", outFields: "OBJECTID" };
  const fs = (await Promise.all(layers.map(([u, where]) => prFeatures(u, where ? { ...q, where, ...(/^ftype/.test(where) ? { outFields: "ftype" } : {}) } : q)))).flat();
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
// ---------- a house in Hamilton, Hendricks or Johnson County ----------
// The house that stands on a lot, from the federal inventory kept in the branch "house-data" (sales/houses.py), by map square
async function slStructure(at, ring) {
  const ix = await slRead("index.json", "house-data");
  // a lot on the line between two squares: both are read
  const ks = [...new Set([at, ...ring.map((q) => [q[1], q[0]])].map((q) => `${Math.floor(q[0] / ix.tile[0])}_${Math.floor(q[1] / ix.tile[1])}`))].filter((k) => ix.tiles.includes(k)).slice(0, 4);
  const rows = (await Promise.all(ks.map((k) => slRead(`h/${k}.json`, "house-data")))).flat();
  const on = rows.filter((r) => slInside([r[0], r[1]], ring)).sort((a, b) => b[2] - a[2])[0];
  if (!on) return null;
  const [, , q, lev, base, yr] = on;
  const up = lev >= 2 ? Math.round(q / 2) : 0;
  return [yr, q, q - up, up, 0, base ? -1 : 0, 0, "", 0, 2];
}
// p: the geocoder's answer, completed here with the lot, the subdivision, the house and the water. Hamilton has its own
// parcel map; in the other two the state's address point leads to the lot. Hamilton's server is down now and then: then the
// state's maps are used there too, and the county's is asked again next time (part).
const SL_WAIT = 9000;
const slSoon = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("too slow")), SL_WAIT))]);
async function slPlace(p, x) {
  const shape = { returnGeometry: "true", outSR: "4326", geometryPrecision: "6" };
  const ham = prUp(p.county) === "HAMILTON";
  let f = null;
  let down = false;
  if (ham) {
    const ok = (g) => x.zipOk(g.attributes.LOCZIP) && x.is(g.attributes.LOCADDRESS || prJoin(x.num, g.attributes.LOCSTRDIR, g.attributes.LOCSTRNAME));
    const all = await slSoon(prFeatures(SL_HAM, { ...shape, where: `LOCHSENUMR='${prSql(x.num)}' AND UPPER(LOCSTRNAME) LIKE '${prSql(x.like)}'`, outFields: "LOCADDRESS,LOCSTRDIR,LOCSTRNAME,LOCZIP,SUBDIVNAME,PROPCLASS,sq_ft_res,year_built,num_floors" })).catch(() => null);
    // two parcels under one address: the one with the house
    if (all) f = all.filter(ok).sort((a, b) => num(b.attributes.sq_ft_res) - num(a.attributes.sq_ft_res))[0];
    else down = true;
  }
  if (!ham || down) {
    const pt = (await prFeatures(SL_ADDR, { ...cmpPt(p.at), distance: "900", units: "esriSRUnit_Meter", where: `geohousenum='${prSql(x.num)}'`, outFields: "geofulladdress,geohousenum,geopredir,geostreetname,geostreettype,geosufdir,state_parcel_id" })).find((g) => {
      const r = g.attributes || {};
      return r.state_parcel_id && x.is(r.geofulladdress || prJoin(x.num, r.geopredir, r.geostreetname, r.geostreettype, r.geosufdir));
    });
    if (pt) f = (await prFeatures(SL_PARCELS, { ...shape, where: `state_parcel_id='${prSql(pt.attributes.state_parcel_id)}'`, outFields: "dlgf_prop_class_code" }))[0] || null;
    // no address point for it: the lot under the geocoder's answer, when its own address says it is the one
    if (!f) f = (await prFeatures(SL_PARCELS, { ...shape, ...cmpPt(p.at), distance: "60", units: "esriSRUnit_Meter", outFields: "prop_add,dlgf_prop_class_code" })).find((g) => x.is(g.attributes.prop_add));
  }
  const rings = f && f.geometry && f.geometry.rings;
  const lot = cmpLot(rings);
  if (down) p.part = 1;
  if (!lot) return p;
  const r = f.attributes || {};
  p.at = lot.at;
  p.lot = lot.sqft;
  p.cls = String(r.PROPCLASS || r.dlgf_prop_class_code || "");
  if (r.SUBDIVNAME) p.sub = prTitle(cmpSub(r.SUBDIVNAME));
  const ring = rings.slice().sort((a, b) => b.length - a.length)[0];
  const lakes = async () => {
    if (ham && !down)
      try {
        return await slSoon(slWater(p.at, rings, p.county));
      } catch (e) {
        p.part = 1;
      }
    return slWater(p.at, rings, "").catch(() => undefined);
  };
  const [n, water] = await Promise.all([slStructure(p.at, ring).catch(() => undefined), lakes()]);
  const q = num(r.sq_ft_res);
  if (q >= 300) {
    const lev = parseFloat(String(r.num_floors || "")) || 1;
    const half = lev % 1 ? Math.round(q / 3) : 0;
    const up = lev >= 2 ? Math.round((q - half) / 2) : 0;
    p.house = slHouse([num(r.year_built), q, q - half - up, up, half, n ? n[5] : -2, 0, "", 0, 1]);
  } else if (n) p.house = slHouse(n);
  if (water !== undefined) p.water = water;
  if (n === undefined || water === undefined) p.part = 1;
  return p;
}
const slInside = (p, ring) => {
  let hit = false;
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1],
      [x2, y2] = ring[i];
    if (y1 > p[0] !== y2 > p[0] && p[1] < ((x2 - x1) * (p[0] - y1)) / (y2 - y1) + x1) hit = !hit;
  }
  return hit;
};
const slOn = (w) => (w === 0 ? "no" : w && w.ft != null ? (w.ft <= SL_WET_FT ? "yes" : "no") : "");
const slWhat = (w) => (w && num(w.ac) >= SL_BIG_AC ? "lake" : "pond");
const slAcres = (w) => (num(w.ac) < 0.95 ? `${num(w.ac).toFixed(1)}-acre` : `${num(w.ac) < 10 ? +num(w.ac).toFixed(1) : Math.round(num(w.ac))}-acre`);

// ---------- reading the recorded sales ----------
const slKept = {}; // what was read in this session, by file
function slRead(file, branch = "sales-data") {
  const key = `${branch}/${file}`;
  if (!slKept[key])
    slKept[key] = (async () => {
      let err;
      for (const u of SL_URLS) {
        try {
          const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
          const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
          const r = await fetch(u.replace("{b}", branch) + file, ctl ? { signal: ctl.signal } : undefined);
          if (timer) clearTimeout(timer);
          if (!r.ok) throw new Error(`answered ${r.status}`);
          return await r.json();
        } catch (e) {
          err = e;
        }
      }
      delete slKept[key];
      throw err;
    })();
  return slKept[key];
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
    city: (index.zips || {})[g("zip")] || "Indianapolis",
    county: (index.counties || ["Marion"])[g("county") || 0] || "",
    at,
    price: num(g("price")),
    date: g("date"),
    dom: num(g("dom")),
    lot: num(g("lot")),
    sub: g("sub") || "",
    school: cmpSchool((index.schools || [])[g("school")] || ""),
    water: Number(g("water_ft")) >= 0 ? { ft, ac: num(g("water_acres")) } : 0,
    type: "sf",
    ...(slHouse(["year", "sqft", "lev1", "lev2", "half", "base", "base_fin", "gar_kind", "gar_sqft", "src"].map(g)) || { year: 0, sqft: 0 }),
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
function slAddr(s) {
  return `${s.address}, ${s.city || "Indianapolis"}, IN${s.zip ? ` ${s.zip}` : ""}`;
}
// { index, list } once read; off: not one of the four counties
function useSales(place) {
  const here = slCovered(place) && !place.at[2];
  const key = here ? place.at.slice(0, 2).join(",") : "";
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
  return { off: !!place && !here, busy: !!key && !mine.list && !mine.err, err: !!mine.err, index: mine.index || null, county: here ? SL_COUNTIES.find((c) => prUp(c) === prUp(place.county)) : "", list: mine.list || null, retry: () => setAgain((n) => n + 1) };
}

// ---------- one house written in two ways ----------
// "1230 South Pine Street, Indianapolis" and "1230 S Pine St" are one house; "1230 N Pine St", "1230 Pine Ct" and
// "1230 Pine St Apt 2" aren't. v154: the directions, the street types, Saint and St are put in one form wherever they
// stand: "12 Meadow Creek East Blvd" and "12 Meadow Creek E Blvd", "100 Kessler Blvd East Dr" and the state's
// "100 KESSLER BLVD EDR", "100 Timberlake Blvd" and the county's "100 TIMBER LAKE BLVD".
const SL_SUF = {
  STREET: "ST", STR: "ST", AVENUE: "AVE", AV: "AVE", DRIVE: "DR", DRV: "DR", ROAD: "RD", LANE: "LN", COURT: "CT", CRT: "CT", CIRCLE: "CIR", CIRC: "CIR", PLACE: "PL",
  BOULEVARD: "BLVD", BLV: "BLVD", PARKWAY: "PKWY", PKY: "PKWY", TRAIL: "TRL", TR: "TRL", TERRACE: "TER", TERR: "TER", HIGHWAY: "HWY", SQUARE: "SQ", POINT: "PT", POINTE: "PT", COVE: "CV",
  WAY: "WAY", WY: "WAY", RUN: "RUN", PIKE: "PIKE", CROSSING: "XING", PASS: "PASS", LOOP: "LOOP", TURN: "TURN", TRACE: "TRCE", BEND: "BND", RIDGE: "RDG", RDGE: "RDG", ROW: "ROW", WALK: "WALK",
  PLAZA: "PLZ", COMMONS: "CMNS", MANOR: "MNR", GLEN: "GLN", OVERLOOK: "OVLK", LANDING: "LNDG", CHASE: "CHSE", CRESCENT: "CRES", KNOLL: "KNL", VIEW: "VW", GREEN: "GRN", PATH: "PATH",
};
const SL_SUFS = new Set(Object.values(SL_SUF));
const SL_WORD = { SAINT: "ST", MOUNT: "MT", FORT: "FT", DOCTOR: "DR", JUNIOR: "JR", FIRST: "1", SECOND: "2", THIRD: "3", FOURTH: "4", FIFTH: "5", SIXTH: "6", SEVENTH: "7", EIGHTH: "8", NINTH: "9", TENTH: "10" };
const SL_UNIT = /^(?:APT|APARTMENT|UNIT|STE|SUITE|LOT)$/;
// → { no, pre, post, suf, unit, words, name }; name: the street's own name without spaces, for comparing
function slStreet(address) {
  const [first, next] = String(address || "").split(",");
  // "123 Main St, Apt 4, Cleveland"
  const own = next && /^\s*(?:#|(?:apt|apartment|unit|suite|ste)\b)/i.test(next) ? `${first} ${next}` : first;
  let t = prUp(own.replace(/\./g, " ").replace(/#/g, " UNIT ")).split(/\s+/).filter(Boolean);
  let no = "",
    unit = "";
  const n = (t[0] || "").match(/^(\d+)(?:-\d+)?([A-Z]?)$/);
  if (n) {
    no = n[1];
    unit = n[2];
    t.shift();
    if (/^\d\/\d$/.test(t[0] || "")) unit = t.shift();
  }
  const u = t.findIndex((w, i) => i > 0 && SL_UNIT.test(w) && /^(?:UNIT|\d+[A-Z]?|[A-Z]\d*)$/.test(t[i + 1] || ""));
  if (u > 0) {
    const rest = t.slice(u).filter((w) => !SL_UNIT.test(w));
    unit = (rest[0] || "") + (rest.length === 2 && /^(?:[A-Z]|\d{1,3})$/.test(rest[1]) ? rest[1] : "");
    t = t.slice(0, u);
  }
  const dir = (w) => prDirs[w] || "";
  const type = (w) => SL_SUF[w] || (SL_SUFS.has(w) ? w : "");
  const last = () => t[t.length - 1] || "";
  // the city written on without a comma: "17 Sample Ct Indianapolis, IN 46234", "3456 W 56 ST  CLEVELAND 44102"
  if (next === undefined || /^\s*[A-Za-z]{2}\s*(?:\d{5}(?:-\d{4})?)?\s*$/.test(next)) {
    if (t.length > 3 && /^\d{5}(?:-\d{4})?$/.test(last())) t.pop();
    if (t.length > 3 && /^(?:OH|IN)$/.test(last())) t.pop();
    if (t.length > 2 && !type(last()) && !dir(last()) && !SL_UNIT.test(last()) && !/\d|^[NSEW](?:DR|LN)$/.test(last())) {
      let i = t.length - 2;
      while (i > 0 && !type(t[i])) i--;
      if (i > 0 && t.slice(0, i).some((w) => !dir(w))) t = t.slice(0, i + 1);
    }
  }
  // Indianapolis's "EDR" is "East Dr"
  const glued = last().match(/^([NSEW])(DR|LN)$/);
  if (glued && t.length > 1) t.splice(-1, 1, glued[1], glued[2]);
  let pre = "",
    post = "",
    suf = "";
  // "North St" is a street called North, not a street with a direction
  if (dir(t[0]) && t.length > 1 && !(t.length === 2 && type(t[1]))) pre = dir(t.shift());
  if (t.length > 1 && dir(last())) post = dir(t.pop());
  if (t.length > 1 && type(last())) suf = type(t.pop());
  if (!post && suf && t.length > 1 && dir(last())) post = dir(t.pop());
  const words = t.map((w) => dir(w) || SL_WORD[w] || type(w) || prCore(w));
  return { no, pre, post, suf, unit, words, name: words.join("") };
}
// v154: with a direction on one side only they can be one house; two that both have one have to agree
function slSame(a, b) {
  if (!a.no || a.no !== b.no || !a.name || a.name !== b.name || (a.unit || "") !== (b.unit || "")) return false;
  if (a.suf && b.suf && a.suf !== b.suf) return false;
  const [x, y] = [a, b].map((s) => [s.pre, s.post].filter(Boolean)).sort((p, q) => p.length - q.length);
  return x.length === 2 ? a.pre === b.pre && a.post === b.post : x.every((d) => y.includes(d));
}
// two whole addresses of one house: the same street and unit, and the same zip (without one, the same city)
const slZip = (t) => (String(t || "").match(/\b(\d{5})(?:-\d{4})?\W*$/) || ["", ""])[1];
// (v158: a state isn't a city: "1712 Marigold Ave, IN", "Indianapolis Indiana")
const slCity = (t) =>
  prUp(String(t || "").split(",")[1])
    .replace(/\s*\d{5}.*$/, "")
    .replace(/(^|\s+)(?:IN|INDIANA|OH|OHIO)\W*$/, "")
    .trim();
function slSameAt(a, b) {
  if (!slSame(slStreet(a), slStreet(b))) return false;
  if (slZip(a) && slZip(b)) return slZip(a) === slZip(b);
  return !slCity(a) || !slCity(b) || slCity(a) === slCity(b);
}
// is this text the address of that house? The text can go on without a comma: "3456 W 56 ST  CLEVELAND 44102"
function slIs(text, want) {
  if (!want || !want.no || !want.name) return false;
  const all = String(text || "");
  if (slSame(slStreet(all), want)) return true;
  const t = prUp(all.split(",")[0]).split(/\s+/);
  const isType = (w) => !!SL_SUF[w] || SL_SUFS.has(w);
  for (let i = 2; i <= t.length; i++) {
    const s = slStreet(t.slice(0, i).join(" "));
    // the street goes on: a unit, or a street type further on ("77 CEDAR CREEK LN" isn't 77 Cedar)
    if (SL_UNIT.test(t[i] || "") || SL_UNIT.test(t[i - 1]) || /^#/.test(t[i] || "") || (!s.suf && (want.suf || t.slice(i).some(isType)))) continue;
    if (slSame(s.unit ? s : { ...s, unit: want.unit }, want)) return true;
  }
  return false;
}
// v154: the same sale, twice in the list: the same house, or the same number, price, size and month under a street
// written in a way that can't be compared
function slTwice(a, b) {
  const x = slStreet(a.address),
    y = slStreet(b.address);
  const t = (d) => (/^\d{4}-\d{2}/.test(d || "") ? Date.parse((d + "-15").slice(0, 10)) : 0);
  const days = t(a.date) && t(b.date) ? Math.abs(t(a.date) - t(b.date)) / 86400000 : 0;
  if (slSame(x, y)) return days <= 120;
  const near = (p, q, by) => num(p) > 0 && num(q) > 0 && Math.abs(num(p) / num(q) - 1) <= by;
  return !!x.no && x.no === y.no && days <= 45 && near(a.price, b.price, 0.005) && near(a.sqft, b.sqft, 0.03);
}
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
// rows: [{ s, g, worth, mine }], the best matches first. One whose price can't fit its old size (slOdd) is shown without it.
// The house's own sales aren't in it. mine: it's in the comps already, so it isn't offered again; v154: it still counts in
// the estimate by the recorded sales (each comp that was added used to move that estimate).
function slRows({ list, h, homeAt, homeOn, roads, some, address, comps, k, months = CMP_MAX_MONTHS }) {
  const size = num(h.sqft);
  const me = slStreet(address);
  const have = (comps || []).map((c) => [c, slStreet(c.address)]);
  const near = (list || []).filter((s) => Math.round(s.mi * 10) / 10 <= CMP_MAX_MI && cmpMonths(s.date) <= months + 0.1 && !slSame(me, slStreet(s.address)));
  const rate = slRate(near, k);
  return near
    .map((s) => {
      const mine = have.some(([c, k]) => slSame(k, slStreet(s.address)) || slTwice(c, s));
      const odd = slOdd(s, rate, k);
      const c = odd ? { ...s, sqft: 0, year: 0, levels: "", base: "", fin: "", gar: "", garKind: "", odd: true } : { ...s };
      if (!s.sqft) c.newer = true;
      const x = { mi: s.mi, roads: !!roads, some, homeOn, between: roads ? cmpBetween(homeAt, s.at, roads) : [], on: roads ? cmpOnRoad(s.at, s.address, roads) : null };
      const g = cmpGrade(h, c, x);
      // without a size and a year little was checked, so it goes after the ones that were
      return { s: c, g, worth: slAt(c.price, c.sqft, size, k), rank: g.score - (c.sqft ? 0 : 30), mine };
    })
    .sort((a, b) => (a.g.v === "weak") - (b.g.v === "weak") || b.rank - a.rank || b.s.date.localeCompare(a.s.date));
}
// What a fixed-up house like this one sells for here. Most recorded sales weren't renovated, so the middle of them is too
// low: the weekly task checked where houses that were bought, fixed and sold landed among the similar sales around them
// (rules.fixed_up.at: a quarter of them below the first, half below the second, a quarter above the third).
const SL_FIXED = [0.55, 0.75, 0.89];
function slRange(rows, h, index, county) {
  // outside the rules only by its date: it counts when a year has too few sales and two are read
  const fits = (g) => g.v !== "weak" || (g.items && g.items.some((i) => i.k === "date" && i.s === "bad") && !g.items.some((i) => i.k !== "date" && i.s === "bad") && g.score + 30 >= 55);
  // the federal list can count a basement in the size, so there houses with one are compared only with houses with one
  const base = (s) => s.src !== 2 || !h.base || !s.base || (s.base === "none") === (h.base === "none");
  const v = rows
    .filter((r) => fits(r.g) && base(r.s) && r.worth > 0 && !r.s.later && Math.abs(r.s.sqft / num(h.sqft) - 1) <= 0.3 && !(Math.abs(cmpYears(h, r.s) || 0) > 25))
    .map((r) => r.worth)
    .sort((a, b) => a - b);
  if (v.length < 6) return null;
  const rule = slRule(index, county, "fixed_up");
  const fx = rule && rule.v;
  const at = (q) => {
    const i = (v.length - 1) * q;
    return Math.round((v[Math.floor(i)] + (v[Math.ceil(i)] - v[Math.floor(i)]) * (i % 1)) / 1000) * 1000;
  };
  const [a, b, c] = (fx && fx.at) || SL_FIXED;
  return { n: v.length, lo: at(a), mid: at(b), hi: at(c), seen: fx ? fx.n : 0, county: rule ? rule.county : "" };
}
const CMP_NONE = { beds: 0, baths: 0, url: "", note: "", style: "", cond: "" };
function slToComp(s) {
  return {
    id: uid(),
    address: slAddr(s),
    price: s.price,
    date: s.date,
    ...CMP_NONE,
    sqft: s.sqft || 0,
    year: s.yearAbout ? 0 : s.year || 0, // a year known only about isn't saved as the house's own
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
  };
}
// what the house was bought for before, or resold for after: the sign of a flip
const slStory = (c) => (c.later ? `Resold ${fmtDate(c.later.date)} for ${fmt(num(c.later.price))}` : c.before ? `Bought ${fmtDate(c.before.date)} for ${fmt(num(c.before.price))}${slFlip(c) ? ", likely renovated" : ""}` : "");

// the subdivision of a house the maps don't name one for: what the nearest recorded sales around it agree on
function slSubNear(list) {
  const near = (list || []).filter((s) => s.sub && s.mi <= 0.12).sort((a, b) => a.mi - b.mi).slice(0, 5);
  const by = {};
  near.forEach((s) => (by[cmpSub(s.sub)] = (by[cmpSub(s.sub)] || 0) + 1));
  const top = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
  return top && by[top] >= 2 && by[top] >= near.length * 0.6 ? near.find((s) => cmpSub(s.sub) === top).sub : "";
}
const SL_FROM = {
  Marion: "Size, levels, basement and garage are mostly from the county's 2009 records.",
  Hamilton: "Size, year and levels are from the county's records. Garages aren't in them.",
  other: "Size, levels and basement are from a federal list of houses, and the year is the middle of its block. Garages aren't in it, and the size of a house with a basement can include some of it.",
};
const SL_FIRST = 8;
function RecordedSales({ sales, rows, older, list, two, k, h, onAdd }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(null);
  const ix = sales.index;
  const one = slRange(rows, h, ix, sales.county);
  const r = one || slRange(older || [], h, ix, sales.county);
  const info = (ix && ix.info && ix.info[sales.county]) || {};
  const part = info.share > 0 && info.share < 0.75 ? Math.max(1, Math.round(info.share * 10)) : 0;
  const old = ix && daysBetween(ix.made, todayISO()) > SL_OLD_DAYS;
  const fresh = rows.filter((x) => !x.mine).length;
  const added = (one ? rows : older || []).some((x) => x.mine);
  const shown = all ? list : list.slice(0, SL_FIRST);
  return (
    <section className="dcard cmp-rec">
      <div className="dcard-h">
        <Icon name="building" size={18} />
        Other recorded sales nearby
        {sales.busy && <span className="dcard-r">Reading the county's sales…</span>}
        {sales.err && (
          <button className="link-btn dcard-r" onClick={sales.retry}>
            Try again
          </button>
        )}
        {ix && <span className="dcard-r">{two ? `${fresh ? `Only ${cmpN(fresh, "sale", "sales")}` : "No sales"} in the last 12 months, so here are ${list.length} of the last 2 years` : `${cmpN(fresh, "sale", "sales")} to add, last 12 months`}</span>}
      </div>
      {sales.err && <div className="dcard-empty">The recorded sales didn't load.</div>}
      {ix && (
        <div className="cmp-rec-top">
          <p className="cmp-rec-r">
            {r ? (
              <React.Fragment>
                {`The ${r.n} sales here that are like this house${added ? ", with the ones already in your comps" : ""}${one ? (added ? "," : "") : `${added ? " and" : ","} from the last two years because one year has too few,`} make the estimate `}
                <b>Value from the state's recorded sales</b>
                {` above: a fixed-up house like this one would likely sell for about ${fmt(r.mid)}, and half land between ${fmt(r.lo)} and ${fmt(r.hi)}. `}
              </React.Fragment>
            ) : (
              "Too few sales here are like this house to make an estimate. "
            )}
            Add the ones that fit to your comps.
          </p>
          <p className="cmp-hint">
            {part > 0 && <b>{`The state has only about ${part} of every 10 sales in ${sales.county} County for the last year so far, so check Zillow too. `}</b>}
            {`Every house sale the state recorded, up to ${fmtDate(info.last || ix.last)}. Beds, baths, style and condition aren't in it, so open the house on Zillow before you count on it. ${SL_FROM[sales.county] || SL_FROM.other}`}
            {old && <b>{` The weekly update hasn't run since ${fmtDate(ix.made)}.`}</b>}
          </p>
        </div>
      )}
      {ix && list.length === 0 && <div className="dcard-empty">No other house sale was recorded within half a mile in the last 2 years.</div>}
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
                      <a href={cmpUrl({ address: slAddr(s) })} target="_blank" rel="noopener noreferrer">
                        {s.address}
                      </a>
                      {g.why.length > 0 && <div className="cmp-why">{g.why.slice(0, 3).join(" · ")}</div>}
                      {(slStory(s) || s.odd || s.newer) && (
                        <div className="cmp-sub">
                          {slStory(s) && <span className={slFlip(s) ? "cmp-flip" : ""}>{slStory(s)}</span>}
                          {s.newer && <span>Its size isn't on record, so it was likely built lately</span>}
                          {s.odd && <span>The price doesn't fit its recorded size, so it was likely rebuilt or extended</span>}
                        </div>
                      )}
                    </td>
                    <td className="c-match">
                      <button className={"cmp-v " + g.v} onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id} aria-label={`${CMP_V[g.v]} match, all checks of ${s.address}`}>
                        {CMP_V[g.v]}
                        <Icon name="chevron" size={12} stroke={2.4} style={{ transform: open === s.id ? "rotate(90deg)" : "none" }} />
                      </button>
                      <span className="cmp-kn" title="How many of the facts we compare are known for this house">{`${g.known} of ${g.total} facts known`}</span>
                    </td>
                    <td className="num c-dist" data-l="Distance">{cmpMi(s.mi)}</td>
                    <td className="num c-sold" data-l="Sold">
                      <b>{fmt(s.price)}</b>
                      <span>{cmpDate(s.date)}</span>
                    </td>
                    <td className="num c-size" data-l="Size">
                      <b>{s.sqft ? `${s.sqft.toLocaleString("en-US")} sq ft` : "—"}</b>
                      <span>{[s.sqft ? `${fmt(s.price / s.sqft)} per sq ft` : "", s.year ? `built ${s.yearAbout ? "about " : ""}${s.year}` : ""].filter(Boolean).join(", ")}</span>
                    </td>
                    <td className="num c-worth" data-l="At this house's size">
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
      {list.length > SL_FIRST && (
        <button className="link-btn cmp-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${list.length}`}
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
  const wr = slRule(sales.index, sales.county, "water") || { v: {} };
  const rule = wr.v;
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
              <a href={cmpUrl({ address: slAddr(s) })} target="_blank" rel="noopener noreferrer">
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
          {small && big && `Across ${wr.county} County: ${Math.abs(small[0]) <= small[1] ? "ponds up to 5 acres made no clear difference" : `ponds of 1 to 5 acres added about ${pct(small[0])}`}, lakes over 5 acres added about ${pct(big[0])}.`}
        </p>
      </div>
    </section>
  );
}
