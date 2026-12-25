// v116: Flip analysis › Investor brief. A one-page brief in Hebrew for investors: the house, the Flip analysis's
// simple numbers, why the location (Claude writes it from the web research; editable), the area's market and a map.
// A public page (brief.html); a short link kept on Kappa's n8n; copy, WhatsApp, open / save PDF.
// v150: the link is created, updated and removed only with a button; a text written by hand is never changed.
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
  const CARR = "4517 Marlowe Ave, Indianapolis, IN 46205";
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
  // a brief from before v150, with where the facts came from in it, and a link investors have
  const JUNIPER = "618 Juniper Trl, Willoughby, OH 44094";
  const OLD_INTRO = "לפי המודעה, בסביבה יש קרבה ל-Willoughby Park and Pool. מרחקי הנסיעה לא אומתו.";
  const fT = drive.add(JUNIPER + ".json", {
    address: JUNIPER, sqft: 1000, yearBuilt: 1946, holdMonths: 4, arv: 210000, purchase: 120000, repairs: [], useRepairBuilder: false, manualRepair: 30000, stage: "analyzing",
    mgmt: {
      research: { for: JUNIPER, at: "2026-12-13T12:00:00.000Z", facts: { beds: { v: "3", src: [1] }, basement: { v: "Yes; Redfin says partially finished", src: [1] } }, conflicts: [], hood: null, sources: [] },
      brief: { title: "בית לשיפוץ ב-Willoughby", intro: OLD_INTRO, points: ["המודעה מציינת שיש חצר גדולה", "באזור מקורות תעסוקה מגוונים"], facts: { baths: "0.5" }, pub: { id: "JuniperLink1", key: "x", at: "2026-12-16T15:29:23.000Z" } },
    },
  });
  // a deal with no rehab and no hold time yet
  const BARE = "900 Birch Ln, Indianapolis, IN 46227";
  const fB = drive.add(BARE + ".json", { address: BARE, holdMonths: 0, arv: 250000, purchase: 130000, repairs: [], useRepairBuilder: false, manualRepair: 0, stage: "analyzing", mgmt: { brief: { title: "בית לשיפוץ באינדיאנפוליס", intro: "הבית נמצא בדרום העיר.", points: [] } } });
  // the short-link service on n8n, with its rules
  const rows = { JuniperLink1: { data: { v: 1, d: "2026-12-16", a: "618 Juniper Trl", c: "Willoughby, OH 44094", t: "בית לשיפוץ ב-Willoughby", i: OLD_INTRO, p: [], f: { bd: 3, ba: 0.5, sf: 1000, yr: 1946, bs: "", pk: "" }, n: { b: 122000, r: 0, h: 9000, s: null, v: 210000, m: 0 }, k: null, o: "" }, opens: 0, partial: true } };
  const calls = [];
  const saves = () => calls.filter((c) => !c.action);
  let made = 0;
  const briefs = async (body) => {
    calls.push(body);
    if (!body.googleToken) return { status: 401, body: { ok: false, error: "signin_required" } };
    const r = rows[body.id];
    if (body.action === "status") return r ? { ok: true, found: true, data: r.data, opens: r.opens, lastOpen: r.last || "", since: "2026-12-23T18:00:00.000Z", partial: !!r.partial, updatedAt: r.at || "" } : { ok: true, found: false };
    if (body.action === "remove") return delete rows[body.id], { ok: true, removed: true };
    const n = body.data.n;
    if (!["b", "r", "v", "m"].every((k) => n[k] > 0)) return { status: 400, body: { ok: false, error: "missing_numbers" } };
    const id = r ? body.id : "Ab3xK9mQ2" + ++made;
    rows[id] = { ...(r || { opens: 0 }), data: body.data, at: new Date().toISOString() };
    return { ok: true, id };
  };
  const claude = [];
  const INTRO = "הבית נמצא כ-5 מייל צפונית למרכז אינדיאנפוליס.";
  const HE = { title: "בית לשיפוץ ב-Meridian-Kessler, אינדיאנפוליס", intro: INTRO + " Homes.com ממקם את הכתובת ב-Meridian Kessler, ואילו מדריכי העיר מתארים את האזור כ-SoBro. באזור מוזכרים Butler University ומעסיקים גדולים, ללא נתוני מרחק מדויקים מהבית. המרחק המדויק לא אומת.", points: ["קרוב לרחוב College Ave", "לפי נתוני Redfin, הרחוב שופץ באוק׳ 2026", "במודעה אחרת נכתב שהפארק קרוב", "בתים נמכרים תוך 21 יום (אוק׳ 2026)", "המחיר החציוני באזור הוא $265,000"], basement: "מרתף מלא, לא גמור", parking: "גראז' נפרד ל-2 רכבים" };
  const CLEAN = INTRO + " באזור מוזכרים Butler University ומעסיקים גדולים.";
  let hold = null; // while set, Claude hasn't answered yet
  const t = await boot({
    drive,
    briefs,
    settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" },
    anthropic: async (body) => {
      claude.push(body);
      if (hold) await hold;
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
  const row = (re) => [...doc.querySelectorAll("tr.dt-row")].find((r) => re.test(r.textContent));
  await click(btn("Connect Google"));
  await wait(12);
  await t.dash(/^Overview\d/);
  await click(row(/4517 Marlowe/));
  await wait();
  await click(nav(/^Flip analysis$/));
  const linkOf = () => {
    const f = doc.querySelector(".ib-frame");
    return f && f.getAttribute("src");
  };
  const payloadOf = (link) => JSON.parse(fromB64u(link.split("#j=")[1]).toString("utf8"));
  const bar = () => doc.querySelector(".ib-bar-st").textContent.trim();
  const card = () => (doc.querySelector(".ib-link") || {}).textContent || "";
  const pubBtn = () => doc.querySelector('[data-act="brief-publish"]');
  const actBtn = (re) => [...doc.querySelectorAll(".ib-bar .ib-btn")].find((b) => re.test(b.textContent));
  const off = (b) => b.disabled || b.classList.contains("dis");
  const flags = () => [...doc.querySelectorAll(".ib-flag")].map((x) => x.textContent.trim());
  const later = async () => {
    await sleep(1700);
    await wait(12);
  };

  console.log("1. The button in Flip analysis opens the brief, Claude writes the text right away; the numbers come from the analysis; nothing goes online by itself");
  assert(doc.querySelector(".dh-actions .ib-band") && /Investor brief/.test(doc.querySelector(".dh-actions .ib-band").textContent), "an Investor brief button in the deal's header band");
  assert(!doc.querySelector(".uw-basics-head .ib-open"), "and only there (v155: it was on The deal too)");
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait(14);
  const md = t.modal();
  assert(md && /Investor brief/.test(md.textContent), "the Investor brief opens");
  assert(claude.length === 1 && md.querySelector('input[dir="rtl"]').value === HE.title, "opened with no text: Claude writes it with no extra click");
  assert(["Open · save PDF", "WhatsApp", "Copy link"].every((l) => [...md.querySelectorAll(".ib-bar .ib-btn")].some((b) => b.textContent.includes(l))), "open / PDF, WhatsApp and copy link in the bar on top");
  const numRow = (re) => [...md.querySelectorAll(".ib-num")].find((r) => re.test(r.textContent));
  assert(/\$230,000/.test(numRow(/Expected sale price/).textContent) && /\$40,000/.test(numRow(/^Rehab/).textContent) && /5 months/.test(numRow(/How long/).textContent), "sale price (ARV), rehab and the months");
  const link0 = linkOf();
  assert(/^https:\/\/cheerful-fairy-529475\.netlify\.app\/brief\.html#j=/.test(link0), "the preview: brief.html next to the app, the content after the #");
  const p0 = payloadOf(link0);
  assert(p0.n.v === 230000 && p0.n.r === 40000 && p0.n.m === 5 && p0.n.b >= 100000 && p0.n.h > 0 && p0.n.s === null, "it carries purchase with closing costs, rehab, holding and financing, sale price and months; no selling costs unless they are ticked (v129)");
  assert(p0.f.bd === 3 && p0.f.ba === 1.5 && p0.f.sf === 1240 && p0.f.yr === 1924 && p0.f.bs === "מרתף מלא, לא גמור", "the house from the web research (basement in Hebrew)");
  assert(p0.o === "Kappa Real Estate Investments · ofer@kappainv.com", "the contact is Ofer");
  assert(p0.k && p0.k.pr === "$265,000" && p0.k.dom === "21" && p0.k.as === "2026-10" && p0.k.ar === "ZIP 46205" && Array.isArray(p0.g) && p0.g.length === 2, "the area's market and the map's point");
  await later();
  assert(calls.length === 0 && /Not online: nobody can see it until you create the link/.test(bar()), "nothing was sent to n8n: the page isn't online, and the bar says so");
  assert(off(actBtn(/WhatsApp/)) && off(actBtn(/Copy link/)) && !off(actBtn(/save PDF/)) && actBtn(/save PDF/).href === linkOf(), "nothing to send yet; the PDF opens the page as it is here");

  console.log("1b. Create the link");
  await click(pubBtn());
  await wait(12);
  assert(saves().length === 1 && saves()[0].id === "" && saves()[0].own === true && saves()[0].deal === CARR && saves()[0].data.v === 1 && /^tok\d+$/.test(saves()[0].googleToken), "saved on n8n with the Google sign-in, for a short link");
  const waOf = () => [...doc.querySelectorAll("a.ib-btn")].find((a) => /WhatsApp/.test(a.textContent));
  const waText = () => decodeURIComponent(waOf().href.split("text=")[1]).split("\n");
  const short1 = "https://cheerful-fairy-529475.netlify.app/brief.html?b=Ab3xK9mQ21";
  assert(/^Online, as of /.test(bar()) && !pubBtn() && card().includes("Ab3xK9mQ21") && /Not opened yet/.test(card()), "online; the link, and that nobody opened it yet");
  const total0 = p0.n.b + p0.n.r + p0.n.h;
  const msg = waText();
  assert(msg.length === 4 && msg[0] === "*" + HE.title + "*" && msg[1] === CARR && msg[2] === `סך העלויות הצפויות $${total0.toLocaleString("en-US")} · מחיר מכירה צפוי $230,000 · כ-5 חודשים` && msg[3] === short1, "the WhatsApp message: headline, address, total costs, sale price, months, short link");
  assert(numRow(/^Total costs/).textContent.includes("$" + total0.toLocaleString("en-US")), "Total costs in the numbers");

  console.log("2. Claude writes the Hebrew text from the web research; it can write it again");
  await click(btn(/Write it again with Claude/, md));
  await wait(14);
  assert(claude.length === 2, "Write it again: a second call, with no question while the text is Claude's own");
  const req = claude[0];
  const prompt = req.messages[0].content;
  assert(req.model === "claude-sonnet-5-5" && req.output_config && req.output_config.format.type === "json_schema", "one call to Claude with the brief's shape");
  assert(/Meridian-Kessler/.test(prompt) && /College Avenue/.test(prompt) && /in Hebrew/.test(prompt), "it writes from the neighborhood research");
  assert(!/\$265,000|\+4\.1%|median/i.test(prompt.replace(/no market figures[^;]*;/, "")) && /no market figures at all/.test(prompt), "v154: without the market's figures: the page has a block of its own for them");
  assert(/do not mention profit or returns/.test(prompt) && /crime, safety or schools/.test(prompt), "no profit or returns, no fair-housing topics");
  assert(/Never say where a fact came from/.test(prompt) && /לפי המודעה/.test(prompt) && /wasn't verified or measured/.test(prompt), "the text states facts directly: no “לפי המודעה” and the like, and nothing about what wasn't verified");
  assert(t.modal().querySelector('input[dir="rtl"]').value === HE.title && /College Ave/.test(t.modal().querySelectorAll("textarea")[1].value), "the headline and points, editable, right to left");
  assert(t.modal().querySelectorAll("textarea")[0].value === CLEAN, "no website, no remarks about the sources, missing data or what wasn't verified");
  assert(/Never name websites/.test(prompt) && /start every sentence and every point with a Hebrew word/.test(prompt), "Claude is told: no websites, Hebrew word order");
  const MINE = INTRO + " ליד פארקים.";
  await setVal(t.modal().querySelectorAll("textarea")[0], MINE);
  await sleep(400);
  await wait();
  const p1 = payloadOf(linkOf());
  assert(p1.p.length === 2 && p1.p[1] === "הרחוב שופץ באוק׳ 2026", "a source lead-in Claude still wrote (“לפי נתוני Redfin, …”) is taken out, and so is the point about another listing");
  assert(!p1.p.some((x) => /21|265/.test(x)) && p1.k.pr === "$265,000", "v154: a market figure Claude still wrote is left out of the points; the page's own block has it");
  assert(p1.t === HE.title && /ליד פארקים/.test(p1.i) && p1.f.bs === "מרתף מלא, לא גמור" && p1.f.pk === "גראז' נפרד ל-2 רכבים", "edits go into the page; basement and parking in Hebrew");

  console.log("2b. Text changed by hand isn't replaced without asking, and the previous text can be put back");
  await click(btn(/Write it again with Claude/, md));
  await wait();
  assert(claude.length === 2 && /Write it again with Claude\?/.test(t.modal().textContent) && /changed by hand since Claude wrote them/.test(t.modal().textContent), "it asks first");
  await click(btn(/^Cancel$/, t.modal()));
  await wait();
  assert(md.querySelectorAll("textarea")[0].value === MINE && claude.length === 2, "Cancel: my text stays");
  await click(btn(/Write it again with Claude/, md));
  await wait();
  let go;
  hold = new Promise((r) => (go = r));
  await click(btn(/^Write it again$/, t.modal()));
  await wait();
  assert(md.querySelectorAll("textarea")[0].disabled && pubBtn().disabled, "while Claude writes, the text is locked and the link can't be updated");
  await setVal(md.querySelectorAll(".ib-facts input")[0], "4");
  go();
  hold = null;
  await wait(14);
  assert(md.querySelectorAll("textarea")[0].value === CLEAN && md.querySelectorAll(".ib-facts input")[0].value === "4", "written again; what I changed meanwhile (4 bedrooms) stays");
  await click(btn(/Put back the previous text/, md));
  await wait();
  assert(md.querySelectorAll("textarea")[0].value === MINE && md.querySelectorAll(".ib-facts input")[0].value === "4", "Put back the previous text: mine is back");
  await click(btn(/Put back the previous text/, md));
  await wait();
  assert(md.querySelectorAll("textarea")[0].value === CLEAN, "and once more goes back to Claude's");
  await setVal(md.querySelectorAll(".ib-facts input")[0], "3");
  await wait();

  console.log("3. Selling costs can be ticked; the market can be hidden; the link changes only with Update the link");
  const chk = (re) => [...t.modal().querySelectorAll(".ib-chk")].find((l) => re.test(l.textContent)).querySelector("input");
  assert(!chk(/Selling costs/).checked, "selling costs are off to begin with");
  await click(chk(/Selling costs/));
  await sleep(400);
  await wait();
  assert(payloadOf(linkOf()).n.s > 0, "ticked: they are on the page and in the total");
  assert(/Online, but not the version here/.test(bar()) && /Selling costsnot shown\$[\d,]+/.test(card()) && /Total costs/.test(card()), "the bar and the card say the link shows something else, and what");
  assert(waText()[2] === msg[2], "WhatsApp's figures are the ones the link shows");
  await click(chk(/Selling costs/));
  await click(chk(/market numbers/));
  await sleep(400);
  await wait();
  const p2 = payloadOf(linkOf());
  assert(p2.n.s === null && p2.k === null, "selling costs and market numbers left off the page");
  assert(/reads higher than the deal's profit/.test(t.modal().textContent), "a note that without selling costs the numbers read rosier");
  await later();
  assert(saves().length === 1 && rows.Ab3xK9mQ21.data.k && /The area's market numbers\./.test(card()) && /It stays as it is until you press Update the link/.test(card()), "nothing is sent by itself: investors still see the first version");
  await click(pubBtn());
  await wait(12);
  const last = saves()[saves().length - 1];
  assert(saves().length === 2 && last.id === "Ab3xK9mQ21" && last.data.n.s === null && last.data.k === null && /^Online, as of/.test(bar()), "Update the link: the same short link, with the change");
  await click(actBtn(/Copy link/));
  await wait();
  assert(copied === short1 && /Copied/.test(t.modal().textContent), "the short link is copied");
  assert(/^https:\/\/wa\.me\/\?text=/.test(waOf().href) && waText()[0].includes(HE.title), "WhatsApp with the headline and the link");
  await click(t.modal().querySelector(".ib-x"));
  await later();
  let s = JSON.parse(drive.files[fC].content);
  assert(s.mgmt.brief && s.mgmt.brief.title === HE.title && s.mgmt.brief.showSell === false && s.mgmt.brief.pub.id === "Ab3xK9mQ21" && s.mgmt.log.some((l) => l.text === "Investor brief link copied") && s.mgmt.log.some((l) => l.text === "Investor brief: a link was created, the page is online") && s.mgmt.log.some((l) => /^Investor brief: the link was updated/.test(l.text)), "the brief's text, choices and link are kept with the deal; the activity log has each step");

  console.log("4. Also from the deal's header band, on any tab; opening it changes nothing");
  rows.Ab3xK9mQ21.opens = 2;
  rows.Ab3xK9mQ21.last = "2026-12-25T10:00:00.000Z";
  await click(nav(/^Property data$/));
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait();
  assert(t.modal() && t.modal().querySelector('input[dir="rtl"]').value === HE.title && claude.length === 3, "opens with the kept text (not written again)");
  await later();
  assert(saves().length === 2 && calls[calls.length - 1].action === "status" && /Opened 2 times/.test(card()) && /12\/25\/2026/.test(card()), "it asks n8n what the link shows and how many times it was opened, and saves nothing");
  assert(waText()[3] === short1, "the deal keeps its short link");
  const appLink = linkOf();
  await click(t.modal().querySelector(".ib-x"));

  console.log("4a. The Flip analysis moves on: the button is marked, and the brief says what's different");
  await click(nav(/^Flip analysis$/));
  assert(!doc.querySelector(".ib-dot"), "no mark while the link has the deal's numbers");
  await setVal(t.field("After repair value (ARV)"), 240000);
  await wait();
  assert(doc.querySelector(".dh-actions .ib-dot") && /old/.test(doc.querySelector(".ib-band").className), "ARV changed: a mark on Investor brief");
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait(12);
  assert(/Expected sale price\$230,000\$240,000/.test(card()) && rows.Ab3xK9mQ21.data.n.v === 230000, "what investors see, and what's here now; the link stays");

  console.log("4b. Remove the link");
  await click(btn(/^Remove the link$/, t.modal()));
  await wait();
  assert(rows.Ab3xK9mQ21 && /will see that the page isn't available/.test(t.modal().textContent), "it asks first");
  await click([...t.modal().querySelectorAll(".ask-a button")].pop());
  await wait(12);
  assert(!rows.Ab3xK9mQ21 && calls[calls.length - 1].action === "remove" && /Not online/.test(bar()), "taken down on n8n");
  await click(pubBtn());
  await wait(12);
  assert(rows.Ab3xK9mQ22 && /Ab3xK9mQ22/.test(card()), "a new link has a new address");
  // a teammate takes it down
  await click(t.modal().querySelector(".ib-x"));
  delete rows.Ab3xK9mQ22;
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait(12);
  assert(/It was taken down and no longer opens/.test(card()) && /Create the link/.test(pubBtn().textContent), "taken down elsewhere: it says so, and a new one can be created");
  await click(pubBtn());
  await wait(12);
  await click(t.modal().querySelector(".ib-x"));
  await later();
  s = JSON.parse(drive.files[fC].content);
  assert(s.mgmt.brief.pub.id === "Ab3xK9mQ23" && s.mgmt.log.some((l) => l.text === "Investor brief: the link was removed, it no longer opens"), "the deal has the new link; the log says the old one was removed");
  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));

  console.log("4c. A brief written before: nothing in it is touched; what an investor shouldn't read is marked");
  const nSaves = saves().length;
  await t.dash(/^Overview\d/);
  await click(row(/618 Juniper/));
  await wait();
  assert(doc.querySelector(".dh-actions .ib-dot") === null, "a link from before v150: no guess on the button");
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait(12);
  const ta = t.modal().querySelectorAll("textarea");
  assert(ta[0].value === OLD_INTRO && ta[1].value === "המודעה מציינת שיש חצר גדולה\nבאזור מקורות תעסוקה מגוונים", "the text is exactly as it was");
  assert(flags().length === 4 && flags().some((x) => /where a fact came from.*לפי המודעה/.test(x)) && flags().some((x) => /isn't known.*לא אומתו/.test(x)) && flags().some((x) => /where a fact came from.*המודעה מציינת/.test(x)) && !flags().some((x) => /תעסוקה/.test(x)), "marked: where a fact came from, and what isn't known; “מקורות תעסוקה” is fine");
  assert(flags().some((x) => /0\.5 of a bathroom doesn't look right/.test(x)), "half a bathroom is marked too");
  const p3 = payloadOf(linkOf());
  assert(p3.f.bs === "" && p3.f.pk === "" && /What's known: Yes; partially finished/.test(t.modal().textContent) && !/Redfin/.test(t.modal().textContent), "a basement nobody wrote in Hebrew stays off the page; the research's words only here, as a hint");
  assert(/Rehab\$0\$30,000/.test(card()) && /How long it takesnone4 months/.test(card()) && /since 12\/23\/2026, when counting began/.test(card()), "the link it has showed no rehab and no time: said, with today's numbers beside it");
  await later();
  assert(claude.length === 3 && saves().length === nSaves && rows.JuniperLink1.data.n.r === 0, "it isn't written again or sent by itself");
  await click(btn(/Write it again with Claude/, t.modal()));
  await wait();
  assert(/may have been changed by hand/.test(t.modal().textContent), "and Write it again asks, because it isn't known whose text it is");
  await click(btn(/^Cancel$/, t.modal()));
  await wait();
  await click(t.modal().querySelector(".ib-x"));
  await later();
  assert(JSON.parse(drive.files[fT].content).mgmt.brief.intro === OLD_INTRO, "in the deal's file too");

  console.log("4d. Without a rehab or a hold time there is nothing to send");
  await t.dash(/^Overview\d/);
  await click(row(/900 Birch/));
  await wait();
  await click(btn(/Investor brief/, doc.querySelector(".dh-actions")));
  await sleep(300);
  await wait(12);
  assert(/Can't be sent yet: the rehab estimate and the hold time missing/.test(bar()) && pubBtn().disabled && off(actBtn(/WhatsApp/)) && off(actBtn(/Copy link/)) && off(actBtn(/save PDF/)), "it says what's missing; no link, no WhatsApp, no PDF");
  await later();
  assert(saves().length === nSaves, "nothing sent");
  await click(btn(/^Flip analysis$/, doc.querySelector(".ib-miss")));
  await wait();
  assert(!doc.querySelector(".ib-bar") && doc.querySelector(".uw-basics-head"), "its button goes to the numbers");
  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));

  console.log("4e. Kappa's own address once it answers: flip.kappainv.com");
  const t2 = await boot({ drive, briefs, flip: true, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-x" }, anthropic: async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(HE) }] }) }) });
  await t2.click(t2.btn("Connect Google"));
  await t2.sleep(30);
  await t2.settle(12);
  await t2.dash(/^Overview\d/);
  await t2.click([...t2.doc.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4517 Marlowe")));
  await t2.sleep(30);
  await t2.settle(10);
  await t2.click(t2.btn(/Investor brief/, t2.doc.querySelector(".dh-actions")));
  await t2.sleep(600);
  await t2.settle(14);
  const wa2 = decodeURIComponent([...t2.modal().querySelectorAll("a.ib-btn")].find((a) => /WhatsApp/.test(a.textContent)).href);
  assert(/\nhttps:\/\/flip\.kappainv\.com\/\?b=Ab3xK9mQ23$/.test(wa2), "the short link is https://flip.kappainv.com/?b=…");
  assert(JSON.parse(t2.win.localStorage.getItem("kappa_flip_site_v1")).ok === true, "remembered for a day in this browser");

  console.log("5. The public page from the app's link (plain)");
  let pg = await openPage("#" + appLink.split("#")[1]);
  let d = pg.doc;
  assert(!d.getElementById("pg").hidden && d.getElementById("title").textContent === HE.title && d.documentElement.dir === "rtl", "the headline, right to left");
  assert(d.querySelector("#title bdi") && d.querySelector("#title bdi").textContent === "Meridian-Kessler" && [...d.querySelectorAll("#points bdi")].some((x) => x.textContent === "College Ave"), "English names set apart so they don't scramble the Hebrew");
  assert(d.getElementById("street").textContent === "4517 Marlowe Ave" && d.getElementById("city").textContent === "Indianapolis, IN 46205", "the address");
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
  assert(d.getElementById("contact").textContent === "Kappa Real Estate Investments · ofer@kappainv.com" && /^mailto:ofer@kappainv\.com\?subject=4517%20Marlowe/.test(d.getElementById("cta").getAttribute("href")) && d.getElementById("cta").textContent === "לתיאום שיחה עם עופר" && /אינו מהווה הצעה לציבור/.test(d.body.textContent), "the contact line, its button and the disclaimer");
  assert(/^נכון ל-\d{1,2}\.\d{1,2}\.\d{4}$/.test(d.getElementById("date").textContent), "the date the numbers are from");

  console.log("5b. The page from the short link (n8n has the brief)");
  const asked = [];
  pg = await openPage("?b=Ab3xK9mQ21", async (u) => {
    asked.push(u);
    return { ok: true, status: 200, json: async () => ({ ok: true, data: rows.Ab3xK9mQ23.data }) };
  });
  d = pg.doc;
  assert(asked.length === 1 && asked[0] === "https://ariebitton.app.n8n.cloud/webhook/kappa-brief-get?b=Ab3xK9mQ21", "it asks Kappa's n8n for the brief by its id");
  assert(!d.getElementById("pg").hidden && d.getElementById("title").textContent === HE.title && d.getElementById("loading").hidden, "and shows it");
  const tot = rows.Ab3xK9mQ23.data.n;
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
