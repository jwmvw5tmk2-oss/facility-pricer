// Item pricer: a fixed unit price for chosen items, freight and installation options, entered prices, the quotation, Excel and saved quotations.
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const { inflateRawSync } = require("zlib");
const { openApp } = require("./helpers");
const { conf } = require("./dev-fake");
const { roads } = (() => { try { return require("./roads-fake"); } catch (e) { return {}; } })();

const files = b => { const o = {}; let i = b.readUInt32LE(b.length - 22 + 16), n = b.readUInt16LE(b.length - 22 + 10); while (n--) { const m = b.readUInt16LE(i + 10), cs = b.readUInt32LE(i + 20), nl = b.readUInt16LE(i + 28), xl = b.readUInt16LE(i + 30), cl = b.readUInt16LE(i + 32), lo = b.readUInt32LE(i + 42), nm = b.slice(i + 46, i + 46 + nl).toString(); const s = lo + 30 + b.readUInt16LE(lo + 26) + b.readUInt16LE(lo + 28), d = b.slice(s, s + cs); o[nm] = (m ? inflateRawSync(d) : d).toString("utf8"); i += 46 + nl + xl + cl; } return o; };
// invented prices, not the protected data
const cfg = () => { const c = conf(); c.eqlib = { ortab: 131500, orlight: 100000, bed_e: 1000, desk: 500, amb_veh: 5000 }; c.eqcal = null; Object.assign(c.eqlib, { amb_str: 800, amb_vent: 4000, amb_del: 1000 }); c.pubp = { at: "2026-01-02", it: { ortab: { r: [["Test source A", 20000, 30000, "https://example.com/a"]], n: ["ملاحظة تجريبية", "Test note"] }, orlight: { r: [["Test source B", 5000, 6000, ""]] }, kit_amb: { r: [["Test source C", 2000, 3000, ""]] } } }; if (!c.types.some(t => t.en === "Equipped Ambulances")) c.types.push({ ar: "سيارات إسعاف مجهزة", en: "Equipped Ambulances", cf: 0, eq: 1000, cap: "سيارة", cat: 6, gfa: 0, unit: "سيارة" }); if (roads) c.roads = roads; return c; };
async function openItems(page, o = {}) {
  const errors = await openApp(page, { cfg: cfg(), works: true, ...o });
  await page.evaluate(() => { const c = window.__eduHost.D; window.__hub(c); window.__hubShow(c); });
  await page.locator("#hub [data-hub-items]:visible").click(); await expect(page.locator("#itp")).toBeVisible(); return errors;
}
const st = page => page.evaluate(() => { const X = window.__itemsState().X; return { n: X.n, sub: X.sub, total: X.total, parts: X.parts, rng: X.rng, gap: X.gap, l: X.lines.map(l => ({ ar: l.ar, p: l.p, q: l.q, amt: l.amt, usr: l.usr })) }; });
const add = async (page, q, k) => { await page.fill("#it-q", q); const b = page.locator(`#it-list [data-it-add="${k}"]`); await b.click(); };
const line = async (page, i, k, v) => { const e = page.locator(`#it-lines [data-itl="${k}"][data-i="${i}"]`); await e.fill(String(v)); await e.dispatchEvent("change"); await page.waitForTimeout(30); };

