// v116: Flip analysis › Investor brief. A one-page brief in Hebrew for investors: the house, the Flip analysis's
// simple numbers, why the location (Claude writes it from the web research; editable), the area's market and a map.
// A public page (brief.html) whose content travels in the link after the #; copy, WhatsApp, open / save PDF.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { JSDOM } = require("jsdom");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

// the public page, opened with a link
async function openPage(hash, server) {
  const html = fs.readFileSync(path.join(__dirname, "../../brief.html"), "utf8");
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://ariebitton-sys.github.io/deal-breaker/brief.html" + hash,
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(win) {
      // what a phone's browser has and jsdom doesn't
      win.DecompressionStream = DecompressionStream;
      win.Response = Response;
      win.Blob = Blob;
      win.TextDecoder = TextDecoder;
      win.fetch = async (u) => {
        if (!server) throw new Error("offline");
        return server(String(u));
      };
      win.addEventListener("error", (e) => errors.push(e.message));
    },
  });
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 10));
  return { doc: dom.window.document, win: dom.window, errors };
}

(async () => {
  const drive = makeDrive();
  const CARR = "4623 Carrollton Ave, Indianapolis, IN 46205";
  const research = {
    for: CARR,
    at: "2026-12-13T12:00:00.000Z",
    model: "perplexity/sonar",
    cost: 0.014,
    matched: CARR,
    facts: {
      beds: { v: "3", src: [1] },
      baths: { v: "1.5 (1 full, 1 half)", src: [1] },
      living_sqft: { v: "1,240 sq ft", src: [2] },
      year_built: { v: "1924", src: [2] },
      basement: { v: "Full, unfinished", src: [1] },
      garage: { v: "Detached, 2 cars", src: [2] },
    },
    conflicts: [],
    hood: {
      name: "Meridian-Kessler",
      summary: "About 5 miles north of downtown Indianapolis, close to College Avenue's shops.",
      highlights: ["Walkable to College Ave shops"],
      src: [1],
      market: { area: "ZIP 46205", price: "$265,000", dom: "21", yoy: "+4.1%", asOf: "Oct 2026", src: [2] },
    },
    sources: [{ id: 1, url: "https://www.zillow.com/x", title: "Zillow" }],
  };
  const fC = drive.add(CARR + ".json", {
    address: CARR,
    sqft: 0,
    yearBuilt: 0,
    holdMonths: 5,
    arv: 230000,
    purchase: 100000,
    repairs: [],
    useRepairBuilder: false,
    manualRepair: 40000,
    stage: "analyzing",
    mgmt: { research },
  });
  // a brief written before v118, with "לפי המודעה" in it
  const TIOGA = "635 Tioga Trl, Willoughby, OH 44094";
  drive.add(TIOGA + ".json", { address: TIOGA, sqft: 1000, yearBuilt: 1946, holdMonths: 4, arv: 210000, purchase: 120000, repairs: [], useRepairBuilder: false, manualRepair: 30000, stage: "analyzing", mgmt: { brief: { title: "בית לשיפוץ ב-Willoughby", intro: "לפי המודעה, בסביבה יש קרבה ל-Willoughby Park and Pool. הבית נבנה ב-1946.", points: ["המודעה מציינת שיש מרתף מלא", "10 דקות לכביש I-90 (לפי Zillow)"] } } });
  // the short-link service on n8n
  const saves = [];
  const rows = {};
  const briefs = async (body) => {
    saves.push(body);
    const id = body.id || "Ab3xK9mQ2p".slice(0, 9) + saves.length;
    rows[id] = body.data;
    return { ok: true, id };
  };
  const claude = [];
  const INTRO = "הבית נמצא כ-5 מייל צפונית למרכז אינדיאנפוליס.";
  const HE = { title: "בית לשיפוץ ב-Meridian-Kessler, אינדיאנפוליס", intro: INTRO + " Homes.com ממקם את הכתובת ב-Meridian Kessler, ואילו מדריכי העיר מתארים את האזור כ-SoBro. באזור מוזכרים Butler University ומעסיקים גדולים, ללא נתוני מרחק מדויקים מהבית.", points: ["קרוב לרחוב College Ave", "לפי נתוני Redfin, בתים נמכרים תוך 21 יום (אוק׳ 2026)"], basement: "מרתף מלא, לא גמור", parking: "גראז' נפרד ל-2 רכבים" };
  const t = await boot({
    drive,
    briefs,
    settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" },
    anthropic: async (body) => {
      claude.push(body);
      return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(HE) }], stop_reason: "end_turn" }) };
    },
  });
  const { doc, click, btn, settle, sleep, nav, setVal, win } = t;
  let copied = "";
  Object.defineProperty(win.navigator, "clipboard", { value: { writeText: async (x) => (copied = x) }, configurable: true });
  const wait = async (n = 10) => {
    await sleep(30);
    await settle(n);
  };
  await click(btn("Connect Google"));
  await wait(12);
  await t.dash(/^Overview\d/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Carrollton")));
  await wait();
  await click(nav(/^Flip analysis$/));
  const linkOf = () => {
    const f = doc.querySelector(".ib-frame");
    return f && f.getAttribute("src");
  };
  const payloadOf = (link) => JSON.parse(fromB64u(link.split("#j=")[1]).toString("utf8"));

  console.log("1. The button in Flip analysis opens the brief, Claude writes the text right away; the numbers come from the analysis");
  assert(doc.querySelector(".dh-actions .ib-band") && /Investor brief/.test(doc.querySelector(".dh-actions .ib-band").textContent), "an Investor brief button in the deal's header band");
  await click(btn(/Investor brief/, doc.querySelector(".uw-basics-head")));
  await sleep(300);
  await wait(14);
  const md = t.modal();
  assert(md && /Investor brief/.test(md.textContent), "the Investor brief opens");
  assert(claude.length === 1 && md.querySelector('input[dir="rtl"]').value === HE.title && /Saving the short link/.test(md.querySelector(".ib-bar").textContent), "opened with no text: Claude writes it with no extra click; the short link is being saved");
  assert(["Open · save PDF", "WhatsApp", "Copy link"].every((l) => [...md.querySelectorAll(".ib-bar .ib-btn")].some((b) => b.textContent.includes(l))), "open / PDF, WhatsApp and copy link in the bar on top");
  const numRow = (re) => [...md.querySelectorAll(".ib-num")].find((r) => re.test(r.textContent));
  assert(/\$230,000/.test(numRow(/Expected sale price/).textContent) && /\$40,000/.test(numRow(/^Rehab/).textContent) && /5 months/.test(numRow(/How long/).textContent), "sale price (ARV), rehab and the months");
  const link0 = linkOf();
  assert(/^https:\/\/cheerful-fairy-529475\.netlify\.app\/brief\.html#j=/.test(link0), "a link to brief.html next to the app, the content after the #");
  const p0 = payloadOf(link0);
  assert(p0.n.v === 230000 && p0.n.r === 40000 && p0.n.m === 5 && p0.n.b >= 100000 && p0.n.h > 0 && p0.n.s === null, "the link carries purchase with closing costs, rehab, holding and financing, sale price and months; no selling costs unless they are ticked (v129)");
  assert(p0.f.bd === 3 && p0.f.ba === 1.5 && p0.f.sf === 1240 && p0.f.yr === 1924 && p0.f.bs === "מרתף מלא, לא גמור", "the house from the web research (basement in Hebrew)");
  assert(p0.o === "Kappa Real Estate Investments · ofer@kappainv.com", "the contact is Ofer");
  assert(p0.k && p0.k.pr === "$265,000" && p0.k.dom === "21" && p0.k.as === "2026-10" && p0.k.ar === "ZIP 46205" && Array.isArray(p0.g) && p0.g.length === 2, "the area's market and the map's point");
  await sleep(1700);
  await wait(12);
  assert(saves.length === 1 && saves[0].id === "" && saves[0].deal === CARR && saves[0].data.v === 1 && /^tok\d+$/.test(saves[0].googleToken), "the brief is saved on n8n with the Google sign-in, for a short link");
  const waOf = () => [...t.modal().querySelectorAll("a.ib-btn")].find((a) => /WhatsApp/.test(a.textContent));
  const short1 = "https://cheerful-fairy-529475.netlify.app/brief.html?b=Ab3xK9mQ21";
  assert(waOf().href.endsWith(encodeURIComponent(short1)) && /short link/.test(md.querySelector(".ib-bar").textContent), "WhatsApp and Open use the short link");
  const total0 = p0.n.b + p0.n.r + p0.n.h;
  const waMsg = decodeURIComponent(waOf().href.split("text=")[1]).split("\n");
  assert(waMsg.length === 4 && waMsg[0] === "*" + HE.title + "*" && waMsg[1] === CARR && waMsg[2] === `סך העלויות הצפויות $${total0.toLocaleString("en-US")} · מחיר מכירה צפוי $230,000 · כ-5 חודשים` && waMsg[3] === short1, "the WhatsApp message: headline, address, total costs, sale price, months, short link");
  assert(/\$/.test(numRow(/^Total costs/).textContent) && numRow(/^Total costs/).textContent.includes("$" + total0.toLocaleString("en-US")), "Total costs in the numbers");

  console.log("2. Claude writes the Hebrew text from the web research; it can write it again");
  await click(btn(/Write it again with Claude/, md));
  await wait(14);
  assert(claude.length === 2, "Write it again: a second call");
  const req = claude[0];
  const prompt = req.messages[0].content;
  assert(req.model === "claude-sonnet-5-5" && req.output_config && req.output_config.format.type === "json_schema", "one call to Claude with the brief's shape");
  assert(/Meridian-Kessler/.test(prompt) && /College Avenue/.test(prompt) && /\$265,000/.test(prompt) && /in Hebrew/.test(prompt), "it writes from the neighborhood research");
  assert(/do not mention profit or returns/.test(prompt) && /crime, safety or schools/.test(prompt), "no profit or returns, no fair-housing topics");
  assert(/Never say where a fact came from/.test(prompt) && /לפי המודעה/.test(prompt), "the text states facts directly: no “לפי המודעה” and the like");
  assert(t.modal().querySelector('input[dir="rtl"]').value === HE.title && /College Ave/.test(t.modal().querySelectorAll("textarea")[1].value), "the headline and points, editable, right to left");
  assert(t.modal().querySelectorAll("textarea")[0].value === INTRO + " באזור מוזכרים Butler University ומעסיקים גדולים.", "no website, no remarks about the sources or missing data");
  assert(/Never name websites/.test(prompt) && /start every sentence and every point with a Hebrew word/.test(prompt), "Claude is told: no websites, Hebrew word order");
  await setVal(t.modal().querySelectorAll("textarea")[0], INTRO + " ליד פארקים.");
  await sleep(400);
  await wait();
  const p1 = payloadOf(linkOf());
  assert(p1.p[1] === "בתים נמכרים תוך 21 יום (אוק׳ 2026)", "a source lead-in Claude still wrote (“לפי נתוני Redfin, …”) is taken out");
  assert(p1.t === HE.title && /ליד פארקים/.test(p1.i) && p1.p.length === 2 && p1.f.bs === "מרתף מלא, לא גמור" && p1.f.pk === "גראז' נפרד ל-2 רכבים", "edits go into the link; basement and parking in Hebrew");

  console.log("3. Selling costs can be ticked; hide them and the market; copy the link");
  const chk = (re) => [...t.modal().querySelectorAll(".ib-chk")].find((l) => re.test(l.textContent)).querySelector("input");
  assert(!chk(/Selling costs/).checked, "selling costs are off to begin with");
  await click(chk(/Selling costs/));
  await sleep(400);
  await wait();
  assert(payloadOf(linkOf()).n.s > 0, "ticked: they are on the page and in the total");
  await click(chk(/Selling costs/));
  await click(chk(/market numbers/));
  await sleep(400);
  await wait();
  const p2 = payloadOf(linkOf());
  assert(p2.n.s === null && p2.k === null, "selling costs and market numbers left off the page");
  assert(/reads higher than the deal's profit/.test(t.modal().textContent), "a note that without selling costs the numbers read rosier");
  assert(btn(/Copy link/, t.modal()).disabled && /Saving the short link/.test(t.modal().querySelector(".ib-bar").textContent), "a change: the link is saved again before it's shared");
  await sleep(1700);
  await wait(12);
  const last = saves[saves.length - 1];
  assert(last.id === "Ab3xK9mQ21" && last.data.n.s === null && last.data.k === null, "the same short link, with the change");
  await click(btn(/Copy link/, t.modal()));
  await wait();
  assert(copied === "https://cheerful-fairy-529475.netlify.app/brief.html?b=Ab3xK9mQ21" && /Copied/.test(t.modal().textContent), "the short link is copied");
  const wa = [...t.modal().querySelectorAll("a.ib-btn")].find((a) => /WhatsApp/.test(a.textContent));
  assert(/^https:\/\/wa\.me\/\?text=/.test(wa.href) && decodeURIComponent(wa.href.split("text=")[1]).includes(HE.title), "WhatsApp with the headline and the link");
  await click(t.modal().querySelector(".ib-x"));
  await sleep(1700);
  await wait(10);
  const s = JSON.parse(drive.files[fC].content);
  assert(s.mgmt.brief && s.mgmt.brief.title === HE.title && s.mgmt.brief.showSell === false && s.mgmt.log.some((l) => l.text === "Investor brief link copied"), "the brief's text and choices are kept with the deal; the activity log has it");

  console.log("4. Also from the deal's header band, on any tab");
  await click(nav(/^Property data$/));
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait();
  assert(t.modal() && t.modal().querySelector('input[dir="rtl"]').value === HE.title && claude.length === 2, "opens with the kept text (not written again)");
  await sleep(1700);
  await wait(10);
  assert(/brief\.html\?b=Ab3xK9mQ21/.test(decodeURIComponent([...t.modal().querySelectorAll("a.ib-btn")].find((a) => /WhatsApp/.test(a.textContent)).href)), "the deal keeps its short link");
  const appLink = linkOf();
  await click(t.modal().querySelector(".ib-x"));
  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));

  console.log("4b. A brief written before: its “לפי המודעה” lead-ins come out when it opens");
  await t.dash(/^Overview\d/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("635 Tioga")));
  await wait();
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait(12);
  const ta = t.modal().querySelectorAll("textarea");
  assert(ta[0].value === "בסביבה יש קרבה ל-Willoughby Park and Pool. הבית נבנה ב-1946." && ta[1].value === "יש מרתף מלא\n10 דקות לכביש I-90", "cleaned: the text says the facts, not where they came from");
  assert(claude.length === 2, "and it isn't written again");
  await click(t.modal().querySelector(".ib-x"));

  console.log("4c. Kappa's own address once it answers: flip.kappainv.com");
  const t2 = await boot({ drive, briefs, flip: true, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" }, anthropic: async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(HE) }] }) }) });
  await t2.click(t2.btn("Connect Google"));
  await t2.sleep(30);
  await t2.settle(12);
  await t2.dash(/^Overview\d/);
  await t2.click([...t2.doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Carrollton")));
  await t2.sleep(30);
  await t2.settle(10);
  await t2.click(t2.btn(/Investor brief/, t2.doc.querySelector(".dh-actions")));
  await t2.sleep(1800);
  await t2.settle(14);
  const wa2 = decodeURIComponent([...t2.modal().querySelectorAll("a.ib-btn")].find((a) => /WhatsApp/.test(a.textContent)).href);
  assert(/\nhttps:\/\/flip\.kappainv\.com\/\?b=Ab3xK9mQ21$/.test(wa2), "the short link is https://flip.kappainv.com/?b=…");
  assert(JSON.parse(t2.win.localStorage.getItem("kappa_flip_site_v1")).ok === true, "remembered for a day in this browser");

  console.log("5. The public page from the app's link (plain)");
  let pg = await openPage("#" + appLink.split("#")[1]);
  let d = pg.doc;
  assert(!d.getElementById("pg").hidden && d.getElementById("title").textContent === HE.title && d.documentElement.dir === "rtl", "the headline, right to left");
  assert(d.querySelector("#title bdi") && d.querySelector("#title bdi").textContent === "Meridian-Kessler" && [...d.querySelectorAll("#points bdi")].some((x) => x.textContent === "College Ave"), "English names set apart so they don't scramble the Hebrew");
  assert(d.getElementById("street").textContent === "4623 Carrollton Ave" && d.getElementById("city").textContent === "Indianapolis, IN 46205", "the address");
  const specOf = (doc) => Object.fromEntries([...doc.querySelectorAll("#spec div")].map((r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent]));
  const spec = specOf(d);
  assert(spec["חדרי שינה"] === "3" && spec["חדרי רחצה"] === "1.5" && spec["שטח"] === "1,240 sq ft" && !/מ״ר/.test(d.getElementById("spec").textContent) && spec["שנת בנייה"] === "1924" && spec["מרתף"] === "מלא, לא גמור" && spec["חניה"] === "גראז' נפרד ל-2 רכבים", "the house: beds, baths, size in sq ft (no m²), year, basement, parking");
  const shown = (doc, id) => !doc.getElementById(id).hasAttribute("hidden");
  const callout = (doc, id) => (shown(doc, id) ? doc.querySelector("#" + id + " text").textContent : null);
  assert(callout(d, "cYear") === "נבנה ב-1924" && callout(d, "cBeds") === "3 חדרי שינה" && callout(d, "cBase") === "מרתף" && shown(d, "hBase") && callout(d, "cGarage") === "גראז׳" && shown(d, "hGarage"), "the drawing notes the year, the bedrooms, the basement and the garage");
  const kpis = [...d.querySelectorAll("#kpis .kpi")].map((k) => k.textContent);
  assert(kpis.length === 3 && /^ארכישה, כולל עלויות סגירה צפויות\$/.test(kpis[0]) && /^בעלות שיפוץ צפויה.*\$40,000$/.test(kpis[1]) && /^געלויות החזקה ומימון צפויות\$/.test(kpis[2]) && d.querySelectorAll("#dim .seg").length === 3, "purchase, rehab, holding and financing, each said to be expected; the measured line has the same three parts");
  assert(/^סך העלויות הצפויות\$/.test(d.getElementById("total").textContent) && /פרט למחיר הרכישה, כל הסכומים ומשך העסקה הם הערכה/.test(d.getElementById("numNote").textContent), "the total is expected too; only the purchase price isn't an estimate");
  const figs = [...d.querySelectorAll("#figs .fig")].map((x) => x.textContent);
  assert(figs[0] === "מחיר מכירה צפוי$230,000" && figs[1] === "משך העסקה הצפויכ-5 חודשים" && d.querySelector("#sale .kpi.sale").textContent === "מחיר מכירה צפוי$230,000", "the expected sale price on top and again after the total; how long the deal takes");
  assert(d.getElementById("mkSec").hidden && !d.getElementById("mapSec").hidden && d.querySelectorAll("#points li").length === 2, "no market (left off), the map and the points");
  assert(d.getElementById("contact").textContent === "Kappa Real Estate Investments · ofer@kappainv.com" && /^mailto:ofer@kappainv\.com\?subject=4623%20Carrollton/.test(d.getElementById("cta").getAttribute("href")) && d.getElementById("cta").textContent === "לתיאום שיחה עם עופר" && /אינו מהווה הצעה לציבור/.test(d.body.textContent), "the contact line, its button and the disclaimer");
  assert(/^נכון ל-\d{1,2}\.\d{1,2}\.\d{4}$/.test(d.getElementById("date").textContent), "the date the numbers are from");

  console.log("5b. The page from the short link (n8n has the brief)");
  const asked = [];
  pg = await openPage("?b=Ab3xK9mQ21", async (u) => {
    asked.push(u);
    return { ok: true, status: 200, json: async () => ({ ok: true, data: rows.Ab3xK9mQ21 }) };
  });
  d = pg.doc;
  assert(asked.length === 1 && asked[0] === "https://ariebitton.app.n8n.cloud/webhook/kappa-brief-get?b=Ab3xK9mQ21", "it asks Kappa's n8n for the brief by its id");
  assert(!d.getElementById("pg").hidden && d.getElementById("title").textContent === HE.title && d.getElementById("loading").hidden, "and shows it");
  const tot = rows.Ab3xK9mQ21.n;
  assert(!d.getElementById("total").hidden && d.querySelector("#total .v").textContent === "$" + (tot.b + tot.r + tot.h).toLocaleString("en-US"), "the total of the costs shown (selling costs were left off)");
  pg = await openPage("?b=Zz9Zz9Zz9Z", async () => ({ ok: false, status: 404, json: async () => ({ ok: false, error: "not_found" }) }));
  assert(!pg.doc.getElementById("bad").hidden && pg.doc.getElementById("badH").textContent === "העמוד לא נמצא", "a link that was taken down: says so");
  pg = await openPage("?b=Zz9Zz9Zz9Z", null);
  assert(!pg.doc.getElementById("bad").hidden && pg.doc.getElementById("badH").textContent === "לא הצלחנו לטעון את העמוד", "no connection: says so");

  console.log("6. A compressed link (what a phone makes), a tampered link, a broken link");
  const data = { v: 1, d: "2026-12-13", a: "<img src=x onerror=alert(1)>", c: "Indianapolis", t: '<script>alert("x")</script>', i: "<b>bold</b>", p: ["<a href='javascript:1'>x</a>"], f: { bd: 2, ba: 1 }, n: { b: 1, r: 2, h: 3, s: 4, v: 5, m: 1 }, k: { pr: "$295,750", dom: "88", yoy: "\u22122.3%", as: "2026-11", ar: "ZIP 46205" }, o: "" };
  pg = await openPage("#z=" + b64u(zlib.deflateRawSync(Buffer.from(JSON.stringify(data)))));
  d = pg.doc;
  assert(d.getElementById("title").textContent === data.t && !d.querySelector("#pg script, #pg img[src=x], #intro b, #points a, a[href^=javascript]") && d.getElementById("street").textContent === data.a && d.getElementById("intro").textContent === data.i, "everything from the link is text, never HTML");
  const mkTxt = [...d.querySelectorAll("#mk div")].map((x) => x.textContent);
  assert(mkTxt.includes("מחיר מכירה חציוני$295,750") && mkTxt.includes("ימים בשוק (חציון)88 ימים") && mkTxt.includes("שינוי משנה שעברה\u22122.3%") && d.getElementById("mkNote").textContent === "האזור: מיקוד 46205, נכון לנובמבר 2026.", "the area's market in Hebrew: 88 ימים, מיקוד 46205, נובמבר 2026");
  assert(d.querySelector("#total .v").textContent === "$10" && /^דעלויות מכירה צפויות\$4$/.test([...d.querySelectorAll("#kpis .kpi")].pop().textContent), "the total with the selling costs: 1+2+3+4");
  assert(d.querySelectorAll("#kpis .kpi").length === 4 && /חודש$/.test(d.querySelector(".fig.dur").textContent) && d.getElementById("mapSec").hidden && d.getElementById("duo").classList.contains("solo") && d.getElementById("contactSec").hidden, "deflate link read; selling costs shown; one month; no map or contact when not given");
  assert(!shown(d, "cYear") && !shown(d, "hBase") && !shown(d, "hGarage") && d.getElementById("cta").hidden, "nothing on the drawing the deal doesn't have; no button without an email");
  const houseOf = async (f) => (await openPage("#j=" + b64u(Buffer.from(JSON.stringify({ ...data, f }))))).doc;
  d = await houseOf({ bd: 1, bs: "ללא מרתף", pk: "ללא גראז'" });
  assert(callout(d, "cBeds") === "חדר שינה 1" && !shown(d, "hBase") && !shown(d, "hGarage") && specOf(d)["מרתף"] === "ללא מרתף", "“no basement”, “no garage”: listed, not drawn; one bedroom in proper Hebrew");
  d = await houseOf({ bs: "מרתף ללא גימור", pk: "חניה ברחוב" });
  assert(shown(d, "hBase") && !shown(d, "hGarage"), "an unfinished basement is still a basement; street parking isn't a garage");
  const noTitle = { ...data, t: "", c: "Willoughby, OH 44094" };
  pg = await openPage("#j=" + b64u(Buffer.from(JSON.stringify(noTitle))));
  assert(pg.doc.getElementById("title").textContent === "בית לשיפוץ ב-Willoughby", "no headline: 'a house to renovate in' the town, not the eyebrow again");
  pg = await openPage("#j=" + appLink.split("#j=")[1].slice(0, 40));
  assert(!pg.doc.getElementById("bad").hidden && pg.doc.getElementById("pg").hidden, "a cut link says it's incomplete");
  pg = await openPage("");
  assert(!pg.doc.getElementById("bad").hidden, "no data: the same");

  console.log("6b. The site for flip.kappainv.com");
  const site = path.join(__dirname, "../flip_site");
  assert(fs.readFileSync(path.join(site, "CNAME"), "utf8").trim() === "flip.kappainv.com" && JSON.parse(fs.readFileSync(path.join(site, "flip.json"), "utf8")).kappa === "flip" && fs.existsSync(path.join(site, "kappa-logo.png")), "CNAME, flip.json and the logo");
  const idx = fs.readFileSync(path.join(site, "index.html"), "utf8");
  assert(idx.includes('content="https://flip.kappainv.com/kappa-logo.png"') && idx.includes("kappa-brief-get"), "index.html is the brief page, with its own preview image");

  console.log("7. The service worker doesn't keep a brief as the app's offline page");
  const sw = fs.readFileSync(path.join(__dirname, "../../sw.js"), "utf8");
  assert((sw.match(/\(sign\|oauth\|brief\)/g) || []).length === 2, "brief.html is left out of the app's offline copy");

  console.log("\nALL BRIEF TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
