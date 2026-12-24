// v87: two people on the same deal — saves merge instead of asking to overwrite, the other person's saves show up
// on their own, every save logs who changed what, and the Activity screen lists everything, newest first.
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
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(C);
vm.runInContext(code + ";this.__g={mergeDeal,dealChanges,logChanges,whoName,syncClashEntry,dirChanges,ledgerIndexEntry};", C);
const G = C.__g;
const J = (x) => JSON.parse(JSON.stringify(x));

console.log("1. Merging two saves");
const base = { arv: 200000, purchase: 100000, taxAnnual: 2000, actuals: [{ id: 1, label: "Permit", amount: 300 }, { id: 2, label: "Tools", amount: 90 }], mgmt: { log: [{ id: "l0", ts: "2026-11-01T10:00:00Z", text: "Opened" }], contacts: [{ id: "a", name: "Dan" }, { id: "b", name: "Lisa" }], rehab: { startDate: "2026-11-02", milestones: [{ id: "m1", label: "Demo", status: "todo" }, { id: "m2", label: "Drywall", status: "todo" }] } } };
let mine = J(base),
  theirs = J(base);
mine.arv = 210000;
mine.actuals.push({ id: 3, label: "Home Depot", amount: 412 });
mine.mgmt.rehab.milestones[0].status = "done";
mine.mgmt.log.unshift({ id: "lm", ts: "2026-11-03T10:00:00Z", text: "mine" });
theirs.purchase = 95000;
theirs.actuals.push({ id: 4, label: "Dumpster", amount: 650 });
theirs.mgmt.rehab.milestones[1].budget = 5000;
theirs.mgmt.contacts = theirs.mgmt.contacts.filter((c) => c.id !== "b");
theirs.mgmt.log.unshift({ id: "lt", ts: "2026-11-04T10:00:00Z", text: "theirs" });
let r = G.mergeDeal(base, mine, theirs);
assert(r.clashes.length === 0 && r.data.arv === 210000 && r.data.purchase === 95000, "different fields: each side's change kept");
assert(r.data.actuals.map((x) => x.id).join() === "1,2,4,3", "both sides' new expenses kept, theirs next to where they put it");
assert(r.data.mgmt.rehab.milestones[0].status === "done" && r.data.mgmt.rehab.milestones[1].budget === 5000, "the same list, different records: both edits");
assert(r.data.mgmt.contacts.map((c) => c.id).join() === "a", "a contact they removed (I didn't touch it): removed");
assert(r.data.mgmt.log.map((l) => l.id).join() === "lt,lm,l0", "the activity log merged, newest first");
mine = J(base);
theirs = J(base);
mine.mgmt.contacts[1].phone = "216-555-0100";
theirs.mgmt.contacts = theirs.mgmt.contacts.filter((c) => c.id !== "b");
mine.actuals = mine.actuals.filter((x) => x.id !== 2);
theirs.actuals[1].amount = 95;
r = G.mergeDeal(base, mine, theirs);
assert(r.data.mgmt.contacts.some((c) => c.id === "b" && c.phone === "216-555-0100") && r.data.actuals.some((x) => x.id === 2 && x.amount === 95), "removed on one side but edited on the other: the edit wins, nothing lost");
mine = J(base);
theirs = J(base);
mine.arv = 205000;
theirs.arv = 215000;
r = G.mergeDeal(base, mine, theirs);
assert(r.data.arv === 205000 && r.clashes.length === 1 && r.clashes[0].path.join() === "arv" && r.clashes[0].theirs === 215000, "the same value changed on both sides: the later save (mine) wins, reported");
const old = J(base);
delete old.taxAnnual;
r = G.mergeDeal(base, J(base), old);
assert(r.data.taxAnnual === 2000 && r.clashes.length === 0, "a value missing on one side (an older file) isn't a deletion");
const untag = J(base);
untag.mgmt.contacts[0].who = "x";
const untag2 = J(untag);
delete untag2.mgmt.contacts[0].who;
r = G.mergeDeal(untag, untag2, { ...J(untag), purchase: 1 });
assert(!("who" in r.data.mgmt.contacts[0]) && r.data.purchase === 1, "but a key removed from a record (untagging a document) stays removed");
r = G.mergeDeal(null, { ...J(base), arv: 1, actuals: [{ id: 9 }] }, { ...J(base), arv: 2, actuals: [{ id: 8 }] });
assert(r.data.arv === 1 && r.data.actuals.map((x) => x.id).sort().join() === "8,9", "no common version known: mine wins on values, both sides' records kept");

