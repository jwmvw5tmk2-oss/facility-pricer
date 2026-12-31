// invented rates only
const KEYS = ["g_h", "g_d", "g_s", "g_c", "pv_eq", "pv_bos", "pv_sc", "bess", "ss33", "ss132", "ss220", "bay33", "bay132", "bay220", "bay400", "tr33", "tr132", "tr220", "mv", "lv", "t100", "t160", "conn", "cab", "tk_l", "tk_s"].concat([132, 220, 400].flatMap(v => [`ol${v}_1`, `ol${v}_2`]));
const energy = { v: 1, rate: { base: 2026, it: Object.fromEntries(KEYS.map((k, i) => [k, [100 + i, 200 + i, 300 + i, "drv", 0]])) }, src: [["مصدر تجريبي", "Test source", "https://example.com/a", "2026"]], ov: { st: 3, sv: 5, cont: [25, 15, 10, 5] },
  cmp: [{ ar: "محطة تجريبية", en: "Test plant", url: "https://example.com/b", src: ["جهة تجريبية", "Test body"], v: 1000, y: "2025", n: ["وصف تجريبي", "Test note"], e: { type: "pv", V: { pv: { cap: 7, bs: 0, ln: 0 } } } }, { ar: "مشروع تجريبي آخر", en: "Test other", url: "https://example.com/c", src: ["جهة تجريبية", "Test body"], y: "", n: ["وصف تجريبي", "Test note"], e: { type: "tank" }, o: 1 }] };
module.exports = { energy };
