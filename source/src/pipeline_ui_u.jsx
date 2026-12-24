// ---------- v116: Web research (Perplexity) and the Investor brief ----------
// The county's records have the parcel, owner and value, but mostly not the beds, baths, basement or parking (Marion
// County's not even the size or age). Perplexity searches listing and record pages for the exact address and answers
// each fact with the pages it came from, plus a short neighborhood overview. Perplexity doesn't take calls from a web
// page, so the call goes through Kappa's n8n ("Kappa · Deal Breaker property research"), which holds the key and
// answers only a kappainv.com Google sign-in. One lookup per address, kept with the deal (mgmt.research).
const RESEARCH_URL = "https://ariebitton.app.n8n.cloud/webhook/kappa-property-research";
const RS_HOUSE = [
  ["beds", "Bedrooms"],
  ["baths", "Bathrooms"],
  ["living_sqft", "Living area"],
  ["year_built", "Year built"],
  ["stories", "Stories"],
  ["basement", "Basement"],
  ["garage", "Garage"],
  ["parking", "Parking"],
  ["lot_sqft", "Lot"],
  ["property_type", "Type"],
  ["construction", "Construction"],
  ["foundation", "Foundation"],
  ["heating", "Heating"],
  ["cooling", "Cooling"],
  ["roof", "Roof"],
  ["hoa_monthly", "HOA"],
];
const RS_SALE = [
  ["listing_status", "Listing status"],
  ["list_price", "List price"],
  ["list_date", "Listed"],
  ["last_sale_date", "Last sale"],
  ["last_sale_price", "Last sale price"],
];
const RS_ERR = {
  not_kappa: "Only kappainv.com Google accounts can run the web research.",
  wrong_app: "The Google sign-in isn't Deal Breaker's. Sign out and connect Google again.",
  bad_address: "The address needs a house number and a street.",
  perplexity_key: "Perplexity didn't accept the API key in n8n (the Perplexity credential of “Kappa · Deal Breaker property research”).",
  perplexity_credit: "Perplexity is out of credit. Top it up at perplexity.ai › API, then Try again.",
  perplexity_busy: "Perplexity is busy right now. Try again in a minute.",
  perplexity_unreadable: "Perplexity's answer couldn't be read. Try again.",
};
// the first number in a value: "1,240 sq ft" → 1240, "1.5" → 1.5
const rsNum = (v) => {
  const m = String(v == null ? "" : v).replace(/,(?=\d{3}\b)/g, "").match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
};
const rsClean = (s) => String(s == null ? "" : s).replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\]/g, "").replace(/\s+/g, " ").trim();
// a value the model wrote for "nothing found" ("Not stated in the result…", "N/A", "Unknown") counts as empty
const rsNone = (v) => /^(n\/?a|unknown|none|no data|not (found|available|stated|listed|reported|provided|given)\b)/i.test(String(v || "").trim());
const rsVal = (s) => (rsNone(rsClean(s)) ? "" : rsClean(s));
// v119: the area's market as clean figures, whatever words came with them ("88 days (reported for the week ending
// Dec 4)" → 88; "November 2026" → 2026-11; "46205 ZIP code" → ZIP 46205). A figure that can't be read is left out.
const RS_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
function rsMarket(mk) {
  const m = mk || {};
  const s = (v) => String(v == null ? "" : v);
  const price = (s(m.price).match(/\$\s?\d[\d,]*(?:\.\d+)?\s?[KkMm]?(?![A-Za-z])/) || [""])[0].replace(/\s/g, "");
  const dm = s(m.dom).match(/\d{1,4}/);
  const ym = s(m.yoy).match(/([+\-\u2212\u2013]?)\s?(\d+(?:\.\d+)?)\s?%/);
  let sign = ym ? ym[1] : "";
  if (ym && !sign) sign = /\b(down|declin|decreas|fell|drop|lower)/i.test(s(m.yoy)) ? "-" : /\b(up|increas|rose|gain|higher)/i.test(s(m.yoy)) ? "+" : "";
  const yoy = ym ? `${sign === "+" ? "+" : sign ? "\u2212" : ""}${ym[2]}%` : "";
  // the month of the data: from as_of, else wherever the model wrote it
  let asOf = "";
  for (const t of [m.asOf, m.area, m.price, m.dom].map(s)) {
    let x = t.match(/^(\d{4})-(\d{2})$/) || t.match(/\b(\d{4})-(\d{2})\b/);
    if (x) {
      asOf = `${x[1]}-${x[2]}`;
      break;
    }
    x = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(?:\d{1,2},?\s+)?(\d{4})\b/i);
    if (x) {
      asOf = `${x[2]}-${String(RS_MONTHS.indexOf(x[1].toLowerCase()) + 1).padStart(2, "0")}`;
      break;
    }
  }
  if (!asOf) asOf = (s(m.asOf).match(/\b(20\d{2})\b/) || [""])[0];
  const zip = (s(m.area).match(/\b\d{5}\b/) || [])[0];
  const area = zip ? `ZIP ${zip}` : rsClean(m.area).split(/[;(]/)[0].replace(/,?\s*\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}.*$/i, "").trim().slice(0, 40);
  return { area, price, dom: dm ? dm[0] : "", yoy, asOf, src: Array.isArray(m.src) ? m.src : [] };
}
const rsMonth = (iso) => {
  const x = /^(\d{4})-(\d{2})$/.exec(iso || "");
  return x ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+x[2] - 1]} ${x[1]}` : iso || "";
};
// the n8n answer → what the deal keeps
function rsNormalize(j, a) {
  const d = (j && j.data) || {};
  const facts = {};
  (Array.isArray(d.facts) ? d.facts : []).forEach((f) => {
    if (!f || !f.field) return;
    const v = rsVal(f.value);
    if (!v) return;
    if (!facts[f.field]) facts[f.field] = { v, src: (Array.isArray(f.source_ids) ? f.source_ids : []).filter((x) => Number.isFinite(x)) };
  });
  // one Bathrooms line: the listing's figure, else full + half
  if (!facts.baths) {
    const full = facts.baths_full ? rsNum(facts.baths_full.v) : 0;
    const half = facts.baths_half ? rsNum(facts.baths_half.v) : 0;
    const src = [...((facts.baths_total || {}).src || []), ...((facts.baths_full || {}).src || [])];
    if (facts.baths_total) facts.baths = { v: facts.baths_total.v + (facts.baths_full || facts.baths_half ? ` (${full} full${half ? `, ${half} half` : ""})` : ""), src };
    else if (full || half) facts.baths = { v: `${full + half / 2}${half ? ` (${full} full, ${half} half)` : ""}`, src };
  }
  const h = d.neighborhood || {};
  const mk = h.market || {};
  const ids = (x) => (Array.isArray(x) ? x.filter((y) => Number.isFinite(y)) : []);
  return {
    for: a,
    at: (j && j.at) || new Date().toISOString(),
    model: (j && j.model) || "",
    cost: Number(j && j.cost) || 0,
    matched: rsClean(d.matched_address),
    facts,
    conflicts: (Array.isArray(d.conflicts) ? d.conflicts : []).map(rsClean).filter(Boolean).slice(0, 6),
    hood: {
      name: rsClean(h.name),
      summary: rsHood(rsClean(h.summary)),
      highlights: (Array.isArray(h.highlights) ? h.highlights : []).map((x) => rsHood(rsClean(x))).filter(Boolean).slice(0, 6),
      src: ids(h.source_ids),
      market: rsMarket({ area: rsVal(mk.area), price: rsVal(mk.median_sale_price), dom: rsVal(mk.median_days_on_market), yoy: rsVal(mk.yoy_change), asOf: rsVal(mk.as_of), src: ids(mk.source_ids) }),
    },
    sources: (Array.isArray(j && j.sources) ? j.sources : [])
      .filter((s) => s && /^https?:\/\//i.test(s.url || ""))
      .slice(0, 40)
      .map((s) => ({ id: s.id, url: s.url, title: String(s.title || ""), date: s.date || null })),
  };
}
// what the county's records already say, so the web sources are checked against the same parcel
function rsKnown(rec) {
  if (!rec || rec.none) return {};
  const k = {};
  if (rec.parcel) k.parcel = rec.parcel;
  if (rec.type) k.type = rec.type;
  if (rec.lot) k.lot = `${rec.lot.toLocaleString("en-US")} sq ft`;
  if (rec.sqft) k.living_area = `${rec.sqft.toLocaleString("en-US")} sq ft`;
  if (rec.year) k.year_built = String(rec.year);
  if (rec.legal) k.legal = rec.legal;
  return { county: String(rec.county || "").replace(/\s+County$/i, ""), state: (rec.geo && rec.geo.state) || (/,\s*(OH|IN)\b/i.exec(rec.address || "") || [])[1] || "", known: k };
}
async function fetchResearch(token, address, rec) {
  let r;
  try {
    r = await fetch(RESEARCH_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address, googleToken: token || "", ...rsKnown(rec) }) });
  } catch (e) {
    throw new Error("Couldn't reach the research service on n8n. Try again in a minute.");
  }
  let j = null;
  try {
    j = await r.json();
  } catch (e) {}
  if (r.ok && j && j.ok) return j;
  const code = String((j && j.error) || "");
  if (r.status === 401 || code === "signin_required") {
    const e = new Error("Google sign-in expired. Connect Google and try again.");
    e.status = 401;
    throw e;
  }
  if (r.status === 404) throw new Error("The research service isn't switched on in n8n yet (“Kappa · Deal Breaker property research”).");
  throw new Error(RS_ERR[code.split(" ")[0]] || `The research didn't come back (${r.status || "no answer"}${code ? `: ${code.slice(0, 120)}` : ""}).`);
}

