// v153: lien waivers around a payment. A corrected email gets a new request, not a reminder to the old address; a
// request is cancelled here only once the signing service has cancelled it; View shows the document that was sent or
// signed; a waiver skipped once stays on the list; the final payment offers the final waivers; the contractor's
// insurance and the videos' warning show where the money goes out; signatures of every project are filed when the app
// opens; a contractor's new email in Contacts reaches the waivers.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const J = (x) => JSON.parse(JSON.stringify(x));
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const Cx = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createContext: () => ({}), createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(Cx);
vm.runInContext(code + ";this.__g={lwDoc,lwRequired,lwView,lwSentTo,lwSyncParties,lwMoney,ctInsurance,insuranceTasks,dealContractors,vcBeforePaying,attentionFor,summarizeDeal,mergeMgmt};", Cx);
const G = Cx.__g;
const pad = (n) => String(n).padStart(2, "0");
const day = (n) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;

console.log("1. The rules behind it");
{
  const L = { owner: "Kappa Flips LLC", parties: [{ id: "gc", role: "contractor", company: "Rivera Builders" }], payments: [{ id: "p1", amount: 10000, final: true }], waivers: [] };
  const d = G.lwDoc(L, { kind: "cf", party: "gc", payment: "p1", amount: 7080.83, gross: 10000, dl: [{ part: 2919.17, who: "Window Shop", label: "Order 16004" }] }, { address: "x", state: "IN" });
  assert(Object.fromEntries(d.fields)["Final payment"] === "$7,080.83" && d.paras.some((x) => /toward this final payment of \$10,000 in total/.test(x)) && !d.paras.some((x) => /progress payment/.test(x)), "a final waiver with a direct payment says final all through, to the cent");
  const V = G.lwView({ ...L, payments: [{ id: "p1", amount: 8080.83 }], waivers: [{ id: "w", key: "cp|gc|p1", kind: "cp", party: "gc", amount: 8081, status: "complete" }] });
  assert(V[0].chAmount && !V[0].ok, "signed for $8,081 when it's $8,080.83: flagged (it compared whole dollars)");
  const at = "2026-12-09T14:08:10.000Z";
  const mg = { log: [{ ts: "2026-12-09T14:08:10.400Z", text: "Lien waiver sent to Rivera Builders (old@example.com): Conditional Waiver and Release on Progress Payment, $11,000" }, { ts: "2026-12-09T14:08:12.000Z", text: "Lien waiver sent to Bright Electric (e@example.com): Conditional Waiver and Release on Progress Payment, $500" }] };
  assert(G.lwSentTo(mg, { kind: "cp", sentAt: at }, "Rivera Builders") === "old@example.com" && G.lwSentTo(mg, { kind: "up", sentAt: at }, "Rivera Builders") === "" && G.lwSentTo(mg, { kind: "cp", to: "x@y.co", sentAt: at }, "Rivera Builders") === "x@y.co", "the address a waiver went to: kept on it, or read from the activity log for one sent before v153");
  const dir = [{ id: "d1", name: "Sam Rivera", company: "Rivera Builders", email: "new@example.com", phone: "1" }];
  const P = [{ id: "gc", company: "Rivera Builders", name: "Sam Rivera", email: "old@example.com" }];
  assert(G.lwSyncParties(P, dir, [], null) === null, "a party linked to no card: left alone");
  assert(J(G.lwSyncParties([{ ...P[0], dirId: "d1" }], dir, [], null))[0].email === "new@example.com", "linked to its card: takes the card's email");
  const was = [{ id: "c", dirId: "d1", name: "Sam Rivera", company: "Rivera Builders", email: "old@example.com" }];
  const now = J(G.lwSyncParties(P, dir, was, [{ ...was[0], email: "new@example.com" }]));
  assert(now[0].email === "new@example.com" && now[0].dirId === "d1" && now[0].company === "Rivera Builders", "it had the contact's email until Contacts changed it: it follows, and is linked from here on");
  assert(G.lwSyncParties([{ ...P[0], email: "other@example.com" }], dir, was, [{ ...was[0], email: "new@example.com" }]) === null, "an email of its own, typed for the waivers: kept");

  const card = (docs) => ({ id: "d1", name: "Sam Rivera", company: "Rivera Builders", docs });
  const ins = (expires) => ({ kind: "Insurance certificate", expires });
  const t = "2026-12-24";
  assert(G.ctInsurance(card([]), t).st === "none" && G.ctInsurance(null, t).st === "none" && G.ctInsurance(card([{ kind: "W-9" }]), t).st === "none", "no certificate on file");
  assert(G.ctInsurance(card([ins("2026-12-01")]), t).st === "expired" && /insurance expired 12\/01\/2026, 23 days ago/.test(G.ctInsurance(card([ins("2026-12-01")]), t).text), "expired, and for how long");
  assert(G.ctInsurance(card([ins("2027-01-23")]), t).st === "soon" && G.ctInsurance(card([ins("2027-01-24")]), t).st === "ok" && G.ctInsurance(card([ins("")]), t).st === "nodate", "30 days before it runs out: soon; one with no date says so");
  assert(G.ctInsurance(card([ins("2026-12-01"), ins("2027-12-01")]), t).st === "ok", "a renewed certificate beside the old one: good");
  const con = [{ name: "Sam Rivera", company: "Rivera Builders", email: "", phone: "", dirId: "d1", next: { n: 3, planned: "2027-01-04" } }];
  const T = (docs) => G.insuranceTasks(con, [card(docs)], t);
  assert(T([ins("2027-01-23")])[0].label === "Rivera Builders: insurance is about to expire. Ask for the renewed certificate" && T([ins("2027-01-23")])[0].at === "2026-12-24" && T([ins("2027-01-23")])[0].due === "2027-01-23", "a task from 30 days before, due the day it runs out");
  assert(!T([ins("2027-01-24")]).length && /insurance expired\. Get the new certificate before payment 3 \(01\/04\)/.test(T([ins("2026-12-01")])[0].label) && /Rivera Builders: no insurance certificate on file\. Get it before payment 3/.test(T([])[0].label) && T([])[0].due === "2027-01-04", "expired, or none on file: a task, before the next payment; valid: none");
  assert(!G.insuranceTasks(con, null, t).length, "the team's contacts not read yet: nothing is claimed");

  const chk = (d, seen) => ({ id: "c" + d, status: "done", videoDate: d, result: { stages: [{ stage_id: "demo", seen }] } });
  const M = (doneAt, checks) => G.mergeMgmt({ rehab: { startDate: "2026-12-01", milestones: [{ id: "demo", label: "Demolition", status: "done", doneAt, pk: "h" }, { id: "roof", label: "Roof", status: "todo", pk: "g" }] }, videoChecks: checks });
  const b = G.vcBeforePaying(M("2026-12-15T11:00:00Z", [chk("2026-12-21", "in_progress"), chk("2026-12-09", "in_progress")]));
  assert(b && b.names === "Demolition" && b.day === "2026-12-21", "marked done on 12/15, and a video of 12/21 still shows it going on: worth a look");
  assert(!G.vcBeforePaying(M("2026-12-15T11:00:00Z", [chk("2026-12-09", "in_progress")])), "the only video is from before it was marked done: nothing to say");
  assert(!G.vcBeforePaying(M("2026-12-15T11:00:00Z", [chk("2026-12-21", "done"), chk("2026-12-16", "in_progress")])), "the newest video shows it finished: nothing");
  assert(G.vcBeforePaying(M("2026-12-15T11:00:00Z", [chk("2026-12-21", "in_progress")]), "h") && !G.vcBeforePaying(M("2026-12-15T11:00:00Z", [chk("2026-12-21", "in_progress")]), "g"), "only for the payments of the package the stage is in");
  assert(G.attentionFor({ st: "rehab", vp: "Demolition", lu: t }, t).some((a) => a.lvl === "amber" && /Marked done, but the last video shows work still going on: Demolition/.test(a.text)), "and in Status and risks");
}

