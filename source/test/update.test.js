// v114: a new version deployed while the app is open (a phone keeps it open for days). The app reads version.json
// next to it when it comes back to the screen (at most every 5 minutes) and every 15 minutes; a newer one shows a
// bar: "A new version of Deal Breaker is ready", Refresh (saves unsaved changes to Drive first) or Later.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  drive.add("100 Alpha St, Cleveland, OH 44102.json", { address: "100 Alpha St, Cleveland, OH 44102", arv: 200000, purchase: 90000, repairs: [], useRepairBuilder: false, manualRepair: 30000, holdMonths: 4, stage: "analyzing" });
  let served = "v1"; // older than this build: nothing to offer
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" }, version: () => served });
  const { doc, win, click, btn, settle, sleep } = t;
  const bar = () => doc.querySelector(".upd-bar");
  const appV = (doc.querySelector(".app-foot, footer") || doc.body).textContent.match(/Deal Breaker (v\d+)/);
  assert(appV, "the app shows its version: " + (appV && appV[1]));
  await sleep(40);
  await settle(6);
  assert(!bar(), "the site has an older (or the same) version: no bar");

  console.log("1. A newer version comes out while the app stays open");
  served = "v999";
  // back to the screen within 5 minutes of the last look: not read again
  doc.dispatchEvent(new win.Event("visibilitychange"));
  await sleep(30);
  await settle(4);
  assert(!bar(), "back within 5 minutes: not read again yet");
  // five minutes later (the clock moved on)
  const realNow = win.Date.now;
  const later = realNow() + 6 * 60000;
  win.Date.now = () => later;
  doc.dispatchEvent(new win.Event("visibilitychange"));
  await sleep(30);
  await settle(6);
  assert(bar() && /A new version of Deal Breaker is ready\s*\(v999\)/.test(bar().textContent) && btn("Refresh", bar()), "back to the screen later: the bar, with Refresh");
  await click(bar().querySelector(".upd-x"));
  assert(!bar(), "Later closes it");

  console.log("2. Refresh saves first");
  win.Date.now = () => later + 6 * 60000;
  win.dispatchEvent(new win.Event("focus"));
  await sleep(30);
  await settle(6);
  assert(bar(), "it comes back on the next look");
  // an unsaved change in the open deal
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await sleep(60);
  await settle(12);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("100 Alpha")));
  await sleep(30);
  await settle(10);
  await click(t.nav(/^Flip analysis$/));
  await settle(6);
  const lab = [...doc.querySelectorAll("label")].find((l) => l.querySelector("span") && /^After repair value/.test(l.querySelector("span").textContent.trim()));
  await t.setVal(lab.querySelector("input"), "210000");
  await settle(2);
  const before = JSON.parse(Object.values(drive.files).find((f) => /100 Alpha/.test(f.name)).content).arv;
  let reloaded = false;
  const origErr = win.console.error;
  try {
    await click(btn("Refresh", bar()));
  } catch (e) {}
  await sleep(60);
  await settle(10);
  const after = JSON.parse(Object.values(drive.files).find((f) => /100 Alpha/.test(f.name)).content).arv;
  const tried = JSON.parse(win.sessionStorage.getItem("kappa_reload_for") || "null");
  reloaded = !!tried;
  assert(before === 200000 && after === 210000, "the unsaved change went to Drive first");
  assert(reloaded && tried.v === "v999", "then the page reloads (noted, so a stale copy from the site's cache won't ask again at once)");

  console.log("3. Refreshed, but the site's cache still served the old copy");
  // (jsdom doesn't reload: the same page stands in for the reloaded one)
  await click(bar().querySelector(".upd-x"));
  win.Date.now = () => later + 12 * 60000;
  doc.dispatchEvent(new win.Event("visibilitychange"));
  await sleep(30);
  await settle(6);
  assert(!bar(), "within 10 minutes of refreshing for v999: not asked again");
  win.Date.now = () => later + 18 * 60000;
  doc.dispatchEvent(new win.Event("visibilitychange"));
  await sleep(30);
  await settle(6);
  assert(bar() && /v999/.test(bar().textContent), "after that, asked again");
  const errs = t.errors.filter((e) => !/Not implemented: navigation/.test(e));
  assert(errs.length === 0, "no errors " + errs.join(" | "));
  console.log("\nALL UPDATE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
