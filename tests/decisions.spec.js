// Owner decisions of 2026-12-20: application name, facility type factor, optional quote validity, immediate lock, input limits.
// Fake configuration only.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");

const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const SRC = ["index.html", "js/hfce-engine.js", "js/hfce-works.js", "js/hfce-equipment.js"].map(read).join("\n");

test("the general name is Project Cost Estimator and the old factor name is gone", async ({ page }) => {
  expect(SRC).not.toMatch(/معامل التعقيد|[Cc]omplexity factor/);
  expect(JSON.parse(read("manifest.webmanifest")).name).toBe("Project Cost Estimator");
  for (const f of ["index.html", "404.html", "manifest.webmanifest", "js/hfce-engine.js", "js/hfce-edu.js", "js/hfce-roads.js", "js/hfce-dev.js", "js/hfce-items.js", "desktop/main.js", "desktop/offline.html", "desktop/package.json"]) expect(read(f), f).not.toMatch(/\bPricer\b|مسعر المنشآت(?! الصحية)/);
  const errors = await openApp(page);
  await expect(page.locator(".app h1").first()).toContainText("Healthcare Cost Estimator");
  await expect(page).toHaveTitle(/^Project Cost Estimator \| مسعر المشاريع$/);
  await page.click("#t-as");
  await expect(page.locator("#p-as")).toContainText("معامل نوع المنشأة");
  expect(errors).toEqual([]);
});

test("an app that is open re-verifies the account and never starts offline", () => {
  const html = read("index.html");
  expect(html).not.toMatch(/launch\(c\.cfg/);
  expect(html).toMatch(/const RECHECK_MS = 2 \* 60 \* 1000;/);
  expect(html).toMatch(/setInterval\(\(\) => recheck\(false\)/);
});

test("quote validity is optional and limited to 1 to 365 days", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  await page.click("#t-out");
  await expect(page.locator("#p-out")).toBeVisible();
  const v = page.locator('#p-out [data-o="valid"]');
  await expect(v).toHaveValue("");
  await expect(page.locator("#q-sheet")).not.toContainText("صلاحية التقدير");
  await v.fill("400"); await v.dispatchEvent("change");
  await expect(v).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#q-sheet")).not.toContainText("صلاحية التقدير");
  await v.fill("60"); await v.dispatchEvent("change");
  await expect(page.locator("#q-sheet")).toContainText("صلاحية التقدير");
  await expect(page.locator("#q-sheet")).toContainText("60");
  expect(errors).toEqual([]);
});

test("values outside the limits are refused with a clear message", async ({ page }) => {
  const errors = await openApp(page);
  const total = async () => page.locator("#k-total").textContent();
  // the headline figure animates, so read it once it has settled
  const settled = async () => { let a = await total(); for (;;) { await page.waitForTimeout(250); const b = await total(); if (a === b) return b; a = b; } };
  const units = page.locator("#in-units"), area = page.locator("#in-area"), year = page.locator("#in-year");
  const before = await total();
  await units.fill("120");
  await expect.poll(total).not.toBe(before);
  const t0 = await settled();
  await units.fill("6000");
  await expect(units).toHaveAttribute("aria-invalid", "true");
  expect(await units.evaluate(el => el.validationMessage)).toContain("5,000");
  expect(await settled()).toBe(t0);
  await units.fill("150");
  await expect(units).not.toHaveAttribute("aria-invalid", "true");
  await area.fill("600000");
  await expect(area).toHaveAttribute("aria-invalid", "true");
  await year.fill("1999");
  await expect(year).toHaveAttribute("aria-invalid", "true");
  await year.fill("2030");
  await expect(year).not.toHaveAttribute("aria-invalid", "true");
  // assumptions: percentages up to 100 and the base year between 2000 and 2100
  await page.click("#t-as");
  const esc = page.locator('#p-as input[data-path="esc"]'), by = page.locator('#p-as input[data-path="baseYear"]');
  await esc.fill("150");
  await expect(esc).toHaveAttribute("aria-invalid", "true");
  await by.fill("0");
  await expect(by).toHaveAttribute("aria-invalid", "true");
  expect(errors).toEqual([]);
});
