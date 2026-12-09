# Deal Breaker

Fix-and-flip deal analysis and flip management for Kappa Real Estate Investments.

**Live app:** https://ariebitton-sys.github.io/deal-breaker/

## How it's hosted

- `index.html` at the root of this repo is the whole app (one self-contained file). GitHub Pages serves it.
- `sign.html` is the public page where contractors, subs and suppliers e-sign lien waivers; `kappa-logo.png` is its logo. Both are written by the build.
- Every push to `main` updates the live app within a minute or two. Refresh the page to get the new version; the version number is shown in the footer.
- No keys or IDs live in this repo. Google sign-in, the Drive folder, the Claude API key and the Maps key are entered in the app's Settings and stay in each user's browser. Deals are stored in Google Drive.

## Source and build

The source is in `source/`:

| Path | What it is |
| --- | --- |
| `app.jsx` | Main app: calculator, state, Drive save/load |
| Project layout (v95) | Inside a deal the rail is the deal's menu, grouped like FlipperForce: Project (Overview, Activity log), Property (Property data), Deal analysis (Flip analysis, Forecast), Project management (Tasks, Schedule), Accounting (Expenses, Lien waivers, Profit statement), Files (Documents, Photo log; since v96). On phones and tablets the same list is the strip under the header. The Overview is light: the stage bar (a click opens that stage's details in a side panel, `StagePanel` in `pipeline_ui_c.jsx`), four numbers for the stage, Next up, Status and risks, Key dates and the project team |
| Files, profit and records (v96) | `src/pipeline_ui_t.jsx`. Documents: every file of the project in folders (purchase, contracts and scope, invoices and receipts, permits, insurance, lien waivers, sale, utilities, comps, site photos, other) as tiles or a list; a document's folder follows its kind, so moving a file sets its kind. Ledger receipts and signed lien waivers show in their folders but stay where they are kept. Claude's saved analyses are the "Saved analyses" folder. Photo log: the project's photos folder in Drive and its subfolders (since v101: "Before", "In the process / 20.11.2026"…, up to 5 levels), by the day each photo was taken (camera date, else a date in the file name such as WhatsApp's, else a date in a folder's name with dots read day first, else the upload date), filtered by subfolder, with a slideshow; Add photos goes into the chosen subfolder; the Overview shows the latest six. Profit statement: income less every cost by category against the plan, projected with the Forecast's main scenario until the sale and final from the ledger after it. Dashboards: Table, Pipeline or Map (Leaflet and OpenStreetMap, loaded on demand; addresses geocoded once with the Census geocoder and kept in the browser). Property data: public records (since v98 free, from the county's own open parcel services, no key): Cuyahoga County Fiscal Officer (`Open_Data_Parcels` layers 0 and 1), Lake County Auditor (`GIS_Parcels_WGS84`), Marion County (`MapIndyProperty/10`), other Ohio counties from the OGRIP statewide parcels and other Indiana counties from IndianaMap parcels. Found by the address on the county's records, else near the Census geocoder's point with the same house number; a plain request first, JSONP when the browser can't read the answer. Runs by itself 2.5 s after a deal has a full address (house number and zip or state), once per address, kept in `mgmt.records`; it fills an empty size and year built. Tests switch the automatic lookup off unless `boot({ records: true })` |
| Lien waivers layout (v110) | `src/pipeline_ui_o.jsx`. The setup (owner LLC, threshold, sender, e-signature, who can file a lien) folds into one line that flags what is missing; a "Do now" card per contractor chain lists what its next payment needs (due within two weeks, or the chain under way), with Send / Remind and Mark paid; with several work packages one is shown at a time (tabs) with a progress bar; each payment is one row (date, what it covers, amount, conditional and unconditional status, paid / missing) that opens for its fields, waivers, subs paid from it and actions. Each waiver shows once, under the payment it covers; a payment lists what it needs on the one before it. Since v109, marking a payment paid also offers the next progress payment's conditional waiver, and the signing email's subject names the kind and the payment |
