// v92: a contractor's SOW, bid or agreement → work packages. Built on the real case at 4623 Carrollton Ave: the
// revised scope of Dec 2 (house $98,000 in 6 sections with 8 dated draws of $11,000 and a $10,000 final payment at
// closeout; a detached garage $25,000 with 4 weekly draws, starting after the house; permits $5,000 billed separately),
// then invoice 144, the signed agreement for the house only ("Detached garage construction is handled under a separate
// agreement"). The garage was made optional: Kappa may give it to another contractor.
const fs = require("fs"),
  vm = require("vm"),
  babel = require("@babel/core");
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

const src = fs.readFileSync(__dirname + "/../dist/app.jsx", "utf8");
const code = babel.transformSync(src.slice(0, src.indexOf("function App()")), { babelrc: false, configFile: false, sourceType: "script", presets: [["@babel/preset-react", { runtime: "classic" }]] }).code;
const C = { React: { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, Fragment: "F" }, window: {}, localStorage: { getItem: () => null, setItem() {} }, console, TextEncoder };
vm.createContext(C);
vm.runInContext(
  code +
    ";this.__g={normScope,scopeCloseoutWeek,scopePrompt,SCOPE_SCHEMA,scopeWhen,scopeStartOf,scopeOfRecord,legacyWeek,pkFind,pkScore,pkSetStatus,pkScale,pkStages,pkBudget,pkStatus,sameContact,lwRequired,lwView,lwTasks,lwResolve,lwPkStart,lwDoc,lwOf,lwPayee,contactLinksOf,rehabBudgetLines,fmtDate,addDaysISO};",
  C,
);
const G = C.__g;

