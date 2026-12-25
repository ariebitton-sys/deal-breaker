// v145: the deal list's summary when another app changed the deal file. The app keeps each deal's summary in the file's
// appProperties, which are private to the app that wrote them, so when n8n redraws a deal's rehab the file changes and the
// summary there doesn't. A summary older than the file is read again from the file; one the app wrote at its own save is used.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
// the summary as the app writes it into appProperties (summaryToProps)
const props = (sum) => {
  const json = JSON.stringify(sum);
  const n = Math.ceil(json.length / 118);
  const p = { sv: "2", sn: String(n) };
  for (let i = 0; i < n; i++) p["s" + i] = json.slice(i * 118, (i + 1) * 118);
  return p;
};
const deal = (address, extra) => ({ address, sqft: 1500, yearBuilt: 1961, arv: 250000, purchase: 135000, stage: "analyzing", stageHistory: [], actuals: [], ...extra });

(async () => {
  const drive = makeDrive();
  // 1. Saved by the app on 12/17 with no rehab; n8n drew the rehab on 12/21 (a summary from before v145: only the day)
  drive.add("7702 Example St, Indianapolis, IN 46227.json",
    deal("7702 Example St, Indianapolis, IN 46227", { holdMonths: 7, useRepairBuilder: true, manualRepair: 0,
      repairs: [{ group: "Interior", label: "Kitchen", price: 12000, lump: true, qty: 1 }, { group: "Other", label: "Contingency", price: 10, per: "pct", lump: true, qty: 1 }],
      mgmt: { source: "Wholesaler", log: [{ id: "l1", ts: "2026-12-21T11:51:30.000Z", by: "automation", text: "Rehab drafted again from the seller's photos.", auto: true }] } }),
    { modifiedTime: "2026-12-21T11:52:00.000Z", appProperties: props({ v: 2, st: "analyzing", arv: 250000, pp: 135000, rp: 0, hm: 0, dk: "-", fr: 1, lu: "2026-12-17" }) });
  // 2. Saved by the app on 12/20 at 15:04 with the old rehab; n8n changed it on 12/21 (a v145 summary, with the time)
  drive.add("6358 Example Dr, Indianapolis, IN 45177.json",
    deal("6358 Example Dr, Indianapolis, IN 45177", { holdMonths: 6, useRepairBuilder: false, manualRepair: 52551, mgmt: { source: "Wholesaler" } }),
    { modifiedTime: "2026-12-21T11:52:10.000Z", appProperties: props({ v: 2, st: "analyzing", arv: 250000, pp: 135000, rp: 55851, hm: 6, dk: "-", fr: 1, lu: "2026-12-20", lt: "2026-12-20T15:04:00.000Z" }) });
  // 3. The app's own save: Drive's time is seconds after the summary's, so the summary is used and the file isn't read
  drive.add("1425 Example Ave, Indianapolis, IN 46203.json",
    deal("1425 Example Ave, Indianapolis, IN 46203", { holdMonths: 5, useRepairBuilder: false, manualRepair: 99000, mgmt: { source: "Wholesaler" } }),
    { modifiedTime: "2026-12-21T08:21:04.000Z", appProperties: props({ v: 2, st: "analyzing", arv: 250000, pp: 135000, rp: 75000, hm: 5, dk: "-", fr: 1, fs: 3, lu: "2026-12-21", lt: "2026-12-21T08:21:00.000Z" }) });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, click, btn, settle, sleep } = t;
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await sleep(60);
  await settle(12);
  await t.dash(/^Properties/);
  const row = (re) => [...doc.querySelectorAll("tr.dt-row")].find((r) => re.test(r.textContent));
  const until = async (f) => {
    for (let i = 0; i < 120 && !f(); i++) await sleep(50);
    return f();
  };

  console.log("1. A file changed after its summary");
  await until(() => row(/7702 Example/) && /\$13K/.test(row(/7702 Example/).textContent));
  assert(/\$13K/.test(row(/7702 Example/).textContent), "a summary from before v145, from an earlier day: the rehab is read from the file ($13,200)");
  await until(() => row(/6358 Example/) && /\$53K/.test(row(/6358 Example/).textContent));
  assert(/\$53K/.test(row(/6358 Example/).textContent) && !/\$56K/.test(row(/6358 Example/).textContent), "a summary with its time, the file changed the next day: the new rehab, not the old");

  console.log("2. The app's own save");
  const reads = () => drive.calls.filter((c) => /1425 Example|f3/.test(String(c.url || c)) && /alt=media/.test(String(c.url || c))).length;
  assert(/\$75K/.test(row(/1425 Example/).textContent) && reads() === 0, "the summary it wrote is used and the file is not read");
  console.log("summary.test.js: all passed");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
