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
  const PARK = "123 Park Ave, Cleveland, OH 44102";
  const UNIT = "77 Lake Ave Apt 4, Cleveland, OH 44102";
  const DUP = "88 Oak St, Cleveland, OH 44102";
  const fW = drive.add(W98 + ".json", deal(W98));
  const fT = drive.add(TIOGA + ".json", deal(TIOGA, { sqft: 1000 }));
  const fC = drive.add(CARR + ".json", deal(CARR));
  drive.add(AKRON + ".json", deal(AKRON));
  drive.add(DET + ".json", deal(DET));
  const fP = drive.add(PARK + ".json", deal(PARK));
  const fU = drive.add(UNIT + ".json", deal(UNIT));
  const fD = drive.add(DUP + ".json", deal(DUP));

  // the Census geocoder, per address
  const census = (matched, x, y, county, parts) => ({
    result: { addressMatches: [{ matchedAddress: matched, coordinates: { x, y }, addressComponents: { city: "", state: matched.split(", ")[2], ...parts }, geographies: { Counties: [{ NAME: county }] } }] },
  });
  const GEO = {
    "3417 W 98th": census("3417 W 98TH ST, CLEVELAND, OH, 44102", -81.7605, 41.4588, "Cuyahoga County", { preDirection: "W", streetName: "98TH", suffixType: "ST", zip: "44102" }),
    "635 Tioga": census("635 TIOGA TRL, WILLOUGHBY, OH, 44094", -81.3906, 41.7032, "Lake County", { streetName: "TIOGA", suffixType: "TRL", zip: "44094" }),
    "4623 Carrollton": census("4623 CARROLLTON AVE, INDIANAPOLIS, IN, 46205", -86.1419, 39.8393, "Marion County", { zip: "46205" }),
    "100 Main": census("100 MAIN ST, AKRON, OH, 44308", -81.519, 41.083, "Summit County", { streetName: "MAIN", suffixType: "ST", zip: "44308" }),
    "123 Park": census("123 PARK AVE, CLEVELAND, OH, 44102", -81.75, 41.46, "Cuyahoga County", { streetName: "PARK", suffixType: "AVE", zip: "44102" }),
    "77 Lake": census("77 LAKE AVE, CLEVELAND, OH, 44102", -81.74, 41.47, "Cuyahoga County", { streetName: "LAKE", suffixType: "AVE", zip: "44102" }),
    "88 Oak": census("88 OAK ST, CLEVELAND, OH, 44102", -81.73, 41.48, "Cuyahoga County", { streetName: "OAK", suffixType: "ST", zip: "44102" }),
    "55 Elm": census("55 ELM ST, DETROIT, MI, 48201", -83.06, 42.35, "Wayne County", { streetName: "ELM", zip: "48201" }),
  };
  // v154: the Fiscal Officer's new parcel layer, one for the whole county, with the year built (max_age), garage and taxes
  const CUY = {
    parcelpin: "01720091",
    myplaceppn: "MDE3MjAwOTE=",
    parcel_addr: "3417",
    parcel_predir: "W",
    parcel_street: "98",
    parcel_suffix: "ST",
    parcel_unit: null,
    parcel_city: "CLEVELAND",
    parcel_zip: 44102,
    par_addr_all: "3417 W 98 ST, CLEVELAND, OH, 44102",
    parcel_owner: "NEGRON, ARTIE",
    second_owner: null,
    grantor: "WETTER JAMES P.",
    last_transfer_date: Date.UTC(2002, 0, 17, 12),
    last_sales_amount: 82500,
    mail_addr_street: "3417 W 98TH ST",
    mail_unit_no: " ",
    mail_city: "CLEVELAND",
    mail_state: "OH",
    mail_zip: "44102",
    tax_luc_description: "1-FAMILY PLATTED LOT",
    zoning_use: "ONE FAMILY",
    school_descr: "CLEVELAND CSD",
    cur_tax_year: 2025,
    gross_certified_total: 122900,
    gross_certified_land: 24100,
    gross_certified_building: 98800,
    net_tax_total: 2410.4,
    grand_total_balance: 719.96,
    foreclosure_flag: null,
    total_res_liv_area: 1239,
    total_res_rooms: 6,
    res_bldg_count: 1,
    max_res_heights: 2.5,
    max_age: 1910,
    min_age: 1910,
    garage_count: 1,
    garage_type: "DETACHED",
    garage_capacity: 2,
    parcel_lot_size: 4800,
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
  let parkThere = false;
  const answer = (rows) => ({ features: rows.map((a) => ({ attributes: a })) });
  // what each county answers: by where clause, or near the point
  const county = (u) => {
    const where = u.searchParams.get("where") || "";
    const near = !!u.searchParams.get("geometry");
    if (/gis\.cuyahogacounty\.gov/.test(u.href)) {
      if (cuyFail) return { status: 500 };
      if (!/CCFO\/Parcel_Fabric_Taxparcels\/FeatureServer\/0\/query/.test(u.href)) return { status: 499 };
      if (/parcel_addr='3417' AND parcel_street LIKE '%98%'/.test(where)) return answer([{ ...CUY, parcel_predir: "E", parcel_zip: 44105, parcelpin: "13503052", parcel_owner: "SOMEONE ELSE" }, { ...CUY, parcel_street: "198", parcel_owner: "ANOTHER ONE" }, CUY]);
      // v154: another street that begins with the same word; the point's neighbors
      const park = { ...CUY, parcel_addr: "123", parcel_predir: null, parcel_street: "PARKVIEW", parcel_suffix: "DR", parcelpin: "02000001", parcel_owner: "PARKVIEW OWNER" };
      if (/parcel_addr='123'/.test(where)) return answer([park, { ...park, parcel_street: "PARK", parcel_suffix: "LN", parcel_owner: "LANE OWNER" }]);
      if (near && /-81\.75,/.test(u.searchParams.get("geometry"))) return answer(parkThere ? [park, { ...park, parcel_street: "PARK", parcel_suffix: "AVE", parcelpin: "02000002", parcel_owner: "PARK OWNER" }] : [park]);
      // v154: an address with units, and one with two parcels
      const lake = { ...CUY, parcel_addr: "77", parcel_predir: null, parcel_street: "LAKE", parcel_suffix: "AVE" };
      if (/parcel_addr='77'/.test(where)) return answer([2, 1, 4, 10].map((n) => ({ ...lake, parcel_unit: String(n), parcelpin: "0300000" + (n % 10), parcel_owner: "OWNER " + n })));
      const oak = { ...CUY, parcel_addr: "88", parcel_predir: null, parcel_street: "OAK", parcel_suffix: "ST" };
      if (/parcel_addr='88'/.test(where)) return answer([{ ...oak, parcelpin: "04000001", parcel_owner: "SIDE LOT", total_res_liv_area: 0, res_bldg_count: 0, max_age: 0, min_age: 0 }, { ...oak, parcelpin: "04000002", parcel_owner: "THE HOUSE" }]);
      return answer([]);
    }
    if (/gis\.lakecountyohio\.gov/.test(u.href)) return /A_HOUSENO='635' AND UPPER\(A_ST_NAME\) LIKE 'TIOGA%'/.test(where) ? answer([LAKE]) : answer([]);
    if (/gis\.indy\.gov\/server\/rest\/services\/MapIndy\/MapIndyProperty\/MapServer\/10/.test(u.href)) return near ? answer([{ ...INDY, STNUMBER: "4625" }, INDY]) : answer([]);
    if (/OhioStatewidePacels_full_view/.test(u.href)) {
      if (/County='Cuyahoga' AND SitusAddressAll LIKE '88 %OAK%'/.test(where)) return answer([{ County: "Cuyahoga", LocalParcelID: "04000002", StateParcelID: "39035-04000002", StateLUC: "510: Res-Single Family", SitusAddressAll: "88 OAK ST  CLEVELAND 44102", MailAddressAll: " ", CAMADataSite: "https://myplace.cuyahogacounty.gov/" }]);
      return near && u.searchParams.get("distance") === "60" ? answer([ohioRow]) : answer([]);
    }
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
  assert(calls.length === 1 && calls[0].host === "gis.cuyahogacounty.gov" && calls[0].via === "fetch" && /Parcel_Fabric_Taxparcels/.test(calls[0].path) && calls[0].where === "parcel_addr='3417' AND parcel_street LIKE '%98%'", "v154: the Fiscal Officer's new parcel layer, one for the whole county, by the address");
  await click(nav(/^Property data$/));
  assert(/Cuyahoga County Fiscal Officer/.test(pr().querySelector(".dcard-r").textContent), "the source and the date it was read");
  assert(val("Owner") === "Negron, Artie" && val("Parcel ID") === "017-20-091" && val("Mail goes to the house") === "Yes", "the right parcel (W, not E 98th St, nor 198th): owner and parcel number");
  assert(pr().querySelector(".pr-for").textContent === "The record of 3417 W 98 St, Cleveland, OH 44102" && !pr().querySelector(".rs-warn"), "v154: which house the record is of, at the top");
  assert(val("Living area") === "1,239 sq ft" && val("Rooms") === "6" && val("Lot") === "4,800 sq ft" && val("Type") === "1-Family Platted Lot", "the house as the county keeps it");
  assert(val("County value 2025") === "$122,900 (land $24,100)" && val("01/17/2002") === "$82,500, from Wetter James P.", "value and the last sale with the seller");
  assert(val("Year built") === "1910" && val("Stories") === "2.5" && val("Garage") === "Detached, 2 cars" && val("School district") === "Cleveland CSD", "v154: and what the old layer didn't have: the year, stories, garage, school district");
  assert(val("Tax, a year") === "$2,410" && val("Taxes not paid yet") === "$720" && !prRow("Foreclosure"), "v154: the year's tax and what is owed on it");
  assert(t.field("Square feet").value === "1,239" && t.field("Year built").value === "1910", "an empty size and year built filled in");
  assert(pr().querySelector(".pr-foot a").getAttribute("href") === "https://myplace.cuyahogacounty.gov/MDE3MjAwOTE=?city=OTk=&searchBy=UGFyY2Vs", "a link to the parcel's own page on MyPlace");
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
  assert(t.field("Year built").value === "1946" && t.field("Square feet").value === "1,000", "an empty year built filled in, the deal's own size kept");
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
  assert(calls.slice(b4).length === 2 && calls[b4].where === "County='Summit' AND SitusAddressAll LIKE '100 %MAIN%'" && calls[b4 + 1].near && /Ohio statewide parcels \(OGRIP\) has no parcel at this address/.test(pr().textContent), "v154: by the address, then around the point: only a neighbor's parcel nearby, not this one");
  ohioRow = { ...ohioRow, SitusAddressAll: "100  MAIN ST  AKRON 44308" };
  await click(btn(/Try again/, pr()));
  await wait(12);
  assert(val("Parcel ID") === "6812345" && val("Type") === "Res-Single Family" && val("County") === "Summit", "Try again: parcel and land use");
  assert(pr().querySelector(".pr-for").textContent === "The record of 100 Main St, Akron, OH 44308", "the state's address, with its commas");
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

  console.log("6. v154: never another house's record");
  await openDeal("123 Park Ave");
  await sleep(2700);
  await wait(12);
  await click(nav(/^Property data$/));
  assert(/has no parcel at this address/.test(pr().textContent) && !/PARKVIEW OWNER|Parkview Owner|Lane Owner/.test(pr().textContent), "123 Parkview Dr and 123 Park Ln aren't 123 Park Ave: no record instead of a wrong one");
  assert(/Close to it there is 123 Parkview Dr: if that's the house, correct the address\./.test(pr().textContent), "and what stands there, in case the address is wrong");
  await sleep(1700);
  await wait(10);
  assert(!saved(fP).sqft && !saved(fP).yearBuilt, "no size or year from the other house");
  parkThere = true;
  await click(btn(/Try again/, pr()));
  await wait(12);
  assert(val("Owner") === "Park Owner" && val("Parcel ID") === "020-00-002", "found around the point, next to the other one: the right one");

  console.log("7. v154: units, and two parcels under one address");
  await openDeal("77 Lake Ave");
  await sleep(2700);
  await wait(12);
  await click(nav(/^Property data$/));
  assert(val("Owner") === "Owner 4" && /The record of 77 Lake Ave Unit 4, Cleveland/.test(pr().querySelector(".pr-for").textContent) && !pr().querySelector(".rs-warn"), "apartment 4 gets the record of unit 4, not the first one's");
  await t.setVal(doc.querySelector(".dh-addr"), "77 Lake Ave, Cleveland, OH 44102");
  await sleep(2700);
  await wait(12);
  assert(/has this address only by unit: 1, 2, 4, 10\. Add the unit to the address, like 77 Lake Ave Unit 1\./.test(pr().textContent), "without the unit: it says which there are, and picks none");
  await openDeal("88 Oak St");
  await sleep(2700);
  await wait(12);
  await click(nav(/^Property data$/));
  assert(val("Owner") === "The House" && /2 parcels have this address, and this is the one with the house\./.test(pr().querySelector(".pr-for").textContent), "a house and its side lot: the house, and it says so");

  console.log("8. v154: the county doesn't answer: the state's copy, but never over the county's own record");
  await sleep(1700);
  await wait(10);
  cuyFail = true;
  await click(btn(/Refresh/, pr()));
  await wait(12);
  assert(val("Owner") === "The House" && /Cuyahoga County Fiscal Officer didn't answer\. This is its record from/.test(pr().textContent), "the record that was there stays");
  const OAK2 = "88 Oak St, Cleveland, Ohio 44102";
  await t.setVal(doc.querySelector(".dh-addr"), OAK2);
  await sleep(2700);
  await wait(12);
  assert(val("Parcel ID") === "04000002" && /didn't answer, so it's from the state's copy, which can be a few years old/.test(pr().querySelector(".pr-for").textContent) && !prRow("Owner"), "for an address with no record yet: the state's parcel, marked as such");
  cuyFail = false;

  console.log("9. v154: a record kept from before, of another house");
  const rec = { ...saved(fD).mgmt.records, address: "88 Oakdale St, Cleveland, OH 44102", for: DUP };
  const { prOther, prSure } = t.win.eval("({ prOther, prSure })");
  assert(prOther(rec, DUP) && !prSure(rec, DUP) && !prOther({ ...rec, address: "88 OAK STREET, CLEVELAND" }, DUP), "it's told apart by the whole street name");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL RECORDS TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
