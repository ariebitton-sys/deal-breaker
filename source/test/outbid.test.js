// v169: our offers were rejected and the seller took a higher one. (Arie, December 31, 2026: on 5805 N Oxford two offers
// were turned down, the seller got what he asked for, and there was no place in the app to say so.)
process.env.TZ = "Asia/Jerusalem";
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
const full = (address, o = {}) => ({
  address, sqft: 1200, yearBuilt: 1950, holdMonths: 5, arv: 220000, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 40000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAuto: true, investorRate: 0.09, taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0,
  utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "analyzing", stageHistory: [], ...o,
});
const offers = () => [{ id: "o1", date: day(-2), amount: 108000, status: "Sent", note: "" }, { id: "o2", date: day(-1), amount: 115000, status: "Sent", note: "" }];
const visit = { date: day(-3), time: "12:30", going: ["Dana Reed"], access: "", note: "" };
(async () => {
  const drive = makeDrive();
  const f1 = drive.add("11 Outbid St, Indianapolis, IN 46201.json", full("11 Outbid St, Indianapolis, IN 46201", { stage: "walk", mgmt: { visit, offers: offers(), found: { by: "Hal Stone", sent: day(-8), ask: 129999 } } }));
  const f2 = drive.add("21 Backup Ave, Indianapolis, IN 46201.json", full("21 Backup Ave, Indianapolis, IN 46201", { stage: "walk", mgmt: { visit, offers: offers() } }));
  const f3 = drive.add("31 Old Rd, Indianapolis, IN 46201.json", full("31 Old Rd, Indianapolis, IN 46201", { stage: "dead", mgmt: { offers: offers(), dead: { date: day(-20), reason: "Offer rejected / outbid", note: "", fromStage: "analyzing" } } }));
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, click, btn, dash, modal, setVal, settle, sleep } = t;
  const wait = async (ms = 120) => (await sleep(ms), await settle(8));
  const saved = (id) => JSON.parse(drive.files[id].content);
  const save = async () => (await t.saveKey(), await wait());
  const row = (x) => [...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(x));
  const panel = () => doc.querySelector(".stp");
  const nx = () => doc.querySelector('.nx [data-nx="offer"]').textContent;
  const tiles = () => [...doc.querySelectorAll(".ov-now .pf-tile")].map((x) => x.textContent);
  const sel = (cap, r) => [...r.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(cap)).querySelector("select,input");
  const open = async (d, x) => (await dash(d), await wait(), await click(row(x)), await wait());
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(150);

  console.log("1. The seller took a higher offer, and the deal is dead");
  await open(/^Properties/, "11 Outbid");
  assert(/Follow up on the last offer/.test(nx()) && btn(/^It was rejected$/, doc.querySelector(".nx")), "Next up: follow up, or say it was rejected");
  await click(doc.querySelectorAll(".ovs-st")[1]);
  await wait();
  await click(btn(/^Offer rejected$/, panel()));
  await wait();
  const price = () => sel("The price the seller took", modal());
  assert(/Our offers were rejected/.test(modal().textContent) && /129,?999/.test(price().value) && /The asking price, \$14,999 above our \$115,000/.test(modal().textContent), "the window has the asking price, and how far we were");
  assert(/\$108,000 and \$115,000 are marked rejected/.test(modal().textContent), "and says what it does to the offers");
  await click(btn(/^Save and mark dead$/, modal()));
  await wait();
  await save();
  let f = saved(f1);
  assert(f.stage === "dead" && f.mgmt.dead.reason === "Seller took a higher offer" && f.mgmt.dead.fromStage === "walk" && f.mgmt.lost.price === 129999 && f.mgmt.offers.every((o) => o.status === "Rejected"), "saved in one step: dead, the reason, the price and both offers");
  assert(f.mgmt.log.length === 1 && f.mgmt.log[0].text === "Marked dead — Seller took a higher offer, $129,999 (our $108,000 and $115,000 rejected)", "one line in the activity log");
  assert(f.purchase === 100000 && f.arv === 220000 && f.manualRepair === 40000, "the analysis isn't touched");
  assert(/^Went for\$129,999\$14,999 above our \$115,000/.test(tiles()[1]) && /Seller took a higher offer, \$129,999, \$14,999 above our \$115,000/.test(doc.querySelector(".ovs-dead").textContent), "the deal says it");
  await click(btn(/^Details$/, doc.querySelector(".ovs-foot")));
  await wait();
  assert(/Offers we made/.test(panel().textContent) && sel("The price the seller took", panel()), "its details: the price, and our offers");
  await setVal(sel("The price the seller took", panel()), "132000");
  await wait();
  await click(panel().querySelector(".dv-x"));
  await save();
  f = saved(f1);
  assert(f.mgmt.lost.price === 132000 && f.mgmt.log.some((l) => /The offer the seller took: .*\$132,000/.test(l.text + (l.changes || []).map((c) => c.text).join())), "the price can be corrected, and the log says so");
  await dash(/^Dead/);
  await wait();
  assert(/\$132,000, \$17,000 above our \$115,000/.test(row("11 Outbid").textContent) && /Lost to a higher offer1\$17,000 above our offer/.test(doc.querySelector(".pf-strip").textContent), "Dead deals: the gap in its row, and on top");
  assert(/Offer rejected \/ outbid/.test(row("31 Old Rd").textContent), "a deal from before keeps its reason");
  await click(row("31 Old Rd"));
  await wait();
  await click(btn(/^Details$/, doc.querySelector(".ovs-foot")));
  await wait();
  assert(sel("Reason", panel()).value === "Offer rejected / outbid", "in its details too");
  await click(panel().querySelector(".dv-x"));

  console.log("2. Rejected, and we stay on it");
  await open(/^Properties/, "21 Backup");
  await click(btn(/^It was rejected$/, doc.querySelector(".nx")));
  assert(price().value.replace(/\D/g, "") === "" || price().value === "0", "no asking price: nothing is made up");
  await setVal(sel("What happens to the deal", modal()), "on");
  await setVal(price(), "120000");
  await click(btn(/^Save$/, modal()));
  await wait();
  await save();
  f = saved(f2);
  assert(f.stage === "walk" && !f.mgmt.dead && f.mgmt.lost.price === 120000 && f.mgmt.offers.every((o) => o.status === "Rejected"), "still open, with what happened");
  assert(f.mgmt.log.length === 1 && /^The seller took a higher offer, \$120,000 \(our/.test(f.mgmt.log[0].text), "told once");
  assert(/Check if the sale to the other buyer went through/.test(nx()) && /\$120,000, \$5,000 above our \$115,000/.test(nx()) && !/Follow up|waiting for a decision/.test(doc.querySelector(".nx").textContent), "Next up: check on their sale, not follow up on a rejected offer");
  assert(/^Last offer\$115,000Rejected/.test(tiles()[0]), "the tile says it was rejected");
  await click(doc.querySelectorAll(".ovs-st")[1]);
  await wait();
  assert(/our last offer was rejected/.test(panel().querySelector(".wk-now").textContent) && ![...panel().querySelectorAll("button")].some((b) => /^Offer rejected$/.test(b.textContent)), "the panel too");
  await setVal(panel().querySelector(".offer-add input:not([type=date])"), "121000");
  await click(btn(/^\+ Offer$/, panel()));
  await wait();
  await click(panel().querySelector(".dv-x"));
  assert(/Follow up on the last offer/.test(nx()) && !/other buyer/.test(nx()), "a new offer: back to following up");
  await click(btn(/^It was rejected$/, doc.querySelector(".nx")));
  await setVal(sel("What happened", modal()), "Offer rejected");
  await setVal(sel("What happens to the deal", modal()), "on");
  assert(!/The price the seller took/.test(modal().textContent), "just a no: no price is asked for");
  await click(btn(/^Save$/, modal()));
  await wait();
  await save();
  f = saved(f2);
  assert(!f.mgmt.lost && /Make a new offer, or mark the deal dead/.test(nx()), "the other buyer isn't mentioned any more");
  assert(f.mgmt.offers[2].status === "Rejected" && /^The seller rejected our \$121,000/.test(f.mgmt.log[0].text), "kept");
  assert(!t.errors.length, "no errors " + t.errors.join(" | ").slice(0, 400));
  console.log("PASS outbid");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
