// v159: the grade is for deciding whether to buy: a deal has one while it's being analyzed, and none from the contract on,
// on any screen, on paper or in the CSV. (Arie, December 26, 2026: "once a property is past the analysis there's no need
// for a grade".)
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
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
const deal = (address, o = {}) => ({
  address, sqft: 1200, yearBuilt: 1950, holdMonths: 5, arv: 220000, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 40000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAuto: true, investorRate: 0.09, taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0,
  utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "analyzing", stageHistory: [], ...o,
});
const base = (np = 60000) => ({ date: day(-70), by: "arie@kappainv.com", inputs: { arv: 220000, purchase: 100000, repair: 40000, holdMonths: 5 }, m: { purchase: 100000, repair: 40000, netProfit: np, totalBuying: 0, totalFinancing: 9000, totalHolding: 0, totalSelling: 0, pmFee: 0 }, grade: "A-", riskLevel: 3, threshold: 40000 });
const std = { insurance: 1 };
const contract = { date: day(-70), price: 100000, expectedClosing: day(-60), inspectionEnd: "", emd: 0 };
const bought = [{ id: 1, cat: "Acquisition", label: "Purchase price", amount: 100000, date: day(-60), files: [], tag: "purchase_price" }];
const checklists = { contract: [], rehab: [], market: [] };
// a letter on its own, or the word
const GRADE = /\bgrade\b|\bReject\b|(^|[\s(>])[ABC][+-](?=[\s).,<]|$)/i;
(async () => {
  const AN = "11 Analysis St, Indianapolis, IN 46201", NEW = "12 Blank St, Indianapolis, IN 46201", CO = "21 Contract Ave, Indianapolis, IN 46201", RE = "31 Rehab Rd, Indianapolis, IN 46201", MA = "41 Market Dr, Indianapolis, IN 46201", SO = "51 Sold Ct, Indianapolis, IN 46201", D1 = "61 Dead Ln, Indianapolis, IN 46201", D2 = "71 Fell Ln, Indianapolis, IN 46201", NP = "81 Noplan Way, Indianapolis, IN 46201";
  const drive = makeDrive();
  const put = (a, o) => drive.add(a + ".json", deal(a, o));
  const fAN = put(AN, {});
  put(NEW, { arv: 0, purchase: 0, holdMonths: 0, manualRepair: 0 });
  put(CO, { stage: "contract", uwBaseline: base(), mgmt: { std, checklists, contract: { ...contract, date: day(-5), expectedClosing: day(20) } } });
  put(RE, { stage: "rehab", uwBaseline: base(), actuals: bought, mgmt: { std, checklists, contract, closing: { date: day(-60), price: 100000 }, rehab: { startDate: day(-50), targetEnd: day(30), endDate: "", milestones: [], groups: [] }, scenarios: [{ id: "s1", name: "Expected", main: true, price: 260000, saleDate: day(60), rehab: 40000, pm: 0, extras: [] }, { id: "s2", name: "Low", price: 190000, saleDate: day(60), rehab: 40000, pm: 0, extras: [] }, { id: "s3", name: "Bad", price: 120000, saleDate: day(60), rehab: 40000, pm: 0, extras: [] }] } });
  put(MA, { stage: "market", uwBaseline: base(), actuals: bought, mgmt: { std, checklists, contract, closing: { date: day(-60), price: 100000 }, rehab: { startDate: day(-50), targetEnd: day(-12), endDate: day(-12), milestones: [], groups: [] }, listing: { date: day(-10), price: 219000, prices: [{ date: day(-10), price: 219000 }], offers: [] } } });
  put(SO, { stage: "sold", uwBaseline: base(), actuals: bought, actualSale: 215000, mgmt: { std, checklists, contract, closing: { date: day(-60), price: 100000 }, rehab: { startDate: day(-50), targetEnd: day(-20), endDate: day(-20), milestones: [], groups: [] }, listing: { date: day(-18), price: 219000, prices: [], offers: [] }, sale: { date: day(-2) } } });
  put(D1, { stage: "dead", mgmt: { dead: { date: day(-3), reason: "Other", note: "", fromStage: "analyzing" } } });
  put(D2, { stage: "dead", uwBaseline: base(), mgmt: { contract, dead: { date: day(-3), reason: "Other", note: "", fromStage: "contract" } } });
  const fNP = put(NP, { stage: "rehab", actuals: bought, mgmt: { std, checklists, contract, closing: { date: day(-60), price: 100000 }, rehab: { startDate: day(-50), targetEnd: day(30), endDate: "", milestones: [], groups: [] } } });

  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { win, doc, click, btn, nav, dash, modal, settle, sleep, stagePanel } = t;
  const wait = async (ms = 60) => (await sleep(ms), await settle(8));
  const saved = (id) => JSON.parse(drive.files[id].content);
  const row = (x) => [...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(x));
  const heads = () => [...doc.querySelectorAll(".dt thead th")].map((x) => x.textContent.trim());
  const main = () => doc.querySelector("main") || doc.body;
  let csv = "";
  win.Blob = class { constructor(p) { csv = p.join(""); } };
  win.URL.createObjectURL = () => "blob:x";
  win.URL.revokeObjectURL = () => {};
  const print = async () => {
    win.dispatchEvent(new win.Event("beforeprint"));
    const text = (doc.querySelector(".prt") || {}).textContent || "";
    win.dispatchEvent(new win.Event("afterprint"));
    await settle(4);
    return text;
  };
  const exported = async () => {
    csv = "";
    await click([...doc.querySelectorAll("button")].find((b) => /^\s*Export\s*$/.test(b.textContent)));
    await click(btn(/Download CSV/));
    return csv;
  };
  const more = async (re) => {
    await click([...doc.querySelectorAll("button")].find((b) => /^\s*More\s*$/.test(b.textContent)));
    await click(btn(re));
  };
  const open = async (d, a) => {
    await dash(d);
    await wait();
    await click(row(a));
    await wait();
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait();

  console.log("1. The dashboards");
  await dash(/^Overview/);
  const g = (a) => (row(a).querySelector(".dt-grade") || {}).textContent;
  assert(heads().includes("Grade") && /^[ABC][+-]?$/.test(g("11 Analysis")) && g("12 Blank") === "—", "Overview: a deal being analyzed has its grade (" + g("11 Analysis") + "), one not filled in yet has a dash");
  assert(["21 Contract", "31 Rehab", "41 Market", "51 Sold"].every((a) => g(a) === undefined && !GRADE.test([...row(a).children].map((c) => c.textContent).join(" "))), "under contract, in rehab, on the market and sold: none, nor the plan's");
  assert(/plan \$60,000/.test(row("31 Rehab").textContent), "the profit is there, with the plan under it");
  const step = (re) => [...doc.querySelectorAll("main button")].find((b) => re.test(b.textContent.trim()) && !b.closest(".seg, .dt") && /deal/.test(b.textContent));
  await click(step(/^\d?\s*Rehab/));
  await wait();
  assert(row("31 Rehab") && !row("11 Analysis") && !heads().includes("Grade"), "only the rehabs on the list: no Grade column at all");
  await dash(/^Active projects/);
  assert(!heads().includes("Grade") && ![...doc.querySelectorAll("tr.dt-row")].some((r) => GRADE.test([...r.children].map((c) => c.textContent).join(" "))), "Active projects: none");
  await dash(/^Sold Properties/);
  assert(row("51 Sold") && !heads().includes("Grade"), "Sold Properties: no Grade column");
  await dash(/^Properties/);
  assert(heads().includes("Grade") && /Grade B- or better/.test(main().textContent), "Properties, where the deals are being analyzed: as it was");
  await dash(/^Overview/);
  await click([...doc.querySelectorAll(".seg button")].find((b) => /^Pipeline$/.test(b.textContent.trim())));
  await wait();
  const card = (a) => [...doc.querySelectorAll(".deal-card")].find((c) => c.textContent.includes(a));
  assert(card("11 Analysis").querySelector(".dc-grade") && ["21 Contract", "31 Rehab", "41 Market", "51 Sold"].every((a) => card(a) && !card(a).querySelector(".dc-grade")), "the Pipeline's cards: a badge on the ones being analyzed only");
  await click([...doc.querySelectorAll(".seg button")].find((b) => /^Table$/.test(b.textContent.trim())));

  console.log("2. The deal's own screens");
  await open(/^Properties/, "11 Analysis");
  assert(/^Deal grade/.test([...doc.querySelectorAll(".pf-tile, .ov-kpis > *, main button")].map((x) => x.textContent.trim()).find((x) => /^Deal grade/.test(x)) || ""), "being analyzed: Deal grade is on its Overview");
  await click(nav(/^Flip analysis$/));
  await wait();
  const rail = () => doc.querySelector(".rail");
  assert(rail().querySelector(".rail-letter") && /target/.test(rail().querySelector(".rail-grade").textContent) && doc.querySelector(".grade-explain"), "and on its Flip analysis, with how it was worked out");
  assert(/Grade/.test(await print()) && /GRADE/.test(await exported()) && /Verdict/.test(csv), "on paper and in the CSV too");
  for (const [d, a, name] of [[/^Active projects/, "21 Contract", "under contract"], [/^Active projects/, "31 Rehab", "in rehab"], [/^Active projects/, "41 Market", "on the market"], [/^Sold Properties/, "51 Sold", "sold"]]) {
    await open(d, a);
    const seen = [main().textContent];
    for (const re of [/^Expenses/, /^Forecast$/, /^Profit statement$/, /^Flip analysis$/]) {
      let b = null;
      try { b = nav(re); } catch (e) {}
      if (!b) continue;
      await click(b);
      await wait();
      seen.push(main().innerText || [...main().querySelectorAll("*")].filter((x) => !x.children.length).map((x) => x.textContent).join(" "));
    }
    const bad = seen.map((x) => (x.match(GRADE) || [])[0]).filter(Boolean);
    assert(!bad.length && !rail().querySelector(".rail-letter") && /^Net profit/.test(rail().textContent) && !doc.querySelector(".grade-explain"), name + ": no grade on its Overview, Expenses, Forecast, Profit statement or Flip analysis; the results start with the net profit");
    assert(/Original underwriting, frozen .*: \$60,000\./.test(doc.querySelector(".baseline").textContent), "the plan it was bought on is there, by its profit");
    const p = await print(), c = await exported();
    assert(p.length > 300 && !GRADE.test(p) && !/the target/.test(p) && c.length > 500 && !/grade|verdict/i.test(c), "none on paper, and none in the CSV");
  }
  await stagePanel("Sold");
  assert(/Hold time, closing to sale/.test(doc.querySelector(".stp").textContent) && !GRADE.test([...doc.querySelectorAll(".stp td, .stp p, .stp div")].filter((x) => !x.children.length).map((x) => x.textContent).join(" ")), "the sold stage compares the plan with what happened, without grades");

  console.log("3. The forecast's colors say how it stands against the plan");
  await open(/^Active projects/, "31 Rehab");
  await click(nav(/^Forecast$/));
  await wait();
  const cards = [...doc.querySelectorAll(".fc-card")].map((c) => [c.querySelector(".fc-profit").className.replace("fc-profit ", ""), c.querySelector(".fc-profit em").textContent]);
  assert(cards[0][0] === "up" && cards[1][0] === "down" && cards[2][0] === "loss" && cards.every((c) => / vs plan$/.test(c[1])), "above the plan, below it, and a loss: " + JSON.stringify(cards));
  await click(nav(/^Expenses/));
  await wait();
  const kpi = (k) => [...doc.querySelectorAll(".kpi-tile")].find((x) => x.querySelector(".kpi-k").textContent === k);
  assert(kpi("Profit at analysis").textContent === "Profit at analysis$60,000Plan saved " + us(day(-70)), "Expenses: the profit at the analysis, and the day the plan was saved");

  console.log("4. Dead deals: by where they died");
  await open(/^Dead/, "61 Dead");
  await click(nav(/^Flip analysis$/));
  await wait();
  assert(rail().querySelector(".rail-letter"), "one that died while being analyzed keeps the grade it was turned down on");
  await open(/^Dead/, "71 Fell");
  await click(nav(/^Flip analysis$/));
  await wait();
  assert(!rail().querySelector(".rail-letter"), "one whose contract fell through has none");

  console.log("5. The moves");
  await open(/^Properties/, "11 Analysis");
  await click(btn(/^Mark under contract$|^Move to under contract$/));
  await wait();
  assert(/saved as the original underwriting \(\$[\d,]+ projected profit\)/.test(modal().textContent) && !GRADE.test(modal().textContent.replace(/original underwriting/g, "")), "the window says what profit is kept as the plan, and no grade");
  await t.setVal(t.field("Expected closing", modal()), day(25));
  await click(btn(/^Move to under contract$/, modal()));
  await wait(120);
  await click(nav(/^Flip analysis$/));
  await wait();
  assert(!rail().querySelector(".rail-letter") && /Original underwriting, frozen/.test(doc.querySelector(".baseline").textContent), "under contract: the grade is gone, the plan is there");
  await t.saveKey();
  await wait();
  assert(saved(fAN).stage === "contract" && saved(fAN).uwBaseline.grade, "the plan in the file still has its grade, for tabs open on an older version");
  await more(/Move back to analyzing/);
  await click(btn(/^Move back$/, modal()));
  await wait(120);
  await click(nav(/^Flip analysis$/));
  await wait();
  assert(/^[ABC][+-]?$|^Reject$/.test(rail().querySelector(".rail-letter").textContent), "back to analyzing: the grade is back");
  await open(/^Active projects/, "81 Noplan");
  await click(nav(/^Flip analysis$/));
  await wait();
  assert(/Save the current numbers \(\$[\d,]+\) as the plan/.test(doc.querySelector(".baseline").textContent), "a deal with no plan saved: its profit is what would be saved");
  await click(btn("Save as original plan"));
  await t.saveKey();
  await wait();
  assert(/^Original plan saved from the current numbers: \$[\d,]+ projected profit$/.test(saved(fNP).mgmt.log[0].text), "and the log says so without a grade");
  assert(!t.errors.length, "no errors: " + t.errors.slice(0, 2).join(" | "));
  console.log("\nALL GOOD");
  process.exit(0);
})().catch((e) => {
  console.error(e.stack ? e.stack.split("\n").slice(0, 4).join("\n") : e);
  process.exit(1);
});
