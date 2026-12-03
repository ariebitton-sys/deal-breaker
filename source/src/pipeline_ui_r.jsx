// ============================================================================
// v92 — WORK PACKAGES: the parts of the rehab priced on their own (the house, a detached garage, permits), each with
// its contractor, price, status, stages and payments. Read from the contractor's documents (ScopeImportModal); this
// window changes a package afterwards: sign it, keep it optional, give it to another contractor, or drop it.
// ============================================================================

// a payment of the package from the reading it came from, ready for Lien waivers (as when the reading was applied)
function pkPaysFromReading(mg, k, rec) {
  const o = rec ? scopeOfRecord(rec) : null;
  if (!o) return [];
  const i = o.packages.indexOf(pkFind(k.name, o.packages) || null);
  if (i < 0) return [];
  const p = o.packages[i];
  const stages = pkStages(mg, k.id);
  const start = scopeStartOf(o, p, i);
  const lastSec = p.sections.length - 1;
  const when = scopeCloseoutWeek(
    p.payments,
    p.payments.map((x) => {
      const w = scopeWhen(x, start);
      const si = x.stage >= 0 ? x.stage : x.due === "completion" ? lastSec : -1;
      const sec = si >= 0 ? p.sections[si] : null;
      const ms = !w.wk && sec ? (stages.find((y) => String(y.label).trim().toLowerCase() === sec.name.trim().toLowerCase()) || (x.due === "completion" ? stages[stages.length - 1] : null) || {}).id || "" : "";
      return { ...w, ms };
    }),
  );
  return p.payments.map((x, k) => {
    const w = when[k];
    return { amount: x.amount, note: x.covers, planned: w.wk ? "" : w.date || "", ms: w.wk ? "" : w.ms, wk: w.wk || 0, printed: w.printed || "", final: !!x.final };
  });
}

