// v150: nothing is lost, written over or put on another deal by itself.
// A page refresh keeps a typed investor amount; a deal is always saved to its own file; what finishes after another deal
// was opened goes to the deal it began in; a deal deleted meanwhile says so and can be restored; a document that isn't a
// closing statement changes nothing; a look-up, a template and the team's contacts keep what was set by hand.
// (The investor brief's link and text: brief.test.js. Contractor payments and their expenses: lien.test.js.)
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, createContext() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(C);
vm.runInContext(code + ";this.__g={investorLost,stmtHasLines,mergeUtilities,recheckMessage,gtApplyTemplate,gtRows,GT_TEMPLATES,syncDealContacts,ctSyncText,lwLikeEntry,lwEntryIs,dupDeals};", C);
const G = C.__g;
const J = (x) => JSON.parse(JSON.stringify(x));

console.log("1. An investor amount that a page refresh had replaced (v149 and before)");
const inv = (from, to, ts) => ({ id: "l" + from + to, ts: ts || "2026-12-08T09:19:39.789Z", text: "Investor amount", changes: [{ k: "investorAmount", from, to }] });
assert(J(G.investorLost(false, 1200, [{ text: "x" }, inv(54000, 1200)])).amount === 54000, "$1,200 over $54,000, in the log: $54,000 is what it was");
assert(!G.investorLost(true, 1200, [inv(54000, 1200)]) && !G.investorLost(false, 54000, [inv(54000, 1200)]) && !G.investorLost(false, 1200, [inv(1200, 30000), inv(54000, 1200)]) && !G.investorLost(false, 1200, []), "not when it's worked out by itself, when it's already right, when it was changed again since, or with nothing in the log");
assert(!G.investorLost(false, 1200, [inv(54000, 1200, "2027-02-01T10:00:00.000Z")]), "nor a $1,200 somebody typed after the older versions were gone");

console.log("2. A document with no statement lines isn't a closing statement");
assert(!G.stmtHasLines({ lines: [] }) && !G.stmtHasLines({ lines: [{ description: "Coverage A", amount: 100 }] }) && !G.stmtHasLines(null) && G.stmtHasLines({ lines: [{ description: "Title", buyer_debit: 400 }] }), "an insurance certificate has none; a HUD-1 has");

console.log("3. Looking the utilities up again keeps what was set by hand");
const U = (items) => ({ matched: "1 A ST", items });
const it = (type, name, more) => ({ type, name, id: name.toLowerCase().replace(/\W/g, ""), phone: "1", source: "map", account: "", alt: [], ...(more || {}) });
const old = U([it("electric", "AES Indiana", { confirmed: true, account: "4410-22" }), it("gas", "My Gas Co", { source: "manual", phone: "317-555-0100" }), it("water", "Citizens", { account: "W-9" }), it("sewer", "Old Sewer"), it("trash", "LRS")]);
const fresh = U([it("electric", "AES Indiana", { phone: "2" }), it("gas", "Citizens Gas"), it("water", "Another Water"), it("sewer", "New Sewer"), it("trash", "")]);
const mg = J(G.mergeUtilities(old, fresh));
const by = (k) => mg.u.items.find((x) => x.type === k);
assert(by("electric").account === "4410-22" && by("electric").confirmed && by("electric").phone === "2", "a confirmed provider and its account number stay; its phone is brought up to date");
assert(by("gas").name === "My Gas Co" && by("gas").phone === "317-555-0100" && by("gas").alt.includes("Citizens Gas"), "one typed by hand stays, and what the maps say goes under Also possible");
assert(by("water").name === "Citizens" && by("water").account === "W-9", "one with an account number stays");
assert(by("sewer").name === "New Sewer" && by("trash").name === "LRS" && mg.changed.length === 1, "the rest follow the maps; one the maps don't find this time isn't taken away");
const rm = G.recheckMessage(old, fresh, mg.kept, mg.changed, { contract: 0, rehab: 0, market: 0 });
assert(/^Checked again\. Kept as you set them: water, gas and electric/.test(rm) && /\(2 account numbers\)/.test(rm) && /is now New Sewer \(was Old Sewer\)/.test(rm), "it says what stayed and what changed: " + rm);

