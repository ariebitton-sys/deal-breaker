// v162: the Walkthrough stage, between Analyzing and Under contract. (Arie, December 27, 2026: another stage in the
// pipeline, "scheduled for walkthrough"; and he agreed to call it Walkthrough, since a deal waits there for a decision
// after the visit too, to keep the grade until there's a contract, and that a deal can skip it.)
process.env.TZ = "Asia/Jerusalem"; // the team's clock, seven hours ahead of the houses
const fs = require("fs"),
  path = require("path"),
  vm = require("vm");
const { boot, makeDrive } = require("./harness");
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
const us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const md = (iso) => us(iso).slice(0, 5);

// ---------- the rules ----------
const code = fs.readFileSync(path.join(__dirname, "..", "dist", "app.js"), "utf8").replace(/ReactDOM\.createRoot\([^;]+;\s*$/, "");
const C = { console, setTimeout, clearTimeout, Intl, Date, Math, JSON, React: new Proxy({}, { get: () => () => ({}) }), ReactDOM: {}, window: { addEventListener() {} }, document: { addEventListener() {}, querySelector: () => null }, navigator: {}, localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {} } };
C.window.window = C.window;
vm.createContext(C);
vm.runInContext(code + ";this.G={STAGES,isEarly,isGraded,stageBefore,stageActs,foundTime,foundAccess,houseZone,zoneMs,visitHere,visitState,visitStart,visitPeople,visitGoing,walkNextOf,summarizeDeal,attentionFor,upcomingFor,cardRows,dealChanges,logChanges,logUntold,mergeDeal,dealGrade,dealProfit,mergeMgmt,projectHidden,dashOfStage,normDash,stageCounts,stageOk};", C);
const G = C.G;
const J = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
const IN = "11 Visit St, Indianapolis, IN 46201";

console.log("1. The stage");
assert(G.STAGES.map((s) => s.key).join() === "analyzing,walk,contract,rehab,market,sold", "six stages, the walkthrough second");
assert(G.isEarly("walk") && !G.isEarly("contract") && G.isGraded("walk") && G.isGraded("dead", "walk") && !G.isGraded("contract"), "still before a contract: it has a grade, and so does one that died there");
assert(["profit", "tasks", "forecast", "liens", "schedule"].every((k) => J(G.projectHidden("walk")).includes(k)) && !J(G.projectHidden("walk")).includes("expenses"), "a deal's menu there is the analysis's");
assert(G.dashOfStage("walk") === "leads" && G.normDash("walk") === "leads" && G.stageOk("walk", "analyzing") && !G.stageOk("walk", "active"), "it belongs to Properties, in the expense search too");
let c = G.stageCounts([{ id: 1 }, { id: 2 }, { id: 3 }], { 1: { st: "analyzing" }, 2: { st: "walk" }, 3: { st: "contract" } });
assert(c.leads === 2 && c.active === 1 && c.all === 3, "and is counted there");
const B = (st, h) => (G.stageBefore(st, h) || {}).key;
assert(B("contract", []) === "analyzing" && B("contract", [{ stage: "walk" }, { stage: "contract" }]) === "walk" && B("contract", [{ stage: "walk" }, { stage: "analyzing" }, { stage: "contract" }]) === "analyzing", "back from a contract: to where the deal came from");
assert(B("walk") === "analyzing" && B("rehab") === "contract" && !B("analyzing"), "and from the others, one stage");
let a = G.stageActs("analyzing", [], []);
assert(a.next.key === "walk" && a.also.key === "contract" && !a.prev, "from the analysis: a walkthrough, or straight to a contract");
a = G.stageActs("analyzing", [], [{ status: "Accepted", amount: 1 }]);
assert(a.next.key === "contract" && a.also.key === "walk", "once an offer was accepted, the contract comes first");
assert(!G.stageActs("walk", [], []).also && G.stageActs("walk", [], []).next.key === "contract", "from the walkthrough: a contract");

