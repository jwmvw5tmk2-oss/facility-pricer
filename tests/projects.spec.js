// «مشاريعي»: save, list, open, rename, delete and compare, through the real sign-in path.
// The database is never contacted: every call to the server is answered by an in-memory fake below.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const cfg = require("./fake-config.js");

const SB = /^https:\/\/[a-z0-9]+\.supabase\.co\//;
const num = s => Number(String(s || "").replace(/[^\d.]/g, "")) || 0;

async function start(page, { en = false, enabled = true } = {}) {
  const errors = [], calls = [];
  const db = { seq: 0, rows: [], log: [], review: [] };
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
    if (fn === "list_my_projects") return ok(db.rows.slice().reverse().map(p => ({ id: p.id, name: p.name, type: p.totals.type, typeEn: p.totals.typeEn, unit: p.totals.unit, units: p.totals.units, area: p.totals.area, total: p.totals.total, actual: p.totals.actual, note: p.totals.note, sector: p.totals.sector || "health", status: p.status || "draft", reviewer: p.reviewer ? "مراجع تجريبي" : null, approver: p.approver ? "معتمد تجريبي" : null, version: p.version || 1, created_at: p.at, updated_at: p.at })));
    if (fn === "save_my_project") {
      if (!body.p_name || body.p_name.length > 120) return fail(400, "bad_name", "22023");
      if (body.p_totals && body.p_totals.note != null && (typeof body.p_totals.note !== "string" || body.p_totals.note.length > 500)) return fail(400, "bad_note", "22023");
      if (body.p_id == null) { const p = { id: ++db.seq, name: body.p_name, inputs: body.p_inputs, totals: body.p_totals, at: new Date().toISOString() }; db.rows.push(p); return ok({ id: p.id }); }
      const p = find(body.p_id); if (!p) return fail(400, "not_found", "P0002");
      if ((p.status || "draft") !== "draft") return fail(400, "locked", "P0001");
      db.log.push({ id: p.id, action: "save", changes: body.p_changes });
      Object.assign(p, { name: body.p_name, inputs: body.p_inputs, totals: body.p_totals }); return ok({ id: p.id });
    }
    if (fn === "set_my_project_actual") { const p = find(body.p_id); if (!p) return fail(400, "not_found", "P0002"); if (body.p_actual == null) delete p.totals.actual; else p.totals.actual = body.p_actual; return ok({ id: p.id }); }
    if (fn === "get_my_project") { const p = find(body.p_id); return p ? ok({ id: p.id, name: p.name, inputs: p.inputs, totals: p.totals }) : fail(400, "not_found", "P0002"); }
    if (fn === "rename_my_project") { const p = find(body.p_id); if (!p) return fail(400, "not_found", "P0002"); p.name = body.p_name; return ok({ id: p.id }); }
    if (fn === "delete_my_project") { const i = db.rows.findIndex(x => x.id === body.p_id); if (i < 0) return fail(400, "not_found", "P0002"); db.rows.splice(i, 1); return r.fulfill({ status: 204, body: "" }); }
    if (fn === "list_app_people") return ok([{ email: "r@example.com", name: "مراجع تجريبي", admin: false }, { email: "a@example.com", name: "معتمد تجريبي", admin: true }]);
    if (fn === "submit_my_project") { const p = find(body.p_id); if (!p) return fail(400, "not_found", "P0002"); if (body.p_reviewer === body.p_approver) return fail(400, "bad_people", "22023");
      Object.assign(p, { status: "review", reviewer: body.p_reviewer, approver: body.p_approver }); db.log.push({ id: p.id, action: "submit" }); return ok({ id: p.id }); }
    if (fn === "withdraw_my_project") { const p = find(body.p_id); p.status = "draft"; db.log.push({ id: p.id, action: "withdraw" }); return ok({ id: p.id }); }
    if (fn === "list_review_projects") return ok(db.review);
    if (fn === "get_review_project") return ok({ id: body.p_id, name: "مشروع زميل", owner: "زميل", inputs: db.rows.length ? db.rows[0].inputs : null, totals: db.rows.length ? db.rows[0].totals : {} });
    if (fn === "decide_project") { const p = db.review.find(x => x.id === body.p_id); if (!body.p_ok && !body.p_note) return fail(400, "need_note", "22023"); p.status = body.p_ok ? (p.role === "approve" ? "approved" : "approval") : "draft"; p.role = "seen"; db.log.push({ id: p.id, action: body.p_ok ? "ok" : "back", note: body.p_note }); return ok({ id: p.id }); }
    if (fn === "get_project_log") return ok(db.log.filter(l => l.id === body.p_id).map(l => ({ at: new Date().toISOString(), by: "مستخدم تجريبي", action: l.action, note: l.note || null, detail: l.changes ? { changes: l.changes } : {} })));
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
  // the sector page opens first after sign-in; health facilities opens the app
  await expect(page.locator("#hub")).toBeVisible();
  await page.click("[data-hub-go]");
  await expect(page.locator("#hub")).toBeHidden();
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

// helpers for the 2.34 features
const saveAs = async (page, name, note) => {
  await page.click("#t-prj");
  await page.fill("#prj-name", name);
  await page.fill("#prj-note", note || "");
  await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr", { hasText: name }).first()).toBeVisible();
};
const rowNames = page => page.locator("#prj-rows td.pn").evaluateAll(tds => tds.map(td => td.firstChild ? td.firstChild.nodeValue : ""));

test("duplicate, note, search, sort and filter by facility type", async ({ page }) => {
  const { errors, db } = await start(page);
  await setUnits(page, 100);
  await saveAs(page, "مستشفى ألف", "الخيار الأساسي");
  await page.click("#t-calc"); await page.selectOption("#in-type", { label: "وحدة صحية" }); await setUnits(page, 3);
  await saveAs(page, "وحدة باء");
  await page.click("#t-calc"); await page.selectOption("#in-type", { label: "مستشفى عام" }); await setUnits(page, 300);
  await saveAs(page, "مستشفى جيم كبير", "بديل بأسرة أكثر");
  await expect(page.locator("#prj-rows tr")).toHaveCount(3);
  // the note is kept in the same record and shown under the name
  expect(db.rows.find(r => r.name === "مستشفى ألف").totals.note).toBe("الخيار الأساسي");
  await expect(page.locator("#prj-rows tr", { hasText: "مستشفى ألف" })).toContainText("الخيار الأساسي");
  // a note over the limit is refused before reaching the server
  await page.locator("#prj-note").evaluate(el => { el.removeAttribute("maxlength"); el.value = "س".repeat(600); });
  await page.fill("#prj-name", "طويل");
  await page.click("#prj-save");
  await expect(page.locator("#prj-st")).toHaveText("الملاحظة لا تزيد على 500 حرف.");
  expect(db.rows.length).toBe(3);
  await page.fill("#prj-note", "");
  // duplicate under a new name: same inputs and note, new record, original unchanged
  page.__promptValue = "مستشفى ألف بديل";
  await page.locator("#prj-rows tr", { hasText: "مستشفى ألف" }).locator("button[data-pa=dup]").click();
  await expect(page.locator("#prj-st")).toContainText("تم حفظ نسخة من المشروع");
  await expect(page.locator("#prj-rows tr")).toHaveCount(4);
  const src = db.rows.find(r => r.name === "مستشفى ألف"), cp = db.rows.find(r => r.name === "مستشفى ألف بديل");
  expect(cp.id).not.toBe(src.id);
  expect(cp.inputs).toEqual(src.inputs);
  expect(cp.totals).toEqual(src.totals);
  // search by name and by note (Arabic letter forms folded)
  await page.fill("#prj-q", "الف");
  await expect(page.locator("#prj-rows tr")).toHaveCount(2);
  await expect(page.locator("#prj-count")).toHaveText("المعروض 2 من 4");
  await page.fill("#prj-q", "بأسرة أكثر");
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  await expect(page.locator("#prj-rows")).toContainText("مستشفى جيم كبير");
  await page.fill("#prj-q", "لا يوجد");
  await expect(page.locator("#prj-rows")).toContainText("لا توجد مشاريع مطابقة");
  await page.fill("#prj-q", "");
  await expect(page.locator("#prj-count")).toHaveText("عدد المشاريع: 4");
  // sort
  await page.selectOption("#prj-sort", "hi");
  let totals = (await page.locator("#prj-rows tr").evaluateAll(trs => trs.map(tr => tr.children[5].textContent))).map(num);
  expect(totals).toEqual([...totals].sort((x, y) => y - x));
  await page.selectOption("#prj-sort", "lo");
  totals = (await page.locator("#prj-rows tr").evaluateAll(trs => trs.map(tr => tr.children[5].textContent))).map(num);
  expect(totals).toEqual([...totals].sort((x, y) => x - y));
  await page.selectOption("#prj-sort", "name");
  const names = await rowNames(page);
  expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y, "ar", { numeric: true, sensitivity: "base" })));
  await page.selectOption("#prj-sort", "old");
  expect((await rowNames(page))[0]).toBe("مستشفى ألف");
  await page.selectOption("#prj-sort", "new");
  expect((await rowNames(page))[0]).toBe("مستشفى ألف بديل");
  // filter by facility type
  await page.selectOption("#prj-type", "وحدة صحية");
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  await expect(page.locator("#prj-rows")).toContainText("وحدة باء");
  await page.selectOption("#prj-type", "");
  await expect(page.locator("#prj-rows tr")).toHaveCount(4);
  // the selection for comparison survives a filter
  await page.locator("#prj-rows tr", { hasText: "وحدة باء" }).locator("input[type=checkbox]").check();
  await page.selectOption("#prj-type", "مستشفى عام");
  await page.locator("#prj-rows tr", { hasText: "مستشفى جيم كبير" }).locator("input[type=checkbox]").check();
  await expect(page.locator("#prj-cmp-btn")).toBeEnabled();
  await page.click("#prj-cmp-btn");
  await expect(page.locator("#prj-cmp-t")).toContainText("وحدة باء");
  await expect(page.locator("#prj-cmp-t")).toContainText("بديل بأسرة أكثر");
  // a note opens back into the form
  await page.selectOption("#prj-type", "");
  await page.locator("#prj-rows tr", { hasText: "مستشفى جيم كبير" }).locator("button[data-pa=open]").click();
  await page.click("#t-prj");
  await expect(page.locator("#prj-note")).toHaveValue("بديل بأسرة أكثر");
  expect(errors).toEqual([]);
});