console.log("4. A schedule template doesn't take off the contractor's stages");
const reh = { milestones: [{ id: "a", label: "Plan it" }, { id: "k1", label: "Demolition", pk: "p1", budget: 9000 }, { id: "b", label: "Paint" }, { id: "k2", label: "Kitchen", pk: "p1", budget: 12000, after: ["b"] }], groups: [] };
const key = Object.keys(G.GT_TEMPLATES)[0];
const rep = J(G.gtApplyTemplate(reh, key, "replace"));
assert(rep.milestones.filter((x) => x.pk).length === 2 && !rep.milestones.some((x) => x.label === "Plan it" || x.label === "Paint") && rep.milestones.length === 2 + G.GT_TEMPLATES[key].tasks.length, "Replace: the two stages from the contractor's document stay, the planning tasks are swapped");
assert(J(rep.milestones.find((x) => x.id === "k2").after).join() === "k1", "a stage that waited for a task taken off waits for what that one waited for");

console.log("5. The team's contacts: only the same person, and it says what changed");
const dir = [{ id: "d1", name: "Sam Rivera", company: "Lakeside Realty", phone: "440", email: "sam@example.com" }, { id: "d2", name: "Dan Kowalski", company: "DK", phone: "216-2", email: "" }];
assert(!G.syncDealContacts([{ id: "c1", name: "Sam Rivera", company: "Rivera Builders", phone: "440", email: "sam@example.com" }], dir), "the contractor Rivera Builders doesn't become the agent at Lakeside Realty, though the email is the same");
const sy = J(G.syncDealContacts([{ id: "c2", name: "Dan Kowalski", company: "DK", phone: "216-1" }, { id: "c3", dirId: "d1", name: "Sam", company: "Lakeside", phone: "", email: "" }], dir));
assert(sy[0].phone === "216-2" && sy[0].dirId === "d2" && sy[1].name === "Sam Rivera", "the same person, or a contact linked to a card, takes its details");
assert(G.ctSyncText([{ id: "c2", name: "Dan Kowalski", company: "DK", phone: "216-1" }], [{ ...sy[0], id: "c2" }]) === "Dan Kowalski's phone (was 216-1)", "in words, for the activity log");

console.log("6. Is an expense this payment?");
const who = { name: "Dan Kowalski", company: "DK Renovations" };
assert(!G.lwLikeEntry([{ id: 1, amount: 9000, date: "2026-12-07", lwPay: "p1", label: "DK, payment 1" }], 9000, "2026-12-14"), "last week's payment, for the same amount, isn't this one");
const like = G.lwLikeEntry([{ id: 2, amount: 9000, date: "2026-12-12", label: "Check to DK Renovations" }], 9000, "2026-12-14");
assert(like && like.id === 2 && G.lwEntryIs(like, who) && !G.lwEntryIs({ label: "Windows" }, who), "a line typed by hand may be; it's his when it names him");

console.log("7. Two files with one address");
const dup = G.dupDeals([{ name: "1 A St, Mentor, OH.json" }, { name: "1 a st,  Mentor, OH.json" }, { name: "2 B St.json" }]);
assert(dup({ name: "1 A St, Mentor, OH.json" }) && !dup({ name: "2 B St.json" }), "the same address, however it's typed");

// ---------- in the app ----------
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
const deal = (address, stage, extra) => ({
  address, sqft: 1200, holdMonths: 5, arv: 240000, yearBuilt: 1950, purchase: 110000, repairs: [], useRepairBuilder: false, manualRepair: 40000,
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAmount: 0, investorAuto: true, investorRate: 0.09,
  analysisDate: "2026-11-01", taxAnnual: 2400, insMonthly: 100, utilGas: 50, utilWater: 50, utilElec: 50, hoaMonthly: 0, miscHold: 0,
  buyTxn: txn(), sellTxn: txn(), actualSale: 0, stage, uwBaseline: null, actuals: [], mgmt: { contacts: [], docs: [], log: [] }, ...(extra || {}),
});
const PINE = "18 Pine St, Cleveland, OH 44102",
  ELM = "5 Elm St, Cleveland, OH 44105",
  OAK = "77 Oak Rd, Mentor, OH 44060",
  FIR = "3 Fir Ln, Mentor, OH 44060";
