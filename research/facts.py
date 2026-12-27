#!/usr/bin/env python3
"""What the state's assessment tables know about each house around Indianapolis: bedrooms, bathrooms, size, basement,
garage, year and condition. Run once, to measure on recorded sales how much a bathroom is worth in each area.

Source: Indiana's real property tables of 2025 (public, Indiana Geographic Information Office). Only the two tables about
the buildings are read, DWELLING and IMPROVE. The PARCEL table, where the owners' names are, is never opened, and columns
of assessed values are left out.
"""
import collections, csv, gzip, io, json, re, subprocess, sys

GDB, OUT = sys.argv[1], sys.argv[2]
COUNTIES = {"49": "Marion", "29": "Hamilton", "32": "Hendricks", "41": "Johnson"}
LEAVE = re.compile(r"value|cost|adjust|circuit|breaker|assess|^av|owner|name$|address|phone|mail|shape|objectid|globalid", re.I)


def say(*a):
    print(*a, flush=True)


j = json.loads(subprocess.run(["ogrinfo", "-json", "-so", "-nocount", GDB], capture_output=True, text=True).stdout)
say("tables:", ", ".join(l["name"] for l in j["layers"]))
done = 0
for l in j["layers"]:
    kind = next((k for k in ("DWELLING", "IMPROVE") if re.fullmatch(r"(.*[_.])?" + k, l["name"].upper())), None)
    if not kind:
        continue
    cols = [f["name"] for f in l["fields"]]
    keep = [c for c in cols if not LEAVE.search(c)]
    pin = next(c for c in cols if "parcel" in c.lower())
    say(f"\n{l['name']}: the lot's number is in {pin}\n  kept: {', '.join(keep)}\n  left out: {', '.join(c for c in cols if c not in keep)}")
    where = " OR ".join(f"\"{pin}\" LIKE '{c}%'" for c in COUNTIES)
    p = subprocess.Popen(["ogr2ogr", "-f", "CSV", "/vsistdout/", GDB, "-sql", f'SELECT {", ".join(chr(34) + c + chr(34) for c in keep)} FROM "{l["name"]}" WHERE {where}'], stdout=subprocess.PIPE)
    n, full, seen = collections.Counter(), collections.Counter(), collections.defaultdict(collections.Counter)
    with gzip.open(f"{OUT}/{kind.lower()}.csv.gz", "wt", compresslevel=9, newline="") as g:
        w = csv.writer(g)
        w.writerow(keep)
        for r in csv.DictReader(io.TextIOWrapper(p.stdout, encoding="utf-8", errors="replace", newline="")):
            w.writerow([(r[c] or "").strip() for c in keep])
            c = COUNTIES[r[pin].strip()[:2]]
            n[c] += 1
            for k in keep:
                v = (r[k] or "").strip()
                if v not in ("", "0", "00", "0.0"):
                    full[c, k] += 1
                if k != pin and len(seen[k]) < 400:
                    seen[k][v] += 1
    if p.wait():
        sys.exit("ogr2ogr failed")
    say("  rows:", dict(n))
    for k in keep:
        say(f"  {k}: filled in", {c: f"{full[c, k] / n[c]:.0%}" for c in n}, "| e.g.", seen[k].most_common(9))
    done += 1
assert done == 2, "a table is missing"
