// The three estimate types of the roads section: preliminary from the standard section, detailed from the bill, and final only
// once drawings and quotations confirm 60% of the value. All rates are invented.
const { test, expect } = require("@playwright/test");
const { openRoads, priced, setK } = require("./roads-fake");
const { openApp } = require("./helpers");
const X = page => page.evaluate(() => { const s = window.__roadsState(), x = s.X; return { est: x.est, eff: x.eff, pend: x.pend, conf: x.conf, qs: x.qs, cp: x.cp, cls: x.ac && x.ac[0], sub: x.sub, total: x.total, lines: x.B.lines.map(l => ({ id: l.id, q: l.q, amt: l.amt, scen: !!l.scen })) }; });
const pick = async (page, v) => { await page.locator(`#roads .edu-pane:not([hidden]) [data-rcls="${v}"]`).check({ force: true }); };

test("the type is chosen from the same bar as in the other sectors, and each one carries its class and contingency", async ({ page }) => {
  await openRoads(page, { cfg: priced() });
  let x = await X(page);
  expect([x.est, x.eff, x.cls, x.cp]).toEqual([2, 2, 4, 25]);
  await expect(page.locator("#rd-desc")).toContainText("تقدير تفصيلي");
  await pick(page, 1); x = await X(page);
  expect([x.est, x.eff, x.cls, x.cp]).toEqual([1, 1, 5, 40]);
  await expect(page.locator("#rd-desc")).toContainText("تقدير مبدئي"); await expect(page.locator("#rd-range")).toContainText("Class 5");
  await pick(page, 3); x = await X(page);
  // nothing is confirmed: it stays priced as detailed and says so
  expect([x.est, x.eff, x.pend, x.cls, x.cp]).toEqual([3, 2, true, 4, 25]);
  await expect(page.locator("#rd-range")).toContainText("في طريقه للنهائي، المؤكد 0%"); await expect(page.locator("#rd-warn")).toContainText("60%");
  for (const t of ["boq", "doc"]) { await page.click(`#roads [data-rtab="${t}"]`); await expect(page.locator(`#rd-p-${t} [data-rclsbar] input:checked`)).toHaveAttribute("data-rcls", "3"); }
  await expect(page.locator("#rd-q-sheet")).toContainText("تفصيلي (AACE Class 4)، في طريقه للنهائي");
});

test("a preliminary estimate follows the road type, length and width, and leaves the edits of the bill out", async ({ page }) => {
  await openRoads(page, { cfg: priced() });
  const base = await X(page); await pick(page, 1); const p0 = await X(page);
  expect(p0.sub).toBeCloseTo(base.sub, 4);
  await pick(page, 2); await setK(page, "inq.cut", 5000); const d = await X(page); expect(d.sub).toBeGreaterThan(base.sub);
  await pick(page, 1); expect((await X(page)).sub).toBeCloseTo(p0.sub, 4);
  await setK(page, "len", 20); expect((await X(page)).sub).toBeCloseTo(p0.sub * 2, 3);
  await setK(page, "lanes", 4); expect((await X(page)).sub).toBeCloseTo(p0.sub * 4, 3);
  await page.click('#roads [data-rtab="boq"]'); await expect(page.locator("#rd-edit")).toBeHidden(); await expect(page.locator("#rd-bq input")).toHaveCount(0);
  // the bill still adds up to the works total
  const x = await X(page); expect(x.lines.reduce((a, l) => a + l.amt, 0)).toBeCloseTo(x.sub, 4);
});

test("drawings lower the contingency of a detailed estimate, and a final one needs 60% confirmed", async ({ page }) => {
  await openRoads(page, { cfg: priced() });
  const a = await X(page); expect(a.qs).toBe(0);
  await setK(page, "dqr", "DWG-01"); expect((await X(page)).qs).toBe(0);
  await setK(page, "dqd", "2026-12-01"); let x = await X(page);
  const own = x.lines.filter(l => !l.scen).reduce((s, l) => s + l.amt, 0) / x.sub;
  expect(x.qs).toBeCloseTo(own, 6); expect(own).toBeGreaterThan(0); expect(own).toBeLessThan(1);
  expect(x.cp).toBeCloseTo(Math.round((25 - 10 * own) * 10) / 10, 6);
  await pick(page, 3);
  const rate = async o => { await page.evaluate(o => { const s = window.__roadsState(); s.E.rt = {}; s.X.B.lines.forEach(l => { s.E.rt[l.id] = Object.assign({ p: l.p, k: "quote", s: "عرض تجريبي", d: new Date().toISOString().slice(0, 10), v: 90 }, o); }); }, o); await setK(page, "len", 10); await page.locator('#rd-form [data-rk="len"]').dispatchEvent("change"); return X(page); };
  // a quotation without a source, or an expired one, confirms nothing
  expect((await rate({ s: "" })).conf).toBeCloseTo(own / 2, 6); expect((await rate({ d: "2020-01-01" })).conf).toBeCloseTo(own / 2, 6);
  x = await rate({}); expect(x.conf).toBeCloseTo(0.5 + own / 2, 6); expect([x.eff, x.pend, x.cls]).toEqual([3, false, 2]);
  expect(x.cp).toBeCloseTo(Math.round(12 * (1 - x.conf) / 0.4 * 10) / 10, 6);
  await page.evaluate(() => { const s = window.__roadsState(); s.E.qo = {}; s.X.B.lines.filter(l => l.scen).forEach(l => { s.E.qo[l.id] = { q: l.q, r: "DWG-01" }; }); });
  await page.locator('#rd-form [data-rk="len"]').dispatchEvent("change"); x = await X(page);
  expect(x.conf).toBeCloseTo(1, 9); expect(x.cp).toBe(0); expect(x.total).toBeLessThan(a.total);
});

test("an estimate saved with the earlier stage list opens as detailed with the same contingency", async ({ page }) => {
  await openApp(page, { cfg: priced() });
  await page.evaluate(() => { localStorage.setItem("hcp-roads-v1", JSON.stringify({ kind: "new", len: 12, stage: "d70", cls: 3, cpct: "" })); const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  await page.click('#hub [data-sec="roads"]'); await page.click("#hub [data-hub-go]"); await expect(page.locator("#roads")).toBeVisible();
  const x = await X(page); expect([x.est, x.cp]).toEqual([2, 15]);
  expect(await page.evaluate(() => { const E = window.__roadsState().E; return ["stage" in E, "cls" in E, E.len]; })).toEqual([false, false, 12]);
});