// ---------- what the model returns for the two documents ----------
const it = (name, amount, scope) => ({ name, amount, scope: scope || "" });
const HOUSE_SECTIONS = [
  {
    name: "Demolition, structure and utilities",
    amount: 25000,
    items: [
      it("Selective demolition and site protection", 3000),
      it("Original beam support and localized sag repair", 5000),
      it("Partition and layout framing", 2000),
      it("Localized surface leveling outside the sagging room", 2000),
      it("Sagging room floor leveling and subfloor replacement", 1500),
      it("Basement stair replacement and handrail", 2000),
      it("Kitchen and bathroom plumbing relocation", 3000),
      it("Localized electrical, standard lights and bedroom fans", 2500),
      it("200-amp electrical panel, meter and service tag", 4000),
    ],
  },
  {
    name: "Drywall, flooring and interior finishes",
    amount: 19250,
    items: [it("Localized drywall replacement and Level 5 wall finish", 5000), it("Paint and localized ceiling repairs", 3500), it("Interior doors, trim and hardware", 3000), it("Main-floor LVP", 3500), it("Upstairs LVP and stair flooring", 3000), it("Additional lighting and devices", 750), it("Room shelves and vent painting", 500)],
  },
  {
    name: "Kitchen and bathrooms",
    amount: 25500,
    items: [it("Standard kitchen cabinetry, counters and appliances", 12000), it("8-foot sink island", 750), it("Existing upstairs full bathroom", 5000), it("New upstairs full bath and en suite", 6500), it("Upstairs partition, closet and double vanity modifications", 750), it("Existing first-floor half-bath refresh", 500)],
  },
  { name: "Basement, cellar and crawlspace", amount: 5250, items: [it("Original cellar and basement prep", 1000), it("Basement drywall, epoxy and exposed-ceiling finish", 4250), it("36-inch cellar access door", 0, "Included above"), it("Crawlspace cleanup and vapor barrier", 0, "Included above")] },
  { name: "House exterior, openings and site work", amount: 16000, items: [it("House siding, soffit, fascia and exterior trim", 9500), it("Designated first-floor window replacements", 3000), it("Sunken concrete steps", 1250), it("Foundation pointing and exterior stone removal", 1500), it("Attic cleanup, roof vents and tree trimming", 750)] },
  { name: "Exterior access, fence and landscaping", amount: 7000, items: [it("Localized existing fence repair", 500), it("Landscaping, mulch and paver walkway", 1500), it("Mulch barrier, mailbox and house numbers", 500), it("House-to-sunroom slider", 1500), it("Two exterior entry door replacements", 1000), it("Final testing, punch list and cleanup", 2000)] },
];
const DRAWS = [
  ["2026-12-14", "Mobilization, protection, and selective demolition"],
  ["2026-12-21", "Structural support, framing, subfloor work, and rough trades"],
  ["2026-12-28", "Windows, siding, exterior openings, and utility work"],
  ["2027-01-04", "Rough-in checks, drywall, and wall and bath preparation"],
  ["2027-01-11", "Cabinets, bath work, and interior preparation"],
  ["2027-01-18", "Flooring, counters, doors, and trim"],
  ["2027-01-25", "Fixtures, basement work, and exterior finishing"],
  ["2027-02-01", "House completion, testing, and inspection coordination"],
];
const HOUSE_PAYS = [
  ...DRAWS.map(([date, covers]) => ({ covers, amount: 11000, percent: 0, due: "date", date, week: 0, stage: "", trigger: "Progress review: completed, verified work", final: false })),
  { covers: "Final house payment", amount: 10000, percent: 0, due: "completion", date: "", week: 0, stage: "", trigger: "After all house work, inspections, punch list and cleanup are complete", final: true },
];
const pkg = (o) => ({ kind: "work", in_document: "included", start_date: "", completion_date: "", duration_weeks: 0, starts_after: "", options: [], payments: [], ...o });
const SOW = {
  document_type: "Final construction scope and pricing",
  contractor: "Blue Door Remodels LLC",
  contact_name: "",
  email: "",
  phone: "",
  property_address: "4623 Carrollton Avenue, Indianapolis, IN 46205",
  document_date: "",
  signed: false,
  signed_by: "",
  signed_date: "",
  start_date: "2026-12-07",
  completion_date: "2027-02-05",
  total: 128000,
  payment_terms: "House: eight planned progress draws of $11,000 and a fixed final payment of $10,000; the garage is billed separately in four weekly draws.",
  packages: [
    pkg({ name: "House renovation", amount: 98000, start_date: "2026-12-07", completion_date: "2027-02-05", duration_weeks: 12, sections: HOUSE_SECTIONS, payments: HOUSE_PAYS }),
    pkg({
      name: "Detached garage",
      amount: 25000,
      duration_weeks: 4,
      starts_after: "House renovation",
      sections: [
        {
          name: "Detached garage",
          amount: 25000,
          items: [it("Garage footprint and slab/foundation", 8500), it("Garage framing, sheathing and roof structure", 8500), it("Garage roof covering, flashing and drainage", 2500), it("Garage vinyl siding and exterior trim", 1500), it("Garage overhead door, opener and pedestrian door", 2500), it("Garage electrical and cleanup", 1500)],
        },
      ],
      options: [it("Garage gutters and downspouts", 500)],
      payments: [
        { covers: "Site preparation, slab and foundation", amount: 8500, percent: 0, due: "week", date: "", week: 1, stage: "", trigger: "Billed when the listed work is complete and verified", final: false },
        { covers: "Framing, sheathing and roof structure", amount: 8500, percent: 0, due: "week", date: "", week: 2, stage: "", trigger: "", final: false },
        { covers: "Roofing, drainage, siding and trim", amount: 4000, percent: 0, due: "week", date: "", week: 3, stage: "", trigger: "", final: false },
        { covers: "Doors, electrical and cleanup", amount: 4000, percent: 0, due: "week", date: "", week: 4, stage: "", trigger: "", final: true },
      ],
    }),
    pkg({ name: "Permits, plans, and fees", kind: "fees", amount: 5000, sections: [{ name: "Permits, plans, and fees", amount: 5000, items: [it("Permits, plans and fees for the house and garage", 5000)] }] }),
  ],
};
const INVOICE = {
  ...SOW,
  document_type: "Invoice 144 with house renovation agreement",
  email: "office@bluedoor.example.com",
  phone: "8123907691",
  document_date: "2026-12-03",
  signed: true,
  signed_by: "Ofer Moshkovitz",
  signed_date: "2026-12-03",
  total: 98000,
  packages: [pkg({ name: "House renovation", amount: 98000, start_date: "2026-12-07", completion_date: "2027-02-05", sections: HOUSE_SECTIONS, payments: HOUSE_PAYS }), pkg({ name: "Detached garage construction", in_document: "separate", amount: 0, sections: [] })],
};

console.log("1. Reading: the document's own structure");
const o = G.normScope(SOW);
const H = o.packages[0],
  Gr = o.packages[1],
  Pm = o.packages[2];
assert(o.v === 2 && o.packages.length === 3 && H.sections.length === 6 && H.sections[0].items.length === 9, "3 packages; the house in its 6 sections, the first with its 9 lines, as printed");
assert(H.sections.map((s) => s.amount).reduce((a, b) => a + b, 0) === 98000 && H.amount === 98000 && Gr.amount === 25000 && Pm.kind === "fees", "the sections add up to the house price; the garage; permits billed separately");
assert(H.sections[3].items[2].amount === 0 && H.sections[3].items[2].scope === "Included above", "a line 'included above' is kept, at $0");
assert(Gr.after === 0 && H.after === -1 && Pm.after === -1, "the garage starts after the house");
assert(H.payments.length === 9 && H.payments.filter((p) => p.final).length === 1 && H.payments[8].final && H.payments[8].stage === -1 && H.payments[8].due === "completion", "the house: 9 payments, the last one final, at completion");
assert(G.scopeStartOf(o, H, 0) === "2026-12-07" && G.scopeStartOf(o, Gr, 1) === "", "the house's dates count from its printed start; the garage has none of its own");
const w1 = G.scopeWhen(H.payments[0], "2026-12-07"),
  w8 = G.scopeWhen(H.payments[7], "2026-12-07");
