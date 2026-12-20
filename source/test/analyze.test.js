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
  drive.add(A + ".json", { address: A, sqft: 1300, yearBuilt: 1960, holdMonths: 0, arv: 230000, purchase: 120000, repairs: [], useRepairBuilder: false, manualRepair: 0, stage: "analyzing" });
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

  console.log("2. Overview: Next up says what the analysis needs");
  await click(nav(/^Overview$/));
  await wait();
  const step = () => doc.querySelector(".nx-uw");
  assert(step() && /Fill in the rehab and hold time/.test(step().textContent), "ARV and price are in: the rehab and hold time are missing");
  assert(step().querySelector(".nx-uw-btn.go"), "the button stands out while something is missing");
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
  assert(!t.errors || !t.errors.length, "no errors");
  console.log("ALL ANALYZE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
