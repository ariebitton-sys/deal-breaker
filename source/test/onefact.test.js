// v154: one answer for the house's facts on every screen (Property data, Comps, the web research, the Investor brief),
// the deal email's numbers against the analysis's, what the comps say about the ARV, and which numbers a brief shows.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));

(async () => {
  const drive = makeDrive();
  // ---- a house from the deal emails, whose sources disagree ----
  const A = "512 Sample Ln, Lakewood, OH 44107";
  const idA = drive.add(A + ".json", {
    address: A, sqft: 1500, yearBuilt: 1950, holdMonths: 6, arv: 240000, purchase: 125000, repairs: [], useRepairBuilder: false, manualRepair: 52000, stage: "analyzing", stageHistory: [], actuals: [],
    mgmt: {
      source: "Wholesaler",
      found: { at: "2026-12-17T08:01:00.000Z", by: "Example Wholesale LLC", sent: "2026-12-16", ask: 130000, arv: 260000, ours: 250000, check: "high", lo: 230000, hi: 262000, mid: 250000, sales: 9, beds: 3, baths: 2, levels: "1 story", basement: "None (slab)", garage: "Two-car detached garage", rehab: 40000, rehabFrom: "seller", hold: { months: 5, rehab: 2, dom: 55 } },
      research: {
        for: A, at: "2026-12-17T12:00:00.000Z", model: "x", matched: A, conflicts: [], sources: [{ id: 1, url: "https://www.example.com/x", title: "Example" }],
        facts: { beds: { v: "4", src: [1] }, baths: { v: "0.5", src: [1] }, living_sqft: { v: "1,500 sq ft", src: [1] }, year_built: { v: "1950", src: [1] }, stories: { v: "2 stories", src: [1] }, basement: { v: "Full, finished", src: [1] }, garage: { v: "1-car attached", src: [1] }, roof: { v: "Asphalt", src: [1] } },
        hood: {
          name: "Sample Heights",
          summary: "The active A gutted interior with new siding. The house is near Sample Park. The property as near the square. A listing describes the street as quiet.",
          highlights: ["The median sale price was $250,000 in October 2026.", "Two blocks from Sample Park.", "A $25 million park renovation ends in 2027."],
          src: [1],
          market: { area: "ZIP 44107", price: "$250,000", dom: "30", yoy: "+2%", asOf: "Oct 2026", src: [1] },
        },
      },
      records: { for: A, at: "2026-12-17T12:00:00.000Z", address: "512 Sample Ln, Lakewood, OH 44107", source: "Example County", beds: 2, baths: 1, sqft: 1500, year: 1950, features: {}, assessments: [], taxes: [], sales: [] },
      comps: [
        { id: "k1", address: "600 Sample Ln, Lakewood, OH 44107", price: 236000, date: day(-60), sqft: 1500, beds: 3, baths: 2, src: "web" },
        { id: "k2", address: "604 Sample Lane, Lakewood, OH 44107", price: 240000, date: "", sqft: 1500 },
        { id: "k3", address: "600 Sample Ln, Lakewood OH", price: 236500, date: day(-58), sqft: 1500 },
        { id: "k4", address: "620 Sample Ln, Lakewood, OH 44107", price: 244000, date: day(-90), sqft: 1500, beds: 3, baths: 1.5 },
      ],
    },
  });
  // ---- a house the map doesn't find at first ----
  const C = "9 Lost Rd, Lakewood, OH 44107";
  drive.add(C + ".json", { address: C, sqft: 1200, holdMonths: 5, arv: 200000, purchase: 90000, repairs: [], useRepairBuilder: false, manualRepair: 30000, stage: "analyzing", mgmt: { source: "MLS" } });
  // ---- bought: the forecast has moved away from the estimate it was bought on; its brief has a link investors have ----
  const B = "77 Example Ave, Cleveland, OH 44102";
  const sell = txn();
  sell.realtor = { on: true, val: 5, type: "pct" };
  const close = day(-30);
  const brief = { title: "בית לשיפוץ ב-Sample Heights", intro: "הבית נמצא ליד Sample Park. המחיר החציוני באזור עמד על $195,750.", points: ["קרוב לפארק", "בתים נמכרים תוך 21 יום", "קרוב לתחנת הרכבת"], facts: { baths: "1.5" } };
  const idB = drive.add(B + ".json", {
    address: B, sqft: 1400, holdMonths: 7, arv: 425000, yearBuilt: 1920, purchase: 132675, repairs: [], useRepairBuilder: false, manualRepair: 100000, pm: { type: "flat", val: 10000 },
    loanOnPurchasePct: 1, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAmount: 0, investorAuto: false, investorRate: 0.1,
    analysisDate: day(-60), taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0,
    buyTxn: txn(), sellTxn: sell, actualSale: 0, stage: "rehab", uwBaseline: null, rehabFunding: "internal", purchaseLender: "kappa", drawCount: 1, drawMonths: 3, drawFee: 0,
    actuals: [
      { id: 1, cat: "Acquisition", label: "Purchase price $132,675", amount: 132675, date: close, tag: "purchase_price", files: [] },
      { id: 3, cat: "Rehab / Construction", label: "Demo and framing", amount: 20000, date: day(-10), files: [] },
    ],
    mgmt: {
      closing: { date: close, price: 132675 }, rehab: { startDate: day(-28) },
      scenarios: [
        { id: "s1", name: "Longer rehab", price: 400000, saleDate: day(300), rehab: 125000, pm: 10000, extras: [], main: true },
        { id: "s2", name: "Hopeful", price: 440000, saleDate: day(200), rehab: 100000, pm: 10000, extras: [] },
      ],
      research: { for: B, at: "2026-12-13T12:00:00.000Z", facts: { baths: { v: "1", src: [] } }, conflicts: [], hood: { name: "Sample Heights", summary: "Close to Sample Park.", highlights: [], src: [], market: { area: "ZIP 44102", price: "$205,000", dom: "34", yoy: "", asOf: "Oct 2026", src: [] } }, sources: [] },
      brief,
    },
  });
  const rows = {};
  const saves = [];
  const t = await boot({
    drive,
    settings: { clientId: "c", folderId: "f" },
    briefs: async (body) => {
      if (body.action === "status") return rows[body.id] ? { ok: true, found: true, data: rows[body.id], opens: 0 } : { ok: true, found: false };
      saves.push(body);
      rows["Ex4mpleLnk"] = body.data;
      return { ok: true, id: "Ex4mpleLnk" };
    },
  });
  const { doc, win, click, btn, setVal, settle, sleep, nav, field } = t;
  // the map services: an Ohio address, a state road in the area, and one address that isn't found at first
  let missing = /^(604|9 Lost)/;
  const askedFor = [];
  win.__jsonpMock = async (url) => {
    const u = decodeURIComponent(url);
    if (/geocoding\.geo/.test(url)) {
      const a = (u.match(/address=([^&]+)/) || [])[1] || "";
      askedFor.push(a);
      const no = +(a.match(/^\d+/) || [0])[0];
      if (missing.test(a)) return { result: { addressMatches: [] } };
      return { result: { addressMatches: [{ matchedAddress: a.toUpperCase(), coordinates: { y: 41.48 + (no - 512) * 0.00002, x: -81.79 }, addressComponents: { state: "OH", city: "LAKEWOOD", zip: "44107" }, geographies: { Counties: [{ NAME: "Cuyahoga County" }] } }] } };
    }
    if (/TIGERweb\/Transportation\/MapServer\/6/.test(url)) return { features: [{ attributes: { NAME: "State Rte 999" }, geometry: { paths: [[[-81.78, 41.47], [-81.78, 41.49]]] } }] };
    if (/TIGERweb\/Transportation\/MapServer/.test(url)) return { features: [] };
    throw new Error("not asked in this test: " + url.slice(0, 90));
  };
  const saved = (id) => JSON.parse(drive.files[id].content);
  const wait = async (n = 10) => {
    await sleep(40);
    await settle(n);
  };
  const until = async (f) => {
    for (let i = 0; i < 120 && !f(); i++) await sleep(50);
    return f();
  };
  const row = (re) => [...doc.querySelectorAll("tr.dt-row")].find((r) => re.test(r.textContent));
  const fieldBox = (l, root) => field(l, root).closest("label");

  console.log("1. Bedrooms and bathrooms: the same on every screen, with where they come from");
  const F = (m, k) => win.eval("houseFact")(m, k);
  const src = { found: { beds: 3, baths: 2 }, research: { facts: { beds: { v: "4" }, baths: { v: "0.5" } } }, records: { beds: 2, baths: 1 } };
  assert(F(src, "beds").v === 3 && F(src, "beds").from === "mail" && F(src, "baths").v === 2, "the deal email before the web and the county");
  assert(JSON.stringify(F(src, "beds").said) === JSON.stringify([{ from: "web", v: 4 }, { from: "rec", v: 2 }]) && JSON.stringify(F(src, "baths").said) === JSON.stringify([{ from: "rec", v: 1 }]), "what the others say is kept; half a bathroom can't be all of them, so it's passed over");
  assert(F({ ...src, found: {} }, "baths").v === 1 && F({ ...src, found: {} }, "baths").from === "rec" && F({ research: src.research }, "baths").v === 0, "with no email: the county, and not the web's half a bathroom");
  assert(F({ ...src, brief: { facts: { baths: "1.5" } } }, "baths").v === 1.5 && F({ ...src, brief: { facts: { baths: "1.5" } }, compHome: { baths: 2.5 } }, "baths").from === "own", "typed in the brief wins over the sources, and typed on the house wins over both");
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  await t.dash(/^Properties/);
  await click(row(/512 Sample/));
  await wait();
  await click(nav(/^Property data/));
  await wait();
  assert(+field("Bedrooms").value === 3 && /from the deal email; the web says 4, the county says 2/.test(fieldBox("Bedrooms").textContent), "Property data: 3 bedrooms, from the deal email, and what the web and the county say");
  assert(+field("Bathrooms").value === 2 && /from the deal email; the county says 1/.test(fieldBox("Bathrooms").textContent), "2 bathrooms");
  const web = () => doc.querySelector(".rs-card");
  const webRow = (l) => [...web().querySelectorAll(".pr-row")].find((r) => r.querySelector("span").textContent === l).textContent;
  assert(/^Bathrooms2from the deal email; the web says 0\.5, which can't be all of them; the county says 1$/.test(webRow("Bathrooms")), "the web research's card has the same number, and says what the web wrote");
  await click(nav(/^Comps/));
  await until(() => doc.querySelector(".cmp-home") && !/Checking/.test((doc.querySelector(".cmp-houses") || {}).textContent || ""));
  const home = () => doc.querySelector(".cmp-home").textContent;
  assert(/Bedrooms3the web says 4, the county says 2/.test(home()) && /Bathrooms2the county says 1/.test(home()), "and so does Comps");
  assert(/Levels1/.test(home()) && /BasementNone/.test(home()) && /Garage2 cars, detached/.test(home()), "levels, basement and garage: the email's too, not the web's");

  console.log("2. Typed once, used everywhere");
  await click(nav(/^Property data/));
  await wait();
  await setVal(field("Bathrooms"), 2.5);
  await wait();
  assert(/typed by hand; the deal email says 2, the county says 1/.test(fieldBox("Bathrooms").textContent) && /^Bathrooms2\.5typed by hand/.test(webRow("Bathrooms")), "typed on Property data: the web research's card follows");
  await click(btn(/^Edit$/, web()));
  await setVal(field("Roof", web()), "Metal, 2024");
  await setVal(field("Basement", web()), "full");
  await click(btn(/^Save$/, web()));
  assert(/^RoofMetal, 2024typed by hand; the web says Asphalt$/.test(webRow("Roof")) && /^BasementFull/.test(webRow("Basement")), "a detail of the web research corrected by hand, next to what the web says");
  await click(nav(/^Comps/));
  await wait();
  assert(/Bathrooms2\.5the deal email says 2, the county says 1/.test(home()) && /BasementFull/.test(home()), "Comps has both");
  await wait(20);
  await until(() => saved(idA).mgmt.compHome && saved(idA).mgmt.compHome.txt);
  assert(saved(idA).mgmt.compHome.baths === 2.5 && saved(idA).mgmt.compHome.txt.roof === "Metal, 2024" && saved(idA).mgmt.found.baths === 2, "saved with the deal; what the email said stays as it was");
  await click(btn(/^Edit$/, doc.querySelector(".cmp-home")));
  await setVal(field("Baths", doc.querySelector(".cmp-home")), 2);
  await setVal(field("Basement", doc.querySelector(".cmp-home")), "");
  await click(btn(/^Save$/, doc.querySelector(".cmp-home")));
  await wait();
  assert(/Bathrooms2the county says 1/.test(home()) && /BasementNone/.test(home()), "put back to what the email says: nothing is kept by hand for it, and the roof stays");
  await until(() => !saved(idA).mgmt.compHome.baths);
  assert(saved(idA).mgmt.compHome.txt.roof === "Metal, 2024" && !("base" in saved(idA).mgmt.compHome), "saved so");

  console.log("3. The deal email's numbers, against the analysis's now");
  await click(nav(/^Overview$/));
  await wait();
  const card = () => doc.querySelector(".fnd").textContent;
  assert(/\$130,000; the analysis has \$125,000/.test(card()), "the asking price, and the price in the analysis");
  assert(/\$250,000, from the recorded sales; changed to \$240,000 since/.test(card()), "our ARV, changed since");
  assert(/\$40,000; changed to \$52,000 since/.test(card()) && /Changed to 6 months since/.test(card()), "the rehab and the hold time too");
  await click(nav(/^Flip analysis$/));
  await wait();
  assert(/The seller's rehab estimate: \$40,000\. Below it's \$52,000 now/.test(doc.querySelector(".uw-found").textContent), "and by the rehab estimate");
  await setVal(field("After repair value (ARV)"), 250000);
  await click(nav(/^Overview$/));
  await wait();
  assert(/\$250,000, from the recorded sales, entered in the analysis/.test(card()), "the same number: entered in the analysis, as before");

  console.log("4. The neighborhood text, without what was cut out of its middle");
  await click(nav(/^Property data/));
  await wait();
  assert(!/active A|property as near|A listing describes/.test(web().textContent) && /The house is near Sample Park\./.test(web().textContent), "a sentence with words missing in its middle isn't shown, nor one about the listing");
  const hood = (x) => win.eval("rsHood")(x);
  assert(hood("The property is described in the listing as near Fountain Square.") === "The property is near Fountain Square.", "“is described in the listing as near” reads as a sentence");
  assert(hood("The active listing describes a gutted interior. It is near a park.") === "It is near a park." && hood("The listing says that the roof is new.") === "The roof is new.", "what the listing describes goes whole; what it says that is a fact stays");

  console.log("5. What the comps say about the ARV");
  await click(nav(/^Comps/));
  await until(() => doc.querySelectorAll("tr[data-comp]").length === 4 && !/Checking/.test(doc.querySelector(".cmp-houses").textContent));
  const comp = (id) => doc.querySelector(`tr[data-comp="${id}"]`);
  const used = (id) => comp(id).querySelector(".cmp-use").checked;
  assert(used("k1") && used("k4") && !used("k2") && /date not known/.test(comp("k2").textContent), "a sale with no date isn't in the average");
  assert(!used("k3") && /The same sale as 600 Sample Ln, counted once/.test(comp("k3").textContent), "the same sale listed twice counts once");
  await click(comp("k2").querySelector(".cmp-use"));
  assert(used("k2"), "it can still be ticked by hand");
  await click(comp("k2").querySelector(".cmp-use"));
  const why = () => comp("k4").querySelector(".cmp-v").textContent + " " + (comp("k4").querySelector(".cmp-why") || { textContent: "" }).textContent;
  assert(parseInt(why(), 10) < 80 && /0\.5 bath less/.test(why()), "1.5 bathrooms against 2: it isn't at 80%; its price isn't changed");
  assert(/Main roadNot known: the city's streets aren't on this map\. The nearest state road is State Rte 999, 0\.\d mi away/.test(doc.querySelector(".cmp-around").textContent), "in Ohio the map has only the state roads, so it doesn't say the house isn't on a main road");
  await click(comp("k1").querySelector(".cmp-v"));
  assert(/Road between them\u22123%Not known/.test(doc.querySelector(".cmp-ck").textContent) && /Stands on a main road\u22121%Not known/.test(doc.querySelector(".cmp-ck").textContent), "nor that there is no main road between two houses");
  await click(comp("k1").querySelector(".cmp-v"));
  const V = (x) => win.eval("cmpVerdict")(x);
  const st = (value, n = 4) => ({ value, n });
  assert(V({ arv: 250000, st: st(245000), rec: { mid: 250000, lo: 240000, hi: 262000 } }).tone === "ok" && /^The ARV is supported$/.test(V({ arv: 250000, st: st(245000), rec: { mid: 250000, lo: 240000, hi: 262000 } }).head), "up to 5% over either estimate: supported");
  assert(/optimistic/.test(V({ arv: 260000, st: st(240000), rec: null }).head) && /isn't supported/.test(V({ arv: 290000, st: st(240000), rec: { mid: 245000, lo: 230000, hi: 255000 } }).head), "8% over: optimistic; far over both: not supported");
  assert(/inside their range/.test(V({ arv: 260000, st: null, rec: { mid: 245000, lo: 230000, hi: 262000 } }).text) && /above their range/.test(V({ arv: 270000, st: null, rec: { mid: 245000, lo: 230000, hi: 262000 } }).text), "against the recorded sales' range");
  const split = V({ arv: 200000, st: st(300000), rec: { mid: 210000, lo: 200000, hi: 220000 } });
  assert(split.tone === "warn" && /two estimates disagree/.test(split.head) && /43% apart/.test(split.text), "two estimates far apart aren't a green light");
  const farOne = [{ c: { address: "9 Far St, Lakewood, OH" } }];
  const loose = V({ arv: 225000, st: st(225000, 9), rec: { mid: 230000, lo: 220000, hi: 240000 }, far: farOne, rest: 183000 });
  assert(loose.tone === "warn" && loose.head === "The comps don't settle the ARV" && /One comp is far from the rest: 9 Far St\. Without it the comps say \$183,000, and the ARV is 23% above that\./.test(loose.text), "one far comp carries the average: it isn't called supported");
  assert(V({ arv: 180000, st: st(200000, 9), far: farOne, rest: 190000 }).tone === "ok", "a far comp that changes nothing is only mentioned");
  assert(V({ arv: 0, st: st(200000) }) === null && /Nothing to check/.test(V({ arv: 1, st: null, rec: null }).head), "no ARV: nothing said; nothing to check against: says so");
  const farOf = (v) => win.eval("cmpFar")(v.map((worth) => ({ worth }))).map((r) => r.worth);
  assert(farOf([100, 200, 210, 220]).join() === "100" && farOf([200, 210, 220, 400]).join() === "400" && !farOf([100, 200, 210]).length && !farOf([100, 110, 300, 320]).length, "far from the rest: of four or more, and only when there is a rest");
  const g = (h, c, x) => win.eval("cmpGrade")(h, c, x || { mi: 0.1, roads: true, some: true });
  const same = { type: "sf", beds: 3, baths: 2, levels: "1", base: "none", gar: "2", garKind: "attached", sqft: 1500, year: 1950, style: "Ranch", date: day(-30), price: 1 };
  const off = (h, c, k) => g(h, c).items.find((i) => i.k === k).m;
  assert(off(same, { ...same, baths: 1.5 }, "baths") === 5 && off({ ...same, baths: 1 }, { ...same, baths: 2 }, "baths") === 7 && off({ ...same, baths: 2.5 }, { ...same, baths: 3 }, "baths") === 2, "v165: bathrooms take off the gap the sales show: 5% for 1.5 against 2, 7% for 1, 2% for 2.5 against 3");
  assert(g(same, { ...same, date: day(40) }).v === "weak" && /is still ahead/.test(g(same, { ...same, date: day(40) }).why.join()), "a sale dated ahead is under 50%, not the freshest");

  console.log("6. The map of the comps, asked again");
  assert(/604 Sample Lane wasn't found on the map/.test(doc.querySelector(".cmp-map").textContent), "one address wasn't found");
  missing = /^9 Lost/;
  await click(btn(/Try again/, doc.querySelector(".cmp-map")));
  await until(() => !/wasn't found|Finding/.test(doc.querySelector(".cmp-map").textContent) && !/Checking/.test(doc.querySelector(".cmp-houses").textContent));
  assert(/0\.\d mi/.test(comp("k2").textContent), "Try again finds it, without opening the app again");

  await t.dash(/^Properties/);
  await click(row(/9 Lost/));
  await wait();
  await click(nav(/^Comps/));
  const around = () => doc.querySelector(".cmp-around").textContent;
  await until(() => /wasn't found on the map/.test(around()));
  assert(/This house wasn't found on the map, so what's around it and how far the sales are can't be checked/.test(around()), "a house that isn't found, with no comps yet: it says so, instead of an empty card");
  missing = /^$/;
  await click(btn(/Try again/, doc.querySelector(".cmp-around")));
  await until(() => /Main road/.test(around()));
  assert(/Main road/.test(around()) && !/wasn't found/.test(around()), "and it can be asked again");

  console.log("7. A bought deal's brief: the original estimate or the forecast, chosen before it goes out");
  await t.dash(/^Active projects/);
  await click(row(/77 Example/));
  await wait();
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait(14);
  const md = t.modal();
  const bar = () => md.querySelector(".ib-bar-st").textContent.trim();
  const pub = () => md.querySelector('[data-act="brief-publish"]');
  const numRow = (re) => [...md.querySelectorAll(".ib-num")].find((r) => re.test(r.textContent));
  const vals = (re) => [...numRow(re).querySelectorAll("b")].map((b) => b.textContent);
  const page = () => JSON.parse(Buffer.from(md.querySelector(".ib-frame").getAttribute("src").split("#j=")[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  assert(/Original estimate.*Flip analysis.*Forecast now.*Longer rehab/.test(numRow(/Investors see/).textContent), "both sets, the forecast by its scenario's name");
  assert(vals(/^Rehab/).join() === "$110,000,$135,000" && vals(/^Expected sale price/).join() === "$425,000,$400,000" && /^7 months$/.test(vals(/How long/)[0]) && /^(10|11) months$/.test(vals(/How long/)[1]), "rehab, sale price and time, side by side: " + [vals(/^Rehab/), vals(/^Expected sale/), vals(/How long/)].join(" | "));
  assert(/Choose which numbers investors see, below/.test(bar()) && pub().disabled && [...md.querySelectorAll(".ib-bar .ib-btn")].filter((b) => /WhatsApp|Copy link|save PDF/.test(b.textContent)).every((b) => b.disabled || b.classList.contains("dis")), "nothing goes out until one is chosen: no link, no WhatsApp, no PDF");
  const radio = (i) => md.querySelectorAll('.ib-num-h input[type="radio"]')[i];
  await click(radio(1));
  await sleep(400); // the preview follows a moment later
  await wait(12);
  assert(!pub().disabled && page().n.v === 400000 && page().n.r === 135000 && page().n.m >= 10 && page().n.h % 100 === 0, "the forecast: its numbers are on the page");
  await click(radio(0));
  await sleep(400); // the preview follows a moment later
  await wait(12);
  assert(page().n.v === 425000 && page().n.r === 110000 && page().n.m === 7, "the original estimate: back to the analysis's");
  await click(radio(1));
  await sleep(400); // the preview follows a moment later
  await wait(12);

  console.log("8. A market figure in the text, next to the page's own");
  const flags = () => [...md.querySelectorAll(".ib-flag")].map((x) => x.textContent.trim());
  assert(flags().filter((x) => /A market figure\. The page has a block for them \(\$205,000, ZIP 44102, Oct 2026\)/.test(x)).length === 2, "marked in the text and in a point: " + flags().length);
  assert(md.querySelectorAll("textarea")[0].value === brief.intro, "his text itself isn't changed");
  await click(btn(/Take this point out/, md));
  await wait();
  assert(md.querySelectorAll("textarea")[1].value === "קרוב לפארק\nקרוב לתחנת הרכבת" && flags().filter((x) => /A market figure/.test(x)).length === 1, "one click takes the point out");
  const chk = [...md.querySelectorAll(".ib-chk")].find((l) => /market numbers/.test(l.textContent)).querySelector("input");
  await click(chk);
  await wait();
  assert(!flags().some((x) => /A market figure/.test(x)), "without the page's block there is nothing to disagree with");
  await click(chk);
  assert(page().f.ba === 1.5, "the bathrooms typed in the brief");
  await click(pub());
  await wait(14);
  assert(saves.length === 1 && saves[0].data.n.v === 400000 && /^Online, as of/.test(bar()), "online, with the forecast's numbers");
  await click(md.querySelector(".ib-x"));
  await wait(20);
  await until(() => (saved(idB).mgmt.brief || {}).nums === "fc" && saved(idB).mgmt.brief.pub);
  assert(saved(idB).mgmt.brief.nums === "fc", "the choice is kept with the deal");
  assert(!doc.querySelector(".dh-actions .ib-dot"), "no mark on the button: the link has the forecast's numbers");
  await click(nav(/^Property data/));
  await wait();
  assert(+field("Bathrooms").value === 1.5 && /typed in the brief; the web says 1/.test(fieldBox("Bathrooms").textContent), "what was typed in the brief is on Property data too");
  // the last one typed is the one everywhere, wherever it was typed
  const type = async (l, v) => {
    const el = field(l);
    await setVal(el, v);
    el.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true }));
    await wait();
  };
  await type("Bathrooms", 2);
  assert(/typed by hand; the web says 1/.test(fieldBox("Bathrooms").textContent), "typed on Property data after the brief");
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(600);
  await wait(14);
  const inBrief = (l) => [...t.modal().querySelectorAll(".ib-facts .ib-f")].find((x) => x.querySelector("span").textContent === l).querySelector("input");
  const page2 = () => JSON.parse(Buffer.from(t.modal().querySelector(".ib-frame").getAttribute("src").split("#j=")[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  assert(inBrief("Bathrooms").value === "2" && page2().f.ba === 2, "the brief follows it");
  await setVal(inBrief("Bathrooms"), "2.5");
  await sleep(400);
  await wait(12);
  assert(page2().f.ba === 2.5, "then typed in the brief");
  await click(t.modal().querySelector(".ib-x"));
  await wait();
  assert(+field("Bathrooms").value === 2.5 && /typed in the brief; the web says 1/.test(fieldBox("Bathrooms").textContent), "and Property data follows the brief");
  await type("Bathrooms", 0);
  assert(+field("Bathrooms").value === 1 && /^Bathroomsfrom the web$/.test(fieldBox("Bathrooms").textContent.replace(/\s+/g, " ").trim()), "cleared: back to what the web says");
  await until(() => !((saved(idB).mgmt.brief || {}).facts || {}).baths && !(saved(idB).mgmt.compHome || {}).baths);
  assert(!saved(idB).mgmt.brief.facts.baths && !(saved(idB).mgmt.compHome || {}).baths, "and nothing typed is left behind");
  await click(nav(/^Flip analysis$/));
  await setVal(field("After repair value (ARV)"), 430000);
  await wait();
  assert(!doc.querySelector(".dh-actions .ib-dot"), "the original estimate moves: the link isn't old, it shows the forecast");

  console.log("8b. The deal's address changed after the look-ups");
  const here = (m, a) => win.eval("hfHere")(m, a);
  const read = { records: { for: "123 Sample St, Cleveland, OH 44102", beds: 2 }, research: { for: "123 Sample St, Cleveland, OH 44102", facts: { baths: { v: "1" } } }, found: { baths: 2 } };
  assert(F(here(read, "123 Sample Street, Cleveland, OH 44102"), "beds").v === 2 && here(read, "123 Sample St, Cleveland, OH 44102") === read, "the same house written another way: its facts stay");
  assert(F(here(read, "125 Sample St, Cleveland, OH 44102"), "beds").v === 0 && here(read, "123 Sample St, Cleveland, OH 44105").research === null && here(read, "9 Other Rd, Lakewood, OH 44107").found.baths === 2, "another house: what the county and the web said about the first one doesn't count");

  const at = (x, y) => win.eval("slSameAt")(x, y);
  assert(at("123 Sample St, Cleveland, OH 44102", "123 SAMPLE STREET, CLEVELAND, OH, 44102") && at("10152 Sample Ridge Dr, Indianapolis", "10152 Sample Ridge Dr, Indianapolis, IN 46229") && !at("123 Sample St, Cleveland, OH", "123 Sample St, Lakewood, OH") && !at("123 Sample St, Cleveland, OH 44102", "123 Sample St, Cleveland, OH 44105"), "one house: the street, and the zip or the city");
  const mergeU = (x, y) => win.eval("mergeUtilities")(x, y).u.items.map((i) => i.name).join("|");
  const was = { address: "123 Sample St, Cleveland, OH 44102", items: [{ type: "sewer", name: "NEORSD (Sewer District)", id: "neorsd", source: "city" }, { type: "gas", name: "My Gas Co", id: "x-my", source: "manual" }] };
  const now = (address) => ({ address, items: [{ type: "sewer", name: "" }, { type: "gas", name: "CenterPoint Energy", id: "centerpoint-in", source: "map" }] });
  assert(mergeU(was, now("9 Other Rd, Whiteland, IN 46184")) === "|My Gas Co" && mergeU(was, now("123 Sample Street, Cleveland, OH 44102")) === "NEORSD (Sewer District)|My Gas Co", "utilities: another house doesn't keep the first one's sewer company; what was typed by hand stays");
  assert(win.eval("utilNice")("JOHNSON COUNTY RURAL E M C") === "Johnson County REMC" && win.eval("utilNice")("TOWN OF SAMPLE - (IN)") === "Town of Sample", "the maps' names, as people write them");

  console.log("9. The facts a brief gives");
  const bf = (m, sq, yr) => win.eval("briefFactsOf")(m.research || null, m.records || null, sq, yr, m);
  const f1 = bf(saved(idA).mgmt, 1500, 1950);
  assert(f1.beds === 3 && f1.baths === 2, "the same bedrooms and bathrooms as on the other screens");
  assert(bf({ found: { basement: "Half, unfinished", garage: "1-car attached" } }, 0, 0).basement === "Half, unfinished" && bf({ compHome: { gar: "2", garKind: "detached" } }, 0, 0).parking === "2 cars, detached", "basement and parking from the email, or as typed");

  assert(!t.errors.filter((e) => !/Not implemented|act\(/.test(e)).length, "no errors: " + t.errors.slice(0, 2).join(" / "));
  console.log("\nALL ONE-FACT TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
