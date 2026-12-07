// v98: Property data › Public records from the county's own open parcel records (free, no key): Cuyahoga County
// Fiscal Officer, Lake County Auditor, Marion County (MapIndy), the Ohio and Indiana statewide parcel layers. The lookup
// runs by itself once a deal has a full address, once per address, and is kept with the deal.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  const deal = (address, extra) => ({ address, sqft: 0, yearBuilt: 0, holdMonths: 4, arv: 200000, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 30000, stage: "analyzing", ...extra });
  const W98 = "3417 W 98th St, Cleveland, OH 44102";
  const TIOGA = "635 Tioga Trl, Willoughby, OH 44094";
  const CARR = "4623 Carrollton Ave, Indianapolis, IN 46205";
  const AKRON = "100 Main St, Akron, OH 44308";
  const DET = "55 Elm St, Detroit, MI 48201";
  const fW = drive.add(W98 + ".json", deal(W98));
  const fT = drive.add(TIOGA + ".json", deal(TIOGA, { sqft: 1000 }));
  const fC = drive.add(CARR + ".json", deal(CARR));
  drive.add(AKRON + ".json", deal(AKRON));
  drive.add(DET + ".json", deal(DET));

  // the Census geocoder, per address
  const census = (matched, x, y, county, parts) => ({
    result: { addressMatches: [{ matchedAddress: matched, coordinates: { x, y }, addressComponents: { city: "", state: matched.split(", ")[2], ...parts }, geographies: { Counties: [{ NAME: county }] } }] },
  });
  const GEO = {
    "3417 W 98th": census("3417 W 98TH ST, CLEVELAND, OH, 44102", -81.7605, 41.4588, "Cuyahoga County", { preDirection: "W", streetName: "98TH", suffixType: "ST", zip: "44102" }),
    "635 Tioga": census("635 TIOGA TRL, WILLOUGHBY, OH, 44094", -81.3906, 41.7032, "Lake County", { streetName: "TIOGA", suffixType: "TRL", zip: "44094" }),
    "4623 Carrollton": census("4623 CARROLLTON AVE, INDIANAPOLIS, IN, 46205", -86.1419, 39.8393, "Marion County", { zip: "46205" }),
    "100 Main": census("100 MAIN ST, AKRON, OH, 44308", -81.519, 41.083, "Summit County", { streetName: "MAIN", suffixType: "ST", zip: "44308" }),
    "55 Elm": census("55 ELM ST, DETROIT, MI, 48201", -83.06, 42.35, "Wayne County", { streetName: "ELM", zip: "48201" }),
  };
  const CUY = {
    parcelpin: "01720091",
    par_addr: "3417",
    par_predir: "W",
    par_street: "98",
    par_suffix: "ST",
    par_zip: "44102",
    par_addr_all: "3417  W 98 ST, CLEVELAND, OH, 44102",
    deeded_owner: "NEGRON, ARTIE",
    grantor: "WETTER JAMES P.",
    transfer_date: Date.UTC(2002, 0, 17, 12),
    sales_amount: 82500,
    mail_addr_street: "3417 W 98 ST",
    mail_city: "CLEVELAND",
    mail_state: "OH",
    mail_zip: "44102",
    tax_luc_description: "1-FAMILY PLATTED LOT",
    zoning_use: "ONE FAMILY",
    tax_year: 2025,
    gross_certified_total: 122900,
    gross_certified_land: 24100,
    gross_certified_building: 98800,
    total_res_liv_area: 1239,
    total_res_rooms: 6,
    res_bldg_count: 1,
    total_square_ft: 4800,
    tax_abatement: "N",
  };
  const LAKE = {
    PIN: "27-B-057-N-00-033-0",
    A_HOUSENO: "635",
    A_ST_NAME: "TIOGA",
    A_ST_TYPE: "TRL",
    A_ZIPCODE: "44094",
    G_FULLADDRESS: "635 TIOGA TRL",
    G_FULLCITY: "WILLOUGHBY, OH 44094",
    A_OWNER_NAME: "CREATIVE FINANCE 4 ALL LLC",
    A_TAXP_NAME: "CREATIVE FINANCE 4 ALL LLC",
    G_O_FLADDRESS: "6545 MARKET AVE N",
    G_O_FLCITY: "CANTON, OH 44721",
    A_VAL_TOTAL: 107540,
    A_VAL_LAND: 27650,
    A_VAL_BLDG: 79890,
    A_PROP_CLASS: "510 - SINGLE FAMILY DWELLING",
    A_YEAR_BUILT: 1946,
    A_SALE_DATE: Date.UTC(2026, 5, 3, 12),
    A_SALE_AMOUNT: 100000,
    A_SELLER: "RANSOM KATHLEEN KELLEY",
    A_ACRES: 0.101,
    A_SUB_NAME: "ARROWHEAD BEACH ALLOTMENT",
    A_SUBLOT: "37",
    A_SCHL_DIST: "WILLOUGHBY-EASTLAKE CITY SD",
    G_AUDITOR_LNK: "https://auditor.lakecountyohio.gov/Datalets/Datalet.aspx?UseSearch=no&pin=27B057N000330",
  };
  const INDY = {
    PARCEL_C: "1012345",
    STATEPARCELNUMBER: "49-07-31-111-004.000-101",
    STNUMBER: "4623",
    PRE_DIR: null,
    STREET_NAME: "CARROLLTON",
    SUFFIX: "AVE",
    FULL_STNAME: "CARROLLTON AVE",
    CITY: "INDIANAPOLIS",
    STATE: "IN",
    ZIPCODE: "46205-2210",
    TOWNSHIP: "WASHINGTON",
    FULLOWNERNAME: "KAPPA FLIPS LLC, , ",
    OWNERADDRESS: "1 MONUMENT CIR",
    OWNERCITY: "INDIANAPOLIS",
    OWNERSTATE: "IN",
    OWNERZIP: "46204",
    PROPERTY_SUB_CLASS_DESCRIPTION: "RES ONE FAMILY PLATTED LOT-510",
    ESTSQFT: 6098,
    ASSESSORYEAR_TOTALAV: 154300,
    ASSESSORYEAR_LANDTOTAL: 21800,
    ASSESSORYEAR_IMPTOTAL: 132500,
    LEGAL_DESCRIPTION_: "MERIDIAN HEIGHTS L12",
  };
  let ohioRow = { County: "Summit", LocalParcelID: "6812345", StateParcelID: "39153-6812345", StateLUC: "510: Res-Single Family", SitusAddressAll: "102  MAIN ST  AKRON 44308", MailAddressAll: "  ", CAMADataSite: "https://fiscaloffice.summitoh.net/index.php/property-tax-search?parcel=6812345" };
  const calls = [];
  let cuyFail = false;
  const answer = (rows) => ({ features: rows.map((a) => ({ attributes: a })) });
  // what each county answers: by where clause, or near the point
  const county = (u) => {
    const where = u.searchParams.get("where") || "";
    const near = !!u.searchParams.get("geometry");
    if (/gis\.cuyahogacounty\.gov/.test(u.href)) {
      if (cuyFail) return { status: 500 };
      if (/MapServer\/0\/query/.test(u.href) && /par_addr_all LIKE '3417 %98%'/.test(where))
        return answer([{ ...CUY, par_predir: "E", par_zip: "44105", parcelpin: "13503052", deeded_owner: "SOMEONE ELSE" }, CUY]);
      return answer([]);
    }
    if (/gis\.lakecountyohio\.gov/.test(u.href)) return /A_HOUSENO='635' AND UPPER\(A_ST_NAME\) LIKE 'TIOGA%'/.test(where) ? answer([LAKE]) : answer([]);
    if (/gis\.indy\.gov\/server\/rest\/services\/MapIndy\/MapIndyProperty\/MapServer\/10/.test(u.href)) return near ? answer([{ ...INDY, STNUMBER: "4625" }, INDY]) : answer([]);
    if (/OhioStatewidePacels_full_view/.test(u.href)) return near && u.searchParams.get("distance") === "60" ? answer([ohioRow]) : answer([]);
    return null;
  };
  const base = drive.handle;
  drive.handle = async (url, opts = {}) => {
    const u = new URL(url);
    const r = county(u);
    if (r) {
      calls.push({ host: u.hostname, path: u.pathname, where: u.searchParams.get("where") || "", near: !!u.searchParams.get("geometry"), via: "fetch" });
      // Lake County's server doesn't let the browser read its answers (no CORS): only JSONP works there
      if (u.hostname === "gis.lakecountyohio.gov") throw new TypeError("Failed to fetch");
      if (r.status) return { ok: false, status: r.status, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => r };
    }
    return base(url, opts);
  };
  const t = await boot({ drive, records: true, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" } });
  const { doc, click, btn, settle, sleep, setVal, nav } = t;
  const jsonp = t.win.__jsonpMock;
  t.win.__jsonpMock = async (url) => {
    if (/geocoding\.geo\.census\.gov/.test(url)) {
      t.geoCalls.push(url);
      const a = decodeURIComponent(url.match(/address=([^&]*)/)[1]);
      const k = Object.keys(GEO).find((x) => a.startsWith(x));
      return GEO[k];
    }
    const u = new URL(url);
    const r = county(u);
    if (r) {
      calls.push({ host: u.hostname, path: u.pathname, where: u.searchParams.get("where") || "", near: !!u.searchParams.get("geometry"), via: "jsonp" });
      return r;
    }
    return jsonp(url);
  };
  const rows = () => [...doc.querySelectorAll("tr.dt-row")];
  const wait = async (n = 10) => {
    await sleep(30);
    await settle(n);
  };
  const openDeal = async (name) => {
    await t.dash(/^Overview\d/);
    await click(rows().find((r) => r.textContent.includes(name)));
    await wait();
  };
  const pr = () => doc.querySelector(".pd-rec");
  const prRow = (l) => [...pr().querySelectorAll(".pr-row")].find((r) => r.querySelector("span").textContent === l);
  const val = (l) => (prRow(l) ? prRow(l).querySelector("b").textContent : "");
  const saved = (fid) => JSON.parse(drive.files[fid].content);
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);

  console.log("1. Cuyahoga County: read by itself once the deal is open");
  await openDeal("3417 W 98th");
  assert(!calls.length, "nothing asked before the pause");
  await sleep(2700);
  await wait(12);
  assert(calls.length === 2 && calls.every((c) => c.host === "gis.cuyahogacounty.gov" && c.via === "fetch" && c.where === "par_addr_all LIKE '3417 %98%'"), "the Fiscal Officer's open parcel records, Cleveland and the rest of the county, by the address");
  await click(nav(/^Property data$/));
  assert(/Cuyahoga County Fiscal Officer/.test(pr().querySelector(".dcard-r").textContent), "the source and the date it was read");
  assert(val("Owner") === "Negron, Artie" && val("Parcel ID") === "017-20-091" && val("Mail goes to the house") === "Yes", "the right parcel (W, not E 98th St): owner and parcel number");
  assert(val("Living area") === "1,239 sq ft" && val("Rooms") === "6" && val("Lot") === "4,800 sq ft" && val("Type") === "1-Family Platted Lot", "the house as the county keeps it");
  assert(val("County value 2025") === "$122,900 (land $24,100)" && val("01/17/2002") === "$82,500, from Wetter James P.", "value and the last sale with the seller");
  assert(t.field("Square feet").value === "1239" && ["0", ""].includes(t.field("Year built").value), "an empty size filled in; no year built from Cuyahoga");
  assert(pr().querySelector(".pr-foot a").getAttribute("href") === "https://myplace.cuyahogacounty.gov/", "a link to MyPlace");
  await sleep(1700);
  await wait(10);
  const sw = saved(fW);
  assert(sw.mgmt.records && sw.mgmt.records.parcel === "017-20-091" && sw.mgmt.records.for === W98 && sw.sqft === 1239, "kept with the deal (saved by itself)");
  cuyFail = true;
  await click(btn(/Refresh/, pr()));
  await wait(12);
  assert(/Cuyahoga County's records didn't answer/.test(pr().textContent) && val("Owner") === "Negron, Artie", "no answer: says so, the kept record stays");
  cuyFail = false;

  console.log("2. Lake County: the answer through JSONP when the browser can't read it");
  const before = calls.length;
  await openDeal("635 Tioga");
  await sleep(2700);
  await wait(12);
  const lk = calls.slice(before);
  assert(lk.length === 2 && lk[0].via === "fetch" && lk[1].via === "jsonp" && /A_HOUSENO='635'/.test(lk[1].where), "a blocked request is read again as JSONP");
  await click(nav(/^Property data$/));
  assert(val("Owner") === "Creative Finance 4 All LLC" && val("Year built") === "1946" && val("Last sale") === "" && val("06/03/2026") === "$100,000, from Ransom Kathleen Kelley", "owner, year built and the last sale");
  assert(val("Subdivision") === "Arrowhead Beach Allotment sublot 37" && val("School district") === "Willoughby-Eastlake City SD" && val("Mail goes to the house") === "No", "subdivision, school district, an absentee owner");
  assert(t.field("Year built").value === "1946" && t.field("Square feet").value === "1000", "an empty year built filled in, the deal's own size kept");
  assert(/Lake County Auditor/.test(pr().querySelector(".pr-foot a").textContent) && /pin=27B057N000330/.test(pr().querySelector(".pr-foot a").getAttribute("href")), "Open on Lake County Auditor: the parcel's own page");

  console.log("3. Marion County: near the point when the address doesn't match their records");
  const b3 = calls.length;
  await openDeal("4623 Carrollton");
  await sleep(2700);
  await wait(12);
  const mc = calls.slice(b3);
  assert(mc.length === 2 && !mc[0].near && /STNUMBER='4623' AND STREET_NAME LIKE 'CARROLLTON%'/.test(mc[0].where) && mc[1].near, "by the address first, then near the geocoded point");
  await click(nav(/^Property data$/));
  assert(val("Owner") === "Kappa Flips LLC" && val("Parcel ID") === "1012345" && val("County value") === "$154,300 (land $21,800)" && val("Lot") === "6,098 sq ft", "the parcel with the same house number (not the neighbor)");
  assert(/doesn't include the house's size or age|don't include the house's size or age/.test(pr().textContent), "says when the county's records have no size or age");

  console.log("4. Another Ohio county: the state's parcel layer");
  const b4 = calls.length;
  await openDeal("100 Main");
  await sleep(2700);
  await wait(12);
  await click(nav(/^Property data$/));
  assert(calls.slice(b4).length === 1 && calls[b4].near && /Ohio statewide parcels \(OGRIP\) has no parcel at this address/.test(pr().textContent), "only a neighbor's parcel nearby: not this one");
  ohioRow = { ...ohioRow, SitusAddressAll: "100  MAIN ST  AKRON 44308" };
  await click(btn(/Try again/, pr()));
  await wait(12);
  assert(val("Parcel ID") === "6812345" && val("Type") === "Res-Single Family" && val("County") === "Summit", "Try again: parcel and land use");
  assert(/parcel and land use only/.test(pr().querySelector(".pr-foot").textContent) && /fiscaloffice\.summitoh\.net/.test(pr().querySelector(".pr-foot a").getAttribute("href")) && /Summit County Auditor/.test(pr().querySelector(".pr-foot a").textContent), "the county auditor's page for the rest");

  console.log("5. Outside Ohio and Indiana; one lookup per address");
  const b5 = calls.length;
  await openDeal("55 Elm");
  await sleep(2700);
  await wait(12);
  await click(nav(/^Property data$/));
  assert(calls.length === b5 && /aren't connected for Wayne County, MI yet/.test(pr().textContent), "Michigan: says it isn't connected, asks nobody");
  await openDeal("3417 W 98th");
  await sleep(2700);
  await wait(8);
  assert(calls.length === b5, "a deal already read isn't read again");
  await click(nav(/^Property data$/));
  assert(!doc.querySelector('input[aria-label="RentCast API key"]') && !/RentCast/.test(pr().textContent), "no RentCast anywhere");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL RECORDS TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
