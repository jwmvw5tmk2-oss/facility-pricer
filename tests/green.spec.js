// The green theme keeps the identity green on its cards, its text stays readable, and printing stays white. Fake configuration only.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");
const lum = c => { const [r, g, b] = c.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(Number);
test("cards carry the identity green and their text is readable on it", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.__setTheme("dark"));
  const v = await page.evaluate(() => { const c = document.querySelector("#p-calc .card:not(.summary)"), r = getComputedStyle(document.documentElement), t = document.createElement("i"); document.body.append(t);
    const col = n => { t.style.color = r.getPropertyValue(n); return getComputedStyle(t).color; };
    return { card: getComputedStyle(c).backgroundColor, meta: document.querySelector('meta[name="theme-color"]').content, text: ["--ink", "--muted", "--brass", "--ok", "--warn"].map(col) }; });
  expect(rgb(v.card)).toEqual([0x29, 0x54, 0x53]);
  expect(v.meta).toBe("#295453");
  for (const t of v.text) expect(ratio(rgb(t), rgb(v.card))).toBeGreaterThanOrEqual(4.5);
});
for (const theme of ["dark", "neon"]) test(`a page prints white from the ${theme} theme, which comes back after printing`, async ({ page }) => {
  await openApp(page);
  await page.evaluate(t => { window.__setTheme(t); window.dispatchEvent(new Event("beforeprint")); }, theme);
  await page.emulateMedia({ media: "print" });
  expect(await page.evaluate(() => [document.documentElement, document.body].map(e => getComputedStyle(e).backgroundColor))).toEqual(["rgb(255, 255, 255)", "rgb(255, 255, 255)"]);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
});
