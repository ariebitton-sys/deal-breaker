// ---------- v147: Undo and Redo for every change in the app ----------
// One history for the whole app, kept while the app is open (a reload, or opening another deal, starts it fresh).
// A step is what changed in the open deal over one pause in editing, plus what the step did in Drive (files moved to
// the trash or uploaded), a team contact edit, or a change to another deal's tasks. Undo puts back only what that
// step changed: changes made since, by anyone, stay. The activity log is history and stays as it is.
// What went outside the app (a lien waiver sent for signature, a reminder, a waiver cancelled at the signing service,
// a signed waiver filed) can't be called back, so Undo stops there: the steps before it can't be undone.
const UndoCtx = React.createContext ? React.createContext(null) : null;
const UNDO_MAX = 100;
const UNDO_PAUSE = 900; // ms of no change that close a step (typing a number is one step, not one per key)

// a deal's state as the history compares it: who saved and when don't count, nor an amount the app works out
function undoKeyOf(s) {
  if (!s) return "";
  return JSON.stringify({ ...s, savedAt: undefined, savedBy: undefined, ...fundTyped(s) });
}
// the deal after taking one step back (from = the step's after, to = its before) or forward again (the other way),
// on top of what's there now. v157: kept = what was changed again since, by anyone: it stays as it is now (Undo used to
// wipe the other person's newer value)
function undoMerge(from, to, cur) {
  const kept = [];
  kept.undo = true;
  const [a, b] = fundCalm(from, to, cur);
  const data = syncMerge(from, a, b, [], kept);
  if (!data || !cur || !cur.mgmt || !data.mgmt) return { data, kept: [...kept] };
  return { data: { ...data, mgmt: { ...data.mgmt, log: cur.mgmt.log || [] } }, kept: kept.filter((c) => !(c.path[0] === "mgmt" && c.path[1] === "log") && !SYNC_SKIP[c.path[0]]) };
}
const undoApply = (from, to, cur) => undoMerge(from, to, cur).data;
// what stayed, in words: the fields' own names, and the records' (an expense, a task)
function undoKeptText(kept) {
  const name = (c) => {
    const k = c.path[0];
    if (CH_FIELDS[k]) return CH_FIELDS[k][0];
    const rec = [c.theirs, c.mine, c.base].find(syncObj);
    if (c.path.length > 1 && rec && chName(rec) !== "an item") return chName(rec);
    if (k === "actuals") return "an expense";
    if (k === "mgmt") return { checklists: "a task", contacts: "a contact", rehab: "the rehab schedule", docs: "a document", visit: "the walkthrough", lost: "the offer the seller took", compAfter: "the house after the rehab" }[c.path[1]] || CH_MGMT[c.path[1]] || "another detail";
    return CH_SECTIONS[k] || "another detail";
  };
  const l = [...new Set(kept.map(name))];
  return l.length > 2 ? `${l[0]} and ${l.length - 1} more` : l.join(" and ");
}
// a step in plain words, for the button's tip and the note after Undo
function undoLabel(before, after) {
  let ch = [];
  try {
    ch = dealChanges(before, after);
  } catch (e) {}
  if (!ch.length) return "";
  return ch.length === 1 ? ch[0].text : `${ch[0].text}, and ${ch.length - 1} more`;
}
// a list of records with ids (team contacts), or another deal's details: one step back or forward, on top of what's
// there now, with the same rule
function undoList(from, to, cur) {
  const kept = [];
  kept.undo = true;
  return syncMerge(from, to, cur || [], [], kept, false);
}
// v157: the lines an action wrote in the log, for the line that says it was undone (3 at most)
const undoLines = (before, after) => logLinesSince({ mgmt: before }, { mgmt: after }).filter((t) => !/^(Undone|Redone): /.test(t)).slice(0, 3);
const undoClip = (s, n = 90) => (String(s || "").length > n ? String(s).slice(0, n - 1) + "…" : String(s || ""));

// the two buttons in the top bar
function UndoButtons({ h }) {
  if (!h) return null;
  const uTip = h.wallLabel && !h.canUndo ? `Can't undo: ${undoClip(h.wallLabel)} (already sent, outside the app)` : h.canUndo ? `Undo: ${undoClip(h.undoLabel || "the last change")} (Ctrl+Z)` : "Nothing to undo";
  const rTip = h.canRedo ? `Redo: ${undoClip(h.redoLabel || "the change")} (Ctrl+Shift+Z)` : "Nothing to redo";
  return (
    <div className="tb-undo" role="group" aria-label="Undo and redo">
      <button className="tb-ur" onClick={h.undo} disabled={!h.canUndo || h.busy} title={uTip} aria-label={uTip} data-act="app-undo">
        <Icon name="undo" size={17} />
      </button>
      <button className="tb-ur" onClick={h.redo} disabled={!h.canRedo || h.busy} title={rTip} aria-label={rTip} data-act="app-redo">
        <Icon name="redo" size={17} />
      </button>
    </div>
  );
}
