#!/usr/bin/env python3
"""What a bathroom is worth around Indianapolis, by school district, measured on recorded sales (v165).

Run by hand, not weekly:  python3 sales/baths.py <branch sales-data> <branch research-house-facts-out>
It prints SL_BATH, the table that source/src/pipeline_ui_y.jsx uses, and each number's range.

The sales are the app's own. The bathrooms are of Indiana's real property tables of 2025, without the owners' names. Each
house is compared with others in its neighborhood and month, with size, bedrooms, levels, basement, garage, lot, decade,
condition and grade held the same. A district's own number is pulled to the middle of the districts by how unsure it is.
"""
import collections, glob, gzip, json, os, sys
import numpy as np, pandas as pd

SALES, FACTS = sys.argv[1], sys.argv[2]
CO = {"49": "Marion", "29": "Hamilton", "32": "Hendricks", "41": "Johnson"}
KEYS = [1.0, 2.0, 2.5, 3.0, 3.5, 4.0]  # against 1.5; 4 is 4 and more


def sales():
    idx = json.load(open(os.path.join(SALES, "index.json")))
    lots = json.load(gzip.open(os.path.join(SALES, "lots.json.gz")))["lots"]
    at, near = {}, collections.defaultdict(list)
    for pin, v in lots.items():
        k = (round(v[0], 5), round(v[1], 5))
        at.setdefault((v[3],) + k, pin)
        near[k].append(pin)
    rows = []
    for f in glob.glob(os.path.join(SALES, "t", "*.json")):
        for r in json.load(open(f)):
            d = dict(zip(idx["fields"], r))
            k = (round(d["lat"], 5), round(d["lon"], 5))
            pin = at.get((d["address"],) + k) or (near[k][0] if len(near.get(k, [])) == 1 else None)
            if pin:
                rows.append({**d, "pin": pin})
    return pd.DataFrame(rows), idx


def houses():
    D = pd.read_csv(os.path.join(FACTS, "dwelling.csv.gz"), dtype=str, keep_default_na=False)
    D["pin"] = D.PARCEL_NUMBER.str.replace(r"\D", "", regex=True)
    n = lambda c: pd.to_numeric(D[c], errors="coerce").fillna(0)
    H = pd.DataFrame({"pin": D.pin, "occ": D.OCCUPANCY_CODE, "ac": D.CENTRAL_AIR_CONDITIONING, "story": n("STORY_HEIGHT"), "attic": n("ATTIC_FINISHED_LIVING_AREA"), "bcode": n("BASEMENT_CODE"),
                      "bsfin": n("BASEMENT_FINISHED_LIVING_AREA"), "area": n("FLOORS_TOTAL_FINISHED_LIV_AREA"), "beds": n("TOTAL_BEDROOMS"), "garsf": n("GARAGE_SQFT")})
    # Marion's townships write either all the full baths, or only what's beyond the first; the number of plumbing fixtures
    # tells which: a kitchen sink and a water heater are 2, a full bath 3, a half one 2
    full, half, fix = n("NUMBER_OF_FULL_BATHS").values, n("NUMBER_OF_HALF_BATHS").values, n("TOTAL_PLUMBING_FIXTURES").values
    mar = (D.pin.str[:2] == "49").values
    F, sure = full.copy(), np.ones(len(D), bool)
    more = mar & (fix > 0) & (fix - 2 - 2 * half >= 3 * (full + 1))
    F[more] = full[more] + 1
    none = mar & (fix <= 0) & (full == 0)
    F[none] = 1
    sure[mar & (fix <= 0) & (full > 0)] = False
    sure[F == 0] = False
    H["b"] = np.minimum(np.maximum(F, 1) + 0.5 * np.minimum(half, 2), 4.0)
    H["sure"] = sure
    H = H[(H.occ == "1") & (H.pin.map(H.pin.value_counts()) == 1)].set_index("pin")
    I = pd.read_csv(os.path.join(FACTS, "improve.csv.gz"), dtype=str, keep_default_na=False)
    I["pin"] = I.PARCEL_NUMBER.str.replace(r"\D", "", regex=True)
    d = I[I.IMPROVEMENT_TYPE_CODE == "DWELL"].drop_duplicates("pin").set_index("pin")
    g = I[I.IMPROVEMENT_TYPE_CODE == "DETGAR"].assign(q=lambda t: pd.to_numeric(t.IMPROVEMENT_SIZE, errors="coerce").fillna(0)).groupby("pin").q.sum()
    H["yr"] = pd.to_numeric(d.YEAR_CONSTRUCTED, errors="coerce").reindex(H.index)
    H["cond"], H["grade"], H["det"] = d.CONDITION_CODE.reindex(H.index), d.GRADE.reindex(H.index).replace("", "?"), g.reindex(H.index).fillna(0)
    return H