assert(w1.wk === 1 && w1.printed === "2026-12-14" && !w1.date && w8.wk === 8 && w8.printed === "2027-02-01", "Dec 14 is one week after the Dec 7 start: kept as week 1 (moves with the start), the printed date kept for reference; Feb 1 = week 8");
assert(G.scopeWhen({ date: "2026-12-16", week: 0 }, "2026-12-07").date === "2026-12-16" && G.scopeWhen({ date: "2026-12-16", week: 0 }, "").date === "2026-12-16", "a date that isn't whole weeks after the start, or with no start: stays a date");
assert(G.scopeWhen(Gr.payments[2], "").wk === 3, "a garage draw for week 3: week 3 of the garage");
const cw = G.scopeCloseoutWeek(H.payments, H.payments.map((x) => ({ ...G.scopeWhen(x, "2026-12-07"), stage: x.due === "completion" ? 5 : -1, ms: "" })));
assert(cw[8].wk === 9 && cw[8].stage === -1 && cw[7].wk === 8, "the closeout payment of a package paid in weekly draws: the week after the last draw (week 9)");
assert(G.scopeCloseoutWeek([{ due: "completion" }], [{ wk: 0, date: "", stage: 2 }])[0].stage === 2, "with no weekly draws, it stays tied to the last stage");
const odd = G.normScope({
  packages: [
    { name: "Rehab", amount: 40000, sections: [{ name: "Plumbing rough-in", amount: 0, items: [it("PEX", 6000), it("Drains", 2000)] }], payments: [{ covers: "Deposit", amount: 0, percent: 10, due: "signing" }, { covers: "A", amount: 100, due: "whenever", date: "2026-02-30", final: true }, { covers: "B", amount: 200, due: "stage", stage: "plumbing ROUGH-IN", final: true }, { covers: "", amount: 0 }] },
    { name: "", amount: 0, sections: [] },
  ],
  email: "not an email",
  signed: false,
  signed_by: "Someone",
});
const op = odd.packages[0].payments;
assert(odd.packages.length === 1 && odd.packages[0].sections[0].amount === 8000, "a section with no subtotal: its lines' sum; an empty package dropped");
assert(op.length === 3 && op[0].amount === 4000 && op[1].due === "other" && op[1].date === "" && op[2].stage === 0 && op.map((x) => x.final).join() === "false,false,true", "10% of $40,000; an unknown due and an impossible date; a stage matched by name; one final payment, the last marked");
assert(odd.email === "" && odd.signed_by === "", "a malformed email; no signer on an unsigned document");
const pr = G.scopePrompt(["Demo & site protection", "Kitchen"]);
assert(/Never regroup, merge, split, rename or reorder/.test(pr) && /- Kitchen/.test(pr) && /starts_after/.test(pr) && /Never compute a date from a duration/.test(pr), "the model keeps the structure, gets the deal's stages, the packages' order, and never makes up dates");
assert(G.SCOPE_SCHEMA.properties.packages.items.properties.sections.items.properties.items && G.SCOPE_SCHEMA.required.includes("signed"), "the schema: sections with their lines; signed or not");

console.log("2. Readings saved before v92");
const legacyContract = G.scopeOfRecord({ kind: "contract", result: { contractor: "X", contract_total: 1000, payments: [{ covers: "wk 3", amount: 500, due: "milestone", ms: "m1", trigger: "verified work in week 3" }, { covers: "Final", amount: 500, due: "completion", ms: "m9", final: true }] } });
assert(legacyContract.legacy && legacyContract.packages[0].payments[0].week === 3 && legacyContract.packages[0].payments[1].ms === "m9", "an agreement read by v81–v91: its weekly draw, its milestone ties");
const legacySow = G.scopeOfRecord({ kind: "sow", result: { contractor: "DK", total: 13000, milestones: [{ name: "Demo", scope: "Gut", cost: 3000 }, { name: "Roof", scope: "", cost: 10000 }] } });
assert(legacySow.packages[0].sections.length === 2 && legacySow.packages[0].amount === 13000, "an SOW read before v92: its milestones as sections");
assert(G.scopeOfRecord({ kind: "sow", result: o }) === o, "a v92 reading as it is");
assert(G.legacyWeek({ due: "date", date: "2026-12-20", trigger: "week 2" }) === 0 && G.legacyWeek({ due: "completion", trigger: "week 12" }) === 0, "a printed date, a completion payment: not weekly");

