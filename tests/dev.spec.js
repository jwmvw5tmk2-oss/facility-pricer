// Development programmes section: price from type and size, budget categories, estimate types, edits, documents and saved projects.
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const { inflateRawSync } = require("zlib");
const { openDev, st, set, conf } = require("./dev-fake");

const files = b => { const o = {}; let i = b.readUInt32LE(b.length - 22 + 16), n = b.readUInt16LE(b.length - 22 + 10); while (n--) { const m = b.readUInt16LE(i + 10), cs = b.readUInt32LE(i + 20), nl = b.readUInt16LE(i + 28), xl = b.readUInt16LE(i + 30), cl = b.readUInt16LE(i + 32), lo = b.readUInt32LE(i + 42), nm = b.slice(i + 46, i + 46 + nl).toString(); const s = lo + 30 + b.readUInt16LE(lo + 26) + b.readUInt16LE(lo + 28), d = b.slice(s, s + cs); o[nm] = (m ? inflateRawSync(d) : d).toString("utf8"); i += 46 + nl + xl + cl; } return o; };
const save = async (page, sel) => { const [d] = await Promise.all([page.waitForEvent("download"), page.click(sel)]); return { name: d.suggestedFilename(), f: files(readFileSync(await d.path())) }; };

test("every programme type is priced at once with no gap, and the total adds up", async ({ page }) => {
  const errors = await openDev(page), types = await page.evaluate(() => window.HFCE_DEV.TY.map(t => t.id));
  expect(types.length).toBe(15);
  for (const t of types) {
    await set(page, 'data-dvk="type"', t); const X = await st(page);
    expect(X.gap, t).toBe(0); expect(X.total, t).toBeGreaterThan(0);
    const sub = Object.values(X.l).reduce((a, l) => a + l.amt, 0); expect(X.sub).toBeCloseTo(sub, 1);
    expect(X.me).toBeCloseTo(sub * 0.05, 1); expect(X.ind).toBeCloseTo((sub + X.me) * 0.07, 1); expect(X.total).toBeCloseTo((sub + X.me + X.ind) * 1.05, 1);
    expect(X.rng[0]).toBeLessThan(X.rng[1]); expect(X.rng[1]).toBeLessThan(X.rng[2]);
    await expect(page.locator("#dv-total")).toHaveText(Math.round(X.total).toLocaleString("en-US"));
  }
  expect(errors).toEqual([]);
});

test("quantities follow the inputs, and location, level, year and index move the right rates", async ({ page }) => {
  await openDev(page); await set(page, 'data-dvk="type"', "voc"); await set(page, 'data-dvf="n"', 60); await set(page, 'data-dvf="d"', 10);
  let X = await st(page); expect(X.l.tec_t.q).toBe(30); expect(X.l.tec_a.q).toBe(600); expect(X.l.kl.q + X.l.km.q + X.l.kh.q).toBe(60); expect(X.l.tec_t.p).toBe(75);
  await page.locator('#dv-form [data-dvlv="2"]').check({ force: true }); expect((await st(page)).l.tec_t.p).toBe(112.5);
  await page.locator('#dv-form [data-dvlv="1"]').check({ force: true }); await set(page, 'data-dvk="type"', "water"); const a = await st(page); await set(page, 'data-dvk="loc"', 1); const b = await st(page);
  expect(b.l.pv.p / a.l.pv.p).toBeCloseTo(1.1, 2); expect(b.l.tm_o.p).toBe(a.l.tm_o.p);
  const r = await page.evaluate(() => { const L = window.HFCE_DEV, D = window.__eduHost.D.dev, e = Object.assign({}, L.DEF, { type: "water" }), f = x => Object.fromEntries(L.price(Object.assign({}, e, x.e), D, x).lines.map(l => [l.id, l.p])), ix = { cci: { base: { m: "2026-01", v: 100 }, now: { m: "2026-10", v: 110 } } };
    return { a: f({ esc: 0.1, locs: [] }), i: f({ esc: 0.1, locs: [], ix }), y: f({ esc: 0.1, locs: [], e: { year: 2027 } }) }; });
  expect(r.i.drill).toBeCloseTo(r.a.drill * 1.1, 2); expect(r.i.pv).toBe(r.a.pv); expect(r.y.pv).toBeCloseTo(r.a.pv * 1.1, 2);
});

