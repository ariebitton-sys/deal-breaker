// ============================================================================
// v95 — the project, reorganized: the deal's own screens that came out of "Stages and milestones" and the busy
// Overview — Property data, the project's Tasks (FlipperForce-style task lists), and the money panels that moved to
// Expenses (the position strip and the financing card).
// ============================================================================
// stages that have tasks: from the contract on (a sold deal keeps its stop-the-service tasks for a while)
const PT_STAGES = ["contract", "rehab", "market", "sold"];
// a project screen's heading: light, under the project's dark header (the dashboards keep their dark band)
function ProjHead({ icon, tone, title, sub, right }) {
  return (
    <div className="fc-head proj-head">
      <span className={"dp-ico fc-head-ico t-" + (tone || "blue")}>
        <Icon name={icon} size={20} stroke={2} />
      </span>
      <div className="fc-head-t">
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {right}
    </div>
  );
}

// ---------- Property data ----------
// What's known about the property itself: where it is, its size and age, links, the lead it came from, and its
// utility providers.
// ---------- v100: who brought the deal ----------
// By the deal's source: the wholesaler, the seller's (listing) agent, or the owner selling direct. It's one of the
// deal's contacts (mgmt.contacts) with that role, so it's also on the Overview's Project team and on the contact's own
// page. Wholesalers and agents go to the team's contacts too (they bring more deals); an owner selling direct stays
// with this deal unless asked (and isn't suggested on Contacts), and can be filled from the public records' owner.
const LEAD_ROLE = { Wholesaler: "Wholesaler", "Facebook group": "Wholesaler", MLS: "Seller's agent", Agent: "Seller's agent", "Off-market / direct": "Seller", Probate: "Seller" };
const LEAD_TITLE = { Wholesaler: "Wholesaler", "Seller's agent": "Seller's agent", Seller: "Owner (seller)" };
const LEAD_EMPTY = { Wholesaler: "Who sent the deal", "Seller's agent": "The agent who listed it", Seller: "The owner selling to us" };
// a name that's a company, trust or estate rather than a person
const leadEntity = (s) => /\b(llc|l\.l\.c\.?|inc|corp|corporation|trust|trustee|estate|bank|company|co|lp|llp|ltd|partners|partnership|holdings|properties|investments|association|church|city|county|state|hud|federal|national|mortgage|realty)\b/i.test(s || "");
function LeadPerson({ source, contacts, upd, directory, onDirAdd, onOpenContact, records, addLog }) {
  const role = LEAD_ROLE[source];
  const [form, setForm] = useState(null);
  if (!role) return null;
  const seller = role === "Seller";
  const title = LEAD_TITLE[role];
  const cur = contacts.find((c) => ctHas(c, role) && (c.name || c.company));
  const dirList = (directory && directory.contacts) || [];
  const inDir = (c) => dirList.some((x) => ctIdIs(x, c.dirId) || ctMatch(c, x));
  const ownerName = records && !records.none && records.owner && records.owner.names && records.owner.names[0];
  const blank = { name: "", company: "", phone: "", email: "", toDir: !seller };
  const label = (c) => (c.name && c.company ? `${c.name}, ${c.company}` : ctLabel(c));
  const save = () => {
    const f = { name: form.name.trim(), company: form.company.trim(), phone: form.phone.trim(), email: form.email.trim() };
    if (!f.name && !f.company) return;
    if (form.id) {
      upd("contacts", contacts.map((c) => (c.id === form.id ? { ...c, ...f } : c)));
    } else {
      // v106: someone already on the deal in another role gets this one on their row
      const c = { ...f, id: uid() };
      upd("contacts", ctOnDeal(contacts, c, role));
      if (onDirAdd && form.toDir) onDirAdd({ ...c, role, roles: [role] });
      addLog(`${title}: ${label(c)}`);
    }
    setForm(null);
  };
  const pick = (id) => {
    const x = dirList.find((y) => y.id === id);
    if (!x) return;
    const c = { name: x.name || "", company: x.company || "", phone: x.phone || "", email: x.email || "", dirId: x.id };
    upd("contacts", ctOnDeal(contacts, c, role, x));
    addLog(`${title}: ${label(c)}`);
  };
  // the team's contacts to pick from: this role first, then everyone else
  const others = dirList.filter((x) => !contacts.some((c) => (ctIdIs(x, c.dirId) || ctMatch(c, x)) && ctHas(c, role))).sort((a, b) => ctLabel(a).localeCompare(ctLabel(b)));
  // v106: everyone under their main role, the ones who also do this job under it first
  const groupOf = (x) => (ctHas(x, role) ? role : ctRoles(x)[0]);
  const groups = [role, ...CONTACT_ROLES.filter((r) => r !== role)].filter((r) => others.some((x) => groupOf(x) === r));
  const fromRecords = () => setForm({ ...blank, ...(leadEntity(ownerName) ? { company: ownerName } : { name: ownerName }) });
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <div className="ld-p">
      <div style={subHead()}>{title}</div>
      {cur && !form ? (
        <div className="ld-card">
          <div className="ld-who">
            <b>
              {onOpenContact && inDir(cur) ? (
                <button className="ct-name" onClick={() => onOpenContact(cur)} title={`Open ${ctLabel(cur)}`}>
                  {label(cur)}
                </button>
              ) : (
                label(cur)
              )}
            </b>
            <div className="ld-meta">
              {cur.phone && <a href={telHref(cur.phone)}>{cur.phone}</a>}
              {cur.phone && <PhoneActions phone={cur.phone} who={cur.name || cur.company} />}
              {cur.email && <a href={`mailto:${cur.email}`}>{cur.email}</a>}
              {!cur.phone && !cur.email && <span>No phone or email yet</span>}
            </div>
            {seller && !inDir(cur) && <div className="ld-note">Kept with this deal only.</div>}
          </div>
          <div className="ld-acts">
            {!inDir(cur) && (
              <button className="link-btn" onClick={() => setForm({ ...blank, ...cur, toDir: false })}>
                Edit
              </button>
            )}
            {!inDir(cur) && onDirAdd && (
              <button className="link-btn" onClick={() => onDirAdd(cur)} title="Add to the team's contacts, to use on other deals">
                Add to contacts
              </button>
            )}
            <button onClick={() => upd("contacts", ctOffDeal(contacts, cur.id, role))} style={iconBtn()} title={`Remove the ${title.toLowerCase()} from this deal`} aria-label="Remove">
              ×
            </button>
          </div>
        </div>
      ) : form ? (
        <div className="ld-form" onKeyDown={(e) => e.key === "Escape" && setForm(null)}>
          <div className="field-grid-2" style={grid2}>
            <TextIn label="Name" value={form.name} onChange={set("name")} autoFocus />
            <TextIn label="Company" value={form.company} onChange={set("company")} />
            <TextIn label="Phone" value={form.phone} onChange={set("phone")} />
            <TextIn label="Email" value={form.email} onChange={set("email")} onKeyDown={(e) => e.key === "Enter" && save()} />
          </div>
          <div className="ld-form-f">
            {!form.id && onDirAdd && (seller ? (
              <label className="ld-chk">
                <input type="checkbox" checked={!!form.toDir} onChange={(e) => set("toDir")(e.target.checked)} /> Add to the team's contacts too
              </label>
            ) : (
              <span className="ct-hint">Saved to the team's contacts too</span>
            ))}
            <button onClick={() => setForm(null)} style={smallBtn(T.glass, T.txtDim)}>
              Cancel
            </button>
            <button onClick={save} style={smallBtn(T.go, "#fff")}>
              Save {title.toLowerCase()}
            </button>
          </div>
        </div>
      ) : (
        <div className="ld-empty">
          {groups.length > 0 && (
            <select className="ld-pick" value="" onChange={(e) => e.target.value && pick(e.target.value)} aria-label={`${title} from the team's contacts`}>
              <option value="">{`${title} from the team's contacts…`}</option>
              {groups.map((r) => (
                <optgroup key={r} label={r}>
                  {others
                    .filter((x) => groupOf(x) === r)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {ctPick(x)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          )}
          <button className="link-btn" onClick={() => setForm(blank)}>
            + New {title.toLowerCase()}
          </button>
          {seller && ownerName && (
            <button className="link-btn" onClick={fromRecords} title="The owner on the county's public records">
              Use the owner on record: {ownerName}
            </button>
          )}
          <div className="ld-hint">{LEAD_EMPTY[role]}{seller ? ": kept with this deal, not in the team's contacts unless you add them." : "."}</div>
        </div>
      )}
    </div>
  );
}

function PropertyData({ address, mapsKey, recStatus, onRecords, rsStatus, onResearch, googleOn, sqft, setSqft, yearBuilt, setYearBuilt, photosUrl, setPhotosUrl, mgmt, setMgmt, stage, userEmail, addLog, onUploadDoc, openAttachment, connected, onGo, onOpenFolder, directory, onDirAdd, onOpenContact, acctRows, acctNow }) {
  const [mapType, setMapType] = useState("roadmap");
  const [photoEdit, setPhotoEdit] = useState(null);
  const a = (address || "").trim();
  const q = encodeURIComponent(a);
  const [street, city] = splitAddress(a);
  const upd = (path, val) => setMgmt((mm) => setIn(mm, path, val));
  const comps = cmpCount(mgmt);
  // v154: the bedrooms and bathrooms every screen uses, with where they come from; what's typed here wins
  const here = hfHere(mgmt, a);
  const setFact = (k) => (v) => {
    const auto = houseFact({ ...here, compHome: null }, k).v;
    setMgmt((mm) => {
      const own = { ...(mm.compHome || {}) };
      if (num(v) > 0 && num(v) !== auto) own[k] = num(v);
      else delete own[k];
      return hfKeep(mm, Object.keys(own).length ? own : null, num(v) > 0 ? "" : k);
    });
  };
  const fact = (k, l, step) => {
    const f = houseFact(here, k);
    return <Field label={l} value={f.v} onChange={setFact(k)} step={step} hint={f.v ? [HF_FROM[f.from], hfSaid(f)].filter(Boolean).join("; ") : a ? "not known yet" : undefined} />;
  };
  const savePhotos = () => {
    const t = (photoEdit || "").trim();
    setPhotosUrl(t ? (/^https?:\/\//i.test(t) ? t : "https://" + t) : "");
    setPhotoEdit(null);
  };
  const links = [
    a && ["Zillow", `https://www.zillow.com/homes/${q}_rb/`, "link"],
    a && ["Google Maps", `https://www.google.com/maps/search/?api=1&query=${q}`, "map"],
    photosUrl && ["Photos folder", photosUrl, "camera"],
  ].filter(Boolean);
  return (
    <div className="pd">
      <ProjHead icon="building" tone="blue" title="Property data" sub="The property itself: where it is, its size and age, its public records, what the web says about the house and its neighborhood, the lead it came from and its utility providers." />
      <div className="pd-grid">
        <section className="dcard pd-map">
          <div className="pd-map-box">
            {mapsKey && a ? (
              <iframe title="Property location" loading="lazy" src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(mapsKey)}&q=${q}&maptype=${mapType}`} />
            ) : (
              <a href={a ? `https://www.google.com/maps/search/?api=1&query=${q}` : undefined} target="_blank" rel="noopener noreferrer" className="ov-map-ph">
                <Icon name="map" size={22} />
                <span>{a ? "Open in Google Maps" : "Add an address"}</span>
              </a>
            )}
          </div>
          {mapsKey && a && (
            <div className="seg pd-maptype" role="group" aria-label="Map type">
              {[
                ["roadmap", "Map"],
                ["satellite", "Satellite"],
              ].map(([k, l]) => (
                <button key={k} className={mapType === k ? "on" : ""} onClick={() => setMapType(k)} aria-pressed={mapType === k}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </section>
        <section className="dcard pd-facts">
          <div className="dcard-h">
            <span className="dp-ico t-blue">
              <Icon name="building" size={18} stroke={2} />
            </span>
            Property
          </div>
          <div className="dcard-b">
            <div className="pd-addr">
              <b>{street || "No address yet"}</b>
              {city && <span>{city}</span>}
            </div>
            <div className="field-grid-2" style={grid2}>
              <Field label="Square feet" value={num(sqft)} onChange={setSqft} step={50} />
              <Field label="Year built" value={num(yearBuilt)} onChange={setYearBuilt} step={1} plain />
              {fact("beds", "Bedrooms", 1)}
              {fact("baths", "Bathrooms", 0.5)}
            </div>
            <div className="pd-links">
              {links.map(([l, href, icn]) => (
                <a key={l} href={href} target="_blank" rel="noopener noreferrer">
                  <Icon name={icn} size={13} /> {l}
                </a>
              ))}
              {comps > 0 && (
                <button className="ov-link-btn" onClick={() => onGo("comps")}>
                  <Icon name="trend" size={13} /> Comps ({comps})
                </button>
              )}
              {photoEdit === null && (
                <button className="ov-link-btn quiet" onClick={() => setPhotoEdit(photosUrl || "")}>
                  {photosUrl ? (
                    "Change the photos link"
                  ) : (
                    <>
                      <Icon name="camera" size={13} /> Add a photos link
                    </>
                  )}
                </button>
              )}
            </div>
            {photoEdit !== null && (
              <div className="ov-photo-edit">
                <input
                  autoFocus
                  value={photoEdit}
                  onChange={(e) => setPhotoEdit(e.target.value)}
                  onKeyDown={(e) => (e.key === "Enter" ? savePhotos() : e.key === "Escape" ? setPhotoEdit(null) : null)}
                  placeholder="Google Photos, Drive or Dropbox album link"
                  aria-label="Photos link"
                />
                <button onClick={savePhotos} style={btnPrimary()}>
                  Save
                </button>
                <button onClick={() => setPhotoEdit(null)} style={btnGhost()}>
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
        <section className="dcard pd-lead">
          <div className="dcard-h">
            <span className="dp-ico t-violet">
              <Icon name="funnel" size={18} stroke={2} />
            </span>
            Lead
          </div>
          <div className="dcard-b">
            <OffersMade
              mgmt={mgmt}
              upd={upd}
              addLog={(text) => addLog(text)}
              past={!isEarly(stage)}
              lead={
                <LeadPerson
                  source={mgmt.source}
                  contacts={mgmt.contacts || []}
                  upd={upd}
                  directory={directory}
                  onDirAdd={onDirAdd}
                  onOpenContact={onOpenContact}
                  records={mgmt.records}
                  addLog={(text) => addLog(text)}
                />
              }
            />
          </div>
        </section>
        <PublicRecords address={address} rec={mgmt.records || null} status={recStatus} onRun={onRecords} sqft={sqft} yearBuilt={yearBuilt} />
        <WebResearch address={address} rs={mgmt.research || null} status={rsStatus} onRun={onResearch} connected={!!googleOn} sqft={sqft} yearBuilt={yearBuilt} mgmt={here} onOwn={(v) => setMgmt((mm) => hfKeep(mm, v))} />
        {stage !== "dead" && (
          <div className="pd-util">
            <UtilitiesCard address={address} stage={stage} mgmt={mgmt} setMgmt={setMgmt} by={userEmail || ""} onUploadDoc={onUploadDoc} openAttachment={openAttachment} connected={connected} acctRows={acctRows} acctNow={acctNow} />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- the project's Tasks ----------
// Task lists on the left (each stage's checklist, the rehab schedule, project manager payments, lien waivers),
// and on the right either every open task by when it's due, or one list in full.
const PT_LISTS = [
  ["contract", "Under contract"],
  ["rehab", "Rehab"],
  ["market", "On market"],
];
const whoLabel = (w, names) => (!w ? "" : /@/.test(w) ? whoName(w, names) : w);
function ProjectTasks({ stage, mgmt, open, done, team, names, onToggle, onDue, onAdd, onRemove, onWho, onGo, onOpenContact, list, setList }) {
  const today = todayISO();
  const sel = list || "all";
  const [draft, setDraft] = useState({ label: "", due: "", who: "" });
  const curCk = stage === "sold" ? "market" : CHECKLIST_OF[stage];
  const reachedIdx = Math.max(0, stageIdx(stage));
  const ckItems = (ck) => (mgmt.checklists && mgmt.checklists[ck]) || [];
  const openN = (k) => open.filter((t) => t.ck === k).length;
  const hasSched = GT_STAGES.includes(stage) && (mgmt.rehab.milestones || []).length > 0;
  // v157: n is what's on the board now, so the lists add up to "All open tasks"; wait: not ticked, and not due to be worked
  // on yet. A stage that's over is closed: what wasn't ticked in it is off the board
  const lists = [
    ...PT_LISTS.map(([k, l]) => {
      const items = ckItems(k);
      const left = items.filter((i) => !i.done).length;
      const n = openN(k);
      const later = stageIdx(k) > reachedIdx;
      const past = !later && k !== curCk;
      return { k, l, n, wait: past ? 0 : left - n, all: items.length > 0 && left === 0, past, later };
    }),
    hasSched &&
      (() => {
        const left = mgmt.rehab.milestones.filter((x) => x.status !== "done").length;
        return { k: "sched", l: "Rehab schedule", n: openN("sched"), wait: Math.max(0, left - openN("sched")), all: left === 0 };
      })(),
    openN("pm") > 0 && { k: "pm", l: "Project manager", n: openN("pm") },
    openN("liens") > 0 && { k: "liens", l: "Lien waivers", n: openN("liens") },
    openN("insur") > 0 && { k: "insur", l: "Contractor's insurance", n: openN("insur") },
  ].filter(Boolean);
  const teamOpts = (team || []).map((e) => [e, whoName(e, names)]);
  const whoSel = (value, onChange, label) => (
    <select className="pt-who" value={value || ""} onChange={(e) => onChange(e.target.value)} aria-label={`Assigned to: ${label}`}>
      <option value="">Nobody</option>
      {teamOpts.map(([e, n]) => (
        <option key={e} value={e}>
          {n}
        </option>
      ))}
      {value && !teamOpts.some(([e]) => e === value) && <option value={value}>{whoLabel(value, names)}</option>}
    </select>
  );
  // ---- every open task, by when it's due ----
  const sorted = open.slice().sort(sortTasks);
  const groups = [
    ["overdue", "Overdue", sorted.filter((t) => t.due && t.due < today)],
    ["today", "Due today", sorted.filter((t) => t.due === today)],
    ["upcoming", "Upcoming", sorted.filter((t) => t.due && t.due > today)],
    ["none", "No due date", sorted.filter((t) => !t.due)],
  ];
  const editable = (t) => !t.pm && !t.uts && t.ck !== "liens" && t.ck !== "sched" && t.ck !== "insur";
  const openRow = (t) => (
    <div key={t.ck + ":" + t.id} className="pt-row" data-task={t.ck + ":" + t.id}>
      {t.pm || t.ck === "liens" ? (
        <button className="tk-pm" onClick={() => onGo(t.pm ? "expenses" : "liens")} aria-label={`Open: ${t.label}`} title={t.pm ? "Open the project manager payments" : "Open Lien waivers"}>
          <Icon name="chevron" size={13} />
        </button>
      ) : t.ck === "insur" ? (
        <button className="tk-pm" onClick={() => onOpenContact && onOpenContact(t.ct)} aria-label={`Open the contact: ${t.label}`} title="Open the contractor's contact">
          <Icon name="chevron" size={13} />
        </button>
      ) : (
        <input type="checkbox" checked={false} onChange={() => onToggle(t, true)} aria-label={`Done: ${t.label}`} />
      )}
      <div className="pt-main">
        <span className="pt-l">{t.label}</span>
        <span className="pt-meta">
          <button className="pt-list link-btn" onClick={() => setList(t.pm ? "pm" : t.ck)}>
            {t.pm ? "Project manager" : TASK_CK_LABEL[t.ck] || ""}
            {t.ut ? " · Utilities" : ""}
          </button>
          {t.uts && <span>{`${plural(t.uts.length, "task")} still open from the purchase: ticking this ticks ${t.uts.length === 1 ? "it" : "them"}`}</span>}
          {taskDueSays({ ...t, dueSet: t.dueSet || !editable(t) }, today) && <span className={"tk-due " + taskDueState(t, today)}>{taskDueLabel(t, today)}</span>}
        </span>
      </div>
      {editable(t) ? (
        <input type="date" className="tk-date" value={t.dueSet ? t.due : ""} onChange={(e) => onDue(t.ck, t.id, e.target.value)} aria-label={`Due date: ${t.label}`} />
      ) : (
        <span className="pt-who-ro">{t.due ? fmtDate(t.due) : ""}</span>
      )}
      {editable(t) ? whoSel(t.who, (v) => onWho(t.ck, t.id, v), t.label) : <span className="pt-who-ro">{whoLabel(t.who, names)}</span>}
      <span />
    </div>
  );
  // ---- one checklist in full ----
  const ckView = (ck) => {
    const items = ckItems(ck);
    const later = stageIdx(ck) > reachedIdx;
    const add = () => {
      if (!draft.label.trim()) return;
      onAdd(ck, draft.label.trim(), draft.due, draft.who);
      setDraft({ label: "", due: "", who: draft.who });
    };
    return (
      <React.Fragment>
        {later && <div className="pt-note">These tasks reach the task board when the deal is {stageMeta(ck).label.toLowerCase()}.</div>}
        {!later && ck !== curCk && items.some((i) => !i.done) && (
          <div className="pt-note">This stage is over. Of what wasn't ticked, only the utilities and the tasks you added stay on the task board.</div>
        )}
        {items.length === 0 && <div className="pt-empty">No tasks on this list.</div>}
        {items.map((i) => {
          const g = !i.done && !later ? taskGate(i, ck, mgmt, stage, today) : null;
          const due = i.due || "";
          return (
            <div key={i.id} className={"pt-row" + (i.done ? " done" : "")} data-task={ck + ":" + i.id}>
              <input type="checkbox" checked={!!i.done} onChange={() => onToggle({ ck, id: i.id, label: i.label }, !i.done)} aria-label={`${i.done ? "Not done" : "Done"}: ${i.label}`} />
              <div className="pt-main">
                <span className="pt-l">
                  {i.label}
                  {i.url && (
                    <a href={i.url} target="_blank" rel="noopener noreferrer" className="ck-link">
                      Open <Icon name="link" size={12} />
                    </a>
                  )}
                </span>
                <span className="pt-meta">
                  {i.done ? `Done ${i.doneAt ? fmtDateShort(isoOf(new Date(i.doneAt))) : ""}${i.by ? `, ${whoName(i.by, names)}` : ""}` : g && !g.ok ? `On the task board ${g.why}` : i.note || (i.ut ? "Utilities" : "")}
                  {!i.done && taskDueSays({ due, dueSet: true }, today) && <span className={"tk-due " + taskDueState({ due }, today)}>{taskDueLabel({ due, dueSet: true }, today)}</span>}
                </span>
              </div>
              {i.done ? <span /> : <input type="date" className="tk-date" value={due} onChange={(e) => onDue(ck, i.id, e.target.value)} aria-label={`Due date: ${i.label}`} />}
              {i.done ? <span className="pt-who-ro">{whoLabel(i.who, names)}</span> : whoSel(i.who, (v) => onWho(ck, i.id, v), i.label)}
              <button className="pt-x" onClick={() => onRemove(ck, i.id)} aria-label={`Remove: ${i.label}`} title="Remove">
                <Icon name="x" size={13} />
              </button>
            </div>
          );
        })}
        <div className="pt-add">
          <input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add a task" aria-label="New task" />
          <input type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} aria-label="Due date of the new task" />
          {whoSel(draft.who, (v) => setDraft({ ...draft, who: v }), "the new task")}
          <button style={btnPrimary()} onClick={add} disabled={!draft.label.trim()}>
            <Icon name="plus" size={14} /> Add
          </button>
        </div>
      </React.Fragment>
    );
  };
  // ---- the rehab schedule's stages ----
  const schedView = () => {
    const S = schedOf(mgmt, today);
    return (
      <React.Fragment>
        <div className="pt-note">
          The rehab's stages, from the Schedule. Ticking one here marks it done there too.{" "}
          <button className="link-btn" onClick={() => onGo("schedule")}>
            Open the Schedule
          </button>
        </div>
        {S.tasks.map((k) => (
          <div key={k.id} className={"pt-row" + (k.done ? " done" : "")}>
            <input type="checkbox" checked={!!k.done} onChange={() => onToggle({ ck: "sched", id: "sch-" + k.id, ms: k.id, label: k.label }, !k.done)} aria-label={`${k.done ? "Not done" : "Done"}: ${k.label}`} />
            <div className="pt-main">
              <span className="pt-l">{k.label}</span>
              <span className="pt-meta">
                {k.x.pk && pkList(mgmt).length > 1 && pkById(mgmt, k.x.pk) ? <span className={"ms-pk s-" + pkStatus(pkById(mgmt, k.x.pk))}>{pkById(mgmt, k.x.pk).name}</span> : null}
                {k.start ? (k.start === k.end ? fmtDate(k.start) : `${fmtDateShort(k.start)} – ${fmtDateShort(k.end)}`) : ""}
                {/* v153: late against the plan; the dates are where it stands now */}
                {!k.done && k.end && taskDueSays({ due: k.late ? k.plan.end : k.end, dueSet: true }, today) && <span className={"tk-due " + taskDueState({ due: k.late ? k.plan.end : k.end }, today)}>{taskDueLabel({ due: k.late ? k.plan.end : k.end, dueSet: true }, today)}</span>}
                {!k.done && !k.late && k.slip !== 0 ? <span className="pt-plan">planned {fmtDateShort(k.plan.end)}</span> : null}
              </span>
            </div>
            <span className="pt-who-ro">{k.end ? fmtDate(k.end) : ""}</span>
            <span className="pt-who-ro">{k.x.who || ""}</span>
            <span />
          </div>
        ))}
      </React.Fragment>
    );
  };
  const linkView = (k) => (
    <React.Fragment>
      <div className="pt-note">
        {k === "insur" ? (
          "The certificate is kept on the contractor's contact, with the day it runs out. A task comes up 30 days before."
        ) : (
          <React.Fragment>
            {k === "pm" ? "Done on the Expenses page, in Project manager payments." : "Done on the Lien waivers screen."}{" "}
            <button className="link-btn" onClick={() => onGo(k === "pm" ? "expenses" : "liens")}>
              {k === "pm" ? "Open Expenses" : "Open Lien waivers"}
            </button>
          </React.Fragment>
        )}
      </div>
      {sorted.filter((t) => (k === "pm" ? t.pm : t.ck === k)).map(openRow)}
    </React.Fragment>
  );
  const cur = lists.find((x) => x.k === sel);
  const doneShown = (done || []).slice().sort((a, b) => (a.doneAt < b.doneAt ? 1 : -1));
  return (
    <div className="pt">
      <ProjHead icon="list" tone="blue" title="Tasks" sub="This project's task lists: each stage's checklist, the rehab schedule and the payments that wait for you." />
      <div className="pt-layout">
        <nav className="dcard pt-lists" aria-label="Task lists">
          <button className={"pt-li" + (sel === "all" ? " on" : "")} onClick={() => setList("all")} aria-pressed={sel === "all"}>
            <Icon name="grid" size={15} />
            <span>All open tasks</span>
            <em>{open.length}</em>
          </button>
          <div className="pt-lists-h">Task lists</div>
          {lists.map((x) => (
            <button key={x.k} className={"pt-li" + (sel === x.k ? " on" : "") + (x.later ? " later" : "")} onClick={() => setList(x.k)} aria-pressed={sel === x.k}>
              <Icon name={x.all ? "check" : "list"} size={15} />
              <span>
                {x.l}
                {x.wait > 0 && (
                  <i title={x.later ? "They come up at that stage" : "Not ticked, and not due to be worked on yet"}>
                    {x.n > 0 ? "+" : ""}
                    {x.wait} later
                  </i>
                )}
              </span>
              {x.all ? <em className="all-done">Done</em> : x.n > 0 ? <em>{x.n}</em> : x.past ? <i>Closed</i> : x.wait > 0 ? null : <em>0</em>}
            </button>
          ))}
        </nav>
        <section className="dcard pt-panel">
          <div className="dcard-h">
            {sel === "all" ? "All open tasks" : cur ? cur.l : "Tasks"}
            {sel === "all" && <span className="dcard-r">{open.length === 1 ? "1 open" : `${open.length} open`}</span>}
          </div>
          <div className="pt-head" aria-hidden="true">
            <span />
            <span>Task</span>
            <span>Due date</span>
            <span>Assigned to</span>
            <span />
          </div>
          {sel === "all" ? (
            <React.Fragment>
              {open.length === 0 && <div className="pt-empty">No open tasks. {curCk ? "Add one to a list on the left." : ""}</div>}
              {groups.map(([k, l, rows]) =>
                rows.length ? (
                  <div key={k} className={"pt-grp " + k}>
                    <div className="pt-grp-h">
                      {l} <em>{rows.length}</em>
                    </div>
                    {rows.map(openRow)}
                  </div>
                ) : null,
              )}
              {doneShown.length > 0 && (
                <details className="tk-done">
                  <summary>Done in the last two weeks ({doneShown.length})</summary>
                  {doneShown.map((t) => (
                    <div key={t.ck + ":" + t.id} className="tk-row done">
                      <input type="checkbox" checked onChange={() => onToggle(t, false)} aria-label={`Not done: ${t.label}`} />
                      <div className="tk-main">
                        <span className="tk-l">{t.label}</span>
                        <span className="tk-meta">
                          {TASK_CK_LABEL[t.ck] || ""} · {agoLabel(t.doneAt)}
                          {t.by ? `, ${whoName(t.by, names)}` : ""}
                        </span>
                      </div>
                    </div>
                  ))}
                </details>
              )}
            </React.Fragment>
          ) : sel === "sched" ? (
            schedView()
          ) : sel === "pm" || sel === "liens" ? (
            linkView(sel)
          ) : (
            ckView(sel)
          )}
        </section>
      </div>
    </div>
  );
}

// ---------- the money panels, now on Expenses ----------
function MoneyStrip({ ctx, stage, actualSale }) {
  return <KpiStrip ctx={ctx} actualSale={actualSale} stage={stage} />;
}
// v155: what this deal has to pay next, by date: the contractor's payments, bills on the ledger that aren't paid, the project
// manager, the loan and the investors. est: the date is expected, not set. to: the screen it's paid on.
function paymentsAhead({ stage, mgmt, actuals, m, uw, saleDate, today }) {
  if (!["contract", "rehab", "market", "sold"].includes(stage)) return [];
  const out = [];
  const add = (x) => x.amt > 0.5 && out.push(x);
  (actuals || []).filter((a) => a.unpaid).forEach((a) => add({ key: "e" + a.id, l: entryTitle(a).title, sub: "A bill that isn't paid", date: a.date || "", amt: amtOf(a), to: "expenses" }));
  if (stage === "contract" && num(mgmt.contract.price) > 0)
    add({ key: "buy", l: "The purchase", sub: num(mgmt.contract.emd) > 0 ? `The price less the ${fmt(num(mgmt.contract.emd))} earnest money, before closing costs` : "The price, before closing costs", date: mgmt.contract.expectedClosing || "", amt: num(mgmt.contract.price) - num(mgmt.contract.emd), to: "stage:contract" });
  // the contractor's payments, each with its number in its own contract
  const L = lwWithDirects(lwResolve(lwOf(mgmt), mgmt, today), actuals);
  const nth = {};
  const many = new Set((L.payments || []).map((p) => p.pk || "")).size > 1; // each package counts its own payments from 1
  (L.payments || []).forEach((p) => {
    const ch = lwChainOf(L, p);
    nth[ch] = (nth[ch] || 0) + 1;
    const pk = p.pk ? pkById(mgmt, p.pk) : null;
    const st = pkStatus(pk);
    if (p.paidOn || st === "optional" || st === "dropped") return;
    add({ key: "l" + p.id, l: `${lwName(lwPayee(L, p))}${many && pk ? `, ${pk.name}` : ""}: payment ${nth[ch]}${p.final ? " (final)" : ""}`, sub: `${st === "open" ? `${pk.name}, not signed yet. ` : ""}${p.note || ""}`, date: p.planned || "", amt: lwNet(p), to: "liens" });
  });
  // the project manager's installments, in the order they were agreed
  const fee = pmFeeFor(mgmt, stage, m);
  if (fee > 0) {
    const S = gtIsSet(mgmt.rehab) && !mgmt.rehab.endDate ? schedOf(mgmt, today).end : "";
    pmPlan(mgmt, actuals || [], fee, today)
      .rows.filter((r) => !r.paid)
      .forEach((r) => {
        const guess = r.due ? "" : r.inst.when === "rehabDone" ? S : r.inst.when === "sold" ? saleDate || "" : "";
        add({ key: "p" + r.inst.id, l: `Project manager: installment ${r.i + 1}`, sub: r.status === "draft" ? "The terms aren't agreed yet" : pmWhenLabel(r.inst.when, mgmt, r.inst), date: r.due || guess, est: r.status === "draft" || (!r.due && !!guess), amt: r.amount, to: "expenses" });
      });
  }
  // the loan and the investors, until the sale pays them back
  if (stage === "rehab" || stage === "market") {
    const fin = mgmt.financing || {};
    const F = finLenderOf(fin, uw || {}, m, mgmt);
    const pos = finPosition(F, finInvestorsOf(fin, uw || {}, m, mgmt), mgmt.draws, today, finSpend(actuals || []));
    if (pos.started && pos.lenderPayoff > 0) add({ key: "loan", l: `Loan payoff${F.name ? `, ${F.name}` : ""}`, sub: F.maturity ? (F.maturity < today ? "Past due. The amount is today's, with interest" : "The amount is today's, with interest") : "At the sale. The amount is today's, with interest", date: F.maturity || saleDate || "", est: !F.maturity && !!saleDate, amt: pos.lenderPayoff, to: "expenses" });
    pos.inv.filter((x) => x.open).forEach((x) => add({ key: "i" + x.id, l: `Investor${x.name && x.name !== "Investors" ? `, ${x.name}` : ""}`, sub: `${fmt(num(x.amount))} and the ${fmt(x.ret)} return, at the sale`, date: saleDate || "", est: !!saleDate, amt: x.due, to: "expenses" }));
  }
  return out.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
}
function PaymentsAhead({ rows, today, onGo, onOpenStage }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, 4);
  const by = addDaysISO(today, 30);
  const soon = rows.filter((x) => x.date && x.date <= by);
  return (
    <OvCard icon="dollar" title="Payments ahead" tone="teal" className="ov-pays" onOpen={() => onGo("expenses")} openLabel="Expenses">
      {soon.length > 1 && (
        <div className="ov-pay-sum">
          <b>{fmt(soon.reduce((t, x) => t + x.amt, 0))}</b> to pay by {fmtDate(by)}
        </div>
      )}
      {shown.map((x) => {
        const late = !!x.date && !x.est && x.date < today;
        const near = !!x.date && !late && !x.est && daysBetween(today, x.date) <= 7;
        return (
          <button key={x.key} className="ov-pay" onClick={() => (x.to.startsWith("stage:") ? onOpenStage(x.to.slice(6)) : onGo(x.to))}>
            <span className="ov-pay-l">
              {x.l}
              {x.sub && <small>{x.sub}</small>}
            </span>
            <span className="ov-pay-r">
              <b>{fmt(x.amt)}</b>
              <small className={late ? "late" : near ? "near" : undefined}>{x.date ? `${x.est ? "about " : late ? "was due " : ""}${fmtDate(x.date)}` : "no date yet"}</small>
            </span>
          </button>
        );
      })}
      {rows.length > 4 && (
        <button className="link-btn ov-pay-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `${rows.length - 4} more`}
        </button>
      )}
    </OvCard>
  );
}
function FinancingPanel({ mgmt, setMgmt, uw, m, stage, actuals, addLog }) {
  const today = todayISO();
  const [open, setOpen] = useState(false);
  const fin = mgmt.financing || {};
  const finL = finLenderOf(fin, uw || {}, m, mgmt);
  const finInv = finInvestorsOf(fin, uw || {}, m, mgmt);
  const soldOn = stage === "sold" ? (mgmt.sale && mgmt.sale.date) || "" : null;
  const spend = finSpend(actuals);
  const asOf = soldOn && soldOn < today ? soldOn : today;
  const pos = finPosition(finL, finInv, mgmt.draws, asOf, spend);
  return (
    <React.Fragment>
      <FinancingCard L={finL} investors={finInv} pos={pos} soldOn={soldOn} asOf={asOf} onOpen={() => setOpen(true)} />
      {open && (
        <FinancingWindow
          L={finL}
          investors={finInv}
          draws={mgmt.draws}
          spend={spend}
          today={asOf}
          payoffDate={finPayoffDefault(fin, mgmt, uw || {}, today)}
          setFinancing={(fn) => setMgmt((mm) => ({ ...mm, financing: fn(mm.financing || {}) }))}
          setDraws={(fn) => setMgmt((mm) => ({ ...mm, draws: fn(mm.draws || []) }))}
          addLog={addLog || (() => {})}
          onClose={() => setOpen(false)}
        />
      )}
    </React.Fragment>
  );
}
