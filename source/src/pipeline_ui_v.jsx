// ---------- v124: Progress check ----------
// Arie: the project manager sends the weekly update as a video. In Project management › Progress check he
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
  busy: "Google's free tier stayed overloaded through every try, so the check stopped. Try again later today.",
  not_found: "Drive didn't let the check open this video. Make sure your account can open it in Drive.",
  not_video: "That file isn't a video.",
  too_big: "The video is over 500 MB, too big to check. A shorter update works.",
  timeout: "The check didn't finish within an hour. Try again; if it finished in the meantime, its report comes right away.",
  too_many: "A check takes up to 4 videos at a time. Untick some and try again.",
  no_answer: "Gemini didn't give a usable answer. Try again.",
  video_failed: "Gemini couldn't process this video. Try again, or check that it plays in Drive.",
  bad_stages: "This deal's Schedule has no stages yet. Add them in Schedule first.",
  bad_video: "That video can't be checked.",
  not_kappa: "Video checks are for Kappa accounts (kappainv.com). Sign in to Google with your Kappa account.",
  wrong_app: "Google sign-in expired. Connect Google and try again.",
  gone: "The result of this check is no longer in n8n. Run the check again.",
};
// v125: a check normally takes 2 to 5 minutes. n8n says which step it's on and the app shows it with the minutes so far.
// v126: a check can cover up to 4 videos of the same week, watched together.
// v127: Google's free tier is often overloaded for minutes at a time. n8n now keeps trying on its own, with waits, for
// up to 45 minutes (an hour at the very most), and the app never calls a check lost without asking n8n first: Arie left
// the screen, the check finished, and when he came back later the app said it hadn't. VC_LIMIT is past n8n's own
// limit (65 minutes), so it only counts when n8n doesn't answer at all.
const VC_MAX = 4;
const vcN = (c) => (c && Array.isArray(c.fileIds) && c.fileIds.length) || 1;
const VC_LIMIT = 66 * 60 * 1000;
const VC_STEP = {
  "": "Sending the video to Gemini.",
  watching: "Gemini is watching the video and comparing it with the Schedule.",
  retrying: "Google's free tier is overloaded, so the check keeps trying on its own, for up to an hour.",
};
const vcMinsSince = (at, now) => Math.max(0, Math.floor((now - Date.parse(at || 0)) / 60000));
// who: the one who started it, when that's someone else (only their app can collect the report)
const vcRunText = (c, now, who) => {
  const m = vcMinsSince(c.at, now);
  const n = vcN(c);
  let step = VC_STEP[c.step || ""] || VC_STEP[""];
  if (n > 1) step = step.replace("the video", `the ${n} videos`);
  const usual = n > 1 ? `${2 + n} to ${5 + 3 * (n - 1)}` : "2 to 5";
  const sofar = m ? `${m} min so far. ` : "";
  if (who) return `${who} started this check. ${sofar}The report shows here once ${who} opens this screen.`;
  const left = "You can leave this screen: the report will be here when you come back.";
  return c.step === "retrying" ? `${step} ${sofar}${left}` : `${step} ${sofar}It usually takes ${usual} minutes, longer when Google is busy. ${left}`;
};
const vcErrText = (code, n) => {
  const k = String(code || "").split(" ")[0];
  if (n > 1 && k === "video_failed") return "Gemini couldn't process one of these videos. Try again, or check that each plays in Drive.";
  if (n > 1 && k === "not_video") return "One of these files isn't a video.";
  if (n > 1 && k === "too_big") return "One of these videos is over 500 MB, too big to check. A shorter update works.";
  if (n > 1 && k === "not_found") return "Drive didn't let the check open one of these videos. Make sure your account can open each in Drive.";
  return VC_ERR[k] || "The check didn't work. Try again.";
};
// v126: the work week a video belongs to, Sunday to Saturday, by the day it was taken
const vcWeek = (d) => {
  const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  t.setUTCDate(t.getUTCDate() - t.getUTCDay());
  return t.toISOString().slice(0, 10);
};
const vcWeekLabel = (wk) => {
  if (!wk) return "Undated videos";
  const t = new Date(wk + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + 6);
  return `Week of ${fmtDateShort(wk)}–${fmtDateShort(t.toISOString().slice(0, 10))}`;
};
const vcWeekOf = (c) => c.week != null ? c.week : vcWeek(c.videoDate);
const vcVids = (c) => (Array.isArray(c.videos) && c.videos.length ? c.videos : [{ fileId: c.fileId, name: c.name, videoDate: c.videoDate }]);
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

