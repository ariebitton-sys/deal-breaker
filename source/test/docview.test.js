// v123: an attached file is shown by the app with its own Google sign-in, not by Drive's viewer in a frame.
// Drive's frame (drive.google.com/file/d/…/preview) needs Google's cookies inside this site; Ofer's phone blocked
// them and Drive answered "401. That's an error" though the receipt was shared with him. Now the expense window
// and the document viewer read the file through the Drive API: a PDF (or a Google Doc as a PDF) drawn page by page
// with PDF.js, a photo shown as it is, anything else as Drive's picture of it with Open in Drive; a file the account
// can't open says so, with Try again; an expired sign-in is renewed and the file read again.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};

(async () => {
  const drive = makeDrive();
  const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const pdf = drive.addBinary("DOC-20261210-WA0013_261210_214334.pdf", "application/pdf", "%PDF-1.4 pages=2");
  const jpg = drive.addBinary("WhatsApp Image 2026-12-10.jpeg", "image/jpeg", "JPEGDATA");
  const docx = drive.addBinary("Window quote.docx", DOCX, "PK docx");
  const gdoc = drive.addBinary("Scope notes", "application/vnd.google-apps.document", "%PDF-1.4 pages=1");
  const big = drive.addBinary("Appraisal.pdf", "application/pdf", "%PDF-1.4 pages=55");
  const bad = drive.addBinary("Broken scan.pdf", "application/pdf", "not a pdf");
  const ADDR = "4623 Carrollton Ave, Indianapolis, IN 46205";
  const f = (id, name, mimeType) => ({ type: "drive_file", driveFileId: id, name, ...(mimeType ? { mimeType } : {}) });
  drive.add(ADDR + ".json", {
    address: ADDR, sqft: 1420, holdMonths: 5, yearBuilt: 1925, arv: 330000, purchase: 210000, repairs: [], useRepairBuilder: false, manualRepair: 45000,
    loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.18, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09, taxAnnual: 0,
    buyTxn: txn(), sellTxn: txn(), actualSale: 0, stage: "rehab",
    actuals: [
      { id: 1, cat: "Rehab / Construction", label: "Windows deposit", amount: 2400, date: "2026-12-10", files: [f(pdf, "DOC-20261210-WA0013_261210_214334.pdf", "application/pdf"), f(jpg, "WhatsApp Image 2026-12-10.jpeg", "image/jpeg")] },
      { id: 2, cat: "Rehab / Construction", label: "Dumpster", amount: 450, date: "2026-12-09", files: [f("gone1", "Dumpster receipt.pdf", "application/pdf")] },
      { id: 3, cat: "Rehab / Construction", label: "Window quote", amount: 300, date: "2026-12-08", files: [f(docx, "Window quote.docx")] },
      { id: 4, cat: "Rehab / Construction", label: "Scope notes", amount: 100, date: "2026-12-07", files: [f(gdoc, "Scope notes")] },
      { id: 5, cat: "Rehab / Construction", label: "Appraisal", amount: 550, date: "2026-12-06", files: [f(big, "Appraisal.pdf", "application/pdf")] },
      { id: 6, cat: "Rehab / Construction", label: "Broken scan", amount: 50, date: "2026-12-05", files: [f(bad, "Broken scan.pdf", "application/pdf")] },
    ],
    mgmt: {
      closing: { date: "2026-11-20", price: 210000 },
      rehab: { startDate: "2026-12-01", targetEnd: "2027-03-01" },
      analyses: [{ id: "a1", kind: "closing", side: "buy", fileName: "Appraisal.pdf", driveFileId: big, date: "2026-11-21T10:00:00Z", appliedAt: "2026-11-21T10:05:00Z", result: { lines: [] } }],
    },
  });
  // Drive's picture of a Word file, as the API gives it
  const base = drive.handle;
  drive.handle = async (url, opts = {}) => {
    const r = await base(url, opts);
    const u = new URL(url);
    if (u.pathname === `/drive/v3/files/${docx}` && u.searchParams.get("fields")) {
      const j = await r.json();
      return { ...r, json: async () => ({ ...j, thumbnailLink: "https://lh3.googleusercontent.com/drive-storage/docx1=s220" }) };
    }
    return r;
  };
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-test" } });
  const { doc, win, click, btn, settle, sleep, nav, errors } = t;
  // PDF.js as the page gets it from the CDN: a document of N pages (N from the test file's bytes)
  const opened = [];
  win.pdfjsLib = {
    GlobalWorkerOptions: {},
    getDocument: (o) => {
      const text = Buffer.from(o.data).toString("utf8");
      opened.push({ text, isEvalSupported: o.isEvalSupported });
      const n = +((text.match(/pages=(\d+)/) || [])[1] || 0);
      return {
        promise: text.startsWith("%PDF")
          ? Promise.resolve({ numPages: n, getPage: async () => ({ getViewport: ({ scale }) => ({ width: 612 * scale, height: 792 * scale }), render: () => ({ promise: Promise.resolve() }) }), destroy: () => {} })
          : Promise.reject(Object.assign(new Error("Invalid PDF structure."), { name: "InvalidPDFException" })),
      };
    },
  };
  win.HTMLCanvasElement.prototype.getContext = () => ({});
  let urls = 0;
  win.URL.createObjectURL = () => "blob:https://app/" + ++urls;
  const entry = (re) => [...doc.querySelectorAll(".lg-entry")].find((e) => e.querySelector(".lg-title") && re.test(e.querySelector(".lg-title").textContent));
  const openEntry = async (re) => {
    const x = doc.querySelector(".xw .dv-x");
    if (x) await click(x);
    await click(entry(re).querySelector(".ledger-row"));
    await sleep(30);
    await settle(10);
    return doc.querySelector(".xw");
  };
  const reads = (id) => drive.calls.filter((c) => c.url.includes(`/drive/v3/files/${id}`) && (/alt=media/.test(c.url) || /\/export/.test(c.url)));

  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await sleep(40);
  await settle(10);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Carrollton")));
  await sleep(30);
  await settle(10);
  await click(nav(/^Expenses/));

  console.log("1. A PDF receipt (Ofer's): read with the app's sign-in and drawn by the app");
  drive.rejected.add("tok1"); // the sign-in expired while the phone sat in a pocket
  let xw = await openEntry(/^Windows deposit$/);
  assert(xw && xw.querySelector(".xw-preview .ddv") && !doc.querySelector("iframe[src*='drive.google.com']"), "no Drive frame: the app's own viewer");
  assert(t.gis.requests === 2 && reads(pdf).some((c) => c.auth === "Bearer tok2"), "Drive said the sign-in expired: it's renewed and the file read again");
  assert(xw.querySelectorAll(".ddv-page").length === 2 && xw.querySelector(".ddv-page").getAttribute("aria-label") === "Page 1 of 2", "both pages drawn");
  assert(opened.length === 1 && opened[0].text.startsWith("%PDF") && opened[0].isEvalSupported === false, "PDF.js gets the file's bytes, with eval switched off");
  const link = [...xw.querySelectorAll("a")].find((a) => /Open in new tab/.test(a.textContent));
  assert(link && link.getAttribute("href") === `https://drive.google.com/file/d/${pdf}/view`, "Open in new tab still opens it in Drive");

  console.log("2. The photo next to it, and back again without reading the PDF twice");
  await click([...xw.querySelectorAll(".xw-file button")].find((b) => /WhatsApp Image/.test(b.textContent)));
  await sleep(20);
  await settle(8);
  let img = xw.querySelector(".ddv-img");
  assert(img && /^blob:/.test(img.getAttribute("src")) && !xw.querySelector(".ddv-page"), "the photo is shown from its bytes");
  await click([...xw.querySelectorAll(".xw-file button")].find((b) => /DOC-2026/.test(b.textContent)));
  await sleep(20);
  await settle(8);
  assert(xw.querySelectorAll(".ddv-page").length === 2 && reads(pdf).filter((c) => c.auth === "Bearer tok2").length === 1, "back to the PDF: drawn again from what was read");

  console.log("3. A file the account can't open");
  xw = await openEntry(/^Dumpster$/);
  let v = xw.querySelector(".ddv");
  assert(v && /didn't open this file for your Google account/.test(v.textContent) && /deleted, or it isn't shared with you/.test(v.textContent), "says why, in plain words");
  const again = [...v.querySelectorAll("button")].find((b) => b.textContent.trim() === "Try again");
  const drv = [...v.querySelectorAll("a")].find((a) => /Open in Drive/.test(a.textContent));
  assert(again && drv && drv.getAttribute("href") === "https://drive.google.com/file/d/gone1/view", "Try again and Open in Drive");
  const before = drive.calls.filter((c) => /gone1/.test(c.url)).length;
  await click(again);
  await sleep(20);
  await settle(8);
  assert(drive.calls.filter((c) => /gone1/.test(c.url)).length > before && /didn't open this file/.test(xw.querySelector(".ddv").textContent), "Try again asks Drive again");

  console.log("4. A Word file: Drive's picture of it, and Open in Drive");
  xw = await openEntry(/^Window quote$/);
  v = xw.querySelector(".ddv");
  img = v && v.querySelector(".ddv-thumb");
  assert(img && img.getAttribute("src") === "https://lh3.googleusercontent.com/drive-storage/docx1=s1600" && img.getAttribute("referrerpolicy") === "no-referrer", "Drive's picture, large");
  assert(/opens in Google Drive/.test(v.textContent) && reads(docx).length === 0, "the Word file itself isn't downloaded");

  console.log("5. A Google Doc comes as a PDF");
  xw = await openEntry(/^Scope notes$/);
  assert(reads(gdoc).some((c) => /\/export\?mimeType=application%2Fpdf/.test(c.url)) && xw.querySelectorAll(".ddv-page").length === 1, "exported and drawn");

  console.log("6. A long PDF: the first 40 pages, and Drive for the rest");
  xw = await openEntry(/^Appraisal$/);
  v = xw.querySelector(".ddv");
  assert(v.querySelectorAll(".ddv-page").length === 40 && /Showing the first 40 of 55 pages/.test(v.textContent) && v.querySelector(".ddv-more a"), "40 pages drawn, the rest in Drive");
  await click(xw.querySelector(".dv-x"));

  console.log("7. The document viewer (a statement's pill) uses the same viewer");
  const n0 = reads(big).length;
  const pill = [...doc.querySelectorAll(".xd-chip")].find((b) => /HUD-1 Purchase/.test(b.textContent));
  await click(pill);
  await sleep(30);
  await settle(10);
  const dv = doc.querySelector(".dv");
  assert(dv && dv.querySelector(".dv-doc .ddv") && !dv.querySelector("iframe"), "the slide-over shows the app's viewer");
  assert(dv.querySelectorAll(".ddv-page").length === 40 && reads(big).length === n0, "drawn from what was already read");
  doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(4);

  console.log("8. A damaged PDF says so");
  xw = await openEntry(/^Broken scan$/);
  assert(/This PDF looks damaged/.test(xw.querySelector(".ddv").textContent) && xw.querySelector(".ddv a[href*='drive.google.com']"), "a clear message, and Drive to try it there");
  await click(xw.querySelector(".dv-x"));

  assert(errors.length === 0, "no errors " + errors.join(" | "));
  console.log("\nALL DOCVIEW TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
