// ============================================================================
// v50 — Expenses & Documents: one document-centric ledger with a live budget rail.
// Merges the old Expenses, Budget vs actual and Documents tabs.
// ============================================================================

const catShort = (c) => (c === "Rehab / Construction" ? "Rehab" : c);
const isEmdEntry = (a) => a.tag === "emd" || (a.cat === "Acquisition" && !a.tag && STMT_DEPOSIT_RE.test(a.label || ""));
const amtOf = (a) => parseFloat(a.amount) || 0;
// v153: the project manager's fee has a line of its own beside Services (they shared one, so an electric bill logged
// under Services read as part of the fee)
const PM_CAT = "Project manager";
const catOf = (a) => (a.tag === "pm_fee" ? PM_CAT : a.cat);
const LEDGER_CATS = [...ACTUAL_CATS.slice(0, ACTUAL_CATS.indexOf("Services")), PM_CAT, ...ACTUAL_CATS.slice(ACTUAL_CATS.indexOf("Services"))];

// ---------- v153: is this expense in the ledger already? ----------
// The same file attached to one; the same invoice number (from the same vendor, or for the same amount); the same amount
// from the same vendor within 10 days; or just the same amount within 3 days. Two invoices with different numbers are
// two invoices. It only asks: "Add anyway" is always there. Returns { a, why } or null.
const invKey = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/^(invoice|inv|number|num|no)+(?=\d)/, "")
    .replace(/^0+(?=\d)/, "");
const vendorOf = (a) => ctCo(a.vendor || (a.payee && (a.payee.company || a.payee.name)) || "");
function dupEntry(actuals, e, file) {
  const list = (actuals || []).filter((a) => a && Math.abs(amtOf(a)) > 0.004 && !SALE_TAGS.includes(a.tag));
  if (file) {
    const a = list.find((x) => (x.files || []).some((f) => (file.id && f.driveFileId === file.id) || (!!file.name && f.name === file.name && num(file.size) > 0 && num(f.size) === num(file.size))));
    if (a) return { a, why: "The same file is attached to it" };
  }
  const amt = Math.round(num(e.amount) * 100),
    inv = invKey(e.inv),
    who = vendorOf(e);
  const sameAmt = (a) => Math.round(amtOf(a) * 100) === amt;
  const sameWho = (a) => who.length > 2 && (vendorOf(a) ? vendorOf(a) === who : ctCo(ctNorm(a.label)).includes(who));
  const apart = (a) => (a.date && e.date ? Math.abs(daysBetween(a.date, e.date)) : null);
  const days = (n) => (n === 0 ? "on the same day" : `${n} day${n === 1 ? "" : "s"} apart`);
  if (inv.length > 1) {
    const a = list.find((x) => invKey(x.inv) === inv && (sameWho(x) || sameAmt(x)));
    if (a) return { a, why: `It has the same invoice number, ${String(e.inv).trim()}` };
  }
  if (!amt) return null;
  const otherInv = (a) => inv && invKey(a.inv) && invKey(a.inv) !== inv;
  const near = (n, f) =>
    list
      .filter((a) => sameAmt(a) && !otherInv(a) && apart(a) != null && apart(a) <= n && f(a))
      .sort((x, y) => apart(x) - apart(y))[0];
  let a = near(10, sameWho);
  if (a) return { a, why: `The same amount from the same vendor, ${days(apart(a))}` };
  a = near(3, (x) => !(who && vendorOf(x)));
  return a ? { a, why: `The same amount, ${days(apart(a))}` } : null;
}
// the question, wherever an expense is added
function DupNote({ hit, children }) {
  return (
    <div className="dup-note" role="alert">
      <b>Is it in the ledger already?</b>
      <LwEntryLine a={hit.a} />
      <span>
        {hit.why}
        {hit.a.unpaid ? ", and it isn't paid yet" : ""}.
      </span>
      {children && <div className="dup-acts">{children}</div>}
    </div>
  );
}

// ---------- what a dropped file most likely is ----------
const DOC_KINDS = [
  ["buy", "Purchase HUD-1", "closing statement of the purchase"],
  ["sell", "Sale HUD-1", "closing statement of the sale"],
  ["sow", "Scope of work", "contractor bid or SOW"],
  ["invoice", "Invoice or receipt", "logged as one expense"],
  ["contract", "Contractor agreement", "its payment schedule goes to Lien waivers"],
];
// the contractor agreement only means something once Lien waivers can be used (from Under contract on)
const docKindsFor = (stage) => DOC_KINDS.filter(([k]) => k !== "contract" || LW_STAGES.includes(stage));
function guessDocKind(name, stage) {
  const n = String(name || "").toLowerCase();
  if (LW_STAGES.includes(stage) && /((contractor|construction|rehab|renovation|remodel|subcontract)[\s_-]*(agreement|contract)|(draw|payment)[\s_-]*schedule)/.test(n)) return "contract";
  if (/(^|[^a-z])(sow|scope|bid|proposal|estimate)([^a-z]|$)/.test(n)) return "sow";
  if (/(invoice|receipt|(^|[^a-z])inv[\s_-]?\d|(^|[^a-z])bill([^a-z]|$)|(^|[^a-z])draw([^a-z]|$))/.test(n)) return "invoice";
  if (/(hud|alta|settlement|closing|(^|[^a-z])cd([^a-z]|$)|statement)/.test(n)) return /(sale|sold|seller|sell)/.test(n) || ["market", "sold"].includes(stage) ? "sell" : "buy";
  if (stage === "rehab") return "invoice";
  return ["market", "sold"].includes(stage) ? "sell" : "buy";
}

// ---------- the documents behind the ledger ----------
const anSide = (a) => (a.review && a.review.side) || a.side;
function docSources(mgmt) {
  const an = mgmt.analyses || [];
  const latest = (pred) =>
    an
      .filter(pred)
      .sort((x, y) => String(y.appliedAt || y.date || "").localeCompare(String(x.appliedAt || x.date || "")))[0] || null;
  const sows = an.filter((a) => a.kind === "sow" && a.appliedAt);
  return {
    buy: latest((a) => a.kind === "closing" && anSide(a) === "buy" && a.appliedAt),
    sell: latest((a) => a.kind === "closing" && anSide(a) === "sell" && a.appliedAt),
    sow: latest((a) => a.kind === "sow" && a.appliedAt),
    sowCount: sows.length,
  };
}
function entrySource(a, src, msById) {
  const t = a.tag || "";
  if (t === "stmt_buy" || t === STMT_CREDIT_TAG || (t === "purchase_price" && src.buy))
    return { kind: "hud", side: "buy", label: "HUD-1", title: "From the purchase closing statement", an: src.buy };
  if (t === "stmt_sell") return { kind: "hud", side: "sell", label: "HUD-1", title: "From the sale closing statement", an: src.sell };
  if (t === "invoice") return { kind: "invoice", label: "Invoice", title: "Read from an invoice" };
  const ms = /^ms:/.test(a.bl || "") ? msById[a.bl.slice(3)] : null;
  if (ms && ms.src === "sow") return { kind: "sow", label: "SOW", title: `SOW line: ${ms.label}`, an: src.sow };
  if (SALE_TAGS.includes(t))
    return { kind: "calc", label: "Calc", title: "Worked out from the deal's financing when it sold" };
  const n = (a.files || []).length;
  if (n) return { kind: "file", label: n > 1 ? `${n} files` : "File", title: "Attached file" };
  return { kind: "manual", label: "Manual", title: "Entered by hand. Click to attach a receipt" };
}

// ---------- a crisp title and one line of detail, from the stored label ----------
const LEDGER_TITLES = {
  "Closing costs from the purchase statement": "Purchase closing costs",
  "Closing costs from the sale statement": "Sale closing costs",
  "Prorations and adjustments from the statement": "Prorations & adjustments",
  "Lender fees and interest from the statement": "Lender fees & interest",
  "From the statement": "Statement items",
};
// "Title (detail)" → ["Title", "detail"]; only a balanced group at the very end counts
const splitParen = (s) => {
  if (!s.endsWith(")")) return null;
  let depth = 0;
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === ")") depth++;
    else if (s[i] === "(") {
      depth--;
      if (depth === 0) {
        const head = s.slice(0, i).trim();
        return head ? [head, s.slice(i + 1, -1).trim()] : null;
      }
    }
  }
  return null;
};
function entryTitle(a) {
  const raw = String(a.label || "").trim();
  if (!raw) return { title: "Untitled expense", detail: "" };
  const p = splitParen(raw);
  if (a.tag === STMT_CREDIT_TAG) return { title: a.cat === "Holding" ? "Seller property tax credit" : "Seller credit at closing", detail: p ? p[1] : "" };
  if (a.tag === "purchase_price") {
    const rest = raw.replace(/^Purchase price\s*,?\s*/i, "");
    return { title: "Purchase price", detail: /^\$?[\d,]+(\.\d+)?$/.test(rest) ? "" : rest }; // a bare amount repeats the amount column
  }
  if (isEmdEntry(a)) return { title: "Earnest money deposit", detail: /^(earnest money( deposit)?|emd)$/i.test(raw) ? "" : raw };
  if (p) {
    const head = LEDGER_TITLES[p[0]] || p[0];
    return { title: head, detail: /^\d+ items$/.test(p[1]) ? "" : p[1] };
  }
  return { title: LEDGER_TITLES[raw] || raw, detail: "" };
}
// Inside the purchase group the price entry is the part paid at closing.
const kidTitle = (a) => (a.tag === "purchase_price" ? "Balance paid at closing" : entryTitle(a).title);
// The purchase reads as one row: the EMD paid earlier + the balance paid at closing.
function ledgerRows(list) {
  const pp = list.filter((a) => a.tag === "purchase_price");
  const emd = list.filter(isEmdEntry);
  const ids = pp.length && emd.length ? new Set([...pp, ...emd].map((a) => a.id)) : null;
  const rows = [];
  let placed = false;
  list.forEach((a) => {
    if (ids && ids.has(a.id)) {
      if (placed) return;
      placed = true;
      const kids = list.filter((x) => ids.has(x.id));
      rows.push({ group: true, id: "grp-purchase", kids, amount: kids.reduce((t, x) => t + amtOf(x), 0), date: kids.map((x) => x.date || "").sort().pop() });
      return;
    }
    rows.push({ entry: a });
  });
  return rows;
}
// Budget per ledger category: the original underwriting when there is one, else the current one; the rehab and the
// project manager follow the forecast once one is saved. src says where a budget is from (v151: the forecast's used to
// sit under a heading that called it the original plan), was is the plan's when the forecast replaced it.
function budgetCats(P, actuals, fc) {
  const src = fc ? `the forecast${fc.name ? ` (${fc.name})` : ""}` : "";
  return [
    ["Acquisition", (P.purchase || 0) + (P.totalBuying || 0), "purchase price and buying costs"],
    ["Rehab / Construction", fc ? num(fc.rehab) : P.repair || 0, "rehab estimate", src, P.repair || 0],
    ["Financing", P.totalFinancing || 0, "interest, points, investor return"],
    ["Holding", P.totalHolding || 0, "taxes, insurance, utilities"],
    ["Selling", P.totalSelling || 0, "commission, title, transfer"],
    [PM_CAT, fc ? num(fc.pm) : P.pmFee || 0, "the project manager's fee", src, P.pmFee || 0],
    ["Services", 0, "not budgeted"],
    ["Other", 0, "not budgeted"],
  ].map(([cat, budget, note, from, was]) => {
    const actual = (actuals || []).filter((a) => catOf(a) === cat).reduce((t, a) => t + amtOf(a), 0);
    return { cat, budget, note, src: from || "", was: from && Math.abs(budget - was) >= 1 ? was : null, actual, projected: Math.max(actual, budget) };
  });
}
const overTone = (actual, budget) => (budget > 0 && actual > budget ? (actual > budget * 1.1 ? "red" : "amber") : null);