console.log("3. Matching packages by name");
const deal3 = [{ id: "h", name: "House renovation" }, { id: "g", name: "Detached garage" }, { id: "p", name: "Permits, plans, and fees" }];
assert(G.pkFind("House renovation", deal3).id === "h" && G.pkFind("Detached garage construction", deal3).id === "g" && G.pkFind("Separate permits, plans and fees", deal3).id === "p" && !G.pkFind("Roof", deal3), "the agreement's names find the SOW's packages; nothing for an unrelated name");
assert(G.sameContact({ name: "Marco Fuentes", company: "Blue Door Remodels LLC" }, { company: "blue door remodels llc" }) && !G.sameContact({ name: "Marco Fuentes", company: "" }, { company: "Blue Door Remodels LLC" }), "the contractor is already a contact (by company, any case): it isn't added twice");

console.log("4. A package's status: Not doing parks its stages and drops unsent payments");
const base = {
  rehab: { milestones: [{ id: "a", label: "House 1", pk: "h", budget: 60000 }, { id: "b", label: "Garage", pk: "g", budget: 25000 }], packages: [{ id: "h", name: "House", status: "signed" }, { id: "g", name: "Garage", status: "open", optional: true }] },
  liens: { parties: [], payments: [{ id: "x1", pk: "g", amount: 8500 }, { id: "x2", pk: "g", amount: 8500, paidOn: "2026-12-01" }, { id: "x3", pk: "h", amount: 11000 }], waivers: [] },
};
let m = G.pkSetStatus(base, "g", "dropped");
assert(m.rehab.milestones.length === 1 && G.pkStages(m, "g").length === 1 && G.pkBudget(m, "g") === 25000 && m.rehab.packages[1].parked.length === 1, "dropped: the garage leaves the stages (kept aside)");
assert(m.liens.payments.map((p) => p.id).join() === "x2,x3", "its payment with nothing sent goes; a paid one stays; the house's stay");
m = G.pkSetStatus(m, "g", "open", true);
assert(m.rehab.milestones.length === 2 && !m.rehab.packages[1].parked && G.pkStatus(m.rehab.packages[1]) === "optional", "picked up again: its stages come back, optional");
const sc = G.pkScale([{ id: "a", pk: "g", budget: 20000 }, { id: "b", pk: "g", budget: 5000 }, { id: "c", pk: "h", budget: 1 }], "g", 27000);
assert(sc[0].budget === 21600 && sc[1].budget === 5400 && sc[2].budget === 1 && sc[0].scaled, "a new price: the package's stage budgets scale to it, to the dollar");

console.log("5. Lien waivers: a chain per contractor and package");
const L = {
  owner: "Kappa Flips LLC",
  threshold: 1000,
  parties: [
    { id: "yc", role: "contractor", company: "Blue Door Remodels LLC", email: "yc@example.com" },
    { id: "gp", role: "contractor", company: "Garage Pros LLC", email: "gp@example.com" },
    { id: "el", role: "sub", company: "Sparky Electric" },
  ],
  payments: [
    { id: "h1", pk: "h", party: "yc", amount: 11000, paidOn: "2026-12-15", subs: [{ id: "s1", party: "el", amount: 2500 }] },
    { id: "h2", pk: "h", party: "yc", amount: 10000, final: true },
    { id: "g1", pk: "g", party: "gp", amount: 8500 },
    { id: "g2", pk: "g", party: "gp", amount: 4000, final: true },
  ],
  waivers: [],
};
const req = G.lwRequired(L);
const keys = req.map((r) => r.key);
assert(keys.includes("cp|yc|h1") && keys.includes("up|yc|h1") && keys.includes("cf|yc|h2") && keys.includes("uf|yc|final:h"), "the house: conditional on payment 1, unconditional on it, final waivers about the house");
assert(keys.includes("cp|gp|g1") && keys.includes("cf|gp|g2") && keys.includes("up|gp|g1") && keys.includes("uf|gp|final:g") && !keys.some((k) => /^up\|yc\|g/.test(k) || /^up\|gp\|h/.test(k)), "the garage: its own contractor and chain, never mixed with the house's");
assert(req.some((r) => r.key === "uf|el|final:h" && r.payment === "h2" && r.when === "before") && !req.some((r) => r.party === "el" && r.pk === "g"), "the electrician paid from a house payment waives at the house's final payment, not the garage's");
assert(req.find((r) => r.key === "uf|yc|final:h").amount === 21000 && req.find((r) => r.key === "uf|gp|final:g").amount === 12500, "each final unconditional waiver: the total of that chain");
const legacyL = { ...L, payments: [{ id: "q1", amount: 5000 }, { id: "q2", amount: 5000, final: true }] };
assert(G.lwRequired(legacyL).some((r) => r.key === "uf|yc|final") && G.lwPayee(legacyL, legacyL.payments[0]).id === "yc", "a deal from before v92: one chain, to the first contractor, its keys as they were");
const doc = G.lwDoc(L, req.find((r) => r.key === "cf|yc|h2"), { address: "4623 Carrollton Ave, Indianapolis, IN 46205", state: "IN", pkName: "House renovation" });
assert(doc.fields.some(([k, v]) => k === "Contract" && v === "House renovation") && /under the House renovation contract/.test(doc.paras.join(" ")), "the final waiver names the house contract: the garage stays outside it");
const subDoc = G.lwDoc(L, { kind: "up", party: "el", payment: "h1", amount: 2500, through: "" }, { address: "x", state: "IN" });
assert(subDoc.fields.some(([k, v]) => k === "Paid by" && v === "Blue Door Remodels LLC"), "a sub's waiver: paid by the contractor of that payment");
assert(!G.lwDoc(legacyL, { kind: "cf", party: "yc", payment: "q2", amount: 5000 }, { address: "x", state: "IN" }).fields.some(([k]) => k === "Contract"), "no package, no contract line (the waiver text of earlier deals doesn't change)");

