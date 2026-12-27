// v95: the project reorganized — the deal's grouped menu in the rail, the light Overview with its stage bar (a click
// opens that stage's details), the project's Tasks (lists, due dates, who), the Activity log with a type filter,
// Property data, and the money panels on Expenses.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const iso = (d) => d.toISOString().slice(0, 10);
const day = (n) => iso(new Date(Date.now() + n * 86400000));
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const base = {
  sqft: 1200, yearBuilt: 1950, holdMonths: 5, arv: 220000, purchase: 110000, repairs: [], useRepairBuilder: false, manualRepair: 30000,
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.18, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 120, utilGas: 75, utilWater: 75, utilElec: 50, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], schema: 2,
};
const ck = (id, label, x) => ({ id, label, done: false, ...(x || {}) });
(async () => {
  const drive = makeDrive();
  const fL = drive.add("10 Lead Rd, Cleveland, OH 44102.json", { ...base, address: "10 Lead Rd, Cleveland, OH 44102", stage: "analyzing", mgmt: { source: "MLS" } });
  const fR = drive.add("20 Rehab St, Cleveland, OH 44102.json", {
    ...base,
    address: "20 Rehab St, Cleveland, OH 44102",
    stage: "rehab",
    mgmt: {
      contract: { date: day(-40), price: 110000, expectedClosing: day(-30), emd: 2000 },
      closing: { date: day(-30), price: 110000 },
      rehab: {
        startDate: day(-28),
        targetEnd: day(40),
        milestones: [
          { id: "m1", label: "Demo & cleanout", status: "done" },
          { id: "m2", label: "Kitchen", status: "doing" },
          { id: "m3", label: "Paint", status: "todo" },
        ],
      },
      checklists: {
        contract: [ck("c1", "EMD deposited", { done: true })],
        rehab: [ck("r1", "Permits pulled", { due: day(-2) }), ck("r2", "Before photos taken", { due: day(0) }), ck("r3", "Locks changed", { due: day(5) }), ck("r4", "Contractor agreement signed")],
        market: [ck("k1", "Listing agent signed")],
      },
      log: [
        { id: "n1", ts: new Date(Date.now() - 3600e3).toISOString(), by: "partner@kappainv.com", text: "Drywall delivered" },
        { id: "a1", ts: new Date(Date.now() - 7200e3).toISOString(), by: "arie@kappainv.com", text: "Closed on 11/01/2026 at $110,000", auto: true },
        { id: "a2", ts: new Date(Date.now() - 9000e3).toISOString(), by: "arie@kappainv.com", text: "Invoice logged: DK draw, $5,000", auto: true },
        { id: "a3", ts: new Date(Date.now() - 9500e3).toISOString(), by: "arie@kappainv.com", text: "Task done: EMD deposited", auto: true },
      ],
    },
  });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, click, btn, setVal, settle, sleep, text, nav } = t;
  const saved = (f) => JSON.parse(drive.files[f].content);
  const row = (name) => [...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(name));
  const menu = () => doc.querySelector(".sidebar .sb-pnav");
  const items = () => [...menu().querySelectorAll("[data-pnav]")].map((b) => b.dataset.pnav);
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await sleep(40);
  await settle(10);

  console.log("1. The deal's menu in the rail");
  await click(row("10 Lead Rd"));
  await sleep(30);
  await settle(10);
  assert(menu() && !doc.querySelector(".sidebar nav[aria-label='Dashboards']"), "inside a deal the rail is the deal's menu, not the dashboards");
  assert(JSON.stringify(items()) === JSON.stringify(["overview", "activity", "property", "underwrite", "comps", "expenses", "docs", "photos"]), "analyzing: Overview, Activity log, Property data, Flip analysis, Comps (v132), Expenses, Documents, Photo log (no Tasks, Forecast, Schedule, Lien waivers or Profit statement yet)");
  assert(/Properties/.test(menu().querySelector(".sb-back").textContent) && /10 Lead Rd/.test(menu().querySelector(".sb-proj").textContent) && /Analyzing/.test(menu().querySelector(".sb-proj").textContent), "back to Properties, then the property and its stage");
  assert([...menu().querySelectorAll(".sb-grp-h")].map((x) => x.textContent).join("|") === "Project|Property|Deal analysis|Accounting|Files", "grouped: Project, Property, Deal analysis, Accounting, Files (an empty group isn't shown)");
  assert(doc.querySelector(".ptabs") && doc.querySelectorAll(".ptabs .ptab").length === 8, "the same tools as a strip under the header, for phones");
  await click(menu().querySelector(".sb-back"));
  assert(!doc.querySelector(".sb-pnav") && doc.querySelector(".pf-title").textContent === "Properties", "back: the Properties dashboard, and the rail is the dashboards again");

  console.log("2. The light Overview and its stage bar");
  await t.dash(/^Active projects/);
  await click(row("20 Rehab St"));
  await sleep(30);
  await settle(10);
  assert(JSON.stringify(items()) === JSON.stringify(["overview", "activity", "property", "underwrite", "comps", "forecast", "tasks", "schedule", "progress", "expenses", "liens", "profit", "docs", "photos"]), "in rehab: every tool, Tasks, Schedule and Progress check under Project management, Documents and Photo log under Files");
  assert(/^Tasks5$/.test(menu().querySelector("[data-pnav='tasks']").textContent), "the menu counts the open tasks (with the insurance task every purchased property gets)");
  const tiles = [...doc.querySelectorAll(".ov-now .pf-tile")].map((x) => x.querySelector(".pf-tile-b > span").textContent);
  assert(JSON.stringify(tiles) === JSON.stringify(["Rehab day", "Budget used", "Work complete", "Forecast profit"]), "four numbers for the stage: rehab day, budget used, work complete, forecast profit");
  assert(/Kitchen in progress/.test(doc.querySelector(".ov-now").textContent), "the rehab stage in progress shows on Work complete");
  assert(!doc.querySelector(".kpi-strip") && !doc.querySelector(".fin-card") && !doc.querySelector(".ov-console"), "no money strip, financing card or console cards on the Overview (they moved to Expenses)");
  const st = [...doc.querySelectorAll(".ovs-st")];
  assert(st.length === 6 && st.slice(0, 4).every((b) => !b.disabled) && st.slice(4).every((b) => b.disabled) && st[3].classList.contains("cur"), "the bar: Rehab is current, the ones before it open, On market and Sold not yet");
  assert(st[1].classList.contains("skip") && /WalkthroughNone$/.test(st[1].textContent), "v162: a deal that had no walkthrough says so, and it can be added");
  const nx = doc.querySelector(".nx");
  assert(/Permits pulled/.test(nx.textContent) && /1 day late|2 days late/.test(nx.textContent) && /5 open tasks/.test(nx.textContent), "Next up: the open tasks, the late one first");
  let p = await t.stagePanel("Under contract");
  assert(p && /Under contract/.test(p.querySelector("h3").textContent) && p.querySelectorAll(".stp-tab").length === 3, "a reached stage opens its details, with a tab per reached stage");
  await setVal(t.field("Earnest money (EMD)", p), 2500);
  assert(/1 of 1 done/.test(p.querySelector(".stp-ck").textContent), "its checklist: how far along, with a link to Tasks");
  await click(btn("Rehab", p.querySelector(".stp-tabs")));
  p = doc.querySelector(".stp");
  assert(/Rehab/.test(p.querySelector("h3").textContent) && /Rehab stages:/.test(p.textContent) && /1 of 3 done/.test(p.textContent) && !p.querySelector(".milestones"), "Rehab: dates and the rehab start; the stages are summed up, kept on the Schedule");
  doc.dispatchEvent(new t.win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(3);
  assert(!doc.querySelector(".stp"), "Escape closes it");
  await sleep(1700);
  await settle(6);
  assert(saved(fR).mgmt.contract.emd === 2500, "the EMD edit saved with the deal");

  console.log("3. The project's Tasks");
  await click(nav(/^Tasks/));
  const grp = (k) => doc.querySelector(".pt-grp." + k);
  assert(/Permits pulled/.test(grp("overdue").textContent) && /Before photos taken/.test(grp("today").textContent) && /Locks changed/.test(grp("upcoming").textContent) && /Contractor agreement signed/.test(grp("none").textContent), "all open tasks: overdue, due today, upcoming, no due date");
  const lists = [...doc.querySelectorAll(".pt-li")].map((b) => b.textContent);
  assert(lists[0] === "All open tasks5" && lists.some((l) => /^Under contractDone$/.test(l)) && lists.some((l) => /^Rehab5$/.test(l)) && lists.some((l) => /^On market1 later$/.test(l)) && lists.some((l) => /^Rehab schedule2 later$/.test(l)), "the lists add up to all open (v157): Under contract done, Rehab 5; On market 1 later, the rehab schedule 2 later");
  await click(btn(/^Rehab5/, doc.querySelector(".pt-lists")));
  const pnl = () => doc.querySelector(".pt-panel");
  const add = pnl().querySelector(".pt-add");
  await setVal(add.querySelector('[aria-label="New task"]'), "Order the dumpster");
  await setVal(add.querySelector('[aria-label="Due date of the new task"]'), day(3));
  await setVal(add.querySelector("select"), "partner@kappainv.com");
  await click(btn("Add", add));
  const r5 = [...pnl().querySelectorAll(".pt-row")].find((r) => /Order the dumpster/.test(r.textContent));
  assert(r5 && r5.querySelector(".tk-date").value === day(3) && r5.querySelector(".pt-who").value === "partner@kappainv.com", "a task added to the Rehab list with its due date and who it's for");
  const r4 = () => [...pnl().querySelectorAll(".pt-row")].find((r) => /Contractor agreement signed/.test(r.textContent));
  await setVal(r4().querySelector(".pt-who"), "arie@kappainv.com");
  await click(r4().querySelector(".pt-x"));
  assert(!r4(), "removed");
  await click(pnl().querySelector('input[aria-label="Done: Locks changed"]'));
  assert(pnl().querySelector('input[aria-label="Not done: Locks changed"]').checked, "ticked off in the list");
  await click(btn(/^On market/, doc.querySelector(".pt-lists")));
  assert(/reach the task board when the deal is on market/.test(pnl().textContent), "a later stage's list says when its tasks come up");
  await sleep(1700);
  await settle(6);
  let s = saved(fR);
  const R = s.mgmt.checklists.rehab;
  assert(R.find((i) => i.label === "Order the dumpster" && i.custom && i.due === day(3) && i.who === "partner@kappainv.com") && !R.find((i) => i.id === "r4") && R.find((i) => i.id === "r3").done, "saved: the new task, the removal and the tick");
  assert(s.mgmt.log.some((l) => l.text === "Task added: Order the dumpster") && s.mgmt.log.some((l) => l.text === "Task done: Locks changed"), "and logged");
  await t.dash(/^Tasks/);
  const gr = [...doc.querySelectorAll(".tasks .tk-row")].find((r) => /Order the dumpster/.test(r.textContent));
  assert(gr && /for Partner/.test(gr.textContent), "the team's Tasks screen says who it's for");

  console.log("4. The Activity log, by type");
  await click(btn("Open project", [...doc.querySelectorAll(".tasks .tk-group")].find((x) => /20 Rehab St/.test(x.textContent))));
  await sleep(30);
  await settle(8);
  await click(nav(/^Activity log$/));
  const chip = (k) => doc.querySelector(`.ac-kinds [data-kind="${k}"]`);
  assert(/Notes 1/.test(chip("note").textContent) && /Stages and offers 1/.test(chip("stage").textContent) && /Money 1/.test(chip("money").textContent) && /Tasks and schedule 3/.test(chip("tasks").textContent), "the type chips count each kind (note, stage, money, tasks)");
  await click(chip("money"));
  assert([...doc.querySelectorAll(".ac-row")].length === 1 && /Invoice logged/.test(doc.querySelector(".ac-row").textContent), "Money: only the invoice");
  await click(chip("money"));
  await setVal(doc.querySelector('.ac-compose textarea'), "Walked the site with Dan");
  await click(btn("Add update", doc.querySelector(".ac-compose")));
  const mine = [...doc.querySelectorAll(".ac-row")].find((r) => /Walked the site with Dan/.test(r.textContent));
  const theirs = [...doc.querySelectorAll(".ac-row")].find((r) => /Drywall delivered/.test(r.textContent));
  assert(mine && mine.querySelector(".ac-del") && theirs && !theirs.querySelector(".ac-del"), "a note added; I can delete mine, not the partner's");
  await click(mine.querySelector(".ac-del"));
  assert(![...doc.querySelectorAll(".ac-row")].some((r) => /Walked the site with Dan/.test(r.textContent)), "deleted");
  await t.dash(/^Activity/);
  assert(doc.querySelector(".ac-kinds") && doc.querySelector(".ac-proj") && !doc.querySelector(".ac-compose"), "the team's Activity has the type filter too, and the project picker, no note box");

  console.log("5. Property data and Expenses");
  await click(btn(/20 Rehab St/, doc.querySelector(".ac-list")));
  await sleep(30);
  await settle(8);
  await click(nav(/^Property data$/));
  assert(/20 Rehab St/.test(doc.querySelector(".pd-addr").textContent) && doc.querySelector(".pd-lead select").value === "" && /Utilities/.test(text()), "the property, its lead and its utilities");
  await setVal(t.field("Year built", doc.querySelector(".pd-facts")), 1962);
  await setVal(doc.querySelector(".pd-lead select"), "Wholesaler");
  await click(nav(/^Flip analysis$/));
  assert(t.field("Year built").value === "1962", "the year built is the Flip analysis's own field");
  await click(nav(/^Expenses/));
  assert(doc.querySelector(".kpi-strip + .xd") && doc.querySelector(".xd-rail .fin-card"), "Expenses: the money strip above the ledger, the financing card in its rail");
  await sleep(1700);
  await settle(6);
  s = saved(fR);
  assert(s.yearBuilt === 1962 && s.mgmt.source === "Wholesaler", "saved: year built and the lead source");

  console.log("6. A history entry for the old Stages and milestones tab lands on the Overview");
  const state = { v: "deal", f: fR, m: "manage", key: JSON.stringify({ v: "deal", f: fR, m: "manage" }), i: 1, y: 0 };
  t.win.dispatchEvent(new t.win.PopStateEvent("popstate", { state }));
  await sleep(30);
  await settle(8);
  assert(doc.querySelector(".ovs") && menu().querySelector("[data-pnav='overview'].on"), "Back to an old \"manage\" entry: the Overview");
  assert(!t.errors.length, "no errors " + t.errors.join(" | "));
  console.log("\nALL PROJECT TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
