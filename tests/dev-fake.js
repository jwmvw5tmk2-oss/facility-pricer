// Shared start for the development programme tests, with invented rates (not the protected data.dev).
const { expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const { openApp, cfg } = require("./helpers");

const code = readFileSync(require("path").join(__dirname, "..", "js", "hfce-dev.js"), "utf8");
// every rate key named in the module gets the same invented price
const keys = new Set([...code.matchAll(/"[a-z0-9]+", "([a-z_0-9]+)", /g)].map(m => m[1]));
["bus13", "kit_h", "h_door", "pump_s", "pump_d", "pay_a", "pay_b", "r_stab", "r_full", "s_mgr", "s_off", "s_fld", "t_day", "venue", "t_mat", "t_prac", "allow"].concat(["c8", "c12", "c15", "c18", "t3", "t5", "t12", "lm", "ld", "ex", "bz", "bw", "bc", "bn", "b3", "fg"].map(k => "q_" + k)).forEach(k => keys.add(k));
const dev = { v: 1, rate: { base: 2026, it: Object.fromEntries([...keys].map(k => [k, [10, 20, 30, "ref"]])) }, kind: { ref: ["مرجع تجريبي", "Test reference"], pub: ["منشور تجريبي", "Test published"] },
  src: [["مصدر تجريبي", "Test source", "https://example.com/a", "2026"]], ov: { me: 5, ind: 7, cont: [10, 5, 5] },
  cmp: [{ ar: "برنامج تجريبي منشور", en: "Test published programme", url: "https://example.com/b", src: ["جهة تجريبية", "Test body"], v: 1000, y: "2025", n: ["وصف تجريبي", "Test note"], e: { type: "voc", V: { voc: { n: 40 } } } }, { ar: "مشروع تجريبي آخر", en: "Test other project", url: "https://example.com/c", src: ["جهة تجريبية", "Test body"], y: "", n: ["وصف تجريبي", "Test note"], e: { type: "sport" }, o: 1 }] };
dev.rate.it.kit_l = [10, 20, 30, "pub", 0];
const conf = () => { const c = JSON.parse(JSON.stringify(cfg)); c.dev = JSON.parse(JSON.stringify(dev)); return c; };
async function openDev(page, o = {}) {
  const errors = await openApp(page, { cfg: conf(), ...o });
  await page.evaluate(() => { const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  await page.click('#hub [data-sec="dev"]'); await page.click("#hub [data-hub-go]"); await expect(page.locator("#dvp")).toBeVisible();
  await page.evaluate(() => document.querySelectorAll("#dv-form details").forEach(d => { d.open = true; }));
  return errors;
}
const st = page => page.evaluate(() => { const X = window.__devState().X; return { sub: X.sub, total: X.total, me: X.me, ind: X.ind, cont: X.cont, cp: X.cp, gap: X.gap, eff: X.eff, conf: X.conf, rng: X.rng, l: Object.fromEntries(X.lines.map(l => [l.id, { q: l.q, p: l.p, amt: l.amt, g: l.g }])) }; });
const set = async (page, at, v) => { const el = page.locator(`#dv-form [${at}]`); if (await el.evaluate(e => e.tagName) === "SELECT") return el.selectOption(String(v)); await el.fill(String(v)); await el.dispatchEvent("change"); };
module.exports = { dev, conf, openDev, st, set };