// prints through the button, as the user does, and counts the pages of the PDF
const pages = async page => { await page.evaluate(() => { window.print = () => {}; }); await page.click('#itp [data-itout="quote"]'); const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1"); await page.evaluate(() => window.dispatchEvent(new Event("afterprint"))); return (pdf.match(/\/Type\s*\/Page\b/g) || []).length; };

test("two items are priced from the first page with everyday words, and the unit price is the one of the equipment bill", async ({ page }) => {
  const errors = await openItems(page);
  await add(page, "طاولة العمليات", "eq:ortab"); await add(page, "لمبة العملية", "eq:orlight");
  let X = await st(page); const bill = await page.evaluate(() => window.HFCE_BOQ.I.ortab[3] * window.__eduHost.A().levels[1].eq);
  expect(X.n).toBe(2); expect(X.l[0].p).toBe(Math.round(bill)); expect(X.total).toBeCloseTo(X.l[0].p + X.l[1].p, 2);
  await line(page, 0, "q", 40); X = await st(page); expect(X.l[0].p).toBe(Math.round(bill)); expect(X.l[0].amt).toBeCloseTo(40 * X.l[0].p, 2);
  await expect(page.locator("#it-total")).toHaveText(Math.round(X.total).toLocaleString("en-US"));
  expect(errors).toEqual([]);
});

test("freight and installation come off the price and back on, and the parts add up to it", async ({ page }) => {
  await openItems(page); await add(page, "طاولة عمليات", "eq:ortab");
  const full = (await st(page)).total; let X = await st(page); expect(full).toBe(131500);
  expect(X.parts).toEqual({ n: 100000, s: 16500, i: 15000, w: 0 });
  await page.locator('[data-itop="ins"]').uncheck(); expect((await st(page)).total).toBe(116500);
  await page.locator('[data-itop="sh"]').uncheck(); X = await st(page); expect(X.total).toBe(100000); expect(X.parts.s + X.parts.i).toBe(0);
  await expect(page.locator('[data-itk="sp"]')).toBeDisabled();
  await page.locator('[data-itop="ins"]').check(); expect((await st(page)).total).toBe(115000);
  await page.locator('[data-itop="sh"]').check(); expect((await st(page)).total).toBe(full);
  const f = page.locator('[data-itk="sp"]'); await f.fill("25"); await f.dispatchEvent("change"); expect((await st(page)).total).toBe(140000);
  await page.click('#itp [data-itab="doc"]'); await expect(page.locator("#it-q-sheet")).toContainText("25% من سعر المعدة");
});

test("simple furniture has no installation share, and works do not follow the two options", async ({ page }) => {
  await openItems(page); await add(page, "مكتب مع كرسي", "eq:desk"); let X = await st(page); expect(X.parts.i).toBe(0); expect(X.parts.s).toBeGreaterThan(0);
  await page.locator("[data-it-del='0']").click(); await page.fill("#it-q", ""); await page.selectOption("#it-g", "wk.str"); await page.locator("#it-list [data-it-add]").first().click();
  X = await st(page); expect(X.l[0].p).toBe(15); expect(X.parts.w).toBe(15);
  await page.locator('[data-itop="sh"]').uncheck(); await page.locator('[data-itop="ins"]').uncheck(); expect((await st(page)).l[0].p).toBe(15);
  await page.selectOption('[data-itk="loc"]', "1"); const lf = await page.evaluate(() => window.__eduHost.A().countries.find(c => c.id === "YE").locations[1].f); expect((await st(page)).l[0].p).toBeCloseTo(15 * lf, 2);
});

test("an entered price is kept as quoted, or takes the options when it is the equipment alone; an own item needs a price", async ({ page }) => {
  await openItems(page); await add(page, "طاولة عمليات", "eq:ortab"); await line(page, 0, "p", 80000); expect((await st(page)).total).toBe(80000);
  await expect(page.locator("#it-warn")).toContainText("بدون مصدر"); await line(page, 0, "s", "عرض مورد تجريبي"); await line(page, 0, "d", "2026-12-01"); await expect(page.locator("#it-warn")).toBeHidden();
  await page.locator('#it-lines [data-itl="b"]').selectOption("n"); await page.waitForTimeout(30); expect((await st(page)).total).toBe(80000 * 1.315);
  await page.click("[data-it-own]"); await line(page, 1, "n", "بند خاص"); expect((await st(page)).gap).toBe(1); await line(page, 1, "p", 1000); await line(page, 1, "q", 3);
  const X = await st(page); expect(X.gap).toBe(0); expect(X.total).toBe(80000 * 1.315 + 3000);
});

test("every item of every section has a price at the three levels and an English name and unit", async ({ page }) => {
  await openItems(page);
  const r = await page.evaluate(() => { const L = window.HFCE_ITEMS, H = window.__eduHost, s = window.__itemsState().CT, A = H.A(), E = Object.assign({}, L.DEF); return { n: s.length, k: new Set(s.map(c => c.k)).size, sec: [...new Set(s.map(c => c.s))], bad: s.filter(c => [0, 1, 2].some(l => !(L.unit(c, l, E, A, H.D, H.idxState) > 0))).map(c => c.k), ar: s.filter(c => /[\u0600-\u06FF]/.test(c.en + c.ue)).map(c => c.k), hid: s.filter(c => /[\u200b-\u200f\u202a-\u202e\u2013\u2014«»]/.test(c.ar)).map(c => c.k) }; });
  expect(r.n).toBeGreaterThan(200); expect(r.k).toBe(r.n); expect(r.sec).toEqual(expect.arrayContaining(["eq", "wk", "dv"])); expect(r.bad).toEqual([]); expect(r.ar).toEqual([]); expect(r.hid).toEqual([]);
});

test("the quotation carries the programme logo, the items and what the prices cover, and prints on one page", async ({ page, browserName }) => {
  await openItems(page); await add(page, "طاولة عمليات", "eq:ortab"); await add(page, "كشاف عمليات", "eq:orlight"); await line(page, 0, "x", "سطح شفاف للأشعة");
  await page.click("#it-go"); const q = page.locator("#it-q-sheet"); await expect(q.locator("img.q-logo")).toHaveAttribute("src", "brand/logo-w.png");
  for (const [k, v] of [["name", "طلب تجريبي"], ["to", "جهة تجريبية"], ["valid", "30"]]) { const e = page.locator(`[data-ito="${k}"]`); await e.fill(v); await e.dispatchEvent("change"); }
  for (const t of ["عرض سعر استرشادي", "طلب تجريبي", "جهة تجريبية", "سطح شفاف للأشعة", "231,500", "الشحن والتأمين والتوصيل", "سعر الوحدة ثابت", "بدون ضرائب"]) await expect(q).toContainText(t);
  await page.click('#itp [data-itab="calc"]'); await page.locator('[data-itop="ins"]').uncheck(); await page.click('#itp [data-itab="doc"]'); await expect(q).toContainText("ولا تشمل التركيب");
  if (browserName === "chromium") expect(await pages(page)).toBe(1);
});

test("a quotation of a few items is one full page, and a longer one never leaves the symbol strip alone on the last page", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "PDF output is Chromium only");
  await openItems(page); const K = await page.evaluate(() => window.__itemsState().CT.filter(c => c.s === "eq" && c.k !== "eq:amb_veh").map(c => c.k));
  const fill = async n => { await page.click('#itp [data-itab="calc"]'); await page.evaluate(L => { window.__itemsState().E.L = L; }, [...Array(n)].map((_, i) => ({ k: K[(i * 7) % K.length], q: 2 }))); await page.click('#itp [data-itab="doc"]'); };
  const q = page.locator("#it-q-sheet");
  for (const n of [1, 4]) { await fill(n); expect(await pages(page), `${n} items`).toBe(1); }
  await expect(q).toHaveClass("q-sheet");   // the print spacing does not stay on the screen
  // the banner starts 5 mm from the top edge of the first page only
  await page.click('#itp [data-itout="quote"]'); expect(await page.evaluate(() => [...document.head.querySelectorAll("style")].some(e => /@page:first\{margin-top:5mm\}/.test(e.textContent)))).toBe(true); await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  for (const n of [14, 20]) {
    await fill(n); expect(await pages(page), `${n} items`).toBe(2);
    // without the strip the number of pages is the same, so the strip never takes a page of its own
    await page.addStyleTag({ content: "@media print{#it-q-sheet .q-foot{display:none!important}}" }).then(async h => { expect(await pages(page), `${n} items, no strip`).toBe(2); await h.evaluate(e => e.remove()); });
  }
});

