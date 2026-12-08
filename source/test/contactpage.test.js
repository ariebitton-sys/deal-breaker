// v83: a contact's screen — their own documents (insurance with an expiry date, W-9…) kept on the team's contacts,
// and everything on the projects that's with them, linked on its own: lien waivers and payments, agreements and bids
// read with AI, documents tagged with them, invoices with their name as the vendor.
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
vm.runInContext(code + ";this.__g={contactLinksOf,ctIs,ctWho,ctCo,ctExpiry,ctExpiryAlert,ctKeyOf,ctFromKey,ledgerIndexEntry,CONTACT_ROLES,ctUrl,ctLinkedIn,ctHost,ctFacebook,ctMatch};", C);
const G = C.__g;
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
const DAN = { id: "dk", role: "Contractor", name: "Dan Kowalski", company: "DK Renovations", phone: "216-555-0142", email: "dan@dkreno.com", notes: "", docs: [{ id: "coi", kind: "Insurance certificate", driveFileId: "coi1", name: "DK COI 2026.pdf", date: day(-300), expires: day(10) }] };
const LISA = { id: "ls", role: "Title company", name: "Lisa Park", company: "Ohio Real Title", phone: "", email: "lisa@ort.com", notes: "" };
const onDeal = { id: "c1", role: "Contractor", name: "Dan Kowalski", company: "DK Renovations", phone: "216-555-0142", email: "dan@dkreno.com", dirId: "dk" };
const base = (address, stage, mgmt, actuals) => ({
  address, sqft: 1300, holdMonths: 5, arv: 220000, yearBuilt: 1950, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 40000,
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAuto: true, investorRate: 0.09,
  analysisDate: day(-120), taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actualSale: 0, stage, uwBaseline: null,
  actuals: actuals || [],
  mgmt,
});
const dealA = base(
  "3417 W 98th St, Cleveland, OH 44102",
  "rehab",
  {
    closing: { date: day(-60), price: 100000 },
    rehab: { startDate: day(-50) },
    contacts: [onDeal],
    liens: {
      owner: "Kappa Flips LLC", threshold: 1000, signer: null,
      parties: [{ id: "g", role: "contractor", company: "DK Renovations", name: "Dan Kowalski", email: "dan@dkreno.com", phone: "" }, { id: "sp", role: "sub", company: "Sparky Electric", name: "", email: "", phone: "216-555-0199", trade: "Electrical" }],
      payments: [
        { id: "p1", amount: 14000, note: "Demo and rough-ins", planned: day(-12), through: "", final: false, paidOn: day(-10), subs: [{ id: "s1", party: "sp", amount: 3000 }] },
        { id: "p2", amount: 6000, note: "Drywall", planned: day(8), through: "", final: false, paidOn: "", subs: [] },
      ],
      waivers: [
        { id: "w1", key: "cp|g|p1", kind: "cp", party: "g", amount: 14000, status: "complete", sentAt: day(-14) + "T09:00:00Z", signedAt: day(-13) + "T10:00:00Z", file: { driveFileId: "wf1", name: "cp.pdf" }, payment: "p1" },
        { id: "w2", key: "up|g|p1", kind: "up", party: "g", amount: 14000, status: "sent", sentAt: day(-9) + "T09:00:00Z", payment: "p2", about: "p1" },
        { id: "w0", key: "cp|g|p2", kind: "cp", party: "g", amount: 6000, status: "void", sentAt: day(-3) + "T09:00:00Z", payment: "p2" },
      ],
    },
    analyses: [{ id: "an1", kind: "contract", fileName: "DK agreement.pdf", driveFileId: "agr1", date: day(-58) + "T09:00:00Z", result: { contractor: "DK Renovations LLC", contact_name: "Dan Kowalski", email: "dan@dkreno.com", phone: "", contract_total: 40000, payments: [{}, {}, {}] } }],
    docs: [
      { id: "d1", type: "drive_file", driveFileId: "bid1", name: "DK bid.pdf", kind: "Bid", date: day(-70), who: { company: "DK Renovations" } },
      { id: "d2", type: "drive_file", driveFileId: "agr1", name: "DK agreement.pdf", kind: "Contractor agreement", date: day(-58), who: { company: "DK Renovations LLC", name: "Dan Kowalski", email: "dan@dkreno.com" } },
      { id: "d3", type: "drive_file", driveFileId: "alta1", name: "ALTA.pdf", kind: "Purchase closing statement", date: day(-60) },
    ],
  },
  [
    { id: 9, cat: "Rehab / Construction", label: "DK Renovations: punch list", amount: 2500, date: day(-5), tag: "invoice", vendor: "DK Renovations, LLC", files: [{ type: "drive_file", driveFileId: "inv1", name: "inv.pdf" }] },
    { id: 10, cat: "Rehab / Construction", label: "Home Depot", amount: 800, date: day(-4), files: [] },
  ],
);
const dealB = base("22 Oak Ave, Indianapolis, IN 46201", "sold", {
  closing: { date: day(-200), price: 90000 },
  rehab: { startDate: day(-190) },
  contacts: [{ ...onDeal, id: "x1" }],
  liens: {
    owner: "Kappa Flips LLC", threshold: 1000, signer: null,
    parties: [{ id: "g", role: "contractor", company: "DK Renovations", name: "Dan Kowalski", email: "dan@dkreno.com", phone: "" }],
    payments: [{ id: "q1", amount: 20000, note: "All work", planned: day(-92), through: "", final: true, paidOn: day(-90), subs: [] }],
    waivers: [{ id: "wb", key: "uf|g|final", kind: "uf", party: "g", amount: 20000, status: "complete", sentAt: day(-89) + "T09:00:00Z", signedAt: day(-85) + "T10:00:00Z", file: { driveFileId: "wbf" }, payment: "q1" }],
  },
});

