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
    const before = await page.evaluate(n => { const e=document.querySelector(n); const t=e.querySelector(".wk-d").getBoundingClientRect(); return {h:e.getBoundingClientRect().height, sw:e.scrollWidth, cw:e.clientWidth, tw:Math.round(t.width), th:Math.round(t.height), disp:getComputedStyle(e).display}; }, nav);
    await tiles.nth(2).click(); await page.waitForTimeout(400);
    const after = await page.evaluate(n => { const e=document.querySelector(n); const t=e.querySelector(".wk-d").getBoundingClientRect(); return {h:e.getBoundingClientRect().height, sw:e.scrollWidth, cw:e.clientWidth, tw:Math.round(t.width), th:Math.round(t.height), disp:getComputedStyle(e).display}; }, nav);
    expect(after.disp).toBe("grid"); expect(after.sw).toBeLessThanOrEqual(after.cw + 1);
    expect(after.tw).toBe(before.tw); expect(after.th).toBe(before.th);
  }
});
