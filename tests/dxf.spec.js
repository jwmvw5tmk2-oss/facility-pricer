// Reading quantities from an AutoCAD drawing (DXF) on the device. The fixtures are synthetic test drawings: a 20 × 12 m
// plan in millimetres with 64 m of 20 cm walls, 24 m of 15 cm partitions, 4 m of 10 cm toilet walls, three named rooms,
// five door blocks, four window blocks, a nested toilet set, a dynamic block and two doors drawn without a block.
const { test, expect } = require("@playwright/test");
const fs = require("fs"), path = require("path");
const { openApp } = require("./helpers");
const DXF = require("../js/hfce-dxf.js");
const FX = path.join(__dirname, "fixtures", "plan-test.dxf"), FX0 = path.join(__dirname, "fixtures", "plan-test-nounits.dxf");

test("the reader takes walls, spaces, blocks and doors from the geometry", () => {
  const R = DXF.analyze(DXF.parse(fs.readFileSync(FX, "utf8")));
  expect(R.units.how).toBe("header"); expect(R.units.k).toBe(0.001);
  const w = Object.fromEntries(R.walls.map(x => [x.t, Math.round(x.len * 10) / 10]));
  expect(w).toEqual({ 10: 4, 15: 24, 20: 64 });
  expect(R.outline.area).toBeCloseTo(240, 1);
  expect(R.spaces.filter(s => s.name).map(s => s.name).sort()).toEqual(["Ward", "عيادة", "غرفة عمليات"].sort());
  const b = Object.fromEntries(R.blocks.map(x => [x.name || "dyn", x.n]));
  expect(b).toMatchObject({ DOOR90: 5, WIN: 4, "WC-SET": 3, WC: 3, BASIN: 3, dyn: 2 });
  expect(R.doors.map(d => [d.w, d.n])).toEqual([[0.8, 1], [1, 1]]);
  expect(R.unread.SPLINE).toBe(1);
  const R0 = DXF.analyze(DXF.parse(fs.readFileSync(FX0, "utf8")));
  expect(R0.units.how).toBe("doors"); expect(R0.units.k).toBe(0.001);
});

test("evenly repeated parallel lines are not taken as walls", () => {
  let t = "0\nSECTION\n2\nENTITIES\n";
  for (let k = 0; k < 10; k++) t += `0\nLINE\n8\nH\n10\n0\n20\n${k * 200}\n11\n3000\n21\n${k * 200}\n`;
  t += "0\nENDSEC\n0\nEOF\n";
  const M = DXF.parse(t); M.units = 4;
  expect(DXF.analyze(M).walls).toEqual([]);
});

test("paper space (title block and frame) is left out of the plan", () => {
  let t = "0\nSECTION\n2\nENTITIES\n";
  for (const y of [0, 200]) t += `0\nLINE\n8\nW\n10\n0\n20\n${y}\n11\n5000\n21\n${y}\n`;
  for (const y of [0, 200]) t += `0\nLINE\n67\n1\n8\nFRAME\n10\n0\n20\n${y + 9000}\n11\n8000\n21\n${y + 9000}\n`;
  t += "0\nENDSEC\n0\nEOF\n";
  const M = DXF.parse(t); M.units = 4;
  expect(M.paper).toBe(2);
  expect(DXF.analyze(M).walls.map(w => Math.round(w.len))).toEqual([5]);
});

test("a DWG or binary file is refused with a clear reason", () => {
  expect(() => DXF.parse("AC1032 rest")).toThrow("dwg");
  expect(() => DXF.parse("AutoCAD Binary DXF\r\n")).toThrow("binary");
});

test("linked groups fill the designer's quantities template", async ({ page }, info) => {
  const errors = await openApp(page, { works: true });
  await page.click("#t-out");
  await page.locator("#dxf-box > summary").click();
  await page.setInputFiles("#dxf-file", FX);
  await expect(page.locator("#dxf-res .dxf-sum")).toContainText("مليمتر");
  await page.fill("#dxf-h", "3"); await page.fill("#dxf-rev", "B");
  await page.selectOption('select[data-dxf="w:20"]', "w:arc_blk20");
  await page.selectOption('select[data-dxf="b:DOOR90"]', "w:arc_dsgl");
  await page.selectOption('select[data-dxf="d:1"]', "w:arc_dsgl");
  await page.selectOption('select[data-dxf="b:WIN"]', "w:arc_win");
  await expect(page.locator('select[data-dxf="b:WIN"]').locator("xpath=ancestor::tr")).toContainText("لا تناسب");
  await expect(page.locator('select[data-dxf="w:20"]').locator("xpath=ancestor::tr")).toContainText("192");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#dxf-tq")]);
  const f = info.outputPath("dxf-tpl.xlsx"); await dl.saveAs(f);
  const JSZip = require("jszip"), z = await JSZip.loadAsync(fs.readFileSync(f));
  const all = (await Promise.all(Object.keys(z.files).filter(n => /\.xml$/.test(n)).map(n => z.file(n).async("string")))).join("\n");
  expect(all).toMatch(/<v>192<\/v>/); expect(all).toMatch(/<v>6<\/v>/);
  expect(all).toContain("من مخطط DXF");
  // the links stay on this device for the next drawing
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hcp-dxf-map-v1"))["w:20"])).toBe("w:arc_blk20");
  expect(errors).toEqual([]);
});
