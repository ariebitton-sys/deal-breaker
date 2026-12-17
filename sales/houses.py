#!/usr/bin/env python3
"""Facts of every house in Hamilton, Hendricks and Johnson counties, by map square, for a house that hasn't sold lately.

Source: the National Structure Inventory of the Army Corps of Engineers (public). Its server doesn't answer web pages, so
the app can't ask it directly. It changes once in a few years: run this by hand, or by changing this file, and the result
goes to the branch "house-data". A row: [lat, lon, area in sq ft, levels, basement (1 yes, 0 no), middle year built of the
block]. No addresses and no names. The area of a house with a basement can include some of the basement.
"""
import collections, json, math, os, sys, time, urllib.request

OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
TILE = (0.02, 0.025)
COUNTIES = {"Hamilton": "18057", "Hendricks": "18063", "Johnson": "18081"}


def fetch(url):
    for k in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (house facts for ariebitton-sys/deal-breaker)"}), timeout=600).read()
        except Exception as e:
            err = e
            time.sleep(5 * 2**k)
    raise err


tiles, count = collections.defaultdict(list), {}
for name, fips in COUNTIES.items():
    n = 0
    for f in json.loads(fetch("https://nsi.sec.usace.army.mil/nsiapi/structures?fips=" + fips))["features"]:
        a = f["properties"]
        if not str(a.get("occtype") or "").startswith("RES1") or (a.get("sqft") or 0) < 300:
            continue
        yr = int(a.get("med_yr_blt") or 0)
        tiles[math.floor(a["y"] / TILE[0]), math.floor(a["x"] / TILE[1])].append([round(a["y"], 5), round(a["x"], 5), round(a["sqft"]), int(a.get("num_story") or 1), 1 if a.get("found_type") == "B" else 0, yr if yr >= 1800 else 0])
        n += 1
    count[name] = n
    print(name, n, flush=True)
assert min(count.values()) > 30000, count
os.makedirs(OUT + "/h", exist_ok=True)
for (a, b), v in tiles.items():
    json.dump(sorted(v), open(f"{OUT}/h/{a}_{b}.json", "w"), separators=(",", ":"))
json.dump({"v": 1, "tile": TILE, "counties": count, "tiles": sorted(f"{a}_{b}" for a, b in tiles)}, open(OUT + "/index.json", "w"), separators=(",", ":"))
open(OUT + "/README.md", "w").write("# House facts by map square: Hamilton, Hendricks and Johnson counties, Indiana\n\nWritten by `sales/houses.py` on the main branch, from the National Structure Inventory (US Army Corps of Engineers). No addresses, no names.\n")
print("squares", len(tiles), "biggest", max(map(len, tiles.values())))
