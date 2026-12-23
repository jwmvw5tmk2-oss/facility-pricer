// The app prices the road itself: reference rates by level, location and year, blank quantities from a reference scenario,
// and a user's rate or quantity replacing them. Every rate and quantity here is invented (not the protected data.roads.rate).
const { test, expect } = require("@playwright/test");
const { rate, priced, openRoads, st, setK } = require("./roads-fake");

test("a new road is priced on opening with no input, and follows the level, the year and the location", async ({ page }) => {
  const errors = await openRoads(page);
  const a = await st(page);
  expect(a.gap).toBe(0); expect(a.total).toBeGreaterThan(0);
  expect(a.l.cut).toMatchObject({ q: 1000, p: 20, ref: 1 });       // 100 m3 per km at the scenario width, 10 km
  expect(a.l.pv_ACHRA_40.p).toBe(0.8);                             // 20 per m3 at 40 mm
  expect(a.l.mark.q).toBe(25000); expect(a.l.sign.q).toBe(20);
  expect(a.sup).toBeCloseTo(a.sub * 0.05, 4);
  await page.click('#rd-form [name="rd-lv"][value="2"]', { force: true });
  expect((await st(page)).l.cut.p).toBe(30);
  await page.click('#rd-form [name="rd-lv"][value="1"]', { force: true });
  await setK(page, "year", 2028);
  const esc = await page.evaluate(() => window.__eduHost.A().esc);
  expect((await st(page)).l.cut.p).toBeCloseTo(20 * Math.pow(1 + esc, 2), 2);
  await setK(page, "year", "");
  const f = await page.evaluate(() => window.__eduHost.A().countries[0].locations.map(l => l.f));
  const i = f.length - 1; await setK(page, "loc", i);
  expect((await st(page)).l.cut.p).toBeCloseTo(20 * f[i], 2);
  expect(errors).toEqual([]);
});

test("an entered quantity replaces the scenario, zero removes the item, and the scenario can be switched off", async ({ page }) => {
  const errors = await openRoads(page);
  await expect(page.locator('#rd-form [data-rk="inq.pipe"]')).toHaveAttribute("placeholder", "100");
  await setK(page, "inq.pipe", 55); await setK(page, "inq.fill", 0);
  let s = await st(page);
  expect(s.l.pipe.q).toBe(55); expect(s.l.fill).toBeUndefined();
  await setK(page, "ter", "mount");
  s = await st(page); expect(s.l.rock.q).toBe(7000); expect(s.l.pipe.q).toBe(55); expect(s.l.hill).toBeUndefined();
  await setK(page, "ter", "esc"); s = await st(page); expect(s.l.hill.q).toBe(10);
  await expect(page.locator("#rd-warn")).toContainText("حماية العقبة الجبلية");
  await setK(page, "inq.wall", 5); s = await st(page);               // walls entered replace the protection allowance
  expect(s.l.hill).toBeUndefined(); expect(s.l.wall.q).toBe(5);
  await setK(page, "env", "urban"); expect((await st(page)).l.kerb.q).toBe(20000);
  await setK(page, "ter", "none"); s = await st(page);
  expect(s.scen).toBe(0); expect(s.l.cut).toBeUndefined();
  expect(errors).toEqual([]);
});

test("a user's rate replaces the reference rate and clearing it brings the reference back", async ({ page }) => {
  const errors = await openRoads(page);
  await page.click('#roads [data-rtab="boq"]');
  await expect(page.locator('#rd-bq tr[data-rl="cut"]')).toContainText("20"); await expect(page.locator("#rd-bq input")).toHaveCount(0);   // read-only until editing is asked for
  await page.click("#rd-edit");
  const p = page.locator('#rd-bq input[data-rp="cut"]');
  await expect(p).toHaveAttribute("placeholder", "20");
  await p.fill("44"); await p.dispatchEvent("change");
  await expect.poll(async () => (await st(page)).l.cut.p).toBe(44);
  expect((await st(page)).l.cut).toMatchObject({ k: "quote" });
  const p2 = page.locator('#rd-bq input[data-rp="cut"]'); await p2.fill(""); await p2.dispatchEvent("change");
  await expect.poll(async () => (await st(page)).l.cut.p).toBe(20);
  await page.click('#roads [data-rtab="calc"]');
  await expect(page.locator("#rd-range")).toContainText("تقدير تفصيلي");
  expect(errors).toEqual([]);
});

