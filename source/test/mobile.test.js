// v90: the phone app. Deal Breaker installs from the browser (manifest + service worker); on a phone it has a bottom
// bar (Home, Projects, Add, Tasks, Contacts), the full menu in a drawer, and an Add sheet for site work: an expense
// with its receipt photo, photos (to the project's photos folder in Drive, made the first time), a document.
// Contacts get Call / Text buttons that dial US numbers with +1.
const fs = require("fs"),
  path = require("path"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const ROOT = path.join(__dirname, "../..");

console.log("1. Installable");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
assert(manifest.display === "standalone" && manifest.start_url && manifest.scope === "./", "the manifest: opens as its own app window, within the site");
assert(manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable") && manifest.icons.some((i) => i.sizes === "192x192" && i.purpose === "any"), "icons: 192 and 512, plain and maskable");
manifest.icons.forEach((i) => assert(fs.existsSync(path.join(ROOT, i.src)), `${i.src} is published next to the app`));
assert(manifest.shortcuts.map((s) => s.url).join() === "./?go=expense,./?go=tasks,./?go=contacts", "shortcuts: Add an expense, Tasks, Contacts");
const VERSION = fs.readFileSync(path.join(__dirname, "../VERSION"), "utf8").trim();
const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
assert(sw.includes(`"deal-breaker-${VERSION}"`) && !sw.includes("__VERSION__"), "the service worker carries this version (a release refreshes the phone's copy)");
assert(/url\.origin !== self\.location\.origin\) return/.test(sw), "the service worker leaves Google, Drive and the AI service alone");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
assert(/<link rel="manifest" href="manifest.webmanifest"\/>/.test(html) && /viewport-fit=cover/.test(html) && /name="theme-color"/.test(html), "the page links the manifest, fills the screen, colors the status bar");

console.log("2. Call and Text dial US numbers with +1");
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(C);
vm.runInContext(code + ";this.__g={telNumber,telHref,smsHref,cameraNamed,driveFolderId};", C);
const G = C.__g;
assert(G.telNumber("(216) 555-0134") === "+12165550134", "(216) 555-0134 → +12165550134");
assert(G.telNumber("317-555-0101") === "+13175550101" && G.telNumber("1 317 555 0101") === "+13175550101", "with or without the leading 1");
assert(G.telNumber("+972 54-123-4567") === "+972541234567", "a number with its own country code stays as it is");
assert(G.telNumber("911") === "911" && G.telNumber("") === "", "short numbers untouched; none: nothing");
assert(G.smsHref("317.555.0101") === "sms:+13175550101", "Text: sms: with the same number");
assert(G.cameraNamed({ type: "image/jpeg", name: "image.jpg" }) && G.cameraNamed({ type: "image/jpeg", name: "IMG_2041.JPG" }) && G.cameraNamed({ type: "image/jpeg", name: "20261201_101500.jpg" }), "camera names (image.jpg, IMG_…, a timestamp) are replaced");
assert(!G.cameraNamed({ type: "image/jpeg", name: "Kitchen after.jpg" }) && !G.cameraNamed({ type: "application/pdf", name: "image.pdf" }), "a photo someone named, or a PDF, keeps its name");
assert(G.driveFolderId("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp?usp=sharing") === "1AbCdEfGhIjKlMnOp" && G.driveFolderId("https://photos.app.goo.gl/xyz") === "", "a Drive folder link is a folder; a Google Photos album isn't");

// ---------- the app ----------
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
const deal = (address, stage, extra = {}) => ({
  address, sqft: 1200, holdMonths: 4, arv: 240000, purchase: 110000, repairs: [], useRepairBuilder: false, manualRepair: 45000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAmount: 0, investorAuto: false, investorRate: 0.09,
  analysisDate: day(-60), taxAnnual: 2000, insMonthly: 100, utilGas: 50, utilWater: 50, utilElec: 50, hoaMonthly: 0, miscHold: 0,
  buyTxn: txn(), sellTxn: txn(), actualSale: 0, stage, uwBaseline: null, actuals: [],
  mgmt: stage === "analyzing" ? {} : { closing: { date: day(-30), price: 110000 }, rehab: { startDate: day(-25) }, contacts: [] },
  ...extra,
});
const GC = { id: "c1", role: "Contractor", name: "Mauricio Ferrer", company: "Your Choice Remodels LLC", phone: "(317) 555-0101", email: "yourchoice@example.com" };

(async () => {
  const drive = makeDrive();
  const fRehab = drive.add("10 Maple St, Indianapolis, IN 46205.json", deal("10 Maple St, Indianapolis, IN 46205", "rehab"));
  const fContract = drive.add("22 Oak Ave, Indianapolis, IN 46201.json", deal("22 Oak Ave, Indianapolis, IN 46201", "contract", { mgmt: { contacts: [] } }));
  const fAlbum = drive.add("5 Elm Ct, Cleveland, OH 44102.json", deal("5 Elm Ct, Cleveland, OH 44102", "market", { photosUrl: "https://photos.app.goo.gl/AbCdEf123" }));
  drive.add("99 Lead Rd, Cleveland, OH 44102.json", deal("99 Lead Rd, Cleveland, OH 44102", "analyzing"));
  drive.add("Deal Breaker contacts.json", { contacts: [GC] });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc: d, win, click, btn, setVal, settle, sleep, nav, errors } = t;
  const wait = async () => {
    await sleep(40);
    await settle(10);
  };
  const saved = (f) => JSON.parse(drive.files[f].content);
  const sheet = () => d.querySelector(".qa-sheet");
  const mnav = (l) => [...d.querySelectorAll(".mnav-i")].find((b) => b.querySelector(".mnav-l").textContent === l);
  const upload = async (input, files) => {
    Object.defineProperty(input, "files", { value: files, configurable: true });
    input.dispatchEvent(new win.Event("change", { bubbles: true }));
    await wait();
  };
  const camera = () => sheet().querySelector('input[type=file][capture="environment"]');
  const picker = () => sheet().querySelector("input[type=file][multiple]");
  const jpg = (name) => new win.File(["\xff\xd8\xff fake jpeg"], name, { type: "image/jpeg" });

  console.log("3. The bottom bar");
  assert(d.querySelectorAll(".mnav .mnav-i").length === 4 && d.querySelector(".mnav .mnav-add"), "Home, Projects, Tasks, Contacts, and Add in the middle");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await wait();
  await click(mnav("Projects"));
  assert(d.querySelector(".pf-title").textContent === "Active projects" && mnav("Projects").classList.contains("on"), "Projects: the active projects, marked on the bar");
  await click(mnav("Home"));
  assert(d.querySelector(".pf-title").textContent === "Overview" && mnav("Home").classList.contains("on"), "Home: the overview");
  const sbTasks = d.querySelector(".sidebar .sb-tasks em").textContent;
  const badge = mnav("Tasks").querySelector(".mnav-n");
  assert((badge ? badge.textContent : "0") === sbTasks, `Tasks shows the open tasks (${sbTasks}), like the menu`);

  console.log("4. The full menu is a drawer");
  assert(!d.querySelector(".sidebar").classList.contains("drawer-open") && !d.querySelector(".sb-scrim"), "closed at first");
  await click(d.querySelector(".tb-menu"));
  assert(d.querySelector(".sidebar").classList.contains("drawer-open") && d.querySelector(".sb-scrim"), "the header's menu button opens it");
  await click(nav(/^Expense search/));
  assert(!d.querySelector(".sidebar").classList.contains("drawer-open") && d.querySelector(".pf-title").textContent === "Expense search", "choosing a screen goes there and closes it");
  await click(d.querySelector(".tb-menu"));
  await click(d.querySelector(".sb-scrim"));
  assert(!d.querySelector(".sidebar").classList.contains("drawer-open"), "a tap outside closes it");

  console.log("5. Add: first, which project");
  await click(d.querySelector(".mnav-add"));
  assert(sheet() && /Which project\?/.test(sheet().textContent), "nothing open: the sheet asks which project");
  const rows = [...sheet().querySelectorAll(".qa-dealrow")];
  assert(rows.length === 3 && !/Lead Rd/.test(sheet().textContent), "the three active projects (not the one still being analyzed)");
  assert(/Maple/.test(rows[0].textContent) && /Rehab/.test(rows[0].textContent), "the one in rehab first, with its stage");
  await click(rows[0]);
  await wait();
  assert(d.querySelector(".ptab.on").textContent.startsWith("Expenses & Documents"), "the project opens on Expenses & Documents, under the sheet");
  assert(/Add to the project/.test(sheet().textContent) && sheet().querySelector(".qa-deal").textContent.includes("10 Maple St"), "then: what to add, to 10 Maple St");
  assert(sheet().querySelectorAll(".qa-tile").length === 3, "Expense, Photos, Document");

  console.log("6. An expense with its receipt photo");
  await click(btn(/^Expense/, sheet()));
  assert(/Add an expense/.test(sheet().textContent), "the expense form");
  assert(sheet().querySelector(".qa-primary").disabled, "nothing to save yet");
  await setVal(sheet().querySelector('input[aria-label="Amount"]'), "$1,245.30");
  await setVal(sheet().querySelector('input[aria-label="Description"]'), "Home Depot: drywall");
  await setVal(sheet().querySelector('select[aria-label="Category"]'), "Rehab / Construction");
  await click(btn("Not paid yet", sheet()));
  await click(btn("Receipt photo", sheet()));
  await upload(camera(), [jpg("image.jpg")]);
  assert(sheet().querySelectorAll(".qa-file").length === 1, "the receipt photo is on the form");
  const before = Object.keys(drive.files).length;
  await click(sheet().querySelector(".qa-primary"));
  await wait();
  assert(/\$1,245 added to 10 Maple St's expenses, with the receipt/.test(sheet().textContent), "saved: says so");
  const up = Object.values(drive.files).slice(before).find((f) => /receipt/.test(f.name));
  assert(up && up.name === `10 Maple St - receipt - Home Depot drywall - ${day(0)}.jpg` && up.parents.includes("f"), "the photo is in the deals folder, named for what it is");
  await click(btn("Save deal"));
  await wait();
  const e = saved(fRehab).actuals.find((a) => a.label === "Home Depot: drywall");
  assert(e && e.amount === 1245.3 && e.cat === "Rehab / Construction" && e.unpaid === true && e.date === day(0), "the deal's ledger: $1,245.30, rehab, not paid yet, today");
  assert(e.files.length === 1 && e.files[0].driveFileId === up.id, "with the receipt attached to the line");

  console.log("7. Photos: a photos folder is made the first time");
  await click(btn("Add more", sheet()));
  await click(btn(/^Photos/, sheet()));
  assert(/no photos folder yet/.test(sheet().textContent), "says a folder will be made");
  await click(btn("From the gallery", sheet()));
  await upload(picker(), [jpg("IMG_2041.jpg"), jpg("Kitchen after.jpg")]);
  assert(drive.made.length === 1 && drive.made[0].name === "10 Maple St - Photos" && drive.made[0].parents[0] === "f" && drive.made[0].mimeType === "application/vnd.google-apps.folder", "the folder: 10 Maple St - Photos, in the deals folder");
  const pics = Object.values(drive.files).filter((f) => f.parents && f.parents.includes(drive.made[0].id));
  assert(pics.length === 2 && pics.some((f) => /^10 Maple St - \d{4}-\d\d-\d\d \d{4}-1\.jpg$/.test(f.name)) && pics.some((f) => f.name === "Kitchen after.jpg"), "both photos in it (the camera's name replaced, a real name kept)");
  assert(/2 photos added to 10 Maple St/.test(sheet().textContent), "says so");
  await click(btn("Save deal"));
  await wait();
  assert(saved(fRehab).photosUrl === `https://drive.google.com/drive/folders/${drive.made[0].id}`, "the project links to the folder (its Photos card opens it)");
  assert(saved(fRehab).mgmt.log.some((l) => l.text === "2 site photos added"), "logged on the project");
  await click(btn("Add more", sheet()));
  await click(btn(/^Photos/, sheet()));
  assert(/Photos go to the project's photos folder/.test(sheet().textContent), "next time: straight to that folder");
  await click(btn("Take a photo", sheet()));
  await upload(camera(), [jpg("image.jpg")]);
  assert(drive.made.length === 1 && Object.values(drive.files).filter((f) => f.parents && f.parents.includes(drive.made[0].id)).length === 3, "no second folder; the photo joins the others");

  console.log("8. A document");
  await click(btn("Add more", sheet()));
  await click(btn(/^Document/, sheet()));
  await setVal(sheet().querySelector('select[aria-label="Document type"]'), "Permit");
  await click(btn("From files", sheet()));
  await upload(picker(), [new win.File(["%PDF-1.4 permit"], "Building permit 2041.pdf", { type: "application/pdf" })]);
  assert(/Document added to 10 Maple St/.test(sheet().textContent), "added");
  await click(btn("Done", sheet()));
  assert(!sheet(), "Done closes the sheet");
  await click(btn("Save deal"));
  await wait();
  const doc1 = saved(fRehab).mgmt.docs.find((x) => x.kind === "Permit");
  assert(doc1 && doc1.name === "Building permit 2041.pdf" && drive.files[doc1.driveFileId], "on the project's documents as a Permit, under its own name");

  console.log("9. Another project from the sheet; a Google Photos album link");
  await click(d.querySelector(".mnav-add"));
  assert(/Add to the project/.test(sheet().textContent), "the open project is in rehab: straight to what to add");
  await click(sheet().querySelector(".qa-deal"));
  assert(/Which project\?/.test(sheet().textContent) && sheet().querySelector(".qa-dealrow.on").textContent.includes("10 Maple St"), "its name switches project; the open one is marked");
  await click([...sheet().querySelectorAll(".qa-dealrow")].find((r) => /Elm Ct/.test(r.textContent)));
  await wait();
  assert(sheet().querySelector(".qa-deal").textContent.includes("5 Elm Ct") && /Elm Ct/.test(d.querySelector(".crumbs").textContent), "5 Elm Ct is open now");
  await click(btn(/^Photos/, sheet()));
  assert(/isn't a Drive folder/.test(sheet().textContent), "its photos link is a Google Photos album: says the photos stay with its documents");
  await click(btn("From the gallery", sheet()));
  await upload(picker(), [jpg("PXL_20261201.jpg")]);
  await click(btn("Done", sheet()));
  await click(btn("Save deal"));
  await wait();
  assert(drive.made.length === 1 && saved(fAlbum).photosUrl === "https://photos.app.goo.gl/AbCdEf123" && saved(fAlbum).mgmt.docs.some((x) => x.kind === "Site photo"), "no folder made, the album link kept, the photo under Documents");

  console.log("10. Contacts: Call and Text");
  await click(mnav("Contacts"));
  await wait();
  const row = [...d.querySelectorAll(".ct-row")].find((r) => /Mauricio Ferrer/.test(r.textContent));
  const call = row.querySelector(".ph-btn.call"),
    text = row.querySelector(".ph-btn.text");
  assert(call && call.getAttribute("href") === "tel:+13175550101" && text.getAttribute("href") === "sms:+13175550101", "Call and Text on the row, with +1");
  assert(row.querySelector('.ct-reach a[href^="tel:"]').getAttribute("href") === "tel:+13175550101", "the number's own link dials +1 too");
  await click(row.querySelector(".ct-name"));
  await wait();
  assert(d.querySelector(".cp-who .ph-btn.call").getAttribute("href") === "tel:+13175550101", "on the contact's page too");

  console.log("11. Install app");
  assert(!d.querySelector(".sb-install"), "no Install button until the browser offers it");
  let prompted = 0;
  const ev = new win.Event("beforeinstallprompt", { cancelable: true });
  ev.prompt = () => prompted++;
  ev.userChoice = Promise.resolve({ outcome: "accepted" });
  win.dispatchEvent(ev);
  await settle(4);
  assert(ev.defaultPrevented && d.querySelector(".sb-install"), "the browser offers it: Install app in the menu (its own banner held back)");
  await click(d.querySelector(".sb-install"));
  await wait();
  assert(prompted === 1 && !d.querySelector(".sb-install"), "clicked: the browser's install dialog, and the button goes");
  assert(errors.length === 0, "no errors: " + errors.join(" | "));

  console.log("12. The app's shortcuts, and signed out");
  const drive2 = makeDrive();
  drive2.add("10 Maple St, Indianapolis, IN 46205.json", deal("10 Maple St, Indianapolis, IN 46205", "rehab"));
  const t2 = await boot({ drive: drive2, settings: { clientId: "c", folderId: "f" }, url: "https://ariebitton-sys.github.io/deal-breaker/?go=expense" });
  assert(t2.doc.querySelector(".qa-sheet") && /Connect Google/.test(t2.doc.querySelector(".qa-sheet").textContent), "Add an expense: the sheet opens; signed out, it asks to connect Google");
  assert(t2.win.location.search === "", "the address is clean again");
  await t2.click(t2.btn("Connect Google", t2.doc.querySelector(".qa-sheet")));
  await t2.sleep(40);
  await t2.settle(10);
  assert(/Which project\?/.test(t2.doc.querySelector(".qa-sheet").textContent) && t2.doc.querySelectorAll(".qa-dealrow").length === 1, "connected: which project");
  await t2.click(t2.doc.querySelector(".qa-dealrow"));
  await t2.sleep(40);
  await t2.settle(10);
  assert(/Add an expense/.test(t2.doc.querySelector(".qa-sheet").textContent), "then straight to the expense form");
  const t3 = await boot({ drive: makeDrive(), settings: { clientId: "c", folderId: "f" }, url: "https://ariebitton-sys.github.io/deal-breaker/?go=tasks" });
  assert(t3.doc.querySelector(".pf-title").textContent === "Tasks" && !t3.doc.querySelector(".qa-sheet"), "Tasks: the Tasks screen");
  assert(t2.errors.length === 0 && t3.errors.length === 0, "no errors");

  console.log("\nALL PHONE APP TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
