// ============================================================================
// v28 — PIPELINE UI (part D): AI document import — closing statements & SOW
// ============================================================================

// ---------- Pick a document: from this computer or from Google Drive ----------
function DocSourcePicker({ source, onSource, connected, driveApi, dealDocs }) {
  const [tab, setTab] = useState(source && source.kind === "drive" ? "drive" : "local");
  const [q, setQ] = useState("");
  const [files, setFiles] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef(null);
  useEffect(() => {
    if (tab !== "drive" || !connected) return;
    let alive = true;
    const h = setTimeout(async () => {
      setBusy(true);
      setErr("");
      try {
        const fs = await driveApi.search(q);
        if (alive) setFiles(fs);
      } catch (e) {
        if (alive) setErr(e.message || String(e));
      } finally {
        if (alive) setBusy(false);
      }
    }, q ? 350 : 0);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [tab, q, connected]);
  const pickLocal = (f) => f && onSource({ kind: "local", file: f, name: f.name, size: f.size, mimeType: f.type });
  const pickDrive = (f) => onSource({ kind: "drive", file: f, name: f.name, size: Number(f.size) || 0, mimeType: f.mimeType });
  const useLink = async () => {
    const id = driveIdFromLink(link);
    if (!id) {
      setErr("That doesn't look like a Google Drive link");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      pickDrive(await driveApi.info(id));
      setLink("");
    } catch (e) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };
  const aiDocs = (dealDocs || []).filter((d) => d.type === "drive_file" && (AI_DOC_TYPES.includes(d.mimeType) || d.mimeType === GDOC_MIME));
  const sel = source && source.kind === "drive" ? source.file.id : null;
  const Row = ({ f, sub }) => (
    <button
      onClick={() => pickDrive(f)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        textAlign: "left",
        padding: "7px 9px",
        border: "none",
        borderBottom: `1px solid ${T.border}`,
        background: sel === f.id ? `${T.violet}14` : "transparent",
        cursor: "pointer",
        fontFamily: FONT,
      }}
    >
      <span>{docKindIcon(f.mimeType)}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: "calc(13.5px * var(--fs, 1))", color: T.txt, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.name}</span>
      <span style={{ fontSize: "calc(11.5px * var(--fs, 1))", color: T.txtMute, fontFamily: MONO, whiteSpace: "nowrap" }}>{sub}</span>
      {sel === f.id && <span style={{ color: T.violet, fontWeight: 800 }}>✓</span>}
    </button>
  );
  const tabBtn = (k, l, disabled) => (
    <button
      onClick={() => !disabled && setTab(k)}
      style={{
        ...smallBtn(tab === k ? `${T.violet}1c` : T.glass, disabled ? T.txtMute : tab === k ? T.violet : T.txtDim),
        border: `1px solid ${tab === k ? T.violet : T.border}`,
        fontWeight: tab === k ? 800 : 600,
        cursor: disabled ? "not-allowed" : "pointer",
      }}
    >
      {l}
    </button>
  );
  return (
    <div>
      <div style={{ display: "flex", gap: 6, marginBottom: 10, alignItems: "center", flexWrap: "wrap" }}>
        {tabBtn("local", "From computer")}
        {tabBtn("drive", "From Google Drive", !connected)}
        {!connected && <span style={{ fontSize: "calc(12px * var(--fs, 1))", color: T.txtMute }}>connect Google to pick from Drive</span>}
      </div>
      {tab === "local" ? (
        <React.Fragment>
          <input
            ref={fileRef}
            type="file"
            accept={AI_ACCEPT}
            style={{ display: "none" }}
            onChange={(e) => {
              pickLocal(e.target.files && e.target.files[0]);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileRef.current && fileRef.current.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              pickLocal(e.dataTransfer.files && e.dataTransfer.files[0]);
            }}
            style={{
              width: "100%",
              padding: "20px 14px",
              borderRadius: 4,
              border: `2px dashed ${drag || (source && source.kind === "local") ? T.violet : T.border}`,
              background: source && source.kind === "local" ? `${T.violet}0a` : T.inputBg,
              cursor: "pointer",
              fontFamily: FONT,
              color: T.txt,
            }}
          >
            <div style={{ fontSize: 22 }}>{source && source.kind === "local" ? docKindIcon(source.mimeType) : <Icon name="file" size={22} />}</div>
            <div style={{ fontWeight: 700, fontSize: "calc(14.5px * var(--fs, 1))", marginTop: 4 }}>
              {source && source.kind === "local" ? source.name : "Choose or drop a file"}
            </div>
            <div style={{ fontSize: "calc(12.5px * var(--fs, 1))", color: T.txtMute, marginTop: 2 }}>
              {source && source.kind === "local" ? `${Math.round(source.size / 1024)} KB, click to change` : "PDF, or a photo/scan (JPG, PNG)"}
            </div>
          </button>
        </React.Fragment>
      ) : (
        <div>
          <input placeholder="Search Drive by file name" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...inSt(), marginBottom: 8 }} />
          <div style={{ border: `1px solid ${T.border}`, borderRadius: 4, maxHeight: 250, overflowY: "auto", background: "#fff" }}>
            {aiDocs.length > 0 && !q && (
              <React.Fragment>
                <div style={{ ...subHead(T.violet), margin: 0, padding: "7px 9px 3px", fontSize: "calc(11px * var(--fs, 1))" }}>This deal's documents</div>
                {aiDocs.map((d) => (
                  <Row key={"d" + d.id} f={{ id: d.driveFileId, name: d.name, mimeType: d.mimeType, size: d.size }} sub={d.kind || fmtDateShort(d.date)} />
                ))}
                <div style={{ ...subHead(T.txtMute), margin: 0, padding: "7px 9px 3px", fontSize: "calc(11px * var(--fs, 1))" }}>Recent in Drive</div>
              </React.Fragment>
            )}
            {busy && <div style={{ padding: 10, fontSize: "calc(13px * var(--fs, 1))", color: T.txtMute }}>⏳ searching…</div>}
            {!busy && files && files.length === 0 && <div style={{ padding: 10, fontSize: "calc(13px * var(--fs, 1))", color: T.txtMute }}>No PDFs, images or Google Docs match.</div>}
            {!busy &&
              (files || []).map((f) => (
                <Row key={f.id} f={f} sub={`${f.modifiedTime ? fmtDateShort(isoOf(new Date(f.modifiedTime))) : ""}${f.size ? `, ${Math.round(f.size / 1024)} KB` : ""}`} />
              ))}
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <input
              placeholder="…or paste a Google Drive / Docs link"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && useLink()}
              style={{ ...inSt(), fontSize: "calc(13px * var(--fs, 1))" }}
            />
            <button onClick={useLink} disabled={!link.trim()} style={{ ...smallBtn(link.trim() ? T.violet : T.glass, link.trim() ? "#fff" : T.txtMute), whiteSpace: "nowrap" }}>
              Use link
            </button>
          </div>
          {source && source.kind === "drive" && (
            <div style={{ fontSize: "calc(13px * var(--fs, 1))", marginTop: 8, color: T.violet, fontWeight: 700 }}>
              Selected: {docKindIcon(source.mimeType)} {source.name}
              {source.mimeType === GDOC_MIME ? <span style={{ color: T.txtMute, fontWeight: 400 }}> (Google Doc — read as PDF)</span> : null}
            </div>
          )}
        </div>
      )}
      {err && <div style={{ fontSize: "calc(12.5px * var(--fs, 1))", color: T.red, marginTop: 6 }}>{err}</div>}
    </div>
  );
}

