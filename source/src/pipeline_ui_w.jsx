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
// ---------- v133: where they are ----------
// Each address is placed once with the Census geocoder (OpenStreetMap when it doesn't know it) and kept in this
// browser with the dashboards' Map's (readGeo): [lat, lon], with a third value of 1 when only the street was found.
// The house itself comes from its county records when they have its point.
const CMP_MILE = 1609.344;
// straight-line miles between two points
function cmpMiles(a, b) {
  if (!a || !b) return null;
  const r = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
const cmpMi = (d) => (d < 0.1 ? "under 0.1 mi" : `${d < 10 ? d.toFixed(1) : Math.round(d)} mi`);
// a comp typed with the street only is looked for in this house's city
const cmpWhere = (addr, home) => {
  const a = String(addr || "").trim();
  if (!/^\d+\S*\s+\S/.test(a)) return "";
  const city = splitAddress(String(home || "").trim())[1].replace(/\s*\b\d{5}(-\d{4})?\s*$/, "").trim();
  return a.includes(",") || !city ? a : `${a}, ${city}`;
};
const cmpTried = new Set(); // not found in this session: not asked again until the app is opened again
function useCompPlaces(list) {
  const [geo, setGeo] = useState(readGeo);
  const [busy, setBusy] = useState(0);
  const todoKey = list.join("|");
  useEffect(() => {
    let stop = false;
    const todo = [...new Set(list)].filter((a) => a && !Array.isArray(readGeo()[a]) && !cmpTried.has(a));
    setBusy(todo.length);
    if (!todo.length) return;
    const timer = setTimeout(async () => {
      for (const a of todo) {
        if (stop) return;
        let at = null;
        try {
          const r = await utilGeocode(a, []);
          const no = a.match(/^\d+/)[0];
          if (r && r.lat) at = r.source === "OpenStreetMap" && !new RegExp(`(^|\\D)${no}(\\D|$)`).test(r.matched) ? [r.lat, r.lon, 1] : [r.lat, r.lon];
        } catch (e) {}
        if (at) writeGeo({ ...readGeo(), [a]: at });
        else cmpTried.add(a);
        if (!stop) {
          setGeo(readGeo());
          setBusy((n) => Math.max(0, n - 1));
        }
      }
    }, 500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [todoKey]);
  return { at: (a) => (a && Array.isArray(geo[a]) ? geo[a] : null), busy };
}
// Labels that don't cover each other (houses on one street are a few pixels apart): each takes the nearest free spot
// around its point, the first ones first. items: [{ x, y, w }] in pixels; returns each label's center from its point
// and whether it moved away far enough to need a line back to it. size: the map's, so no label leaves it or covers the
// zoom buttons or the credit line at the bottom.
const CMP_PIN_H = 24;
function cmpSpread(items, size) {
  const taken = size ? [{ x: 26, y: 42, w: 36, h: 68 }] : [];
  const inside = (b) => !size || (b.x - b.w / 2 >= 4 && b.x + b.w / 2 <= size.x - 4 && b.y - b.h / 2 >= 4 && b.y + b.h / 2 <= size.y - 20);
  const hit = (a, b, pad) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + pad && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + pad;
  return items.map((it) => {
    let best = null;
    for (const d of [22, 50, 78, 106, 134, 162]) {
      for (const deg of [90, 0, 180, 270, 45, 135, 315, 225]) {
        const r = (deg * Math.PI) / 180;
        const dx = Math.round(Math.cos(r) * (d + it.w / 2 - 8)),
          dy = Math.round(-Math.sin(r) * d);
        const box = { x: it.x + dx, y: it.y + dy, w: it.w, h: CMP_PIN_H };
        if (!best) best = { box, dx, dy, line: false };
        if (inside({ x: it.x, y: it.y, w: 1, h: 1 }) && !inside(box)) continue;
        if (taken.some((t) => hit(box, t, 3)) || items.some((o) => hit(box, { x: o.x, y: o.y, w: 12, h: 12 }, 1))) continue;
        taken.push(box);
        return { dx, dy, line: d > 22 };
      }
    }
    taken.push(best.box);
    return { dx: best.dx, dy: best.dy, line: false };
  });
}
// rows: the comps in the table's order, each { c, n, at, mi }; the pins carry the table's numbers
function CompsMap({ home, homeAt, rows, busy, missing }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [err, setErr] = useState("");
  const placed = rows.filter((r) => r.at);
  const key = JSON.stringify([home, homeAt, placed.map((r) => [r.n, r.at, r.c.address, r.c.price, r.c.date, r.c.sqft, r.c.url])]);
  useEffect(() => {
    let alive = true;
    loadLeaflet()
      .then((L) => {
        if (!alive || !box.current) return;
        if (!mapRef.current) {
          mapRef.current = L.map(box.current, { scrollWheelZoom: false });
          L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(mapRef.current);
          mapRef.current._dbLayer = L.layerGroup().addTo(mapRef.current);
        }
        const map = mapRef.current;
        const layer = map._dbLayer;
        layer.clearLayers();
        const pts = [];
        const pins = [];
        // everything typed goes in as text
        const el = (tag, text, cls) => {
          const x = document.createElement(tag);
          if (cls) x.className = cls;
          x.textContent = text;
          return x;
        };
        const pin = (at, label, cls, title, lines, href, top) => {
          const p = [at[0], at[1]];
          const body = el("div", "", "map-pop");
          if (href) {
            const a = el("a", title);
            a.href = href;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            body.appendChild(a);
          } else body.appendChild(el("b", title));
          lines.filter(Boolean).forEach((t) => body.appendChild(el("span", t)));
          L.circleMarker(p, { radius: 6, color: "#fff", weight: 2, fillColor: top ? "#0B1F3A" : "#0F766E", fillOpacity: 1 }).bindPopup(body).addTo(layer);
          const mk = L.marker(p, { icon: L.divIcon({ className: "cmp-pin " + cls, html: label, iconSize: null }), title, alt: title, riseOnHover: true, zIndexOffset: top ? 1000 : 0 }).bindPopup(body).addTo(layer);
          pins.push({ p, mk, color: top ? "#0B1F3A" : "#0F766E" });
          pts.push(p);
        };
        if (homeAt) {
          L.circle([homeAt[0], homeAt[1]], { radius: CMP_MILE, color: "#0B1F3A", weight: 1.5, dashArray: "5 6", fillColor: "#0B1F3A", fillOpacity: 0.04, interactive: false }).addTo(layer);
          pin(homeAt, "<b>This house</b>", "home", splitAddress(home)[0], ["The house you're checking", homeAt[2] ? "Its street was found, not the exact house" : ""], "", true);
        }
        placed.forEach(({ c, n, at, mi }) =>
          pin(
            at,
            `<i>${n}</i><b>${fmtK(num(c.price))}</b>`,
            "sold",
            c.address,
            [
              `${fmt(num(c.price))}${c.date ? `, sold ${cmpDate(c.date)}` : ""}`,
              num(c.sqft) > 0 ? `${num(c.sqft).toLocaleString("en-US")} sq ft, ${fmt(num(c.price) / num(c.sqft))} per sq ft` : "",
              mi != null ? `${cmpMi(mi)} from this house` : "",
              at[2] ? "Its street was found, not the exact house" : "",
            ],
            cmpUrl(c),
          ),
        );
        if (pts.length === 1) map.setView(pts[0], 14);
        else if (pts.length > 1) map.fitBounds(pts, { paddingTopLeft: [56, 56], paddingBottomRight: [56, 28], maxZoom: 16 });
        else map.setView([41.0, -84.0], 6);
        // the labels take their places again at every zoom
        const lines = L.layerGroup().addTo(layer);
        const place = () => {
          if (mapRef.current !== map) return;
          lines.clearLayers();
          const at = pins.map((x) => map.latLngToContainerPoint(x.p));
          const els = pins.map((x) => x.mk.getElement());
          cmpSpread(at.map((q, i) => ({ x: q.x, y: q.y, w: (els[i] && els[i].offsetWidth) || 72 })), map.getSize()).forEach((s, i) => {
            if (els[i]) els[i].style.translate = `calc(-50% + ${s.dx}px) calc(-50% + ${s.dy}px)`;
            if (s.line) L.polyline([pins[i].p, map.containerPointToLatLng([at[i].x + s.dx, at[i].y + s.dy])], { color: pins[i].color, weight: 1.5, interactive: false }).addTo(lines);
          });
        };
        if (map._dbPlace) map.off("zoomend", map._dbPlace);
        map._dbPlace = place;
        map.on("zoomend", place);
        place();
        setTimeout(() => {
          if (mapRef.current !== map) return;
          map.invalidateSize();
          place();
        }, 60);
      })
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [key]);
  useEffect(
    () => () => {
      if (mapRef.current) mapRef.current.remove();
      mapRef.current = null;
    },
    [],
  );
  return (
    <section className="dcard dmap cmp-map no-print">
      <div className="dcard-h">
        <Icon name="map" size={18} />
        Where they are
        {busy > 0 && <span className="dcard-r">{`Finding ${busy} address${busy === 1 ? "" : "es"}…`}</span>}
      </div>
      <div className="dmap-legend">
        <span>
          <i className="home" /> This house
        </span>
        <span>
          <i className="sold" /> Sold houses, numbered as in the table
        </span>
        {homeAt && (
          <span>
            <i className="ring" /> 1 mile around this house
          </span>
        )}
        {!busy && !homeAt && <em>This house wasn't found on the map</em>}
        {!busy && missing.length > 0 && <em title={missing.join("\n")}>{missing.length === 1 ? `${splitAddress(missing[0])[0]} wasn't found on the map` : `${missing.length} houses weren't found on the map`}</em>}
      </div>
      {err ? <div className="pt-empty">{err}</div> : <div className="dmap-box" ref={box} aria-label="Map of this house and the sold houses" />}
    </section>
  );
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

function CompsScreen({ address, mgmt, upd, sqft, arv, onUploadDoc, openAttachment, connected, uploading }) {
  const [edit, setEdit] = useState(null); // "new" or a comp's id
  const [drag, setDrag] = useState(false);
  const [link, setLink] = useState(null); // { name, url } while adding
  const fileRef = useRef(null);
  const comps = mgmt.comps || [];
  const files = cmpFiles(mgmt);
  const st = cmpStats(comps, sqft);
  const gap = st && st.value && num(arv) > 0 ? (num(arv) - st.value) / st.value : null;
  const sorted = comps.slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  // where this house and each comp are, and how far
  const home = cmpWhere(address, address);
  const spots = sorted.map((c) => cmpWhere(c.address, address));
  const places = useCompPlaces([home, ...spots]);
  const rec = mgmt.records && mgmt.records.geo;
  const homeAt = rec && rec.lat && rec.lon && mgmt.records.for === String(address || "").trim() ? [rec.lat, rec.lon] : places.at(home);
  const rows = sorted.map((c, i) => {
    const at = places.at(spots[i]);
    return { c, n: i + 1, at, mi: homeAt && at ? cmpMiles(homeAt, at) : null };
  });
  const missing = rows.filter((r) => !r.at).map((r) => r.c.address);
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
      {comps.length > 0 && <CompsMap home={home || address} homeAt={homeAt} rows={rows} busy={places.busy} missing={missing} />}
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
                  <th className="cmp-n">#</th>
                  <th>House</th>
                  <th className="num">Distance</th>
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
                {rows.map(({ c, n, at, mi }) =>
                  edit === c.id ? (
                    <tr key={c.id}>
                      <td colSpan={10} className="cmp-edit">
                        <CompForm start={c} onSave={saveComp} onCancel={() => setEdit(null)} />
                      </td>
                    </tr>
                  ) : (
                    <tr key={c.id} data-comp={c.id}>
                      <td className="cmp-n">{n}</td>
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
                      <td className="num" title={at && at[2] ? "Its street was found, not the exact house" : "In a straight line"}>
                        {mi == null ? "—" : `${at[2] ? "about " : ""}${cmpMi(mi)}`}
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
