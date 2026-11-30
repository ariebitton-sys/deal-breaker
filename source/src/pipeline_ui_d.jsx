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
      <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: T.txt, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.name}</span>
      <span style={{ fontSize: 10.5, color: T.txtMute, fontFamily: MONO, whiteSpace: "nowrap" }}>{sub}</span>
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
        {!connected && <span style={{ fontSize: 11, color: T.txtMute }}>connect Google to pick from Drive</span>}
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
            <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 4 }}>
              {source && source.kind === "local" ? source.name : "Choose or drop a file"}
            </div>
            <div style={{ fontSize: 11.5, color: T.txtMute, marginTop: 2 }}>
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
                <div style={{ ...subHead(T.violet), margin: 0, padding: "7px 9px 3px", fontSize: 10 }}>This deal's documents</div>
                {aiDocs.map((d) => (
                  <Row key={"d" + d.id} f={{ id: d.driveFileId, name: d.name, mimeType: d.mimeType, size: d.size }} sub={d.kind || fmtDateShort(d.date)} />
                ))}
                <div style={{ ...subHead(T.txtMute), margin: 0, padding: "7px 9px 3px", fontSize: 10 }}>Recent in Drive</div>
              </React.Fragment>
            )}
            {busy && <div style={{ padding: 10, fontSize: 12, color: T.txtMute }}>⏳ searching…</div>}
            {!busy && files && files.length === 0 && <div style={{ padding: 10, fontSize: 12, color: T.txtMute }}>No PDFs, images or Google Docs match.</div>}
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
              style={{ ...inSt(), fontSize: 12 }}
            />
            <button onClick={useLink} disabled={!link.trim()} style={{ ...smallBtn(link.trim() ? T.violet : T.glass, link.trim() ? "#fff" : T.txtMute), whiteSpace: "nowrap" }}>
              Use link
            </button>
          </div>
          {source && source.kind === "drive" && (
            <div style={{ fontSize: 12, marginTop: 8, color: T.violet, fontWeight: 700 }}>
              Selected: {docKindIcon(source.mimeType)} {source.name}
              {source.mimeType === GDOC_MIME ? <span style={{ color: T.txtMute, fontWeight: 400 }}> (Google Doc — read as PDF)</span> : null}
            </div>
          )}
        </div>
      )}
      {err && <div style={{ fontSize: 11.5, color: T.red, marginTop: 6 }}>{err}</div>}
    </div>
  );
}

