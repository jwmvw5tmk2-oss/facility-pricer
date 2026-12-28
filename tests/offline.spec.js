// The saved app opens when the connection is lost or the host answers with a server error. A page with request interception
// never reaches its service worker, so these tests use their own small server and stop it, or make it fail, for real.
const { test, expect } = require("@playwright/test");
const http = require("http"), fs = require("fs"), path = require("path");
const { openApp } = require("./helpers");

const ROOT = path.join(__dirname, ".."), PORT = 8767;
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
// every other host is unreachable in this file, as in the other tests
test.use({ serviceWorkers: "allow", baseURL: `http://127.0.0.1:${PORT}`, launchOptions: { args: ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"], env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } } });

let srv, broken;
test.beforeEach(async () => {
  broken = false;
  srv = http.createServer((q, r) => {
    if (broken) { r.writeHead(503, { "content-type": "text/html" }); return r.end("<title>Unicorn</title>host error"); }
    const u = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(ROOT, u === "/" ? "index.html" : u);
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": TYPE[path.extname(f)] || "application/octet-stream" }); r.end(e ? "" : b); });
  });
  await new Promise(ok => srv.listen(PORT, "127.0.0.1", ok));
});
const stop = () => new Promise(ok => { if (!srv.listening) return ok(); srv.close(ok); srv.closeAllConnections(); });
test.afterEach(stop);

// waitForFunction does not wait for the promise of an async function, so the state is polled with evaluate
const swReady = page => expect.poll(() => page.evaluate(async () => {
  if (!navigator.serviceWorker.controller) return false;
  const ks = await caches.keys(); if (!ks.length) return false;
  const c = await caches.open(ks[0]);
  return (await Promise.all(["./", "js/hfce-equipment.js", "js/hfce-works.js", "js/hfce-dxf.js", "js/hfce-engine.js"].map(f => c.match(f, { ignoreSearch: true })))).every(Boolean);
}), { timeout: 30000 }).toBe(true);

test("without a connection the engine files come from the offline cache", async ({ page }) => {
  await openApp(page, { block: false });
  await swReady(page);
  await stop();
  const errors = await openApp(page, { block: false });
  await expect(page.locator(".app")).toBeVisible();
  await expect(page.locator("#k-total")).not.toBeEmpty();
  await page.locator("#t-out").click();   // the outputs screen works offline too
  await expect(page.locator("#p-out")).toBeVisible();
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});

test("a server error from the host shows the saved app, not the host's error page", async ({ page }) => {
  await openApp(page, { block: false });
  await swReady(page);
  broken = true;
  const errors = await openApp(page, { block: false });
  await expect(page.locator(".app")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("host error");
  expect(errors).toEqual([]);
});