// ---------- Saved analyses list (reopen without re-uploading or paying again) ----------
function AnalysesList({ analyses, kinds, onOpen, onView, onDelete, empty }) {
  const list = (analyses || []).filter((a) => !kinds || kinds.includes(analysisKey(a)));
  if (!list.length) return empty ? <div style={{ fontSize: "calc(14px * var(--fs, 1))", color: T.txtMute, lineHeight: 1.5 }}>{empty}</div> : null;
  return (
    <div className="analyses">
      {list.map((a) => {
        const k = analysisKey(a);
        const meta =
          a.result && a.result.v === 2
            ? (() => {
                const P = a.result.packages || [];
                const n = P.reduce((t, p) => t + (p.sections || []).length, 0),
                  q = P.reduce((t, p) => t + (p.payments || []).length, 0);
                return `${P.length === 1 ? P[0].name : `${P.length} packages`}: ${n} section${n === 1 ? "" : "s"}, ${q} payment${q === 1 ? "" : "s"}${a.result.total ? `, ${fmt(a.result.total)}` : ""}${a.result.signed ? ", signed" : ""}`;
              })()
            : a.kind === "sow"
            ? `${(a.result && a.result.milestones && a.result.milestones.length) || 0} milestones${a.result && a.result.total ? `, ${fmt(a.result.total)}` : ""}`
            : a.kind === "contract"
            ? `${(a.result && a.result.payments && a.result.payments.length) || 0} payments${a.result && a.result.contract_total ? `, ${fmt(a.result.contract_total)}` : ""}${a.result && a.result.contractor ? `, ${a.result.contractor}` : ""}`
            : `${(a.result && a.result.lines && a.result.lines.length) || 0} lines${a.result && a.result.closing_date ? `, closed ${fmtDateShort(a.result.closing_date)}` : ""}`;
        return (
          <div key={a.id} className="analysis-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: `1px solid ${T.border}` }}>
            <span style={{ color: T.txtMute, display: "flex" }}>
              <Icon name="file" />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: "calc(14.5px * var(--fs, 1))", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {ANALYSIS_LABEL[k]} <span style={{ fontWeight: 400, color: T.txtDim }}>{a.fileName}</span>
              </div>
              <div style={{ fontSize: "calc(13px * var(--fs, 1))", color: T.txtMute, marginTop: 1 }}>
                {meta}, read {fmtTs(a.date)}
                {a.by ? ` by ${nameOnly(a.by)}` : ""}.{" "}
                {a.appliedAt ? <span style={{ color: T.green, fontWeight: 600 }}>Applied {fmtDateShort(isoOf(new Date(a.appliedAt)))}</span> : <span style={{ color: T.amber, fontWeight: 600 }}>Not applied</span>}
              </div>
            </div>
            <button onClick={() => onOpen(a)} title="Review the mapping again: no upload, no new AI read" style={smallBtn("#FFFFFF", T.blue)}>
              Open
            </button>
            {a.driveFileId && onView && (
              <button onClick={() => onView(a)} title="View the document in Drive" style={smallBtn(T.glass, T.txtDim)}>
                View
              </button>
            )}
            {onDelete && (
              <button onClick={() => onDelete(a)} title="Delete this saved analysis" aria-label="Delete analysis" style={iconBtn()}>
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ApiKeyNote({ onOpenSettings }) {
  return (
    <Note tone={T.amber}>
      Reading a new document needs an Anthropic API key — add it in{" "}
      <button onClick={onOpenSettings} style={{ ...iconBtn(T.teal), fontSize: "calc(13px * var(--fs, 1))", fontWeight: 700, padding: 0 }}>
        Settings
      </button>
      . Saved analyses below open without a key.
    </Note>
  );
}
const loadPayload = (source, driveApi) => (source.kind === "local" ? payloadFromLocal(source.file) : driveApi.download(source.file));
// v153: err: docError's { text, key }; again: read the same file once more
const readErrorNote = (err, onOpenSettings, again) => (
  <div className="rd-err">
    <Note tone={T.red}>
      <b>Couldn't read the document.</b> {err && err.text}
      {err && err.key ? (
        <React.Fragment>
          {" "}
          Open{" "}
          <button onClick={onOpenSettings} style={{ ...iconBtn(T.teal), fontSize: "calc(13px * var(--fs, 1))", fontWeight: 700, padding: 0 }}>
            Settings
          </button>{" "}
          and press <b>Test key</b>.
        </React.Fragment>
      ) : again ? (
        <React.Fragment>
          {" "}
          <button type="button" className="link-btn rd-again" onClick={again}>
            Try again
          </button>
        </React.Fragment>
      ) : null}
    </Note>
  </div>
);
// while Claude reads: what it reads, how long it usually takes and how long it's been, and a way out
function ReadingNow({ name, usual, onCancel }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setS(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="rd-now" role="status">
      <div className="spin" />
      <b>Reading {name || "the document"}…</b>
      <span>
        {usual}
        {s >= 10 ? ` ${s} seconds so far.` : ""}
      </span>
      <button type="button" style={btnGhost()} onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
// v153: an amount in a review's table. What's typed stays as typed until it's a number, so a minus sign isn't lost on the
// way (typing −250, a credit, was saved as 250, a cost)
function AmtCell({ value, onChange, label }) {
  const [t, setT] = useState(String(value));
  useEffect(() => {
    if (num(t) !== num(value)) setT(String(value));
  }, [value]);
  const n = (s) => {
    const x = parseFloat(String(s).replace(/[$,\s]/g, "").replace(/^[\u2212\u2013]/, "-").replace(/^\((.*)\)$/, "-$1"));
    return Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
  };
  return (
    <input
      inputMode="text"
      value={t}
      aria-label={label}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setT(e.target.value);
        const v = n(e.target.value);
        if (v != null) onChange(v);
      }}
      onBlur={() => {
        const v = n(t);
        if (v == null) onChange(0);
        setT(String(v == null ? 0 : v));
      }}
      style={{ ...inSt(), width: 100, padding: "4px 6px", fontSize: "calc(13px * var(--fs, 1))", fontFamily: MONO, textAlign: "right", color: value < 0 ? T.green : T.txt }}
    />
  );
}
function SaveDocOption({ source, existing, opts, o, connected, dealDocs }) {
  if (!source) return null; // reopened analysis — the document was handled when it was first read
  if (source.kind === "drive") {
    const listed = (dealDocs || []).some((d) => d.driveFileId === source.file.id);
    if (listed) return null;
    return (
      <CheckRow checked={opts.saveDoc} onChange={o("saveDoc")}>
        List this Drive file under the deal's Documents
      </CheckRow>
    );
  }
  if (existing && existing.driveFileId) return null;
  return (
    <CheckRow checked={opts.saveDoc} onChange={o("saveDoc")} disabled={!connected}>
      Save the file to Drive and list it under the deal's Documents{!connected ? " — connect Google first" : ""}
    </CheckRow>
  );
}

const fmt2 = (v) => {
  const n = Number(v) || 0;
  const s = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 });
  return (n < 0 ? "−$" : "$") + s;
};
// ---------- Closing statement ----------
function ClosingImportModal({ initialSide, initialSource, apiKey, ctx, existing, onAnalyzed, onApply, onClose, onOpenSettings, driveApi }) {
  const [side, setSide] = useState((existing && existing.review && existing.review.side) || (existing && existing.side) || initialSide || "buy");
  const [source, setSource] = useState(initialSource || null);
  const [step, setStep] = useState("pick"); // pick | loading | review | error
  const [err, setErr] = useState(null);
  const R = useReading(3);
  const [notStmt, setNotStmt] = useState(null); // v150: { name, type }: the file read has no statement lines in it
  const [out, setOut] = useState(null);
  const [rec, setRec] = useState(existing || null);
  const [lines, setLines] = useState([]);
  const [showSkipped, setShowSkipped] = useState(false);
  const [price, setPrice] = useState(0);
  const [closingDate, setClosingDate] = useState("");
  const [opts, setOpts] = useState({});
  const sIdx = stageIdx(ctx.stage);
  const prevImported = (ctx.actuals || []).filter((a) => a.tag === `stmt_${side}`).length;
  const purchaseEntries = (ctx.actuals || []).filter((a) => a.tag === "purchase_price");
  const hasPurchaseEntry = purchaseEntries.length > 0;
  const emdLogged = ledgerEmd(ctx.actuals);
  const resetOpts = (sd) => {
    const advanced = sd === "buy" ? sIdx >= 1 || ctx.stage === "dead" : sIdx >= 3;
    // A closing statement records what actually happened: it goes to the actuals (ledger, final sale
    // price) only. Flip analysis keeps the original underwriting untouched, to compare against.
    setOpts({
      addLedger: true,
      replacePrev: true,
      setPrice: sd === "sell",
      addPurchase: sd === "buy" && !hasPurchaseEntry,
      replacePurchase: sd === "buy" && hasPurchaseEntry,
      combine: true,
      countCredits: true,
      saveDoc: true,
    });
  };
  // Rebuild review lines; when reopening, restore the mapping that was last applied/edited.
  const build = (o, sd, review) => {
    let ls = stmtLinesForSide(o, sd);
    // mappings saved before v42 knew nothing of assignment fees, the EMD or credits: start those afresh
    if (review && review.side === sd && review.v === 3 && Array.isArray(review.lines)) {
      const byId = Object.fromEntries(review.lines.map((r) => [r.id, r]));
      ls = ls.map((l) => (byId[l.id] ? { ...l, target: byId[l.id].target, include: byId[l.id].include, amount: byId[l.id].amount } : l));
    }
    setLines(ls);
    setPrice(review && review.side === sd && review.price != null ? review.price : stmtPriceForSide(o, sd));
    setClosingDate(review && review.closingDate != null ? review.closingDate : o.closing_date || "");
    resetOpts(sd);
  };
  const openRecord = (r) => {
    const sd = (r.review && r.review.side) || r.side || side;
    setRec(r);
    setSide(sd);
    setOut(r.result);
    build(r.result, sd, r.review);
    setStep("review");
  };
  useEffect(() => {
    if (existing) openRecord(existing);
    // a file dropped on Expenses & Documents: start reading straight away
    else if (initialSource && apiKey) run();
  }, []);
  const run = async () => {
    if (!source) return;
    setStep("loading");
    setErr(null);
    setNotStmt(null);
    try {
      const got = await R.read(async (signal) => {
        const payload = await loadPayload(source, driveApi);
        return { payload, o: await extractClosingStatement(apiKey, payload, signal) };
      });
      if (got === READ_OFF) return setStep("pick");
      const { payload, o } = got;
      // v150: another document (an insurance certificate, a contract): it used to open as a statement of 0 lines, whose
      // Apply took off the closing costs already in the ledger
      if (!stmtHasLines(o)) {
        setNotStmt({ name: payload.name, type: String(o.document_type || "").trim() });
        setSource(null);
        setStep("pick");
        return;
      }
      const r = onAnalyzed({
        kind: "closing",
        side,
        fileName: payload.name,
        driveFileId: payload.driveSourceId || null,
        mimeType: payload.sourceMime || payload.mediaType,
        docType: o.document_type || "",
        result: o,
      });
      setRec(r);
      setOut(o);
      build(o, side);
      setStep("review");
    } catch (e) {
      setErr(docError(e));
      setStep("error");
    }
  };
  const switchSide = (sd) => {
    setSide(sd);
    if (out) build(out, sd, rec && rec.review);
  };
  const setLine = (id, k, v) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, [k]: v } : l)));
  const targets = STMT_TARGETS[side];
  const targetLabel = Object.fromEntries(targets);
  const isBuy = side === "buy";
  const relevant = isBuy ? lines : lines.filter((l) => l.category !== "price");
  const shown = showSkipped ? relevant : relevant.filter((l) => l.target !== "ignore" || l.include);
  const skippedCount = relevant.filter((l) => l.target === "ignore" && !l.include).length;
  const included = relevant.filter((l) => l.include && l.target !== "ignore");
  const isCost = (l) => l.target !== "price" && l.target !== "deposit" && l.target !== "credit";
  const totalsBy = {};
  included.filter(isCost).forEach((l) => (totalsBy[l.target] = (totalsBy[l.target] || 0) + l.amount));
  const buyS = isBuy && out ? stmtBuySummary(lines, out) : null;
  const sellS = !isBuy && out ? stmtSellSummary(lines, out) : null;
  const effPrice = buyS ? buyS.price : price;
  // the ledger's purchase entry: the price, less any EMD already logged on its own
  // the ledger's purchase entry: the price, less the EMD already logged as its own entry
  const purchaseAmt = buyS ? r2(buyS.price - emdLogged) : 0;
  const purchaseWhy = buyS && emdLogged > 0 ? ` (${fmt2(buyS.price)} less the ${fmt2(emdLogged)} EMD already in the ledger)` : "";
  const purchaseLabel = buyS
    ? `Purchase price ${fmt(buyS.price)}${buyS.assignment > 0 ? ` (${fmt(buyS.sellerPrice)} to the seller + ${fmt(buyS.assignment)} assignment / JV)` : ""}${
        emdLogged > 0 ? `, paid at closing, less the ${fmt2(emdLogged)} EMD paid earlier` : ""
      }`
    : "";
  // what the purchase entry is made of, for the ledger's breakdown
  const purchaseItems = buyS
    ? [
        ...lines.filter((l) => l.include && l.target === "price").map((l) => ({ label: l.category === "price" ? `Sales price to the seller (${l.description})` : l.description, amount: l.amount })),
        ...(emdLogged > 0 ? [{ label: "Less the EMD paid before closing (its own entry)", amount: -emdLogged }] : []),
      ]
    : [];
  const credits = buyS ? buyS.creditLines.map((l) => ({ label: l.description, amount: r2(-l.amount), kind: l.category === "tax_proration" ? "tax" : "other" })) : [];
  const oldPurchase = r2(purchaseEntries.reduce((t, a) => t + num(a.amount), 0));
  const prevCredits = (ctx.actuals || []).filter((a) => a.tag === STMT_CREDIT_TAG).length;
  const costLines = included.filter(isCost);
  const ledgerAfter = buyS ? r2((ctx.actuals || []).filter((a) => a.tag !== "stmt_buy" && a.tag !== "purchase_price").reduce((t, a) => t + (a.cat === "Acquisition" && (a.tag === "emd" || (!a.tag && STMT_DEPOSIT_RE.test(a.label || ""))) ? num(a.amount) : 0), 0) + purchaseAmt + buyS.closing + buyS.other) : 0;
  const closingCosts = costLines.filter((l) => l.target.startsWith("txn:") || l.target === "points").reduce((s, l) => s + l.amount, 0);
  const otherCosts = costLines.filter((l) => l.target === "holding" || l.target === "interest").reduce((s, l) => s + l.amount, 0);
  const dn = houseNo(out && out.property_address),
    an = houseNo(ctx.address);
  const addrMismatch = dn && an && dn !== an;
  const sideLabel = side === "buy" ? "Purchase" : "Sale";
  const o = (k) => (v) => setOpts((p) => ({ ...p, [k]: v }));
  // v150: is there anything to put in the ledger? Nothing is replaced with nothing
  const canApply =
    (!!opts.addLedger && costLines.length > 0) ||
    (!!buyS && buyS.price > 0 && !!(opts.addPurchase || opts.replacePurchase)) ||
    (!!buyS && credits.length > 0 && !!opts.countCredits) ||
    (!isBuy && effPrice > 0 && lines.length > 0 && !!opts.setPrice);
  const saved = (ctx.analyses || []).filter((a) => a.kind === "closing");
  const apply = () =>
    onApply({
      analysisId: rec && rec.id,
      side,
      lines: costLines,
      review: { v: 3, side, price: effPrice, closingDate, lines: lines.map((l) => ({ id: l.id, target: l.target, include: l.include, amount: l.amount })) },
      price: effPrice,
      purchaseEntry: buyS && buyS.price > 0 ? { amount: purchaseAmt, label: purchaseLabel, items: purchaseItems } : null,
      credits: opts.countCredits ? credits : [],
      closingDate,
      opts,
      source,
      docType: out.document_type,
    });

  return (
    <Modal
      kicker="Closing statement import"
      title={step === "review" ? `${sideLabel} closing statement` : "Import a closing statement"}
      onClose={step === "loading" ? () => {} : onClose}
      width={step === "review" ? 760 : 560}
    >
      {(step === "pick" || step === "error") && (
        <React.Fragment>
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {[
              ["buy", "Purchase (we bought)"],
              ["sell", "Sale (we sold)"],
            ].map(([k, l]) => (
              <button
                key={k}
                onClick={() => setSide(k)}
                style={{
                  ...smallBtn(side === k ? `${T.violet}1c` : T.glass, side === k ? T.violet : T.txtDim),
                  border: `1px solid ${side === k ? T.violet : T.border}`,
                  fontWeight: side === k ? 800 : 600,
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {saved.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <div style={subHead(T.violet)}>Already analyzed for this deal</div>
              <AnalysesList analyses={saved} onOpen={openRecord} />
            </div>
          )}
          {!apiKey ? (
            <ApiKeyNote onOpenSettings={onOpenSettings} />
          ) : (
            <React.Fragment>
              <div style={subHead()}>New document</div>
              <DocSourcePicker source={source} onSource={setSource} connected={ctx.connected} driveApi={driveApi} dealDocs={ctx.dealDocs} />
            </React.Fragment>
          )}
          {step === "error" && readErrorNote(err, onOpenSettings, source ? run : null)}
          {notStmt && (
            <Note tone={T.red}>
              <b>“{notStmt.name}” isn't a closing statement.</b> {notStmt.type ? `Claude read it as “${notStmt.type}”, with ` : "It has "}no statement lines in it, so nothing was saved or changed. Choose the statement itself: a HUD-1, an ALTA settlement statement or a Closing Disclosure.
            </Note>
          )}
          <Note>
            Use the final statement after closing. Claude reads every line, then you review each one before it goes to the Actuals Ledger. Only the{" "}
            {side === "buy" ? "buyer's" : "seller's"} side is used. The result is saved on the deal, so you can reopen it later without uploading or paying again.
          </Note>
          <div style={{ display: "flex", gap: 9, justifyContent: "flex-end" }}>
            <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
              Cancel
            </button>
            {apiKey && (
              <button
                onClick={run}
                disabled={!source}
                style={{ ...bs(source ? T.violet : T.glass, source ? "#fff" : T.txtMute), border: "none", cursor: source ? "pointer" : "not-allowed" }}
              >
                Read statement
              </button>
            )}
          </div>
        </React.Fragment>
      )}
      {step === "loading" && <ReadingNow name={source && source.name} usual="Usually 15 to 40 seconds." onCancel={R.cancel} />}
      {step === "review" && out && (
        <React.Fragment>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: "calc(13.5px * var(--fs, 1))", color: T.txtDim, marginBottom: 8 }}>
            <Chip color={T.violet}>{out.document_type || "Statement"}</Chip>
            <span>{out.property_address || "address not found"}</span>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: "calc(12px * var(--fs, 1))" }}>reading as</span>
            {[
              ["buy", "Purchase"],
              ["sell", "Sale"],
            ].map(([k, l]) => (
              <button
                key={k}
                onClick={() => switchSide(k)}
                style={{
                  ...smallBtn(side === k ? `${T.violet}1c` : T.glass, side === k ? T.violet : T.txtDim),
                  border: `1px solid ${side === k ? T.violet : T.border}`,
                  padding: "4px 9px",
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {rec && (
            <div style={{ fontSize: "calc(12px * var(--fs, 1))", color: T.txtMute, marginBottom: 8 }}>
              Saved analysis of <b>{rec.fileName}</b>, read {fmtTs(rec.date)}
              {rec.appliedAt ? `, last applied ${fmtTs(rec.appliedAt)}` : ""}
            </div>
          )}
          {addrMismatch && (
            <Note tone={T.red}>
              The statement's address ({out.property_address}) doesn't match this deal ({ctx.address}). Check you picked the right file.
            </Note>
          )}
          <div className="field-grid-2" style={grid2}>
            {isBuy ? (
              <div className="stmt-price">
                <span>Purchase price</span>
                <b>{fmt(effPrice)}</b>
                {buyS && buyS.assignment > 0 && (
                  <em>
                    {fmt(buyS.sellerPrice)} to the seller + {fmt(buyS.assignment)} assignment / JV
                  </em>
                )}
              </div>
            ) : (
              <Field label={`${sideLabel} price on statement`} value={price} onChange={setPrice} prefix="$" step={1000} />
            )}
            <TextIn label="Closing date" type="date" value={closingDate} onChange={setClosingDate} />
          </div>
          <div style={{ overflowX: "auto", border: `1px solid ${T.border}`, borderRadius: 4 }}>
            <table className="stmt-tab" style={{ width: "100%", borderCollapse: "collapse", fontSize: "calc(13.5px * var(--fs, 1))" }}>
              <thead>
                <tr style={{ background: T.inputBg, fontSize: "calc(13px * var(--fs, 1))", fontWeight: 500, color: T.txtMute }}>
                  <th style={{ padding: "6px 8px", width: 28 }}></th>
                  <th style={{ padding: "6px 8px", textAlign: "left" }}>Line on statement</th>
                  <th style={{ padding: "6px 8px", textAlign: "right", width: 110 }}>{side === "buy" ? "Buyer pays" : "Seller pays"}</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", width: 245 }}>Goes to</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.id} style={{ borderTop: `1px solid ${T.border}`, opacity: l.include ? 1 : 0.5 }}>
                    <td style={{ padding: "4px 8px", textAlign: "center" }}>
                      <input type="checkbox" checked={l.include} onChange={(e) => setLine(l.id, "include", e.target.checked)} />
                    </td>
                    <td style={{ padding: "4px 8px" }}>{l.description}</td>
                    <td style={{ padding: "4px 8px", textAlign: "right" }}>
                      <AmtCell value={l.amount} onChange={(v) => setLine(l.id, "amount", v)} label={`Amount: ${l.description}`} />
                    </td>
                    <td style={{ padding: "4px 8px" }}>
                      <select
                        value={l.target}
                        onChange={(e) => {
                          const v = e.target.value;
                          setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, target: v, include: v !== "ignore" } : x)));
                        }}
                        style={{ ...inSt(), padding: "4px 6px", fontSize: "calc(13px * var(--fs, 1))" }}
                      >
                        {targets.map(([v, lb]) => (
                          <option key={v} value={v}>
                            {lb}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "calc(12.5px * var(--fs, 1))", color: T.txtMute, margin: "6px 2px 10px", flexWrap: "wrap", gap: 6 }}>
            <span>Negative amounts are credits to us (they reduce the cost). Type a minus for a credit.</span>
            {skippedCount > 0 && (
              <button onClick={() => setShowSkipped((s) => !s)} style={{ ...iconBtn(T.teal), fontSize: "calc(12.5px * var(--fs, 1))" }}>
                {showSkipped ? "Hide" : "Show"} {skippedCount} skipped line{skippedCount === 1 ? "" : "s"} ({isBuy ? "loans, payoffs" : "price, loan, deposits, payoffs"})
              </button>
            )}
          </div>
          {buyS ? (
            <div className="stmt-sum">
              <MiniRow label="Purchase price" value={fmt2(buyS.price)} />
              <MiniRow label="Closing costs (title, recording and fees)" value={fmt2(buyS.closing)} />
              {buyS.other !== 0 && <MiniRow label="Prorations and interest we paid" value={fmt2(buyS.other)} />}
              <MiniRow label="Cost of the purchase" value={fmt2(buyS.total)} strong color={T.violet} />
              {buyS.taxCredits !== 0 && <MiniRow label="Property tax credit from the seller (counted under Holding)" value={"−" + fmt2(-buyS.taxCredits)} color={T.green} />}
              {buyS.otherCredits !== 0 && <MiniRow label="Other credits from the seller" value={"−" + fmt2(-buyS.otherCredits)} color={T.green} />}
              {buyS.credits !== 0 && <MiniRow label="Net cost after the seller's credits" value={fmt2(buyS.net)} strong />}
              <div className="stmt-paid">
                Paid: {buyS.deposit > 0 ? `${fmt2(buyS.deposit)} EMD before closing + ` : ""}
                {fmt2(buyS.cashAtClosing)} at closing{buyS.loans > 0 ? ` + ${fmt2(buyS.loans)} loan` : ""}
                {buyS.credits !== 0 ? `; the other ${fmt2(-buyS.credits)} is the seller's credit` : ""}
                {Math.abs(buyS.deposit + buyS.cashAtClosing + buyS.loans - buyS.credits - buyS.total) < 1 ? `. Together: ${fmt2(buyS.total)}.` : "."}
              </div>
              {buyS.check === "ok" && <div className="stmt-check ok">Every line is read: they add up to the statement's {fmt2(buyS.cashAtClosing)} due from the buyer.</div>}
              {buyS.check === "off" && (
                <div className="stmt-check off">
                  The lines add up to {fmt2(buyS.linesCash)} but the statement says {fmt2(buyS.cashAtClosing)} is due from the buyer. A line is missing or misread: compare with the
                  statement before applying.
                </div>
              )}
              {buyS.check === "none" && <div className="stmt-check">The statement's totals weren't read, so the lines can't be checked against them. Read the statement again to check.</div>}
              {buyS.taxCredit && (
                <div className="stmt-paid">
                  The tax credit is the seller's share of the property taxes up to closing. We pay those taxes later (with the tax bill, or through the
                  sale's tax proration), so the credit counts under Holding, next to them.
                </div>
              )}
            </div>
          ) : (
          <div style={{ background: T.inputBg, borderRadius: 4, padding: "8px 14px", marginBottom: 10 }}>
            {Object.keys(totalsBy).map((k) => (
              <MiniRow key={k} label={targetLabel[k]} value={fmt(totalsBy[k])} />
            ))}
            <MiniRow label="Closing costs (cost rows)" value={fmt(closingCosts)} strong color={T.violet} />
            {otherCosts !== 0 && <MiniRow label="Prorations & interest (ledger only)" value={fmt(otherCosts)} />}
            {sellS && sellS.taxes !== 0 && (
              <div className="stmt-paid">
                {sellS.taxes > 0
                  ? `Property taxes up to the sale, which we pay at closing: ${fmt2(sellS.taxes)}. Counted under Holding, next to the tax credit we got when we bought.`
                  : `Property tax credit to us at the sale: ${fmt2(-sellS.taxes)}. Counted under Holding.`}
              </div>
            )}
            {sellS && sellS.check === "ok" && <div className="stmt-check ok">Every line is read: they add up to the statement's {fmt2(sellS.proceeds)} to the seller.</div>}
            {sellS && sellS.check === "off" && (
              <div className="stmt-check off">
                The lines leave {fmt2(sellS.linesProceeds)} for the seller but the statement says {fmt2(sellS.proceeds)}. A line is missing or misread.
              </div>
            )}
          </div>
          )}
          <div style={subHead(T.violet)}>Apply to this deal</div>
          <CheckRow checked={opts.addLedger} onChange={o("addLedger")}>
            Add the {isBuy ? "closing costs" : "selling costs"} to the Actuals Ledger, dated {closingDate ? fmtDate(closingDate) : "today"}
          </CheckRow>
          {opts.addLedger && costLines.length > 1 && (
            <div style={{ paddingLeft: 22 }}>
              <CheckRow checked={opts.combine} onChange={o("combine")}>
                One entry per ledger category instead of {costLines.length} separate lines (click the entry to see them)
              </CheckRow>
            </div>
          )}
          {opts.addLedger && prevImported > 0 && costLines.length > 0 && (
            <div style={{ paddingLeft: 22 }}>
              <CheckRow checked={opts.replacePrev} onChange={o("replacePrev")}>
                Replace the {prevImported} ledger entr{prevImported === 1 ? "y" : "ies"} from the previous {side === "buy" ? "purchase" : "sale"} statement import
              </CheckRow>
            </div>
          )}
          {buyS && buyS.price > 0 && !hasPurchaseEntry && (
            <CheckRow checked={opts.addPurchase} onChange={o("addPurchase")}>
              Log the purchase price paid at closing in the ledger: {fmt2(purchaseAmt)}
              {purchaseWhy}
            </CheckRow>
          )}
          {buyS && buyS.price > 0 && hasPurchaseEntry && (
            <CheckRow checked={opts.replacePurchase} onChange={o("replacePurchase")}>
              {Math.abs(oldPurchase - purchaseAmt) >= 0.01 ? (
                <>
                  Correct the purchase price entry in the ledger from {fmt2(oldPurchase)} to {fmt2(purchaseAmt)}
                  {purchaseWhy}
                </>
              ) : (
                <>Add the breakdown to the purchase price entry in the ledger ({fmt2(oldPurchase)})</>
              )}
            </CheckRow>
          )}
          {buyS && credits.length > 0 && (
            <CheckRow checked={opts.countCredits} onChange={o("countCredits")}>
              Count the seller's {fmt2(credits.reduce((t, c) => t + c.amount, 0))} credit in the ledger, as a credit
              {credits.every((c) => c.kind === "tax") ? " under Holding (property taxes)" : ""}
              {prevCredits > 0 ? " (replaces the credit from the previous import)" : ""}
            </CheckRow>
          )}
          {buyS && credits.length === 0 && prevCredits > 0 && canApply && (
            <div className="stmt-note">The seller's credit from the previous import stays in the ledger: this statement has none.</div>
          )}
          {!isBuy && effPrice > 0 && (
            <CheckRow checked={opts.setPrice} onChange={o("setPrice")}>
              Record {fmt(effPrice)} as the final sale price
            </CheckRow>
          )}
          {buyS && opts.addLedger && (opts.addPurchase || opts.replacePurchase || (hasPurchaseEntry && Math.abs(oldPurchase - purchaseAmt) < 0.01)) && (
            <div className={"stmt-check" + (Math.abs(ledgerAfter - buyS.total) < 1 ? " ok" : "")}>
              Acquisition in the ledger after this: {fmt2(ledgerAfter)}
              {Math.abs(ledgerAfter - buyS.total) < 1 ? ", the same as the cost of the purchase." : `; the cost of the purchase on the statement is ${fmt2(buyS.total)}.`}
            </div>
          )}
          <SaveDocOption source={source} existing={rec} opts={opts} o={o} connected={ctx.connected} dealDocs={ctx.dealDocs} />
          <div className="stmt-note">
            {!lines.length ? "This reading has no statement lines in it, so there's nothing to apply." : !canApply ? "Nothing is ticked to apply." : "Flip analysis isn't changed: it keeps your original numbers to compare with these actuals."}
          </div>
          <div style={{ display: "flex", gap: 9, justifyContent: "flex-end", marginTop: 6 }}>
            <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
              Close
            </button>
            <button onClick={apply} disabled={!canApply} style={{ ...bs(canApply ? T.violet : T.glass, canApply ? "#fff" : T.txtMute), border: "none", cursor: canApply ? "pointer" : "not-allowed" }}>
              {costLines.length ? `Apply ${costLines.length} line${costLines.length === 1 ? "" : "s"}` : "Apply"}
            </button>
          </div>
        </React.Fragment>
      )}
    </Modal>
  );
}

// ---------- v92: a contractor's SOW, bid or agreement → work packages, stages, budget lines, payments ----------
// One window for every contractor document (it replaces the SOW and contract windows of v28 and v81). The document's
// own structure is kept: each package (the house, a garage, permits) with its sections as the rehab stages and their
// line items as printed; each package's payment schedule goes to Lien waivers with its contractor. The packages are
// matched to the ones already on the deal, so a signed agreement read after the SOW marks the house signed without
// touching the garage, and an agreement with no payment schedule keeps the one read from the SOW.
// ctx: { stage, address, repair, mgmt, contacts, analyses, dealDocs, connected, hasBaseline, actuals, onUnstart, onKeep,
//        targetPk (reading another contractor's offer for this package) }
const SC_STATUSES = [
  ["signed", "Signed"],
  ["open", "Proposed"],
  ["optional", "Optional"],
  ["dropped", "Not doing"],
];
const SC_DOC = { included: "In this document", optional: "Offered as an option", separate: "Separate agreement", excluded: "Not included" };
function ScopeImportModal({ apiKey, initialSource, ctx, existing, docKind, onAnalyzed, onApply, onClose, onOpenSettings, driveApi }) {
  const [source, setSource] = useState(initialSource || null);
  const [step, setStep] = useState("pick");
  const [err, setErr] = useState(null);
  const R = useReading(5);
  const [out, setOut] = useState(null);
  const [rec, setRec] = useState(existing || null);
  const [plan, setPlan] = useState([]);
  const [opts, setOpts] = useState({});
  const [openSec, setOpenSec] = useState({});
  const mg0 = ctx.mgmt || { rehab: { milestones: [] } };
  // v153: the document's start date is only a proposal until Apply: the dates here count from it, and the deal doesn't
  // change (it was saved as the planned start the moment the document was read). planStart: "" keeps the deal's own
  const started = !!(mg0.rehab && mg0.rehab.startDate);
  const mg = !started && opts.planStart ? { ...mg0, rehab: { ...mg0.rehab, sched: { ...(mg0.rehab.sched || {}), start: opts.planStart } } } : mg0;
  const deal = pkList(mg);
  const kind = (existing && existing.kind) || docKind || "sow";
  const allMs = (mg.rehab && mg.rehab.milestones) || [];
  const legacy = allMs.filter((x) => !x.pk);
  const L0 = lwOf(mg);
  const lockedN = (L0.payments || []).filter((p) => lwLocked(L0, p)).length;
  const looseOf = (pkId) => (L0.payments || []).filter((p) => !lwLocked(L0, p) && (pkId ? p.pk === pkId : !p.pk));
  // the deal's stages a payment can wait for (in Schedule order, with their dates)
  const msChoices = lwMsChoices(mg, todayISO());
  const msById = {};
  msChoices.forEach((m) => (msById[m.id] = m));
  const sameLbl = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const dealMs = (name) => (name ? msChoices.find((m) => sameLbl(m.label, name)) || pkFind(name, msChoices, (m) => m.label) : null);
  // the plan for one package read from the document: what happens to it on the deal
  const planFor = (o, p, i) => {
    const tgt = ctx.targetPk && o.packages.length === 1 ? deal.find((d) => d.id === ctx.targetPk) : null;
    const m = tgt || pkFind(p.name, deal);
    const ex = m ? pkStages(mg, m.id) : [];
    const noPrice = !(p.amount > 0) && !p.sections.length;
    let status =
      p.in_document === "optional" ? "optional" : p.in_document === "excluded" ? "dropped" : p.in_document === "separate" && noPrice ? "keep" : o.signed && p.in_document === "included" ? "signed" : "open";
    if (m && (noPrice || status === "dropped")) status = "keep";
    if (m && status === "open" && m.status === "signed" && !tgt) status = "keep"; // an unsigned copy doesn't undo a signature
    const start = scopeStartOf(o, p, i);
    const lastSec = p.sections.length - 1;
    // with no sections of its own, a payment at completion waits for the package's last stage on the deal (else the deal's last)
    const lastMs = (() => {
      const own = ex.length ? ex[ex.length - 1] : null;
      return own ? own.id : msChoices.length ? msChoices[msChoices.length - 1].id : "";
    })();
    const whenOf = (x) => {
      const w = scopeWhen(x, start);
      if (w.wk) return { ...w, stage: -1, ms: "" };
      const stage = x.stage >= 0 ? x.stage : x.due === "completion" && lastSec >= 0 ? lastSec : -1;
      if (stage >= 0) return { ...w, stage, ms: "" };
      const ms = (x.ms && msById[x.ms] && x.ms) || (dealMs(x.stageName) || {}).id || (x.due === "completion" && !w.date ? lastMs : "");
      if (ms) return { ...w, stage: -1, ms };
      if (!w.date && x.due === "signing") return { ...w, date: o.signed_date || o.document_date || "", stage: -1, ms: "" };
      if (!w.date && x.due === "start") return { ...w, date: start || "", stage: -1, ms: "" };
      if (!w.date && x.due === "completion") return { ...w, date: p.completion_date || o.completion_date || "", stage: -1, ms: "" };
      return { ...w, stage: -1, ms: "" };
    };
    return {
      include: !(p.in_document === "excluded" && !m),
      match: m ? m.id : "",
      status,
      // a signed agreement read after the SOW usually repeats its breakdown: the stages stay as they are
      stages: !p.sections.length ? "none" : ex.length && kind === "contract" ? "keep" : "replace",
      secs: p.sections.map((s) => ({ include: true, name: s.name })),
      opts: p.options.map(() => false),
      pays: scopeCloseoutWeek(
        p.payments,
        p.payments.map((x) => ({ include: true, covers: x.covers, amount: x.amount, final: x.final, trigger: x.trigger, percent: x.percent, ...whenOf(x) })),
      ),
      toLien: null, // null: follows the status (signed or proposed: yes)
      from: null, // v153: which stages of the deal its sections take over ({ stage id: section index, -1 none }); null: by name
    };
  };
  // ---------- v153: the deal's stages and the document's sections ----------
  // Expenses, payments and progress are tied to a stage. When a reading replaces the stages, each old one goes on as the
  // section it became: by its name, else a similar one, else the section chosen here. (Only the very same name used to
  // carry over: the expenses of a stage whose name had changed went to "Not assigned to a line" without a word.)
  const tiesOf = (id) => ({
    ex: (ctx.actuals || []).filter((a) => a.bl === "ms:" + id).length,
    pays: (L0.payments || []).filter((p) => p.ms === id).length + ((mg.pm && mg.pm.installments) || []).filter((i) => i.when === "ms:" + id).length,
  });
  const tiesText = (x) => {
    const t = tiesOf(x.id);
    return [x.status === "done" ? "done" : x.status === "doing" ? "in progress" : "", t.ex ? `${t.ex} expense${t.ex === 1 ? "" : "s"}` : "", t.pays ? `${t.pays} payment${t.pays === 1 ? "" : "s"}` : ""].filter(Boolean).join(", ");
  };
  const replaces = (i) => !!plan[i] && plan[i].include && plan[i].stages === "replace";
  // the section of package i that fits an old stage best, and how well: the same name, else words in common, else its
  // words in the section's line items ("Roof" in "House exterior": Roof replacement)
  const fitOf = (i, st) => {
    const x = plan[i],
      secs = out.packages[i].sections;
    const w = new Set(pkWords(st.label));
    let k = -1,
      score = 0;
    secs.forEach((s, n) => {
      if (!x.secs[n] || !x.secs[n].include) return;
      const nm = x.secs[n].name || s.name;
      const v = sameLbl(nm, st.label) || sameLbl(s.name, st.label) ? 1000 : 20 * [...new Set(pkWords(nm))].filter((y) => w.has(y)).length + (s.items || []).filter((it) => pkWords(it.name).some((y) => w.has(y))).length;
      if (v > score) (k = n), (score = v);
    });
    return { k, score };
  };
  // the old stages a package's new ones replace: its own, and (with the box ticked) the ones in no package that fit it
  // better than the other packages in this document
  const homeOf = (st) => {
    let at = plan.findIndex((_, i) => replaces(i)),
      bs = 0;
    plan.forEach((_, i) => {
      const s = replaces(i) ? fitOf(i, st).score : 0;
      if (s > bs) (at = i), (bs = s);
    });
    return at;
  };
  const oldsOf = (i) => (replaces(i) ? [...(plan[i].match ? pkStages(mg, plan[i].match) : []), ...(opts.legacyMs ? legacy.filter((st) => homeOf(st) === i) : [])] : []);
  const goesTo = (i, st) => {
    const x = plan[i];
    const v = x.from && x.from[st.id] != null ? x.from[st.id] : fitOf(i, st).k;
    return v >= 0 && x.secs[v] && x.secs[v].include ? v : -1;
  };
  // the ones to look at: something is tied to them, and no section has their very name
  const tiedOlds = (i) =>
    oldsOf(i).filter((st) => tiesText(st) && (fitOf(i, st).score < 1000 || (plan[i].from && plan[i].from[st.id] != null)));
  const build = (o, review, recId) => {
    // a reading reopened after it was applied: its packages are on the deal now (made from it, or found by name)
    const again = (x, i) => {
      if (x.match && deal.some((d) => d.id === x.match)) return x.match;
      const nm = o.packages[i] && o.packages[i].name;
      const m = (recId && deal.find((d) => d.src === recId && (pkScore(d.name, nm) > 0 || o.packages.length === 1))) || pkFind(nm, deal);
      return m ? m.id : "";
    };
    if (review && Array.isArray(review.plan) && review.plan.length === o.packages.length)
      setPlan(review.plan.map((x, i) => ({ ...x, match: again(x, i), pays: (x.pays || []).map((y) => ({ ...y, ms: y.ms && msById[y.ms] ? y.ms : "" })) })));
    else setPlan(o.packages.map((p, i) => planFor(o, p, i)));
    setOpts({
      legacyMs: legacy.length > 0 && !legacy.some((x) => x.status && x.status !== "todo"),
      payMode: "replace",
      setRepair: ctx.stage === "analyzing",
      addContact: !!o.contractor && !(ctx.contacts || []).some((c) => sameContact(c, { company: o.contractor, name: o.contact_name, email: o.email })),
      saveDoc: true,
      ...((review && review.opts) || {}),
      // never from an earlier review: the deal's planned start may have been changed by hand since
      planStart: !started && o.start_date && !(mg0.rehab.sched && mg0.rehab.sched.start) ? o.start_date : "",
    });
  };
  const openRecord = (r) => {
    const o = scopeOfRecord(r);
    setRec(r);
    setOut(o);
    build(o, r.review, r.id);
    setStep("review");
  };
  useEffect(() => {
    if (existing) openRecord(existing);
    else if (initialSource && apiKey) run();
  }, []);
  const run = async () => {
    if (!source) return;
    setStep("loading");
    setErr(null);
    try {
      const got = await R.read(async (signal) => {
        const payload = await loadPayload(source, driveApi);
        return { payload, o: await extractScope(apiKey, payload, msChoices.map((m) => m.label), signal) };
      });
      if (got === READ_OFF) return setStep("pick");
      const { payload, o } = got;
      const r = onAnalyzed({ kind, fileName: payload.name, driveFileId: payload.driveSourceId || null, mimeType: payload.sourceMime || payload.mediaType, docType: o.document_type || "", result: o });
      setRec(r);
      setOut(o);
      build(o);
      setStep("review");
    } catch (e) {
      setErr(docError(e));
      setStep("error");
    }
  };
  const setP = (i, patch) => setPlan((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setSec = (i, k, patch) => setPlan((xs) => xs.map((x, j) => (j === i ? { ...x, secs: x.secs.map((s, n) => (n === k ? { ...s, ...patch } : s)) } : x)));
  const setPay = (i, k, patch) => setPlan((xs) => xs.map((x, j) => (j === i ? { ...x, pays: x.pays.map((s, n) => (n === k ? { ...s, ...patch } : s)) } : x)));
  const setFinal = (i, k, v) => setPlan((xs) => xs.map((x, j) => (j === i ? { ...x, pays: x.pays.map((s, n) => ({ ...s, final: n === k ? v : v ? false : s.final })) } : x)));
  const o = (k) => (v) => setOpts((p) => ({ ...p, [k]: v }));
  const dn = houseNo(out && out.property_address),
    an = houseNo(ctx.address);
  const addrMismatch = dn && an && dn !== an;
  const saved = (ctx.analyses || []).filter((a) => a.kind === "sow" || a.kind === "contract");

  // ---------- what applying would do ----------
  const pkOut = (i) => out.packages[i];
  const lienOn = (x) => (x.toLien == null ? x.status === "signed" || x.status === "open" || (x.status === "keep" && !!x.match) : x.toLien);
  const amountOf = (x, p) => {
    const secs = p.sections.filter((s, k) => x.secs[k] && x.secs[k].include);
    const base = p.sections.length ? secs.reduce((t, s) => t + s.amount, 0) : p.amount;
    return base + p.options.reduce((t, op, k) => t + (x.opts[k] ? op.amount : 0), 0);
  };
  const used = plan.filter((x) => x.include);
  // the rehab budget after applying: every package that counts (not "Not doing"), and stages from before that stay
  const budgetAfter = (() => {
    if (!out) return 0;
    let t = 0;
    const touched = new Set();
    plan.forEach((x, i) => {
      if (!x.include) return;
      const p = pkOut(i);
      if (x.match) touched.add(x.match);
      const cur = x.match ? deal.find((d) => d.id === x.match) : null;
      const st = x.status === "keep" ? (cur ? pkStatus(cur) : "open") : x.status;
      if (st === "dropped") return;
      t += x.stages === "replace" ? amountOf(x, p) : x.match ? pkBudget(mg, x.match) : 0;
    });
    deal.forEach((d) => !touched.has(d.id) && d.status !== "dropped" && (t += pkBudget(mg, d.id)));
    if (!opts.legacyMs) t += legacy.reduce((s, x) => s + num(x.budget), 0);
    return Math.round(t);
  })();
  const payPlan = used.filter((x, i) => lienOn(x) && x.pays.some((y) => y.include));
  const replacing = (() => {
    const ids = new Set();
    plan.forEach((x) => x.include && lienOn(x) && x.pays.some((y) => y.include) && x.match && looseOf(x.match).forEach((p) => ids.add(p.id)));
    if (payPlan.length) looseOf("").forEach((p) => ids.add(p.id));
    return ids.size;
  })();
  const apply = () =>
    onApply({
      analysisId: rec && rec.id,
      kind,
      review: { plan, opts },
      opts,
      repairTotal: budgetAfter,
      signed: out.signed ? { by: out.signed_by, date: out.signed_date } : null,
      planStart: !started && opts.planStart && opts.planStart !== ((mg0.rehab.sched && mg0.rehab.sched.start) || "") ? opts.planStart : "",
      contractor: { company: out.contractor, name: out.contact_name, email: out.email, phone: out.phone },
      source,
      docType: out.document_type,
      packages: plan
        .map((x, i) => {
          if (!x.include) return null;
          const p = pkOut(i);
          const secs = p.sections.map((s, k) => ({ s, k, pl: x.secs[k] || { include: true, name: s.name } })).filter((y) => y.pl.include);
          const extra = p.options.filter((op, k) => x.opts[k]);
          // the old stages each section takes over: the first keeps its id and progress, the others' expenses and payments move to it
          const takes = {};
          oldsOf(i).forEach((st) => {
            const k = goesTo(i, st);
            if (k < 0) return;
            const l = (takes[k] = takes[k] || []);
            const nm = (x.secs[k] && x.secs[k].name) || p.sections[k].name;
            if (sameLbl(st.label, nm) || sameLbl(st.label, p.sections[k].name)) l.unshift(st.id);
            else if (tiesText(st)) l.push(st.id);
          });
          const stages = secs.map(({ s, pl, k: at }, n) => ({
            takes: takes[at] || [],
            label: String(pl.name || s.name).trim() || s.name,
            budget: Math.round(s.amount + (n === secs.length - 1 ? extra.reduce((t, op) => t + op.amount, 0) : 0)),
            items: [...s.items, ...(n === secs.length - 1 ? extra.map((op) => ({ name: op.name, amount: op.amount, scope: op.scope, option: true })) : [])],
            scope: s.items.map((it) => it.name).join(", "),
            from: s.name,
          }));
          // a payment due when a section is done waits for that section's stage (by its place among the kept ones)
          const stageAt = (k) => secs.findIndex((y) => y.k === k);
          return {
            idx: i,
            match: x.match,
            name: p.name,
            kind: p.kind,
            status: x.status,
            amount: Math.round(amountOf(x, p)),
            who: { company: out.contractor, name: out.contact_name, email: out.email, phone: out.phone },
            stagesMode: x.stages,
            stages: x.stages === "none" ? null : stages,
            pays: lienOn(x)
              ? x.pays
                  .filter((y) => y.include)
                  .map((y) => ({
                    amount: Math.max(0, num(y.amount)),
                    note: String(y.covers || "").trim(),
                    wk: y.wk || 0,
                    date: y.wk || y.ms ? "" : y.date || "",
                    printed: y.printed || "",
                    stage: y.wk || y.ms ? -1 : stageAt(y.stage),
                    stageName: !y.wk && y.stage >= 0 && p.sections[y.stage] ? p.sections[y.stage].name : "",
                    ms: y.wk ? "" : y.ms || "",
                    final: !!y.final,
                  }))
              : null,
            after: p.after,
          };
        })
        .filter(Boolean),
    });

  // ---------- rendering ----------
  const statusBtn = (i, x, k, l, tip) => (
    <button key={k} className={"sc-st" + (x.status === k ? " on s-" + k : "")} onClick={() => setP(i, { status: k })} title={tip}>
      {l}
    </button>
  );
  const pkCard = (p, i) => {
    const x = plan[i];
    if (!x) return null;
    const cur = x.match ? deal.find((d) => d.id === x.match) : null;
    const exStages = cur ? pkStages(mg, cur.id) : [];
    const amt = amountOf(x, p);
    const pays = x.pays.filter((y) => y.include);
    const paySum = pays.reduce((t, y) => t + num(y.amount), 0);
    const toL = lienOn(x);
    const loose = cur ? looseOf(cur.id).length : 0;
    const after = p.after >= 0 ? out.packages[p.after] : null;
    // the payments can wait for this package's own sections (when they become its stages), else for the deal's stages
    const secOpts = p.sections.length > 0 && x.stages === "replace";
    // what its weeks count from: a package that starts after another one has no date yet; else the deal's start
    const wkBase = after ? (cur && (cur.start || cur.after) ? lwPkStart(mg, cur.id).iso : "") : cur && cur.start ? cur.start : gtAnchor(mg, todayISO()).iso;
    return (
      <div key={i} className={"sc-pk" + (x.include ? "" : " off") + (x.status === "dropped" ? " dropped" : "")} data-pk={i}>
        <div className="sc-pk-h">
          <label className="sc-pk-name">
            <input type="checkbox" checked={x.include} onChange={(e) => setP(i, { include: e.target.checked })} aria-label={`Include ${p.name}`} />
            <b>{p.name}</b>
            <span className="sc-kind">{p.kind === "fees" ? "Billed separately" : "Work package"}</span>
          </label>
          <span className={"sc-doc d-" + p.in_document}>{SC_DOC[p.in_document]}</span>
          <span className="sc-amt">{amt > 0 ? fmt(amt) : "No price"}</span>
        </div>
        {x.include && (
          <React.Fragment>
            <div className="sc-row">
              <span className="sc-l">On the deal</span>
              <select
                value={x.match}
                onChange={(e) => {
                  const id = e.target.value;
                  const has = id ? pkStages(mg, id).length > 0 : false;
                  setP(i, { match: id, status: !id && x.status === "keep" ? "open" : x.status, stages: !p.sections.length ? "none" : has && kind === "contract" ? "keep" : "replace" });
                }}
                aria-label={`${p.name}: on the deal`}
              >
                <option value="">A new package</option>
                {deal.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({PK_STATUS_LABEL[pkStatus(d)]}
                    {pkWho(d) ? `, ${pkWho(d)}` : ""})
                  </option>
                ))}
              </select>
              {after && <span className="sc-after">Starts after {after.name}</span>}
            </div>
            <div className="sc-row">
              <span className="sc-l">Status</span>
              <span className="sc-sts">
                {x.match && statusBtn(i, x, "keep", "Keep as is", `Leave it ${cur ? PK_STATUS_LABEL[pkStatus(cur)] : ""}`)}
                {SC_STATUSES.map(([k, l]) => statusBtn(i, x, k, l, PK_STATUS_TIP[k]))}
              </span>
            </div>
            {x.status === "optional" && <p className="sc-hint">Counts in the budget at {fmt(amt)} until you decide. You can give it to another contractor later (Rehab budget → the package → Edit).</p>}
            {x.status === "dropped" && <p className="sc-hint">Left out of the budget, the Schedule and the payments. Its stages are kept aside in case you pick it up again.</p>}
            {p.sections.length > 0 && (
              <div className="sc-secs">
                <div className="sc-sub">
                  <span>
                    {p.sections.length} section{p.sections.length === 1 ? "" : "s"}, {(() => {
                      const nl = p.sections.reduce((t, s) => t + s.items.length, 0);
                      return `${nl} line${nl === 1 ? "" : "s"}`;
                    })()}: the stages and the budget by line
                  </span>
                  {exStages.length > 0 ? (
                    <span className="sc-mode">
                      {[
                        ["replace", `Replace its ${exStages.length} stage${exStages.length === 1 ? "" : "s"}`],
                        ["keep", "Keep the current stages"],
                      ].map(([k, l]) => (
                        <button key={k} className={"sc-st" + (x.stages === k ? " on" : "")} onClick={() => setP(i, { stages: k })}>
                          {l}
                        </button>
                      ))}
                    </span>
                  ) : null}
                </div>
                {x.stages !== "keep" && (
                  <table className="sc-table">
                    <tbody>
                      {p.sections.map((s, k) => {
                        const sp = x.secs[k] || { include: true, name: s.name };
                        const key = `${i}:${k}`;
                        const diff = s.items.length ? Math.round(s.amount - s.items.reduce((t, it) => t + it.amount, 0)) : 0;
                        return (
                          <React.Fragment key={k}>
                            <tr className={sp.include ? "" : "off"}>
                              <td className="sc-c">
                                <input type="checkbox" checked={sp.include} onChange={(e) => setSec(i, k, { include: e.target.checked })} aria-label={`Include ${s.name}`} />
                              </td>
                              <td>
                                <input className="sc-in" value={sp.name} onChange={(e) => setSec(i, k, { name: e.target.value })} aria-label={`Stage ${k + 1} name`} />
                              </td>
                              <td className="sc-n">
                                {s.items.length > 0 && (
                                  <button className="link-btn" onClick={() => setOpenSec((m) => ({ ...m, [key]: !m[key] }))}>
                                    {openSec[key] ? "Hide" : "Show"} {s.items.length} line{s.items.length === 1 ? "" : "s"}
                                  </button>
                                )}
                              </td>
                              <td className="sc-m">{fmt(s.amount)}</td>
                            </tr>
                            {openSec[key] && (
                              <tr className="sc-items">
                                <td />
                                <td colSpan={3}>
                                  {s.items.map((it, n) => (
                                    <div key={n} className="sc-item">
                                      <span>
                                        <b>{it.name}</b>
                                        {it.scope ? <em>{it.scope}</em> : null}
                                      </span>
                                      <span className="sc-m">{it.amount > 0 ? fmt(it.amount) : "included"}</span>
                                    </div>
                                  ))}
                                  {Math.abs(diff) >= 1 && <div className="sc-warn">The lines add up to {fmt(s.amount - diff)}; the section's subtotal is {fmt(s.amount)}.</div>}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                {x.stages !== "keep" && fromTable(p, i)}
                {x.stages === "keep" && <p className="sc-hint">The {exStages.length} stages on the deal stay as they are, with their budgets.</p>}
              </div>
            )}
            {p.options.length > 0 && (
              <div className="sc-opts">
                {p.options.map((op, k) => (
                  <CheckRow key={k} checked={!!x.opts[k]} onChange={(v) => setP(i, { opts: x.opts.map((y, n) => (n === k ? v : y)) })}>
                    Add the option: {op.name} (+{fmt(op.amount)})
                  </CheckRow>
                ))}
              </div>
            )}
            <div className="sc-pays">
              <div className="sc-sub">
                <span>
                  {p.payments.length ? `Payment schedule: ${pays.length} payment${pays.length === 1 ? "" : "s"}, ${fmt(paySum)}` : "No payment schedule in this document for it"}
                  {p.payments.length > 0 && amt > 0 && Math.abs(paySum - amt) >= 1 ? ` (the price is ${fmt(amt)})` : ""}
                </span>
                {p.payments.length > 0 && (
                  <label className="sc-lien">
                    <input type="checkbox" checked={toL} onChange={(e) => setP(i, { toLien: e.target.checked })} /> To Lien waivers
                  </label>
                )}
              </div>
              {!p.payments.length && cur && loose > 0 && <p className="sc-hint">Its {loose} payments already in Lien waivers stay as they are.</p>}
              {!p.payments.length && cur && !loose && x.status !== "dropped" && <p className="sc-hint">Read the SOW or bid that has the payment schedule: its payments go to Lien waivers for this package.</p>}
              {p.payments.length > 0 && !toL && (x.status === "optional" || x.status === "open") && <p className="sc-hint">Not added now: on the package (Rehab budget → Edit), add its payments when you sign.</p>}
              {p.payments.length > 0 && toL && (
                <table className="sc-table sc-paytab">
                  <tbody>
                    {x.pays.map((y, k) => (
                      <tr key={k} className={y.include ? "" : "off"} data-pay={k}>
                        <td className="sc-c">
                          <input type="checkbox" checked={y.include} onChange={(e) => setPay(i, k, { include: e.target.checked })} aria-label={`Include payment ${k + 1}`} />
                        </td>
                        <td>
                          <input className="sc-in" value={y.covers} onChange={(e) => setPay(i, k, { covers: e.target.value })} aria-label={`Payment ${k + 1}: what it covers`} />
                          {y.trigger && <div className="sc-trig">{y.trigger}</div>}
                        </td>
                        <td className="sc-m">
                          <input type="number" className="sc-in num" value={y.amount} onChange={(e) => setPay(i, k, { amount: num(e.target.value) })} aria-label={`Payment ${k + 1}: amount`} />
                        </td>
                        <td className="sc-when">
                          <select
                            value={y.wk ? "wk" : y.stage >= 0 && secOpts ? "s" + y.stage : y.ms ? "m" + y.ms : "date"}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === "wk") {
                                const prev = x.pays.slice(0, k).filter((z) => z.include && z.wk > 0).pop();
                                setPay(i, k, { wk: y.wk || (prev ? prev.wk + 1 : 1), stage: -1, ms: "" });
                              } else if (v === "date") setPay(i, k, { wk: 0, stage: -1, ms: "", date: y.date || y.printed || "" });
                              else if (v[0] === "s") setPay(i, k, { wk: 0, stage: +v.slice(1), ms: "" });
                              else setPay(i, k, { wk: 0, stage: -1, ms: v.slice(1) });
                            }}
                            aria-label={`Payment ${k + 1}: when`}
                          >
                            <option value="date">On a date</option>
                            <option value="wk">Weeks after the start</option>
                            {secOpts &&
                              p.sections.map((s, n) => (
                                <option key={n} value={"s" + n}>
                                  When “{(x.secs[n] && x.secs[n].name) || s.name}” is done
                                </option>
                              ))}
                            {!secOpts &&
                              msChoices.map((m) => (
                                <option key={m.id} value={"m" + m.id}>
                                  When “{m.label}” is done
                                </option>
                              ))}
                          </select>
                          {y.wk ? (
                            <span className="sc-wk">
                              <input type="number" min={1} max={104} value={y.wk} onChange={(e) => e.target.value !== "" && setPay(i, k, { wk: Math.min(104, Math.max(1, Math.round(num(e.target.value)) || 1)) })} aria-label={`Payment ${k + 1}: weeks`} />
                              {wkBase ? <span className="lw-when-d">{fmtDate(addDaysISO(wkBase, 7 * y.wk))}</span> : <em>week {y.wk} of {p.name}</em>}
                              {y.printed && (!wkBase || addDaysISO(wkBase, 7 * y.wk) !== y.printed) ? <em title="The date printed in the document: the planned date moves with the start">doc: {fmtDateShort(y.printed)}</em> : null}
                            </span>
                          ) : y.stage >= 0 && secOpts ? null : y.ms ? (
                            <span className={"lw-when-d" + (msById[y.ms] && msById[y.ms].date ? "" : " none")}>{msById[y.ms] && msById[y.ms].date ? fmtDate(msById[y.ms].date) : "Set up the Schedule"}</span>
                          ) : (
                            <input type="date" value={y.date || ""} onChange={(e) => setPay(i, k, { date: e.target.value })} aria-label={`Payment ${k + 1}: date`} />
                          )}
                        </td>
                        <td className="sc-c">
                          <label className="sc-fin" title="The package's final payment: its final waivers">
                            <input type="checkbox" checked={!!y.final} onChange={(e) => setFinal(i, k, e.target.checked)} aria-label={`Payment ${k + 1}: final`} /> Final
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </React.Fragment>
        )}
      </div>
    );
  };
  const nPk = used.length;
  // v153: under a package's sections: its old stages that have something tied to them, and where that goes
  const fromTable = (p, i) => {
    const olds = tiedOlds(i);
    if (!olds.length) return null;
    const x = plan[i];
    return (
      <div className="sc-from">
        <div className="sc-sub">
          <span>
            {olds.length === 1 ? "A stage on the deal has" : `${olds.length} stages on the deal have`} expenses, payments or progress, and another name here. Where {olds.length === 1 ? "does it" : "do they"} go?
          </span>
        </div>
        {olds.map((st) => (
          <label key={st.id} className="sc-from-r" data-from={st.id}>
            <span>
              <b>{st.label}</b>
              <em>{tiesText(st)}</em>
            </span>
            <select value={goesTo(i, st)} onChange={(e) => setP(i, { from: { ...(x.from || {}), [st.id]: Number(e.target.value) } })} aria-label={`${st.label}: goes to`}>
              {p.sections.map((s, k) =>
                x.secs[k] && x.secs[k].include ? (
                  <option key={k} value={k}>
                    {x.secs[k].name || s.name}
                  </option>
                ) : null,
              )}
              <option value={-1}>None: its expenses go to “Not assigned to a line”</option>
            </select>
          </label>
        ))}
      </div>
    );
  };
  return (
    <Modal kicker={kind === "contract" ? "Contractor agreement" : "Scope of work"} title={step === "review" ? "What the contractor's document says" : "Read a contractor's SOW, bid or agreement"} onClose={step === "loading" ? () => {} : onClose} width={step === "review" ? 980 : 560}>
      {(step === "pick" || step === "error") && (
        <React.Fragment>
          {saved.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <div style={subHead(T.violet)}>Already read for this deal</div>
              <AnalysesList analyses={saved} onOpen={openRecord} />
            </div>
          )}
          {!apiKey ? (
            <ApiKeyNote onOpenSettings={onOpenSettings} />
          ) : (
            <React.Fragment>
              <div style={subHead()}>The document</div>
              <DocSourcePicker source={source} onSource={setSource} connected={ctx.connected} driveApi={driveApi} dealDocs={ctx.dealDocs} />
            </React.Fragment>
          )}
          {step === "error" && readErrorNote(err, onOpenSettings, source ? run : null)}
          <Note>
            Claude reads the document as the contractor wrote it: each part of the job priced on its own (the house, a garage, permits), its sections and line items with their amounts, and its payment
            schedule. The sections become the rehab stages; the payments go to Lien waivers with their contractor. You review everything before anything changes.
          </Note>
          <div style={{ display: "flex", gap: 9, justifyContent: "flex-end" }}>
            <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
              Cancel
            </button>
            {apiKey && (
              <button onClick={run} disabled={!source} style={{ ...bs(source ? T.violet : T.glass, source ? "#fff" : T.txtMute), border: "none", cursor: source ? "pointer" : "not-allowed" }}>
                Read the document
              </button>
            )}
          </div>
        </React.Fragment>
      )}
      {step === "loading" && <ReadingNow name={source && source.name} usual="Usually 30 to 90 seconds." onCancel={R.cancel} />}
      {step === "review" && out && (
        <div className="sc">
          <div className="sc-head">
            <Chip color={T.violet}>{out.document_type || (kind === "contract" ? "Contractor agreement" : "Scope of work")}</Chip>
            {out.contractor && <b>{out.contractor}</b>}
            <span>{out.property_address}</span>
            <span style={{ flex: 1 }} />
            {out.total > 0 && (
              <span>
                Total <b className="sc-m">{fmt(out.total)}</b>
              </span>
            )}
          </div>
          <div className="sc-meta">
            {out.signed ? (
              <span className="sc-signed">
                Signed{out.signed_by ? ` by ${out.signed_by}` : ""}
                {out.signed_date ? ` on ${fmtDate(out.signed_date)}` : ""}
              </span>
            ) : out.legacy ? null : (
              <span className="sc-unsigned">Not signed: a proposal</span>
            )}
            {out.start_date && (
              <span>
                Start {fmtDate(out.start_date)}
                {out.completion_date ? `, target completion ${fmtDate(out.completion_date)}` : ""}
              </span>
            )}
            {rec && (
              <span className="sc-rec">
                Saved reading of <b>{rec.fileName}</b>, read {fmtTs(rec.date)}
                {rec.appliedAt ? `, last applied ${fmtTs(rec.appliedAt)}` : ""}
              </span>
            )}
          </div>
          {out.legacy && <Note tone={T.amber}>This reading is from before Deal Breaker kept the contractor's own sections and line items. Read the document again to get them.</Note>}
          {addrMismatch && <Note tone={T.red}>The document's address ({out.property_address}) doesn't match this deal ({ctx.address}). Check you picked the right file.</Note>}
          {out.payment_terms && <Note>Payment terms as printed: {out.payment_terms}</Note>}
          {/* v88: what the dates of payments in weeks, or tied to a stage, count from */}
          {used.some((x) => x.pays.some((y) => y.include && (y.wk || y.ms))) && (
            <React.Fragment>
              <RehabStartFix mgmt={mg} onUnstart={ctx.onUnstart} onKeep={ctx.onKeep} />
              <SchedFrom mgmt={mg} onPlan={o("planStart")} docStart={out.start_date} noDocStart={!out.start_date && !out.legacy} />
            </React.Fragment>
          )}
          {out.packages.map(pkCard)}
          <div style={subHead(T.violet)}>Apply to this deal</div>
          <div className="sc-apply">
            {legacy.length > 0 && used.some((x) => x.stages === "replace") && (
              <CheckRow checked={!!opts.legacyMs} onChange={o("legacyMs")}>
                Take off the {legacy.length} other stage{legacy.length === 1 ? "" : "s"} on the Schedule (in no package: from a template, an earlier reading or added by hand)
                {!legacy.some((x) => tiesText(x)) ? "" : opts.legacyMs ? ". What's tied to them goes where it says above" : `. ${legacy.filter((x) => tiesText(x)).length} of them ${legacy.filter((x) => tiesText(x)).length === 1 ? "has" : "have"} expenses, payments or progress: tick this to choose where they go`}
              </CheckRow>
            )}
            {!started && opts.planStart && opts.planStart !== ((mg0.rehab.sched && mg0.rehab.sched.start) || "") && (
              <CheckRow checked={true} onChange={() => setOpts((p) => ({ ...p, planStart: "" }))}>
                Set the planned start to {fmtDate(opts.planStart)}
                {opts.planStart === out.start_date ? ", the document's" : ""}
                {mg0.rehab.sched && mg0.rehab.sched.start ? ` (now ${fmtDate(mg0.rehab.sched.start)})` : ""}
              </CheckRow>
            )}
            {payPlan.length > 0 && replacing > 0 && (
              <CheckRow checked={opts.payMode === "replace"} onChange={(v) => setOpts((p) => ({ ...p, payMode: v ? "replace" : "append" }))}>
                In Lien waivers, replace the {replacing} payment{replacing === 1 ? "" : "s"} of these packages with nothing sent or paid yet
                {lockedN ? `; the ${lockedN} paid or sent stay` : ""}
              </CheckRow>
            )}
            {budgetAfter > 0 && Math.abs(budgetAfter - (ctx.repair || 0)) >= 1 && (
              <CheckRow checked={!!opts.setRepair} onChange={o("setRepair")}>
                Set the rehab estimate to {fmt(budgetAfter)}, every package that counts (now {fmt(ctx.repair || 0)}): the Repair Estimator switches to a single amount
                {ctx.hasBaseline ? "; the original underwriting stays frozen" : ""}
              </CheckRow>
            )}
            {out.contractor && !(ctx.contacts || []).some((c) => sameContact(c, { company: out.contractor, name: out.contact_name, email: out.email })) && (
              <CheckRow checked={!!opts.addContact} onChange={o("addContact")}>
                Add {out.contractor} to Contacts as the contractor
              </CheckRow>
            )}
            <SaveDocOption source={source} existing={rec} opts={opts} o={o} connected={ctx.connected} dealDocs={ctx.dealDocs} />
          </div>
          <div className="sc-foot">
            <span>
              {nPk} package{nPk === 1 ? "" : "s"} · rehab budget after this {fmt(budgetAfter)}
            </span>
            <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
              Close
            </button>
            <button onClick={apply} disabled={!nPk} style={{ ...bs(T.violet, "#fff"), border: "none" }}>
              Apply
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
