// ============================================================================
// v59 — TASKS: the open checklist tasks of every active project on one screen, and a notifications bell
// ============================================================================
// Tasks are the stage checklists (mgmt.checklists.contract / rehab / market). A deal's open tasks are the
// open items of its current stage's checklist, plus utility and hand-added tasks still open from an earlier
// stage (they don't stop mattering when the deal moves on). A sold deal keeps its open utility tasks (stop
// the services). A task is "new" from when it became live: when it was added (addedAt) or, for a stage's
// own checklist, when the deal entered that stage (stageHistory). What you have seen is kept per browser.
const TASK_INDEX_KEY = "kappa_task_index_v1";
const TASK_SEEN_KEY = "kappa_tasks_seen_v1";
const TASK_CKS = ["contract", "rehab", "market"];
const TASK_CK_LABEL = { contract: "Under contract", rehab: "Rehab", market: "On market", pm: "Project manager", sched: "Rehab schedule", liens: "Lien waivers", insur: "Contractor's insurance" };
const TASK_INDEX_V = 7; // v69: entries carry the schedule's tasks; v72: lien waivers; v95: who a task is assigned to; v153: the dates follow what happened, and waivers still out; v157: one utilities check on the market; v168: the utilities' account numbers. Older entries are read again
const TASK_STAGES = ["contract", "rehab", "market", "sold"];
const readTaskIndex = () => {
  try {
    return JSON.parse(localStorage.getItem(TASK_INDEX_KEY) || "{}") || {};
  } catch {
    return {};
  }
};
const writeTaskIndex = (ix) => {
  try {
    localStorage.setItem(TASK_INDEX_KEY, JSON.stringify(ix));
  } catch {}
};
// the first time, tasks that went live in the last week count as new
const readTasksSeen = () => {
  try {
    const v = localStorage.getItem(TASK_SEEN_KEY);
    if (v) return v;
  } catch {}
  return new Date(Date.now() - 7 * 86400000).toISOString();
};
const writeTasksSeen = (v) => {
  try {
    localStorage.setItem(TASK_SEEN_KEY, v);
  } catch {}
};

// ---------- when a task is due to be worked on ----------
// A task reaches the board when it makes sense to do it: stop-the-service tasks once the sale has closed;
// a task that follows another once that one is done; the last steps before a purchase closing in the days
// before it. Everything else, and anything added by hand, from when its stage starts.
const TASK_AFTER = {
  "Inspection completed": ["Inspection scheduled"],
  "Title commitment reviewed": ["Title ordered"],
  "Listing live on MLS": ["Listing agent signed", "Professional photos"],
};
const TASK_BEFORE_CLOSING = { "Investor funds confirmed": 14, "Insurance bound": 14, "Final walkthrough": 3, "Closing funds wired": 3 };
const UTIL_START_LEAD = 10; // days before the purchase closing to set up the utilities
// { ok } now, or { ok: false, why } with when it will be; `at`: when it became workable, if later than its stage
function taskGate(i, ck, mg, st, today) {
  const t = today || todayISO();
  if (i.custom) return { ok: true };
  if (ck === "market" && i.ut) return st === "sold" ? { ok: true } : { ok: false, why: "after the sale closes" };
  const pre = TASK_AFTER[i.label];
  if (pre) {
    const list = (mg.checklists && mg.checklists[ck]) || [];
    const deps = pre.map((l) => list.find((x) => x.label === l)).filter(Boolean);
    const open = deps.filter((x) => !x.done);
    if (open.length) return { ok: false, why: `after ${open.map((x) => `"${x.label}"`).join(" and ")}` };
    return { ok: true, at: deps.map((x) => x.doneAt || "").sort().pop() || "" };
  }
  if (ck === "contract" && st === "contract") {
    const c = mg.contract && mg.contract.expectedClosing;
    const lead = i.ut ? UTIL_START_LEAD : TASK_BEFORE_CLOSING[i.label];
    if (lead && c) {
      const from = addDaysISO(c, -lead);
      return from <= t ? { ok: true, at: from } : { ok: false, from, why: `from ${fmtDate(from)}, ${lead} days before closing` };
    }
  }
  return { ok: true };
}

