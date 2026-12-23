// Roads "my projects": save, reopen with rates and sources, update, rename and delete, against an in-memory server.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");

async function start(page, opts) {
  const errors = await openApp(page, opts);
  page.on("dialog", d => d.type() === "prompt" ? d.accept("اسم جديد") : d.accept());
  await page.evaluate(() => {
    const db = window.__db = { rows: [{ id: 90, name: "مدرسة", inputs: { kind: "school" }, totals: { sector: "school" } }], seq: 0, saves: [] };
    window.__rpc = async (fn, a) => { const f = id => db.rows.find(x => x.id === id);
      if (window.__down) throw Object.assign(new Error("net"), { code: "x" });
      if (fn === "list_my_projects") return db.rows.map(p => ({ id: p.id, name: p.name, ...p.totals, status: "draft", updated_at: new Date().toISOString() }));
      if (fn === "save_my_project") { db.saves.push(JSON.parse(JSON.stringify(a))); if (a.p_id == null) { const p = { id: ++db.seq, name: a.p_name, inputs: a.p_inputs, totals: a.p_totals }; db.rows.push(p); return { id: p.id }; } const p = f(a.p_id); Object.assign(p, { name: a.p_name, inputs: a.p_inputs, totals: a.p_totals }); return { id: p.id }; }
      if (fn === "get_my_project") { const p = f(a.p_id); return JSON.parse(JSON.stringify({ id: p.id, name: p.name, inputs: p.inputs, totals: p.totals })); }
      if (fn === "rename_my_project") { f(a.p_id).name = a.p_name; return { id: a.p_id }; }
      if (fn === "delete_my_project") { db.rows = db.rows.filter(x => x.id !== a.p_id); return null; }
      throw new Error("unexpected " + fn); };
    window.__roadsOpen();
  });
  return errors;
}
const tab = async (page, t) => { await page.click(`#roads [data-rtab="${t}"]`); if (t === "boq" && await page.locator("#rd-bq input").count() === 0) await page.click("#rd-edit"); };

test("a road estimate is saved with its rates and sources, reopened, updated, renamed and deleted", async ({ page }) => {
  const errors = await start(page);
  await expect(page.locator("#rd-unsaved")).toBeHidden();
  await tab(page, "boq");
  const p = page.locator('#rd-bq input[data-rp="pv_ACHRA_40"]'); await p.fill("10"); await p.dispatchEvent("change");
  const src = page.locator('#rd-bq input[data-rs="pv_ACHRA_40"]'); await src.fill("عرض تجريبي"); await src.dispatchEvent("change");
  await tab(page, "calc");
  await expect(page.locator("#rd-unsaved")).toContainText("غير محفوظ");
  await tab(page, "prj");
  await expect(page.locator("#rd-prj-rows")).toContainText("لا توجد مشاريع محفوظة بعد");   // the school project is not listed here
  await page.fill("#rd-prj-name", "طريق تجريبي"); await page.fill("#rd-prj-note", "ملاحظة");
  await page.click("#rd-prj-new");
  await expect(page.locator("#rd-prj-st")).toHaveText("تم حفظ المشروع.");
  await expect(page.locator("#rd-prj-rows tr")).toHaveCount(1);
  await expect(page.locator("#rd-prj-rows")).toContainText("التسعير غير مكتمل");
  await expect(page.locator("#rd-prj-rows")).toContainText("875,000");
  // reset detaches the project, so nothing overwrites it, and opening brings the rate and its source back
  await tab(page, "calc"); await page.click("#roads [data-rd-reset]");
  expect(await page.evaluate(() => window.__roadsState().X.total)).toBe(0);
  await tab(page, "prj"); await expect(page.locator("#rd-prj-upd")).toBeHidden();
  await page.click('#rd-prj-rows [data-rpj="open"]');
  await expect(page.locator("#rd-p-calc")).toBeVisible();
  expect(await page.evaluate(() => { const s = window.__roadsState(); return [Math.round(s.X.total), s.E.rt.pv_ACHRA_40.s]; })).toEqual([875000, "عرض تجريبي"]);
  await expect(page.locator("#rd-unsaved")).toContainText("محفوظ: طريق تجريبي");
  // an update keeps the same project and sends what changed
  const len = page.locator('#rd-form [data-rk="len"]'); await len.fill("20"); await len.dispatchEvent("change");
  await expect(page.locator("#rd-unsaved")).toContainText("تعديلات غير محفوظة");
  await tab(page, "prj"); await page.click("#rd-prj-upd");
  await expect(page.locator("#rd-prj-st")).toHaveText("تم حفظ التعديلات على المشروع.");
  const sv = await page.evaluate(() => window.__db.saves[1]);
  expect(sv.p_id).toBe(1); expect(sv.p_changes).toEqual([{ p: "len", a: 10, b: 20 }]); expect(sv.p_inputs._pj).toBeUndefined();
  await page.click('#rd-prj-rows [data-rpj="ren"]');
  await expect(page.locator("#rd-prj-rows")).toContainText("اسم جديد");
  await page.click('#rd-prj-rows [data-rpj="del"]');
  await expect(page.locator("#rd-prj-rows")).toContainText("لا توجد مشاريع محفوظة بعد");
  expect(await page.evaluate(() => window.__db.rows.map(x => x.id))).toEqual([90]);
  expect(errors).toEqual([]);
});

