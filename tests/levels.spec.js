// Estimate levels (preliminary, detailed, final) and the price validation card. Fake configuration and invented rates only.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");

const num = async (page, sel) => page.evaluate(s => Number(document.querySelector(s).textContent.replace(/[^\d]/g, "")), sel);
async function settled(page) {
  let prev = -1;
  for (let i = 0; i < 40; i++) { const v = await num(page, "#k-total"); if (v === prev && v > 0) return v; prev = v; await page.waitForTimeout(120); }
  return prev;
}

test("three estimate levels: preliminary widens the range, final narrows it with confirmed lines", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  await expect(page.locator("#in-cls .chip")).toHaveCount(3);
  await expect(page.locator("#cls-2")).toBeChecked();
  await expect(page.locator("#k-range")).toContainText("−15% / +25%");
  await page.locator("#in-cls .chip").nth(0).click();
  await expect(page.locator("#k-range")).toContainText("−30% / +50%");
  await expect(page.locator("#sum-desc")).toContainText("تقدير مبدئي");
  await page.locator("#in-cls .chip").nth(2).click();
  await expect(page.locator("#cls-note")).toContainText("في طريقه للنهائي");
  await expect(page.locator("#cls-note")).toContainText("البنود المؤكدة 0%");
  await expect(page.locator("#sum-warn")).toContainText("حتى تتأكد 60%");
  // until 60% is confirmed a final estimate keeps the detailed range
  await expect(page.locator("#k-range")).toContainText("−15% / +25%");
  expect(errors).toEqual([]);
});

test("the validation card compares the estimate with an independent method", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  const card = page.locator("#vchk");
  await expect(card).toBeVisible();
  await card.locator("summary").click();
  await expect(card.locator("tbody tr").first()).toContainText("التقدير المبدئي بسعر المتر المربع");
  await expect(card).toContainText("دقة التطبيق المقاسة");
  await expect(page.locator("#vchk-v")).toContainText("أكبر فرق");
  expect(errors).toEqual([]);
});

test("the estimate levels and validation read in English", async ({ page }) => {
  const errors = await openApp(page, { en: true, works: true });
  await expect(page.locator("#in-cls")).toContainText("Preliminary");
  await page.locator("#vchk summary").click();
  const t = await page.locator("#vchk").innerText();
  expect(/[\u0600-\u06FF]/.test(t)).toBe(false);
  expect(errors).toEqual([]);
});

test("a preliminary estimate keeps the detailed bills open for review with the level bar on each page", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  await page.locator("#in-cls .chip").nth(0).click();
  await page.click("#t-wk");
  await expect(page.locator("#p-wk .cls-bar")).toContainText("للمراجعة");
  await expect(page.locator("#wk-none")).toBeHidden();
  await page.click("#t-boq");
  await expect(page.locator("#p-boq .cls-bar")).toBeVisible();
  await page.locator('#p-boq .cls-bar label.chip:has([data-cls="2"])').click();
  await expect(page.locator("#p-boq .cls-bar")).not.toContainText("للمراجعة");
  await page.click("#t-calc");
  await expect(page.locator("#cls-2")).toBeChecked();
  await page.click("#t-out");
  await expect(page.locator("#q-wrap")).toContainText("مستوى التقدير");
  expect(errors).toEqual([]);
});

test("the uncertainty card answers in plain words and its bars can be tapped to read each cost band", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  await page.click("#t-wk");
  const box = page.locator("#wk-risk");
  await expect(box.locator(".rk-lead")).toContainText("في 8 حالات من كل 10");
  await expect(box.locator(".rk-v")).toContainText("الاحتياطي الحالي");
  const bars = box.locator("[data-rk]");
  expect(await bars.count()).toBe(24);
  await bars.nth(3).click();
  await expect(box.locator("[data-rk].sel")).toHaveCount(1);
  await expect(bars.nth(3)).toHaveClass(/sel/);
  await expect(page.locator("#rk-info")).toContainText("التكلفة بين");
  await expect(page.locator("#rk-info")).toContainText("احتمال ألا تتجاوز التكلفة");
  await expect(box.locator(".rk-r").first()).toContainText("احتمال وقوعه");
  expect(errors).toEqual([]);
});

test("a final estimate below the works bill area keeps the building per m2 value unconfirmed", async ({ page }) => {
  test.setTimeout(90000);
  const errors = await openApp(page, { works: true });
  await page.fill("#in-units", "10"); await page.locator("#in-units").dispatchEvent("input"); await page.locator("#in-units").dispatchEvent("change");
  await page.locator("#in-cls .chip").nth(1).click();
  await expect(page.locator("#cls-note")).toContainText("بسعر المتر المربع");
  await page.locator("#in-cls .chip").nth(2).click();
  await page.click("#t-boq");
  // confirm every equipment line by entering its price
  const keys = await page.$$eval('#p-boq input[data-f="p"]:not([disabled])', a => a.map(i => i.dataset.k));
  for (const k of keys) await page.evaluate(k => { const i = document.querySelector(`#p-boq input[data-f="p"][data-k="${k}"]`); if (!i) return; i.value = String(Number(i.value) + 1); i.dispatchEvent(new Event("change", { bubbles: true })); }, k);
  await page.click("#t-calc");
  const pc = await page.evaluate(() => Number((document.querySelector("#cls-note").textContent.match(/(\d+)%/) || [])[1]));
  expect(keys.length).toBeGreaterThan(5);
  expect(pc).toBeLessThan(100);
  await expect(page.locator("#k-range")).not.toContainText("−5% / +10%");
  expect(errors).toEqual([]);
});

