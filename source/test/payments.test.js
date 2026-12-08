// v107: who was paid: the project manager on the payments panel (chosen there or on the Project team), each expense's
// "Paid to", and on each contact's page everything the projects paid them (and what's left).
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
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const A = "40 Terms Rd, Indianapolis, IN 46205";
const deal = {
  address: A, sqft: 1200, holdMonths: 5, arv: 300000, purchase: 150000, repairs: [], useRepairBuilder: false, manualRepair: 60000, pm: { type: "flat", val: 6000 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), stage: "rehab",
  actuals: [{ id: 11, cat: "Acquisition", label: "Title: settlement fee", amount: 1200, date: day(-12), files: [] }],
  mgmt: { closing: { date: day(-12), price: 150000 }, rehab: { startDate: day(-10), targetEnd: day(80), endDate: "" } },
};
const SARAH = { id: "pm", role: "Project manager", roles: ["Project manager", "Listing agent"], name: "Sarah Levi", company: "Kappa", phone: "216-555-0177", email: "sarah@kappainv.com", docs: [] };
const MIKE = { id: "mk", role: "Buyer's agent", roles: ["Buyer's agent", "Project manager", "Contractor"], name: "Mike McCandless", company: "McCandless Realty", phone: "440-555-0101", email: "mike@mccandless.com", docs: [] };
const TITLE = { id: "t1", role: "Title company", name: "", company: "Chicago Title", phone: "317-555-0200", email: "", docs: [] };

(async () => {
  const drive = makeDrive();
  const fid = drive.add(A + ".json", deal);
  drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [SARAH, MIKE, TITLE] });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, click, btn, setVal, settle, sleep, nav } = t;
  const wait = async (n = 10) => {
    await sleep(40);
    await settle(n);
  };
  const saved = () => JSON.parse(drive.files[fid].content);
  const panel = () => doc.querySelector("#pm-payments");
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  await t.dash(/^Active projects/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => /40 Terms Rd/.test(r.textContent)));
  await wait();

  console.log("1. The project manager on the payments panel");
  await click(nav(/^Expenses/));
  await wait();
  const who = () => panel().querySelector(".pm-who");
  const sel = () => who().querySelector('[aria-label="The project manager"]');
  assert(sel() && [...sel().querySelectorAll("optgroup")].map((g) => g.label + ": " + [...g.children].map((o) => o.textContent).join(" + ")).join(" | ") === "Project managers: Mike McCandless · McCandless Realty + Sarah Levi · Kappa | Everyone else: Chicago Title", "no project manager yet: choose one, the team's project managers first");
  await setVal(sel(), "pm");
  await wait();
  assert(/Project manager:\s*Sarah Levi/.test(who().textContent) && who().querySelector("button.ct-name"), "Sarah, linked to her page");
  const sc = () => (saved().mgmt.contacts || []).find((c) => c.name === "Sarah Levi");
  await click(btn("Save deal"));
  await wait();
  assert(sc() && JSON.stringify(sc().roles || [sc().role]) === '["Project manager"]' && sc().dirId === "pm", "on the Project team as the project manager");
  assert(saved().mgmt.pm && saved().mgmt.pm.fee === 6000, "the fee kept with the deal ($6,000)");

  console.log("2. Paying her");
  const preset = (l) => [...panel().querySelectorAll(".pm-preset")].find((b) => b.textContent.startsWith(l));
  await click(preset("All at the sale"));
  await click(btn("Terms agreed", panel()));
  await setVal(panel().querySelector(".pm-inst select"), "date");
  await setVal(panel().querySelector('.pm-inst input[type="date"]'), day(-2));
  await click(btn(/Log payment/, panel()));
  await setVal(panel().querySelector('[aria-label="Amount paid"]'), 2500);
  await click(btn(/^Log$/, panel()));
  await wait();
  const fee = () => saved().actuals.find((a) => a.tag === "pm_fee");
  await click(btn("Save deal"));
  await wait();
  assert(fee() && /^Project manager \(Sarah Levi\): installment 1 of 1/.test(fee().label) && fee().payee && fee().payee.dirId === "pm" && fee().payee.email === "sarah@kappainv.com", "the ledger entry: paid to Sarah, by name");

  console.log("3. Paid to, on any expense");
  const entry = (re) => [...doc.querySelectorAll(".xd-ledger .lg-entry")].find((e) => re.test(e.querySelector(".lg-title").textContent));
  await click(entry(/^Title: settlement fee/).querySelector(".ledger-row"));
  const xw = () => doc.querySelector(".xw");
  const pt = () => xw().querySelector('[aria-label="Paid to"]');
  assert([...pt().querySelectorAll("optgroup")].map((g) => g.label + ": " + [...g.children].map((o) => o.textContent).join(" + ")).join(" | ") === "On this project: Sarah Levi · Kappa (Project manager) | Team contacts: Chicago Title + Mike McCandless · McCandless Realty", "the people on the project, then the team's contacts");
  await setVal(pt(), "x:t1");
  await wait();
  assert(pt().value === "x:t1", "Chicago Title");
  await click(btn("Save deal"));
  await wait();
  const tf = saved().actuals.find((a) => a.id === 11);
  assert(tf.payee && tf.payee.company === "Chicago Title" && tf.payee.dirId === "t1", "kept on the entry");
  await click(xw().querySelector('[aria-label="Close"]') || btn(/Close/, xw()));
  await wait();

  console.log("4. On their pages");
  await click(who().querySelector("button.ct-name"));
  await wait(12);
  const tile = (k) => [...doc.querySelectorAll(".cp .kpi-tile")].find((x) => x.querySelector(".kpi-k").textContent === k);
  const sec = () => doc.querySelector('.cp [data-sec="ledgerpay"]');
  assert(tile("Paid").querySelector(".kpi-v").textContent === "$2,500" && /\$3,500 more to pay/.test(tile("Paid").textContent), "Sarah: $2,500 paid, $3,500 of the fee to go");
  assert(/Project manager fees/.test(sec().textContent) && /\$6,000/.test(sec().textContent) && /\$2,500 paid, \$3,500 to go/.test(sec().textContent) && /installment 1 of 1/.test(sec().textContent), "the fee on the project and each payment");
  await t.dash(/^Contacts/);
  await wait();
  await click([...doc.querySelectorAll(".ct-list .ct-row")].find((r) => /Chicago Title/.test(r.textContent)).querySelector("button.ct-name"));
  await wait(12);
  assert(tile("Paid").querySelector(".kpi-v").textContent === "$1,200" && /Title: settlement fee/.test(sec().textContent) && /Acquisition/.test(sec().textContent), "Chicago Title: the settlement fee, $1,200");

  console.log("5. Changing the project manager");
  await t.dash(/^Active projects/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => /40 Terms Rd/.test(r.textContent)));
  await wait();
  await click(nav(/^Expenses/));
  await wait();
  await click(btn(/^Change$/, who()));
  await setVal(sel(), "mk");
  await wait();
  await click(btn("Save deal"));
  await wait();
  const cs = saved().mgmt.contacts;
  assert(/Project manager:\s*Mike McCandless/.test(who().textContent) && !cs.some((c) => c.name === "Sarah Levi") && cs.find((c) => c.name === "Mike McCandless").roles.includes("Project manager"), "Mike now; Sarah off the deal (it was her only role here)");
  assert(saved().mgmt.log.some((e) => /Project manager: Mike McCandless \(was Sarah Levi\)/.test(e.text)), "in the activity log");
  assert(fee().payee.dirId === "pm", "her payment stays hers");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL PAYMENTS TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
