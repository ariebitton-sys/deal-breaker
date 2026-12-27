// v163: the comps are matched to the house as it will be after the rehab, all the sold houses are in one list, and the
// match says what it's made of. (Arie, December 27, 2026: why does the house across the street have only 68%, and why are
// there two lists. The answer was in the data: 19 of the 32 points were for what the state's record doesn't have.)
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const J = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

(async () => {
  const drive = makeDrive();
  const A = "100 Sample Ave, Indianapolis, IN 46201";
  const line = (group, label, price, qty, note) => ({ group, label, price, lump: true, qty, ...(note ? { note } : {}) });
  const id = drive.add(A + ".json", {
    address: A, sqft: 1300, yearBuilt: 1950, arv: 250000, purchase: 100000, holdMonths: 5, useRepairBuilder: true, manualRepair: 0, analysisDate: day(3), stage: "analyzing", stageHistory: [], actuals: [],
    repairs: [line("Interior", "Contractor estimate: full rehab with 3rd bedroom", 60000, 1), line("Other", "Finish basement", 8000, 0), line("Interior", "Full bathroom", 5000, 1)],
    mgmt: {
      source: "Wholesaler",
      found: { at: day(3) + "T08:00:00.000Z", by: "Example Wholesale LLC", sent: day(4), beds: 2, baths: 1.5, basement: "Full, unfinished", garage: "2-car detached", style: "", levels: "1", showing: "" },
      comps: [
        { id: "k1", address: "102 Sample Ave, Indianapolis, IN 46201", price: 260000, date: day(60), sqft: 1300, beds: 3, baths: 1.5, year: 1950, levels: "1", base: "full", fin: "no", gar: "2", garKind: "detached", dom: 9, note: "From the list" },
        { id: "k2", address: "104 Sample Ave, Indianapolis, IN 46201", price: 240000, date: day(80), sqft: 1250, beds: 5, baths: 3.5, year: 1951, levels: "2", base: "full", fin: "no", gar: "2", garKind: "detached", dom: 9 },
        { id: "k3", address: "9 Else St, Carmel, IN 46032", price: 300000, date: day(90), sqft: 1300, src: "web" },
      ],
    },
    schema: 2, savedBy: "automation", savedAt: day(3) + "T08:00:00.000Z",
  });
  // a deal with nothing about rooms in its rehab, saved before v163
  const plain = "300 Quiet Rd, Lakewood, OH 44107";
  const id2 = drive.add(plain + ".json", { address: plain, sqft: 1300, holdMonths: 5, arv: 232000, purchase: 118000, useRepairBuilder: false, manualRepair: 42000, stage: "analyzing", mgmt: { source: "MLS" } });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, win, click, btn, setVal, field, settle, sleep, nav } = t;
  win.confirm = () => true;

  console.log("1. What the rehab adds");
  const adds = win.eval("rehabAdds");
  const says = (s, today) => J(adds([s], today));
  assert(says("Full rehab with a third bedroom", { beds: 2 }).set.beds === 3 && says("Convert the dining room to 4th bedroom", { beds: 3 }).set.beds === 4 && says("Add a bedroom in the attic", { beds: 2 }).set.beds === 3, "a third bedroom, a 4th, or one that's added");
  assert(["Peeling paint in bedroom 3", "third bedroom gets new carpet", "additional lighting in the bedrooms", "Full bathroom ($5k ea)", "Existing upstairs full bathroom", "The hall bath is dated"].every((s) => says(s, { beds: 3, baths: 1 }) === null), "not a line about rooms that are there already");
  assert(says("Add half bath on the main floor", { baths: 1 }).set.baths === 1.5 && says("adding a full bath upstairs", { baths: 1.5 }).set.baths === 2.5, "a bathroom, or half of one");
  assert(says("Finish basement", { base: "full", fin: "no" }).set.fin === "yes" && !says("Finish basement", { base: "none" }) && !says("Finish basement", { base: "full", fin: "yes" }), "a basement that isn't finished yet");
  const long = says("Includes cleanout, a new kitchen and bath, floors and paint through the whole house, opening two walls, and a third bedroom where the dining room is today, with a closet", { beds: 2 });
  assert(long.quote.length < 110 && /third bedroom/.test(long.quote) && /^….*…$/.test(long.quote), "a long line is quoted around it");
  assert(win.eval("rehabSays")([{ label: "A", qty: 1 }, { label: "Finish basement", qty: 0 }], true, {}).join() === "A" && win.eval("rehabSays")([{ label: "A", qty: 1 }], false, { rehab: { milestones: [{ items: [{ name: "Add a bedroom" }] }] } }).join() === "Add a bedroom", "only the lines that count, and the contractor's own");
  const after = win.eval("cmpAfter"), diff = (a, b) => J(win.eval("afDiff")(a, b));
  const today = { beds: 2, baths: 1.5, sqft: 1300, sqftBase: true, base: "full", fin: "no", gar: "0", year: 1950 };
  const h = after(today, { beds: 3, fin: "yes", sqft: 1500, gar: "2" });
  assert(h.beds === 3 && h.baths === 1.5 && h.fin === "yes" && h.sqft === 1500 && !h.sqftBase && h.year === 1950 && today.beds === 2, "the finished house: what changes, on top of what it is today");
  assert(diff(today, { beds: 3, fin: "yes", gar: "2" }).map((x) => `${x.then} (${x.was})`).join("; ") === "3 bedrooms (2 today); a full basement, finished (today full basement, not finished); a 2-car garage (today no garage)", "and in words");
  assert(!diff(today, { beds: 2 }).length && !diff(today, {}).length && !diff(today, null).length, "nothing, when nothing changes");

  // ---------- the maps and the state's record, made up ----------
  const at = { "100 Sample": [39.8, -86.1], "102 Sample": [39.8004, -86.1], "104 Sample": [39.8008, -86.1], "9 Else": [39.97, -86.1], "111 Sample": [39.8002, -86.1003] };
  const box = ([y, x], d = 0.00018) => ({ rings: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });
  win.__jsonpMock = async (url) => {
    const u = decodeURIComponent(url);
    if (/geocoding\.geo/.test(url)) {
      const k = Object.keys(at).find((x) => ((u.match(/address=([^&]+)/) || [])[1] || "").startsWith(x));
      return { result: { addressMatches: k ? [{ matchedAddress: k, coordinates: { y: at[k][0], x: at[k][1] }, addressComponents: { state: "IN", city: "INDIANAPOLIS", streetName: k.split(" ")[1].toUpperCase(), zip: "46201" }, geographies: { Counties: [{ NAME: "Marion County" }], "Unified School Districts": [{ BASENAME: "Sample Schools" }] } }] : [] } };
    }
    if (/MapIndyProperty\/MapServer\/10/.test(url)) {
      const no = (u.match(/STNUMBER='(\d+)'/) || [])[1];
      const k = Object.keys(at).find((x) => x.startsWith(no + " "));
      return { features: k ? [{ attributes: { PARCEL_C: "9" + no, STNUMBER: no, PRE_DIR: " ", STREET_NAME: k.split(" ")[1].toUpperCase(), ZIPCODE: "46201", ESTSQFT: 7000, PROPERTY_SUB_CLASS: 510, LEGAL_DESCRIPTION_: "SAMPLE HILLS L 1" }, geometry: box(at[k]) }] : [] };
    }
    if (/MapIndyProperty\/MapServer\/19/.test(url)) return { features: [{ attributes: { DEVELOPMENT_NAME: "Sample Hills", RECORDED_NAME: "SAMPLE HILLS" } }] };
    return { features: [] };
  };
  const F = ["address", "zip", "lat", "lon", "price", "date", "dom", "lot", "sub", "school", "water_ft", "water_acres", "year", "sqft", "lev1", "lev2", "half", "base", "base_fin", "gar_kind", "gar_sqft", "before_price", "before_date", "resold_price", "resold_date"];
  const sale = (address, i, price, date, sqft, o = {}) => F.map((k) => ({ address, zip: "46201", lat: 39.8002 + i * 0.0002, lon: -86.1003, price, date, dom: 0, lot: 7000, sub: "Sample Hills", school: 0, water_ft: -1, water_acres: 0, year: sqft ? 1950 : 0, sqft, lev1: sqft, lev2: 0, half: 0, base: sqft, base_fin: 0, gar_kind: "d", gar_sqft: 480, before_price: 0, before_date: "", resold_price: 0, resold_date: "", ...o })[k]);
  const SALES = [sale("111 Sample Ave", 0, 200000, day(300), 1100, { gar_sqft: 240 }), sale("102 Sample Ave", 1, 260000, day(60), 1300), sale("777 Far Rd", 2, 500000, day(40), 2600, { year: 2005, sub: "Other", base: 0, gar_sqft: 0, gar_kind: "" }), ...Array.from({ length: 12 }, (_, i) => sale(`${201 + i} Sample Ct`, 3 + i, 225000 + i * 3000, day(100 + i), 1290 + i))];
  const tiles = {};
  SALES.forEach((r) => {
    const k = `${Math.floor(r[2] / 0.02)}_${Math.floor(r[3] / 0.025)}`;
    (tiles[k] = tiles[k] || []).push(r);
  });
  const INDEX = { v: 1, made: day(2), file: day(8), last: day(9), from: day(1100), county: "Marion", state: "IN", tile: [0.02, 0.025], fields: F, schools: ["Sample Schools"], tiles: Object.keys(tiles), sales: SALES.length, year: SALES.length, rules: { pairs: 1000, smaller_higher: 0.75, size: 0.4 } };
  const fetch0 = win.fetch;
  win.fetch = async (u, o) => {
    const m = String(u).match(/(raw\.githubusercontent\.com|cdn\.jsdelivr\.net).*sales-data\/(.+)$/);
    if (!m) return fetch0(u, o);
    const j = m[2] === "index.json" ? INDEX : tiles[m[2].slice(2, -5)];
    return { ok: !!j, status: j ? 200 : 404, json: async () => J(j) };
  };
  const until = async (f) => {
    for (let i = 0; i < 160 && !f(); i++) await sleep(50);
    return f();
  };
  const saved = (i) => JSON.parse(drive.files[i || id].content);
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await sleep(60);
  await settle(12);
  const open = async (re) => {
    await t.dash(/^Properties/);
    await click([...doc.querySelectorAll("tr.dt-row")].find((r) => re.test(r.textContent)));
    await sleep(40);
    await click(nav(/^Comps/));
  };
  await open(/100 Sample/);
  const list = () => doc.querySelector(".cmp-houses");
  const mine = (a) => [...doc.querySelectorAll("tr[data-comp]")].find((r) => r.textContent.includes(a));
  const theirs = (a) => [...doc.querySelectorAll("tr[data-sale]")].find((r) => r.textContent.includes(a));
  const pct = (r) => parseInt(r.querySelector(".cmp-v").textContent, 10);
  const kpi = (i) => doc.querySelectorAll(".cmp .kpi-tile")[i].querySelector(".kpi-v").textContent;
  await until(() => doc.querySelectorAll("tr[data-sale]").length && !/Checking/.test(list().textContent));

  console.log("2. One list");
  const all = () => [...doc.querySelectorAll("tr[data-comp], tr[data-sale]")];
  assert(all().length === 11 && all().every((r, i, v) => !i || pct(r) <= pct(v[i - 1])) && /^Show all 14 from the state's record$/.test(btn(/Show all/, list()).textContent), "the deal's three and the record's best eight, by their match");
  assert(!theirs("102 Sample") && /Typed in/.test(mine("102 Sample").textContent) && /Price confirmed by the state/.test(mine("102 Sample").textContent) && /Found online/.test(mine("9 Else").textContent) && all().filter((r) => r.dataset.sale).every((r) => /State record/.test(r.textContent)), "each one says where it came from, and a house in both is there once");
  assert(mine("102 Sample").querySelector("a").textContent === "102 Sample Ave" && mine("9 Else").querySelector("a").textContent === "9 Else St, Carmel, IN 46032", "a house in the same city is shown by its street");
  const parts = (r) => [...r.querySelectorAll(".cmp-kn i")].map((x) => x.textContent);
  const sum = (r) => pct(r) + parts(r).reduce((a, x) => a + parseInt(x, 10), 0);
  assert(all().filter((r) => !/9 Else/.test(r.textContent)).every((r) => sum(r) === 100) && parts(theirs("Sample Ct")).join() === "14% not known", "the match, what's different and what isn't known come to 100%: " + parts(mine("102 Sample")).join(", "));
  assert(parts(mine("9 Else"))[0] === "outside your rules" && !mine("9 Else").querySelector(".cmp-use").checked, "one outside the rules says that instead");
  // v164: the signs over the map are the dots on it
  const signs = doc.querySelector(".cmp-map .dmap-legend");
  const kind = (r) => (pct(r) >= 80 ? "strong" : pct(r) >= 50 ? "fair" : "weak");
  assert(/Paler: from the state's record, not counted/.test(signs.textContent) && signs.querySelector("i.rec").className === "rec v-" + kind(all().find((r) => r.dataset.sale)) && !signs.querySelector(".rail"), "the map's signs: a sale that isn't counted is a paler dot in the color of its match");
  await click(btn(/Show all/, list()));
  assert(all().length === 17 && theirs("777 Far") && /Show fewer/.test(list().textContent), "all of them, when asked");
  await click(btn(/Show fewer/, list()));

  console.log("3. The house after the rehab");
  const was = [pct(mine("102 Sample")), pct(mine("104 Sample")), kpi(0), kpi(1)];
  const note = () => doc.querySelector(".cmp-af");
  assert(/The rehab makes it 3 bedrooms, but the comps are matched to 2 bedrooms\. From the rehab: “Contractor estimate: full rehab with 3rd bedroom”\./.test(note().textContent), "the rehab says a third bedroom: it's said, with the line it's from");
  await click(btn(/^Match them to 3 bedrooms$/, note()));
  assert(!note() && pct(mine("102 Sample")) === was[0] + 4 && /3 bedrooms \(2 today\)\. The comps are matched to the finished house\./.test(doc.querySelector(".cmp-aft").textContent), "one click, and a 3-bedroom comp matches better: " + was[0] + "% → " + pct(mine("102 Sample")) + "%");
  assert(kpi(1) === was[3] && !/1 bedroom more/.test(mine("102 Sample").textContent), "the state's estimate doesn't move: it knows no bedrooms");
  await click(mine("102 Sample").querySelector(".cmp-v"));
  assert(/Bedrooms3after the rehab: 3/.test(doc.querySelector(".cmp-ck").textContent) && /Bathrooms1\.5this house: 1\.5/.test(doc.querySelector(".cmp-ck").textContent), "the checks say which facts are of the finished house");
  await click(mine("102 Sample").querySelector(".cmp-v"));
  const s1 = await until(() => (saved().mgmt.compAfter ? saved() : null));
  assert(JSON.stringify(s1.mgmt.compAfter) === '{"beds":3}' && !s1.mgmt.compHome && s1.mgmt.found.beds === 2 && win.eval("cmpHomeOf")(s1.mgmt, 1300, 1950, null).facts.beds === 2, "saved apart from what the house is today, which stays 2 on the other screens and in the brief");
  assert(s1.mgmt.log.flatMap((l) => (l.changes || []).map((c) => c.text)).some((x) => x === "Comps: the house after the rehab: as it is today → 3 bedrooms"), "the log says it in words");
  await click(btn(/^Change$/, doc.querySelector(".cmp-aft")));
  const form = () => doc.querySelector(".cmp-af-f");
  assert(field("Beds", form()).value === "3" && field("Baths", form()).value === "1.5" && field("Square feet", form()).value.replace(/,/g, "") === "1300", "by hand: it opens with the finished house");
  const opts = (x) => [...x.options].map((o) => o.textContent);
  assert(opts(field("Basement", form()))[0] === "As today: Full basement" && ["Basement", "Basement finished", "Garage"].every((n) => new Set(opts(field(n, form()))).size === opts(field(n, form())).length), "each choice is there once, and the first is the house as it is today");
  await setVal(field("Baths", form()), 2);
  await setVal(field("Basement finished", form()), "yes");
  await click(btn(/^Save$/, form()));
  assert(/3 bedrooms \(2 today\), 2 bathrooms \(1\.5 today\), a full basement, finished \(today full basement, not finished\)\. The comps/.test(doc.querySelector(".cmp-aft").textContent), "more of what changes");
  await click(btn(/^Change$/, doc.querySelector(".cmp-aft")));
  await setVal(field("Baths", form()), 1.5);
  await setVal(field("Basement finished", form()), "");
  await click(btn(/^Save$/, form()));
  await until(() => JSON.stringify(saved().mgmt.compAfter) === '{"beds":3}');
  assert(JSON.stringify(saved().mgmt.compAfter) === '{"beds":3}', "only what's different from today is kept");

  console.log("4. A house of the state's record, ticked");
  const chk = () => doc.querySelector(".cmp-chk");
  await click(btn(/Show all/, list()));
  const before = [pct(theirs("111 Sample")), kpi(0), doc.querySelectorAll("tr[data-comp]").length];
  assert(before[0] === 100 - 13 - 14, "the house across the street: 13% different, 14% not known, " + before[0] + "%");
  await click(theirs("111 Sample").querySelector(".cmp-use"));
  assert(chk() && !theirs("111 Sample").querySelector(".cmp-use").checked && kpi(0) === before[1] && /its size is from 2009/.test(chk().textContent) && /zillow\.com\/homes\/111/.test(chk().querySelector("a").href), "its listing is asked for first, and nothing counts yet");
  assert(btn(/^Save and count it$/, chk()).disabled && /Add bedrooms and bathrooms\./.test(chk().textContent) && field("Square feet", chk()).value.replace(/,/g, "") === "1100" && !chk().querySelector(".cmp-chk-r"), "bedrooms and bathrooms are needed; the size is the record's until it's typed");
  await setVal(field("Beds", chk()), 3);
  await setVal(field("Baths", chk()), 2);
  await setVal(field("Square feet", chk()), 1500);
  await setVal(field("Levels", chk()), "1.5");
  const said = chk().querySelector(".cmp-chk-r").textContent;
  assert(/^\d+% match, was 73%\. \$181,000 at this house's size and bathrooms, was \$214,000\.$/.test(said), "what that does to its match and to its price at this size, before it's saved: " + said);
  await click(btn(/^Save and count it$/, chk()));
  const r = mine("111 Sample");
  assert(r && !chk() && !theirs("111 Sample") && pct(r) === parseInt(said, 10) && r.querySelector(".cmp-use").checked && /State record, listing checked/.test(r.textContent) && /1,500 sq ft/.test(r.textContent) && /\$181,000 at this size, with 1\.5 baths/.test(r.textContent) && !/the county had/.test(r.textContent), "it counts, with the same numbers, and says its listing was checked");
  assert(!/Checking each house/.test(list().textContent) && [...doc.querySelectorAll("tr[data-comp] .cmp-v")].every((x) => /%/.test(x.textContent)) && kpi(0) !== before[1], "and the rest of the list stays as it is meanwhile");
  const s2 = await until(() => (saved().mgmt.comps.length === 4 ? saved().mgmt.comps.find((c) => /111 Sample/.test(c.address)) : null));
  assert(s2.beds === 3 && s2.baths === 2 && s2.sqft === 1500 && s2.levels === "1.5" && s2.src === "rec" && s2.price === 200000 && s2.use === undefined, "saved with what its listing says");
  await click(theirs("777 Far").querySelector(".cmp-use"));
  await setVal(field("Beds", chk()), 5);
  await setVal(field("Baths", chk()), 4);
  await click(btn(/^Save and count it$/, chk()));
  assert(mine("777 Far").querySelector(".cmp-use").checked && (await until(() => (saved().mgmt.comps.find((c) => /777 Far/.test(c.address)) || {}).use === true)), "one that wouldn't count by itself counts because it was ticked");
  await click(mine("777 Far").querySelector(".cmp-use"));
  assert(!mine("777 Far").querySelector(".cmp-use").checked && !theirs("777 Far"), "unticked, it stays with what was typed");
  await click(theirs("201 Sample").querySelector(".cmp-use"));
  chk().querySelector("input").dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle();
  assert(!chk() && theirs("201 Sample"), "Escape leaves it as it was");
  await click(theirs("201 Sample").querySelector(".cmp-use"));
  await click(btn(/^No listing, count it as recorded$/, chk()));
  const bare = [pct(mine("201 Sample")), kpi(0)];
  assert(mine("201 Sample").querySelector(".cmp-use").checked && !/listing checked/.test(mine("201 Sample").textContent), "with no listing it counts as recorded, and says nothing was checked");
  await click(btn(/^Check listing$/, mine("201 Sample")));
  assert(chk() && !/No listing/.test(chk().textContent) && btn(/^Save$/, chk()).disabled, "its listing can be checked later (the daily deal search puts such houses in the comps too)");
  await setVal(field("Beds", chk()), 3);
  await setVal(field("Baths", chk()), 1.5);
  await setVal(field("Condition when sold", chk()), "reno");
  await click(btn(/^Save$/, chk()));
  assert(!chk() && pct(mine("201 Sample")) === 98 && pct(mine("201 Sample")) > bare[0] && /State record, listing checked/.test(mine("201 Sample").textContent) && !/Check listing/.test(mine("201 Sample").textContent), "and then it's a twin of the finished house: " + bare[0] + "% → " + pct(mine("201 Sample")) + "%");

  console.log("5. Two people, undo, and a deal from before");
  const merge = win.eval("syncMerge");
  const b0 = { mgmt: { compAfter: null, comps: [{ id: "a", address: "1 A" }] } };
  const m = J(merge(b0, { mgmt: { compAfter: { beds: 3 }, comps: [{ id: "a", address: "1 A" }] } }, { mgmt: { compAfter: null, comps: [{ id: "a", address: "1 A" }, { id: "b", address: "2 B" }] } }, [], []));
  assert(m.mgmt.compAfter.beds === 3 && m.mgmt.comps.length === 2, "one sets the finished house while the other adds a comp: both stay");
  const both = J(merge(b0, { mgmt: { compAfter: { beds: 3 }, comps: [] } }, { mgmt: { compAfter: { baths: 2 }, comps: [] } }, [], []));
  assert(both.mgmt.compAfter.beds === 3 && both.mgmt.compAfter.baths === 2, "or each sets another part of it");
  const h0 = saved().mgmt.comps.length;
  await sleep(1100);
  await click(btn(/^Change$/, doc.querySelector(".cmp-aft")));
  await setVal(field("Beds", form()), 4);
  await click(btn(/^Save$/, form()));
  await sleep(1100);
  assert(/^Undo: Comps: the house after the rehab: 3 bedrooms → 4 bedrooms/.test(doc.querySelector('button[aria-label^="Undo"]').getAttribute("aria-label")), "Undo says what it would take back");
  await click(doc.querySelector('button[aria-label^="Undo"]'));
  await settle(12);
  assert(/3 bedrooms \(2 today\)/.test(doc.querySelector(".cmp-aft").textContent) && saved().mgmt.comps.length === h0, "Undo takes back the last change of it only");
  const old = drive.files[id2].content;
  await open(/300 Quiet/);
  await until(() => doc.querySelector(".cmp-home"));
  await sleep(300);
  assert(!note() && /After the rehab.*The same as today, as far as the app knows\./.test(doc.querySelector(".cmp-aft").textContent) && drive.files[id2].content === old, "a deal whose rehab says nothing about rooms isn't asked, and opening it writes nothing");

  console.log("6. It stays as it is");
  const c3 = JSON.parse(drive.files[id].content);
  c3.address = "120 Sample Ave, Indianapolis, IN 46201";
  c3.mgmt.compAfter = null;
  const id3 = drive.add("120 Sample Ave, Indianapolis, IN 46201.json", c3);
  at["120 Sample"] = [39.8001, -86.1];
  await t.dash(/^Overview|^Properties/);
  await click(doc.querySelector('[aria-label="Refresh"]') || nav(/^Properties/));
  await until(() => [...doc.querySelectorAll("tr.dt-row")].some((r) => /120 Sample/.test(r.textContent)));
  await open(/120 Sample/);
  await until(() => note());
  await click(btn(/^It stays as it is today$/, note()));
  assert(!note() && /After the rehab.*The same as today\. The comps are matched to it\./.test(doc.querySelector(".cmp-aft").textContent), "said once, it isn't asked again");
  await until(() => saved(id3).mgmt.compAfter);
  assert(JSON.stringify(saved(id3).mgmt.compAfter) === "{}", "and it's saved with the deal");
  // v164: a house whose own bedrooms aren't known
  const c4 = JSON.parse(drive.files[id].content);
  c4.address = "140 Sample Ave, Indianapolis, IN 46201";
  c4.mgmt = { ...c4.mgmt, compAfter: {}, comps: [], found: { ...c4.mgmt.found, beds: 0, baths: 0 } };
  drive.add("140 Sample Ave, Indianapolis, IN 46201.json", c4);
  at["140 Sample"] = [39.8001, -86.1];
  await t.dash(/^Overview|^Properties/);
  await click(doc.querySelector('[aria-label="Refresh"]') || nav(/^Properties/));
  await until(() => [...doc.querySelectorAll("tr.dt-row")].some((r) => /140 Sample/.test(r.textContent)));
  await open(/140 Sample/);
  await until(() => theirs("Sample Ct"));
  const at0 = pct(theirs("Sample Ct"));
  await click(theirs("Sample Ct").querySelector(".cmp-use"));
  await setVal(field("Beds", chk()), 3);
  await setVal(field("Baths", chk()), 2);
  assert(chk().querySelector(".cmp-chk-r").textContent === `The match stays ${at0}%. The bedrooms and bathrooms of this house aren't known, so they can't be compared.`, "what was typed can't move the match, and the form says why");
  const errs = t.errors.filter((e) => !/Not implemented|act\(/.test(e));
  assert(!errs.length, "no errors " + errs.slice(0, 2).join(" | "));
  console.log("onelist: all good");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED: " + e.stack);
  process.exit(1);
});
