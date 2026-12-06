// v94: stay signed in to Google. The first sign-in on a device goes through Google's own page with a lasting
// permission, traded at Kappa's sign-in service (n8n); from then on the service renews the token: no window, no
// click, also after a reload or a day away. Sign out on this device. Until the service is set up, sign-in works as
// before (Google's hour-long window).
const { boot, makeDrive } = require("./harness");
const assert = (c, msg) => {
  if (!c) throw new Error("ASSERT: " + msg);
  console.log("  ✓ " + msg);
};
const txn = () => {
  const b = {};
  ["escrow", "recording", "realtor", "transfer", "warranty", "staging", "marketing", "misc"].forEach((k) => (b[k] = { on: false, val: 0 }));
  return b;
};
const deal = {
  address: "100 Alpha St, Cleveland, OH 44102", sqft: 1200, holdMonths: 4, arv: 200000, yearBuilt: 1950, purchase: 100000,
  repairs: [], useRepairBuilder: false, manualRepair: 30000, loanOnPurchasePct: 0.8, loanOnRehabPct: 1, intRatePurchase: 0.12, intRateRehab: 0.16,
  points: 0, investorAmount: 0, investorAuto: true, investorRate: 0.09, taxAnnual: 0, insuranceMonthly: 120,
  utilitiesMonthly: 150, lawnMonthly: 0, miscMonthly: 0, buyTxn: txn(), sellTxn: txn(), actuals: [], stage: "analyzing", mgmt: {},
};
const SETTINGS = { clientId: "c", folderId: "f" };
const rows = (t) => t.doc.querySelectorAll("tr.dt-row").length;
const LS = (t, k) => JSON.parse(t.win.localStorage.getItem(k) || "null");

// the service: who asked what
const service = () => {
  const S = { calls: [], ready: true, sessions: {}, n: 0, withdrawn: false };
  S.handle = async (b) => {
    S.calls.push(b);
    if (b.action === "health") return S.ready ? { ok: true } : { ok: false, error: "google_invalid_client" };
    if (b.action === "exchange") {
      if (b.code !== "c0de") return { ok: false, error: "google_invalid_grant" };
      S.sessions[b.session] = "arie@kappainv.com";
      return { ok: true, access_token: "st" + ++S.n, expires_in: 3599, email: "arie@kappainv.com" };
    }
    if (b.action === "refresh") {
      if (S.withdrawn || !S.sessions[b.session]) return { ok: false, error: "signin_required" };
      return { ok: true, access_token: "st" + ++S.n, expires_in: 3599, email: S.sessions[b.session] };
    }
    if (b.action === "signout") {
      delete S.sessions[b.session];
      return { ok: true };
    }
    return { ok: false, error: "bad_action" };
  };
  return S;
};
// a Google sign-in window: oauth.html answers with the code for the state it was opened with
const googlePage = () => {
  const W = { opened: [] };
  W.open = (url) => {
    W.opened.push(url);
    return { closed: false, close() {} };
  };
  W.answer = (t, code, error) => {
    const state = new URL(W.opened[W.opened.length - 1]).searchParams.get("state");
    t.win.localStorage.setItem("kappa_oauth_result", JSON.stringify({ code: code || "", state, error: error || "", t: Date.now() }));
  };
  return W;
};

