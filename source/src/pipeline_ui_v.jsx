// ---------- v124: Progress check ----------
// Arie: Ilanit (the project manager) sends the weekly update as a video. In Project management › Progress check he
// picks one of the videos in the project's photos folder; Gemini (through Kappa's n8n, "Kappa · Deal Breaker video
// check", with the user's own Google sign-in to read the video from Drive) watches all of it, writes down what's
// said, and says for every rehab stage what the video shows. The app then puts that next to where the Schedule says
// the work should be on the day the video was taken: on schedule, ahead, behind, or due but not in the video, and
// where the video disagrees with what's marked done (before a contractor is paid for it). The report is kept with
// the deal (mgmt.videoChecks); n8n keeps nothing once the app has read it.
const VC_URL = "https://ariebitton.app.n8n.cloud/webhook/kappa-video-check";
const VC_GET_URL = "https://ariebitton.app.n8n.cloud/webhook/kappa-video-check-get";
const VC_ERR = {
  no_credit: "Gemini's key in n8n has used up its free quota for now. Try again tomorrow.",
  busy: "Gemini is busy right now. Try again in a few minutes.",
  not_found: "Drive didn't let the check open this video. Make sure your account can open it in Drive.",
  not_video: "That file isn't a video.",
  too_big: "The video is over 500 MB, too big to check. A shorter update works.",
  timeout: "The check didn't finish within 15 minutes, usually because Google's free tier is overloaded. Try again in a little while.",
  no_answer: "Gemini didn't give a usable answer. Try again.",
  video_failed: "Gemini couldn't process this video. Try again, or check that it plays in Drive.",
  bad_stages: "This deal's Schedule has no stages yet. Add them in Schedule first.",
  bad_video: "That video can't be checked.",
  not_kappa: "Video checks are for Kappa accounts (kappainv.com). Sign in to Google with your Kappa account.",
  wrong_app: "Google sign-in expired. Connect Google and try again.",
  gone: "The result of this check is no longer in n8n. Run the check again.",
};
// v125: a check normally takes 2 to 5 minutes; when Google's free tier is busy, n8n waits and retries with the backup
// model, which can take up to about 15. n8n says which step it's on, the app shows it with the minutes so far, and
// after VC_LIMIT the app stops waiting on its own, even if n8n never answers again.
const VC_LIMIT = 16 * 60 * 1000;
const VC_STEP = {
  "": "Sending the video to Gemini.",
  watching: "Gemini is watching the video and comparing it with the Schedule.",
  retrying: "Google's free tier is busy, so the check is trying Gemini's backup model.",
};
const vcMinsSince = (at, now) => Math.max(0, Math.floor((now - Date.parse(at || 0)) / 60000));
const vcRunText = (c, now) => {
  const m = vcMinsSince(c.at, now);
  return `${VC_STEP[c.step || ""] || VC_STEP[""]} ${m ? `${m} min so far. ` : ""}It usually takes 2 to 5 minutes, and up to 15 when Google is busy. You can leave this screen.`;
};
const vcErrText = (code) => VC_ERR[String(code || "").split(" ")[0]] || "The check didn't work. Try again.";
async function vcCall(url, body) {
  let r;
  try {
    r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    throw new Error("Couldn't reach the video check on n8n. Try again in a minute.");
  }
  let j = null;
  try {
    j = await r.json();
  } catch (e) {}
  if (r.ok && j && j.ok) return j;
  const code = String((j && j.error) || "");
  if (r.status === 401 || code === "signin_required" || code === "wrong_app") {
    const e = new Error("Google sign-in expired. Connect Google and try again.");
    e.status = 401;
    throw e;
  }
  // n8n's own "webhook not registered" (no error code of ours): the workflow isn't on
  if (r.status === 404 && !code) throw new Error("The video check isn't switched on in n8n yet (“Kappa · Deal Breaker video check”).");
  const e = new Error(vcErrText(code));
  e.code = code;
  throw e;
}
const vcStart = (token, body) => vcCall(VC_URL, { ...body, googleToken: token || "" });
const vcGet = (token, job) => vcCall(VC_GET_URL, { job, googleToken: token || "" });