console.log("1. What in a deal is with whom");
const LA = G.contactLinksOf(dealA);
const by = (t) => LA.filter((l) => l.t === t);
assert(by("waiver").length === 2 && by("waiver")[0].file === "wf1" && by("waiver")[0].pay === 1 && by("waiver")[1].pay === 2, "the waivers (a cancelled one left out), with the payment each is for and the signed file");
assert(by("payment").length === 2 && by("payment")[0].paidOn === day(-10) && by("payment")[1].note === "Drywall" && by("sub").length === 1 && by("sub")[0].who.company === "Sparky Electric", "the contractor's payments, and the sub paid through payment 1");
assert(by("agreement").length === 1 && by("agreement")[0].who.email === "dan@dkreno.com" && by("agreement")[0].total === 40000 && by("agreement")[0].n === 3, "the agreement read with AI: the contractor, the price, 3 payments");
assert(by("doc").length === 2 && !by("doc").some((l) => l.name === "ALTA.pdf"), "the documents tagged with someone (an untagged one isn't)");
assert(by("invoice").length === 1 && by("invoice")[0].file === "inv1" && by("invoice")[0].who.company === "DK Renovations, LLC", "the invoice with a vendor, and its file (a receipt without one isn't)");
const ix = G.ledgerIndexEntry(dealA, "t1", "x.json");
assert(Array.isArray(ix.k) && ix.k.length === LA.length, "kept in the cross-project index");

console.log("2. Matching links to a contact");
assert(G.ctIs(G.ctWho({ company: "DK Renovations, LLC" }), DAN) && G.ctIs(G.ctWho({ company: "dk renovations inc." }), DAN), "an invoice's vendor matches the company with LLC / Inc. and punctuation left out");
assert(G.ctIs(G.ctWho({ name: "D. K.", email: "dan@dkreno.com" }), DAN) && G.ctIs({ dirId: "dk" }, DAN), "the same email; the directory id");
const ANA = { id: "an", role: "Contractor", name: "Ana Ruiz", company: "DK Renovations", email: "ana@dkreno.com" };
assert(!G.ctIs(G.ctWho({ name: "Dan Kowalski", company: "DK Renovations", email: "dan@dkreno.com" }), ANA), "Dan's waiver isn't Ana's, though they're at the same company");
assert(!G.ctIs(G.ctWho({ company: "DK Roofing" }), DAN) && !G.ctIs(G.ctWho({ company: "" }), DAN), "another company, or none: no match");

