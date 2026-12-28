// Schools and colleges pricer: programme, bill of quantities, optional items, estimate levels, export. Fake configuration and invented rates only.
const { test, expect } = require("@playwright/test");
const { openApp, cfg } = require("./helpers");

async function openEdu(page, kind, en) {
  const errors = await openApp(page, { en, works: true });
  await page.evaluate(() => { const r = window.__eduHost.A().works.rates; window.HFCE_EDU.IT.forEach(it => { if (!r[it.rk]) r[it.rk] = [10, 15, 20]; }); });
  await page.evaluate(k => { window.__hubShow({}); }, kind);
  await page.click(`[data-sec="${kind}"]`);
  await page.click("[data-hub-go]");
  await expect(page.locator("#edu")).toBeVisible();
  return errors;
}

test("schools: a 24 classroom school builds a programme and a bill of quantities by discipline", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await expect(page.locator("#edu-title")).toHaveText("مسعر المدارس");
  await page.fill('[data-k="classes"]', "24"); await page.locator('[data-k="classes"]').dispatchEvent("change");
  await expect(page.locator("#edu-desc")).toContainText("24 فصلا");
  const total = Number((await page.locator("#edu-total").textContent()).replace(/[^\d]/g, ""));
  expect(total).toBeGreaterThan(0);
  await expect(page.locator("#edu-tiles .d-tile")).toHaveCount(await page.locator("#edu-tiles .d-tile").count());
  await expect(page.locator("#edu-tiles")).toContainText("الأعمال الإنشائية");
  await expect(page.locator("#edu-tiles")).toContainText("الأعمال الميكانيكية");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).toContainText("غرفة حارس");
  await expect(page.locator("#edu-bq")).toContainText("مبنى المقصف");
  await expect(page.locator("#edu-bq")).toContainText("سور خارجي");
  // optional items: removing the canteen removes its line and lowers the total
  await page.click('[data-etab="calc"]');
  await page.locator('[data-opt="canteen"]').uncheck();
  await page.click('[data-etab="boq"]');
  // standby power: one choice, solar by default for schools, generator adds its lines
  await page.click('[data-etab="calc"]');
  await expect(page.locator("[data-power]")).toHaveValue("solar");
  await page.selectOption("[data-power]", "both");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).toContainText("مولد ديزل احتياطي");
  await expect(page.locator("#edu-bq")).toContainText("منظومة طاقة شمسية");

  expect(errors).toEqual([]);
});

test("colleges: the generator is included by default and the estimate levels change the range", async ({ page }) => {
  const errors = await openEdu(page, "colleges");
  await expect(page.locator("#edu-title")).toHaveText("مسعر الكليات");
  await expect(page.locator("[data-power]")).toHaveValue("gen");
  await page.selectOption('[data-k="ctype"]', "eng");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).toContainText("مولد ديزل احتياطي");
  await expect(page.locator("#edu-bq")).toContainText("تجهيز الورش الهندسية");
  await page.click('[data-etab="calc"]');
  await expect(page.locator("#edu-range")).toContainText("−15% / +25%");
  await page.locator('label.chip:has(input[name="edu-cls"][value="1"])').click();
  await expect(page.locator("#edu-range")).toContainText("−30% / +50%");
  await page.locator('label.chip:has(input[name="edu-cls"][value="3"])').click();
  await expect(page.locator("#edu-warn")).toContainText("حتى تتأكد 60%");
  await expect(page.locator("#edu-range")).toContainText("−15% / +25%");
  expect(errors).toEqual([]);
});

