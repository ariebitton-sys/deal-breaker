// v157: on the screens: stage moves back and forward, Back and refresh, uploads that fail, contacts, tasks and the log
// (group 6 of the full check). The rules themselves are in inorder.test.js.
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
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
const deal = (address, o = {}) => ({
  address, sqft: 1200, yearBuilt: 1950, holdMonths: 5, arv: 220000, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 40000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAuto: true, investorRate: 0.09, taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0,
  utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "analyzing", stageHistory: [], ...o,
});
const SET = { clientId: "c", folderId: "f" };
(async () => {
  const A = "12 Order St, Indianapolis, IN 46201",
    B = "34 Second Ave, Indianapolis, IN 46201",
    N = "56 Offer Rd, Indianapolis, IN 46201";
  const ut = (id, label) => ({ id, label, done: false, ut: id + ":buy" });
  const drive = makeDrive();
  const fA = drive.add(A + ".json", deal(A, {
    stage: "rehab", stageHistory: [{ stage: "rehab", date: day(-30), ts: day(-30) + "T10:00:00Z" }],
    mgmt: {
      contract: { date: day(-60), price: 100000, expectedClosing: day(-31), inspectionEnd: "", emd: 0 }, closing: { date: day(-30), price: 99000 },
      rehab: { startDate: day(-25), targetEnd: day(40), endDate: "", milestones: [{ id: "m1", label: "Demolition", status: "done", doneAt: day(-10) + "T10:00:00Z" }, { id: "m2", label: "Paint", status: "todo" }], groups: [] },
      std: { insurance: 1 }, checklists: { contract: [], rehab: [{ id: "r1", label: "Order dumpster", done: false }, { id: "r2", label: "Permits pulled", done: false }], market: [{ id: "k1", label: "Professional photos", done: false }] },
      offers: [{ id: "o1", date: day(-62), amount: 100000, status: "Accepted" }],
      financing: { lender: { kind: "lender", name: "Harbor Loans LLC", note: 80000, funded: 80000, start: day(-30), rate: 0.12, accrual: "full", dayCount: "365", maturity: day(-3), paidInterest: 0, fees: [] } },
    },
  }));
  const fB = drive.add(B + ".json", deal(B, {
    stage: "market", stageHistory: [{ stage: "market", date: day(-40), ts: day(-40) + "T10:00:00Z" }],
    mgmt: {
      contract: { date: day(-200), price: 100000, expectedClosing: day(-180), inspectionEnd: "", emd: 0 }, closing: { date: day(-180), price: 100000 }, rehab: { startDate: day(-170), targetEnd: day(-60), endDate: day(-45), milestones: [], groups: [] },
      listing: { date: day(-40), price: 215000, agent: "", prices: [{ date: day(-40), price: 215000 }], offers: [{ id: "b1", date: day(-20), amount: 210000, financing: "Cash", buyer: "Q", status: "Accepted" }] },
      buyer: { date: day(-20), price: 210000, expectedClosing: day(5), financing: "Cash", inspectionEnd: "" }, std: { insurance: 1 },
      checklists: { contract: [ut("g", "Gas Co: start gas in the LLC's name from the closing date"), ut("e", "Power Co: start electric in the LLC's name from the closing date")], rehab: [], market: [{ id: "p1", label: "Professional photos", done: false }] },
    },
  }));
  const fN = drive.add(N + ".json", deal(N, { mgmt: { offers: [{ id: "n1", date: day(-9), amount: 90000, status: "Rejected" }, { id: "n2", date: day(-2), amount: 94000, status: "Accepted" }, { id: "n3", date: day(-1), amount: 91000, status: "Withdrawn" }] } }));
  const dirF = drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [{ id: "k1", name: "Janey Hill", company: "Hill Homes", phone: "317-555-0100", email: "janey@example.com", role: "Wholesaler", roles: ["Wholesaler"] }, { id: "k2", name: "Alex Harbor", company: "Harbor Loans", phone: "", email: "alex@example.com", role: "Lender", roles: ["Lender"] }], log: [] });
  const t = await boot({ drive, settings: SET });
  t.win.__DB_RETRY = 0.004;
  const { win, doc, click, btn, nav, dash, modal, setVal, field, settle, sleep, stagePanel } = t;
  const wait = async (ms = 60) => (await sleep(ms), await settle(8));
  const saved = (id) => JSON.parse(drive.files[id].content);
  const save = async () => (await t.saveKey(), await wait());
  const row = (x) => [...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(x));
  const screen = () => (doc.querySelector(".sb-item.on, .sidebar [aria-current='page']") || {}).textContent || "";
  const back = async () => (win.history.back(), await wait(80));
  const more = async (re) => {
    await click([...doc.querySelectorAll(".deal-head button, .phead button, button")].find((b) => /^\s*More\s*$/.test(b.textContent)));
    await click(btn(re));
  };
  const check = (re, root) => [...(root || doc).querySelectorAll("label")].find((l) => re.test(l.textContent) && l.querySelector('input[type="checkbox"]'));
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait();

  console.log("1. Back to Under contract and forward again: nothing is lost");
  await click(row("12 Order St"));
  await wait();
  await more(/Move back to under contract/);
  await click(btn(/^Move back$/, modal()));
  await wait();
  await more(/Move back to analyzing/);
  assert(/100,000 offer stops being marked Accepted/.test(modal().textContent) && !check(/The contract fell through/, modal()).querySelector("input").checked, "from Under contract, moving back asks whether the contract fell through (not by default)");
  await click(btn(/^Cancel$/, modal()));
  await wait();
  await click(btn("Mark purchase closed"));
  let m = modal();
  assert(field("Actual closing date", m).value === day(-30) && field("Target completion", m).value === day(40) && check(/Work has already started/, m).querySelector("input").checked && field("Rehab started on", m).value === day(-25), "the window opens with the closing, the target and the start the deal has");
  assert(/99,000|99000/.test(field("Final purchase price", m).value), "and the final price");
  await setVal(field("Target completion", m), day(-40));
  assert(/The target completion \(.*\) is before the rehab's start/.test(modal().querySelector(".date-notes").textContent) && !btn(/^Move to rehab$/, modal()).disabled, "a target before the start is said in amber, and doesn't block");
  await setVal(field("Target completion", modal()), day(40));
  assert(!modal().querySelector(".date-notes"), "fixed: the note goes");
  if (check(/Next, read the purchase closing/, modal()).querySelector("input").checked) await click(check(/Next, read the purchase closing/, modal()).querySelector("input"));
  await click(btn(/^Move to rehab$/, modal()));
  await wait();
  await save();
  let s = saved(fA);
  assert(s.stage === "rehab" && s.mgmt.rehab.startDate === day(-25) && s.mgmt.rehab.targetEnd === day(40) && s.mgmt.offers[0].status === "Accepted", "saved: the rehab's start and target are as they were");

  console.log("2. Back closes what's open, and stays on the deal");
  assert(doc.querySelector(".stp"), "the stage's panel opened over the Overview");
  await back();
  assert(!doc.querySelector(".stp") && doc.querySelector(".ovs"), "Back: the panel closed, the deal is still here");
  await stagePanel("Rehab");
  await click(btn("Open the Schedule", doc.querySelector(".stp")));
  await wait(120);
  assert(!doc.querySelector(".stp") && doc.querySelector(".gt, .gt-grid, .sch"), "from the panel to the Schedule: it stays there");
  await back();
  assert(doc.querySelector(".ovs") && !doc.querySelector(".stp"), "and Back returns to the Overview");
  await more(/Mark dead|Mark as dead/);
  assert(modal(), "a window is open");
  await back();
  assert(!modal() && doc.querySelector(".ovs"), "Back closes a window too");
  await click(nav(/^Expenses/));
  await wait();

  console.log("3. A refresh comes back to the same screen");
  await wait(900);
  const ls = {};
  for (let i = 0; i < win.localStorage.length; i++) ls[win.localStorage.key(i)] = win.localStorage.getItem(win.localStorage.key(i));
  const t2 = await boot({ drive, settings: SET, localStorageInit: ls });
  await t2.settle(10);
  assert(/Expenses/.test([...t2.doc.querySelectorAll(".sidebar .on, .sidebar [aria-current]")].map((x) => x.textContent).join()) && t2.doc.querySelector(".crumbs").textContent.includes("12 Order St"), "Expenses again, not Flip analysis");
  t2.win.close();

  console.log("4. One line for one action, and Undo says so");
  await click(nav(/^Tasks/));
  await wait();
  const lists = () => [...doc.querySelectorAll(".pt-li")].map((b) => b.textContent);
  const n = (re) => Number(((lists().find((l) => re.test(l)) || "").match(/(\d+)$/) || [])[1] || 0);
  const total = Number(lists()[0].match(/(\d+)$/)[1]);
  assert(total === ["Under contract", "Rehab", "On market", "Rehab schedule", "Project manager", "Lien waivers", "Contractor's insurance"].reduce((x, k) => x + n(new RegExp("^" + k + "(\\d+ later)?\\d+$")), 0) && lists().some((l) => /^On market1 later$/.test(l)), "the lists add up to All open tasks: " + lists().join(", "));
  await click(doc.querySelector('[data-task="rehab:r1"] input[type="checkbox"]'));
  await save();
  s = saved(fA);
  const says = (re) => s.mgmt.log.filter((e) => re.test(e.text) || (e.changes || []).some((c) => re.test(c.text)));
  assert(says(/Order dumpster/).length === 1 && s.mgmt.log[0].text === "Task done: Order dumpster", "a ticked task is in the log once");
  await click(doc.querySelector('[data-act="app-undo"]'));
  await wait();
  await save();
  s = saved(fA);
  assert(!s.mgmt.checklists.rehab.find((x) => x.id === "r1").done && s.mgmt.log[0].text === "Undone: Task done: Order dumpster" && says(/Order dumpster/).length === 2, "undone: the task is open again, and the log says so");
  assert(says(/^(Closed on|Stage: )/).filter((e) => /Rehab/.test(e.text) || /^Closed/.test(e.text)).length <= 2, "the stage moves are there once each");

  console.log("5. On the market: an earlier buyer, open stages, one check for the utilities");
  await dash(/^Active projects/);
  await click(row("34 Second Ave"));
  await wait();
  await click(nav(/^Tasks/));
  await wait();
  const chk = doc.querySelector('[data-task="contract:uts"]');
  assert(chk && /Check that the utilities are in the LLC's name \(electric, gas\)/.test(chk.textContent) && !doc.querySelector('[data-task="contract:g"]'), "the utilities from the purchase are one check");
  await click(chk.querySelector("input"));
  await save();
  s = saved(fB);
  assert(s.mgmt.checklists.contract.every((x) => x.done) && s.mgmt.log.filter((e) => /utilities|Gas Co|Power Co/.test(JSON.stringify(e))).length === 1, "one tick marks both, with one line in the log");
  await click(nav(/^Overview/));
  await more(/Move back to rehab/);
  assert(check(/The rehab isn't finished: clear its completion date/, modal()).querySelector("input").checked, "back to the rehab: its completion date goes");
  await click(btn(/^Move back$/, modal()));
  await wait();
  await click(btn("List on market"));
  m = modal();
  assert(/listed before, on/.test(m.textContent) && field("List date", m).value === day(-40) && check(/Clear the earlier buyer/, m).querySelector("input").checked, "listing again: says it was listed before, and offers to clear the earlier buyer");
  await setVal(field("List date", m), day(0));
  await click(btn(/^Move to on market$/, modal()));
  await wait();
  await save();
  s = saved(fB);
  assert(!s.mgmt.buyer.date && s.mgmt.listing.offers[0].status === "Fell through" && s.mgmt.listing.date === day(0), "the buyer is cleared and the offer isn't Accepted any more");
  await back();
  assert(!/-\d+/.test([...doc.querySelectorAll(".kpi-tile, .pf-tile")].map((x) => x.textContent).join(" ").replace(/\$-?[\d,]+|−\$[\d,]+/g, "")), "no negative days on the market");

  console.log("6. Under contract at the accepted offer");
  await dash(/^Properties/);
  await click(row("56 Offer Rd"));
  await wait();
  await click(btn("Mark under contract"));
  assert(/94,000|94000/.test(field("Contract price", modal()).value) && /The price is the offer that was accepted/.test(modal().textContent), "the price is the accepted offer's, not the analysis's");
  await click(btn(/^Cancel$/, modal()));
  await wait();

  console.log("7. Three files, one refused: the other two get there");
  await dash(/^Active projects/);
  await click(row("12 Order St"));
  await wait();
  await click(nav(/^Documents/));
  await wait();
  let refuse = true;
  const realFetch = win.fetch;
  win.fetch = async (u, o) => {
    if (refuse && /\/upload\/drive\/v3\/files\?/.test(String(u)) && /second\.pdf/.test(Buffer.from(o.body).toString("latin1"))) return { ok: false, status: 403, json: async () => ({}) };
    return realFetch(u, o);
  };
  const fin = () => doc.querySelector('input[aria-label="Choose files to upload"]');
  const put = async (input, files) => {
    Object.defineProperty(input, "files", { value: files, configurable: true });
    input.dispatchEvent(new win.Event("change", { bubbles: true }));
    await wait(150);
  };
  await put(fin(), ["first invoice.pdf", "second.pdf", "Title commitment.pdf"].map((x) => new win.File(["%PDF " + x], x, { type: "application/pdf" })));
  const bar = () => doc.querySelector(".upf");
  assert(bar() && /2 of 3 files uploaded/.test(bar().textContent) && /Not uploaded: second\.pdf\. Google Drive refused it/.test(bar().textContent), "2 of 3, which one, and why; it stays on the screen");
  await save();
  assert(saved(fA).mgmt.docs.map((d) => d.kind).join() === "Invoice,Title", "the two are in their folders");
  refuse = false;
  await click(btn("Try again", bar()));
  await wait(120);
  await save();
  assert(!bar() && saved(fA).mgmt.docs.length === 3, "Try again sends only the one that was missing");
  await click(btn(/^List$/));
  await click([...doc.querySelectorAll(".pt-li")].find((b) => /^Permits/.test(b.textContent)));
  await click(btn(/^\s*Add link$/, doc.querySelector(".xd-files")));
  await setVal(doc.querySelector('.dsc-link input[placeholder="Drive, Docs or Dropbox link"]'), "docs.google.com/document/d/1");
  await setVal(doc.querySelector('.dsc-link input[placeholder="Purchase contract"]'), "City letter");
  assert(doc.querySelector('[aria-label="Folder for the link"]').value === "permits", "a link added inside a folder, in List view: that folder is chosen");
  await click(btn(/^Add link to Permits$/));
  await save();
  assert(saved(fA).mgmt.docs.find((d) => d.name === "City letter").kind === "Permit", "and it stays in it");

  console.log("8. Contacts: a look-alike, and two cards made one");
  await dash(/^Contacts/);
  await wait(150);
  await click(btn(/Add contact/));
  const inp = (l) => doc.querySelector(`.ct-form [aria-label="${l}"]`);
  await setVal(inp("Name"), "Janey H. Ross");
  await setVal(inp("Phone"), "+1 317 555 0100");
  await click(btn(/^Save contact$/));
  assert(/This looks like Janey Hill/.test(doc.querySelector(".ct-twin").textContent) && /the same phone/.test(doc.querySelector(".ct-twin").textContent) && saved(dirF).contacts.length === 2, "said before anything is saved");
  await click(btn(/^Add anyway$/));
  await wait();
  assert(saved(dirF).contacts.length === 3, "Add anyway adds it");
  await click([...doc.querySelectorAll(".ct-name")].find((b) => b.textContent === "Janey Hill"));
  await wait();
  await click(btn("Merge with…"));
  assert(doc.querySelector(".cmg select").value && /the same phone/.test(doc.querySelector(".cmg select").selectedOptions[0].textContent), "Merge with… opens on the look-alike");
  await click(btn(/^Merge$/, modal()));
  await wait();
  let cs = saved(dirF).contacts;
  assert(cs.length === 2 && cs.find((x) => x.id === "k1").was.length === 1 && (saved(dirF).log[0].changes || []).filter((c) => /Janey/.test(c.text)).map((c) => c.text).join("|") === "Team contacts: added Janey H. Ross|Team contacts: merged Janey H. Ross into Janey Hill", "one card is left, and the log says who was merged into whom");
  await click(doc.querySelector('[data-act="app-undo"]'));
  await wait();
  assert(saved(dirF).contacts.length === 3 && !saved(dirF).contacts.find((x) => x.id === "k1").was, "Undo brings both back");
  await back();
  await click([...doc.querySelectorAll(".ct-name")].find((b) => b.textContent === "Alex Harbor"));
  await wait();
  const loans = doc.querySelector('[data-sec="loans"]');
  assert(loans && /12 Order St/.test(loans.textContent) && /\$80,000/.test(loans.textContent) && /Past due since/.test(loans.textContent) && /Loans/.test(doc.querySelector(".kpi-strip").textContent), "the lender's page has the loan, past due, with its project");

  console.log("9. Someone else saved the card while its form was open");
  await click(btn(/^\s*Edit$/));
  drive.files[dirF].content = JSON.stringify({ ...saved(dirF), contacts: saved(dirF).contacts.map((x) => (x.id === "k2" ? { ...x, phone: "216-555-0177" } : x)) });
  drive.touch(dirF, "Ofer");
  await setVal(inp("Notes"), "Answers fast");
  await click(btn(/^Save contact$/));
  await wait();
  cs = saved(dirF).contacts.find((x) => x.id === "k2");
  assert(cs.phone === "216-555-0177" && cs.notes === "Answers fast", "their phone and my note are both there");

  console.log("10. The same house, typed another way");
  await dash(/^Properties/);
  await click(btn(/New deal/));
  await wait();
  await setVal(doc.querySelector('input[placeholder*="ddress"], .addr input, #addr'), "12 Order Street, Indianapolis, Indiana 46201");
  await wait(100);
  await save();
  assert(modal() && /already exists/.test(modal().textContent) && /written another way/.test(modal().textContent), "it isn't saved as a second deal: the existing one is offered");
  assert(Object.values(drive.files).filter((x) => /Order/.test(x.name)).length === 1, "no second file");
  await click(btn(/^Open the existing deal$/, modal()));
  await wait(150);
  assert(doc.querySelector(".crumbs").textContent.includes("12 Order St") && !/Street/.test(doc.querySelector(".crumbs").textContent), "the existing deal opens");

  console.log("11. When Drive doesn't answer");
  drive.slow = async (method, u) => {
    if (method === "PATCH" || /upload/.test(u)) throw new TypeError("Failed to fetch");
  };
  win.__DB_LIST_MS = 400; // the open dashboard reads the list again every so often
  await click(nav(/^Flip analysis/));
  await setVal(field("After repair value (ARV)"), 231000);
  await save();
  await wait(100);
  await click(doc.querySelector(".sidebar .sb-back"));
  await wait();
  await wait(2200); // the app tries by itself a moment after the last change
  const un = () => doc.querySelector(".tb-unsaved");
  assert(un() && /12 Order St/.test(un().textContent + un().title) && /Google Drive couldn't be reached/.test(un().title) && !/Drive update|Failed to fetch/.test(un().title), "on a dashboard: the deal that isn't saved is named, and why, in plain words");
  drive.slow = null;
  win.dispatchEvent(new win.Event("online"));
  await wait(2500);
  assert(!un() && saved(fA).arv === 231000, "the connection is back: it saves by itself, and the mark goes");
  drive.slow = async (method, u) => {
    if (method === "GET" && /drive\/v3\/files\?/.test(u)) throw new TypeError("Failed to fetch");
  };
  const list = () => doc.querySelector(".list-note");
  const until = async (f, ms = 6000) => {
    for (let i = 0; i < ms / 50 && !f(); i++) await wait(10);
    return f();
  };
  await until(list);
  assert(list() && /couldn't be reached|couldn't be read/i.test(list().textContent) && !/No deals in Drive yet/.test(t.text()), "the list couldn't be read: it says so, and the deals already read stay");
  drive.slow = null;
  await until(() => !list());
  assert(!list(), "it tries again by itself");

  const errs = t.errors.filter((e) => !/not implemented|act\(/i.test(e));
  assert(!errs.length, "no errors in the console" + (errs.length ? ": " + errs[0].slice(0, 300) : ""));
  console.log("\nAll good.");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
