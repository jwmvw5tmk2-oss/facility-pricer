// The app carries no organisation identity. An optional visual pack is an encrypted file: the server gives its key to one account only.
const { test, expect } = require("@playwright/test");
const fs = require("fs"), path = require("path"), crypto = require("crypto"), zlib = require("zlib");
const cfg = require("./fake-config.js"), { openApp } = require("./helpers.js");
const SB = /^https:\/\/[a-z0-9]+\.supabase\.co\//, PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PACK = { txt: { "جدول كميات ومواصفات التجهيز (Excel)": "جدول تجريبي خاص (Excel)" }, ui: {}, s: {}, css: ":root[data-idn]{--t-x:1}", c: { C1: "225453", C2: "257973", GD: "C79B57", RL: "CFDFDD", WS: "EEF5F4", MU: "5C6F6D", INK: "16302E" },
  org: { ar: "جهة تجريبية", en: "Test body", the: "The Test body" }, img: { "logo-w": PNG }, h: { logo: '<img class="q-logo" src="{im:logo-w}" alt="">', logo_en: "", m: "", dia: "", foot: '<div class="q-org">جهة تجريبية</div>', foot_en: "" }, cfg: [], tpl: {}, meth: [["عام", "خاص"]] };
const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), en = crypto.createCipheriv("aes-256-gcm", key, iv);
const BIN = Buffer.concat([iv, en.update(zlib.gzipSync(JSON.stringify(PACK))), en.final(), en.getAuthTag()]);

async function open(page, me, ident, calls = []) {
  await page.route(u => !/^http:\/\/127\.0\.0\.1:8765\//.test(u.href) && !SB.test(u.href), r => r.abort());
  await page.route(/tpl\/p\.bin/, r => { calls.push("pack"); return r.fulfill({ status: 200, contentType: "application/octet-stream", body: BIN }); });
  await page.route(SB, r => {
    const fn = new URL(r.request().url()).pathname.split("/").pop(), j = (o, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
    if (fn === "set_identity") { calls.push(r.request().postDataJSON()); return j(true); }
    return j(fn === "get_config" ? Object.assign({ data: cfg, me, meth: "<p>نص عام</p>" }, ident) : fn === "check_access" ? true : []);
  });
  await page.addInitScript(s => { localStorage.setItem("hcp-lang", "ar"); sessionStorage.setItem("hcp-sector", "health"); localStorage.setItem("hcp-auth-v1", JSON.stringify(s)); }, { access: "a", refresh: "r1", exp: Date.now() + 36e5, email: me.email });
  await page.goto("/index.html"); await expect(page.locator("#k-total")).not.toBeEmpty();
  return calls;
}
const A = { email: "a@example.com", name: "مدير", role: "admin" };

test("the published files name no organisation and carry none of its pictures", () => {
  const root = path.join(__dirname, ".."), files = ["index.html", "sw.js", "404.html", "manifest.webmanifest", "logo.svg"].concat(fs.readdirSync(path.join(root, "js")).map(f => "js/" + f));
  // the words are put together here so that this file does not hold them either
  const bad = new RegExp([["السعودي", "لتنمية"].join(" "), "SD" + "RPY", ["Development and", "Reconstruction"].join(" "), "brand/"].join("|"), "i");
  for (const f of files) { const p = path.join(root, f); if (fs.existsSync(p)) expect((fs.readFileSync(p, "utf8").match(bad) || [""])[0], f).toBe(""); }
  expect(fs.existsSync(path.join(root, "brand"))).toBe(false);
});

test("without the pack there are no tender booklets and the outputs are black and grey", async ({ page }) => {
  await openApp(page, { works: true }); await page.click("#t-out");
  await expect(page.locator("#out-tender")).toBeHidden(); await expect(page.locator("#out-eqd")).toBeHidden(); await expect(page.locator('[data-o="dur"]')).toBeHidden(); await expect(page.locator("#out-boq")).toBeVisible();
  await expect(page.locator("#p-out")).not.toContainText("كراسة", { useInnerText: true });
  const q = page.locator("#q-wrap .q-sheet"); await expect(q.locator(".q-logo")).toHaveCount(0); await expect(q.locator(".q-foot")).toBeHidden();
  expect(await q.locator(".q-hero").evaluate(e => getComputedStyle(e).backgroundColor)).toBe("rgb(43, 47, 51)");
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("#out-boq")]), z = fs.readFileSync(await d.path()).toString("latin1");
  expect(z).not.toContain("225453"); expect(z).toContain("2B2F33"); expect(z).not.toContain("xl/media/");
});

test("another manager or user never sees the switch and nothing is asked for", async ({ page }) => {
  const calls = await open(page, A, {}); await page.click("#t-users");
  await expect(page.locator("#u-form")).toBeVisible(); await expect(page.locator("#u-idn")).toHaveCount(0); expect(calls).toEqual([]);
  expect(await page.evaluate(() => [IDN.on, document.documentElement.hasAttribute("data-idn")])).toEqual([false, false]);
});

test("the owner sees the switch, off by default, and turning it on asks the server", async ({ page }) => {
  const calls = await open(page, Object.assign({ owner: true }, A), {}); await page.click("#t-users");
  await expect(page.locator("#u-idn b")).toHaveText("تغيير الهوية البصرية"); await expect(page.locator("#u-idn-on")).not.toBeChecked();
  await Promise.all([page.waitForNavigation(), page.click("#u-idn label")]); expect(calls).toEqual([{ p_on: true }]);
});

test("with the switch on, the pack is opened and applied", async ({ page }) => {
  await open(page, Object.assign({ owner: true }, A), { ident: { k: key.toString("base64"), v: "1" } });
  await page.click("#t-users"); await expect(page.locator("#u-idn-on")).toBeChecked();
  await page.click("#t-out"); await expect(page.locator("#out-tender")).toBeVisible(); await expect(page.locator("#out-eqb")).toHaveText("جدول تجريبي خاص (Excel)");
  await expect(page.locator("#q-wrap .q-org")).toHaveText("جهة تجريبية"); await expect(page.locator("#p-meth")).toContainText("نص خاص");
});

test("a pack that cannot be opened leaves the plain app working", async ({ page }) => {
  await open(page, Object.assign({ owner: true }, A), { ident: { k: crypto.randomBytes(32).toString("base64"), v: "1" } });
  expect(await page.evaluate(() => IDN.on)).toBe(false); await page.click("#t-users"); await expect(page.locator("#u-idn-on")).toBeAttached();
});