// ---------- Saved analyses list (reopen without re-uploading or paying again) ----------
function AnalysesList({ analyses, kinds, onOpen, onView, onDelete, empty }) {
  const list = (analyses || []).filter((a) => !kinds || kinds.includes(analysisKey(a)));
  if (!list.length) return empty ? <div style={{ fontSize: 13, color: T.txtMute, lineHeight: 1.5 }}>{empty}</div> : null;
  return (
    <div className="analyses">
      {list.map((a) => {
        const k = analysisKey(a);
        const meta =
          a.kind === "sow"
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
              <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {ANALYSIS_LABEL[k]} <span style={{ fontWeight: 400, color: T.txtDim }}>{a.fileName}</span>
              </div>
              <div style={{ fontSize: 12, color: T.txtMute, marginTop: 1 }}>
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
      <button onClick={onOpenSettings} style={{ ...iconBtn(T.teal), fontSize: 12, fontWeight: 700, padding: 0 }}>
        Settings
      </button>
      . Saved analyses below open without a key.
    </Note>
  );
}
const loadPayload = (source, driveApi) => (source.kind === "local" ? payloadFromLocal(source.file) : driveApi.download(source.file));
const readErrorNote = (err, onOpenSettings) => (
  <Note tone={T.red}>
    <b>Couldn't read the document.</b> {err}
    {/401|authentication|invalid x-api-key/i.test(err) ? (
      <React.Fragment>
        {" "}
        — the key was rejected. Open{" "}
        <button onClick={onOpenSettings} style={{ ...iconBtn(T.teal), fontSize: 12, fontWeight: 700, padding: 0 }}>
          Settings
        </button>{" "}
        and press <b>Test key</b>.
      </React.Fragment>
    ) : null}
  </Note>
);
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
  const [err, setErr] = useState("");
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
    setErr("");
    try {
      const payload = await loadPayload(source, driveApi);
      const o = await extractClosingStatement(apiKey, payload);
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
      setErr(e.message || String(e));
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
          {step === "error" && readErrorNote(err, onOpenSettings)}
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
      {step === "loading" && (
        <div style={{ textAlign: "center", padding: "26px 10px" }}>
          <div className="spin" />
          <div style={{ fontWeight: 700, marginTop: 8 }}>Reading {source && source.name}…</div>
          <div style={{ fontSize: 12, color: T.txtMute, marginTop: 4 }}>Usually 15–40 seconds.</div>
        </div>
      )}
      {step === "review" && out && (
        <React.Fragment>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12.5, color: T.txtDim, marginBottom: 8 }}>
            <Chip color={T.violet}>{out.document_type || "Statement"}</Chip>
            <span>{out.property_address || "address not found"}</span>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 11 }}>reading as</span>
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
            <div style={{ fontSize: 11, color: T.txtMute, marginBottom: 8 }}>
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
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: T.inputBg, fontSize: 12, fontWeight: 500, color: T.txtMute }}>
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
                      <input
                        type="number"
                        value={l.amount}
                        onChange={(e) => setLine(l.id, "amount", num(e.target.value))}
                        style={{ ...inSt(), width: 100, padding: "4px 6px", fontSize: 12, fontFamily: MONO, textAlign: "right", color: l.amount < 0 ? T.green : T.txt }}
                      />
                    </td>
                    <td style={{ padding: "4px 8px" }}>
                      <select
                        value={l.target}
                        onChange={(e) => {
                          const v = e.target.value;
                          setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, target: v, include: v !== "ignore" } : x)));
                        }}
                        style={{ ...inSt(), padding: "4px 6px", fontSize: 12 }}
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
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11.5, color: T.txtMute, margin: "6px 2px 10px", flexWrap: "wrap", gap: 6 }}>
            <span>Negative amounts are credits to us (they reduce the cost).</span>
            {skippedCount > 0 && (
              <button onClick={() => setShowSkipped((s) => !s)} style={{ ...iconBtn(T.teal), fontSize: 11.5 }}>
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
          {opts.addLedger && prevImported > 0 && (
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
          <div className="stmt-note">Flip analysis isn't changed: it keeps your original numbers to compare with these actuals.</div>
          <div style={{ display: "flex", gap: 9, justifyContent: "flex-end", marginTop: 6 }}>
            <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
              Close
            </button>
            <button onClick={apply} disabled={!costLines.length && !(opts.setPrice && !isBuy) && !opts.addPurchase && !opts.replacePurchase} style={{ ...bs(T.violet, "#fff"), border: "none" }}>
              Apply {costLines.length} line{costLines.length === 1 ? "" : "s"}
            </button>
          </div>
        </React.Fragment>
      )}
    </Modal>
  );
}

