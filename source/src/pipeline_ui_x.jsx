// ============================================================================
// v134 — How good a comp is, by Arie's method: within half a mile, better in the same subdivision and the same school
// district, with no main road between, sold within a year (the newer the better), the same kind of house (type, style,
// levels, bedrooms, bathrooms, basement, garage, age, size, lot) and how long it was on the market. What the official
// maps know is looked up; the rest comes from the comp's own facts. Then what's around the house itself: a main road,
// a highway, railroad tracks, industrial property.
// ============================================================================
const CMP_MAX_MI = 0.5;
const CMP_MAX_MONTHS = 12;

// ---------- the facts, in one form ----------
const CMP_STYLES = ["Ranch", "Cape Cod", "Bungalow", "Traditional", "Colonial", "Split level", "Bi-level", "Tri-level", "Contemporary", "Tudor", "Cottage", "Other"];
const CMP_LEVELS = [["1", "1"], ["1.5", "1.5"], ["2", "2"], ["2.5", "2.5"], ["3", "3"]];
const CMP_BASE = [["none", "No basement"], ["half", "Half basement"], ["full", "Full basement"], ["yes", "Yes, size not known"]];
const CMP_FIN = [["no", "Not finished"], ["partly", "Partly finished"], ["yes", "Finished"]];
const CMP_GAR = [["0", "No garage"], ["1", "1 car"], ["1.5", "1.5 cars"], ["2", "2 cars"], ["2.5", "2.5 cars"], ["3", "3 cars"], ["4", "4 cars or more"], ["yes", "Yes, size not known"]];
const CMP_GAR_KIND = [["attached", "Attached"], ["detached", "Detached"], ["carport", "Carport"]];
const CMP_COND = [["reno", "Renovated"], ["avg", "Average"], ["poor", "Needs work"]];
const CMP_TYPES = [["sf", "Single family"], ["condo", "Condo"], ["town", "Townhouse"], ["multi", "2 to 4 units"], ["mobile", "Mobile home"]];
const cmpLabel = (list, v) => (list.find((x) => x[0] === String(v)) || [])[1] || "";
const CMP_WORDS = { one: 1, two: 2, three: 3, four: 4 };
// "2-car attached garage" → { gar: "2", garKind: "attached" }
function cmpGarage(text) {
  const t = String(text || "").toLowerCase();
  if (!t.trim()) return {};
  if (/^\s*(no|none|0)\b|\bno garage|\bwithout (a )?garage/.test(t) && !/carport/.test(t)) return { gar: "0" };
  const m = t.match(/(\d(?:\.5)?)\+?[\s-]*(?:car|space|stall|bay)/) || t.match(/\b(one|two|three|four)[\s-]*(?:car|space|stall|bay)/) || t.match(/^\s*(\d(?:\.5)?)\b/);
  const n = m ? CMP_WORDS[m[1]] || Number(m[1]) : 0;
  const garKind = /detached/.test(t) ? "detached" : /attached|integral|built[\s-]?in/.test(t) ? "attached" : /carport/.test(t) ? "carport" : "";
  if (!n && !garKind && !/garage/.test(t)) return {};
  return { gar: n ? (n >= 4 ? "4" : cmpLabel(CMP_GAR, n) ? String(n) : String(Math.round(n))) : "yes", ...(garKind ? { garKind } : {}) };
}
// "Half basement, unfinished" → { base: "half", fin: "no" }; a slab or a crawl space is no basement
function cmpBasement(text) {
  const t = String(text || "").toLowerCase();
  if (!t.trim()) return {};
  const has = /\b(full|half|partial|finished|unfinished|walk[\s-]?out|daylight)\b/.test(t);
  if (/\b(no|without( a)?)\s+basement|^\s*(no|none)\b/.test(t) || (/\b(slab|crawl)/.test(t) && !/basement|walk[\s-]?out|daylight/.test(t))) return { base: "none" };
  if (!has && !/basement|^\s*yes\b/.test(t)) return {};
  const fin = /\bpart(?:ly|ially)[\s-]+finished|semi[\s-]?finished/.test(t) ? "partly" : /\bunfinished|not finished/.test(t) ? "no" : /\bfinished/.test(t) ? "yes" : "";
  return { base: /\b(half|partial)\b/.test(t) ? "half" : /\bfull\b/.test(t) ? "full" : "yes", ...(fin ? { fin } : {}) };
}
function cmpLevels(text) {
  const t = String(text || "").toLowerCase();
  const m = t.match(/\d(?:\.5)?/) || t.match(/\b(one|two|three)\b/);
  if (!m) return "";
  const n = (CMP_WORDS[m[0]] || Number(m[0])) + (/\b(and a half|½|1\/2)/.test(t) && !/\.5/.test(m[0]) ? 0.5 : 0);
  return cmpLabel(CMP_LEVELS, n) ? String(n) : "";
}
function cmpStyle(text) {
  const t = String(text || "").toLowerCase();
  const hit = [[/\branch|rambler/, "Ranch"], [/cape\s*cod/, "Cape Cod"], [/bungalow/, "Bungalow"], [/tri[\s-]?level/, "Tri-level"], [/bi[\s-]?level/, "Bi-level"], [/split/, "Split level"], [/colonial/, "Colonial"], [/tudor/, "Tudor"], [/cottage/, "Cottage"], [/contemporary|modern/, "Contemporary"], [/traditional|traditonal|two[\s-]?story/, "Traditional"]].find(([re]) => re.test(t));
  return hit ? hit[1] : "";
}
const cmpTypeText = (text) => {
  const t = String(text || "").toLowerCase();
  return /condo/.test(t) ? "condo" : /town\s?(house|home)/.test(t) ? "town" : /mobile|manufactured/.test(t) ? "mobile" : /duplex|two[\s-]family|2[\s-]family|three|3[\s-]family|multi|triplex|fourplex/.test(t) ? "multi" : /single|one[\s-]family|1[\s-]family/.test(t) ? "sf" : "";
};
// Indiana's property class codes (the same in every county)
const cmpClass = (code) => {
  const n = num(String(code || "").replace(/\D/g, ""));
  return n >= 510 && n < 520 ? "sf" : n >= 520 && n < 540 ? "multi" : n >= 540 && n < 550 ? "mobile" : n >= 550 && n < 560 ? "condo" : "";
};
// "Southern Trails Sec 1" and "SOUTHERN TRAILS" are one subdivision
const cmpSub = (name) =>
  prUp(name)
    .replace(/[.,'"]/g, "")
    .replace(/\b(SECTION|SEC|PHASE|PH|PLAT|PART|PT|BLOCK|BLK|LOT|L|UNIT|AMENDED|REPLAT|RESUB\w*|SUBDIVISION|SUBDIV|SUB|ADDITION|ADD|ADDN)\b.*$/, "")
    .trim()
    .replace(/\s+(\d+|[IVX]+|\d+(ST|ND|RD|TH))$/, "")
    .replace(/\s+/g, " ")
    .trim();

// "Franklin Township Community School Corporation" → "Franklin Township"
const cmpSchool = (n) =>
  String(n || "")
    .replace(/^(Metropolitan School District|MSD|School Town|School City) of (the )?/i, "")
    .replace(/\s+((Community|Consolidated|United|Metropolitan)\s+)*Schools?\s+(Corporation|District|Corp)\b.*$/i, "")
    .trim();

// ---------- where each house is, from the official maps ----------
// Kept in this browser by address, so each is looked up once: { at: [lat, lon, 1 when only the street was found], st,
// county, school, sub, lot, cls, house, water }. In Indiana the point is the middle of the lot itself. house: the county's
// record or the federal inventory's (slHouse); water: the nearest pond or lake, { ft, ac }, 0 for none near. Both only in
// the four counties around Indianapolis (slCovered).
const CMP_PLACE_KEY = "kappa_place_v4"; // v136: the same for Hamilton, Hendricks and Johnson; v154: found by the whole street name
const CMP_AREA_KEY = "kappa_area_v1";
const cmpRead = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "{}") || {};
  } catch (e) {
    return {};
  }
};
const cmpWrite = (k, key, v, max) => {
  const all = cmpRead(k);
  delete all[key];
  const keys = Object.keys(all);
  if (max) keys.slice(0, Math.max(0, keys.length - max + 1)).forEach((x) => delete all[x]);
  all[key] = v;
  try {
    localStorage.setItem(k, JSON.stringify(all));
  } catch (e) {}
};
// the middle of a lot's outline and its size in square feet; rings: [[[lon, lat], …], …]
function cmpLot(rings) {
  const ring = (rings || []).slice().sort((a, b) => b.length - a.length)[0];
  if (!ring || ring.length < 4) return null;
  const [lon0, lat0] = ring[0];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  let a = 0,
    cx = 0,
    cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const x1 = (ring[i][0] - lon0) * kx,
      y1 = (ring[i][1] - lat0) * 110574,
      x2 = (ring[i + 1][0] - lon0) * kx,
      y2 = (ring[i + 1][1] - lat0) * 110574;
    const c = x1 * y2 - x2 * y1;
    a += c;
    cx += (x1 + x2) * c;
    cy += (y1 + y2) * c;
  }
  if (Math.abs(a) < 1) return null;
  return { at: [+(lat0 + cy / (3 * a) / 110574).toFixed(6), +(lon0 + cx / (3 * a) / kx).toFixed(6)], sqft: Math.round(Math.abs(a / 2) * 10.7639) };
}
const CMP_SUB_URL = "https://gis.indy.gov/server/rest/services/MapIndy/MapIndyProperty/MapServer/19";
const cmpPt = (at) => ({ geometry: `${at[1]},${at[0]}`, geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects" });
async function cmpPlace(address) {
  const said = [];
  const g = await utilGeocode(address, said);
  const silent = said.some((t) => /didn't answer/.test(t)); // down now: asked again next time, not kept as not found
  if (!g || !g.lat) {
    if (silent) throw new Error("the geocoder didn't answer");
    return null;
  }
  const no = (address.match(/^\d+/) || [""])[0];
  const street = g.source === "OpenStreetMap" && !new RegExp(`(^|\\D)${no}(\\D|$)`).test(g.matched);
  const p = { at: street ? [g.lat, g.lon, 1] : [g.lat, g.lon], st: g.state || "", county: String(g.county || "").replace(/\s+County$/i, "").trim(), school: cmpSchool(g.school) };
  if (street && silent) p.part = 1;
  if (p.st !== "IN" || street) return p;
  const x = prWant(address, g);
  if (slCovered(p) && prUp(p.county) !== "MARION") return slPlace(p, x);
  const marion = prUp(p.county) === "MARION";
  // v154: the whole street name has to be this house's, as on the public records
  const src = marion ? PR_SRC.indy : PR_SRC.indiana;
  const url = src.url;
  const pick = (fs) => {
    const ok = fs.filter((f) => x.zipOk(src.zip(f.attributes || {})) && x.is(src.text(f.attributes || {})));
    return ok.sort((a, b) => src.house(b.attributes) - src.house(a.attributes))[0] || null;
  };
  const shape = { returnGeometry: "true", outSR: "4326", geometryPrecision: "6", outFields: marion ? "PARCEL_C,STNUMBER,PRE_DIR,STREET_NAME,SUFFIX,SUF_DIR,FULL_STNAME,ZIPCODE,ESTSQFT,PROPERTY_SUB_CLASS,ASSESSORYEAR_IMPTOTAL,LEGAL_DESCRIPTION_" : "prop_add,prop_zip,dlgf_prop_class_code" };
  let f = null;
  if (marion && x.core) f = pick(await prFeatures(url, { ...shape, where: src.where(x) }));
  if (!f) f = pick(await prFeatures(url, { ...shape, ...cmpPt(p.at), distance: "60", units: "esriSRUnit_Meter" }));
  if (!f) return p;
  const r = f.attributes || {};
  const lot = cmpLot(f.geometry && f.geometry.rings);
  if (lot) p.at = lot.at;
  p.lot = num(r.ESTSQFT) > 0 ? Math.round(num(r.ESTSQFT)) : lot ? lot.sqft : 0;
  p.cls = String(r.PROPERTY_SUB_CLASS || r.dlgf_prop_class_code || "");
  if (marion) {
    const [s, house, water] = await Promise.all([
      prQuery(CMP_SUB_URL, { ...cmpPt(p.at), outFields: "DEVELOPMENT_NAME,RECORDED_NAME" }).then((v) => v[0], () => null),
      slCounty(r.PARCEL_C).catch(() => undefined),
      slWater(p.at, f.geometry && f.geometry.rings, "MARION").catch(() => undefined),
    ]);
    const name = s && (s.DEVELOPMENT_NAME || s.RECORDED_NAME);
    p.sub = prTitle(cmpSub(name || r.LEGAL_DESCRIPTION_) || name);
    if (house) p.house = house;
    if (water !== undefined) p.water = water;
    if (house === undefined || water === undefined) p.part = 1; // one of them didn't answer: asked again next time
  }
  return p;
}

// ---------- the roads, tracks and industrial property around the house ----------
// { roads: [{ n, c: "hwy" | "main" | "busy", p: [[[lat, lon], …], …] }], rail: [{ n, p }], ind: [{ n, at }], all: true
// when every street class is known here (Indiana) }. In Marion County the streets come with the county's thoroughfare
// plan; elsewhere in Indiana with INDOT's classes; in other states only highways and state roads are known.
const CMP_AREA_M = 1500;
const CMP_TFARE = "https://gis.indy.gov/server/rest/services/OpenData/OpenData_Transportation/MapServer/21";
const CMP_INDOT = "https://gisdata.in.gov/server/rest/services/Hosted/LRSE_Functional_Class/FeatureServer/22";
const CMP_TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer";
const CMP_IND_M = 500;
async function cmpArea(place) {
  const at = place.at;
  const lines = { ...cmpPt(at), distance: String(CMP_AREA_M), units: "esriSRUnit_Meter", returnGeometry: "true", outSR: "4326", geometryPrecision: "5", maxAllowableOffset: "0.00004" };
  const marion = place.st === "IN" && prUp(place.county) === "MARION";
  // long roads come whole: only the part around the house is kept
  const near = (f) => {
    const out = [];
    ((f.geometry && f.geometry.paths) || []).forEach((path) => {
      let cur = [];
      path.forEach((q, i) => {
        const here = [q[1], q[0]];
        const next = path[i + 1] && [path[i + 1][1], path[i + 1][0]];
        const prev = path[i - 1] && [path[i - 1][1], path[i - 1][0]];
        const close = [prev && cmpToSeg(at, prev, here), next && cmpToSeg(at, here, next)].some((d) => d != null && d <= CMP_AREA_M + 300);
        if (close) cur.push(here);
        else if (cur.length) {
          out.push(cur);
          cur = [];
        }
      });
      if (cur.length) out.push(cur);
    });
    return out.filter((x) => x.length > 1);
  };
  const group = (list) => {
    const by = {};
    list.forEach(({ n, c, p }) => {
      if (!p.length) return;
      const k = n + "|" + (c || "");
      if (!by[k]) by[k] = c ? { n, c, p: [] } : { n, p: [] };
      by[k].p.push(...p);
    });
    return Object.values(by);
  };
  const roads = async () => {
    if (marion) {
      const cls = { FREEWAY: "hwy", EXPRESSWAY: "hwy", "PRIMARY ARTERIAL": "main", "SECONDARY ARTERIAL": "main", "PRIMARY COLLECTOR": "busy" };
      const fs = await prFeatures(CMP_TFARE, { ...lines, where: "T_FARE IN ('FREEWAY','EXPRESSWAY','PRIMARY ARTERIAL','SECONDARY ARTERIAL','PRIMARY COLLECTOR') AND OPER_STATUS LIKE 'BUILT%'", outFields: "FULL_STNAME,PRE_DIR,T_FARE,LANES" });
      // a collector with four lanes cuts an area like a main road
      return group(fs.map((f) => ({ n: cmpRoadName(f.attributes.FULL_STNAME), c: cls[f.attributes.T_FARE] === "busy" && num(f.attributes.LANES) >= 4 ? "main" : cls[f.attributes.T_FARE] || "busy", p: near(f) })));
    }
    if (place.st === "IN") {
      const fs = await prFeatures(CMP_INDOT, { ...lines, where: "functional_class<6 AND to_date IS NULL", outFields: "functional_class" });
      return group(fs.map((f) => ({ n: "", c: num(f.attributes.functional_class) <= 2 ? "hwy" : num(f.attributes.functional_class) <= 4 ? "main" : "busy", p: near(f) })));
    }
    const [a, b] = await Promise.all([prFeatures(CMP_TIGER + "/2", { ...lines, outFields: "NAME,BASENAME" }), prFeatures(CMP_TIGER + "/6", { ...lines, outFields: "NAME,BASENAME" })]);
    return group([...a.map((f) => ({ n: f.attributes.NAME || "", c: "hwy", p: near(f) })), ...b.map((f) => ({ n: f.attributes.NAME || "", c: "main", p: near(f) }))]);
  };
  const rail = async () => group((await prFeatures(CMP_TIGER + "/9", { ...lines, outFields: "NAME" })).map((f) => ({ n: f.attributes.NAME || "", p: near(f) })));
  const ind = async () => {
    if (place.st !== "IN") return null;
    const q = { ...cmpPt(at), distance: String(CMP_IND_M), units: "esriSRUnit_Meter", returnGeometry: "true", outSR: "4326", geometryPrecision: "5", maxAllowableOffset: "0.0001" };
    const fs = marion
      ? await prFeatures(PR_URL.indy, { ...q, where: "PROPERTY_SUB_CLASS>=300 AND PROPERTY_SUB_CLASS<400", outFields: "STNUMBER,FULL_STNAME,PROPERTY_SUB_CLASS_DESCRIPTION" })
      : await prFeatures(PR_URL.indiana, { ...q, where: "dlgf_prop_class_code LIKE '3%'", outFields: "prop_add,dlgf_prop_class_code" });
    return fs
      .map((f) => {
        const r = f.attributes || {};
        const ring = ((f.geometry && f.geometry.rings) || [[]])[0].map((p) => [p[1], p[0]]);
        const d = ring.length > 1 ? Math.min(...ring.slice(1).map((p, i) => cmpToSeg(at, ring[i], p))) : null;
        const what = prTitle(String(r.PROPERTY_SUB_CLASS_DESCRIPTION || "").replace(/^IND\s*-?\s*/i, "").replace(/-?\d+$/, ""));
        return { n: [prTitle(marion ? prJoin(r.STNUMBER, r.FULL_STNAME) : r.prop_add), what].filter(Boolean).join(", "), mi: d == null ? null : +(d / CMP_MILE).toFixed(3) };
      })
      .filter((x) => x.mi != null)
      .sort((a, b) => a.mi - b.mi)
      .slice(0, 12);
  };
  const [r, t, i] = await Promise.allSettled([roads(), rail(), ind()]);
  const val = (x) => (x.status === "fulfilled" ? x.value : undefined);
  return { roads: val(r), rail: val(t), ind: val(i), all: place.st === "IN", when: todayISO() };
}
const cmpRoadName = (n) => {
  const t = prTitle(n);
  return /^(I|US|SR)\s?-?\d/i.test(t) ? t.toUpperCase() : t;
};

// ---------- distances and crossings (meters, on a flat map around the house) ----------
const cmpFlat = (o) => {
  const kx = 111320 * Math.cos((o[0] * Math.PI) / 180);
  return (q) => [(q[1] - o[1]) * kx, (q[0] - o[0]) * 110574];
};
function cmpToSeg(at, a, b) {
  const f = cmpFlat(at);
  const [x1, y1] = f(a),
    [x2, y2] = f(b);
  const dx = x2 - x1,
    dy = y2 - y1;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / l)) : 0;
  return Math.hypot(x1 + t * dx, y1 + t * dy);
}
// the nearest of these lines: { n, c, m }
function cmpNearest(at, list) {
  let best = null;
  (list || []).forEach((r) =>
    r.p.forEach((path) => {
      for (let i = 1; i < path.length; i++) {
        const m = cmpToSeg(at, path[i - 1], path[i]);
        if (!best || m < best.m) best = { n: r.n, c: r.c, m };
      }
    }),
  );
  return best;
}
// the roads a straight line between two houses crosses, the biggest first
function cmpBetween(a, b, roads) {
  const f = cmpFlat(a);
  const q = f(b);
  const side = (p1, p2, p3) => (p2[0] - p1[0]) * (p3[1] - p1[1]) - (p2[1] - p1[1]) * (p3[0] - p1[0]);
  const o = [0, 0];
  const rank = { hwy: 0, main: 1, busy: 2 };
  return (roads || [])
    .filter((r) =>
      r.p.some((path) => {
        for (let i = 1; i < path.length; i++) {
          const s = f(path[i - 1]),
            t = f(path[i]);
          if (side(o, q, s) * side(o, q, t) < 0 && side(s, t, o) * side(s, t, q) < 0) return true;
        }
        return false;
      }),
    )
    .sort((x, y) => rank[x.c] - rank[y.c]);
}
// the main road a house stands on or next to: by its street's name, or when the middle of the lot is that close to it
function cmpOnRoad(at, address, roads) {
  const street = slStreet(address).name;
  const hit = (roads || [])
    .filter((r) => r.c !== "busy")
    .map((r) => ({ ...cmpNearest(at, [r]), named: !!street && !!r.n && slStreet("1 " + r.n).name === street }))
    .filter((r) => r.m <= (r.named ? 120 : 40))
    .sort((a, b) => a.m - b.m)[0];
  return hit ? { n: hit.n, c: hit.c } : null;
}

// ---------- v154: one answer for the house's bedrooms and bathrooms, on every screen ----------
// What someone typed (on Comps, on Property data or in the Investor brief) wins, then the deal email, the web research and
// the county's records. (The web used to win over the email, and a site that lists only the full bathrooms, or only the
// half one, took a 2-bathroom house for half a bathroom.) A figure that can't be right is passed over.
// → { v, from, said: [{ from, v }] }; said: the other sources that say something else
const HF_FROM = { own: "typed by hand", brief: "typed in the brief", mail: "from the deal email", web: "from the web", rec: "from the county" };
const HF_SAYS = { mail: "the deal email says", web: "the web says", rec: "the county says" };
const hfOk = (v) => v >= 1 && v <= 12;
function houseFact(mgmt, k) {
  const m = mgmt || {};
  const web = ((m.research && m.research.facts) || {})[k];
  const rec = m.records && !m.records.none ? m.records : {};
  const all = [
    ["own", num((m.compHome || {})[k])],
    ["brief", rsNum(((m.brief && m.brief.facts) || {})[k])],
    ["mail", num((m.found || {})[k])],
    ["web", web ? rsNum(web.v) : 0],
    ["rec", num(rec[k])],
  ].filter(([from, v]) => (from === "own" ? v > 0 : hfOk(v)));
  if (!all.length) return { v: 0, from: "", said: [] };
  const [from, v] = all[0];
  const said = all.slice(1).filter(([f, x], i, a) => f !== "brief" && x !== v && a.findIndex((y) => y[1] === x) === i);
  return { v, from, said: said.map(([f, x]) => ({ from: f, v: x })) };
}
const hfSaid = (f) => f.said.map((s) => `${HF_SAYS[s.from]} ${s.v}`).join(", ");
// The deal's address was changed after they were read: the county's record and the web research of the other house don't
// count. The same house written another way still does.
function hfHere(mgmt, address) {
  const m = mgmt || {};
  const a = String(address || "").trim();
  const other = (x) => !!(x && x.for && a) && String(x.for).trim().toLowerCase() !== a.toLowerCase() && !slSameAt(x.for, a);
  const [rec, web] = [other(m.records), other(m.research)];
  return rec || web ? { ...m, records: rec ? null : m.records, research: web ? null : m.research } : m;
}
// They are typed in two places, on the house (Comps, Property data) and in the brief, and the last one typed is the one that
// is kept. own: what's typed on the house now; also: a number cleared there. (Typed in the brief: InvestorBrief's setFact.)
function hfKeep(mm, own, also) {
  const f = (mm.brief && mm.brief.facts) || {};
  const drop = ["beds", "baths"].filter((k) => f[k] != null && (num((own || {})[k]) > 0 || k === also));
  if (!drop.length) return { ...mm, compHome: own };
  const facts = { ...f };
  drop.forEach((k) => delete facts[k]);
  return { ...mm, compHome: own, brief: { ...mm.brief, facts } };
}

// ---------- the house being checked ----------
// What was typed first, then the deal email, the web research and the county's records (v154: the email before the web).
function cmpHomeOf(mgmt, sqft, yearBuilt, place) {
  const own = mgmt.compHome || {};
  const bb = { beds: houseFact(mgmt, "beds"), baths: houseFact(mgmt, "baths") };
  const sources = { ...mgmt, compHome: null };
  const rec = mgmt.records && !mgmt.records.none ? mgmt.records : {};
  const rs = (mgmt.research && mgmt.research.facts) || {};
  const fd = mgmt.found || {};
  const v = (k) => (rs[k] ? rs[k].v : "");
  const pl = place || {};
  const auto = {
    type: cmpClass(pl.cls) || cmpTypeText(rec.type) || cmpTypeText(v("property_type")),
    style: cmpStyle(fd.style) || cmpStyle(v("style") || v("construction")),
    levels: cmpLevels(fd.levels) || cmpLevels(v("stories")),
    beds: houseFact(sources, "beds").v,
    baths: houseFact(sources, "baths").v,
    ...cmpBasement(v("basement")),
    ...cmpBasement(fd.basement),
    ...cmpGarage(v("garage") || v("parking")),
    ...cmpGarage(fd.garage),
    lot: num(pl.lot) || num(rec.lot) || rsNum(v("lot_sqft")) || num(fd.lot) || 0,
    sub: pl.sub || rec.subdivision || fd.subdivision || "",
    school: pl.school || rec.school || "",
    water: pl.water,
  };
  const from09 = cmpFill(auto, pl.house);
  const out = { ...auto };
  Object.keys(own).forEach((k) => {
    if (k !== "txt" && own[k] !== "" && own[k] != null && own[k] !== 0) out[k] = own[k];
  });
  out.sqft = num(sqft);
  out.year = num(yearBuilt);
  if (pl.house) {
    ["sqft", "year"].forEach((f) => {
      if (out[f] || !pl.house[f]) return;
      out[f] = pl.house[f];
      from09.push(f);
    });
    if (from09.includes("year")) out.yearAbout = pl.house.yearAbout;
    if (pl.house.yearAbout) out.block = pl.house.year; // the middle year of its block, to set against the same of a sale
    if (from09.includes("sqft")) out.sqftBase = pl.house.sqftBase;
  }
  return { facts: out, auto, from09: from09.filter((k) => !own[k]), src: pl.house ? pl.house.src : 0, bb };
}
// the county's house record fills only what's missing; returns what it filled. A basement or a garage comes whole.
function cmpFill(f, house) {
  const got = [];
  if (!house) return got;
  [["levels"], ["base", "fin"], ["gar", "garKind"]].forEach((ks) => {
    if (f[ks[0]] || !house[ks[0]]) return;
    ks.forEach((k) => {
      if (house[k]) f[k] = house[k];
    });
    got.push(ks[0]);
  });
  return got;
}
// a comp the daily deal search added keeps the page's own words (raw) for its style, levels, basement and garage
function cmpComp(c) {
  if (!c.raw) return c;
  const { raw, ...out } = c;
  const said = { style: cmpStyle(raw.style), levels: cmpLevels(raw.stories), ...cmpBasement(raw.basement), ...cmpGarage(raw.garage) };
  Object.keys(said).forEach((k) => {
    if (!out[k] && said[k]) out[k] = said[k];
  });
  return out;
}
// a comp's facts, with what the official maps add
const cmpFactsOf = (c, place) => {
  const pl = place || {};
  const out = { ...c, type: c.type || cmpClass(pl.cls), lot: num(c.lot) || num(pl.lot) || 0, sub: pl.sub || c.sub || "", school: pl.school || c.school || "", water: pl.water !== undefined ? pl.water : c.water };
  cmpFill(out, pl.house);
  if (pl.house) {
    out.sqft = num(c.sqft) || pl.house.sqft || 0;
    out.year = num(c.year) || pl.house.year || 0;
    if (out.year === pl.house.year) out.yearAbout = pl.house.yearAbout;
    if (out.sqft === pl.house.sqft) out.sqftBase = pl.house.sqftBase;
  }
  return out;
};

// ---------- the grade ----------
const cmpMonths = (d) => {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(d || "");
  if (!m) return null;
  // a sale known by month only counts as its last day
  const then = m[3] ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(+m[1], +m[2], 0);
  return Math.max(0, (Date.now() - then.getTime()) / 2629800000);
};
// v154: a sale that hasn't happened yet (a typing mistake: it used to count as the freshest one)
const cmpAhead = (d) => /^\d{4}-\d{2}/.test(d || "") && d > todayISO().slice(0, d.length);
const cmpBaseText = (x) => (x.base ? (x.base === "none" ? "None" : [x.base === "half" ? "Half" : x.base === "full" ? "Full" : "Yes", x.fin ? cmpLabel(CMP_FIN, x.fin).toLowerCase() : ""].filter(Boolean).join(", ")) : "");
const cmpGarText = (x) => (x.gar ? (x.gar === "0" ? "None" : [x.gar === "yes" ? "Yes" : cmpLabel(CMP_GAR, x.gar), x.garKind ? cmpLabel(CMP_GAR_KIND, x.garKind).toLowerCase() : ""].filter(Boolean).join(", ")) : "");
const cmpN = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// h: this house's facts, c: the comp's; x: { mi, between, on, homeOn, roads: whether the roads are known, some: the map has
// only the highways and state roads (v154: outside Indiana), so not finding one there says nothing about the city's streets }
// Each check: { k, l, h, c, s: "ok" | "warn" | "bad" | "na", p: points off, m: percent off the match, t: what's different }.
// "bad" is outside the rules (never counted by itself, whatever else fits); big marks a difference that matters more.
// v161: the match is a percentage. 100% is the same house in every fact. What's different takes off by how much it matters:
// 0.7% for each point, and at least 10% when it's big. A fact that isn't known takes off what a house nearby loses on it on
// average (measured), so a house never looks better for not being checked; without its distance, date or size it can't be
// relied on. Outside the rules (over half a mile, over a year ago, another type) takes off 45% and more. With nothing known
// it's 0%. Checked on 578,416 pairs of recorded sales, moved to one size: of those at 90% and up half were within 11% of
// each other, in the 80s 16%, 70s 20%, 60s 25%, 50s 30%, under 50% 35% (fixed-up houses: 7, 14, 17, 20, 25 and 29).
// v165: bathrooms take off the gap itself, as measured in the comp's school district (slBath: 1.5 against 2 is 1% to 5%, not
// 10%), because the price is moved by it. They have no points, so they never leave a house out. Not known takes off 3%, what
// a house nearby loses on it now (it was 8%); the distance, the date and the size took the rest, so nothing known is still 0%.
const CMP_PCT = 0.7;
const CMP_BIG = 10;
const CMP_OUT = 45;
const CMP_NA = { mi: 22, date: 21, sqft: 22, baths: 3, cond: 6, sub: 3, road: 3, beds: 3, base: 3, gar: 3, type: 2, style: 2, levels: 2, year: 2, school: 1, on: 1, lot: 1, water: 0, dom: 0 };
const CMP_GOOD = 80; // green from here
const CMP_LOW = 50; // gray under this
// Years between two houses. The federal list knows only the middle year of a block, which can be far from the house's own
// year, so it is set only against the middle year of this house's block; without that, null: not known.
function cmpYears(h, c) {
  const a = c.yearAbout ? num(h.yearAbout ? h.year : h.block) : h.yearAbout ? 0 : num(h.year);
  return a && num(c.year) ? num(c.year) - a : null;
}
function cmpGrade(h, c, x) {
  const out = [];
  // far: how far outside the rules, in steps of half a mile or half a year
  const add = (k, l, hv, cv, s, p = 0, t = "", big = false, far = 0) => {
    const m = s === "na" ? CMP_NA[k] : s === "bad" ? CMP_OUT + 5 * Math.min(3, Math.floor(far)) : p ? Math.max(big ? CMP_BIG : 0, Math.round(p * CMP_PCT)) : 0;
    out.push({ k, l, h: hv || "—", c: cv || "—", s, p, m, t, big });
  };
  const both = (a, b) => a !== "" && a != null && a !== 0 && b !== "" && b != null && b !== 0;
  const mi = x.mi;
  if (mi == null) add("mi", "Distance", "", "", "na");
  else if (Math.round(mi * 10) / 10 <= CMP_MAX_MI) add("mi", "Distance", "", cmpMi(mi), "ok");
  else add("mi", "Distance", "Up to 0.5 mi", cmpMi(mi), "bad", 30, `${cmpMi(mi)} away`, false, (mi - CMP_MAX_MI) / 0.5);
  const sub = [cmpSub(h.sub), cmpSub(c.sub)];
  if (!sub[0] || !sub[1]) add("sub", "Subdivision", h.sub, c.sub, "na");
  else if (sub[0] === sub[1]) add("sub", "Subdivision", h.sub, c.sub, "ok");
  else add("sub", "Subdivision", h.sub, c.sub, "warn", 5, "other subdivision");
  if (!h.school || !c.school) add("school", "School district", h.school, c.school, "na");
  else if (prUp(h.school) === prUp(c.school)) add("school", "School district", h.school, c.school, "ok");
  else add("school", "School district", h.school, c.school, "warn", 20, "other school district", true);
  if (!x.roads || mi == null) add("road", "Road between them", "", "", "na");
  else {
    const top = (x.between || [])[0];
    if (!top && x.some) add("road", "Road between them", "", "", "na");
    else if (!top) add("road", "Road between them", "", "None", "ok");
    else if (top.c === "busy") add("road", "Road between them", "", top.n || "A busier street", "warn", 5, `across ${top.n || "a busier street"}`);
    else add("road", "Road between them", "", top.n || (top.c === "hwy" ? "A highway" : "A main road"), "warn", top.c === "hwy" ? 25 : 18, `across ${top.n || (top.c === "hwy" ? "a highway" : "a main road")}`, true);
  }
  if (!x.roads || mi == null || (x.some && !x.on && !x.homeOn)) add("on", "Stands on a main road", "", "", "na");
  else if (!!x.on === !!x.homeOn) add("on", "Stands on a main road", x.homeOn ? x.homeOn.n || "Yes" : "No", x.on ? x.on.n || "Yes" : "No", "ok");
  else add("on", "Stands on a main road", x.homeOn ? x.homeOn.n || "Yes" : "No", x.on ? x.on.n || "Yes" : "No", "warn", 12, x.on ? "it's on a main road" : "this house is on a main road, it isn't", true);
  // v135: across the county a lake adds a lot and a pond nothing that shows, so a pond is pointed out and costs no points;
  // the Water card checks it on the sales around this house
  const wet = [slOn(h.water), slOn(c.water)];
  const wetText = (w, o) => (o === "yes" ? `On a ${slWhat(w)}` : "No");
  if (!wet[0] || !wet[1]) add("water", "On the water", wet[0] && wetText(h.water, wet[0]), wet[1] && wetText(c.water, wet[1]), "na");
  else if (wet[0] === wet[1]) add("water", "On the water", wetText(h.water, wet[0]), wetText(c.water, wet[1]), "ok");
  else {
    const w = wet[1] === "yes" ? c.water : h.water;
    const big = slWhat(w) === "lake";
    add("water", "On the water", wetText(h.water, wet[0]), wetText(c.water, wet[1]), "warn", big ? 15 : 0, wet[1] === "yes" ? `on a ${slWhat(w)}` : "not on the water", big);
  }
  const mo = cmpMonths(c.date);
  if (mo == null) add("date", "Sold", "", "", "na");
  else if (cmpAhead(c.date)) add("date", "Sold", "In the past", cmpDate(c.date), "bad", 30, `its date, ${cmpDate(c.date)}, is still ahead`);
  else if (mo > CMP_MAX_MONTHS + 0.1) add("date", "Sold", "Up to a year back", cmpDate(c.date), "bad", 30, `sold ${mo >= 23 ? `${Math.round(mo / 12)} years` : `${Math.floor(mo)} months`} ago`, false, (mo - CMP_MAX_MONTHS) / 6);
  else if (mo > 9) add("date", "Sold", "", cmpDate(c.date), "warn", 8, `sold ${Math.floor(mo)} months ago`);
  else if (mo > 6) add("date", "Sold", "", cmpDate(c.date), "ok", 4);
  else add("date", "Sold", "", cmpDate(c.date), "ok");
  const ty = [h.type || "sf", c.type];
  if (!c.type) add("type", "Type", cmpLabel(CMP_TYPES, h.type), "", "na");
  else if (ty[0] === ty[1]) add("type", "Type", cmpLabel(CMP_TYPES, ty[0]), cmpLabel(CMP_TYPES, c.type), "ok");
  else add("type", "Type", cmpLabel(CMP_TYPES, ty[0]), cmpLabel(CMP_TYPES, c.type), "bad", 30, cmpLabel(CMP_TYPES, c.type).toLowerCase());
  if (!h.style || !c.style) add("style", "Style", h.style, c.style, "na");
  else if (h.style === c.style) add("style", "Style", h.style, c.style, "ok");
  else add("style", "Style", h.style, c.style, "warn", 8, `${c.style}, not ${h.style}`);
  // big: takes off at least 10%
  const step = (k, l, a, b, word, pts) => {
    if (!both(a, b)) return add(k, l, a || "", b || "", "na");
    const d = Math.round((num(b) - num(a)) * 10) / 10;
    if (!d) return add(k, l, a, b, "ok");
    const n = Math.abs(d);
    add(k, l, a, b, "warn", pts(n), `${n} ${word}${n === 1 || n === 0.5 ? "" : "s"} ${d > 0 ? "more" : "less"}`, n >= 1.5);
  };
  step("levels", "Levels", h.levels, c.levels, "level", (n) => (n < 1 ? 6 : 10));
  step("beds", "Bedrooms", h.beds, c.beds, "bedroom", (n) => (n < 2 ? 6 : 15));
  // v165: by the gap the sales show, with no points
  step("baths", "Bathrooms", h.baths, c.baths, "bath", () => 0);
  const bath = out[out.length - 1];
  if (bath.s === "warn") {
    const by = slBathBy(slBath(c.school || h.school), h.baths, c.baths);
    bath.m = Math.round((Math.max(by, 1 / by) - 1) * 100);
    if (by !== 1) bath.t += " (price adjusted)";
  }
  const bt = [cmpBaseText(h), cmpBaseText(c)];
  if (!h.base || !c.base) add("base", "Basement", bt[0], bt[1], "na");
  else if ((h.base === "none") !== (c.base === "none")) add("base", "Basement", bt[0], bt[1], "warn", 14, c.base === "none" ? "no basement" : "it has a basement", true);
  else if (h.base === "none") add("base", "Basement", bt[0], bt[1], "ok");
  else {
    const fin = { no: 0, partly: 1, yes: 2 };
    const df = h.fin && c.fin ? Math.abs(fin[h.fin] - fin[c.fin]) : 0;
    const size = h.base !== c.base && h.base !== "yes" && c.base !== "yes";
    const p = (df === 2 ? 10 : df ? 5 : 0) + (size ? 4 : 0);
    const t = [size ? `${c.base === "half" ? "half" : "full"} basement` : "", df ? `basement ${cmpLabel(CMP_FIN, c.fin).toLowerCase()}` : ""].filter(Boolean).join(", ");
    add("base", "Basement", bt[0], bt[1], p ? "warn" : "ok", p, t);
  }
  const gt = [cmpGarText(h), cmpGarText(c)];
  if (!h.gar || !c.gar) add("gar", "Garage", gt[0], gt[1], "na");
  else if ((h.gar === "0") !== (c.gar === "0")) add("gar", "Garage", gt[0], gt[1], "warn", 8, c.gar === "0" ? "no garage" : "it has a garage");
  else {
    const n = h.gar !== "yes" && c.gar !== "yes" ? Math.round((num(c.gar) - num(h.gar)) * 10) / 10 : 0;
    const kind = h.gar !== "0" && h.garKind && c.garKind && h.garKind !== c.garKind;
    const t = [n ? `${cmpLabel(CMP_GAR, c.gar).replace(/ cars?/, "-car")} garage` : "", kind ? `${n ? "" : "garage "}${cmpLabel(CMP_GAR_KIND, c.garKind).toLowerCase()}` : ""].filter(Boolean).join(", ");
    add("gar", "Garage", gt[0], gt[1], n || kind ? "warn" : "ok", (n ? (Math.abs(n) >= 2 ? 7 : 4) : 0) + (kind ? 3 : 0), t);
  }
  if (!both(h.year, c.year)) add("year", "Year built", num(h.year) || "", num(c.year) || "", "na");
  else {
    const about = h.yearAbout || c.yearAbout;
    const yr = (f) => (f.yearAbout ? `about ${f.year}` : f.year);
    const d = cmpYears(h, c);
    const n = Math.abs(d);
    if (d === null) add("year", "Year built", yr(h), yr(c), "na");
    else if (about) add("year", "Year built", yr(h), yr(c), n <= 20 ? "ok" : "warn", n <= 20 ? 0 : 5, n <= 20 ? "" : `on a block about ${n} years ${d > 0 ? "newer" : "older"}`);
    else add("year", "Year built", h.year, c.year, n <= 10 ? "ok" : "warn", n <= 10 ? 0 : n <= 20 ? 5 : n <= 30 ? 10 : 18, n <= 10 ? "" : `${n} years ${d > 0 ? "newer" : "older"}`, n > 30);
  }
  const ft = (v) => (num(v) > 0 ? num(v).toLocaleString("en-US") : "");
  if (!both(num(h.sqft), num(c.sqft))) add("sqft", "Square feet", ft(h.sqft), ft(c.sqft), "na");
  else {
    const d = num(c.sqft) / num(h.sqft) - 1;
    const n = Math.round(Math.abs(d) * 100);
    const sz = (f) => `${ft(f.sqft)}${f.sqftBase ? ", may include the basement" : ""}`;
    add("sqft", "Square feet", sz(h), sz(c), n <= 10 ? "ok" : "warn", n <= 10 ? 0 : n <= 20 ? 6 : n <= 30 ? 12 : 22, n <= 10 ? "" : `${n}% ${d > 0 ? "bigger" : "smaller"} (price adjusted)`, n > 25);
  }
  if (!both(num(h.lot), num(c.lot))) add("lot", "Lot", ft(h.lot), ft(c.lot), "na");
  else {
    const q = num(c.lot) / num(h.lot);
    const n = Math.max(q, 1 / q);
    add("lot", "Lot", ft(h.lot), ft(c.lot), n <= 1.5 ? "ok" : "warn", n <= 1.5 ? 0 : n <= 2.5 ? 4 : 8, n <= 1.5 ? "" : `lot ${q > 1 ? "bigger" : "smaller"}`);
  }
  const dom = num(c.dom);
  if (!dom) add("dom", "Days on market", "", "", "na");
  else add("dom", "Days on market", "", dom, dom <= 60 ? "ok" : "warn", dom <= 60 ? 0 : dom <= 120 ? 3 : 6, dom <= 60 ? "" : `${dom} days on market`);
  // without a condition, the house's other recorded sale tells: bought cheap just before, or resold for much more just after
  const soon = (d) => (/^\d{4}-\d{2}/.test(d) ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : "");
  if (!c.cond && c.later) add("cond", "Condition", "After rehab", `Resold for ${fmt(num(c.later.price))}`, "warn", 18, `resold ${soon(c.later.date)} for ${fmt(num(c.later.price))}, so this was likely before a rehab`, true);
  else if (!c.cond && slFlip(c)) add("cond", "Condition", "After rehab", "Likely renovated", "ok");
  else if (!c.cond) add("cond", "Condition", "After rehab", "", "na");
  else add("cond", "Condition", "After rehab", cmpLabel(CMP_COND, c.cond), c.cond === "reno" ? "ok" : "warn", c.cond === "reno" ? 0 : c.cond === "avg" ? 6 : 18, c.cond === "reno" ? "" : c.cond === "avg" ? "not renovated" : "needs work", c.cond === "poor");
  const sum = (v, f) => v.reduce((a, i) => a + f(i), 0);
  const na = out.filter((i) => i.s === "na");
  const un = sum(na, (i) => i.m);
  const off = sum(out, (i) => i.m) - un;
  const pct = Math.max(0, 100 - off - un);
  // what counts by itself, and the estimate by the recorded sales (v138, measured with it), keep their rule: inside the
  // rules, and the differences alone don't come to more than 45 points
  const score = Math.max(0, 100 - sum(out, (i) => i.p));
  const fits = score >= 55 && !out.some((i) => i.s === "bad");
  const v = pct >= CMP_GOOD ? "strong" : pct >= CMP_LOW ? "fair" : "weak";
  return { v, pct, off, un, score, fits, items: out, why: out.filter((i) => i.t).sort((a, b) => (b.s === "bad") - (a.s === "bad") || b.m - a.m || b.p - a.p).map((i) => i.t), known: out.length - na.length, total: out.length, na: na.map((i) => i.l) };
}
// the map's colors, and what each one says
const CMP_V = { strong: `${CMP_GOOD}% match and up`, fair: `${CMP_LOW}% to ${CMP_GOOD - 1}% match`, weak: `Under ${CMP_LOW}% match` };
const cmpMatch = (g, n) => `${g.pct}% match${g.why.length ? `: ${g.why.slice(0, n).join(", ")}` : ""}`;
// in the average: what Arie ticked, else every comp that fits (the rule didn't change with the percentages, so no value
// moved). v154: and has a date (nothing says that a sale without one is of the last year), and isn't a sale that's in the
// list already (twin)
const cmpCounts = (c, g, twin) => g.fits && !!c.date && !twin;
const cmpUsed = (c, g, twin) => (c.use === true || c.use === false ? c.use : cmpCounts(c, g, twin));

// ---------- links ----------
// Zillow's sold houses of the last 12 months in the half mile around the house, houses only, about its size
function cmpZillow(at, sqft) {
  const dy = (CMP_MAX_MI * CMP_MILE) / 110574,
    dx = (CMP_MAX_MI * CMP_MILE) / (111320 * Math.cos((at[0] * Math.PI) / 180));
  const r = (n) => +n.toFixed(5);
  const off = { value: false };
  const f = { rs: { value: true }, fsba: off, fsbo: off, nc: off, cmsn: off, auc: off, fore: off, tow: off, mf: off, con: off, land: off, apa: off, manu: off, apco: off, doz: { value: "12m" } };
  if (num(sqft) > 0) f.sqft = { min: Math.round((num(sqft) * 0.75) / 50) * 50, max: Math.round((num(sqft) * 1.25) / 50) * 50 };
  return `https://www.zillow.com/homes/recently_sold/?searchQueryState=${encodeURIComponent(JSON.stringify({ isMapVisible: true, mapBounds: { west: r(at[1] - dx), east: r(at[1] + dx), south: r(at[0] - dy), north: r(at[0] + dy) }, filterState: f, isListVisible: true }))}`;
}
const cmpSat = (at) => `https://www.google.com/maps/@?api=1&map_action=map&center=${at[0]}%2C${at[1]}&zoom=17&basemap=satellite`;
const cmpPano = (at) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${at[0]}%2C${at[1]}`;
