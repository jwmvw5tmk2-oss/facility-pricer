// Confirmation templates: download, fill as a designer or bidder would (openpyxl), upload, and the final estimate narrows.
const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const path = require("path"), os = require("os"), fs = require("fs");
const { openApp } = require("./helpers");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cf-"));
async function grab(page, sel, name) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click(sel)]);
  const f = path.join(tmp, name); await dl.saveAs(f); return f;
}
const fill = (src, mode) => { const out = src.replace(/\.xlsx$/, `-${mode}.xlsx`); execFileSync("python3", [path.join(__dirname, "fill_cf.py"), src, out, mode]); return out; };

test("quantities and quotations uploaded through the templates confirm the final estimate", async ({ page }) => {
  test.setTimeout(120000);
  const errors = await openApp(page, { works: true });
  await page.locator("#in-cls .chip").nth(2).click();
  await page.click("#t-out");
  const card = page.locator("#cf-card");
  await expect(card).toBeVisible();
  await expect(card.locator("#cf-st")).toContainText("القيمة المؤكدة بمصادر 0%");

  // a quantity without its drawing number rejects the whole file
  const q = await grab(page, "#cf-tq", "q.xlsx");
  await page.setInputFiles("#cf-file", fill(q, "q-nodwg"));
  await expect(card.locator(".cf-res.bad")).toContainText("كميات بدون رقم مخطط");
  await expect(card.locator("#cf-st")).toContainText("0%");

  await page.setInputFiles("#cf-file", fill(q, "q"));
  await expect(card.locator(".cf-res.ok")).toContainText("رفعت كميات");
  await expect(card.locator("#cf-st")).toContainText("مكتب التصميم");
  // quantities alone confirm about half the value: still detailed, on its way to final
  await page.click("#t-calc");
  await expect(page.locator("#cls-note")).toContainText("في طريقه للنهائي");
  await expect(page.locator("#k-range")).toContainText("−15% / +25%");
  await page.click("#t-out");

  const p = await grab(page, "#cf-tp", "p.xlsx");
  await page.setInputFiles("#cf-file", fill(p, "p"));
  await expect(card.locator(".cf-res.ok")).toContainText("مقاول أ");
  await page.setInputFiles("#cf-file", fill(p, "p2"));
  await expect(card.locator(".cf-tb tbody tr")).toHaveCount(2);
  await expect(card.locator("#cf-st")).toContainText("القيمة المؤكدة بمصادر 100%");

  // the average of the two quotations is in the bill, and the lowest can be chosen instead
  await page.click("#t-boq");
  const firstPrice = () => page.locator('#p-boq input[data-f="p"]:not([disabled])').first().inputValue();
  expect(await firstPrice()).toBe("150");
  await page.click("#t-out");
  await page.selectOption("#cf-meth", "min");
  await page.click("#t-boq");
  expect(await firstPrice()).toBe("100");

  // the final estimate now sits at the class 2 range
  await page.click("#t-calc");
  await expect(page.locator("#cls-note")).toContainText("البنود المؤكدة 100%");
  await expect(page.locator("#k-range")).toContainText("−5% / +10%");
  await expect(page.locator("#cls-note")).toContainText("احتياطي التصميم 0%");
  await expect(page.locator("#cls-note")).not.toContainText("في طريقه للنهائي");

  // a hand edit after the upload drops that line's confirmation
  await page.click("#t-boq");
  await page.locator('#p-boq input[data-f="p"]:not([disabled])').first().fill("120");
  await page.locator('#p-boq input[data-f="p"]:not([disabled])').first().dispatchEvent("change");
  await page.click("#t-out");
  await expect(card.locator("#cf-st")).not.toContainText("بمصادر 100%");

  // removing a quotation takes its prices out again
  await card.locator('[data-cfx^="del:"]').first().click();
  await expect(card.locator(".cf-tb tbody tr")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("the templates are protected workbooks that Excel can open, with the items locked", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  await page.click("#t-out");
  const p = await grab(page, "#cf-tp", "p.xlsx");
  const out = execFileSync("python3", ["-c", `
import openpyxl, json, sys
wb = openpyxl.load_workbook(sys.argv[1])
meta = next(ws for ws in wb.worksheets if ws["A1"].value == "FP-CF")
M = json.loads(meta["B1"].value); ws = wb[M["sheet"]]
r = M["r0"] + 1 if ws[M["cols"]["key"] + str(M["r0"])].value is None else M["r0"]
print(meta.sheet_state, ws.protection.sheet, ws[M["cols"]["name"] + str(r)].protection.locked, ws[M["cols"]["p"] + str(r)].protection.locked, ws.column_dimensions[M["cols"]["key"]].hidden)
`, p]).toString().trim();
  expect(out).toBe("hidden True True False True");
  expect(errors).toEqual([]);
});

test("schools take the same templates, and a school template cannot be uploaded into a hospital", async ({ page }) => {
  test.setTimeout(120000);
  const errors = await openApp(page, { works: true });
  await page.evaluate(() => window.__eduOpen("schools"));
  await page.click('#edu [data-etab="out"]');
  const card = page.locator("#edu-cf-card");
  await expect(card).toBeVisible();
  const q = await grab(page, "#edu-cf-tq", "eq.xlsx");
  const qf = fill(q, "q");
  await page.setInputFiles("#edu-cf-file", qf);
  await expect(card.locator(".cf-res.ok")).toContainText("رفعت كميات");
  const p = await grab(page, "#edu-cf-tp", "ep.xlsx");
  await page.setInputFiles("#edu-cf-file", fill(p, "p"));
  await expect(card.locator("#edu-cf-st")).toContainText("القيمة المؤكدة بمصادر 100%");
  // the school's quantities template is refused by the hospital pricer
  await page.evaluate(() => window.__eduClose && window.__eduClose());
  await page.evaluate(() => { document.getElementById("edu").hidden = true; document.querySelector(".app").hidden = false; });
  await page.click("#t-out");
  await page.setInputFiles("#cf-file", qf);
  await expect(page.locator("#cf-card .cf-res.bad")).toContainText("القالب لمشروع آخر");
  expect(errors).toEqual([]);
});

test("rehabilitation: a condition survey sets each discipline's renewal share, and its quantities go through the templates", async ({ page }) => {
  test.setTimeout(150000);
  const errors = await openApp(page, { works: true });
  await page.locator("#in-scope label.chip").nth(2).click();   // medium rehabilitation
  await page.locator("#in-cls .chip").nth(2).click();
  await page.click("#t-wk");
  const cs = page.locator("#wk-cs");
  await expect(cs).toBeVisible();
  await expect(cs).toContainText("NHS Estatecode");
  const tot = async () => Number((await page.locator("#wk-kpis .d-tile").nth(1).locator(".num").first().textContent()).replace(/[^\d]/g, ""));
  const before = await tot();
  // grade the architecture C with 30% below B, and structure A (no work)
  await cs.locator('select[data-k="cs:arc"]').selectOption("C");
  await expect(cs.locator('p.cf-exp')).toContainText("اكتب نسبة");
  await cs.locator('input[data-k="cs:arc"]').fill("30"); await cs.locator('input[data-k="cs:arc"]').dispatchEvent("change");
  await cs.locator('select[data-k="cs:str"]').selectOption("A");
  await expect(cs).toContainText("التخصصات المقيمة 2");
  const after = await tot();
  expect(after).not.toEqual(before);
  await expect(cs).toContainText("(FCI)");
  await cs.locator('input[data-f="csx"]').check();
  await page.click("#t-calc");
  await expect(page.locator("#sum-warn")).toContainText("إعادة البناء أو النقل (X)");

  // the rehabilitation quantities template, filled and uploaded
  await page.click("#t-out");
  const q = await grab(page, "#cf-tq", "rq.xlsx");
  await page.setInputFiles("#cf-file", fill(q, "q"));
  await expect(page.locator("#cf-card .cf-res.ok")).toContainText("رفعت كميات");
  await expect(page.locator("#cf-card #cf-st")).not.toContainText("بمصادر 0%");
  // a rehabilitation template does not fit a new-build project
  await page.click("#t-calc");
  await page.locator("#in-scope label.chip").nth(0).click();
  await page.click("#t-out");
  await page.setInputFiles("#cf-file", fill(q, "q"));
  await expect(page.locator("#cf-card .cf-res.bad")).toContainText("لنوع مشروع آخر");
  expect(errors).toEqual([]);
});

// a new drawing revision is compared with the quantities confirmed before it; the reviewer sees the largest items
test("a new drawing revision shows what changed, and the largest items list carries the evidence", async ({ page }) => {
  test.setTimeout(120000);
  const errors = await openApp(page, { works: true });
  await page.locator("#in-cls .chip").nth(2).click();
  await page.click("#t-out");
  const rv = page.locator("#rv-card");
  await expect(rv.locator("#rv-rev")).toContainText("تظهر المقارنة بعد رفع قالب كميات");
  await expect(rv.locator("#rv-top")).toContainText("تحمل");
  const q = await grab(page, "#cf-tq", "rq.xlsx");
  await page.setInputFiles("#cf-file", fill(q, "q"));
  await expect(rv.locator("#rv-rev")).toContainText("أول رفع لهذا المشروع");
  await page.setInputFiles("#cf-file", fill(q, "q2"));
  await expect(page.locator("#cf-card .cf-res.ok")).toContainText("رفعت كميات");
  const rev = rv.locator("#rv-rev");
  await expect(rev).toContainText("زادت");
  await expect(rev.locator("tbody tr.rv-gone")).toHaveCount(1);
  await expect(rev.locator("tbody tr").first()).toContainText("R1");
  await expect(rev).toContainText("R2");
  // the confirmed items now read as drawing quantities in the largest items list
  await expect(rv.locator("#rv-top")).toContainText("من المخطط");
  const f = await grab(page, "#rv-xl", "rv.xlsx");
  const out = execFileSync("python3", ["-c", "import openpyxl,sys;wb=openpyxl.load_workbook(sys.argv[1]);print('|'.join(wb.sheetnames))", f]).toString();
  expect(out).toContain("أكبر البنود"); expect(out).toContain("مقارنة نسخ المخططات");
  expect(errors).toEqual([]);
});
