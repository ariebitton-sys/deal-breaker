// ============================================================================
// v96 — Files and the money at the end: the project's Documents (folders and file tiles, FlipperForce-style),
// the Photo log (the project's photos folder in Drive, by the day they were taken), the Profit statement, the
// dashboards' Map, and Property data from public records (RentCast).
// ============================================================================

// ---------- Documents: folders ----------
// A document's folder follows its kind (set when it was uploaded or read). Each folder has the kind a document
// gets when it's moved there or uploaded into it.
const DOC_FOLDERS = [
  { k: "purchase", l: "Purchase", kind: "Purchase contract", re: /^(purchase|inspection report|title|appraisal|survey|deed|assignment|earnest)/i },
  { k: "contracts", l: "Contracts and scope", kind: "Contractor agreement", re: /contractor agreement|scope of work|\bbid\b|proposal|estimate/i },
  { k: "invoices", l: "Invoices and receipts", kind: "Invoice", re: /^(invoice|receipt|bill)/i },
  { k: "permits", l: "Permits", kind: "Permit", re: /permit/i },
  { k: "insurance", l: "Insurance", kind: "Insurance certificate", re: /insurance/i },
  { k: "liens", l: "Lien waivers", kind: "Lien waiver", re: /lien waiver/i },
  { k: "sale", l: "Sale", kind: "Sale closing statement", re: /^(sale|listing|disclosure|buyer)/i },
  { k: "utilities", l: "Utilities", kind: "Utility confirmation", re: /^utilit/i },
  { k: "comps", l: "Comps", kind: "Comps", re: /^(comps|cma)\b/i },
  { k: "photos", l: "Site photos", kind: "Site photo", re: /photo/i },
  { k: "other", l: "Other", kind: "Other", re: /.*/ },
];
const docFolderOf = (kind) => (DOC_FOLDERS.find((f) => f.re.test(String(kind || ""))) || DOC_FOLDERS[DOC_FOLDERS.length - 1]).k;
// v157: a document with no kind (added before links and uploads got one) sits where its name says, not in Other
const docFolderFor = (d) => docFolderOf((d && d.kind) || guessKindOf(d && d.name));
const docFolder = (k) => DOC_FOLDERS.find((f) => f.k === k) || DOC_FOLDERS[DOC_FOLDERS.length - 1];
// what a file looks like on its tile
const docLook = (f) => {
  const n = String(f.name || "").toLowerCase();
  const m = String(f.mimeType || "");
  if (f.type === "link") return ["link", "link", "Link"];
  if (/image\//.test(m) || /\.(jpe?g|png|heic|webp|gif)$/.test(n)) return ["camera", "img", "Photo"];
  if (/pdf/.test(m) || /\.pdf$/.test(n)) return ["file", "pdf", "PDF"];
  if (/sheet|excel/.test(m) || /\.(xlsx?|csv)$/.test(n)) return ["grid", "sheet", "Sheet"];
  if (/document|word/.test(m) || /\.docx?$/.test(n)) return ["file", "doc", "Doc"];
  return ["file", "file", "File"];
};
// every file of the project, in its folder: the deal's documents, the receipts on its ledger entries, and its
// signed lien waivers (those two are kept where they belong and only shown here)
function projectFiles(mgmt, actuals) {
  const out = [];
  (mgmt.docs || []).forEach((d) => out.push({ ...d, folder: docFolderFor(d), own: true }));
  (actuals || []).forEach((a) =>
    (a.files || []).forEach((f, i) => {
      if (out.some((x) => x.driveFileId && x.driveFileId === f.driveFileId)) return;
      out.push({ ...f, id: `act:${a.id}:${i}`, entry: a.id, at: i, folder: "invoices", kind: "Receipt", date: a.date || "", from: `Ledger: ${a.label || a.cat}` });
    }),
  );
  const L = mgmt.liens;
  if (L) {
    const party = {};
    (L.parties || []).forEach((p) => (party[p.id] = p));
    (L.waivers || []).forEach((w) => {
      if (!w.file || !w.file.driveFileId || w.status === "void") return;
      if (out.some((x) => x.driveFileId === w.file.driveFileId)) return;
      const k = LW_KINDS[w.kind] || { short: "Lien" };
      // v155: what tells one waiver from another, first: they all began with the address and were cut before the rest
      const pay = lwPayInfo(mgmt, w.about || w.payment);
      const signed = String(w.signedAt || "").slice(0, 10);
      const name = [`${k.short} waiver`, num(w.amount) > 0 ? fmt(num(w.amount)) : ""].filter(Boolean).join(", ");
      const when = [pay ? `payment ${pay.n}` : "", signed ? `signed ${fmtDate(signed)}` : ""].filter(Boolean).join(", ");
      out.push({ type: "drive_file", driveFileId: w.file.driveFileId, name, title: w.file.name || name, mimeType: w.file.mimeType || "application/pdf", id: "lw:" + w.id, folder: "liens", kind: `${k.short} lien waiver`, date: signed || String(w.sentAt || "").slice(0, 10), when: when.charAt(0).toUpperCase() + when.slice(1), from: lwName(party[w.party]) });
    });
  }
  return out;
}
// v155: a file's name in the app can be changed (the file in Drive keeps its own): the deal's documents and the ledger's
// receipts. A signed waiver's says what it is.
const docCanRename = (f) => !!f.own || f.entry != null;
function DocTile({ f, onOpen, onMove, onRemove, onRename }) {
  const [menu, setMenu] = useState(false);
  const [icon, look, label] = docLook(f);
  const canRename = docCanRename(f);
  return (
    <div className={"dtile l-" + look + (menu ? " dt-open" : "")} data-doc={f.id}>
      <button className="dtile-main" onClick={() => onOpen(f)} title={`Open ${f.title || f.name}`}>
        <span className="dtile-ic">
          <Icon name={icon} size={30} stroke={1.5} />
          <em>{label}</em>
        </span>
        <span className="dtile-name">{f.name}</span>
        {f.when && <span className="dtile-meta">{f.when}</span>}
        <span className="dtile-meta">{f.from ? f.from : `Added ${f.date ? fmtDate(f.date) : "—"}`}</span>
      </button>
      {canRename && (
        <button className="dtile-more" onClick={() => setMenu(!menu)} aria-label={`More for ${f.name}`} aria-expanded={menu} title={f.own ? "Rename, move or remove" : "Rename"}>
          <Icon name="more" size={15} />
        </button>
      )}
      {menu && (
        <div className="dtile-menu">
          <label>
            <span>Rename</span>
            <FinText value={f.name} onCommit={(v) => v.trim() && (setMenu(false), onRename(f, v.trim()))} aria-label={`Name for ${f.name}`} title="Its name in the app. The file in Drive keeps its own" />
          </label>
          {f.own && (
            <label>
              <span>Folder</span>
              <select value={f.folder} onChange={(e) => (setMenu(false), onMove(f, e.target.value))} aria-label={`Folder for ${f.name}`}>
                {DOC_FOLDERS.map((x) => (
                  <option key={x.k} value={x.k}>
                    {x.l}
                  </option>
                ))}
              </select>
            </label>
          )}
          {f.own && (
            <button className="link-btn dtile-rm" onClick={() => (setMenu(false), onRemove(f))}>
              Remove from this project
            </button>
          )}
        </div>
      )}
    </div>
  );
}
function DocumentsScreen({ mgmt, upd, actuals, setActuals, onUploadDocs, openAttachment, connected, uploading, directory, onOpenContact, onOpenAnalysis, onDeleteAnalysis, onRead, onGo, folder, setFolder }) {
  const sel = folder || "all";
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem("kappa_docs_view") === "list" ? "list" : "grid";
    } catch (e) {
      return "grid";
    }
  });
  const setV = (v) => {
    setView(v);
    try {
      localStorage.setItem("kappa_docs_view", v);
    } catch (e) {}
  };
  const [link, setLink] = useState(false); // the Add link form is open
  const fileRef = useRef(null);
  const files = projectFiles(mgmt, actuals);
  const analyses = mgmt.analyses || [];
  const count = (k) => files.filter((f) => f.folder === k).length;
  const shown = sel === "all" ? files : files.filter((f) => f.folder === sel);
  const target = sel === "all" || sel === "claude" ? null : docFolder(sel);
  const move = (f, k) => {
    const to = docFolder(k);
    upd(
      "docs",
      (mgmt.docs || []).map((d) => (d.id === f.id ? { ...d, kind: d.kind && docFolderOf(d.kind) === k ? d.kind : to.kind } : d)),
    );
  };
  const remove = (f) => upd("docs", (mgmt.docs || []).filter((d) => d.id !== f.id));
  const rename = (f, name) => {
    if (f.own) upd("docs", (mgmt.docs || []).map((d) => (d.id === f.id ? { ...d, name } : d)));
    else if (setActuals) setActuals((prev) => prev.map((a) => (a.id === f.entry ? { ...a, files: (a.files || []).map((x, i) => (i === f.at ? { ...x, name } : x)) } : a)));
  };
  const addLink = (x) => {
    upd("docs", [...(mgmt.docs || []), x]);
    setLink(false);
  };
  const kindFor = (fl) => (target ? target.kind : guessKindOf(fl.name));
  const tiles = (list) => (
    <div className="dgrid">
      {list.map((f) => (
        <DocTile key={f.id} f={f} onOpen={openAttachment} onMove={move} onRemove={remove} onRename={rename} />
      ))}
    </div>
  );
  const groups = DOC_FOLDERS.map((x) => ({ ...x, list: shown.filter((f) => f.folder === x.k) })).filter((g) => g.list.length);
  return (
    <div className="dsc">
      <ProjHead
        icon="folder"
        tone="blue"
        title="Documents"
        sub="Every file of the project in its folder: purchase papers, contracts, invoices and receipts, permits, insurance, lien waivers and the sale."
        right={
          <div className="dsc-acts">
            <button style={btnGhost()} onClick={() => setLink(true)}>
              <Icon name="link" size={14} /> Add link
            </button>
            <button style={btnPrimary()} disabled={!connected || uploading} onClick={() => fileRef.current && fileRef.current.click()} title={connected ? `Upload into ${target ? target.l : "the right folder by its type"}` : "Connect Google Drive first"}>
              <Icon name="download" size={14} /> {uploading ? "Uploading…" : target ? `Upload to ${target.l}` : "Upload file"}
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
              style={{ display: "none" }}
              aria-label="Choose files to upload"
              onChange={(e) => {
                const list = Array.from(e.target.files || []);
                e.target.value = "";
                if (list.length) onUploadDocs(list, kindFor);
              }}
            />
          </div>
        }
      />
      {link && (
        <section className="dcard dsc-link">
          <DocLinkForm folder={target ? target.k : ""} onAdd={addLink} onCancel={() => setLink(false)} />
        </section>
      )}
      <div className="dsc-read">
        <span>Read with Claude, then approve each line:</span>
        <button className="xd-chip add" onClick={() => onRead("buy")}>
          <Icon name="plus" size={13} stroke={2.2} /> Purchase HUD
        </button>
        <button className="xd-chip add" onClick={() => onRead("sow")}>
          <Icon name="plus" size={13} stroke={2.2} /> SOW or bid
        </button>
        <button className="xd-chip add" onClick={() => onRead("contract")}>
          <Icon name="plus" size={13} stroke={2.2} /> Contractor agreement
        </button>
        <button className="xd-chip add" onClick={() => onRead("invoice")}>
          <Icon name="plus" size={13} stroke={2.2} /> Invoice
        </button>
        <button className="xd-chip add" onClick={() => onRead("sell")}>
          <Icon name="plus" size={13} stroke={2.2} /> Sale HUD
        </button>
      </div>
      <div className="dsc-layout">
        <nav className="dcard dsc-folders" aria-label="Folders">
          <button className={"pt-li" + (sel === "all" ? " on" : "")} onClick={() => setFolder("all")} aria-pressed={sel === "all"}>
            <Icon name="grid" size={15} />
            <span>All files</span>
            <em>{files.length}</em>
          </button>
          <div className="pt-lists-h">Folders</div>
          {DOC_FOLDERS.map((x) => (
            <button key={x.k} className={"pt-li" + (sel === x.k ? " on" : "") + (count(x.k) ? "" : " later")} onClick={() => setFolder(x.k)} aria-pressed={sel === x.k} data-folder={x.k}>
              <Icon name="folder" size={15} />
              <span>{x.l}</span>
              <em>{count(x.k)}</em>
            </button>
          ))}
          <div className="pt-lists-h">Read by Claude</div>
          <button className={"pt-li" + (sel === "claude" ? " on" : "")} onClick={() => setFolder("claude")} aria-pressed={sel === "claude"} data-folder="claude">
            <Icon name="scan" size={15} />
            <span>Saved analyses</span>
            <em>{analyses.length}</em>
          </button>
        </nav>
        <section className="dcard dsc-panel">
          <div className="dcard-h">
            {sel === "all" ? "All files" : sel === "claude" ? "Saved analyses" : target.l}
            {sel !== "claude" && (
              <div className="seg dsc-view" role="group" aria-label="View">
                <button className={view === "grid" ? "on" : ""} onClick={() => setV("grid")} aria-pressed={view === "grid"}>
                  Tiles
                </button>
                <button className={view === "list" ? "on" : ""} onClick={() => setV("list")} aria-pressed={view === "list"}>
                  List
                </button>
              </div>
            )}
          </div>
          {sel === "claude" ? (
            <div className="dcard-b" id="sec-docs">
              <AnalysesList
                analyses={analyses}
                onOpen={onOpenAnalysis}
                onView={(a) => openAttachment({ type: "drive_file", driveFileId: a.driveFileId })}
                onDelete={onDeleteAnalysis}
                empty="Nothing read yet. Choose a document above: Claude reads it and you approve each line before anything changes. Every analysis is kept here and reopens for free."
              />
            </div>
          ) : view === "list" ? (
            <DocsPanel
              docs={sel === "all" ? mgmt.docs || [] : (mgmt.docs || []).filter((d) => docFolderFor(d) === sel)}
              allDocs={mgmt.docs || []}
              upd={upd}
              onUploadDocs={(list) => onUploadDocs(list, kindFor)}
              folder={target ? target.k : ""}
              openAttachment={openAttachment}
              connected={connected}
              uploading={uploading}
              contacts={mgmt.contacts || []}
              parties={(mgmt.liens && mgmt.liens.parties) || []}
              directory={directory}
              onOpenContact={onOpenContact}
              folderOf={docFolderFor}
              onMove={move}
              onRename={rename}
              extra={shown.filter((f) => !f.own)}
            />
          ) : shown.length === 0 ? (
            <div className="pt-empty">
              {sel === "all" ? "No files yet. Upload a file or add a link; a document Claude reads is kept here too." : `Nothing in ${target.l} yet.`}
              {sel === "photos" && (
                <React.Fragment>
                  {" "}
                  <button className="link-btn" onClick={() => onGo("photos")}>
                    The project's photos are in the Photo log
                  </button>
                </React.Fragment>
              )}
            </div>
          ) : sel === "all" ? (
            groups.map((g) => (
              <div key={g.k} className="dsc-grp">
                <button className="dsc-grp-h" onClick={() => setFolder(g.k)}>
                  <Icon name="folder" size={16} /> {g.l} <em>{g.list.length}</em>
                </button>
                {tiles(g.list)}
              </div>
            ))
          ) : (
            tiles(shown)
          )}
          {sel === "photos" && shown.length > 0 && (
            <div className="pt-note">
              Photos added before the project had a Drive photos folder.{" "}
              <button className="link-btn" onClick={() => onGo("photos")}>
                Open the Photo log
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
// a file's kind from its name, for an upload into "All files", and for a link
// v157: the rules go from the particular to the general ("listing agreement" and "purchase agreement" before any other
// agreement), whole words only, and with the papers that had a folder and went to Other
function guessKindOf(name) {
  const file = String(name || "").toLowerCase();
  const n = " " + file.replace(/\.[a-z0-9]{2,5}$/, "").replace(/[_\-.()\[\]]+/g, " ") + " ";
  const has = (re) => re.test(n);
  if (has(/earnest|\bemd\b/)) return "Earnest money receipt";
  if (has(/invoice|receipt|\bbill\b|חשבונית|קבלה/)) return "Invoice";
  if (has(/\bhud ?1?\b|settlement|closing|\balta\b|\bcd\b/)) return has(/\b(sale|seller|resale|sold)\b/) ? "Sale closing statement" : "Purchase closing statement";
  if (has(/listing|exclusive right to sell/)) return "Listing agreement";
  if (has(/disclosure/)) return "Disclosure";
  if (has(/assignment/)) return "Assignment of contract";
  if (has(/\bpermits?\b|certificate of occupancy/)) return "Permit";
  if (has(/insur|\bcoi\b|\bbinder\b|certificate of liability|ביטוח/)) return "Insurance certificate";
  if (has(/inspection/)) return "Inspection report";
  if (has(/waiver/)) return "Lien waiver";
  if (has(/\bcomps\b|\bcma\b/)) return "Comps";
  if (has(/apprais/)) return "Appraisal";
  if (has(/\btitle\b/)) return "Title";
  if (has(/\bdeed\b/)) return "Deed";
  if (has(/\bsurvey\b/)) return "Survey";
  if (has(/\bliens?\b/)) return "Lien waiver";
  if (has(/\b(sow|scope|bid|proposal|estimate|quote)\b|change order|הצעת מחיר/)) return "Scope of work";
  if (has(/purchase|\boffer\b|counteroffer|\baddendum\b|\bpsa\b/)) return "Purchase contract";
  if (has(/utilit|\bmeter\b/)) return "Utility confirmation";
  if (has(/investment|investor|promissory|mortgage|\bloan\b/)) return "Other";
  if (has(/agreement|contract/)) return "Contractor agreement";
  if (/\.(jpe?g|png|heic|webp)$/.test(file)) return "Site photo";
  return "";
}
// v157: a link to add, in either view: it goes to the folder that's open, else where its name says; the list shows which,
// and can be changed (one added in List view went to Other, wherever it was added)
function DocLinkForm({ folder, onAdd, onCancel }) {
  const [d, setD] = useState({ name: "", url: "", folder: folder || "" });
  const to = d.folder || docFolderOf(guessKindOf(d.name));
  const add = () => {
    if (!d.url.trim()) return;
    const url = /^https?:\/\//i.test(d.url.trim()) ? d.url.trim() : "https://" + d.url.trim();
    const name = d.name.trim() || url.replace(/^https?:\/\//, "").slice(0, 40);
    const guess = guessKindOf(name);
    onAdd({ id: uid(), type: "link", url, name, date: todayISO(), kind: guess && docFolderOf(guess) === to ? guess : docFolder(to).kind });
  };
  return (
    <React.Fragment>
      <TextIn label="Link" value={d.url} onChange={(v) => setD({ ...d, url: v })} placeholder="Drive, Docs or Dropbox link" autoFocus />
      <TextIn label="Name" value={d.name} onChange={(v) => setD({ ...d, name: v })} placeholder="Purchase contract" onKeyDown={(e) => e.key === "Enter" && add()} />
      <label className="dsc-link-f">
        <span>Folder</span>
        <select value={to} onChange={(e) => setD({ ...d, folder: e.target.value })} aria-label="Folder for the link">
          {DOC_FOLDERS.map((x) => (
            <option key={x.k} value={x.k}>
              {x.l}
            </option>
          ))}
        </select>
      </label>
      <div className="dsc-link-acts">
        <button style={btnGhost()} onClick={onCancel}>
          Cancel
        </button>
        <button style={btnPrimary()} onClick={add}>
          Add link to {docFolder(to).l}
        </button>
      </div>
    </React.Fragment>
  );
}

// ---------- Photo log ----------
// The project's photos folder in Drive (made the first time photos are added, from the phone or here), by the day
// each photo was taken. Thumbnails come from Drive; when the browser can't show Drive's thumbnail it reads the
// photo itself with the signed-in account.
// when a photo was taken: the camera's date; else a date in its file name ("WhatsApp Image 2026-11-20 at 07.25.40",
// "IMG_20261120_072540"); else a date in the name of a folder it's in ("20.11.2026": day first with dots, month first
// with slashes or dashes); else when it was uploaded
const phOk = (y, mo, d) => +y >= 2000 && +y <= 2099 && +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31;
const phPad = (x) => String(x).padStart(2, "0");
const photoNameDate = (name) => {
  const m = String(name || "").match(/(?:^|[\s_\-.(])(20\d{2})-?(\d{2})-?(\d{2})(?:\D{1,4}(\d{2})[.:\-]?(\d{2}))?/);
  if (!m || !phOk(m[1], m[2], m[3])) return "";
  if (/-WA\d+/i.test(name)) return `${m[1]}-${m[2]}-${m[3]}T12:00`; // WhatsApp's own count, not a time
  const hm = m[4] != null && +m[4] < 24 && +m[5] < 60 ? `T${m[4]}:${m[5]}` : "T12:00";
  return `${m[1]}-${m[2]}-${m[3]}${hm}`;
};
const photoFolderDate = (names) => {
  for (let i = (names || []).length - 1; i >= 0; i--) {
    const n = String(names[i] || "");
    let m = n.match(/(?:^|\D)(20\d{2})[-_.](\d{1,2})[-_.](\d{1,2})(?!\d)/);
    if (m && phOk(m[1], m[2], m[3])) return `${m[1]}-${phPad(m[2])}-${phPad(m[3])}T12:00`;
    m = n.match(/(?:^|\D)(\d{1,2})([./-])(\d{1,2})\2(20\d{2})(?!\d)/);
    if (m) {
      let [a, b] = [+m[1], +m[3]];
      const dayFirst = a > 12 || (b <= 12 && m[2] === ".");
      const [d, mo] = dayFirst ? [a, b] : [b, a];
      if (phOk(m[4], mo, d)) return `${m[4]}-${phPad(mo)}-${phPad(d)}T12:00`;
    }
  }
  return "";
};
const photoTaken = (p) => {
  const t = p.imageMediaMetadata && p.imageMediaMetadata.time;
  const m = String(t || "").match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  return photoNameDate(p.name) || photoFolderDate(p.path) || String(p.createdTime || p.modifiedTime || "").slice(0, 16);
};
const photoCache = {}; // folder id → { at, list }
// v113: videos sit with the photos (the project manager's video updates)
const isVideo = (p) => /^video\//.test((p && p.mimeType) || "");
const fmtDur = (ms) => {
  const t = Math.round(num(ms) / 1000);
  if (!(t > 0)) return "";
  const h = Math.floor(t / 3600),
    m = Math.floor((t % 3600) / 60),
    sec = t % 60;
  return h ? `${h}:${phPad(m)}:${phPad(sec)}` : `${m}:${phPad(sec)}`;
};
const mediaCount = (list) => {
  const v = list.filter(isVideo).length,
    ph = list.length - v;
  return [ph ? `${ph} photo${ph === 1 ? "" : "s"}` : "", v ? `${v} video${v === 1 ? "" : "s"}` : ""].filter(Boolean).join(", ") || "0 photos";
};
function DrivePhoto({ p, api, size, className, alt }) {
  const vid = isVideo(p);
  const [src, setSrc] = useState(() => (p.thumbnailLink ? p.thumbnailLink.replace(/=s\d+$/, `=s${size || 400}`) : ""));
  const [tried, setTried] = useState(false);
  const fallback = async () => {
    if (tried) return;
    setTried(true);
    // a video's picture comes only from Drive (reading the video itself would download all of it)
    if (vid) return setSrc("");
    try {
      const url = await api.blobUrl(p.id);
      if (url) setSrc(url);
    } catch (e) {}
  };
  useEffect(() => {
    if (!src) fallback();
  }, []);
  return src ? (
    <img className={className} src={src} alt={alt || p.name} loading="lazy" onError={fallback} referrerPolicy="no-referrer" />
  ) : (
    <span className={(className || "") + (vid ? " ph-novid" : " ph-wait")} />
  );
}
// a tile's picture, with a play mark and the length for a video
function MediaThumb({ p, api, size }) {
  return (
    <React.Fragment>
      <DrivePhoto p={p} api={api} size={size} />
      {isVideo(p) && (
        <React.Fragment>
          <span className="ph-play" aria-hidden="true">
            <Icon name="play" size={size > 300 ? 22 : 16} stroke={2.2} />
          </span>
          {fmtDur(p.videoMediaMetadata && p.videoMediaMetadata.durationMillis) && <span className="ph-dur">{fmtDur(p.videoMediaMetadata.durationMillis)}</span>}
        </React.Fragment>
      )}
    </React.Fragment>
  );
}
// v113: a video in the slideshow: streamed through the app's worker (plays at once, seeks), else read whole first
function DriveVideo({ p, api }) {
  const [src, setSrc] = useState("");
  const [st, setSt] = useState("start"); // start | play | loading | error
  const [pct, setPct] = useState(0);
  const whole = useRef(false);
  const alive = useRef(true);
  const readWhole = async () => {
    if (whole.current) return setSt("error");
    whole.current = true;
    setSrc("");
    setSt("loading");
    try {
      const url = await api.videoUrl(p, (x) => alive.current && setPct(x));
      if (!alive.current) return;
      setSrc(url);
      setSt("play");
    } catch (e) {
      if (alive.current) setSt("error");
    }
  };
  useEffect(() => {
    alive.current = true;
    (async () => {
      const s = api.streamUrl ? await api.streamUrl(p).catch(() => "") : "";
      if (!alive.current) return;
      if (s) {
        setSrc(s);
        setSt("play");
      } else readWhole();
    })();
    return () => {
      alive.current = false;
    };
  }, []);
  const drive = `https://drive.google.com/file/d/${p.id}/view`;
  if (st === "error")
    return (
      <div className="phl-vmsg">
        This video can't play here (its format, or the connection).{" "}
        <a href={drive} target="_blank" rel="noopener noreferrer">
          Play it in Drive
        </a>
      </div>
    );
  if (st !== "play" || !src)
    return (
      <div className="phl-vmsg">
        <Icon name="video" size={22} /> {st === "loading" ? `Loading the video… ${Math.round(pct * 100)}%` : "Opening the video…"}
      </div>
    );
  return <video className="phl-video" src={src} controls autoPlay playsInline preload="metadata" onError={readWhole} aria-label={p.name} />;
}
// v147: Undo and Redo move files in and out of Drive's trash: every photo list on screen reads its folder again
const photoListeners = new Set();
function photoRefreshAll() {
  Object.keys(photoCache).forEach((k) => delete photoCache[k]);
  photoListeners.forEach((f) => f());
}
function usePhotos(folderId, api) {
  const [state, setState] = useState(() => (folderId && photoCache[folderId] ? { list: photoCache[folderId].list, busy: false, err: "" } : { list: [], busy: !!folderId, err: "" }));
  const load = async (force) => {
    if (!folderId || !api) return;
    const c = photoCache[folderId];
    if (!force && c && Date.now() - c.at < 120000) return setState({ list: c.list, busy: false, err: "" });
    setState((s) => ({ ...s, busy: true, err: "" }));
    try {
      const list = await api.listImages(folderId);
      photoCache[folderId] = { at: Date.now(), list };
      setState({ list, busy: false, err: "" });
    } catch (e) {
      setState((s) => ({ ...s, busy: false, err: e.message || "Couldn't read the photos folder" }));
    }
  };
  useEffect(() => {
    load();
  }, [folderId]);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    const f = () => loadRef.current(true);
    photoListeners.add(f);
    return () => photoListeners.delete(f);
  }, []);
  return { ...state, reload: () => load(true) };
}
// v146: Select marks photos and videos (a tap on each, or a whole day); Delete moves the marked ones to Drive's trash,
// after a confirm (Drive keeps them there 30 days). Only what shows is deleted: a filter hides the rest of the marks.
function PhotoLog({ photosUrl, docs, api, connected, onUpload, onDelete, onGo }) {
  const folderId = driveFolderId(photosUrl);
  const ph = usePhotos(connected ? folderId : "", api);
  const [order, setOrder] = useState("new");
  const [show, setShow] = useState(null); // index in the sorted list
  const [busy, setBusy] = useState(false);
  const [sec, setSec] = useState("all"); // v101: a subfolder of the photos folder ("Before", "In the process"…)
  const [kind, setKind] = useState("all"); // v113: all | photos | videos
  const [prog, setProg] = useState(null); // v113: { i, n, x } while uploading
  const [pick, setPick] = useState(null); // v146: the marked ids while selecting, else null
  const [delBusy, setDelBusy] = useState(false);
  const [delMsg, setDelMsg] = useState("");
  const fileRef = useRef(null);
  // photos kept as documents (added before there was a photos folder, or when the link is an album)
  const asDocs = (docs || []).filter((d) => d.type === "drive_file" && /photo/i.test(d.kind || "") && /^image\//.test(d.mimeType || "image/"));
  const every = [
    ...ph.list.map((p) => ({ ...p, at: photoTaken(p) })),
    ...asDocs.filter((d) => !ph.list.some((p) => p.id === d.driveFileId)).map((d) => ({ id: d.driveFileId, name: d.name, mimeType: d.mimeType, at: d.date || "", doc: true, sec: "" })),
  ];
  // the subfolders, in the order their photos were taken (Before, In the process, After); photos in the folder
  // itself are "Other" when there are subfolders
  const secs = [];
  every.forEach((p) => {
    const k = p.sec || "";
    const g = secs.find((x) => x.k === k);
    if (g) {
      g.n++;
      if (p.at && (!g.first || p.at < g.first)) g.first = p.at;
    } else secs.push({ k, n: 1, first: p.at || "", id: p.secId || "" });
  });
  secs.sort((a, b) => (a.k === "") - (b.k === "") || (a.first || "9").localeCompare(b.first || "9"));
  const hasSecs = secs.some((x) => x.k);
  const on = hasSecs && secs.some((x) => x.k === sec) ? sec : "all";
  const hasVid = every.some(isVideo);
  const kd = hasVid ? kind : "all";
  const all = every
    .filter((p) => (on === "all" || (p.sec || "") === on) && (kd === "all" || (kd === "videos") === isVideo(p)))
    .sort((a, b) => (order === "new" ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at)));
  const into = on !== "all" && on ? (secs.find((x) => x.k === on) || {}).id : "";
  const days = [];
  all.forEach((p, i) => {
    const d = (p.at || "").slice(0, 10) || "Undated";
    if (!days.length || days[days.length - 1].d !== d) days.push({ d, items: [] });
    days[days.length - 1].items.push({ p, i });
  });
  const picked = pick ? all.filter((p) => pick.includes(p.id)) : [];
  const allPicked = !!pick && all.length > 0 && picked.length === all.length;
  const togglePick = (ids, on) => setPick((cur) => (on ? [...(cur || []).filter((x) => !ids.includes(x)), ...ids] : (cur || []).filter((x) => !ids.includes(x))));
  const startPick = () => {
    setDelMsg("");
    setPick([]);
  };
  useEffect(() => {
    if (!pick) return;
    const k = (e) => e.key === "Escape" && setPick(null);
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [!!pick]);
  const delPicked = async () => {
    if (!picked.length || !onDelete) return;
    const what = mediaCount(picked);
    if (!window.confirm(`Delete ${picked.length === 1 ? `"${picked[0].name}"` : what}?\n\n${picked.length === 1 ? "It moves" : "They move"} to the trash in Google Drive and leave${picked.length === 1 ? "s" : ""} the Photo log. Drive keeps ${picked.length === 1 ? "it" : "them"} in its trash for 30 days, where you can restore ${picked.length === 1 ? "it" : "them"}.`)) return;
    setDelBusy(true);
    setDelMsg("");
    let r = { ok: [], failed: [] };
    try {
      r = (await onDelete(picked)) || r;
    } catch (e) {
      r = { ok: [], failed: picked.map((p) => ({ id: p.id, name: p.name, err: e.message })) };
    }
    setDelBusy(false);
    const failed = r.failed || [];
    if (failed.length) {
      setPick(failed.map((f) => f.id));
      setDelMsg(`${failed.length === 1 ? `"${failed[0].name}" wasn't` : `${failed.length} weren't`} deleted: Drive refused${/403/.test(failed.map((f) => f.err).join(" ")) ? " (only the file's owner can delete it)" : ""}. ${failed.length === 1 ? "It's" : "They're"} still marked.`);
    } else setPick(null);
    ph.reload();
  };
  // v155: on a phone the photos turn with a swipe, and Back closes the slideshow (it left the whole screen)
  useBackClose(show != null, () => setShow(null));
  const big = useRef(null);
  const t0 = useRef(null);
  const slide = (x) => {
    if (big.current) big.current.style.transform = x ? `translateX(${x}px)` : "";
  };
  const swipe = {
    onTouchStart: (e) => {
      const p = e.touches[0];
      const v = e.target.tagName === "VIDEO" ? e.target.getBoundingClientRect() : null;
      const zoomed = window.visualViewport && window.visualViewport.scale > 1.05; // it moves the photo then
      t0.current = e.touches.length === 1 && !zoomed && !(v && p.clientY > v.bottom - 64) ? { x: p.clientX, y: p.clientY, dx: 0, dy: 0 } : null;
    },
    onTouchMove: (e) => {
      const s = t0.current;
      if (!s) return;
      if (e.touches.length > 1) return (t0.current = null), slide(0);
      s.dx = e.touches[0].clientX - s.x;
      s.dy = e.touches[0].clientY - s.y;
      slide(Math.abs(s.dx) > Math.abs(s.dy) ? s.dx : 0);
    },
    onTouchEnd: () => {
      const s = t0.current;
      t0.current = null;
      slide(0);
      if (!s || Math.abs(s.dx) < 45 || Math.abs(s.dx) < 1.5 * Math.abs(s.dy)) return;
      setShow((i) => Math.max(0, Math.min(all.length - 1, i + (s.dx < 0 ? 1 : -1))));
    },
  };
  useEffect(() => {
    if (show == null) return;
    const k = (e) => {
      if (e.key === "Escape") setShow(null);
      // the arrows seek in a video that has the focus
      if (e.target && e.target.tagName === "VIDEO") return;
      if (e.key === "ArrowRight") setShow((i) => Math.min(all.length - 1, i + 1));
      if (e.key === "ArrowLeft") setShow((i) => Math.max(0, i - 1));
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [show, all.length]);
  const upload = async (files) => {
    if (!files.length) return;
    setBusy(true);
    setProg({ i: 0, n: files.length, x: 0 });
    await onUpload(files, into || undefined, (i, x) => setProg({ i, n: files.length, x }));
    setBusy(false);
    setProg(null);
    ph.reload();
  };
  const dayLabel = (d) => (d === "Undated" ? d : fmtDay(d));
  const cur = show != null ? all[show] : null;
  return (
    <div className="phl">
      <ProjHead
        icon="camera"
        tone="teal"
        title="Photo log"
        sub="The project's photos and videos, by the day they were taken: the house before, during and after the work."
        right={
          <div className="dsc-acts">
            {hasVid && (
              <div className="seg" role="group" aria-label="Show">
                {[
                  ["all", "All"],
                  ["photos", "Photos"],
                  ["videos", "Videos"],
                ].map(([k, l]) => (
                  <button key={k} className={kd === k ? "on" : ""} onClick={() => setKind(k)} aria-pressed={kd === k}>
                    {l}
                  </button>
                ))}
              </div>
            )}
            {all.length > 1 && (
              <div className="seg" role="group" aria-label="Order">
                <button className={order === "new" ? "on" : ""} onClick={() => setOrder("new")} aria-pressed={order === "new"}>
                  Newest first
                </button>
                <button className={order === "old" ? "on" : ""} onClick={() => setOrder("old")} aria-pressed={order === "old"}>
                  Oldest first
                </button>
              </div>
            )}
            {all.length > 0 && connected && onDelete && !pick && (
              <button style={btnGhost()} onClick={startPick} data-act="select">
                <Icon name="check" size={14} /> Select
              </button>
            )}
            {all.length > 0 && (
              <button style={btnGhost()} onClick={() => setShow(0)}>
                <Icon name="expand" size={14} /> Slideshow
              </button>
            )}
            <button style={btnPrimary()} disabled={!connected || busy} onClick={() => fileRef.current && fileRef.current.click()}>
              <Icon name="camera" size={14} />{" "}
              {busy
                ? prog && prog.n > 1
                  ? `Uploading ${prog.i + 1} of ${prog.n}${prog.x > 0 ? ` · ${Math.round(prog.x * 100)}%` : ""}…`
                  : `Uploading${prog && prog.x > 0 ? ` · ${Math.round(prog.x * 100)}%` : ""}…`
                : into
                  ? `Add photos and videos to ${on}`
                  : "Add photos and videos"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={folderId || !photosUrl ? "image/*,video/*" : "image/*"}
              multiple
              style={{ display: "none" }}
              aria-label="Choose photos and videos"
              onChange={(e) => {
                const list = Array.from(e.target.files || []);
                e.target.value = "";
                upload(list);
              }}
            />
          </div>
        }
      />
      {!connected ? (
        <section className="dcard pt-empty">Connect Google Drive to see the project's photos.</section>
      ) : (
        <React.Fragment>
          <div className="phl-src">
            {folderId ? (
              <React.Fragment>
                <Icon name="folder" size={14} /> From the project's photos folder in Drive.{" "}
                <a href={photosUrl} target="_blank" rel="noopener noreferrer">
                  Open the folder
                </a>
                {" · "}
                <button className="link-btn" onClick={ph.reload}>
                  Refresh
                </button>
              </React.Fragment>
            ) : photosUrl ? (
              <React.Fragment>
                The project's photos link isn't a Drive folder, so its photos can't show here.{" "}
                <a href={photosUrl} target="_blank" rel="noopener noreferrer">
                  Open the album
                </a>
                . Photos added here are kept with the project's documents.{" "}
                <button className="link-btn" onClick={() => onGo("property")}>
                  Change the link
                </button>
              </React.Fragment>
            ) : (
              <React.Fragment>No photos folder yet: the first photos you add make one in the deals folder on Drive.</React.Fragment>
            )}
          </div>
          {hasSecs && (
            <div className="lg-chips phl-secs" role="group" aria-label="Folder">
              <button className={"lg-chip" + (on === "all" ? " on" : "")} onClick={() => setSec("all")} aria-pressed={on === "all"}>
                All <em>{every.length}</em>
              </button>
              {secs.map((x) => (
                <button key={x.k || "-"} className={"lg-chip" + (on === x.k ? " on" : "")} onClick={() => setSec(x.k)} aria-pressed={on === x.k} data-sec={x.k}>
                  {x.k || "Other"} <em>{x.n}</em>
                </button>
              ))}
            </div>
          )}
          {pick && (
            <div className="phl-pick" role="region" aria-label="Selected">
              <span className="phl-pick-n">{picked.length ? `${picked.length} selected · ${mediaCount(picked)}` : "Tap photos and videos to mark them"}</span>
              <button className="link-btn" onClick={() => togglePick(all.map((p) => p.id), !allPicked)}>
                {allPicked ? "Clear all" : "Select all"}
              </button>
              <span className="phl-pick-sp" />
              <button style={btnGhost()} onClick={() => setPick(null)} disabled={delBusy}>
                Cancel
              </button>
              <button className="phl-del" style={{ ...btnGhost("#B91C1C"), borderColor: "#FCA5A5" }} disabled={!picked.length || delBusy} onClick={delPicked} data-act="delete">
                <Icon name="trash" size={14} /> {delBusy ? "Deleting…" : picked.length ? `Delete ${picked.length}` : "Delete"}
              </button>
            </div>
          )}
          {delMsg && <div className="tk-err">{delMsg}</div>}
          {ph.err && <div className="tk-err">{ph.err}</div>}
          {ph.busy && !all.length && <section className="dcard pt-empty">Reading the photos folder…</section>}
          {!ph.busy && !all.length && !ph.err && <section className="dcard pt-empty">{kd === "videos" ? "No videos here." : kd === "photos" ? "No photos here." : "No photos yet. Add the before photos to start the log."}</section>}
          {days.map((g) => (
            <section key={g.d} className="dcard phl-day">
              <div className="phl-day-h">
                {dayLabel(g.d)} <em>{mediaCount(g.items.map((x) => x.p))}</em>
                {pick &&
                  (() => {
                    const ids = g.items.map((x) => x.p.id);
                    const on = ids.every((id) => pick.includes(id));
                    return (
                      <button className="link-btn phl-day-pick" onClick={() => togglePick(ids, !on)}>
                        {on ? "Clear the day" : "Select the day"}
                      </button>
                    );
                  })()}
              </div>
              <div className="phl-grid">
                {g.items.map(({ p, i }) => (
                  <button
                    key={p.id}
                    className={"phl-ph" + (isVideo(p) ? " vid" : "") + (pick ? " picking" : "") + (pick && pick.includes(p.id) ? " picked" : "")}
                    onClick={() => (pick ? togglePick([p.id], !pick.includes(p.id)) : setShow(i))}
                    title={(p.path && p.path.length ? p.path.join(" / ") + " / " : "") + p.name}
                    data-photo={p.id}
                    aria-pressed={pick ? pick.includes(p.id) : undefined}
                    aria-label={pick ? `Mark ${p.name}` : isVideo(p) ? `Play the video ${p.name}` : undefined}
                  >
                    <MediaThumb p={p} api={api} size={400} />
                    {pick && (
                      <span className="phl-mark" aria-hidden="true">
                        {pick.includes(p.id) && <Icon name="check" size={14} stroke={3} />}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </React.Fragment>
      )}
      {cur && (
        <div className="phl-show no-print" role="dialog" aria-label="Slideshow" onClick={() => setShow(null)} {...swipe}>
          <div className="phl-show-top" onClick={(e) => e.stopPropagation()}>
            <span>
              {show + 1} of {all.length} · {cur.at ? dayLabel(cur.at.slice(0, 10)) : ""}
              {cur.path && cur.path.length ? ` · ${cur.path.join(" / ")}` : ""} · {cur.name}
            </span>
            <a href={`https://drive.google.com/file/d/${cur.id}/view`} target="_blank" rel="noopener noreferrer">
              Open in Drive
            </a>
            <button className="phl-x" onClick={() => setShow(null)} aria-label="Close the slideshow">
              <Icon name="x" size={18} />
            </button>
          </div>
          <button className="phl-nav prev" disabled={show === 0} onClick={(e) => (e.stopPropagation(), setShow(show - 1))} aria-label="Previous photo">
            <Icon name="back" size={22} />
          </button>
          <div className="phl-big" ref={big} onClick={(e) => e.stopPropagation()}>
            {isVideo(cur) ? <DriveVideo key={cur.id} p={cur} api={api} /> : <DrivePhoto key={cur.id} p={cur} api={api} size={1600} className="phl-img" />}
          </div>
          <button className="phl-nav next" disabled={show === all.length - 1} onClick={(e) => (e.stopPropagation(), setShow(show + 1))} aria-label="Next photo">
            <Icon name="chevron" size={22} />
          </button>
        </div>
      )}
    </div>
  );
}
// the Overview's latest photos
function LatestPhotos({ photosUrl, api, connected, onGo }) {
  const folderId = driveFolderId(photosUrl);
  const ph = usePhotos(connected ? folderId : "", api);
  if (!folderId || !connected) return null;
  const list = ph.list.map((p) => ({ ...p, at: photoTaken(p) })).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <OvCard icon="camera" title="Latest photos" tone="teal" onOpen={() => onGo("photos")} openLabel="Photo log">
      {list.length === 0 ? (
        <div className="dcard-empty">{ph.busy ? "Reading the photos folder…" : "No photos yet."}</div>
      ) : (
        <div className="ov-photos">
          {list.slice(0, 6).map((p) => (
            <button key={p.id} className={isVideo(p) ? "vid" : ""} onClick={() => onGo("photos")} title={p.name}>
              <MediaThumb p={p} api={api} size={240} />
            </button>
          ))}
        </div>
      )}
      {list.length > 6 && <div className="ov-photos-n">{mediaCount(list)}</div>}
    </OvCard>
  );
}

// ---------- Profit statement ----------
// Income less every cost by category, against the plan the deal was bought on. Until the sale it's projected
// (the Forecast tab's main scenario); after it, final (the ledger and the sale price).
const PS_ROWS = [
  ["acquisition", "Purchase and closing", (a) => a.cat === "Acquisition"],
  ["rehab", "Rehab", (a) => a.cat === "Rehab / Construction"],
  ["pm", "Project management", (a) => a.tag === "pm_fee"],
  ["holding", "Holding", (a) => a.cat === "Holding"],
  ["financing", "Financing", (a) => a.cat === "Financing"],
  ["selling", "Selling", (a) => a.cat === "Selling"],
  ["other", "Other", (a) => a.tag !== "pm_fee" && (a.cat === "Services" || a.cat === "Other" || !ACTUAL_CATS.includes(a.cat))],
];
function ProfitStatement({ address, stage, mgmt, actuals, actualSale, m, uwBaseline, fc, plan, inputs, onGo }) {
  const [open, setOpen] = useState({});
  const sold = stage === "sold" && num(actualSale) > 0;
  const rowsAct = {};
  PS_ROWS.forEach(([k, , test]) => (rowsAct[k] = (actuals || []).filter(test).reduce((t, a) => t + amtOf(a), 0)));
  const totAct = Object.values(rowsAct).reduce((t, v) => t + v, 0);
  const income = sold ? num(actualSale) : fc ? fc.price : plan.price;
  const rowsEnd = sold || !fc ? rowsAct : fc.rows;
  const totEnd = sold || !fc ? totAct : fc.total;
  const profit = sold ? income - totAct : fc ? fc.profit : null;
  // v155: against the plan, in words: "+$25,000" was good on the sale price and bad on the rehab
  const off = (v) =>
    v == null ? (
      ""
    ) : Math.abs(v) < 0.5 ? (
      "as planned"
    ) : (
      <React.Fragment>
        {fmt(Math.abs(v))} <i>{v > 0 ? "over" : "under"}</i>
      </React.Fragment>
    );
  const offPlan = (v) => (Math.abs(v) < 0.5 ? "as planned" : `${fmt(Math.abs(v))} ${v > 0 ? "over" : "under"} the plan`);
  const close = mgmt.closing && mgmt.closing.date;
  const end = sold ? mgmt.sale.date : fc ? fc.saleDate : "";
  const held = close && end ? finDays(close, end) : null;
  const roi = profit != null && totEnd > 0 ? profit / totEnd : null;
  const planRoi = plan.total > 0 ? plan.profit / plan.total : null;
  // v151: final only when nothing is missing from it
  const miss = sold ? saleMissing({ mgmt, actuals, m, inputs }) : [];
  const status = sold ? (miss.length ? "Not final" : "Final") : fc ? "Projected" : "Plan only";
  const entriesOf = (test) => (actuals || []).filter(test).slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  // rehab by the contractor's stage the expense is assigned to
  const stageOf = (a) => {
    const id = String(a.bl || "").replace(/^ms:/, "");
    const ms = (mgmt.rehab.milestones || []).find((x) => x.id === id);
    return ms ? ms.label : "";
  };
  const printing = usePrinting();
  const printDoc = () => {
    const mid = !sold && fc;
    const against = (v) => (Math.abs(v) < 0.5 ? "as planned" : `${fmt(Math.abs(v))} ${v > 0 ? "over" : "under"}`);
    const line = (l, p, led, end, v) => [l, prtMoney(p), led == null ? "" : prtMoney(led), ...(mid ? [prtMoney(end)] : []), v == null ? "" : against(v)];
    return {
      address,
      title: "Profit statement",
      sub: status,
      facts: [
        ["Net profit", profit == null ? "—" : prtMoney(profit), profit == null ? "" : offPlan(profit - plan.profit)],
        ["Return on cost", roi == null ? "—" : pct(roi), planRoi == null ? "" : `plan ${pct(planRoi)}`],
        [sold ? "Sold for" : "Sale price", fmt(income), `plan ${fmt(plan.price)}`],
        ["Total cost", fmt(totEnd), `plan ${fmt(plan.total)}`],
      ],
      lines: [
        `${close ? `Bought ${fmtDate(close)}` : "Not bought yet"}${sold ? `, sold ${fmtDate(mgmt.sale.date)}` : fc ? `, sale expected ${fmtDate(fc.saleDate)}` : ""}${held != null ? `, ${held} days held` : ""}.`,
        ...(miss.length ? [`Still missing from this profit: ${miss.map((x) => x.text.replace(/\.$/, "")).join("; ")}.`] : []),
      ],
      rows: [
        {
          h: "Income and costs",
          cols: ["", uwBaseline ? "Original plan" : "Plan", sold ? "Actual" : "Spent so far", ...(mid ? ["To the sale"] : []), "Against the plan"],
          al: mid ? "lnnnn" : "lnnn",
          rows: [
            line("Sale price", plan.price, sold ? income : null, income, income - plan.price),
            ...PS_ROWS.reduce(
              (out, [k, l, test]) => [
                ...out,
                line(l, plan.rows[k], rowsAct[k], rowsEnd[k], rowsEnd[k] - plan.rows[k]),
                ...(open[k] ? entriesOf(test).map((a) => Object.assign([`${a.date ? `${fmtDate(a.date)} ` : ""}${a.label || a.cat}${a.unpaid ? " (not paid yet)" : ""}`, "", prtMoney(amtOf(a)), ...(mid ? [""] : []), ""], { k: "in" })) : []),
              ],
              [],
            ),
            Object.assign(line("Total cost", plan.total, totAct, totEnd, totEnd - plan.total), { k: "sub" }),
          ],
          total: line("Net profit", plan.profit, sold ? income - totAct : null, fc && fc.profit, profit == null ? null : profit - plan.profit),
        },
      ],
    };
  };
  return (
    <div className="ps">
      {printing && <PrintDoc doc={printDoc()} />}
      <ProjHead
        icon="dollar"
        tone="green"
        title="Profit statement"
        sub={sold ? `The ${miss.length ? "result so far" : "final result"}: the sale less every cost on the ledger, against the plan the deal was bought on.` : "The result as it stands: costs on the ledger so far plus the forecast's costs to the sale, against the plan the deal was bought on."}
        right={
          <button className="no-print" style={btnGhost()} onClick={() => window.print()}>
            <Icon name="print" size={14} /> Print or save as PDF
          </button>
        }
      />
      <section className="dcard ps-card">
        <div className="ps-top">
          <div>
            <div className="ps-addr">{address || "New deal"}</div>
            <div className="ps-sub">
              {close ? `Bought ${fmtDate(close)}` : "Not bought yet"}
              {sold ? `, sold ${fmtDate(mgmt.sale.date)}` : fc ? `, sale expected ${fmtDate(fc.saleDate)}` : ""}
              {held != null ? `, ${held} days held` : ""}
            </div>
          </div>
          <span className={"ps-badge " + status.toLowerCase().replace(/\s/g, "")}>{status}</span>
        </div>
        {miss.length > 0 && (
          <div className="ps-miss" role="note">
            <b>Still missing from this profit</b>
            <ul className="miss-list">
              {miss.map((x) => (
                <li key={x.key}>{x.text}</li>
              ))}
            </ul>
            <button className="link-btn no-print" onClick={() => onGo("expenses")}>
              Open Expenses
            </button>
          </div>
        )}
        <div className="ps-kpis">
          <div>
            <span>Net profit</span>
            <b className={profit != null && profit < 0 ? "neg" : ""}>{profit == null ? "—" : fmt(profit)}</b>
            <em>{profit == null ? "" : offPlan(profit - plan.profit)}</em>
          </div>
          <div>
            <span>Return on cost</span>
            <b>{roi == null ? "—" : pct(roi)}</b>
            <em>{planRoi == null ? "" : `plan ${pct(planRoi)}`}</em>
          </div>
          <div>
            <span>{sold ? "Sold for" : "Sale price"}</span>
            <b>{fmt(income)}</b>
            <em>{`plan ${fmt(plan.price)}`}</em>
          </div>
          <div>
            <span>Total cost</span>
            <b>{fmt(totEnd)}</b>
            <em>{`plan ${fmt(plan.total)}`}</em>
          </div>
        </div>
        <div className="ps-tw">
          <table className={"ps-tbl" + (!sold && fc ? " has-fc" : "")}>
            <thead>
              <tr>
                <th />
                <th>
                  <span className="ps-hl">{uwBaseline ? "Original plan" : "Plan"}</span>
                  <span className="ps-hs">Plan</span>
                </th>
                <th className="ps-led">
                  <span className="ps-hl">On the ledger</span>
                  <span className="ps-hs">Ledger</span>
                </th>
                {!sold && fc && (
                  <th>
                    <span className="ps-hl">Projected to the sale</span>
                    <span className="ps-hs">Projected</span>
                  </th>
                )}
                <th>
                  <span className="ps-hl">Against the plan</span>
                  <span className="ps-hs">Vs plan</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="ps-inc">
                <td>Sale price</td>
                <td>{fmt(plan.price)}</td>
                <td className="ps-led">{sold ? fmt(income) : "—"}</td>
                {!sold && fc && <td>{fmt(income)}</td>}
                <td className={income - plan.price >= 0 ? "pos" : "neg"}>{off(income - plan.price)}</td>
              </tr>
              {PS_ROWS.map(([k, l, test]) => {
                const v = rowsEnd[k] - plan.rows[k];
                const list = entriesOf(test);
                return (
                  <React.Fragment key={k}>
                    <tr className={"ps-row" + (open[k] ? " open" : "")}>
                      <td>
                        {list.length ? (
                          <button className="ps-exp" onClick={() => setOpen({ ...open, [k]: !open[k] })} aria-expanded={!!open[k]}>
                            <Icon name="chevron" size={13} /> {l} <em>{list.length}</em>
                          </button>
                        ) : (
                          <span className="ps-l">{l}</span>
                        )}
                      </td>
                      <td>{fmt(plan.rows[k])}</td>
                      <td className="ps-led">{fmt(rowsAct[k])}</td>
                      {!sold && fc && <td>{fmt(rowsEnd[k])}</td>}
                      <td className={Math.abs(v) < 1 ? "" : v <= 0 ? "pos" : "neg"}>{off(v)}</td>
                    </tr>
                    {open[k] &&
                      list.map((a) => (
                        <tr key={a.id} className="ps-entry">
                          <td>
                            {a.label || a.cat}
                            <small>
                              {a.date ? fmtDate(a.date) : ""}
                              {k === "rehab" && stageOf(a) ? ` · ${stageOf(a)}` : ""}
                              {a.unpaid ? " · not paid yet" : ""}
                            </small>
                          </td>
                          <td />
                          <td className="ps-led">{fmt(amtOf(a))}</td>
                          {!sold && fc && <td />}
                          <td />
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}
              <tr className="ps-tot">
                <td>Total cost</td>
                <td>{fmt(plan.total)}</td>
                <td className="ps-led">{fmt(totAct)}</td>
                {!sold && fc && <td>{fmt(totEnd)}</td>}
                <td className={totEnd - plan.total <= 0 ? "pos" : "neg"}>{off(totEnd - plan.total)}</td>
              </tr>
              <tr className="ps-net">
                <td>Net profit</td>
                <td>{fmt(plan.profit)}</td>
                <td className="ps-led">{sold ? fmt(income - totAct) : "—"}</td>
                {!sold && fc && <td>{fmt(fc.profit)}</td>}
                <td className={profit == null ? "" : profit - plan.profit >= 0 ? "pos" : "neg"}>{profit == null ? "" : off(profit - plan.profit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="ps-foot no-print">
          {sold
            ? "From the ledger and the sale price. A cost that's missing goes on the ledger, on Expenses."
            : fc
              ? `Projected with the forecast${fc.name ? ` (${fc.name})` : ""}: its sale price, sale date and costs to come. Change them on the Forecast tab.`
              : "The deal isn't bought yet: the plan is the Flip analysis."}{" "}
          <button className="link-btn" onClick={() => onGo(sold || !fc ? "expenses" : "forecast")}>
            {sold || !fc ? "Open Expenses" : "Open the Forecast"}
          </button>
        </div>
      </section>
    </div>
  );
}

// ---------- the dashboards' Map ----------
// Each deal on a map, in its stage's color. Coordinates come from the Census geocoder (OpenStreetMap when it
// doesn't know the address) and are kept in this browser, so each address is looked up once.
const GEO_KEY = "kappa_geo_v1";
const readGeo = () => {
  try {
    const g = JSON.parse(localStorage.getItem(GEO_KEY) || "{}") || {};
    Object.keys(g).forEach((k) => g[k] === "none" && delete g[k]); // v154: misses kept until now
    return g;
  } catch (e) {
    return {};
  }
};
const writeGeo = (g) => {
  try {
    localStorage.setItem(GEO_KEY, JSON.stringify(g));
  } catch (e) {}
};
let leafletLoading = null;
function loadLeaflet() {
  if (window.L && window.L.map) return Promise.resolve(window.L);
  if (leafletLoading) return leafletLoading;
  const style = (href, next) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = href;
    if (next) css.onerror = () => (css.remove(), style(next));
    document.head.appendChild(css);
  };
  const at = "https://unpkg.com/leaflet@1.9.4/dist/";
  style("lib/leaflet-1.9.4/leaflet.css", at + "leaflet.css");
  leafletLoading = loadLib("lib/leaflet-1.9.4/leaflet.js", at + "leaflet.js", () => window.L && window.L.map && window.L, "The map couldn't load. Check the connection and try again.").catch((e) => {
    leafletLoading = null;
    throw e;
  });
  return leafletLoading;
}
// v156: a pin's window opens beside the zoom buttons, not under them, also on a narrow map
const mapPop = (box) => ({ maxWidth: Math.max(180, Math.min(300, ((box && box.clientWidth) || 416) - 116)), autoPanPaddingTopLeft: [54, 12], autoPanPaddingBottomRight: [12, 12] });
function DealMap({ deals, onOpen }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [geo, setGeo] = useState(readGeo);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(0);
  const [again, setAgain] = useState(0);
  const missed = useRef(new Set()); // v154: not found this time: asked again with Try again, or when the map is opened again
  const addrOf = (d) => String((d.f && d.f.name) || "").replace(/\.json$/i, "");
  // look up the addresses the browser doesn't know yet, one at a time
  useEffect(() => {
    let stop = false;
    (async () => {
      const g = { ...readGeo() };
      const todo = deals.map(addrOf).filter((a) => a && !g[a] && !missed.current.has(a));
      setBusy(todo.length);
      for (const a of todo) {
        if (stop) return;
        let r = null;
        try {
          r = await utilGeocode(a, []);
        } catch (e) {}
        // (a miss used to be kept in the browser for good, so one bad minute of the map service lost the houses)
        if (r && r.lat) {
          g[a] = [r.lat, r.lon];
          writeGeo(g);
        } else missed.current.add(a);
        if (!stop) {
          setGeo({ ...g });
          setBusy((n) => Math.max(0, n - 1));
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [deals.map(addrOf).join("|"), again]);
  useEffect(() => {
    let alive = true;
    loadLeaflet()
      .then((L) => {
        if (!alive || !box.current) return;
        if (!mapRef.current) {
          mapRef.current = L.map(box.current, { scrollWheelZoom: false });
          L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(mapRef.current);
          mapRef.current._dbLayer = L.layerGroup().addTo(mapRef.current);
        }
        const map = mapRef.current;
        const layer = map._dbLayer;
        layer.clearLayers();
        const pts = [];
        deals.forEach((d) => {
          const c = geo[addrOf(d)];
          if (!Array.isArray(c)) return;
          const st = (d.s && d.s.st) || "analyzing";
          const meta = stageMeta(st);
          const mk = L.circleMarker(c, { radius: 9, color: "#fff", weight: 2, fillColor: meta.color, fillOpacity: 0.95 });
          const el = document.createElement("div");
          el.className = "map-pop";
          const b = document.createElement("b");
          b.textContent = splitAddress(addrOf(d))[0];
          const sub = document.createElement("span");
          const v = dealProfit(d.s);
          const p = v == null ? "" : `${d.s.ap != null ? "actual" : ACTIVE_STAGES.includes(d.s.st) ? "forecast" : "projected"} ${fmt(v)}`;
          sub.textContent = `${meta.label}${p ? `, ${p}` : ""}`;
          const go = document.createElement("button");
          go.textContent = "Open the project";
          go.onclick = () => onOpen(d.f);
          el.appendChild(b);
          el.appendChild(sub);
          el.appendChild(go);
          mk.bindPopup(el, mapPop(box.current));
          mk.bindTooltip(splitAddress(addrOf(d))[0]);
          mk.addTo(layer);
          pts.push(c);
        });
        if (pts.length === 1) map.setView(pts[0], 14);
        else if (pts.length > 1) map.fitBounds(pts, { padding: [36, 36], maxZoom: 14 });
        else map.setView([41.0, -84.0], 6);
        setTimeout(() => map.invalidateSize(), 50);
      })
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [geo, deals.map((d) => d.f.id + ":" + ((d.s && d.s.st) || "")).join("|")]);
  useEffect(
    () => () => {
      if (mapRef.current) mapRef.current.remove();
      mapRef.current = null;
    },
    [],
  );
  const notFound = deals.filter((d) => !Array.isArray(geo[addrOf(d)]) && missed.current.has(addrOf(d)));
  const retry = () => {
    missed.current.clear();
    setAgain((n) => n + 1);
  };
  const stages = [...new Set(deals.map((d) => (d.s && d.s.st) || "analyzing"))];
  return (
    <section className="dcard dmap">
      <div className="dmap-legend">
        {stages.map((st) => (
          <span key={st} style={stageVars(st)}>
            <i />
            {stageMeta(st).label}
          </span>
        ))}
        {busy > 0 && <em>Finding {busy} address{busy === 1 ? "" : "es"}…</em>}
        {notFound.length > 0 && (
          <em title={notFound.map(addrOf).join("\n")}>
            {notFound.length} not found on the map{" "}
            {!busy && (
              <button className="link-btn" onClick={retry}>
                Try again
              </button>
            )}
          </em>
        )}
      </div>
      {err ? <div className="pt-empty">{err}</div> : <div className="dmap-box" ref={box} aria-label="Map of the deals" />}
    </section>
  );
}

// ---------- Property data from public records (v98: the county's own records, free) ----------
// The county auditor / fiscal officer publishes its parcel records as an open map service (ArcGIS REST): owner,
// parcel, value, last sale and, where the county keeps them, living area, rooms and year built. No key, no cost.
// One lookup per address, kept with the deal; "Refresh" reads again. Counties without their own service here fall
// back to the state's parcel layer (Ohio: OGRIP statewide parcels; Indiana: IndianaMap parcels).
const PR_URL = {
  // v154: the Fiscal Officer's own parcels, brought up to date every day. The county closed the older map to the public.
  cuy: "https://gis.cuyahogacounty.gov/server/rest/services/CCFO/Parcel_Fabric_Taxparcels/FeatureServer/0",
  lake: "https://gis.lakecountyohio.gov/arcgis/rest/services/GIS/GIS_Parcels_WGS84/FeatureServer/0",
  indy: "https://gis.indy.gov/server/rest/services/MapIndy/MapIndyProperty/MapServer/10",
  ohio: "https://services2.arcgis.com/MlJ0G8iWUyC7jAmu/arcgis/rest/services/OhioStatewidePacels_full_view/FeatureServer/0",
  indiana: "https://gisdata.in.gov/server/rest/services/Hosted/Parcel_Boundaries_of_Indiana_2025/FeatureServer/0",
};
// a query on a county's layer: a plain request first; JSONP when the browser can't read the answer (no CORS)
const prQuery = async (url, params) => (await prFeatures(url, params)).map((f) => f.attributes || {});
async function prFeatures(url, params) {
  const qs = Object.entries({ outFields: "*", returnGeometry: "false", f: "json", ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  const full = `${url}/query?${qs}`;
  let j;
  try {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
    const r = await fetch(full, ctl ? { signal: ctl.signal } : undefined);
    if (timer) clearTimeout(timer);
    if (!r.ok) throw Object.assign(new Error(`answered ${r.status}`), { http: r.status });
    j = await r.json();
  } catch (e) {
    if (e.http) throw e;
    j = await utilJsonp(full, "callback", 15000);
  }
  // an answer without a list isn't "nothing there"
  if (!j || j.error || !Array.isArray(j.features)) throw new Error((j && j.error && j.error.message) || "no answer");
  return j.features;
}
const prUp = (v) => String(v == null ? "" : v).trim().toUpperCase();
const prCore = (name) => prUp(name).replace(/^(\d+)(ST|ND|RD|TH)$/, "$1");
const prSql = (v) => String(v).replace(/'/g, "''");
const prDirs = { NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W", N: "N", S: "S", E: "E", W: "W", NE: "NE", NW: "NW", SE: "SE", SW: "SW" };
// v154: the house a record has to be of. The whole street name counts, and so does the unit: only the name's first word
// was compared, so "123 Park Ave" could bring the record of "123 Parkview Dr", and apartment 4 the one of apartment 1.
// The address is read as it was typed and as the Census geocoder writes it; core: the name's longest word, to ask by.
function prWant(address, geo) {
  const a = String(address || "").trim();
  const typed = slStreet(a);
  const found = geo && geo.source === "US Census geocoder" ? slStreet(geo.matched) : {};
  const want = [found.no && found.no === typed.no && found.name ? { ...found, unit: typed.unit, suf: found.suf || (found.name === typed.name ? typed.suf : "") } : null, typed].filter((s) => s && s.no && s.name);
  const words = want.length ? want[0].words : [];
  const core = words.slice().sort((x, y) => y.length - x.length)[0] || "";
  const zip = ((geo && geo.parts && geo.parts.zip) || (a.match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/) || [])[1] || "").slice(0, 5);
  const noUnit = (t) => String(t || "").replace(/\s+UNIT\s+\S+(?=\s|,|$)/i, "");
  return {
    num: typed.no,
    unit: typed.unit,
    core,
    like: words[0] === core ? `${core}%` : `%${core}%`,
    zipOk: (z) => !zip || !String(z || "").trim() || String(z).trim().slice(0, 5) === zip,
    is: (text) => want.some((w) => slIs(text, w)),
    street: (text) => want.some((w) => slIs(noUnit(text), { ...w, unit: "" })),
  };
}
const prMoney = (v) => (num(v) > 0 ? num(v) : null);
const prDate = (v) => {
  if (v == null || v === "") return "";
  const d = typeof v === "number" ? new Date(v) : new Date(String(v));
  return isNaN(d) ? "" : isoOf(d);
};
const prTitle = (v) => {
  const t = String(v || "").replace(/\s+/g, " ").trim();
  return t ? titleCase(t.toLowerCase()).replace(/\b(Sd|Lsd|Csd|Evsd|Llp|Lp|Pc|Usa|Po)\b/g, (m) => m.toUpperCase()).replace(/\b([A-Z][a-z])(?=,?\s+\d{5}(?:-?\d{4})?\b)/g, (m) => m.toUpperCase()).replace(/(\b[A-Z]{2},?\s+\d{5})(\d{4})\b/, "$1-$2") : "";
};
const prJoin = (...xs) => xs.map((x) => String(x == null ? "" : x).trim()).filter(Boolean).join(" ");
function prBase(source, extra) {
  return { type: "", beds: null, baths: null, sqft: null, lot: null, year: null, parcel: "", zoning: "", subdivision: "", legal: "", lastSale: null, features: {}, assessments: [], taxes: [], sales: [], owner: null, ownerOccupied: null, source, ...extra };
}
// Cuyahoga County Fiscal Officer: parcel, owner, last transfer, values and taxes, and the house: living area, rooms, year
// built (the county calls it max_age), stories, garage
const prCuyStreet = (x) => prJoin(x.parcel_addr, x.parcel_predir, x.parcel_street, x.parcel_suffix, String(x.parcel_unit || "").trim() ? `UNIT ${x.parcel_unit}` : "");
function prCuyahoga(x) {
  const pin = String(x.parcelpin || x.parcel_id || "").replace(/\D/g, "");
  const mail = prJoin(x.mail_addr_street, x.mail_unit_no) + (x.mail_city ? `, ${prJoin(x.mail_city, x.mail_state, x.mail_zip)}` : "");
  const sale = prDate(x.last_transfer_date);
  const built = [x.max_age, x.min_age].map(num).find((y) => y > 1700) || null;
  const cars = num(x.garage_capacity);
  const names = [x.parcel_owner || x.grantee, x.second_owner].map(prTitle).filter(Boolean);
  return prBase("Cuyahoga County Fiscal Officer", {
    address: prTitle(prJoin(prCuyStreet(x) + ",", x.parcel_city + ",", "OH", x.parcel_zip)),
    county: "Cuyahoga",
    type: prTitle(x.tax_luc_description || x.ext_luc_description),
    sqft: num(x.total_res_liv_area) || null,
    year: built,
    lot: num(x.parcel_lot_size) || (num(x.parcel_acreage) ? Math.round(num(x.parcel_acreage) * 43560) : null),
    parcel: pin.length === 8 ? `${pin.slice(0, 3)}-${pin.slice(3, 5)}-${pin.slice(5)}` : pin,
    zoning: ((z) => (/^\S*\d\S*$/.test(z) ? prUp(z) : prTitle(z)))(String(x.zoning_use || x.zoning_code || "").trim()), // "2F", a code
    school: prTitle(x.school_descr),
    features: { rooms: num(x.total_res_rooms) || null, buildings: num(x.res_bldg_count) || null, floors: num(x.max_res_heights) || null, garage: num(x.garage_count) ? [prTitle(x.garage_type), cars ? `${cars} ${cars === 1 ? "car" : "cars"}` : ""].filter(Boolean).join(", ") || "Yes" : "" },
    abatement: x.tax_abatement && !/^(N|NO|0)$/i.test(String(x.tax_abatement)) ? String(x.tax_abatement) : "",
    assessments: num(x.gross_certified_total) ? [{ year: num(x.cur_tax_year) || null, value: num(x.gross_certified_total), land: num(x.gross_certified_land), improvements: num(x.gross_certified_building) }] : [],
    taxes: num(x.net_tax_total) > 0 ? [{ year: null, total: num(x.net_tax_total) }] : [],
    taxDue: num(x.grand_total_balance) > 0 ? num(x.grand_total_balance) : 0,
    foreclosure: num(x.foreclosure_flag) > 0,
    lastSale: sale && sale > "1900" ? { date: sale, price: prMoney(x.last_sales_amount), seller: prTitle(x.grantor) } : null,
    owner: names.length ? { names, type: "", mailing: prTitle(mail) } : null,
    mailToProperty: mail && x.parcel_addr ? slIs(mail, { ...slStreet(prCuyStreet(x)), unit: "" }) : null,
    link: pin ? `https://myplace.cuyahogacounty.gov/${String(x.myplaceppn || "").trim() || btoa(pin)}?city=OTk=&searchBy=UGFyY2Vs` : "https://myplace.cuyahogacounty.gov/",
    linkLabel: "Cuyahoga MyPlace",
  });
}
// Lake County Auditor: parcel, owner and taxpayer, last sale with the seller, values, year built, acreage, deep link
function prLake(x) {
  const mail = [x.G_O_FLADDRESS, x.G_O_FLCITY].filter(Boolean).join(", ");
  const sale = prDate(x.A_SALE_DATE);
  return prBase("Lake County Auditor", {
    address: [x.G_FULLADDRESS, x.G_FULLCITY].filter(Boolean).join(", "),
    county: "Lake",
    type: prTitle(x.A_PROP_CLASS),
    lot: num(x.A_ACRES) ? Math.round(num(x.A_ACRES) * 43560) : null,
    year: num(x.A_YEAR_BUILT) || null,
    parcel: x.PIN || "",
    subdivision: prJoin(prTitle(x.A_SUB_NAME), x.A_SUBLOT ? `sublot ${x.A_SUBLOT}` : ""),
    legal: x.A_LEGAL_DESC || "",
    school: prTitle(x.A_SCHL_DIST),
    assessments: num(x.A_VAL_TOTAL) ? [{ year: null, value: num(x.A_VAL_TOTAL), land: num(x.A_VAL_LAND), improvements: num(x.A_VAL_BLDG) }] : [],
    lastSale: sale ? { date: sale, price: prMoney(x.A_SALE_AMOUNT), seller: prTitle(x.A_SELLER) } : null,
    owner: x.A_OWNER_NAME ? { names: [prTitle(x.A_OWNER_NAME)], type: "", mailing: prTitle(mail), taxpayer: x.A_TAXP_NAME && x.A_TAXP_NAME !== x.A_OWNER_NAME ? prTitle(x.A_TAXP_NAME) : "" } : null,
    mailToProperty: x.G_O_FLADDRESS && x.G_FULLADDRESS ? prUp(x.G_O_FLADDRESS) === prUp(x.G_FULLADDRESS) : null,
    link: x.G_AUDITOR_LNK || "",
    linkLabel: "Lake County Auditor",
  });
}
// Marion County (Indianapolis): parcel, owner, class, assessed values, lot, legal description
function prMarion(x) {
  const owner = String(x.FULLOWNERNAME || "").replace(/[,\s]+$/g, "").replace(/,\s*,/g, ",").replace(/\s*&,\s*/g, " & ");
  const mail = prJoin(x.OWNERADDRESS, x.OWNERADDRESS2) + (x.OWNERCITY ? `, ${prJoin(x.OWNERCITY, x.OWNERSTATE, x.OWNERZIP)}` : "");
  const street = prJoin(x.STNUMBER, x.PRE_DIR, x.FULL_STNAME || prJoin(x.STREET_NAME, x.SUFFIX));
  return prBase("Marion County Assessor (MapIndy)", {
    address: prTitle(prJoin(street + ",", x.CITY + ",", x.STATE, x.ZIPCODE)),
    county: "Marion",
    type: prTitle(x.PROPERTY_SUB_CLASS_DESCRIPTION || x.PROPERTY_CLASS),
    lot: num(x.ESTSQFT) ? Math.round(num(x.ESTSQFT)) : num(x.ACREAGE) ? Math.round(num(x.ACREAGE) * 43560) : null,
    parcel: String(x.PARCEL_C || x.PARCEL_I || ""),
    stateParcel: x.STATEPARCELNUMBER || "",
    township: prTitle(x.TOWNSHIP),
    legal: x.LEGAL_DESCRIPTION_ || "",
    assessments: num(x.ASSESSORYEAR_TOTALAV) ? [{ year: null, value: num(x.ASSESSORYEAR_TOTALAV), land: num(x.ASSESSORYEAR_LANDTOTAL), improvements: num(x.ASSESSORYEAR_IMPTOTAL) }] : [],
    owner: owner ? { names: [prTitle(owner)], type: "", mailing: prTitle(mail) } : null,
    mailToProperty: x.OWNERADDRESS && street ? prUp(x.OWNERADDRESS).startsWith(prUp(prJoin(x.STNUMBER, x.PRE_DIR))) && prUp(x.OWNERADDRESS).includes(prUp(x.STREET_NAME)) : null,
    link: "",
    linkLabel: "",
  });
}
// "3456 W 56 ST  CLEVELAND 44102" → "3456 W 56 ST, CLEVELAND, OH 44102"
function prOhAddress(text) {
  const t = String(text || "").trim().split(/\s+/);
  let cut = 0;
  for (let i = 3; i <= t.length && !cut; i++) if (slStreet(t.slice(0, i).join(" ")).suf) cut = /^[NSEW]$/i.test(t[i] || "") ? i + 1 : i;
  if (!cut || cut >= t.length) return t.join(" ");
  const zip = /^\d{5}/.test(t[t.length - 1]) ? t.pop() : "";
  return [t.slice(0, cut).join(" "), t.slice(cut).join(" "), prJoin("OH", zip)].filter(Boolean).join(", ");
}
function prOhio(x, county) {
  const luc = String(x.StateLUC || "");
  return prBase("Ohio statewide parcels (OGRIP)", {
    address: prTitle(prOhAddress(x.SitusAddressAll)),
    county: x.County || county,
    type: luc.replace(/^\d+:\s*/, ""),
    parcel: x.LocalParcelID || "",
    stateParcel: x.StateParcelID || "",
    owner: String(x.MailAddressAll || "").trim() ? { names: [], type: "", mailing: prTitle(x.MailAddressAll) } : null,
    link: x.CAMADataSite || "",
    linkLabel: `${x.County || county} County Auditor`,
    partial: true,
  });
}
function prIndiana(x, county) {
  return prBase("IndianaMap parcels", {
    address: prTitle(prJoin(x.prop_add + ",", x.prop_city + ",", x.prop_state || "IN", x.prop_zip)),
    county,
    type: x.dlgf_prop_class_code ? `Class ${x.dlgf_prop_class_code}` : "",
    parcel: x.parcel_id || x.local_id || "",
    stateParcel: x.state_parcel_id || "",
    township: prTitle(x.tax_township),
    partial: true,
  });
}
// where each county's records are and how to read them. text: the row's street address, with its unit; house: how much of
// a house stands on the parcel (0 for a bare lot); where: by the address, when the county can be asked that way
const PR_SRC = {
  cuy: { url: PR_URL.cuy, name: "Cuyahoga County Fiscal Officer", where: (p) => `parcel_addr='${prSql(p.num)}' AND parcel_street LIKE '%${prSql(p.core)}%'`, text: prCuyStreet, zip: (x) => x.parcel_zip, house: (x) => num(x.total_res_liv_area) || num(x.res_bldg_count), to: prCuyahoga },
  lake: {
    url: PR_URL.lake,
    name: "Lake County Auditor",
    where: (p) => `A_HOUSENO='${prSql(p.num)}' AND UPPER(A_ST_NAME) LIKE '${prSql(p.like)}'`,
    text: (x) => prJoin(x.A_HOUSENO, x.A_ST_PREFIX, x.A_ST_NAME, x.A_ST_TYPE, x.A_ST_SUFFIX, String(x.A_UNITNUM || "").trim() ? `UNIT ${x.A_UNITNUM}` : ""),
    zip: (x) => x.A_ZIPCODE,
    house: (x) => num(x.A_VAL_BLDG),
    to: prLake,
  },
  indy: {
    url: PR_URL.indy,
    name: "Marion County Assessor (MapIndy)",
    where: (p) => `STNUMBER='${prSql(p.num)}' AND STREET_NAME LIKE '${prSql(p.like)}'`,
    text: (x) => prJoin(x.STNUMBER, x.PRE_DIR, x.FULL_STNAME || prJoin(x.STREET_NAME, x.SUFFIX), x.SUF_DIR),
    zip: (x) => x.ZIPCODE,
    house: (x) => num(x.ASSESSORYEAR_IMPTOTAL),
    to: prMarion,
  },
  ohio: { url: PR_URL.ohio, name: "Ohio statewide parcels (OGRIP)", where: (p, county) => `County='${prSql(county)}' AND SitusAddressAll LIKE '${prSql(p.num)} %${prSql(p.core)}%'`, text: (x) => x.SitusAddressAll, zip: () => "", house: (x) => (/^(51|52|53|55)/.test(String(x.StateLUC || "")) ? 1 : 0), to: prOhio },
  indiana: { url: PR_URL.indiana, name: "IndianaMap parcels", where: null, text: (x) => x.prop_add, zip: (x) => x.prop_zip, house: (x) => (/^5[1-5]/.test(String(x.dlgf_prop_class_code || "")) ? 1 : 0), to: prIndiana },
};
// find the parcel: by the address on the county's records, else around the geocoded point. → { x, lots, homes, whole } or,
// when it isn't there, { units } (the address is there, but only by unit) and { other } (that number on another street)
async function prFind(src, p, near, county) {
  const ask = { geometry: `${near.lon},${near.lat}`, geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects", distance: "60", units: "esriSRUnit_Meter" };
  let units = [],
    other = "";
  for (const q of [src.where && p.core ? { where: src.where(p, county) } : null, ask]) {
    if (!q) continue;
    const rows = (await prQuery(src.url, q)).filter((x) => p.zipOk(src.zip(x)));
    const here = rows.filter((x) => p.is(src.text(x))).sort((a, b) => src.house(b) - src.house(a));
    if (here.length) {
      const homes = here.filter((x) => src.house(x) > 0).length;
      return { x: here[0], lots: here.length, homes, whole: !!p.unit && !slStreet(src.text(here[0])).unit };
    }
    if (!units.length) units = [...new Set(rows.filter((x) => p.street(src.text(x))).map((x) => slStreet(src.text(x)).unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    if (!other && q === ask) other = prTitle((rows.map(src.text).find((t) => slStreet(prOhAddress(t)).no === p.num) || "").replace(/\s+/g, " "));
  }
  return { units, other };
}
// v155: a land-use code in words. Indiana (the state's code list 1) and Ohio (rule 5703-25-10) use the same hundreds
const PR_USE = [[/^50/, "Vacant lot"], [/^51/, "Single family"], [/^52/, "Two family"], [/^53/, "Three family"], [/^54|^56/, "Mobile or manufactured home"], [/^55/, "Condo"]];
const prUse = (type) => {
  const s = String(type || "").trim();
  const code = (s.match(/^(?:class\s+)?(\d{3})$/i) || s.match(/^Res\b.*-\s*(\d{3})$/i) || [])[1] || "";
  const hit = PR_USE.find(([re]) => code && re.test(code));
  return hit ? `${hit[1]} (code ${code})` : s;
};
// the deal's address → its public record ({none: true} when the county has no parcel at that address)
async function fetchPublicRecords(address) {
  const a = String(address || "").trim();
  const warn = [];
  const geo = await utilGeocode(a, warn);
  if (!geo) throw new Error("The address wasn't found on the map. Check the house number, street and zip.");
  const p = prWant(a, geo);
  if (!p.num || !p.core) throw new Error("The address needs a house number and a street.");
  const county = String(geo.county || "").replace(/\s+County$/i, "").trim();
  const near = { lat: geo.lat, lon: geo.lon };
  const at = new Date().toISOString();
  // v116: where the house is and which county and state, for the web research and the Investor brief's map
  const g = { lat: geo.lat, lon: geo.lon, state: geo.state || "", county };
  const C = prUp(county);
  const oh = geo.state === "OH";
  if (!oh && geo.state !== "IN") return { none: true, unsupported: `${county ? county + " County, " : ""}${geo.state || "this state"}`, at, for: a };
  const own = oh ? { CUYAHOGA: "cuy", LAKE: "lake" }[C] : { MARION: "indy" }[C];
  // the county's own records first; when Cuyahoga's don't answer, the state's copy has the parcel and its use
  const from = own === "cuy" ? ["cuy", "ohio"] : [own || (oh ? "ohio" : "indiana")];
  for (const k of from) {
    const src = PR_SRC[k];
    try {
      const f = await prFind(src, p, near, county);
      // the state's copy not having it says nothing about the county's own records
      if (!f.x && k !== from[0]) throw new Error("not in the state's copy");
      if (!f.x) return { none: true, source: src.name, county, at, for: a, geo: g, ...(f.units.length ? { units: f.units.slice(0, 40) } : {}), ...(f.other ? { other: f.other } : {}) };
      const rec = src.to(f.x, county);
      return { ...rec, at, for: a, geo: g, ...(f.lots > 1 ? { lots: f.lots, homes: f.homes } : {}), ...(f.whole ? { whole: p.unit } : {}), ...(k !== from[0] ? { instead: PR_SRC[from[0]].name } : {}) };
    } catch (e) {
      if (k === from[from.length - 1]) throw new Error(`${own ? `${county} County` : oh ? "Ohio" : "Indiana"}'s ${own ? "" : "parcel "}records didn't answer. Try again in a minute.`);
    }
  }
}
// v154: is this record really of the deal's house? A record kept from before was matched by the first word of the street.
// A size or a year goes into the deal only when it is, and when one house stands at the address.
const prOther = (rec, address) => !!(rec && !rec.none && rec.address && address && !slIs(rec.address, slStreet(address)));
const prSure = (rec, address) => !!rec && !rec.none && !prOther(rec, address) && !rec.whole && !(num(rec.homes) > 1);
// an address complete enough to look up: a house number and a zip or a state
const prReady = (a) => /^\s*\d+[A-Z]?\s+\S+/i.test(a || "") && (/\b\d{5}\b/.test(a) || /,\s*[A-Z]{2}\b/i.test(a));

function PublicRecords({ address, rec, status, onRun, sqft, yearBuilt }) {
  const a = (address || "").trim();
  const busy = !!(status && status.busy);
  const err = status && status.err;
  const stale = rec && rec.for && a && rec.for.toLowerCase() !== a.toLowerCase();
  const row = (l, v) => (v || v === 0 ? (
    <div className="pr-row" key={l}>
      <span>{l}</span>
      <b>{v}</b>
    </div>
  ) : null);
  const ft = (rec && rec.features) || {};
  const other = prOther(rec, a);
  const sales = rec && !rec.none ? (rec.sales && rec.sales.length ? rec.sales : rec.lastSale ? [rec.lastSale] : []) : [];
  const src = rec && rec.source ? rec.source : rec && !rec.none ? "RentCast" : "";
  return (
    <section className="dcard pd-rec">
      <div className="dcard-h">
        <span className="dp-ico t-violet">
          <Icon name="scan" size={18} stroke={2} />
        </span>
        Public records
        {rec && !rec.none && <span className="dcard-r">{src}, {fmtDate(String(rec.at).slice(0, 10))}</span>}
        {a && rec && !stale && (
          <button className="dcard-link" onClick={onRun} disabled={busy} title="Read the county's records again">
            <Icon name="refresh" size={14} /> {busy ? "Reading…" : "Refresh"}
          </button>
        )}
      </div>
      <div className="dcard-b">
        {!a ? (
          <div className="pr-empty">Add the property's full address: owner, parcel, value and last sale then fill in from the county's public records.</div>
        ) : busy && (!rec || stale) ? (
          <div className="pr-empty">Reading the county's public records…</div>
        ) : !rec || stale ? (
          <div className="pr-empty">
            <p>{stale ? "The address changed since the records were read." : "The county's public records for this address: owner, parcel, value and last sale."} Free, from the county's own records.</p>
            <button style={btnPrimary()} onClick={onRun} disabled={busy || !prReady(a)} title={prReady(a) ? "" : "A house number and a zip or state first"}>
              Get the public records
            </button>
          </div>
        ) : rec.none ? (
          <div className="pr-empty">
            <p>
              {rec.unsupported
                ? `Free public records aren't connected for ${rec.unsupported} yet (Ohio and Indiana are).`
                : rec.units && rec.units.length
                  ? `${rec.source || "The county"} has this address only by unit: ${rec.units.join(", ")}. Add the unit to the address, like ${splitAddress(a)[0]} Unit ${rec.units[0]}.`
                  : `${rec.source || "The county"} has no parcel at this address. Check the house number, street and zip.${rec.other ? ` Close to it there is ${rec.other}: if that's the house, correct the address.` : ""}`}
            </p>
            <button style={btnGhost()} onClick={onRun} disabled={busy}>
              {busy ? "Reading…" : "Try again"}
            </button>
          </div>
        ) : (
          <React.Fragment>
            {/* v154: which house the record is of */}
            {rec.address && (
              <div className={other || rec.whole || num(rec.homes) > 1 || rec.instead ? "rs-warn pr-for" : "pr-for"}>
                {(other || rec.whole || num(rec.homes) > 1 || rec.instead) && <Icon name="alert" size={14} />}
                <span>
                  The record of <b>{rec.address}</b>
                  {other ? `, not of ${splitAddress(a)[0]}. Check that it's this house before you use it.` : ""}
                  {rec.whole ? `. The county has no record of unit ${rec.whole} alone, so this is the whole building's.` : ""}
                  {num(rec.homes) > 1 ? `. ${rec.lots} parcels have this address, probably its units, and this is one of them: compare the parcel number.` : num(rec.lots) > 1 ? `. ${rec.lots} parcels have this address, and this is the one ${num(rec.homes) ? "with the house" : "listed first"}.` : ""}
                  {rec.instead ? `. ${rec.instead} didn't answer, so it's from the state's copy, which can be a few years old.` : ""}
                </span>
              </div>
            )}
            <div className="pr-grid">
              <div>
                <div className="pr-h">The house</div>
                {row("Type", prUse(rec.type))}
                {row("Beds / baths", rec.beds != null || rec.baths != null ? `${rec.beds != null ? rec.beds : "—"} / ${rec.baths != null ? rec.baths : "—"}` : "")}
                {row("Living area", rec.sqft ? `${rec.sqft.toLocaleString("en-US")} sq ft` + (num(sqft) && num(sqft) !== rec.sqft ? ` (deal: ${num(sqft).toLocaleString("en-US")})` : "") : "")}
                {row("Rooms", ft.rooms)}
                {row("Buildings", ft.buildings && ft.buildings > 1 ? ft.buildings : "")}
                {row("Year built", rec.year ? String(rec.year) + (num(yearBuilt) && num(yearBuilt) !== rec.year ? ` (deal: ${num(yearBuilt)})` : "") : "")}
                {row("Lot", rec.lot ? `${rec.lot.toLocaleString("en-US")} sq ft` : "")}
                {row("Stories", ft.floors)}
                {row("Garage", ft.garage)}
                {row("Heating", ft.heating)}
                {row("Cooling", ft.cooling)}
                {row("Roof", ft.roof)}
                {!rec.sqft && !rec.year && !ft.rooms && !rec.beds && <div className="pr-none">The county's records here don't include the house's size or age.</div>}
              </div>
              <div>
                <div className="pr-h">Owner</div>
                {rec.owner && (rec.owner.names.length || rec.owner.mailing) ? (
                  <React.Fragment>
                    {row(rec.owner.names.length > 1 ? "Owners" : "Owner", rec.owner.names.join(", "))}
                    {row("Taxpayer", rec.owner.taxpayer)}
                    {row("Owner type", rec.owner.type)}
                    {row("Mailing address", rec.owner.mailing)}
                    {row("Mail goes to the house", rec.mailToProperty == null ? "" : rec.mailToProperty ? "Yes" : "No")}
                    {row("Lives there", rec.ownerOccupied == null ? "" : rec.ownerOccupied ? "Yes" : "No")}
                  </React.Fragment>
                ) : (
                  <div className="pr-none">No owner in these records.</div>
                )}
                <div className="pr-h">Parcel</div>
                {row("Parcel ID", rec.parcel)}
                {row("State parcel ID", String(rec.stateParcel || "").replace(/\D/g, "") === String(rec.parcel || "").replace(/\D/g, "") ? "" : rec.stateParcel)}
                {row("County", rec.county)}
                {row("Township", rec.township)}
                {row("Zoning", rec.zoning)}
                {row("Subdivision", rec.subdivision)}
                {row("School district", rec.school)}
                {row("Legal description", rec.legal)}
              </div>
              <div>
                <div className="pr-h">Value and taxes</div>
                {(rec.taxes || []).slice(0, 3).map((x) => row(x.year ? `${x.year} tax` : "Tax, a year", fmt(x.total)))}
                {row("Taxes not paid yet", num(rec.taxDue) > 0 ? fmt(num(rec.taxDue)) : "")}
                {row("Foreclosure", rec.foreclosure ? "Yes, by the county's records" : "")}
                {(rec.assessments || []).slice(0, 3).map((x) => row(x.year ? `County value ${x.year}` : "County value", `${fmt(x.value)}${x.land ? ` (land ${fmt(x.land)})` : ""}`))}
                {row("Tax abatement", rec.abatement)}
                {!(rec.taxes || []).length && !(rec.assessments || []).length && <div className="pr-none">None in these records.</div>}
                <div className="pr-h">{sales.length > 1 ? "Sale history" : "Last sale"}</div>
                {sales.length ? (
                  sales.slice(0, 5).map((x) => row(fmtDate(x.date), `${x.price ? fmt(x.price) : "no price"}${x.seller ? `, from ${x.seller}` : ""}`))
                ) : (
                  <div className="pr-none">None in these records.</div>
                )}
              </div>
            </div>
            <div className="pr-foot">
              {rec.partial ? "The state's parcel layer: parcel and land use only. The county auditor's page has the owner, value and sales. " : ""}
              {rec.link ? (
                <a href={rec.link} target="_blank" rel="noopener noreferrer">
                  Open on {rec.linkLabel || "the county's site"} <Icon name="link" size={12} />
                </a>
              ) : null}
            </div>
          </React.Fragment>
        )}
        {err && <div className="tk-err">{err}</div>}
      </div>
    </section>
  );
}
