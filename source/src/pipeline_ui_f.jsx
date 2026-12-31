// ============================================================================
// v30 — FlipperForce-style structure: dashboards (Leads / Active projects / Portfolio),
// a Project overview hub per deal, tools grouped under Deal analysis / Project management /
// Accounting, deal health, board view, "coming up" across deals, and budget vs actual.
// ============================================================================

// ---------- deal health (derived from the same rules as "Needs attention") ----------
const HEALTH = {
  ok: { label: "On track", fg: "#1B7F4C", bg: "#E6F4EC" },
  watch: { label: "Watch", fg: "#9A5B05", bg: "#FDF0D8" },
  risk: { label: "At risk", fg: "#B42318", bg: "#FDECEA" },
};
function healthOf(s, today) {
  if (!s || !ACTIVE_STAGES.includes(s.st)) return null;
  const att = attentionFor(s, today);
  const red = att.find((a) => a.lvl === "red");
  const amb = att.find((a) => a.lvl === "amber");
  if (red) return { key: "risk", ...HEALTH.risk, reason: red.text, all: att };
  if (amb) return { key: "watch", ...HEALTH.watch, reason: amb.text, all: att };
  return { key: "ok", ...HEALTH.ok, reason: "Nothing needs attention", all: att };
}
function HealthPill({ h }) {
  if (!h) return null;
  return (
    <span className="hp" style={{ background: h.bg, color: h.fg }} title={h.all && h.all.length ? h.all.map((a) => a.text).join("\n") : h.reason}>
      <i style={{ background: h.fg }} />
      {h.label}
    </span>
  );
}
function StagePill({ st }) {
  const m = stageMeta(st);
  return (
    <span className="sp">
      <i style={{ background: m.color }} />
      {m.label}
    </span>
  );
}

