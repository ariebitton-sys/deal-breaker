// jsdom harness: loads the built single-file app with local React, a mock Google Drive,
// mock OAuth and a mock Anthropic API. Exposes helpers for interaction tests.
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const REACT = fs.readFileSync(path.join(__dirname,"../node_modules/react/umd/react.production.min.js"), "utf8");
const REACTDOM = fs.readFileSync(path.join(__dirname,"../node_modules/react-dom/umd/react-dom.production.min.js"), "utf8");

function makeDrive() {
  const rejected = new Set();
  const folders = new Set(); // folders this account can open (when any are registered)
  const files = {};
  let seq = 1,
    clock = Date.parse("2026-11-10T10:00:00Z");
  const tick = () => new Date((clock += 60000)).toISOString();
  const calls = [];
  const made = []; // folders the app created
  const add = (name, content, extra = {}) => {
    const id = "f" + seq++;
    files[id] = { id, name, content: JSON.stringify(content), modifiedTime: tick(), appProperties: {}, lastModifyingUser: { displayName: "Partner", emailAddress: "partner@kappainv.com" }, ...extra };
    return id;
  };
  const bins = {};
  const addBinary = (name, mimeType, text) => {
    const id = "b" + seq++;
    bins[id] = { id, name, mimeType, bytes: Buffer.from(text), modifiedTime: tick(), size: String(Buffer.byteLength(text)) };
    return id;
  };
  const meta = (f) => ({ id: f.id, name: f.name, modifiedTime: f.modifiedTime, appProperties: f.appProperties, lastModifyingUser: f.lastModifyingUser, parents: f.parents, trashed: !!f.trashed });
  const api = { slow: null }; // v150: api.slow = async (method, url) => …: hold an answer back (a slow connection)
  const parseMultipart = (body) => {
    const text = typeof body === "string" ? body : Buffer.from(body).toString("utf8");
    const parts = text.split(/--[^\r\n]+\r\n/).filter((p) => p.includes("\r\n\r\n"));
    const get = (p) => p.slice(p.indexOf("\r\n\r\n") + 4).replace(/\r\n--[^\r\n]+--\s*$/, "").replace(/\r\n$/, "");
    return { meta: JSON.parse(get(parts[0])), content: parts[1] ? get(parts[1]) : "" };
  };
  const applyProps = (f, ap) => {
    if (!ap) return;
    Object.keys(ap).forEach((k) => (ap[k] === null ? delete f.appProperties[k] : (f.appProperties[k] = ap[k])));
  };
  const handle = async (url, opts = {}) => {
    const method = (opts.method || "GET").toUpperCase();
    const auth = (opts.headers && (opts.headers.Authorization || opts.headers.authorization)) || "";
    calls.push({ method, url, auth });
    if (api.slow) await api.slow(method, url);
    const u = new URL(url);
    const json = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o) });
    if (rejected.has(String(auth).replace(/^Bearer\s+/, ""))) return json({ error: { code: 401, message: "Invalid Credentials" } }, 401);
    const bin = (b) => ({ ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
    if (u.pathname === "/drive/v3/files" && method === "GET" && /application\/pdf/.test(u.searchParams.get("q") || "")) {
      const nm = ((u.searchParams.get("q") || "").match(/name contains '([^']*)'/) || [])[1];
      const list = Object.values(bins).filter((b) => !nm || b.name.toLowerCase().includes(nm.toLowerCase()));
      return json({ files: list.map((b) => ({ id: b.id, name: b.name, mimeType: b.mimeType, size: b.size, modifiedTime: b.modifiedTime })) });
    }
    let mb = u.pathname.match(/^\/drive\/v3\/files\/(b\d+)(\/export)?$/);
    if (mb && method === "GET") {
      const b = bins[mb[1]];
      if (!b) return json({ error: "nf" }, 404);
      if (mb[2] || u.searchParams.get("alt") === "media") return bin(b.bytes);
      return json({ id: b.id, name: b.name, mimeType: b.mimeType, size: b.size, modifiedTime: b.modifiedTime });
    }
    if (u.hostname === "www.googleapis.com" && u.pathname === "/oauth2/v3/userinfo") return json({ email: "arie@kappainv.com" });
    if (u.pathname === "/drive/v3/files" && method === "GET") {
      // files without parents count as being in whatever folder is asked for (older tests)
      const q = u.searchParams.get("q") || "";
      const nm = (q.match(/name='([^']*)'/) || [])[1];
      const par = (q.match(/'([^']+)' in parents/) || [])[1];
      const ap = q.match(/appProperties has \{ key='([^']+)' and value='([^']+)' \}/);
      if (par && folders.size && !folders.has(par)) return json({ files: [] }); // a folder this account can't see
      const list = Object.values(files)
        .filter((f) => !f.trashed)
        .filter((f) => (!nm || f.name === nm) && (!par || !f.parents || f.parents.includes(par)) && ((!nm && !ap) || (f.parents && (!f.hidden))))
        .filter((f) => !ap || (f.appProperties && f.appProperties[ap[1]] === ap[2]))
        .sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime))
        .map(meta);
      return json({ files: list });
    }
    let m = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (m && method === "GET" && folders.has(m[1])) return json({ id: m[1], name: "Kappa Deals", mimeType: "application/vnd.google-apps.folder", modifiedTime: tick() });
    if (m && method === "GET") {
      const f = files[m[1]];
      if (!f) return json({ error: "nf" }, 404);
      if (u.searchParams.get("alt") === "media") return json(JSON.parse(f.content));
      return json(meta(f));
    }
    if (m && method === "DELETE") {
      delete files[m[1]];
      return json({});
    }
    // v150: to Drive's trash and back (a file in the trash is still there, and still takes a save)
    if (m && method === "PATCH" && files[m[1]] && /"trashed"/.test(opts.body || "")) {
      const f = files[m[1]];
      f.trashed = !!JSON.parse(opts.body).trashed;
      f.modifiedTime = tick();
      return json(meta(f));
    }
    if (u.pathname === "/drive/v3/files" && method === "POST") {
      // a new folder (v90: a project's photos folder)
      const md = JSON.parse(opts.body);
      const id = "d" + seq++;
      made.push({ id, ...md });
      return json({ id, name: md.name, webViewLink: "https://drive.google.com/drive/folders/" + id });
    }
    if (u.pathname === "/upload/drive/v3/files" && method === "POST") {
      const { meta: md, content } = parseMultipart(opts.body);
      const id = "f" + seq++;
      files[id] = { id, name: md.name, content, modifiedTime: tick(), appProperties: {}, lastModifyingUser: { displayName: "Arie", emailAddress: "arie@kappainv.com" }, mimeType: md.mimeType, parents: md.parents };
      applyProps(files[id], md.appProperties);
      return json({ id, name: md.name, modifiedTime: files[id].modifiedTime, mimeType: md.mimeType, size: content.length });
    }
    m = u.pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/);
    if (m && method === "PATCH") {
      const f = files[m[1]];
      if (!f) return json({ error: "nf" }, 404);
      if (u.searchParams.get("uploadType") === "multipart") {
        const { meta: md, content } = parseMultipart(opts.body);
        if (md.name) f.name = md.name;
        applyProps(f, md.appProperties);
        f.content = content;
      } else f.content = opts.body;
      f.modifiedTime = tick();
      f.lastModifyingUser = { displayName: "Arie", emailAddress: "arie@kappainv.com" };
      return json({ id: f.id, name: f.name, modifiedTime: f.modifiedTime });
    }
    throw new Error("Unhandled fetch " + method + " " + url);
  };
  return Object.assign(api, { files, bins, folders, made, addBinary, add, handle, calls, rejected, touch: (id, by) => ((files[id].modifiedTime = tick()), (files[id].lastModifyingUser = { displayName: by || "Partner", emailAddress: "partner@kappainv.com" })) });
}

