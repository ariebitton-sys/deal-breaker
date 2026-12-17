// v132: Deal analysis › Comps (the sold houses behind the ARV, with their files), and a deal added by n8n from the
// wholesalers' emails: it opens with its data, has no grade or profit until rehab and hold time are in, and can be
// marked dead.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  const A = "5116 Sample Drive, Indianapolis, IN 46241";
  // as "Kappa · Indianapolis flip deals daily email" writes it: no Drive summary, only the fields it knows
  const id = drive.add(A + ".json", {
    address: A, sqft: 1584, yearBuilt: 2002, arv: 229900, purchase: 119900, holdMonths: 0, useRepairBuilder: false, manualRepair: 0, photosUrl: "https://photos.example.com/a", analysisDate: "2026-12-17", stage: "analyzing", stageHistory: [], actuals: [],
    mgmt: {
      source: "Wholesaler",
      contacts: [{ id: "c1", role: "Wholesaler", roles: ["Wholesaler"], name: "", company: "Example Wholesale LLC", phone: "", email: "" }],
      docs: [{ id: "d1", type: "link", url: "https://mls.example.com/share", name: "The seller’s comps", date: "2026-12-16", kind: "Comps" }],
      comps: [
        { id: "w1", address: "5244 Sample Dr, Indianapolis, IN 46241", price: 213900, date: "2026-10", sqft: 1212, year: 2001, src: "web" },
        { id: "w2", address: "3113 Sample Ct, Indianapolis, IN 46241", price: 218000, date: "2026-08", sqft: 1445, year: 0, src: "web" },
      ],
      found: { at: "2026-12-17T08:01:00.000Z", by: "Example Wholesale LLC", sent: "2026-12-16", score: 78, ask: 119900, arv: 229900, check: "ok", lo: 215000, hi: 240000, sales: 3, estimate: 206700, beds: 3, baths: 2, dom: 61, domArea: 61, rehab: 0, rent: 1400, due: "", showing: "Vacant on Lockbox", condition: "הגג בן 15 שנה", mail: "https://mail.google.com/mail/#all/1", page: "" },
      log: [{ id: "l1", ts: "2026-12-17T08:01:00.000Z", by: "automation", text: "Added from the deal emails (Example Wholesale LLC). Asking $119,900, seller’s ARV $229,900.", auto: true }],
    },
    schema: 2, savedBy: "automation", savedAt: "2026-12-17T08:01:00.000Z",
  });
  drive.add("2245 Elmwood Ave, Lakewood, OH 44107.json", { address: "2245 Elmwood Ave, Lakewood, OH 44107", sqft: 1300, holdMonths: 5, arv: 232000, purchase: 118000, useRepairBuilder: false, manualRepair: 42000, stage: "analyzing", mgmt: { source: "MLS" } });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  t.win.confirm = () => true;
  const { doc, click, btn, setVal, field, settle, sleep, nav } = t;
  const wait = async (n = 10) => {
    await sleep(60);
    await settle(n);
  };
  const saved = () => JSON.parse(drive.files[id].content);
  const until = async (f) => {
    for (let i = 0; i < 120 && !f(); i++) await sleep(50);
    return f();
  };
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);

  console.log("1. A deal added from the emails, on the dashboard");
  await t.dash(/^Properties/);
  const row = (re) => [...doc.querySelectorAll("tr.dt-row")].find((r) => re.test(r.textContent));
  const tile = (l) => [...doc.querySelectorAll(".pf-tile")].find((x) => x.textContent.includes(l)).querySelector("b").textContent;
  assert(row(/5116 Sample/) && /\$120K \/ \$230K/.test(row(/5116 Sample/).textContent), "in the list with its price and ARV");
  const other = [...row(/2245 Elmwood/).textContent.matchAll(/\$[\d,]{5,}/g)].map((m) => m[0]).pop();
  assert(!/\$8\d,\d{3}/.test(row(/5116 Sample/).textContent) && tile("Projected profit") === other, "no projected profit before rehab and hold time are in, and the total leaves it out");

  console.log("2. Its Overview");
  await click(row(/5116 Sample/));
  await wait();
  const card = doc.querySelector(".fnd");
  assert(card && /Example Wholesale LLC sent it on 12\/16\/2026/.test(card.textContent) && /Score 78\/100/.test(card.textContent), "who sent it, when, and its score");
  assert(/Supported by the sales: \$215,000 to \$240,000, 3 sales/.test(card.textContent) && /61, area median 61/.test(card.textContent) && /3 \/ 2/.test(card.textContent) && /הגג בן 15 שנה/.test(card.textContent), "the ARV check, days on market, beds and baths, condition");
  assert(!/Seller's rehab estimate|Offers due/.test(card.textContent), "what the email didn't say isn't shown");
  assert(/—/.test(tile("Deal grade")) && /—/.test(tile("Max allowable offer")), "no grade and no offer price yet");

  console.log("3. Comps");
  assert(/Flip analysis.*Comps/.test(doc.querySelector(".sb-pnav").textContent) && /^Comps3$/.test(nav(/^Comps/).textContent), "Comps in Deal analysis, with its count (two houses and a link)");
  await click(nav(/^Comps/));
  const rows = () => [...doc.querySelectorAll("tr[data-comp]")];
  const kpi = (i) => doc.querySelectorAll(".cmp .kpi-tile")[i].textContent;
  assert(rows().length === 2 && /10\/2026/.test(rows()[0].textContent) && /Found online/.test(rows()[0].textContent) && /\$176/.test(rows()[0].textContent), "newest sale first: month, source, price per sq ft");
  assert(/\$164/.test(kpi(0)) && /2 houses, \$151 to \$176/.test(kpi(0)) && /\$259,000/.test(kpi(1)) && /11% below the comps/.test(kpi(2)), "the average per sq ft, this house at that rate, and the ARV against it");
  await click(btn(/Add a sold house/));
  const form = () => doc.querySelector(".cmp-form");
  assert(btn(/^Save$/, form()).disabled, "an address and a price are needed");
  await setVal(field("Address", form()), "5301 Sample Dr, Indianapolis, IN 46241");
  await setVal(field("Sold price", form()), 240000);
  await setVal(field("Sold on", form()), "2026-11-20");
  await setVal(field("Square feet", form()), 1500);
  await setVal(field("Beds", form()), 3);
  await setVal(field("Baths", form()), 2);
  await setVal(field("Link", form()), "www.zillow.com/x");
  await setVal(field("Notes", form()), "Renovated");
  await click(btn(/^Save$/, form()));
  assert(!form() && rows().length === 3 && /5301 Sample.*Renovated.*\$240,000.*11\/20\/2026.*1,500.*\$160.*3 \/ 2/.test(rows()[0].textContent) && !/Found online/.test(rows()[0].textContent), "a house added by hand");
  assert(rows()[0].querySelector("a").href === "https://www.zillow.com/x" && /zillow\.com\/homes\/5244/.test(rows()[1].querySelector("a").href), "its own link, or Zillow's page for the address");
  await click(rows()[1].querySelector('[aria-label^="Edit"]'));
  assert(/10\/2026, day not known/.test(form().textContent), "a sale known by month says so");
  await setVal(field("Baths", form()), 2);
  await click(btn(/^Save$/, form()));
  assert(/10\/2026/.test(rows()[1].textContent) && /— \/ 2/.test(rows()[1].textContent), "edited, and the month stays");
  await click(rows()[2].querySelector('[aria-label^="Remove"]'));
  assert(rows().length === 2, "removed");

  console.log("4. Files");
  const fin = doc.querySelector('.cmp input[type="file"]');
  Object.defineProperty(fin, "files", { value: [new t.win.File(["%PDF a"], "MLS sheet.pdf", { type: "application/pdf" }), new t.win.File(["x"], "zillow shot.png", { type: "image/png" })], configurable: true });
  fin.dispatchEvent(new t.win.Event("change", { bubbles: true }));
  await until(() => doc.querySelectorAll(".cmp .dtile").length === 3);
  assert([...doc.querySelectorAll(".cmp .dtile")].map((x) => x.querySelector(".dtile-name").textContent).join("|") === "The seller’s comps|MLS sheet.pdf|zillow shot.png", "two files uploaded at once, next to the link");
  const s = await until(() => (saved().mgmt.docs.length === 3 && saved().mgmt.comps.length === 2 ? saved() : null));
  assert(s && s.mgmt.docs.every((d) => d.kind === "Comps") && s.mgmt.comps.some((c) => c.address.startsWith("5301") && c.date === "2026-11-20") && s.mgmt.found.score === 78, "saved with the deal; what the email said stays");
  const ch = s.mgmt.log.flatMap((l) => (l.changes || []).map((c) => c.text)).join(" | ");
  assert(/Comps: added 5301 Sample/.test(ch) && /Comps: removed 3113 Sample/.test(ch), "the activity log says what changed");
  await click(nav(/^Documents/));
  await click(doc.querySelector('[data-folder="comps"]'));
  assert(doc.querySelectorAll(".dsc .dtile").length === 3, "the same files in Documents › Comps");

  console.log("5. Rehab and hold time in: a grade");
  await click(nav(/^Flip analysis/));
  await setVal(field("Hold time"), 5);
  await click([...doc.querySelectorAll(".grp-head")].find((x) => /Rehab estimate/.test(x.textContent)).querySelector("button:not(.grp-btn)") || [...doc.querySelectorAll(".grp-head")].find((x) => /Rehab estimate/.test(x.textContent)));
  await setVal(field("Total repair estimate"), 35000);
  await click(nav(/^Overview/));
  assert(!/^—$/.test(tile("Deal grade")) && /\$/.test(tile("Max allowable offer")), "the deal is graded");

  console.log("6. It doesn't make sense: dead");
  await click(btn(/^\s*More/, doc.querySelector(".dh-actions") || doc));
  await click(btn(/Mark dead/));
  await click([...t.modal().querySelectorAll("button")].pop());
  await until(() => saved().stage === "dead");
  assert(saved().stage === "dead" && saved().mgmt.dead.fromStage === "analyzing", "marked dead, and saved");
  await t.dash(/^Dead deals/);
  assert(row(/5116 Sample/), "it's in Dead deals");
  await t.dash(/^Properties/);
  assert(!row(/5116 Sample/) && row(/2245 Elmwood/), "and not in Properties anymore");

  assert(!t.errors.filter((e) => !/Not implemented|act\(/.test(e)).length, "no errors: " + t.errors.slice(0, 2).join(" / "));
  console.log("comps: all good");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