// the stages sent with a video: every rehab stage, with the dates the Schedule planned for it (v153: the plan, not the
// expected dates, which move with every late task, so a video would never find anything behind) and its line items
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
    planStart: by[x.id] ? by[x.id].plan.start : null,
    planEnd: by[x.id] ? by[x.id].plan.end : null,
    group: x.group ? String(x.group) : "",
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
  const x = s.match(/gemini-([\d.]+)-(pro|flash)(-lite)?/i);
  return x ? `Gemini ${x[1]} ${x[2][0].toUpperCase()}${x[2].slice(1)}${x[3] ? "-Lite" : ""}` : s ? s.replace(/^models\//, "") : "Gemini";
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
// v144: Arie found the report still too busy to read, and a stage-by-stage "on schedule / behind" doesn't fit how a
// flip runs: trades run side by side, some start a little early, some a little late. So the report now opens on
// four things only: one line on where the job stands, what moved, what needs attention, and what to ask the
// contractor (Gemini writes these short); then one line per track of the Schedule (its groups, like Exterior or
// Structure & systems), where a few days either way counts as on pace; then what to check before paying. Everything
// else (each stage's evidence, the full summary, concerns, questions, what was said) is under "Show details".
const VC_TOL = 5; // days either way that still count as on pace
const vcAdd = (d, n) => {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
// one stage on the day of the video, with room for a flip's give and take
function vcState(st, seen, day) {
  if (seen === "done") return "done";
  if (!st.planStart || !st.planEnd || !day) return seen === "in_progress" ? "moving" : "later";
  if (seen === "in_progress") return vcAdd(st.planEnd, VC_TOL) < day ? "late" : st.planStart > vcAdd(day, VC_TOL) ? "early" : "moving";
  if (seen === "not_started") return vcAdd(st.planStart, VC_TOL) < day ? "late" : "later";
  return st.planStart <= day ? "unseen" : "later";
}
const VC_T = {
  behind: ["Behind", "neg"],
  pace: ["On pace", "pos"],
  ahead: ["Ahead", "pos"],
  overdue: ["Due, not seen", "neg"],
  unseen: ["Not in the video", "warn"],
  later: ["Not due yet", "mut"],
};
const vcNames = (rs) => rs.map((r) => r.st.label).join(", ");
// the Schedule's tracks (its groups), each with a verdict and one line.
// v153: a stage in no group (every stage of the contractor's own list) is a track by itself: they were left out, so on a
// job run by the contractor's stages this part showed nothing of them. And a stage that should be finished by now and that
// no video showed comes before "On pace": a roof two weeks late, never filmed, sat in a track that was "on pace".
// today: for "Where the job stands now". What a video showed is judged by that video's day; what no video has shown yet,
// by today.
function vcTracks(chk, mgmt, today) {
  const rehab = (mgmt && mgmt.rehab) || {};
  const groups = Array.isArray(rehab.groups) ? rehab.groups : [];
  const gOf = {};
  (rehab.milestones || []).forEach((m) => m && (gOf[m.id] = m.group || ""));
  const seenBy = {};
  ((chk.result || {}).stages || []).forEach((s) => (seenBy[s.stage_id] = s));
  const day = chk.videoDate || "";
  const now = today && day && today > day ? today : day;
  const rows = (chk.planned || []).map((st) => {
    const s = seenBy[st.id] || {};
    const seen = s.seen || "not_shown";
    // v148: in the snapshot, a stage the newest video didn't show is named with the day it was last seen
    const on = s.on && day && s.on < day ? s.on : "";
    return { st: on ? { ...st, label: `${st.label} (seen ${fmtDateShort(on)})` } : st, g: st.group || gOf[st.id] || "", seen, x: vcState(st, seen, seen === "not_shown" ? now : day) };
  });
  const snap = chk.id === "snapshot";
  // marked done in the app: a video that didn't show it isn't a reason to ask where it is
  const isDue = (r) => r.x === "unseen" && r.st.status !== "done" && !!r.st.planEnd && vcAdd(r.st.planEnd, VC_TOL) < now;
  // one: the track is a single stage, so its line doesn't name it again
  const track = (id, label, rs, one) => {
    const of = (k) => rs.filter((r) => r.x === k);
    const late = of("late"),
      moving = of("moving").concat(of("early")),
      done = of("done"),
      over = rs.filter(isDue),
      unseen = of("unseen").filter((r) => !isDue(r)),
      later = of("later");
    const v = late.length ? "behind" : over.length ? "overdue" : moving.length || done.length ? (of("early").length && !of("moving").length ? "ahead" : "pace") : unseen.length ? "unseen" : "later";
    const nm = (r, s) => (one ? s.charAt(0).toUpperCase() + s.slice(1) : `${r.st.label} ${s}`);
    const names = (l, rs2) => (one ? l : `${l}: ${vcNames(rs2)}`);
    const parts = [];
    late.forEach((r) => parts.push(nm(r, r.seen === "not_started" ? `hasn't started (planned from ${fmtDateShort(r.st.planStart)})` : `still going (planned done by ${fmtDateShort(r.st.planEnd)})`)));
    over.forEach((r) => parts.push(nm(r, `should have been done by ${fmtDateShort(r.st.planEnd)} and isn't in ${snap ? "any video" : "the video"}`)));
    if (moving.length) parts.push(names("Under way", moving));
    if (done.length) parts.push(names("Done", done));
    if (unseen.length) parts.push(names(snap ? "Not in any video yet" : "Not in the video", unseen));
    if (!parts.length && later.length) {
      const nx = later.filter((r) => r.st.planStart).sort((a, b) => a.st.planStart.localeCompare(b.st.planStart))[0];
      parts.push(nx ? `Next: ${nx.st.label}, from ${fmtDateShort(nx.st.planStart)}` : "Nothing due yet");
    }
    return { id, label, v, line: parts.join(". ") + "." };
  };
  const inG = new Set(groups.map((g) => g.id));
  // marked done and not in the video: nothing to say about it
  const loose = rows.filter((r) => !inG.has(r.g) && !(r.x === "unseen" && r.st.status === "done"));
  const out = [
    ...loose.filter((r) => r.x !== "later").map((r) => track(r.st.id, String(r.st.label), [r], true)),
    ...groups
      .map((g) => {
        const rs = rows.filter((r) => r.g === g.id);
        return rs.length ? track(g.id, g.label || "Other", rs) : null;
      })
      .filter(Boolean),
  ];
  // the ones not due yet, together
  const rest = loose.filter((r) => r.x === "later" && r.st.planStart);
  if (rest.length) out.push(track("later", rest.length === 1 ? String(rest[0].st.label) : `${rest.length} more stages`, rest));
  return out.length ? out : null;
}
// Gemini's short brief; a check from before v144 has none, so it's put together from what that check has
function vcBrief(res) {
  const b = res.brief;
  if (b && (b.headline || (b.moved || []).length || (b.attention || []).length || (b.ask || []).length)) return { ...b, gemini: true };
  return { headline: vcFirst(res.summary, 160), moved: [], attention: (res.concerns || []).slice(0, 3), ask: (res.questions || []).slice(0, 3), gemini: false };
}
function VcReport({ chk, onRemove, mgmt }) {
  const [tr, setTr] = useState(false);
  const [det, setDet] = useState(false);
  const res = chk.result || {};
  const { shown, quiet } = vcRows(chk);
  const brief = vcBrief(res);
  const tracks = vcTracks(chk, mgmt);
  const pay = shown.filter((r) => r.mark && r.st.status === "done");
  const unmarked = shown.filter((r) => r.mark && r.st.status !== "done");
  const concerns = res.concerns || [];
  const questions = res.questions || [];
  const extra = res.extra_work || [];
  const hasTr = res.transcript && res.transcript.length > 0;
  const vids = vcVids(chk);
  const many = vids.length > 1;
  const trLines = (res.transcript || []).map((x, i, a) => ({ ...x, head: many && x.v && (i === 0 || a[i - 1].v !== x.v) ? x.v : 0 }));
  const box = (title, xs, cls, empty) => (
    <div className={"vc-box " + cls}>
      <div className="vc-box-h">{title}</div>
      {xs && xs.length ? (
        <ul>
          {xs.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      ) : (
        <div className="vc-box-none">{empty}</div>
      )}
    </div>
  );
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
    <section className={"dcard vc-report vc2" + (det ? " vc-full" : " vc-short")} data-check={chk.id}>
      <div className="dcard-h">
        <span className="dp-ico t-teal">
          <Icon name="video" size={18} stroke={2} />
        </span>
        <span className="vc-title">
          {chk.name}
          <em>
            {many ? `${vids.length} videos, as of ${chk.videoDate ? fmtDate(chk.videoDate) : "the last one"}` : `Taken ${chk.videoDate ? fmtDate(chk.videoDate) : "on an unknown day"}`} · checked{" "}
            {fmtDate((chk.at || "").slice(0, 10))}
            {chk.by ? ` by ${chk.by.split("@")[0]}` : ""} · {vcModel(chk.model)}
          </em>
        </span>
        <button className="link-btn vc-rm" onClick={onRemove} aria-label={`Remove the check of ${chk.name}`}>
          Remove
        </button>
      </div>
      {brief.headline && <p className="vc-head">{brief.headline}</p>}
      <div className="vc-three">
        {brief.gemini && box("Moved", brief.moved, "b-pos", "Nothing new on camera.")}
        {box("Needs attention", brief.attention, "b-warn", "Nothing.")}
        {box("Ask the contractor", brief.ask, "b-acc", "Nothing to ask.")}
      </div>
      {tracks && (
        <div className="vc-tracks">
          <div className="vc-tracks-h">
            By track, as of {chk.videoDate ? fmtDateShort(chk.videoDate) : "the video"}
            <em>A few days either way counts as on pace.</em>
          </div>
          {tracks.map((t) => (
            <div key={t.id} className={"vc-track v-" + t.v} data-track={t.id}>
              <span className="vc-track-n">{t.label}</span>
              <span className={"vc-pill t-" + VC_T[t.v][1]}>{VC_T[t.v][0]}</span>
              <span className="vc-track-l">{t.line}</span>
            </div>
          ))}
        </div>
      )}
      {pay.length > 0 && (
        <div className="vc-pay" role="note">
          <b>Before paying:</b> marked done in the app, but the video shows work still going on {vcNames(pay)}.
        </div>
      )}
      <div className="vc-more">
        <button style={btnGhost()} className="vc-more-btn" onClick={() => (setDet(!det), setTr(false))} aria-expanded={det}>
          {det ? "Hide details" : "Show details"}
        </button>
        {!det && <span className="vc-more-t">Each stage, the full summary, every concern and question{hasTr ? ", what was said" : ""}.</span>}
      </div>
      {det && (
        <div className="vc-details">
          {many && (
            <ol className="vc-legend" aria-label="The videos in this check">
              {vids.map((x, i) => (
                <li key={x.fileId || i}>
                  <b>Video {i + 1}</b> {x.name} <em>{x.videoDate ? fmtDate(x.videoDate) : ""}</em>
                </li>
              ))}
            </ol>
          )}
          {res.summary && <p className="vc-sum">{res.summary}</p>}
          {unmarked.length > 0 && <div className="vc-quiet">The video shows {vcNames(unmarked)} finished, but {unmarked.length === 1 ? "it isn't" : "they aren't"} marked done in the app.</div>}
          <div className="vc-rows">
            {shown.map(({ st, s, seen }) => (
              <div key={st.id} className="vc-row open" data-stage={st.id}>
                <div className="vc-row-top">
                  <span className="vc-stage">{st.label}</span>
                  <span className="vc-line">
                    Video: {VC_SEEN[seen] || "Not shown"}
                    {s && s.confidence === "low" && seen !== "not_shown" ? " (unsure)" : ""} · Schedule: {vcDueText(st, chk.videoDate)}
                  </span>
                </div>
                {s && (s.evidence || s.said || (s.items_done && s.items_done.length > 0)) && (
                  <div className="vc-det">
                    {s.evidence && seen !== "not_shown" && <div className="vc-ev">{s.evidence}</div>}
                    {s.said && <div className="vc-said">Said: “{s.said}”</div>}
                    {s.items_done && s.items_done.length > 0 && <div className="vc-items">Finished items seen: {s.items_done.join(", ")}</div>}
                  </div>
                )}
              </div>
            ))}
          </div>
          {quiet.length > 0 && <div className="vc-quiet">{vcPlural(quiet.length, "more stage")} not due yet and not started, as planned.</div>}
          {list("Concerns", concerns, "vc-concerns")}
          {list("Questions for the project manager", questions)}
          {list("Other work seen or mentioned", extra)}
          {hasTr && (
            <div className="vc-tr">
              <button className="link-btn" onClick={() => setTr(!tr)} aria-expanded={tr}>
                {tr ? "Hide what was said" : `What was said (${vcLang(res.language) || "transcript"})`}
              </button>
              {tr && (
                <div className="vc-tr-body" dir="auto">
                  {trLines.map((x, i) => (
                    <React.Fragment key={i}>
                      {x.head ? (
                        <div className="vc-tr-h" dir="ltr">
                          Video {x.head}
                          {vids[x.head - 1] ? ` · ${vids[x.head - 1].name}` : ""}
                        </div>
                      ) : null}
                      <p>
                        <span className="vc-t">{x.t}</span> {x.text}
                      </p>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <div className="vc-foot">Gemini's reading of the video. Before a payment depends on it, look at the moment in the video yourself.</div>
    </section>
  );
}


// v148: Arie wants one up-to-date picture of the job that takes every video into account, not only one week's. The
// snapshot puts together every finished check: for each stage, the newest reading where a video showed it (with
// that video's day), against the Schedule as it stands now, as of the newest video. It reads only what the checks
// already found, so it costs no Gemini call and is there as soon as the page opens. What to look at and what to ask
// come from the newest check.
function vcSnapshot(checks, mgmt) {
  const done = checks
    .filter((c) => c && c.status === "done" && c.result && Array.isArray(c.result.stages))
    .slice()
    .sort((a, b) => (b.videoDate || "").localeCompare(a.videoDate || "") || (b.at || "").localeCompare(a.at || ""));
  if (!done.length) return null;
  const latest = done[0];
  const by = {};
  done.forEach((c) =>
    c.result.stages.forEach((s) => {
      if (s && s.stage_id && !by[s.stage_id] && s.seen && s.seen !== "not_shown") by[s.stage_id] = { ...s, on: c.videoDate || "" };
    })
  );
  let planned = [];
  try {
    planned = vcStages(mgmt);
  } catch (e) {}
  if (!planned.length) planned = latest.planned || [];
  const ids = new Set();
  done.forEach((c) => (Array.isArray(c.fileIds) && c.fileIds.length ? c.fileIds : vcVids(c).map((v) => v.fileId)).forEach((id) => id && ids.add(id)));
  const days = done.map((c) => c.videoDate).filter(Boolean).sort();
  const res = latest.result;
  return {
    chk: {
      id: "snapshot",
      videoDate: latest.videoDate || "",
      planned,
      result: { stages: planned.map((st) => by[st.id] || { stage_id: st.id, seen: "not_shown" }), brief: res.brief, summary: res.summary, concerns: res.concerns, questions: res.questions },
    },
    latest,
    checks: done.length,
    videos: ids.size,
    from: days[0] || "",
  };
}
// v153: what to check before money goes out: stages marked done in the app, while a video from that day or later, the
// newest that shows them, has work still going on. (A video from before the stage was marked done says nothing about
// it.) pk: only that work package's stages, and those in none. null when there's nothing: { names, labels, n, day }
function vcBeforePaying(mgmt, pk) {
  const checks = mgmt && Array.isArray(mgmt.videoChecks) ? mgmt.videoChecks : [];
  if (!checks.length) return null;
  const by = {};
  ((mgmt.rehab && mgmt.rehab.milestones) || []).forEach((x) => (by[x.id] = x));
  let rows = [];
  try {
    const snap = vcSnapshot(checks, mgmt);
    rows = snap ? vcRows(snap.chk).shown.filter((r) => r.mark && r.st.status === "done") : [];
  } catch (e) {}
  rows = rows.filter((r) => {
    const x = by[r.st.id] || {};
    const at = x.doneAt ? dayOfTs(x.doneAt) : "";
    return (!at || !r.s || !r.s.on || r.s.on >= at) && (!pk || !x.pk || x.pk === pk);
  });
  if (!rows.length) return null;
  return { names: vcNames(rows), labels: rows.map((r) => r.st.label), n: rows.length, day: rows.map((r) => (r.s && r.s.on) || "").sort().pop() || "" };
}
function VcSnapshot({ checks, mgmt, onOpen }) {
  const [det, setDet] = useState(false);
  const snap = vcSnapshot(checks, mgmt);
  if (!snap) return null;
  const { chk, latest } = snap;
  const day = chk.videoDate;
  const brief = vcBrief(latest.result || {});
  const tracks = vcTracks(chk, mgmt, todayISO());
  const { shown, quiet } = vcRows(chk);
  const pay = vcBeforePaying(mgmt);
  const box = (title, xs, cls, empty) => (
    <div className={"vc-box " + cls}>
      <div className="vc-box-h">{title}</div>
      {xs && xs.length ? (
        <ul>
          {xs.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      ) : (
        <div className="vc-box-none">{empty}</div>
      )}
    </div>
  );
  return (
    <section className={"dcard vc-report vc2 vc-snap" + (det ? " vc-full" : " vc-short")} data-snapshot="1">
      <div className="dcard-h">
        <span className="dp-ico t-teal">
          <Icon name="video" size={18} stroke={2} />
        </span>
        <span className="vc-title">
          Where the job stands now
          <em>
            From {vcPlural(snap.videos, "video")} checked
            {snap.from && day && snap.from !== day ? `, ${fmtDateShort(snap.from)} to ${fmtDateShort(day)}` : day ? `, ${fmtDateShort(day)}` : ""}. Each stage as its newest video shows it.
          </em>
        </span>
      </div>
      {brief.headline && (
        <p className="vc-head">
          <span className="vc-head-k">Newest video, {day ? fmtDateShort(day) : "undated"}:</span> {brief.headline}
        </p>
      )}
      {tracks && (
        <div className="vc-tracks">
          <div className="vc-tracks-h">
            By track, as of {day ? fmtDateShort(day) : "the newest video"}
            <em>A stage the newest video didn't show keeps the day it was last seen. A few days either way counts as on pace.</em>
          </div>
          {tracks.map((t) => (
            <div key={t.id} className={"vc-track v-" + t.v} data-track={t.id}>
              <span className="vc-track-n">{t.label}</span>
              <span className={"vc-pill t-" + VC_T[t.v][1]}>{t.v === "unseen" ? "Not seen yet" : t.v === "overdue" ? "Due, never seen" : VC_T[t.v][0]}</span>
              <span className="vc-track-l">{t.line}</span>
            </div>
          ))}
        </div>
      )}
      <div className="vc-three">
        {box("Needs attention", brief.attention, "b-warn", "Nothing.")}
        {box("Ask the contractor", brief.ask, "b-acc", "Nothing to ask.")}
      </div>
      {pay && (
        <div className="vc-pay" role="note">
          <b>Before paying:</b> marked done in the app, but the newest video of it shows work still going on: {pay.names}.
        </div>
      )}
      <div className="vc-more">
        <button style={btnGhost()} className="vc-more-btn" onClick={() => setDet(!det)} aria-expanded={det}>
          {det ? "Hide every stage" : "Show every stage"}
        </button>
        <button className="link-btn" onClick={() => onOpen(latest.id)}>
          Open the newest check
        </button>
      </div>
      {det && (
        <div className="vc-details">
          <div className="vc-rows">
            {shown.map(({ st, s, seen }) => (
              <div key={st.id} className="vc-row open" data-stage={st.id}>
                <div className="vc-row-top">
                  <span className="vc-stage">{st.label}</span>
                  <span className="vc-line">
                    {s && s.on ? `Video of ${fmtDateShort(s.on)}` : "Video"}: {VC_SEEN[seen] || "Not shown"}
                    {s && s.confidence === "low" && seen !== "not_shown" ? " (unsure)" : ""} · Schedule: {vcDueText(st, day)}
                  </span>
                </div>
                {s && s.evidence && seen !== "not_shown" && (
                  <div className="vc-det">
                    <div className="vc-ev">{s.evidence}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
          {quiet.length > 0 && <div className="vc-quiet">{vcPlural(quiet.length, "more stage")} not due yet and not started, as planned.</div>}
        </div>
      )}
    </section>
  );
}

function ProgressCheck({ photosUrl, mgmt, setMgmt, api, vc, connected, address, userEmail, addLog, onGo }) {
  const folderId = driveFolderId(photosUrl);
  const ph = usePhotos(connected ? folderId : "", api);
  const checks = Array.isArray(mgmt.videoChecks) ? mgmt.videoChecks : [];
  // v148: no week's report is open at first (the snapshot is on top); a tap opens one under its own week and scrolls
  // to it (it used to open below every week, out of sight, so "View the check" seemed to do nothing)
  const [open, setOpen] = useState("");
  const jump = useRef(false);
  const view = (id) => {
    jump.current = true;
    setOpen((o) => (o === id ? "" : id));
  };
  useEffect(() => {
    if (!jump.current || !open) return;
    jump.current = false;
    const el = typeof document !== "undefined" && document.querySelector(`[data-check="${open}"]`);
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [open]);
  const [err, setErr] = useState({}); // week → message
  const [starting, setStarting] = useState("");
  const [pick, setPick] = useState({}); // file id → ticked (untouched: ticked, up to VC_MAX a week)
  const videos = ph.list
    .filter(isVideo)
    .map((p) => ({ ...p, at: photoTaken(p) }))
    .sort((a, b) => b.at.localeCompare(a.at));
  // v126: the videos by work week (Sunday to Saturday), newest week first; a week's ticked videos are checked together
  const weeks = [];
  for (const p of videos) {
    const wk = vcWeek(p.at);
    let w = weeks.find((x) => x.wk === wk);
    if (!w) weeks.push((w = { wk, list: [] }));
    w.list.push(p);
  }
  const ticked = (w, p) => (p.id in pick ? pick[p.id] : w.list.indexOf(p) < VC_MAX);
  const idsOf = (c) => (Array.isArray(c.fileIds) && c.fileIds.length ? c.fileIds : [c.fileId]);
  const stages = vcStages(mgmt);
  // v127: n8n hands a report only to the one who started it, so a teammate's app doesn't ask for it (it used to be
  // told "not found" and mark the check as lost for both of them)
  const mine = (c) => !c.by || !userEmail || c.by.toLowerCase() === userEmail.toLowerCase();
  const running = checks.filter((c) => c.status === "running" && c.job && mine(c));
  // a check the app stopped waiting for may have finished since: asked about once, when the screen opens
  const late = checks.filter((c) => c.status === "failed" && c.job && mine(c));
  // job: change it only while it still waits for that job (a late "not found" never overwrites a report that arrived)
  const upd = (id, patch, job) => setMgmt((mm) => ({ ...mm, videoChecks: (mm.videoChecks || []).map((c) => (c.id === id && (job === undefined || c.job === job) ? { ...c, ...patch } : c)) }));
  // a running check is asked about every few seconds while this screen is open (n8n carries on either way)
  const runKey = running.map((c) => c.job).join(",");
  const lateKey = late.map((c) => c.job).join(",");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!runKey) return;
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [runKey]);
  useEffect(() => {
    if (!(runKey || lateKey) || !connected) return;
    let alive = true;
    let asking = false;
    const stepOf = {}; // the step last saved for each check, so an unchanged step isn't saved again
    const tick = async (once) => {
      if (asking) return; // the last round is still waiting for n8n
      asking = true;
      for (const c of once === true ? [...late, ...running] : running) {
        // n8n is always asked first, however long ago the check started: it may have finished while nobody was here
        if (!alive) return;
        const old = Date.now() - Date.parse(c.at || 0) > VC_LIMIT;
        try {
          const j = await vc.get(c.job);
          // a finished check is handed over once, so it's kept even if the screen was left while the answer was on its way
          if (j.status === "done") {
            upd(c.id, { status: "done", job: "", error: "", model: j.model || "", tokens: j.tokens || 0, result: j.result });
            if (!alive) return;
            setOpen(c.id);
            addLog &&
              addLog(
                vcN(c) > 1
                  ? `Progress check: Gemini checked ${vcN(c)} videos from the ${vcWeekLabel(vcWeekOf(c)).replace("Week", "week")} together against the Schedule`
                  : `Progress check: Gemini checked the video ${c.name} against the Schedule`
              );
          } else if (j.status === "failed") upd(c.id, { status: "failed", job: "", error: j.error || "video_failed" }, c.job);
          else if (!alive) return;
          else if (c.status === "failed") upd(c.id, { status: "running", step: j.step || "" }, c.job); // still at it after all
          else if (j.step && j.step !== (c.id in stepOf ? stepOf[c.id] : c.step)) {
            stepOf[c.id] = j.step;
            upd(c.id, { step: j.step }, c.job);
          }
        } catch (e) {
          if (!alive) return;
          if (e.code === "not_found") upd(c.id, { status: "failed", job: "", error: "gone" }, c.job);
          // n8n doesn't answer and it's been over an hour: stop waiting, but keep the job, to ask once more next time
          else if (old && c.status === "running") upd(c.id, { status: "failed", error: "timeout" }, c.job);
          // anything else (the connection, a sign-in): ask again next time
        }
      }
      asking = false;
    };
    const first = setTimeout(() => tick(true), (typeof window !== "undefined" && window.__vcPoll) || 1500);
    const id = setInterval(tick, (typeof window !== "undefined" && window.__vcPoll) || 6000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(id);
    };
  }, [runKey, connected]);
  const start = async (wk, sel) => {
    const key = "w:" + wk;
    setErr((e) => ({ ...e, [key]: "" }));
    if (!stages.length) return setErr((e) => ({ ...e, [key]: VC_ERR.bad_stages }));
    if (!sel.length) return;
    if (sel.length > VC_MAX) return setErr((e) => ({ ...e, [key]: VC_ERR.too_many }));
    setStarting(key);
    // oldest first, so Gemini's "Video 1" is the first one taken; the check is as of the last one
    const vids = sel
      .slice()
      .sort((a, b) => (a.at || "").localeCompare(b.at || ""))
      .map((p) => ({ fileId: p.id, name: p.name, videoDate: (p.at || "").slice(0, 10) }));
    const videoDate = vids.map((x) => x.videoDate).sort().pop() || "";
    const n = vids.length;
    try {
      // v144: the last earlier check's readings, so Gemini can say what moved since then
      const prev = checks.find((c) => c.status === "done" && vcWeekOf(c) !== wk && (c.videoDate || "") < videoDate && c.result && Array.isArray(c.result.stages));
      const last = prev ? { date: prev.videoDate, stages: prev.result.stages.map((x) => ({ stage_id: x.stage_id, seen: x.seen })) } : null;
      const j = await vc.start({ videos: vids.map(({ fileId, videoDate }) => ({ fileId, videoDate })), fileId: vids[0].fileId, address, videoDate, stages, ...(last ? { last } : {}) });
      const chk = {
        id: uid(),
        week: wk,
        fileIds: vids.map((x) => x.fileId),
        videos: vids,
        fileId: vids[0].fileId,
        name: n > 1 ? `${vcWeekLabel(wk)} · ${n} videos` : vids[0].name,
        videoDate,
        at: new Date().toISOString(),
        by: userEmail || "",
        status: "running",
        job: j.job,
        planned: stages,
      };
      setMgmt((mm) => ({ ...mm, videoChecks: [chk, ...(mm.videoChecks || []).filter((c) => !(vcWeekOf(c) === wk && c.status !== "done"))] }));
    } catch (e) {
      setErr((x) => ({ ...x, [key]: e.message || "The check didn't start." }));
    }
    setStarting("");
  };
  const remove = (id) => setMgmt((mm) => ({ ...mm, videoChecks: (mm.videoChecks || []).filter((c) => c.id !== id) }));
  const shown = checks.find((c) => c.id === open && c.status === "done");
  const lastOf = (wk) => checks.find((c) => vcWeekOf(c) === wk);
  return (
    <div className="vc">
      <ProjHead
        icon="video"
        tone="teal"
        title="Progress check"
        sub="On top, where the job stands from every video checked so far. Below, each week's video updates: Gemini watches them together and compares them with where the Schedule says the work should be."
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
          <VcSnapshot checks={checks} mgmt={mgmt} onOpen={view} />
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
            {weeks.map((w) => {
              const c = lastOf(w.wk);
              const who = c && !mine(c) ? c.by.split("@")[0] : "";
              // a teammate's check that nobody collected in over an hour doesn't hold the button
              const run = c && c.status === "running" && !(who && now - Date.parse(c.at || 0) > VC_LIMIT);
              const key = "w:" + w.wk;
              const busy = run || starting === key;
              const sel = w.list.filter((p) => ticked(w, p));
              const many = w.list.length > 1;
              const same = c && c.status === "done" && idsOf(c).slice().sort().join() === sel.map((p) => p.id).sort().join();
              const label = busy
                ? "Checking…"
                : same
                ? "Check again"
                : !many
                ? "Check against the Schedule"
                : sel.length === 1
                ? "Check this video"
                : sel.length
                ? `Check these ${sel.length} videos together`
                : "Tick a video to check";
              return (
                <div key={key} className="vc-week" data-week={w.wk}>
                  <div className="vc-week-h">
                    <span className="vc-vid-t">
                      <b>{vcWeekLabel(w.wk)}</b>
                      <em>
                        {many ? `${w.list.length} videos. Tick the ones to watch together; the check is as of the last one.` : "1 video"}
                        {c && c.status === "done" ? ` · Last checked ${fmtDate((c.at || "").slice(0, 10))}${vcN(c) > 1 ? `, ${vcN(c)} videos together` : ""}` : ""}
                      </em>
                      {run && <span className="vc-run">{vcRunText(c, now, who)}</span>}
                      {c && c.status === "failed" && <span className="tk-err">{vcErrText(c.error, vcN(c))}</span>}
                      {err[key] && <span className="tk-err">{err[key]}</span>}
                    </span>
                    <span className="vc-vid-a">
                      {c && c.status === "done" && (
                        <button style={btnGhost()} onClick={() => view(c.id)} aria-pressed={open === c.id}>
                          {open === c.id ? "Hide the check" : "View the check"}
                        </button>
                      )}
                      <button style={btnPrimary()} disabled={busy || !sel.length || !stages.length} onClick={() => start(w.wk, sel)}>
                        <Icon name="video" size={14} /> {label}
                      </button>
                    </span>
                  </div>
                  {w.list.map((p) => {
                    const on = ticked(w, p);
                    const full = !on && sel.length >= VC_MAX;
                    return (
                      <div key={p.id} className={"vc-vid" + (many && !on ? " off" : "")} data-video={p.id}>
                        {many && (
                          <input
                            type="checkbox"
                            className="vc-tick"
                            checked={on}
                            disabled={busy || full}
                            title={full ? `A check takes up to ${VC_MAX} videos` : ""}
                            onChange={(e) => setPick((x) => ({ ...x, [p.id]: e.target.checked }))}
                            aria-label={`Include ${p.name} in the check`}
                          />
                        )}
                        <span className="vc-thumb">
                          <MediaThumb p={p} api={api} size={200} />
                        </span>
                        <span className="vc-vid-t">
                          <b>{p.name}</b>
                          <em>
                            {p.at ? fmtDate(p.at.slice(0, 10)) : "Undated"}
                            {fmtDur(p.videoMediaMetadata && p.videoMediaMetadata.durationMillis) ? ` · ${fmtDur(p.videoMediaMetadata.durationMillis)}` : ""}
                          </em>
                        </span>
                      </div>
                    );
                  })}
                  {shown && vcWeekOf(shown) === w.wk && (
                    <div className="vc-inline">
                      <VcReport key={shown.id} chk={shown} mgmt={mgmt} onRemove={() => (remove(shown.id), setOpen(""))} />
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          {shown && !weeks.some((w) => w.wk === vcWeekOf(shown)) && <VcReport key={shown.id} chk={shown} mgmt={mgmt} onRemove={() => (remove(shown.id), setOpen(""))} />}
          {checks.filter((c) => c.status === "done" && c.id !== open).length > 0 && (
            <section className="dcard vc-older">
              <div className="dcard-h">Earlier checks</div>
              {checks
                .filter((c) => c.status === "done" && c.id !== open)
                .map((c) => (
                  <button key={c.id} className="vc-old" onClick={() => view(c.id)}>
                    <Icon name="video" size={14} /> {c.name} <em>{vcN(c) > 1 ? "as of" : "taken"} {c.videoDate ? fmtDate(c.videoDate) : "—"}</em>
                  </button>
                ))}
            </section>
          )}
        </React.Fragment>
      )}
    </div>
  );
}
