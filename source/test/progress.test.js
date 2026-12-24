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
vm.runInContext(code + ";this.__g={vcStages,vcVerdict,vcMarkNote,vcRows,vcModel,vcErrText,vcLang,vcWeek,vcWeekLabel,vcRunText,vcState,vcTracks,vcBrief,vcSnapshot};", C);
const { vcStages, vcVerdict, vcMarkNote, vcRows, vcModel, vcErrText, vcLang, vcWeek, vcWeekLabel, vcRunText, vcState, vcTracks, vcBrief, vcSnapshot } = C.__g;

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
assert(vcModel("gemini-3.8-flash") === "Gemini 3.8 Flash" && vcModel("models/gemini-2.5-pro-001") === "Gemini 2.5 Pro" && vcModel("gemini-3.5-flash-lite") === "Gemini 3.5 Flash-Lite", "the model's name");
assert(vcLang("he") === "Hebrew" && vcLang("Hebrew") === "Hebrew" && vcLang("") === "", "the language in words");
const rows = vcRows({ videoDate: D, planned: st, result: { stages: [{ stage_id: "s1", seen: "done" }, { stage_id: "s3", seen: "not_started" }] } });
assert(rows.shown.map((x) => x.st.id).join() === "s1,s2" && rows.quiet.map((x) => x.st.id).join() === "s3", "listed: what the video shows and what's due; a stage not due and not started is only counted");
assert(/free quota/.test(vcErrText("no_credit")) && /Try again/.test(vcErrText("weird")), "errors in words");
console.log("1b. v144: tracks with a flip's give and take, and the short brief");
const S1 = { planStart: "2026-12-07", planEnd: "2026-12-11" };
assert(vcState(S1, "in_progress", "2026-12-16") === "moving" && vcState(S1, "in_progress", "2026-12-17") === "late", "still going up to 5 days after its planned end is on pace; after that it's late");
assert(vcState(S1, "not_started", "2026-12-12") === "later" && vcState(S1, "not_started", "2026-12-13") === "late", "not started up to 5 days after its planned start is fine; after that it's late");
assert(vcState({ planStart: "2026-12-28", planEnd: "2026-12-30" }, "in_progress", "2026-12-16") === "early" && vcState(S1, "not_shown", "2026-12-16") === "unseen" && vcState({ planStart: "2026-12-28", planEnd: "2026-12-30" }, "not_shown", "2026-12-16") === "later", "started well before its dates: early; due but not in the video: unseen; not due: later");
const TG = { rehab: { groups: [{ id: "g1", label: "Structure & systems" }, { id: "g2", label: "Exterior" }, { id: "g3", label: "Interior" }], milestones: [] } };
const tk = vcTracks({ videoDate: "2026-12-20", planned: [
  { id: "a", label: "Demo", status: "done", planStart: "2026-12-07", planEnd: "2026-12-11", group: "g1" },
  { id: "b", label: "Framing", status: "todo", planStart: "2026-12-14", planEnd: "2026-12-17", group: "g1" },
  { id: "c", label: "Roof", status: "todo", planStart: "2026-12-14", planEnd: "2026-12-17", group: "g2" },
  { id: "d", label: "Insulation", status: "todo", planStart: "2026-12-28", planEnd: "2026-12-29", group: "g3" },
  { id: "e", label: "Scope line", status: "done", planStart: "2026-12-07", planEnd: "2026-12-11" },
], result: { stages: [{ stage_id: "a", seen: "in_progress" }, { stage_id: "b", seen: "in_progress" }, { stage_id: "d", seen: "not_started" }] } }, TG);
assert(tk.map((x) => x.label + ":" + x.v).join("|") === "Structure & systems:behind|Exterior:unseen|Interior:later", "one row per Schedule group: behind, not in the video, not due yet (a stage marked done that the video didn't show isn't asked about)");
// v153: the contractor's own stages are in no group; and a stage that should be finished, in no video, isn't "on pace"
const tkc = vcTracks({ id: "snapshot", videoDate: "2026-12-24", planned: [
  { id: "a", label: "Demolition", status: "done", planStart: "2026-12-07", planEnd: "2026-12-11" },
  { id: "b", label: "Drywall and floors", status: "todo", planStart: "2026-12-14", planEnd: "2026-12-18" },
  { id: "c", label: "Kitchen", status: "todo", planStart: "2026-12-21", planEnd: "2026-12-25" },
  { id: "d", label: "Garage", status: "todo", planStart: "2027-01-18", planEnd: "2027-01-22" },
  { id: "e", label: "Permits", status: "todo", planStart: "2027-01-25", planEnd: "2027-01-29" },
  { id: "f", label: "Roof", status: "todo", planStart: "2026-12-14", planEnd: "2026-12-17", group: "g2" },
  { id: "h", label: "Gutters", status: "todo", planStart: "2026-12-21", planEnd: "2026-12-29", group: "g2" },
], result: { stages: [{ stage_id: "a", seen: "in_progress" }, { stage_id: "h", seen: "in_progress" }] } }, TG);
assert(tkc.map((x) => x.label + ":" + x.v).join("|") === "Demolition:behind|Drywall and floors:overdue|Kitchen:unseen|Exterior:overdue|2 more stages:later", "v153: each of the contractor's stages is a row of its own, the ones not due yet together; Exterior isn't on pace while its roof is a week late and in no video");
assert(tkc[0].line === "Still going (planned done by 12/11)." && tkc[1].line === "Should have been done by 12/18 and isn't in any video." && tkc[3].line === "Roof should have been done by 12/17 and isn't in any video. Under way: Gutters." && tkc[4].line === "Next: Garage, from 01/18.", "and each says why, in a line");
const SN1 = { id: "snapshot", videoDate: "2026-12-21", planned: [
  { id: "f", label: "Roof", status: "todo", planStart: "2026-12-14", planEnd: "2026-12-17", group: "g2" },
  { id: "h", label: "Siding", status: "todo", planStart: "2026-12-14", planEnd: "2026-12-17", group: "g2" },
  { id: "k", label: "Windows", status: "todo", planStart: "2026-12-22", planEnd: "2026-12-23", group: "g3" },
], result: { stages: [{ stage_id: "h", seen: "in_progress" }] } };
const s1 = vcTracks(SN1, TG),
  s2 = vcTracks(SN1, TG, "2026-12-24");