// the stages sent with a video: every rehab stage, with the dates the Schedule gives it and its line items
function vcStages(mg, today) {
  const ms = ((mg && mg.rehab && mg.rehab.milestones) || []).filter((x) => x && x.id && String(x.label || "").trim());
  let sc = null;
  try {
    sc = schedOf(mg, today || todayISO());
  } catch (e) {}
  const by = {};
  ((sc && sc.tasks) || []).forEach((k) => (by[k.id] = k));
  return ms.slice(0, 60).map((x) => ({
    id: String(x.id),
    label: String(x.label).trim(),
    status: ["todo", "doing", "done"].includes(x.status) ? x.status : "todo",
    planStart: by[x.id] ? by[x.id].start : null,
    planEnd: by[x.id] ? by[x.id].end : null,
    items: (Array.isArray(x.items) ? x.items : [])
      .map((i) => String((i && i.name) || "").trim())
      .filter(Boolean)
      .slice(0, 30),
  }));
}
// where the Schedule says a stage should be on a day: done (its last day has passed), doing, or later
const vcDue = (st, day) => (!st.planStart || !st.planEnd || !day ? "" : day > st.planEnd ? "done" : day >= st.planStart ? "doing" : "later");
// the video against the Schedule, for one stage
function vcVerdict(st, seen, day) {
  const due = vcDue(st, day);
  if (!seen || seen === "not_shown") return due === "done" || due === "doing" ? "missing" : "quiet";
  if (!due) return "nodate";
  if (due === "done") return seen === "done" ? "on" : "behind";
  if (due === "doing") return seen === "done" ? "ahead" : seen === "in_progress" ? "on" : day > st.planStart ? "behind" : "on";
  return seen === "not_started" ? "on" : "ahead";
}
// where the video and what's marked in the app disagree (worth a look before a contractor is paid)
function vcMarkNote(st, seen) {
  if (st.status === "done" && (seen === "in_progress" || seen === "not_started")) return "Marked done in the app, but the video shows it isn't finished.";
  if (st.status !== "done" && seen === "done") return "The video shows it finished; it isn't marked done in the app.";
  return "";
}
const VC_V = {
  on: ["On schedule", "pos"],
  ahead: ["Ahead", "pos"],
  behind: ["Behind", "neg"],
  missing: ["Due, not in the video", "warn"],
  nodate: ["No dates in the Schedule", "mut"],
};
const VC_SEEN = { done: "Done", in_progress: "Under way", not_started: "Not started", not_shown: "Not shown" };
const vcDueText = (st, day) => {
  const due = vcDue(st, day);
  if (due === "done") return `Done by ${fmtDateShort(st.planEnd)}`;
  if (due === "doing") return `Under way, ${fmtDateShort(st.planStart)}–${fmtDateShort(st.planEnd)}`;
  if (due === "later") return `Starts ${fmtDateShort(st.planStart)}`;
  return "No dates";
};
// the report's rows: each stage the video shows or the Schedule had due, in the Schedule's order
function vcRows(chk) {
  const res = (chk && chk.result) || {};
  const seenBy = {};
  (res.stages || []).forEach((s) => (seenBy[s.stage_id] = s));
  const day = chk.videoDate || "";
  const rows = (chk.planned || []).map((st) => {
    const s = seenBy[st.id] || null;
    const seen = s ? s.seen : "not_shown";
    return { st, s, seen, v: vcVerdict(st, seen, day), mark: s ? vcMarkNote(st, seen) : "" };
  });
  // a stage that isn't due yet and hasn't started (or isn't in the video) is as planned: counted, not listed
  const calm = (r) => r.v === "quiet" || (r.v === "on" && r.seen === "not_started" && vcDue(r.st, day) === "later");
  return { shown: rows.filter((r) => !calm(r)), quiet: rows.filter(calm) };
}
const vcModel = (m) => {
  const s = String(m || "");
  const x = s.match(/gemini-([\d.]+)-(pro|flash)/i);
  return x ? `Gemini ${x[1]} ${x[2][0].toUpperCase()}${x[2].slice(1)}` : s ? s.replace(/^models\//, "") : "Gemini";
};
// the language Gemini names ("he" or "Hebrew") in words
const vcLang = (l) => {
  const s = String(l || "").trim();
  if (/^[a-z]{2,3}(-[A-Za-z]{2})?$/.test(s)) {
    try {
      return new Intl.DisplayNames(["en"], { type: "language" }).of(s) || s;
    } catch (e) {}
  }
  return s;
};
const vcPlural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// v125: Arie found the full report too dense to read at a glance. It opens short: the gist in one sentence, a chip per
// verdict, what to check before paying, and one line per stage; a stage opens on a tap, and "Show the full report"
// opens everything Gemini wrote (every stage's evidence, the full summary, concerns, questions, what was said).
const vcFirst = (s, n) => {
  const t = String(s || "").trim();
  if (t.length <= n) return t;
  const m = t.match(/^[\s\S]*?[.!?](?=\s|$)/);
  const f = m ? m[0] : t;
  return f.length <= n + 40 ? f : f.slice(0, n).replace(/\s+\S*$/, "") + "…";
};
function VcReport({ chk, onRemove }) {
  const [tr, setTr] = useState(false);
  const [full, setFull] = useState(false);
  const [openRows, setOpenRows] = useState({});
  const res = chk.result || {};
  const { shown, quiet } = vcRows(chk);
  const count = (k) => shown.filter((r) => r.v === k).length;
  const marks = shown.filter((r) => r.mark);
  const chips = [
    ["on", `${count("on")} on schedule`],
    ["ahead", `${count("ahead")} ahead`],
    ["behind", `${count("behind")} behind`],
    ["missing", `${count("missing")} due, not in the video`],
  ].filter(([k]) => count(k));
  const concerns = res.concerns || [];
  const questions = res.questions || [];
  const extra = res.extra_work || [];
  const hasTr = res.transcript && res.transcript.length > 0;
  const more = [
    shown.some((r) => r.s && (r.s.evidence || r.s.said)) && "what the video shows for each stage",
    questions.length && vcPlural(questions.length, "question") + " for the project manager",
    extra.length && "other work seen",
    hasTr && "what was said",
  ].filter(Boolean);
  const sum = full ? res.summary : vcFirst(res.summary, 160);
  const list = (title, xs, cls) =>
    xs && xs.length ? (
      <div className={"vc-list " + (cls || "")}>
        <div className="vc-list-h">{title}</div>
        <ul>
          {xs.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <section className={"dcard vc-report" + (full ? " vc-full" : " vc-short")} data-check={chk.id}>
      <div className="dcard-h">
        <span className="dp-ico t-teal">
          <Icon name="video" size={18} stroke={2} />
        </span>
        <span className="vc-title">
          {chk.name}
          <em>
            Taken {chk.videoDate ? fmtDate(chk.videoDate) : "on an unknown day"} · checked {fmtDate((chk.at || "").slice(0, 10))}
            {chk.by ? ` by ${chk.by.split("@")[0]}` : ""} · {vcModel(chk.model)}
          </em>
        </span>
        <button className="link-btn vc-rm" onClick={onRemove} aria-label={`Remove the check of ${chk.name}`}>
          Remove
        </button>
      </div>
      {sum && <p className="vc-sum">{sum}</p>}
      {chips.length > 0 && (
        <div className="vc-tally">
          {chips.map(([k, t]) => (
            <span key={k} className={"vc-pill t-" + VC_V[k][1]}>
              {t}
            </span>
          ))}
        </div>
      )}
      {marks.length > 0 && (
        <div className="vc-marks" role="note">
          <b>Check before paying:</b>
          <ul>
            {marks.map((r) => (
              <li key={r.st.id}>
                <b>{r.st.label}.</b> {r.mark}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="vc-rows">
        {shown.map(({ st, s, seen, v }) => {
          const det = !!(s && ((s.evidence && seen !== "not_shown") || s.said || (s.items_done && s.items_done.length)));
          const op = full || !!openRows[st.id];
          const top = (
            <>
              <span className="vc-stage">{st.label}</span>
              <span className={"vc-pill t-" + VC_V[v][1]}>{VC_V[v][0]}</span>
              <span className="vc-line">
                Video: {VC_SEEN[seen] || "Not shown"}
                {s && s.confidence === "low" && seen !== "not_shown" ? " (unsure)" : ""} · Schedule:{" "}
                <span title="Where the Schedule says this stage should be on the day of the video">{vcDueText(st, chk.videoDate)}</span>
              </span>
              {det && !full && <span className={"vc-chev" + (op ? " on" : "")} aria-hidden="true" />}
            </>
          );
          return (
            <div key={st.id} className={"vc-row v-" + v + (op ? " open" : "")} data-stage={st.id}>
              {det && !full ? (
                <button className="vc-row-top" aria-expanded={op} onClick={() => setOpenRows((o) => ({ ...o, [st.id]: !o[st.id] }))}>
                  {top}
                </button>
              ) : (
                <div className="vc-row-top">{top}</div>
              )}
              {op && det && (
                <div className="vc-det">
                  {s.evidence && seen !== "not_shown" && <div className="vc-ev">{s.evidence}</div>}
                  {s.said && <div className="vc-said">Said: “{s.said}”</div>}
                  {s.items_done && s.items_done.length > 0 && <div className="vc-items">Finished items seen: {s.items_done.join(", ")}</div>}
                </div>
              )}
            </div>
          );
        })}
        {!shown.length && <div className="pt-empty">The video doesn't show any of the stages, and none was due by the day it was taken.</div>}
      </div>
      {quiet.length > 0 && <div className="vc-quiet">{vcPlural(quiet.length, "more stage")} not due yet and not started, as planned.</div>}
      {list(full ? "Concerns" : `Concerns (${concerns.length})`, concerns, "vc-concerns" + (full ? "" : " vc-clamp"))}
      {full && list("Questions for the project manager", questions)}
      {full && list("Other work seen or mentioned", extra)}
      {full && hasTr && (
        <div className="vc-tr">
          <button className="link-btn" onClick={() => setTr(!tr)} aria-expanded={tr}>
            {tr ? "Hide what was said" : `What was said (${vcLang(res.language) || "transcript"})`}
          </button>
          {tr && (
            <div className="vc-tr-body" dir="auto">
              {res.transcript.map((x, i) => (
                <p key={i}>
                  <span className="vc-t">{x.t}</span> {x.text}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
      {(more.length > 0 || full || (res.summary && sum !== res.summary) || concerns.length > 0) && (
        <div className="vc-more">
          <button style={btnGhost()} className="vc-more-btn" onClick={() => (setFull(!full), setTr(false))} aria-expanded={full}>
            {full ? "Show less" : "Show the full report"}
          </button>
          {!full && more.length > 0 && <span className="vc-more-t">Adds {more.join(", ")}.</span>}
        </div>
      )}
      <div className="vc-foot">Gemini's reading of the video. Before a payment depends on it, look at the moment in the video yourself.</div>
    </section>
  );
}

function ProgressCheck({ photosUrl, mgmt, setMgmt, api, vc, connected, address, userEmail, addLog, onGo }) {
  const folderId = driveFolderId(photosUrl);
  const ph = usePhotos(connected ? folderId : "", api);
  const checks = Array.isArray(mgmt.videoChecks) ? mgmt.videoChecks : [];
  const [open, setOpen] = useState(() => (checks.find((c) => c.status === "done") || {}).id || "");
  const [err, setErr] = useState({}); // file id → message
  const [starting, setStarting] = useState("");
  const videos = ph.list
    .filter(isVideo)
    .map((p) => ({ ...p, at: photoTaken(p) }))
    .sort((a, b) => b.at.localeCompare(a.at));
  const stages = vcStages(mgmt);
  const running = checks.filter((c) => c.status === "running" && c.job);
  const upd = (id, patch) => setMgmt((mm) => ({ ...mm, videoChecks: (mm.videoChecks || []).map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  // a running check is asked about every few seconds while this screen is open (n8n carries on either way)
  const runKey = running.map((c) => c.job).join(",");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!runKey) return;
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [runKey]);
  useEffect(() => {
    if (!runKey || !connected) return;
    let alive = true;
    const stepOf = {}; // the step last saved for each check, so an unchanged step isn't saved again
    const tick = async () => {
      for (const c of running) {
        if (Date.now() - Date.parse(c.at || 0) > VC_LIMIT) {
          upd(c.id, { status: "failed", job: "", error: "timeout" });
          continue;
        }
        try {
          const j = await vc.get(c.job);
          if (!alive) return;
          if (j.status === "done") {
            upd(c.id, { status: "done", job: "", model: j.model || "", tokens: j.tokens || 0, result: j.result });
            setOpen(c.id);
            addLog && addLog(`Progress check: Gemini checked the video ${c.name} against the Schedule`);
          } else if (j.status === "failed") upd(c.id, { status: "failed", job: "", error: j.error || "video_failed" });
          else if (j.step && j.step !== (c.id in stepOf ? stepOf[c.id] : c.step)) {
            stepOf[c.id] = j.step;
            upd(c.id, { step: j.step });
          }
        } catch (e) {
          if (!alive) return;
          if (e.code === "not_found") upd(c.id, { status: "failed", job: "", error: "gone" });
          // anything else (the connection, a sign-in): ask again next time
        }
      }
    };
    const first = setTimeout(tick, (typeof window !== "undefined" && window.__vcPoll) || 4000);
    const id = setInterval(tick, (typeof window !== "undefined" && window.__vcPoll) || 6000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(id);
    };
  }, [runKey, connected]);
  const start = async (p) => {
    setErr((e) => ({ ...e, [p.id]: "" }));
    if (!stages.length) return setErr((e) => ({ ...e, [p.id]: VC_ERR.bad_stages }));
    setStarting(p.id);
    const videoDate = (p.at || "").slice(0, 10);
    try {
      const j = await vc.start({ fileId: p.id, address, videoDate, stages });
      const chk = { id: uid(), fileId: p.id, name: p.name, videoDate, at: new Date().toISOString(), by: userEmail || "", status: "running", job: j.job, planned: stages };
      setMgmt((mm) => ({ ...mm, videoChecks: [chk, ...(mm.videoChecks || []).filter((c) => !(c.fileId === p.id && c.status !== "done"))] }));
    } catch (e) {
      setErr((x) => ({ ...x, [p.id]: e.message || "The check didn't start." }));
    }
    setStarting("");
  };
  const remove = (id) => setMgmt((mm) => ({ ...mm, videoChecks: (mm.videoChecks || []).filter((c) => c.id !== id) }));
  const shown = checks.find((c) => c.id === open && c.status === "done");
  const lastOf = (fid) => checks.find((c) => c.fileId === fid);
  return (
    <div className="vc">
      <ProjHead
        icon="video"
        tone="teal"
        title="Progress check"
        sub="Pick a video update. Gemini watches it, writes down what's said, and compares what it shows with where the Schedule says the work should be on the day it was taken."
      />
      {!connected ? (
        <section className="dcard pt-empty">Connect Google Drive to see the project's videos.</section>
      ) : !folderId ? (
        <section className="dcard pt-empty">
          This deal has no photos folder in Drive yet, so there are no videos to check.{" "}
          <button className="link-btn" onClick={() => onGo("photos")}>
            Open the Photo log
          </button>
        </section>
      ) : (
        <React.Fragment>
          {!stages.length && (
            <div className="tk-err">
              The Schedule has no stages yet, so there's nothing to compare with.{" "}
              <button className="link-btn" onClick={() => onGo("schedule")}>
                Open the Schedule
              </button>
            </div>
          )}
          <section className="dcard vc-videos">
            <div className="dcard-h">
              Videos in the photos folder
              <span className="dcard-right">
                <button className="link-btn" onClick={ph.reload}>
                  Refresh
                </button>
              </span>
            </div>
            {ph.err && <div className="tk-err">{ph.err}</div>}
            {ph.busy && !videos.length && <div className="pt-empty">Reading the photos folder…</div>}
            {!ph.busy && !videos.length && !ph.err && (
              <div className="pt-empty">
                No videos yet. Add the project manager's video updates in the{" "}
                <button className="link-btn" onClick={() => onGo("photos")}>
                  Photo log
                </button>
                .
              </div>
            )}
            {videos.map((p) => {
              const c = lastOf(p.id);
              const run = c && c.status === "running";
              return (
                <div key={p.id} className="vc-vid" data-video={p.id}>
                  <span className="vc-thumb">
                    <MediaThumb p={p} api={api} size={200} />
                  </span>
                  <span className="vc-vid-t">
                    <b>{p.name}</b>
                    <em>
                      {p.at ? fmtDate(p.at.slice(0, 10)) : "Undated"}
                      {fmtDur(p.videoMediaMetadata && p.videoMediaMetadata.durationMillis) ? ` · ${fmtDur(p.videoMediaMetadata.durationMillis)}` : ""}
                    </em>
                    {run && <span className="vc-run">{vcRunText(c, now)}</span>}
                    {c && c.status === "failed" && <span className="tk-err">{vcErrText(c.error)}</span>}
                    {err[p.id] && <span className="tk-err">{err[p.id]}</span>}
                  </span>
                  <span className="vc-vid-a">
                    {c && c.status === "done" && (
                      <button style={btnGhost()} onClick={() => setOpen(c.id)} aria-pressed={open === c.id}>
                        View the check
                      </button>
                    )}
                    <button style={btnPrimary()} disabled={run || starting === p.id || !stages.length} onClick={() => start(p)}>
                      <Icon name="video" size={14} /> {run || starting === p.id ? "Checking…" : c && c.status === "done" ? "Check again" : "Check against the Schedule"}
                    </button>
                  </span>
                </div>
              );
            })}
          </section>
          {shown && <VcReport key={shown.id} chk={shown} onRemove={() => (remove(shown.id), setOpen(""))} />}
          {checks.filter((c) => c.status === "done" && c.id !== open).length > 0 && (
            <section className="dcard vc-older">
              <div className="dcard-h">Earlier checks</div>
              {checks
                .filter((c) => c.status === "done" && c.id !== open)
                .map((c) => (
                  <button key={c.id} className="vc-old" onClick={() => setOpen(c.id)}>
                    <Icon name="video" size={14} /> {c.name} <em>taken {c.videoDate ? fmtDate(c.videoDate) : "—"}</em>
                  </button>
                ))}
            </section>
          )}
        </React.Fragment>
      )}
    </div>
  );
}
