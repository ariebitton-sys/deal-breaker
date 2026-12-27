// v153: the expenses. The same expense isn't logged twice without a word; an invoice for another house and one that
// isn't paid yet say so; a new line follows the filter and needs an amount; "Cash out" is what was really paid; the EMD
// counts once; a statement or a scope read again keeps the receipts, the expenses and the payments; a reading can be
// cancelled, and an error says what to do.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const J = (x) => JSON.parse(JSON.stringify(x));
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const Cx = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createContext: () => ({}), createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(Cx);
vm.runInContext(code + ";this.__g={dupEntry,ledgerCarry,docError,budgetCats,payloadFromLocal,inputsFromState,calcDeal,mergeMgmt,positionToday,fcMain,todayISO};", Cx);
const G = Cx.__g;
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};

(async () => {
  console.log("1. The rules");
  {
    const L = [
      { id: 1, cat: "Rehab / Construction", label: "DK Renovations: roof", vendor: "DK Renovations LLC", inv: "INV-01042", amount: 9250, date: "2026-12-10", files: [{ driveFileId: "d1", name: "roof.pdf", size: "5000" }] },
      { id: 2, cat: "Holding", label: "Lawn care", amount: 85, date: "2026-12-12" },
      { id: 3, cat: "Rehab / Construction", label: "Home Depot: drywall", amount: 154.27, date: "2026-12-20" },
      { id: 4, cat: "Financing", label: "Investor return", amount: 500, date: "2026-12-20", tag: "investor_return" },
    ];
    const D = (e, f) => G.dupEntry(L, e, f);
    assert(D({ vendor: "DK Renovations", inv: "1042", amount: 9250, date: "2026-12-22" }).a.id === 1, "the same invoice number from the same vendor, however it's written (INV-01042, 1042)");
    assert(D({ inv: "1042", amount: 9250, date: "" }).a.id === 1 && !D({ vendor: "Smith Roofing", inv: "1042", amount: 700, date: "2026-12-10" }), "the number alone isn't enough: the vendor or the amount must be the same too");
    assert(!D({ vendor: "DK Renovations", inv: "1043", amount: 9250, date: "2026-12-10" }), "another invoice number: another invoice, though the amount is the same");
    assert(/^The same amount from the same vendor, 5 days apart$/.test(D({ vendor: "Lawn care", amount: 85, date: "2026-12-17" }).why) && !D({ vendor: "Lawn care", amount: 85, date: "2026-12-26" }), "the same amount from the same vendor within 10 days; two weeks later it's the next bill");
    assert(/^The same amount, 1 day apart$/.test(D({ label: "screws", amount: 154.27, date: "2026-12-21" }).why) && !D({ label: "screws", amount: 154.27, date: "2026-12-24" }) && !D({ label: "screws", amount: 154.28, date: "2026-12-20" }), "the same amount to the cent within 3 days");
    assert(D({ amount: 1, date: "2026-01-01" }, { name: "roof.pdf", size: 5000 }).why === "The same file is attached to it" && !D({ amount: 1, date: "2026-01-01" }, { name: "roof.pdf", size: 5001 }), "the same file, dropped again");
    assert(!D({ amount: 500, date: "2026-12-20" }) && !D({ amount: 0, label: "x", date: "2026-12-20" }), "a line the sale worked out isn't a duplicate, nor one with no amount");

    const olds = [
      { id: 1, tag: "stmt_buy", cat: "Acquisition", label: "Closing costs (3 items)", amount: 900, files: [{ driveFileId: "r1", name: "wire.pdf" }], payee: { company: "First Title" } },
      { id: 2, tag: "stmt_buy", cat: "Holding", label: "Insurance", amount: 1200, files: [{ driveFileId: "r2", name: "policy.pdf" }], unpaid: true },
      { id: 3, tag: "purchase_price", cat: "Acquisition", label: "Purchase price", amount: 140000, files: [{ driveFileId: "r3", name: "deed.pdf" }] },
    ];
    const N = J(G.ledgerCarry(olds, [{ id: 9, tag: "purchase_price", cat: "Acquisition", label: "Purchase price $140,000", amount: 137500, files: [] }, { id: 10, tag: "stmt_buy", cat: "Acquisition", label: "Closing costs (4 items)", amount: 950, files: [] }, { id: 11, tag: "stmt_buy", cat: "Holding", label: "Hazard insurance", amount: 1200, files: [] }]));
    assert(N[0].files[0].name === "deed.pdf" && N[1].files[0].name === "wire.pdf" && N[1].payee.company === "First Title" && N[2].files[0].name === "policy.pdf" && N[2].unpaid === true && !N[1].unpaid, "a statement read again: every receipt goes to the line that takes the old one's place, with who was paid and what isn't paid");
    const one = J(G.ledgerCarry([...olds.slice(0, 2), { ...olds[1], id: 5, files: [{ driveFileId: "r2", name: "policy.pdf" }] }], [{ id: 10, tag: "stmt_buy", cat: "Selling", label: "x", amount: 1, files: [] }]));
    assert(one[0].files.length === 2 && !one[0].unpaid, "one line in the place of three: all their files, each once; not unpaid when some were paid");

    const E = (o) => G.docError(o).text;
    const api = (status, message) => Object.assign(new Error(`Claude API ${status}: ${message}`), { status, claude: true });
    assert(/isn't available any more\. Refresh the page/.test(E(api(404, "model: claude-x"))) && !/404|model:/.test(E(api(404, "model: claude-x"))), "a model that's gone: refresh, in plain words");
    assert(/Wait a minute/.test(E(api(429, "rate_limit"))) && /overloaded/.test(E(api(529, "overloaded_error"))) && /out of credit/.test(E(api(400, "Your credit balance is too low"))) && /No connection/.test(E(new TypeError("Failed to fetch"))) && /locked with a password/.test(E(api(400, "The PDF specified is password protected"))), "too many, overloaded, out of credit, no connection, a locked PDF: what to do about each");
    assert(G.docError(api(401, "invalid x-api-key")).key === true && /3 minutes/.test(E(Object.assign(new Error("timeout"), { timeout: 3 }))), "a rejected key leads to Settings; one that took too long says so");
    const cats = J(G.budgetCats({ pmFee: 5000 }, [{ cat: "Services", tag: "pm_fee", amount: 1000 }, { cat: "Services", label: "Electric", amount: 255 }], null));
    assert(cats.find((c) => c.cat === "Project manager").actual === 1000 && cats.find((c) => c.cat === "Project manager").budget === 5000 && cats.find((c) => c.cat === "Services").actual === 255 && cats.find((c) => c.cat === "Services").budget === 0, "the project manager's fee and the other services are two lines");
  }

  console.log("1b. A bill that isn't paid yet, and the profit");
  {
    const none = Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
    const d = {
      address: "1 Test Ave", sqft: 1300, holdMonths: 6, arv: 300000, purchase: 140000, repairs: [], useRepairBuilder: false, manualRepair: 60000, purchaseLender: "kappa", rehabFunding: "internal", loanOnPurchasePct: 1, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16,
      points: 0, investorAuto: false, investorAmount: 0, investorRate: 0, taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: none, sellTxn: none,
      actuals: [{ id: 1, cat: "Acquisition", label: "Purchase price", amount: 140000, date: day(-30), tag: "purchase_price", files: [] }],
      mgmt: { closing: { date: day(-30), price: 140000 }, rehab: { startDate: day(-28) } },
    };
    const profit = (more) => {
      const actuals = [...d.actuals, ...more];
      const uw = G.inputsFromState(d),
        m = G.calcDeal(uw),
        mgmt = G.mergeMgmt(d.mgmt),
        today = G.todayISO();
      const P = G.positionToday({ actuals, mgmt, uw, m, stage: "rehab", today });
      return G.fcMain({ P, actuals, mgmt, uw, m, sellingAt: (v) => G.calcDeal({ ...uw, arv: v }).totalSelling, position: { defaultPrice: uw.arv }, today, uwBaseline: null, holdMonths: uw.holdMonths, arv: uw.arv, grade: "A", purchase: m.purchase, calc: (o) => G.calcDeal({ ...uw, ...o }) }).f.profit;
    };
    const bill = { id: 2, cat: "Rehab / Construction", label: "Roof", amount: 8000, date: day(0), files: [] };
    const p0 = profit([]),
      owed = profit([{ ...bill, unpaid: true }]),
      paid = profit([bill]);
    assert(Math.abs(owed - paid) < 1 && owed < p0, `an open bill inside the budget counts like one paid today: ${Math.round(p0 - owed)} of interest (it had none, so the profit went up)`);
  }

  // ---------- the app ----------
  const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
  const base = {
    sqft: 1300, holdMonths: 5, arv: 300000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 60000, pm: { type: "flat", val: 5000 },
    loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
    taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(),
  };
  const deal = {
    ...base,
    address: "12 Test Ave, Indianapolis, IN 46205", stage: "rehab",
    actuals: [
      { id: 1, cat: "Acquisition", label: "Purchase price", amount: 145000, date: day(-40), tag: "purchase_price", files: [] },
      { id: 2, cat: "Acquisition", label: "EMD to the title company", amount: 2500, date: day(-60), files: [] },
      { id: 3, cat: "Holding", label: "Electric bill", amount: 154, date: day(-9), files: [] },
      { id: 4, cat: "Rehab / Construction", label: "Demolition crew", amount: 3200, date: day(-20), bl: "ms:t1", files: [] },
      { id: 5, cat: "Rehab / Construction", label: "Roof deposit", amount: 4100, date: day(-12), bl: "ms:t2", files: [] },
    ],
    mgmt: {
      contract: { date: day(-60), price: 145000 }, closing: { date: day(-40), price: 145000 },
      contacts: [{ id: "c", role: "Contractor", name: "Dan Kowalski", company: "DK Renovations", email: "dan@example.com" }],
      rehab: {
        startDate: "",
        milestones: [
          { id: "t1", label: "Demo & cleanout", status: "done", doneAt: new Date(Date.now() - 86400000 * 15).toISOString() },
          { id: "t2", label: "Roof", status: "doing" },
          { id: "t3", label: "Final clean", status: "todo" },
          { id: "t4", label: "Punch list", status: "todo" },
          { id: "t5", label: "Kitchen cabinets", status: "todo" },
        ],
      },
      pm: { terms: "agreed", installments: [{ id: "i1", pct: 50, when: "ms:t2" }, { id: "i2", pct: 50, when: "sold" }] },
    },
  };
  const fresh = { ...base, address: "77 New Rd, Indianapolis, IN 46201", purchase: 90000, stage: "analyzing", actuals: [], mgmt: {} };
  const drive = makeDrive();
  const fid = drive.add("12 Test Ave, Indianapolis, IN 46205.json", deal);
  const nid = drive.add("77 New Rd, Indianapolis, IN 46201.json", fresh);
  const invoice = { document_type: "Invoice", vendor: "DK Renovations", invoice_number: "1042", date: day(-2), total: 8000.5, description: "Roof, draw 2", category: "rehab", property_address: "1400 Alder Rd, Mentor, OH", payment_status: "due" };
  const scope = {
    document_type: "Bid", property_address: "12 Test Ave", contractor: "DK Renovations", contact_name: "Dan Kowalski", email: "dan@example.com", phone: "", document_date: day(-30), signed: false, signed_by: "", signed_date: "", start_date: day(14), completion_date: "", total: 41000, payment_terms: "",
    packages: [
      {
        name: "House", kind: "work", in_document: "included", amount: 41000, completion_date: "",
        sections: [
          { name: "Demolition, structure and utilities", amount: 15000, items: [{ name: "Interior demo", amount: 15000, scope: "" }] },
          { name: "House exterior and openings", amount: 18000, items: [{ name: "Roof replacement", amount: 11000, scope: "" }, { name: "Siding", amount: 7000, scope: "" }] },
          { name: "Interior finishes", amount: 8000, items: [{ name: "Paint", amount: 8000, scope: "" }] },
        ],
        options: [], payments: [],
      },
    ],
  };
  const statement = {
    document_type: "HUD-1", property_address: "12 Test Ave", closing_date: day(-40), price: 145000,
    lines: [
      { description: "Settlement fee", category: "title_settlement", buyer_debit: 400, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
      { description: "Recording fee", category: "recording", buyer_debit: 55, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    ],
    totals: { buyer_debits: 0, buyer_credits: 0, due_from_buyer: 0, seller_debits: 0, seller_credits: 0, due_to_seller: 0 },
  };
  let mode = "ok",
    hold = null,
    aborted = 0;
  const anthropic = async (body, opts) => {
    if (mode === "hang")
      return new Promise((res, rej) => {
        hold = res;
        if (opts && opts.signal) opts.signal.addEventListener("abort", () => (aborted++, rej(new Error("The operation was aborted"))));
      });
    if (mode === 529) return { ok: false, status: 529, json: async () => ({ error: { message: "Overloaded" } }) };
    const p = body.messages[0].content[1].text;
    const out = /contractor invoice/.test(p) ? invoice : /closing|settlement statement/i.test(p.slice(0, 300)) ? statement : scope;
    return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(out) }], stop_reason: "end_turn" }) };
  };
  const t = await boot({ drive, anthropic, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-test" } });
  const { doc: d, click, btn, setVal, settle, sleep, nav, modal } = t;
  const saved = (id) => JSON.parse(drive.files[id || fid].content);
  const save = async () => (await sleep(1700), await settle(6));
  const blur = async (el) => {
    el.dispatchEvent(new t.win.FocusEvent("focusout", { bubbles: true }));
    await settle(3);
  };
  const open = async (a) => {
    await t.dash(/^Active projects/);
    await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(a)));
    await sleep(40);
    await settle(8);
  };
  const row = () => d.querySelector(".ledger-add-row");
  const cell = (l) => row().querySelector(`[aria-label="${l}"]`) || row().querySelector(`[placeholder="${l}"]`);
  const chip = (re) => [...d.querySelectorAll(".lg-tools .lg-chip")].find((b) => re.test(b.textContent));
  const entries = () => [...d.querySelectorAll(".lg-entry .lg-title")].map((x) => x.textContent);
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("12 Test Ave")));
  await sleep(40);
  await settle(8);
  await click(nav(/^Expenses/));

  console.log("2. The EMD counted twice");
  const fix = d.querySelector(".emd-fix");
  assert(fix && /The EMD is counted twice/.test(fix.textContent) && /in full, \$145,000, and so is the \$2,500 earnest money/.test(fix.textContent) && /shows as \$147,500/.test(fix.textContent), "the price is in the ledger in full and the EMD on top of it: it says so");
  await click(btn("Take the $2,500 off the price", fix));
  assert(!d.querySelector(".emd-fix") && /\$145,000/.test(d.querySelector(".lg-parent .lg-amt").textContent), "taken off: the house shows as $145,000");
  await save();
  let s = saved();
  assert(s.actuals.find((a) => a.id === 1).amount === 142500 && /EMD \$2,500 logged separately/.test(s.actuals.find((a) => a.id === 1).label), "saved: $142,500 at closing, and the $2,500 EMD");

  console.log("3. Adding a line");
  await click(chip(/^Holding/));
  assert(cell("Category").value === "Holding", "with the Holding filter on, a new line is a Holding one");
  await setVal(cell("Description"), "Water bill");
  await click(row().querySelector(".lg-add-btn"));
  assert(/Enter the amount to add it/.test(d.querySelector(".lg-need").textContent) && cell("$ amount").classList.contains("need") && !entries().includes("Water bill"), "with no amount it isn't added: it asks for one");
  await setVal(cell("$ amount"), "61.2");
  await click(row().querySelector(".lg-add-btn"));
  assert(entries().includes("Water bill") && !d.querySelector(".lg-need"), "with one: added, and in the list");
  await setVal(cell("Description"), "Power");
  await setVal(cell("$ amount"), "61.20");
  await click(row().querySelector(".lg-add-btn"));
  let dn = d.querySelector(".dup-note");
  assert(dn && /Is it in the ledger already\?/.test(dn.textContent) && /Water bill/.test(dn.textContent) && /The same amount, on the same day\./.test(dn.textContent) && !entries().includes("Power"), "the same amount on the same day: it shows the one that's there and asks");
  await click(btn("Don't add it", dn));
  assert(!d.querySelector(".dup-note") && !entries().includes("Power") && cell("$ amount").value === "", "Don't add it: nothing is added");
  await setVal(cell("Description"), "Gas");
  await setVal(cell("$ amount"), "61.2");
  await click(row().querySelector(".lg-add-btn"));
  await click(btn(/^Add anyway, \$61\.20$/, d.querySelector(".dup-note")));
  assert(entries().includes("Gas"), "Add anyway: it is another bill");
  await setVal(cell("Category"), "Services");
  await setVal(cell("Description"), "Bookkeeping");
  await setVal(cell("$ amount"), "300");
  await click(row().querySelector(".lg-add-btn"));
  assert(entries().includes("Bookkeeping") && !chip(/^Holding/).classList.contains("on"), "one from another category: the filter is cleared, so it's seen");

  console.log("4. An invoice: whose house, paid or not, and twice");
  const drop = async (name) => {
    const dz = d.querySelector('.xd-drop input[type="file"]');
    Object.defineProperty(dz, "files", { value: [new t.win.File(["%PDF invoice"], name, { type: "application/pdf" })], configurable: true });
    dz.dispatchEvent(new t.win.Event("change", { bubbles: true }));
    await settle(4);
    await click(d.querySelector(".xd-choose-opt.on"));
    await sleep(40);
    await settle(8);
  };
  await drop("DK invoice 1042.pdf");
  let md = modal();
  assert(/The invoice is for 1400 Alder Rd, Mentor, OH, and this deal is 12 Test Ave/.test(md.textContent), "an invoice for another house: said in red");
  assert(md.querySelector(".inv-paid .on").textContent === "Not paid yet" && [...md.querySelectorAll("input")].some((i) => i.value === "1042"), "money is still owed on it: Not paid yet is chosen; its number is filled in");
  await click(btn("Add to ledger", md));
  await sleep(60);
  await save();
  s = saved();
  const inv = s.actuals.find((a) => a.inv === "1042");
  assert(inv && inv.unpaid === true && inv.amount === 8000.5 && inv.files.length === 1 && s.mgmt.log.some((l) => /Invoice logged: .*\$8,000\.50, no\. 1042, not paid yet/.test(l.text)), "saved: not paid, to the cent, with its number and its file");
  await drop("DK invoice 1042 (copy).pdf");
  md = modal();
  dn = md.querySelector(".dup-note");
  assert(dn && /It has the same invoice number, 1042, and it isn't paid yet\./.test(dn.textContent) && btn("Add anyway", md), "the same invoice again: it shows the one that's in, and the button says Add anyway");
  await click(btn(/^Cancel$/, md));
  assert(d.querySelector(".xd-basis") && (await click(btn("Cash basis", d.querySelector(".xd-rail"))), true), "cash basis");
  const rail = d.querySelector(".xd-head");
  // 142,500 + 2,500 + 154 + 3,200 + 4,100 + 61.20 + 61.20 + 300 = 152,876.40; the $8,000.50 isn't paid
  assert(/Cash out so far\$152,876/.test(rail.textContent) && /\+ \$8,001 not paid yet/.test(rail.textContent), "Cash out so far: only what was paid; the open invoice beside it");
  await setVal(d.querySelector('[aria-label="Search this ledger"]'), "1042");
  assert(entries().length === 1 && /DK Renovations/.test(entries()[0]), "the ledger's search finds it by the invoice number");
  await setVal(d.querySelector('[aria-label="Search this ledger"]'), "");
  await click(btn("Search all projects", d.querySelector(".lg-tools")));
  await sleep(60);
  await settle(8);
  const cr = [...d.querySelectorAll(".cs-row")].find((r) => /DK Renovations/.test(r.textContent));
  assert(cr && /Not paid/.test(cr.textContent) && /\$8,001 of it not paid yet/.test(d.querySelector(".cs-stats").textContent), "Expense search marks it Not paid, and says how much of the total is");

  console.log("5. A reading that hangs, and one that fails");
  await open("12 Test Ave");
  await click(nav(/^Expenses/));
  mode = "hang";
  await drop("DK invoice 1050.pdf");
  assert(/Reading DK invoice 1050\.pdf/.test(modal().textContent) && btn(/^Cancel$/, modal().querySelector(".rd-now")), "while it reads there's a Cancel");
  await click(btn(/^Cancel$/, modal().querySelector(".rd-now")));
  await settle(4);
  assert(aborted === 1 && !modal().querySelector(".rd-now") && btn("Read invoice", modal()), "Cancel: the request stops, and the file is still chosen");
  mode = 529;
  await click(btn("Read invoice", modal()));
  await settle(6);
  assert(/Claude is overloaded right now\. Wait a minute or two and try again/.test(modal().textContent) && !/529|API/.test(modal().textContent) && btn("Try again", modal()), "an overloaded service: said in plain words, with Try again");
  t.win.__DB_READ_MIN = 0.002; // 120 ms
  mode = "hang";
  await click(btn("Try again", modal()));
  await sleep(260);
  await settle(6);
  assert(aborted === 2 && /hadn't finished after 3 minutes, so the reading was stopped/.test(modal().textContent), "one that never ends is stopped by itself");
  t.win.__DB_READ_MIN = 0;
  mode = "ok";
  await click(btn(/^Cancel$/, modal()));

  console.log("6. The contractor's scope takes over the old stages");
  await drop("DK bid.pdf");
  await sleep(40);
  await settle(6);
  md = modal();
  const legacyBox = () => [...modal().querySelectorAll("label")].find((l) => /Take off the 5 other stages on the Schedule/.test(l.textContent));
  assert(legacyBox() && !legacyBox().querySelector("input").checked && !md.querySelector(".sc-from"), "some of the old stages have progress: they stay unless you say so");
  // applied that way first: the five old ones stay beside the contractor's three
  const planned = [...md.querySelectorAll("label")].find((l) => /Set the planned start to/.test(l.textContent));
  assert(planned && planned.querySelector("input").checked, "the document's start date is one of the things to apply");
  await click(planned.querySelector("input"));
  await click(btn(/^Apply$/, md));
  await settle(6);
  const fold = d.querySelector("tr.ba-empty");
  assert(fold && /^Show 3 empty stagesNo budget and no expenses$/.test(fold.textContent) && ![...d.querySelectorAll("tr.ba-line")].some((r) => /Punch list/.test(r.textContent)) && [...d.querySelectorAll("tr.ba-line")].some((r) => /Demo & cleanout/.test(r.textContent)), "the three with no budget and no expenses are one line; the two with expenses show");
  await click(btn(/^Show 3 empty stages$/, fold));
  assert([...d.querySelectorAll("tr.ba-line")].some((r) => /Punch list/.test(r.textContent)) && /^Hide 3/.test(d.querySelector("tr.ba-empty").textContent), "and open with a click");
  await drop("DK bid v2.pdf");
  await sleep(40);
  await settle(6);
  await click(legacyBox().querySelector("input"));
  md = modal();
  const from = (id) => md.querySelector(`.sc-from-r[data-from="${id}"]`);
  assert(from("t1") && /Demo & cleanout/.test(from("t1").textContent) && /done, 1 expense/.test(from("t1").textContent) && from("t2") && /in progress, 1 expense, 1 payment/.test(from("t2").textContent) && !from("t5"), "taking them off asks about the two that have expenses, payments or progress, and only those");
  const chosen = (id) => from(id).querySelector("select").selectedOptions[0].textContent;
  assert(chosen("t2") === "House exterior and openings", "Roof goes to the section with the roof in its lines");
  await setVal(from("t1").querySelector("select"), "0");
  assert(chosen("t1") === "Demolition, structure and utilities", "Demo & cleanout: chosen by hand");
  await save();
  assert(!saved().mgmt.rehab.sched || !saved().mgmt.rehab.sched.start, "the document's start date, left unticked before, isn't on the deal");
  await click(btn(/^Apply$/, md));
  await settle(6);
  await save();
  s = saved();
  const ms = s.mgmt.rehab.milestones;
  const by = (l) => ms.find((x) => x.label === l);
  const demo = by("Demolition, structure and utilities"),
    ext = by("House exterior and openings");
  assert(ms.length === 3 && demo.status === "doing" && ext.status === "doing" && by("Interior finishes").status === "todo", "three stages now; the two that took over a finished stage and one under way are under way, not finished");
  assert(s.actuals.find((a) => a.id === 4).bl === "ms:" + demo.id && s.actuals.find((a) => a.id === 5).bl === "ms:" + ext.id && s.mgmt.pm.installments[0].when === "ms:" + ext.id, "the expenses and the project manager's payment that were tied to the old ones are tied to them");
  assert(s.mgmt.rehab.sched.start === day(14) && s.mgmt.log.some((l) => /; planned start /.test(l.text)), "and the planned start is set, now that it was applied");
  // the contractor renames a section: it's the same stage
  scope.packages[0].sections[0].name = "Structure and demolition";
  await drop("DK bid v3.pdf");
  await sleep(40);
  await settle(6);
  const r1 = modal().querySelector(`.sc-from-r[data-from="${demo.id}"]`);
  assert(r1 && r1.querySelector("select").selectedOptions[0].textContent === "Structure and demolition" && modal().querySelectorAll(".sc-from-r").length === 1, "a section with another name: matched to the stage it was, and shown to check");
  await click(btn(/^Apply$/, modal()));
  await settle(6);
  await save();
  s = saved();
  const re = s.mgmt.rehab.milestones.find((x) => x.label === "Structure and demolition");
  assert(re && re.id === demo.id && re.status === "doing" && s.actuals.find((a) => a.id === 4).bl === "ms:" + demo.id, "it keeps its place, its progress and its expenses");

  console.log("7. A statement read again keeps the receipts; a minus stays a minus");
  await click(nav(/^Expenses/));
  const importStmt = async () => {
    const dz = d.querySelector('.xd-drop input[type="file"]');
    Object.defineProperty(dz, "files", { value: [new t.win.File(["%PDF hud"], "HUD-1 purchase.pdf", { type: "application/pdf" })], configurable: true });
    dz.dispatchEvent(new t.win.Event("change", { bubbles: true }));
    await settle(4);
    await click([...d.querySelectorAll(".xd-choose-opt")].find((b) => /^Purchase HUD-1/.test(b.textContent)));
    await sleep(40);
    await settle(8);
  };
  await importStmt();
  md = modal();
  const amt = md.querySelector('[aria-label="Amount: Recording fee"]');
  await setVal(amt, "-");
  await setVal(amt, "-250");
  await blur(amt);
  assert(amt.value === "-250", "a credit typed with a minus stays one (it became 250, a cost)");
  await click(btn(/^Apply/, md));
  await settle(6);
  await save();
  s = saved();
  const st = s.actuals.find((a) => a.tag === "stmt_buy");
  assert(st && st.amount === 150 && st.items.some((i) => i.amount === -250), "saved: $400 less the $250 credit");
  // a receipt attached to the line, then the statement is read again
  const cur = saved();
  cur.actuals = cur.actuals.map((a) => (a.tag === "stmt_buy" ? { ...a, files: [{ type: "drive_file", driveFileId: "wire1", name: "wire receipt.pdf" }] } : a));
  drive.files[fid].content = JSON.stringify(cur);
  drive.touch(fid, "Partner");
  await t.dash(/^Active projects/);
  await sleep(60);
  await settle(10);
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("12 Test Ave")));
  await sleep(60);
  await settle(10);
  await click(nav(/^Expenses/));
  await importStmt();
  await click(btn(/^Apply/, modal()));
  await settle(6);
  await save();
  s = saved();
  const st2 = s.actuals.filter((a) => a.tag === "stmt_buy");
  assert(st2.length === 1 && st2[0].id !== st.id && st2[0].amount === 455 && st2[0].files.some((f) => f.driveFileId === "wire1"), "read again: the new line has the receipt that was on the old one");

  console.log("8. The EMD at contract");
  await t.dash(/^Properties/);
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("77 New Rd")));
  await sleep(40);
  await settle(8);
  await click([...d.querySelectorAll("button")].find((b) => /^\s*More\s*$/.test(b.textContent)));
  await click(btn(/^\s*Mark under contract$/, d.querySelector(".dh-actions") || d));
  md = modal();
  const emdIn = t.field("Earnest money (EMD)", md);
  await setVal(emdIn, "2000");
  await blur(emdIn);
  const box = [...md.querySelectorAll("label")].find((l) => /Log the \$2,000 EMD in the Actuals Ledger/.test(l.textContent));
  assert(box && box.querySelector("input").checked, "the contract window offers to log the EMD, ticked");
  await click(btn(/^Move to under contract$/, md));
  await settle(6);
  await save();
  s = saved(nid);
  assert(s.stage === "contract" && s.actuals.length === 1 && s.actuals[0].tag === "emd" && s.actuals[0].amount === 2000 && s.actuals[0].cat === "Acquisition", "in the ledger, with its own tag: the closing takes it off the price");
  assert(!t.errors.length, "no errors " + t.errors.join(" | "));
  console.log("\nALL BOOKS TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