console.log("2. What an email says about a visit");
assert(["12.16.2026 at 3:30pm", "1230 to 1:30 PM", "12/29 11-1pm", "3-5pm", "Sat 1/3 10:00 AM - 11:00 AM"].map(G.foundTime).join() === "15:30,12:30,11:00,15:00,10:00", "its hour, the start of a range");
assert(["Lockbox", "12/29", "Monday 12/28 offered by the seller", "TBD", "580 Oak"].map(G.foundTime).join("") === "", "none where there's none");
assert(G.foundAccess("Vacant on Lockbox") === "Vacant on Lockbox" && G.foundAccess("Access with 24 hours notice") && G.foundAccess("12/29") === "" && G.foundAccess("TBD") === "", "how to get in, when it says");
let s = J(G.visitStart(G.mergeMgmt({ found: { showing: "12/29 at 2pm", sent: "2026-12-20" } }), "2026-12-27"));
assert(s.date === "2026-12-29" && s.time === "14:00" && s.fromMail, "the window opens with the email's day and hour");
s = J(G.visitStart(G.mergeMgmt({ found: { showing: "12/20", sent: "2026-12-18" } }), "2026-12-27"));
assert(s.date === "" && s.said === "12/20" && !s.fromMail, "not with a day that has passed");
s = J(G.visitStart(G.mergeMgmt({ visit: { date: "2026-12-30", time: "09:00", going: ["Dana Reed"], access: "Code 12" }, found: { showing: "12/29", sent: "2026-12-20" } }), "2026-12-27"));
assert(s.date === "2026-12-30" && s.time === "09:00" && s.going[0] === "Dana Reed" && s.access === "Code 12", "with the visit the deal already has, when there is one");
assert(J(G.visitStart(G.mergeMgmt({ found: { showing: "TBD" } }), "2026-12-27")).said === "", "TBD says nothing");

console.log("3. The clock at the house");
assert(G.houseZone(IN) === "America/New_York" && G.houseZone("1 Lake Rd, Willoughby, OH 44094") === "America/New_York" && G.houseZone("1 Main St, Gary, IN 46402") === "America/Chicago" && G.houseZone("1 Main St, Denver, CO 80014") === "", "Ohio and Indianapolis on New York's, Gary on Chicago's; elsewhere the hour is just what was typed");
assert(new Date(G.zoneMs("2026-12-28", "12:30", "America/New_York")).toISOString() === "2026-12-28T17:30:00.000Z" && new Date(G.zoneMs("2026-07-01", "09:00", "America/New_York")).toISOString() === "2026-07-01T13:00:00.000Z", "winter and summer time");
assert(G.visitHere({ date: "2026-12-28", time: "12:30" }, IN) === "7:30 PM" && G.visitHere({ date: "2026-12-28", time: "18:30" }, IN) === "12/29, 1:30 AM" && G.visitHere({ date: "2026-12-28", time: "" }, IN) === "", "the hour in Israel beside it, with the day when it's another one");
const now = Date.now();
const at = (ms) => {
  const p = {};
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).forEach((x) => (p[x.type] = x.value));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};
assert(!G.visitState(at(now - 30 * 60000), "America/New_York").past && G.visitState(at(now - 90 * 60000), "America/New_York").past, "it's over an hour after it began, by the house's clock");
assert(G.visitState({ date: day(-1) }, "").past && !G.visitState({ date: day(0) }, "").past && !G.visitState({}, "").set, "with no hour, the day after");

