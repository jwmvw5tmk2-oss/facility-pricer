// The app prices the road itself: reference rates by level, location and year, blank quantities from a reference scenario,
// and a user's rate or quantity replacing them. Every rate and quantity here is invented (not the protected data.roads.rate).
const { test, expect } = require("@playwright/test");
const { openApp, cfg } = require("./helpers");

const ITEMS = ["cut", "rock", "fill", "base", "sub", "prime", "tack", "ac", "clear", "subg", "patch", "crk", "mark", "sign", "guard", "kerb", "walk", "pipe", "mas", "shl", "mill", "wall", "box", "ditch", "bridge", "light", "g15", "cb1", "gabion", "hill", "stone", "mnt", "urb"];
const rate = { at: "2026-01", base: 2026, loc: 1, sup: 5, it: Object.fromEntries(ITEMS.map(k => [k, [10, 20, 30, "ref"]])),
  kind: { ref: ["مرجع تجريبي", "Test reference"], for: ["أجنبي تجريبي", "Test foreign"] },
  ter: [{ k: "flat", ar: "أرض تجريبية", en: "Test flat", w: 9, q: { cut: 100, fill: 200, pipe: 10 } }, { k: "mount", ar: "جبل تجريبي", en: "Test mountain", w: 9, q: { cut: 500, rock: 700 } }, { k: "esc", ar: "عقبة تجريبية", en: "Test escarpment", w: 9, q: { cut: 500, rock: 700, hill: 1 } }],
  urb: { kerb: 2000, light: 10 }, sgn: 2, hw: { l: [["AC/HRA", 50], ["DBM", 50], ["GB1", 200], ["GS2", 200]], fill: 1000 }, rh: { rpot: 5, rcrk: 100, rovf: 30, rdeep: 10, rmill: 50, rovs: 50 }, rhq: { pipe: 1 } };
rate.it.dbst = [10, 20, 30, "for"];
const priced = () => { const c = JSON.parse(JSON.stringify(cfg)); c.roads.rate = rate; c.roads.cmp.prog = [{ ar: "طريق تجريبي منشور", en: "Test published road", v: 1000000, y: 2026, km: [[10, ["طول تجريبي", "Test length"]]], src: ["مصدر تجريبي", "Test source"] }];
  c.roads.cmp.award = [{ ar: "عقد تجريبي منشور", en: "Test published award", v: 500000, y: 2026, km: [[2, ["طول العقد", "Contract length"]]], src: ["جهة تجريبية", "Test body"] }];
  c.roads.cmp.list = { t: ["قائمة أسعار تجريبية", "Test rate list"], y: 2024, fx: 0.5, n: ["ملاحظة تجريبية", "Test note"], it: [["cut", 40], ["gabion", 60, 80]] };
  c.roads.cmp.ref = [{ t: "stone", c: "est", ar: "شارع حجري منشور", en: "Published stone street", v: 1100000, y: 2026, a: 50000, len: 50 / 7, s: ["رصف حجري تجريبي", "Test stone paving"], src: ["وثيقة تجريبية", "Test document"], e: { kind: "new", surf: "stone", len: 50 / 7, lanes: 2, lw: 3.5, psh: 0, gsh: 0, env: "rural", ter: "none", loc: 0 } },
    { t: "urb", c: "award", ar: "تأهيل شارع منشور", en: "Published street rehabilitation", v: 2000000, y: 2026, a: 40000, len: 4, s: ["تغطية تجريبية", "Test overlay"], src: ["وثيقة تجريبية", "Test document"], e: { kind: "rehab", scn: "sur", len: 4, lanes: 2, lw: 5, psh: 0, gsh: 0, env: "urban", ter: "flat", loc: 0 } }]; return c; };

async function openRoads(page, o = {}) {
  const errors = await openApp(page, { cfg: priced(), ...o });
  await page.evaluate(() => { const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  await page.click('#hub [data-sec="roads"]'); await page.click("#hub [data-hub-go]");
  await expect(page.locator("#roads")).toBeVisible();
  // the optional groups stay open once opened, so the tests can reach every cell
  await page.evaluate(() => document.querySelectorAll("#rd-form details").forEach(d => { d.open = true; }));
  return errors;
}
const st = page => page.evaluate(() => { const X = window.__roadsState().X; return { total: X.total, sub: X.sub, sup: X.sup, gap: X.gap, scen: X.scen, l: Object.fromEntries(X.B.lines.map(l => [l.id, { q: l.q, p: l.p, k: l.r.k, ref: l.r.ref }])) }; });
const setK = async (page, k, v) => { const el = page.locator(`#rd-form [data-rk="${k}"]`); if (await el.evaluate(e => e.tagName) === "SELECT") return el.selectOption(String(v)); await el.fill(String(v)); await el.dispatchEvent("change"); };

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
  await expect(page.locator("#rd-range")).toContainText("تقدير تخطيطي");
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
  await expect(page.locator("#rd-meth li")).toHaveCount(7);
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
  await setK(page, "inq.ic", 2); s = await st(page); expect(s.gap).toBe(1); await setK(page, "inq.ic", "");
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
