// A project opened for review is another person's data: text placed in any of its fields is shown as text and never runs.
const { test, expect } = require("@playwright/test");
const cfg = require("./fake-config.js");
const SB = /^https:\/\/[a-z0-9]+\.supabase\.co\//;
const X = n => `"'></option><img src=x onerror="(window.__x=window.__x||[]).push('${n}')">`;
const ses = exp => ({ access: "a", refresh: "r1", exp, email: "t@example.com" });

async function serve(page, on) {
  await page.route(u => !/^http:\/\/127\.0\.0\.1:8765\//.test(u.href) && !SB.test(u.href), r => r.abort());
  await page.route(SB, r => {
    const fn = new URL(r.request().url()).pathname.split("/").pop(), j = (o, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
    const a = on(fn, r.request()); if (a) return j(a.body, a.status || 200);
    if (fn === "get_config") return j({ data: cfg, me: { role: "admin", email: "t@example.com", name: "مدير تجريبي" }, meth: "" });
    return j([]);
  });
}

test("text placed in the fields of a colleague's project never runs in the reviewer's page", async ({ page }) => {
  const errors = []; page.on("pageerror", e => errors.push(e.message)); page.on("dialog", d => d.accept());
  const T = cfg.types[3].en, k = "w:" + X("key");
  const inputs = { country: 0, type: 3, units: X("units"), pkg: 2, scope: 0, level: 1, loc: 0, area: X("area"), year: X("year"), addons: [0, 0, 0, 0], ops: X("ops"), opsYears: X("yrs"), opsAdj: X("adj"), opsWhy: X("why"), cls: 2,
    boq: { t: T, drv: { beds: X("drv") }, q: {}, p: {}, off: [], add: [] },
    cf: { t: T, meth: "avg", applied: {}, qh: [], qs: { [k]: { v: 5, d: X("d"), by: X("by") } }, offers: [{ id: X("offer"), by: X("bidder"), ref: X("ref"), at: "2026-12-01", valid: 90, p: { [k]: 5 }, b: {} }] } };
  const row = { id: 7, name: X("name"), owner: X("owner"), type: X("type"), total: 5, status: "review", role: "review" };
  await serve(page, fn => fn === "list_review_projects" ? { body: [row] } : fn === "get_review_project" ? { body: { id: 7, name: X("name"), owner: X("owner"), inputs, totals: { typeEn: T } } } : null);
  // the content policy is taken out here, so the page itself is checked and not only the policy behind it
  await page.route(/127\.0\.0\.1:8765\/index\.html/, async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, "") }); });
  await page.addInitScript(s => { localStorage.setItem("hcp-lang", "ar"); sessionStorage.setItem("hcp-sector", "health"); localStorage.setItem("hcp-auth-v1", JSON.stringify(s)); }, ses(Date.now() + 36e5));
  await page.goto("/index.html"); await expect(page.locator("#k-total")).not.toBeEmpty();
  await page.click("#t-prj"); await page.click('#prj-rev-rows [data-pr="view"]');
  await expect(page.locator("#p-calc")).toBeVisible();
  for (const t of ["dash", "boq", "wk", "out", "ops", "prj", "calc"]) { await page.evaluate(id => document.getElementById("t-" + id).click(), t); await page.waitForTimeout(150); }
  expect(await page.evaluate(() => window.__x || [])).toEqual([]);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("hcp-yemen-inputs-v1")));
  expect([typeof kept.units, typeof kept.year, typeof kept.opsYears, kept.area, kept.year]).toEqual(["number", "number", "number", "", 2026]);
  expect(errors).toEqual([]);
});

test("the content policy blocks inline handlers, and no page element relies on one", async ({ page }) => {
  await serve(page, () => null);
  await page.goto("/index.html");
  const r = await page.evaluate(async () => { const d = document.createElement("div"); d.innerHTML = '<img src="x" onerror="window.__h=1">'; document.body.appendChild(d); await new Promise(z => setTimeout(z, 300));
    return { ran: !!window.__h, on: [...document.querySelectorAll("*")].filter(e => !d.contains(e) && [...e.attributes].some(a => /^on/.test(a.name))).length }; });
  expect(r).toEqual({ ran: false, on: 0 });
});

test("two open tabs share one renewed session, and a busy server never clears the work on the device", async ({ page }) => {
  let used = [], busy = false;
  await serve(page, (fn, q) => {
    if (fn === "token") { const t = q.postDataJSON().refresh_token; used.push(t); return used.filter(x => x === t).length > 1 ? { status: 400, body: { error_code: "refresh_token_already_used" } } : { body: { access_token: "a2", refresh_token: "r" + (used.length + 1), expires_in: 3600, user: { email: "t@example.com" } } }; }
    if (fn === "check_access") return busy ? { status: 429, body: { message: "busy" } } : { body: true };
    return null; });
  await page.addInitScript(s => { if (localStorage.getItem("hcp-auth-v1")) return; localStorage.setItem("hcp-lang", "ar"); sessionStorage.setItem("hcp-sector", "health"); localStorage.setItem("hcp-auth-v1", JSON.stringify(s)); }, ses(Date.now() + 36e5));
  await page.goto("/index.html"); await expect(page.locator("#k-total")).not.toBeEmpty();
  // the other tab renewed the session while this one was idle; this tab's token has expired since
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("hcp-auth-v1")), n = Date.now; localStorage.setItem("hcp-auth-v1", JSON.stringify(Object.assign(s, { access: "other", refresh: "r9", exp: n() + 72e5 }))); Date.now = () => n() + 37e5; });
  await page.evaluate(() => window.__rpc("list_my_projects"));
  expect(used).toEqual([]);
  // several calls at once renew it once
  await page.evaluate(() => { const n = Date.now; Date.now = () => n() + 72e5; });
  await page.evaluate(() => Promise.all([1, 2, 3].map(() => window.__rpc("list_my_projects"))));
  expect(used).toEqual(["r9"]);
  busy = true; await page.evaluate(() => { localStorage.setItem("hcp-edu-v1-school", "{}"); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => [!!localStorage.getItem("hcp-auth-v1"), !!localStorage.getItem("hcp-edu-v1-school"), document.querySelector(".app").hidden])).toEqual([true, true, false]);
});
