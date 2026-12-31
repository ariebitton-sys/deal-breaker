// ============================================================================
// v162 — the walkthrough: the visit to the house before there's a contract. The deals are run from Israel, so it's the one
// time somebody from the team sees the house before it's bought. It was only a line in a wholesaler's email: the app had
// no place for the hour, for who goes and how they get in, or for what they saw.
// ============================================================================
// Who may go: the deal's own people first, then the team's contacts, in the jobs that go to see a house.
const VISIT_ROLES = ["Buyer's agent", "Project manager", "Contractor", "Listing agent", "Inspector"];
const visitRole = (c) => VISIT_ROLES.find((r) => ctHas(c, r)) || "";
function visitPeople(contacts, directory) {
  const out = [];
  const put = (c) => {
    const role = visitRole(c),
      name = String((c && c.name) || "").trim();
    if (role && name && !out.some((x) => ctNorm(x.name) === ctNorm(name))) out.push({ name, role });
  };
  (contacts || []).forEach(put);
  ((directory && directory.contacts) || [])
    .slice()
    .sort((a, b) => VISIT_ROLES.indexOf(visitRole(a)) - VISIT_ROLES.indexOf(visitRole(b)) || ctLabel(a).localeCompare(ctLabel(b)))
    .forEach(put);
  return out;
}
// what a wholesaler wrote about visits; nothing from "TBD"
const visitSaid = (mgmt) => {
  const s = String((mgmt && mgmt.found && mgmt.found.showing) || "").trim();
  return /^(tbd|t\.b\.d\.?|n\/?a|none|unknown|[-—?]+)$/i.test(s) ? "" : s;
};
// what the window opens with: the visit the deal already has, else what the email says of one
function visitStart(mgmt, today) {
  const V = mgmt.visit || {},
    F = mgmt.found || {},
    said = visitSaid(mgmt);
  const next = foundDates(said, F.sent || F.at).find((d) => d >= today) || "";
  const had = !!V.date && V.date >= today;
  return {
    date: had ? V.date : next,
    time: had ? V.time || "" : next ? foundTime(said) : "",
    going: Array.isArray(V.going) ? V.going : [],
    access: V.access || foundAccess(said),
    said,
    fromMail: !had && !!next,
  };
}
// names, each with an ×, and the people who usually go one tap away
function GoingPick({ value, onChange, people }) {
  const [t, setT] = useState("");
  const list = Array.isArray(value) ? value : [];
  const on = (n) => list.some((x) => ctNorm(x) === ctNorm(n));
  const add = (n) => {
    const x = String(n || "").trim();
    if (x && !on(x)) onChange([...list, x]);
    setT("");
  };
  const rest = (people || []).filter((p) => !on(p.name) && (!t.trim() || ctNorm(p.name).includes(ctNorm(t))));
  return (
    <div className="vg">
      <span style={lblSt()}>Who's going</span>
      <div className="vg-box">
        {list.map((n) => (
          <span key={n} className="vg-chip">
            {n}
            <button type="button" onClick={() => onChange(list.filter((x) => x !== n))} aria-label={`Take ${n} off the walkthrough`}>
              <Icon name="x" size={12} stroke={2.4} />
            </button>
          </span>
        ))}
        <input
          value={t}
          onChange={(e) => setT(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== ",") return;
            e.preventDefault();
            if (t.trim()) add(rest.length === 1 ? rest[0].name : t);
          }}
          onBlur={() => t.trim() && add(t)}
          placeholder={list.length ? "Add a name" : "A name"}
          aria-label="Add someone to the walkthrough"
        />
      </div>
      {rest.length > 0 && (
        <div className="vg-sug">
          {rest.slice(0, 6).map((p) => (
            // the press keeps the box's focus, or what was typed in it would go in as another name
            <button key={p.name} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(p.name)}>
              <Icon name="plus" size={13} stroke={2.4} /> {p.name}
              <small>{p.role}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function VisitFields({ v, set, address, people }) {
  const here = visitHere(v, address);
  return (
    <React.Fragment>
      <div className="field-grid-2" style={grid2}>
        <TextIn label="Date" type="date" value={v.date} onChange={(x) => set("date", x)} />
        <TextIn label="Time, by the clock at the house" type="time" value={v.time} onChange={(x) => set("time", x)} hint={here ? `${here} your time` : ""} />
      </div>
      <GoingPick value={v.going} onChange={(x) => set("going", x)} people={people} />
      <TextIn label="Getting in" value={v.access} onChange={(x) => set("access", x)} placeholder="Lockbox, who opens the door, a phone number" />
    </React.Fragment>
  );
}
// ----- the Walkthrough stage's panel: the visit, what was seen, and the way on -----
// cur: the deal is at this stage now (else it's history, still open to edit)
function WalkSection({ mgmt, upd, addLog, address, directory, cur, onGo, onStage }) {
  const V = mgmt.visit || {};
  const st = visitState(V, houseZone(address));
  const lo = mgmt.offers[mgmt.offers.length - 1];
  const out = !!lo && offerOut(lo.amount, lo.status);
  const no = !!lo && !out; // v169: turned down (or taken back): the wait is over
  const said = visitSaid(mgmt);
  const notDone = () => {
    addLog(`The walkthrough of ${fmtDate(V.date)} didn't take place`);
    upd("visit", { ...V, date: "", time: "" });
  };
  return (
    <div>
      {cur && st.past && (
        <div className="wk-now" role="note">
          <b>
            The walkthrough was {relDays(st.days)}
            {out ? ", and an offer is out" : no ? `, and our last offer was ${String(lo.status).toLowerCase()}` : ": what now?"}
          </b>
          {no && <p>Make a new offer below, or mark the deal dead.</p>}
          {!out && !no && <p>Write what they saw and bring the rehab up to date: the grade and the profit follow it. Then log an offer, or mark the deal dead.</p>}
          <div className="wk-acts">
            {onGo && (
              <button onClick={() => onGo("underwrite")} style={btnPrimary()}>
                Update the rehab
              </button>
            )}
            {onStage && out && openOffers(mgmt.offers).length > 0 && lo.status !== "Accepted" && (
              <button onClick={() => onStage("rejected")} style={btnGhost()}>
                Offer rejected
              </button>
            )}
            {onStage && (
              <button onClick={() => onStage("dead")} style={btnGhost(T.red)}>
                Mark dead
              </button>
            )}
            <button className="link-btn" onClick={notDone}>
              It didn't take place
            </button>
          </div>
        </div>
      )}
      <VisitFields v={V} set={(k, x) => upd("visit." + k, x)} address={address} people={visitPeople(mgmt.contacts, directory)} />
      {said && <p className="wk-said">The deal email says: “{said}”</p>}
      <label style={{ display: "block", margin: "4px 0 16px" }}>
        <span style={lblSt()}>What they saw</span>
        <textarea
          dir="auto"
          rows={4}
          value={V.note || ""}
          onChange={(e) => upd("visit.note", e.target.value)}
          placeholder="Roof, furnace and A/C, electrical, plumbing, foundation, and anything the photos didn't show"
          style={{ ...inSt(), resize: "vertical", lineHeight: 1.5 }}
        />
      </label>
      <OffersMade mgmt={mgmt} upd={upd} addLog={addLog} past={!cur} bare />
    </div>
  );
}
// ----- "Next up" on the Overview, while there's a walkthrough -----
function WalkNext({ mgmt, address, rehab, onGo, onOpenStage }) {
  const V = mgmt.visit || {};
  const st = visitState(V, houseZone(address));
  const lo = mgmt.offers[mgmt.offers.length - 1];
  const out = !!lo && offerOut(lo.amount, lo.status);
  const no = !!lo && !out; // v169: turned down (or taken back): the wait is over
  const row = (key, text, small, label, go, tone) => (
    <div key={key} className="nx-row" data-nx={key}>
      <span className="nx-l" style={tone ? { color: tone } : undefined}>
        {text}
        {small && <small>{small}</small>}
      </span>
      <button className="link-btn" onClick={go}>
        {label}
      </button>
    </div>
  );
  const open = () => onOpenStage("walk");
  if (!st.set) return row("visit", "Set the walkthrough's date", visitSaid(mgmt) ? `The deal email says: “${visitSaid(mgmt)}”` : "It has none now", "Set it", open);
  if (!st.past) {
    const going = V.going || [],
      way = String(V.access || "").trim();
    const miss = [st.time ? "" : "the time", going.length ? "" : "who's going", way ? "" : "how to get in"].filter(Boolean);
    return row(
      "visit",
      `Walkthrough ${relDays(st.days)}${st.time ? `, ${fmtClock(st.time)}` : ""}`,
      [going.join(", "), way, miss.length ? `Missing: ${miss.join(", ")}` : ""].filter(Boolean).join(". "),
      miss.length ? "Fill in" : "Details",
      open,
    );
  }
  if (out || no) return null;
  return (
    <React.Fragment>
      {row("visit", `The walkthrough was ${relDays(st.days)}: waiting for a decision`, V.note ? undoClip(V.note, 90) : "Write what they saw, then make an offer or mark the deal dead", "Details", open)}
      {row("rehab", "Bring the rehab up to date", num(rehab) > 0 ? `${fmt(num(rehab))} now` : "", "Flip analysis", () => onGo("underwrite"))}
    </React.Fragment>
  );
}