def prep(S, H):
    x = S.merge(H, left_on="pin", right_index=True)
    x = x[x.sure & x.area.between(600, 4500) & (x.price >= 40000) & (x.lot > 0) & ~(x.before_price > 0) & ~(x.resold_price > 0)].copy()
    x["co"] = x.pin.str[:2]
    x["lp"], x["la"] = np.log(x.price), np.log(x.area) - 7.2
    x["mon"] = x.date.str[:7] + x.co
    sub = x["sub"].fillna("").str.strip()
    cell = np.floor(x.lat / 0.008).astype(int).astype(str) + "_" + np.floor(x.lon / 0.010).astype(int).astype(str)
    x["nb"] = np.where((sub != "") & (sub.map(sub.value_counts()) >= 5), "s:" + sub + "|" + x.co, "c:" + cell)
    y = x.yr.where(x.yr > 1800, x.year.where(x.year > 1800)).fillna(1950)
    x["dec"] = (np.floor(y / 10) * 10).clip(1890, 2020).astype(int)
    x["st"], x["bd"] = x.story.replace(0, 10), x.beds.clip(0, 6)
    return x


def fit(x):
    """{bathrooms: (log of the price against 1.5, its standard error)}; what's the same in a neighborhood or a month drops out"""
    Z = {f"b{v:g}": x.b == v for v in KEYS}
    Z.update({f"bd{v:g}": x.bd == v for v in sorted(x.bd.unique()) if v != 3})
    Z.update(la=x.la, la2=x.la**2, fin=np.minimum(x.bsfin, 2000) / 1000, att=np.minimum(x.attic, 1500) / 1000, ga=np.minimum(x.garsf, 1000) / 400, gd=np.minimum(x.det, 1000) / 400, ll=np.log(x.lot.clip(1500, 90000)), ac=x.ac == "Y")
    Z.update({f"bc{v}": x.bcode == v for v in (1, 2, 3, 4)})
    for c, k in (("st", 6), ("cond", 7), ("grade", 14)):
        Z.update({f"{c}{v}": x[c] == v for v in x[c].value_counts().index[1:k]})
    Z.update({f"dec{v}": x.dec == v for v in sorted(x.dec.unique()) if v != 1950})
    M = np.column_stack([x.lp.values] + [np.asarray(v, float) for v in Z.values()])
    codes = [pd.factorize(x.nb)[0], pd.factorize(x.mon)[0]]
    for _ in range(80):
        old = M.copy()
        for c in codes:
            n = np.maximum(np.bincount(c), 1)
            for k in range(M.shape[1]):
                M[:, k] -= (np.bincount(c, M[:, k]) / n)[c]
        if np.abs(M - old).max() < 1e-9:
            break
    y, W = M[:, 0], M[:, 1:]
    ok = W.std(0) > 1e-7
    W, names = W[:, ok], [k for k, o in zip(Z, ok) if o]
    G = np.linalg.pinv(W.T @ W)
    beta = G @ (W.T @ y)
    U = np.zeros((codes[0].max() + 1, W.shape[1]))
    np.add.at(U, codes[0], W * (y - W @ beta)[:, None])  # unsure by neighborhood, not by sale
    se = np.sqrt(np.diag(G @ (U.T @ U) @ G) * len(U) / (len(U) - 1))
    r = dict(zip(names, zip(beta, se)))
    return {v: r[f"b{v:g}"] for v in KEYS if f"b{v:g}" in r}