test("rehabilitation without a survey is priced from the reference condition, and a gravel road is priced", async ({ page }) => {
  const errors = await openRoads(page, { en: true });
  await page.click('#rd-form [name="rd-work"][value="sur"]', { force: true });
  let s = await st(page);
  expect(s.gap).toBe(0); expect(s.l.r_ov.p).toBeCloseTo(0.6, 4); expect(s.l.r_pot.q).toBe(3500);
  await setK(page, "ter", "esc"); expect((await st(page)).l.hill.q).toBe(10); await setK(page, "ter", "mount"); expect((await st(page)).l.hill).toBeUndefined(); await setK(page, "ter", "flat");
  await setK(page, "rpot", 0); expect((await st(page)).l.r_pot).toBeUndefined();
  await page.click('#rd-form [name="rd-work"][value="new"]', { force: true });
  await setK(page, "surf", "gravel");
  s = await st(page); expect(s.l.pv_G15_120.p).toBe(20); expect(s.l.mark).toBeUndefined();
  const ar = await page.locator("#roads").evaluate(el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), o = []; let n; while ((n = w.nextNode())) if (/[\u0600-\u06FF]/.test(n.nodeValue) && n.parentElement.offsetParent) o.push(n.nodeValue.trim()); return o; });
  expect(ar.filter(x => !/^عربي$/.test(x))).toEqual([]);
  expect(errors).toEqual([]);
});

test("the method behind the rates is on the estimate page and in the export, in both languages", async ({ page }) => {
  const JSZip = require("jszip"), fs = require("fs");
  const errors = await openRoads(page);
  await page.click('#roads [data-rtab="out"]');
  await expect(page.locator("#rd-meth li")).toHaveCount(8);
  await expect(page.locator("#rd-meth")).toContainText("AACE 98R-18");
  await expect(page.locator("#rd-cmp")).toContainText("طريق تجريبي منشور");
  await expect(page.locator("#rd-cmp")).toContainText("100,000");
  const dl = page.waitForEvent("download"); await page.locator("#roads .edu-bar [data-rd-x]").click();
  const z = await JSZip.loadAsync(fs.readFileSync(await (await dl).path()));
  expect(await z.file("xl/worksheets/sheet2.xml").async("string")).toContain("وسيط المصادر المستقلة");
  expect(errors).toEqual([]);
});

test("a stone-paved street is priced by its paved area, with no asphalt design, earthworks or lane marking on top", async ({ page }) => {
  const errors = await openRoads(page, { en: true });
  await setK(page, "surf", "stone");
  let s = await st(page);
  expect(s.gap).toBe(0);
  expect(s.l.stone).toMatchObject({ q: 70000, p: 20, ref: 1 });    // 7 m paved width, 10 km
  expect(Object.keys(s.l).sort()).toEqual(["sign", "stone"]);
  await expect(page.locator('#rd-form [data-rk="chart"]')).toHaveCount(0);
  await expect(page.locator('#rd-form [data-rk="inq.stone"]')).toHaveAttribute("placeholder", "70000");
  await setK(page, "psh", 1); expect((await st(page)).l.stone.q).toBe(90000);
  await setK(page, "inq.stone", 500); expect((await st(page)).l.stone.q).toBe(500);
  await setK(page, "inq.stone", 0); expect((await st(page)).l.stone).toBeUndefined();
  await setK(page, "inq.stone", ""); await setK(page, "ter", "none");
  expect((await st(page)).l.stone.q).toBe(90000);                  // from the cross-section, not from the scenario
  await setK(page, "env", "urban");
  const ar = await page.locator("#roads").evaluate(el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), o = []; let n; while ((n = w.nextNode())) if (/[\u0600-\u06FF]/.test(n.nodeValue) && n.parentElement.offsetParent) o.push(n.nodeValue.trim()); return o; });
  expect(ar.filter(x => !/^عربي$/.test(x))).toEqual([]);
  expect(errors).toEqual([]);
});