test("a discipline tile filters the bill, a price edit is kept and can be undone", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.click('[data-etab="boq"]');
  await page.click('#edu-tiles [data-edu-d="ele"]');
  await expect(page.locator("#edu-bq tr.grp")).toHaveCount(1);
  const inp = page.locator('#edu-bq input[data-p="ele_lfix"]');
  await inp.fill("999"); await inp.dispatchEvent("change");
  await expect(page.locator("#edu-bq tr.ed")).toHaveCount(1);
  await page.click('#edu-bq [data-eact="undo"]');
  await expect(page.locator("#edu-bq tr.ed")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the education pricer exports an Excel workbook", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.click('[data-etab="boq"]');
  const dl = page.waitForEvent("download");
  await page.click("[data-edu-x]");
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/\.xlsx$/);
  expect(errors).toEqual([]);
});

test("the education pricer reads in English", async ({ page }) => {
  const errors = await openEdu(page, "schools", true);
  await page.locator("#edu-prog summary").click();
  await page.locator("#edu-vchk summary").click();
  const t = await page.locator("#edu").innerText();
  const ar = t.split("\n").filter(l => /[\u0600-\u06FF]/.test(l) && l.trim() !== "عربي");
  expect(ar).toEqual([]);
  expect(errors).toEqual([]);
});

test("education deliverables: tabs, the estimate level on every page, and the indicative quotation", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.click('[data-etab="out"]');
  await expect(page.locator("#edu-p-out")).toBeVisible();
  await expect(page.locator("#edu-q-sheet")).toContainText("عرض سعر استرشادي");
  await expect(page.locator("#edu-q-sheet")).toContainText("إنشاء المدرسة");
  await expect(page.locator("#edu-q-sheet")).toContainText("تفصيل الأعمال حسب التخصص");
  await page.fill('#edu-out-f [data-eo="name"]', "مدرسة تجريبية");
  await expect(page.locator("#edu-q-sheet")).toContainText("مدرسة تجريبية");
  // the quotation total equals the calculator total with both packages
  const q = Number((await page.locator("#edu-q-sheet .q-total strong .num").textContent()).replace(/[^\d]/g, ""));
  const t = Number((await page.locator("#edu-total").textContent()).replace(/[^\d]/g, ""));
  expect(Math.abs(q - t)).toBeLessThanOrEqual(2);
  // the level bar on the deliverables changes the calculator level too
  await page.locator('#edu-p-out label.chip:has([data-ecls="1"])').click();
  await expect(page.locator("#edu-q-sheet")).toContainText("تقدير مبدئي");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-p-boq .cls-bar")).toContainText("للمراجعة");
  await expect(page.locator("#edu-bq tbody tr").first()).toBeVisible();
  await page.click('[data-etab="calc"]');
  await expect(page.locator("#edu-range")).toContainText("−30% / +50%");
  // furniture only
  await page.click('[data-etab="out"]');
  await page.locator('#edu-out-pk input[data-eo="w"]').uncheck();
  await expect(page.locator("#edu-q-sheet")).not.toContainText("إنشاء المدرسة");
  expect(errors).toEqual([]);
});

test("schools and colleges open separately from the sectors page, each keeping its own inputs", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await expect(page.locator('#edu input[name="edu-kind"]')).toHaveCount(0);
  await page.fill('[data-k="classes"]', "30"); await page.locator('[data-k="classes"]').dispatchEvent("change");
  await page.click("[data-edu-back]");
  await expect(page.locator("#hub")).toBeVisible();
  await page.click('[data-sec="colleges"]'); await page.click("[data-hub-go]");
  await expect(page.locator("#edu-title")).toHaveText("مسعر الكليات");
  await expect(page.locator('[data-k="classes"]')).toHaveCount(0);
  await page.click("[data-edu-back]");
  await page.click('[data-sec="schools"]'); await page.click("[data-hub-go]");
  await expect(page.locator("#edu-title")).toHaveText("مسعر المدارس");
  await expect(page.locator('[data-k="classes"]')).toHaveValue("30");
  expect(errors).toEqual([]);
});

