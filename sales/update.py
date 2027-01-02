#!/usr/bin/env python3
"""Recorded house sales around Indianapolis (Marion, Hamilton, Hendricks and Johnson counties), for the Comps screen and
the daily deal search.

Runs weekly on GitHub (.github/workflows/sales.yml) and writes small files by map square into the branch "sales-data".
Sources, all public and official:
  - the state's sales disclosure files (STATS Indiana): date, price, how the sale was made, days on market
  - parcel maps (Marion's, Hamilton's, and the state's for the other two): where the lot is, its size and its address
  - facts of the house: Marion County's records of June 2009 (year, area, levels, basement, garage), Hamilton County's parcel
    map (year, area, levels), and where neither has them the National Structure Inventory of the Army Corps of Engineers
    (area, levels, basement, and the middle year built of the block)
  - lakes and ponds: each county's own map where there is one, else the state's copy of the national hydrography; subdivisions: the county's map, or
    the name written on the sale; the Census Bureau's school districts
No names: the file of buyers and sellers is never opened, and the owner fields of the county's layers are never asked for.
"""
import bisect, collections, concurrent.futures as cf, csv, datetime as dt, gzip, io, json, math, os, re, statistics, sys, time
import urllib.error, urllib.parse, urllib.request, zipfile

csv.field_size_limit(10**9)
OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
# code in the state's files, name, Census code, and the box that holds the county
COUNTIES = {"49": ("Marion", "18097", "-86.33,39.63,-85.93,39.93"), "29": ("Hamilton", "18057", "-86.25,39.92,-85.85,40.23"), "32": ("Hendricks", "18063", "-86.70,39.59,-86.32,39.93"), "41": ("Johnson", "18081", "-86.26,39.33,-85.94,39.65")}
MONTHS = 36          # how far back the sales go: a year for comps, more for checking what the water is worth
TILE = (0.02, 0.025) # a map square: degrees of latitude and longitude
CACHE_V = 4          # raise it when what is kept about each lot changes
SDF = "https://www.stats.indiana.edu/sdfdata/SDF_%d.zip"
GIS = "https://gis.indy.gov/server/rest/services/"
PARCELS = GIS + "MapIndy/MapIndyProperty/MapServer/10"
SUBS = GIS + "MapIndy/MapIndyProperty/MapServer/19"
HOUSES = GIS + "MapIndy/IndyBrownfields/MapServer/31"
LAKES = GIS + "OpenData/OpenData_Hydro/MapServer/1"
HAMILTON = "https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/"
HAM_PARCELS = HAMILTON + "HamCoParcelsPublic/MapServer/0"
HAM_WATER = [(HAMILTON + "HamCoHydro/FeatureServer/14", "FCode=39000"), (HAMILTON + "HamCoHydro/FeatureServer/16", "1=1")]
STATE_PARCELS = "https://gisdata.in.gov/server/rest/services/Hosted/Parcel_Boundaries_of_Indiana_Current/FeatureServer/0"
NHD_WATER = "https://gisdata.in.gov/server/rest/services/Hosted/NHD_Local_Resolution/FeatureServer/1"
NSI = "https://nsi.sec.usace.army.mil/nsiapi/structures?fips="
SCHOOLS = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/School/MapServer/0"
UA = {"User-Agent": "Mozilla/5.0 (weekly sales data for ariebitton-sys/deal-breaker)"}
TODAY = dt.date.today()
LOG = []
T0 = time.time()


def log(*a):
    s = " ".join(str(x) for x in a)
    print(f"[{time.time() - T0:5.0f}s]", s, flush=True)
    LOG.append(s)


# ---------- asking ----------
def fetch(url, data=None, timeout=90, tries=5):
    for k in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=UA), timeout=timeout).read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                raise
            err = e
        except Exception as e:
            err = e
        time.sleep(4 * 2**k)
    raise RuntimeError(f"{url[:90]}: {str(err)[:160]}")


def query(layer, **q):
    q = {"f": "json", "outSR": "4326", "returnGeometry": "false", **q}
    for k in range(4):
        j = json.loads(fetch(layer + "/query", urllib.parse.urlencode(q).encode()))
        if "features" in j:
            return j
        time.sleep(3 * (k + 1))
    raise RuntimeError(f"{layer[-40:]}: {str(j)[:200]}")


def pages(layer, size=500, **q):
    out, off = [], 0
    while True:
        j = query(layer, resultOffset=off, resultRecordCount=size, **q)
        out += j["features"]
        if len(j["features"]) < size and not j.get("exceededTransferLimit"):
            return out
        off += len(j["features"])
        if not j["features"]:
            return out


def many(keys, size, job, workers=4):
    """job(list of keys) -> dict, over all the keys; a batch that fails is tried key by key half at a time"""
    out, lost = {}, 0

    def one(ks):
        try:
            return job(ks), 0
        except Exception as e:
            if len(ks) == 1:
                return {}, 1
            m = len(ks) // 2
            a, b = one(ks[:m]), one(ks[m:])
            return {**a[0], **b[0]}, a[1] + b[1]

    with cf.ThreadPoolExecutor(workers) as ex:
        for d, n in ex.map(one, [keys[i : i + size] for i in range(0, len(keys), size)]):
            out.update(d)
            lost += n
    return out, lost


