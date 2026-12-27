// ============================================================================
// v163 — Comps: the house as it will be after the rehab, one list of the sold houses, and a match that says what it's made
// of. Arie asked why a house across the street had only 68%, and why there were two lists. The ARV is the price after the
// rehab, but the comps were matched to the house as it is today (2 bedrooms, when the rehab adds a third).
// ============================================================================

// ---------- the house after the rehab ----------
// mgmt.compAfter: { beds, baths, sqft, base, fin, gar }, only what the rehab changes. null: nobody said yet; {}: somebody
// said that nothing changes. Only the comps use it: the other screens and the Investor brief keep the house as it is today.
const AF_KEYS = ["beds", "baths", "sqft", "base", "fin", "gar"];
const afHas = (v) => v !== undefined && v !== null && v !== "" && v !== 0;
function cmpAfter(today, after) {
  const a = after || {};
  const out = { ...today };
  AF_KEYS.forEach((k) => {
    if (afHas(a[k])) out[k] = a[k];
  });
  if (out.base === "none") out.fin = "";
  if (out.gar === "0") out.garKind = "";
  if (num(a.sqft) > 0) out.sqftBase = false;
  return out;
}
const afWords = {
  beds: (h) => (num(h.beds) ? cmpN(num(h.beds), "bedroom", "bedrooms") : ""),
  baths: (h) => (num(h.baths) ? cmpN(num(h.baths), "bathroom", "bathrooms") : ""),
  sqft: (h) => (num(h.sqft) ? `${num(h.sqft).toLocaleString("en-US")} sq ft` : ""),
  base: (h) => (h.base === "none" ? "no basement" : h.base ? `a ${[h.base === "yes" ? "" : h.base, "basement"].filter(Boolean).join(" ")}${h.fin ? `, ${cmpLabel(CMP_FIN, h.fin).toLowerCase()}` : ""}` : h.fin ? `a basement, ${cmpLabel(CMP_FIN, h.fin).toLowerCase()}` : ""),
  gar: (h) => (h.gar === "0" ? "no garage" : h.gar === "yes" ? "a garage" : h.gar ? `a ${cmpLabel(CMP_GAR, h.gar).replace(/ cars?/, "-car")} garage` : ""),
};
// what is different after the rehab: [{ k, now, then, was }], in words. The basement and whether it's finished are one line.
function afDiff(today, after) {
  const h = cmpAfter(today, after);
  const was = { beds: () => `${num(today.beds)} today`, baths: () => `${num(today.baths)} today`, sqft: () => `${num(today.sqft).toLocaleString("en-US")} today` };
  return ["beds", "baths", "sqft", "base", "gar"].map((k) => ({ k, now: afWords[k](today), then: afWords[k](h) })).filter((x) => x.then && x.then !== x.now).map((x) => ({ ...x, was: !x.now ? "" : was[x.k] ? was[x.k]() : `today ${x.now.replace(/^a /, "")}` }));
}
// for the log: "3 bedrooms and 2 bathrooms"
const afterSay = (after) => listAnd(afDiff({}, after || {}).map((x) => x.then));

