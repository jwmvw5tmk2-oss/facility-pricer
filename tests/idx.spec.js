// Price indices on the dashboard: both indices are shown, and the refresh button checks the global index and reprices when a new release arrives.
// Fake configuration and invented index values only.
const { test, expect } = require("@playwright/test");
const { openApp, cfg } = require("./helpers");
const IDX = { asOf: "2026-10", checked: "2026-12-20", fetchedAt: "2026-12-20 09:00",
  cci: { ar: "تجريبي", en: "test", src: "https://example.test/cci", base: { m: "2026-01", v: 100 }, now: { m: "2026-10", v: 102 } },
  med: { ar: "تجريبي", en: "test", src: "https://example.test/med", base: { m: "2026-01", v: 100 }, now: { m: "2026-10", v: 101 } } };

async function open(page, en) {
  const errors = await openApp(page, { en, cfg: Object.assign({}, cfg, { idx: IDX }) });
  await page.click("#t-dash");
  await expect(page.locator("#d-idx")).toBeVisible();
  return errors;
}
// the dashboard total counts up when it changes: read it once it has settled
async function total(page) {
  let prev = -1;
  for (let i = 0; i < 40; i++) {
    const v = await page.evaluate(() => Number(document.getElementById("d-total").textContent.replace(/[^\d]/g, "")));
    if (v === prev && v > 0) return v;
    prev = v; await page.waitForTimeout(150);
  }
  return prev;
}

test("the dashboard shows the construction index and the global index with their latest release", async ({ page }) => {
  const errors = await open(page);
  const box = page.locator("#d-idx");
  await expect(box.locator(".ix-i")).toHaveCount(2);
  await expect(box).toContainText("الرقم القياسي لتكاليف البناء");
  await expect(box).toContainText("مؤشر أسعار الأجهزة الطبية العالمي");
  await expect(box).toContainText("أكتوبر 2026");
  await expect(box).toContainText("+2.00%");
  await expect(box).toContainText("+1.00%");
  await expect(page.locator("#ix-go")).toHaveText("تحديث المؤشر");
  expect(errors).toEqual([]);
});

test("refresh: a new release updates the prices, the same release only confirms", async ({ page }) => {
  const errors = await open(page);
  const t0 = await total(page);
  await page.evaluate(idx => {
    const n = JSON.parse(JSON.stringify(idx)); n.med.now = { m: "2026-11", v: 104 }; n.asOf = "2026-11"; n.fetchedAt = "2026-12-20 12:00";
    window.__rpc = async fn => { if (fn !== "idx_refresh") throw new Error("unexpected " + fn); await new Promise(r => setTimeout(r, 150)); return { idx: n, changed: true, med: "updated" }; };
  }, IDX);
  await page.click("#ix-go");
  await expect(page.locator("#ix-msg")).toContainText("صدرت نشرة جديدة");
  await expect(page.locator("#d-idx")).toContainText("نوفمبر 2026");
  await expect(page.locator("#d-idx")).toContainText("2026-12-20 12:00");
  expect(await total(page)).toBeGreaterThan(t0);
  // the new value drives the session; the device keeps only the user's edits, never the server data
  expect(await page.evaluate(() => window.__eduHost.A().idx.med.now.v)).toBe(104);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("hcp-yemen-assumptions-v1"))))).toEqual(["ed"]);
  // the same release again: only a confirmation, the price does not move
  const t1 = await total(page);
  await page.evaluate(() => { const old = window.__rpc; window.__rpc = async fn => { const r = await old(fn); return Object.assign({}, r, { changed: false, med: "same" }); }; });
  await page.click("#ix-go");
  await expect(page.locator("#ix-msg")).toContainText("المؤشر العالمي محدث");
  expect(await total(page)).toBe(t1);
  // the source cannot be reached: prices stay
  await page.evaluate(() => { const old = window.__rpc; window.__rpc = async fn => Object.assign({}, await old(fn), { med: "unreachable" }); });
  await page.click("#ix-go");
  await expect(page.locator("#ix-msg")).toContainText("تعذر الوصول");
  expect(await total(page)).toBe(t1);
  expect(errors).toEqual([]);
});

test("English: the indices card has no Arabic", async ({ page }) => {
  const errors = await open(page, true);
  const txt = await page.locator("#d-idx").innerText();
  expect(txt).toContain("Construction Cost Index");
  expect(/[\u0600-\u06FF]/.test(txt)).toBe(false);
  expect(errors).toEqual([]);
});
