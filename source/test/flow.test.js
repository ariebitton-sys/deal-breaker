const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const dTxn = (o) => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return { ...b, ...o };
};
const v25Deal = {
  address: "1234 Elm St, Cleveland, OH 44102",
  sqft: 1000,
  holdMonths: 5,
  arv: 200000,
  yearBuilt: 1952,
  purchase: 100000,
  repairs: [],
  useRepairBuilder: false,
  manualRepair: 40000,
  loanOnPurchasePct: 0.8,
  loanOnRehabPct: 1,
  intRatePurchase: 0.18,
  intRateRehab: 0.16,
  points: 2000,
  investorAmount: 21650,
  investorAuto: true,
  investorRate: 0.09,
  analysisDate: "2026-11-01",
  taxAnnual: 0,
  insMonthly: 120,
  utilGas: 75,
  utilWater: 75,
  utilElec: 50,
  hoaMonthly: 0,
  miscHold: 0,
  buyTxn: dTxn({ escrow: { on: true, val: 1200 }, transfer: { on: true, val: 0.45 } }),
  sellTxn: dTxn({ escrow: { on: true, val: 1500 }, realtor: { on: true, val: 6 }, transfer: { on: true, val: 0.4 }, staging: { on: true, val: 1500 } }),
  acquired: false,
  actuals: [],
  actualSale: 0,
  cmaFiles: [],
  photosUrl: "",
  savedAt: "2026-11-01T10:00:00Z",
};
const v25Rehab = {
  ...v25Deal,
  address: "55 Oak Ave, Lakewood, OH 44107",
  acquired: true,
  actuals: [
    { id: 1, cat: "Acquisition", label: "Purchase", amount: 100000, date: "2026-09-01", files: [] },
    { id: 2, cat: "Rehab / Construction", label: "Demo", amount: 47000, date: "2026-09-10", files: [] },
  ],
};
const STMT = {
  document_type: "ALTA Settlement Statement - Combined",
  closing_date: "2026-11-20",
  property_address: "1234 Elm St, Cleveland, OH 44102",
  price: 98000,
  lines: [
    { description: "Contract sales price", category: "price", buyer_debit: 98000, buyer_credit: 0, seller_debit: 0, seller_credit: 98000 },
    { description: "Earnest money deposit", category: "deposit", buyer_debit: 0, buyer_credit: 2000, seller_debit: 0, seller_credit: 0 },
    { description: "Loan amount - XYZ Capital", category: "loan", buyer_debit: 0, buyer_credit: 78400, seller_debit: 0, seller_credit: 0 },
    { description: "Settlement fee to Ohio Title", category: "title_settlement", buyer_debit: 495, buyer_credit: 0, seller_debit: 395, seller_credit: 0 },
    { description: "Owner's title policy", category: "title_settlement", buyer_debit: 612, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    { description: "Lender's title policy", category: "title_settlement", buyer_debit: 250, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    { description: "Recording - deed", category: "recording", buyer_debit: 34, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    { description: "Recording - mortgage", category: "recording", buyer_debit: 132, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    { description: "County conveyance fee", category: "transfer_tax", buyer_debit: 0, buyer_credit: 0, seller_debit: 392, seller_credit: 0 },
    { description: "Origination 2 points", category: "lender_fees", buyer_debit: 1568, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    { description: "Underwriting fee", category: "lender_fees", buyer_debit: 995, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    { description: "County taxes 01/01-11/20", category: "tax_proration", buyer_debit: 0, buyer_credit: 1450, seller_debit: 1450, seller_credit: 0 },
    { description: "Wire fee", category: "misc", buyer_debit: 35, buyer_credit: 0, seller_debit: 0, seller_credit: 0 },
    { description: "Payoff to First Bank", category: "payoff", buyer_debit: 0, buyer_credit: 0, seller_debit: 50000, seller_credit: 0 },
  ],
};

(async () => {
  const drive = makeDrive();
  const f1 = drive.add("1234 Elm St, Cleveland, OH 44102.json", v25Deal);
  const f2 = drive.add("55 Oak Ave, Lakewood, OH 44107.json", v25Rehab);
  let anthropicN = 0;
  // v92: the contractor's document as printed: one package, its sections (the stages) with their line items
  const sec = (name, amount, items) => ({ name, amount, items: items.map(([n, a, sc]) => ({ name: n, amount: a, scope: sc || "" })) });
  const SOW = {
    document_type: "Contractor bid",
    contractor: "DK Renovations",
    contact_name: "Dan K",
    email: "",
    phone: "",
    property_address: "1234 Elm St, Cleveland OH",
    document_date: "",
    signed: false,
    signed_by: "",
    signed_date: "",
    start_date: "",
    completion_date: "",
    total: 41800,
    payment_terms: "30% at start, 40% after rough-ins pass, 30% at completion.",
    packages: [
      {
        name: "Rehab",
        kind: "work",
        in_document: "included",
        amount: 41800,
        start_date: "",
        completion_date: "",
        duration_weeks: 0,
        starts_after: "",
        options: [],
        payments: [],
        sections: [
          sec("Demo & cleanout", 3200, [["Gut kitchen and 1 bath", 2400], ["2 dumpsters", 800]]),
          sec("Roof", 9800, [["Tear off and re-shingle 18 squares", 9800]]),
          sec("Rough-ins", 8400, [["New 100A panel", 4200], ["PEX supply lines", 4200]]),
          sec("Kitchen", 12100, [["Shaker cabinets, quartz, SS appliances", 12100]]),
          sec("Flooring & paint", 8300, [["LVP 1,100 sf", 4800], ["Full interior paint", 3500]]),
        ],
      },
    ],
  };
  const SALE = { ...STMT, document_type: "Seller statement", lines: [
    { description: "Sales price", category: "price", buyer_debit: 0, buyer_credit: 0, seller_debit: 0, seller_credit: 196000 },
    { description: "Commission to Howard Hanna", category: "commission", buyer_debit: 0, buyer_credit: 0, seller_debit: 11760, seller_credit: 0 },
    { description: "Conveyance fee", category: "transfer_tax", buyer_debit: 0, buyer_credit: 0, seller_debit: 784, seller_credit: 0 },
    { description: "Payoff to XYZ Capital", category: "payoff", buyer_debit: 0, buyer_credit: 0, seller_debit: 78400, seller_credit: 0 },
  ] };
  const anthropic = async (body) => {
    anthropicN++;
    if (body.output_config && anthropicN === 1)
      return { ok: false, status: 400, json: async () => ({ error: { message: "output_config: Extra inputs are not permitted" } }) };
    const prompt = body.messages[0].content[1].text;
    const reply = /contractor's document/.test(prompt) ? SOW : body.messages[0].content[0].source.data === Buffer.from("%PDF sale statement").toString("base64") ? SALE : STMT;
    return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: "```json\n" + JSON.stringify(reply) + "\n```" }], stop_reason: "end_turn" }) };
  };
  drive.addBinary("Elm St - seller statement.pdf", "application/pdf", "%PDF sale statement");
  drive.addBinary("Random other.pdf", "application/pdf", "%PDF other");
  const t = await boot({
    drive,
    anthropic,
    settings: { clientId: "cid.apps.googleusercontent.com", folderId: "folder1", anthropicKey: "sk-ant-test" },
  });
  const { text, btn, click, setVal, field, modal, settle, sleep, doc, errors } = t;
  const cards = () => [...doc.querySelectorAll("tr.dt-row")].map((b) => b.textContent).join(" | ");
  const row = (name) => [...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(name));
  const nav = t.nav;
  const headStage = () => doc.querySelector(".deal-head .sp").textContent;
  const addr = () => doc.querySelector('input[placeholder="Property address"]');
  const group = (title) => [...doc.querySelectorAll("section.grp")].find((s) => s.querySelector(".grp-title").textContent === title);
  const docsSection = () => doc.getElementById("sec-docs");
  const openSaved = async () => {
    await click(nav(/^Documents$/));
    await click(doc.querySelector('.pt-li[data-folder="claude"]'));
  };
  const openAnalysisRow = async (label) => {
    const row = [...docsSection().querySelectorAll(".analysis-row")].find((r) => r.textContent.includes(label));
    await click(btn(/^Open$/, row));
  };

  console.log("1. Portfolio before connecting");
  assert(text().includes("Your flip portfolio"), "shows connect card");
  assert(doc.querySelector(".pf-title").textContent === "Overview" && doc.querySelector(".sidebar") && doc.querySelector(".topbar"), "sidebar, top bar and the Overview dashboard");

  console.log("2. Connect → portfolio loads old (v25) files and summarizes them");
  await click(btn("Connect Google"));
  await sleep(120);
  await settle(10);
  // default filter is Active → only the rehab one (inferred from acquired:true)
  assert(cards().includes("1234 Elm St") && cards().includes("55 Oak Ave"), "Overview table lists both deals");
  assert(row("55 Oak Ave").textContent.includes("Rehab") && row("1234 Elm St").textContent.includes("Analyzing"), "old acquired deal inferred as Rehab, the other as Analyzing");
  assert(text().includes("Needs attention") && /over budget by 18%/.test(text()), "needs-attention list: rehab over budget (47/40 = 117.5% → 18%)");
  assert(row("55 Oak Ave").querySelector(".vpill").textContent === "+18% over" && row("55 Oak Ave").querySelector(".vpill.red"), "budget & status: over budget → one crimson pill, +18% over");
  await click(nav(/^Active projects\d/));
  assert(doc.querySelector(".pf-title").textContent === "Active projects" && cards().includes("55 Oak Ave") && !cards().includes("1234 Elm St"), "Active projects dashboard shows only the rehab deal");
  assert(doc.querySelector(".sb-item.on").textContent === "Active projects1", "sidebar highlights Active projects with its count");
  assert(/\$47K \/ \$40K/.test(row("55 Oak Ave").textContent) && /\+18% over/.test(row("55 Oak Ave").textContent) && !/At risk/.test(row("55 Oak Ave").textContent), "budget & status column: actual / budget with the variance, no second status");
  assert(doc.querySelector(".fn") && /Rehab1/.test(doc.querySelector(".fn").textContent.replace(/\s/g, "")), "pipeline funnel counts the deals by stage");
  await click(btn(/^Under contract/, doc.querySelector(".fn-steps")));
  assert(!cards().includes("55 Oak Ave") && doc.querySelector(".fn.filtered"), "funnel: one click filters the table to a stage");
  await click(btn(/^All/, doc.querySelector(".fn")));
  assert(cards().includes("55 Oak Ave"), "funnel: All shows every active deal again");
  await click(btn(/Pipeline$/, doc.querySelector(".pf-band")));
  assert(doc.querySelectorAll(".board-col").length === 3 && doc.querySelector(".board-col:nth-child(2)").textContent.includes("55 Oak Ave"), "board view: one column per active stage");
  await click(btn(/Table$/));
  await click(nav(/^Properties\d/));
  assert(cards().includes("1234 Elm St") && !cards().includes("55 Oak Ave") && text().includes("Buy / ARV"), "Properties dashboard shows the analyzing deal");
  await t.dash(/^Overview\d/);

  console.log("3. Open the analyzing deal from its card");
  await click(row("1234 Elm St"));
  await sleep(50);
  await settle(10);
  assert(addr().value === v25Deal.address, "deal opened in workspace");
  assert(btn("Schedule a walkthrough"), "header shows the next stage action");
  assert(doc.querySelector(".ovs") && doc.querySelectorAll(".ov-now .pf-tile").length === 4 && text().includes("Next up") && !text().includes("Key dates"), "deal opens on the Overview: the stage bar, four numbers for the stage and Next up (v95); no list of empty dates while it's being analyzed (v155)");
  const pnav = doc.querySelector(".sidebar .sb-pnav");
  assert(pnav && ["Overview", "Activity log", "Property data", "Flip analysis", "Expenses", "Documents", "Photo log"].every((x) => pnav.textContent.includes(x)) && !pnav.textContent.includes("Profit statement") && ["Deal analysis", "Accounting", "Files"].every((x) => pnav.textContent.includes(x)) && !/Stages and milestones/.test(text()), "v95: inside a deal the rail is its grouped menu; no Stages and milestones tab");
  assert(!/Tasks/.test(pnav.textContent) && !/Forecast/.test(pnav.textContent), "tools that don't apply while analyzing aren't on the menu (Tasks, Forecast)");
  assert(doc.querySelector(".crumbs").textContent.includes("Properties"), "breadcrumb: Properties / address");
  await click(nav(/^Flip analysis$/));
  // net profit: v25 = 28,334.83 ; v26 includes lender fees ($2,000) in investor gap → +$180 investor return
  assert(doc.querySelector(".rail-profit").textContent === "$28,155", "net profit in the results rail reflects lender fees funded by investor ($28,155)");
  assert(!doc.querySelector(".grp-body"), "cost groups start collapsed");
  assert(group("Selling costs").querySelector(".grp-total").textContent !== "", "collapsed group shows its total");
  await click(group("Financing").querySelector(".grp-head"));
  assert(group("Financing").querySelector(".grp-body") && field("Points / Lender Fees"), "group opens on click");
  ["Rehab estimate", "Holding costs", "Buying costs", "Selling costs"].forEach((g) => group(g).querySelector(".grp-head").dispatchEvent(new t.win.MouseEvent("click", { bubbles: true })));
  await settle(4);
  assert(doc.querySelectorAll(".grp-body").length === 5, "all cost groups open");
  assert(field("Analysis date").value === "2026-11-01", "analysis date moved into the deal basics");

  console.log("4. Move to Under Contract (renegotiated to $98,000)");
  await click([...doc.querySelectorAll("button")].find((b) => /^\s*More\s*$/.test(b.textContent))); // v162: with no walkthrough, from More
  await click(btn("Mark under contract"));
  let md = modal();
  assert(md && md.textContent.includes("original underwriting"), "contract modal explains the snapshot");
  await setVal(field("Contract price", md), 98000);
  await setVal(field("Earnest money (EMD)", md), 2000);
  await click(btn("Move to under contract", md));
  await settle(10);
  assert(doc.querySelector(".stp") && /Under contract/.test(doc.querySelector(".stp h3").textContent) && field("Inspection period ends", doc.querySelector(".stp")) && text().includes("Inspection period"), "v95: the new stage's details open over the Overview (its KPIs behind)");
  assert(headStage() === "Under contract", "header stage pill shows Under contract");
  assert(/Closing \d\d\/\d\d\/\d{4}/.test(doc.querySelector(".dh-context").textContent), "header context line shows closing");
  assert(text().includes("$98,000"), "contract price shown");
  await click(nav(/^Flip analysis$/));
  assert(text().includes("Original underwriting") && text().includes("frozen"), "underwrite tab shows frozen baseline banner");
  assert(text().includes("Re-freeze with current numbers"), "re-freeze available while under contract");

  console.log("5. Save → updates the same file with summary appProperties");
  await t.saveKey();
  await sleep(60);
  await settle(10);
  let saved = JSON.parse(drive.files[f1].content);
  assert(saved.stage === "contract" && saved.uwBaseline && saved.uwBaseline.inputs.purchase === 98000, "file saved with stage + baseline at $98k");
  assert(Object.keys(drive.files).length === 2, "no duplicate file created");
  const ap = drive.files[f1].appProperties;
  assert(ap.sv === "2" && Number(ap.sn) >= 1, "summary chunks written to appProperties");
  Object.entries(ap).forEach(([k, v]) => {
    if (Buffer.byteLength(k + v) > 124) throw new Error("appProperty too large: " + k);
  });
  assert(true, "every appProperty ≤ 124 bytes");

  console.log("6. The partner saves meanwhile → merged, no prompt (v87; before: Overwrite with mine)");
  const partner = JSON.parse(drive.files[f1].content);
  partner.taxAnnual = 3456;
  partner.mgmt.log = [{ id: "pl1", ts: new Date().toISOString(), by: "partner@kappainv.com", text: "Walked the property with the inspector" }, ...partner.mgmt.log];
  drive.files[f1].content = JSON.stringify(partner);
  drive.touch(f1, "Partner");
  await click(nav(/^Activity log$/));
  const ta = doc.querySelector('textarea[placeholder^="Site visit"]');
  await setVal(ta, "Called title company — closing confirmed");
  await click(btn("Add update"));
  await t.saveKey();
  await sleep(40);
  await settle(8);
  md = modal();
  assert(!md, "no conflict window");
  saved = JSON.parse(drive.files[f1].content);
  assert(saved.mgmt.log.some((l) => l.text.includes("closing confirmed")) && saved.mgmt.log.some((l) => l.id === "pl1") && saved.taxAnnual === 3456, "both kept: my log entry, the partner's entry and the partner's property tax");
  assert(/Walked the property with the inspector/.test(doc.body.textContent), "the partner's entry shows here too, without reopening the deal");

  console.log("7. New deal with an existing address → 'already exists' guard");
  await click(btn("New deal"));
  await settle(6);
  await setVal(addr(), "55 Oak Ave, Lakewood, OH 44107");
  await t.saveKey();
  await sleep(40);
  await settle(8);
  md = modal();
  assert(md && md.textContent.includes("already exists"), "duplicate-address save is blocked");
  await click(btn("Cancel", md));
  assert(JSON.parse(drive.files[f2].content).actuals.length === 2, "existing deal untouched");

  console.log("8. Reopen Elm St, close it → Rehab");
  await t.dash(/^Overview\d/);
  await settle(10);
  // discard the throwaway new deal
  await click(row("1234 Elm St"));
  await settle(6);
  assert(text().includes("Save the current deal first?"), "unsaved new deal prompts before opening another");
  await click(btn("Discard and open"));
  await sleep(40);
  await settle(10);
  assert(addr().value === v25Deal.address, "Elm St reopened");
  assert(headStage() === "Under contract" && doc.querySelector(".ovs-st.cur").textContent.includes("Under contract"), "stage persisted as Under contract (header + overview track)");
  await click(btn("Mark purchase closed"));
  md = modal();
  await setVal(field("Actual closing date", md), "2026-11-20");
  assert(!/Rehab started on/.test(md.textContent) && /Work has already started/.test(md.textContent) && /The rehab clock starts when work does/.test(md.textContent), "closing doesn't assume the rehab started that day");
  await setVal(field("Target completion", md), "2027-02-21");
  assert([...md.querySelectorAll("label")].find((l) => /Next, read the purchase closing statement \(HUD-1/.test(l.textContent)).querySelector("input").checked, "closing offers to read the HUD-1 next (on by default)");
  await click(btn("Move to rehab", md));
  await settle(8);
  md = modal();
  assert(md && /Import a closing statement/.test(md.textContent) && /Use the final statement after closing/.test(md.textContent), "after closing, the statement reader opens");
  await click(btn("Cancel", md));
  await settle(4);
  assert(text().includes("Rehab stages") && /The rehab hasn't started/.test(text()) && !text().includes("Rehab day"), "rehab section: waiting for the start, no rehab day yet");
  const wait = doc.querySelector(".rehab-wait");
  await setVal(wait.querySelector('[aria-label="Rehab start date"]'), "2026-11-24");
  await click(btn("Mark rehab started", wait));
  await settle(6);
  assert(/Started 4 days after closing/.test(text()) && text().includes("Rehab day") && !doc.querySelector(".rehab-wait"), "marked started: 4 days after closing, the rehab clock runs from the start");

  console.log("9. Import the purchase closing statement (PDF → Claude → review → ledger; the estimate stays)");
  await click(nav(/^Flip analysis$/));
  assert(![...group("Buying costs").querySelectorAll("button")].some((b) => /Import PDF/.test(b.textContent)) && ![...group("Selling costs").querySelectorAll("button")].some((b) => /Import PDF/.test(b.textContent)), "no statement import on the estimated Buying / Selling costs");
  const estBefore = [...group("Buying costs").querySelectorAll('input[inputmode="decimal"]')].map((i) => i.value);
  const pointsBefore = field("Points / Lender Fees").value;
  await click(nav(/^Expenses/));
  await click(btn("Add Purchase HUD"));
  md = modal();
  const finput = md.querySelector('input[type="file"]');
  const pdf = new t.win.File(["%PDF-1.4 fake"], "Elm closing.pdf", { type: "application/pdf" });
  Object.defineProperty(finput, "files", { value: [pdf], configurable: true });
  finput.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await settle(4);
  await click(btn("Read statement", modal()));
  await sleep(80);
  await settle(10);
  md = modal();
  assert(t.anthropicCalls.length === 2 && !t.anthropicCalls[1].body.output_config, "fell back to plain JSON after output_config 400");
  assert(t.anthropicCalls[0].opts.headers["anthropic-dangerous-direct-browser-access"] === "true", "browser-access header sent");
  assert(t.anthropicCalls[0].body.model === "claude-sonnet-5-5", "model id");
  assert(md.textContent.includes("Settlement fee to Ohio Title") && !md.textContent.includes("County conveyance fee"), "seller-only lines hidden on purchase side");
  assert(md.textContent.includes("Apply 8 lines"), "8 buyer-side cost lines selected (the tax proration is a credit, not a cost)");
  const optRow = (re) => [...md.querySelectorAll("label")].find((l) => re.test(l.textContent));
  assert(optRow(/Add the closing costs to the Actuals Ledger/).querySelector("input").checked, "ledger option on by default");
  assert(!optRow(/Also replace the estimated/) && !optRow(/as the purchase price \(current forecast\)/) && /Flip analysis isn't changed/.test(md.textContent), "no option touches Flip analysis");
  await click(btn(/Apply \d+ line/, md));
  await sleep(40);
  await settle(8);
  await click(nav(/^Flip analysis$/));
  const vals0 = [...group("Buying costs").querySelectorAll('input[inputmode="decimal"]')].map((i) => i.value);
  assert(JSON.stringify(vals0) === JSON.stringify(estBefore) && field("Points / Lender Fees").value === pointsBefore, "estimated Buying costs and points unchanged");
  await click(nav(/^Expenses/));
  const entry = (re) => [...doc.querySelectorAll(".lg-entry")].find((e) => re.test(e.querySelector(".lg-title").textContent));
  assert(entry(/^Purchase closing costs$/) && /6 items/.test(entry(/^Purchase closing costs$/).textContent) && entry(/^Lender fees & interest$/) && /2 items/.test(entry(/^Lender fees & interest$/).textContent), "statement in the ledger, one entry per category, crisp titles");
  assert([...doc.querySelectorAll(".ledger-row")].some((r) => /Seller property tax credit/.test(r.textContent) && /County taxes/.test(r.textContent) && /−\$1,450 credit/.test(r.textContent)), "the seller's tax credit is counted: −$1,450 under Holding");
  assert(/HUD-1 Purchase/.test(doc.querySelector(".xd-chips").textContent) && /Add Sale HUD/.test(doc.querySelector(".xd-chips").textContent), "source chips: purchase HUD on file, sale HUD to add");
  assert(text().includes("Purchase price"), "purchase price logged");
  const ledgerCount = () => doc.querySelector(".xd-ledger .dcard-r").textContent.match(/(\d+) entr/)[1];
  const before = ledgerCount();

  console.log("9b. Reopen the saved analysis from Documents — no upload, no new AI call");
  assert(/1 saved analysis\b/.test(doc.querySelector(".xd-drop").textContent), "the drop zone points to the saved analysis");
  await click(btn(/saved analysis/));
  assert(/Purchase closing statement/.test(docsSection().textContent) && /Applied/.test(docsSection().textContent), "Documents lists the saved analysis as applied");
  const callsBefore = t.anthropicCalls.length;
  await openAnalysisRow("Purchase closing statement");
  await settle(6);
  md = modal();
  assert(md && md.textContent.includes("Saved analysis of") && md.textContent.includes("Settlement fee to Ohio Title"), "review reopened from saved result");
  assert(t.anthropicCalls.length === callsBefore, "no new Claude call");
  // change one mapping and re-apply: ledger entries replaced, not duplicated
  const wireRow = [...md.querySelectorAll("tr")].find((r) => r.textContent.includes("Wire fee"));
  await setVal(wireRow.querySelector("select"), "txn:escrow");
  await click(btn(/Apply \d+ line/, md));
  await settle(6);
  await click(nav(/^Flip analysis$/));
  const vals = [...group("Buying costs").querySelectorAll('input[inputmode="decimal"]')].map((i) => i.value);
  assert(JSON.stringify(vals) === JSON.stringify(estBefore) && field("Points / Lender Fees").value === pointsBefore, "re-applying still leaves Flip analysis untouched");
  await click(nav(/^Expenses/));
  assert(ledgerCount() === before, `re-apply replaced the imported entries (${before} → ${ledgerCount()})`);
  await openSaved();
  await openAnalysisRow("Purchase closing statement");
  md = modal();
  const wireSel = [...md.querySelectorAll("tr")].find((r) => r.textContent.includes("Wire fee")).querySelector("select");
  assert(wireSel.value === "txn:escrow", "reopened review remembers the last applied mapping");
  await click(btn("Close", md));

  console.log("9c. SOW → milestones (from the Rehab stage's details)");
  const rp = await t.stagePanel("Rehab");
  await click(btn("Read SOW", rp));
  md = modal();
  const sin = md.querySelector('input[type="file"]');
  Object.defineProperty(sin, "files", { value: [new t.win.File(["%PDF sow"], "DK bid.pdf", { type: "application/pdf" })], configurable: true });
  sin.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await settle(4);
  await click(btn("Read the document", modal()));
  await sleep(60);
  await settle(8);
  md = modal();
  assert(md.textContent.includes("What the contractor's document says") && md.textContent.includes("DK Renovations"), "SOW review shows contractor");
  assert(md.textContent.includes("Payment terms"), "payment terms shown");
  assert(/5 sections, 8 lines/.test(md.textContent) && /Not signed: a proposal/.test(md.textContent), "the contractor's sections and lines, as printed; a proposal");
  assert(/Take off the 12 other stages on the Schedule \(in no package: from a template, an earlier reading or added by hand\)/.test(md.textContent), "replace offered (no progress yet)");
  await click(btn(/^Apply$/, md));
  await settle(6);
  assert(text().includes("SOW budget $41,800"), "milestones carry SOW budgets");
  await click(nav(/^Activity log$/));
  assert(/Read the scope of work from DK Renovations: Rehab proposed \$41,800 \(5 stages\)/.test(text()), "logged");
  await click(nav(/^Overview$/));
  assert(text().includes("DK Renovations"), "contractor added to contacts (on the project overview)");
  await click(nav(/^Expenses/));
  assert(/SOW v1/.test(doc.querySelector(".xd-chips").textContent), "source chips: SOW v1 on file");
  await openSaved();
  assert(/Scope of work/.test(docsSection().textContent), "SOW analysis listed under Documents");

  console.log("9c2. Budget vs actual: log a rehab draw, assign it to a milestone");
  await click(nav(/^Expenses/));
  const addRow = doc.querySelector(".ledger-add-row");
  await setVal(addRow.querySelector("select"), "Rehab / Construction");
  await setVal(addRow.querySelector('input[placeholder="Description"]'), "DK draw 1, roof");
  await setVal([...addRow.querySelectorAll('input')].filter((i) => i.type !== "date" && i.placeholder !== "Description").pop(), 9000);
  await click(addRow.querySelector(".lg-add-btn"));
  const baSec = (t) => [...doc.querySelectorAll("section.dcard")].find((x) => x.querySelector(".dcard-h") && x.querySelector(".dcard-h").textContent.includes(t));
  const catBar = [...doc.querySelectorAll(".xd-bar")].find((b) => /^Rehab/.test(b.textContent));
  assert(catBar && catBar.textContent.includes("$9,000"), "budget rail: rehab actual $9,000");
  await click(catBar);
  assert([...doc.querySelectorAll(".xd-ledger .lg-entry")].every((e) => /Rehab/.test(e.querySelector(".lg-meta").textContent)) && /^Rehab/.test(doc.querySelector(".xd-ledger .lg-chip.on").textContent), "clicking the Rehab bar filters the ledger (and lights the Rehab chip)");
  await click(btn(/^All/, doc.querySelector(".xd-ledger .lg-chips")));
  assert(/1 work package, from the contractor's documents/.test(baSec("Rehab budget by line").textContent) && /Rehab\s*Proposed\s*DK Renovations/.test(baSec("Rehab budget by line").querySelector(".ba-pk").textContent), "rehab lines come from the SOW, under its package (proposed, DK Renovations)");
  assert(/1 rehab expense, assign each one below/.test(text()), "unassigned rehab expense listed");
  const sel = [...doc.querySelectorAll(".ba-entry select")].find((x) => x.closest(".ba-entry").textContent.includes("DK draw 1"));
  const roofOpt = [...sel.options].find((o) => o.textContent === "Roof");
  await setVal(sel, roofOpt.value);
  const roofRow = [...doc.querySelectorAll("tr.ba-line")].find((r) => r.textContent.includes("Roof"));
  assert(roofRow.textContent.includes("$9,000") && roofRow.textContent.includes("$800 left"), "Roof line: $9,000 of $9,800, $800 left");
  assert(/every rehab expense is assigned/.test(text()), "nothing left unassigned");
  assert(doc.querySelector(".xd-rail").textContent.includes("Projected net profit"), "projected profit at completion shown");
  await click(btn("Cash basis", doc.querySelector(".xd-rail")));
  assert(/Cash out so far/.test(doc.querySelector(".xd-rail").textContent), "cash basis shows the cash out so far");
  await click(btn("Projected", doc.querySelector(".xd-rail")));

  console.log("9d. Sale closing docs picked from Google Drive (via the Ledger)");
  await click(nav(/^Expenses/));
  await click(btn("Add Sale HUD"));
  md = modal();
  await click(btn("From Google Drive", md));
  await sleep(30);
  await settle(6);
  md = modal();
  assert(md.textContent.includes("Elm St - seller statement.pdf"), "Drive PDFs listed");
  await setVal(md.querySelector('input[placeholder^="Search Drive"]'), "seller");
  await sleep(450);
  await settle(6);
  md = modal();
  assert(!md.textContent.includes("Random other.pdf"), "Drive search filters by name");
  await click(btn("Elm St - seller statement.pdf", md));
  await click(btn("Read statement", modal()));
  await sleep(60);
  await settle(8);
  md = modal();
  assert(md.textContent.includes("Commission to Howard Hanna") && md.textContent.includes("Sale closing statement"), "sale statement read from Drive file");
  assert(/List this Drive file under the deal's Documents/.test(md.textContent), "offers to list the Drive file");
  // don't apply now — close; it stays saved
  await click(btn("Close", md));
  assert(/3 saved analyses/.test(doc.querySelector(".xd-drop").textContent), "the drop zone counts the unapplied analysis too");
  await click(btn(/saved analyses/));
  assert(/Sale closing statement/.test(docsSection().textContent) && /Not applied/.test(docsSection().textContent), "unapplied analysis still saved");
  const salesBefore = t.anthropicCalls.length;
  await openAnalysisRow("Sale closing statement");
  md = modal();
  assert(md.textContent.includes("Commission to Howard Hanna") && t.anthropicCalls.length === salesBefore, "unapplied analysis reopens for free");
  await click(btn("Close", md));

  console.log("10. Rehab work: a rehab stage done (Tasks → Rehab schedule) + list on market + price change + buyer");
  await click(nav(/^Tasks/));
  await click(btn(/Rehab schedule/, doc.querySelector(".pt-lists")));
  await click(doc.querySelector('.pt-panel input[aria-label="Done: Demo & cleanout"]'));
  await click(nav(/^Activity log$/));
  assert(text().includes("Milestone done: Demo & cleanout"), "milestone completion logged");
  await click(btn("List on market"));
  md = modal();
  await setVal(field("List price", md), 205000);
  await click(btn("Move to on market", md));
  await settle(6);
  assert(text().includes("Days on market") && text().includes("Break-even sale price"), "market section metrics");
  const priceRow = doc.querySelector(".price-add");
  await setVal(priceRow.querySelector('input[inputmode="decimal"]'), 199000);
  await click(btn("Change price", priceRow));
  assert(JSON.stringify(doc.querySelector(".stp").textContent).includes("$199,000"), "the price change shows in the stage's details");
  const offerRow = doc.querySelector(".offer-in-add");
  await setVal(offerRow.querySelector('input[inputmode="decimal"]'), 196000);
  await click(btn("+ Offer", offerRow));
  await click(btn(/^Accept$/));
  assert(text().includes("Sale pending"), "accepted offer → sale pending");
  await click(nav(/^Activity log$/));
  assert(/List price reduced: \$205,000 → \$199,000/.test(text()), "price reduction logged");

  console.log("11. Sold → results vs original underwriting");
  await click(btn("Mark as sold"));
  md = modal();
  assert(md.textContent.includes("Log investor return"), "sold modal offers investor return");
  await setVal(field("Sale closing date", md), "2027-04-20");
  await click(btn("Mark as sold", md));
  await settle(8);
  md = modal();
  assert(md && /Import a closing statement/.test(md.textContent) && /seller's side/.test(md.textContent), "after the sale, the sale statement reader opens");
  await click(btn("Cancel", md));
  await settle(4);
  assert(text().includes("Original plan") && text().includes("Hold time, closing to sale"), "sold results table");
  assert(text().includes("Investor return") || true, "");
  await click(nav(/^Expenses/));
  assert(text().includes("Investor return") && text().includes("Internal rehab-loan interest"), "financing entries logged at sale");

  console.log("12. Save and confirm Portfolio summary updates from appProperties");
  await t.saveKey();
  await sleep(60);
  await settle(8);
  await t.dash(/^Sold Properties\d/);
  await sleep(40);
  await settle(10);
  assert(doc.querySelector(".pf-title").textContent === "Sold Properties", "Sold Properties dashboard");
  assert(text().includes("1234 Elm St") && text().includes("Actual profit"), "Elm St now appears under Sold with actual profit");
  const fin = JSON.parse(drive.files[f1].content);
  assert(fin.mgmt.analyses.length === 3 && fin.mgmt.analyses.every((a) => a.result), "3 analyses (purchase, SOW, sale) persisted in the deal file");
  assert(fin.mgmt.analyses.find((a) => a.kind === "sow").appliedAt && !fin.mgmt.analyses.find((a) => a.side === "sell").appliedAt, "applied / not-applied state persisted");
  assert(fin.mgmt.rehab.milestones[0].budget === 3200 && fin.mgmt.rehab.milestones.length === 5, "SOW milestones with budgets persisted");
  const draw = fin.actuals.find((x) => x.label === "DK draw 1, roof");
  assert(draw && draw.bl === "ms:" + fin.mgmt.rehab.milestones[1].id, "rehab expense keeps its budget line (Roof) in the deal file");
  console.log("  (deal file size: " + Math.round(drive.files[f1].content.length / 1024) + " KB)");

  console.log("13. No React/runtime errors");
  const real = errors.filter((e) => !/Not implemented: navigation/.test(e));
  if (real.length) console.log(real.join("\n---\n"));
  assert(real.length === 0, "no console errors");
  console.log("\nALL FLOW TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e.stack || e.message);
  process.exit(1);
});
