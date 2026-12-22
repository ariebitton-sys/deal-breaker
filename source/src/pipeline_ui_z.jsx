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

// a deal's state as the history compares it: who saved and when don't count, nor an investor amount the app works out
function undoKeyOf(s) {
  if (!s) return "";
  return JSON.stringify({ ...s, savedAt: undefined, savedBy: undefined, investorAmount: s.investorAuto ? null : s.investorAmount });
}
// the deal after taking one step back (from = the step's after, to = its before) or forward again (the other way),
// on top of what's there now
function undoApply(from, to, cur) {
  const { data } = mergeDeal(from, to, cur);
  if (!data || !cur || !cur.mgmt || !data.mgmt) return data;
  return { ...data, mgmt: { ...data.mgmt, log: cur.mgmt.log || [] } };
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
// a list of records with ids (team contacts): one step back or forward, on top of the list as it is now
function undoList(from, to, cur) {
  return syncMerge(from, to, cur || [], [], [], false);
}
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
