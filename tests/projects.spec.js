// «مشاريعي»: save, list, open, rename, delete and compare, through the real sign-in path.
// The database is never contacted: every call to the server is answered by an in-memory fake below.
const { test, expect } = require("@playwright/test");
const cfg = require("./fake-config.js");

const SB = /^https:\/\/[a-z0-9]+\.supabase\.co\//;
const num = s => Number(String(s || "").replace(/[^\d.]/g, "")) || 0;

async function start(page, { en = false, enabled = true } = {}) {
  const errors = [], calls = [];
  const db = { seq: 0, rows: [] };
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => d.type() === "prompt" ? d.accept(page.__promptValue || "") : d.accept());
  await page.route(url => !/^http:\/\/127\.0\.0\.1:8765\//.test(url.href) && !SB.test(url.href), r => r.abort());
  await page.route(SB, async r => {
    const u = new URL(r.request().url()), fn = u.pathname.split("/").pop();
    const body = r.request().postDataJSON() || {};
    calls.push({ fn, body, auth: r.request().headers()["authorization"] });
    const ok = j => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(j) });
    const fail = (status, message, code) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ message, code }) });
    if (fn === "get_config") return ok({ data: cfg, me: { role: "user", email: "t@example.com", name: "مستخدم تجريبي" }, meth: '<div class="card"><h2>المصادر</h2><ul><li>مصدر تجريبي</li></ul></div>' });
    if (fn === "list_ref_projects") return ok([]);
    if (!enabled && /my_project/.test(fn)) return fail(404, "Could not find the function", "PGRST202");
    const find = id => db.rows.find(x => x.id === id);
    if (fn === "list_my_projects") return ok(db.rows.slice().reverse().map(p => ({ id: p.id, name: p.name, type: p.totals.type, typeEn: p.totals.typeEn, unit: p.totals.unit, units: p.totals.units, area: p.totals.area, total: p.totals.total, created_at: p.at, updated_at: p.at })));
    if (fn === "save_my_project") {
      if (!body.p_name || body.p_name.length > 120) return fail(400, "bad_name", "22023");
      if (body.p_id == null) { const p = { id: ++db.seq, name: body.p_name, inputs: body.p_inputs, totals: body.p_totals, at: new Date().toISOString() }; db.rows.push(p); return ok({ id: p.id }); }
      const p = find(body.p_id); if (!p) return fail(400, "not_found", "P0002");
      Object.assign(p, { name: body.p_name, inputs: body.p_inputs, totals: body.p_totals }); return ok({ id: p.id });
    }
    if (fn === "get_my_project") { const p = find(body.p_id); return p ? ok({ id: p.id, name: p.name, inputs: p.inputs, totals: p.totals }) : fail(400, "not_found", "P0002"); }
    if (fn === "rename_my_project") { const p = find(body.p_id); if (!p) return fail(400, "not_found", "P0002"); p.name = body.p_name; return ok({ id: p.id }); }
    if (fn === "delete_my_project") { const i = db.rows.findIndex(x => x.id === body.p_id); if (i < 0) return fail(400, "not_found", "P0002"); db.rows.splice(i, 1); return r.fulfill({ status: 204, body: "" }); }
    return fail(404, "unknown", "PGRST202");
  });
  await page.addInitScript(lang => {
    try {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.clear(); localStorage.setItem("hcp-lang", lang);
      localStorage.setItem("hcp-auth-v1", JSON.stringify({ access: "fake-access", refresh: "fake-refresh", exp: Date.now() + 3600e3, email: "t@example.com" }));
    } catch (e) {}
  }, en ? "en" : "ar");
  await page.goto("/index.html");
  await expect(page.locator(".app")).toBeVisible();
  await expect(page.locator("#k-total")).not.toBeEmpty();
  return { errors, calls, db };
}
const setUnits = async (page, v) => { await page.fill("#in-units", String(v)); await page.locator("#in-units").dispatchEvent("input"); };