function PackageWindow({ mgmt, setMgmt, addLog, pkId, analyses, lienCfg, onReadOffer, onClose }) {
  const k = pkById(mgmt, pkId);
  const all = pkList(mgmt);
  const [name, setName] = useState((k && k.name) || "");
  const [status, setStatus] = useState(k ? pkStatus(k) : "open");
  const [who, setWho] = useState({ company: "", name: "", email: "", phone: "", ...((k && k.who) || {}) });
  const budgetNow = k ? Math.round(pkBudget(mgmt, k.id)) : 0;
  const [price, setPrice] = useState(k ? Math.round(num(k.amount) || budgetNow) : 0);
  const [scale, setScale] = useState(true);
  const idx = all.findIndex((x) => x.id === pkId);
  const prevPk = idx > 0 ? all[idx - 1] : null;
  const [startMode, setStartMode] = useState(k && k.start ? "date" : k && k.after ? "after" : "rehab");
  const [after, setAfter] = useState((k && k.after) || (prevPk && prevPk.id) || "");
  const [start, setStart] = useState((k && k.start) || "");
  const L = lwOf(mgmt);
  const mine = (L.payments || []).filter((p) => p.pk === pkId);
  const loose = mine.filter((p) => !lwLocked(L, p));
  const rec = k && k.src ? (analyses || []).find((a) => a.id === k.src) : null;
  const bidPays = k && rec ? pkPaysFromReading(mgmt, k, rec) : [];
  const bidder = (k && k.bid && k.bid.company) || "";
  const changedWho = !!k && String(who.company || who.name || "").trim().toLowerCase() !== String(pkWho(k)).trim().toLowerCase();
  const isBidder = !!bidder && String(who.company || who.name || "").trim().toLowerCase() === bidder.trim().toLowerCase();
  const [dropOld, setDropOld] = useState(true);
  const [addBid, setAddBid] = useState(false);
  if (!k) return null;
  const contacts = (mgmt.contacts || []).filter((c) => c.company || c.name);
  const choices = [];
  const seen = new Set();
  [...(bidder ? [{ company: bidder }] : []), ...(k.who ? [k.who] : []), ...contacts].forEach((c) => {
    const key = String(c.company || c.name || "").trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    choices.push(c);
  });
  const whoKey = String(who.company || who.name || "").trim().toLowerCase();
  const pick = (v) => {
    if (v === "__other") return setWho({ company: "", name: "", email: "", phone: "" });
    const c = choices.find((x) => String(x.company || x.name).trim().toLowerCase() === v);
    if (c) setWho({ company: c.company || c.name || "", name: c.company ? c.name || "" : "", email: c.email || "", phone: c.phone || "" });
  };
  const inList = choices.some((x) => String(x.company || x.name).trim().toLowerCase() === whoKey);
  const priceChanged = Math.round(num(price)) !== Math.round(num(k.amount) || budgetNow);
  const stagesN = pkStages(mgmt, k.id).length;
  const willAddBid = addBid && !mine.length && bidPays.length > 0 && isBidder && status !== "dropped";
  const save = () => {
    const notes = [];
    setMgmt((mm) => {
      let next = mm;
      const cur = pkById(next, pkId);
      let pk = { ...cur, name: name.trim() || cur.name, who: who.company || who.name ? { ...who } : null };
      delete pk.start;
      delete pk.after;
      if (startMode === "date" && start) pk.start = start;
      else if (startMode === "after" && after && after !== pkId) pk.after = after;
      const amt = Math.max(0, Math.round(num(price)));
      let ms = next.rehab.milestones;
      if (amt !== Math.round(num(cur.amount) || budgetNow)) {
        pk.amount = amt;
        if (scale) {
          if (cur.status === "dropped") pk.parked = pkScale(cur.parked || [], pkId, amt);
          else ms = pkScale(ms, pkId, amt);
        }
      }
      next = { ...next, rehab: { ...next.rehab, milestones: ms, packages: pkList(next).map((x) => (x.id === pkId ? pk : x)) } };
      // another contractor: the bid's payments to the old one go (nothing sent or paid); the rest are paid to the new one
      if (next.liens && changedWho) {
        let Lx = lwOf(next);
        let party = lwPartyFor(Lx, who);
        if (!party && (who.company || who.name)) {
          party = { id: uid(), role: "contractor", company: who.company || who.name || "", name: who.company ? who.name || "" : "", email: who.email || "", phone: who.phone || "", trade: "" };
          Lx = { ...Lx, parties: [...Lx.parties, party] };
        }
        let pays = Lx.payments;
        if (dropOld) pays = pays.filter((p) => p.pk !== pkId || lwLocked(Lx, p));
        pays = pays.map((p) => (p.pk === pkId && !lwLocked(Lx, p) && party ? { ...p, party: party.id } : p));
        next = { ...next, liens: { ...Lx, payments: pays } };
      }
      if (willAddBid) {
        let Lx = next.liens ? lwOf(next) : lwStartFrom(next, lienCfg || {});
        let party = lwPartyFor(Lx, who);
        if (!party && (who.company || who.name)) {
          party = { id: uid(), role: "contractor", company: who.company || who.name || "", name: who.company ? who.name || "" : "", email: who.email || "", phone: who.phone || "", trade: "" };
          Lx = { ...Lx, parties: [...Lx.parties, party] };
        }
        const fresh = pkPaysFromReading(next, pkById(next, pkId), rec).map(({ wk, printed, ...x }) => ({
          id: uid(),
          pk: pkId,
          ...(party ? { party: party.id } : {}),
          ...x,
          ...(wk > 0 ? { wk } : {}),
          ...(printed ? { printed } : {}),
          through: "",
          paidOn: "",
          subs: [],
        }));
        next = { ...next, liens: { ...Lx, payments: [...Lx.payments, ...fresh] } };
      }
      const st = status === "optional" ? "open" : status;
      if (st === "signed" && cur.status !== "signed") next = { ...next, rehab: { ...next.rehab, packages: pkList(next).map((x) => (x.id === pkId ? { ...x, signedOn: x.signedOn || todayISO() } : x)) } };
      return pkSetStatus(next, pkId, st, status === "optional");
    });
    if (pkStatus(k) !== status) notes.push(`${PK_STATUS_LABEL[pkStatus(k)]} → ${PK_STATUS_LABEL[status]}`);
    if (changedWho) notes.push(`contractor ${pkWho(k) || "none"} → ${who.company || who.name || "none"}`);
    if (priceChanged) notes.push(`price ${fmt(num(k.amount) || budgetNow)} → ${fmt(num(price))}`);
    if (willAddBid) notes.push(`${bidPays.length} payments from the bid added to Lien waivers`);
    if ((name.trim() || k.name) !== k.name) notes.push(`renamed ${name.trim()}`);
    if (notes.length) addLog(`Work package ${k.name}: ${notes.join(", ")}`);
    onClose();
  };
  const chips = (
    <span className="sc-sts">
      {[
        ["signed", "Signed"],
        ["open", "Proposed"],
        ["optional", "Optional"],
        ["dropped", "Not doing"],
      ].map(([v, l]) => (
        <button key={v} className={"sc-st" + (status === v ? " on s-" + v : "")} onClick={() => setStatus(v)} title={PK_STATUS_TIP[v]}>
          {l}
        </button>
      ))}
    </span>
  );
  return (
    <Modal kicker="Work package" title={k.name} width={600} onClose={onClose}>
      <div className="pkw">
        <label className="lw-f">
          <span>Name</span>
          <input className="lw-in" value={name} onChange={(e) => setName(e.target.value)} aria-label="Package name" />
        </label>
        <div className="lw-f">
          <span>Status</span>
          {chips}
          <em className="lw-hint">{PK_STATUS_TIP[status]}</em>
        </div>
        <div className="lw-f">
          <span>Contractor</span>
          <select className="lw-in" value={inList ? whoKey : "__other"} onChange={(e) => pick(e.target.value)} aria-label="Contractor">
            {choices.map((c) => {
              const key = String(c.company || c.name).trim().toLowerCase();
              return (
                <option key={key} value={key}>
                  {c.company || c.name}
                  {bidder && key === bidder.trim().toLowerCase() ? " (bid)" : ""}
                </option>
              );
            })}
            <option value="__other">Another contractor…</option>
          </select>
          {!inList && (
            <div className="pkw-who">
              <input className="lw-in" value={who.company} onChange={(e) => setWho({ ...who, company: e.target.value })} placeholder="Company" aria-label="Contractor company" />
              <input className="lw-in" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} placeholder="Contact name" aria-label="Contractor contact" />
              <input className="lw-in" value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value })} placeholder="Email" aria-label="Contractor email" />
            </div>
          )}
          {k.bid && k.bid.company && (
            <em className="lw-hint">
              Bid: {k.bid.company}, {fmt(num(k.bid.amount))}
              {rec ? ` (${rec.fileName})` : ""}
            </em>
          )}
        </div>
        <div className="lw-f">
          <span>Price</span>
          <input className="lw-in num" type="number" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Package price" />
          {priceChanged && stagesN > 0 && (
            <label className="lw-check">
              <input type="checkbox" checked={scale} onChange={(e) => setScale(e.target.checked)} /> Scale its {stagesN} stage budget{stagesN === 1 ? "" : "s"} ({fmt(budgetNow)}) to the new price
            </label>
          )}
        </div>
        {idx > 0 && (
          <div className="lw-f">
            <span>Starts</span>
            <span className="pkw-start">
              <select className="lw-in" value={startMode} onChange={(e) => setStartMode(e.target.value)} aria-label="Package start">
                <option value="rehab">With the rehab</option>
                {all.filter((x) => x.id !== pkId).length > 0 && <option value="after">After another package</option>}
                <option value="date">On a date</option>
              </select>
              {startMode === "after" && (
                <select className="lw-in" value={after} onChange={(e) => setAfter(e.target.value)} aria-label="Starts after">
                  {all
                    .filter((x) => x.id !== pkId)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              )}
              {startMode === "date" && <input className="lw-in" type="date" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Start date" />}
            </span>
            <em className="lw-hint">Its payments in weeks count from this start.</em>
          </div>
        )}
        <div className="lw-f">
          <span>Payments in Lien waivers</span>
          <em className="lw-hint">
            {mine.length ? `${mine.length} payment${mine.length === 1 ? "" : "s"}, ${fmt(mine.reduce((t, p) => t + num(p.amount), 0))}` : "None yet."}
          </em>
          {changedWho && loose.length > 0 && (
            <label className="lw-check">
              <input type="checkbox" checked={dropOld} onChange={(e) => setDropOld(e.target.checked)} /> Remove the {loose.length} payment{loose.length === 1 ? "" : "s"} from {pkWho(k) || "the bid"}'s schedule (nothing sent or paid)
            </label>
          )}
          {!mine.length && bidPays.length > 0 && isBidder && status !== "dropped" && (
            <label className="lw-check">
              <input type="checkbox" checked={addBid} onChange={(e) => setAddBid(e.target.checked)} /> Add the bid's {bidPays.length} payments ({fmt(bidPays.reduce((t, p) => t + num(p.amount), 0))}) to Lien waivers
            </label>
          )}
          {onReadOffer && status !== "dropped" && (
            <button className="link-btn pkw-read" onClick={() => (save(), onReadOffer(pkId))} title="Saves the changes above first">
              Read {changedWho || !isBidder ? (who.company || who.name ? `${who.company || who.name}'s` : "another contractor's") : "a new"} offer or agreement for this package
            </button>
          )}
        </div>
      </div>
      <div className="lw-win-f">
        <button style={btnGhost()} onClick={onClose}>
          Cancel
        </button>
        <button style={btnPrimary()} onClick={save}>
          Save
        </button>
      </div>
    </Modal>
  );
}
