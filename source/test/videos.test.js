// v113: videos in the Photo log (the project manager's video updates). They're listed with the photos, by the day
// they were taken; a tile shows Drive's picture of the video with a play mark and its length; All / Photos / Videos;
// in the slideshow a video plays: streamed through the app's worker when it's there, else read whole first (with
// the progress), and Drive is offered when it can't play; Add photos and videos uploads a video as it is (a big
// one in a resumable session, with the progress).
const { boot, makeDrive } = require("./harness");
const { MessageChannel } = require("worker_threads");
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
  // Carrollton's folder as it is: "Pics and videos" with photos, and a Videos subfolder of WhatsApp videos
  const FOLDER = "application/vnd.google-apps.folder";
  const tree = {
    PICS: [
      { id: "p1", name: "WhatsApp Image 2026-11-10 at 20.30.11.jpeg", mimeType: "image/jpeg", createdTime: "2026-11-11T10:20:00Z", thumbnailLink: "https://lh3.googleusercontent.com/p1=s220", size: "180000" },
      { id: "p2", name: "WhatsApp Image 2026-12-08 at 16.02.40.jpeg", mimeType: "image/jpeg", createdTime: "2026-12-08T15:00:00Z", thumbnailLink: "https://lh3.googleusercontent.com/p2=s220", size: "210000" },
      { id: "VF", name: "Videos", mimeType: FOLDER },
    ],
    VF: [
      { id: "v1", name: "WhatsApp Video 2026-11-10 at 20.43.22.mp4", mimeType: "video/mp4", createdTime: "2026-11-11T10:22:11Z", thumbnailLink: "https://lh3.googleusercontent.com/v1=s220", size: "20869507", videoMediaMetadata: { durationMillis: "65400" } },
      { id: "v2", name: "WhatsApp Video 2026-12-08 at 16.05.02.mp4", mimeType: "video/mp4", createdTime: "2026-12-08T15:10:00Z", size: "9435386", videoMediaMetadata: { durationMillis: "3725000" } },
    ],
  };
  const lists = [];
  const reads = [];
  const ups = [];
  const base = drive.handle;
  let t;
  drive.handle = async (url, opts = {}) => {
    const u = new URL(url);
    const json = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });
    const q = u.searchParams.get("q") || "";
    if (u.pathname === "/drive/v3/files" && /mimeType contains 'image\/'/.test(q)) {
      lists.push(q);
      return json({ files: tree[(q.match(/'([^']+)' in parents/) || [])[1]] || [] });
    }
    const pm = u.pathname.match(/^\/drive\/v3\/files\/([pv]\d+)$/);
    if (pm && u.searchParams.get("alt") === "media") {
      reads.push(pm[1]);
      const isV = /^v/.test(pm[1]);
      return { ok: true, status: 200, headers: { get: (h) => (/content-length/i.test(h) ? null : isV ? "video/mp4" : "image/jpeg") }, body: null, blob: async () => new t.win.Blob([isV ? "mp4" : "jpeg"], { type: isV ? "video/mp4" : "image/jpeg" }) };
    }
    if (u.pathname === "/upload/drive/v3/files" && u.searchParams.get("uploadType") === "resumable") {
      const md = JSON.parse(opts.body);
      ups.push({ md, headers: opts.headers });
      return { ok: true, status: 200, headers: { get: (h) => (/^location$/i.test(h) ? "https://www.googleapis.com/upload/drive/v3/files?upload_id=S1" : null) }, json: async () => ({}) };
    }
    return base(url, opts);
  };
  t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, win, click, btn, settle, sleep, nav } = t;
  let blobN = 0;
  win.URL.createObjectURL = () => "blob:mock/" + ++blobN;
  // a resumable upload's PUT goes through XMLHttpRequest (it reports its progress)
  const puts = [];
  win.XMLHttpRequest = class {
    constructor() {
      this.upload = {};
      this.status = 0;
    }
    open(m, url) {
      this.m = m;
      this.url = url;
    }
    setRequestHeader(k, v) {
      (this.h = this.h || {})[k] = v;
    }
    send(file) {
      puts.push({ url: this.url, m: this.m, h: this.h, size: file.size, name: file.name });
      setTimeout(() => this.upload.onprogress && this.upload.onprogress({ lengthComputable: true, loaded: file.size / 2, total: file.size }), 10);
      setTimeout(() => {
        this.status = 200;
        this.responseText = JSON.stringify({ id: "up1", name: file.name, mimeType: file.type });
        this.onload();
      }, 120);
    }
  };
  const wait = async (n = 10) => {
    await sleep(30);
    await settle(n);
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  await click(nav(/^Active projects/));
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Carrollton")));
  await wait();

  console.log("1. Videos listed with the photos");
  await click(nav(/^Photo log$/));
  await wait(12);
  assert(lists.length >= 2 && lists.every((q) => /mimeType contains 'video\/'/.test(q)), "the folder is read for videos too, subfolders included");
  const tile = (id) => doc.querySelector(`[data-photo="${id}"]`);
  assert(tile("v1") && tile("v2") && tile("p1") && tile("p2"), "both videos and both photos show");
  assert(tile("v1").classList.contains("vid") && tile("v1").querySelector(".ph-play") && tile("v1").querySelector(".ph-dur").textContent === "1:05" && tile("v1").querySelector("img").getAttribute("src") === "https://lh3.googleusercontent.com/v1=s400", "a video's tile: Drive's picture, a play mark, its length (1:05)");
  assert(tile("v2").querySelector(".ph-novid") && !tile("v2").querySelector("img") && tile("v2").querySelector(".ph-dur").textContent === "1:02:05" && !reads.includes("v2"), "no picture from Drive yet: a dark tile (the video isn't downloaded for one), 1:02:05");
  tile("v1").querySelector("img").dispatchEvent(new win.Event("error"));
  await wait(4);
  assert(tile("v1").querySelector(".ph-novid") && !reads.includes("v1"), "a picture the browser can't show: the dark tile, still nothing downloaded");
  const days = [...doc.querySelectorAll(".phl-day-h")].map((x) => x.textContent);
  assert(days.length === 2 && /Tue 12\/08\/2026/.test(days[0]) && /1 photo, 1 video/.test(days[0]) && /Tue 11\/10\/2026/.test(days[1]) && /1 photo, 1 video/.test(days[1]), "by the day taken (from the WhatsApp names): 1 photo, 1 video each");
  assert(/Add photos and videos/.test(doc.querySelector(".phl").textContent) && doc.querySelector('.phl input[type="file"]').getAttribute("accept") === "image/*,video/*", "Add photos and videos");

  console.log("2. All / Photos / Videos");
  const show = doc.querySelector('.phl .seg[aria-label="Show"]');
  assert(show && [...show.querySelectorAll("button")].map((b) => b.textContent).join("|") === "All|Photos|Videos", "a switch: All, Photos, Videos");
  await click(btn("Videos", show));
  assert(doc.querySelectorAll(".phl-ph").length === 2 && doc.querySelectorAll(".phl-ph.vid").length === 2, "Videos: the two videos");
  await click(btn("Photos", show));
  assert(doc.querySelectorAll(".phl-ph").length === 2 && !doc.querySelector(".phl-ph.vid"), "Photos: the two photos");
  await click(btn("All", show));
  assert(doc.querySelectorAll(".phl-ph").length === 4, "All: the four");

  console.log("3. A video plays in the slideshow");
  // no worker here (as on a first visit): the video is read whole first
  await click(tile("v2"));
  await wait(8);
  let sh = doc.querySelector(".phl-show");
  let v = sh && sh.querySelector("video");
  assert(v && v.getAttribute("src") === "blob:mock/" + blobN && reads.includes("v2") && v.hasAttribute("controls") && v.hasAttribute("playsinline"), "no worker: the video is read with the account and plays from the copy, with its controls");
  assert(/WhatsApp Video 2026-12-08/.test(sh.textContent) && /Open in Drive/.test(sh.textContent), "the slideshow names it, and offers Drive");
  v.dispatchEvent(new win.Event("error"));
  await wait(4);
  assert(/can't play here/.test(doc.querySelector(".phl-show").textContent) && doc.querySelector('.phl-vmsg a[href="https://drive.google.com/file/d/v2/view"]'), "a video the browser can't play: Play it in Drive");
  // the arrows seek in a video that has the focus; elsewhere they move on
  doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  await wait(6);
  assert(/2 of 4/.test(doc.querySelector(".phl-show").textContent) && doc.querySelector(".phl-show img"), "the arrow moves on to the photo next to it");
  doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(4);
  // the app's worker is there: the video streams through it (./__dv/<id>), and it gets the sign-in with the question
  const pinged = [];
  Object.defineProperty(win.navigator, "serviceWorker", {
    configurable: true,
    value: {
      controller: {
        postMessage(msg, ports) {
          pinged.push(msg);
          if (msg.type === "dv-ping" && ports && ports[0]) ports[0].postMessage({ dv: 1 });
        },
      },
      addEventListener() {},
      removeEventListener() {},
    },
  });
  win.MessageChannel = MessageChannel;
  const n0 = reads.length;
  await click(tile("v1"));
  await sleep(60);
  await settle(8);
  v = doc.querySelector(".phl-show video");
  assert(v && v.getAttribute("src") === "./__dv/v1?s=20869507&m=video%2Fmp4" && reads.length === n0, "with the worker: the video streams through it (nothing read whole)");
  assert(pinged.length && pinged[0].type === "dv-ping" && /^tok\d*$/.test(pinged[0].token), "the worker is asked first, and given the sign-in");
  doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(4);

  console.log("4. Adding videos");
  const fileIn = doc.querySelector('.phl input[type="file"]');
  Object.defineProperty(fileIn, "files", { value: [new win.File(["mp4"], "VID_20261210_112233.mp4", { type: "video/mp4" })], configurable: true });
  fileIn.dispatchEvent(new win.Event("change", { bubbles: true }));
  await wait(12);
  const small = Object.values(drive.files).find((f) => /video\/mp4/.test(f.mimeType || ""));
  assert(small && /^4623 Carrollton Ave - \d{4}-\d{2}-\d{2} \d{4}\.mp4$/.test(small.name) && small.parents[0] === "PICS", "a small video: sent in one request, named for the house and the time, into the photos folder");
  const big = new win.File([new Uint8Array(4200000)], "IMG_5521.MOV", { type: "video/quicktime" });
  Object.defineProperty(fileIn, "files", { value: [big], configurable: true });
  fileIn.dispatchEvent(new win.Event("change", { bubbles: true }));
  await sleep(60);
  await settle(4);
  const label = btn(/Uploading/, doc.querySelector(".phl"));
  assert(label && /50%/.test(label.textContent), "a big one goes in a resumable session, with its progress: " + (label && label.textContent.trim()));
  await sleep(150);
  await wait(10);
  assert(ups.length === 1 && ups[0].md.mimeType === "video/quicktime" && ups[0].md.parents[0] === "PICS" && /^4623 Carrollton Ave - .*\.MOV$/.test(ups[0].md.name) && ups[0].headers["X-Upload-Content-Length"] === "4200000", "the session: the video's type, size and name, into the photos folder");
  assert(puts.length === 1 && puts[0].m === "PUT" && /upload_id=S1/.test(puts[0].url) && puts[0].size === 4200000, "the video itself sent to the session");
  assert(/Add photos and videos/.test(doc.querySelector(".phl").textContent), "done: the button is back");

  console.log("5. The Overview");
  await click(nav(/^Overview$/));
  await wait();
  const lp = [...doc.querySelectorAll(".dcard")].find((c) => /Latest photos/.test(c.textContent));
  assert(lp && lp.querySelectorAll(".ov-photos .vid .ph-play").length === 2, "the latest photos include the videos, with a play mark");

  assert(t.errors.length === 0, "no errors " + t.errors.join(" | "));
  console.log("\nALL VIDEO TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
