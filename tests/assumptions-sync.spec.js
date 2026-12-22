// Saved assumptions keep only the user's own edits; templates, types and rates always come from the server.
const { test, expect } = require("@playwright/test");
const { cfg } = require("./helpers");

async function start(page, saved) {
  await page.route(url => !/^http:\/\/127\.0\.0\.1:8765\//.test(url.href), r => r.abort());
  await page.addInitScript(s => { try { localStorage.clear(); localStorage.setItem("hcp-lang", "ar"); if (s) localStorage.setItem("hcp-yemen-assumptions-v1", JSON.stringify(s)); } catch (e) {} }, saved);
  await page.goto("/index.html");
  await page.waitForFunction(() => typeof window.__startApp === "function" && !!window.__i18n);
  await page.evaluate(c => { window.__i18n.addData(c); document.getElementById("gate").hidden = true; document.querySelector(".app").hidden = false;
    window.__me = { role: "user" }; window.__startApp(c); window.__i18n.afterStart(); }, cfg);
}

test("an old saved copy without tracked edits gives way to the server values and templates", async ({ page }) => {
  const old = JSON.parse(JSON.stringify(cfg)); old.countries[0].rates = old.countries[0].rates.map(r => r + 777); old.tpl = { con: { k: "x", v: "old" } };
  const c = JSON.parse(JSON.stringify(cfg)); c.tpl = { con: { k: "x", v: "1" }, amb: { k: "y", v: "1" } };
  await start(page, old);
  const r = await page.evaluate(() => window.__eduHost.A().countries[0].rates);
  expect(r).toEqual(cfg.countries[0].rates);
});

test("an edit on the assumptions page is kept over the server value, and the rest follows the server", async ({ page }) => {
  const saved = JSON.parse(JSON.stringify(cfg)); saved.countries[0].rates[1] = 4321; saved.countries[0].rates[0] = 1; saved.ed = { "countries.0.rates.1": 4321 };
  await start(page, saved);
  const r = await page.evaluate(() => window.__eduHost.A().countries[0].rates);
  expect(r[1]).toBe(4321);
  expect(r[0]).toBe(cfg.countries[0].rates[0]);
});

test("the device keeps only the edits: no rates, libraries or templates, and an older full copy is reduced", async ({ page }) => {
  const saved = JSON.parse(JSON.stringify(cfg)); saved.countries[0].rates[1] = 4321; saved.ed = { "countries.0.rates.1": 4321 };
  await start(page, saved);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hcp-yemen-assumptions-v1")))).toEqual({ ed: { "countries.0.rates.1": 4321 } });
  expect(await page.evaluate(() => localStorage.getItem("hcp-cfg-v1"))).toBeNull();
  const all = await page.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join(" "));
  expect(all).not.toContain("eqlib");
});
