// Desktop app configuration checks, without building the installer: package.json, the NSIS assets it names, and the license page.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const DESK = path.join(__dirname, "..", "desktop");
const pkg = JSON.parse(fs.readFileSync(path.join(DESK, "package.json"), "utf8"));
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?$/;

test("desktop package.json is complete and the version is semver", () => {
  expect(pkg.version).toMatch(SEMVER);
  expect(pkg.main).toBe("main.js");
  expect(pkg.private).toBe(true);
  for (const d of ["electron", "electron-builder"]) expect(pkg.devDependencies[d], d).toMatch(SEMVER);   // exact versions, no ranges
  const b = pkg.build;
  expect(b.appId).toMatch(/^[a-z0-9]+(\.[a-z0-9]+)+$/);
  expect(b.win.artifactName).toContain("${version}");
  expect(b.win.target.map(t => t.target)).toEqual(["nsis"]);
  for (const f of b.files) expect(fs.existsSync(path.join(DESK, f)), f).toBe(true);
  expect(fs.existsSync(path.join(DESK, b.win.icon)), b.win.icon).toBe(true);
  // the lock file follows package.json
  const lock = JSON.parse(fs.readFileSync(path.join(DESK, "package-lock.json"), "utf8"));
  expect(lock.version).toBe(pkg.version);
  expect(lock.packages[""].devDependencies).toEqual(pkg.devDependencies);
});

test("every NSIS asset named in package.json exists and has the right format", () => {
  const n = pkg.build.nsis, keys = Object.keys(n).filter(k => typeof n[k] === "string" && /^build\//.test(n[k]));
  expect(keys.length).toBeGreaterThanOrEqual(8);
  for (const k of keys) {
    const f = path.join(DESK, n[k]);
    expect(fs.existsSync(f), `${k}: ${n[k]}`).toBe(true);
    const b = fs.readFileSync(f);
    if (/\.ico$/.test(f)) {
      expect([...b.subarray(0, 4)], k).toEqual([0, 0, 1, 0]);
      expect(b.readUInt16LE(4), k).toBeGreaterThan(0);
    } else if (/\.bmp$/.test(f)) {
      expect(b.subarray(0, 2).toString("latin1"), k).toBe("BM");
      expect(b.readUInt16LE(28), k).toBe(24);   // NSIS needs 24-bit bitmaps
      const [w, h] = [b.readInt32LE(18), Math.abs(b.readInt32LE(22))];
      expect([w, h], k).toEqual(/Header/.test(k) ? [150, 57] : [164, 314]);
    }
  }
  expect(n.installerLanguages).toEqual(["ar_SA"]);
  expect(String(n.language)).toBe("1025");
});

test("license.rtf is plain ASCII RTF with right-to-left Arabic paragraphs", () => {
  const raw = fs.readFileSync(path.join(DESK, pkg.build.nsis.license));
  const bad = [...raw].findIndex(c => c > 0x7e && c !== 0x7f || (c < 0x20 && c !== 0x0a && c !== 0x0d && c !== 0x09));
  expect(bad, "first byte outside printable ASCII").toBe(-1);
  const s = raw.toString("latin1");
  expect(s.startsWith("{\\rtf1")).toBe(true);
  expect(s.trimEnd().endsWith("}")).toBe(true);
  // braces balance
  let depth = 0;
  for (let i = 0; i < s.length; i++) { if (s[i] === "\\") { i++; continue; } if (s[i] === "{") depth++; if (s[i] === "}") depth--; expect(depth).toBeGreaterThanOrEqual(0); }
  expect(depth).toBe(0);
  // every paragraph is right to left and right aligned
  const pards = s.split("\\pard").slice(1);
  expect(pards.length).toBeGreaterThan(3);
  pards.forEach((p, i) => { expect(p.startsWith("\\rtlpar"), `paragraph ${i + 1}`).toBe(true); expect(p, `paragraph ${i + 1}`).toMatch(/^\\rtlpar\\qr/); });
  // the text is Arabic written as \uNNNN? escapes, with no long dashes or hidden direction marks
  const cps = [...s.matchAll(/\\u(-?\d+)\?/g)].map(m => Number(m[1]));
  expect(cps.filter(c => c >= 0x600 && c <= 0x6ff).length).toBeGreaterThan(200);
  expect(cps.filter(c => c === 0x2014 || c === 0x2015 || (c >= 0x200b && c <= 0x200f) || (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069))).toEqual([]);
});

test("printing opens a preview window, only for the app's own page, and leaves no file behind", () => {
  const main = fs.readFileSync(path.join(DESK, "main.js"), "utf8"), pre = fs.readFileSync(path.join(DESK, "preload.js"), "utf8");
  expect(pkg.build.files).toContain("preload.js");
  expect(main).toContain('ipcMain.handle("preview", preview)');
  expect(main).toMatch(/e\.senderFrame !== win\.webContents\.mainFrame \|\| !inApp\(e\.senderFrame\.url\)/);
  expect(main).toContain('w.on("closed", () => dropTemp(dir))');
  expect(main).toContain('app.on("will-quit", () => dropTemp(TEMP))');
  expect(main).not.toMatch(/nodeIntegration:\s*true|sandbox:\s*false|contextIsolation:\s*false/);
  expect((pre.match(/ipcRenderer\./g) || []).length).toBe(1);
});
