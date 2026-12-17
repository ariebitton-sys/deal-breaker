// ============================================================================
// v132 — Comps: the similar houses that sold, kept with the deal as the record behind its ARV (Deal analysis ›
// Comps), and what the deal email said about a house the daily deal search added (the Overview's card).
// ============================================================================

// ---------- Comps ----------
// mgmt.comps: [{ id, address, price, date, sqft, beds, baths, year, url, note, src }]. date is YYYY-MM-DD, or YYYY-MM
// when only the month is known; src "web" is one the daily deal search found online. The files (a CMA, MLS sheets,
// screenshots) are the deal's documents of the kind Comps, so they also show in Documents › Comps.
const cmpDate = (d) => (/^\d{4}-\d{2}$/.test(d || "") ? `${d.slice(5)}/${d.slice(0, 4)}` : fmtDate(d));
const cmpUrl = (c) => (/^https?:\/\//i.test(c.url || "") ? c.url : c.address ? `https://www.zillow.com/homes/${encodeURIComponent(c.address)}_rb/` : "");
const cmpFiles = (mgmt) => (mgmt.docs || []).filter((d) => docFolderOf(d.kind) === "comps");
const cmpCount = (mgmt) => (mgmt.comps || []).length + cmpFiles(mgmt).length;
// the average sale per square foot, and what it makes this house at its size
function cmpStats(comps, sqft) {
  const per = (comps || []).filter((c) => num(c.price) > 0 && num(c.sqft) > 0).map((c) => num(c.price) / num(c.sqft));
  if (!per.length) return null;
  const avg = per.reduce((a, b) => a + b, 0) / per.length;
  return { n: per.length, avg, lo: Math.min(...per), hi: Math.max(...per), value: num(sqft) > 0 ? Math.round((avg * num(sqft)) / 1000) * 1000 : null };
}
const CMP_BLANK = { address: "", price: 0, date: "", sqft: 0, beds: 0, baths: 0, year: 0, url: "", note: "" };

function CompForm({ start, onSave, onCancel }) {
  const [f, setF] = useState({ ...CMP_BLANK, ...start });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const month = /^\d{4}-\d{2}$/.test(f.date || "");
  const ok = f.address.trim() && num(f.price) > 0;
  const save = () => {
    if (!ok) return;
    const url = f.url.trim();
    onSave({ ...f, address: f.address.trim(), note: f.note.trim(), url: url && !/^https?:\/\//i.test(url) ? "https://" + url : url });
  };
  return (
    <div className="cmp-form" onKeyDown={(e) => (e.key === "Escape" ? onCancel() : e.key === "Enter" && e.target.tagName === "INPUT" ? save() : null)}>
      <div className="cmp-form-g">
        <TextIn label="Address" value={f.address} onChange={set("address")} placeholder="Street, city, state, zip" autoFocus style={{ gridColumn: "span 2" }} />
        <Field label="Sold price" value={num(f.price)} onChange={set("price")} prefix="$" step={1000} />
        <TextIn label="Sold on" type="date" value={month ? "" : f.date} onChange={set("date")} hint={month ? `${cmpDate(f.date)}, day not known` : undefined} />
        <Field label="Square feet" value={num(f.sqft)} onChange={set("sqft")} step={50} />
        <Field label="Beds" value={num(f.beds)} onChange={set("beds")} />
        <Field label="Baths" value={num(f.baths)} onChange={set("baths")} step={0.5} />
        <Field label="Year built" value={num(f.year)} onChange={set("year")} />
        <TextIn label="Link" value={f.url} onChange={set("url")} placeholder="Zillow, Redfin or MLS page" style={{ gridColumn: "span 2" }} />
        <TextIn label="Notes" value={f.note} onChange={set("note")} placeholder="Renovated, same street, bigger lot" style={{ gridColumn: "span 2" }} />
      </div>
      <div className="cmp-form-a">
        {!ok && <span>Add the address and the sold price.</span>}
        <button style={btnGhost()} onClick={onCancel}>
          Cancel
        </button>
        <button style={btnPrimary()} onClick={save} disabled={!ok}>
          Save
        </button>
      </div>
    </div>
  );
}

function CompsScreen({ mgmt, upd, sqft, arv, onUploadDoc, openAttachment, connected, uploading }) {
  const [edit, setEdit] = useState(null); // "new" or a comp's id
  const [drag, setDrag] = useState(false);
  const [link, setLink] = useState(null); // { name, url } while adding
  const fileRef = useRef(null);
  const comps = mgmt.comps || [];
  const files = cmpFiles(mgmt);
  const st = cmpStats(comps, sqft);
  const gap = st && st.value && num(arv) > 0 ? (num(arv) - st.value) / st.value : null;
  const sorted = comps.slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const take = async (list) => {
    if (!connected || uploading) return;
    for (const f of Array.from(list || [])) await onUploadDoc(f, "Comps");
  };
  const saveComp = (c) => {
    upd("comps", edit === "new" ? [...comps, { ...c, id: uid() }] : comps.map((x) => (x.id === edit ? { ...x, ...c } : x)));
    setEdit(null);
  };
  const removeComp = (c) => {
    if (confirm(`Remove ${c.address} from the comps?`)) upd("comps", comps.filter((x) => x.id !== c.id));
  };
  const move = (f, k) => upd("docs", (mgmt.docs || []).map((d) => (d.id === f.id && docFolderOf(d.kind) !== k ? { ...d, kind: docFolder(k).kind } : d)));
  const addLink = () => {
    const raw = link.url.trim();
    if (!raw) return;
    const url = /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
    upd("docs", [...(mgmt.docs || []), { id: uid(), type: "link", url, name: link.name.trim() || url.replace(/^https?:\/\//, "").slice(0, 40), date: todayISO(), kind: "Comps" }]);
    setLink(null);
  };
  const tile = (look, icon, label, value, hint, tone) => (
    <div className={"kpi-tile t-" + look} role="listitem">
      <span className="kpi-ico">
        <Icon name={icon} size={18} stroke={2} />
      </span>
      <span className="kpi-k">{label}</span>
      <span className="kpi-v">{value}</span>
      {hint && <span className={"kpi-h" + (tone ? " " + tone : "")}>{hint}</span>}
    </div>
  );
  return (
    <div className="cmp">
      <ProjHead
        icon="trend"
        tone="teal"
        title="Comps"
        sub="Similar houses that sold, and the files behind them. They stay with the deal as the record of where its ARV came from."
        right={
          <div className="dsc-acts">
            <button style={btnGhost()} onClick={() => setLink({ name: "", url: "" })}>
              <Icon name="link" size={14} /> Add link
            </button>
            <button style={btnPrimary()} onClick={() => setEdit("new")}>
              <Icon name="plus" size={14} /> Add a sold house
            </button>
          </div>
        }
      />
      {st && (
        <div className="kpi-strip n3" role="list">
          {tile("teal", "trend", "Average sale per sq ft", fmt(st.avg), st.n === 1 ? "from 1 house" : `${st.n} houses, ${fmt(st.lo)} to ${fmt(st.hi)}`)}
          {tile("blue", "home", "This house at that rate", st.value ? fmt(st.value) : "—", st.value ? `${num(sqft).toLocaleString("en-US")} sq ft, a rough guide` : "add its square feet")}
          {tile(
            "violet",
            "calc",
            "ARV in Flip analysis",
            num(arv) > 0 ? fmt(num(arv)) : "—",
            gap == null ? "" : Math.abs(gap) < 0.005 ? "same as the comps" : `${Math.max(1, Math.round(Math.abs(gap) * 100))}% ${gap > 0 ? "above" : "below"} the comps`,
            gap != null && gap > 0.05 ? "warn" : "",
          )}
        </div>
      )}
      <section
        className={"xd-drop cmp-drop no-print" + (drag ? " drag" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          take(e.dataTransfer && e.dataTransfer.files);
        }}
      >
        <div className="xd-drop-main">
          <span className="xd-drop-ic">
            <Icon name="download" size={18} />
          </span>
          <div className="xd-drop-txt">
            <b>{uploading ? "Uploading…" : "Drop comps files here"}</b>
            <span>
              {connected ? (
                <>
                  A CMA, MLS sheets or screenshots: PDF, photos or Excel.{" "}
                  <button className="link-btn" disabled={uploading} onClick={() => fileRef.current && fileRef.current.click()}>
                    Choose files
                  </button>
                </>
              ) : (
                "Connect Google Drive to upload files."
              )}
            </span>
          </div>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
            style={{ display: "none" }}
            aria-label="Choose comps files"
            onChange={async (e) => {
              const list = Array.from(e.target.files || []);
              e.target.value = "";
              await take(list);
            }}
          />
        </div>
      </section>
      {link && (
        <section className="dcard dsc-link">
          <TextIn label="Link" value={link.url} onChange={(v) => setLink({ ...link, url: v })} placeholder="Zillow search, MLS share or Drive link" autoFocus />
          <TextIn label="Name" value={link.name} onChange={(v) => setLink({ ...link, name: v })} placeholder="MLS comps, 5 houses" onKeyDown={(e) => e.key === "Enter" && addLink()} />
          <div className="dsc-link-acts">
            <button style={btnGhost()} onClick={() => setLink(null)}>
              Cancel
            </button>
            <button style={btnPrimary()} onClick={addLink}>
              Add link
            </button>
          </div>
        </section>
      )}
      <section className="dcard cmp-houses">
        <div className="dcard-h">
          <Icon name="home" size={18} />
          Sold houses
          {comps.length > 0 && <span className="dcard-r">{comps.length === 1 ? "1 house" : `${comps.length} houses`}</span>}
        </div>
        {edit === "new" && <CompForm start={{}} onSave={saveComp} onCancel={() => setEdit(null)} />}
        {comps.length === 0 && edit !== "new" && <div className="dcard-empty">No sold houses yet. Add each one with its price, date and size, or just upload the files above.</div>}
        {comps.length > 0 && (
          <div className="dt-wrap flush">
            <table className="dt cmp-t">
              <thead>
                <tr>
                  <th>House</th>
                  <th className="num">Sold price</th>
                  <th className="num">Sold on</th>
                  <th className="num">Sq ft</th>
                  <th className="num">Per sq ft</th>
                  <th className="num">Beds / baths</th>
                  <th className="num">Built</th>
                  <th aria-label="Edit or remove" />
                </tr>
              </thead>
              <tbody>
                {sorted.map((c) =>
                  edit === c.id ? (
                    <tr key={c.id}>
                      <td colSpan={8} className="cmp-edit">
                        <CompForm start={c} onSave={saveComp} onCancel={() => setEdit(null)} />
                      </td>
                    </tr>
                  ) : (
                    <tr key={c.id} data-comp={c.id}>
                      <td>
                        <a href={cmpUrl(c)} target="_blank" rel="noopener noreferrer">
                          {c.address}
                        </a>
                        {(c.src === "web" || c.note) && (
                          <div className="cmp-sub">
                            {c.src === "web" && (
                              <span className="cmp-web" title="The daily deal search found this sale online. Check it before you rely on it.">
                                Found online
                              </span>
                            )}
                            {c.note && <span dir="auto">{c.note}</span>}
                          </div>
                        )}
                      </td>
                      <td className="num">
                        <b>{fmt(num(c.price))}</b>
                      </td>
                      <td className="num">{c.date ? cmpDate(c.date) : "—"}</td>
                      <td className="num">{num(c.sqft) > 0 ? num(c.sqft).toLocaleString("en-US") : "—"}</td>
                      <td className="num">{num(c.price) > 0 && num(c.sqft) > 0 ? fmt(num(c.price) / num(c.sqft)) : "—"}</td>
                      <td className="num">{num(c.beds) || num(c.baths) ? `${num(c.beds) || "—"} / ${num(c.baths) || "—"}` : "—"}</td>
                      <td className="num">{num(c.year) || "—"}</td>
                      <td className="num cmp-acts">
                        <button onClick={() => setEdit(c.id)} aria-label={`Edit ${c.address}`} title="Edit">
                          <Icon name="edit" size={15} />
                        </button>
                        <button onClick={() => removeComp(c)} aria-label={`Remove ${c.address}`} title="Remove">
                          <Icon name="trash" size={15} />
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {files.length > 0 && (
        <section className="dcard cmp-files">
          <div className="dcard-h">
            <Icon name="folder" size={18} />
            Files and links
            <span className="dcard-r">Also in Documents</span>
          </div>
          <div className="dgrid">
            {files.map((f) => (
              <DocTile key={f.id} f={{ ...f, folder: "comps", own: true }} onOpen={openAttachment} onMove={move} onRemove={(x) => upd("docs", (mgmt.docs || []).filter((d) => d.id !== x.id))} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- what the deal email said ----------
// mgmt.found is written once, by Kappa's n8n workflow "Kappa · Indianapolis flip deals daily email", when it adds a
// house from the wholesalers' emails: the facts that have no field of their own in the app. Shown as it was; the
// deal's numbers are the ones in Flip analysis.
const FOUND_ARV = { ok: "Supported by the sales", few: "Supported, few sales", high: "A little optimistic", over: "Above the market" };
function FoundCard({ found, onGo }) {
  const f = found || {};
  const n = (v) => num(v) > 0;
  const rows = [
    ["Asking price", n(f.ask) && fmt(num(f.ask))],
    ["Seller's ARV", n(f.arv) && fmt(num(f.arv))],
    ["ARV check", n(f.hi) ? `${FOUND_ARV[f.check] || "Checked"}: ${fmt(num(f.lo))} to ${fmt(num(f.hi))}, ${num(f.sales)} sales` : "Not enough sales to check it"],
    ["Online estimate", n(f.estimate) && fmt(num(f.estimate))],
    ["Beds / baths", (n(f.beds) || n(f.baths)) && `${num(f.beds) || "—"} / ${num(f.baths) || "—"}`],
    ["Days on market in the zip", n(f.dom) && `${num(f.dom)}${n(f.domArea) ? `, area median ${num(f.domArea)}` : ""}`],
    ["Seller's rehab estimate", n(f.rehab) && `${fmt(num(f.rehab))}, not entered in the analysis`],
    ["Rent", n(f.rent) && `${fmt(num(f.rent))} a month`],
    ["Offers due", f.due && fmtDate(f.due)],
    ["Showing", f.showing],
    ["Condition", f.condition],
  ].filter((r) => r[1]);
  return (
    <section className="dcard fnd">
      <div className="dcard-h">
        <span className="dp-ico t-violet">
          <Icon name="mail" size={18} stroke={2} />
        </span>
        From the deal email
        {n(f.score) && <span className="dcard-r">Score {num(f.score)}/100</span>}
      </div>
      <div className="dcard-b">
        <p className="fnd-by">
          {f.by ? `${f.by} sent it on ${fmtDate(f.sent)}.` : `Sent on ${fmtDate(f.sent)}.`} Rehab and hold time are yours to fill in.
        </p>
        <dl className="fnd-g">
          {rows.map(([l, v]) => (
            <div key={l} className={l === "Condition" ? "wide" : undefined}>
              <dt>{l}</dt>
              <dd dir="auto">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="fnd-a">
          {f.mail && (
            <a href={f.mail} target="_blank" rel="noopener noreferrer">
              <Icon name="mail" size={13} /> The email
            </a>
          )}
          {f.page && (
            <a href={f.page} target="_blank" rel="noopener noreferrer">
              <Icon name="link" size={13} /> Seller's page
            </a>
          )}
          <button className="link-btn" onClick={() => onGo("comps")}>
            <Icon name="trend" size={13} /> Comps
          </button>
          <button className="link-btn" onClick={() => onGo("underwrite")}>
            <Icon name="calc" size={13} /> Flip analysis
          </button>
        </div>
      </div>
    </section>
  );
}
