// The inputs card and the results column of every calculator start and end on the same lines, with nothing wider than its column. Fake configuration only.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");
const { priced } = require("./roads-fake"), { dev } = require("./dev-fake"), { energy } = require("./energy-fake"), both = () => Object.assign(priced(), { dev, energy });
const edges = page => page.evaluate(() => {
  const g = [...document.querySelectorAll(".calc-grid,.edu-grid")].find(e => e.offsetParent || e.getClientRects().length);
  return [...g.children].map(e => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), over: e.scrollWidth - e.clientWidth }; });
});
for (const theme of ["neon", "light", "dark"]) for (const [w, h] of [[1366, 768], [1920, 1040]]) for (const sec of ["health", "schools", "colleges", "roads", "dev", "energy"])
  test(`${sec}: the two columns line up (${theme}, ${w}x${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openApp(page, { cfg: both() });
    await page.evaluate(t => { document.documentElement.dataset.theme = t; const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); }, theme);
    if (sec !== "health") await page.click(`#hub [data-sec="${sec}"]`);
    await page.click("#hub [data-hub-go]");
    const ok = async () => { await expect.poll(async () => { const [a, b] = await edges(page); return Math.max(Math.abs(a.t - b.t), Math.abs(a.b - b.b)); }).toBeLessThanOrEqual(1); const e = await edges(page); expect(Math.max(...e.map(x => x.over))).toBeLessThanOrEqual(0); };
    await ok();
    // still lined up after a list is opened on either side
    if (sec === "dev") { await page.locator("#dv-form details summary").first().click(); await page.waitForTimeout(200); await page.locator("#dv-form details summary").first().click(); await ok(); }
    if (sec === "roads") { await page.locator("#rd-form details summary").first().click(); await ok(); }
    if (sec === "schools" || sec === "colleges") { await page.locator("#edu-prog summary").click(); await ok(); }
  });
test("roads: with every optional list opened the results keep their height and stay in view", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openApp(page, { cfg: both() });
  await page.evaluate(() => { const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  await page.click('#hub [data-sec="roads"]'); await page.click("#hub [data-hub-go]");
  for (const s of await page.locator("#rd-form details summary").all()) await s.click();
  await expect(page.locator("#roads .edu-out")).toHaveClass(/far/);
  expect(await page.evaluate(() => document.querySelector("#roads .edu-out .summary").offsetHeight)).toBeLessThan(260);
});