// What the rehab's own lines say it will add. Only plain words count ("3rd bedroom", "add a bathroom", "Finish basement"): a
// line about a bathroom is nearly always about one that's there already. → { set, quote } or null
const AF_ORD = { second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, fifth: 5, "5th": 5 };
function rehabAdds(lines, today) {
  const set = {};
  let quote = "";
  const say = (t, at) => {
    if (quote) return;
    const s = String(t).trim();
    quote = s.length <= 110 ? s : `${at > 40 ? "…" : ""}${s.slice(at > 40 ? at - 40 : 0, (at > 40 ? at - 40 : 0) + 100).trim()}…`;
  };
  (lines || []).forEach((t) => {
    const s = String(t || "");
    const bed = /\b(second|2nd|third|3rd|fourth|4th|fifth|5th)\s+bed\s?room\b/i.exec(s);
    const more = bed ? null : /\b(?:add(?:s|ing)?|additional|extra|another)\s+(?:an?\s+|one\s+|1\s+)?(?:new\s+|additional\s+)?bed\s?room\b/i.exec(s);
    const n = bed ? AF_ORD[bed[1].toLowerCase()] : more && num(today.beds) ? num(today.beds) + 1 : 0;
    if (n > num(today.beds) && !(set.beds >= n)) {
      set.beds = n;
      say(s, (bed || more).index);
    }
    const bath = /\b(?:add(?:s|ing)?|additional|extra|another)\s+(?:an?\s+|one\s+|1\s+)?(?:new\s+|additional\s+)?(full\s+|half\s+)?bath(?:room)?\b/i.exec(s);
    if (bath && num(today.baths) && !set.baths) {
      set.baths = num(today.baths) + (/half/i.test(bath[1] || "") ? 0.5 : 1);
      say(s, bath.index);
    }
    const fin = /\bfinish(?:ing)?\s+(?:the\s+|out\s+)*basement\b/i.exec(s);
    if (fin && today.base && today.base !== "none" && today.fin !== "yes" && !set.fin) {
      set.fin = "yes";
      say(s, fin.index);
    }
  });
  return Object.keys(set).length ? { set, quote } : null;
}
// the rehab's lines: the estimate's (those that count), and the contractor's stages and their items
const rehabSays = (repairs, builder, mgmt) =>
  [...(builder ? (repairs || []).filter((r) => num(r.qty) > 0).flatMap((r) => [r.label, r.note]) : []), ...(((mgmt && mgmt.rehab && mgmt.rehab.milestones) || []).flatMap((m) => (m.items || []).map((i) => i.label || i.name || i.text)))].filter(Boolean);

// the line under the ARV's verdict, when the rehab adds something and nobody said what the house will be
function AfterNote({ adds, today, onSet }) {
  if (!adds) return null;
  const d = afDiff(today, adds.set);
  if (!d.length) return null;
  const now = d.map((x) => x.now).filter(Boolean);
  return (
    <div className="cmp-verdict warn cmp-af" role="status">
      <Icon name="alert" size={16} stroke={2.4} />
      <div>
        <b>{`The rehab makes it ${listAnd(d.map((x) => x.then))}, but the comps are matched to ${now.length ? listAnd(now) : "the house as it is today"}.`}</b>
        {adds.quote && <span dir="auto">{` From the rehab: “${adds.quote}”.`}</span>}
        <span className="cmp-af-a">
          <button style={btnPrimary()} onClick={() => onSet(adds.set)}>
            {`Match them to ${listAnd(d.map((x) => x.then))}`}
          </button>
          <button className="link-btn" onClick={() => onSet({})}>
            It stays as it is today
          </button>
        </span>
      </div>
    </div>
  );
}

