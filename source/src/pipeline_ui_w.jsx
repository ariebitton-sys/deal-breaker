// ============================================================================
// v132 — Comps: the similar houses that sold, kept with the deal as the record behind its ARV (Deal analysis ›
// Comps), and what the deal email said about a house the daily deal search added (the Overview's card).
// ============================================================================

// ---------- Comps ----------
// mgmt.comps: [{ id, address, price, date, sqft, beds, baths, year, url, note, src, and from v134 type, style, levels,
// base, fin, gar, garKind, lot, dom, cond, sub, use }]. date is YYYY-MM-DD, or YYYY-MM when only the month is known;
// src "web" is one the daily deal search found online; use: true or false when Arie ticked it in or out of the average;
// raw: the found page's own words for the style, levels, basement and garage (cmpComp reads them). pipeline_ui_x.jsx
// grades them. mgmt.compHome: this house's facts typed here; mgmt.compLook: what he saw around it on
// the map; v163: mgmt.compAfter: the house after the rehab, which is what the comps are matched to (pipeline_ui_zd.jsx).
// The files (a CMA, MLS sheets, screenshots) are the deal's documents of the kind Comps, so they also show in Documents › Comps.
const cmpDate = (d) => (/^\d{4}-\d{2}$/.test(d || "") ? `${d.slice(5)}/${d.slice(0, 4)}` : fmtDate(d));
const cmpUrl = (c, where) => (/^https?:\/\//i.test(c.url || "") ? c.url : c.address ? `https://www.zillow.com/homes/${encodeURIComponent(where || c.address)}_rb/` : "");
// v163: the list is of one neighborhood, so a house in this house's own city is shown by its street alone
const cmpStreet = (a, home) => (slCity(a) && slCity(a) === slCity(home) ? splitAddress(a)[0] : a);
const cmpFiles = (mgmt) => (mgmt.docs || []).filter((d) => docFolderOf(d.kind) === "comps");
const cmpCount = (mgmt) => (mgmt.comps || []).length + cmpFiles(mgmt).length;
// the average sale per square foot, and what it makes this house at its size
// v135: the smaller the house, the more it sells for per square foot, so the value is the average of the prices after
// each one is moved to this house's size (slAt; k is how much of a size difference shows up in the price).
// v165: and to its bathrooms (c.mv: slBathBy, how much more or less this house sells for with its own).
function cmpStats(comps, sqft, k = SL_SIZE) {
  const v = (comps || []).filter((c) => num(c.price) > 0 && num(c.sqft) > 0);
  if (!v.length) return null;
  const per = v.map((c) => num(c.price) / num(c.sqft));
  const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
  const at = num(sqft) > 0 ? v.map((c) => slAt(c.price, c.sqft, sqft, k) * (c.mv || 1)) : [];
  const K = (x) => Math.round(x / 1000) * 1000;
  return { n: per.length, avg: mean(per), lo: Math.min(...per), hi: Math.max(...per), value: at.length ? K(mean(at)) : null, vlo: at.length ? K(Math.min(...at)) : null, vhi: at.length ? K(Math.max(...at)) : null };
}
// v154: the ones far from the rest: of four or more, those that come to less than 0.6 of the middle one, or more than 1.6
// (on the deals so far, houses that fit were between 0.75 and 1.26 of it). list: [{ worth, … }], each at this house's size
const CMP_FAR = [0.6, 1.6];
function cmpFar(list) {
  const v = (list || []).filter((r) => r.worth > 0);
  if (v.length < 4) return [];
  const mid = slMid(v.map((r) => r.worth));
  const out = v.filter((r) => r.worth < mid * CMP_FAR[0] || r.worth > mid * CMP_FAR[1]);
  return out.length * 2 < v.length ? out : []; // half of them apart: there is no "rest"
}
// v154: one line under the estimates: is the ARV supported, and by what. st: by the comps (cmpStats), rec: by the recorded
// sales (slRange), far: the comps far from the rest, rest: what the comps come to without them.
function cmpVerdict({ arv, st, rec, far = [], rest = 0 }) {
  const x = num(arv);
  const A = st && st.value ? st : null;
  if (!(x > 0)) return null;
  if (!A && !rec) return { tone: "na", head: "Nothing to check the ARV against yet", text: "Add sold houses that are like this one." };
  const off = (v) => (x - v) / v;
  const by = (d) => (Math.abs(d) < 0.005 ? "the same as" : `${Math.max(1, Math.round(Math.abs(d) * 100))}% ${d > 0 ? "above" : "below"}`);
  const mine = A ? (A.n === 1 ? "your only comp" : `your ${A.n} comps`) : "";
  // 0: at or below it (5% is within what two buyers would differ by), 1: a little above, 2: well above
  const level = (v) => (off(v) <= 0.05 ? 0 : off(v) <= 0.12 ? 1 : 2);
  const b = rec ? (off(rec.mid) <= 0.05 ? 0 : x <= rec.hi ? 1 : 2) : null;
  const both = (a) => {
    const all = [a, b].filter((v) => v != null);
    return Math.max(...all) === 0 ? 0 : Math.min(...all) === 2 ? 2 : 1;
  };
  const s = both(A ? level(A.value) : null);
  // another answer without the comps that are far from the rest: then they don't give one
  const shaky = !!A && far.length > 0 && rest > 0 && both(level(rest)) !== s;
  const apart = A && rec ? Math.abs(A.value - rec.mid) / Math.min(A.value, rec.mid) : 0;
  const split = apart > 0.25;
  const few = !rec && A.n < 3;
  const head = few
    ? `${A.n === 1 ? "One comp is" : "Two comps are"} too few to tell if the ARV is supported`
    : shaky
      ? "The comps don't settle the ARV"
      : s === 0
        ? `The ARV is supported${split ? ", but the two estimates disagree" : ""}`
        : s === 1
          ? "The ARV is optimistic"
          : "The ARV isn't supported";
  const text = [
    `${fmt(x)} is ${[A && `${by(off(A.value))} ${mine}`, rec && `${by(off(rec.mid))} the recorded sales${b === 1 ? ", inside their range" : b === 2 ? ", above their range" : ""}`].filter(Boolean).join(" and ")}.`,
    split ? `The estimates are ${Math.round(apart * 100)}% apart, so look at the comps before you rely on either.` : "",
    far.length ? `${far.length === 1 ? "One comp is" : `${far.length} comps are`} far from the rest: ${listAnd(far.map((r) => splitAddress(r.c.address)[0]))}.${rest > 0 ? ` Without ${far.length === 1 ? "it" : "them"} the comps say ${fmt(rest)}${shaky ? `, and the ARV is ${by(off(rest))} that` : ""}.` : ""}` : "",
  ];
  return { tone: few ? "na" : shaky ? "warn" : s === 2 ? "bad" : s === 1 || split ? "warn" : "ok", head, text: text.filter(Boolean).join(" ") };
}
// ---------- v133: where they are ----------
// Each address is looked up once (cmpPlace: the Census geocoder, then the county's lot) and kept in this browser.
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
const cmpTried = new Set(); // not found in this session: asked again with Try again (v154), or when the app is opened again
function useCompPlaces(list) {
  const [got, setGot] = useState(() => cmpRead(CMP_PLACE_KEY));
  const [busy, setBusy] = useState(0);
  const [again, setAgain] = useState(0);
  const [miss, setMiss] = useState({});
  const todoKey = list.join("|");
  useEffect(() => {
    let stop = false;
    const kept = cmpRead(CMP_PLACE_KEY);
    const todo = [...new Set(list)].filter((a) => a && !kept[a] && !cmpTried.has(a));
    setBusy(todo.length);
    if (!todo.length) return;
    const timer = setTimeout(async () => {
      for (const a of todo) {
        if (stop) return;
        let p = null;
        let down = false;
        try {
          p = await cmpPlace(a);
        } catch (e) {
          down = true;
          // the county didn't answer: the street map's point is enough for now, and it's asked again next time
          const g = await utilGeocode(a, []).catch(() => null);
          if (g && g.lat) p = { at: [g.lat, g.lon], st: g.state || "", county: String(g.county || "").replace(/\s+County$/i, "").trim(), school: cmpSchool(g.school), part: 1 };
        }
        if (!p) {
          if (!down) cmpTried.add(a);
        }
        else if (!p.part) cmpWrite(CMP_PLACE_KEY, a, p, 600);
        if (!stop) {
          if (p) setGot((x) => ({ ...x, [a]: p }));
          else setMiss((x) => ({ ...x, [a]: true }));
          setBusy((n) => Math.max(0, n - 1));
        }
      }
    }, 500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [todoKey, again]);
  const retry = () => {
    list.forEach((a) => cmpTried.delete(a));
    setMiss({});
    setAgain((n) => n + 1);
  };
  return { of: (a) => (a && got[a]) || null, missed: (a) => !!a && !got[a] && (cmpTried.has(a) || !!miss[a]), busy, retry };
}
// the roads, tracks and industrial property around the house (cmpArea), kept in this browser for two months
function useCompArea(place) {
  const key = place ? place.at.slice(0, 2).map((n) => n.toFixed(4)).join(",") : "";
  const [st, setSt] = useState({});
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!key) return;
    const kept = cmpRead(CMP_AREA_KEY)[key];
    if (kept && daysBetween(kept.when, todayISO()) < 60) {
      setSt({ key, area: kept });
      return;
    }
    let stop = false;
    setSt({ key, busy: true });
    cmpArea(place).then((area) => {
      if (area.roads && area.rail && area.ind !== undefined) cmpWrite(CMP_AREA_KEY, key, area, 40);
      if (!stop) setSt({ key, area });
    });
    return () => {
      stop = true;
    };
  }, [key, again]);
  const mine = st.key === key ? st : {};
  return { area: mine.area || null, busy: !!key && !mine.area, retry: () => setAgain((n) => n + 1) };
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
const CMP_NEAR_MI = 1;
const CMP_V_COLOR = { strong: "#0F766E", fair: "#B45309", weak: "#64748B" };
function CompsMap({ home, homeAt, rows, busy, missing, area, sales, retry }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [err, setErr] = useState("");
  const placed = rows.filter((r) => r.at);
  const far = homeAt ? placed.filter((r) => r.mi > CMP_NEAR_MI).length : 0;
  const key = JSON.stringify([home, homeAt, placed.map((r) => [r.n, r.at, r.c.address, r.c.price, r.c.date, r.c.sqft, r.c.url, r.g.pct, r.g.why]), area ? [area.when, (area.roads || []).length, (area.rail || []).length] : 0, (sales || []).map((r) => r.s.id + r.g.pct)]);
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
        const pins = [];
        // everything typed goes in as text
        const el = (tag, text, cls) => {
          const x = document.createElement(tag);
          if (cls) x.className = cls;
          x.textContent = text;
          return x;
        };
        // the main roads and the tracks, under the pins
        const draw = (list, o) => (list || []).forEach((r) => r.p.forEach((path) => L.polyline(path, { interactive: false, ...o }).addTo(layer)));
        if (area) {
          draw((area.roads || []).filter((r) => r.c !== "busy"), { color: "#EA580C", weight: 5, opacity: 0.45 });
          draw(area.rail, { color: "#334155", weight: 2.5, opacity: 0.8, dashArray: "3 5" });
        }
        // the recorded sales that aren't in the comps: dots, under the pins
        (sales || []).forEach(({ s, g, worth }) => {
          const body = el("div", "", "map-pop");
          const a = el("a", s.address);
          a.href = cmpUrl({ address: slAddr(s) });
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          body.appendChild(a);
          [`${fmt(s.price)}, sold ${cmpDate(s.date)}`, s.sqft ? `${s.sqft.toLocaleString("en-US")} sq ft, ${fmt(s.price / s.sqft)} per sq ft` : "", worth ? `${fmt(Math.round(worth / 1000) * 1000)} at this house's size` : "", cmpMatch(g, 2), slStory(s)].filter(Boolean).forEach((t) => body.appendChild(el("span", t)));
          L.circleMarker(s.at, { radius: g.v === "weak" ? 4 : 5.5, color: CMP_V_COLOR[g.v], weight: 1.5, fillColor: CMP_V_COLOR[g.v], fillOpacity: g.v === "weak" ? 0.15 : 0.35 }).bindPopup(body, mapPop(box.current)).addTo(layer);
        });
        const pin = (at, label, cls, title, lines, href, color) => {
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
          L.circleMarker(p, { radius: 6, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 }).bindPopup(body, mapPop(box.current)).addTo(layer);
          const mk = L.marker(p, { icon: L.divIcon({ className: "cmp-pin " + cls, html: label, iconSize: null }), title, alt: title, riseOnHover: true, zIndexOffset: cls === "home" ? 1000 : 0 }).bindPopup(body, mapPop(box.current)).addTo(layer);
          pins.push({ p, mk, color });
        };
        if (homeAt) {
          L.circle([homeAt[0], homeAt[1]], { radius: CMP_MILE * CMP_MAX_MI, color: "#0B1F3A", weight: 1.5, dashArray: "5 6", fillColor: "#0B1F3A", fillOpacity: 0.04, interactive: false }).addTo(layer);
          pin(homeAt, "<b>This house</b>", "home", splitAddress(home)[0], ["The house you're checking", homeAt[2] ? "Its street was found, not the exact house" : ""], "", "#0B1F3A");
        }
        placed.forEach(({ c, f, n, at, mi, g, where }) =>
          pin(
            at,
            `<i>${n}</i><b>${fmtK(num(c.price))}</b>`,
            "sold v-" + g.v,
            c.address,
            [
              cmpMatch(g, 3),
              `${fmt(num(c.price))}${c.date ? `, sold ${cmpDate(c.date)}` : ""}`,
              num(f.sqft) > 0 ? `${num(f.sqft).toLocaleString("en-US")} sq ft, ${fmt(num(c.price) / num(f.sqft))} per sq ft` : "",
              mi != null ? `${cmpMi(mi)} from this house` : "",
              at[2] ? "Its street was found, not the exact house" : "",
            ],
            cmpUrl(c, where),
            CMP_V_COLOR[g.v],
          ),
        );
        // the half mile around the house and the sold ones near it; the far ones show when zooming out
        const dy = CMP_MAX_MI / 69,
          dx = homeAt ? dy / Math.cos((homeAt[0] * Math.PI) / 180) : 0;
        const pts = homeAt ? [[homeAt[0] - dy, homeAt[1] - dx], [homeAt[0] + dy, homeAt[1] + dx]].concat(placed.filter((r) => r.mi <= CMP_NEAR_MI).map((r) => r.at.slice(0, 2))) : placed.map((r) => r.at.slice(0, 2));
        if (pts.length === 1) map.setView(pts[0], 14);
        else if (pts.length > 1) map.fitBounds(pts, { paddingTopLeft: [40, 26], paddingBottomRight: [40, 24], maxZoom: 16 });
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
        {["strong", "fair", "weak"].filter((v) => rows.some((r) => r.g.v === v) || (sales || []).some((r) => r.g.v === v)).map((v) => (
          <span key={v}>
            <i className={"sold v-" + v} /> {CMP_V[v]}
          </span>
        ))}
        {(sales || []).length > 0 && (
          <span>
            <i className={"rec v-" + sales[0].g.v} /> Paler: from the state's record, not counted
          </span>
        )}
        {homeAt && (
          <span>
            <i className="ring" /> Half a mile
          </span>
        )}
        {area && (area.roads || []).some((r) => r.c !== "busy") && (
          <span>
            <i className="road" /> Main roads
          </span>
        )}
        {area && (area.rail || []).length > 0 && (
          <span>
            <i className="track" /> Railroad
          </span>
        )}
        {far > 0 && <em>{`${cmpN(far, "house is", "houses are")} farther away: zoom out to see ${far === 1 ? "it" : "them"}`}</em>}
        {!busy && !homeAt && <em>This house wasn't found on the map</em>}
        {!busy && missing.length > 0 && <em title={missing.join("\n")}>{missing.length === 1 ? `${splitAddress(missing[0])[0]} wasn't found on the map` : `${missing.length} houses weren't found on the map`}</em>}
        {!busy && (!homeAt || missing.length > 0) && retry && (
          <button className="link-btn" onClick={retry}>
            Try again
          </button>
        )}
      </div>
      {err ? <div className="pt-empty">{err}</div> : <div className="dmap-box" ref={box} aria-label="Map of this house and the sold houses" />}
    </section>
  );
}
const CMP_BLANK = { address: "", price: 0, date: "", sqft: 0, beds: 0, baths: 0, year: 0, url: "", note: "", type: "", style: "", levels: "", base: "", fin: "", gar: "", garKind: "", lot: 0, dom: 0, cond: "" };
// the facts a comp and this house share
function CompFacts({ f, set, hint }) {
  const ph = (k, list) => (hint && hint[k] ? `Found: ${list ? cmpLabel(list, hint[k]) : hint[k]}` : "Not known");
  return (
    <>
      <SelectIn label="Style" value={f.style} onChange={set("style")} options={CMP_STYLES} placeholder={ph("style")} />
      <SelectIn label="Levels" value={f.levels} onChange={set("levels")} options={CMP_LEVELS} placeholder={ph("levels")} />
      <SelectIn label="Basement" value={f.base} onChange={set("base")} options={CMP_BASE} placeholder={ph("base", CMP_BASE)} />
      {(f.base || (hint && hint.base)) !== "none" && <SelectIn label="Basement finished" value={f.fin} onChange={set("fin")} options={CMP_FIN} placeholder={ph("fin", CMP_FIN)} />}
      <SelectIn label="Garage" value={f.gar} onChange={set("gar")} options={CMP_GAR} placeholder={ph("gar", CMP_GAR)} />
      {(f.gar || (hint && hint.gar)) !== "0" && <SelectIn label="Garage type" value={f.garKind} onChange={set("garKind")} options={CMP_GAR_KIND} placeholder={ph("garKind", CMP_GAR_KIND)} />}
    </>
  );
}

function CompForm({ start, taken, onSave, onCancel }) {
  const [f, setF] = useState({ ...CMP_BLANK, ...start });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const month = /^\d{4}-\d{2}$/.test(f.date || "");
  // v154: a sale without a date can't be told from an old one, so the date is needed too
  const need = [!f.address.trim() && "the address", !(num(f.price) > 0) && "the sold price", !f.date && "the date it sold"].filter(Boolean);
  const twin = !need.length && taken ? taken(f) : null;
  const wrong = cmpAhead(f.date) ? `${cmpDate(f.date)} is still ahead. Check the date it sold.` : twin ? `This sale is in your comps already: ${twin.address}.` : "";
  const ok = !need.length && !wrong;
  const save = () => {
    if (!ok) return;
    const url = f.url.trim();
    onSave({ ...f, ...(f.base === "none" ? { fin: "" } : {}), ...(f.gar === "0" ? { garKind: "" } : {}), address: f.address.trim(), note: f.note.trim(), url: url && !/^https?:\/\//i.test(url) ? "https://" + url : url });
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
        <Field label="Year built" value={num(f.year)} onChange={set("year")} plain />
        <CompFacts f={f} set={set} />
        <Field label="Lot, sq ft" value={num(f.lot)} onChange={set("lot")} step={500} hint={num(f.lot) ? undefined : "0 takes the county's"} />
        <Field label="Days on market" value={num(f.dom)} onChange={set("dom")} />
        <SelectIn label="Condition when sold" value={f.cond} onChange={set("cond")} options={CMP_COND} placeholder="Not known" />
        <SelectIn label="Type" value={f.type} onChange={set("type")} options={CMP_TYPES} placeholder="The county's" />
      </div>
      <div className="cmp-form-g">
        <TextIn label="Link" value={f.url} onChange={set("url")} placeholder="Zillow, Redfin or MLS page" style={{ gridColumn: "span 2" }} />
        <TextIn label="Notes" value={f.note} onChange={set("note")} placeholder="Same street, bigger lot" style={{ gridColumn: "span 2" }} />
      </div>
      <div className="cmp-form-a">
        {!ok && <span className={wrong ? "cmp-form-w" : undefined}>{wrong || `Add ${listAnd(need)}.`}</span>}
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

// ---------- v154: the house's facts, typed by hand ----------
// One form and one place to keep them (mgmt.compHome), opened from Comps and from Property data. What is typed here wins on
// every screen; an empty line goes back to what the email, the web or the county says. more: the web's other lines, as text.
const HF_MORE = [["parking", "Parking"], ["property_type", "Type"], ["construction", "Construction"], ["foundation", "Foundation"], ["heating", "Heating"], ["cooling", "Cooling"], ["roof", "Roof"], ["hoa_monthly", "HOA"]];
function HouseForm({ auto, own, more, onSave, onCancel }) {
  const [f, setF] = useState(() => ({ style: "", levels: "", base: "", fin: "", gar: "", garKind: "", beds: 0, baths: 0, lot: 0, sub: "", ...own, txt: { ...((own && own.txt) || {}) } }));
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const setTxt = (k) => (v) => setF((x) => ({ ...x, txt: { ...x.txt, [k]: v } }));
  const save = () => {
    const out = {};
    Object.keys(f).forEach((k) => {
      if (k === "txt") return;
      const v = typeof f[k] === "string" ? f[k].trim() : f[k];
      if (v && v !== auto[k]) out[k] = v;
    });
    const txt = {};
    Object.keys(f.txt).forEach((k) => {
      const v = String(f.txt[k] || "").trim();
      if (v && !(more && v === more[k])) txt[k] = v;
    });
    if (Object.keys(txt).length) out.txt = txt;
    onSave(Object.keys(out).length ? out : null);
  };
  return (
    <div className="cmp-form" onKeyDown={(e) => (e.key === "Escape" ? onCancel() : e.key === "Enter" && e.target.tagName === "INPUT" ? save() : null)}>
      <div className="cmp-form-g">
        <Field label="Beds" value={num(f.beds) || num(auto.beds)} onChange={set("beds")} />
        <Field label="Baths" value={num(f.baths) || num(auto.baths)} onChange={set("baths")} step={0.5} />
        <CompFacts f={f} set={set} hint={auto} />
        <Field label="Lot, sq ft" value={num(f.lot) || num(auto.lot)} onChange={set("lot")} step={500} />
        <TextIn label="Subdivision" value={f.sub} onChange={set("sub")} placeholder={auto.sub || "Not known"} />
        {more && HF_MORE.map(([k, l]) => <TextIn key={k} label={l} value={f.txt[k] || ""} onChange={setTxt(k)} placeholder={more[k] || "Not known"} />)}
      </div>
      <div className="cmp-form-a">
        <span>What you type here is used on every screen. {more ? "The square feet and the year built are in the Property card." : "Its size and year built are in Property data."}</span>
        <button style={btnGhost()} onClick={onCancel}>
          Cancel
        </button>
        <button style={btnPrimary()} onClick={save}>
          Save
        </button>
      </div>
    </div>
  );
}

// ---------- v134: this house, as the comps are matched to it ----------
function CompHome({ home, own, onSave, onGo, researched, last, after, onAfter }) {
  const [edit, setEdit] = useState(false);
  const h = home.facts;
  // v154: where the sources say something else, it's written next to the number that is used
  const bb = home.bb || {};
  const rows = [
    ["Style", h.style],
    ["Levels", h.levels],
    ["Bedrooms", num(h.beds) || "", bb.beds && hfSaid(bb.beds)],
    ["Bathrooms", num(h.baths) || "", bb.baths && hfSaid(bb.baths)],
    ["Basement", cmpBaseText(h)],
    ["Garage", cmpGarText(h)],
    ["Year built", num(h.year) ? `${h.yearAbout ? "about " : ""}${num(h.year)}` : ""],
    ["Square feet", num(h.sqft) ? `${num(h.sqft).toLocaleString("en-US")}${h.sqftBase ? ", may include the basement" : ""}` : ""],
    ["Lot", num(h.lot) ? `${num(h.lot).toLocaleString("en-US")} sq ft` : ""],
    ["Subdivision", h.sub],
    ["School district", h.school],
    ...(h.water === undefined ? [] : [["On the water", slOn(h.water) === "yes" ? `On a ${slAcres(h.water)} ${slWhat(h.water)}` : "No"]]),
    ...(last ? [["Last recorded sale", `${fmt(last.price)}, ${fmtDate(last.date)}`]] : []),
  ];
  const by = { Levels: "levels", Basement: "base", Garage: "gar", "Year built": "year", "Square feet": "sqft" };
  const is09 = (l) => (home.from09 || []).includes(by[l]);
  const miss = rows.filter((r) => !r[1]).length;
  return (
    <section className="dcard cmp-home">
      <div className="dcard-h">
        <Icon name="home" size={18} />
        This house
        {!edit && (
          <button className="link-btn dcard-r" onClick={() => setEdit(true)}>
            Edit
          </button>
        )}
      </div>
      {edit ? (
        <HouseForm
          auto={home.auto}
          own={own}
          onSave={(v) => {
            onSave(v);
            setEdit(false);
          }}
          onCancel={() => setEdit(false)}
        />
      ) : (
        <div className="dcard-b">
          <dl className="cmp-facts">
            {rows.map(([l, v, said]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd className={v ? "" : "none"}>
                  {v || "Not known"}
                  {said && <small className="cmp-said">{said}</small>}
                  {v && is09(l) && <small title={["From the county's house records of June 2009. Check it if the house was changed since.", "From the county's current records.", "From the federal list of houses. Check it against the listing."][l === "Basement" && home.src === 1 ? 2 : home.src || 0]}>{SL_SRC[l === "Basement" && home.src === 1 ? 2 : home.src || 0]}</small>}
                </dd>
              </div>
            ))}
          </dl>
          {miss > 0 && (
            <p className="cmp-hint">
              What isn't known here can't be checked on the comps, so every match is a little lower.{" "}
              {!researched && onGo && (
                <button className="link-btn" onClick={() => onGo("property")}>
                  The web research in Property data
                </button>
              )}
              {!researched && onGo ? " can find most of it." : ""}
            </p>
          )}
          <AfterHome today={h} after={after} onSave={onAfter} />
        </div>
      )}
    </section>
  );
}

// what's around it: the things Arie looks for on Google Maps. A finding here is a reason to look, not a verdict.
function CompAround({ place, lost, area, busy, retry, address, look, onLook }) {
  const [note, setNote] = useState(look || "");
  useEffect(() => setNote(look || ""), [look]);
  const at = place && place.at;
  const mi = (m) => cmpMi(m / CMP_MILE);
  const rows = [];
  if (at && area) {
    if (area.roads) {
      const on = cmpOnRoad(at, address, area.roads);
      const near = cmpNearest(at, area.roads.filter((r) => r.c === "main"));
      const hwy = cmpNearest(at, area.roads.filter((r) => r.c === "hwy"));
      const road = (r, w) => r.n || w;
      // v154: outside Indiana the map has only the state roads, so not standing on one of them isn't an all clear
      if (!on && !area.all) rows.push(["Main road", "na", `Not known: the city's streets aren't on this map.${near ? ` The nearest state road is ${near.n ? `${near.n}, ` : ""}${mi(near.m)} away` : " No state road within 0.9 mi"}`]);
      else rows.push(["Main road", on ? "warn" : "ok", on ? `It stands on ${road(on, "a main road")}` : near ? `Not on one. The nearest is ${near.n ? `${near.n}, ` : ""}${mi(near.m)} away` : "None within 0.9 mi"]);
      rows.push(["Highway", hwy && hwy.m < 400 ? "warn" : "ok", hwy ? `${road(hwy, "A highway")}, ${mi(hwy.m)} away` : "None within 0.9 mi"]);
    } else rows.push(["Roads", "na", "The road map didn't answer"]);
    if (area.rail) {
      const t = cmpNearest(at, area.rail);
      rows.push(["Railroad tracks", t && t.m < 250 ? "warn" : "ok", t ? `${t.n ? `${t.n}, ` : ""}${mi(t.m)} away${t.m < 90 ? ", next to the lot" : ""}` : "None within 0.9 mi"]);
    } else rows.push(["Railroad tracks", "na", "The railroad map didn't answer"]);
    const w = place.water;
    if (w !== undefined) rows.push(["Water", "ok", slOn(w) === "yes" ? `The lot is on a ${slAcres(w)} ${slWhat(w)}` : w ? `Not on it. A ${slAcres(w)} ${slWhat(w)} is ${w.ft < 300 ? `${w.ft} ft` : cmpMi(w.ft / 5280)} away` : "No pond or lake within 650 ft"]);
    if (area.ind) rows.push(["Industrial property", area.ind.length ? "warn" : "ok", area.ind.length ? `${area.ind.length === 12 ? "12 or more" : area.ind.length} within 0.3 mi. The nearest is ${area.ind[0].n || "unnamed"}, ${cmpMi(area.ind[0].mi)} away` : "None within 0.3 mi"]);
    else if (area.ind === undefined) rows.push(["Industrial property", "na", "The county's records didn't answer"]);
  }
  const failed = area && (!area.roads || !area.rail || area.ind === undefined);
  return (
    <section className="dcard cmp-around">
      <div className="dcard-h">
        <Icon name="map" size={18} />
        Around it
        {busy && <span className="dcard-r">Checking the maps…</span>}
        {(failed || (lost && !busy)) && (
          <button className="link-btn dcard-r" onClick={retry}>
            Try again
          </button>
        )}
      </div>
      <div className="dcard-b">
        {rows.length > 0 && (
          <ul className="cmp-ar">
            {rows.map(([l, s, t]) => (
              <li key={l} className={s}>
                <i aria-hidden="true">
                  <Icon name={s === "ok" ? "check" : s === "warn" ? "alert" : "minus"} size={13} stroke={2.4} />
                </i>
                <b>{l}</b>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        )}
        {lost && !busy && <p className="cmp-hint">This house wasn't found on the map, so what's around it and how far the sales are can't be checked. See that the address is right.</p>}
        {area && !area.all && <p className="cmp-hint">Outside Indiana only highways and state roads are on this map, so check the city's main streets yourself.</p>}
        {at && (
          <div className="cmp-look">
            <a href={cmpSat(at)} target="_blank" rel="noopener noreferrer">
              <Icon name="map" size={13} /> Satellite view
            </a>
            <a href={cmpPano(at)} target="_blank" rel="noopener noreferrer">
              <Icon name="camera" size={13} /> Street View
            </a>
          </div>
        )}
        <label className="cmp-note">
          <span>What you saw on the map</span>
          <textarea dir="auto" rows={2} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note.trim() !== (look || "") && onLook(note.trim())} placeholder="A junkyard behind the street, tracks at the back fence, or all clear" />
        </label>
      </div>
    </section>
  );
}

// every check of one comp, next to this house, with what each one takes off the match. rec: a sale from the state's record
// that isn't counted yet; after: the facts that are of the house after the rehab (v163)
const CMP_MEANS = `100% is a house that's the same in everything that's compared. What's different takes off by how much it matters, and what isn't known by what houses nearby usually lose on it.`;
// v165: how the comp's price got to what it says about this house, step by step, so that it can be checked. row: a comp as
// CompsScreen graded it; aim: this house; size: its square feet, k: slSize
function CompMoved({ row, aim, size, k }) {
  const { c, f, mv, rule } = row;
  const K = (v) => fmt(Math.round(v / 1000) * 1000);
  const at = slAt(c.price, f.sqft, size, k);
  if (!(at > 0) || (mv === 1 && Math.abs(num(f.sqft) / size - 1) <= 0.03)) return null;
  const [lo, hi] = [num(aim.baths), num(f.baths)].sort((a, b) => a - b);
  return (
    <p className="cmp-ck-s cmp-ck-mv">
      <b>{`${K(at * mv)} for this house`}</b>
      {`: it sold for ${fmt(num(c.price))}. `}
      {num(f.sqft) === size ? "It's the same size. " : `At ${size.toLocaleString("en-US")} sq ft and not ${num(f.sqft).toLocaleString("en-US")}, that's ${K(at)}. `}
      {mv !== 1
        ? `With ${num(aim.baths)} ${num(aim.baths) === 1 ? "bath" : "baths"} and not ${num(f.baths)}, it's ${slPct(mv)} ${mv > 1 ? "more" : "less"}: in ${rule.where} ${rule.n.toLocaleString("en-US")} sales show that ${hi} sell for ${slPct(slBathBy(rule, lo, hi))} more than ${lo}.`
        : num(aim.baths) > 0 && !(num(f.baths) > 0)
          ? "Its bathrooms aren't known, so its price isn't moved for them."
          : ""}
    </p>
  );
}
function CompChecks({ g, rec, after, moved }) {
  const ic = { ok: "check", warn: "alert", bad: "x", na: "minus" };
  const less = [g.off ? `${g.off} for what's different` : "", g.un ? `${g.un} for what isn't known` : ""].filter(Boolean);
  return (
    <div className="cmp-ck">
      <p className="cmp-ck-s">
        <b>{`${g.pct}% match`}</b>
        {less.length ? `: 100, less ${less.join(" and ")}. ` : ": the same in everything that's compared. "}
        {!g.fits
          ? `${g.items.some((i) => i.s === "bad") ? "It's outside your rules" : "Too much is different"}, so it counts in the value only if you tick it.`
          : g.un
            ? `What isn't known takes off what houses nearby usually lose on it, so finding it out can move the match up or down.${rec ? " It counts only once you tick it." : ""}`
            : ""}
      </p>
      {moved}
      <div className="cmp-ck-g">
        {g.items.map((i) => (
          <div key={i.k} className={"cmp-ck-i " + i.s} title={i.t || undefined}>
            <i role="img" aria-label={i.s === "ok" ? "Matches" : i.s === "na" ? "Not known" : i.s === "bad" ? "Outside the rules" : "Different"}>
              <Icon name={ic[i.s]} size={12} stroke={2.6} />
            </i>
            <span>
              {i.l}
              {i.m > 0 && <small title="What it takes off the match">{`\u2212${i.m}%`}</small>}
            </span>
            <b>{i.s === "na" && i.c === "—" ? "Not known" : i.c}</b>
            {i.h !== "—" && <em>{i.k === "mi" || i.k === "date" ? i.h : `${after && after.includes(i.k) ? "after the rehab" : "this house"}: ${i.h}`}</em>}
          </div>
        ))}
      </div>
    </div>
  );
}

function CompsScreen({ address, mgmt, upd, onHome, sqft, yearBuilt, arv, rehab, onUploadDocs, openAttachment, connected, uploading, onGo }) {
  const [edit, setEdit] = useState(null); // "new" or a comp's id
  const [open, setOpen] = useState(null); // the comp whose checks are open
  const [check, setCheck] = useState(null); // v163: the sale from the state's record whose listing is being checked
  const [all, setAll] = useState(false); // every sale of the record, not only the best ones
  const [drag, setDrag] = useState(false);
  const [link, setLink] = useState(null); // { name, url } while adding
  const fileRef = useRef(null);
  const kept = mgmt.comps || [];
  const comps = kept.map(cmpComp);
  const files = cmpFiles(mgmt);
  // where this house and each comp are, and what the official maps say about them
  const home = cmpWhere(address, address);
  const where = (c) => cmpWhere(c.address, address);
  const places = useCompPlaces([home, ...comps.map(where)]);
  const geo = mgmt.records && mgmt.records.geo;
  const homePlace = places.of(home);
  const homeAt = homePlace ? homePlace.at : geo && geo.lat && geo.lon && mgmt.records.for === String(address || "").trim() ? [geo.lat, geo.lon] : null;
  const around = useCompArea(homePlace);
  const area = around.area;
  // v135: every sale the state recorded around the house
  const sales = useSales(homePlace);
  const k = slSize(sales.index, sales.county);
  // where no map names the subdivision, its neighbors' sales do
  const mySub = homePlace && !homePlace.sub && sales.list ? slSubNear(sales.list) : "";
  const me = cmpHomeOf(hfHere(mgmt, address), sqft, yearBuilt, mySub ? { ...homePlace, sub: mySub } : homePlace);
  // v163: the ARV is the price after the rehab, so the comps are matched to the house as it will be then
  const aim = cmpAfter(me.facts, mgmt.compAfter);
  const changed = afDiff(me.facts, mgmt.compAfter).map((x) => x.k);
  const adds = mgmt.compAfter ? null : rehabAdds(rehab, me.facts);
  const size = num(aim.sqft);
  const bathOf = slBath(aim.school);
  const roads = area && area.roads;
  const homeOn = homeAt && roads ? cmpOnRoad(homeAt, address, roads) : null;
  const busy = places.busy > 0 || around.busy;
  // v163: once every house was checked, one that's added is checked where it stands, and the list doesn't start over
  const settled = useRef(false);
  if (!busy && homeAt) settled.current = true;
  const first = busy && !settled.current;
  const some = !!(area && !area.all); // only the state roads are on this map
  const graded = comps.map((c, i) => {
    const w = where(c);
    const pl = places.of(w);
    const hit = slMatch(c, sales.list);
    const own = !pl && c.src === "rec" && hit ? hit.s : null; // the record knows where its own sale is, before the maps answer
    const at = pl ? pl.at : own ? own.at : null;
    const mi = homeAt && at ? cmpMiles(homeAt, at) : null;
    const x = { mi, roads: !!roads, some, homeOn, between: homeAt && at && roads ? cmpBetween(homeAt, at, roads) : [], on: at && roads ? cmpOnRoad(at, c.address, roads) : null };
    const f = cmpFactsOf(hit ? { sub: hit.s.sub, ...(own ? { school: own.school, water: own.water } : {}), ...(hit.s.later ? { later: hit.s.later } : {}), ...(hit.s.before ? { before: hit.s.before } : {}), ...c } : c, pl);
    const g = cmpGrade(aim, f, x);
    // v154: the same sale further up the list: it counts once
    const twin = comps.slice(0, i).find((o) => slTwice(o, c)) || null;
    // v154: the county's size, when it's far from the listing's: the price per foot rests on it
    // (v163: one ticked from the state's record has the size that was read in its listing, next to the recorded one)
    const rec = c.src === "rec" ? null : hit && num(hit.s.sqft) ? hit.s : pl && pl.house && num(pl.house.sqft) ? pl.house : null;
    const size2 = rec && num(c.sqft) > 0 && Math.abs(num(rec.sqft) / num(c.sqft) - 1) > 0.15 ? { v: num(rec.sqft), src: rec.src || 0 } : null;
    // v165: what its bathrooms add or take, by the sales in its school district
    const rule = slBath(f.school || aim.school);
    const mv = slBathBy(rule, f.baths, aim.baths);
    return { c, f: { ...f, mv }, x, hit, at, mi, g, where: w, twin, size2, rule, mv, used: cmpUsed(c, g, twin), worth: slAt(c.price, f.sqft, size, k) * mv, wait: first || (busy && !at) };
  });
  // the best matches first (by date alone until every house is checked, so rows don't jump)
  const rows = graded
    .sort((a, b) => (first ? 0 : b.g.pct - a.g.pct) || String(b.c.date || "").localeCompare(String(a.c.date || "")))
    .map((r, i) => ({ ...r, n: i + 1 }));
  const used = rows.filter((r) => r.used);
  const st = cmpStats(used.map((r) => r.f), size, k);
  const far = cmpFar(used);
  const near = far.length ? cmpStats(used.filter((r) => !far.includes(r)).map((r) => r.f), size, k) : null;
  const [rec, older] = useMemo(
    () => {
      if (!homeAt || !sales.list) return [[], []];
      const a = { list: sales.list, h: aim, homeAt, homeOn, roads, some, address, comps, k };
      const one = slRows(a);
      return [one, slRange(one, aim, sales.index, sales.county) ? [] : slRows({ ...a, months: 24 })];
    },
    [sales.list, JSON.stringify(aim), homeAt && homeAt.join(), area, address, comps.map((c) => [c.address, c.price, c.date, c.sqft].join()).join("|"), k],
  );
  // to add: the ones that aren't in the comps yet; fewer than four in a year: two years are listed
  const [fresh, freshOld] = [rec, older].map((v) => v.filter((r) => !r.mine));
  const two = fresh.length < 4 && freshOld.length > fresh.length;
  const listed = two ? freshOld : fresh;
  const lastSale = (sales.list || []).filter((s) => slSame(slStreet(address), slStreet(s.address))).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  const rules = sales.index && { pairs: (slRule(sales.index, sales.county, "pairs") || {}).v, smaller_higher: (slRule(sales.index, sales.county, "smaller_higher") || {}).v };
  const gap = st && st.value && num(arv) > 0 ? (num(arv) - st.value) / st.value : null;
  // v138: the second estimate, from every similar sale the state recorded around the house, ticked or not
  const recOne = sales.index && homeAt ? slRange(rec, aim, sales.index, sales.county) : null;
  const recR = recOne || (sales.index && homeAt ? slRange(older, aim, sales.index, sales.county) : null);
  const recGap = recR && num(arv) > 0 ? (num(arv) - recR.mid) / recR.mid : null;
  const vs = (g, what) => (g == null ? "" : Math.abs(g) < 0.005 ? `same as ${what}` : `${Math.max(1, Math.round(Math.abs(g) * 100))}% ${g > 0 ? "above" : "below"} ${what}`);
  const recHint = recR
    ? `${fmt(recR.lo)} to ${fmt(recR.hi)} by ${cmpN(recR.n, "similar sale", "similar sales")}`
    : sales.off
      ? "no state records for this county"
      : sales.err
        ? "the recorded sales didn't load"
        : sales.busy || !homeAt
          ? "reading the county's sales…"
          : sales.index
            ? "too few similar sales nearby"
            : "";
  const verdict = comps.length || recR ? cmpVerdict({ arv, st, rec: recR, far, rest: near ? num(near.value) : 0 }) : null;
  const missing = rows.filter((r) => !r.at).map((r) => r.c.address);
  // how far the value can be relied on: the match of the houses it's made of
  const match = used.length ? Math.round(used.reduce((a, r) => a + r.g.pct, 0) / used.length) : 0;
  const tick = (c, on, g, twin) => upd("comps", kept.map((x) => (x.id === c.id ? { ...x, use: on === cmpCounts(c, g, twin) ? undefined : on } : x)));
  // v163: one list: the deal's comps, and the sales of the state's record that aren't counted, the best matches first (the
  // record's best ones, or all of them)
  const nearby = all ? listed : listed.slice(0, SL_FIRST);
  const lines = [...rows.map((r) => ({ r, pct: r.g.pct, date: r.c.date })), ...nearby.map((x) => ({ x, pct: x.g.pct, date: x.s.date }))];
  if (!first) lines.sort((a, b) => b.pct - a.pct || !!b.r - !!a.r || String(b.date || "").localeCompare(String(a.date || "")));
  // a sale that is in the list already isn't added again
  const taken = (c) => comps.find((x) => x.id !== edit && slTwice(x, c)) || null;
  const take = async (list) => {
    if (!connected || uploading) return;
    await onUploadDocs(Array.from(list || []), () => "Comps");
  };
  const saveComp = (c) => {
    upd("comps", edit === "new" ? [...kept, { ...c, id: uid() }] : kept.map((x) => (x.id === edit ? { ...cmpComp(x), ...c } : x)));
    setEdit(null);
  };
  // v163: a sale of the state's record that was ticked: with what its listing says, or as it was recorded (typed: null)
  const countSale = (s, typed, g) => {
    const c = { ...slToComp(s), ...(typed || {}) };
    if (!taken(c)) upd("comps", [...kept, { ...c, use: cmpCounts(c, g, null) ? undefined : true }]);
    setCheck(null);
  };
  // what its listing says, for one that's in the comps already
  const saveListing = (c, typed) => {
    upd("comps", kept.map((x) => (x.id === c.id ? { ...cmpComp(x), ...typed } : x)));
    setCheck(null);
  };
  const removeComp = (c) => {
    if (confirm(`Remove ${c.address} from the comps?`)) upd("comps", kept.filter((x) => x.id !== c.id));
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
        sub="Houses that sold within half a mile in the last year, the best matches first. The ones you tick make the value."
        right={
          <div className="dsc-acts">
            {homeAt && (
              <a className="cmp-find" style={btnGhost()} href={cmpZillow(homeAt, size)} target="_blank" rel="noopener noreferrer" title="Houses about its size that sold within half a mile in the last 12 months">
                <Icon name="search" size={14} /> Sold nearby on Zillow
              </a>
            )}
            <button style={btnGhost()} onClick={() => setLink({ name: "", url: "" })}>
              <Icon name="link" size={14} /> Add link
            </button>
            <button style={btnPrimary()} onClick={() => setEdit("new")}>
              <Icon name="plus" size={14} /> Add a sold house
            </button>
          </div>
        }
      />
      {(comps.length > 0 || (homeAt && !sales.off)) && (
        <div className="kpi-strip n3" role="list">
          {tile(
            "blue",
            "home",
            "Value from your ticked comps",
            st && st.value ? fmt(st.value) : "—",
            st && st.value
              ? `${st.n > 1 ? `${fmt(st.vlo)} to ${fmt(st.vhi)} by ` : "by "}${cmpN(st.n, "house", "houses")}, ${fmt(st.value / size)} per sq ft`
              : st
                ? "add its square feet"
                : used.length
                  ? "add their square feet"
                  : comps.length
                    ? "no house matches well enough yet"
                    : listed.length
                      ? "tick the houses like this one below"
                      : "add sold houses below",
            comps.length && !st && !used.length ? "warn" : "",
          )}
          <div className="kpi-tile t-teal" role="listitem" title={recR ? `Most recorded sales weren't renovated, so this is where fixed-up houses land among the similar sales around it${recR.seen ? ` (measured on ${recR.seen.toLocaleString("en-US")} houses in ${recR.county} County that were bought, fixed and sold)` : ""}.` : undefined}>
            <span className="kpi-ico">
              <Icon name="building" size={18} stroke={2} />
            </span>
            <span className="kpi-k">Value from the state's recorded sales</span>
            <span className="kpi-v">{recR ? fmt(recR.mid) : "—"}</span>
            {recHint && <span className="kpi-h">{recHint}</span>}
          </div>
          {tile(
            "violet",
            "calc",
            "ARV in Flip analysis",
            num(arv) > 0 ? fmt(num(arv)) : "—",
            num(arv) > 0 ? [vs(gap, "your comps"), vs(recGap, "the recorded sales")].filter(Boolean).join(", ") : "not entered yet",
            (gap != null && gap > 0.05) || (recR && num(arv) > recR.hi) ? "warn" : "",
          )}
        </div>
      )}
      {verdict && !first && !sales.busy && (
        <p className={"cmp-verdict " + verdict.tone} role="status">
          <Icon name={verdict.tone === "ok" ? "check" : verdict.tone === "na" ? "minus" : "alert"} size={16} stroke={2.4} />
          <span>
            <b>{verdict.head}.</b> {verdict.text}
          </span>
        </p>
      )}
      {comps.length + listed.length > 0 && <AfterNote adds={adds} today={me.facts} onSet={(v) => upd("compAfter", v)} />}
      {((st && st.value) || recR) && (
        <p className="cmp-rule">
          {`Smaller houses sell for more per sq ft${rules && rules.pairs ? `: ${Math.round(rules.smaller_higher * 100)}% of the time, in ${rules.pairs.toLocaleString("en-US")} pairs of sales from one subdivision` : ""}. So in both estimates each sale's price is moved to this house's size before it counts.`}
          {st && st.value && num(aim.baths) > 0 && (
            <>
              {` In your comps it's moved to this house's ${cmpN(num(aim.baths), "bathroom", "bathrooms")} too, by what houses sold for in ${bathOf.where}${bathOf.own ? "" : ", because this area has too few sales to measure"}: `}
              <b>{`${slPct(slBathBy(bathOf, 1.5, 2))} more with 2 than with 1.5, and ${slPct(slBathBy(bathOf, 1.5, 3))} more with 3`}</b>
              {` (${bathOf.n.toLocaleString("en-US")} sales). One whose bathrooms aren't known isn't moved for them.`}
            </>
          )}
        </p>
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
      {prReady(address) && (
        <div className="cmp-two">
          <CompHome home={me} own={mgmt.compHome || {}} onSave={onHome} onGo={onGo} researched={!!hfHere(mgmt, address).research} last={lastSale} after={mgmt.compAfter} onAfter={(v) => upd("compAfter", v)} />
          <CompAround place={homePlace} lost={!homePlace && places.missed(home)} area={area} busy={busy} retry={homePlace ? around.retry : places.retry} address={address} look={mgmt.compLook} onLook={(v) => upd("compLook", v)} />
        </div>
      )}
      {(comps.length > 0 || listed.length > 0) && <CompsMap home={home || address} homeAt={homeAt} rows={rows} busy={places.busy} missing={missing} area={area} sales={listed} retry={places.retry} />}
      <section className="dcard cmp-houses">
        <div className="dcard-h">
          <Icon name="home" size={18} />
          Sold houses
          {comps.length + listed.length > 0 ? (
            <span className="dcard-r">{first ? "Checking each house…" : used.length ? `${used.length} counted, ${match}% match${used.length > 1 ? " on average" : ""}` : "None counted yet"}</span>
          ) : (
            sales.busy && <span className="dcard-r">Reading the state's record…</span>
          )}
        </div>
        {sales.err && (
          <p className="cmp-err">
            The state's record of sales didn't load.{" "}
            <button className="link-btn" onClick={sales.retry}>
              Try again
            </button>
          </p>
        )}
        {listed.length > 0 && <p className="cmp-how">Tick the houses that count in the value. For one from the state's record, you first write what its listing says.</p>}
        {edit === "new" && <CompForm start={{}} taken={taken} onSave={saveComp} onCancel={() => setEdit(null)} />}
        {comps.length + listed.length === 0 && edit !== "new" && !sales.busy && <div className="dcard-empty">No sold houses yet. Add each one with its price, date and size, or just upload the files above.</div>}
        {comps.length + listed.length > 0 && (
          <div className="dt-wrap flush">
            <table className="dt cmp-t">
              <thead>
                <tr>
                  <th className="cmp-n">#</th>
                  <th>House</th>
                  <th title={CMP_MEANS}>Match</th>
                  <th className="num">Distance</th>
                  <th className="num">Sold</th>
                  <th className="num">Size</th>
                  <th className="num">Beds / baths</th>
                  <th className="num" title="Tick the houses that count in the value">
                    Count it
                  </th>
                  <th aria-label="Edit or remove" />
                </tr>
              </thead>
              <tbody>
                {lines.map(({ r, x }) => {
                  if (x)
                    return (
                      <SaleRow key={x.s.id} row={x} size={size} open={open === x.s.id} check={check === x.s.id} onOpen={() => setOpen(open === x.s.id ? null : x.s.id)} onCheck={() => setCheck(check === x.s.id ? null : x.s.id)}>
                        {check === x.s.id && (
                          <tr className="cmp-ckr">
                            <td colSpan={9} className="cmp-edit">
                              <SaleCheck row={x} h={aim} size={size} k={k} onCount={(typed, g) => countSale(x.s, typed, g)} onCancel={() => setCheck(null)} />
                            </td>
                          </tr>
                        )}
                        {open === x.s.id && (
                          <tr className="cmp-ckr">
                            <td colSpan={9}>
                              <CompChecks g={x.g} rec after={changed} />
                            </td>
                          </tr>
                        )}
                      </SaleRow>
                    );
                  const { c, f, hit, n, at, mi, g, where, twin, size2, worth, wait, used: on } = r;
                  const from = cmpFrom(c);
                  const bare = c.src === "rec" && !(num(c.beds) > 0 && num(c.baths) > 0); // nobody looked at its listing yet
                  return edit === c.id ? (
                    <tr key={c.id}>
                      <td colSpan={9} className="cmp-edit">
                        <CompForm start={c} taken={taken} onSave={saveComp} onCancel={() => setEdit(null)} />
                      </td>
                    </tr>
                  ) : (
                    <React.Fragment key={c.id}>
                      <tr data-comp={c.id} className={(on ? "" : "cmp-off") + (open === c.id || (bare && check === c.id) ? " cmp-open" : "")}>
                        <td className="cmp-n">{n}</td>
                        <td className="cmp-house">
                          <a href={cmpUrl(c, where)} target="_blank" rel="noopener noreferrer" title={c.address}>
                            {cmpStreet(c.address, address)}
                          </a>
                          {g.why.length > 0 && <div className="cmp-why">{g.why.slice(0, 4).join(" · ")}</div>}
                          <div className="cmp-sub">
                            <span className={"cmp-from " + from.k} title={from.t}>
                              {from.l}
                            </span>
                            {twin && (
                              <span className="cmp-no" title="Both are in the list, so this one is left out of the average">
                                {`The same sale as ${splitAddress(twin.address)[0]}, counted once`}
                              </span>
                            )}
                            {far.some((x) => x.c.id === c.id) && (
                              <span className="cmp-no" title="Most of the comps come to about the same. Check this one: its size, its condition, or that it really is like this house">
                                {`Far from the rest: ${fmt(Math.round(worth / 1000) * 1000)} for this house`}
                              </span>
                            )}
                            {hit && hit.same && c.src !== "rec" && (
                              <span className="cmp-ok" title="The state recorded this sale at this price">
                                Price confirmed by the state
                              </span>
                            )}
                            {hit && !hit.same && (
                              <span className="cmp-no" title="The state's record of this sale is different from what's written here">
                                {`The state recorded ${fmt(hit.s.price)} on ${fmtDate(hit.s.date)}`}
                              </span>
                            )}
                            {slStory(f) && <span className={slFlip(f) ? "cmp-flip" : ""}>{slStory(f)}</span>}
                            {c.note && <span dir="auto">{c.note}</span>}
                          </div>
                        </td>
                        <td className="c-match">
                          <button className={"cmp-v " + (wait ? "" : g.v)} onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id} aria-label={`${wait ? "Checking the match" : `${g.pct}% match`}, all checks of ${c.address}`}>
                            {wait ? "…" : `${g.pct}%`}
                            {!wait && <em>{" match"}</em>}
                            <Icon name="chevron" size={12} stroke={2.4} style={{ transform: open === c.id ? "rotate(90deg)" : "none" }} />
                          </button>
                          {!wait && <MatchParts g={g} />}
                        </td>
                        <td className="num c-dist" data-l="Distance" title={at && at[2] ? "Its street was found, not the exact house" : "In a straight line"}>
                          {mi == null ? "—" : `${at[2] ? "about " : ""}${cmpMi(mi)}`}
                        </td>
                        <td className="num c-sold" data-l="Sold">
                          <b>{fmt(num(c.price))}</b>
                          <span className={c.date ? undefined : "cmp-no"} title={c.date ? undefined : "Without a date it isn't in the average. Add the date with Edit"}>{c.date ? cmpDate(c.date) : "date not known"}</span>
                        </td>
                        <td className="num c-size" data-l="Size">
                          <b>{num(f.sqft) > 0 ? `${num(f.sqft).toLocaleString("en-US")} sq ft` : "—"}</b>
                          <span>{num(c.price) > 0 && num(f.sqft) > 0 ? `${fmt(num(c.price) / num(f.sqft))} per sq ft` : ""}</span>
                          {size2 && (
                            <span className="cmp-no" title={`${["The county's record is of June 2009, so an addition since then isn't in it", "The county's current record", "A federal list of houses, which can count a basement"][size2.src]}. The average uses the listing's size`}>
                              {["the county had", "the county has", "a federal list has"][size2.src]} <em>{`${size2.v.toLocaleString("en-US")} sq ft`}</em>{" "}
                              <button className="link-btn" onClick={() => upd("comps", kept.map((x) => (x.id === c.id ? { ...x, sqft: size2.v } : x)))} aria-label={`Use ${size2.v.toLocaleString("en-US")} sq ft for ${c.address}`}>
                                use it
                              </button>
                            </span>
                          )}
                          {worth > 0 && (Math.abs(num(f.sqft) / size - 1) > 0.03 || r.mv !== 1) && (
                            <span title={`Its price moved to this house's ${[Math.abs(num(f.sqft) / size - 1) > 0.03 && "size", r.mv !== 1 && "bathrooms"].filter(Boolean).join(" and ")}. Open its match to see how`}>
                              {`${fmt(Math.round(worth / 1000) * 1000)} ${[Math.abs(num(f.sqft) / size - 1) > 0.03 && "at this size", r.mv !== 1 && `with ${cmpN(num(aim.baths), "bath", "baths")}`].filter(Boolean).join(", ")}`}
                            </span>
                          )}
                        </td>
                        <td className="num c-beds" data-l="Beds / baths">
                          {bare ? (
                            <button className="link-btn cmp-chkb" onClick={() => setCheck(check === c.id ? null : c.id)} aria-label={`Check the listing of ${c.address}`}>
                              Check listing
                            </button>
                          ) : (
                            <b>{num(c.beds) || num(c.baths) ? `${num(c.beds) || "—"} / ${num(c.baths) || "—"}` : "—"}</b>
                          )}
                          <span>{num(f.year) ? `built ${f.yearAbout ? "about " : ""}${num(f.year)}` : ""}</span>
                        </td>
                        <td className="num c-use">
                          <label>
                            <input type="checkbox" className="cmp-use" checked={on} onChange={(e) => tick(c, e.target.checked, g, twin)} aria-label={`Count ${c.address} in the average`} />
                            <span>Count it</span>
                          </label>
                        </td>
                        <td className="num cmp-acts">
                          <button onClick={() => setEdit(c.id)} aria-label={`Edit ${c.address}`} title="Edit">
                            <Icon name="edit" size={15} />
                          </button>
                          <button onClick={() => removeComp(c)} aria-label={`Remove ${c.address}`} title="Remove">
                            <Icon name="trash" size={15} />
                          </button>
                        </td>
                      </tr>
                      {bare && check === c.id && (
                        <tr className="cmp-ckr">
                          <td colSpan={9} className="cmp-edit">
                            <SaleCheck row={{ s: { ...f, full: c.address, src: hit ? hit.s.src || 0 : 1 }, g, x: r.x, worth }} h={aim} size={size} k={k} counted onCount={(typed) => saveListing(c, typed)} onCancel={() => setCheck(null)} />
                          </td>
                        </tr>
                      )}
                      {open === c.id && (
                        <tr className="cmp-ckr">
                          <td colSpan={9}>
                            <CompChecks g={g} after={changed} moved={<CompMoved row={r} aim={aim} size={size} k={k} />} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {homeAt && !sales.off && homePlace && <RecordNote sales={sales} rec={recR} wide={!recOne} listed={listed} two={two} all={all} onAll={() => setAll(!all)} added={(recOne ? rec : older).some((x) => x.mine)} />}
      </section>
      {sales.index && <WaterCheck h={aim} sales={sales} k={k} wetComps={rows.some((r) => slOn(r.f.water) === "yes")} />}
      {files.length > 0 && (
        <section className="dcard cmp-files">
          <div className="dcard-h">
            <Icon name="folder" size={18} />
            Files and links
            <span className="dcard-r">Also in Documents</span>
          </div>
          <div className="dgrid">
            {files.map((f) => (
              <DocTile key={f.id} f={{ ...f, folder: "comps", own: true }} onOpen={openAttachment} onMove={move} onRemove={(x) => upd("docs", (mgmt.docs || []).filter((d) => d.id !== x.id))} onRename={(x, name) => upd("docs", (mgmt.docs || []).map((d) => (d.id === x.id ? { ...d, name } : d)))} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// v141: by the rehab estimate, what the deal email said about the house's condition, and its photos
function UwFound({ found, photosUrl, repair }) {
  const f = found || {};
  // v154: the numbers here stay the email's, so a rehab changed since then is said
  const moved = (v) => num(repair) > 0 && Math.abs(num(v) - num(repair)) > 1;
  const photos = /^https?:\/\//i.test(String(photosUrl || "")) ? photosUrl : "";
  const ph = f.photos && num(f.photos.total) > 0 ? f.photos : null;
  if (!f.condition && !photos && !(num(f.rehab) > 0) && !ph && f.rehabFrom !== "size") return null;
  const list = (a) => (Array.isArray(a) ? a.filter(Boolean) : []);
  return (
    <section className="uw-found">
      <span className="dp-ico t-violet">
        <Icon name="mail" size={16} stroke={2} />
      </span>
      <div className="uw-found-b">
        <b>For the rehab estimate, from the deal email</b>
        {f.condition ? <p dir="auto">{f.condition}</p> : <p className="mute">The email says nothing about the condition.</p>}
        {num(f.rehab) > 0 && <p>{`The seller's rehab estimate: ${fmt(num(f.rehab))}${f.rehabFrom === "seller" ? (moved(f.rehab) ? `. Below it's ${fmt(num(repair))} now` : ", entered below") : ""}`}</p>}
        {/* v167: no photos to read: the email workflow's guess by the size, until a real estimate replaces it */}
        {f.rehabFrom === "size" && !moved(f.guess) && <p style={{ color: T.amber, fontWeight: 600 }}>{`No photos could be read, so ${fmt(num(repair))} is a guess by the size of the house. Look at the photos before relying on the grade.`}</p>}
        {/* v143: the estimate from the seller's photos, which filled the lines below */}
        {ph && (
          <div className="uw-ph">
            <b>From the seller's photos</b>
            <p>
              {`${fmt(num(ph.total))} with a 10% contingency, ${UW_LEVEL[ph.overall] || "a rehab"}, from ${num(ph.n) || "the"} photos${num(ph.of) > num(ph.n) ? ` of ${num(ph.of)}` : ""}. ${moved(ph.total) ? `The lines below began as its draft and come to ${fmt(num(repair))} now.` : "The lines below are its draft: change any of them."}`}
            </p>
            {ph.summary && <p className="mute">{ph.summary}</p>}
            {(ph.finish || list(ph.notSeen).length > 0 || list(ph.risks).length > 0) && (
              <details className="uw-ph-more">
                <summary>{`The finish, what the photos miss${list(ph.risks).length ? ` and ${list(ph.risks).length} things that could add cost` : ""}`}</summary>
                {ph.finish && (
                  <p>
                    {`Finish: ${UW_FINISH[ph.finish] || ph.finish}. `}
                    <span className="mute">{ph.basis}</span>
                  </p>
                )}
                {list(ph.notSeen).length > 0 && <p>{`Not in the photos: ${list(ph.notSeen).join("; ")}.`}</p>}
                {list(ph.risks).length > 0 && (
                  <ul>
                    {list(ph.risks).map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </details>
            )}
          </div>
        )}
      </div>
      {photos && (
        <a className="fnd-photos" href={photos} target="_blank" rel="noopener noreferrer" title="The seller's photos of the house">
          <Icon name="camera" size={14} /> Photos
        </a>
      )}
    </section>
  );
}
const UW_LEVEL = { move_in_ready: "almost move-in ready", cosmetic: "a cosmetic rehab", moderate: "a moderate rehab", heavy: "a heavy rehab", gut: "a gut rehab" };
const UW_FINISH = { rental: "rental grade", standard_flip: "a standard flip", upgraded: "upgraded" };

// ---------- what the deal email said ----------
// mgmt.found is written once, by Kappa's n8n workflow "Kappa · Indianapolis flip deals daily email", when it adds a
// house from the wholesalers' emails: the facts that have no field of their own in the app. Shown as it was; the
// deal's numbers are the ones in Flip analysis. v154: now: those numbers ({ arv, price, repair, hold }), so the card says
// what is in the analysis today, not only what it began with.
const FOUND_ARV = { ok: "Supported by the sales", few: "Supported, few sales", high: "A little optimistic", over: "Above the market" };
function FoundCard({ found, now, onGo, photosUrl }) {
  const f = found || {};
  const N = now || {};
  const photos = /^https?:\/\//i.test(String(photosUrl || "")) ? photosUrl : "";
  const n = (v) => num(v) > 0;
  const off = (a, b) => n(a) && n(b) && Math.abs(num(a) - num(b)) > 0.05;
  // a number the search entered: is it still the one in the analysis
  const still = (was, is, show) => (off(was, is) ? `; changed to ${show(num(is))} since` : ", entered in the analysis");
  const has = (was, is) => (off(was, is) ? `; the analysis has ${fmt(num(is))}` : "");
  const months = (v) => cmpN(v, "month", "months");
  // v154: what's left to fill in, not what was when the email came
  const toFill = f.hold
    ? f.rehabFrom === "size"
      ? "The rehab is only a guess by the size of the house, because no photos could be read."
      : f.rehabFrom
      ? "The rehab and hold time were estimated for you: check them in the Flip analysis."
      : `The hold time was estimated for you.${n(N.repair) ? "" : " The rehab is yours to fill in."}`
    : !n(N.repair) && !n(N.hold)
      ? "Rehab and hold time are yours to fill in."
      : !n(N.repair)
        ? "The rehab is yours to fill in."
        : !n(N.hold)
          ? "The hold time is yours to fill in."
          : "";
  const low = n(f.arv) && num(f.arv) < num(f.ours); // the seller's ARV was the lower one, so it's the one entered
  const rows = [
    ["Asking price", n(f.ask) && fmt(num(f.ask)) + has(f.ask, N.price)],
    ["Seller's ARV", n(f.arv) && fmt(num(f.arv)) + (n(f.ours) ? "" : has(f.arv, N.arv))],
    ["ARV check, when it came", n(f.hi) ? `${FOUND_ARV[f.check] || "Checked"}: ${n(f.mid) ? `about ${fmt(num(f.mid))} fixed up, ` : ""}${fmt(num(f.lo))} to ${fmt(num(f.hi))}, ${num(f.sales)} sales` : "Not enough sales to check it"],
    ["Online estimate", n(f.estimate) && fmt(num(f.estimate))],
    ["Beds / baths", (n(f.beds) || n(f.baths)) && `${num(f.beds) || "—"} / ${num(f.baths) || "—"}`],
    ["Days on market in the zip", n(f.dom) && `${num(f.dom)}${n(f.domArea) ? `, area median ${num(f.domArea)}` : ""}`],
    ["Our ARV", n(f.ours) && `${fmt(num(f.ours))}, from the recorded sales${low ? (off(f.arv, N.arv) ? `; the analysis has ${fmt(num(N.arv))}` : "; the seller's lower ARV is the one entered") : still(f.ours, N.arv, fmt)}`],
    ["Rehab from the photos", f.photos && n(f.photos.total) && `${fmt(num(f.photos.total))}, ${UW_LEVEL[f.photos.overall] || "a rehab"}${still(f.photos.total, N.repair, fmt)}`],
    ["Rehab, a guess by size", f.rehabFrom === "size" && n(f.guess) && `${fmt(num(f.guess))}${still(f.guess, N.repair, fmt)}`],
    ["Seller's rehab estimate", n(f.rehab) && `${fmt(num(f.rehab))}${f.rehabFrom === "seller" ? still(f.rehab, N.repair, fmt) : ", not entered in the analysis"}`],
    ["Hold time", f.hold && n(f.hold.months) && `${num(f.hold.months)} months: about ${num(f.hold.rehab)} for the rehab, ${num(f.hold.dom)} days on the market here and a month to close${off(f.hold.months, N.hold) ? `. Changed to ${months(num(N.hold))} since` : ""}`],
    ["Rent", n(f.rent) && `${fmt(num(f.rent))} a month`],
    ["Offers due", f.due && [fmtDate(f.due), relDays(daysBetween(todayISO(), f.due))].filter(Boolean).join(", ")],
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
        {n(f.score) && <span className="dcard-r" title="How well it matched your criteria when the email came">Email score {num(f.score)} of 100</span>}
      </div>
      <div className="dcard-b">
        <p className="fnd-by">
          {f.by ? `${f.by} sent it on ${fmtDate(f.sent)}.` : `Sent on ${fmtDate(f.sent)}.`} {toFill}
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
          {photos && (
            <a className="fnd-photos" href={photos} target="_blank" rel="noopener noreferrer" title="The seller's photos of the house">
              <Icon name="camera" size={14} /> Photos
            </a>
          )}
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