// ---------- Scope of Work → milestones ----------
function SowImportModal({ apiKey, initialSource, ctx, existing, onAnalyzed, onApply, onClose, onOpenSettings, driveApi }) {
  const [source, setSource] = useState(initialSource || null);
  const [step, setStep] = useState("pick");
  const [err, setErr] = useState("");
  const [out, setOut] = useState(null);
  const [rec, setRec] = useState(existing || null);
  const [items, setItems] = useState([]);
  const [opts, setOpts] = useState({});
  const hasProgress = (ctx.milestones || []).some((m) => m.status && m.status !== "todo");
  const build = (o, review) => {
    let its = o.milestones.map((m, i) => ({ id: i, include: true, name: m.name, scope: m.scope, cost: m.cost, trade: m.trade }));
    if (review && Array.isArray(review.items)) its = review.items.map((x) => ({ ...x }));
    setItems(its);
    const total = o.total || its.reduce((s, x) => s + x.cost, 0);
    setOpts({
      mode: hasProgress ? "append" : "replace",
      setRepair: ctx.stage === "analyzing" && total > 0 && Math.abs(total - (ctx.repair || 0)) >= 1,
      addContact: !!o.contractor && !(ctx.contacts || []).some((c) => (c.name || c.company || "").toLowerCase() === o.contractor.toLowerCase()),
      saveDoc: true,
    });
  };
  const openRecord = (r) => {
    setRec(r);
    setOut(r.result);
    build(r.result, r.review);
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
    setErr("");
    try {
      const payload = await loadPayload(source, driveApi);
      const o = await extractSow(apiKey, payload);
      const r = onAnalyzed({
        kind: "sow",
        fileName: payload.name,
        driveFileId: payload.driveSourceId || null,
        mimeType: payload.sourceMime || payload.mediaType,
        docType: o.document_type || "",
        result: o,
      });
      setRec(r);
      setOut(o);
      build(o);
      setStep("review");
    } catch (e) {
      setErr(e.message || String(e));
      setStep("error");
    }
  };
  const setItem = (id, k, v) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
  const move = (idx, d) =>
    setItems((xs) => {
      const j = idx + d;
      if (j < 0 || j >= xs.length) return xs;
      const c = [...xs];
      [c[idx], c[j]] = [c[j], c[idx]];
      return c;
    });
  const included = items.filter((x) => x.include && x.name.trim());
  const sum = included.reduce((s, x) => s + num(x.cost), 0);
  const docTotal = out ? out.total : 0;
  const o = (k) => (v) => setOpts((p) => ({ ...p, [k]: v }));
  const dn = houseNo(out && out.property_address),
    an = houseNo(ctx.address);
  const addrMismatch = dn && an && dn !== an;
  const saved = (ctx.analyses || []).filter((a) => a.kind === "sow");
  const repairTarget = sum > 0 ? sum : docTotal;
  const apply = () =>
    onApply({
      analysisId: rec && rec.id,
      milestones: included.map((x) => ({ name: x.name.trim(), scope: x.scope, cost: num(x.cost), trade: x.trade })),
      review: { items },
      opts,
      repairTotal: repairTarget,
      contractor: out.contractor,
      source,
      docType: out.document_type,
    });
  return (
    <Modal kicker="Scope of Work" title={step === "review" ? "Milestones from the SOW" : "Create milestones from a Scope of Work"} onClose={step === "loading" ? () => {} : onClose} width={step === "review" ? 800 : 560}>
      {(step === "pick" || step === "error") && (
        <React.Fragment>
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
          {step === "error" && readErrorNote(err, onOpenSettings)}
          <Note>
            Claude groups the SOW line items into rehab milestones in the usual order of work, with a budget for each. You review and edit them before anything changes. The
            result is saved on the deal.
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
                Read SOW
              </button>
            )}
          </div>
        </React.Fragment>
      )}
      {step === "loading" && (
        <div style={{ textAlign: "center", padding: "26px 10px" }}>
          <div className="spin" />
          <div style={{ fontWeight: 700, marginTop: 8 }}>Reading {source && source.name}…</div>
          <div style={{ fontSize: 12, color: T.txtMute, marginTop: 4 }}>Usually 20–60 seconds.</div>
        </div>
      )}
      {step === "review" && out && (
        <React.Fragment>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12.5, color: T.txtDim, marginBottom: 6 }}>
            <Chip color={T.violet}>{out.document_type || "Scope of Work"}</Chip>
            {out.contractor && <b style={{ color: T.txt }}>{out.contractor}</b>}
            <span>{out.property_address}</span>
            <span style={{ flex: 1 }} />
            {docTotal > 0 && (
              <span>
                SOW total <b style={{ fontFamily: MONO, color: T.txt }}>{fmt(docTotal)}</b>
              </span>
            )}
          </div>
          {rec && (
            <div style={{ fontSize: 11, color: T.txtMute, marginBottom: 8 }}>
              Saved analysis of <b>{rec.fileName}</b>, read {fmtTs(rec.date)}
              {rec.appliedAt ? `, last applied ${fmtTs(rec.appliedAt)}` : ""}
            </div>
          )}
          {addrMismatch && <Note tone={T.red}>The SOW's address ({out.property_address}) doesn't match this deal ({ctx.address}). Check you picked the right file.</Note>}
          {out.payment_terms && <Note>Payment terms: {out.payment_terms}</Note>}
          <div style={{ overflowX: "auto", border: `1px solid ${T.border}`, borderRadius: 4 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: T.inputBg, fontSize: 12, fontWeight: 500, color: T.txtMute }}>
                  <th style={{ padding: "6px 8px", width: 28 }}></th>
                  <th style={{ padding: "6px 4px", width: 46 }}>Order</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", width: 245 }}>Milestone</th>
                  <th style={{ padding: "6px 8px", textAlign: "left" }}>Scope</th>
                  <th style={{ padding: "6px 8px", textAlign: "right", width: 110 }}>Budget</th>
                </tr>
              </thead>
              <tbody>
                {items.map((x, i) => (
                  <tr key={x.id} style={{ borderTop: `1px solid ${T.border}`, opacity: x.include ? 1 : 0.5, verticalAlign: "top" }}>
                    <td style={{ padding: "6px 8px", textAlign: "center" }}>
                      <input type="checkbox" checked={x.include} onChange={(e) => setItem(x.id, "include", e.target.checked)} />
                    </td>
                    <td style={{ padding: "4px", textAlign: "center", whiteSpace: "nowrap" }}>
                      <button onClick={() => move(i, -1)} disabled={i === 0} style={{ ...iconBtn(), fontSize: 11, padding: "1px 3px" }} title="Move up">
                        ▲
                      </button>
                      <button onClick={() => move(i, 1)} disabled={i === items.length - 1} style={{ ...iconBtn(), fontSize: 11, padding: "1px 3px" }} title="Move down">
                        ▼
                      </button>
                    </td>
                    <td style={{ padding: "4px 8px" }}>
                      <input value={x.name} onChange={(e) => setItem(x.id, "name", e.target.value)} style={{ ...inSt(), padding: "5px 7px", fontSize: 12.5, fontWeight: 700 }} />
                    </td>
                    <td style={{ padding: "6px 8px", fontSize: 11.5, color: T.txtDim, lineHeight: 1.45 }}>{x.scope}</td>
                    <td style={{ padding: "4px 8px", textAlign: "right" }}>
                      <input
                        type="number"
                        value={x.cost}
                        onChange={(e) => setItem(x.id, "cost", num(e.target.value))}
                        style={{ ...inSt(), width: 100, padding: "5px 6px", fontSize: 12, fontFamily: MONO, textAlign: "right" }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ background: T.inputBg, borderRadius: 4, padding: "8px 14px", margin: "10px 0" }}>
            <MiniRow label={`${included.length} milestones selected`} value={fmt(sum)} strong color={T.violet} />
            {docTotal > 0 && Math.abs(docTotal - sum) >= 1 && <MiniRow label="Difference from the SOW total" value={(sum - docTotal > 0 ? "+" : "") + fmt(sum - docTotal)} color={T.amber} />}
            <MiniRow label="Current rehab estimate (Underwrite)" value={fmt(ctx.repair || 0)} />
          </div>
          <div style={subHead(T.violet)}>Apply to this deal</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "4px 0 6px" }}>
            {[
              ["replace", `Replace the ${(ctx.milestones || []).length} current milestones`],
              ["append", "Add to the current milestones"],
            ].map(([k, l]) => (
              <button
                key={k}
                onClick={() => setOpts((p) => ({ ...p, mode: k }))}
                style={{
                  ...smallBtn(opts.mode === k ? `${T.violet}1c` : T.glass, opts.mode === k ? T.violet : T.txtDim),
                  border: `1px solid ${opts.mode === k ? T.violet : T.border}`,
                  fontWeight: opts.mode === k ? 800 : 600,
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {opts.mode === "replace" && hasProgress && (
            <Note tone={T.amber}>Some current milestones already have progress — replacing removes them and their status.</Note>
          )}
          {repairTarget > 0 && (
            <CheckRow checked={opts.setRepair} onChange={o("setRepair")}>
              Set the rehab estimate to {fmt(repairTarget)} (now {fmt(ctx.repair || 0)}) — the Repair Estimator switches to a single amount
              {ctx.hasBaseline ? "; the original underwriting stays frozen" : ""}
            </CheckRow>
          )}
          {out.contractor && (
            <CheckRow checked={opts.addContact} onChange={o("addContact")}>
              Add {out.contractor} to Contacts as the contractor
            </CheckRow>
          )}
          <SaveDocOption source={source} existing={rec} opts={opts} o={o} connected={ctx.connected} dealDocs={ctx.dealDocs} />
          {stageIdx(ctx.stage) < 2 && <Note>Milestones show up in Flip Management once the deal reaches Rehab.</Note>}
          <div style={{ display: "flex", gap: 9, justifyContent: "flex-end", marginTop: 6 }}>
            <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
              Close
            </button>
            <button onClick={apply} disabled={!included.length} style={{ ...bs(T.violet, "#fff"), border: "none" }}>
              Create {included.length} milestone{included.length === 1 ? "" : "s"}
            </button>
          </div>
        </React.Fragment>
      )}
    </Modal>
  );
}

// ---------- Contractor agreement → the payments in Lien waivers (v81) ----------
// ctx.milestones: [{ id, label, date, done }] in Schedule order; ctx.payments: [{ id, amount, locked }] (locked: paid,
// or waivers sent for it); ctx.gc: the general contractor already in Who can file a lien, if any.
function ContractImportModal({ apiKey, initialSource, ctx, existing, onAnalyzed, onApply, onClose, onOpenSettings, driveApi }) {
  const [source, setSource] = useState(initialSource || null);
  const [step, setStep] = useState("pick");
  const [err, setErr] = useState("");
  const [out, setOut] = useState(null);
  const [rec, setRec] = useState(existing || null);
  const [items, setItems] = useState([]);
  const [opts, setOpts] = useState({});
  const ms = ctx.milestones || [];
  const msById = {};
  ms.forEach((m) => (msById[m.id] = m));
  const cur = ctx.payments || [];
  const loose = cur.filter((p) => !p.locked);
  const gc = ctx.gc || null;
  // when each payment is planned: a printed date; else the week of work it pays for (v89: weekly draws, so many weeks
  // after the start); else the milestone it waits for; else the agreement's own dates
  const whenOf = (o, x) => {
    if (x.date) return { ms: "", date: x.date };
    const wk = contractWeek(x);
    if (wk) return { ms: "", wk, date: "" };
    if (x.ms && msById[x.ms]) return { ms: x.ms, date: "" };
    if (x.due === "signing") return { ms: "", date: o.contract_date || "" };
    if (x.due === "start") return { ms: "", date: o.start_date || "" };
    if (x.due === "completion") return o.completion_date ? { ms: "", date: o.completion_date } : ms.length ? { ms: ms[ms.length - 1].id, date: "" } : { ms: "", date: "" };
    return { ms: "", date: "" };
  };
  const gcMissing = (o) => (gc ? ["email", "phone"].filter((k) => !gc[k] && o[k]) : []);
  const build = (o, review) => {
    let its = o.payments.map((x, i) => ({ id: i, include: true, covers: x.covers, amount: x.amount, percent: x.percent, trigger: x.trigger, final: x.final, ...whenOf(o, x) }));
    if (review && Array.isArray(review.items)) its = review.items.map((x) => ({ ...x, ms: x.ms && msById[x.ms] ? x.ms : "" }));
    setItems(its);
    setOpts({ mode: loose.length ? "replace" : "append", addGc: !gc && !!o.contractor, fillGc: gcMissing(o).length > 0, saveDoc: true });
  };
  const openRecord = (r) => {
    setRec(r);
    setOut(r.result);
    build(r.result, r.review);
    setStep("review");
  };
  useEffect(() => {
    if (existing) openRecord(existing);
    else if (initialSource && apiKey) run();
  }, []);
  const run = async () => {
    if (!source) return;
    setStep("loading");
    setErr("");
    try {
      const payload = await loadPayload(source, driveApi);
      const o = await extractContract(apiKey, payload, ms);
      // v88: the agreement's start date becomes the planned start, unless the rehab started or one is planned already
      const rg = (ctx.mgmt && ctx.mgmt.rehab) || {};
      if (o.start_date && ctx.onPlan && !rg.startDate && !(rg.sched && rg.sched.start)) ctx.onPlan(o.start_date);
      const r = onAnalyzed({
        kind: "contract",
        fileName: payload.name,
        driveFileId: payload.driveSourceId || null,
        mimeType: payload.sourceMime || payload.mediaType,
        docType: o.document_type || "",
        result: o,
      });
      setRec(r);
      setOut(o);
      build(o);
      setStep("review");
    } catch (e) {
      setErr(e.message || String(e));
      setStep("error");
    }
  };
  const setItem = (id, k, v) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
  const patchItem = (id, p) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));
  // v89: what a weekly draw's date would be: so many weeks after the start the Schedule counts from
  const weekDate = (n) => (ctx.mgmt ? lwWeekDate(ctx.mgmt, n) : "");
  const setWhen = (x, v) => {
    if (v !== "wk") return patchItem(x.id, { ms: v, wk: 0 });
    const prev = items.slice(0, items.indexOf(x)).filter((y) => y.include && y.wk > 0).pop();
    patchItem(x.id, { ms: "", wk: x.wk || (prev ? prev.wk + 1 : 1) });
  };
  const setFinal = (id, v) => setItems((xs) => xs.map((x) => ({ ...x, final: x.id === id ? v : v ? false : x.final })));
  const included = items.filter((x) => x.include);
  const sum = included.reduce((s, x) => s + num(x.amount), 0);
  const total = out ? out.contract_total : 0;
  const undated = included.filter((x) => !x.ms && !x.wk && !x.date).length;
  const tied = included.some((x) => x.ms);
  const o = (k) => (v) => setOpts((p) => ({ ...p, [k]: v }));
  const dn = houseNo(out && out.property_address),
    an = houseNo(ctx.address);
  const addrMismatch = dn && an && dn !== an;
  const saved = (ctx.analyses || []).filter((a) => a.kind === "contract");
  const missing = out ? gcMissing(out) : [];
  const apply = () =>
    onApply({
      analysisId: rec && rec.id,
      payments: included.map((x) => ({ amount: Math.max(0, num(x.amount)), note: String(x.covers || "").trim(), planned: x.ms || x.wk ? "" : x.date || "", ms: x.wk ? "" : x.ms || "", wk: x.wk || 0, final: !!x.final })),
      review: { items },
      opts,
      contractor: out ? { company: out.contractor, name: out.contact_name, email: out.email, phone: out.phone } : {},
      source,
      docType: out && out.document_type,
    });
  const cell = { padding: "5px 8px", verticalAlign: "top" };
  return (
    <Modal kicker="Lien waivers" title={step === "review" ? "Payments from the contractor agreement" : "Read the payment schedule from the contractor agreement"} onClose={step === "loading" ? () => {} : onClose} width={step === "review" ? 880 : 560}>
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
              <div style={subHead()}>The agreement</div>
              <DocSourcePicker source={source} onSource={setSource} connected={ctx.connected} driveApi={driveApi} dealDocs={ctx.dealDocs} />
            </React.Fragment>
          )}
          {step === "error" && readErrorNote(err, onOpenSettings)}
          <Note>
            Claude finds the payment schedule in the agreement: each payment's amount, what it covers, and when it's due. A payment due when a stage of work is finished is tied to that
            rehab milestone, so its date follows the Schedule. You review everything before anything changes.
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
                Read the agreement
              </button>
            )}
          </div>
        </React.Fragment>
      )}
      {step === "loading" && (
        <div style={{ textAlign: "center", padding: "26px 10px" }}>
          <div className="spin" />
          <div style={{ fontWeight: 700, marginTop: 8 }}>Reading {source && source.name}…</div>
          <div style={{ fontSize: 12, color: T.txtMute, marginTop: 4 }}>Usually 20–60 seconds.</div>
        </div>
      )}
      {step === "review" && out && (
        <React.Fragment>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12.5, color: T.txtDim, marginBottom: 6 }}>
            <Chip color={T.violet}>{out.document_type || "Contractor agreement"}</Chip>
            {out.contractor && <b style={{ color: T.txt }}>{out.contractor}</b>}
            <span>{out.property_address}</span>
            <span style={{ flex: 1 }} />
            {total > 0 && (
              <span>
                Contract price <b style={{ fontFamily: MONO, color: T.txt }}>{fmt(total)}</b>
              </span>
            )}
          </div>
          {rec && (
            <div style={{ fontSize: 11, color: T.txtMute, marginBottom: 8 }}>
              Saved reading of <b>{rec.fileName}</b>, read {fmtTs(rec.date)}
              {rec.appliedAt ? `, last applied ${fmtTs(rec.appliedAt)}` : ""}
            </div>
          )}
          {addrMismatch && <Note tone={T.red}>The agreement's address ({out.property_address}) doesn't match this deal ({ctx.address}). Check you picked the right file.</Note>}
          {out.payment_terms && <Note>As printed: {out.payment_terms}</Note>}
          {/* v88: what the dates of the tied payments (to a milestone, or v89 so many weeks after the start) count from */}
          {ctx.mgmt && included.some((x) => x.ms || x.wk) && (
            <React.Fragment>
              <RehabStartFix mgmt={ctx.mgmt} onUnstart={ctx.onUnstart} onKeep={ctx.onKeep} />
              <SchedFrom mgmt={ctx.mgmt} onPlan={ctx.onPlan} docStart={out.start_date} noDocStart={!out.start_date} />
            </React.Fragment>
          )}
          <div style={{ overflowX: "auto", border: `1px solid ${T.border}`, borderRadius: 4, marginTop: 10 }}>
            <table className="ct-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: T.inputBg, fontSize: 12, fontWeight: 500, color: T.txtMute }}>
                  <th style={{ padding: "6px 8px", width: 28 }}></th>
                  <th style={{ padding: "6px 8px", textAlign: "left" }}>Payment</th>
                  <th style={{ padding: "6px 8px", textAlign: "right", width: 116 }}>Amount</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", width: 330 }}>Planned</th>
                  <th style={{ padding: "6px 8px", width: 52 }}>Final</th>
                </tr>
              </thead>
              <tbody>
                {items.map((x, i) => (
                  <tr key={x.id} data-ct={i} style={{ borderTop: `1px solid ${T.border}`, opacity: x.include ? 1 : 0.5 }}>
                    <td style={{ ...cell, textAlign: "center", paddingTop: 10 }}>
                      <input type="checkbox" checked={x.include} onChange={(e) => setItem(x.id, "include", e.target.checked)} aria-label={`Include payment ${i + 1}`} />
                    </td>
                    <td style={cell}>
                      <input value={x.covers} onChange={(e) => setItem(x.id, "covers", e.target.value)} placeholder="What it covers" aria-label={`Payment ${i + 1}: what it covers`} style={{ ...inSt(), padding: "5px 7px", fontSize: 12.5, fontWeight: 600 }} />
                      {(x.trigger || x.percent > 0) && (
                        <div style={{ fontSize: 11.5, color: T.txtMute, marginTop: 3, lineHeight: 1.4 }}>
                          {x.percent > 0 ? `${x.percent}% of the contract` : ""}
                          {x.percent > 0 && x.trigger ? " · " : ""}
                          {x.trigger}
                        </div>
                      )}
                    </td>
                    <td style={{ ...cell, textAlign: "right" }}>
                      <input type="number" value={x.amount} onChange={(e) => setItem(x.id, "amount", num(e.target.value))} aria-label={`Payment ${i + 1}: amount`} style={{ ...inSt(), width: 104, padding: "5px 6px", fontSize: 12, fontFamily: MONO, textAlign: "right" }} />
                    </td>
                    <td style={cell}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {(ms.length > 0 || ctx.mgmt) && (
                          <select
                            value={x.wk ? "wk" : x.ms}
                            onChange={(e) => setWhen(x, e.target.value)}
                            aria-label={`Payment ${i + 1}: planned for`}
                            style={{ ...inSt(), padding: "5px 6px", fontSize: 12, width: x.ms ? 200 : x.wk ? 136 : 118, cursor: "pointer" }}
                          >
                            <option value="">On a date</option>
                            {ctx.mgmt && <option value="wk">Weeks after start</option>}
                            {ms.map((m) => (
                              <option key={m.id} value={m.id}>
                                When “{m.label}” is done
                              </option>
                            ))}
                          </select>
                        )}
                        {x.wk ? (
                          <React.Fragment>
                            <input
                              type="number"
                              min={1}
                              max={104}
                              value={x.wk}
                              onChange={(e) => e.target.value !== "" && patchItem(x.id, { wk: Math.min(104, Math.max(1, Math.round(num(e.target.value)) || 1)) })}
                              aria-label={`Payment ${i + 1}: weeks after the start`}
                              style={{ ...inSt(), width: 48, padding: "4px 5px", fontSize: 12, textAlign: "center" }}
                            />
                            <span className="lw-when-d" title={`${x.wk} week${x.wk === 1 ? "" : "s"} after the start`}>
                              {fmtDate(weekDate(x.wk))}
                            </span>
                          </React.Fragment>
                        ) : x.ms ? (
                          <span className={"lw-when-d" + (msById[x.ms] && msById[x.ms].date ? "" : " none")}>{msById[x.ms] && msById[x.ms].date ? fmtDate(msById[x.ms].date) : "Set up the Schedule"}</span>
                        ) : (
                          <input type="date" value={x.date || ""} onChange={(e) => setItem(x.id, "date", e.target.value)} aria-label={`Payment ${i + 1}: planned date`} style={{ ...inSt(), padding: "4px 6px", fontSize: 12, width: 140 }} />
                        )}
                      </div>
                    </td>
                    <td style={{ ...cell, textAlign: "center", paddingTop: 10 }}>
                      <input type="checkbox" checked={!!x.final} onChange={(e) => setFinal(x.id, e.target.checked)} aria-label={`Payment ${i + 1}: final`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ background: T.inputBg, borderRadius: 4, padding: "8px 14px", margin: "10px 0" }}>
            <MiniRow label={`${included.length} payments selected`} value={fmt(sum)} strong color={T.violet} />
            {total > 0 && Math.abs(total - sum) >= 1 && <MiniRow label="Difference from the contract price" value={(sum - total > 0 ? "+" : "") + fmt(sum - total)} color={T.amber} />}
          </div>
          {undated > 0 && (
            <Note tone={T.amber}>
              {undated === 1 ? "1 payment has" : `${undated} payments have`} no planned date: pick one{ms.length ? " or a milestone it waits for" : ""}, or fill it in later on the tab.
            </Note>
          )}
          {tied && !ctx.schedSet && <Note>The Schedule isn't set up yet: a payment tied to a milestone gets its date once it is (or when the milestone is marked done).</Note>}
          <div style={subHead(T.violet)}>Apply to Lien waivers</div>
          {cur.length > 0 &&
            (loose.length > 0 ? (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "4px 0 6px" }}>
                {[
                  ["replace", `Replace the ${loose.length === 1 ? "payment" : `${loose.length} payments`} with nothing sent yet`],
                  ["append", "Add after the current payments"],
                ].map(([k, l]) => (
                  <button
                    key={k}
                    onClick={() => setOpts((p) => ({ ...p, mode: k }))}
                    style={{
                      ...smallBtn(opts.mode === k ? `${T.violet}1c` : T.glass, opts.mode === k ? T.violet : T.txtDim),
                      border: `1px solid ${opts.mode === k ? T.violet : T.border}`,
                      fontWeight: opts.mode === k ? 800 : 600,
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            ) : null)}
          {cur.length > loose.length && (
            <Note>
              {cur.length - loose.length === 1 ? "1 payment is" : `${cur.length - loose.length} payments are`} paid or {cur.length - loose.length === 1 ? "has" : "have"} waivers sent: {cur.length - loose.length === 1 ? "it stays" : "they stay"} as{" "}
              {cur.length - loose.length === 1 ? "it is" : "they are"}, and these come after.
            </Note>
          )}
          {!gc && out.contractor && (
            <CheckRow checked={opts.addGc} onChange={o("addGc")}>
              Add {out.contractor} as the general contractor in Who can file a lien{out.email ? ` (${out.email})` : ""}
            </CheckRow>
          )}
          {gc && missing.length > 0 && (
            <CheckRow checked={opts.fillGc} onChange={o("fillGc")}>
              Fill in {lwName(gc)}'s {missing.join(" and ")} from the agreement ({missing.map((k) => out[k]).join(", ")})
            </CheckRow>
          )}
          <SaveDocOption source={source} existing={rec} opts={opts} o={o} connected={ctx.connected} dealDocs={ctx.dealDocs} />
          <div style={{ display: "flex", gap: 9, justifyContent: "flex-end", marginTop: 6 }}>
            <button onClick={onClose} style={bs(T.glass, T.txtDim)}>
              Close
            </button>
            <button onClick={apply} disabled={!included.length} style={{ ...bs(T.violet, "#fff"), border: "none" }}>
              Add {included.length} payment{included.length === 1 ? "" : "s"}
            </button>
          </div>
        </React.Fragment>
      )}
    </Modal>
  );
}
