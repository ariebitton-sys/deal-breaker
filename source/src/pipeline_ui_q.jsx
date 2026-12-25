// ---------- v90: the phone app ----------
// Deal Breaker installs from the browser as an app (manifest + service worker, see pwa/). On a phone it gets a
// bottom bar (Home, Projects, Add, Tasks, Contacts), the full menu in a drawer, and a quick Add sheet for what's
// done on site: an expense with its receipt photo, photos, a document.

// the service worker: only on the real site (https), never in tests or from a file
function registerServiceWorker() {
  try {
    if (typeof navigator === "undefined" || !navigator.serviceWorker || location.protocol !== "https:") return;
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  } catch (e) {}
}
registerServiceWorker();

// "Install app": Chrome offers it once the page qualifies; we keep its prompt for our own button
const isStandalone = () => {
  try {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  } catch (e) {
    return false;
  }
};
let installEvt = null;
const installSubs = new Set();
try {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvt = e;
    installSubs.forEach((f) => f(true));
  });
  window.addEventListener("appinstalled", () => {
    installEvt = null;
    installSubs.forEach((f) => f(false));
  });
} catch (e) {}
function useInstallPrompt() {
  const [can, setCan] = useState(!!installEvt);
  useEffect(() => {
    installSubs.add(setCan);
    return () => installSubs.delete(setCan);
  }, []);
  const install = async () => {
    if (!installEvt) return false;
    const e = installEvt;
    installEvt = null;
    setCan(false);
    e.prompt();
    try {
      const r = await e.userChoice;
      return r && r.outcome === "accepted";
    } catch (x) {
      return false;
    }
  };
  return { can: can && !isStandalone(), install };
}