test("the signatures and the symbol strip stay with the basis in every printed quotation", async ({ page }) => {
  await openItems(page); await page.emulateMedia({ media: "print" });
  expect(await page.evaluate(() => { const d = document.createElement("article"); d.className = "q-sheet"; d.innerHTML = '<footer class="q-sign"></footer><footer class="q-foot"></footer>'; document.body.append(d); return [...d.children].map(e => getComputedStyle(e).breakBefore); })).toEqual(["avoid-page", "avoid-page"]);
});

test("Excel carries live formulas, and the supplier copy has no prices", async ({ page }) => {
  await openItems(page); await add(page, "طاولة عمليات", "eq:ortab"); await line(page, 0, "q", 2); await page.click("#it-go");
  const get = async () => { const [d] = await Promise.all([page.waitForEvent("download"), page.click('[data-itout="xlsx"]')]); return { name: d.suggestedFilename(), x: Object.entries(files(readFileSync(await d.path()))).filter(([k]) => /sheet1\.xml|sharedStrings/.test(k)).map(a => a[1]).join("") }; };
  let f = await get(); expect(f.name).toMatch(/عرض سعر استرشادي .*\.xlsx$/); expect(f.x).toMatch(/ROUND\(D\d+\*E\d+,2\)/); expect(f.x).toContain("131500"); expect(f.x).toContain("263000");
  await page.check("#it-blank"); f = await get(); expect(f.name).toContain("طلب تسعير"); expect(f.x).not.toContain("131500"); expect(f.x).not.toContain("263000");
});

