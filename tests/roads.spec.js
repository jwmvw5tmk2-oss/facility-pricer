// Roads section: quantities from the cross-section and the pavement chart, rates with their evidence, gaps that never count
// as zero, the separate lines of the Engineer's Estimate form, the 4-week update alert, and the export in the programme form.
// The reference data here is invented (fake-config roads), not the protected data.roads.
const { test, expect } = require("@playwright/test");
const JSZip = require("jszip");
const fs = require("fs");
const { openApp } = require("./helpers");

async function openRoads(page, opts) {
  const errors = await openApp(page, opts);
  await page.evaluate(() => { const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  await page.click('#hub [data-sec="roads"]');
  await page.click("#hub [data-hub-go]");
  await expect(page.locator("#roads")).toBeVisible();
  return errors;
}
const st = page => page.evaluate(() => { const s = window.__roadsState(); return { total: s.X.total, gap: s.X.gap, sub: s.X.sub, lines: Object.fromEntries(s.X.B.lines.map(l => [l.id, { q: Math.round(l.q * 100) / 100, p: l.p, ar: l.ar, sp: l.sp }])) }; });
async function setK(page, k, v) { const el = page.locator(`#rd-form [data-rk="${k}"]`); await el.fill(String(v)); await el.dispatchEvent("change"); }

test("the pavement quantities follow the chart cell and the cross-section, and an unpriced item is a gap, not a zero", async ({ page }) => {
  const errors = await openRoads(page);
  let s = await st(page);
  // 2 lanes of 3.5 m and 1 m gravel shoulders: 7 m paved, 9 m formation, 10 km
  expect(s.lines["pv_ACHRA_40"].q).toBe(70000);
  expect(s.lines["pv_GB3_150"].q).toBe(13500);
  expect(s.lines["pv_GS2_200"].q).toBe(18000);
  expect(s.lines.prime.q).toBe(70000);
  expect(s.gap).toBe(Object.keys(s.lines).length);
  expect(s.total).toBe(0);
  await expect(page.locator("#rd-gap")).toContainText("بدون سعر");
  await page.click('#roads [data-rtab="boq"]');
  const p = page.locator('#rd-bq input[data-rp="pv_ACHRA_40"]'); await p.fill("10"); await p.dispatchEvent("change");
  s = await st(page);
  // 700,000 of priced works and the middle of the stage contingency range (20 to 30%)
  expect(s.sub).toBe(700000);
  expect(Math.round(s.total)).toBe(875000);
  expect(s.gap).toBe(Object.keys(s.lines).length - 1);
  // a price analysis with a resource still unpriced leaves the item a gap
  await page.click('#rd-bq [data-ran="prime"]');
  await page.locator(".rd-anb tr[data-ai]").nth(0).locator('[data-af="p"]').fill("2");
  await page.click(".rd-anb [data-asave]");
  s = await st(page);
  expect(s.lines.prime.p).toBeNull();
  expect(Math.round(s.total)).toBe(875000);
  await expect(page.locator('#rd-bq tr[data-rl="prime"]')).toContainText("بدون سعر");
  expect(errors).toEqual([]);
});

test("more lanes on the same length change only the items that follow the width", async ({ page }) => {
  const errors = await openRoads(page);
  await setK(page, "inq.cut", 100);
  let s = await st(page);
  expect(s.lines.cut.q).toBe(1000);
  await setK(page, "lanes", 3);
  s = await st(page);
  expect(s.lines["pv_ACHRA_40"].q).toBe(105000);
  expect(s.lines["pv_GB3_150"].q).toBe(18750);
  expect(s.lines.cut.q).toBe(1000);
  // a traffic class with no chart cell is shown as a gap of the design, with no pavement lines
  await page.selectOption('#rd-form [data-rk="tc"]', "T2");
  await expect(page.locator("#rd-warn")).toContainText("لا توجد خلية في اللوحة");
  s = await st(page);
  expect(Object.keys(s.lines).some(k => k.startsWith("pv_"))).toBe(false);
  expect(errors).toEqual([]);
});

test("rehabilitation: a milled surface takes the milled tack coat rate, and the other scenario is priced alongside", async ({ page }) => {
  const errors = await openRoads(page);
  await page.click('#rd-form [name="rd-kind"][value="rehab"]', { force: true });
  for (const [k, v] of [["rpot", 5], ["rdeep", 10], ["rovf", 40]]) await setK(page, k, v);
  await page.click('#rd-form [name="rd-scn"][value="str"]', { force: true });
  for (const [k, v] of [["rmill", 50], ["rovs", 50]]) await setK(page, k, v);
  let s = await st(page);
  expect(s.lines.r_tack.sp).toBe("tack_mill");
  expect(s.lines.r_mill.q).toBe(70000);
  const ov = s.lines.r_ov.q, deep = s.lines.r_deep.q;
  // the potholes are patched only outside the deep repair, so the same area is not counted twice
  expect(s.lines.r_pot.q).toBe(Math.round((70000 - deep) * 0.05 * 100) / 100);
  await page.click('#roads [data-rtab="boq"]');
  await page.click('#rd-bq [data-ran="r_tack"]');
  await expect(page.locator(".rd-anb tr[data-ai]").nth(0).locator('[data-af="q"]')).toHaveValue("0.5");
  await page.click('#roads [data-rtab="calc"]');
  await setK(page, "rmill", 0);
  s = await st(page);
  expect(s.lines.r_tack.sp).toBe("tack_old");
  expect(s.lines.r_ov.q).toBe(ov);
  expect(s.lines.r_mill).toBeUndefined();
  await expect(page.locator("#rd-build")).toContainText("السيناريو السطحي للمقارنة");
  expect(errors).toEqual([]);
});

test("an estimate not tendered within 4 weeks of the PS&E submission asks for an update", async ({ page }) => {
  const errors = await openRoads(page);
  await page.click('#roads [data-rtab="out"]');
  const d = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10);
  const pse = page.locator('#rd-of [data-rk="pse"]'); await pse.fill(d); await pse.dispatchEvent("change");
  await page.click('#roads [data-rtab="calc"]');
  await expect(page.locator("#rd-warn")).toContainText("PS&E");
  await page.click('#roads [data-rtab="out"]');
  const td = page.locator('#rd-of [data-rk="tdate"]'); await td.fill(new Date().toISOString().slice(0, 10)); await td.dispatchEvent("change");
  await page.click('#roads [data-rtab="calc"]');
  await expect(page.locator("#rd-warn")).toBeHidden();
  expect(errors).toEqual([]);
});

test("the Engineer's Estimate export follows the programme form, marks unpriced items and excludes taxes", async ({ page }) => {
  const errors = await openRoads(page);
  await page.click('#roads [data-rtab="boq"]');
  const p = page.locator('#rd-bq input[data-rp="pv_ACHRA_40"]'); await p.fill("10"); await p.dispatchEvent("change");
  const dl = page.waitForEvent("download");
  await page.locator('#rd-p-boq [data-rd-x]').click();
  const f = await (await dl).path();
  const z = await JSZip.loadAsync(fs.readFileSync(f)), ss = await z.file("xl/worksheets/sheet1.xml").async("string");
  for (const t of ["Estimate for Proposed Construction", "Item No.", "Unit of Measurement", "Estimated Quantity", "Total SR", "Utility relocation", "Contingencies", "excluding taxes", "(not priced)"])
    expect(ss).toContain(t);
  expect(errors).toEqual([]);
});

test("the roads page reads in English", async ({ page }) => {
  const errors = await openRoads(page, { en: true });
  await expect(page.locator("#roads h1")).toHaveText("Roads Pricer");
  await expect(page.locator('#roads [data-rtab="boq"]')).toHaveText("Items and rates");
  await expect(page.locator("#rd-form")).toContainText("Lane width (m)");
  await expect(page.locator("#rd-build")).toContainText("Total, excluding taxes");
  const ar = await page.locator("#roads").evaluate(el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) if (/[\u0600-\u06FF]/.test(n.nodeValue) && n.parentElement.offsetParent) out.push(n.nodeValue.trim()); return out; });
  expect(ar.filter(x => !/^عربي$/.test(x))).toEqual([]);
  expect(errors).toEqual([]);
});
