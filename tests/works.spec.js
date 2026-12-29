// Works and equipment bills for small buildings and for facilities with a narrower scope. Invented flat rates only, not prices.
const { test, expect } = require("@playwright/test");
const { openApp } = require("./helpers");

const T = (en, gfa, cat = 0) => ({ en, gfa, cat, ar: en, unit: "سرير", cf: 1, eq: 1000 });
// drivers and quantities of a works bill built with a flat rate for every item
const bill = (page, t, n, area, ov) => page.evaluate(([t, n, area, ov]) => {
  const W = window.HFCE_WORKS, A = { works: { rates: Object.fromEntries(W.IT.map(i => [i.id, [1, 1, 1]])) } };
  const r = W.build(t, n, area, 1, A, ov || null), g = r.G;
  return { q: Object.fromEntries(r.lines.map(l => [l.id, l.q])), O: r.O, G: { or: g.or, F: g.F, ward: g.ward, beds: g.beds, icu: g.icu } };
}, [t, n, area, ov]);
const eq = (page, t, n) => page.evaluate(([t, n]) => window.HFCE_BOQ.build(t, n, null).lines.map(l => l.key), [t, n]);
const drv = (page, t, n) => page.evaluate(([t, n]) => window.HFCE_BOQ.drivers(t, n), [t, n]);

test("theatres of an eye hospital and a cardiac centre are counted once", async ({ page }) => {
  await openApp(page);
  for (const [en, k] of [["Eye Hospital", "eyeor"], ["Cardiac Center", "cts"]]) {
    const d = await drv(page, T(en, 130), 60), b = await bill(page, T(en, 130), 60, 7800);
    expect(b.G.or, en).toBe(Math.max(d.or || 0, d[k] || 0));
  }
});

test("ward and intensive care beds never exceed the beds of the facility", async ({ page }) => {
  await openApp(page);
  for (const [en, n] of [["Burns Centre", 20], ["Chest & Infectious Diseases Hospital", 100], ["Isolation / Epidemic Treatment Centre", 40], ["General Hospital", 100]]) {
    const d = await drv(page, T(en, 100), n), b = await bill(page, T(en, 100), n, 5000);
    expect(b.G.ward + b.G.icu, en).toBeLessThanOrEqual(n);
    if (/Isolation|Burns/.test(en)) expect((d.ward || 0) + (d.iso || 0) + (d.icu || 0), en).toBeLessThanOrEqual(n);
  }
});

test("a building under 3,000 m2 takes one floor and lighter systems, and the user can still change them", async ({ page }) => {
  await openApp(page);
  const t = T("General Hospital", 100), s = await bill(page, t, 20, 2000), l = await bill(page, t, 60, 6000);
  expect(s.G.F).toBe(1); expect(l.G.F).toBe(2);
  for (const k of ["bms", "acs", "clean", "orpan", "pa"]) { expect(s.O[k], k).toBe(0); expect(l.O[k], k).toBe(1); }
  const u = await bill(page, t, 20, 2000, { opt: { bms: 1 }, geo: { floors: 2 } });
  expect(u.O.bms).toBe(1); expect(u.G.F).toBe(2);
});

test("a small clinic has no core network, control room or sprinklers; a small hospital and a dialysis centre keep sprinklers", async ({ page }) => {
  await openApp(page);
  const c = await bill(page, T("Specialty Polyclinic", 60, 2), 16, 960);
  for (const id of ["lc_core", "lc_mon", "ff_spk", "ff_spipe", "ff_zcv", "ff_fdc", "ele_smdb", "ex_well"]) expect(c.q[id] || 0, id).toBe(0);
  for (const id of ["ff_hose", "lc_facp", "ele_mdb", "lc_rack"]) expect(c.q[id], id).toBeGreaterThan(0);
  for (const [en, n, a] of [["Rural / District Hospital", 12, 960], ["Hemodialysis Center", 30, 900]]) {
    const h = await bill(page, T(en, 80, 2), n, a);
    expect(h.q.ff_spk, en).toBeGreaterThan(0); expect(h.q.ff_spipe, en).toBeGreaterThan(0);
  }
});

