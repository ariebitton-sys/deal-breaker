// ============================================================================
// v96 — Files and the money at the end: the project's Documents (folders and file tiles, FlipperForce-style),
// the Photo log (the project's photos folder in Drive, by the day they were taken), the Profit statement, the
// dashboards' Map, and Property data from public records (RentCast).
// ============================================================================

// ---------- Documents: folders ----------
// A document's folder follows its kind (set when it was uploaded or read). Each folder has the kind a document
// gets when it's moved there or uploaded into it.
const DOC_FOLDERS = [
  { k: "purchase", l: "Purchase", kind: "Purchase contract", re: /^(purchase|inspection report|title|appraisal|survey)/i },
  { k: "contracts", l: "Contracts and scope", kind: "Contractor agreement", re: /contractor agreement|scope of work|\bbid\b|proposal|estimate/i },
  { k: "invoices", l: "Invoices and receipts", kind: "Invoice", re: /^(invoice|receipt|bill)/i },
  { k: "permits", l: "Permits", kind: "Permit", re: /permit/i },
  { k: "insurance", l: "Insurance", kind: "Insurance certificate", re: /insurance/i },
  { k: "liens", l: "Lien waivers", kind: "Lien waiver", re: /lien waiver/i },
  { k: "sale", l: "Sale", kind: "Sale closing statement", re: /^(sale|listing|disclosure|buyer)/i },
  { k: "utilities", l: "Utilities", kind: "Utility confirmation", re: /^utilit/i },
  { k: "comps", l: "Comps", kind: "Comps", re: /^comps/i },
  { k: "photos", l: "Site photos", kind: "Site photo", re: /photo/i },
  { k: "other", l: "Other", kind: "Other", re: /.*/ },
];
const docFolderOf = (kind) => (DOC_FOLDERS.find((f) => f.re.test(String(kind || ""))) || DOC_FOLDERS[DOC_FOLDERS.length - 1]).k;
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
  (mgmt.docs || []).forEach((d) => out.push({ ...d, folder: docFolderOf(d.kind), own: true }));
  (actuals || []).forEach((a) =>
    (a.files || []).forEach((f, i) => {
      if (out.some((x) => x.driveFileId && x.driveFileId === f.driveFileId)) return;
      out.push({ ...f, id: `act:${a.id}:${i}`, folder: "invoices", kind: "Receipt", date: a.date || "", from: `Ledger: ${a.label || a.cat}` });
    }),
  );
  const L = mgmt.liens;
  if (L) {
    const party = {};
    (L.parties || []).forEach((p) => (party[p.id] = p));
    (L.waivers || []).forEach((w) => {
      if (!w.file || !w.file.driveFileId || w.status === "void") return;
      if (out.some((x) => x.driveFileId === w.file.driveFileId)) return;
      const k = LW_KINDS[w.kind] || { short: "Waiver" };
      out.push({ type: "drive_file", driveFileId: w.file.driveFileId, name: w.file.name || `${k.short} waiver, ${lwName(party[w.party])}`, mimeType: w.file.mimeType || "application/pdf", id: "lw:" + w.id, folder: "liens", kind: `${k.short} lien waiver`, date: String(w.signedAt || w.sentAt || "").slice(0, 10), from: `Lien waivers: ${lwName(party[w.party])}${num(w.amount) > 0 ? `, ${fmt(num(w.amount))}` : ""}` });
    });
  }
  return out;
}
function DocTile({ f, onOpen, onMove, onRemove }) {
  const [menu, setMenu] = useState(false);
  const [icon, look, label] = docLook(f);
  return (
    <div className={"dtile l-" + look + (menu ? " dt-open" : "")} data-doc={f.id}>
      <button className="dtile-main" onClick={() => onOpen(f)} title={`Open ${f.name}`}>
        <span className="dtile-ic">
          <Icon name={icon} size={30} stroke={1.5} />
          <em>{label}</em>
        </span>
        <span className="dtile-name">{f.name}</span>
        <span className="dtile-meta">{f.from ? f.from : `Added ${f.date ? fmtDate(f.date) : "—"}`}</span>
      </button>
      {f.own && (
        <button className="dtile-more" onClick={() => setMenu(!menu)} aria-label={`More for ${f.name}`} aria-expanded={menu} title="Move or remove">
          <Icon name="more" size={15} />
        </button>
      )}
      {menu && (
        <div className="dtile-menu">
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
          <button className="link-btn dtile-rm" onClick={() => (setMenu(false), onRemove(f))}>
            Remove from this project
          </button>
        </div>
      )}
    </div>
  );
}
function DocumentsScreen({ mgmt, upd, actuals, onUploadDoc, openAttachment, connected, uploading, directory, onOpenContact, onOpenAnalysis, onDeleteAnalysis, onRead, onGo, folder, setFolder }) {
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
  const [link, setLink] = useState(null); // { name, url } while adding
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
      (mgmt.docs || []).map((d) => (d.id === f.id ? { ...d, kind: docFolderOf(d.kind) === k ? d.kind : to.kind } : d)),
    );
  };
  const remove = (f) => upd("docs", (mgmt.docs || []).filter((d) => d.id !== f.id));
  const addLink = () => {
    if (!link || !link.url.trim()) return;
    const url = /^https?:\/\//i.test(link.url.trim()) ? link.url.trim() : "https://" + link.url.trim();
    upd("docs", [...(mgmt.docs || []), { id: uid(), type: "link", url, name: link.name.trim() || url.replace(/^https?:\/\//, "").slice(0, 40), date: todayISO(), kind: target ? target.kind : "" }]);
    setLink(null);
  };
  const tiles = (list) => (
    <div className="dgrid">
      {list.map((f) => (
        <DocTile key={f.id} f={f} onOpen={openAttachment} onMove={move} onRemove={remove} />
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
            <button style={btnGhost()} onClick={() => setLink({ name: "", url: "" })}>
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
              onChange={async (e) => {
                const list = Array.from(e.target.files || []);
                e.target.value = "";
                for (const fl of list) await onUploadDoc(fl, target ? target.kind : guessKindOf(fl.name));
              }}
            />
          </div>
        }
      />
      {link && (
        <section className="dcard dsc-link">
          <TextIn label="Link" value={link.url} onChange={(v) => setLink({ ...link, url: v })} placeholder="Drive, Docs or Dropbox link" autoFocus />
          <TextIn label="Name" value={link.name} onChange={(v) => setLink({ ...link, name: v })} placeholder="Purchase contract" onKeyDown={(e) => e.key === "Enter" && addLink()} />
          <div className="dsc-link-acts">
            <button style={btnGhost()} onClick={() => setLink(null)}>
              Cancel
            </button>
            <button style={btnPrimary()} onClick={addLink}>
              Add link{target ? ` to ${target.l}` : ""}
            </button>
          </div>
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
              docs={sel === "all" ? mgmt.docs || [] : (mgmt.docs || []).filter((d) => docFolderOf(d.kind) === sel)}
              allDocs={mgmt.docs || []}
              upd={upd}
              onUploadDoc={(fl) => onUploadDoc(fl, target ? target.kind : guessKindOf(fl.name))}
              openAttachment={openAttachment}
              connected={connected}
              uploading={uploading}
              contacts={mgmt.contacts || []}
              parties={(mgmt.liens && mgmt.liens.parties) || []}
              directory={directory}
              onOpenContact={onOpenContact}
              folderOf={(d) => docFolderOf(d.kind)}
              onMove={move}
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
// a file's kind from its name, for an upload into "All files"
function guessKindOf(name) {
  const n = String(name || "").toLowerCase();
  if (/invoice|receipt/.test(n)) return "Invoice";
  if (/hud|settlement|closing|alta|\bcd\b/.test(n)) return /sale|seller/.test(n) ? "Sale closing statement" : "Purchase closing statement";
  if (/sow|scope|bid|proposal|estimate/.test(n)) return "Scope of work";
  if (/agreement|contract/.test(n)) return /purchase/.test(n) ? "Purchase contract" : "Contractor agreement";
  if (/permit/.test(n)) return "Permit";
  if (/insur|coi\b|certificate/.test(n)) return "Insurance certificate";
  if (/inspection/.test(n)) return "Inspection report";
  if (/waiver|lien/.test(n)) return "Lien waiver";
  if (/comps|cma/.test(n)) return "Comps";
  if (/\.(jpe?g|png|heic|webp)$/.test(n)) return "Site photo";
  return "";
}

// ---------- Photo log ----------
// The project's photos folder in Drive (made the first time photos are added, from the phone or here), by the day
// each photo was taken. Thumbnails come from Drive; when the browser can't show Drive's thumbnail it reads the
// photo itself with the signed-in account.
const photoTaken = (p) => {
  const t = p.imageMediaMetadata && p.imageMediaMetadata.time;
  const m = String(t || "").match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  return String(p.createdTime || p.modifiedTime || "").slice(0, 16);
};
const photoCache = {}; // folder id → { at, list }
function DrivePhoto({ p, api, size, className, alt }) {
  const [src, setSrc] = useState(() => (p.thumbnailLink ? p.thumbnailLink.replace(/=s\d+$/, `=s${size || 400}`) : ""));
  const [tried, setTried] = useState(false);
  const fallback = async () => {
    if (tried) return;
    setTried(true);
    try {
      const url = await api.blobUrl(p.id);
      if (url) setSrc(url);
    } catch (e) {}
  };
  useEffect(() => {
    if (!src) fallback();
  }, []);
  return src ? <img className={className} src={src} alt={alt || p.name} loading="lazy" onError={fallback} referrerPolicy="no-referrer" /> : <span className={(className || "") + " ph-wait"} />;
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
  return { ...state, reload: () => load(true) };
}
function PhotoLog({ photosUrl, docs, api, connected, onUpload, onGo }) {
  const folderId = driveFolderId(photosUrl);
  const ph = usePhotos(connected ? folderId : "", api);
  const [order, setOrder] = useState("new");
  const [show, setShow] = useState(null); // index in the sorted list
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  // photos kept as documents (added before there was a photos folder, or when the link is an album)
  const asDocs = (docs || []).filter((d) => d.type === "drive_file" && /photo/i.test(d.kind || "") && /^image\//.test(d.mimeType || "image/"));
  const all = [
    ...ph.list.map((p) => ({ ...p, at: photoTaken(p) })),
    ...asDocs.filter((d) => !ph.list.some((p) => p.id === d.driveFileId)).map((d) => ({ id: d.driveFileId, name: d.name, mimeType: d.mimeType, at: d.date || "", doc: true })),
  ].sort((a, b) => (order === "new" ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at)));
  const days = [];
  all.forEach((p, i) => {
    const d = (p.at || "").slice(0, 10) || "Undated";
    if (!days.length || days[days.length - 1].d !== d) days.push({ d, items: [] });
    days[days.length - 1].items.push({ p, i });
  });
  useEffect(() => {
    if (show == null) return;
    const k = (e) => {
      if (e.key === "Escape") setShow(null);
      if (e.key === "ArrowRight") setShow((i) => Math.min(all.length - 1, i + 1));
      if (e.key === "ArrowLeft") setShow((i) => Math.max(0, i - 1));
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [show, all.length]);
  const upload = async (files) => {
    if (!files.length) return;
    setBusy(true);
    await onUpload(files);
    setBusy(false);
    ph.reload();
  };
  const dayLabel = (d) => (d === "Undated" ? d : new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }));
  const cur = show != null ? all[show] : null;
  return (
    <div className="phl">
      <ProjHead
        icon="camera"
        tone="teal"
        title="Photo log"
        sub="The project's photos, by the day they were taken: the house before, during and after the work."
        right={
          <div className="dsc-acts">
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
            {all.length > 0 && (
              <button style={btnGhost()} onClick={() => setShow(0)}>
                <Icon name="expand" size={14} /> Slideshow
              </button>
            )}
            <button style={btnPrimary()} disabled={!connected || busy} onClick={() => fileRef.current && fileRef.current.click()}>
              <Icon name="camera" size={14} /> {busy ? "Uploading…" : "Add photos"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: "none" }}
              aria-label="Choose photos"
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
          {ph.err && <div className="tk-err">{ph.err}</div>}
          {ph.busy && !all.length && <section className="dcard pt-empty">Reading the photos folder…</section>}
          {!ph.busy && !all.length && !ph.err && <section className="dcard pt-empty">No photos yet. Add the before photos to start the log.</section>}
          {days.map((g) => (
            <section key={g.d} className="dcard phl-day">
              <div className="phl-day-h">
                {dayLabel(g.d)} <em>{g.items.length === 1 ? "1 photo" : `${g.items.length} photos`}</em>
              </div>
              <div className="phl-grid">
                {g.items.map(({ p, i }) => (
                  <button key={p.id} className="phl-ph" onClick={() => setShow(i)} title={p.name} data-photo={p.id}>
                    <DrivePhoto p={p} api={api} size={400} />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </React.Fragment>
      )}
      {cur && (
        <div className="phl-show no-print" role="dialog" aria-label="Slideshow" onClick={() => setShow(null)}>
          <div className="phl-show-top" onClick={(e) => e.stopPropagation()}>
            <span>
              {show + 1} of {all.length} · {cur.at ? dayLabel(cur.at.slice(0, 10)) : ""} · {cur.name}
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
          <div className="phl-big" onClick={(e) => e.stopPropagation()}>
            <DrivePhoto key={cur.id} p={cur} api={api} size={1600} className="phl-img" />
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
            <button key={p.id} onClick={() => onGo("photos")} title={p.name}>
              <DrivePhoto p={p} api={api} size={240} />
            </button>
          ))}
        </div>
      )}
      {list.length > 6 && <div className="ov-photos-n">{list.length} photos</div>}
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
function ProfitStatement({ address, stage, mgmt, actuals, actualSale, m, uwBaseline, fc, plan, onGo }) {
  const [open, setOpen] = useState({});
  const sold = stage === "sold" && num(actualSale) > 0;
  const rowsAct = {};
  PS_ROWS.forEach(([k, , test]) => (rowsAct[k] = (actuals || []).filter(test).reduce((t, a) => t + amtOf(a), 0)));
  const totAct = Object.values(rowsAct).reduce((t, v) => t + v, 0);
  const income = sold ? num(actualSale) : fc ? fc.price : plan.price;
  const rowsEnd = sold || !fc ? rowsAct : fc.rows;
  const totEnd = sold || !fc ? totAct : fc.total;
  const profit = sold ? income - totAct : fc ? fc.profit : null;
  const signed = (v) => (v > 0.5 ? "+" : v < -0.5 ? "−" : "") + fmt(Math.abs(v));
  const close = mgmt.closing && mgmt.closing.date;
  const end = sold ? mgmt.sale.date : fc ? fc.saleDate : "";
  const held = close && end ? finDays(close, end) : null;
  const roi = profit != null && totEnd > 0 ? profit / totEnd : null;
  const planRoi = plan.total > 0 ? plan.profit / plan.total : null;
  const status = sold ? "Final" : fc ? "Projected" : "Plan only";
  const entriesOf = (test) => (actuals || []).filter(test).slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  // rehab by the contractor's stage the expense is assigned to
  const stageOf = (a) => {
    const id = String(a.bl || "").replace(/^ms:/, "");
    const ms = (mgmt.rehab.milestones || []).find((x) => x.id === id);
    return ms ? ms.label : "";
  };
  return (
    <div className="ps">
      <ProjHead
        icon="dollar"
        tone="green"
        title="Profit statement"
        sub={sold ? "The final result: the sale less every cost on the ledger, against the plan the deal was bought on." : "The result as it stands: costs on the ledger so far plus the forecast's costs to the sale, against the plan the deal was bought on."}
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
        <div className="ps-kpis">
          <div>
            <span>Net profit</span>
            <b className={profit != null && profit < 0 ? "neg" : ""}>{profit == null ? "—" : fmt(profit)}</b>
            <em>{profit == null ? "" : `${signed(profit - plan.profit)} vs plan`}</em>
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
                <th>Vs plan</th>
              </tr>
            </thead>
            <tbody>
              <tr className="ps-inc">
                <td>Sale price</td>
                <td>{fmt(plan.price)}</td>
                <td className="ps-led">{sold ? fmt(income) : "—"}</td>
                {!sold && fc && <td>{fmt(income)}</td>}
                <td className={income - plan.price >= 0 ? "pos" : "neg"}>{signed(income - plan.price)}</td>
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
                      <td className={Math.abs(v) < 1 ? "" : v <= 0 ? "pos" : "neg"}>{signed(v)}</td>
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
                <td className={totEnd - plan.total <= 0 ? "pos" : "neg"}>{signed(totEnd - plan.total)}</td>
              </tr>
              <tr className="ps-net">
                <td>Net profit</td>
                <td>{fmt(plan.profit)}</td>
                <td className="ps-led">{sold ? fmt(income - totAct) : "—"}</td>
                {!sold && fc && <td>{fmt(fc.profit)}</td>}
                <td className={profit == null ? "" : profit - plan.profit >= 0 ? "pos" : "neg"}>{profit == null ? "" : signed(profit - plan.profit)}</td>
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
    return JSON.parse(localStorage.getItem(GEO_KEY) || "{}") || {};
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
  leafletLoading = new Promise((res, rej) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(css);
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    s.onload = () => (window.L ? res(window.L) : rej(new Error("The map didn't load")));
    s.onerror = () => {
      leafletLoading = null;
      rej(new Error("The map couldn't load. Check the connection and try again."));
    };
    document.head.appendChild(s);
  });
  return leafletLoading;
}
function DealMap({ deals, onOpen }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [geo, setGeo] = useState(readGeo);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(0);
  const addrOf = (d) => String((d.f && d.f.name) || "").replace(/\.json$/i, "");
  // look up the addresses the browser doesn't know yet, one at a time
  useEffect(() => {
    let stop = false;
    (async () => {
      const g = { ...readGeo() };
      const todo = deals.map(addrOf).filter((a) => a && !g[a]);
      setBusy(todo.length);
      for (const a of todo) {
        if (stop) return;
        try {
          const r = await utilGeocode(a, []);
          g[a] = r && r.lat ? [r.lat, r.lon] : "none";
        } catch (e) {
          g[a] = "none";
        }
        writeGeo(g);
        if (!stop) {
          setGeo({ ...g });
          setBusy((n) => Math.max(0, n - 1));
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [deals.map(addrOf).join("|")]);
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
          const p = d.s ? (d.s.ap != null ? `actual ${fmt(d.s.ap)}` : d.s.np != null ? `forecast ${fmt(d.s.np)}` : "") : "";
          sub.textContent = `${meta.label}${p ? `, ${p}` : ""}`;
          const go = document.createElement("button");
          go.textContent = "Open the project";
          go.onclick = () => onOpen(d.f);
          el.appendChild(b);
          el.appendChild(sub);
          el.appendChild(go);
          mk.bindPopup(el);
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
  const notFound = deals.filter((d) => geo[addrOf(d)] === "none");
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
        {notFound.length > 0 && <em title={notFound.map(addrOf).join("\n")}>{notFound.length} not found on the map</em>}
      </div>
      {err ? <div className="pt-empty">{err}</div> : <div className="dmap-box" ref={box} aria-label="Map of the deals" />}
    </section>
  );
}

// ---------- Property data from public records (RentCast) ----------
// One request per property, kept with the deal (records change rarely); "Refresh" asks again.
const RENTCAST_URL = "https://api.rentcast.io/v1/properties";
async function fetchRentcast(key, address) {
  let r;
  try {
    r = await fetch(`${RENTCAST_URL}?address=${encodeURIComponent(address)}&limit=1`, { headers: { Accept: "application/json", "X-Api-Key": key } });
  } catch (e) {
    throw new Error("The browser couldn't reach RentCast. Check the connection; if it keeps happening, tell Claude: the request may need to go through Kappa's n8n.");
  }
  if (r.status === 404) return null;
  if (!r.ok) {
    // RentCast says why in its answer ({status, error, message}); show it as it is
    let said = "";
    try {
      const b = await r.json();
      said = String((b && (b.message || b.error)) || "").trim();
    } catch (e) {}
    const why = said ? ` RentCast: "${said}" (${r.status})` : ` (${r.status})`;
    if (r.status === 401 || r.status === 403) throw new Error("RentCast didn't accept the request: a wrong key, an API plan that isn't active, or a billing issue on the RentCast API dashboard." + why);
    if (r.status === 429) throw new Error("RentCast's request limit is used up." + why);
    throw new Error("RentCast couldn't answer." + why);
  }
  const j = await r.json();
  const rec = Array.isArray(j) ? j[0] : j;
  return rec && rec.id ? rec : null;
}
// what the app keeps from a record
function rcSlim(rec) {
  const obj = (o) => (o && typeof o === "object" ? Object.values(o) : []);
  const f = rec.features || {};
  return {
    id: rec.id || "",
    address: rec.formattedAddress || "",
    county: rec.county || "",
    type: rec.propertyType || "",
    beds: rec.bedrooms != null ? num(rec.bedrooms) : null,
    baths: rec.bathrooms != null ? num(rec.bathrooms) : null,
    sqft: rec.squareFootage != null ? num(rec.squareFootage) : null,
    lot: rec.lotSize != null ? num(rec.lotSize) : null,
    year: rec.yearBuilt != null ? num(rec.yearBuilt) : null,
    parcel: rec.assessorID || "",
    zoning: rec.zoning || "",
    subdivision: rec.subdivision || "",
    legal: rec.legalDescription || "",
    lastSale: rec.lastSaleDate ? { date: String(rec.lastSaleDate).slice(0, 10), price: num(rec.lastSalePrice) } : null,
    features: {
      floors: f.floorCount || null,
      rooms: f.roomCount || null,
      units: f.unitCount || null,
      garage: f.garage ? (f.garageSpaces ? `${f.garageSpaces} ${f.garageSpaces === 1 ? "space" : "spaces"}${f.garageType ? `, ${f.garageType}` : ""}` : f.garageType || "Yes") : f.garage === false ? "None" : "",
      heating: f.heatingType || (f.heating ? "Yes" : ""),
      cooling: f.coolingType || (f.cooling ? "Yes" : ""),
      foundation: f.foundationType || "",
      exterior: f.exteriorType || "",
      roof: f.roofType || "",
      architecture: f.architectureType || "",
    },
    assessments: obj(rec.taxAssessments)
      .map((x) => ({ year: num(x.year), value: num(x.value), land: num(x.land), improvements: num(x.improvements) }))
      .sort((a, b) => b.year - a.year),
    taxes: obj(rec.propertyTaxes)
      .map((x) => ({ year: num(x.year), total: num(x.total) }))
      .sort((a, b) => b.year - a.year),
    sales: obj(rec.history)
      .filter((x) => !x.event || x.event === "Sale")
      .map((x) => ({ date: String(x.date || "").slice(0, 10), price: num(x.price) }))
      .sort((a, b) => b.date.localeCompare(a.date)),
    owner: rec.owner
      ? { names: rec.owner.names || [], type: rec.owner.type || "", mailing: (rec.owner.mailingAddress && rec.owner.mailingAddress.formattedAddress) || "" }
      : null,
    ownerOccupied: rec.ownerOccupied === true ? true : rec.ownerOccupied === false ? false : null,
  };
}
function PublicRecords({ address, rec, setRec, rcKey, sqft, setSqft, yearBuilt, setYearBuilt, onSettings }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const a = (address || "").trim();
  const run = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await fetchRentcast(rcKey, a);
      if (!r) {
        setRec({ none: true, at: new Date().toISOString(), for: a });
      } else {
        const slim = rcSlim(r);
        setRec({ ...slim, at: new Date().toISOString(), for: a });
        // the size and age fill in the deal when they're still empty
        if (!num(sqft) && slim.sqft) setSqft(slim.sqft);
        if (!num(yearBuilt) && slim.year) setYearBuilt(slim.year);
      }
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };
  const stale = rec && rec.for && a && rec.for.toLowerCase() !== a.toLowerCase();
  const row = (l, v) => (v || v === 0 ? (
    <div className="pr-row" key={l}>
      <span>{l}</span>
      <b>{v}</b>
    </div>
  ) : null);
  const ft = (rec && rec.features) || {};
  return (
    <section className="dcard pd-rec">
      <div className="dcard-h">
        <span className="dp-ico t-violet">
          <Icon name="scan" size={18} stroke={2} />
        </span>
        Public records
        {rec && !rec.none && <span className="dcard-r">RentCast, {fmtDate(String(rec.at).slice(0, 10))}</span>}
        {rcKey && a && rec && (
          <button className="dcard-link" onClick={run} disabled={busy} title="Ask RentCast again (one request)">
            <Icon name="refresh" size={14} /> {busy ? "Asking…" : "Refresh"}
          </button>
        )}
      </div>
      <div className="dcard-b">
        {!rcKey ? (
          <div className="pr-empty">
            <p>Beds, baths, lot, owner, tax assessments and sale history fill in from public records once a RentCast API key is in Settings.</p>
            <button style={btnGhost()} onClick={onSettings}>
              Open Settings
            </button>
          </div>
        ) : !a ? (
          <div className="pr-empty">Add the property's full address first.</div>
        ) : !rec || stale ? (
          <div className="pr-empty">
            <p>{stale ? "The address changed since the records were read." : "Read this property's public records: size, owner, taxes and sales."} One RentCast request, kept with the deal.</p>
            <button style={btnPrimary()} onClick={run} disabled={busy}>
              {busy ? "Asking RentCast…" : "Get the public records"}
            </button>
          </div>
        ) : rec.none ? (
          <div className="pr-empty">
            <p>RentCast has no record for this address. Check the address and try again.</p>
            <button style={btnGhost()} onClick={run} disabled={busy}>
              Try again
            </button>
          </div>
        ) : (
          <div className="pr-grid">
            <div>
              <div className="pr-h">The house</div>
              {row("Type", rec.type)}
              {row("Beds / baths", rec.beds != null || rec.baths != null ? `${rec.beds != null ? rec.beds : "—"} / ${rec.baths != null ? rec.baths : "—"}` : "")}
              {row("Square feet", rec.sqft ? rec.sqft.toLocaleString("en-US") + (num(sqft) && num(sqft) !== rec.sqft ? ` (deal: ${num(sqft).toLocaleString("en-US")})` : "") : "")}
              {row("Lot", rec.lot ? `${rec.lot.toLocaleString("en-US")} sq ft` : "")}
              {row("Year built", rec.year ? String(rec.year) + (num(yearBuilt) && num(yearBuilt) !== rec.year ? ` (deal: ${num(yearBuilt)})` : "") : "")}
              {row("Stories", ft.floors)}
              {row("Rooms", ft.rooms)}
              {row("Units", ft.units && ft.units > 1 ? ft.units : "")}
              {row("Garage", ft.garage)}
              {row("Heating", ft.heating)}
              {row("Cooling", ft.cooling)}
              {row("Foundation", ft.foundation)}
              {row("Exterior", ft.exterior)}
              {row("Roof", ft.roof)}
              {row("Style", ft.architecture)}
            </div>
            <div>
              <div className="pr-h">Owner</div>
              {rec.owner ? (
                <React.Fragment>
                  {row(rec.owner.names.length > 1 ? "Owners" : "Owner", rec.owner.names.join(", "))}
                  {row("Owner type", rec.owner.type)}
                  {row("Mailing address", rec.owner.mailing)}
                  {row("Lives there", rec.ownerOccupied == null ? "" : rec.ownerOccupied ? "Yes" : "No")}
                </React.Fragment>
              ) : (
                <div className="pr-none">No owner on record.</div>
              )}
              <div className="pr-h">Parcel</div>
              {row("Parcel ID", rec.parcel)}
              {row("County", rec.county)}
              {row("Zoning", rec.zoning)}
              {row("Subdivision", rec.subdivision)}
            </div>
            <div>
              <div className="pr-h">Taxes and assessments</div>
              {rec.taxes.slice(0, 3).map((x) => row(`${x.year} tax`, fmt(x.total)))}
              {rec.assessments.slice(0, 3).map((x) => row(`${x.year} assessed`, `${fmt(x.value)}${x.land ? ` (land ${fmt(x.land)})` : ""}`))}
              {!rec.taxes.length && !rec.assessments.length && <div className="pr-none">None on record.</div>}
              <div className="pr-h">Sale history</div>
              {rec.sales.length ? rec.sales.slice(0, 5).map((x) => row(fmtDate(x.date), x.price ? fmt(x.price) : "—")) : rec.lastSale ? row(fmtDate(rec.lastSale.date), fmt(rec.lastSale.price)) : <div className="pr-none">None on record.</div>}
            </div>
          </div>
        )}
        {err && <div className="tk-err">{err}</div>}
      </div>
    </section>
  );
}