(async () => {
  const drive = makeDrive();
  drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [{ id: "dk", role: "Contractor", name: "Dan Kowalski", company: "DK Renovations", phone: "216-555-0142", email: "dan@dk.com", docs: [] }] });
  const pine = drive.add(PINE + ".json", deal(PINE, "rehab", { investorAmount: 54000, investorAuto: false }));
  const elm = drive.add(ELM + ".json", deal(ELM, "analyzing", { purchase: 90000 }));
  const oak = drive.add(OAK + ".json", deal(OAK, "sold", { mgmt: { log: [], docs: [], contacts: [{ id: "c1", dirId: "dk", role: "Contractor", name: "Dan Kowalski", company: "DK Renovations", phone: "216-555-0100", email: "" }] } }));
  const fir = drive.add(FIR + ".json", deal(FIR, "analyzing"));
  const file = (id) => JSON.parse(drive.files[id].content);
  const settings = { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" };
  let reading = { document_type: "Certificate of Insurance", lines: [] };
  const anthropic = async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(reading) }], stop_reason: "end_turn" }) });
  const t = await boot({ drive, settings, anthropic });
  const { doc: d, win, click, btn, setVal, settle, sleep, nav, text } = t;
  const wait = async (ms = 60) => {
    await sleep(ms);
    await settle(10);
  };
  const saved = () => wait(1900);
  const rows = (re) => [...d.querySelectorAll("tr.dt-row")].filter((r) => re.test(r.textContent));
  const toast = () => [...d.querySelectorAll(".toast")].map((x) => x.textContent).join(" ");
  const head = () => (d.querySelector(".dh-save") || {}).textContent || "";
  const arv = () => t.field("After repair value (ARV)");
  const open = async (re, dash) => {
    await t.dash(dash || /^Overview\d/);
    await click(rows(re)[0]);
    await wait();
  };
  await click(btn("Connect Google"));
  await wait();

  console.log("8. Refreshing the page keeps a typed investor amount");
  await open(/18 Pine/);
  await click(nav(/^Flip analysis$/));
  await saved();
  const ls = Object.fromEntries([...Array(win.localStorage.length)].map((_, i) => [win.localStorage.key(i), win.localStorage.getItem(win.localStorage.key(i))]));
  const t2 = await boot({ drive, settings, localStorageInit: ls });
  await t2.sleep(1900); // the same browser: still connected, and the deal comes back from this browser's copy
  await t2.settle(10);
  assert(file(pine).investorAmount === 54000 && file(pine).investorAuto === false, "$54,000 before and after");
  t2.dom.window.close();
  {
    const x = file(pine);
    x.investorAmount = 1200;
    x.mgmt.log = [{ id: "bad", ts: "2026-12-08T09:19:39.789Z", by: "arie@kappainv.com", text: "Investor amount: $54,000 → $1,200", changes: [{ k: "investorAmount", from: 54000, to: 1200, text: "Investor amount: $54,000 → $1,200" }] }, ...(x.mgmt.log || [])];
    drive.files[pine].content = JSON.stringify(x);
    drive.touch(pine);
  }
  await open(/5 Elm/);
  await open(/18 Pine/);
  await saved();
  assert(file(pine).investorAmount === 54000 && file(pine).mgmt.log[0].text === "Investor amount put back to $54,000: a page refresh on 12/08/2026 had replaced it with $1,200", "one it had replaced comes back when the deal is opened, with a line in the log");

  console.log("9. While another deal is on its way, nothing goes into the one it replaces");
  await click(nav(/^Flip analysis$/));
  let go;
  let held = new Promise((r) => (go = r));
  drive.slow = async (m, url) => (new RegExp(elm).test(url) && m === "GET" ? held : null);
  await t.dash(/^Overview\d/);
  await click(rows(/5 Elm/)[0]);
  await wait(420);
  assert(d.querySelector(".opn.on") && /Opening 5 Elm St/.test(d.querySelector(".opn").textContent) && /Reading it from Google Drive/.test(d.querySelector(".opn").textContent), "the screen is covered and says which deal is opening");
  await click(btn(/^Cancel$/, d.querySelector(".opn")));
  go();
  await wait();
  assert(!d.querySelector(".opn") && !/5 Elm/.test((d.querySelector(".sb-project") || {}).textContent || ""), "Cancel: the deal on its way isn't opened");
  drive.slow = null;

  console.log("10. What finishes after another deal was opened goes to its own deal");
  await open(/18 Pine/);
  await click(nav(/^Documents$/));
  held = new Promise((r) => (go = r));
  drive.slow = async (m, url) => (m === "POST" && /\/upload\//.test(url) ? held : null);
  const fin = d.querySelector('.dsc input[type="file"]');
  Object.defineProperty(fin, "files", { value: [new win.File(["%PDF permit"], "Pine permit.pdf", { type: "application/pdf" })], configurable: true });
  fin.dispatchEvent(new win.Event("change", { bubbles: true }));
  await wait();
  await open(/5 Elm/);
  await click(nav(/^Documents$/));
  go();
  drive.slow = null;
  await wait(500);
  assert(/Saved to 18 Pine St/.test(toast()), "it says where the file went: " + toast());
  await saved();
  const docs = (id) => (file(id).mgmt.docs || []).map((x) => x.name).join();
  assert(docs(pine) === "Pine permit.pdf" && !docs(elm) && !/Pine permit/.test(d.querySelector(".dsc").textContent), "the permit is in 18 Pine's documents, not in the deal on screen");

  console.log("11. Two files with one address: each is saved to its own, and the lists mark them");
  const elm2 = drive.add(ELM + ".json", deal(ELM, "analyzing", { purchase: 95000, arv: 260000 }));
  await t.dash(/^Overview\d/);
  await click(btn(/Refresh/));
  await wait();
  assert(rows(/5 Elm/).length === 2 && rows(/5 Elm/).every((r) => /Same address twice/.test(r.textContent)) && !/Same address/.test(rows(/18 Pine/)[0].textContent), "both rows say Same address twice");
  await click(rows(/5 Elm/)[0]);
  await wait();
  await click(nav(/^Flip analysis$/));
  assert(arv().value === "260,000", "the newer one is open");
  await setVal(arv(), 261000);
  await saved();
  assert(file(elm2).arv === 261000 && file(elm).arv === 240000 && !/another deal/i.test(head()), "saved by itself to its own file; the other one isn't touched");

  console.log("12. A new deal at an address that's taken: keep both, or open the existing one");
  const n0 = Object.keys(drive.files).length;
  await t.dash(/^\+?\s*New deal/).catch(async () => click(btn(/New deal/)));
  await wait();
  await setVal(d.querySelector('input[placeholder="Property address"]'), PINE);
  await click(nav(/^Flip analysis$/));
  await setVal(t.field("Purchase price"), 100000);
  await wait(5600); // a new deal waits for a longer pause in typing
  assert(/another deal already has this address/.test(head()) && Object.keys(drive.files).length === n0 && file(pine).purchase === 110000, "it isn't saved over the existing deal, and says why");
  await click(btn("Save deal"));
  await wait();
  const m = t.modal();
  assert(/A deal with this address already exists/.test(m.textContent) && !/Overwrite/.test(m.textContent), "Save deal asks; writing over the other deal isn't offered");
  await click(btn(/^Keep both$/, m));
  await wait(200);
  const pines = Object.values(drive.files).filter((f) => f.name === PINE + ".json");
  assert(pines.length === 2 && file(pine).purchase === 110000 && pines.some((f) => JSON.parse(f.content).purchase === 100000), "Keep both: two files, the first one as it was");

  console.log("13. A deal deleted meanwhile says so; nothing is saved to the trash; Restore brings it back");
  await open(/3 Fir/);
  await click(nav(/^Flip analysis$/));
  const id = fir;
  drive.files[id].trashed = true;
  drive.touch(id, "Ofer");
  await setVal(arv(), 300000);
  await saved();
  const bar = () => d.querySelector(".gone");
  assert(bar() && /This deal was deleted/.test(bar().textContent) && /30 days/.test(bar().textContent) && /this deal was deleted/.test(head()) && file(id).arv !== 300000, "a notice on top, and the change isn't written into a file in the trash");
  await click(btn(/^Restore the deal$/, bar()));
  await wait(200);
  await saved();
  assert(!bar() && !drive.files[id].trashed && file(id).arv === 300000, "Restore the deal: out of the trash, with the last change saved");
  // gone for good
  await setVal(arv(), 301000);
  await saved();
  const gone = J(drive.files[id]);
  delete drive.files[id];
  await setVal(arv(), 302000);
  await saved();
  assert(bar() && /no longer in Google Drive/.test(bar().textContent) && ![...bar().querySelectorAll("button")].some((b) => /Restore/.test(b.textContent)), "deleted for good: there's nothing to restore");
  const before = Object.keys(drive.files).length;
  await click(btn(/^Save it as a new file$/, bar()));
  await wait(300);
  await saved();
  const back = Object.values(drive.files).filter((f) => f.name === gone.name);
  assert(!bar() && Object.keys(drive.files).length === before + 1 && back.length === 1 && JSON.parse(back[0].content).arv === 302000, "Save it as a new file: everything is kept");
  // deleting the one on screen
  await click(btn(/Search properties/));
  await wait();
  const row = [...d.querySelectorAll(".finder-row")].find((x) => /18 Pine/.test(x.textContent));
  assert(row && /Same address twice/.test(row.textContent), "the search marks a double address too");
  await click(row);
  await wait();
  const openId = drive.calls.filter((c) => /alt=media/.test(c.url)).pop().url.match(/files\/([^?]+)/)[1];
  await click(btn(/Search properties/));
  await wait();
  const mine = [...d.querySelectorAll(".finder-row")].filter((x) => /18 Pine/.test(x.textContent));
  await click(mine[0].querySelector('[aria-label="Delete deal"]'));
  await wait(200);
  if (!drive.files[openId].trashed) await click([...d.querySelectorAll(".finder-row")].find((x) => /18 Pine/.test(x.textContent)).querySelector('[aria-label="Delete deal"]'));
  await wait(200);
  assert(drive.files[openId].trashed && /You deleted this deal/.test((bar() || {}).textContent || ""), "deleting the deal on screen: it says so, and nothing more is saved to it");
  await click(btn(/^Close it$/, bar()));
  await wait();
  assert(!bar() && !d.querySelector(".uw-basics-grid"), "Close it: back to the lists");

  console.log("14. Another document in Import closing: nothing is saved or changed");
  const ash = drive.add("9 Ash Ct, Mentor, OH 44060.json", deal("9 Ash Ct, Mentor, OH 44060", "rehab", { actuals: [{ id: 5, cat: "Acquisition", label: "Closing costs from the purchase statement (10 items)", amount: 1445.15, date: "2026-11-18", tag: "stmt_buy", files: [] }], mgmt: { contacts: [], docs: [], log: [], closing: { date: "2026-11-18", price: 110000 } } }));
  await t.dash(/^Overview\d/);
  await click(btn(/Refresh/));
  await wait();
  await open(/9 Ash/);
  await click(nav(/^Expenses/));
  const dz = d.querySelector(".xd-drop input[type=file]");
  Object.defineProperty(dz, "files", { value: [new win.File(["%PDF-1.4"], "COI 2026.pdf", { type: "application/pdf" })], configurable: true });
  dz.dispatchEvent(new win.Event("change", { bubbles: true }));
  await wait();
  await click(btn(/^Purchase HUD-1/, d.querySelector(".xd-choose")));
  await wait(120);
  const md = t.modal();
  assert(/“COI 2026\.pdf” isn't a closing statement\./.test(md.textContent) && /Certificate of Insurance/.test(md.textContent) && ![...md.querySelectorAll("button")].some((b) => /^Apply/.test(b.textContent)), "it says what the file is, and there's nothing to apply");
  await saved();
  assert(file(ash).actuals.length === 1 && file(ash).actuals[0].amount === 1445.15, "the closing costs already in the ledger stay");
  [...md.querySelectorAll("button")].filter((b) => /^(Close|Cancel)$/.test(b.textContent.trim())).slice(0, 1).forEach((b) => b.click());
  await wait();

  console.log("15. A sold deal keeps its contacts as they were");
  await open(/77 Oak/, /^Sold/);
  await saved();
  assert(file(oak).mgmt.contacts[0].phone === "216-555-0100", "the team's newer phone number isn't put on it");
  if (t.errors.length) throw new Error("page errors: " + t.errors.slice(0, 3).join(" | "));

  console.log("\nALL SAFE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
