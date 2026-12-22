// Roads deliverables, in the same shape as the health and education pricers: the document data, an indicative quotation that
// equals the calculator, the bill priced or unpriced for contractors, and a basis of estimate naming the evidence.
// The rates here are invented (roads-fake), not the protected data.roads.rate.
const { test, expect } = require("@playwright/test");
const { openRoads, st, setK } = require("./roads-fake");
const num = t => Number(String(t).replace(/[^\d.-]/g, ""));
const docTab = async page => { await page.click('#roads [data-rtab="doc"]'); await expect(page.locator("#rd-p-doc")).toBeVisible(); };
const setD = async (page, k, v) => { const el = page.locator(`#rd-doc-f [data-rdo="${k}"]`); await el.fill(String(v)); await el.dispatchEvent("change"); };

test("the indicative quotation carries the document data and equals the calculator total, group by group", async ({ page }) => {
  const errors = await openRoads(page);
  await setK(page, "inq.bridge", 500);
  const s = await st(page), total = Math.round(s.total);
  await docTab(page);
  await setD(page, "name", "طريق تجريبي للاختبار"); await setD(page, "by", "مهندس تجريبي"); await setD(page, "valid", 90); await setD(page, "gov", "حضرموت");
  const q = page.locator("#rd-q-sheet");
  await expect(q.locator("h1")).toHaveText("عرض سعر استرشادي");
  for (const t of ["طريق تجريبي للاختبار", "مهندس تجريبي", "90 يوما", "محافظة حضرموت", "طريق بين المدن", "طريق جديد", "بدون ضرائب", "تكلفة الكيلومتر", "AACE"]) await expect(q).toContainText(t);
  expect(num(await q.locator(".q-total strong .num").textContent())).toBe(total);
  expect(num(await q.locator(".q-table tfoot td.n").first().textContent())).toBe(total);
  // the rows of the summary add up to the total, within the rounding of each row
  const rows = await q.locator(".q-table").first().locator("tbody tr:not(.grp) td.n").allTextContents();
  expect(Math.abs(rows.map(num).reduce((a, b) => a + b, 0) - total)).toBeLessThanOrEqual(rows.length);
  // the reference number is generated until one is entered, and the entered one is kept
  await expect(q.locator(".q-meta")).toContainText(/RD-\d{8}-\d{4}/);
  await setD(page, "ref", "SDRPY-RD-7"); await expect(q.locator(".q-meta")).toContainText("SDRPY-RD-7");
  // the data stays with the draft
  await page.click('#roads [data-rtab="calc"]'); await docTab(page);
  await expect(page.locator('#rd-doc-f [data-rdo="by"]')).toHaveValue("مهندس تجريبي");
  expect(errors).toEqual([]);
});

test("printing the quotation shows the sheet alone", async ({ page }) => {
  const errors = await openRoads(page);
  await docTab(page);
  await page.evaluate(() => { window.print = () => { window.__printed = document.body.classList.contains("print-rquote"); }; });
  await page.click('#rd-p-doc [data-rout="quote"]');
  expect(await page.evaluate(() => window.__printed)).toBe(true);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#rd-q-sheet")).toBeVisible(); await expect(page.locator("#rd-doc-f")).toBeHidden(); await expect(page.locator("#roads .edu-tabs")).toBeHidden();
  expect(errors).toEqual([]);
});

test("the bill exports priced with its evidence, or unpriced for contractors with the rates left empty", async ({ page }, info) => {
  const ExcelJS = require("exceljs");
  const errors = await openRoads(page);
  await docTab(page);
  let [dl] = await Promise.all([page.waitForEvent("download"), page.click('#rd-p-doc [data-rout="boq"]')]);
  expect(dl.suggestedFilename()).toMatch(/^تقدير تكلفة الطريق - /);
  let f = info.outputPath("p.xlsx"); await dl.saveAs(f); let wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(f);
  expect(wb.worksheets.map(x => x.name)).toEqual(["جدول الكميات", "تحليل الأسعار", "أساس الكميات"]);
  await page.selectOption("#rd-p-doc select[data-rbqp]", "u");
  [dl] = await Promise.all([page.waitForEvent("download"), page.click('#rd-p-doc [data-rout="boq"]')]);
  expect(dl.suggestedFilename()).toMatch(/^جدول الكميات غير مسعر - /);
  f = info.outputPath("u.xlsx"); await dl.saveAs(f); wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(f);
  expect(wb.worksheets.map(x => x.name)).toEqual(["جدول الكميات"]);
  let lines = 0, priced = 0, text = "";
  wb.worksheets[0].eachRow(r => { r.eachCell(c => { if (typeof c.value === "string") text += c.value + " "; });
    if (typeof r.getCell(4).value === "number" && r.getCell(6).value && r.getCell(6).value.formula) { lines++; if (r.getCell(5).value != null && r.getCell(5).value !== "") priced++; } });
  expect(lines).toBe(Object.keys((await st(page)).l).length); expect(priced).toBe(0);
  expect(text).toContain("غير مسعر"); expect(text).toContain("إجمالي العرض");
  for (const t of ["الاحتياطي", "الإشراف الهندسي", "مرجع تجريبي"]) expect(text).not.toContain(t);
  expect(errors).toEqual([]);
});

test("the basis of estimate names the evidence of the rates, the basis of the quantities and the standards", async ({ page }) => {
  const { execFileSync } = require("child_process"), path = require("path"), os = require("os"), fs = require("fs");
  const errors = await openRoads(page);
  await docTab(page); await setD(page, "name", "طريق تجريبي للاختبار");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('#rd-p-doc [data-rout="boe"]')]);
  expect(dl.suggestedFilename()).toMatch(/^أساس التقدير .*\.docx$/);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rboe-")), "r.docx"); await dl.saveAs(f);
  const t = execFileSync("python3", ["-c", 'import zipfile,re,sys;x=zipfile.ZipFile(sys.argv[1]).read("word/document.xml").decode();print(" ".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>",x)))', f]).toString();
  for (const x of ["AACE International 34R-05", "طريق تجريبي للاختبار", "درجة الأدلة", "مرجع تجريبي", "أساس الكميات", "أساس الأسعار", "TRL Road Note 31", "الاحتياطي", "بدون ضرائب", "أكبر البنود قيمة", "AACE 98R-18"]) expect(t, x).toContain(x);
  expect(t).not.toMatch(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069«»—–\u064b-\u0652]/);
  expect(errors).toEqual([]);
});

test("the deliverables page reads in English and fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openRoads(page, { en: true });
  await expect(page.locator('#roads [data-rtab="doc"]')).toHaveText("Deliverables");
  await docTab(page);
  await expect(page.locator("#rd-p-doc")).toContainText("Indicative quotation (print or PDF)");
  await expect(page.locator("#rd-p-doc")).toContainText("Basis of estimate (Word)");
  const ar = await page.locator("#rd-p-doc").evaluate(el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) if (/[\u0600-\u06FF]/.test(n.nodeValue) && n.parentElement.offsetParent && !n.parentElement.closest("#rd-q-wrap")) out.push(n.nodeValue.trim()); return out; });
  expect(ar).toEqual([]);
  expect(await page.evaluate(() => { const r = document.getElementById("roads"); return r.scrollWidth - r.clientWidth; })).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
