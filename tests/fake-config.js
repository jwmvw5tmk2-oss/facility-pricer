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
module.exports = {
  eqlib, fx: 4, esc: 0.03, ext: 0.1, ffe: 0.05, baseYear: 2026, version: 1,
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