// ---------- pieces ----------
function SourcePill({ src, onClick }) {
  return (
    <button className={"src-pill src-" + src.kind} onClick={onClick} title={src.title}>
      {src.kind === "manual" ? <Icon name="clip" size={12} /> : <Icon name="file" size={12} />}
      {src.label}
    </button>
  );
}
function DocTypeChooser({ name, guess, onPick, onCancel, stage }) {
  return (
    <div className="xd-choose" role="dialog" aria-label="What is this document?">
      <span className="xd-choose-k">
        Read <b>{name}</b> as
      </span>
      <div className="xd-choose-opts">
        {docKindsFor(stage).map(([k, l, sub]) => (
          <button key={k} className={"xd-choose-opt" + (k === guess ? " on" : "")} onClick={() => onPick(k)} title={sub}>
            {l}
            {k === guess && <em>suggested</em>}
          </button>
        ))}
      </div>
      <button className="link-btn xd-choose-x" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
function DocDropzone({ stage, src, analysesCount, onRead, onOpenSource, onShowDocs, phone }) {
  const [drag, setDrag] = useState(false);
  const [pending, setPending] = useState(null); // { file, guess }
  const fileRef = useRef(null);
  const take = (f) => f && setPending({ file: f, guess: guessDocKind(f.name, stage) });
  const pick = (k) => {
    const f = pending.file;
    setPending(null);
    onRead(k, { kind: "local", file: f, name: f.name, size: f.size, mimeType: f.type });
  };
  const chip = (have, okLabel, addLabel, onOk, onAdd) =>
    have ? (
      <button className="xd-chip ok" onClick={onOk} title="Open the document and the lines it produced">
        <Icon name="check" size={13} stroke={2.4} /> {okLabel}
      </button>
    ) : (
      <button className="xd-chip add" onClick={onAdd}>
        <Icon name="plus" size={13} stroke={2.2} /> {addLabel}
      </button>
    );
  return (
    <section
      className={"xd-drop no-print" + (drag ? " drag" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        take(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
      }}
    >
      <div className="xd-drop-main">
        <span className="xd-drop-ic">
          <Icon name="download" size={18} />
        </span>
        <div className="xd-drop-txt">
          <b>{phone ? "Choose a HUD-1, a SOW or an invoice" : "Or drop a HUD-1, a SOW or an invoice here"}</b>
          <span>
            Claude reads it and you approve each line. PDF or photo.{" "}
            <button className="link-btn" onClick={() => fileRef.current && fileRef.current.click()}>
              Browse files
            </button>
          </span>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept={AI_ACCEPT}
          style={{ display: "none" }}
          aria-label="Choose a document to read"
          onChange={(e) => {
            take(e.target.files && e.target.files[0]);
            e.target.value = "";
          }}
        />
      </div>
      <div className="xd-chips">
        {chip(!!src.buy, "HUD-1 Purchase", "Add Purchase HUD", () => onOpenSource("buy"), () => onRead("buy"))}
        {chip(!!src.sow, `SOW v${src.sowCount}`, "Add SOW", () => onOpenSource("sow"), () => onRead("sow"))}
        {chip(!!src.sell, "HUD-1 Sale", "Add Sale HUD", () => onOpenSource("sell"), () => onRead("sell"))}
        <button className="xd-chip add" onClick={() => onRead("invoice")}>
          <Icon name="plus" size={13} stroke={2.2} /> Add invoice
        </button>
        {analysesCount > 0 && (
          <button className="xd-chip-link" onClick={onShowDocs}>
            {analysesCount} saved {analysesCount === 1 ? "analysis" : "analyses"}
          </button>
        )}
      </div>
      {pending && <DocTypeChooser name={pending.file.name} guess={pending.guess} onPick={pick} onCancel={() => setPending(null)} stage={stage} />}
    </section>
  );
}

// ---------- v123: an attached file shown with the app's own Google sign-in ----------
// Drive's viewer in a frame (drive.google.com/file/d/…/preview) needs Google's cookies inside this site; phone
// browsers block them and Drive answered "401. That's an error" (Ofer, Dec 2026, though the file was shared with
// him). The file is read through the Drive API with the app's sign-in instead (docView.load in app.jsx): a PDF
// (and a Google Doc, Sheet or Slides, as a PDF) is drawn page by page with PDF.js, a photo is shown as it is, and
// anything else shows Drive's picture of it with a button to open it in Drive.
const PDFJS_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const DDV_MAX_PAGES = 40;
let pdfJsP = null;
function loadPdfJs() {
  const ready = (lib) => {
    if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    return lib;
  };
  if (window.pdfjsLib) return Promise.resolve(ready(window.pdfjsLib));
  if (!pdfJsP)
    pdfJsP = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = PDFJS_URL;
      s.onload = () => (window.pdfjsLib ? res(ready(window.pdfjsLib)) : rej(new Error("the PDF viewer didn't load")));
      s.onerror = () => rej(new Error("the PDF viewer didn't load"));
      document.head.appendChild(s);
    }).catch((e) => {
      pdfJsP = null;
      throw e;
    });
  return pdfJsP;
}
// what docView.load gave for a file, kept for the last dozen files (switching between files doesn't read them again)
const ddvCache = new Map();
function ddvLoad(f) {
  const k = f.driveFileId;
  if (!ddvCache.has(k)) {
    if (!docView.load) return Promise.reject(new Error("Connect Google Drive to see the file."));
    ddvCache.set(
      k,
      docView.load(f).catch((e) => {
        ddvCache.delete(k);
        throw e;
      }),
    );
    if (ddvCache.size > 12) ddvCache.delete(ddvCache.keys().next().value);
  }
  return ddvCache.get(k);
}
function ddvError(e) {
  const st = e && e.status;
  if (st === 404 || st === 403) return "Google Drive didn't open this file for your Google account. It may have been deleted, or it isn't shared with you.";
  const m = String((e && e.message) || "");
  if (/PDF viewer/.test(m)) return "The PDF viewer didn't load. Check the connection and try again.";
  if (/sign-in|Connect Google/i.test(m)) return m;
  if (e && e.name === "InvalidPDFException") return "This PDF looks damaged, so it can't be shown here.";
  return "The file couldn't be shown" + (m ? ` (${m})` : "") + ".";
}
function DriveDocView({ f }) {
  const [st, setSt] = useState({ s: "load" });
  const [again, setAgain] = useState(0);
  const pagesRef = useRef(null);
  const id = f.driveFileId;
  const openUrl = `https://drive.google.com/file/d/${id}/view`;
  useEffect(() => {
    let alive = true;
    let pdf = null;
    const holder = pagesRef.current;
    if (holder) holder.innerHTML = "";
    setSt({ s: "load" });
    (async () => {
      try {
        const r = await ddvLoad(f);
        if (!alive) return;
        if (r.kind === "img") {
          if (!r.url) r.url = URL.createObjectURL(new Blob([r.data], { type: r.mime }));
          return setSt({ s: "img", url: r.url });
        }
        if (r.kind !== "pdf") return setSt({ s: "other", thumb: r.thumb });
        const lib = await loadPdfJs();
        if (!alive) return;
        // a copy: PDF.js hands its bytes to its worker, and the cached ones are needed next time
        pdf = await lib.getDocument({ data: new Uint8Array(r.data.slice(0)), isEvalSupported: false }).promise;
        if (!alive) return;
        const shown = Math.min(pdf.numPages, DDV_MAX_PAGES);
        setSt({ s: "pdf", pages: pdf.numPages, shown });
        // sharp on the screen with a little room to zoom in on a receipt's small print
        const sharp = Math.min(window.devicePixelRatio || 1, 2) * 1.25;
        // phones refuse very big canvases, and many pages add up: 12 million pixels a page at most, 80 million in all
        const maxArea = Math.min(12e6, 8e7 / shown);
        for (let i = 1; i <= shown; i++) {
          const page = await pdf.getPage(i);
          if (!alive || !holder) return;
          const one = page.getViewport({ scale: 1 });
          // the pages box is hidden while it's empty, so the width is the viewer's, less its padding
          const box = holder.parentNode;
          const cssW = Math.max(240, ((box && box.clientWidth) || 660) - 20);
          let scale = (cssW / one.width) * sharp;
          const area = one.width * one.height * scale * scale;
          if (area > maxArea) scale *= Math.sqrt(maxArea / area);
          const vp = page.getViewport({ scale });
          const c = document.createElement("canvas");
          c.width = Math.floor(vp.width);
          c.height = Math.floor(vp.height);
          c.className = "ddv-page";
          c.setAttribute("aria-label", `Page ${i} of ${pdf.numPages}`);
          holder.appendChild(c);
          const ctx = c.getContext && c.getContext("2d");
          if (ctx) await page.render({ canvasContext: ctx, viewport: vp }).promise;
        }
      } catch (e) {
        if (alive) setSt({ s: "err", msg: ddvError(e) });
      }
    })();
    return () => {
      alive = false;
      if (pdf && pdf.destroy) pdf.destroy();
    };
  }, [id, again]);
  const openBtn = (
    <a className="ddv-btn" href={openUrl} target="_blank" rel="noopener noreferrer">
      Open in Drive <Icon name="link" size={13} />
    </a>
  );
  return (
    <div className={"ddv is-" + st.s} aria-busy={st.s === "load"}>
      {st.s === "load" && <div className="ddv-msg">Loading the file…</div>}
      {st.s === "err" && (
        <div className="ddv-msg">
          <Icon name="file" size={22} />
          <p>{st.msg}</p>
          <div className="ddv-acts">
            <button className="ddv-btn" onClick={() => setAgain((n) => n + 1)}>
              Try again
            </button>
            {openBtn}
          </div>
        </div>
      )}
      {st.s === "img" && <img className="ddv-img" src={st.url} alt={f.name || "Attached file"} />}
      {st.s === "other" && (
        <div className="ddv-msg">
          {st.thumb && <img className="ddv-thumb" src={st.thumb} alt={f.name || "Attached file"} referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} />}
          <p>This kind of file opens in Google Drive.</p>
          <div className="ddv-acts">{openBtn}</div>
        </div>
      )}
      <div className="ddv-pages" ref={pagesRef} />
      {st.s === "pdf" && st.pages > st.shown && (
        <div className="ddv-more">
          Showing the first {st.shown} of {st.pages} pages. {openBtn}
        </div>
      )}
    </div>
  );
}

