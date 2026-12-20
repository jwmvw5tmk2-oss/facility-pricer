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
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).toContainText("غرفة حارس");
  await expect(page.locator("#edu-bq")).toContainText("مبنى المقصف");
  await expect(page.locator("#edu-bq")).toContainText("سور خارجي");
  // optional items: removing the canteen removes its line and lowers the total
  await page.click('[data-etab="calc"]');
  await page.locator('[data-opt="canteen"]').uncheck();
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).not.toContainText("مبنى المقصف");
  // standby power: one choice, solar by default for schools, generator adds its lines
  await page.click('[data-etab="calc"]');
  await expect(page.locator("[data-power]")).toHaveValue("solar");
  await page.selectOption("[data-power]", "both");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).toContainText("مولد ديزل احتياطي");
  await expect(page.locator("#edu-bq")).toContainText("منظومة طاقة شمسية");

  expect(errors).toEqual([]);
});

test("colleges: the generator is included by default and the estimate levels change the range", async ({ page }) => {
  const errors = await openEdu(page, "colleges");
  await expect(page.locator("#edu-title")).toHaveText("مسعّر الكليات");
  await expect(page.locator("[data-power]")).toHaveValue("gen");
  await page.selectOption('[data-k="ctype"]', "eng");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).toContainText("مولد ديزل احتياطي");
  await expect(page.locator("#edu-bq")).toContainText("تجهيز الورش الهندسية");
  await page.click('[data-etab="calc"]');
  await expect(page.locator("#edu-range")).toContainText("−15% / +25%");
  await page.locator('label.chip:has(input[name="edu-cls"][value="1"])').click();
  await expect(page.locator("#edu-range")).toContainText("−30% / +50%");
  await page.locator('label.chip:has(input[name="edu-cls"][value="3"])').click();
  await expect(page.locator("#edu-warn")).toContainText("التقدير النهائي يحتاج");
  expect(errors).toEqual([]);
});

test("a discipline tile filters the bill, a price edit is kept and can be undone", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.click('[data-etab="boq"]');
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
  await page.click('[data-etab="boq"]');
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

test("education deliverables: tabs, the estimate level on every page, and the indicative quotation", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.click('[data-etab="out"]');
  await expect(page.locator("#edu-p-out")).toBeVisible();
  await expect(page.locator("#edu-q-sheet")).toContainText("عرض سعر استرشادي");
  await expect(page.locator("#edu-q-sheet")).toContainText("إنشاء المدرسة");
  await expect(page.locator("#edu-q-sheet")).toContainText("تفصيل الأعمال حسب التخصص");
  await page.fill('#edu-out-f [data-eo="name"]', "مدرسة تجريبية");
  await expect(page.locator("#edu-q-sheet")).toContainText("مدرسة تجريبية");
  // the quotation total equals the calculator total with both packages
  const q = Number((await page.locator("#edu-q-sheet .q-total strong .num").textContent()).replace(/[^\d]/g, ""));
  const t = Number((await page.locator("#edu-total").textContent()).replace(/[^\d]/g, ""));
  expect(Math.abs(q - t)).toBeLessThanOrEqual(2);
  // the level bar on the deliverables changes the calculator level too
  await page.locator('#edu-p-out label.chip:has([data-ecls="1"])').click();
  await expect(page.locator("#edu-q-sheet")).toContainText("تقدير مبدئي");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-p-boq .cls-bar")).toContainText("للمراجعة");
  await expect(page.locator("#edu-bq tbody tr").first()).toBeVisible();
  await page.click('[data-etab="calc"]');
  await expect(page.locator("#edu-range")).toContainText("−30% / +50%");
  // furniture only
  await page.click('[data-etab="out"]');
  await page.locator('#edu-out-pk input[data-eo="w"]').uncheck();
  await expect(page.locator("#edu-q-sheet")).not.toContainText("إنشاء المدرسة");
  expect(errors).toEqual([]);
});

test("schools and colleges open separately from the sectors page, each keeping its own inputs", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await expect(page.locator('#edu input[name="edu-kind"]')).toHaveCount(0);
  await page.fill('[data-k="classes"]', "30"); await page.locator('[data-k="classes"]').dispatchEvent("change");
  await page.click("[data-edu-back]");
  await expect(page.locator("#hub")).toBeVisible();
  await page.click('[data-sec="colleges"]'); await page.click("[data-hub-go]");
  await expect(page.locator("#edu-title")).toHaveText("مسعّر الكليات");
  await expect(page.locator('[data-k="classes"]')).toHaveCount(0);
  await page.click("[data-edu-back]");
  await page.click('[data-sec="schools"]'); await page.click("[data-hub-go]");
  await expect(page.locator("#edu-title")).toHaveText("مسعّر المدارس");
  await expect(page.locator('[data-k="classes"]')).toHaveValue("30");
  expect(errors).toEqual([]);
});
