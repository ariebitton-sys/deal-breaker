// v110: the Lien waivers tab laid out for reading. Built on the case at 4623 Carrollton Ave (Dec 9): payment 1 of
// the house paid, its conditional waiver signed and its unconditional one sent; payment 2 due in a few days. The
// setup folds into a line (with what's missing), a Do now card lists what the next payment needs, each payment is
// one row with each waiver shown once (on the payment it covers), rows open for their details, and with two work
// packages one is shown at a time.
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
const pay = (id, pk, amount, o) => ({ id, pk, party: "yc", amount, note: "", planned: "", through: "", final: false, paidOn: "", subs: [], ...o });
const H = "ph",
  GA = "pg";
const deal = (address, liens, extra) => ({
  address, sqft: 1300, holdMonths: 5, arv: 375000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 128000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "rehab",
  mgmt: {
    closing: { date: day(-20), price: 145000 },
    rehab: {
      startDate: day(-2), targetEnd: "", endDate: "", milestones: [], groups: [],
      packages: [
        { id: H, name: "House renovation", kind: "work", status: "open", amount: 98000, who: { company: "Your Choice Remodels LLC" } },
        { id: GA, name: "Detached garage", kind: "work", status: "open", amount: 25000, who: { company: "Your Choice Remodels LLC" }, after: H },
      ],
      ...(extra && extra.rehab),
    },
    contacts: [],
    log: [],
    liens,
  },
});
const yc = { id: "yc", role: "contractor", company: "Your Choice Remodels LLC", name: "Mauricio Ferrer", email: "yc@example.com", phone: "", trade: "General Contractor" };
const signedAt = day(-3) + "T15:20:04.028Z",
  sentAt = day(0) + "T08:58:10.832Z";
const carrollton = {
  owner: "", threshold: 1000, signer: null, parties: [yc],
  payments: [
    pay("h1", H, 11000, { note: "Mobilization, protection, and selective demolition", planned: day(-2), through: day(5), paidOn: day(-2) }),
    pay("h2", H, 11000, { note: "Structural support, framing, subfloor work, and rough trades", planned: day(5), through: day(12) }),
    pay("h3", H, 11000, { note: "Windows, siding, exterior openings, and utility work", planned: day(19) }),
    pay("h4", H, 65000, { note: "Final house payment upon completion of closeout conditions", planned: day(60), final: true }),
    pay("g1", GA, 8500, { note: "Site preparation, slab and foundation", planned: day(70) }),
    pay("g2", GA, 16500, { note: "Framing, roofing and doors", planned: day(80), final: true }),
  ],
  waivers: [
    { id: "w1", key: "cp|yc|h1", kind: "cp", party: "yc", payment: "h1", about: "h1", amount: 11000, through: day(5), pk: H, status: "complete", via: "esign", sentAt: day(-3) + "T10:16:12Z", signedAt, signer: { name: "Mauricio Ferrer", title: "Owner" }, file: { driveFileId: "x1", name: "w1.pdf" } },
    { id: "w2", key: "up|yc|h1", kind: "up", party: "yc", payment: "h1", about: "h1", amount: 11000, through: day(5), pk: H, status: "sent", via: "esign", token: "tok2", sentAt },
  ],
};
// a deal whose next payment is weeks away and nothing is paid yet
const later = { owner: "Kappa Flips LLC", threshold: 1000, signer: { name: "Arie Bitton", email: "arie@kappainv.com" }, parties: [yc], payments: [pay("q1", H, 9000, { planned: day(30) }), pay("q2", H, 9000, { planned: day(44), final: true })], waivers: [] };

