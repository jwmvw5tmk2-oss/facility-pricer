// Static checks on the repository files: version pairing and no secrets or hidden characters.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

test("service worker cache name follows APP_VER", () => {
  const ver = (read("index.html").match(/const APP_VER = "([\d.]+)"/) || [])[1];
  expect(ver).toBeTruthy();
  expect(read("sw.js")).toContain(`const CACHE = "hcp-${ver}"`);
});

test("no secret keys or hidden direction marks in the web files", () => {
  for (const f of ["index.html", "sw.js", "tests/fake-config.js"]) {
    const s = read(f);
    expect(s, f).not.toMatch(/sb_secret_|service_role|-----BEGIN [A-Z ]*PRIVATE KEY/);
    expect(s, f).not.toMatch(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/);
  }
});
