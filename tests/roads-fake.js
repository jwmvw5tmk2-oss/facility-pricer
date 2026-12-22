// Shared start for the roads tests with invented reference rates (not the protected data.roads.rate).
const { expect } = require("@playwright/test");
const { openApp, cfg } = require("./helpers");

const ITEMS = ["cut", "rock", "fill", "base", "sub", "prime", "tack", "ac", "clear", "subg", "patch", "crk", "mark", "sign", "guard", "kerb", "walk", "pipe", "mas", "shl", "mill", "wall", "box", "ditch", "bridge", "light", "g15", "cb1", "gabion", "hill", "stone", "mnt", "urb", "icb"];
const rate = { at: "2026-01", base: 2026, loc: 1, sup: 5, it: Object.fromEntries(ITEMS.map(k => [k, [10, 20, 30, "ref"]])),
  kind: { ref: ["مرجع تجريبي", "Test reference"], for: ["أجنبي تجريبي", "Test foreign"] },
  ter: [{ k: "flat", ar: "أرض تجريبية", en: "Test flat", w: 9, q: { cut: 100, fill: 200, pipe: 10 } }, { k: "mount", ar: "جبل تجريبي", en: "Test mountain", w: 9, q: { cut: 500, rock: 700 } }, { k: "esc", ar: "عقبة تجريبية", en: "Test escarpment", w: 9, q: { cut: 500, rock: 700, hill: 1 } }],
  urb: { kerb: 2000, light: 10 }, sgn: 2, hw: { l: [["AC/HRA", 50], ["DBM", 50], ["GB1", 200], ["GS2", 200]], fill: 1000 }, icq: { u: [100, 10], r: [10, 20], ramp: { n: 4, l: 100, w: 10, sc: 50, h: 5, g: 0.05, s: 2, t: 100 } }, ov: { t: [[10, 200, 150, 100], [100, 300, 250, 200]], f: { good: 0.9, fair: 0.8, poor: 0.5 }, b: 0.2, min: 30 }, rh: { rpot: 5, rcrk: 100, rovf: 30, rdeep: 10, rmill: 50, rovs: 50 }, rhq: { pipe: 1 } };
rate.it.dbst = [10, 20, 30, "for"];
const priced = () => { const c = JSON.parse(JSON.stringify(cfg)); c.roads.rate = rate; c.roads.cmp.prog = [{ ar: "طريق تجريبي منشور", en: "Test published road", v: 1000000, y: 2026, km: [[10, ["طول تجريبي", "Test length"]]], src: ["مصدر تجريبي", "Test source"] }];
  c.roads.cmp.award = [{ ar: "عقد تجريبي منشور", en: "Test published award", v: 500000, y: 2026, km: [[2, ["طول العقد", "Contract length"]]], src: ["جهة تجريبية", "Test body"] }];
  c.roads.cmp.list = { t: ["قائمة أسعار تجريبية", "Test rate list"], y: 2024, fx: 0.5, n: ["ملاحظة تجريبية", "Test note"], it: [["cut", 40], ["gabion", 60, 80]] };
  c.roads.cmp.icb = { t: ["جسور تقاطعات تجريبية منشورة", "Test published junction bridges"], n: ["ملاحظة جسور تجريبية", "Test bridge note"],
    it: [{ k: "ic", ar: "جسر تجريبي", en: "Test bridge", l: 100, w: 10, v: 1000000, cur: "YER", fx: 0.01, y: 2026, c: "total", src: ["وكالة تجريبية", "Test agency"] }] };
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


module.exports = { rate, priced, openRoads, st, setK };
