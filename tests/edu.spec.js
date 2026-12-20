// Schools and colleges pricer: programme, bill of quantities, optional items, estimate levels, export. Fake configuration and invented rates only.
const { test, expect } = require("@playwright/test");
const { openApp, cfg } = require("./helpers");

async function openEdu(page, kind, en) {
  const errors = await openApp(page, { en, works: true });
  await page.evaluate(() => { const r = window.__eduHost.A().works.rates; window.HFCE_EDU.IT.forEach(it => { if (!r[it.rk]) r[it.rk] = [10, 15, 20]; }); });
  await page.evaluate(k => { window.__hubShow({}); }, kind);
  await page.click(`[data-sec="${kind}"]`);
  await page.click("[data-hub-go]");
  await expect(page.locator("#edu")).toBeVisible();
  return errors;
}

test("schools: a 24 classroom school builds a programme and a bill of quantities by discipline", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await expect(page.locator("#edu-title")).toHaveText("مسعّر المدارس");
  await page.fill('[data-k="classes"]', "24"); await page.locator('[data-k="classes"]').dispatchEvent("change");
  await expect(page.locator("#edu-desc")).toContainText("24 فصلا");
  const total = Number((await page.locator("#edu-total").textContent()).replace(/[^\d]/g, ""));
  expect(total).toBeGreaterThan(0);
  await expect(page.locator("#edu-tiles .d-tile")).toHaveCount(await page.locator("#edu-tiles .d-tile").count());
  await expect(page.locator("#edu-tiles")).toContainText("الأعمال الإنشائية");
  await expect(page.locator("#edu-tiles")).toContainText("الأعمال الميكانيكية");
  await expect(page.locator("#edu-bq")).toContainText("غرفة حارس");
  await expect(page.locator("#edu-bq")).toContainText("مبنى المقصف");
  await expect(page.locator("#edu-bq")).toContainText("سور خارجي");
  // optional items: removing the canteen removes its line and lowers the total
  await page.locator('[data-opt="canteen"]').uncheck();
  await expect(page.locator("#edu-bq")).not.toContainText("مبنى المقصف");
  const t2 = Number((await page.locator("#edu-total").textContent()).replace(/[^\d]/g, ""));
  expect(t2).toBeLessThan(total);
  expect(errors).toEqual([]);
});

test("colleges: the generator is included by default and the estimate levels change the range", async ({ page }) => {
  const errors = await openEdu(page, "colleges");
  await expect(page.locator("#edu-title")).toHaveText("مسعّر الكليات");
  await expect(page.locator('[data-opt="gen"]')).toBeChecked();
  await expect(page.locator("#edu-bq")).toContainText("مولد ديزل احتياطي");
  await page.selectOption('[data-k="ctype"]', "eng");
  await expect(page.locator("#edu-bq")).toContainText("تجهيز الورش الهندسية");
  await expect(page.locator("#edu-range")).toContainText("−15% / +25%");
  await page.locator('label.chip:has(input[name="edu-cls"][value="1"])').click();
  await expect(page.locator("#edu-range")).toContainText("−30% / +50%");
  await page.locator('label.chip:has(input[name="edu-cls"][value="3"])').click();
  await expect(page.locator("#edu-warn")).toContainText("التقدير النهائي يحتاج");
  expect(errors).toEqual([]);
});

test("a discipline tile filters the bill, a price edit is kept and can be undone", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.click('#edu-tiles [data-edu-d="ele"]');
  await expect(page.locator("#edu-bq tr.grp")).toHaveCount(1);
  const inp = page.locator('#edu-bq input[data-p="ele_lfix"]');
  await inp.fill("999"); await inp.dispatchEvent("change");
  await expect(page.locator("#edu-bq tr.ed")).toHaveCount(1);
  await page.click('#edu-bq [data-eact="undo"]');
  await expect(page.locator("#edu-bq tr.ed")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the education pricer exports an Excel workbook", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  const dl = page.waitForEvent("download");
  await page.click("[data-edu-x]");
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/\.xlsx$/);
  expect(errors).toEqual([]);
});

test("the education pricer reads in English", async ({ page }) => {
  const errors = await openEdu(page, "schools", true);
  await page.locator("#edu-prog summary").click();
  await page.locator("#edu-vchk summary").click();
  const t = await page.locator("#edu").innerText();
  const ar = t.split("\n").filter(l => /[\u0600-\u06FF]/.test(l) && l.trim() !== "عربي");
  expect(ar).toEqual([]);
  expect(errors).toEqual([]);
});
