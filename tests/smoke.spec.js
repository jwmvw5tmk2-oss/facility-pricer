// Smoke tests that run with every update. Fake configuration only: no real prices or rates.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");

const num = s => Number(String(s || "").replace(/[^\d.]/g, "")) || 0;
const TABS = ["calc", "dash", "boq", "wk", "out", "ops", "trk", "ref", "brk", "as", "meth"];
const AR = /[\u0600-\u06FF]/;

test("page loads with no page errors", async ({ page }) => {
  const errors = await openApp(page);
  await expect(page.locator(".app")).toBeVisible();
  await expect(page.locator("#p-calc")).toBeVisible();
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test("calculator computes and reacts to the number of units", async ({ page }) => {
  const errors = await openApp(page);
  const total = page.locator("#k-total");
  await expect(total).not.toBeEmpty();
  const t1 = num(await total.textContent());
  expect(t1).toBeGreaterThan(0);
  await page.fill("#in-units", "200");
  await page.locator("#in-units").dispatchEvent("input");
  await page.locator("#in-units").dispatchEvent("change");
  await expect.poll(async () => num(await total.textContent())).toBeGreaterThan(t1);
  expect(num(await page.locator("#k-unit").textContent())).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("every tab opens its own panel", async ({ page }) => {
  const errors = await openApp(page);
  for (const t of TABS) {
    await page.click("#t-" + t);
    await expect(page.locator("#p-" + t)).toBeVisible();
    await expect(page.locator("#t-" + t)).toHaveAttribute("aria-selected", "true");
    for (const o of TABS.filter(x => x !== t)) await expect(page.locator("#p-" + o)).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test("equipment bill of quantities builds through HFCE_BOQ.build", async ({ page }) => {
  const errors = await openApp(page);
  const r = await page.evaluate(() => {
    const B = window.HFCE_BOQ;
    const out = B.build({ en: "General Hospital", unit: "سرير" }, 100);
    const none = B.build({ en: "Not a facility type" }, 100);
    return { n: out ? out.lines.length : 0, bad: out ? out.lines.filter(l => !(l.q > 0) || !l.ar || !l.en).length : -1, none };
  });
  expect(r.n).toBeGreaterThan(50);
  expect(r.bad).toBe(0);
  expect(r.none).toBeNull();
  await page.click("#t-boq");
  await expect(page.locator("#bq-table tbody tr").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("English mode leaves no Arabic in the main screens", async ({ page }) => {
  const errors = await openApp(page, { en: true });
  await expect(page.locator(".app")).toHaveAttribute("dir", "ltr");
  const leftovers = [];
  for (const t of ["calc", "dash", "boq", "out"]) {
    await page.click("#t-" + t);
    await expect(page.locator("#p-" + t)).toBeVisible();
    const bad = await page.evaluate(([id, src]) => {
      const rx = new RegExp(src), out = [];
      const root = document.getElementById("p-" + id), nav = document.querySelector(".tabs");
      [nav, root].forEach(r => {
        const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const el = n.parentElement;
          if (!el || el.closest("[data-no-tr],script,style,[hidden]") || !el.offsetParent) continue;
          if (rx.test(n.nodeValue)) out.push(n.nodeValue.trim());
        }
      });
      return out;
    }, [t, AR.source]);
    bad.forEach(s => leftovers.push(t + ": " + s));
  }
  expect(leftovers).toEqual([]);
  expect(errors).toEqual([]);
});
