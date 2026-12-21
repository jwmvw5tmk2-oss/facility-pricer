// Loading: the sign-in screen is usable before the engine files arrive, the engine files load in the background,
// a signed-in user's app opens once they are in, and the app still opens offline after the first visit. Fake configuration only.
const { test, expect } = require("@playwright/test");
const cfg = require("./fake-config.js");
const { openApp } = require("./helpers");

const ENGINE = /\/js\/hfce-(equipment|works|engine)\.js/;
const JSON_H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Content-Type": "application/json" };

test("the sign-in screen works while the engine files are still loading", async ({ page }) => {
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  let release; const held = new Promise(r => { release = r; });
  await page.route(u => !/^http:\/\/127\.0\.0\.1:8765\//.test(u.href), r => r.abort());
  await page.route(ENGINE, async r => { await held; await r.continue(); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto("/index.html", { waitUntil: "commit" });
  const email = page.locator("#gate input").first();
  await expect(email).toBeVisible();
  await email.fill("someone@example.test");
  await expect(email).toHaveValue("someone@example.test");
  expect(await page.evaluate(() => typeof window.__startApp)).toBe("undefined");
  release();
  await page.waitForFunction(() => typeof window.__startApp === "function" && !!window.HFCE_WORKS && !!window.HFCE_BOQ);
  expect(errors).toEqual([]);
});

test("a signed-in user's app opens after the engine files arrive", async ({ page }) => {
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  let release; const held = new Promise(r => { release = r; });
  await page.route(u => !/^http:\/\/127\.0\.0\.1:8765\//.test(u.href), async r => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: JSON_H });
    if (/\/rest\/v1\/rpc\/get_config/.test(r.request().url()))
      return r.fulfill({ status: 200, headers: JSON_H, body: JSON.stringify({ data: cfg, me: { role: "user", email: "someone@example.test" }, meth: "<div class=\"card\"><h2>المصادر</h2><ul><li>مصدر تجريبي</li></ul></div>" }) });
    return r.abort();
  });
  await page.route(ENGINE, async r => { await held; await r.continue(); });
  await page.addInitScript(() => { try { localStorage.clear(); localStorage.setItem("hcp-auth-v1", JSON.stringify({ access: "a", refresh: "r", exp: Date.now() + 3e6, email: "someone@example.test" })); } catch (e) {} });
  await page.goto("/index.html", { waitUntil: "commit" });
  await page.waitForTimeout(400);
  await expect(page.locator(".app")).toBeHidden();
  release();
  await expect(page.locator(".app")).toBeVisible();
  await expect(page.locator("#gate")).toBeHidden();
  await expect(page.locator("#k-total")).not.toBeEmpty();
  expect(errors).toEqual([]);
});

test("signing in when the engine file failed to load returns to the sign-in screen with a message", async ({ page }) => {
  await page.route(u => !/^http:\/\/127\.0\.0\.1:8765\//.test(u.href), async r => {
    const url = r.request().url();
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: JSON_H });
    if (/\/auth\/v1\/token/.test(url)) return r.fulfill({ status: 200, headers: JSON_H, body: JSON.stringify({ access_token: "a", refresh_token: "r", expires_in: 3600, user: { email: "someone@example.test" } }) });
    if (/\/rest\/v1\/rpc\/get_config/.test(url)) return r.fulfill({ status: 200, headers: JSON_H, body: JSON.stringify({ data: cfg, me: { role: "user" }, meth: "" }) });
    return r.abort();
  });
  await page.route(/\/js\/hfce-engine\.js/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto("/index.html");
  await page.fill("#g-email", "someone@example.test");
  await page.fill("#g-pass", "not-a-real-password");
  await page.locator("#g-login button[type=submit]").click();
  await expect(page.locator("#g-login")).toBeVisible();
  await expect(page.locator("#g-login button[type=submit]")).toBeEnabled();
  await expect(page.locator(".app")).toBeHidden();
  // the saved session is kept for the next attempt
  expect(await page.evaluate(() => !!localStorage.getItem("hcp-auth-v1"))).toBe(true);
});

// the service worker settles at its own pace in a headless browser: both tests wait until it controls the page and holds
// the app shell, and get two retries for the rare start where Chromium has not handed the page to it yet
const swReady = page => page.waitForFunction(async () => {
  const r = await navigator.serviceWorker.getRegistration(); if (!r || !r.active || !navigator.serviceWorker.controller) return false;
  const ks = await caches.keys(); if (!ks.length) return false;
  const c = await caches.open(ks[0]);
  return (await Promise.all(["index.html", "js/hfce-equipment.js", "js/hfce-works.js", "js/hfce-dxf.js", "js/hfce-engine.js"].map(f => c.match(f, { ignoreSearch: true })))).every(Boolean);
}, null, { timeout: 30000 });
test.describe("offline after the first visit", () => {
  test.use({ serviceWorkers: "allow" });
  test.describe.configure({ retries: 2 });
  test("the engine files come from the offline cache", async ({ page, context }) => {
    await openApp(page);
    await swReady(page);
    await context.setOffline(true);
    const errors = await openApp(page);
    await expect(page.locator(".app")).toBeVisible();
    await expect(page.locator("#k-total")).not.toBeEmpty();
    // the outputs screen works offline too
    await page.locator("#t-out").click();
    await expect(page.locator("#p-out")).toBeVisible();
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
    await context.setOffline(false);
  });
  test("a server error from the host shows the saved app, not the host's error page", async ({ page, context }) => {
    await openApp(page);
    await swReady(page);
    await context.route(/127\.0\.0\.1:8765\/(index\.html)?(\?.*)?$/, r => r.fulfill({ status: 503, contentType: "text/html", body: "<title>Unicorn</title>host error" }));
    const errors = await openApp(page);
    await expect(page.locator(".app")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("host error");
    expect(errors).toEqual([]);
    await context.unroute(/127\.0\.0\.1:8765\/(index\.html)?(\?.*)?$/);
  });
});
