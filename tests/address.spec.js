// The app's own address: invitations and the desktop shell use it, the first address sends people there, and the offline copy
// works on a host that serves index.html as "/".
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { openApp } = require("./helpers");
const ROOT = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const HOME = "https://project-cost-estimator.pages.dev/", OLD = "https://jwmvw5tmk2-oss.github.io/facility-pricer/", SECOND = "https://facility-pricer.pages.dev/";

// the first address answered from the files here; the new address answered with a marker page
async function hosts(page) {
  await page.route(/^https?:\/\//, r => {
    const u = r.request().url();
    if (u.startsWith(HOME)) return r.fulfill({ contentType: "text/html", body: "<title>new home</title>" });
    if (u.startsWith(OLD) || u.startsWith(SECOND)) {
      const f = path.join(ROOT, new URL(u).pathname.replace(/^\/(facility-pricer\/)?/, "") || "index.html");
      return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: "" });
    }
    return r.abort();
  });
}

test("the invitation, the desktop shell and its waiting page use the app's address", () => {
  expect(read("index.html")).toContain(`APP_URL = "${HOME}"`);
  expect(read("index.html")).not.toMatch(/github\.io/);
  for (const f of ["index.html", "404.html", "desktop/main.js", "desktop/offline.html"]) expect(read(f), f).not.toContain(SECOND);
  for (const f of ["desktop/main.js", "desktop/offline.html"]) { expect(read(f), f).toContain(`HOME = "${HOME}"`); expect(read(f), f).not.toMatch(/github\.io/); }
});
for (const [at, from] of [["the first", OLD], ["the second", SECOND]]) {
test(`${at} address sends a signed-out visitor to the app's address`, async ({ page }) => {
  await hosts(page);
  await page.goto(from);
  await expect(page).toHaveURL(HOME);
  await expect(page).toHaveTitle("new home");
});
test(`a signed-in user on ${at} address keeps the page and gets a notice with the way over`, async ({ page }) => {
  await hosts(page);
  await page.addInitScript(() => { if (/github|^facility-pricer/.test(location.host)) localStorage.setItem("hcp-auth-v1", JSON.stringify({ access: "x", refresh: "y", exp: 0 })); });
  await page.goto(from);
  const bar = page.locator("#moved");
  await expect(bar).toBeVisible();
  expect(page.url()).toBe(from);
  await bar.locator("button").first().click();
  await expect(page).toHaveURL(HOME);
});
test(`the desktop shell is not sent away from ${at} address`, async ({ browser }) => {
  const ctx = await browser.newContext({ userAgent: "Mozilla/5.0 HFCE/1.2.5 Chrome/140 Electron/45.8.2", serviceWorkers: "block" });
  const page = await ctx.newPage(); await hosts(page);
  await page.goto(from); await page.waitForTimeout(800);
  expect(page.url()).toBe(from);
  await expect(page.locator("#moved")).toHaveCount(0);
  await ctx.close();
});
}
test("no notice on the app's own address", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#moved")).toHaveCount(0);
});
test("the offline copy never keeps index.html by name, which the host answers with a redirect", () => {
  const sw = read("sw.js");
  expect(sw).not.toMatch(/"index\.html"/);
  expect(sw).toContain('caches.match("./")');
  expect(fs.existsSync(path.join(ROOT, "404.html"))).toBe(true);   // without it the host answers a missing file with the app page
});
test("school form: school type holds the stages and student group holds boys, girls or mixed", async ({ page }) => {
  const js = read("js/hfce-edu.js");
  expect(js).toMatch(/<span>نوع المدرسة<\/span><select data-k="stage">/);
  expect(js).toMatch(/<legend>فئة الطلاب<\/legend>\$\{seg\("gender"/);
  expect(js).not.toContain("المرحلة الدراسية");
  expect(read("index.html")).toContain('"فئة الطلاب": "Student group"');
});