// Default answers from the free map services, for a property at 4623 Carrollton Ave, Indianapolis.
const GEO_FIXTURE = {
  census: {
    result: {
      addressMatches: [
        {
          matchedAddress: "4623 CARROLLTON AVE, INDIANAPOLIS, IN, 46205",
          coordinates: { x: -86.1419, y: 39.8393 },
          addressComponents: { city: "INDIANAPOLIS", state: "IN", zip: "46205" },
          geographies: { "Incorporated Places": [{ NAME: "Indianapolis city (balance)", BASENAME: "Indianapolis" }], Counties: [{ NAME: "Marion County", BASENAME: "Marion" }] },
        },
      ],
    },
  },
  layers: {
    "electric-map": [{ name: "INDIANAPOLIS POWER & LIGHT CO", telephone: "317-261-8261", website: "https://www.aesindiana.com", customers: 500000 }],
    "gas-map": [{ name: "CITIZENS GAS", total_cust: 270000 }],
    "services.arcgis.com/Water_System_Boundaries": [{ PWS_Name: "CITIZENS WATER", Population_Served_Count: 800000 }],
    "gis.indy.gov/SolidWaste": [{ HAULER: "LRS", DISTRICT: 7, DAY_: "TUESDAY" }],
  },
};
async function boot({ drive, settings, anthropic, localStorageInit, geo, gisInit, url, stay, open, records, version, research, briefs, flip, videoCheck, phone } = {}) {
  const gis = { requests: 0, hints: [], fail: null, expiresIn: 3599, ...(gisInit || {}) };
  const G = geo || GEO_FIXTURE;
  const geoCalls = [];
  let html = fs.readFileSync(path.join(__dirname, "../../index.html"), "utf8");
  html = html
    .replace('<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>', () => "<script>" + REACT + "</script>")
    .replace('<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>', () => "<script>" + REACTDOM + "</script>")
    .replace('<script src="https://accounts.google.com/gsi/client" async></script>', "");
  const errors = [];
  const anthropicCalls = [];
  const dom = new JSDOM(html, {
    url: url || "https://cheerful-fairy-529475.netlify.app/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(win) {
      win.localStorage.setItem("kappa_settings", JSON.stringify(settings || {}));
      Object.entries(localStorageInit || {}).forEach(([k, v]) => win.localStorage.setItem(k, v));
      win.IntersectionObserver = class {
        constructor() {}
        observe() {}
        disconnect() {}
      };
      win.scrollTo = () => {};
      Object.defineProperty(win, "innerWidth", { value: phone ? 390 : 1440, configurable: true, writable: true });
      // v155: a phone's width (the screens that are laid out differently there ask for it)
      if (phone) win.matchMedia = (q) => ({ media: q, matches: /max-width:\s*640px/.test(q), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      win.confirm = () => true;
      win.alert = () => {};
      win.open = open || (() => {});
      win.HTMLElement.prototype.scrollIntoView = () => {};
      win.google = {
        accounts: {
          oauth2: {
            initTokenClient: (cfg) => ({
              requestAccessToken: () => {
                gis.requests++;
                gis.hints.push(cfg.login_hint || null);
                setTimeout(() => {
                  if (gis.fail) cfg.error_callback && cfg.error_callback({ type: gis.fail });
                  else cfg.callback({ access_token: "tok" + gis.requests, expires_in: gis.expiresIn });
                }, 0);
              },
            }),
          },
        },
      };
      // v98: the county records lookup runs by itself in the app; only the tests that ask for it get it
      if (!records) win.__recordsAuto = false;
      // v116: the web research (Perplexity through n8n) runs by itself too; only the tests that give it get it
      if (!research) win.__researchAuto = false;
      win.__jsonpMock = async (url) => {
        geoCalls.push(url);
        if (/geocoding\.geo\.census\.gov/.test(url)) {
          if (G.census instanceof Error) throw G.census;
          return G.census;
        }
        throw new Error("jsonp not mocked: " + url);
      };
      win.fetch = async (url, opts) => {
        const su = String(url);
        const geoHit =
          /Electric_Retail_Service_Territories_HIFLD\/FeatureServer\/0\//.test(su) ? "electric-map" :
          /Natural_Gas_Territories_Ohio\/FeatureServer\/0\//.test(su) ? "ohio-gas" :
          /Natural_Gas_Local_Distribution_Company_Service_Territories\/FeatureServer\/0\//.test(su) ? "gas-map" :
          /Water_System_Boundaries/.test(su) ? "services.arcgis.com/Water_System_Boundaries" :
          /indy\.gov\/.*SolidWaste/.test(su) ? "gis.indy.gov/SolidWaste" :
          /tims\.dot\.state\.oh\.us\/.*PUCO_Electric/.test(su) ? "puco" :
          /eedgis\.pnnl\.gov/.test(su) ? "pnnl" :
          /\/api\/utility_rates\/v3/.test(su) ? "nrel" :
          /services1\.arcgis\.com|nominatim\.openstreetmap\.org/.test(su) ? "other" : null;
        if (geoHit) {
          geoCalls.push(su);
          const rows = G.layers && G.layers[geoHit];
          if (rows instanceof Error || rows === undefined) throw rows || new Error("offline");
          if (geoHit === "nrel") return { ok: true, status: 200, json: async () => ({ outputs: { utility_name: rows } }) };
          return { ok: true, status: 200, json: async () => (geoHit === "other" ? [] : { features: rows.map((a) => ({ attributes: a })) }) };
        }
        // v114: the deployed version (the app checks for a newer one); none unless a test gives it
        if (/(^|\/)version\.json(\?|$)/.test(su)) {
          const v = typeof version === "function" ? version() : version;
          if (!v) return { ok: false, status: 404, json: async () => ({}) };
          return { ok: true, status: 200, json: async () => ({ version: v }) };
        }
        // v94: Kappa's stay-signed-in service on n8n (not set up unless a test gives it)
        if (String(url).startsWith("https://ariebitton.app.n8n.cloud/webhook/kappa-google-token")) {
          if (!stay) throw new Error("offline");
          const body = JSON.parse(opts.body);
          const r = await stay(body);
          return { ok: true, status: 200, json: async () => r };
        }
        // v122: Kappa's own address for investor links answers only when a test says so
        if (String(url).startsWith("https://flip.kappainv.com/")) {
          if (!flip) throw new Error("offline");
          return { ok: true, status: 200, json: async () => ({ kappa: "flip" }) };
        }
        // v121: Kappa's investor brief short links on n8n
        if (String(url) === "https://ariebitton.app.n8n.cloud/webhook/kappa-brief") {
          if (!briefs) throw new Error("offline");
          const r = await briefs(JSON.parse(opts.body));
          return { ok: r.status ? r.status < 300 : true, status: r.status || 200, json: async () => r.body || r };
        }
        // v124: the Progress check's video check on n8n (Gemini): the start and the read
        if (String(url).startsWith("https://ariebitton.app.n8n.cloud/webhook/kappa-video-check")) {
          if (!videoCheck) throw new Error("offline");
          const r = await videoCheck(String(url).includes("kappa-video-check-get") ? "get" : "start", JSON.parse(opts.body));
          return { ok: r.status ? r.status < 300 : true, status: r.status || 200, json: async () => r.body || r };
        }
        // v116: Kappa's property research service on n8n (Perplexity)
        if (String(url).startsWith("https://ariebitton.app.n8n.cloud/webhook/kappa-property-research")) {
          if (!research) throw new Error("offline");
          const r = await research(JSON.parse(opts.body));
          return { ok: r.status ? r.status < 300 : true, status: r.status || 200, json: async () => r.body || r };
        }
        if (String(url).startsWith("https://api.anthropic.com")) {
          anthropicCalls.push({ url, opts, body: JSON.parse(opts.body) });
          return anthropic(JSON.parse(opts.body), opts);
        }
        return drive.handle(String(url), opts);
      };
      const origErr = win.console.error;
      win.console.error = (...a) => {
        errors.push(a.map(String).join(" "));
      };
      win.addEventListener("error", (e) => errors.push("window.error: " + (e.error && e.error.stack ? e.error.stack : e.message)));
    },
  });
  const win = dom.window,
    doc = win.document;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const settle = async (n = 6) => {
    for (let i = 0; i < n; i++) await sleep(5);
  };
  const text = () => { const r = doc.getElementById("root"); return r ? r.textContent : ""; };
  const btn = (re, root) => {
    const all = [...(root || doc).querySelectorAll("button")];
    const b = all.find((x) => (re instanceof RegExp ? re.test(x.textContent) : x.textContent.includes(re)));
    if (!b) throw new Error("button not found: " + re);
    return b;
  };
  const click = async (el) => {
    el.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
    await settle();
  };
  const setVal = async (el, v) => {
    el.dispatchEvent(new win.FocusEvent("focusin", { bubbles: true }));
    const proto = el.tagName === "SELECT" ? win.HTMLSelectElement.prototype : el.tagName === "TEXTAREA" ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, String(v));
    el.dispatchEvent(new win.Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    await settle(2);
  };
  // Field components: find the <label> whose caption matches, then its input
  const field = (caption, root) => {
    const labels = [...(root || doc).querySelectorAll("label")];
    const l = labels.find((x) => {
      const s = x.querySelector("span");
      return s && s.textContent.trim().toLowerCase() === caption.toLowerCase();
    });
    if (!l) throw new Error("field not found: " + caption);
    return l.querySelector("input,select,textarea");
  };
  // v50: a deal's tools are tabs in the header (.ptabs); portfolio views stay in the rail (.sidebar)
  const nav = (re) => {
    for (const sel of [".ptabs", ".sidebar"]) {
      const root = doc.querySelector(sel);
      if (!root) continue;
      const b = [...root.querySelectorAll("button")].find((x) => (re instanceof RegExp ? re.test(x.textContent) : x.textContent.includes(re)));
      if (b) return b;
    }
    throw new Error("nav button not found: " + re);
  };
  // v95: inside a deal the rail is the deal's menu; a dashboard is one step back (its first item)
  const dash = async (re) => {
    const b = doc.querySelector(".sidebar .sb-back");
    if (b) await click(b);
    await click(nav(re));
  };
  // v95: a stage's details open from the stage bar on the Overview
  const stagePanel = async (label) => {
    const ov = [...doc.querySelectorAll(".sidebar [data-pnav='overview'], .ptabs .ptab")].find((x) => (x.dataset && x.dataset.pnav === "overview") || /^Overview$/.test(x.textContent.trim()));
    if (ov && !doc.querySelector(".ovs")) await click(ov);
    const st = [...doc.querySelectorAll(".ovs-st")].find((x) => x.querySelector("b") && x.querySelector("b").textContent === label);
    if (!st) throw new Error("stage not on the bar: " + label);
    await click(st);
    return doc.querySelector(".stp");
  };
  // v155: a deal saves itself, and Save deal shows only when it can't. Ctrl+S saves at any time.
  const saveKey = async () => {
    win.dispatchEvent(new win.KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }));
    await settle();
  };
  const modal = () => {
    const ms = [...doc.querySelectorAll("div")].filter((d) => d.style.position === "fixed" && d.style.zIndex === "300");
    return ms[ms.length - 1] || null;
  };
  await settle(10);
  return { dom, win, doc, errors, anthropicCalls, geoCalls, gis, settle, sleep, text, btn, click, setVal, field, modal, nav, dash, stagePanel, saveKey };
}
module.exports = { boot, makeDrive, GEO_FIXTURE };
