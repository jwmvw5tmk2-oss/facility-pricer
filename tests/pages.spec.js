// Every page of every section: text fills its card, boxes fill their rows, and on a phone nothing is cut or scrolled sideways. Fake configuration only.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");
const { priced } = require("./roads-fake"), { dev } = require("./dev-fake"), { energy } = require("./energy-fake"), both = () => Object.assign(priced(), { dev, energy });
const ROOT = { health: ".app", schools: "#edu", colleges: "#edu", roads: "#roads", dev: "#dvp", energy: "#egp" };
async function each(page, sec, fn, o = {}) {
  await openApp(page, { cfg: both(), works: false, ...o });
  await page.evaluate(() => { document.documentElement.dataset.theme = "light"; const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  if (sec !== "health") await page.click(`#hub [data-sec="${sec}"]`);
  await page.click("#hub [data-hub-go]");
  for (const t of await page.locator(`${ROOT[sec]} [role=tab]`).all()) { if (!(await t.isVisible())) continue; await t.click(); await page.waitForTimeout(250); await fn((await t.textContent()).trim()); }
}
for (const sec of Object.keys(ROOT)) {
  for (const en of [false, true]) test(`${sec}: nothing is cut at phone width (${en ? "en" : "ar"})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await each(page, sec, async name => {
      const bad = await page.evaluate(root => { const W = document.documentElement.clientWidth, o = [];
        for (const e of document.querySelectorAll(root + " *")) {
          if (!e.getClientRects().length || e.closest(".q-sheet,svg")) continue; const b = e.getBoundingClientRect(), c = getComputedStyle(e);
          if (b.width && (b.left < -2 || b.right > W + 2) && !/absolute|fixed/.test(c.position)) o.push(`out: ${e.tagName}#${e.id}.${e.className}`);
          else if (e.matches(".tablewrap,table,.card") && e.scrollWidth > e.clientWidth + 3) o.push(`cut: ${e.tagName}#${e.id}.${e.className}`);
        } return o.slice(0, 5); }, ROOT[sec]);
      expect(bad, name).toEqual([]);
    }, { en });
  });
  test(`${sec}: text and boxes reach both edges of the page on a computer`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await each(page, sec, async name => {
      const bad = await page.evaluate(root => { const o = [], inner = p => { const c = getComputedStyle(p); return p.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); };
        for (const e of document.querySelectorAll(`${root} .card p,${root} .card ol,${root} .card ul,${root} .bq-basis`)) { if (!e.offsetParent || e.closest(".q-sheet,.vchk") || !/^(block|grid)$/.test(getComputedStyle(e.parentElement).display) || getComputedStyle(e.parentElement).display === "grid" && e.parentElement.children.length > 1 && !e.matches(".rd-meth ol")) continue; if (e.offsetWidth < inner(e.parentElement) - 60) o.push(`narrow: ${e.tagName}#${e.id}.${e.className}`); }
        for (const g of document.querySelectorAll([".wk-disc", ".edu-tiles", ".d-kpis", ".bq-drv", ".out-docs", ".out-pks", ".ix-g"].map(q => `${root} ${q}`).join())) {
          const it = [...g.children].filter(e => e.offsetParent); if (!g.offsetParent || !it.length) continue; const a = g.getBoundingClientRect(), z = it.reduce((m, e) => { const r = e.getBoundingClientRect(); return r.bottom > m.b + 4 ? { b: r.bottom, l: r.left } : r.bottom > m.b - 4 ? { b: m.b, l: Math.min(m.l, r.left) } : m; }, { b: -1e9, l: 1e9 });
          if (z.l - a.left - parseFloat(getComputedStyle(g).paddingLeft) > 3) o.push(`gap at the end of: ${g.className}#${g.id}`); }
        return o.slice(0, 5); }, ROOT[sec]);
      expect(bad, name).toEqual([]);
    });
  });
}