test("quotations are saved in the account and reopened with their options, and the draft survives a reload", async ({ page }) => {
  await openItems(page); await page.evaluate(() => { const db = []; window.__rpc = async (f, a) => { if (f === "list_my_projects") return db.map(p => Object.assign({ id: p.id, name: p.name, updated_at: "2026-12-27T00:00:00Z" }, p.t)).concat({ id: 99, name: "مستشفى", sector: "health", total: 1 }); if (f === "save_my_project") { db.push({ id: db.length + 1, name: a.p_name, i: a.p_inputs, t: a.p_totals }); return { id: db.length }; } if (f === "get_my_project") { const p = db.find(x => x.id === a.p_id); return { id: p.id, name: p.name, inputs: JSON.parse(JSON.stringify(p.i)), totals: p.t }; } }; });
  await add(page, "طاولة عمليات", "eq:ortab"); await page.locator('[data-itop="sh"]').uncheck(); const t = (await st(page)).total;
  await page.click('#itp [data-itab="prj"]'); await page.fill("#it-prj-name", "عرض تجريبي"); await page.click("#it-prj-new"); await expect(page.locator("#it-prj-rows tr")).toHaveCount(1); await expect(page.locator("#it-prj-rows")).toContainText("عرض تجريبي");
  await page.click('#itp [data-itab="calc"]'); page.on("dialog", d => d.accept()); await page.click("#it-clear"); expect((await st(page)).n).toBe(0);
  await page.click('#itp [data-itab="prj"]'); await page.click('[data-ipj="open"]'); await expect(page.locator("#it-p-calc")).toBeVisible(); const X = await st(page); expect(X.total).toBe(t); expect(X.n).toBe(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hcp-items-v1")).L.length)).toBe(1);
});

test("no sideways scroll on a phone, and English shows no Arabic", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await openItems(page, { en: true }); await add(page, "operating table", "eq:ortab");
  for (const t of ["calc", "doc", "prj"]) { await page.click(`#itp [data-itab="${t}"]`); await page.waitForTimeout(60); const r = await page.evaluate(() => { const e = document.querySelector("#itp"), v = [...e.querySelectorAll("*")].filter(x => x.offsetParent && !x.children.length && !x.closest("[lang=ar],[data-lang-toggle],select") && /[\u0600-\u06FF]/.test(x.textContent)).map(x => x.textContent); return [e.scrollWidth - e.clientWidth, v]; }); expect(r, t).toEqual([0, []]); }
});