test("a preliminary estimate ignores the details and edits; a final one needs confirmed rates", async ({ page }) => {
  page.on("dialog", d => d.accept("سبب")); await openDev(page); await set(page, 'data-dvk="type"', "event"); await set(page, 'data-dvf="bt"', 5); expect((await st(page)).l.bt.q).toBe(5);
  await page.locator('#dv-form [data-dvest="1"]').check({ force: true }); let X = await st(page); expect(X.l.bt).toBeUndefined(); expect(X.cp).toBe(10);
  await page.locator('#dv-form [data-dvest="3"]').check({ force: true }); X = await st(page); expect(X.eff).toBe(2);
  await page.click('#dvp [data-dtab="boq"]'); await page.click("#dv-edit");
  const cell = async (k, id, v) => { const c = page.locator(`#dv-bq [data-dvl="${k}"][data-id="${id}"]`); await c.fill(v); await c.dispatchEvent("change"); await page.waitForTimeout(30); };
  await cell("p", "hos", "1000"); expect((await st(page)).conf).toBe(0);
  await cell("s", "hos", "عرض تجريبي"); await cell("d", "hos", "2026-12-01"); X = await st(page); expect(X.conf).toBeGreaterThan(0.9); expect(X.eff).toBe(3); expect(X.cp).toBeLessThan(5); expect(X.l.hos.amt).toBe(900000);
  await cell("q", "hos", "10"); expect((await st(page)).l.hos.amt).toBe(10000);
});

test("an added item without a rate is a visible gap, then counts once priced, and can be deleted", async ({ page }) => {
  await openDev(page); await set(page, 'data-dvk="type"', "own"); const t0 = (await st(page)).sub;
  await page.click('#dvp [data-dtab="boq"]'); await page.click("#dv-edit"); await page.click("#dv-add"); expect((await st(page)).gap).toBe(1); await expect(page.locator("#dv-bq tr.gap")).toHaveCount(1);
  const c = page.locator('#dv-bq [data-dvl="p"][data-id="x0"]'); await c.fill("500"); await c.dispatchEvent("change"); await page.waitForTimeout(30); let X = await st(page); expect(X.gap).toBe(0); expect(X.sub).toBeCloseTo(t0 + 500, 1);
  const n = page.locator('#dv-bq [data-dvl="n"][data-id="x0"]'); await n.fill('<img src=x onerror="window.__x=1">'); await n.dispatchEvent("change"); await page.waitForTimeout(50); expect(await page.evaluate(() => window.__x)).toBeUndefined();
  await page.click("[data-dvdel]"); expect((await st(page)).sub).toBeCloseTo(t0, 1);
});

test("Excel priced and unpriced, Word and the quotation carry the estimate", async ({ page }) => {
  const errors = await openDev(page); await page.click('#dvp [data-dtab="doc"]'); await page.fill('[data-dvo="name"]', "برنامج تجريبي"); await page.locator('[data-dvo="name"]').dispatchEvent("change"); const X = await st(page);
  await expect(page.locator("#dv-q-sheet")).toContainText("برنامج تجريبي"); await expect(page.locator("#dv-q-sheet .q-total")).toContainText(Math.round(X.total).toLocaleString("en-US"));
  let x = await save(page, '#dvp [data-dout="boq"]'); const s1 = x.f["xl/worksheets/sheet1.xml"]; expect(x.name).toContain("برنامج تجريبي"); expect(s1).toContain("ROUND(D"); expect(s1).toContain(String(Math.round(X.total * 100) / 100)); expect(Object.keys(x.f).filter(k => /sheet\d+\.xml$/.test(k)).length).toBe(2);
  await page.locator('#dv-p-doc [data-dvbqp]').selectOption("u"); x = await save(page, '#dvp [data-dout="boq"]'); expect(Object.keys(x.f).filter(k => /sheet\d+\.xml$/.test(k)).length).toBe(1); const all = Object.values(x.f).join(""); expect(all).not.toContain("مرجع تجريبي"); expect(all).not.toContain(">75<");
  x = await save(page, '#dvp [data-dout="boe"]'); expect(x.name).toMatch(/\.docx$/); expect(x.f["word/document.xml"]).toContain("GAO-20-195G"); expect(x.f["word/document.xml"]).not.toMatch(/undefined|NaN/);
  expect(errors).toEqual([]);
});