test("each level carries its own design contingency, and an unconfirmed final keeps the detailed price", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  const at = async i => { await page.locator("#in-cls .chip").nth(i).click(); await page.waitForTimeout(150); return settled(page); };
  const pre = await at(0);
  await expect(page.locator("#cls-note")).toContainText("احتياطي التصميم 10%");
  const det = await at(1);
  await expect(page.locator("#cls-note")).toContainText("احتياطي التصميم 7%");
  const fin = await at(2);
  // a final estimate without 60% confirmed is still priced as detailed; the confirmation test covers the final price
  await expect(page.locator("#cls-note")).toContainText("احتياطي التصميم 7%");
  expect(pre).toBeGreaterThan(0);
  expect(fin).toEqual(det);
  expect(errors).toEqual([]);
});

// Preliminary unit costs follow the size of the facility: the RSMeans size modifier on the building, and the equipment bill at
// the entered capacity (items per bed, fixed items and minimum counts), so a small hospital costs more per bed than a large one;
// a capacity outside the typical range of the type is flagged for review against the functional programme.
test("the preliminary estimate adjusts for size around the typical capacity", async ({ page }) => {
  const { cfg } = require("./helpers");
  const c = JSON.parse(JSON.stringify(cfg)); c.types.forEach(t => { if (t.unit === "سرير") t.cap = "50 إلى 150 سرير"; });
  const errors = await openApp(page, { cfg: c });
  await page.selectOption("#in-type", { label: "مستشفى عام" });
  await page.locator("#in-cls .chip").nth(0).click();
  const per = async n => { await page.fill("#in-units", String(n)); await page.locator("#in-units").dispatchEvent("input"); const t = await settled(page); return t / n; };
  const small = await per(20);
  await expect(page.locator("#cls-note")).toContainText("خارج المدى النموذجي");
  const typ = await per(100);
  await expect(page.locator("#cls-note")).not.toContainText("خارج المدى النموذجي");
  const big = await per(400);
  await expect(page.locator("#cls-note")).toContainText("خارج المدى النموذجي");
  expect(small).toBeGreaterThan(typ * 1.1);
  expect(big).toBeLessThan(typ);
  expect(errors).toEqual([]);
});

test("a change of capacity unit starts at the typical capacity, not at the count of the previous unit", async ({ page }) => {
  const { cfg } = require("./helpers");
  const c = JSON.parse(JSON.stringify(cfg)); c.types.forEach(t => { if (t.unit === "سرير") t.cap = "50 إلى 150 سرير"; });
  const errors = await openApp(page, { cfg: c });
  await page.selectOption("#in-type", { label: "وحدة صحية" });
  await expect(page.locator("#in-units")).toHaveValue("1");
  await page.selectOption("#in-type", { label: "مستشفى عام" });
  await expect(page.locator("#in-units")).toHaveValue("100");
  expect(errors).toEqual([]);
});

test("ambulances priced from their bill read as detailed, and as preliminary on the preliminary level", async ({ page }) => {
  const { cfg } = require("./helpers");
  const c = JSON.parse(JSON.stringify(cfg)); c.types.push({ ar: "سيارات إسعاف مجهزة", en: "Equipped Ambulances", unit: "سيارة", cat: 6, cap: "سعة تجريبية", cf: 0, gfa: 0, eq: 1000 });
  const errors = await openApp(page, { cfg: c });
  await page.selectOption("#in-type", { label: "سيارات إسعاف مجهزة" });
  await expect(page.locator("#k-range")).toContainText("−15% / +25%");
  await page.locator("#in-cls .chip").nth(0).click();
  await expect(page.locator("#k-range")).toContainText("−30% / +50%");
  expect(errors).toEqual([]);
});

// a country can have more than three location classes (the island class is the fourth)
const four = () => { const c = JSON.parse(JSON.stringify(require("./fake-config.js"))), n = { f: 1.4, ex: "مدينة تجريبية", name: "موقع 4" }; c.countries[0].locations.push(n); c.locations.push(n); return c; };
// the app reads its saved inputs again, with the settings given (openApp clears the storage, so it cannot be used twice)
const restart = (page, c) => page.evaluate(c => { window.__startApp(c); return [document.querySelectorAll("#in-loc option").length, document.getElementById("in-loc").value]; }, c);
test("a fourth location class is offered, priced and kept after a reload", async ({ page }) => {
  await openApp(page, { cfg: four() }); await page.waitForFunction(() => document.querySelectorAll("#in-loc option").length === 4);
  const pick = v => page.evaluate(v => { const s = document.getElementById("in-loc"); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  const tot = () => settled(page);
  await pick("0"); const a = await tot(); await pick("3"); expect(await tot()).not.toEqual(a);
  await page.waitForFunction(() => Object.keys(localStorage).some(k => { try { return JSON.parse(localStorage.getItem(k)).loc === 3; } catch (e) { return false; } }));
  expect(await restart(page, four())).toEqual([4, "3"]);
});
test("a saved fourth class falls back to the first when the country has three", async ({ page }) => {
  await openApp(page, { cfg: four() }); await page.waitForFunction(() => document.querySelectorAll("#in-loc option").length === 4);
  await page.evaluate(() => { const s = document.getElementById("in-loc"); s.value = "3"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(await restart(page, require("./fake-config.js"))).toEqual([3, "0"]);
});