test("save, list, open, rename, compare and delete my projects", async ({ page }) => {
  const { errors, calls, db } = await start(page);
  await setUnits(page, 120);
  await page.click("#t-prj");
  await expect(page.locator("#p-prj")).toBeVisible();
  await expect(page.locator("#prj-rows")).toContainText("لا توجد مشاريع محفوظة بعد");
  // first project
  await page.fill("#prj-name", "مشروع أول");
  await page.click("#prj-save");
  await expect(page.locator("#prj-st")).toHaveText("تم حفظ المشروع.");
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  const t1 = num(await page.locator("#prj-rows tr").first().locator("td").nth(5).textContent());
  expect(t1).toBeGreaterThan(0);
  expect(db.rows[0].inputs.units).toBe(120);
  expect(db.rows[0].totals.lines.length).toBeGreaterThan(3);
  // second project with more units
  await page.click("#t-calc"); await setUnits(page, 250); await page.click("#t-prj");
  await page.fill("#prj-name", "مشروع ثان");
  await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr")).toHaveCount(2);
  await expect(page.locator("#prj-upd")).toBeVisible();
  // every call carries the signed-in token
  expect(calls.filter(c => /my_project/.test(c.fn)).every(c => c.auth === "Bearer fake-access")).toBe(true);
  // compare
  await expect(page.locator("#prj-cmp-btn")).toBeDisabled();
  const boxes = page.locator("#prj-rows input[type=checkbox]");
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await expect(page.locator("#prj-cmp-btn")).toBeEnabled();
  await page.click("#prj-cmp-btn");
  await expect(page.locator("#prj-cmp")).toBeVisible();
  const cmp = page.locator("#prj-cmp-t");
  await expect(cmp).toContainText("المدخلات الرئيسية");
  await expect(cmp).toContainText("بنود التكلفة");
  const unitsRow = cmp.locator("tr", { hasText: "عدد الوحدات" });
  await expect(unitsRow.locator("td").nth(3)).toHaveText("−130");   // first row is the newest project (250), second is 120
  // open the older project and check the calculator inputs come back
  await page.click("#t-calc"); await setUnits(page, 7); await page.click("#t-prj");
  await page.locator("#prj-rows tr", { hasText: "مشروع أول" }).locator("button[data-pa=open]").click();
  await expect(page.locator("#p-calc")).toBeVisible();
  await expect(page.locator("#in-units")).toHaveValue("120");
  await page.click("#t-prj");
  await expect(page.locator("#prj-cur")).toContainText("مشروع أول");
  // rename
  page.__promptValue = "مشروع أول معدل";
  await page.locator("#prj-rows tr", { hasText: "مشروع أول" }).locator("button[data-pa=ren]").click();
  await expect(page.locator("#prj-rows")).toContainText("مشروع أول معدل");
  // update the open project
  await page.click("#t-calc"); await setUnits(page, 140); await page.click("#t-prj");
  await page.click("#prj-upd");
  await expect(page.locator("#prj-st")).toHaveText("تم حفظ التعديلات على المشروع.");
  expect(db.rows.find(r => r.name === "مشروع أول معدل").inputs.units).toBe(140);
  // delete
  await page.locator("#prj-rows tr", { hasText: "مشروع ثان" }).locator("button[data-pa=del]").click();
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  expect(db.rows.length).toBe(1);
  // names are shown as text, never as markup
  await page.fill("#prj-name", "<img src=x onerror=alert(1)>");
  await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr")).toHaveCount(2);
  expect(await page.locator("#prj-rows img").count()).toBe(0);
  expect(errors).toEqual([]);
});

test("clear message when offline or when the server feature is missing", async ({ page, context }) => {
  const { errors } = await start(page, { enabled: false });
  await page.click("#t-prj");
  await expect(page.locator("#prj-off")).toBeVisible();
  await expect(page.locator("#prj-off")).toContainText("غير مفعلة في الخادم");
  await context.setOffline(true);
  await page.click("#prj-refresh");
  await expect(page.locator("#prj-off")).toContainText("لا يوجد اتصال بالإنترنت");
  await page.click("#prj-save");
  await expect(page.locator("#prj-st")).toContainText("لا يوجد اتصال بالإنترنت");
  // the calculator still works offline
  await page.click("#t-calc");
  await setUnits(page, 300);
  expect(num(await page.locator("#k-total").textContent())).toBeGreaterThan(0);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test("my projects screen has no Arabic left in English mode", async ({ page }) => {
  const { errors } = await start(page, { en: true });
  await page.click("#t-prj");
  await page.fill("#prj-name", "Test A"); await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  await page.click("#t-calc"); await setUnits(page, 220); await page.click("#t-prj");
  await page.fill("#prj-name", "Test B"); await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr")).toHaveCount(2);
  const boxes = page.locator("#prj-rows input[type=checkbox]");
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await page.click("#prj-cmp-btn");
  await expect(page.locator("#prj-cmp")).toBeVisible();
  const bad = await page.evaluate(() => {
    const out = [], root = document.getElementById("p-prj");
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest("[data-no-tr],[hidden]") || !el.offsetParent) continue;
      if (/[\u0600-\u06FF]/.test(n.nodeValue)) out.push(n.nodeValue.trim());
    }
    return out;
  });
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});