console.log("4. The summary, the alerts and what's coming");
const deal = (o) => ({ address: IN, arv: 220000, purchase: 100000, holdMonths: 5, manualRepair: 40000, repairs: [], stage: "walk", actuals: [], ...o });
const V = (o) => ({ date: "2026-12-28", time: "12:30", going: ["Dana Reed", "Rico Vance"], access: "Lockbox", note: "", ...o });
s = J(G.summarizeDeal(deal({ mgmt: { visit: V(), found: { due: "2026-12-30", showing: "12/28 and 1/3", sent: "2026-12-20" } } })));
assert(s.st === "walk" && s.vd === "2026-12-28" && s.vt === "12:30" && s.vz === "America/New_York" && s.vw === "Dana, Rico" && s.va === 1 && s.fv === 1 && s.fdu === "2026-12-30" && !s.fsh, "the summary has the visit, and the last day for offers; not the days the email offered");
assert(G.dealGrade(s) && G.dealProfit(s) === s.np, "a grade and a projected profit, as in the analysis");
assert(J(G.summarizeDeal(deal({ stage: "dead", mgmt: { visit: V(), dead: { date: "2026-12-29", fromStage: "walk", reason: "Other" } } }))).vd === "2026-12-28" && !J(G.summarizeDeal(deal({ stage: "analyzing", mgmt: { visit: V() } }))).vd, "a dead deal keeps the day somebody saw the house");
const att = (o, t) => G.attentionFor({ ...s, ...o }, t).map((x) => x.text).join(" | ");
assert(att({ fdu: undefined }, "2026-12-25") === "" && att({ fdu: undefined }, "2026-12-26") === "Walkthrough in 2 days, 12:30 PM" && att({ fdu: undefined }, "2026-12-28") === "Walkthrough today, 12:30 PM", "an alert from two days before");
assert(att({ fdu: undefined, vt: undefined, vw: undefined, va: undefined }, "2026-12-27") === "Walkthrough tomorrow. Missing: the time, who's going, how to get in", "with what's still missing");
assert(att({ fdu: undefined }, "2026-12-29") === "The walkthrough was yesterday: waiting for a decision" && att({ fdu: undefined }, "2027-01-04") === "The walkthrough was 7 days ago: waiting for a decision", "after it, until there's a decision");
assert(att({ fdu: undefined, oa: 95000, os: "Sent" }, "2026-12-29") === "" && /waiting/.test(att({ fdu: undefined, oa: 95000, os: "Rejected" }, "2026-12-29")), "an offer that's out is one; an offer they rejected isn't");
assert(att({ vd: undefined, fdu: undefined }, "2026-12-27") === "The walkthrough has no date" && att({ vd: undefined, fdu: undefined, oa: 95000, os: "Accepted" }, "2026-12-27") === "" && /Offers due tomorrow/.test(att({}, "2026-12-29")), "no date is said too, and so is the last day for offers");
const up = J(G.upcomingFor([{ s, f: { id: 1 } }], "2026-12-27")).map((x) => x.date + " " + x.label);
assert(up.join() === "2026-12-28 Walkthrough, 12:30 PM,2026-12-30 Offers due", "Coming up: the visit with its hour, and the offers' day");
const rows = (o, t) => J(G.cardRows({ ...s, ...o }, t)).map((x) => x[0] + " " + String(x[1]).replace(/\u00a0/g, " "));
assert(rows({}, "2026-12-27").slice(0, 2).join() === "Visit 12/28, 12:30 PM,Going Dana, Rico" && rows({}, "2026-12-30")[1] === "Decision Waiting" && rows({ oa: 95000, os: "Sent" }, "2026-12-30")[1] === "Last offer $95,000, Sent", "the board's card: who goes; then the decision it waits for; then the offer");
assert(G.walkNextOf([{ vd: day(5), vt: "14:00" }, { vd: day(1), vt: "09:00" }, {}]).replace(/\u00a0/g, " ") === "tomorrow, 9:00 AM" && G.walkNextOf([{ vd: day(-3) }, { vd: day(-2), oa: 5, os: "Sent" }]) === "1 to decide on" && G.walkNextOf([{}]) === "", "the pipeline's step: the next visit, or how many wait");