test("comparison exports to Excel and to a print page from the browser only", async ({ page }) => {
  const { errors, calls } = await start(page);
  await setUnits(page, 120);
  await saveAs(page, "خيار أول", "ملاحظة الخيار الأول");
  await page.click("#t-calc"); await setUnits(page, 180);
  await saveAs(page, "خيار ثان");
  const boxes = page.locator("#prj-rows input[type=checkbox]");
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await page.click("#prj-cmp-btn");
  await expect(page.locator("#prj-cmp")).toBeVisible();
  const before = calls.length;
  // Excel
  // headless Chromium reports Arabic download names as "download", so the name is read from the link itself
  await page.evaluate(() => { const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__dlName = this.download; return c.call(this); }; });
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#prj-xl")]);
  const dlName = await page.evaluate(() => window.__dlName);
  expect(dlName).toMatch(/\.xlsx$/);
  expect(dlName).toContain("خيار ثان");
  const raw = fs.readFileSync(await dl.path());
  expect(raw.slice(0, 2).toString()).toBe("PK");
  const xml = raw.toString("utf8");   // the workbook is stored without compression
  expect(xml).toContain('rightToLeft="1"');
  for (const c of ["FF225453", "FF257973", "FFC79B57"]) expect(xml).toContain(c);
  for (const t of ["مقارنة مشروعين", "خيار أول", "خيار ثان", "ملاحظة الخيار الأول", "المدخلات الرئيسية", "بنود التكلفة (ر.س)", "نسبة الفرق", "مطابق"]) expect(xml).toContain(t);
  // units 180 (newest, first column) against 120: difference -60 and -33.3%
  const sheet = xml.slice(xml.indexOf("<worksheet"), xml.indexOf("</worksheet>"));
  const unitsRow = sheet.split("<row ").find(r => r.includes("عدد الوحدات"));
  expect(unitsRow).toMatch(/<v>180<\/v>.*<v>120<\/v>.*<v>-60<\/v>.*<v>-0\.333/);
  await expect(page.locator("#prj-st")).toHaveText("تم حفظ ملف Excel للمقارنة.");
  // print page
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; window.__printCls = document.body.classList.contains("prj-printing"); }; });
  await page.click("#prj-pdf");
  await expect.poll(() => page.evaluate(() => [window.__printed, window.__printCls])).toEqual([1, true]);
  const pp = page.locator("#prj-print");
  await expect(pp).toContainText("خيار أول");
  await expect(pp).toContainText("ملاحظة الخيار الأول");
  await expect(pp.locator("tr.grp")).toHaveCount(2);
  await page.evaluate(() => document.body.classList.add("prj-printing"));
  await page.emulateMedia({ media: "print" });
  await expect(pp).toBeVisible();
  await expect(page.locator(".app")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => document.body.classList.remove("prj-printing"));
  await expect(pp).toBeHidden();
  // exporting and printing made no server call
  expect(calls.length).toBe(before);
  expect(errors).toEqual([]);
});