// ---------- standard tasks every purchased property gets ----------
// Once a deal is bought (rehab), its rehab checklist gets "Property insurance bought", unless an insurance task
// is already there or was done before closing. Added once (mg.std remembers), so removing it sticks.
const STD_INSURANCE = { id: "std-insurance", label: "Property insurance bought (vacant / builder's risk)" };
function withStandardTasks(mg, st) {
  if (st !== "rehab" || !mg || !mg.checklists || (mg.std && mg.std.insurance)) return mg;
  const ins = (i) => /insur/i.test(i.label || "");
  const rehab = mg.checklists.rehab || [];
  if (rehab.some(ins) || (mg.checklists.contract || []).some((i) => ins(i) && i.done)) return mg;
  return { ...mg, std: { ...(mg.std || {}), insurance: 1 }, checklists: { ...mg.checklists, rehab: [{ id: STD_INSURANCE.id, label: STD_INSURANCE.label, done: false }, ...rehab] } };
}

// v157: a house on the market has had its services for months, and the tasks to start them "from the closing date" that no
// one ticked stayed on the board for good. They become one check, and ticking it ticks them all (uts: their ids).
const UT_CHECK = "Check that the utilities are in the LLC's name";
const UT_WORDS = ["electric", "gas", "water", "sewer", "trash"];
function utilityCheck(left, at) {
  if (!left.length) return [];
  const say = UT_WORDS.filter((w) => left.some((x) => new RegExp("\\b" + w + "\\b", "i").test(x.label)));
  return [{ ...left[0], id: "uts", uts: left.map((x) => ({ ck: x.ck, id: x.id })), ut: "check", label: UT_CHECK + (say.length ? ` (${say.join(", ")})` : ""), note: "", url: "", custom: false, who: "", due: "", dueSet: false, at }];
}