console.log("3. Expiry dates");
assert(G.ctExpiry({ expires: day(-2) }, day(0)).bad && /^Expired/.test(G.ctExpiry({ expires: day(-2) }, day(0)).text), "past: expired");
assert(G.ctExpiry({ expires: day(10) }, day(0)).soon && G.ctExpiry({ expires: day(10) }, day(0)).text === "Expires in 10 days", "within 30 days: expiring");
assert(!G.ctExpiry({ expires: day(60) }, day(0)).soon && /^Valid until/.test(G.ctExpiry({ expires: day(60) }, day(0)).text) && G.ctExpiry({ expires: "garbage" }, day(0)) === null && G.ctExpiry({}, day(0)) === null, "later: valid; no date or a bad one: nothing");
const al = G.ctExpiryAlert({ docs: [{ kind: "License", expires: day(20) }, { kind: "Insurance certificate", expires: day(-1) }, { kind: "W-9" }] }, day(0));
assert(al.bad && al.text === "Insurance certificate: expired", "the list shows the worst one");

console.log("4. Opening a contact");
const dirList = [DAN, LISA];
assert(G.ctKeyOf(onDeal, dirList) === "d:dk" && G.ctKeyOf({ company: "DK Renovations, LLC" }, dirList) === "d:dk", "someone on the team's contacts opens by id (also from a vendor's name)");
const k = G.ctKeyOf({ role: "Subcontractor", company: "Sparky Electric", phone: "216-555-0199" }, dirList);
assert(/^p:/.test(k) && G.ctFromKey(k, dirList).c.company === "Sparky Electric" && !G.ctFromKey(k, dirList).inDir, "anyone else by their details, rebuilt from the key");
assert(G.ctFromKey(k, [...dirList, { id: "sp", role: "Subcontractor", company: "Sparky Electric", phone: "216-555-0199" }]).inDir && G.ctFromKey("d:gone", dirList).gone, "once added to the team, the same key opens the team's contact; a removed one says so");
assert(G.CONTACT_ROLES.includes("Subcontractor") && G.CONTACT_ROLES.includes("Supplier"), "subcontractors and suppliers are roles");

console.log("4b. Website and LinkedIn (v86)");
assert(G.ctUrl("dkreno.com") === "https://dkreno.com" && G.ctUrl("http://www.dkreno.com/about") === "http://www.dkreno.com/about" && G.ctUrl("") === "", "a website typed bare gets https://; a full link stays");
assert(G.ctUrl("dk reno") === null && G.ctUrl("dkreno") === null, "words or no domain: not a website");
assert(G.ctLinkedIn("linkedin.com/in/dan-kowalski") === "https://www.linkedin.com/in/dan-kowalski" && G.ctLinkedIn("https://www.linkedin.com/in/dan-kowalski/") === "https://www.linkedin.com/in/dan-kowalski/", "a profile link, with or without https://www.");
assert(G.ctLinkedIn("dan-kowalski") === "https://www.linkedin.com/in/dan-kowalski" && G.ctLinkedIn("company/dk-renovations") === "https://www.linkedin.com/company/dk-renovations" && G.ctLinkedIn("@dan") === "https://www.linkedin.com/in/dan", "just the name in the link, or a company page");
assert(G.ctLinkedIn("Dan Kowalski") === null && G.ctHost("https://www.dkreno.com/") === "dkreno.com", "a full name isn't a profile; a site shows without https://www.");
console.log("4c. Facebook and a secondary email (v102, v103)");
assert(G.ctFacebook("facebook.com/dan.kowalski") === "https://www.facebook.com/dan.kowalski" && G.ctFacebook("https://m.facebook.com/dan.kowalski") === "https://www.facebook.com/dan.kowalski" && G.ctFacebook("fb.com/dkreno") === "https://www.facebook.com/dkreno", "a Facebook profile typed any way: one link");
assert(G.ctFacebook("https://www.facebook.com/profile.php?id=100012345678") === "https://www.facebook.com/profile.php?id=100012345678" && G.ctFacebook("dan.kowalski") === "https://www.facebook.com/dan.kowalski" && G.ctFacebook("") === "", "a numeric profile, or the name alone");
assert(G.ctFacebook("Dan Kowalski") === null && G.ctFacebook("facebook.com/") === null, "a full name or a bare facebook.com isn't a profile");
assert(G.ctMatch({ email: "dan@dkreno.com" }, { email: "dan.k@gmail.com", email2: "dan@dkreno.com" }) && !G.ctMatch({ email: "x@y.com" }, { email: "dan.k@gmail.com", email2: "dan@dkreno.com" }), "the same contact by either email");

