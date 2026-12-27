// ============================================================================
// v51 — Expense search across every project: what did we pay for it before?
// Reads each deal's ledger from Drive once per file version (kept in the browser).
// ============================================================================

const LEDGER_INDEX_KEY = "kappa_ledger_index_v1";
const readLedgerIndex = () => {
  try {
    const o = JSON.parse(localStorage.getItem(LEDGER_INDEX_KEY) || "{}");
    return o && typeof o === "object" ? o : {};
  } catch (e) {
    return {};
  }
};
const writeLedgerIndex = (idx) => {
  try {
    localStorage.setItem(LEDGER_INDEX_KEY, JSON.stringify(idx));
  } catch (e) {} // full storage: the index still works for this session
};
// one deal's ledger, compact: [id, label, category, amount, date, tag, items | null, file count, 1 when not paid yet
// (v153), invoice number (v153)]. v: entries from before are read again
const LOG_INDEX_MAX = 500;
const LEDGER_INDEX_V = 3; // v157: the loans, for the lender's and the investors' contact pages
const ledgerIndexEntry = (d, mt, fallbackName) => ({
  v: LEDGER_INDEX_V,
  mt,
  ad: d.address || String(fallbackName || "").replace(/\.json$/i, ""),
  st: inferStage(d),
  e: (d.actuals || []).map((a) => [
    a.id,
    String(a.label || ""),
    a.cat || "Other",
    parseFloat(a.amount) || 0,
    a.date || "",
    a.tag || "",
    Array.isArray(a.items) && a.items.length ? a.items.map((it) => [String(it.label || ""), Number(it.amount) || 0]) : null,
    (a.files || []).length,
    a.unpaid ? 1 : 0,
    String(a.inv || ""),
  ]),
  // v78: the people on the deal, for Contacts
  c: ((d.mgmt && d.mgmt.contacts) || []).filter((x) => x && (x.name || x.company)).map((x) => [x.role || "", x.name || "", x.company || "", x.phone || "", x.email || "", x.dirId || "", Array.isArray(x.roles) && x.roles.length > 1 ? x.roles : null]),
  // v83: what in the deal is with whom (lien waivers, payments, agreements, documents, invoices), for the contact screen
  k: contactLinksOf(d),
  // v87: the deal's activity log, for the Activity screen. v157: the latest 500 (it was 200, and nothing said the rest was
  // left out): gx is how many more there are
  gx: Math.max(0, ((d.mgmt && d.mgmt.log) || []).length - LOG_INDEX_MAX) || undefined,
  g: ((d.mgmt && d.mgmt.log) || []).slice(0, LOG_INDEX_MAX).map((e) => ({ id: e.id, ts: e.ts, upd: e.upd, by: e.by, text: e.text, kind: e.kind, auto: e.auto, changes: e.changes })),
});
const COST_STAGES = [
  ["all", "All stages"],
  ["active", "Active projects"],
  ["sold", "Sold Properties"],
  ["analyzing", "Properties"],
  ["dead", "Dead deals"],
];
const COST_SORTS = [
  ["date", "Newest first"],
  ["high", "Highest amount"],
  ["low", "Lowest amount"],
];
const stageOk = (st, f) => f === "all" || (f === "active" ? ["contract", "rehab", "market"].includes(st) : f === "analyzing" ? isEarly(st) : st === f);