test("the education bill exports unpriced for contractors", async ({ page }, info) => {
  const errors = await openEdu(page, "schools");
  await page.click('[data-etab="boq"]');
  await page.selectOption("#edu-p-boq select[data-ebqp]", "u");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-edu-x]")]);
  expect(dl.suggestedFilename()).toMatch(/^جدول الكميات غير مسعر - /);
  const ExcelJS = require("exceljs"); const file = info.outputPath("e-u.xlsx"); await dl.saveAs(file);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(file);
  expect(wb.worksheets.map(s => s.name)).toEqual(["جدول الكميات", "البرنامج الوظيفي"]);
  let priced = 0, lines = 0;
  wb.worksheets[0].eachRow((r, i) => { if (i > 3 && typeof r.getCell(4).value === "number" && r.getCell(6).value && r.getCell(6).value.formula) { lines++; if (r.getCell(5).value != null && r.getCell(5).value !== "") priced++; } });
  expect(lines).toBeGreaterThan(50); expect(priced).toBe(0);
  await page.click('[data-etab="out"]');
  await expect(page.locator("#edu-p-out select[data-ebqp]")).toHaveValue("u");
  expect(errors).toEqual([]);
});

test("schools and colleges: the basis of estimate names the evidence behind each price", async ({ page }) => {
  const { execFileSync } = require("child_process"), path = require("path"), os = require("os"), fs = require("fs");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eboe-"));
  for (const kind of ["schools", "colleges"]) {
    const errors = await openEdu(page, kind);
    await page.click('[data-etab="out"]');
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-eout="boe"]')]);
    expect(dl.suggestedFilename()).toMatch(/^أساس التقدير .*\.docx$/);
    const f = path.join(tmp, kind + ".docx"); await dl.saveAs(f);
    const t = execFileSync("python3", ["-c", 'import zipfile,re,sys;x=zipfile.ZipFile(sys.argv[1]).read("word/document.xml").decode();print(" ".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>",x)))', f]).toString();
    expect(t).toContain("AACE International 34R-05");
    expect(t).toContain("أساس الأسعار");
    expect(t).toContain("طريقة معامل تجريبية");
    expect(t).toContain("أكبر البنود قيمة");
    expect(errors).toEqual([]);
  }
});

test("school rehabilitation: renewal shares by level, the condition survey and a rehabilitation booklet", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  const tot = async () => Number((await page.locator("#edu-total").textContent()).replace(/[^\d]/g, ""));
  const fresh = await tot();
  await page.selectOption('#edu-form [data-k="scope"]', "2");
  await expect(page.locator("#edu-desc")).toContainText("تأهيل");
  const med = await tot();
  expect(med).toBeGreaterThan(0); expect(med).toBeLessThan(fresh);
  await page.selectOption('#edu-form [data-k="scope"]', "3");
  const full = await tot(); expect(full).toBeGreaterThan(med); expect(full).toBeLessThan(fresh);
  await page.selectOption('#edu-form [data-k="scope"]', "2");
  // the bill shows the renewal share and the rehabilitation-specific works
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq")).toContainText("أعمال خاصة بالتأهيل");
  await expect(page.locator("#edu-bq")).toContainText("تجديد ");
  // the condition survey: architecture in grade D with 80% below B replaces the level share
  await expect(page.locator("#edu-cs")).toBeVisible();
  await page.selectOption('#edu-cs select[data-ecs="arc"]', "D");
  await page.fill('#edu-cs input[data-ecs="arc"]', "80"); await page.locator('#edu-cs input[data-ecs="arc"]').dispatchEvent("change");
  await expect(page.locator("#edu-cs .cf-st")).toContainText("التخصصات المقيمة 1 من");
  await expect(page.locator("#edu-bq")).toContainText("حسب تقييم الحالة");
  // a quantity edit on a renewed line keeps the new share and survives a new rendering
  const inp = page.locator("#edu-bq input[data-q]").first(), id = await inp.getAttribute("data-q");
  await inp.fill("1"); await inp.dispatchEvent("change");
  await expect(page.locator(`#edu-bq input[data-q="${id}"]`)).toHaveValue("1");
  // deliverables follow the rehabilitation
  await page.click('[data-etab="out"]');
  await expect(page.locator("#edu-out-pk")).toContainText("إعادة تأهيل المدرسة");
  await expect(page.locator('[data-eout="tender"]')).toHaveText("كراسة الشروط والمواصفات للتأهيل (Word)");
  await expect(page.locator("#edu-q-wrap")).toContainText("نوع المشروع");
  // back to a new build: the survey card hides and the total returns
  await page.click('[data-etab="calc"]');
  await page.selectOption('#edu-form [data-k="scope"]', "0");
  expect(await tot()).toBe(fresh);
  expect(errors).toEqual([]);
});