console.log("5. The log, and two people at once");
const m0 = deal({ mgmt: { visit: V() } });
let ch = J(G.dealChanges(m0, deal({ mgmt: { visit: V({ date: "2026-12-29", time: "15:00", going: ["Dana Reed"] }) } })));
assert(ch.map((x) => x.text).join(" | ") === "Walkthrough: 12/28/2026, 12:30 PM → 12/29/2026, 3:00 PM | Going to the walkthrough: Dana Reed, Rico Vance → Dana Reed", "a change to the visit in plain words");
let log = G.logChanges([], ch, { email: "a@b.c" }, "2026-12-27T10:00:00Z");
log = G.logChanges(log, G.dealChanges(deal({ mgmt: { visit: V({ date: "2026-12-29", time: "15:00", going: ["Dana Reed"] }) } }), deal({ mgmt: { visit: V({ date: "2026-12-30", time: "15:00", going: ["Dana Reed"] }) } })), { email: "a@b.c" }, "2026-12-27T10:02:00Z");
assert(log.length === 1 && /12\/28\/2026, 12:30 PM → 12\/30\/2026, 3:00 PM/.test(log[0].changes.map((x) => x.text).join()), "edits one after the other: from what it was to what it is");
const line = { id: "l1", ts: "2026-12-27T10:00:00Z", text: "Walkthrough set for 12/28/2026, 12:30 PM. Going: Dana Reed, Rico Vance", auto: true };
const an = deal({ stage: "analyzing", mgmt: { log: [] } }),
  wk = deal({ mgmt: { visit: V(), log: [line] } });
assert(G.logUntold(G.dealChanges(an, wk), an, wk).length === 0, "the move is told once");
const base = deal({ mgmt: { visit: V({ going: ["Dana Reed"] }) } });
const mg = G.mergeDeal(base, deal({ mgmt: { visit: V({ going: ["Dana Reed", "Rico Vance"] }) } }), deal({ mgmt: { visit: V({ going: ["Dana Reed", "Lee Park"], access: "Code 7" }) } }));
assert(J(mg.data.mgmt.visit.going).join() === "Dana Reed,Rico Vance,Lee Park" && mg.data.mgmt.visit.access === "Code 7" && !mg.clashes.length, "one adds a name, the other a name and the code: all of it stays");
const none = deal({ stage: "analyzing", mgmt: { visit: null } });
const both = G.mergeDeal(none, deal({ mgmt: { visit: V({ going: ["Dana Reed"] }) } }), deal({ stage: "analyzing", purchase: 98000, mgmt: { visit: null } }));
assert(both.data.stage === "walk" && both.data.mgmt.visit.date === "2026-12-28" && both.data.purchase === 98000 && !both.clashes.length, "one schedules a visit while the other changes the price: both stay");
const two = G.mergeDeal(none, deal({ mgmt: { visit: V({ going: ["Dana Reed"], time: "12:30" }) } }), deal({ mgmt: { visit: V({ going: ["Rico Vance"], time: "13:00" }) } }));
assert(two.data.mgmt.visit.time === "12:30" && J(two.data.mgmt.visit.going).join() === "Dana Reed,Rico Vance" && two.clashes.length === 1, "both schedule it at once: everyone's on it, and the log says the hours differed");
assert(J(G.visitPeople([{ name: "Rico Vance", role: "Contractor" }, { name: "Hal Stone", role: "Wholesaler" }], { contacts: [{ id: 1, name: "Dana Reed", roles: ["Listing agent", "Buyer's agent"] }, { id: 2, name: "rico vance", role: "Contractor" }, { id: 3, name: "Tia Title", role: "Title company" }] })).map((x) => x.name + "/" + x.role).join() === "Rico Vance/Contractor,Dana Reed/Buyer's agent", "who to suggest: the people who go to see houses, each once");