test("central plant of a small building is one whole set at a price sized to the building", async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => [1440, 2400, 2800, 6000].map(a => {
    const W = window.HFCE_WORKS, A = { works: { rates: Object.fromEntries(W.IT.map(i => [i.id, [1000, 1000, 1000]])) } };
    const b = W.build({ en: "Rural / District Hospital", gfa: 80, cat: 0, unit: "سرير" }, a / 80, a, 1, A, null);
    return ["ele_mdb", "ff_pump", "pl_boost", "mg_comp"].map(id => { const l = b.lines.find(l => l.id === id); return l && [l.q, Math.round(l.p), l.basis.includes("لحجم المبنى")]; });
  }));
  expect(r[0]).toEqual([[1, 350, true], [1, 350, true], [1, 350, true], [1, 350, true]]);
  expect(r[1][0]).toEqual([1, 480, true]); expect(r[2][1]).toEqual([1, 560, true]); expect(r[3][1]).toEqual([1, 1000, false]);
});

test("main feeders of a small building follow its length", async ({ page }) => {
  await openApp(page);
  const t = T("Rural / District Hospital", 80), a = await bill(page, t, 12, 960), b = await bill(page, t, 35, 2800);
  expect(a.q.ele_cmain).toBeLessThan(b.q.ele_cmain); expect(b.q.ele_cmain).toBeLessThanOrEqual(2 * 4 * (45 + 4.5));
});

test("equipment outside the scope of a facility stays out of its bill and stays in the general hospital", async ({ page }) => {
  await openApp(page);
  const g = await eq(page, T("General Hospital", 100), 100);
  for (const k of ["or.lapa", "or.carm", "img.us_gen"]) expect(g, k).toContain(k);
  for (const [en, n, out] of [["Rural / District Hospital", 35, ["or.lapa", "or.carm", "ict.his_base", "dental.opg"]], ["Field / Prefabricated Hospital", 50, ["or.lapa", "supp.biomed", "lab.bact"]],
    ["Eye Hospital", 40, ["or.lapa", "or.tourn"]], ["MCH Center / EmONC", 20, ["img.xr_dr", "or.carm"]], ["Burns Centre", 20, ["or.lapa", "dental.opg"]], ["Medical Rehabilitation Center", 50, ["lab.immuno", "img.xr_mob"]]]) {
    const L = await eq(page, T(en, 100), n);
    expect(L.length, en).toBeGreaterThan(20);
    for (const k of out) expect(L, en + " " + k).not.toContain(k);
  }
  const o = await drv(page, T("Oncology Center (without Radiotherapy)", 70), 50);
  expect([o.or || 0, o.icu || 0, o.endo || 0]).toEqual([0, 0, 0]);
  expect(await eq(page, T("MCH Center / EmONC", 90), 20)).toContain("or.xr_mob");
});

test("day chemotherapy, eye and rehabilitation centres are equipped for their capacity, with one hospital information system", async ({ page }) => {
  await openApp(page);
  const O = T("Oncology Center (without Radiotherapy)", 70), Y = T("Eye Hospital", 130), M = T("Medical Rehabilitation Center", 110);
  const o = await drv(page, O, 50), y = await drv(page, Y, 40), m = await drv(page, M, 50);
  expect(o.ward + o.chemo).toBe(50);            // beds and chairs together are the capacity
  expect(y.eye).toBe(12); expect(m.physio).toBe(18);
  const L = await eq(page, O, 50); expect(L).not.toContain("dental.opg"); expect(L).toContain("onc.chemochair"); expect(L).toContain("ward.bed_e");
  for (const [t, n] of [[O, 50], [Y, 40], [M, 50]]) { const k = await eq(page, t, n); expect(k, t.en).not.toContain("ict.his_base"); expect(k, t.en).toContain("ict.his"); expect(k, t.en).toContain("ict.srv"); }
  // larger centres and general hospitals keep the separate core licence
  expect(await eq(page, O, 80)).toContain("ict.his_base"); expect(await eq(page, T("General Hospital", 100), 100)).toContain("ict.his_base");
});