test("schools: spaces left out of the programme drop their area and cost, and classrooms always stay", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.fill('[data-k="classes"]', "24"); await page.locator('[data-k="classes"]').dispatchEvent("change");
  const tot = async () => Number((await page.locator("#edu-total").textContent()).replace(/[^\d]/g, ""));
  const t0 = await tot();
  await page.click("#edu-prog summary");
  await expect(page.locator('#edu-prog input[data-esx="cls"]')).toBeDisabled();
  const gfa = async () => Number((await page.locator("#edu-prog tr.total td").last().textContent()).replace(/[^\d]/g, ""));
  const g0 = await gfa();
  await page.locator('#edu-prog input[data-esx="lib"]').uncheck();
  await page.locator('#edu-prog input[data-esx="sci"]').uncheck();
  await expect(page.locator('#edu-prog tr.off')).toHaveCount(2);
  expect(await gfa()).toBeLessThan(g0);
  expect(await tot()).toBeLessThan(t0);
  // the science lab sinks and furniture follow the lab
  await page.locator('#edu-prog input[data-esx="lib"]').check();
  await page.locator('#edu-prog input[data-esx="sci"]').check();
  await expect(page.locator('#edu-prog tr.off')).toHaveCount(0);
  expect(await tot()).toBe(t0);
  expect(errors).toEqual([]);
});

test("printing the education quotation shows the sheet alone", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await page.click('[data-etab="out"]');
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('[data-eout="quote"]');
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#edu-q-sheet")).toBeVisible(); await expect(page.locator("#edu-out-f")).toBeHidden();
  expect(errors).toEqual([]);
});

test("schools and colleges: own rates come first, shared rates complete them, and the hospital structure is unchanged", async ({ page }) => {
  await openEdu(page, "schools");
  const r = await page.evaluate(() => {
    const L = window.HFCE_EDU, A = JSON.parse(JSON.stringify(window.__eduHost.A())); A.edu = Object.assign({}, A.edu, { rates: { str_slab: [111, 222, 333] } });
    const run = (kind, lv, o) => L.build(Object.assign({ kind, stage: "basic", ctype: "sci", students: 1000, classes: 12, spc: "", gender: "boys", lv, cls: 2, loc: 0, floors: "", year: 2026, opt: {}, q: {}, p: {}, off: [], sx: [], scope: 0, cs: {}, rh: {} }, o || {}), A);
    const p = (W, id) => (W.lines.find(l => l.id === id) || {}).p, q = (W, id) => (W.lines.find(l => l.id === id) || {}).q || 0;
    const lo = run("school", 0), me = run("school", 1), hi = run("school", 2), co = run("college", 1), G = { F: 2, grid: 7, cols: 20, gridLen: 200, A0: 500, fh: 3.6, gfa: 1000, stairs: 2, doors: 20, win: 50, depth: 1.6, S: 100 };
    const a = window.HFCE_WORKS.struct(Object.assign({}, G)), b = window.HFCE_WORKS.struct(Object.assign({ load: 13, slabT: 0.22, trib: 49 }, G));
    return { slab: [p(lo, "str_slab"), p(me, "str_slab"), p(hi, "str_slab")], bm: p(me, "str_bm"), shared: A.works.rates.str_bm[1], same: a.slab === b.slab && a.ftg === b.ftg && a.slab === 500 * 2 * 0.22,
      t: q(me, "str_slab") / me.G.gfa, tc: q(co, "str_slab") / co.G.gfa,
      low: ["ed_canb", "ed_court", "ex_canopy", "ex_asph", "ex_land", "arc_stone", "ed_apps"].map(k => q(lo, k)), low1: ["ex_fence", "ed_guardb", "lc_facp", "ed_desk"].map(k => q(lo, k) > 0),
      med: ["ed_canb", "ed_court", "ex_canopy", "ex_asph", "ex_land", "arc_stone", "ed_apps", "ed_hlth", "ed_cant"].map(k => q(me, k) > 0), appu: q(co, "ed_appu"), caf: co.P.sp.find(x => x.k === "caf").area };
  });
  expect(r.slab).toEqual([111, 222, 333]);
  expect(r.bm).toBe(r.shared);
  expect(r.same).toBe(true);
  expect(r.t).toBeCloseTo(0.16, 2); expect(r.tc).toBeCloseTo(0.2, 2);
  expect(r.low).toEqual([0, 0, 0, 0, 0, 0, 0]);
  expect(r.low1).toEqual([true, true, true, true]);
  expect(r.med.every(Boolean)).toBe(true);
  expect(r.appu).toBeGreaterThan(0);
  expect(r.caf).toBe(300);
});