function AfterForm({ today, after, onSave, onCancel }) {
  const a = after || {};
  const [f, setF] = useState(() => ({ beds: num(a.beds) || num(today.beds), baths: num(a.baths) || num(today.baths), sqft: num(a.sqft) || num(today.sqft), base: a.base || "", fin: a.fin || "", gar: a.gar || "" }));
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    const out = {};
    AF_KEYS.forEach((k) => {
      if (afHas(f[k]) && f[k] !== today[k]) out[k] = f[k];
    });
    if ((out.base || today.base) === "none") delete out.fin;
    onSave(out);
  };
  const base = f.base || today.base;
  const now = (k, list) => (today[k] ? `As today: ${cmpLabel(list, today[k]) || today[k]}` : "Not known");
  return (
    <div className="cmp-form cmp-af-f" role="group" aria-label="The house after the rehab" onKeyDown={(e) => (e.key === "Escape" ? onCancel() : e.key === "Enter" && e.target.tagName === "INPUT" ? save() : null)}>
      <div className="cmp-form-g">
        <Field label="Beds" value={num(f.beds)} onChange={set("beds")} />
        <Field label="Baths" value={num(f.baths)} onChange={set("baths")} step={0.5} />
        <Field label="Square feet" value={num(f.sqft)} onChange={set("sqft")} step={50} />
        <SelectIn label="Garage" value={f.gar} onChange={set("gar")} options={CMP_GAR} placeholder={now("gar", CMP_GAR)} />
        <SelectIn label="Basement" value={f.base} onChange={set("base")} options={CMP_BASE} placeholder={now("base", CMP_BASE)} />
        {base !== "none" && <SelectIn label="Basement finished" value={f.fin} onChange={set("fin")} options={CMP_FIN} placeholder={now("fin", CMP_FIN)} />}
      </div>
      <div className="cmp-form-a">
        <span>Only the comps use it. The other screens and the Investor brief keep the house as it is today.</span>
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

// in the card of this house, under what it is today
function AfterHome({ today, after, onSave }) {
  const [edit, setEdit] = useState(false);
  const d = afDiff(today, after);
  return (
    <div className="cmp-aft">
      <div className="cmp-aft-h">
        <b>After the rehab</b>
        {!edit && (
          <button className="link-btn" onClick={() => setEdit(true)} aria-label={d.length ? "Change the house after the rehab" : "Set the house after the rehab"}>
            {d.length ? "Change" : "Set"}
          </button>
        )}
      </div>
      {edit ? (
        <AfterForm
          today={today}
          after={after}
          onSave={(v) => {
            onSave(v);
            setEdit(false);
          }}
          onCancel={() => setEdit(false)}
        />
      ) : d.length ? (
        <p>
          {d.map((x, i) => (
            <React.Fragment key={x.k}>
              {i > 0 && ", "}
              <b>{x.then}</b>
              {x.was && ` (${x.was})`}
            </React.Fragment>
          ))}
          . The comps are matched to the finished house.
        </p>
      ) : (
        <p>{after ? "The same as today." : "The same as today, as far as the app knows. If the rehab adds a bedroom or a bathroom, or finishes the basement, set it here."} The comps are matched to it.</p>
      )}
    </div>
  );
}

// ---------- one list ----------
// where a house in the list came from: typed in, found online by the daily deal search, or the state's record of sales
const cmpFrom = (c) =>
  c.src === "web"
    ? { k: "web", l: "Found online", t: "The daily deal search found this sale online. Check it before you rely on it." }
    : c.src === "rec"
      ? num(c.beds) > 0 && num(c.baths) > 0
        ? { k: "rec", l: "State record, listing checked", t: "From the state's record of house sales, with what its listing says" }
        : { k: "rec", l: "State record", t: "From the state's record of house sales" }
      : { k: "own", l: "Typed in", t: "Somebody on the team typed it in" };

// what the match is made of: with the number above it, they come to 100%
function MatchParts({ g }) {
  const out = g.items.some((i) => i.s === "bad");
  const v = [!out && g.off > 0 && ["off", `${g.off}% different`], out && ["off", "outside your rules"], g.un > 0 && ["un", `${g.un}% not known`]].filter(Boolean);
  return (
    <span className="cmp-kn" title={`${g.known} of the ${g.total} facts we compare are known for this house`}>
      {v.length ? v.map(([k, t]) => <i key={k} className={k}>{t}</i>) : <i>the same in all of it</i>}
    </span>
  );
}

// ---------- a house from the state's record, before it counts ----------
// The record has no bedrooms, bathrooms or condition, and in Marion County its size is of 2009. One house had 1,098 sq ft
// on one floor there, and 1,494 with a bedroom and a bath upstairs in its listing: 61%, not 68%, and $283,000 at this
// house's size, not $321,000. So ticking one asks for what its listing says, and shows what that does.
const SL_LACKS = [
  "The state's record has no bedrooms, bathrooms or condition, and its size is from 2009, so what was added since isn't in it.",
  "The state's record has no bedrooms, bathrooms or condition.",
  "The state's record has no bedrooms, bathrooms or condition, and its size is from a federal list that can count the basement.",
];
// counted: it's in the comps already (the daily deal search puts up to six there), so only what its listing says is missing
function SaleCheck({ row, h, size, k, counted, onCount, onCancel }) {
  const { s, g, x, worth } = row;
  const [f, setF] = useState({ sqft: num(s.sqft), beds: 0, baths: 0, levels: s.levels || "", fin: s.fin || "", cond: "" });
  const set = (n) => (v) => setF((o) => ({ ...o, [n]: v }));
  const typed = { ...f, ...(s.base === "none" ? { fin: "" } : {}) };
  const c = { ...s, ...typed, ...(num(f.sqft) !== num(s.sqft) ? { sqftBase: false } : {}) };
  const g2 = cmpGrade(h, c, x),
    mv = slBathBy(slBath(s.school || h.school), f.baths, h.baths), // v165: moved to this house's bathrooms too
    w2 = slAt(s.price, f.sqft, size, k) * mv;
  const K = (v) => fmt(Math.round(v / 1000) * 1000);
  const need = [!(num(f.beds) > 0) && "bedrooms", !(num(f.baths) > 0) && "bathrooms", !(num(f.sqft) > 0) && "square feet"].filter(Boolean);
  const moved = g2.pct !== g.pct || Math.round(w2 / 1000) !== Math.round(worth / 1000);
  // what's typed can't move the match while the same fact isn't known for this house
  const unknown = [!(num(h.beds) > 0) && "bedrooms", !(num(h.baths) > 0) && "bathrooms"].filter(Boolean);
  const save = () => !need.length && onCount(typed, g2);
  return (
    <div className="cmp-form cmp-chk" onKeyDown={(e) => (e.key === "Escape" ? onCancel() : e.key === "Enter" && e.target.tagName === "INPUT" ? save() : null)}>
      <p className="cmp-chk-h">
        <b>What does its listing say?</b> {SL_LACKS[s.src] || SL_LACKS[1]}{" "}
        <a href={cmpUrl({ address: s.full || slAddr(s) })} target="_blank" rel="noopener noreferrer">
          Open it on Zillow
        </a>
      </p>
      <div className="cmp-form-g">
        <Field label="Beds" value={num(f.beds)} onChange={set("beds")} />
        <Field label="Baths" value={num(f.baths)} onChange={set("baths")} step={0.5} />
        <Field label="Square feet" value={num(f.sqft)} onChange={set("sqft")} step={50} hint="Without the basement" />
        <SelectIn label="Condition when sold" value={f.cond} onChange={set("cond")} options={CMP_COND} placeholder="Not known" />
        <SelectIn label="Levels" value={f.levels} onChange={set("levels")} options={CMP_LEVELS} placeholder="Not known" />
        {s.base && s.base !== "none" && <SelectIn label="Basement finished" value={f.fin} onChange={set("fin")} options={CMP_FIN} placeholder="Not known" />}
      </div>
      {moved && (
        <p className="cmp-chk-r" role="status">
          <b>{`${g2.pct}% match`}</b>
          {g2.pct !== g.pct ? `, was ${g.pct}%` : ""}
          {w2 > 0 && (
            <>
              {". "}
              <b>{K(w2)}</b>
              {` at this house's size${mv !== 1 ? " and bathrooms" : ""}${worth > 0 && K(worth) !== K(w2) ? `, was ${K(worth)}` : ""}`}
            </>
          )}
          .
        </p>
      )}
      {!moved && !need.length && (
        <p className="cmp-chk-r" role="status">
          {`The match stays ${g.pct}%.${unknown.length ? ` The ${listAnd(unknown)} of this house aren't known, so they can't be compared.` : ""}`}
        </p>
      )}
      <div className="cmp-form-a">
        {need.length > 0 && <span>{`Add ${listAnd(need)}.`}</span>}
        <button style={btnGhost()} onClick={onCancel}>
          Cancel
        </button>
        {!counted && num(s.sqft) > 0 && (
          <button style={btnGhost()} onClick={() => onCount(null, g)} title="It counts with what the state recorded, and what isn't known keeps taking off its match">
            No listing, count it as recorded
          </button>
        )}
        <button style={btnPrimary()} onClick={save} disabled={!!need.length}>
          {counted ? "Save" : "Save and count it"}
        </button>
      </div>
    </div>
  );
}

// a sale from the state's record in the list: not counted until its listing is checked
function SaleRow({ row, size, open, check, onOpen, onCheck, children }) {
  const { s, g, worth } = row;
  return (
    <React.Fragment>
      <tr className={"cmp-off" + (open || check ? " cmp-open" : "")} data-sale={s.id}>
        <td className="cmp-n">
          <i className={"cmp-dot " + g.v} title="A dot on the map" />
        </td>
        <td className="cmp-house">
          <a href={cmpUrl({ address: slAddr(s) })} target="_blank" rel="noopener noreferrer">
            {s.address}
          </a>
          {g.why.length > 0 && <div className="cmp-why">{g.why.slice(0, 4).join(" · ")}</div>}
          <div className="cmp-sub">
            <span className="cmp-from rec" title={cmpFrom({ src: "rec" }).t}>
              State record
            </span>
            {slStory(s) && <span className={slFlip(s) ? "cmp-flip" : ""}>{slStory(s)}</span>}
            {s.newer && <span>Its size isn't on record, so it was likely built lately</span>}
            {s.odd && <span>The price doesn't fit its recorded size, so it was likely rebuilt or extended</span>}
          </div>
        </td>
        <td className="c-match">
          <button className={"cmp-v " + g.v} onClick={onOpen} aria-expanded={!!open} aria-label={`${g.pct}% match, all checks of ${s.address}`}>
            {`${g.pct}%`}
            <em>{" match"}</em>
            <Icon name="chevron" size={12} stroke={2.4} style={{ transform: open ? "rotate(90deg)" : "none" }} />
          </button>
          <MatchParts g={g} />
        </td>
        <td className="num c-dist" data-l="Distance">
          {cmpMi(s.mi)}
        </td>
        <td className="num c-sold" data-l="Sold">
          <b>{fmt(s.price)}</b>
          <span>{cmpDate(s.date)}</span>
        </td>
        <td className="num c-size" data-l="Size">
          <b>{s.sqft ? `${s.sqft.toLocaleString("en-US")} sq ft` : "—"}</b>
          <span>{s.sqft ? `${fmt(s.price / s.sqft)} per sq ft` : ""}</span>
          {size > 0 && worth > 0 && Math.abs(s.sqft / size - 1) > 0.03 && <span title="Its price moved to this house's size">{`${fmt(Math.round(worth / 1000) * 1000)} at this size`}</span>}
        </td>
        <td className="num c-beds" data-l="Beds / baths">
          <button className="link-btn cmp-chkb" onClick={onCheck} aria-label={`Check the listing of ${s.address}`}>
            Check listing
          </button>
          <span>{s.year ? `built ${s.yearAbout ? "about " : ""}${s.year}` : ""}</span>
        </td>
        <td className="num c-use">
          <label>
            <input type="checkbox" className="cmp-use" checked={false} onChange={onCheck} aria-expanded={!!check} aria-label={`Count ${s.address}: its listing is checked first`} />
            <span>Count it</span>
          </label>
        </td>
        <td className="num cmp-acts" />
      </tr>
      {children}
    </React.Fragment>
  );
}

// under the list: what the state's record is, how far it goes, and the estimate that rests on it. two: the list goes back
// two years; wide: the estimate does (one year had too few sales like this house)
function RecordNote({ sales, rec, wide, listed, two, all, onAll, added }) {
  const ix = sales.index;
  if (!ix) return null;
  const info = (ix.info && ix.info[sales.county]) || {};
  const part = info.share > 0 && info.share < 0.75 ? Math.max(1, Math.round(info.share * 10)) : 0;
  const old = daysBetween(ix.made, todayISO()) > SL_OLD_DAYS;
  return (
    <div className="cmp-recn">
      {listed.length > SL_FIRST && (
        <button className="link-btn cmp-more" onClick={onAll}>
          {all ? "Show fewer" : `Show all ${listed.length} from the state's record`}
        </button>
      )}
      <p className="cmp-hint">
        <b>State record</b>
        {listed.length > 0 || added ? `: every house sale the state has within half a mile, up to ${fmtDate(info.last || ix.last)}. ` : `: no other house sale within half a mile, up to ${fmtDate(info.last || ix.last)}. `}
        {two && `One year has too few, so here are two. `}
        {part > 0 && <b>{`It has only about ${part} of every 10 sales in ${sales.county} County for the last year so far, so check Zillow too. `}</b>}
        {`Bedrooms, bathrooms, style and condition aren't in it. ${SL_FROM[sales.county] || SL_FROM.other} `}
        {rec && `The ${rec.n} sales in it that are like this house${wide ? ", going back two years because one has too few," : ""} make the estimate `}
        {rec && <b>Value from the state's recorded sales</b>}
        {rec && ", ticked or not."}
        {old && <b>{` The weekly update hasn't run since ${fmtDate(ix.made)}.`}</b>}
      </p>
    </div>
  );
}
