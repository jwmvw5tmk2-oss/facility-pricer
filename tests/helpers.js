// Shared helpers: start the app with the fake configuration and collect page errors.
const cfg = require("./fake-config.js");

// works: true adds an invented flat rate to every works item, so the detailed works bill is built (these numbers are not prices)
async function openApp(page, { en = false, cfg: c0 = cfg, works = false } = {}) {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  // only the local test server is reachable: the database, fonts and every other host are blocked
  await page.route(url => !/^http:\/\/127\.0\.0\.1:8765\//.test(url.href), r => r.abort());
  await page.addInitScript(lang => { try { localStorage.clear(); localStorage.setItem("hcp-lang", lang); } catch (e) {} }, en ? "en" : "ar");
  await page.goto("/index.html");
  await page.waitForFunction(() => typeof window.__startApp === "function" && !!window.__i18n);
  await page.evaluate(([c0, works]) => {
    const c = JSON.parse(JSON.stringify(c0));
    if (works) c.works = { rates: Object.fromEntries(window.HFCE_WORKS.IT.map(it => [it.id, [10, 15, 20]])) };
    window.__i18n.addData(c);
    document.getElementById("gate").hidden = true;
    document.querySelector(".app").hidden = false;
    // fake methodology text, standing in for the server copy
    document.getElementById("p-meth").innerHTML = '<div class="card"><h2>المصادر</h2><ul><li>مصدر تجريبي</li></ul></div>';
    window.__me = { role: "user" };
    window.__startApp(c);
    window.__i18n.afterStart();
  }, [c0, works]);
  return errors;
}

module.exports = { openApp, cfg };
