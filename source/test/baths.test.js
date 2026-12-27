// v165: a comp's price is moved to this house's bathrooms by what the sales in its school district show, no comp is left out
// because of its bathrooms, and the match loses the gap itself. (Arie, December 27, 2026: a difference between 1.5 and 2
// bathrooms has to be backed by sales; in some areas there is a gap, and not a really big one.)
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const J = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const near = (a, b, by = 1e-9) => Math.abs(a - b) <= by;

(async () => {
  const drive = makeDrive();
  const A = "100 Sample Ave, Indianapolis, IN 46201";
  const same = { beds: 3, year: 1950, levels: "1", base: "none", gar: "2", garKind: "detached", dom: 9, cond: "reno" };
  const id = drive.add(A + ".json", {
    address: A, sqft: 1300, yearBuilt: 1950, arv: 250000, purchase: 100000, holdMonths: 5, useRepairBuilder: false, manualRepair: 40000, analysisDate: day(3), stage: "analyzing", stageHistory: [], actuals: [],
    mgmt: {
      source: "Wholesaler",
      compHome: { beds: 3, baths: 1.5, levels: "1", base: "none", gar: "2", garKind: "detached" },
      comps: [
        { id: "k1", address: "102 Sample Ave, Indianapolis, IN 46201", price: 250000, date: day(60), sqft: 1300, baths: 1.5, ...same },
        { id: "k2", address: "104 Sample Ave, Indianapolis, IN 46201", price: 280000, date: day(50), sqft: 1300, baths: 3, ...same },
        { id: "k3", address: "106 Sample Ave, Indianapolis, IN 46201", price: 300000, date: day(40), sqft: 1560, baths: 2, ...same },
        { id: "k4", address: "108 Sample Ave, Indianapolis, IN 46201", price: 240000, date: day(30), sqft: 1300, ...same },
      ],
    },
    schema: 2, savedBy: "Arie", savedAt: day(3) + "T08:00:00.000Z",
  });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, win, click, btn, setVal, field, settle, sleep, nav } = t;

  console.log("1. The gaps");
  const [rule, by] = [win.eval("slBath"), win.eval("slBathBy")];
  const ips = rule("Indianapolis Public Schools");
  assert(ips.own && ips.n === 9112 && near(by(ips, 1.5, 2), 1.035, 0.0005) && near(by(ips, 2, 1.5), 1 / 1.035, 0.0005) && by(ips, 2, 2) === 1, "2 sell for 3.5% more than 1.5 in Indianapolis Public Schools, and the other way it's the same gap");
  assert(rule("Metropolitan School District of Perry Township").where === "Perry Township" && rule("PERRY TOWNSHIP METROPOLITAN SCHOOL DISTRICT").own && near(by(rule("Perry Township"), 1.5, 2), 1.011, 0.0005) && near(by(rule("Washington Township"), 1.5, 2), 1.051, 0.0005), "each district has its own, however its name is written: 1.1% in Perry, 5.1% in Washington");
  assert(["", "Speedway", "Lakewood City School District"].every((s) => !rule(s).own && rule(s).n === 47938 && near(by(rule(s), 1.5, 2), 1.045, 0.0005)), "anywhere else: the four counties together, 4.5%");
  assert(by(ips, 0, 2) === 1 && by(ips, 2, 0) === 1 && by(ips, "", 2) === 1, "bathrooms that aren't known move nothing");
  assert(by(ips, 4, 6) === 1 && by(ips, 0.5, 1) === 1 && near(by(ips, 1.5, 2.1), by(ips, 1.5, 2)), "over 4 is as 4, under 1 as 1, and an odd number goes to the nearest half");
  const table = J(win.eval("SL_BATH"));
  assert(Object.values(table).every((v) => v.length === 8 && v[0] > 500 && v[2] === 0 && v.slice(1).every((x, i, a) => !i || x >= a[i - 1])) && Object.keys(table).length === 19, "in 18 districts and in all of them together, more bathrooms never make a house cheaper");

  console.log("2. The match, and what counts");
  const G = win.eval("cmpGrade");
  const home = { type: "sf", style: "Ranch", sqft: 1500, lot: 8000, sub: "Sample Trails", school: "Indianapolis Public Schools", water: 0, ...same, baths: 1.5 };
  const g = (baths, more = {}) => G(home, { ...home, date: day(40), baths, ...more }, { mi: 0.2, roads: true, between: [], on: null, homeOn: null });
  const it = (r) => r.items.find((i) => i.k === "baths");
  assert([1, 2, 2.5, 3, 3.5, 4].map((b) => it(g(b)).m).join() === "3,3,7,9,10,15" && it(g(1.5)).m === 0, "the match loses the gap itself: 3% for 2 against 1.5, not 10%");
  assert(it(g(2)).t === "0.5 bath more (price adjusted)" && it(g(3)).t === "1.5 baths more (price adjusted)" && it(g(0)).s === "na" && it(g(0)).m === 3, "it says the price is adjusted; not known takes off 3%");
  const poor = { base: "full", gar: "0", levels: "2", style: "Colonial", sub: "Other" };
  assert(g(1.5, poor).fits && [0, 1, 2, 3, 4, 5].every((b) => g(b, poor).fits && it(g(b, poor)).p === 0), "a house that counts goes on counting, whatever its bathrooms");

  // ---------- the maps and the state's record, made up ----------
  const box = ([y, x], d = 0.00018) => ({ rings: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });
  const at = (no) => [39.8 + (no - 100) * 0.0002, -86.1];
  let district = "Indianapolis Public Schools";
  win.__jsonpMock = async (url) => {
    const u = decodeURIComponent(url);
    if (/geocoding\.geo/.test(url)) {
      const no = Number((u.match(/address=(\d+)/) || [])[1]);
      const [y, x] = at(no);
      return { result: { addressMatches: [{ matchedAddress: `${no} SAMPLE AVE`, coordinates: { y, x }, addressComponents: { state: "IN", city: "INDIANAPOLIS", streetName: "SAMPLE", zip: "46201" }, geographies: { Counties: [{ NAME: "Marion County" }], "Unified School Districts": [{ NAME: district, BASENAME: district }] } }] } };
    }
    if (/MapIndyProperty\/MapServer\/10/.test(url)) {
      const no = (u.match(/STNUMBER='(\d+)'/) || [])[1];
      return { features: no ? [{ attributes: { PARCEL_C: "9" + no, STNUMBER: no, PRE_DIR: " ", STREET_NAME: "SAMPLE", ZIPCODE: "46201", ESTSQFT: 7000, PROPERTY_SUB_CLASS: 510, LEGAL_DESCRIPTION_: "SAMPLE HILLS L 1" }, geometry: box(at(Number(no))) }] : [] };
    }
    return { features: [] };
  };
  const fetch0 = win.fetch;
  win.fetch = async (u, o) => (/sales-data|house-data/.test(String(u)) ? { ok: false, status: 404 } : fetch0(u, o));
  const until = async (f) => {
    for (let i = 0; i < 160 && !f(); i++) await sleep(50);
    return f();
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await sleep(60);
  await settle(12);
  await t.dash(/^Properties/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => /100 Sample/.test(r.textContent)));
  await sleep(40);
  await click(nav(/^Comps/));
  const row = (no) => [...doc.querySelectorAll("tr[data-comp]")].find((r) => r.textContent.includes(no + " Sample"));
  const kpi = () => doc.querySelector(".cmp .kpi-tile .kpi-v").textContent;
  const K = (x) => "$" + (Math.round(x / 1000) * 1000).toLocaleString("en-US");
  await until(() => row(108) && !/Checking/.test(doc.querySelector(".cmp-houses").textContent) && /%/.test(row(108).querySelector(".cmp-v").textContent));

  console.log("3. On the screen");
  const sized = 300000 * Math.pow(1300 / 1560, 0.4);
  const worth = [250000, 280000 * Math.exp(-0.084), sized * Math.exp(-0.0344), 240000];
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  assert([102, 104, 106, 108].every((n) => row(n).querySelector(".cmp-use").checked) && kpi() === K(mean(worth)), `all four count, and the value is of the moved prices: ${kpi()}`);
  assert(row(104).textContent.includes(`${K(worth[1])} with 1.5 baths`) && row(106).textContent.includes(`${K(worth[2])} at this size, with 1.5 baths`) && !/with 1\.5 baths|at this size/.test(row(102).textContent + row(108).textContent), "each moved price is on its row, with what it was moved for");
  assert(/moved to this house's 1\.5 bathrooms too, by what houses sold for in Indianapolis Public Schools: 3\.5% more with 2 than with 1\.5, and 8\.8% more with 3 \(9,112 sales\)/.test(doc.querySelector(".cmp-rule").textContent), "over the list: the gaps themselves, where they're from, and by how many sales");
  const how = async (n) => {
    await click(row(n).querySelector(".cmp-v"));
    const p = doc.querySelector(".cmp-ck-mv");
    const s = p ? p.textContent : "";
    await click(row(n).querySelector(".cmp-v"));
    return s;
  };
  const said = await how(106);
  assert(said === `${K(worth[2])} for this house: it sold for $300,000. At 1,300 sq ft and not 1,560, that's ${K(sized)}. With 1.5 baths and not 2, it's 3.4% less: in Indianapolis Public Schools 9,112 sales show that 2 sell for 3.5% more than 1.5.`, "a click on the match says how its price got there: " + said);
  assert(/It's the same size\. With 1\.5 baths and not 3, it's 8\.1% less/.test(await how(104)) && (await how(102)) === "" && (await how(108)) === "", "and nothing where nothing moved");

  await click(row(108).querySelector('[aria-label^="Edit"]'));
  await setVal(field("Baths", doc.querySelector(".cmp-form")), 1);
  await click(btn(/^Save$/, doc.querySelector(".cmp-form")));
  worth[3] = 240000 * Math.exp(0.0247);
  assert(row(108).textContent.includes(`${K(worth[3])} with 1.5 baths`) && kpi() === K(mean(worth)), "one with fewer bathrooms goes up, once they're known: " + kpi());
  const saved = await until(() => {
    const c = JSON.parse(drive.files[id].content).mgmt.comps.find((x) => x.id === "k4");
    return c.baths === 1 ? c : null;
  });
  assert(saved.price === 240000 && !("mv" in saved), "the price that's kept is the one it sold for");
  const errs = t.errors.filter((e) => !/Not implemented|act\(/.test(e));
  assert(!errs.length, "no errors: " + errs.slice(0, 2).join(" | "));
  console.log("baths: all good");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED: " + e.stack);
  process.exit(1);
});
