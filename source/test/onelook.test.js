// v155: the phone, one look on every screen, and print. The deal's header (one main button, the save that takes care
// of itself), what's paid next, numbers with their separators, waivers and documents by name, the printed pages, and
// on a phone: the deals as cards, the schedule as a list, Expenses from the add button and the list.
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
const us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const A = "12 Look Ave, Indianapolis, IN 46205";
const pay = (id, pk, amount, o) => ({ id, pk, party: "yc", amount, note: "", planned: "", through: "", final: false, paidOn: "", subs: [], ...o });
const deal = (extra) => ({
  address: A, sqft: 1300, yearBuilt: 1920, holdMonths: 5, arv: 375000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 100000, pm: { type: "flat", val: 5000 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAmount: 29000, investorAuto: true, investorRate: 0.09, analysisDate: day(-40),
  taxAnnual: 2400, insMonthly: 120, utilGas: 75, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: { ...txn(), realtor: { on: true, val: 6 } }, stage: "rehab",
  actuals: [
    { id: 1, cat: "Acquisition", label: "Purchase price", amount: 145000, date: day(-20), tag: "purchase_price", files: [] },
    { id: 2, cat: "Rehab / Construction", label: "Windows, balance due", amount: 1945.5, date: day(-2), unpaid: true, files: [{ type: "drive_file", driveFileId: "rc1", name: "scan0001.pdf", mimeType: "application/pdf" }] },
  ],
  mgmt: {
    closing: { date: day(-20), price: 145000 },
    rehab: {
      startDate: day(-14), targetEnd: "", endDate: "", groups: [],
      milestones: [
        { id: "m1", label: "Demolition", budget: 20000, status: "done", days: 5, doneAt: day(-8) + "T12:00:00Z", pk: "ph" },
        { id: "m2", label: "Drywall", budget: 30000, status: "todo", days: 5, pk: "ph" },
        { id: "m3", label: "Kitchen", budget: 50000, status: "todo", days: 5, pk: "ph" },
      ],
      packages: [
        { id: "ph", name: "House renovation", kind: "work", status: "signed", amount: 90000, who: { company: "Blue Door Remodels LLC" } },
        { id: "pg", name: "Detached garage", kind: "work", status: "signed", amount: 10000, who: { company: "Blue Door Remodels LLC" }, after: "ph" },
      ],
    },
    docs: [{ id: "d1", type: "link", url: "https://example.com/x", name: "Doc 17", kind: "Purchase contract", date: day(-21) }],
    contacts: [{ id: "c1", role: "Contractor", name: "Marco Fuentes", company: "Blue Door Remodels LLC", phone: "", email: "" }],
    log: [],
    liens: {
      owner: "Kappa Flips LLC", threshold: 1000, signer: null, parties: [{ id: "yc", role: "contractor", company: "Blue Door Remodels LLC", name: "Marco Fuentes", email: "yc@example.com", phone: "", trade: "" }],
      payments: [pay("h1", "ph", 30000, { planned: day(-10), paidOn: day(-10) }), pay("h2", "ph", 60000, { note: "Drywall and kitchen", planned: day(3), final: true }), pay("g1", "pg", 10000, { planned: day(60), final: true })],
      waivers: [
        { id: "w1", key: "cp|yc|h1", kind: "cp", party: "yc", payment: "h1", about: "h1", amount: 30000, through: day(-10), pk: "ph", status: "complete", via: "paper", sentAt: day(-12) + "T10:16:12Z", signedAt: day(-11) + "T15:20:04Z", file: { driveFileId: "lw1", name: `${A} — lien waiver — Blue Door Remodels LLC — Conditional $30,000.pdf`, mimeType: "application/pdf" } },
        { id: "w2", key: "up|yc|h1", kind: "up", party: "yc", payment: "h1", about: "h1", amount: 30000, through: day(-10), pk: "ph", status: "complete", via: "paper", sentAt: day(-9) + "T10:16:12Z", signedAt: day(-8) + "T15:20:04Z", file: { driveFileId: "lw2", name: `${A} — lien waiver — Blue Door Remodels LLC — Unconditional $30,000.pdf`, mimeType: "application/pdf" } },
      ],
    },
    ...extra,
  },
});

(async () => {
  const drive = makeDrive();
  const fid = drive.add(A + ".json", deal());
  let t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  let { doc: d, win, click, btn, setVal, field, settle, sleep, nav } = t;
  const saved = () => JSON.parse(drive.files[fid].content);
  const wait = async () => {
    await sleep(40);
    await settle(8);
  };
  const connect = async () => {
    await click(btn("Connect Google", d.querySelector(".pf-empty")));
    await sleep(80);
    await settle(14);
  };
  const save = async () => {
    await t.saveKey();
    await wait();
  };
  await connect();
  await click(nav(/^Active projects/));
  await click(d.querySelector("tr.dt-row"));
  await wait();

  console.log("1. The deal's header");
  await save(); // the fields a deal of today has are added to this bare one, once
  const acts = () => [...d.querySelectorAll(".dh-actions button")].map((b) => b.textContent.trim());
  assert(!acts().includes("Save deal") && /^All changes saved$/.test(d.querySelector(".dh-save").textContent.trim()), "a saved deal has no Save button: it saves itself");
  const go = [...d.querySelectorAll(".dh-actions .primary")];
  assert(go.length === 1 && /^List on market$/.test(go[0].textContent.trim()), "one filled button: the stage's next step");
  assert(/^Day \d+/.test(d.querySelector(".dh-context").textContent), "beside the stage's pill it doesn't say the stage again: " + d.querySelector(".dh-context").textContent);
  const more = () => [...d.querySelectorAll(".dh-menu .band-btn")].find((b) => /More/.test(b.textContent));
  await click(more());
  assert(/Move back to under contract/.test(d.querySelector(".dh-menu .menu").textContent) && /Mark dead/.test(d.querySelector(".dh-menu .menu").textContent), "More: the rest");
  d.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(3);
  assert(!d.querySelector(".dh-menu .menu"), "Esc closes it");
  await click(more());
  d.body.dispatchEvent(new win.MouseEvent("pointerdown", { bubbles: true }));
  await settle(3);
  assert(!d.querySelector(".dh-menu .menu"), "and so does a press anywhere else");

  console.log("2. What's paid next");
  const pays = () => [...d.querySelectorAll(".ov-pay")].map((x) => x.textContent);
  assert(pays().length === 4 && /^Project manager: installment 1The terms aren't agreed yet\$2,000about /.test(pays()[0]), "by date; one whose terms aren't agreed isn't late: " + pays()[0]);
  assert(/^Windows, balance dueA bill that isn't paid\$1,946was due /.test(pays()[1]), "a bill that isn't paid: " + pays()[1]);
  assert(/^Blue Door Remodels LLC, House renovation: payment 2 \(final\)Drywall and kitchen\$60,000/.test(pays()[2]) && pays()[2].endsWith(us(day(3))), "the contractor's next payment, by its package: " + pays()[2]);
  await click(btn(/more$/, d.querySelector(".ov-pays")));
  assert(pays().some((x) => /Detached garage: payment 1 \(final\)/.test(x)) && pays().some((x) => /^Project manager: installment 3/.test(x)) && pays().some((x) => /^Loan payoff/.test(x)) && !pays().some((x) => /payment 1Drywall|h1/.test(x)), "the other package, the project manager and the loan; what was paid isn't there");
  assert(/^\$63,946 to pay by /.test(d.querySelector(".ov-pay-sum").textContent), "what the next 30 days need: " + d.querySelector(".ov-pay-sum").textContent);
  await click(d.querySelectorAll(".ov-pay")[2]);
  assert(d.querySelector(".lw"), "a contractor's payment opens Lien waivers");

  console.log("3. Numbers");
  await click(nav(/^Flip analysis$/));
  const arv = () => field("After repair value (ARV)");
  assert(arv().value === "375,000" && field("Year built").value === "1920", "an amount has its separators, a year doesn't");
  arv().focus();
  await settle(3);
  assert(arv().value === "375000", "while it's typed it's plain");
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(arv(), "$380,500");
  arv().dispatchEvent(new win.Event("input", { bubbles: true }));
  await settle(3);
  arv().dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  await settle(3);
  arv().blur();
  await settle(3);
  assert(arv().value === "381,500", "a pasted $380,500 is read, and ↑ adds a step: " + arv().value);
  await save();
  assert(saved().arv === 381500, "saved as a number");
  assert(!d.querySelector(".uw-basics-head button"), "one Investor brief button, in the header");

  console.log("4. Documents by name");
  await click(nav(/^Documents/));
  const tile = (re) => [...d.querySelectorAll(".dtile")].find((x) => re.test(x.textContent));
  const lw = [...d.querySelectorAll(".dtile")].filter((x) => /waiver/.test(x.textContent)).map((x) => [...x.querySelectorAll(".dtile-name,.dtile-meta")].map((y) => y.textContent).join(" | "));
  assert(lw[0] === `Conditional waiver, $30,000 | Payment 1, signed ${us(day(-11))} | Blue Door Remodels LLC` && lw[1] === `Unconditional waiver, $30,000 | Payment 1, signed ${us(day(-8))} | Blue Door Remodels LLC`, "each waiver says what it is: " + lw[0]);
  assert(!tile(/Conditional waiver/).querySelector(".dtile-more"), "and has nothing to rename");
  const rename = async (re, to) => {
    await click(tile(re).querySelector(".dtile-more"));
    const i = tile(re).querySelector(".dtile-menu input");
    await setVal(i, to);
    i.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true }));
    await settle(4);
  };
  await rename(/Doc 17/, "Purchase agreement");
  await rename(/scan0001/, "Window invoice.pdf");
  assert(tile(/Purchase agreement/) && tile(/Window invoice\.pdf/) && !tile(/Doc 17|scan0001/), "a document and a receipt, renamed");
  await save();
  const s = saved();
  assert(s.mgmt.docs[0].name === "Purchase agreement" && s.actuals[1].files[0].name === "Window invoice.pdf" && s.actuals[1].files[0].driveFileId === "rc1", "kept with the deal; the file in Drive is the same one");
  await click(btn(/^List$/, d.querySelector(".dsc-view")));
  await click(d.querySelector('[aria-label="Rename Purchase agreement"]'));
  const li = d.querySelector(".doc-ren");
  await setVal(li, "Contract");
  li.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true }));
  await wait();
  assert([...d.querySelectorAll(".doc-txt b")].some((x) => x.textContent === "Contract"), "in the list too");

  console.log("5. Print");
  const print = async () => {
    win.dispatchEvent(new win.Event("beforeprint"));
    const p = d.querySelector(".prt");
    const text = p ? p.textContent : "";
    const h = d.querySelector(".prt-head");
    const on = d.body.classList.contains("prt-on");
    const rows = p ? [...p.querySelectorAll("tr")].map((r) => [...r.children].map((c) => c.textContent).join("|")) : [];
    win.dispatchEvent(new win.Event("afterprint"));
    await settle(4);
    return { p: !!p, on, text, rows, head: h ? h.textContent : "" };
  };
  const today = us(day(0));
  let pr = await print();
  assert(!pr.p && new RegExp(`${A}Documents\\. Rehab, Day \\d+.*As of${today}`).test(pr.head), "a screen prints under a head: the address, the screen, the date");
  assert(!d.querySelector(".prt-head") && !d.body.classList.contains("prt-on"), "which isn't there otherwise");
  await click(nav(/^Flip analysis$/));
  pr = await print();
  assert(pr.on && new RegExp(`${A}Flip analysis\\.`).test(pr.head) && pr.rows.includes("After repair value (ARV)|$381,500") && pr.rows.includes("Realtor Fees|6% of the ARV|$22,890") && pr.rows.includes("Property taxes|$200|$1,000") && pr.rows.some((r) => /^Net profit\|/.test(r)), "the Flip analysis prints a page of its own, with every line");
  await click(nav(/^Expenses/));
  pr = await print();
  assert(pr.rows.some((r) => r.startsWith(us(day(-20)) + "|Purchase price|")) && pr.rows.some((r) => /Windows, balance dueNot paid yet\|.*\|Rehab\|\$1,945\.50$/.test(r)) && pr.rows.includes("|Total|||$146,945.50"), "Expenses print the ledger, line by line");
  await click(nav(/^Profit statement/));
  pr = await print();
  assert(pr.on && /Profit statement\. Projected/.test(pr.head) && pr.rows.some((r) => /^Net profit\|/.test(r) && /(over|under)$/.test(r)), "the Profit statement too: " + pr.rows[pr.rows.length - 1]);
  assert(/over|under|as planned/.test(d.querySelector(".ps-tot td:last-child").textContent) && !/[+−]/.test(d.querySelector(".ps-tot td:last-child").textContent), "and on the screen the difference is in words: " + d.querySelector(".ps-tot td:last-child").textContent);
  await click(nav(/^Overview$/));
  pr = await print();
  assert(/Project status\./.test(pr.head) && pr.rows.some((r) => /^Purchase closed\|/.test(r)) && pr.rows.some((r) => /payment 2 \(final\)\|Drywall and kitchen\|.*\|\$60,000$/.test(r)) && pr.rows.some((r) => /^Contractor\|Marco Fuentes, Blue Door Remodels LLC/.test(r)), "and the Overview: the project's status on a page");

  console.log("6. A new deal");
  await click(btn("New deal"));
  await settle(6);
  const st = d.querySelector(".dh-save");
  assert(st && /^Saves itself once it has an address$/.test(st.textContent.trim()), "an empty deal doesn't say All changes saved");

  console.log("7. On a phone");
  const drive2 = makeDrive();
  drive2.add(A + ".json", deal());
  t = await boot({ drive: drive2, settings: { clientId: "c", folderId: "f" }, phone: true });
  ({ doc: d, win, click, btn, setVal, field, settle, sleep, nav } = t);
  await connect();
  await click(nav(/^Active projects/));
  const card = d.querySelector(".dl-row");
  assert(card && !d.querySelector("tr.dt-row") && /12 Look Ave/.test(card.textContent) && /Rehab/.test(card.querySelector(".dl-pills").textContent) && /\$/.test(card.querySelector(".dl-amt").textContent), "a deal is a card, with its stage and its profit");
  await click(card);
  await wait();
  const dots = d.querySelector(".dh-menu.dots .band-btn");
  assert(d.querySelector(".dh-next") && /List on market/.test(d.querySelector(".dh-next").textContent) && dots && acts2().length === 2, "the header: the next step and one menu");
  function acts2() {
    return [...d.querySelectorAll(".dh-actions button")];
  }
  await click(dots);
  assert(/Investor brief/.test(d.querySelector(".dh-menu .menu").textContent) && /Download CSV/.test(d.querySelector(".dh-menu .menu").textContent) && /Mark dead/.test(d.querySelector(".dh-menu .menu").textContent), "everything else is in the menu");
  await click(nav(/^Schedule/));
  const rows = () => [...d.querySelectorAll(".gt-li")];
  assert(d.querySelector(".deal-head.dh-slim") && rows().length === 3 && !d.querySelector(".gt-scroll"), "the schedule is a list, under a header of one line");
  assert(/Demolition/.test(rows()[0].textContent) && /Done/.test(rows()[0].querySelector("em").textContent) && rows()[0].querySelector("input").checked && !rows()[1].querySelector("input").checked, "each stage with its dates and how it stands");
  await click(rows()[1].querySelector("input"));
  await settle(6);
  assert(rows()[1].querySelector("input").checked && /Done/.test(rows()[1].querySelector("em").textContent), "ticked: done");
  await click(rows()[2].querySelector(".gt-li-b"));
  assert(d.querySelector(".gt-panel") && d.querySelector(".gt-panel .gt-pin").value === "Kitchen", "a tap opens the stage");
  await click(d.querySelector(".gt-pback"));
  assert(!d.querySelector(".gt-panel"), "and one outside closes it");
  await click(btn(/Timeline/, d.querySelector(".gt-view")));
  assert(d.querySelectorAll(".gt-bar").length === 3 && d.querySelectorAll(".gt-h").length === 1, "the timeline keeps only the names beside the bars");
  await click(btn(/List/, d.querySelector(".gt-view")));
  await click(nav(/^Expenses/));
  const order = [...d.querySelectorAll(".xd-add, .xd-ledger, .kpi-strip, .xd-rail")].map((x) => (/xd-add|xd-ledger|kpi-strip|xd-rail/.exec(x.className) || [""])[0]).join(" ");
  assert(/^xd-add xd-ledger kpi-strip xd-rail$/.test(order) && !d.querySelector(".ledger-add-row") && !d.querySelector(".xd-drop"), "Expenses: two buttons, the ledger, then the numbers: " + order);
  await click(btn(/Add expense/));
  await setVal(d.querySelector('.ledger-add-row input[type="number"]'), "80");
  await setVal(d.querySelector('.ledger-add-row input[placeholder="Description"]'), "Lock box");
  await click(d.querySelector(".ledger-add-row .lg-add-btn"));
  assert(/Lock box/.test(d.querySelector(".xd-ledger").textContent) && /3 entries\$147,026/.test(d.querySelector(".xd-ledger .dcard-r").textContent), "added from there, with the total beside the title");
  await click(btn(/Read a document/));
  assert(d.querySelector(".xd-drop") && !d.querySelector(".ledger-add-row"), "or a document to read");

  console.log("8. The narrowest phones (360 px)");
  await click(btn(/^Position today/));
  const pos = [...d.querySelectorAll(".pos-tbl .pos-tr:not(.pos-th)")];
  const posOf = (re) => pos.find((r) => re.test(r.firstChild.textContent));
  assert(posOf(/^Acquisition/).querySelector('[data-l="Paid"]').textContent === "$145,000" && posOf(/^Acquisition/).querySelector('[data-l="Not paid yet"]').className === "nil", "Position today: each amount says what it is, and an empty one can step aside");
  assert(/Not paid yet/.test(posOf(/^Rehab/).querySelector(".owed").getAttribute("data-l")) && posOf(/^Total/).querySelectorAll("[data-l]").length === 3, "also what's owed, and the total's three parts");
  const fs = require("fs"), path = require("path");
  const head = fs.readFileSync(path.join(__dirname, "../head.html"), "utf8"), css = fs.readFileSync(path.join(__dirname, "../extra.css"), "utf8");
  assert(!/kappa-root\{padding/.test(head), "no margin around the whole page on a phone: it took 24 of the 360 pixels");
  const last = css.slice(css.lastIndexOf("a phone's screen from edge to edge"));
  assert(/\.ba-table tr\{display:grid/.test(last) && /\.lw-pay-sum\{grid-template-columns/.test(last) && /\.pm-who select\{width:100%/.test(last), "the rehab budget, the contractor's payments and the project manager's card have a layout for it");
  assert(!t.errors.filter((e) => !/act\(/.test(e)).length, "no errors: " + t.errors.slice(0, 2).join(" / "));
  console.log("ALL v155 LOOK TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