test("English comparison export keeps project names as typed", async ({ page }) => {
  const { errors } = await start(page, { en: true });
  await page.click("#t-prj");
  await page.fill("#prj-name", "مستشفى عام A"); await page.click("#prj-save");
  await page.click("#t-calc"); await setUnits(page, 220); await page.click("#t-prj");
  await page.fill("#prj-name", "Option B"); await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr")).toHaveCount(2);
  const boxes = page.locator("#prj-rows input[type=checkbox]");
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await page.click("#prj-cmp-btn");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#prj-xl")]);
  const xml = fs.readFileSync(await dl.path()).toString("utf8");
  expect(xml).toContain("مستشفى عام A");
  expect(xml).toContain("Main inputs");
  expect(xml).not.toContain('rightToLeft="1"');
  // new controls are translated
  await expect(page.locator("#prj-sort option").first()).toHaveText("Most recently modified");
  await expect(page.locator("#prj-xl")).toHaveText("Download comparison (Excel)");
  await expect(page.locator("#prj-rows button[data-pa=dup]").first()).toHaveText("Duplicate");
  await expect(page.locator("#prj-note")).toHaveAttribute("placeholder", /^Example/);
  // the print page is translated before printing
  await page.evaluate(() => { window.print = () => { window.__printTxt = document.getElementById("prj-print").innerText; }; });
  await page.click("#prj-pdf");
  await expect.poll(() => page.evaluate(() => window.__printTxt || "")).toContain("Main inputs");
  const ptxt = await page.evaluate(() => window.__printTxt.replace(/مستشفى عام A/g, ""));
  expect(/[\u0600-\u06FF]/.test(ptxt)).toBe(false);
  expect(errors).toEqual([]);
});

