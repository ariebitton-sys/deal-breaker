// v106: a contact with several roles (the project manager is also the listing agent and our buyer's agent; Mike is a
// buyer's agent, a listing agent and a contractor): one contact, its roles, and on each deal the roles it has there.
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};

(async () => {
  const drive = makeDrive();
  const A = "3417 W 98th St, Cleveland, OH 44102";
  const fa = drive.add(A + ".json", { address: A, sqft: 1300, yearBuilt: 1948, holdMonths: 4, arv: 200000, purchase: 100000, repairs: [], useRepairBuilder: false, manualRepair: 30000, stage: "rehab", mgmt: { closing: { date: "2026-10-01", price: 100000 } } });
  const MIKE = { id: "mk", role: "Buyer's agent", roles: ["Buyer's agent", "Listing agent", "Contractor"], name: "Mike McCandless", company: "McCandless Realty", phone: "440-555-0101", email: "mike@mccandless.com", docs: [] };
  const SARAH = { id: "pm", role: "Project manager", roles: ["Project manager", "Listing agent", "Buyer's agent"], name: "Sarah Levi", company: "Kappa", phone: "216-555-0177", email: "sarah@kappainv.com", docs: [] };
  const TITLE = { id: "t1", role: "Title company", name: "", company: "Chicago Title", phone: "", email: "", docs: [] }; // from before v106: one role, no roles[]
  drive.add("Deal Breaker contacts.json", { kind: "deal-breaker-contacts", v: 1, contacts: [MIKE, SARAH, TITLE] });
  const t = await boot({ drive, settings: { clientId: "c", folderId: "f" } });
  const { doc, win, click, btn, setVal, settle, sleep, nav } = t;
  win.confirm = () => true;
  const wait = async (n = 10) => {
    await sleep(40);
    await settle(n);
  };
  const dir = () => JSON.parse(Object.values(drive.files).find((f) => f.name === "Deal Breaker contacts.json").content).contacts;
  const rows = () => [...doc.querySelectorAll(".ct-list .ct-row")];
  const row = (re) => rows().find((r) => re.test(r.textContent));
  const badges = (el) => [...el.querySelectorAll(".ct-role")].map((x) => x.textContent.trim());
  const chip = (re) => [...doc.querySelectorAll(".ct-bar .lg-chip")].find((b) => re.test(b.textContent));
  await click(btn("Connect Google", doc.querySelector(".pf-empty")));
  await wait(12);

  console.log("1. The list: every role, and under each of them");
  await click(nav(/^Contacts/));
  await wait(10);
  assert(badges(row(/Mike McCandless/)).join("|") === "Buyer's agent|Listing agent|Contractor" && badges(row(/Chicago Title/)).join("|") === "Title company", "Mike's three roles, the main one first; one role from before stays one");
  assert(/Listing agent\s*2/.test(chip(/^Listing agent/).textContent) && /Contractor\s*1/.test(chip(/^Contractor/).textContent), "the filters count each role");
  await click(chip(/^Contractor/));
  assert(rows().length === 1 && /Mike McCandless/.test(rows()[0].textContent), "Contractor: Mike");
  await click(chip(/^Listing agent/));
  assert(rows().length === 2, "Listing agent: Mike and Sarah");
  await click(chip(/^All/));

  console.log("2. Editing the roles");
  await click(doc.querySelector('[data-contact="mk"] [aria-label="Edit Mike McCandless"]'));
  const ed = () => doc.querySelector(".ct-row.editing");
  assert(ed().querySelector('[aria-label="Role"]').value === "Buyer's agent" && badges(ed().querySelector(".ct-also")).join("|") === "Listing agent×|Contractor×", "the main role and the others");
  await setVal(ed().querySelector('[aria-label="Another role"]'), "Inspector");
  await click(ed().querySelector('[aria-label="Remove Contractor"]'));
  await setVal(ed().querySelector('[aria-label="Role"]'), "Listing agent");
  assert(badges(ed().querySelector(".ct-also")).join("|") === "Buyer's agent×|Inspector×", "another role becomes the main one: the old main one stays");
  await click(btn("Save contact", ed()));
  await wait();
  const mk = dir().find((c) => c.id === "mk");
  assert(JSON.stringify(mk.roles) === JSON.stringify(["Listing agent", "Buyer's agent", "Inspector"]) && mk.role === "Listing agent", "saved: roles in order, role = the main one");
  await click(doc.querySelector('[data-contact="mk"] [aria-label="Edit Mike McCandless"]'));
  await setVal(ed().querySelector('[aria-label="Role"]'), "Buyer's agent");
  await click(ed().querySelector('[aria-label="Remove Inspector"]'));
  await setVal(ed().querySelector('[aria-label="Another role"]'), "Contractor");
  await click(btn("Save contact", ed()));
  await wait();
  assert(JSON.stringify(dir().find((c) => c.id === "mk").roles) === JSON.stringify(["Buyer's agent", "Listing agent", "Contractor"]), "and back");

  console.log("3. On a deal: the roles they have there, one row each");
  await t.dash(/^Active projects/);
  await click([...doc.querySelectorAll("tr.dt-row")].find((r) => /3417 W 98th/.test(r.textContent)));
  await wait();
  const card = () => doc.querySelector(".ov-contacts");
  const pick = () => card().querySelector('[aria-label="From the team\'s contacts"]');
  const groups = () => [...pick().querySelectorAll("optgroup")].map((g) => `${g.label}: ${[...g.querySelectorAll("option:not([disabled])")].map((o) => o.textContent.split(" · ")[0]).join(" + ")}`);
  const taken = () => [...pick().querySelectorAll("optgroup")].map((g) => `${g.label}: ${[...g.querySelectorAll("option[disabled]")].map((o) => o.textContent).join(" + ")}`).filter((x) => !/: $/.test(x));
  await click(btn("+ Add", card()));
  assert(groups().includes("Listing agent: Mike McCandless + Sarah Levi") && groups().includes("Contractor: Mike McCandless") && groups().includes("Project manager: Sarah Levi") && groups().includes("Title company: Chicago Title"), "the picker lists each person under each of their roles");
  await setVal(pick(), "pm|Project manager");
  await click(btn("+ Add", card()));
  await setVal(pick(), "pm|Listing agent");
  const sr = () => [...card().children].find((x) => /Sarah Levi/.test(x.textContent) && x.querySelector("button.ct-name"));
  assert(card().querySelectorAll("button.ct-name").length === 1 && /Project manager · Listing agent/.test(card().textContent), "Sarah on one row: project manager and listing agent");
  await click(btn("+ Add", card()));
  assert(!groups().some((g) => /^Project manager:.*Sarah|^Listing agent:.*Sarah/.test(g)) && groups().some((g) => /^Buyer's agent:.*Sarah/.test(g)), "she isn't offered again in a role she has here; she is as buyer's agent");
  assert(taken().join(" | ") === "Listing agent: Sarah Levi · Kappa · on this project | Project manager: Sarah Levi · Kappa · on this project", "where she already is, she shows greyed out: on this project (v108)");
  await setVal(pick(), "mk|Contractor");
  assert(card().querySelectorAll("button.ct-name").length === 2 && /Contractor/.test(card().textContent), "Mike, as the contractor here");

  console.log("4. Someone new on the deal who's already a contact gets the role in the team's contacts too");
  await click(btn("+ Add", card()));
  await setVal(card().querySelector("select:not([aria-label])") || [...card().querySelectorAll("select")].find((s) => [...s.options].some((o) => o.textContent === "Inspector")), "Inspector");
  const tin = (label) => [...card().querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(label)).querySelector("input");
  await setVal(tin("Name"), "Mike McCandless");
  await setVal(tin("Email"), "mike@mccandless.com");
  await click(btn("Save contact", card()));
  await wait(12);
  assert(card().querySelectorAll("button.ct-name").length === 2 && /Contractor · Inspector/.test(card().textContent), "the same Mike (his email): one row, contractor and inspector");
  assert(JSON.stringify(dir().find((c) => c.id === "mk").roles) === JSON.stringify(["Buyer's agent", "Listing agent", "Contractor", "Inspector"]) && dir().length === 3, "and Inspector added to his roles in the team's contacts, not a second Mike");
  await click(btn("Save deal"));
  await wait();
  const cs = JSON.parse(drive.files[fa].content).mgmt.contacts;
  const s = cs.find((c) => c.name === "Sarah Levi");
  assert(JSON.stringify(s.roles) === JSON.stringify(["Project manager", "Listing agent"]) && s.role === "Project manager" && s.dirId === "pm", "saved with the deal: her roles here, the main one as role");

  console.log("5. Her contact page: what she is on each project");
  await click(sr().querySelector("button.ct-name"));
  await wait(12);
  const pr = [...doc.querySelectorAll('.cp [data-sec="projects"] .cp-row')];
  assert(pr.length === 1 && /Project manager, Listing agent/.test(pr[0].textContent), "on 3417 W 98th: project manager and listing agent");
  assert(badges(doc.querySelector(".cp-line")).join("|") === "Project manager|Listing agent|Buyer's agent", "all her roles on her page");

  if (t.errors.length) throw new Error("page errors: " + t.errors.join(" | "));
  console.log("\nALL ROLES TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
