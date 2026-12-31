// Device data: the priced configuration never stays on the device, suspension clears every key, and the fire alarm is required.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");

test("sign-in keeps the prices in memory only, and a suspended account is cleared from the device", async ({ page }) => {
  const { cfg } = require("./helpers");
  let active = true;
  await page.route(url => !/^http:\/\/127\.0\.0\.1:8765\//.test(url.href), r => {
    const u = r.request().url(), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: h });
    if (/\/auth\/v1\/token/.test(u)) return r.fulfill({ status: 200, headers: h, contentType: "application/json", body: JSON.stringify({ access_token: "a", refresh_token: "b", expires_in: 3600, user: { email: "u@example.com" } }) });
    if (/rpc\/get_config/.test(u)) return active ? r.fulfill({ status: 200, headers: h, contentType: "application/json", body: JSON.stringify({ data: cfg, meth: "", me: { email: "u@example.com", name: "تجريبي", role: "user" } }) })
      : r.fulfill({ status: 403, headers: h, contentType: "application/json", body: JSON.stringify({ code: "42501", message: "not_allowed" }) });
    return r.abort();
  });
  await page.addInitScript(() => { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1");
    localStorage.setItem("hcp-lang", "ar"); localStorage.setItem("hcp-cfg-v1", JSON.stringify({ cfg: { old: 1 } }));
    localStorage.setItem("hcp-auth-v1", JSON.stringify({ email: "u@example.com", access: "a", refresh: "b", exp: Date.now() + 36e5 })); });
  await page.goto("/index.html");
  await expect(page.locator("#hub")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("hcp-cfg-v1"))).toBeNull();
  expect(await page.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join(" "))).not.toContain("eqlib");
  await page.evaluate(() => ["hcp-edu-v1-school", "hcp-edu-v1-college", "hcp-dxf-map-v1", "hcp-roads-v1", "hcp-dev-v1", "hcp-energy-v1"].forEach(k => localStorage.setItem(k, "{}")));
  active = false;
  await page.reload();
  await expect(page.locator("#g-blocked")).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => /edu|dxf|roads|dev|energy|yemen-(assum|inputs|tracker)|cfg|auth/.test(k)))).toEqual([]);
});

test("the fire alarm of a school is on at the lowest pricing level and cannot be switched off", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  await page.evaluate(() => { localStorage.setItem("hcp-edu-v1-school", JSON.stringify({ kind: "school", lv: 0, opt: { fa: 0 } })); window.__eduOpen("schools"); });
  await expect(page.locator('#edu [data-opt="fa"]')).toBeChecked();
  await expect(page.locator('#edu [data-opt="fa"]')).toBeDisabled();
  expect(await page.evaluate(() => window.__eduState().R.W.lines.find(l => l.id === "lc_facp").q)).toBe(1);
  expect(errors).toEqual([]);
});