(async () => {
  const drive = makeDrive();
  const fid = drive.add("4623 Carrollton Ave, Indianapolis, IN 46205.json", deal("4623 Carrollton Ave, Indianapolis, IN 46205", carrollton));
  drive.add("88 Later St, Indianapolis, IN 46205.json", deal("88 Later St, Indianapolis, IN 46205", later));
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f", lienCfg: { url: N8N, key: "k" } } });
  const { doc: d, win, click, btn, settle, sleep, nav } = t;
  const calls = [];
  const orig = win.fetch;
  win.fetch = async (url, opts) => {
    if (String(url) !== N8N) return orig(url, opts);
    const b = JSON.parse(opts.body);
    calls.push(b);
    return { ok: true, status: 200, json: async () => (b.action === "status" ? { ok: true, items: [] } : { ok: true }) };
  };
  const saved = () => JSON.parse(drive.files[fid].content);
  const LW = () => d.querySelector(".lw");
  const row = (id) => LW().querySelector(`.lw-pay[data-pay="${id}"]`);
  const k1 = (id) => row(id).querySelector(".lw-ps-k.k1").textContent;
  const k2 = (id) => row(id).querySelector(".lw-ps-k.k2").textContent;
  const hidden = (el) => !!el.closest(".lw-hide");
  const open = async (address) => {
    await click(nav(/^Active projects/));
    await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(address)));
    await sleep(30);
    await settle(8);
    await click(nav(/^Lien waivers/));
    await settle(4);
  };
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);

  console.log("1. The setup: one line, with what's missing");
  await open("4623 Carrollton Ave");
  const sum = LW().querySelector(".lw-sum");
  assert(sum && /Contractor\s*Your Choice Remodels LLC/.test(sum.textContent) && /E-signature\s*on/.test(sum.textContent), "the setup in a line: the contractor, e-signature on");
  assert(/Owner of record missing: the waivers say “the Owner”/.test(sum.textContent) && /Sent by: not set/.test(sum.textContent), "what's missing is flagged: the owner LLC, who sends");
  assert(hidden(LW().querySelector(".lw-setup")) && hidden(LW().querySelector('[aria-label="Owner of record"]')), "the setup fields are folded away");
  await click(btn(/Edit setup/, sum));
  assert(!hidden(LW().querySelector(".lw-setup")) && !hidden(LW().querySelector(".lw-pr")) && /Hide setup/.test(sum.textContent), "Edit setup opens it: the fields and who can file a lien");
  await click(btn(/Hide setup/, sum));
  assert(hidden(LW().querySelector(".lw-setup")), "and Hide setup folds it again");

  console.log("2. Do now: what payment 2 needs");
  const cards = [...LW().querySelectorAll(".lw-now")];
  assert(cards.length === 1 && /Do now · House renovation/.test(cards[0].textContent) && /Before payment 2/.test(cards[0].textContent) && /in 5 days/.test(cards[0].textContent) && /\$11,000/.test(cards[0].textContent) && /0 of 2 signed/.test(cards[0].textContent), "one card: before payment 2 of the house, in 5 days, $11,000, 0 of 2 signed");
  const items = [...cards[0].querySelectorAll(".lw-now-w")];
  assert(items.length === 2 && items[0].dataset.key === "cp|yc|h2" && /Conditional · payment 2 · through/.test(items[0].textContent) && /Not requested/.test(items[0].textContent) && btn("Send", items[0]), "its conditional waiver on payment 2: not requested, Send");
  assert(items[1].dataset.key === "up|yc|h1" && /Unconditional · payment 1/.test(items[1].textContent) && /Waiting since/.test(items[1].textContent) && btn("Remind", items[1]), "the unconditional one on payment 1: waiting, Remind");
  assert(btn("Send the missing one", cards[0]) && btn("Mark paid…", cards[0]), "Send the missing one, and Mark paid…");
  await click(btn("Send", items[0]));
  await sleep(20);
  await settle(6);
  const req = calls.find((c) => c.action === "request");
  assert(req && req.kind === "cp" && req.amount === 11000 && /^Conditional lien waiver to sign: 4623 Carrollton Ave, \$11,000 \(payment 2\)$/.test(req.subject), "Send: the conditional waiver for payment 2 goes out");
  assert(/Waiting since/.test(LW().querySelector('.lw-now-w[data-key="cp|yc|h2"]').textContent) && /Waiting since/.test(k1("h2")), "waiting now, on the card and on payment 2's row");

  console.log("3. One row per payment, each waiver once");
  assert(LW().querySelectorAll(".lw-tab").length === 2 && LW().querySelector(".lw-tab.on").textContent === "House renovation1 of 4 paid", "two tabs; the house, with something to do, shown: 1 of 4 paid");
  assert(!hidden(row("h1")) && hidden(row("g1")), "the garage's payments are on its tab");
  assert(/^\d\d\/\d\d$/.test(row("h1").querySelector(".lw-ps-d").textContent) && /Paid/.test(row("h1").querySelector(".lw-pay-st").textContent) && /^Signed /.test(k1("h1")) && /^Waiting since/.test(k2("h1")), "payment 1: paid; its conditional waiver signed, its unconditional one waiting");
  assert(/^Waiting since/.test(k1("h2")) && k2("h2") === "After paying" && /2 of 2 missing/.test(row("h2").querySelector(".lw-pay-st").textContent) && row("h2").classList.contains("next"), "payment 2, the next: its conditional waiver waiting, the unconditional one after paying; 2 of 2 missing");
  assert(k1("h3") === "Not yet" && k2("h3") === "After paying" && !row("h3").querySelector(".lw-pay-st").textContent, "payment 3: not yet");
  assert(row("h4").querySelector(".lw-fin") && k2("h4") === "After the final payment", "the final payment, marked; its final waivers after it");
  assert(LW().querySelectorAll('.lw-w[data-key="up|yc|h1"]').length === 1 && row("h1").querySelector('.lw-w[data-key="up|yc|h1"]') && !row("h2").querySelector('.lw-w[data-key="up|yc|h1"]'), "the unconditional waiver on payment 1 shows once, under payment 1");
  assert(/Also needed before paying it: Your Choice Remodels LLC's unconditional waiver on payment 1, waiting since/.test(row("h2").textContent), "payment 2 says it needs it too");
  const bar = [...LW().querySelectorAll('.lw-grp[data-pk="ph"] .lw-prog-bar > span')];
  assert(bar.length === 4 && bar[0].className === "paid" && bar[1].className === "next" && /\$11,000 of \$98,000 paid · 1 of 4 payments/.test(LW().querySelector('.lw-grp[data-pk="ph"] .lw-prog').textContent), "the progress bar: 1 of 4 paid, the next one marked");

  console.log("4. A row opens for its details");
  const sumBtn = row("h3").querySelector(".lw-pay-sum");
  assert(!row("h3").classList.contains("open") && sumBtn.getAttribute("aria-expanded") === "false", "closed at first");
  await click(sumBtn);
  assert(row("h3").classList.contains("open") && sumBtn.getAttribute("aria-expanded") === "true" && row("h3").querySelector('[aria-label="Payment amount"]') && btn("Mark paid…", row("h3")), "opened: its amount, dates and Mark paid…");
  await click(sumBtn);
  assert(!row("h3").classList.contains("open"), "and closed again");

  console.log("5. The garage's tab");
  await click(btn(/^Detached garage/, LW().querySelector(".lw-tabs")));
  assert(hidden(row("h1")) && !hidden(row("g1")) && LW().querySelector(".lw-tab.on").textContent === "Detached garage0 of 2 paid", "the garage shown, the house folded away");
  assert(k1("g1") === "Not yet", "its first payment: not yet (it starts after the house)");
  await click(btn(/Payment$/, LW().querySelector('.lw-grp[data-pk="pg"] .lw-grp-h')));
  await sleep(1700);
  await settle(6);
  const P = saved().mgmt.liens.payments;
  const fresh = P[P.length - 1];
  assert(P.length === 7 && fresh.pk === "pg" && row(fresh.id).classList.contains("open") && !hidden(row(fresh.id)), "+ Payment on the garage: a new payment, open to fill in, on the garage's tab");

  console.log("6. Nothing due yet");
  await open("88 Later St");
  assert(!LW().querySelector(".lw-now") && /Nothing due now\. Next: payment 1 \(House renovation\) on \d\d\/\d\d\/\d{4}\./.test(LW().querySelector(".lw-now-calm").textContent), "no card: nothing due now, the next payment and its date");
  assert(!/missing/.test(LW().querySelector(".lw-sum").textContent) && !LW().querySelector(".lw-sum .lw-chip.warn"), "the setup line has nothing missing");
  assert(!LW().querySelector(".lw-tabs"), "one package with payments: no tabs");

  assert(t.errors.length === 0, "no errors " + t.errors.join(" | "));
  console.log("\nALL LIEN VIEW TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