function CostSearch({ files, index, live, busy, query, setQuery, onOpen }) {
  const [cat, setCat] = useState("all");
  const [stg, setStg] = useState("all");
  const [sort, setSort] = useState("date");
  const [limit, setLimit] = useState(150);
  const inputRef = useRef(null);
  useEffect(() => {
    if (inputRef.current) inputRef.current.focus();
  }, []);
  const toks = searchTokens(query);
  // every ledger line (or matching sub-item) across the projects
  const all = [];
  let pending = 0;
  files.forEach((f) => {
    const x = live && live.id === f.id ? live : index[f.id];
    if (!x || (x.mt !== f.modifiedTime && !(live && live.id === f.id))) pending++;
    if (!x) return;
    if (!stageOk(x.st, stg)) return;
    const street = splitAddress(x.ad)[0] || x.ad;
    x.e.forEach(([id, label, c0, amount, date, tag, items, nf, due, inv]) => {
      const c = catOf({ cat: c0, tag });
      const a = { id, label, cat: c, amount, tag, inv, items: items ? items.map(([l, v]) => ({ label: l, amount: v })) : null };
      const mt = matchEntry(a, toks);
      if (!mt.hit) return;
      const t = entryTitle(a);
      const base = { fid: f.id, street, ad: x.ad, st: x.st, id, date, cat: c, due: !!due };
      const entryHit = !toks.length || hasAll(entryHay(inv ? `${label} ${String(inv).toLowerCase()}` : label, c, amount), toks);
      if (entryHit) all.push({ ...base, key: `${f.id}:${id}`, title: t.title, detail: t.detail, amount, nItems: items ? items.length : 0, nf });
      else
        mt.items.forEach((it, k) =>
          all.push({ ...base, key: `${f.id}:${id}:${k}`, title: it.label, parent: t.title, amount: Number(it.amount) || 0, item: true }),
        );
    });
  });
  const catCount = (c) => all.filter((r) => r.cat === c).length;
  const rows = (cat === "all" ? all : all.filter((r) => r.cat === cat)).sort((a, b) =>
    sort === "high" ? b.amount - a.amount : sort === "low" ? a.amount - b.amount : String(b.date || "").localeCompare(String(a.date || "")) || b.amount - a.amount,
  );
  const amts = rows.map((r) => r.amount).filter((v) => v > 0);
  const total = rows.reduce((t, r) => t + r.amount, 0);
  const due = rows.filter((r) => r.due).reduce((t, r) => t + r.amount, 0);
  const projects = new Set(rows.map((r) => r.fid)).size;
  const presentCats = LEDGER_CATS.filter((c) => all.some((r) => r.cat === c));
  const shown = rows.slice(0, limit);
  return (
    <div className="cs">
      <DashHead title="Expense search" sub="Every ledger line in every project, sub-items included. What did we pay for it before?" />
      <div className="cs-bar">
        <div className="cs-input">
          <Icon name="search" size={17} />
          <input ref={inputRef} value={query} onChange={(e) => (setQuery(e.target.value), setLimit(150))} placeholder="e.g. water heater, roof, owner's title premium, dumpster" aria-label="Search expenses in every project" />
          {query && (
            <button onClick={() => setQuery("")} aria-label="Clear the search">
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
        <select value={stg} onChange={(e) => setStg(e.target.value)} aria-label="Projects">
          {COST_STAGES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          {COST_SORTS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      {busy && (
        <div className="cs-busy" role="status">
          <span className="spin sm" /> Reading project ledgers: {busy.done} of {busy.total}
        </div>
      )}
      <div className="lg-chips cs-chips" role="group" aria-label="Filter by category">
        <button className={"lg-chip" + (cat === "all" ? " on" : "")} onClick={() => setCat("all")} aria-pressed={cat === "all"}>
          All <em>{all.length}</em>
        </button>
        {presentCats.map((c) => (
          <button key={c} className={"lg-chip" + (cat === c ? " on" : "")} onClick={() => setCat(cat === c ? "all" : c)} aria-pressed={cat === c}>
            {catShort(c)} <em>{catCount(c)}</em>
          </button>
        ))}
      </div>
      <div className="pf-strip strip-4 cs-stats">
        <div>
          <span>Matches</span>
          <b>{rows.length}</b>
          <em>
            in {projects} {projects === 1 ? "project" : "projects"}
          </em>
        </div>
        <div>
          <span>Total</span>
          <b>{fmt(total)}</b>
          <em>{Math.abs(due) >= 0.5 ? `${fmt(due)} of it not paid yet` : toks.length ? `for “${query.trim()}”` : cat === "all" ? "every ledger line" : catShort(cat)}</em>
        </div>
        <div>
          <span>Average</span>
          <b>{amts.length ? fmt(amts.reduce((t, v) => t + v, 0) / amts.length) : "—"}</b>
          <em>per line, credits left out</em>
        </div>
        <div>
          <span>Range</span>
          <b>{amts.length ? (amts.length === 1 ? fmt(amts[0]) : `${fmt(Math.min(...amts))} – ${fmt(Math.max(...amts))}`) : "—"}</b>
          <em>lowest to highest</em>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="pf-none">
          {pending && busy ? "Still reading the ledgers…" : toks.length ? `No expense in any project matches “${query.trim()}”.` : "No expenses logged in any project yet."}
        </div>
      ) : (
        <div className="dt-wrap">
          <table className="dt cs-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Expense</th>
                <th>Project</th>
                <th>Category</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className="dt-row cs-row" tabIndex={0} onClick={() => onOpen(r.fid, r.id, r.item ? r.title : null)} onKeyDown={(e) => e.key === "Enter" && onOpen(r.fid, r.id, r.item ? r.title : null)} title={`Open in ${r.street}`}>
                  <td className="cs-date">{r.date ? fmtDate(r.date) : <span className="dt-mute">No date</span>}</td>
                  <td>
                    <div className="dt-prop cs-exp">
                      <b>
                        <Hl text={r.title} toks={toks} />
                      </b>
                      <span>
                        {r.item ? (
                          <>
                            Sub-item of <Hl text={r.parent} toks={toks} />
                          </>
                        ) : (
                          [r.detail, r.nItems ? `${r.nItems} items` : "", r.nf ? `${r.nf} file${r.nf === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")
                        )}
                        {r.due && <span className="lg-unpaid">Not paid</span>}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="cs-proj">
                      <i style={{ background: stageMeta(r.st).color }} />
                      <span>{r.street}</span>
                    </div>
                  </td>
                  <td className="cs-cat">{catShort(r.cat)}</td>
                  <td className={"num cs-amt" + (r.amount < 0 ? " pos" : "")}>{r.amount < 0 ? `−${fmt2(-r.amount)}` : fmt2(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > shown.length && (
            <button className="pf-att-more cs-more" onClick={() => setLimit(limit + 300)}>
              Showing {shown.length} of {rows.length}. Show more
            </button>
          )}
        </div>
      )}
    </div>
  );
}
