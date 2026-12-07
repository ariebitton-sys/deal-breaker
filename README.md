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
| Files, profit and records (v96) | `src/pipeline_ui_t.jsx`. Documents: every file of the project in folders (purchase, contracts and scope, invoices and receipts, permits, insurance, lien waivers, sale, utilities, comps, site photos, other) as tiles or a list; a document's folder follows its kind, so moving a file sets its kind. Ledger receipts and signed lien waivers show in their folders but stay where they are kept. Claude's saved analyses are the "Saved analyses" folder. Photo log: the project's photos folder in Drive by the day each photo was taken (camera date, else upload date), with a slideshow; the Overview shows the latest six. Profit statement: income less every cost by category against the plan, projected with the Forecast's main scenario until the sale and final from the ledger after it. Dashboards: Table, Pipeline or Map (Leaflet and OpenStreetMap, loaded on demand; addresses geocoded once with the Census geocoder and kept in the browser). Property data: public records from RentCast (`GET /v1/properties?address=`, key in Settings and shared with the team), one request per property, kept with the deal in `mgmt.records`; it fills an empty size and year built |