# ---------- shapes: meters on a flat map ----------
LAT0, LON0 = 39.78, -86.14
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110574


def flat(ring):
    return [((x - LON0) * KX, (y - LAT0) * KY) for x, y in ring]


def back(x, y):
    return round(LAT0 + y / KY, 5), round(LON0 + x / KX, 5)


def area_mid(r):
    a = cx = cy = 0
    for (x1, y1), (x2, y2) in zip(r, r[1:]):
        c = x1 * y2 - x2 * y1
        a += c
        cx += (x1 + x2) * c
        cy += (y1 + y2) * c
    if abs(a) < 1:
        return 0, r[0]
    return abs(a / 2), (cx / (3 * a), cy / (3 * a))


def inside(p, rings):
    x, y = p
    hit = False
    for r in rings:
        for (x1, y1), (x2, y2) in zip(r, r[1:]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                hit = not hit
    return hit


def to_seg(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    l = dx * dx + dy * dy
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) if l else 0
    return math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])


def gap(r1, r2):
    """meters between two outlines, 0 when they touch or overlap"""
    if inside(r1[0], [r2]) or inside(r2[0], [r1]):
        return 0.0
    d = 1e9
    for a, b in ((r1, r2), (r2, r1)):
        for p in a:
            for s, t in zip(b, b[1:]):
                d = min(d, to_seg(p, s, t))
    return d


def box(r):
    xs, ys = [p[0] for p in r], [p[1] for p in r]
    return min(xs), min(ys), max(xs), max(ys)


