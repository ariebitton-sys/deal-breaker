// v96: a project's Documents (folders and file tiles), the Photo log (the Drive photos folder by day), the Profit
// statement, the dashboards' Map, and Property data from public records (RentCast).
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const money = (s) => Number(String(s).replace(/[^\d.-]/g, "").replace(/^-$/, ""));

(async () => {
  const drive = makeDrive();
  const W98 = "3417 W 98th St, Cleveland, OH 44102";
  const BROOK = "907 Brookpark Rd, Parma, OH 44129";
  const doc0 = (id, name, kind, date, extra) => ({ id, type: "drive_file", driveFileId: "x" + id, name, mimeType: "application/pdf", kind, date, ...(extra || {}) });
  const A = {
    address: W98,
    sqft: 0,
    yearBuilt: 0,
    holdMonths: 5,
    arv: 215000,
    purchase: 98000,
    repairs: [],
    useRepairBuilder: false,
    manualRepair: 46000,
    stage: "rehab",
    photosUrl: "https://drive.google.com/drive/folders/PHOTOS98",
    actuals: [
      { id: 1, cat: "Acquisition", label: "Purchase price", amount: 98000, date: "2026-10-01", files: [] },
      { id: 3, cat: "Rehab / Construction", label: "DK draw 1", amount: 14000, date: "2026-10-10", files: [{ type: "drive_file", driveFileId: "rcpt1", name: "DK invoice 1.pdf", mimeType: "application/pdf" }] },
    ],
    mgmt: {
      closing: { date: "2026-10-01", price: 98000 },
      rehab: { startDate: "2026-10-03", targetEnd: "2027-01-03" },
      docs: [
        doc0("d1", "Purchase contract.pdf", "Purchase contract", "2026-09-02"),
        doc0("d2", "ALTA.pdf", "Purchase closing statement", "2026-10-01"),
        doc0("d3", "DK bid.pdf", "Scope of work", "2026-09-25"),
        doc0("d4", "Permit B-1188.pdf", "Permit", "2026-10-06"),
        doc0("d5", "Builders risk.pdf", "", "2026-10-02"),
      ],
    },
  };
  const B = {
    address: BROOK,
    sqft: 1300,
    holdMonths: 5,
    arv: 238000,
    purchase: 121000,
    repairs: [],
    useRepairBuilder: false,
    manualRepair: 39000,
    stage: "sold",
    actualSale: 241500,
    actuals: [
      { id: 1, cat: "Acquisition", label: "Purchase price", amount: 121000, date: "2026-03-28", files: [] },
      { id: 2, cat: "Acquisition", label: "Closing costs", amount: 2210, date: "2026-03-28", files: [] },
      { id: 3, cat: "Rehab / Construction", label: "Contractor", amount: 42600, date: "2026-06-01", files: [] },
      { id: 4, cat: "Financing", label: "Lender interest + investor return", amount: 15900, date: "2026-08-14", files: [] },
      { id: 5, cat: "Holding", label: "Utilities & insurance", amount: 2100, date: "2026-08-14", files: [] },
      { id: 6, cat: "Selling", label: "Commission, title, conveyance", amount: 18620, date: "2026-08-14", files: [] },
    ],
    mgmt: { contract: { date: "2026-03-01", price: 121000 }, closing: { date: "2026-03-28", price: 121000 }, rehab: { startDate: "2026-03-30", endDate: "2026-06-20" }, buyer: { date: "2026-07-12", price: 241500 }, sale: { date: "2026-08-14" } },
  };
  const fa = drive.add(W98 + ".json", A);
  drive.add(BROOK + ".json", B);

  // the project's photos folder in Drive: two days, one photo without a thumbnail, one without camera data
  const photos = [
    { id: "ph1", name: "Before front.jpg", mimeType: "image/jpeg", createdTime: "2026-10-04T08:00:00Z", imageMediaMetadata: { time: "2026:10:03 09:12:00" }, thumbnailLink: "https://lh3.googleusercontent.com/ph1=s220" },
    { id: "ph2", name: "Before kitchen.jpg", mimeType: "image/jpeg", createdTime: "2026-10-04T08:01:00Z", imageMediaMetadata: { time: "2026:10:03 09:20:00" }, thumbnailLink: "https://lh3.googleusercontent.com/ph2=s220" },
    { id: "ph3", name: "Demo.jpg", mimeType: "image/jpeg", createdTime: "2026-10-20T15:00:00Z" },
    { id: "ph4", name: "Rough-in.jpg", mimeType: "image/jpeg", createdTime: "2026-11-09T08:00:00Z", imageMediaMetadata: { time: "2026:11:08 14:30:00" }, thumbnailLink: "https://lh3.googleusercontent.com/ph4=s220" },
  ];
  const photoLists = [];
  const blobReads = [];
  const rc = [];
  let rcReply = () => ({ ok: true, status: 200, json: async () => [RC] });
  const RC = {
    id: "3417-W-98th-St",
    formattedAddress: W98,
    county: "Cuyahoga",
    propertyType: "Single Family",
    bedrooms: 3,
    bathrooms: 1.5,
    squareFootage: 1312,
    lotSize: 4800,
    yearBuilt: 1948,
    assessorID: "022-01-045",
    zoning: "RES",
    lastSaleDate: "2026-10-01T00:00:00.000Z",
    lastSalePrice: 98000,
    features: { floorCount: 2, garage: true, garageSpaces: 1, garageType: "Detached", heatingType: "Forced Air", roofType: "Asphalt" },
    taxAssessments: { 2024: { year: 2024, value: 24850, land: 5250, improvements: 19600 }, 2025: { year: 2025, value: 27300, land: 5600, improvements: 21700 } },
    propertyTaxes: { 2024: { year: 2024, total: 2104 }, 2025: { year: 2025, total: 2266 } },
    history: { "2026-10-01": { event: "Sale", date: "2026-10-01T00:00:00.000Z", price: 98000 }, "2011-06-14": { event: "Sale", date: "2011-06-14T00:00:00.000Z", price: 41000 } },
    owner: { names: ["Kappa Flips LLC"], type: "Organization", mailingAddress: { formattedAddress: "1 Main St, Cleveland, OH 44113" } },
    ownerOccupied: false,
  };
  const base = drive.handle;
  let t;
  drive.handle = async (url, opts = {}) => {
    const u = new URL(url);
    const json = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });
    if (u.hostname === "api.rentcast.io") {
      rc.push({ address: u.searchParams.get("address"), key: opts.headers && opts.headers["X-Api-Key"] });
      return rcReply();
    }
    const q = u.searchParams.get("q") || "";
    if (u.pathname === "/drive/v3/files" && /mimeType contains 'image\/'/.test(q)) {
      photoLists.push(q);
      return json({ files: /'PHOTOS98' in parents/.test(q) ? photos : [] });
    }
    const pm = u.pathname.match(/^\/drive\/v3\/files\/(ph\d+)$/);
    if (pm && u.searchParams.get("alt") === "media") {
      blobReads.push(pm[1]);
      return { ok: true, status: 200, blob: async () => new t.win.Blob(["jpeg"], { type: "image/jpeg" }) };
    }
    return base(url, opts);
  };
  const opened = [];
  t = await boot({ drive, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" }, open: (u) => opened.push(u) });
  const { doc, click, btn, settle, sleep, setVal, nav, text } = t;
  let blobN = 0;
  t.win.URL.createObjectURL = () => "blob:mock/" + ++blobN;
  const rows = () => [...doc.querySelectorAll("tr.dt-row")];
  const row = (name) => rows().find((r) => r.textContent.includes(name));
  const wait = async (n = 10) => {
    await sleep(30);
    await settle(n);
  };
  const openDeal = async (name) => {
    await t.dash(/^Overview\d/);
    if (!rows().length) await click(btn(/Table$/, doc.querySelector(".pf-band")));
    await click(row(name));
    await wait();
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  assert(rows().length === 2, "both deals listed");

  console.log("1. The dashboards' Map");
  // Leaflet stands in for the real one (the page loads it from unpkg)
  const markers = [];
  let fitted = null;
  const fakeMap = { setView() { return fakeMap; }, fitBounds(b) { fitted = b; return fakeMap; }, invalidateSize() {}, remove() {} };
  t.win.L = {
    map: () => fakeMap,
    tileLayer: () => ({ addTo: () => {} }),
    layerGroup: () => {
      const g = { addTo: () => g, clearLayers: () => (markers.length = 0) };
      return g;
    },
    circleMarker: (c, o) => {
      const mk = { c, o, bindPopup: (el) => ((mk.pop = el), mk), bindTooltip: (x) => ((mk.tip = x), mk), addTo: () => (markers.push(mk), mk) };
      return mk;
    },
  };
  await click(btn(/Map$/, doc.querySelector(".pf-band")));
  await wait(16);
  assert(doc.querySelector(".dmap .dmap-box") && !rows().length, "Map replaces the table");
  assert(t.geoCalls.filter((u) => /geocoding\.geo\.census\.gov/.test(u)).length === 2, "each address looked up once (Census geocoder)");
  assert(markers.length === 2 && markers.every((x) => Array.isArray(x.c) && x.c[0] === 39.8393), "one pin per deal, at the geocoded spot");
  assert(new Set(markers.map((x) => x.o.fillColor)).size === 2 && /Rehab/.test(doc.querySelector(".dmap-legend").textContent) && /Sold/.test(doc.querySelector(".dmap-legend").textContent), "pins in their stage's color, with a legend");
  assert(JSON.parse(t.win.localStorage.getItem("kappa_geo_v1"))[W98][0] === 39.8393, "coordinates kept in the browser");
  const pin = markers.find((x) => x.tip === "3417 W 98th St");
  assert(pin && /Rehab/.test(pin.pop.textContent), "a pin's popup: the street and its stage");
  await click(pin.pop.querySelector("button"));
  await wait();
  assert(/3417 W 98th St/.test(doc.querySelector(".crumbs").textContent), "Open the project from the pin");

  console.log("2. Documents: the project's files in folders");
  await click(nav(/^Documents$/));
  await wait();
  const folderBtn = (k) => doc.querySelector(`.pt-li[data-folder="${k}"]`);
  const cnt = (k) => folderBtn(k).querySelector("em").textContent;
  const tiles = () => [...doc.querySelectorAll(".dtile")];
  const tile = (name) => tiles().find((x) => x.querySelector(".dtile-name").textContent === name);
  assert(/^All files/.test(doc.querySelector(".pt-li.on").textContent) && doc.querySelector(".pt-li.on em").textContent === "6", "All files: the five documents and the ledger's receipt");
  assert(cnt("purchase") === "2" && cnt("contracts") === "1" && cnt("invoices") === "1" && cnt("permits") === "1" && cnt("other") === "1" && cnt("insurance") === "0", "each file in its folder by its kind");
  assert([...doc.querySelectorAll(".dsc-grp-h")].map((x) => x.textContent.replace(/\d+$/, "").trim()).join("|") === "Purchase|Contracts and scope|Invoices and receipts|Permits|Other", "tiles grouped by folder, in folder order");
  const rcpt = tile("DK invoice 1.pdf");
  assert(rcpt && /Ledger: DK draw 1/.test(rcpt.textContent) && !rcpt.querySelector(".dtile-more"), "a receipt on a ledger entry shows under Invoices, kept on its entry (no move or remove)");
  assert(/PDF/.test(tile("ALTA.pdf").querySelector(".dtile-ic").textContent) && /Added 10\/01\/2026/.test(tile("ALTA.pdf").textContent), "a tile: its type, name and the date it was added");
  await click(tile("ALTA.pdf").querySelector(".dtile-main"));
  assert(opened.pop() === "https://drive.google.com/file/d/xd2/view", "a tile opens the file in Drive");

  await click(folderBtn("purchase"));
  assert(tiles().length === 2 && /Upload to Purchase/.test(text()) && !doc.querySelector(".dsc-grp-h"), "a folder shows its own files; Upload goes into it");
  await click(doc.querySelector('.pt-li:not([data-folder])'));
  await click(tile("Builders risk.pdf").querySelector(".dtile-more"));
  await setVal(tile("Builders risk.pdf").querySelector(".dtile-menu select"), "insurance");
  await wait(4);
  assert(cnt("insurance") === "1" && cnt("other") === "0", "moved to Insurance from the tile's menu");
  await click(tile("Permit B-1188.pdf").querySelector(".dtile-more"));
  await click(btn(/Remove from this project/, tile("Permit B-1188.pdf")));
  assert(!tile("Permit B-1188.pdf") && cnt("permits") === "0", "removed from the project");

  await click(folderBtn("permits"));
  const fin = () => doc.querySelector('.dsc input[type="file"]');
  Object.defineProperty(fin(), "files", { value: [new t.win.File(["%PDF permit"], "City permit 2.pdf", { type: "application/pdf" })], configurable: true });
  fin().dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await wait();
  assert(tiles().length === 1 && tile("City permit 2.pdf") && cnt("permits") === "1", "uploaded into Permits");
  await click(doc.querySelector('.pt-li:not([data-folder])'));
  Object.defineProperty(fin(), "files", { value: [new t.win.File(["%PDF receipt"], "HD receipt 0412.pdf", { type: "application/pdf" })], configurable: true });
  fin().dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await wait();
  assert(cnt("invoices") === "2", "uploaded into All files: its folder from its name (a receipt → Invoices)");
  await click(folderBtn("comps"));
  await click(btn(/^\s*Add link$/));
  await setVal(doc.querySelector('.dsc-link input[placeholder="Drive, Docs or Dropbox link"]'), "docs.google.com/spreadsheets/d/comps1");
  await setVal(doc.querySelector('.dsc-link input[placeholder="Purchase contract"]'), "Comps sheet");
  await click(btn(/^Add link to Comps$/));
  assert(tile("Comps sheet") && cnt("comps") === "1" && /Link/.test(tile("Comps sheet").textContent), "a link added into Comps");
  await click(btn(/^List$/));
  assert(doc.querySelectorAll(".doc-row").length === 1 && /Comps sheet/.test(doc.querySelector(".doc-row").textContent), "List view: the same folder as rows");
  await click(btn(/^Tiles$/));
  await click(btn("Save deal"));
  await wait();
  let saved = JSON.parse(drive.files[fa].content).mgmt.docs;
  const kindOf = (n) => (saved.find((d) => d.name === n) || {}).kind;
  assert(kindOf("Builders risk.pdf") === "Insurance certificate" && kindOf("City permit 2.pdf") === "Permit" && kindOf("HD receipt 0412.pdf") === "Invoice" && kindOf("Comps sheet") === "Comps" && !kindOf("Permit B-1188.pdf"), "saved with the deal: each document's kind follows its folder");
  assert(JSON.parse(drive.files[fa].content).actuals[1].files.length === 1, "the receipt stays on its ledger entry");

  console.log("3. Photo log");
  await click(nav(/^Photo log$/));
  await wait(12);
  const days = [...doc.querySelectorAll(".phl-day-h")].map((x) => x.textContent);
  assert(days.length === 3 && /Nov 8, 2026/.test(days[0]) && /Oct 20, 2026/.test(days[1]) && /Oct 3, 2026/.test(days[2]) && /2 photos/.test(days[2]), "by the day each photo was taken (camera date, else upload), newest first");
  assert(photoLists.length >= 1 && photoLists.every((q) => /'PHOTOS98' in parents/.test(q)), "read from the project's photos folder");
  const img = (id) => doc.querySelector(`[data-photo="${id}"] img`);
  assert(img("ph1").getAttribute("src") === "https://lh3.googleusercontent.com/ph1=s400", "Drive's thumbnail, at the size the screen needs");
  assert(blobReads.includes("ph3") && /^blob:mock\//.test(img("ph3").getAttribute("src")), "no thumbnail: the photo itself, read with the account");
  img("ph2").dispatchEvent(new t.win.Event("error"));
  await wait(6);
  assert(blobReads.includes("ph2") && /^blob:mock\//.test(img("ph2").getAttribute("src")), "a thumbnail the browser can't show falls back to the photo");
  await click(btn(/^Oldest first$/));
  assert(/Oct 3, 2026/.test(doc.querySelector(".phl-day-h").textContent), "Oldest first");
  await click(doc.querySelector('[data-photo="ph1"]'));
  let show = doc.querySelector(".phl-show");
  assert(show && /1 of 4/.test(show.textContent) && /Before front\.jpg/.test(show.textContent), "a photo opens the slideshow");
  doc.dispatchEvent(new t.win.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  await settle(4);
  assert(/2 of 4/.test(doc.querySelector(".phl-show").textContent), "arrow keys move through the photos");
  doc.dispatchEvent(new t.win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(4);
  assert(!doc.querySelector(".phl-show"), "Escape closes it");
  await click(nav(/^Overview$/));
  await wait();
  const lp = [...doc.querySelectorAll(".dcard")].find((c) => /Latest photos/.test(c.textContent));
  assert(lp && lp.querySelectorAll(".ov-photos img, .ov-photos .ph-wait").length === 4, "the Overview shows the latest photos");

  console.log("4. Profit statement");
  const ovProfit = [...doc.querySelectorAll(".ov-now .pf-tile")].find((x) => /Forecast profit/.test(x.textContent));
  const ovVal = money(ovProfit.textContent.match(/\$[\d,]+/)[0]);
  await click(nav(/^Profit statement$/));
  const kpi = (l) => [...doc.querySelectorAll(".ps-kpis > div")].find((x) => x.querySelector("span").textContent === l);
  assert(/Projected/.test(doc.querySelector(".ps-badge").textContent) && money(kpi("Net profit").querySelector("b").textContent) === ovVal, "before the sale: projected, the same profit as the Forecast");
  const psRow = (l) => [...doc.querySelectorAll(".ps-tbl tbody tr")].find((r) => r.querySelector("td").textContent.replace(/\d+$/, "").trim() === l);
  assert(money(psRow("Purchase and closing").children[2].textContent) === 98000 && money(psRow("Rehab").children[2].textContent) === 14000 && money(psRow("Rehab").children[3].textContent) === 46000, "ledger so far and projected to the sale, by category");
  await openDeal("907 Brookpark");
  await click(nav(/^Profit statement$/));
  assert(/Final/.test(doc.querySelector(".ps-badge").textContent) && /sold 08\/14\/2026, 139 days held/.test(doc.querySelector(".ps-sub").textContent), "after the sale: final, with the days held");
  assert(money(kpi("Net profit").querySelector("b").textContent) === 39070 && money(kpi("Total cost").querySelector("b").textContent) === 202430 && money(kpi("Sold for").querySelector("b").textContent) === 241500, "net profit $39,070: $241,500 less $202,430 on the ledger");
  assert(money(psRow("Purchase and closing").children[2].textContent) === 123210 && money(psRow("Financing").children[2].textContent) === 15900 && money(psRow("Selling").children[2].textContent) === 18620 && doc.querySelectorAll(".ps-tbl thead th").length === 4, "each category from the ledger; no projected column");
  await click(psRow("Purchase and closing").querySelector(".ps-exp"));
  assert(doc.querySelectorAll(".ps-entry").length === 2 && /Closing costs/.test(doc.querySelectorAll(".ps-entry")[1].textContent), "a category opens to its entries");

  console.log("5. Property data from public records (RentCast)");
  await openDeal("3417 W 98th");
  await click(nav(/^Property data$/));
  const pr = () => doc.querySelector(".pd-rec");
  assert(/RentCast API key is in Settings/.test(pr().textContent) && !rc.length, "no key yet: says where it goes, asks nothing");
  await click(btn("Open Settings", pr()));
  await settle(4);
  await setVal(doc.querySelector('input[aria-label="RentCast API key"]'), "rc_live_1");
  await click(btn("Save settings"));
  await wait();
  assert(JSON.parse(t.win.localStorage.getItem("kappa_settings")).rentcastKey === "rc_live_1", "key saved in Settings");
  await click(btn(/Get the public records/, pr()));
  await wait();
  assert(rc.length === 1 && rc[0].key === "rc_live_1" && rc[0].address === W98, "one request, with the key and the full address");
  const prRow = (l) => [...pr().querySelectorAll(".pr-row")].find((r) => r.querySelector("span").textContent === l);
  assert(prRow("Beds / baths").querySelector("b").textContent === "3 / 1.5" && prRow("Lot").querySelector("b").textContent === "4,800 sq ft" && prRow("Garage").querySelector("b").textContent === "1 space, Detached", "the house");
  assert(prRow("Owner").querySelector("b").textContent === "Kappa Flips LLC" && prRow("Parcel ID").querySelector("b").textContent === "022-01-045" && prRow("Lives there").querySelector("b").textContent === "No", "owner and parcel");
  assert(money(prRow("2025 tax").querySelector("b").textContent) === 2266 && prRow("06/14/2011") && money(prRow("06/14/2011").querySelector("b").textContent) === 41000, "taxes, newest first, and the sale history");
  assert(t.field("Square feet").value === "1312" && t.field("Year built").value === "1948", "empty size and year built filled from the record");
  await click(btn("Save deal"));
  await wait();
  const sv = JSON.parse(drive.files[fa].content);
  assert(sv.mgmt.records && sv.mgmt.records.sqft === 1312 && sv.mgmt.records.for === W98 && sv.sqft === 1312 && sv.yearBuilt === 1948, "the record kept with the deal");
  rcReply = () => ({ ok: false, status: 401, json: async () => ({}) });
  await click(btn(/Refresh/, pr()));
  await wait();
  assert(rc.length === 2 && /didn't accept the request: a wrong key, an API plan that isn't active/.test(pr().textContent) && /\(401\)/.test(pr().textContent) && prRow("Owner"), "a rejected key: a clear message, the kept record stays");
  rcReply = () => ({ ok: false, status: 401, json: async () => ({ status: 401, error: "auth/api-key-invalid", message: "No active API subscription found for this key" }) });
  await click(btn(/Refresh/, pr()));
  await wait();
  assert(/RentCast: "No active API subscription found for this key" \(401\)/.test(pr().textContent), "RentCast's own reason, word for word");
  rcReply = () => {
    throw new TypeError("Failed to fetch");
  };
  await click(btn(/Refresh/, pr()));
  await wait();
  assert(/couldn't reach RentCast/.test(pr().textContent), "no answer (a blocked request): says so");
  await click(btn(/Comps \(1\)/, doc.querySelector(".pd-links")));
  await wait(4);
  assert(/Documents/.test(doc.querySelector(".sidebar .on").textContent) && /^Comps/.test(doc.querySelector(".pt-li.on").textContent), "Comps on Property data opens the Comps folder");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL FILES TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