test("a failed save keeps the work and says so, and the page reads in English", async ({ page }) => {
  const errors = await start(page, { en: true });
  await tab(page, "prj");
  await page.evaluate(() => { window.__down = true; });
  await page.click("#rd-prj-new");
  await expect(page.locator("#rd-prj-st")).toHaveClass(/err/);
  expect(await page.evaluate(() => window.__db.saves.length)).toBe(0);
  await page.evaluate(() => { window.__down = false; });
  await page.click("#rd-prj-new");
  await expect(page.locator("#rd-prj-st")).toHaveText("Project saved.");
  await expect(page.locator("#rd-prj-rows")).toContainText("New road, pricing incomplete");
  const ar = await page.locator("#rd-p-prj").innerText();
  expect(ar.match(/[\u0600-\u06FF]+/g) || []).toEqual([]);
  expect(errors).toEqual([]);
});

test("a rate, its source and the next item are typed in sequence without losing the cell", async ({ page }) => {
  const errors = await start(page);
  await tab(page, "boq");
  await page.click('#rd-bq input[data-rp="clear"]'); await page.keyboard.type("5");
  await page.click('#rd-bq input[data-rs="clear"]'); await page.keyboard.type("source A");
  await page.click('#rd-bq input[data-rp="subg"]'); await page.keyboard.type("3");
  await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); await page.keyboard.type("source B"); await page.keyboard.press("Tab");
  expect(await page.evaluate(() => { const r = window.__roadsState().E.rt; return [r.clear.p, r.clear.s, r.subg.p, r.subg.s]; })).toEqual([5, "source A", 3, "source B"]);
  expect(errors).toEqual([]);
});

test("letters typed while the table is drawn again stay in the cell, in order, and are saved", async ({ page }) => {
  await start(page); await tab(page, "boq");
  // both steps in one task: the rate is committed and the first letters of the source arrive before the table is drawn again
  await page.evaluate(() => { const q = s => document.querySelector(`#rd-bq ${s}`), p = q('input[data-rp="clear"]'); p.focus(); p.value = "5"; p.dispatchEvent(new Event("change", { bubbles: true })); const n = q('input[data-rs="clear"]'); n.focus(); document.execCommand("insertText", false, "sour"); });
  await page.waitForTimeout(100); await expect(page.locator('#rd-bq input[data-rs="clear"]')).toBeFocused();
  await page.keyboard.type("ce A"); await expect(page.locator('#rd-bq input[data-rs="clear"]')).toHaveValue("source A");
  await page.evaluate(() => { const q = s => document.querySelector(`#rd-bq ${s}`), p = q('input[data-rp="subg"]'); p.focus(); p.value = "3"; p.dispatchEvent(new Event("change", { bubbles: true })); q('input[data-rs="subg"]').focus(); document.execCommand("insertText", false, "source B"); });
  await page.waitForTimeout(100); await page.keyboard.press("Tab");
  await expect.poll(() => page.evaluate(() => { const r = window.__roadsState().E.rt; return [r.clear.s, r.subg.s]; })).toEqual(["source A", "source B"]);
});

test("no roads page is wider than a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await start(page);
  for (const t of ["boq", "out", "prj", "calc"]) { await tab(page, t); expect(await page.evaluate(() => { const r = document.getElementById("roads"); return r.scrollWidth - r.clientWidth; }), t).toBeLessThanOrEqual(0); }
  expect(errors).toEqual([]);
});
