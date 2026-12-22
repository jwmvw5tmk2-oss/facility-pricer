// Sector picker: the first page after sign-in lists the sectors, opens health facilities, schools, colleges and roads, and shows the others as coming soon.
// Fake configuration only.
const { test, expect } = require("@playwright/test");
const { openApp, cfg } = require("./helpers");

async function openHub(page, en) {
  const errors = await openApp(page, { en });
  await page.evaluate(c => window.__hubShow(c), cfg);
  await expect(page.locator("#hub")).toBeVisible();
  return errors;
}

test("six sectors: health, schools, colleges and roads open, the others show coming soon", async ({ page }) => {
  const errors = await openHub(page);
  const tiles = page.locator("#hub-grid .hub-t");
  await expect(tiles).toHaveCount(6);
  await expect(page.locator("#hub-grid .hub-t.soon")).toHaveCount(2);
  await expect(page.locator(".hub-hero h1")).toContainText("مسعر المنشآت");
  await expect(page.locator(".hub-hero h1")).toContainText("Facility Pricer");
  // health facilities: the description, the figures, the linked indices and the standards
  const d = page.locator("#hub-d");
  await expect(d).toContainText("المؤشرات المرتبطة");
  await expect(d).toContainText("المعايير المعتمدة");
  await expect(d.locator(".hub-stats div")).toHaveCount(4);
  // schools: its own figures and standards and an enabled button
  await page.click('#hub-grid [data-sec="schools"]');
  await expect(page.locator('#hub-grid [data-sec="schools"]')).toHaveAttribute("aria-pressed", "true");
  await expect(d).toContainText("معايير وزارة التربية والتعليم اليمنية");
  await expect(d.locator(".hub-go")).toBeEnabled();
  // roads: its own standards and an enabled button
  await page.click('#hub-grid [data-sec="roads"]');
  await expect(d).toContainText("TRL Overseas Road Note 31");
  await expect(d.locator(".hub-go")).toBeEnabled();
  // a coming-soon sector shows its planned scope and a disabled button
  await page.click('#hub-grid [data-sec="dev"]');
  await expect(d).toContainText("النطاق المخطط");
  await expect(d.locator(".hub-go")).toBeDisabled();
  // health facilities opens the app and is remembered for the session; the header button brings the page back
  await page.click('#hub-grid [data-sec="health"]');
  await page.click("[data-hub-go]");
  await expect(page.locator("#hub")).toBeHidden();
  expect(await page.evaluate(() => sessionStorage.getItem("hcp-sector"))).toBe("health");
  await page.click("#btn-hub");
  await expect(page.locator("#hub")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("hcp-sector"))).toBe(null);
  expect(errors).toEqual([]);
});

test("the sector page is fully translated and left to right in English", async ({ page }) => {
  const errors = await openHub(page, true);
  await expect(page.locator("#hub")).toHaveAttribute("dir", "ltr");
  const txt = await page.locator("#hub").innerText();
  expect(txt.match(/[\u0600-\u06FF]+/g) || []).toEqual(["عربي"]);   // only the language button keeps its Arabic label
  for (const sec of ["roads", "dev"]) {
    await page.click(`#hub-grid [data-sec="${sec}"]`);
    const t2 = await page.locator("#hub").innerText();
    expect(t2.match(/[\u0600-\u06FF]+/g) || []).toEqual(["عربي"]);
  }
  const t2 = await page.locator("#hub").innerText();
  expect(t2.match(/[\u0600-\u06FF]+/g) || []).toEqual(["عربي"]);
  expect(errors).toEqual([]);
});

test("going back to the sectors and in again keeps the page that was open", async ({ page }) => {
  const errors = await openHub(page);
  await page.click("[data-hub-go]");
  await expect(page.locator("#p-calc")).toBeVisible();
  await page.click("#t-boq");
  await expect(page.locator("#p-boq")).toBeVisible();
  await page.click("#btn-hub");
  await expect(page.locator("#hub")).toBeVisible();
  await expect(page.locator("#btn-hub")).not.toHaveAttribute("aria-selected", "true");
  await page.click("[data-hub-go]");
  await expect(page.locator("#hub")).toBeHidden();
  await expect(page.locator("#p-boq")).toBeVisible();
  await expect(page.locator("#t-boq")).toHaveAttribute("aria-selected", "true");
  // even if every page ends up hidden, coming back from the sectors opens one
  await page.evaluate(() => document.querySelectorAll("[id^='p-']").forEach(p => { if (p.closest("main, .app")) p.hidden = true; }));
  await page.click("#btn-hub");
  await page.click("[data-hub-go]");
  await expect(page.locator("#p-boq")).toBeVisible();
  expect(errors).toEqual([]);
});

test("every sector is named as a pricer and the sector page uses the same width as the app pages", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1040 });
  await openHub(page);
  const names = await page.locator("#hub-grid .hub-t b").allTextContents();
  expect(names.length).toBe(6);
  for (const n of names) expect(n.trim().startsWith("مسعر ")).toBe(true);
  const hubW = await page.evaluate(() => Math.round(document.querySelector(".hub-in").getBoundingClientRect().width - 36));
  await page.click("[data-hub-go]");
  const appW = await page.evaluate(() => Math.round(document.querySelector(".app .top").getBoundingClientRect().width));
  expect(Math.abs(hubW - appW)).toBeLessThanOrEqual(2);
});