console.log("6. Weekly draws: the garage counts from its own start");
const mgW = { closing: {}, contract: {}, rehab: { startDate: "", sched: { start: "2026-12-07" }, milestones: [], packages: [{ id: "h", name: "House renovation", status: "signed" }, { id: "g", name: "Detached garage", status: "open", after: "h" }] }, liens: { parties: L.parties, waivers: [], payments: [{ id: "h1", pk: "h", party: "yc", wk: 1, amount: 11000 }, { id: "h8", pk: "h", party: "yc", wk: 8, amount: 11000 }, { id: "g1", pk: "g", party: "yc", wk: 1, amount: 8500 }] } };
const RW = G.lwResolve(G.lwOf(mgW), mgW, "2026-12-03").payments;
assert(RW[0].planned === "2026-12-14" && RW[1].planned === "2027-02-01", "the house: week 1 on Dec 14, week 8 on Feb 1 (from the Dec 7 start)");
assert(G.lwPkStart(mgW, "g", "2026-12-03").iso === "2027-02-08" && RW[2].planned === "2027-02-15", "the garage starts a week after the house's last draw (Feb 8): its week 1 is Feb 15");
mgW.rehab.packages[1].start = "2027-03-01";
assert(G.lwResolve(G.lwOf(mgW), mgW, "2026-12-03").payments[2].planned === "2027-03-08", "a start set on the garage: from it");
const tk = G.lwTasks({ ...mgW, rehab: { ...mgW.rehab, packages: [...mgW.rehab.packages.slice(0, 1), { ...mgW.rehab.packages[1], start: "2026-11-20" }] } }, "rehab", "2026-12-12");
assert(tk.some((x) => x.id === "lw-pay-g1" && /\(Detached garage\)/.test(x.label)) && tk.some((x) => x.id === "lw-pay-h1"), "the Tasks board: each chain's next payment, named by package");

// ---------- the app ----------
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
// the deal as it was: 15 stages from the earlier reading (no package), 17 payments from the Nov 30 reading, nothing sent
const OLD_MS = ["Demo & site protection", "Exterior siding, trim, masonry & attic", "Structural, framing & floor leveling", "Windows & exterior doors", "Plumbing rough-in", "Electrical & 200-amp panel", "Drywall & Level 5 finish", "Basement, cellar & crawlspace", "Kitchen", "Bathrooms", "Flooring (LVP)", "Interior paint", "Doors, trim & fixtures", "Landscaping, fence & walkway", "Final testing, punch list & cleanup"].map((label, i) => ({ id: "old" + i, label, status: "todo", budget: 6000, src: "sow" }));
const OLD_PAYS = Array.from({ length: 17 }, (_, i) => ({ id: "op" + i, amount: 8454.55, planned: "", ms: "", wk: i < 11 ? i + 1 : undefined, through: "", final: false, paidOn: "", subs: [], note: `House wk ${i + 1}` }));
const deal = {
  address: "4623 Carrollton Ave, Indianapolis, IN 46205", sqft: 1300, holdMonths: 8, arv: 415000, purchase: 145000, repairs: [], useRepairBuilder: false, manualRepair: 98000, pm: { type: "flat", val: 0 },
  loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.16, intRateRehab: 0.16, points: 0, investorAuto: true, investorRate: 0.09,
  taxAnnual: 0, insMonthly: 0, utilGas: 0, utilWater: 0, utilElec: 0, hoaMonthly: 0, miscHold: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "rehab",
  mgmt: {
    closing: { date: "2026-11-18", price: 145000 },
    rehab: { startDate: "", targetEnd: "", endDate: "", milestones: OLD_MS, sched: { start: "2026-12-03" } },
    contacts: [{ id: "c1", role: "Contractor", name: "Marco Fuentes", company: "Blue Door Remodels LLC", phone: "", email: "office@bluedoor.example.com" }],
    log: [],
    analyses: [],
    liens: { owner: "Kappa Flips LLC", threshold: 1000, signer: null, parties: [{ id: "yc", role: "contractor", company: "Blue Door Remodels LLC", name: "Marco Fuentes", email: "office@bluedoor.example.com", phone: "", trade: "General Contractor" }], payments: OLD_PAYS, waivers: [] },
  },
};

