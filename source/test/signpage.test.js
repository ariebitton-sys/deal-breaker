// v72: the public signing page (sign.html): loads the waiver from the signing service, checks its fingerprint,
// takes the name, title, signature and consent, and posts the signature back. Refuses links it doesn't trust.
const fs = require("fs");
const { JSDOM } = require("jsdom");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const html = fs.readFileSync(__dirname + "/../sign.html", "utf8");
const API = "https://ariebitton.app.n8n.cloud/webhook/kappa-lien-waivers";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the same fingerprint the app makes
const vm = require("vm"),
  babel = require("@babel/core");
const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const Cx = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(Cx);
vm.runInContext(code + ";this.__g={lwDoc};", Cx);
const L = { owner: "Kappa Flips LLC", parties: [{ id: "gc", role: "contractor", company: "Marco Construction LLC" }], payments: [], waivers: [] };
const DOC = Cx.__g.lwDoc(L, { kind: "cp", party: "gc", amount: 18000, through: "2026-11-09" }, { address: "4623 Carrollton Ave, Indianapolis, IN 46205", state: "IN" });

function open(hash, server) {
  const posts = [];
  const dom = new JSDOM(html, {
    url: "https://ariebitton-sys.github.io/deal-breaker/sign.html" + hash,
    runScripts: "dangerously",
    beforeParse(win) {
      win.TextEncoder = TextEncoder;
      win.fetch = async (url, opts) => {
        if (opts && opts.method === "POST") {
          posts.push({ url, body: JSON.parse(opts.body) });
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        }
        const r = server(url);
        return { ok: r.status === 200, status: r.status, json: async () => r.body };
      };
    },
  });
  return { win: dom.window, doc: dom.window.document, posts };
}
const $ = (w, id) => w.doc.getElementById(id);