test("the price analysis builds up to the unit price of every item, at every level and option, and never changes a price", async ({ page }) => {
  await openItems(page);
  const bad = await page.evaluate(() => { const I = window.HFCE_ITEMS, N = window.HFCE_ANALYSIS, H = window.__eduHost, A = H.A(), D = H.D, CT = window.__itemsState().CT, CX = Object.fromEntries(CT.map(c => [c.k, c])), out = [];
    for (const lv of [0, 1, 2]) for (const loc of [0, 1]) for (const year of ["", A.baseYear + 2]) for (const o of [{}, { sh: 0 }, { ins: 0 }, { sp: 30 }]) {
      const E = Object.assign({}, I.DEF, { lv, loc, year }, o, { L: CT.map(c => ({ k: c.k, q: 1, p: "" })) }), X = I.price(E, A, D, H.idxState, CX), p0 = JSON.stringify(X.lines.map(l => l.p)), R = N.analyse(X, E, A, D, H.idxState);
      if (JSON.stringify(X.lines.map(l => l.p)) !== p0 || Math.abs(R.ev.reduce((s, e) => s + e.r, 0) - 1) > 1e-6) out.push("total");
      R.lines.forEach(a => { const s = a.steps, z = s[s.length - 1]; let v = 0; s.slice(0, -1).forEach(x => { v = x.t === "add" ? v + x.v : x.t === "off" ? v : x.v; }); if (z.t !== "sum" || Math.abs(v - z.v) > Math.max(2, z.v * 0.002) || s.some(x => /NaN|undefined/.test(x.n + x.h))) out.push(a.l.c.k + " " + v + " " + z.v); }); }
    return out; });
  expect(bad).toEqual([]);
});

test("the equipped ambulance has one price in the item list and in the calculator, and its own contingency is not added twice", async ({ page }) => {
  await openItems(page); await add(page, "سيارة إسعاف مجهزة", "eq:amb"); const X = await st(page), k = await page.evaluate(() => { const A = window.__eduHost.A(); return (1 + A.scope.cont[0]) * A.levels[1].eq * (window.HFCE_BOQ.STD.YE || [])[1]; });
  const bill = 5000 + 800 + 4000 + 1000; expect(X.l[0].p).toBeGreaterThanOrEqual(Math.round(bill * k)); expect(await page.evaluate(() => window.HFCE_BOQ.I.amb[3])).toBe(bill);
  const c = page.locator('[data-itk="cont"]'); await c.fill("10"); await c.dispatchEvent("change"); expect((await st(page)).total).toBe(X.total);
  await page.click('[data-it-back]'); await page.click('#hub [data-sec="health"]'); await page.click("#hub [data-hub-go]");
  await page.evaluate(() => { const s = document.getElementById("in-type"); s.value = [...s.options].find(o => /سيارات إسعاف/.test(o.text)).value; s.dispatchEvent(new Event("change", { bubbles: true })); const n = document.getElementById("in-units"); n.value = 1; n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); });
  await expect(page.locator("#p-calc .kpi.main .num, #p-calc .kpi .num").first()).toHaveText(X.l[0].p.toLocaleString("en-US"));
  await expect(page.locator("#vchk-b")).toContainText("Test source C"); await expect(page.locator("#vchk-b")).not.toContainText("سعر المتر المربع");
});