// The open (and recently done) tasks of one deal: { st, open: [...], done: [...] }
function dealTasks(d, today) {
  const t = today || todayISO();
  const st = inferStage(d);
  const mg = withStandardTasks(mergeMgmt(d.mgmt), st);
  const cur = st === "sold" ? "sold" : CHECKLIST_OF[st];
  if (!cur || st === "dead" || st === "analyzing") return { st, open: [], done: [] };
  // a sold deal: its open stop-the-service tasks, for 90 days after the sale
  if (st === "sold" && mg.sale.date && mg.sale.date < addDaysISO(t, -90)) return { st, open: [], done: [] };
  const hist = Array.isArray(d.stageHistory) ? d.stageHistory : [];
  const entered = (s) => {
    const h = hist.filter((x) => x.stage === s).pop();
    return (h && (h.ts || h.date)) || { contract: mg.contract.date, rehab: mg.closing.date, market: mg.listing.date, sold: mg.sale.date }[s] || "";
  };
  const upto = cur === "sold" ? 3 : TASK_CKS.indexOf(cur) + 1;
  // project manager payments, from the purchase on: agree the terms, then pay each installment as it falls due
  const pmTasks = (() => {
    if (!["rehab", "market", "sold"].includes(st)) return [];
    const fee = pmFeeFor(mg, st, calcDeal(inputsFromState(d)));
    if (!(fee > 0)) return [];
    const plan = pmPlan(mg, d.actuals || [], fee, t);
    if (!plan.rows.some((r) => !r.paid)) return [];
    const base = { ck: "pm", note: "", url: "", ut: "", custom: false, carried: false };
    if (!plan.agreed) return [{ ...base, id: "pm-terms", pm: "terms", label: `Agree the project manager's payment terms (${fmt(fee)})`, due: "", dueSet: false, at: entered("rehab") || mg.closing.date || "" }];
    return plan.rows
      .filter((r) => r.status === "due")
      .map((r) => ({ ...base, id: "pm-" + r.inst.id, pm: "pay", label: `Pay the project manager ${fmt(r.amount)}: installment ${r.i + 1} of ${plan.rows.length}, ${pmWhenLabel(r.inst.when, mg, r.inst).toLowerCase()}`, due: r.due, dueSet: true, at: r.due }));
  })();
  const weekAgo = addDaysISO(t, -14);
  // the rehab schedule (Schedule tab), once it is set up and the rehab has started: each milestone not done
  // comes to the board on its scheduled start (from), due on its scheduled finish; done ones for two weeks
  const sched = (() => {
    if (st !== "rehab" || !mg.rehab.startDate || !gtOnBoard(mg.rehab)) return { open: [], done: [] };
    const S = schedOf(mg, t);
    const base = { ck: "sched", note: "", url: "", ut: "", custom: false, carried: false };
    return {
      // v153: a late one keeps the day it should have been finished by the plan; one waiting for it comes when it can start
      open: S.tasks
        .filter((k) => !k.done)
        .map((k) => {
          const d = k.late ? k.plan : k;
          return { ...base, id: "sch-" + k.id, ms: k.id, label: k.label, who: k.x.who || "", start: d.start, due: d.end, dueSet: true, at: d.start, from: d.start };
        }),
      done: S.tasks
        .filter((k) => k.done && k.x.doneAt && dayOfTs(k.x.doneAt) >= weekAgo)
        .map((k) => ({ ...base, id: "sch-" + k.id, ms: k.id, label: k.label, doneAt: k.x.doneAt, by: k.x.by || "" })),
    };
  })();
  const open = [],
    done = [];
  TASK_CKS.slice(0, upto).forEach((ck) => {
    const carried = ck !== cur;
    (mg.checklists[ck] || []).forEach((i) => {
      // past stages: only what still matters after the stage (utilities, tasks someone added by hand)
      if (carried && !(i.ut || i.custom)) return;
      if (cur === "sold" && (ck !== "market" || !i.ut)) return;
      const base = { id: i.id, ck, label: i.label, note: i.note || "", url: i.url || "", ut: i.ut || "", custom: !!i.custom, carried, who: i.who || "" };
      if (i.done) {
        if (i.doneAt && i.doneAt.slice(0, 10) >= weekAgo) done.push({ ...base, doneAt: i.doneAt, by: i.by || "" });
        return;
      }
      // not time for it yet: it stays in the deal's checklist and reaches the board when it is
      const g = taskGate(i, ck, mg, st, t);
      if (!g.ok) return;
      // no date of its own: contract tasks are due by the purchase closing
      const due = i.due || (ck === "contract" && st === "contract" ? mg.contract.expectedClosing || "" : "");
      const live = cur === "sold" ? entered("sold") : entered(ck);
      const at = i.addedAt || (g.at && g.at > (live || "") ? g.at : live) || "";
      open.push({ ...base, due, dueSet: !!i.due, at });
    });
  });
  const old = cur === "market" ? open.filter((x) => x.ut && x.carried) : [];
  const board = old.length ? [...open.filter((x) => !old.includes(x)), ...utilityCheck(old, entered("market"))] : open;
  return { st, open: [...board, ...pmTasks, ...sched.open, ...lwTasks(mg, st, t, d.actuals)], done: [...done, ...sched.done] };
}
// v153: the contractors on a deal under way, for their insurance: whoever its unpaid payments go to (Lien waivers), with
// the next of them, and its contacts in that role while the rehab runs
function dealContractors(mg, st, t) {
  if (st !== "rehab" && st !== "market") return [];
  const out = [];
  const put = (c, next) => {
    if (!c || !(c.company || c.name)) return;
    const had = out.find((x) => ctSame(x, c) || (lwSameEmail(x.email, c.email) && ctCo(x.company) === ctCo(c.company)));
    if (!had) return out.push({ name: c.name || "", company: c.company || "", email: c.email || "", phone: c.phone || "", dirId: c.dirId || "", next: next || null });
    if (!had.dirId) had.dirId = c.dirId || "";
    if (next && (!had.next || (next.planned && (!had.next.planned || next.planned < had.next.planned)))) had.next = next;
  };
  if (mg.liens) {
    const L = lwResolve(lwOf(mg), mg, t);
    const chains = {};
    (L.payments || []).forEach((p) => (chains[lwChainOf(L, p)] = chains[lwChainOf(L, p)] || []).push(p));
    Object.values(chains).forEach((pays) => {
      const nx = pays.find((p) => !p.paidOn && num(p.amount) > 0);
      if (nx) put(lwPayee(L, nx), { n: pays.indexOf(nx) + 1, planned: nx.planned || "" });
    });
  }
  if (st === "rehab" && !mg.rehab.endDate) (mg.contacts || []).filter((c) => ctHas(c, "Contractor")).forEach((c) => put(c, null));
  return out;
}
// what's to do about it: the certificate runs out within 30 days, ran out, or isn't on file
function insuranceTasks(con, cards, today) {
  if (!Array.isArray(cards)) return [];
  const t = today || todayISO();
  return (con || [])
    .map((w) => {
      const card = lwCardOf(w, cards);
      const x = ctInsurance(card, t);
      const name = w.company || w.name;
      const id = card ? card.id : ctNorm(name);
      const pay = w.next ? ` before payment ${w.next.n}${w.next.planned ? ` (${fmtDateShort(w.next.planned)})` : ""}` : "";
      const base = { id: "ins-" + id, ck: "insur", ins: id, ct: { role: "Contractor", name: w.name, company: w.company, email: w.email, phone: w.phone, dirId: card ? card.id : "" }, note: "", url: "", ut: "", custom: false, carried: false };
      if (x.st === "expired") return { ...base, label: `${name}: insurance expired. Get the new certificate${pay}`, due: x.expires, dueSet: true, at: x.expires };
      if (x.st === "soon") return { ...base, label: `${name}: insurance is about to expire. Ask for the renewed certificate`, due: x.expires, dueSet: true, at: addDaysISO(x.expires, -INS_DAYS) };
      if (x.st === "none") return { ...base, label: `${name}: no insurance certificate on file. Get it${pay}`, due: (w.next && w.next.planned) || "", dueSet: !!(w.next && w.next.planned), at: "" };
      return null;
    })
    .filter(Boolean);
}
// sg (v153): the lien waiver requests still out, so their signatures can be checked for every project at once;
// con: its contractors, for their insurance (the certificates are on the team's contacts, not in the deal)
// ua (v168): its utilities' account numbers, for the utilities search of the other deals
const taskIndexEntry = (d, mt, name) => {
  const x = dealTasks(d);
  const mg = mergeMgmt(d.mgmt);
  return { v: TASK_INDEX_V, mt, name: name || "", address: d.address || "", st: x.st, open: x.open, done: x.done, sg: lwWaiting(mg).map((w) => w.token), con: dealContractors(mg, x.st, todayISO()), ua: utilAccountsOf(mg, x.st) };
};
const taskDueState = (t, today) => (!t.due ? "none" : t.due < today ? "overdue" : t.due <= addDaysISO(today, 3) ? "soon" : t.due <= addDaysISO(today, 7) ? "week" : "later");
const taskDueLabel = (t, today) => {
  if (!t.due) return "";
  const n = daysBetween(today, t.due);
  const pre = t.dueSet ? "" : "by closing, ";
  if (n < 0) return `${pre}${-n} day${n === -1 ? "" : "s"} late`;
  if (n === 0) return `${pre}due today`;
  if (n === 1) return `${pre}due tomorrow`;
  return `${pre}due ${fmtDate(t.due)}`;
};
// v156: beside a date column, only what the date doesn't say by itself: late, today, tomorrow or "by closing"
const taskDueSays = (t, today) => !!t.due && (!t.dueSet || daysBetween(today, t.due) <= 1);
const agoLabel = (iso) => {
  if (!iso) return "";
  const n = daysBetween(iso.slice(0, 10), todayISO());
  return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 30 ? `${n} days ago` : fmtDate(iso.slice(0, 10));
};
// every open task across the deals: index entries, with the open deal's live state in place of its entry
// (a task with a start date of its own, from the schedule, only once that date has come)
// cards (v153): the team's contacts, for the contractors' insurance: one task for each contractor, on the project whose
// payment comes first
function collectTasks(index, files, live, today, cards) {
  const t0 = today || todayISO();
  const ids = new Set(files.map((f) => f.id));
  const out = [];
  const ins = {};
  const add = (fid, e) => {
    const of = (t) => ({ ...t, fid, key: fid + ":" + t.id, address: e.address || (e.name || "").replace(/\.json$/i, ""), st: e.st });
    e.open.forEach((t) => (!t.from || t.from <= t0) && out.push(of(t)));
    insuranceTasks(e.con, cards, t0).forEach((t) => {
      const had = ins[t.ins];
      if (!had || (t.due || "9999") < (had.due || "9999")) ins[t.ins] = of(t);
    });
  };
  Object.entries(index).forEach(([fid, e]) => {
    if (!ids.has(fid) || (live && live.id === fid) || !e || !e.open) return;
    add(fid, e);
  });
  if (live && live.entry) add(live.id || "live", live.entry);
  return [...out, ...Object.values(ins)];
}
const sortTasks = (a, b) => (a.due || "9999") < (b.due || "9999") ? -1 : (a.due || "9999") > (b.due || "9999") ? 1 : (a.at || "") < (b.at || "") ? 1 : -1;

