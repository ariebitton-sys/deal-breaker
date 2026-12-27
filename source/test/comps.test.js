// v135: the sales the state recorded around the house, each comp's price moved to this house's size (smaller houses sell
// for more per square foot), and houses on the water against houses that aren't. v134: how well each comp matches (half a mile, a year, school district, roads between, the house itself), what is
// around the house, and which comps make the average. v133: the map of this house and the sold houses, with distances. v132: Deal analysis › Comps (the sold houses behind the ARV, with their files), and a deal added by n8n from the
// wholesalers' emails: it opens with its data, has no grade or profit until rehab and hold time are in, and can be
// marked dead.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const assert1 = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
};

(async () => {
  const drive = makeDrive();
  const A = "5116 Sample Drive, Indianapolis, IN 46241";
  // as "Kappa · Indianapolis flip deals daily email" writes it: no Drive summary, only the fields it knows
  const id = drive.add(A + ".json", {
    address: A, sqft: 1584, yearBuilt: 2002, arv: 229900, purchase: 119900, holdMonths: 0, useRepairBuilder: false, manualRepair: 0, photosUrl: "https://photos.example.com/a", analysisDate: "2026-12-17", stage: "analyzing", stageHistory: [], actuals: [],
    mgmt: {
      source: "Wholesaler",
      contacts: [{ id: "c1", role: "Wholesaler", roles: ["Wholesaler"], name: "", company: "Example Wholesale LLC", phone: "", email: "" }],
      docs: [{ id: "d1", type: "link", url: "https://mls.example.com/share", name: "The seller’s comps", date: "2026-12-16", kind: "Comps" }],
      comps: [
        { id: "w1", address: "5244 Sample Dr, Indianapolis, IN 46241", price: 213900, date: "2026-10", sqft: 1212, year: 2001, src: "web", raw: { style: "Ranch-style", stories: "One story", basement: "None (slab)", garage: "2-car attached" } },
        { id: "w2", address: "3113 Sample Ct, Indianapolis, IN 46241", price: 218000, date: "2026-08", sqft: 1445, year: 0, src: "web" },
      ],
      found: { garage: "Two-car garage", at: "2026-12-17T08:01:00.000Z", by: "Example Wholesale LLC", sent: "2026-12-16", score: 78, ask: 119900, arv: 229900, check: "ok", lo: 215000, hi: 240000, sales: 3, estimate: 206700, beds: 3, baths: 2, dom: 61, domArea: 61, rehab: 0, rent: 1400, due: "", showing: "Vacant on Lockbox", condition: "הגג בן 15 שנה", mail: "https://mail.google.com/mail/#all/1", page: "" },
      log: [{ id: "l1", ts: "2026-12-17T08:01:00.000Z", by: "automation", text: "Added from the deal emails (Example Wholesale LLC). Asking $119,900, seller’s ARV $229,900.", auto: true }],
    },
    schema: 2, savedBy: "automation", savedAt: "2026-12-17T08:01:00.000Z",
  });
  drive.add("2245 Elmwood Ave, Lakewood, OH 44107.json", { address: "2245 Elmwood Ave, Lakewood, OH 44107", sqft: 1300, holdMonths: 5, arv: 232000, purchase: 118000, useRepairBuilder: false, manualRepair: 42000, stage: "analyzing", mgmt: { source: "MLS" } });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  t.win.confirm = () => true;
  // the official maps: the Census geocoder, the county's lots, subdivisions and street classes, the railroads.
  // Leaflet stands in for the real one (unpkg)
  const PLACES = { "5116 Sample": [39.7, -86.25], "5244 Sample": [39.7, -86.2416], "3113 Sample": [39.7289, -86.25], "5301 Sample": [39.70002, -86.25002], "8 Other": [39.7012, -86.2515] };
  const SCHOOL = { "3113 Sample": "Other Township Schools" };
  // the weekly file of recorded sales, as sales/update.py writes it (made-up houses)
  const F = ["address", "zip", "lat", "lon", "price", "date", "dom", "lot", "sub", "school", "water_ft", "water_acres", "year", "sqft", "lev1", "lev2", "half", "base", "base_fin", "gar_kind", "gar_sqft", "before_price", "before_date", "resold_price", "resold_date"];
  const sale = (address, at, price, date, sqft, o = {}) => {
    const r = { address, zip: "46241", lat: at[0], lon: at[1], price, date, dom: 0, lot: 7200, sub: "Sample Trails", school: 0, water_ft: -1, water_acres: 0, year: sqft ? 2001 : 0, sqft, lev1: sqft, lev2: 0, half: 0, base: 0, base_fin: 0, gar_kind: sqft ? "a" : "", gar_sqft: sqft ? 440 : 0, before_price: 0, before_date: "", resold_price: 0, resold_date: "", ...o };
    return F.map((k) => r[k]);
  };
  const wet = { water_ft: 12, water_acres: 2.4 };
  const SALES = [
    sale("5244 Sample Dr", [39.7, -86.2416], 213900, "2026-10-14", 1212, { sub: "Other Estates" }),
    sale("5301 Sample Dr", [39.70002, -86.25002], 232000, "2026-11-20", 1500),
    sale("5120 Sample Dr", [39.7004, -86.2504], 236000, "2026-09-10", 1500, { before_price: 120000, before_date: "2026-03-02" }),
    sale("5130 Sample Dr", [39.7006, -86.2506], 130000, "2026-05-10", 1520, { resold_price: 245000, resold_date: "2026-11-05" }),
    sale("5140 Sample Dr", [39.7007, -86.2507], 310000, "2026-08-10", 0),
    sale("5150 Sample Dr", [39.7008, -86.2508], 720000, "2026-08-11", 1500),
    sale("5160 Sample Dr", [39.7009, -86.2509], 232000, "2026-07-11", 1584, wet),
    sale("5162 Sample Dr", [39.7010, -86.2509], 238000, "2025-08-11", 1584, wet),
    sale("5164 Sample Dr", [39.7011, -86.2509], 229000, "2025-06-11", 1584, wet),
    sale("5170 Sample Dr", [39.7012, -86.2502], 231000, "2025-05-11", 1584),
    sale("5172 Sample Dr", [39.7012, -86.2503], 235000, "2026-02-11", 1584),
    sale("5116 Sample Dr", [39.7, -86.25], 141000, "2024-05-01", 1584),
    sale("77 Far Rd", [39.712, -86.25], 200000, "2026-05-11", 1584, { sub: "Elsewhere" }),
  ];
  const tiles = {};
  SALES.forEach((r) => {
    const k = `${Math.floor(r[2] / 0.02)}_${Math.floor(r[3] / 0.025)}`;
    (tiles[k] = tiles[k] || []).push(r);
  });
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const INDEX = { v: 1, made: day(2), file: day(8), last: "2026-11-30", from: "2023-12-17", county: "Marion", state: "IN", tile: [0.02, 0.025], fields: F, schools: ["Sample Township Schools"], tiles: Object.keys(tiles), sales: SALES.length, year: 9, rules: { pairs: 184804, smaller_higher: 0.746, size: 0.4, water: { "1_to_5_acres": [0.009, 0.016, 569], over_5_acres: [0.15, 0.04, 169] } } };
  const read = [];
  let salesDown = true;
  const fetch0 = t.win.fetch;
  t.win.fetch = async (u, o) => {
    const m = String(u).match(/(raw\.githubusercontent\.com|cdn\.jsdelivr\.net).*sales-data\/(.+)$/);
    if (!m) return fetch0(u, o);
    read.push(m[2]);
    if (salesDown) throw new TypeError("Failed to fetch");
    const j = m[2] === "index.json" ? INDEX : tiles[m[2].slice(2, -5)];
    return { ok: !!j, status: j ? 200 : 404, json: async () => JSON.parse(JSON.stringify(j)) };
  };
  const asked = [];
  let roadsDown = true;
  const box = ([y, x], d = 0.00018) => ({ rings: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });
  t.win.__jsonpMock = async (url) => {
    const u = decodeURIComponent(url);
    if (/geocoding\.geo/.test(url)) {
      const a = (u.match(/address=([^&]+)/) || [])[1] || "";
      asked.push(a);
      const k = Object.keys(PLACES).find((x) => a.startsWith(x));
      return { result: { addressMatches: k ? [{ matchedAddress: a, coordinates: { y: PLACES[k][0] + 0.0002, x: PLACES[k][1] }, addressComponents: { state: "IN", city: "INDIANAPOLIS", streetName: k.split(" ")[1].toUpperCase(), zip: "46241" }, geographies: { Counties: [{ NAME: "Marion County" }], "Unified School Districts": [{ BASENAME: SCHOOL[k] || "Sample Township Schools" }] } }] : [] } };
    }
    if (/MapIndyProperty\/MapServer\/10/.test(url)) {
      if (/PROPERTY_SUB_CLASS>=300/.test(u)) return { features: [{ attributes: { STNUMBER: "900", FULL_STNAME: "YARD RD", PROPERTY_SUB_CLASS_DESCRIPTION: "IND SCRAP YARD-399" }, geometry: box([39.703, -86.25]) }] };
      const no = (u.match(/STNUMBER='(\d+)'/) || [])[1];
      const k = Object.keys(PLACES).find((x) => x.startsWith(no + " "));
      return { features: k ? [{ attributes: { PARCEL_C: "90" + no, STNUMBER: no, PRE_DIR: " ", STREET_NAME: k.split(" ")[1].toUpperCase(), ZIPCODE: "46241", ESTSQFT: 7200, PROPERTY_SUB_CLASS: no === "8" ? 550 : 510, LEGAL_DESCRIPTION_: "SAMPLE TRAILS SEC 1 L 40" }, geometry: box(PLACES[k]) }] : [] };
    }
    // the county's house records of 2009, and its ponds: one behind 5244
    if (/IndyBrownfields\/MapServer\/31/.test(url)) {
      assert1(!/ONAME|OWNER|MAIL|OLDAGE|outFields=\*/.test(u), "the house record is asked without owners");
      return { features: /'905116'/.test(u) ? [{ attributes: { PARCCARD: "1", YEARBUILT: "2002", LIVINGAR: 1584, LEV1AREA: 1584, BSMTAREA: 0, GAR1: "Garage- Attached- Fr", GAR1A: 440 } }] : [] };
    }
    if (/OpenData_Hydro\/MapServer\/1/.test(url)) return { features: /-86\.2416/.test(u) ? [{ attributes: { OBJECTID: 1 }, geometry: box([39.7005, -86.2416], 0.0003) }] : [] };
    if (/MapIndyProperty\/MapServer\/19/.test(url)) return { features: [{ attributes: { DEVELOPMENT_NAME: /-86\.2416/.test(u) ? "Other Estates" : "Sample Trails", RECORDED_NAME: "SAMPLE TRAILS SEC 1" } }] };
    if (/OpenData_Transportation\/MapServer\/21/.test(url)) {
      if (roadsDown) throw new Error("down");
      return { features: [{ attributes: { FULL_STNAME: "COUNTY LINE RD", T_FARE: "PRIMARY ARTERIAL", LANES: 4 }, geometry: { paths: [[[-86.245, 39.69], [-86.245, 39.71]]] } }, { attributes: { FULL_STNAME: "I-65", T_FARE: "FREEWAY", LANES: 6 }, geometry: { paths: [[[-86.262, 39.69], [-86.262, 39.71]]] } }] };
    }
    if (/Transportation\/MapServer\/9/.test(url)) return { features: [{ attributes: { NAME: "Sample Southern Rlwy" }, geometry: { paths: [[[-86.2509, 39.69], [-86.2509, 39.71]]] } }] };
    throw new Error("not asked in this test: " + url.slice(0, 90));
  };
  const L = { dots: [], pins: [], rings: [], lines: [], fit: null };
  const thing = (o, list) => {
    const me = { ...o, bindPopup: (el) => ((me.pop = el), me), addTo: () => (list && list.push(me), me), getElement: () => me.el };
    return me;
  };
  const fakeMap = { setView: () => fakeMap, fitBounds: (b) => ((L.fit = b), fakeMap), invalidateSize() {}, remove() {}, on() {}, off() {}, getSize: () => ({ x: 1100, y: 420 }), latLngToContainerPoint: (p) => ({ x: 550 + (p[1] + 86.25) * 10000, y: 210 - (p[0] - 39.7) * 10000 }), containerPointToLatLng: (p) => p };
  t.win.L = {
    map: () => fakeMap,
    tileLayer: () => ({ addTo() {} }),
    layerGroup: () => {
      const g = { addTo: () => g, clearLayers: () => g };
      return g;
    },
    circle: (c, o) => thing({ c, o }, L.rings),
    circleMarker: (c, o) => thing({ c, o }, L.dots),
    polyline: (c, o) => thing({ c, o }, L.lines),
    divIcon: (o) => o,
    marker: (c, o) => thing({ c, o, el: t.win.document.createElement("div") }, L.pins),
  };
  const { doc, click, btn, setVal, field, settle, sleep, nav } = t;
  const wait = async (n = 10) => {
    await sleep(60);
    await settle(n);
  };
  const saved = () => JSON.parse(drive.files[id].content);
  const until = async (f) => {
    for (let i = 0; i < 120 && !f(); i++) await sleep(50);
    return f();
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);

  console.log("1. A deal added from the emails, on the dashboard");
  await t.dash(/^Properties/);
  const row = (re) => [...doc.querySelectorAll("tr.dt-row")].find((r) => re.test(r.textContent));
  const tile = (l) => [...doc.querySelectorAll(".pf-tile")].find((x) => x.textContent.includes(l)).querySelector("b").textContent;
  assert(row(/5116 Sample/) && /\$120K \/ \$230K/.test(row(/5116 Sample/).textContent), "in the list with its price and ARV");
  const other = [...row(/2245 Elmwood/).textContent.matchAll(/\$[\d,]{5,}/g)].map((m) => m[0]).pop();
  assert(!/\$8\d,\d{3}/.test(row(/5116 Sample/).textContent) && tile("Projected profit") === other, "no projected profit before rehab and hold time are in, and the total leaves it out");

  console.log("2. Its Overview");
  await click(row(/5116 Sample/));
  await wait();
  const card = doc.querySelector(".fnd");
  assert(card && /Example Wholesale LLC sent it on 12\/16\/2026/.test(card.textContent) && /Email score 78 of 100/.test(card.textContent), "who sent it, when, and its score");
  assert(/Supported by the sales: \$215,000 to \$240,000, 3 sales/.test(card.textContent) && /61, area median 61/.test(card.textContent) && /3 \/ 2/.test(card.textContent) && /הגג בן 15 שנה/.test(card.textContent), "the ARV check, days on market, beds and baths, condition");
  assert(!/Seller's rehab estimate|Offers due/.test(card.textContent), "what the email didn't say isn't shown");
  assert(/—/.test(tile("Deal grade")) && /—/.test(tile("Max allowable offer")), "no grade and no offer price yet");

  console.log("3. Comps");
  assert(/Flip analysis.*Comps/.test(doc.querySelector(".sb-pnav").textContent) && /^Comps3$/.test(nav(/^Comps/).textContent), "Comps in Deal analysis, with its count (two houses and a link)");
  await click(nav(/^Comps/));
  const rows = () => [...doc.querySelectorAll("tr[data-comp]")];
  const kpi = (i) => doc.querySelectorAll(".cmp .kpi-tile")[i].textContent;
  const rowOf = (a) => rows().find((r) => r.textContent.includes(a));
  const match = (a) => parseInt(rowOf(a).querySelector(".cmp-v").textContent, 10);
  // the opened checks, without what each one takes off the match; and what they take off together
  const checks = () => [...doc.querySelectorAll(".cmp-ck-i")].map((x) => [...x.querySelectorAll("span, b, em")].map((y) => (y.firstChild ? y.firstChild.textContent : "")).join("")).join("|");
  const less = () => [...doc.querySelectorAll(".cmp-ck small")].reduce((a, x) => a + parseInt(x.textContent.slice(1), 10), 0);
  await until(() => rows().length === 2 && !/Checking/.test(doc.querySelector(".cmp-houses").textContent));
  assert(/Try again/.test(doc.querySelector(".cmp-around").textContent) && /road map didn't answer/.test(doc.querySelector(".cmp-around").textContent), "a map service that doesn't answer says so");
  await click(rowOf("5244").querySelector(".cmp-v"));
  assert(/StyleRanch/.test(checks()) && /Levels1/.test(checks()) && /BasementNone/.test(checks()) && /Garage2 cars, attachedthis house: 2 cars/.test(checks()), "the found page's words, read into the same facts");
  assert(less() === 100 - match("5244") && new RegExp(`^${match("5244")}% match: 100, less \\d+ for what's different and \\d+ for what isn't known\\. What isn't known takes off what houses nearby usually lose on it`).test(doc.querySelector(".cmp-ck-s").textContent), "v161: the match is 100% less what each fact takes off, written next to it");
  await click(rowOf("5244").querySelector(".cmp-v"));
  assert(match("5244") >= 50 && match("5244") < 80 && rowOf("5244").querySelector(".cmp-v.fair") && /10\/2026/.test(rowOf("5244").textContent) && /Found online/.test(rowOf("5244").textContent) && /\$176/.test(rowOf("5244").textContent), "a sold house within half a mile: month, source, price per sq ft");
  assert(match("3113") < 50 && rowOf("3113").querySelector(".cmp-v.weak") && /2\.0 mi away · other school district/.test(rowOf("3113").textContent) && rows()[1] === rowOf("3113"), "two miles away in another school district: under 50%, with the reasons, and last");
  await click(rowOf("3113").querySelector(".cmp-v"));
  assert(/It's outside your rules, so it counts in the value only if you tick it\.$/.test(doc.querySelector(".cmp-ck-s").textContent) && /Distance\u2212(55|60)%2\.0 mi/.test(doc.querySelector(".cmp-ck").textContent), "and its checks say why it isn't counted");
  await click(rowOf("3113").querySelector(".cmp-v"));
  assert(/^1 counted, \d+% match$/.test(doc.querySelector(".cmp-houses .dcard-r").textContent) && parseInt(doc.querySelector(".cmp-houses .dcard-r").textContent.slice(11), 10) === match("5244"), "v161: the match of the houses that count, on the card");
  roadsDown = false;
  await click(btn(/Try again/, doc.querySelector(".cmp-around")));
  await until(() => /County Line Rd/.test(rowOf("5244").textContent));
  assert(/across County Line Rd/.test(rowOf("5244").textContent) && /other subdivision/.test(rowOf("5244").textContent), "the main road between them, and the other subdivision");
  const ar = doc.querySelector(".cmp-around").textContent;
  assert(/Not on one\. The nearest is County Line Rd, 0\.3 mi away/.test(ar) && /I-65, 0\.6 mi away/.test(ar) && /Sample Southern Rlwy, under 0\.1 mi away, next to the lot/.test(ar) && /1 within 0\.3 mi\. The nearest is 900 Yard Rd, Scrap Yard, 0\.2 mi away/.test(ar), "around the house: the main road, the highway, the tracks at the back, the scrap yard");
  assert(/basemap=satellite/.test(doc.querySelector(".cmp-look a").href) && /39\.7%2C-86\.25/.test(doc.querySelector(".cmp-look a").href), "a link to the satellite view of the lot");
  const z = JSON.parse(decodeURIComponent(doc.querySelector(".cmp-find").href.split("searchQueryState=")[1]));
  assert(Math.abs((z.mapBounds.north - z.mapBounds.south) * 69 - 1) < 0.02 && z.filterState.doz.value === "12m" && z.filterState.con.value === false && z.filterState.sqft.min === 1200, "Zillow's sold houses in the half mile around it, last 12 months, houses about its size");
  assert(/^Value from your ticked comps\$238,000by 1 house, \$150 per sq ft$/.test(kpi(0)) && /3% below your comps/.test(kpi(2)), "the selected comps leave the weak one out, and the value is at this house's size: a 1,212 sq ft house at $213,900 comes to $238,000 at 1,584");
  assert(/^Value from the state's recorded sales—the recorded sales didn't load$/.test(kpi(1)) && !/recorded sales/.test(kpi(2)), "the recorded sales' estimate says when they didn't load, and the ARV is only set against your comps");
  const verdict = () => (doc.querySelector(".cmp-verdict") || { textContent: "" }).textContent.trim();
  assert(/^One comp is too few to tell if the ARV is supported\. \$229,900 is 3% below your only comp\.$/.test(verdict()), "v154: one line says what they mean for the ARV, and that one house is too few");
  assert(!/Average sale per sq ft/.test(doc.querySelector(".cmp").textContent), "no average per sq ft that leaves the size out");
  const use = (a) => rowOf(a).querySelector(".cmp-use");
  assert(use("5244").checked && !use("3113").checked, "ticked by the match");
  await click(use("3113"));
  assert(/\$232,000/.test(kpi(0)) && /\$226,000 to \$238,000 by 2 houses, \$146 per sq ft$/.test(kpi(0)), "ticking it in counts it, with the range they make");
  await click(use("3113"));
  assert(/\$238,000by 1 house, /.test(kpi(0)), "and out again");

  console.log("3a. The recorded sales");
  // v163: they're in the one list of sold houses, not in a list of their own
  const rec = () => doc.querySelector(".cmp-houses");
  assert(/The state's record of sales didn't load/.test(rec().textContent) && !rec().querySelector("[data-sale]") && !doc.querySelector(".cmp-recn") && read.filter((x) => x === "index.json").length >= 2, "both addresses of the file tried, and a file that doesn't load says so");
  assert(/Smaller houses sell for more per sq ft\. So in both estimates each sale's price is moved/.test(doc.querySelector(".cmp-rule").textContent), "the size rule is told without its numbers");
  salesDown = false;
  await click(btn(/Try again/, rec().querySelector(".cmp-err")));
  await until(() => rec().querySelector("[data-sale]"));
  const sold = () => [...rec().querySelectorAll("[data-sale]")];
  const saleOf = (a) => sold().find((r) => r.textContent.includes(a));
  assert(sold().length === 7 && !/Show all/.test(rec().textContent) && sold().every((r) => /State record/.test(r.textContent) && !r.querySelector(".cmp-use").checked) && !saleOf("5244") && !saleOf("5116") && !saleOf("77 Far") && !saleOf("5162"), "within half a mile and a year, without this house and the comps already here");
  assert(/75% of the time, in 184,804 pairs/.test(doc.querySelector(".cmp-rule").textContent), "the size rule with what was measured");
  assert(/^Price confirmed by the state$/.test(rowOf("5244").querySelector(".cmp-ok").textContent) && /Found online/.test(rowOf("5244").textContent) && /Found online/.test(rowOf("3113").textContent) && !rowOf("3113").querySelector(".cmp-ok"), "a comp found online that the state recorded at the same price says so, next to where it came from");
  const all2 = [...rec().querySelectorAll("[data-comp], [data-sale]")];
  const pcts = all2.map((r) => parseInt(r.querySelector(".cmp-v").textContent, 10));
  assert(all2.length === 9 && pcts.every((p, i) => !i || p <= pcts[i - 1]) && all2.indexOf(rowOf("5244")) > 0 && all2[8] === rowOf("3113"), "v163: one list, the best matches first, whatever they came from: " + pcts.join(", "));
  assert(/23% smaller \(price adjusted\)/.test(rowOf("5244").textContent) && /\$238,000 at this size/.test(rowOf("5244").textContent) && /on a pond/.test(rowOf("5244").textContent), "its size, its price at this house's size, and the pond behind it");
  assert(/Bought 03\/02\/2026 for \$120,000, likely renovated/.test(saleOf("5120").textContent) && /\$241,000/.test(saleOf("5120").textContent), "a house bought cheap half a year before: likely renovated");
  assert(/Resold 11\/05\/2026 for \$245,000/.test(saleOf("5130").textContent) && /likely before a rehab/.test(saleOf("5130").textContent) && sold().indexOf(saleOf("5130")) > sold().indexOf(saleOf("5120")), "one resold for much more: sold before its rehab, and lower in the list");
  assert(/Its size isn't on record/.test(saleOf("5140").textContent) && /doesn't fit its recorded size/.test(saleOf("5150").textContent) && !/sq ft/.test(saleOf("5150").querySelector(".c-size").textContent), "a newer house, and one whose price can't fit its old size, without a size");
  assert(/^State record: every house sale the state has within half a mile, up to 11\/30\/2026\. .*Bedrooms, bathrooms, style and condition aren't in it\..*The 8 sales in it that are like this house, going back two years because one has too few, make the estimate Value from the state's recorded sales, ticked or not\.$/.test(doc.querySelector(".cmp-recn .cmp-hint").textContent), "one year has too few similar sales to say what it would sell for, so two are read, and it says so");
  assert(/^Value from the state's recorded sales\$238,000\$237,000 to \$239,000 by 8 similar sales$/.test(kpi(1)) && /3% below your comps, 3% below the recorded sales$/.test(kpi(2)), "the two estimates side by side, and the ARV against each");
  assert(/^The ARV is supported\. \$229,900 is 3% below your only comp and 3% below the recorded sales\.$/.test(verdict()) && doc.querySelector(".cmp-verdict.ok"), "v154: the recorded sales agree: supported");
  const near6 = [200, 210, 220, 230, 240, 250, 260, 270, 280].map((v) => ({ g: { fits: true }, worth: v * 1000, s: { sqft: 1500, year: 2000 } }));
  const R = t.win.slRange([...near6, { g: { fits: false }, worth: 9e5, s: { sqft: 1500 } }, { g: { fits: true }, worth: 9e5, s: { sqft: 1500, later: {} } }, { g: { fits: true }, worth: 9e5, s: { sqft: 3000 } }], { sqft: 1500, year: 2001 }, { rules: { fixed_up: { at: [0.5, 0.75, 0.9], n: 1604 } } });
  assert(R.n === 9 && R.lo === 240000 && R.mid === 260000 && R.hi === 272000, "enough of them: a fixed-up house is put where fixed-up houses landed, not in the middle, and without weak, far bigger or unrenovated ones");
  assert(/Last recorded sale\$141,000, 05\/01\/2024/.test(doc.querySelector(".cmp-home").textContent) && /Levels12009 record/.test(doc.querySelector(".cmp-home").textContent) && /BasementNone2009 record/.test(doc.querySelector(".cmp-home").textContent), "this house: its last recorded sale, and the county's old record where nothing newer is known");
  assert(/WaterNo pond or lake within 650 ft/.test(doc.querySelector(".cmp-around").textContent), "no water next to it");
  const water = () => doc.querySelector(".cmp-water");
  assert(/In Sample Trails, no clear difference in the last 2 years/.test(water().textContent) && /On the water \(3\)/.test(water().textContent) && /Not on the water \(4\)/.test(water().textContent) && /ponds up to 5 acres made no clear difference, lakes over 5 acres added about 15%/.test(water().textContent), "the water: one sale in a year is too few, so two years are compared, in the same subdivision");
  await click(saleOf("5120").querySelector(".cmp-use"));
  assert(rows().length === 2 && !saleOf("5120").querySelector(".cmp-use").checked && /What does its listing say\?/.test(rec().textContent), "v163: ticking one asks for its listing first, and nothing counts yet");
  await click(btn(/^No listing, count it as recorded$/, rec()));
  assert(rows().length === 3 && !saleOf("5120") && !doc.querySelector(".cmp-chk") && /likely renovated/.test(rowOf("5120").textContent) && /State record/.test(rowOf("5120").textContent) && !/Price confirmed/.test(rowOf("5120").textContent) && /1,500 sq ft/.test(rowOf("5120").textContent) && /^Check listing/.test(rowOf("5120").querySelector(".c-beds").textContent) && rowOf("5120").querySelector(".cmp-use").checked, "and one with no listing counts as it was recorded, still marked as the state's");
  assert(/^Value from the state's recorded sales\$238,000\$237,000 to \$239,000 by 8 similar sales$/.test(kpi(1)) && /The 8 sales in it that are like this house/.test(rec().textContent), "v154: and it still counts in the recorded sales' estimate, which doesn't move");
  await click(rowOf("5120").querySelector('[aria-label^="Remove"]'));
  await wait(4);
  assert(rows().length === 2 && saleOf("5120") && !saleOf("5120").querySelector(".cmp-use").checked, "v163: removed from the comps, it's back in the list as the state has it");
  // the same house or not
  const M = (a, price, date) => t.win.slMatch({ address: a, price, date }, [{ address: "1230 S Pine St", price: 200000, date: "2026-05-10" }]);
  assert(M("1230 South Pine Street, Indianapolis", 201000, "2026-05").same && !M("1230 N Pine St", 200000, "2026-05") && !M("1230 S Pine Ct", 200000, "2026-05") && !M("1230 S Pine St", 200000, "2024-05") && M("1230 S Pine St", 250000, "2026-05").same === false, "South Pine Street is S Pine St; north, a court, or two years apart aren't the same sale");
  assert(t.win.slRange(near6.slice(0, 5), { sqft: 1500, year: 2001 }, null, "Marion") === null, "five similar sales are too few");
  const H = t.win.slHouse([1948, 1400, 1000, 0, 400, 500, 0, "d", 280]);
  assert(H.levels === "1.5" && H.base === "half" && H.fin === "no" && H.gar === "1" && H.garKind === "detached", "the county's areas read as a story and a half, half an unfinished basement and a detached one-car garage");
  const lake = [200, 210, 205, 208].map((v, i) => ({ address: i + " A", price: v * 1000, sqft: 1500, date: "2026-06-01", mi: 0.2, sub: "X", water: i < 2 ? { ft: 5, ac: 9 } : 0 }));
  assert(t.win.slWaterTest({ sqft: 1500, sub: "X" }, lake, 0.4, "2026-12-17").diff === null, "two houses on the water say nothing yet");
  const many = [260, 270, 265, 268, 200, 205, 202, 208].map((v, i) => ({ address: i + " A", price: v * 1000, sqft: 1500, date: "2026-06-01", mi: 0.2, sub: "X", water: i < 4 ? { ft: 5, ac: 9 } : 0 }));
  const w = t.win.slWaterTest({ sqft: 1500, sub: "X" }, many, 0.4, "2026-12-17");
  assert(w.clear && Math.round(w.diff * 100) === 30 && w.months === 12, "four on a lake at 30% more, in one year: clear");

  console.log("3b. This house, and a comp by hand");
  const homeCard = () => doc.querySelector(".cmp-home");
  assert(/Bedrooms3/.test(homeCard().textContent) && /SubdivisionSample Trails/.test(homeCard().textContent) && /School districtSample Township Schools/.test(homeCard().textContent) && /Lot7,200 sq ft/.test(homeCard().textContent) && /StyleNot known/.test(homeCard().textContent) && /Garage2 cars/.test(homeCard().textContent), "this house: what the email and the county know, and what's missing");
  await click(btn(/^Edit$/, homeCard()));
  await setVal(field("Style", homeCard()), "Ranch");
  await setVal(field("Levels", homeCard()), "1");
  await setVal(field("Basement", homeCard()), "none");
  assert(!/Basement finished/.test(homeCard().textContent), "no basement: nothing to ask about finishing it");
  await setVal(field("Garage", homeCard()), "2");
  await setVal(field("Garage type", homeCard()), "attached");
  await click(btn(/^Save$/, homeCard()));
  assert(/StyleRanch/.test(homeCard().textContent) && /BasementNone/.test(homeCard().textContent) && /Garage2 cars, attached/.test(homeCard().textContent), "filled in by hand");

  await click(btn(/Add a sold house/));
  const form = () => doc.querySelector(".cmp-houses .cmp-form");
  assert(btn(/^Save$/, form()).disabled && /Add the address, the sold price and the date it sold\./.test(form().textContent), "an address, a price and (v154) a date are needed");
  await setVal(field("Address", form()), "5301 Sample Dr, Indianapolis, IN 46241");
  await setVal(field("Sold price", form()), 240000);
  await setVal(field("Sold on", form()), day(-20));
  assert(btn(/^Save$/, form()).disabled && /is still ahead\. Check the date it sold\./.test(form().textContent), "v154: a date that hasn't come yet isn't taken");
  await setVal(field("Sold on", form()), "2026-11-20");
  await setVal(field("Square feet", form()), 1500);
  await setVal(field("Beds", form()), 3);
  await setVal(field("Baths", form()), 2);
  await setVal(field("Year built", form()), 2003);
  await setVal(field("Style", form()), "Ranch");
  await setVal(field("Levels", form()), "1");
  await setVal(field("Basement", form()), "none");
  await setVal(field("Garage", form()), "1");
  await setVal(field("Garage type", form()), "attached");
  await setVal(field("Days on market", form()), 12);
  await setVal(field("Condition when sold", form()), "reno");
  await setVal(field("Link", form()), "www.zillow.com/x");
  await setVal(field("Notes", form()), "Same street");
  await click(btn(/^Save$/, form()));
  await until(() => rowOf("5301") && match("5301") === 97 && !/Checking/.test(doc.querySelector(".cmp-houses").textContent));
  assert(!form() && rows().length === 3 && rows()[0] === rowOf("5301") && /1-car garage.*Typed in.*Same street.*97% match3% different.*under 0\.1 mi.*\$240,000.*11\/20\/2026.*1,500 sq ft.*\$160.*3 \/ 2.*built 2003/.test(rows()[0].textContent) && !/Found online/.test(rows()[0].textContent), "a house added by hand, all of it known: 97%, only the smaller garage takes off, and it's first in the table");
  await click(rows()[0].querySelector(".cmp-v"));
  const ck = checks();
  assert(/Garage1 car, attachedthis house: 2 cars, attached/.test(ck) && /SubdivisionSample Trailsthis house: Sample Trails/.test(ck) && /Road between themNone/.test(ck) && /Days on market12/.test(ck), "every check, next to this house");
  await click(rows()[0].querySelector(".cmp-v"));
  assert(!doc.querySelector(".cmp-ck"), "closed again");
  assert(rowOf("5301").querySelector("a").href === "https://www.zillow.com/x" && /zillow\.com\/homes\/5244/.test(rowOf("5244").querySelector("a").href), "its own link, or Zillow's page for the address");
  await click(rowOf("5244").querySelector('[aria-label^="Edit"]'));
  assert(/10\/2026, day not known/.test(form().textContent), "a sale known by month says so");
  await setVal(field("Baths", form()), 1.5);
  await click(btn(/^Save$/, form()));
  assert(/10\/2026/.test(rowOf("5244").textContent) && /— \/ 1\.5/.test(rowOf("5244").textContent) && /0\.5 bath less/.test(rowOf("5244").textContent), "edited: the month stays, and half a bath counts");
  await click(rowOf("3113").querySelector('[aria-label^="Remove"]'));
  assert(rows().length === 2, "removed");
  await click(btn(/Add a sold house/));
  await setVal(field("Address", form()), "8 Other Ct, Indianapolis, IN 46241");
  await setVal(field("Sold price", form()), 150000);
  await setVal(field("Sold on", form()), "2025-06-10");
  await click(btn(/^Save$/, form()));
  await until(() => /condo/.test((rowOf("8 Other") || doc.createElement("i")).textContent));
  assert(match("8 Other") < 50 && !use("8 Other").checked && /sold 1\d months ago/.test(rowOf("8 Other").textContent) && /condo/.test(rowOf("8 Other").textContent), "a condo by the county's records, sold over a year ago: under 50%, and it isn't counted");
  await click(rowOf("8 Other").querySelector('[aria-label^="Remove"]'));
  const look = doc.querySelector(".cmp-note textarea");
  await setVal(look, "מגרש גרוטאות מאחור");
  look.dispatchEvent(new t.win.FocusEvent("focusout", { bubbles: true }));
  await wait(4);

  console.log("4. The map");
  assert(rows().map((r) => r.children[0].textContent + " " + r.children[3].textContent).join("|") === "1 under 0.1 mi|2 0.4 mi", "each sold house's number and distance in the table");
  await until(() => L.pins.slice(-2).map((x) => x.o.icon.html).join("") === "<i>1</i><b>$240K</b><i>2</i><b>$214K</b>");
  const last = (list, n) => list.slice(-n);
  const pins = last(L.pins, 3);
  assert(pins[0].o.icon.html === "<b>This house</b>" && Math.abs(pins[0].c[0] - 39.7) < 1e-5 && /v-strong/.test(pins[1].o.icon.className) && /v-fair/.test(pins[2].o.icon.className), "this house in the middle of its lot, and the sold ones colored by match, with the table's numbers");
  assert(Math.round(last(L.rings, 1)[0].o.radius) === 805 && L.fit.length === 4 && Math.abs((L.fit[1][0] - L.fit[0][0]) * 69 - 1) < 0.01, "half a mile around this house, and the map fits it and them");
  assert(L.lines.some((x) => x.o.color === "#EA580C") && L.lines.some((x) => x.o.dashArray), "the main roads and the tracks are drawn");
  assert(/5301 Sample.*97% match: 1-car garage.*\$240,000, sold 11\/20\/2026.*1,500 sq ft, \$160 per sq ft.*under 0.1 mi from this house/.test(pins[1].pop.textContent) && pins[1].pop.querySelector("a").href === "https://www.zillow.com/x", "a pin's details and link");
  assert(asked.filter((a) => a.startsWith("5244")).length === 1 && JSON.parse(t.win.localStorage.getItem("kappa_place_v4"))["5244 Sample Dr, Indianapolis, IN 46241"].sub === "Other Estates", "each address looked up once, and kept in the browser");
  await click(btn(/Add a sold house/));
  await setVal(field("Address", form()), "9 Nowhere St");
  await setVal(field("Sold price", form()), 200000);
  await setVal(field("Sold on", form()), day(30));
  await click(btn(/^Save$/, form()));
  await until(() => /wasn't found/.test(doc.querySelector(".cmp-map").textContent));
  assert(/9 Nowhere St wasn't found on the map/.test(doc.querySelector(".cmp-map").textContent) && asked.includes("9 Nowhere St, Indianapolis, IN") && /9%20Nowhere%20St%2C%20Indianapolis/.test(rowOf("9 Nowhere").querySelector("a").href), "a street alone is looked for in this house's city; one that isn't found says so");
  const n0 = asked.filter((a) => a.startsWith("9 Nowhere")).length;
  PLACES["9 Nowhere"] = [39.7021, -86.2502];
  await click(btn(/Try again/, doc.querySelector(".cmp-map")));
  assert(rowOf("9 Nowhere").querySelector(".cmp-v").textContent === "…" && match("5301") === 97 && !/Checking each house/.test(doc.querySelector(".cmp-houses").textContent), "v163: only the house that's being looked for waits; the rest of the list stays as it is");
  await until(() => /0\.\d mi/.test(rowOf("9 Nowhere").children[3].textContent) && !/wasn't found/.test(doc.querySelector(".cmp-map").textContent));
  assert(asked.filter((a) => a.startsWith("9 Nowhere")).length > n0 && !/wasn't found/.test(doc.querySelector(".cmp-map").textContent) && /0\.\d mi/.test(rowOf("9 Nowhere").children[3].textContent), "v154: asked again with Try again, and now it's found");
  await click(rowOf("9 Nowhere").querySelector('[aria-label^="Remove"]'));

  console.log("4b. v154: what the comps can't hide");
  const addComp = async (address, price, date, sqft) => {
    await click(btn(/Add a sold house/));
    await setVal(field("Address", form()), address);
    await setVal(field("Sold price", form()), price);
    await setVal(field("Sold on", form()), date);
    await setVal(field("Square feet", form()), sqft);
  };
  await addComp("5172 Sample Drive", 235000, "2026-02-11", 2100);
  await click(btn(/^Save$/, form()));
  await until(() => rowOf("5172") && /the county had 1,584 sq ft/.test(rowOf("5172").textContent));
  assert(/2,100 sq ft/.test(rowOf("5172").textContent) && /Price confirmed by the state/.test(rowOf("5172").textContent), "a listing's size far from the county's: both are shown, next to the green Price confirmed by the state");
  await click(btn(/^use it$/, rowOf("5172")));
  assert(/1,584 sq ft/.test(rowOf("5172").textContent) && !/the county had/.test(rowOf("5172").textContent), "one click takes the county's");
  await addComp("5172 Sample Dr", 236000, "2026-02-20", 1584);
  assert(btn(/^Save$/, form()).disabled && /This sale is in your comps already: 5172 Sample Drive\./.test(form().textContent), "the same sale isn't taken twice, however the street is written");
  await click(btn(/^Cancel$/, form()));
  await addComp("5140 Sample Dr", 95000, "2026-08-10", 1584);
  await click(btn(/^Save$/, form()));
  await addComp("5164 Sample Dr", 240000, "2026-06-11", 1584);
  await click(btn(/^Save$/, form()));
  await until(() => rowOf("5140") && rowOf("5164") && !/Checking/.test(doc.querySelector(".cmp-houses").textContent));
  assert(/Far from the rest: \$95,000 for this house/.test(rowOf("5140").textContent) && (doc.querySelectorAll(".cmp-t .cmp-no").length >= 1), "a price far from the rest is marked in the list");
  assert(/^The comps don't settle the ARV\. .*One comp is far from the rest: 5140 Sample Dr\. Without it the comps say \$2\d\d,000, and the ARV is \d% below that\./.test(verdict()), "and in the line under the estimates, with what they say without it: " + verdict());
  for (const a of ["5172", "5140", "5164"]) await click(rowOf(a).querySelector('[aria-label^="Remove"]'));

  console.log("5. Files");
  const fin = doc.querySelector('.cmp input[type="file"]');
  Object.defineProperty(fin, "files", { value: [new t.win.File(["%PDF a"], "MLS sheet.pdf", { type: "application/pdf" }), new t.win.File(["x"], "zillow shot.png", { type: "image/png" })], configurable: true });
  fin.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await until(() => doc.querySelectorAll(".cmp .dtile").length === 3);
  assert([...doc.querySelectorAll(".cmp .dtile")].map((x) => x.querySelector(".dtile-name").textContent).join("|") === "The seller’s comps|MLS sheet.pdf|zillow shot.png", "two files uploaded at once, next to the link");
  const s = await until(() => (saved().mgmt.docs.length === 3 && saved().mgmt.comps.length === 2 ? saved() : null));
  assert(s && s.mgmt.docs.every((d) => d.kind === "Comps") && s.mgmt.comps.some((c) => c.address.startsWith("5301") && c.date === "2026-11-20") && s.mgmt.found.score === 78 && s.mgmt.compHome.style === "Ranch" && s.mgmt.compHome.garKind === "attached" && !("gar" in s.mgmt.compHome) && !("beds" in s.mgmt.compHome) && s.mgmt.compLook === "מגרש גרוטאות מאחור" && s.mgmt.comps.every((c) => c.use === undefined), "saved with the deal, only what was typed; what the email said stays");
  const ch = s.mgmt.log.flatMap((l) => (l.changes || []).map((c) => c.text)).join(" | ");
  assert(/Comps: added 5301 Sample/.test(ch) && /Comps: removed 3113 Sample/.test(ch) && /Comps: this house's details updated/.test(ch), "the activity log says what changed");
  await click(nav(/^Documents/));
  await click(doc.querySelector('[data-folder="comps"]'));
  assert(doc.querySelectorAll(".dsc .dtile").length === 3, "the same files in Documents › Comps");

  console.log("6. Rehab and hold time in: a grade");
  await click(nav(/^Flip analysis/));
  await setVal(field("Hold time"), 5);
  await click([...doc.querySelectorAll(".grp-head")].find((x) => /Rehab estimate/.test(x.textContent)).querySelector("button:not(.grp-btn)") || [...doc.querySelectorAll(".grp-head")].find((x) => /Rehab estimate/.test(x.textContent)));
  await setVal(field("Total repair estimate"), 35000);
  await click(nav(/^Overview/));
  assert(!/^—$/.test(tile("Deal grade")) && /\$/.test(tile("Max allowable offer")), "the deal is graded");

  console.log("6b. Hamilton, Hendricks and Johnson counties");
  {
    const g = t.win;
    const marion = g.__jsonpMock;
    const asked2 = [];
    const at = { "410 Maple": [40.04, -86.01, "Hamilton"], "77 Cedar": [39.76, -86.4, "Hendricks"], "12 Walnut": [39.48, -86.06, "Johnson"] };
    g.__jsonpMock = async (url) => {
      const u = decodeURIComponent(url);
      asked2.push(u);
      assert1(!/OWN|DEEDED|MAIL|outFields=\*/.test(u), "no owner is asked for: " + u.slice(0, 200));
      const q = (re) => (u.match(re) || [])[1] || "";
      if (/geocoding\.geo/.test(url)) {
        const k = Object.keys(at).find((x) => q(/address=([^&]+)/).startsWith(x));
        return { result: { addressMatches: k ? [{ matchedAddress: k.toUpperCase(), coordinates: { y: at[k][0], x: at[k][1] }, addressComponents: { state: "IN", city: "X", streetName: k.split(" ")[1].toUpperCase(), zip: "46000" }, geographies: { Counties: [{ NAME: at[k][2] + " County" }] } }] : [] } };
      }
      if (/HamCoParcelsPublic\/MapServer\/0/.test(url)) return { features: [{ attributes: { LOCADDRESS: "410 S Maple St", LOCZIP: "46999", SUBDIVNAME: "Wrong zip", sq_ft_res: 900 }, geometry: box([40, -86]) }, { attributes: { LOCADDRESS: "410 Maplewood Dr", LOCZIP: "46000", SUBDIVNAME: "Another street", sq_ft_res: 5000 }, geometry: box([40.1, -86]) }, { attributes: { LOCADDRESS: "410 Maple St", LOCZIP: "46000", SUBDIVNAME: "Sample Farms Sec 2", PROPCLASS: "510", sq_ft_res: 1800, year_built: 1998, num_floors: "2" }, geometry: box([40.04, -86.01]) }] };
      if (/HamCoHydro\/FeatureServer\/14/.test(url) && /FCode=39000/.test(u)) return { features: [{ attributes: { OBJECTID: 1 }, geometry: box([40.0405, -86.01], 0.0003) }] };
      if (/HamCoHydro\/FeatureServer\/16/.test(url)) return { features: [] };
      if (/Address_Points_of_Indiana_Current/.test(url)) return { features: /geohousenum='77'/.test(u) ? [{ attributes: { geohousenum: "77", geostreetname: "OTHER", state_parcel_id: "1" } }, { attributes: { geofulladdress: "77 CEDAR CREEK LN", state_parcel_id: "2" } }, { attributes: { geohousenum: "77", geostreetname: "CEDAR", state_parcel_id: "32" } }] : [] };
      if (/Parcel_Boundaries_of_Indiana_Current/.test(url)) return { features: /state_parcel_id='32'/.test(u) ? [{ attributes: { dlgf_prop_class_code: "510" }, geometry: box([39.76, -86.4]) }] : /-86\.06/.test(u) ? [{ attributes: { prop_add: "14 WALNUT ST" }, geometry: box([39.4803, -86.06]) }, { attributes: { prop_add: "12 WALNUT ST", dlgf_prop_class_code: "510" }, geometry: box([39.48, -86.06]) }] : [] };
      if (/NHD_Local_Resolution\/FeatureServer\/1/.test(url)) {
        assert1(/ftype IN \(390,436\)/.test(u), "only lakes and ponds");
        return { features: [] };
      }
      throw new Error("not asked in this test: " + url.slice(0, 90));
    };
    const HOUSES = { "index.json": { tile: [0.02, 0.025], tiles: ["2002_-3441", "1988_-3456", "1974_-3443"] }, "h/2002_-3441.json": [[40.04, -86.01, 2300, 2, 1, 1995]], "h/1988_-3456.json": [[39.76, -86.4, 300, 1, 0, 1975], [39.76001, -86.4, 1640, 1, 1, 1975], [39.7603, -86.4, 5000, 2, 0, 1975]], "h/1974_-3443.json": [[39.48, -86.06, 1240, 2, 0, 1985]] };
    const f1 = g.fetch;
    g.fetch = async (u, o) => {
      const m = String(u).match(/raw\.githubusercontent\.com.*house-data\/(.+)$/);
      return m ? { ok: !!HOUSES[m[1]], status: 200, json: async () => JSON.parse(JSON.stringify(HOUSES[m[1]])) } : f1(u, o);
    };
    const a = await g.cmpPlace("410 Maple St, Noblesville, IN 46000");
    assert(a.sub === "Sample Farms" && a.house.sqft === 1800 && a.house.year === 1998 && a.house.levels === "2" && a.house.base === "yes" && a.house.src === 1 && !a.house.yearAbout && !("gar" in a.house) && a.water && a.water.ft > 0 && !a.part, "Hamilton: the lot by its address and zip, the county's size, year and floors, the basement from the federal list, and the pond behind it");
    const hamUp = g.__jsonpMock;
    g.__jsonpMock = async (url) => {
      if (/hamiltoncounty/.test(url)) throw new Error("answered 522");
      if (/Address_Points/.test(url)) return { features: [{ attributes: { geohousenum: "410", geostreetname: "MAPLE", state_parcel_id: "29" } }] };
      if (/Parcel_Boundaries/.test(url)) return { features: [{ attributes: { dlgf_prop_class_code: "510" }, geometry: box([40.04, -86.01]) }] };
      return hamUp(url);
    };
    const a2 = await g.cmpPlace("410 Maple St, Noblesville, IN 46000");
    assert(a2.part === 1 && a2.house.src === 2 && a2.house.sqft === 2300 && a2.water === 0 && a2.lot > 0, "Hamilton's server is down: the state's maps and the federal list, and it's asked again next time");
    g.__jsonpMock = async (url) => {
      if (/geocoding\.geo/.test(url)) throw new Error("down");
      return hamUp(url);
    };
    assert((await g.cmpPlace("410 Maple St, Noblesville, IN 46000").catch((e) => e.message)) === "the geocoder didn't answer", "a geocoder that is down isn't an address that wasn't found");
    g.__jsonpMock = hamUp;
    const b = await g.cmpPlace("77 Cedar Ln, Avon, IN 46000");
    assert(b.house.sqft === 1640 && b.house.year === 1975 && b.house.yearAbout && b.house.sqftBase && b.house.base === "yes" && b.house.src === 2 && b.water === 0 && b.cls === "510", "Hendricks: the lot by its address point, and the biggest building on it, marked as not exact");
    const c = await g.cmpPlace("12 Walnut St, Franklin, IN 46000");
    assert(c.house.sqft === 1240 && c.house.levels === "2" && c.house.base === "none" && !c.house.sqftBase && Math.abs(c.at[0] - 39.48) < 1e-5, "Johnson: no address point, so the lot whose own address it is");
    const gr = g.cmpGrade({ sqft: 1640, year: 1975, yearAbout: true, sqftBase: true, base: "yes" }, { sqft: 1500, year: 1990, base: "yes", date: day(40), type: "sf" }, { mi: 0.2 });
    assert(gr.items.find((i) => i.k === "year").s === "na" && /about 1975/.test(JSON.stringify(gr.items)) && /may include the basement/.test(JSON.stringify(gr.items)), "a block's middle year isn't set against a house's own year");
    assert(g.cmpYears({ year: 1960, block: 2008 }, { year: 2006, yearAbout: true }) === -2 && g.cmpYears({ year: 1960 }, { year: 2006, yearAbout: true }) === null && g.cmpYears({ year: 1960 }, { year: 1990 }) === 30, "a block is set against this house's block");
    const ix = { counties: ["Marion", "Hendricks"], zips: { 46123: "Avon" }, fields: [...F, "src", "county"], schools: [], rules: { size: 0.4, fixed_up: { n: 900, at: [0.5, 0.7, 0.9] } }, info: { Hendricks: { share: 0.3, rules: { n: 4000, size: 0.3 } }, Johnson: { rules: { n: 400, size: 0.5 } } } };
    assert(g.slSize(ix, "Hendricks") === 0.3 && g.slSize(ix, "Johnson") === 0.4 && g.slRule(ix, "Hendricks", "fixed_up").county === "Marion", "each county's own rules, and Marion's where it has too few sales");
    const row2 = g.slSale([...sale("9 Cedar Ln", [39.76, -86.4], 250000, "2026-06-01", 1500, { zip: "46123", base: -1, gar_kind: "", gar_sqft: 0 }), 2, 1], ix);
    assert(g.slAddr(row2) === "9 Cedar Ln, Avon, IN 46123" && row2.base === "yes" && row2.yearAbout && row2.county === "Hendricks" && !row2.gar && g.slToComp(row2).year === 0, "a sale with its own city, not Indianapolis, and its block's year isn't saved as its own");
    const s5 = (sub, mi) => ({ sub, mi });
    assert(g.slSubNear([s5("Kings Sec 2", 0.02), s5("Kings Sec 1", 0.05), s5("Penrose", 0.06), s5("Far", 0.4)]) !== "" && g.slSubNear([s5("A", 0.01), s5("B", 0.02), s5("C", 0.03)]) === "", "a subdivision no map names: its neighbors', when they agree");
    const rw = (worth, base, d) => ({ worth, s: { sqft: 1500, year: 1975, src: 2, base }, g: { fits: !d, score: d ? 40 : 70, items: d ? [{ k: "date", s: "bad" }] : [] } });
    const v7 = [200, 205, 210, 215, 220, 225].map((v) => rw(v * 1000, "none", v > 215));
    assert(g.slRange([...v7, rw(400000, "yes")], { sqft: 1500, year: 1975, base: "none" }, ix, "Hendricks").n === 6, "houses with a basement aren't mixed in where the size may count it, and one that's out only by its date is");
    assert(/sold 2 years ago/.test(g.cmpGrade({}, { date: day(23.4 * 30.44) }, {}).items.find((i) => i.k === "date").t), "a sale from almost two years ago says 2 years");
    g.__jsonpMock = marion;
    g.fetch = f1;
  }

  console.log("7. It doesn't make sense: dead");
  await click(btn(/^\s*More/, doc.querySelector(".dh-actions") || doc));
  await click(btn(/Mark dead/));
  await click([...t.modal().querySelectorAll("button")].pop());
  await until(() => saved().stage === "dead");
  assert(saved().stage === "dead" && saved().mgmt.dead.fromStage === "analyzing", "marked dead, and saved");
  await t.dash(/^Dead deals/);
  assert(row(/5116 Sample/), "it's in Dead deals");
  await t.dash(/^Properties/);
  assert(!row(/5116 Sample/) && row(/2245 Elmwood/), "and not in Properties anymore");

  assert(!t.errors.filter((e) => !/Not implemented|act\(/.test(e)).length, "no errors: " + t.errors.slice(0, 2).join(" / "));
  console.log("comps: all good");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
