// v147: Undo and Redo for every change. One history for the app: a pause in typing closes a step; Undo puts back only
// what that step changed (another person's save since stays); files go to Drive's trash and come back out of it
// (Photo log deletes, a deleted deal, a removed attachment); Ctrl+Z works outside text boxes; a lien waiver sent
// for signature can't be called back, so Undo stops there; opening another deal starts a fresh history.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const J = (x) => JSON.parse(JSON.stringify(x));

// ---------- the pure parts ----------
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(C);
vm.runInContext(code + ";this.__g={undoApply,undoLabel,undoList,undoKeyOf};", C);
const G = C.__g;

console.log("1. One step back, on top of what's there now");
const before = { arv: 200000, purchase: 100000, actuals: [{ id: 1, label: "Permit", amount: 300 }], mgmt: { log: [{ id: "a" }], contacts: [{ id: "c1", name: "Dan" }] } };
const after = J(before);
after.arv = 210000;
after.actuals = [];
after.mgmt.contacts.push({ id: "c2", name: "Lisa" });
after.mgmt.log.unshift({ id: "b" });
let cur = J(after);
cur.purchase = 95000; // someone else's change since
cur.mgmt.log.unshift({ id: "c" });
let r = G.undoApply(after, before, cur);
assert(r.arv === 200000 && r.actuals.length === 1 && r.actuals[0].label === "Permit" && r.mgmt.contacts.map((c) => c.id).join() === "c1", "the step's changes go back: ARV, the removed expense returns, the added contact goes");
assert(r.purchase === 95000, "a change made since (the other person's price) stays");
assert(r.mgmt.log.map((l) => l.id).join() === "c,b,a", "the activity log stays as it is");
const redo = G.undoApply(before, after, r);
assert(redo.arv === 210000 && !redo.actuals.length && redo.mgmt.contacts.length === 2 && redo.purchase === 95000, "Redo puts the step back, the later change still kept");
assert(G.undoLabel({ ...before, investorAuto: true }, { ...before, arv: 210000, investorAuto: true }) === "ARV: $200,000 → $210,000", "a step in words: ARV: $200,000 → $210,000");
assert(G.undoKeyOf({ arv: 1, savedAt: "x", investorAuto: true, investorAmount: 5 }) === G.undoKeyOf({ arv: 1, savedAt: "y", investorAuto: true, investorAmount: 9 }), "when it was saved and an automatic investor amount don't count as changes");
const list = G.undoList([{ id: "a", name: "A" }, { id: "b", name: "B" }], [{ id: "a", name: "A" }], [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "z", name: "Z" }]);
assert(list.map((x) => x.id).join() === "a,z", "team contacts: the added one goes, one someone added since stays");

// ---------- the app ----------
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const txn = () => {
  const o = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (o[k] = { on: false, val: 0 }));
  return o;
};
const deal = (address, stage, extra) => ({
  address, sqft: 1200, holdMonths: 5, arv: 240000, yearBuilt: 1950, purchase: 110000, repairs: [], useRepairBuilder: false, manualRepair: 40000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.12, points: 0, investorAmount: 0, investorAuto: true, investorRate: 0.09,
  analysisDate: day(-60), taxAnnual: 2400, insMonthly: 100, utilGas: 50, utilWater: 50, utilElec: 50, hoaMonthly: 0, miscHold: 0,
  buyTxn: txn(), sellTxn: txn(), actualSale: 0, stage, uwBaseline: null, actuals: [],
  mgmt: { closing: { date: day(-40), price: 110000 }, rehab: { startDate: day(-30), milestones: [{ id: "m1", label: "Demo", status: "done" }, { id: "m2", label: "Drywall", status: "todo" }] }, contacts: [], log: [] },
  ...(extra || {}),
});

