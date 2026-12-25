// v157: two people at once, files, contacts, tasks and the log (group 6 of the full check): the rules themselves. The
// screens are in moves.test.js.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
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

const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder, setTimeout, clearTimeout };
vm.createContext(C);
vm.runInContext(
  code +
    ";this.__g={mergeDeal,syncMerge,undoMerge,undoList,undoKeptText,driveSays,ctMatch,ctTwin,ctLooksLike,ctMerged,ctMergeIn,ctMergeAsks,ctEditOf,ctEdited,ctPatchIn,ctIs,ctCard,ctIdIs,dirChanges,syncDealContacts,lwCardOf,telNumber,guessKindOf,docFolderOf,docFolderFor,exifTaken,videoTaken,takenOf,photoNameDate,dateNotes,logTells,logUntold,logTidy,dealTasks,contactLinksOf,emptyMgmt,mergeMgmt,buyerNow,summarizeDeal,attentionFor,acKind,taskIndexEntry}",
  C,
);
const G = C.__g;
const J = (x) => JSON.parse(JSON.stringify(x));

(async () => {
  console.log("1. Two people at once: every list is merged record by record");
  const rep = (label, qty, price) => ({ group: "Interior", label, qty, price });
  const D = (o) => ({ address: "12 Order St, Indianapolis, IN 46201", arv: 200000, repairs: [rep("Kitchen", 1, 5000), rep("Paint", 1, 2000)], actuals: [], ...o, mgmt: { log: [], contacts: [], listing: { date: "", price: 0, agent: "", prices: [], offers: [] }, ...(o && o.mgmt) } });
  const b0 = D();
  const mine = D({ repairs: [rep("Kitchen", 1, 6000), rep("Paint", 1, 2000)] });
  const theirs = D({ repairs: [rep("Kitchen", 1, 5000), rep("Paint", 1, 2500), rep("Roof", 1, 9000)] });
  const m1 = G.mergeDeal(b0, mine, theirs);
  assert(m1.data.repairs.map((r) => r.label + r.price).join() === "Kitchen6000,Paint2500,Roof9000" && !m1.clashes.length, "the rehab estimate: my line, their line and the one they added");
  const m2 = G.mergeDeal(b0, mine, D({ repairs: [rep("Kitchen", 1, 7000), rep("Paint", 1, 2000)] }));
  assert(m2.data.repairs[0].price === 6000 && m2.clashes.length === 1, "the same line by both: one clash, on that line's price");
  const f = (id) => ({ type: "drive_file", driveFileId: id, name: id + ".jpg" });
  const e = (files) => D({ actuals: [{ id: 7, label: "Windows", amount: 100, cat: "Other", files }] });
  assert(G.mergeDeal(e([f("a")]), e([f("a"), f("b")]), e([f("a"), f("c")])).data.actuals[0].files.map((x) => x.driveFileId).sort().join() === "a,b,c", "two receipts added to one expense at once: both stay");
  const L = (prices) => D({ mgmt: { listing: { date: "", price: 0, agent: "", prices, offers: [] } } });
  assert(G.mergeDeal(L([{ date: "2026-10-01", price: 200 }]), L([{ date: "2026-10-01", price: 200 }, { date: "2026-10-09", price: 190 }]), L([{ date: "2026-10-01", price: 200 }, { date: "2026-10-12", price: 185 }])).data.mgmt.listing.prices.length === 3, "two price changes: both stay");
  const R = (roles) => D({ mgmt: { contacts: [{ id: "c1", name: "Pat Lane", roles, role: roles[0] }] } });
  assert(G.mergeDeal(R(["Contractor"]), R(["Contractor", "Listing agent"]), R(["Contractor", "Supplier"])).data.mgmt.contacts[0].roles.slice().sort().join() === "Contractor,Listing agent,Supplier", "a role added by each: the contact has both");

  console.log("2. Undo leaves what someone changed since");
  const before = D({ arv: 200000, holdMonths: 4 }),
    after = D({ arv: 210000, holdMonths: 5 }),
    now = D({ arv: 215000, holdMonths: 5 });
  const u = G.undoMerge(after, before, now);
  assert(u.data.arv === 215000 && u.data.holdMonths === 4 && G.undoKeptText(u.kept) === "ARV", "the ARV Ofer changed stays, the rest is undone, and it says which stayed");
  assert(!G.undoMerge(after, before, after).kept.length, "nothing changed since: everything is undone");

  console.log("3. One person, one card");
  const c = (o) => ({ id: "", name: "", company: "", phone: "", email: "", role: "Other", ...o });
  assert(G.ctMatch(c({ company: "Rosa & Grace" }), c({ company: "Grace & Rosa" })) && G.ctMatch(c({ company: "Dana and Lee" }), c({ company: "Lee + Dana" })) && G.ctMatch(c({ name: "Pat Lane", company: "Lane Homes, LLC" }), c({ name: "Pat Lane", company: "Lane Homes" })), "the parts of a name in any order, LLC or not");
  assert(G.ctMatch(c({ name: "A", phone: "+1 (216) 555-0134" }), c({ name: "B", phone: "216-555-0134" })) && !G.ctMatch(c({ name: "Pat Lane" }), c({ name: "Pat Lang" })), "a US phone with or without its 1; two names stay two");
  const dir = [c({ id: "k1", name: "Janey Hill", phone: "317-555-0100", email: "janey@example.com", role: "Wholesaler" }), c({ id: "k2", name: "Sam Reed", company: "Reed Title", role: "Title company" })];
  assert(G.ctTwin(c({ name: "Janey H.", phone: "13175550100" }), dir).why === "the same phone, 13175550100" && G.ctTwin(c({ name: "Kim Reed", company: "Reed Title" }), dir) === null && G.ctTwin(c({ company: "Reed Title LLC" }), dir).card.id === "k2", "a look-alike is found by phone, email, name, or a company with no person; two people at one company aren't");
  const keep = { ...dir[0], roles: ["Wholesaler"], notes: "Fast", docs: [{ id: "d1", driveFileId: "x1", kind: "W-9", name: "w9.pdf" }] };
  const gone = c({ id: "k9", name: "Janey Hill-Ross", phone: "317-555-0199", email: "jhr@example.com", roles: ["Buyer's agent"], role: "Buyer's agent", notes: "Prefers text", docs: [{ id: "d2", driveFileId: "x2", kind: "License", name: "lic.pdf" }] });
  assert(G.ctMergeAsks(keep, gone).map(([k]) => k).join() === "name,phone,email", "what both have and differs is asked");
  const mg = G.ctMerged(keep, gone, { name: "gone" });
  assert(mg.name === "Janey Hill-Ross" && mg.phone === "317-555-0100" && mg.email === "janey@example.com" && mg.email2 === "jhr@example.com" && mg.notes === "Fast; Prefers text; Another phone: 317-555-0199" && mg.roles.join() === "Wholesaler,Buyer's agent" && mg.docs.length === 2 && mg.was.join() === "k9", "merged: the name picked, both emails, both roles, both documents, and the other phone in the notes");
  const list2 = G.ctMergeIn([keep, gone, dir[1]], keep, gone, {});
  assert(list2.length === 2 && G.ctCard(list2, "k9").id === "k1", "one card is left, and it answers to the other one's id");
  assert(G.ctIs({ name: "", company: "", email: "", phone: "", dirId: "k9" }, list2[0]) && G.ctMatch(list2[0], c({ name: "Janey Hill-Ross" })), "so does whatever on a deal has the old id or the old name");
  const sd = G.syncDealContacts([{ id: "p1", dirId: "k9", name: "Janey Hill-Ross", company: "", phone: "317-555-0199", email: "jhr@example.com" }], list2);
  assert(sd && sd[0].dirId === "k1" && sd[0].name === "Janey Hill", "a deal linked to the card that's gone follows the one that's left");
  const ch = G.dirChanges([keep, gone, dir[1]], list2);
  assert(ch.length === 1 && ch[0].text === "Team contacts: merged Janey Hill-Ross into Janey Hill", "one line in the log");
  const back = G.undoList(list2, [keep, gone, dir[1]], list2);
  assert(back.length === 3 && !back.find((x) => x.id === "k1").was && back.find((x) => x.id === "k1").docs.length === 1, "Undo: both cards are back as they were");
  assert(G.dirChanges(list2, back).map((x) => x.text).join() === "Team contacts: Janey Hill-Ross and Janey Hill are two contacts again", "and the log says so, in one line");

  console.log("4. An open form doesn't write over what someone else saved");
  const was = { ...dir[0], roles: ["Wholesaler"], website: "", notes: "" };
  const form = { ...was, name: "Janey Hill", phone: "317-555-0111", email2: "", linkedin: "", facebook: "", roles: ["Wholesaler", "Supplier"] };
  const ed = G.ctEditOf(was, form);
  assert(JSON.stringify(ed.set) === '{"phone":"317-555-0111"}' && ed.add.join() === "Supplier" && !ed.drop.length && !ed.main, "only what the form changed");
  const lately = [{ ...was, email: "new@example.com", roles: ["Wholesaler", "Investor"], docs: [{ id: "d9" }] }];
  const saved4 = G.ctPatchIn(lately, was, (x) => G.ctEdited(x, ed))[0];
  assert(saved4.email === "new@example.com" && saved4.phone === "317-555-0111" && saved4.roles.join() === "Wholesaler,Investor,Supplier" && saved4.docs.length === 1, "their new email, role and document stay, with my phone and role");
  assert(G.ctEditOf(was, { ...was, roles: ["Wholesaler"] }) === null, "nothing typed: nothing to save");
  let said = "";
  try {
    G.ctPatchIn([], was, (x) => x);
  } catch (x) {
    said = x.message;
  }
  assert(/Janey Hill isn't in the team's contacts any more/.test(said), "a card removed meanwhile isn't brought back quietly");

  console.log("5. Phones, dates, folders");
  const T = G.telNumber;
  assert(T("054-123-4567") === "+972541234567" && T("03-1234567") === "+97231234567" && T("972-54-1234567") === "+972541234567" && T("+972 054 123 4567") === "+972541234567" && T("00972541234567") === "+972541234567", "Israeli numbers get +972 and lose the 0");
  assert(T("(216) 555-0134") === "+12165550134" && T("972-555-0134") === "+19725550134" && T("1 216 555 0134") === "+12165550134" && T("911") === "911", "US numbers get +1, Dallas (972) too");
  const K = (n) => G.docFolderOf(G.guessKindOf(n));
  assert(["Listing agreement.pdf", "Seller disclosure.pdf"].every((n) => K(n) === "sale") && ["Appraisal 12 Order.pdf", "Title_commitment.pdf", "Assignment of contract.pdf", "Purchase agreement.pdf", "EMD receipt.pdf", "HUD-1 final.pdf", "Survey.pdf"].every((n) => K(n) === "purchase"), "sale and purchase papers by name");
  assert(["Water bill Nov.pdf", "Invoice_144_Blue_Door.pdf", "חשבונית 12.pdf"].every((n) => K(n) === "invoices") && ["Revised-Scope-and-Pricing.pdf", "Contractor agreement.pdf", "Estimate.pdf"].every((n) => K(n) === "contracts") && K("Contractor's insurance certificate.pdf") === "insurance" && K("Investment agreement.pdf") === "other" && K("Hudson St photo.jpg") === "photos", "bills, bids, insurance; an investment agreement isn't the contractor's");
  assert(G.docFolderFor({ kind: "", name: "Invoice_7.pdf" }) === "invoices" && G.docFolderFor({ kind: "Other", name: "Invoice_7.pdf" }) === "other", "an older file with no kind sits by its name; one put in Other stays there");
  const dn = G.dateNotes({ contract: "2026-11-10", closing: "2026-11-02", start: "2026-10-30", target: "2026-10-01", sale: "2027-01-01" }, ["closing", "start", "target", "sale"], "2026-12-01");
  assert(dn.length === 4 && dn[0] === "The purchase closing (11/02/2026) is before the contract date (11/10/2026)." && /The rehab's start/.test(dn[1]) && /The target completion/.test(dn[2]) && dn[3] === "The sale (01/01/2027) is in the future.", "dates that can't be are said, one line each");
  assert(!G.dateNotes({ contract: "2026-11-01", closing: "2026-11-02", start: "", list: "2026-12-01", sale: "" }, ["closing", "list"], "2026-12-05").length, "dates in order: nothing");

  console.log("6. When a photo was taken");
  // a JPEG's Exif block, little-endian: IFD0 -> Exif IFD -> DateTimeOriginal
  const exif = (text) => {
    const b = Buffer.alloc(120);
    b.write("\xff\xd8\xff\xe1\x00\x70Exif\0\0", 0, "latin1");
    const t = 12;
    b.write("II*\0", t, "latin1");
    b.writeUInt32LE(8, t + 4);
    b.writeUInt16LE(1, t + 8);
    b.writeUInt16LE(0x8769, t + 10), b.writeUInt16LE(4, t + 12), b.writeUInt32LE(1, t + 14), b.writeUInt32LE(26, t + 18);
    b.writeUInt16LE(1, t + 26);
    b.writeUInt16LE(0x9003, t + 28), b.writeUInt16LE(2, t + 30), b.writeUInt32LE(20, t + 32), b.writeUInt32LE(44, t + 36);
    b.write(text + "\0", t + 44, "latin1");
    return b;
  };
  const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  assert(G.exifTaken(ab(exif("2026:11:20 07:25:40"))) === "2026-11-20T07:25" && G.exifTaken(ab(Buffer.from("no camera here, only text and more text"))) === "", "the camera's own date");
  const file = (name, type, bytes, lastModified) => ({ name, type, size: bytes.length, lastModified, slice: (a, z) => ({ arrayBuffer: async () => ab(Buffer.from(bytes.slice(a, z))) }) });
  const none = Buffer.alloc(60);
  assert((await G.takenOf(file("IMG_1.jpg", "image/jpeg", exif("2026:11:20 07:25:40"), Date.now()))) === "2026-11-20T07:25", "a photo: from the camera");
  assert((await G.takenOf(file("WhatsApp Image 2026-11-21 at 09.10.40.jpeg", "image/jpeg", none, Date.now()))) === "2026-11-21T09:10" && (await G.takenOf(file("IMG-20261122-WA0012.jpg", "image/jpeg", none, Date.now()))) === "2026-11-22T12:00", "no camera date (WhatsApp takes it off): the one in the name");
  const mv = Buffer.alloc(60);
  mv.write("mvhd", 20, "latin1");
  mv.writeUInt32BE(Math.round(new Date(2026, 10, 23, 14, 5).getTime() / 1000) + 2082844800, 28);
  assert((await G.takenOf(file("IMG_9.MOV", "video/quicktime", mv, Date.now()))) === "2026-11-23T14:05", "a video: its own date");
  assert((await G.takenOf(file("kitchen.jpg", "image/jpeg", none, new Date(2026, 10, 24, 8, 30).getTime()))) === "2026-11-24T08:30", "nothing else: when the file was saved");

  console.log("7. One action, one line in the log");
  const line = (id, text) => ({ id, ts: new Date().toISOString(), by: "arie@kappainv.com", text, auto: true });
  const T1 = (o) => ({ ...D(), stage: "rehab", ...o, mgmt: { ...D().mgmt, log: [], ...(o && o.mgmt) } });
  const chg = (k, text, desc, op = "edit") => ({ k, text, desc, op });
  const told = (t, k, text, desc, op) => G.logTells(t, chg(k, text, desc, op), null);
  assert(told("Task done: Order dumpster", "cl:rehab:1", "Checklist: Order dumpster done", "Order dumpster") && !told("Task done: Order dumpster", "cl:rehab:2", "Checklist: Order dumpster 2 done", "Order dumpster 2"), "a task's tick, and not another task's");
  assert(told("Under contract at $90,000 — closing expected 01/01/2027", "stage", "Stage: Analyzing → Under contract") && told("Listed at $200,000", "m:listing", "Listing updated") && !told("Listed at $200,000", "arv", "ARV: $1 → $2"), "a stage move and what comes with it; another number stays");
  assert(told("Contractor payment 2 paid 12/14/2026: $9,900", "lpay:x", "Lien waivers: payment 2 (Framing) paid 12/14/2026", "payment 2 (Framing)") && !told("Contractor payment 2 paid 12/14/2026: $9,900", "lpay:y", "Lien waivers: payment 3 $9,900 → $9,000", "payment 3") && told("Contractor payment 2 paid 12/14/2026: $9,900", "actuals:5", "Expenses: added Blue Door: House payment 2 ($9,900)", "Blue Door: House payment 2 ($9,900)", "add"), "a payment and its expense; a changed amount of another one stays");
  assert(told("Undone: Task done: Order dumpster", "cl:rehab:1", "Checklist: Order dumpster not done", "Order dumpster"), "and the same undone");
  const base7 = T1(),
    now7 = T1({ mgmt: { log: [line("L1", "Task done: Order dumpster")] } });
  assert(G.logUntold([chg("cl:rehab:1", "Checklist: Order dumpster done", "Order dumpster"), { k: "arv", text: "ARV: $1 → $2" }], base7, now7).map((x) => x.k).join() === "arv", "a save leaves out what the line already says");
  const at = Date.now();
  const old = [
    { id: "e1", kind: "edit", ts: new Date(at).toISOString(), upd: new Date(at).toISOString(), by: "a@k", auto: true, text: "Checklist: X done, and 1 more change", changes: [chg("cl:rehab:1", "Checklist: X done", "X"), { k: "arv", text: "ARV: $1 → $2" }] },
    { id: "l1", ts: new Date(at - 3000).toISOString(), by: "a@k", auto: true, text: "Task done: X" },
    { id: "e0", kind: "edit", ts: new Date(at - 7e6).toISOString(), by: "a@k", auto: true, text: "Checklist: Y done", changes: [chg("cl:rehab:2", "Checklist: Y done", "Y")] },
    { id: "l0", ts: new Date(at - 7e6 - 2000).toISOString(), by: "a@k", auto: true, text: "Task done: Y" },
  ];
  const tidy = G.logTidy(old);
  assert(tidy.map((x) => x.id).join() === "e1,l1,l0" && tidy[0].text === "ARV: $1 → $2" && old[0].changes.length === 2, "older entries show once too; the file isn't touched");
  assert(G.acKind({ auto: true, text: "Undone: Task done: X" }) === "tasks", "an undone task is filed with the tasks");

  console.log("8. A house on the market: its old utility tasks are one check");
  const ut = (id, label, extra) => ({ id, label, done: false, ut: id + ":buy", ...extra });
  const mk = (stage) => ({ address: "9 Market St", stage, purchase: 100000, arv: 200000, holdMonths: 4, actuals: [], stageHistory: [{ stage: "market", date: day(-20), ts: day(-20) + "T10:00:00Z" }], mgmt: { closing: { date: day(-90) }, rehab: { startDate: day(-80), endDate: day(-25) }, listing: { date: day(-20) }, checklists: { contract: [ut("g", "Gas Co: start gas in the LLC's name from the closing date"), ut("e", "Power Co: start electric in the LLC's name from the closing date"), { id: "h", label: "Call the neighbor", custom: true, done: false }], rehab: [], market: [{ id: "p", label: "Professional photos", done: false }, { id: "s", label: "Gas Co: stop gas", ut: "g:sell", done: false }] } } });
  const t8 = G.dealTasks(mk("market"));
  const uts = t8.open.filter((x) => x.uts);
  assert(uts.length === 1 && uts[0].label === "Check that the utilities are in the LLC's name (electric, gas)" && uts[0].uts.length === 2 && t8.open.some((x) => x.id === "h") && t8.open.some((x) => x.id === "p") && !t8.open.some((x) => x.id === "g"), "the utilities are one task; the task added by hand and the stage's own stay");
  assert(G.dealTasks(mk("rehab")).open.filter((x) => x.ut).length === 2, "during the rehab they're still two");

  console.log("9. A lender's and an investor's page have their money");
  const fin = { mgmt: { financing: { lender: { kind: "lender", name: "Harbor Loans LLC", note: 90000, funded: 80000, start: "2026-06-02", rate: 0.18, maturity: "2026-12-01", accrual: "funded", dayCount: "365" }, investors: [{ id: "i", name: "Noa Sample", amount: 30000, date: "2026-06-02", rate: 0.09, basis: "flat" }, { id: "j", name: "Investors", amount: 5000 }] }, draws: [{ id: "r", received: "2026-07-01", amount: 5000 }] }, actuals: [] };
  const lk = G.contactLinksOf(fin);
  assert(lk.filter((x) => x.t === "loan").length === 1 && lk.filter((x) => x.t === "invest").length === 1 && G.ctIs(lk.find((x) => x.t === "loan").who, c({ id: "z", name: "Alex Harbor", company: "Harbor Loans" })) && G.ctIs(lk.find((x) => x.t === "invest").who, c({ id: "y", name: "Noa Sample" })), "found by the lender's company and the investor's name; \"Investors\" with no name is no one");
  assert(!G.contactLinksOf({ mgmt: { financing: { lender: { kind: "kappa", name: "Kappa internal loan", note: 1 } } } }).length, "Kappa's own loan is with no one");
  const fee = { stage: "analyzing", purchase: 100000, arv: 200000, holdMonths: 4, pm: { type: "flat", val: 6000 }, mgmt: { contacts: [{ id: "p", name: "Pat Lane", role: "Project manager" }] } };
  assert(!G.contactLinksOf(fee).some((x) => x.t === "pmplan") && G.contactLinksOf({ ...fee, stage: "rehab" }).find((x) => x.t === "pmplan").fee === 6000, "the project manager's fee is read from the deal, once the house is bought");

  console.log("10. A buyer from before this listing isn't a buyer");
  const oldB = mk("market");
  oldB.mgmt.buyer = { date: day(-200), price: 190000, expectedClosing: day(-170), financing: "Cash", inspectionEnd: "" };
  const s10 = G.summarizeDeal(oldB);
  assert(!G.buyerNow(G.mergeMgmt(oldB.mgmt)) && !s10.bcd && !G.attentionFor(s10).some((x) => /Buyer closing/.test(x.text)), "no sale pending and no red alert from a sale that fell through long ago");
  assert(G.driveSays(Object.assign(new Error("File upload: 403"), { status: 403 })).startsWith("Google Drive refused it") && G.driveSays(new Error("Failed to fetch")) === "Google Drive couldn't be reached", "Drive's errors in plain words");
  console.log("\nAll good.");
  process.exit(0);
})().catch((x) => {
  console.error("FAILED:", x);
  process.exit(1);
});
