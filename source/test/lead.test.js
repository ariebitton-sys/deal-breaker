// v100: Property data › Lead: who brought the deal, by its source. A wholesaler or the seller's agent comes from (or goes
// to) the team's contacts; an owner selling direct stays with the deal unless added, and can come from the public records.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  const A = "1330 N Oakland Ave, Indianapolis, IN 46201";
  const fa = drive.add(A + ".json", {
    address: A,
    sqft: 1560,
    yearBuilt: 1914,
    holdMonths: 4,
    arv: 210000,
    purchase: 95000,
    repairs: [],
    useRepairBuilder: false,
    manualRepair: 40000,
    stage: "analyzing",
    mgmt: {
      records: { for: A, at: "2026-12-08T08:00:00.000Z", source: "Marion County Assessor (MapIndy)", parcel: "1012345", owner: { names: ["Creative Finance 4 All LLC"], type: "", mailing: "6545 Market Ave N, Canton, OH 44721" }, assessments: [], taxes: [], sales: [], features: {} },
    },
  });
  const JOE = { id: "w1", role: "Wholesaler", name: "Joe Rivera", company: "Indy Deals LLC", phone: "317-555-0111", email: "joe@indydeals.com", docs: [] };
  const TITLE = { id: "t1", role: "Title company", name: "", company: "Chicago Title", phone: "317-555-0200", email: "", docs: [] };
  drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [TITLE, JOE] });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, click, btn, setVal, settle, sleep, nav } = t;
  const wait = async (n = 10) => {
    await sleep(40);
    await settle(n);
  };
  const dir = () => JSON.parse(Object.values(drive.files).find((f) => f.name === "Deal Breaker contacts.json").content).contacts;
  const lead = () => doc.querySelector(".pd-lead");
  const person = () => lead().querySelector(".ld-p");
  const source = (v) => setVal(lead().querySelector("select"), v);
  const saved = () => JSON.parse(drive.files[fa].content);
  const inp = (label) => [...person().querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(label)).querySelector("input");
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);
  await t.dash(/^Properties/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => /1330 N Oakland/.test(r.textContent)));
  await wait();
  await click(nav(/^Property data$/));

  console.log("1. A wholesaler from the team's contacts");
  assert(!person(), "no source yet: nobody to name");
  await source("Wholesaler");
  assert(/^Wholesaler/.test(person().textContent) && /Who sent the deal/.test(person().textContent), "Wholesaler: who sent the deal");
  const pick = person().querySelector("select.ld-pick");
  const groups = [...pick.querySelectorAll("optgroup")].map((g) => g.label);
  assert(groups[0] === "Wholesaler" && groups.includes("Title company"), "the team's wholesalers first, then everyone else");
  await setVal(pick, "w1");
  await wait();
  assert(/Joe Rivera, Indy Deals LLC/.test(person().querySelector(".ld-card").textContent) && /317-555-0111/.test(person().textContent) && person().querySelector(".ld-card .ct-name"), "on the deal, with phone and email; the name opens the contact");
  assert(!person().querySelector(".ld-acts .link-btn"), "a contact from the team's list is edited on its contact page, not here");

  console.log("2. MLS: a new seller's agent goes to the team's contacts");
  await source("MLS");
  assert(/^Seller's agent/.test(person().textContent) && /The agent who listed it/.test(person().textContent), "MLS: the seller's agent");
  await click(btn(/New seller's agent/, person()));
  await setVal(inp("Name"), "Amy Chen");
  await setVal(inp("Company"), "F.C. Tucker");
  await setVal(inp("Phone"), "317-555-0122");
  await setVal(inp("Email"), "amy@talktotucker.com");
  assert(/Saved to the team's contacts too/.test(person().textContent), "says it's saved to the team's contacts");
  await click(btn(/Save seller's agent/, person()));
  await wait(12);
  assert(dir().some((c) => c.name === "Amy Chen" && c.role === "Seller's agent" && c.email === "amy@talktotucker.com"), "Amy Chen in the team's contacts, as a seller's agent");
  assert(/Amy Chen, F\.C\. Tucker/.test(person().textContent), "and on the deal");

  console.log("3. Direct from the owner: kept with the deal");
  await source("Off-market / direct");
  assert(/^Owner \(seller\)/.test(person().textContent) && /kept with this deal, not in the team's contacts unless you add them/.test(person().textContent), "the owner: kept with the deal");
  await click(btn(/Use the owner on record: Creative Finance 4 All LLC/, person()));
  assert(inp("Company").value === "Creative Finance 4 All LLC" && inp("Name").value === "" && !person().querySelector(".ld-chk input").checked, "the owner on record, as a company (an LLC); not to the team's contacts unless ticked");
  await setVal(inp("Name"), "Dana Brooks");
  await setVal(inp("Phone"), "330-555-0199");
  await click(btn(/Save owner \(seller\)/, person()));
  await wait(12);
  assert(!dir().some((c) => /Dana Brooks/.test(c.name)) && /Kept with this deal only/.test(person().textContent), "not in the team's contacts");
  await click(btn(/^Edit$/, person()));
  await setVal(inp("Email"), "dana@cf4all.com");
  await click(btn(/Save owner \(seller\)/, person()));
  assert(/dana@cf4all\.com/.test(person().textContent), "edited here");
  await click(btn("Save deal"));
  await wait();
  const cs = saved().mgmt.contacts;
  assert(cs.length === 3 && cs.find((c) => c.role === "Wholesaler").dirId === "w1" && cs.find((c) => c.role === "Seller's agent").name === "Amy Chen" && cs.find((c) => c.role === "Seller").email === "dana@cf4all.com", "saved with the deal: the wholesaler, the agent and the owner");
  await click(nav(/^Overview$/));
  const team = doc.querySelector(".ov-contacts").textContent;
  assert(/Joe Rivera/.test(team) && /Amy Chen/.test(team) && /Dana Brooks/.test(team), "all three on the Project team");

  console.log("4. Contacts doesn't suggest the owner; adding them is a choice");
  await t.dash(/^Contacts/);
  await wait();
  assert(!/Dana Brooks/.test(doc.querySelector(".ct").textContent), "the owner isn't offered to the team's contacts");
  await t.dash(/^Properties/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => /1330 N Oakland/.test(r.textContent)));
  await wait();
  await click(nav(/^Property data$/));
  await click(btn(/Add to contacts/, person()));
  await wait(12);
  assert(dir().some((c) => c.name === "Dana Brooks" && c.role === "Seller"), "Add to contacts: in the team's contacts, as a seller");
  await source("Auction");
  assert(!person(), "an auction: nobody to name here (the Project team has room for anyone)");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL LEAD TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