(async () => {
  console.log("1. A good link");
  let seen = null;
  let w = open(`#t=tok123&a=${encodeURIComponent(API)}`, (url) => ((seen = url), { status: 200, body: { ok: true, status: "sent", doc: DOC, toName: "Marco Lopez", claimant: "Marco Construction LLC", from: "Arie Bitton" } }));
  await sleep(50);
  assert(seen === API + "-doc?t=tok123", "asks the service for the document by its token");
  assert($(w, "title").textContent === "Conditional Waiver and Release on Progress Payment" && /Arie Bitton at Kappa Real Estate Investments asks Marco Construction LLC to sign/.test($(w, "intro").textContent), "shows the waiver and who asks");
  assert(w.doc.querySelector(".brand img") && w.doc.querySelector(".brand img").getAttribute("src") === "kappa-logo.png" && require("fs").existsSync(require("path").join(__dirname, "..", "..", "kappa-logo.png")), "Kappa's logo on top of the page");
  assert([...w.doc.querySelectorAll("dt")].map((x) => x.textContent).includes("Covers work through") && w.doc.querySelectorAll("p.para").length === 3, "the fields and the paragraphs");
  assert($(w, "name").value === "Marco Lopez" && $(w, "sign").disabled, "the name filled in; Sign off until they agree");
  $(w, "jobtitle").value = "Owner";
  $(w, "agree").checked = true;
  $(w, "agree").dispatchEvent(new w.win.Event("change"));
  assert(!$(w, "sign").disabled, "agreed: Sign on");
  $(w, "sign").dispatchEvent(new w.win.MouseEvent("click", { bubbles: true }));
  await sleep(50);
  const p = w.posts[0];
  assert(p && p.url === API + "-sign" && p.body.t === "tok123" && p.body.hash === DOC.hash && p.body.name === "Marco Lopez" && p.body.title === "Owner" && p.body.consent === true, "posts the signature: token, fingerprint, name, title, consent");
  assert(/Signed\. Thank you, Marco Lopez/.test($(w, "state").textContent) && $(w, "signCard").classList.contains("hidden"), "thanks them");
  // v153: the copy they print has the signature: it's under the document, inside what's printed
  const sb = $(w, "docCard").querySelector("#signed");
  const sd = Object.fromEntries([...sb.querySelectorAll("dt")].map((x) => [x.textContent, x.nextSibling.textContent]));
  assert(!sb.classList.contains("hidden") && !sb.closest(".no-print") && /\/s\/ Marco Lopez/.test(sb.textContent) && sd.Company === "Marco Construction LLC" && sd.Name === "Marco Lopez" && sd.Title === "Owner" && /^\d\d?\/\d\d?\/\d{4}$/.test(sd.Date), "the signature, name, title and date are under the document, and print with it");
  assert([...w.doc.querySelectorAll("#state button")].some((b) => b.textContent === "Print or save a copy"), "with a button to print or save it");

  console.log("2. Links it won't use");
  w = open(`#t=tok123&a=${encodeURIComponent("https://evil.example.com/webhook/x")}`, () => ({ status: 200, body: {} }));
  await sleep(30);
  assert(/isn't complete/.test($(w, "state").textContent) && $(w, "docCard").classList.contains("hidden"), "a service that isn't n8n: refused");
  for (const bad of ["https://someone-else.app.n8n.cloud/webhook/kappa-lien-waivers", "https://ariebitton.app.n8n.cloud.example.com/webhook/x", "https://x.ariebitton.app.n8n.cloud/webhook/x", "http://ariebitton.app.n8n.cloud/webhook/x"]) {
    let asked = 0;
    w = open(`#t=tok123&a=${encodeURIComponent(bad)}`, () => (asked++, { status: 200, body: { ok: true, status: "sent", doc: DOC } }));
    await sleep(30);
    assert(!asked && /isn't complete/.test($(w, "state").textContent) && $(w, "docCard").classList.contains("hidden"), `another n8n account, or a look-alike address: refused (${bad.slice(0, 44)}…)`);
  }
  w = open(`#t=tok123&a=${encodeURIComponent(API)}`, () => ({ status: 200, body: { ok: true, status: "sent", doc: { ...DOC, paras: [...DOC.paras.slice(0, 2), "Changed text."] } } }));
  await sleep(50);
  assert(/can't be verified/.test($(w, "state").textContent) && $(w, "signCard").classList.contains("hidden"), "a document whose text doesn't match its fingerprint: refused");
  w = open(`#t=tok123&a=${encodeURIComponent(API)}`, () => ({ status: 200, body: { ok: true, status: "void", doc: DOC } }));
  await sleep(50);
  assert(/was cancelled/.test($(w, "state").textContent), "a cancelled request");
  w = open(`#t=tok123&a=${encodeURIComponent(API)}`, () => ({ status: 200, body: { ok: true, status: "signed", signedAt: "2026-11-20T15:04:00Z", doc: DOC, claimant: "Marco Construction LLC", name: "Marco Lopez", title: "Owner", signature: "data:image/png;base64,iVBORw0KGgo=" } }));
  await sleep(50);
  assert(/was signed/.test($(w, "state").textContent) && $(w, "signCard").classList.contains("hidden") && !$(w, "docCard").classList.contains("hidden"), "already signed: shows the document, no signing");
  const im = $(w, "signed").querySelector("img");
  assert(im && im.src === "data:image/png;base64,iVBORw0KGgo=" && /Marco Lopez/.test($(w, "signed").textContent) && /11\/20\/2026/.test($(w, "signed").textContent) && [...w.doc.querySelectorAll("#state button")].some((b) => /Print/.test(b.textContent)), "opened again after signing: with its signature, and a button to print it");
  w = open(`#t=tok123&a=${encodeURIComponent(API)}`, () => ({ status: 200, body: { ok: true, status: "signed", signedAt: "2026-11-20T15:04:00Z", doc: DOC, claimant: "Marco Construction LLC", name: "M", signature: "https://evil.example.com/x.png" } }));
  await sleep(50);
  assert(!$(w, "signed").querySelector("img"), "a signature that isn't a drawing from the page: not loaded");
  w = open(`#t=nope&a=${encodeURIComponent(API)}`, () => ({ status: 404, body: {} }));
  await sleep(50);
  assert(/isn't valid anymore/.test($(w, "state").textContent), "an unknown token");
  console.log("\nALL SIGN PAGE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