// a phone photo is 3–8 MB: send a 2,000-pixel JPEG instead (receipts and site photos stay sharp, uploads fast)
async function shrinkImage(file, maxDim = 2000, quality = 0.85) {
  try {
    if (!file || !/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type || "") || file.size < 1200000 || typeof createImageBitmap !== "function") return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], (file.name || "photo").replace(/\.[a-z0-9]+$/i, "") + ".jpg", { type: "image/jpeg" });
  } catch (e) {
    return file;
  }
}
// ---------- v157: when a photo or a video was taken ----------
// Read from the file itself before it's made smaller: the smaller copy has none of the camera's details, so the Photo log
// filed it under the day it was uploaded. In order: the camera's own date in the photo, a date in the file's name
// (WhatsApp writes one there), a video's own date, and the day the file was saved. Local time, "2026-12-20T14:39".
const dayTime = (d) => (d && !isNaN(d) ? `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "");
function exifTaken(buf) {
  const b = new Uint8Array(buf);
  let at = -1;
  for (let i = 0; i < b.length - 20 && at < 0; i++)
    if (b[i] === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66 && !b[i + 4] && !b[i + 5] && ((b[i + 6] === 0x49 && b[i + 7] === 0x49 && b[i + 8] === 0x2a) || (b[i + 6] === 0x4d && b[i + 7] === 0x4d && b[i + 9] === 0x2a))) at = i + 6;
  if (at < 0) return "";
  const v = new DataView(buf);
  const le = b[at] === 0x49;
  const tags = (off) => {
    const o = {};
    if (!(off > 0) || at + off + 2 > b.length) return o;
    const n = v.getUint16(at + off, le);
    for (let i = 0; i < n; i++) {
      const p = at + off + 2 + i * 12;
      if (p + 12 > b.length) break;
      o[v.getUint16(p, le)] = v.getUint32(p + 8, le);
    }
    return o;
  };
  const text = (off) => (off > 0 && at + off + 19 <= b.length ? String.fromCharCode(...b.slice(at + off, at + off + 19)) : "");
  const first = tags(v.getUint32(at + 4, le));
  const more = first[0x8769] ? tags(first[0x8769]) : {};
  for (const off of [more[0x9003], more[0x9004], first[0x0132]]) {
    const m = text(off).match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/);
    if (m && phOk(m[1], m[2], m[3])) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  }
  return "";
}
function videoTaken(buf) {
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length - 20; i++) {
    if (b[i] !== 0x6d || b[i + 1] !== 0x76 || b[i + 2] !== 0x68 || b[i + 3] !== 0x64) continue; // "mvhd"
    const v = new DataView(buf);
    const sec = b[i + 4] === 1 ? v.getUint32(i + 8) * 4294967296 + v.getUint32(i + 12) : v.getUint32(i + 8);
    const d = new Date((sec - 2082844800) * 1000); // counted from 1904
    return sec > 0 && d.getFullYear() >= 2010 && d.getTime() < Date.now() + 86400000 ? dayTime(d) : "";
  }
  return "";
}
async function takenOf(file) {
  const vid = /^video\//.test((file && file.type) || "");
  const read = async (a, b) => {
    try {
      return await file.slice(a, b).arrayBuffer();
    } catch (e) {
      return null;
    }
  };
  if (!vid) {
    const head = await read(0, 524288);
    const x = head ? exifTaken(head) : "";
    if (x) return x;
  }
  const named = photoNameDate(file && file.name);
  if (named) return named;
  if (vid) {
    for (const [a, b] of [[0, 262144], [Math.max(0, file.size - 2097152), file.size]]) {
      const part = await read(a, b);
      const x = part ? videoTaken(part) : "";
      if (x) return x;
    }
  }
  return file && file.lastModified > 0 ? dayTime(new Date(file.lastModified)) : "";
}

// a file under a name that says what it is (camera photos come as image.jpg / IMG_1234.jpg)
const renamed = (file, base) => {
  const ext = ((file.name || "").match(/\.[a-z0-9]+$/i) || [file.type === "application/pdf" ? ".pdf" : ".jpg"])[0];
  const clean = String(base || "")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  try {
    return clean ? new File([file], clean + ext, { type: file.type }) : file;
  } catch (e) {
    return file;
  }
};
// a camera or gallery photo's own name says nothing (image.jpg, IMG_2041.jpg, PXL_…, 20261201_…): those get one that does
const cameraNamed = (f) => /^image\//.test((f && f.type) || "") && /^(image|img|photo|pxl|dsc|screenshot|\d{6,}|\d{8}_)/i.test((f && f.name) || "image");
// v157: files sent together that didn't all get there: how many did, which didn't and why, and a button that sends those
// again. It stays until it's closed (one line that the next message replaced said only the last thing that happened)
function UploadFail({ f, onRetry, onClose }) {
  if (!f || !f.bad.length) return null;
  const names = f.bad.map((x) => x.name);
  const why = [...new Set(f.bad.map((x) => x.err).filter(Boolean))];
  return (
    <div className="upf no-print" role="alert">
      <Icon name="alert" size={18} stroke={2} />
      <div>
        <b>
          {f.ok ? `${f.ok} of ${f.n} files uploaded` : f.n === 1 ? "The file wasn't uploaded" : `None of the ${f.n} files were uploaded`}
          {f.where ? ` to ${f.where}` : ""}
        </b>
        <span>
          Not uploaded: {names.slice(0, 4).join(", ")}
          {names.length > 4 ? ` and ${names.length - 4} more` : ""}
          {why.length === 1 ? `. ${why[0].charAt(0).toUpperCase() + why[0].slice(1)}` : ""}.
        </span>
      </div>
      <button className="ct-btn primary" onClick={onRetry}>
        Try again
      </button>
      <button className="upf-x" onClick={onClose} aria-label="Close" title="Close">
        <Icon name="x" size={15} />
      </button>
    </div>
  );
}
const QA_STAGE_ORDER = { rehab: 0, market: 1, contract: 2 };
// the app opened from one of its shortcuts (?go=expense | tasks | contacts): read once, then a clean address
const LAUNCH_GO = (() => {
  try {
    const q = new URLSearchParams(window.location.search);
    const g = q.get("go");
    if (g || q.has("source")) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.hash);
    return g;
  } catch (e) {
    return null;
  }
})();
// the Drive folder in a "photos folder" link
const driveFolderId = (url) => {
  const m = String(url || "").match(/\/folders\/([A-Za-z0-9_-]+)/) || String(url || "").match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : "";
};

// ---------- bottom bar ----------
const MOBILE_NAV = [
  ["overview", "Home", "home"],
  ["active", "Projects", "briefcase"],
  ["add", "Add", "plus"],
  ["tasks", "Tasks", "check"],
  ["contacts", "Contacts", "users"],
];
function MobileNav({ current, tasks, onGo, onAdd }) {
  return (
    <nav className="mnav no-print" aria-label="Phone navigation">
      {MOBILE_NAV.map(([k, l, ic]) =>
        k === "add" ? (
          <button key={k} className="mnav-add" onClick={onAdd} aria-label="Add an expense, photos or a document">
            <span className="mnav-add-ic">
              <Icon name="plus" size={24} stroke={2.4} />
            </span>
          </button>
        ) : (
          <button key={k} className={"mnav-i" + (current === k ? " on" : "")} onClick={() => onGo(k)} aria-current={current === k ? "page" : undefined}>
            <span className="mnav-ic">
              <Icon name={ic} size={21} stroke={current === k ? 2.2 : 1.8} />
              {k === "tasks" && tasks > 0 && <em className="mnav-n">{tasks > 99 ? "99+" : tasks}</em>}
            </span>
            <span className="mnav-l">{l}</span>
          </button>
        ),
      )}
    </nav>
  );
}

// ---------- the Add sheet ----------
// deals: the active projects ({ f, name, st }); deal: the open one if it's active ({ id, name, street, photosUrl, photosNote })
function QuickAddSheet({ open, start, deals, deal, connected, onConnect, onPickDeal, onAddExpense, dupOf, onUploadDocs, onUploadPhotos, onClose }) {
  const [step, setStep] = useState("menu"); // pick | menu | expense | photos | doc
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState("");
  const blank = () => ({ amount: "", cat: "Rehab / Construction", label: "", date: todayISO(), unpaid: false, files: [] });
  const [x, setX] = useState(blank);
  const [dup, setDup] = useState(null); // v153: the expense in the ledger that this one may be
  useEffect(() => setDup(null), [x.amount, x.date, x.label, step]);
  const [kind, setKind] = useState(QA_DOC_KINDS[0]);
  const camRef = useRef(null);
  const pickRef = useRef(null);
  const target = useRef("expense");
  useEffect(() => {
    if (!open) return;
    setBusy("");
    setDone("");
    setX(blank());
    setStep(!deal ? "pick" : start || "menu");
  }, [open]);
  useEffect(() => {
    if (open && deal && step === "pick") setStep(start || "menu");
  }, [deal && deal.id]);
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, busy]);
  const close = () => !busy && onClose();
  // Back does what the sheet's own arrow does: from a form to the choices (what was typed stays), and only then out
  useBackClose(!!open, () => (!busy && !done && ["expense", "photos", "doc"].includes(step) ? setStep("menu") : close()));
  if (!open) return null;
  const choose = (which, camera) => {
    target.current = which;
    const r = camera ? camRef.current : pickRef.current;
    if (r) {
      r.value = "";
      r.click();
    }
  };
  const gotFiles = async (list) => {
    const files = Array.from(list || []);
    if (!files.length) return;
    if (target.current === "expense") return setX((v) => ({ ...v, files: [...v.files, ...files] }));
    if (target.current === "photos") {
      setBusy(`Uploading ${files.length} photo${files.length === 1 ? "" : "s"}…`);
      const n = await onUploadPhotos(files);
      setBusy("");
      if (n) setDone(`${n} photo${n === 1 ? "" : "s"} added to ${deal.street}`);
      return;
    }
    setBusy(`Uploading ${files.length === 1 ? "the document" : files.length + " documents"}…`);
    const n = await onUploadDocs(files, kind);
    setBusy("");
    if (n) setDone(`${n === 1 ? "Document" : n + " documents"} added to ${deal.street}`);
  };
  const saveExpense = async (anyway) => {
    const amount = parseFloat(String(x.amount).replace(/[$,\s]/g, "")) || 0;
    if (!amount) return;
    const hit = anyway !== true && dupOf ? dupOf({ date: x.date || todayISO(), amount, label: x.label.trim() }) : null;
    if (hit) return setDup(hit);
    setBusy(x.files.length ? "Saving and uploading the receipt…" : "Saving…");
    const ok = await onAddExpense({ date: x.date || todayISO(), cat: x.cat, label: x.label.trim(), amount, ...(x.unpaid ? { unpaid: true } : {}) }, x.files);
    setBusy("");
    setDone(
      `${fmt(amount)} added to ${deal.street}'s expenses` +
        (!x.files.length ? "" : ok ? ", with the receipt" : ". The receipt didn't upload: attach it from the expense's line in Expenses"),
    );
    setX(blank());
  };
  const head =
    step === "pick" ? "Which project?" : step === "expense" ? "Add an expense" : step === "photos" ? "Add photos" : step === "doc" ? "Add a document" : "Add to the project";
  return (
    <div className="qa-wrap no-print" role="dialog" aria-modal="true" aria-label={head}>
      <div className="qa-scrim" onClick={close} />
      <div className="qa-sheet">
        <div className="qa-grab" />
        <div className="qa-h">
          {step !== "menu" && step !== "pick" && !done && (
            <button className="qa-back" onClick={() => setStep("menu")} aria-label="Back">
              <Icon name="back" size={18} />
            </button>
          )}
          <div className="qa-ht">
            <b>{head}</b>
            {deal && step !== "pick" && (
              <button className="qa-deal" onClick={() => !busy && setStep("pick")} disabled={!!busy}>
                {deal.street} <Icon name="down" size={13} />
              </button>
            )}
          </div>
          <button className="qa-x" onClick={close} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => gotFiles(e.target.files)} />
        <input ref={pickRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => gotFiles(e.target.files)} />
        {!connected ? (
          <div className="qa-body">
            <p className="qa-note">Connect Google to add to a project: everything is saved in the team's Drive.</p>
            <button className="qa-primary" onClick={onConnect}>
              Connect Google
            </button>
          </div>
        ) : done ? (
          <div className="qa-body qa-done">
            <span className="qa-done-ic">
              <Icon name="check" size={26} stroke={2.4} />
            </span>
            <p>{done}</p>
            <div className="qa-row2">
              <button className="qa-sec" onClick={() => (setDone(""), setStep("menu"))}>
                Add more
              </button>
              <button className="qa-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : step === "pick" ? (
          <div className="qa-body">
            {deals.length === 0 ? (
              <p className="qa-note">No active projects. Expenses, photos and documents go to deals under contract, in rehab or on the market.</p>
            ) : (
              <div className="qa-deals">
                {deals.map((d) => (
                  <button
                    key={d.f.id}
                    className={"qa-dealrow" + (deal && deal.id === d.f.id ? " on" : "")}
                    disabled={!!busy}
                    onClick={async () => {
                      if (deal && deal.id === d.f.id) return setStep(start || "menu");
                      setBusy("Opening the project…");
                      await onPickDeal(d.f);
                      setBusy("");
                    }}
                  >
                    <b>{d.name.split(",")[0]}</b>
                    <span>{d.name.split(",").slice(1).join(",").trim()}</span>
                    <em className={"qa-st st-" + d.st}>{STAGE_LABEL[d.st] || d.st}</em>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : step === "menu" ? (
          <div className="qa-body qa-tiles">
            <button className="qa-tile" onClick={() => setStep("expense")}>
              <span className="qa-tile-ic t1">
                <Icon name="receipt" size={24} />
              </span>
              <b>Expense</b>
              <span>Amount, category, receipt photo</span>
            </button>
            <button className="qa-tile" onClick={() => setStep("photos")}>
              <span className="qa-tile-ic t2">
                <Icon name="camera" size={24} />
              </span>
              <b>Photos</b>
              <span>To the project's photos folder</span>
            </button>
            <button className="qa-tile" onClick={() => setStep("doc")}>
              <span className="qa-tile-ic t3">
                <Icon name="file" size={24} />
              </span>
              <b>Document</b>
              <span>A contract, invoice or certificate</span>
            </button>
          </div>
        ) : step === "expense" ? (
          <div className="qa-body">
            <label className="qa-f qa-amt">
              <span>Amount</span>
              <input inputMode="decimal" placeholder="$0" value={x.amount} onChange={(e) => setX({ ...x, amount: e.target.value })} aria-label="Amount" autoFocus />
            </label>
            <label className="qa-f">
              <span>What for</span>
              <input placeholder="e.g. Home Depot: drywall and screws" value={x.label} onChange={(e) => setX({ ...x, label: e.target.value })} aria-label="Description" />
            </label>
            <div className="qa-row2">
              <label className="qa-f">
                <span>Category</span>
                <select value={x.cat} onChange={(e) => setX({ ...x, cat: e.target.value })} aria-label="Category">
                  {ACTUAL_CATS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="qa-f">
                <span>Date</span>
                <input type="date" value={x.date} onChange={(e) => setX({ ...x, date: e.target.value })} aria-label="Date" />
              </label>
            </div>
            <div className="seg qa-paid" role="group" aria-label="Paid">
              <button className={!x.unpaid ? "on" : ""} onClick={() => setX({ ...x, unpaid: false })}>
                Paid
              </button>
              <button className={x.unpaid ? "on" : ""} onClick={() => setX({ ...x, unpaid: true })}>
                Not paid yet
              </button>
            </div>
            <div className="qa-files">
              {x.files.map((f, i) => (
                <span key={i} className="qa-file">
                  <Icon name={/pdf/.test(f.type) ? "file" : "camera"} size={14} /> {f.name || "photo"}
                  <button onClick={() => setX({ ...x, files: x.files.filter((_, j) => j !== i) })} aria-label={`Remove ${f.name || "photo"}`}>
                    <Icon name="x" size={12} />
                  </button>
                </span>
              ))}
            </div>
            <div className="qa-row2">
              <button className="qa-sec" onClick={() => choose("expense", true)}>
                <Icon name="camera" size={17} /> Receipt photo
              </button>
              <button className="qa-sec" onClick={() => choose("expense", false)}>
                <Icon name="clip" size={17} /> From files
              </button>
            </div>
            {dup && !busy && <DupNote hit={dup} />}
            <button className="qa-primary" onClick={() => saveExpense(!!dup)} disabled={!!busy || !(parseFloat(String(x.amount).replace(/[$,\s]/g, "")) || 0)}>
              {busy || (dup ? "Add anyway" : (parseFloat(String(x.amount).replace(/[$,\s]/g, "")) || 0) || !x.label.trim() ? "Save expense" : "Enter the amount")}
            </button>
          </div>
        ) : step === "photos" ? (
          <div className="qa-body">
            <p className="qa-note">{deal.photosNote}</p>
            <div className="qa-row2">
              <button className="qa-primary" onClick={() => choose("photos", true)} disabled={!!busy}>
                <Icon name="camera" size={18} /> Take a photo
              </button>
              <button className="qa-sec" onClick={() => choose("photos", false)} disabled={!!busy}>
                <Icon name="folder" size={17} /> From the gallery
              </button>
            </div>
            {busy && <p className="qa-busy">{busy}</p>}
          </div>
        ) : (
          <div className="qa-body">
            <label className="qa-f">
              <span>Type</span>
              <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Document type">
                {QA_DOC_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <div className="qa-row2">
              <button className="qa-primary" onClick={() => choose("doc", true)} disabled={!!busy}>
                <Icon name="camera" size={18} /> Scan with camera
              </button>
              <button className="qa-sec" onClick={() => choose("doc", false)} disabled={!!busy}>
                <Icon name="clip" size={17} /> From files
              </button>
            </div>
            {busy && <p className="qa-busy">{busy}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
// the Documents types (the purchase / sale closing names are the ones the deal list's Docs column looks for)
const QA_DOC_KINDS = ["Invoice", "Contractor agreement", "Scope of work", "Permit", "Insurance certificate", "Inspection report", "Purchase closing statement", "Sale closing statement", "Other"];
const STAGE_LABEL = { contract: "Under contract", rehab: "Rehab", market: "On market" };

// ---------- Call and Text ----------
// a US number saved without its country code ("(216) 555-0134") is dialed as +1, so a phone abroad (an Israeli SIM
// next to a US line) still reaches it; numbers that already carry a + stay as they are
// v157: a US number never starts with 0: that's an Israeli one ("054-123-4567"), dialed as +972. 972 is also Dallas, so
// it's Israel only in a number longer than a US one
const telNumber = (phone) => {
  const raw = String(phone || "").trim();
  if (!raw) return "";
  const d = raw.replace(/[^\d]/g, "");
  if (/^\+/.test(raw)) return "+" + d.replace(/^9720/, "972");
  if (/^00/.test(d)) return "+" + d.slice(2);
  if (/^0/.test(d)) return d.length === 9 || d.length === 10 ? "+972" + d.slice(1) : d;
  if (/^972/.test(d) && d.length > 10) return "+" + d.replace(/^9720/, "972");
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d[0] === "1") return "+" + d;
  return d;
};
const telHref = (phone) => "tel:" + telNumber(phone);
const smsHref = (phone) => "sms:" + telNumber(phone);
// v156: an email that needs two lines breaks after its @, not inside "gmail.com"
function SoftEmail({ v }) {
  const at = String(v || "").indexOf("@") + 1;
  return (
    <span className="soft-em">
      {at ? v.slice(0, at) : v}
      {at ? <wbr /> : null}
      {at ? v.slice(at) : null}
    </span>
  );
}
// big Call / Text buttons for a thumb (shown on phones; the number itself stays a link everywhere)
function PhoneActions({ phone, who }) {
  if (!telNumber(phone)) return null;
  return (
    <span className="ph-acts">
      <a className="ph-btn call" href={telHref(phone)} aria-label={`Call ${who || phone}`}>
        <Icon name="phone" size={16} /> Call
      </a>
      <a className="ph-btn text" href={smsHref(phone)} aria-label={`Text ${who || phone}`}>
        <Icon name="chat" size={16} /> Text
      </a>
    </span>
  );
}