test("the awarded price of a saved project measures the estimate error", async ({ page }) => {
  const { errors, db } = await start(page);
  await page.click("#t-prj");
  await page.fill("#prj-name", "مشروع مرسى");
  await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  const est = num(await page.locator("#prj-rows tr").first().locator("td").nth(5).textContent());
  page.__promptValue = String(Math.round(est / 1.1));
  await page.click('#prj-rows [data-pa="act"]');
  await expect(page.locator("#prj-st")).toHaveText("تم حفظ السعر الفعلي.");
  await expect(page.locator("#prj-rows tr").first().locator("td").nth(6)).toContainText("خطأ التقدير +10%");
  await expect(page.locator("#prj-acc")).toContainText("متوسط الخطأ 10%");
  // saving the project again keeps the awarded price
  await page.click("#prj-upd");
  expect(db.rows[0].totals.actual).toBe(Math.round(est / 1.1));
  // the validation card in the calculator shows the measured accuracy
  await page.click("#t-calc");
  await page.locator("#vchk summary").click();
  await expect(page.locator("#vchk")).toContainText("1 مشاريع، متوسط الخطأ 10%");
  expect(errors).toEqual([]);
});

test("schools keep their own saved projects, apart from health and colleges", async ({ page }) => {
  const { errors, db } = await start(page);
  // a health project first
  await page.click("#t-prj");
  await page.fill("#prj-name", "مستشفى تجريبي");
  await page.click("#prj-form button[type=submit]");
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  // the schools sector saves its own project
  await page.evaluate(() => window.__hubShow({}));
  await page.click('[data-sec="schools"]'); await page.click("[data-hub-go]");
  await expect(page.locator("#edu")).toBeVisible();
  await page.click('[data-etab="prj"]');
  await expect(page.locator("#edu-prj-name")).not.toHaveValue("");
  await page.fill("#edu-prj-name", "مدرسة تجريبية");
  await page.click("#edu-prj-new");
  await expect(page.locator("#edu-prj-st")).toHaveText("تم حفظ المشروع.");
  await expect(page.locator("#edu-prj-rows tr")).toHaveCount(1);
  await expect(page.locator("#edu-prj-rows")).toContainText("مدرسة تجريبية");
  await expect(page.locator("#edu-prj-rows")).not.toContainText("مستشفى تجريبي");
  expect(db.rows.find(r => r.name === "مدرسة تجريبية").totals.sector).toBe("school");
  // change the classrooms, then open the saved project: the inputs come back
  await page.click('[data-etab="calc"]');
  await page.fill('#edu-form [data-k="classes"]', "12"); await page.locator('#edu-form [data-k="classes"]').dispatchEvent("change");
  await expect(page.locator("#edu-desc")).toContainText("12 فصلا");
  await page.click('[data-etab="prj"]');
  await page.click('#edu-prj-rows [data-pj="open"]');
  await expect(page.locator("#edu-p-calc")).toBeVisible();
  await expect(page.locator("#edu-desc")).toContainText("24 فصلا");
  // colleges see none of it, and the health list stays health only
  await page.click("[data-edu-back]");
  await page.click('[data-sec="colleges"]'); await page.click("[data-hub-go]");
  await page.click('[data-etab="prj"]');
  await expect(page.locator("#edu-prj-rows")).toContainText("لا توجد مشاريع محفوظة بعد");
  expect(errors).toEqual([]);
});

