// Utilities: find providers for a property from the free map services, turn them into
// stage tasks, fall back to city rules when the services don't answer.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const deal = {
  address: "4517 Marlowe Ave, Indianapolis, IN 46205",
  sqft: 1400, holdMonths: 4, arv: 330000, yearBuilt: 1925, purchase: 210000,
  repairs: [], useRepairBuilder: false, manualRepair: 45000,
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.16, points: 0,
  investorAmount: 0, investorAuto: true, investorRate: 0.09, analysisDate: day(-20), taxAnnual: 0,
  insuranceMonthly: 120, utilitiesMonthly: 150, lawnMonthly: 0, miscMonthly: 0, buyTxn: txn(), sellTxn: txn(), actuals: [],
  stage: "contract",
  mgmt: { contract: { date: day(-10), price: 210000, expectedClosing: day(5), inspectionEnd: "", emd: 3000 } },
};
const sections = (t) => [...t.doc.querySelectorAll("section.dcard")];
const utilCard = (t) => sections(t).find((s) => s.querySelector(".dcard-h") && s.querySelector(".dcard-h").textContent.includes("Utilities"));
const row = (t, label) => [...utilCard(t).querySelectorAll("tbody tr")].find((r) => r.querySelector(".util-type").textContent === label);

async function openDeal(t) {
  await t.click(t.btn("Connect Google", t.doc.querySelector(".pf-empty")));
  await t.sleep(30);
  await t.settle(10);
  await t.click([...t.doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4517 Marlowe Ave")));
  await t.sleep(20);
  await t.settle(10);
  await t.click(t.nav(/^Property data$/)); // v95: the utilities are on Property data (were on the overview)
}
// v95: the deal's status and risks are on the Overview; look there, then come back to Property data
async function healthText(t) {
  await t.click(t.nav(/^Overview$/));
  const h = [...t.doc.querySelectorAll(".ov2 section.dcard")].find((x) => /Status and risks/.test(x.textContent));
  const out = h ? h.textContent : "";
  await t.click(t.nav(/^Property data$/));
  return out;
}

(async () => {
  console.log("1. Address parsing helpers");
  {
    const t = await boot({ drive: makeDrive(), settings: {} });
    const p = t.win.parseCityState;
    const a = p("4517 Marlowe Ave, Indianapolis, IN 46205");
    assert(a.city === "Indianapolis" && a.state === "IN", "city and state from 'street, city, ST zip'");
    const b = p("1234 Elm St, Cleveland OH 44102");
    assert(b.city === "Cleveland" && b.state === "OH", "city and state from 'street, city ST zip'");
    const c = p("55 Oak Ave, Lakewood, Ohio");
    assert(c.city === "Lakewood" && c.state === "OH", "full state name");
  }

  console.log("2. Find utilities for 4517 Marlowe Ave (maps answer)");
  const drive = makeDrive();
  const fid = drive.add("4517 Marlowe Ave, Indianapolis, IN 46205.json", deal);
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  await openDeal(t);
  assert(utilCard(t) && /Find utilities/.test(utilCard(t).textContent), "Property data offers Find utilities");
  await t.click(t.btn("Find utilities", utilCard(t)));
  await t.sleep(40);
  await t.settle(10);
  assert(t.geoCalls.some((u) => /geocoding\.geo\.census\.gov\/geocoder\/geographies\/onelineaddress\?address=4517%20Marlowe%20Ave/.test(u) && /format=jsonp/.test(u)), "Census geocoder called with JSONP");
  assert(t.geoCalls.some((u) => /Electric_Retail_Service_Territories_HIFLD\/FeatureServer\/0\/query\?geometry=-86.1402,39.8337/.test(u)), "electric territory queried at the property's point");
  assert(t.geoCalls.some((u) => /Water_System_Boundaries/.test(u)) && t.geoCalls.some((u) => /SolidWaste/.test(u)), "water and Indianapolis trash maps queried");
  assert(/AES Indiana/.test(row(t, "Electric").textContent) && /Service-area map, verify/.test(row(t, "Electric").textContent), "electric: AES Indiana from the map");
  assert(/Citizens Energy Group/.test(row(t, "Gas").textContent) && /Citizens Energy Group/.test(row(t, "Water").textContent), "gas and water: Citizens Energy Group");
  assert(/Citizens Energy Group/.test(row(t, "Sewer").textContent) && /City default/.test(row(t, "Sewer").textContent), "sewer: Citizens by Indianapolis rule");
  assert(/City of Indianapolis/.test(row(t, "Trash").textContent) && /LRS \(Lakeshore Recycling Systems\), district 7, pickup on Tuesday/.test(row(t, "Trash").textContent), "trash: hauler, district and day from the city map");
  assert(row(t, "Trash").textContent.match(/district 7/g).length === 1, "v154: said once, not twice");
  assert(!t.geoCalls.some((u) => /nasa\.gov|Hp6G80Pky0om7QvQ|Natural_Gas_Territories_Ohio/.test(u)), "v154: the servers that are gone aren't asked, nor Ohio's map in Indiana");
  const startLink = row(t, "Gas").querySelector("a");
  assert(startLink && startLink.href === "https://www.citizensenergygroup.com/My-Account/Start-Stop-Transfer?Type=Start", "Citizens start link");
  assert(/Added 4 tasks to Under contract and 2 to On market/.test(utilCard(t).textContent), "tasks added message");
  assert(/Matched 4517 MARLOWE AVE, INDIANAPOLIS, IN, 46205, Indianapolis, Marion County/.test(utilCard(t).textContent), "matched address shown");
  assert(/utility tasks? still open before closing/.test(await healthText(t)), "closing in 5 days with open utility tasks → health warning");

  console.log("3. Tasks on the Under contract checklist");
  await t.click(t.nav(/^Tasks/));
  await t.click(t.btn(/^Under contract/, t.doc.querySelector(".pt-lists")));
  const txt = t.text();
  assert(txt.includes("Citizens Energy Group: start water, sewer and gas in the LLC's name from the closing date"), "one Citizens task for water, sewer and gas");
  assert(txt.includes("AES Indiana: start electric in the LLC's name from the closing date"), "AES Indiana start task");
  assert(txt.includes("City of Indianapolis: confirm trash pickup"), "trash task");
  assert(txt.includes("Confirm the utility providers and final meter readings with the seller or title"), "verification task");
  const links = [...t.doc.querySelectorAll("a.ck-link")].map((a) => a.href);
  assert(links.includes("https://www.aesindiana.com/homes") && links.includes("https://www.indy.gov/workflow/trash-pickup"), "tasks link to the provider pages");
  const citizensBox = [...t.doc.querySelectorAll("input[type=checkbox]")].find((cb) => cb.parentElement.textContent.includes("Citizens Energy Group: start"));
  citizensBox.click();
  await t.settle(4);

  console.log("4. Status, confirm, account number, change provider");
  await t.click(t.nav(/^Property data$/));
  const pill = (label) => row(t, label).querySelector(".util-st");
  assert(pill("Water").textContent === "Active" && pill("Electric").textContent === "To do", "status follows the checklist (Citizens active, AES to do)");
  assert(/317-261-8222/.test(row(t, "Electric").querySelector(".util-phone").textContent), "the provider's phone is a one-click copy button");
  await t.click(pill("Electric"));
  assert(pill("Electric").textContent === "Confirmed" && pill("Electric").classList.contains("confirmed"), "status pill: To do → Confirmed");
  await t.setVal(row(t, "Electric").querySelector("input.util-acct"), "AES-778812");
  await t.click(t.btn("Change", row(t, "Trash")));
  await t.setVal(row(t, "Trash").querySelector('input[placeholder="Provider name"]'), "Ray's Trash Service");
  await t.click(t.btn("Save", row(t, "Trash")));
  assert(/Ray's Trash Service/.test(row(t, "Trash").textContent) && /Confirmed/.test(row(t, "Trash").textContent), "trash provider changed by hand");

  console.log("5. Save: utilities and tasks persist in the deal file");
  await t.saveKey();
  await t.sleep(30);
  await t.settle(10);
  const saved = JSON.parse(drive.files[fid].content);
  const u = saved.mgmt.utilities;
  assert(u && u.items.length === 5 && u.items.find((x) => x.type === "electric").account === "AES-778812", "utilities saved with the account number");
  const c = saved.mgmt.checklists.contract;
  assert(c.find((i) => i.ut === "citizens:buy" && i.done) && c.find((i) => i.ut === "aes-indiana:buy" && !i.done && i.url), "contract tasks saved with state and link");
  assert(!c.some((i) => i.ut === "indy-trash:buy") && c.some((i) => /^x-ray-s-trash-service:buy$/.test(i.ut)), "open city trash task replaced by the new hauler's task");
  assert(saved.mgmt.checklists.market.some((i) => i.ut === "citizens:sell" && /Type=Stop/.test(i.url)), "sale checklist has the Citizens stop task");
  assert(!saved.mgmt.checklists.rehab.some((i) => i.label === "Utilities transferred"), "generic rehab item replaced");
  const props = drive.files[fid].appProperties;
  assert(Object.keys(props).length > 0, "summary still written");
  assert(t.errors.length === 0, "no errors " + t.errors.join(" | "));

  console.log("6. Services down: city rules from the typed address");
  const drive2 = makeDrive();
  drive2.add("4517 Marlowe Ave, Indianapolis, IN 46205.json", { ...deal, stage: "analyzing", mgmt: {} });
  const t2 = await boot({ drive: drive2, settings: { clientId: "c", folderId: "f" }, geo: { census: new Error("down"), layers: {} } });
  await openDeal(t2);
  await t2.click(t2.btn("Find utilities", utilCard(t2)));
  await t2.sleep(40);
  await t2.settle(10);
  assert(/AES Indiana/.test(row(t2, "Electric").textContent) && /City default/.test(row(t2, "Electric").textContent), "electric falls back to AES Indiana (city default)");
  assert(/Citizens Energy Group/.test(row(t2, "Water").textContent), "water falls back to Citizens");
  assert(/Census geocoder didn't answer/.test(utilCard(t2).textContent) && /Couldn't place the address/.test(utilCard(t2).textContent), "explains what didn't answer");
  assert(t2.errors.length === 0, "no errors " + t2.errors.join(" | "));

  console.log("7. Cleveland: maps + Cuyahoga rules, post-closing tasks on Rehab");
  const CLE_GEO = {
    census: {
      result: {
        addressMatches: [
          {
            matchedAddress: "3615 W 105TH ST, CLEVELAND, OH, 44111",
            coordinates: { x: -81.759, y: 41.452 },
            addressComponents: { city: "CLEVELAND", state: "OH", zip: "44111" },
            geographies: { "Incorporated Places": [{ NAME: "Cleveland city", BASENAME: "Cleveland" }], Counties: [{ NAME: "Cuyahoga County", BASENAME: "Cuyahoga" }] },
          },
        ],
      },
    },
    layers: {
      "electric-map": [
        { name: "CITY OF CLEVELAND - (OH)", customers: 74000 },
        { name: "CLEVELAND ELECTRIC ILLUM CO", customers: 750000 },
      ],
      "gas-map": [{ name: "EAST OHIO GAS CO", total_cust: 1200000 }],
      "services.arcgis.com/Water_System_Boundaries": [{ PWS_Name: "CLEVELAND PWS", Population_Served_Count: 1300000 }],
    },
  };
  const cle = { ...deal, address: "3615 W 105th St, Cleveland, OH 44111", mgmt: { contract: { ...deal.mgmt.contract, expectedClosing: day(5) } } };
  const drive3 = makeDrive();
  const fid3 = drive3.add("3615 W 105th St, Cleveland, OH 44111.json", cle);
  const t3 = await boot({ drive: drive3, settings: { clientId: "c", folderId: "f" }, geo: CLE_GEO });
  await t3.click(t3.btn("Connect Google", t3.doc.querySelector(".pf-empty")));
  await t3.sleep(30);
  await t3.settle(10);
  await t3.click([...t3.doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("3615 W 105th St")));
  await t3.sleep(20);
  await t3.settle(10);
  await t3.click(t3.nav(/^Property data$/));
  await t3.click(t3.btn("Find utilities", utilCard(t3)));
  await t3.sleep(40);
  await t3.settle(10);
  assert(!t3.geoCalls.some((u) => /SolidWaste/.test(u)), "no Indianapolis trash query for Cleveland");
  const el3 = row(t3, "Electric").textContent;
  assert(/The Illuminating Company \(FirstEnergy\)/.test(el3) && /Service-area map, verify/.test(el3), "electric: Illuminating Company from the map (largest territory)");
  assert(/Also possible: Cleveland Public Power/.test(el3) && /Each serves part of the city/.test(el3), "Cleveland Public Power offered as the alternative with an explanation");
  assert(/Enbridge Gas Ohio/.test(row(t3, "Gas").textContent) && row(t3, "Gas").querySelector("a").href === "https://www.enbridgegas.com/ohio/start-stop-service/start-service", "gas: Enbridge Gas Ohio with its start page");
  assert(/Cleveland Water/.test(row(t3, "Water").textContent) && /Service-area map/.test(row(t3, "Water").textContent), "water: Cleveland Water (map and city rule agree)");
  assert(/NEORSD \(Sewer District\)/.test(row(t3, "Sewer").textContent) && /Separate bill/.test(row(t3, "Sewer").textContent), "sewer: NEORSD, separate bill");
  const trRow = row(t3, "Trash");
  assert(/City of Cleveland \(Waste Collection\)/.test(trRow.textContent) && [...trRow.querySelectorAll("a")].some((a) => /waste-collection-fee/.test(a.href)), "trash: City of Cleveland with the waste fee link");
  assert(/Added 4 tasks to Under contract, 3 to Rehab and 4 to On market\./.test(utilCard(t3).textContent), "tasks split before closing, after closing and for the sale");
  assert(/4 utility tasks still open before closing/.test(await healthText(t3)), "closing warning counts only the 4 before-closing tasks, not the Rehab ones");

  await t3.click(t3.btn("Cleveland Public Power", row(t3, "Electric")));
  const el3b = row(t3, "Electric");
  assert(/Cleveland Public Power/.test(el3b.querySelector("b").textContent) && /Confirmed/.test(el3b.textContent), "one click switches electric to Cleveland Public Power, confirmed");
  assert(/Also possible: The Illuminating Company \(FirstEnergy\)/.test(el3b.textContent), "the replaced provider becomes the alternative");
  assert(el3b.querySelector("td:nth-child(3) a").href === "https://www.cpp.org/Residential/Start-Service", "CPP start link");

  await t3.saveKey();
  await t3.sleep(30);
  await t3.settle(10);
  const s3 = JSON.parse(drive3.files[fid3].content).mgmt.checklists;
  assert(s3.contract.some((i) => i.ut === "cpp:buy" && /cpp\.org/.test(i.url)) && !s3.contract.some((i) => i.ut === "illuminating:buy"), "contract: CPP start task replaced the FirstEnergy one");
  assert(s3.contract.some((i) => i.ut === "enbridge-ohio:buy") && s3.contract.some((i) => i.ut === "cleveland-waste:buy"), "contract: gas start and trash confirmation");
  const wtask = s3.rehab.find((i) => i.ut === "cleveland-water:buy");
  assert(wtask && wtask.label === "Cleveland Water: open the water account in the LLC's name after the deed records" && /216-664-3130/.test(wtask.note), "rehab: Cleveland Water task after the deed records");
  assert(s3.rehab.some((i) => i.ut === "neorsd:buy") && s3.rehab.some((i) => i.ut === "cleveland-waste:fee" && /waste-collection-fee/.test(i.url)), "rehab: sewer check and waste fee exemption");
  assert(!s3.rehab.some((i) => i.label === "Utilities transferred"), "generic rehab item replaced");
  assert(s3.market.some((i) => i.ut === "cpp:sell" && /Stop-Service/.test(i.url)) && s3.market.some((i) => i.ut === "cleveland-water:sell" && /buyer's deed records/.test(i.label)), "market: stop and close tasks");
  assert(t3.errors.length === 0, "no errors " + t3.errors.join(" | "));

  console.log("7b. Fold the card to one line and open it again");
  await t3.click(t3.btn(/^\s*Fold/, utilCard(t3)));
  const sum = utilCard(t3).querySelector(".util-sum");
  assert(sum && !utilCard(t3).querySelector("table.util-table"), "folded: table hidden, summary shown");
  assert(/Cleveland Public Power\s*electric/.test(sum.textContent) && /Enbridge Gas Ohio\s*gas/.test(sum.textContent) && /NEORSD \(Sewer District\)\s*sewer/.test(sum.textContent), "summary lists each provider with what it supplies");
  assert(/\d+ to do/.test(sum.textContent) && !/Check again/.test(utilCard(t3).textContent), "summary shows where the tasks stand; Check again hidden while folded");
  assert(t3.win.localStorage.getItem("kappa_util_open") === "0", "the choice is remembered");
  await t3.click(t3.btn(/^\s*Show/, utilCard(t3)));
  assert(utilCard(t3).querySelector("table.util-table") && t3.win.localStorage.getItem("kappa_util_open") === "1", "Show brings the table back");


  console.log("8. Cuyahoga suburbs from the typed address (services down)");
  const t4 = await boot({ drive: makeDrive(), settings: {}, geo: { census: new Error("down"), layers: {} } });
  const find = (a) => t4.win.findUtilities(a);
  const by = (u, type) => u.items.find((x) => x.type === type);
  const lk = await find("1456 Arthur Ave, Lakewood, OH 44107");
  assert(lk.area === "cuyahoga" && by(lk, "water").id === "lakewood-utilities" && by(lk, "sewer").id === "lakewood-utilities", "Lakewood: water and sewer from the city");
  assert(by(lk, "electric").id === "illuminating" && by(lk, "gas").id === "enbridge-ohio" && by(lk, "gas").alt.includes("Columbia Gas of Ohio"), "Lakewood: FirstEnergy and Enbridge defaults, Columbia as the gas alternative");
  assert(by(lk, "trash").name === "City of Lakewood", "Lakewood: city trash");
  const lkTasks = t4.win.utilityTasks(lk);
  assert(lkTasks.buy.some((x) => x.label === "City of Lakewood (Utility Billing): start water and sewer in the LLC's name from the closing date" && /option 2/.test(x.note)), "Lakewood: one water and sewer task with the call instructions");
  const eu = await find("22000 Lake Shore Blvd, Euclid, OH 44123");
  assert(by(eu, "sewer").id === "cleveland-water" && /Cleveland Water bill/.test(by(eu, "sewer").note), "Euclid: sewer rides on the Cleveland Water bill");
  assert(t4.win.utilityTasks(eu).after.some((x) => x.label === "Cleveland Water: open the water and sewer account in the LLC's name after the deed records"), "Euclid: one Cleveland Water task for water and sewer");
  const ch = await find("2100 Lee Rd, Cleveland Heights, OH 44118");
  assert(by(ch, "sewer").id === "neorsd" && /local sewer charge/.test(by(ch, "sewer").note), "Cleveland Heights: NEORSD plus the city's local sewer charge");
  const pa = await find("5555 Ridge Rd, Parma, OH 44129");
  assert(by(pa, "sewer").id === "neorsd" && /seller's last bill/.test(by(pa, "sewer").note) && by(pa, "trash").name === "City of Parma", "Parma: suburb defaults, flagged to verify");
  const cl = await find("3615 W 105th St, Cleveland, OH 44111");
  assert(by(cl, "electric").id === "illuminating" && by(cl, "electric").alt.includes("Cleveland Public Power") && by(cl, "trash").id === "cleveland-waste", "Cleveland without the maps: same city rules");
  const ak = await find("100 Main St, Akron, OH 44308");
  assert(ak.area === "" && !by(ak, "sewer").name, "outside Cuyahoga: no Cleveland rules applied");
  assert(t4.errors.length === 0, "no errors " + t4.errors.join(" | "));

  console.log("9. Willoughby (Lake County): PUCO map answers, national maps down");
  const WIL_GEO = {
    census: {
      result: {
        addressMatches: [
          {
            matchedAddress: "618 JUNIPER BLVD, WILLOUGHBY, OH, 44094",
            coordinates: { x: -81.4065, y: 41.6398 },
            addressComponents: { city: "WILLOUGHBY", state: "OH", zip: "44094" },
            geographies: { "Incorporated Places": [{ NAME: "Willoughby city", BASENAME: "Willoughby" }], Counties: [{ NAME: "Lake County", BASENAME: "Lake" }] },
          },
        ],
      },
    },
    layers: {
      puco: [{ COMPANY_NAME: "The Illuminating Company", COMPANY_CD: "CEI" }],
      "services.arcgis.com/Water_System_Boundaries": [{ PWS_Name: "LAKE COUNTY WEST WATER SUBDISTRICT", Population_Served_Count: 78000 }],
    },
  };
  const t5 = await boot({ drive: makeDrive(), settings: {}, geo: WIL_GEO });
  const wil = await t5.win.findUtilities("618 Juniper Blvd, Willoughby, OH 44094");
  const wb = (type) => wil.items.find((x) => x.type === type);
  assert(t5.geoCalls.some((u) => /PUCO_Electric_Service_Areas\/MapServer\/0\/query\?geometry=-81.4065,41.6398/.test(u)), "PUCO electric map queried for an Ohio address");
  assert(t5.geoCalls.some((u) => /eedgis\.pnnl\.gov/.test(u)) && t5.geoCalls.some((u) => /utility_rates\/v3\.json\?api_key=DEMO_KEY&lat=41.6398&lon=-81.4065/.test(u)), "second national copy and NREL asked in parallel");
  assert(wb("electric").id === "illuminating" && wb("electric").source === "map" && wb("electric").via === "PUCO", "electric: The Illuminating Company from the PUCO map");
  assert(wb("gas").id === "enbridge-ohio" && wb("gas").source === "county" && wb("gas").alt.includes("Columbia Gas of Ohio"), "gas: Enbridge as the Lake County default, Columbia as the alternative");
  assert(wb("water").id === "lcdu" && wb("sewer").id === "lcdu" && /440-951-2800/.test(wb("sewer").note), "water and sewer: one Lake County bill, city sewer contact in the note");
  assert(wb("trash").id === "republic-willoughby", "trash: Republic Services under the city contract");
  assert(wil.warn.some((x) => /natural gas map didn't answer, so gas shows the usual company/.test(x)) && !wil.warn.some((x) => /electric maps/.test(x)), "warns about gas only");
  const wt = t5.win.utilityTasks(wil);
  assert(wt.buy.some((x) => x.label === "Lake County Dept. of Utilities: start water and sewer in the LLC's name from the closing date" && /440-918-2070/.test(x.note)), "one Lake County task with the billing phones");
  assert(wt.buy.some((x) => x.label === "Republic Services (Willoughby city contract): start trash in the LLC's name from the closing date") && wt.sell.some((x) => /Republic Services.*stop trash/.test(x.label)), "Republic trash account opened and closed like a utility");
  const t7 = await boot({ drive: makeDrive(), settings: {}, geo: { census: new Error("down"), layers: {} } });
  const me = await t7.win.findUtilities("8500 Civic Center Blvd, Mentor, OH 44060");
  assert(me.area === "lake" && me.items.find((x) => x.type === "water").id === "aqua-ohio" && me.items.find((x) => x.type === "electric").source === "county", "Mentor (typed address): Aqua Ohio water, county electric default");
  assert(me.items.find((x) => x.type === "sewer").id === "lcdu", "Mentor: county sewer");
  const ea = await t7.win.findUtilities("35150 Lakeshore Blvd, Eastlake, OH 44095");
  assert(ea.items.find((x) => x.type === "sewer").name === "City of Eastlake" && ea.items.find((x) => x.type === "sewer").phone === "440-951-1416", "Eastlake: city sewer with its phone");
  assert(t5.errors.length === 0 && t7.errors.length === 0, "no errors " + t5.errors.concat(t7.errors).join(" | "));

  console.log("10. Indianapolis with the national map down: NREL names the electric company");
  const NREL_GEO = { census: require("./harness").GEO_FIXTURE.census, layers: { nrel: "Indianapolis Power & Light Co", "services.arcgis.com/Water_System_Boundaries": [{ PWS_Name: "CITIZENS WATER" }] } };
  const t6 = await boot({ drive: makeDrive(), settings: {}, geo: NREL_GEO });
  const ind = await t6.win.findUtilities("4517 Marlowe Ave, Indianapolis, IN 46205");
  const iel = ind.items.find((x) => x.type === "electric");
  assert(iel.id === "aes-indiana" && iel.via === "NREL", "electric: AES Indiana from NREL data");
  assert(!t6.geoCalls.some((u) => /PUCO/.test(u)), "no PUCO query outside Ohio");
  assert(t6.errors.length === 0, "no errors " + t6.errors.join(" | "));

  console.log("11. v154: around Indianapolis, the companies under the names the federal maps still have");
  const WHI_GEO = {
    census: { result: { addressMatches: [{ matchedAddress: "236 SAMPLE CT, WHITELAND, IN, 46184", coordinates: { x: -86.08, y: 39.55 }, addressComponents: { city: "WHITELAND", state: "IN", zip: "46184" }, geographies: { "Incorporated Places": [{ NAME: "Whiteland town", BASENAME: "Whiteland" }], Counties: [{ NAME: "Johnson County", BASENAME: "Johnson" }] } }] } },
    layers: {
      "electric-map": [{ NAME: "JOHNSON COUNTY RURAL E M C", CUSTOMERS: 30232 }, { NAME: "DUKE ENERGY INDIANA, LLC", CUSTOMERS: 881328 }],
      "gas-map": [{ NAME: "INDIANA GAS AND ELECTRIC", TOTAL_CUST: 586824, TELEPHONE: "(866) 705-2801", WEBSITE: "www.ingande.com" }],
    },
  };
  const t8 = await boot({ drive: makeDrive(), settings: {}, geo: WHI_GEO });
  const wh = await t8.win.findUtilities("236 Sample Ct, Whiteland, IN 46184");
  const hb = (type) => wh.items.find((x) => x.type === type);
  assert(hb("electric").id === "duke-in" && hb("electric").phone === "800-521-2232" && hb("electric").alt.length === 1, "electric: Duke Energy Indiana, with its phone; the smaller one as the alternative");
  assert(hb("gas").id === "centerpoint-in" && hb("gas").name === "CenterPoint Energy" && hb("gas").phone === "800-227-1376", "gas: CenterPoint Energy, not the old Indiana Gas with its old phone");
  assert(t8.win.utilityTasks(wh).buy.some((x) => /^CenterPoint Energy: start gas in the LLC's name/.test(x.label) && /centerpointenergy\.com/.test(x.url)), "and its task leads to its own site");

  console.log("12. v154: a server that is down doesn't hold the lookup");
  const slow = new Promise(() => {});
  const t0 = Date.now();
  const got = await t8.win.utilTogether([slow, Promise.resolve([{ name: "A" }]), Promise.reject(new Error("down"))], 120);
  assert(got[0] === null && got[1][0].name === "A" && got[2] === null && Date.now() - t0 < 1500, "the ones that answered are used soon after the first");
  const all = await t8.win.utilTogether([Promise.resolve(null), Promise.resolve([])], 120);
  assert(all[0] === null && Array.isArray(all[1]), "none of them has anything: it waits for all");
  assert(t8.errors.length === 0, "no errors " + t8.errors.join(" | "));
  console.log("13. v168: a company where there's already an account number shows it after the search");
  {
    const u0 = (items) => ({ at: "2026-11-01T10:00:00Z", address: "x", state: "IN", items: items.map(([type, id, name, account, more]) => ({ type, id, name, account, source: "map", confirmed: true, phone: "", website: "", alt: [], note: "", ...(more || {}) })), warn: [] });
    const other = (address, items, more) => ({ ...deal, address, stage: "rehab", ...(more || {}), mgmt: { ...deal.mgmt, utilities: u0(items) } });
    const first = other("10 Sample St, Indianapolis, IN 46201", [["electric", "aes-indiana", "AES Indiana", "TEST-E1"], ["gas", "citizens", "Citizens Energy Group", "TEST-C1"], ["water", "citizens", "Citizens Energy Group", "TEST-C1"]]);
    const start = async (others, target) => {
      const d = makeDrive();
      const ids = others.map((o) => d.add(o.address + ".json", o));
      const id = d.add("4517 Marlowe Ave, Indianapolis, IN 46205.json", target || deal);
      const x = await boot({ drive: d, settings: { clientId: "c", folderId: "f" } });
      await openDeal(x);
      return { x, d, ids, id };
    };
    const search = async (x, b) => {
      await x.click(x.btn(b || "Find utilities", utilCard(x)));
      await x.sleep(400);
      await x.settle(10);
    };
    const acct = (x, l) => row(x, l).querySelector("input.util-acct");
    const cell = (x, l) => row(x, l).querySelectorAll("td")[3].textContent;
    const pillOf = (x, l) => row(x, l).querySelector(".util-st").textContent;
    const items = (d, id) => JSON.parse(d.files[id].content).mgmt.utilities.items;
    const by = (d, id, type) => items(d, id).find((i) => i.type === type);
    const save = async (x) => {
      await x.saveKey();
      await x.sleep(30);
      await x.settle(10);
    };

    const { x, d, ids, id } = await start([first]);
    const before = d.files[ids[0]].content;
    await search(x);
    assert(acct(x, "Electric").value === "TEST-E1" && acct(x, "Gas").value === "TEST-C1" && acct(x, "Water").value === "TEST-C1", "electric, gas and water: the numbers of the other house");
    assert(acct(x, "Sewer").value === "TEST-C1", "sewer, which has no number there: the company's one");
    assert(/From 10 Sample St\. Right for this house\?/.test(cell(x, "Electric")) && acct(x, "Electric").classList.contains("auto"), "it says which house it came from");
    assert(/Filled in the account numbers you already have for water, sewer, gas and electric/.test(utilCard(x).textContent) && /Added 4 tasks/.test(utilCard(x).textContent), "and the message says what was filled in");
    assert(pillOf(x, "Electric") === "To do" && /verify/.test(row(x, "Electric").textContent), "a number that was filled in doesn't confirm the company");
    assert(!acct(x, "Trash"), "the city's trash has no account");
    await x.click(x.btn("Yes", row(x, "Electric")));
    assert(acct(x, "Electric").value === "TEST-E1" && !/Right for this house/.test(cell(x, "Electric")), "Yes: the number stays and the question goes");
    await x.setVal(acct(x, "Gas"), "TEST-OWN");
    assert(!/Right for this house/.test(cell(x, "Gas")) && /Use TEST-OWN \(gas here\)/.test(cell(x, "Water")), "a number typed over it is this house's; the same company's other services offer it");
    await x.click(x.btn("Use TEST-OWN", row(x, "Water")));
    assert(acct(x, "Water").value === "TEST-OWN" && /Same as gas here/.test(cell(x, "Water")), "one click takes it");
    await search(x, /Check again/);
    assert(acct(x, "Gas").value === "TEST-OWN" && acct(x, "Electric").value === "TEST-E1" && acct(x, "Water").value === "TEST-OWN", "Check again replaces none of them");
    await save(x);
    assert(by(d, id, "sewer").accountFrom === first.address && !by(d, id, "gas").accountFrom && !by(d, id, "electric").accountFrom, "the file keeps where a number came from");
    assert(d.files[ids[0]].content === before, "the other deal's file wasn't touched");
    await x.click(x.btn("Change", row(x, "Sewer")));
    await x.setVal(row(x, "Sewer").querySelector('input[placeholder="Provider name"]'), "Made Up Sewer Co");
    await x.click(x.btn("Save", row(x, "Sewer")));
    assert(acct(x, "Sewer").value === "", "another company: the first one's number goes with it");
    assert(x.errors.length === 0, "no errors " + x.errors.join(" | "));

    // two numbers with one company; a sold house; a deal that fell through; a typed number
    const second = other("20 Sample St, Indianapolis, IN 46202", [["electric", "aes-indiana", "AES Indiana", "TEST-E2"]]);
    const sold = other("30 Sample St, Indianapolis, IN 46203", [["gas", "x-citizens-gas", "Citizens Gas", "TEST-C3"]], { stage: "sold" });
    const dead = other("40 Sample St, Indianapolis, IN 46204", [["gas", "citizens", "Citizens Energy Group", "TEST-C4"]], { stage: "dead" });
    const only = other("10 Sample St, Indianapolis, IN 46201", [["electric", "aes-indiana", "AES Indiana", "TEST-E1"], ["gas", "citizens", "Citizens Energy Group", "TEST-AUTO", { accountFrom: "somewhere" }]]);
    const b = await start([only, second, sold, dead]);
    await search(b.x);
    assert(acct(b.x, "Electric").value === "" && /Use TEST-E1 \(10 Sample St\)/.test(cell(b.x, "Electric")) && /Use TEST-E2 \(20 Sample St\)/.test(cell(b.x, "Electric")), "two numbers with one company: none goes in, both are offered with their houses");
    assert(/more than one account number with AES Indiana: pick one/.test(utilCard(b.x).textContent), "and the message says so");
    assert(acct(b.x, "Gas").value === "" && /Use TEST-C3 \(30 Sample St, closed there\)/.test(cell(b.x, "Gas")), "a sold house's number is offered, not filled in; its company is known by another name");
    assert(!/TEST-C4|TEST-AUTO/.test(utilCard(b.x).textContent), "nothing from a deal that fell through, nor a number nobody checked");
    await b.x.click(b.x.btn("Use TEST-E2", row(b.x, "Electric")));
    assert(acct(b.x, "Electric").value === "TEST-E2" && /From 20 Sample St/.test(cell(b.x, "Electric")) && /Use TEST-E1/.test(cell(b.x, "Electric")), "picking one");
    assert(b.x.errors.length === 0, "no errors " + b.x.errors.join(" | "));

    // a deal that was searched before: nothing changes by itself
    const was = { ...deal, mgmt: { ...deal.mgmt, utilities: { ...u0([["electric", "aes-indiana", "AES Indiana", ""], ["gas", "citizens", "Citizens Energy Group", "TEST-MINE"]]), address: deal.address } } };
    const c = await start([first], was);
    const file = c.d.files[c.id].content;
    await c.x.sleep(300);
    await c.x.settle(10);
    assert(acct(c.x, "Electric").value === "" && /Use TEST-E1 \(10 Sample St\)/.test(cell(c.x, "Electric")), "searched before: the field stays empty and the number is one click away");
    assert(c.d.files[c.id].content === file, "opening the deal writes nothing");
    await search(c.x, /Check again/);
    assert(acct(c.x, "Electric").value === "TEST-E1" && acct(c.x, "Gas").value === "TEST-MINE" && acct(c.x, "Water").value === "TEST-MINE", "Check again fills the empty ones; this house's own number goes first for its company");
    assert(c.x.errors.length === 0, "no errors " + c.x.errors.join(" | "));
  }
  console.log("\nALL UTILITIES TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.log("FAILED:", e);
  process.exit(1);
});