test("the works bill prices buildings from 800 m2 and the note says so", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  const set = async n => { await page.fill("#in-units", String(n)); await page.locator("#in-units").dispatchEvent("input"); await page.locator("#in-units").dispatchEvent("change"); };
  await page.locator("#in-cls .chip").nth(1).click();
  await set(8); await expect(page.locator("#cls-note")).not.toContainText("بسعر المتر المربع");
  await set(7); await expect(page.locator("#cls-note")).toContainText("800 م²");
  expect(errors).toEqual([]);
});

test("a system in the equipment bill is not counted again in the works bill", async ({ page }) => {
  await openApp(page);
  const DUP = { ro: ["pl_ro"], ncall: ["lc_ncbed", "lc_ncpull", "lc_ncdome", "lc_ncmst", "lc_ncblue"], net: ["lc_sw", "lc_core", "lc_ap"] };
  const has = (page, t, n) => page.evaluate(([t, n]) => { const b = window.HFCE_BOQ.build(t, n, null); return b ? b.lines.map(l => l.id) : []; }, [t, n]);
  for (const [en, n, a] of [["General Hospital", 100, 10000], ["Rural / District Hospital", 35, 2800], ["Specialty Polyclinic", 40, 2400], ["Hemodialysis Center", 40, 1200]]) {
    const e = await has(page, T(en, 100), n), b = await bill(page, T(en, 100), n, a);
    for (const [k, ids] of Object.entries(DUP)) if (e.includes(k)) for (const id of ids) expect(b.q[id] || 0, `${en} ${id}`).toBe(0);
    // cabling, data points and racks stay with the building
    for (const id of ["lc_dpt", "lc_rack"]) expect(b.q[id], `${en} ${id}`).toBeGreaterThan(0);
  }
  // a facility whose equipment bill has no nurse call keeps it in the works bill
  const x = await page.evaluate(() => {
    const W = window.HFCE_WORKS, B = window.HFCE_BOQ, A = { works: { rates: Object.fromEntries(W.IT.map(i => [i.id, [1, 1, 1]])) } }, o = B.build, t = { en: "General Hospital", gfa: 100, cat: 0, unit: "سرير" };
    const q = r => Object.fromEntries(r.lines.map(l => [l.id, l.q])), a = q(W.build(t, 100, 10000, 1, A, null));
    B.build = (...z) => { const r = o(...z); r.lines = r.lines.filter(l => !["ncall", "nstat", "recep"].includes(l.id)); return r; };
    const b = q(W.build(t, 100, 10000, 1, A, null)); B.build = o; return { a, b };
  });
  expect(x.a.lc_ncbed || 0).toBe(0); expect(x.b.lc_ncbed).toBeGreaterThan(0);
  // counters of nurse stations and reception leave the joinery, the room cabinets stay
  expect(x.a.arc_fit).toBeGreaterThan(0); expect(x.b.arc_fit).toBeGreaterThan(x.a.arc_fit + 30);
});