(async () => {
  const drive = makeDrive();
  const pine = drive.add("18 Pine St, Cleveland, OH 44102.json", deal("18 Pine St, Cleveland, OH 44102", "rehab", { photosUrl: "https://drive.google.com/drive/folders/PICS" }));
  const elm = drive.add("5 Elm St, Cleveland, OH 44105.json", deal("5 Elm St, Cleveland, OH 44105", "rehab"));
  // the photos folder, and Drive's trash (PATCH trashed true / false)
  const tree = {
    PICS: [
      { id: "p1", name: "Kitchen.jpeg", mimeType: "image/jpeg", createdTime: "2026-12-08T15:00:00Z", thumbnailLink: "https://lh3.googleusercontent.com/p1=s220" },
      { id: "p2", name: "Bath.jpeg", mimeType: "image/jpeg", createdTime: "2026-12-08T15:01:00Z", thumbnailLink: "https://lh3.googleusercontent.com/p2=s220" },
    ],
  };
  const trash = {};
  const patches = [],
    deletes = [];
  const base = drive.handle;
  drive.handle = async (url, opts = {}) => {
    const u = new URL(url);
    const json = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });
    const q = u.searchParams.get("q") || "";
    if (u.pathname === "/drive/v3/files" && /mimeType contains 'image\/'/.test(q)) return json({ files: tree[(q.match(/'([^']+)' in parents/) || [])[1]] || [] });
    // the deal list leaves out what's in the trash
    if (u.pathname === "/drive/v3/files" && (opts.method || "GET") === "GET" && /trashed=false/.test(q) && /application\/json/.test(q)) {
      const res = await base(url, opts);
      const j = await res.json();
      return json({ ...j, files: (j.files || []).filter((f) => !trash[f.id]) });
    }
    const m = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (m && opts.method === "DELETE") deletes.push(m[1]);
    if (m && opts.method === "PATCH" && /"trashed"/.test(opts.body || "")) {
      const on = JSON.parse(opts.body).trashed;
      patches.push(`${m[1]}:${on}`);
      const id = m[1];
      if (on) {
        const i = tree.PICS.findIndex((f) => f.id === id);
        if (i >= 0) trash[id] = tree.PICS.splice(i, 1)[0];
        else trash[id] = true;
      } else {
        if (trash[id] && trash[id].mimeType) tree.PICS.push(trash[id]);
        delete trash[id];
      }
      return json({ id });
    }
    return base(url, opts);
  };
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc: d, win, click, btn, setVal, settle, sleep, nav } = t;
  let answer = true;
  win.confirm = () => answer;
  const file = (id) => JSON.parse(drive.files[id || pine].content);
  const wait = async (ms = 1900) => {
    await sleep(ms);
    await settle(10);
  };
  const field = (re) => [...d.querySelectorAll("label")].find((l) => re.test(l.textContent) && l.querySelector('input[inputmode="decimal"]')).querySelector("input");
  // pressing a button takes the focus out of the box being typed in (jsdom doesn't do that by itself)
  const unfocus = async () => {
    [...d.querySelectorAll("input")].forEach((i) => i.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true })));
    await settle(3);
  };
  const press = async (b) => {
    await unfocus();
    await click(b);
  };
  const undoB = () => d.querySelector('[data-act="app-undo"]');
  const redoB = () => d.querySelector('[data-act="app-redo"]');
  const toast = () => [...d.querySelectorAll(".toast")].map((x) => x.textContent).join(" ");
  const key = async (k, o = {}, target) => {
    (target || d.body).dispatchEvent(new win.KeyboardEvent("keydown", { key: k, ctrlKey: true, bubbles: true, cancelable: true, ...o }));
    await settle(6);
  };

  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await wait(80);
  console.log("2. The buttons, then a typed change");
  assert(undoB() && redoB() && undoB().disabled && redoB().disabled, "Undo and Redo in the top bar, nothing to undo yet");
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("18 Pine St")));
  await wait(80);
  assert(undoB().disabled, "opening a deal isn't a change");
  await click(nav(/^Flip analysis$/));
  await setVal(field(/After repair value/), "25");
  await setVal(field(/After repair value/), "250000");
  await wait();
  assert(!undoB().disabled && /Undo: ARV: \$240,000 → \$250,000/.test(undoB().title), "a typed number is one step: Undo: ARV: $240,000 → $250,000");
  assert(file().arv === 250000, "and it was saved");
  await setVal(field(/Hold time/), "6");
  await wait();
  await press(undoB());
  await wait();
  assert(field(/Hold time/).value === "5" && field(/After repair value/).value === "250,000", "Undo: the last step (hold time) goes back, the ARV stays");
  assert(file().holdMonths === 5 && /Undone: Hold/.test(toast()), "saved that way, with a note saying what was undone");
  assert(!redoB().disabled && /Redo: Hold/.test(redoB().title), "Redo is ready with the hold time");
  await press(undoB());
  await wait();
  assert(field(/After repair value/).value === "240,000" && file().arv === 240000 && undoB().disabled, "Undo again: the ARV too; nothing left to undo");
  await press(redoB());
  await wait();
  assert(field(/After repair value/).value === "250,000" && file().arv === 250000, "Redo brings the ARV back");

  console.log("3. Ctrl+Z, and not in a text box");
  await key("z", {}, field(/After repair value/));
  await wait(300);
  assert(field(/After repair value/).value === "250,000", "Ctrl+Z inside a number box is left to the box (undoes the typing)");
  await unfocus();
  await key("z");
  await wait();
  assert(field(/After repair value/).value === "240,000", "Ctrl+Z elsewhere undoes the step");
  await key("z", { shiftKey: true });
  await wait();
  assert(field(/After repair value/).value === "250,000", "Ctrl+Shift+Z redoes it");

  console.log("4. Someone else's save in between stays");
  await setVal(field(/Hold time/), "7");
  await wait();
  {
    const v = file();
    v.purchase = 120000;
    drive.files[pine].content = JSON.stringify(v);
    drive.touch(pine, "Ofer Cohen");
  }
  [field(/Hold time/), field(/After repair value/)].forEach((i) => i.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true })));
  win.dispatchEvent(new win.Event("focus"));
  await wait(200);
  assert(field(/Purchase price/).value === "120,000", "Ofer's price shows up");
  assert(/Undo: Hold/.test(undoB().title), "his save isn't a step of mine: Undo still offers my hold time");
  await press(undoB());
  await wait();
  assert(field(/Hold time/).value === "5" && field(/Purchase price/).value === "120,000" && file().purchase === 120000 && file().holdMonths === 5, "Undo: my hold time back to 5, Ofer's price stays");

  console.log("5. Photo log: Delete, then Undo brings them back from Drive's trash");
  await click(nav(/^Photo log$/));
  await wait(200);
  const tile = (id) => d.querySelector(`[data-photo="${id}"]`);
  assert(tile("p1") && tile("p2"), "two photos");
  await click(d.querySelector('[data-act="select"]'));
  await click(tile("p1"));
  await click(d.querySelector('[data-act="delete"]'));
  await wait(200);
  assert(!tile("p1") && patches.includes("p1:true"), "deleted: to Drive's trash");
  assert(/Undo: 1 site photo deleted/.test(undoB().title), "Undo: 1 site photo deleted");
  await press(undoB());
  await wait(300);
  assert(patches.includes("p1:false") && tile("p1"), "Undo: taken back out of the trash, and it shows again");
  await wait();
  assert(file().mgmt.log.some((l) => /brought back from Drive's trash \(Undo\)/.test(l.text)), "the activity log says it was brought back");
  await press(redoB());
  await wait(300);
  assert(patches.filter((p) => p === "p1:true").length === 2 && !tile("p1"), "Redo deletes it again (to the trash)");
  await press(undoB());
  await wait(300);
  assert(tile("p1"), "and Undo once more brings it back");

  console.log("6. Sent outside the app: Undo stops there");
  win.__undoApi.wall("Lien waiver sent to DK Renovations");
  await wait(200);
  assert(undoB().disabled && /Can't undo: Lien waiver sent to DK Renovations/.test(undoB().title), "nothing before the send can be undone, and the button says why");
  await click(nav(/^Flip analysis$/));
  await setVal(field(/Hold time/), "8");
  await wait();
  assert(!undoB().disabled && /Hold/.test(undoB().title), "a change after it can be");
  await press(undoB());
  await wait();
  assert(field(/Hold time/).value === "5" && undoB().disabled, "undone back to the send, no further");

  console.log("7. Another deal: a fresh history");
  await setVal(field(/Hold time/), "9");
  await wait();
  await t.dash(/^Active projects/);
  await wait(80);
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("5 Elm St")));
  await wait(80);
  assert(undoB().disabled, "opening 5 Elm: nothing to undo (18 Pine's steps don't apply here)");

  console.log("8. A deleted deal goes to Drive's trash, and Undo brings it back");
  await click(d.querySelector(".tb-search"));
  await settle(4);
  const row = [...d.querySelectorAll(".finder *")].find((x) => x.querySelector && x.querySelector('[aria-label="Delete deal"]') && /18 Pine/.test(x.textContent) && !/5 Elm/.test(x.textContent));
  await click(row.querySelector('[aria-label="Delete deal"]'));
  await wait(200);
  assert(trash[pine] && !deletes.includes(pine), "the deal went to Drive's trash, not deleted for good");
  assert(/Undo: Deal deleted: 18 Pine St/.test(undoB().title), "Undo: Deal deleted: 18 Pine St…");
  await press(undoB());
  await wait(200);
  assert(!trash[pine] && patches.includes(`${pine}:false`), "Undo: back out of the trash");
  await t.dash(/^Active projects/);
  await wait(80);
  assert([...d.querySelectorAll("tr.dt-row")].some((r) => r.textContent.includes("18 Pine St")), "and back on the list");

  console.log("9. Team contacts");
  await t.dash(/^Contacts/);
  await wait(80);
  await click(btn(/Add contact/));
  await setVal(d.querySelector('.ct-new [aria-label="Name"]'), "Nina Reyes");
  await setVal(d.querySelector('.ct-new [aria-label="Role"]'), "Inspector");
  await click(btn("Save contact", d.querySelector(".ct-new")));
  await wait(200);
  const team = () => {
    const f = Object.values(drive.files).find((x) => x.name === "Deal Breaker contacts.json");
    return f ? JSON.parse(f.content).contacts || [] : [];
  };
  assert(team().some((c) => c.name === "Nina Reyes"), "Nina saved to the team's contacts");
  assert(/Undo: Team contacts: added Nina Reyes/.test(undoB().title), "Undo: Team contacts: added Nina Reyes");
  await press(undoB());
  await wait(200);
  assert(!team().some((c) => c.name === "Nina Reyes"), "Undo: she's off the team's contacts");
  await press(redoB());
  await wait(200);
  assert(team().some((c) => c.name === "Nina Reyes"), "Redo: back on");

  assert(t.errors.length === 0, "no errors " + t.errors.join(" | "));
  console.log("\nALL UNDO TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