console.log("2. What a save changed, in words");
const a = { ...J(base), investorAuto: true, investorAmount: 0, stage: "rehab" };
const b = J(a);
b.arv = 225000;
b.investorAmount = 30000; // worked out automatically
b.actuals.push({ id: 5, label: "Paint", amount: 180 });
b.actuals = b.actuals.filter((x) => x.id !== 1);
b.mgmt.rehab.milestones[1].status = "done";
b.stage = "market";
const ch = G.dealChanges(a, b).map((c) => c.text);
assert(ch.includes("ARV: $200,000 → $225,000") && ch.includes("Stage: Rehab → On market") && !ch.some((t) => /Investor/.test(t)), "values with their old and new figures; the automatic investor amount isn't a change");
assert(ch.includes("Expenses: added Paint ($180)") && ch.includes("Expenses: removed Permit ($300)") && ch.includes("Rehab: Drywall done"), "records added, removed, a milestone done");
const me = { email: "arie@kappainv.com" };
let log = G.logChanges([], G.dealChanges(a, { ...a, arv: 210000 }), me, "2026-11-29T10:00:00Z");
log = G.logChanges(log, G.dealChanges({ ...a, arv: 210000 }, { ...a, arv: 215000, actuals: [...a.actuals, { id: 6, label: "Paint", amount: 18 }] }), me, "2026-11-29T10:02:00Z");
log = G.logChanges(log, G.dealChanges({ ...a, arv: 215000, actuals: [...a.actuals, { id: 6, label: "Paint", amount: 18 }] }, { ...a, arv: 215000, actuals: [...a.actuals, { id: 6, label: "Paint", amount: 180 }] }), me, "2026-11-29T10:03:00Z");
assert(log.length === 1 && log[0].changes.map((c) => c.text).join(" | ") === "ARV: $200,000 → $215,000 | Expenses: added Paint ($180)" && log[0].ts === "2026-11-29T10:00:00Z" && log[0].upd === "2026-11-29T10:03:00Z", "one editing session: a value typed in steps shows first → last; an expense added then edited shows as added, as it is now");
log = G.logChanges(log, G.dealChanges({ ...a, arv: 215000 }, { ...a, arv: 200000 }), me, "2026-11-29T10:04:00Z");
assert(log.length === 1 && !log[0].changes.some((c) => /ARV/.test(c.text)), "set back to what it was: off the list");
const l2 = G.logChanges(log, [{ k: "arv", text: "ARV: x", show: "arv", from: 1, to: 2 }], { email: "ofer@kappainv.com" }, "2026-11-29T10:05:00Z");
const l3 = G.logChanges(log, [{ k: "x", text: "Closing updated" }], me, "2026-11-29T10:30:00Z");
assert(l2.length === 2 && l2[0].by === "ofer@kappainv.com" && l3.length === 2, "another person, or 10 minutes later: a new entry");
const added = G.logChanges([], [{ k: "actuals:7", op: "add", label: "Expenses", desc: "Tile ($40)", text: "Expenses: added Tile ($40)" }], me, "2026-11-29T11:00:00Z");
assert(G.logChanges(added, [{ k: "actuals:7", op: "del", label: "Expenses", desc: "Tile ($40)", text: "Expenses: removed Tile ($40)" }], me, "2026-11-29T11:01:00Z").length === 0, "added then removed in the same session: nothing to log");
assert(G.whoName("ofer@kappainv.com") === "Ofer" && G.whoName("arie@kappainv.com", { "arie@kappainv.com": "Arie Bitton" }) === "Arie" && G.whoName("") === "Someone", "names: from Drive, else the start of the email");
const ce = G.syncClashEntry([{ path: ["arv"], mine: 205000, theirs: 215000 }], "ofer@kappainv.com", me, {});
assert(ce.kind === "clash" && ce.text === "Saved at the same time as Ofer. ARV: Ofer had $215,000, Arie's $205,000 kept", "a clash in words");
const dc = G.dirChanges([{ id: "d", name: "Dan", phone: "1", docs: [{ id: "x", kind: "Insurance certificate", name: "coi.pdf", expires: "2026-12-01" }] }], [{ id: "d", name: "Dan", phone: "2", docs: [{ id: "x", kind: "Insurance certificate", name: "coi.pdf", expires: "2027-12-01" }, { id: "y", kind: "W-9", name: "w9.pdf" }] }, { id: "n", name: "Nina" }]).map((c) => c.text);
assert(dc.includes("Team contacts: added Nina") && dc.includes("Dan: phone updated") && dc.includes("Dan: added W-9 (w9.pdf)") && dc.some((t) => /^Dan: Insurance certificate expires 12\/01\/2027$/.test(t)), "team contacts: added, a field, a document, an expiry date");
assert(Array.isArray(G.ledgerIndexEntry({ mgmt: { log: [{ id: "q", ts: "t", text: "x" }] } }, "t", "x.json").g), "the index keeps each deal's log");

