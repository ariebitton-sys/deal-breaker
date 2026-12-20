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
  drive.add(B + ".json", { address: B, sqft: 1400, yearBuilt: 1975, holdMonths: 5, arv: 240000, purchase: 110000, repairs: [], useRepairBuilder: false, manualRepair: 40000, stage: "analyzing" });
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
  assert(price(/^Furnace and A\/C$/) === 8500 && price(/^New hot water tank$/) === 1500 && price(/^Full bathroom/) === 5000 && price(/^Flooring$/) === 5 && price(/^Interior paint$/) === 2.75 && price(/^Roof$/) === 6 && price(/^Contingency$/) === 10 && !L.some((r) => /^Miscellaneous/.test(r.label)), "the price list as checked in December 2026");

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