(async () => {
  const drive = makeDrive();
  drive.add("100 Alpha St, Cleveland, OH 44102.json", deal);

  console.log("1. The first sign-in on a device: Google's page, once");
  const S = service();
  const W = googlePage();
  const t = await boot({ drive, settings: SETTINGS, stay: S.handle, open: W.open });
  await t.sleep(20);
  await t.settle(6);
  assert(S.calls.some((c) => c.action === "health"), "on load, the app asks whether the sign-in service is set up");
  await t.click(t.btn("Connect Google", t.doc.querySelector(".pf-empty")));
  assert(W.opened.length === 1 && t.gis.requests === 0, "one window: Google's own sign-in page (not the hour-long one)");
  const u = new URL(W.opened[0]);
  assert(
    u.origin + u.pathname === "https://accounts.google.com/o/oauth2/v2/auth" &&
      u.searchParams.get("access_type") === "offline" &&
      u.searchParams.get("prompt") === "consent" &&
      u.searchParams.get("redirect_uri") === "https://ariebitton-sys.github.io/deal-breaker/oauth.html" &&
      u.searchParams.get("client_id") === "c" &&
      /auth\/drive/.test(u.searchParams.get("scope")) &&
      /openid/.test(u.searchParams.get("scope")) &&
      u.searchParams.get("state").length >= 20,
    "it asks for a lasting permission, back to oauth.html, with a random state",
  );
  W.answer(t, "c0de");
  await t.sleep(700);
  await t.settle(10);
  const ex = S.calls.find((c) => c.action === "exchange");
  const stay = LS(t, "kappa_google_stay");
  assert(ex && ex.code === "c0de" && /^[A-Za-z0-9_-]{43}$/.test(ex.session), "the code is traded at the service, with a random session key for this device");
  assert(stay && stay.key === ex.session && stay.email === "arie@kappainv.com" && LS(t, "kappa_google_token").token === "st1", "the device keeps the session key and the token");
  assert(rows(t) === 1 && drive.calls.some((c) => c.auth === "Bearer st1"), "connected: the deals load with it");
  assert(!t.win.localStorage.getItem("kappa_oauth_result"), "the code isn't left behind");

  console.log("2. A day later: a new page load signs in by itself");
  const t2 = await boot({
    drive,
    settings: SETTINGS,
    stay: S.handle,
    open: W.open,
    localStorageInit: { kappa_google_stay: JSON.stringify(stay), kappa_user_email: "arie@kappainv.com", kappa_google_token: JSON.stringify({ token: "st1", exp: Date.now() - 1000, cid: "c" }) },
  });
  await t2.sleep(40);
  await t2.settle(12);
  assert(rows(t2) === 1 && W.opened.length === 1 && t2.gis.requests === 0, "the deals are there: no window, no click");
  assert(LS(t2, "kappa_google_token").token === "st2" && drive.calls.some((c) => c.auth === "Bearer st2"), "a new token from the service");

  console.log("3. Near the end of the hour: renewed in the background");
  const t3 = await boot({
    drive,
    settings: SETTINGS,
    stay: S.handle,
    open: W.open,
    localStorageInit: { kappa_google_stay: JSON.stringify(stay), kappa_user_email: "arie@kappainv.com", kappa_google_token: JSON.stringify({ token: "st2", exp: Date.now() + 3 * 60 * 1000, cid: "c" }) },
  });
  await t3.sleep(20);
  await t3.settle(8);
  const before = S.calls.filter((c) => c.action === "refresh").length;
  t3.doc.dispatchEvent(new t3.win.Event("visibilitychange"));
  await t3.sleep(20);
  await t3.settle(8);
  assert(S.calls.filter((c) => c.action === "refresh").length === before + 1 && LS(t3, "kappa_google_token").token === "st3" && LS(t3, "kappa_google_token").exp - Date.now() > 55 * 60 * 1000, "back on screen with 3 minutes left: a new hour, by itself");
  await t3.click(t3.doc.querySelector("tr.dt-row"));
  await t3.sleep(20);
  await t3.settle(8);
  assert(W.opened.length === 1 && t3.gis.requests === 0, "clicks never open a Google window");

  console.log("4. Drive says the token is no longer good: renewed and retried, no window");
  drive.rejected.add("revoked");
  const t3b = await boot({
    drive,
    settings: SETTINGS,
    stay: S.handle,
    open: W.open,
    localStorageInit: { kappa_google_stay: JSON.stringify(stay), kappa_user_email: "arie@kappainv.com", kappa_google_token: JSON.stringify({ token: "revoked", exp: Date.now() + 40 * 60 * 1000, cid: "c" }) },
  });
  await t3b.sleep(40);
  await t3b.settle(12);
  const tk = LS(t3b, "kappa_google_token").token;
  assert(/^st\d+$/.test(tk) && rows(t3b) === 1 && drive.calls.some((c) => c.auth === "Bearer " + tk) && W.opened.length === 1 && t3b.gis.requests === 0 && !t3b.errors.length, "a new token from the service, the deals loaded with it");

  console.log("5. Settings: this device stays signed in; sign out");
  await t3.click(t3.doc.querySelector('[aria-label="Settings"]') || t3.btn("Settings"));
  await t3.settle(4);
  const set = t3.doc.querySelector(".set-stay");
  assert(set && /Stays signed in to Google on this device as arie@kappainv\.com/.test(set.textContent), "Settings says so");
  await t3.click(t3.btn("Sign out on this device", set));
  await t3.sleep(20);
  await t3.settle(8);
  const so = S.calls.find((c) => c.action === "signout");
  assert(so && so.session === stay.key && !t3.win.localStorage.getItem("kappa_google_stay") && !t3.win.localStorage.getItem("kappa_google_token"), "the service forgets it; nothing is left on the device");
  assert(/Connect Google/.test(t3.doc.querySelector(".topbar").textContent) && /Signed out of Google on this device/.test(t3.text()), "signed out: Connect Google again");
  await t3.click(t3.doc.querySelector(".sidebar"));
  await t3.settle(4);
  assert(W.opened.length === 1 && t3.gis.requests === 0, "a click elsewhere after signing out doesn't sign in again by itself");

  console.log("6. The permission was withdrawn (removed in Google's account): sign in again, once");
  S.withdrawn = true;
  const t4 = await boot({
    drive,
    settings: SETTINGS,
    stay: S.handle,
    open: W.open,
    localStorageInit: { kappa_google_stay: JSON.stringify({ key: ex.session, email: "arie@kappainv.com" }), kappa_user_email: "arie@kappainv.com" },
  });
  await t4.sleep(30);
  await t4.settle(10);
  assert(!t4.win.localStorage.getItem("kappa_google_stay") && rows(t4) === 0 && W.opened.length === 1, "the device forgets the session; no window opens by itself");
  S.withdrawn = false;
  await t4.click(t4.btn("Connect Google", t4.doc.querySelector(".pf-empty")));
  assert(W.opened.length === 2 && new URL(W.opened[1]).searchParams.get("login_hint") === "arie@kappainv.com", "Connect: Google's page again, for the same account");
  W.answer(t4, "", "access_denied");
  await t4.sleep(700);
  await t4.settle(8);
  assert(/Sign-in cancelled/.test(t4.text()) && rows(t4) === 0, "cancelled on Google's page: says so");

  console.log("7. Until the service is set up: as before");
  const S2 = service();
  S2.ready = false;
  const W2 = googlePage();
  const t5 = await boot({ drive, settings: SETTINGS, stay: S2.handle, open: W2.open });
  await t5.sleep(20);
  await t5.settle(6);
  await t5.click(t5.btn("Connect Google", t5.doc.querySelector(".pf-empty")));
  await t5.sleep(30);
  await t5.settle(10);
  assert(t5.gis.requests === 1 && W2.opened.length === 0 && rows(t5) === 1 && !t5.win.localStorage.getItem("kappa_google_stay"), "Google's hour-long sign-in, as before");
  await t5.click(t5.doc.querySelector('[aria-label="Settings"]') || t5.btn("Settings"));
  await t5.settle(4);
  assert(!t5.doc.querySelector(".set-stay"), "Settings doesn't offer to stay signed in (the service isn't ready)");

  console.log("8. Connected the old way, the service ready: Stay signed in from Settings");
  const S3 = service();
  const W3 = googlePage();
  const t6 = await boot({ drive, settings: SETTINGS, stay: S3.handle, open: W3.open, localStorageInit: { kappa_google_token: JSON.stringify({ token: "tokX", exp: Date.now() + 40 * 60 * 1000, cid: "c" }), kappa_user_email: "arie@kappainv.com" } });
  await t6.sleep(30);
  await t6.settle(8);
  await t6.click(t6.doc.querySelector('[aria-label="Settings"]') || t6.btn("Settings"));
  await t6.settle(4);
  const set6 = t6.doc.querySelector(".set-stay");
  assert(set6 && /Signed in for an hour at a time/.test(set6.textContent), "Settings offers to stay signed in");
  await t6.click(t6.btn("Stay signed in", set6));
  assert(W3.opened.length === 1, "Google's page, once");
  W3.answer(t6, "c0de");
  await t6.sleep(700);
  await t6.settle(10);
  assert(LS(t6, "kappa_google_stay") && /This device stays signed in to Google/.test(t6.text()), "this device now stays signed in");

  const errs = [t, t2, t3, t3b, t4, t5, t6].flatMap((x) => x.errors);
  if (errs.length) throw new Error("page errors: " + errs.join(" | "));
  console.log("\nALL STAY-SIGNED-IN TESTS PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
