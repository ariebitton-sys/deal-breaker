# counts only: why one county's sales are left out
import collections, io, re, sys, zipfile
sys.argv = ["x", "/tmp/x"]
src = open("sales/update.py").read().split("\nif __name__")[0]
exec(compile(src, "update.py", "exec"))
pn = lambda a: re.sub(r"\D", "", a["P2_1_Parcel_Num_Verified"] or "") or re.sub(r"\D", "", a["A1_Parcel_Number"] or "")
for y in (2026, 2025, 2024):
    z = zipfile.ZipFile(io.BytesIO(fetch(SDF % y, timeout=900)))
    lots = collections.defaultdict(list)
    shape = collections.defaultdict(collections.Counter)
    for r in rows(z, "SALEPARCEL"):
        lots[r["SDF_ID"]].append(r)
    why = collections.defaultdict(collections.Counter)
    mon = collections.defaultdict(collections.Counter)
    for r in rows(z, "SALEDISC"):
        c = r["County_ID"].zfill(2)
        if c not in COUNTIES:
            continue
        n = COUNTIES[c][0]
        if not real_sale(r, round(num(r["E1_Sales_Price"]) / 100), 1e5 if (r.get("P2_16_Valid_Trending") or "").upper() == "Y" else 0):
            continue
        sid = r["SDF_ID"]
        d = day(r["C7_Conveyance_Date"]) or day(r["P2_13_Date_Sale"])
        q = lots.get(sid, [])
        m = re.sub(r"\d", "9", re.sub(r"^([A-Z])\d\d-", r"\1cc-", sid))[:14]
        pin = re.sub(r"\D", "", q[0]["P2_1_Parcel_Num_Verified"] or "") or re.sub(r"\D", "", q[0]["A1_Parcel_Number"] or "") if q else ""
        w = ("no date" if not d else "no parcel row" if not q else "%d rows, %d lots, says %d, same address %s" % (min(len(q), 4), len({pn(x) for x in q}), min(num(r["C9_Num_Parcels"]), 4), len({(x["A5_Street1"] or "").strip().upper() for x in q}) == 1) if len(q) > 1 else "says several parcels" if num(r["C9_Num_Parcels"]) > 1 else "odd id " + m if not (sid[:1] == "C" and sid[1:3] == c and sid[3:4] == "-") else "parcel number: %d digits, %s" % (len(pin), "this county" if pin.startswith(c) else "not this county") if len(pin) != 18 or not pin.startswith(c) else "ok")
        why[n][w] += 1
        if d:
            mon[n, w[:14]][d.strftime("%y-%m")] += 1
    for n in why:
        print("[OUT]", y, n, dict(why[n].most_common(16)))