test("the analysis step judges against published prices and supplier quotations, and goes out in Word, PDF and Excel", async ({ page, browserName }) => {
  const errors = await openItems(page); await add(page, "طاولة عمليات", "eq:ortab"); await add(page, "كشاف عمليات", "eq:orlight"); const p0 = (await st(page)).total;
  await page.locator("#it-lines [data-it-an]").first().click(); const b = page.locator("#it-an-b"), one = b.locator('[data-ita="0"]');
  await expect(one).toContainText("كيف جاء السعر"); await expect(one).toContainText("السعر معقول، داخل أسعار السوق"); await expect(one.locator('a[href="https://example.com/a"]')).toBeVisible(); await expect(b.locator('[data-ita="1"]')).toContainText("أعلى من السوق");
  await one.locator("[data-it-qadd]").click(); for (const [k, v] of [["s", "مورد تجريبي"], ["p", "100000"], ["d", "2026-02-01"]]) { const e = one.locator(`[data-itv="${k}"]`); await e.fill(v); await e.dispatchEvent("change"); await page.waitForTimeout(40); }
  await expect(one).toContainText("أعلى من عروض الموردين بنسبة 31%"); expect((await st(page)).total).toBe(p0);
  await one.locator("[data-it-use]").click(); await expect(one).toContainText("قريب من عروض الموردين"); const X = await st(page); expect(X.l[0].p).toBe(100000); expect(X.l[0].usr).toBe(true);
  const [w] = await Promise.all([page.waitForEvent("download"), page.click('#it-p-an [data-itout="word"]')]), x = files(readFileSync(await w.path()))["word/document.xml"]; expect(w.suggestedFilename()).toMatch(/^تحليل السعر .*\.docx$/); for (const t of ["مورد تجريبي", "Test source A", "15.404-1"]) expect(x).toContain(t); expect(x).not.toMatch(/undefined|NaN/);
  await page.click('#itp [data-itab="doc"]'); await expect(page.locator("#it-an-sheet")).toHaveCount(0); if (browserName === "chromium") expect(await pages(page)).toBe(1);
  await page.check("#it-an-add"); await expect(page.locator("#it-an-sheet")).toContainText("كيف جاء"); if (browserName === "chromium") expect(await pages(page)).toBeGreaterThan(1);
  const [d] = await Promise.all([page.waitForEvent("download"), page.click('[data-itout="xlsx"]')]); expect(Object.keys(files(readFileSync(await d.path()))).some(k => /sheet2\.xml$/.test(k))).toBe(true); expect(errors).toEqual([]);
});

test("the title box has one size in the quotation and in the price analysis, however long they are", async ({ page }) => {
  const css = await (await page.request.get("/index.html")).text();
  expect(css.match(/\.q-hero\{[^}]*min-height:52mm/g)).toHaveLength(1);
  expect(css).not.toMatch(/\.q-(fit|f1|f2)[^{},]*\.q-hero[^{]*\{/);
});

test("a price comes from two sources only in the words of the user: a published price or an estimate", async ({ page }) => {
  await openApp(page); const r = await page.evaluate(() => { const A = window.HFCE_ANALYSIS; return { k: Object.keys(A.EV), pub: A.EV.pub.n[0], est: A.EV.est.n[0] }; });
  expect(r.k.sort()).toEqual(["est", "oth", "pub", "quote", "usr"]); expect(r.pub).toBe("سعر معلن"); expect(r.est).toBe("تقدير");
  for (const f of ["analysis", "engine", "roads", "dev", "items"]) expect(await (await page.request.get(`/js/hfce-${f}.js`)).text(), f).not.toMatch(/قائمة (أسعار )?التطبيق|سعر مرجعي لليمن/);
});

test("the accuracy of a set: what was compared, what is near the market and the effect of the items away from it", async ({ page }) => {
  await openApp(page); const r = await page.evaluate(() => { const A = window.HFCE_ANALYSIS, L = (id, q, p) => ({ c: { id }, ar: id, en: id, q, p, v: q * p, ev: { k: "est" } });
    const K = { v: 1600, d: 300, L: [L("a", 1, 750), L("b", 2, 200), L("c", 1, 150), L("del", 1, 300)] }, D = { pubp: { at: "2026-01-01", it: { a: { r: [["x", 180, 220, "https://example.com/x"]] }, b: { r: [["y", 40, 40, "https://example.com/y"]] } } } };
    const acc = A.accuracy(K, D); return { b: acc.base, cov: acc.cov, n: acc.n, ok: acc.ok, adj: Math.round(acc.adj), mk: Math.round(acc.mk), off: acc.off.map(x => x.ar), t: A.trust({ acc }, v => String(Math.round(v))).map(x => x[0]).join(" "), s: A.brief(K.L[1])[0], none: A.accuracy(K, {}) }; });
  expect(r).toMatchObject({ b: 1600, cov: 1150, n: 2, ok: 750, adj: -100, mk: 1500, off: ["b"], s: "أعلى 33%", none: null }); expect(r.t).toContain("71.9%"); expect(r.t).toContain("ينقص سعر السيارة 100 ريال، يعني 6.3%"); expect(r.t).toContain("أعلى من المتوسط بنسبة 6.7%");
});