test("a programme is saved, reopened, updated, renamed and deleted", async ({ page }) => {
  await openDev(page); page.on("dialog", d => d.type() === "prompt" ? d.accept("اسم جديد") : d.accept());
  await page.evaluate(() => { const db = window.__db = { rows: [{ id: 9, name: "طريق", inputs: {}, totals: { sector: "roads" } }], seq: 20 }, f = id => db.rows.find(x => x.id === id);
    window.__rpc = async (fn, a) => { if (fn === "list_my_projects") return db.rows.map(p => ({ id: p.id, name: p.name, ...p.totals, updated_at: new Date().toISOString() })); if (fn === "save_my_project") { if (a.p_id == null) { db.rows.push({ id: ++db.seq, name: a.p_name, inputs: a.p_inputs, totals: a.p_totals }); return { id: db.seq }; } Object.assign(f(a.p_id), { name: a.p_name, inputs: a.p_inputs, totals: a.p_totals }); return { id: a.p_id }; }
      if (fn === "get_my_project") return JSON.parse(JSON.stringify(f(a.p_id))); if (fn === "rename_my_project") { f(a.p_id).name = a.p_name; return {}; } if (fn === "delete_my_project") { db.rows = db.rows.filter(x => x.id !== a.p_id); return null; } }; });
  await set(page, 'data-dvk="type"', "women"); await set(page, 'data-dvf="n"', 77); const t = (await st(page)).total; await page.click('#dvp [data-dtab="prj"]'); await page.fill("#dv-prj-name", "تمكين"); await page.click("#dv-prj-new");
  await expect(page.locator("#dv-prj-rows tr")).toHaveCount(1); expect(await page.evaluate(() => window.__db.rows[1].totals.sector)).toBe("dev");
  await page.click('#dvp [data-dtab="calc"]'); await set(page, 'data-dvk="type"', "sport"); await expect(page.locator("#dv-unsaved")).toBeVisible(); await page.click('#dvp [data-dtab="prj"]'); await page.click('[data-dpj="open"]'); await expect(page.locator("#dv-p-calc")).toBeVisible(); expect((await st(page)).total).toBeCloseTo(t, 1);
  await page.click('#dvp [data-dtab="prj"]'); await page.click('[data-dpj="ren"]'); await expect(page.locator("#dv-prj-rows")).toContainText("اسم جديد"); await page.click('[data-dpj="del"]'); await expect(page.locator('[data-dpj="open"]')).toHaveCount(0);
});

test("English shows no Arabic, and the pages fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await openDev(page, { en: true });
  for (const ty of await page.evaluate(() => window.HFCE_DEV.TY.map(t => t.id))) { await page.click('#dvp [data-dtab="calc"]'); await set(page, 'data-dvk="type"', ty);
    for (const t of ["calc", "boq", "doc", "pub", "out", "prj"]) { await page.click(`#dvp [data-dtab="${t}"]`); if (t === "prj") await page.waitForTimeout(30);
      const r = await page.evaluate(() => { const c = document.getElementById("dvp").cloneNode(true); c.querySelectorAll("[data-lang-toggle],.q-org,select option:not(:checked)").forEach(e => e.remove()); const w = document.createTreeWalker(document.getElementById("dvp"), 4), o = []; for (let n; (n = w.nextNode());) { const p = n.parentElement; if (/[\u0600-\u06FF]/.test(n.data) && p.offsetParent && !p.closest("[data-lang-toggle],.q-org") && !p.closest("[data-dvk=loc]")) o.push(n.data.trim()); } return { o, x: document.getElementById("dvp").scrollWidth - document.getElementById("dvp").clientWidth }; });
      expect(r.o, `${ty} ${t}`).toEqual([]); expect(r.x, `${ty} ${t}`).toBeLessThanOrEqual(0); } }
});

test("without the protected rates the section says so and shows no price", async ({ page }) => {
  const c = conf(); delete c.dev; const errors = await openDev(page, { cfg: c }); await expect(page.locator("#dv-form .warn")).toBeVisible(); await expect(page.locator("#dv-total")).toHaveText(""); expect(errors).toEqual([]);
});

