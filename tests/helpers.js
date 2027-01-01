// Shared helpers: start the app with the fake configuration and collect page errors.
const cfg = require("./fake-config.js");
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PACK = { txt: {}, ui: {}, s: {}, c: { C1: "225453", C2: "257973", GD: "C79B57", RL: "CFDFDD", WS: "EEF5F4", MU: "5C6F6D", INK: "16302E" }, org: { ar: "جهة تجريبية", en: "Test body", the: "The Test body" },
  img: { "logo-w": PNG }, h: { logo: '<img class="q-logo" src="{im:logo-w}" alt="">', logo_en: '<img class="q-logo" src="{im:logo-w}" alt="">', m: "", dia: "",
    foot: '<div class="q-icons"><img src="{im:logo-w}" alt="" style="width:8mm"></div><div class="q-org"><span>جهة تجريبية</span></div>', foot_en: "" } };

// works: true adds an invented flat rate to every works item, so the detailed works bill is built (these numbers are not prices)
async function openApp(page, { en = false, cfg: c0 = cfg, works = false, block = true, ident = false } = {}) {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  // only the local test server is reachable: the database, fonts and every other host are blocked
  // (block: false leaves the requests alone, because a routed page never reaches its service worker)
  if (block) await page.route(url => !/^http:\/\/127\.0\.0\.1:8765\//.test(url.href), r => r.abort());
  await page.addInitScript(lang => { try { localStorage.clear(); localStorage.setItem("hcp-lang", lang); } catch (e) {} }, en ? "en" : "ar");
  await page.goto("/index.html");
  await page.waitForFunction(() => typeof window.__startApp === "function" && !!window.__i18n);
  // ident: the optional visual pack is on, here with invented content
  await page.evaluate(([c0, works, ident]) => {
    const c = JSON.parse(JSON.stringify(c0));
    if (works) c.works = { rates: Object.fromEntries(window.HFCE_WORKS.IT.map(it => [it.id, [10, 15, 20]])),
      cat: Object.fromEntries(window.HFCE_WORKS.IT.map((it, i) => [it.id, 1 + (i % 3)])), gs: Object.fromEntries(window.HFCE_WORKS.IT.map(it => [it.id, 30])),
      src: Object.fromEntries(window.HFCE_WORKS.IT.map(it => [it.id, "دليل تجريبي 2024"])), catTxt: { 2: "تكلفة أنظمة تجريبية", 3: "تقدير تجريبي معاير" },
      yf: { f: [0.5, 0.6, 0.7], method: "طريقة معامل تجريبية", comp: [["أدنى", "0.5", "تجريبي"], ["متوسط", "0.6", "تجريبي"], ["أعلى", "0.7", "تجريبي"]], parts: [["العمالة", "قيمة تجريبية"]] } };
    if (ident) window.IDN.set(JSON.parse(JSON.stringify(ident)), { data: c });
    window.__i18n.addData(c);
    document.getElementById("gate").hidden = true;
    document.querySelector(".app").hidden = false;
    // fake methodology text, standing in for the server copy
    document.getElementById("p-meth").innerHTML = '<div class="card"><h2>المصادر</h2><ul><li>مصدر تجريبي</li></ul></div>';
    window.__me = { role: "user" };
    window.__startApp(c);
    window.__i18n.afterStart();
  }, [c0, works, ident === true ? PACK : ident]);
  return errors;
}

module.exports = { openApp, cfg, PACK };