// ---------- the app, as Arie, with Ofer saving the same deal ----------
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const txn = () => {
  const o = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (o[k] = { on: false, val: 0 }));
  return o;
};
const deal = (address, stage, log, extra) => ({
  address, sqft: 1200, holdMonths: 5, arv: 240000, yearBuilt: 1950, purchase: 110000, repairs: [], useRepairBuilder: false, manualRepair: 40000,
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAmount: 0, investorAuto: true, investorRate: 0.09,
  analysisDate: day(-60), taxAnnual: 2400, insMonthly: 100, utilGas: 50, utilWater: 50, utilElec: 50, hoaMonthly: 0, miscHold: 0,
  buyTxn: txn(), sellTxn: txn(), actualSale: 0, stage, uwBaseline: null, actuals: [],
  mgmt: { closing: { date: day(-40), price: 110000 }, rehab: { startDate: day(-30), milestones: [{ id: "m1", label: "Demo", status: "done" }, { id: "m2", label: "Drywall", status: "todo" }] }, contacts: [], log },
  ...(extra || {}),
});
const OFER = "partner@kappainv.com";
(async () => {
  const drive = makeDrive();
  // the team contacts know Dan; Pine has him from before the link (no dirId, older phone): opening Pine links him
  // to the team's card on its own (the same name and company), and that isn't anybody's edit
  drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [{ id: "dk", role: "Contractor", name: "Dan Kowalski", company: "DK Renovations", phone: "216-555-0142", email: "dan@dkreno.com", docs: [] }] });
  const pine = drive.add("18 Pine St, Cleveland, OH 44102.json", deal("18 Pine St, Cleveland, OH 44102", "rehab", []));
  {
    const v = JSON.parse(drive.files[pine].content);
    v.mgmt.contacts = [{ id: "c1", role: "Contractor", name: "Dan Kowalski", company: "DK Renovations", phone: "216-555-0100", email: "dan@dkreno.com" }];
    drive.files[pine].content = JSON.stringify(v);
  }
  drive.add("5 Elm St, Cleveland, OH 44105.json", deal("5 Elm St, Cleveland, OH 44105", "market", [{ id: "e1", ts: new Date(Date.now() - 86400000 * 45).toISOString(), by: OFER, text: "Listed at $250,000", auto: true }]));
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc: d, win, click, btn, setVal, settle, sleep, nav } = t;
  win.confirm = () => true;
  const file = () => JSON.parse(drive.files[pine].content);
  const wait = async (ms = 1900) => {
    await sleep(ms);
    await settle(10);
  };
  const field = (re) => [...d.querySelectorAll("label")].find((l) => re.test(l.textContent) && l.querySelector('input[inputmode="decimal"]')).querySelector("input");
  const toast = () => [...d.querySelectorAll(".toast")].map((x) => x.textContent).join(" ");
  // Ofer saves the deal: his version of the file, with Drive saying he saved it
  const ofer = (fn) => {
    const v = JSON.parse(drive.files[pine].content);
    fn(v);
    drive.files[pine].content = JSON.stringify(v);
    drive.touch(pine, "Ofer Cohen");
  };

  console.log("3. Arie edits: the log says what changed");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await wait(80);
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("18 Pine St")));
  await wait(80);
  await click(nav(/^Flip analysis$/));
  await setVal(field(/After repair value/), "250000");
  await wait();
  let f = file();

  assert(f.arv === 250000 && f.mgmt.log[0].kind === "edit" && f.mgmt.log[0].by === "arie@kappainv.com" && f.mgmt.log[0].text === "ARV: $240,000 → $250,000", "saved, and logged: ARV $240,000 → $250,000, by Arie");
  assert(f.mgmt.log.length === 2, "only what changed (opening an older deal doesn't log its defaults), and the contact below");
  assert(f.mgmt.contacts[0].dirId === "dk" && f.mgmt.contacts[0].phone === "216-555-0142" && !f.mgmt.log[0].changes.some((c) => /^contacts/.test(c.k)), "Dan linked to the team's card with its phone, not logged as an edit");
  assert(f.mgmt.log[1].text === "From the team's contacts: Dan Kowalski's phone (was 216-555-0100)", "but the log says it changed, and what it was (v150)");
  await setVal(field(/After repair value/), "255000");
  await wait();
  f = file();
  assert(f.mgmt.log.length === 2 && f.mgmt.log[0].text === "ARV: $240,000 → $255,000", "typed again in the same session: one line, first → last");

  console.log("4. Ofer saves meanwhile: merged, no window");
  ofer((v) => {
    v.purchase = 120000;
    v.actuals = [...(v.actuals || []), { id: 777, cat: "Rehab / Construction", label: "Dumpster", amount: 650, date: day(0), files: [] }];
    v.mgmt.log = [{ id: "o1", ts: new Date().toISOString(), by: OFER, text: "Renegotiated the price to $120,000" }, ...v.mgmt.log];
  });
  await setVal(field(/Hold time/), "6");
  await wait();
  f = file();
  assert(!t.modal() && f.holdMonths === 6 && f.purchase === 120000 && f.actuals.some((x) => x.id === 777) && f.mgmt.log.some((l) => l.id === "o1"), "no window: my hold time and Ofer's price, expense and note are all saved");

  assert(field(/Purchase price/).value === "120,000" && /Merged with Ofer's changes/.test(toast()), "his price shows here, with a note that his changes were merged");

  console.log("5. Both changed the ARV at once: the later save wins, logged");
  ofer((v) => {
    v.arv = 260000;
  });
  await setVal(field(/After repair value/), "258000");
  await wait();
  f = file();
  const clash = f.mgmt.log.find((l) => l.kind === "clash");
  assert(f.arv === 258000 && clash && clash.text === "Saved at the same time as Ofer. ARV: Ofer had $260,000, Arie's $258,000 kept", "mine (the later save) stays; the log keeps Ofer's figure");

  console.log("6. Ofer saves while Arie only looks: it shows up on its own");
  [field(/Hold time/), field(/After repair value/)].forEach((i) => i.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true })));
  await settle(3);
  ofer((v) => {
    v.holdMonths = 7;
    v.mgmt.log = [{ id: "o2", ts: new Date().toISOString(), by: OFER, text: "Contractor needs one more month" }, ...v.mgmt.log];
  });
  const n0 = drive.calls.length;
  win.dispatchEvent(new win.Event("focus"));
  await wait(80);
  assert(field(/Hold time/).value === "7" && /Ofer updated this deal: Contractor needs one more month/.test(toast()), "his hold time, and a note saying so");
  await wait();
  assert(file().holdMonths === 7 && file().mgmt.log[0].id === "o2" && !drive.calls.slice(n0).some((c) => /PATCH/i.test(String(c.method || ""))), "nothing written back");

  console.log("7. Team contacts are logged too");
  await t.dash(/^Contacts/);
  await wait(80);
  await click(btn(/Add contact/));
  await setVal(d.querySelector('.ct-new [aria-label="Name"]'), "Nina Reyes");
  await setVal(d.querySelector('.ct-new [aria-label="Role"]'), "Inspector");
  await click(btn("Save contact", d.querySelector(".ct-new")));
  await wait(80);
  const dir = JSON.parse(Object.values(drive.files).find((x) => x.name === "Deal Breaker contacts.json").content);
  assert(dir.log[0].text === "Team contacts: added Nina Reyes" && dir.log[0].by === "arie@kappainv.com", "the contacts file keeps its own log");

  console.log("8. The Activity screen");
  await click(nav(/^Activity/));
  await wait(200);
  const rows = () => [...d.querySelectorAll(".ac-row")];
  const txt = (r) => r.querySelector(".ac-line").textContent;
  assert(rows().length === 6 && /Team contacts: added Nina Reyes/.test(txt(rows()[0])) && /Team contacts/.test(rows()[0].querySelector(".ac-proj-b").textContent), "newest first: the contact just added, on top");
  const all = rows().map(txt).join(" || ");
  assert(/Contractor needs one more month/.test(all) && /Renegotiated the price/.test(all) && /ARV: \$240,000 → \$258,000, and 1 more change/.test(all) && /^Ofer/.test(rows()[1].querySelector(".ac-line b").textContent) && !/Listed at \$250,000/.test(all), "both people's entries on Pine (the last 30 days by default: Elm's older entry isn't shown)");
  const cr = rows().find((r) => r.classList.contains("clash"));
  assert(cr && /Saved at the same time/.test(cr.querySelector(".ac-tag.clash").textContent) && /^A/.test(cr.querySelector(".ac-av").textContent), "the clash is marked, by Arie");
  await click(btn(/^All$/, d.querySelector(".ac-bar")));
  assert(rows().map(txt).some((x) => /Listed at \$250,000/.test(x)), "All: Elm's older entry too");
  await click([...d.querySelectorAll(".ac-bar .lg-chip")].find((b) => /^Ofer/.test(b.textContent)));
  assert(rows().length >= 3 && rows().every((r) => /^Ofer/.test(r.querySelector(".ac-line b").textContent)), "only Ofer's");
  await setVal(d.querySelector(".ac-proj"), [...d.querySelectorAll(".ac-proj option")].find((o) => /5 Elm St/.test(o.textContent)).value);
  assert(rows().length === 1 && /Listed at/.test(txt(rows()[0])), "only Elm");
  await setVal(d.querySelector(".ac-proj"), "all");
  await click(btn(/Everyone/, d.querySelector(".ac-bar")));
  await setVal(d.querySelector('.ac-bar [aria-label="Search activity"]'), "one more month");
  assert(rows().length === 1 && /Contractor needs one more month/.test(txt(rows()[0])), "search");
  await setVal(d.querySelector('.ac-bar [aria-label="Search activity"]'), "");
  await click(rows().find((r) => /Contractor needs/.test(txt(r))).querySelector(".ac-proj-b"));
  await wait(80);
  assert(/18 Pine St/.test(d.querySelector(".crumbs").textContent), "a project opens from its row");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL SYNC TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