test("governance: send for review locks the project, withdraw unlocks it, the log lists changed lines, and a reviewer decides", async ({ page }) => {
  const { errors, calls, db } = await start(page);
  db.review.push({ id: 900, name: "مشروع زميل", owner: "زميل", type: "مستشفى عام", total: 1000000, status: "review", role: "review", sector: "health", version: 1 });
  await setUnits(page, 120);
  await page.click("#t-prj");
  await page.fill("#prj-name", "مشروع حوكمة"); await page.click("#prj-save");
  await expect(page.locator("#prj-rows tr")).toHaveCount(1);
  // a change saved on the draft goes into the log with its old and new value
  await page.click("#t-calc"); await setUnits(page, 140); await page.click("#t-prj");
  await page.click("#prj-upd");
  await expect(page.locator("#prj-st")).toHaveText("تم حفظ التعديلات على المشروع.");
  expect(db.log[0].changes.some(c => c.p === "units" && c.a === 120 && c.b === 140)).toBe(true);
  // send for review
  await page.click('#prj-rows button[data-pa="send"]');
  await expect(page.locator("#prj-send")).toBeVisible();
  await page.selectOption("#prj-rv", "r@example.com"); await page.selectOption("#prj-ap", "a@example.com");
  await page.click("#prj-send-go");
  await expect(page.locator("#prj-rows .prj-badge")).toHaveText("عند المراجع");
  await expect(page.locator('#prj-rows button[data-pa="del"]')).toHaveCount(0);
  // a locked project offers no save over it
  await expect(page.locator("#prj-upd")).toBeHidden();
  // withdraw returns it to a draft
  await page.click('#prj-rows button[data-pa="wd"]');
  await expect(page.locator("#prj-rows .prj-badge")).toHaveText("مسودة");
  // the log
  await page.click('#prj-rows button[data-pa="log"]');
  await expect(page.locator("#prj-log")).toBeVisible();
  await expect(page.locator("#prj-log-rows")).toContainText("عدد الوحدات");
  await expect(page.locator("#prj-log-rows")).toContainText("إرسال للمراجعة");
  // the reviewer's list and decision
  await expect(page.locator("#prj-rev")).toBeVisible();
  await expect(page.locator("#prj-rev-rows")).toContainText("مشروع زميل");
  await page.click('#prj-rev-rows button[data-pr="ok"]');
  await expect(page.locator("#prj-st")).toHaveText("انتهت المراجعة وأرسل المشروع للمعتمد.");
  expect(calls.find(c => c.fn === "decide_project").body).toEqual({ p_id: 900, p_ok: true, p_note: "" });
  await expect(page.locator("#prj-rev-rows .prj-badge")).toHaveText("عند المعتمد");
  expect(errors).toEqual([]);
});