// v120 (Arie: the sites aren't needed, and they cluttered the card): no source links. A value is the fact alone:
// "(sources differ)", "car count not stated" and the like come off; the overview loses sentences about the sources
// (also in research kept from before); the details the sources disagree on fold into one line.
const rsFact = (v) =>
  rsClean(v)
    .replace(/\s*\([^)]*\b(?:sources?|listings?|differs?|vary|varies|reported|according)\b[^)]*\)/gi, "")
    // v150: "Redfin says partially finished" → "partially finished"
    .replace(/\b(?:zillow|redfin|realtor(?:\.com)?|homes\.com|trulia|movoto|the listing|(?:the )?county(?: records?)?)\s+(?:says?|lists?|shows?|reports?|states?)\s+(?:it(?:'s| is)\s+)?/gi, "")
    .split(/\s*;\s*/)
    .filter((p) => p && !/\b(?:not (?:stated|given|specified|provided|reported|quantified)|unknown|n\/a|sources?)\b/i.test(p))
    .join("; ")
    .replace(/[;,\s]+$/, "")
    .trim();
const rsHoodName = (n) => rsClean(n).replace(/\s*\([^)]*\)/g, "").trim();
// v154: the neighborhood text as it can be read. A sentence that had words cut out of its middle ("The active A gutted
// interior…", "The property as near Fountain Square.") goes altogether, also in research kept from before.
const RS_CUT = /\b[a-z]{3,}\s+(?:A|An|The|It|Its|This|That|These|There|Is|Has)\s+[a-z]|^\s*[Tt]he (?:property|home|house|address|area|neighbou?rhood|location) as\b|,\s*[,.]/;
const rsHood = (t) =>
  briefSentences(briefScrub(t))
    .filter((s) => !RS_CUT.test(s))
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();

function WebResearch({ address, rs, status, onRun, connected, sqft, yearBuilt, mgmt, onOwn }) {
  const a = (address || "").trim();
  const busy = !!(status && status.busy);
  const err = status && status.err;
  const stale = rs && rs.for && a && rs.for.toLowerCase() !== a.toLowerCase();
  const [dis, setDis] = useState(false);
  const f = (rs && rs.facts) || {};
  const dealDiff = (k, v) => {
    if (k === "living_sqft" && num(sqft) && rsNum(v) && Math.abs(rsNum(v) - num(sqft)) > 1) return ` (deal: ${num(sqft).toLocaleString("en-US")})`;
    if (k === "year_built" && num(yearBuilt) && rsNum(v) && rsNum(v) !== num(yearBuilt)) return ` (deal: ${num(yearBuilt)})`;
    return "";
  };
  // v154: every line can be corrected by hand, and what was typed is what all the screens use
  const [edit, setEdit] = useState(false);
  const own = (mgmt && mgmt.compHome) || {};
  const home = cmpHomeOf(mgmt || {}, sqft, yearBuilt, null);
  const typedOf = (k) => {
    const h = home.facts;
    if (k === "stories") return own.levels || "";
    if (k === "basement") return own.base || own.fin ? cmpBaseText(h) : "";
    if (k === "garage") return own.gar || own.garKind ? cmpGarText(h) : "";
    if (k === "lot_sqft") return num(own.lot) ? `${num(own.lot).toLocaleString("en-US")} sq ft` : "";
    return (own.txt || {})[k] || "";
  };
  const row = ([k, l]) => {
    const web = f[k] ? rsFact(f[k].v) : "";
    let v = web,
      note = "";
    const bb = home.bb[k];
    if (bb) {
      // the bedrooms and the bathrooms: the same number as on Comps and in the brief
      const other = bb.said.filter((s) => s.from !== "web").map((s) => `${HF_SAYS[s.from]} ${s.v}`);
      if (bb.from !== "web") {
        v = bb.v ? String(bb.v) : web ? "Not known" : "";
        note = [HF_FROM[bb.from], web && rsNum(web) !== bb.v ? `the web says ${web}${hfOk(rsNum(web)) ? "" : ", which can't be all of them"}` : "", ...other].filter(Boolean).join("; ");
      } else note = other.join("; ");
    } else if (typedOf(k)) {
      v = typedOf(k);
      note = `${HF_FROM.own}${web && web !== v ? `; the web says ${web}` : ""}`;
    }
    return v ? (
      <div className="pr-row" key={k}>
        <span>{l}</span>
        <b>
          {v}
          {v === web ? dealDiff(k, v) : ""}
          {note && <small className="rs-said">{note}</small>}
        </b>
      </div>
    ) : null;
  };
  const hood = (rs && rs.hood) || {};
  const hoodName = rsHoodName(hood.name);
  const summary = rsHood(hood.summary);
  const highlights = (hood.highlights || []).map(rsHood).filter(Boolean);
  const mk = rsMarket(hood.market);
  const houseRows = RS_HOUSE.map(row).filter(Boolean);
  const saleRows = RS_SALE.map(row).filter(Boolean);
  const conflicts = (rs && rs.conflicts) || [];
  // the sources describe another house number than the deal's
  const numOf = (s) => (String(s || "").match(/^\s*(\d+)/) || [])[1] || "";
  const otherHouse = rs && rs.matched && numOf(rs.matched) && numOf(a) && numOf(rs.matched) !== numOf(a);
  const when = rs && rs.at ? fmtDate(String(rs.at).slice(0, 10)) : "";
  return (
    <section className="dcard pd-rec rs-card">
      <div className="dcard-h">
        <span className="dp-ico t-teal">
          <Icon name="search" size={18} stroke={2} />
        </span>
        Web research
        {rs && !stale && (
          <span className="dcard-r" title={`Perplexity${rs.model ? ` (${rs.model})` : ""}${rs.cost ? `, $${rs.cost.toFixed(rs.cost < 0.1 ? 3 : 2)}` : ""}`}>
            Perplexity, {when}
          </span>
        )}
        {a && rs && !stale && (
          <button className="dcard-link" onClick={onRun} disabled={busy || !connected} title={connected ? "Search the web again (a few cents)" : "Connect Google first"}>
            <Icon name="refresh" size={14} /> {busy ? "Searching…" : "Refresh"}
          </button>
        )}
      </div>
      <div className="dcard-b">
        {!a ? (
          <div className="pr-empty">Add the property's full address: beds, baths, basement, parking and a neighborhood overview then come from listing and record sites on the web.</div>
        ) : busy && (!rs || stale) ? (
          <div className="pr-empty">Searching listing and record sites for this address… (about half a minute)</div>
        ) : !rs || stale ? (
          <div className="pr-empty">
            <p>
              {stale ? "The address changed since the web was searched. " : ""}Beds, baths, basement, parking and the rest of the house's details from listing and record sites on the web, and a short neighborhood overview. Perplexity, a few cents per address.
            </p>
            <button style={btnPrimary()} onClick={onRun} disabled={busy || !connected || !prReady(a)} title={!connected ? "Connect Google first" : prReady(a) ? "" : "A house number and a zip or state first"}>
              Search the web
            </button>
          </div>
        ) : (
          <React.Fragment>
            {otherHouse && (
              <div className="rs-warn">
                <Icon name="alert" size={14} /> These details are for {rs.matched}. Check they're about this house before using them.
              </div>
            )}
            {edit ? (
              <HouseForm
                auto={home.auto}
                own={own}
                more={Object.fromEntries(HF_MORE.map(([k]) => [k, f[k] ? rsFact(f[k].v) : ""]))}
                onSave={(v) => {
                  onOwn(v);
                  setEdit(false);
                }}
                onCancel={() => setEdit(false)}
              />
            ) : null}
            <div className="rs-grid">
              <div>
                <div className="pr-h">
                  The house
                  {onOwn && !edit && (
                    <button className="link-btn rs-edit" onClick={() => setEdit(true)} title="Correct a detail. What you type is used on every screen, instead of the web's">
                      Edit
                    </button>
                  )}
                </div>
                {houseRows.length ? houseRows : <div className="pr-none">No details for this house online.</div>}
                {conflicts.length > 0 && (
                  <div className="rs-dis">
                    <button className="link-btn" onClick={() => setDis((x) => !x)} aria-expanded={dis}>
                      {dis ? "Hide" : `The sources disagree on ${conflicts.length === 1 ? "one detail" : `${conflicts.length} details`}`}
                    </button>
                    {dis && (
                      <ul className="rs-list">
                        {conflicts.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
              <div>
                <div className="pr-h">Listing and sales</div>
                {saleRows.length ? saleRows : <div className="pr-none">No listing or sale found online.</div>}
              </div>
            </div>
            {(summary || highlights.length > 0 || mk.price || mk.dom || mk.yoy) && (
              <div className="rs-hood">
                <div className="pr-h">Neighborhood{hoodName ? `: ${hoodName}` : ""}</div>
                <div className="rs-hood-b">
                  <div>
                    {summary && <p className="rs-sum">{summary}</p>}
                    {highlights.length > 0 && (
                      <ul className="rs-list">
                        {highlights.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {(mk.price || mk.dom || mk.yoy) && (
                    <div className="rs-mk">
                      {[
                        ["Median sale price", mk.price],
                        ["Median days on market", mk.dom ? `${mk.dom} days` : ""],
                        ["Year over year", mk.yoy],
                      ]
                        .filter(([, v]) => v)
                        .map(([l, v]) => (
                          <div key={l}>
                            <span>{l}</span>
                            <b>{v}</b>
                          </div>
                        ))}
                      <em>{[mk.area, rsMonth(mk.asOf)].filter(Boolean).join(", ")}</em>
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="pr-foot">From listing and record sites on the web, not the county's records.</div>
          </React.Fragment>
        )}
        {!connected && a && !rs && <div className="pr-none">Connect Google to search: the research runs with your Kappa sign-in.</div>}
        {err && <div className="tk-err">{err}</div>}
      </div>
    </section>
  );
}

// ---------- the Investor brief ----------
// One page in Hebrew for investors: the house, five simple numbers from the Flip analysis (purchase with closing
// costs, rehab, holding and financing, selling costs, expected sale price) and how long the deal takes, why the
// location works (written by Claude from the web research, editable), the area's market and a map. It's a public
// page (brief.html) whose content travels in the link itself, after the #: nothing is stored on a server, the
// browser doesn't send it anywhere, and a link keeps the numbers as they were when it was made. Open it to save a PDF.
// v117: the brief's contact is Ofer by default (Arie); a contact typed in a brief is kept with that deal and
// remembered in this browser for the next one
const BRIEF_CONTACT_KEY = "kappa_brief_contact_v2";
const BRIEF_CONTACT_DEFAULT = "Kappa Real Estate Investments · ofer@kappainv.com";
// v154: the same facts as on Comps and Property data (houseFact): what was typed, then the deal email, the web, the county
function briefFactsOf(rs, rec, sqft, yearBuilt, mgmt) {
  const f = (rs && rs.facts) || {};
  const r = rec && !rec.none ? rec : {};
  const v = (k) => (f[k] ? f[k].v : "");
  const own = (mgmt && mgmt.compHome) || {},
    mail = (mgmt && mgmt.found) || {};
  const src = { compHome: own, found: mail, research: rs, records: rec };
  const h = cmpHomeOf(src, sqft, yearBuilt, null).facts;
  const txt = own.txt || {};
  return {
    beds: houseFact(src, "beds").v || "",
    baths: houseFact(src, "baths").v || "",
    sqft: num(sqft) || rsNum(v("living_sqft")) || r.sqft || "",
    year: num(yearBuilt) || rsNum(v("year_built")) || r.year || "",
    basement: own.base || own.fin ? cmpBaseText(h) : rsFact(v("basement")) || rsFact(mail.basement),
    parking: txt.parking || (own.gar || own.garKind ? cmpGarText(h) : rsFact(v("garage") || v("parking")) || rsFact(mail.garage)),
  };
}
function briefNumbersOf(m, arv, holdMonths) {
  const R = (x) => Math.round(Number(x) || 0);
  return { buy: R(m.purchase + m.totalBuying), rehab: R(m.repair + m.pmFee), pm: m.pmFee > 0, hold: R(m.totalHolding + m.totalFinancing), sell: R(m.totalSelling), sale: R(arv), months: Number(holdMonths) || 0 };
}
// v154: once the deal is bought there are two sets: the estimate it was bought on, and the forecast of today (the scenario
// marked Forecast). Rounded to a hundred, since the forecast's interest moves by a few dollars every day. The costs that
// aren't on the page by name (inspections, a scenario's own changes) go with the holding.
function briefNumbersFc(fc) {
  if (!fc || !fc.rows) return null;
  const H = (x) => Math.round((Number(x) || 0) / 100) * 100;
  const r = fc.rows;
  return { buy: Math.round(num(r.acquisition)), rehab: H(num(r.rehab) + num(r.pm)), pm: num(r.pm) > 0, hold: H(num(r.holding) + num(r.financing) + num(r.other)), sell: H(r.selling), sale: Math.round(num(fc.price)), months: Math.max(1, Math.round(num(fc.held))) };
}
// the two sets are told apart when an investor would see a difference
const briefTwo = (a, b) => !!(a && b) && (["buy", "rehab", "hold", "sale"].some((k) => Math.abs(a[k] - b[k]) > 100) || Math.round(num(a.months)) !== b.months);
const b64url = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
// the page's content → the part of the link after the # (deflate when the browser can, else plain)
async function briefEncode(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === "function" && typeof Response === "function" && typeof Blob === "function") {
    try {
      const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      const buf = new Uint8Array(await new Response(stream).arrayBuffer());
      return "z=" + b64url(buf);
    } catch (e) {}
  }
  return "j=" + b64url(raw);
}
// v121: a short link (Arie: the long one looked bad in WhatsApp). The brief is kept on Kappa's n8n ("Kappa · Deal
// Breaker investor briefs", table investor_briefs) and the link is brief.html?b=<10-character id>. A deal keeps its
// link; when the brief changes, the same link shows the new version. Only a Kappa Google sign-in saves.
const BRIEF_SAVE_URL = "https://ariebitton.app.n8n.cloud/webhook/kappa-brief";
const briefHash = (str) => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};
// v150: action "status": what a link shows now, and how many times it was opened; "remove": take it down for good; none:
// save the page under its id (a new one without an id, or when that one was removed).
async function briefCall(token, body) {
  let r;
  try {
    r = await fetch(BRIEF_SAVE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ googleToken: token || "", ...body }) });
  } catch (e) {
    throw new Error("Couldn't reach Kappa's n8n.");
  }
  let j = null;
  try {
    j = await r.json();
  } catch (e) {}
  if (r.ok && j && j.ok) return j;
  if (r.status === 401) {
    const e = new Error("Google sign-in expired.");
    e.status = 401;
    throw e;
  }
  if (r.status === 404) throw new Error("The short-link service isn't switched on in n8n yet.");
  throw new Error(j && j.error === "missing_numbers" ? "The brief has no rehab, sale price or hold time, so it wasn't put online." : `n8n didn't take it (${r.status || "no answer"}${j && j.error ? `: ${j.error}` : ""}).`);
}
async function saveBriefOnline(token, id, deal, data) {
  const j = await briefCall(token, { id: id || "", deal, data, own: true });
  if (/^[A-Za-z0-9]{10}$/.test(j.id || "")) return j.id;
  throw new Error("The short link wasn't saved: n8n's answer had no link.");
}
// ---------- v150: the link investors have, against the brief as it is here ----------
const listAnd = (xs) => (xs.length < 2 ? xs[0] || "" : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const briefTotal = (n) => num(n.b) + num(n.r) + num(n.h) + num(n.s);
// the page's content in a word, without the day it was sent or the map's exact point (looked up again each time)
const briefKey = (p, map) => briefHash(JSON.stringify({ ...p, d: "", g: map ? 1 : 0 }));
// a link from before v150 has a key with its day in it: the same page gives the same key with that day
const briefOldKey = (pub, p) => {
  if (!pub || !pub.key || !pub.at) return false;
  const at = new Date(pub.at);
  return [String(pub.at).slice(0, 10), isNaN(at) ? "" : isoOf(at)].some((d) => d && briefHash(JSON.stringify({ ...p, d })) === pub.key);
};
// what an investor would see as zero: nothing goes out without these four. price: the purchase itself (its closing costs
// alone aren't one)
const briefMissing = (n, price) => [!(num(price) > 0) && "the purchase price", !(num(n.rehab) > 0) && "the rehab estimate", !(num(n.sale) > 0) && "the sale price (ARV)", !(num(n.months) > 0) && "the hold time"].filter(Boolean);
// what the link shows (was) against the page as it is here (now): { l, was, now } for a figure, { l } for a text
function briefDiff(was, now, map) {
  const out = [];
  const a = was || {},
    n = a.n || {},
    N = now.n;
  const money = (l, x, y) => num(x) !== num(y) && out.push({ l, was: fmt(num(x)), now: fmt(num(y)) });
  const mon = (x) => (num(x) ? `${num(x)} month${num(x) === 1 ? "" : "s"}` : "none");
  money("Expected sale price", n.v, N.v);
  money("Purchase, with closing costs", n.b, N.b);
  money("Rehab", n.r, N.r);
  money("Holding and financing", n.h, N.h);
  const sell = (x) => (x == null ? "not shown" : fmt(num(x)));
  if (sell(n.s) !== sell(N.s)) out.push({ l: "Selling costs", was: sell(n.s), now: sell(N.s) });
  if (briefTotal(n) !== briefTotal(N)) out.push({ l: "Total costs", was: fmt(briefTotal(n)), now: fmt(briefTotal(N)) });
  if (num(n.m) !== num(N.m)) out.push({ l: "How long it takes", was: mon(n.m), now: mon(N.m) });
  const f = a.f || {},
    F = now.f;
  [
    ["Bedrooms", "bd"],
    ["Bathrooms", "ba"],
    ["Sq ft", "sf"],
    ["Year built", "yr"],
  ].forEach(([l, k]) => String(f[k] || "") !== String(F[k] || "") && out.push({ l, was: String(f[k] || "none"), now: String(F[k] || "none") }));
  const J = (x) => JSON.stringify(x == null ? null : x);
  const text = (l, x, y) => x !== y && out.push({ l });
  text("the address", `${a.a || ""}, ${a.c || ""}`, `${now.a}, ${now.c}`);
  text("the headline", a.t || "", now.t);
  text("the text about the location", a.i || "", now.i);
  text("the points", J(a.p || []), J(now.p));
  text("the basement", f.bs || "", F.bs);
  text("the parking", f.pk || "", F.pk);
  text("the area's market numbers", J(a.k), J(now.k));
  text("the map", !!a.g, !!map);
  text("the contact line", a.o || "", now.o);
  return out;
}
// "Opened 3 times, last on 12/25/2026." Opens are counted since this went live, so an older link says from when.
function briefOpens(o) {
  const day = (x) => (x ? fmtDate(isoOf(new Date(x))) : "");
  const n = num(o.opens);
  const from = o.partial && o.since ? ` since ${day(o.since)}, when counting began` : "";
  if (!n) return from ? `Not opened${from}.` : "Not opened yet.";
  const stale = o.lastOpen && o.updatedAt && Date.parse(o.lastOpen) < Date.parse(o.updatedAt);
  return `Opened ${n === 1 ? "once" : `${n} times`}${from}, last on ${day(o.lastOpen)}${stale ? ", before the last update" : ""}. Your own opens count too.`;
}
const briefPubText = (kept, diff) => {
  if (!kept) return "Investor brief: a link was created, the page is online";
  const f = (diff || []).filter((x) => x.was !== undefined).slice(0, 3);
  return `Investor brief: the link was updated${f.length ? ` (${f.map((x) => `${x.l.toLowerCase()} ${x.was} → ${x.now}`).join("; ")})` : ""}`;
};
// What an investor shouldn't read, in text that is already here: shown under its field, never taken out by itself.
// Where a fact came from, and that something isn't known (Arie: the brief states facts, without sources or reservations).
const HE_END = "(?=[\\s,.;:!?)\"'״”–-]|$)";
const HE_START = "(?:^|[\\s(\"'״“–-])";
const BRIEF_SRC = [
  new RegExp(`${HE_START}(?:לפי|על[ -]פי|בהתאם ל)\\s?ה?(?:מודע|מקור|אתר|נתוני|פרסומ?|רישומ?|תיאור|הנחיות)[^\\s,.;:!?]*(?:\\s+[^\\s,.;:!?]+){0,3}`, "g"),
  new RegExp(`${HE_START}(?:ו|ש|וש)?(?:ב|ה|מה|מ|של ה)?מודע(?:ה|ות)(?:\\s+(?:אחרת|אחרות|של|בשכונה|נכתב|מציינ\\S*|מצוין|צוין)(?:\\s+[^\\s,.;:!?]+){0,2})?${HE_END}`, "g"),
  new RegExp(`${HE_START}(?:ה|ו|וה|ש|שה|ב|מה)?מקורות?(?!\\s+(?:תעסוקה|הכנסה|פרנסה|מים|אנרגיה|לינה))${HE_END}`, "g"),
  /\b(?:homes\.com|zillow|redfin|realtor(?:\.com)?|trulia|propertyshark|movoto|estately|rocket homes|loopnet|niche\.com|bestplaces|city-data|walk ?score|google maps)\b/gi,
];
const BRIEF_RES = [
  new RegExp(`${HE_START}(?:ש|ו)?(?:לא|אינו|אינה|אינם|אינן|טרם)\\s+(?:מ)?(?:אומת|נבדק|צוי|צוין|פורט|נמסר|ידוע)[א-ת]*${HE_END}`, "g"),
  new RegExp(`${HE_START}(?:ו)?לא מדידה${HE_END}`, "g"),
  new RegExp(`${HE_START}(?:אך |אם כי )?(?:ללא|בלי|אין)\\s+(?:נתונים|מידע|פרטים)(?:\\s+[^\\s,.;:!?]+){0,3}`, "g"),
];
// market: what the page's own block says, when it's on the page: a market figure in the text can be of another month
function briefFlagsOf(text, market) {
  const t = String(text || "");
  const out = [];
  const take = (res, why) =>
    res.forEach((re) => {
      for (const x of t.matchAll(re)) {
        const what = x[0].replace(/^[\s("'״“–-]+/, "").trim();
        if (what && out.length < 5 && !out.some((y) => y.what.includes(what) || what.includes(y.what))) out.push({ why, what });
      }
    });
  take(BRIEF_SRC, "Says where a fact came from:");
  take(BRIEF_RES, "Says something isn't known:");
  const s = market && briefSentences(t).find((x) => MK_HE.test(x));
  if (s) out.push({ why: `A market figure. The page has a block for them (${market}), and two sets on one page can disagree:`, what: s.trim().slice(0, 90) + (s.trim().length > 90 ? "…" : ""), mk: true });
  return out;
}
function briefFlags(b, facts, market) {
  const he = (x) => /[א-ת]/.test(x);
  const line = (x) => (String(x || "").trim() && !he(x) && /[A-Za-z]/.test(x) ? [{ why: "In English, on a page in Hebrew:", what: String(x).trim() }] : briefFlagsOf(x));
  const ba = rsNum(facts.baths);
  return {
    title: briefFlagsOf(b.title),
    intro: briefFlagsOf(b.intro, market),
    points: (b.points || []).flatMap((p, i) => briefFlagsOf(p, market).map((x) => ({ ...x, i }))),
    basementHe: line(b.basementHe),
    parkingHe: line(b.parkingHe),
    baths: ba > 0 && ba < 1 ? [{ why: `${ba} of a bathroom doesn't look right. Correct it above before sending.` }] : [],
  };
}
// v122: investor links on Kappa's own address, flip.kappainv.com (GitHub Pages, repo ariebitton-sys/kappa-invest,
// DNS CNAME flip → ariebitton-sys.github.io). The app uses it once it answers (flip.json); until then, and if it
// ever stops answering, the page next to the app. A good answer is remembered in this browser for a day.
const FLIP_SITE = "https://flip.kappainv.com/";
const FLIP_KEY = "kappa_flip_site_v1";
let flipProbe = null;
function flipSiteReady() {
  if (flipProbe) return flipProbe;
  try {
    const c = JSON.parse(localStorage.getItem(FLIP_KEY) || "null");
    if (c && c.ok && Date.now() - c.at < 86400000) return (flipProbe = Promise.resolve(true));
  } catch (e) {}
  flipProbe = fetch(FLIP_SITE + "flip.json", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const ok = !!(j && j.kappa === "flip");
      if (ok) {
        try {
          localStorage.setItem(FLIP_KEY, JSON.stringify({ ok: true, at: Date.now() }));
        } catch (e) {}
      } else flipProbe = null;
      return ok;
    })
    .catch(() => {
      flipProbe = null;
      return false;
    });
  return flipProbe;
}
const briefPage = () => {
  try {
    return new URL("brief.html", window.location.href).href.split("#")[0].split("?")[0];
  } catch (e) {
    return "brief.html";
  }
};
// Claude writes the Hebrew text from the web research (and the house's details)
const BRIEF_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "intro", "points", "basement", "parking"],
  properties: { title: { type: "string" }, intro: { type: "string" }, points: { type: "array", items: { type: "string" } }, basement: { type: "string" }, parking: { type: "string" } },
};
// v154: the area's market figures have a block of their own on the page, with their month. In the text too, they were of
// another month ("$295,750" next to "$305,000"), so they stay out of what Claude reads and of what it writes.
// ("a $25 million park" and "open 7 days a week" aren't market figures.)
const MK_EN = /\$\s?\d[\d,.]*(?![\d,.]|\s*(?:million|billion|[MB]\b))|\bmedian\b|\d(?:\.\d+)?\s?%|\bdays on (?:the )?market\b|\byear[\s-]over[\s-]year\b/i;
const MK_HE = /\$\s?\d[\d,.]*(?![\d,.]|\s*(?:מיליון|מיליארד))|\d[\d,.]*\s?(?:דולר|\$)|(?:^|[\s(\"'-])(?:[והבשמל]{0,3})?חציונ[^\s,.;:!?]*|[−–-]?\d+(?:\.\d+)?\s?%|\d+\s+(?:ימים|יום)(?!\s+ב(?:שבוע|שנה))/;
const noMarket = (t, re) =>
  briefSentences(String(t || ""))
    .filter((s) => !re.test(s))
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
function briefPrompt(ctx) {
  const { address, facts, rs, nums } = ctx;
  const hood = (rs && rs.hood) || {};
  const about = noMarket(rsHood(hood.summary), MK_EN);
  const points = (hood.highlights || []).map((x) => noMarket(rsHood(x), MK_EN)).filter(Boolean);
  const lines = [
    "You write the text of a one-page investment brief, in Hebrew, for Israeli investors who are considering joining Kappa Real Estate Investments in a US fix-and-flip deal.",
    "",
    `Property: ${address}`,
    `House: ${[facts.beds && `${facts.beds} bedrooms`, facts.baths && `${facts.baths} bathrooms`, facts.sqft && `${facts.sqft} sq ft`, facts.year && `built ${facts.year}`, facts.basement && `basement: ${facts.basement}`, facts.parking && `parking: ${facts.parking}`].filter(Boolean).join("; ") || "no details"}`,
    hood.name ? `Neighborhood: ${hood.name}` : "",
    about ? `Neighborhood overview (from web sources): ${about}` : "No neighborhood research: write about the house and the city only, briefly.",
    points.length ? `Highlights: ${points.join(" | ")}` : "",
    "",
    `The deal's numbers appear separately on the page as cards (purchase with closing costs ${fmt(nums.buy)}, rehab ${fmt(nums.rehab)}, holding and financing ${fmt(nums.hold)}, expected sale price ${fmt(nums.sale)}, about ${nums.months} months). Do not repeat these numbers in the text, and do not mention profit or returns.`,
    "",
    "Write:",
    "- title: a short headline (up to 8 words) naming the neighborhood or city, e.g. “בית לשיפוץ ב-Meridian-Kessler, אינדיאנפוליס”.",
    "- intro: 2 to 4 sentences: where the house is and why the location supports selling it after the renovation, based only on the information above.",
    "- points: 3 to 4 short points about the location (access, employers, amenities, what draws buyers there).",
    "- basement and parking: the house's basement and parking in short Hebrew (e.g. “מרתף מלא, לא גמור”, “גראז' נפרד ל-2 רכבים”), or an empty string when unknown.",
    "",
    "Rules: natural, professional Israeli Hebrew; keep place and street names in English letters; use only the facts given here and invent no numbers; no promises, guarantees or superlatives; no market figures at all (prices, medians, days on the market, yearly changes): the page shows them in a block of their own; do not describe who lives there (race, religion, origin, family status), crime, safety or schools.",
    "Never name websites, apps or data sources (Homes.com, Zillow, Redfin, Realtor.com, Trulia, city or neighborhood guides…), and never write about the information itself: nothing about what a source says or doesn't say, how places are labelled, which figures are missing, or how a figure was measured (weekly, monthly). Leave out what isn't known, without saying so. Never write that a distance or a detail wasn't verified or measured (“לא אומת”, “לא נבדק”), and never mention another property's listing.",
    "Hebrew word order: start every sentence and every point with a Hebrew word; use English letters only for the proper names of streets, places and businesses.",
    "State every fact directly, as the brief's own words. Never say where a fact came from or that it was reported: no “לפי המודעה”, “על פי המודעה”, “לפי המקורות”, “לפי Zillow”, “המודעה מציינת”, “כפי שמופיע”, “מדווח”, “נטען”, and no mention of listings, ads, websites, sources or research. Leave out a fact rather than hedge it. This text goes to investors.",
  ];
  return lines.filter((x) => x !== "").join("\n");
}
// v118: the brief speaks for itself. Lead-ins that say where a fact came from ("לפי המודעה, …", "על פי Zillow, …",
// "המודעה מציינת ש…", "according to the listing, …") read badly to an investor, so they come out of the text (the
// page's footer already says the house and area details come from public sources online).
const SRC_WORDS = "(?:ה)?(?:מודע(?:ה|ות)|מקור(?:ות)?|מידע|נתונים|נתוני [^\\s,]+|אתר(?:ים)?|רישום|פרסום|תיאור|Zillow|Redfin|Realtor(?:\\.com)?|Homes\\.com|Trulia)";
const SCRUB = [
  // a lead-in at the start of a sentence: "לפי המודעה, …", "על פי נתוני Redfin, …"
  [new RegExp(`(^|[.!?:;]\\s+|\\n)\\s*(?:לפי|על[ -]פי|בהתאם ל|כפי ש(?:מופיע|צוין|מצוין|עולה)\\s+(?:ב|מ))\\s*${SRC_WORDS}[^,.\\n]{0,40},\\s*`, "g"), "$1"],
  // "המודעה מציינת ש…", "המקורות מדווחים כי …"
  [new RegExp(`${SRC_WORDS}\\s+(?:מציינ(?:ת|ים|ות)|מצי(?:י)?נ(?:ה|ו)|מדווח(?:ת|ים|ות)?|מתאר(?:ת|ים)?|מראה|מראים)\\s+(?:ש|כי\\s+)`, "g"), ""],
  // in the middle or at the end: "…, לפי המודעה." / "(לפי Zillow)"
  [new RegExp(`\\s*\\(\\s*(?:לפי|על[ -]פי)\\s*${SRC_WORDS}[^)]{0,30}\\)`, "g"), ""],
  [new RegExp(`,?\\s*(?:לפי|על[ -]פי)\\s*${SRC_WORDS}(?=[.,!?]|$)`, "gm"), ""],
  // a remark in parentheses: "גראז' נפרד (מספר הרכבים לא צוין)" → "גראז' נפרד"
  [/\s*\([^)]*(?:לא\s+(?:מ)?צויי?[ןנ]|לא\s+ידוע|לא\s+פורט|לא\s+נמסר|לא\s+מפורט)[^)]*\)/g, ""],
  // English, for the web research's overview: the remark comes off, the fact stays
  [/\s+(?:named|described|mentioned|listed|identified|cited)\s+by\s+(?:the\s+)?(?:sources?|listings?|(?:indianapolis\s+)?(?:city|neighbou?rhood|city and neighbou?rhood)\s+guides|guides)/gi, ""],
  [/,?\s*(?:though|but|although|while)\s+(?:the\s+)?(?:sources?|listings?)\b[^.;]*/gi, ""],
  [/\b(?:was|is)\s+reported\s+as\b/gi, "was"],
  // English, for the web research's overview
  [/(^|[.!?]\s+)(?:according to|per|as (?:stated|noted|listed|described) (?:in|on|by))\s+(?:the\s+)?(?:listings?|sources?|search results?|zillow|redfin|realtor\.com|website|data)[^,.]{0,40},\s*(\w)/gi, (m, a, c) => a + c.toUpperCase()],
  // v154: "is described in the listing as near the park" → "is near the park"
  [/\b(is|are|was|were)\s+(?:described|listed|shown|reported|advertised|identified|marketed)\s+(?:in|on|by)\s+(?:the\s+)?(?:\w+\s+)?(?:listings?|sources?|records?)\s+as\s+(?:being\s+)?/gi, "$1 "],
  // v154: "The listing says that the roof is new." → "The roof is new." Only at the start of a sentence and before "that",
  // where what's left is a sentence too. Any other ("The active listing describes a gutted interior") goes whole, below:
  // it used to be cut in the middle, "The active A gutted interior".
  [/(^|[.!?]\s+)(?:the\s+)?(?:(?:active|current|mls|sale|online)\s+)?(?:listing|sources?)\s+(?:says?|states?|notes?|mentions?|indicates?|reports?)\s+that\s+(\w)/gi, (m, a, c) => a + c.toUpperCase()],
];
// v119: a sentence that names a website or talks about the sources or the data goes altogether (Arie: no
// "Homes.com ממקם את הכתובת…", "המקורות אינם מציינים…"); a "…, ללא נתוני מרחק" clause goes too
const META_SENT = new RegExp(
  [
    "\\b(?:homes\\.com|zillow|redfin|realtor(?:\\.com)?|trulia|propertyshark|movoto|estately|rocket homes|compass\\.com|loopnet|niche\\.com|bestplaces|city-data|walk score|walkscore|google maps)\\b",
    "(?:^|[\\s(\"'])(?:ה|ו|וה|ש|שה|ב|מה)?מקורות?(?!\\s+(?:תעסוקה|הכנסה|פרנסה|מים|אנרגיה|לינה))(?=[\\s,.;:)\"']|$)",
    // v150: what an early brief told investors: "המרחק המדויק לא אומת", "ובמודעה אחרת נכתב", "ולא מדידה"
    "(?:לא|טרם|אינו|אינה|אינם) (?:מ)?(?:אומת|נבדק)|לא מדידה|(?:^|[\\s(\"'])(?:ו|ש)?(?:ב|ה|מה|של ה)?מודע(?:ה|ות)(?=[\\s,.;:)\"']|$)",
    "מדריכי (?:ה)?(?:עיר|שכונות)",
    "(?:ה)?תיוג|מתויג|מתוייג",
    "אינ(?:ם|ו|ן|נה) מציינ|לא (?:מ)?צויי?[ןנ]|לא ידוע|נתון שבועי|חציון חודשי|נתונים חלקיים",
    "\\b(?:sources?|listings?) (?:says?|states?|differs?|vary|varies|indicates?|don't|do not|doesn't|does not|describes?|mentions?|notes?|shows?|lists?|reports?|calls?|places?|puts?|gives?|identif(?:y|ies))\\b",
    "\\b(?:named by|described by|according to|per the|guides?|labell?(?:ed|ing)|labels? (?:differ|vary)|not quantif\\w*|not stated|was reported|reported as|source reports?|sourced)\\b",
  ].join("|"),
  "i",
);
const META_CLAUSE = /,?\s*(?:אך|אולם|אם כי)?\s*(?:ללא|בלי|אין)\s+(?:נתוני|נתונים|מידע|פרטים)[^.,;]*/g;
const briefSentences = (x) => x.match(/(?:[^.!?]|[.!?](?=\S))+(?:[.!?]+(?=\s|$)|$)/g) || [];
const briefScrub = (t) => {
  let x = String(t == null ? "" : t);
  for (const [re, to] of SCRUB) x = x.replace(re, to);
  x = x.replace(META_CLAUSE, "");
  x = briefSentences(x)
    .filter((sn) => !META_SENT.test(sn))
    .join(" ");
  return x.replace(/\s{2,}/g, " ").replace(/\s+([,.])/g, "$1").trim();
};
// (v150: only what Claude has just written goes through briefScrub. It used to run over the whole brief each time it
// opened, and took out sentences written by hand.)
async function writeBriefHebrew(apiKey, ctx) {
  const call = async (structured) => {
    const body = { model: CLAUDE_MODEL, max_tokens: 2000, messages: [{ role: "user", content: briefPrompt(ctx) + (structured ? "" : "\n\nAnswer with JSON only: {\"title\", \"intro\", \"points\": [], \"basement\", \"parking\"}.") }] };
    if (structured) body.output_config = { format: { type: "json_schema", schema: BRIEF_SCHEMA } };
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: ANTHROPIC_HEADERS(apiKey), body: JSON.stringify(body) });
    if (!r.ok) {
      let msg = `Claude API ${r.status}`;
      try {
        const j = await r.json();
        if (j && j.error && j.error.message) msg += ": " + j.error.message;
      } catch (e) {}
      const e = new Error(msg);
      e.status = r.status;
      throw e;
    }
    const j = await r.json();
    const text = (j.content || [])
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("");
    return parseJsonLoose(text);
  };
  let out;
  try {
    out = await call(true);
  } catch (e) {
    if (e.status === 400 && /output_config|format|schema/i.test(e.message)) out = await call(false);
    else throw e;
  }
  if (!out || !out.title) throw new Error("Claude's answer had no text");
  return {
    title: briefScrub(out.title),
    intro: noMarket(briefScrub(out.intro), MK_HE),
    points: (Array.isArray(out.points) ? out.points : []).map((x) => noMarket(briefScrub(x), MK_HE)).filter(Boolean).slice(0, 5),
    basement: briefScrub(out.basement),
    parking: briefScrub(out.parking),
  };
}

function InvestorBrief({ address, m, arv, holdMonths, fc, mgmt, rs, rec, sqft, yearBuilt, brief, setBrief, setPub, apiKey, userEmail, onLog, onClose, onNote, onGoResearch, onGoNumbers, saveBrief, askBrief, removeBrief, googleOn }) {
  const b = brief || {};
  // v154: the original estimate, or the forecast: chosen before it goes out
  const first = briefNumbersOf(m, arv, holdMonths);
  const later = briefNumbersFc(fc);
  const two = briefTwo(first, later);
  const pick = two ? (b.nums === "fc" || b.nums === "uw" ? b.nums : "") : "uw";
  const nums = pick === "fc" ? later : first;
  const auto = briefFactsOf(rs, rec, sqft, yearBuilt, mgmt);
  const ownHome = (mgmt && mgmt.compHome) || {};
  const facts = { ...auto, ...(b.facts || {}) };
  ["beds", "baths"].forEach((k) => num(ownHome[k]) > 0 && (facts[k] = auto[k])); // typed on the house: that one
  const [street, city] = splitAddress((address || "").trim());
  const mk = rsMarket(rs && rs.hood && rs.hood.market);
  const hasMarket = !!(mk.price || mk.dom || mk.yoy);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [ask, setAsk] = useState(""); // "write" | "remove": a question over the brief
  const [geo, setGeo] = useState((rec && rec.geo && rec.geo.lat ? rec.geo : null) || null);
  const contact = b.contact != null ? b.contact : (() => {
    try {
      return localStorage.getItem(BRIEF_CONTACT_KEY) || "";
    } catch (e) {
      return "";
    }
  })() || BRIEF_CONTACT_DEFAULT;
  // v150: every change is made on the brief as it is at that moment, so one made while Claude writes isn't put back
  const touched = useRef(false);
  const change = (fn, typed) => {
    touched.current = true;
    setBrief(fn, typed);
  };
  const set = (k, v) => change((cur) => ({ ...cur, [k]: v }));
  const setFact = (k, v) => change((cur) => ({ ...cur, facts: { ...(cur.facts || {}), [k]: v } }), k === "beds" || k === "baths" ? k : "");
  // v129: off unless it is ticked for this deal (Arie, Dec 2026: no more costs on the brief than these three)
  const showSell = b.showSell === true;
  const showMarket = hasMarket && b.showMarket !== false;
  const showMap = b.showMap !== false;
  // where the house is, for the page's map: the county lookup's point, else the Census geocoder (kept in this browser)
  useEffect(() => {
    if (geo || !showMap || !address) return;
    let gone = false;
    const key = String(address).trim().toLowerCase();
    const cached = readGeo()[key];
    if (cached && cached.lat) {
      setGeo(cached);
      return;
    }
    utilGeocode(address, [])
      .then((g) => {
        if (gone || !g) return;
        const all = readGeo();
        all[key] = { lat: g.lat, lon: g.lon };
        writeGeo(all);
        setGeo({ lat: g.lat, lon: g.lon });
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [address, showMap]);
  // v150: a basement or parking nobody wrote in Hebrew stays off the page (it used to show the research's English,
  // website names and all)
  const payload = {
    v: 1,
    d: todayISO(),
    a: street,
    c: city,
    g: showMap && geo && geo.lat ? [Math.round(geo.lat * 1e5) / 1e5, Math.round(geo.lon * 1e5) / 1e5] : null,
    t: b.title || "",
    i: b.intro || "",
    p: (b.points || []).filter((x) => String(x || "").trim()),
    f: { bd: rsNum(facts.beds) || "", ba: rsNum(facts.baths) || "", sf: rsNum(facts.sqft) || "", yr: rsNum(facts.year) || "", bs: b.basementHe || "", pk: b.parkingHe || "" },
    n: { b: nums.buy, r: nums.rehab, pm: nums.pm ? 1 : 0, h: nums.hold, s: showSell ? nums.sell : null, v: nums.sale, m: nums.months },
    k: showMarket ? { pr: mk.price, dom: mk.dom, yoy: mk.yoy, as: mk.asOf, ar: mk.area } : null,
    o: contact,
  };
  const key = JSON.stringify(payload);
  useEffect(() => {
    let gone = false;
    const t = setTimeout(() => {
      briefEncode(payload).then((frag) => !gone && setLink(briefPage() + "#" + frag));
    }, 250);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [key]);
  const textOf = (x) => ({ title: x.title || "", intro: x.intro || "", points: x.points || [], basementHe: x.basementHe || "", parkingHe: x.parkingHe || "" });
  const textKey = (x) => briefHash(JSON.stringify(textOf(x)));
  const hasText = !!(b.title || b.intro || (b.points || []).some((x) => String(x || "").trim()));
  const write = async () => {
    setAsk("");
    setBusy(true);
    setErr("");
    try {
      const out = await writeBriefHebrew(apiKey, { address, facts: auto, rs, nums });
      // v150: only the text is replaced (a tick or a number changed meanwhile stays), and the text that was there is kept,
      // to put back
      change((cur) => {
        const next = { ...cur, title: out.title, intro: out.intro, points: out.points, basementHe: out.basement || cur.basementHe || "", parkingHe: out.parking || cur.parkingHe || "", at: new Date().toISOString(), by: userEmail || "" };
        const was = textOf(cur);
        return { ...next, ai: textKey(next), ...(was.title || was.intro || was.points.length ? { prev: { ...was, ai: cur.ai || "" } } : {}) };
      });
    } catch (e) {
      setErr(e.message || "Claude didn't answer");
    }
    setBusy(false);
  };
  // text changed by hand since Claude wrote it (or from before v150, when that wasn't kept): asked about before it's replaced
  const edited = hasText && b.ai !== textKey(b);
  const putBack = () => change((cur) => (cur.prev ? { ...cur, ...textOf(cur.prev), ai: cur.prev.ai || "", prev: { ...textOf(cur), ai: cur.ai || "" } } : cur));
  // opened with no text yet: Claude writes it right away (no extra click)
  const autoTried = useRef(false);
  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    if (apiKey && !hasText) write();
  }, []);

  // ---------- v150: the link investors have ----------
  // It changes only when someone presses the button (it used to be saved again each time the brief opened, with that
  // day's date and numbers). What it shows now is read from n8n, so the editor can say what's different here.
  const pub = b.pub && b.pub.id ? b.pub : null;
  const canSave = !!(saveBrief && googleOn);
  const [online, setOnline] = useState(null); // null: not asked | { busy } | { found, data, opens, … } | { err }
  const [work, setWork] = useState(""); // "save" | "remove"
  const [pubErr, setPubErr] = useState("");
  const pubId = pub ? pub.id : "";
  useEffect(() => {
    if (!pubId || !canSave || !askBrief) return;
    if (online && online.id === pubId) return;
    let gone = false;
    setOnline({ id: pubId, busy: true });
    askBrief(pubId)
      .then((j) => !gone && setOnline({ ...j, id: pubId, found: !!j.found }))
      .catch((e) => !gone && setOnline({ id: pubId, err: e.message || "no answer" }));
    return () => {
      gone = true;
    };
  }, [pubId, canSave]);
  const on = online && online.id === pubId ? online : null;
  const down = !!(on && on.found === false && !on.busy && !on.err); // taken down by a teammate, or in n8n
  const isUp = !!pub && !down;
  const ck = briefKey(payload, showMap);
  const diff = on && on.found && on.data ? briefDiff(on.data, payload, showMap) : null;
  const diffText = diff ? listAnd(diff.filter((x) => x.was === undefined).map((x) => x.l)) : "";
  const same = isUp && (diff ? !diff.length : pub.ck ? pub.ck === ck : briefOldKey(pub, payload));
  const asOf = (on && on.found && on.data && on.data.d) || (pub && (pub.d || String(pub.at || "").slice(0, 10))) || "";
  const missing = briefMissing(pick === "fc" ? nums : { ...nums, rehab: m.repair }, pick === "fc" ? nums.buy : m.purchase);
  const flags = briefFlags(b, facts, showMarket ? [mk.price, [mk.area, rsMonth(mk.asOf)].filter(Boolean).join(", ")].filter(Boolean).join(", ") : "");
  const nFlags = Object.values(flags).reduce((t, x) => t + x.length, 0);
  const canPublish = canSave && hasText && !missing.length && !!pick && !busy && !work;
  const publish = async () => {
    setWork("save");
    setPubErr("");
    // the map's point still being looked up: the one the link has
    const data = { ...payload, d: todayISO(), g: payload.g || (showMap && on && on.data && on.data.g) || null };
    const from = isUp ? pub : null;
    try {
      const id = await saveBrief(from ? from.id : "", data);
      const kept = !!from && id === from.id;
      setPub({ id, at: new Date().toISOString(), d: data.d, ck, n: data.n }, briefPubText(kept, diff));
      setOnline({ id, found: true, data, opens: kept && on ? on.opens : 0, lastOpen: kept && on ? on.lastOpen : "", since: kept && on ? on.since : "", updatedAt: new Date().toISOString() });
    } catch (e) {
      setPubErr(e.message || "The link wasn't saved.");
    }
    setWork("");
  };
  const takeDown = async () => {
    setAsk("");
    setWork("remove");
    setPubErr("");
    try {
      await removeBrief(pub.id);
      setPub(null, "Investor brief: the link was removed, it no longer opens");
      setOnline(null);
    } catch (e) {
      setPubErr(e.message || "The link wasn't removed.");
    }
    setWork("");
  };
  const [flipOk, setFlipOk] = useState(false);
  useEffect(() => {
    let gone = false;
    flipSiteReady().then((ok) => !gone && setFlipOk(ok));
    return () => {
      gone = true;
    };
  }, []);
  const shortUrl = isUp ? (flipOk ? `${FLIP_SITE}?b=${pub.id}` : `${briefPage()}?b=${pub.id}`) : "";
  // without a Google sign-in, or when n8n can't save it, the long link (everything in it) still works
  const longOk = hasText && !missing.length && !!pick && !!link;
  const shareLink = shortUrl || (longOk && (!canSave || pubErr) ? link : "");
  const ready = !!shareLink && !busy;
  const pdfReady = longOk && !busy;
  const logged = useRef(false);
  const shared = (how) => {
    if (logged.current) return;
    logged.current = true;
    onLog && onLog(`Investor brief ${how}`);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      shared("link copied");
    } catch (e) {
      window.prompt("Copy the link", shareLink);
    }
  };
  // the WhatsApp message: what the deal is, in a few lines, then the short link. v150: the figures of the version the
  // link shows (the numbers here may have moved on); when that isn't known, no figures
  const totalOf = (x) => x.buy + x.rehab + x.hold + (showSell ? x.sell : 0);
  const total = totalOf(nums);
  const shown = !shortUrl || same ? payload : on && on.found && on.data ? on.data : null;
  const waText = [
    `*${(shown ? shown.t : b.title) || "הזדמנות השקעה"}*`,
    shown ? `${shown.a}${shown.c ? ", " + shown.c : ""}` : `${street}${city ? ", " + city : ""}`,
    shown && shown.n ? `סך העלויות הצפויות ${fmt(briefTotal(shown.n))} · מחיר מכירה צפוי ${fmt(shown.n.v)}${shown.n.m ? ` · ${shown.n.m === 1 ? "כחודש" : `כ-${shown.n.m} חודשים`}` : ""}` : "",
    shareLink,
  ]
    .filter(Boolean)
    .join("\n");
  const saveContact = (v) => {
    set("contact", v);
    try {
      localStorage.setItem(BRIEF_CONTACT_KEY, v);
    } catch (e) {}
  };
  const close = () => {
    if (touched.current && isUp && !same && onNote) onNote(`The link investors have still shows the version of ${fmtDate(asOf)}. To change it: Investor brief, Update the link`);
    onClose();
  };
  const numRows = [
    ["Purchase, with closing costs", (x) => fmt(x.buy)],
    [first.pm || (two && later.pm) ? "Rehab, with project management" : "Rehab", (x) => fmt(x.rehab)],
    ["Holding and financing", (x) => fmt(x.hold)],
    ["Selling costs", (x) => fmt(x.sell), "showSell"],
    ["Total costs", (x) => fmt(totalOf(x)), "total"],
    ["Expected sale price (ARV)", (x) => fmt(x.sale)],
    ["How long the deal takes", (x) => (x.months ? `${x.months} month${x.months === 1 ? "" : "s"}` : "—")],
  ];
  const sets = two
    ? [
        ["uw", "Original estimate", "Flip analysis", first],
        ["fc", "Forecast now", fc.name || "today's numbers", later],
      ]
    : [["uw", "", "", first]];
  const spin = <span className="ib-spin" />;
  const st = busy ? (
    <React.Fragment>{spin} Claude is writing the text in Hebrew…</React.Fragment>
  ) : work ? (
    <React.Fragment>
      {spin} {work === "remove" ? "Removing the link…" : isUp ? "Updating the link…" : "Creating the link…"}
    </React.Fragment>
  ) : !hasText ? (
    apiKey ? "No text yet." : "Write the headline and the text below, then create the link."
  ) : missing.length && !isUp ? (
    <span className="ib-st bad">Can't be sent yet: {listAnd(missing)} missing</span>
  ) : !pick && !(isUp && same) ? (
    <span className="ib-st warn">Choose which numbers investors see, below</span>
  ) : !canSave ? (
    "Connect Google for a short link; the long link works meanwhile."
  ) : isUp ? (
    same ? (
      <span className="ib-st ok">Online, as of {fmtDate(asOf)}</span>
    ) : on && on.busy ? (
      <React.Fragment>{spin} Checking what the link shows…</React.Fragment>
    ) : (
      <span className="ib-st warn">Online, but not the version here</span>
    )
  ) : (
    <span className="ib-st">Not online: nobody can see it until you create the link</span>
  );
  const Flag = ({ k }) =>
    (flags[k] || []).map((x, i) => (
      <span className="ib-flag" key={i}>
        <Icon name="alert" size={13} />{" "}
        <span>
          {x.why} {x.what && <bdi dir="rtl">“{x.what}”</bdi>}{" "}
          {x.mk && x.i != null && (
            <button
              type="button"
              className="link-btn"
              onClick={(e) => {
                e.preventDefault();
                set("points", (b.points || []).filter((_, j) => j !== x.i));
              }}
            >
              Take this point out
            </button>
          )}
        </span>
      </span>
    ));
  return (
    <Modal kicker="Flip analysis" title="Investor brief" width={1060} onClose={close}>
      <div className="ib-bar">
        <span className="ib-bar-st" role="status">
          {st}
        </span>
        {canSave && (!isUp || !same) && (
          <button className="ib-btn ib-main" onClick={publish} disabled={!canPublish || !!(on && on.busy)} data-act="brief-publish">
            <Icon name="link" size={14} /> {isUp ? "Update the link" : "Create the link"}
          </button>
        )}
        <a className={"ib-btn" + (isUp && same ? " ib-main" : "") + (ready ? "" : " dis")} href={ready ? `https://wa.me/?text=${encodeURIComponent(waText)}` : undefined} target="_blank" rel="noopener noreferrer" onClick={() => ready && shared("sent on WhatsApp")}>
          <Icon name="chat" size={14} /> WhatsApp
        </a>
        <button className="ib-btn" onClick={copy} disabled={!ready}>
          <Icon name={copied ? "check" : "copy"} size={14} /> {copied ? "Copied" : "Copy link"}
        </button>
        <a className={"ib-btn" + (pdfReady ? "" : " dis")} href={pdfReady ? link : undefined} target="_blank" rel="noopener noreferrer" title="The page as it is here now, to look at or save as a PDF. It doesn't change the link investors have." onClick={() => pdfReady && shared("opened")}>
          <Icon name="print" size={14} /> Open · save PDF
        </a>
        <button className="ib-btn ib-x" onClick={close} aria-label="Close" title="Close">
          <Icon name="x" size={15} />
        </button>
      </div>
      <div className="ib">
        <div className="ib-form">
          {missing.length > 0 && (
            <div className="rs-warn ib-miss">
              <Icon name="alert" size={14} />
              <span>
                An investor would see zeros: {listAnd(missing)} {missing.length === 1 ? "isn't" : "aren't"} in the Flip analysis yet.{" "}
                {onGoNumbers && (
                  <button className="link-btn" onClick={onGoNumbers}>
                    Flip analysis
                  </button>
                )}
              </span>
            </div>
          )}
          {(isUp || down || pubErr) && (
            <div className={"ib-sec ib-link" + (isUp && !same && !(on && on.busy) ? " old" : "")}>
              <div className="ib-sec-h">
                <b>The link investors have</b>
                {isUp && canSave && removeBrief && (
                  <button className="link-btn ib-rm" onClick={() => setAsk("remove")} disabled={!!work}>
                    Remove the link
                  </button>
                )}
              </div>
              {down && <p>It was taken down and no longer opens. You can create a new one.</p>}
              {isUp && (
                <React.Fragment>
                  <a className="ib-url" href={shortUrl} target="_blank" rel="noopener noreferrer">
                    {shortUrl.replace(/^https:\/\//, "")}
                  </a>
                  <p>
                    {asOf ? `Shows the version of ${fmtDate(asOf)}.` : ""} {on && on.busy ? "Checking what it shows…" : on && on.err ? "Couldn't check with n8n what it shows." : on && on.found ? briefOpens(on) : ""}
                  </p>
                  {!same && diff && diff.length > 0 && (
                    <div className="ib-diff">
                      <b>What's different here now</b>
                      <table>
                        <tbody>
                          {diff
                            .filter((x) => x.was !== undefined)
                            .map((x) => (
                              <tr key={x.l}>
                                <th scope="row">{x.l}</th>
                                <td>{x.was}</td>
                                <td>{x.now}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                      {diffText && <p>{diff.some((x) => x.was !== undefined) ? `Also: ${diffText}` : diffText[0].toUpperCase() + diffText.slice(1)}.</p>}
                    </div>
                  )}
                  {!same && !diff && !(on && on.busy) && <p>The brief here has changed since.</p>}
                  {!same && !(on && on.busy) && <p className="ib-mut">It stays as it is until you press Update the link.</p>}
                </React.Fragment>
              )}
              {pubErr && (
                <div className="tk-err">
                  {pubErr}
                  {!isUp && longOk ? " The long link works meanwhile." : ""}
                </div>
              )}
            </div>
          )}
          <p className="ib-hint">A one-page brief in Hebrew for investors: a link that opens on a phone, and a PDF of the same page. The numbers are {two ? "the original estimate's or the forecast's, as you choose below" : "the Flip analysis's as they are now"}. Nothing here reaches an investor until you create or update the link.</p>
          {!rs && (
            <div className="rs-warn">
              <Icon name="alert" size={14} /> No web research for this address yet, so there's no neighborhood overview to write from.{" "}
              {onGoResearch && (
                <button className="link-btn" onClick={onGoResearch}>
                  Property data › Web research
                </button>
              )}
            </div>
          )}
          <div className="ib-sec">
            <div className="ib-sec-h">
              <b>The text (Hebrew)</b>
              {apiKey ? (
                <span className="ib-wr">
                  {b.prev && !busy && (
                    <button className="link-btn" onClick={putBack} title="The text that was here before the last change of version. Press again to come back to this one">
                      Put back the previous text
                    </button>
                  )}
                  <button style={btnPrimary()} onClick={() => (edited ? setAsk("write") : write())} disabled={busy}>
                    <Icon name="edit" size={14} /> {busy ? "Claude is writing…" : hasText ? "Write it again with Claude" : "Write it with Claude"}
                  </button>
                </span>
              ) : (
                <span className="ib-mut">Add the Claude API key in Settings to have it written; or write it here.</span>
              )}
            </div>
            {err && <div className="tk-err">{err}</div>}
            {nFlags > 0 && !busy && <div className="ib-mut ib-flagn">{nFlags === 1 ? "One thing" : `${nFlags} things`} to look at before sending, marked below. Nothing is taken out by itself.</div>}
            <label className="ib-f">
              <span>Headline</span>
              <input dir="rtl" value={b.title || ""} onChange={(e) => set("title", e.target.value)} placeholder="בית לשיפוץ ב…" disabled={busy} />
              <Flag k="title" />
            </label>
            <label className="ib-f">
              <span>Why the location</span>
              <textarea dir="rtl" rows={4} value={b.intro || ""} onChange={(e) => set("intro", e.target.value)} disabled={busy} />
              <Flag k="intro" />
            </label>
            <label className="ib-f">
              <span>Points (one per line)</span>
              <textarea dir="rtl" rows={4} value={(b.points || []).join("\n")} onChange={(e) => set("points", e.target.value.split("\n"))} disabled={busy} />
              <Flag k="points" />
            </label>
          </div>
          <div className="ib-sec">
            <div className="ib-sec-h">
              <b>The house</b>
            </div>
            <div className="ib-facts">
              {[
                ["beds", "Bedrooms"],
                ["baths", "Bathrooms"],
                ["sqft", "Sq ft"],
                ["year", "Year built"],
              ].map(([k, l]) => (
                <label className="ib-f" key={k}>
                  <span>{l}</span>
                  <input inputMode="decimal" value={facts[k] || ""} onChange={(e) => setFact(k, e.target.value)} />
                </label>
              ))}
              {(flags.baths || []).length > 0 && (
                <div className="ib-all">
                  <Flag k="baths" />
                </div>
              )}
              {[
                ["basementHe", "Basement", rsFact(auto.basement)],
                ["parkingHe", "Parking", rsFact(auto.parking)],
              ].map(([k, l, en]) => (
                <label className="ib-f ib-wide" key={k}>
                  <span>{l}</span>
                  <input dir="rtl" value={b[k] || ""} onChange={(e) => set(k, e.target.value)} disabled={busy} placeholder="לא מופיע בעמוד" />
                  {!b[k] && en && <em className="ib-en">What's known: {en}</em>}
                  <Flag k={k} />
                </label>
              ))}
            </div>
          </div>
          <div className="ib-sec">
            <div className="ib-sec-h">
              <b>The numbers</b>
              {!two && <span className="ib-mut">from the Flip analysis</span>}
            </div>
            {/* v154: bought already: the estimate it was bought on next to the forecast, and one of them goes out */}
            {two && !pick && (
              <div className="rs-warn">
                <Icon name="alert" size={14} /> <span>The forecast isn't the estimate this deal was bought on. Choose which numbers investors see.</span>
              </div>
            )}
            <div className={two ? "ib-nums two" : "ib-nums"} role={two ? "radiogroup" : undefined} aria-label={two ? "Which numbers investors see" : undefined}>
              {two && (
                <div className="ib-num ib-num-h">
                  <span>Investors see</span>
                  {sets.map(([k, l, from]) => (
                    <label key={k} className={pick === k ? "on" : ""}>
                      <span>
                        <input type="radio" name="ib-nums" checked={pick === k} onChange={() => set("nums", k)} /> {l}
                      </span>
                      <em>{from}</em>
                    </label>
                  ))}
                </div>
              )}
              {numRows.map(([l, v, opt]) => (
                <div className={"ib-num" + (opt === "showSell" && !showSell ? " off" : "") + (opt === "total" ? " ib-total" : "")} key={l}>
                  {opt === "showSell" ? (
                    <label className="ib-chk">
                      <input type="checkbox" checked={showSell} onChange={(e) => set("showSell", e.target.checked)} /> {l}
                    </label>
                  ) : (
                    <span>{l}</span>
                  )}
                  {sets.map(([k, , , x]) => (
                    <b key={k} className={two && pick && pick !== k ? "no" : undefined}>
                      {v(x)}
                    </b>
                  ))}
                </div>
              ))}
            </div>
            {showSell ? null : <div className="ib-mut ib-note">Without the selling costs, sale price less the other costs reads higher than the deal's profit.</div>}
          </div>
          <div className="ib-sec">
            <div className="ib-sec-h">
              <b>On the page</b>
            </div>
            <label className="ib-chk">
              <input type="checkbox" checked={showMarket} disabled={!hasMarket} onChange={(e) => set("showMarket", e.target.checked)} /> The area's market numbers{hasMarket ? ` (${[mk.area, rsMonth(mk.asOf)].filter(Boolean).join(", ")})` : " (none in the research)"}
            </label>
            <label className="ib-chk">
              <input type="checkbox" checked={showMap} onChange={(e) => set("showMap", e.target.checked)} /> A map of the location
            </label>
            <label className="ib-f">
              <span>Contact line</span>
              <input value={contact} onChange={(e) => saveContact(e.target.value)} />
            </label>
          </div>
        </div>
        <div className="ib-prev">
          <div className="ib-prev-h">Preview of what's here now</div>
          {link ? <iframe title="Investor brief preview" src={link} className="ib-frame" /> : <div className="ib-frame ib-frame-ph">Preparing…</div>}
        </div>
      </div>
      {ask === "write" && (
        <AskWindow kicker="Investor brief" title="Write it again with Claude?" onClose={() => setAsk("")} actions={[["Write it again", write, "main"]]}>
          <p>
            Claude writes the headline, the text and the points again, in place of the ones here. {b.ai ? "They were changed by hand since Claude wrote them." : "They may have been changed by hand."} “Put back the previous text” brings them back.
          </p>
        </AskWindow>
      )}
      {ask === "remove" && (
        <AskWindow kicker="Investor brief" title="Remove the link?" onClose={() => setAsk("")} actions={[["Remove the link", takeDown, "danger"]]}>
          <p>Whoever has it will see that the page isn't available. It can't be brought back; you can create a new link, with a new address, whenever you want.</p>
          <p className="ib-mut">The brief itself stays with the deal.</p>
        </AskWindow>
      )}
    </Modal>
  );
}
