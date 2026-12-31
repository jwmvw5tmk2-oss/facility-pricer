// Energy section: every type priced from its capacity, link lines, accuracy levels, rehabilitation, edits, documents and saved projects.
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const { openApp } = require("./helpers");
const { conf: base } = require("./dev-fake");

const { energy, en: ixEn } = require("./energy-fake");

const conf = () => { const c = base(); c.energy = JSON.parse(JSON.stringify(energy)); c.idx = Object.assign({}, c.idx, { en: JSON.parse(JSON.stringify(ixEn)) }); return c; };
async function open(page, o = {}) {
  const errors = await openApp(page, { cfg: conf(), ...o });
  await page.evaluate(() => { const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  await page.click('#hub [data-sec="energy"]'); await page.click("#hub [data-hub-go]"); await expect(page.locator("#egp")).toBeVisible();
  await page.evaluate(() => document.querySelectorAll("#eg-form details").forEach(d => { d.open = true; })); return errors;
}
const st = page => page.evaluate(() => { const X = window.__energyState().X; return { sub: X.sub, total: X.total, st: X.st, sv: X.sv, cont: X.cont, cp: X.cp, gap: X.gap, eff: X.eff, conf: X.conf, rng: X.rng, acc: X.acc, l: Object.fromEntries(X.lines.map(l => [l.id, { q: l.q, p: l.p, amt: l.amt, g: l.g, k: l.rk }])) }; });
const set = async (page, at, v) => { const el = page.locator(`#eg-form [${at}]`); if (await el.evaluate(e => e.tagName) === "SELECT") return el.selectOption(String(v)); await el.fill(String(v)); await el.dispatchEvent("change"); };

test("every type and every model is priced with no gap, and the total adds up", async ({ page }) => {
  const errors = await open(page), all = await page.evaluate(() => { const L = window.HFCE_ENERGY; return L.TY.filter(t => t.f.length).map(t => [t.id, (L.TP[t.id] || [0]).length]); });
  expect(all.length).toBe(8);
  for (const [t, n] of all) for (let i = 0; i < n; i++) {
    await set(page, 'data-egk="type"', t); await set(page, "data-egtp", i); const X = await st(page), w = `${t} ${i}`;
    expect(X.gap, w).toBe(0); const sub = Object.values(X.l).reduce((a, l) => a + l.amt, 0); expect(X.sub, w).toBeCloseTo(sub, 1); expect(sub, w).toBeGreaterThan(0);
    expect(X.st).toBeCloseTo(sub * 0.03, 1); expect(X.sv).toBeCloseTo(sub * 0.05, 1); expect(X.total).toBeCloseTo(sub * 1.08 * 1.15, 0);
    expect(X.rng[0]).toBeLessThan(X.rng[1]); expect(X.rng[1]).toBeLessThan(X.rng[2]);
    await expect(page.locator("#eg-total")).toHaveText(Math.round(X.total).toLocaleString("en-US"));
  }
  expect(errors).toEqual([]);
});

test("the technology, voltage and circuits choose the rate, and the link adds a bay at each end from 132 kV", async ({ page }) => {
  await open(page); await set(page, 'data-egf="cap"', 80); await set(page, 'data-egf="tc"', "c"); let X = await st(page); expect(X.l.plant).toMatchObject({ q: 80, k: "g_c" });
  await set(page, 'data-egf="ln"', 12); X = await st(page); expect(X.l.lk_l).toMatchObject({ q: 12, k: "mv" }); expect(X.l.lk_b).toBeUndefined();
  await set(page, 'data-egf="lv"', "132"); await set(page, 'data-egf="lc"', "2"); X = await st(page); expect(X.l.lk_l).toMatchObject({ q: 12, k: "ol132_2" }); expect(X.l.lk_b).toMatchObject({ q: 4, k: "bay132" });
  await set(page, 'data-egf="fs"', 12000); expect((await st(page)).l.fst.k).toBe("tk_l"); await set(page, 'data-egf="fs"', 900); expect((await st(page)).l.fst.k).toBe("tk_s");
  await set(page, 'data-egf="sp"', 2); X = await st(page); expect(X.l.spare.amt).toBeCloseTo(X.l.plant.amt * 0.02, 0);
  await set(page, 'data-egk="type"', "sub"); await set(page, 'data-egf="nb"', 7); X = await st(page); expect(X.l.bay.q).toBe(3); expect(X.l.trf).toMatchObject({ q: 2, k: "tr132" });
  await set(page, 'data-egf="vs"', "33"); X = await st(page); expect(X.l.trf).toMatchObject({ q: 126, k: "tr33" });
});

test("a diesel plant is priced as generator sets and balance of plant", async ({ page }) => {
  await open(page); await set(page, 'data-egf="tc"', "d"); await set(page, 'data-egf="cap"', 20); const X = await st(page); expect(X.l.plant).toMatchObject({ q: 20, k: "g_dg" }); expect(X.l.bop).toMatchObject({ q: 20, k: "g_db" });
  await set(page, 'data-egk="type"', "gen"); await set(page, 'data-egf="tc"', "p"); const Z = await st(page); expect(Z.l.plant).toMatchObject({ q: 20, k: "g_p" }); expect(Z.l.bop).toBeUndefined();
  await set(page, 'data-egk="type"', "rehab"); await set(page, 'data-egf="as"', "gd"); const Y = await st(page); expect([Y.l.rh0.k, Y.l.rh1.k]).toEqual(["g_dg", "g_db"]);
});

test("an official index moves the rates it is linked to, and no others, and is listed with its releases", async ({ page }) => {
  await open(page); await set(page, 'data-egf="tc"', "d"); const X = await st(page), it = energy.rate.it; expect(X.l.plant.p).toBeCloseTo(it.g_dg[1] * 3.75 * 1.1, 2); expect(X.l.bop.p).toBeCloseTo(it.g_db[1] * 3.75, 2);
  await expect(page.locator("#eg-ix")).toContainText("+10.0%"); await expect(page.locator("#eg-ix tbody tr.on")).toHaveCount(1);
  const names = await page.evaluate(() => JSON.stringify(window.HFCE_ENERGY.TP)); expect(names).not.toMatch(/إسعافية|محطة[^"]*متوسطة|تأهيل متوسط|Emergency|Medium (heavy|plant|rehab)/);
});

test("rehabilitation is the chosen share of a new asset", async ({ page }) => {
  await open(page); await set(page, 'data-egk="type"', "rehab"); await set(page, 'data-egf="sz"', 40); await set(page, 'data-egf="pc"', 25); let X = await st(page); expect(X.l.rh0).toMatchObject({ q: 10, k: "g_h" });
  await set(page, 'data-egf="as"', "pv"); X = await st(page); expect([X.l.rh0.k, X.l.rh1.k, X.l.rh2.k]).toEqual(["pv_eq", "pv_bos", "pv_sc"]);
});

test("the accuracy level sets the risk allowance and band; level 4 needs confirmed rates", async ({ page }) => {
  page.on("dialog", d => d.accept("سبب")); await open(page); await set(page, 'data-egk="type"', "bess");
  const lv = v => page.locator('#eg-form [data-egest]').selectOption(String(v)); await lv(1); let X = await st(page); expect(X.cp).toBe(25); expect(X.acc).toEqual([30, 50]);
  await lv(3); X = await st(page); expect(X.cp).toBe(10); await lv(4); X = await st(page); expect(X.eff).toBe(3); expect(X.cp).toBe(10);
  await page.click('#egp [data-gtab="boq"]'); await page.click("#eg-edit");
  const cell = async (k, id, v) => { const c = page.locator(`#eg-bq [data-egl="${k}"][data-id="${id}"]`); await c.fill(v); await c.dispatchEvent("change"); await page.waitForTimeout(30); };
  await cell("p", "bess", "900"); expect((await st(page)).conf).toBe(0); await cell("s", "bess", "عرض تجريبي"); await cell("d", "bess", "2026-12-01"); X = await st(page); expect(X.eff).toBe(4); expect(X.cp).toBe(5); expect(X.acc).toEqual([5, 10]);
  await cell("q", "bess", "10"); expect((await st(page)).l.bess.amt).toBe(9000);
});

test("location and year move the rates, and removed scope takes its line off the total", async ({ page }) => {
  await open(page); const a = await st(page); await set(page, 'data-egk="pl"', "marib"); const b = await st(page); expect(b.l.plant.p / a.l.plant.p).toBeCloseTo(1.1, 2);
  const r = await page.evaluate(() => { const L = window.HFCE_ENERGY, D = window.__eduHost.D.energy, f = y => L.price(Object.assign({}, L.DEF, { year: y }), D, { esc: 0.1, locs: [] }).lines[0].p; return [f(""), f(2028)]; }); expect(r[1] / r[0]).toBeCloseTo(1.21, 3);
  await page.locator('#eg-form [data-egsc="rk"]').uncheck({ force: true }); expect((await st(page)).cont).toBe(0); await page.locator('#eg-form [data-egsc="sv"]').uncheck({ force: true }); expect((await st(page)).sv).toBe(0);
});

test("published projects open in the calculator, and one with no published value shows none", async ({ page }) => {
  page.on("dialog", d => d.accept()); await open(page); await page.click('#egp [data-gtab="pub"]'); await expect(page.locator("#eg-pub tbody tr")).toHaveCount(2); await expect(page.locator("#eg-pub tbody tr").nth(1)).toContainText("لم تنشر");
  await page.locator('#eg-pub [data-egload="0"]').click(); const X = await st(page); expect(X.l.pv_eq.q).toBe(7);
});

test("Excel, quotation and basis of estimate are produced in both languages", async ({ page }) => {
  for (const en of [false, true]) {
    const errors = await open(page, { en }); await page.click('#egp [data-gtab="doc"]'); await page.locator('#eg-doc-f [data-ego="name"]').fill("Test 1"); await page.locator('#eg-doc-f [data-ego="name"]').dispatchEvent("change");
    await expect(page.locator("#eg-q-sheet .q-table").first()).toBeVisible(); const t = await page.locator("#eg-q-sheet").innerText(); expect(t).toContain("Test 1"); expect(t).not.toMatch(/undefined|NaN|\[object/);
    if (en) expect(t.replace(/البرنامج السعودي لتنمية وإعمار اليمن/g, "")).not.toMatch(/[\u0600-\u06FF]/);
    for (const k of ["boq", "boe"]) { const [d] = await Promise.all([page.waitForEvent("download"), page.click(`#egp [data-gout="${k}"]`)]); expect(readFileSync(await d.path()).length).toBeGreaterThan(3000); }
    for (const k of ["calc", "boq", "pub", "out"]) { await page.click(`#egp [data-gtab="${k}"]`); const x = await page.locator(`#eg-p-${k}`).innerText(); expect(x, k).not.toMatch(/undefined|NaN/); if (en) expect(x, k).not.toMatch(/[\u0600-\u06FF]/); }
    expect(errors).toEqual([]);
  }
});

test("an account without the energy rates sees a clear message, not an error", async ({ page }) => {
  const c = conf(); delete c.energy; const errors = await openApp(page, { cfg: c }); await page.evaluate(() => window.__energyOpen()); await expect(page.locator("#eg-form .warn")).toBeVisible(); expect(errors).toEqual([]);
});