class Grid:
    """shapes by map square, so each lot is compared only with what is near it"""

    def __init__(self, step=400):
        self.s, self.c = step, collections.defaultdict(list)

    def add(self, b, v, pad=0):
        for i in range(int((b[0] - pad) // self.s), int((b[2] + pad) // self.s) + 1):
            for j in range(int((b[1] - pad) // self.s), int((b[3] + pad) // self.s) + 1):
                self.c[i, j].append(v)

    def near(self, b):
        seen, out = set(), []
        for i in range(int(b[0] // self.s), int(b[2] // self.s) + 1):
            for j in range(int(b[1] // self.s), int(b[3] // self.s) + 1):
                for v in self.c.get((i, j), ()):
                    if id(v) not in seen:
                        seen.add(id(v))
                        out.append(v)
        return out


# ---------- the state's sales ----------
def rows(z, name):
    n = next(i for i in z.namelist() if i.upper().endswith(name + ".TXT"))
    h = z.open(n).read(4)
    enc = "utf-16" if h[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig"
    return csv.DictReader(io.TextIOWrapper(z.open(n), encoding=enc, errors="replace", newline=""), delimiter="\t")


def num(v):
    try:
        return float(v or 0)
    except ValueError:
        return 0.0


def day(v):
    m = re.match(r"(\d{4})-(\d\d)-(\d\d)", v or "")
    try:
        return dt.date(int(m[1]), int(m[2]), int(m[3])) if m else None
    except ValueError:
        return None


def real_sale(r, price, av):
    """a sale between strangers at a real price: what can serve as a comp. The assessor leaves many of these out of the
    yearly valuation for reasons of its own (in Johnson County half of them), so a sale without the assessor's mark still
    counts when its price is in line with the assessed value."""
    yes = lambda k: (r.get(k) or "").strip().upper() == "Y"
    family = yes("E4_Relationship_Discount") or num(r.get("E4_Relationship_Discount")) > 0
    return (
        price >= 15000
        and (yes("P2_16_Valid_Trending") or (not family and av > 20000 and 0.75 <= price / av <= 2.5))
        and (r.get("B1_Valuable_Consider") or "Y").strip().upper() != "N"
        and not any(yes(k) for k in ("B4_Trade", "B6_Partial_Interest", "B8_Court_Order", "B10_Charity", "C1_Sheriff_Sale", "C2_Short_Sale", "C3_Quitclaim", "C4_Auction", "G11_Special_Relationship"))
    )


def pin_of(a):
    return re.sub(r"\D", "", a["P2_1_Parcel_Num_Verified"] or "") or re.sub(r"\D", "", a["A1_Parcel_Number"] or "")


def read_sales():
    sales, fresh = {}, []
    for y in range(TODAY.year, TODAY.year - 4, -1):
        # a new year's file can be missing for its first weeks (the state's site then answers with a page, not a zip);
        # the year before must be there
        may_miss = y == TODAY.year and TODAY.month <= 2 or y < TODAY.year - 1
        try:
            b = fetch(SDF % y, timeout=900)
            z = zipfile.ZipFile(io.BytesIO(b))
        except (urllib.error.HTTPError, zipfile.BadZipFile) as e:
            if may_miss:
                log("sales file", y, "not there:", getattr(e, "code", "not a zip"))
                continue
            raise
        fresh.append(max(i.date_time[:3] for i in z.infolist()))
        lots = collections.defaultdict(list)
        for r in rows(z, "SALEPARCEL"):
            if r["SDF_ID"][1:3] in COUNTIES and r["SDF_ID"][:1] == "C" and r["SDF_ID"][3:4] == "-":
                lots[r["SDF_ID"]].append(r)
        n = collections.Counter()
        for r in rows(z, "SALEDISC"):
            c = r["County_ID"].zfill(2)
            if c not in COUNTIES:
                continue
            # some months hold the same lot two or three times in one sale (all of Hendricks until mid 2025, Hamilton in early
            # 2026): that is one lot, not several
            q = lots.get(r["SDF_ID"], [])
            pins = {pin_of(a) for a in q} - {""}
            d = day(r["C7_Conveyance_Date"]) or day(r["P2_13_Date_Sale"])
            if len(pins) != 1 or num(r["C9_Num_Parcels"]) > 1 or not d or d > TODAY:
                continue
            a = max(q, key=lambda x: num(x["P2_2_AV_Land"]) + num(x["P2_3_AV_Improvement"]))
            price = round(num(r["E1_Sales_Price"]) / 100)
            pin = pins.pop()
            if len(pin) != 18 or not pin.startswith(c):
                continue
            n[COUNTIES[c][0]] += 1
            dom = int(num(r["C8_Market_Days"]))
            # Hendricks writes the subdivision on the sale, Johnson only in the legal description; the other two have maps
            sub = sub_name(a["A1_Subdiv_Name"]) if c == "32" else sub_name(a["A7_Legal_Description"]) if c == "41" else ""
            real = real_sale(r, price, num(a["P2_2_AV_Land"]) + num(a["P2_3_AV_Improvement"]))
            sales[pin, d] = max(sales.get((pin, d), (0,)), (price, real, dom if 0 < dom < 1500 else 0, a["P2_6_Prop_Class_Code"].strip(), a["A5_Street1"].strip(), a["A5_ZipCode"].strip()[:5], title(a["A5_City"]), sub))
        log("sales file", y, "written", "-".join(f"{x:02d}" for x in fresh[-1]), "| one-lot transfers", dict(n))
    by = collections.defaultdict(list)
    for (pin, d), v in sales.items():
        by[pin].append((d,) + v)
    for v in by.values():
        v.sort()
    return by, max(fresh)


NOT_SUB = {"", "NE", "NW", "SE", "SW", "QTR", "QUARTER", "HALF", "EAST", "WEST", "NORTH", "SOUTH", "SEE", "ACRES", "TRACT", "BEG", "COM", "ORIGINAL", "OP", "FRAC", "MIDDLE", "SURVEY", "MINOR"}


def sub_name(t):
    """"LOT 12 KINGSBRIDGE SEC 2" and "PENROSE SEC 6" -> KINGSBRIDGE, PENROSE. main() keeps only names that several lots share."""
    t = re.sub(r"\(.*?\)|[#.,;:&]", " ", (t or "").upper())
    t = re.sub(r"\b(LOTS?|L|NUMBER|NO|UNIT|BLOCK|BLK|PT|PART|OF|IN)\b", " ", t)
    t = re.sub(r"\b(SEC|SECTION|PH|PHASE|S|SUB|SUBDIVISION|SUBD|ADD|ADDN|ADDITION|REPLAT|AMENDED|AMD|PLAT|PUD)\b.*$", "", t.strip())
    t = re.sub(r"\b\w*\d\w*\b", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"^THE ", "", t)
    t = re.sub(r"( (I|II|III|IV|V|VI|VII|VIII|IX|X))$", "", t)
    return "" if len(t) < 4 or t.split(" ")[0] in NOT_SUB or len(t) > 45 else title(t)


# ---------- the maps ----------
def title(s):
    s = re.sub(r"\s+", " ", (s or "").strip())
    return re.sub(r"\b(\d+)(St|Nd|Rd|Th)\b", lambda m: m[1] + m[2].lower(), s.title()) if s else ""


def street(a):
    """5530 + W + 62ND ST -> 5530 W 62nd St"""
    g = lambda k: re.sub(r"\s+", " ", str(a.get(k) or "").strip())
    name, pre, suf = g("FULL_STNAME"), g("PRE_DIR").upper(), g("SUF_DIR").upper()
    if pre and name.upper().split(" ")[0] != pre:
        name = f"{pre} {name}"
    if suf and name.upper().split(" ")[-1] != suf:
        name = f"{name} {suf}"
    return title(f"{g('STNUMBER')} {name}") if name else ""


def pin_dash(p):
    return f"{p[0:2]}-{p[2:4]}-{p[4:6]}-{p[6:9]}-{p[9:12]}.{p[12:15]}-{p[15:18]}"


def ask_lots(pins):
    j = query(PARCELS, where="STATEPARCELNUMBER IN (" + ",".join(f"'{pin_dash(p)}'" for p in pins) + ")", returnGeometry="true", geometryPrecision="6",
              outFields="STATEPARCELNUMBER,PARCEL_C,STNUMBER,PRE_DIR,FULL_STNAME,SUF_DIR,ZIPCODE,ESTSQFT,PROPERTY_SUB_CLASS")
    if j.get("exceededTransferLimit"):
        raise RuntimeError("too many")
    out = {}
    for f in j["features"]:
        a = f["attributes"]
        rings = sorted((flat(r) for r in (f.get("geometry") or {}).get("rings", [])), key=lambda r: -area_mid(r)[0])
        if rings:
            out[re.sub(r"\D", "", a["STATEPARCELNUMBER"])] = (a, rings[0])
    return out


HOUSE_F = "PARCEL_NUM,PARCCARD,YEARBUILT,LIVINGAR,LEV1AREA,LEV2AREA,LEV3AREA,HFSTRYFIN,ATICFINA,BSMTAREA,BSMTFINA,RECRMA,GAR1,GAR1A,INTGRLGAR,INTGRLGARA"


def ask_houses(nums):
    j = query(HOUSES, where="PUSECODE LIKE '51%' AND PARCEL_NUM IN (" + ",".join(f"'{n}'" for n in nums) + ")", outFields=HOUSE_F)
    if j.get("exceededTransferLimit"):
        raise RuntimeError("too many")
    out = {}
    for f in sorted(j["features"], key=lambda f: str(f["attributes"].get("PARCCARD") or "9"), reverse=True):
        a = f["attributes"]
        n = lambda k: int(a.get(k) or 0)
        g, ga = (a.get("GAR1") or "").lower(), n("GAR1A")
        if not ga and n("INTGRLGARA"):
            g, ga = "attached", n("INTGRLGARA")
        kind = "d" if "detached" in g else "a" if "attached" in g or "basement" in g or "integral" in g else ""
        yr = int(re.sub(r"\D", "", a.get("YEARBUILT") or "") or 0)
        if n("LIVINGAR") >= 300:
            out[a["PARCEL_NUM"]] = [yr if 1800 <= yr <= 2010 else 0, n("LIVINGAR"), n("LEV1AREA"), n("LEV2AREA") + n("LEV3AREA"), n("HFSTRYFIN") + n("ATICFINA"), n("BSMTAREA"), n("BSMTFINA") + n("RECRMA"), kind, ga]
    return out


def ask_hamilton(pins):
    j = query(HAM_PARCELS, where="STPRCLNO_UNFORMATTED IN (" + ",".join(f"'{p}'" for p in pins) + ")", returnGeometry="true", geometryPrecision="6",
              outFields="STPRCLNO_UNFORMATTED,LOCADDRESS,LOCZIP,SUBDIVNAME,sq_ft_res,year_built,num_floors")
    if j.get("exceededTransferLimit"):
        raise RuntimeError("too many")
    return shapes(j, "STPRCLNO_UNFORMATTED")


def ask_state(pins):
    j = query(STATE_PARCELS, where="state_parcel_id IN (" + ",".join(f"'{p}','{pin_dash(p)}'" for p in pins) + ")", returnGeometry="true", geometryPrecision="6",
              outFields="state_parcel_id,prop_add,prop_zip")
    if j.get("exceededTransferLimit"):
        raise RuntimeError("too many")
    return shapes(j, "state_parcel_id")


def shapes(j, key):
    out = {}
    for f in j["features"]:
        rings = sorted((flat(r) for r in (f.get("geometry") or {}).get("rings", [])), key=lambda r: -area_mid(r)[0])
        if rings:
            out[re.sub(r"\D", "", f["attributes"][key])] = (f["attributes"], rings[0])
    return out


def structures(fips):
    """the houses of a county in the National Structure Inventory, by map square; -1 houses when it didn't answer"""
    g = Grid(200)
    n = 0
    try:
        got = json.loads(fetch(NSI + fips, timeout=600))["features"]
    except Exception as e:
        # the inventory is one source of house facts among others: without it the week's sales still go out, and
        # the lots looked up without it aren't kept, so next week's run asks for them again
        log("the national inventory didn't answer:", str(e)[:160])
        return g, -1
    for f in got:
        a = f["properties"]
        if str(a.get("occtype") or "").startswith("RES1") and (a.get("sqft") or 0) >= 300:
            x, y = (a["x"] - LON0) * KX, (a["y"] - LAT0) * KY
            g.add((x, y, x, y), (x, y, a))
            n += 1
    return g, n


def in_lot(g, ring):
    """the biggest house that stands on the lot"""
    return max((q[2] for q in g.near(box(ring)) if inside(q[:2], [ring])), key=lambda a: a["sqft"], default=None)


# A house: [year, living area, first level, upper levels, finished half story or attic, basement, finished basement, garage
# kind, garage area, source]. Source 0: Marion County's records of 2009. 1: Hamilton County's current ones. 2: the National
# Structure Inventory, where the year is the middle of the block's. In 1 and 2 the garage isn't known, and the basement is
# -1 for yes, 0 for none, -2 for not known; in 2 the area of a house with a basement can include some of the basement.
def from_nsi(a):
    two = (a.get("num_story") or 1) >= 2
    q = round(a["sqft"])
    yr = int(a.get("med_yr_blt") or 0)
    return [yr if 1800 <= yr <= TODAY.year else 0, q, q // 2 if two else q, q - q // 2 if two else 0, 0, -1 if a.get("found_type") == "B" else 0, 0, "", 0, 2]


def from_hamilton(a, n):
    q = int(a.get("sq_ft_res") or 0)
    if q < 300:
        return from_nsi(n) if n else None
    f = num(re.sub(r"[^0-9.]", "", str(a.get("num_floors") or "")))
    half = q // 3 if f % 1 else 0
    up = (q - half) // 2 if f >= 2 else 0
    yr = int(a.get("year_built") or 0)
    return [yr if 1800 <= yr <= TODAY.year else 0, q, q - half - up, up, half, (-1 if n.get("found_type") == "B" else 0) if n else -2, 0, "", 0, 1]


def read_cache():
    p = os.environ.get("SALES_CACHE", "")
    try:
        j = json.loads(gzip.open(p, "rt").read())
        if j.get("v") == CACHE_V:
            return j["lots"]
    except Exception:
        pass
    return {}


REDO = set()  # lots looked up while a source didn't answer: used this week, asked again next week


def write_cache(path, lots):
    with gzip.open(path, "wt") as f:
        json.dump({"v": CACHE_V, "lots": {k: v for k, v in lots.items() if k not in REDO}}, f, separators=(",", ":"))


def waters(c):
    """ponds and lakes of one county, by map square"""
    g, n = Grid(), 0
    env = {"geometry": COUNTIES[c][2], "geometryType": "esriGeometryEnvelope", "inSR": "4326"}
    layers = [(LAKES, {"where": "1=1"})] if c == "49" else [(u, {"where": w}) for u, w in HAM_WATER] if c == "29" else [(NHD_WATER, {"where": "ftype IN (390,436)", "outFields": "objectid", **env})]
    for u, q in layers:
        for f in pages(u, returnGeometry="true", geometryPrecision="6", **{"outFields": "OBJECTID", **q}):
            rs = [flat(r) for r in (f.get("geometry") or {}).get("rings", [])]
            for r in rs[:1]:
                a = area_mid(r)[0]
                if a > 400:  # a tenth of an acre: smaller is a pool or a garden pond
                    n += 1
                    g.add(box(r), (r, a / 4046.86, box(r)), 70)
    return g, n


def place_lots(pins):
    """what is known about each lot: [lat, lon, lot sq ft, address, zip, class, subdivision, school, feet to water, acres of the water, house]"""
    lots = {k: v for k, v in read_cache().items() if k in pins}
    every = sorted(p for p in pins if p not in lots)
    log("lots", len(pins), "| known from last time", len(lots), "| new", len(every))
    if not every:
        return lots, 0
    schools = []
    for f in query(SCHOOLS, where="STATE='18'", geometry="-86.72,39.32,-85.84,40.24", geometryType="esriGeometryEnvelope", inSR="4326", outFields="BASENAME,NAME", returnGeometry="true", geometryPrecision="6", maxAllowableOffset="0.00002")["features"]:
        schools.append(([flat(r) for r in f["geometry"]["rings"]], f["attributes"]["BASENAME"] or f["attributes"]["NAME"]))
    log("school districts", len(schools))
    all_lost = 0
    for c, (name, fips, _) in COUNTIES.items():
        new = [p for p in every if p.startswith(c)]
        if not new:
            continue
        water, n = waters(c)
        nsi, m = structures(fips)
        log(name, "| new lots", len(new), "| ponds and lakes", n, "| houses in the national inventory", m)
        subs = Grid()
        if c == "49":
            for f in pages(SUBS, where="1=1", outFields="DEVELOPMENT_NAME,RECORDED_NAME", returnGeometry="true", geometryPrecision="6", maxAllowableOffset="0.00001"):
                a = f["attributes"]
                sn = (a.get("DEVELOPMENT_NAME") or a.get("RECORDED_NAME") or "").strip()
                rs = [flat(r) for r in (f.get("geometry") or {}).get("rings", [])]
                if sn and rs:
                    bs = [box(r) for r in rs]
                    subs.add((min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)), (rs, sn))
        lost = found = with_house = 0
        for at in range(0, len(new), 4000):
            part = new[at : at + 4000]
            got, n1 = many(part, 60, ask_lots if c == "49" else ask_hamilton if c == "29" else ask_state)
            houses, n2 = many(sorted({a["PARCEL_C"].strip() for a, r in got.values() if (a.get("PARCEL_C") or "").strip()}), 150, ask_houses) if c == "49" else ({}, 0)
            lost += n1 + n2
            if n1 + n2 > max(50, len(part) * 0.1):
                raise RuntimeError(f"the maps of {name} County didn't answer for too many lots")
            for pin, (a, ring) in got.items():
                if m < 0:
                    REDO.add(pin)
                size, mid = area_mid(ring)
                b = box(ring)
                wet = [(gap(ring, w[0]), w[1]) for w in water.near(b) if w[2][0] - 60 < b[2] and w[2][2] + 60 > b[0] and w[2][1] - 60 < b[3] and w[2][3] + 60 > b[1]]
                wet = min([w for w in wet if w[0] <= 60], default=None)
                sch = next((s[1] for s in schools if inside(mid, s[0])), "")
                lat, lon = back(*mid)
                n = in_lot(nsi, ring)
                if c == "49":
                    sub = title(next((v[1] for v in subs.near((mid[0], mid[1], mid[0], mid[1])) if inside(mid, v[0])), ""))
                    h = houses.get((a.get("PARCEL_C") or "").strip())
                    h = h + [0] if h else from_nsi(n) if n else None
                    who = (int(a.get("ESTSQFT") or 0), street(a), a.get("ZIPCODE"), int(a.get("PROPERTY_SUB_CLASS") or 0))
                elif c == "29":
                    sub, h = sub_name(a.get("SUBDIVNAME")), from_hamilton(a, n)
                    who = (0, title(a.get("LOCADDRESS")), a.get("LOCZIP"), 0)
                else:
                    sub, h = "", from_nsi(n) if n else None
                    who = (0, title(a.get("prop_add")), a.get("prop_zip"), 0)
                with_house += bool(h)
                lots[pin] = [lat, lon, who[0] or round(size * 10.7639), who[1], str(who[2] or "").strip()[:5], who[3], sub, sch, round(wet[0] * 3.28084) if wet else -1, round(wet[1], 1) if wet else 0, h]
            found += len(got)
            if os.environ.get("SALES_KEEP"):
                write_cache(os.path.join(os.environ["SALES_KEEP"], "lots.json.gz"), lots)
            log("  looked up", at + len(part), "| on the map", found, "| with house facts", with_house, "| didn't answer", lost)
        all_lost += lost
    return lots, all_lost


# ---------- Arie's two rules, measured on the sales ----------
def solve(xs, y):
    """least squares, no constant (the data comes with each subdivision's mean taken off)"""
    k = len(xs[0])
    A = [[sum(r[i] * r[j] for r in xs) for j in range(k)] + [sum(r[i] * v for r, v in zip(xs, y))] for i in range(k)]
    for i in range(k):
        p = max(range(i, k), key=lambda q: abs(A[q][i]))
        A[i], A[p] = A[p], A[i]
        for q in range(k):
            if q != i and abs(A[i][i]) > 1e-9:
                f = A[q][i] / A[i][i]
                A[q] = [u - f * v for u, v in zip(A[q], A[i])]
    return [A[i][k] / A[i][i] if abs(A[i][i]) > 1e-9 else 0.0 for i in range(k)]


ACRES = ((0, 1), (1, 5), (5, 1e9))


def measure(recs):
    use = [r for r in recs if r["sub"] and r["house"] and r["house"][1] >= 600 and r["price"] >= 60000 and 30 < r["price"] / r["house"][1] < 400 and not r["later"]]
    by = collections.defaultdict(list)
    for r in use:
        by[r["sub"]].append(r)
    small = pairs = 0
    bands = collections.defaultdict(lambda: [0, 0])
    X, Y, X2, Y2 = [], [], [], []
    slopes = []
    near = 0
    for s, v in by.items():
        few = v[:: max(1, len(v) // 200)]
        for i, a in enumerate(few):
            for b in few[i + 1 :]:
                if abs((a["date"] - b["date"]).days) > 365 or a["water"] != b["water"]:
                    continue
                lo, hi = sorted((a, b), key=lambda r: r["house"][1])
                d = hi["house"][1] / lo["house"][1] - 1
                if d < 0.1:
                    continue
                ok = lo["price"] / lo["house"][1] > hi["price"] / hi["house"][1]
                k = "10-25%" if d < 0.25 else "25-50%" if d < 0.5 else "over 50%"
                if d >= 0.25:
                    slopes.append(math.log(hi["price"] / lo["price"]) / math.log(1 + d))
                bands[k][0] += ok
                bands[k][1] += 1
                pairs += 1
                small += ok
        if len(v) >= 4:
            f = [(math.log(r["house"][1]), (r["date"] - TODAY).days / 365, 1.0 if r["flip"] else 0.0, (r["house"][0] or 1980) / 10, max(r["house"][5], 0 if r["house"][5] != -1 else 900) / 1000, r["house"][6] / 1000, r["house"][8] / 400 if r["house"][7] == "a" else 0.0, r["house"][8] / 400 if r["house"][7] == "d" else 0.0, 1.0 if r["water"] else 0.0) for r in v]
            t = [math.log(r["price"]) for r in v]
            m = [statistics.fmean(c) for c in zip(*f)]
            mt = statistics.fmean(t)
            X += [[a - b for a, b in zip(q, m)] for q in f]
            Y += [a - mt for a in t]
            if 0 < m[-1] < 1:
                # by the size of the water: up to an acre, up to five, bigger
                near += sum(1 for r in v if r["water"])
                g = [q[:-1] + tuple(1.0 if r["water"] and lo <= r["wac"] < hi else 0.0 for lo, hi in ACRES) for q, r in zip(f, v)]
                m = [statistics.fmean(c) for c in zip(*g)]
                X2 += [[a - b for a, b in zip(q, m)] for q in g]
                Y2 += [a - mt for a in t]
    out = {"pairs": pairs, "smaller_higher": round(small / pairs, 3) if pairs else None, "bands": {k: [round(a / b, 3), b] for k, (a, b) in sorted(bands.items())}}
    if len(X) > 100:
        c = c1 = solve(X, Y)
        out["size"] = round(c[0], 3)  # a house 10% bigger sells for this times 10% more
        out["size_mid"] = round(statistics.median(slopes), 3)  # the same, as the middle of all pairs at least 25% apart
        out["year"] = round(math.exp(c[1]) - 1, 3)
        out["flip"] = [round(math.exp(c[2]) - 1, 3), sum(1 for r in use if r["flip"])]  # bought and sold for much more within a year and a half
        out["n"] = len(X)
    if len(X2) > 100:
        c = solve(X2, Y2)
        sd = math.sqrt(sum((y - sum(a * b for a, b in zip(x, c))) ** 2 for x, y in zip(X2, Y2)) / len(X2))
        out["water"] = {"all": round(math.exp(c1[-1]) - 1, 3), "n": near, "of": len(X2)}
        for i, k in enumerate(("under_1_acre", "1_to_5_acres", "over_5_acres")):
            w = len(c) - 3 + i
            v = sum(x[w] ** 2 for x in X2)
            if v > 20:
                out["water"][k] = [round(math.exp(c[w]) - 1, 3), round(1.96 * sd / math.sqrt(v), 3), sum(1 for r in use if r["water"] and ACRES[i][0] <= r["wac"] < ACRES[i][1])]
    return out


def fixed_up(recs, k):
    """Where fixed-up houses (bought and sold for much more within a year and a half) sold among the similar sales around
    them in the year before, each at the house's size: the quarter, the middle and the three quarters of their places."""
    g = Grid()
    use = [r for r in recs if r["house"] and r["house"][1] >= 500 and not r["later"]]
    for r in use:
        x, y = (r["at"][1] - LON0) * KX, (r["at"][0] - LAT0) * KY
        r["xy"] = (x, y)
        g.add((x, y, x, y), r, 805)
    at, near_by = [], []
    for h in use:
        if not h["flip"] or h["price"] < 120000 or (TODAY - h["date"]).days > 730:
            continue
        x, y = h["xy"]
        v = []
        for r in g.near((x, y, x, y)):
            if r["pin"] == h["pin"] or not 0 < (h["date"] - r["date"]).days <= 365 or math.hypot(r["xy"][0] - x, r["xy"][1] - y) > 805:
                continue
            if abs(r["house"][1] / h["house"][1] - 1) > 0.3 or (r["house"][0] and h["house"][0] and abs(r["house"][0] - h["house"][0]) > 25):
                continue
            v.append(r["price"] * (h["house"][1] / r["house"][1]) ** k)
        if len(v) >= 8:
            at.append(sum(1 for q in v if q <= h["price"]) / len(v))
            near_by.append(len(v))
    if len(at) < 100:
        return None
    q = statistics.quantiles(at, n=4)
    return {"at": [round(x, 2) for x in q], "n": len(at), "sales": round(statistics.median(near_by))}


# ---------- all together ----------
FIELDS = ["address", "zip", "lat", "lon", "price", "date", "dom", "lot", "sub", "school", "water_ft", "water_acres", "year", "sqft", "lev1", "lev2", "half", "base", "base_fin", "gar_kind", "gar_sqft", "before_price", "before_date", "resold_price", "resold_date", "src", "county"]


def main():
    by, fresh = read_sales()
    since = TODAY - dt.timedelta(days=round(MONTHS * 30.44))
    house = lambda c: c.isdigit() and 510 <= int(c) < 520
    pins = {p for p, v in by.items() if any(s[0] >= since and s[2] and house(s[4]) for s in v)}
    lots, lost = place_lots(pins)
    recs, skip = [], collections.Counter()
    # the usual city of each zip, and the subdivision names that at least three lots share (a one-off can be anything)
    cities = collections.defaultdict(collections.Counter)
    names = collections.defaultdict(set)
    for p in pins:
        for s in by[p]:
            if s[6] and s[7]:
                cities[s[6]][s[7]] += 1
            if s[8]:
                names[p[:2], s[8]].add(p)
            # a county's map can call a plat of one lot after a person, so there a name needs two lots
            if p in lots and lots[p] and lots[p][6]:
                names[p[:2], "map", lots[p][6]].add(p)
    for pin in pins:
        l = lots.get(pin)
        if not l:
            skip["not on the county's map"] += 1
            continue
        v = by[pin]
        for i, s in enumerate(v):
            if s[0] < since or not s[2] or not house(s[4]):
                continue
            addr = l[3] if re.match(r"\d", l[3]) else title(s[5])
            if not re.match(r"\d", addr):
                skip["no house number"] += 1
                continue
            prev = next(((x[1], x[0]) for x in reversed(v[:i]) if x[1] >= 10000 and 20 < (s[0] - x[0]).days <= 900), None)
            nxt = next(((x[1], x[0]) for x in v[i + 1 :] if x[2] and x[1] >= s[1] * 1.25 and 20 < (x[0] - s[0]).days <= 730), None)
            sub = l[6] if len(names[pin[:2], "map", l[6]]) >= 2 else (s[8] if len(names[pin[:2], s[8]]) >= 3 else "")
            recs.append({"pin": pin, "county": pin[:2], "addr": addr, "zip": re.sub("^0+$", "", l[4] or s[6]), "at": (l[0], l[1]), "price": s[1], "date": s[0], "dom": s[3], "lot": l[2], "sub": sub, "school": l[7], "wft": l[8], "wac": l[9], "water": 0 <= l[8] <= 50, "house": l[10], "before": prev, "later": nxt, "flip": bool(prev and s[1] >= prev[0] * 1.35 and (s[0] - prev[1]).days <= 550)})
    log("sales kept", len(recs), "| left out", dict(skip))
    last = [r for r in recs if (TODAY - r["date"]).days <= 365]
    info = {}
    for c, (name, _, _) in COUNTIES.items():
        mine = [r for r in recs if r["county"] == c]
        if not mine:
            log(name, "| no sales")
            continue
        year = [r for r in mine if (TODAY - r["date"]).days <= 365]
        end = max(r["date"] for r in mine)
        # how full the last year is: against the fuller of the two years before it, leaving out the newest six weeks, which are always partial
        cut = TODAY - dt.timedelta(days=45)
        a = sum(1 for r in mine if 0 <= (cut - r["date"]).days < 320)
        b = max(sum(1 for r in mine if k <= (cut - r["date"]).days < k + 320) for k in (365, 730))
        months = collections.Counter(r["date"].strftime("%Y-%m") for r in mine)
        log(name, "| by month", dict(sorted(months.items())))
        log(name, "| three years", len(mine), "| last 12 months", len(year), "| with house facts", sum(1 for r in year if r["house"]), "| with a subdivision", sum(1 for r in year if r["sub"]), "| school district", sum(1 for r in year if r["school"]), "| bought shortly before", sum(1 for r in year if r["before"]), "| on the water", sum(1 for r in year if r["water"]), "| last year against the years before", round(a / b, 2) if b else None)
        rules = measure(mine)
        rules["fixed_up"] = fixed_up(mine, rules.get("size") or 0.4)
        log(name, "| rules", json.dumps(rules))
        info[name] = {"sales": len(mine), "year": len(year), "last": end.isoformat(), "share": round(min(a / b, 1), 2) if b else 1, "rules": rules}
    stats = info["Marion"]["rules"]
    marion = [r for r in recs if r["county"] == "49"]
    if info["Marion"]["year"] < 4000 or (TODAY - max(r["date"] for r in marion)).days > 75:
        raise RuntimeError("the sales look incomplete: last week's files stay")
    schools = sorted({r["school"] for r in recs})
    at = {n: i for i, n in enumerate(schools)}
    codes = [v[0] for v in COUNTIES.values()]
    tiles = collections.defaultdict(list)
    iso = lambda d: d.strftime("%Y-%m-%d")
    for r in sorted(recs, key=lambda r: (r["date"], r["addr"]), reverse=True):
        h = r["house"] or [0] * 7 + ["", 0, 0]
        tiles[math.floor(r["at"][0] / TILE[0]), math.floor(r["at"][1] / TILE[1])].append(
            [r["addr"], r["zip"], *r["at"], r["price"], iso(r["date"]), r["dom"], r["lot"], r["sub"], at[r["school"]], r["wft"], r["wac"], h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], h[8], *((r["before"][0], iso(r["before"][1])) if r["before"] else (0, "")), *((r["later"][0], iso(r["later"][1])) if r["later"] else (0, "")), h[9], codes.index(COUNTIES[r["county"]][0])])
    os.makedirs(OUT + "/t", exist_ok=True)
    dump = lambda p, j: open(os.path.join(OUT, p), "w").write(json.dumps(j, separators=(",", ":"), ensure_ascii=False))
    for (a, b), v in tiles.items():
        dump(f"t/{a}_{b}.json", v)
    dump("index.json", {"v": 1, "made": iso(TODAY), "file": "%d-%02d-%02d" % fresh, "last": info["Marion"]["last"], "from": iso(since), "county": "Marion", "state": "IN", "counties": codes, "info": info, "zips": {z: v.most_common(1)[0][0] for z, v in sorted(cities.items()) if sum(v.values()) >= 5 and z[:2] == "46"}, "tile": TILE, "fields": FIELDS, "schools": schools, "tiles": sorted(f"{a}_{b}" for a, b in tiles), "sales": len(recs), "year": len(last), "rules": stats})
    write_cache(os.path.join(OUT, "lots.json.gz"), lots)
    open(os.path.join(OUT, "README.md"), "w").write("# Recorded house sales around Indianapolis (Marion, Hamilton, Hendricks, Johnson)\n\nWritten weekly by `sales/update.py` on the main branch. Don't edit by hand: every run replaces everything here.\nNo names of buyers, sellers or owners are read or kept.\n\n```\n" + "\n".join(LOG) + "\n```\n")
    log("squares", len(tiles), "| biggest", max(len(v) for v in tiles.values()))


if __name__ == "__main__":
    main()
