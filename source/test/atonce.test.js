// v158: two saves at the same moment. Both windows look at the file before either of them writes, so both see nothing
// new, and the second write covers the first. The one that was covered sees it on its next look and goes in again,
// merged. Two windows of the app here, on one Drive.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
const deal = (address, o = {}) => ({
  schema: 2, address, stage: "analyzing", arv: 200000, purchase: 100000, holdMonths: 4, manualRepair: 40000, investorAuto: true, sqft: 1200, yearBuilt: 1950, buyTxn: txn(), sellTxn: txn(), stageHistory: [], actuals: [],
  savedAt: "2026-10-01T09:00:00Z", ...o, mgmt: { log: [], contacts: [], ...(o.mgmt || {}) },
});
const SET = { clientId: "c", folderId: "f" };

const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder, setTimeout, clearTimeout };
vm.createContext(C);
vm.runInContext(code + ";this.__g={saveLost,savesIn,savesWith,mergeDeal,slSameAt,dupDeals};", C);
const G = C.__g;

(async () => {
  console.log("1. Which saves are in a version");
  const P = { arv: 1 },
    A1 = { arv: 2 };
  const chain = [{ id: "a2", prev: "a1", base: A1 }, { id: "a1", prev: "p", base: P }];
  assert(G.saveLost(chain, { saves: ["b1", "a2", "a1", "p"] }) === null, "my last save is in it");
  assert(G.saveLost(chain, { saves: ["b1", "p"] }) === P && G.saveLost(chain, { saves: ["b1", "a1", "p"] }) === A1, "it was written over: both started from the save under it, however many of mine are missing");
  assert(G.saveLost(chain, { saves: ["b9", "b8"] }) === null && G.saveLost(chain, {}) === null && G.saveLost([], { saves: ["b1"] }) === null, "a version that doesn't say (an older app's) isn't guessed about");
  assert(G.savesIn({}, "T1").join() === "m:T1" && G.savesIn({ saves: ["x"] }, "T1").join() === "x" && G.savesWith("n", ["a"], ["a", "p"]).join() === "n,a,p" && G.savesWith("n", [], Array.from({ length: 50 }, (_, i) => "s" + i)).length === 30, "a file from before has its time for a name; the list is short");
  const U = (o) => ({ mgmt: { utilities: { items: [{ type: "gas", id: "citizens", account: "" }, { type: "water", id: "citizens", account: "" }].map((x) => ({ ...x, account: o[x.type] || "" })) } } });
  const u = G.mergeDeal(U({}), U({ gas: "G1" }), U({ water: "W2" }));
  assert(u.data.mgmt.utilities.items.map((x) => x.type + x.account).join() === "gasG1,waterW2" && !u.clashes.length, "gas and water of one company, one from each: both stay");
  assert(G.slSameAt("1712 marigold avenue, indiana", "1712 Marigold Ave, IN") && G.slSameAt("35 Summer Dr Indianapolis, IN 46214", "35 Summer Drive, Indianapolis") && !G.slSameAt("12 Main St, Parma, OH", "12 Main St, Berea, OH"), "a state isn't a city: two ways of writing one address");
  const l = ["1712 Marigold Ave, Indianapolis, IN 46203", "1712 marigold avenue, indiana", "1712 Maribel Ave, Indianapolis, IN 46203", "40 Oak St Unit 2, Lakewood, OH", "40 Oak St Unit 3, Lakewood, OH"].map((n) => ({ name: n + ".json" }));
  const isDup = G.dupDeals(l);
  assert(l.map((f) => +isDup(f)).join("") === "11000", "the lists mark those two as one address twice, and not a street that starts the same or another unit");

  const X = "12 Order St, Indianapolis, IN 46201",
    Y = "34 Second Ave, Indianapolis, IN 46201";
  const drive = makeDrive();
  const fX = drive.add(X + ".json", deal(X, { stage: "rehab", stageHistory: [{ stage: "rehab", date: "2026-11-01", ts: "2026-11-01T10:00:00Z" }], mgmt: { std: { insurance: 1 }, closing: { date: "2026-11-01", price: 100000 }, checklists: { contract: [], rehab: [{ id: "r1", label: "Order dumpster", done: false }, { id: "r2", label: "Permits pulled", done: false }], market: [] } } }));
  const fY = drive.add(Y + ".json", deal(Y));
  const dirF = drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, updatedAt: "2026-10-01T09:00:00Z", contacts: [{ id: "k1", name: "Janey Hill", company: "Hill Homes", phone: "317-555-0100", email: "janey@example.com", role: "Wholesaler", roles: ["Wholesaler"] }] }, { appProperties: { dbContacts: "1" } });
  const saved = (id) => JSON.parse(drive.files[id].content);
  const start = async (email) => {
    const t = await boot({ drive, settings: SET });
    t.win.__DB_LOOK_MS = 120;
    t.win.__DB_SYNC_MS = 200;
    const f0 = t.win.fetch;
    t.win.fetch = async (u, o) => (/oauth2\/v3\/userinfo/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ email, name: email }) } : f0(u, o));
    await t.click(t.btn("Connect Google", t.doc.querySelector(".pf-empty")));
    t.wait = async (ms = 60) => (await t.sleep(ms), await t.settle(6));
    await t.wait();
    t.row = (x) => [...t.doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes(x));
    t.open = async (x, d) => (await t.dash(d), await t.click(t.row(x)), await t.wait(), await t.click(t.nav(/^Flip analysis/)), await t.wait());
    return t;
  };
  const a = await start("arie@example.com"),
    b = await start("ofer@example.com");
  // both look at the file before either writes; the first one's write lands, then the second one's covers it. Resolves
  // with the file as it was at that moment (the first window may put it right before the test gets to look)
  const race = (id, first, second) => {
    let looked, landed, over;
    const L = new Promise((r) => (looked = r)),
      W = new Promise((r) => (landed = r)),
      E = new Promise((r) => (over = r));
    const put = (t, before, after, look) => {
      const f0 = t.win.fetch;
      let once = false;
      t.win.fetch = async (u, o) => {
        const url = String(u),
          up = !once && url.includes("/upload/drive/v3/files/" + id) && (o || {}).method === "PATCH";
        if (up) (once = true), await before;
        const r = await f0(u, o);
        if (look && !up && url.includes("/drive/v3/files/" + id)) setTimeout(look, 0);
        if (up) after(saved(id));
        return r;
      };
      E.then(() => (t.win.fetch = f0));
    };
    put(first, L, landed);
    put(second, W, over, looked);
    return Promise.race([E, new Promise((_, no) => setTimeout(() => no(new Error("the two saves didn't meet")), 8000))]);
  };
  const both = async (ms = 900) => {
    for (let i = 0; i < 3; i++) await a.wait(ms / 3), await b.wait(20);
  };
  const type = async (t, label, v) => t.setVal(t.field(label), v);

  console.log("2. Two numbers of one deal, saved at the same moment");
  await a.open("12 Order St", /^Active projects/);
  await b.open("12 Order St", /^Active projects/);
  let met = race(fX, a, b);
  await type(a, "Square footage", 1310);
  await type(b, "Year built", 1961);
  await Promise.all([a.saveKey(), b.saveKey()]);
  let at = await met;
  assert(at.yearBuilt === 1961 && at.sqft === 1200, "(the second save covered the first)");
  await both();
  assert(saved(fX).yearBuilt === 1961 && saved(fX).sqft === 1310, "a moment later both are in the file");
  assert(/1,?310/.test(b.field("Square footage").value) && /1961/.test(a.field("Year built").value), "and on both screens");
  let log = saved(fX).mgmt.log.map((e) => e.by.split("@")[0] + ": " + e.text);
  assert(log.filter((x) => /Square feet/.test(x)).length === 1 && log.filter((x) => /Year built/.test(x)).length === 1 && log.some((x) => /^arie: Square feet/.test(x)) && log.some((x) => /^ofer: Year built/.test(x)), "one line for each, by the one who changed it: " + log.join(" | "));

  console.log("3. The same number by both");
  met = race(fX, a, b);
  await type(a, "Square footage", 1400);
  await type(b, "Square footage", 1500);
  await Promise.all([a.saveKey(), b.saveKey()]);
  await met;
  await both();
  const s = saved(fX);
  assert([1400, 1500].includes(s.sqft) && s.mgmt.log.some((e) => /at the same time/.test(e.text) && /1,?400/.test(e.text) && /1,?500/.test(e.text)), "one stays, and the log says what the other had: " + s.mgmt.log[0].text);

  console.log("4. Straight on to another deal after the save");
  met = race(fX, a, b);
  await type(a, "Year built", 1970);
  await type(b, "Hold time", 7);
  await Promise.all([a.saveKey(), b.saveKey()]);
  await met;
  await a.open("34 Second Ave", /^Properties/);
  await both(1500);
  assert(saved(fX).yearBuilt === 1970 && saved(fX).holdMonths === 7, "the first deal has both");
  assert(a.doc.querySelector(".crumbs").textContent.includes("34 Second Ave") && saved(fY).yearBuilt === 1950, "and the one on the screen wasn't touched");

  console.log("5. A task ticked on the Tasks screen while the other saves the deal");
  await a.dash(/^Tasks/);
  await a.wait(200);
  met = race(fX, a, b);
  await type(b, "Hold time", 8);
  await Promise.all([a.click([...a.doc.querySelectorAll(".tk-row")].find((r) => /Order dumpster/.test(r.textContent)).querySelector('input[type="checkbox"]')), b.saveKey()]);
  at = await met;
  assert(!at.mgmt.checklists.rehab.find((x) => x.id === "r1").done, "(the tick was covered)");
  await both(1500);
  assert(saved(fX).mgmt.checklists.rehab.find((x) => x.id === "r1").done && saved(fX).holdMonths === 8, "the task is done, and the months are there");
  assert(saved(fX).mgmt.log.filter((e) => /Order dumpster/.test(e.text)).length === 1, "with one line in the log");

  console.log("6. Two people added to the team's contacts");
  await b.dash(/^Contacts/);
  await a.dash(/^Contacts/);
  await a.wait(150);
  const addOne = async (t, name) => {
    await t.click(t.btn(/New contact|Add contact|Add a contact/));
    await t.setVal(t.doc.querySelector(".ct-form-g input"), name);
  };
  await addOne(a, "Rosa Lane");
  await addOne(b, "Grace Reed");
  met = race(dirF, a, b);
  await Promise.all([a, b].map((t) => t.click(t.doc.querySelector(".ct-form .ct-btn.primary, .ct-form button.primary"))));
  at = await met;
  assert(at.contacts.length === 2, "(the second covered the first)");
  await both(1500);
  assert(saved(dirF).contacts.map((c) => c.name).sort().join() === "Grace Reed,Janey Hill,Rosa Lane", "both are in the team's contacts");

  console.log("7. Nobody else: nothing more is written");
  const n0 = drive.calls ? drive.calls.length : 0;
  const v0 = drive.files[fX].modifiedTime + drive.files[fY].modifiedTime + drive.files[dirF].modifiedTime;
  await both(1200);
  assert(v0 === drive.files[fX].modifiedTime + drive.files[fY].modifiedTime + drive.files[dirF].modifiedTime, "the files stay as they are");
  assert(!a.errors.filter((e) => !/not implemented|act\(/i.test(e)).length && !b.errors.filter((e) => !/not implemented|act\(/i.test(e)).length, "no errors: " + [...a.errors, ...b.errors].slice(0, 2).join(" | ").slice(0, 300));
  console.log("\nAll good");
  a.win.close();
  b.win.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAILED", e);
  process.exit(1);
});
