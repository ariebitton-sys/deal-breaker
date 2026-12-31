// ============================================================================
// v26 — PIPELINE UI (part B): Portfolio home screen
// ============================================================================
// [label, value, color, a smaller note after it]
// v151: the profit is the one every dashboard shows (dealProfit): an active deal's forecast, with its plan
const profitRow = (s) => {
  const v = dealProfit(s);
  const active = ACTIVE_STAGES.includes(s.st);
  const plan = dealPlan(s);
  // v162: just "Profit": six columns are narrower, and the column's own line says if it's a forecast
  return ["Profit", v == null ? (dealWaiting(s) ? "Reading…" : "Not completed") : fmt(v), v > 0 ? T.green : v == null ? null : T.red, active && v != null && plan != null && Math.abs(plan - v) >= 1 ? `plan ${fmtK(plan)}` : ""];
};
function cardRows(s, today) {
  const st = s.st;
  if (st === "walk") {
    const v = visitOf(s, today);
    return [
      ["Visit", v.set ? visitWhen(v).replace(/ (?=[AP]M$)/, "\u00a0") : "No date yet", !v.set || (!v.past && v.days <= 2) ? T.amber : null],
      !v.past ? ["Going", s.vw || "Nobody yet", s.vw ? null : T.amber] : offerOut(s.oa, s.os) ? ["Last offer", `${fmt(s.oa)}${s.os ? `, ${s.os}` : ""}`] : ["Decision", "Waiting", T.amber],
      profitRow(s),
      ["Purchase", fmtK(s.pp)],
      ["ARV", fmtK(s.arv)],
    ];
  }
  if (st === "analyzing")
    return [
      profitRow(s),
      // v155: a line for each number: two of them side by side broke in the middle of the card
      ["Purchase", fmtK(s.pp)],
      ["ARV", fmtK(s.arv)],
      s.oa ? ["Last offer", `${fmt(s.oa)}${s.os ? `, ${s.os}` : ""}`] : ["Source", s.src || "—"],
    ];
  if (st === "contract") {
    const dc = daysBetween(today, s.ecd);
    return [
      ["Closing", s.ecd ? `${fmtDateShort(s.ecd)}, ${relDays(dc)}` : "—", dc != null && dc < 0 ? T.red : dc != null && dc <= 7 ? T.amber : null],
      ["Contract price", fmt(s.cp || s.pp)],
      profitRow(s),
    ];
  }
  if (st === "market") {
    const dom = daysBetween(s.ld, today);
    return [
      ["On market", dom != null && dom >= 0 ? `${dom} day${dom === 1 ? "" : "s"}` : "—", dom > 60 ? T.red : dom > 30 ? T.amber : null],
      ["List price", s.olp && s.olp !== s.lp ? `${fmt(s.lp)} (was ${fmtK(s.olp)})` : fmt(s.lp)],
      ...(s.bcd ? [["Sale pending", s.bec ? `closing ${fmtDateShort(s.bec)}` : "under contract", T.green]] : []),
      profitRow(s),
    ];
  }
  if (st === "sold") {
    const plan = s.bnp != null ? s.bnp : s.np;
    const v = s.ap != null && plan != null ? s.ap - plan : null;
    const months = s.acd && s.sd ? monthsBetween(s.acd, s.sd) : null;
    return [
      ["Actual profit", s.ap != null ? fmt(s.ap) : "—", s.ap > 0 ? T.green : T.red, s.nf ? "not final" : ""],
      ["vs plan", v != null ? (v >= 0 ? "+" : "") + fmt(v) : "—", v != null ? (v >= 0 ? T.green : T.red) : null],
      ["Sold", fmtDate(s.sd)],
      ...(months != null ? [["Held", `${months.toFixed(1)} months`]] : []),
    ];
  }
  if (st === "dead")
    return [
      ["Reason", s.dr || "—"],
      ...(s.lpr ? [["Went for", fmt(s.lpr), null, s.lpr > (s.lbo || 0) && s.lbo ? `our best ${fmtK(s.lbo)}` : ""]] : []),
      ["Since", fmtDate(s.dd)],
      ["Was", stageMeta(s.dfs || "analyzing").label],
    ];
  return [];
}
function DealCard({ d, today, onOpen }) {
  const s = d.s;
  if (!s)
    return (
      <div className="deal-card is-loading">
        <div className="dc-street">{d.street}</div>
        <div className="dc-city">{d.city}</div>
        <div className="dc-foot">Reading…</div>
      </div>
    );
  const att = d.att;
  const spentPct = s.rb > 0 ? Math.round(((s.rsp || 0) / s.rb) * 100) : null;
  // rehab time counts from the actual start; before that, the days since closing are waiting time
  const rehabWait = s.st === "rehab" && !s.rs ? daysBetween(s.acd, today) : null;
  const rehabDay = s.st === "rehab" && s.rs ? daysBetween(s.rs, today) : null;
  const rehabPlan = s.st === "rehab" && s.rs ? daysBetween(s.rs, s.rte) : null;
  const u = d.f.lastModifyingUser;
  const red = att.some((a) => a.lvl === "red");
  return (
    <button onClick={() => onOpen(d.f)} className="deal-card" style={stageVars(s.st)}>
      {/* v155: the column's title says the stage; the card's own room is for the name and the grade */}
      <div className="dc-top">
        <span className="dc-street">{d.street}</span>
        {dealGrade(s) && (
          <span className={"dc-grade " + gradeTone(dealGrade(s))} title="Deal grade">
            {dealGrade(s) === "REJECT" ? "Reject" : dealGrade(s)}
          </span>
        )}
      </div>
      <div className="dc-id">
        <div className="dc-city">
          {d.city || " "}
          {d.dup && <DupTag />}
        </div>
        {att.length > 0 && (
          <span className={"dc-alert" + (red ? " red" : "")} title={att.map((a) => a.text).join("\n")}>
            {att.length} {att.length === 1 ? "alert" : "alerts"}
          </span>
        )}
      </div>
      {s.st === "rehab" ? (
        <div className="dc-rows">
          <div className="dc-meter">
            <div className="dc-row">
              <span>Budget</span>
              <b style={{ color: spentPct > 110 ? T.red : spentPct > 100 ? T.amber : undefined }}>
                {spentPct != null ? `${fmtK(s.rsp || 0)} of ${fmtK(s.rb)}` : "—"}
              </b>
            </div>
            <Bar pct={spentPct} color={spentPct > 110 ? T.red : spentPct > 100 ? T.amber : T.navy} marker={s.mp} h={4} />
          </div>
          <div className="dc-meter">
            <div className="dc-row">
              <span>Work complete</span>
              <b>{s.mp != null ? `${s.mp}%` : "—"}</b>
            </div>
            <Bar pct={s.mp} color={T.green} h={4} />
          </div>
          <div className="dc-row">
            <span>Schedule</span>
            <b style={{ color: (rehabPlan != null && rehabDay > rehabPlan) || rehabWait > 30 ? T.red : rehabWait > 14 ? T.amber : undefined }}>
              {rehabDay != null
                ? `Day ${Math.max(0, rehabDay)}${rehabPlan ? ` of ${rehabPlan}` : ""}`
                : rehabWait != null
                  ? `Not started, ${Math.max(0, rehabWait)}d since closing`
                  : "Not started"}
            </b>
          </div>
          {[profitRow(s)].map(([k, v, c, note]) => (
            <div key={k} className="dc-row">
              <span>{k}</span>
              <b style={{ color: c === T.red ? c : undefined }}>
                {v}
                {note && <small>{note}</small>}
              </b>
            </div>
          ))}
        </div>
      ) : (
        <div className="dc-rows">
          {cardRows(s, today).map(([k, v, c, note]) => (
            <div key={k} className="dc-row">
              <span>{k}</span>
              <b style={{ color: c === T.green ? undefined : c || undefined }}>
                {v}
                {note && <small>{note}</small>}
              </b>
            </div>
          ))}
        </div>
      )}
      <div className="dc-foot">
        Updated {d.f.modifiedTime ? fmtDateShort(isoOf(new Date(d.f.modifiedTime))) : "—"}
        {u && (u.displayName || u.emailAddress) ? `, ${String(u.displayName || nameOnly(u.emailAddress)).split(/\s+/)[0]}` : ""}
      </div>
    </button>
  );
}