// ---------- dates coming up across every deal ----------
function upcomingFor(deals, today, days = 14) {
  const out = [];
  deals.forEach((d) => {
    const s = d.s;
    if (!s) return;
    const add = (date, label, onlyFuture) => {
      if (!date) return;
      const dd = daysBetween(today, date);
      if (dd == null || dd > days || dd < (onlyFuture ? 0 : -30)) return;
      out.push({ date, dd, label, d });
    };
    if (s.st === "contract") {
      add(s.ied, "Inspection period ends", true);
      add(s.ecd, "Purchase closing");
    }
    if (s.st === "rehab") add(s.rte, "Rehab target completion");
    if (s.st === "market" && s.bcd) add(s.bec, "Sale closing");
    // v151: when the loan is due; and for a deal from an email, the last day for offers and the visits
    if (ACTIVE_STAGES.includes(s.st)) add(s.lm, "Loan due back to the lender");
    if (isEarly(s.st)) add(s.fdu, "Offers due", true);
    if (s.st === "analyzing") String(s.fsh || "").split(",").forEach((x) => add(x, "Showing", true));
    if (s.st === "walk") {
      const v = visitOf(s, today);
      if (v.set && !v.past) add(v.date < today ? today : v.date, `Walkthrough${v.time ? `, ${fmtClock(v.time)}` : ""}`);
    }
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- navigation ----------
const DASHBOARDS = [
  ["overview", "Overview", "grid"],
  ["leads", "Properties", "funnel"],
  ["active", "Active projects", "hammer"],
  ["portfolio", "Sold Properties", "check"],
];
const DASH_META = {
  overview: { title: "Overview", sub: "Every live deal, from analysis to sale", stages: ["analyzing", "walk", "contract", "rehab", "market", "sold"] },
  leads: { title: "Properties", sub: "Deals you're analyzing, visiting and making offers on", stages: EARLY_STAGES },
  active: { title: "Active projects", sub: "Under contract, in rehab and on the market", stages: ["contract", "rehab", "market"] },
  portfolio: { title: "Sold Properties", sub: "Sold flips and how they did against the plan", stages: ["sold"] },
  dead: { title: "Dead deals", sub: "Deals that didn't go ahead", stages: ["dead"] },
  costs: { title: "Expense search", sub: "Every ledger line across the projects", stages: [] },
  tasks: { title: "Tasks", sub: "Open tasks across the projects", stages: [] },
  contacts: { title: "Contacts", sub: "The team's contacts", stages: [] },
  activity: { title: "Activity", sub: "Everything the team did, newest first", stages: [] },
};
// What an empty dashboard says: where its deals come from.
const DASH_EMPTY = {
  portfolio:
    "No sold flips yet. When a sale closes, open the deal and choose \u201cMark as sold\u201d: it moves here with the actual profit, the hold time and how it did against the original plan.",
  dead: "No dead deals. Deals you mark as dead from \u201cMore\u201d on a deal are kept here for reference.",
};
// Older saved filters (v26–v29) map onto the new dashboards.
const normDash = (k) =>
  DASH_META[k] ? k : isEarly(k) ? "leads" : ["contract", "rehab", "market"].includes(k) ? "active" : k === "sold" ? "portfolio" : "overview";
const dashOfStage = (st) => (isEarly(st) ? "leads" : st === "sold" ? "portfolio" : st === "dead" ? "dead" : "active");
// v95: a deal's tools, grouped as a side menu (FlipperForce-style). On a desktop the rail turns into this menu
// inside a deal; on a phone the same list is the strip under the header and the drawer.
const PROJECT_MENU = [
  ["Project", [["overview", "Overview", "home"], ["activity", "Activity log", "pulse"]]],
  ["Property", [["property", "Property data", "building"]]],
  ["Deal analysis", [["underwrite", "Flip analysis", "calc"], ["comps", "Comps", "trend"], ["forecast", "Forecast", "chart"]]],
  ["Project management", [["tasks", "Tasks", "list"], ["schedule", "Schedule", "gantt"], ["progress", "Progress check", "video"]]],
  ["Accounting", [["expenses", "Expenses", "receipt"], ["liens", "Lien waivers", "shield"], ["profit", "Profit statement", "dollar"]]],
  ["Files", [["docs", "Documents", "folder"], ["photos", "Photo log", "camera"]]],
];
const PROJECT_NAV = PROJECT_MENU.reduce((a, [, items]) => a.concat(items), []);
// Older tab keys (saved history entries, links inside the app) land on the screens that took their place:
// v50 merged Budget vs actual, Expenses and Documents; v95 split "Stages and milestones" (stages: the stage bar on
// the Overview, checklists: Tasks, milestones: Schedule, the log: Activity log).
// v96: Documents has its own screen again (Files › Documents)
const MODE_ALIAS = { budget: "expenses", actuals: "expenses", manage: "overview" };
// which of a deal's tools apply at its stage
const projectHidden = (stage) => [
  ...(FC_STAGES.includes(stage) ? [] : ["forecast"]),
  ...(GT_STAGES.includes(stage) ? [] : ["schedule", "progress"]),
  ...(LW_STAGES.includes(stage) ? [] : ["liens"]),
  ...(PT_STAGES.includes(stage) ? [] : ["tasks"]),
  ...(isEarly(stage) || stage === "dead" ? ["profit"] : []),
];
const normMode = (k) => MODE_ALIAS[k] || (PROJECT_NAV.some((x) => x[0] === k) ? k : "overview");
const RAIL_KEY = "kappa_rail_collapsed";
const readRailCollapsed = () => {
  try {
    return localStorage.getItem(RAIL_KEY) === "1";
  } catch (e) {
    return false;
  }
};
// The favicon set already carries Kappa's mark: reuse it for the collapsed rail.
const kappaMark = () => {
  try {
    const l = document.querySelector('link[rel="apple-touch-icon"]');
    return l ? l.href : null;
  } catch (e) {
    return null;
  }
};
// Global rail: portfolio-level views only. A deal's own tools live in the header tabs.
// v90: on a phone the rail is a drawer (opened from the header's menu button); "Install app" when Chrome offers it
// v95: inside a deal the rail is the deal's menu: back to its dashboard, the property, then its tools by group
function ProjectMenu({ menu, collapsed }) {
  const cur = normMode(menu.mode);
  const hide = menu.hide || [];
  return (
    <nav className="sb-nav sb-pnav" aria-label="Project">
      <button className="sb-item sb-back" onClick={menu.onBack} title={collapsed ? `Back to ${menu.backLabel}` : undefined}>
        <Icon name="back" size={16} />
        <span className="sb-label">{menu.backLabel}</span>
      </button>
      <div className="sb-proj" style={stageVars(menu.stage)} title={menu.address || "New deal"}>
        <span className="sb-proj-name">{menu.name || "New deal"}</span>
        <span className="sb-proj-st">
          <i />
          {stageMeta(menu.stage).label}
          {menu.dirty && <span className="sb-dirty" title="Unsaved changes" />}
        </span>
      </div>
      {PROJECT_MENU.map(([group, items]) => {
        const shown = items.filter(([k]) => !hide.includes(k));
        if (!shown.length) return null;
        return (
          <div key={group} className="sb-grp">
            <div className="sb-grp-h">{group}</div>
            {shown.map(([k, l, icn]) => (
              <button key={k} onClick={() => menu.go(k)} className={"sb-item" + (cur === k ? " on" : "")} title={collapsed ? l : undefined} aria-current={cur === k ? "page" : undefined} data-pnav={k}>
                <Icon name={icn} size={17} />
                <span className="sb-label">{l}</span>
                {menu.counts && menu.counts[k] ? <em>{menu.counts[k]}</em> : null}
              </button>
            ))}
          </div>
        );
      })}
    </nav>
  );
}
function Sidebar({ logo, view, filter, onFilter, counts, project, projectMenu, onNew, onSettings, collapsed, onToggle, drawer, onCloseDrawer }) {
  const mark = kappaMark();
  const inst = useInstallPrompt();
  return (
    <aside className={"sidebar no-print" + (collapsed ? " collapsed" : "") + (drawer ? " drawer-open" : "")} aria-label="Main navigation">
      {onCloseDrawer && (
        <button className="sb-drawer-x" onClick={onCloseDrawer} aria-label="Close the menu">
          <Icon name="x" size={18} />
        </button>
      )}
      <div className="sb-titleblock" title="Kappa Real Estate Investments, Deal Breaker">
        <img className="sb-logo" src={logo} alt="Kappa Real Estate Investments" />
        {mark && <img className="sb-mark" src={mark} alt="" aria-hidden="true" />}
        {!collapsed && <div className="sb-product">Deal Breaker</div>}
      </div>
      {projectMenu ? (
        <ProjectMenu menu={projectMenu} collapsed={collapsed} />
      ) : (
      <nav className="sb-nav" aria-label="Dashboards">
        {DASHBOARDS.map(([k, l, icn]) => (
          <button key={k} onClick={() => onFilter(k)} className={"sb-item" + (view === "portfolio" && filter === k ? " on" : "")} title={collapsed ? `${l} (${counts[k] || 0})` : undefined} aria-current={view === "portfolio" && filter === k ? "page" : undefined}>
            <Icon name={icn} size={17} />
            <span className="sb-label">{l}</span>
            <em>{counts[k] || 0}</em>
          </button>
        ))}
        <button onClick={() => onFilter("dead")} className={"sb-item sb-minor" + (view === "portfolio" && filter === "dead" ? " on" : "")} title={collapsed ? `Dead deals (${counts.dead || 0})` : undefined}>
          <Icon name="x" size={15} />
          <span className="sb-label">Dead deals</span>
          <em>{counts.dead || 0}</em>
        </button>
        <div className="sb-sep" />
        <button onClick={() => onFilter("tasks")} className={"sb-item sb-tasks" + (counts.tasks ? " has" : "") + (view === "portfolio" && filter === "tasks" ? " on" : "")} title={collapsed ? `Tasks (${counts.tasks || 0})` : "Open tasks across every project"} aria-current={view === "portfolio" && filter === "tasks" ? "page" : undefined}>
          <Icon name="check" size={17} />
          <span className="sb-label">Tasks</span>
          <em>{counts.tasks || 0}</em>
        </button>
        <button onClick={() => onFilter("contacts")} className={"sb-item" + (view === "portfolio" && filter === "contacts" ? " on" : "")} title={collapsed ? `Contacts (${counts.contacts || 0})` : "The team's contacts"} aria-current={view === "portfolio" && filter === "contacts" ? "page" : undefined}>
          <Icon name="users" size={17} />
          <span className="sb-label">Contacts</span>
          <em>{counts.contacts || 0}</em>
        </button>
        <button onClick={() => onFilter("activity")} className={"sb-item" + (view === "portfolio" && filter === "activity" ? " on" : "")} title={collapsed ? "Activity" : "Everything the team did, newest first"} aria-current={view === "portfolio" && filter === "activity" ? "page" : undefined}>
          <Icon name="pulse" size={17} />
          <span className="sb-label">Activity</span>
        </button>
        <button onClick={() => onFilter("costs")} className={"sb-item" + (view === "portfolio" && filter === "costs" ? " on" : "")} title={collapsed ? "Expense search" : "Search expenses across every project"} aria-current={view === "portfolio" && filter === "costs" ? "page" : undefined}>
          <Icon name="search" size={17} />
          <span className="sb-label">Expense search</span>
        </button>
      </nav>
      )}
      {project && !projectMenu && (
        <button className={"sb-project" + (view === "deal" ? " on" : "")} onClick={() => project.go(project.mode)} title={project.dirty ? `${project.name}: unsaved changes` : `Back to ${project.name}`}>
          <Icon name="home" size={17} />
          <span className="sb-project-txt">
            <span className="sb-project-k">Open deal</span>
            <span className="sb-project-v">
              {project.name}
              {project.dirty && <span className="sb-dirty" />}
            </span>
          </span>
        </button>
      )}
      <div className="sb-grow" />
      {inst.can && (
        <button className="sb-link sb-install" onClick={inst.install} title={collapsed ? "Install the app" : "Install Deal Breaker as an app on this device"}>
          <Icon name="install" size={17} /> <span className="sb-label">Install app</span>
        </button>
      )}
      <button className="sb-new" onClick={onNew} title={collapsed ? "New deal" : undefined}>
        <Icon name="plus" size={16} stroke={2.2} /> <span className="sb-label">New deal</span>
      </button>
      <button className="sb-link" onClick={onSettings} data-no-autoconnect="" title={collapsed ? "Settings" : undefined}>
        <Icon name="settings" size={17} /> <span className="sb-label">Settings</span>
      </button>
      <button className="sb-link sb-collapse" onClick={onToggle} aria-label={collapsed ? "Expand the menu" : "Collapse the menu"} title={collapsed ? "Expand" : "Collapse"}>
        <Icon name={collapsed ? "chevron" : "back"} size={16} /> <span className="sb-label">Collapse</span>
      </button>
    </aside>
  );
}
// Sticky header: Back, breadcrumb with the property switcher, search, account; the deal's tabs below.
// v157: the deals' folder couldn't be read: that's said on every dashboard, with when what's on screen was read. (It said
// "No deals in Drive yet", as if they were gone.)
function ListNote({ state, have, onRetry }) {
  if (!state || !state.err || (state.quiet && state.n < 2 && have)) return null;
  const at = state.at ? new Date(state.at) : null;
  const time = at ? `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}` : "";
  return (
    <div className="list-note no-print" role="alert">
      <Icon name="alert" size={18} stroke={2} />
      <span>
        <b>The deals couldn't be read: {state.err}.</b> {have && time ? `What you see here was read at ${time}. ` : ""}It tries again by itself.
      </span>
      <button onClick={onRetry} disabled={state.busy} className="link-btn">
        {state.busy ? "Trying…" : "Try again now"}
      </button>
    </div>
  );
}
function TopBar({ crumbs, connected, userEmail, onConnect, finder, onBack, tabs, bell, onMenu, undo, unsaved }) {
  const [open, setOpen] = useState(null); // "search" | "switch" | null
  const initials = (userEmail || "")
    .split("@")[0]
    .split(/[._-]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0].toUpperCase())
    .join("");
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    const t = setTimeout(() => document.addEventListener("click", close), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener("click", close);
    };
  }, [open]);
  return (
    <header className={"topbar no-print" + (tabs ? " has-tabs" : "")}>
      <div className="tb-row">
        {onMenu && (
          <button className="tb-menu" onClick={onMenu} aria-label="Open the menu">
            <Icon name="menu" size={20} />
          </button>
        )}
        {onBack && (
          <button className="tb-back" onClick={onBack} title="Back to the previous screen (Alt+←)" aria-label="Back to the previous screen">
            <Icon name="back" size={15} /> <span>Back</span>
          </button>
        )}
        <nav className="crumbs" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <React.Fragment key={i}>
              {i > 0 && <span className="crumb-sep">/</span>}
              {c.switcher ? (
                <span className="crumb-switch-wrap">
                  <button
                    className="crumb-switch"
                    onClick={(e) => {
                      e.stopPropagation();
                      connected && setOpen(open === "switch" ? null : "switch");
                    }}
                    disabled={!connected}
                    aria-haspopup="listbox"
                    aria-expanded={open === "switch"}
                    title={connected ? "Switch to another property" : c.label}
                  >
                    <b>{c.label}</b>
                    {connected && <Icon name="down" size={14} />}
                  </button>
                  {open === "switch" && <DealFinder {...finder} onClose={() => setOpen(null)} />}
                </span>
              ) : c.onClick ? (
                <button className="crumb" onClick={c.onClick}>
                  {c.label}
                </button>
              ) : (
                <b>{c.label}</b>
              )}
            </React.Fragment>
          ))}
        </nav>
        <div className="tb-right">
          {/* v157: a deal whose last changes aren't in Drive says so on every other screen too, with the way back to it */}
          {unsaved && (
            <button className="tb-unsaved" onClick={unsaved.go} title={`${unsaved.name}: ${unsaved.why}. Press to open it`}>
              <Icon name="alert" size={15} stroke={2} /> <span className="bt-l">{unsaved.name}</span> <b>not saved</b>
            </button>
          )}
          {undo && <UndoButtons h={undo} />}
          <div className="tb-sw">
            <button
              className="tb-search"
              onClick={(e) => {
                e.stopPropagation();
                connected && setOpen(open === "search" ? null : "search");
              }}
              disabled={!connected}
              title={connected ? "Search every saved deal" : "Connect Google first"}
            >
              <Icon name="search" size={15} /> <span>Search properties</span>
            </button>
            {open === "search" && <DealFinder {...finder} onClose={() => setOpen(null)} />}
          </div>
          {bell}
          {connected ? (
            <span className="tb-avatar" title={userEmail || "Connected to Google"}>
              {initials || "K"}
            </span>
          ) : (
            <button className="tb-connect" onClick={onConnect}>
              Connect Google
            </button>
          )}
        </div>
      </div>
      {tabs}
    </header>
  );
}
// v155: a strip that scrolls sideways, moved so the current item is in the middle of it
function scrollInStrip(box, sel) {
  const on = box && box.querySelector(sel);
  if (!on || !(box.scrollWidth > box.clientWidth)) return;
  const a = box.getBoundingClientRect(),
    b = on.getBoundingClientRect();
  box.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
}
function ProjectTabs({ mode, go, counts, hide }) {
  const cur = normMode(mode);
  // v155: the strip opens at the tab you're on (it stayed at its start, with the current tab out of sight)
  const strip = useRef(null);
  useEffect(() => scrollInStrip(strip.current, ".ptab.on"), [cur]);
  return (
    <div className="ptabs" role="tablist" aria-label="Project" ref={strip}>
      {PROJECT_NAV.filter(([k]) => !(hide || []).includes(k)).map(([k, l]) => (
        <button key={k} role="tab" aria-selected={cur === k} className={"ptab" + (cur === k ? " on" : "")} onClick={() => go(k)}>
          {l}
          {counts && counts[k] ? <em>{counts[k]}</em> : null}
        </button>
      ))}
    </div>
  );
}
// Save status: changes save themselves; the header says where they stand.
const AUTO_BLOCKED = {
  connect: "Not saved: connect Google to save",
  address: "Not saved yet: add the full address",
  exists: "Not saved: another deal already has this address. Click Save deal to choose",
  gone: "Not saved: this deal was deleted",
  folder: "Not saved: set the Drive folder in Settings",
};
// copies the property address in one click; a check shows it worked
function CopyAddress({ text }) {
  const [ok, setOk] = useState(false);
  const v = (text || "").trim();
  const copy = async () => {
    if (!v) return;
    let done = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(v);
        done = true;
      }
    } catch (e) {}
    if (!done) {
      try {
        const ta = document.createElement("textarea");
        ta.value = v;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand && document.execCommand("copy");
        ta.remove();
      } catch (e) {}
    }
    setOk(true);
    setTimeout(() => setOk(false), 1600);
  };
  return (
    <button className={"dh-copy no-print" + (ok ? " ok" : "")} onClick={copy} disabled={!v} title={ok ? "Copied" : "Copy the address"} aria-label={ok ? "Address copied" : "Copy the address"}>
      <Icon name={ok ? "check" : "copy"} size={16} />
    </button>
  );
}
// v155: a button with a menu. It closes with a press anywhere else, or Esc (it stayed open until the pointer left it)
// items: { l, icon, on, tone, off, sep, dot }
function HeadMenu({ label, aria, items, dots }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = (e) => !(box.current && box.current.contains(e.target)) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const list = items.filter(Boolean);
  if (!list.length) return null;
  const dot = list.some((x) => x.dot);
  return (
    <div className={"dh-menu" + (dots ? " dots" : "")} ref={box}>
      <button onClick={() => setOpen((o) => !o)} className="band-btn" aria-expanded={open} aria-haspopup="menu" aria-label={aria}>
        {dots ? <Icon name="more" size={18} stroke={2.6} /> : <React.Fragment>{label} <Icon name="down" size={14} /></React.Fragment>}
        {dot && <i className="ib-dot" aria-hidden="true" />}
      </button>
      {open && (
        <div className="menu" role="menu">
          {list.map((x) => (
            <button key={x.l} role="menuitem" className={x.sep ? "sep" : undefined} disabled={!!x.off} onClick={() => (setOpen(false), x.on())} style={x.tone ? { color: x.tone } : undefined} title={x.tip}>
              <Icon name={x.icon} /> {x.l}
              {x.dot && <i className="ib-dot" aria-label="The link shows older numbers" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function ProjectHeader({ address, setAddress, stage, health, context, dirty, saving, saveMsg, autoSave, autoBlocked, onSave, onExportCsv, onPrint, onBrief, briefOld, onStage, slim, history, offers }) {
  const phone = usePhone();
  const [typing, setTyping] = useState(false); // a phone shows the whole address; a tap on it opens it for typing
  const st = autoSave || {};
  const blank = !address.trim();
  const auto =
    autoBlocked === "gone"
      ? [AUTO_BLOCKED.gone, T.red]
      : autoBlocked && dirty
      ? [AUTO_BLOCKED[autoBlocked], T.amber]
      : st.status === "error"
        ? ["Not saved, retrying: " + (st.msg || "Drive error"), T.red]
        : saving || st.status === "saving"
          ? ["Saving…", T.txtMute]
          : dirty
            ? ["Unsaved changes", T.amber]
            : blank
              ? ["Saves itself once it has an address", T.txtMute]
              : ["All changes saved", T.txtMute];
  // v152: "Restored your last session" and "Dana updated this deal" are news, not errors
  const msgTone = saveMsg && !/^[✓↺↻]/.test(saveMsg) ? (saveMsg.startsWith("⚠") ? T.amber : T.red) : auto[1];
  const msg = saveMsg && !saveMsg.startsWith("✓") ? saveMsg.replace(/^[✓⚠❌↻↺]\s*/, "") : auto[0];
  // v74: on the navy band the status reads in light tints of the same meaning
  const msgCls = msgTone === T.red ? " bad" : msgTone === T.amber ? " warn" : !dirty && !blank && msg === auto[0] ? " ok" : "";
  // v155: everything saves itself, so Save deal shows only when it can't: something is missing, or Drive didn't take it
  const needSave = (dirty && autoBlocked && autoBlocked !== "gone") || st.status === "error";
  const saveFirst = needSave && autoBlocked && autoBlocked !== "gone"; // it waits for a press: then Save deal is the filled one
  const { next, also, prev, kill, restore } = stageActs(stage, history, offers);
  const briefTip = briefOld ? "The link investors have shows other numbers than this deal has now. Open to see what's different and update it" : "A one-page brief in Hebrew for investors: link and PDF";
  const live = stage !== "sold" && stage !== "dead";
  const brief = onBrief && { l: "Investor brief", icon: "briefcase", on: onBrief, dot: briefOld, tip: briefTip };
  const exp = [
    { l: "Download CSV", icon: "download", on: onExportCsv },
    { l: "Print or save as PDF", icon: "print", on: onPrint },
  ];
  const more = [
    also && { l: NEXT_ACTION_LABEL[also.key], icon: "arrow", on: () => onStage(also.key), sep: phone },
    prev && { l: `Move back to ${prev.label.toLowerCase()}`, icon: "back", on: () => onStage("back"), sep: phone && !also },
    kill && { l: "Mark dead", icon: "x", on: () => onStage("dead"), tone: T.red },
  ];
  const go = restore ? ["Restore deal", () => onStage("restore")] : next ? [NEXT_ACTION_LABEL[next.key], () => onStage(next.key)] : null;
  const status = (
    <span className={"dh-save" + msgCls} role="status">
      {msg}
    </span>
  );
  const save = needSave && (
    <button onClick={onSave} disabled={saving} title="Saves right now (Ctrl+S)" className={"band-btn" + (saveFirst ? " primary" : "")}>
      <Icon name="save" /> {saving ? "Saving…" : "Save deal"}
    </button>
  );
  // v155: on a phone the whole header is one line on every screen but the Overview, with everything in one menu (it took a
  // third of the screen, with the same five buttons on each tab)
  const small = phone && slim && !blank && !typing;
  const meta = (
    <div className="dh-meta">
      <StagePill st={stage} />
      <HealthPill h={health} />
      {context && !(small && needSave) && <span className="dh-context">{context}</span>}
    </div>
  );
  const goCls = "band-btn" + (saveFirst ? "" : " primary");
  if (phone)
    return (
      <div className={"deal-head dh-band" + (small ? " dh-slim" : "") + (needSave ? " ask" : "")} style={stageVars(stage)}>
        {!small && (
          <div className="dh-addr-row">
            {blank || typing ? (
              <input className="dh-addr" placeholder="Property address" value={address} onChange={(e) => (setTyping(true), setAddress(e.target.value))} onBlur={() => setTyping(false)} onKeyDown={(e) => e.key === "Enter" && e.target.blur()} autoFocus={typing} aria-label="Property address" />
            ) : (
              <button className="dh-addr" onClick={() => setTyping(true)} title="Change the address">
                {address}
              </button>
            )}
            {!blank && <CopyAddress text={address} />}
          </div>
        )}
        <div className="dh-row">
          {meta}
          {small && msgCls !== " ok" && status}
          <div className="dh-actions no-print">
            {!small && status}
            {save}
            {!small && go && (
              <button onClick={go[1]} className={goCls + " dh-next"}>
                {go[0]}
              </button>
            )}
            <HeadMenu dots aria="More actions" items={[small && go && { l: go[0], icon: "arrow", on: go[1] }, brief, ...exp, ...more]} />
          </div>
        </div>
      </div>
    );
  return (
    <div className="deal-head dh-band" style={stageVars(stage)}>
      <span className="pf-eyebrow">Kappa Real Estate Investments · Project</span>
      <div className="dh-addr-row">
        <CopyAddress text={address} />
        <input className="dh-addr" placeholder="Property address" value={address} onChange={(e) => setAddress(e.target.value)} aria-label="Property address" title={address.length > 44 ? address : undefined} />
      </div>
      <div className="dh-row">
        {meta}
        <div className="dh-actions no-print">
          {status}
          {save}
          {brief && live && !needSave && (
            <button onClick={onBrief} className={"band-btn ib-band" + (briefOld ? " old" : "")} title={briefTip}>
              <Icon name="briefcase" /> Investor brief
              {briefOld && <i className="ib-dot" aria-label="The link shows older numbers" />}
            </button>
          )}
          <HeadMenu label="Export" items={exp} />
          <HeadMenu label="More" aria="More stage actions" items={[(!live || needSave) && brief, ...more]} />
          {go && (
            <button onClick={go[1]} className={goCls}>
              {go[0]}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- dashboards ----------
const DASH_LAYOUT_KEY = "kappa_dash_layout";
// Capital deployed, split by who funded it: investors, external loans (outside lenders' principal received)
// and Kappa (its own money, including a Kappa internal loan). v149: external loans are their own line, with
// each lender and its amount, at Arie's ask ("90K external loans", whose and how much).
const capLenders = (rows) => {
  const by = {};
  rows
    .filter((r) => r.len > 0)
    .forEach((r) => {
      const k = r.lender || "";
      if (!by[k]) by[k] = { name: k, amt: 0, deals: [] };
      by[k].amt += r.len;
      by[k].deals.push(r.name);
    });
  return Object.values(by).sort((x, y) => y.amt - x.amt);
};
function CapitalSplit({ cap, total, rows }) {
  const pct = (v) => `${Math.round((v / total) * 100)}%`;
  const lenders = capLenders(rows);
  const lname = (l) => l.name || "Lender not named";
  const tip = [
    `Investors ${fmt(cap.inv)} (${pct(cap.inv)}) · External loans ${fmt(cap.len)} (${pct(cap.len)}) · Kappa ${fmt(cap.own)} (${pct(cap.own)})`,
    ...lenders.map((l) => `${lname(l)}: ${fmt(l.amt)} (${l.deals.join(", ")})`),
    "",
    ...rows.map((r) => `${r.name}: ${fmt(r.D)}. Investors ${fmt(r.inv)}${r.len ? `, external loan ${fmt(r.len)} (${r.lender || "lender not named"})` : ""}, Kappa ${fmt(r.own)}`),
  ].join("\n");
  return (
    <div className="cap-split" title={tip}>
      <div className="cap-bar" aria-hidden="true">
        {cap.inv > 0 && <i className="inv keep-color" style={{ width: `${(cap.inv / total) * 100}%` }} />}
        {cap.len > 0 && <i className="len keep-color" style={{ width: `${(cap.len / total) * 100}%` }} />}
        {cap.own > 0 && <i className="own keep-color" style={{ width: `${(cap.own / total) * 100}%` }} />}
      </div>
      <div className="cap-l">
        <span>
          <i className="inv keep-color" />
          Investors <b>{fmtK(cap.inv)}</b>
        </span>
        <span>
          <i className="len keep-color" />
          External loans <b>{fmtK(cap.len)}</b>
        </span>
        <span>
          <i className="own keep-color" />
          Kappa <b>{fmtK(cap.own)}</b>
        </span>
      </div>
      {lenders.length > 0 ? (
        <div className="cap-loans">
          {lenders.map((l) => (
            <em key={l.name} className="cap-sub">
              <span className={l.name ? "" : "cap-noname"}>{lname(l)}</span> <b>{fmtK(l.amt)}</b> · {l.deals.join(", ")}
            </em>
          ))}
        </div>
      ) : (
        <em className="cap-sub">No external loans</em>
      )}
    </div>
  );
}

function Dashboard({ filter: rawFilter, files, summaries, busy, connected, hasClientId, teamSetup, userEmail, onRetrySetup, invited, onConnect, onOpenSettings, onOpen, onNew, onRefresh, listState }) {
  const filter = normDash(rawFilter);
  const meta = DASH_META[filter];
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("updated");
  const [stageF, setStageF] = useState("all");
  const [layout, setLayoutRaw] = useState(() => {
    try {
      const v = localStorage.getItem(DASH_LAYOUT_KEY);
      return v === "board" || v === "map" ? v : "table";
    } catch (e) {
      return "table";
    }
  });
  const setLayout = (v) => {
    setLayoutRaw(v);
    try {
      localStorage.setItem(DASH_LAYOUT_KEY, v);
    } catch (e) {}
  };
  // v151: another dashboard starts without the last one's search too (it hid deals there)
  useEffect(() => {
    setStageF("all");
    setQ("");
  }, [filter]);
  const today = todayISO();
  const year = today.slice(0, 4);
  const isDup = dupDeals(files);
  const deals = files.map((f) => {
    const s = summaries[f.id] || null;
    const [street, city] = splitAddress(f.name);
    return { f, s, street, city, dup: isDup(f), att: attentionFor(s, today), h: healthOf(s, today) };
  });
  const inDash = (d) => (d.s ? meta.stages.includes(d.s.st) : filter === "overview");
  const mine = deals.filter(inDash);
  const ql = q.trim().toLowerCase();
  let shown = mine.filter((d) => (stageF === "all" || (d.s && d.s.st === stageF)) && (!ql || d.f.name.toLowerCase().includes(ql)));
  const stageOrder = (d) => (d.s ? (d.s.st === "dead" ? 9 : stageIdx(d.s.st)) : 10);
  const profitOf = dealProfit;
  const hRank = (d) => (d.h ? { risk: 0, watch: 1, ok: 2 }[d.h.key] : 3);
  shown = [...shown].sort((a, b) => {
    if (sort === "profit") return (profitOf(b.s) ?? -1e12) - (profitOf(a.s) ?? -1e12);
    if (sort === "stage") return stageOrder(a) - stageOrder(b) || (b.f.modifiedTime || "").localeCompare(a.f.modifiedTime || "");
    if (sort === "attention") return hRank(a) - hRank(b) || b.att.length - a.att.length;
    return (b.f.modifiedTime || "").localeCompare(a.f.modifiedTime || "");
  });

  if (!connected)
    return (
      <React.Fragment>
        <DashHead title={meta.title} sub="Not connected to Google Drive" />
        <div className="pf-empty">
          <h2>{invited ? "You're invited to Kappa's deals" : "Your flip portfolio"}</h2>
          <p>
            {invited
              ? "Connect Google with your Kappa account (kappainv.com) to open the team's deals."
              : "Connect Google Drive to see every deal, from analysis through rehab to sale, in one place."}
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            {hasClientId ? (
              <button onClick={onConnect} style={btnPrimary()}>
                Connect Google
              </button>
            ) : (
              <button onClick={onOpenSettings} style={btnPrimary()}>
                Open settings
              </button>
            )}
            <button onClick={onNew} style={btnGhost()}>
              New deal
            </button>
          </div>
        </div>
      </React.Fragment>
    );

  // Signed in, but this browser doesn't know the deals folder yet: it's found through the team settings file
  if (teamSetup)
    return (
      <React.Fragment>
        <DashHead title={meta.title} sub={userEmail ? "Signed in as " + userEmail : "Signed in"} />
        <div className="pf-empty pf-setup">
          {teamSetup.status === "searching" ? (
            <React.Fragment>
              <h2>Setting up your access</h2>
              <p>Looking for Kappa's deals folder in your Google Drive…</p>
            </React.Fragment>
          ) : (
            <React.Fragment>
              <h2>{teamSetup.status === "noaccess" ? "This account can't open Kappa's deals folder yet" : "Kappa's deals folder wasn't found"}</h2>
              <p>
                {teamSetup.status === "error"
                  ? "Google Drive didn't answer (" + (teamSetup.msg || "error") + "). Try again in a moment."
                  : teamSetup.status === "noaccess"
                    ? `The invite link points to the deals folder, but it isn't shared with ${userEmail || "this Google account"}. Ask Arie to share it (as Editor), then try again.`
                    : `No Kappa deals are shared with ${userEmail || "this Google account"} yet. Ask Arie to share the deals folder with this account (as Editor), or to send you the invite link from Settings. Then try again.`}
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <button onClick={onRetrySetup} style={btnPrimary()}>
                  Try again
                </button>
                <button onClick={onOpenSettings} style={btnGhost()} data-no-autoconnect>
                  Enter settings by hand
                </button>
              </div>
            </React.Fragment>
          )}
        </div>
      </React.Fragment>
    );

  // v157: nothing was read yet: the numbers would all say zero
  if (!files.length && listState && (listState.err || !listState.at))
    return (
      <React.Fragment>
        <DashHead title={meta.title} sub={fmtDay(today, true)} />
        <div className="pf-empty pf-setup">
          <h2>{listState.err ? "The deals couldn't be read" : "Reading the deals from Google Drive…"}</h2>
          {listState.err && (
            <React.Fragment>
              <p>{listState.err.charAt(0).toUpperCase() + listState.err.slice(1)}. They're safe in Drive, and the app tries again by itself.</p>
              <button onClick={onRefresh} disabled={listState.busy} style={btnPrimary()}>
                {listState.busy ? "Trying…" : "Try again now"}
              </button>
            </React.Fragment>
          )}
        </div>
      </React.Fragment>
    );

  // ---- tiles ----
  const S = deals.filter((d) => d.s).map((d) => d.s);
  const active = S.filter((s) => ACTIVE_STAGES.includes(s.st));
  const deployedOf = (s) => (s.st === "contract" ? s.emd || 0 : s.spent || s.pp || 0);
  const capital = active.reduce((t, s) => t + deployedOf(s), 0);
  // who funded it: investors' money in, then lenders' principal, then Kappa's own (capped at what was deployed)
  const capRows = deals
    .filter((d) => d.s && ACTIVE_STAGES.includes(d.s.st))
    .map((d) => {
      const D = deployedOf(d.s);
      const inv = Math.max(0, Math.min(d.s.ci || 0, D));
      const len = Math.max(0, Math.min(d.s.cl || 0, D - inv));
      return { name: d.street, D, inv, len, own: Math.max(0, D - inv - len), lender: len > 0 ? d.s.cln || "" : "" };
    });
  const cap = capRows.reduce((a, r) => ({ inv: a.inv + r.inv, len: a.len + r.len, own: a.own + r.own }), { inv: 0, len: 0, own: 0 });
  const capKnown = active.every((s) => s.fs !== undefined);
  const capSplit =
    capital > 0 && capKnown ? (
      <CapitalSplit cap={cap} total={capital} rows={capRows} />
    ) : null;
  // v151: the active deals' forecasts, against the plans they were bought on
  const projected = active.reduce((t, s) => t + (dealProfit(s) || 0), 0);
  const planned = active.filter((s) => dealPlan(s) != null);
  const planSum = planned.reduce((t, s) => t + dealPlan(s), 0);
  const planDelta = planned.reduce((t, s) => t + (dealProfit(s) || 0), 0) - planSum;
  const planPill = !planned.length ? null : Math.round(planDelta) === 0 ? "as planned" : `${planDelta > 0 ? "↑" : "↓"} ${fmt(Math.abs(planDelta))} ${planDelta > 0 ? "above" : "below"} the ${fmt(planSum)} plan`;
  const planTone = planPill ? (planDelta >= -0.5 ? "green" : "red") : null;
  const reading = active.some(dealWaiting);
  const fcTile = (rest) => (reading ? ["Forecast profit", "…", "reading the forecasts"] : ["Forecast profit", fmt(projected), planPill || rest, projected < 0, false, null, planTone]);
  const sold = S.filter((s) => s.st === "sold");
  const soldYr = sold.filter((s) => (s.sd || "").startsWith(year));
  const realized = soldYr.reduce((t, s) => t + (s.ap || 0), 0);
  // v151: with last year's beside it, so January doesn't start from an empty page
  const soldLast = sold.filter((s) => (s.sd || "").startsWith(String(Number(year) - 1)));
  const lastYr = soldLast.length ? `${fmt(soldLast.reduce((t, s) => t + (s.ap || 0), 0))} in ${Number(year) - 1}` : "";
  const notFinal = sold.filter((s) => s.nf > 0).length;
  const flips = sold.filter((s) => s.acd && s.sd).map((s) => daysBetween(s.acd, s.sd));
  const avgDays = flips.length ? Math.round(flips.reduce((a, b) => a + b, 0) / flips.length) : null;
  const cnt = (st) => S.filter((s) => s.st === st).length;
  const leads = S.filter((s) => isEarly(s.st));
  const leadSum = leads.reduce((t, s) => t + (dealProfit(s) || 0), 0);
  const rehabs = active.filter((s) => s.rb > 0 && (s.st === "rehab" || s.st === "market"));
  const rbSum = rehabs.reduce((t, s) => t + s.rb, 0);
  const rspSum = rehabs.reduce((t, s) => t + (s.rsp || 0), 0);
  const attDeals = mine.filter((d) => d.att.length && d.s && d.s.st !== "dead");
  const tiles = {
    overview: [
      ["Active projects", String(active.length), `${leads.length} ${leads.length === 1 ? "property" : "properties"} in analysis`],
      ["Capital deployed", fmt(capital), "spent so far plus deposits", false, false, capSplit],
      fcTile("active projects"),
      [`Realized in ${year}`, fmt(realized), [soldYr.length ? `${soldYr.length} sold this year` : "No sales yet this year", lastYr].filter(Boolean).join(", "), realized < 0],
      ["Days to flip", avgDays != null ? String(avgDays) : "—", flips.length ? `average of ${flips.length} sold` : "Average after the first sale"],
    ],
    leads: [
      ["Properties", String(leads.length), cnt("walk") ? `${cnt("analyzing")} analyzing, ${cnt("walk")} walkthrough` : "being analyzed"],
      ["Grade B- or better", String(leads.filter((s) => /^[AB]/.test(s.gr || "")).length), "close to the target or above it"],
      ["Offers out", String(leads.filter((s) => s.oa && /sent|counter/i.test(s.os || "")).length), "sent or countered"],
      // v152: every one of them, the ones that would lose too: the same sum as the Pipeline's Analyzing step (it left those out)
      ["Projected profit", fmt(leadSum), "if every one closes", leadSum < 0],
    ],
    active: [
      ["Active projects", String(active.length), ["contract", "rehab", "market"].map((k) => `${cnt(k)} ${stageMeta(k).label.toLowerCase()}`).join(", ")],
      ["Capital deployed", fmt(capital), "spent so far plus deposits", false, false, capSplit],
      fcTile("across active projects"),
      ["Rehab budget used", rbSum > 0 ? `${Math.round((rspSum / rbSum) * 100)}%` : "—", rbSum > 0 ? `${fmtK(rspSum)} of ${fmtK(rbSum)}${rehabs.every((s) => s.rbf) ? " (forecast)" : ""}` : "no rehab under way"],
      [
        "Needs attention",
        `${attDeals.length} ${attDeals.length === 1 ? "deal" : "deals"}`,
        attDeals.length ? `${attDeals.reduce((t, d) => t + d.att.length, 0)} alerts, ${attDeals.filter((d) => d.h && d.h.key === "risk").length} at risk` : "all on track",
        false,
        attDeals.some((d) => d.h && d.h.key === "risk"),
      ],
    ],
    portfolio: [
      ["Flips sold", String(sold.length), `${soldYr.length} this year${notFinal ? `, ${notFinal} not final` : ""}`],
      [`Realized in ${year}`, fmt(realized), ["actual profit", lastYr].filter(Boolean).join(", "), realized < 0],
      ["Average profit", sold.length ? fmt(sold.reduce((t, s) => t + (s.ap || 0), 0) / sold.length) : "—", "per flip"],
      ["Against the plan", sold.length ? (sold.reduce((t, s) => t + ((s.ap || 0) - (s.bnp != null ? s.bnp : s.np || 0)), 0) >= 0 ? "+" : "") + fmt(sold.reduce((t, s) => t + ((s.ap || 0) - (s.bnp != null ? s.bnp : s.np || 0)), 0)) : "—", "actual minus original plan"],
      ["Days to flip", avgDays != null ? String(avgDays) : "—", "purchase to sale, average"],
    ],
    // v162: with the stage they were in, so it shows how many fell on the numbers and how many after somebody saw the house
    dead: [
      [
        "Dead deals",
        String(cnt("dead")),
        [["analyzing", "while analyzing"], ["walk", "at the walkthrough"], ["contract", "under contract"], ["rehab", "in rehab"], ["market", "on the market"]]
          .map(([k, l]) => [S.filter((s) => s.st === "dead" && (s.dfs || "analyzing") === k).length, l])
          .filter(([n]) => n)
          .map(([n, l]) => `${n} ${l}`)
          .join(", ") || "kept for reference",
      ],
      // v169: the ones somebody else bought, and how far our best offer was
      ...(() => {
        const l = S.filter((s) => s.st === "dead" && s.lt1);
        const g = l.filter((s) => s.lpr > s.lbo && s.lbo > 0).map((s) => s.lpr - s.lbo);
        return l.length ? [["Lost to a higher offer", String(l.length), g.length ? (g.length === 1 ? `${fmt(g[0])} above our offer` : `${fmt(g.reduce((a, b) => a + b, 0) / g.length)} above our offer, on average`) : "no price written down"]] : [];
      })(),
    ],
  }[filter];
  const withDates = ["overview", "leads", "active"].includes(filter);
  const upcoming = withDates ? upcomingFor(mine, today) : [];
  const attention = attDeals
    .flatMap((d) => d.att.map((a) => ({ ...a, d })))
    .sort((a, b) => (a.lvl === b.lvl ? 0 : a.lvl === "red" ? -1 : 1));
  // v96: Table, Pipeline (the board, one column per stage) and Map; one stage has no pipeline to show
  // (v162: nor do the two of Properties, whose table says more than two columns of cards)
  const canBoard = meta.stages.length > 2;
  const lay = layout === "board" && !canBoard ? "table" : layout;

  return (
    <div>
      <DashHead
        overlap
        title={meta.title}
        sub={
          <React.Fragment>
            <span className="pf-sub-l">{meta.sub} · </span>
            {mine.length} {mine.length === 1 ? "deal" : "deals"} · {fmtDay(today, true)}
          </React.Fragment>
        }
        right={
          <React.Fragment>
            {busy && <span className="pf-busy">Loading deals…</span>}
            <div className="seg" role="group" aria-label="Layout">
              <button className={lay === "table" ? "on" : ""} onClick={() => setLayout("table")}>
                <Icon name="list" size={15} /> Table
              </button>
              {canBoard && (
                <button className={lay === "board" ? "on" : ""} onClick={() => setLayout("board")}>
                  <Icon name="board" size={15} /> Pipeline
                </button>
              )}
              <button className={lay === "map" ? "on" : ""} onClick={() => setLayout("map")}>
                <Icon name="map" size={15} /> Map
              </button>
            </div>
            <button onClick={onRefresh} className="band-btn" title="Read the deals from Drive again" aria-label="Refresh">
              <Icon name="refresh" /> <span className="bt-l">Refresh</span>
            </button>
          </React.Fragment>
        }
      />
      <div className={"pf-strip" + (tiles.length === 4 ? " strip-4" : tiles.length === 1 ? " strip-1" : "")}>
        {tiles.map(([k, v, h, neg, warn, x, pill]) => {
          const [icon, tone] = tileLook(k);
          const quiet = v === "—" || v === "$0" || v === "0";
          return (
            <div key={k} className={"pf-tile t-" + tone}>
              <span className="pf-ico">
                <Icon name={icon} size={22} stroke={2} />
              </span>
              <div className="pf-tile-b">
                <span>{k}</span>
                <b style={neg ? { color: T.red } : warn ? { color: T.red } : undefined}>{v}</b>
                {x || <em className={"pill p-" + (pill || (warn ? "red" : quiet ? "gray" : tone))}>{h}</em>}
              </div>
            </div>
          );
        })}
      </div>

      {(upcoming.length > 0 || attention.length > 0) && (
        <div className="dash-pair">
          {withDates && <ComingUp items={upcoming} onOpen={onOpen} />}
          <AttentionList items={attention} onOpen={onOpen} />
        </div>
      )}

      {meta.stages.length > 2 && <PipelineFunnel stages={meta.stages} deals={mine} value={stageF} onChange={setStageF} />}
      <div className="pf-tools no-print">
        <span className="pf-search">
          <Icon name="search" size={15} />
          <input placeholder="Search by address" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search deals by address" />
        </span>
        {/* v162: the two stages of Properties, as small buttons beside the search: the big steps pushed the table off the screen */}
        {meta.stages.length === 2 && (
          <span className="pf-stg" role="group" aria-label="Filter by stage">
            {["all", ...meta.stages].map((k) => (
              <button key={k} className={stageF === k ? "on" : ""} style={k === "all" ? undefined : stageVars(k)} onClick={() => setStageF(k)} aria-pressed={stageF === k}>
                {k !== "all" && <i />}
                {k === "all" ? "All" : stageMeta(k).label} <b>{k === "all" ? mine.length : mine.filter((d) => d.s && d.s.st === k).length}</b>
              </button>
            ))}
          </span>
        )}
        {lay === "table" && (
          <label className="pf-sort">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="updated">Recently updated</option>
              <option value="attention">Needs attention first</option>
              <option value="stage">By stage</option>
              <option value="profit">Highest profit</option>
            </select>
          </label>
        )}
      </div>

      {shown.length === 0 && lay === "table" ? (
        <div className="pf-none">
          {files.length === 0 ? (
            <React.Fragment>
              No deals in Drive yet.{" "}
              <button onClick={onNew} className="link-btn">
                Start a new deal
              </button>
            </React.Fragment>
          ) : ql ? (
            `No deals match “${q}”.`
          ) : (
            DASH_EMPTY[filter] || `No deals in ${meta.title.toLowerCase()} yet.`
          )}
        </div>
      ) : lay === "board" ? (
        <Board stages={stageF === "all" ? meta.stages : [stageF]} deals={shown} today={today} onOpen={onOpen} />
      ) : lay === "map" ? (
        <DealMap deals={shown} onOpen={onOpen} />
      ) : (
        <DealTable filter={filter} deals={shown} today={today} onOpen={onOpen} />
      )}
    </div>
  );
}
// v74: each key number's icon and color
const TILE_LOOK = {
  "Active projects": ["briefcase", "blue"],
  "Capital deployed": ["dollar", "teal"],
  "Forecast profit": ["trend", "green"],
  "Days to flip": ["clock", "violet"],
  Properties: ["scan", "violet"],
  "Grade B- or better": ["check", "green"],
  "Offers out": ["contract", "blue"],
  "Projected profit": ["trend", "green"],
  "Rehab budget used": ["hammer", "amber"],
  "Needs attention": ["alert", "orange"],
  "Flips sold": ["trophy", "green"],
  "Average profit": ["dollar", "teal"],
  "Against the plan": ["trend", "blue"],
  "Dead deals": ["x", "gray"],
  // a deal's Stages and milestones strip
  "Rehab day": ["clock", "amber"],
  Rehab: ["hammer", "amber"],
  "Budget used": ["dollar", "teal"],
  "Work complete": ["check", "green"],
  "Deal grade": ["calc", "violet"],
  "Max allowable offer": ["tag", "blue"],
  "Last offer": ["contract", "blue"],
  Walkthrough: ["cal", "teal"],
  Status: ["scan", "violet"],
  "Contract price": ["contract", "blue"],
  "Earnest money": ["dollar", "teal"],
  "Inspection period": ["clock", "amber"],
  Closing: ["cal", "blue"],
  Since: ["clock", "gray"],
  "Was in": ["scan", "gray"],
  "Days on market": ["clock", "violet"],
  "List price": ["tag", "teal"],
  "Another month costs": ["dollar", "amber"],
  "Actual profit": ["trophy", "green"],
  "vs original plan": ["trend", "blue"],
  "vs plan": ["trend", "blue"],
  "Hold time": ["clock", "violet"],
  "Sale price": ["tag", "green"],
};
const tileLook = (k) => TILE_LOOK[k] || (/^Realized/.test(k) ? ["trophy", "amber"] : ["grid", "gray"]);
// v162: the Walkthrough step says when the next visit is ("tomorrow, 12:30 PM"); with none ahead, how many wait for a decision
const walkNextOf = (l) => {
  const v = l.map((s) => ({ ...visitOf(s), out: offerOut(s.oa, s.os) }));
  const next = v.filter((x) => x.set && !x.past).sort((a, b) => (a.date + (a.time || "99")).localeCompare(b.date + (b.time || "99")))[0];
  if (next) return `${next.days <= 6 ? relDays(next.days) : fmtDateShort(next.date)}${next.time ? `, ${fmtClock(next.time).replace(" ", "\u00a0")}` : ""}`;
  const wait = v.filter((x) => x.past && !x.out).length;
  return wait ? `${wait} to decide on` : "";
};
// The pipeline as one bar: how many deals sit in each stage and what they're worth. Click a stage to filter.
function PipelineFunnel({ stages, deals, value, onChange }) {
  const rows = stages.map((st) => {
    const ds = deals.filter((d) => d.s && d.s.st === st);
    return { st, n: ds.length, v: ds.reduce((t, d) => t + (dealProfit(d.s) || 0), 0), next: st === "walk" ? walkNextOf(ds.map((d) => d.s)) : "" };
  });
  const total = rows.reduce((t, r) => t + r.n, 0);
  const worth = rows.reduce((t, r) => t + r.v, 0);
  const pick = (st) => onChange(value === st ? "all" : st);
  // v74: the stages as numbered cards joined by arrows, each in its own color; click one to filter
  // v91: the step number sits apart as a "STEP n" tag in the card's corner, and the deal count is the big number,
  // so "2 Under contract" can't be read as two deals under contract
  return (
    <section className={"fn no-print" + (value !== "all" ? " filtered" : "")} aria-label="Pipeline by stage">
      <div className="fn-top">
        <h2 className="pill-title">Pipeline</h2>
        <span>
          {total} {total === 1 ? "deal" : "deals"}
          {total ? `, ${fmtK(worth)} profit (forecast${stages.includes("sold") ? " and realized" : ""})` : ""}. Click a stage to filter.
        </span>
        <button className={"fn-all" + (value === "all" ? " on" : "")} onClick={() => onChange("all")}>
          All {total}
        </button>
      </div>
      <div className="fn-steps" role="group" aria-label="Filter by stage">
        {rows.map((r, i) => {
          const m = stageMeta(r.st);
          return (
            <React.Fragment key={r.st}>
              {i > 0 && (
                <span className="fn-arrow" aria-hidden="true">
                  <Icon name="arrow" size={18} stroke={2.2} />
                </span>
              )}
              <button className={"fn-step" + (value === r.st ? " on" : "") + (r.n === 0 ? " zero" : "")} style={stageVars(r.st)} onClick={() => pick(r.st)} aria-pressed={value === r.st} data-step={stageIdx(r.st) + 1}>
                <span className="fn-ico">
                  <Icon name={m.icon} size={20} stroke={2} />
                </span>
                <span className="fn-step-l">{m.label}</span>
                <b>
                  <span className="fn-n">{r.n}</span> {r.n === 1 ? "deal" : "deals"}
                </b>
                <em>{r.n ? r.next || `${fmtK(r.v)} ${r.st === "sold" ? "realized" : "forecast"}` : "none yet"}</em>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </section>
  );
}
// v74: a dashboard opens on a navy band; with overlap, the key-number cards below ride up into it
function DashHead({ title, sub, right, overlap }) {
  return (
    <div className={"pf-head pf-band" + (overlap ? " overlap" : "")}>
      <div className="pf-band-l">
        <span className="pf-eyebrow">Kappa Real Estate Investments · Fix &amp; Flip</span>
        <h1 className="pf-title">{title}</h1>
        <div className={"pf-sub" + (typeof sub === "string" ? " txt" : "")}>{sub}</div>
      </div>
      {right && <div className="dh-actions">{right}</div>}
    </div>
  );
}
const MONTHS3 = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
// v74: dates as small calendar chips in the deal's stage color; late ones in red
function ComingUp({ items, onOpen }) {
  return (
    <section className="dcard dash-panel">
      <div className="dcard-h">
        <span className="dp-ico t-blue">
          <Icon name="cal" size={18} stroke={2} />
        </span>
        Coming up
        <span className="dcard-r">next 14 days</span>
      </div>
      {items.length === 0 ? (
        <div className="dcard-empty">No closings or deadlines in the next two weeks.</div>
      ) : (
        items.slice(0, 7).map((x, i) => (
          <button key={i} className="cu-row" onClick={() => onOpen(x.d.f)}>
            <span className={"cu-date" + (x.dd < 0 ? " late" : x.dd <= 3 ? " soon" : "")} style={stageVars(x.d.s.st)}>
              {x.dd < 0 ? (
                <React.Fragment>
                  <i>LATE</i>
                  <b>{-x.dd}d</b>
                </React.Fragment>
              ) : (
                <React.Fragment>
                  <i>{MONTHS3[Number(x.date.slice(5, 7)) - 1]}</i>
                  <b>{Number(x.date.slice(8, 10))}</b>
                </React.Fragment>
              )}
            </span>
            <span className="cu-txt">
              <span className="cu-label">{x.label}</span>
              <span className="cu-deal">
                {x.d.street}
                {x.d.s.st === "walk" && /^Walkthrough/.test(x.label) ? "" : ` · ${stageMeta(x.d.s.st).label.toLowerCase()}`}
                {x.dd >= 0 && x.dd <= 3 ? ` · ${x.dd === 0 ? "today" : x.dd === 1 ? "tomorrow" : `in ${x.dd} days`}` : ""}
              </span>
            </span>
          </button>
        ))
      )}
    </section>
  );
}
function AttentionList({ items, onOpen }) {
  const [all, setAll] = useState(false);
  const list = all ? items : items.slice(0, 6);
  return (
    <section className="dcard dash-panel">
      <div className="dcard-h">
        <span className="dp-ico t-orange">
          <Icon name="alert" size={18} stroke={2} />
        </span>
        Needs attention
        <span className={"dcard-r" + (items.length ? " count" : "")}>{items.length ? `${items.length} ${items.length === 1 ? "item" : "items"}` : "0"}</span>
      </div>
      {items.length === 0 ? (
        <div className="dcard-empty">Nothing needs attention.</div>
      ) : (
        list.map((a, i) => (
          <button key={i} className={"cu-row att-row" + (a.lvl === "red" ? " red" : "")} onClick={() => onOpen(a.d.f)}>
            <i className={"att-dot" + (a.lvl === "red" ? " red" : "")} />
            <span className="cu-txt">
              <span className="cu-label">{String(a.text || "").replace(/^./, (c) => c.toUpperCase())}</span>
              <span className="cu-deal">
                {a.d.street} · {stageMeta(a.d.s.st).label.toLowerCase()}
              </span>
            </span>
          </button>
        ))
      )}
      {items.length > 6 && (
        <button className="pf-att-more" onClick={() => setAll((x) => !x)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}
function Board({ stages, deals, today, onOpen }) {
  return (
    <div className={"board" + (stages.length > 5 ? " six" : "")} style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(${stages.length > 5 ? 182 : 214}px, 1fr))` }}>
      {stages.map((st) => {
        const col = deals.filter((d) => d.s && d.s.st === st);
        const sum = col.reduce((t, d) => t + (dealProfit(d.s) || 0), 0);
        return (
          <section key={st} className="board-col" style={stageVars(st)}>
            <div className="board-h">
              <b>{stageMeta(st).label}</b>
              <span>
                {col.length} {col.length === 1 ? "deal" : "deals"}
                {col.length ? ` · ${fmtK(sum)} ${st === "sold" ? "realized" : "forecast"}` : ""}
              </span>
            </div>
            {col.length === 0 && <div className="board-empty">{st === "sold" ? "No sales yet" : st === "market" ? "No deals on the market" : "No deals"}</div>}
            {col.map((d) => (
              <DealCard key={d.f.id} d={d} today={today} onOpen={onOpen} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
function BudgetBar({ spent, budget, work, h = 6 }) {
  const pct = budget > 0 ? (spent / budget) * 100 : 0;
  const color = pct > 110 ? "#DC2626" : pct > 100 ? "#F59E0B" : T.txt;
  return (
    <div className="bb" style={{ height: h }}>
      <i style={{ width: `${Math.min(100, pct)}%`, background: color }} />
      {work != null && <b style={{ left: `${Math.max(0, Math.min(100, work))}%` }} title={`Work ${work}% done`} />}
    </div>
  );
}
function DealTable({ filter, deals, today, onOpen }) {
  const phone = usePhone();
  const prop = (d) => (
    <div className="dt-prop">
      <b>
        {d.street}
        {d.dup && <DupTag />}
      </b>
      <span>{d.city}</span>
    </div>
  );
  // one cell for spend against budget and the deal's health: a bar, the amounts, one variance pill
  const isBudgetAlert = (a) => /budget/i.test(a.text);
  const near = (n) => (n != null && n >= 0 && n <= 2 ? { color: T.amber, fontWeight: 600 } : undefined);
  // v162: the walkthrough: when, and what about it (who goes, or that it's over and nobody decided)
  const visit = (s) => {
    const v = visitOf(s, today);
    const wait = v.past && !offerOut(s.oa, s.os);
    return (
      <div className="dt-two">
        <span style={!v.set || wait ? { color: T.amber, fontWeight: 600 } : v.past ? undefined : near(v.days)}>{v.set ? `Walkthrough ${visitWhen(v)}` : "Walkthrough, no date yet"}</span>
        <em>{!v.set ? "" : v.past ? (wait ? "waiting for a decision" : "done") : [v.days <= 6 ? relDays(v.days) : "", s.vw || "nobody set to go"].filter(Boolean).join(", ")}</em>
      </div>
    );
  };
  const status = (d) => {
    const s = d.s;
    if (s.st === "walk") return visit(s);
    const other = (d.att || []).filter((a) => !isBudgetAlert(a));
    const showBar = (s.st === "rehab" || s.st === "market") && s.rb > 0;
    const spent = s.rsp || 0;
    const overPct = showBar && spent > s.rb ? Math.round((spent / s.rb - 1) * 100) : 0;
    const pill = overPct > 0 ? (
      <span className={"vpill " + (overPct > 10 ? "red" : "amber")}>+{overPct}% over</span>
    ) : d.h ? (
      <span className={"vpill " + (d.h.key === "ok" ? "pos" : d.h.key === "risk" ? "red" : "amber")} title={d.h.all && d.h.all.length ? d.h.all.map((a) => a.text).join("\n") : d.h.reason}>
        {d.h.label}
      </span>
    ) : null;
    if (!showBar && !pill) return <span className="dt-mute">—</span>;
    return (
      <div className="dt-budget">
        <div className="dt-budget-top">
          <span title={s.rb > 0 ? `Rehab budget from the ${s.rbf ? "forecast" : "plan"}${s.rbo ? `; the plan had ${fmt(s.rbo)}` : ""}` : undefined}>{showBar ? `${fmtK(spent)} / ${fmtK(s.rb)}` : s.st === "contract" && s.rb ? `${fmtK(s.rb)} rehab budget` : ""}</span>
          {pill}
        </div>
        {showBar && <BudgetBar spent={spent} budget={s.rb} work={s.st === "rehab" ? s.mp : null} />}
        {other.length > 0 && filter !== "active" && (
          <div className={"dt-alert " + (other[0].lvl === "red" ? "red" : "amber")}>
            <i />
            {other[0].text}
          </div>
        )}
      </div>
    );
  };
  const docs = (s) => {
    const ds = docsStatus(s);
    if (!ds) return <span className="dt-docs na">—</span>;
    if (ds.unknown) return <span className="dt-docs na">…</span>;
    if (!ds.missing.length)
      return (
        <span className="dt-docs ok" title="Purchase HUD-1, SOW and sale HUD-1 as the stage needs">
          <Icon name="check" size={13} stroke={2.4} /> {ds.have}/{ds.need} Docs
        </span>
      );
    return (
      <span className="dt-docs miss" title={`Missing: ${ds.missing.join(", ")}`}>
        {ds.missing.length === 1 ? `Missing ${ds.missing[0]}` : `Missing ${ds.missing.length} docs`}
      </span>
    );
  };
  // v159: only the deals being analyzed have a grade; on Overview the others' place stays empty, and with none of them on
  // the list (a later stage picked in the Pipeline) there's no column
  const grade = (s) => {
    const g = dealGrade(s);
    return g ? <b className="dt-grade" style={{ color: g === "REJECT" ? T.red : T.txt }}>{g === "REJECT" ? "Reject" : g}</b> : null;
  };
  const money = (v) => (v == null ? <span className="dt-mute">—</span> : <span style={v < 0 ? { color: T.red } : undefined}>{fmt(v)}</span>);
  const profit = (s, plain) => {
    const v = dealProfit(s);
    if (v == null) return <span className="dt-mute">{dealWaiting(s) ? "Reading…" : "Not completed"}</span>;
    if (plain) return money(v);
    const plan = dealPlan(s);
    const under = s.ap != null ? (s.nf ? "not final" : "actual") : !ACTIVE_STAGES.includes(s.st) ? "projected" : plan == null ? "forecast" : Math.abs(plan - v) < 1 ? "as planned" : `plan ${fmt(plan)}`;
    return (
      <div className="dt-two">
        {money(v)}
        <em>{under}</em>
      </div>
    );
  };
  // v151: our last offer; before there is one, the last day the wholesaler takes offers; and the next visit
  const offers = (s) => {
    const due = s.oa ? null : daysBetween(today, s.fdu),
      show = nextShowing(s, today);
    if (s.st === "walk")
      return (
        <React.Fragment>
          {visit(s)}
          {(s.oa || due != null) && <div className="dt-two dt-offers">{s.oa ? <em>{`Offer ${fmt(s.oa)}${s.os ? `, ${s.os.toLowerCase()}` : ""}`}</em> : <em style={near(due)}>{due >= 0 ? `Offers by ${fmtDateShort(s.fdu)}, ${relDays(due)}` : `Offers were due ${fmtDateShort(s.fdu)}`}</em>}</div>}
        </React.Fragment>
      );
    if (!s.oa && due == null && !show) return <span className="dt-mute">None yet</span>;
    return (
      <div className="dt-two dt-offers">
        {s.oa ? <span>{fmt(s.oa)}</span> : due != null ? <span style={near(due)}>{due >= 0 ? `Offers by ${fmtDateShort(s.fdu)}, ${relDays(due)}` : `Offers were due ${fmtDateShort(s.fdu)}`}</span> : null}
        {s.oa && s.os ? <em>{s.os}</em> : null}
        {show && <em style={near(daysBetween(today, show))}>Showing {fmtDateShort(show)}</em>}
      </div>
    );
  };
  const timeline = (s) => {
    if (s.st === "contract") {
      const dc = daysBetween(today, s.ecd);
      return s.ecd ? (
        <div className="dt-two">
          <span>Closing {fmtDateShort(s.ecd)}</span>
          <em style={dc != null && dc < 0 ? { color: T.red } : undefined}>{relDays(dc)}</em>
        </div>
      ) : (
        "No closing date"
      );
    }
    if (s.st === "rehab") {
      if (!s.rs) {
        const w = daysBetween(s.acd, today);
        return (
          <div className="dt-two">
            <span>Not started</span>
            <em style={w > 14 ? { color: w > 30 ? T.red : T.amber } : undefined}>{w != null ? `${Math.max(0, w)} days since closing` : ""}</em>
          </div>
        );
      }
      const day = daysBetween(s.rs, today);
      const plan = daysBetween(s.rs, s.rte);
      return (
        <div className="dt-two">
          <span>{day != null ? `Day ${Math.max(0, day)}${plan ? ` of ${plan}` : ""}` : "Not started"}</span>
          <em style={plan != null && day > plan ? { color: T.red } : undefined}>{s.rte ? `target ${fmtDateShort(s.rte)}` : ""}</em>
        </div>
      );
    }
    if (s.st === "market") {
      const dom = daysBetween(s.ld, today);
      return (
        <div className="dt-two">
          <span>{s.bcd ? "Sale pending" : dom != null && dom >= 0 ? `${dom} days listed` : "Listed"}</span>
          <em>{s.bcd ? (s.bec ? `closing ${fmtDateShort(s.bec)}` : "") : s.ld ? `since ${fmtDateShort(s.ld)}` : ""}</em>
        </div>
      );
    }
    return "—";
  };
  const nextStep = (s) => {
    if (s.st === "contract") {
      const di = daysBetween(today, s.ied);
      return di != null && di >= 0 ? `Inspection ends ${relDays(di)}` : s.ecd ? `Closing ${relDays(daysBetween(today, s.ecd))}` : "Set a closing date";
    }
    if (s.st === "rehab") return s.nm || (s.mp >= 100 ? "Ready to list" : "—");
    if (s.st === "market") return s.bcd ? "Buyer under contract" : s.lp ? `Listed at ${fmt(s.lp)}` : "—";
    return "—";
  };
  // alerts other than the budget lead the Next up cell; the budget one is the pill
  const nextUp = (d) => {
    const other = (d.att || []).filter((a) => !isBudgetAlert(a));
    if (!other.length) return <span className="dt-next">{nextStep(d.s)}</span>;
    return (
      <div>
        <div className={"dt-alert " + (other[0].lvl === "red" ? "red" : "amber")}>
          <i />
          {other[0].text}
        </div>
        {other.length > 1 && <div className="dt-alert-more">+{other.length - 1} more</div>}
      </div>
    );
  };
  const updated = (d) => {
    const u = d.f.lastModifyingUser;
    return (
      <div className="dt-two">
        <span>{d.f.modifiedTime ? fmtDateShort(isoOf(new Date(d.f.modifiedTime))) : "—"}</span>
        <em>{u && (u.displayName || u.emailAddress) ? u.displayName || nameOnly(u.emailAddress) : ""}</em>
      </div>
    );
  };
  const cols = {
    overview: [
      ["Property", (d) => prop(d)],
      ["Stage", (d) => <StagePill st={d.s.st} />],
      ["Budget & status", (d) => status(d)],
      ["Docs", (d) => docs(d.s)],
      ...(deals.some((d) => dealGrade(d.s)) ? [["Grade", (d) => grade(d.s)]] : []),
      // v151: an active deal's profit is its forecast's, with the plan it was bought on under it
      ["Profit", (d) => profit(d.s), "num"],
      ["Updated", (d) => updated(d)],
    ],
    leads: [
      ["Property", (d) => prop(d)],
      ["Grade", (d) => grade(d.s)],
      ["Buy / ARV", (d) => `${fmtK(d.s.pp)} / ${fmtK(d.s.arv)}`],
      ["Rehab", (d) => fmtK(d.s.rp), "num"],
      ["Projected profit", (d) => profit(d.s, true), "num"],
      ["Offers and visits", (d) => offers(d.s)],
      ["Updated", (d) => updated(d)],
      // v138: straight to the deal's Flip analysis
      [
        "",
        (d) => (
          <button
            className="dt-go"
            title="Open this deal's Flip analysis"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(d.f, { mode: "underwrite" });
            }}
          >
            Analyze <Icon name="chevron" size={13} />
          </button>
        ),
        "go",
      ],
    ],
    active: [
      ["Property", (d) => prop(d)],
      ["Stage", (d) => <StagePill st={d.s.st} />],
      ["Timeline", (d) => timeline(d.s)],
      ["Budget & status", (d) => status(d)],
      ["Docs", (d) => docs(d.s)],
      ["Forecast profit", (d) => profit(d.s), "num"],
      ["Next up", (d) => nextUp(d)],
    ],
    portfolio: [
      ["Property", (d) => prop(d)],
      ["Sold", (d) => (d.s.sd ? fmtDate(d.s.sd) : "—")],
      ["Hold", (d) => (d.s.acd && d.s.sd ? `${monthsBetween(d.s.acd, d.s.sd).toFixed(1)} mo` : "—")],
      ["Sale price", (d) => money(d.s.sp), "num"],
      ["Actual profit", (d) => (d.s.nf && d.s.ap != null ? <div className="dt-two">{money(d.s.ap)}<em>not final</em></div> : money(d.s.ap)), "num"],
      [
        "Against plan",
        (d) => {
          const plan = d.s.bnp != null ? d.s.bnp : d.s.np;
          const v = d.s.ap != null && plan != null ? d.s.ap - plan : null;
          return v == null ? <span className="dt-mute">—</span> : <span style={{ color: v >= 0 ? T.green : T.red }}>{(v >= 0 ? "+" : "") + fmt(v)}</span>;
        },
        "num",
      ],
      ["Docs", (d) => docs(d.s)],
    ],
    dead: [
      ["Property", (d) => prop(d)],
      ["Reason", (d) => (d.s.lpr ? <div className="dt-two"><span>{d.s.dr}</span><em>{[fmt(d.s.lpr), lostGap(d.s.lpr, d.s.lbo)].filter(Boolean).join(", ")}</em></div> : d.s.dr || "—")],
      ["Since", (d) => (d.s.dd ? fmtDate(d.s.dd) : "—")],
      ["Was in", (d) => (d.s.vd && d.s.dd && d.s.vd <= d.s.dd ? <div className="dt-two"><span>{stageMeta(d.s.dfs || "analyzing").label}</span><em>house seen {fmtDateShort(d.s.vd)}</em></div> : stageMeta(d.s.dfs || "analyzing").label)],
      ["Projected profit", (d) => profit(d.s, true), "num"],
    ],
  }[filter];
  // v155: on a phone each deal is a card, with the same facts as the table's row (it was a table wider than the screen, with
  // the profit and what's next out of sight)
  if (phone) {
    const buy = (s) => (
      <span className="dl-line">
        Buy <b>{fmtK(s.pp)}</b> · ARV <b>{fmtK(s.arv)}</b> · rehab <b>{fmtK(s.rp)}</b>
      </span>
    );
    const gradeChip = (s) => {
      const g = dealGrade(s);
      return g && g !== "—" ? <span className={"dc-grade " + gradeTone(g)}>{g === "REJECT" ? "Reject" : g}</span> : null;
    };
    const plan = (s) => (s.bnp != null ? s.bnp : s.np);
    const soldLine = (d) => (
      <span className="dl-line">
        Sold {d.s.sd ? fmtDate(d.s.sd) : "—"} for <b>{fmt(d.s.sp)}</b>
        {d.s.acd && d.s.sd ? `, held ${monthsBetween(d.s.acd, d.s.sd).toFixed(1)} months` : ""}
        {d.s.ap != null && plan(d.s) != null ? <span style={{ color: d.s.ap - plan(d.s) >= 0 ? T.green : T.red }}>{`. ${d.s.ap - plan(d.s) >= 0 ? "+" : ""}${fmt(d.s.ap - plan(d.s))} against the plan`}</span> : null}
      </span>
    );
    const body = {
      overview: (d) => {
        // the visit has a line of its own, so its alert isn't said again
        const att = d.s.st === "walk" ? (d.att || []).filter((a) => !/walkthrough/i.test(a.text)) : d.att || [];
        return (
        <React.Fragment>
          {isEarly(d.s.st) ? buy(d.s) : d.s.st === "sold" ? soldLine(d) : <span className="dl-line">{timeline(d.s)}</span>}
          {d.s.st === "walk" && <span className="dl-line">{visit(d.s)}</span>}
          {att.length > 0 && nextUp({ ...d, att })}
        </React.Fragment>
        );
      },
      leads: (d) => (
        <React.Fragment>
          {buy(d.s)}
          {(d.s.st === "walk" || d.s.oa || d.s.fdu || nextShowing(d.s, today)) && <span className="dl-line">{offers(d.s)}</span>}
        </React.Fragment>
      ),
      active: (d) => (
        <React.Fragment>
          <span className="dl-line">{timeline(d.s)}</span>
          {status(d)}
          {nextUp(d)}
        </React.Fragment>
      ),
      portfolio: soldLine,
      dead: (d) => (
        <span className="dl-line">
          {d.s.dr || "No reason given"}
          {d.s.lpr ? ` (${[fmt(d.s.lpr), lostGap(d.s.lpr, d.s.lbo)].filter(Boolean).join(", ")})` : ""}
          {d.s.dd ? `, ${fmtDate(d.s.dd)}` : ""}. Was in {stageMeta(d.s.dfs || "analyzing").label.toLowerCase()}.
        </span>
      ),
    }[filter];
    return (
      <div className="dl">
        {deals.map((d) => (
          <div key={d.f.id} className="dl-row" role="button" tabIndex={0} onClick={() => onOpen(d.f)} onKeyDown={(e) => e.key === "Enter" && onOpen(d.f)}>
            <div className="dl-top">
              <div className="dl-id">
                <b>{d.street}</b>
                <span>{d.city}</span>
                {d.dup && <DupTag />}
              </div>
              {d.s && <div className="dl-amt">{filter === "portfolio" ? <div className="dt-two">{money(d.s.ap)}<em>{d.s.nf ? "not final" : "actual profit"}</em></div> : profit(d.s)}</div>}
            </div>
            {d.s ? (
              <React.Fragment>
                {filter !== "dead" && (
                  <div className="dl-pills">
                    {(filter === "overview" || filter === "active" || d.s.st === "walk") && <StagePill st={d.s.st} />}
                    {d.h && d.h.key !== "ok" && <HealthPill h={d.h} />}
                    {gradeChip(d.s)}
                  </div>
                )}
                {body(d)}
              </React.Fragment>
            ) : (
              <span className="dl-line">Reading…</span>
            )}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="dt-wrap">
      <table className="dt">
        <thead>
          <tr>
            {cols.map(([h, , cls]) => (
              <th key={h} className={cls || ""}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {deals.map((d) =>
            d.s ? (
              <tr key={d.f.id} className="dt-row" tabIndex={0} onClick={() => onOpen(d.f)} onKeyDown={(e) => e.key === "Enter" && onOpen(d.f)}>
                {cols.map(([h, r, cls]) => (
                  <td key={h} className={cls || ""}>
                    {r(d)}
                  </td>
                ))}
              </tr>
            ) : (
              <tr key={d.f.id} className="dt-row" onClick={() => onOpen(d.f)}>
                <td>{prop(d)}</td>
                <td colSpan={cols.length - 1} className="dt-mute">
                  Reading…
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

// ---------- project overview (the hub of each deal) ----------
const ICON_TONE = { calc: "violet", cal: "blue", chart: "teal", bank: "orange", plug: "amber", users: "teal", list: "blue", alert: "orange", shield: "green", pulse: "gray", receipt: "teal", file: "blue", gantt: "blue", home: "blue" };
function OvCard({ icon, title, onOpen, openLabel, children, className, tone, right }) {
  return (
    <section className={"dcard " + (className || "")}>
      <div className="dcard-h">
        <span className={"dp-ico t-" + (tone || ICON_TONE[icon] || "blue")}>
          <Icon name={icon} size={18} stroke={2} />
        </span>
        {title}
        {right && <span className="dcard-right">{right}</span>}
        {onOpen && (
          <button className="dcard-link" onClick={onOpen}>
            {openLabel || "Open"} <Icon name="chevron" size={14} />
          </button>
        )}
      </div>
      <div className="dcard-b">{children}</div>
    </section>
  );
}
function OvStat({ k, v, h, tone, big }) {
  return (
    <div className={"ov-stat" + (big ? " big" : "")}>
      <span>{k}</span>
      <b style={tone ? { color: tone } : undefined}>{v}</b>
      {h && <em>{h}</em>}
    </div>
  );
}
// v95: the Overview is light — the stage bar (a click opens that stage's details), four numbers that matter at
// this stage, then the next tasks, the deal's status, key dates and the project team. Everything else has its own
// screen in the project menu.
const CHECKLIST_OF = { contract: "contract", rehab: "rehab", market: "market", sold: "market" };
// What matters now, by stage: [label, value, tone, hint, where a click goes]
// projected: the deal's forecast (Forecast tab) — { profit, name, monthCost } — when it has one to give
function stageKpis({ stage, mgmt, m, deal, mao, uwBaseline, actuals, actualSale, dealInputs, projected, address }) {
  const today = todayISO();
  const dead = stage === "dead";
  const curKey = dead ? (mgmt.dead && mgmt.dead.fromStage) || "analyzing" : stage;
  const spent = sumActuals(actuals);
  const rehabSpent = sumActuals(actuals, "Rehab / Construction");
  // the rehab budget: the forecast scenario's total rehab once scenarios are saved, else the analysis plan's
  const fcSaved = forecastScenario(mgmt, stage);
  const planRehab = num(uwBaseline ? uwBaseline.m.repair : m.repair);
  const budget = fcSaved ? num(fcSaved.rehab) : planRehab;
  const mp = milestonePct(mgmt.rehab.milestones);
  const c = mgmt.contract;
  const planNp = uwBaseline ? uwBaseline.m.netProfit : m.netProfit;
  const fcTile = (to) =>
    projected
      ? ["Forecast profit", fmt(projected.profit), projected.profit > 0 ? T.green : T.red, `${projected.name ? `${fcScen(projected.name)}, ` : ""}plan ${fmt(planNp)}`, to]
      : ["Forecast profit", "—", T.txt, "add the ARV", to];
  const lost = dead ? lostNow(mgmt, true) : null;
  if (dead)
    return [
      ["Status", "Dead", T.red, mgmt.dead ? mgmt.dead.reason : "", "stage:dead"],
      // v169: the date is under the stage bar too, so the price that beat us takes its place
      lost && lost.price ? ["Went for", fmt(lost.price), T.txt, lostGap(lost.price, lost.best), "stage:dead"] : ["Since", fmtDate(mgmt.dead && mgmt.dead.date), T.txtDim, "", "activity"],
      ["Was in", stageMeta(curKey).label, stageMeta(curKey).color, "", "stage:" + curKey],
      ["Projected profit", deal.incomplete ? "—" : fmt(m.netProfit), T.txtDim, "", "underwrite"],
    ];
  if (isEarly(stage)) {
    const lo = mgmt.offers[mgmt.offers.length - 1];
    const v = visitState(mgmt.visit, houseZone(address));
    const offer = ["Last offer", lo ? fmt(num(lo.amount)) : "—", T.blue, lo ? `${lo.status}, ${fmtDateShort(lo.date)}` : "none sent", "stage:" + stage];
    // v162: the walkthrough leads, until it's over (or called off) and an offer is out
    const visit = !v.set
      ? ["Walkthrough", "—", T.amber, "no date yet", "stage:walk"]
      : ["Walkthrough", fmtDateShort(v.date), v.past || v.days <= 2 ? T.amber : T.txt, v.past ? "waiting for a decision" : `${v.days <= 6 ? `${relDays(v.days)}, ` : ""}${v.time ? fmtClock(v.time) : "no hour yet"}`, "stage:walk"];
    const seen = (v.past || !v.set) && lo;
    return [
      ...(stage === "walk" ? [seen ? offer : visit] : []),
      ["Deal grade", deal.grade === "REJECT" ? "Reject" : deal.grade, deal.grade === "REJECT" ? T.red : T.txt, !deal.incomplete ? `risk level ${deal.riskLevel} of 5` : "", "underwrite"],
      ["Projected profit", deal.incomplete ? "—" : fmt(m.netProfit), m.netProfit > 0 ? T.green : T.red, "", "underwrite"],
      ["Max allowable offer", deal.incomplete || mao.target == null ? "—" : fmt(mao.target), T.teal, deal.incomplete ? "add rehab and hold time" : mao.walk != null ? `walk away above ${fmt(mao.walk)}` : "", "underwrite"],
      ...(stage === "walk" ? [] : [offer]),
    ];
  }
  if (stage === "contract") {
    const dc = daysBetween(today, c.expectedClosing);
    const di = daysBetween(today, c.inspectionEnd);
    return [
      ["Closing", dc == null ? "—" : dc < 0 ? `${-dc}d overdue` : `${dc} days`, dc != null && dc < 0 ? T.red : dc != null && dc <= 7 ? T.amber : T.blue, fmtDate(c.expectedClosing), "stage:contract"],
      ["Inspection period", di == null ? "—" : di < 0 ? "ended" : `${di} days left`, di != null && di >= 0 && di <= 3 ? T.amber : T.txtDim, fmtDate(c.inspectionEnd), "stage:contract"],
      ["Contract price", fmt(num(c.price)), T.txt, num(c.emd) > 0 ? `EMD ${fmt(num(c.emd))}` : "", "stage:contract"],
      fcTile("forecast"),
    ];
  }
  if (stage === "rehab") {
    const rc = rehabClock(mgmt, today);
    const el = rc.day;
    const plan = rc.plan;
    const sp = budget > 0 ? Math.round((rehabSpent / budget) * 100) : null;
    return [
      rc.waiting
        ? ["Rehab", "Not started", rc.gap > 30 ? T.red : rc.gap > 14 ? T.amber : T.txt, rc.gap != null ? `${rc.gap} days since closing` : "", "stage:rehab"]
        : ["Rehab day", el == null ? "—" : String(el), plan != null && el > plan ? T.red : T.txt, (plan != null ? `of ${plan} planned` : "") + (rc.gap != null ? `${plan != null ? ", " : ""}started ${rc.gap}d after closing` : ""), "stage:rehab"],
      ["Budget used", sp == null ? "—" : `${sp}%`, sp > 110 ? T.red : sp > 100 ? T.amber : T.txt, `${fmt(rehabSpent)} of ${fmt(budget)}${fcSaved ? ` (forecast${Math.abs(budget - planRehab) >= 1 ? `, plan ${fmt(planRehab)}` : ""})` : " (plan)"}`, "expenses"],
      (() => {
        const ms = mgmt.rehab.milestones || [];
        const doing = ms.filter((x) => x.status === "doing").map((x) => x.label);
        const hint = doing.length ? `${doing.slice(0, 2).join(", ")}${doing.length > 2 ? ` +${doing.length - 2}` : ""} in progress` : ms.length ? `${ms.filter((x) => x.status === "done").length} of ${ms.length} stages done` : "";
        return ["Work complete", mp == null ? "—" : `${mp}%`, T.green, hint, "schedule"];
      })(),
      fcTile("forecast"),
    ];
  }
  if (stage === "market") {
    const pend = buyerNow(mgmt);
    const dom = daysBetween(mgmt.listing.date, pend ? mgmt.buyer.date : today);
    const lp = num(mgmt.listing.price);
    return [
      ["Days on market", dom == null || dom < 0 ? "—" : String(dom), dom > 60 ? T.red : dom > 30 ? T.amber : T.violet, pend ? "sale pending" : "", "stage:market"],
      ["List price", fmt(lp), T.txt, mgmt.listing.prices.length > 1 ? `original ${fmt(num(mgmt.listing.prices[0].price))}` : "", "stage:market"],
      // v151: the forecast, as at every other stage (it was the Flip analysis at the list price, a third number)
      fcTile("forecast"),
      ["Another month costs", projected ? fmt(projected.monthCost) : "—", T.txt, "interest and holding", "expenses"],
    ];
  }
  const ap = actualSale - spent;
  const plan = uwBaseline ? uwBaseline.m.netProfit : m.netProfit;
  const hold = monthsBetween(mgmt.closing.date, mgmt.sale.date);
  // v151: not final while something is still missing from it (the Profit statement says what)
  const miss = saleMissing({ mgmt, actuals, m, inputs: dealInputs });
  return [
    ["Actual profit", fmt(ap), ap < 0 ? T.red : miss.length ? T.amber : T.green, miss.length ? `not final, ${miss.length} ${miss.length === 1 ? "thing" : "things"} missing` : "final", miss.length ? "profit" : "expenses"],
    [uwBaseline ? "vs original plan" : "vs plan", (ap - plan >= 0 ? "+" : "") + fmt(ap - plan), ap - plan >= 0 ? T.green : T.red, `plan ${fmt(plan)}`, "stage:sold"],
    ["Hold time", hold == null ? "—" : `${hold.toFixed(1)} mo`, T.violet, uwBaseline ? `planned ${uwBaseline.inputs.holdMonths} mo` : "", "stage:sold"],
    ["Sale price", fmt(actualSale), T.blue, fmtDate(mgmt.sale.date), "stage:sold"],
  ];
}
// the open tasks of the deal, the most urgent first: a checkbox for a checklist or schedule task, a link for the
// ones done on another screen (project manager payments, lien waivers)
// v138: a deal being analyzed starts with its numbers: what the Flip analysis still needs, one click away
function uwMissing(di) {
  const d = di || {};
  return [num(d.arv) > 0 ? "" : "ARV", num(d.purchase) > 0 ? "" : "purchase price", num(d.repair) > 0 ? "" : "rehab", num(d.holdMonths) > 0 ? "" : "hold time"].filter(Boolean);
}
const uwList = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0] || "");
// v169: the offers' line. An offer that was turned down isn't followed up on: it's a new one, or the end
function OfferNext({ mgmt, acc, stage, onOpenStage, onStage }) {
  const lo = mgmt.offers[mgmt.offers.length - 1];
  const out = !!lo && offerOut(lo.amount, lo.status);
  const lost = lostNow(mgmt);
  const was = lo && !out ? String(lo.status).toLowerCase() : "";
  const text = acc ? "Offer accepted: mark the deal under contract" : lost ? "Check if the sale to the other buyer went through" : was ? "Make a new offer, or mark the deal dead" : lo ? "Follow up on the last offer" : "Make an offer";
  const small = acc ? "" : lost ? `The seller took a higher offer${lost.price ? `: ${[fmt(lost.price), lostGap(lost.price, lost.best)].filter(Boolean).join(", ")}` : ""}` : was ? `Our last one, ${fmt(num(lo.amount))}, was ${was}` : "";
  return (
    <div className="nx-row" data-nx="offer">
      <span className="nx-l">
        {text}
        {small && <small>{small}</small>}
      </span>
      {!acc && onStage && out && openOffers(mgmt.offers).length > 0 && (
        <button className="link-btn" onClick={() => onStage("rejected")}>
          It was rejected
        </button>
      )}
      {!acc && onStage && was && (
        <button className="link-btn" onClick={() => onStage("dead")}>
          Mark dead
        </button>
      )}
      <button className="link-btn" onClick={() => onOpenStage(stage)}>
        Offers
      </button>
    </div>
  );
}
function NextUp({ stage, mgmt, tasks, onToggle, onGo, onOpenStage, onOpenContact, dealInputs, deal, address, onStage }) {
  const today = todayISO();
  const need = uwMissing(dealInputs);
  const acc = !!acceptedOffer(mgmt.offers);
  const seen = stage === "walk" && visitState(mgmt.visit, houseZone(address)).past;
  const open = (tasks || []).filter((t) => !t.from || t.from <= today).slice().sort(sortTasks);
  return (
    <section className="dcard nx">
      <div className="dcard-h">
        <span className="dp-ico t-blue">
          <Icon name="check" size={18} stroke={2} />
        </span>
        Next up
        {!isEarly(stage) && stage !== "dead" && <span className="dcard-r">{open.length === 1 ? "1 open task" : `${open.length} open tasks`}</span>}
        {PT_STAGES.includes(stage) && (
          <button className="dcard-link" onClick={() => onGo("tasks")}>
            All tasks <Icon name="chevron" size={14} />
          </button>
        )}
      </div>
      {isEarly(stage) ? (
        <div className="nx-sec">
          {stage === "walk" && !acc && <WalkNext mgmt={mgmt} address={address} rehab={(dealInputs || {}).repair} onGo={onGo} onOpenStage={onOpenStage} />}
          {(!seen || need.length > 0) && <div className="nx-row nx-uw">
            <span className="nx-l">
              {need.length ? `Fill in the ${uwList(need)}` : "Check the numbers"}
              <small>{need.length ? "The grade, the profit and the max offer come from them" : `In the Flip analysis${deal && deal.grade && deal.grade !== "—" ? `: grade ${deal.grade === "REJECT" ? "Reject" : deal.grade}` : ""}`}</small>
            </span>
            <button className={"nx-uw-btn" + (need.length ? " go" : "")} onClick={() => onGo("underwrite")}>
              Flip analysis <Icon name="chevron" size={14} />
            </button>
          </div>}
          {/* v162: the visit comes before the offer, for a deal that goes that way */}
          {stage === "analyzing" && !acc && onStage && (
            <div className="nx-row" data-nx="walk">
              <span className="nx-l">
                Schedule a walkthrough
                {visitSaid(mgmt) && <small>The deal email says: “{visitSaid(mgmt)}”</small>}
              </span>
              <button className="link-btn" onClick={() => onStage("walk")}>
                Schedule
              </button>
            </div>
          )}
          <OfferNext mgmt={mgmt} acc={acc} stage={stage} onOpenStage={onOpenStage} onStage={onStage} />
        </div>
      ) : stage === "dead" ? (
        <div className="nx-empty">This deal is dead. Its tasks stay as they were.</div>
      ) : (
        <div className="nx-sec">
          {open.length === 0 && <div className="nx-empty">Nothing open. Every task at this stage is done.</div>}
          {open.slice(0, 5).map((t) => {
            const ds = taskDueState(t, today);
            const link = t.pm || t.ck === "liens" || t.ck === "insur";
            return (
              <div key={t.ck + ":" + t.id} className="nx-row">
                {link ? (
                  <button className="nx-go" onClick={() => (t.ck === "insur" ? onOpenContact && onOpenContact(t.ct) : onGo(t.pm ? "expenses" : "liens"))} aria-label={`Open: ${t.label}`}>
                    <Icon name="chevron" size={13} />
                  </button>
                ) : (
                  <input type="checkbox" checked={false} onChange={() => onToggle(t, true)} aria-label={`Done: ${t.label}`} />
                )}
                <span className="nx-l" title={t.note || t.label}>
                  {t.label}
                  <small>{t.pm ? "Project manager" : TASK_CK_LABEL[t.ck] || ""}</small>
                </span>
                {t.due && <span className={"nx-due tk-due " + ds}>{taskDueLabel(t, today)}</span>}
              </div>
            );
          })}
          {open.length > 5 && (
            <button className="link-btn nx-more" onClick={() => onGo("tasks")}>
              {open.length - 5} more on Tasks
            </button>
          )}
        </div>
      )}
    </section>
  );
}
function ProjectOverview({ address, stage, context, mgmt, setMgmt, m, deal, mao, uwBaseline, actuals, actualSale, analysisDate, health, onGo, onOpenStage, addLog, dealInputs, projected, photosCard, photosUrl, tasks, onToggleTask, directory, onDirAdd, onOpenDirectory, onOpenContact, onStage }) {
  const today = todayISO();
  const V = mgmt.visit || {};
  const dates = {
    analyzing: analysisDate,
    walk: V.date,
    contract: mgmt.contract.date,
    rehab: mgmt.closing.date,
    market: mgmt.listing.date,
    sold: mgmt.sale.date,
  };
  const dead = stage === "dead";
  const curKey = dead ? (mgmt.dead && mgmt.dead.fromStage) || "analyzing" : stage;
  const curIdx = Math.max(0, stageIdx(curKey));
  const kpis = stageKpis({ stage, mgmt, m, deal, mao, uwBaseline, actuals, actualSale, dealInputs: dealInputs || {}, projected, address });
  const go = (to) => (String(to).startsWith("stage:") ? onOpenStage(to.slice(6)) : onGo(to));
  const rc = rehabClock(mgmt, today);
  const sa = rehabStartActs(mgmt, setMgmt, addLog || (() => {}));
  // ---- key dates ----
  const c = mgmt.contract;
  const tx = [
    ...(V.date && !isEarly(stage) ? [["Walkthrough", V.date]] : []),
    ["Contract signed", c.date],
    ["Inspection period ends", c.inspectionEnd],
    [mgmt.closing.date ? "Purchase closed" : "Expected closing", mgmt.closing.date || c.expectedClosing],
    ["Listed", mgmt.listing.date],
    ["Buyer under contract", mgmt.buyer.date],
    [mgmt.sale.date ? "Sold" : "Expected sale closing", mgmt.sale.date || mgmt.buyer.expectedClosing],
  ];
  // v151: the loan's date, as entered on the Financing card, until it's paid back at the sale
  const loan = (mgmt.financing && mgmt.financing.lender) || null;
  if (loan && loan.maturity && ACTIVE_STAGES.includes(stage)) tx.push([loan.maturity < today ? "Loan was due" : "Loan due", loan.maturity]);
  const cx = [
    ["Rehab start", mgmt.rehab.startDate],
    [mgmt.rehab.endDate ? "Rehab completed" : "Target completion", mgmt.rehab.endDate || mgmt.rehab.targetEnd],
  ];
  const dateRow = ([l, d, time]) => {
    const dd = d ? daysBetween(today, d) : null;
    return (
      <div key={l + (d || "")} className="ov-date">
        <span>{l}</span>
        <em>
          {d ? fmtDate(d) : "—"}
          {d && time ? `, ${fmtClock(time)}` : ""}
          {d && dd > 0 && dd <= 30 ? <small>{relDays(dd)}</small> : null}
        </em>
      </div>
    );
  };
  const upd = (path, val) => setMgmt((mm) => setIn(mm, path, val));
  const alerts = health && health.all ? health.all : [];
  // v155: the dates and the next payments sit under Next up (half the screen was empty there). A deal still being analyzed
  // has only the days its email gave: the rest of the list was eight empty lines.
  const early = isEarly(dead ? curKey : stage);
  const f = mgmt.found || {};
  // v162: once there's a walkthrough, it's the visit that counts, not the days the email offered
  const visits = curKey === "walk" ? [["Walkthrough", V.date, V.time]] : foundDates(f.showing, f.sent || f.at).map((d) => ["Showing", d]);
  const offers = early ? [["Offers due", f.due], ...visits].filter((x) => x[1]).sort((a, b) => String(a[1]).localeCompare(String(b[1]))) : [];
  const shownTx = early ? tx.filter((x) => x[1]) : tx,
    shownCx = early ? cx.filter((x) => x[1]) : cx;
  const datesCard = (offers.length > 0 || shownTx.length > 0 || shownCx.length > 0) && (
    <OvCard icon="cal" title="Key dates" onOpen={() => onOpenStage(curKey === "dead" ? "analyzing" : curKey)} openLabel="Edit">
      {offers.map(dateRow)}
      {shownTx.length > 0 && <div className="ov-k">Transaction</div>}
      {shownTx.map(dateRow)}
      {shownCx.length > 0 && (
        <div className="ov-k" style={{ marginTop: 12 }}>
          Construction
        </div>
      )}
      {shownCx.map(dateRow)}
    </OvCard>
  );
  const pays = dead ? [] : paymentsAhead({ stage, mgmt, actuals, m, uw: dealInputs, saleDate: projected && projected.saleDate, today });
  const found = mgmt.found && (isEarly(stage) || dead);
  const phone = usePhone();
  const statusCard = health && (
    <OvCard icon="alert" title="Status and risks" tone={health.key === "risk" ? "red" : health.key === "watch" ? "amber" : "green"} right={<HealthPill h={health} />}>
      {alerts.length === 0 ? (
        <div className="ov-ok">Nothing needs attention.</div>
      ) : (
        alerts.map((a, i) => (
          <div key={i} className={"ov-alert " + a.lvl}>
            <i />
            <span>{a.text}</span>
          </div>
        ))
      )}
    </OvCard>
  );
  // on a phone the stage bar opens at the stage the deal is in (it was out of sight, to the right)
  const bar = useRef(null);
  useEffect(() => scrollInStrip(bar.current, ".ovs-st.cur"), [curKey]);
  const printing = usePrinting();
  return (
    <div className="ov ov2">
      {printing && <PrintDoc doc={printOverviewDoc({ address, stage, context, health, alerts, kpis, dates: [...offers, ...tx, ...cx], pays, tasks: dead || isEarly(stage) ? [] : tasks, contacts: mgmt.contacts, today })} />}
      <section className="dcard ovs" aria-label="Deal stages">
        <ol className="ovs-bar" ref={bar}>
          {STAGES.map((s, i) => {
            const on = i <= curIdx;
            const cur = i === curIdx && !dead;
            const skip = s.key === "walk" && i < curIdx && !V.date; // v162: it went on with no walkthrough
            return (
              <li key={s.key} style={stageVars(s.key)}>
                <button
                  className={"ovs-st" + (skip ? " skip" : on ? " on" : "") + (cur ? " cur" : "")}
                  disabled={!on}
                  onClick={() => onOpenStage(s.key)}
                  aria-current={cur ? "step" : undefined}
                  title={skip ? "No walkthrough was written down for this deal. Click to add one" : on ? `${s.label}: see or edit its prices, dates and offers` : `Not reached yet: use the stage button in the header when the deal gets there`}
                >
                  <span className="ovs-n">{i + 1}</span>
                  <span className="ovs-t">
                    <b>{s.label}</b>
                    <em>{on && dates[s.key] ? fmtDate(dates[s.key]) : skip ? "None" : on ? "No date yet" : "Not yet"}</em>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="ovs-foot">
          {dead ? (
            <span className="ovs-dead">
              Dead since {fmtDate(mgmt.dead && mgmt.dead.date)}
              {mgmt.dead && mgmt.dead.reason ? `: ${mgmt.dead.reason}` : ""}
              {(() => {
                const L = lostNow(mgmt, true);
                return L && L.price ? `, ${[fmt(L.price), lostGap(L.price, L.best)].filter(Boolean).join(", ")}` : "";
              })()}
              .{" "}
              <button className="link-btn" onClick={() => onOpenStage("dead")}>
                Details
              </button>
            </span>
          ) : (
            <span>Click a stage to see or edit its prices, dates and offers.</span>
          )}
        </div>
      </section>
      {stage === "rehab" && <RehabStartFix mgmt={mgmt} onUnstart={sa.unstart} onKeep={sa.keep} />}
      {stage === "rehab" && !mgmt.rehab.endDate && <TwoLists mgmt={mgmt} setMgmt={setMgmt} actuals={actuals} addLog={addLog || (() => {})} />}
      {stage === "rehab" && rc.waiting && (
        <div className="ov-wait">
          <Icon name="clock" size={16} />
          <span>
            <b>The rehab hasn't started.</b> {rc.gap != null ? `${rc.gap} day${rc.gap === 1 ? "" : "s"} since closing.` : ""}
          </span>
          <button className="link-btn" onClick={() => onOpenStage("rehab")}>
            Mark it started
          </button>
        </div>
      )}
      <div className="pf-strip strip-4 ov-now">
        {kpis.map(([l, v, tone, hint, to]) => {
          const [icon, look] = tileLook(l);
          const bad = tone === T.red || tone === T.amber;
          return (
            <button key={l} className={"pf-tile t-" + look} onClick={() => go(to)} title={`Open ${to.startsWith("stage:") ? stageMeta(to.slice(6)).label : (PROJECT_NAV.find((x) => x[0] === to) || [, to])[1]}`}>
              <span className="pf-ico">
                <Icon name={icon} size={22} stroke={2} />
              </span>
              <div className="pf-tile-b">
                <span>{l}</span>
                <b style={bad ? { color: tone } : undefined}>{v}</b>
                {hint ? <em className={"pill p-" + (tone === T.red ? "red" : tone === T.amber ? "amber" : "gray")}>{hint}</em> : null}
              </div>
            </button>
          );
        })}
      </div>
      <div className="ov-ops">
        <div className="ov-main">
          <NextUp stage={stage} mgmt={mgmt} tasks={tasks} onToggle={onToggleTask} onGo={onGo} onOpenStage={onOpenStage} onOpenContact={onOpenContact} dealInputs={dealInputs} deal={deal} address={address} onStage={onStage} />
          {phone && statusCard}
          {found && <FoundCard found={mgmt.found} now={{ arv: num((dealInputs || {}).arv), price: num((dealInputs || {}).purchase), repair: num(m && m.repair), hold: num((dealInputs || {}).holdMonths) }} onGo={onGo} photosUrl={photosUrl} />}
          {!found && (datesCard || pays.length > 0) && (
            <div className={"ov-two" + (datesCard && pays.length ? "" : " one")}>
              <PaymentsAhead rows={pays} today={today} onGo={onGo} onOpenStage={onOpenStage} />
              {datesCard}
            </div>
          )}
        </div>
        <div className="ov-side">
          {photosCard}
          {!phone && statusCard}
          {found && datesCard}
          <ContactsPanel contacts={mgmt.contacts || []} upd={upd} directory={directory} onDirAdd={onDirAdd} onOpenDirectory={onOpenDirectory} onOpenContact={onOpenContact} />
        </div>
      </div>
    </div>
  );
}

// ---------- accounting: budget vs actual ----------
const RB_UNASSIGNED = "";
// The rehab budget's lines: SOW/milestone budgets when there are any, otherwise the itemized
// repair estimate, otherwise one line for the whole rehab.
function rehabBudgetLines({ milestones, repairs, useRepairBuilder, repairTotal }) {
  const ms = milestones || [];
  if (ms.some((x) => num(x.budget) > 0))
    return { kind: "milestones", lines: ms.map((x) => ({ key: "ms:" + x.id, label: x.label, budget: num(x.budget), status: x.status, pk: x.pk || "", items: x.items || [], scaled: !!x.scaled })) };
  if (useRepairBuilder) {
    const items = (repairs || []).filter((r) => r.qty > 0).map((r) => ({ key: `ri:${r.group}/${r.label}`, label: r.label, group: r.group, budget: r.amount != null ? r.amount : r.lump ? r.price : r.qty * r.price }));
    if (items.length) return { kind: "items", lines: items };
  }
  return { kind: "total", lines: [{ key: "rehab", label: "Rehab (one total)", budget: repairTotal }] };
}