test("a weak price is marked beside its item, a separate price stays outside the total, and a built-up price does not claim the guide", async ({ page }) => {
  const errors = await openApp(page, { works: true });
  const r = await page.evaluate(() => {
    const H = window.__eduHost, W = H.A().works, t = { hv_ahu: 1, str_exc: 1, hv_ctrl: 1 };
    W.gs = { hv_ahu: 100, str_exc: 100, hv_ctrl: 100 }; W.yf = Object.assign({}, W.yf, { f: [0.5, 0.6, 0.7] });
    W.rates.hv_ahu = [50, 20, 70]; W.rates.str_exc = [50, 60, 70];
    W.cat = { hv_ahu: 4, str_exc: 2, hv_ctrl: 2 }; W.cat0 = { hv_ahu: 2 }; W.catTxt = { 2: "تكلفة الأنظمة", 4: "تحليل السعر" };
    W.conf = { hv_ahu: { z: "Z02", cf: "low", why: "<b>سبب</b>", whyEn: "reason", src: [["مصدر", "https://example.org/a", 1]] }, hv_ctrl: { z: "Z06", cf: "mid", src: [], alt: [{ ar: "سعر منفصل تجريبي", en: "apart", v: [1111, 2222, 3333] }] } };
    return { lo: H.wkPrice("hv_ahu", 0), mid: H.wkPrice("hv_ahu", 1), other: H.wkPrice("str_exc", 1), tag: H.conf.tag(H.conf.of("hv_ahu")), none: H.conf.tag(H.conf.of("hv_ctrl")), alt: H.conf.src(H.conf.of("hv_ctrl")) };
  });
  expect(r.mid).toBe("تحليل السعر");
  expect(r.lo).toContain("100 ر.س في السعودية × معامل اليمن 0.5");
  expect(r.other).toContain("معامل اليمن 0.6");
  expect(r.tag).toContain("ثقة ضعيفة");
  expect(r.tag).not.toContain("<b>سبب");
  expect(r.none).toBe("");
  expect(r.alt).toContain("2,222");
  expect(r.alt).toContain("خارج الإجمالي");
  expect(errors).toEqual([]);
});

test("the basic rural hospital has one theatre, basic laboratory and sterilising, and leaves out the systems of a full hospital", async ({ page }) => {
  await openApp(page);
  const B = T("Basic Rural Hospital", 55), R = T("Rural / District Hospital", 80), d = await drv(page, B, 20), L = await eq(page, B, 20);
  expect([d.or, d.icu || 0, d.dial || 0, d.lab || 0]).toEqual([1, 0, 0, 0]);
  for (const k of ["ward.bed_m", "or.anes", "or.instset_b", "cssds.ster_m", "ldr.delbed_m", "labb.hema_s", "img.xr_mob", "bb.bbfr", "dental.dunit", "amb.amb"]) expect(L, k).toContain(k);
  for (const k of ["ward.bed_e", "or.instset", "or.pend_or", "img.xr_dr", "nicu.vent_neo", "supp.biomed", "ict.his", "ldr.delbed"]) expect(L, k).not.toContain(k);
  const b = await bill(page, B, 20, 1100), r = await bill(page, R, 20, 1100);
  for (const k of ["ex_boll", "arc_dherm", "ele_ips"]) { expect(b.q[k] || 0, k).toBe(0); expect(r.q[k], k).toBeGreaterThan(0); }
  expect(b.O.sec).toBe(0); expect((await bill(page, B, 20, 1100, { opt: { sec: 1 } })).q.ex_rblk).toBeGreaterThan(0);
  expect(await eq(page, R, 20)).toContain("ward.bed_e");
});

test("a small mother and child centre has one ultrasound, a sterilising room, stored blood only and no workshop", async ({ page }) => {
  await openApp(page);
  const M = T("MCH Center / EmONC", 90), s = await eq(page, M, 20), l = await eq(page, M, 40);
  for (const k of ["ldr.us_mid", "er.pocus", "bb.bbcent", "bb.plag", "bb.plfr", "supp.biomed", "cssd.ster_l"]) expect(s, k).not.toContain(k);
  for (const k of ["opd.us_mid", "bb.bbfr", "cssds.ster_m", "or.anes", "nicu.incu"]) expect(s, k).toContain(k);
  expect(l).toContain("cssd.ster_l"); expect(l).not.toContain("cssds.ster_m");
});

test("hydraulic road blockers belong to sites from 3000 m2, or where security works are chosen by hand", async ({ page }) => {
  await openApp(page);
  const R = T("Rural / District Hospital", 80);
  expect((await bill(page, R, 20, 1600)).q.ex_rblk || 0).toBe(0);
  expect((await bill(page, R, 20, 1600)).q.ex_boll).toBeGreaterThan(0);
  expect((await bill(page, R, 20, 1600, { opt: { sec: 1 } })).q.ex_rblk).toBe(4);
  expect((await bill(page, T("General Hospital", 120), 100, 12000)).q.ex_rblk).toBe(4);
});
