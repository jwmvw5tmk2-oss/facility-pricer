// Price indices of the roads pricer: each reference rate moves with the index of its own work, a fixed share does not move,
// the yearly escalation covers only the years after the latest release, and old published values move by two published indices.
// Every index value here is invented.
const { test, expect } = require("@playwright/test");
const { priced, openRoads, st, setK } = require("./roads-fake");
const o = (b, n, m) => ({ ar: "مؤشر تجريبي", en: "Test index", by: ["جهة تجريبية", "Test body"], src: "https://example.test/i", base: { m: "2026-01", v: b }, now: { m: m || "2026-10", v: n }, st: "same" });
const IDX = { asOf: "2026-10", checked: "2026-12-20", fetchedAt: "2026-12-20 09:00", cci: o(100, 102), med: o(100, 101),
  rd: { asOf: "2026-10", fetchedAt: "2026-12-20 09:00", fix: 0.1, w: { die: 0.2 }, s: { die: o(1, 2), asu: o(100, 100), asf: o(100, 120), ear: o(100, 110), civ: o(100, 150), nhc: o(1, 3, "2026-03") },
    h: { civ: { 2010: 100, 2020: 120 }, nhc: { 2009: 1.5, 2020: 2 } } } };
const withIdx = () => Object.assign(priced(), { idx: JSON.parse(JSON.stringify(IDX)) });
const EW = 0.1 + 0.9 * (0.2 * 2 + 0.8 * 1.02), CN = 0.1 + 0.9 * 1.02, AS = [1, 0.1 + 0.9 * 1.1, 0.1 + 0.9 * 1.2];

test("each rate moves with the index of its work, and the asphalt level follows the two asphalt indices", async ({ page }) => {
  const errors = await openRoads(page, { cfg: withIdx() });
  let a = await st(page);
  expect(a.l.cut.p).toBeCloseTo(20 * EW, 2); expect(a.l.pipe.p).toBeCloseTo(20 * CN, 2); expect(a.l.pv_ACHRA_40.p).toBeCloseTo(0.8 * AS[1], 2);
  await page.click('#rd-form [name="rd-lv"][value="0"]', { force: true }); a = await st(page);
  expect(a.l.cut.p).toBeCloseTo(10 * EW, 2); expect(a.l.pv_ACHRA_40.p).toBeCloseTo(0.4 * AS[0], 2);
  await page.click('#rd-form [name="rd-lv"][value="2"]', { force: true }); a = await st(page);
  expect(a.l.pv_ACHRA_40.p).toBeCloseTo(1.2 * AS[2], 2);
  expect(errors).toEqual([]);
});

test("the yearly escalation covers only the years after the latest release, and a user's rate never moves", async ({ page }) => {
  await openRoads(page, { cfg: withIdx() });
  const esc = await page.evaluate(() => window.__eduHost.A().esc);
  await setK(page, "year", 2026); expect((await st(page)).l.cut.p).toBeCloseTo(20 * EW, 2);
  await setK(page, "year", 2028); expect((await st(page)).l.cut.p).toBeCloseTo(20 * EW * Math.pow(1 + esc, 2), 1);
  const p = await page.evaluate(() => { const L = window.HFCE_ROADS, S = window.__roadsState(), h = window.__eduHost, E = JSON.parse(JSON.stringify(S.E)); E.rt = { cut: { p: 77, k: "quote" } };
    return L.price(E, h.D.roads, null, { esc: 0.04, locs: [{ f: 1 }], ix: h.A().idx }).B.lines.find(l => l.id === "cut").p; });
  expect(p).toBe(77);
  // a release of the next year leaves only one year of escalation to 2028
  const q = await page.evaluate(() => { const L = window.HFCE_ROADS, S = window.__roadsState(), h = window.__eduHost, ix = JSON.parse(JSON.stringify(h.A().idx)); ix.rd.asOf = "2027-02";
    return L.price(Object.assign({}, S.E, { year: 2028 }), h.D.roads, null, { esc: 0.04, locs: [{ f: 1 }], ix }).B.lines.find(l => l.id === "cut").p; });
  expect(q).toBeCloseTo(20 * EW * 1.04, 2);
});