// ---------- the bell in the header ----------
function TaskBell({ tasks, seenAt, onSeen, onOpenTask, onOpenAll }) {
  const [open, setOpen] = useState(false);
  const [since, setSince] = useState(seenAt);
  const phone = usePhone();
  useBackClose(open && phone, () => (setOpen(false), onSeen()));
  const today = todayISO();
  const fresh = tasks.filter((t) => t.at && t.at > seenAt);
  const overdue = tasks.filter((t) => taskDueState(t, today) === "overdue");
  const soon = tasks.filter((t) => taskDueState(t, today) === "soon" && !(t.at && t.at > seenAt));
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (e.target.closest && e.target.closest(".bell-wrap")) return;
      setOpen(false);
      onSeen();
    };
    const t = setTimeout(() => document.addEventListener("click", close), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener("click", close);
    };
  }, [open]);
  const toggle = () => {
    if (open) {
      setOpen(false);
      onSeen();
    } else {
      setSince(seenAt);
      setOpen(true);
    }
  };
  const row = (t, tone) => (
    <button
      key={t.key}
      className="bell-row"
      onClick={() => {
        setOpen(false);
        onSeen();
        onOpenTask(t);
      }}
    >
      <span className={"bell-dot " + tone} />
      <span className="bell-txt">
        <b>{t.label}</b>
        <em>
          {splitAddress(t.address)[0]} · {TASK_CK_LABEL[t.ck]}
          {t.due ? ` · ${taskDueLabel(t, today)}` : t.at ? ` · ${agoLabel(t.at)}` : ""}
        </em>
      </span>
    </button>
  );
  const newOnes = tasks.filter((t) => t.at && t.at > since).sort((a, b) => ((a.at || "") < (b.at || "") ? 1 : -1));
  const newOnly = newOnes.filter((t) => !overdue.includes(t));
  const count = fresh.length;
  return (
    <div className="bell-wrap">
      <button className={"tb-bell" + (overdue.length ? " late" : "") + (open ? " on" : "")} onClick={toggle} aria-label={`Notifications: ${count} new task${count === 1 ? "" : "s"}${overdue.length ? `, ${overdue.length} overdue` : ""}`} aria-expanded={open} title="Tasks that need you">
        <Icon name="bell" size={17} />
        {count > 0 ? <em className="tb-bell-n">{count > 99 ? "99+" : count}</em> : overdue.length > 0 ? <em className="tb-bell-dot" /> : null}
      </button>
      {open && (
        <div className="bell-pop" role="dialog" aria-label="Notifications">
          <div className="bell-h">
            <b>
              Tasks
              {/* v155: what the bell's number counts, beside the menu's own count of every open task */}
              <span>{[newOnes.length ? `${newOnes.length} new` : "", overdue.length ? `${overdue.length} overdue` : "", `${tasks.length} open`].filter(Boolean).join(" · ")}</span>
            </b>
            <button className="link-btn" onClick={() => (setOpen(false), onSeen(), onOpenAll())}>
              All tasks
            </button>
          </div>
          <div className="bell-body">
            {newOnes.length === 0 && overdue.length === 0 && soon.length === 0 && <div className="bell-empty">You're up to date. No new or overdue tasks.</div>}
            {/* v157: one that is new and late too is said once, under Overdue */}
            {newOnly.length > 0 && (
              <div className="bell-sec">
                <div className="bell-k">New tasks</div>
                {newOnly.slice(0, 8).map((t) => row(t, "new"))}
                {newOnly.length > 8 && <div className="bell-more">{newOnly.length - 8} more on the Tasks screen</div>}
              </div>
            )}
            {overdue.length > 0 && (
              <div className="bell-sec">
                <div className="bell-k">Overdue</div>
                {overdue.sort(sortTasks).slice(0, 6).map((t) => row(t, "late"))}
              </div>
            )}
            {soon.length > 0 && (
              <div className="bell-sec">
                <div className="bell-k">Due in the next 3 days</div>
                {soon.sort(sortTasks).slice(0, 6).map((t) => row(t, "soon"))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- the Tasks screen ----------
const TASK_FILTERS = [
  ["all", "All open"],
  ["new", "New this week"],
  ["overdue", "Overdue"],
  ["week", "Overdue and next 7 days"],
];
function TasksScreen({ tasks, done, files, busy, onSeen, onToggle, onDue, onAdd, onOpen, onOpenPm, onOpenSchedule, onOpenLiens, onOpenContact, focus }) {
  const today = todayISO();
  const weekAgo = addDaysISO(today, -7);
  const [filter, setFilter] = useState("all");
  const [proj, setProj] = useState("");
  const [draft, setDraft] = useState({ fid: "", label: "", due: "" });
  const [busyKey, setBusyKey] = useState(null);
  const [dueEdit, setDueEdit] = useState(null); // the task whose due date is being set
  const [err, setErr] = useState("");
  useEffect(() => {
    const t = setTimeout(onSeen, 1500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!focus) return;
    const el = document.querySelector(`[data-task="${focus.key}"]`);
    if (el) {
      el.scrollIntoView({ block: "center" });
      el.classList.add("hit");
      setTimeout(() => el.classList.remove("hit"), 2400);
    }
  }, [focus]);
  // "New" on this screen: went live in the last 7 days (the bell's count is what you haven't looked at yet)
  const isNew = (t) => !!t.at && t.at.slice(0, 10) >= weekAgo;
  const pass = (t) =>
    (!proj || t.fid === proj) &&
    (filter === "all" || (filter === "new" && isNew(t)) || (filter === "overdue" && taskDueState(t, today) === "overdue") || (filter === "week" && ["overdue", "soon", "week"].includes(taskDueState(t, today))));
  const counts = {
    all: tasks.filter((t) => !proj || t.fid === proj).length,
    new: tasks.filter((t) => (!proj || t.fid === proj) && isNew(t)).length,
    overdue: tasks.filter((t) => (!proj || t.fid === proj) && taskDueState(t, today) === "overdue").length,
    week: tasks.filter((t) => (!proj || t.fid === proj) && ["overdue", "soon", "week"].includes(taskDueState(t, today))).length,
  };
  const shown = tasks.filter(pass);
  // group by project, the projects with the most urgent task first
  const groups = [];
  shown
    .slice()
    .sort(sortTasks)
    .forEach((t) => {
      let g = groups.find((x) => x.fid === t.fid);
      if (!g) groups.push((g = { fid: t.fid, address: t.address, st: t.st, items: [] }));
      g.items.push(t);
    });
  // projects that can take a new task: active deals
  const projects = [];
  tasks.forEach((t) => !projects.some((p) => p.fid === t.fid) && projects.push({ fid: t.fid, address: t.address, st: t.st }));
  files.forEach((f) => f.st && ["contract", "rehab", "market"].includes(f.st) && !projects.some((p) => p.fid === f.id) && projects.push({ fid: f.id, address: f.address, st: f.st }));
  projects.sort((a, b) => (a.address < b.address ? -1 : 1));
  const run = async (key, fn) => {
    setBusyKey(key);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(e.message || "Could not save the change. Try again.");
    }
    setBusyKey(null);
  };
  const add = () => {
    const fid = draft.fid || proj || (projects[0] && projects[0].fid);
    if (!fid || !draft.label.trim()) return;
    run("add", () => onAdd(fid, draft.label.trim(), draft.due)).then(() => setDraft({ fid: draft.fid, label: "", due: "" }));
  };
  const doneShown = (done || []).filter((t) => !proj || t.fid === proj).sort((a, b) => (a.doneAt < b.doneAt ? 1 : -1));
  return (
    <div className="tasks">
      <DashHead title="Tasks" sub="Open tasks across the projects: each stage's checklist, utility and added tasks still open from an earlier stage, and the rehab schedule's tasks from their start dates." />
      <div className="tk-bar">
        <div className="lg-chips" role="group" aria-label="Show">
          {TASK_FILTERS.map(([k, l]) => (
            <button key={k} className={"lg-chip" + (filter === k ? " on" : "") + (k === "overdue" && counts.overdue ? " late" : "")} onClick={() => setFilter(k)} aria-pressed={filter === k}>
              {l} <em>{counts[k]}</em>
            </button>
          ))}
        </div>
        <select className="tk-proj" value={proj} onChange={(e) => setProj(e.target.value)} aria-label="Project">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.fid} value={p.fid}>
              {splitAddress(p.address)[0]}
            </option>
          ))}
        </select>
      </div>
      {projects.length > 0 && (
        <div className="tk-add">
          <select value={draft.fid || proj || (projects[0] && projects[0].fid) || ""} onChange={(e) => setDraft({ ...draft, fid: e.target.value })} aria-label="Add to project">
            {projects.map((p) => (
              <option key={p.fid} value={p.fid}>
                {splitAddress(p.address)[0]}
              </option>
            ))}
          </select>
          <input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="New task, e.g. Confirm the electric account is in the LLC's name" aria-label="New task" />
          <input type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} aria-label="Due date" title="Due date (optional)" />
          <button style={btnPrimary()} onClick={add} disabled={busyKey === "add" || !draft.label.trim()}>
            <Icon name="plus" size={14} /> Add task
          </button>
        </div>
      )}
      {err && <div className="tk-err">{err}</div>}
      {busy && <div className="tk-busy">Reading the projects' checklists… {busy.done} of {busy.total}</div>}
      {groups.length === 0 && !busy && (
        <div className="dcard tk-empty">{tasks.length ? "Nothing matches this filter." : "No open tasks. Tasks come from each project's task lists (Tasks in the project's menu), and you can add one above."}</div>
      )}
      {groups.map((g) => (
        <section key={g.fid} className="dcard tk-group" style={stageVars(g.st)}>
          <div className="dcard-h">
            <span className="stg-ico">
              <Icon name={stageMeta(g.st).icon || "scan"} size={18} stroke={2} />
            </span>
            <span className="tk-addr">{splitAddress(g.address)[0]}</span>
            <span className="tk-st">{stageMeta(g.st).label}</span>
            <span className="dcard-r">{g.items.length} open</span>
            <button className="dcard-link" onClick={() => onOpen(g.fid)}>
              Open project <Icon name="chevron" size={14} />
            </button>
          </div>
          <div className="tk-list">
            {g.items.map((t) => {
              const ds = taskDueState(t, today);
              return (
                <div key={t.key} className={"tk-row" + (busyKey === t.key ? " busy" : "") + (t.pm ? " pm" : "")} data-task={t.key}>
                  {t.ck === "liens" ? (
                    <button className="tk-pm" onClick={() => onOpenLiens && onOpenLiens(t)} title="Open the project's lien waivers" aria-label={`Open the lien waivers: ${t.label}`}>
                      <Icon name="chevron" size={13} />
                    </button>
                  ) : t.ck === "insur" ? (
                    <button className="tk-pm" onClick={() => onOpenContact && onOpenContact(t.ct)} title="Open the contractor's contact" aria-label={`Open the contact: ${t.label}`}>
                      <Icon name="chevron" size={13} />
                    </button>
                  ) : t.pm ? (
                    <button className="tk-pm" onClick={() => onOpenPm(t)} title="Open the project manager payments on the Expenses page" aria-label={`${t.pm === "terms" ? "Set the terms" : "Log the payment"}: ${t.label}`}>
                      <Icon name="chevron" size={13} />
                    </button>
                  ) : (
                    <input type="checkbox" checked={false} disabled={busyKey === t.key} onChange={() => run(t.key, () => onToggle(t, true))} aria-label={`Done: ${t.label}`} />
                  )}
                  <div className="tk-main">
                    <span className="tk-l">
                      {isNew(t) && <span className="tk-new">New</span>}
                      {t.label}
                      {t.url && (
                        <a href={t.url} target="_blank" rel="noopener noreferrer" className="ck-link">
                          Open <Icon name="link" size={12} />
                        </a>
                      )}
                    </span>
                    <span className="tk-meta">
                      {t.pm ? (
                        <React.Fragment>
                          Project manager payments ·{" "}
                          <button className="link-btn tk-pm-link" onClick={() => onOpenPm(t)}>
                            {t.pm === "terms" ? "Set the terms" : "Log the payment"}
                          </button>
                        </React.Fragment>
                      ) : t.ck === "liens" ? (
                        <React.Fragment>
                          Lien waivers{t.who ? ` · for ${t.who}` : ""} ·{" "}
                          <button className="link-btn tk-lw-link" onClick={() => onOpenLiens && onOpenLiens(t)}>
                            Open lien waivers
                          </button>
                        </React.Fragment>
                      ) : t.ck === "insur" ? (
                        <React.Fragment>
                          Contractor's insurance ·{" "}
                          <button className="link-btn tk-ins-link" onClick={() => onOpenContact && onOpenContact(t.ct)}>
                            Open the contact
                          </button>
                        </React.Fragment>
                      ) : t.ck === "sched" ? (
                        <React.Fragment>
                          Rehab schedule · {t.start === t.due ? fmtDateShort(t.due) : `${fmtDateShort(t.start)} – ${fmtDateShort(t.due)}`}
                          {t.who ? ` · ${t.who}` : ""} ·{" "}
                          <button className="link-btn tk-sch-link" onClick={() => onOpenSchedule && onOpenSchedule(t)}>
                            Open the schedule
                          </button>
                        </React.Fragment>
                      ) : (
                        <React.Fragment>
                          {t.uts ? (
                            `Utilities · ${plural(t.uts.length, "task")} still open from the purchase: ticking this ticks ${t.uts.length === 1 ? "it" : "them"}`
                          ) : (
                            <React.Fragment>
                              {TASK_CK_LABEL[t.ck]} checklist{t.carried ? ", still open from that stage" : ""}
                              {t.ut ? " · Utilities" : ""}
                            </React.Fragment>
                          )}
                          {t.who ? ` · for ${/@/.test(t.who) ? whoName(t.who) : t.who}` : ""}
                          {t.note ? ` · ${t.note}` : ""}
                        </React.Fragment>
                      )}
                    </span>
                  </div>
                  <span className={"tk-due " + ds}>{taskDueLabel(t, today)}</span>
                  {t.pm || t.uts || t.ck === "sched" || t.ck === "liens" || t.ck === "insur" ? (
                    <span />
                  ) : t.dueSet || dueEdit === t.key ? (
                    <input
                      type="date"
                      className="tk-date"
                      autoFocus={dueEdit === t.key && !t.dueSet}
                      value={t.dueSet ? t.due : ""}
                      onChange={(e) => (setDueEdit(null), run(t.key, () => onDue(t, e.target.value)))}
                      onBlur={() => dueEdit === t.key && setDueEdit(null)}
                      aria-label={`Due date: ${t.label}`}
                      title="Change the due date; clear it to remove"
                    />
                  ) : (
                    <button className="tk-setdue" onClick={() => setDueEdit(t.key)} aria-label={`Set a due date: ${t.label}`}>
                      <Icon name="cal" size={13} /> Due date
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {doneShown.length > 0 && (
        <details className="tk-done">
          <summary>Done in the last two weeks ({doneShown.length})</summary>
          {doneShown.map((t) => (
            <div key={t.key} className="tk-row done">
              <input type="checkbox" checked onChange={() => run(t.key, () => onToggle(t, false))} aria-label={`Not done: ${t.label}`} />
              <div className="tk-main">
                <span className="tk-l">{t.label}</span>
                <span className="tk-meta">
                  {splitAddress(t.address)[0]} · {agoLabel(t.doneAt)}
                  {t.by ? `, ${nameOnly(t.by)}` : ""}
                </span>
              </div>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
