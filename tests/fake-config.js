// FAKE minimal configuration for automated tests only.
// Every number and name here is invented and has no relation to any real price, rate or project.
// Real pricing data stays in the protected database and must never be copied into this folder.
"use strict";
const loc = name => [{ f: 1, ex: "مدينة تجريبية", name: name + " 1" }, { f: 1.1, ex: "مدينة تجريبية", name: name + " 2" }, { f: 1.2, ex: "مدينة تجريبية", name: name + " 3" }];
const type = (en, ar, unit, cat) => ({ ar, en, unit, cat, cap: "سعة تجريبية", cf: 1, gfa: 100, eq: 1000 });
// fake equipment base prices: every item of the library gets an invented price from its name (the real ones are protected data.eqlib)
const eqlib = (() => {
  const t = require("fs").readFileSync(require("path").join(__dirname, "..", "js", "hfce-equipment.js"), "utf8"), out = {};
  for (const m of t.matchAll(/^\s+(\w+):\s*\[\s*"/gm)) { let h = 0; for (const ch of m[1]) h = (h * 31 + ch.charCodeAt(0)) % 997; out[m[1]] = 500 + h * 50; }
  return out;
})();
// fake roads reference data: invented classes, layers and rates in the shape of data.roads (the real ones are protected)
const roads = {
  v: "test", src: { t: { t: "مصدر تجريبي", ed: "2026", at: "ص 1", st: "o" } },
  rn31: { T: [["T1", null, null], ["T2", 0.3, 0.7], ["T3", 0.7, 1.5], ["T4", 1.5, 3]], S: [["S1", "أقل من 3"], ["S2", "3 و4"], ["S3", "5 إلى 7"], ["S4", "8 إلى 14"]],
    F: [["F1", "S3"], ["F2", "S4"]], k3: [["S2", "GC", 150, "F1"], ["S3", "GC", 120, "F2"]], sn: {},
    ch: { B: { ar: "لوحة تجريبية", en: "Test chart", c: { "F1|T3": [["AC/HRA", 40], ["GB3", 150], ["GS2", 200]], "F1|T4": [["AC/HRA", 50], ["DBM", 60], ["GB1", 150], ["GS2", 200]], "F2|T3": [["AC/HRA", 40], ["GB3", 120]] } } },
    ftb: [["L1", "أقل من 0.1"]] },
  spray: [["prime", "رش تجريبي", "Test prime", 0.2, 0.4, null, null], ["tack_new", "لصق تجريبي جديد", "Test tack new", 0.1, 0.3, null, null],
    ["tack_old", "لصق تجريبي قائم", "Test tack old", 0.2, 0.4, null, null], ["tack_mill", "لصق تجريبي مكشوط", "Test tack milled", 0.4, 0.6, null, null]],
  era: { g15: 120, dc1: 4, dc2: 5 }, aace: [[5, -20, -40, 30, 60], [4, -10, -25, 15, 35], [2, -5, -10, 5, 10]],
  fhwa: [["scope", "مرحلة تجريبية", "Test stage", 20, 40], ["d30", "تصميم أولي تجريبي", "Early test design", 15, 25], ["d70", "تصميم متقدم تجريبي", "Advanced test design", 5, 12], ["d100", "مرحلة نهائية تجريبية", "Final test stage", 0, 0]],
  cmp: { rocks: [{ w: "Test work", k: "a", n: 2, md: 1000, lo: 900, hi: 1100, cn: "Test", y: "2020" }], ardot: [["t", "جسر تجريبي", "Test bridge", 100]], stone: [["t", "تجريبي", "Test", 100, 200]],
    jahaf: { len: 1000, cut: 100, rock: 200, fill: 300 } }
};
module.exports = {
  eqlib, roads, fx: 4, esc: 0.03, ext: 0.1, ffe: 0.05, baseYear: 2026, version: 1,
  scope: { bld: [1, 0.2, 0.5, 0.8], ext: [1, 0.2, 0.5, 0.8], eq: [1, 0.3, 0.6, 1], ffe: [1, 0.3, 0.6, 1], soft: [0.05, 0.05, 0.05, 0.05], cont: [0.05, 0.05, 0.05, 0.05] },
  scopes: ["بناء جديد", "إعادة تأهيل خفيف", "إعادة تأهيل متوسط", "إعادة تأهيل شامل"],
  levels: [{ name: "أدنى", desc: "مستوى تجريبي", rate: 1000, eq: 0.8 }, { name: "متوسط", desc: "مستوى تجريبي", rate: 1500, eq: 1 }, { name: "أعلى", desc: "مستوى تجريبي", rate: 2000, eq: 1.2 }],
  packages: [{ name: "إنشاء وتجهيز وتأثيث (متكامل)", w: 1, e: 1, f: 1 }, { name: "إنشاء فقط", w: 1, e: 0, f: 0 }, { name: "إنشاء وتجهيز طبي", w: 1, e: 1, f: 0 }],
  addons: [{ name: "إضافة تجريبية", en: "Test add-on", price: 1000 }],
  locations: loc("موقع"),
  countries: [{ id: "YE", name: "اليمن", full: "الجمهورية اليمنية", cur: "ريال", fx: 1, eq: 1, area: 1, conf: "منخفضة", basis: "بيانات تجريبية", rates: [1000, 1500, 2000], locations: loc("موقع") }],
  types: [
    type("Rural / District Hospital", "مستشفى ريفي", "سرير", 0),
    type("Maternity Hospital", "مستشفى ولادة", "سرير", 1),
    type("Health Unit (PHC)", "وحدة صحية", "وحدة", 4),
    type("General Hospital", "مستشفى عام", "سرير", 0)
  ],
  i18n: { en: { "اليمن": "Yemen", "الجمهورية اليمنية": "Republic of Yemen", "أدنى": "Low", "متوسط": "Medium", "أعلى": "High", "سرير": "bed", "وحدة": "unit",
    "مستشفى عام": "General hospital", "مستشفى ريفي": "District hospital", "مستشفى ولادة": "Maternity hospital", "إنشاء وتجهيز طبي": "Construction and medical equipment", "وحدة صحية": "Health unit", "بناء جديد": "New build", "إعادة تأهيل خفيف": "Light rehabilitation",
    "إعادة تأهيل متوسط": "Medium rehabilitation", "إعادة تأهيل شامل": "Full rehabilitation", "إنشاء فقط": "Construction only",
    "إنشاء وتجهيز وتأثيث (متكامل)": "Construction, equipment and furnishing (integrated)", "منخفضة": "Low", "إضافة تجريبية": "Test add-on",
    "موقع 1": "Site 1", "موقع 2": "Site 2", "موقع 3": "Site 3", "مدينة تجريبية": "Test city", "مستوى تجريبي": "Test level",
    "بيانات تجريبية": "Test data", "ريال": "riyal", "سعة تجريبية": "Test capacity" } }
};