(async () => {
  const drive = makeDrive();
  const fid = drive.add("4623 Carrollton Ave, Indianapolis, IN 46205.json", deal);
  let reply = SOW;
  const anthropic = async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: JSON.stringify(reply) }], stop_reason: "end_turn" }) });
  const t = await boot({ drive, anthropic, settings: { clientId: "c", folderId: "f", anthropicKey: "sk-ant-test", lienCfg: { owner: "Kappa Flips LLC", threshold: 1000 } } });
  const { doc: d, click, btn, modal, setVal, settle, sleep, nav } = t;
  const saved = () => JSON.parse(drive.files[fid].content);
  const save = async () => {
    await click(btn("Save deal"));
    await sleep(40);
    await settle(8);
  };
  const LW = () => d.querySelector(".lw");
  const budget = () => [...d.querySelectorAll("section.dcard")].find((x) => x.querySelector(".dcard-h") && /Rehab budget by line/.test(x.querySelector(".dcard-h").textContent));
  const pick = async (md, name) => {
    const fi = md.querySelector('input[type="file"]');
    Object.defineProperty(fi, "files", { value: [new t.win.File(["%PDF-1.4 fake"], name, { type: "application/pdf" })], configurable: true });
    fi.dispatchEvent(new t.win.Event("change", { bubbles: true }));
    await settle(4);
    await click(btn("Read the document", md));
    await sleep(60);
    await settle(10);
    return modal();
  };
  const card = (md, i) => md.querySelectorAll(".sc-pk")[i];
  const stBtn = (el, label) => [...el.querySelectorAll(".sc-st")].find((b) => b.textContent === label);

  console.log("7. Read the SOW of Dec 2 from the rehab budget");
  await click(btn("Connect Google", d.querySelector(".pf-empty")));
  await sleep(80);
  await settle(14);
  await click(nav(/^Active projects/));
  await click([...d.querySelectorAll("tr.dt-row")].find((r) => r.textContent.includes("4623 Carrollton")));
  await sleep(30);
  await settle(8);
  await click(nav(/^Expenses/));
  assert(/from the milestones \(SOW\)/.test(budget().textContent) && btn("Read the SOW again", budget()), "the old stages, with Read the SOW again");
  await click(btn("Read the SOW again", budget()));
  let md = await pick(modal(), "4623-Carrollton-Ave-Revised-Scope-and-Pricing_Dec_2nd.pdf");
  const sent = t.anthropicCalls[t.anthropicCalls.length - 1].body;
  assert(sent.output_config && /- Kitchen\n- Bathrooms/.test(sent.messages[0].content[1].text), "structured output; the deal's stages go with the request");
  assert(md.querySelectorAll(".sc-pk").length === 3 && /Not signed: a proposal/.test(md.textContent) && /Total\s*\$128,000/.test(md.textContent), "3 packages from a proposal, $128,000 in all");
  let h = card(md, 0),
    g = card(md, 1),
    p = card(md, 2);
  assert(/House renovation/.test(h.textContent) && /\$98,000/.test(h.querySelector(".sc-amt").textContent) && /6 sections, 37 lines/.test(h.textContent), "the house: $98,000 in its 6 sections and 37 lines");
  assert(stBtn(h, "Proposed").classList.contains("on") && h.querySelector("select").value === "", "a new package, proposed (not signed yet)");
  await click(btn("Show 9 lines", h));
  assert(/Selective demolition and site protection\s*\$3,000/.test(h.textContent) && /200-amp electrical panel, meter and service tag\s*\$4,000/.test(h.textContent), "the lines as printed, with their amounts");
  const hr = [...h.querySelectorAll(".sc-paytab tr[data-pay]")];
  assert(hr.length === 9 && hr[0].querySelector('[aria-label="Payment 1: when"]').value === "wk" && hr[0].querySelector('[aria-label="Payment 1: weeks"]').value === "1" && hr[7].querySelector('[aria-label="Payment 8: weeks"]').value === "8", "8 draws as weeks 1–8 after the start");
  assert(hr[8].querySelector('[aria-label="Payment 9: when"]').value === "wk" && hr[8].querySelector('[aria-label="Payment 9: weeks"]').value === "9" && hr[8].querySelector('[aria-label="Payment 9: final"]').checked, "the final payment at closeout: the week after the last draw, so it moves with them");
  assert(/Starts after House renovation/.test(g.textContent) && /\+\$500/.test(g.textContent) && g.querySelectorAll(".sc-paytab tr[data-pay]").length === 4, "the garage: after the house, its gutters option, 4 weekly draws");
  // the dates count from the planned start; the document says Dec 7
  const sf = md.querySelector(".sched-from");
  const D7 = G.fmtDate("2026-12-07");
  assert(sf && sf.textContent.includes(`Use ${D7} from the document`), "the planned start is Dec 3; the document's Dec 7 is offered");
  await click(btn(`Use ${D7} from the document`, sf));
  await settle(4);
  md = modal();
  h = card(md, 0);
  g = card(md, 1);
  p = card(md, 2);
  assert(h.querySelector(".sc-paytab tr[data-pay] .lw-when-d").textContent === G.fmtDate("2026-12-14") && !/doc:/.test(h.querySelector(".sc-paytab tr[data-pay]").textContent), "payment 1 on Dec 14, as printed");
  await click(stBtn(g, "Optional"));
  g = card(modal(), 1);
  assert(/Counts in the budget at \$25,000 until you decide/.test(g.textContent) && !g.querySelector('.sc-lien input').checked && /add its payments when you sign/.test(g.textContent), "the garage optional: counts at its bid; its payments wait until it's signed");
  md = modal();
  assert(stBtn(p, "Proposed").classList.contains("on") && /Billed separately/.test(p.textContent), "permits: billed separately");
  assert(/Take off the 15 other stages on the Schedule/.test(md.textContent) && /replace the 17 payments of these packages with nothing sent or paid yet/.test(md.textContent), "replaces the 15 old stages and the 17 old payments");
  assert(!/Add Blue Door Remodels LLC to Contacts/.test(md.textContent), "the contractor is a contact already: not added twice");
  assert(/rehab budget after this \$128,000/.test(md.textContent), "the rehab budget after: house, garage at its bid, permits");
  await click(btn(/^Apply$/, md));
  await sleep(40);
  await settle(10);

  console.log("8. On the deal");
  assert(!modal(), "applied");
  let b = budget();
  const heads = [...b.querySelectorAll("tr.ba-pk")];
  assert(heads.length === 3 && /House renovation\s*Proposed\s*Blue Door Remodels LLC/.test(heads[0].textContent) && /\$98,000/.test(heads[0].textContent), "the budget by package: the house, proposed, Blue Door");
  assert(/Detached garage\s*Optional/.test(heads[1].textContent) && /\$25,000/.test(heads[1].textContent) && /Decide/.test(heads[1].textContent) && /Permits, plans, and fees/.test(heads[2].textContent), "the garage optional at $25,000 (Decide); permits");
  const demo = [...b.querySelectorAll("tr.ba-line")].find((r) => /Demolition, structure and utilities/.test(r.textContent));
  assert(demo && /\$25,000/.test(demo.textContent) && /9 lines in the bid/.test(demo.textContent), "the first stage: the contractor's section, $25,000, its 9 lines");
  await click(demo);
  assert(/In the contractor's bid/.test(budget().textContent) && /Sagging room floor leveling and subfloor replacement\s*\$1,500/.test(budget().textContent), "opened: the lines as printed");
  assert(/Rehab total\s*\$128,000/.test(budget().textContent), "the total: $128,000");
  await save();
  let s = saved();
  const pks = s.mgmt.rehab.packages;
  const [ph, pg, pp] = pks;
  assert(pks.length === 3 && ph.status === "open" && !ph.optional && pg.status === "open" && pg.optional && pg.after === ph.id && pp.kind === "fees", "saved: 3 packages, the garage optional and after the house");
  assert(ph.who.company === "Blue Door Remodels LLC" && pg.bid.company === "Blue Door Remodels LLC" && pg.bid.amount === 25000, "the contractor, and the garage's bid kept");
  const ms = s.mgmt.rehab.milestones;
  assert(ms.length === 8 && ms.every((x) => x.pk) && ms.filter((x) => x.pk === ph.id).length === 6 && ms[0].items.length === 9 && ms[0].label === "Demolition, structure and utilities", "8 stages: the house's 6 sections, the garage, permits; the old 15 are gone");
  assert(s.mgmt.rehab.sched.start === "2026-12-07", "the planned start: Dec 7, as the document says");
  const P = s.mgmt.liens.payments;
  assert(P.length === 9 && P.every((x) => x.pk === ph.id && x.party === "yc") && P[0].wk === 1 && P[0].printed === "2026-12-14" && P[8].final && P[8].wk === 9 && !P[8].ms, "Lien waivers: the house's 9 payments to Blue Door; weeks; the final one the week after the last draw; the 17 old ones are gone");
  assert(s.mgmt.contacts.length === 1, "still one contact for the contractor");
  assert(s.mgmt.log.some((l) => /Read the scope of work from Blue Door Remodels LLC: House renovation proposed \$98,000 \(6 stages, 9 payments\); Detached garage optional \$25,000 \(1 stage\); Permits, plans, and fees proposed \$5,000 \(1 stage\)/.test(l.text)), "the activity log says what changed");
  await click(nav(/^Lien waivers/));
  assert(LW().querySelectorAll(".lw-grp.has-h").length === 1 && /House renovation\s*Proposed/.test(LW().querySelector(".lw-grp-h").textContent) && LW().textContent.includes(`Weeks count from ${G.fmtDate("2026-12-07")}`), "the tab: the house's payments under it, counting from Dec 7");
  assert(LW().querySelectorAll(".lw-pay")[0].querySelector(".lw-when-d").textContent === G.fmtDate("2026-12-14"), "payment 1 on Dec 14");

  console.log("9. The signed agreement (invoice 144): the house only");
  reply = INVOICE;
  await click(btn("Read SOW / contract", LW()));
  md = await pick(modal(), "Invoice_144_Blue_Door_Remodels_LLC.pdf");
  assert(md.textContent.includes(`Signed by Ofer Moshkovitz on ${G.fmtDate("2026-12-03")}`), "signed by Ofer on Dec 3");
  h = card(md, 0);
  g = card(md, 1);
  assert(h.querySelector("select").value === ph.id && stBtn(h, "Signed").classList.contains("on") && [...h.querySelectorAll(".sc-mode .sc-st")].find((x) => x.classList.contains("on")).textContent === "Keep the current stages", "the house: found on the deal, signed now; its stages stay");
  assert(g.querySelector("select").value === pg.id && stBtn(g, "Keep as is").classList.contains("on") && /Separate agreement/.test(g.textContent), "the garage (a separate agreement here): found, left as it is");
  assert(/replace the 9 payments of these packages/.test(md.textContent), "the agreement's schedule replaces the 9 (nothing sent yet)");
  await click(btn(/^Apply$/, md));
  await sleep(40);
  await settle(10);
  await save();
  s = saved();
  const [sh, sg] = s.mgmt.rehab.packages;
  assert(sh.status === "signed" && sh.signedOn === "2026-12-03" && sg.status === "open" && sg.optional, "the house signed on Dec 3; the garage still optional");
  assert(s.mgmt.rehab.milestones.map((x) => x.id).join() === ms.map((x) => x.id).join(), "the stages are the same ones (ids kept)");
  assert(s.mgmt.liens.payments.length === 9 && s.mgmt.liens.parties.find((x) => x.id === "yc").phone === "8123907691", "9 payments still; the contractor's phone from the agreement");
  assert(/House renovation\s*Signed/.test(LW().querySelector(".lw-grp-h").textContent), "the tab: signed");

  console.log("10. The garage goes to another contractor");
  await click(nav(/^Expenses/));
  await click(btn("Decide", budget()));
  md = modal();
  assert(/Work package/.test(md.textContent) && /Bid: Blue Door Remodels LLC, \$25,000/.test(md.textContent), "the garage's window, with the bid");
  await setVal(md.querySelector('[aria-label="Contractor"]'), "__other");
  md = modal();
  await setVal(md.querySelector('[aria-label="Contractor company"]'), "Garage Pros LLC");
  await setVal(md.querySelector('[aria-label="Contractor email"]'), "gp@example.com");
  await setVal(md.querySelector('[aria-label="Package price"]'), "27000");
  md = modal();
  assert(/Scale its 1 stage budget \(\$25,000\) to the new price/.test(md.textContent), "a new price: its stage scales");
  await click(stBtn(md, "Signed"));
  await click(btn("Save", md));
  await settle(6);
  b = budget();
  const gh = [...b.querySelectorAll("tr.ba-pk")][1];
  assert(/Detached garage\s*Signed\s*Garage Pros LLC/.test(gh.textContent) && /\$27,000/.test(gh.textContent) && /Rehab total\s*\$130,000/.test(b.textContent), "the garage: signed with Garage Pros at $27,000; the total follows");
  await save();
  s = saved();
  const g2 = s.mgmt.rehab.packages[1];
  assert(g2.who.company === "Garage Pros LLC" && g2.amount === 27000 && g2.status === "signed" && s.mgmt.rehab.milestones.find((x) => x.pk === g2.id).budget === 27000, "saved: the new contractor and price, the stage budget scaled");
  assert(s.mgmt.log.some((l) => /Work package Detached garage: Optional → Signed, contractor Blue Door Remodels LLC → Garage Pros LLC, price \$25,000 → \$27,000/.test(l.text)), "logged");

  console.log("11. Not doing it");
  await click(btn("Edit", [...budget().querySelectorAll("tr.ba-pk")][1]));
  md = modal();
  await click(stBtn(md, "Not doing"));
  await click(btn("Save", md));
  await settle(6);
  b = budget();
  assert(/Detached garage\s*Not doing/.test([...b.querySelectorAll("tr.ba-pk")][1].textContent) && /not in the budget/.test(b.textContent) && /Rehab total\s*\$103,000/.test(b.textContent), "dropped: out of the budget ($103,000 left)");
  await click(nav(/^Tasks/));
  await click(btn(/Rehab schedule/, d.querySelector(".pt-lists")));
  assert(!/Detached garage/.test(d.querySelector(".pt-panel").textContent) && /House renovation/.test(d.querySelector(".pt-panel .ms-pk").textContent), "and out of the stages (Tasks → Rehab schedule, v95); the rest say their package");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL WORK PACKAGE TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
