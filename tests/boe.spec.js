// Basis of estimate (AACE 34R-05): a Word document comes with every estimate level and states the evidence behind it.
const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const path = require("path"), os = require("os"), fs = require("fs");
const { openApp } = require("./helpers");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "boe-"));

const text = f => execFileSync("python3", ["-c", `
import zipfile, re, sys
x = zipfile.ZipFile(sys.argv[1]).read("word/document.xml").decode("utf-8")
print(" ".join("".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p)) for p in re.findall(r"<w:p[ >].*?</w:p>", x)))`, f]).toString();

test("the basis of estimate comes with each level and names its evidence", async ({ page }) => {
  test.setTimeout(120000);
  const errors = await openApp(page, { works: true });
  for (const [i, cls] of [[0, "pre"], [1, "det"], [2, "fin"]]) {
    await page.click("#t-calc");
    await page.locator("#in-cls .chip").nth(i).click();
    await page.click("#t-out");
    await expect(page.locator("#out-boe")).toBeEnabled();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#out-boe")]);
    expect(dl.suggestedFilename()).toMatch(/^أساس التقدير .*\.docx$/);
    const f = path.join(tmp, cls + ".docx"); await dl.saveAs(f);
    const t = text(f);
    expect(t).toContain("AACE International 34R-05");
    expect(t).toContain("أساس الكميات");
    expect(t).toContain("أساس الأسعار");
    expect(t).toContain("أكبر البنود قيمة");
    expect(t).toContain("وكالة الأنباء السعودية");
    expect(t).toContain("طريقة معامل تجريبية");
    expect(t).toContain("دليل تجريبي 2024: 30 ر.س في السعودية × معامل اليمن");
    expect(t).toContain("سعر معلن"); expect(t).not.toMatch(/قائمة أسعار التطبيق|دليل تكلفة منشور ومؤرخ|تكلفة الأنظمة الكهروميكانيكية في دليل منشور موزعة/);
    if (cls === "pre") { expect(t).toContain("Class 5"); expect(t).toContain("سعر المتر المربع للبناء"); }
    if (cls === "det") expect(t).toContain("Class 4");
    if (cls === "fin") expect(t).toContain("في طريقه للنهائي");
  }
  expect(errors).toEqual([]);
});
