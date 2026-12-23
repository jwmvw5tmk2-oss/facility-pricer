// Layout, contrast and translation regressions found in the UI/UX pass of 2.34.2. Fake configuration only.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");

test.use({ reducedMotion: "reduce", acceptDownloads: true });
const AR = /[\u0600-\u06FF]/;
const phone = { width: 390, height: 844 };
const hScroll = page => page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth);

for (const en of [false, true]) {
  test(`assumptions and methodology fit a phone screen (${en ? "en" : "ar"})`, async ({ page }) => {
    await page.setViewportSize(phone);
    const errors = await openApp(page, { en });
    for (const t of ["as", "meth"]) {
      await page.click("#t-" + t);
      await expect(page.locator("#p-" + t)).toBeVisible();
      expect(await hScroll(page)).toBeLessThanOrEqual(1);
      const out = await page.evaluate(id => [...document.querySelectorAll(`#p-${id} .card`)]
        .filter(c => c.offsetParent).filter(c => { const r = c.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).length, t);
      expect(out).toBe(0);
    }
    expect(errors).toEqual([]);
  });
}

test("quotation total box stacks inside the sheet on a phone", async ({ page }) => {
  await page.setViewportSize(phone);
  const errors = await openApp(page);
  await page.click("#t-out");
  const box = await page.locator("#q-sheet .q-total").boundingBox();
  const list = await page.locator("#q-sheet .q-total ul").boundingBox();
  expect(list.x).toBeGreaterThanOrEqual(box.x - 1);
  expect(list.x + list.width).toBeLessThanOrEqual(box.x + box.width + 1);
  expect(errors).toEqual([]);
});

test("light theme result card uses the darker panel", async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => window.__setTheme("light"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector("#p-calc .summary")).backgroundImage);
  expect(bg).toContain("rgba(54, 98, 127, 0.96)");
  expect(errors).toEqual([]);
});

test("green theme keeps the green header row in the white quotation", async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => window.__setTheme("dark"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.click("#t-out");
  const th = page.locator("#q-sheet .q-table thead th").first();
  await expect(th).toHaveCSS("background-color", "rgb(37, 121, 115)");
  expect(errors).toEqual([]);
});

test("English mode: works note, empty quotation, command palette and new contract have no Arabic", async ({ page }) => {
  const errors = await openApp(page, { en: true });
  await page.click("#t-wk");
  const why = page.locator("#wk-none-why");
  if (await why.isVisible()) expect(await why.textContent()).not.toMatch(AR);
  await page.click("#t-out");
  for (const box of await page.locator("#out-pk input[data-o]").all()) if (await box.isChecked()) await box.uncheck();
  await expect(page.locator("#q-wrap")).not.toBeEmpty();
  expect(await page.locator("#q-wrap").textContent()).not.toMatch(AR);
  await page.click("#t-dash");
  await page.click("#d-cmdk");
  const inp = page.locator(".cmdk-in");
  await inp.fill("theme");
  await expect(page.locator(".cmdk li[role=option]").first()).toBeVisible();
  expect(await page.locator(".cmdk").textContent()).not.toMatch(AR);
  await inp.fill("zzzz");
  await expect(page.locator(".cmdk-empty")).toHaveText("No results");
  await page.keyboard.press("Escape");
  await page.click("#t-trk");
  await page.click("#tk-new");
  await expect(page.locator("#tk-name")).toBeVisible();
  const name = await page.locator("#tk-name").inputValue().catch(() => page.locator("#tk-name").textContent());
  expect(name).not.toMatch(AR);
  expect(errors).toEqual([]);
});

for (const en of [false, true]) test(`export status message clears so the header returns to normal (${en ? "en" : "ar"})`, async ({ page }) => {
  const errors = await openApp(page, { en });
  await page.click("#btn-export");
  await expect(page.locator("#export-status")).toHaveText(en ? "Excel file saved" : "تم حفظ ملف Excel");
  await expect(page.locator("#export-status")).toHaveText("", { timeout: 8000 });
  expect(errors).toEqual([]);
});
test("the white theme is the first one a visitor sees, and a chosen theme is kept", async ({ page }) => {
  await openApp(page);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#FFFFFF");
  await page.evaluate(() => window.__setTheme("neon"));
  await page.addInitScript(() => localStorage.setItem("hcp-theme3", "neon"));   // openApp clears the storage on every load
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "neon");
});
test("white theme: the application mark shows on the sign-in card", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page.locator(".gate .mark-app").locator("svg,img").first()).toBeVisible();
});