test("stone paving entered beside an asphalt road adds its own item and leaves the road unchanged", async ({ page }) => {
  const errors = await openRoads(page);
  const a = await st(page); expect(a.l.stone).toBeUndefined();
  await setK(page, "inq.stone", 1000);
  const b = await st(page);
  expect(b.l.stone).toMatchObject({ q: 1000, p: 20 });
  expect(b.sub - a.sub).toBeCloseTo(20000, 4);
  await page.click('#rd-form [name="rd-work"][value="sur"]', { force: true });
  expect((await st(page)).l.stone.q).toBe(1000);
  expect(errors).toEqual([]);
});

test("the published Yemen rate list and awards are shown beside the app rates, outside the total", async ({ page }) => {
  const errors = await openRoads(page, { en: true });
  const before = await st(page);
  await page.click('#roads [data-rtab="out"]');
  const box = page.locator("#rd-cmp"), esc = await page.evaluate(() => window.__eduHost.A().esc), up = v => Math.round(v * Math.pow(1 + esc, 2) * 10) / 10;
  await expect(box).toContainText("Test published award"); await expect(box).toContainText("250,000");
  await expect(box).toContainText("Test rate list"); await expect(box).toContainText("Test note");
  const row = await box.locator('tr[data-yl="cut"] td').allInnerTexts();
  expect(row).toEqual(["Common excavation (m3)", "40", String(up(20)), "10 / 20 / 30"]);     // 40 x 0.5 SAR, two years of escalation
  expect((await box.locator('tr[data-yl="gabion"] td').allInnerTexts())[1]).toBe("60 to 80");
  expect((await st(page)).total).toBe(before.total);
  expect((await box.innerText()).match(/[\u0600-\u06FF]/)).toBeNull();
  expect(errors).toEqual([]);
});

test("the road type fills the section, the surface and the traffic class, and the price follows at once", async ({ page }) => {
  const errors = await openRoads(page);
  await expect(page.locator('#rd-form [data-rk="rc"]')).toHaveValue("main");
  const main = await st(page);
  await setK(page, "rc", "dual");
  let e = await page.evaluate(() => window.__roadsState().E), s = await st(page);
  expect(e).toMatchObject({ lanes: 4, lw: 3.65, psh: 2.4, plat: 36.7, chart: "HW", surf: "paved" });
  expect(s.l.pv_ACHRA_50.q).toBe(194000); expect(s.l.pv_DBM_50.q).toBe(194000);   // 14.6 m of lanes and 4.8 m of paved shoulders, 10 km
  expect(s.l.clear.q).toBe(367000); expect(s.l.fill.q).toBe(10000); expect(s.l.cut).toBeUndefined();   // earthworks on the whole platform
  expect(s.total).toBeGreaterThan(main.total); expect(s.gap).toBe(0);
  await expect(page.locator("#rd-warn")).toContainText("التقاطعات بمستويين");
  await setK(page, "inq.ic", 2); s = await st(page); expect(s.gap).toBe(0); expect(s.l.icb).toMatchObject({ q: 1134, p: 20, ref: 1 }); await setK(page, "inq.ic", "");
  await setK(page, "rc", "stone"); s = await st(page);
  expect(s.l.stone.q).toBe(70000); expect(s.l.kerb.q).toBe(20000);
  await expect(page.locator("#rd-build thead th")).toHaveCount(2);     // no asphalt rehabilitation of a stone street
  await setK(page, "rc", "gravel"); expect((await st(page)).l.pv_G15_120).toBeTruthy();
  await setK(page, "rc", "main"); expect((await st(page)).total).toBe(main.total);
  await setK(page, "lw", 3.3); await expect(page.locator('#rd-form [data-rk="rc"]')).toHaveValue("own");
  expect(errors).toEqual([]);
});

