// v115: paid straight to a supplier for the contractor. The case at 4623 Carrollton Ave (Dec 10): the contractor
// ordered the windows (its order YC261208), Kappa pays the window supplier $2,919.17 directly, and payment 2 ($11,000)
// pays the contractor that much less. The payment says so, the contractor's waivers on it list the direct payment,
// the supplier gives its own unconditional waiver before payment 2, and the ledger has the expense once.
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
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const N8N = "https://kappa.app.n8n.cloud/webhook/kappa-lien-waivers";
const H = "ph";
const pay = (id, amount, o) => ({ id, pk: H, party: "yc", amount, note: "", planned: "", through: "", final: false, paidOn: "", subs: [], ...o });
const yc = { id: "yc", role: "contractor", company: "Blue Door Remodels LLC", name: "Marco Fuentes", email: "yc@example.com", phone: "", trade: "General Contractor" };
const signed = (o) => ({ status: "complete", via: "esign", sentAt: day(-2) + "T10:00:00Z", signedAt: day(-1) + "T22:00:00Z", signer: { name: "Marco Fuentes", title: "Owner" }, file: { driveFileId: "x" + o.id, name: o.id + ".pdf" }, pk: H, ...o });
const ADDR = "4623 Carrollton Ave, Indianapolis, IN 46205";
const deal = {
  address: ADDR, sqft: 1300, holdMonths: 5, arv: 375000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 128000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), stage: "rehab",
  actuals: [
    { id: 101, cat: "Rehab / Construction", label: "Blue Door Remodels LLC: House renovation payment 1", amount: 11000, date: day(-3), files: [], lwPay: "h1" },
    { id: 102, cat: "Rehab / Construction", label: "Lumber Liquidators: flooring", amount: 12000, date: day(-1), files: [], payee: { company: "Lumber Liquidators", name: "", email: "orders@ll.example", phone: "" } },
  ],
  mgmt: {
    closing: { date: day(-22), price: 145000 },
    rehab: { startDate: day(-3), targetEnd: "", endDate: "", milestones: [], groups: [], packages: [{ id: H, name: "House renovation", kind: "work", status: "signed", amount: 98000, who: { company: "Blue Door Remodels LLC" } }] },
    contacts: [{ id: "c1", name: "Marco Fuentes", company: "Blue Door Remodels LLC", email: "yc@example.com", role: "Contractor", roles: ["Contractor"] }],
    log: [],
    liens: {
      owner: "Creative Finance 4 All, LLC", threshold: 1000, signer: null, parties: [yc],
      payments: [
        pay("h1", 11000, { note: "Mobilization and demolition", planned: day(-3), through: day(4), paidOn: day(-3) }),
        pay("h2", 11000, { note: "Structural support and framing", planned: day(4), through: day(11) }),
        pay("h3", 11000, { note: "Windows, siding, exterior openings", planned: day(18) }),
        pay("h4", 65000, { note: "Final house payment", planned: day(60), final: true }),
      ],
      waivers: [
        signed({ id: "w1", key: "cp|yc|h1", kind: "cp", party: "yc", payment: "h1", about: "h1", amount: 11000, through: day(4) }),
        signed({ id: "w2", key: "up|yc|h1", kind: "up", party: "yc", payment: "h1", about: "h1", amount: 11000, through: day(4) }),
        signed({ id: "w3", key: "cp|yc|h2", kind: "cp", party: "yc", payment: "h2", about: "h2", amount: 11000, through: day(11) }),
      ],
    },
  },
};

