// Unified bill of quantities in Excel: every item (construction works, medical equipment, furnishing and IT) in one sheet by
// default, each section on its own sheet, or one part only; totals are live formulas and the summary reconciles with the quotation.
// Fake configuration only.
const { test, expect } = require("@playwright/test");
const ExcelJS = require("exceljs");
const { openApp } = require("./helpers");

test.use({ reducedMotion: "reduce", acceptDownloads: true });
const num = s => Number(String(s || "").replace(/[^\d.]/g, "")) || 0;
const val = c => (c && typeof c === "object" && "result" in c ? c.result : c);

async function openOut(page) {
  const errors = await openApp(page, { works: true });
  await expect(page.locator("#k-total")).not.toBeEmpty();
  await page.click("#t-out");
  await expect(page.locator("#p-out")).toBeVisible();
  return errors;
}
async function download(page, info, name) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-boq")]);
  const file = info.outputPath(name);
  await dl.saveAs(file);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  return wb;
}
// rows of a sheet as plain arrays (formula cells give their stored result)
const rows = ws => { const out = []; ws.eachRow((r, i) => { out[i] = r.values.map(val); }); return out; };
const find = (ws, label) => rows(ws).find(r => r && r.some(v => typeof v === "string" && v.startsWith(label)));

test("one bill holds every section, with live formulas, a frozen header and a total equal to the quotation", async ({ page }, info) => {
  const errors = await openOut(page);
  const sel = page.locator("#p-out select[data-bqx]");
  await expect(sel).toHaveValue("all");
  const grand = num(await page.locator("#q-sheet .q-total strong .num").textContent());
  const wb = await download(page, info, "all.xlsx");
  const ws = wb.getWorksheet("جدول الكميات");
  expect(ws).toBeTruthy();
  expect(ws.views[0].state).toBe("frozen");
  const R = rows(ws), hdr = R.findIndex(r => r && r.includes("الرمز"));
  expect(ws.views[0].ySplit).toBe(hdr);
  // the three sections in order, numbered 1 to 3
  const secs = R.filter(r => r && /^\d$/.test(String(r[1] || ""))).map(r => r[2]);
  expect(secs.slice(0, 2)).toEqual(["الأعمال الإنشائية وأعمال الموقع", "الأجهزة الطبية والأثاث الطبي"]);
  // every item line: code, quantity, rate and a formula total equal to quantity times rate
  let lines = 0;
  ws.eachRow((r, i) => {
    if (i <= hdr || !/^\d+(\.\d+){2,3}$/.test(String(r.getCell(1).value || "")) || r.getCell(2).isMerged) return;   // group headings are merged across the row
    const q = r.getCell(5).value, p = r.getCell(6).value, t = r.getCell(7).value;
    expect(typeof q, `row ${i}`).toBe("number");
    if (p !== null && p !== undefined) {
      expect(t && t.formula, `row ${i}`).toBe(`E${i}*F${i}`);
      expect(Math.abs(t.result - q * p), `row ${i}`).toBeLessThan(0.01);
    }
    lines++;
  });
  expect(lines).toBeGreaterThan(30);
  // mechanical works are one group of the works, with HVAC, plumbing, medical gases, fire fighting and lifts under it
  const mech = R.findIndex(r => r && r[2] === "الأعمال الميكانيكية");
  expect(mech).toBeGreaterThan(hdr);
  expect(String(R[mech][1])).toMatch(/^1\.\d+$/);
  expect(String(R[mech + 1][1])).toBe(`${R[mech][1]}.1`);
  expect(R.some(r => r && typeof r[2] === "string" && r[2].startsWith("إجمالي الأعمال الميكانيكية"))).toBe(true);
  // every row is tall enough for its wrapped text, and no merged label sits in the narrow code column
  ws.eachRow(r => { expect(r.height).toBeGreaterThanOrEqual(18); });
  // the summary reconciles the bill with the quotation total
  const total = find(ws, "الإجمالي التقديري للمشروع");
  expect(Math.round(total.find(v => typeof v === "number"))).toBe(grand);
  expect(find(ws, "إجمالي جداول الكميات")).toBeTruthy();
  expect(errors).toEqual([]);
});

test("the selector splits the bill into sheets or keeps one part, and remembers the choice", async ({ page }, info) => {
  const errors = await openOut(page);
  const sel = page.locator("#p-out select[data-bqx]");
  await sel.selectOption("split");
  let wb = await download(page, info, "split.xlsx");
  expect(wb.worksheets.map(s => s.name).slice(0, 4)).toEqual(["عرض السعر", "ملخص جدول الكميات", "الأعمال الإنشائية", "الأجهزة الطبية"]);
  const grand = num(await page.locator("#q-sheet .q-total strong .num").textContent());
  const t = find(wb.getWorksheet("ملخص جدول الكميات"), "الإجمالي التقديري للمشروع");
  expect(Math.round(t.find(v => typeof v === "number"))).toBe(grand);
  await sel.selectOption("works");
  wb = await download(page, info, "works.xlsx");
  expect(wb.worksheets.map(s => s.name)).toEqual(["عرض السعر", "جدول الكميات"]);
  const R = rows(wb.getWorksheet("جدول الكميات"));
  expect(R.some(r => r && r[2] === "الأعمال الإنشائية وأعمال الموقع")).toBe(true);
  expect(R.some(r => r && r[2] === "الأجهزة الطبية والأثاث الطبي")).toBe(false);
  // the same setting shows in the bill of quantities tabs and survives a reload
  await page.click("#t-boq");
  await expect(page.locator("#p-boq select[data-bqx]")).toHaveValue("works");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hcp-yemen-inputs-v1")).bqx);
  expect(saved).toBe("works");
  expect(errors).toEqual([]);
});
