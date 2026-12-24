// v116: Property data › Web research. Perplexity, through Kappa's n8n ("Kappa · Deal Breaker property research"),
// searches listing and record sites for the exact address: beds, baths, size, year built, basement, parking… each
// with its sources, and a neighborhood overview. It runs by itself once per address (not for sold or dead deals),
// with the user's Google sign-in, and is kept with the deal. Empty size and year built fill in from it.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  const deal = (address, extra) => ({ address, sqft: 0, yearBuilt: 0, holdMonths: 5, arv: 230000, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 40000, stage: "analyzing", ...extra });
  const CARR = "4623 Carrollton Ave, Indianapolis, IN 46205";
  const OAK = "12 Oak St, Indianapolis, IN 46205";
  const ELM = "77 Elm Ave, Cleveland, OH 44102";
  const fC = drive.add(CARR + ".json", deal(CARR));
  drive.add(OAK + ".json", deal(OAK, { stage: "sold", mgmt: { stage: "sold" } }));
  drive.add(ELM + ".json", deal(ELM, { sqft: 1500 }));

  const ok = (facts, extra) => ({
    ok: true,
    model: "perplexity/sonar",
    at: "2026-12-13T12:00:00.000Z",
    cost: 0.0142,
    data: {
      matched_address: "4623 Carrollton Ave, Indianapolis, IN 46205",
      facts,
      conflicts: ["Zillow lists 3 bedrooms; Redfin lists 4."],
      neighborhood: {
        name: "Meridian-Kessler (sources use both labels)",
        summary: "About 5 miles north of downtown Indianapolis, close to College Avenue's shops [1]. Homes.com places the address in Meridian Kessler, while city guides call it SoBro. I-65 is 10 minutes away [2].",
        highlights: ["Walkable to College Ave shops and restaurants", "10 minutes to downtown"],
        market: { area: "ZIP 46205", median_sale_price: "$265,000", median_days_on_market: extra && extra.noYoy ? "88 days (reported for the week ending Dec 4, 2026)" : "21", yoy_change: extra && extra.noYoy ? "Not stated in the result for October 2026" : "+4.1%", as_of: "Oct 2026", source_ids: [2] },
        source_ids: [1, 2],
      },
      ...(extra && extra.matched_address ? { matched_address: extra.matched_address } : {}),
    },
    sources: [
      { id: 1, url: "https://www.zillow.com/homedetails/4623-Carrollton-Ave/1_zpid/", title: "4623 Carrollton Ave | Zillow" },
      { id: 2, url: "https://www.redfin.com/IN/Indianapolis/4623-Carrollton-Ave-46205/home/1", title: "4623 Carrollton Ave | Redfin" },
      { id: 3, url: "javascript:alert(1)", title: "bad" },
    ],
  });
  const CARR_FACTS = [
    { field: "beds", value: "3", source_ids: [1, 2] },
    { field: "baths_total", value: "1.5", source_ids: [1] },
    { field: "baths_full", value: "1", source_ids: [1] },
    { field: "baths_half", value: "1", source_ids: [1] },
    { field: "living_sqft", value: "1,240 sq ft", source_ids: [2] },
    { field: "year_built", value: "1924", source_ids: [2] },
    { field: "basement", value: "Full, unfinished", source_ids: [1] },
    { field: "garage", value: "Detached garage; car count not stated", source_ids: [2] },
    { field: "lot_sqft", value: "5,797–5,798 sq ft (sources differ)", source_ids: [1, 2] },
    { field: "heating", value: "Unknown", source_ids: [] },
    { field: "listing_status", value: "Off market", source_ids: [1] },
    { field: "last_sale_price", value: "$84,000", source_ids: [2] },
  ];
  const calls = [];
  let reply = () => ok(CARR_FACTS);
  const t = await boot({
    drive,
    settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" },
    research: async (body) => {
      calls.push(body);
      return reply(body);
    },
  });
  const { doc, click, btn, settle, sleep, nav } = t;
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
  const card = () => doc.querySelector(".rs-card");
  const rsRow = (l) => [...card().querySelectorAll(".pr-row")].find((r) => r.querySelector("span").textContent === l);
  const val = (l) => (rsRow(l) ? rsRow(l).querySelector("b").textContent : "");
  const saved = (fid) => JSON.parse(drive.files[fid].content);

  console.log("1. Nothing is asked before Google is connected");
  await sleep(1800);
  await wait();
  assert(calls.length === 0, "no Google sign-in, no research");

  console.log("2. Signed in: the research runs by itself, once, and is kept with the deal");
  await click(btn("Connect Google"));
  await wait(12);
  await openDeal("4623 Carrollton");
  await sleep(1800);
  await wait(12);
  assert(calls.length === 1 && calls[0].address === CARR && /^tok\d+$/.test(calls[0].googleToken), "one call to n8n with the address and the Google sign-in (Perplexity's key stays in n8n)");
  await click(nav(/^Property data$/));
  assert(card().querySelector(".dcard-r").textContent === "Perplexity, 12/13/2026" && /\$0\.014/.test(card().querySelector(".dcard-r").title), "who answered and when (the cost on hover)");
  assert(val("Bedrooms").startsWith("3") && val("Bathrooms").startsWith("1.5 (1 full, 1 half)") && val("Basement").startsWith("Full, unfinished") && val("Garage") === "Detached garage" && val("Lot") === "5,797–5,798 sq ft", "beds, baths (full and half), basement, garage; values without remarks (“car count not stated”, “(sources differ)”)");
  assert(val("Living area").startsWith("1,240 sq ft") && val("Year built").startsWith("1924"), "size and year built");
  assert(!rsRow("Heating"), "an 'Unknown' value isn't shown");
  assert(!card().querySelector("a") && !/Zillow|Redfin/.test(card().querySelector(".rs-grid").textContent.replace(/The sources disagree.*$/, "")), "no source links or site names on the card");
  assert(val("Listing status").startsWith("Off market") && val("Last sale price").startsWith("$84,000"), "listing and sales");
  assert(!/Redfin lists 4/.test(card().textContent) && /The sources disagree on one detail/.test(card().textContent), "where the sources disagree: one folded line");
  await click(btn(/The sources disagree on one detail/, card()));
  assert(/Redfin lists 4/.test(card().textContent), "it opens on a click");
  const hood = card().querySelector(".rs-hood");
  assert(hood.querySelector(".pr-h").textContent === "Neighborhood: Meridian-Kessler" && /north of downtown Indianapolis, close to College Avenue's shops\. I-65/.test(hood.textContent) && !/\[1\]/.test(hood.textContent), "the neighborhood overview, without the citation marks");
  assert(!/Homes\.com|city guides/.test(hood.textContent), "no sentence naming a website or talking about the sources");
  assert(/\$265,000/.test(hood.textContent) && /\+4\.1%/.test(hood.textContent) && /ZIP 46205, Oct 2026/.test(hood.textContent), "the area's market with its date");
  assert(!/All \d+ sources/.test(card().textContent), "no list of sources");
  assert(t.field("Square feet").value === "1,240" && t.field("Year built").value === "1924", "an empty size and year built filled in from the web");
  await sleep(1700);
  await wait(10);
  const s1 = saved(fC);
  assert(s1.mgmt.research && s1.mgmt.research.for === CARR && s1.mgmt.research.facts.beds.v === "3" && s1.mgmt.research.hood.name === "Meridian-Kessler (sources use both labels)" && s1.mgmt.research.sources.length === 2 && s1.sqft === 1240, "kept with the deal (saved by itself)");

  console.log("3. Refresh: Perplexity's errors say what to do; the kept research stays");
  reply = () => ({ status: 502, body: { ok: false, error: "perplexity_credit" } });
  await click(btn(/Refresh/, card()));
  await wait(12);
  assert(/Perplexity is out of credit/.test(card().textContent) && val("Bedrooms").startsWith("3"), "out of credit: says so, keeps what it had");
  reply = () => ({ status: 404, body: { code: 404, message: "The requested webhook is not registered." } });
  await click(btn(/Refresh/, card()));
  await wait(12);
  assert(/isn't switched on in n8n yet/.test(card().textContent), "the n8n workflow not switched on: says which one");

  console.log("4. An expired sign-in is renewed and the search runs again");
  const before = calls.length;
  let first = true;
  reply = () => {
    if (first) {
      first = false;
      return { status: 401, body: { ok: false, error: "signin_required" } };
    }
    return ok([{ field: "beds", value: "4", source_ids: [2] }]);
  };
  await click(btn(/Refresh/, card()));
  await wait(14);
  const two = calls.slice(before);
  assert(two.length === 2 && two[0].googleToken !== two[1].googleToken, "the second try goes with a renewed sign-in");
  assert(val("Bedrooms").startsWith("4") && !card().querySelector(".tk-err"), "and the new answer replaces the old one");

  console.log("5. Sold deals aren't searched by themselves; a deal already searched isn't searched again");
  const b5 = calls.length;
  await openDeal("12 Oak");
  await sleep(1800);
  await wait();
  assert(calls.length === b5, "a sold deal: nothing asked");
  await click(nav(/^Property data$/));
  reply = (body) => ok([{ field: "beds", value: "2", source_ids: [1] }], { matched_address: "14 Oak St, Indianapolis, IN 46205" });
  await click(btn(/Search the web/, card()));
  await wait(12);
  assert(calls.length === b5 + 1 && calls[b5].address === OAK, "Search the web runs it");
  assert(/These details are for 14 Oak St/.test(card().textContent), "a warning when the sources describe another house number");
  await openDeal("4623 Carrollton");
  await sleep(1800);
  await wait();
  assert(calls.length === b5 + 1, "the researched deal isn't searched again");

  console.log("6. The deal's own size stays; it's shown next to the web's");
  reply = () => ok([{ field: "living_sqft", value: "1,320 sq ft", source_ids: [1] }], { noYoy: true });
  await openDeal("77 Elm");
  await sleep(1800);
  await wait(12);
  await click(nav(/^Property data$/));
  assert(t.field("Square feet").value === "1,500" && val("Living area").startsWith("1,320 sq ft (deal: 1,500)"), "the deal's 1,500 sq ft kept, the difference shown");
  assert(!/Year over year/.test(card().querySelector(".rs-mk").textContent) && !/Not stated/.test(card().textContent), "a market figure the sources don't give is left out, not shown as 'Not stated'");
  assert(/88 days/.test(card().querySelector(".rs-mk").textContent) && !/reported for the week/.test(card().textContent), "only the figure of a wordy market value: 88 days");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL RESEARCH TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
