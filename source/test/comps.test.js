// v134: how well each comp matches (half a mile, a year, school district, roads between, the house itself), what is
// around the house, and which comps make the average. v133: the map of this house and the sold houses, with distances. v132: Deal analysis › Comps (the sold houses behind the ARV, with their files), and a deal added by n8n from the
// wholesalers' emails: it opens with its data, has no grade or profit until rehab and hold time are in, and can be
// marked dead.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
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
      return { features: k ? [{ attributes: { STNUMBER: no, PRE_DIR: " ", STREET_NAME: k.split(" ")[1].toUpperCase(), ZIPCODE: "46241", ESTSQFT: 7200, PROPERTY_SUB_CLASS: no === "8" ? 550 : 510, LEGAL_DESCRIPTION_: "SAMPLE TRAILS SEC 1 L 40" }, geometry: box(PLACES[k]) }] : [] };
    }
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
  assert(card && /Example Wholesale LLC sent it on 12\/16\/2026/.test(card.textContent) && /Score 78\/100/.test(card.textContent), "who sent it, when, and its score");
  assert(/Supported by the sales: \$215,000 to \$240,000, 3 sales/.test(card.textContent) && /61, area median 61/.test(card.textContent) && /3 \/ 2/.test(card.textContent) && /הגג בן 15 שנה/.test(card.textContent), "the ARV check, days on market, beds and baths, condition");
  assert(!/Seller's rehab estimate|Offers due/.test(card.textContent), "what the email didn't say isn't shown");
  assert(/—/.test(tile("Deal grade")) && /—/.test(tile("Max allowable offer")), "no grade and no offer price yet");

  console.log("3. Comps");
  assert(/Flip analysis.*Comps/.test(doc.querySelector(".sb-pnav").textContent) && /^Comps3$/.test(nav(/^Comps/).textContent), "Comps in Deal analysis, with its count (two houses and a link)");
  await click(nav(/^Comps/));
  const rows = () => [...doc.querySelectorAll("tr[data-comp]")];
  const kpi = (i) => doc.querySelectorAll(".cmp .kpi-tile")[i].textContent;
  const rowOf = (a) => rows().find((r) => r.textContent.includes(a));
  const match = (a) => rowOf(a).querySelector(".cmp-v").textContent;
  await until(() => rows().length === 2 && !/Checking/.test(doc.querySelector(".cmp-houses").textContent));
  assert(/Try again/.test(doc.querySelector(".cmp-around").textContent) && /road map didn't answer/.test(doc.querySelector(".cmp-around").textContent), "a map service that doesn't answer says so");
  await click(rowOf("5244").querySelector(".cmp-v"));
  assert(/StyleRanch/.test(doc.querySelector(".cmp-ck").textContent) && /Levels1/.test(doc.querySelector(".cmp-ck").textContent) && /BasementNone/.test(doc.querySelector(".cmp-ck").textContent) && /Garage2 cars, attachedthis house: 2 cars/.test(doc.querySelector(".cmp-ck").textContent), "the found page's words, read into the same facts");
  await click(rowOf("5244").querySelector(".cmp-v"));
  assert(match("5244") === "Fair" && /10\/2026/.test(rowOf("5244").textContent) && /Found online/.test(rowOf("5244").textContent) && /\$176/.test(rowOf("5244").textContent), "a sold house within half a mile: month, source, price per sq ft");
  assert(match("3113") === "Weak" && /2\.0 mi away · other school district/.test(rowOf("3113").textContent) && rows()[1] === rowOf("3113"), "two miles away in another school district: weak, with the reasons, and last");
  roadsDown = false;
  await click(btn(/Try again/, doc.querySelector(".cmp-around")));
  await until(() => /County Line Rd/.test(rowOf("5244").textContent));
  assert(/across County Line Rd/.test(rowOf("5244").textContent) && /other subdivision/.test(rowOf("5244").textContent), "the main road between them, and the other subdivision");
  const ar = doc.querySelector(".cmp-around").textContent;
  assert(/Not on one\. The nearest is County Line Rd, 0\.3 mi away/.test(ar) && /I-65, 0\.6 mi away/.test(ar) && /Sample Southern Rlwy, under 0\.1 mi away, next to the lot/.test(ar) && /1 within 0\.3 mi\. The nearest is 900 Yard Rd, Scrap Yard, 0\.2 mi away/.test(ar), "around the house: the main road, the highway, the tracks at the back, the scrap yard");
  assert(/basemap=satellite/.test(doc.querySelector(".cmp-look a").href) && /39\.7%2C-86\.25/.test(doc.querySelector(".cmp-look a").href), "a link to the satellite view of the lot");
  const z = JSON.parse(decodeURIComponent(doc.querySelector(".cmp-find").href.split("searchQueryState=")[1]));
  assert(Math.abs((z.mapBounds.north - z.mapBounds.south) * 69 - 1) < 0.02 && z.filterState.doz.value === "12m" && z.filterState.con.value === false && z.filterState.sqft.min === 1200, "Zillow's sold houses in the half mile around it, last 12 months, houses about its size");
  assert(/\$176/.test(kpi(0)) && /1 of 2 houses/.test(kpi(0)) && /\$280,000/.test(kpi(1)) && /18% below the comps/.test(kpi(2)), "the average leaves the weak one out");
  const use = (a) => rowOf(a).querySelector(".cmp-use");
  assert(use("5244").checked && !use("3113").checked, "ticked by the match");
  await click(use("3113"));
  assert(/\$164/.test(kpi(0)) && /2 houses, \$151 to \$176/.test(kpi(0)) && /\$259,000/.test(kpi(1)), "ticking it in counts it");
  await click(use("3113"));
  assert(/1 of 2 houses/.test(kpi(0)), "and out again");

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
  assert(btn(/^Save$/, form()).disabled, "an address and a price are needed");
  await setVal(field("Address", form()), "5301 Sample Dr, Indianapolis, IN 46241");
  await setVal(field("Sold price", form()), 240000);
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
  await until(() => rowOf("5301") && match("5301") === "Strong" && !/Checking/.test(doc.querySelector(".cmp-houses").textContent));
  assert(!form() && rows().length === 3 && rows()[0] === rowOf("5301") && /1-car garage.*Same street.*Strong18 of 18 checked.*under 0\.1 mi.*\$240,000.*11\/20\/2026.*1,500 sq ft.*\$160.*3 \/ 2.*built 2003/.test(rows()[0].textContent) && !/Found online/.test(rows()[0].textContent), "a house added by hand: a strong match, first in the table");
  await click(rows()[0].querySelector(".cmp-v"));
  const ck = doc.querySelector(".cmp-ck").textContent;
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
  assert(match("8 Other") === "Weak" && /sold 1\d months ago/.test(rowOf("8 Other").textContent) && /condo/.test(rowOf("8 Other").textContent), "a condo by the county's records, sold over a year ago: weak");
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
  assert(/5301 Sample.*Strong match: 1-car garage.*\$240,000, sold 11\/20\/2026.*1,500 sq ft, \$160 per sq ft.*under 0.1 mi from this house/.test(pins[1].pop.textContent) && pins[1].pop.querySelector("a").href === "https://www.zillow.com/x", "a pin's details and link");
  assert(asked.filter((a) => a.startsWith("5244")).length === 1 && JSON.parse(t.win.localStorage.getItem("kappa_place_v1"))["5244 Sample Dr, Indianapolis, IN 46241"].sub === "Other Estates", "each address looked up once, and kept in the browser");
  await click(btn(/Add a sold house/));
  await setVal(field("Address", form()), "9 Nowhere St");
  await setVal(field("Sold price", form()), 200000);
  await click(btn(/^Save$/, form()));
  await until(() => /wasn't found/.test(doc.querySelector(".cmp-map").textContent));
  assert(/9 Nowhere St wasn't found on the map/.test(doc.querySelector(".cmp-map").textContent) && asked.includes("9 Nowhere St, Indianapolis, IN") && /9%20Nowhere%20St%2C%20Indianapolis/.test(rowOf("9 Nowhere").querySelector("a").href), "a street alone is looked for in this house's city; one that isn't found says so");
  await click(rowOf("9 Nowhere").querySelector('[aria-label^="Remove"]'));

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