(async () => {
  const drive = makeDrive();
  const fid = drive.add(ADDR + ".json", deal);
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f", lienCfg: { url: N8N, key: "k" } } });
  const { doc, win, click, btn, settle, sleep, nav, setVal } = t;
  const calls = [];
  const orig = win.fetch;
  win.fetch = async (url, opts) => {
    if (String(url) !== N8N) return orig(url, opts);
    const b = JSON.parse(opts.body);
    calls.push(b);
    return { ok: true, status: 200, json: async () => (b.action === "status" ? { ok: true, items: [] } : { ok: true }) };
  };
  const saved = () => JSON.parse(drive.files[fid].content);
  const flush = async () => {
    await sleep(1700);
    await settle(8);
  };
  const LW = () => doc.querySelector(".lw");
  const row = (id) => LW().querySelector(`.lw-pay[data-pay="${id}"]`);
  const open = async (re) => {
    await click(nav(re));
    await settle(6);
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);
  await click(nav(/^Active projects/));
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Carrollton")));
  await sleep(30);
  await settle(8);

  console.log("1. Paid directly to the window supplier, from payment 2");
  await open(/^Lien waivers/);
  await click(row("h2").querySelector(".lw-pay-sum"));
  await click(btn(/Paid directly to a supplier for the contractor/, row("h2")));
  const f = row("h2").querySelector(".lw-dl-add");
  assert(f && f.querySelector('[aria-label="Paid directly to"]').value === "", "a small form: a new supplier by default");
  await setVal(f.querySelector('[aria-label="Supplier name"]'), "Clear View Windows");
  await setVal(f.querySelector('[aria-label="Supplier email"]'), "orders@clearview.example.com");
  await setVal(f.querySelector('[aria-label="Amount paid directly"]'), "2919.17");
  await setVal(f.querySelector('[aria-label="What it paid for"]'), "Windows, order 16004");
  await click(btn(/^Add$/, f));
  await flush();
  const S = saved();
  const ex = S.actuals.find((a) => a.onBehalf);
  const sup = S.mgmt.liens.parties.find((x) => x.company === "Clear View Windows");
  assert(sup && sup.role === "supplier" && sup.email === "orders@clearview.example.com", "the supplier joins who can file a lien");
  assert(ex && ex.amount === 2919.17 && ex.cat === "Rehab / Construction" && ex.onBehalf.pay === "h2" && ex.onBehalf.party === sup.id && ex.onBehalf.for === "Windows, order 16004" && ex.payee.company === "Clear View Windows" && /Clear View Windows: Windows, order 16004 \(paid directly for Blue Door Remodels LLC\)/.test(ex.label), "one expense in the ledger, paid to the supplier, credited to payment 2");
  assert(/Paid \$2,919\.17 directly to Clear View Windows \(Windows, order 16004\) for Blue Door Remodels LLC, credited to payment 2/.test(JSON.stringify(S.mgmt.log)), "logged");

  console.log("2. Payment 2 pays the contractor that much less");
  const amt = row("h2").querySelector(".lw-ps-a");
  assert(/^\$8,080\.83/.test(amt.textContent) && /of \$11,000/.test(amt.textContent) && /\$11,000 less \$2,919\.17 paid directly to Clear View Windows/.test(amt.getAttribute("title")), "its row: $8,080.83 of $11,000");
  assert(/Clear View Windows/.test(row("h2").querySelector(".lw-dl").textContent) && /−\$2,919\.17/.test(row("h2").querySelector(".lw-dl").textContent) && /The contractor gets \$8,080\.83 of the \$11,000/.test(row("h2").textContent), "its details: the direct payment, and what the contractor gets");
  const cp2 = LW().querySelector('.lw-w[data-key="cp|yc|h2"]');
  assert(cp2 && /Signed for \$11,000: the amount changed/.test(cp2.textContent) && /\$8,080\.83/.test(cp2.querySelector(".lw-w-amt").textContent) && btn("Send again", cp2), "the contractor's signed conditional waiver was for $11,000: changed, Send again");
  const supKey = `up|${sup.id}|d:${ex.id}`;
  const sw = row("h2").querySelector(`.lw-w[data-key="${supKey}"]`);
  assert(sw && /Unconditional/.test(sw.textContent) && /Clear View Windows/.test(sw.textContent) && /paid directly .* · Windows, order 16004/.test(sw.textContent) && /\$2,919/.test(sw.textContent) && btn("Send", sw), "the supplier's unconditional waiver, for what it was paid, under payment 2");
  assert(row("h2").querySelector(".lw-ps-k.k2").textContent === "Not requested", "the payment's row shows it");
  const now = LW().querySelector(".lw-now");
  assert(/Before payment 2/.test(now.textContent) && /\$8,080\.83 to the contractor \(\+ \$2,919\.17 paid directly\)/.test(now.textContent) && /1 of 3 signed/.test(now.textContent) && now.querySelector(`.lw-now-w[data-key="${supKey}"]`) && /Unconditional · paid directly \(Windows, order 16004\)/.test(now.querySelector(`.lw-now-w[data-key="${supKey}"]`).textContent), "Do now: payment 2 needs the new conditional and the supplier's waiver (1 of 3 signed)");
  assert(/\$13,919 of \$98,000 paid \(\$2,919 of it directly to suppliers\)/.test(LW().querySelector(".lw-prog").textContent), "the progress counts what was paid directly");

  console.log("3. The documents");
  await click(btn("Send again", cp2));
  await sleep(30);
  await settle(6);
  const rc = calls.filter((c) => c.action === "request").pop();
  const fields = Object.fromEntries(rc.doc.fields);
  assert(rc.kind === "cp" && rc.amount === 8080.83 && fields.Payment === "$8,080.83" && fields["Also paid for the Claimant"] === "$2,919.17 to Clear View Windows (Windows, order 16004)", "the contractor's new conditional waiver: $8,080.83, and the direct payment listed");
  assert(rc.doc.paras.some((x) => /Creative Finance 4 All, LLC's payment of \$2,919\.17 to Clear View Windows \(Windows, order 16004\), made directly on the Claimant's account, counts as paid to the Claimant toward this progress payment of \$11,000 in total\./.test(x)), "it says the direct payment counts toward the $11,000");
  await click(btn("Send", LW().querySelector(`.lw-w[data-key="${supKey}"]`)));
  await sleep(30);
  await settle(6);
  const rs = calls.filter((c) => c.action === "request").pop();
  const sf = Object.fromEntries(rs.doc.fields);
  assert(rs.to === "orders@clearview.example.com" && rs.kind === "up" && rs.amount === 2919.17 && sf["Paid by"] === "Creative Finance 4 All, LLC" && sf["Paid for"] === "Blue Door Remodels LLC, Windows, order 16004", "the supplier's: paid by the owner, for the contractor's windows");
  assert(/^The Claimant has received a payment from Creative Finance 4 All, LLC in the sum of \$2,919\.17, made on the account of Blue Door Remodels LLC for Windows, order 16004, and hereby waives/.test(rs.doc.paras[0]), "in plain words");

  console.log("4. Marking payment 2 paid: the contractor's part");
  await click(btn("Mark paid…", row("h2")));
  const dlg = doc.body;
  assert(/\$11,000 less \$2,919\.17 paid directly to Clear View Windows: the contractor gets \$8,080\.83/.test(dlg.textContent) && /Add it to Expenses \(Rehab \/ Construction\): \$8,080\.83/.test(dlg.textContent), "the window: the contractor gets $8,080.83, and that goes to Expenses");
  const anyway = [...dlg.querySelectorAll(".lw-check")].find((l) => /Pay without them/.test(l.textContent));
  if (anyway) await click(anyway.querySelector("input"));
  await click(btn(/^Mark paid$/, dlg));
  await flush();
  const S2 = saved();
  const led = S2.actuals.find((a) => a.lwPay === "h2");
  assert(led && led.amount === 8080.83, "Expenses: $8,080.83 to the contractor (the supplier's $2,919.17 is its own line)");
  assert(S2.actuals.filter((a) => /Clear View Windows/.test(a.label)).length === 1 && Math.round(S2.actuals.filter((a) => a.lwPay || a.onBehalf).reduce((t, a) => t + a.amount, 0) * 100) / 100 === 22000, "nothing counted twice: payments 1 and 2 come to $22,000 with the supplier's");
  assert(/Contractor payment 2 paid .*: \$8,080\.83 \(\$11,000 less \$2,919\.17 paid directly to suppliers\)/.test(JSON.stringify(S2.mgmt.log)), "logged");

  console.log("5. From the ledger: credit an expense to a payment");
  await open(/^Expenses/);
  const ent = [...doc.querySelectorAll(".lg-entry")].find((e) => /Lumber Liquidators/.test(e.textContent));
  await click(ent.querySelector(".ledger-row"));
  let xw = doc.querySelector(".xw");
  const sel = xw.querySelector('[aria-label="Paid for the contractor"]');
  const opts = [...sel.options].map((o) => o.textContent);
  assert(opts[0] === "No: our own expense" && opts.some((o) => /Credit it to Blue Door Remodels LLC · payment 3 \(\d\d\/\d\d\): \$11,000/.test(o)) && !opts.some((o) => /payment [12]\b/.test(o)), "the choice: the payments not made yet");
  sel.value = "h3";
  sel.dispatchEvent(new win.Event("change", { bubbles: true }));
  await settle(6);
  xw = doc.querySelector(".xw");
  assert(/that payment pays the contractor \$12,000 less/.test(xw.querySelector(".xw-ob").textContent) && /The supplier's own lien waiver is asked for on the Lien waivers tab/.test(xw.querySelector(".xw-ob").textContent), "the window says what it does");
  await click(xw.querySelector('[aria-label="Close"]'));
  await flush();
  const S3 = saved();
  const ll = S3.mgmt.liens.parties.find((x) => x.company === "Lumber Liquidators");
  const e2 = S3.actuals.find((a) => a.id === 102);
  assert(ll && ll.email === "orders@ll.example" && e2.onBehalf.pay === "h3" && e2.onBehalf.party === ll.id, "its Paid to joins who can file a lien; the expense is credited to payment 3");

  console.log("6. More than the payment: the rest comes off the next one");
  await open(/^Lien waivers/);
  assert(/^\$0/.test(row("h3").querySelector(".lw-ps-a").textContent) && /^\$64,000/.test(row("h4").querySelector(".lw-ps-a").textContent) && /of \$65,000/.test(row("h4").querySelector(".lw-ps-a").textContent), "payment 3 pays the contractor nothing; the $1,000 left comes off payment 4");
  await click(row("h4").querySelector(".lw-pay-sum"));
  assert(/Lumber Liquidators/.test(row("h4").querySelector(".lw-dl").textContent) && /−\$1,000 of \$12,000/.test(row("h4").querySelector(".lw-dl").textContent), "payment 4 shows the part carried over");
  assert(!row("h4").querySelector(`.lw-w[data-key^="up|${ll.id}"]`) && row("h3").querySelector(`.lw-w[data-key^="up|${ll.id}"]`), "the supplier's waiver stays with the payment it was credited to");
  assert(!LW().querySelector('.lw-w[data-key="cp|yc|h3"]') && LW().querySelector('.lw-w[data-key="cf|yc|h4"]'), "payment 3 is all paid directly: nothing for the contractor to waive on it");

  console.log("7. Tasks");
  await open(/^Tasks/);
  // (the reminder opens 3 days before payment 3; payment 3 is 18 days out: not yet)
  assert(t.errors.length === 0, "no errors " + t.errors.join(" | "));
  console.log("\nALL DIRECT PAYMENT TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