// ---------- slide-over: the document next to the lines it produced ----------
function DocViewer({ view, onClose, onOpenAnalysis, entryTools }) {
  useBackClose(true, onClose);
  const [fi, setFi] = useState(0);
  const [link, setLink] = useState(null); // { url, name } while adding a link
  const fileRef = useRef(null);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  const files = view.files || [];
  const f = files[Math.min(fi, Math.max(0, files.length - 1))] || null;
  const preview = !!(f && f.type === "drive_file" && f.driveFileId);
  const openUrl = f ? (f.type === "link" ? f.url : `https://drive.google.com/file/d/${f.driveFileId}/view`) : null;
  const total = (view.lines || []).reduce((t, l) => t + (Number(l.amount) || 0), 0);
  const entry = view.entry;
  return (
    <div className="dv-back no-print" onClick={onClose}>
      <aside className="dv" role="dialog" aria-label={view.title} onClick={(e) => e.stopPropagation()}>
        <header className="dv-h">
          <div className="dv-h-txt">
            <span className="dv-k">{view.kicker}</span>
            <h3>{view.title}</h3>
            {view.sub && <span className="dv-sub">{view.sub}</span>}
          </div>
          {openUrl && (
            <a className="dv-open" href={openUrl} target="_blank" rel="noopener noreferrer">
              Open in new tab <Icon name="link" size={13} />
            </a>
          )}
          <button className="dv-x" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="dv-body">
          <div className="dv-doc">
            {files.length > 1 && (
              <div className="dv-files">
                {files.map((x, i) => (
                  <button key={i} className={i === fi ? "on" : ""} onClick={() => setFi(i)}>
                    {x.name || "File " + (i + 1)}
                  </button>
                ))}
              </div>
            )}
            {preview ? (
              <DriveDocView key={f.driveFileId} f={f} />
            ) : f ? (
              <div className="dv-empty">
                <Icon name="link" size={22} />
                <p>{f.name || f.url}</p>
                <a className="dv-open" href={openUrl} target="_blank" rel="noopener noreferrer">
                  Open the link
                </a>
              </div>
            ) : (
              <div className="dv-empty">
                <Icon name="file" size={22} />
                <p>{view.noDoc || "No document is kept with this entry yet."}</p>
              </div>
            )}
          </div>
          <div className="dv-side">
            <div className="dv-side-h">
              <span>{view.linesTitle || "Extracted line items"}</span>
              <em>{(view.lines || []).length}</em>
            </div>
            <div className="dv-lines">
              {(view.lines || []).length === 0 && <div className="dv-none">Nothing in the ledger came from this document.</div>}
              {(view.lines || []).map((l, i) => (
                <div key={i} className="dv-line">
                  <div>
                    <b>{l.label}</b>
                    {l.meta && <span>{l.meta}</span>}
                  </div>
                  <em className={l.amount < 0 ? "pos" : ""}>{l.amountText || (l.amount < 0 ? "−" + fmt2(-l.amount) : fmt2(l.amount))}</em>
                </div>
              ))}
            </div>
            {(view.lines || []).length > 1 && (
              <div className="dv-total">
                <span>Total</span>
                <b>{fmt2(total)}</b>
              </div>
            )}
            {entry && entryTools && (
              <div className="dv-attach">
                <div className="dv-side-h">
                  <span>Files on this entry</span>
                  <em>{(entry.files || []).length}</em>
                </div>
                {(entry.files || []).map((x, i) => (
                  <div key={i} className="dv-att-row">
                    <Icon name={x.type === "link" ? "link" : "file"} size={14} />
                    <button className="link-btn" onClick={() => setFi(i)}>
                      {x.name}
                    </button>
                    <button className="dv-att-x" onClick={() => entryTools.remove(entry.id, x)} title="Remove from this entry" aria-label="Remove file">
                      <Icon name="x" size={13} />
                    </button>
                  </div>
                ))}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,.pdf"
                  multiple
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const fl = Array.from(e.target.files || []);
                    if (fl.length) entryTools.upload(entry.id, fl);
                    e.target.value = "";
                  }}
                />
                {link ? (
                  <div className="dv-link-form">
                    <input autoFocus placeholder="Google Drive / Docs URL" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
                    <input
                      placeholder="Label (optional)"
                      value={link.name}
                      onChange={(e) => setLink({ ...link, name: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && link.url.trim() && (entryTools.addLink(entry.id, link.url, link.name), setLink(null))}
                    />
                    <div>
                      <button style={btnPrimary()} disabled={!link.url.trim()} onClick={() => (entryTools.addLink(entry.id, link.url, link.name), setLink(null))}>
                        Add
                      </button>
                      <button style={btnGhost()} onClick={() => setLink(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="dv-att-actions">
                    <button style={btnGhost()} disabled={!entryTools.connected || entryTools.uploading === entry.id} onClick={() => fileRef.current && fileRef.current.click()}>
                      <Icon name="download" /> {entryTools.uploading === entry.id ? "Uploading…" : "Upload file"}
                    </button>
                    <button style={btnGhost()} onClick={() => setLink({ url: "", name: "" })}>
                      <Icon name="link" /> Add link
                    </button>
                  </div>
                )}
                {!entryTools.connected && <div className="dv-note">Connect Google Drive to upload files.</div>}
              </div>
            )}
            {view.analysis && (
              <button className="dv-reopen" style={btnGhost()} onClick={() => onOpenAnalysis(view.analysis)}>
                Review the mapping again
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

// ---------- search helpers (this ledger and across projects) ----------
const searchTokens = (q) =>
  String(q || "")
    .toLowerCase()
    .replace(/[$,]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
const hasAll = (hay, toks) => toks.every((t) => hay.includes(t));
const entryHay = (label, cat, amount) => `${label} ${cat} ${catShort(cat)} ${Math.round(Math.abs(amount))} ${Math.abs(amount).toFixed(2)}`.toLowerCase().replace(/,/g, "");
// does an entry match the search, and which of its sub-items do
function matchEntry(a, toks) {
  if (!toks.length) return { hit: true, items: [] };
  const items = Array.isArray(a.items) ? a.items : [];
  const hay = entryHay(a.inv ? `${a.label || ""} ${String(a.inv).toLowerCase()}` : a.label || "", a.cat || "", amtOf(a));
  const itemHits = items.filter((it) => {
    const il = String(it.label || "").toLowerCase();
    return toks.some((t) => il.includes(t)) && hasAll(`${il} ${Math.round(Math.abs(Number(it.amount) || 0))} ${hay}`, toks);
  });
  return { hit: hasAll(hay, toks) || itemHits.length > 0, items: itemHits };
}
// wrap the searched words in <mark>
function Hl({ text, toks }) {
  const s = String(text || "");
  const ws = (toks || []).filter((t) => t.length > 1 || /\d/.test(t));
  if (!ws.length) return s;
  const re = new RegExp("(" + ws.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
  return s.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

// ---------- ledger rows: the whole row opens the expense window ----------
function EntryRow({ a, src, child, itemsOpen, toks, onOpen, onDelete, onToggleItems, onSource }) {
  const { detail } = entryTitle(a);
  const title = child ? kidTitle(a) : entryTitle(a).title;
  const amt = amtOf(a);
  const items = Array.isArray(a.items) && a.items.length > 1 ? a.items : null;
  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };
  return (
    <div className={"lg-entry" + (child ? " child" : "")}>
      <div
        className="ledger-row"
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && (e.preventDefault(), onOpen())}
        title="Open this expense"
      >
        <div className="lg-main">
          <span className="lg-title">
            <span className="lg-tt">
              <Hl text={title} toks={toks} />
            </span>
          </span>
          <span className="lg-meta">
            <span>{a.date ? fmtDate(a.date) : "No date"}</span>
            <span>{catShort(catOf(a))}</span>
            {a.unpaid && <span className="lg-unpaid">Not paid</span>}
            {items && (
              <button className={"ledger-items-btn" + (itemsOpen ? " open" : "")} onClick={stop(onToggleItems)} aria-expanded={itemsOpen} title={itemsOpen ? "Hide the breakdown" : `Show the ${items.length} items`}>
                <Icon name="down" size={12} />
                {items.length} items
              </button>
            )}
            {detail && (
              <span className="lg-detail">
                <Hl text={detail} toks={toks} />
              </span>
            )}
          </span>
        </div>
        <SourcePill src={src} onClick={stop(onSource)} />
        <span className={"lg-amt" + (amt < 0 ? " neg" : "")}>{amt < 0 ? <span className="ledger-neg">−{fmt(-amt)} credit</span> : fmt(amt)}</span>
        <button className="lg-del" onClick={stop(onDelete)} title="Delete entry" aria-label="Delete entry">
          <Icon name="x" size={14} />
        </button>
      </div>
      {items && itemsOpen && (
        <div className="ledger-items">
          {items.map((it, i) => (
            <div key={i} className="ledger-item">
              <span>
                <Hl text={it.label} toks={toks} />
              </span>
              <span className={it.amount < 0 ? "neg" : ""}>{fmt2(it.amount)}</span>
            </div>
          ))}
          <div className="ledger-item sum">
            <span>{items.length} items</span>
            <span>{fmt2(items.reduce((t, it) => t + (Number(it.amount) || 0), 0))}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- the expense window: one expense, large, with its sub-expenses and files ----------
// v107: who an expense was paid to: the deal's people (Project team) first, then the team's contacts. Kept on the entry
// (payee) so it adds up on the person's contact page. An invoice's vendor counts there by itself.
function PayeeSelect({ a, people, onPatch }) {
  const deal = (people && people.deal) || [];
  const dir = ((people && people.dir) || []).filter((x) => !deal.some((c) => ctIdIs(x, c.dirId) || ctMatch(c, x)));
  const opts = [...deal.map((c) => ["d:" + c.id, c, `${ctPick(c, 30)} (${ctRoles(c)[0]}${ctRoles(c).length > 1 ? " +" : ""})`]), ...dir.map((c) => ["x:" + c.id, { ...c, dirId: c.id }, ctPick(c)])];
  const cur = a.payee && (a.payee.name || a.payee.company || a.payee.email) ? opts.find(([, c]) => ctIs(a.payee, c) || (a.payee.dirId && a.payee.dirId === c.dirId)) : null;
  const v = cur ? cur[0] : a.payee && (a.payee.name || a.payee.company) ? "keep" : "";
  return (
    <label className="span2">
      <span>Paid to</span>
      <select
        value={v}
        onChange={(e) => {
          const o = opts.find(([k]) => k === e.target.value);
          if (e.target.value !== "keep") onPatch(a.id, { payee: o ? ctWho(o[1]) : undefined });
        }}
        aria-label="Paid to"
      >
        <option value="">{a.vendor ? `${a.vendor} (the invoice's vendor)` : "No one in particular"}</option>
        {v === "keep" && <option value="keep">{ctLabel(a.payee)}</option>}
        {deal.length > 0 && (
          <optgroup label="On this project">
            {opts
              .filter(([k]) => k.startsWith("d:"))
              .map(([k, , l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
          </optgroup>
        )}
        {dir.length > 0 && (
          <optgroup label="Team contacts">
            {opts
              .filter(([k]) => k.startsWith("x:"))
              .map(([k, , l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
          </optgroup>
        )}
      </select>
    </label>
  );
}
function ExpenseWindow({ a, group, src, budgetLines, focusItem, onPatch, onDelete, onClose, onOpenEntry, onBack, onOpenSource, entryTools, people, credit, pay, onOpenLiens }) {
  const [d, setD] = useState(() => (a ? { label: a.label || "", amount: String(amtOf(a)), inv: a.inv || "" } : null));
  const [fi, setFi] = useState(0);
  const [link, setLink] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const fileRef = useRef(null);
  const commit = () => {
    if (!a || !d) return;
    const patch = {};
    if (d.label !== (a.label || "")) patch.label = d.label;
    if (d.inv.trim() !== (a.inv || "")) patch.inv = d.inv.trim() || undefined;
    const amt = parseFloat(d.amount);
    if (Number.isFinite(amt) && Math.abs(amt - amtOf(a)) > 0.0049) patch.amount = Math.round(amt * 100) / 100;
    if (Object.keys(patch).length) onPatch(a.id, patch);
  };
  const close = () => {
    commit();
    onClose();
  };
  useBackClose(!!(group || a), close);
  useEffect(() => {
    const k = (e) => {
      if (e.key !== "Escape") return;
      const t = e.target;
      if (t && t.dataset && t.dataset.xw === "text") return; // the field handles its own Esc
      close();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });
  const fieldKeys = (field) => (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
      e.target.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setD((x) => ({ ...x, [field]: field === "amount" ? String(amtOf(a)) : a[field] || "" }));
      setTimeout(() => e.target.blur(), 0);
    }
  };
  // ---- a group (the purchase: EMD + balance at closing) ----
  if (group) {
    return (
      <div className="xw-back no-print" onClick={onClose}>
        <div className="xw" role="dialog" aria-label="Purchase price" onClick={(e) => e.stopPropagation()}>
          <header className="xw-h">
            <div className="xw-h-txt">
              <span className="xw-k">Acquisition · {group.kids.length} linked entries</span>
              <h3>Purchase price</h3>
            </div>
            <button className="dv-x" onClick={onClose} aria-label="Close">
              <Icon name="x" size={18} />
            </button>
          </header>
          <div className="xw-hero">
            <div>
              <span>Total</span>
              <b>{fmt2(group.amount)}</b>
            </div>
            <div>
              <span>Last payment</span>
              <b>{group.date ? fmtDate(group.date) : "—"}</b>
            </div>
            <div>
              <span>Category</span>
              <b>Acquisition</b>
            </div>
          </div>
          <div className="xw-body">
            <section className="xw-sec">
              <div className="xw-sec-h">
                Sub-expenses <em>{group.kids.length}</em>
              </div>
              <div className="xw-items">
                {group.kids.map((k) => (
                  <button key={k.id} className="xw-item link" onClick={() => onOpenEntry(k.id)}>
                    <span className="xw-item-l">
                      <b>{kidTitle(k)}</b>
                      <em>{[k.date ? fmtDate(k.date) : "No date", entryTitle(k).detail].filter(Boolean).join(" · ")}</em>
                    </span>
                    <span className="xw-item-a">{fmt2(amtOf(k))}</span>
                    <Icon name="chevron" size={14} />
                  </button>
                ))}
                <div className="xw-item sum gsum">
                  <span className="xw-item-l">Purchase price</span>
                  <span className="xw-item-a">{fmt2(group.amount)}</span>
                  <span />
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }
  if (!a) return null;
  const t = onBack ? { ...entryTitle(a), title: kidTitle(a) } : entryTitle(a);
  const amt = amtOf(a);
  const items = Array.isArray(a.items) && a.items.length ? a.items : null;
  const itemsTotal = items ? items.reduce((s2, it) => s2 + (Number(it.amount) || 0), 0) : 0;
  const files = a.files || [];
  const f = files[Math.min(fi, Math.max(0, files.length - 1))] || null;
  const preview = !!(f && f.type === "drive_file" && f.driveFileId);
  const openUrl = f ? (f.type === "link" ? f.url : `https://drive.google.com/file/d/${f.driveFileId}/view`) : null;
  const showLines = a.cat === "Rehab / Construction" && budgetLines && budgetLines.length > 1;
  return (
    <div className="xw-back no-print" onClick={close}>
      <div className="xw" role="dialog" aria-label={t.title} onClick={(e) => e.stopPropagation()}>
        <header className="xw-h">
          <div className="xw-h-txt">
            {onBack && (
              <button className="xw-backbtn" onClick={() => (commit(), onBack())}>
                <Icon name="back" size={13} /> Purchase price
              </button>
            )}
            <span className="xw-k">
              {catShort(catOf(a))} · {src.title}
            </span>
            <h3>{t.title}</h3>
            {t.detail && <p className="xw-sub">{t.detail}</p>}
          </div>
          <button className="dv-x" onClick={close} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="xw-hero">
          <div>
            <span>Amount</span>
            <b className={amt < 0 ? "pos" : ""}>{amt < 0 ? `−${fmt2(-amt)}` : fmt2(amt)}</b>
            {amt < 0 && <em>credit</em>}
          </div>
          <div>
            <span>Date</span>
            <b>{a.date ? fmtDate(a.date) : "—"}</b>
          </div>
          <div>
            <span>Category</span>
            <b>{a.cat}</b>
          </div>
          <div>
            <span>Source</span>
            {src.kind === "hud" || src.kind === "sow" ? (
              <button className="link-btn xw-src" onClick={() => (commit(), onOpenSource(src.kind === "hud" ? src.side : "sow"))}>
                {src.kind === "hud" ? (src.side === "buy" ? "Purchase HUD-1" : "Sale HUD-1") : "Scope of work"} <Icon name="link" size={12} />
              </button>
            ) : (
              <b>{src.label}</b>
            )}
          </div>
        </div>
        <div className="xw-body">
          <section className="xw-sec">
            <div className="xw-sec-h">Details</div>
            <div className="xw-form">
              <label>
                <span>Date</span>
                <input type="date" value={a.date || ""} onChange={(e) => onPatch(a.id, { date: e.target.value })} />
              </label>
              <label>
                <span>Category</span>
                <select value={a.cat} onChange={(e) => onPatch(a.id, { cat: e.target.value })}>
                  {ACTUAL_CATS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Amount</span>
                <input
                  className="xw-amt"
                  type="number"
                  step="0.01"
                  data-xw="text"
                  value={d.amount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setD({ ...d, amount: e.target.value })}
                  onBlur={commit}
                  onKeyDown={fieldKeys("amount")}
                />
              </label>
              <label>
                <span>Status</span>
                <select value={a.unpaid ? "unpaid" : "paid"} onChange={(e) => onPatch(a.id, { unpaid: e.target.value === "unpaid" ? true : undefined }, e.target.value === "unpaid")} aria-label="Paid or not">
                  <option value="paid">Paid</option>
                  <option value="unpaid">Not paid yet</option>
                </select>
              </label>
              <label className="span2">
                <span>Description</span>
                <input className="xw-label" data-xw="text" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} onBlur={commit} onKeyDown={fieldKeys("label")} />
              </label>
              <label>
                <span>Invoice number</span>
                <input data-xw="text" value={d.inv} onChange={(e) => setD({ ...d, inv: e.target.value })} onBlur={commit} onKeyDown={fieldKeys("inv")} aria-label="Invoice number" />
              </label>
              {people && (people.deal.length > 0 || people.dir.length > 0) && !a.lwPay && <PayeeSelect a={a} people={people} onPatch={onPatch} />}
              {/* v115: paid straight to a supplier for the contractor: credited to one of its payments */}
              {credit && !a.lwPay && (credit.choices.length > 0 || (a.onBehalf && a.onBehalf.pay)) && (
                <label className="span2">
                  <span>Paid for the contractor</span>
                  <select value={(a.onBehalf && a.onBehalf.pay) || ""} onChange={(e) => onPatch(a.id, { onBehalf: credit.of(a, e.target.value) })} aria-label="Paid for the contractor">
                    <option value="">No: our own expense</option>
                    {credit.choices.map((c) => (
                      <option key={c.id} value={c.id}>
                        Credit it to {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {showLines && (
                <label className="wide">
                  <span>Rehab budget line</span>
                  <select value={a.bl || ""} onChange={(e) => onPatch(a.id, { bl: e.target.value || undefined })}>
                    <option value="">Unassigned</option>
                    {budgetLines.map((l) => (
                      <option key={l.key} value={l.key}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {credit && a.onBehalf && a.onBehalf.pay && (
              <div className="xw-ob">
                <Icon name="link" size={14} />
                <span>
                  Paid directly for the contractor: that payment pays the contractor {fmt2(amtOf(a))} less, and its lien waivers list this.{" "}
                  {a.onBehalf.party ? "The supplier's own lien waiver is asked for on the Lien waivers tab." : "Choose who it was paid to (Paid to), so the supplier's lien waiver can be asked for."}
                </span>
              </div>
            )}
            {pay && (
              <div className="xw-ob">
                <Icon name="link" size={14} />
                <span>
                  Payment {pay.n} to {pay.who} on the Lien waivers tab, {pay.p.paidOn ? `marked paid ${fmtDate(pay.p.paidOn)}` : "not marked paid there"}.{" "}
                  {onOpenLiens && (
                    <button className="link-btn" onClick={() => (close(), onOpenLiens())}>
                      Open Lien waivers
                    </button>
                  )}
                </span>
              </div>
            )}
            <div className="xw-hint">Changes save as you go. Tab moves between fields, Enter saves, Esc undoes a field.</div>
          </section>
          {items && (
            <section className="xw-sec">
              <div className="xw-sec-h">
                Sub-expenses <em>{items.length}</em>
              </div>
              <div className="xw-items">
                {items.map((it, i) => (
                  <div key={i} className={"xw-item" + (focusItem && it.label === focusItem ? " hit" : "")} ref={focusItem && it.label === focusItem ? (el) => el && el.scrollIntoView && setTimeout(() => el.scrollIntoView({ block: "center" }), 50) : undefined}>
                    <span className="xw-item-n">{i + 1}</span>
                    <span className="xw-item-l">{it.label}</span>
                    <span className={"xw-item-a" + (it.amount < 0 ? " pos" : "")}>{fmt2(it.amount)}</span>
                  </div>
                ))}
                <div className="xw-item sum">
                  <span className="xw-item-n" />
                  <span className="xw-item-l">Total of {items.length} items</span>
                  <span className="xw-item-a">{fmt2(itemsTotal)}</span>
                </div>
              </div>
              <div className={"xw-check" + (Math.abs(itemsTotal - amt) < 0.01 ? " ok" : "")}>
                {Math.abs(itemsTotal - amt) < 0.01 ? "The items add up to the entry's amount." : `The items add up to ${fmt2(itemsTotal)}, ${fmt2(Math.abs(itemsTotal - amt))} ${itemsTotal > amt ? "more" : "less"} than the entry's ${fmt2(amt)}.`}
              </div>
            </section>
          )}
          <section className="xw-sec">
            <div className="xw-sec-h">
              Files <em>{files.length}</em>
              {openUrl && (
                <a className="xw-open" href={openUrl} target="_blank" rel="noopener noreferrer">
                  Open in new tab <Icon name="link" size={12} />
                </a>
              )}
            </div>
            {files.length > 0 && (
              <div className="dv-files xw-files">
                {files.map((x, i) => (
                  <span key={i} className={"xw-file" + (i === fi ? " on" : "")}>
                    <button onClick={() => setFi(i)}>
                      <Icon name={x.type === "link" ? "link" : "file"} size={13} /> {x.name || "File " + (i + 1)}
                    </button>
                    <button className="xw-file-x" onClick={() => entryTools.remove(a.id, x)} title="Remove from this entry" aria-label={`Remove ${x.name || "file"}`}>
                      <Icon name="x" size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {preview ? (
              <div className="xw-preview">
                <DriveDocView key={f.driveFileId} f={f} />
              </div>
            ) : f ? (
              <div className="xw-nofile">
                <Icon name="link" size={18} /> {f.name || f.url}
              </div>
            ) : (
              <div className="xw-nofile">
                <Icon name="file" size={18} /> No receipt or invoice attached yet.
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf"
              multiple
              style={{ display: "none" }}
              onChange={(e) => {
                const fl = Array.from(e.target.files || []);
                if (fl.length) entryTools.upload(a.id, fl);
                e.target.value = "";
              }}
            />
            {link ? (
              <div className="dv-link-form">
                <input autoFocus data-xw="text" placeholder="Google Drive / Docs URL" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
                <input
                  data-xw="text"
                  placeholder="Label (optional)"
                  value={link.name}
                  onChange={(e) => setLink({ ...link, name: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && link.url.trim() && (entryTools.addLink(a.id, link.url, link.name), setLink(null))}
                />
                <div>
                  <button style={btnPrimary()} disabled={!link.url.trim()} onClick={() => (entryTools.addLink(a.id, link.url, link.name), setLink(null))}>
                    Add
                  </button>
                  <button style={btnGhost()} onClick={() => setLink(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="dv-att-actions">
                <button style={btnGhost()} disabled={!entryTools.connected || entryTools.uploading === a.id} onClick={() => fileRef.current && fileRef.current.click()}>
                  <Icon name="download" /> {entryTools.uploading === a.id ? "Uploading…" : "Upload file"}
                </button>
                <button style={btnGhost()} onClick={() => setLink({ url: "", name: "" })}>
                  <Icon name="link" /> Add link
                </button>
              </div>
            )}
            {!entryTools.connected && <div className="dv-note">Connect Google Drive to upload files.</div>}
          </section>
        </div>
        <footer className="xw-f">
          {confirmDel ? (
            <span className="xw-del-confirm">
              Delete this expense?
              <button className="xw-del-yes" onClick={() => (onDelete(a.id), onClose())}>
                Delete
              </button>
              <button className="link-btn" onClick={() => setConfirmDel(false)}>
                Keep it
              </button>
            </span>
          ) : (
            <button className="xw-del" onClick={() => (pay && pay.p.paidOn ? onDelete(a.id) : setConfirmDel(true))}>
              Delete expense
            </button>
          )}
          <button style={btnPrimary()} onClick={close}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
// v153: the category follows the filter (a water bill added with Holding on went to Rehab and out of sight); an amount is
// needed (a line without one was saved as $0); and one that may be in the ledger already is asked about
function AddExpenseRow({ onAdd, defaultCat, dupOf, onOpen }) {
  const blank = (cat, unpaid) => ({ date: todayISO(), cat: cat || "Rehab / Construction", label: "", amount: "", unpaid: !!unpaid });
  const [d, setD] = useState(() => blank(defaultCat));
  const [need, setNeed] = useState(false);
  const [dup, setDup] = useState(null); // { hit, e }
  const amtRef = useRef(null);
  useEffect(() => {
    if (defaultCat) setD((x) => ({ ...x, cat: defaultCat }));
  }, [defaultCat]);
  const put = (e) => {
    onAdd(e);
    setDup(null);
    setD(blank(e.cat));
  };
  const add = () => {
    const amount = Math.round((parseFloat(d.amount) || 0) * 100) / 100;
    if (!d.label.trim() && !amount) return amtRef.current && amtRef.current.focus();
    if (!amount) {
      setNeed(true);
      return amtRef.current && amtRef.current.focus();
    }
    const e = { date: d.date || todayISO(), cat: d.cat, label: d.label.trim(), amount, ...(d.unpaid ? { unpaid: true } : {}) };
    const hit = dupOf ? dupOf(e) : null;
    if (hit) return setDup({ hit, e });
    put(e);
  };
  const enter = (e) => e.key === "Enter" && add();
  // v155: two rows, in the order they're filled: at 1280 the description had 20 pixels to be typed in
  return (
    <React.Fragment>
    <div className="ledger-add-row">
      <input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} title="Expense date" aria-label="Expense date" />
      <select value={d.cat} onChange={(e) => setD({ ...d, cat: e.target.value })} aria-label="Category">
        {ACTUAL_CATS.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <input
        ref={amtRef}
        type="number"
        step="0.01"
        placeholder="$ amount"
        className={need ? "need" : ""}
        aria-invalid={need || undefined}
        value={d.amount}
        onFocus={(e) => e.target.select()}
        onChange={(e) => (setNeed(false), setD({ ...d, amount: e.target.value }))}
        onKeyDown={enter}
      />
      <button className={"lg-paid-tog" + (d.unpaid ? " unpaid" : "")} onClick={() => setD({ ...d, unpaid: !d.unpaid })} aria-pressed={!!d.unpaid} title="Switch between paid and not paid yet">
        {d.unpaid ? "Not paid" : "Paid"}
      </button>
      <input placeholder="Description" className="lg-in-desc" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} onKeyDown={enter} />
      <button onClick={add} className="lg-add-btn" aria-label="Add expense" title="Add to the ledger (Enter)">
        <Icon name="plus" size={15} stroke={2.2} /> Add
      </button>
    </div>
    {need && <div className="lg-need" role="alert">Enter the amount to add it.</div>}
    {dup && (
      <DupNote hit={dup.hit}>
        <button style={btnGhost()} onClick={() => (setDup(null), setD(blank(d.cat)))}>
          Don't add it
        </button>
        {onOpen && (
          <button style={btnGhost()} onClick={() => (onOpen(dup.hit.a.id), setDup(null))}>
            Open that one
          </button>
        )}
        <button style={btnPrimary()} onClick={() => put(dup.e)}>
          Add anyway, {fmt2(dup.e.amount)}
        </button>
      </DupNote>
    )}
    </React.Fragment>
  );
}

// ---------- right rail: live budget burn ----------
const BASIS_KEY = "kappa_ledger_basis";
// fc: an active deal's forecast (the Forecast tab's main scenario); budgetFrom: the saved scenario the rehab and project
// management budgets come from
// owed (v153): what of the total isn't paid yet
function BudgetRail({ cats, actualsTotal, owed, actualSale, arv, plan, baselineDate, filter, onFilter, setActualSale, onReadSale, fc, budgetFrom, extra }) {
  const [chosen, setBasisRaw] = useState(() => {
    try {
      return localStorage.getItem(BASIS_KEY) === "cash" ? "cash" : "projected";
    } catch (e) {
      return "projected";
    }
  });
  const setBasis = (v) => {
    setBasisRaw(v);
    try {
      localStorage.setItem(BASIS_KEY, v);
    } catch (e) {}
  };
  const sold = actualSale > 0;
  // v151: once it's sold there's one profit, the actual one (it opened on "Projected", the plan's costs under the real price)
  const basis = sold ? "cash" : chosen;
  // "Projected" is the Forecast tab's number: its sale price and all-in costs to the sale
  const useFc = !sold && !!fc;
  const saleBasis = sold ? actualSale : useFc ? fc.price : arv;
  const totBudget = cats.reduce((t, c) => t + c.budget, 0);
  const totProjected = cats.reduce((t, c) => t + c.projected, 0);
  const remaining = Math.max(0, totProjected - actualsTotal);
  const projProfit = useFc ? fc.profit : saleBasis - totProjected;
  const actualProfit = actualSale - actualsTotal;
  const vsPlan = basis === "cash" ? (sold ? actualProfit : null) : projProfit;
  const variance = vsPlan == null ? null : vsPlan - plan;
  const margin = saleBasis > 0 ? projProfit / saleBasis : null;
  const shown = cats.filter((c) => c.budget > 0 || Math.abs(c.actual) > 0.004);
  return (
    <aside className="xd-rail">
      <section className="xd-card">
        {!sold && (
          <div className="seg xd-basis" role="group" aria-label="Basis">
            <button className={basis === "cash" ? "on" : ""} onClick={() => setBasis("cash")}>
              Cash basis
            </button>
            <button className={basis === "projected" ? "on" : ""} onClick={() => setBasis("projected")}>
              Projected
            </button>
          </div>
        )}
        {budgetFrom ? (
          <div className="xd-fc-note">The rehab and project management budgets{sold ? "" : " and the projected profit"} come from the forecast ({budgetFrom}).</div>
        ) : useFc ? (
          <div className="xd-fc-note">The projected profit is the Forecast tab's.</div>
        ) : null}
        {basis === "cash" ? (
          <div className="xd-head">
            <span className="xd-head-k">{sold ? "Actual net profit" : "Cash out so far"}</span>
            {/* v153: only what was really paid; what's still owed is beside it (an $8,000 invoice nobody had paid counted as cash out) */}
            <b className={"xd-head-v" + (sold && actualProfit < 0 ? " neg" : "")}>{sold ? fmt(actualProfit) : fmt(actualsTotal - owed)}</b>
            {!sold && Math.abs(owed) >= 0.5 && <span className="xd-owed">+ {fmt(owed)} not paid yet</span>}
            <span className="xd-head-sub">
              {sold
                ? `${fmt(actualSale)} sale less ${fmt(actualsTotal)} spent${Math.abs(owed) >= 0.5 ? `, ${fmt(owed)} of it not paid yet` : ""}`
                : `${totBudget > 0 ? Math.round(((actualsTotal - owed) / totBudget) * 100) : 0}% of the ${fmt(totBudget)} project budget, credits netted`}
            </span>
          </div>
        ) : (
          <div className="xd-head">
            <span className="xd-head-k">Projected net profit</span>
            <b className={"xd-head-v" + (projProfit < 0 ? " neg" : "")}>{fmt(projProfit)}</b>
            <span className="xd-head-sub">
              {useFc
                ? `${fmt(fc.price)} sale on ${fmtDate(fc.saleDate)} less ${fmt(fc.total)} all in: spent, owed, and still to come until the sale`
                : `${fmt(saleBasis)} ${sold ? "sale" : "ARV"} less ${fmt(actualsTotal)} spent and ${fmt(remaining)} still budgeted`}
            </span>
          </div>
        )}
        <div className="xd-kv">
          {variance != null ? (
            <div>
              <span>Against the plan</span>
              {Math.abs(variance) < 1 ? (
                <b className="vpill mute">On plan</b>
              ) : (
                <b className={"vpill " + (variance >= 0 ? "pos" : Math.abs(variance) > Math.abs(plan) * 0.1 ? "red" : "amber")}>{(variance >= 0 ? "+" : "−") + fmt(Math.abs(variance))}</b>
              )}
            </div>
          ) : (
            <div>
              <span>Sale</span>
              <b className="xd-kv-mute">Pending</b>
            </div>
          )}
          <div title={baselineDate ? `Original underwriting, frozen ${fmtDate(baselineDate)}` : "Current underwriting (no original snapshot yet)"}>
            <span>Plan profit</span>
            <b>{fmt(plan)}</b>
          </div>
          {basis === "projected" && margin != null && (
            <div>
              <span>Deal margin</span>
              <b>{(margin * 100).toFixed(1)}%</b>
            </div>
          )}
        </div>
      </section>
      <section className="xd-card">
        <div className="xd-card-h">
          <span className="xd-card-t">
            <span className="dp-ico t-teal">
              <Icon name="chart" size={16} stroke={2} />
            </span>
            Budget by category
          </span>
          {filter ? (
            <button className="link-btn" onClick={() => onFilter(null)}>
              Show all
            </button>
          ) : (
            <em>actual / {baselineDate ? "original plan" : "underwritten"}</em>
          )}
        </div>
        <div className="xd-bars">
          {shown.map((c) => {
            const tone = overTone(c.actual, c.budget);
            const pctUsed = c.budget > 0 ? (Math.max(0, c.actual) / c.budget) * 100 : c.actual > 0 ? 100 : 0;
            const over = c.budget > 0 && c.actual > c.budget ? Math.round((c.actual / c.budget - 1) * 100) : 0;
            return (
              <button key={c.cat} className={"xd-bar" + (filter === c.cat ? " on" : "") + (filter && filter !== c.cat ? " dim" : "")} onClick={() => onFilter(filter === c.cat ? null : c.cat)} aria-pressed={filter === c.cat} title={`Show only ${catShort(c.cat)} in the ledger`}>
                <span className="xd-bar-top">
                  <span className="xd-bar-l">{catShort(c.cat)}</span>
                  <span className="xd-bar-v">
                    <b className={c.actual < 0 ? "pos" : ""}>{c.actual < 0 ? "−" + fmt(-c.actual) : fmt(c.actual)}</b> / {c.budget > 0 ? fmt(c.budget) : "—"}
                  </span>
                </span>
                <span className="xd-track">
                  <i className={tone || ""} style={{ width: `${Math.min(100, pctUsed)}%` }} />
                </span>
                <span className="xd-bar-foot">
                  {c.actual < 0 ? (
                    <span className="pos">credit</span>
                  ) : c.budget <= 0 ? (
                    c.actual > 0 ? <span className="amber">Not in the budget</span> : <span>{c.note}</span>
                  ) : over > 0 ? (
                    <span className={tone}>+{over}% over</span>
                  ) : (
                    <span>{fmt(c.budget - c.actual)} left</span>
                  )}
                  <span>{c.budget > 0 && c.actual >= 0 ? `${Math.round(pctUsed)}%` : ""}</span>
                </span>
                {c.src && c.budget > 0 && (
                  <span className="xd-bar-src">
                    Budget from {c.src}
                    {c.was > 0 ? `; ${baselineDate ? "original plan" : "Flip analysis"} ${fmt(c.was)}` : c.was != null ? `; none in the ${baselineDate ? "original plan" : "Flip analysis"}` : ""}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
      <section className="xd-card xd-sale">
        <div className="xd-card-h">
          <span className="xd-card-t">
            <span className="dp-ico t-blue">
              <Icon name="tag" size={16} stroke={2} />
            </span>
            Sale
          </span>
          {!sold && (
            <button className="link-btn" onClick={onReadSale}>
              Read sale HUD
            </button>
          )}
        </div>
        <Field label="Final sale price" value={actualSale} onChange={setActualSale} prefix="$" step={1000} />
      </section>
      {extra}
    </aside>
  );
}

// ---------- rehab budget, line by line (SOW milestones or the itemized estimate) ----------
// v92: by work package (the house, the garage, permits) when the contractor's document had several: each with its
// status and contractor, its stages (the contractor's sections) and, opened, the line items as printed.
function RehabLines({ P, actuals, setActuals, mgmt, repairs, useRepairBuilder, repairTotal, baseline, fsc, onGo, onEditPk, onImportSow }) {
  const [openLine, setOpenLine] = useState(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const RL = rehabBudgetLines({ milestones: mgmt.rehab.milestones, repairs, useRepairBuilder, repairTotal });
  const keys = new Set(RL.lines.map((l) => l.key));
  const rehabEntries = actuals.filter((a) => a.cat === "Rehab / Construction");
  const lineOf = (a) => (RL.lines.length === 1 && RL.kind === "total" ? "rehab" : a.bl && keys.has(a.bl) ? a.bl : RB_UNASSIGNED);
  const lineRows = RL.lines.map((l) => {
    const entries = rehabEntries.filter((a) => lineOf(a) === l.key);
    return { ...l, entries, actual: entries.reduce((t, a) => t + amtOf(a), 0) };
  });
  const pks = RL.kind === "milestones" ? pkList(mgmt) : [];
  // v153: a contractor payment (Lien waivers) belongs to its work package, also before anyone ties it to a stage: it
  // counts in the package's Actual, on a line of its own. (The first payment of a package sat in "Not assigned".)
  const payPk = {};
  ((mgmt.liens && mgmt.liens.payments) || []).forEach((q) => q.pk && (payPk[q.id] = q.pk));
  const pkOfEntry = (a) => {
    const k = lineOf(a) === RB_UNASSIGNED && a.lwPay ? pks.find((x) => x.id === payPk[a.lwPay]) : null;
    return k ? k.id : "";
  };
  const unassigned = rehabEntries.filter((a) => lineOf(a) === RB_UNASSIGNED && !pkOfEntry(a));
  const unassignedTotal = unassigned.reduce((t, a) => t + amtOf(a), 0);
  const lineBudgetTotal = lineRows.reduce((t, l) => t + l.budget, 0);
  const rSpent = sumActuals(actuals, "Rehab / Construction");
  const assign = (id, key) => setActuals((p) => p.map((a) => (a.id === id ? { ...a, bl: key || undefined } : a)));
  const grouped = pks.length > 0;
  // whose numbers the lines are: the contractor's document, or the analysis's own estimate
  const lineSrc = RL.kind === "items" ? "estimate" : RL.kind === "milestones" && (grouped || (mgmt.rehab.milestones || []).some((x) => x.src === "sow")) ? "SOW" : "";
  const varCell = (budget, actual) => {
    const v = budget - actual;
    if (!budget && !actual) return <span className="dt-mute">—</span>;
    const tone = overTone(actual, budget);
    return <span className={tone ? "t-" + tone : ""}>{v < 0 ? `${fmt(-v)} over` : `${fmt(v)} left`}</span>;
  };
  const lineName = (l) => {
    const k = pks.length > 1 && l.pk ? pks.find((x) => x.id === l.pk) : null;
    return k ? `${k.name}: ${l.label}` : l.label;
  };
  const entryRow = (a, current) => (
    <div key={a.id} className="ba-entry">
      <span className="ba-entry-d">{a.date ? fmtDateShort(a.date) : ""}</span>
      <span className="ba-entry-l">{a.label || "—"}</span>
      <span className="ba-entry-a">{fmt(amtOf(a))}</span>
      {RL.kind !== "total" && (
        <select value={current} onChange={(e) => assign(a.id, e.target.value)} aria-label={`Budget line for ${a.label || "expense"}`}>
          <option value="">Unassigned</option>
          {RL.lines.map((l) => (
            <option key={l.key} value={l.key}>
              {lineName(l)}
            </option>
          ))}
        </select>
      )}
    </div>
  );
  const lineRow = (l) => {
    const can = l.entries.length > 0 || (l.items || []).length > 0;
    const isOpen = openLine === l.key;
    const items = l.items || [];
    return (
      <React.Fragment key={l.key}>
        <tr className={"ba-line" + (can ? " has" : "") + (grouped && l.pk ? " in-pk" : "")} onClick={() => can && setOpenLine(isOpen ? null : l.key)}>
          <td>
            <div className="dt-prop">
              <b>
                {can && <Icon name="chevron" size={13} style={{ transform: isOpen ? "rotate(90deg)" : "none", marginRight: 4, verticalAlign: -2 }} />}
                {l.label}
              </b>
              <span>
                {[
                  RL.kind === "milestones" ? (l.status === "done" ? "Done" : l.status === "doing" ? "In progress" : "To do") : l.group || "",
                  items.length ? `${items.length} line${items.length === 1 ? "" : "s"} in the bid` : "",
                  l.entries.length ? `${l.entries.length} expense${l.entries.length === 1 ? "" : "s"}` : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </div>
          </td>
          <td className="num">{l.budget ? fmt(l.budget) : <span className="dt-mute">—</span>}</td>
          <td className="num">{l.actual ? fmt(l.actual) : <span className="dt-mute">—</span>}</td>
          <td className="num">{varCell(l.budget, l.actual)}</td>
          <td>{l.budget > 0 && <BudgetBar spent={l.actual} budget={l.budget} work={RL.kind === "milestones" && l.status !== "todo" ? (l.status === "done" ? 100 : 50) : null} />}</td>
        </tr>
        {isOpen && (
          <tr className="ba-entries">
            <td colSpan={5}>
              {items.length > 0 && (
                <div className="ba-items">
                  <div className="ba-items-h">In the contractor's bid{l.scaled ? " (before the package's price changed)" : ""}</div>
                  {items.map((it, n) => (
                    <div key={n} className="ba-item" title={it.scope || ""}>
                      <span className="ba-item-l">
                        {it.name}
                        {it.option ? <em> option</em> : null}
                      </span>
                      <span className="ba-item-a">{num(it.amount) > 0 ? fmt(num(it.amount)) : "included"}</span>
                    </div>
                  ))}
                </div>
              )}
              {l.entries.map((a) => entryRow(a, l.key))}
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };
  // the package's payments that aren't tied to one of its stages, each with the choice of a stage
  const ownRow = (k, own) => {
    const key = "own:" + k.id;
    const isOpen = openLine === key;
    return (
      <React.Fragment key={key}>
        <tr className="ba-line has in-pk ba-own" onClick={() => setOpenLine(isOpen ? null : key)}>
          <td>
            <div className="dt-prop">
              <b>
                <Icon name="chevron" size={13} style={{ transform: isOpen ? "rotate(90deg)" : "none", marginRight: 4, verticalAlign: -2 }} />
                Contractor payments not tied to a stage
              </b>
              <span>
                {own.length} payment{own.length === 1 ? "" : "s"}, counted in {k.name}
              </span>
            </div>
          </td>
          <td className="num">
            <span className="dt-mute">—</span>
          </td>
          <td className="num">{fmt(own.reduce((t, a) => t + amtOf(a), 0))}</td>
          <td className="num" />
          <td />
        </tr>
        {isOpen && (
          <tr className="ba-entries">
            <td colSpan={5}>{own.map((a) => entryRow(a, ""))}</td>
          </tr>
        )}
      </React.Fragment>
    );
  };
  // a package's header: its status, contractor and totals; Edit opens the package
  const pkHead = (k, rows, own) => {
    const st = pkStatus(k);
    const bud = rows.reduce((t, l) => t + l.budget, 0),
      act = rows.reduce((t, l) => t + l.actual, 0) + own.reduce((t, a) => t + amtOf(a), 0);
    const dropped = st === "dropped";
    return (
      <tr key={"pk-" + k.id} className={"ba-pk s-" + st} data-pk={k.id}>
        <td>
          <div className="ba-pk-t">
            <b>{k.name}</b>
            <span className={"pk-st s-" + st} title={PK_STATUS_TIP[st]}>
              {PK_STATUS_LABEL[st]}
            </span>
            <span className="ba-pk-who">
              {pkWho(k) || "No contractor yet"}
              {st === "signed" && k.signedOn ? `, signed ${fmtDateShort(k.signedOn)}` : ""}
              {dropped && k.bid && num(k.bid.amount) > 0 ? `, bid ${fmt(num(k.bid.amount))}` : ""}
            </span>
          </div>
        </td>
        <td className="num">{dropped ? <span className="dt-mute">—</span> : fmt(bud)}</td>
        <td className="num">{act ? fmt(act) : <span className="dt-mute">—</span>}</td>
        <td className="num">{dropped ? <span className="dt-mute">not in the budget</span> : varCell(bud, act)}</td>
        <td className="ba-pk-act">
          {onEditPk && (
            <button className="link-btn" onClick={() => onEditPk(k.id)}>
              {st === "optional" ? "Decide" : "Edit"}
            </button>
          )}
        </td>
      </tr>
    );
  };
  // v153: stages with no budget and no expenses in one line (a template's twenty of them filled the screen with dashes)
  const hollow = (l) => RL.kind === "milestones" && !l.budget && !l.entries.length && !(l.items || []).length;
  const withEmpty = (rows) => {
    const empty = rows.filter(hollow);
    if (empty.length < 3) return rows.map(lineRow);
    return [
      ...rows.filter((l) => !hollow(l)).map(lineRow),
      <tr key="empty" className="ba-line has ba-empty" onClick={() => setEmptyOpen(!emptyOpen)}>
        <td colSpan={5}>
          <div className="dt-prop">
            <button type="button" className="link-btn" aria-expanded={emptyOpen}>
              {emptyOpen ? "Hide" : "Show"} {empty.length} empty stages
            </button>
            <span>No budget and no expenses</span>
          </div>
        </td>
      </tr>,
      ...(emptyOpen ? empty.map(lineRow) : []),
    ];
  };
  const body = () => {
    if (!grouped) return withEmpty(lineRows);
    const out = [];
    pks.forEach((k) => {
      const rows = lineRows.filter((l) => l.pk === k.id);
      const own = rehabEntries.filter((a) => pkOfEntry(a) === k.id);
      out.push(pkHead(k, rows, own));
      rows.forEach((l) => out.push(lineRow(l)));
      if (own.length) out.push(ownRow(k, own));
    });
    const other = lineRows.filter((l) => !l.pk || !pks.some((k) => k.id === l.pk));
    if (other.length) {
      out.push(
        <tr key="pk-other" className="ba-pk s-other">
          <td colSpan={5}>
            <div className="ba-pk-t">
              <b>Other stages</b>
              <span className="ba-pk-who">not in a work package</span>
            </div>
          </td>
        </tr>,
      );
      out.push(...withEmpty(other));
    }
    return out;
  };
  return (
    <section className="dcard" id="sec-rehab">
      <div className="dcard-h">
        <Icon name="hammer" /> Rehab budget by line
        <span className="dcard-r">
          {RL.kind === "milestones" ? (grouped ? `${pks.length} work package${pks.length === 1 ? "" : "s"}, from the contractor's documents` : "from the milestones (SOW)") : RL.kind === "items" ? "from the itemized estimate" : "one total amount"}
          {RL.kind === "milestones" && !grouped && onImportSow && (
            <React.Fragment>
              {" · "}
              <button className="link-btn" onClick={() => onImportSow()} title="Read the contractor's document again: its sections and line items as printed, by work package">
                Read the SOW again
              </button>
            </React.Fragment>
          )}
        </span>
      </div>
      {RL.kind === "total" && (
        <div className="ba-hint">
          Read a contractor's SOW or itemize the rehab estimate to track the budget line by line.{" "}
          <button className="link-btn" onClick={() => onGo("underwrite")}>
            Open the rehab estimate
          </button>
        </div>
      )}
      <div className="dt-wrap flush">
        <table className="dt ba-table">
          <thead>
            <tr>
              <th>{RL.kind === "milestones" ? "Stage" : "Line"}</th>
              <th className="num">{lineSrc === "SOW" ? "SOW budget" : lineSrc === "estimate" ? "Estimate" : "Budget"}</th>
              <th className="num">Actual</th>
              <th className="num">Remaining</th>
              <th style={{ width: "24%" }}>Used</th>
            </tr>
          </thead>
          <tbody>
            {body()}
            {RL.kind !== "total" && (
              <tr className="ba-un">
                <td>
                  <div className="dt-prop">
                    <b>Not assigned to a line</b>
                    <span>{unassigned.length ? `${unassigned.length} rehab expense${unassigned.length === 1 ? "" : "s"}, assign each one below` : "every rehab expense is assigned"}</span>
                  </div>
                </td>
                <td />
                <td className="num">{unassignedTotal ? fmt(unassignedTotal) : <span className="dt-mute">—</span>}</td>
                <td />
                <td />
              </tr>
            )}
            {RL.kind !== "total" && unassigned.length > 0 && (
              <tr className="ba-entries">
                <td colSpan={5}>{unassigned.map((a) => entryRow(a, ""))}</td>
              </tr>
            )}
            <tr className="ba-total">
              <td>Rehab total</td>
              <td className="num">{fmt(lineBudgetTotal)}</td>
              <td className="num">{fmt(rSpent)}</td>
              <td className="num">{varCell(lineBudgetTotal, rSpent)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      {RL.kind !== "total" && Math.abs(lineBudgetTotal - (fsc ? num(fsc.rehab) : P.repair || 0)) >= 1 && (
        <div className="ba-hint">
          The lines add up to {fmt(lineBudgetTotal)}{lineSrc === "SOW" ? ", the contractor's price" : lineSrc === "estimate" ? ", the itemized estimate" : ""}. The deal's rehab budget, everywhere else, is{" "}
          {fsc ? (
            <React.Fragment>
              the forecast's <b>{fmt(num(fsc.rehab))}</b> ({fsc.name || "scenario"}){Math.abs(num(fsc.rehab) - (P.repair || 0)) >= 1 ? `; the ${baseline ? "original plan" : "Flip analysis"} had ${fmt(P.repair || 0)}` : ""}.{" "}
              <button className="link-btn" onClick={() => onGo("forecast")}>
                Change it on the Forecast tab
              </button>
            </React.Fragment>
          ) : (
            <React.Fragment>
              the {baseline ? "original plan's" : "Flip analysis's"} <b>{fmt(P.repair || 0)}</b>.
            </React.Fragment>
          )}
        </div>
      )}
    </section>
  );
}

// v153: the purchase price logged in full, and the EMD on top of it: the house shows as costing both ($145,000 read as
// $147,500). Offers to take the EMD off the price's line; "They're separate" is kept on it, so it's asked once
function EmdFix({ actuals, mgmt, setActuals }) {
  const pp = actuals.filter((a) => a.tag === "purchase_price");
  const emd = ledgerEmd(actuals);
  const full = num(mgmt.closing && mgmt.closing.price) || num(mgmt.contract && mgmt.contract.price);
  const one = pp.length === 1 ? pp[0] : null;
  if (!one || one.emdOk || !(emd > 0) || !(full > 0) || Math.abs(amtOf(one) - full) >= 1) return null;
  const fix = () => {
    const rest = Math.round((amtOf(one) - emd) * 100) / 100;
    setActuals((p) =>
      p.map((a) =>
        a.id === one.id
          ? {
              ...a,
              amount: rest,
              label: `Purchase price ${fmt(full)}, paid at closing (EMD ${fmt2(emd)} logged separately)`,
              ...(Array.isArray(a.items) && a.items.length ? { items: [...a.items, { label: "Less the EMD paid before closing (its own entry)", amount: -emd }] } : {}),
            }
          : a,
      ),
    );
  };
  return (
    <div className="dup-note emd-fix" role="note">
      <b>The EMD is counted twice.</b>
      <span>
        The purchase price is in the ledger in full, {fmt2(amtOf(one))}, and so is the {fmt2(emd)} earnest money, which is part of it. Together the house shows as {fmt2(amtOf(one) + emd)}.
      </span>
      <div className="dup-acts">
        <button style={btnGhost()} onClick={() => setActuals((p) => p.map((a) => (a.id === one.id ? { ...a, emdOk: 1 } : a)))}>
          They're separate
        </button>
        <button style={btnPrimary()} onClick={fix}>
          Take the {fmt2(emd)} off the price
        </button>
      </div>
    </div>
  );
}
// ---------- the screen ----------
function ExpensesDocs(p) {
  const { actuals, setActuals, mgmt, m, uwBaseline, arv, stage, actualSale, setActualSale, actualsTotal } = p;
  const [filter, setFilter] = useState(null);
  const [q, setQ] = useState("");
  const [openItems, setOpenItems] = useState({});
  const [openGroups, setOpenGroups] = useState({});
  const [viewer, setViewer] = useState(null); // source document slide-over: { kind: "buy" | "sell" | "sow" }
  const [win, setWin] = useState(null); // expense window: { id, back } | { group: true }
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [posOpen, setPosOpen] = useState(false);
  const P = uwBaseline ? uwBaseline.m : m;
  const fsc = forecastScenario(mgmt, stage);
  const cats = budgetCats(P, actuals, fsc);
  const src = docSources(mgmt);
  const msById = Object.fromEntries((mgmt.rehab.milestones || []).map((x) => [x.id, x]));
  const sorted = [...actuals].sort((a, b) => {
    const da = a.date || "",
      db = b.date || "";
    if (da !== db) return db.localeCompare(da);
    return (b.id || 0) - (a.id || 0);
  });
  const eff = filter && actuals.some((a) => catOf(a) === filter) ? filter : filter && cats.some((c) => c.cat === filter) ? filter : null;
  const toks = searchTokens(q);
  const matches = toks.length ? new Map(actuals.map((a) => [a.id, matchEntry(a, toks)])) : null;
  const unpaidN = actuals.filter((a) => a.unpaid).length;
  const onlyUnpaid = unpaidOnly && unpaidN > 0;
  const byCat = (eff ? sorted.filter((a) => catOf(a) === eff) : sorted).filter((a) => !onlyUnpaid || a.unpaid);
  const list = matches ? byCat.filter((a) => matches.get(a.id).hit) : byCat;
  const unpaidTotal = actuals.filter((a) => a.unpaid).reduce((t, a) => t + amtOf(a), 0);
  // the category chips count what the search leaves
  const chipBase = matches ? sorted.filter((a) => matches.get(a.id).hit) : sorted;
  const presentCats = LEDGER_CATS.filter((c) => actuals.some((a) => catOf(a) === c));
  const rows = ledgerRows(list);
  const listTotal = list.reduce((t, a) => t + amtOf(a), 0);
  const plan = P.netProfit != null ? P.netProfit : 0;
  // v115: paid directly to a supplier for the contractor: credited to a contractor payment; the supplier (its "Paid
  // to") goes into the lien waivers' parties, for its waiver
  const creditFor = (a, pay, payee) => {
    if (!pay) return undefined;
    const who = payee !== undefined ? payee : a.payee || (a.vendor ? { company: a.vendor } : null);
    const hit = who ? lwPartyForPayee(lwOf(mgmt), who) : { id: "", add: null };
    if (hit.add && p.setMgmt) p.setMgmt((mm) => (mm.liens ? { ...mm, liens: { ...lwOf(mm), parties: [...(lwOf(mm).parties || []), hit.add] } } : mm));
    return { ...(a.onBehalf && a.onBehalf.for != null ? { for: a.onBehalf.for } : {}), pay, party: hit.id };
  };
  const credit = { choices: [], of: (a, pay) => creditFor(a, pay) };
  // v150: the line of a contractor payment marked paid on Lien waivers: deleting it, or setting it to "Not paid yet",
  // asks about the payment too (each used to change alone, and the two screens disagreed)
  const [ask, setAsk] = useState(null); // { kind: "del" | "unpaid", id }
  const payOf = (a) => (a && a.lwPay && lwPayInfo(mgmt, a.lwPay)) || null;
  const paidPay = (a) => {
    const x = payOf(a);
    return x && x.p.paidOn ? x : null;
  };
  const patchEntry = (id, patch, asking) => {
    const cur = actuals.find((x) => x.id === id);
    if (asking && cur && paidPay(cur)) return setAsk({ kind: "unpaid", id });
    const pt = cur && cur.onBehalf && cur.onBehalf.pay && "payee" in patch ? { ...patch, onBehalf: creditFor(cur, cur.onBehalf.pay, patch.payee || null) } : patch;
    setActuals((prev) => prev.map((a) => (a.id === id ? { ...a, ...pt } : a)));
  };
  const drop = (id) => setActuals((prev) => prev.filter((x) => x.id !== id));
  const del = (a) => (paidPay(a) ? setAsk({ kind: "del", id: a.id }) : drop(a.id));
  const budgetLines = rehabBudgetLines({ milestones: mgmt.rehab.milestones, repairs: p.repairs, useRepairBuilder: p.useRepairBuilder, repairTotal: p.repairTotal }).lines;
  // opened from somewhere else (a cross-project search result): show that expense
  useEffect(() => {
    if (!p.focus) return;
    const a = actuals.find((x) => x.id === p.focus.id);
    if (a) {
      setFilter(null);
      setQ("");
      setWin({ id: a.id, item: p.focus.item || null });
    }
    p.onFocused && p.onFocused();
  }, [p.focus && p.focus.n]);
  // v153: a line that the filter or the search would hide shows: they're cleared
  const add = (e) => {
    p.pushActuals([e]);
    if (eff && catOf(e) !== eff) setFilter(null);
    if (toks.length && !matchEntry(e, toks).hit) setQ("");
    if (onlyUnpaid && !e.unpaid) setUnpaidOnly(false);
  };
  // ---- the slide-over, built from the live data each render ----
  const linesOf = (pred) =>
    actuals
      .filter(pred)
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
      .map((a) => ({ label: entryTitle(a).title, meta: [a.date ? fmtDate(a.date) : "", catShort(catOf(a))].filter(Boolean).join(" · "), amount: amtOf(a) }));
  const docFile = (an) => (an && an.driveFileId ? [{ type: "drive_file", driveFileId: an.driveFileId, name: an.fileName }] : []);
  const viewFor = (v) => {
    if (!v) return null;
    if (v.kind === "buy" || v.kind === "sell") {
      const an = v.kind === "buy" ? src.buy : src.sell;
      const tags = v.kind === "buy" ? ["stmt_buy", STMT_CREDIT_TAG, "purchase_price"] : ["stmt_sell"];
      return {
        kicker: "HUD-1",
        title: v.kind === "buy" ? "Purchase closing statement" : "Sale closing statement",
        sub: an ? `${an.fileName || "Document"}${an.appliedAt ? `, applied ${fmtDate(isoOf(new Date(an.appliedAt)))}` : ""}` : "",
        files: docFile(an),
        noDoc: an ? "The document itself wasn't kept with the deal. The lines it produced are on the right." : "No statement has been applied yet.",
        lines: linesOf((a) => tags.includes(a.tag)),
        analysis: an,
      };
    }
    if (v.kind === "sow") {
      const an = src.sow;
      const ms = (mgmt.rehab.milestones || []).filter((x) => x.src === "sow");
      return {
        kicker: `SOW v${src.sowCount}`,
        title: "Scope of work",
        sub: an ? `${an.fileName || "Document"}${an.result && an.result.contractor ? `, ${an.result.contractor}` : ""}` : "",
        files: docFile(an),
        noDoc: "The SOW document wasn't kept with the deal. Its milestones are on the right.",
        linesTitle: "Milestones from the SOW",
        lines: ms.map((x) => ({ label: x.label, meta: x.status === "done" ? "Done" : x.status === "doing" ? "In progress" : "To do", amount: num(x.budget) })),
        analysis: an,
      };
    }
    return null;
  };
  const view = viewFor(viewer);
  const read = (k, source) => {
    if (k === "buy" || k === "sell") p.onImportClosing(k, source);
    else if (k === "sow") p.onImportSow(source);
    else if (k === "contract" && p.onReadContract) p.onReadContract(source);
    else p.onReadInvoice(source);
  };
  // v96: the saved analyses are on Documents (Files › Documents › Saved analyses)
  const showDocs = () => p.onShowDocs && p.onShowDocs();
  // a source pill opens the document (HUD-1, SOW); for other entries it opens the expense itself
  const openSource = (a) => {
    const sv = entrySource(a, src, msById);
    if (sv.kind === "hud") setViewer({ kind: sv.side });
    else if (sv.kind === "sow") setViewer({ kind: "sow" });
    else setWin({ id: a.id });
  };
  const rowFor = (a, child) => (
    <EntryRow
      key={a.id}
      a={a}
      child={child}
      toks={toks}
      src={entrySource(a, src, msById)}
      itemsOpen={!!openItems[a.id] || !!(matches && matches.get(a.id).items.length)}
      onOpen={() => setWin({ id: a.id, back: child ? "group" : null })}
      onDelete={() => del(a)}
      onToggleItems={() => setOpenItems((o) => ({ ...o, [a.id]: !o[a.id] }))}
      onSource={() => openSource(a)}
    />
  );
  const winEntry = win && win.id != null ? actuals.find((x) => x.id === win.id) : null;
  const purchaseGroup = ledgerRows(sorted).find((r) => r.group);
  // v155: adding comes first and the list right after it (on a phone the list started two and a half screens down: under
  // the numbers, the drop zone and the project manager's payments, which now follow it)
  const phone = usePhone();
  const [adding, setAdding] = useState(""); // on a phone, which of the two buttons is open: "line" | "doc"
  const [allRows, setAllRows] = useState(false);
  const picking = eff || toks.length || onlyUnpaid;
  const capped = phone && !allRows && !picking && rows.length > 12;
  const posLink = p.position && (
    <button className="link-btn xd-pos" onClick={() => setPosOpen(true)}>
      Position today <Icon name="chevron" size={13} />
    </button>
  );
  const addTab = (k, icon, l) => (
    <button className={"xd-add-b" + (k === "line" ? " main" : "") + (adding === k ? " on" : "")} aria-expanded={adding === k} onClick={() => setAdding(adding === k ? "" : k)}>
      <Icon name={adding === k ? "x" : icon} size={16} stroke={2.2} /> {l}
    </button>
  );
  return (
    <React.Fragment>
    {!phone && p.strip}
    <div className="xd">
      <div className="xd-main">
        <section className={"xd-add no-print" + (phone ? " ph" : " dcard")} aria-label="Add expenses">
          {phone && (
            <div className="xd-add-tabs">
              {addTab("line", "plus", "Add expense")}
              {addTab("doc", "file", "Read a document")}
            </div>
          )}
          {(!phone || adding === "line") && <AddExpenseRow onAdd={add} defaultCat={eff === PM_CAT ? "Services" : eff || undefined} dupOf={(e) => dupEntry(actuals, e)} onOpen={(id) => setWin({ id })} />}
          {(!phone || adding === "doc") && <DocDropzone phone={phone} stage={stage} src={src} analysesCount={(mgmt.analyses || []).length} onRead={read} onOpenSource={(k) => setViewer({ kind: k })} onShowDocs={showDocs} />}
        </section>
        <section className="dcard xd-ledger">
          <div className="dcard-h">
            <Icon name="receipt" /> Ledger
            {!(phone && actuals.length) && posLink}
            {actuals.length > 0 && (
              <span className="dcard-r">
                {list.length !== actuals.length ? `${list.length} of ` : ""}
                {actuals.length} {actuals.length === 1 ? "entry" : "entries"}
                <b className="xd-sum">{fmt(picking ? listTotal : actualsTotal)}</b>
              </span>
            )}
          </div>
          {actuals.length > 0 && (
            <div className="lg-tools">
              <div className="lg-search">
                <Icon name="search" size={14} />
                <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} placeholder="Search this ledger, sub-items too" aria-label="Search this ledger" />
                {q && (
                  <button className="lg-search-x" onClick={() => setQ("")} aria-label="Clear the search">
                    <Icon name="x" size={12} />
                  </button>
                )}
              </div>
              {p.onSearchAll && (
                <button className="link-btn lg-all" onClick={() => p.onSearchAll(q)} title="Find this expense in every project">
                  Search all projects
                </button>
              )}
              {phone && posLink}
              <div className="lg-chips" role="group" aria-label="Filter by category">
                <button className={"lg-chip" + (!eff ? " on" : "")} onClick={() => setFilter(null)} aria-pressed={!eff}>
                  All <em>{chipBase.length}</em>
                </button>
                {presentCats.map((c) => {
                  const n = chipBase.filter((a) => catOf(a) === c).length;
                  return (
                    <button key={c} className={"lg-chip" + (eff === c ? " on" : "") + (n === 0 ? " zero" : "")} onClick={() => setFilter(eff === c ? null : c)} aria-pressed={eff === c} title={`${c}: ${fmt(actuals.filter((a) => catOf(a) === c).reduce((t, a) => t + amtOf(a), 0))}`}>
                      {catShort(c)} <em>{n}</em>
                    </button>
                  );
                })}
                {unpaidN > 0 && (
                  <button className={"lg-chip unpaid" + (onlyUnpaid ? " on" : "")} onClick={() => setUnpaidOnly(!onlyUnpaid)} aria-pressed={onlyUnpaid} title={`Not paid yet: ${fmt(unpaidTotal)}`}>
                    Not paid <em>{chipBase.filter((a) => a.unpaid).length}</em>
                  </button>
                )}
              </div>
            </div>
          )}
          <EmdFix actuals={actuals} mgmt={mgmt} setActuals={setActuals} />
          {actuals.length === 0 ? (
            <div className="dcard-empty">No expenses logged yet. Drop a closing statement or an invoice above, or add a line.</div>
          ) : list.length === 0 ? (
            <div className="dcard-empty">
              {toks.length ? `Nothing in this ledger matches “${q.trim()}”${eff ? ` under ${catShort(eff)}` : ""}.` : `No ${catShort(eff).toLowerCase()} expenses yet.`}{" "}
              {toks.length && p.onSearchAll ? (
                <button className="link-btn" onClick={() => p.onSearchAll(q)}>
                  Search all projects
                </button>
              ) : null}
            </div>
          ) : (
            <div className="lg-list">
              {(capped ? rows.slice(0, 10) : rows).map((r) =>
                r.group ? (
                  <div key={r.id} className={"lg-group" + (openGroups[r.id] ? " open" : "")}>
                    <div className="ledger-row lg-parent" role="button" tabIndex={0} onClick={() => setWin({ group: true })} onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && setWin({ group: true })} title="Open the purchase">
                      <div className="lg-main">
                        <span className="lg-title">
                          <button
                            className="lg-chev"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenGroups((o) => ({ ...o, [r.id]: !o[r.id] }));
                            }}
                            aria-expanded={!!openGroups[r.id]}
                            aria-label={openGroups[r.id] ? "Hide the linked entries" : "Show the linked entries"}
                          >
                            <Icon name="chevron" size={13} style={{ transform: openGroups[r.id] ? "rotate(90deg)" : "none" }} />
                          </button>
                          Purchase price
                        </span>
                        <span className="lg-meta">
                          <span>{r.date ? fmtDate(r.date) : ""}</span>
                          <span>Acquisition</span>
                          <span className="lg-detail">
                            {r.kids.length} linked entries: {r.kids.map((k) => (isEmdEntry(k) ? `${fmt(amtOf(k))} EMD` : `${fmt(amtOf(k))} at closing`)).join(" + ")}
                          </span>
                        </span>
                      </div>
                      <span />
                      <span className="lg-amt static">{fmt(r.amount)}</span>
                      <span />
                    </div>
                    {openGroups[r.id] && <div className="lg-kids">{r.kids.map((a) => rowFor(a, true))}</div>}
                  </div>
                ) : (
                  rowFor(r.entry, false)
                ),
              )}
              {capped && (
                <button className="link-btn lg-more" onClick={() => setAllRows(true)}>
                  Show the other {rows.length - 10} lines
                </button>
              )}
            </div>
          )}
          {actuals.length > 0 && (
            <div className="lg-total">
              <span>{toks.length ? `${list.length} matching ${list.length === 1 ? "entry" : "entries"}` : onlyUnpaid ? "Not paid yet" : eff ? `${catShort(eff)} total` : unpaidN > 0 ? "Total recorded" : "Total spent"}</span>
              <b>{fmt(picking ? listTotal : actualsTotal)}</b>
            </div>
          )}
          {actuals.length > 0 && unpaidN > 0 && !onlyUnpaid && !eff && !toks.length && (
            <div className="lg-total sub">
              <span>of which not paid yet</span>
              <b>{fmt(unpaidTotal)}</b>
            </div>
          )}
        </section>
        {phone && p.strip}
        {p.pmPanel}
        <RehabLines
          P={P}
          actuals={actuals}
          setActuals={setActuals}
          mgmt={mgmt}
          repairs={p.repairs}
          useRepairBuilder={p.useRepairBuilder}
          repairTotal={p.repairTotal}
          baseline={!!uwBaseline}
          fsc={fsc}
          onGo={p.onGo}
          onEditPk={p.onEditPk}
          onImportSow={p.onImportSow}
        />

      </div>
      <BudgetRail
        cats={cats}
        actualsTotal={actualsTotal}
        owed={unpaidTotal}
        actualSale={actualSale}
        arv={uwBaseline ? uwBaseline.inputs.arv || arv : arv}
        plan={plan}
        baselineDate={uwBaseline ? uwBaseline.date : null}
        filter={eff}
        onFilter={setFilter}
        setActualSale={setActualSale}
        onReadSale={() => p.onImportClosing("sell")}
        fc={p.fc}
        budgetFrom={fsc ? fsc.name || "scenario" : ""}
        extra={p.railExtra}
      />
      {posOpen && p.position && <PositionWindow {...p.position} actuals={actuals} mgmt={mgmt} m={m} stage={stage} setActuals={setActuals} setMgmt={p.setMgmt} onClose={() => setPosOpen(false)} />}
      {view && <DocViewer key={JSON.stringify(viewer)} view={view} onClose={() => setViewer(null)} onOpenAnalysis={(a) => (setViewer(null), p.onOpenAnalysis(a))} />}
      {win && win.group && purchaseGroup && <ExpenseWindow key="grp" group={purchaseGroup} onClose={() => setWin(null)} onOpenEntry={(id) => setWin({ id, back: "group" })} />}
      {winEntry && (
        <ExpenseWindow
          key={winEntry.id}
          a={winEntry}
          src={entrySource(winEntry, src, msById)}
          budgetLines={budgetLines}
          focusItem={win.item || null}
          onPatch={patchEntry}
          onDelete={(id) => del(winEntry)}
          pay={payOf(winEntry)}
          onOpenLiens={p.onGo ? () => p.onGo("liens") : null}
          onClose={() => setWin(null)}
          onBack={win.back === "group" && purchaseGroup ? () => setWin({ group: true }) : null}
          onOpenSource={(k) => {
            setWin(null);
            setViewer({ kind: k });
          }}
          entryTools={p.entryTools}
          people={{ deal: (p.contacts || []).filter((c) => c && (c.name || c.company)), dir: ((p.directory && p.directory.contacts) || []).slice().sort((x, y) => ctLabel(x).localeCompare(ctLabel(y))) }}
          credit={{ ...credit, choices: lwCreditChoices(mgmt, winEntry.onBehalf && winEntry.onBehalf.pay) }}
        />
      )}
      {ask &&
        (() => {
          const a = actuals.find((x) => x.id === ask.id);
          const x = a && paidPay(a);
          if (!x) return null;
          const isDel = ask.kind === "del";
          const go = (both) => {
            if (isDel) {
              drop(a.id);
              setWin((w) => (w && w.id === a.id ? null : w));
            } else patchEntry(a.id, { unpaid: true });
            if (both && p.onUnpayLien) p.onUnpayLien(a.lwPay);
            setAsk(null);
          };
          return (
            <AskWindow
              kicker={`${x.who} · payment ${x.n}`}
              title={isDel ? "Delete this expense" : "Set to Not paid yet"}
              onClose={() => setAsk(null)}
              actions={[
                [isDel ? "Delete only the line" : "Change only the line", () => go(false)],
                [isDel ? "Delete it and mark the payment unpaid" : "Mark the payment unpaid too", () => go(true), "main"],
              ]}
            >
              <p>
                It's payment {x.n} to {x.who}, marked paid {fmtDate(x.p.paidOn)} on the Lien waivers tab.
              </p>
              <LwEntryLine a={a} />
              {x.up && <p className="lw-hint">Marking the payment unpaid also withdraws its unconditional waiver, which is waiting for a signature.</p>}
            </AskWindow>
          );
        })()}
    </div>
    </React.Fragment>
  );
}

// ---------- contractor invoice → one ledger entry ----------
const INVOICE_CATS = { rehab: "Rehab / Construction", holding: "Holding", services: "Services", selling: "Selling", acquisition: "Acquisition", financing: "Financing", other: "Other" };
const INVOICE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["document_type", "vendor", "invoice_number", "date", "total", "description", "category", "property_address", "payment_status"],
  properties: {
    document_type: { type: "string" },
    vendor: { type: "string" },
    invoice_number: { type: "string" },
    date: { type: "string" },
    total: { type: "number" },
    description: { type: "string" },
    category: { type: "string", enum: Object.keys(INVOICE_CATS) },
    property_address: { type: "string" },
    payment_status: { type: "string", enum: ["paid", "due", "unknown"] },
  },
};
const INVOICE_PROMPT = `You are reading a contractor invoice, a draw request or a store receipt for a fix-and-flip of a single-family house.

Return one ledger entry for it:
- vendor: the company or person who issued it ("" if not shown). invoice_number: as printed ("" if none).
- date: the invoice or payment date as YYYY-MM-DD ("" if not shown).
- total: the total amount due or paid, including tax. Never invent amounts; 0 if no total is printed.
- description: what was billed, max 60 characters, e.g. "Roof replacement, draw 2 of 3" or "Lumber and drywall".
- category: rehab (labor, materials, contractor draws, permits, dumpsters), holding (utilities, insurance, property taxes, lawn care), services (project management, inspections, legal, bookkeeping), selling (staging, photography, listing), acquisition (purchase costs), financing (interest, lender fees) or other.
- property_address: the property or job site the work was for, as printed ("" if not shown); not the vendor's own address. document_type: a short name of the document.
- payment_status: paid when it shows it was paid (a store receipt, a PAID stamp, a zero balance), due when money is still owed on it (an amount or balance due, payment terms), else unknown.
Return only the JSON object.`;
async function extractInvoice(apiKey, payload, signal) {
  const out = await callClaudeDocWithFallback(apiKey, payload, INVOICE_PROMPT, INVOICE_SCHEMA, signal);
  if (!out || typeof out !== "object") throw new Error("Couldn't read an invoice in this document");
  return {
    vendor: String(out.vendor || "").trim(),
    number: String(out.invoice_number || "").trim(),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(out.date || "")) ? out.date : "",
    total: Math.round(num(out.total) * 100) / 100,
    description: String(out.description || "").trim().slice(0, 80),
    cat: INVOICE_CATS[out.category] || "Rehab / Construction",
    address: String(out.property_address || "").trim(),
    docType: String(out.document_type || "").trim(),
    due: out.payment_status === "due",
  };
}
function InvoiceImportModal({ apiKey, initialSource, ctx, budgetLines, onApply, onClose, onOpenSettings, driveApi }) {
  const [source, setSource] = useState(initialSource || null);
  const [step, setStep] = useState("pick"); // pick | loading | review | error
  const [err, setErr] = useState(null);
  const R = useReading(3);
  const [f, setF] = useState({ date: todayISO(), cat: "Rehab / Construction", vendor: "", label: "", amount: 0, bl: "", keep: true, inv: "", unpaid: false });
  const [read, setRead] = useState(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const run = async (s) => {
    const use = s || source;
    if (!use) return;
    setStep("loading");
    setErr(null);
    try {
      const o = await R.read(async (signal) => extractInvoice(apiKey, await loadPayload(use, driveApi), signal));
      if (o === READ_OFF) return setStep("pick");
      setRead(o);
      setF((x) => ({ ...x, date: o.date || x.date, cat: o.cat, vendor: o.vendor, label: o.description, amount: o.total, inv: o.number, unpaid: o.due }));
      setStep("review");
    } catch (e) {
      setErr(docError(e));
      setStep("error");
    }
  };
  useEffect(() => {
    if (initialSource && apiKey) run(initialSource);
  }, []);
  const label = [f.vendor.trim(), f.label.trim()].filter(Boolean).join(": ");
  const entry = {
    date: f.date || todayISO(),
    cat: f.cat,
    label: label || "Invoice",
    amount: Math.round((parseFloat(f.amount) || 0) * 100) / 100,
    bl: f.cat === "Rehab / Construction" && f.bl ? f.bl : undefined,
    vendor: f.vendor.trim() || undefined,
    ...(f.inv.trim() ? { inv: f.inv.trim() } : {}),
    ...(f.unpaid ? { unpaid: true } : {}),
  };
  // v153: the same invoice in the ledger already (you both dragged the same PDF), and one for another house
  const dup = step === "review" ? dupEntry(ctx.actuals, entry, source ? (source.kind === "drive" ? { id: source.file.id, name: source.file.name, size: source.file.size } : { name: source.file.name, size: source.file.size }) : null) : null;
  const dn = houseNo(read && read.address),
    an = houseNo(ctx.address);
  const otherHouse = !!dn && !!an && dn !== an;
  const apply = () => onApply({ entry, source, keep: !!source && f.keep });
  const showLines = f.cat === "Rehab / Construction" && budgetLines && budgetLines.length > 1;
  return (
    <Modal
      kicker="Contractor invoice or receipt"
      title={step === "review" ? "Check the entry" : "Read an invoice"}
      onClose={onClose}
      width={560}
      stick
      footer={
        step === "review" ? (
          <React.Fragment>
            <button onClick={onClose} style={btnGhost()}>
              Cancel
            </button>
            <button onClick={apply} disabled={!entry.amount} title={entry.amount ? undefined : "Enter the amount first"} style={btnPrimary()}>
              {dup ? "Add anyway" : "Add to ledger"}
            </button>
          </React.Fragment>
        ) : step === "loading" ? null : (
          <React.Fragment>
            <button onClick={onClose} style={btnGhost()}>
              Cancel
            </button>
            <button onClick={() => setStep("review")} style={btnGhost()} title="Type the amount yourself; the file is still attached">
              Fill in by hand
            </button>
            {apiKey && (
              <button onClick={() => run()} disabled={!source} style={btnPrimary()}>
                Read invoice
              </button>
            )}
          </React.Fragment>
        )
      }
    >
      {(step === "pick" || step === "error") && (
        <React.Fragment>
          {!apiKey && <ApiKeyNote onOpenSettings={onOpenSettings} />}
          {step === "error" && readErrorNote(err, onOpenSettings, source ? () => run() : null)}
          <DocSourcePicker source={source} onSource={setSource} connected={ctx.connected} driveApi={driveApi} dealDocs={ctx.dealDocs} />
        </React.Fragment>
      )}
      {step === "loading" && <ReadingNow name={source ? source.name : "the invoice"} usual="Usually 5 to 20 seconds." onCancel={R.cancel} />}
      {step === "review" && (
        <React.Fragment>
          {read ? (
            <Note>
              Read from <b>{source && source.name}</b>
              {read.number ? `, invoice ${read.number}` : ""}
              {read.address && !otherHouse ? `, for ${read.address}` : ""}. Check each field before it goes into the ledger.
            </Note>
          ) : (
            <Note>Type the invoice's details.{source ? ` ${source.name} is attached to the entry.` : ""}</Note>
          )}
          {otherHouse && (
            <Note tone={T.red}>
              The invoice is for {read.address}, and this deal is {ctx.address}. Check you picked the right file.
            </Note>
          )}
          {dup && (
            <div className="inv-dup">
              <DupNote hit={dup} />
            </div>
          )}
          <div className="field-grid-2" style={grid2}>
            <TextIn label="Date" type="date" value={f.date} onChange={set("date")} />
            <SelectIn label="Category" value={f.cat} onChange={set("cat")} options={ACTUAL_CATS} />
            <TextIn label="Vendor" value={f.vendor} onChange={set("vendor")} placeholder="Contractor or store" />
            <Field label="Amount" value={parseFloat(f.amount) || 0} onChange={set("amount")} prefix="$" step={50} />
            <TextIn label="Invoice number" value={f.inv} onChange={set("inv")} placeholder="As printed" />
            <div className="inv-paid">
              <span>Paid?</span>
              <div className="seg" role="group" aria-label="Paid or not">
                <button type="button" className={f.unpaid ? "" : "on"} aria-pressed={!f.unpaid} onClick={() => set("unpaid")(false)}>
                  Paid
                </button>
                <button type="button" className={f.unpaid ? "on" : ""} aria-pressed={f.unpaid} onClick={() => set("unpaid")(true)}>
                  Not paid yet
                </button>
              </div>
            </div>
          </div>
          <TextIn label="Description" value={f.label} onChange={set("label")} placeholder="What was billed" />
          {showLines && <SelectIn label="Rehab budget line" value={f.bl} onChange={set("bl")} placeholder="Unassigned" options={budgetLines.map((l) => [l.key, l.label])} />}
          {source && (
            <CheckRow checked={f.keep} onChange={set("keep")}>
              Keep {source.name} with the deal and attach it to the entry{source.kind === "local" ? " (uploaded to the deal's Drive folder)" : ""}
            </CheckRow>
          )}
          <div className="inv-preview">
            Ledger line: <b>{label || "Invoice"}</b>, {catShort(f.cat)}, {f.date ? fmtDate(f.date) : "today"}, <b>{fmt2(entry.amount)}</b>
            {f.unpaid ? ", not paid yet" : ""}
          </div>
        </React.Fragment>
      )}
    </Modal>
  );
}