test("a new road and both rehabilitations are priced side by side, and the chosen one is the headline", async ({ page }) => {
  const errors = await openRoads(page);
  const head = async () => Number((await page.locator("#rd-total").innerText()).replace(/,/g, "")), tot = async i => Number((await page.locator("#rd-build tr.total").first().locator("td").nth(i).innerText()).replace(/,/g, ""));
  expect(await head()).toBe(await tot(1));
  const mnt = await tot(2), sur = await tot(3), str = await tot(4); expect(mnt).toBeGreaterThan(0);
  await page.click('#rd-form [name="rd-work"][value="str"]', { force: true });
  expect(await head()).toBe(str); expect(await tot(3)).toBe(sur); expect(await tot(2)).toBe(mnt);
  await expect(page.locator("#rd-build th.sel")).toHaveText("تأهيل إنشائي");
  await setK(page, "rovs", 3000);
  await expect(page.locator("#rd-why")).toContainText("3000 مم"); await setK(page, "rovs", 10); await expect(page.locator("#rd-why")).toBeHidden();
  await setK(page, "inq.bridge", 100); expect((await st(page)).l.bridge.q).toBe(100);
  expect(errors).toEqual([]);
});

test("the inputs and the result fit one desktop screen, and nothing asks for an estimate form", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const errors = await openRoads(page);
  await page.evaluate(() => document.querySelectorAll("#rd-form details").forEach(d => { d.open = false; }));
  expect(await page.evaluate(() => { const r = document.getElementById("roads"); return r.scrollHeight - r.clientHeight; })).toBeLessThanOrEqual(0);
  await expect(page.locator("#rd-build tr.total").first()).toBeInViewport();
  expect(await page.locator("#roads").evaluate(e => /تقدير المهندس|PS&E/.test(e.textContent))).toBe(false);
  expect(errors).toEqual([]);
});

test("maintenance and city street rehabilitation take one published value per m2, and entered details turn them into items", async ({ page }) => {
  const errors = await openRoads(page);
  await page.click('#rd-form [name="rd-work"][value="mnt"]', { force: true });
  let s = await st(page);
  expect(s.l).toEqual({ r_mnt: { q: 70000, p: 20, k: "ref", ref: 1 } });
  await setK(page, "rpot", 10); s = await st(page);
  expect(s.l.r_mnt).toBeUndefined(); expect(s.l.r_pot.q).toBe(7000); expect(s.l.r_ov).toBeUndefined();
  await setK(page, "rpot", ""); await setK(page, "rc", "street");
  await page.click('#rd-form [name="rd-work"][value="sur"]', { force: true });
  s = await st(page); expect(s.l).toEqual({ r_urb: { q: 70000, p: 20, k: "ref", ref: 1 } });
  await setK(page, "rovf", 50); s = await st(page); expect(s.l.r_urb).toBeUndefined(); expect(s.l.r_ov.q).toBe(70000);
  await expect(page.locator("#rd-warn")).toContainText("التصريف والبردورات والأرصفة");
  await setK(page, "rovf", ""); await setK(page, "inq.kerb", 100); s = await st(page); expect(s.l.r_urb).toBeUndefined(); expect(s.l.kerb.q).toBe(100);
  await setK(page, "inq.kerb", ""); await setK(page, "rc", "main"); expect((await st(page)).l.r_ov.q).toBe(70000);   // a road outside the city stays itemised
  expect(errors).toEqual([]);
});