test("published programmes show their source and value, and open in the calculator with the published size", async ({ page }) => {
  page.on("dialog", d => d.accept()); const errors = await openDev(page); await set(page, 'data-dvk="type"', "event"); await page.click('#dvp [data-dtab="pub"]');
  const r = page.locator("#dv-pub tbody tr"); await expect(r).toHaveCount(2); await expect(r.nth(0)).toContainText("3,750"); await expect(r.nth(0).locator('a[href="https://example.com/b"]')).toHaveCount(1); await expect(r.nth(1)).toContainText("لم تنشر"); await expect(r.nth(1).locator("td").nth(3)).toHaveText("");
  const shown = (await r.nth(0).locator("td").nth(3).textContent()).trim(); await r.nth(0).locator("[data-dvload]").click();
  await expect(page.locator("#dv-p-calc")).toBeVisible(); await expect(page.locator("#dv-total")).toHaveText(shown); await expect(page.locator('#dv-form [data-dvf="n"]')).toHaveValue("40"); expect(errors).toEqual([]);
});

test("the model fills the usual sizes, the governorate sets the location class, and the scope adds or removes its parts", async ({ page }) => {
  await openDev(page); await set(page, 'data-dvk="type"', "water"); await set(page, 'data-dvf="nw"', 2); expect((await st(page)).l.drill.q).toBe(400);
  await page.locator("#dv-form [data-dvtp]").selectOption("1"); let X = await st(page); expect(X.l.drill.q).toBe(2000); expect(X.l.net).toBeUndefined(); await expect(page.locator('#dv-form [data-dvf="nw"]')).toHaveAttribute("placeholder", "10");
  await set(page, 'data-dvk="pl"', "socotra"); await expect(page.locator('#dv-form [data-dvk="loc"]')).toHaveValue("2"); await expect(page.locator("#dv-desc")).toContainText("سقطرى"); X = await st(page);
  expect(X.l.com_t).toBeDefined(); for (const k of ["tr", "tm", "me", "ind"]) await page.locator(`#dv-form [data-dvsc="${k}"]`).uncheck({ force: true });
  const Y = await st(page); expect(Y.l.com_t).toBeUndefined(); expect(Y.l.tm_c).toBeUndefined(); expect(Y.me).toBe(0); expect(Y.ind).toBe(0); expect(Y.total).toBeLessThan(X.total); await expect(page.locator("#dv-warn")).toBeHidden();
});

test("every model of every type is priced with no gap", async ({ page }) => {
  await openDev(page);
  const bad = await page.evaluate(() => { const L = window.HFCE_DEV, D = window.__eduHost.D.dev, o = []; for (const t of L.TY) (L.TP[t.id] || []).forEach((m, i) => { for (const k of Object.keys(m[2])) if (!t.f.some(f => f.k === k)) o.push(`${t.id} ${i} ${k}`); const X = L.price(Object.assign({}, L.DEF, { type: t.id, P: { [t.id]: i } }), D, { locs: [] }); if (X.gap || !(X.total > 0)) o.push(`${t.id} ${i}`); }); return o; });
  expect(bad).toEqual([]);
});

test("Socotra takes its own location class when the settings have one, and the remote class otherwise", async ({ page }) => {
  await openDev(page, {}); const g = await page.evaluate(() => { const L = window.HFCE_DEV, z = L.GOV.find(x => x[0] === "socotra"), l = n => Array.from({ length: n }, () => ({})); return [L.govLoc(z, l(3)), L.govLoc(z, l(4)), L.govLoc(L.GOV.find(x => x[0] === "saada"), l(4)), L.govLoc(L.GOV.find(x => x[0] === "aden"), l(4))]; });
  expect(g).toEqual([2, 3, 2, 0]);
});

test("a bulldozer is priced by its origin, the Chinese one apart from the Japanese or Western one", async ({ page }) => {
  await openDev(page); await set(page, 'data-dvk="type"', "clean"); const a = await st(page);
  await set(page, 'data-dvf="bw"', 2); const b = await st(page);
  expect(b.l.bw.q).toBe(2); expect(b.l.bz ? b.l.bz.q : 0).toBe(0); expect(b.gap).toBe(0); expect(b.sub).toBeGreaterThan(a.sub);
  expect(await page.evaluate(() => { const t = window.HFCE_DEV.TY.find(x => x.id === "clean"), v = Object.fromEntries(t.f.map(f => [f.k, 0])); v.bw = 2; return t.ben[2](v); })).toBe(2);
});
