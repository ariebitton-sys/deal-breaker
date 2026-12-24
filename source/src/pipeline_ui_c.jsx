// ============================================================================
// v26 — PIPELINE UI (part C): Flip Management tab
// ============================================================================
function MiniRow({ label, value, color, strong }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "5px 0", borderBottom: `1px solid ${T.border}`, gap: 10 }}>
      <span style={{ fontSize: "calc(13.5px * var(--fs, 1))", color: strong ? T.txt : T.txtDim, fontWeight: strong ? 700 : 400 }}>{label}</span>
      <span style={{ fontSize: strong ? "calc(15px * var(--fs, 1))" : "calc(14px * var(--fs, 1))", fontFamily: MONO, fontWeight: strong ? 800 : 600, color: color || T.txt, textAlign: "right" }}>{value}</span>
    </div>
  );
}

// ----- Analyzing: source & offers we sent -----
// `past`: the deal has moved beyond analyzing, so the offers are history and the form stays folded.
// v100: `lead` (who brought the deal, by its source) goes between the source and the offers
function OffersMade({ mgmt, upd, addLog, past, lead }) {
  const [d, setD] = useState({ date: todayISO(), amount: 0, status: "Sent", note: "" });
  const [adding, setAdding] = useState(!past);
  const add = () => {
    if (!(d.amount > 0)) return;
    upd("offers", [...mgmt.offers, { ...d, id: uid() }]);
    addLog(`Offer ${d.status.toLowerCase()}: ${fmt(d.amount)}${d.note ? ` — ${d.note}` : ""}`);
    setD({ date: todayISO(), amount: 0, status: "Sent", note: "" });
  };
  const setRow = (id, k, v) => upd("offers", mgmt.offers.map((o) => (o.id === id ? { ...o, [k]: v } : o)));
  return (
    <div>
      <SelectIn label="Deal source" value={mgmt.source} onChange={(v) => upd("source", v)} options={DEAL_SOURCES} placeholder="— select —" style={{ maxWidth: 280 }} />
      {lead}
      <div style={subHead()}>Offers we made</div>
      {mgmt.offers.length === 0 && <div style={{ fontSize: "calc(13px * var(--fs, 1))", color: T.txtMute, marginBottom: 8 }}>{past ? "No offers were logged for this deal." : "No offers logged yet."}</div>}
      {mgmt.offers.map((o) => (
        <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", borderBottom: `1px solid ${T.border}`, flexWrap: "wrap" }}>
          <span style={{ fontFamily: MONO, fontSize: "calc(12.5px * var(--fs, 1))", color: T.txtMute, width: 74 }}>{fmtDateShort(o.date)}</span>
          <span style={{ fontFamily: MONO, fontSize: "calc(14px * var(--fs, 1))", fontWeight: 700, width: 96 }}>{fmt(num(o.amount))}</span>
          <select value={o.status} onChange={(e) => setRow(o.id, "status", e.target.value)} aria-label={`Status of the ${fmt(num(o.amount))} offer`} style={{ ...inSt(), width: 120, padding: "4px 6px", fontSize: "calc(13px * var(--fs, 1))" }}>
            {OFFER_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <span style={{ flex: 1, fontSize: "calc(13px * var(--fs, 1))", color: T.txtDim, minWidth: 80 }}>{o.note}</span>
          <button onClick={() => upd("offers", mgmt.offers.filter((x) => x.id !== o.id))} style={iconBtn()}>
            ×
          </button>
        </div>
      ))}
      {!adding ? (
        <button className="link-btn" onClick={() => setAdding(true)} style={{ marginTop: 8, fontSize: "calc(13.5px * var(--fs, 1))" }}>
          Log an offer
        </button>
      ) : (
      <div className="offer-add" style={{ display: "grid", gap: 8, gridTemplateColumns: "130px 120px 120px 1fr auto", marginTop: 10, alignItems: "end" }}>
        <TextIn type="date" value={d.date} onChange={(v) => setD({ ...d, date: v })} style={{ marginBottom: 0 }} />
        <Field label="" value={d.amount} onChange={(v) => setD({ ...d, amount: v })} prefix="$" step={1000} />
        <SelectIn value={d.status} onChange={(v) => setD({ ...d, status: v })} options={OFFER_STATUSES} style={{ marginBottom: 12 }} />
        <TextIn value={d.note} onChange={(v) => setD({ ...d, note: v })} placeholder="Note (terms, agent…)" onKeyDown={(e) => e.key === "Enter" && add()} />
        <button onClick={add} style={{ ...smallBtn(T.go, "#fff"), marginBottom: 12, height: 38 }}>
          + Offer
        </button>
      </div>
      )}
    </div>
  );
}

// ----- Rehab: draws tracker (only when funding = lender draws) -----
function DrawsPanel({ draws, upd, m, drawFee, addLog }) {
  const [d, setD] = useState({ requested: todayISO(), amount: Math.round(m.drawAmount || 0), fee: drawFee || 0 });
  const loan = m.loanAmountRehab || 0;
  const received = draws.filter((x) => x.received).reduce((s, x) => s + num(x.amount), 0);
  const pending = draws.filter((x) => !x.received).reduce((s, x) => s + num(x.amount), 0);
  const fees = draws.reduce((s, x) => s + num(x.fee), 0);
  const add = () => {
    if (!(d.amount > 0)) return;
    upd("draws", [...draws, { id: uid(), requested: d.requested, amount: d.amount, fee: d.fee, received: "" }]);
    addLog(`Draw #${draws.length + 1} requested: ${fmt(d.amount)}`);
  };
  const setRow = (id, k, v) => upd("draws", draws.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
  return (
    <div style={{ marginTop: 14 }}>
      <div style={subHead(T.violet)}>Lender draws</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "calc(13px * var(--fs, 1))", color: T.txtDim, marginBottom: 4 }}>
        <span>
          Received <b style={{ fontFamily: MONO, color: T.txt }}>{fmt(received)}</b> of {fmt(loan)} rehab loan
          {pending > 0 && (
            <React.Fragment>
              {" "}
              , pending <b style={{ fontFamily: MONO, color: T.txt }}>{fmt(pending)}</b>
            </React.Fragment>
          )}
        </span>
        <span style={{ fontFamily: MONO }}>fees {fmt(fees)}</span>
      </div>
      <Bar pct={loan > 0 ? (received / loan) * 100 : 0} color={T.violet} marker={loan > 0 ? ((received + pending) / loan) * 100 : null} />
      <div style={{ marginTop: 8 }}>
        {draws.map((x, i) => (
          <div key={x.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", borderBottom: `1px solid ${T.border}`, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 800, fontSize: "calc(13px * var(--fs, 1))", width: 24, color: T.violet }}>#{i + 1}</span>
            <span style={{ fontFamily: MONO, fontSize: "calc(12.5px * var(--fs, 1))", color: T.txtMute, width: 64 }}>{fmtDateShort(x.requested)}</span>
            <span style={{ fontFamily: MONO, fontSize: "calc(14px * var(--fs, 1))", fontWeight: 700, width: 90 }}>{fmt(num(x.amount))}</span>
            <span style={{ fontSize: "calc(12px * var(--fs, 1))", color: T.txtMute }}>received</span>
            <input
              type="date"
              value={x.received || ""}
              onChange={(e) => {
                setRow(x.id, "received", e.target.value);
                if (e.target.value && !x.received) addLog(`Draw #${i + 1} received: ${fmt(num(x.amount))}`);
              }}
              style={{ ...inSt(), width: 140, padding: "4px 6px", fontSize: "calc(12.5px * var(--fs, 1))", fontFamily: MONO }}
            />
            {num(x.fee) > 0 && <span style={{ fontSize: "calc(12px * var(--fs, 1))", color: T.txtMute, fontFamily: MONO }}>fee {fmt(num(x.fee))}</span>}
            <span style={{ flex: 1 }} />
            <Chip color={x.received ? T.green : T.txtMute}>{x.received ? "Received" : "Pending"}</Chip>
            <button onClick={() => upd("draws", draws.filter((y) => y.id !== x.id))} style={iconBtn()}>
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="draw-add" style={{ display: "grid", gap: 8, gridTemplateColumns: "130px 1fr 1fr auto", marginTop: 10, alignItems: "end" }}>
        <TextIn label="Requested" type="date" value={d.requested} onChange={(v) => setD({ ...d, requested: v })} style={{ marginBottom: 12 }} />
        <Field label="Amount" value={d.amount} onChange={(v) => setD({ ...d, amount: v })} prefix="$" step={500} accent={T.violet} />
        <Field label="Draw fee" value={d.fee} onChange={(v) => setD({ ...d, fee: v })} prefix="$" step={25} />
        <button onClick={add} style={{ ...smallBtn(T.go, "#fff"), marginBottom: 12, height: 38 }}>
          + Draw
        </button>
      </div>
      <div style={{ fontSize: "calc(11.5px * var(--fs, 1))", color: T.txtMute }}>Log the draw fees in the Actuals Ledger (Financing) when they're charged.</div>
    </div>
  );
}

// ----- Project manager payments (Expenses page) -----
// The fee comes from Flip analysis; it's paid in installments tied to steps of the flip. Paying one
// logs it in the ledger under Services.
// v151: onFee: the fee is changed right here (a sold deal, whose Forecast tab is closed)
function PmPayments({ mgmt, upd, actuals, pushActuals, fee, feeNote, addLog, onEditFee, onFee, directory, onOpenContact, onGo }) {
  const today = todayISO();
  const [feeOpen, setFeeOpen] = useState(false);
  // v107: who the project manager is: the deal's contact with that role (the Project team); chosen or changed here too
  const contacts = mgmt.contacts || [];
  const pm = contacts.find((c) => ctHas(c, "Project manager") && (c.name || c.company)) || null;
  const [choosing, setChoosing] = useState(false);
  const dirList = ((directory && directory.contacts) || []).slice().sort((a, b) => ctLabel(a).localeCompare(ctLabel(b)));
  const pmPick = dirList.filter((x) => ctHas(x, "Project manager"));
  const otherPick = dirList.filter((x) => !ctHas(x, "Project manager"));
  const choosePm = (id) => {
    const x = dirList.find((y) => y.id === id);
    if (!x) return;
    let next = pm ? ctOffDeal(contacts, pm.id, "Project manager") : contacts;
    next = ctOnDeal(next, { name: x.name || "", company: x.company || "", phone: x.phone || "", email: x.email || "", dirId: x.id }, "Project manager");
    upd("contacts", next);
    addLog(`Project manager: ${ctLabel(x)}${pm ? ` (was ${ctLabel(pm)})` : ""}`);
    setChoosing(false);
  };
  // the fee as it stands, kept with the deal so the project manager's contact page can show what's left of it
  useEffect(() => {
    const f = Math.round((fee || 0) * 100) / 100;
    if (f > 0 && num(mgmt.pm && mgmt.pm.fee) !== f) upd("pm", { ...(mgmt.pm || {}), fee: f });
  }, [fee]);
  const plan = pmPlan(mgmt, actuals, fee, today);
  const list = (mgmt.pm && mgmt.pm.installments) || [];
  const [pay, setPay] = useState(null); // { id, date, amount }
  const setPm = (patch) => upd("pm", { ...(mgmt.pm || {}), ...patch });
  const setList = (next) => setPm({ installments: next });
  const edit = (id, patch) => setList(list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const n = list.length;
  const ms = (mgmt.rehab.milestones || []).filter((x) => x.label);
  const summary = () => list.map((x) => `${+(parseFloat(x.pct) || 0).toFixed(2)}% ${pmWhenLabel(x.when, mgmt, x).toLowerCase()}`).join(", ");
  const agree = () => {
    setPm({ terms: "agreed", agreedAt: today });
    addLog(`Project manager payment terms agreed (${fmt(fee)}): ${summary()}`);
  };
  const reopen = () => {
    setPm({ terms: "open" });
    addLog("Project manager payment terms reopened: nothing is due until they are agreed again");
  };
  const doPay = (r) => {
    const amt = Math.round((parseFloat(pay.amount) || 0) * 100) / 100;
    if (!(amt > 0)) return;
    pushActuals([
      {
        cat: "Services",
        label: `Project manager${pm ? ` (${pm.name || pm.company})` : ""}: installment ${r.i + 1} of ${n} (${pmWhenLabel(r.inst.when, mgmt, r.inst).toLowerCase()})`,
        amount: amt,
        date: pay.date || today,
        tag: "pm_fee",
        pmInst: r.inst.id,
        ...(pm ? { payee: ctWho(pm) } : {}),
      },
    ]);
    // paying means the terms were agreed
    if (!plan.agreed) setPm({ terms: "agreed", agreedAt: today });
    addLog(`Project manager paid ${fmt(amt)}: installment ${r.i + 1} of ${n}`);
    setPay(null);
  };
  const stTxt = (r) =>
    r.status === "paid"
      ? `Paid ${fmtDateShort(r.paid.date)}`
      : r.status === "due"
        ? `Due since ${fmtDateShort(r.due)}`
        : r.status === "draft"
          ? "Draft"
          : r.due
            ? `Due ${fmtDateShort(r.due)}`
            : "Not due yet";
  return (
    <section className="pm-pay" id="pm-payments">
      <div className="pm-pay-head">
        <span className="dp-ico t-violet">
          <Icon name="users" size={18} stroke={2} />
        </span>
        <div className="pm-pay-t">
          <h3>Project manager payments</h3>
          <div className="pm-who">
            {pm && !choosing ? (
              <React.Fragment>
                <span>Project manager:</span>
                {onOpenContact ? (
                  <button className="ct-name" onClick={() => onOpenContact(pm)} title={`Open ${ctLabel(pm)}`}>
                    {pm.name || pm.company}
                  </button>
                ) : (
                  <b>{pm.name || pm.company}</b>
                )}
                {dirList.length > 0 && (
                  <button className="pm-link" onClick={() => setChoosing(true)}>
                    Change
                  </button>
                )}
              </React.Fragment>
            ) : dirList.length > 0 ? (
              <React.Fragment>
                <select value="" onChange={(e) => e.target.value && choosePm(e.target.value)} aria-label="The project manager" autoFocus={choosing}>
                  <option value="">{pm ? "Change the project manager…" : "Who's the project manager?"}</option>
                  {pmPick.length > 0 && (
                    <optgroup label="Project managers">
                      {pmPick.map((x) => (
                        <option key={x.id} value={x.id}>
                          {ctPick(x)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherPick.length > 0 && (
                    <optgroup label="Everyone else">
                      {otherPick.map((x) => (
                        <option key={x.id} value={x.id}>
                          {ctPick(x)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {choosing && (
                  <button className="pm-link" onClick={() => setChoosing(false)}>
                    Cancel
                  </button>
                )}
              </React.Fragment>
            ) : (
              <span className="pm-who-none">Add the project manager on the Overview's Project team to tie the payments to them.</span>
            )}
          </div>
          {feeOpen && onFee ? (
            <p className="pm-fee-ed">
              Fee{" "}
              <FinNum
                value={fee}
                onCommit={(v) => {
                  if (v !== fee) onFee(v);
                  setFeeOpen(false);
                }}
                prefix="$"
                label="The project manager's fee"
              />{" "}
              <button className="pm-link" onClick={() => setFeeOpen(false)}>
                Done
              </button>
            </p>
          ) : (
            <p>
              Fee {fmt(fee)} ({feeNote}), paid out of pocket.{" "}
              <button className="pm-link" onClick={() => (onFee ? setFeeOpen(true) : onEditFee())}>
                Change the fee
              </button>
            </p>
          )}
        </div>
        <div className="pm-pay-sum">
          <b>{fmt(plan.paidTotal)}</b>
          <span>paid of {fmt(fee)}</span>
        </div>
      </div>
      {plan.agreed ? (
        <div className="pm-terms ok">
          <span>
            <Icon name="check" size={14} /> Terms agreed{mgmt.pm && mgmt.pm.agreedAt ? ` ${fmtDate(mgmt.pm.agreedAt)}` : ""}. Each payment comes up on the task board when it falls due.
          </span>
          <button className="pm-link" onClick={reopen}>
            Edit terms
          </button>
        </div>
      ) : (
        <div className="pm-terms open">
          <div className="pm-terms-t">
            <b>Payment terms not agreed yet.</b> Nothing is due and no reminders go out until you confirm them. Pick a schedule or set the installments below, then confirm.
          </div>
          <div className="pm-terms-a">
            {PM_PRESETS(mgmt).map(([k, l, mk]) => (
              <button key={k} className="pm-preset" onClick={() => setList(mk())}>
                {l}
              </button>
            ))}
            <span style={{ flex: 1 }} />
            <button onClick={agree} style={smallBtn(T.go, "#fff")} disabled={!list.length || Math.abs(plan.pctTotal - 100) > 0.01} title={Math.abs(plan.pctTotal - 100) > 0.01 ? "The installments must add up to 100%" : "Confirm these payment terms"}>
              Terms agreed
            </button>
          </div>
        </div>
      )}
      {(() => {
        // v153: the videos' warning, where the money goes out: a stage marked done that a later video shows still going on
        const vid = plan.rows.some((r) => !r.paid) ? vcBeforePaying(mgmt) : null;
        if (!vid) return null;
        return (
          <PayWarns
            list={[
              {
                k: "vid",
                bad: true,
                text: `Marked done, but ${vid.day ? `the video of ${fmtDateShort(vid.day)}` : "the newest video"} shows work still going on: ${vid.names}`,
                act: onGo ? ["Progress check", () => onGo("progress")] : null,
              },
            ]}
          />
        );
      })()}
      <div className="pm-inst-list">
        {plan.rows.map((r) => (
          <div key={r.inst.id} className={"pm-inst is-" + r.status}>
            <span className="pm-inst-n">{r.i + 1}</span>
            <span className="pm-inst-when">
              <select
                value={r.inst.when}
                onChange={(e) => edit(r.inst.id, { when: e.target.value, ...(e.target.value === "date" && !r.inst.on ? { on: today } : {}) })}
                aria-label={`Installment ${r.i + 1}: when it's due`}
                disabled={!!r.paid}
              >
                {PM_WHEN.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
                <option value="date">On a date</option>
                {ms.length > 0 && (
                  <optgroup label="When a rehab milestone is done">
                    {ms.map((x) => (
                      <option key={x.id} value={"ms:" + x.id}>
                        {x.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {r.inst.when === "date" && !r.paid && <input type="date" value={r.inst.on || ""} onChange={(e) => edit(r.inst.id, { on: e.target.value })} aria-label={`Installment ${r.i + 1}: date`} />}
            </span>
            <label className="pm-inst-pct">
              <input
                type="number"
                min="0"
                max="100"
                value={r.inst.pct}
                onChange={(e) => edit(r.inst.id, { pct: e.target.value === "" ? "" : Math.max(0, parseFloat(e.target.value) || 0) })}
                aria-label={`Installment ${r.i + 1}: share of the fee`}
                disabled={!!r.paid}
              />
              %
            </label>
            <span className="pm-inst-amt">{fmt(r.paid ? parseFloat(r.paid.amount) || 0 : r.amount)}</span>
            <span className="pm-inst-st">{stTxt(r)}</span>
            {r.paid ? (
              <span className="pm-inst-act" />
            ) : pay && pay.id === r.inst.id ? (
              <span className="pm-inst-act pm-pay-form">
                <input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} aria-label="Payment date" />
                <input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} aria-label="Amount paid" />
                <button onClick={() => doPay(r)} style={smallBtn(T.go, "#fff")}>
                  Log
                </button>
                <button onClick={() => setPay(null)} style={smallBtn(T.glass, T.txtDim)}>
                  Cancel
                </button>
              </span>
            ) : (
              <span className="pm-inst-act">
                <button onClick={() => setPay({ id: r.inst.id, date: today, amount: r.amount })} style={smallBtn(r.status === "due" ? T.go : T.glass, r.status === "due" ? "#fff" : T.txtDim)}>
                  Log payment
                </button>
                <button className="pm-x" onClick={() => setList(list.filter((x) => x.id !== r.inst.id))} title="Remove installment" aria-label={`Remove installment ${r.i + 1}`}>
                  ×
                </button>
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="pm-pay-foot">
        <button onClick={() => setList([...list, { id: uid(), when: "sold", pct: Math.max(0, 100 - plan.pctTotal) }])} style={smallBtn(T.glass, T.blue)}>
          + Add installment
        </button>
        {Math.abs(plan.pctTotal - 100) > 0.01 && <span className="pm-warn">Installments add up to {+plan.pctTotal.toFixed(2)}% of the fee, not 100%.</span>}
      </div>
    </section>
  );
}

// ----- Rehab section -----
function RehabSection({ mgmt, setMgmt, upd, m, uwBaseline, actuals, rehabFunding, drawFee, addLog, by, onImportSow, onSchedule }) {
  const today = todayISO();
  const r = mgmt.rehab;
  const budget = uwBaseline ? uwBaseline.m.repair : m.repair;
  const spent = sumActuals(actuals, "Rehab / Construction");
  const spentPct = budget > 0 ? (spent / budget) * 100 : null;
  const mp = milestonePct(r.milestones);
  const msBudget = r.milestones.reduce((t, x) => t + (num(x.budget) || 0), 0);
  const rc = rehabClock(mgmt, today);
  const plan = rc.plan;
  const elapsed = rc.day;
  // v88: the planned start (what the Schedule and the payments tied to it count from until work starts)
  const planned = (r.sched && r.sched.start) || "";
  const sa = rehabStartActs(mgmt, setMgmt, addLog);
  const [startOn, setStartOn] = useState(() => (planned && planned <= today ? planned : today));
  return (
    <div>
      <div className="field-grid-2" style={grid2}>
        <TextIn label="Purchase closed on" type="date" value={mgmt.closing.date} onChange={(v) => upd("closing.date", v)} />
        <Field label="Final purchase price" value={num(mgmt.closing.price)} onChange={(v) => upd("closing.price", v)} prefix="$" step={1000} />
        <TextIn label="Rehab start" type="date" value={r.startDate} onChange={(v) => upd("rehab.startDate", v)} />
        <TextIn label="Target completion" type="date" value={r.targetEnd} onChange={(v) => upd("rehab.targetEnd", v)} />
        <TextIn label="Actual completion" type="date" value={r.endDate} onChange={(v) => upd("rehab.endDate", v)} hint={r.endDate ? "" : "set when work is done"} />
      </div>
      {rc.waiting ? (
        <div className="rehab-wait">
          <div>
            <b>The rehab hasn't started.</b>{" "}
            {rc.gap != null ? `${rc.gap} day${rc.gap === 1 ? "" : "s"} since closing. ` : ""}
            These days are measured on their own: they count as hold time, not rehab time.
            <div className="rehab-plan">
              <span>Planned start</span>
              <input type="date" value={planned} onChange={(e) => sa.plan(e.target.value)} aria-label="Planned start" />
              <em>{planned ? "the Schedule and the contractor's payment dates count from it" : "not set: the Schedule and the contractor's payment dates count from today"}</em>
            </div>
          </div>
          <span className="rehab-wait-act">
            <span className="rehab-wait-l">Started on</span>
            <input type="date" value={startOn} onChange={(e) => setStartOn(e.target.value)} aria-label="Rehab start date" />
            <button
              onClick={() => {
                const d = startOn || today;
                const g = mgmt.closing.date ? Math.max(0, daysBetween(mgmt.closing.date, d)) : null;
                upd("rehab.startDate", d);
                addLog(`Rehab started on ${fmtDate(d)}${g != null ? `, ${g} day${g === 1 ? "" : "s"} after closing` : ""}`);
              }}
              style={smallBtn(T.go, "#fff")}
            >
              Mark rehab started
            </button>
          </span>
        </div>
      ) : rehabStartAuto(mgmt) ? (
        <RehabStartFix mgmt={mgmt} onUnstart={sa.unstart} onKeep={sa.keep} />
      ) : (
        rc.gap != null && (
          <div className="rehab-gap">
            Started {rc.gap} day{rc.gap === 1 ? "" : "s"} after closing{rc.day != null ? `; ${rc.day} day${rc.day === 1 ? "" : "s"} of rehab${r.endDate ? "" : " so far"}` : ""}.
            {!r.endDate && !r.milestones.some((x) => x.status && x.status !== "todo") && (
              <React.Fragment>
                {" "}
                <button className="link-btn" onClick={sa.unstart} title="Clears the start date: the deal waits for the rehab again, and the Schedule counts from the planned start">
                  Not started yet?
                </button>
              </React.Fragment>
            )}
          </div>
        )
      )}
      {/* v95: the rehab's stages (the contractor's sections) and their progress live on the Schedule */}
      <div className="stp-ms">
        <span>
          <b>Rehab stages:</b> {r.milestones.length ? `${r.milestones.filter((x) => x.status === "done").length} of ${r.milestones.length} done${mp != null ? `, ${mp}% of the work` : ""}` : "none yet"}
          {msBudget > 0 ? `, SOW budget ${fmt(msBudget)}` : ""}. Their dates and progress are on the Schedule.
        </span>
        <span className="stp-ms-acts">
          {onSchedule && (
            <button onClick={onSchedule} style={smallBtn(T.glass, T.txt)}>
              Open the Schedule
            </button>
          )}
          {onImportSow && (
            <button onClick={onImportSow} style={smallBtn(T.glass, T.violet)}>
              Read SOW
            </button>
          )}
        </span>
      </div>
      {rehabFunding === "draws" && <DrawsPanel draws={mgmt.draws} upd={upd} m={m} drawFee={drawFee} addLog={addLog} />}
    </div>
  );
}

// ----- On Market section -----
// v151: its profit, break-even and cost of waiting are the forecast's (fcCtx, while the deal is on the market); they were
// worked out from the Flip analysis, with another hold time and another loan
function MarketSection({ mgmt, upd, fcCtx, addLog }) {
  const today = todayISO();
  const L = mgmt.listing;
  const B = mgmt.buyer;
  const [np, setNp] = useState({ date: today, price: 0 });
  const [off, setOff] = useState({ date: today, buyer: "", amount: 0, financing: "Cash", status: "Received" });
  const listPrice = num(L.price);
  const fcm = fcCtx ? fcMain(fcCtx) : null;
  const profitAt = (price) => fcCompute({ ...fcm.sc, price, saleDate: fcm.f.saleDate }, fcCtx).profit;
  const atList = fcm && listPrice > 0 && Math.abs(listPrice - fcm.f.price) >= 1 ? profitAt(listPrice) : null;
  const dom = daysBetween(L.date, B.date || today);
  const changePrice = () => {
    if (!(np.price > 0)) return;
    const prices = L.prices.length ? L.prices : listPrice > 0 ? [{ date: L.date || today, price: listPrice }] : [];
    upd("listing", { ...L, price: np.price, prices: [...prices, { date: np.date, price: np.price }] });
    addLog(`List price ${np.price < listPrice ? "reduced" : "changed"}: ${fmt(listPrice)} → ${fmt(np.price)}`);
    setNp({ date: today, price: 0 });
  };
  const addOffer = () => {
    if (!(off.amount > 0)) return;
    upd("listing.offers", [...L.offers, { ...off, id: uid() }]);
    addLog(`Offer received: ${fmt(off.amount)} (${off.financing})${off.buyer ? ` from ${off.buyer}` : ""}`);
    setOff({ date: today, buyer: "", amount: 0, financing: "Cash", status: "Received" });
  };
  const acceptOffer = (o) => {
    upd("buyer", { ...B, date: today, price: num(o.amount), financing: o.financing, expectedClosing: B.expectedClosing || addDaysISO(today, 30) });
    upd("listing.offers", L.offers.map((x) => (x.id === o.id ? { ...x, status: "Accepted" } : x)));
    addLog(`Accepted offer ${fmt(num(o.amount))} — sale pending`);
  };
  return (
    <div>
      <div className="field-grid-2" style={grid2}>
        <TextIn label="List date" type="date" value={L.date} onChange={(v) => upd("listing.date", v)} />
        <TextIn label="Listing agent" value={L.agent} onChange={(v) => upd("listing.agent", v)} placeholder="Name / brokerage" />
      </div>
      <div style={{ background: T.inputBg, borderRadius: 4, padding: "10px 14px", marginBottom: 10 }}>
        <MiniRow label="Current list price" value={fmt(listPrice)} strong />
        <MiniRow label={`Days on market${B.date ? " (until contract)" : ""}`} value={dom != null ? String(dom) : "—"} color={dom > 60 ? T.red : dom > 30 ? T.amber : null} />
        {fcm && (
          <React.Fragment>
            <MiniRow
              label={`Forecast profit: ${fmt(fcm.f.price)} on ${fmtDate(fcm.f.saleDate)}${fcSource(mgmt, fcm.sc) ? `, ${fcSource(mgmt, fcm.sc)}` : ""}`}
              value={fmt(fcm.f.profit)}
              color={fcm.f.profit >= 0 ? T.green : T.red}
            />
            {atList != null && <MiniRow label="Profit at the list price, on the same day" value={fmt(atList)} color={atList >= 0 ? T.green : T.red} />}
            <MiniRow label="Break-even sale price" value={fmt(fcm.f.breakEven)} />
            <MiniRow label="Each extra month costs" value={fmt(fcMonthCost(fcCtx, fcm))} />
          </React.Fragment>
        )}
      </div>
      <div style={subHead(STAGES[3].color)}>Price changes</div>
      {L.prices.map((p, i) => {
        const prevP = i > 0 ? num(L.prices[i - 1].price) : null;
        const dlt = prevP != null ? num(p.price) - prevP : null;
        return (
          <div key={i} style={{ display: "flex", gap: 10, fontSize: "calc(13.5px * var(--fs, 1))", padding: "4px 0", borderBottom: `1px solid ${T.border}` }}>
            <span style={{ fontFamily: MONO, color: T.txtMute, width: 74 }}>{fmtDateShort(p.date)}</span>
            <span style={{ fontFamily: MONO, fontWeight: 700 }}>{fmt(num(p.price))}</span>
            {dlt != null && <span style={{ fontFamily: MONO, color: dlt < 0 ? T.red : T.green }}>{(dlt >= 0 ? "+" : "") + fmt(dlt)}</span>}
            {i === 0 && <span style={{ color: T.txtMute }}>original</span>}
          </div>
        );
      })}
      <div className="price-add" style={{ display: "grid", gap: 8, gridTemplateColumns: "130px 1fr auto", marginTop: 8, alignItems: "end" }}>
        <TextIn type="date" value={np.date} onChange={(v) => setNp({ ...np, date: v })} />
        <Field label="" value={np.price} onChange={(v) => setNp({ ...np, price: v })} prefix="$" step={1000} hint={np.price > 0 && fcm ? `profit at this price: ${fmt(profitAt(np.price))}` : undefined} />
        <button onClick={changePrice} style={{ ...smallBtn(T.go, "#fff"), marginBottom: 12, height: 38 }}>
          Change price
        </button>
      </div>

      <div style={subHead(STAGES[3].color)}>Offers received</div>
      {L.offers.length === 0 && <div style={{ fontSize: "calc(13px * var(--fs, 1))", color: T.txtMute, marginBottom: 6 }}>No offers yet.</div>}
      {L.offers.map((o) => (
        <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", borderBottom: `1px solid ${T.border}`, flexWrap: "wrap" }}>
          <span style={{ fontFamily: MONO, fontSize: "calc(12.5px * var(--fs, 1))", color: T.txtMute, width: 64 }}>{fmtDateShort(o.date)}</span>
          <span style={{ fontFamily: MONO, fontSize: "calc(14px * var(--fs, 1))", fontWeight: 700, width: 92 }}>{fmt(num(o.amount))}</span>
          <span style={{ fontSize: "calc(13px * var(--fs, 1))", color: T.txtDim }}>{o.financing}</span>
          <span style={{ flex: 1, fontSize: "calc(13px * var(--fs, 1))", color: T.txtDim, minWidth: 60 }}>{o.buyer}</span>
          <select
            value={o.status}
            onChange={(e) => upd("listing.offers", L.offers.map((x) => (x.id === o.id ? { ...x, status: e.target.value } : x)))}
            style={{ ...inSt(), width: 112, padding: "4px 6px", fontSize: "calc(13px * var(--fs, 1))" }}
          >
            {["Received", "Countered", "Accepted", "Rejected"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          {!B.date && o.status !== "Rejected" && (
            <button onClick={() => acceptOffer(o)} style={smallBtn(`${T.green}1a`, T.green)}>
              Accept
            </button>
          )}
          <button onClick={() => upd("listing.offers", L.offers.filter((x) => x.id !== o.id))} style={iconBtn()}>
            ×
          </button>
        </div>
      ))}
      <div className="offer-in-add" style={{ display: "grid", gap: 8, gridTemplateColumns: "130px 1fr 120px 1fr auto", marginTop: 8, alignItems: "end" }}>
        <TextIn type="date" value={off.date} onChange={(v) => setOff({ ...off, date: v })} />
        <Field label="" value={off.amount} onChange={(v) => setOff({ ...off, amount: v })} prefix="$" step={1000} />
        <SelectIn value={off.financing} onChange={(v) => setOff({ ...off, financing: v })} options={BUYER_FINANCING} />
        <TextIn value={off.buyer} onChange={(v) => setOff({ ...off, buyer: v })} placeholder="Buyer / agent" onKeyDown={(e) => e.key === "Enter" && addOffer()} />
        <button onClick={addOffer} style={{ ...smallBtn(T.go, "#fff"), marginBottom: 12, height: 38 }}>
          + Offer
        </button>
      </div>

      <div style={{ ...subHead(T.green), display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>Buyer under contract {B.date ? "(sale pending)" : ""}</span>
        {B.date && (
          <button
            onClick={() => {
              upd("buyer", { date: "", price: 0, expectedClosing: "", financing: "", inspectionEnd: "" });
              addLog("Buyer contract cancelled — back on market");
            }}
            style={smallBtn(T.glass, T.red)}
          >
            Contract fell through
          </button>
        )}
      </div>
      <div className="field-grid-2" style={grid2}>
        <TextIn label="Contract date" type="date" value={B.date} onChange={(v) => upd("buyer.date", v)} />
        <Field label="Contract price" value={num(B.price)} onChange={(v) => upd("buyer.price", v)} prefix="$" step={1000} accent={T.green} />
        <TextIn label="Buyer inspection ends" type="date" value={B.inspectionEnd} onChange={(v) => upd("buyer.inspectionEnd", v)} />
        <TextIn label="Expected closing" type="date" value={B.expectedClosing} onChange={(v) => upd("buyer.expectedClosing", v)} />
        <SelectIn label="Buyer financing" value={B.financing} onChange={(v) => upd("buyer.financing", v)} options={BUYER_FINANCING} placeholder="—" />
      </div>
    </div>
  );
}

// ----- Sold: original underwriting vs actual -----
function SoldSection({ mgmt, upd, m, uwBaseline, actuals, actualSale, setActualSale, arv, holdMonths, purchase }) {
  const cat = (c) => sumActuals(actuals, c);
  const plan = uwBaseline ? uwBaseline.m : m;
  const planArv = uwBaseline ? uwBaseline.inputs.arv : arv;
  const planHold = uwBaseline ? uwBaseline.inputs.holdMonths : holdMonths;
  const spent = sumActuals(actuals);
  const actualProfit = actualSale - spent;
  const actualHold = monthsBetween(mgmt.closing.date, mgmt.sale.date);
  const fg = gradeDeal({
    repair: cat("Rehab / Construction"),
    holdMonths: actualHold || 0,
    netProfit: actualProfit,
    purchase: num(mgmt.closing.price) || purchase,
    arv: actualSale,
  });
  const rows = [
    ["Sale price", planArv, actualSale, 1],
    ["Acquisition (price + closing)", plan.purchase + plan.totalBuying, cat("Acquisition"), -1],
    ["Rehab", plan.repair, cat("Rehab / Construction"), -1],
    ["Financing", plan.totalFinancing, cat("Financing"), -1],
    ["Holding", plan.totalHolding, cat("Holding"), -1],
    ["Selling", plan.totalSelling, cat("Selling"), -1],
    ["Services & other", plan.pmFee || 0, cat("Services") + cat("Other"), -1],
  ];
  const cell = { fontFamily: MONO, fontSize: "calc(13.5px * var(--fs, 1))", textAlign: "right", padding: "6px 4px" };
  return (
    <div>
      <div className="field-grid-2" style={grid2}>
        <TextIn label="Sale closed on" type="date" value={mgmt.sale.date} onChange={(v) => upd("sale.date", v)} />
        <Field label="Final sale price (gross)" value={actualSale} onChange={setActualSale} prefix="$" step={1000} accent={T.green} />
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 4 }}>
          <thead>
            <tr style={{ fontSize: "calc(13px * var(--fs, 1))", fontWeight: 500, color: T.txtMute }}>
              <th style={{ textAlign: "left", padding: "4px" }}></th>
              <th style={{ textAlign: "right", padding: "4px" }}>{uwBaseline ? "Original plan" : "Plan (current)"}</th>
              <th style={{ textAlign: "right", padding: "4px" }}>Actual</th>
              <th style={{ textAlign: "right", padding: "4px" }}>Variance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([l, p, a, dir]) => {
              const v = a - p;
              const good = dir > 0 ? v >= 0 : v <= 0;
              return (
                <tr key={l} style={{ borderTop: `1px solid ${T.border}` }}>
                  <td style={{ fontSize: "calc(13.5px * var(--fs, 1))", color: T.txtDim, padding: "6px 4px" }}>{l}</td>
                  <td style={cell}>{fmt(p)}</td>
                  <td style={cell}>{fmt(a)}</td>
                  <td style={{ ...cell, fontWeight: 700, color: Math.abs(v) < 1 ? T.txtMute : good ? T.green : T.red }}>{(v > 0 ? "+" : "") + fmt(v)}</td>
                </tr>
              );
            })}
            <tr style={{ borderTop: `2px solid ${T.borderHi}` }}>
              <td style={{ fontSize: "calc(14.5px * var(--fs, 1))", fontWeight: 800, padding: "8px 4px" }}>Net profit</td>
              <td style={{ ...cell, fontWeight: 800 }}>{fmt(plan.netProfit)}</td>
              <td style={{ ...cell, fontWeight: 800, color: actualProfit >= 0 ? T.green : T.red }}>{fmt(actualProfit)}</td>
              <td style={{ ...cell, fontWeight: 800, color: actualProfit - plan.netProfit >= 0 ? T.green : T.red }}>
                {(actualProfit - plan.netProfit > 0 ? "+" : "") + fmt(actualProfit - plan.netProfit)}
              </td>
            </tr>
            <tr style={{ borderTop: `1px solid ${T.border}` }}>
              <td style={{ fontSize: "calc(13.5px * var(--fs, 1))", color: T.txtDim, padding: "6px 4px" }}>Hold time, closing to sale</td>
              <td style={cell}>{planHold} mo</td>
              <td style={cell}>{actualHold != null ? actualHold.toFixed(1) + " mo" : "—"}</td>
              <td style={{ ...cell, color: actualHold != null ? (actualHold <= planHold ? T.green : T.red) : T.txtMute }}>
                {actualHold != null ? (actualHold - planHold > 0 ? "+" : "") + (actualHold - planHold).toFixed(1) + " mo" : ""}
              </td>
            </tr>
            {(() => {
              // the hold split: waiting for the rehab to start, then the rehab itself
              const g = mgmt.closing.date && mgmt.rehab.startDate ? Math.max(0, daysBetween(mgmt.closing.date, mgmt.rehab.startDate)) : null;
              const rd = mgmt.rehab.startDate && mgmt.rehab.endDate ? Math.max(0, daysBetween(mgmt.rehab.startDate, mgmt.rehab.endDate)) : null;
              const rp = mgmt.rehab.startDate && mgmt.rehab.targetEnd ? daysBetween(mgmt.rehab.startDate, mgmt.rehab.targetEnd) : null;
              return (
                <React.Fragment>
                  <tr style={{ borderTop: `1px solid ${T.border}` }}>
                    <td style={{ fontSize: "calc(13.5px * var(--fs, 1))", color: T.txtDim, padding: "6px 4px" }}>Closing to rehab start</td>
                    <td style={cell}>—</td>
                    <td style={cell}>{g != null ? `${g} days` : "—"}</td>
                    <td style={cell}></td>
                  </tr>
                  <tr style={{ borderTop: `1px solid ${T.border}` }}>
                    <td style={{ fontSize: "calc(13.5px * var(--fs, 1))", color: T.txtDim, padding: "6px 4px" }}>Rehab time, start to completion</td>
                    <td style={cell}>{rp != null ? `${rp} days` : "—"}</td>
                    <td style={cell}>{rd != null ? `${rd} days` : "—"}</td>
                    <td style={{ ...cell, color: rd != null && rp != null ? (rd <= rp ? T.green : T.red) : T.txtMute }}>
                      {rd != null && rp != null ? (rd - rp > 0 ? "+" : "") + (rd - rp) + " days" : ""}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })()}
            <tr style={{ borderTop: `1px solid ${T.border}` }}>
              <td style={{ fontSize: "calc(13.5px * var(--fs, 1))", color: T.txtDim, padding: "6px 4px" }}>Grade</td>
              <td style={{ ...cell, fontWeight: 800, color: gradeColorOf(uwBaseline ? uwBaseline.grade : null) }}>{uwBaseline ? uwBaseline.grade : "—"}</td>
              <td style={{ ...cell, fontWeight: 800, color: fg.gradeColor }}>{fg.grade}</td>
              <td style={cell}></td>
            </tr>
          </tbody>
        </table>
      </div>
      {actualHold == null && <Note tone={T.amber}>Set the purchase closing date (Rehab section) and the sale closing date to measure the real hold time and final grade.</Note>}
      <label style={{ display: "block", marginTop: 12 }}>
        <span style={lblSt()}>Lessons learned</span>
        <textarea
          value={mgmt.lessons}
          onChange={(e) => upd("lessons", e.target.value)}
          rows={3}
          placeholder="What would we do differently next time?"
          style={{ ...inSt(), resize: "vertical", lineHeight: 1.5 }}
        />
      </label>
    </div>
  );
}

// ----- Right column panels -----
function ContactsPanel({ contacts, upd, directory, onDirAdd, onOpenDirectory, onOpenContact }) {
  const blank = { role: CONTACT_ROLES[0], name: "", company: "", phone: "", email: "" };
  const [d, setD] = useState(blank);
  const [adding, setAdding] = useState(false);
  const add = () => {
    if (!d.name.trim() && !d.company.trim()) return;
    const c = { name: d.name.trim(), company: d.company.trim(), phone: d.phone.trim(), email: d.email.trim(), id: uid() };
    // v106: someone already on the deal (the same email, phone or name) gets the role on their row
    upd("contacts", ctOnDeal(contacts, c, d.role));
    if (onDirAdd && d.role !== "Seller") onDirAdd({ ...c, role: d.role, roles: [d.role] }); // the team's contacts get it too (v100: not an owner selling to us)
    setD(blank);
    setAdding(false);
  };
  // v78: pick someone from the team's contacts; v106: under each of their roles, for the role they have on this deal
  // (someone already on it in another role gets this one added)
  const onDealAs = (x, r) => contacts.some((c) => ((c.dirId && c.dirId === x.id) || ctMatch(c, x)) && ctHas(c, r));
  const dir = ((directory && directory.contacts) || []).slice().sort((a, b) => ctLabel(a).localeCompare(ctLabel(b)));
  // v108: someone already on this project in a role shows there, greyed out, so it's clear why they can't be picked again
  const pickGroups = CONTACT_ROLES.map((r) => [r, dir.filter((x) => ctHas(x, r))]).filter(([, xs]) => xs.length);
  const canPick = pickGroups.some(([r, xs]) => xs.some((x) => !onDealAs(x, r)));
  const pick = (v) => {
    const [id, r] = v.split("|");
    const x = dir.find((y) => y.id === id);
    if (!x) return;
    upd("contacts", ctOnDeal(contacts, { name: x.name || "", company: x.company || "", phone: x.phone || "", email: x.email || "", dirId: x.id }, r));
    setAdding(false);
  };
  return (
    <OvCard
      icon="users"
      title="Project team"
      className="ov-contacts"
      right={
        !adding && (
          <button onClick={() => setAdding(true)} style={smallBtn(T.glass, T.blue)}>
            + Add
          </button>
        )
      }
    >
      {contacts.length === 0 && !adding && <div style={{ fontSize: "calc(13px * var(--fs, 1))", color: T.txtMute }}>Title company, lender, agents, contractor…</div>}
      {contacts.map((c) => (
        <div key={c.id} style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: `1px solid ${T.border}`, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: "calc(13px * var(--fs, 1))", fontWeight: 500, color: T.txtMute }}>{ctRoles(c).join(" · ")}</div>
            <div style={{ fontSize: "calc(14px * var(--fs, 1))", fontWeight: 700 }}>
              {onOpenContact ? (
                <button className="ct-name" onClick={() => onOpenContact(c)} title={`Open ${ctLabel(c)}: documents, lien waivers, everything on the projects`}>
                  {c.name || c.company}
                  {c.name && c.company && <span style={{ fontWeight: 400, color: T.txtDim }}>, {c.company}</span>}
                </button>
              ) : (
                <React.Fragment>
                  {c.name}
                  {c.company && <span style={{ fontWeight: 400, color: T.txtDim }}>, {c.company}</span>}
                </React.Fragment>
              )}
            </div>
            <div style={{ fontSize: "calc(12.5px * var(--fs, 1))", display: "flex", gap: 10, flexWrap: "wrap" }}>
              {c.phone && (
                <a href={telHref(c.phone)} style={{ color: T.teal, textDecoration: "none", fontFamily: MONO }}>
                  {c.phone}
                </a>
              )}
              {c.phone && <PhoneActions phone={c.phone} who={c.name || c.company} />}
              {c.email && (
                <a href={`mailto:${c.email}`} style={{ color: T.teal, textDecoration: "none" }}>
                  {c.email}
                </a>
              )}
            </div>
          </div>
          <button onClick={() => upd("contacts", contacts.filter((x) => x.id !== c.id))} style={iconBtn()}>
            ×
          </button>
        </div>
      ))}
      {adding && (
        <div style={{ marginTop: 8 }}>
          {canPick && (
            <div className="ct-pick">
              <select value="" onChange={(e) => e.target.value && pick(e.target.value)} aria-label="From the team's contacts">
                <option value="">From the team's contacts…</option>
                {pickGroups.map(([r, xs]) => (
                  <optgroup key={r} label={r}>
                    {xs.map((x) => {
                      const on = onDealAs(x, r);
                      return (
                        <option key={x.id} value={`${x.id}|${r}`} disabled={on}>
                          {ctPick(x, on ? 30 : 38)}
                          {on ? " · on this project" : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
              <span>or add someone new:</span>
            </div>
          )}
          <div className="field-grid-2" style={grid2}>
            <SelectIn label="Role" value={d.role} onChange={(v) => setD({ ...d, role: v })} options={CONTACT_ROLES} />
            <TextIn label="Name" value={d.name} onChange={(v) => setD({ ...d, name: v })} autoFocus />
            <TextIn label="Company" value={d.company} onChange={(v) => setD({ ...d, company: v })} />
            <TextIn label="Phone" value={d.phone} onChange={(v) => setD({ ...d, phone: v })} />
          </div>
          <TextIn label="Email" value={d.email} onChange={(v) => setD({ ...d, email: v })} onKeyDown={(e) => e.key === "Enter" && add()} />
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
            {onDirAdd && <span className="ct-hint">{d.role === "Seller" ? "Kept with this deal only" : "Saved to the team's contacts too"}</span>}
            <button onClick={() => setAdding(false)} style={smallBtn(T.glass, T.txtDim)}>
              Cancel
            </button>
            <button onClick={add} style={smallBtn(T.go, "#fff")}>
              Save contact
            </button>
          </div>
        </div>
      )}
      {onOpenDirectory && !adding && (
        <button className="link-btn ct-all" onClick={onOpenDirectory}>
          All contacts <Icon name="chevron" size={13} />
        </button>
      )}
    </OvCard>
  );
}
// Files and links kept with the deal (Drive uploads or URLs). Lives under Expenses & Documents.
// v96: on Documents, `docs` is one folder's (writes go to `allDocs`), each row can move to another folder, and
// `extra` lists the files kept elsewhere (receipts on the ledger, signed lien waivers) to open from here
function DocsPanel({ docs, allDocs, upd, onUploadDoc, openAttachment, connected, uploading, contacts, parties, directory, onOpenContact, folderOf, onMove, onRename, extra }) {
  const fileRef = useRef(null);
  const [ren, setRen] = useState(null); // the file whose name is open for typing
  const nameOf = (f) =>
    ren === f.id ? (
      <FinText className="doc-ren" autoFocus value={f.name} onCommit={(v) => v.trim() && onRename(f, v.trim())} onBlurCapture={() => setTimeout(() => setRen(null), 0)} aria-label={`Name for ${f.name}`} />
    ) : (
      <b title={f.title || f.name}>{f.name}</b>
    );
  const renBtn = (f) =>
    onRename && docCanRename(f) ? (
      <button onClick={() => setRen(f.id)} title="Rename it in the app. The file in Drive keeps its own name" aria-label={`Rename ${f.name}`} style={iconBtn()}>
        <Icon name="edit" size={14} />
      </button>
    ) : null;
  const all = allDocs || docs;
  // v83: who each document is with — the deal's contacts and lien parties first, then the team's contacts
  const people = [];
  const addP = (key, c, grp) => {
    if (!c || !(c.name || c.company) || people.some((x) => ctMatch(x.c, c))) return;
    people.push({ key, c, grp });
  };
  (contacts || []).forEach((c) => addP("c:" + c.id, c, "On this deal"));
  (parties || []).forEach((p) => addP("l:" + p.id, lwContactOf(p), "On this deal"));
  ((directory && directory.contacts) || []).forEach((c) => addP("d:" + c.id, { ...c, dirId: c.id }, "Team contacts"));
  const whoKey = (f) => {
    if (!f.who) return "";
    const p = people.find((x) => ctIs(f.who, x.c.dirId ? { ...x.c, id: x.c.dirId } : x.c));
    return p ? p.key : "who";
  };
  const tag = (f, key) => {
    const p = people.find((x) => x.key === key);
    upd(
      "docs",
      all.map((d) => {
        if (d.id !== f.id) return d;
        const { who, ...rest } = d;
        return p ? { ...rest, who: ctWho(p.c) } : rest;
      }),
    );
  };
  const [link, setLink] = useState({ name: "", url: "" });
  const [adding, setAdding] = useState(false);
  const addLink = () => {
    if (!link.url.trim()) return;
    const url = /^https?:\/\//i.test(link.url.trim()) ? link.url.trim() : "https://" + link.url.trim();
    upd("docs", [...all, { id: uid(), type: "link", url, name: link.name.trim() || url.replace(/^https?:\/\//, "").slice(0, 40), date: todayISO() }]);
    setLink({ name: "", url: "" });
    setAdding(false);
  };
  return (
    <div className="dcard-b xd-files">
      <div className="xd-sub-h">Files and links</div>
      {docs.length === 0 && !(extra || []).length && <div className="dcard-empty">No files yet. Upload a file to the deal's Drive folder or add a link.</div>}
      {docs.map((f) => (
        <div key={f.id} className="doc-row">
          <span className="doc-ic">
            <Icon name={f.type === "link" ? "link" : "file"} />
          </span>
          <div className="doc-txt">
            {nameOf({ ...f, own: true })}
            {(f.kind || f.date) && <span>{[f.kind, f.date ? fmtDate(f.date) : ""].filter(Boolean).join(" · ")}</span>}
          </div>
          {(people.length > 0 || f.who) && (
            <span className="doc-who">
              <select value={whoKey(f)} onChange={(e) => tag(f, e.target.value)} aria-label={`Contact for ${f.name}`} title="Who this document is with: it shows on their contact screen">
                <option value="">No contact</option>
                {f.who && whoKey(f) === "who" && <option value="who">{ctLabel(f.who)}</option>}
                {["On this deal", "Team contacts"].map((g) =>
                  people.some((x) => x.grp === g) ? (
                    <optgroup key={g} label={g}>
                      {people
                        .filter((x) => x.grp === g)
                        .map((x) => (
                          <option key={x.key} value={x.key}>
                            {x.c.name && x.c.company ? `${x.c.name}, ${x.c.company}` : ctLabel(x.c)}
                          </option>
                        ))}
                    </optgroup>
                  ) : null,
                )}
              </select>
              {f.who && onOpenContact && (
                <button className="doc-who-open" onClick={() => onOpenContact({ ...f.who, role: "Other" })} title={`Open ${ctLabel(f.who)}`} aria-label={`Open ${ctLabel(f.who)}`}>
                  <Icon name="users" size={13} />
                </button>
              )}
            </span>
          )}
          {onMove && (
            <select className="doc-fold" value={folderOf(f)} onChange={(e) => onMove(f, e.target.value)} aria-label={`Folder for ${f.name}`} title="The folder it's in">
              {DOC_FOLDERS.map((x) => (
                <option key={x.k} value={x.k}>
                  {x.l}
                </option>
              ))}
            </select>
          )}
          {renBtn({ ...f, own: true })}
          <button onClick={() => openAttachment(f)} style={smallBtn("#FFFFFF", T.blue)}>
            Open
          </button>
          <button onClick={() => upd("docs", all.filter((x) => x.id !== f.id))} title="Remove from this deal (the Drive file stays)" aria-label="Remove file" style={iconBtn()}>
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
      {(extra || []).map((f) => (
        <div key={f.id} className="doc-row doc-extra">
          <span className="doc-ic">
            <Icon name="file" />
          </span>
          <div className="doc-txt">
            {nameOf(f)}
            <span>{[f.from, f.when || (f.date ? fmtDate(f.date) : "")].filter(Boolean).join(" · ")}</span>
          </div>
          {renBtn(f)}
          <button onClick={() => openAttachment(f)} style={smallBtn("#FFFFFF", T.blue)}>
            Open
          </button>
        </div>
      ))}
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
        style={{ display: "none" }}
        onChange={(e) => {
          const fl = e.target.files && e.target.files[0];
          if (fl) onUploadDoc(fl);
          e.target.value = "";
        }}
      />
      {adding ? (
        <div style={{ marginTop: 10 }}>
          <TextIn label="Link" value={link.url} onChange={(v) => setLink({ ...link, url: v })} placeholder="Drive / Docs / Dropbox URL" autoFocus />
          <TextIn label="Name" value={link.name} onChange={(v) => setLink({ ...link, name: v })} placeholder="e.g. Purchase contract" onKeyDown={(e) => e.key === "Enter" && addLink()} />
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button onClick={() => setAdding(false)} style={btnGhost()}>
              Cancel
            </button>
            <button onClick={addLink} style={btnPrimary()}>
              Add link
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
          <button disabled={!connected || uploading} onClick={() => fileRef.current && fileRef.current.click()} style={btnGhost(connected ? T.txt : T.txtMute)}>
            <Icon name="download" /> {uploading ? "Uploading…" : "Upload file"}
          </button>
          <button onClick={() => setAdding(true)} style={btnGhost()}>
            <Icon name="link" /> Add link
          </button>
        </div>
      )}
      {!connected && <div style={{ fontSize: "calc(12.5px * var(--fs, 1))", color: T.amber, marginTop: 6 }}>Connect Google Drive to upload files</div>}
    </div>
  );
}
// v87: an editing session's changes, on demand
function LogChanges({ e }) {
  const [open, setOpen] = useState(false);
  const ch = (e && e.changes) || [];
  if (ch.length < 2) return null;
  return (
    <div className="log-ch">
      <button className="log-ch-t" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? "Hide" : `All ${ch.length} changes`}
      </button>
      {open && (
        <ul>
          {ch.map((c, i) => (
            <li key={i}>{c.text}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
// ----- v95: a stage's details, in a panel opened from the stage bar on the Overview -----
// (was the "Stages and milestones" tab: its checklists are on Tasks, its milestones on the Schedule, its log on
// the Activity log; what's left is each stage's own prices, dates and offers)
function StagePanel(p) {
  const { stageKey, stage, mgmt, setMgmt, m, uwBaseline, actuals, actualSale, dealInputs, userEmail, onClose, onPick, onGoTasks } = p;
  const dead = stage === "dead";
  const curKey = dead ? (mgmt.dead && mgmt.dead.fromStage) || "analyzing" : stage;
  const curIdx = Math.max(0, stageIdx(curKey));
  const key = stageKey === "dead" && !dead ? curKey : stageKey;
  const upd = (path, val) => setMgmt((mm) => setIn(mm, path, val));
  const addLog = (text, link) =>
    setMgmt((mm) => ({ ...mm, log: [{ id: uid(), ts: new Date().toISOString(), by: userEmail || "", text, link: link || "", auto: true }, ...mm.log] }));
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  const c = mgmt.contract;
  const meta = key === "dead" ? DEAD_STAGE : stageMeta(key);
  const ck = { contract: "contract", rehab: "rehab", market: "market" }[key];
  const items = ck ? ((mgmt.checklists && mgmt.checklists[ck]) || []).filter((i) => !i.ut || ck !== "market") : [];
  const reached = STAGES.slice(0, curIdx + 1);
  return (
    <div className="dv-back no-print" onClick={onClose}>
      <aside className="dv stp" role="dialog" aria-label={`${meta.label} details`} onClick={(e) => e.stopPropagation()} style={stageVars(key)}>
        <header className="dv-h stp-h">
          <span className="stp-ico">
            <Icon name={meta.icon || "scan"} size={18} stroke={2} />
          </span>
          <div className="dv-h-txt">
            <span className="dv-k">{key === "dead" ? "Dead deal" : `Stage ${stageIdx(key) + 1} of ${STAGES.length}${key === curKey && !dead ? ", current" : ""}`}</span>
            <h3>{meta.label}</h3>
          </div>
          <button className="dv-x" onClick={onClose} aria-label="Close">
            <Icon name="x" size={16} />
          </button>
        </header>
        <div className="stp-tabs" role="tablist" aria-label="Stages">
          {reached.map((s) => (
            <button key={s.key} role="tab" aria-selected={s.key === key} className={"stp-tab" + (s.key === key ? " on" : "")} style={stageVars(s.key)} onClick={() => onPick(s.key)}>
              <i />
              {s.label}
            </button>
          ))}
          {dead && (
            <button role="tab" aria-selected={key === "dead"} className={"stp-tab" + (key === "dead" ? " on" : "")} style={stageVars("dead")} onClick={() => onPick("dead")}>
              <i />
              Dead
            </button>
          )}
        </div>
        <div className="stp-body">
          {key === "analyzing" && <OffersMade mgmt={mgmt} upd={upd} addLog={addLog} past={curKey !== "analyzing"} />}
          {key === "contract" && (
            <div className="field-grid-2" style={grid2}>
              <TextIn label="Contract date" type="date" value={c.date} onChange={(v) => upd("contract.date", v)} />
              <Field label="Contract price" value={num(c.price)} onChange={(v) => upd("contract.price", v)} prefix="$" step={1000} />
              <TextIn label="Inspection period ends" type="date" value={c.inspectionEnd} onChange={(v) => upd("contract.inspectionEnd", v)} />
              <TextIn label="Expected closing" type="date" value={c.expectedClosing} onChange={(v) => upd("contract.expectedClosing", v)} />
              <Field label="Earnest money (EMD)" value={num(c.emd)} onChange={(v) => upd("contract.emd", v)} prefix="$" step={500} />
            </div>
          )}
          {key === "rehab" && (
            <RehabSection
              mgmt={mgmt}
              setMgmt={setMgmt}
              upd={upd}
              m={m}
              uwBaseline={uwBaseline}
              actuals={actuals}
              rehabFunding={p.rehabFunding}
              drawFee={dealInputs.drawFee}
              addLog={addLog}
              by={userEmail}
              onImportSow={p.onImportSow}
              onSchedule={p.onSchedule}
            />
          )}
          {key === "market" && <MarketSection mgmt={mgmt} upd={upd} fcCtx={stage === "market" ? p.fcCtx : null} addLog={addLog} />}
          {key === "sold" && (
            <SoldSection
              mgmt={mgmt}
              upd={upd}
              m={m}
              uwBaseline={uwBaseline}
              actuals={actuals}
              actualSale={actualSale}
              setActualSale={p.setActualSale}
              arv={p.arv}
              holdMonths={p.holdMonths}
              purchase={p.purchase}
            />
          )}
          {key === "dead" && (
            <div className="field-grid-2" style={grid2}>
              <SelectIn label="Reason" value={mgmt.dead && mgmt.dead.reason} onChange={(v) => upd("dead.reason", v)} options={DEAD_REASONS} />
              <TextIn label="Note" value={mgmt.dead && mgmt.dead.note} onChange={(v) => upd("dead.note", v)} />
            </div>
          )}
          {ck && items.length > 0 && onGoTasks && (
            <div className="stp-ck">
              <span>
                <b>{meta.label} checklist:</b> {items.filter((i) => i.done).length} of {items.length} done
              </span>
              <button className="link-btn" onClick={() => onGoTasks(ck)}>
                Open in Tasks <Icon name="chevron" size={13} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