assert(s1.map((x) => x.v).join() === "pace,later" && s2.map((x) => x.v).join() === "overdue,unseen" && s2[0].line === "Roof should have been done by 12/17 and isn't in any video. Under way: Siding.", "where the job stands now: a stage no video has shown yet is judged by today, what a video showed by that video's day");
assert(/Demo still going \(planned done by 12\/11\)\. Under way: Framing\./.test(tk[0].line) && tk[1].line === "Not in the video: Roof." && tk[2].line === "Next: Insulation, from 12/28.", "each track in one line: what's late with its date, what's under way, what isn't in the video, or what's next");
assert(vcTracks({ videoDate: "2026-12-20", planned: [{ id: "x", label: "X" }], result: {} }, { rehab: {} }) === null, "a Schedule with no groups: no tracks");
const SN = vcSnapshot([
  { id: "new", status: "done", videoDate: "2026-12-20", at: "2026-12-21T10:00:00Z", fileIds: ["v9"], planned: [], result: { stages: [{ stage_id: "s1", seen: "done" }, { stage_id: "s2", seen: "not_shown" }], brief: { headline: "H" } } },
  { id: "old", status: "done", videoDate: "2026-12-09", at: "2026-12-10T10:00:00Z", fileIds: ["v1", "v2"], planned: [], result: { stages: [{ stage_id: "s1", seen: "in_progress" }, { stage_id: "s2", seen: "in_progress" }] } },
  { id: "run", status: "running", videoDate: "2026-12-21", fileIds: ["v10"] },
], mg);
const sb = {};
SN.chk.result.stages.forEach((x) => (sb[x.stage_id] = x));
assert(SN.latest.id === "new" && SN.videos === 3 && SN.from === "2026-12-09" && SN.chk.videoDate === "2026-12-20", "v148 snapshot: every finished check (3 videos, 12/09 to 12/20), as of the newest");
assert(sb.s1.seen === "done" && sb.s1.on === "2026-12-20" && sb.s2.seen === "in_progress" && sb.s2.on === "2026-12-09" && sb.s3.seen === "not_shown", "each stage as its newest video shows it; one the newest didn't show keeps its older reading and that day");
assert(vcSnapshot([{ id: "x", status: "running" }], mg) === null, "no finished check: no snapshot");
const ob = vcBrief({ summary: "Framing goes on upstairs. The bath is open.", concerns: ["c1", "c2", "c3", "c4"], questions: ["q1"] });
assert(ob.headline === "Framing goes on upstairs. The bath is open." && ob.attention.length === 3 && ob.ask.join() === "q1" && !ob.gemini, "a check from before the brief: its summary (cut to the first sentence when long), its first concerns and questions");

