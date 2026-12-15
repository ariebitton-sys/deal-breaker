// v124: Progress check — a video update from the project manager checked against the Schedule. The app sends the
// video's Drive id, the day it was taken and every Schedule stage (with its planned dates and line items) to n8n,
// where Gemini watches it; the app asks for the result until it's done, then shows each stage: where the Schedule
// says it should be that day, what the video shows, and on schedule / ahead / behind / due but not in the video,
// plus where the video and what's marked done disagree.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

// ---------- the engine ----------
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console };
vm.createContext(C);
vm.runInContext(code + ";this.__g={vcStages,vcVerdict,vcMarkNote,vcRows,vcModel,vcErrText,vcLang,vcWeek,vcWeekLabel,vcRunText};", C);
const { vcStages, vcVerdict, vcMarkNote, vcRows, vcModel, vcErrText, vcLang, vcWeek, vcWeekLabel, vcRunText } = C.__g;

console.log("1. Engine: the stages sent, and the verdicts");
const MS = [
  { id: "s1", label: "Demolition", status: "done", items: [{ name: "Selective demolition" }, { name: "200-amp panel" }] },
  { id: "s2", label: "Drywall and flooring", status: "todo", items: [{ name: "Drywall" }] },
  { id: "s3", label: "Kitchen", status: "todo" },
  { id: "s4", label: "  ", status: "todo" },
];
const mg = { closing: { date: "2026-11-20" }, rehab: { startDate: "2026-12-07", milestones: MS } };
const st = vcStages(mg, "2026-12-15");
assert(st.length === 3 && st.map((s) => s.id).join() === "s1,s2,s3", "every named stage, in the Schedule's order (a blank one is left out)");
assert(st[0].planStart === "2026-12-07" && st[0].planEnd === "2026-12-11" && st[1].planStart === "2026-12-14" && st[1].planEnd === "2026-12-18" && st[2].planStart === "2026-12-21", "with the Schedule's dates: 12/07–12/11, 12/14–12/18, from 12/21");
assert(st[0].items.join("|") === "Selective demolition|200-amp panel" && st[2].items.length === 0 && st[0].status === "done", "with its line items and what's marked in the app");
const D = "2026-12-16";
assert(vcVerdict(st[0], "done", D) === "on" && vcVerdict(st[0], "in_progress", D) === "behind", "due done (12/11): done is on schedule, under way is behind");
assert(vcVerdict(st[1], "in_progress", D) === "on" && vcVerdict(st[1], "done", D) === "ahead" && vcVerdict(st[1], "not_started", D) === "behind" && vcVerdict(st[1], "not_started", "2026-12-14") === "on", "under way (12/14–12/18): under way is on, done is ahead, not started is behind (but not on its first day)");
assert(vcVerdict(st[2], "in_progress", D) === "ahead" && vcVerdict(st[2], "not_started", D) === "on" && vcVerdict(st[2], "not_shown", D) === "quiet", "not due yet: started is ahead, not started is fine, not in the video says nothing");
assert(vcVerdict(st[1], "not_shown", D) === "missing" && vcVerdict(st[0], "not_shown", D) === "missing", "due but not in the video: flagged");
assert(vcVerdict({ id: "x" }, "done", D) === "nodate", "a stage with no dates: just what the video shows");
assert(/Marked done in the app/.test(vcMarkNote(st[0], "in_progress")) && /isn't marked done/.test(vcMarkNote(st[1], "done")) && !vcMarkNote(st[0], "done"), "the video against what's marked done, both ways");
assert(vcModel("gemini-3.8-flash") === "Gemini 3.8 Flash" && vcModel("models/gemini-2.5-pro-001") === "Gemini 2.5 Pro", "the model's name");
assert(vcLang("he") === "Hebrew" && vcLang("Hebrew") === "Hebrew" && vcLang("") === "", "the language in words");
const rows = vcRows({ videoDate: D, planned: st, result: { stages: [{ stage_id: "s1", seen: "done" }, { stage_id: "s3", seen: "not_started" }] } });
assert(rows.shown.map((x) => x.st.id).join() === "s1,s2" && rows.quiet.map((x) => x.st.id).join() === "s3", "listed: what the video shows and what's due; a stage not due and not started is only counted");
assert(/free quota/.test(vcErrText("no_credit")) && /Try again/.test(vcErrText("weird")), "errors in words");
assert(vcWeek("2026-12-13") === "2026-12-13" && vcWeek("2026-12-16T18:00") === "2026-12-13" && vcWeek("2026-12-19") === "2026-12-13" && vcWeek("2026-12-20") === "2026-12-20" && vcWeek("2026-12-08") === "2026-12-06" && vcWeek("") === "", "v126: the work week, Sunday to Saturday");
assert(vcWeekLabel("2026-12-13") === "Week of 12/13–12/19" && vcWeekLabel("2026-11-29") === "Week of 11/29–12/05" && vcWeekLabel("") === "Undated videos", "the week in words");
assert(/within 15 minutes/.test(vcErrText("timeout")) && /within 21 minutes/.test(vcErrText("timeout", 2)) && /one of these videos/.test(vcErrText("video_failed", 2)), "several videos: 6 more minutes for each extra one, and errors say one of them");
assert(/Sending the 2 videos to Gemini/.test(vcRunText({ at: new Date().toISOString(), fileIds: ["a", "b"] }, Date.now())) && /4 to 8 minutes, and up to 21/.test(vcRunText({ at: new Date().toISOString(), fileIds: ["a", "b"] }, Date.now())), "while several run: the count and the longer wait");

(async () => {
  console.log("2. The Progress check in a deal in rehab");
  const drive = makeDrive();
  const ADDR = "4623 Carrollton Ave, Indianapolis, IN 46205";
  const txn = () => {
    const b = {};
    ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
    return b;
  };
  const deal = (address, stage, extra) => ({
    address, sqft: 1300, holdMonths: 5, arv: 375000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 128000, pm: { type: "flat", val: 0 },
    loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
    taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage, ...extra,
  });
  const fC = drive.add(ADDR + ".json", deal(ADDR, "rehab", { photosUrl: "https://drive.google.com/drive/folders/PICS", mgmt: { closing: { date: "2026-11-20", price: 145000 }, rehab: { startDate: "2026-12-07", milestones: MS }, log: [] } }));
  const tree = {
    PICS: [
      { id: "p1", name: "WhatsApp Image 2026-12-08 at 16.02.40.jpeg", mimeType: "image/jpeg", createdTime: "2026-12-08T15:00:00Z", size: "210000" },
      { id: "v1", name: "WhatsApp Video 2026-12-08 at 16.05.02.mp4", mimeType: "video/mp4", createdTime: "2026-12-08T15:10:00Z", size: "9435386", videoMediaMetadata: { durationMillis: "125000" } },
      { id: "v2", name: "renovation update Dec 16th.mp4", mimeType: "video/mp4", createdTime: "2026-12-16T18:00:00Z", size: "27303514", videoMediaMetadata: { durationMillis: "150000" } },
      { id: "v3", name: "renovation update Dec 15th.mp4", mimeType: "video/mp4", createdTime: "2026-12-15T17:00:00Z", size: "17303514", videoMediaMetadata: { durationMillis: "95000" } },
    ],
  };
  const base = drive.handle;
  drive.handle = async (url, opts = {}) => {
    const u = new URL(url);
    const q = u.searchParams.get("q") || "";
    if (u.pathname === "/drive/v3/files" && /mimeType contains 'image\/'/.test(q)) return { ok: true, status: 200, json: async () => ({ files: tree[(q.match(/'([^']+)' in parents/) || [])[1]] || [] }) };
    return base(url, opts);
  };
  const calls = [];
  let mode = "ok",
    gets = 0;
  const RESULT = {
    language: "he",
    summary: "Ilanit walks through the house: demolition is finished, drywall is going up upstairs. The kitchen hasn't been touched yet, and the back bedroom gets a new window opening that wasn't in the plan.",
    transcript: [
      { t: "00:03", text: "שלום, אנחנו בבית בקרולטון", v: 1 },
      { t: "00:05", text: "זה הסרטון השני", v: 2 },
    ],
    stages: [
      { stage_id: "s1", seen: "in_progress", confidence: "high", evidence: "00:40 the panel is still open", said: "the panel goes in next week", items_done: ["Selective demolition"] },
      { stage_id: "s2", seen: "in_progress", confidence: "medium", evidence: "01:10 drywall upstairs" },
      { stage_id: "s3", seen: "not_shown", confidence: "low", evidence: "" },
    ],
    extra_work: ["A new window opening in the back bedroom"],
    concerns: ["Wires hanging at 00:55"],
    questions: ["When is the panel inspection?"],
  };
  const t = await boot({
    drive,
    settings: { clientId: "c", folderId: "f" },
    videoCheck: async (kind, body) => {
      calls.push({ kind, body });
      if (kind === "start") {
        if (mode === "off") return { status: 404, body: { code: 404, message: "The requested webhook is not registered." } };
        if (mode === "quota") return { status: 429, body: { ok: false, error: "no_credit" } };
        return { ok: true, job: "J1" };
      }
      gets++;
      // (the answer's own "status" is the check's, so it goes in a body with the HTTP status)
      if (mode === "fail") return { status: 200, body: { ok: true, status: "failed", error: "video_failed" } };
      if (mode === "hang") return { status: 200, body: { ok: true, status: "running", step: "watching" } };
      if (gets < 4) return { status: 200, body: { ok: true, status: "running", step: gets < 2 ? "" : "retrying" } };
      return { status: 200, body: { ok: true, status: "done", model: "gemini-3.8-flash", tokens: 20729, result: RESULT } };
    },
  });
  const { doc, win, click, btn, settle, sleep, nav } = t;
  win.__vcPoll = 400;
  win.URL.createObjectURL = () => "blob:mock/1";
  const wait = async (n = 10) => {
    await sleep(30);
    await settle(n);
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  const items = () => [...doc.querySelectorAll(".sidebar [data-pnav]")].map((x) => x.dataset.pnav);
  const row = (s) => [...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(s));
  await click(nav(/^Active projects/));
  await wait();
  await click(row("4623 Carrollton"));
  await wait();
  assert(items().includes("progress") && items().indexOf("progress") === items().indexOf("schedule") + 1, "in rehab: Progress check, under Project management after the Schedule");
  await click(nav(/^Progress check$/));
  await wait(12);
  const vids = [...doc.querySelectorAll(".vc-vid")];
  assert(vids.length === 3 && vids.map((x) => x.dataset.video).join() === "v2,v3,v1", "the photos folder's videos (no photos), newest first");
  assert(/12\/16\/2026/.test(vids[0].textContent) && /2:30/.test(vids[0].textContent), "each with the day taken and its length");
  const weeks = [...doc.querySelectorAll(".vc-week")];
  const wk = (w) => doc.querySelector(`.vc-week[data-week="${w}"]`);
  const W = "2026-12-13";
  assert(weeks.map((x) => x.dataset.week).join() === "2026-12-13,2026-12-06" && /Week of 12\/13–12\/19/.test(weeks[0].textContent) && /Week of 12\/06–12\/12/.test(weeks[1].textContent), "v126: grouped by work week, newest week first");
  assert(weeks[0].querySelectorAll(".vc-tick").length === 2 && [...weeks[0].querySelectorAll(".vc-tick")].every((x) => x.checked) && !weeks[1].querySelector(".vc-tick"), "a week with 2 videos: a tick box on each, both ticked; a week with one has none");
  assert(/Check these 2 videos together/.test(weeks[0].textContent) && /Check against the Schedule/.test(weeks[1].textContent), "one button per week: both together, or the one video");
  const tick = async (id, on) => {
    const x = doc.querySelector(`[data-video="${id}"] .vc-tick`);
    if (x.checked !== on) await click(x);
    await settle(4);
  };
  await tick("v3", false);
  assert(/Check this video/.test(wk(W).textContent) && doc.querySelector('[data-video="v3"]').classList.contains("off"), "untick one: Check this video, and the unticked one is greyed");
  await tick("v3", true);
  assert(/Check these 2 videos together/.test(wk(W).textContent), "tick it again: both");

  console.log("3. A check of the week's 2 videos: started, followed, and shown");
  await click(btn("Check these 2 videos together", wk(W)));
  await wait(4);
  const s0 = calls.find((c) => c.kind === "start");
  assert(s0 && s0.body.videos.map((x) => x.fileId + "@" + x.videoDate).join() === "v3@2026-12-15,v2@2026-12-16" && s0.body.videoDate === "2026-12-16" && s0.body.address === ADDR && s0.body.googleToken, "sent: both videos oldest first with the day each was taken, as of the last day, the house and the Google sign-in");
  assert(s0.body.stages.length === 3 && s0.body.stages[1].planStart === "2026-12-14" && s0.body.stages[0].items.length === 2, "with every Schedule stage, its dates and line items");
  assert(/Sending the 2 videos to Gemini/.test(wk(W).textContent) && /up to 21 when Google is busy/.test(wk(W).textContent) && /Checking…/.test(wk(W).textContent), "while it runs: Checking…, the step it's on and how long it can take");
  for (let i = 0; i < 60 && !/backup model/.test(wk(W).textContent) && !doc.querySelector(".vc-report"); i++) await wait(2);
  assert(/Google's free tier is busy, so the check is trying Gemini's backup model/.test(wk(W).textContent), "Google busy: says the check moved to the backup model");
  for (let i = 0; i < 60 && !doc.querySelector(".vc-report"); i++) await wait(4);
  const rep = doc.querySelector(".vc-report");
  assert(rep && calls.filter((c) => c.kind === "get").every((c) => c.body.job === "J1" && c.body.googleToken), "asked for the result with the job until it was done; the report opens");
  assert(/Gemini 3\.8 Flash/.test(rep.textContent) && /Ilanit walks through the house/.test(rep.textContent), "the model and the summary");
  assert(/2 videos watched together, as of 12\/16\/2026/.test(rep.querySelector(".vc-title").textContent) && /Week of 12\/13–12\/19 · 2 videos/.test(rep.querySelector(".vc-title").textContent), "the week and the count, as of the last video");
  const leg = [...rep.querySelectorAll(".vc-legend li")].map((x) => x.textContent);
  assert(leg.length === 2 && /Video 1.*Dec 15th.*12\/15\/2026/.test(leg[0]) && /Video 2.*Dec 16th.*12\/16\/2026/.test(leg[1]), "which video is Video 1 and Video 2, with their days");
  const r = (id) => rep.querySelector(`[data-stage="${id}"]`);
  assert(rep.classList.contains("vc-short") && !/kitchen hasn't been touched/.test(rep.querySelector(".vc-sum").textContent), "it opens short: the summary's first sentence only");
  assert(r("s1").classList.contains("v-behind") && /Done by 12\/11/.test(r("s1").textContent) && /Video: Under way/.test(r("s1").textContent) && !/panel is still open/.test(r("s1").textContent), "Demolition: due done by 12/11, the video shows it under way — behind, in one line");
  await click(r("s1").querySelector("button.vc-row-top"));
  assert(/panel is still open/.test(r("s1").textContent) && /Said: “the panel goes in next week”/.test(r("s1").textContent) && !/drywall upstairs/.test(r("s2").textContent), "a tap on a stage opens what the video shows and what was said, for that stage only");
  await click(r("s1").querySelector("button.vc-row-top"));
  assert(!/panel is still open/.test(r("s1").textContent), "a second tap closes it");
  assert(r("s2").classList.contains("v-on") && /Under way, 12\/14–12\/18/.test(r("s2").textContent), "Drywall: under way as planned — on schedule");
  assert(!r("s3") && /1 more stage not due yet and not started, as planned/.test(rep.textContent), "Kitchen: not due and not in the video — counted, not listed");
  assert(/Check before paying/.test(rep.textContent) && /Marked done in the app, but the video shows it isn't finished/.test(rep.querySelector(".vc-marks").textContent), "marked done but unfinished in the video: check before paying, shown in the short view");
  const chips = [...rep.querySelectorAll(".vc-tally .vc-pill")].map((x) => x.textContent);
  assert(chips.join("|") === "1 on schedule|1 behind", "the tally as chips");
  assert(/Concerns \(1\)/.test(rep.textContent) && /Wires hanging/.test(rep.textContent) && !/panel inspection/.test(rep.textContent) && !/new window opening/.test(rep.textContent) && !/What was said/.test(rep.textContent), "short view: concerns shown; questions, other work and what was said left for the full report");
  assert(/Adds what the video shows for each stage, 1 question for the project manager, other work seen, what was said/.test(rep.querySelector(".vc-more").textContent), "says what the full report adds");
  await click(btn("Show the full report", rep));
  assert(rep.classList.contains("vc-full") && /kitchen hasn't been touched/.test(rep.querySelector(".vc-sum").textContent) && /panel is still open/.test(r("s1").textContent) && /drywall upstairs/.test(r("s2").textContent), "the full report: the whole summary and every stage's details");
  assert(/panel inspection/.test(rep.textContent) && /new window opening/.test(rep.textContent), "with the questions for the project manager and other work");
  await click(btn("What was said (Hebrew)", rep));
  assert(/שלום, אנחנו בבית בקרולטון/.test(rep.querySelector(".vc-tr-body").textContent), "what was said, with its time");
  assert([...rep.querySelectorAll(".vc-tr-h")].map((x) => x.textContent).join("|") === "Video 1 · renovation update Dec 15th.mp4|Video 2 · renovation update Dec 16th.mp4", "split by video");
  await click(btn("Show less", rep));
  assert(rep.classList.contains("vc-short") && !rep.querySelector(".vc-tr-body") && !/drywall upstairs/.test(r("s2").textContent), "Show less: back to the short view");
  assert(/Check again/.test(wk(W).textContent) && /View the check/.test(wk(W).textContent), "the video now offers View the check and Check again");
  await sleep(2000);
  await wait(10);
  const saved = JSON.parse(drive.files[fC].content);
  const vc = saved.mgmt.videoChecks;
  assert(vc && vc.length === 1 && vc[0].status === "done" && vc[0].fileIds.join() === "v3,v2" && vc[0].week === W && vc[0].videoDate === "2026-12-16" && vc[0].planned.length === 3 && vc[0].result.stages.length === 3 && !vc[0].job, "kept with the deal: both videos, the week, the result and the stages as they were planned");
  assert(saved.mgmt.log.some((l) => /Progress check: Gemini checked 2 videos from the week of 12\/13–12\/19/.test(l.text)), "noted in the Activity log");
  await tick("v3", false);
  assert(/Check this video/.test(wk(W).textContent), "untick one after a check: a check of just the other");
  await tick("v3", true);
  assert(/Check again/.test(wk(W).textContent), "the same two again: Check again");

  console.log("4. When it doesn't work");
  mode = "quota";
  await click(btn("Check against the Schedule", wk("2026-12-06")));
  await wait(4);
  assert(/free quota/.test(wk("2026-12-06").textContent), "Gemini's free quota used up: said in words");
  mode = "off";
  await click(btn("Check against the Schedule", wk("2026-12-06")));
  await wait(4);
  assert(/isn't switched on in n8n yet/.test(wk("2026-12-06").textContent), "the n8n workflow not switched on yet: said so");
  mode = "fail";
  gets = 0;
  await click(btn("Check against the Schedule", wk("2026-12-06")));
  for (let i = 0; i < 60 && !/couldn't process/.test(wk("2026-12-06").textContent); i++) await wait(4);
  assert(/couldn't process this video/.test(wk("2026-12-06").textContent), "Gemini couldn't process the video: said so, and Check again");
  mode = "hang";
  await click(btn("Check against the Schedule", wk("2026-12-06")));
  for (let i = 0; i < 60 && !/Gemini is watching the video and comparing/.test(wk("2026-12-06").textContent); i++) await wait(4);
  assert(/Gemini is watching the video and comparing/.test(wk("2026-12-06").textContent), "a check that never ends: first it shows the step");
  const realNow = win.Date.now;
  win.Date.now = () => realNow.call(win.Date) + 17 * 60 * 1000;
  for (let i = 0; i < 60 && !/within 15 minutes/.test(wk("2026-12-06").textContent); i++) await wait(4);
  win.Date.now = realNow;
  assert(/didn't finish within 15 minutes/.test(wk("2026-12-06").textContent) && /Check against the Schedule/.test(wk("2026-12-06").textContent), "after 16 minutes the app stops waiting on its own: an error in words, and the button is back");
  assert(!t.errors.filter((e) => !/act\(|ReactDOMTestUtils|Warning/.test(e)).length, "no errors: " + t.errors.slice(0, 2).join(" | "));
  console.log("Progress check: all passed");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