test("the card shows the indices with their release and their effect, and the refresh button reprices", async ({ page }) => {
  const errors = await openRoads(page, { cfg: withIdx() });
  const c = page.locator("#rd-ix");
  await expect(c).toBeVisible(); await expect(c.locator("summary")).toContainText("أكتوبر 2026");
  await c.locator("summary").click();
  await expect(c.locator(".ix-i")).toHaveCount(6);
  const t0 = (await st(page)).total;
  // the effect shown is the difference from the same estimate without the indices
  const eff = await page.evaluate(() => { const S = window.__roadsState(), h = window.__eduHost, L = window.HFCE_ROADS, A = h.A(); const z = L.price(S.E, h.D.roads, null, { esc: A.esc, locs: A.countries[0].locations }); return [S.X.sub - z.sub, S.X.upd]; });
  expect(Math.abs(eff[0] - eff[1])).toBeLessThan(Math.abs(eff[0]) * 0.01);
  await page.evaluate(x => { const n = JSON.parse(JSON.stringify(x)); n.rd.s.die.now = { m: "2026-11", v: 3 }; n.rd.s.die.st = "updated"; n.rd.asOf = "2026-11"; n.rd.fetchedAt = "2026-12-21 09:00";
    window.__rpc = async f => { if (f !== "idx_refresh") throw new Error("unexpected " + f); return { idx: n, changed: true, med: "same" }; }; }, IDX);
  await page.click("#rd-ix-go");
  await expect(page.locator("#rd-ix-msg")).toContainText("تم تحديث الأسعار");
  await expect(c).toContainText("نوفمبر 2026");
  expect((await st(page)).total).toBeGreaterThan(t0);
  // a source that cannot be reached keeps its last value and says so
  await page.evaluate(() => { const f = window.__rpc; window.__rpc = async n => { const r = JSON.parse(JSON.stringify(await f(n))); r.idx.rd.s.asf.st = "unreachable"; return r; }; });
  const t1 = (await st(page)).total; await page.click("#rd-ix-go");
  await expect(page.locator("#rd-ix-msg")).toContainText("تعذر الوصول");
  expect((await st(page)).total).toBe(t1);
  expect(errors).toEqual([]);
});

test("old published values move by the mean of two published indices, with their range", async ({ page }) => {
  await openRoads(page);
  const f = await page.evaluate(x => { const u = window.HFCE_ROADS.updF; return [u(x, 2009, 2026, 0.04), u(x, 2020, 2026, 0.04), u(x, 2026, 2026, 0.04), u(x, 2012, 2026, 0.04), u(null, 2024, 2026, 0.04)]; }, IDX);
  expect(f[0]).toMatchObject({ lo: 1.5, hi: 2, mid: 1.75 });      // before 2010 the first index starts at its reference year
  expect(f[1]).toMatchObject({ lo: 1.25, hi: 1.5, mid: 1.375 });
  expect(f[2].mid).toBe(1); expect(f[3].mid).toBeCloseTo(Math.pow(1.04, 14), 6); expect(f[4].mid).toBeCloseTo(1.0816, 6);   // no index for the year: the yearly escalation
});

test("without the indices the prices stay on the yearly escalation, and the card is hidden", async ({ page }) => {
  await openRoads(page);
  await expect(page.locator("#rd-ix")).toBeHidden();
  expect((await st(page)).l.cut.p).toBe(20);
});

test("English: the page reads left to right and the indices card has no Arabic", async ({ page }) => {
  await openRoads(page, { cfg: withIdx(), en: true });
  await expect(page.locator("#roads")).toHaveAttribute("dir", "ltr");
  await page.locator("#rd-ix summary").click();
  expect(await page.locator("#rd-ix").innerText()).not.toMatch(/[\u0600-\u06FF]/);
});