// ---------- on the screens ----------
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
const full = (address, o = {}) => ({
  address, sqft: 1200, yearBuilt: 1950, holdMonths: 5, arv: 220000, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 40000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAuto: true, investorRate: 0.09, taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0,
  utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "analyzing", stageHistory: [], ...o,
});
(async () => {
  const drive = makeDrive();
  const found = { by: "Hal Stone", sent: day(-2), ask: 105000, due: day(6), showing: `${md(day(1))} at 12:30pm, call for the lockbox code` };
  const fV = drive.add(IN + ".json", full(IN, { mgmt: { found, contacts: [{ id: "w", name: "Hal Stone", role: "Wholesaler" }] } }));
  const S2 = "21 Straight Ave, Indianapolis, IN 46201",
    O3 = "31 Offer Rd, Indianapolis, IN 46201",
    R4 = "41 Rehab Dr, Indianapolis, IN 46201";
  const fS = drive.add(S2 + ".json", full(S2));
  drive.add(O3 + ".json", full(O3, { mgmt: { offers: [{ id: "o", date: day(-1), amount: 95000, status: "Accepted" }] } }));
  drive.add(R4 + ".json", full(R4, { stage: "rehab", mgmt: { std: { insurance: 1 }, checklists: { contract: [], rehab: [], market: [] }, contract: { date: day(-30), price: 100000, expectedClosing: day(-20), inspectionEnd: "", emd: 0 }, closing: { date: day(-20), price: 100000 } } }));
  drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [{ id: "k1", name: "Dana Reed", role: "Buyer's agent", roles: ["Buyer's agent"] }, { id: "k2", name: "Rico Vance", role: "Contractor" }, { id: "k3", name: "Tia Title", role: "Title company" }] });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { win, doc, click, btn, nav, dash, modal, setVal, field, settle, sleep, stagePanel } = t;
  const wait = async (ms = 60) => (await sleep(ms), await settle(8));
  const saved = (id) => JSON.parse(drive.files[id].content);
  const save = async () => (await t.saveKey(), await wait());
  const row = (x) => [...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(x));
  const head = () => doc.querySelector(".deal-head");
  const more = async (re) => {
    await click([...head().querySelectorAll("button")].find((b) => /^\s*More\s*$/.test(b.textContent)));
    if (re) await click(btn(re, head()));
  };
  const panel = () => doc.querySelector(".stp");
  const closeP = async () => (await click(panel().querySelector(".dv-x")), await wait());
  const primary = () => head().querySelector(".band-btn.primary").textContent.trim();
  const box = (cap, root) => [...(root || doc).querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(cap)).querySelector("input");
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(150);

  console.log("6. Scheduling it");
  await dash(/^Properties/);
  await wait();
  assert(/All\s*3/.test(doc.querySelector(".pf-stg").textContent) && /Walkthrough\s*0/.test(doc.querySelector(".pf-stg").textContent) && !doc.querySelector(".fn"), "Properties: its two stages are small buttons by the search");
  await click(row("31 Offer Rd"));
  await wait();
  assert(primary() === "Mark under contract", "an accepted offer: the contract is the step to take");
  await more();
  assert(/Schedule a walkthrough/.test(head().querySelector(".menu").textContent), "and a walkthrough can still be set");
  await dash(/^Properties/);
  await wait();
  await click(row("11 Visit St"));
  await wait();
  assert(primary() === "Schedule a walkthrough" && /Schedule a walkthrough/.test(doc.querySelector('.nx [data-nx="walk"]').textContent) && doc.querySelector('.nx [data-nx="walk"] small').textContent.includes(found.showing), "in analysis the next step is a walkthrough, with what the email said of one");
  await click(btn(/^Schedule$/, doc.querySelector(".nx")));
  assert(/Stage 2 of 6/.test(modal().textContent) && box("Date", modal()).value === day(1) && box("Time", modal()).value === "12:30" && /lockbox code/.test(box("Getting in", modal()).value), "the window has the email's day, hour and way in");
  assert(/7:30 PM your time/.test(modal().textContent), "and the hour here beside the house's");
  const sug = () => [...modal().querySelectorAll(".vg-sug button")].map((b) => b.textContent.trim());
  assert(sug().join() === "Dana ReedBuyer's agent,Rico VanceContractor", "the people who go to see houses are one press away");
  await click(btn(/Dana Reed/, modal().querySelector(".vg-sug")));
  const who = modal().querySelector(".vg-box input");
  await setVal(who, "ri");
  who.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await settle(3);
  await setVal(modal().querySelector(".vg-box input"), "Lee Park");
  modal().querySelector(".vg-box input").dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await settle(3);
  const chips = (r) => [...r.querySelectorAll(".vg-chip")].map((x) => x.textContent.trim()).join();
  assert(chips(modal()) === "Dana Reed,Rico Vance,Lee Park", "a few letters and Enter find one of them; any other name can be typed");
  await click(modal().querySelectorAll(".vg-chip button")[2]);
  assert(chips(modal()) === "Dana Reed,Rico Vance", "and taken off");
  await click(btn(/^Move to walkthrough$/, modal()));
  await wait(120);
  assert(!panel() && !modal() && /Walkthrough/.test(head().textContent) && new RegExp(`${md(day(1))}, 12:30 PM, tomorrow`).test(head().textContent) && primary() === "Mark under contract", "the header: the stage, the day and hour, and the next step");
  await save();
  let f = saved(fV);
  assert(f.stage === "walk" && f.mgmt.visit.date === day(1) && f.mgmt.visit.time === "12:30" && f.mgmt.visit.going.join() === "Dana Reed,Rico Vance" && f.stageHistory.slice(-1)[0].stage === "walk", "saved with the deal");
  assert(!f.uwBaseline && !f.actuals.length, "no plan is frozen and nothing goes to the ledger");
  assert(f.mgmt.log[0].text === `Walkthrough set for ${us(day(1))}, 12:30 PM. Going: Dana Reed, Rico Vance` && f.mgmt.log.length === 1, "one line in the activity log");

  console.log("7. Where it shows");
  const tiles = () => [...doc.querySelectorAll(".ov-now .pf-tile")].map((x) => x.textContent);
  assert(tiles().length === 4 && new RegExp(`^Walkthrough${md(day(1))}tomorrow, 12:30 PM$`).test(tiles()[0]) && /^Deal grade/.test(tiles()[1]) && /^Projected profit/.test(tiles()[2]) && /^Max allowable offer/.test(tiles()[3]), "the deal: the visit, and the numbers it's decided on, the grade too");
  assert(/Walkthrough tomorrow, 12:30 PM/.test(doc.querySelector(".nx").textContent) && /Dana Reed, Rico Vance/.test(doc.querySelector(".nx").textContent) && !/Missing/.test(doc.querySelector(".nx").textContent), "Next up: when, who and how they get in");
  const menu = doc.querySelector(".sb-pnav").textContent;
  assert(/Flip analysis/.test(menu) && /Comps/.test(menu) && !/Tasks|Forecast|Profit statement|Lien/.test(menu), "its menu is still the analysis's");
  const bar = [...doc.querySelectorAll(".ovs-st")];
  assert(bar.length === 6 && bar[1].classList.contains("cur") && bar[1].textContent.includes(us(day(1))) && bar[2].disabled, "the stage bar: the second of six");
  assert(/Walkthrough/.test(doc.querySelector(".ov-date").textContent) || [...doc.querySelectorAll(".ov-date")].some((x) => /^Walkthrough/.test(x.textContent) && /12:30 PM/.test(x.textContent)), "Key dates");
  await dash(/^Properties/);
  await wait();
  assert(/Walkthrough\s*1/.test(doc.querySelector(".pf-stg").textContent) && /2 analyzing, 1 walkthrough/.test(doc.querySelector(".pf-strip").textContent), "Properties counts it");
  assert(new RegExp(`Walkthrough ${md(day(1))}, 12:30 PM`).test(row("11 Visit St").textContent) && /tomorrow, Dana, Rico/.test(row("11 Visit St").textContent) && /Offers by /.test(row("11 Visit St").textContent), "its row: the visit, who goes, and the last day for offers");
  await click(btn(/^\s*Walkthrough/, doc.querySelector(".pf-stg")));
  assert(doc.querySelectorAll("tr.dt-row").length === 1, "a press shows only the ones with a walkthrough");
  await dash(/^Overview/);
  await wait();
  const step = [...doc.querySelectorAll(".fn-step")][1].textContent.replace(/\u00a0/g, " ");
  assert(doc.querySelectorAll(".fn-step").length === 6 && /^Walkthrough1 dealtomorrow, 12:30 PM$/.test(step), "the pipeline's second step says when the next one is");
  assert([...doc.querySelectorAll(".cu-row")].some((x) => /Walkthrough, 12:30 PM/.test(x.textContent) && /tomorrow/.test(x.textContent)) && [...doc.querySelectorAll(".att-row")].some((x) => /Walkthrough tomorrow, 12:30 PM$/.test(x.querySelector(".cu-label").textContent)), "Coming up and Needs attention");
  assert(/3 properties in analysis/.test(doc.querySelector(".pf-strip").textContent), "it still counts as a property in analysis");
  await click(btn(/^\s*Pipeline$/));
  await wait();
  const col = [...doc.querySelectorAll(".board-col")][1];
  assert(doc.querySelectorAll(".board-col").length === 6 && /11 Visit St/.test(col.textContent) && /GoingDana, Rico/.test(col.textContent) && col.querySelector(".dc-grade"), "a column of its own on the board, the grade on the card");
  await click(btn(/^\s*Table$/));

  console.log("8. After the visit");
  await click(row("11 Visit St"));
  await wait();
  await click(doc.querySelectorAll(".ovs-st")[1]);
  await wait();
  assert(!panel().querySelector(".wk-now") && box("Getting in", panel()).value === f.mgmt.visit.access, "the panel has the visit's details");
  await setVal(box("Date", panel()), day(-1));
  await wait();
  assert(/The walkthrough was yesterday: what now\?/.test(panel().querySelector(".wk-now").textContent), "once it's over it asks what now");
  await setVal(panel().querySelector("textarea"), "The roof is at its end and the panel is old.");
  await click(btn(/^Update the rehab$/, panel()));
  await wait();
  assert(!panel() && doc.querySelector(".uw-basics"), "the rehab is updated in the Flip analysis");
  await click(nav(/^Overview$/));
  await wait();
  assert(/waiting for a decision/.test(tiles()[0]) && /The roof is at its end/.test(doc.querySelector(".nx").textContent) && /Bring the rehab up to date/.test(doc.querySelector(".nx").textContent), "the deal waits for a decision, with what they saw");
  await save();
  f = saved(fV);
  assert(f.mgmt.visit.note.startsWith("The roof") && f.mgmt.log.some((x) => /What the walkthrough found: empty → “The roof is at its end/.test((x.changes || []).map((y) => y.text).join() + x.text)), "kept, and in the log");
  await click(doc.querySelectorAll(".ovs-st")[1]);
  await wait();
  await setVal(panel().querySelector(".offer-add input[type=text], .offer-add input:not([type=date])"), "96000");
  await click(btn(/^\+ Offer$/, panel()));
  await wait();
  assert(/an offer is out/.test(panel().querySelector(".wk-now").textContent) && !panel().querySelector("select[aria-label^='Deal source']"), "an offer is logged right there");
  await closeP();
  assert(/^Last offer\$96,000Sent/.test(tiles()[0]) && !/waiting/.test(doc.querySelector(".nx").textContent) && /Follow up on the last offer/.test(doc.querySelector(".nx").textContent), "and it isn't waiting for a decision any more");

  console.log("9. The ways on");
  await more(/Mark dead/);
  await click(btn(/^Mark as dead$/, modal()));
  await wait(120);
  await save();
  assert(saved(fV).mgmt.dead.fromStage === "walk" && /^Was inWalkthrough/.test(tiles()[2]), "dead: from the walkthrough");
  await dash(/^Dead/);
  await wait();
  assert(/1 at the walkthrough/.test(doc.querySelector(".pf-strip").textContent) && new RegExp(`Walkthroughhouse seen ${md(day(-1))}`).test(row("11 Visit St").textContent), "the dead deals say how many fell after somebody saw the house");
  await click(row("11 Visit St"));
  await wait();
  await click(btn(/^Restore deal$/));
  assert(/Restore this deal to walkthrough\?/.test(modal().textContent), "restored to the walkthrough");
  await click(btn(/^Restore$/, modal()));
  await wait(120);
  await click(btn(/^Mark under contract$/, head()));
  assert(/Stage 3 of 6/.test(modal().textContent), "a contract is the third of six");
  await click(btn(/^Move to under contract$/, modal()));
  await wait(120);
  await closeP();
  await save();
  f = saved(fV);
  assert(f.stage === "contract" && f.uwBaseline && f.mgmt.offers[0].status === "Accepted" && f.mgmt.visit.date === day(-1), "the plan is frozen at the contract; the visit stays on the deal");
  assert([...doc.querySelectorAll(".ov-date")].some((x) => /^Walkthrough/.test(x.textContent)), "and in its Key dates");
  await more(/Move back to walkthrough/);
  assert(/Move back to walkthrough\?/.test(modal().textContent) && /snapshot will be cleared/.test(modal().textContent), "back: to the walkthrough it came from");
  await click(btn(/^Move back$/, modal()));
  await wait(120);
  await save();
  assert(saved(fV).stage === "walk" && !saved(fV).uwBaseline, "with no plan, as before");
  await more(/Move back to analyzing/);
  assert(!/snapshot/.test(modal().textContent), "from the walkthrough back there's no plan to clear");
  await click(btn(/^Cancel$/, modal()));
  await click(doc.querySelectorAll(".ovs-st")[1]);
  await wait();
  await click(btn(/It didn't take place/, panel()));
  await wait();
  assert(!panel().querySelector(".wk-now") && box("Date", panel()).value === "", "a visit that was called off: the date goes");
  await closeP();
  await save();
  f = saved(fV);
  assert(f.mgmt.log[0].text === `The walkthrough of ${us(day(-1))} didn't take place` && f.mgmt.visit.going.length === 2 && /No date yet/.test(head().textContent), "who goes stays, and there's no date");
  assert(/Offer accepted: mark the deal under contract/.test(doc.querySelector(".nx").textContent), "with the offer still accepted, the next step is the contract");

  console.log("10. Skipping it, and the deals past it");
  await dash(/^Properties/);
  await wait();
  await click(row("21 Straight Ave"));
  await wait();
  await more(/Mark under contract/);
  await click(btn(/^Move to under contract$/, modal()));
  await wait(120);
  assert(![...panel().querySelectorAll(".stp-tab")].some((x) => /Walkthrough/.test(x.textContent)), "straight to a contract: its panel has no walkthrough");
  await closeP();
  assert(doc.querySelectorAll(".ovs-st")[1].classList.contains("skip") && /None/.test(doc.querySelectorAll(".ovs-st")[1].textContent), "and the stage bar says there was none");
  await more(/Move back to analyzing/);
  await click(btn(/^Move back$/, modal()));
  await wait(120);
  await save();
  assert(saved(fS).stage === "analyzing" && !saved(fS).uwBaseline, "back from there: to the analysis");
  await dash(/^Active projects/);
  await wait();
  await click(row("41 Rehab Dr"));
  await wait();
  assert(doc.querySelectorAll(".ovs-st")[3].classList.contains("cur") && doc.querySelectorAll(".ovs-st")[1].classList.contains("skip") && !doc.querySelectorAll(".ovs-st")[1].disabled, "a deal that's past it already: none, and one can be written down");
  let p = await stagePanel("Rehab");
  assert(/Stage 4 of 6/.test(p.textContent), "rehab is the fourth of six");
  await closeP();

  console.log("11. Undo");
  await dash(/^Properties/);
  await wait();
  await click(row("21 Straight Ave"));
  await wait(1000);
  await click(btn(/^Schedule a walkthrough$/, head()));
  await setVal(box("Date", modal()), day(3));
  await click(btn(/^Move to walkthrough$/, modal()));
  await wait(1100);
  assert(/Walkthrough/.test(head().textContent), "scheduled");
  await click(doc.querySelector('[data-act="app-undo"]'));
  await wait(150);
  assert(/Analyzing/.test(head().textContent) && primary() === "Schedule a walkthrough", "Undo takes the deal back to the analysis");
  await click(doc.querySelector('[data-act="app-redo"]'));
  await wait(150);
  assert(/Walkthrough/.test(head().textContent) && /in 3 days/.test(head().textContent), "and Redo forward");
  assert(!t.errors.length, "no errors " + t.errors.join(" | ").slice(0, 400));
  console.log("PASS walk");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
