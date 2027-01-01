// Outputs screen («المخرجات»): package selection, the indicative quotation, the bills of quantities workbook and the construction booklet.
// Fake configuration only. The construction booklet is tested with an invented template built here in memory and encrypted with a
// throwaway key; the real encrypted templates in tpl/ are never read or decrypted by these tests.
const { test, expect } = require("@playwright/test");
const crypto = require("crypto");
const zlib = require("zlib");
const ExcelJS = require("exceljs");
const JSZip = require("jszip");
const { openApp, cfg } = require("./helpers");

test.use({ reducedMotion: "reduce", acceptDownloads: true });

const num = s => Number(String(s || "").replace(/[^\d.]/g, "")) || 0;
const AR = /[\u0600-\u06FF]/;

// an invented one-page booklet with the same placeholders the app fills
function fakeTemplate() {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const p = t => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const parts = {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${p("نموذج تجريبي {{TITLE}}")}${p("{{PLACE}}")}${p("{{OBJ}}")}${p("{{EL}}")}${p("{{IFNEW}}بند الحفر للبناء الجديد")}${p("{{SC}}")}${p("{{IFEQP}}بند التجهيز")}${p("المدة {{DUR}}")}${p("{{SPX}}")}${p("{{SPECX}}")}<w:sectPr/></w:body></w:document>`
  };
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(JSON.stringify(parts)))), c.final(), c.getAuthTag()]);
  return { key: key.toString("base64"), bin: Buffer.concat([iv, enc]) };
}

// an invented specification library: one section on the concrete items and two conditions
const BLIB = { v: 1, disc: { str: "الأعمال الإنشائية", arc: "الأعمال المعمارية" },
  spec: [{ d: "str", t: "مواصفة تجريبية للخرسانة", ids: ["str_slab", "str_col", "str_ftg"], std: "مرجع تجريبي", m: "مواد تجريبية", x: "تنفيذ تجريبي", q: "اختبار تجريبي" }],
  spx: [{ k: "hosp", fac: "h", t: "شرط خاص تجريبي للمستشفيات" }, { k: "rh1", rh: 1, t: "شرط تأهيل تجريبي" }, { k: "edu", fac: "e", t: "شرط تجريبي للمدارس" }] };

// serve tpl/t-con.bin from the test (fake bytes, or a 404), never the file in the repository
async function routeTemplate(page, body) {
  await page.route(/\/tpl\/t-[a-z]+\.bin/, r => body ? r.fulfill({ status: 200, contentType: "application/octet-stream", body }) : r.fulfill({ status: 404, body: "" }));
}

async function openOut(page, c) {
  const errors = await openApp(page, c ? { cfg: c, works: true, ident: true } : { works: true, ident: true });
  await expect(page.locator("#k-total")).not.toBeEmpty();
  await page.click("#t-out");
  await expect(page.locator("#p-out")).toBeVisible();
  return errors;
}
const pk = (page, k) => page.locator(`#out-pk input[data-o="${k}"]`);
const quoteTotal = async page => num(await page.locator("#q-sheet .q-total strong .num").textContent());

test("package selection drives the quotation and the document buttons", async ({ page }) => {
  const errors = await openOut(page);
  await expect(page.locator("#out-pk .out-pk")).toHaveCount(4);
  // the fake configuration has no operation data, so operation is offered but disabled
  await expect(pk(page, "ops")).toBeDisabled();
  await expect(pk(page, "con")).toBeChecked();
  await expect(pk(page, "eqp")).toBeChecked();
  await expect(page.locator("#q-sheet")).toBeVisible();
  // construction and rehabilitation exclude each other
  await pk(page, "reh").check();
  await expect(pk(page, "con")).not.toBeChecked();
  await expect(page.locator("#out-reh")).toBeVisible();
  await pk(page, "con").check();
  await expect(pk(page, "reh")).not.toBeChecked();
  await expect(page.locator("#out-reh")).toBeHidden();
  // nothing selected: no quotation and no downloads
  await pk(page, "con").uncheck();
  await pk(page, "eqp").uncheck();
  await expect(page.locator("#q-sheet")).toHaveCount(0);
  await expect(page.locator("#q-wrap")).toContainText("اختر حزمة واحدة على الأقل");
  await expect(page.locator("#out-quote")).toBeDisabled();
  await expect(page.locator("#out-boq")).toBeDisabled();
  await pk(page, "eqp").check();
  await expect(page.locator("#out-boq")).toBeEnabled();
  expect(errors).toEqual([]);
});

test("indicative quotation totals match the calculator summary", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  const total = page.locator("#k-total");
  await expect(total).not.toBeEmpty();
  // the outputs offer equipment with furnishing only, so the calculator is set to the integrated package first
  await page.locator("#pkg-0").check({ force: true });
  await expect.poll(async () => num(await total.textContent())).toBeGreaterThan(0);
  const calcAll = num(await total.textContent());
  expect(calcAll).toBeGreaterThan(0);
  await page.click("#t-out");
  const sheet = page.locator("#q-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute("dir", "rtl");
  // integrated package: the quotation equals the calculator total
  expect(await quoteTotal(page)).toBe(calcAll);
  const check = async () => page.evaluate(() => {
    const n = s => Number(String(s || "").replace(/[^\d.]/g, "")) || 0;
    const rows = [...document.querySelectorAll("#q-sheet .q-table")[0].querySelectorAll("tbody tr")];
    const grp = rows.filter(r => r.classList.contains("grp")).map(r => n(r.cells[2].textContent));
    const lines = rows.filter(r => !r.classList.contains("grp")).map(r => n(r.cells[2].textContent));
    const foot = n(document.querySelector("#q-sheet .q-table tfoot td.n").textContent);
    return { grp, lines: lines.reduce((a, b) => a + b, 0), foot, sum: grp.reduce((a, b) => a + b, 0) };
  });
  let r = await check();
  expect(r.grp.length).toBe(2);
  expect(r.foot).toBe(calcAll);
  // rounding of each displayed figure may move the sum by a few riyals, never more
  expect(Math.abs(r.sum - r.foot)).toBeLessThanOrEqual(r.grp.length);
  expect(Math.abs(r.lines - r.sum)).toBeLessThanOrEqual(12);
  // construction only in the outputs equals the construction-only package in the calculator
  await pk(page, "eqp").uncheck();
  await expect.poll(async () => (await check()).grp.length).toBe(1);
  const qCon = await quoteTotal(page);
  expect(qCon).toBeGreaterThan(0);
  expect(qCon).toBeLessThan(calcAll);
  await page.click("#t-calc");
  await page.locator("#pkg-1").check({ force: true });
  await expect.poll(async () => num(await total.textContent())).toBe(qCon);
  // the capacity entered in the calculator flows into the quotation
  await page.fill("#in-units", "150");
  await page.locator("#in-units").dispatchEvent("input");
  await page.locator("#in-units").dispatchEvent("change");
  await expect.poll(async () => num(await total.textContent())).toBeGreaterThan(qCon);
  const k2 = num(await total.textContent());
  await page.click("#t-out");
  await expect.poll(() => quoteTotal(page)).toBe(k2);
  await expect(page.locator("#q-sheet .q-grid")).toContainText("150");
  expect(errors).toEqual([]);
});

// every work package and scope of the calculator: the quotation equals the calculator total, and medical equipment
// without furnishing never brings the furnishing into the equipping package
test("quotation equals the calculator total for every package and scope", async ({ page }) => {
  const c = JSON.parse(JSON.stringify(cfg));
  c.packages = c.packages.concat([{ name: "تجهيز وتأثيث فقط", w: 0, e: 1, f: 1 }]);
  const errors = await openApp(page, { cfg: c, works: true, ident: true });
  const total = page.locator("#k-total");
  await expect(total).not.toBeEmpty();
  const calcTotal = async () => { let v = -1, n = 0; await expect.poll(async () => { const t = num(await total.textContent()); n = t === v ? n + 1 : 0; v = t; return n; }).toBeGreaterThanOrEqual(2); return v; };
  for (let p = 0; p < c.packages.length; p++) {
    for (let sc = 0; sc < 4; sc++) {
      await page.click("#t-calc");
      await page.locator(`label:has(#pkg-${p})`).click(); await expect(page.locator(`#pkg-${p}`)).toBeChecked();
      // a scope the calculator does not offer with this package is not a case to compare
      if (!(await page.locator("#in-scope label.chip").nth(sc).isVisible())) continue;
      // the chips move while the package changes, so the click waits for them to settle
      await page.locator("#in-scope label.chip").nth(sc).click(); await expect(page.locator(`#scope-${sc}`)).toBeChecked();
      const calc = await calcTotal();
      expect(calc, `package ${p} scope ${sc}`).toBeGreaterThan(0);
      await page.click("#t-out");
      await expect(page.locator("#q-sheet")).toBeVisible();
      expect(await quoteTotal(page), `package ${p} scope ${sc}`).toBe(calc);
      const foot = num(await page.locator("#q-sheet .q-table tfoot td.n").first().textContent());
      expect(foot, `package ${p} scope ${sc}`).toBe(calc);
      const furn = await page.locator("#q-sheet .q-table").first().getByText("التأثيث وتقنية المعلومات").count();
      expect(furn > 0, `package ${p} scope ${sc}: furnishing line`).toBe(!!c.packages[p].f);
      if (c.packages[p].e && !c.packages[p].f) await expect(page.locator("#out-pk")).toContainText("أجهزة طبية بدون تأثيث");
    }
  }
  expect(errors).toEqual([]);
});

test("bills of quantities workbook downloads as a valid right-to-left Excel file", async ({ page }, info) => {
  const errors = await openOut(page);
  await page.fill('#p-out [data-o="name"]', "مشروع تجريبي");
  await page.locator('#p-out [data-o="name"]').dispatchEvent("change");
  const grand = await quoteTotal(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-boq")]);
  expect(dl.suggestedFilename()).toMatch(/^جداول الكميات - مشروع تجريبي - \d{4}-\d{2}-\d{2}\.xlsx$/);
  const file = info.outputPath("boq.xlsx");
  await dl.saveAs(file);
  await expect(page.locator("#export-status")).toContainText("تم حفظ ملف Excel");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const names = wb.worksheets.map(s => s.name);
  expect(names[0]).toBe("عرض السعر");
  expect(names).toEqual(["عرض السعر", "جدول الكميات"]); // quotation, then one bill with every item
  expect(new Set(names).size).toBe(names.length);
  for (const ws of wb.worksheets) {
    expect(ws.views[0] && ws.views[0].rightToLeft, ws.name).toBe(true);
    expect(ws.actualRowCount, ws.name).toBeGreaterThan(5);
    expect(AR.test(ws.name), ws.name).toBe(true);
  }
  // quotation sheet: every value in column C below the header is a number, and the total equals the screen
  const q = wb.worksheets[0];
  let totalRow = null, values = 0;
  q.eachRow((row, i) => {
    if (i <= 5 || row.getCell(3).isMerged) return;   // merged rows are titles and notes
    const lab = String(row.getCell(2).value || ""), v = row.getCell(3).value;
    if (v !== null && v !== undefined && v !== "") { expect(typeof v, `row ${i} ${lab}`).toBe("number"); values++; }
    if (lab === "الإجمالي") totalRow = v;
  });
  expect(values).toBeGreaterThan(4);
  expect(totalRow).toBe(grand);
  // detail sheets carry numeric amounts
  for (const ws of wb.worksheets.slice(1)) {
    let nums = 0;
    ws.eachRow(row => row.eachCell(c => { if (typeof c.value === "number" && c.value > 0) nums++; }));
    expect(nums, ws.name).toBeGreaterThan(10);
  }
  // construction only: the workbook drops the equipment sheet
  await pk(page, "eqp").uncheck();
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#out-boq")]);
  const f2 = info.outputPath("boq-con.xlsx");
  await dl2.saveAs(f2);
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.readFile(f2);
  expect(wb2.worksheets.map(s => s.name)).toEqual(names.slice(0, 2));
  expect(errors).toEqual([]);
});

test("construction booklet is unavailable with a clear reason when there is no template", async ({ page }) => {
  await routeTemplate(page, null);
  const errors = await openOut(page);
  const b = page.locator("#out-tender");
  await expect(b).toBeDisabled();
  await expect(b).toHaveAttribute("title", "نموذج الكراسة غير متاح");
  await expect(page.locator("#out-eqb")).toBeDisabled();
  await expect(page.locator("#out-eqb")).toHaveAttribute("title", "نموذج جدول الكميات غير متاح");
  expect(errors).toEqual([]);
});

test("construction booklet reports a missing template file", async ({ page }) => {
  await routeTemplate(page, null);
  const errors = await openOut(page, Object.assign({}, cfg, { tpl: { con: { k: crypto.randomBytes(32).toString("base64"), v: "test" } } }));
  const b = page.locator("#out-tender");
  await expect(b).toBeEnabled();
  let downloads = 0; page.on("download", () => downloads++);
  await b.click();
  await expect(page.locator("#out-tender-st")).toHaveText("نموذج الكراسة غير متاح حاليا.");
  await expect(b).toBeEnabled();
  // a template that cannot be opened gives a message too, and no file
  await page.unroute(/\/tpl\/t-[a-z]+\.bin/);
  await routeTemplate(page, crypto.randomBytes(200));
  await b.click();
  await expect(page.locator("#out-tender-st")).toHaveText("تعذر إعداد الكراسة، تحقق من الاتصال وأعد المحاولة.");
  // without the construction package the button explains what to choose
  await pk(page, "con").uncheck();
  await expect(b).toBeDisabled();
  await expect(b).toHaveAttribute("title", "اختر حزمة إنشاء المستشفى أو تأهيله");
  expect(downloads).toBe(0);
  expect(errors).toEqual([]);
});

test("construction booklet downloads as a valid Word file from a template", async ({ page }, info) => {
  const T = fakeTemplate();
  await routeTemplate(page, T.bin);
  const errors = await openOut(page, Object.assign({}, cfg, { tpl: { con: { k: T.key, v: "test" } }, blib: BLIB }));
  for (const [k, v] of [["name", "مستشفى تجريبي"], ["gov", "محافظة تجريبية"], ["dist", "مديرية تجريبية"], ["dur", "18"]]) {
    await page.fill(`#p-out [data-o="${k}"]`, v);
    await page.locator(`#p-out [data-o="${k}"]`).dispatchEvent("change");
  }
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-tender")]);
  expect(dl.suggestedFilename()).toBe("كراسة الشروط والمواصفات - مستشفى تجريبي.docx");
  await expect(page.locator("#out-tender-st")).toHaveText("تم تنزيل الكراسة.");
  const file = info.outputPath("booklet.docx");
  await dl.saveAs(file);
  const zip = await JSZip.loadAsync(require("fs").readFileSync(file));
  expect(Object.keys(zip.files).sort()).toEqual(["[Content_Types].xml", "_rels/.rels", "word/document.xml"]);
  const xml = await zip.file("word/document.xml").async("string");
  expect(xml).not.toMatch(/\{\{[A-Z0-9]+\}\}/);
  expect(xml).toContain("مشروع إنشاء وتجهيز وتأثيث مستشفى تجريبي");
  expect(xml).toContain("محافظة تجريبية");
  expect(xml).toContain("المدة 18");
  expect(xml).toContain("بند التجهيز");
  expect(xml).toContain("بند الحفر للبناء الجديد");
  expect(xml).toContain("مواصفة تجريبية للخرسانة");
  expect(xml).toContain("المراجع: ");
  expect(xml).toContain("شرط خاص تجريبي للمستشفيات");
  expect(xml).not.toContain("شرط تأهيل تجريبي");
  // well-formed XML: the browser's parser opens it without an error
  const bad = await page.evaluate(x => !!new DOMParser().parseFromString(x, "application/xml").querySelector("parsererror"), xml);
  expect(bad).toBe(false);
  // construction only removes the equipment paragraph
  await pk(page, "eqp").uncheck();
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#out-tender")]);
  const f2 = info.outputPath("booklet-con.docx");
  await dl2.saveAs(f2);
  const x2 = await (await JSZip.loadAsync(require("fs").readFileSync(f2))).file("word/document.xml").async("string");
  expect(x2).not.toContain("بند التجهيز");
  expect(x2).toContain("مشروع إنشاء مستشفى تجريبي");
  expect(errors).toEqual([]);
});

// an invented equipping booklet with the placeholders of the equipping template, including a repeated table row
function fakeEqdTemplate() {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const p = t => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const row = `<w:tbl><w:tr><w:tc>${p("البند")}</w:tc><w:tc>${p("المواصفات")}</w:tc></w:tr><w:tr><w:tc>${p("{{GS_K}}")}</w:tc><w:tc>${p("{{GS_V}}")}</w:tc></w:tr></w:tbl>`;
  const parts = {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${p("لمشروع {{TITLE}}")}${p("المشروع عبارة عن {{WHAT}}")}${p("{{LOC}}")}${p("توريد {{KIND}} {{FOR}}")}${p("{{NI}} بندا في {{ND}} قسما")}${p("{{PLACE}}")}${p("المدة {{DUR}}")}${p("{{EQL}}")}${row}<w:sectPr/></w:body></w:document>`
  };
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(JSON.stringify(parts)))), c.final(), c.getAuthTag()]);
  return { key: key.toString("base64"), bin: Buffer.concat([iv, enc]) };
}

test("the equipping booklet follows the equipment bill of quantities", async ({ page }, info) => {
  const T = fakeEqdTemplate();
  await routeTemplate(page, T.bin);
  const errors = await openOut(page, Object.assign({}, cfg, { tpl: { eqd: { k: T.key, v: "test" } } }));
  await page.fill('#p-out [data-o="name"]', "مستشفى تجريبي");
  await page.locator('#p-out [data-o="name"]').dispatchEvent("change");
  const b = page.locator("#out-eqd");
  await expect(b).toBeEnabled();
  const [dl] = await Promise.all([page.waitForEvent("download"), b.click()]);
  expect(dl.suggestedFilename()).toBe("كراسة الشروط والمواصفات للتجهيز - مستشفى تجريبي.docx");
  const f = info.outputPath("booklet-eqd.docx");
  await dl.saveAs(f);
  const xml = await (await JSZip.loadAsync(require("fs").readFileSync(f))).file("word/document.xml").async("string");
  expect(xml).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
  expect(xml).toContain("لمشروع توريد وتركيب الأجهزة الطبية");
  expect(xml).toContain("لمستشفى تجريبي");
  expect(xml).toContain("المدة ....");
  expect(xml).toContain("أجهزة طبية رئيسية");
  expect(xml).toContain("IEC 60601-1");
  expect(xml).toContain("المعايير الفنية");
  expect((xml.match(/<w:tr>/g) || []).length).toBeGreaterThan(3);   // the specification row was repeated per group
  expect(xml).toMatch(/: \d+ بندا\.|: \d+ بنود\.|: بند واحد\.|: بندان\./);
  const bad = await page.evaluate(x => !!new DOMParser().parseFromString(x, "application/xml").querySelector("parsererror"), xml);
  expect(bad).toBe(false);
  // without the equipping package the button is off
  await pk(page, "eqp").uncheck();
  await expect(b).toBeDisabled();
  await expect(b).toHaveAttribute("title", "اختر حزمة تجهيز المستشفى");
  expect(errors).toEqual([]);
});

test("the rehabilitation booklet follows the rehabilitation estimate", async ({ page }, info) => {
  const T = fakeTemplate();
  await routeTemplate(page, T.bin);
  const errors = await openOut(page, Object.assign({}, cfg, { tpl: { con: { k: T.key, v: "test" } }, blib: BLIB }));
  await page.fill('#p-out [data-o="name"]', "مستشفى قائم تجريبي");
  await page.locator('#p-out [data-o="name"]').dispatchEvent("change");
  await pk(page, "reh").check();
  await expect(page.locator("#out-tender")).toHaveText("كراسة الشروط والمواصفات للتأهيل (Word)");
  await expect(page.locator("#out-tender")).toBeEnabled();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-tender")]);
  const f = info.outputPath("booklet-reh.docx");
  await dl.saveAs(f);
  const xml = await (await JSZip.loadAsync(require("fs").readFileSync(f))).file("word/document.xml").async("string");
  expect(xml).not.toMatch(/\{\{[A-Z0-9]+\}\}/);
  expect(xml).toContain("مشروع إعادة تأهيل");
  expect(xml).not.toContain("بند الحفر للبناء الجديد");
  expect(xml).toContain("2-1 ");
  expect(xml).toContain("ويشمل التأهيل تجديد نحو");
  expect(xml).toContain("شرط تأهيل تجريبي");
  expect(xml).not.toContain("شرط تجريبي للمدارس");
  const bad = await page.evaluate(x => !!new DOMParser().parseFromString(x, "application/xml").querySelector("parsererror"), xml);
  expect(bad).toBe(false);
  expect(errors).toEqual([]);
});

test("an unpriced bill of quantities for contractors has quantities and formulas but no prices", async ({ page }, info) => {
  const errors = await openOut(page);
  await page.selectOption("#p-out select[data-bqp]", "u");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-boq")]);
  expect(dl.suggestedFilename()).toMatch(/^جداول الكميات غير مسعر - /);
  const file = info.outputPath("boq-u.xlsx"); await dl.saveAs(file);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(file);
  expect(wb.worksheets.map(s => s.name)).toEqual(["جدول الكميات"]);   // no quotation sheet
  const ws = wb.worksheets[0];
  let hdr = 0; ws.eachRow((r, i) => { if (!hdr && r.values.includes("سعر الوحدة (ر.س)")) hdr = i; });
  const head = ws.getRow(hdr).values, cp = head.indexOf("سعر الوحدة (ر.س)"), cq = head.indexOf("الكمية"), ca = head.indexOf("الإجمالي (ر.س)");
  let lines = 0, priced = 0;
  ws.eachRow((r, i) => {
    if (i <= hdr) return;
    const q = r.getCell(cq).value, p = r.getCell(cp).value, a = r.getCell(ca).value;
    if (typeof q === "number" && q > 0 && a && a.formula) { lines++; if (p !== null && p !== undefined && p !== "") priced++; expect(a.result || 0).toBe(0); }
  });
  expect(lines).toBeGreaterThan(50);
  expect(priced).toBe(0);
  // the other bill pages follow the same choice
  await page.click("#t-boq");
  await expect(page.locator("#p-boq select[data-bqp]")).toHaveValue("u");
  expect(errors).toEqual([]);
});

// an invented ambulance booklet and supplier bill, written for two vehicles like the programme's model
function fakeAmbTemplates() {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const p = t => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const CT = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
  const RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const rep = [["السيارتين", "السيارات", "السيارة"], ["تسليمهما", "تسليمها", "تسليمها"]];
  const doc = { "[Content_Types].xml": CT, "_rels/.rels": RELS, rep,
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${p("توريد عدد ({{AMB_N}}) سيارة إسعاف بمحافظة {{AMB_GOV}}")}${p("فحص السيارتين قبل تسليمهما")}<w:sectPr/></w:body></w:document>` };
  const xl = { files: { "[Content_Types].xml": CT, "xl/sharedStrings.xml": "<sst><si><t>عدد ({{N}}) سيارة ({{FORN}}) {{GOV}} السيارتين</t></si></sst>", "xl/worksheets/sheet2.xml": '<worksheet><c r="H4"><v>{{NV}}</v></c></worksheet>' }, x: { rep } };
  const enc = o => { const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
    return { key: key.toString("base64"), bin: Buffer.concat([iv, c.update(zlib.gzipSync(Buffer.from(JSON.stringify(o)))), c.final(), c.getAuthTag()]) }; };
  return { amb: enc(doc), ambx: enc(xl) };
}

test("equipped ambulances: a project type with its bill, its booklet and its supplier bill for the number of vehicles", async ({ page }, info) => {
  const T = fakeAmbTemplates();
  await page.route(/\/tpl\/t-amb\.bin/, r => r.fulfill({ status: 200, contentType: "application/octet-stream", body: T.amb.bin }));
  await page.route(/\/tpl\/t-ambx\.bin/, r => r.fulfill({ status: 200, contentType: "application/octet-stream", body: T.ambx.bin }));
  const c = Object.assign({}, cfg, { types: cfg.types.concat([{ ar: "سيارات إسعاف مجهزة", en: "Equipped Ambulances", unit: "سيارة", cat: 6, cap: "سعة تجريبية", cf: 0, gfa: 0, eq: 1000 }]),
    tpl: { amb: { k: T.amb.key, v: "test" }, ambx: { k: T.ambx.key, v: "test" } } });
  const errors = await openApp(page, { cfg: c, works: true, ident: true });
  await expect(page.locator("#in-type optgroup").first()).toHaveAttribute("label", "سيارات الإسعاف");
  await page.selectOption("#in-type", { label: "سيارات إسعاف مجهزة" });
  await expect(page.locator("#in-units")).toHaveValue("2");
  await expect(page.locator("#units-label")).toHaveText("عدد سيارات الإسعاف");
  await expect(page.locator("#in-area")).toBeHidden();
  const t2 = num(await page.locator("#k-total").textContent());
  expect(t2).toBeGreaterThan(0);
  await page.fill("#in-units", "3"); await page.locator("#in-units").dispatchEvent("input");
  await expect.poll(async () => num(await page.locator("#k-total").textContent())).toBeCloseTo(t2 * 1.5, -1);
  // the bill holds the vehicle and its equipment
  await page.click("#t-out");
  await expect(page.locator("#out-pk .out-pk")).toHaveCount(1);
  await expect(page.locator("#q-sheet")).toContainText("توريد سيارات الإسعاف المجهزة (3 سيارات)");
  await expect(page.locator("#out-eqd")).toBeHidden();
  await page.fill('#p-out [data-o="gov"]', "محافظة تجريبية"); await page.locator('#p-out [data-o="gov"]').dispatchEvent("change");
  const b = page.locator("#out-tender");
  await expect(b).toHaveText("كراسة الشروط والمواصفات لتوريد سيارات الإسعاف (Word)");
  let [dl] = await Promise.all([page.waitForEvent("download"), b.click()]);
  let f = info.outputPath("amb.docx"); await dl.saveAs(f);
  const xml = await (await JSZip.loadAsync(require("fs").readFileSync(f))).file("word/document.xml").async("string");
  expect(xml).toContain("توريد عدد (3) سيارة إسعاف بمحافظة تجريبية");
  expect(xml).toContain("فحص السيارات قبل تسليمها");
  expect(xml).not.toMatch(/\{\{/);
  [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-eqb")]);
  f = info.outputPath("amb.xlsx"); await dl.saveAs(f);
  const z = await JSZip.loadAsync(require("fs").readFileSync(f));
  expect(await z.file("xl/sharedStrings.xml").async("string")).toContain("عدد (3) سيارة (لعدد 3 سيارات) تجريبية السيارات");
  expect(await z.file("xl/worksheets/sheet2.xml").async("string")).toContain("<v>3</v>");
  // the basis of estimate is a supply document: no building area, capacity or construction wording
  [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-boe")]);
  f = info.outputPath("amb-boe.docx"); await dl.saveAs(f);
  const bx = (await (await JSZip.loadAsync(require("fs").readFileSync(f))).file("word/document.xml").async("string")).replace(/<[^>]+>/g, "");
  expect(bx).toContain("نوع التنفيذ ومستوى التسعير"); expect(bx).toContain("توريد، مستوى"); expect(bx).toContain("عدد 3 سيارات");
  expect(bx).not.toContain("م²"); expect(bx).not.toContain("بناء جديد"); expect(bx).not.toContain("السعة");
  expect(errors).toEqual([]);
});

// an item deleted from the ambulance bill leaves the supplier bill: its sheet and rows are hidden and the numbers run on
test("a deleted ambulance item is hidden in the supplier bill and the item numbers follow on", async ({ page }, info) => {
  const base = fakeAmbTemplates(), xl = { files: {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>',
    "xl/workbook.xml": '<workbook><sheets><sheet name="الملحق 1-كميات ومواصفات تفصيلية" sheetId="2" r:id="rId2"/><sheet name="BOQ SHEET" sheetId="3" r:id="rId3"/><sheet name="AMB-M12" sheetId="4" r:id="rId4"/><sheet name="AMB-M13" sheetId="5" r:id="rId5"/><sheet name="AMB-M14" sheetId="6" r:id="rId6"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId2" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Target="worksheets/sheet4.xml"/><Relationship Id="rId5" Target="worksheets/sheet5.xml"/><Relationship Id="rId6" Target="worksheets/sheet6.xml"/></Relationships>',
    "xl/worksheets/sheet2.xml": '<worksheet><sheetData><row r="8"><c r="A8" t="s"><v>0</v></c></row><row r="9"><c r="A9"><v>30</v></c><c r="B9" t="s"><v>1</v></c><c r="E9"><v>1</v></c></row><row r="10"><c r="B10" t="s"><v>1</v></c></row><row r="11"><c r="A11"><v>31</v></c><c r="B11" t="s"><v>1</v></c><c r="E11"><v>1</v></c></row><row r="12"><c r="B12" t="s"><v>1</v></c></row><row r="13"><c r="A13"><v>32</v></c><c r="B13" t="s"><v>1</v></c><c r="E13"><v>1</v></c></row><row r="14"><c r="B14" t="s"><v>1</v></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet3.xml": '<worksheet><sheetData><row r="6"><c r="A6"><v>13</v></c><c r="D6" t="str"><f>\'AMB-M12\'!B3</f></c></row><row r="7"><c r="A7"><v>14</v></c><c r="D7" t="str"><f>\'AMB-M13\'!B3</f></c></row><row r="8"><c r="A8"><v>15</v></c><c r="D8" t="str"><f>\'AMB-M14\'!B3</f></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet4.xml": '<worksheet><sheetData><row r="5"><c r="A5"><f>\'الملحق 1-كميات ومواصفات تفصيلية\'!E9</f></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet5.xml": '<worksheet><sheetData><row r="5"><c r="A5"><f>\'الملحق 1-كميات ومواصفات تفصيلية\'!E11</f></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet6.xml": '<worksheet><sheetData><row r="5"><c r="A5"><f>\'الملحق 1-كميات ومواصفات تفصيلية\'!E13</f></c></row></sheetData></worksheet>' }, x: { rep: [] } };
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const T = { amb: base.amb, ambx: { key: key.toString("base64"), bin: Buffer.concat([iv, c.update(zlib.gzipSync(Buffer.from(JSON.stringify(xl)))), c.final(), c.getAuthTag()]) } };
  await page.route(/\/tpl\/t-amb\.bin/, r => r.fulfill({ status: 200, contentType: "application/octet-stream", body: T.amb.bin }));
  await page.route(/\/tpl\/t-ambx\.bin/, r => r.fulfill({ status: 200, contentType: "application/octet-stream", body: T.ambx.bin }));
  const cf = Object.assign({}, cfg, { types: cfg.types.concat([{ ar: "سيارات إسعاف مجهزة", en: "Equipped Ambulances", unit: "سيارة", cat: 6, cap: "سعة تجريبية", cf: 0, gfa: 0, eq: 1000 }]),
    tpl: { amb: { k: T.amb.key, v: "test" }, ambx: { k: T.ambx.key, v: "test" } } });
  const errors = await openApp(page, { cfg: cf, works: true, ident: true });
  await page.selectOption("#in-type", { label: "سيارات إسعاف مجهزة" });
  await page.click("#t-boq");
  await page.locator('#p-boq button[data-act="off"][data-key$="amb_vent"]').first().click();
  await page.click("#t-out");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-eqb")]);
  const f = info.outputPath("amb-drop.xlsx"); await dl.saveAs(f);
  const z = await JSZip.loadAsync(require("fs").readFileSync(f)), rd = n => z.file(n).async("string");
  expect(await rd("xl/workbook.xml")).toContain('<sheet name="AMB-M13" state="hidden"');
  expect(await rd("xl/workbook.xml")).not.toContain('<sheet name="AMB-M12" state="hidden"');
  const an = await rd("xl/worksheets/sheet2.xml"), bq = await rd("xl/worksheets/sheet3.xml");
  expect(an).toContain('<row r="11" hidden="1"'); expect(an).toContain('<row r="12" hidden="1"');
  expect(an).toContain('<c r="E11"><v>0</v>'); expect(an).toContain('<c r="A13"><v>2</v>');
  expect(bq).toContain('<row r="7" hidden="1"'); expect(bq).toContain('<c r="A8"><v>2</v>');
  expect(errors).toEqual([]);
});
