// The discipline, department and group tiles keep their grid of boxes when one is opened for review (no switch to a sideways-scrolling strip). Fake configuration only.
const { test, expect } = require("@playwright/test");
const { openApp, cfg } = require("./helpers");
test("discipline tiles keep the same grid when one is opened", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1040 });
  await openApp(page, { works: true });
  await page.evaluate(c => window.__hubShow(c), cfg); await page.click("[data-hub-go]");
  for (const [tab, nav] of [["wk","#wk-disc"],["boq","#bq-nav"]]) {
    await page.click("#t-"+tab); await page.waitForTimeout(400);
    const tiles = page.locator(nav+" .wk-d");
    const before = await page.evaluate(n => { const e=document.querySelector(n); const x=e.querySelector(".wk-d"), t={width:x.offsetWidth,height:x.offsetHeight}; return {h:e.getBoundingClientRect().height, sw:e.scrollWidth, cw:e.clientWidth, tw:Math.round(t.width), th:Math.round(t.height), disp:getComputedStyle(e).display}; }, nav);
    await tiles.nth(2).click(); await page.waitForTimeout(400);
    const after = await page.evaluate(n => { const e=document.querySelector(n); const x=e.querySelector(".wk-d"), t={width:x.offsetWidth,height:x.offsetHeight}; return {h:e.getBoundingClientRect().height, sw:e.scrollWidth, cw:e.clientWidth, tw:Math.round(t.width), th:Math.round(t.height), disp:getComputedStyle(e).display}; }, nav);
    expect(after.disp).toBe("grid"); expect(after.sw).toBeLessThanOrEqual(after.cw + 1);
    expect(after.tw).toBe(before.tw); expect(after.th).toBe(before.th);
  }
});

test("the works tiles include a mechanical works group before its disciplines, and it opens the group review", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1040 });
  await openApp(page, { works: true });
  await page.evaluate(c => window.__hubShow(c), cfg); await page.click("[data-hub-go]");
  await page.click("#t-wk");
  const tiles = page.locator("#wk-disc .wk-d");
  const names = (await tiles.locator(".nm").allTextContents()).map(s => s.trim());
  const g = names.indexOf("الأعمال الميكانيكية");
  expect(g).toBeGreaterThan(-1);
  expect(names[g + 1]).toBe("التكييف والتهوية");
  const kids = await page.locator("#wk-disc .wk-d.ch").count();
  expect(kids).toBeGreaterThanOrEqual(4);
  // the group amount equals the sum of its disciplines
  const num = s => Number(s.replace(/[^\d]/g, ""));
  const amts = await page.locator("#wk-disc .wk-d.ch .am").allTextContents();
  const grp = num(await page.locator('#wk-disc .wk-d.grp .am').textContent());
  expect(Math.abs(grp - amts.reduce((a, s) => a + num(s), 0))).toBeLessThanOrEqual(kids);
  await page.locator('#wk-disc [data-rv="@m"]').click();
  await expect(page.locator('#wk-disc [data-rv="@m"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#wk-rv")).toContainText("الأعمال الميكانيكية");
  await page.screenshot({ path: "/tmp/mech.png" });
});