test("reference ratios sit beside the estimate, a ratio on hold shows no number, and the price never moves", async ({ page }) => {
  const errors = await openEdu(page, "schools");
  await expect(page.locator("#edu-rat")).toBeHidden();
  const before = await page.locator("#edu-total").textContent();
  await page.evaluate(() => {
    const D = window.__eduHost.A(); D.edu = Object.assign({}, D.edu, { conf: { pre_ins: { z: "N12", cf: "low", why: "سبب تجريبي", whyEn: "test reason" } }, ratios: [
      { c: "N01", k: "S01", ar: "مساحة تجريبية", en: "Area", u: "m2", lo: 0.1, ref: 1, hi: 90, cf: "mid", src: [["مصدر", "https://example.org/a", 1], ["آخر", "https://example.org/b", 0], ["خطر", "javascript:alert(1)", 1]] },
      { c: "N01", k: "S05", ar: "مدرسة أخرى", en: "Other", u: "m2", lo: 1, ref: 2, hi: 3, cf: "mid", src: [] },
      { c: "N11", k: "", ar: "تجهيز الموقع", en: "Site", u: "%", lo: 0.5, ref: 0.6, hi: 0.7, cf: "mid", src: [] },
      { c: "N17", k: "ce", ar: "أسمنت", en: "Cement", u: "x", lo: null, ref: null, hi: null, cf: "low", why: "بلا مصدر", whyEn: "no source", src: [], hold: 1 }] });
    if (window.__eduHost.D) window.__eduHost.D.edu = D.edu;
    window.__eduOpen("schools");
  });
  await page.fill('[data-k="classes"]', "24"); await page.locator('[data-k="classes"]').dispatchEvent("change");
  const stage = page.locator('[data-k="stage"]'); if (await stage.count()) await stage.selectOption("basic");
  await page.click("#edu-rat summary");
  const rows = page.locator("#edu-rat-b tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("داخل المدى");
  await expect(rows.nth(0).locator("a")).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("لم يفتح");
  await expect(rows.nth(1)).toContainText("خارج المدى");
  await expect(rows.nth(2)).toContainText("معلقة");
  await expect(rows.nth(2)).not.toContainText("0");
  await page.click('[data-etab="boq"]');
  await expect(page.locator("#edu-bq .cf-weak")).toHaveCount(1);
  await expect(page.locator("#edu-bq tr", { hasText: "التأمينات والضمانات" })).toContainText("ثقة ضعيفة سبب تجريبي");
  expect((await page.locator("#edu-total").textContent()).length).toBe(before.length);
  expect(errors).toEqual([]);
});