test("the price is checked against published projects of the same specification", async ({ page }) => {
  const errors = await openRoads(page);
  await expect(page.locator("#rd-chk")).toContainText("لا يوجد مشروع منشور بهذه المواصفات");
  await setK(page, "rc", "stone");
  const box = page.locator("#rd-chk");
  await expect(box).toContainText("شارع حجري منشور"); await expect(box).not.toContainText("تأهيل شارع منشور");
  await expect(box.locator("summary")).toContainText("المنشور 22"); await expect(box.locator("summary")).toContainText("التطبيق 20"); await expect(box).not.toContainText("%"); await expect(box).toContainText("تكلفة تقديرية");
  await page.click('#rd-form [name="rd-work"][value="sur"]', { force: true });
  await expect(box).toContainText("تأهيل شارع منشور");
  await page.click('#roads [data-rtab="out"]');
  await expect(page.locator("#rd-cmp tr[data-ref]")).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("the paved shoulder and the traffic level are main inputs, and the traffic level sets the pavement", async ({ page }) => {
  const errors = await openRoads(page);
  await page.evaluate(() => document.querySelectorAll("#rd-form details").forEach(d => { d.open = false; }));
  await expect(page.locator('#rd-form [data-rk="psh"]')).toBeVisible(); await expect(page.locator('#rd-form [data-rk="tl"]')).toHaveValue("T3");
  await setK(page, "tl", "T5"); expect(await page.evaluate(() => window.__roadsState().E.tc)).toBe("T5");
  await setK(page, "tl", "T3"); await setK(page, "psh", 1.5); expect((await st(page)).l.pv_ACHRA_40.q).toBe(100000);
  await page.click('#rd-form [name="rd-work"][value="sur"]', { force: true });
  await expect(page.locator('#rd-form [data-rk="tl"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("an interchange is priced by the deck of its bridge: a published default area per interchange, or the area from the drawings", async ({ page }) => {
  const errors = await openRoads(page);
  const a = await st(page);
  await setK(page, "inq.ic", 1); let s = await st(page);
  // on an open road the bridge crosses the 9 m platform and its side slopes: (9 + 20) x 10
  expect(s.l.icb).toMatchObject({ q: 290, p: 20, k: "ref", ref: 1 }); expect(s.l.ic).toBeUndefined(); expect(s.gap).toBe(0);
  expect(s.sub).toBeCloseTo(a.sub + 5800 + s.l.icr.q * s.l.icr.p + s.l.icx.q * s.l.icx.p + s.l.icf.q * s.l.icf.p, 4);
  await setK(page, "rc", "street"); expect((await st(page)).l.icb.q).toBe(1000);   // in a city, the published junction bridge
  await page.click('#rd-form [name="rd-work"][value="str"]', { force: true }); expect((await st(page)).l.icb).toBeUndefined();   // not part of a rehabilitation
  await page.click('#rd-form [name="rd-work"][value="new"]', { force: true }); await setK(page, "rc", "main");
  await expect(page.locator("#rd-warn")).toContainText("مساحة جسر التقاطع");
  await setK(page, "inq.icb", 2500); s = await st(page);
  expect(s.l.icb.q).toBe(2500); await expect(page.locator("#rd-warn")).not.toContainText("مساحة جسر التقاطع");
  await setK(page, "inq.icb", ""); await setK(page, "inq.ic", ""); expect((await st(page)).l.icb).toBeUndefined();
  // the published junction bridges stand beside the app rate on the method page, per m2 of deck
  await page.click('#roads [data-rtab="out"]');
  const row = page.locator('#rd-cmp tr[data-icb]').first();
  await expect(row).toContainText("جسر تجريبي"); await expect(row).toContainText("100 × 10");
  await expect(row.locator("td").nth(2)).toHaveText("10");   // 1,000,000 at 0.01 over 1,000 m2
  await expect(page.locator("#rd-cmp")).toContainText("10 / 20 / 30");
  expect(errors).toEqual([]);
});

test("the structural overlay follows the traffic, the subgrade and the existing layers once they are entered", async ({ page }) => {
  const errors = await openRoads(page);
  await page.click('#rd-form [name="rd-work"][value="str"]', { force: true });
  const ov = async () => page.evaluate(() => { const l = window.__roadsState().X.B.lines.find(x => x.id === "r_ov"); return { mm: l.mm, scen: !!l.scen, b: l.basis[0] }; });
  expect((await ov()).mm).toBe(50); await expect(page.locator("#rd-warn")).toContainText("سماكة التغطية");
  // 10 trucks on a medium subgrade need 150; 50 of the 100 mm left after milling at 0.5 and 150 of base at 0.2 leave 95
  await setK(page, "rtk", 10); await setK(page, "rsg", "m"); await setK(page, "rcd", "poor"); await setK(page, "rhb", 150); await setK(page, "rha", 100);
  let o = await ov(); expect(o.mm).toBe(95); expect(o.scen).toBe(false); expect(o.b).toContain("150");
  await expect(page.locator("#rd-warn")).not.toContainText("سماكة التغطية");
  await expect(page.locator('#rd-form [data-rk="rovs"]')).toHaveAttribute("placeholder", "95");
  await setK(page, "rtk", 100); expect((await ov()).mm).toBe(195);
  await setK(page, "rtk", 10); await setK(page, "rsg", "g"); await setK(page, "rcd", "good"); await setK(page, "rha", 200);
  expect((await ov()).mm).toBe(30);                      // the existing road is enough, so the smallest overlay after milling stays
  await setK(page, "rovs", 70); expect((await ov()).mm).toBe(70);   // the thickness of the design replaces the calculation
  expect(errors).toEqual([]);
});

test("an interchange beside other bridges warns against counting its bridge twice", async ({ page }) => {
  const errors = await openRoads(page);
  await setK(page, "inq.ic", 1); await expect(page.locator("#rd-warn")).not.toContainText("مرتين");
  await setK(page, "inq.bridge", 500); await expect(page.locator("#rd-warn")).toContainText("مرتين");
  expect(errors).toEqual([]);
});

test("on an open road an interchange carries its ramps, its crossroad approaches and their fill", async ({ page }) => {
  const errors = await openRoads(page);
  await setK(page, "inq.ic", 2);
  let s = await st(page);
  // per interchange: 4 ramps of 100 m and 50 m of speed change lanes, 10 m wide; two approaches of 5 m at 5% on a 10 m top
  expect(s.l.icr).toMatchObject({ q: 9000, ref: 1 }); expect(s.l.icx.q).toBe(4000);
  // the m2 rate is the road's own pavement: asphalt 0.8, base 3, subbase 4, prime 20, clearing 20, subgrade 20
  expect(s.l.icr.p).toBeCloseTo(67.8, 6); expect(s.l.icx.p).toBeCloseTo(67.8, 6);
  // fill with 2:1 slopes: approaches 2 x 100 x (10 x 5 / 2 + 2 x 25 / 3), ramps from 0.725 m at the crossroad to the ground
  expect(s.l.icf.q).toBeCloseTo(2 * (8333.3333 + 1590.1667), 1); expect(s.l.icf.p).toBe(20); expect(s.gap).toBe(0);
  await expect(page.locator("#rd-warn")).toContainText("منحدرات التقاطع"); await expect(page.locator('#rd-form [data-rk="inq.icr"]')).toHaveAttribute("placeholder", "900");
  // the length and the fill of the drawings replace the defaults, and zero removes the item
  await setK(page, "inq.icr", 600); await setK(page, "inq.icf", 5000); s = await st(page);
  expect(s.l.icr.q).toBe(6000); expect(s.l.icf.q).toBe(5000);
  await setK(page, "inq.icr", 0); s = await st(page); expect(s.l.icr).toBeUndefined(); await setK(page, "inq.icr", "");
  // a rate entered for a layer of the road reaches the ramps
  await page.evaluate(() => { const E = window.__roadsState().E; E.rt = { pv_ACHRA_40: { p: 10, k: "quote", s: "x", d: "2026-01-01" }, fill: { p: 50, k: "quote", s: "x", d: "2026-01-01" } }; }); await setK(page, "len", 11);
  s = await st(page); expect(s.l.icr.p).toBeCloseTo(77, 6); expect(s.l.icf.p).toBe(50);
  expect(errors).toEqual([]);
});

test("ramps are not counted twice: a city bridge carries its own, and the corridor fill holds the interchange fill", async ({ page }) => {
  const errors = await openRoads(page);
  await setK(page, "inq.ic", 1); await setK(page, "rc", "street");
  let s = await st(page); expect(s.l.icb.q).toBe(1000); for (const k of ["icr", "icx", "icf"]) expect(s.l[k], k).toBeUndefined();
  await expect(page.locator("#rd-warn")).toContainText("ضمن سعر الجسر");
  await setK(page, "inq.icr", 300); expect((await st(page)).l.icr.q).toBe(3000); await setK(page, "inq.icr", "");   // ramps beyond the bridge
  await setK(page, "rc", "dual"); s = await st(page);
  expect(s.l.icr.q).toBe(4500); expect(s.l.icf).toBeUndefined(); await expect(page.locator("#rd-warn")).toContainText("متوسط ردم المحور");
  await setK(page, "inq.fill", 900); s = await st(page); expect(s.l.icf.q).toBeGreaterThan(8000);   // the project's own road fill leaves the interchange apart
  await page.click('#rd-form [name="rd-work"][value="str"]', { force: true }); s = await st(page); expect(s.l.icr).toBeUndefined();
  expect(errors).toEqual([]);
});