(async () => {
  const drive = makeDrive();
  const fa = drive.add("3417 W 98th St, Cleveland, OH 44102.json", dealA);
  drive.add("22 Oak Ave, Indianapolis, IN 46201.json", dealB);
  drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [DAN, LISA] });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc: d, win, click, btn, setVal, settle, sleep, nav } = t;
  win.confirm = () => true;
  const wait = async (n = 10) => {
    await sleep(40);
    await settle(n);
  };
  const dir = () => JSON.parse(Object.values(drive.files).find((f) => f.name === "Deal Breaker contacts.json").content).contacts;
  const page = () => d.querySelector(".cp");
  const sec = (k) => page().querySelector(`[data-sec="${k}"]`);
  const hasBtn = (re, root) => [...(root || d).querySelectorAll("button")].some((b) => re.test(b.textContent));
  const tile = (k) => [...page().querySelectorAll(".kpi-tile")].find((x) => x.querySelector(".kpi-k").textContent === k);

  console.log("5. The list");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await wait(14);
  await click(nav(/^Contacts/));
  await wait(14);
  const row = (re) => [...d.querySelectorAll(".ct-list .ct-row")].find((r) => re.test(r.textContent));
  assert(/Insurance certificate: expires in 10 days/.test(row(/Dan Kowalski/).querySelector(".ct-exp.soon").textContent) && !row(/Lisa Park/).querySelector(".ct-exp"), "the contractor's insurance expiring soon shows on the list");

  console.log("6. Dan's screen");
  await click(row(/Dan Kowalski/).querySelector("button.ct-name"));
  await wait(14);
  assert(page() && page().querySelector("h1").textContent === "Dan Kowalski" && /DK Renovations/.test(page().querySelector(".cp-co").textContent) && /dan@dkreno\.com/.test(page().textContent), "his name, company, email");
  assert(tile("Projects").querySelector(".kpi-v").textContent === "2" && /1 active, 1 sold/.test(tile("Projects").textContent), "on 2 projects, 1 active and 1 sold (both from the index)");
  assert(/Contacts\s*\/\s*Dan Kowalski\s*$/.test(d.querySelector(".crumbs").textContent), "the breadcrumb: Contacts / Dan Kowalski");
  assert(tile("Paid").querySelector(".kpi-v").textContent === "$36,500" && /\$6,000 more to pay/.test(tile("Paid").textContent), "paid $14,000 + $20,000 on lien waivers and the $2,500 invoice; $6,000 planned");
  assert(tile("Invoices").querySelector(".kpi-v").textContent === "$2,500" && tile("Lien waivers").querySelector(".kpi-v").textContent === "2 of 3" && /1 not signed yet/.test(tile("Lien waivers").textContent), "an invoice; 2 of 3 waivers signed");
  assert(/Insurance certificate: expires in 10 days/.test(tile("Documents").textContent), "the documents tile warns of the insurance");
  assert(sec("docs").querySelectorAll(".cp-row.doc").length === 1 && /DK COI 2026\.pdf/.test(sec("docs").textContent) && sec("docs").querySelector(".cp-exp em.soon"), "his insurance certificate, expiring");
  assert(sec("projects").querySelectorAll(".cp-row").length === 2 && /Contractor/.test(sec("projects").textContent), "both projects, as the contractor");
  const lr = sec("liens").querySelectorAll(".cp-row");
  assert(lr.length === 6 && /Payment 2/.test(sec("liens").textContent) && /Sent .*, not signed/.test(sec("liens").textContent) && sec("liens").querySelector('a[href*="wf1"]') && sec("liens").querySelector('a[href*="wbf"]'), "3 payments and 3 waivers, the signed ones with their PDFs");
  assert(!/Sparky/.test(page().textContent), "the sub's payment isn't his");
  assert(sec("agreements").querySelectorAll(".cp-row").length === 1 && /\$40,000/.test(sec("agreements").textContent) && sec("agreements").querySelector('a[href*="agr1"]'), "the agreement (matched by email), its price and file");
  assert(sec("invoices").querySelectorAll(".cp-row").length === 1 && sec("invoices").querySelector('a[href*="inv1"]'), "the invoice, with its file");
  assert(sec("dealdocs").querySelectorAll(".cp-row").length === 1 && /DK bid\.pdf/.test(sec("dealdocs").textContent), "the tagged bid (the agreement isn't listed twice)");

  console.log("6b. A photo instead of the initials, and his Facebook (v103)");
  await click(page().querySelector(".cp-ph-btn"));
  assert(page().querySelector(".cp-ph-pop") && /Copy image/.test(page().querySelector(".cp-ph-paste").textContent) && t.doc.activeElement === page().querySelector(".cp-ph-paste"), "the photo box: paste one (e.g. from Facebook) or choose a file");
  const phIn = page().querySelector('.cp-ph-pop input[type="file"]');
  Object.defineProperty(phIn, "files", { value: [new win.File(["fakejpeg"], "dan.jpg", { type: "image/jpeg" })], configurable: true });
  phIn.dispatchEvent(new win.Event("change", { bubbles: true }));
  await wait(14);
  const ph = dir().find((c) => c.id === "dk").photo;
  assert(/^data:image\//.test(ph || "") && !page().querySelector(".cp-ph-pop") && page().querySelector(".cp-av img").getAttribute("src") === ph, "kept with the contact; the page shows it");
  await click(btn(/^\s*Edit$/, page()));
  await setVal(page().querySelector('[aria-label="Facebook"]'), "Dan Kowalski");
  await click(btn("Save contact", page()));
  assert(/Facebook profile doesn't look right/.test(page().textContent), "a name isn't a Facebook profile");
  await setVal(page().querySelector('[aria-label="Facebook"]'), "facebook.com/dan.kowalski");
  await click(btn("Save contact", page()));
  await wait(14);
  assert(dir().find((c) => c.id === "dk").facebook === "https://www.facebook.com/dan.kowalski" && page().querySelector('.cp-line a[href="https://www.facebook.com/dan.kowalski"]') && dir().find((c) => c.id === "dk").photo === ph, "his Facebook, linked; the photo kept");
  await click(nav(/^Contacts/));
  await wait(8);
  assert(row(/Dan Kowalski/).querySelector(".ct-av img") && !row(/Lisa Park/).querySelector(".ct-av img") && row(/Dan Kowalski/).querySelector('a[href="https://www.facebook.com/dan.kowalski"]'), "the list: his photo and Facebook, her initials");
  await click(row(/Dan Kowalski/).querySelector("button.ct-name"));
  await wait(14);
  await click(page().querySelector(".cp-ph-btn"));
  assert(page().querySelector('.cp-ph-pop a[href="https://www.facebook.com/dan.kowalski"]') && !/Open LinkedIn/.test(page().querySelector(".cp-ph-pop").textContent), "the photo box opens his Facebook, to copy the picture (no LinkedIn on file)");
  await click(btn(/^Remove$/, page().querySelector(".cp-ph-pop")));
  await wait(14);
  assert(!dir().find((c) => c.id === "dk").photo && !page().querySelector(".cp-av img") && /DK/.test(page().querySelector(".cp-av").textContent), "Remove: back to the initials");

  console.log("7. His documents");
  await click(btn("+ Add document", sec("docs")));
  const form = page().querySelector(".cp-add");
  await setVal(form.querySelector('[aria-label="Document type"]'), "W-9");
  assert(!form.querySelector('[aria-label="Expires"]'), "a W-9 doesn't expire: no date");
  const fi = form.querySelector('input[type="file"]');
  Object.defineProperty(fi, "files", { value: [new t.win.File(["%PDF-1.4 w9"], "DK W-9.pdf", { type: "application/pdf" })], configurable: true });
  fi.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await settle(3);
  await click(btn("Save document", page()));
  await wait();
  let me = dir().find((c) => c.id === "dk");
  const w9 = me.docs.find((x) => x.kind === "W-9");
  assert(me.docs.length === 2 && w9 && w9.driveFileId && w9.name === "DK W-9.pdf" && !w9.expires && Object.values(drive.files).some((f) => f.name === "DK W-9.pdf"), "uploaded to Drive and kept on the team's contacts");
  await setVal(sec("docs").querySelector('[aria-label="Insurance certificate expires"]'), day(-2));
  await wait();
  me = dir().find((c) => c.id === "dk");
  assert(me.docs.find((x) => x.id === "coi").expires === day(-2) && sec("docs").querySelector(".cp-exp em.bad") && /Insurance certificate: expired/.test(tile("Documents").textContent), "the insurance date moved into the past: expired, in red");
  await click(sec("docs").querySelector('[aria-label="Remove DK W-9.pdf"]'));
  await wait();
  assert(dir().find((c) => c.id === "dk").docs.length === 1, "removed from him (the file stays in Drive)");
  await click(btn(/Edit/, page().querySelector(".cp-head")));
  await setVal(page().querySelector('.cp-head [aria-label="Phone"]'), "216-555-0000");
  await setVal(page().querySelector('.cp-head [aria-label="Website"]'), "dk reno");
  await click(btn("Save contact", page()));
  await wait();
  assert(/That website doesn't look right/.test(page().querySelector(".ct-err").textContent) && dir().find((c) => c.id === "dk").phone === "216-555-0142", "a website that isn't one: not saved, says so");
  await setVal(page().querySelector('.cp-head [aria-label="Website"]'), "dkreno.com");
  await setVal(page().querySelector('.cp-head [aria-label="LinkedIn"]'), "linkedin.com/in/dan-kowalski");
  await click(btn("Save contact", page()));
  await wait();
  me = dir().find((c) => c.id === "dk");
  assert(me.phone === "216-555-0000" && me.website === "https://dkreno.com" && me.linkedin === "https://www.linkedin.com/in/dan-kowalski" && me.docs.length === 1 && /216-555-0000/.test(page().textContent), "edited on his screen: the phone, the website and LinkedIn as full links (his documents kept)");
  const web = page().querySelector('.cp-line a[href="https://dkreno.com"]'), li = page().querySelector('.cp-line a[href="https://www.linkedin.com/in/dan-kowalski"]');
  assert(web && web.textContent.trim() === "dkreno.com" && web.target === "_blank" && li && /LinkedIn/.test(li.textContent), "both open from his screen, in a new tab"); 
  await click([...d.querySelectorAll(".crumbs button.crumb")].find((b) => b.textContent === "Contacts"));
  await wait();
  assert(!page() && d.querySelector(".ct-list"), "Contacts in the breadcrumb: back to the list");
  assert(row(/Dan Kowalski/).querySelector('.ct-web a[href="https://dkreno.com"]') && row(/Dan Kowalski/).querySelector('.ct-web a[href*="linkedin.com/in/dan-kowalski"]'), "and on the list");
  await setVal(d.querySelector(".ct-search input"), "dkreno.com");
  await settle(3);
  assert(d.querySelectorAll(".ct-list .ct-row").length === 1, "searching the website finds him");
  await setVal(d.querySelector(".ct-search input"), "");
  await settle(3);

  console.log("8. From a project, and back");
  await click(nav(/^Active projects/));
  await wait();
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("3417 W 98th")));
  await wait(14);
  const panel = d.querySelector(".ov-contacts");
  await click(panel.querySelector("button.ct-name"));
  await wait();
  assert(page() && page().querySelector("h1").textContent === "Dan Kowalski" && tile("Projects").querySelector(".kpi-v").textContent === "2", "his name on the project's contacts opens his screen");
  await click(d.querySelector(".tb-back"));
  await sleep(60);
  await wait();
  assert(!page() && d.querySelector(".ov-contacts"), "Back: the project again");

  console.log("9. Someone on a project only");
  await click(nav(/^Lien waivers/));
  await wait();
  const sp = d.querySelector('.lw [data-party="sp"]');
  await click(sp.querySelector('[aria-label="Open Sparky Electric"]'));
  await wait();
  assert(page().querySelector("h1").textContent === "Sparky Electric" && /not in the team's contacts yet/.test(page().textContent), "the sub opens, not in the team's contacts yet");
  assert(tile("Paid").querySelector(".kpi-v").textContent === "$3,000" && /through the contractor/.test(sec("liens").textContent), "paid $3,000 through the contractor's payment 1");
  assert(/Add them to the team's contacts first/.test(sec("docs").textContent) && !hasBtn(/Add document/, sec("docs")), "documents need them in the team's contacts first");
  await click(btn(/Add to team contacts/, page()));
  await wait(14);
  const spd = dir().find((c) => c.company === "Sparky Electric");
  assert(spd && spd.role === "Subcontractor" && spd.phone === "216-555-0199", "added, as a subcontractor");
  assert(hasBtn(/Edit/, page().querySelector(".cp-head")) && hasBtn(/Add document/, sec("docs")) && !/not in the team's contacts yet/.test(page().textContent), "the same screen is now the team's contact");
  await click(d.querySelector(".tb-back"));
  await sleep(60);
  await wait();

  console.log("10. Tagging a project's document");
  await click(nav(/^Documents$/));
  await wait();
  await click(btn(/^List$/));
  await wait();
  const sel = (name) => [...d.querySelectorAll(".doc-row")].find((r) => r.textContent.includes(name)).querySelector(".doc-who select");
  assert(sel("DK bid.pdf").selectedOptions[0].textContent === "Dan Kowalski, DK Renovations" && sel("ALTA.pdf").value === "", "the bid shows it's Dan's; the statement has no one");
  await setVal(sel("ALTA.pdf"), "d:ls");
  await wait();
  await click(btn("Save deal"));
  await wait();
  const docs = JSON.parse(drive.files[fa].content).mgmt.docs;
  assert(docs.find((x) => x.name === "ALTA.pdf").who.email === "lisa@ort.com", "the statement tagged with Lisa, saved with the deal");
  await click([...d.querySelectorAll(".doc-row")].find((r) => r.textContent.includes("ALTA.pdf")).querySelector(".doc-who-open"));
  await wait();
  assert(page().querySelector("h1").textContent === "Lisa Park" && /ALTA\.pdf/.test(sec("dealdocs").textContent), "and it's on her screen");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL CONTACT PAGE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
