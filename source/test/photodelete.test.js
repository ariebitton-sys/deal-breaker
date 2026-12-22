// v146: the Photo log's Select and Delete. Select marks photos and videos (a tap on each, a whole day, or all);
// Delete asks first, then moves the marked ones to Drive's trash (PATCH trashed: true, never a permanent delete),
// and the log reads the folder again. Cancel or No in the confirm deletes nothing; a file Drive refuses stays marked
// with a message. Out of select mode a tap still opens the slideshow.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  const ADDR = "4623 Carrollton Ave, Indianapolis, IN 46205";
  const txn = () => {
    const b = {};
    ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
    return b;
  };
  drive.add(ADDR + ".json", {
    address: ADDR, sqft: 1300, holdMonths: 5, arv: 375000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 128000, pm: { type: "flat", val: 0 },
    loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
    taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "rehab",
    photosUrl: "https://drive.google.com/drive/folders/PICS",
    mgmt: { closing: { date: "2026-11-20", price: 145000 }, rehab: { startDate: "2026-12-07", targetEnd: "2027-03-01" }, log: [] },
  });
  const tree = {
    PICS: [
      { id: "p1", name: "WhatsApp Image 2026-11-10 at 20.30.11.jpeg", mimeType: "image/jpeg", createdTime: "2026-11-11T10:20:00Z", thumbnailLink: "https://lh3.googleusercontent.com/p1=s220" },
      { id: "p2", name: "WhatsApp Image 2026-12-08 at 16.02.40.jpeg", mimeType: "image/jpeg", createdTime: "2026-12-08T15:00:00Z", thumbnailLink: "https://lh3.googleusercontent.com/p2=s220" },
      { id: "p3", name: "WhatsApp Image 2026-12-08 at 16.03.10.jpeg", mimeType: "image/jpeg", createdTime: "2026-12-08T15:01:00Z", thumbnailLink: "https://lh3.googleusercontent.com/p3=s220" },
      { id: "v1", name: "WhatsApp Video 2026-12-08 at 16.05.02.mp4", mimeType: "video/mp4", createdTime: "2026-12-08T15:10:00Z", thumbnailLink: "https://lh3.googleusercontent.com/v1=s220", videoMediaMetadata: { durationMillis: "65400" } },
      { id: "x9", name: "Owner's photo 2026-11-10.jpeg", mimeType: "image/jpeg", createdTime: "2026-11-11T11:00:00Z", thumbnailLink: "https://lh3.googleusercontent.com/x9=s220" },
    ],
  };
  const trashed = [],
    deletes = [];
  const base = drive.handle;
  drive.handle = async (url, opts = {}) => {
    const u = new URL(url);
    const json = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });
    const q = u.searchParams.get("q") || "";
    if (u.pathname === "/drive/v3/files" && /mimeType contains 'image\/'/.test(q)) return json({ files: tree[(q.match(/'([^']+)' in parents/) || [])[1]] || [] });
    const m = u.pathname.match(/^\/drive\/v3\/files\/([pvx]\d+)$/);
    if (m && opts.method === "DELETE") deletes.push(m[1]);
    if (m && opts.method === "PATCH") {
      const body = JSON.parse(opts.body || "{}");
      if (m[1] === "x9") return json({ error: { code: 403 } }, 403); // someone else's file
      if (body.trashed === true) {
        trashed.push(m[1]);
        tree.PICS = tree.PICS.filter((f) => f.id !== m[1]);
      }
      return json({ id: m[1] });
    }
    return base(url, opts);
  };
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, win, click, btn, settle, sleep, nav } = t;
  const wait = async (n = 10) => {
    await sleep(30);
    await settle(n);
  };
  let asked = [],
    answer = true;
  win.confirm = (msg) => (asked.push(msg), answer);
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  await click(nav(/^Active projects/));
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Carrollton")));
  await wait();
  await click(nav(/^Photo log$/));
  await wait(12);
  const phl = () => doc.querySelector(".phl");
  const tile = (id) => doc.querySelector(`[data-photo="${id}"]`);
  const bar = () => doc.querySelector(".phl-pick");
  const delBtn = () => doc.querySelector('[data-act="delete"]');

  console.log("1. Select mode");
  assert(tile("p1") && tile("p2") && tile("p3") && tile("v1") && tile("x9"), "five items show");
  assert(doc.querySelector('[data-act="select"]') && !bar(), "a Select button, no selection bar yet");
  await click(tile("p2"));
  await wait(4);
  assert(doc.querySelector(".phl-show"), "out of select mode a tap opens the slideshow");
  doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(4);
  await click(doc.querySelector('[data-act="select"]'));
  assert(bar() && /Tap photos and videos to mark them/.test(bar().textContent) && delBtn().disabled, "Select: the bar asks to tap items, Delete is off until something is marked");
  assert(!doc.querySelector('[data-act="select"]'), "the Select button gives way to the bar");
  await click(tile("p2"));
  await click(tile("v1"));
  assert(!doc.querySelector(".phl-show") && tile("p2").classList.contains("picked") && tile("v1").getAttribute("aria-pressed") === "true" && tile("p2").querySelector(".phl-mark svg"), "a tap marks (no slideshow), with a check");
  assert(/2 selected · 1 photo, 1 video/.test(bar().textContent) && /Delete 2/.test(delBtn().textContent) && !delBtn().disabled, "the bar counts them: 2 selected, Delete 2");
  await click(tile("v1"));
  assert(!tile("v1").classList.contains("picked") && /1 selected/.test(bar().textContent), "a second tap unmarks");

  console.log("2. A day, all, cancel");
  const dec8 = [...doc.querySelectorAll(".phl-day")].find((d) => /Dec 8, 2026/.test(d.textContent));
  await click(btn("Select the day", dec8));
  assert(["p2", "p3", "v1"].every((id) => tile(id).classList.contains("picked")) && !tile("p1").classList.contains("picked") && /3 selected/.test(bar().textContent), "Select the day marks that day's three");
  assert(btn("Clear the day", dec8), "and offers Clear the day");
  await click(btn("Select all", bar()));
  assert(/5 selected/.test(bar().textContent) && btn("Clear all", bar()), "Select all marks the five");
  await click(btn("Clear all", bar()));
  assert(/Tap photos/.test(bar().textContent), "Clear all unmarks them");
  await click(btn("Cancel", bar()));
  assert(!bar() && !doc.querySelector(".phl-mark") && doc.querySelector('[data-act="select"]'), "Cancel leaves select mode, nothing marked");

  console.log("3. Delete asks first; No deletes nothing");
  await click(doc.querySelector('[data-act="select"]'));
  await click(btn("Select the day", [...doc.querySelectorAll(".phl-day")].find((d) => /Dec 8, 2026/.test(d.textContent))));
  answer = false;
  await click(delBtn());
  await wait(6);
  assert(asked.length === 1 && /Delete 2 photos, 1 video\?/.test(asked[0]) && /trash in Google Drive/.test(asked[0]) && /30 days/.test(asked[0]), "the confirm names what goes, and that Drive keeps it in its trash 30 days");
  assert(!trashed.length && !deletes.length && tile("p2") && /3 selected/.test(bar().textContent), "No: nothing deleted, still marked");

  console.log("4. Yes: to Drive's trash");
  answer = true;
  await click(delBtn());
  await wait(14);
  assert(trashed.sort().join(",") === "p2,p3,v1" && !deletes.length, "the three are moved to Drive's trash (PATCH trashed), none deleted for good");
  assert(!tile("p2") && !tile("p3") && !tile("v1") && tile("p1") && tile("x9"), "the log reads the folder again: they're gone, the rest stay");
  assert(!bar() && doc.querySelector('[data-act="select"]'), "done: back out of select mode");

  console.log("5. A file Drive refuses stays, marked, with a message");
  await click(doc.querySelector('[data-act="select"]'));
  await click(tile("x9"));
  await click(tile("p1"));
  asked = [];
  await click(delBtn());
  await wait(14);
  assert(trashed.includes("p1") && !tile("p1") && tile("x9"), "p1 went, x9 (someone else's) stayed");
  assert(bar() && tile("x9").classList.contains("picked") && /1 selected/.test(bar().textContent), "x9 is still marked");
  assert(/"Owner's photo 2026-11-10.jpeg" wasn't deleted: Drive refused \(only the file's owner can delete it\)/.test(phl().textContent), "the message says Drive refused and why: " + (doc.querySelector(".phl .tk-err") || {}).textContent);
  await click(btn("Cancel", bar()));

  console.log("6. One item: the confirm names it");
  await click(doc.querySelector('[data-act="select"]'));
  await click(tile("x9"));
  answer = false;
  asked = [];
  await click(delBtn());
  assert(/^Delete "Owner's photo 2026-11-10.jpeg"\?/.test(asked[0]) && /It moves to the trash/.test(asked[0]), "Delete \"name\"? It moves to the trash…");
  doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(4);
  assert(!bar(), "Escape leaves select mode");

  assert(t.errors.length === 0, "no errors " + t.errors.join(" | "));
  console.log("\nALL PHOTO DELETE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
