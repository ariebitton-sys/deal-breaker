// v138: the way from a deal being analyzed to its Flip analysis: an Analyze button on each row of Properties, and on the
// Overview a Next up step that says what the analysis still needs.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  const A = "100 Sample St, Indianapolis, IN 46201";
  const B = "200 Example Ave, Indianapolis, IN 46219";
  drive.add(A + ".json", { address: A, sqft: 1300, yearBuilt: 1960, holdMonths: 0, arv: 230000, purchase: 120000, repairs: [], useRepairBuilder: false, manualRepair: 0, stage: "analyzing", photosUrl: "https://photos.example.com/album/1", mgmt: { found: { at: "2026-12-20T08:00:00Z", by: "Sample Wholesale", sent: "2026-12-19", ask: 120000, arv: 230000, condition: "Roof 5 yrs, water heater 5 yrs, furnace 10 yrs, AC 23 yrs" } } });
  // v143: a deal the daily email workflow drafted: its rehab lines from the seller's photos, our ARV and the hold time
  const C = "300 Model Rd, Indianapolis, IN 46227";
  const R = (label, qty, note, likely) => ({ group: "Interior", label, price: label === "Flooring" ? 5 : label === "Contingency" ? 10 : label === "Furnace and A/C" ? 8500 : 12000, lump: true, qty, ...(label === "Flooring" ? { per: "sqft" } : label === "Contingency" ? { per: "pct" } : {}), ...(note ? { note } : {}), ...(likely ? { likely: true } : {}) });
  drive.add(C + ".json", { address: C, sqft: 1200, yearBuilt: 1997, holdMonths: 5, arv: 240000, purchase: 140000, useRepairBuilder: true, manualRepair: 0, stage: "analyzing", photosUrl: "https://photos.example.com/album/3", savedBy: "automation",
    repairs: [R("Kitchen", 1, "Dated oak cabinets and laminate counters (photo 9)"), R("Flooring", 1, "Worn carpet in the bedrooms"), R("Furnace and A/C", 1, "Likely: the age of the furnace and the AC is not known, and the house is from 1997 (29 years). Check at the inspection.", true), R("Tile work", 0, "not used"), R("Contingency", 1)],
    mgmt: { found: { at: "2026-12-21T08:00:00Z", by: "Sample Wholesale", sent: "2026-12-20", ask: 140000, arv: 250000, ours: 240000, rehabFrom: "photos", hold: { months: 5, rehab: 2.5, dom: 30 },
      photos: { total: 29150, n: 30, of: 64, overall: "moderate", finish: "standard_flip", basis: "Two renovated sales nearby had white cabinets and LVP.", notSeen: ["Roof from above", "Electrical panel"], risks: ["A stain in the hall bath ceiling", "The water heater has no label"], summary: "A dated 1997 ranch in sound shape." } } } });
  drive.add(B + ".json", { address: B, sqft: 1400, yearBuilt: 1975, holdMonths: 5, arv: 240000, purchase: 110000, repairs: [], useRepairBuilder: false, manualRepair: 40000, stage: "analyzing" });
  // v167: no photos could be read: the workflow's rehab is a guess by the size
  const G = "400 Guess Ln, Indianapolis, IN 46227";
  drive.add(G + ".json", { address: G, sqft: 1500, yearBuilt: 1989, holdMonths: 6, arv: 275000, purchase: 95000, taxAnnual: 3000, pm: { type: "flat", val: 3500 }, repairs: [], useRepairBuilder: false, manualRepair: 77000, stage: "analyzing", savedBy: "automation",
    mgmt: { found: { at: "2026-12-28T08:00:00Z", by: "Sample Wholesale", sent: "2026-12-27", ask: 95000, arv: 275000, ours: 278000, rehabFrom: "size", guess: 77000, hold: { months: 6, rehab: 3.5, dom: 43 } } } });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, click, btn, settle, sleep, nav } = t;
  const wait = async (n = 10) => {
    await sleep(40);
    await settle(n);
  };
  const row = (re) => [...doc.querySelectorAll("tr.dt-row")].find((r) => re.test(r.textContent));
  const here = () => (doc.querySelector("[data-pnav].on, [data-pnav][aria-current]") || {}).textContent || "";
  const uwShown = () => /After repair value/.test(doc.body.textContent) && /Rehab estimate/.test(doc.body.textContent);
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  await t.dash(/^Properties/);

  console.log("1. Properties: Analyze opens the deal on its Flip analysis");
  assert(row(/100 Sample/) && row(/100 Sample/).querySelector(".dt-go"), "each row has an Analyze button");
  await click(row(/100 Sample/).querySelector(".dt-go"));
  await wait();
  assert(uwShown(), "the deal opens on the Flip analysis");

  console.log("1b. By the rehab estimate: the email's word on the condition, and the photos");
  const uf = doc.querySelector(".uw-found");
  assert(uf && /Roof 5 yrs, water heater 5 yrs, furnace 10 yrs, AC 23 yrs/.test(uf.textContent) && uf.querySelector("a.fnd-photos").href === "https://photos.example.com/album/1", "the condition and the photos sit by the rehab estimate");

  console.log("2. Overview: Next up says what the analysis needs");
  await click(nav(/^Overview$/));
  await wait();
  const step = () => doc.querySelector(".nx-uw");
  assert(step() && /Fill in the rehab and hold time/.test(step().textContent), "ARV and price are in: the rehab and hold time are missing");
  assert(step().querySelector(".nx-uw-btn.go"), "the button stands out while something is missing");
  const ph = doc.querySelector(".fnd .fnd-photos");
  assert(ph && ph.href === "https://photos.example.com/album/1" && /Photos/.test(ph.textContent), "the deal email card opens the seller's photos");
  assert(/ConditionRoof 5 yrs/.test(doc.querySelector(".fnd").textContent), "the condition, as the email put it");
  await click(step().querySelector(".nx-uw-btn"));
  await wait();
  assert(uwShown(), "the button opens the Flip analysis");


  console.log("3. A deal with its numbers in: the step only points to them");
  await t.dash(/^Properties/);
  await click(row(/200 Example/));
  await wait();
  assert(step(), "a row itself still opens the Overview");
  assert(/Check the numbers/.test(step().textContent) && /grade/.test(step().textContent) && !step().querySelector(".nx-uw-btn.go"), "with nothing missing: check the numbers, with the grade, and a quiet button");
  assert(/Make an offer/.test(doc.querySelector(".nx").textContent), "the offer step stays");

  console.log("3b. The checked price list: per square foot, per square foot of roof, and a contingency");
  const P = t.win.repairPriced(
    [
      { label: "Kitchen", price: 12000, lump: true, qty: 1 },
      { label: "Full bathroom", price: 5000, lump: false, qty: 2 },
      { label: "Flooring", price: 5, per: "sqft", lump: true, qty: 1 },
      { label: "Roof", price: 6, per: "roof", lump: true, qty: 1 },
      { label: "Windows", price: 600, lump: false, qty: 0 },
      { label: "Contingency", price: 10, per: "pct", lump: true, qty: 1 },
    ],
    1400,
    2,
  );
  assert(P.base === 12000 + 10000 + 7000 + 4200 && P.total === Math.round(P.base * 1.1), "flooring at $5 a sq ft of 1,400, the roof over two levels, and 10% on top: " + P.total);
  assert(t.win.repairLevels({ found: { levels: "1.5" } }) === 1.5 && t.win.repairLevels({}) === 1, "levels from what is known, else one");
  const L = t.win.eval("DEFAULT_REPAIRS");
  const price = (re) => (L.find((r) => re.test(r.label)) || {}).price;
  assert(price(/^Kitchen$/) === 11780 && price(/^Full bathroom$/) === 7200 && price(/^Flooring$/) === 4.89 && price(/^Interior paint$/) === 4.86 && price(/^Furnace and A\/C$/) === 8500 && price(/^Contingency$/) === 10, "the price list of December 28, 2026");
  const split = L.filter((r) => r.mat + r.lab > 0);
  assert(split.length >= 25 && split.every((r) => Math.abs(r.price / ((r.mat + r.lab) * (r.direct ? 1 : 1.15)) - 1) < 0.01 && r.src) && split.filter((r) => r.direct).map((r) => r.label).join() === "Roof", "every priced line is material and labor with 15% for the general contractor (the roof is hired directly), and says where they come from: " + split.length);
  assert(L.filter((r) => !(r.mat + r.lab > 0) && r.per !== "pct").every((r) => !r.src), "an allowance has no split and names no source");
  const Q = t.win.repairPriced(
    [
      { label: "Flooring", price: 5, per: "sqft", lump: true, qty: 0.3 },
      { label: "Interior paint", price: 5, per: "sqft", lump: true, qty: 2 },
      { label: "Siding", price: 6, per: "wall", lump: true, qty: 0.5 },
    ],
    1600,
    1,
  );
  assert(Q.total === 2400 + 8000 + Math.round(6 * 1472 * 0.5), "a third of the floors is priced as a third, 2 is still the whole house, and siding goes by the outside walls: " + Q.total);
  assert(t.win.repairArea({ per: "wall" }, 1890, 2) === 2263, "two levels have twice the walls of their footprint");
  const S = t.win.repairSplit({ mat: 2136, lab: 4121 }, 7200);
  const RF = t.win.repairSplit({ mat: 3.28, lab: 3.28, direct: true }, 8672);
  assert(RF.mat + RF.lab === 8672 && RF.gc === 0 && /hired directly/.test(t.win.eval("splitSays")(RF)), "v167: the roof is a roofer's price, with no general contractor in it");
  assert(S.mat + S.lab + S.gc === 7200 && S.gc === 939 && t.win.repairSplit({ label: "Kitchen" }, 12000) === null, "a line splits to the dollar; a deal saved before has no split");

  console.log("3c. A deal drafted from the seller's photos: every number is in, and the lines say why");
  await t.dash(/^Properties/);
  const rc = row(/300 Model/);
  const rcText = rc.textContent.replace(/\s+/g, " ");
  assert(/\$140K \/ \$240K/.test(rcText) && /\$29K/.test(rcText) && /(A|B|C)[+-]?/.test(rcText) && !/Reject/.test(rcText), "Properties shows the grade, price, our ARV and the rehab, so the profit is there too: " + rcText.slice(0, 90));
  await click(rc.querySelector(".dt-go"));
  await wait();
  const rehabHead = [...doc.querySelectorAll(".grp-head")].find((h) => /Rehab estimate/.test(h.textContent));
  if (rehabHead && !doc.querySelector(".rp-per")) {
    await click(rehabHead);
    await wait();
  }
  const notes = [...doc.querySelectorAll(".rp-note")].map((n) => n.textContent);
  assert(notes.includes("Dated oak cabinets and laminate counters (photo 9)") && notes.includes("Worn carpet in the bedrooms"), "each line in use says what the photos showed");
  assert(!notes.includes("not used"), "a line not in use shows no note");
  const lk = doc.querySelector(".rp-likely");
  assert(lk && /Likely/.test(lk.textContent) && /Furnace and A\/C/.test(lk.parentNode.textContent), "the furnace and A/C line is marked as likely");
  const ph2 = doc.querySelector(".uw-found .uw-ph");
  assert(ph2 && /\$29,150 with a 10% contingency, a moderate rehab, from 30 photos of 64/.test(ph2.textContent), "the card says the total, the level and how many photos: " + (ph2 ? ph2.textContent.slice(0, 140) : ""));
  assert(/Finish: a standard flip/.test(ph2.textContent) && /Not in the photos: Roof from above; Electrical panel/.test(ph2.textContent) && /and 2 things that could add cost/.test(ph2.textContent), "the finish, what was not seen and the risks");
  await click(nav(/^Overview$/));
  await wait();
  const fc = doc.querySelector(".fnd").textContent;
  assert(/Our ARV\$240,000, from the recorded sales, entered in the analysis/.test(fc) && /Rehab from the photos\$29,150, a moderate rehab, entered in the analysis/.test(fc) && /Hold time5 months: about 2.5 for the rehab, 30 days on the market here and a month to close/.test(fc), "the deal email card: our ARV, the rehab from the photos and the hold time");
  assert(/estimated for you: check them in the Flip analysis/.test(fc), "it says the numbers were estimated, to be checked");
  assert(doc.querySelector(".nx-uw") && /Check the numbers/.test(doc.querySelector(".nx-uw").textContent), "nothing missing: Next up only asks to check the numbers");

  console.log("3d. v167: a rehab guessed by the size says so, and the rail says what $10,000 more does");
  await t.dash(/^Properties/);
  await click(row(/400 Guess/).querySelector(".dt-go"));
  await wait();
  assert(/\$77,000 is a guess by the size of the house/.test(doc.querySelector(".uw-found").textContent), "by the rehab: it's a guess, look at the photos");
  const ov = doc.querySelector(".rail-over");
  const say = doc.querySelector(".rail-letter").textContent;
  assert(ov && /If the rehab costs \$10,000 more: \$[\d,]+ profit, /.test(ov.textContent) && !/Reject/.test(say), "the rail: " + say + "; " + (ov && ov.textContent));
  await click(nav(/^Overview$/));
  await wait();
  const gc = doc.querySelector(".fnd").textContent;
  assert(/only a guess by the size of the house/.test(gc) && /Rehab, a guess by size\$77,000/.test(gc), "the deal email card says it too");

  console.log("4. Settings › Text size, on this device");
  const root = () => t.win.document.documentElement.style.getPropertyValue("--fs");
  assert(root() === "1.1", "Large unless another size was picked");
  await click([...doc.querySelectorAll("button")].find((b) => /^Settings$/.test(b.textContent.trim())));
  const opts = () => [...doc.querySelectorAll(".set-fs-opts button")];
  assert(opts().map((b) => b.textContent).join(",") === "Standard,Large,Larger" && opts()[1].getAttribute("aria-checked") === "true", "three sizes, Large picked");
  await click(opts()[2]);
  assert(root() === "1.2" && t.win.localStorage.getItem("db-text-size") === "1.2" && opts()[2].className === "on", "Larger: the text grows at once and the choice is kept on this device");
  assert(!t.errors || !t.errors.length, "no errors");
  console.log("ALL ANALYZE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
