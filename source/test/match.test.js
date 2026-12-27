// v161: how well a comp matches, in percent: what the number is made of, and that nothing that counted before moved
const { boot, makeDrive } = require("./harness");
const assert = (ok, what) => {
  if (!ok) throw new Error("ASSERT: " + what);
  console.log("  ✓ " + what);
};
(async () => {
  const t = await boot({ drive: makeDrive(), settings: { clientId: "c", folderId: "f" } });
  const win = t.win;
  const G = win.eval("cmpGrade");
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const home = { type: "sf", style: "Ranch", levels: "1", beds: 3, baths: 2, base: "none", gar: "2", garKind: "attached", sqft: 1500, year: 1980, lot: 8000, sub: "Sample Trails", school: "Sample Schools", water: 0 };
  const twin = { ...home, date: day(-40), dom: 20, cond: "reno" };
  const here = { mi: 0.2, roads: true, between: [], on: null, homeOn: null };
  const g = (c, x, h) => G(h || home, { ...twin, ...c }, { ...here, ...x });
  const sum = (r, f = () => true) => r.items.filter(f).reduce((a, i) => a + i.m, 0);

  console.log("1. What the number is");
  assert(g().pct === 100 && g().known === 19 && !g().why.length, "the same house in every fact: 100%");
  const none = G({}, {}, {});
  assert(none.pct === 0 && sum(none) === 100 && none.items.every((i) => i.s === "na"), "nothing known: 0%, so what isn't known adds up to all of it");
  assert(g({ beds: 0, baths: 0, cond: "" }).pct === 100 - 3 - 3 - 6 && g({ beds: 0, baths: 0, cond: "" }).un === 12 && g({ beds: 0 }).off === 0, "what isn't known takes off, apart from what's different");
  const mix = g({ baths: 1, sqft: 1950, year: 0, sub: "Other Estates" }, { between: [{ n: "Main St", c: "main" }] });
  assert(mix.pct === 100 - sum(mix) && mix.off === sum(mix, (i) => i.s !== "na") && mix.un === sum(mix, (i) => i.s === "na") && mix.why[0] === "across Main St", "it's 100 less what each fact takes off, and the reasons start with what takes the most");

  console.log("2. What matters more takes off more");
  const off = (k, c, x) => g(c, x).items.find((i) => i.k === k).m;
  assert(off("baths", { baths: 1 }) === 7 && off("baths", { baths: 1.5 }) === 5 && off("beds", { beds: 4 }) === 4 && off("beds", { beds: 5 }) === 11, "v165: bathrooms by the gap the sales show, 1 against 2 is 7% and 1.5 against 2 is 5%; a bedroom 4%, two of them 11%");
  assert(off("on", {}, { on: { n: "Main St" } }) === 10 && off("road", {}, { between: [{ n: "Main St", c: "main" }] }) === 13 && off("road", {}, { between: [{ n: "I-1", c: "hwy" }] }) === 18 && off("road", {}, { between: [{ n: "Elm St", c: "busy" }] }) === 4, "on a main road 10%, across one 13%, across a highway 18%, across a busier street 4%");
  assert(off("base", { base: "full", fin: "yes" }) === 10 && off("school", { school: "Other" }) === 14 && off("sub", { sub: "Other" }) === 4 && off("cond", { cond: "poor" }) === 13, "a basement 10%, another school district 14%, another subdivision 4%, a house that needs work 13%");
  assert(off("sqft", { sqft: 1650 }) === 0 && off("sqft", { sqft: 1750 }) === 4 && off("sqft", { sqft: 1920 }) === 10 && off("sqft", { sqft: 2400 }) === 15, "its price is moved to this size, so up to 10% bigger takes nothing off, and much bigger 15%");
  assert(off("date", { date: day(-100) }) === 0 && off("date", { date: day(-220) }) === 3 && off("date", { date: day(-300) }) === 6, "the more recent the better: half a year ago 3%, over nine months 6%");
  const facts = { style: "Colonial", levels: "2", beds: 4, baths: 3, base: "full", gar: "0", sqft: 2100, year: 1940, lot: 20000, sub: "Other", school: "Other", cond: "poor", dom: 200, date: day(-300) };
  const drop = (c) => 100 - g(c).pct;
  assert(Object.keys(facts).every((k) => drop({ [k]: facts[k] }) > 0) && Object.keys(facts).filter((k) => k !== "dom" && k !== "date" && k !== "sqft").every((k) => drop({ [k]: Array.isArray(facts[k]) ? [] : typeof facts[k] === "number" ? 0 : "" }) < drop({ [k]: facts[k] })), "every difference lowers it, and by more than not knowing");

  console.log("3. Outside the rules");
  assert(g({}, { mi: 0.5 }).pct === 100 && g({}, { mi: 0.6 }).pct === 55 && g({}, { mi: 1.1 }).pct === 50 && g({}, { mi: 9 }).pct === 40, "over half a mile: 55% at best, and less the farther it is");
  assert(g({ date: day(-400) }).pct === 55 && g({ date: day(-580) }).pct === 50 && g({ date: day(-1500) }).pct === 40 && g({ date: day(30) }).pct === 55, "over a year ago, or dated ahead, too");
  assert(g({ type: "condo" }).pct === 55 && !g({ type: "condo" }).fits && !g({}, { mi: 0.6 }).fits && g({}, { mi: 3 }).why[0] === "3.0 mi away", "another type of house too, and none of them counts by itself");

  console.log("4. What counted before still does");
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed / 2147483648);
  const pick = (v) => v[Math.floor(rnd() * v.length)];
  let n = 0,
    fits = 0;
  for (let i = 0; i < 3000; i++) {
    const c = { type: pick(["sf", "sf", "sf", "", "condo"]), style: pick(["Ranch", "Colonial", ""]), levels: pick(["1", "1.5", "2", ""]), beds: pick([0, 2, 3, 3, 4, 5]), baths: pick([0, 1, 1.5, 2, 2, 2.5, 3]), base: pick(["none", "none", "half", "full", ""]), fin: pick(["", "no", "yes"]), gar: pick(["2", "2", "1", "0", ""]), garKind: pick(["attached", "detached", ""]), sqft: pick([0, 1100, 1400, 1500, 1700, 2000]), year: pick([0, 1940, 1965, 1980, 1985]), lot: pick([0, 5000, 8000, 21000]), sub: pick(["Sample Trails", "Other", ""]), school: pick(["Sample Schools", "Sample Schools", "Other", ""]), date: pick([day(-20), day(-120), day(-250), day(-320), day(-420), ""]), dom: pick([0, 10, 80, 150]), cond: pick(["reno", "avg", "poor", ""]), water: pick([undefined, 0]) };
    const r = G(home, c, { ...here, mi: pick([0.1, 0.3, 0.5, 0.5, 0.8, null]), between: pick([[], [], [{ n: "Main St", c: "main" }]]) });
    const was = !(r.items.some((x) => x.s === "bad") || 100 - r.items.reduce((a, x) => a + x.p, 0) < 55); // the rule of v134
    if (r.fits !== was || r.pct !== Math.max(0, 100 - sum(r)) || r.off + r.un !== sum(r) || r.items.some((x) => !Number.isInteger(x.m) || x.m < 0)) throw new Error("ASSERT: a house that counts, and its number: " + JSON.stringify(c));
    // v165: whatever its bathrooms are, it counts or doesn't all the same
    if ([1, 2, 4].some((baths) => G(home, { ...c, baths }, { ...here, mi: 0.3 }).fits !== G(home, { ...c, baths: 0 }, { ...here, mi: 0.3 }).fits)) throw new Error("ASSERT: bathrooms leave no house out: " + JSON.stringify(c));
    n++;
    fits += r.fits;
  }
  assert(n === 3000 && fits > 300 && fits < 2700, `the same houses count by themselves as before, and the numbers add up (${fits} of ${n} made-up houses)`);
  const C = win.eval("cmpCounts");
  assert(C({ date: day(-9) }, { fits: true }, null) && !C({ date: "" }, { fits: true }, null) && !C({ date: day(-9) }, { fits: true }, {}) && !C({ date: day(-9) }, { fits: false }, null), "without a date, or listed twice, it doesn't");
  const errs = t.errors.filter((e) => !/Not implemented|act\(/.test(e));
  assert(!errs.length, "no errors: " + errs.slice(0, 2).join(" | "));
  console.log("match: all good");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED: " + e.stack);
  process.exit(1);
});