def middle(b, v):
    """the middle of the districts, how sure it is, and how much they really differ beyond what few sales would give by
    chance (DerSimonian and Laird)"""
    w = 1 / v
    mu = (w * b).sum() / w.sum()
    t2 = max(0.0, ((w * (b - mu) ** 2).sum() - (len(b) - 1)) / (w.sum() - (w**2).sum() / w.sum()))
    w = 1 / (v + t2)
    return (w * b).sum() / w.sum(), w.sum() ** -0.5, t2


def rising(b, w):
    """a house with more bathrooms never comes out cheaper: neighbors that cross are averaged by how sure they are"""
    out = []
    for v, q in zip(b, w):
        out.append([v, q, 1])
        while len(out) > 1 and out[-2][0] > out[-1][0]:
            (v2, q2, n2), (v1, q1, n1) = out.pop(), out.pop()
            out.append([(v1 * q1 + v2 * q2) / (q1 + q2), q1 + q2, n1 + n2])
    return [v for v, _, n in out for _ in range(n)]


if __name__ == "__main__":
    S, idx = sales()
    x = prep(S, houses())
    pct = lambda t: "  ".join(f"{k:g}: {np.expm1(b):+.1%} (±{1.96 * s:.1%})" for k, (b, s) in t.items())
    print(f"{len(S):,} sales with the lot's number, {len(x):,} used, up to {idx['last']}")
    every = fit(x)
    print("all four   ", pct(every))
    print("Marion     ", pct(fit(x[x.co == "49"])))
    raw, count = {}, {}
    for s, q in x.groupby("school"):
        n = q.b.value_counts()
        if 0 <= s < len(idx["schools"]) and len(q) >= 500 and n.get(1.5, 0) >= 40 and n.get(2.0, 0) >= 60:
            raw[idx["schools"][int(s)]], count[idx["schools"][int(s)]] = {k: v for k, v in fit(q).items() if v[1] < 0.3 and n.get(k, 0) >= 15}, len(q)
    table = {}
    for k in KEYS:
        have = [a for a in raw if k in raw[a]]
        b, v = np.array([raw[a][k][0] for a in have]), np.array([raw[a][k][1] ** 2 for a in have])
        mid, sm, t2 = middle(b, v)
        print(f"{k:g} against 1.5: the middle of {len(have)} districts {np.expm1(mid):+.1%} (±{1.96 * sm:.1%}), they really differ by about ±{t2**.5:.1%}")
        for a in raw:
            if k in raw[a] and t2 > 0:
                b0, v0 = raw[a][k][0], raw[a][k][1] ** 2
                table.setdefault(a, {})[k] = ((b0 / v0 + mid / t2) / (1 / v0 + 1 / t2), (1 / (1 / v0 + 1 / t2)) ** 0.5)
            else:
                table.setdefault(a, {})[k] = (mid, (sm**2 + t2) ** 0.5)
    out = {}
    for a, t in [("all", every)] + sorted(table.items()):
        ks = [1.0, 1.5] + KEYS[1:]
        v = rising([t[k][0] if k != 1.5 else 0.0 for k in ks], [1 / t[k][1] ** 2 if k != 1.5 else 1e9 for k in ks])
        out[a] = (count.get(a, len(x)), v)
        print(f"{a:52} n={out[a][0]:6,} | {pct(t)}\n{'':63}  used: " + "  ".join(f"{k:g}: {np.expm1(b):+.1%}" for k, b in zip(ks, v)))
    print("\nSL_BATH")
    for a, (n, v) in out.items():
        print(json.dumps(a), [n] + [round(float(b), 4) for b in v])