// a stand-in for jsPDF
function FakePdf() {
  const texts = [];
  const api = {
    setFont() {}, setFontSize() {}, setTextColor() {}, setFillColor() {}, setDrawColor() {}, rect() {}, line() {}, addPage() {}, addImage() {},
    splitTextToSize: (s) => [String(s)],
    text: (s) => texts.push(String(s)),
    output: () => ({ size: 100, arrayBuffer: async () => new TextEncoder().encode("%PDF " + texts.join("\n")).buffer }),
    save() {},
  };
  return api;
}
const txn = () => Object.fromEntries(["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].map((k) => [k, { on: false, val: 0 }]));
const base = {
  sqft: 1300, holdMonths: 5, arv: 300000, purchase: 140000, repairs: [], useRepairBuilder: false, manualRepair: 80000, pm: { type: "flat", val: 1000 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), stage: "rehab",
};
const gc = { id: "gc", role: "contractor", company: "Rivera Builders", name: "Sam Rivera", email: "sam@example.com", phone: "" };
const el = { id: "el", role: "sub", company: "Bright Electric", name: "", email: "e@example.com", phone: "" };
const w = (id, key, kind, amount, status, extra) => ({ id, key, kind, party: key.split("|")[1], payment: key.split("|")[2], about: key.split("|")[2], amount, through: "", status, via: "esign", token: "tok" + id + "00000000", sentAt: new Date(Date.now() - 86400000).toISOString(), ...extra });
const file = (n) => ({ driveFileId: "pdf" + n, name: `signed ${n}.pdf`, mimeType: "application/pdf" });
const deal = {
  ...base,
  address: "12 Test Ave, Indianapolis, IN 46205",
  actuals: [
    { id: 1, cat: "Rehab / Construction", label: "Rivera Builders: House payment 1", amount: 11000, date: day(-14), lwPay: "p1", files: [] },
    { id: 2, cat: "Rehab / Construction", label: "Rivera Builders: House payment 2", amount: 11000, date: day(-7), lwPay: "p2", files: [] },
  ],
  mgmt: {
    closing: { date: day(-30), price: 140000 },
    contacts: [{ id: "c1", dirId: "d1", role: "Contractor", name: "Sam Rivera", company: "Rivera Builders", phone: "", email: "sam@example.com" }],
    rehab: {
      startDate: day(-20),
      sched: { set: 1 },
      packages: [{ id: "h", name: "House", kind: "work", status: "open", who: { company: "Rivera Builders", name: "Sam Rivera", email: "sam@example.com" }, amount: 44000 }, { id: "g", name: "Garage", kind: "work", status: "open", who: { company: "Rivera Builders" }, amount: 5000 }],
      milestones: [{ id: "demo", label: "Demolition", status: "done", doneAt: new Date(Date.now() - 6 * 86400000).toISOString(), pk: "h", budget: 22000, src: "sow" }, { id: "kit", label: "Kitchen", status: "todo", pk: "h", budget: 22000, src: "sow" }, { id: "gar", label: "Garage", status: "todo", pk: "g", budget: 5000, src: "sow" }],
    },
    pm: { terms: "agreed", installments: [{ id: "i1", pct: 100, when: "sold" }] },
    liens: {
      owner: "Kappa Flips LLC", threshold: 1000, signer: { name: "Arie Bitton", email: "arie@kappainv.com" },
      parties: [gc, el],
      payments: [
        { id: "p1", pk: "h", party: "gc", amount: 11000, paidOn: day(-14), override: "1 waiver", subs: [{ id: "s1", party: "el", amount: 5000 }] },
        { id: "p2", pk: "h", party: "gc", amount: 11000, paidOn: day(-7), subs: [] },
        { id: "p3", pk: "h", party: "gc", amount: 11000, planned: day(2), subs: [] },
        { id: "p4", pk: "h", party: "gc", amount: 11000, planned: day(30), final: true, subs: [{ id: "s2", party: "el", amount: 3000 }] },
      ],
      // payment 1's unconditional waiver from the contractor was never asked for; the electrician's is signed
      waivers: [w("a", "cp|gc|p1", "cp", 11000, "complete", { file: file(1), signedAt: "2026-12-01T10:00:00Z" }), w("b", "up|el|p1", "up", 5000, "complete", { file: file(2), signedAt: "2026-12-02T10:00:00Z" }), w("c", "cp|gc|p2", "cp", 11000, "complete", { file: file(3), signedAt: "2026-12-03T10:00:00Z" }), w("d", "up|gc|p2", "up", 11000, "complete", { file: file(4), signedAt: "2026-12-04T10:00:00Z" })],
    },
    videoChecks: [{ id: "v1", status: "done", videoDate: day(-1), at: new Date().toISOString(), planned: [], result: { summary: "Work goes on", stages: [{ stage_id: "demo", seen: "in_progress" }] } }],
  },
};
const other = {
  ...base,
  address: "99 Other St, Cleveland, OH 44109",
  actuals: [],
  mgmt: {
    closing: { date: day(-40), price: 90000 }, rehab: { startDate: day(-30) }, contacts: [], log: [],
    liens: { owner: "Kappa Flips LLC", threshold: 1000, signer: null, parties: [{ id: "k", role: "contractor", company: "Kane Roofing", email: "k@example.com" }], payments: [{ id: "q1", amount: 4000, planned: day(3), subs: [] }], waivers: [w("z", "cp|k|q1", "cp", 4000, "sent")] },
  },
};
const N8N = "https://ariebitton.app.n8n.cloud/webhook/kappa-lien-waivers";
const KEY = "k3y";
const lienCfg = { url: N8N, key: KEY, owner: "Kappa Flips LLC", threshold: 1000, signer: { name: "Arie Bitton", email: "arie@kappainv.com" } };

(async () => {
  const drive = makeDrive();
  const fid = drive.add("12 Test Ave, Indianapolis, IN 46205.json", deal);
  const oid = drive.add("99 Other St, Cleveland, OH 44109.json", other);
  const cid = drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [{ id: "d1", role: "Contractor", roles: ["Contractor"], name: "Sam Rivera", company: "Rivera Builders", email: "sam@example.com", phone: "", docs: [{ id: "x", kind: "Insurance certificate", expires: day(-5), file: null }] }], log: [] });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f", lienCfg } });
  const { doc: d, win, click, btn, setVal, settle, sleep, nav } = t;
  win.jspdf = { jsPDF: FakePdf };
  win.__DB_SIGN_MS = 1200;
  const store = { tokz00000000: { status: "signed", signedAt: new Date().toISOString(), name: "Kim Kane", title: "Owner", email: "k@example.com", ip: "203.0.113.9", ua: "Safari", signature: "" } };
  const calls = [];
  let down = "";
  const orig = win.fetch;
  win.fetch = async (url, opts) => {
    const u = String(url);
    const ok = (j) => ({ ok: true, status: 200, json: async () => j });
    if (u.startsWith(N8N + "-doc?t=")) {
      const x = store[decodeURIComponent(u.split("t=")[1])];
      calls.push({ action: "doc" });
      if (down === "doc") return { ok: false, status: 503, json: async () => ({}) };
      return x && x.doc ? ok({ ok: true, status: x.status, doc: x.doc }) : { ok: false, status: 404, json: async () => ({ ok: false }) };
    }
    if (u !== N8N) return orig(url, opts);
    const b = JSON.parse(opts.body);
    calls.push(b);
    if (down === b.action) throw new Error("no connection");
    if (b.action === "request") return (store[b.token] = { ...b, status: "sent" }), ok({ ok: true });
    if (b.action === "void") return store[b.token] && store[b.token].status === "sent" && (store[b.token].status = "void"), ok({ ok: true });
    if (b.action === "remind") return ok({ ok: true });
    if (b.action === "status") return ok({ ok: true, items: b.tokens.filter((x) => store[x]).map((x) => ({ token: x, ...store[x] })) });
    return ok({ ok: false, error: "unknown action" });
  };
  const saved = (id) => JSON.parse(drive.files[id || fid].content);
  const flush = async (ms) => (await sleep(ms || 1700), await settle(6));
  const type = async (e, v) => {
    await setVal(e, v);
    e.dispatchEvent(new win.FocusEvent("focusout", { bubbles: true }));
    await settle(3);
  };
  const LW = () => d.querySelector(".lw");
  const row = (key) => LW().querySelector(`.lw-w[data-key="${key}"]`);
  const acts = (key) => [...row(key).querySelectorAll(".lw-w-acts button, .lw-w-acts a")].map((x) => x.textContent);
  const note = () => (LW().querySelector(".lw-msg") || { textContent: "" }).textContent;
  const pay = (id) => LW().querySelector(`.lw-pay[data-pay="${id}"]`);
  const cards = () => [...LW().querySelectorAll(".lw-now")];
  const boxes = (re) => [...d.querySelectorAll(".lw-check")].find((l) => re.test(l.textContent));

  console.log("2. Signatures of every project are filed when the app opens");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(200);
  await settle(14);
  await flush(2200);
  const o = saved(oid);
  const zw = o.mgmt.liens.waivers.find((x) => x.id === "z");
  assert(zw.status === "complete" && zw.signer.name === "Kim Kane" && zw.file && drive.files[zw.file.driveFileId] && /lien waiver — Kane Roofing — Conditional \$4,000/.test(drive.files[zw.file.driveFileId].name), "a waiver signed on a project nobody opened: its PDF is in Drive, and its file says signed");
  assert(o.mgmt.log.some((l) => /Lien waiver signed by Kim Kane for Kane Roofing/.test(l.text)) && calls.filter((c) => c.action === "status").length === 1, "with a line in its activity log, from one call to the service");

  console.log("3. Before a payment: insurance, and what the videos show");
  await t.dash(/^Tasks/);
  await settle(6);
  const insT = [...d.querySelectorAll(".tk-row")].filter((r) => /Rivera Builders: insurance/.test(r.textContent));
  assert(insT.length === 1 && /Rivera Builders: insurance expired\. Get the new certificate before payment 3/.test(insT[0].textContent) && /5 days late/.test(insT[0].textContent) && !insT[0].querySelector("input[type=checkbox]") && insT[0].querySelector(".tk-ins-link"), "the expired insurance is a task on the board, once, with a link to the contact");
  assert([...d.querySelectorAll(".tk-row")].some((r) => /Kane Roofing: no insurance certificate on file\. Get it before payment 1/.test(r.textContent)), "and a contractor with no certificate at all");
  const owed = [...d.querySelectorAll(".tk-row")].find((r) => /unconditional lien waiver/i.test(r.textContent));
  assert(owed && /Unconditional lien waiver on payment 1 \(House\): not signed yet|Unconditional lien waiver on payment 1: not signed yet/.test(owed.textContent), "so is payment 1's waiver, skipped two payments ago");
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("12 Test Ave")));
  await sleep(40);
  await settle(8);
  assert([...d.querySelectorAll(".nx-row")].some((r) => /insurance expired/.test(r.textContent)) && /Marked done, but the last video shows work still going on: Demolition/.test(d.querySelector(".ov-side").textContent), "on the project's Overview: Next up has the insurance, Status and risks has the video");
  await click(nav(/^Lien waivers/));
  const c3 = cards()[0];
  assert(/Before payment 3/.test(c3.textContent) && /Rivera Builders: insurance expired/.test(c3.querySelector('[data-warn="ins"]').textContent) && /shows work still going on: Demolition/.test(c3.querySelector('[data-warn="vid"]').textContent), "the payment's card says both");
  const c1 = cards()[1];
  assert(c1 && /Still unsigned on payment 1/.test(c1.textContent) && c1.querySelectorAll(".lw-now-w").length === 1 && btn("Send", c1), "payment 1's missing unconditional waiver has its own card, with Send, though payment 2 was paid since");
  assert(/House is still marked Proposed, but 2 payments were made on it/.test(LW().textContent), "the package paid twice is still marked Proposed: it says so");

  console.log("4. A corrected email, and the document that was sent");
  const k3 = "cp|gc|p3";
  await click(btn(/^Send$/, row(k3)));
  await settle(6);
  const first = calls.filter((c) => c.action === "request").pop();
  const wOf = (key) => saved().mgmt.liens.waivers.filter((x) => x.key === key);
  assert(first.to === "sam@example.com" && /^Conditional lien waiver to sign: 12 Test Ave, \$11,000 \(payment 3\)$/.test(first.subject) && acts(k3).includes("Remind") && acts(k3).includes("Cancel request") && !acts(k3).includes("Cancel"), "sent; its row offers Remind and Cancel request");
  await click(btn("View", row(k3)));
  await settle(6);
  assert(calls.some((c) => c.action === "doc") && /Conditional Waiver and Release on Progress Payment/.test(t.modal().textContent) && /House/.test(t.modal().querySelector(".lw-doc").textContent) && !t.modal().querySelector(".lw-seg"), "View shows the text it was sent with, the Contract line too; nothing changed since, so there's nothing to compare");
  await click(btn("Close", t.modal()));
  await click(btn("Edit setup", LW()));
  const mail = LW().querySelector('.lw-pr[data-party="gc"] [aria-label="Email"]');
  await type(mail, "samuel@example.com");
  assert(/to the old address, sam@example\.com/.test(row(k3).textContent) && acts(k3).includes("Send again") && !acts(k3).includes("Remind") && !acts(k3).includes("Copy link"), "his email corrected here: the row says it went to the old one, and offers Send again, not Remind");
  assert(/waivers go to samuel@example\.com\. Contacts has sam@example\.com/.test(LW().querySelector(".lw-mailhint").textContent), "and that Contacts has another one, with a button to use it");
  let n0 = calls.length;
  await click(btn("Send again", row(k3)));
  await settle(8);
  let c = calls.slice(n0);
  assert(c[0].action === "void" && c[0].token === first.token && c.find((x) => x.action === "request").to === "samuel@example.com", "Send again: the old link is cancelled first, then a new request goes to the new address");
  await flush();
  assert(wOf(k3).map((x) => x.status).join() === "void,sent" && wOf(k3)[1].to === "samuel@example.com" && acts(k3).includes("Remind"), "the waiver keeps the address it went to");
  n0 = calls.length;
  await click(btn("Remind", row(k3)));
  await settle(4);
  assert(calls.slice(n0).some((x) => x.action === "remind") && /Reminder sent to Rivera Builders, samuel@example\.com/.test(note()), "Remind says which address it went to");
  // the owner changes after it was sent
  await type(LW().querySelector('[aria-label="Owner of record"]'), "Kappa Homes LLC");
  await click(btn("View", row(k3)));
  await settle(6);
  assert(/Kappa Flips LLC/.test(t.modal().querySelector(".lw-doc").textContent) && !/Kappa Homes LLC/.test(t.modal().querySelector(".lw-doc").textContent) && /As sent/.test(t.modal().querySelector(".lw-seg").textContent), "the owner changed since: View still shows what was sent, with today's details one click away");
  await click(btn("With today's details", t.modal()));
  assert(/Kappa Homes LLC/.test(t.modal().querySelector(".lw-doc").textContent) && /It isn't what was sent/.test(t.modal().textContent), "with today's details: said to be so");
  await click(btn("Close", t.modal()));
  down = "doc";
  await click(btn("View", row(k3)));
  await settle(6);
  assert(/Couldn't load the document that was sent/.test(t.modal().textContent) && btn("Try again", t.modal()), "the service doesn't answer: it says so, instead of showing another text");
  down = "";
  await click(btn("Try again", t.modal()));
  await settle(6);
  assert(/Kappa Flips LLC/.test(t.modal().querySelector(".lw-doc").textContent), "Try again loads it");
  await click(btn("Close", t.modal()));

  console.log("5. Cancelling, and voiding what's signed");
  down = "void";
  await click(btn("Cancel request", row(k3)));
  await settle(6);
  assert(/Couldn't cancel the request to Rivera Builders \(no connection\)\. The link in the email still works/.test(note()) && /^Sent /.test(row(k3).querySelector(".lw-st").textContent), "the service can't be reached: it stays sent, and the app says the link still works");
  down = "";
  // signed a moment before it's cancelled
  const tk = wOf(k3)[1].token;
  Object.assign(store[tk], { status: "signed", signedAt: new Date().toISOString(), name: "Sam Rivera", title: "Owner", email: "samuel@example.com", signature: "" });
  await click(btn("Cancel request", row(k3)));
  await sleep(60);
  await settle(8);
  assert(/Too late to cancel: Rivera Builders had already signed it/.test(note()) && /^Signed /.test(row(k3).querySelector(".lw-st").textContent), "signed in the meantime: it's filed, not cancelled");
  assert(acts(k3).includes("Open") && acts(k3).includes("Void this waiver") && !acts(k3).some((x) => /^Cancel/.test(x)), "a signed one: Open, and Void this waiver");
  await click(btn("View", row(k3)));
  await settle(6);
  assert(t.modal().querySelector(".lw-pdf .ddv") && !t.modal().querySelector(".lw-doc") && !btn2("PDF to sign on paper", t.modal()), "View on a signed one opens the signed PDF itself");
  await click(btn("Close", t.modal()));
  await click(btn("Void this waiver", row(k3)));
  assert(t.modal() && /Void the signed waiver/.test(t.modal().textContent) && /signed .* by Sam Rivera/.test(t.modal().textContent) && /^Signed /.test(row(k3).querySelector(".lw-st").textContent), "voiding asks first");
  await click(btn(/^Cancel$/, t.modal()));
  assert(/^Signed /.test(row(k3).querySelector(".lw-st").textContent), "Cancel: still signed");
  await click(btn("Void this waiver", row(k3)));
  await click(btn("Void this waiver", t.modal()));
  assert(/Not requested/.test(row(k3).querySelector(".lw-st").textContent), "voided: it's asked for again");
  function btn2(re, root) {
    return [...root.querySelectorAll("button")].find((x) => x.textContent.includes(re)) || null;
  }

  console.log("6. Deleting a payment that has a link out");
  await click(btn(/^Send$/, row(k3)));
  await settle(6);
  const live3 = calls.filter((x) => x.action === "request").pop().token;
  down = "void";
  await click(pay("p3").querySelector(".lw-del"));
  assert(t.modal() && /Delete payment 3/.test(t.modal().textContent) && /A waiver request for it is waiting for a signature: Rivera Builders\. Its link stops working/.test(t.modal().textContent), "deleting it asks first, and says the link stops working");
  await click(btn("Delete the payment", t.modal()));
  await settle(6);
  assert(pay("p3") && /Payment 3 wasn't deleted: its waiver request couldn't be cancelled/.test(note()) && store[live3].status === "sent", "the service can't be reached: nothing is deleted, and it says why");
  down = "";
  await click(pay("p3").querySelector(".lw-del"));
  await click(btn("Delete the payment", t.modal()));
  await settle(8);
  assert(!pay("p3") && store[live3].status === "void", "deleted, and its link no longer works");
  await flush();
  assert(saved().mgmt.liens.payments.map((p) => p.id).join() === "p1,p2,p4" && saved().mgmt.log.some((l) => /Contractor payment 3 deleted; its waiver request was withdrawn/.test(l.text)), "saved, with a line in the activity log");

  console.log("7. The final payment");
  const cf = row("cf|el|p4");
  assert(cf && /\$3,000/.test(cf.querySelector(".lw-w-amt").textContent) && /\$5,000 paid before it/.test(cf.textContent), "the electrician's final conditional waiver: on the $3,000 it still gets");
  await click(btn("Mark paid…", pay("p4")));
  const wd = t.modal();
  assert(/insurance expired/.test(wd.querySelector('[data-warn="ins"]').textContent) && /still going on: Demolition/.test(wd.querySelector('[data-warn="vid"]').textContent), "Mark paid shows the insurance and the videos' warning again");
  const fb = boxes(/Email the final unconditional waivers now: Rivera Builders \(\$33,000\), Bright Electric \(\$8,000\)/);
  assert(fb && fb.querySelector("input").checked, "it offers the final unconditional waivers, from the contractor and the electrician, ticked");
  const sb = boxes(/Mark “House” as signed with the contractor/);
  assert(sb && sb.querySelector("input").checked, "and to mark the House package signed, ticked");
  await click(boxes(/Pay without them/).querySelector("input"));
  n0 = calls.length;
  await click(btn(/^Mark paid$/, t.modal()));
  await sleep(120);
  await flush(2000);
  c = calls.slice(n0).filter((x) => x.action === "request");
  assert(c.length === 2 && c.every((x) => x.kind === "uf") && c.map((x) => x.to).join() === "samuel@example.com,e@example.com" && c.map((x) => x.amount).join() === "33000,8000", "paid: both final waivers go out, for everything each was paid");
  let s = saved();
  assert(s.mgmt.rehab.packages[0].status === "signed" && s.mgmt.rehab.packages[1].status === "open", "House is signed now; the garage isn't");
  assert(/After the final payment/.test(cards()[0].textContent) || cards().some((x) => /After the final payment/.test(x.textContent)), "a card follows them until they're signed");
  // the contractor's final one signed: payment 1's, never signed, isn't asked for any more
  const uf = s.mgmt.liens.waivers.find((x) => x.key === "uf|gc|final:h");
  Object.assign(store[uf.token], { status: "signed", signedAt: new Date().toISOString(), name: "Sam Rivera", title: "Owner", signature: "" });
  await click(btn("Check for signatures", LW()));
  await sleep(60);
  await settle(8);
  assert(!cards().some((x) => /Still unsigned on payment/.test(x.textContent)) && /Covered by its final waiver/.test(row("up|gc|p1").textContent), "his final waiver signed: payment 1's is covered by it");

  console.log("8. The package's budget counts its payments");
  await click(nav(/^Expenses/));
  await settle(6);
  const hd = d.querySelector('tr.ba-pk[data-pk="h"]');
  if (hd) {
    assert(/\$33,000/.test(hd.textContent) && /Signed/.test(hd.textContent), "House: $33,000 paid, the payments no stage was chosen for included");
    const own = d.querySelector("tr.ba-own");
    assert(own && /Contractor payments not tied to a stage/.test(own.textContent) && /3 payments, counted in House/.test(own.textContent) && !/rehab expenses?, assign each/.test(d.querySelector("tr.ba-un").textContent), "on a line of their own, not under Not assigned");
    await click(own);
    await setVal(d.querySelector("tr.ba-own + tr.ba-entries select"), "ms:kit");
    assert(/2 payments, counted in House/.test(d.querySelector("tr.ba-own").textContent) && /\$33,000/.test(d.querySelector('tr.ba-pk[data-pk="h"]').textContent), "one tied to a stage moves to it; the package's total stays");
  } else console.log("  – the budget by line isn't on this screen");

  console.log("9. A contractor's new email in Contacts");
  // back to following Contacts, then the card changes (a teammate, on another computer)
  await click(nav(/^Lien waivers/));
  if (!LW().querySelector(".lw-mailhint")) await click(btn("Edit setup", LW()));
  await click(btn("Use the one in Contacts", LW()));
  await flush();
  assert(saved().mgmt.liens.parties[0].email === "sam@example.com" && saved().mgmt.liens.parties[0].dirId === "d1" && !LW().querySelector(".lw-mailhint"), "Use the one in Contacts: taken, and linked");
  const dir = JSON.parse(drive.files[cid].content);
  dir.contacts[0].email = "rivera@example.com";
  drive.files[cid].content = JSON.stringify(dir);
  drive.touch(cid, "Partner");
  await t.dash(/^Active projects/);
  await sleep(60);
  await settle(10);
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("12 Test Ave")));
  await sleep(40);
  await flush(2000);
  s = saved();
  assert(s.mgmt.contacts[0].email === "rivera@example.com" && s.mgmt.liens.parties[0].email === "rivera@example.com", "his card gets a new email: the deal's contact and the waivers both follow");
  assert(s.mgmt.log.some((l) => /From the team's contacts: .*lien waivers for Rivera Builders go to rivera@example\.com \(was sam@example\.com\)/.test(l.text)), "and the activity log says so");
  assert(!t.errors.length, "no errors " + t.errors.join(" | "));
  console.log("\nALL LIEN FLOW TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