assert(vcWeek("2026-12-13") === "2026-12-13" && vcWeek("2026-12-16T18:00") === "2026-12-13" && vcWeek("2026-12-19") === "2026-12-13" && vcWeek("2026-12-20") === "2026-12-20" && vcWeek("2026-12-08") === "2026-12-06" && vcWeek("") === "", "v126: the work week, Sunday to Saturday");
assert(vcWeekLabel("2026-12-13") === "Week of 12/13–12/19" && vcWeekLabel("2026-11-29") === "Week of 11/29–12/05" && vcWeekLabel("") === "Undated videos", "the week in words");
assert(/within an hour/.test(vcErrText("timeout")) && /one of these videos/.test(vcErrText("video_failed", 2)), "several videos: errors say one of them");
assert(/Sending the 2 videos to Gemini/.test(vcRunText({ at: new Date().toISOString(), fileIds: ["a", "b"] }, Date.now())) && /4 to 8 minutes, longer when Google is busy/.test(vcRunText({ at: new Date().toISOString(), fileIds: ["a", "b"] }, Date.now())), "while several run: the count and the longer wait");
assert(/ofer started this check\. 12 min so far\. The report shows here once ofer opens this screen/.test(vcRunText({ at: new Date(Date.now() - 12.5 * 60000).toISOString() }, Date.now(), "ofer")), "v127: a teammate's check: who started it and when the report shows");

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
  const fC = drive.add(ADDR + ".json", deal(ADDR, "rehab", { photosUrl: "https://drive.google.com/drive/folders/PICS", mgmt: { closing: { date: "2026-11-20", price: 145000 }, rehab: { startDate: "2026-12-07", groups: [{ id: "g1", label: "Structure & systems" }, { id: "g2", label: "Interior" }], milestones: MS.map((m, i) => ({ ...m, group: i ? "g2" : "g1" })) }, log: [] } }));
  const OAK = "9 Oak St, Cleveland, OH 44102";
  drive.add(OAK + ".json", deal(OAK, "rehab", { photosUrl: "https://drive.google.com/drive/folders/OAKPICS", mgmt: { closing: { date: "2026-11-20", price: 145000 }, rehab: { startDate: "2026-12-07", milestones: MS }, log: [], videoChecks: [{ id: "co", week: "2026-12-06", fileIds: ["o1"], fileId: "o1", name: "oak.mp4", videoDate: "2026-12-08", at: new Date(Date.now() - 5.2 * 60000).toISOString(), by: "ofer@kappainv.com", status: "running", job: "JOFER", planned: [] }] } }));
  const tree = {
    OAKPICS: [{ id: "o1", name: "oak.mp4", mimeType: "video/mp4", createdTime: "2026-12-08T15:10:00Z", size: "9435386" }],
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
    gets = 0,
    letGo = null;
  const RESULT = {
    language: "he",
    summary: "Noa walks through the house: demolition is finished, drywall is going up upstairs. The kitchen hasn't been touched yet, and the back bedroom gets a new window opening that wasn't in the plan.",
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
    brief: { headline: "Demolition is wrapping up and drywall has started upstairs.", moved: ["Drywall going up upstairs"], attention: ["Wires hanging in the hall (V1 00:55)"], ask: ["When is the panel inspection?"] },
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
      if (mode === "down") throw new Error("network");
      if (mode === "gone") return { status: 404, body: { ok: false, error: "not_found" } };
      if (mode === "slow") {
        if (letGo) return { status: 404, body: { ok: false, error: "not_found" } };
        await new Promise((res) => (letGo = res));
        return { status: 200, body: { ok: true, status: "done", model: "gemini-3.6-flash", tokens: 1, result: RESULT } };
      }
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
  assert(/Sending the 2 videos to Gemini/.test(wk(W).textContent) && /longer when Google is busy\. You can leave this screen: the report will be here when you come back/.test(wk(W).textContent) && /Checking…/.test(wk(W).textContent), "while it runs: Checking…, the step it's on and how long it can take");
  for (let i = 0; i < 60 && !/keeps trying/.test(wk(W).textContent) && !doc.querySelector(".vc-inline .vc-report"); i++) await wait(2);
  assert(/Google's free tier is overloaded, so the check keeps trying on its own, for up to an hour/.test(wk(W).textContent), "Google overloaded: says the check keeps trying");
  for (let i = 0; i < 60 && !doc.querySelector(".vc-inline .vc-report"); i++) await wait(4);
  const rep = doc.querySelector(".vc-inline .vc-report");
  assert(rep && calls.filter((c) => c.kind === "get").every((c) => c.body.job === "J1" && c.body.googleToken), "asked for the result with the job until it was done; the report opens");
  assert(/Gemini 3\.8 Flash/.test(rep.textContent) && !/Noa walks through the house/.test(rep.textContent), "the model; the long summary waits under Show details");
  assert(/2 videos, as of 12\/16\/2026/.test(rep.querySelector(".vc-title").textContent) && /Week of 12\/13–12\/19 · 2 videos/.test(rep.querySelector(".vc-title").textContent), "the week and the count, as of the last video");
  console.log("v144: it opens on the brief and the tracks");
  assert(rep.classList.contains("vc-short") && rep.querySelector(".vc-head").textContent === "Demolition is wrapping up and drywall has started upstairs.", "one line on where the job stands");
  const boxes = [...rep.querySelectorAll(".vc-box")].map((x) => x.textContent);
  assert(boxes.length === 3 && /^Moved.*Drywall going up upstairs/.test(boxes[0]) && /^Needs attention.*Wires hanging in the hall/.test(boxes[1]) && /^Ask the contractor.*panel inspection/.test(boxes[2]), "what moved, what needs attention, what to ask the contractor");
  const trk = [...rep.querySelectorAll(".vc-track")].map((x) => x.textContent);
  assert(trk.length === 2 && /^Structure & systemsOn paceUnder way: Demolition\.$/.test(trk[0]) && /^InteriorOn paceUnder way: Drywall and flooring\.$/.test(trk[1]), "one line per Schedule group: Demolition a few days past its dates still counts as on pace");
  assert(/Before paying:.*marked done in the app, but the video shows work still going on Demolition/.test(rep.querySelector(".vc-pay").textContent), "before paying: marked done, still going in the video");
  assert(!rep.querySelector("[data-stage]") && !/panel is still open/.test(rep.textContent) && !/What was said/.test(rep.textContent) && !rep.querySelector(".vc-legend"), "stages, evidence, the transcript and the video list wait under Show details");
  assert(/Each stage, the full summary, every concern and question, what was said/.test(rep.querySelector(".vc-more").textContent), "says what the details hold");
  await click(btn("Show details", rep));
  const r = (id) => rep.querySelector(`[data-stage="${id}"]`);
  const leg = [...rep.querySelectorAll(".vc-legend li")].map((x) => x.textContent);
  assert(leg.length === 2 && /Video 1.*Dec 15th.*12\/15\/2026/.test(leg[0]) && /Video 2.*Dec 16th.*12\/16\/2026/.test(leg[1]), "details: which video is Video 1 and Video 2, with their days");
  assert(/kitchen hasn't been touched/.test(rep.querySelector(".vc-sum").textContent) && /panel is still open/.test(r("s1").textContent) && /Said: “the panel goes in next week”/.test(r("s1").textContent) && /Video: Under way · Schedule: Done by 12\/11/.test(r("s1").textContent) && /drywall upstairs/.test(r("s2").textContent), "details: the whole summary and each stage with what the video shows and what was said");
  assert(!r("s3") && /1 more stage not due yet and not started, as planned/.test(rep.textContent), "Kitchen: not due and not in the video, counted, not listed");
  assert(/Concerns/.test(rep.textContent) && /panel inspection/.test(rep.textContent) && /new window opening/.test(rep.textContent), "details: concerns, questions and other work");
  await click(btn("What was said (Hebrew)", rep));
  assert(/שלום, אנחנו בבית בקרולטון/.test(rep.querySelector(".vc-tr-body").textContent), "what was said, with its time");
  assert([...rep.querySelectorAll(".vc-tr-h")].map((x) => x.textContent).join("|") === "Video 1 · renovation update Dec 15th.mp4|Video 2 · renovation update Dec 16th.mp4", "split by video");
  await click(btn("Hide details", rep));
  assert(rep.classList.contains("vc-short") && !rep.querySelector(".vc-tr-body") && !rep.querySelector("[data-stage]"), "Hide details: back to the short view");
  console.log("v148: the report sits under its own week; View the check opens and closes it");
  assert(rep.closest(".vc-week") === wk(W) && /Check again/.test(wk(W).textContent) && /Hide the check/.test(wk(W).textContent), "the finished report opens under its own week, which offers Hide the check and Check again");
  await click(btn("Hide the check", wk(W)));
  assert(!doc.querySelector(".vc-inline .vc-report") && /View the check/.test(wk(W).textContent), "Hide the check closes it");
  await click(btn("View the check", wk(W)));
  assert(wk(W).querySelector(".vc-inline .vc-report[data-check]"), "View the check opens it again, right under the week (it used to open below every week, out of sight)");
  console.log("v148: where the job stands, from every check");
  const snap = doc.querySelector("[data-snapshot]");
  assert(snap && snap.compareDocumentPosition(doc.querySelector(".vc-videos")) & 4, "the snapshot sits above the videos");
  assert(/From 2 videos checked, 12\/16/.test(snap.querySelector(".vc-title").textContent) && /Newest video, 12\/16: Demolition is wrapping up/.test(snap.querySelector(".vc-head").textContent), "from how many videos, and the newest check's line");
  assert([...snap.querySelectorAll(".vc-track")].length === 2 && /Before paying/.test(snap.textContent) && /Wires hanging/.test(snap.textContent) && /panel inspection/.test(snap.textContent), "the tracks, what needs attention, what to ask and before paying");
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
  const D1 = "2026-12-06";
  const realNow = win.Date.now;
  const later = (min) => (win.Date.now = () => realNow.call(win.Date) + min * 60 * 1000);
  later(50);
  for (let i = 0; i < 12; i++) await wait(4);
  assert(/Checking…/.test(wk(D1).textContent), "v127: 50 minutes in, n8n says it's still trying: the app keeps waiting");
  mode = "down";
  later(70);
  for (let i = 0; i < 60 && !/within an hour/.test(wk(D1).textContent); i++) await wait(4);
  assert(/didn't finish within an hour/.test(wk(D1).textContent) && /Check against the Schedule/.test(wk(D1).textContent), "n8n doesn't answer for over an hour: the app stops waiting, and the button is back");
  const chks = async () => {
    await sleep(2000);
    await wait(10);
    return JSON.parse(drive.files[fC].content).mgmt.videoChecks;
  };
  const weekChk = async () => (await chks()).find((c) => c.week === D1);
  assert((await weekChk()).job === "J1", "but the check's id is kept");

  console.log("5. v127: a check that finished while nobody was on the screen");
  mode = "ok";
  gets = 9;
  await click(nav(/^Overview$/));
  await wait();
  await click(nav(/^Progress check$/));
  for (let i = 0; i < 60 && !/(View|Hide) the check/.test(wk(D1).textContent); i++) await wait(4);
  assert(/(View|Hide) the check/.test(wk(D1).textContent) && !/within an hour/.test(wk(D1).textContent), "one the app had given up on: asked about once more on coming back, and its report arrives");
  mode = "hang";
  await click(btn("Check again", wk(D1)));
  for (let i = 0; i < 60 && !/Gemini is watching/.test(wk(D1).textContent); i++) await wait(4);
  await click(nav(/^Overview$/));
  await wait();
  mode = "ok";
  later(70 + 11 * 60);
  await click(nav(/^Progress check$/));
  await wait(2);
  for (let i = 0; i < 60 && /Checking…/.test(wk(D1).textContent); i++) await wait(4);
  assert(/(View|Hide) the check/.test(wk(D1).textContent) && !/didn't finish/.test(wk(D1).textContent), "coming back 11 hours later: the report arrives (the app used to say it didn't finish, without asking)");
  win.Date.now = realNow;
  const c1 = await weekChk();
  assert(c1.status === "done" && c1.result.stages.length === 3 && !c1.job, "and it's kept with the deal");

  console.log("6. v127: the answer on its way while the screen is left; a teammate's check");
  mode = "hang";
  await click(btn("Check again", wk(D1)));
  for (let i = 0; i < 60 && !/Gemini is watching/.test(wk(D1).textContent); i++) await wait(4);
  mode = "slow";
  for (let i = 0; i < 60 && !letGo; i++) await wait(2);
  assert(letGo, "the app asked, n8n is answering");
  await click(nav(/^Overview$/));
  await wait();
  mode = "gone"; // n8n hands a finished check over once
  letGo();
  await wait(6);
  await click(nav(/^Progress check$/));
  await wait(12);
  assert(/(View|Hide) the check/.test(wk(D1).textContent) && !/no longer in n8n/.test(wk(D1).textContent), "the report that arrived after the screen was left is kept");
  mode = "gone"; // what n8n tells anyone but the one who started it
  const n0 = calls.length;
  await click(nav(/^Active projects/));
  await wait();
  await click(row("9 Oak St"));
  await wait();
  await click(nav(/^Progress check$/));
  await wait(12);
  await sleep(1200);
  await wait(6);
  const ow = wk(D1);
  assert(/ofer started this check\. 5 min so far\. The report shows here once ofer opens this screen/.test(ow.textContent) && calls.length === n0, "a check Ofer started: says so, and this app doesn't ask n8n for it (it used to mark it lost for both)");
  assert(!t.errors.filter((e) => !/act\(|ReactDOMTestUtils|Warning/.test(e)).length, "no errors: " + t.errors.slice(0, 2).join(" | "));
  console.log("Progress check: all passed");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
