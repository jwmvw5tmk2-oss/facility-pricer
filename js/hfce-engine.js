window.__startApp = function (DEFAULTS) {
// ENGINE START
/* input limits (decision 2026-12-20): a value outside the range is not applied and the field explains the allowed range */
const LIM = { units: 5000, unitsArea: 500000, area: 500000, yearLo: 2000, yearHi: 2100, pctHi: 100, valid: [1, 365], big: 1e9 };
const unitsMax = () => { const t = A.types[inp.type]; return t && t.eqByArea ? LIM.unitsArea : LIM.units; };
function limCheck(el, lo, hi) {
  const raw = el.value, v = +raw, empty = raw === "", ok = !empty && !isNaN(v) && v >= lo && v <= hi;
  const f = x => Number(x).toLocaleString("en-US");
  el.setCustomValidity(ok || empty ? "" : (window.__i18n && window.__i18n.EN ? `Allowed range: ${f(lo)} to ${f(hi)}` : `القيمة المسموحة من ${f(lo)} إلى ${f(hi)}`));
  if (!ok && !empty) el.reportValidity();
  if (!ok && !empty) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
  return ok;
}

/* equipment base prices (protected, data.eqlib) and price calibration: each priced reference project (kept in the protected database, data.eqcal) counts with the same
   weight as the base price, so no single project sets the price; prices far outside the band are treated as a different scope and skipped */
(function eqCal(c, lib) {
  const B = window.HFCE_BOQ; if (!B) return;
  Object.keys(B.I).forEach(id => { const it = B.I[id]; if (it.p00 == null) it.p00 = lib && Number(lib[id]) >= 0 ? Number(lib[id]) : it[3]; it[3] = it.p00; });
  B.CAL = null;
  if (!c || !Array.isArray(c.refs) || !c.refs.length) return;
  const band = Array.isArray(c.band) ? c.band : [0.5, 2], wb = Number(c.wBase) > 0 ? Number(c.wBase) : 1;
  let n = 0;
  Object.keys(B.I).forEach(id => {
    const it = B.I[id], p0 = Number(it.p00); if (!(p0 > 0)) return;
    const ps = c.refs.map(r => Number(r && r.p && r.p[id])).filter(p => p > 0 && p / p0 >= band[0] && p / p0 <= band[1]);
    if (!ps.length) return;
    it[3] = Math.round((wb * p0 + ps.reduce((a, p) => a + p, 0)) / (wb + ps.length)); n++;
  });
  B.CAL = n ? { items: n, refs: c.refs.length } : null;
})(DEFAULTS && DEFAULTS.eqcal, DEFAULTS && DEFAULTS.eqlib);
/* the equipped ambulance of a hospital bill is the sum of the ambulance bill (vehicle, devices, delivery), so the two never differ */
(function ambSum() { const B = window.HFCE_BOQ, R = B && B.D.ambv; if (R && B.I.amb && Number(B.I.amb_veh[3]) > 0) B.I.amb[3] = R[3].reduce((s, r) => s + (Number(B.I[r[0]][3]) || 0) * r[1], 0); })();
/* pricing data (DEFAULTS) is loaded from the server after sign-in */
const CATS = ["المدن الطبية والمستشفيات العامة", "المستشفيات التخصصية", "المراكز التخصصية", "الطوارئ والأوبئة والإغاثة", "الرعاية الصحية الأولية والخدمات الطرفية", "الخدمات الصحية المساندة", "سيارات الإسعاف"];
// display order of the categories: ambulances first
const CAT_ORD = [6, 0, 1, 2, 3, 4, 5];
// a vehicle project (equipped ambulances): no building, the bill is the vehicle with its equipment, its own booklet and supplier bill
const isVeh = t => !!(t && t.en === "Equipped Ambulances");

// Full project estimate: returns the four columns (new + 3 rehab levels) for the chosen work package.
function idxState(A) {
  const X = A && A.idx, f = k => { const o = X && X[k]; return o && o.base && o.now && o.base.v > 0 && o.now.v > 0 ? o.now.v / o.base.v : 1; };
  const on = !!(X && X.asOf && (f("cci") !== 1 || f("med") !== 1));
  return { on, cci: f("cci"), med: f("med"), y: on ? Number(String(X.asOf).slice(0, 4)) + (Number(String(X.asOf).slice(5, 7)) || 12) / 12 : A.baseYear, X };
}
function computeProject(inp, A) {
  const C = A.countries[inp.country] || A.countries[0];
  const t = A.types[inp.type], lvl = A.levels[inp.level], loc = C.locations[inp.loc] || C.locations[0], pk = A.packages[inp.pkg], S = A.scope;
  const rate = C.rates[inp.level], gfaC = t.gfa * C.area;          // country building rate and space standard
  const n = Math.max(0, Number(inp.units) || 0);
  const area = (Number(inp.area) > 0) ? Number(inp.area) : n * gfaC;
  const eqUnits = (t.eqByArea && gfaC > 0) ? area / gfaC : n;     // labs: equipment follows the floor area
  const Bn = area * rate * t.cf;
  const escF = Math.pow(1 + A.esc, Math.max(0, (Number(inp.year) || A.baseYear) - A.baseYear));
  // price indices (data.idx, refreshed daily from the official releases): prices move from the base year to the latest
  // published month by the index, and the yearly escalation covers only the time from that month to the execution year
  const IX = idxState(A), yr = Number(inp.year) || A.baseYear;
  const fwd = IX.on ? Math.pow(1 + A.esc, Math.max(0, yr - Math.floor(IX.y))) : escF, kC = IX.cci * fwd, kM = IX.med * fwd;
  const addTotal = A.addons.reduce((s, a, i) => s + (Number(inp.addons[i]) || 0) * a.price, 0);
  // estimate level: 1 preliminary (rate per m2 and unit equipment cost), 2 detailed (bills of quantities), 3 final (bills with confirmed lines)
  const cls = [1, 2, 3].includes(+inp.cls) ? +inp.cls : 2;
  const bq = cls === 1 ? null : boqOf(t, n, inp, A, C, lvl);          // bill of quantities, when the facility type has one
  const wk = cls === 1 ? null : worksOf(t, n, area, inp, A, C);        // detailed works bill of quantities (Yemen), drives the building and site cost
  const rh = wk ? [null, 1, 2, 3].map(k => k && window.HFCE_WORKS.rehab(wk, k, A, inp.works && inp.works.t === t.en ? inp.works : null)) : null;   // rehabilitation bills, line by line
  // preliminary unit costs (AACE 56R-08 class 5): the reference unit price of the type (the reference table, priced from the
  // detailed bills at the typical capacity) times the quantity, adjusted for size. Building per m2: RSMeans Square Foot
  // Project Size Modifier; equipment and furniture from the equipment bill at the entered capacity. The detailed level prices the bills.
  const SM = sizeMod(t, n, area, gfaC), lv = Number(inp.level) | 0;
  const rbq = /سرير|كرسي|عيادة|غرفة/.test(t.unit) && !t.eqByArea && !capU(t) ? null : refBoq(t, C, lv, A), rwk = cls === 1 && gfaC > 0 && worksOn(A, C) && worksFits(t, area) ? (refWorks(t, C, lv, A) || refWorks(t, C, lv, A, Math.ceil(WK_MIN / gfaC))) : null;
  // equipment at the entered capacity: the equipment bill itself (items per bed, chair or room, fixed items and a minimum
  // count per item), the same bill the detailed level prices; the capacity exponent stays only for types without a bill
  const pbq = rbq && capU(t) && eqUnits > 0 ? boqOf(t, eqUnits, null, A, C, lvl) : null, CFE = pbq ? 1 : capF(t, eqUnits);
  const oldE = pbq ? pbq.e : (rbq ? rbq.e : t.eq * lvl.eq * C.eq) * eqUnits * CFE, oldF = pbq ? pbq.f : rbq ? rbq.f * eqUnits * CFE : Bn * SM * (t.ffe != null ? t.ffe : A.ffe);
  const pB = k => (rwk ? rwk.rb[k] / gfaC * area : Bn * S.bld[k]) * SM, pX = k => (rwk ? rwk.rx[k] / gfaC * area : Bn * A.ext * S.ext[k]) * SM;
  const ops = opsOf(inp, A, C, t, n, escF), cap = ops && ops.only ? 0 : 1, opT = ops && ops.on ? ops.cur.total : 0;   // hospital operation; "operation only" drops the capital works
  // value share of the lines whose quantity or price was entered for this project (taken from drawings or quotations)
  let cAll = 0, cOk = 0;
  // a line is confirmed by its sources only (quantity from a drawing, price from a valid quotation), see the confirmation templates
  const CF = inp.cf && inp.cf.t === t.en ? inp.cf : null, live = CF ? cfPriceMap(CF) : {};
  const kS = Number(inp.scope) | 0, wkL = wk && pk.w ? (kS && rh && rh[kS] ? rh[kS].lines.map(l => [l, "r:"]) : wk.lines.map(l => [l, "w:"])) : [];
  wkL.forEach(([l, pre]) => { if (l.off || l.u === "%") return; cAll += l.amt; cOk += l.amt * cfShare(CF, live, pre + l.id, l.q, l.p); });
  if (bq && (pk.e || pk.f)) bq.r.lines.forEach(l => { const g = window.HFCE_BOQ.CATS[l.cat].grp; if (l.off || !((pk.e && g === "e") || (pk.f && g === "f"))) return;
    cAll += l.tot; cOk += l.tot * cfShare(CF, live, "e:" + l.key, l.q, l.up); });
  // without a works bill the building is priced by the rate per m2: its value counts as unconfirmed
  if (!wk && pk.w && cap) cAll += pB(0) + pX(0);
  const conf = cAll > 0 ? cOk / cAll : 0;
  // design contingency on the building and site works by estimate level (GSA P120 table 2): programme and planning 10%,
  // concept design 7% to 10%, design development 5% to 7.5%, construction documents 2% to 5% and 0% when final.
  // It sits on top of the construction contingency (scope.cont); a final estimate releases it as lines are confirmed.
  // a final estimate takes effect once sources confirm 60% of the value (decision 2026-12-20): until then it is priced and
  // labelled as detailed, on its way to final. At 60% the design contingency starts at 5% and falls to 0% when all is confirmed.
  const pend = cls === 3 && conf < CF_FIN, eff = pend ? 2 : cls;
  const DC = Array.isArray(S.dcont) ? S.dcont : DCONT, dcr = eff === 3 ? (DC[3] || 0) * Math.max(0, Math.min(1, (1 - conf) / (1 - CF_FIN))) : (DC[eff] || 0);
  const cols = [0, 1, 2, 3].map(k => {
    const b = (wk ? (k ? rh[k].b : wk.b) : pB(k)) * loc.f * pk.w * cap;
    const x = (wk ? (k ? rh[k].x : wk.x) : pX(k)) * loc.f * pk.w * cap;
    const e = (bq ? bq.e : oldE) * S.eq[k] * pk.e * cap;
    const ad = addTotal * pk.e * cap;
    const ff = (bq ? bq.f : oldF) * S.ffe[k] * pk.f * cap;
    const s = (b + x) * S.soft[k];
    const dc = (b + x) * dcr, c = (b + x + s) * S.cont[k] + dc + (e + ad + ff) * S.cont[0];
    const base = b + x + e + ad + ff + s + c;
    const medB = (e + ad) * (1 + S.cont[0]), escv = IX.on ? (base - medB) * (kC - 1) + medB * (kM - 1) : base * (escF - 1);
    const total = base + escv;
    return { b, x, e, ad, ff, s, c, dc, base, escv, total, op: opT, grand: total + opT, perUnit: n > 0 ? total / n : 0, usd: total / A.fx, local: C.fx > 0 ? total * C.fx : 0 };
  });
  cols.forEach(cl => { cl.ratio = cols[0].total > 0 ? cl.total / cols[0].total : 0; });
  return { cls, eff, pend, conf, dcr, t, lvl, loc, pk, n, area, Bn, SM, CFE, rbq: !!rbq, pbq: !!pbq, rwk: !!rwk, escF: IX.on && cols[0].base > 0 ? cols[0].total / cols[0].base : escF, opsEscF: escF, IX, kC, kM, addTotal, cols, C, rate, gfaC, bq, oldE, oldF, ops, wk, rh };
}

// building size adjustment for the rate per m2, RSMeans Square Foot Project Size Modifier (2024): the cost multiplier is 1.10
// below half the typical size, 0.94 at twice and 0.90 above 3.5 times; between the published points it is interpolated on
// the logarithm of the size factor. The typical size is the reference capacity of the type.
const SZ = [[0.5, 1.1], [1, 1], [2, 0.94], [3.5, 0.9]];
const capU = t => /سرير|كرسي|عيادة|غرفة/.test(t.unit) && !t.eqByArea && /\d/.test(String(t.cap || ""));   // a capacity unit with a typical capacity range
function sizeMod(t, n, area, gfaC) {
  const typ = gfaC * (capU(t) ? refUnits(t) : 1), one = capU(t) || t.eqByArea ? area : area / Math.max(1, n);
  if (!(typ > 0) || !(one > 0)) return 1;
  const r = one / typ; if (r <= SZ[0][0]) return SZ[0][1]; if (r >= SZ[3][0]) return SZ[3][1];
  for (let i = 1; i < SZ.length; i++) if (r <= SZ[i][0]) { const [a, fa] = SZ[i - 1], [b, fb] = SZ[i], w = Math.log(r / a) / Math.log(b / a); return fa + (fb - fa) * w; }
  return 1;
}
// equipment capacity factor (AACE 59R-10, exponent 0.6) on the capacity of beds, chairs, clinics and rooms, used only for types
// without an equipment bill; separate centres, laboratories and stations are priced each at the full unit cost.
// the typical capacity range of a type (its cap text, e.g. 51 to 150 beds), for the note when the entered capacity is outside it
function capRange(t) { const m = String(t.cap || "").replace(/,/g, "").match(/\d+/g); return m && m.length >= 2 ? [+m[0], +m[1]] : null; }
const CAPX = 0.6;
function capF(t, q) { if (!capU(t) || !(q > 0)) return 1; const r = Math.max(0.01, Math.min(100, q / refUnits(t))); return Math.pow(r, CAPX - 1); }
// accuracy range: a detailed works bill of quantities narrows the estimate from AACE class 5 to class 4
const DCONT = [0, 0.1, 0.07, 0.05], CF_FIN = 0.6;
const CLS = [null, { ar: "مبدئي", en: "preliminary", aace: "Class 5" }, { ar: "تفصيلي", en: "detailed", aace: "Class 4" }, { ar: "نهائي", en: "final", aace: "Class 2" }];
const pctTxt = v => (v >= 1 ? "+" : "−") + Math.round(Math.abs(v - 1) * 100) + "%";
function rangeOf(R) {
  let r;
  // detailed (class 4) when every priced part comes from a bill: the building from the works bill, or no building at all
  // (ambulances, equipment only) with the equipment from its bill of quantities
  const c0 = R && R.cols && R.cols[0], noBld = c0 && !(c0.b + c0.x > 0);
  if (R && R.wk) { const m = typeof refRange === "function" ? refRange() : null; r = m || [0.85, 1.25, "−15% / +25%", "−15%", "+25%"]; }
  else if (R && R.bq && noBld && (R.eff || R.cls) !== 1) r = [0.85, 1.25, "−15% / +25%", "−15%", "+25%"];
  else r = [0.7, 1.5, "−30% / +50%", "−30%", "+50%"];
  if (R && (R.eff || R.cls) === 3) {   // final (AACE class 2): −15% / +20% at 60% confirmed, narrowing to −5% / +10% at 100%
    const c = Math.max(0, Math.min(1, R.conf || 0)), s = Math.max(0, Math.min(1, (c - CF_FIN) / (1 - CF_FIN)));
    const a0 = Math.max(r[0], 0.85), b0 = Math.min(r[1], 1.2), lo = a0 + (Math.max(r[0], 0.95) - a0) * s, hi = b0 + (Math.min(r[1], 1.1) - b0) * s;
    r = [lo, hi, `${pctTxt(lo)} / ${pctTxt(hi)}، بنود مؤكدة ${Math.floor(c * 100 + 1e-9)}% من القيمة`, pctTxt(lo), pctTxt(hi)];
  }
  return r;
}
// the bills stay open for review in a preliminary estimate: the review pages compute them at the detailed level
const detR = () => computeProject(+inp.cls === 1 ? Object.assign({}, inp, { cls: 2 }) : inp, A);
const WK_PM = "الأعمال الإنشائية هنا بسعر المتر المربع، لأن جدول الأعمال التفصيلي يعمل في اليمن للمستشفيات والمراكز من مساحة 800 م².";
const CLS_NOTE = ["", "التقدير الحالي مبدئي بسعر المتر المربع وتكلفة التجهيز للوحدة، والجدول التفصيلي هنا للمراجعة ولا يدخل في الإجمالي.",
  "جداول كميات تفصيلية تشتق كمياتها من البرنامج الوظيفي، لمرحلة التصميم المبدئي.", "الكميات من المخططات والأسعار من العروض تدخل في البنود فتصبح مؤكدة، ويضيق المدى كلما زادت."];
// the estimate level selector, the same on the calculator, the bills, the works and the deliverables
function clsBars() {
  const c = [1, 2, 3].includes(+inp.cls) ? +inp.cls : 2;
  let R = null; try { R = computeProject(inp, A); } catch (e) {}
  const RG = R ? rangeOf(R) : null;
  document.querySelectorAll("[data-clsbar]").forEach((el, j) => {
    el.innerHTML = `<span class="cls-l">مستوى التقدير</span><div class="seg">${["مبدئي", "تفصيلي", "نهائي"].map((n, i) =>
      `<label class="chip"><input type="radio" name="clsb-${j}" data-cls="${i + 1}" ${c === i + 1 ? "checked" : ""}><span>${n}</span></label>`).join("")}</div>
      <span class="cls-n">${R && R.pend ? esc(`تفصيلي، في طريقه للنهائي، المؤكد ${Math.floor(R.conf * 100 + 1e-9)}%.`) + " " : ""}${esc(CLS_NOTE[c])}${RG ? ` المدى ${esc(RG[3])} / ${esc(RG[4])}.` : ""}</span>`;
    el.classList.toggle("pre", c === 1);
  });
}
document.addEventListener("change", ev => {
  const el = ev.target; if (!el.dataset || !el.dataset.cls || !el.closest("[data-clsbar]")) return;
  inp.cls = +el.dataset.cls; syncInputs(); changed(); clsBars();
  if (typeof renderWorks === "function") renderWorks(); renderBoq(); if (typeof renderOut === "function") renderOut();
});
const clsTxt = R => { const c = CLS[R && (R.eff || R.cls) || 2]; return `تقدير ${c.ar} (${c.aace})` + (R && R.pend ? `، في طريقه للنهائي، المؤكد ${Math.floor(R.conf * 100 + 1e-9)}%` : ""); };
// works bill of quantities: applies where the server has unit rates for the country (Yemen for now)
function worksOn(A, C) { return !!(window.HFCE_WORKS && A.works && A.works.rates && (A.works.countries || ["YE"]).includes(C.id)); }
// detailed works apply to hospitals and medical centres with a planning programme, from WK_MIN m2 (small buildings take a lighter bill);
// relief, prefabricated and mobile facilities, primary care and smaller buildings keep the rate per m2
const WK_SKIP = ["Field / Prefabricated Hospital", "Ambulance Station", "Health Unit (PHC)", "Comprehensive Health Center (PHC)", "Mobile Clinic", "Isolation / Epidemic Treatment Centre", "Therapeutic Feeding Centre"], WK_MIN = 800;
function worksFits(t, area) { const B = window.HFCE_BOQ; return !!(B && B.TYPE[t.en]) && !WK_SKIP.includes(t.en) && area >= WK_MIN; }
function worksOf(t, n, area, inp, A, C, lv) {
  if (!worksOn(A, C) || !(area > 0) || !worksFits(t, area)) return null;
  const ov = inp && inp.works && inp.works.t === t.en ? inp.works : null;
  return window.HFCE_WORKS.build(t, n, area, lv != null ? lv : inp.level, A, ov);
}
const _refWorks = new Map();
function refWorks(t, C, j, A, nAt) {
  const n0 = nAt || refUnits(t);
  if (!worksOn(A, C) || !worksFits(t, n0 * t.gfa * C.area)) return null;
  const key = t.en + "|" + C.id + "|" + j + "|" + t.gfa + "|" + C.area + "|" + n0;
  if (!_refWorks.has(key)) { const n = n0, area = n * t.gfa * C.area, w = window.HFCE_WORKS.build(t, n, area, j, A, null), r = [1, 2, 3].map(k => window.HFCE_WORKS.rehab(w, k, A, null));
    _refWorks.set(key, { b: w.b / n, x: w.x / n, rb: [w.b / n].concat(r.map(z => z.b / n)), rx: [w.x / n].concat(r.map(z => z.x / n)) }); }
  return _refWorks.get(key);
}

// bill of quantities priced for a country and level; project edits apply when they belong to this facility type
function boqOf(t, n, inp, A, C, lvl) {
  const B = window.HFCE_BOQ; if (!B || !B.TYPE[t.en]) return null;
  const ov = inp && inp.boq && inp.boq.t === t.en ? inp.boq : null;
  const r = B.build(t, n, ov); if (!r) return null;
  const pf = ((B.STD[C.id] || [0, 1])[1] || 1) * lvl.eq;
  let e = 0, f = 0;
  r.lines.forEach(l => { l.up = l.pOv != null ? l.pOv : l.p0 * pf; l.tot = l.off ? 0 : l.q * l.up; if (B.CATS[l.cat].grp === "e") e += l.tot; else f += l.tot; });
  return { r, e, f, pf };
}
// typical size of a facility type (middle of its capacity range) for per-unit reference prices
function refUnits(t) {
  if (!/سرير|كرسي|عيادة|غرفة/.test(t.unit)) return 1;
  const m = String(t.cap || "").replace(/,/g, "").match(/\d+/g);
  return m && m.length >= 2 ? Math.max(1, Math.round((+m[0] + +m[1]) / 2)) : (m ? +m[0] : 1);
}
const _refBoq = new Map();
function refBoq(t, C, j, A) {
  const key = t.en + "|" + C.id + "|" + j + "|" + A.levels[j].eq;
  if (!_refBoq.has(key)) { const n = refUnits(t), b = boqOf(t, n, null, A, C, A.levels[j]); _refBoq.set(key, b ? { e: b.e / n, f: b.f / n, n } : null); }
  return _refBoq.get(key);
}

// Reference unit price (integrated package, main cities, base year), matches the Excel reference table.
function unitPrice(t, k, j, A, C) {
  C = C || A.countries[0];
  const S = A.scope, lvl = A.levels[j];
  const Bn = t.gfa * C.area * C.rates[j] * t.cf, rw = refWorks(t, C, j, A);
  const b = rw ? rw.rb[k] : Bn * S.bld[k], x = rw ? rw.rx[k] : Bn * A.ext * S.ext[k];
  const rb = refBoq(t, C, j, A);
  const e = (rb ? rb.e : t.eq * lvl.eq * C.eq) * S.eq[k], ff = (rb ? rb.f : Bn * (t.ffe != null ? t.ffe : A.ffe)) * S.ffe[k];
  const s = (b + x) * S.soft[k];
  const c = (b + x + s) * S.cont[k] + (e + ff) * S.cont[0];
  return { b, x, e, ff, s, c, total: b + x + e + ff + s + c, Bn };
}
const round3 = v => Math.round(v / 1000) * 1000;
const roundRef = (t, v) => { const q = t.rnd || 1000; return Math.round(v / q) * q; };
// ENGINE END

/* ---------------- state ---------------- */
const KEY_A = "hcp-yemen-assumptions-v1", KEY_I = "hcp-yemen-inputs-v1";
const clone = o => JSON.parse(JSON.stringify(o));
function load(key) { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }

function validA(a) {
  try {
    return a && a.version === 2 && a.types.length === DEFAULTS.types.length && a.levels.length === 3 &&
      a.packages.length === DEFAULTS.packages.length && a.addons.length === 4 && a.scope && a.scope.cont.length === 4 &&
      Array.isArray(a.countries) && a.countries.length === DEFAULTS.countries.length &&
      a.countries.every(c => c.rates.length === 3 && c.locations.length >= 3);
  } catch (e) { return false; }
}
// keeps the user's own edits when facility types or countries are added in a newer version
// Saved assumptions keep only what the user changed on the assumptions page (a.ed, path to value); everything else, the
// project types, countries, rates, templates, libraries and indices, comes from the server each time. A copy saved before
// edits were tracked holds old server values next to any edits and cannot tell them apart, so it starts from the server.
function migrateA(a) {
  try {
    if (!a || !a.ed || typeof a.ed !== "object") return null;
    const m = clone(DEFAULTS), ed = {};
    Object.keys(a.ed).forEach(k => { const v = a.ed[k]; if (typeof v !== "number" || !isFinite(v)) return;
      try { const ks = k.split("."), last = ks.pop(), o = ks.reduce((x, y) => x[y], m); if (o && typeof o[last] === "number") { o[last] = v; ed[k] = v; } } catch (e) {} });
    m.ed = ed;
    return m;
  } catch (e) { return null; }
}
let A = (() => { const s = load(KEY_A); return migrateA(s) || clone(DEFAULTS); })();
// only the edits (path to value) are written to the device, never the protected prices; a fuller copy left by an older version is replaced
const saveA = () => save(KEY_A, { ed: A.ed || {} });
if (load(KEY_A)) saveA();
// labs were briefly priced per m²: a saved lab "count" in the hundreds is really its area
const NUM_IN = { units: 1, area: "", year: 2026, opsYears: 3, opsAdj: 0, opsScope: 0, ops: 0 };
function fixLabUnits(o) {
  Object.keys(NUM_IN).forEach(k => { const v = o[k]; if (v == null || typeof v === "number") return; const n = v === "" ? NaN : Number(v); o[k] = isFinite(n) ? n : NUM_IN[k]; });
  const dv = o.boq && o.boq.drv; if (dv && typeof dv === "object") Object.keys(dv).forEach(k => { if (typeof dv[k] !== "number") { const n = Number(dv[k]); if (dv[k] !== "" && isFinite(n)) dv[k] = n; else delete dv[k]; } });
  const t = A.types[o.type];
  if (t && t.eqByArea && Number(o.units) > 100 && !(Number(o.area) > 0)) { o.area = Number(o.units); o.units = 1; }
  return o;
}
// display order: by category, then as defined
const typeOrder = () => CAT_ORD.filter(ci => CATS[ci]).flatMap(ci => A.types.map((t, i) => i).filter(i => A.types[i].cat === ci));
const EXAMPLE = { country: 0, type: 3, units: 100, pkg: 2, scope: 0, level: 1, loc: 0, area: "", year: 2026, addons: [0, 0, 0, 0], ops: 0, opsYears: 3, opsAdj: 0, opsWhy: "", opsOnly: false, cls: 2 };
let inp = (() => {
  const s = load(KEY_I);
  if (s && Number.isInteger(s.type) && s.type < A.types.length && Array.isArray(s.addons)) {
    const o = Object.assign(clone(EXAMPLE), s);
    if (!(Number.isInteger(o.country) && o.country >= 0 && o.country < A.countries.length)) o.country = 0;
    if (!(Number.isInteger(o.loc) && o.loc >= 0 && o.loc < A.countries[o.country].locations.length)) o.loc = 0;
    return fixLabUnits(o);
  }
  return clone(EXAMPLE);
})();

/* ---------------- helpers ---------------- */
const $ = id => document.getElementById(id);
const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const fmt = v => nf0.format(Math.round(v));
const pct = v => Math.round(v * 100) + "%";
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const numSpan = v => `<span class="num">${fmt(v)}</span>`;

/* ---------------- tabs ---------------- */
document.querySelectorAll(".tab[data-tab]").forEach(btn => btn.addEventListener("click", () => showTab(btn.dataset.tab)));
function showTab(name) {
  if (!name || !$("p-" + name)) name = "calc";
  document.querySelectorAll(".tab[data-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
  ["calc", "dash", "boq", "wk", "out", "ops", "trk", "ref", "brk", "as", "meth", "users", "prj"].forEach(p => { const el = $("p-" + p); if (el) el.hidden = p !== name; });
  if (name === "boq") { renderBoq(); window.scrollTo({ top: 0 }); }
  if (name === "wk") { renderWorks(); window.scrollTo({ top: 0 }); }
  if (name === "out") { renderOut(); window.scrollTo({ top: 0 }); }
  if (name === "ops") { renderOpx(); window.scrollTo({ top: 0 }); }
  if (name === "trk") { renderTrk(); window.scrollTo({ top: 0 }); }
  if (name === "dash") { renderDash(); window.scrollTo({ top: 0 }); }
  if (name === "prj") { renderPrj(true); window.scrollTo({ top: 0 }); }
  try { localStorage.setItem("hcp-yemen-tab", name); } catch (e) {}
}

/* ---------------- inputs ---------------- */
function buildInputs() {
  const sel = $("in-type");
  sel.innerHTML = CAT_ORD.filter(ci => A.types.some(t => t.cat === ci)).map(ci => [CATS[ci], ci]).map(([c, ci]) =>
    `<optgroup label="${esc(c)}">` +
    A.types.map((t, i) => t.cat === ci ? `<option value="${i}">${esc(t.ar)}</option>` : "").join("") +
    `</optgroup>`).join("");
  $("in-country").innerHTML = A.countries.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join("");
  fillLoc();
  const chips = (id, name, arr) => {
    $(id).innerHTML = arr.map((lab, i) =>
      `<label class="chip"><input type="radio" name="${name}" id="${name}-${i}" value="${i}"><span>${esc(lab)}</span></label>`).join("");
  };
  chips("in-pkg", "pkg", A.packages.map(p => p.name));
  chips("in-scope", "scope", A.scopes.concat(["فرش وتجهيز كامل جديد (دون بناء)"]));
  if ($("in-scope").children[4]) $("in-scope").children[4].style.gridColumn = "1 / -1";
  chips("in-level", "level", A.levels.map(l => l.name));
  chips("in-cls", "cls", ["مبدئي", "تفصيلي", "نهائي"].map(String));
  document.querySelectorAll("#in-cls input").forEach((r, i) => { r.value = i + 1; r.id = "cls-" + (i + 1);
    r.addEventListener("change", e => { inp.cls = +e.target.value; changed(); if (typeof renderWorks === "function") renderWorks(); }); });
  chips("in-ops", "ops", OPS_LV);
  document.querySelectorAll("input[name=ops]").forEach(r => r.addEventListener("change", e => { inp.ops = +e.target.value; if (!inp.ops && inp.opsOnly) { inp.opsOnly = false; syncInputs(); } changed(); }));
  $("in-ops-years").addEventListener("input", e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 30) { inp.opsYears = v; changed(); } });
  $("in-ops-adj").addEventListener("input", e => { const v = e.target.value === "" ? 0 : +e.target.value; if (!isNaN(v) && v >= -90 && v <= 300) { inp.opsAdj = v; changed(); } });
  $("in-ops-why").addEventListener("input", e => { inp.opsWhy = e.target.value.slice(0, 200); changed(); });
  chips("in-opsscope", "opsscope", OPS_SCN);
  document.querySelectorAll("input[name=opsscope]").forEach(r => r.addEventListener("change", e => { inp.opsScope = +e.target.value; changed(); }));
  chips("in-opsmode", "opsmode", ["إنشاء أو تأهيل مع التشغيل", "تشغيل فقط"]);
  document.querySelectorAll("input[name=opsmode]").forEach(r => r.addEventListener("change", e => {
    inp.opsOnly = +e.target.value === 1; if (inp.opsOnly && !(+inp.ops > 0)) inp.ops = 3; syncInputs(); changed(); }));
  $("in-addons").innerHTML = A.addons.map((a, i) =>
    `<label class="addon" for="addon-${i}"><span>${esc(a.name)}<small><span class="num">${fmt(a.price)}</span> ر.س للوحدة</small></span>` +
    `<input type="number" id="addon-${i}" min="0" step="1" inputmode="numeric"></label>`).join("");

  $("in-country").addEventListener("change", e => { setCountry(+e.target.value); });
  $("in-type").addEventListener("change", e => {
    const prev = A.types[inp.type], next = A.types[+e.target.value];
    inp.type = +e.target.value;
    if (isVeh(next) && !isVeh(prev)) {
      inp.preVeh = { unit: prev ? prev.unit : "", units: inp.units, area: inp.area, scope: inp.scope, ops: inp.ops, opsOnly: inp.opsOnly, pkg: inp.pkg };
      inp.units = 2; inp.area = ""; inp.scope = 0; inp.ops = 0; inp.opsOnly = false; inp.addons = inp.addons.map(() => 0);
      if (!(A.packages[inp.pkg] || {}).e) { const pi = A.packages.findIndex(p => p.e && p.f); if (pi >= 0) inp.pkg = pi; }
      syncInputs(); changed(); return;
    }
    // leaving the ambulances: the facility inputs come back as they were; a new unit of capacity starts at the typical
    // capacity of the type (beds, chairs, clinics) or at one facility, never at the count of another unit
    if (isVeh(prev) && !isVeh(next)) {
      const m = inp.preVeh || {}; delete inp.preVeh;
      ["scope", "ops", "opsOnly", "pkg"].forEach(f => { if (m[f] != null) inp[f] = m[f]; });
      inp.area = ""; inp.units = m.unit === next.unit && +m.units > 0 ? m.units : (capU(next) ? refUnits(next) : 1);
      syncInputs(); changed(); return;
    }
    if (prev && next && prev.unit !== next.unit) {
      inp.units = capU(next) ? refUnits(next) : 1; inp.area = ""; $("in-units").value = inp.units; $("in-area").value = "";
    }
    changed();
  });
  $("in-loc").addEventListener("change", e => { inp.loc = +e.target.value; changed(); });
  $("in-units").addEventListener("input", e => { if (e.target.value !== "" && !limCheck(e.target, 0, unitsMax())) return; limCheck(e.target, 0, unitsMax()); inp.units = e.target.value === "" ? 0 : Math.max(0, +e.target.value); changed(); });
  $("in-area").addEventListener("input", e => { if (e.target.value !== "" && !limCheck(e.target, 0, LIM.area)) return; inp.area = e.target.value === "" ? "" : Math.max(0, +e.target.value); changed(); });
  $("in-year").addEventListener("input", e => { if (!limCheck(e.target, LIM.yearLo, LIM.yearHi)) return; inp.year = +e.target.value; changed(); });
  ["pkg", "scope", "level"].forEach(name => {
    document.querySelectorAll(`input[name=${name}]`).forEach(r => r.addEventListener("change", e => {
      if (name === "scope" && +e.target.value === 4) {
        const pi = A.packages.findIndex(p => !p.w && p.e && p.f);
        if (pi >= 0) inp.pkg = pi;
        inp.scope = 0; syncInputs(); changed(); return;
      }
      const wasBuild = A.packages[inp.pkg] && A.packages[inp.pkg].w;
      inp[name] = +e.target.value;
      if (name === "pkg" && wasBuild && !A.packages[inp.pkg].w) { inp.scope = 0; syncInputs(); }   // ready building: full furnishing and equipping
      changed();
    }));
  });
  A.addons.forEach((a, i) => $("addon-" + i).addEventListener("input", e => { inp.addons[i] = Math.max(0, +e.target.value || 0); changed(); }));
  $("btn-example").addEventListener("click", () => { const c = inp.country; inp = clone(EXAMPLE); inp.country = c; syncInputs(); changed(); });
  $("calcForm").addEventListener("submit", e => e.preventDefault());
}
const curC = () => A.countries[inp.country] || A.countries[0];
function fillLoc() {
  $("in-loc").innerHTML = curC().locations.map((l, i) => `<option value="${i}">${esc(l.name)} (${esc(l.ex)})</option>`).join("");
}
function setCountry(i) {
  inp.country = i; inp.loc = 0; fillLoc(); syncInputs();
  save(KEY_I, inp); renderCalc(); renderRef(); renderBrk(); renderAssumptions();
}
function syncInputs() {
  $("in-country").value = inp.country;
  if ($("in-loc").options.length !== curC().locations.length || $("in-loc").dataset.c !== String(inp.country)) { fillLoc(); $("in-loc").dataset.c = String(inp.country); }
  $("in-type").value = inp.type;
  $("in-loc").value = inp.loc;
  $("in-units").value = inp.units;
  $("in-area").value = inp.area === 0 ? "" : inp.area;
  $("in-year").value = inp.year;
  ["pkg", "scope", "level"].forEach(name => { const r = $(`${name}-${inp[name]}`); if (r) r.checked = true; });
  { const r = $("cls-" + ([1, 2, 3].includes(+inp.cls) ? +inp.cls : 2)); if (r) r.checked = true; }
  A.addons.forEach((a, i) => { $("addon-" + i).value = inp.addons[i] || 0; });
  { const r = $("ops-" + (Math.min(3, Math.max(0, Number(inp.ops) || 0)))); if (r) r.checked = true; }
  if (document.activeElement !== $("in-ops-years")) $("in-ops-years").value = inp.opsYears || (opsSrc(A, curC()) || {}).years || 3;
  if (document.activeElement !== $("in-ops-adj")) $("in-ops-adj").value = Number(inp.opsAdj) ? inp.opsAdj : "";
  if (document.activeElement !== $("in-ops-why")) $("in-ops-why").value = inp.opsWhy || "";
  { const r = $(`opsmode-${inp.opsOnly && +inp.ops > 0 ? 1 : 0}`); if (r) r.checked = true; }
  if (inp.addons.some(v => v > 0)) $("addons-box").open = true;
}
function changed() { save(KEY_I, inp); renderCalc(); }

/* ---------------- hospital operation cost (Yemen) ----------------
   Measured per bed against the actual cost of a fully operated referral hospital (rates come from the server).
   Three levels: current status, medium, full. A per-project percentage with a stated reason covers hospitals that differ from the benchmark. */
const OPS_LV = ["بدون تشغيل", "الوضع الحالي", "متوسط", "كامل"];
const OPS_LVN = ["بدون تشغيل", "تشغيل بالوضع الحالي", "تشغيل متوسط", "تشغيل كامل"];
const OPS_NOTE = ["",
  "استمرار الخدمة بمستواها القائم: الكادر الأساسي والأدوية الأساسية والصيانة الضرورية.",
  "تشغيل الأقسام الرئيسية بكادر ومخزون متوسطين.",
  "تشغيل شامل لكل الأقسام: القوى العاملة والأدوية والمستلزمات والصيانة والإعاشة وتقنية المعلومات."];
const yrsTxt = n => n === 1 ? "سنة واحدة" : n === 2 ? "سنتين" : n <= 10 ? `${n} سنوات` : `${n} سنة`;
const adjTxt = a => (a > 0 ? "+" : "−") + Math.abs(Math.round(a * 100)) + "%";
// operation benchmark of the country: Yemen is priced as one all-inclusive contract (A.ops); the other countries come from A.opsC
const opsSrc = (A, C) => !C ? null : C.id === "YE" ? A.ops : (A.opsC && A.opsC[C.id]) || null;
const OPS_SCN = ["خدمات مساندة", "تشغيل شامل"];
const OPS_SCNOTE = ["عقود الخدمات المساندة كما تطرحها الجهة: صيانة الأجهزة الطبية، والصيانة والنظافة والتشغيل غير الطبي، والحراسات الأمنية، والغسيل، والتغذية. الكوادر الطبية والأدوية والمستلزمات على الجهة المالكة.",
  "الخدمات المساندة مضافا إليها الكوادر الطبية والتمريضية والإدارية والأدوية والمستلزمات. بنود التشغيل الطبي تقديرية وتراجع عند توفر عقد تشغيل شامل مرجعي."];
const opsName = O => OPS_LVN[+O.lv] + (O.hasSc ? ` (${OPS_SCN[O.sc]})` : "");
function opsOf(inp, A, C, t, n, escF) {
  const O0 = opsSrc(A, C);
  if (!O0 || !Array.isArray(O0.items) || !t || t.unit !== "سرير") return null;
  // where contracts split the support services from the clinical operation, both scopes are offered: 0 support services only, 1 everything
  const hasSc = O0.items.some(it => it.g === "clin"), sc = hasSc ? (Number(inp.opsScope) === 1 ? 1 : 0) : 1;
  const O = hasSc && !sc ? Object.assign({}, O0, { items: O0.items.filter(it => it.g !== "clin") }) : O0;
  const lv = Math.min(3, Math.max(0, Math.round(Number(inp.ops) || 0)));
  const years = Math.min(30, Math.max(1, Math.round(Number(inp.opsYears) || O.years || 3)));
  const adj = Math.min(3, Math.max(-0.9, (Number(inp.opsAdj) || 0) / 100));
  const ov = inp.opx && typeof inp.opx === "object" ? inp.opx : null;
  const level = j => {
    const tb = opxBuild(O, n, j, j === lv ? ov : null);      // items table (quantity x unit price); the project's edits apply to the selected level
    const items = O.items.map(it => { const f = Number(it.f[j - 1]) || 0; return { k: it.k, ar: it.ar, f, m: tb ? (tb.sum[it.k] || 0) : n * it.u * f }; });
    if (tb && tb.sum.other) items.push({ k: "other", ar: "بنود مضافة", f: 1, m: tb.sum.other });
    const m = items.reduce((s, x) => s + x.m, 0), baseY = m * 12, adjV = baseY * adj, escV = (baseY + adjV) * (escF - 1), annual = baseY + adjV + escV;
    return { items, m, baseY, adjV, escV, annual, total: annual * years, perBed: n > 0 ? annual / n : 0, tb };
  };
  const lvls = [null, level(1), level(2), level(3)];
  return { lv, on: lv > 0, only: lv > 0 && !!inp.opsOnly, years, adj, why: String(inp.opsWhy || "").trim(), lvls, cur: lv ? lvls[lv] : null, act: O.act || null, hasSc, sc, src: O };
}
function opsTable(O) {
  const L = O.cur, y = O.years, row = (lab, f, m, cls) => `<tr class="${cls || ""}"><td>${esc(lab)}</td><td class="n">${f == null ? "" : f}</td><td class="n">${fmt(m)}</td><td class="n">${fmt(m * 12)}</td><td class="n">${fmt(m * 12 * y)}</td></tr>`;
  let h = `<thead><tr><th scope="col">البند</th><th scope="col" class="n">نسبة المستوى</th><th scope="col" class="n">شهريا (ر.س)</th><th scope="col" class="n">سنويا (ر.س)</th><th scope="col" class="n">${esc("لمدة " + yrsTxt(y))} (ر.س)</th></tr></thead><tbody>`;
  L.items.forEach(it => { h += row(it.ar, pct(it.f), it.m); });
  h += row("الإجمالي قبل التعديل", null, L.m, "subtotal");
  if (O.adj) h += row(`تعديل التكلفة` + (O.why ? `، ${O.why}` : ""), adjTxt(O.adj), L.adjV / 12);
  if (L.escV > 0.5) h += row("التصعيد حتى سنة بدء التشغيل", null, L.escV / 12);
  h += row("تكلفة التشغيل (ر.س)", null, L.annual / 12, "total");
  h += row("تكلفة تشغيل السرير الواحد (ر.س)", null, L.perBed / 12);
  return h + "</tbody>";
}
function opsUi(R) {
  const av = !!R.ops, on = av && R.ops.on, form = $("calcForm");
  $("ops-box").hidden = !av;
  form.classList.toggle("has-ops", av);
  form.classList.toggle("cap-off", !!(on && R.ops.only));
  $("ops-more").hidden = !on;
  $("ops-note").textContent = on ? (R.ops.hasSc ? OPS_SCNOTE[R.ops.sc] : OPS_NOTE[R.ops.lv]) : "";
  $("in-opsscope").hidden = !(av && R.ops.hasSc);
  if (av && R.ops.hasSc) { const r = $("opsscope-" + R.ops.sc); if (r) r.checked = true; }
}
function renderOpsCard(R, col) {
  const card = $("d-ops-card"); if (!card) return;
  const O = R.ops && R.ops.on ? R.ops : null;
  card.hidden = !O; if (!O) return;
  const L = O.cur, n = R.n;
  $("d-ops-sub").textContent = `${opsName(O)} لمدة ${yrsTxt(O.years)}، ${fmt(n)} ${R.t.unit}` + (O.adj ? `، تعديل التكلفة ${adjTxt(O.adj)}` + (O.why ? ` (${O.why})` : "") : "");
  const st = (lab, v) => `<div class="st"><div class="lab">${esc(lab)}</div><div class="val"><span class="num">${fmt(v)}</span><small>ر.س</small></div></div>`;
  $("d-ops-kpis").innerHTML = st("تكلفة التشغيل السنوية", L.annual) + st("للسرير سنويا", L.perBed) + st("للسرير شهريا", L.perBed / 12) +
    st("لمدة " + yrsTxt(O.years), L.total) + (O.only ? "" : st("الإجمالي شامل التشغيل", col.grand));
  const items = L.items.map(it => ({ ar: it.ar, v: it.m * 12 })).sort((a, b) => b.v - a.v), imax = Math.max(...items.map(x => x.v), 1), base = L.baseY || 1;
  $("d-ops-items").innerHTML = items.map(x => `<div class="d-bar" tabindex="0" ${tipAttr(x.ar, [[fmt(x.v) + " ر.س", "سنويا"], [pct(x.v / base), "من تكلفة التشغيل"]])}>
    <span class="l">${esc(x.ar)}</span><span class="t"><span class="f" style="width:${(x.v / imax * 100).toFixed(2)}%"></span></span><span class="v num">${esc(fmtC(x.v))}</span></div>`).join("");
  const lmax = Math.max(O.lvls[3].annual, 1);
  $("d-ops-lv").innerHTML = [1, 2, 3].map(j => barRow(OPS_LVN[j], O.lvls[j].annual, lmax, j === O.lv, `ops:${j}`,
    tipAttr(OPS_LVN[j], [[fmt(O.lvls[j].annual) + " ر.س", "سنويا"], [pct(O.lvls[j].annual / lmax), "من التشغيل الكامل"]]))).join("");
  const a = O.act, ab = $("d-ops-act");
  [ab, ab.previousElementSibling, ab.nextElementSibling].forEach(el => { if (el) el.hidden = !a; });
  ab.innerHTML = a ? [["القوى العاملة", a.staff, "موظفا"], ["المنومون يوميا", a.inp, "مريضا"], ["مراجعو العيادات يوميا", a.visits, "مراجعا"],
    ["العمليات الجراحية يوميا", a.surg, "عملية"], ["الوجبات يوميا", a.meals, "وجبة"], ["الوصفات المصروفة يوميا", a.rx, "وصفة"]]
    .map(([l, v, u]) => `<div><dt>${esc(l)}</dt><dd><span class="num">${fmt(v * n / 100)}</span> ${esc(u)}</dd></div>`).join("") : "";
  $("d-ops-tv").innerHTML = opsTable(O);
}
/* ---------------- operation items table (جدول بنود التشغيل) ----------------
   Same idea as the equipment bill of quantities, for operation: every line is quantity x unit price per month.
   Workforce lines come from the staffing plan (job title, head count, monthly pay); the other items use the contract's
   own measurement units (meals, maintenance orders, cleaning rounds, ...). A monthly payment certificate pays each line
   in proportion to actual / planned quantity, never more than the line value. */
const _opx = new Map();
function opxBase(O, n, j) {
  if (!O || !Array.isArray(O.staff) || !O.plan) return null;
  const key = n + "|" + j + "|" + O.items.map(it => it.u + ":" + it.f[j - 1]).join(",");
  if (_opx.has(key)) return _opx.get(key);
  const beds = O.beds || 270, lines = [], groups = [];
  const sIt = O.items.find(it => it.k === "staff"), fS = sIt ? Number(sIt.f[j - 1]) || 0 : 0, s = n / beds * fS, target = sIt ? n * sIt.u * fS : 0;
  // workforce: head counts scaled to the beds and level, rounded so the total stays on the per-bed benchmark
  const st = [];
  O.staff.forEach((d, di) => { groups.push({ id: "s" + di, ar: d.d, staff: 1, c: d.c ? 1 : 0 });
    d.l.forEach((l, li) => { const r = l[1] * s, q = Math.floor(r + 1e-9); st.push({ key: `s${di}.${li}`, grp: "s" + di, k: "staff", ar: l[0], unit: "موظف", p0: l[2], q0: q, rem: r - q, li, di }); }); });
  let deficit = target - st.reduce((a, x) => a + x.q0 * x.p0, 0);
  st.slice().sort((a, b) => b.rem - a.rem || a.li - b.li || a.di - b.di).forEach(x => { if (x.rem > 1e-9 && x.p0 < 2 * deficit) { x.q0 += 1; deficit -= x.p0; } });
  st.forEach(x => { delete x.rem; lines.push(x); });
  // other items: one line each, measured in the contract's unit
  const G = Array.isArray(O.groups) && O.groups.length ? O.groups : null, gid = it => G && G.some(g => g.id === it.gr) ? it.gr : (G ? G[G.length - 1].id : "items");
  if (G) G.forEach(g => { if (O.items.some(it => it.k !== "staff" && gid(it) === g.id)) groups.push({ id: g.id, ar: g.ar, staff: 0 }); });
  else groups.push({ id: "items", ar: "بنود التشغيل الأخرى", staff: 0 });
  O.items.forEach(it => { if (it.k === "staff") return;
    const f = Number(it.f[j - 1]) || 0, v = n * it.u * f, pl = O.plan[it.k];
    const q = !pl ? 1 : (pl.m === "r" ? pl.q : Math.max(v > 0 ? 1 : 0, Math.round(pl.q * n / beds * f)));
    lines.push({ key: "i." + it.k, grp: gid(it), k: it.k, ar: it.ar, unit: pl ? pl.un : "شهر", q0: v > 0 ? q : 0, p0: q > 0 ? v / q : 0, w: pl && pl.w ? 1 : 0 }); });
  const out = { lines, groups };
  if (_opx.size > 60) _opx.clear();
  _opx.set(key, out); return out;
}
// applies the project's edits; ov = {q, p, off, offD, add, a}
function opxBuild(O, n, j, ov) {
  const base = opxBase(O, n, j); if (!base) return null;
  ov = ov || {};
  const lines = base.lines.map(l => Object.assign({}, l));
  (ov.add || []).forEach((a, i) => { if (!a) return; const g = base.groups.find(x => x.id === a.g) || base.groups[base.groups.length - 1];
    lines.push({ key: "add." + i, grp: g.id, k: g.staff ? "staff" : "other", ar: a.ar || "", unit: g.staff ? "موظف" : "شهر", q0: 0, p0: 0, added: 1, q: Number(a.q) || 0, p: Number(a.p) || 0 }); });
  const offD = ov.offD || [], sum = {}; let m = 0, due = 0, heads = 0, wm = 0;
  lines.forEach(l => {
    if (!l.added) { l.q = ov.q && ov.q[l.key] != null ? Number(ov.q[l.key]) : l.q0; l.p = ov.p && ov.p[l.key] != null ? Number(ov.p[l.key]) : l.p0; }
    l.dOff = offD.includes(l.grp); l.off = l.dOff || !!(ov.off && ov.off.includes(l.key));
    l.edited = !l.added && (l.q !== l.q0 || l.p !== l.p0);
    l.tot = l.off ? 0 : l.q * l.p;
    l.act = ov.a && ov.a[l.key] != null ? Number(ov.a[l.key]) : null;
    l.rate = l.off || !(l.q > 0) ? 0 : (l.act == null ? 1 : Math.min(1, Math.max(0, l.act / l.q)));   // actual / planned, capped at the line value
    l.due = l.tot * l.rate;
    sum[l.k] = (sum[l.k] || 0) + l.tot; m += l.tot; due += l.due;
    if ((l.k === "staff" || l.w) && !l.off) { heads += l.q; wm += l.tot; }
  });
  const gi = id => base.groups.findIndex(g => g.id === id);
  lines.sort((x, y) => gi(x.grp) - gi(y.grp) || (x.added || 0) - (y.added || 0));
  return { lines, groups: base.groups, sum, m, due, heads, wm };
}
function opxOv() {
  if (!inp.opx || typeof inp.opx !== "object") inp.opx = {};
  const o = inp.opx;
  ["q", "p", "a"].forEach(k => { if (!o[k] || typeof o[k] !== "object") o[k] = {}; });
  ["off", "offD", "add"].forEach(k => { if (!Array.isArray(o[k])) o[k] = []; });
  return o;
}
function opxEdited() { const o = inp.opx; if (!o) return 0;
  return Object.keys(o.q || {}).length + Object.keys(o.p || {}).length + (o.off || []).length + (o.offD || []).length + (o.add || []).length; }
let oxInv = false, oxFilter = "", oxRv = "";

function renderOpx() {
  const po = $("p-ops"); if (!po || po.hidden) return;
  const ae = document.activeElement, keep = ae && ae.dataset && ae.dataset.k ? [ae.dataset.k, ae.dataset.f] : null;
  const R = computeProject(inp, A), O = R.ops, t = R.t, on = !!(O && O.on), tb = on ? O.cur.tb : null;
  $("ox-desc").textContent = `${t.ar}، ${fmt(R.n)} ${t.unit}، ${R.C.name}` + (on ? `، ${opsName(O)} لمدة ${yrsTxt(O.years)}` : "");
  $("ox-none").hidden = !!O; $("ox-none-type").textContent = `${t.ar}، ${R.C.name}`;
  $("ox-tools").hidden = !O; $("ox-off").hidden = !(O && !tb);
  ["ox-kpis", "ox-nav", "ox-basis", "ox-card"].forEach(id => { $(id).hidden = !tb; });
  if (!tb) { po.classList.remove("rv-on"); $("ox-rv").hidden = true; }
  ["ox-reset", "ox-print", "ox-export"].forEach(id => { $(id).disabled = !tb; });
  $("ox-scope-f").hidden = !(O && O.hasSc);
  if (O) { $("ox-scope").value = O.sc; $("ox-level").value = O.lv; if (document.activeElement !== $("ox-years")) $("ox-years").value = O.years; $("ox-inv").checked = oxInv; }
  if (!tb) return;
  const L = O.cur, inv = oxInv, staffM = tb.wm || 0, otherM = tb.m - staffM, n = R.n;
  const active = tb.lines.filter(l => !l.off && l.q > 0).length;
  const tile = (lab, v, sub, cls) => `<div class="card d-tile ${cls || ""}"><div class="lab">${esc(lab)}</div><div class="val"><span class="num">${fmt(v)}</span><small>ر.س</small></div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
  $("ox-kpis").innerHTML =
    tile("القيمة الشهرية لبنود التشغيل", tb.m, `${numSpan(active)} بندا، ${numSpan(n > 0 ? tb.m / n : 0)} ر.س للسرير شهريا`, "hero") +
    rvTile("القوى العاملة شهريا", fmt(staffM), `${numSpan(tb.heads)} موظفا، ${pct(tb.m ? staffM / tb.m : 0)} من القيمة الشهرية`, "s:staff", oxRv === "s:staff") +
    rvTile("البنود الأخرى شهريا", fmt(otherM), `${pct(tb.m ? otherM / tb.m : 0)} من القيمة الشهرية`, "s:other", oxRv === "s:other") +
    tile("تكلفة التشغيل السنوية", L.annual, `${numSpan(L.perBed)} ر.س للسرير سنويا` + (O.adj ? `، بعد تعديل التكلفة ${adjTxt(O.adj)}` : "")) +
    (inv ? tile("المستحق عن الشهر", tb.due, `الحسم ${numSpan(tb.m - tb.due)} ر.س، نسبة الإنجاز ${tb.m ? (tb.due / tb.m * 100).toFixed(1) : "0"}%`)
         : tile("لمدة " + yrsTxt(O.years), L.total, R.ops.only ? "تشغيل فقط" : `الإجمالي شامل التشغيل ${numSpan(R.cols[inp.scope].grand)} ر.س`));
  $("ox-basis").textContent = "كل بند يحسب بالكمية المخططة شهريا × سعر الوحدة، كما في جداول العقد. أعداد القوى العاملة مقيسة بعدد الأسرة ومستوى التشغيل، وبقية البنود بوحدات قياسها التعاقدية. " +
    "في وضع المستخلص يصرف لكل بند بنسبة الكمية الفعلية إلى المخططة، ولا يتجاوز المستحق قيمة البند. عدل أي كمية أو سعر، واحذف أو أضف بنودا، فيتغير تقدير التشغيل في الحاسبة مباشرة.";

  // groups strip and review
  const gT = g => tb.lines.filter(l => l.grp === g.id).reduce((a, l) => a + l.tot, 0), mxG = Math.max(1, ...tb.groups.map(gT));
  if (oxRv && !(oxRv === "s:staff" || oxRv === "s:other" || tb.groups.some(g => "g:" + g.id === oxRv))) oxRv = "";
  const rv = oxRv, gIn = g => !rv || (rv === "s:staff" ? !!g.staff : rv === "s:other" ? !g.staff : "g:" + g.id === rv);
  const rvName = rv === "s:staff" ? "القوى العاملة" : rv === "s:other" ? "بنود التشغيل الأخرى" : rv ? (tb.groups.find(g => "g:" + g.id === rv) || {}).ar : "";
  po.classList.toggle("rv-on", !!rv);
  $("ox-nav").innerHTML = tb.groups.map(g => { const v = gT(g), rows = tb.lines.filter(l => l.grp === g.id && !l.off), hc = rows.reduce((a, l) => a + l.q, 0);
    return `<button type="button" class="wk-d" data-act="rvgo" data-rv="g:${esc(g.id)}" aria-pressed="${rv === "g:" + g.id}" title="مراجعة بنود ${esc(g.ar)}">
    <span class="nm">${esc(g.ar)}</span><span class="am num">${fmt(v)}</span><span class="br"><i style="width:${(v / mxG * 100).toFixed(1)}%"></i></span>
    <span class="sh">${pct(tb.m ? v / tb.m : 0)}، ${g.staff ? `${numSpan(hc)} موظفا` : `${numSpan(rows.length)} بندا`}</span></button>`; }).join("");
  const rvM = rv ? tb.lines.filter(l => gIn(tb.groups.find(g => g.id === l.grp) || {})).reduce((a, l) => a + l.tot, 0) : 0;
  const rvD = rv ? tb.lines.filter(l => gIn(tb.groups.find(g => g.id === l.grp) || {})).reduce((a, l) => a + l.due, 0) : 0;
  if (rv) {
    const rl = tb.lines.filter(l => gIn(tb.groups.find(g => g.id === l.grp) || {})), edN = rl.filter(l => l.edited || l.added || l.off).length;
    const staffOnly = rl.length && rl.every(l => (tb.groups.find(g => g.id === l.grp) || {}).staff), hc = rl.filter(l => !l.off).reduce((a, l) => a + l.q, 0);
    const list = rv[0] === "s" ? [{ k: "s:staff", name: "القوى العاملة" }, { k: "s:other", name: "بنود التشغيل الأخرى" }] : tb.groups.map(g => ({ k: "g:" + g.id, name: g.ar }));
    $("ox-rv").innerHTML = rvBar(Object.assign({
      eb: rv[0] === "s" ? "مراجعة مجموعة" : "مراجعة قسم", name: rvName, all: "كل البنود", what: rv[0] === "s" ? "المجموعة" : "القسم",
      info: (staffOnly ? `${numSpan(hc)} موظفا في ${numSpan(rl.filter(l => !l.off).length)} مسمى` : `${numSpan(rl.filter(l => !l.off).length)} بندا`) + (edN ? `، ${numSpan(edN)} تعديلا` : "") + (inv ? `، المستحق عن الشهر <span class="num">${fmt(rvD)}</span> ر.س` : ""),
      stats: [["القيمة الشهرية (ر.س)", `<span class="num">${fmt(rvM)}</span>`], ["من القيمة الشهرية", pct(tb.m ? rvM / tb.m : 0)], ["سنويا (ر.س)", `<span class="num">${fmt(rvM * 12)}</span>`]]
    }, rvNav(list, rv)));
  }
  $("ox-rv").hidden = !rv;
  const needle = oxFilter.trim().toLowerCase(), span = inv ? 10 : 7;
  let h = `<thead><tr><th class="n">م</th><th>البند</th><th>وحدة القياس</th><th class="n">الكمية المخططة شهريا</th><th class="n">سعر الوحدة (ر.س)</th><th class="n">القيمة الشهرية (ر.س)</th>` +
    (inv ? `<th class="n">الكمية الفعلية</th><th class="n">نسبة الإنجاز</th><th class="n">المستحق (ر.س)</th>` : "") + `<th></th></tr></thead><tbody>`;
  let no = 0, shown = 0, sec = "";
  tb.groups.forEach(g => {
    const rows = tb.lines.filter(l => l.grp === g.id), vis = rows.filter(l => !needle || l.ar.toLowerCase().includes(needle));
    if (!gIn(g)) { no += rows.length; return; }
    if (!vis.length && needle) { no += rows.length; return; }
    const secName = g.staff ? "القوى العاملة" : "بنود التشغيل الأخرى";
    if (g.staff && sec !== secName) { sec = secName; h += `<tr class="ox-sec"><td colspan="${span}">${esc(secName)}، ${numSpan(tb.heads)} موظفا، ${numSpan(staffM)} ر.س شهريا</td></tr>`; }
    const dOff = (inp.opx && inp.opx.offD || []).includes(g.id), gt = rows.reduce((a, l) => a + l.tot, 0), gd = rows.reduce((a, l) => a + l.due, 0), gh = rows.reduce((a, l) => a + (l.off ? 0 : l.q), 0);
    h += `<tr class="bq-dep ${dOff ? "off" : ""}"><td colspan="5"><b>${esc(g.ar)}</b> <span class="hint">${g.staff ? `${numSpan(gh)} موظفا` : `${numSpan(rows.filter(l => !l.off).length)} بندا`}</span></td>
      <td class="n"><b>${fmt(gt)}</b></td>${inv ? `<td></td><td class="n">${gt ? pct(gd / gt) : ""}</td><td class="n"><b>${fmt(gd)}</b></td>` : ""}
      <td><button type="button" class="linkbtn" data-act="add" data-g="${g.id}">+ إضافة بند</button>${g.staff ? ` <button type="button" class="linkbtn ${dOff ? "" : "danger"}" data-act="${dOff ? "don" : "doff"}" data-g="${g.id}">${dOff ? "استعادة القسم" : "استبعاد القسم"}</button>` : ""}</td></tr>`;
    rows.forEach(l => {
      no++;
      if (needle && !l.ar.toLowerCase().includes(needle)) return;
      shown++;
      const cls = (l.off ? "off " : "") + (l.edited ? "ed " : "") + (l.added ? "added" : ""), dis = l.off ? "disabled" : "";
      const invCells = inv ? `<td class="n"><input type="number" min="0" step="any" value="${l.act == null ? "" : l.act}" placeholder="${Math.round(l.q * 100) / 100}" data-k="${l.key}" data-f="a" aria-label="الكمية الفعلية" ${dis}></td>
          <td class="n">${l.off ? "" : (l.rate * 100).toFixed(l.rate === 1 || l.rate === 0 ? 0 : 1) + "%"}</td><td class="n">${fmt(l.due)}</td>` : "";
      if (l.added) {
        const i = +l.key.split(".")[1];
        h += `<tr class="${cls}"><td class="n">${no}</td><td><input type="text" class="bq-name" value="${esc(l.ar)}" placeholder="${esc(g.staff ? "المسمى الوظيفي" : "اسم البند")}" data-k="${l.key}" data-f="aar" aria-label="اسم البند"></td>
          <td>${esc(l.unit)}</td><td class="n"><input type="number" min="0" step="any" value="${l.q}" data-k="${l.key}" data-f="aq" aria-label="الكمية"></td>
          <td class="n"><input type="number" min="0" step="any" value="${Math.round(l.p * 100) / 100}" data-k="${l.key}" data-f="ap" aria-label="سعر الوحدة"></td>
          <td class="n">${fmt(l.tot)}</td>${invCells}<td><button type="button" class="linkbtn danger" data-act="adel" data-i="${i}">حذف</button></td></tr>`;
      } else {
        h += `<tr class="${cls}"><td class="n">${no}</td><td>${esc(l.ar)}</td><td>${esc(l.unit)}</td>
          <td class="n" title="${esc((bqEN() ? l.bEn : l.bAr) || "")}"><input type="number" min="0" step="any" value="${l.q}" data-k="${l.key}" data-f="q" aria-label="الكمية" ${dis}>${l.q !== l.q0 ? `<small class="bq-was">${fmt(l.q0)}</small>` : ""}</td>
          <td class="n"><input type="number" min="0" step="any" value="${Math.round(l.p * 100) / 100}" data-k="${l.key}" data-f="p" aria-label="سعر الوحدة" ${dis}>${l.p !== l.p0 ? `<small class="bq-was">${fmt(l.p0)}</small>` : ""}</td>
          <td class="n">${fmt(l.tot)}</td>${invCells}
          <td>${l.dOff ? "" : (l.off ? `<button type="button" class="linkbtn" data-act="on" data-key="${l.key}">استعادة</button>`
            : `<button type="button" class="linkbtn danger" data-act="off" data-key="${l.key}">حذف</button>`) + (l.edited ? ` <button type="button" class="linkbtn" data-act="undo" data-key="${l.key}" title="القيمة القياسية">↺</button>` : "")}</td></tr>`;
      }
    });
  });
  const foot = (lab, v, d, cls) => `<tr class="${cls || ""}"><td></td><td colspan="4">${esc(lab)}</td><td class="n">${fmt(v)}</td>${inv ? `<td></td><td class="n">${d == null || !v ? "" : (d / v * 100).toFixed(1) + "%"}</td><td class="n">${d == null ? "" : fmt(d)}</td>` : ""}<td></td></tr>`;
  h += `</tbody><tfoot>` + (rv ? foot(`إجمالي ${rvName} شهريا (ر.س)`, rvM, rvD, "total") : "") + foot("إجمالي القيمة الشهرية (ر.س)", tb.m, tb.due, rv ? "wk-all" : "total") +
    (O.adj ? foot(`تعديل التكلفة ${adjTxt(O.adj)}` + (O.why ? `، ${O.why}` : "") + " (شهريا)", L.adjV / 12, null) : "") +
    (L.escV > 0.5 ? foot("التصعيد حتى سنة بدء التشغيل (شهريا)", L.escV / 12, null) : "") +
    foot("تكلفة التشغيل السنوية (ر.س)", L.annual, null, "total") + foot(`تكلفة التشغيل لمدة ${yrsTxt(O.years)} (ر.س)`, L.total, null, "total") + `</tfoot>`;
  $("ox-table").innerHTML = h;
  $("ox-table").classList.toggle("inv", inv);
  $("ox-count").textContent = `${shown} / ${tb.lines.length} بندا` + (opxEdited() ? `، ${opxEdited()} تعديلا` : "");
  $("ox-reset").disabled = !opxEdited() && !Object.keys((inp.opx && inp.opx.a) || {}).length;
  if (keep) { const el = po.querySelector(`[data-k="${CSS.escape(keep[0])}"][data-f="${keep[1]}"]`); if (el) { el.focus(); if (el.type === "number") try { el.select(); } catch (e) {} } }
}

(() => {
  const po = $("p-ops"); if (!po) return;
  po.addEventListener("change", ev => {
    const el = ev.target, k = el.dataset && el.dataset.k, fld = el.dataset && el.dataset.f; if (!k || !fld) return;
    const o = opxOv(), R = computeProject(inp, A), tb = R.ops && R.ops.on ? R.ops.cur.tb : null, line = tb && tb.lines.find(l => l.key === k);
    const v = el.type === "number" ? Math.max(0, Number(el.value) || 0) : el.value;
    if (fld === "q" && line) { if (v === line.q0) delete o.q[k]; else o.q[k] = v; }
    else if (fld === "p" && line) { if (Math.round(line.p0 * 100) === Math.round(v * 100)) delete o.p[k]; else o.p[k] = v; }
    else if (fld === "a") { if (el.value === "") delete o.a[k]; else o.a[k] = v; }
    else if (fld[0] === "a") { const a = o.add[+k.split(".")[1]]; if (!a) return;
      if (fld === "aar") a.ar = String(v).slice(0, 160); if (fld === "aq") a.q = v; if (fld === "ap") a.p = v; }
    changed();
  });
  po.addEventListener("click", ev => {
    const b = ev.target.closest && ev.target.closest("button[data-act]"); if (!b || !po.contains(b)) return;
    if (b.dataset.act === "rvgo") { oxRv = oxRv === b.dataset.rv ? "" : b.dataset.rv; renderOpx(); rvScroll("p-ops"); return; }
    if (b.dataset.act === "rvall") { oxRv = ""; renderOpx(); rvScroll("p-ops"); return; }
    if (b.dataset.act === "rvprint") { $("ox-print").click(); return; }
    const o = opxOv(), key = b.dataset.key, g = b.dataset.g;
    switch (b.dataset.act) {
      case "off": if (!o.off.includes(key)) o.off.push(key); break;
      case "on": o.off = o.off.filter(x => x !== key); break;
      case "undo": delete o.q[key]; delete o.p[key]; break;
      case "doff": if (!o.offD.includes(g)) o.offD.push(g); break;
      case "don": o.offD = o.offD.filter(x => x !== g); break;
      case "add": o.add.push({ g, ar: "", q: 1, p: 0 }); changed();
        { const el = po.querySelector(`[data-k="add.${o.add.length - 1}"][data-f="aar"]`); if (el) el.focus(); } return;
      case "adel": { const i = +b.dataset.i; o.add.splice(i, 1);     // added lines are keyed by position: shift their actual quantities too
        const a2 = {}; Object.keys(o.a).forEach(k => { if (!k.startsWith("add.")) { a2[k] = o.a[k]; return; } const j = +k.split(".")[1]; if (j < i) a2[k] = o.a[k]; else if (j > i) a2["add." + (j - 1)] = o.a[k]; }); o.a = a2; break; }
      default: return;
    }
    changed();
  });
  $("ox-level").addEventListener("change", e => { inp.ops = +e.target.value; syncInputs(); changed(); });
  $("ox-scope").addEventListener("change", e => { inp.opsScope = +e.target.value; syncInputs(); changed(); });
  $("ox-years").addEventListener("input", e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 30) { inp.opsYears = v; syncInputs(); changed(); } });
  $("ox-inv").addEventListener("change", e => { oxInv = e.target.checked; renderOpx(); });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || e.defaultPrevented || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || "")) return;
    if (!$("p-wk").hidden && wkFilter.d) { wkFilter.d = ""; renderWorks(); }
    else if (!$("p-boq").hidden && bqFilter.rv) { bqFilter.rv = ""; renderBoq(); }
    else if (!$("p-ops").hidden && oxRv) { oxRv = ""; renderOpx(); }
  });
  $("ox-search").addEventListener("input", e => { oxFilter = e.target.value; renderOpx(); });
  $("ox-reset").addEventListener("click", () => { inp.opx = null; changed(); });
  $("ox-print").addEventListener("click", () => { document.body.classList.add("print-boq"); window.print(); setTimeout(() => document.body.classList.remove("print-boq"), 500); });
  $("ox-export").addEventListener("click", () => $("btn-export").click());
  $("ox-to-calc").addEventListener("click", () => showTab("calc"));
  $("ops-to-table").addEventListener("click", () => showTab("ops"));
})();

// Excel: the operation items table
function opxSheet(R) {
  const O = R.ops && R.ops.on ? R.ops : null, tb = O && O.cur.tb; if (!tb) return null;
  const hasAct = tb.lines.some(l => l.act != null && !l.off), r = Math.round;
  const sh = sheetBuilder("جدول التشغيل", hasAct ? [6, 44, 16, 14, 16, 18, 18, 14, 18] : [6, 44, 16, 14, 16, 18, 18]);
  const pad = (cells, st) => hasAct ? cells.concat([[null, st], [null, st]]) : cells;
  sh.full(`جدول بنود التشغيل، ${R.t.ar}، ${fmt(R.n)} ${R.t.unit}`, "title", 28);
  sh.full(`${R.C.full}، ${opsName(O)} لمدة ${yrsTxt(O.years)}، كل بند = الكمية المخططة شهريا × سعر الوحدة، المبالغ بالريال السعودي`, "subtitle", 30);
  sh.blank();
  sh.add([["م", "hdr"], ["البند", "hdr"], ["وحدة القياس", "hdr"], ["الكمية شهريا", "hdr"], ["سعر الوحدة (ر.س)", "hdr"], ["القيمة الشهرية (ر.س)", "hdr"], ["القيمة السنوية (ر.س)", "hdr"]]
    .concat(hasAct ? [["الكمية الفعلية", "hdr"], ["المستحق عن الشهر (ر.س)", "hdr"]] : []), 28);
  let no = 0;
  tb.groups.forEach(g => {
    const rows = tb.lines.filter(l => l.grp === g.id && !l.off && l.q > 0); if (!rows.length) return;
    sh.full(g.ar, "cat", 22);
    rows.forEach(l => sh.add([[++no, "int"], [l.ar || "", "lbl"], [l.unit, "txt_c"], [r(l.q * 100) / 100, "num"], [r(l.p * 100) / 100, "num"], [r(l.tot), "num"], [r(l.tot * 12), "num"]]
      .concat(hasAct ? [[l.act == null ? r(l.q * 100) / 100 : l.act, "num"], [r(l.due), "num"]] : [])));
    const gt = rows.reduce((a, l) => a + l.tot, 0), gd = rows.reduce((a, l) => a + l.due, 0);
    sh.add([[null, "lbl_b"], ["إجمالي القسم", "lbl_b"], [null, "lbl_b"], [g.staff ? rows.reduce((a, l) => a + l.q, 0) : null, "num_b"], [null, "num_b"], [r(gt), "num_b"], [r(gt * 12), "num_b"]]
      .concat(hasAct ? [[null, "num_b"], [r(gd), "num_b"]] : []));
  });
  sh.blank();
  const L = O.cur, tot = (lab, m, d) => sh.add([[null, "lbl_tot"], [lab, "lbl_tot"], [null, "lbl_tot"], [null, "num_tot"], [null, "num_tot"], [r(m), "num_tot"], [r(m * 12), "num_tot"]].concat(hasAct ? [[null, "num_tot"], [d == null ? null : r(d), "num_tot"]] : []), 22);
  tot("إجمالي القيمة الشهرية (ر.س)", tb.m, tb.due);
  if (O.adj) sh.add(pad([[null, "lbl"], ["تعديل التكلفة" + (O.why ? `، ${O.why}` : ""), "lbl"], [null, "lbl"], [null, "num"], [O.adj, "pct"], [r(L.adjV / 12), "num"], [r(L.adjV), "num"]], "num"));
  if (L.escV > 0.5) sh.add(pad([[null, "lbl"], ["التصعيد حتى سنة بدء التشغيل", "lbl"], [null, "lbl"], [null, "num"], [null, "num"], [r(L.escV / 12), "num"], [r(L.escV), "num"]], "num"));
  tot("تكلفة التشغيل (ر.س)", L.annual / 12, null);
  sh.blank();
  sh.full("في المستخلص الشهري يصرف لكل بند بنسبة الكمية الفعلية إلى الكمية المخططة، ولا يتجاوز المستحق قيمة البند. الكميات والأسعار قابلة للتعديل، وتراجع مع خطة التشغيل المعتمدة.", "note", 34);
  return sh;
}

/* ---------------- operation contract follow-up (متابعة المستخلصات) ----------------
   Monthly payment certificates reviewed the way the contract's KPI sheet does it:
   penalty of an item = (1 - actual / planned) x item value, never below zero; net = item value - penalty.
   Workforce is measured department by department. Data is private to the signed-in user and synced through the server. */
const KEY_T = "hcp-yemen-tracker-v1";
const TRK_NO = { staff: "1", drugs: "2.1", supplies: "2.2", linen: "3.1", clean: "3.2", forms: "4", gmaint: "5.1", bmaint: "5.2", cater: "6", it: "7" };
const TRK_M = { staff: "عدد القوى العاملة في كل قسم", drugs: "عدد الأدوية والمحاليل المخبرية", supplies: "عدد المستلزمات الطبية", linen: "عدد الملبوسات المتوفرة بالمخزون",
  clean: "عدد جولات النظافة المنفذة", forms: "عدد النماذج الورقية المتوفرة بالمخزون", gmaint: "عدد أوامر الصيانة المنفذة من إجمالي الأوامر", bmaint: "عدد أوامر الصيانة المنفذة من إجمالي الأوامر",
  cater: "عدد الوجبات المقدمة خلال الشهر", it: "عدد أوامر الصيانة المنفذة من إجمالي الأوامر" };
const TRK_VP = ["gmaint", "bmaint", "it"];      // the denominator is the month's own total of work orders
let T = (() => { const s = load(KEY_T); return s && Array.isArray(s.contracts) ? s : { v: 1, contracts: [], cur: null }; })();
let tkSync = "local", tkTimer = 0, tkSel = 1, tkPlan = false, tkOpen = false, tkLoaded = false, tkOpenL = {}, tkMiss = {};
const fmt2 = v => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.round(v * 100) / 100);
const f2z = v => fmt2(Math.abs(v) < 0.005 ? 0 : v);
let exportMaker = null;
const pct1 = v => (Math.round(v * 1000) / 10).toFixed(v >= 0.9995 || v <= 0 ? 0 : 1) + "%";
const tkCur = () => T.contracts.find(c => c.id === T.cur) || T.contracts[0] || null;
const isoParts = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? [+m[1], +m[2], +m[3]] : null; };
function addMonths(iso, n, days) { const p = isoParts(iso) || isoParts(todayISO()); const d = new Date(Date.UTC(p[0], p[1] - 1 + n, p[2] + (days || 0))); return d.toISOString().slice(0, 10); }
const dmy = iso => { const p = isoParts(iso); return p ? `${String(p[2]).padStart(2, "0")}-${String(p[1]).padStart(2, "0")}-${p[0]}` : ""; };
const tkPeriod = (c, n) => [addMonths(c.start, n - 1), addMonths(c.start, n, -1)];

function tkStatus() {
  const el = $("tk-sync"); if (!el) return;
  el.textContent = tkSync === "ok" ? "محفوظ في حسابك" : tkSync === "saving" ? "جار الحفظ" : "محفوظ على هذا الجهاز فقط";
  el.classList.toggle("off", tkSync === "local");
}
function tkSave() {
  T._at = Date.now(); save(KEY_T, T); tkSync = "saving"; tkStatus();
  clearTimeout(tkTimer);
  tkTimer = setTimeout(async () => {
    try { if (!window.__rpc) throw new Error("no rpc"); await window.__rpc("save_tracker", { p_data: T }); tkSync = "ok"; } catch (e) { tkSync = "local"; }
    tkStatus();
  }, 800);
}
async function tkLoad() {
  if (tkLoaded) return; tkLoaded = true;
  try {
    if (!window.__rpc) throw new Error("no rpc");
    const r = await window.__rpc("get_tracker"), d = r && r.data;
    if (d && Array.isArray(d.contracts) && (d._at || 0) >= (T._at || 0)) { T = d; save(KEY_T, T); tkSync = "ok"; }
    else if (T.contracts.length) { tkSync = "ok"; tkSave(); }       // this device holds newer work: push it
    else tkSync = "ok";
  } catch (e) { tkSync = "local"; }
  renderTrk();
}

// one certificate: rows per item, with department detail for the workforce
function tkCalc(c, n) {
  const iv = (c.inv && c.inv[n]) || null, a = (iv && iv.a) || {}, p = (iv && iv.p) || {}, d = (iv && iv.d) || {}, L = (iv && iv.l) || {};
  let val = 0, pen = 0; const cap = c.over ? Infinity : 1;
  const rows = c.items.map(it => {
    const v = Number(it.val) || 0; let plan, act, ratio, pn, deps = null, list = null, lset = false;
    if (Array.isArray(it.list) && it.list.length) {
      // plan list: count = items available out of the listed items; sum = executed quantity out of the planned quantity
      const lx = L[it.k] || {}, sum = it.lt === "sum";
      list = it.list.map((x, i) => { const q = Number(x.q) || 0, has = lx[i] != null, av = sum ? (has ? Number(lx[i]) || 0 : q) : (has ? 0 : 1);
        if (has) lset = true; return { i, c: x.c || "", ar: x.ar || "", q, act: av, set: has }; });
      plan = sum ? list.reduce((s2, x) => s2 + x.q, 0) : list.length;
      act = list.reduce((s2, x) => s2 + x.act, 0);
      ratio = plan > 0 ? Math.min(cap, Math.max(0, act / plan)) : 1; pn = (1 - ratio) * v;
    } else if (Array.isArray(it.deps) && it.deps.length) {
      const sv = it.deps.reduce((s, x) => s + (Number(x.val) || 0), 0) || 1; plan = 0; act = 0; pn = 0;
      deps = it.deps.map((x, i) => { const pp = Number(x.plan) || 0, aa = d[i] != null ? Number(d[i]) : pp, r = pp > 0 ? Math.min(cap, Math.max(0, aa / pp)) : 1, dv = (Number(x.val) || 0) / sv * v, dp = (1 - r) * dv;
        plan += pp; act += aa; pn += dp; return { ar: x.ar, plan: pp, act: aa, set: d[i] != null, ratio: r, val: dv, pen: dp }; });
      ratio = v > 0 ? 1 - pn / v : 1;
    } else {
      plan = it.vp && p[it.k] != null ? Number(p[it.k]) : Number(it.plan) || 0;
      act = a[it.k] != null ? Number(a[it.k]) : plan;
      ratio = plan > 0 ? Math.min(cap, Math.max(0, act / plan)) : 1; pn = (1 - ratio) * v;
    }
    val += v; pen += pn;
    return { it, plan, act, set: list ? lset : a[it.k] != null, pset: p[it.k] != null, ratio, val: v, pen: pn, net: v - pn, deps, list };
  });
  return { n, iv, rows, val, pen, net: val - pen, ratio: val > 0 ? (val - pen) / val : 1, ok: !!(iv && iv.ok) };
}
function tkAll(c) {
  const N = Math.max(1, Math.round(Number(c.months) || 1)), list = [], monthly = c.items.reduce((s, it) => s + (Number(it.val) || 0), 0);
  let paid = 0, pending = 0, pen = 0, cnt = 0, okCnt = 0, sumR = 0;
  for (let n = 1; n <= N; n++) { const x = tkCalc(c, n); list.push(x);
    if (x.iv) { cnt++; pen += x.pen; sumR += x.ratio; if (x.ok) { paid += x.net; okCnt++; } else pending += x.net; } }
  const total = monthly * N, end = addMonths(c.start, N, -1), t0 = Date.parse(c.start), t1 = Date.parse(end) + 864e5, now = Date.parse(todayISO());
  const time = t1 > t0 ? Math.min(1, Math.max(0, (now - t0) / (t1 - t0))) : 0;
  let due = 0; for (let n = 1; n <= N; n++) if (Date.parse(tkPeriod(c, n)[1]) < now) due = n;
  return { N, list, monthly, total, paid, pending, pen, cnt, okCnt, avg: cnt ? sumR / cnt : 1, end, time, due };
}
// a new contract takes its items, values and planned quantities from the operation table of the current estimate
function tkNew() {
  const R = computeProject(inp, A), O = R.ops; let items, months = 36;
  if (O) {
    const j = O.on ? O.lv : 3, L = O.lvls[j], tb = L.tb, k2 = L.baseY > 0 ? L.annual / L.baseY : 1; months = O.years * 12;
    items = L.items.filter(x => x.m > 0).map((x, i) => { const pl = O.src && O.src.plan && O.src.plan[x.k], line = tb && tb.lines.find(l => l.key === "i." + x.k);
      const it = { k: x.k, no: TRK_NO[x.k] || String(i + 1), ar: x.ar, val: Math.round(x.m * k2 * 100) / 100, unit: x.k === "staff" ? "موظف" : (pl ? pl.un : ""),
        plan: x.k === "staff" ? (tb ? tb.heads : 0) : (line ? line.q : 0), m: TRK_M[x.k] || "" };
      if (TRK_VP.includes(x.k)) it.vp = 1;
      if (x.k === "staff" && tb) it.deps = tb.groups.filter(g => g.staff).map(g => { const rows = tb.lines.filter(l => l.grp === g.id && !l.off);
        return { ar: g.ar, plan: rows.reduce((s, l) => s + l.q, 0), val: Math.round(rows.reduce((s, l) => s + l.tot, 0) * k2 * 100) / 100 }; }).filter(x2 => x2.plan > 0);
      return it; });
  } else items = Object.keys(TRK_NO).map(k => Object.assign({ k, no: TRK_NO[k], ar: (A.ops && A.ops.items.find(x => x.k === k) || {}).ar || k, val: 0, unit: "", plan: 0, m: TRK_M[k] }, TRK_VP.includes(k) ? { vp: 1 } : {}));
  const c = { id: "c" + Date.now().toString(36), name: (window.__i18n && window.__i18n.EN ? window.__i18n.tr : x => x)(O ? `عقد تشغيل ${R.t.ar} (${fmt(R.n)} ${R.t.unit})` : "عقد تشغيل جديد"), party: "", start: todayISO(), months, items, inv: {} };
  T.contracts.push(c); T.cur = c.id; tkSel = 1; tkPlan = !O; tkSave(); renderTrk();
}

function renderTrk() {
  const pt = $("p-trk"); if (!pt || pt.hidden) return;
  if (!tkLoaded) tkLoad();
  tkStatus();
  const ae = document.activeElement, keep = ae && ae.dataset && ae.dataset.k != null && pt.contains(ae) ? [ae.dataset.k, ae.dataset.f] : null;
  const c = tkCur(), has = !!c;
  $("tk-empty").hidden = has;
  ["tk-head", "tk-kpis", "tk-months-card", "tk-inv-card", "tk-charts"].forEach(id => { $(id).hidden = !has; });
  ["tk-export", "tk-print"].forEach(id => { $(id).disabled = !has; });
  if (!has) return;
  $("tk-contract").innerHTML = T.contracts.map(x => `<option value="${esc(x.id)}" ${x.id === c.id ? "selected" : ""}>${esc(x.name || "عقد")}</option>`).join("");
  $("tk-over").checked = !!c.over;
  [["tk-name", c.name || ""], ["tk-party", c.party || ""], ["tk-start", c.start || ""], ["tk-months", c.months]].forEach(([id, v]) => { if (document.activeElement !== $(id)) $(id).value = v; });
  const S = tkAll(c); tkSel = Math.min(S.N, Math.max(1, tkSel));
  const X = S.list[tkSel - 1], per = tkPeriod(c, tkSel);
  $("tk-desc").textContent = `المدة ${dmy(c.start)} إلى ${dmy(S.end)}، ${S.N} شهرا، قيمة العقد ${fmt2(S.total)} ر.س، المستخلص الشهري ${fmt2(S.monthly)} ر.س`;

  // indicators
  const tile = (lab, val, cur, sub, extra, cls) => `<div class="card d-tile ${cls || ""}"><div class="lab">${esc(lab)}</div><div class="val"><span class="num">${esc(val)}</span>${cur ? `<small>${esc(cur)}</small>` : ""}</div>${sub ? `<div class="sub">${sub}</div>` : ""}${extra || ""}</div>`;
  const meter = v => `<div class="d-meter" aria-hidden="true"><span style="width:${(Math.min(1, Math.max(0, v)) * 100).toFixed(1)}%"></span></div>`;
  const fin = S.total > 0 ? S.paid / S.total : 0;
  $("tk-kpis").innerHTML =
    tile("المصروف المعتمد حتى الآن", fmt(S.paid), "ر.س", `${pct1(fin)} من قيمة العقد، المستخلصات المعتمدة ${numSpan(S.okCnt)}` + (S.pending > 0 ? `<br>قيد المراجعة ${numSpan(S.pending)} ر.س` : ""), meter(fin), "hero") +
    tile("المنقضي من مدة العقد", pct1(S.time), "", `المستخلصات المستحقة ${numSpan(S.due)} من أصل ${numSpan(S.N)}`, meter(S.time)) +
    tile("المتبقي من قيمة العقد", fmt(S.total - S.paid), "ر.س", `المستخلصات المتبقية ${numSpan(S.N - S.okCnt)}`) +
    tile("إجمالي الغرامات", fmt(S.pen), "ر.س", S.cnt ? `المستخلصات المراجعة ${numSpan(S.cnt)}` : "لا توجد مستخلصات مراجعة") +
    tile("متوسط نسبة الإنجاز", S.cnt ? pct1(S.avg) : "-", "", S.due > S.cnt ? `<span class="tk-flag">مستحق لم يراجع ${numSpan(S.due - S.cnt)}</span>` : "كل المستخلصات المستحقة مراجعة", S.cnt ? meter(S.avg) : "");

  // month strip
  const now = Date.parse(todayISO());
  $("tk-months-strip").innerHTML = S.list.map(x => { const pr = tkPeriod(c, x.n), late = !x.iv && Date.parse(pr[1]) < now;
    const st = x.ok ? "ok" : x.iv ? "draft" : late ? "late" : "none", stt = x.ok ? "معتمد" : x.iv ? "قيد المراجعة" : late ? "مستحق لم يراجع" : "لم يحن موعده";
    return `<button type="button" class="tk-m ${st} ${x.n === tkSel ? "sel" : ""}" data-m="${x.n}" aria-pressed="${x.n === tkSel}" ${tipAttr(`مستخلص رقم ${x.n}`, [[`${dmy(pr[0])} إلى ${dmy(pr[1])}`, ""], [stt, ""]].concat(x.iv ? [[fmt2(x.net) + " ر.س", "الصافي"], [pct1(x.ratio), "نسبة الإنجاز"]] : []))}>${x.n}</button>`; }).join("");

  // the certificate
  const lock = X.ok, PE = tkPlan && !lock;
  $("tk-inv-title").textContent = `مستخلص رقم (${String(tkSel).padStart(2, "0")}) للفترة من ${dmy(per[0])} إلى ${dmy(per[1])}`;
  $("tk-inv-state").textContent = X.ok ? "معتمد" : X.iv ? "قيد المراجعة" : "لم تبدأ المراجعة";
  $("tk-inv-state").className = "pill " + (X.ok ? "on" : X.iv ? "wait" : "");
  let h = `<thead><tr><th class="n">م</th><th>البند</th><th class="n">المخطط</th><th class="n">الفعلي</th><th class="n">نسبة الإنجاز</th><th class="n">التكلفة الشهرية (ر.س)</th><th class="n">قيمة الغرامات (ر.س)</th><th class="n">بعد تطبيق الغرامات (ر.س)</th>${PE ? "<th></th>" : ""}</tr></thead><tbody>`;
  const dis = lock ? "disabled" : "";
  X.rows.forEach((r, i) => { const it = r.it, hasD = !!r.deps, hasL = !!r.list, lsum = hasL && it.lt === "sum", lo = hasL && tkOpenL[it.k];
    h += `<tr class="${r.pen > 0.005 ? "short" : ""}"><td class="n">${esc(it.no || i + 1)}</td>
      <td>${PE ? `<input type="text" class="bq-name" value="${esc(it.ar)}" data-k="${i}" data-f="iar" aria-label="البند">` : `<b>${esc(it.ar)}</b>`}${it.m ? `<span class="en" style="direction:rtl">${esc(it.m)}${it.unit ? ` (${esc(it.unit)})` : ""}</span>` : ""}
        ${hasD ? `<button type="button" class="linkbtn" data-act="deps">${tkOpen ? "إخفاء الأقسام" : `تفصيل الأقسام (${r.deps.length})`}</button>` : ""}
        ${hasL ? `<button type="button" class="linkbtn" data-act="list" data-k="${esc(it.k)}">${lo ? "إخفاء القائمة" : (lsum ? `تفصيل المواقع (${r.list.length})` : `قائمة الأصناف (${r.list.length})`)}</button>` : ""}</td>
      <td class="n">${hasD || hasL ? fmt(r.plan) : PE && !it.vp ? `<input type="number" min="0" step="any" value="${r.plan}" data-k="${i}" data-f="iplan" aria-label="المخطط">`
        : it.vp ? `<input type="number" min="0" step="any" value="${r.pset ? r.plan : ""}" placeholder="${r.plan}" data-k="${esc(it.k)}" data-f="p" aria-label="إجمالي الأوامر" ${dis}>` : fmt(r.plan)}</td>
      <td class="n">${hasD || hasL ? fmt(r.act) : `<input type="number" min="0" step="any" value="${r.set ? r.act : ""}" placeholder="${r.plan}" data-k="${esc(it.k)}" data-f="a" aria-label="الفعلي" ${dis}>`}</td>
      <td class="n">${pct1(r.ratio)}</td>
      <td class="n">${PE ? `<input type="number" min="0" step="any" value="${r.val}" data-k="${i}" data-f="ival" aria-label="التكلفة الشهرية">` : fmt2(r.val)}</td>
      <td class="n pen">${f2z(r.pen)}</td><td class="n"><b>${fmt2(r.net)}</b></td>${PE ? `<td><button type="button" class="linkbtn danger" data-act="idel" data-i="${i}">حذف</button></td>` : ""}</tr>`;
    if (hasD && tkOpen) r.deps.forEach((x, di) => { h += `<tr class="tk-dep ${x.pen > 0.005 ? "short" : ""}"><td></td><td>${esc(x.ar)}</td>
      <td class="n">${PE ? `<input type="number" min="0" step="1" value="${x.plan}" data-k="${i}.${di}" data-f="dplan" aria-label="المخطط">` : fmt(x.plan)}</td>
      <td class="n"><input type="number" min="0" step="1" value="${x.set ? x.act : ""}" placeholder="${x.plan}" data-k="${di}" data-f="d" aria-label="الفعلي" ${dis}></td>
      <td class="n">${pct1(x.ratio)}</td><td class="n">${fmt2(x.val)}</td><td class="n pen">${f2z(x.pen)}</td><td class="n">${fmt2(x.val - x.pen)}</td>${PE ? "<td></td>" : ""}</tr>`; });
    if (lo) {
      const miss = r.list.filter(x => x.act < (lsum ? x.q : 1)).length, onlyM = !lsum && tkMiss[it.k];
      h += `<tr class="tk-dep tk-ltools"><td></td><td colspan="${PE ? 8 : 7}"><div class="tk-lbar">
        <input type="search" class="tk-lq" data-k="${esc(it.k)}" placeholder="${lsum ? "بحث في المواقع" : "بحث بالاسم أو رقم الصنف"}" aria-label="بحث">
        ${lsum ? "" : `<label class="ops-chk"><input type="checkbox" data-k="${esc(it.k)}" data-f="lm" ${onlyM ? "checked" : ""}> غير المتوفر فقط</label>
        <button type="button" class="linkbtn" data-act="lall" data-k="${esc(it.k)}" ${dis}>الكل متوفر</button>`}
        <span class="tk-lsum">${lsum ? `المنفذ ${fmt(r.act)} من أصل ${fmt(r.plan)}` : `المتوفر ${fmt(r.act)} من أصل ${fmt(r.plan)}، غير المتوفر ${fmt(miss)}`}</span></div></td></tr>`;
      r.list.forEach(x => { if (onlyM && x.act >= 1) return;
        const lab = `${x.ar} ${x.c}`.toLowerCase();
        h += `<tr class="tk-dep tk-li ${x.act < (lsum ? x.q : 1) ? "short" : ""}" data-s="${esc(lab)}"><td class="n">${x.i + 1}</td>
          <td>${lsum ? esc(x.ar) : `<span class="tk-ln" dir="ltr">${esc(x.ar)}</span><span class="en">${x.c ? `رقم الصنف ${esc(x.c)}، ` : ""}الاستهلاك الشهري المخطط ${fmt(x.q)}</span>`}</td>
          <td class="n">${lsum ? fmt(x.q) : "1"}</td>
          <td class="n">${lsum ? `<input type="number" min="0" step="1" value="${x.set ? x.act : ""}" placeholder="${x.q}" data-k="${esc(it.k)}:${x.i}" data-f="ls" aria-label="المنفذ" ${dis}>`
            : `<label class="ops-chk tk-av"><input type="checkbox" data-k="${esc(it.k)}:${x.i}" data-f="lc" ${x.act >= 1 ? "checked" : ""} ${dis}> متوفر</label>`}</td>
          <td class="n">${lsum ? pct1(x.q > 0 ? Math.min(1, x.act / x.q) : 1) : ""}</td><td></td><td></td><td></td>${PE ? "<td></td>" : ""}</tr>`; });
    }
  });
  h += `</tbody><tfoot><tr class="total"><td></td><td colspan="3">المجموع</td><td class="n">${pct1(X.ratio)}</td><td class="n">${fmt2(X.val)}</td><td class="n pen">${fmt2(X.pen)}</td><td class="n">${fmt2(X.net)}</td>${PE ? "<td></td>" : ""}</tr>
    <tr class="total"><td></td><td colspan="6">الإجمالي النهائي المستحق عن المستخلص (ر.س)</td><td class="n">${fmt2(X.net)}</td>${PE ? "<td></td>" : ""}</tr></tfoot>`;
  $("tk-inv").innerHTML = h;
  $("tk-approve").textContent = X.ok ? "إلغاء الاعتماد" : "اعتماد المستخلص";
  $("tk-clear").disabled = !X.iv || X.ok;
  $("tk-plan").textContent = tkPlan ? "إنهاء تعديل الخطة" : "تعديل خطة العقد";
  $("tk-plan").disabled = lock; $("tk-additem").hidden = !PE;
  if (document.activeElement !== $("tk-note")) $("tk-note").value = (X.iv && X.iv.note) || "";
  $("tk-note").disabled = lock;
  $("tk-hint").textContent = "قيمة الغرامات لكل بند = (1 − (الفعلي ÷ المخطط)) × قيمة البند. الخانة الفارغة تعني أن الفعلي يساوي المخطط. المخطط يؤخذ من الخطة المعتمدة ولا يغير إلا بموافقة صاحب العمل.";

  // charts
  const short = X.rows.filter(r => r.pen > 0.005).length;
  $("tk-c1-sub").textContent = `مستخلص رقم ${tkSel}` + (short ? `، ${short} بندا فيه قصور` : "، لا يوجد قصور");
  $("tk-c1").innerHTML = X.rows.map(r => `<div class="d-bar ${r.pen > 0.005 ? "short" : ""}" tabindex="0" ${tipAttr(r.it.ar, [[pct1(r.ratio), "نسبة الإنجاز"], [`${fmt(r.act)} / ${fmt(r.plan)}`, "الفعلي / المخطط"], [fmt2(r.pen) + " ر.س", "قيمة الغرامات"]])}>
    <span class="l">${esc(r.it.ar)}</span><span class="t"><span class="f" style="width:${(r.ratio * 100).toFixed(2)}%"></span></span><span class="v num">${pct1(r.ratio)}${r.pen > 0.005 ? ` <i class="tk-warn">قصور</i>` : ""}</span></div>`).join("");
  tkCols(c, S); tkHeat(c, S); tkCum(c, S);
  if (keep) { const el = pt.querySelector(`[data-k="${CSS.escape(keep[0])}"][data-f="${keep[1]}"]`); if (el && !el.disabled) { el.focus(); if (el.type === "number") try { el.select(); } catch (e) {} } }
}

// monthly columns: net paid and penalty, stacked on one axis; click a month to open it
function tkCols(c, S) {
  const box = $("tk-c2"), W = Math.max(300, box.clientWidth || 640), H = 210, pad = { l: 8, r: 8, t: 14, b: 24 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const ymax = Math.max(S.monthly, 1), bw = iw / S.N, w = Math.max(3, Math.min(24, bw - 3)), rtl = (document.querySelector(".app") || {}).dir !== "ltr";
  const X0 = i => { const x = pad.l + bw * i + (bw - w) / 2; return rtl ? W - x - w : x; }, Y = v => pad.t + ih - ih * v / ymax;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="direction:ltr" role="img" aria-label="${esc("صافي المستخلصات الشهرية")}"><line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(0)}" y2="${Y(0)}"/>`;
  S.list.forEach((x, i) => { const x0 = X0(i), pr = tkPeriod(c, x.n);
    const tip = tipAttr(`مستخلص رقم ${x.n}`, x.iv ? [[fmt2(x.net) + " ر.س", "الصافي", PART_COL[0]], [fmt2(x.pen) + " ر.س", "الغرامات", PART_COL[4]], [x.ok ? "معتمد" : "قيد المراجعة", ""]] : [[fmt2(S.monthly) + " ر.س", "القيمة التعاقدية"], [`${dmy(pr[0])} إلى ${dmy(pr[1])}`, ""]]);
    if (x.iv) { const hn = ih * x.net / ymax, hp = ih * x.pen / ymax;
      s += `<rect x="${x0}" y="${Y(x.net)}" width="${w}" height="${Math.max(0, hn)}" rx="2" fill="${PART_COL[0]}" opacity="${x.ok ? 1 : .55}"/>`;
      if (hp > 0.5) s += `<rect x="${x0}" y="${Y(x.net + x.pen)}" width="${w}" height="${Math.max(0, hp - 2)}" rx="2" fill="${PART_COL[4]}"/>`;
    } else s += `<rect class="ghost" x="${x0 + .5}" y="${Y(S.monthly)}" width="${w - 1}" height="${ih * S.monthly / ymax}" rx="2"/>`;
    if (x.n === tkSel) s += `<rect class="selbox" x="${x0 - 2}" y="${pad.t - 4}" width="${w + 4}" height="${ih + 8}" rx="4"/>`;
    if (x.n === 1 || x.n % (S.N > 24 ? 6 : 3) === 0 || x.n === S.N) s += `<text class="ax" x="${x0 + w / 2}" y="${H - 7}" text-anchor="middle">${x.n}</text>`;
    s += `<rect x="${rtl ? W - (pad.l + bw * (i + 1)) : pad.l + bw * i}" y="0" width="${bw}" height="${H}" fill="transparent" style="cursor:pointer" data-m="${x.n}" ${tip}/>`; });
  box.innerHTML = s + "</svg>";
}
// deficiency by item and month: one hue, darker = larger shortfall
function tkHeat(c, S) {
  const cols = `minmax(7rem,12rem) repeat(${S.N},minmax(0,1fr))`;
  let h = `<div class="tk-hrow hd" style="grid-template-columns:${cols}"><span></span>` + S.list.map(x => `<span class="${x.n === tkSel ? "sel" : ""}">${x.n === 1 || x.n % (S.N > 24 ? 6 : 3) === 0 ? x.n : ""}</span>`).join("") + "</div>";
  c.items.forEach((it, i) => { h += `<div class="tk-hrow" style="grid-template-columns:${cols}"><span class="l">${esc(it.ar)}</span>` + S.list.map(x => { const r = x.rows[i];
    if (!x.iv) return `<button type="button" class="tk-cell none ${x.n === tkSel ? "sel" : ""}" data-m="${x.n}" aria-label="${x.n}"></button>`;
    const def = 1 - r.ratio, lv = def <= 0.0005 ? 0 : def < 0.02 ? 1 : def < 0.05 ? 2 : def < 0.1 ? 3 : def < 0.2 ? 4 : 5;
    return `<button type="button" class="tk-cell h${lv} ${x.n === tkSel ? "sel" : ""}" data-m="${x.n}" ${tipAttr(it.ar, [[`مستخلص رقم ${x.n}`, ""], [pct1(r.ratio), "نسبة الإنجاز"], [fmt2(r.pen) + " ر.س", "قيمة الغرامات"]])}></button>`; }).join("") + "</div>"; });
  $("tk-c3").innerHTML = h + `<div class="tk-hleg"><span>نسبة القصور:</span><i class="tk-cell h0"></i><span>لا يوجد</span><i class="tk-cell h1"></i><span>أقل من 2%</span><i class="tk-cell h2"></i><span>2 إلى 5%</span><i class="tk-cell h3"></i><span>5 إلى 10%</span><i class="tk-cell h4"></i><span>10 إلى 20%</span><i class="tk-cell h5"></i><span>20% فأكثر</span><i class="tk-cell none"></i><span>لم يراجع</span></div>`;
}
// cumulative: contract plan against certified payments
function tkCum(c, S) {
  const box = $("tk-c4"), W = Math.max(300, box.clientWidth || 640), H = 220, rtl = (document.querySelector(".app") || {}).dir !== "ltr";
  const pad = { s: 58, e: 16, t: 14, b: 24 }, iw = W - pad.s - pad.e, ih = H - pad.t - pad.b, ticks = niceTicks(Math.max(S.total, 1), 4), ymax = ticks[ticks.length - 1];
  const X = n => { const x = pad.s + iw * n / S.N; return rtl ? W - x : x; }, Y = v => pad.t + ih - ih * v / ymax;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="direction:ltr" role="img" aria-label="${esc("التراكمي: المخطط والمصروف")}">`;
  ticks.forEach(v => { s += `<line class="grid" x1="${rtl ? pad.e : pad.s}" x2="${rtl ? W - pad.s : W - pad.e}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${rtl ? W - pad.s + 6 : pad.s - 6}" y="${Y(v) + 4}" text-anchor="${rtl ? "start" : "end"}">${esc(fmtC(v))}</text>`; });
  for (let n = 0; n <= S.N; n += (S.N > 24 ? 6 : 3)) s += `<text class="ax" x="${X(n)}" y="${H - 7}" text-anchor="middle">${n}</text>`;
  s += `<polyline class="ln2" points="${X(0)},${Y(0)} ${X(S.N)},${Y(S.total)}" style="stroke:${PART_COL[1]}"/>`;
  let cum = 0, last = 0; const pts = [`${X(0)},${Y(0)}`];
  S.list.forEach(x => { if (!x.iv) return; cum += x.net; last = x.n; pts.push(`${X(x.n).toFixed(1)},${Y(cum).toFixed(1)}`); });
  if (last) s += `<polyline class="ln" points="${pts.join(" ")}" style="stroke:${PART_COL[0]}"/><circle r="5" cx="${X(last)}" cy="${Y(cum)}" fill="${PART_COL[0]}" stroke="var(--panel-solid)" stroke-width="2"/>
    <text class="lbl" x="${X(last) + (rtl ? -10 : 10)}" y="${Y(cum) + 16}" text-anchor="${rtl ? "end" : "start"}">${esc(fmtC(cum))}</text>`;
  box.innerHTML = s + "</svg>";
  $("tk-c4-leg").innerHTML = `<span><i style="background:${PART_COL[1]}"></i>المخطط حسب العقد</span><span><i style="background:${PART_COL[0]}"></i>صافي المستخلصات المراجعة</span>`;
  $("tk-c2-leg").innerHTML = `<span><i style="background:${PART_COL[0]}"></i>الصافي المستحق</span><span><i style="background:${PART_COL[4]}"></i>الغرامات</span><span><i class="ghost"></i>لم يراجع</span>`;
}

// Excel: the certificate in the contract's layout, its data sheet, and the register of all certificates
function trkReport() {
  const c = tkCur(), S = tkAll(c), X = S.list[tkSel - 1], per = tkPeriod(c, tkSel), no = String(tkSel).padStart(2, "0"), r2 = v => Math.round(v * 100) / 100;
  const s1 = sheetBuilder("بنود المستخلص", [6, 40, 58, 20, 18, 24]);
  s1.full("اسم المشروع: " + (c.name || ""), "title", 28);
  s1.full(`مستخلص رقم (${no}) للفترة من ${dmy(per[0])} إلى ${dmy(per[1])}` + (c.party ? `، المقاول: ${c.party}` : "") + `، الحالة: ${X.ok ? "معتمد" : X.iv ? "قيد المراجعة" : "لم تبدأ المراجعة"}`, "subtitle", 30);
  s1.blank();
  const kv = (l, v, st) => s1.add([[null, "lbl_b"], [l, "lbl_b"], [v, st || "txt"], [null, "txt"], [null, "txt"], [null, "txt"]]);
  kv(`قيمة العقد (${S.N} شهرا)`, r2(S.total), "num2"); kv("المستخلص الشهري", r2(S.monthly), "num2"); kv("تاريخ بدء العقد", dmy(c.start)); kv("تاريخ انتهاء العقد", dmy(S.end));
  s1.blank();
  s1.full("بنود المستخلص طبقا للعقد", "section", 22);
  s1.add([["م", "hdr"], ["البند", "hdr"], ["معامل الإنجاز للمستخلصات الشهرية", "hdr"], ["التكلفة الشهرية", "hdr"], ["قيمة الغرامات", "hdr"], ["التكلفة الشهرية بعد تطبيق الغرامات", "hdr"]], 34);
  X.rows.forEach((r, i) => s1.add([[r.it.no || String(i + 1), "txt_c"], [r.it.ar, "lbl"], [r.it.m ? `(1 − (${r.it.m} الفعلي ÷ ${r.it.m} بحسب الخطة)) × قيمة البند` : "(1 − (الفعلي ÷ المخطط)) × قيمة البند", "txt"], [r2(r.val), "num2"], [r2(r.pen), "num2"], [r2(r.net), "num2"]], 30));
  s1.add([[null, "lbl_b"], ["المجموع", "lbl_b"], [null, "lbl_b"], [r2(X.val), "num2_b"], [r2(X.pen), "num2_b"], [r2(X.net), "num2_b"]]);
  s1.add([[null, "lbl_tot"], ["الإجمالي النهائي", "lbl_tot"], [null, "lbl_tot"], [null, "num2_tot"], [null, "num2_tot"], [r2(X.net), "num2_tot"]], 22);
  if (X.iv && X.iv.note) { s1.blank(); s1.full("ملاحظات: " + X.iv.note, "note", 30); }
  const s2 = sheetBuilder("تعبئة بيانات الجدول", [6, 48, 14, 14, 16, 16, 20, 20]);
  s2.full(`بيانات مستخلص رقم (${no}). الفعلي يعبأ شهريا، والمخطط من الخطة المعتمدة ولا يغير إلا بموافقة صاحب العمل`, "subtitle", 30);
  s2.add([["م", "hdr"], ["اسم البند", "hdr"], ["المخطط", "hdr"], ["الفعلي", "hdr"], ["ناتج القسمة", "hdr"], ["ناتج (1 − القسمة)", "hdr"], ["قيمة البند", "hdr"], ["الغرامة", "hdr"]], 28);
  X.rows.forEach((r, i) => { s2.add([[r.it.no || String(i + 1), "txt_c"], [r.it.ar + (r.it.m ? `، ${r.it.m}` : ""), "lbl_b"], [r.plan, "num_b"], [r.act, "num_b"], [r.ratio, "pct1"], [1 - r.ratio, "pct1"], [r2(r.val), "num2_b"], [r2(r.pen), "num2_b"]]);
    (r.deps || []).forEach(x => s2.add([[null, "lbl"], [x.ar, "lbl"], [x.plan, "num"], [x.act, "num"], [x.ratio, "pct1"], [1 - x.ratio, "pct1"], [r2(x.val), "num2"], [r2(x.pen), "num2"]])); });
  const s3 = sheetBuilder("سجل المستخلصات", [8, 26, 20, 18, 20, 14, 16, 22, 22]);
  s3.full("سجل مستخلصات العقد: " + (c.name || ""), "title", 28);
  s3.full(`المدة ${dmy(c.start)} إلى ${dmy(S.end)}، قيمة العقد ${fmt2(S.total)} ر.س، المصروف المعتمد ${fmt2(S.paid)} ر.س، إجمالي الغرامات ${fmt2(S.pen)} ر.س`, "subtitle", 30);
  s3.add([["رقم", "hdr"], ["الفترة", "hdr"], ["التكلفة الشهرية", "hdr"], ["قيمة الغرامات", "hdr"], ["الصافي المستحق", "hdr"], ["نسبة الإنجاز", "hdr"], ["الحالة", "hdr"], ["التراكمي", "hdr"], ["المتبقي من العقد", "hdr"]], 28);
  let cum = 0;
  S.list.forEach(x => { const pr = tkPeriod(c, x.n); if (x.iv) cum += x.net;
    s3.add([[x.n, "int"], [`${dmy(pr[0])} إلى ${dmy(pr[1])}`, "txt_c"], [r2(x.val), "num2"], [x.iv ? r2(x.pen) : null, "num2"], [x.iv ? r2(x.net) : null, "num2"], [x.iv ? x.ratio : null, "pct1"], [x.ok ? "معتمد" : x.iv ? "قيد المراجعة" : "لم يراجع", "txt_c"], [x.iv ? r2(cum) : null, "num2"], [x.iv ? r2(S.total - cum) : null, "num2"]]); });
  const sheets = [s1, s2, s3], LR = X.rows.filter(r => r.list);
  if (LR.length) {
    const s4 = sheetBuilder("تفصيل قوائم الخطة", [8, 60, 16, 18, 16, 16]);
    s4.full(`تفصيل قوائم الخطة لمستخلص رقم (${no})`, "title", 28);
    LR.forEach(r => { const sum = r.it.lt === "sum"; s4.blank();
      s4.full(`${r.it.no || ""} ${r.it.ar}: ${sum ? "المنفذ" : "المتوفر"} ${fmt(r.act)} من أصل ${fmt(r.plan)} (${pct1(r.ratio)})`, "section", 22);
      if (sum) { s4.add([["م", "hdr"], ["الموقع", "hdr"], ["المخطط", "hdr"], ["المنفذ", "hdr"], ["نسبة الإنجاز", "hdr"], [null, "hdr"]], 24);
        r.list.forEach(x => s4.add([[x.i + 1, "int"], [x.ar, "lbl"], [x.q, "num"], [x.act, "num"], [x.q > 0 ? Math.min(1, x.act / x.q) : 1, "pct1"], [null, "txt"]])); }
      else { const ms = r.list.filter(x => x.act < 1);
        if (!ms.length) { s4.full("جميع الأصناف متوفرة", "note", 20); return; }
        s4.add([["م", "hdr"], ["الصنف غير المتوفر", "hdr"], ["رقم الصنف", "hdr"], ["الاستهلاك الشهري المخطط", "hdr"], [null, "hdr"], [null, "hdr"]], 24);
        ms.forEach(x => s4.add([[x.i + 1, "int"], [x.ar, "lbl"], [x.c, "txt_c"], [x.q, "num"], [null, "txt"], [null, "txt"]])); } });
    sheets.push(s4);
  }
  return { filename: `مستخلص ${no} - ${c.name || "عقد تشغيل"} - ${todayISO()}.xlsx`, title: `مستخلص رقم ${no}`, sheets };
}

(() => {
  const pt = $("p-trk"); if (!pt) return;
  const inv = (c, n) => { if (!c.inv) c.inv = {}; if (!c.inv[n]) c.inv[n] = { a: {}, p: {}, d: {}, l: {}, ok: false, note: "" }; const v = c.inv[n]; ["a", "p", "d", "l"].forEach(k => { if (!v[k] || typeof v[k] !== "object") v[k] = {}; }); return v; };
  const commit = () => { tkSave(); renderTrk(); };
  pt.addEventListener("change", ev => {
    const el = ev.target, f = el.dataset && el.dataset.f, k = el.dataset && el.dataset.k, c = tkCur(); if (!c) return;
    if (el.id === "tk-contract") { T.cur = el.value; tkSel = 1; tkPlan = false; return commit(); }
    if (el.id === "tk-name") { c.name = el.value.slice(0, 200); return commit(); }
    if (el.id === "tk-party") { c.party = el.value.slice(0, 200); return commit(); }
    if (el.id === "tk-start") { if (isoParts(el.value)) { c.start = el.value; commit(); } return; }
    if (el.id === "tk-months") { const v = Math.round(+el.value); if (v >= 1 && v <= 240) { c.months = v; commit(); } return; }
    if (el.id === "tk-over") { c.over = el.checked; return commit(); }
    if (el.id === "tk-note") { inv(c, tkSel).note = el.value.slice(0, 500); return commit(); }
    if (!f) return;
    const num = el.value === "" ? null : Math.max(0, Number(el.value) || 0);
    if (f === "lm") { tkMiss[k] = el.checked; return renderTrk(); }
    if (f === "lc" || f === "ls") { const v = inv(c, tkSel); if (v.ok) return; const [ik, ix] = k.split(":"), m = v.l[ik] || (v.l[ik] = {});
      if (f === "lc") { if (el.checked) delete m[ix]; else m[ix] = 0; }
      else { const it = c.items.find(x => x.k === ik), q = it && it.list[+ix] ? Number(it.list[+ix].q) : null; if (num == null || num === q) delete m[ix]; else m[ix] = num; }
      if (!Object.keys(m).length) delete v.l[ik]; return commit(); }
    if (f === "a" || f === "p" || f === "d") { const v = inv(c, tkSel); if (v.ok) return; if (num == null) delete v[f][k]; else v[f][k] = num; return commit(); }
    if (f === "iar") { c.items[+k].ar = el.value.slice(0, 160); return commit(); }
    if (f === "ival") { c.items[+k].val = num || 0; return commit(); }
    if (f === "iplan") { c.items[+k].plan = num || 0; return commit(); }
    if (f === "dplan") { const [i, di] = k.split(".").map(Number); c.items[i].deps[di].plan = num || 0; return commit(); }
  });
  pt.addEventListener("click", ev => {
    const m = ev.target.closest && ev.target.closest("[data-m]"); if (m && pt.contains(m)) { tkSel = +m.dataset.m; hideTip(); return renderTrk(); }
    const b = ev.target.closest && ev.target.closest("button"); if (!b || !pt.contains(b)) return;
    const c = tkCur();
    if (b.id === "tk-new" || b.id === "tk-new2") return tkNew();
    if (!c) return;
    if (b.id === "tk-del") { if (!confirm("حذف هذا العقد وكل مستخلصاته؟ لا يمكن التراجع.")) return; T.contracts = T.contracts.filter(x => x.id !== c.id); T.cur = T.contracts[0] ? T.contracts[0].id : null; tkSel = 1; return commit(); }
    if (b.id === "tk-plan") { tkPlan = !tkPlan; return renderTrk(); }
    if (b.id === "tk-additem") { c.items.push({ k: "x" + Date.now().toString(36), no: String(c.items.length + 1), ar: "بند جديد", val: 0, unit: "", plan: 0, m: "" }); return commit(); }
    if (b.id === "tk-approve") { const v = inv(c, tkSel); v.ok = !v.ok; if (v.ok) { v.at = todayISO(); tkPlan = false; } return commit(); }
    if (b.id === "tk-clear") { if (c.inv && c.inv[tkSel] && !c.inv[tkSel].ok) { delete c.inv[tkSel]; commit(); } return; }
    if (b.id === "tk-prev") { tkSel = Math.max(1, tkSel - 1); return renderTrk(); }
    if (b.id === "tk-next") { tkSel = tkSel + 1; return renderTrk(); }
    if (b.id === "tk-export") { exportMaker = trkReport; $("btn-export").click(); exportMaker = null; return; }
    if (b.id === "tk-print") { document.body.classList.add("print-boq"); window.print(); setTimeout(() => document.body.classList.remove("print-boq"), 500); return; }
    if (b.dataset.act === "deps") { tkOpen = !tkOpen; return renderTrk(); }
    if (b.dataset.act === "list") { tkOpenL[b.dataset.k] = !tkOpenL[b.dataset.k]; return renderTrk(); }
    if (b.dataset.act === "lall") { const v = inv(c, tkSel); if (v.ok) return; delete v.l[b.dataset.k]; return commit(); }
    if (b.dataset.act === "idel") { const i = +b.dataset.i, it = c.items[i]; if (!it || !confirm("حذف هذا البند من خطة العقد؟")) return; c.items.splice(i, 1); return commit(); }
  });
  pt.addEventListener("input", ev => { const el = ev.target; if (!el.classList || !el.classList.contains("tk-lq")) return;
    const q = el.value.trim().toLowerCase(), tr0 = el.closest("tr"); let tr1 = tr0 && tr0.nextElementSibling;
    while (tr1 && tr1.classList.contains("tk-li")) { tr1.hidden = !!q && !tr1.dataset.s.includes(q); tr1 = tr1.nextElementSibling; } });
  const tipOf = el => { try { return JSON.parse(el.getAttribute("data-tip")); } catch (e) { return null; } };
  pt.addEventListener("pointermove", ev => { const el = ev.target.closest && ev.target.closest("[data-tip]"); if (!el) return hideTip(); const d = tipOf(el); if (d) showTip(d, ev.clientX, ev.clientY); });
  pt.addEventListener("pointerleave", hideTip);
  pt.addEventListener("focusin", ev => { const el = ev.target.closest && ev.target.closest("[data-tip]"); if (el) { const r = el.getBoundingClientRect(), d = tipOf(el); if (d) showTip(d, r.left + r.width / 2, r.bottom + 4); } });
  pt.addEventListener("focusout", hideTip);
  let rw = 0; if (window.ResizeObserver) new ResizeObserver(() => { const w = pt.clientWidth; if (w && Math.abs(w - rw) > 4) { rw = w; renderTrk(); } }).observe(pt);
})();

// Excel: the operation cost sheet
function opsSheet(R) {
  const O = R.ops && R.ops.on ? R.ops : null; if (!O) return null;
  const L = O.cur, y = O.years, r = Math.round, sh = sheetBuilder("تكلفة التشغيل", [46, 18, 20, 20, 22]);
  const line = (lab, f, m, ls, ns, h) => sh.add([[lab, ls], [f, f == null ? ns : "pct"], [r(m), ns], [r(m * 12), ns], [r(m * 12 * y), ns]], h);
  sh.full(`تكلفة تشغيل المستشفى، ${R.t.ar}، ${fmt(R.n)} ${R.t.unit}`, "title", 28);
  sh.full(`${R.C.full}، ${opsName(O)} لمدة ${yrsTxt(y)}، المبالغ بالريال السعودي`, "subtitle", 30);
  sh.blank();
  sh.add([["البند", "hdr"], ["نسبة المستوى", "hdr"], ["شهريا (ر.س)", "hdr"], ["سنويا (ر.س)", "hdr"], [`لمدة ${yrsTxt(y)} (ر.س)`, "hdr"]], 26);
  L.items.forEach(it => line(it.ar, it.f, it.m, "lbl", "num"));
  line("الإجمالي قبل التعديل", null, L.m, "lbl_b", "num_b");
  if (O.adj) line("تعديل التكلفة" + (O.why ? `، ${O.why}` : ""), O.adj, L.adjV / 12, "lbl", "num");
  if (L.escV > 0.5) line("التصعيد حتى سنة بدء التشغيل", null, L.escV / 12, "lbl", "num");
  line("تكلفة التشغيل (ر.س)", null, L.annual / 12, "lbl_tot", "num_tot", 22);
  line("تكلفة تشغيل السرير الواحد (ر.س)", null, L.perBed / 12, "lbl", "num");
  sh.blank();
  sh.full("المقارنة بين مستويات التشغيل", "section", 22);
  sh.add([["المستوى", "hdr"], ["النسبة من التشغيل الكامل", "hdr"], ["شهريا (ر.س)", "hdr"], ["سنويا (ر.س)", "hdr"], [`لمدة ${yrsTxt(y)} (ر.س)`, "hdr"]], 26);
  [1, 2, 3].forEach(j => { const x = O.lvls[j], b = j === O.lv;
    sh.add([[OPS_LVN[j], b ? "lbl_b" : "lbl"], [O.lvls[3].annual > 0 ? x.annual / O.lvls[3].annual : 0, "pct"], [r(x.annual / 12), b ? "num_b" : "num"], [r(x.annual), b ? "num_b" : "num"], [r(x.total), b ? "num_b" : "num"]]); });
  sh.blank();
  sh.full("تقاس تكلفة التشغيل بعدد الأسرة على تكلفة تشغيل فعلية لمستشفى مرجعي يعمل بتشغيل كامل. نسب المستويين المتوسط والحالي تقديرية، ويعالج اختلاف المستشفى عن المرجع بنسبة التعديل مع ذكر السبب.", "note", 34);
  return sh;
}

/* ---------------- calculator render ---------------- */
const ROWS = [
  ["أعمال المبنى (إنشائي ومعماري وكهروميكانيكي)", "b"],
  ["أعمال الموقع والبنية التحتية الخارجية", "x"],
  ["الأجهزة الطبية القياسية", "e"],
  ["أجهزة كبرى إضافية", "ad"],
  ["التأثيث وتقنية المعلومات (FF&E)", "ff"],
  ["التصميم والإشراف", "s"],
  ["الاحتياطي", "c"],
  ["الإجمالي بأسعار سنة الأساس", "base", "subtotal"],
  ["التصعيد حتى سنة التنفيذ", "escv"],
  ["الإجمالي التقديري (ر.س)", "total", "total"],
  ["سعر الوحدة (ر.س)", "perUnit", "total"],
  ["ما يعادل بالدولار", "usd"],
  ["النسبة من البناء الجديد", "ratio", "pct"]
];
let lastR = null;
const EQ_SCOPES = ["فرش وتجهيز كامل جديد", "استكمال تجهيز محدود", "استكمال تجهيز جزئي"];
const scopeNames = pk => (pk && !pk.w) ? EQ_SCOPES : A.scopes;
function renderCalc() {
  const R = computeProject(inp, A); lastR = R;
  if (!R.pk.w && inp.scope > 2) { inp.scope = 0; syncInputs(); }
  const k = inp.scope, col = R.cols[k], unit = R.t.unit, SC = scopeNames(R.pk), VC = R.cols.slice(0, SC.length);
  document.querySelectorAll("#in-scope .chip span").forEach((el, i) => { if (SC[i] && el.textContent !== SC[i]) el.textContent = SC[i]; });
  { const ch = $("in-scope").children; if (ch[4]) ch[4].style.display = R.pk.w ? "" : "none"; if (ch[3]) ch[3].style.display = R.pk.w ? "" : "none"; if (ch[2]) ch[2].style.gridColumn = R.pk.w ? "" : "1 / -1"; }
  $("cmp-title").textContent = R.pk.w ? "البناء الجديد وإعادة التأهيل بنفس نطاق العمل" : "مستويات الفرش والتجهيز بنفس نطاق العمل";
  $("unit-name").textContent = unit;
  $("units-label").textContent = isVeh(R.t) ? "عدد سيارات الإسعاف" : `عدد الوحدات (${unit})`;
  document.querySelectorAll("[data-noveh]").forEach(el => { el.hidden = isVeh(R.t); });
  const O = R.ops && R.ops.on ? R.ops : null, grand = col.grand, capOff = !!(O && O.only);
  opsUi(R);
  if (capOff) $("cmp-title").textContent = "تفصيل تكلفة التشغيل";
  $("cmp-hint").hidden = capOff;
  $("sum-desc").textContent = (capOff ? `${R.C.name}، ${R.t.ar}، ${fmt(R.n)} ${unit}` : `${R.C.name}، ${R.t.ar}، ${fmt(R.n)} ${unit}، ${SC[k]}، ${R.pk.name}، مستوى ${R.lvl.name}، تقدير ${CLS[R.cls].ar}، ${R.loc.name}`) +
    (O ? `، ${opsName(O)} لمدة ${yrsTxt(O.years)}` : "") + (inp.year > A.baseYear ? `، تنفيذ ${Number(inp.year)}` : "");
  $("k-total-label").textContent = O ? (capOff ? "إجمالي تكلفة التشغيل" : "الإجمالي شامل التشغيل") : "الإجمالي التقديري";
  countUp($("k-total"), calcPrev.t, grand); calcPrev.t = grand;
  const ku = O ? O.cur.annual : col.perUnit;
  $("k-unit-label").textContent = O ? "تكلفة التشغيل السنوية" : `سعر الوحدة (${unit})`;
  countUp($("k-unit"), calcPrev.u, ku); calcPrev.u = ku;
  countUp($("k-usd"), calcPrev.d, grand / A.fx); calcPrev.d = grand / A.fx;
  const RG = rangeOf(R);
  $("cls-note").textContent = R.cls === 1 ? "سعر المتر المربع وتكلفة التجهيز للوحدة، لمرحلة الاحتياج والجدوى."
    : R.cls === 2 ? "جداول كميات تفصيلية تشتق كمياتها من البرنامج الوظيفي، لمرحلة التصميم المبدئي."
    : R.pend ? `تفصيلي، في طريقه للنهائي: يحسب السعر والمدى بالمستوى التفصيلي حتى تتأكد 60% من القيمة بمصادرها. البنود المؤكدة ${Math.floor(R.conf * 100 + 1e-9)}% من القيمة.`
    : `جداول الكميات بعد إدخال الكميات من المخططات والأسعار من العروض. البنود المؤكدة ${Math.floor(R.conf * 100 + 1e-9)}% من القيمة، ويضيق المدى كلما زادت.`
  if (R.cls > 1 && !R.wk && R.pk.w) $("cls-note").textContent += " " + WK_PM;
  { const cr = capU(R.t) ? capRange(R.t) : null; if (cr && R.n > 0 && (R.n < cr[0] || R.n > cr[1])) $("cls-note").textContent += " السعة المدخلة خارج المدى النموذجي لهذا النوع، فتراجع كميات التجهيز مع البرنامج الوظيفي."; }
  if (R.pk.w && R.dcr != null) $("cls-note").textContent += ` احتياطي التصميم ${pct(R.dcr)} على الأعمال الإنشائية وفق GSA P120${R.eff === 3 ? "، ويقل حتى صفر كلما زادت البنود المؤكدة" : ""}.`;
  $("k-range").innerHTML = `المدى المتوقع للتقدير (${RG[2]}): ${numSpan(grand * RG[0])} إلى ${numSpan(grand * RG[1])} ر.س`;
  { const sc = document.querySelector(".rule-scale"); if (sc) { sc.querySelector(".lo").textContent = RG[3]; sc.querySelector(".hi").textContent = RG[4]; } }
  { const sm = typeof similarRefs === "function" && !capOff ? similarRefs(R) : [], kr = $("k-ref");
    kr.hidden = !sm.length; kr.innerHTML = sm.length ? `تنبيه: يوجد مشروع سابق مشابه، ${similarText(sm[0])}.` : ""; kr.title = kr.textContent; }
  $("k-ops").innerHTML = O ? (capOff ? "" : `منها الإنشاء والتجهيز ${numSpan(col.total)} ر.س، والتشغيل ${numSpan(O.cur.total)} ر.س. `) +
    `تشغيل السرير الواحد ${numSpan(O.cur.perBed)} ر.س سنويا` + (O.adj ? `، بعد تعديل التكلفة ${adjTxt(O.adj)}` : "") + "." : "";
  $("k-local").innerHTML = R.C.cur && R.C.fx > 0 ? `ما يعادل بالعملة المحلية: ${numSpan(col.local)} ${esc(R.C.cur)}`
    : (R.C.id === "SD" ? "ينصح بالتسعير في السودان بالريال أو الدولار لتقلب سعر صرف الجنيه السوداني." : "");
  $("sum-inc").innerHTML = [["الأعمال الإنشائية", R.pk.w && !capOff], ["الأجهزة الطبية", R.pk.e && !capOff], ["التأثيث وتقنية المعلومات", R.pk.f && !capOff]].concat(R.ops ? [["تشغيل المستشفى", !!O]] : [])
    .map(([l, on]) => `<span class="pill ${on ? "on" : "off"}">${on ? "يشمل" : "لا يشمل"} ${l}</span>`).join("");
  const warns = [];
  if (R.n <= 0) warns.push("أدخل عدد الوحدات لحساب التكلفة.");
  { const kS = Number(inp.scope) | 0, rw = kS && R.rh && R.rh[kS]; if (rw && rw.cs && rw.cs.x && !capOff) warns.push("تقييم حالة المبنى القائم يشير إلى أنه لا يصلح إلا بإعادة البناء أو النقل (X). قارن بتكلفة البناء الجديد قبل اعتماد التأهيل."); }
  if (R.pend && !capOff) warns.push("التقدير محسوب بالمستوى التفصيلي حتى تتأكد 60% من القيمة بمصادرها. ارفع قوالب الكميات والأسعار من شاشة المخرجات.");
  if (R.addTotal > 0 && !R.pk.e) warns.push("الأجهزة الكبرى الإضافية غير محتسبة لأن نطاق العمل لا يشمل التجهيز الطبي.");
  if (O && O.adj && !O.why) warns.push("اكتب سبب تعديل تكلفة التشغيل.");
  if (!R.pk.w && !R.pk.e && !R.pk.f) warns.push("نطاق العمل المختار لا يشمل أي بند. راجع إعدادات \"نطاق العمل\" في الافتراضات.");
  $("sum-warn").hidden = warns.length === 0;
  renderVal(R);
  $("sum-warn").textContent = warns.join(" ");

  // bars
  const max = Math.max(...VC.map(c => c.total), 1);
  $("bars").innerHTML = VC.map((c, i) =>
    `<div class="bar-row ${i === k ? "sel" : ""}" data-col="${i}" role="button" tabindex="0" aria-pressed="${i === k}">
      <span>${esc(SC[i])}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${(c.total / max * 100).toFixed(1)}%;display:block"></span></span>
      <span class="bar-val num">${fmt(c.total)}</span>
    </div>`).join("");

  // comparison table
  let h = `<thead><tr><th scope="col">البند</th>` + SC.map((s, i) =>
    `<th scope="col" class="colbtn ${i === k ? "sel" : ""}" data-col="${i}" tabindex="0" aria-pressed="${i === k}">${esc(s)}</th>`).join("") + `</tr></thead><tbody>`;
  ROWS.forEach(([lab, key, cls]) => {
    if (!R.pk.w && (key === "b" || key === "x" || key === "s")) return;
    if (O && (key === "ad" || key === "escv") && VC.every(c => !c[key])) return;   // keep the table short when operation rows are added
    const label = key === "total" && O ? "إجمالي الإنشاء والتجهيز (ر.س)" : key === "perUnit" ? `سعر الوحدة لكل ${unit} (ر.س)` : (key === "ratio" && !R.pk.w ? "النسبة من الفرش والتجهيز الكامل" : lab);
    h += `<tr class="${cls && cls !== "pct" ? cls : ""}"><td>${esc(label)}</td>` + VC.map((c, i) =>
      `<td class="n ${i === k ? "sel" : ""}">${cls === "pct" ? pct(c[key]) : fmt(c[key])}</td>`).join("") + `</tr>`;
  });
  if (O && !capOff) {
    const row = (lab, f, cls) => `<tr class="${cls || ""}"><td>${esc(lab)}</td>` + VC.map((c, i) => `<td class="n ${i === k ? "sel" : ""}">${fmt(f(c))}</td>`).join("") + `</tr>`;
    h += row("تكلفة التشغيل السنوية (ر.س)", () => O.cur.annual) + row(`تكلفة التشغيل لمدة ${yrsTxt(O.years)} (ر.س)`, c => c.op) + row("الإجمالي شامل التشغيل (ر.س)", c => c.grand, "total");
  }
  $("cmp").innerHTML = capOff ? opsTable(O) : h + "</tbody>";
  $("cmp").classList.toggle("ops-t", capOff);
  if (capOff) $("bars").innerHTML = "";
  document.querySelectorAll("#cmp [data-col], #bars [data-col]").forEach(el => {
    const pick = () => { inp.scope = +el.dataset.col; syncInputs(); changed(); };
    el.addEventListener("click", pick);
    el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
  });

  // params
  const yes = v => v ? "نعم" : "لا";
  const P = [
    ["وحدة التسعير", R.t.unit],
    ["الدولة", R.C.name],
    ["المساحة القياسية لكل وحدة (م²)", fmt(R.gfaC)],
    ["المساحة المعتمدة في الحساب (م²)", fmt(R.area)],
    ["معامل نوع المنشأة", R.t.cf.toFixed(2)],
    ["سعر البناء (ر.س / م²)", fmt(R.rate)],
    ["معامل الأجهزة الطبية (المستوى)", R.lvl.eq.toFixed(2)],
    ["معامل الأجهزة الطبية (الدولة)", R.C.eq.toFixed(2)],
    ["معامل المساحات (الدولة)", R.C.area.toFixed(2)],
    R.bq ? ["تكلفة التجهيز من جدول الكميات (ر.س)", fmt(R.bq.e + R.bq.f)] : ["الأجهزة الطبية القياسية لكل وحدة (ر.س)", fmt(R.t.eq)],
    R.bq ? ["عدد بنود جدول الكميات", fmt(R.bq.r.lines.filter(l => !l.off && l.q > 0).length)] : ["أساس تسعير التجهيز", "سعر الوحدة"],
    ["معامل الموقع", R.loc.f.toFixed(2)],
    ["معامل التصعيد", R.escF.toFixed(3)],
    ...(R.IX && R.IX.on ? [["مؤشر تكاليف البناء (من سنة الأساس)", `${R.IX.cci.toFixed(3)}، آخر نشرة ${R.IX.X.cci.now.m}`], ["مؤشر أسعار الأجهزة الطبية (من سنة الأساس)", `${R.IX.med.toFixed(3)}، آخر نشرة ${R.IX.X.med.now.m}`]] : []),
    ["تكلفة المبنى الجديد المرجعية (ر.س)", fmt(R.Bn)],
    ["يشمل الأعمال الإنشائية / الأجهزة / التأثيث", `${yes(R.pk.w)} / ${yes(R.pk.e)} / ${yes(R.pk.f)}`],
    ["قيمة الأجهزة الكبرى الإضافية (ر.س)", fmt(R.addTotal)]
  ];
  if (O) P.push(["مستوى التشغيل", opsName(O)], ["مدة التشغيل", yrsTxt(O.years)], ["تكلفة تشغيل السرير شهريا (ر.س)", fmt(O.cur.perBed / 12)],
    ["تعديل تكلفة التشغيل", (O.adj ? adjTxt(O.adj) : "0%") + (O.why ? "، " + O.why : "")]);
  $("params").innerHTML = P.map(([a, b]) => `<dt>${esc(a)}</dt><dd class="num">${esc(b)}</dd>`).join("");
  $("copy-status").textContent = "";
  renderDash();
  renderBoq();
  renderWorks();
  renderOut();
  renderOpx();
}

/* ---------------- bill of quantities (جدول الكميات) ---------------- */
const BQ = window.HFCE_BOQ;
const bqEN = () => { const a = document.querySelector(".app"); return !!(a && a.getAttribute("dir") === "ltr"); };
const bqName = l => (bqEN() && l.en ? l.en : l.ar);
let bqFilter = { q: "", cat: "", ed: false, rv: "" };
const BQ_CG = { med: ["الأجهزة الطبية", l => l.cat === "me" || l.cat === "mm"], mf: ["الأثاث الطبي", l => l.cat === "mf"], gen: ["الأثاث العام وتقنية المعلومات", l => BQ.CATS[l.cat].grp === "f"] };
function bqOv() {
  const t = A.types[inp.type];
  if (!inp.boq || inp.boq.t !== t.en) inp.boq = { t: t.en, drv: {}, q: {}, p: {}, off: [], add: [] };
  ["drv", "q", "p"].forEach(k => { if (!inp.boq[k] || typeof inp.boq[k] !== "object") inp.boq[k] = {}; });
  ["off", "add"].forEach(k => { if (!Array.isArray(inp.boq[k])) inp.boq[k] = []; });
  return inp.boq;
}
function bqEdited() {
  const o = inp.boq; if (!o || o.t !== A.types[inp.type].en) return 0;
  return Object.keys(o.drv || {}).length + Object.keys(o.q || {}).length + Object.keys(o.p || {}).length + (o.off || []).length + (o.add || []).length;
}
function bqCommit() { save(KEY_I, inp); changed(); renderBoq(); }

function renderBoq() {
  const pb = $("p-boq"); if (!pb || pb.hidden) return;
  const act = document.activeElement, keep = act && act.dataset && act.dataset.k ? [act.dataset.k, act.dataset.f] : null;
  clsBars();
  const R = detR(), t = R.t, bq = R.bq, EN = bqEN();
  $("bq-none").hidden = !!bq; ["bq-kpis", "bq-nav", "bq-basis", "bq-drv-box", "bq-tools", "bq-card"].forEach(id => { $(id).hidden = !bq; });
  if (!bq) { pb.classList.remove("rv-on"); $("bq-rv").hidden = true; }
  $("bq-desc").textContent = `${t.ar}، ${fmt(R.n)} ${t.unit}، ${R.C.name}، مستوى ${R.lvl.name}`;
  if (!bq) { $("bq-none-type").textContent = t.ar; return; }
  const L = bq.r.lines, sum = f => L.filter(f).reduce((s, l) => s + l.tot, 0), grp = g => sum(l => BQ.CATS[l.cat].grp === g);
  const med = sum(l => l.cat === "me" || l.cat === "mm"), mfur = sum(l => l.cat === "mf"), gen = grp("f"), all = bq.e + bq.f;
  const old = R.oldE + R.oldF, dv = old > 0 ? all / old - 1 : 0, active = L.filter(l => !l.off && l.q > 0).length;
  const tile = (lab, v, sub, cls) => `<div class="card d-tile ${cls || ""}"><div class="lab">${esc(lab)}</div><div class="val"><span class="num">${esc(v)}</span><small>ر.س</small></div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
  $("bq-kpis").innerHTML =
    tile("إجمالي التجهيزات", fmt(all), `${numSpan(active)} بندا، ${numSpan(R.n > 0 ? all / R.n : 0)} ر.س لكل ${esc(t.unit)}`, "hero") +
    rvTile("الأجهزة الطبية", fmt(med), `${pct(all ? med / all : 0)} من التجهيزات`, "c:med", bqFilter.rv === "c:med") +
    rvTile("الأثاث الطبي", fmt(mfur), `${pct(all ? mfur / all : 0)} من التجهيزات`, "c:mf", bqFilter.rv === "c:mf") +
    rvTile("الأثاث العام وتقنية المعلومات", fmt(gen), `${pct(all ? gen / all : 0)} من التجهيزات`, "c:gen", bqFilter.rv === "c:gen") +
    tile("طريقة سعر الوحدة السابقة", fmt(old), `${dv >= 0 ? "جدول الكميات أعلى بنسبة" : "جدول الكميات أقل بنسبة"} ${pct(Math.abs(dv))}`);
  const std = BQ.STD[R.C.id] || BQ.STD.YE;
  $("bq-basis").innerHTML = EN ? `Quantities follow: ${esc(std[2])}. Prices include supply, installation, commissioning and training at ${A.baseYear} prices, ` +
    `multiplied by the level factor ${R.lvl.eq.toFixed(2)} and the country factor ${(std[1] || 1).toFixed(2)}. ` +
    `The estimate adds to this schedule an equipment contingency of ${pct(A.scope.cont[0])} and escalation to the execution year, and the scope-of-work factor in rehabilitation projects. Major add-on equipment in the calculator is counted on top of this schedule. The prices are estimates, to be confirmed by suppliers.` :
    `مرجع الكميات: ${esc(std[0])}. الأسعار شاملة التوريد والتركيب والتشغيل والتدريب بأسعار ${A.baseYear}، ` +
    `مضروبة في معامل المستوى ${R.lvl.eq.toFixed(2)} ومعامل الدولة ${(std[1] || 1).toFixed(2)}. ` +
    `يضيف التقدير على هذا الجدول احتياطي التجهيز ${pct(A.scope.cont[0])} والتصعيد حتى سنة التنفيذ، ومعامل نطاق العمل في مشاريع التأهيل. الأجهزة الكبرى الإضافية في الحاسبة تحتسب فوق هذا الجدول. الأسعار تقدير وتؤكد بعروض الموردين.`;

  // planning inputs
  const ov = inp.boq && inp.boq.t === t.en ? inp.boq : {}, drvOv = ov.drv || {};
  const shown = Object.keys(BQ.DRV).filter(k => (Number(bq.r.base[k]) || 0) > 0 || drvOv[k] != null);
  $("bq-drv").innerHTML = shown.map(k => {
    const ed = drvOv[k] != null, v = bq.r.drv[k], note = !EN && BQ.NOTE[k] ? BQ.NOTE[k] : "";
    return `<label class="field bq-d ${ed ? "ed" : ""}"><span>${esc(EN ? BQ.DRV[k][1] : BQ.DRV[k][0])}</span>
      <span class="bq-d-in"><input type="number" min="0" step="1" inputmode="numeric" value="${esc(v)}" data-k="drv:${k}" data-f="drv">${ed ? `<button type="button" class="linkbtn" data-act="drvreset" data-key="${k}" title="القيمة القياسية ${bq.r.base[k]}">↺ ${bq.r.base[k]}</button>` : ""}</span>
      ${note ? `<small class="hint">${esc(note)}</small>` : ""}</label>`;
  }).join("");

  // departments strip and review
  const deps = BQ.ord.filter(dk => L.some(l => l.dep === dk) || (ov.add || []).some(a => a && a.dep === dk));
  const depT = dk => L.filter(l => l.dep === dk).reduce((s, l) => s + l.tot, 0), depName = dk => EN ? BQ.D[dk][1] : BQ.D[dk][0];
  if (bqFilter.rv && !(bqFilter.rv[0] === "c" ? BQ_CG[bqFilter.rv.slice(2)] : deps.includes(bqFilter.rv.slice(2)))) bqFilter.rv = "";
  const rv = bqFilter.rv, rk = rv.slice(2), mxD = Math.max(1, ...deps.map(depT));
  const inRv = l => !rv || (rv[0] === "c" ? BQ_CG[rk][1](l) : l.dep === rk), rvName = rv ? (rv[0] === "c" ? BQ_CG[rk][0] : depName(rk)) : "";
  pb.classList.toggle("rv-on", !!rv);
  $("bq-nav").innerHTML = deps.map(dk => { const v = depT(dk), n = L.filter(l => l.dep === dk && !l.off).length;
    return `<button type="button" class="wk-d" data-act="rvgo" data-rv="d:${dk}" aria-pressed="${rv === "d:" + dk}" title="${EN ? "Review the lines of " + esc(BQ.D[dk][1]) : "مراجعة بنود " + esc(BQ.D[dk][0])}">
    <span class="nm">${esc(depName(dk))}</span><span class="am num">${fmt(v)}</span><span class="br"><i style="width:${(v / mxD * 100).toFixed(1)}%"></i></span>
    <span class="sh">${pct(all ? v / all : 0)}، ${numSpan(n)} بندا</span></button>`; }).join("");
  if (rv) {
    const rl = L.filter(inRv), rt = rl.reduce((s, l) => s + l.tot, 0), edN = rl.filter(l => l.edited || l.added || l.off).length, actN = rl.filter(l => !l.off && l.q > 0).length;
    const nd = new Set(rl.map(l => l.dep)).size, list = rv[0] === "c" ? Object.keys(BQ_CG).map(k => ({ k: "c:" + k, name: BQ_CG[k][0] })) : deps.map(dk => ({ k: "d:" + dk, name: depName(dk) }));
    $("bq-rv").innerHTML = rvBar(Object.assign({
      eb: rv[0] === "c" ? "مراجعة فئة" : "مراجعة قسم", name: rvName, all: "كل الأقسام", what: rv[0] === "c" ? "الفئة" : "القسم",
      info: `${numSpan(actN)} بندا` + (rv[0] === "c" ? ` في ${numSpan(nd)} ${nd > 10 ? "قسما" : "أقسام"}` : "") + (edN ? `، ${numSpan(edN)} تعديلا` : ""),
      stats: [[rv[0] === "c" ? "إجمالي الفئة (ر.س)" : "إجمالي القسم (ر.س)", `<span class="num">${fmt(rt)}</span>`], ["من التجهيزات", pct(all ? rt / all : 0)], [`لكل ${t.unit} (ر.س)`, `<span class="num">${fmt(R.n > 0 ? rt / R.n : 0)}</span>`]]
    }, rvNav(list, rv)));
  }
  $("bq-rv").hidden = !rv;

  // table
  const f = bqFilter, needle = f.q.trim().toLowerCase();
  const pass = l => inRv(l) && (!f.cat || l.cat === f.cat) && (!f.ed || l.edited || l.added || l.off) && (!needle || (l.ar + " " + l.en).toLowerCase().includes(needle));
  const catOpts = sel => Object.keys(BQ.CATS).map(c => `<option value="${c}" ${c === sel ? "selected" : ""}>${esc(EN ? BQ.CATS[c].en : BQ.CATS[c].ar)}</option>`).join("");
  let html = `<thead><tr><th class="n">م</th><th>البند</th><th>الفئة</th><th class="n">الكمية</th><th class="n">سعر الوحدة (ر.س)</th><th class="n">الإجمالي (ر.س)</th><th></th></tr></thead><tbody>`;
  let no = 0, shownN = 0;
  BQ.ord.forEach(dk => {
    const rows = L.filter(l => l.dep === dk);
    if (!rows.length && !(ov.add || []).some(a => a && a.dep === dk)) return;
    const vis = rows.filter(pass);
    const depTot = rows.reduce((s, l) => s + l.tot, 0);
    if (rv && rv[0] === "d" && dk !== rk) { no += rows.length; return; }
    if (!vis.length && (needle || f.cat || f.ed || rv)) { no += rows.length; return; }
    html += `<tr class="bq-dep"><td colspan="5"><b>${esc(EN ? BQ.D[dk][1] : BQ.D[dk][0])}</b> <span class="hint">${numSpan(rows.filter(l => !l.off).length)} بندا</span></td>
      <td class="n"><b>${fmt(depTot)}</b></td><td><button type="button" class="linkbtn" data-act="add" data-dep="${dk}">+ إضافة بند</button></td></tr>`;
    rows.forEach(l => {
      no++;
      if (!pass(l)) return;
      shownN++;
      const cls = (l.off ? "off " : "") + (l.edited ? "ed " : "") + (l.added ? "added" : "");
      if (l.added) {
        const i = +l.key.split(".")[1];
        html += `<tr class="${cls}"><td class="n">${no}</td><td><input type="text" class="bq-name" value="${esc(l.ar)}" placeholder="${esc("اسم البند")}" data-k="${l.key}" data-f="aar" aria-label="اسم البند"></td>
          <td><select data-k="${l.key}" data-f="acat" aria-label="الفئة">${catOpts(l.cat)}</select></td>
          <td class="n"><input type="number" min="0" step="1" value="${l.q}" data-k="${l.key}" data-f="aq" aria-label="الكمية"></td>
          <td class="n"><input type="number" min="0" step="any" value="${Math.round(l.up)}" data-k="${l.key}" data-f="ap" aria-label="سعر الوحدة"></td>
          <td class="n">${fmt(l.tot)}</td><td><button type="button" class="linkbtn danger" data-act="adel" data-i="${i}">حذف</button></td></tr>`;
      } else {
        html += `<tr class="${cls}"><td class="n">${no}</td><td>${esc(bqName(l))}${!EN ? `<span class="en">${esc(l.en)}</span>` : ""}</td>
          <td><span class="bq-cat c-${l.cat}">${esc(EN ? BQ.CATS[l.cat].en : BQ.CATS[l.cat].ar)}</span></td>
          <td class="n"><input type="number" min="0" step="1" value="${l.q}" data-k="${l.key}" data-f="q" aria-label="الكمية" ${l.off ? "disabled" : ""}>${l.q !== l.q0 ? `<small class="bq-was">${l.q0}</small>` : ""}</td>
          <td class="n"><input type="number" min="0" step="any" value="${Math.round(l.up)}" data-k="${l.key}" data-f="p" aria-label="سعر الوحدة" ${l.off ? "disabled" : ""}>${l.pOv != null ? `<small class="bq-was">${fmt(l.p0 * bq.pf)}</small>` : ""}</td>
          <td class="n">${fmt(l.tot)}</td>
          <td>${l.off ? `<button type="button" class="linkbtn" data-act="on" data-key="${l.key}">استعادة</button>`
            : `<button type="button" class="linkbtn danger" data-act="off" data-key="${l.key}">حذف</button>`}${l.edited ? ` <button type="button" class="linkbtn" data-act="undo" data-key="${l.key}" title="القيمة القياسية">↺</button>` : ""}</td></tr>`;
      }
    });
  });
  html += `</tbody><tfoot>` + (rv ? `<tr class="total"><td></td><td colspan="4">إجمالي ${esc(rvName)} (ر.س)</td><td class="n">${fmt(L.filter(inRv).reduce((s, l) => s + l.tot, 0))}</td><td></td></tr>` : "") +
    `<tr class="${rv ? "wk-all" : "total"}"><td></td><td colspan="4">إجمالي التجهيزات (ر.س)</td><td class="n">${fmt(all)}</td><td></td></tr></tfoot>`;
  $("bq-table").innerHTML = html;
  $("bq-count").textContent = `${shownN} / ${L.length} بندا` + (bqEdited() ? `، ${bqEdited()} تعديلا` : "");
  $("bq-cat").innerHTML = `<option value="">كل الفئات</option>` + catOpts(f.cat);
  $("bq-reset").disabled = !bqEdited();
  if (keep) { const el = pb.querySelector(`[data-k="${CSS.escape(keep[0])}"][data-f="${keep[1]}"]`); if (el) { el.focus(); if (el.select && el.type !== "text") try { el.select(); } catch (e) {} } }
}

(() => {
  const pb = $("p-boq"); if (!pb) return;
  pb.addEventListener("change", ev => {
    const el = ev.target, k = el.dataset && el.dataset.k, fld = el.dataset && el.dataset.f; if (!k || !fld) return;
    const o = bqOv(), v = el.type === "number" ? Math.max(0, Number(el.value) || 0) : el.value;
    const R = detR(), line = R.bq && R.bq.r.lines.find(l => l.key === k);
    if (fld === "drv") { const dk = k.slice(4); if (R.bq && Number(R.bq.r.base[dk]) === v) delete o.drv[dk]; else o.drv[dk] = Math.round(v); }
    else if (fld === "q" && line) { if (v === line.q0) delete o.q[k]; else o.q[k] = Math.round(v); }
    else if (fld === "p" && line) { if (Math.round(line.p0 * R.bq.pf) === Math.round(v)) delete o.p[k]; else o.p[k] = v; }
    else if (fld[0] === "a") { const i = +k.split(".")[1], a = o.add[i]; if (!a) return;
      if (fld === "aar") a.ar = String(v).slice(0, 160); if (fld === "acat") a.cat = v; if (fld === "aq") a.q = Math.round(v); if (fld === "ap") a.p = v; }
    bqCommit();
  });
  pb.addEventListener("click", ev => {
    const b = ev.target.closest && ev.target.closest("button[data-act]"); if (!b || !pb.contains(b)) return;
    if (b.dataset.act === "rvgo") { bqFilter.rv = bqFilter.rv === b.dataset.rv ? "" : b.dataset.rv; renderBoq(); rvScroll("p-boq"); return; }
    if (b.dataset.act === "rvall") { bqFilter.rv = ""; renderBoq(); rvScroll("p-boq"); return; }
    if (b.dataset.act === "rvprint") { $("bq-print").click(); return; }
    const o = bqOv(), key = b.dataset.key;
    switch (b.dataset.act) {
      case "off": if (!o.off.includes(key)) o.off.push(key); break;
      case "on": o.off = o.off.filter(x => x !== key); break;
      case "undo": delete o.q[key]; delete o.p[key]; break;
      case "drvreset": delete o.drv[key]; break;
      case "add": o.add.push({ dep: b.dataset.dep, ar: "", cat: "mm", q: 1, p: 0 }); bqCommit();
        { const el = pb.querySelector(`[data-k="add.${o.add.length - 1}"][data-f="aar"]`); if (el) el.focus(); } return;
      case "adel": o.add.splice(+b.dataset.i, 1); break;
      default: return;
    }
    bqCommit();
  });
  $("bq-search").addEventListener("input", e => { bqFilter.q = e.target.value; renderBoq(); });
  $("bq-cat").addEventListener("change", e => { bqFilter.cat = e.target.value; renderBoq(); });
  $("bq-edonly").addEventListener("change", e => { bqFilter.ed = e.target.checked; renderBoq(); });
  $("bq-reset").addEventListener("click", () => { inp.boq = null; bqCommit(); });
  $("bq-print").addEventListener("click", () => { document.body.classList.add("print-boq"); window.print(); setTimeout(() => document.body.classList.remove("print-boq"), 500); });
  $("bq-export").addEventListener("click", () => $("btn-export").click());
  $("bq-to-calc").addEventListener("click", () => showTab("calc"));
})();

/* ---------------- works bill of quantities (الأعمال الإنشائية) ---------------- */
const WK = window.HFCE_WORKS;
// reference projects: completed or awarded projects kept on the server (names visible to admins only)
let REFS = [];
const isAdmin = () => !!(window.__me && window.__me.role === "admin");
window.__loadRefs = async () => {
  try { const r = window.__rpc ? await window.__rpc("list_ref_projects") : []; REFS = Array.isArray(r) ? r : []; } catch (e) { REFS = []; }
  renderCalc(); renderWorks();
};
const refC = r => A.countries.find(c => c.id === r.country) || A.countries[0];
const refEsc = r => Math.pow(1 + A.esc, (A.works && A.works.baseYear || A.baseYear) - (Number(r.year) || A.baseYear));
const refLf = r => { const C = refC(r); return (C.locations[r.loc] || C.locations[0]).f || 1; };
const refName = (r, i) => r.name || `مشروع مرجعي ${i + 1}`;
// works cost per m2 at base year and main-city prices, for the regression
function refPts() { return REFS.filter(r => r.country === "YE" && Number(r.works) > 0 && Number(r.area) > 0).map(r => ({ area: Number(r.area), cost: Number(r.works), year: Number(r.year), f: refLf(r) })); }
// previous projects close to the current estimate: same country and type, size within 40%
function similarRefs(R) {
  const n = R.n, a = R.area;
  return REFS.map((r, i) => ({ r, i })).filter(({ r }) => r.country === R.C.id && r.type === R.t.en).map(o => {
    const u = Number(o.r.units) || 0, ra = Number(o.r.area) || 0;
    o.k = n > 0 && u > 0 ? u / n : (a > 0 && ra > 0 ? ra / a : 0); return o;
  }).filter(o => o.k >= 0.6 && o.k <= 1.67).sort((x, y) => Math.abs(Math.log(x.k)) - Math.abs(Math.log(y.k))).slice(0, 3).map(({ r, i }) => {
    const f = refEsc(r) / refLf(r) * (R.loc.f || 1), col = R.cols[inp.scope] || R.cols[0];
    const o = { r, name: refName(r, i) };
    if (Number(r.works) > 0 && R.wk && Number(r.area) > 0) { o.basis = "الأعمال الإنشائية لكل م²"; o.ref = Number(r.works) / Number(r.area) * f; o.mine = (col.b + col.x) / R.area; }
    else if (Number(r.total) > 0 && Number(r.units) > 0 && R.n > 0) { o.basis = `التكلفة الكلية لكل ${R.t.unit}`; o.ref = Number(r.total) / Number(r.units) * f; o.mine = col.base / R.n; }
    else if (Number(r.total) > 0 && Number(r.area) > 0) { o.basis = "التكلفة الكلية لكل م²"; o.ref = Number(r.total) / Number(r.area) * f; o.mine = col.base / R.area; }
    if (o.ref > 0) o.dv = o.mine / o.ref - 1;
    return o;
  }).filter(o => o.ref > 0);
}
// accuracy range measured on reference projects: from five projects with a works cost, the band P10-P90 of actual / model
let _rr = null, _rrKey = "";
function refRange() {
  const pts = REFS.filter(r => r.country === "YE" && Number(r.works) > 0 && Number(r.area) > 0 && A.types.some(t => t.en === r.type));
  if (pts.length < 5 || !worksOn(A, A.countries.find(c => c.id === "YE") || A.countries[0])) return null;
  const key = pts.map(r => r.id).join(",") + "|" + JSON.stringify(A.works.calib || {});
  if (key === _rrKey) return _rr;
  const YE = A.countries.find(c => c.id === "YE"), lr = [];
  pts.forEach(r => {
    const t = A.types.find(x => x.en === r.type), n = Number(r.units) || Math.max(1, Math.round(Number(r.area) / t.gfa));
    const w = WK.build(t, n, Number(r.area), Number(r.level) || 0, A, { geo: r.floors ? { floors: Number(r.floors) } : {} });
    const model = w.total * ((YE.locations[r.loc] || YE.locations[0]).f || 1), act = Number(r.works) * refEsc(r);
    if (model > 0) lr.push(Math.log(act / model));
  });
  const m = lr.reduce((a, b) => a + b, 0) / lr.length, sd = Math.sqrt(lr.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, lr.length - 1));
  const lo = Math.exp(m - 1.2816 * sd), hi = Math.exp(m + 1.2816 * sd), p = v => (v >= 1 ? "+" : "−") + Math.round(Math.abs(v - 1) * 100) + "%";
  _rrKey = key; _rr = [lo, hi, `${p(lo)} / ${p(hi)}، مقاس على ${lr.length} مشاريع`, p(lo), p(hi)];
  return _rr;
}
/* price validation: the estimate is checked against independent methods and measured against awarded prices */
let prjAskd = false;
function prjAcc() {
  const e = PRJ.filter(p => Number(p.actual) > 0 && Number(p.total) > 0).map(p => Number(p.total) / Number(p.actual) - 1);
  if (!e.length) return null;
  const n = e.length;
  return { n, mape: e.reduce((a, x) => a + Math.abs(x), 0) / n, bias: e.reduce((a, x) => a + x, 0) / n, in15: e.filter(x => Math.abs(x) <= 0.15).length / n };
}
const sgnPct = d => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.round(Math.abs(d) * 100) + "%";
const vTag = d => d == null ? ["na", "غير متاح"] : Math.abs(d) <= 0.15 ? ["ok", "متسق"] : Math.abs(d) <= 0.3 ? ["mid", "يحتاج مراجعة"] : ["bad", "فرق كبير"];
function renderVal(R) {
  const box = $("vchk"); if (!box || !R) return;
  const k = inp.scope, col = R.cols[k] || R.cols[0], cap = !(R.ops && R.ops.on && R.ops.only);
  box.hidden = !cap || !(col.total > 0); if (box.hidden) return;
  const rows = [], ds = [];
  const alt = computeProject(Object.assign({}, inp, { cls: R.cls === 1 ? 2 : 1 }), A), ac = alt.cols[k] || alt.cols[0];
  const bill = x => !!(x.wk || x.bq), VB = isVeh(R.t) && R.n > 0 && (R.bq || alt.bq), PV = VB && window.HFCE_ANALYSIS ? window.HFCE_ANALYSIS.published("kit_amb", VB.r.lines.filter(l => !l.off && l.id !== "amb_del").reduce((v, l) => v + l.tot, 0) / R.n, DEFAULTS) : null;
  // the ambulance has one bill at every estimate level, so the independent check is the published price of an equipped ambulance
  if (isVeh(R.t)) { if (PV) { ds.push(PV.d); rows.push(window.__i18n && window.__i18n.EN ? ["Published price of an equipped ambulance, without transport and contingency", `SAR ${fmt(PV.lo)} to ${fmt(PV.hi)}; ours is SAR ${fmt(PV.bare)}. Source: ${PV.r.map(x => x.t).join(", ")}, seen ${PV.r[0].d}`, PV.d] : ["السعر المنشور لسيارة إسعاف مجهزة، بدون النقل والاحتياطي", `من ${fmt(PV.lo)} إلى ${fmt(PV.hi)} ر.س، وسعرنا ${fmt(PV.bare)} ر.س. المصدر: ${PV.r.map(x => x.t).join("، ")}، اطلاع ${PV.r[0].d}`, PV.d]); } else rows.push(["السعر المنشور لسيارة إسعاف مجهزة", "لا يوجد سعر منشور محفوظ في التطبيق", null]); } else
  if (bill(R) !== bill(alt) && ac.total > 0) { const d = col.total / ac.total - 1; ds.push(d);
    rows.push([R.cls === 1 ? "التقدير التفصيلي بجداول الكميات" : "التقدير المبدئي بسعر المتر المربع وتكلفة التجهيز للوحدة", `${fmt(ac.total)} ر.س`, d]); }
  else rows.push(["طريقة تقدير ثانية مستقلة", "لا تتوفر جداول كميات لهذا النوع أو هذه الدولة", null]);
  const sm = typeof similarRefs === "function" ? similarRefs(R) : [];
  if (sm.length) { ds.push(sm[0].dv); rows.push([`أقرب مشروع مرجعي: ${sm[0].name}`, `${fmt(sm[0].ref)} ر.س، ${sm[0].basis}`, sm[0].dv]); }
  else rows.push(["أقرب مشروع مرجعي", "لا يوجد في السجل مشروع من نفس النوع بحجم قريب", null]);
  if (R.wk && !k && R.area > 0) {
    const g = WK.regress(refPts(), (A.works && A.works.baseYear) || A.baseYear, A.esc);
    if (g.n >= 3) { const p = g.predict(R.area), mine = (col.b + col.x) / R.area / (R.loc.f || 1), d = mine < p.lo ? mine / p.lo - 1 : mine > p.hi ? mine / p.hi - 1 : 0; ds.push(d);
      rows.push([`نطاق الانحدار من ${g.n} مشاريع مرجعية للأعمال لكل م²`, `${fmt(p.lo)} إلى ${fmt(p.hi)} ر.س، والتقدير ${fmt(mine)} ر.س`, d]); }
  }
  if (R.wk && R.pk.w) {
    const L = (k && R.rh ? R.rh[k] : R.wk).lines.filter(l => !l.off && l.u !== "%");
    const miss = L.filter(l => !(l.p > 0)).length, far = L.filter(l => l.p0 > 0 && l.p > 0 && (l.p / l.p0 > 1.5 || l.p / l.p0 < 0.67)).length;
    rows.push(["بنود الأعمال بلا سعر أو بسعر معدل بعيد عن السعر القياسي", `${miss} بلا سعر، ${far} معدلة بأكثر من 50%`, null, miss + far ? ["mid", "راجع البنود"] : ["ok", "سليم"]]);
  }
  let acc = null, loaded = true; try { acc = prjAcc(); loaded = prjLoaded; } catch (e) {}   // the projects list is declared later in the engine
  rows.push(["دقة التطبيق المقاسة على مشاريعك بعد الترسية", acc ? `${acc.n} مشاريع، متوسط الخطأ ${Math.round(acc.mape * 100)}%، الانحياز ${sgnPct(acc.bias)}، داخل ±15%: ${Math.round(acc.in15 * 100)}%`
    : "سجل السعر الفعلي عند الترسية في صفحة مشاريعي ليقيس التطبيق خطأه", null, acc ? vTag(acc.mape) : ["na", "لا توجد بيانات"]]);
  if (!acc && !prjAskd && window.__rpc && !loaded) { prjAskd = true; prjLoad().then(() => renderVal(lastR)).catch(() => {}); }
  const worst = ds.length ? ds.reduce((a, d) => Math.abs(d) > Math.abs(a) ? d : a, 0) : null, vt = ds.length ? vTag(worst) : ["na", "لا توجد مقارنة"];
  const v = $("vchk-v"); v.className = "vchk-v " + vt[0]; v.textContent = ds.length ? `${vt[1]}، أكبر فرق ${sgnPct(worst)}` : vt[1];
  $("vchk-b").innerHTML = `<table><thead><tr><th scope="col">طريقة التحقق</th><th scope="col">النتيجة</th><th scope="col" class="n">الفرق</th><th scope="col">الحكم</th></tr></thead><tbody>` +
    rows.map(([a, b, d, tg]) => { const t = tg || vTag(d); return `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td class="n num">${d == null ? "" : sgnPct(d)}</td><td><span class="tag ${t[0]}">${esc(t[1])}</span></td></tr>`; }).join("") + `</tbody></table>
    <ol><li>يكون السعر مقبولا عندما تتفق الطرق المستقلة في حدود 15%، وما زاد على 30% يعني خطأ في الكميات أو المساحة أو الأسعار.</li>
    <li>راجع أولا البنود الأعلى قيمة في الأعمال والتجهيز، فهي التي تحرك الإجمالي.</li>
    <li>عند الترسية سجل السعر الفعلي في صفحة مشاريعي، فيقاس خطأ التطبيق على مشاريعك الحقيقية.</li>
    <li>أضف المشاريع المنفذة إلى سجل المشاريع المرجعية، فتدخل في الانحدار وتضيق مدى التقدير.</li></ol>`;
}
/* uncertainty card: plain answer first, then a chart whose bars can be tapped to read each cost band */
let RK = null, rkSel = null;
const mil = v => (v / 1e6).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function rkHtml() {
  const { SIM, cont, EN } = RK, T = (a, e) => EN ? e : a, h = SIM.hist, nb = h.length, hm = Math.max(...h), span = (SIM.max - SIM.min) || 1;
  const pos = v => Math.max(0, Math.min(100, (v - SIM.min) / span * 100)), edge = i => SIM.min + span * i / nb;
  const withC = SIM.base * (1 + cont), cov = SIM.le(withC), need = SIM.base ? SIM.p80 / SIM.base - 1 : 0, ok = cov >= 0.8;
  if (rkSel == null || rkSel >= nb) rkSel = Math.min(nb - 1, Math.floor(pos(SIM.p80) / 100 * nb));
  const tile = (lab, v, sub, cls) => `<div class="rk-t ${cls || ""}"><span>${lab}</span><b><span class="num">${fmt(v)}</span> ${T("ر.س", "SAR")}</b><small>${sub}</small></div>`;
  const bars = h.map((c, i) => { const mid = edge(i + 0.5), inn = mid >= SIM.p10 && mid <= SIM.p90;
    return `<button type="button" class="rk-b ${inn ? "in" : ""} ${i === rkSel ? "sel" : ""}" data-rk="${i}" style="height:${Math.max(2, c / hm * 100).toFixed(1)}%" aria-label="${mil(edge(i))} - ${mil(edge(i + 1))}"></button>`; }).join("");
  const mk = (v, cls, lab) => `<i class="rk-m ${cls}" style="left:${pos(v).toFixed(2)}%"><em>${lab}</em></i>`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => `<span style="left:${(f * 100).toFixed(1)}%">${mil(SIM.min + span * f)}</span>`).join("");
  return `<h3>${T("تحليل عدم اليقين والمخاطر", "Uncertainty and risk analysis")}</h3>
    <p class="rk-lead" data-no-tr>${T(`جربنا ${fmt(SIM.n)} احتمال لتكلفة الأعمال بتغير الأسعار والكميات ووقوع مخاطر المشاريع في اليمن. التكلفة الأرجح نحو <b><span class="num">${mil(SIM.p50)}</span> مليون</b>، وفي 8 حالات من كل 10 لا تتجاوز <b><span class="num">${mil(SIM.p80)}</span> مليون</b> ريال.`,
      `We tried ${fmt(SIM.n)} possible works costs with price and quantity changes and Yemen project risks. The most likely cost is about <b><span class="num">${mil(SIM.p50)}</span> million</b>, and in 8 cases out of 10 it does not exceed <b><span class="num">${mil(SIM.p80)}</span> million</b> SAR.`)}</p>
    <div class="rk-v ${ok ? "ok" : "mid"}" data-no-tr>${ok ? T(`الاحتياطي الحالي ${pct(cont)} يغطي ${Math.round(cov * 100)}% من الحالات، وهو كاف لمستوى ثقة 80%.`, `The current contingency of ${pct(cont)} covers ${Math.round(cov * 100)}% of the cases, enough for 80% confidence.`)
      : T(`الاحتياطي الحالي ${pct(cont)} يغطي ${Math.round(cov * 100)}% من الحالات فقط. لتغطية 8 حالات من كل 10 يلزم احتياطي ${pct(need)} للأعمال، أي زيادة <span class="num">${fmt(SIM.p80 - withC)}</span> ر.س.`,
        `The current contingency of ${pct(cont)} covers only ${Math.round(cov * 100)}% of the cases. Covering 8 cases out of 10 needs ${pct(need)} on the works, that is <span class="num">${fmt(SIM.p80 - withC)}</span> SAR more.`)}</div>
    <div class="rk-ts" data-no-tr>${tile(T("التقدير من جدول الكميات", "Bill of quantities estimate"), SIM.base, T("بدون مخاطر ولا احتياطي", "No risk and no contingency"), "base")}
      ${tile(T("التكلفة الأرجح (P50)", "Most likely cost (P50)"), SIM.p50, T("نصف الحالات أقل منها", "Half the cases are below it"), "p50")}
      ${tile(T("الميزانية الآمنة (P80)", "Safe budget (P80)"), SIM.p80, T("8 من كل 10 حالات أقل منها", "8 in 10 cases are below it"), "p80")}
      <div class="rk-t"><span>${T("المدى المرجح", "Likely range")}</span><b><span class="num">${mil(SIM.p10)}</span> ${T("إلى", "to")} <span class="num">${mil(SIM.p90)}</span> ${T("مليون", "million")}</b><small>${T("80% من الحالات داخله", "80% of the cases fall inside")}</small></div></div>
    <div class="rk-chart">
      <div class="rk-y" data-no-tr>${T("عدد الحالات", "Number of cases")}</div>
      <div class="rk-plot" role="group" aria-label="${T("توزيع التكلفة المحتملة، اضغط على عمود لقراءته", "Distribution of possible cost, tap a bar to read it")}">${bars}${mk(SIM.base, "base", T("التقدير", "Estimate"))}${mk(SIM.p50, "p50", "P50")}${mk(SIM.p80, "p80", "P80")}</div>
      <div class="rk-x num">${ticks}</div>
      <div class="rk-xl" data-no-tr>${T("تكلفة الأعمال بالمليون ريال", "Works cost in million SAR")}</div>
    </div>
    <div class="rk-lg" data-no-tr><span><i class="sw in"></i>${T("المدى المرجح", "Likely range")}</span><span><i class="sw"></i>${T("حالات أقل احتمالا", "Less likely cases")}</span>
      <span><i class="ln base"></i>${T("التقدير", "Estimate")}</span><span><i class="ln p50"></i>P50</span><span><i class="ln p80"></i>P80</span></div>
    <div class="rk-info" id="rk-info" aria-live="polite" data-no-tr>${rkInfo(rkSel)}</div>`;
}
function rkInfo(i) {
  const { SIM, EN } = RK, T = (a, e) => EN ? e : a, nb = SIM.hist.length, span = (SIM.max - SIM.min) || 1, a = SIM.min + span * i / nb, b = SIM.min + span * (i + 1) / nb;
  const c = SIM.hist[i], below = SIM.le(b);
  return T(`<b>التكلفة بين <span class="num">${mil(a)}</span> و<span class="num">${mil(b)}</span> مليون ريال</b><span>ظهرت في <span class="num">${fmt(c)}</span> حالة من <span class="num">${fmt(SIM.n)}</span>، أي ${pct(c / SIM.n)} من الحالات.</span><span>احتمال ألا تتجاوز التكلفة <span class="num">${mil(b)}</span> مليون: ${pct(below)}.</span><small>اضغط على أي عمود لقراءته.</small>`,
    `<b>Cost between <span class="num">${mil(a)}</span> and <span class="num">${mil(b)}</span> million SAR</b><span>Seen in <span class="num">${fmt(c)}</span> of <span class="num">${fmt(SIM.n)}</span> cases, ${pct(c / SIM.n)} of the cases.</span><span>Chance the cost stays within <span class="num">${mil(b)}</span> million: ${pct(below)}.</span><small>Tap any bar to read it.</small>`);
}
(() => {
  const box = $("wk-risk"); if (!box) return;
  const pick = el => { const b = el && el.closest && el.closest("[data-rk]"); if (!b || !RK) return; rkSel = +b.dataset.rk;
    box.querySelectorAll("[data-rk]").forEach(x => x.classList.toggle("sel", x === b)); $("rk-info").innerHTML = rkInfo(rkSel); };
  box.addEventListener("click", e => pick(e.target));
  box.addEventListener("focusin", e => pick(e.target));
  box.addEventListener("pointerover", e => { if (e.pointerType === "mouse") pick(e.target); });
})();
function similarText(o) {
  const r = o.r;
  return `${esc(o.name)} (${fmt(Number(r.units) || 0)} ${esc(A.types.find(t => t.en === r.type) ? A.types.find(t => t.en === r.type).unit : "")}، ${fmt(Number(r.area))} م²، سنة ${r.year}): ${esc(o.basis)} <span class="num">${fmt(o.ref)}</span> ر.س بعد التصعيد ومعامل الموقع، وتقديرك <span class="num">${fmt(o.mine)}</span> ر.س، ${Math.abs(o.dv) < 0.005 ? "مطابق" : (o.dv > 0 ? "أعلى بنسبة " : "أقل بنسبة ") + pct(Math.abs(o.dv))}`;
}
let wkFilter = { q: "", d: "", ed: false };
let wkMode = null;   // null follows the project type in the calculator; 0 new build, 1 to 3 rehabilitation level
const wkMd = () => wkMode == null ? (inp.scope | 0) : wkMode;
const fmt1 = v => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(Math.round((Number(v) || 0) * 10) / 10);
// review mode: one discipline, department or group at a time, so the engineer can review its lines alone
function rvBar(o) {
  const nb = (x, lab) => x ? `<button type="button" class="btn ghost" data-act="rvgo" data-rv="${esc(x.k)}">${lab}: ${esc(x.name)}</button>` : "";
  return `<div class="rv-top"><div class="rv-tt"><div class="rv-eb">${esc(o.eb)}</div><h3>${esc(o.name)}</h3><p class="hint">${o.info}</p></div>
    <div class="rv-st">${o.stats.map(([l, v]) => `<div><span>${esc(l)}</span><b>${v}</b></div>`).join("")}</div></div>
    <div class="rv-nav">${nb(o.prev, "السابق")}${nb(o.next, "التالي")}<span class="sp"></span>
      <button type="button" class="btn ghost" data-act="rvall">${esc(o.all)}</button><button type="button" class="btn ghost" data-act="rvprint">طباعة ${esc(o.what)}</button></div>`;
}
function rvNav(list, k) { const i = list.findIndex(x => x.k === k); return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null }; }
function rvScroll(id) {
  const el = $(id); if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 84, rm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (Math.abs(window.scrollY - top) > 4) window.scrollTo({ top: Math.max(0, top), behavior: rm ? "auto" : "smooth" });
}
// a summary tile that opens the review of its lines
function rvTile(lab, v, sub, rv, on, cur) {
  return `<button type="button" class="card d-tile kt" data-act="rvgo" data-rv="${esc(rv)}" aria-pressed="${on}"><span class="lab">${esc(lab)}</span><span class="val"><span class="num">${esc(v)}</span><small>${cur || "ر.س"}</small></span>${sub ? `<span class="sub">${sub}</span>` : ""}<span class="go">${on ? "معروضة الآن" : "مراجعة البنود"}</span></button>`;
}
const WK_GRP = { "@b": "أعمال المبنى", "@m": "الأعمال الميكانيكية", "@x": "أعمال الموقع العام" };
// a line belongs to a review group: building or site works by group, mechanical works by parent discipline
const wkInGrp = (l, g) => g === "@m" ? WK.DISC[l.d].par === "mech" : WK.DISC[l.d].grp === g.slice(1);
const WK_GEO = [
  ["floors", "عدد الأدوار", 1, 1, "الافتراضي دور واحد لأقل من 3,000 م²، ودوران لما فوقها"],
  ["fh", "ارتفاع الدور (م)", 0.1, 3, "من منسوب البلاطة إلى البلاطة"],
  ["rock", "نسبة الحفر الصخري (%)", 1, 0, "من تقرير التربة"],
  ["soilrep", "سماكة إحلال التربة (م)", 0.1, 0, "صفر إذا لم يطلبها تقرير التربة"],
  ["impfill", "ردم مورد لرفع المنسوب (م)", 0.1, 0, "ارتفاع رفع الأرضية عن الطبيعي"],
  ["depth", "عمق التأسيس (م)", 0.1, 1, "من منسوب الأرض الطبيعية"],
  ["wellDepth", "عمق البئر (م)", 5, 0, "من الدراسة الهيدروجيولوجية"]
];
function wkOv() {
  const t = A.types[inp.type];
  if (!inp.works || inp.works.t !== t.en) inp.works = { t: t.en, geo: {}, opt: {}, q: {}, p: {}, off: [] };
  ["geo", "opt", "q", "p", "rh", "cs"].forEach(k => { if (!inp.works[k] || typeof inp.works[k] !== "object") inp.works[k] = {}; });
  if (!Array.isArray(inp.works.off)) inp.works.off = [];
  return inp.works;
}
function wkEdited() {
  const o = inp.works; if (!o || o.t !== A.types[inp.type].en) return 0;
  return Object.keys(o.geo || {}).length + Object.keys(o.opt || {}).length + Object.keys(o.q || {}).length + Object.keys(o.p || {}).length + (o.off || []).length + [1, 2, 3].reduce((a, k) => a + Object.keys((o.rh || {})[k] || {}).length, 0);
}
function wkCommit() { save(KEY_I, inp); changed(); renderWorks(); }
const wkRef = id => (WK.REFS[id] || ["", ""])[bqEN() ? 1 : 0];

// condition survey of the existing building on the works page (rehabilitation tables): NHS Estatecode grades A to D per
// discipline and the share below condition B; the facility condition index (FCI) is the renewal cost over the replacement value
const CS_TXT = { A: "A: ممتاز، كالجديد", B: "B: سليم مع تآكل بسيط", C: "C: يعمل ويحتاج إصلاحا كبيرا أو استبدالا قريبا", D: "D: خطر عطل وشيك" };
function wkCsRender(R, md, W, WN) {
  const box = $("wk-cs"); if (!box) return;
  box.hidden = !(md && W && W.cs);
  if (box.hidden) return;
  const cs = (inp.works && inp.works.t === R.t.en && inp.works.cs) || {}, EN = bqEN(), lf = R.loc.f;
  const fci = WN.total > 0 ? W.total / WN.total : 0, miss = W.cs.done.filter(d => /[CD]/.test(cs[d].g) && !(Number(cs[d].p) > 0));
  box.innerHTML = `<h2>تقييم حالة المبنى القائم</h2>
    <p class="hint">يزور المهندس المبنى ويقيم كل تخصص بدرجة من A إلى D ونسبة الجزء الذي حالته أقل من B، وفق منهجية NHS Estatecode لتقييم الحالة المادية، وتحسب تكلفة رفعه إلى B بتكلفة تجديده في جدول البناء الجديد كما في تقييم حالة المنشأة (FCA). التخصص غير المقيم يبقى بنسب التجديد الافتراضية لمستوى التأهيل.</p>
    <div class="wk-cs-l" data-no-tr>${W.cs.all.map(d => {
      const c = cs[d] || {}, g = WK.CS_G.includes(c.g) ? c.g : "", cd = /[CD]/.test(g);
      return `<div class="wk-cs-r"><b>${esc(EN ? WK.DISC[d].en : WK.DISC[d].ar)}</b>
        <select data-k="cs:${d}" data-f="csg" aria-label="${esc(TT("درجة الحالة", "Condition grade"))}"><option value="">${TT("لم يقيم، نسبة افتراضية", "Not surveyed, default share")}</option>${WK.CS_G.map(x => `<option value="${x}" ${x === g ? "selected" : ""}>${esc(TT(CS_TXT[x], CS_TXT[x].replace(/:.*/, "")))}</option>`).join("")}</select>
        <label class="wk-cs-p"><span>${TT("الجزء الأقل من B", "Share below B")}</span><input type="number" min="0" max="100" step="1" data-k="cs:${d}" data-f="csp" value="${cd && c.p !== "" && c.p != null ? esc(c.p) : ""}" ${cd ? "" : "disabled"}> %</label>
        <span class="wk-cs-c">${TT("تكلفة التأهيل", "Rehabilitation cost")} <span class="num">${fmt((W.tot[d] || 0) * lf)}</span></span></div>`; }).join("")}</div>
    <label class="bq-chk"><input type="checkbox" data-k="cs:x" data-f="csx" ${cs.x ? "checked" : ""}> ${TT("المبنى لا يصلح إلا بإعادة البناء أو النقل (X)", "Only a rebuild or relocation will do (X)")}</label>
    <p class="cf-st" data-no-tr>${TT(`التخصصات المقيمة ${W.cs.done.length} من ${W.cs.all.length}. مؤشر حالة المنشأة (FCI)، أي تكلفة التأهيل إلى قيمة الاستبدال: <b>${pct(fci)}</b>.`, `Surveyed disciplines ${W.cs.done.length} of ${W.cs.all.length}. Facility condition index (FCI), rehabilitation cost over replacement value: <b>${pct(fci)}</b>.`)}</p>
    ${miss.length ? `<p class="cf-exp" data-no-tr>${TT("اكتب نسبة الجزء الأقل من B للتخصصات بدرجة C أو D: ", "Enter the share below B for the C or D disciplines: ")}${esc(miss.map(d => EN ? WK.DISC[d].en : WK.DISC[d].ar).join("، "))}</p>` : ""}
    ${cs.x ? `<p class="cf-exp" data-no-tr>${TT("قرر المقيم أن المبنى لا يصلح إلا بإعادة البناء أو النقل. قارن بتكلفة البناء الجديد قبل اعتماد التأهيل.", "The surveyor found that only a rebuild or relocation will do. Compare with the new-building cost before approving the rehabilitation.")}</p>` : ""}`;
}
function renderWorks() {
  const pw = $("p-wk"); if (!pw || pw.hidden) return;
  const act = document.activeElement, keep = act && act.dataset && act.dataset.k ? [act.dataset.k, act.dataset.f] : null;
  clsBars();
  const R = detR(), t = R.t, md = R.wk ? wkMd() : 0, W = md ? R.rh[md] : R.wk, WN = R.wk, EN = bqEN();
  const ids = ["wk-kpis", "wk-disc", "wk-basis", "wk-geo", "wk-in-box", "wk-tools", "wk-card"];
  $("wk-none").hidden = !!W; ids.forEach(id => { $(id).hidden = !W; }); $("wk-mode").hidden = !W;
  $("wk-desc").textContent = `${t.ar}، ${fmt(R.n)} ${t.unit}، ${fmt(R.area)} م²، ${R.C.name}، مستوى ${R.lvl.name}`;
  if (!W) {
    $("wk-none-why").textContent = !worksOn(A, R.C) ? "تفصيل الأعمال الإنشائية متاح حاليا لمشاريع اليمن، وتسعر بقية الدول بسعر المتر المربع كما في السابق."
      : !(R.area > 0) ? "أدخل عدد الوحدات أو المساحة في الحاسبة ليظهر الجدول."
      : "التفصيل متاح للمستشفيات والمراكز الطبية من 800 م² فأكثر. هذا النوع أو هذا الحجم يسعر بسعر المتر المربع كما في السابق.";
    return;
  }
  const lf = R.loc.f, col = R.cols[inp.scope] || R.cols[0], tot = (W.b + W.x) * lf, area = R.area;
  const ov = inp.works && inp.works.t === t.en ? inp.works : {}, tiers = (A.works.tiers || [])[W.lv] || {};
  const SCN = A.scopes || ["بناء جديد", "إعادة تأهيل خفيف", "إعادة تأهيل متوسط", "إعادة تأهيل شامل"];
  $("wk-mode").innerHTML = SCN.map((nm, i) => `<label class="chip"><input type="radio" name="wk-md" value="${i}" ${i === md ? "checked" : ""}><span>${esc(i ? nm : "جدول البناء الجديد")}${i === (inp.scope | 0) ? " ✓" : ""}</span></label>`).join("");
  wkCsRender(R, md, W, WN);
  const tile = (lab, v, sub, cls, cur) => `<div class="card d-tile ${cls || ""}"><div class="lab">${esc(lab)}</div><div class="val"><span class="num">${esc(v)}</span><small>${cur || "ر.س"}</small></div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
  const active = W.lines.filter(l => !l.off && l.amt > 0).length;
  $("wk-kpis").innerHTML = (md ? tile("أعمال التأهيل إلى البناء الجديد", pct(WN.total ? W.total / WN.total : 0), `أعمال المبنى ${pct(WN.b ? W.b / WN.b : 0)}، الموقع ${pct(WN.x ? W.x / WN.x : 0)}`, "", " ") : "") +
    tile(md ? "إجمالي أعمال التأهيل والموقع" : "إجمالي الأعمال الإنشائية والموقع", fmt(tot), `${numSpan(active)} بندا، ${numSpan(tot / area)} ر.س لكل م²` + (lf !== 1 ? `<br>شامل معامل الموقع ${lf.toFixed(2)}` : ""), "hero") +
    rvTile("أعمال المبنى", fmt(W.b * lf), `${numSpan(W.b * lf / area)} ر.س لكل م²`, "@b", wkFilter.d === "@b") +
    (mech => rvTile("الأعمال الميكانيكية", fmt(mech * lf), `${pct(tot ? mech * lf / tot : 0)} من الأعمال، تكييف وصحي وغازات طبية وحريق ومصاعد`, "@m", wkFilter.d === "@m"))(W.lines.filter(l => !l.off && WK.DISC[l.d].par === "mech").reduce((a, l) => a + l.amt, 0)) +
    rvTile("أعمال الموقع العام", fmt(W.x * lf), `${pct(tot ? W.x * lf / tot : 0)} من الأعمال`, "@x", wkFilter.d === "@x") +
    tile("سعر الوحدة للأعمال", fmt(R.n > 0 ? tot / R.n : 0), `لكل ${esc(t.unit)}`) +
    tile("في الحاسبة بعد نطاق العمل", fmt(col.b + col.x), md === (inp.scope | 0) ? "المبلغ المستخدم في التقدير الكلي" : `نوع المشروع في الحاسبة: ${esc(SCN[inp.scope | 0])}`);
  // discipline indicators
  const ds = WK.DORD.filter(k => W.tot[k] > 0 || W.lines.some(l => l.d === k)), mx = Math.max(...ds.map(k => W.tot[k]));
  if (wkFilter.d && !(WK_GRP[wkFilter.d] || ds.includes(wkFilter.d))) wkFilter.d = "";
  const rv = wkFilter.d, dName = k => WK_GRP[k] || (EN ? WK.DISC[k].en : WK.DISC[k].ar);
  pw.classList.toggle("rv-on", !!rv);
  // the mechanical works appear as one group tile, followed by its disciplines (HVAC, plumbing, medical gases, fire, lifts)
  const isM = k => WK.DISC[k].par === "mech", mT = ds.filter(isM).reduce((a, k) => a + W.tot[k], 0), mxAll = Math.max(mx, mT);
  const dTile = (k, nm, v, cls, ttl, sub) => `<button type="button" class="wk-d${cls}" data-act="rvgo" data-rv="${k}" aria-pressed="${rv === k}" title="${esc(ttl)}">
    <span class="nm">${esc(nm)}</span><span class="am num">${fmt(v * lf)}</span>
    <span class="br"><i style="width:${(mxAll ? v / mxAll * 100 : 0).toFixed(1)}%"></i></span>
    <span class="sh">${pct(tot ? v * lf / tot : 0)}، <span class="num">${fmt(v * lf / area)}</span> ر.س/م²${sub || ""}</span></button>`;
  let mDone = false;
  $("wk-disc").innerHTML = ds.map(k => {
    const one = dTile(k, EN ? WK.DISC[k].en : WK.DISC[k].ar, W.tot[k], isM(k) ? " ch" : "", EN ? "Review the lines of " + WK.DISC[k].en : "مراجعة بنود " + WK.DISC[k].ar);
    if (!isM(k) || mDone || !(mT > 0)) return one;
    mDone = true;
    return dTile("@m", EN ? "Mechanical works" : "الأعمال الميكانيكية", mT, " grp", EN ? "Review all mechanical lines" : "مراجعة كل بنود الأعمال الميكانيكية", "") + one;
  }).join("");
  $("wk-basis").innerHTML = EN ? `<span>${esc(tiers.desc || "")}</span>. Quantities are calculated from the functional programme (beds, rooms and departments) and from an assumed building geometry that can be edited, using ratios from the Saudi Building Code SBC, FGI, ASHRAE 170, NFPA and WHO. ` +
    `Prices are in Saudi riyals at ${A.works.baseYear || A.baseYear} prices, supply and installation included, for the main cities${lf !== 1 ? `, multiplied by the location factor ${lf.toFixed(2)}` : ""}. Each rate starts from a published cost guide for the Saudi market (Currie &amp; Brown 2024, AECOM 2024 and Turner &amp; Townsend 2025) multiplied by the Yemen factor of the level, which follows the AACE location factor method. It is then compared with a price built from supply, freight, installation and margin and with published prices, and the lower is taken where the guide price is above them.` +
    (md ? `<br><b>${esc(SCN[md])}:</b> each item of the new build of the same facility at a renewal share set by the rehabilitation level and at the same unit rate. The structure stays apart from repairs; removal, structural repairs and working inside an existing building are added, and preliminaries are calculated on the rehabilitation value. The renewal shares are estimates, edited per item in the quantity column after the technical survey of the building.` : "")
    : `المستوى ${esc(R.lvl.name)}: ${esc(tiers.desc || "")}. الكميات محسوبة من البرنامج الوظيفي (الأسرة والغرف والأقسام) ومن هندسة مبنى افتراضية قابلة للتعديل، بنسب كود البناء السعودي SBC و FGI و ASHRAE 170 و NFPA ومنظمة الصحة العالمية. ` +
    `الأسعار بالريال السعودي بأسعار ${A.works.baseYear || A.baseYear} شاملة التوريد والتركيب للمدن الرئيسية${lf !== 1 ? `، ومضروبة في معامل الموقع ${lf.toFixed(2)}` : ""}. ${esc(A.works.note || "")}` +
    (md ? `<br><b>${EN ? "" : "جدول "}${esc(SCN[md])}:</b> كل بند من بنود البناء الجديد للمنشأة نفسها بنسبة تجديد حسب مستوى التأهيل وبنفس سعر الوحدة، والهيكل الإنشائي قائم عدا الإصلاحات، وتضاف أعمال الإزالة والإصلاحات الإنشائية والعمل داخل مبنى قائم، وتحسب الأعمال التمهيدية على قيمة التأهيل. نسب التجديد تقديرية وتعدل لكل بند من عمود الكمية بعد المسح الفني للمبنى.` : "");
  const G = W.G, S = W.S;
  const gi = (lab, v, u) => `<div>${esc(lab)}<b><span class="num">${v}</span> ${esc(u || "")}</b></div>`;
  $("wk-geo").innerHTML = gi("عدد الأدوار", G.F) + gi("مسطح الدور", fmt(G.A0), "م²") + gi("محيط المبنى", fmt(G.Pm), EN ? "m" : "م") + gi("عدد الأعمدة", fmt(G.cols)) +
    gi("حديد التسليح", fmt(S.rebar), "طن") + gi("الخرسانة المسلحة", fmt(S.ftg + S.neck + S.tb + S.gs + S.col + S.bm + S.slab + S.stair + S.lint), "م³") +
    gi("الحمل الكهربائي الطلبي", fmt(G.kva), "ك.ف.أ") + (G.kva > 250 ? gi("المحولات", `${G.tx} × ${fmt(G.txKva / G.tx)}`, "ك.ف.أ") : "") +
    (W.O.power !== "solar" ? gi("المولد الاحتياطي", fmt(G.gens), "ك.ف.أ") : "") + gi("حمل التبريد", fmt(G.tr), "طن تبريد") +
    gi("الاستهلاك اليومي للمياه", fmt(G.water), "م³") + gi("الخزان الأرضي", fmt(G.gwt), "م³") + gi("المصاعد", fmt(G.lifts)) + gi("مساحة الموقع", fmt(G.site), "م²");
  // uncertainty, risk and comparison with reference projects
  const SIM = WK.simulate(W, lf, A.works.risks, A.works.spread), cont0 = A.scope.cont[inp.scope] || A.scope.cont[0];
  // the design contingency of the chosen level counts with the construction contingency (a preliminary estimate keeps its own)
  const dcA = +inp.cls === 1 ? ((Array.isArray(A.scope.dcont) ? A.scope.dcont : DCONT)[1] || 0) : (R.dcr || 0), cont = cont0 + dcA;
  RK = { SIM, cont, EN };
  const reg = WK.regress(refPts(), A.works.baseYear || A.baseYear, A.esc), sim = similarRefs(R), rq = (lab, v, sub) => `<div>${esc(lab)}<b><span class="num">${fmt(v)}</span> ر.س</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  let regHtml;
  if (reg.n >= 3) {
    const pr = reg.predict(area), mine = (W.b + W.x) / area, dv = pr.y > 0 ? mine / pr.y - 1 : 0;
    regHtml = `<p class="hint">مقارنة بانحدار خطي لتكلفة المتر المربع على حجم المشروع من ${reg.n} مشاريع مرجعية منفذة (بعد التصعيد إلى سنة الأساس وإزالة معامل الموقع)، معامل التحديد R² = ${reg.r2.toFixed(2)}:
      التكلفة المتوقعة إحصائيا <span class="num">${fmt(pr.y)}</span> ر.س/م² بمدى ثقة 80% من <span class="num">${fmt(pr.lo)}</span> إلى <span class="num">${fmt(pr.hi)}</span>،
      وتقدير جدول الكميات <span class="num">${fmt(mine)}</span> ر.س/م² ${Math.abs(dv) < 0.005 ? "مطابق له" : (dv > 0 ? "أعلى بنسبة " : "أقل بنسبة ") + pct(Math.abs(dv))}${mine >= pr.lo && mine <= pr.hi ? "، داخل المدى" : "، خارج المدى ويحتاج مراجعة"}.</p>`;
  } else regHtml = `<p class="hint">المقارنة الإحصائية بالانحدار الخطي تظهر هنا بعد إدخال ثلاثة مشاريع مرجعية منفذة على الأقل (المساحة والتكلفة الفعلية وسنة التنفيذ).</p>`;
  $("wk-risk").innerHTML = rkHtml() + `
    <h3 class="rk-h2">${EN ? "Project risks in the simulation" : "مخاطر المشروع الداخلة في المحاكاة"}</h3>
    <div class="rk-rs">${SIM.ev.map(e => `<div class="rk-r"><b>${esc(e.ar)}</b><span>احتمال وقوعه <em>${pct(e.p)}</em></span><span>يزيد التكلفة إن وقع <em>${(e.i * 100).toFixed(1)}%</em></span><span>القيمة المتوقعة <em><span class="num">${fmt(e.ev)}</span> ر.س</em></span></div>`).join("")}
      <div class="rk-r tot"><b>مجموع القيمة المتوقعة للمخاطر</b><span><em><span class="num">${fmt(SIM.evTot)}</span> ر.س</em></span></div></div>
    <h3 style="margin-top:12px">المقارنة بالمشاريع المرجعية</h3>${sim.length ? `<p class="hint">مشاريع سابقة قريبة من هذا المشروع:</p><ul class="hint">${sim.map(o => `<li>${similarText(o)}</li>`).join("")}</ul>` : ""}${regHtml}${refAdminHtml()}`;
  // design inputs
  const go = ov.geo || {}, gv = { floors: G.F, fh: G.fh, rock: Math.round(G.rock * 100), soilrep: G.soilrep, impfill: G.impfill, depth: G.depth, wellDepth: G.wellDepth };
  $("wk-geo-in").innerHTML = WK_GEO.map(([k, lab, st, , hint]) => {
    const ed = go[k] != null;
    return `<label class="field bq-d ${ed ? "ed" : ""}"><span>${esc(lab)}</span><span class="bq-d-in"><input type="number" min="0" step="${st}" value="${gv[k]}" data-k="geo:${k}" data-f="geo">${ed ? `<button type="button" class="linkbtn" data-act="georeset" data-key="${k}">↺</button>` : ""}</span><small class="hint">${esc(hint)}</small></label>`;
  }).join("");
  const oo = ov.opt || {};
  $("wk-opts").innerHTML = Object.keys(WK.OPTS).filter(k => WK.OPTS[k].type === "bool" || WK.OPTS[k].type === "sel").map(k => {
    const o = WK.OPTS[k], ed = oo[k] != null;
    if (o.type === "sel") return `<label class="field bq-d ${ed ? "ed" : ""}"><span>${esc(o.ar)}</span><select data-k="opt:${k}" data-f="opt">${o.opts.map((v, i) => `<option value="${v}" ${W.O[k] === v ? "selected" : ""}>${esc(o.lbl[i])}</option>`).join("")}</select></label>`;
    return `<label class="bq-chk ${ed ? "ed" : ""}"><input type="checkbox" data-k="opt:${k}" data-f="opt" ${W.O[k] ? "checked" : ""}> ${esc(o.ar)}</label>`;
  }).join("");
  // table
  const f = wkFilter, needle = f.q.trim().toLowerCase();
  const inRv = l => !f.d || (WK_GRP[f.d] ? wkInGrp(l, f.d) : l.d === f.d);
  const pass = l => inRv(l) && (!f.ed || l.edited || l.off) && (!needle || (l.ar + " " + l.en).toLowerCase().includes(needle));
  // review bar
  if (rv) {
    const rl = W.lines.filter(inRv), rt = rl.filter(l => !l.off).reduce((a, l) => a + l.amt, 0), secs = new Set(rl.map(l => l.d + "|" + l.s)).size;
    const edN = rl.filter(l => l.edited || l.off).length, actN = rl.filter(l => !l.off && l.amt > 0).length;
    const list = WK_GRP[rv] ? Object.keys(WK_GRP).map(k => ({ k, name: WK_GRP[k] })) : ds.map(k => ({ k, name: dName(k) }));
    $("wk-rv").innerHTML = rvBar(Object.assign({
      eb: WK_GRP[rv] ? "مراجعة مجموعة" : "مراجعة تخصص", name: dName(rv), all: "كل التخصصات", what: WK_GRP[rv] ? "المجموعة" : "التخصص",
      info: `${numSpan(actN)} بندا في ${numSpan(secs)} ${secs > 10 ? "قسما" : "أقسام"}` + (edN ? `، ${numSpan(edN)} تعديلا` : "") + (lf !== 1 ? `، بعد معامل الموقع ${lf.toFixed(2)}: <span class="num">${fmt(rt * lf)}</span> ر.س` : ""),
      stats: [[WK_GRP[rv] ? "إجمالي المجموعة (ر.س)" : "إجمالي التخصص (ر.س)", `<span class="num">${fmt(rt)}</span>`], ["من الأعمال", pct(W.total ? rt / W.total : 0)], ["ر.س لكل م²", `<span class="num">${fmt(area ? rt * lf / area : 0)}</span>`]]
    }, rvNav(list, rv)));
  }
  $("wk-rv").hidden = !rv;
  let html = `<thead><tr><th class="n">م</th><th>البند</th><th>الوحدة</th><th class="n">${md ? "نسبة التجديد والكمية" : "الكمية"}</th><th class="n">سعر الوحدة (ر.س)</th><th class="n">الإجمالي (ر.س)</th><th>أساس الكمية والمرجع</th><th></th></tr></thead><tbody>`;
  let no = 0, shownN = 0;
  ds.forEach(dk => {
    const rows = W.lines.filter(l => l.d === dk), vis = rows.filter(pass);
    if (!vis.length) { no += rows.length; return; }
    html += `<tr class="bq-dep"><td colspan="5"><b>${esc(EN ? WK.DISC[dk].en : WK.DISC[dk].ar)}</b> <span class="hint">${numSpan(rows.filter(l => !l.off).length)} بندا</span></td><td class="n"><b>${fmt(W.tot[dk])}</b></td><td colspan="2"></td></tr>`;
    let sec = "", secT = 0, secN = 0;
    const subRow = () => rv && secN ? `<tr class="wk-sub"><td></td><td colspan="4">إجمالي ${esc(sec)}</td><td class="n">${fmt(secT)}</td><td colspan="2"></td></tr>` : "";
    rows.forEach(l => {
      no++;
      if (!pass(l)) return;
      shownN++;
      if (l.s !== sec) { html += subRow(); sec = l.s; secT = 0; secN = 0; html += `<tr class="wk-sec"><td></td><td colspan="7">${esc(sec)}</td></tr>`; }
      secN++; if (!l.off) secT += l.amt;
      const pc = l.u === "%", cls = (l.off ? "off " : "") + (l.edited ? "ed " : "");
      html += `<tr class="${cls}"><td class="n">${no}</td><td>${esc(EN ? l.en : l.ar)}${!EN ? `<span class="en">${esc(l.en)}</span>` : ""}${l.missing ? `<small class="bq-was" style="text-decoration:none">لا يوجد سعر معتمد لهذا البند</small>` : ""}${pc ? "" : cfTag(cfOf(l.id))}</td>
        <td>${esc(EN && l.u === "م" ? "m" : l.u)}</td>
        <td class="n">${md && (l.sh != null || l.rhx) ? (l.rhx
          ? `<input type="number" min="0" max="50" step="0.5" value="${l.q}" data-k="${l.id}" data-f="rh" aria-label="النسبة" ${l.off ? "disabled" : ""}>${l.q !== l.q0 ? `<small class="bq-was">${l.q0}</small>` : ""}`
          : `<span class="wk-rhq"><input type="number" min="0" max="100" step="5" value="${Math.round(l.sh * 1000) / 10}" data-k="${l.id}" data-f="rh" aria-label="نسبة التجديد" ${l.off ? "disabled" : ""}><span>%</span></span>${l.sh !== l.sh0 ? `<small class="bq-was">${Math.round(l.sh0 * 100)}%</small>` : ""}<small class="wk-rhn"><span class="num">${fmt1(l.q)}</span> من <span class="num">${fmt1(l.qn)}</span></small>`)
          : `<input type="number" min="0" step="${pc ? 0.1 : "any"}" value="${l.q}" data-k="${l.id}" data-f="q" aria-label="الكمية" ${l.off ? "disabled" : ""}>${l.q !== l.q0 ? `<small class="bq-was">${l.q0}</small>` : ""}`}</td>
        <td class="n">${pc ? `<span class="hint">${l.rhx ? esc(l.basis) : "من قيمة الأعمال"}</span>` : `<input type="number" min="0" step="any" value="${Math.round(l.p * 100) / 100}" data-k="${l.id}" data-f="p" aria-label="سعر الوحدة" ${l.off ? "disabled" : ""}>${l.p !== l.p0 ? `<small class="bq-was">${fmt(l.p0)}</small>` : ""}`}</td>
        <td class="n">${fmt(l.amt)}</td>
        <td><span class="wk-src">${esc(l.basis)}<br>${esc(wkRef(l.ref))}<br>${TT("السعر", "Price")}: ${esc(wkPrice(l.id, W.lv))}</span>${pc ? "" : cfSrc(cfOf(l.id))}</td>
        <td>${l.off ? `<button type="button" class="linkbtn" data-act="on" data-key="${l.id}">استعادة</button>` : `<button type="button" class="linkbtn danger" data-act="off" data-key="${l.id}">حذف</button>`}${l.edited ? ` <button type="button" class="linkbtn" data-act="undo" data-key="${l.id}" title="القيمة القياسية">↺</button>` : ""}</td></tr>`;
    });
    html += subRow();
  });
  const rvT = rv ? W.lines.filter(l => inRv(l) && !l.off).reduce((a, l) => a + l.amt, 0) : 0;
  html += `</tbody><tfoot>` + (rv ? `<tr class="total"><td></td><td colspan="4">إجمالي ${esc(dName(rv))} قبل معامل الموقع (ر.س)</td><td class="n">${fmt(rvT)}</td><td colspan="2"></td></tr>` : "") +
    `<tr class="${rv ? "wk-all" : "total"}"><td></td><td colspan="4">إجمالي الأعمال قبل معامل الموقع (ر.س)</td><td class="n">${fmt(W.total)}</td><td colspan="2"></td></tr></tfoot>`;
  $("wk-table").innerHTML = html;
  $("wk-count").textContent = `${shownN} / ${W.lines.length} بندا` + (wkEdited() ? `، ${wkEdited()} تعديلا` : "");
  $("wk-dsel").innerHTML = `<option value="">كل التخصصات</option>` + Object.keys(WK_GRP).map(k => `<option value="${k}" ${k === f.d ? "selected" : ""}>${esc(WK_GRP[k])}</option>`).join("") + ds.map(k => `<option value="${k}" ${k === f.d ? "selected" : ""}>${esc(EN ? WK.DISC[k].en : WK.DISC[k].ar)}</option>`).join("");
  $("wk-reset").disabled = !wkEdited();
  if (keep) { const el = pw.querySelector(`[data-k="${CSS.escape(keep[0])}"][data-f="${keep[1]}"]`); if (el) { el.focus(); if (el.select && el.type === "number") try { el.select(); } catch (e) {} } }
}

(() => {
  const pw = $("p-wk"); if (!pw) return;
  pw.addEventListener("change", ev => {
    const el = ev.target, k = el.dataset && el.dataset.k, fld = el.dataset && el.dataset.f; if (!k || !fld) return;
    const o = wkOv(), R = detR(), md = R.wk ? wkMd() : 0, W = md ? R.rh[md] : R.wk; if (!W) return;
    if (fld === "csg" || fld === "csp" || fld === "csx") {   // condition survey of the existing building
      if (fld === "csx") { if (el.checked) o.cs.x = 1; else delete o.cs.x; return wkCommit(); }
      const d = k.slice(3), c = o.cs[d] = Object.assign({}, o.cs[d]);
      if (fld === "csg") { if (!el.value) delete o.cs[d]; else { c.g = el.value; if (!/[CD]/.test(c.g)) delete c.p; } }
      else { const v = el.value === "" ? null : Math.max(0, Math.min(100, Math.round(Number(el.value) || 0))); if (v == null) delete c.p; else c.p = v; }
      return wkCommit();
    }
    if (fld === "geo") {
      const gk = k.slice(4); let v = Math.max(0, Number(el.value) || 0);
      if (gk === "floors") v = Math.max(1, Math.min(12, Math.round(v)) );
      if (gk === "rock") v = Math.min(100, v) / 100;
      if (gk === "fh" && v < 2.8) v = 2.8;
      o.geo[gk] = v;
    } else if (fld === "opt") {
      const ok = k.slice(4), def = WK.OPTS[ok].def[W.lv], v = el.type === "checkbox" ? (el.checked ? 1 : 0) : el.value;
      if (v === def) delete o.opt[ok]; else o.opt[ok] = v;
    } else if (fld === "rh") {
      const line = W.lines.find(l => l.id === k); if (!line || !md) return;
      const m = o.rh[md] = o.rh[md] || {}, v = Math.max(0, Number(el.value) || 0);
      if (line.rhx) { const x = Math.min(50, v); if (x === line.q0) delete m[k]; else m[k] = x; }
      else { const x = Math.min(1, v / 100); if (Math.abs(x - line.sh0) < 1e-9) delete m[k]; else m[k] = x; }
    } else {
      const line = W.lines.find(l => l.id === k); if (!line) return;
      const v = Math.max(0, Number(el.value) || 0);
      if (fld === "q") { if (v === line.q0) delete o.q[k]; else o.q[k] = v; }
      if (fld === "p") { if (Math.round(v * 100) === Math.round(line.p0 * 100)) delete o.p[k]; else o.p[k] = v; }
    }
    wkCommit();
  });
  pw.addEventListener("click", ev => {
    const b = ev.target.closest && ev.target.closest("button[data-act]"); if (!b || !pw.contains(b)) return;
    const key = b.dataset.key;
    if (b.dataset.act === "rvgo") { wkFilter.d = wkFilter.d === b.dataset.rv ? "" : b.dataset.rv; renderWorks(); rvScroll("p-wk"); return; }
    if (b.dataset.act === "rvall") { wkFilter.d = ""; renderWorks(); rvScroll("p-wk"); return; }
    if (b.dataset.act === "rvprint") { $("wk-print").click(); return; }
    const o = wkOv();
    switch (b.dataset.act) {
      case "off": if (!o.off.includes(key)) o.off.push(key); break;
      case "on": o.off = o.off.filter(x => x !== key); break;
      case "undo": delete o.q[key]; delete o.p[key]; { const m = o.rh[wkMd()]; if (m) delete m[key]; } break;
      case "georeset": delete o.geo[key]; break;
      default: return;
    }
    wkCommit();
  });
  $("wk-search").addEventListener("input", e => { wkFilter.q = e.target.value; renderWorks(); });
  $("wk-dsel").addEventListener("change", e => { wkFilter.d = e.target.value; renderWorks(); rvScroll("p-wk"); });
  $("wk-edonly").addEventListener("change", e => { wkFilter.ed = e.target.checked; renderWorks(); });
  $("wk-reset").addEventListener("click", () => { inp.works = null; wkCommit(); });
  $("wk-mode").addEventListener("change", e => { if (e.target.name !== "wk-md") return; wkMode = Number(e.target.value) | 0; wkFilter.d = ""; renderWorks(); });
  $("wk-print").addEventListener("click", () => { document.body.classList.add("print-boq"); window.print(); setTimeout(() => document.body.classList.remove("print-boq"), 500); });
  $("wk-export").addEventListener("click", () => $("btn-export").click());
  $("wk-to-calc").addEventListener("click", () => showTab("calc"));
})();

/* ---------------- unified bill of quantities (Excel): works, medical equipment, furnishing and IT ---------------- */
// what the exported bill holds: every item in one sheet (default), every section on its own sheet, or one part only
const BQX = [["all", "كل البنود في جدول كميات واحد"], ["split", "كل البنود، وكل قسم في ورقة منفصلة"], ["works", "الأعمال الإنشائية فقط"],
  ["equip", "التجهيز كاملا فقط"], ["med", "الأجهزة الطبية والأثاث الطبي فقط"], ["ffe", "الأثاث العام وتقنية المعلومات فقط"]];
const bqxSel = () => (BQX.some(o => o[0] === inp.bqx) ? inp.bqx : "all");
// priced (internal copy) or unpriced (for contractors): one choice for every Excel bill
const BQP = [["p", "مسعر (نسخة داخلية)"], ["u", "غير مسعر (للمقاولين)"]];
const bqUnpriced = () => inp.bqp === "u";
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;

// sections of the bill for result R and scope k. Unit prices are base-year prices for the main cities, before the
// location factor and the scope share; the summary reconciles the bill with the estimate total.
function boqSections(R, k) {
  const S = A.scope, pk = R.pk, EN = bqEN(), out = [];
  // the source of each confirmed line, for the basis column (AACE 34R-05)
  const CF = inp.cf && inp.cf.t === R.t.en ? inp.cf : null, live = CF ? cfPriceMap(CF) : {};
  const src = (key, q, p) => { if (!CF) return ""; const x = CF.qs[key], qOk = x && Math.abs(Number(x.v) - q) < 1e-6, pOk = live[key] != null && Math.abs(live[key] - p) < 0.005;
    const nO = pOk ? CF.offers.filter(o => cfLive(o) && o.p && o.p[key] != null).length : 0;
    return (qOk ? `كمية من المخطط ${x.d}${x.r ? " نسخة " + x.r : ""} (${x.by})، ` : "") + (pOk ? `سعر من ${nO > 1 ? nO + " عروض" : "عرض " + (CF.offers.find(o => cfLive(o) && o.p && o.p[key] != null) || {}).by}، ` : ""); };
  if (R.ops && R.ops.only) return out;
  if (pk.w) {
    const W = R.wk ? (k && R.rh ? R.rh[k] : R.wk) : null;
    const sec = { id: "works", sheet: k ? "أعمال التأهيل" : "الأعمال الإنشائية", title: k ? `أعمال التأهيل (${A.scopes[k]})` : "الأعمال الإنشائية وأعمال الموقع", groups: [] };
    let par = null;
    if (W) WK.DORD.forEach(dk => {
      const rows = W.lines.filter(l => l.d === dk && !l.off && l.amt > 0);
      const P = WK.DISC[dk].par, push = g => { if (!P) { par = null; sec.groups.push(g); return; }
        if (!par || par.id !== P) { par = { id: P, title: EN ? WK.PAR[P].en : WK.PAR[P].ar, sub: [] }; sec.groups.push(par); } par.sub.push(g); };
      if (rows.length) push({ title: EN ? WK.DISC[dk].en : WK.DISC[dk].ar, lines: rows.map(l => ({
        ar: l.ar, en: l.en, u: EN && l.u === "م" ? "m" : l.u, q: l.q, p: l.u === "%" ? null : l.p, amt: l.amt,
        basis: (l.sh != null ? `تجديد ${Math.round(l.sh * 100)}% من ${fmt1(l.qn)}، ` : "") + src((k ? "r:" : "w:") + l.id, l.q, l.p) + (l.cs ? "حصة التجديد من تقييم الحالة، " : "") + (l.edited ? "معدل في المشروع، " : "") + (l.basis || ""),
        ref: wkRef(l.ref) })) });
    });
    else {
      const ar = Math.round(R.area) || 1, b0 = R.Bn * S.bld[k], x0 = R.Bn * A.ext * S.ext[k];
      sec.groups.push({ title: "تقدير بسعر المتر المربع", lines: [
        { ar: "أعمال المبنى بكامل أنظمته", en: "Building works with all systems", u: "م²", q: ar, p: b0 / ar, amt: b0,
          basis: `سعر البناء ${fmt(R.rate)} ر.س للمتر المربع × معامل نوع المنشأة ${R.t.cf}` + (k ? ` × ${pct(S.bld[k])} لنطاق العمل` : ""), ref: "لا يوجد جدول كميات تفصيلي لهذا النوع أو هذه المساحة" },
        { ar: "أعمال الموقع العام والبنية التحتية", en: "Site works and infrastructure", u: "مقطوع", q: 1, p: x0, amt: x0,
          basis: `${pct(A.ext)} من تكلفة المبنى` + (k ? ` × ${pct(S.ext[k])} لنطاق العمل` : ""), ref: "" }] });
    }
    if (sec.groups.length) out.push(sec);
  }
  const bq = R.bq;
  const eqSec = (grp, id, sheet, title) => {
    const sec = { id, sheet, title, groups: [] };
    if (bq) BQ.ord.forEach(dk => {
      const rows = bq.r.lines.filter(l => l.dep === dk && !l.off && l.q > 0 && BQ.CATS[l.cat].grp === grp);
      if (rows.length) sec.groups.push({ title: EN ? BQ.D[dk][1] : BQ.D[dk][0], lines: rows.map(l => ({
        ar: l.ar, en: l.en || l.ar, u: "عدد", q: l.q, p: l.up, amt: l.tot,
        basis: l.added ? "بند مضاف في المشروع" : src("e:" + l.key, l.q, l.up) + (l.q !== l.q0 ? `كمية معدلة في المشروع، والمحسوبة ${fmt(l.q0)}، ` : "") + ((EN ? l.bEn : l.bAr) || ""),
        ref: (EN ? BQ.CATS[l.cat].en : BQ.CATS[l.cat].ar) + (l.pOv != null ? "، سعر معدل في المشروع" : "") })) });
    });
    return sec;
  };
  if (pk.e) {
    const sec = eqSec("e", "med", "الأجهزة الطبية", "الأجهزة الطبية والأثاث الطبي");
    if (!bq) sec.groups.push({ title: "تقدير بمعدل الوحدة", lines: [{ ar: "الأجهزة الطبية حسب المعدل القياسي لنوع المنشأة", en: "Medical equipment at the standard rate", u: "مقطوع", q: 1, p: R.oldE, amt: R.oldE,
      basis: `${fmt(R.t.eq)} ر.س لكل ${R.t.unit} × معامل المستوى والدولة`, ref: "لا يوجد جدول كميات تجهيز لهذا النوع" }] });
    const adds = A.addons.map((a, i) => ({ a, q: Number(inp.addons && inp.addons[i]) || 0 })).filter(z => z.q > 0);
    if (adds.length) sec.groups.push({ title: "أجهزة كبرى إضافية مختارة", lines: adds.map(z => ({ ar: z.a.name, en: z.a.en || z.a.name, u: "عدد", q: z.q, p: z.a.price, amt: z.q * z.a.price, basis: "مختارة في الحاسبة", ref: "" })) });
    if (sec.groups.length) out.push(sec);
  }
  if (pk.f) {
    const sec = eqSec("f", "ffe", "الأثاث وتقنية المعلومات", "الأثاث العام وتقنية المعلومات");
    if (!bq) sec.groups.push({ title: "تقدير بنسبة من المبنى", lines: [{ ar: "التأثيث وتقنية المعلومات", en: "Furnishing and IT", u: "مقطوع", q: 1, p: R.oldF, amt: R.oldF,
      basis: `${pct(R.t.ffe != null ? R.t.ffe : A.ffe)} من تكلفة المبنى المرجعية`, ref: "لا يوجد جدول كميات تجهيز لهذا النوع" }] });
    if (sec.groups.length) out.push(sec);
  }
  out.forEach((s, i) => { s.no = i + 1; });
  return out;
}

// column layout of a bill sheet; the English export drops the second-language column
function boqCols() {
  const EN = bqEN(), keys = EN ? ["code", "name", "u", "q", "p", "amt", "basis", "ref"] : ["code", "name", "en", "u", "q", "p", "amt", "basis", "ref"];
  const W = { code: 9, name: 44, en: 34, u: 8, q: 11, p: 14, amt: 16, basis: 38, ref: 34 };
  const c = {}; keys.forEach((k2, i) => { c[k2] = i; });
  const L = i => String.fromCharCode(65 + i);
  return { keys, widths: keys.map(k2 => W[k2]), c, L, n: keys.length };
}

// writes the sections into a sheet; returns the cell of each section total and the rounded line sum
function boqWrite(sh, secs, K) {
  const { c, L, n } = K, row = () => Array(n).fill(null), last = L(n - 1);
  const put = (r, key, v, st) => { r[c[key]] = [v, st]; };
  const fill = (r, st) => r.map(z => z || [null, st]);
  const res = {};
  secs.forEach(sec => {
    const rs = row(); put(rs, "code", String(sec.no), "sec_c"); put(rs, "name", sec.title, "section");
    const r0 = sh.add(fill(rs, "section"), 24); sh.merges.push(`B${r0}:${last}${r0}`);
    const subs = []; let sum = 0;
    // one group of lines with its subtotal; a parent group (mechanical works) holds sub-groups and their total
    const group = (g, gc, depth) => {
      const rg = row(); put(rg, "code", gc, depth ? "sub_c" : "cat_c"); put(rg, "name", g.title, depth ? "sub" : "cat");
      const r1 = sh.add(fill(rg, depth ? "sub" : "cat"), 22); sh.merges.push(`B${r1}:${last}${r1}`);
      if (g.sub) {
        const cells = []; let tot = 0;
        g.sub.forEach((x, xi) => { const r = group(x, `${gc}.${xi + 1}`, 1); cells.push(r.cell); tot += r.sum; });
        const rp = row(), rn = sh.rows.length + 1;
        put(rp, "name", `إجمالي ${g.title}`, "tot_b"); put(rp, "amt", { f: `SUM(${cells.join(",")})`, v: tot }, "tot_n");
        sh.add(fill(rp, "tot_b"), 22); sh.merges.push(`B${rn}:${L(c.amt - 1)}${rn}`, `${L(c.amt + 1)}${rn}:${last}${rn}`);
        return { cell: `${L(c.amt)}${rn}`, sum: tot };
      }
      let first = 0, gsum = 0;
      g.lines.forEach((l, li) => {
        const T = bqUnpriced(), pc = l.u === "%";
        const rr = row(), rn = sh.rows.length + 1, p = T ? null : (l.p == null ? null : r2(l.p)), v = T ? 0 : (p == null ? Math.round(l.amt) : Math.round(l.q * p * 100) / 100);
        const u = T && pc ? "مقطوع" : l.u, q = T && pc ? 1 : l.q;
        put(rr, "code", `${gc}.${li + 1}`, "code"); put(rr, "name", bqEN() ? (l.en || l.ar) : l.ar, "lbl"); if (c.en != null) put(rr, "en", l.en || "", "lbl_en");
        put(rr, "u", u, "txt_c"); put(rr, "q", q, Number.isInteger(q) ? "num" : "qty1");
        put(rr, "p", p, "num2");
        put(rr, "amt", T || p != null ? { f: `${L(c.q)}${rn}*${L(c.p)}${rn}`, v } : v, "num");
        put(rr, "basis", T ? "" : (l.basis || ""), "txt"); put(rr, "ref", T ? "" : (l.ref || ""), "txt");
        sh.add(fill(rr, "txt"));
        if (!first) first = rn; gsum += v;
      });
      const rt = row(), rn = sh.rows.length + 1;
      put(rt, "name", `إجمالي ${g.title}`, "lbl_b"); put(rt, "amt", { f: `SUM(${L(c.amt)}${first}:${L(c.amt)}${rn - 1})`, v: gsum }, "num_b");
      sh.add(fill(rt, "lbl_b")); sh.merges.push(`B${rn}:${L(c.amt - 1)}${rn}`, `${L(c.amt + 1)}${rn}:${last}${rn}`);
      return { cell: `${L(c.amt)}${rn}`, sum: gsum };
    };
    sec.groups.forEach((g, gi) => { const r = group(g, `${sec.no}.${gi + 1}`, 0); subs.push(r.cell); sum += r.sum; });
    const rT = row(), rn = sh.rows.length + 1;
    put(rT, "name", `إجمالي القسم ${sec.no}: ${sec.title}`, "tot_b"); put(rT, "amt", { f: `SUM(${subs.join(",")})`, v: sum }, "tot_n");
    sh.add(fill(rT, "tot_b"), 24); sh.merges.push(`B${rn}:${L(c.amt - 1)}${rn}`, `${L(c.amt + 1)}${rn}:${last}${rn}`);
    sh.blank();
    res[sec.id] = { cell: `${L(c.amt)}${rn}`, sum };
  });
  return res;
}

// heading rows and the frozen column header of a bill sheet
function boqHead(sh, R, k, title, K) {
  const std = BQ.STD[R.C.id] || BQ.STD.YE, EN = bqEN();
  sh.full(isVeh(R.t) ? `${title}، ${R.t.ar}، ${vehCap(R.n)}` : `${title}، ${R.t.ar}، ${fmt(R.n)} ${R.t.unit}، ${fmt(R.area)} م²`, "title", 28);
  if (bqUnpriced()) {
    sh.full(`${R.C.full}${k ? "، " + A.scopes[k] : ""}، التاريخ ${todayISO()}`, "subtitle", 22);
    sh.full("يدون المقدم سعر الوحدة بالريال السعودي شاملا التوريد والتركيب والتشغيل والاختبار وجميع الرسوم والضرائب، ويحسب الإجمالي آليا من الكمية في سعر الوحدة.", "note", 34);
    sh.blank();
    const H0 = { code: "الرمز", name: "البند", en: "Description", u: "الوحدة", q: "الكمية", p: "سعر الوحدة (ر.س)", amt: "الإجمالي (ر.س)", basis: "ملاحظات المقدم", ref: "العلامة التجارية وبلد المنشأ" };
    sh.freeze = sh.add(K.keys.map(k2 => [H0[k2], "hdr"]), 30);
    return;
  }
  sh.full(`${R.C.full}، ${R.loc.name}، مستوى ${R.lvl.name}${k ? "، " + A.scopes[k] : ""}، التاريخ ${todayISO()}`, "subtitle", 22);
  if (isVeh(R.t)) sh.full(`أسعار الوحدات بالريال السعودي بأسعار سنة ${A.baseYear}، شاملة التوريد والتحويل الطبي والتركيب والتسليم، وقبل الاحتياطي وتحديث الأسعار، وتسوية ذلك في ملخص الجدول. الكميات لكل سيارة من نموذج كراسة الإسعاف في البرنامج.`, "note", 30);
  else sh.full(`أسعار الوحدات بالريال السعودي بأسعار سنة ${A.baseYear} للمدن الرئيسية، شاملة التوريد والتركيب والتشغيل، وقبل معامل الموقع ونسبة نطاق العمل والتصميم والإشراف والاحتياطي، وتسوية ذلك في ملخص الجدول. مرجع كميات التجهيز: ${EN ? std[2] : std[0]}.`, "note", 30);
  sh.blank();
  const H = { code: "الرمز", name: "البند", en: "Description", u: "الوحدة", q: "الكمية", p: "سعر الوحدة (ر.س)", amt: "الإجمالي (ر.س)", basis: "أساس الكمية", ref: "الفئة والمرجع" };
  sh.freeze = sh.add(K.keys.map(k2 => [H[k2], "hdr"]), 30);
}

// summary of the bill and its reconciliation with the estimate total; refs are cells on this sheet or null (values only)
function boqSummary(sh, R, k, secs, res, K, full) {
  const { c, L, n } = K, last = L(n - 1), S = A.scope, col = R.cols[k], lf = R.loc.f, row = () => Array(n).fill(null);
  const put = (r, key, v, st) => { r[c[key]] = [v, st]; };
  const line = (code, label, v, note, st) => {
    const r = row(), rn = sh.rows.length + 1;
    put(r, "code", code, st === "tot" ? "tot_b" : "code"); put(r, "name", label, st === "tot" ? "tot_b" : "lbl");
    put(r, "amt", v, st === "tot" ? "tot_n" : (typeof v === "number" && v < 0 ? "neg" : "num")); put(r, "basis", note || "", st === "tot" ? "tot_b" : "txt");
    sh.add(r.map(z => z || [null, st === "tot" ? "tot_b" : "txt"]), st === "tot" ? 24 : 20);
    sh.merges.push(`B${rn}:${L(c.amt - 1)}${rn}`, `${L(c.amt + 1)}${rn}:${last}${rn}`);
    return `${L(c.amt)}${rn}`;
  };
  const r0 = sh.full("ملخص جدول الكميات", "section", 24);
  const hr = row(); put(hr, "code", "م", "hdr"); put(hr, "name", "البيان", "hdr"); put(hr, "amt", "القيمة (ر.س)", "hdr"); put(hr, "basis", "ملاحظات", "hdr");
  const rh = sh.add(hr.map(z => z || [null, "hdr"]), 24); sh.merges.push(`B${rh}:${L(c.amt - 1)}${rh}`, `${L(c.amt + 1)}${rh}:${last}${rh}`);
  const cells = []; let sum = 0;
  secs.forEach(s => {
    const r = res[s.id]; sum += r.sum;
    cells.push(line(String(s.no), s.title, r.cell ? { f: r.cell, v: r.sum } : Math.round(r.sum * 100) / 100, `عدد البنود: ${s.groups.reduce((t, g) => t + (g.sub ? g.sub.reduce((u, x) => u + x.lines.length, 0) : g.lines.length), 0)}`));
  });
  const tb = line("", bqUnpriced() ? "إجمالي العرض" : "إجمالي جداول الكميات", { f: `SUM(${cells.join(",")})`, v: sum }, bqUnpriced() ? "" : "أسعار المدن الرئيسية قبل معامل الموقع", "tot");
  if (bqUnpriced()) return;
  const W = secs.some(s => s.id === "works") && R.wk ? (k && R.rh ? R.rh[k] : R.wk) : null;
  if (W) {   // uncertainty of the works, as on the works screen
    const SIM = WK.simulate(W, lf, A.works.risks, A.works.spread);
    sh.blank(); sh.full("تحليل عدم اليقين للأعمال الإنشائية (محاكاة مونت كارلو 4,000 حالة)", "section", 24);
    [["P10", SIM.p10, "حد 10%"], ["P50", SIM.p50, "احتمال 50%"], ["P80", SIM.p80, "احتمال 80%"], ["P90", SIM.p90, "حد 90%"]].forEach(([c2, v, t]) => line(c2, t, Math.round(v), "بعد معامل الموقع"));
    SIM.ev.forEach(e => line("", e.ar, Math.round(e.ev), `احتمال ${Math.round(e.p * 100)}%، أثر ${(e.i * 100).toFixed(1)}%`));
    line("", "مجموع القيمة المتوقعة للمخاطر", Math.round(SIM.evTot), "", "tot");
  }
  if (!full) return;
  sh.blank();
  sh.full("التسوية مع الإجمالي التقديري للمشروع", "section", 24);
  const adj = [], has = id => secs.some(s => s.id === id);
  if (has("works") && lf !== 1) adj.push([`أثر معامل الموقع ${lf.toFixed(2)} على الأعمال`, (col.b + col.x) * (1 - 1 / lf), R.loc.name]);
  if (k && (has("med") || has("ffe"))) { const E0 = R.bq ? R.bq.e : R.oldE, F0 = R.bq ? R.bq.f : R.oldF;
    adj.push([`نسبة التجهيز ضمن ${A.scopes[k]}`, (R.pk.e ? col.e - E0 : 0) + (R.pk.f ? col.ff - F0 : 0), `الأجهزة الطبية ${pct(S.eq[k])}، الأثاث وتقنية المعلومات ${pct(S.ffe[k])}`]); }
  if (col.s) adj.push([`التصميم والإشراف (${pct(S.soft[k])} من الأعمال)`, col.s, ""]);
  if (col.c && isVeh(R.t)) adj.push(["الاحتياطي", col.c, `${pct(S.cont[0])} من قيمة التوريد`]);
  else if (col.c) adj.push(["الاحتياطي", col.c, `الأعمال الإنشائية ${pct(S.cont[k])}${R.dcr ? `، احتياطي التصميم ${pct(R.dcr)}` : ""}، الأجهزة والأثاث ${pct(S.cont[0])}`]);
  if (Math.abs(col.escv) >= 1) adj.push([`تحديث الأسعار بالمؤشرات والتصعيد حتى سنة ${Number(inp.year) || A.baseYear}`, col.escv, R.IX && R.IX.on ? (isVeh(R.t) || !(col.b + col.x > 0) ? "مؤشر أسعار الأجهزة الطبية" : "الرقم القياسي لتكاليف البناء ومؤشر أسعار الأجهزة الطبية") : `${pct(A.esc)} سنويا`]);
  const known = sum + adj.reduce((t, a) => t + a[1], 0), diff = col.total - known;
  if (Math.abs(diff) >= 1) adj.push(["فروق تقريب الكميات والأسعار", diff, "بيان داخلي للمطابقة وليس بندا ماليا: تقريب الكمية إلى رقم عشري واحد وسعر الوحدة إلى هللتين"]);
  const ac = adj.map((a, i) => line(String(i + 1), a[0], Math.round(a[1] * 100) / 100, a[2]));
  line("", "الإجمالي التقديري للمشروع", { f: `SUM(${[tb].concat(ac).join(",")})`, v: Math.round(col.total * 100) / 100 }, "يطابق الإجمالي في الحاسبة وعرض السعر", "tot");
}

// the bill as one or more sheets for the selection sel ("all", "split", "works", "equip", "med", "ffe")
function boqBook(R, k, sel) {
  const all = boqSections(R, k), want = { works: ["works"], equip: ["med", "ffe"], med: ["med"], ffe: ["ffe"] }[sel];
  const secs = want ? all.filter(s => want.includes(s.id)) : all;
  if (!secs.length) return [];
  const K = boqCols(), full = !want, notes = [];
  if (bqUnpriced()) notes.push("الكميات تقريبية، ويحاسب المقاول على الكميات المنفذة فعلا وفق المخططات المعتمدة وشروط العقد. أي بند لم يسعر يعد محملا على بقية البنود.");
  else {
  if (secs.some(s => s.id === "works")) notes.push(`الكميات تقديرية من البرنامج الوظيفي وهندسة مبنى افتراضية، وتستبدل بكميات المخططات المعتمدة عند توفرها. ${A.works && A.works.srcDefault ? "أسعار الأعمال: " + A.works.srcDefault + "." : ""}`);
  if (secs.some(s => s.id !== "works")) notes.push("كميات التجهيز من نسب تخطيطية قابلة للتعديل، وتراجع مع البرنامج الوظيفي المعتمد قبل الطرح.");
  }
  const tail = sh => { notes.forEach(t => sh.full(t, "note", 20)); };
  if (sel !== "split") {
    const sh = sheetBuilder("جدول الكميات", K.widths);
    boqHead(sh, R, k, full ? "جدول الكميات الشامل" : secs.map(s => "جدول كميات " + s.title).join(" و"), K);
    const res = boqWrite(sh, secs, K);
    boqSummary(sh, R, k, secs, res, K, full); sh.blank(); tail(sh);
    return [sh];
  }
  const out = secs.map(s => {
    const sh = sheetBuilder(s.sheet, K.widths);
    boqHead(sh, R, k, "جدول كميات " + s.title, K);
    const res = boqWrite(sh, [s], K);
    s._sum = res[s.id].sum; tail(sh);
    return sh;
  });
  const sm = sheetBuilder("ملخص جدول الكميات", K.widths);
  boqHead(sm, R, k, "ملخص جدول الكميات الشامل", K);
  sm.rows.pop(); sm.freeze = 0;
  const res = {}; secs.forEach(s => { res[s.id] = { cell: null, sum: s._sum }; });
  boqSummary(sm, R, k, secs, res, K, true); sm.blank(); tail(sm);
  return [sm].concat(out);
}

// the bill of quantities content selector, shown next to each Excel export of a bill
function fillBqx() {
  document.querySelectorAll("select[data-bqp]").forEach(el => {
    if (!el.options.length) el.innerHTML = BQP.map(([k2, lab]) => `<option value="${k2}">${esc(lab)}</option>`).join("");
    el.value = bqUnpriced() ? "u" : "p";
  });
  const v = bqxSel();
  document.querySelectorAll("select[data-bqx]").forEach(el => {
    if (!el.options.length) el.innerHTML = BQX.map(([k2, lab]) => `<option value="${k2}">${esc(lab)}</option>`).join("");
    el.value = v;
  });
}
document.addEventListener("change", e => {
  const el = e.target; if (!el || !el.matches || !el.matches("select[data-bqx]")) return;
  inp.bqx = BQX.some(o => o[0] === el.value) ? el.value : "all"; save(KEY_I, inp); fillBqx();
});
document.addEventListener("change", e => {
  const el = e.target; if (!el || !el.matches || !el.matches("select[data-bqp]")) return;
  inp.bqp = el.value === "u" ? "u" : "p"; save(KEY_I, inp); fillBqx();
});
fillBqx();

/* ---------------- confirmation of quantities and prices (final estimate) ----------------
   Two locked Excel templates built for each project. They follow RICS NRM2 practice (a coded bill whose items others
   measure or price without changing them) and AACE 34R-05 (every quantity and price keeps its basis): the designer fills
   the quantities measured from the drawings with the drawing number and revision, and each bidder fills unit prices with
   the quotation reference and date. Uploading a filled template confirms those lines; a line counts half for a sourced
   quantity and half for a sourced price, and only while the value in the estimate still equals the sourced one. */
const CF_SIG = "FP-CF";
const TT = (ar, en) => (bqEN() ? en : ar);
const cfNum = v => (v === null || v === undefined || v === "" ? null : typeof v === "number" ? v : Number(String(v).replace(/[,\s]/g, "")));
const cfStr = v => (v === null || v === undefined ? "" : String(v).trim());
// an Excel date serial or typed text as YYYY-MM-DD
const cfDate = v => { if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10);
  const s = cfStr(v), m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/) || s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (!m) return ""; const [y, mo, d] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };

// reads an .xlsx file into {sheets: [{name, get(ref)}]}, inflating with the browser's own stream
async function cfReadXlsx(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder();
  let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("zip");
  const n = dv.getUint16(e + 10, true), ents = {}; let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("zip");
    const m = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    ents[dec.decode(u8.subarray(p + 46, p + 46 + nl))] = { m, cs, off: dv.getUint32(p + 42, true) }; p += 46 + nl + xl + cl;
  }
  const read = async name => {
    const z = ents[name]; if (!z) return null;
    const st = z.off + 30 + dv.getUint16(z.off + 26, true) + dv.getUint16(z.off + 28, true), raw = u8.slice(st, st + z.cs);
    if (z.m === 0) return dec.decode(raw);
    if (z.m !== 8 || typeof DecompressionStream !== "function") throw new Error("zip");
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  };
  const X = t => new DOMParser().parseFromString(t || "<x/>", "application/xml"), tags = (d, t) => Array.from(d.getElementsByTagNameNS("*", t));
  const wb = X(await read("xl/workbook.xml")), rels = X(await read("xl/_rels/workbook.xml.rels")), sst = [], tgt = {};
  { const t = await read("xl/sharedStrings.xml"); if (t) tags(X(t), "si").forEach(si => sst.push(tags(si, "t").map(x => x.textContent).join(""))); }
  tags(rels, "Relationship").forEach(r => { tgt[r.getAttribute("Id")] = r.getAttribute("Target"); });
  const sheets = [];
  for (const sEl of tags(wb, "sheet")) {
    const rid = sEl.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || sEl.getAttribute("r:id");
    const t = String(tgt[rid] || "").replace(/^\//, "").replace(/^xl\//, ""), txt = await read("xl/" + t); if (!txt) continue;
    const cells = {};
    tags(X(txt), "c").forEach(c => {
      const r = c.getAttribute("r"), ty = c.getAttribute("t"), v = tags(c, "v")[0]; let val = null;
      if (ty === "s") val = v ? sst[Number(v.textContent)] : null;
      else if (ty === "inlineStr") val = tags(c, "t").map(x => x.textContent).join("");
      else if (ty === "str" || ty === "e") val = v ? v.textContent : null;
      else if (ty === "b") val = v ? v.textContent === "1" : null;
      else val = v && v.textContent !== "" ? Number(v.textContent) : null;
      if (r) cells[r] = val;
    });
    sheets.push({ name: sEl.getAttribute("name"), get: ref => (cells[ref] === undefined ? null : cells[ref]) });
  }
  return { sheets };
}

// builds the template sheets. kind "q": quantities for the designer, "p": unit prices for a bidder.
// lines: [{key, ar, en, u, q, grp}] in order; info: {t, sector, title, sub}
function cfBook(kind, lines, info) {
  const EN = bqEN(), Q = kind === "q";
  const keys = Q ? ["code", "name", "u", "q", "dwg", "rev", "note", "key"] : ["code", "name", "u", "q", "p", "amt", "brand", "note", "key"];
  const W = { code: 9, name: 52, u: 9, q: 14, dwg: 18, rev: 11, note: 28, key: 16, p: 16, amt: 17, brand: 26 };
  const sh = sheetBuilder(Q ? "قالب الكميات" : "قالب الأسعار", keys.map(k => W[k]));
  const c = {}; keys.forEach((k, i) => { c[k] = i; });
  const n = keys.length, L = i => String.fromCharCode(65 + i), lastVis = L(n - 2), row = () => Array(n).fill(null);
  sh.hide = [c.key]; sh.protect = true; sh.rtl = !EN; sh.dv = [];
  sh.full(info.title, "title", 28);
  sh.full(info.sub, "subtitle", 22);
  sh.full(Q ? "يعبئ المصمم أو مهندس الحصر الخلايا الملونة فقط: الكمية المحصورة من المخططات المعتمدة لكل بند، ورقم المخطط ونسخته، وفق قواعد الحصر في عقد التصميم. البند الذي لا يخص المشروع يترك فارغا. لا تعدل البنود ولا ترتيبها، ثم يرفع الملف في التطبيق من شاشة المخرجات."
    : "يعبئ المقدم الخلايا الملونة فقط: سعر الوحدة بالريال السعودي شاملا التوريد والتركيب والتشغيل والاختبار وجميع الرسوم والضرائب، والعلامة التجارية وبلد المنشأ. البند غير المسعر يترك فارغا. لا تعدل البنود ولا الكميات، ثم يرفع الملف في التطبيق من شاشة المخرجات.", "note", 46);
  sh.blank();
  const head = {}, hd = (id, label) => {
    const r = row(); r[0] = [label, "lbl_b"]; r[1] = [null, "lbl_b"]; r[2] = [null, "lbl_b"]; r[3] = ["", "in_head"];
    for (let i = 4; i < n - 1; i++) r[i] = [null, "in_head"];
    const rn = sh.add(r, 24); sh.merges.push(`A${rn}:C${rn}`, `D${rn}:${lastVis}${rn}`); head[id] = `D${rn}`;
  };
  if (Q) { hd("by", "الجهة المعدة للحصر"); hd("eng", "المهندس المسؤول"); }
  else { hd("by", "اسم المقدم"); hd("ref", "رقم العرض"); hd("at", "تاريخ العرض (YYYY-MM-DD)"); hd("valid", "مدة صلاحية العرض بالأيام"); }
  sh.blank();
  const H = { code: "الرمز", name: "البند", u: "الوحدة", q: Q ? "الكمية من المخططات" : "الكمية", dwg: "رقم المخطط", rev: "نسخة المخطط", note: "ملاحظات", key: "المعرف", p: "سعر الوحدة (ر.س)", amt: "الإجمالي (ر.س)", brand: "العلامة التجارية وبلد المنشأ" };
  sh.freeze = sh.add(keys.map(k => [H[k], "hdr"]), 30);
  let r0 = 0, r1 = 0, gi = 0, li = 0, grp = null;
  lines.forEach(l => {
    if (l.grp !== grp) { grp = l.grp; gi++; li = 0;
      const rg = row(); rg[0] = [String(gi), "cat_c"]; rg[1] = [grp, "cat"]; for (let i = 2; i < n; i++) rg[i] = [null, "cat"];
      const rn = sh.add(rg, 22); sh.merges.push(`B${rn}:${lastVis}${rn}`); }
    li++;
    const r = row(), rn = sh.rows.length + 1;
    r[c.code] = [`${gi}.${li}`, "code"]; r[c.name] = [EN ? (l.en || l.ar) : l.ar, "lbl"]; r[c.u] = [l.u, "txt_c"]; r[c.key] = [l.key, "txt"];
    if (Q) { const pv = info.pre && info.pre[l.key];
      r[c.q] = [pv ? Math.round(pv.q * 100) / 100 : null, "in_num"]; r[c.dwg] = [pv ? pv.dwg || null : null, "in_txt_c"]; r[c.rev] = [pv ? pv.rev || null : null, "in_txt_c"]; r[c.note] = [pv ? pv.note || null : null, "in_txt"]; }
    else { const q = Math.round(l.q * 100) / 100; r[c.q] = [q, Number.isInteger(q) ? "num" : "qty1"]; r[c.p] = [null, "in_num"];
      r[c.amt] = [{ f: `IF(${L(c.p)}${rn}="","",${L(c.q)}${rn}*${L(c.p)}${rn})`, v: 0 }, "num"]; r[c.brand] = [null, "in_txt"]; r[c.note] = [null, "in_txt"]; }
    sh.add(r); if (!r0) r0 = rn; r1 = rn;
  });
  const vc = Q ? c.q : c.p;
  sh.dv.push({ ref: `${L(vc)}${r0}:${L(vc)}${r1}`, title: "قيمة غير صحيحة", msg: "أدخل رقما يساوي صفرا أو أكبر" });
  if (!Q) { const rt = row(), rn = sh.rows.length + 1; rt[c.name] = ["إجمالي العرض", "tot_b"]; for (let i = 0; i < n; i++) if (!rt[i]) rt[i] = [null, "tot_b"];
    rt[c.amt] = [{ f: `SUM(${L(c.amt)}${r0}:${L(c.amt)}${r1})`, v: 0 }, "tot_n"]; sh.add(rt, 24); sh.merges.push(`A${rn}:${L(c.amt - 1)}${rn}`); }
  const cols = {}; keys.forEach(k => { cols[k] = L(c[k]); });
  const meta = sheetBuilder("بيانات القالب", [12, 90]); meta.hiddenSheet = true; meta.protect = true;
  meta.add([[CF_SIG, "txt"], [JSON.stringify({ v: 1, kind, t: info.t, sector: info.sector, k: info.k || 0, at: todayISO(), sheet: sh.name, cols, head, r0, r1 }), "txt"]]);
  return [sh, meta];
}

// reads a filled template; returns {kind, head, rows, err: [messages]}
function cfParse(wb, want) {
  const ms = wb.sheets.find(s => s.get("A1") === CF_SIG);
  const bad = msg => ({ err: [msg] });
  if (!ms) return bad(TT("الملف ليس قالب تأكيد من التطبيق. نزل القالب من شاشة المخرجات وعبئه ثم ارفعه.", "This file is not a confirmation template from the app. Download the template from the deliverables page, fill it and upload it."));
  let M; try { M = JSON.parse(ms.get("B1")); } catch (e) { return bad(TT("بيانات القالب تالفة. نزل قالبا جديدا.", "The template data is damaged. Download a new template.")); }
  if (M.t !== want.t || M.sector !== want.sector) return bad(TT(`القالب لمشروع آخر (${M.t}). نزل قالب هذا المشروع.`, `The template belongs to another project (${M.t}). Download this project's template.`));
  const sh = wb.sheets.find(s => s.name === M.sheet) || wb.sheets[0], C = M.cols, head = {};
  Object.keys(M.head || {}).forEach(k => { head[k] = sh.get(M.head[k]); });
  const rows = [], err = [], miss = [], neg = [];
  for (let r = M.r0; r <= M.r1; r++) {
    const key = cfStr(sh.get(C.key + r)); if (!key) continue;
    const code = cfStr(sh.get(C.code + r)), name = cfStr(sh.get(C.name + r));
    if (M.kind === "q") {
      const raw = sh.get(C.q + r); if (raw === null || raw === "") continue;
      const q = cfNum(raw); if (q == null || !isFinite(q) || q < 0) { neg.push(code); continue; }
      const dwg = cfStr(sh.get(C.dwg + r)); if (!dwg) { miss.push(code); continue; }
      rows.push({ key, code, name, q, dwg, rev: cfStr(sh.get(C.rev + r)), note: cfStr(sh.get(C.note + r)) });
    } else {
      const raw = sh.get(C.p + r); if (raw === null || raw === "") continue;
      const p = cfNum(raw); if (p == null || !isFinite(p) || p < 0) { neg.push(code); continue; }
      rows.push({ key, code, name, p, brand: cfStr(sh.get(C.brand + r)), note: cfStr(sh.get(C.note + r)) });
    }
  }
  const list = a => a.slice(0, 12).join("، ") + (a.length > 12 ? TT(` و${a.length - 12} غيرها`, ` and ${a.length - 12} more`) : "");
  if (neg.length) err.push(TT(`قيم غير صحيحة في البنود: ${list(neg)}.`, `Invalid values in items: ${list(neg)}.`));
  if (miss.length) err.push(TT(`كميات بدون رقم مخطط في البنود: ${list(miss)}. كل كمية تحتاج رقم المخطط الذي حصرت منه.`, `Quantities without a drawing number in items: ${list(miss)}. Every quantity needs the drawing it was measured from.`));
  if (M.kind === "q") {
    head.by = cfStr(head.by); head.eng = cfStr(head.eng);
    if (!head.by) err.push(TT("اكتب الجهة المعدة للحصر في أعلى القالب.", "Enter who prepared the take-off at the top of the template."));
  } else {
    head.by = cfStr(head.by); head.ref = cfStr(head.ref); head.at = cfDate(head.at); head.valid = cfNum(head.valid);
    if (!head.by) err.push(TT("اكتب اسم المقدم في أعلى القالب.", "Enter the bidder's name at the top of the template."));
    if (!head.ref) err.push(TT("اكتب رقم العرض في أعلى القالب.", "Enter the quotation number at the top of the template."));
    if (!head.at) err.push(TT("اكتب تاريخ العرض بالشكل YYYY-MM-DD.", "Enter the quotation date as YYYY-MM-DD."));
  }
  if (!rows.length && !err.length) err.push(M.kind === "q" ? TT("القالب لا يحوي أي كمية معبأة.", "The template has no quantities filled in.") : TT("القالب لا يحوي أي سعر معبأ.", "The template has no prices filled in."));
  return { kind: M.kind, k: M.k || 0, head, rows, err };
}

// offer state shared by the hospital and education pricers: S = {qs, offers, meth, applied}
const CF_METH = [["avg", "متوسط العروض", "Average of the quotations"], ["min", "أقل عرض", "Lowest quotation"], ["last", "آخر عرض", "Latest quotation"]];
function cfLive(o) { return !o.valid || !o.at || Date.parse(o.at) + Number(o.valid) * 864e5 >= Date.parse(todayISO()); }
// the price of each key from the quotations still valid, by the chosen method
function cfPriceMap(S) {
  const by = {}, offers = (S.offers || []).filter(cfLive).sort((a, b) => (a.at || "").localeCompare(b.at || "") || a.id - b.id);
  offers.forEach(o => Object.keys(o.p || {}).forEach(k => { (by[k] = by[k] || []).push(Number(o.p[k])); }));
  const out = {};
  Object.keys(by).forEach(k => { const v = by[k];
    out[k] = S.meth === "min" ? Math.min(...v) : S.meth === "last" ? v[v.length - 1] : Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) / 100; });
  return out;
}
// share of a line that is confirmed: half for a sourced quantity, half for a sourced price, while the estimate still uses them
function cfShare(S, live, key, q, p) {
  if (!S) return 0;
  const qs = S.qs && S.qs[key], lp = live[key];
  return (qs && Math.abs(Number(qs.v) - q) < 1e-6 ? 0.5 : 0) + (lp != null && Math.abs(lp - p) < 0.005 ? 0.5 : 0);
}
// the offers and quantity sources as HTML for the confirmation card; acts: data-cfx="del:<id>" and "clearq"
function cfStatusHtml(S, conf, nLines) {
  const qn = Object.keys(S.qs || {}).length, qby = [...new Set(Object.values(S.qs || {}).map(x => x.by))].filter(Boolean);
  const offers = (S.offers || []).slice().sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  let h = `<p class="cf-st" data-no-tr>${TT(`القيمة المؤكدة بمصادر <b>${Math.floor(conf * 100 + 1e-9)}%</b>. البنود في القالب ${fmt(nLines)}، والمؤكدة كمياتها من المخططات ${fmt(qn)}${qby.length ? ` (${esc(qby.join("، "))})` : ""}.`,
    `Value confirmed with sources <b>${Math.floor(conf * 100 + 1e-9)}%</b>. Template items ${fmt(nLines)}, quantities confirmed from drawings ${fmt(qn)}${qby.length ? ` (${esc(qby.join(", "))})` : ""}.`)}</p>`;
  if (offers.length) h += `<div class="tablewrap"><table class="bq-table cf-tb" data-no-tr><thead><tr><th>${TT("المقدم", "Bidder")}</th><th>${TT("رقم العرض", "Quotation")}</th><th>${TT("التاريخ", "Date")}</th><th class="n">${TT("البنود المسعرة", "Priced items")}</th><th>${TT("الحالة", "Status")}</th><th></th></tr></thead><tbody>${offers.map(o => `<tr><td>${esc(o.by)}</td><td>${esc(o.ref)}</td><td class="num">${esc(o.at || "")}</td><td class="n">${fmt(Object.keys(o.p || {}).length)}</td><td>${cfLive(o) ? TT("ساري", "Valid") : `<b class="cf-exp">${TT("منتهي الصلاحية", "Expired")}</b>`}</td><td><button type="button" class="linkbtn" data-cfx="del:${esc(o.id)}">${TT("حذف", "Delete")}</button></td></tr>`).join("")}</tbody></table></div>`;
  if (qn) h += `<button type="button" class="linkbtn" data-cfx="clearq">${TT("إلغاء الكميات المرفوعة", "Remove the uploaded quantities")}</button>`;
  return h;
}
// result of an upload: errors reject the whole file; warnings list quantities far from the programme estimate
function cfResultHtml(res) {
  if (!res) return "";
  if (res.err && res.err.length) return `<div class="cf-res bad" role="alert" data-no-tr><b>${TT("لم يرفع الملف", "The file was not uploaded")}</b><ul>${res.err.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div>`;
  return `<div class="cf-res ok" role="status" data-no-tr><b>${esc(res.msg)}</b>${res.warn && res.warn.length ? `<p>${TT("كميات تختلف كثيرا عن تقدير البرنامج الوظيفي (أقل من النصف أو أكثر من الضعف)، راجعها مع المصمم:", "Quantities far from the programme estimate (under half or over double), review them with the designer:")}</p><ul>${res.warn.slice(0, 15).map(w => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}${res.skip ? `<p>${TT(`بنود لم تعد في المشروع وتم تجاهلها: ${res.skip}.`, `Items no longer in the project, ignored: ${res.skip}.`)}</p>` : ""}</div>`;
}

// ---------------- for the reviewer: drawing revisions and the items that carry the value ----------------
// unit price of each template key in the current bills (works at the price of the bill, equipment at its unit price)
function rvPrices(R) {
  const P = {}, k = Number(inp.scope) | 0, W = R.wk ? (k && R.rh ? R.rh[k] : R.wk) : null, pre = k ? "r:" : "w:";
  if (W) W.lines.forEach(l => { P[pre + l.id] = { p: l.p, ar: l.ar, en: l.en, u: l.u, g: WK.DISC[l.d] ? (bqEN() ? WK.DISC[l.d].en : WK.DISC[l.d].ar) : "" }; });
  if (R.bq) R.bq.r.lines.forEach(l => { P["e:" + l.key] = { p: l.up, ar: l.ar, en: l.en || l.ar, u: bqEN() ? "No." : "عدد", g: BQ.D[l.dep] ? BQ.D[l.dep][bqEN() ? 1 : 0] : "" }; });
  return P;
}
// the last quantities upload against the quantities confirmed before it: changed, new and absent items, with the value
// of each change at the unit price of the bill
function rvRevision(S, R) {
  const up = (S.qh || [])[S.qh.length - 1]; if (!up) return null;
  const P = rvPrices(R), rows = [];
  Object.keys(up.rows).forEach(k => { const x = up.rows[k], pr = P[k] || {}, dq = x.ov == null ? x.v : x.v - x.ov;
    rows.push({ k, ar: pr.ar || k, en: pr.en, u: pr.u || "", g: pr.g || "", d: x.d, from: x.ov == null ? "" : x.or, to: x.r, ov: x.ov, nv: x.v, dq, dv: dq * (pr.p || 0),
      st: x.ov == null ? "new" : Math.abs(dq) < 1e-9 ? "same" : dq > 0 ? "up" : "down" }); });
  Object.keys(up.gone || {}).forEach(k => { const x = up.gone[k], pr = P[k] || {};
    rows.push({ k, ar: pr.ar || k, en: pr.en, u: pr.u || "", g: pr.g || "", d: x.od, from: x.or, to: "", ov: x.ov, nv: null, dq: -x.ov, dv: -x.ov * (pr.p || 0), st: "gone" }); });
  rows.sort((a, b) => (b.st === "gone") - (a.st === "gone") || Math.abs(b.dv) - Math.abs(a.dv) || a.ar.localeCompare(b.ar));   // missing items first
  const cnt = st => rows.filter(r => r.st === st).length, prev = S.qh.length > 1 ? S.qh[S.qh.length - 2] : null;
  return { up, prev, rows, n: { up: cnt("up"), down: cnt("down"), nw: cnt("new"), gone: cnt("gone"), same: cnt("same") }, dv: rows.filter(r => r.st !== "gone").reduce((a, r) => a + r.dv, 0) };
}
const RV_ST = { up: ["زادت", "Up"], down: ["نقصت", "Down"], new: ["أول رفع", "First upload"], gone: ["لم ترد في النسخة الجديدة", "Missing from the new revision"], same: ["بدون تغيير", "No change"] };
const fmtS = v => (v > 0 ? "+" : v < 0 ? "-" : "") + fmt(Math.abs(v));
const fmtQ = v => v == null ? "" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);
function rvRevisionHtml(S, R) {
  const C = rvRevision(S, R); if (!C) return `<p class="hint">${TT("تظهر المقارنة بعد رفع قالب كميات. عند رفع قالب من نسخة جديدة للمخطط تقارن كمياته بالكميات المؤكدة قبله.", "The comparison shows after a quantities template is uploaded. A template from a new drawing revision is compared with the quantities confirmed before it.")}</p>`;
  const EN = bqEN(), ch = C.rows.filter(r => r.st !== "same"), n = C.n;
  const head = TT(`آخر رفع: ${esc(C.up.by)} بتاريخ ${esc(C.up.at)}${C.prev ? `، مقارنة بالكميات المؤكدة قبله (آخرها رفع ${esc(C.prev.by)} بتاريخ ${esc(C.prev.at)})` : "، وهو أول رفع لهذا المشروع"}.`,
    `Last upload: ${esc(C.up.by)} on ${esc(C.up.at)}${C.prev ? `, against the quantities confirmed before it (last upload ${esc(C.prev.by)} on ${esc(C.prev.at)})` : ", the first upload of this project"}.`);
  const sum = TT(`زادت ${fmt(n.up)}، نقصت ${fmt(n.down)}، أول رفع ${fmt(n.nw)}، لم ترد في النسخة الجديدة ${fmt(n.gone)}، بدون تغيير ${fmt(n.same)}. أثر التغيير على قيمة الجدول ${fmtS(C.dv)} ر.س.`,
    `Up ${fmt(n.up)}, down ${fmt(n.down)}, first upload ${fmt(n.nw)}, missing from the new revision ${fmt(n.gone)}, no change ${fmt(n.same)}. Effect on the bill value ${fmtS(C.dv)} SAR.`);
  if (!ch.length) return `<p class="cf-st" data-no-tr>${head} ${sum}</p>`;
  const rows = ch.slice(0, 80).map(r => `<tr class="rv-${r.st}"><td>${esc(EN ? r.en || r.ar : r.ar)}<div class="hint">${esc(r.g)}</div></td><td class="ltr">${esc(r.d || "")}</td><td class="ltr">${esc(r.from || "")}${r.from || r.to ? " &rarr; " : ""}${esc(r.to || "")}</td>
    <td class="n">${fmtQ(r.ov)}</td><td class="n">${fmtQ(r.nv)}</td><td class="n">${esc(r.u)}</td><td class="n">${r.st === "new" ? "" : fmtS(r.dv)}</td><td>${TT(RV_ST[r.st][0], RV_ST[r.st][1])}</td></tr>`).join("");
  return `<p class="cf-st" data-no-tr>${head} ${sum}</p><div class="tablewrap"><table class="bq-table rv-tb" data-no-tr><thead><tr><th>${TT("البند", "Item")}</th><th>${TT("المخطط", "Drawing")}</th><th>${TT("النسخة", "Revision")}</th><th class="n">${TT("السابقة", "Before")}</th><th class="n">${TT("الجديدة", "New")}</th><th class="n">${TT("الوحدة", "Unit")}</th><th class="n">${TT("أثر القيمة (ر.س)", "Value effect (SAR)")}</th><th>${TT("الحالة", "Status")}</th></tr></thead><tbody>${rows}</tbody></table></div>${ch.length > 80 ? `<p class="hint">${TT(`يظهر أكبر 80 تغييرا من ${fmt(ch.length)}، والكل في ملف Excel.`, `The 80 largest of ${fmt(ch.length)} changes are shown; all are in the Excel file.`)}</p>` : ""}`;
}
// Pareto: the few items that carry most of the value, with the evidence behind their quantity and price
const RV_Q = { drw: ["من المخطط", "Drawing"], std: ["معيار منشور", "Published standard"], team: ["تقدير", "Estimate"] };
const RV_E = ["تقدير", "Estimate"], RV_P = { quote: ["عرض مورد", "Quotation"], guide: ["سعر معلن", "Published price"], team: RV_E };
function rvPareto(R) {
  const L = boeLines(R, Number(inp.scope) | 0).slice().sort((a, b) => b.v - a.v), tot = L.reduce((a, l) => a + l.v, 0);
  let cum = 0; const top = [];
  for (const l of L) { if (top.length >= 60 || (cum >= 0.8 * tot && top.length >= 10)) break; cum += l.v; top.push(Object.assign({}, l, { sh: tot ? l.v / tot : 0, cum: tot ? cum / tot : 0 })); }
  const qd = top.filter(l => l.qb === "drw").length, pq = top.filter(l => l.pb === "quote").length;
  return { top, tot, n: L.length, cum: tot ? cum / tot : 0, qd, pq };
}
function rvParetoHtml(R) {
  const X = rvPareto(R); if (!X.top.length) return `<p class="hint">${TT("لا توجد بنود تفصيلية لهذا المشروع.", "This project has no detailed items.")}</p>`;
  const EN = bqEN(), p1 = v => (v * 100).toFixed(1) + "%";
  const rows = X.top.map((l, i) => `<tr${l.qb === "drw" && l.pb === "quote" ? ' class="rv-ok"' : ""}><td class="n">${i + 1}</td><td>${esc(l.ar)}<div class="hint">${esc(l.d)}</div></td><td class="n">${fmtQ(l.q)} ${esc(l.u)}</td><td class="n">${fmt(l.p)}</td><td class="n">${fmt(l.v)}</td><td class="n">${p1(l.sh)}</td><td class="n">${p1(l.cum)}</td><td>${TT(RV_Q[l.qb][0], RV_Q[l.qb][1])}</td><td>${TT((RV_P[l.pb] || RV_P.team)[0], (RV_P[l.pb] || RV_P.team)[1])}</td></tr>`).join("");
  return `<p class="cf-st" data-no-tr>${TT(`${fmt(X.top.length)} بندا من أصل ${fmt(X.n)} تحمل ${p1(X.cum)} من قيمة الجدول. منها ${fmt(X.qd)} مؤكدة الكمية من المخططات و${fmt(X.pq)} مؤكدة السعر بعروض أسعار. تبدأ المراجعة بها، وطلب عروض أسعارها أولى خطوات التحقق.`,
    `${fmt(X.top.length)} of ${fmt(X.n)} items carry ${p1(X.cum)} of the bill value; ${fmt(X.qd)} have quantities confirmed from drawings and ${fmt(X.pq)} prices confirmed by quotations. Review starts with them, and quotations for them are the first check of the estimate.`)}</p>
    <div class="tablewrap"><table class="bq-table rv-tb" data-no-tr><thead><tr><th class="n">#</th><th>${TT("البند", "Item")}</th><th class="n">${TT("الكمية", "Quantity")}</th><th class="n">${TT("سعر الوحدة", "Unit price")}</th><th class="n">${TT("القيمة (ر.س)", "Value (SAR)")}</th><th class="n">${TT("النسبة", "Share")}</th><th class="n">${TT("التراكمي", "Cumulative")}</th><th>${TT("مصدر الكمية", "Quantity source")}</th><th>${TT("مصدر السعر", "Price source")}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
// both lists in one workbook for the reviewer
function rvBook(R) {
  const S = cfState(), C = rvRevision(S, R), X = rvPareto(R), date = todayISO(), sheets = [];
  const s1 = sheetBuilder("أكبر البنود", [6, 46, 14, 9, 14, 16, 10, 10, 16, 22]);
  xlBrand(s1, "قائمة أكبر البنود للمراجع", `${R.t.ar}، ${R.C.full}، ${date}`);
  s1.full(`${X.top.length} بندا من أصل ${X.n} تحمل ${(X.cum * 100).toFixed(1)}% من قيمة الجدول (${fmt(X.tot)} ر.س قبل معامل الموقع والاحتياطي). منها ${X.qd} مؤكدة الكمية من المخططات و${X.pq} مؤكدة السعر بعروض أسعار.`, "note", 34);
  s1.add(["#", "البند", "التخصص أو القسم", "الوحدة", "الكمية", "سعر الوحدة", "النسبة", "التراكمي", "مصدر الكمية", "مصدر السعر"].map(h => [h, "hdr"]), 30);
  X.top.forEach((l, i) => s1.add([[i + 1, "int"], [l.ar, "lbl"], [l.d, "txt"], [l.u, "txt_c"], [Math.round(l.q * 100) / 100, "qty1"], [Math.round(l.p), "num"], [l.sh, "pct1"], [l.cum, "pct1"], [RV_Q[l.qb][0], "txt_c"], [(RV_P[l.pb] || RV_P.team)[0], "txt_c"]]));
  xlFoot(s1); sheets.push(s1);
  if (C) {
    const s2 = sheetBuilder("مقارنة نسخ المخططات", [46, 18, 14, 12, 12, 9, 16, 24]);
    xlBrand(s2, "مقارنة كميات نسخ المخططات", `${R.t.ar}، آخر رفع ${C.up.by} بتاريخ ${C.up.at}`);
    s2.full(`زادت ${C.n.up}، نقصت ${C.n.down}، أول رفع ${C.n.nw}، لم ترد في النسخة الجديدة ${C.n.gone}، بدون تغيير ${C.n.same}. أثر التغيير على قيمة الجدول ${fmtS(C.dv)} ر.س بأسعار الوحدات في الجدول.`, "note", 30);
    s2.add(["البند", "المخطط", "النسخة", "الكمية السابقة", "الكمية الجديدة", "الوحدة", "أثر القيمة (ر.س)", "الحالة"].map(h => [h, "hdr"]), 30);
    C.rows.forEach(r => s2.add([[r.ar, "lbl"], [r.d || "", "txt_c"], [`${r.from || ""}${r.from || r.to ? " إلى " : ""}${r.to || ""}`, "txt_c"], [r.ov == null ? "" : r.ov, "qty1"], [r.nv == null ? "" : r.nv, "qty1"], [r.u, "txt_c"], [r.st === "new" ? "" : Math.round(r.dv), "c_dif"], [RV_ST[r.st][0], "txt_c"]]));
    xlFoot(s2); sheets.push(s2);
  }
  return sheets;
}

/* ---------------- basis of estimate (AACE 34R-05) as a Word document ----------------
   Documents where every quantity and every price of the estimate comes from and how much of the value rests on each kind
   of evidence, so the estimate can be defended line by line: published standards and official indices first, then
   quotations and published cost guides, and the team's calibrated estimates stated plainly as such. */
// the title box has one size in every output: 52 mm high on the 182 mm of the printed quotation
const BNW = 1740, BNH = 497;
// ---- programme identity art for the Excel and Word outputs: the banner (gradient, motifs, white logo, gold diamonds),
// the strip of programme symbols for the footer, and a faint motif for the page background. Images load once; the
// drawing is synchronous so the file builders stay synchronous, and they fall back to plain coloured cells if not ready.
const ART = (() => {
  const SRC = { logo: "brand/logo-w.png", oct: "brand/m-oct-w.png", flw: "brand/m-flower-w.png", dfl: "brand/m-dflower-w.png", octT: "brand/m-oct-t.png",
    arch: "brand/f-arch.png", star: "brand/f-star.png", najdi: "brand/f-najdi.png", sadu: "brand/f-sadu.png", grid: "brand/f-grid.png" };
  const I = {}; let ok = false;
  const FONT = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif';
  const ready = Promise.all(Object.keys(SRC).map(k => new Promise(res => { const im = new Image(); im.onload = () => { I[k] = im; res(); }; im.onerror = () => res(); im.src = SRC[k]; })))
    .then(() => document.fonts && document.fonts.load ? Promise.all([document.fonts.load(`600 40px ${FONT}`), document.fonts.load(`500 20px ${FONT}`)]).catch(() => {}) : null)
    .then(() => { ok = !!(I.logo && I.oct && I.arch); });
  const bytes = (cv, jpg) => { try { const b = atob(cv.toDataURL(jpg ? "image/jpeg" : "image/png", 0.9).split(",")[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } catch (e) { return null; } };
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // W x H pixels; ltr puts the logo and the text on the left
  function banner(title, sub, W, H, ltr) {
    if (!ok) return null;
    const [c, g] = canvas(W, H), s = H / 230;
    g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, W, H);
    rr(g, 0, 0, W, H, 14 * s); g.save(); g.clip();
    const a = 115 * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), L = Math.abs(W * dx) + Math.abs(H * dy);
    const gr = g.createLinearGradient(W / 2 - dx * L / 2, H / 2 - dy * L / 2, W / 2 + dx * L / 2, H / 2 + dy * L / 2);
    [[0, "#225453"], [.38, "#225453"], [.66, "#257973"], [1, "#C09454"]].forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const m = (im, x, y, w, op) => { if (!im) return; g.globalAlpha = op; g.drawImage(im, ltr ? W - x - w : x, y, w, w); g.globalAlpha = 1; };
    m(I.oct, -40 * s, -30 * s, 250 * s, .16); m(I.flw, W * .30, -40 * s, 120 * s, .12); m(I.dfl, W * .25, 150 * s, 110 * s, .11); m(I.oct, W * .52, 120 * s, 150 * s, .07);
    g.restore();
    const lh = 62 * s, lw = lh * I.logo.width / I.logo.height, pad = 30 * s;
    g.drawImage(I.logo, ltr ? pad : W - pad - lw, 26 * s, lw, lh);
    const tx = ltr ? pad : W - pad;
    g.direction = ltr ? "ltr" : "rtl"; g.textAlign = ltr ? "left" : "right"; g.textBaseline = "alphabetic"; g.fillStyle = "#FFFFFF";
    let fs = 31 * s; g.font = `600 ${fs}px ${FONT}`;
    while (g.measureText(title).width > W * .8 && fs > 16 * s) { fs -= s; g.font = `600 ${fs}px ${FONT}`; }
    g.fillText(title, tx, 146 * s);
    g.fillStyle = "#C79B57";
    for (let i = 0; i < 4; i++) { const cx = ltr ? pad + 7 * s + i * 17 * s : W - pad - 7 * s - i * 17 * s; g.save(); g.translate(cx, 170 * s); g.rotate(Math.PI / 4); g.fillRect(-5 * s, -5 * s, 10 * s, 10 * s); g.restore(); }
    if (sub) { let f2 = 15 * s; g.font = `500 ${f2}px ${FONT}`; g.fillStyle = "#ECE9E6";
      while (g.measureText(sub).width > W * .85 && f2 > 9 * s) { f2 -= s; g.font = `500 ${f2}px ${FONT}`; }
      g.fillText(sub, tx, 205 * s); }
    return bytes(c, 1);
  }
  // the footer strip of symbols, on a light rounded band with thin separators
  function strip(W, H) {
    if (!ok) return null;
    const [c, g] = canvas(W, H), ic = ["arch", "star", "najdi", "sadu", "grid"].map(k => I[k]).filter(Boolean), n = ic.length;
    rr(g, 0, 0, W, H, H * .22); g.fillStyle = "#EEECE9"; g.fill();
    const cell = W / n, ih = H * .52;
    ic.forEach((im, i) => { const w = ih * im.width / im.height; g.drawImage(im, cell * i + (cell - w) / 2, (H - ih) / 2, w, ih);
      if (i) { g.fillStyle = "#D3CFC9"; g.fillRect(cell * i, H * .2, Math.max(1, W / 900), H * .6); } });
    return bytes(c);
  }
  // a faint teal motif for the page background
  function motif(px, op) {
    if (!ok || !I.octT) return null;
    const [c, g] = canvas(px, px); g.globalAlpha = op; g.drawImage(I.octT, 0, 0, px, px); return bytes(c);
  }
  // a small faint flower of the programme for the end of a table header, cut at the top edge the way the banner motifs bleed
  const CM = {};
  function cell(hp) {
    if (!ok || !I.flw) return null; hp = Math.max(24, Math.round(hp)); if (CM[hp]) return CM[hp];
    const w = Math.round(hp * 1.3), [c, g] = canvas(w, hp), S = hp * 1.3;
    g.globalAlpha = .17; g.drawImage(I.flw, (w - S) / 2, -hp * .3, S, S); return (CM[hp] = bytes(c));
  }
  const ext = u8 => u8 && u8[0] === 0xFF ? "jpeg" : "png";
  return { ready, banner, strip, motif, cell, ext, get ok() { return ok; } };
})();

const DX = (() => {
  // programme palette, the same as the banner: teal 225453, teal 257973, gold C79B57, with a light rule and wash of the same teal
  const C1 = "225453", C2 = "257973", GD = "C79B57", RL = "CFDFDD", WS = "EEF5F4", MU = "5C6F6D", INK = "16302E";
  const AR = /[\u0600-\u06FF]/;
  const x = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  // a run: the text is split by direction following the Unicode bidirectional rules (Arabic right to left; Latin words,
  // codes, measures and number ranges left to right; spaces and punctuation with the side they sit in, or the paragraph)
  const LAT = "A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F", isAr = c => /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3\u06FA-\u06FC\uFB50-\uFDFF\uFE70-\uFEFC]/.test(c), isLat = c => new RegExp(`[${LAT}]`).test(c);
  const TOK = new RegExp(`(?:[${LAT}0-9][${LAT}0-9_./\\\\\\-+&@#:=~]*[${LAT}0-9+#]|[${LAT}])`, "g"), NUMC = /\+?\d[\d.,]*(?:\s?[-/:×x]\s?\d[\d.,]*)+(?!\d)|\+\d[\d \-]{5,}\d/g, NEG = /(?:(?<=\s)|(?<=^)|(?<=\())[-+−]\d[\d.,]*/g;
  function dirs(t) {
    const n = t.length, d = Array.from(t, c => isAr(c) ? "R" : isLat(c) ? "L" : null);
    [NUMC, NEG].forEach(rx => { rx.lastIndex = 0; let m; while ((m = rx.exec(t))) { let e = m.index + m[0].length; while (e > m.index && ".,".includes(t[e - 1])) e--; for (let k = m.index; k < e; k++) d[k] = "L"; } });
    TOK.lastIndex = 0; { let m; while ((m = TOK.exec(t))) if (new RegExp(`[${LAT}]`).test(m[0])) for (let k = m.index; k < m.index + m[0].length; k++) d[k] = "L"; }
    // "NFPA 13", "25 mm": a number separated from a Latin token by one space
    { const r1 = new RegExp(`(?<=[${LAT}0-9]) (\\d[\\d.,/\\-]*\\d|\\d)`, "g"); let m; while ((m = r1.exec(t))) if (d[m.index - 1] === "L") for (let k = m.index; k < m.index + m[0].length; k++) d[k] = "L"; }
    { const r2 = new RegExp(`(\\d[\\d.,]*) ?(?=[${LAT}])`, "g"); let m; while ((m = r2.exec(t))) { const e = m.index + m[0].length; if (e < n && d[e] === "L") for (let k = m.index; k < e; k++) d[k] = "L"; } }
    for (let k = 0; k < n;) { if (d[k]) { k++; continue; } let e = k; while (e < n && !d[e]) e++;
      const a = k ? d[k - 1] : "R", b = e < n ? d[e] : "R"; let f = a === b ? a : "R"; if (f === "L" && /[،؛؟\n]/.test(t.slice(k, e))) f = "R";
      for (let q = k; q < e; q++) d[q] = f; k = e; }
    return d;
  }
  // the currency abbreviation is kept out of Word's proofing marks
  const run1 = (t, o, sz, rtl) => rtl && /ر\.س/.test(t) && t.trim() !== "ر.س" ? t.split(/(ر\.س)/).filter(Boolean).map(u => run1(u, o, sz, rtl)).join("") :
    `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${o.b ? "<w:b/><w:bCs/>" : ""}${t.trim() === "ر.س" ? "<w:noProof/>" : ""}<w:color w:val="${o.c || INK}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${rtl ? "<w:rtl/>" : ""}<w:lang w:val="en-US" w:bidi="ar-SA"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const run = (t, o) => { o = o || {}; const sz = o.sz || 21, s0 = String(t == null ? "" : t);
    if (o.rtl) return run1(s0, o, sz, true);                  // a heading number: right to left so it stays at the start of the Arabic title
    if (!AR.test(s0)) return run1(s0, o, sz, false);          // no Arabic: one left-to-right run (numbers, codes, English)
    const d = dirs(s0); let out = "", k = 0;
    while (k < s0.length) { let e = k; while (e < s0.length && d[e] === d[k]) e++; out += run1(s0.slice(k, e), o, sz, d[k] === "R"); k = e; }
    return out; };
  const para = (t, o) => { o = o || {};
    const bd = o.rule ? `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="${GD}"/></w:pBdr>` : "";
    const jc = o.jc || "both";
    return `<w:p><w:pPr>${o.keep ? "<w:keepNext/>" : ""}${o.list ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ""}${bd}<w:bidi/><w:spacing w:before="${o.before || 0}" w:after="${o.after != null ? o.after : 100}" w:line="300" w:lineRule="auto"/>${jc === "right" ? "" : `<w:jc w:val="${jc}"/>`}</w:pPr>${o.raw || ""}${(Array.isArray(t) ? t : [[t, {}]]).map(([s, ro]) => run(s, Object.assign({}, o, ro))).join("")}</w:p>`; };
  const BD = c => `<w:top w:val="single" w:sz="4" w:color="${c}"/><w:left w:val="single" w:sz="4" w:color="${c}"/><w:bottom w:val="single" w:sz="4" w:color="${c}"/><w:right w:val="single" w:sz="4" w:color="${c}"/><w:insideH w:val="single" w:sz="4" w:color="${c}"/><w:insideV w:val="single" w:sz="4" w:color="${c}"/>`;
  const NB = '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/>';
  const tc = (inner, w, o) => { o = o || {};
    return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ""}${o.top ? `<w:tcBorders><w:top w:val="single" w:sz="18" w:color="${o.top}"/></w:tcBorders>` : ""}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${inner}</w:tc>`; };
  const cell = (t, w, o) => tc(para(t, { sz: o.sz || 19, b: o.b, c: o.c, jc: o.jc || "right", after: 30, keep: o.keep, raw: o.raw }), w, o);
  const tblPr = (widths, borders, mar) => `<w:tblPr><w:bidiVisual/><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${mar}" w:type="dxa"/><w:start w:w="100" w:type="dxa"/><w:bottom w:w="${mar}" w:type="dxa"/><w:end w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`;
  // a data table: teal header with a gold top rule, alternate rows washed, numbers centred; widths must add up to 9,638
  const table = (head, rows, widths, num) => {
    num = num || [];
    const txt = c => (c && typeof c === "object" ? c.t : c);
    const hr = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${head.map((h, i) => cell(h, widths[i], { fill: C1, c: "FFFFFF", b: 1, jc: "center", top: GD, keep: 1, raw: i === 0 ? cellPic() : "" })).join("")}</w:tr>`;
    const br = rows.map((r, ri) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, i) => cell(txt(c), widths[i], { jc: num.includes(i) ? "center" : "right", b: c && c.b, fill: c && c.fill ? c.fill : ri % 2 ? WS : null, keep: (ri === 0 && rows.length > 1) || (ri === rows.length - 2 && rows.length > 3) })).join("")}</w:tr>`).join("");
    return `<w:tbl>${tblPr(widths, BD(RL), 50)}${hr}${br}</w:tbl>` + para("", { after: 140, sz: 8 });
  };
  // pictures: registered per part (document, footer, header) and written to word/media at build time
  let MED = [];
  const NSD = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const reg = (u8, part) => { const n = MED.length + 1, id = "rIdM" + n; MED.push({ n, id, u8, part }); return { n, id }; };
  const graphic = (m, cx, cy, descr) => `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${m.n}" name="img${m.n}.${ART.ext(m.u8)}" descr="${x(descr || "")}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${m.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  const inlinePic = (u8, cx, cy, descr, part) => { const m = reg(u8, part || "doc");
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${m.n}" name="Picture ${m.n}" descr="${x(descr || "")}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>${graphic(m, cx, cy, descr)}</wp:inline></w:drawing></w:r>`; };
  const anchorPic = (u8, cx, cy, px, py, part) => { const m = reg(u8, part || "hdr");
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${px}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${py}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${m.n}" name="Picture ${m.n}" descr=""/><wp:cNvGraphicFramePr/>${graphic(m, cx, cy, "")}</wp:anchor></w:drawing></w:r>`; };
  // the header flower: anchored in the last header cell (the left end of a right-to-left table), behind the text, from the cell's top edge
  const cellPic = () => { const u8 = ART.ok ? ART.cell(120) : null; if (!u8) return ""; const cy = 240000, cx = Math.round(cy * 1.3), m = reg(u8, "doc");
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="2" behindDoc="0" locked="1" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>right</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>-22000</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${m.n}" name="Picture ${m.n}" descr=""/><wp:cNvGraphicFramePr/>${graphic(m, cx, cy, "")}</wp:anchor></w:drawing></w:r>`; };
  const PW = 9638 * 635;
  // the title band of the first page: the programme's banner as a picture when the identity art is ready, otherwise a teal block with a gold rule
  const band = (title, sub) => { MED = []; const b = ART.ok ? ART.banner(title, sub, BNW, BNH) : null;
    if (b) return `<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="160"/><w:jc w:val="center"/></w:pPr>${inlinePic(b, PW, Math.round(PW * BNH / BNW), title + "، " + sub)}</w:p>`;
    return bandPlain(title, sub); };
  const bandPlain = (title, sub) => `<w:tbl>${tblPr([9638], NB, 140)}<w:tr>${tc(para(title, { sz: 40, b: 1, c: "FFFFFF", jc: "right", after: 20 }) + para(sub, { sz: 20, c: "E6EFEE", jc: "right", after: 0 }), 9638, { fill: C1 })}</w:tr><w:tr><w:trPr><w:trHeight w:val="70" w:hRule="exact"/></w:trPr>${tc(para("", { sz: 2, after: 0 }), 9638, { fill: GD })}</w:tr></w:tbl>` + para("", { after: 120, sz: 8 });
  // key facts as two-column cards
  const facts = rows => `<w:tbl>${tblPr([3400, 6238], BD(RL), 70)}${rows.map(([a, b]) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(a, 3400, { fill: WS, b: 1, c: C1 })}${cell(b, 6238, {})}</w:tr>`).join("")}</w:tbl>` + para("", { after: 140, sz: 8 });
  const doc = (body, hdr) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NSD}><w:body>${body}<w:sectPr>${hdr ? '<w:headerReference w:type="default" r:id="rIdH"/>' : ""}<w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`;
  // footer: the symbols strip, then a borderless two-column table under a gold rule, Arabic at the right (start of the
  // right-to-left cells) and English and the page number at the left in left-to-right cells, so Word and LibreOffice agree
  const fcell = (inner, w) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${inner}</w:tc>`;
  const fpAr = (t, o) => `<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0"/></w:pPr>${run(t, Object.assign({ sz: 16 }, o))}</w:p>`;
  const fpEn = inner => `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="left"/></w:pPr>${inner}</w:p>`;
  const rEn = (t, c, b) => `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${b ? "<w:b/>" : ""}<w:color w:val="${c}"/><w:sz w:val="16"/><w:szCs w:val="16"/><w:lang w:val="en-US"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const fld = (k, v) => `<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="${k}"/></w:r>` + (v || "");
  const pageNo = fld("begin", `<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>`) + fld("separate", rEn("1", C1, 1)) + fld("end");
  const footer = (t, art) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NSD}>${art ? `<w:p><w:pPr><w:spacing w:before="0" w:after="60"/><w:jc w:val="center"/></w:pPr>${art}</w:p>` : ""}` +
    `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="${GD}"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:start w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:end w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="6138"/><w:gridCol w:w="3500"/></w:tblGrid>` +
    (art ? `<w:tr>${fcell(fpAr("البرنامج السعودي لتنمية وإعمار اليمن", { b: 1, c: C1 }), 6138)}${fcell(fpEn(rEn("The Saudi Development and Reconstruction Program for Yemen", MU)), 3500)}</w:tr>` : "") +
    `<w:tr>${fcell(fpAr(t, { c: MU }), 6138)}${fcell(fpEn(pageNo), 3500)}</w:tr></w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p></w:ftr>`;
  // bullets from a real list definition (gold square), not typed characters
  const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#x25AA;"/><w:lvlJc w:val="left"/><w:pPr><w:bidi/><w:ind w:start="360" w:hanging="260"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="${GD}"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
  function build(body, title, foot) {
    const enc = new TextEncoder(), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    // identity art of every page: the symbols strip in the footer and a faint motif at the bottom corner of the page
    const st = ART.ok ? ART.strip(1740, 120) : null, mo = ART.ok ? ART.motif(600, 0.07) : null;
    const ftrArt = st ? inlinePic(st, PW, Math.round(PW * 120 / 1740), "", "ftr") : "";
    const hdr = mo ? `${H}<w:hdr ${NSD}><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${anchorPic(mo, 3200400, 3200400, -1100000, 10692000 - 2300000, "hdr")}</w:p></w:hdr>` : "";
    const ftr = footer(foot || title, ftrArt), docx = doc(body, !!hdr);
    const med = MED; MED = [];
    const rel = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
    const relsOf = part => med.filter(m => m.part === part).map(m => rel(m.id, "image", `media/img${m.n}.${ART.ext(m.u8)}`)).join("");
    const files = {
      "[Content_Types].xml": `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>${hdr ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : ""}<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      "_rels/.rels": `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      "docProps/core.xml": `${H}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(title)}</dc:title><dc:creator>Project Cost Estimator</dc:creator></cp:coreProperties>`,
      "word/_rels/document.xml.rels": `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rIdN" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${hdr ? rel("rIdH", "header", "header1.xml") : ""}${relsOf("doc")}</Relationships>`,
      "word/footer1.xml": ftr,
      "word/numbering.xml": numbering,
      "word/document.xml": docx
    };
    if (relsOf("ftr")) files["word/_rels/footer1.xml.rels"] = `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsOf("ftr")}</Relationships>`;
    if (hdr) { files["word/header1.xml"] = hdr; files["word/_rels/header1.xml.rels"] = `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsOf("hdr")}</Relationships>`; }
    return tbZip(Object.keys(files).map(n => ({ name: n, data: enc.encode(files[n]) })).concat(med.map(m => ({ name: `word/media/img${m.n}.${ART.ext(m.u8)}`, data: m.u8 }))), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  }
  // section heading: gold number, teal title, gold rule under it
  const h2 = t => { const m = String(t).match(/^([\d.]+)\s+(.*)$/);
    return para(m ? [[m[1].replace(/\.$/, "") + " ", { c: GD, rtl: 1 }], [m[2], {}]] : [[t, {}]], { sz: 26, b: 1, c: C1, jc: "right", before: 240, after: 100, keep: 1, rule: 1 }); };
  const h1 = t => para(t, { sz: 34, b: 1, c: C1, jc: "right", after: 60 });
  const p = (t, o) => para(t, o);
  const li = t => para(t, { list: 1, after: 60, jc: "right" });
  const note = t => para(t, { c: MU, sz: 19 });
  return { build, h1, h2, p, li, note, table, facts, band, para };
})();

// the evidence behind each line: quantity (drawing, published standard, team allowance) and price (quotation, published
// cost guide, calibrated equipment library, team estimate); values at base prices before the location factor
const BOE_Q = { drw: "من مخططات المشروع (قالب الكميات)", std: "معيار أو دليل تصميم منشور", team: "تقدير" };
// price source of a works item: published guide, system cost in a guide, or team estimate calibrated on guides; the Saudi price and the Yemen factor of the level
// class 4: a price built from supply, freight, installation and margin. A tier still at the guide price keeps the class of the guide (cat0)
function wkCls(id, lv) {
  const W = A.works || {}, c = W.cat && W.cat[id]; if (c !== 4 || lv == null) return c;
  const g = W.gs && W.gs[id], f = W.yf && W.yf.f ? W.yf.f[lv] : null, r = W.rates && W.rates[id] && W.rates[id][lv];
  return W.cat0 && W.cat0[id] && g > 0 && f > 0 && Math.abs(r / (g * f) - 1) < 0.01 ? W.cat0[id] : 4;
}
function wkPrice(id, lv) {
  const W = A.works || {}, c = wkCls(id, lv), g = W.gs && W.gs[id], f = W.yf && W.yf.f ? W.yf.f[lv] : null;
  if (c === 4) return bqEN() ? "Estimate built from supply, freight, installation and margin in Aden, compared with prices published up to December 2026, for the item or one of its kind" : (W.catTxt && W.catTxt[4]) || "تقدير";
  if (!c) return W.src && W.src[id] ? W.src[id] : (W.srcDefault || "");
  const name = c === 1 && W.src && W.src[id] ? W.src[id] : (W.catTxt && W.catTxt[c]) || "";
  return `${name}: ${fmt(g)} ر.س في السعودية${f != null ? ` × معامل اليمن ${f}` : ""}`;
}
// the user reads two sources only: a published price or an estimate, beside the quotations uploaded in the price template
const BOE_P = { quote: "عرض مورد", guide: "سعر معلن", pub: "سعر معلن", lib: "تقدير", libc: "تقدير", pct: "تقدير", sys: "تقدير", teamg: "تقدير", team: "تقدير", bld: "تقدير" };
// the rows of [class, count, value] put together when they read the same
const boeSame = (rows, map) => { const m = {}; rows.forEach(([b, n, v]) => { const q = m[map[b]] = m[map[b]] || [0, 0]; q[0] += n; q[1] += v; }); return Object.keys(m).map(k => [k, m[k][0], m[k][1]]); };
// evidence class of a works item price: 1 guide, 2 system cost in a guide, 3 team estimate calibrated on guides
function wkCat(id, lv) { const W = A.works || {}, c = wkCls(id, lv); return c === 1 ? "guide" : c === 2 ? "sys" : c === 3 ? "teamg" : c === 4 ? "team" : W.src && W.src[id] ? "guide" : "team"; }
// confidence of a works item price (data.works.conf): its review code, class, confidence and the published prices it was compared with.
// A weak one is marked beside the item with its reason; a price kept apart (alt) is shown and never enters the total
const cfOf = id => ((A.works || {}).conf || {})[id] || null;
const cfTag = c => c && c.cf === "low" ? `<small class="cf-weak" data-no-tr><b>${bqEN() ? "Low confidence" : "ثقة ضعيفة"}</b> ${esc(bqEN() ? c.whyEn || c.why : c.why)}</small>` : "";
const cfLinks = src => (src || []).filter(x => /^https:\/\//.test(x[1] || "")).map(x => `<a href="${esc(x[1])}" target="_blank" rel="noopener noreferrer">${esc(bqEN() && x[3] ? x[3] : x[0])}</a>${x[2] ? "" : bqEN() ? " (not opened)" : " (لم يفتح)"}`).join(bqEN() ? ", " : "، ");
const cfSrc = c => { if (!c) return ""; const lk = cfLinks(c.src), lv = { low: ["ضعيفة", "low"], mid: ["متوسطة", "medium"] }[c.cf] || ["", ""];
  return `<span class="cf-src" data-no-tr>${esc(c.z)}${bqEN() ? `, estimate, ${lv[1]} confidence.` : `، تقدير، الثقة ${lv[0]}.`}${lk ? ` ${bqEN() ? "Compared with" : "قورن مع"}: ${lk}` : ""}${(c.alt || []).map(a => `<br>${esc(bqEN() ? a.en : a.ar)}: <span class="num">${a.v.map(fmt).join(" / ")}</span> ${bqEN() ? "SAR (low / medium / high), priced apart and outside the total" : "ر.س (أدنى / متوسط / أعلى)، سعر منفصل خارج الإجمالي"}`).join("")}</span>`; };
function boeLines(RB, k) {
  const CF = inp.cf && inp.cf.t === RB.t.en ? inp.cf : null, live = CF ? cfPriceMap(CF) : {}, out = [];
  const qOk = (key, q) => !!(CF && CF.qs[key] && Math.abs(Number(CF.qs[key].v) - q) < 1e-6), pOk = (key, p) => live[key] != null && Math.abs(live[key] - p) < 0.005;
  const W = RB.pk.w && RB.wk ? (k && RB.rh ? RB.rh[k] : RB.wk) : null, pre = k ? "r:" : "w:";
  if (W) W.lines.forEach(l => { if (l.off || !(l.amt > 0)) return;
    const key = pre + l.id, pc = l.u === "%";
    out.push({ g: "w", ar: l.ar, d: WK.DISC[l.d] ? WK.DISC[l.d].ar : "", u: l.u, q: l.q, p: l.p, v: l.amt,
      qb: pc ? "std" : qOk(key, l.q) ? "drw" : l.ref && l.ref !== "team" ? "std" : "team", qr: pc ? "" : wkRef(l.ref),
      pb: pc ? "pct" : pOk(key, l.p) ? "quote" : wkCat(l.id, W.lv), pr: pc ? "" : wkPrice(l.id, W.lv) }); });
  if (RB.bq && (RB.pk.e || RB.pk.f)) RB.bq.r.lines.forEach(l => { const g = BQ.CATS[l.cat].grp; if (l.off || !(l.tot > 0) || !((RB.pk.e && g === "e") || (RB.pk.f && g === "f"))) return;
    const key = "e:" + l.key;
    out.push({ g, id: l.id, ar: l.ar, d: BQ.D[l.dep] ? BQ.D[l.dep][0] : "", u: "عدد", q: l.q, p: l.up, v: l.tot,
      qb: l.added ? "team" : qOk(key, l.q) ? "drw" : "std", qr: (BQ.STD[RB.C.id] || BQ.STD.YE)[0],
      pb: l.added ? "team" : pOk(key, l.up) ? "quote" : BQ.CAL ? "libc" : "lib", pr: "" }); });
  return out;
}
// number of ambulances in words: one, two (dual), 3 to 10 (plural), 11 and over (singular after the number)
const vehCap = n => n === 1 ? "سيارة واحدة" : n === 2 ? "سيارتان" : `${fmt(n)} ${n >= 3 && n <= 10 ? "سيارات" : "سيارة"}`;
// where the ambulances go: the governorate written for the booklet, else the country alone (no building location applies)
const vehLoc = (o, R) => `${R.C.full || R.C.name}${ambGov(o) ? `، محافظة ${ambGov(o)}` : ""}`;
// price evidence of the ambulance lines: the vehicle from a converter's published price list, the larger devices from the
// equipment library, the rest team estimates until supplier quotations replace them
const AMB_LIB = { amb_spl: 1, amb_bvm: 1, amb_vent: 1, amb_sucf: 1, amb_sucp: 1, amb_aed: 1, amb_mon: 1, amb_spo2: 1, amb_glu: 1 };
// item numbers of the programme's supplier bill (AMB-V the vehicle, AMB-M01 to AMB-M31 the equipment, AMB-G05 livery, transport and delivery)
const AMB_CODE = (() => { const o = { amb_veh: "AMB-V", amb_del: "AMB-G05" };
  ["amb_str", "amb_scoop", "amb_spine", "amb_chair", "amb_vac", "amb_ked", "amb_coll", "amb_spl", "amb_o2f", "amb_o2p", "amb_mask", "amb_bvm", "amb_vent", "amb_airw", "amb_sucf", "amb_sucp",
   "amb_aed", "amb_mon", "amb_bp", "amb_spo2", "amb_glu", "amb_thr", "amb_bag", "amb_burn", "amb_deliv", "amb_blk", "amb_ppe", "amb_dis", "amb_cab", "amb_seat", "amb_iv"].forEach((k, i) => { o[k] = "AMB-M" + String(i + 1).padStart(2, "0"); });
  return o; })();
const AMB_INC = { amb_o2f: 1, amb_cab: 1, amb_seat: 1, amb_iv: 1 };   // inside the vehicle conversion price (supplier offers), required but not priced twice
const AMB_PS = { quote: "عرض مورد", pub: "سعر معلن", lib: "تقدير", team: "تقدير", inc: "مشمول في سعر السيارة" };
const AMB_PB = Object.assign({}, AMB_PS, { inc: "داخل سعر السيارة، فلا يحسب مرتين" });
// the range in words for Arabic paragraphs, where a plus or minus sign before a number moves to its other side
const rgWords = RG => `أقل بنسبة ${Math.round((1 - RG[0]) * 100)}% وأعلى بنسبة ${Math.round((RG[1] - 1) * 100)}%`;
// equipment prices beside the published ones: the price without freight and installation, the published range, the judgement and the
// source. rows: [{ id, ar, up: unit price }]; an item without a published price is left out
function boePub(D, rows, raw) {
  const AN = window.HFCE_ANALYSIS, I = window.HFCE_ITEMS; if (!AN || !I) return "";
  const seen = new Set(), T = rows.filter(r => r.up > 0 && !seen.has(r.id) && seen.add(r.id)).map(r => { const sh = r.set || raw ? null : I.shares({ s: "eq", id: r.id, g: "eq." + (r.id.startsWith("amb_") ? "amb" : BQ.I[r.id][2]), f: "" }), bare = sh ? (I.options(r.up, sh, { sh: 0, ins: 0, sp: "" }) || {}).p : r.up, P = AN.published(r.set ? "kit_" + r.id : r.id, bare, DEFAULTS); return P ? { r, P } : null; }).filter(Boolean);
  if (!T.length) return "";
  const rg = P => P.lo === P.hi ? fmt(P.lo) : `من ${fmt(P.lo)} إلى ${fmt(P.hi)}`;
  return D.p("مقارنة أسعار الأجهزة بأسعار السوق المعلنة:", { b: 1, keep: 1, after: 40 }) + D.table(["البند", raw ? "سعر التقدير بدون النقل (ر.س)" : "سعر التقدير بدون الشحن والتركيب (ر.س)", "سعر السوق المعلن (ر.س)", "النتيجة", "المصدر"], T.map(({ r, P }) => [r.ar, fmt(P.bare), rg(P), AN.verdict({ l: { p: r.up }, pub: P, ev: { k: "est" } }).n[0], P.r.map(x => x.t).join("، ")]), [2638, 1600, 1900, 1700, 1800], [1, 2]) +
    D.note(`أسعار السوق للاسترشاد، وتاريخها ${T[0].P.r[0].d}. السعر معقول داخل أسعار السوق أو بفرق حتى 15%، وغير ذلك يراجع بعرض مورد.`);
}
function boeVehBlob(M) {
  const o = M.o, R = M.R, S = A.scope, t = R.t, n = R.n, D = DX, body = [], date = todayISO();
  const RB = R.bq ? R : computeProject(Object.assign({}, M.d, { cls: 2 }), A);
  const CF = inp.cf && inp.cf.t === t.en ? inp.cf : null, live = CF ? cfPriceMap(CF) : {};
  const L = ((RB.bq && RB.bq.r.lines) || []).filter(l => !l.off && (l.tot > 0 || AMB_INC[l.id])).map(l => {
    const pb = live["e:" + l.key] != null && Math.abs(live["e:" + l.key] - l.up) < 0.005 ? "quote" : l.id === "amb_veh" ? "pub" : AMB_INC[l.id] && !(l.up > 0) ? "inc" : AMB_LIB[l.id] ? "lib" : "team";
    return { id: l.id, ar: l.ar, code: AMB_CODE[l.id] || "", q: l.q, p: l.up, v: l.tot, pb }; });
  const tot = L.reduce((a, l) => a + l.v, 0) || 1, pc = v => `${(v / tot * 100).toFixed(1)}%`;
  const title = o.name || `توريد ${t.ar}، ${vehCap(n)}`, ce = tot * S.cont[0];
  body.push(D.band("أساس التقدير (Basis of Estimate)", title));
  body.push(D.facts([["نوع المشروع", `${t.ar}، عدد ${vehCap(n)}`], ["الموقع", vehLoc(o, R)],
    ["نوع التنفيذ ومستوى التسعير", `توريد، مستوى ${R.lvl.name}`], ["رقم المرجع", outRef()], ["التاريخ", date]].concat(o.by ? [["إعداد", o.by]] : [])));
  body.push(D.p("هذا الملف يوضح من أين جاءت كل كمية وكل سعر، بندا بندا. الأسعار في الجداول قبل الاحتياطي وقبل زيادة الأسعار خلال السنة. ترتيب الملف حسب دليل AACE International 34R-05."));
  body.push(D.h2("1. ملخص التقدير"));
  body.push(D.facts([
    ["القيمة التقديرية الإجمالية", `${fmt(M.grand)} ر.س`],
    ["عدد سيارات الإسعاف", vehCap(n)],
    ["تكلفة السيارة المجهزة الواحدة قبل الاحتياطي", `${fmt(n > 0 ? tot / n : 0)} ر.س`],
    ["طريقة التقدير", "جدول كميات تفصيلي ببنود ومواصفات نموذج كراسة الإسعاف في البرنامج"],
    ["المدى المتوقع", `من ${fmt(M.grand * M.RG[0])} إلى ${fmt(M.grand * M.RG[1])} ر.س`], ["نسبة المدى", rgWords(M.RG)],
    ["سنة التوريد المتوقعة", String(M.d.year || A.baseYear)]]));
  body.push(D.h2("2. من أين جاءت الكميات والأسعار"));
  body.push(D.p("أساس الكميات:", { b: 1, keep: 1, after: 40 }));
  body.push(D.table(["أساس الكمية", "عدد البنود", "القيمة (ر.س)", "النسبة"], [["نموذج كراسة الإسعاف في البرنامج: الكمية لكل سيارة × عدد السيارات", fmt(L.length), fmt(tot), "100.0%"]], [4438, 1400, 2200, 1600], [1, 2, 3]));
  body.push(D.p("أساس الأسعار:", { b: 1, keep: 1, after: 40 }));
  body.push(D.table(["أساس السعر", "عدد البنود", "القيمة (ر.س)", "النسبة"], [...new Set(Object.values(AMB_PB))].map(b => { const ls = L.filter(l => AMB_PB[l.pb] === b), v = ls.reduce((a, l) => a + l.v, 0); return ls.length ? [b, fmt(ls.length), fmt(v), pc(v)] : null; }).filter(Boolean), [4438, 1400, 2200, 1600], [1, 2, 3]));
  body.push(D.note("السعر المعلن منشور في موقع البائع أو في دليل أسعار، والتقدير يؤكد بعرض مورد. لما يصل عرض المورد يدخل سعره من قالب الأسعار.", {}));
  body.push(D.h2("3. جدول كميات التوريد وأساس أسعاره"));
  body.push(D.table(["البند", "رقم البند في جدول الموردين", "الكمية", "سعر الوحدة (ر.س)", "القيمة (ر.س)", "أساس السعر"], L.map(l => [l.ar, l.code, fmt(l.q), fmt(l.p), fmt(l.v), AMB_PS[l.pb]]).concat([[{ t: "الإجمالي قبل الاحتياطي", b: 1, fill: "EEF5F4" }, { t: "", fill: "EEF5F4" }, { t: "", fill: "EEF5F4" }, { t: "", fill: "EEF5F4" }, { t: fmt(tot), b: 1, fill: "EEF5F4" }, { t: "", fill: "EEF5F4" }]]), [3238, 1300, 800, 1400, 1500, 1400], [1, 2, 3, 4, 5]));
  body.push(D.h2("4. أساس الأسعار"));
  body.push(D.li(`أسعار الوحدات بالريال السعودي بأسعار سنة ${A.baseYear}، لمستوى التسعير ${R.lvl.name}، شاملة التوريد وتركيب التجهيزات داخل السيارة وتشغيلها.`));
  body.push(D.li(`سعر السيارة 55,000 دولار، وهو السعر المعلن في موقع المصنع Infinity Chassis لسنة 2026 لسيارة إسعاف لاندكروزر 79 دفع رباعي. الدولار محسوب ${A.fx} ريال، والسعر من المصنع بدون شحن.`));
  body.push(D.li("بقية البنود، وهي الأجهزة والنقالات والمستلزمات والنقل والتسليم وتركيب الهوية: أسعارها تقدير إلى أن تصل عروض الموردين."));
  if (n > 0) body.push(boePub(D, [{ id: "amb", set: 1, ar: "سيارة إسعاف مجهزة، بدون النقل", up: L.filter(l => l.id !== "amb_del").reduce((a, l) => a + l.v, 0) / n }].concat(L.map(l => ({ id: l.id, ar: l.id === "amb_veh" ? "سيارة الإسعاف مع التحويل الطبي" : l.ar, up: l.p }))), 1));
  { const AN = window.HFCE_ANALYSIS, k = n > 0 ? L.filter(l => l.p > 0).map(l => ({ c: { id: l.id }, ar: l.id === "amb_veh" ? "سيارة الإسعاف مع التحويل الطبي" : l.ar, en: "", q: l.q / n, p: l.p, v: l.v / n, ev: { k: "est" } })) : [],
      acc = AN && AN.accuracy({ L: k, v: k.reduce((a, l) => a + l.v, 0), d: k.filter(l => l.c.id === "amb_del").reduce((a, l) => a + l.v, 0) }, DEFAULTS), t = acc ? AN.trust({ acc }, fmt) : [];
    if (t.length) { body.push(D.p("كيف قدرنا السعر وكم هو دقيق:", { b: 1, keep: 1, after: 40 })); t.forEach(x => body.push(D.li(x[0]))); } }
  body.push(D.h2("5. التحديث والاحتياطي"));
  const X = A.idx || {}, med = X.med;
  body.push(D.table(["البيان", "القيمة", "الأساس"], [
    ["مؤشر أسعار الأجهزة الطبية WPU11790541", med && med.now ? `${med.base.m} = ${med.base.v}، ${med.now.m} = ${med.now.v}` : "غير مفعل", "مكتب إحصاءات العمل الأمريكي، data.bls.gov"],
    ["التصعيد السنوي حتى سنة التوريد", pct(A.esc), "افتراض بعد آخر نشرة للمؤشر"],
    ["احتياطي التوريد", pct(S.cont[0]), "إعداد المالك، نفس احتياطي التجهيز"], ["قيمة الاحتياطي", `${fmt(ce)} ر.س`, "النسبة × قيمة جدول الكميات"],
    ["مستوى التسعير", R.lvl.name, "حسب المورد وفق قرار المالك"]], [3238, 2400, 4000]));
  body.push(D.h2("6. الافتراضات والاستثناءات"));
  ["الكميات لكل سيارة من نموذج كراسة الإسعاف في البرنامج، والمواصفات في جدول الكميات والمواصفات المرفق بالكراسة.",
   "السعر يشمل المركبة جديدة مع التحويل الطبي والتجهيزات، والنقل والتأمين والتخليص حتى التسليم في المحافظة.",
   "الفحص والاختبارات والضمان وخدمات ما بعد البيع داخلة في أسعار البنود، وليس لها سعر منفصل."].forEach(s => body.push(D.li(s)));
  body.push(D.p("لا يشمل التقدير: تشغيل السيارات (السائقين والمسعفين والوقود)، والصيانة بعد فترة الضمان، والمستهلكات الدوائية.", { b: 1 }));
  body.push(D.h2("7. أكبر البنود قيمة"));
  body.push(D.p("هذه أكبر البنود في التكلفة. ابدأ بها في المراجعة وطلب عروض الأسعار.", { keep: 1 }));
  body.push(D.table(["البند", "القيمة (ر.س)", "النسبة", "أساس السعر"], L.slice().sort((a, b) => b.v - a.v).slice(0, 8).map(l => [l.ar, fmt(l.v), pc(l.v), AMB_PS[l.pb]]), [4838, 1700, 1300, 1800], [1, 2, 3]));
  body.push(D.h2("8. المراجع"));
  ["AACE International 34R-05 أساس التقدير",
   "نموذج كراسة الشروط والمواصفات لتوريد سيارات الإسعاف في البرنامج السعودي لتنمية وإعمار اليمن",
   "Infinity Chassis، صفحة أسعار سيارات الإسعاف 2026",
   "UNICEF Supply Catalogue، سيارة إسعاف دفع رباعي S0008751"].forEach(s => body.push(D.li(s)));
  return { blob: DX.build(body.join(""), "أساس التقدير", `أساس التقدير، ${title}، ${outRef()}`), name: `أساس التقدير ${String(title).replace(/[\\/:*?"<>|]+/g, " ").trim()}.docx` };
}
function boeBlob() {
  if (isVeh(outModel().R.t)) return boeVehBlob(outModel());
  const M = outModel(), o = M.o, R = M.R, k = M.k, c = M.c, S = A.scope, t = R.t;
  const RB = R.wk || R.eff !== 1 ? R : computeProject(Object.assign({}, M.d, { cls: 2 }), A);
  const L = boeLines(RB, k), tot = L.reduce((a, l) => a + l.v, 0) || 1, pc = v => `${(v / tot * 100).toFixed(1)}%`;
  const sum = (key, map) => Object.keys(map).map(b => { const ls = L.filter(l => l[key] === b); return [b, ls.length, ls.reduce((a, l) => a + l.v, 0)]; }).filter(r => r[1]);
  const RG = M.RG, date = todayISO(), title = o.name || `${t.ar} ${fmt(R.n)} ${t.unit}`;
  const IX = R.IX || {}, X = (A.idx || {}), pre = R.eff === 1;
  const D = DX, body = [];
  body.push(D.band("أساس التقدير (Basis of Estimate)", title));
  body.push(D.facts([["نوع المشروع والسعة", `${t.ar}، ${fmt(R.n)} ${t.unit}، ${fmt(R.area)} م²`], ["الموقع", `${R.C.full || R.C.name}، ${R.loc.name}`],
    ["نوع المشروع ومستوى التسعير", `${A.scopes[k]}، مستوى ${R.lvl.name}`], ["رقم المرجع", outRef()], ["التاريخ", date]].concat(o.by ? [["إعداد", o.by]] : [])));
  body.push(D.p("هذا الملف يوضح من أين جاءت كل كمية وكل سعر في التقدير، بندا بندا. الأسعار في الجداول للمدن الرئيسية، قبل معامل الموقع والاحتياطي وزيادة الأسعار. ترتيب الملف حسب دليل AACE International 34R-05."));
  // 1 summary
  body.push(D.h2("1. ملخص التقدير"));
  body.push(D.facts([
    ["القيمة التقديرية الإجمالية", `${fmt(M.grand)} ر.س`],
    ["مستوى التقدير", `${clsTxt(R)} وفق تصنيف AACE 56R-08 للمباني`],
    ["المدى المتوقع", `من ${fmt(c.total * RG[0])} إلى ${fmt(c.total * RG[1])} ر.س`], ["نسبة المدى", rgWords(RG)],
    ["القيمة المؤكدة بمصادرها (مخططات وعروض)", `${Math.floor((RB.conf || 0) * 100 + 1e-9)}%`],
    ["سنة التنفيذ المتوقعة", String(M.d.year || A.baseYear)]]));
  // the basis of the level itself: what each level rests on (AACE 56R-08 methodology by class)
  body.push(D.h2("1.1 أساس المستوى المختار"));
  if (pre) {
    const gfa = R.n > 0 ? R.area / R.n : 0;
    body.push(D.p("التقدير المبدئي (Class 5) بطريقة المساحة الوظيفية وسعر الوحدة المرجعي مع تعديل الحجم، وهي طريقة هذه الفئة في تصنيف AACE 56R-08. أساس كل عنصر فيه:"));
    const ru = refUnits(t), szT = `${(R.SM || 1).toFixed(2)}`, cfT = `${(R.CFE || 1).toFixed(2)}`;
    body.push(D.table(["العنصر", "القيمة", "الأساس"], [
      ["المساحة الإجمالية", `${fmt(R.area)} م²`, R.n > 0 ? `${fmt(R.n)} ${t.unit} × ${fmt(gfa)} م² للوحدة، مساحة قياسية لنوع المنشأة من أدلة التصميم (FGI ووزارة الصحة السعودية)` : "مدخلة من المستخدم"],
      ["سعر المتر المربع للبناء", R.rwk ? "من جدول الأعمال المرجعي" : `${fmt(R.rate * t.cf)} ر.س`, R.rwk ? `تكلفة المتر المربع في جدول كميات الأعمال لنوع المنشأة عند السعة النموذجية، بالمستوى ${R.lvl.name} في ${R.C.name}` : `سعر المتر للمستوى ${R.lvl.name} في ${R.C.name} (${fmt(R.rate)} ر.س) × معامل نوع المنشأة ${t.cf}`],
      ["معامل حجم المبنى", szT, "RSMeans Square Foot Project Size Modifier 2024: 1.10 تحت نصف الحجم النموذجي، 0.94 عند ضعفه، 0.90 فوق 3.5 أضعافه"],
      ["أعمال الموقع", R.rwk ? "من جدول الأعمال المرجعي" : pct(A.ext), R.rwk ? "تكلفة أعمال الموقع للمتر المربع في الجدول المرجعي" : "نسبة من تكلفة المبنى"],
      ["الأجهزة الطبية", `${fmt(R.oldE)} ر.س`, R.pbq ? `جدول التجهيز عند السعة المدخلة (${fmt(R.n)} ${t.unit}): بنود لكل وحدة وبنود ثابتة وحد أدنى لكل بند` : R.rbq ? `تكلفة الوحدة في جدول التجهيز عند السعة النموذجية (${fmt(ru)} ${t.unit}) × ${fmt(R.n)}${capU(t) ? ` × معامل السعة ${cfT}، محسوب بأس 0.6 وفق AACE 59R-10` : ""}` : `${fmt(t.eq)} ر.س لكل ${t.unit} × معامل المستوى والدولة${capU(t) ? ` × معامل السعة ${cfT}` : ""}`],
      ["الأثاث وتقنية المعلومات", `${fmt(R.oldF)} ر.س`, R.pbq ? "من جدول التجهيز عند السعة المدخلة" : R.rbq ? "تكلفة الوحدة في جدول التجهيز عند السعة النموذجية بنفس معامل السعة" : `${pct(t.ffe != null ? t.ffe : A.ffe)} من تكلفة المبنى`]], [2438, 1900, 5300], [1]));
    body.push(D.note("الجداول التالية تفصل جدول الكميات التفصيلي للمشروع نفسه، وهو ما يقاس عليه التقدير المبدئي، ويبين أساس كل كمية وكل سعر فيه.", {}));
  } else if (R.eff === 2) {
    body.push(D.p(R.pend ? `التقدير محسوب بالمستوى التفصيلي (Class 4) في طريقه للنهائي، لأن القيمة المؤكدة بمصادرها ${Math.floor(R.conf * 100 + 1e-9)}% وأقل من 60%. يتحول للنهائي تلقائيا عند تأكيد 60% من القيمة بكميات المخططات وعروض الأسعار.`
      : "التقدير التفصيلي (Class 4) بجداول كميات تشتق كمياتها من البرنامج الوظيفي وهندسة المبنى، وتسعر بندا بندا. هذه طريقة النماذج التجميعية والكميات شبه التفصيلية في تصنيف AACE 56R-08."));
  } else {
    body.push(D.p(`التقدير النهائي (Class 2) بكميات محصورة من مخططات المشروع وأسعار من عروض المقاولين والموردين، رفعت عبر قوالب التأكيد. القيمة المؤكدة بمصادرها ${Math.floor(R.conf * 100 + 1e-9)}%، وهي فوق حد 60% المطلوب للمستوى النهائي.`));
  }
  // 2 evidence
  body.push(D.h2("2. من أين جاءت الكميات والأسعار"));
  body.push(D.p("أساس الكميات:", { b: 1, keep: 1, after: 40 }));
  body.push(D.table(["أساس الكمية", "عدد البنود", "القيمة (ر.س)", "النسبة"], sum("qb", BOE_Q).map(([b, n, v]) => [BOE_Q[b], fmt(n), fmt(v), pc(v)]), [4438, 1400, 2200, 1600], [1, 2, 3]));
  body.push(D.p("أساس الأسعار:", { b: 1, keep: 1, after: 40 }));
  body.push(D.table(["أساس السعر", "عدد البنود", "القيمة (ر.س)", "النسبة"], boeSame(sum("pb", BOE_P), BOE_P).map(([b, n, v]) => [b, fmt(n), fmt(v), pc(v)]), [4438, 1400, 2200, 1600], [1, 2, 3]));
  body.push(D.note("الأقوى عروض الأسعار وكميات المخططات، وبعدها الأدلة والمؤشرات المنشورة، وآخرها التقدير. أي بند تقديري يتغير لما يصل عرض سعره أو كميته من المخططات.", {}));
  // 3 quantity basis
  body.push(D.h2("3. أساس الكميات"));
  body.push(D.p(R.wk || RB.wk ? `كميات الأعمال محسوبة من البرنامج الوظيفي للمنشأة (الأسرة والغرف والأقسام) ومن هندسة مبنى افتراضية${RB.wk ? ` من ${tbFloors(RB.wk.G.F)}` : ""}، وتقاس وفق قواعد الحصر في RICS NRM2، وتستبدل بكميات المخططات المعتمدة عند رفعها. كميات التجهيز من نسب تخطيطية حسب ${(BQ.STD[RB.C.id] || BQ.STD.YE)[0]}.`
    : "التقدير بسعر المتر المربع، ولا يوجد جدول أعمال تفصيلي لهذا النوع أو هذه المساحة."));
  { const refs = {}; L.filter(l => l.g === "w" && l.qr).forEach(l => { refs[l.qr] = (refs[l.qr] || 0) + l.v; });
    const rr = Object.keys(refs).sort((a, b) => refs[b] - refs[a]);
    if (rr.length) body.push(D.table(["المعيار أو الدليل المستخدم في الكميات", "قيمة البنود (ر.س)", "النسبة"], rr.map(r => [r, fmt(refs[r]), pc(refs[r])]), [6038, 2200, 1400], [1, 2])); }
  // the area against published ones of the same type, for reading only: nothing here changes a figure
  { const ar = !k && Number(t.gfa) > 0 && ((A.arefs || {})[t.en] || []);
    if (ar && ar.length) body.push(D.p(`مساحات منشورة لمنشآت من نفس النوع، تقارن بمساحة التقدير وهي ${fmt(R.area)} م² (${fmt(R.n)} ${t.unit}). النطاق يختلف بين المشاريع، فالمقارنة للاسترشاد.`, { keep: 1 }),
      D.table(["المنشأة أو الدليل", "السعة", "المساحة (م²)", "المصدر والتاريخ"], ar.map(r => [r[0], r[1], fmt(r[2]), r[3]]), [3438, 2200, 1200, 2800], [2])); }
  // 4 cost basis
  body.push(D.h2("4. أساس الأسعار"));
  body.push(D.li(`أسعار الوحدات بالريال السعودي بأسعار سنة ${A.works && A.works.baseYear || A.baseYear} للمدن الرئيسية، شاملة التوريد والتركيب والتشغيل.`));
  body.push(D.li(`أسعار الأعمال: ${A.works && A.works.srcDefault || "تقدير"}. البنود المسعرة من دليل منشور مذكورة أدناه بمصدرها وسنتها وسعرها في السعودية.`));
  { const Y = A.works && A.works.yf;
    if (Y && Y.f && R.lvl && RB.wk) {
      body.push(D.p(`${Y.method}. معامل المستوى المختار (${R.lvl.name}) هو ${Y.f[RB.wk.lv]}.`));
      body.push(D.table(["المستوى", "المعامل", "ما يمثله"], Y.comp, [1838, 1200, 6600], [1]));
      body.push(D.table(["مكون المعامل", "الأساس والمصدر"], Y.parts, [2638, 7000]));
    } }
  body.push(D.li("أسعار التجهيز تقدير: مستوى متوسط، أجهزة بشهادة CE أو FDA، وتشمل التوريد والتركيب والتشغيل. تؤكد بعروض الموردين."));
  { const g = {}; L.filter(l => l.pb === "guide").forEach(l => { (g[l.pr] = g[l.pr] || []).push(l); });
    const gs = Object.keys(g);
    if (gs.length) body.push(D.table(["البند", "سعر الوحدة في التقدير (ر.س)", "المصدر المنشور والسعر في السعودية"], gs.flatMap(s => g[s].map(l => [l.ar, fmt(l.p), s])).slice(0, 40), [3438, 1800, 4400], [1])); }
  { const Q = (inp.cf && inp.cf.t === t.en ? inp.cf.offers : []) || [];
    if (Q.length) body.push(D.table(["عرض السعر", "المقدم", "التاريخ", "الحالة"], Q.map(q => [q.ref, q.by, q.at || "", cfLive(q) ? "ساري" : "منتهي، لا يدخل"]), [2238, 3600, 1800, 2000], [2])); }
  // 5 indices and factors
  body.push(D.h2("5. تحديث الأسعار ومعاملات المشروع"));
  const cci = X.cci, med = X.med;
  body.push(D.table(["البيان", "القيمة", "المصدر"], [
    ["الرقم القياسي لتكاليف البناء", cci && cci.now ? `${cci.base.m} = ${cci.base.v}، ${cci.now.m} = ${cci.now.v}` : "غير مفعل", "الهيئة العامة للإحصاء، stats.gov.sa"],
    ["مؤشر أسعار الأجهزة الطبية WPU11790541", med && med.now ? `${med.base.m} = ${med.base.v}، ${med.now.m} = ${med.now.v}` : "غير مفعل", "مكتب إحصاءات العمل الأمريكي، data.bls.gov"],
    ["التصعيد السنوي حتى سنة التنفيذ", pct(A.esc), "افتراض بعد آخر نشرة للمؤشر"],
    ["معامل الموقع", R.loc.f.toFixed(2), R.loc.comp ? `${R.loc.name}: ${R.loc.comp}` : R.loc.name],
    ["معامل نوع المنشأة", String(t.cf), t.ar],
    ["مستوى التسعير", R.lvl.name, "حسب المقاول وفق قرار المالك"]], [2838, 1400, 5400]));
  // 6 allowances and contingency
  body.push(D.h2("6. البدلات والاحتياطي"));
  body.push(D.table(["البند", "النسبة", "الأساس"], [
    ["التصميم والإشراف", pct(S.soft[k]), "من قيمة الأعمال، إعداد المالك"],
    ["احتياطي التنفيذ للأعمال", pct(S.cont[k]), "إعداد المالك، أعلى في التأهيل"],
    ["احتياطي التصميم حسب المستوى", pct(R.dcr || 0), "GSA P-120، الجدول 2"],
    ["احتياطي التجهيز", pct(S.cont[0]), "إعداد المالك"]], [3638, 1600, 4400], [1]));
  { const W = RB.wk && RB.pk.w ? (k && RB.rh ? RB.rh[k] : RB.wk) : null;
    if (W) { const SIM = WK.simulate(W, R.loc.f, A.works.risks, A.works.spread), cont = S.cont[k] + (R.dcr || 0), cov = SIM.le(SIM.base * (1 + cont));
      body.push(D.p(`تحليل المخاطر (محاكاة مونت كارلو 4,000 حالة على أسعار وكميات الأعمال ومخاطر المشروع): التكلفة الأرجح P50 ${fmt(SIM.p50)} ر.س، والميزانية الآمنة P80 ${fmt(SIM.p80)} ر.س. الاحتياطي الحالي للأعمال ${pct(cont)} يغطي ${Math.round(cov * 100)}% من الحالات.`)); } }
  // 7 assumptions and exclusions
  body.push(D.h2("7. الافتراضات والاستثناءات"));
  [(RB.wk ? "هندسة المبنى وعدد الأدوار افتراضية من البرنامج الوظيفي حتى تتوفر المخططات." : "المساحة من عدد الوحدات ومساحة الوحدة القياسية لنوع المنشأة."),
   "الأسعار للمدن الرئيسية، ويطبق معامل الموقع للمحافظة المختارة.",
   k ? "نسب التجديد في التأهيل من تقييم حالة المبنى القائم للتخصصات المقيمة، ومن النسب الافتراضية لمستوى التأهيل للتخصصات غير المقيمة." : ""].filter(Boolean).forEach(s => body.push(D.li(s)));
  body.push(D.p("لا يشمل التقدير: قيمة الأرض، وتكاليف التمويل، والتكاليف الداخلية للمالك غير التصميم والإشراف" + (M.ops ? "" : "، وتكلفة التشغيل") + ".", { b: 1 }));
  // 8 largest lines
  body.push(D.h2("8. أكبر البنود قيمة"));
  body.push(D.p("هذه أكبر البنود في التكلفة. ابدأ بها في المراجعة.", { keep: 1 }));
  const top = L.slice().sort((a, b) => b.v - a.v).slice(0, 15);
  body.push(D.table(["البند", "القيمة (ر.س)", "النسبة", "أساس الكمية", "أساس السعر"], top.map(l => [l.ar, fmt(l.v), pc(l.v), BOE_Q[l.qb], BOE_P[l.pb]]), [3038, 1500, 900, 2000, 2200], [1, 2]));
  // 9 checks
  body.push(D.h2("9. التحقق والمقارنة"));
  { const alt = computeProject(Object.assign({}, M.d, { cls: R.eff === 1 ? 2 : 1 }), A), at = (alt.cols[k] || alt.cols[0]).total, d = c.total > 0 ? at / c.total - 1 : 0;
    body.push(D.li(`${R.eff === 1 ? "التقدير التفصيلي بجداول الكميات" : "التقدير المبدئي بسعر المتر المربع"} لنفس المشروع: ${fmt(at)} ر.س، بفرق ${sgnPct(d)} عن هذا التقدير.`)); }
  { const ac = typeof prjAcc === "function" ? prjAcc() : null;
    body.push(D.li(ac ? `الدقة المقاسة من ${ac.n} مشروع بسعر ترسية فعلي: متوسط الخطأ ${pct(ac.mape)}، والانحياز ${sgnPct(ac.bias)}، و${pct(ac.in15)} من المشاريع داخل ±15%.` : "لا توجد بعد مشاريع بسعر ترسية فعلي لقياس الدقة. تدخل من زر السعر الفعلي في مشاريعي.")); }
  body.push(D.p("مقارنة بأرقام منشورة لمشاريع البرنامج، المصدر الرسمي أولا:", { b: 1, keep: 1, after: 40, before: 80 }));
  body.push(D.table(["المشروع", "المصدر الرسمي", "تحديث لاحق", "المعتمد للمقارنة"], [
    ["مدينة الملك سلمان الطبية والتعليمية بالمهرة، المرحلة الأولى، مستشفى تعليمي 110 أسرة", "وكالة الأنباء السعودية (واس)، مارس 2021، عند انطلاق المشروع: 213 مليون ر.س", "جريدة الرياض بعد بدء التنفيذ في 2021: 225.6 مليون ر.س", "225.6 مليون ر.س، لأنه أحدث رقم للنطاق نفسه بعد بدء التنفيذ"]], [2638, 2600, 2300, 2100]));
  // 10 references
  body.push(boePub(D, L.filter(l => l.id).sort((a, b) => b.v - a.v).map(l => ({ id: l.id, ar: l.ar, up: l.p }))));
  body.push(D.h2("10. المراجع"));
  ["AACE International 34R-05 أساس التقدير، و56R-08 تصنيف تقديرات المباني، و31R-03 مراجعة التقدير",
   "RICS NRM2 قواعد الحصر التفصيلي لجداول الكميات",
   "GSA P-120 جدول احتياطي الموقع والتصميم حسب مرحلة التصميم",
   ...(k ? ["NHS Estatecode منهجية تقييم الحالة المادية للمباني الصحية القائمة"] : []),
   ...[...new Set(L.filter(l => l.qr).map(l => l.qr))]].forEach(s => body.push(D.li(s)));
  return { blob: DX.build(body.join(""), "أساس التقدير", `أساس التقدير، ${title}، ${outRef()}`), name: `أساس التقدير ${String(title).replace(/[\\/:*?"<>|]+/g, " ").trim()}.docx` };
}

// ---- basis of estimate for the school and college pricers (AACE 34R-05), same structure as the health facilities
// I: { title, kindAr, cap, E, R (education price), M (education outputs), ref, Lb (education library), cfS (confirmation state) }
function boeEduBlob(I) {
  const R = I.R, W = R.W, E = I.E, M = I.M, Lb = I.Lb, D = DX, body = [], S = A.scope || { soft: [0.1], cont: [0.1] };
  const CF = I.cfS && typeof I.cfS === "object" ? I.cfS : null, live = CF ? cfPriceMap(CF) : {};
  const qOk = (key, q) => !!(CF && CF.qs[key] && Math.abs(Number(CF.qs[key].v) - q) < 1e-6), pOk = (key, p) => live[key] != null && Math.abs(live[key] - p) < 0.005;
  const src = (A.edu && A.edu.src) || {}, own = A.edu && A.edu.rates || {}, ref = r => (Lb.REFS[r] || [r])[0];   // own: schools and colleges have their own rates in every tier
  const L = W.lines.filter(l => !l.off && l.amt > 0 && (l.d === "ffe" ? R.pk.f : R.pk.w)).map(l => {
    const it = Lb.ITEM[l.id] || {}, rk = it.rk, key = "d:" + l.id, pc = l.u === "%";
    const pb = pc ? "pct" : pOk(key, l.p) ? "quote" : rk === "@bld" ? "bld" : src[l.id] ? (/تقدير|بدل تصميمي/.test(src[l.id]) ? "team" : "pub") : own[rk] ? "team" : (A.works && A.works.cat && A.works.cat[rk]) ? wkCat(rk, W.lv) : "team";
    return { ar: l.ar, d: Lb.DISC[l.d] ? Lb.DISC[l.d].ar : "", v: l.amt, p: l.p,
      qb: pc ? "std" : qOk(key, l.q) ? "drw" : l.ref && l.ref !== "team" ? "std" : "team", qr: pc ? "" : ref(l.ref),
      pb, pr: pb === "pub" || pb === "team" && src[l.id] ? src[l.id] : pb === "guide" ? wkPrice(rk, W.lv) : "" };
  });
  const tot = L.reduce((a, l) => a + l.v, 0) || 1, pcv = v => `${(v / tot * 100).toFixed(1)}%`;
  const sum = (key, map) => Object.keys(map).map(b => { const ls = L.filter(l => l[key] === b); return [b, ls.length, ls.reduce((a, l) => a + l.v, 0)]; }).filter(r => r[1]);
  const lv = A.levels[W.lv] || { name: "" }, YE = A.countries.find(c => c.id === "YE") || A.countries[0], date = todayISO();
  const clsN = R.eff === 1 ? "مبدئي (Class 5)" : R.eff === 2 ? (R.pend ? `تفصيلي (Class 4)، في طريقه للنهائي، المؤكد ${Math.floor(R.conf * 100 + 1e-9)}%` : "تفصيلي (Class 4)") : "نهائي (Class 3)";
  body.push(D.band("أساس التقدير (Basis of Estimate)", I.title));
  body.push(D.facts([["نوع المبنى والسعة", `${I.kindAr}، ${I.cap}، ${fmt(W.G.gfa)} م²`], ["الموقع", `${YE.full || YE.name}، ${R.loc.name}`],
    ["مستوى التسعير", `${lv.name}`], ["رقم المرجع", I.ref], ["التاريخ", date]].concat(M.o.by ? [["إعداد", M.o.by]] : [])));
  body.push(D.p("هذا الملف يوضح من أين جاءت كل كمية وكل سعر في التقدير، بندا بندا. الأسعار في الجداول للمدن الرئيسية، قبل معامل الموقع والاحتياطي وزيادة الأسعار. ترتيب الملف حسب دليل AACE International 34R-05."));
  body.push(D.h2("1. ملخص التقدير"));
  body.push(D.facts([["القيمة التقديرية الإجمالية", `${fmt(M.grand)} ر.س`], ["مستوى التقدير", `${clsN} وفق تصنيف AACE 56R-08 للمباني`],
    ["المدى المتوقع", `${fmt(R.total * R.rg[0])} إلى ${fmt(R.total * R.rg[1])} ر.س`], ["القيمة المؤكدة بمصادرها (مخططات وعروض)", `${Math.floor((R.conf || 0) * 100 + 1e-9)}%`],
    ["سنة التنفيذ المتوقعة", String(R.yr)]]));
  body.push(D.p(R.eff === 1 ? `التقدير المبدئي بطريقة المساحة وسعر المتر المربع: سعر المتر ${fmt(R.rB)} ر.س مأخوذ من جدول الكميات التفصيلي لمبنى قياسي بنفس المستوى والخيارات، والأثاث ${fmt(R.rF)} ر.س للطالب. الجداول التالية تفصل جدول الكميات الذي يقاس عليه.`
    : "التقدير بجداول كميات تشتق كمياتها من البرنامج الوظيفي وهندسة المبنى، وتسعر بندا بندا." + (R.eff === 3 ? " وفي المستوى النهائي تؤكد الكميات من المخططات والأسعار من عروض المقاولين عبر قوالب التأكيد." : "")));
  body.push(D.h2("2. من أين جاءت الكميات والأسعار"));
  body.push(D.table(["أساس الكمية", "عدد البنود", "القيمة (ر.س)", "النسبة"], sum("qb", BOE_Q).map(([b, n, v]) => [BOE_Q[b], fmt(n), fmt(v), pcv(v)]), [4438, 1400, 2200, 1600], [1, 2, 3]));
  body.push(D.table(["أساس السعر", "عدد البنود", "القيمة (ر.س)", "النسبة"], boeSame(sum("pb", BOE_P), BOE_P).map(([b, n, v]) => [b, fmt(n), fmt(v), pcv(v)]), [4438, 1400, 2200, 1600], [1, 2, 3]));
  body.push(D.h2("3. أساس الكميات"));
  body.push(D.p(`المساحات من البرنامج الوظيفي (${E.kind === "college" ? "عدد الطلاب ونوع الكلية" : "عدد الفصول والمرحلة"}) وهندسة مبنى افتراضية من ${tbFloors(W.G.F)}، وتقاس الكميات وفق قواعد الحصر في RICS NRM2، وتستبدل بكميات المخططات المعتمدة عند رفعها.`));
  { const refs = {}; L.filter(l => l.qr).forEach(l => { refs[l.qr] = (refs[l.qr] || 0) + l.v; });
    const rr = Object.keys(refs).sort((a, b) => refs[b] - refs[a]);
    if (rr.length) body.push(D.table(["المعيار أو الدليل المستخدم في الكميات", "قيمة البنود (ر.س)", "النسبة"], rr.map(r => [r, fmt(refs[r]), pcv(refs[r])]), [6038, 2200, 1400], [1, 2])); }
  body.push(D.h2("4. أساس الأسعار"));
  const ownN = Object.keys(own).length;
  body.push(D.li(ownN ? `أسعار الأعمال: ${A.edu.rsrc || "تقدير"}. البنود التي ليس لها سعر خاص بالمدارس والكليات تأخذ سعر بنود المنشآت الصحية.` : `أسعار الأعمال: ${A.works && A.works.srcDefault || "تقدير"}، وهي نفس أسعار بنود المنشآت الصحية للبنود المشتركة.`));
  body.push(D.li("أسعار الأثاث والتجهيزات التعليمية: أسعار منشورة مؤرخة في السوق السعودي، والبنود التي لا سعر منشورا لها تقدير يستبدل بعروض الموردين."));
  if (ownN && E.kind !== "college" && (A.edu.refs || []).length) body.push(D.p("المدارس المنشورة في اليمن مبان بسيطة التشطيب بدون أثاث في أغلبها، ولهذا تقارن بالمستوى الأدنى بنفس الفراغات. المستوى المتوسط يضيف المعامل والملاعب والتشطيب الأفضل."), D.table(["مدارس منشورة قورن بها الإجمالي", "القيمة (دولار)", "المصدر والتاريخ"], A.edu.refs.map(r => [r[0], fmt(r[1]), r[2]]), [4238, 1600, 3800], [1]));
  { const Y = A.works && A.works.yf;
    if (Y && Y.f && !ownN) { body.push(D.p(`${Y.method}. معامل المستوى المختار (${lv.name}) هو ${Y.f[W.lv]}.`));
      body.push(D.table(["المستوى", "المعامل", "ما يمثله"], Y.comp, [1838, 1200, 6600], [1]));
      body.push(D.table(["مكون المعامل", "الأساس والمصدر"], Y.parts, [2638, 7000])); } }
  { const g = L.filter(l => (l.pb === "guide" || l.pb === "pub") && l.pr).sort((a, b) => b.v - a.v).slice(0, 40);
    if (g.length) body.push(D.table(["البند", "سعر الوحدة في التقدير (ر.س)", "المصدر المنشور والسعر"], g.map(l => [l.ar, fmt(l.p), l.pr]), [3438, 1800, 4400], [1])); }
  body.push(D.h2("5. تحديث الأسعار ومعاملات المشروع"));
  const X = A.idx || {}, cci = X.cci;
  body.push(D.table(["البيان", "القيمة", "المصدر"], [
    ["الرقم القياسي لتكاليف البناء", cci && cci.now ? `${cci.base.m} = ${cci.base.v}، ${cci.now.m} = ${cci.now.v}` : "غير مفعل", "الهيئة العامة للإحصاء، stats.gov.sa"],
    ["التصعيد السنوي حتى سنة التنفيذ", pct(A.esc), "افتراض بعد آخر نشرة للمؤشر"],
    ["معامل الموقع", (R.loc.f || 1).toFixed(2), R.loc.comp ? `${R.loc.name}: ${R.loc.comp}` : R.loc.name],
    ["مستوى التسعير", lv.name, "حسب المقاول وفق قرار المالك"]], [2838, 1400, 5400]));
  body.push(D.h2("6. البدلات والاحتياطي"));
  body.push(D.table(["البند", "النسبة", "الأساس"], [
    ["التصميم والإشراف", pct(S.soft[0]), "من قيمة الأعمال، إعداد المالك"],
    ["احتياطي التنفيذ", pct(S.cont[0]), "إعداد المالك"],
    ["احتياطي التصميم حسب المستوى", pct(R.dcr || 0), "GSA P-120، الجدول 2"]], [3638, 1600, 4400], [1]));
  body.push(D.h2("7. الافتراضات والاستثناءات"));
  ["هندسة المبنى وعدد الأدوار افتراضية من البرنامج الوظيفي حتى تتوفر المخططات.", "الأسعار للمدن الرئيسية، ويطبق معامل الموقع للمحافظة المختارة.",
   "المباني الملحقة (غرفة الحارس والمقصف) بسعر متر المبنى الرئيسي مضافا إليه 10%."].forEach(t => body.push(D.li(t)));
  body.push(D.p("لا يشمل التقدير: قيمة الأرض، وتكاليف التمويل، والتكاليف الداخلية للمالك غير التصميم والإشراف، وتكلفة التشغيل.", { b: 1 }));
  body.push(D.h2("8. أكبر البنود قيمة"));
  body.push(D.p("هذه أكبر البنود في التكلفة. ابدأ بها في المراجعة.", { keep: 1 }));
  body.push(D.table(["البند", "القيمة (ر.س)", "النسبة", "أساس الكمية", "أساس السعر"], L.slice().sort((a, b) => b.v - a.v).slice(0, 15).map(l => [l.ar, fmt(l.v), pcv(l.v), BOE_Q[l.qb], BOE_P[l.pb]]), [3038, 1500, 900, 2000, 2200], [1, 2]));
  body.push(D.h2("9. المراجع"));
  ["AACE International 34R-05 أساس التقدير، و56R-08 تصنيف تقديرات المباني", "RICS NRM2 قواعد الحصر التفصيلي لجداول الكميات", "GSA P-120 جدول احتياطي الموقع والتصميم حسب مرحلة التصميم",
   ...[...new Set(L.filter(l => l.qr).map(l => l.qr))]].forEach(t => body.push(D.li(t)));
  return { blob: DX.build(body.join(""), "أساس التقدير", `أساس التقدير، ${I.title}، ${I.ref}`), name: `أساس التقدير ${String(I.title).replace(/[\\/:*?"<>|]+/g, " ").trim()}.docx` };
}

// ---- hospital pricer: templates from the calculator's project, uploads into the works and equipment bills
function cfState() {
  const t = A.types[inp.type];
  if (!inp.cf || inp.cf.t !== t.en) inp.cf = { t: t.en, qs: {}, offers: [], meth: "avg", applied: {} };
  ["qs", "applied"].forEach(k => { if (!inp.cf[k] || typeof inp.cf[k] !== "object") inp.cf[k] = {}; });
  if (!Array.isArray(inp.cf.offers)) inp.cf.offers = [];
  if (!Array.isArray(inp.cf.qh)) inp.cf.qh = [];   // quantity uploads, newest last, for the comparison of drawing revisions
  return inp.cf;
}
// the template lines: new-building works by discipline (not in a rehabilitation estimate) and equipment by department
function cfLines(R) {
  const out = [], EN = bqEN();
  const kS = Number(inp.scope) | 0, RW = kS && R.rh ? R.rh[kS] : R.wk, pre = kS ? "r:" : "w:";
  if (R.pk.w && RW) WK.DORD.forEach(dk => RW.lines.filter(l => l.d === dk && !l.off && l.u !== "%" && l.q > 0)
    .forEach(l => out.push({ key: pre + l.id, ar: l.ar, en: l.en, u: EN && l.u === "م" ? "m" : l.u, q: l.q, q0: kS ? Math.round(l.qn * l.sh0 * 10) / 10 : l.q0, qn: l.qn, grp: EN ? WK.DISC[dk].en : WK.DISC[dk].ar })));
  if (R.bq && (R.pk.e || R.pk.f)) BQ.ord.forEach(dk => R.bq.r.lines.filter(l => l.dep === dk && !l.off && !l.added && l.q > 0 && ((R.pk.e && BQ.CATS[l.cat].grp === "e") || (R.pk.f && BQ.CATS[l.cat].grp === "f")))
    .forEach(l => out.push({ key: "e:" + l.key, ar: l.ar, en: l.en || l.ar, u: EN ? "No." : "عدد", q: l.q, q0: l.q0, grp: EN ? BQ.D[dk][1] : BQ.D[dk][0] })));
  return out;
}
const cfOvOf = (key, f) => (key[0] === "w" || key[0] === "r" ? wkOv() : bqOv())[f];
// prices from the valid quotations go into the bills; a price edited by hand afterwards is kept
function cfApplyPrices() {
  const S = cfState(), live = cfPriceMap(S), prev = S.applied || {};
  Object.keys(prev).forEach(k => { const o = cfOvOf(k, "p"), id = k.slice(2); if (!(k in live) && o[id] === prev[k]) delete o[id]; });
  Object.keys(live).forEach(k => { const o = cfOvOf(k, "p"), id = k.slice(2); if (o[id] == null || o[id] === prev[k]) o[id] = live[k]; });
  S.applied = live;
}
async function cfUpload(file) {
  const R = detR(), lines = cfLines(R), map = Object.fromEntries(lines.map(l => [l.key, l]));
  let res;
  try { res = cfParse(await cfReadXlsx(await file.arrayBuffer()), { t: R.t.en, sector: "hc" }); }
  catch (e) { res = { err: [TT("تعذرت قراءة الملف. احفظه بصيغة Excel (xlsx) ثم ارفعه.", "The file could not be read. Save it as an Excel workbook (xlsx) and upload it again.")] }; }
  if (res.err && res.err.length) return res;
  const S = cfState(), warn = [], kS = Number(inp.scope) | 0; let skip = 0, n = 0;
  if ((res.k || 0) !== kS && res.rows.some(r => r.key[0] === "w" || r.key[0] === "r"))
    return { err: [TT(`القالب منزل لنوع مشروع آخر (${A.scopes[res.k || 0]}) والمشروع الآن ${A.scopes[kS]}. نزل قالبا جديدا.`, `The template was made for another project type (${A.scopes[res.k || 0]}) and the project is now ${A.scopes[kS]}. Download a new template.`)] };
  if (res.kind === "q") {
    const was = JSON.parse(JSON.stringify(S.qs)), up = { id: Date.now(), at: todayISO(), by: res.head.by, rows: {}, gone: {} };
    res.rows.forEach(r => {
      const l = map[r.key]; if (!l) { skip++; return; }
      let v = r.key[0] === "e" ? Math.round(r.q) : Math.round(r.q * 1000) / 1000;
      if (r.key[0] === "r") { const o = wkOv(), m = o.rh[kS] = o.rh[kS] || {}; m[r.key.slice(2)] = l.qn > 0 ? v / l.qn : 0; v = Math.round(v * 10) / 10; }
      else cfOvOf(r.key, "q")[r.key.slice(2)] = v;
      n++;
      S.qs[r.key] = { v, d: r.dwg, r: r.rev, by: res.head.by, eng: res.head.eng, at: todayISO() };
      const o = was[r.key]; up.rows[r.key] = { v, d: r.dwg || "", r: r.rev || "", ov: o ? o.v : null, od: o ? o.d || "" : "", or: o ? o.r || "" : "" };
      if (l.q0 > 0 && (v > l.q0 * 2 || v < l.q0 / 2)) warn.push(TT(`${r.code} ${r.name}: ${fmt1(v)} مقابل ${fmt1(l.q0)}`, `${r.code} ${r.name}: ${fmt1(v)} against ${fmt1(l.q0)}`));
    });
    // items confirmed before from a drawing that the new upload covers, but absent from it
    const dw = new Set(Object.values(up.rows).map(x => x.d).filter(Boolean));
    Object.keys(was).forEach(k => { if (!up.rows[k] && was[k].d && dw.has(was[k].d)) up.gone[k] = { ov: was[k].v, od: was[k].d, or: was[k].r || "" }; });
    S.qh.push(up); if (S.qh.length > 12) S.qh.splice(0, S.qh.length - 12);
    res.msg = TT(`رفعت كميات ${fmt(n)} بند من حصر ${res.head.by}.`, `Quantities of ${fmt(n)} items uploaded from the take-off by ${res.head.by}.`);
  } else {
    const p = {}, b = {};
    res.rows.forEach(r => { if (!map[r.key]) { skip++; return; } p[r.key] = r.p; if (r.brand) b[r.key] = r.brand; n++; });
    S.offers = S.offers.filter(o => !(o.by === res.head.by && o.ref === res.head.ref));
    const off = { id: Date.now(), by: res.head.by, ref: res.head.ref, at: res.head.at, valid: res.head.valid > 0 ? Math.round(res.head.valid) : null, p, b };
    S.offers.push(off); cfApplyPrices();
    res.msg = TT(`رفع عرض ${res.head.by} رقم ${res.head.ref} بأسعار ${fmt(n)} بند.`, `Quotation ${res.head.ref} from ${res.head.by} uploaded with prices for ${fmt(n)} items.`)
      + (cfLive(off) ? "" : TT(" العرض منتهي الصلاحية، فأسعاره لا تدخل في التقدير.", " The quotation has expired, so its prices are not used."));
  }
  res.warn = warn; res.skip = skip; save(KEY_I, inp); changed(); return res;
}
let cfLast = null;
function cfRender() {
  const box = $("cf-card"); if (!box) return;
  const R = detR(), lines = cfLines(R), S = cfState();
  $("cf-tq").disabled = !lines.length; $("cf-tp").disabled = !lines.length;
  const m = $("cf-meth"); if (!m.options.length) m.innerHTML = CF_METH.map(([k2, a]) => `<option value="${k2}">${esc(a)}</option>`).join(""); m.value = S.meth || "avg";
  $("cf-res").innerHTML = cfResultHtml(cfLast);
  if (typeof dxfRender === "function" && dxfR) dxfRender();
  const rv = $("rv-card"); if (rv) { $("rv-rev").innerHTML = lines.length ? rvRevisionHtml(S, R) : ""; $("rv-top").innerHTML = rvParetoHtml(R); $("rv-xl").disabled = !lines.length; }
  $("cf-st").innerHTML = (lines.length ? cfStatusHtml(S, R.conf, lines.length) : `<p class="hint">${TT("لا توجد بنود تفصيلية لهذا المشروع. القوالب متاحة عندما يكون للمشروع جدول أعمال أو جدول تجهيز تفصيلي.", "This project has no detailed lines. The templates are available when the project has a detailed works or equipment bill.")}</p>`);
}
(() => {
  const box = $("cf-card"); if (!box) return;
  const dl = kind => {
    const R = detR(), lines = cfLines(R); if (!lines.length) return;
    const tn = R.t.ar.replace(/[\\/:*?"<>|]+/g, " ").trim();
    const sheets = cfBook(kind, lines, { t: R.t.en, sector: "hc", k: Number(inp.scope) | 0,
      title: `${kind === "q" ? (Number(inp.scope) ? "قالب حصر كميات التأهيل من مخططات المسح" : "قالب حصر الكميات من المخططات") : "قالب تسعير البنود"}، ${R.t.ar}${Number(inp.scope) ? "، " + A.scopes[Number(inp.scope)] : ""}`,
      sub: `${R.C.full}، ${fmt(R.n)} ${R.t.unit}، ${fmt(R.area)} م²، التاريخ ${todayISO()}` });
    const name = `${kind === "q" ? "قالب الكميات" : "قالب الأسعار"} ${tn}.xlsx`;
    saveBlob(XL.build({ title: name, sheets }), name);
  };
  $("cf-tq").addEventListener("click", () => dl("q"));
  if ($("rv-xl")) $("rv-xl").addEventListener("click", () => { const R = detR(), name = `مراجعة التقدير ${R.t.ar.replace(/[\\/:*?"<>|]+/g, " ").trim()}.xlsx`; saveBlob(XL.build({ title: name, sheets: rvBook(R) }), name); });
  $("cf-tp").addEventListener("click", () => dl("p"));
  $("cf-file").addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return; e.target.value = "";
    cfLast = await cfUpload(f); cfRender(); });
  $("cf-meth").addEventListener("change", e => { const S = cfState(); S.meth = CF_METH.some(x => x[0] === e.target.value) ? e.target.value : "avg"; cfApplyPrices(); save(KEY_I, inp); changed(); cfRender(); });
  box.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-cfx]"); if (!b) return;
    const S = cfState(), a = b.dataset.cfx;
    if (a.startsWith("del:")) { S.offers = S.offers.filter(o => String(o.id) !== a.slice(4)); cfApplyPrices(); }
    else if (a === "clearq") { const kS = Number(inp.scope) | 0;
      Object.keys(S.qs).forEach(k => { const id = k.slice(2);
        if (k[0] === "r") { const m = (wkOv().rh || {})[kS]; if (m) delete m[id]; } else { const o = cfOvOf(k, "q"); if (o[id] === S.qs[k].v) delete o[id]; } }); S.qs = {}; S.qh = []; }
    cfLast = null; save(KEY_I, inp); changed(); cfRender();
  });
})();

// ---------------- reading quantities from an AutoCAD drawing (DXF) ----------------
// The drawing is read on this device by js/hfce-dxf.js and never sent anywhere. Each group found (block, door width,
// wall thickness, layer) is linked once to a bill item; the links are kept on this device for the next drawings of the
// same office. The quantities fill the designer's quantities template, which then goes through the normal upload and
// review: nothing enters the estimate straight from the drawing.
const fmtD = (v, d) => new Intl.NumberFormat("en-US", { maximumFractionDigits: d == null ? 0 : d }).format(v);
const KEY_DXF = "hcp-dxf-map-v1";
var dxfR = null, dxfFile = "";   // var: cfRender may run before this line
const dxfMap = () => { try { return JSON.parse(localStorage.getItem(KEY_DXF) || "{}") || {}; } catch (e) { return {}; } };
const dxfMapSave = m => { try { localStorage.setItem(KEY_DXF, JSON.stringify(m)); } catch (e) { /* storage full or blocked */ } };
// the measure an item takes from a group follows the unit of the item
function dxfMeasure(kind, u, g, o) {
  const m2 = /م²|m2|m²/.test(u), m3 = /م³|m3|m³/.test(u), m1 = !m2 && !m3 && /^(م|م\.ط|m|lm)$/.test(String(u).trim()), cnt = !m1 && !m2 && !m3 && !/%|طن|كجم|kg|ton/i.test(u);
  if (kind === "b" || kind === "d") return cnt ? { q: g.n, how: TT("العدد", "count") } : null;
  if (kind === "w") { if (m1) return { q: g.len, how: TT("الطول", "length") }; if (m2) return { q: g.len * o.h, how: TT(`الطول × ارتفاع ${fmtD(o.h, 2)} م`, `length × height ${fmtD(o.h, 2)} m`) };
    if (m3) return { q: g.len * o.h * g.t / 100, how: TT(`الطول × الارتفاع × السماكة`, "length × height × thickness") }; return null; }
  if (kind === "l") { if (m1) return { q: g.len, how: TT("طول الخطوط", "line length") }; if (m2) return g.area > 0 ? { q: g.area, how: TT("مساحة الأشكال المقفولة", "closed area") } : null; return null; }
  return null;
}
function dxfGroups(R) {
  const G = [];
  R.blocks.forEach(b => G.push({ id: "b:" + b.key, kind: "b", g: b, label: b.name || TT(`بلوك ديناميكي ${b.w}×${b.h} سم`, `Dynamic block ${b.w}×${b.h} cm`), qty: `${fmt(b.n)}`, svg: b.svg }));
  R.doors.forEach(d => G.push({ id: "d:" + d.w, kind: "d", g: d, label: TT(`باب مرسوم بدون بلوك، عرض ${fmtD(d.w, 2)} م`, `Door drawn without a block, ${fmtD(d.w, 2)} m wide`), qty: fmt(d.n) }));
  R.walls.forEach(w => G.push({ id: "w:" + w.t, kind: "w", g: w, label: TT(`جدار سماكة ${w.t} سم`, `Wall ${w.t} cm thick`), qty: `${fmtD(w.len, 1)} م` }));
  R.layers.forEach(l => G.push({ id: "l:" + l.name, kind: "l", g: l, label: TT(`الطبقة ${l.name}`, `Layer ${l.name}`), qty: `${fmtD(l.len, 1)} م${l.area > 0 ? `، ${fmtD(l.area, 1)} م²` : ""}` }));
  return G;
}
function dxfOpts() { const h = Number(($("dxf-h") || {}).value) || 3, f = Math.max(1, Math.round(Number(($("dxf-f") || {}).value) || 1)); return { h, f }; }
function dxfQuantities() {
  if (!dxfR) return { pre: {}, n: 0 };
  const lines = cfLines(detR()), by = Object.fromEntries(lines.map(l => [l.key, l])), M = dxfMap(), o = dxfOpts(), pre = {};
  const dwg = (($("dxf-dwg") || {}).value || "").trim() || dxfFile, rev = (($("dxf-rev") || {}).value || "").trim();
  dxfGroups(dxfR).forEach(G => { const key = M[G.id], l = key && by[key]; if (!l) return; const m = dxfMeasure(G.kind, l.u, G.g, o); if (!m) return;
    const p = pre[key] = pre[key] || { q: 0, dwg, rev, src: [] }; p.q += m.q * o.f; p.src.push(G.label); });
  Object.values(pre).forEach(p => { p.note = TT("من مخطط DXF: ", "From DXF drawing: ") + p.src.join("، ").slice(0, 240); });
  return { pre, n: Object.keys(pre).length };
}
function dxfRender() {
  const box = $("dxf-res"); if (!box) return;
  const btn = $("dxf-tq");
  if (!dxfR) { box.innerHTML = ""; if (btn) btn.disabled = true; return; }
  const R = dxfR, lines = cfLines(detR()), M = dxfMap(), o = dxfOpts(), P = detR();
  const grpOpts = sel => { let g = null, h = `<option value="">${TT("بدون ربط", "Not linked")}</option>`;
    lines.forEach(l => { if (l.grp !== g) { if (g !== null) h += "</optgroup>"; g = l.grp; h += `<optgroup label="${esc(g)}">`; }
      h += `<option value="${esc(l.key)}" ${l.key === sel ? "selected" : ""}>${esc(bqEN() ? (l.en || l.ar) : l.ar)} (${esc(l.u)})</option>`; });
    return h + (g !== null ? "</optgroup>" : ""); };
  const by = Object.fromEntries(lines.map(l => [l.key, l]));
  const rowsOf = kind => dxfGroups(R).filter(G => G.kind === kind).map(G => {
    const key = M[G.id] || "", l = by[key], m = l ? dxfMeasure(G.kind, l.u, G.g, o) : null;
    const res = !key ? "" : !l ? TT("البند غير موجود في هذا المشروع", "Item not in this project") : m ? `${fmtD(m.q * o.f, 1)} ${esc(l.u)}<br><span class="hint">${esc(m.how)}${o.f > 1 ? ` × ${o.f}` : ""}</span>` : `<span class="dxf-bad">${TT("وحدة البند لا تناسب هذه المجموعة", "The item unit does not fit this group")}</span>`;
    return `<tr><td class="dxf-svg">${G.svg || ""}</td><td>${esc(G.label)}</td><td class="n">${G.qty}</td><td><select data-dxf="${esc(G.id)}" aria-label="${esc(TT("ربط ", "Link ") + G.label)}">${grpOpts(key)}</select></td><td class="n">${res}</td></tr>`; }).join("");
  const sec = (title, kind, hint) => { const rows = rowsOf(kind); if (!rows) return "";
    return `<h3 class="dxf-h">${title}</h3>${hint ? `<p class="hint">${hint}</p>` : ""}<div class="tablewrap"><table class="bq-table dxf-tb" data-no-tr><thead><tr><th></th><th>${TT("المجموعة", "Group")}</th><th class="n">${TT("المقروء", "Read")}</th><th>${TT("بند جدول الكميات", "Bill item")}</th><th class="n">${TT("الكمية", "Quantity")}</th></tr></thead><tbody>${rows}</tbody></table></div>`; };
  const unread = Object.keys(R.unread).map(t => `${t} (${fmt(R.unread[t])})`).concat(R.xrefs.map(x => TT(`ملف مربوط غير مرسل: ${x}`, `Linked file not sent: ${x}`)));
  const how = { header: TT("من إعدادات الملف", "from the file settings"), doors: TT("مستنتجة من مقاس الأبواب", "inferred from the door sizes"), size: TT("مستنتجة من حجم الرسمة، تأكد منها", "inferred from the drawing size, check it") }[R.units.how];
  const gross = R.outline ? R.outline.area : 0, proj = P.area || 0, ratio = gross && proj ? gross * o.f / proj : 0;
  const chk = !gross ? TT("لم يجد التطبيق حدا خارجيا واضحا للمبنى، فلم يقارن المساحة.", "No clear outline of the building was found, so the area was not compared.")
    : TT(`الحد الخارجي ${fmtD(gross, 1)} م²${o.f > 1 ? ` × ${o.f} أدوار` : ""} مقابل مساحة المشروع ${fmt(proj)} م² (${Math.round(ratio * 100)}%).`, `Outline ${fmtD(gross, 1)} m²${o.f > 1 ? ` × ${o.f} floors` : ""} against the project area ${fmt(proj)} m² (${Math.round(ratio * 100)}%).`)
      + (ratio && (ratio < 0.7 || ratio > 1.3) ? " " + TT("الفرق كبير: راجع الوحدة أو عدد الأدوار أو أن المخطط لكامل المبنى.", "The gap is large: check the unit, the number of floors, or whether the drawing covers the whole building.") : "");
  const sp = R.spaces.filter(s => !s.isOutline).slice(0, 60).map(s => `<tr><td>${esc(s.name || TT("بدون اسم", "No name"))}</td><td>${esc(s.layer)}</td><td class="n">${fmtD(s.area, 1)}</td></tr>`).join("");
  const Q = dxfQuantities();
  box.innerHTML = `<div class="dxf-sum" role="status">
      <p><b>${esc(dxfFile)}</b>: ${TT("الوحدة", "Unit")} ${esc(R.units.name)} (${how})، ${fmt(R.counts.ents)} ${TT("عنصر", "entities")}، ${fmt(R.blocks.reduce((a, b) => a + b.n, 0))} ${TT("بلوك", "blocks")}، ${fmt(R.spaces.length)} ${TT("شكل مقفول", "closed shapes")}.</p>
      <p>${chk}</p>
      ${unread.length ? `<p class="dxf-bad">${TT("لم يقرأ", "Not read")}: ${esc(unread.join("، "))}</p>` : ""}
      <p class="hint">${TT(`بنود مربوطة: ${Q.n}. الربط يحفظ في هذا الجهاز ويستخدم مع مخططات نفس المكتب.`, `Linked items: ${Q.n}. Links are kept on this device for drawings of the same office.`)}</p></div>
    ${sec(TT("العناصر المتكررة (البلوكات)", "Repeated objects (blocks)"), "b", TT("العدد يشمل البلوكات المتداخلة داخل بلوكات أخرى.", "The count includes blocks nested in other blocks."))}
    ${sec(TT("أبواب مرسومة بدون بلوك", "Doors drawn without a block"), "d", "")}
    ${sec(TT("الجدران", "Walls"), "w", TT("من كل خطين متوازيين على مسافة سماكة جدار. الكمية بالمتر الطولي أو بالمتر المربع بالارتفاع حسب وحدة البند، قبل خصم فتحات الأبواب والنوافذ.", "From pairs of parallel lines one wall thickness apart. Length or area by the height, by the unit of the item, before deducting door and window openings."))}
    ${sec(TT("الطبقات", "Layers"), "l", "")}
    ${sp ? `<details class="dxf-sp"><summary>${TT(`الفراغات المقروءة (${fmt(R.spaces.filter(s => !s.isOutline).length)})، مجموعها ${fmtD(R.spaceArea, 1)} م²`, `Spaces read (${fmt(R.spaces.filter(s => !s.isOutline).length)}), total ${fmtD(R.spaceArea, 1)} m²`)}</summary><div class="tablewrap"><table class="bq-table" data-no-tr><thead><tr><th>${TT("الاسم", "Name")}</th><th>${TT("الطبقة", "Layer")}</th><th class="n">${TT("المساحة م²", "Area m²")}</th></tr></thead><tbody>${sp}</tbody></table></div></details>` : ""}`;
  if (btn) btn.disabled = !Q.n;
}
(() => {
  const f = $("dxf-file"); if (!f) return;
  f.addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0]; if (!file) return; e.target.value = "";
    const st = $("dxf-st"); st.textContent = TT("جاري قراءة المخطط...", "Reading the drawing...");
    try {
      if (!/\.dxf$/i.test(file.name)) throw new Error("ext");
      if (file.size > 80 * 1024 * 1024) throw new Error("size");
      const txt = await file.text(); dxfFile = file.name.replace(/\.dxf$/i, ""); dxfR = DXF.analyze(DXF.parse(txt)); st.textContent = "";
      if (!$("dxf-dwg").value) $("dxf-dwg").value = dxfFile;
    } catch (err) {
      dxfR = null;
      st.textContent = err.message === "dwg" || err.message === "ext" ? TT("الملف ليس DXF. احفظه من AutoCAD بصيغة DXF (Save As ثم DXF) وارفعه.", "The file is not DXF. Save it from AutoCAD as DXF (Save As, DXF) and upload it.")
        : err.message === "binary" ? TT("الملف DXF ثنائي. احفظه من AutoCAD بصيغة DXF نصية (ASCII).", "The file is a binary DXF. Save it from AutoCAD as ASCII DXF.")
        : err.message === "size" ? TT("الملف أكبر من 80 ميجابايت.", "The file is larger than 80 MB.") : TT("تعذرت قراءة الملف.", "The file could not be read.");
    }
    dxfRender();
  });
  const h = $("dxf-h"); if (h && !h.value) { const R = detR(), G = R.wk && R.wk.G; h.value = G ? Math.round((G.fh - 0.7) * 10) / 10 : 3; }
  ["dxf-h", "dxf-f", "dxf-dwg", "dxf-rev"].forEach(id => $(id).addEventListener("input", () => dxfRender()));
  $("dxf-res").addEventListener("change", e => { const s = e.target.closest && e.target.closest("select[data-dxf]"); if (!s) return;
    const M = dxfMap(); if (s.value) M[s.dataset.dxf] = s.value; else delete M[s.dataset.dxf]; dxfMapSave(M); dxfRender(); });
  $("dxf-clear").addEventListener("click", () => { dxfMapSave({}); dxfRender(); });
  $("dxf-tq").addEventListener("click", () => {
    const R = detR(), lines = cfLines(R), Q = dxfQuantities(); if (!lines.length || !Q.n) return;
    const tn = R.t.ar.replace(/[\\/:*?"<>|]+/g, " ").trim();
    const sheets = cfBook("q", lines, { t: R.t.en, sector: "hc", k: Number(inp.scope) | 0, pre: Q.pre,
      title: `${Number(inp.scope) ? "قالب حصر كميات التأهيل من مخططات المسح" : "قالب حصر الكميات من المخططات"}، ${R.t.ar}`,
      sub: `${R.C.full}، ${fmt(R.n)} ${R.t.unit}، ${fmt(R.area)} م²، التاريخ ${todayISO()}، كميات مقروءة من المخطط ${dxfFile} تراجع قبل الرفع` });
    const name = `قالب الكميات من المخطط ${tn}.xlsx`;
    saveBlob(XL.build({ title: name, sheets }), name);
  });
})();

// admin: the reference projects registry
let refEdit = null;
function refAdminHtml() {
  if (!isAdmin()) return "";
  const e = refEdit || {}, typeOpts = A.types.map(t => `<option value="${esc(t.en)}" ${t.en === (e.type || A.types[inp.type].en) ? "selected" : ""}>${esc(t.ar)}</option>`).join("");
  const YE = A.countries.find(c => c.id === "YE") || A.countries[0];
  const fld = (k, lab, type, v, extra) => `<label class="field"><span>${esc(lab)}</span><input type="${type}" data-rf="${k}" value="${v != null ? esc(v) : ""}" ${extra || ""}></label>`;
  return `<details class="card bq-drv-box" id="wk-reg" ${refEdit ? "open" : ""} style="margin-top:12px">
    <summary>سجل المشاريع المرجعية (${REFS.length})</summary>
    <p class="hint">بيانات محمية في قاعدة بيانات التطبيق، تظهر أسماء المشاريع للمشرفين فقط، وتستخدم في التنبيه بالمشاريع المشابهة وفي الانحدار الخطي.</p>
    <div class="tablewrap"><table class="bq-table"><thead><tr><th>المشروع</th><th>النوع</th><th class="n">الوحدات</th><th class="n">المساحة م²</th><th class="n">السنة</th><th class="n">الأعمال الإنشائية</th><th class="n">التكلفة الكلية</th><th></th></tr></thead><tbody>
    ${REFS.map((r, i) => `<tr><td>${esc(refName(r, i))}</td><td>${esc((A.types.find(t => t.en === r.type) || {}).ar || r.type)}</td><td class="n">${fmt(Number(r.units) || 0)}</td><td class="n">${fmt(Number(r.area))}</td><td class="n">${r.year}</td><td class="n">${r.works ? fmt(Number(r.works)) : ""}</td><td class="n">${r.total ? fmt(Number(r.total)) : ""}</td>
      <td><button type="button" class="linkbtn" data-act="refedit" data-id="${r.id}">تعديل</button> <button type="button" class="linkbtn danger" data-act="refdel" data-id="${r.id}">حذف</button></td></tr>`).join("") || `<tr><td colspan="8" class="hint">لا توجد مشاريع مرجعية بعد.</td></tr>`}
    </tbody></table></div>
    <div class="bq-drv" style="margin-top:10px">
      ${fld("name", "اسم المشروع", "text", e.name, 'maxlength="200"')}
      <label class="field"><span>نوع المشروع</span><select data-rf="type">${typeOpts}</select></label>
      <label class="field"><span>الموقع</span><select data-rf="loc">${YE.locations.map((l, i) => `<option value="${i}" ${i === (e.loc != null ? +e.loc : 0) ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>
      <label class="field"><span>المستوى</span><select data-rf="level">${A.levels.map((l, i) => `<option value="${i}" ${i === (e.level != null ? +e.level : 1) ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>
      ${fld("units", "عدد الوحدات (أسرة أو غيرها)", "number", e.units, 'min="0"')}
      ${fld("area", "المساحة الإجمالية م²", "number", e.area, 'min="1"')}
      ${fld("floors", "عدد الأدوار", "number", e.floors, 'min="1"')}
      ${fld("year", "سنة الترسية أو التنفيذ", "number", e.year || A.baseYear, 'min="1990" max="2100"')}
      ${fld("works", "قيمة الأعمال الإنشائية والموقع (ر.س)", "number", e.works, 'min="0"')}
      ${fld("total", "التكلفة الكلية مع التجهيز (ر.س)", "number", e.total, 'min="0"')}
      <label class="field"><span>حالة الرقم</span><select data-rf="status">${[["actual", "تكلفة فعلية منفذة"], ["awarded", "قيمة عقد مرسى"], ["estimate", "تقدير معتمد"]].map(([v, l]) => `<option value="${v}" ${v === (e.status || "actual") ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${fld("notes", "ملاحظات", "text", e.notes, 'maxlength="2000"')}
    </div>
    <div class="bq-actions" style="margin-top:10px"><button type="button" class="btn" data-act="refsave">${refEdit && refEdit.id ? "حفظ التعديل" : "إضافة المشروع"}</button>${refEdit ? `<button type="button" class="btn ghost" data-act="refcancel">إلغاء</button>` : ""}<span class="hint" id="wk-ref-st" role="status"></span></div>
  </details>`;
}
(() => {
  const pw = $("p-wk"); if (!pw) return;
  pw.addEventListener("click", async ev => {
    const b = ev.target.closest && ev.target.closest("button[data-act^='ref']"); if (!b || !isAdmin()) return;
    const act = b.dataset.act, id = Number(b.dataset.id);
    if (act === "refedit") { refEdit = Object.assign({}, REFS.find(r => r.id === id)); renderWorks(); return; }
    if (act === "refcancel") { refEdit = null; renderWorks(); return; }
    if (act === "refdel") { if (!confirm("حذف المشروع المرجعي نهائيا؟")) return; try { await window.__rpc("admin_delete_ref_project", { p_id: id }); } catch (e) { alert("تعذر الحذف"); } await window.__loadRefs(); return; }
    if (act === "refsave") {
      const box = $("wk-reg"), v = k => { const el = box.querySelector(`[data-rf="${k}"]`); return el ? el.value.trim() : ""; }, st = $("wk-ref-st");
      const p = { name: v("name"), type: v("type"), country: "YE", loc: +v("loc"), level: +v("level"), units: Number(v("units")) || 0, area: Number(v("area")), floors: v("floors"), year: Number(v("year")), works: v("works"), total: v("total"), status: v("status"), notes: v("notes") };
      if (refEdit && refEdit.id) p.id = refEdit.id;
      if (!p.name || !(p.area > 0) || !(p.year >= 1990) || !(Number(p.works) > 0 || Number(p.total) > 0)) { st.textContent = "أدخل الاسم والمساحة والسنة وقيمة واحدة على الأقل من التكلفة."; return; }
      b.disabled = true; st.textContent = "جار الحفظ…";
      try { await window.__rpc("admin_save_ref_project", { p }); refEdit = null; await window.__loadRefs(); }
      catch (e) { b.disabled = false; st.textContent = "تعذر الحفظ، تحقق من الاتصال والصلاحية."; }
    }
  });
  pw.addEventListener("change", ev => { if (ev.target.closest && ev.target.closest("#wk-reg")) ev.stopPropagation(); }, true);
})();

/* OUT-BEGIN */
/* ---------------- deliverables (المخرجات): package selection, indicative quotation, bills of quantities ---------------- */
const Q_PK = [["con", "إنشاء المستشفى", "بناء جديد بكامل أعماله"], ["reh", "تأهيل المستشفى", "إعادة تأهيل مبنى قائم"], ["eqp", "تجهيز المستشفى", "أجهزة طبية وأثاث وتقنية معلومات"], ["ops", "تشغيل المستشفى", "إدارة وتشغيل وصيانة"]];
function outSel() {
  if (!inp.out || typeof inp.out !== "object") inp.out = {};
  const o = inp.out;
  const at = inp.pkg + "|" + inp.scope + "|" + (isVeh(A.types[inp.type]) ? "v" : "");
  if (o.init !== 1 || o.at !== at) {
    // the packages follow the calculator's work package and scope; a later change there selects them again
    const R0 = computeProject(inp, A);
    o.reh = inp.scope > 0 && R0.pk.w ? 1 : 0; o.con = inp.scope > 0 ? 0 : (R0.pk.w ? 1 : 0); o.rehLv = inp.scope > 0 ? inp.scope : 2;
    o.eqp = (R0.pk.e || R0.pk.f) ? 1 : 0; o.at = at;
    if (isVeh(R0.t)) { o.con = 0; o.reh = 0; o.eqp = 1; o.ops = 0; }
    if (o.init !== 1) { o.init = 1; o.ops = R0.ops && R0.ops.on ? 1 : 0; o.name = ""; o.ref = ""; o.by = ""; o.valid = ""; o.gov = ""; o.dist = ""; o.dur = ""; }
  }
  return o;
}
// the calculator inputs with the selected packages applied, so the documents and the calculator share one engine
function outInp() {
  const o = outSel(), d = clone(inp), w = (o.con || o.reh) ? 1 : 0, e = o.eqp ? 1 : 0;
  // equipping without works keeps the calculator's scope, which scales the equipment of an existing building
  d.scope = o.reh ? Math.min(3, Math.max(1, Number(o.rehLv) || 2)) : (!w && e ? Math.min(3, Math.max(0, Number(inp.scope) || 0)) : 0);
  // equipping keeps what the calculator's package includes (medical equipment with or without furnishing), so the quotation equals the calculator total
  const cur = A.packages[inp.pkg] || {}, ef = e && (cur.e || cur.f) ? { e: !!cur.e, f: !!cur.f } : { e: !!(e || !w), f: !!(e || !w) };
  let pi = A.packages.findIndex(p => !!p.w === !!w && !!p.e === ef.e && !!p.f === ef.f);
  if (pi < 0) pi = A.packages.findIndex(p => !!p.w === !!w && !!p.e === !!(e || !w) && !!p.f === !!(e || !w));
  d.pkg = pi >= 0 ? pi : inp.pkg;
  if (o.ops) { d.ops = Number(inp.ops) > 0 ? inp.ops : 3; d.opsOnly = !w && !e; } else { d.ops = 0; d.opsOnly = false; }
  return d;
}
function outModel() {
  const o = outSel(), d = outInp(), R = computeProject(d, A), k = d.scope, c = R.cols[k], S = A.scope;
  const works = !!(o.con || o.reh), eq = !!o.eqp, ops = !!(o.ops && R.ops && R.ops.on), cap = works || eq;
  const escOf = v => c.base > 0 ? c.escv * v / c.base : 0, G = [];
  if (works) {
    const cw = (c.b + c.x + c.s) * S.cont[k] + (c.dc || 0), sub = c.b + c.x + c.s + cw;
    G.push({ id: o.reh ? "reh" : "con", title: o.reh ? `تأهيل المستشفى (${A.scopes[k]})` : "إنشاء المستشفى", lines: [["أعمال المبنى بكامل أنظمته", c.b], ["أعمال الموقع العام", c.x], ["التصميم والإشراف", c.s], [`الاحتياطي (${pct(S.cont[k])})`, cw]].concat(c.escv > 0 ? [[`التصعيد السعري حتى سنة ${d.year}`, escOf(sub)]] : []) });
  }
  if (eq) {
    const se = c.e + c.ad + c.ff, ce = se * S.cont[0];
    if (isVeh(R.t)) G.push({ id: "eqp", title: `توريد سيارات الإسعاف المجهزة (${vehCap(R.n)})`, lines: [["سيارات الإسعاف مع التحويل الطبي والتجهيزات والنقل والتسليم", c.e + c.ad + c.ff], [`الاحتياطي (${pct(S.cont[0])})`, ce]].concat(c.escv > 0 ? [[`التصعيد السعري حتى سنة ${d.year}`, escOf(se + ce)]] : []) });
    else G.push({ id: "eqp", title: "تجهيز المستشفى", lines: (R.pk.e || !R.pk.f ? [["الأجهزة الطبية", c.e + c.ad]] : []).concat(R.pk.f ? [["التأثيث وتقنية المعلومات", c.ff]] : [], [[`الاحتياطي (${pct(S.cont[0])})`, ce]], c.escv > 0 ? [[`التصعيد السعري حتى سنة ${d.year}`, escOf(se + ce)]] : []) });
  }
  if (ops) G.push({ id: "ops", title: `تشغيل المستشفى (${OPS_LVN[R.ops.lv]})`, lines: [[`التشغيل لمدة ${R.ops.years} ${R.ops.years > 2 && R.ops.years < 11 ? "سنوات" : "سنة"} بتكلفة سنوية ${fmt(R.ops.cur.annual)} ر.س`, R.ops.cur.total]] });
  G.forEach(g => { g.total = g.lines.reduce((s, l) => s + l[1], 0); });
  const capex = cap && !(R.ops && R.ops.only) ? c.total : 0, opTot = ops ? R.ops.cur.total : 0;
  return { o, d, R, k, c, works, eq, ops, G, capex, opTot, grand: capex + opTot, any: works || eq || ops, RG: rangeOf(works ? R : { cls: R.cls, eff: R.eff, conf: R.conf, bq: R.bq, cols: [{ b: 0, x: 0 }] }) };
}
function outRef() { const o = outSel(); return o.ref || ("HFCE-" + todayISO().replace(/-/g, "") + "-" + String(Math.round(computeProject(outInp(), A).cols[0].total) % 9973).padStart(4, "0")); }

function renderOut() {
  const po = $("p-out"); if (!po || po.hidden) return;
  clsBars();
  const act = document.activeElement, keep = act && act.dataset && act.dataset.o ? act.dataset.o : null;
  const M = outModel(), o = M.o, R = M.R, hasOps = !!(R.t.unit === "سرير" && opsSrc(A, R.C));
  const cpk = A.packages[inp.pkg] || {}, noF = !!(cpk.e && !cpk.f);   // the calculator's package has medical equipment without furnishing
  const veh = isVeh(R.t);
  $("out-pk").innerHTML = (veh ? [["eqp", "توريد سيارات الإسعاف", "المركبة والتجهيزات الطبية والنقل والتسليم"]] : Q_PK).map(([k, lab, sub]) => {
    const dis = k === "ops" && !hasOps; if (k === "eqp" && noF) sub = "أجهزة طبية بدون تأثيث";
    return `<label class="out-pk ${o[k] ? "on" : ""} ${dis ? "dis" : ""}"><input type="checkbox" data-o="${k}" ${o[k] ? "checked" : ""} ${dis ? "disabled" : ""}><span><b>${lab}</b><small>${dis ? "غير متاح لهذا النوع أو هذه الدولة" : sub}</small></span></label>`;
  }).join("");
  $("out-reh").hidden = !o.reh;
  $("out-rehlv").innerHTML = A.scopes.slice(1).map((s, i) => `<option value="${i + 1}" ${i + 1 === Number(o.rehLv) ? "selected" : ""}>${esc(s)}</option>`).join("");
  [["name", o.name], ["ref", o.ref], ["by", o.by], ["valid", o.valid], ["gov", o.gov], ["dist", o.dist], ["dur", o.dur]].forEach(([k, v]) => { const el = po.querySelector(`[data-o="${k}"]`); if (el && el !== act) el.value = v || ""; });
  po.querySelector('[data-o="ref"]').placeholder = outRef();
  ["out-quote", "out-boq", "out-boe"].forEach(id => { $(id).disabled = !M.any; });
  { const ok = !!(A.tpl && A.tpl.con && A.tpl.con.k), b = $("out-tender");
    b.disabled = !(ok && (o.con || o.reh)); b.title = !ok ? "نموذج الكراسة غير متاح" : !(o.con || o.reh) ? "اختر حزمة إنشاء المستشفى أو تأهيله" : "";
    b.textContent = o.reh ? "كراسة الشروط والمواصفات للتأهيل (Word)" : "كراسة الشروط والمواصفات للإنشاء (Word)";
    const okE = !!(A.tpl && A.tpl.eqp && A.tpl.eqp.k), e = $("out-eqb"), hasE = !!(o.eqp && R.bq && eqLines(M).length);
    e.disabled = !(okE && hasE); e.title = !okE ? "نموذج جدول الكميات غير متاح" : !hasE ? "اختر حزمة تجهيز المستشفى" : "";
    const okD = !!(A.tpl && A.tpl.eqd && A.tpl.eqd.k), d = $("out-eqd");
    d.disabled = !(okD && hasE); d.title = !okD ? "نموذج كراسة التجهيز غير متاح" : !hasE ? "اختر حزمة تجهيز المستشفى" : "";
    $("out-eqp-pr").hidden = true;
    d.hidden = veh; b.dataset.veh = veh ? "1" : ""; e.dataset.veh = veh ? "1" : "";
    if (veh) {
      const okA = !!(A.tpl && A.tpl.amb && A.tpl.amb.k), okX = !!(A.tpl && A.tpl.ambx && A.tpl.ambx.k), n = R.n > 0;
      b.disabled = !(okA && n); b.title = !okA ? "نموذج كراسة الإسعاف غير متاح" : !n ? "اكتب عدد سيارات الإسعاف" : ""; b.textContent = "كراسة الشروط والمواصفات لتوريد سيارات الإسعاف (Word)";
      e.disabled = !(okX && n); e.title = !okX ? "نموذج جدول الإسعاف غير متاح" : !n ? "اكتب عدد سيارات الإسعاف" : ""; e.textContent = "جدول الكميات والمواصفات لسيارات الإسعاف بنموذج البرنامج (Excel)";
    } else e.textContent = "جدول كميات ومواصفات التجهيز بنموذج البرنامج (Excel)";
    $("out-tender-hint").textContent = veh ? "كراسة الإسعاف وجدول كمياتها بنموذج البرنامج: يتغير فيهما عدد السيارات والمحافظة، والكمية الإجمالية لكل بند تحسب من عدد السيارات. أرفق الجدول مع الكراسة فهو ملحقها الأول." : "الكراسة بنموذج البرنامج: الأجزاء الثابتة كما هي، ونطاق العمل والشروط الخاصة والمواصفات الفنية تتولد من بيانات المشروع. وكراسة التأهيل تبنى على نتيجة تقييم حالة المبنى إن وجدت."; }
  $("out-brand").hidden = !(typeof isAdmin === "function" && isAdmin());
  { const B = A.brand || {}; [["out-org", B.org], ["out-unit", B.unit]].forEach(([id, v]) => { const el = $(id); if (el !== act && !el.dataset.t) { el.value = v || ""; } }); }
  cfRender();
  $("q-wrap").innerHTML = M.any ? quoteHtml(M) : `<div class="card bq-none"><h2>اختر حزمة واحدة على الأقل</h2><p class="hint">حدد ما يشمله المشروع من الإنشاء أو التأهيل أو التجهيز أو التشغيل ليظهر عرض السعر.</p></div>`;
  if (keep) { const el = po.querySelector(`[data-o="${CSS.escape(keep)}"]`); if (el && el !== document.activeElement && el.type !== "checkbox") el.focus(); }
}

function quoteHtml(M) {
  const { o, d, R, k, c, G } = M, t = R.t, B = A.brand || {}, lf = R.loc.f, S = A.scope;
  const dt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).format(new Date());
  const row = (a, b) => `<div><span>${esc(a)}</span><b>${b}</b></div>`;
  const money = v => `<span class="num">${fmt(v)}</span>`;
  let h = `<article class="q-sheet" id="q-sheet" dir="${bqEN() ? "ltr" : "rtl"}" lang="${bqEN() ? "en" : "ar"}">
  <header class="q-hero">
    <img class="q-m m1" src="brand/m-oct-w.png" alt=""><img class="q-m m2" src="brand/m-flower-w.png" alt=""><img class="q-m m3" src="brand/m-dflower-w.png" alt="">
    <div class="q-hero-top"><img class="q-logo" src="brand/logo-w.png" alt="البرنامج السعودي لتنمية وإعمار اليمن">${B.logo ? `<img class="q-logo2" src="${esc(B.logo)}" alt="${esc(B.org || "")}">` : ""}${B.org || B.unit ? `<div class="q-orgx">${B.org ? `<b>${esc(B.org)}</b>` : ""}${B.unit ? `<span>${esc(B.unit)}</span>` : ""}</div>` : ""}</div>
    <h1>عرض سعر استرشادي</h1>
    <div class="q-dia" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <p>القيمة التقديرية للمشروع</p>
  </header>
  <div class="q-meta">${row("رقم المرجع", `<span class="num">${esc(outRef())}</span>`)}${row("التاريخ", esc(dt))}${o.valid ? row("صلاحية التقدير", `${esc(o.valid)} يوما`) : ""}</div>
  <section class="q-sec"><h2>بيانات المشروع</h2><div class="q-grid">
    ${row("اسم المشروع", o.name ? esc(o.name) : `<i>يكتب اسم المشروع</i>`)}${isVeh(t) ? `${row("نوع المشروع", esc(t.ar))}${row("عدد سيارات الإسعاف", R.n > 0 ? esc(vehCap(R.n)) : "غير محدد")}${row("نوع التنفيذ", "توريد")}
    ${row("الموقع", esc(vehLoc(o, R)))}${row("مستوى التسعير", esc(R.lvl.name))}${row("المدى المتوقع", `<span dir="ltr">${esc(M.RG[3])} / ${esc(M.RG[4])}</span>`)}` : `${row("نوع المنشأة", esc(t.ar))}
    ${row("السعة", R.n > 0 ? `${money(R.n)} ${esc(t.unit)}` : "غير محددة")}${row("المساحة الإجمالية للبناء", `${money(R.area)} م²`)}
    ${row("الموقع", `${esc(R.C.name)}، ${esc(R.loc.name)}`)}${row("مستوى التسعير", esc(R.lvl.name))}${row("مستوى التقدير", `${esc(clsTxt(R))}، المدى <span dir="ltr">${esc(M.RG[3])} / ${esc(M.RG[4])}</span>`)}`}
    ${row("نطاق العرض", esc(G.map(g => g.title).join("، ")))}${row(isVeh(t) ? "سنة التوريد المتوقعة" : "سنة التنفيذ المتوقعة", `<span class="num">${esc(d.year || A.baseYear)}</span>`)}
  </div></section>
  <section class="q-total"><div><span>القيمة التقديرية الإجمالية</span><strong><span class="num">${fmt(M.grand)}</span> <small>ريال سعودي</small></strong></div>
    <ul>${M.capex > 0 ? `<li>ما يعادل <span class="num">${fmt(M.capex / A.fx + M.opTot / A.fx)}</span> دولار أمريكي</li>` : ""}${M.capex > 0 && R.n > 0 ? `<li>التكلفة الرأسمالية للوحدة <span class="num">${fmt(M.capex / R.n)}</span> ر.س لكل ${esc(t.unit)}</li>` : ""}${M.capex > 0 ? `<li>المدى المتوقع للتكلفة الرأسمالية من <span class="num">${fmt(M.capex * M.RG[0])}</span> إلى <span class="num">${fmt(M.capex * M.RG[1])}</span> ر.س</li>` : ""}</ul></section>
  <section class="q-sec"><h2>ملخص القيمة التقديرية</h2><table class="q-table"><thead><tr><th class="c">م</th><th>البيان</th><th class="n">القيمة (ر.س)</th></tr></thead><tbody>`;
  G.forEach((g, gi) => {
    h += `<tr class="grp"><td class="c">${gi + 1}</td><td>${esc(g.title)}</td><td class="n">${fmt(g.total)}</td></tr>`;
    g.lines.forEach((l, li) => { h += `<tr><td class="c">${gi + 1}.${li + 1}</td><td>${esc(l[0])}</td><td class="n">${fmt(l[1])}</td></tr>`; });
  });
  h += `</tbody><tfoot><tr><td></td><td>الإجمالي</td><td class="n">${fmt(M.grand)}</td></tr></tfoot></table></section>`;
  // works by discipline
  if (M.works && R.wk) {
    const W = k && R.rh ? R.rh[k] : R.wk, tot = WK.DORD;
    h += `<section class="q-sec"><h2>تفصيل ${o.reh ? "أعمال التأهيل" : "أعمال الإنشاء"} حسب التخصص</h2><table class="q-table"><thead><tr><th class="c">م</th><th>التخصص</th><th class="n">عدد البنود</th><th class="n">القيمة (ر.س)</th><th class="n">النسبة</th></tr></thead><tbody>`;
    let i = 0; const sum = c.b + c.x;
    const cnt = f => W.lines.filter(l => f(l) && !l.off && l.amt > 0).length;
    let par = null, j = 0;
    tot.filter(dk => W.tot[dk] > 0).forEach(dk => {
      const v = W.tot[dk] * lf, P = WK.DISC[dk].par;
      if (P && par !== P) {                   // parent row: mechanical works and their total
        par = P; j = 0;
        const pv = tot.filter(x => WK.DISC[x].par === P).reduce((a, x) => a + W.tot[x], 0) * lf;
        h += `<tr class="grp"><td class="c">${++i}</td><td>${esc(WK.PAR[P].ar)}</td><td class="n">${cnt(l => WK.DISC[l.d].par === P)}</td><td class="n">${fmt(pv)}</td><td class="n">${pct1(sum ? pv / sum : 0)}</td></tr>`;
      } else if (!P) par = null;
      h += `<tr><td class="c">${P ? `${i}.${++j}` : ++i}</td><td>${esc(WK.DISC[dk].ar)}</td><td class="n">${cnt(l => l.d === dk)}</td><td class="n">${fmt(v)}</td><td class="n">${pct1(sum ? v / sum : 0)}</td></tr>`;
    });
    h += `</tbody><tfoot><tr><td></td><td>إجمالي أعمال المبنى والموقع</td><td></td><td class="n">${fmt(sum)}</td><td class="n">100%</td></tr></tfoot></table>${o.reh ? `<p class="q-note">أعمال التأهيل محسوبة بندا بندا من جدول كميات التأهيل: كل بند من بنود البناء الجديد للمنشأة نفسها بنسبة تجديد حسب مستوى التأهيل، مع أعمال الإزالة والإصلاحات الإنشائية والعمل داخل مبنى قائم، وتراجع النسب بعد المعاينة الفنية للمبنى.</p>` : ""}</section>`;
  }
  // equipment by category
  if (M.eq && R.bq) {
    const BQ = window.HFCE_BOQ, cat = {}, cnt = {};
    R.bq.r.lines.forEach(l => { const ge = BQ.CATS[l.cat].grp === "e"; if (l.off || !(ge ? R.pk.e : R.pk.f)) return; cat[l.cat] = (cat[l.cat] || 0) + l.tot * (ge ? S.eq[k] : S.ffe[k]); cnt[l.cat] = (cnt[l.cat] || 0) + 1; });
    const sum = Object.values(cat).reduce((a, b) => a + b, 0) + c.ad;
    h += `<section class="q-sec"><h2>${isVeh(t) ? "تفصيل التوريد حسب الفئة" : "تفصيل التجهيز حسب الفئة"}</h2><table class="q-table"><thead><tr><th class="c">م</th><th>الفئة</th><th class="n">عدد البنود</th><th class="n">القيمة (ر.س)</th><th class="n">النسبة</th></tr></thead><tbody>`;
    let i = 0;
    Object.keys(BQ.CATS).filter(ck => cat[ck] > 0).forEach(ck => { h += `<tr><td class="c">${++i}</td><td>${esc(BQ.CATS[ck].ar)}</td><td class="n">${cnt[ck]}</td><td class="n">${fmt(cat[ck])}</td><td class="n">${pct1(sum ? cat[ck] / sum : 0)}</td></tr>`; });
    if (c.ad > 0) h += `<tr><td class="c">${++i}</td><td>تجهيزات إضافية مختارة</td><td class="n"></td><td class="n">${fmt(c.ad)}</td><td class="n">${pct1(c.ad / sum)}</td></tr>`;
    h += `</tbody><tfoot><tr><td></td><td>${isVeh(t) ? "إجمالي التوريد قبل الاحتياطي" : "إجمالي التجهيز قبل الاحتياطي"}</td><td></td><td class="n">${fmt(sum)}</td><td class="n">100%</td></tr></tfoot></table></section>`;
  }
  // operation by item
  if (M.ops) {
    const O = R.ops, f = O.cur.baseY > 0 ? O.cur.annual / O.cur.baseY : 1;
    h += `<section class="q-sec"><h2>تفصيل تكلفة التشغيل السنوية</h2><table class="q-table"><thead><tr><th class="c">م</th><th>البند</th><th class="n">التكلفة السنوية (ر.س)</th><th class="n">النسبة</th></tr></thead><tbody>`;
    O.cur.items.filter(it => it.m > 0).forEach((it, i) => { h += `<tr><td class="c">${i + 1}</td><td>${esc(it.ar)}</td><td class="n">${fmt(it.m * 12 * f)}</td><td class="n">${pct1(O.cur.m ? it.m / O.cur.m : 0)}</td></tr>`; });
    h += `</tbody><tfoot><tr><td></td><td>التكلفة السنوية للتشغيل</td><td class="n">${fmt(O.cur.annual)}</td><td class="n">100%</td></tr></tfoot></table></section>`;
  }
  const basis = [
    "السعر تقديري للتخطيط والميزانية وليس عرضا ملزما، والسعر النهائي يحدد وقت الطرح.",
    `الأسعار بالريال السعودي بأسعار سنة ${A.baseYear}` + (c.escv > 0 ? `، مع تصعيد سنوي ${pct(A.esc)} حتى سنة التنفيذ ${d.year}.` : "."),
    ...(isVeh(t) ? [] : [`معامل موقع المشروع ${lf.toFixed(2)} (${R.loc.name}).`])
  ];
  if (M.works) basis.push(R.wk ? "قيمة الأعمال محسوبة من جدول كميات تفصيلي، كمياته مشتقة من البرنامج الوظيفي للمنشأة وفق كود البناء السعودي ومعايير FGI ومنظمة الصحة العالمية، وتستبدل بكميات المخططات المعتمدة عند توفرها." : "قيمة الأعمال محسوبة بسعر المتر المربع المرجعي لنوع المنشأة ومستوى التسعير.");
  if (M.eq && isVeh(t)) basis.push("السعر يشمل سيارة جديدة مع التحويل الطبي والتجهيزات والنقل والتخليص والتسليم في المحافظة. كميات التجهيزات من كراسة الإسعاف في البرنامج.", "لا يشمل السعر تشغيل السيارة ولا الصيانة بعد الضمان ولا الأدوية.");
  else if (M.eq) basis.push(R.bq ? "قيمة التجهيز محسوبة من جدول كميات الأجهزة الطبية والأثاث وتقنية المعلومات، وكمياته وفق معايير وزارة الصحة السعودية." : "قيمة التجهيز محسوبة بمعدل مرجعي للوحدة حسب نوع المنشأة.");
  if (M.ops) basis.push(`تكلفة التشغيل محسوبة لمدة ${R.ops.years} ${R.ops.years > 2 && R.ops.years < 11 ? "سنوات" : "سنة"} وفق بنود التشغيل الأساسية${R.ops.adj ? `، بنسبة تعديل ${Math.round(R.ops.adj * 100)}%` + (R.ops.why ? ` (${R.ops.why})` : "") : ""}.`);
  basis.push("أي شيء غير مكتوب في البنود أعلاه غير محسوب في السعر.");
  h += `<section class="q-sec"><h2>ملاحظات على السعر</h2><ol class="q-basis">${basis.map(b => `<li>${esc(b)}</li>`).join("")}</ol></section>
  <footer class="q-sign"><div><span>إعداد</span><b>${o.by ? esc(o.by) : ""}</b><i></i></div><div><span>مراجعة</span><b></b><i></i></div><div><span>اعتماد</span><b></b><i></i></div></footer>
  <footer class="q-foot"><div class="q-icons" aria-hidden="true"><img src="brand/f-arch.png" alt=""><i></i><img src="brand/f-star.png" alt=""><i></i><img src="brand/f-najdi.png" alt=""><i></i><img src="brand/f-sadu.png" alt=""><i></i><img src="brand/f-grid.png" alt=""></div><div class="q-org">${bqEN() ? "" : `<span data-no-tr>البرنامج السعودي لتنمية وإعمار اليمن</span>`}<span lang="en" dir="ltr" data-no-tr>The Saudi Development and Reconstruction Program for Yemen</span></div></footer>
  </article>`;
  return h;
}

// Excel: bills of quantities for the selected packages, with the quotation summary first
function outReport() {
  const M = outModel(), R = M.R, keepInp = inp;
  const sh = sheetBuilder("عرض السعر", [8, 58, 24]);
  xlBrand(sh, bqEN() ? "Indicative quotation" : "عرض سعر استرشادي", bqEN() ? "Estimated value of the project" : "القيمة التقديرية للمشروع");
  sh.full(isVeh(R.t) ? `${M.o.name ? M.o.name + "، " : ""}توريد ${R.t.ar}، عدد ${vehCap(R.n)}، ${vehLoc(M.o, R)}، مستوى ${R.lvl.name}`
    : `${M.o.name ? M.o.name + "، " : ""}${R.t.ar}، ${fmt(R.n)} ${R.t.unit}، ${fmt(R.area)} م²، ${R.C.name}، ${R.loc.name}، مستوى ${R.lvl.name}`, "subtitle", 30);
  sh.full(`رقم المرجع ${outRef()}، التاريخ ${todayISO()}`, "note", 20);
  sh.blank();
  sh.add([["م", "hdr"], ["البيان", "hdr"], ["القيمة (ر.س)", "hdr"]], 24);
  M.G.forEach((g, gi) => {
    sh.add([[gi + 1, "lbl_b"], [g.title, "lbl_b"], [Math.round(g.total), "num_b"]]);
    g.lines.forEach((l, li) => sh.add([[`${gi + 1}.${li + 1}`, "txt_c"], [l[0], "lbl"], [Math.round(l[1]), "num"]]));
  });
  sh.add([[null, "lbl_tot"], ["الإجمالي", "lbl_tot"], [Math.round(M.grand), "num_tot"]], 22);
  sh.blank();
  sh.full("السعر تقديري للتخطيط والميزانية، وليس عرضا ملزما.", "note", 22);
  let sheets;
  if (R.cls === 1 && !isVeh(R.t)) sh.full("القيمة أعلاه تقدير مبدئي بسعر المتر المربع، وجداول الكميات المرفقة تفصيلية للمراجعة.", "note", 22);
  xlFoot(sh);
  const RB = R.cls === 1 ? computeProject(Object.assign({}, M.d, { cls: 2 }), A) : R;
  const T = bqUnpriced();
  try { inp = Object.assign({}, R.cls === 1 ? Object.assign({}, M.d, { cls: 2 }) : M.d, { bqp: keepInp.bqp }); sheets = (T ? [] : [sh]).concat(boqBook(RB, M.k, bqxSel()), [M.ops && !T ? opxSheet(R) : null, M.ops && !T ? opsSheet(R) : null]).filter(Boolean); }
  finally { inp = keepInp; }
  return { filename: `جداول الكميات${T ? " غير مسعر" : ""} - ${M.o.name || R.t.ar} - ${todayISO()}.xlsx`, title: `جداول الكميات، ${M.o.name || R.t.ar}`, sheets };
}

(() => {
  const po = $("p-out"); if (!po) return;
  const commit = () => { save(KEY_I, inp); renderOut(); };
  po.addEventListener("change", ev => {
    const el = ev.target, k = el.dataset && el.dataset.o; if (!k) return;
    const o = outSel();
    if (el.type === "checkbox") { o[k] = el.checked ? 1 : 0; if (k === "con" && el.checked) o.reh = 0; if (k === "reh" && el.checked) o.con = 0; }
    else if (k === "valid") { if (el.value !== "" && !limCheck(el, LIM.valid[0], LIM.valid[1])) return; o[k] = el.value === "" ? "" : String(Math.round(+el.value)); }
    else o[k] = k === "dur" ? String(Math.max(0, Math.round(Number(el.value) || 0)) || "") : el.value.trim().slice(0, 200);
    commit();
  });
  $("out-quote").addEventListener("click", () => {
    const st = document.createElement("style"); st.id = "q-page"; st.textContent = "@page{size:A4 portrait;margin:11mm 12mm}@page:first{margin-top:5mm}"; document.head.appendChild(st);
    document.body.classList.add("print-quote");
    const done = () => { document.body.classList.remove("print-quote"); st.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print(); setTimeout(done, 60000);
  });
  $("out-tender").addEventListener("click", e => e.currentTarget.dataset.veh ? tbAmbBooklet(e.currentTarget) : tbConBooklet(e.currentTarget));
  $("out-eqb").addEventListener("click", e => e.currentTarget.dataset.veh ? ambBoqBook(e.currentTarget) : eqBook(e.currentTarget));
  $("out-eqd").addEventListener("click", e => tbEqdBooklet(e.currentTarget));
  $("out-boq").addEventListener("click", () => { exportMaker = outReport; try { $("btn-export").click(); } finally { exportMaker = null; } });
  $("out-boe").addEventListener("click", () => { const st = $("out-tender-st");
    try { const r = boeBlob(); saveBlob(r.blob, r.name); st.textContent = "تم حفظ مستند أساس التقدير"; } catch (e) { st.textContent = "تعذر إعداد مستند أساس التقدير"; } });
  // admin: issuer name and logo, saved with the protected configuration
  $("out-brand-save").addEventListener("click", async () => {
    const st = $("out-brand-st"), f = $("out-logo").files[0], B = Object.assign({ org: "", unit: "", logo: "" }, A.brand || {});
    B.org = $("out-org").value.trim(); B.unit = $("out-unit").value.trim();
    try {
      if (f) B.logo = await new Promise((res, rej) => { const im = new Image(), u = URL.createObjectURL(f);
        im.onload = () => { const s = Math.min(1, 640 / im.width), cv = document.createElement("canvas"); cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); res(cv.toDataURL("image/png")); };
        im.onerror = () => rej(new Error("img")); im.src = u; });
      st.textContent = "جار الحفظ…";
      await window.__rpc("admin_set_brand", { p: B });
      A.brand = B; if (typeof DEFAULTS === "object" && DEFAULTS) DEFAULTS.brand = clone(B);
      st.textContent = "تم الحفظ."; renderOut();
    } catch (e) { st.textContent = "تعذر الحفظ. استخدم صورة PNG أو JPG أصغر، وتحقق من الاتصال."; }
  });
  $("out-brand-clear").addEventListener("click", async () => {
    try { const B = { org: $("out-org").value.trim(), unit: $("out-unit").value.trim(), logo: "" }; await window.__rpc("admin_set_brand", { p: B }); A.brand = B; $("out-brand-st").textContent = "أزيل الشعار."; renderOut(); } catch (e) { $("out-brand-st").textContent = "تعذر الحفظ."; }
  });
})();

// tender booklets (كراسات الشروط والمواصفات): the programme's own Word templates, kept on the server, filled with the project data.
// the filled fields are marked in the template only; the issued document carries no highlight.
const TB_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function tbZip(files, mime) {          // files: [{ name, data: Uint8Array }], stored without compression
  const enc = new TextEncoder(), parts = [], central = [], crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = TB_CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let off = 0;
  const put = (dv, list) => list.forEach(([o, v, n]) => n === 4 ? dv.setUint32(o, v, true) : dv.setUint16(o, v, true));
  files.forEach(f => {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    put(h, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]]);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    put(c, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4],
      [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]]);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  });
  const cd = central.reduce((s, p) => s + p.length, 0), e = new DataView(new ArrayBuffer(22));
  put(e, [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, cd, 4], [16, off, 4], [20, 0, 2]]);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: mime });
}
const tbX = s => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// the paragraph that holds a marker
function tbPara(xml, mark) {
  const i = xml.indexOf(mark); if (i < 0) return null;
  const a = Math.max(xml.lastIndexOf("<w:p ", i), xml.lastIndexOf("<w:p>", i)), b = xml.indexOf("</w:p>", i) + 6;
  return [a, b];
}
// fill the template: F scalar fields, L repeated rows (one paragraph per value, none when empty), C conditions, X raw paragraphs,
// T repeated table rows (the row that carries {{K_K}} and {{K_V}} is copied once per [key, value] pair)
function tbFill(xml, F, L, C, X, T) {
  Object.keys(T || {}).forEach(k => {
    const i = xml.indexOf(`{{${k}_K}}`); if (i < 0) return;
    const a = Math.max(xml.lastIndexOf("<w:tr ", i), xml.lastIndexOf("<w:tr>", i)), b = xml.indexOf("</w:tr>", i) + 7, row = xml.slice(a, b);
    const rows = T[k].map(([kk, v], j) => (j ? row.replace(/ w14:(paraId|textId)="[^"]*"/g, "") : row).replace(`{{${k}_K}}`, tbX(kk)).replace(`{{${k}_V}}`, tbX(v)));
    xml = xml.slice(0, a) + rows.join("") + xml.slice(b);
  });
  Object.keys(X || {}).forEach(k => {
    const r = tbPara(xml, `{{${k}}}`); if (!r) return;
    xml = xml.slice(0, r[0]) + (X[k] || "") + xml.slice(r[1]);
  });
  Object.keys(L).forEach(k => {
    const r = tbPara(xml, `{{${k}}}`); if (!r) return;
    const p = xml.slice(r[0], r[1]);
    const rows = L[k].map((v, i) => (i ? p.replace(/ w14:(paraId|textId)="[^"]*"/g, "") : p).replace(`{{${k}}}`, tbX(v)));
    xml = xml.slice(0, r[0]) + rows.join("") + xml.slice(r[1]);
  });
  Object.keys(C).forEach(k => {      // every paragraph that carries the condition
    for (let r = tbPara(xml, `{{${k}}}`), g = 0; r && g < 50; r = tbPara(xml, `{{${k}}}`), g++)
      xml = C[k] ? xml.replace(`{{${k}}}`, "") : xml.slice(0, r[0]) + xml.slice(r[1]);
  });
  Object.keys(F).forEach(k => { xml = xml.split(`{{${k}}}`).join(tbX(F[k])); });
  return xml.replace(/<w:highlight w:val="yellow"\/>/g, "");
}
function tbDocx(parts, xml) {
  const enc = new TextEncoder(), files = [];
  const ord = Object.keys(parts).sort((a, b) => (a === "[Content_Types].xml" ? -1 : b === "[Content_Types].xml" ? 1 : 0));
  ord.forEach(n => {
    const v = n === "word/document.xml" ? xml : parts[n];
    if (typeof v !== "string") return;   // template data that is not a package part (e.g. the wording replacements) stays out of the file
    if (v.startsWith("b64:")) { const s = atob(v.slice(4)), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); files.push({ name: n, data: u }); }
    else files.push({ name: n, data: enc.encode(v) });
  });
  return tbZip(files, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
}
const tbFloors = f => f === 1 ? "دور واحد" : f === 2 ? "دورين" : f <= 10 ? `${f} أدوار` : `${f} دورا`;
// generated parts of a booklet from the project's active items: the project-specific special conditions (SPX) and the
// technical specifications annex (SPECX), from the specification library kept in the database (A.blib)
const BK_RUN = '<w:rPr><w:rFonts w:ascii="Sakkal Majalla" w:hAnsi="Sakkal Majalla" w:cs="Sakkal Majalla"/>';
function bkP(t, o = {}) {
  const sz = o.sz || 28, r = (x, bold) => `<w:r>${BK_RUN}${bold ? "<w:b/><w:bCs/>" : ""}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:rtl/></w:rPr><w:t xml:space="preserve">${tbX(x)}</w:t></w:r>`;
  return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:ind w:left="${o.ind || 0}"/><w:jc w:val="both"/>${o.keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${o.bf || 0}" w:after="60"/></w:pPr>` +
    (o.lab ? r(o.lab, 1) + r(t, 0) : r(t, !!o.b)) + "</w:p>";
}
// ctx: { ids: Set of active item ids, fac: "h" health | "e" education, rh: rehabilitation, cs: [[discipline, grade text]] }
function bkGen(ctx) {
  const B = A.blib; if (!B || !B.spec) return { spx: [], spec: "" };
  const has = it => (it.ids || []).some(i => ctx.ids.has(i));
  const spx = (B.spx || []).filter(c => (!c.fac || c.fac === ctx.fac) && (!c.rh || ctx.rh) && (!c.ids || has(c))).map(c => c.t);
  const secs = B.spec.filter(has), ord = Object.keys(B.disc), out = [];
  out.push(bkP("تبين هذه المواصفات الحد الأدنى من متطلبات المواد والتنفيذ والاختبار لبنود المشروع، وتقرأ مع المخططات وجداول الكميات. وعند التعارض تقدم الأشد منها، وفي كل الأحوال تطبق المواصفات والأكواد المعتمدة في المملكة العربية السعودية."));
  if (ctx.rh && ctx.cs && ctx.cs.length) {
    out.push(bkP("نطاق التأهيل حسب تقييم حالة المبنى القائم", { b: 1, sz: 30, bf: 200, keep: 1 }));
    ctx.cs.forEach(([d, t]) => out.push(bkP(t, { lab: d + ": ", ind: 360 })));
  }
  let n = 0;
  ord.forEach(d => {
    const ds = secs.filter(s => s.d === d); if (!ds.length) return; n++;
    out.push(bkP(`${n}. ${B.disc[d]}`, { b: 1, sz: 30, bf: 240, keep: 1 }));
    ds.forEach((s, i) => {
      out.push(bkP(`${n}.${i + 1} ${s.t}`, { b: 1, bf: 120, keep: 1 }));
      [["المراجع: ", s.std], ["المواد: ", s.m], ["التنفيذ: ", s.x], ["الاختبار والاستلام: ", s.q]].forEach(([l, t]) => t && out.push(bkP(t, { lab: l, ind: 360 })));
    });
  });
  return { spx, spec: out.join("") };
}
// the construction booklet fields from the estimate
function tbConData(M) {
  const o = M.o, R = M.R, t = R.t, C = R.C, eq = !!o.eqp, rh = !!(o.reh && M.k > 0 && R.rh && R.rh[M.k]);
  const WN = R.wk, W = rh ? R.rh[M.k] : WN;
  const gov = (o.gov || "").replace(/^محافظة\s+/, ""), dist = o.dist || "", F0 = W ? W.G.F : 0;
  const name = o.name || `${t.ar}${R.n > 0 ? ` (${R.n}) ${t.unit}` : ""}`;
  const full = [name, F0 ? tbFloors(F0) : "", dist].filter(Boolean).join(" - ");
  const verb = (rh ? "إعادة تأهيل" : "إنشاء") + (eq ? " وتجهيز وتأثيث" : ""), where = (gov ? `محافظة ${gov} - ` : "") + (C.full || C.name);
  const live = l => !l.off && l.amt > 0, on = id => !!(W && W.lines.some(l => l.id === id && live(l)));
  const EL = [rh ? `المبنى القائم (${t.ar}${F0 ? ` من ${tbFloors(F0)}` : ""} بمساحة إجمالية ${fmt(R.area)} م²)، بمستوى ${A.scopes[M.k]}.` : `المبنى الرئيسي (${t.ar}${F0 ? ` من ${tbFloors(F0)}` : ""} بمساحة إجمالية ${fmt(R.area)} م²).`];
  if (!rh || W.lines.some(l => l.d === "ext" && live(l))) EL.push(rh ? "إعادة تأهيل أعمال الموقع العام والشبكات الخارجية." : "أعمال الموقع العام والسور والبوابات وغرف الحراسة والطرق والمواقف.");
  if (!rh) {
    if (on("ex_sub") || on("ex_waste")) EL.push("المباني الخدمية (مبنى المحطة الكهربائية والمولدات، وغرفة تخزين النفايات الطبية).");
    if (on("ex_stp")) EL.push("محطة معالجة الصرف الصحي.");
    if (on("ex_well")) EL.push(on("ex_bwro") ? "البئر الارتوازي ومحطة تحلية المياه." : "البئر الارتوازي.");
    if (on("ex_wtu")) EL.push("وحدة معالجة النفايات الطبية.");
    if (on("img_linac")) EL.push("مخابئ العلاج الإشعاعي.");
    if (W && W.lines.some(l => l.s === "الحماية الأمنية" && live(l))) EL.push("أعمال الحماية الأمنية.");
  }
  const SC = [], cs = (M.d.works && M.d.works.cs) || {}, CSL = [];
  if (W && !rh) { let n = 4;   // new build: the systems after the earthworks, structure and architecture (items 2-1 to 2-3 stay as in the programme's text)
    ["plb", "hvac", "ff", "mgs", "ele", "lc", "vt", "img"].forEach(k => {
      const secs = [...new Set(W.lines.filter(l => l.d === k && live(l)).map(l => l.s))];
      if (secs.length) SC.push(`2-${n++} ${WK.DISC[k].ar}: وتشمل ${secs.join("، ")}، وفق المخططات وجداول الكميات والمواصفات.`);
    }); }
  if (W && rh) { let n = 1;    // rehabilitation: every discipline with its renewal share from the condition survey or the level
    ["str", "arc", "plb", "hvac", "ff", "mgs", "ele", "lc", "vt", "img", "ext"].forEach(k => {
      const ls = W.lines.filter(l => l.d === k && live(l)); if (!ls.length) return;
      const secs = [...new Set(ls.map(l => l.s))], sh = WN.tot[k] > 0 ? W.tot[k] / WN.tot[k] : 0, g = cs[k] && WK.CS_G.includes(cs[k].g) ? cs[k] : null;
      SC.push(`2-${n++} ${WK.DISC[k].ar}: ${g ? `حالته في التقييم ${CS_TXT[g.g].slice(3)}، ` : ""}ويشمل التأهيل تجديد نحو ${Math.round(sh * 100)}% من أعمال التخصص في ${secs.join("، ")}، وفق تقييم الحالة والمخططات وجداول الكميات والمواصفات.`);
      if (g) CSL.push([WK.DISC[k].ar, `${CS_TXT[g.g]}، ونسبة الجزء المطلوب تأهيله ${g.g === "C" || g.g === "D" ? Math.round(Number(g.p) || 0) : 0}%.`]);
    });
    const xs = W.lines.filter(l => l.d === "rh" && live(l)).map(l => l.ar);
    if (xs.length) SC.push(`2-${n++} أعمال التأهيل الخاصة: وتشمل ${xs.join("، ")}.`);
  }
  const ids = new Set((W ? W.lines : []).filter(live).map(l => l.id)), G = bkGen({ ids, fac: "h", rh, cs: CSL });
  return {
    F: {
      TITLE: `مشروع ${verb} ${full}`, PLACE: where, WHAT: `${verb} ${full} ب${where}`,
      LOC: dist || gov ? `${dist ? dist + " - " : ""}${gov ? "محافظة " + gov + " " : ""}ب${C.full || C.name}` : `يحدد موقع المشروع (المحافظة والمديرية) ب${C.full || C.name}`,
      OBJ: `يهدف المشروع إلى ${rh ? "إعادة تأهيل منشأة صحية قائمة لتعمل بكامل طاقتها وفق المعايير، وتلبية" : "توفير منشأة صحية حديثة تلبي"} احتياجات السكان من الخدمات الصحية، وتحسين جودة الرعاية الصحية، وتطوير البنية الأساسية للقطاع الصحي${dist ? " في " + dist : ""}${gov ? " بمحافظة " + gov : ""}.`,
      DUR: o.dur ? String(o.dur) : "....", EXP: rh ? "إعادة تأهيل المباني والمنشآت الصحية" : "إنشاء المباني والمنشآت الصحية"
    },
    L: { EL, EL2: EL, SC, SPX: G.spx }, C: { IFEQP: eq, IFNEW: !rh }, X: { SPECX: G.spec }, name, rh
  };
}
// the equipping booklet (supply template of the programme) from the equipment bill of quantities
const nItems = n => n === 1 ? "بند واحد" : n === 2 ? "بندان" : n <= 10 ? `${n} بنود` : `${n} بندا`;
const arJoin = a => a.length < 2 ? (a[0] || "") : a.slice(0, -1).join("، ") + " و" + a[a.length - 1];
const arFor = n => (/^ال/.test(n) ? "لل" + n.slice(2) : "ل" + n);
const EQD_GS = {
  me: "أجهزة طبية كهربائية مطابقة لمتطلبات السلامة IEC 60601-1 والتوافق الكهرومغناطيسي IEC 60601-1-2، مصنعة وفق نظام الجودة ISO 13485، وحاصلة على CE أو FDA، مع التركيب والمعايرة والتشغيل والتدريب ومتطلبات التجهيز المسبق للموقع.",
  mm: "أجهزة طبية مطابقة لمتطلبات السلامة IEC 60601-1 حيث تنطبق، مصنعة وفق نظام الجودة ISO 13485، وحاصلة على CE أو FDA، مع الملحقات ومستلزمات التشغيل الأولي.",
  mf: "أثاث طبي بأسطح ملساء قابلة للتنظيف والتطهير ومقاومة للمطهرات المستخدمة في المنشآت الصحية، والأسرة الكهربائية مطابقة للمواصفة IEC 60601-2-52.",
  gf: "أثاث عام متين بأسطح قابلة للتنظيف، مطابق لمتطلبات المتانة والسلامة في المواصفات الدولية المنطبقة مثل ANSI/BIFMA للأثاث المكتبي.",
  it: "أجهزة تقنية معلومات واتصالات مطابقة لمتطلبات السلامة IEC 62368-1، بأحدث إصدار متاح من البرمجيات مع تراخيصها، ومتوافقة مع شبكة المنشأة."
};
function tbEqdData(M) {
  const o = M.o, R = M.R, t = R.t, C = R.C, lines = eqLines(M);
  const gov = (o.gov || "").replace(/^محافظة\s+/, ""), dist = o.dist || "";
  const name = o.name || `${t.ar}${R.n > 0 ? ` (${R.n}) ${t.unit}` : ""}`;
  const has = c => lines.some(l => l.cat === c);
  const kinds = [has("me") || has("mm") ? "الأجهزة الطبية" : "", has("mf") ? "الأثاث الطبي" : "", has("gf") ? "الأثاث العام" : "", has("it") ? "أجهزة تقنية المعلومات" : ""].filter(Boolean);
  const KIND = arJoin(kinds), where = (gov ? `محافظة ${gov} - ` : "") + (C.full || C.name);
  const deps = BQ.ord.filter(dk => lines.some(l => l.dep === dk));
  const EQL = deps.map(dk => `${BQ.D[dk][0]}: ${nItems(lines.filter(l => l.dep === dk).length)}.`);
  const GS = ["me", "mm", "mf", "gf", "it"].filter(has).map(c => [BQ.CATS[c].ar, EQD_GS[c]]).concat([
    ["التركيب والتشغيل", "يشمل التوريد النقل إلى مواقع الأقسام والتركيب والتوصيل بالخدمات والمعايرة والتشغيل التجريبي والتدريب، وفق تعليمات الشركة المصنعة."],
    ["الضمان وقطع الغيار", "ضمان مصنعي لا يقل عن سنتين من تاريخ الاستلام النهائي، مع توفر قطع الغيار والخدمة الفنية خلال مدة الضمان وبعدها."],
    ["المعايير الفنية", "الالتزام بالمواصفات الفنية التفصيلية لكل بند في ملف جدول الكميات والمواصفات، وهي حد أدنى يجوز تجاوزه بما هو أفضل."]]);
  const FOR = arFor(name);
  return {
    F: {
      TITLE: `توريد وتركيب ${KIND} ${FOR}`, WHAT: `توريد وتركيب وتشغيل ${KIND} ${FOR} ب${where}`, FOR, KIND, PLACE: where,
      LOC: dist || gov ? `${dist ? dist + " - " : ""}${gov ? "محافظة " + gov + " " : ""}ب${C.full || C.name}` : `يحدد موقع المشروع (المحافظة والمديرية) ب${C.full || C.name}`,
      DUR: "....", NI: String(lines.length), ND: String(deps.length)
    },
    L: { EQL }, C: {}, X: {}, T: { GS }, name, n: lines.length
  };
}
async function tbEqdBooklet(btn) {
  const M = outModel(), st = $("out-tender-st");
  if (!M.o.eqp || !M.R.bq) { st.textContent = "اختر حزمة تجهيز المستشفى أولا."; return; }
  btn.disabled = true; st.textContent = "جار إعداد كراسة التجهيز…";
  try {
    const D = tbEqdData(M); if (!D.n) { st.textContent = "لا توجد بنود تجهيز في هذا التقدير."; return; }
    const T = await tbGetTpl("eqd"), blob = tbDocx(T, tbFill(T["word/document.xml"], D.F, D.L, D.C, D.X, D.T));
    saveBlob(blob, ("كراسة الشروط والمواصفات للتجهيز - " + D.name).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120) + ".docx");
    st.textContent = "تم تنزيل كراسة التجهيز. أرفق معها جدول الكميات والمواصفات للتجهيز (Excel) فهو الشق الثاني من ملحقها.";
  } catch (e) {
    st.textContent = String(e && e.message).includes("no_template") ? "نموذج كراسة التجهيز غير متاح حاليا." : "تعذر إعداد الكراسة، تحقق من الاتصال وأعد المحاولة.";
  } finally { btn.disabled = false; }
}
// ambulance supply: the programme's ambulance booklet and its supplier bill of quantities, with the number of vehicles
// and the governorate of the project; the model was written for two vehicles, so its dual forms follow the number
function ambText(t, n, rep) { if (n === 2) return t; (rep || []).forEach(([two, more, one]) => { t = t.split(two).join(n === 1 ? one : more); }); return t; }
function ambGov(o) { return (o.gov || "").replace(/^محافظة\s+/, "").trim(); }
const ambName = s => String(s).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120);
async function tbAmbBooklet(btn) {
  const M = outModel(), st = $("out-tender-st"), n = Math.max(1, Math.round(M.R.n)), gov = ambGov(M.o);
  btn.disabled = true; st.textContent = "جار إعداد كراسة الإسعاف…";
  try {
    const T = await tbGetTpl("amb");
    let xml = ambText(T["word/document.xml"], n, T.rep).split("{{AMB_N}}").join(String(n)).split("{{AMB_GOV}}").join(tbX(gov || "...................."));
    saveBlob(tbDocx(T, xml), ambName(`كراسة الشروط والمواصفات لتوريد سيارات الإسعاف - ${vehCap(n)}${gov ? " - محافظة " + gov : ""}`) + ".docx");
    st.textContent = "تم تنزيل كراسة الإسعاف. أرفق معها جدول الكميات والمواصفات لسيارات الإسعاف (Excel).";
  } catch (e) { st.textContent = String(e && e.message).includes("no_template") ? "نموذج كراسة الإسعاف غير متاح حاليا." : "تعذر إعداد الكراسة، تحقق من الاتصال وأعد المحاولة."; }
  finally { btn.disabled = false; }
}
// items deleted from the ambulance bill leave the supplier bill: their item sheets are hidden, their rows in the annex and
// in the BOQ sheet are hidden with a zero quantity, and the item numbers of the remaining rows follow on without gaps.
// The programme's form stays as it is. The vehicle (AMB-V) always stays.
function ambOffCodes(M) {
  const RB = M.R.bq ? M.R : computeProject(Object.assign({}, M.d, { cls: 2 }), A);
  return ((RB.bq && RB.bq.r.lines) || []).filter(l => l.off && AMB_CODE[l.id] && l.id !== "amb_veh").map(l => AMB_CODE[l.id]);
}
function ambDropItems(files, codes, enc) {
  if (!codes.length) return;
  const dec = new TextDecoder(), get = n => { const f = files.find(x => x.name === n); return f ? dec.decode(f.data) : null; },
    put = (n, v) => { const f = files.find(x => x.name === n); if (f) f.data = enc.encode(v); };
  let wb = get("xl/workbook.xml"); const rels = get("xl/_rels/workbook.xml.rels"); if (!wb || !rels) return;
  const fileOf = name => { const m = wb.match(new RegExp(`<sheet name="${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*r:id="(rId\\d+)"`)); if (!m) return null;
    const t = rels.match(new RegExp(`<Relationship[^>]*Id="${m[1]}"[^>]*Target="([^"]+)"|<Relationship[^>]*Target="([^"]+)"[^>]*Id="${m[1]}"`)); if (!t) return null;
    const tg = t[1] || t[2]; return tg.startsWith("/") ? tg.slice(1) : "xl/" + tg; };
  const anF = fileOf("الملحق 1-كميات ومواصفات تفصيلية"), bqF = fileOf("BOQ SHEET"); let an = anF && get(anF), bq = bqF && get(bqF);
  if (!an || !bq) return;
  const hideRow = (x, r) => x.replace(new RegExp(`<row r="${r}"(?![^>]*hidden=)`), `<row r="${r}" hidden="1"`);
  codes.forEach(code => {
    const sf = fileOf(code), sx = sf && get(sf); if (!sx) return;
    wb = wb.replace(new RegExp(`<sheet name="${code}"(?![^>]*state=)`), `<sheet name="${code}" state="hidden"`);
    const m = sx.match(/<c r="A5"[^>]*><f>[^<]*!\$?E\$?(\d+)<\/f>/); if (m) { const r = +m[1];
      an = hideRow(hideRow(an, r), r + 1).replace(new RegExp(`(<c r="E${r}"[^>]*>)<v>[^<]*<\/v>`), "$1<v>0</v>"); }
    const b = bq.match(new RegExp(`<row r="(\\d+)"[^>]*>(?:(?!<\/row>).)*<f>'${code}'!B3<\/f>`)); if (b) bq = hideRow(bq, b[1]);
  });
  // item numbers of the visible rows run on without gaps; a section heading whose items are all hidden is hidden too
  const renum = (x, from, to) => { let n = 0;
    return x.replace(/<row r="(\d+)"([^>]*)>((?:(?!<\/row>).)*)<\/row>/g, (all, r, at, body) => { r = +r; if (r < from || r > to) return all;
      const hid = /hidden="1"/.test(at);
      return all.replace(new RegExp(`(<c r="A${r}"(?![^>]*t=)[^>]*>)<v>\\d+<\/v>`), (m0, c) => hid ? m0 : `${c}<v>${++n}</v>`); }); };
  const rowsOf = x => [...x.matchAll(/<row r="(\d+)"([^>]*)>((?:(?!<\/row>).)*)<\/row>/g)].map(m => ({ r: +m[1], hid: /hidden="1"/.test(m[2]), num: new RegExp(`<c r="A${m[1]}"(?![^>]*t=)[^>]*><v>\\d+<\/v>`).test(m[3]), head: new RegExp(`<c r="A${m[1]}"[^>]*t="s"`).test(m[3]) && !new RegExp(`<c r="B${m[1]}"[^>]*t="s"`).test(m[3]) }));
  const R = rowsOf(an), first = (R.find(o => o.num) || {}).r || 0, last = [...R].reverse().find(o => o.num);
  R.forEach((o, i) => { if (!o.head || o.r <= first) return; const items = []; for (let j = i + 1; j < R.length && !R[j].head; j++) if (R[j].num) items.push(R[j]); if (items.length && items.every(z => z.hid)) an = hideRow(an, o.r); });
  an = renum(an, first, last ? last.r : 0);
  const RQ = rowsOf(bq).filter(o => o.num); bq = renum(bq, RQ.length ? RQ[0].r : 0, RQ.length ? RQ[RQ.length - 1].r : 0);
  put("xl/workbook.xml", wb); put(anF, an); put(bqF, bq);
}
async function ambBoqBook(btn) {
  const M = outModel(), st = $("out-tender-st"), n = Math.max(1, Math.round(M.R.n)), gov = ambGov(M.o);
  btn.disabled = true; st.textContent = "جار إعداد جدول الإسعاف…";
  try {
    const T = await tbGetTpl("ambx"), F = T.files, files = [], enc = new TextEncoder();
    const forN = n === 1 ? "للسيارة" : n === 2 ? "لسيارتين" : `لعدد ${n} ${n <= 10 ? "سيارات" : "سيارة"}`;
    // the English half of the bilingual cells: singular for one vehicle
    const en1 = v => n !== 1 ? v : v.split("({{N}}) Fully Equipped Ambulances").join("({{N}}) Fully Equipped Ambulance").split("{{N}} Vehicles").join("{{N}} Vehicle").split("{{N}} VEHICLES").join("{{N}} VEHICLE");
    Object.keys(F).sort((a, b) => (a === "[Content_Types].xml" ? -1 : b === "[Content_Types].xml" ? 1 : 0)).forEach(k => {
      let v = F[k];
      if (typeof v === "string" && v.startsWith("b64:")) { const s2 = atob(v.slice(4)), u = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) u[i] = s2.charCodeAt(i); files.push({ name: k, data: u }); return; }
      v = ambText(en1(v), n, T.x.rep).split("{{N}}").join(String(n)).split("{{NV}}").join(String(n)).split("{{FORN}}").join(forN).split("{{GOV}}").join(tbX(gov || "..........."));
      files.push({ name: k, data: enc.encode(v) });
    });
    ambDropItems(files, ambOffCodes(M), enc);
    saveBlob(tbZip(files, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), ambName(`جدول الكميات والمواصفات لسيارات الإسعاف - ${vehCap(n)}${gov ? " - محافظة " + gov : ""}`) + ".xlsx");
    st.textContent = "تم تنزيل جدول الكميات والمواصفات لسيارات الإسعاف.";
  } catch (e) { st.textContent = String(e && e.message).includes("no_template") ? "نموذج جدول الإسعاف غير متاح حاليا." : "تعذر إعداد الجدول، تحقق من الاتصال وأعد المحاولة."; }
  finally { btn.disabled = false; }
}
let TB_CACHE = {};
// the template file is published encrypted; its key comes with the signed-in configuration only
async function tbGetTpl(key) {
  if (TB_CACHE[key]) return TB_CACHE[key];
  const K = A.tpl && A.tpl[key]; if (!K || !K.k || !(window.crypto && crypto.subtle) || typeof DecompressionStream !== "function") throw new Error("no_template");
  const res = await fetch(`tpl/t-${key}.bin?v=${encodeURIComponent(K.v || 1)}`, { cache: "no-cache" }); if (!res.ok) throw new Error("no_template");
  const buf = new Uint8Array(await res.arrayBuffer()), raw = Uint8Array.from(atob(K.k), c => c.charCodeAt(0));
  const ck = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const gz = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, ck, buf.slice(12));
  const txt = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  const r = JSON.parse(txt); if (!r["word/document.xml"] && !(r.files && r.x)) throw new Error("no_template");
  return (TB_CACHE[key] = r);
}
async function tbConBooklet(btn) {
  const M = outModel(), st = $("out-tender-st");
  if (!M.o.con && !M.o.reh) { st.textContent = "اختر حزمة إنشاء المستشفى أو تأهيله أولا."; return; }
  btn.disabled = true; st.textContent = "جار إعداد الكراسة…";
  try {
    const T = await tbGetTpl("con"), D = tbConData(M.R.cls === 1 ? Object.assign({}, M, { R: computeProject(Object.assign({}, M.d, { cls: 2 }), A) }) : M);
    const blob = tbDocx(T, tbFill(T["word/document.xml"], D.F, D.L, D.C, D.X));
    const fn = ("كراسة الشروط والمواصفات - " + D.name).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120) + ".docx";
    saveBlob(blob, fn);
    st.textContent = "تم تنزيل الكراسة.";
  } catch (e) {
    st.textContent = String(e && e.message).includes("no_template") ? "نموذج الكراسة غير متاح حاليا." : "تعذر إعداد الكراسة، تحقق من الاتصال وأعد المحاولة.";
  } finally { btn.disabled = false; }
}

// equipment bill of quantities and specifications in the programme's workbook format (general and special conditions,
// group codes, BOQ sheet, one specification sheet per line). Items that match the programme's specification library
// carry its specification; the rest carry the standard clauses and a line for the technical department to complete.
const EQ_PRE = { lab: "LAB", labb: "LAB", bb: "LAB", img: "RAD", cssd: "CSD", cssds: "CSD" };
function eqLines(M) {
  const R = M.R, bq = R.bq; if (!bq) return [];
  const inPk = l => BQ.CATS[l.cat].grp === "e" ? R.pk.e : R.pk.f;   // furnishing lines only when the package includes furnishing
  const out = []; BQ.ord.forEach(dk => bq.r.lines.filter(l => l.dep === dk && !l.off && l.q > 0 && inPk(l)).forEach(l => out.push(l)));
  return out;
}
function eqBuild(T, M, priced) {
  const F = T.files, X = T.x, o = M.o, R = M.R, enc = new TextEncoder(), x = tbX;
  const fill = (t, v) => t.replace(/\{([A-Z]+\d*)\}/g, (m, k) => (v[k] != null ? v[k] : m));
  const nameAr = x(o.name || R.t.ar), nameEn = x(R.t.en);
  const names = t => t.split("{{NAME_AR}}").join(nameAr).split("{{NAME_EN}}").join(nameEn);
  const cnt = {}, lines = eqLines(M);
  const items = lines.map(l => {
    const mc = X.map[l.id], sp = mc && X.spec[mc];
    const kind = l.cat === "mf" ? "MF" : l.cat === "gf" ? "GF" : l.cat === "it" ? "IT" : (X.ins.includes(l.id) || (mc && mc.startsWith("INS"))) ? "INS" : "MED";
    const pre = mc ? mc.replace(/\d+$/, "") : kind === "MF" ? "FRM" : kind === "GF" ? "FRN" : kind === "IT" ? "ITM" : kind === "INS" ? "INS" : (EQ_PRE[l.dep] || "GMD");
    const code = pre + (cnt[pre] = (cnt[pre] || 0) + 1), dep = BQ.D[l.dep], g = X.grp[kind];
    const desc = sp ? sp.d : `${l.ar}\n${String(l.en || "").toUpperCase()}`;
    let rows = sp ? sp.rows.slice() : [[X.item, desc], X.todo].concat(X.gen[kind]);
    const md = sp && X.mod && X.mod[l.id];
    if (md) {                                   // owner-side review of a partial match: drop or add clauses
      const key = r => String(r[0]).split("\n").pop().trim().toUpperCase();
      rows = rows.filter(r => !(md.drop || []).includes(key(r)));
      const at = rows.findIndex(r => /CERTIFICATION|COMPLIANCE|POWER SUPPLY|SUPPLY/.test(key(r)));
      rows.splice(at < 0 ? rows.length : at, 0, ...(md.add || []));
    }
    return { code, desc, kind, rows, grp: `${g[0]}\n${dep[0]}\n${pre}\n${g[1]}\n${dep[1]}`, q: Math.round(l.q * 100) / 100, p: Math.round(l.up), lib: !!sp && !sp.c, cons: !!(sp && sp.c) };
  });
  const N = items.length, files = [], sheets = [], put = (n, v) => files.push({ name: n, v });
  // BOQ sheet
  const B = F["S:boq"], foot = (t, base) => t.replace(/\{F(\d+)\}/g, (m, k) => base + Number(k));
  let boq = B.head.replace('<sheetView ', '<sheetView tabSelected="1" ');
  items.forEach((it, i) => { boq += fill(i % 2 ? B.rowB : B.rowA, { R: 12 + i, N: i + 1, CODE: x(it.code), GRP: x(it.grp), DESC: x(it.desc), UNIT: x(X.unit), Q: it.q, PV: priced ? `<v>${it.p}</v>` : "" }); });
  boq += foot(B.foot, 12 + N).split("{LAST}").join(11 + N) + foot(B.tail, 12 + N).split("{LAST}").join(11 + N);
  boq = foot(names(boq), 12 + N);
  sheets.push({ name: "الشروط العامة والخاصة", xml: names(F["S:cond"]), d: 1 }, { name: "GROUP CODE", xml: F["S:grp"], d: 2, table: true }, { name: "BOQ SHEET", xml: boq, d: 3, area: `$A$1:$H$${12 + N + 12}` });
  // one specification sheet per line
  const S = F["S:spec"], ln = (t, w) => String(t).split("\n").reduce((a, s) => a + Math.max(1, Math.ceil(s.length / w)), 0);
  items.forEach((it, i) => {
    const m = it.rows.length;
    let sx = fill(S.head, { CODE: x(it.code), NAME: x(it.desc), TITLE: x(X.title[it.kind]), BR: 12 + i });
    it.rows.forEach((r, j) => { sx += fill(j % 2 ? S.rowB : S.rowA, { R: 9 + j, N: j + 1, P: x(r[0]), S: x(r[1]), H: Math.max(27.6, Math.max(ln(r[0], 32), ln(r[1], 28)) * 13.8).toFixed(1) }); });
    sx = foot(sx + S.foot + S.tail, 9 + m);
    sheets.push({ name: it.code, xml: sx, d: 4, area: `$A$1:$F$${9 + m + 2}` });
  });
  // package parts
  const ct = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/xl/tables/table1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'];
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', rels = r => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + r + "</Relationships>";
  let wbs = "", wbr = "", dn = "";
  sheets.forEach((sh, i) => {
    const k = i + 1;
    put(`xl/worksheets/sheet${k}.xml`, sh.xml);
    put(`xl/worksheets/_rels/sheet${k}.xml.rels`, rels(`<Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing${k}.xml"/>` + (sh.table ? `<Relationship Id="rId2" Type="${REL}/table" Target="../tables/table1.xml"/>` : "")));
    put(`xl/drawings/drawing${k}.xml`, F["D:" + sh.d]);
    put(`xl/drawings/_rels/drawing${k}.xml.rels`, F["DR:" + sh.d]);
    ct.push(`<Override PartName="/xl/worksheets/sheet${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/drawings/drawing${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    wbs += `<sheet name="${x(sh.name)}" sheetId="${k}" r:id="rId${k}"/>`;
    wbr += `<Relationship Id="rId${k}" Type="${REL}/worksheet" Target="worksheets/sheet${k}.xml"/>`;
    if (sh.area) dn += `<definedName name="_xlnm.Print_Area" localSheetId="${i}">'${x(sh.name)}'!${sh.area}</definedName>`;
  });
  const n = sheets.length;
  put("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><workbookPr/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="23000" windowHeight="12000" tabRatio="800" activeTab="2"/></bookViews><sheets>${wbs}</sheets><definedNames>${dn}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  put("xl/_rels/workbook.xml.rels", rels(wbr + `<Relationship Id="rId${n + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${n + 2}" Type="${REL}/theme" Target="theme/theme1.xml"/>`));
  ["xl/styles.xml", "xl/theme/theme1.xml", "xl/tables/table1.xml"].forEach(k => put(k, F[k]));
  Object.keys(F).filter(k => k.startsWith("xl/media/")).forEach(k => put(k, F[k]));
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  put("docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x("جدول الكميات والمواصفات الفنية للتجهيز")}</dc:title><dc:creator>Project Cost Estimator</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  put("docProps/app.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>');
  put("_rels/.rels", rels(`<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/>`));
  put("[Content_Types].xml", ct.join("") + "</Types>");
  const bin = v => { if (typeof v === "string" && v.startsWith("b64:")) { const s = atob(v.slice(4)), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; } return enc.encode(v); };
  const ord = files.sort((a, b) => (a.name === "[Content_Types].xml" ? -1 : b.name === "[Content_Types].xml" ? 1 : 0));
  return { blob: tbZip(ord.map(f => ({ name: f.name, data: bin(f.v) })), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), n: N, lib: items.filter(i => i.lib).length, cons: items.filter(i => i.cons).length };
}
async function eqBook(btn) {
  const M = outModel(), st = $("out-tender-st");
  if (!M.o.eqp || !M.R.bq) { st.textContent = "اختر حزمة تجهيز المستشفى أولا."; return; }
  btn.disabled = true; st.textContent = "جار إعداد جدول كميات التجهيز…";
  try {
    const T = await tbGetTpl("eqp"), r = eqBuild(T, M, !bqUnpriced());
    if (!r.n) { st.textContent = "لا توجد بنود تجهيز في هذا التقدير."; return; }
    const fn = ("جدول الكميات والمواصفات للتجهيز - " + (M.o.name || M.R.t.ar)).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120) + ".xlsx";
    saveBlob(r.blob, fn);
    const rest = r.n - r.lib - r.cons;
    st.textContent = `تم تنزيل الجدول: ${r.n} بندا، منها ${r.lib} بمواصفات تفصيلية من مكتبة البرنامج` + (r.cons ? `، و${r.cons} بمواصفات تفصيلية أعدها استشاري الجهة المالكة وتراجعها الجهة الفنية قبل الطرح` : "") + (rest ? `، و${rest} بالبنود العامة ويستكمل تفصيلها قبل الطرح.` : ".");
  } catch (e) {
    if (window.console) console.warn("eq-book", e);
    st.textContent = String(e && e.message).includes("no_template") ? "نموذج جدول الكميات غير متاح حاليا." : "تعذر إعداد الجدول، تحقق من الاتصال وأعد المحاولة.";
  } finally { btn.disabled = false; }
}
/* OUT-END */
/* ---------------- dashboard (لوحة المؤشرات) ---------------- */
const PARTS = [
  { name: "المبنى والموقع", v: c => c.b + c.x },
  { name: "الأجهزة الطبية", v: c => c.e + c.ad },
  { name: "التأثيث وتقنية المعلومات", v: c => c.ff },
  { name: "التصميم والإشراف", v: c => c.s },
  { name: "الاحتياطي والتصعيد", v: c => c.c + c.escv }
];
const PART_COL = ["#5196BC", "#C79B57", "#8FA463", "#8A80C4", "#C26A4C"];   // identity supporting colours, lightened to read on white and on green
const PART_INK = PART_COL.map(h => { const n = parseInt(h.slice(1), 16), ch = [n >> 16, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
  const L = .2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2]; return (1.05 / (L + .05)) >= ((L + .05) / .0615) ? "#FFFFFF" : "#0E1411"; });
const trD = s => (window.__trText ? window.__trText(s) : s);
const trimN = x => String(x >= 100 ? Math.round(x) : x >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100);
const fmtC = v => { const a = Math.abs(v); return a >= 1e9 ? trimN(v / 1e9) + " مليار" : a >= 1e6 ? trimN(v / 1e6) + " مليون" : a >= 1e4 ? trimN(v / 1e3) + " ألف" : fmt(v); };
function niceTicks(max, n) {
  if (!(max > 0)) return [0, 1];
  const raw = max / (n || 4), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p, t = [];
  for (let v = 0; v < max + step * 0.999; v += step) t.push(v);
  return t;
}
const tipAttr = (head, rows) => `data-tip="${esc(JSON.stringify({ h: head, r: rows }))}"`;
let dashPrevTotal = null;
const calcPrev = {};   // القيم السابقة لمؤشرات الحاسبة (للعد المتحرك)
let dashWasHidden = true, dashPrevK = null, dashPrevM2 = null, dashRenderedW = 0;   // للحركة: أول ظهور للوحة، والقيم السابقة
const dashPrevW = new Map();

function dashFilters() {
  const C = curC();
  if ($("d-country").options.length !== A.countries.length) $("d-country").innerHTML = A.countries.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join("");
  if ($("d-type").innerHTML !== $("in-type").innerHTML) $("d-type").innerHTML = $("in-type").innerHTML;
  $("d-pkg").innerHTML = A.packages.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join("");
  $("d-level").innerHTML = A.levels.map((l, i) => `<option value="${i}">${esc(l.name)}</option>`).join("");
  $("d-loc").innerHTML = C.locations.map((l, i) => `<option value="${i}">${esc(l.name)}</option>`).join("");
  $("d-country").value = inp.country; $("d-type").value = inp.type; $("d-pkg").value = inp.pkg;
  $("d-level").value = inp.level; $("d-loc").value = inp.loc;
  if (document.activeElement !== $("d-units")) $("d-units").value = inp.units;
  if (document.activeElement !== $("d-year")) $("d-year").value = inp.year;
}

function barRow(lab, v, max, sel, act, tip, valText) {
  const w = max > 0 ? Math.max(0, v / max * 100) : 0;
  return `<div class="d-bar ${sel ? "sel" : ""}" role="button" tabindex="0" aria-pressed="${sel}" data-act="${act}" ${tip}>
    <span class="l">${esc(lab)}</span><span class="t"><span class="f" style="width:${w.toFixed(2)}%"></span></span><span class="v num">${esc(valText != null ? valText : fmtC(v))}</span></div>`;
}

/* ---------------- price indices: shown on the dashboard, the global index can be checked against its source on demand ---------------- */
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const monTxt = m => { const p = String(m || "").split("-"); return p.length > 1 && MONTHS[(+p[1]) - 1] ? `${MONTHS[(+p[1]) - 1]} ${p[0]}` : String(m || ""); };
let idxMsg = "", idxBusy = false;
function renderIdx() {
  const box = $("d-idx"); if (!box) return;
  const X = A.idx;
  if (!X || !X.cci || !X.med) { box.hidden = true; return; }
  box.hidden = false;
  const one = (o, nm, src, tag, applies) => {
    const f = o.base && o.base.v > 0 ? o.now.v / o.base.v : 1, ch = (f - 1) * 100;
    return `<div class="ix-i">
      <div class="ix-top"><span class="ix-tag">${esc(tag)}</span><a class="ix-src" href="${esc(o.src || "#")}" target="_blank" rel="noopener">المصدر الرسمي</a></div>
      <div class="ix-nm">${esc(nm)}</div><div class="ix-by">${esc(src)}</div>
      <div class="ix-v"><span class="num">${Number(o.now.v).toLocaleString("en-US", { maximumFractionDigits: 3 })}</span><small>آخر نشرة ${esc(monTxt(o.now.m))}</small></div>
      <div class="ix-row"><span>سنة الأساس ${esc(monTxt(o.base.m))}: <b class="num">${Number(o.base.v).toLocaleString("en-US", { maximumFractionDigits: 3 })}</b></span>
        <span class="ix-ch ${ch > 0 ? "up" : ch < 0 ? "dn" : ""}">التغير منذ الأساس <b class="num" dir="ltr">${ch >= 0 ? "+" : ""}${ch.toFixed(2)}%</b></span></div>
      <div class="ix-ap">${esc(applies)}، المعامل <b class="num">${f.toFixed(4)}</b></div></div>`;
  };
  const chk = X.fetchedAt || X.checked || "";
  box.innerHTML = `<div class="ix-h"><h2 id="d-idx-h">مؤشرات الأسعار المرتبطة</h2>
      <p class="hint">الأسعار تتحدث من سنة الأساس بهذه المؤشرات، ويتم التحقق منها يوميا من مصادرها الرسمية.</p></div>
    <div class="ix-g">${one(X.cci, "الرقم القياسي لتكاليف البناء", "الهيئة العامة للإحصاء، أساس 2023 = 100", "محلي، الأعمال الإنشائية", "يطبق على الأعمال الإنشائية والموقع والتصميم والاحتياطي")}
      ${one(X.med, "مؤشر أسعار الأجهزة الطبية العالمي", "مكتب إحصاءات العمل الأمريكي WPU11790541", "عالمي، الأجهزة الطبية", "يطبق على الأجهزة الطبية والأجهزة الكبرى")}</div>
    <div class="ix-f"><span class="ix-chk">آخر تحقق من المصدر <b class="num" dir="ltr">${esc(chk)}</b></span>
      <button type="button" class="btn" id="ix-go" ${idxBusy ? "disabled" : ""}>${idxBusy ? "جاري التحقق من المصدر" : "تحديث المؤشر"}</button>
      <span class="ix-msg" id="ix-msg" role="status" aria-live="polite">${esc(idxMsg)}</span></div>`;
}
async function idxRefresh() {
  if (idxBusy) return null;
  if (!window.__rpc) { idxMsg = "التحديث يحتاج اتصالا بالخادم."; renderIdx(); return null; }
  idxBusy = true; idxMsg = ""; renderIdx();
  try {
    const r = await window.__rpc("idx_refresh"), X = r && r.idx;
    if (X && X.med && X.cci) {
      const before = JSON.stringify([A.idx && A.idx.med && A.idx.med.now, A.idx && A.idx.cci && A.idx.cci.now]);
      A.idx = clone(X); if (typeof DEFAULTS === "object" && DEFAULTS) DEFAULTS.idx = clone(X); saveA();
      const moved = before !== JSON.stringify([X.med.now, X.cci.now]);
      const last = `آخر نشرة ${monTxt(X.med.now.m)}: ${X.med.now.v}`;
      idxMsg = r.med === "unreachable" ? "تعذر الوصول إلى مصدر المؤشر العالمي الآن، والأسعار على آخر قيمة معتمدة."
        : r.med === "rejected" ? "القيمة المنشورة تختلف عن السابقة بأكثر من 5%، ولم تعتمد آليا حتى تراجع."
        : r.med === "unreadable" ? "تعذرت قراءة بيانات المصدر، والأسعار على آخر قيمة معتمدة."
        : moved ? `صدرت نشرة جديدة للمؤشر العالمي، ${last}، وتم تحديث الأسعار في كل الصفحات.`
        : `المؤشر العالمي محدث، ${last}.`;
      idxBusy = false;
      if (moved) changed(); else renderIdx();
      return r;
    }
    idxMsg = "لم يصل رد صالح من الخادم.";
  } catch (e) { idxMsg = "تعذر التحديث الآن، حاول بعد قليل."; }
  idxBusy = false; renderIdx(); return null;
}
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#ix-go")) idxRefresh(); });

function renderDash() {
  const pd = $("p-dash"); if (!pd || pd.hidden) { dashWasHidden = true; return; }
  dashRenderedW = pd.clientWidth;
  dashFilters();
  const R = computeProject(inp, A), k = inp.scope, col = R.cols[k], SC = scopeNames(R.pk), unit = R.t.unit;
  const VC = R.cols.slice(0, SC.length);
  $("d-units-label").textContent = `عدد الوحدات (${unit})`;
  $("d-desc").textContent = $("sum-desc").textContent;

  // KPI row
  const share = col.total > 0 ? (col.e + col.ad + col.ff) / col.total : 0;
  const perM2 = R.area > 0 ? col.total / R.area : 0;
  const kb = R.pk.w ? k : 0, bldRate = (C, lvl, lf) => {   // building works incl. finishes and MEP, per m²
    const w = worksOf(R.t, R.n, R.area, inp, A, C, lvl);
    if (w) return (kb ? window.HFCE_WORKS.rehab(w, kb, A, inp.works && inp.works.t === R.t.en ? inp.works : null).b : w.b) / R.area * lf;
    return C.rates[lvl] * R.t.cf * A.scope.bld[kb] * lf; };
  const bldM2 = bldRate(R.C, inp.level, R.loc.f);
  const tile = (lab, val, cur, sub, extra, cls) => `<div class="card d-tile ${cls || ""}"><div class="lab">${esc(lab)}</div>
    <div class="val"><span class="num" ${cls === "hero" ? 'id="d-total"' : ""}>${esc(val)}</span>${cur ? `<small>${esc(cur)}</small>` : ""}</div>${sub ? `<div class="sub">${sub}</div>` : ""}${extra || ""}</div>`;
  $("d-kpis").innerHTML =
    tile(R.ops && R.ops.on ? "إجمالي الإنشاء والتجهيز" : "الإجمالي التقديري", fmt(col.total), "ر.س", `ما يعادل ${numSpan(col.usd)} دولار<br>المدى المتوقع ${numSpan(col.total * rangeOf(R)[0])} إلى ${numSpan(col.total * rangeOf(R)[1])} ر.س`, "", "hero") +
    tile(`سعر الوحدة (${unit})`, fmt(col.perUnit), "ر.س", `${numSpan(R.n)} ${esc(unit)}`) +
    tile("سعر البناء للمتر المربع", fmt(bldM2), "ر.س / م²", "شامل التشطيبات والأنظمة الكهروميكانيكية", "", "m2") +
    tile("التكلفة الشاملة للمتر المربع", perM2 > 0 ? fmt(perM2) : "-", perM2 > 0 ? "ر.س / م²" : "", `على مساحة ${numSpan(R.area)} م² (${numSpan(R.gfaC)} م² لكل ${esc(unit)})`) +
    tile("حصة الأجهزة والتأثيث", pct(share), "", "من الإجمالي التقديري", `<div class="d-meter" aria-hidden="true"><span style="width:${(share * 100).toFixed(1)}%"></span></div>`);
  countUp($("d-total"), dashWasHidden ? 0 : dashPrevTotal, col.total); dashPrevTotal = col.total;
  renderIdx();
  {   // بقية المؤشرات تعد بنفس الطريقة
    const kEls = $("d-kpis").querySelectorAll(".d-tile:not(.hero) .val .num"), kNow = [col.perUnit, bldM2, perM2];
    kNow.forEach((v, i) => { if (kEls[i] && v > 0) countUp(kEls[i], dashWasHidden ? 0 : dashPrevK ? dashPrevK[i] : null, v); });
    dashPrevK = kNow;
  }
  {   // خط مصغر لأثر السنوات داخل بطاقة الإجمالي
    const host = $("d-total").closest(".d-tile"), n = 11, y0 = A.baseYear, W = 120, H = 34;
    const sv = Array.from({ length: n }, (_, i) => computeProject(Object.assign({}, inp, { year: y0 + i }), A).cols[k].total);
    const lo = Math.min(...sv), hi = Math.max(...sv), rtl = (document.querySelector(".app").getAttribute("dir") || "rtl") === "rtl";
    const sel = Math.min(n - 1, Math.max(0, (Number(inp.year) || y0) - y0));
    const X = i => (rtl ? W - i * W / (n - 1) : i * W / (n - 1)), Y = v => H - 4 - (hi > lo ? (v - lo) / (hi - lo) : .5) * (H - 10);
    if (host) host.insertAdjacentHTML("beforeend", `<svg class="d-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline class="ln" pathLength="1" points="${sv.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ")}"/><circle class="dot" r="3.2" cx="${X(sel).toFixed(1)}" cy="${Y(sv[sel]).toFixed(1)}"/></svg>`);
  }

  pd.classList.toggle("ops-only", !!(R.ops && R.ops.on && R.ops.only));
  renderOpsCard(R, col);

  // building rate per m² and the build-up to the all-in cost per m²
  {
    const ar = R.area > 0 ? R.area : 1, cont = A.scope.cont, S = A.scope;
    const sel = R.pk.w ? col : computeProject(Object.assign({}, inp, { pkg: Math.max(0, A.packages.findIndex(p => p.w && p.e && p.f)) }), A).cols[0];
    const bc = (sel.b + sel.x + sel.s) * cont[kb] + (sel.dc || 0), eqf = (sel.e + sel.ad + sel.ff) * (1 + cont[0]);
    const steps = [
      ["أعمال المبنى شاملة التشطيبات", sel.b / ar, "step", "إنشائي ومعماري وتشطيبات وكهروميكانيكي وغازات طبية"],
      ["أعمال الموقع والبنية التحتية", sel.x / ar, "step", `${pct(R.wk ? sel.x / Math.max(sel.b, 1e-9) : A.ext * S.ext[kb] / Math.max(S.bld[kb], 1e-9))} من أعمال المبنى`],
      ["التصميم والإشراف", sel.s / ar, "step", `${pct(S.soft[kb])} من الأعمال`],
      ["الاحتياطي", bc / ar, "step", `${pct(cont[kb])} من أعمال البناء${R.dcr ? `، واحتياطي التصميم ${pct(R.dcr)}` : ""}`],
      ["تكلفة البناء الكاملة للمتر المربع", (sel.b + sel.x + sel.s + bc) / ar, "sub", "دون الأجهزة والتأثيث"],
      ["الأجهزة الطبية والتأثيث", eqf / ar, "step", "مع احتياطيها"],
      ["التصعيد حتى سنة التنفيذ", sel.escv / ar, "step", `سنة التنفيذ ${Number(inp.year) || A.baseYear}`],
      ["التكلفة الشاملة للمتر المربع", sel.total / ar, "tot", "كل البنود"]
    ].filter(r => r[2] !== "step" || r[1] > 0.5);
    const fmax = Math.max(...steps.map(r => r[1]), 1);
    let cum = 0;
    $("d-fall").innerHTML = steps.map((r, i) => {
      const start = r[2] === "step" ? cum : 0, w = r[1];
      if (r[2] === "step") cum += w;
      return `<div class="d-bar f-${r[2]} ${i === 0 ? "sel" : ""}" tabindex="0" ${tipAttr(r[0], [[fmt(w) + " ر.س / م²", r[3]]])}>
        <span class="l">${esc(r[0])}</span><span class="t"><span class="f" style="inset-inline-start:${(start / fmax * 100).toFixed(2)}%;width:${(w / fmax * 100).toFixed(2)}%"></span></span><span class="v num">${r[2] === "step" && i > 0 ? "+" : ""}${fmt(w)}</span></div>`;
    }).join("");
    countUp($("d-m2-val"), dashWasHidden ? 0 : dashPrevM2, bldM2); dashPrevM2 = bldM2;
    $("d-m2-sub").textContent = `${R.t.ar}، ${R.C.name}، مستوى ${R.lvl.name}، ${R.loc.name}، ${R.pk.w ? SC[k] : "بناء جديد"}`;
    $("d-m2-note").innerHTML = `سعر البناء المرجعي ${numSpan(R.rate)} ر.س/م² × معامل نوع المنشأة ${R.t.cf.toFixed(2)}` +
      (S.bld[kb] !== 1 && !R.wk ? ` × معامل نطاق العمل ${S.bld[kb].toFixed(2)}` : "") + (kb && R.wk ? "، والتأهيل محسوب من جدول بنود التأهيل التفصيلي" : "") + (R.loc.f !== 1 ? ` × معامل الموقع ${R.loc.f.toFixed(2)}` : "") +
      `. بأسعار سنة الأساس ${A.baseYear}` + (R.escF > 1 ? `، ويعادل ${numSpan(bldM2 * R.escF)} ر.س/م² في سنة التنفيذ ${Number(inp.year) || A.baseYear}` : "") + "." +
      (kb ? ` سعر البناء الجديد لنفس المنشأة ${numSpan(R.rate * R.t.cf * S.bld[0] * R.loc.f)} ر.س/م².` : "") +
      (R.pk.w ? "" : " النطاق المختار لا يشمل البناء، فالسعر هنا مرجعي لمبنى جديد.");
    const lv = A.levels.map((l, i) => ({ i, name: l.name, v: bldRate(R.C, i, R.loc.f) }));
    const lmax = Math.max(...lv.map(x => x.v), 1);
    $("d-m2-lvl").innerHTML = lv.map(x => barRow(x.name, x.v, lmax, x.i === inp.level, `level:${x.i}`, tipAttr(x.name, [[fmt(x.v) + " ر.س / م²", "سعر البناء للمتر المربع"]]), fmt(x.v))).join("");
    const cv = A.countries.map((C, i) => ({ i, name: C.name, v: bldRate(C, inp.level, C.locations[0].f) })).sort((a, b) => b.v - a.v);
    const cmax2 = Math.max(...cv.map(x => x.v), 1);
    $("d-m2-ctry").innerHTML = cv.map(x => barRow(x.name, x.v, cmax2, x.i === inp.country, `country:${x.i}`, tipAttr(x.name, [[fmt(x.v) + " ر.س / م²", "سعر البناء للمتر المربع"]]), fmt(x.v))).join("");
    $("d-m2-tv").innerHTML = `<thead><tr><th>البند</th><th class="n">ر.س / م²</th></tr></thead><tbody>` +
      steps.map(r => `<tr class="${r[2] === "tot" ? "total" : r[2] === "sub" ? "subtotal" : ""}"><td>${esc(r[0])}</td><td class="n">${fmt(r[1])}</td></tr>`).join("") +
      A.countries.map((C, i) => `<tr><td>${esc(C.name)}، ${esc(A.levels.map(l => l.name).join(" / "))}</td><td class="n">${[0, 1, 2].map(j => fmt(bldRate(C, j, C.locations[0].f))).join(" / ")}</td></tr>`).join("") + "</tbody>";
  }

  // cost mix: tall segmented bar + rows (the rows are its table view)
  const parts = PARTS.map((p, i) => ({ i, name: p.name, v: Math.max(0, p.v(col)) }));
  const tot = parts.reduce((s, p) => s + p.v, 0) || 1;
  $("d-mix-sub").textContent = `${SC[k]}، ${R.pk.name}`;
  $("d-mix").setAttribute("aria-label", parts.filter(p => p.v > 0).map(p => `${p.name} ${pct(p.v / tot)}`).join("، "));
  $("d-mix").innerHTML = parts.filter(p => p.v > 0).map(p =>
    `<span class="blk" tabindex="0" data-k="${p.i}" style="flex:${(p.v / tot).toFixed(4)} 1 0;background:${PART_COL[p.i]};color:${PART_INK[p.i]}" ${tipAttr(p.name, [[fmt(p.v) + " ر.س", pct(p.v / tot), PART_COL[p.i]]])}><b>${pct(p.v / tot)}</b></span>`).join("");
  const legend = parts.map(p => `<span data-k="${p.i}"><i style="background:${PART_COL[p.i]}"></i>${esc(p.name)}</span>`).join("");
  $("d-legend").innerHTML = legend; $("d-legend2").innerHTML = legend;
  {   // حلقة المكونات: تنمو عند كل تحديث، وتتوهج في الثيم النيون
    const Rr = 52, Cc = 2 * Math.PI * Rr; let off = 0;
    const arcs = parts.filter(p => p.v > 0).map(p => { const len = p.v / tot * Cc;
      const a = `<circle class="d-arc" cx="70" cy="70" r="${Rr}" fill="none" stroke="${PART_COL[p.i]}" stroke-width="14" tabindex="0" data-k="${p.i}" data-n="${esc(p.name)}" data-p="${pct(p.v / tot)}" style="--len:${Math.max(len - 2.5, 0.5).toFixed(2)};--c:${Cc.toFixed(2)};stroke-dashoffset:${(-off).toFixed(2)}" ${tipAttr(p.name, [[fmt(p.v) + " ر.س", pct(p.v / tot), PART_COL[p.i]]])}/>`;
      off += len; return a; }).join("");
    $("d-donut").innerHTML = `<svg viewBox="0 0 140 140" role="img" aria-label="${esc(trD("مكونات التكلفة"))}"><circle cx="70" cy="70" r="${Rr}" fill="none" stroke="var(--d-mute)" stroke-opacity=".25" stroke-width="14"/><g transform="rotate(-90 70 70)">${arcs}</g><text x="70" y="67" text-anchor="middle" class="dn-v">${esc(fmtC(col.total))}</text><text x="70" y="83" text-anchor="middle" class="dn-l">${esc(trD("ر.س"))}</text></svg>`;
  }
  $("d-mix-rows").innerHTML = parts.map(p => `<div class="r" data-k="${p.i}"><i style="background:${PART_COL[p.i]}"></i><span>${esc(p.name)}</span><span class="a">${fmt(p.v)}</span><span class="p">${pct(p.v / tot)}</span></div>`).join("") +
    `<div class="r tot"><i></i><span>الإجمالي التقديري (ر.س)</span><span class="a">${fmt(col.total)}</span><span class="p">100%</span></div>`;
  requestAnimationFrame(() => document.querySelectorAll("#d-mix .blk").forEach(b => { const t = b.querySelector("b"); t.style.visibility = (b.clientWidth >= t.scrollWidth + 16) ? "" : "hidden"; }));

  // scope comparison: stacked bars on one axis
  $("d-scope-title").textContent = $("cmp-title").textContent;
  const smax = Math.max(...VC.map(c => c.total), 1), ticks = niceTicks(smax, 4), axMax = ticks[ticks.length - 1];
  $("d-scope").innerHTML = VC.map((c, i) => {
    const segs = PARTS.map((p, j) => ({ j, v: Math.max(0, p.v(c)) })).filter(s => s.v > 0);
    const ctot = segs.reduce((s, x) => s + x.v, 0) || 1;
    const rows = segs.map(s => [fmt(s.v) + " ر.س", PARTS[s.j].name, PART_COL[s.j]]).concat([[fmt(c.total) + " ر.س", "الإجمالي التقديري"]]);
    return `<div class="d-bar ${i === k ? "sel" : ""}" role="button" tabindex="0" aria-pressed="${i === k}" data-act="scope:${i}" ${tipAttr(SC[i], rows)}>
      <span class="l">${esc(SC[i])}</span><span class="t"><span class="f" style="width:${(c.total / axMax * 100).toFixed(2)}%">` +
      segs.map(s => `<span style="flex:${(s.v / ctot).toFixed(4)} 1 0;background:${PART_COL[s.j]}"></span>`).join("") +
      `</span></span><span class="v num">${esc(fmtC(c.total))}</span></div>`;
  }).join("") + `<div class="d-axis" aria-hidden="true"><span></span><span class="t">${ticks.map(v => `<span style="inset-inline-start:${(v / axMax * 100).toFixed(2)}%">${esc(fmtC(v))}</span>`).join("")}</span><span></span></div>`;
  $("d-scope-tv").innerHTML = `<thead><tr><th>البند</th>${SC.map(s => `<th class="n">${esc(s)}</th>`).join("")}</tr></thead><tbody>` +
    PARTS.map(p => `<tr><td>${esc(p.name)}</td>${VC.map(c => `<td class="n">${fmt(p.v(c))}</td>`).join("")}</tr>`).join("") +
    `<tr class="total"><td>الإجمالي التقديري (ر.س)</td>${VC.map(c => `<td class="n">${fmt(c.total)}</td>`).join("")}</tr></tbody>`;

  // countries: same project, main cities, ranked
  const cs = A.countries.map((C, i) => ({ i, name: C.name, v: computeProject(Object.assign({}, inp, { country: i, loc: 0 }), A).cols[k].total }))
    .sort((a, b) => b.v - a.v);
  const cmax = Math.max(...cs.map(c => c.v), 1);
  $("d-ctry").innerHTML = cs.map(c => barRow(c.name, c.v, cmax, c.i === inp.country, `country:${c.i}`,
    tipAttr(c.name, [[fmt(c.v) + " ر.س", "الإجمالي التقديري"], [pct(col.total > 0 ? c.v / computeProject(Object.assign({}, inp, { loc: 0 }), A).cols[k].total : 0), `مقارنة مع ${curC().name}`]]))).join("");

  // execution year: line chart
  drawYears(R, k);

  // sensitivity: one factor at a time
  const one = patch => computeProject(Object.assign({}, inp, patch), A).cols[k].total;
  const lv = A.levels.map((l, i) => ({ i, name: l.name, v: one({ level: i }) }));
  const lc = curC().locations.map((l, i) => ({ i, name: l.name, v: one({ loc: i }) }));
  const pk = A.packages.map((p, i) => ({ i, name: p.name, v: computeProject(Object.assign({}, inp, { pkg: i, scope: (!p.w && inp.scope > 2) ? 0 : inp.scope }), A).cols[(!p.w && inp.scope > 2) ? 0 : k].total }));
  const smx = arr => Math.max(...arr.map(x => x.v), 1);
  const rel = (v, base) => base > 0 ? (v >= base ? "+" : "−") + Math.round(Math.abs(v / base - 1) * 100) + "%" : "";
  $("d-lvl").innerHTML = lv.map(x => barRow(x.name, x.v, smx(lv), x.i === inp.level, `level:${x.i}`, tipAttr(x.name, [[fmt(x.v) + " ر.س", "الإجمالي التقديري"], [rel(x.v, col.total), "عن التقدير الحالي"]]))).join("");
  $("d-locs").innerHTML = lc.map(x => barRow(x.name, x.v, smx(lc), x.i === inp.loc, `loc:${x.i}`, tipAttr(x.name, [[fmt(x.v) + " ر.س", "الإجمالي التقديري"], [rel(x.v, col.total), "عن التقدير الحالي"]]))).join("");
  $("d-pkgs").innerHTML = pk.map(x => barRow(x.name, x.v, smx(pk), x.i === inp.pkg, `pkg:${x.i}`, tipAttr(x.name, [[fmt(x.v) + " ر.س", "الإجمالي التقديري"], [rel(x.v, col.total), "عن التقدير الحالي"]]))).join("");
  motionPass();
}

/* ---------------- حركة اللوحة (تتوقف مع تقليل الحركة) ---------------- */
const motionOK = () => !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let motionFitT = 0, revealIO = null;
function fitMixLabels() {
  document.querySelectorAll("#d-mix .blk").forEach(b => { const t = b.querySelector("b"); if (t) t.style.visibility = (b.clientWidth >= t.scrollWidth + 16) ? "" : "hidden"; });
}
function motionPass() {
  const pd = $("p-dash"), first = dashWasHidden; dashWasHidden = false;
  if (!pd || !motionOK()) { dashPrevW.clear(); return; }
  // 1) الأعمدة والعدادات الشريطية: كل واحد ينتقل من قيمته السابقة، أو ينمو من الصفر أول مرة
  const next = new Map(), moves = [];
  pd.querySelectorAll(".d-bar .f, .d-meter span").forEach((el, i) => {
    const bar = el.closest(".d-bar"), tile = el.closest(".d-tile"), host = el.closest("[id]");
    const lab = bar ? (bar.querySelector(".l") || {}).textContent : tile ? (tile.querySelector(".lab") || {}).textContent : "";
    const key = (host ? host.id : "") + "|" + lab, target = el.style.width, prev = dashPrevW.get(key);
    next.set(key, target);
    if (prev !== target) moves.push([el, prev, target, i]);
  });
  moves.forEach(m => { m[0].style.transition = "none"; m[0].style.width = m[1] == null ? "0%" : m[1]; });
  void pd.offsetWidth;
  const lazy = first && "IntersectionObserver" in window;
  moves.forEach(m => {
    if (lazy && m[1] == null && m[0].closest(".d-card, .d-tile")) { m[0].dataset.to = m[2]; return; }   // تنمو عند وصول البطاقة للشاشة
    m[0].style.transition = ""; m[0].style.transitionDelay = m[1] == null ? Math.min(m[3], 14) * 35 + "ms" : "0ms"; m[0].style.width = m[2];
  });
  // 2) شريط المكونات: الحصص تتحرك بين القيم القديمة والجديدة
  const segs = [];
  pd.querySelectorAll("#d-mix .blk").forEach(el => {
    let h = ""; try { h = JSON.parse(el.getAttribute("data-tip")).h; } catch (e) {}
    const key = "seg|" + h, target = el.style.flexGrow, prev = dashPrevW.get(key);
    next.set(key, target);
    if (prev != null && prev !== target) segs.push([el, prev, target]);
  });
  segs.forEach(m => { m[0].style.transition = "none"; m[0].style.flexGrow = m[1]; });
  if (segs.length) { void pd.offsetWidth; segs.forEach(m => { m[0].style.transition = ""; m[0].style.flexGrow = m[2]; });
    clearTimeout(motionFitT); motionFitT = setTimeout(fitMixLabels, 620); }
  dashPrevW.clear(); next.forEach((v, k) => dashPrevW.set(k, v));
  if (!first) return;
  // 3) أول ظهور: الشريط يتكشف، والخط يترسم، والبطاقات تظهر متتابعة عند وصولها للشاشة
  pd.querySelectorAll(".d-seg").forEach(el => { el.classList.remove("d-rev"); void el.offsetWidth; el.classList.add("d-rev"); });
  const ln = pd.querySelector("#d-line .ln"), wash = pd.querySelector("#d-line .wash");
  if (ln) { ln.setAttribute("pathLength", "1"); ln.classList.add("draw"); }
  if (wash) wash.classList.add("fade");
  if (revealIO) revealIO.disconnect();
  if (!("IntersectionObserver" in window)) return;
  revealIO = new IntersectionObserver(es => { let n = 0;
    es.forEach(e => { if (!e.isIntersecting) return; const el = e.target; revealIO.unobserve(el); releaseHeld(el);
      el.style.setProperty("--dl", Math.min(n++, 8) * 70 + "ms"); el.classList.add("d-in");
      setTimeout(() => { el.classList.remove("d-pre", "d-in"); el.style.removeProperty("--dl"); }, 1100); });
  }, { threshold: 0.08 });
  pd.querySelectorAll(".d-filters, .d-tile, .d-card").forEach(el => { el.classList.add("d-pre", "d-hold"); revealIO.observe(el); });
}
function releaseHeld(card) {   // تطلق الأعمدة والرسوم المحجوزة حين تظهر البطاقة
  card.classList.remove("d-hold"); let i = 0;
  card.querySelectorAll("[data-to]").forEach(b => { b.style.transition = ""; b.style.transitionDelay = Math.min(i++, 10) * 40 + "ms"; b.style.width = b.dataset.to; delete b.dataset.to; });
}

/* ---------------- لوحة الأوامر (Ctrl+K) ---------------- */
(() => {
  const norm = s => String(s == null ? "" : s).toLowerCase().replace(/[-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  const app = () => document.querySelector(".app");
  let root = null, input = null, list = null, shown = [], sel = 0, opener = null;
  const yr = d => { inp.year = Math.min(2100, Math.max(2000, (+inp.year || A.baseYear) + d)); syncInputs(); changed(); };
  function commands() {
    const c = [];
    document.querySelectorAll(".tab[data-tab]").forEach(b => c.push({ g: "انتقال", t: b.textContent.replace(/\s+/g, " ").trim(), run: () => showTab(b.dataset.tab) }));
    A.countries.forEach((x, i) => c.push({ g: "الدولة", t: x.name, cur: i === inp.country, run: () => { if (i !== inp.country) setCountry(i); } }));
    A.types.forEach((x, i) => c.push({ g: "نوع المشروع", t: x.ar, cur: i === inp.type, run: () => { const s = $("in-type"); s.value = String(i); s.dispatchEvent(new Event("change")); syncInputs(); } }));
    A.packages.forEach((p, i) => c.push({ g: "نطاق العمل", t: p.name, cur: i === inp.pkg, run: () => { const wasBuild = A.packages[inp.pkg] && A.packages[inp.pkg].w; inp.pkg = i; if (wasBuild && !A.packages[i].w) inp.scope = 0; syncInputs(); changed(); } }));
    A.levels.forEach((l, i) => c.push({ g: "مستوى التسعير", t: l.name, cur: i === inp.level, run: () => { inp.level = i; syncInputs(); changed(); } }));
    curC().locations.forEach((l, i) => c.push({ g: "موقع المشروع", t: l.name, cur: i === inp.loc, run: () => { inp.loc = i; syncInputs(); changed(); } }));
    c.push({ g: "سنة التنفيذ", t: "السنة التالية (+1)", run: () => yr(1) }, { g: "سنة التنفيذ", t: "السنة السابقة (−1)", run: () => yr(-1) });
    const lt = document.documentElement.classList.contains("lite");
    [["وضع خفيف (أسرع)", true], ["وضع كامل (تأثيرات أكثر)", false]].forEach(([n, v]) => c.push({ g: "الأداء", t: n, cur: lt === v, run: () => { if (window.__setLite) window.__setLite(v); } }));
    const th = document.documentElement.getAttribute("data-theme");
    [["neon", "الثيم النيون الزجاجي"], ["dark", "الثيم الأخضر"], ["light", "الثيم الأبيض"]].forEach(([k, n]) => c.push({ g: "المظهر", t: n, cur: th === k, run: () => { if (window.__setTheme) window.__setTheme(k); } }));
    return c;
  }
  function draw() {
    list.replaceChildren();
    if (!shown.length) { const e = document.createElement("li"); e.className = "cmdk-empty"; e.setAttribute("role", "presentation"); e.textContent = "لا توجد نتائج"; list.appendChild(e); return; }
    shown.forEach((c, i) => {
      const li = document.createElement("li"), g = document.createElement("small"), t = document.createElement("span");
      li.id = "cmdk-" + i; li.setAttribute("role", "option"); li.setAttribute("aria-selected", String(i === sel));
      g.textContent = c.g; t.textContent = c.t; li.append(g, t);
      if (c.cur) { const k = document.createElement("span"); k.className = "cur"; k.textContent = "✓"; k.setAttribute("aria-label", "الحالي"); li.appendChild(k); }
      li.addEventListener("pointermove", () => { if (sel !== i) { sel = i; mark(); } });
      li.addEventListener("click", () => run(i));
      list.appendChild(li);
    });
    mark();
  }
  function mark() {
    list.querySelectorAll("li[role=option]").forEach((li, i) => li.setAttribute("aria-selected", String(i === sel)));
    const cur = $("cmdk-" + sel); if (cur) { input.setAttribute("aria-activedescendant", cur.id); cur.scrollIntoView({ block: "nearest" }); }
  }
  function filter() {
    const toks = norm(input.value).split(/\s+/).filter(Boolean), all = commands();
    shown = (toks.length ? all.filter(c => { const T = window.__i18n && window.__i18n.EN ? window.__i18n.tr : null, h = norm(c.g + " " + c.t + (T ? " " + T(c.g) + " " + T(c.t) : "")); return toks.every(t => h.includes(t)); }) : all).slice(0, 40);
    sel = 0; draw();
  }
  function open() {
    const a = app(); if (!a || a.hidden) return;
    if (!root) {
      root = document.createElement("div"); root.className = "cmdk-back"; root.hidden = true;
      root.innerHTML = '<div class="cmdk" role="dialog" aria-modal="true" aria-label="بحث وأوامر"><input class="cmdk-in" type="text" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" placeholder="اكتب للبحث: دولة، نوع منشأة، سنة، أو صفحة…" autocomplete="off" spellcheck="false"><ul id="cmdk-list" class="cmdk-list" role="listbox"></ul><div class="cmdk-foot"><span>↑ ↓ للتنقل</span><span>Enter للتنفيذ</span><span>Esc للإغلاق</span></div></div>';
      document.body.appendChild(root);
      input = root.querySelector(".cmdk-in"); list = root.querySelector(".cmdk-list");
      input.addEventListener("input", filter);
      root.addEventListener("pointerdown", e => { if (e.target === root) close(); });
      root.addEventListener("keydown", e => {
        if (e.key === "Escape") { e.preventDefault(); close(); }
        else if (e.key === "ArrowDown") { e.preventDefault(); if (shown.length) { sel = (sel + 1) % shown.length; mark(); } }
        else if (e.key === "ArrowUp") { e.preventDefault(); if (shown.length) { sel = (sel - 1 + shown.length) % shown.length; mark(); } }
        else if (e.key === "Enter") { e.preventDefault(); run(sel); }
        else if (e.key === "Tab") { e.preventDefault(); input.focus(); }
      });
    }
    root.setAttribute("dir", a.getAttribute("dir") || "rtl"); root.setAttribute("lang", a.getAttribute("lang") || "ar");
    opener = document.activeElement; input.value = ""; root.hidden = false; filter(); input.focus();
  }
  function close() { if (!root || root.hidden) return; root.hidden = true; if (opener && opener.focus) try { opener.focus(); } catch (e) {} }
  function run(i) { const c = shown[i]; if (!c) return; close(); c.run(); }
  document.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !(e.code === "KeyK" || String(e.key).toLowerCase() === "k")) return;
    const a = app(); if (!a || a.hidden) return;
    e.preventDefault(); if (root && !root.hidden) close(); else open();
  });
  const b = $("d-cmdk"); if (b) b.addEventListener("click", open);
})();

function flashDelta(el, from, to) {   // شارة صغيرة تظهر نسبة تغير الإجمالي (ارتفاع التكلفة أو انخفاضها)
  if (!(from > 0) || !(to >= 0)) return;
  const p = (to - from) / from * 100; if (Math.abs(p) < 0.05) return;
  const host = el.closest(".kpi, .d-tile"); if (!host) return;
  host.querySelectorAll(".delta").forEach(d => d.remove());
  const b = document.createElement("span"); b.className = "delta " + (p > 0 ? "up" : "down"); b.setAttribute("aria-hidden", "true");
  b.textContent = (p > 0 ? "▲ +" : "▼ −") + Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0) + "%";
  host.appendChild(b); setTimeout(() => b.remove(), 2100);
  host.classList.remove("flash"); void host.offsetWidth; host.classList.add("flash"); setTimeout(() => host.classList.remove("flash"), 900);
}
function countUp(el, from, to) {
  if (!el) return;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (from == null || reduce || from === to) { el._cu = null; el.textContent = fmt(to); return; }
  if (el.id === "k-total" || el.id === "d-total") flashDelta(el, from, to);
  const t0 = performance.now(), d = 450, tok = el._cu = {};   // الحركة الأحدث تلغي السابقة
  const step = now => { const p = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - p, 3);
    if (!el.isConnected || el._cu !== tok) return; el.textContent = fmt(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

function drawYears(R, k) {
  const box = $("d-line"), W = Math.max(280, box.clientWidth || 600), H = 230;
  const y0 = A.baseYear, years = Array.from({ length: 11 }, (_, i) => y0 + i);
  const vals = years.map(y => computeProject(Object.assign({}, inp, { year: y }), A).cols[k].total);
  const sel = Math.min(years.length - 1, Math.max(0, (Number(inp.year) || y0) - y0));
  $("d-year-sub").textContent = `التصعيد السنوي ${pct(A.esc)} من سنة الأساس ${y0}. اضغط على أي سنة لاعتمادها.`;
  const rtl = (document.querySelector(".app") || document.documentElement).getAttribute("dir") === "rtl";
  const pad = { s: 64, e: 18, t: 18, b: 28 }, iw = W - pad.s - pad.e, ih = H - pad.t - pad.b;
  const ticks = niceTicks(Math.max(...vals), 4), ymax = ticks[ticks.length - 1] || 1;
  const X = i => { const x = pad.s + iw * i / (years.length - 1); return rtl ? W - x : x; };
  const Y = v => pad.t + ih - ih * v / ymax;
  const sx = rtl ? W - pad.s + 8 : pad.s - 8, anchor = rtl ? "start" : "end";
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="direction:ltr" tabindex="0" role="img" aria-label="${esc(trD("أثر سنة التنفيذ"))}">`;
  ticks.forEach(v => { s += `<line class="grid" x1="${rtl ? 0 + pad.e : pad.s}" x2="${rtl ? W - pad.s : W - pad.e}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${sx}" y="${Y(v) + 4}" text-anchor="${anchor}">${esc(fmtC(v))}</text>`; });
  years.forEach((y, i) => { if (i % 2 === 0 || i === sel) s += `<text class="ax" x="${X(i)}" y="${H - 8}" text-anchor="middle">${y}</text>`; });
  const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
  s += `<path class="wash" d="M${X(0)},${Y(0)} L${pts.join(" L")} L${X(years.length - 1)},${Y(0)} Z"/>`;
  s += `<polyline class="ln" points="${pts.join(" ")}"/>`;
  s += `<line class="xh" id="d-xh" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" visibility="hidden"/>`;
  s += `<circle class="dot" id="d-hov" r="5" cx="-20" cy="-20" visibility="hidden"/>`;
  s += `<circle class="dot sel" r="6" cx="${X(sel)}" cy="${Y(vals[sel])}"/>`;
  const lx = X(sel), lanchor = (sel > years.length / 2) === rtl ? "start" : "end";
  s += `<text class="lbl" x="${lx + (lanchor === "start" ? 10 : -10)}" y="${Y(vals[sel]) - 10}" text-anchor="${lanchor}">${esc(fmtC(vals[sel]))}</text>`;
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="transparent" id="d-hit" style="cursor:pointer"/></svg>`;
  box.innerHTML = s;
  $("d-year-tv").innerHTML = `<thead><tr><th>سنة التنفيذ</th><th class="n">الإجمالي التقديري (ر.س)</th><th class="n">التصعيد</th></tr></thead><tbody>` +
    years.map((y, i) => `<tr class="${i === sel ? "cur" : ""}"><td>${y}</td><td class="n">${fmt(vals[i])}</td><td class="n">${pct(vals[0] > 0 ? vals[i] / vals[0] - 1 : 0)}</td></tr>`).join("") + "</tbody>";
  const svg = box.querySelector("svg"), hit = $("d-hit"), xh = $("d-xh"), hov = $("d-hov");
  let cur = sel;
  const show = (i, ev) => {
    cur = i; xh.setAttribute("x1", X(i)); xh.setAttribute("x2", X(i)); xh.setAttribute("visibility", "visible");
    hov.setAttribute("cx", X(i)); hov.setAttribute("cy", Y(vals[i])); hov.setAttribute("visibility", "visible");
    const r = svg.getBoundingClientRect();
    showTip({ h: String(years[i]), r: [[fmt(vals[i]) + " ر.س", "الإجمالي التقديري"], ["+" + pct(vals[0] > 0 ? vals[i] / vals[0] - 1 : 0), `عن سنة ${y0}`]] },
      ev ? ev.clientX : r.left + X(i) * r.width / W, ev ? ev.clientY : r.top + Y(vals[i]) * r.height / H);
  };
  const idx = ev => { const r = svg.getBoundingClientRect(); let x = (ev.clientX - r.left) * W / r.width; if (rtl) x = W - x;
    return Math.min(years.length - 1, Math.max(0, Math.round((x - pad.s) / iw * (years.length - 1)))); };
  hit.addEventListener("pointermove", ev => show(idx(ev), ev));
  hit.addEventListener("pointerleave", () => { xh.setAttribute("visibility", "hidden"); hov.setAttribute("visibility", "hidden"); hideTip(); });
  hit.addEventListener("click", ev => { inp.year = years[idx(ev)]; syncInputs(); changed(); });
  svg.addEventListener("focus", () => show(cur));
  svg.addEventListener("blur", () => { xh.setAttribute("visibility", "hidden"); hov.setAttribute("visibility", "hidden"); hideTip(); });
  svg.addEventListener("keydown", ev => {
    const fwd = rtl ? "ArrowLeft" : "ArrowRight", back = rtl ? "ArrowRight" : "ArrowLeft";
    if (ev.key === fwd || ev.key === back) { ev.preventDefault(); show(Math.min(years.length - 1, Math.max(0, cur + (ev.key === fwd ? 1 : -1)))); }
    else if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); inp.year = years[cur]; syncInputs(); changed(); setTimeout(() => { const s2 = $("d-line").querySelector("svg"); if (s2) s2.focus(); }, 0); }
  });
}

/* tooltip: one element, values first, labels via textContent */
const dTip = document.createElement("div"); dTip.className = "d-tip"; dTip.setAttribute("role", "tooltip"); dTip.hidden = true;
document.body.appendChild(dTip);
function showTip(d, x, y) {
  const kids = [];
  if (d.h) { const h = document.createElement("div"); h.className = "h"; h.textContent = trD(d.h); kids.push(h); }
  (d.r || []).forEach(([v, l, c]) => { const r = document.createElement("div"); r.className = "r";
    if (c) { const i = document.createElement("i"); i.style.background = c; r.appendChild(i); }
    const b = document.createElement("b"); b.textContent = trD(v); const s = document.createElement("span"); s.textContent = trD(l || "");
    r.append(b, s); kids.push(r); });
  dTip.replaceChildren(...kids); dTip.hidden = false;
  const w = dTip.offsetWidth, h = dTip.offsetHeight, vw = innerWidth, vh = innerHeight;
  let left = x + 14, top = y + 14;
  if (left + w > vw - 8) left = x - w - 14; if (left < 8) left = 8;
  if (top + h > vh - 8) top = y - h - 14; if (top < 8) top = 8;
  dTip.style.left = left + "px"; dTip.style.top = top + "px";
}
function hideTip() { dTip.hidden = true; }
(() => {
  const pd = $("p-dash"); if (!pd) return;
  const tipOf = el => { try { return JSON.parse(el.getAttribute("data-tip")); } catch (e) { return null; } };
  pd.addEventListener("pointermove", ev => {
    if (ev.target.closest && ev.target.closest("#d-line")) return;
    const seg = ev.target.closest && ev.target.closest(".d-stack .f > span");
    const el = ev.target.closest && ev.target.closest("[data-tip]");
    if (!el) { hideTip(); return; }
    const d = tipOf(el); if (!d) return;
    if (seg) {   // a stacked segment: lead with that component, keep the total
      const j = [...seg.parentElement.children].indexOf(seg), r = d.r.slice(0, -1)[j];
      if (r) { showTip({ h: d.h, r: [r, d.r[d.r.length - 1]] }, ev.clientX, ev.clientY); return; }
    }
    showTip(d, ev.clientX, ev.clientY);
  });
  pd.addEventListener("pointerleave", hideTip);
  pd.addEventListener("focusin", ev => { const el = ev.target.closest("[data-tip]"); if (el) { const r = el.getBoundingClientRect(), d = tipOf(el); if (d) showTip(d, r.left + r.width / 2, r.bottom - 6); } });
  pd.addEventListener("focusout", hideTip);
  const act = el => {
    const [kind, v] = el.dataset.act.split(":"), n = +v;
    if (kind === "country") { if (n !== inp.country) setCountry(n); return; }
    if (kind === "pkg") { const wasBuild = A.packages[inp.pkg] && A.packages[inp.pkg].w; inp.pkg = n; if (wasBuild && !A.packages[n].w) inp.scope = 0; }
    else inp[kind] = n;
    syncInputs(); changed();
  };
  pd.addEventListener("click", ev => { const el = ev.target.closest && ev.target.closest("[data-act]"); if (el) act(el); });
  pd.addEventListener("keydown", ev => { if (ev.key !== "Enter" && ev.key !== " ") return; const el = ev.target.closest && ev.target.closest("[data-act]");
    if (el) { ev.preventDefault(); const a = el.dataset.act; act(el); setTimeout(() => { const n = pd.querySelector(`[data-act="${a}"]`); if (n) n.focus(); }, 0); } });
  const num = (id, key, lo, hi) => $(id).addEventListener("input", e => { if (e.target.value === "") return; if (!limCheck(e.target, lo, typeof hi === "function" ? hi() : hi)) return; inp[key] = +e.target.value; syncInputs(); changed(); });
  num("d-units", "units", 0, unitsMax); num("d-year", "year", LIM.yearLo, LIM.yearHi);
  $("d-country").addEventListener("change", e => setCountry(+e.target.value));
  $("d-type").addEventListener("change", e => { const s = $("in-type"); s.value = e.target.value; s.dispatchEvent(new Event("change")); syncInputs(); });
  $("d-pkg").addEventListener("change", e => { const wasBuild = A.packages[inp.pkg] && A.packages[inp.pkg].w; inp.pkg = +e.target.value; if (wasBuild && !A.packages[inp.pkg].w) inp.scope = 0; syncInputs(); changed(); });
  $("d-level").addEventListener("change", e => { inp.level = +e.target.value; syncInputs(); changed(); });
  $("d-loc").addEventListener("change", e => { inp.loc = +e.target.value; syncInputs(); changed(); });
  $("d-to-calc").addEventListener("click", () => showTab("calc"));
  // يعيد الرسم عند تغير العرض فعلا فقط (فرق صغير مثل ظهور شريط التمرير لا يقطع حركة الأعمدة)
  if (window.ResizeObserver) new ResizeObserver(() => { const w = pd.clientWidth; if (w && Math.abs(w - dashRenderedW) > 24) renderDash(); }).observe(pd);
})();

$("btn-dash").addEventListener("click", () => showTab("dash"));

/* ---------------- copy summary ---------------- */
function summaryText() {
  const R = lastR, k = inp.scope, c = R.cols[k];
  const lines = [
    "تقدير تكلفة منشأة صحية، " + R.C.full,
    $("sum-desc").textContent,
    `الإجمالي التقديري: ${fmt(c.total)} ر.س`,
    `سعر الوحدة (${R.t.unit}): ${fmt(c.perUnit)} ر.س`,
    `ما يعادل: ${fmt(c.usd)} دولار أمريكي` + (R.C.cur && R.C.fx > 0 ? `، ${fmt(c.local)} ${R.C.cur}` : ""),
    `المدى المتوقع (${rangeOf(R)[2]}): ${fmt(c.total * rangeOf(R)[0])} إلى ${fmt(c.total * rangeOf(R)[1])} ر.س`,
    "",
    `المقارنة بنفس نطاق العمل (${R.pk.name}):`,
    ...R.cols.slice(0, scopeNames(R.pk).length).map((cl, i) => `- ${scopeNames(R.pk)[i]}: ${fmt(cl.total)} ر.س (${fmt(cl.perUnit)} ر.س لكل ${R.t.unit})`),
    "",
    `${clsTxt(R)} وفق تصنيف AACE.`
  ];
  const O = R.ops && R.ops.on ? R.ops : null;
  if (O) {
    const ol = [`تشغيل المستشفى: ${opsName(O)} لمدة ${yrsTxt(O.years)}`, `تكلفة التشغيل السنوية: ${fmt(O.cur.annual)} ر.س (${fmt(O.cur.perBed)} ر.س للسرير)`, `تكلفة التشغيل لكامل المدة: ${fmt(O.cur.total)} ر.س`]
      .concat(O.adj ? [`تعديل تكلفة التشغيل: ${adjTxt(O.adj)}` + (O.why ? `، ${O.why}` : "")] : []);
    if (O.only) return ["تقدير تكلفة تشغيل مستشفى، " + R.C.full, $("sum-desc").textContent, ...ol, "", lines[lines.length - 1]].join("\n");
    lines[2] = `إجمالي الإنشاء والتجهيز: ${fmt(c.total)} ر.س`;
    lines.splice(lines.length - 1, 0, ...ol, `الإجمالي شامل التشغيل: ${fmt(c.grand)} ر.س`, "");
  }
  return lines.join("\n");
}
$("btn-copy").addEventListener("click", () => {
  const text = (window.__trText || (x => x))(summaryText());
  const fb = $("copy-fallback");
  const fallback = () => { fb.hidden = false; fb.value = text; fb.focus(); fb.select(); $("copy-status").textContent = "حدد النص وانسخه يدويا"; };
  try {
    navigator.clipboard.writeText(text).then(() => { fb.hidden = true; $("copy-status").textContent = "تم نسخ الملخص"; }, fallback);
  } catch (e) { fallback(); }
});

/* ---------------- reference & breakdown ---------------- */
const GEN = () => A.types.findIndex(t => t.en === "General Hospital");
function renderRef() {
  const C = curC();
  $("ref-country").textContent = C.full;
  let h = `<thead><tr><th rowspan="2">م</th><th rowspan="2">نوع المنشأة</th><th rowspan="2">الوحدة</th><th rowspan="2">السعة النموذجية</th><th rowspan="2" class="n">م²/وحدة</th>
    <th colspan="3" style="text-align:center">بناء جديد، سعر الوحدة (ر.س)</th><th colspan="3" style="text-align:center">إعادة تأهيل، المستوى المتوسط (ر.س)</th></tr>
    <tr class="sub"><th class="n">أدنى</th><th class="n">متوسط</th><th class="n">أعلى</th><th class="n">خفيف</th><th class="n">متوسط</th><th class="n">شامل</th></tr></thead><tbody>`;
  let no = 0;
  CATS.forEach((c, ci) => {
    h += `<tr class="cat"><td colspan="11">${esc(c)}</td></tr>`;
    A.types.forEach((t, i) => {
      if (t.cat !== ci) return;
      const v = [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1], [3, 1]].map(([kk, j]) => roundRef(t, unitPrice(t, kk, j, A, C).total));
      h += `<tr class="row" data-type="${i}" tabindex="0" title="فتح في الحاسبة"><td>${++no}</td><td>${esc(t.ar)}<span class="en">${esc(t.en)}</span></td><td>${esc(t.unit)}</td><td>${esc(t.cap)}</td><td class="n">${fmt(t.gfa * C.area)}</td>` +
        v.map((x, j) => `<td class="n ${j === 1 ? "ref-mid" : ""}">${fmt(x)}</td>`).join("") + `</tr>`;
    });
  });
  $("ref").innerHTML = h + "</tbody>";
  document.querySelectorAll("#ref tr.row").forEach(tr => {
    const open = () => { inp.type = +tr.dataset.type; inp.pkg = 2; syncInputs(); changed(); showTab("calc"); window.scrollTo({ top: 0 }); };
    tr.addEventListener("click", open);
    tr.addEventListener("keydown", e => { if (e.key === "Enter") open(); });
  });
  const teach = A.types.findIndex(t => t.en === "University / Teaching Hospital");
  const mt = $("m-teach"); if (mt) mt.textContent = teach >= 0 ? fmt(round3(unitPrice(A.types[teach], 0, 2, A, A.countries[0]).total)) : "-";
  fillMethValues();
  renderCountries();
}
function fillMethValues() {
  const els = document.querySelectorAll("[data-mv]");
  if (!els.length) return;
  const Y = A.countries[0], pc = v => Math.round(v * 100) + "%", f2 = v => (+v).toFixed(2);
  const labs = A.types.filter(t => t.eqByArea);
  const l1 = labs[0], l2 = labs[1] || labs[0];
  const all = t => t ? fmt(Math.round(unitPrice(t, 0, 1, A, Y).total / t.gfa / 100) * 100) : "-";
  const V = {
    ext: pc(A.ext), ffe: pc(A.ffe), rate: fmt(Y.rates[1]), rateUsd: fmt(Y.rates[1] / A.fx),
    r1: pc(A.scope.bld[1]), r2: pc(A.scope.bld[2]), r3: pc(A.scope.bld[3]),
    lab1Area: l1 ? fmt(l1.gfa) : "-", lab2Area: l2 ? fmt(l2.gfa) : "-",
    lab1Cf: l1 ? f2(l1.cf) : "-", lab2Cf: l2 ? f2(l2.cf) : "-",
    lab1Eq: l1 ? fmt(l1.eq / l1.gfa) : "-", lab2Eq: l2 ? fmt(l2.eq / l2.gfa) : "-",
    lab1All: all(l1), lab2All: all(l2), nTypes: A.types.length
  };
  const rc = A.types.find(t => t.en === "Rehabilitation Centre for Children with Disabilities");
  if (rc) Object.assign(V, { rcArea: fmt(rc.gfa), rcCf: f2(rc.cf), rcEq: fmt(rc.eq / rc.gfa), rcFfe: fmt((rc.ffe != null ? rc.ffe : A.ffe) * Y.rates[1] * rc.cf), rcAll: all(rc) });
  els.forEach(e => { const v = V[e.dataset.mv]; if (v !== undefined) e.textContent = v; });
}
function renderCountries() {
  const g = A.types[GEN()];
  if (!g) return;
  const cur = inp.country;
  let h = `<thead><tr><th>الدولة</th><th class="n">سعر البناء ر.س/م² (متوسط)</th><th class="n">م²/سرير</th><th class="n">سعر السرير (ر.س)</th><th class="n">ما يعادل بالدولار</th><th>بالعملة المحلية</th><th>درجة الثقة</th></tr></thead><tbody>`;
  A.countries.forEach((c, i) => {
    const u = round3(unitPrice(g, 0, 1, A, c).total);
    h += `<tr class="row ${i === cur ? "cur" : ""}" data-country="${i}" tabindex="0" title="اعتماد ${esc(c.name)}"><td><b>${esc(c.name)}</b></td><td class="n">${fmt(c.rates[1])}</td><td class="n">${fmt(g.gfa * c.area)}</td>` +
      `<td class="n ${i === cur ? "ref-mid" : ""}">${fmt(u)}</td><td class="n">${fmt(u / A.fx)}</td><td>${c.cur && c.fx > 0 ? `<span class="num">${fmt(u * c.fx)}</span> ${esc(c.cur)}` : "-"}</td><td class="hint">${esc(c.conf)}</td></tr>`;
  });
  $("cmp-countries").innerHTML = h + "</tbody>";
  document.querySelectorAll("#cmp-countries tr.row").forEach(tr => {
    const pick = () => setCountry(+tr.dataset.country);
    tr.addEventListener("click", pick);
    tr.addEventListener("keydown", e => { if (e.key === "Enter") pick(); });
  });
  const mc = $("meth-countries");
  if (mc) {
    mc.innerHTML = `<thead><tr><th>الدولة</th><th class="n">سعر البناء ر.س/م² (أدنى / متوسط / أعلى)</th><th class="n">معامل المساحات</th><th class="n">معامل الأجهزة</th><th class="n">معاملات المواقع</th><th>أساس التقدير</th><th>الثقة</th></tr></thead><tbody>` +
      A.countries.map(c => `<tr><td><b>${esc(c.name)}</b></td><td class="n">${c.rates.map(fmt).join(" / ")}</td><td class="n">${c.area.toFixed(2)}</td><td class="n">${c.eq.toFixed(2)}</td><td class="n">${c.locations.map(l => l.f.toFixed(2)).join(" / ")}</td><td class="hint">${esc(c.basis)}</td><td class="hint">${esc(c.conf)}</td></tr>`).join("") + "</tbody>";
  }
  const bed = id => { const c = A.countries.find(x => x.id === id); return c ? fmt(round3(unitPrice(g, 0, 1, A, c).total)) : "-"; };
  if ($("m-sa-bed")) $("m-sa-bed").textContent = bed("SA");
  if ($("m-eg-bed")) $("m-eg-bed").textContent = bed("EG");
}
function renderBrk() {
  const C = curC();
  $("brk-country").textContent = C.full;
  let h = `<thead><tr><th>م</th><th>نوع المنشأة</th><th>الوحدة</th><th class="n">م²/وحدة</th><th class="n">أعمال المبنى</th><th class="n">أعمال الموقع</th><th class="n">الأجهزة الطبية</th><th class="n">التأثيث وتقنية المعلومات</th><th class="n">التصميم والإشراف</th><th class="n">الاحتياطي</th><th class="n">إجمالي سعر الوحدة</th><th class="n">نسبة الأجهزة</th><th class="n">ر.س / م²</th></tr></thead><tbody>`;
  typeOrder().forEach((i, pos) => {
    const t = A.types[i], u = unitPrice(t, 0, 1, A, C), g = t.gfa * C.area;
    h += `<tr><td>${pos + 1}</td><td>${esc(t.ar)}</td><td>${esc(t.unit)}</td><td class="n">${fmt(g)}</td><td class="n">${fmt(u.b)}</td><td class="n">${fmt(u.x)}</td><td class="n">${fmt(u.e)}</td><td class="n">${fmt(u.ff)}</td><td class="n">${fmt(u.s)}</td><td class="n">${fmt(u.c)}</td><td class="n ref-mid" style="background:var(--hi-soft);font-weight:700">${fmt(u.total)}</td><td class="n">${pct(u.e / u.total)}</td><td class="n">${g > 0 ? fmt(u.total / g) : "-"}</td></tr>`;
  });
  $("brk").innerHTML = h + "</tbody>";
}

/* ---------------- assumptions editor ---------------- */
function getPath(o, p) { return p.split(".").reduce((a, k) => a[k], o); }
function setPath(o, p, v) { const ks = p.split("."); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }

function numInput(path, opts = {}) {
  const v = getPath(A, path);
  const shown = opts.pct ? +(v * 100).toFixed(2) : v;
  const id = "as-" + path.replace(/\./g, "-");
  const inputHtml = `<input type="number" id="${id}" data-path="${path}" data-pct="${opts.pct ? 1 : 0}" value="${shown}" step="${opts.step || "any"}" min="0" aria-label="${esc(opts.label || path)}">`;
  return opts.pct ? `<span class="pct-wrap">${inputHtml}<span>%</span></span>` : inputHtml;
}
function renderAssumptions() {
  const S = A.scope;
  const scopeRows = [["أعمال المبنى (% من تكلفة المبنى الجديد)", "bld"], ["أعمال الموقع الخارجية", "ext"], ["الأجهزة الطبية", "eq"], ["التأثيث وتقنية المعلومات", "ffe"], ["التصميم والإشراف (% من الأعمال)", "soft"], ["الاحتياطي", "cont"]];
  let h = "";
  h += `<div class="card as-sec"><h2>افتراضات عامة</h2><div class="tablewrap"><table><tbody>
    <tr><td>سعر صرف الدولار (ر.س / دولار)</td><td>${numInput("fx", { step: 0.01, label: "سعر الصرف" })}</td></tr>
    <tr><td>أعمال الموقع والبنية التحتية (% من تكلفة المبنى)</td><td>${numInput("ext", { pct: 1, label: "أعمال الموقع" })}</td></tr>
    <tr><td>التأثيث وتقنية المعلومات (% من تكلفة المبنى)<span class="en" style="direction:rtl">أسرة المرضى الكهربائية والنقالات ضمن الأجهزة الطبية</span></td><td>${numInput("ffe", { pct: 1, label: "التأثيث" })}</td></tr>
    <tr><td>نسبة التصعيد السنوي</td><td>${numInput("esc", { pct: 1, label: "التصعيد" })}</td></tr>
    <tr><td>سنة أساس الأسعار</td><td>${numInput("baseYear", { step: 1, label: "سنة الأساس" })}</td></tr>
  </tbody></table></div></div>`;
  const ci = A.countries.indexOf(curC()), C = A.countries[ci];
  h += `<div class="card as-sec"><h2>معاملات الدولة، ${esc(C.full)}</h2><div class="tablewrap"><table><tbody>
    <tr><td>معامل المساحات (نسبة إلى المعايير المعتمدة لليمن)</td><td>${numInput(`countries.${ci}.area`, { step: 0.05, label: "معامل المساحات" })}</td></tr>
    <tr><td>معامل الأجهزة الطبية (فرق السعر وكثافة التجهيز)</td><td>${numInput(`countries.${ci}.eq`, { step: 0.05, label: "معامل الأجهزة للدولة" })}</td></tr>` +
    (C.cur ? `<tr><td>سعر الصرف (${esc(C.cur)} لكل ريال سعودي)</td><td>${numInput(`countries.${ci}.fx`, { step: 0.0001, label: "سعر الصرف" })}</td></tr>` : "") +
    `</tbody></table></div><p class="hint" style="margin-top:8px">${esc(C.basis)} درجة الثقة: ${esc(C.conf)}. لتعديل دولة أخرى اخترها من الحاسبة.</p></div>`;
  h += `<div class="card as-sec"><h2>مستويات التسعير، ${esc(C.name)}</h2><div class="tablewrap"><table><thead><tr><th>المستوى</th><th>سعر البناء (ر.س / م²)</th><th>معامل الأجهزة الطبية</th><th>الوصف</th></tr></thead><tbody>` +
    A.levels.map((l, i) => `<tr><td><b>${esc(l.name)}</b></td><td>${numInput(`countries.${ci}.rates.${i}`, { step: 50, label: "سعر البناء " + l.name })}</td><td>${numInput(`levels.${i}.eq`, { step: 0.05, label: "معامل الأجهزة " + l.name })}</td><td class="hint">${esc(l.desc)}</td></tr>`).join("") +
    `</tbody></table></div></div>`;
  h += `<div class="card as-sec"><h2>معاملات نطاق العمل (بناء جديد / إعادة تأهيل)</h2><div class="tablewrap"><table><thead><tr><th>البند</th>${A.scopes.map(s => `<th>${esc(s)}</th>`).join("")}</tr></thead><tbody>` +
    scopeRows.map(([lab, key]) => `<tr><td>${esc(lab)}</td>${S[key].map((v, k) => `<td>${numInput(`scope.${key}.${k}`, { pct: 1, label: lab + " " + A.scopes[k] })}</td>`).join("")}</tr>`).join("") +
    `</tbody></table></div><p class="hint" style="margin-top:8px">الاحتياطي الأعلى في التأهيل يطبق على الأعمال الإنشائية فقط، وتأخذ الأجهزة والأثاث نسبة البناء الجديد.</p></div>`;
  h += `<div class="card as-sec"><h2>معاملات الموقع، ${esc(C.name)}</h2><div class="tablewrap"><table><thead><tr><th>الموقع</th><th>المعامل</th><th>أمثلة</th></tr></thead><tbody>` +
    C.locations.map((l, i) => `<tr><td>${esc(l.name)}</td><td>${numInput(`countries.${ci}.locations.${i}.f`, { step: 0.05, label: "معامل " + l.name })}</td><td class="hint">${esc(l.ex)}${l.comp ? `<br>${esc(l.comp)}` : ""}</td></tr>`).join("") +
    `</tbody></table></div></div>`;
  h += `<div class="card as-sec"><h2>الأجهزة الكبرى الإضافية</h2><div class="tablewrap"><table><thead><tr><th>البند</th><th>سعر الوحدة (ر.س)</th></tr></thead><tbody>` +
    A.addons.map((a, i) => `<tr><td>${esc(a.name)}<span class="en">${esc(a.en)}</span></td><td>${numInput(`addons.${i}.price`, { step: 100000, label: a.name })}</td></tr>`).join("") +
    `</tbody></table></div></div>`;
  h += `<div class="card as-sec"><h2>نطاق العمل، البنود المشمولة</h2><div class="tablewrap"><table><thead><tr><th>نطاق العمل</th><th>الأعمال الإنشائية</th><th>الأجهزة الطبية</th><th>التأثيث وتقنية المعلومات</th></tr></thead><tbody>` +
    A.packages.map((p, i) => `<tr><td>${esc(p.name)}</td>` + ["w", "e", "f"].map(f =>
      `<td><input type="checkbox" id="as-pk-${i}-${f}" data-pk="${i}" data-f="${f}" ${p[f] ? "checked" : ""} aria-label="${esc(p.name)}"></td>`).join("") + `</tr>`).join("") +
    `</tbody></table></div></div>`;
  h += `<div class="card as-sec"><h2>معايير المنشآت</h2><div class="tablewrap"><table><thead><tr><th>م</th><th>نوع المنشأة</th><th>الوحدة</th><th>المساحة لكل وحدة (م²)، المعيار الأساسي</th><th>معامل نوع المنشأة</th><th>الأجهزة الطبية لكل وحدة (ر.س)، المعيار الأساسي</th></tr></thead><tbody>` +
    typeOrder().map((i, pos) => { const t = A.types[i]; return `<tr><td>${pos + 1}</td><td>${esc(t.ar)}</td><td>${esc(t.unit)}</td><td>${numInput(`types.${i}.gfa`, { step: 5, label: "المساحة " + t.ar })}</td><td>${numInput(`types.${i}.cf`, { step: 0.05, label: "معامل نوع المنشأة " + t.ar })}</td><td>${numInput(`types.${i}.eq`, { step: 10000, label: "الأجهزة " + t.ar })}</td></tr>`; }).join("") +
    `</tbody></table></div></div>`;
  const OS = opsSrc(A, curC());
  if (OS && Array.isArray(OS.items)) { const its = OS.items, T = its.reduce((s2, it) => s2 + it.u, 0) || 1, hs = its.some(it => it.g === "clin");
    h += `<div class="card as-sec"><h2>تكلفة تشغيل المستشفيات، ${esc(curC().name)}</h2><div class="tablewrap"><table><thead><tr><th>البند</th><th class="n">التشغيل الكامل للسرير شهريا (ر.س)</th><th class="n">الوضع الحالي</th><th class="n">متوسط</th><th class="n">كامل</th></tr></thead><tbody>` +
      its.map(it => `<tr><td>${esc(it.ar)}${hs ? ` <span class="hint">${it.g === "clin" ? "تشغيل طبي" : "خدمات مساندة"}</span>` : ""}</td><td class="n">${fmt(it.u)}</td>${it.f.map(v => `<td class="n">${pct(v)}</td>`).join("")}</tr>`).join("") +
      `<tr class="total"><td>الإجمالي</td><td class="n">${fmt(T)}</td>${[0, 1, 2].map(j => `<td class="n">${pct(its.reduce((s2, it) => s2 + it.u * it.f[j], 0) / T)}</td>`).join("")}</tr>` +
      `</tbody></table></div><p class="hint" style="margin-top:8px">${OS.note ? esc(OS.note) : "مبنية على تكلفة تشغيل فعلية لمستشفى مرجعي يعمل بتشغيل كامل. نسب المستوى المتوسط مأخوذة من تسعير تعاقدي لنصف حجم المراجعين، ونسب الوضع الحالي تقديرية. تحسب التكلفة بعدد الأسرة، ويعالج اختلاف المستشفى بنسبة تعديل التكلفة في الحاسبة."}</p></div>`; }
  $("as-grid").innerHTML = h;
  $("as-grid").querySelectorAll("input[type=number]").forEach(el => el.addEventListener("input", () => {
    if (el.value === "") return;
    const pctF = el.dataset.pct === "1", yr = /(^|\.)baseYear$/.test(el.dataset.path);
    if (!limCheck(el, yr ? LIM.yearLo : 0, yr ? LIM.yearHi : pctF ? LIM.pctHi : LIM.big)) return;
    const v = pctF ? +el.value / 100 : +el.value;
    setPath(A, el.dataset.path, v); (A.ed = A.ed || {})[el.dataset.path] = v; assumptionsChanged();
  }));
  $("as-grid").querySelectorAll("input[type=checkbox]").forEach(el => el.addEventListener("change", () => {
    A.packages[+el.dataset.pk][el.dataset.f] = el.checked ? 1 : 0; (A.ed = A.ed || {})[`packages.${+el.dataset.pk}.${el.dataset.f}`] = el.checked ? 1 : 0; assumptionsChanged();
  }));
  updateAsState();
}
function updateAsState() {
  const same = !A.ed || !Object.keys(A.ed).length;
  $("as-state").textContent = same ? "القيم الافتراضية" : "تم تعديل القيم الافتراضية";
}
function assumptionsChanged() { saveA(); fillLoc(); $("in-loc").value = inp.loc; renderCalc(); renderRef(); renderBrk(); updateAsState(); }
$("btn-reset-as").addEventListener("click", () => { $("reset-confirm").hidden = false; $("btn-reset-as").hidden = true; });
$("btn-reset-no").addEventListener("click", () => { $("reset-confirm").hidden = true; $("btn-reset-as").hidden = false; });
$("btn-reset-yes").addEventListener("click", () => {
  A = clone(DEFAULTS); saveA(); fillLoc(); $("in-loc").value = inp.loc;
  $("reset-confirm").hidden = true; $("btn-reset-as").hidden = false;
  renderAssumptions(); renderCalc(); renderRef(); renderBrk();
});

function todayISO() {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/* ---- Excel export ---- */
function sheetBuilder(name, cols) {
  const sh = { name, rtl: true, landscape: true, cols, rows: [], merges: [] };
  const lastCol = String.fromCharCode(64 + cols.length);
  sh.add = (cells, h) => { sh.rows.push(h ? { h, c: cells } : { c: cells }); return sh.rows.length; };
  sh.blank = () => sh.add([]);
  sh.full = (text, style, h) => {
    const r = sh.add([[text, style]].concat(Array(cols.length - 1).fill([null, style])), h);
    sh.merges.push(`A${r}:${lastCol}${r}`); return r;
  };
  sh.kv = (label, value, ls, vs, h) => {
    const r = sh.add([[label, ls], [value, vs]].concat(Array(cols.length - 2).fill([null, vs])), h);
    sh.merges.push(`B${r}:${lastCol}${r}`); return r;
  };
  return sh;
}
// programme identity on a sheet: the banner picture over a teal title row (the row alone shows if the art is not ready),
// and the symbols strip with the programme name at the end
const xlPx = sh => sh.cols.reduce((a, w) => a + Math.round(w * 7 + 5), 0);
function xlBrand(sh, title, sub) {
  const en = bqEN(), W = xlPx(sh), H = Math.round(W * BNH / BNW);
  const b = ART.ok ? ART.banner(title, sub, BNW, BNH, en) : null;
  const r = sh.full(title, b ? "banner_u" : "banner", Math.round(H * 0.75));
  if (b) (sh.pics = sh.pics || []).push({ u8: b, row: r - 1, col: 0, cx: W * 9525, cy: H * 9525 });
  return r;
}
function xlFoot(sh) {
  const W = xlPx(sh), H = Math.round(W * 120 / 1740), st = ART.ok ? ART.strip(1740, 120) : null;
  sh.blank();
  if (st) { const r = sh.add([[null, "default"]], Math.round(H * 0.75)); (sh.pics = sh.pics || []).push({ u8: st, row: r - 1, col: 0, cx: W * 9525, cy: H * 9525 }); }
  sh.full("البرنامج السعودي لتنمية وإعمار اليمن، The Saudi Development and Reconstruction Program for Yemen", "org", 20);
}
function buildReport() {
  const R = computeProject(inp, A), k = inp.scope, unit = R.t.unit, c = R.cols[k], date = todayISO();
  const yes = v => (v ? "نعم" : "لا");

  // ---- sheet 1: the estimate
  const s1 = sheetBuilder("التقدير", [46, 21, 21, 21, 21]);
  const C = R.C;
  s1.full("تقدير تكلفة منشأة صحية، " + C.full, "title", 28);
  s1.full(`تاريخ التقدير: ${date}، المبالغ بالريال السعودي، أسعار سنة الأساس ${A.baseYear}، ${clsTxt(R)}${R.wk ? " بجدول كميات تفصيلي" : ""} بمدى ${rangeOf(R)[2]}`, "subtitle", 30);
  s1.blank();
  s1.full("أولا: بيانات المشروع", "section", 22);
  s1.kv("الدولة", `${C.full}، درجة ثقة التقدير: ${C.conf}`, "lbl_b", "txt");
  s1.kv("نوع المشروع", `${R.t.ar}، ${R.t.en}`, "lbl_b", "txt");
  s1.kv(`عدد الوحدات (${unit})`, R.n, "lbl_b", "num");
  s1.kv("نطاق العمل", R.pk.name, "lbl_b", "txt");
  s1.kv("البنود المشمولة", `الأعمال الإنشائية: ${yes(R.pk.w)}، الأجهزة الطبية: ${yes(R.pk.e)}، التأثيث وتقنية المعلومات: ${yes(R.pk.f)}`, "lbl_b", "txt");
  s1.kv("نوع التنفيذ", scopeNames(R.pk)[k], "lbl_b", "txt");
  s1.kv("مستوى التسعير", `${R.lvl.name}، ${R.lvl.desc}`, "lbl_b", "txt", 30);
  s1.kv("موقع المشروع", `${R.loc.name} (${R.loc.ex})، معامل الموقع ${R.loc.f.toFixed(2)}`, "lbl_b", "txt");
  s1.kv(Number(inp.area) > 0 ? "المساحة الفعلية للمبنى (م²)" : "المساحة القياسية المعتمدة (م²)", R.area, "lbl_b", "num");
  s1.kv("سنة التنفيذ المتوقعة", Number(inp.year) || A.baseYear, "lbl_b", "int");
  const adds = A.addons.map((a, i) => (Number(inp.addons[i]) > 0 ? `${a.name} × ${inp.addons[i]}` : null)).filter(Boolean);
  s1.kv("أجهزة كبرى إضافية", adds.length ? adds.join("، ") + (R.pk.e ? "" : " (غير محتسبة لأن نطاق العمل لا يشمل التجهيز الطبي)") : "لا يوجد", "lbl_b", "txt");
  s1.blank();
  s1.full("ثانيا: الخيار المعتمد", "section", 22);
  const O = R.ops && R.ops.on ? R.ops : null;
  if (!(O && O.only)) {
  s1.kv(O ? "إجمالي الإنشاء والتجهيز (ر.س)" : "الإجمالي التقديري (ر.س)", c.total, "kpi_lbl", "kpi", 24);
  s1.kv(`سعر الوحدة لكل ${unit} (ر.س)`, c.perUnit, "kpi_lbl", "kpi", 24);
  s1.kv("ما يعادل بالدولار الأمريكي", c.usd, "kpi_lbl", "kpi", 24);
  if (C.cur && C.fx > 0) s1.kv(`ما يعادل بالعملة المحلية (${C.cur})`, c.local, "kpi_lbl", "kpi", 24);
  s1.kv(`المدى المتوقع للتقدير (${rangeOf(R)[2]})`, `من ${fmt(c.total * rangeOf(R)[0])} إلى ${fmt(c.total * rangeOf(R)[1])} ر.س`, "kpi_lbl", "kpi_txt", 24);
  }
  if (O) {
    s1.kv("تشغيل المستشفى", `${opsName(O)} لمدة ${yrsTxt(O.years)}` + (O.adj ? `، تعديل التكلفة ${adjTxt(O.adj)}` + (O.why ? `: ${O.why}` : "") : ""), "kpi_lbl", "kpi_txt", 24);
    s1.kv("تكلفة التشغيل السنوية (ر.س)", O.cur.annual, "kpi_lbl", "kpi", 24);
    s1.kv(`تكلفة التشغيل لمدة ${yrsTxt(O.years)} (ر.س)`, O.cur.total, "kpi_lbl", "kpi", 24);
    if (!O.only) s1.kv("الإجمالي شامل التشغيل (ر.س)", c.grand, "kpi_lbl", "kpi", 24);
  }
  s1.blank();
  if (!(O && O.only)) {
  s1.full(`ثالثا: ${R.pk.w ? "البناء الجديد وإعادة التأهيل" : "مستويات الفرش والتجهيز"} بنفس نطاق العمل (${R.pk.name})`, "section", 22);
  s1.add([["البند", "hdr"]].concat(scopeNames(R.pk).map((sc, i) => [sc, i === k ? "hdr_sel" : "hdr"])), 30);
  ROWS.forEach(([lab, key, cls]) => {
    if (!R.pk.w && (key === "b" || key === "x" || key === "s")) return;
    const label = key === "perUnit" ? `سعر الوحدة لكل ${unit} (ر.س)` : (key === "ratio" && !R.pk.w ? "النسبة من الفرش والتجهيز الكامل" : lab);
    const ls = cls === "total" ? "lbl_tot" : (cls === "subtotal" ? "lbl_b" : "lbl");
    const vs = i => {
      const sel = i === k;
      if (cls === "pct") return sel ? "pct_sel" : "pct";
      if (cls === "total") return sel ? "num_tot_sel" : "num_tot";
      if (cls === "subtotal") return sel ? "num_sel_b" : "num_b";
      return sel ? "num_sel" : "num";
    };
    s1.add([[label, ls]].concat(R.cols.slice(0, scopeNames(R.pk).length).map((cl, i) => [cl[key], vs(i)])));
  });
  }
  s1.blank();
  s1.full("رابعا: المعايير المستخدمة في الحساب", "section", 22);
  [
    ["وحدة التسعير", unit, "txt"],
    ["المساحة القياسية لكل وحدة (م²)", R.gfaC, "num"],
    ["المساحة المعتمدة في الحساب (م²)", R.area, "num"],
    ["معامل نوع المنشأة", R.t.cf, "dec2"],
    ["سعر البناء (ر.س / م²)", R.rate, "num"],
    ["معامل الأجهزة الطبية (المستوى)", R.lvl.eq, "dec2"],
    ["معامل الأجهزة الطبية (الدولة)", C.eq, "dec2"],
    ["معامل المساحات (الدولة)", C.area, "dec2"],
    R.bq ? ["تكلفة التجهيز من جدول الكميات (ر.س)", Math.round(R.bq.e + R.bq.f), "num"] : ["الأجهزة الطبية القياسية لكل وحدة (ر.س)", R.t.eq, "num"],
    ["معامل الموقع", R.loc.f, "dec2"],
    ["معامل التصعيد", R.escF, "dec3"],
    ...(R.IX && R.IX.on ? [["مؤشر تكاليف البناء (من سنة الأساس)", R.IX.cci, "dec3"], ["مؤشر أسعار الأجهزة الطبية (من سنة الأساس)", R.IX.med, "dec3"]] : []),
    ["تكلفة المبنى الجديد المرجعية (ر.س)", R.Bn, "num"],
    ["قيمة الأجهزة الكبرى الإضافية (ر.س)", R.addTotal, "num"]
  ].forEach(([l, v, st]) => s1.kv(l, v, "lbl", st));
  s1.blank();
  s1.full("أعد هذا التقدير ببرنامج Healthcare Cost Estimator. الأسعار استرشادية لمرحلة دراسة الاحتياج والجدوى، ولا تشمل قيمة الأرض وتكاليف التشغيل، ولا تغني عن التقدير التفصيلي بجداول الكميات بعد اكتمال التصميم.", "note", 34);

  // ---- sheet 2: reference table with the current assumptions
  const s2 = sheetBuilder("جدول سعر السرير", [5, 40, 11, 24, 11, 14, 15, 14, 13, 13, 13]);
  s2.full("جدول استرشادي لتكلفة السرير للمنشآت الصحية، " + C.full, "title", 28);
  s2.full(`سعر الوحدة بالريال السعودي، نطاق متكامل (إنشاء وتجهيز وتأثيث)، المدن الرئيسية، وفق الافتراضات الحالية في البرنامج بتاريخ ${date}`, "subtitle", 30);
  s2.blank();
  const h1 = s2.add([["م", "hdr"], ["نوع المنشأة", "hdr"], ["الوحدة", "hdr"], ["السعة النموذجية", "hdr"], ["م²/وحدة", "hdr"],
    ["بناء جديد، سعر الوحدة (ر.س)", "hdr"], [null, "hdr"], [null, "hdr"],
    ["إعادة تأهيل، المستوى المتوسط (ر.س)", "hdr"], [null, "hdr"], [null, "hdr"]], 28);
  const h2 = s2.add([[null, "hdr"], [null, "hdr"], [null, "hdr"], [null, "hdr"], [null, "hdr"],
    ["أدنى", "hdr2"], ["متوسط", "hdr2"], ["أعلى", "hdr2"], ["خفيف", "hdr2"], ["متوسط", "hdr2"], ["شامل", "hdr2"]], 22);
  ["A", "B", "C", "D", "E"].forEach(col => s2.merges.push(`${col}${h1}:${col}${h2}`));
  s2.merges.push(`F${h1}:H${h1}`, `I${h1}:K${h1}`);
  let no = 0;
  CATS.forEach((cat, ci) => {
    s2.full(cat, "cat", 22);
    A.types.forEach((t, i) => {
      if (t.cat !== ci) return;
      const v = [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1], [3, 1]].map(([kk, j]) => roundRef(t, unitPrice(t, kk, j, A, C).total));
      s2.add([[++no, "int"], [t.ar, "lbl"], [t.unit, "txt_c"], [t.cap, "txt_c"], [t.gfa * C.area, "num"]]
        .concat(v.map((x, j) => [x, j === 1 ? "num_mid" : "num"])), 22);
    });
  });
  s2.blank();
  s2.full("التكلفة التقديرية = سعر الوحدة × عدد الأسرة (أو كراسي الغسيل، أو عدد المراكز والمختبرات). لا تشمل الأسعار قيمة الأرض وتكاليف التشغيل. تقدير من الفئة الخامسة بدقة −30% / +50%.", "note", 30);

  // ---- sheet 3: assumptions snapshot
  const s3 = sheetBuilder("الافتراضات", [46, 18, 18, 18, 22]);
  s3.full("الافتراضات المستخدمة في هذا التقدير", "title", 28);
  s3.full(`القيم المعتمدة في البرنامج بتاريخ ${date}`, "subtitle", 20);
  s3.blank();
  s3.full("افتراضات عامة", "section", 22);
  s3.kv("سعر صرف الدولار (ر.س / دولار)", A.fx, "lbl", "dec2");
  s3.kv("أعمال الموقع والبنية التحتية (% من تكلفة المبنى)", A.ext, "lbl", "pct1");
  s3.kv("التأثيث وتقنية المعلومات (% من تكلفة المبنى)", R.t.ffe != null ? R.t.ffe : A.ffe, "lbl", "pct1");
  s3.kv("نسبة التصعيد السنوي", A.esc, "lbl", "pct1");
  s3.kv("سنة أساس الأسعار", A.baseYear, "lbl", "int");
  s3.blank();
  s3.full("معاملات الدولة، " + C.full, "section", 22);
  s3.kv("معامل المساحات (نسبة إلى المعايير المعتمدة لليمن)", C.area, "lbl", "dec2");
  s3.kv("معامل الأجهزة الطبية (فرق السعر وكثافة التجهيز)", C.eq, "lbl", "dec2");
  if (C.cur && C.fx > 0) s3.kv(`سعر الصرف (${C.cur} لكل ريال سعودي)`, C.fx, "lbl", "dec3");
  s3.kv("أساس التقدير", `${C.basis} درجة الثقة: ${C.conf}.`, "lbl", "txt", 46);
  s3.blank();
  s3.full("مستويات التسعير، " + C.name, "section", 22);
  s3.add([["المستوى", "hdr"], ["سعر البناء (ر.س / م²)", "hdr"], ["معامل الأجهزة الطبية", "hdr"]], 30);
  A.levels.forEach((l, i) => s3.add([[l.name, "lbl_b"], [C.rates[i], "num"], [l.eq, "dec2"]]));
  s3.blank();
  s3.full("معاملات نطاق العمل (بناء جديد / إعادة تأهيل)", "section", 22);
  s3.add([["البند", "hdr"]].concat(A.scopes.map(sc => [sc, "hdr"])), 30);
  [["أعمال المبنى (% من تكلفة المبنى الجديد)", "bld"], ["أعمال الموقع الخارجية", "ext"], ["الأجهزة الطبية", "eq"],
   ["التأثيث وتقنية المعلومات", "ffe"], ["التصميم والإشراف (% من الأعمال)", "soft"], ["الاحتياطي", "cont"]]
    .forEach(([l, key]) => s3.add([[l, "lbl"]].concat(A.scope[key].map(v => [v, "pct"]))));
  s3.blank();
  s3.full("معاملات الموقع، " + C.name, "section", 22);
  s3.add([["الموقع", "hdr"], ["المعامل", "hdr"], ["أمثلة", "hdr"], [null, "hdr"], [null, "hdr"]], 22);
  s3.merges.push(`C${s3.rows.length}:E${s3.rows.length}`);
  C.locations.forEach(l => {
    const r = s3.add([[l.name, "lbl"], [l.f, "dec2"], [l.ex, "txt"], [null, "txt"], [null, "txt"]]);
    s3.merges.push(`C${r}:E${r}`);
  });
  s3.blank();
  s3.full("نطاق العمل، البنود المشمولة", "section", 22);
  s3.add([["نطاق العمل", "hdr"], ["الأعمال الإنشائية", "hdr"], ["الأجهزة الطبية", "hdr"], ["التأثيث وتقنية المعلومات", "hdr"]], 30);
  A.packages.forEach(p => s3.add([[p.name, "lbl"], [yes(p.w), "txt_c"], [yes(p.e), "txt_c"], [yes(p.f), "txt_c"]]));
  s3.blank();
  s3.full("الأجهزة الكبرى الإضافية", "section", 22);
  s3.add([["البند", "hdr"], ["سعر الوحدة (ر.س)", "hdr"]], 22);
  A.addons.forEach(a => s3.add([[`${a.name} (${a.en})`, "lbl"], [a.price, "num"]]));
  s3.blank();
  s3.full("معايير المنشآت", "section", 22);
  s3.add([["نوع المنشأة", "hdr"], ["الوحدة", "hdr"], ["المساحة لكل وحدة (م²)", "hdr"], ["معامل نوع المنشأة", "hdr"], ["الأجهزة الطبية لكل وحدة (ر.س)", "hdr"]], 30);
  typeOrder().forEach(i => { const t = A.types[i]; s3.add([[t.ar, "lbl"], [t.unit, "txt_c"], [t.gfa, "num"], [t.cf, "dec2"], [t.eq, "num"]]); });

  if (bqUnpriced()) return { filename: `جدول الكميات غير مسعر - ${R.t.ar} - ${R.n} ${unit} - ${date}.xlsx`, title: `جدول الكميات غير مسعر، ${R.t.ar}`, sheets: boqBook(R, k, bqxSel()) };
  return {
    filename: `تقدير ${R.t.ar} - ${C.name} - ${R.n} ${unit} - ${scopeNames(R.pk)[k]} - ${date}.xlsx`,
    title: `تقدير ${R.t.ar}، ${scopeNames(R.pk)[k]}`,
    sheets: [s1, opsSheet(R), opxSheet(R)].concat(boqBook(R, k, bqxSel()), [s2, s3]).filter(Boolean)
  };
}

/* ---- Excel writer (same formatting as the Windows program; no library) ---- */
const XL = (() => {
  const font = (b, i, sz, color) => `<font>${b ? "<b/>" : ""}${i ? "<i/>" : ""}<sz val="${sz}"/>${color ? `<color rgb="${color}"/>` : ""}<name val="Arial"/><family val="2"/></font>`;
  const fonts = [font(0, 0, 10), font(1, 0, 14, "FF225453"), font(0, 1, 10, "FF5C6F6D"), font(1, 0, 11, "FFFFFFFF"), font(1, 0, 10, "FFFFFFFF"),
    font(1, 0, 10, "FF16302E"), font(1, 0, 10, "FF16302E"), font(1, 0, 10), font(1, 0, 10, "FF225453"), font(1, 0, 11), font(1, 0, 12, "FF225453"), font(0, 1, 9, "FF5C6F6D"),
    font(1, 0, 15, "FF225453"), font(1, 0, 10, "FF225453"), font(1, 0, 18, "FFFFFFFF"), font(1, 0, 9, "FF225453")];
  const solid = c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
    solid("FF225453"), solid("FFC79B57"), solid("FFD9E2E0"), solid("FFF3F7F6"), solid("FFF6EEDF"), solid("FFE8D3AE"), solid("FFE6EFEE"),
    solid("FF225453"), solid("FF257973"), solid("FFC79B57"), solid("FFF6EEDF"), solid("FFE6EFEE"), solid("FFFFF6D5")];
  const side = s => `<${s} style="thin"><color rgb="FFB7C6C3"/></${s}>`;
  const borders = ["<border><left/><right/><top/><bottom/><diagonal/></border>", `<border>${side("left")}${side("right")}${side("top")}${side("bottom")}<diagonal/></border>`];
  // name: [font, fill, border, numFmt, align, wrap]
  const defs = {
    default: [0, 0, 0, 0, "general", 0], title: [1, 0, 0, 0, "right", 0], subtitle: [2, 0, 0, 0, "right", 1], section: [3, 2, 0, 0, "right", 0],
    hdr: [4, 2, 1, 0, "center", 1], hdr_sel: [5, 3, 1, 0, "center", 1], hdr2: [6, 4, 1, 0, "center", 1], lbl: [0, 0, 1, 0, "right", 1],
    lbl_b: [7, 5, 1, 0, "right", 1], txt: [0, 0, 1, 0, "right", 1], txt_c: [0, 0, 1, 0, "center", 1], num: [0, 0, 1, 3, "center", 0],
    num_b: [7, 5, 1, 3, "center", 0], num_sel: [0, 6, 1, 3, "center", 0], num_sel_b: [5, 7, 1, 3, "center", 0], num_tot: [8, 8, 1, 3, "center", 0],
    lbl_tot: [8, 8, 1, 0, "right", 1], num_tot_sel: [5, 3, 1, 3, "center", 0], pct: [0, 0, 1, 9, "center", 0], pct_sel: [0, 6, 1, 9, "center", 0],
    pct1: [0, 0, 1, 165, "center", 0], dec2: [0, 0, 1, 2, "center", 0], dec3: [0, 0, 1, 164, "center", 0], int: [0, 0, 1, 1, "center", 0],
    cat: [8, 8, 1, 0, "right", 0], kpi_lbl: [9, 6, 1, 0, "right", 1], kpi: [10, 6, 1, 3, "center", 0], kpi_txt: [9, 6, 1, 0, "center", 0],
    note: [11, 0, 0, 0, "right", 1], banner: [14, 2, 0, 0, "right", 0], banner_u: [14, 0, 0, 0, "right", 0], org: [15, 0, 0, 0, "center", 1], num_mid: [7, 6, 1, 3, "center", 0],
    num2: [0, 0, 1, 4, "center", 0], num2_b: [7, 5, 1, 4, "center", 0], num2_tot: [8, 8, 1, 4, "center", 0],
    qty1: [0, 0, 1, 168, "center", 0], lbl_en: [0, 0, 1, 0, "left", 1], sub: [13, 13, 1, 0, "right", 0], sub_c: [13, 13, 1, 0, "center", 0], code: [0, 0, 1, 0, "center", 0], cat_c: [8, 8, 1, 0, "center", 0], sec_c: [3, 2, 1, 0, "center", 0],
    sec_n: [3, 2, 1, 3, "center", 0], tot_b: [9, 6, 1, 0, "right", 1], tot_n: [10, 6, 1, 3, "center", 0], neg: [0, 0, 1, 169, "center", 0],
    // programme colours for the comparison of two projects
    c_title: [12, 0, 0, 0, "right", 0], c_sec: [3, 9, 1, 0, "right", 0], c_hdr: [4, 10, 1, 0, "center", 1], c_gold: [5, 11, 1, 0, "center", 1],
    c_lbl: [0, 0, 1, 0, "right", 1], c_txt: [0, 0, 1, 0, "right", 1], c_num: [0, 0, 1, 3, "center", 0], c_dif: [0, 0, 1, 166, "center", 0],
    c_pct: [0, 0, 1, 167, "center", 0], c_tl: [13, 12, 1, 0, "right", 1], c_tn: [13, 12, 1, 3, "center", 0], c_td: [13, 12, 1, 166, "center", 0],
    c_tp: [13, 12, 1, 167, "center", 0], c_dl: [13, 13, 1, 0, "right", 1], c_dt: [13, 13, 1, 0, "right", 1], c_dc: [13, 13, 1, 0, "center", 0], c_same: [0, 0, 1, 0, "center", 0],
    // cells left open for the designer or the bidder when the sheet is protected
    in_num: [0, 14, 1, 4, "center", 0, 1], in_txt: [0, 14, 1, 0, "right", 1, 1], in_txt_c: [0, 14, 1, 0, "center", 1, 1], in_head: [7, 14, 1, 0, "right", 1, 1]
  };
  // left-to-right twins of the right-aligned styles, for English sheets
  Object.keys(defs).forEach(n => { const d = defs[n]; defs[n + "_ltr"] = d[4] === "right" ? d.slice(0, 4).concat("left", d[5], d[6] || 0) : d; });
  const order = Object.keys(defs), idx = Object.fromEntries(order.map((n, i) => [n, i]));
  const x = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const col = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  function styles() {
    const xfs = order.map(n => { const [f, fl, b, nf, al, w, un] = defs[n];
      return `<xf numFmtId="${nf}" fontId="${f}" fillId="${fl}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${un ? ' applyProtection="1"' : ""}><alignment horizontal="${al}" vertical="center"${w ? ' wrapText="1"' : ""}${al === "right" ? ' readingOrder="2"' : al === "left" ? ' readingOrder="1"' : ""}/>${un ? '<protection locked="0"/>' : ""}</xf>`; }).join("");
    return `${head}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="6"><numFmt numFmtId="164" formatCode="0.000"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="+#,##0;-#,##0;0"/><numFmt numFmtId="167" formatCode="+0.0%;-0.0%;0.0%"/><numFmt numFmtId="168" formatCode="#,##0.0"/><numFmt numFmtId="169" formatCode="#,##0;(#,##0);0"/></numFmts>` +
      `<fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills><borders count="2">${borders.join("")}</borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${order.length}">${xfs}</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0"/></styleSheet>`;
  }
  // font size of each style, to fit the row height to wrapped text
  const fsz = fonts.map(f => Number((f.match(/<sz val="(\d+)"/) || [0, 10])[1]));
  const colOf = a => a.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  function lines(text, width, size) {
    const cap = Math.max(4, Math.floor(width * 1.12 * 10 / size));
    return String(text).split("\n").reduce((n, seg) => n + Math.max(1, Math.ceil(seg.length / cap)), 0);
  }
  // teal header rows of a table get the programme's small flower at their outer end (left in a right-to-left sheet)
  const XHDR = { hdr: 1, c_hdr: 1 };
  function sheet(sh, first) {
    sh.pics = (sh.pics || []).filter(p => !p.auto);
    const pane = sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${sh.freeze + 1}" sqref="A${sh.freeze + 1}"/>` : "";
    let s = `${head}<worksheet ${NS}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${sh.rtl ? ' rightToLeft="1"' : ""}${first ? ' tabSelected="1"' : ""}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>`;
    // width available to a cell: its column, or the whole merged range on one row
    const span = {};
    sh.merges.forEach(m => { const g = m.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/); if (!g || g[2] !== g[4]) return;
      const a = colOf(g[1]), b = colOf(g[3]); span[g[2] + ":" + a] = sh.cols.slice(a, b + 1).reduce((t, w) => t + w, 0); });
    s += "<cols>" + sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${sh.hide && sh.hide.includes(i) ? ' hidden="1"' : ""}/>`).join("") + "</cols><sheetData>";
    sh.rows.forEach((row, ri) => {
      if (!row.c || !row.c.length) return;
      const r = ri + 1;
      let ht = row.h || 20;
      row.c.forEach((cell, ci) => {
        if (!cell || typeof cell[0] !== "string" || !cell[0]) return;
        const d = defs[cell[1]] || defs.default; if (!d[5]) return;
        const size = fsz[d[0]] || 10, w = span[r + ":" + ci] || sh.cols[ci] || 10;
        ht = Math.max(ht, Math.ceil(lines(cell[0], w - 1, size) * size * 1.32 + 6));
      });
      s += `<row r="${r}" ht="${Math.min(409, ht)}" customHeight="1">`;
      { let lc = -1; row.c.forEach((cell, ci) => { if (cell && cell[1]) lc = ci; });
        const hp = Math.round(Math.min(409, ht) * 4 / 3), u8 = lc > 0 && XHDR[row.c[lc][1]] && ART.ok ? ART.cell(hp) : null;
        if (u8) { const w = Math.round(hp * 1.3), cw = Math.round((sh.cols[lc] || 10) * 7 + 5);
          const tw = String(row.c[lc][0] || "").split("\n").reduce((m, t) => Math.max(m, t.length), 0) * 7;
          if ((cw - tw) / 2 >= w + 4) sh.pics.push({ auto: 1, u8, row: ri, col: lc, dx: (cw - w) * 9525, cx: w * 9525, cy: hp * 9525 }); } }
      row.c.forEach((cell, ci) => {
        if (!cell) return;
        const [v, st] = cell, si = (!sh.rtl && idx[st + "_ltr"]) || idx[st] || 0, ref = col(ci) + r;
        if (v && typeof v === "object" && v.f) s += `<c r="${ref}" s="${si}"><f>${x(v.f)}</f><v>${isFinite(v.v) ? v.v : 0}</v></c>`;
        else if (typeof v === "number" && isFinite(v)) s += `<c r="${ref}" s="${si}"><v>${v}</v></c>`;
        else if (typeof v === "string") s += `<c r="${ref}" s="${si}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
        else if (si) s += `<c r="${ref}" s="${si}"/>`;
      });
      s += "</row>";
    });
    s += "</sheetData>";
    // a protected sheet keeps every cell locked except the input styles; columns stay resizable
    if (sh.protect) s += '<sheetProtection sheet="1" objects="1" scenarios="1" formatColumns="0" formatRows="0"/>';
    if (sh.merges.length) s += `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`;
    if (sh.dv && sh.dv.length) s += `<dataValidations count="${sh.dv.length}">${sh.dv.map(d => `<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="${x(d.title || "")}" error="${x(d.msg || "")}" sqref="${d.ref}"><formula1>0</formula1></dataValidation>`).join("")}</dataValidations>`;
    return s + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.landscape ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter>${sh.pics && sh.pics.length ? '<drawing r:id="rIdD"/>' : ""}</worksheet>`;
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let off = 0;
    files.forEach(f => {
      const name = enc.encode(f.name), data = f.body instanceof Uint8Array ? f.body : enc.encode(f.body), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]]
        .forEach(([o, v, n]) => n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4],
       [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]]
        .forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    });
    const cdSize = central.reduce((s, p) => s + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, cdSize, 4], [16, off, 4], [20, 0, 2]]
      .forEach(([o, v, n]) => n === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true));
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  function build(rep) {
    const sh = rep.sheets, rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
    const stamp = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const files = [
      { name: "[Content_Types].xml", body: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        sh.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
      { name: "_rels/.rels", body: `${head}<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
      { name: "docProps/core.xml", body: `${head}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(rep.title || "")}</dc:title><dc:creator>Project Cost Estimator</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${stamp}</dcterms:created></cp:coreProperties>` },
      { name: "xl/workbook.xml", body: `${head}<workbook ${NS}><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sh.map((s, i) => `<sheet name="${x(s.name.slice(0, 31))}" sheetId="${i + 1}"${s.hiddenSheet ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets>` +
        (sh.some(s => s.freeze) ? `<definedNames>${sh.map((s, i) => s.freeze ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${x(s.name.slice(0, 31).replace(/'/g, "''"))}'!$${s.freeze}:$${s.freeze}</definedName>` : "").join("")}</definedNames>` : "") +
        `<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
      { name: "xl/_rels/workbook.xml.rels", body: `${head}<Relationships xmlns="${pkg}">${sh.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sh.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>` },
      { name: "xl/styles.xml", body: styles() },
      ...sh.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, body: sheet(s, i === 0) }))
    ];
    // pictures: one drawing per sheet that has any, each picture anchored at a cell with its own size
    let mi = 0, dv = 0;
    sh.forEach((s, i) => { if (!s.pics || !s.pics.length) return; dv++;
      const XDR = 'xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
      const rels = [], anchors = s.pics.map((p, j) => { mi++; rels.push(`<Relationship Id="rIdP${j + 1}" Type="${rel}/image" Target="../media/image${mi}.${ART.ext(p.u8)}"/>`); files.push({ name: `xl/media/image${mi}.${ART.ext(p.u8)}`, body: p.u8 });
        return `<xdr:oneCellAnchor><xdr:from><xdr:col>${p.col}</xdr:col><xdr:colOff>${p.dx || 0}</xdr:colOff><xdr:row>${p.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${p.cx}" cy="${p.cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${j + 2}" name="Picture ${j + 1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rIdP${j + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${p.cx}" cy="${p.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`; }).join("");
      files.push({ name: `xl/drawings/drawing${dv}.xml`, body: `${head}<xdr:wsDr ${XDR}>${anchors}</xdr:wsDr>` });
      files.push({ name: `xl/drawings/_rels/drawing${dv}.xml.rels`, body: `${head}<Relationships xmlns="${pkg}">${rels.join("")}</Relationships>` });
      files.push({ name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, body: `${head}<Relationships xmlns="${pkg}"><Relationship Id="rIdD" Type="${rel}/drawing" Target="../drawings/drawing${dv}.xml"/></Relationships>` });
      files[0].body = files[0].body.replace("</Types>", `<Override PartName="/xl/drawings/drawing${dv}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
    });
    if (mi) files[0].body = files[0].body.replace('<Default Extension="xml"', '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="xml"');
    return zip(files);
  }
  return { build };
})();

/* ---- export: share sheet on phones and tablets, plain download on computers (and whenever sharing fails) ---- */
function saveBlob(blob, name) {
  if (window.navigator && typeof window.navigator.msSaveOrOpenBlob === "function") { window.navigator.msSaveOrOpenBlob(blob, name); return; }
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 30000);
}
$("btn-export").addEventListener("click", async () => {
  const btn = $("btn-export"), st = $("export-status");
  btn.disabled = true; st.dataset.tok = ""; st.textContent = "جار إعداد الملف…";
  let blob = null, name = "", title = "";
  try {
    const rep = (window.__trReport || (x => x))((exportMaker || buildReport)());
    name = String(rep.filename || "HFCE-estimate.xlsx").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-");
    if (!/\.xlsx$/i.test(name)) name += ".xlsx";
    title = rep.title || name;
    blob = XL.build(rep);
  } catch (e) {
    console.error("HFCE export: building the workbook failed", e);
    st.textContent = "تعذر إنشاء الملف";
    btn.disabled = false; return;
  }
  const touch = window.matchMedia && window.matchMedia("(pointer:coarse)").matches;
  let shared = false;
  if (touch && typeof File === "function" && navigator.canShare && navigator.share) {
    try {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); shared = true; st.textContent = ""; }
    } catch (e) {
      if (e && e.name === "AbortError") { st.textContent = ""; btn.disabled = false; return; }
      console.warn("HFCE export: sharing failed, downloading instead", e);
    }
  }
  if (!shared) {
    try { saveBlob(blob, name); st.textContent = "تم حفظ ملف Excel"; const tok = st.dataset.tok = String(Date.now()); setTimeout(() => { if (st.dataset.tok === tok) st.textContent = ""; }, 4000); }
    catch (e) { console.error("HFCE export: download failed", e); st.textContent = "تعذر إنشاء الملف"; }
  }
  btn.disabled = false;
});
// a page of the application prints in the white theme whatever the theme on the screen; the documents keep their own sheets
{ let was = ""; const root = document.documentElement;
  window.addEventListener("beforeprint", () => { const t = root.dataset.theme; if (t && t !== "light" && !/print/.test(document.body.className)) { was = t; root.dataset.theme = "light"; } });
  window.addEventListener("afterprint", () => { if (was) { root.dataset.theme = was; was = ""; } }); }
$("btn-print").addEventListener("click", () => {
  const d = document.querySelector("details.params"); const was = d.open; d.open = true;
  // closed again when printing ends: the desktop app prints without blocking the page
  window.addEventListener("afterprint", () => { d.open = was; }, { once: true }); window.print();
});

/* ---------------- my projects ----------------
   Saved estimates live in the protected database, one list per signed-in user, through the *_my_project functions.
   Each record keeps the calculator inputs and a snapshot of the totals for the list and the comparison. */
let PRJ = [], prjCur = null, prjBusy = false, prjLoaded = false, prjPick = [], prjPair = null;
// governance: the inputs as last saved (for the line log), projects waiting on me, and a project shown for review
let prjBase = null, REV = [], prjRO = null, prjSendId = null, PEOPLE = null;
const PRJ_NOTE_MAX = 500;
const prjEN = () => !!(window.__i18n && window.__i18n.EN);
const prjT = s => (window.__trText || (x => x))(s);
const prjDF = new Intl.DateTimeFormat(window.__i18n && window.__i18n.EN ? "en-GB" : "ar-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" });
const prjDate = v => { try { return v ? prjDF.format(new Date(v)) : ""; } catch (e) { return ""; } };
const prjKeys = ["b", "x", "e", "ad", "ff", "s", "c", "base", "escv", "total", "perUnit"];
// a note is plain text: control characters other than line breaks are dropped, and it is cut at the size limit
const prjNote = v => String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, PRJ_NOTE_MAX);
// every input that changed between two saves: path, old value, new value (the line log of the project)
function prjDiff(a, b, path = "", out = []) {
  if (out.length >= 300) return out;
  const isO = v => v && typeof v === "object";
  if (isO(a) && isO(b)) { new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => prjDiff(a[k], b[k], path ? path + "." + k : k, out)); return out; }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ p: path, a: a === undefined ? null : a, b: b === undefined ? null : b });
  return out;
}
const PRJ_IN = { units: "عدد الوحدات", area: "المساحة", type: "نوع المشروع", level: "مستوى التسعير", loc: "الموقع", scope: "نطاق العمل", pkg: "الحزمة", year: "سنة التنفيذ", country: "الدولة", cls: "مستوى التقدير", floors: "عدد الأدوار" };
function prjPathLabel(p) {
  const seg = String(p).split("."), id = seg[seg.length - 1], f = seg.length > 1 ? seg[seg.length - 2] : "";
  const it = (WK && WK.ITEM && WK.ITEM[id]) || (BQ && BQ.I && BQ.I[id]) || (window.HFCE_EDU && window.HFCE_EDU.ITEM && window.HFCE_EDU.ITEM[id]);
  const kind = f === "q" ? "الكمية" : f === "p" ? "سعر الوحدة" : /^rh$|^\d$/.test(f) ? "نسبة التجديد" : "";
  if (it) return `${it.ar || it.n || id}${kind ? "، " + kind : ""}`;
  return PRJ_IN[id] || p;
}
const PRJ_ST = { draft: "مسودة", review: "عند المراجع", approval: "عند المعتمد", approved: "معتمد" };
const prjBadge = p => { const st = p.status || "draft", who = st === "review" ? p.reviewer : st === "approval" ? p.approver : "";
  return `<span class="prj-badge ${esc(st)}">${esc(prjT(PRJ_ST[st] || st))}</span>${who ? ` <span class="hint" data-no-tr>${esc(who)}</span>` : ""}${Number(p.version) > 1 ? ` <span class="hint">${prjEN() ? "version" : "الإصدار"} ${Number(p.version)}</span>` : ""}`; };
function prjSnap() {
  const R = computeProject(inp, A), k = inp.scope, col = R.cols[k] || R.cols[0], O = R.ops && R.ops.on ? R.ops : null, cap = !(O && O.only);
  const lines = cap ? prjKeys.filter(key => R.pk.w || !["b", "x", "s"].includes(key)).map(key => {
    const row = ROWS.find(r => r[1] === key); return { k: key, ar: key === "perUnit" ? `سعر الوحدة (ر.س)` : row[0], v: Math.round(col[key] || 0) }; }) : [];
  if (O) lines.push({ k: "opA", ar: "تكلفة التشغيل السنوية (ر.س)", v: Math.round(O.cur.annual) }, { k: "op", ar: "تكلفة التشغيل للمدة كاملة (ر.س)", v: Math.round(O.cur.total) });
  if (O) lines.push({ k: "grand", ar: "الإجمالي شامل التشغيل (ر.س)", v: Math.round(col.grand) });
  const snap = { v: 1, type: R.t.ar, typeEn: R.t.en, unit: R.t.unit, units: Math.round(R.n * 100) / 100, area: Math.round(R.area), country: R.C.name,
    scope: (scopeNames(R.pk)[k] || ""), pkg: R.pk.name, level: R.lvl.name, loc: R.loc.name, year: Number(inp.year) || A.baseYear,
    ops: O ? `${opsName(O)} لمدة ${yrsTxt(O.years)}` : "بدون تشغيل", total: Math.round(col.grand), cls: R.eff || R.cls, lines };
  { const old = prjCur && PRJ.find(p => Number(p.id) === prjCur.id); if (old && Number(old.actual) > 0) { snap.actual = Number(old.actual); snap.actualAt = old.actualAt || null; } }
  const note = prjNote($("prj-note").value);
  if (note) snap.note = note;
  return snap;
}
function prjErr(e) {
  if (!e) return "تعذر تنفيذ العملية.";
  if (e.code === "offline" || e.code === "network" || e.status === 0) return "لا يوجد اتصال بالإنترنت. مشاريعي تحتاج الاتصال بالخادم، وتبقى الحاسبة تعمل كالمعتاد.";
  if (e.code === "no_session" || e.status === 401) return "سجل الدخول لاستخدام مشاريعي.";
  const m = String(e.message || "");
  if (e.code === "PGRST202" || e.status === 404) return "خدمة مشاريعي غير مفعلة في الخادم بعد.";
  if (/not_allowed/.test(m)) return "حسابك لا يملك صلاحية استخدام مشاريعي.";
  if (/not_found/.test(m)) return "المشروع غير موجود، ربما حذف من جهاز آخر.";
  if (/bad_name/.test(m)) return "اكتب اسما للمشروع لا يزيد على 120 حرفا.";
  if (/bad_note/.test(m)) return "الملاحظة لا تزيد على 500 حرف.";
  if (/too_large/.test(m)) return "بيانات المشروع أكبر من الحد المسموح للحفظ.";
  if (/too_many/.test(m)) return "وصلت إلى الحد الأعلى وهو 200 مشروع. احذف بعض المشاريع القديمة ثم احفظ.";
  if (/locked/.test(m)) return "المشروع مرسل للمراجعة أو معتمد فلا يعدل. اسحبه من المراجعة، أو افتح إصدارا جديدا للمشروع المعتمد.";
  if (/bad_people/.test(m)) return "اختر مراجعا ومعتمدا من المستخدمين غيرك.";
  if (/need_note/.test(m)) return "اكتب سبب الإرجاع أو إعادة الفتح.";
  if (/not_approved/.test(m)) return "الإصدار الجديد يفتح من مشروع معتمد فقط.";
  return "تعذر تنفيذ العملية. حاول مرة أخرى.";
}
async function prjCall(fn, args) {
  if (!window.__rpc) { const e = new Error("no session"); e.code = "no_session"; throw e; }
  if (navigator.onLine === false) { const e = new Error("offline"); e.code = "offline"; throw e; }
  return window.__rpc(fn, args);
}
function prjSay(msg, err) { const st = $("prj-st"); st.textContent = msg ? prjT(msg) : ""; st.classList.toggle("err", !!err); }
function prjOff(msg) { const o = $("prj-off"); o.hidden = !msg; o.textContent = msg ? prjT(msg) : ""; }
async function prjLoad() {
  // health projects only: schools and colleges keep their own list in their sector
  try { const r = await prjCall("list_my_projects"); PRJ = Array.isArray(r) ? r.filter(p => !p.sector || p.sector === "health") : []; prjLoaded = true; prjOff(""); }
  catch (e) { PRJ = []; prjLoaded = false; prjOff(prjErr(e)); }
  if (prjCur && !PRJ.some(p => Number(p.id) === prjCur.id) && prjLoaded) prjCur = null;
  prjPick = prjPick.filter(id => PRJ.some(p => Number(p.id) === id));
  prjTypes();
  prjDraw();
}
// facility type filter: the types found in the saved list
function prjTypes() {
  const sel = $("prj-type"), cur = sel.value, seen = new Map();
  PRJ.forEach(p => { const v = String(p.type || ""); if (v && !seen.has(v)) seen.set(v, p); });
  const opts = [...seen.keys()].sort((x, y) => x.localeCompare(y, "ar"));
  sel.innerHTML = `<option value="">كل الأنواع</option>` + opts.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  sel.value = opts.includes(cur) ? cur : "";
}
const prjFold = s => String(s || "").toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
function prjView() {
  const q = prjFold($("prj-q").value.trim()), ty = $("prj-type").value, so = $("prj-sort").value;
  const t = p => Date.parse(p.updated_at || p.created_at || 0) || 0, tot = p => Number(p.total) || 0;
  const list = PRJ.filter(p => (!ty || String(p.type || "") === ty) && (!q || prjFold(p.name).includes(q) || prjFold(p.note).includes(q)));
  const cmp = {
    new: (x, y) => t(y) - t(x) || Number(y.id) - Number(x.id),
    old: (x, y) => t(x) - t(y) || Number(x.id) - Number(y.id),
    name: (x, y) => String(x.name || "").localeCompare(String(y.name || ""), prjEN() ? "en" : "ar", { numeric: true, sensitivity: "base" }),
    hi: (x, y) => tot(y) - tot(x), lo: (x, y) => tot(x) - tot(y)
  }[so] || (() => 0);
  return list.sort(cmp);
}
function prjDraw() {
  const view = prjView(), pick = new Set(prjPick);
  $("prj-rows").innerHTML = view.length ? view.map(p => {
    const id = Number(p.id), units = Number(p.units) || 0, area = Number(p.area) || 0, note = typeof p.note === "string" ? p.note : "";
    return `<tr class="${prjCur && prjCur.id === id ? "open" : ""}">
      <td><input type="checkbox" value="${id}" aria-label="تحديد للمقارنة" ${pick.has(id) ? "checked" : ""}></td>
      <td class="pn" data-no-tr>${esc(p.name || "")}${note ? `<span class="pnote">${esc(note)}</span>` : ""}</td>
      <td>${esc(p.type || "")}</td>
      <td class="n">${fmt(units)} <span class="hint">${esc(p.unit || "")}</span></td>
      <td class="n">${area ? fmt(area) : ""}</td>
      <td class="n">${fmt(Number(p.total) || 0)}</td>
      <td class="n">${Number(p.actual) > 0 ? `${fmt(Number(p.actual))}<span class="pnote">${prjEN() ? "Estimate error" : "خطأ التقدير"} ${sgnPct(Number(p.total) / Number(p.actual) - 1)}</span>` : ""}</td>
      <td>${prjBadge(p)}</td>
      <td>${esc(prjDate(p.updated_at))}</td>
      <td><div class="acts">${(() => { const st = p.status || "draft", B = (a, t, g) => `<button type="button" class="btn${g ? " ghost" : ""}" data-pa="${a}" data-id="${id}">${t}</button>`;
        return B("open", "فتح") + (st === "draft" ? B("send", "إرسال للمراجعة", 1) : st === "approved" ? B("ver", "إصدار جديد", 1) : B("wd", "سحب من المراجعة", 1))
          + B("dup", "نسخة بديلة", 1) + B("act", "السعر الفعلي", 1) + (st === "draft" ? B("ren", "إعادة تسمية", 1) : "") + B("log", "السجل", 1) + (st === "draft" ? B("del", "حذف", 1) : ""); })()}</div></td>
    </tr>`; }).join("")
    : `<tr><td colspan="10" class="hint">${!prjLoaded ? "" : PRJ.length ? "لا توجد مشاريع مطابقة للبحث أو التصفية." : "لا توجد مشاريع محفوظة بعد. احفظ التقدير الحالي من الأعلى."}</td></tr>`;
  const filtered = view.length !== PRJ.length;
  { const a = prjAcc(), el = $("prj-acc"); el.hidden = !a;
    el.textContent = a ? `دقة التقدير المقاسة على ${a.n} مشاريع بعد الترسية: متوسط الخطأ ${Math.round(a.mape * 100)}%، والانحياز ${sgnPct(a.bias)}، وداخل ±15%: ${Math.round(a.in15 * 100)}% منها.` : ""; }
  $("prj-count").textContent = !PRJ.length ? "" : filtered ? (prjEN() ? `Showing ${view.length} of ${PRJ.length}` : `المعروض ${view.length} من ${PRJ.length}`) : `عدد المشاريع: ${PRJ.length}`;
  { const cp = prjCur && PRJ.find(p => Number(p.id) === prjCur.id); $("prj-upd").hidden = !prjCur || !!(cp && cp.status && cp.status !== "draft"); }
  $("prj-cur").textContent = prjCur ? "المشروع المفتوح في الحاسبة: " : prjRO ? "معروض في الحاسبة للمراجعة: " : "";
  if (!prjCur && prjRO) { const b = document.createElement("b"); b.setAttribute("data-no-tr", ""); b.textContent = `${prjRO.name} (${prjRO.owner || ""})`; $("prj-cur").appendChild(b); }
  if (prjCur) { const b = document.createElement("b"); b.setAttribute("data-no-tr", ""); b.textContent = prjCur.name; $("prj-cur").appendChild(b); }
  prjSel();
  prjRevDraw();
}
function prjSel() { $("prj-cmp-btn").disabled = prjPick.length !== 2; }
function renderPrj(fetchList) {
  if (!$("prj-name").value && !prjCur) $("prj-name").value = prjDefName();
  prjDraw();
  if (fetchList) { prjLoad(); prjRevLoad(); }
}
function prjDefName() { try { const R = lastR || computeProject(inp, A); return `${R.t.ar} ${fmt(R.n)} ${R.t.unit}`.slice(0, 120); } catch (e) { return ""; } }
async function prjSave(asNew) {
  if (prjBusy) return;
  const name = $("prj-name").value.trim();
  if (!name || name.length > 120) { prjSay("اكتب اسما للمشروع لا يزيد على 120 حرفا.", true); $("prj-name").focus(); return; }
  if (prjNote($("prj-note").value).length > PRJ_NOTE_MAX || $("prj-note").value.length > PRJ_NOTE_MAX + 50) { prjSay("الملاحظة لا تزيد على 500 حرف.", true); $("prj-note").focus(); return; }
  prjBusy = true; prjSay("جار الحفظ…");
  try {
    const ch = !asNew && prjBase ? prjDiff(prjBase, inp) : null;
    const r = await prjCall("save_my_project", { p_id: asNew ? null : prjCur.id, p_name: name, p_inputs: clone(inp), p_totals: prjSnap(), p_changes: ch });
    prjCur = { id: Number(r && r.id), name }; prjBase = clone(inp); prjRO = null;
    prjSay(asNew ? "تم حفظ المشروع." : "تم حفظ التعديلات على المشروع.");
    await prjLoad();
  } catch (e) { prjSay(prjErr(e), true); }
  prjBusy = false;
}
// inputs from a saved record: same checks as the inputs restored on start, and the facility type is found by its English key first
function prjInputs(s, typeEn) {
  if (!s || typeof s !== "object" || !Array.isArray(s.addons)) return null;
  const o = Object.assign(clone(EXAMPLE), clone(s));
  const ti = typeEn ? A.types.findIndex(t => t.en === typeEn) : -1;
  if (ti >= 0) o.type = ti;
  if (!(Number.isInteger(o.type) && o.type >= 0 && o.type < A.types.length)) return null;
  if (!(Number.isInteger(o.country) && o.country >= 0 && o.country < A.countries.length)) o.country = 0;
  if (!(Number.isInteger(o.loc) && o.loc >= 0 && o.loc < A.countries[o.country].locations.length)) o.loc = 0;
  ["pkg", "scope", "level"].forEach(k => { if (!Number.isInteger(o[k]) || o[k] < 0) o[k] = EXAMPLE[k]; });
  if (o.pkg >= A.packages.length) o.pkg = EXAMPLE.pkg;
  if (o.level > 2) o.level = EXAMPLE.level;
  if (o.scope > 3) o.scope = 0;
  if (![1, 2, 3].includes(+o.cls)) o.cls = 2;
  o.addons = A.addons.map((a, i) => Math.max(0, Number(o.addons[i]) || 0));
  return fixLabUnits(o);
}
// awarded price of a saved project: the app measures its own error against it
async function prjActual(id) {
  const p = PRJ.find(x => Number(x.id) === id); if (!p || prjBusy) return;
  const v = prompt(prjT("السعر الفعلي عند الترسية بالريال السعودي (اتركه فارغا لحذفه):") + "\n\n" + p.name, Number(p.actual) > 0 ? String(p.actual) : "");
  if (v == null) return;
  const t = v.replace(/[,\s]/g, "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)), n = t === "" ? null : Number(t);
  if (n != null && !(n > 0 && n <= 1e12)) { prjSay("أدخل مبلغا موجبا بالأرقام.", true); return; }
  prjBusy = true; prjSay("جار الحفظ…");
  try { await prjCall("set_my_project_actual", { p_id: id, p_actual: n, p_at: null }); prjSay(n == null ? "تم حذف السعر الفعلي." : "تم حفظ السعر الفعلي."); prjBusy = false; await prjLoad(); renderVal(lastR); return; }
  catch (e) { prjSay(/bad_value/.test(e && e.message) ? "أدخل مبلغا موجبا بالأرقام." : prjErr(e), true); }
  prjBusy = false;
}
async function prjOpen(id) {
  if (prjBusy) return;
  const p = PRJ.find(x => Number(x.id) === id);
  if (!confirm(prjT("فتح المشروع يستبدل المدخلات الحالية في الحاسبة. هل تريد المتابعة؟") + "\n\n" + (p ? p.name : ""))) return;
  prjBusy = true; prjSay("جار فتح المشروع…");
  try {
    const r = await prjCall("get_my_project", { p_id: id });
    const o = prjInputs(r && r.inputs, r && r.totals && r.totals.typeEn);
    if (!o) throw new Error("bad_inputs");
    inp = o; prjCur = { id, name: r.name }; prjBase = clone(o); prjRO = null;
    $("prj-name").value = r.name;
    $("prj-note").value = r.totals && typeof r.totals.note === "string" ? r.totals.note : "";
    syncInputs(); save(KEY_I, inp); renderCalc(); renderRef(); renderBrk(); renderAssumptions();
    prjSay("");
    prjBusy = false;
    showTab("calc");
    return;
  } catch (e) { prjSay(/bad_inputs/.test(e && e.message) ? "تعذر فتح المشروع لأن بياناته لا تتوافق مع هذا الإصدار." : prjErr(e), true); }
  prjBusy = false;
}
// copy of a saved project under a new name, to try an alternative without changing the original
async function prjDuplicate(id) {
  const p = PRJ.find(x => Number(x.id) === id); if (!p || prjBusy) return;
  const def = ((prjEN() ? "Copy of " : "نسخة من ") + p.name).slice(0, 120);
  const v = prompt(prjT("اسم النسخة الجديدة:"), def);
  if (v == null) return;
  const name = v.trim();
  if (!name || name.length > 120) { prjSay("اكتب اسما للمشروع لا يزيد على 120 حرفا.", true); return; }
  prjBusy = true; prjSay("جار حفظ النسخة…");
  try {
    const r = await prjCall("get_my_project", { p_id: id });
    if (!r || !r.inputs || typeof r.inputs !== "object" || !r.totals || typeof r.totals !== "object") throw new Error("bad_inputs");
    await prjCall("save_my_project", { p_id: null, p_name: name, p_inputs: r.inputs, p_totals: r.totals });
    prjSay("تم حفظ نسخة من المشروع باسم جديد. افتحها وعدل عليها لتجربة البديل.");
    await prjLoad();
  } catch (e) { prjSay(/bad_inputs/.test(e && e.message) ? "تعذر فتح المشروع لأن بياناته لا تتوافق مع هذا الإصدار." : prjErr(e), true); }
  prjBusy = false;
}
async function prjRename(id) {
  const p = PRJ.find(x => Number(x.id) === id); if (!p || prjBusy) return;
  const v = prompt(prjT("الاسم الجديد للمشروع:"), p.name);
  if (v == null) return;
  const name = v.trim();
  if (!name || name.length > 120) { prjSay("اكتب اسما للمشروع لا يزيد على 120 حرفا.", true); return; }
  prjBusy = true;
  try { await prjCall("rename_my_project", { p_id: id, p_name: name }); if (prjCur && prjCur.id === id) { prjCur.name = name; $("prj-name").value = name; } prjSay("تمت إعادة التسمية."); await prjLoad(); }
  catch (e) { prjSay(prjErr(e), true); }
  prjBusy = false;
}
async function prjDelete(id) {
  const p = PRJ.find(x => Number(x.id) === id); if (!p || prjBusy) return;
  if (!confirm(prjT("حذف هذا المشروع نهائيا؟ لا يمكن التراجع عن الحذف.") + "\n\n" + p.name)) return;
  prjBusy = true;
  try { await prjCall("delete_my_project", { p_id: id }); if (prjCur && prjCur.id === id) prjCur = null; prjPick = prjPick.filter(x => x !== id); prjSay("تم حذف المشروع."); $("prj-cmp").hidden = true; prjPair = null; await prjLoad(); }
  catch (e) { prjSay(prjErr(e), true); }
  prjBusy = false;
}
// ---- governance: send for review and approval, decisions, versions and the log
async function prjPeople() {
  if (PEOPLE) return PEOPLE;
  const r = await prjCall("list_app_people"); PEOPLE = Array.isArray(r) ? r : []; return PEOPLE;
}
async function prjSendOpen(id) {
  const p = PRJ.find(x => Number(x.id) === id); if (!p || prjBusy) return;
  prjSay("");
  try { await prjPeople(); } catch (e) { prjSay(prjErr(e), true); return; }
  if (!PEOPLE.length) { prjSay("لا يوجد مستخدمون آخرون لاختيار مراجع ومعتمد. أضفهم من صفحة المستخدمين.", true); return; }
  prjSendId = id;
  const opt = PEOPLE.map(u => `<option value="${esc(u.email)}">${esc(u.name)}</option>`).join("");
  $("prj-rv").innerHTML = opt; $("prj-ap").innerHTML = opt;
  const ad = PEOPLE.find(u => u.admin); if (ad) $("prj-ap").value = ad.email;
  $("prj-send-name").textContent = p.name; $("prj-send").hidden = false; $("prj-send").scrollIntoView({ block: "nearest" });
}
async function prjSendGo() {
  if (prjBusy || !prjSendId) return;
  prjBusy = true; prjSay("جار الإرسال…");
  try { await prjCall("submit_my_project", { p_id: prjSendId, p_reviewer: $("prj-rv").value, p_approver: $("prj-ap").value });
    $("prj-send").hidden = true; prjSendId = null; prjSay("أرسل المشروع للمراجعة. يتقفل حتى يعتمد أو يرجع إليك."); prjBusy = false; await prjLoad(); return; }
  catch (e) { prjSay(prjErr(e), true); }
  prjBusy = false;
}
async function prjGov(fn, args, okMsg) {
  if (prjBusy) return false;
  prjBusy = true; prjSay("جار التنفيذ…");
  try { const r = await prjCall(fn, args); prjSay(okMsg); prjBusy = false; await prjLoad(); await prjRevLoad(); return r || true; }
  catch (e) { prjSay(prjErr(e), true); }
  prjBusy = false; return false;
}
async function prjRevLoad() {
  try { const r = await prjCall("list_review_projects"); REV = Array.isArray(r) ? r.filter(p => !p.sector || p.sector === "health") : []; }
  catch (e) { REV = []; }
  prjRevDraw();
}
function prjRevDraw() {
  const box = $("prj-rev"); if (!box) return;
  box.hidden = !REV.length;
  $("prj-rev-h").textContent = prjT(isAdmin() ? "مشاريع المستخدمين: المراجعة والاعتماد" : "مطلوب مني مراجعته أو اعتماده");
  const wait = REV.filter(p => p.role !== "seen").length;
  $("prj-rev-n").textContent = wait ? (prjEN() ? `${wait} waiting for you` : `بانتظارك ${wait}`) : "";
  $("prj-rev-rows").innerHTML = REV.map(p => { const id = Number(p.id), B = (a, t, g) => `<button type="button" class="btn${g ? " ghost" : ""}" data-pr="${a}" data-id="${id}">${t}</button>`;
    return `<tr><td class="pn" data-no-tr>${esc(p.name || "")}</td><td data-no-tr>${esc(p.owner || "")}</td><td>${esc(p.type || "")}</td><td class="n">${fmt(Number(p.total) || 0)}</td><td>${prjBadge(p)}</td>
      <td><div class="acts">${B("view", "عرض في الحاسبة")}${p.role === "review" ? B("ok", "تمت المراجعة") + B("back", "إرجاع للمعد", 1) : p.role === "approve" ? B("ok", "اعتماد التقدير") + B("back", "إرجاع للمعد", 1) : ""}${isAdmin() && p.status === "approved" ? B("reopen", "إعادة فتح", 1) : ""}${B("log", "السجل", 1)}</div></td></tr>`; }).join("");
}
async function prjRevView(id) {
  const p = REV.find(x => Number(x.id) === id); if (!p || prjBusy) return;
  if (!confirm(prjT("عرض المشروع في الحاسبة يستبدل المدخلات الحالية. المشروع للاطلاع ولا يعدل من حسابك. هل تريد المتابعة؟") + "\n\n" + p.name)) return;
  prjBusy = true; prjSay("جار فتح المشروع…");
  try {
    const r = await prjCall("get_review_project", { p_id: id }), o = prjInputs(r && r.inputs, r && r.totals && r.totals.typeEn);
    if (!o) throw new Error("bad_inputs");
    inp = o; prjCur = null; prjBase = null; prjRO = { id, name: r.name, owner: r.owner };
    syncInputs(); save(KEY_I, inp); renderCalc(); renderRef(); renderBrk(); renderAssumptions();
    prjSay(""); prjBusy = false; showTab("calc"); return;
  } catch (e) { prjSay(/bad_inputs/.test(e && e.message) ? "تعذر فتح المشروع لأن بياناته لا تتوافق مع هذا الإصدار." : prjErr(e), true); }
  prjBusy = false;
}
const PRJ_ACT = { create: "إنشاء المشروع", save: "حفظ تعديلات", rename: "إعادة تسمية", actual: "السعر الفعلي", submit: "إرسال للمراجعة", withdraw: "سحب من المراجعة",
  reviewed: "تمت المراجعة", approved: "اعتماد التقدير", returned: "إرجاع للمعد", reopened: "إعادة فتح", version: "إصدار جديد", delete: "حذف" };
async function prjLogOpen(id, name) {
  try {
    const L = await prjCall("get_project_log", { p_id: id }), df = new Intl.DateTimeFormat(prjEN() ? "en-GB" : "ar-u-ca-gregory-nu-latn", { dateStyle: "medium", timeStyle: "short" });
    const v = x => x == null ? "" : typeof x === "number" ? fmt(x) : typeof x === "object" ? JSON.stringify(x).slice(0, 60) : String(x).slice(0, 60);
    $("prj-log-name").textContent = name || "";
    $("prj-log-rows").innerHTML = (Array.isArray(L) ? L : []).map(l => { const d = l.detail || {}, ch = Array.isArray(d.changes) ? d.changes : [];
      const det = [l.note ? esc(l.note) : "", d.total != null ? `${prjEN() ? "Total" : "الإجمالي"} <span class="num">${fmt(Number(d.total) || 0)}</span>` : "",
        d.admin ? esc(prjT("بصلاحية الأدمن")) : "", d.from && d.to ? `${esc(d.from)} ← ${esc(d.to)}` : ""].filter(Boolean).join("، ")
        + (ch.length ? `<ul class="prj-log-ch" data-no-tr>${ch.slice(0, 60).map(c => `<li>${esc(prjPathLabel(c.p))}: ${esc(v(c.a))} ← ${esc(v(c.b))}</li>`).join("")}${ch.length > 60 ? `<li>… ${ch.length - 60}</li>` : ""}</ul>` : "");
      return `<tr><td>${esc((() => { try { return df.format(new Date(l.at)); } catch (e) { return ""; } })())}</td><td data-no-tr>${esc(l.by || "")}</td><td>${esc(prjT(PRJ_ACT[l.action] || l.action))}</td><td>${det}</td></tr>`; }).join("")
      || `<tr><td colspan="4" class="hint">${prjT("لا توجد حركات مسجلة بعد.")}</td></tr>`;
    $("prj-log").hidden = false; $("prj-log").scrollIntoView({ block: "nearest" });
  } catch (e) { prjSay(prjErr(e), true); }
}
async function prjCompare() {
  if (prjPick.length !== 2 || prjBusy) return;
  // the two projects in the order they appear in the full list (newest first), whatever the current filter
  const ids = PRJ.map(p => Number(p.id)).filter(id => prjPick.includes(id));
  if (ids.length !== 2) return;
  prjBusy = true; prjSay("جار تجهيز المقارنة…");
  try {
    const [a, b] = await Promise.all(ids.map(id => prjCall("get_my_project", { p_id: id })));
    prjCmpDraw(a, b); prjSay("");
  } catch (e) { prjSay(prjErr(e), true); }
  prjBusy = false;
}
// one model of the comparison, used by the screen, the Excel file and the print page
function prjModel(a, b) {
  const ta = (a && a.totals) || {}, tb = (b && b.totals) || {};
  const txt = v => v == null || v === "" ? "" : String(v);
  const info = [["الدولة", "country"], ["نوع المشروع", "type"], ["عدد الوحدات", "units", 1], ["المساحة المعتمدة (م²)", "area", 1], ["نطاق العمل", "pkg"],
    ["نوع العمل", "scope"], ["مستوى التسعير", "level"], ["الموقع", "loc"], ["سنة التنفيذ", "year"], ["التشغيل", "ops"]];
  const num = (lab, x, y, has, total) => {
    const d = (isFinite(x) && isFinite(y)) ? y - x : null;
    return { lab, num: true, x, y, hx: has[0], hy: has[1], d, pc: d != null && x ? d / x : null, total: !!total };
  };
  const inRows = info.map(([lab, key, isNum]) => isNum ? num(lab, Number(ta[key]) || 0, Number(tb[key]) || 0, [1, 1])
    : { lab, num: false, x: txt(ta[key]), y: txt(tb[key]), same: txt(ta[key]) === txt(tb[key]) });
  const la = Array.isArray(ta.lines) ? ta.lines : [], lb = Array.isArray(tb.lines) ? tb.lines : [];
  const keys = [...new Set(la.map(l => l.k).concat(lb.map(l => l.k)))];
  const order = prjKeys.concat(["opA", "op", "grand"]);
  keys.sort((p, q) => order.indexOf(p) - order.indexOf(q));
  const costRows = keys.map(key => {
    const x = la.find(l => l.k === key), y = lb.find(l => l.k === key), row = ROWS.find(r => r[1] === key);
    const lab = key === "perUnit" ? "سعر الوحدة (ر.س)" : row ? row[0] : String((x || y).ar || key);
    return num(lab, x ? Number(x.v) || 0 : 0, y ? Number(y.v) || 0 : 0, [!!x, !!y], key === "grand" || key === "total");
  });
  return { a: { name: String((a && a.name) || ""), note: typeof ta.note === "string" ? ta.note : "" },
           b: { name: String((b && b.name) || ""), note: typeof tb.note === "string" ? tb.note : "" }, inRows, costRows };
}
const prjSign = d => d > 0 ? "+" : d < 0 ? "−" : "";
const prjPc = pc => pc == null ? "" : prjSign(pc) + Math.abs(Math.round(pc * 1000) / 10) + "%";
function prjRowsHtml(M) {
  const row = r => {
    if (!r.num) return `<tr class="${r.same ? "" : "diff"}"><td>${esc(r.lab)}</td><td>${esc(r.x)}</td><td>${esc(r.y)}</td><td class="n">${r.same ? "مطابق" : "مختلف"}</td><td></td></tr>`;
    const cls = r.d > 0 ? "pos" : r.d < 0 ? "neg" : "";
    return `<tr class="${r.total ? "total" : ""}"><td>${esc(r.lab)}</td><td class="n">${r.hx ? fmt(r.x) : "غير مشمول"}</td><td class="n">${r.hy ? fmt(r.y) : "غير مشمول"}</td>` +
      `<td class="n ${cls}"><span dir="ltr">${r.d == null ? "" : prjSign(r.d) + fmt(Math.abs(r.d))}</span></td><td class="n ${cls}"><span dir="ltr">${prjPc(r.pc)}</span></td></tr>`;
  };
  let h = `<thead><tr><th scope="col">البند</th><th scope="col" data-no-tr>${esc(M.a.name)}</th><th scope="col" data-no-tr>${esc(M.b.name)}</th><th scope="col" class="n">الفرق</th><th scope="col" class="n">نسبة الفرق</th></tr></thead><tbody>`;
  h += `<tr class="grp"><td colspan="5">المدخلات الرئيسية</td></tr>` + M.inRows.map(row).join("");
  if (M.a.note || M.b.note) h += `<tr><td>ملاحظة</td><td data-no-tr style="white-space:pre-line">${esc(M.a.note)}</td><td data-no-tr style="white-space:pre-line">${esc(M.b.note)}</td><td></td><td></td></tr>`;
  h += `<tr class="grp"><td colspan="5">بنود التكلفة (ر.س)</td></tr>` + M.costRows.map(row).join("");
  return h + "</tbody>";
}
function prjCmpDraw(a, b) {
  prjPair = [a, b];
  $("prj-cmp-t").innerHTML = prjRowsHtml(prjModel(a, b));
  $("prj-cmp").hidden = false;
  $("prj-cmp").scrollIntoView({ behavior: "smooth", block: "start" });
}
const PRJ_FOOT = "الفرق هو قيمة المشروع الثاني ناقص قيمة المشروع الأول، والنسبة منسوبة إلى المشروع الأول. التكاليف لنطاق العمل المختار في كل مشروع عند حفظه.";
const prjSub = () => prjEN() ? `Healthcare Cost Estimator, issued ${todayISO()}, amounts in Saudi riyals` : `Healthcare Cost Estimator، تاريخ الإخراج ${todayISO()}، المبالغ بالريال السعودي`;
const prjFile = (M, ext) => ((prjEN() ? `Comparison ${M.a.name} vs ${M.b.name} ` : `مقارنة ${M.a.name} مع ${M.b.name} `) + todayISO())
  .replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 140) + ext;
// Excel: built in the browser from the two saved records only
function prjCmpReport(M) {
  const sh = sheetBuilder("مقارنة مشروعين", [38, 26, 26, 18, 14]), keep = [];
  const own = (v, st) => { const c = [v, st]; keep.push([c, v]); return c; };   // user text, never translated
  sh.full("مقارنة مشروعين", "c_title", 30);
  sh.full(prjSub(), "subtitle", 22);
  sh.blank();
  sh.add([["البند", "c_hdr"], own(M.a.name, "c_hdr"), own(M.b.name, "c_hdr"), ["الفرق", "c_gold"], ["نسبة الفرق", "c_gold"]], 34);
  const put = r => {
    if (!r.num) { const st = r.same ? ["c_lbl", "c_txt", "c_same"] : ["c_dl", "c_dt", "c_dc"];
      sh.add([[r.lab, st[0]], [r.x, st[1]], [r.y, st[1]], [r.same ? "مطابق" : "مختلف", st[2]], [null, st[2]]]); return; }
    const st = r.total ? ["c_tl", "c_tn", "c_td", "c_tp"] : ["c_lbl", "c_num", "c_dif", "c_pct"];
    sh.add([[r.lab, st[0]], [r.hx ? r.x : "غير مشمول", r.hx ? st[1] : "c_same"], [r.hy ? r.y : "غير مشمول", r.hy ? st[1] : "c_same"], [r.d, st[2]], [r.pc, st[3]]]);
  };
  sh.full("المدخلات الرئيسية", "c_sec", 22);
  M.inRows.forEach(put);
  if (M.a.note || M.b.note) sh.add([["ملاحظة", "c_lbl"], own(M.a.note, "c_txt"), own(M.b.note, "c_txt"), [null, "c_same"], [null, "c_same"]], 36);
  sh.full("بنود التكلفة (ر.س)", "c_sec", 22);
  M.costRows.forEach(put);
  sh.blank();
  sh.full(PRJ_FOOT, "note", 30);
  sh.landscape = false;
  return { rep: { filename: prjFile(M, ".xlsx"), title: "مقارنة مشروعين", sheets: [sh] }, keep };
}
function prjExcel() {
  if (!prjPair) return;
  try {
    const M = prjModel(prjPair[0], prjPair[1]), { rep, keep } = prjCmpReport(M);
    const out = (window.__trReport || (x => x))(rep);
    keep.forEach(([c, v]) => { c[0] = v; });
    saveBlob(XL.build(out), out.filename);
    prjSay("تم حفظ ملف Excel للمقارنة.");
  } catch (e) { console.error("HFCE: comparison workbook failed", e); prjSay("تعذر إنشاء ملف Excel للمقارنة.", true); }
}
// print page: an A4 sheet in the programme colours, printed from the browser (Save as PDF)
function prjPrintHtml(M) {
  return `<div class="pp"><div class="pp-band"><div class="pp-h" role="heading" aria-level="1">مقارنة مشروعين</div><p>${esc(prjSub())}</p></div>
    <div class="pp-meta"><div><b data-no-tr>${esc(M.a.name)}</b><span data-no-tr>${esc(M.a.note)}</span></div><div><b data-no-tr>${esc(M.b.name)}</b><span data-no-tr>${esc(M.b.note)}</span></div></div>
    <table>${prjRowsHtml(M)}</table><p class="pp-foot">${esc(PRJ_FOOT)}</p></div>`;
}
function prjPrint() {
  if (!prjPair) return;
  let box = $("prj-print");
  if (!box) { box = document.createElement("div"); box.id = "prj-print"; document.body.appendChild(box); }
  box.setAttribute("dir", prjEN() ? "ltr" : "rtl");
  box.innerHTML = prjPrintHtml(prjModel(prjPair[0], prjPair[1]));
  const done = () => { document.body.classList.remove("prj-printing"); window.removeEventListener("afterprint", done); };
  document.body.classList.add("prj-printing");
  window.addEventListener("afterprint", done);
  // print on the next task, after the English translation of the new box has run; mobile print does not block, so the fallback is long
  setTimeout(() => { try { window.print(); } finally { setTimeout(done, 60000); } }, 50);
}
$("prj-form").addEventListener("submit", e => { e.preventDefault(); prjSave(true); });
$("prj-upd").addEventListener("click", () => { if (prjCur) prjSave(false); });
$("prj-refresh").addEventListener("click", () => { prjSay(""); prjLoad(); });
$("prj-cmp-btn").addEventListener("click", prjCompare);
$("prj-cmp-close").addEventListener("click", () => { $("prj-cmp").hidden = true; });
$("prj-xl").addEventListener("click", prjExcel);
$("prj-note").placeholder = prjT("مثال: بديل بعدد أسرة أقل لتقليل التكلفة");   // the translator skips textarea attributes
$("prj-pdf").addEventListener("click", prjPrint);
$("prj-q").addEventListener("input", prjDraw);
$("prj-sort").addEventListener("change", prjDraw);
$("prj-type").addEventListener("change", prjDraw);
$("prj-rows").addEventListener("change", e => {
  if (!e.target.matches("input[type=checkbox]")) return;
  const id = +e.target.value;
  prjPick = prjPick.filter(x => x !== id);
  if (e.target.checked) { prjPick.push(id); if (prjPick.length > 2) prjPick.shift(); }
  document.querySelectorAll("#prj-rows input[type=checkbox]").forEach(c => { c.checked = prjPick.includes(+c.value); });
  prjSel();
});
$("prj-rows").addEventListener("click", e => {
  const b = e.target.closest("button[data-pa]"); if (!b) return;
  const id = +b.dataset.id, act = b.dataset.pa;
  if (act === "act") prjActual(id); else if (act === "open") prjOpen(id); else if (act === "dup") prjDuplicate(id); else if (act === "ren") prjRename(id); else if (act === "del") prjDelete(id);
  else if (act === "send") prjSendOpen(id);
  else if (act === "wd") { if (confirm(prjT("سحب المشروع من المراجعة يرجعه مسودة تعدل عليها. هل تريد المتابعة؟"))) prjGov("withdraw_my_project", { p_id: id }, "رجع المشروع مسودة."); }
  else if (act === "ver") prjGov("new_version_my_project", { p_id: id }, "فتح إصدار جديد من المشروع كمسودة، والإصدار المعتمد باق كما هو.");
  else if (act === "log") { const p = PRJ.find(x => Number(x.id) === id); prjLogOpen(id, p && p.name); }
});
$("prj-send-x").addEventListener("click", () => { $("prj-send").hidden = true; prjSendId = null; });
$("prj-send-go").addEventListener("click", prjSendGo);
$("prj-log-x").addEventListener("click", () => { $("prj-log").hidden = true; });
$("prj-rev-rows").addEventListener("click", e => {
  const b = e.target.closest("button[data-pr]"); if (!b) return;
  const id = +b.dataset.id, act = b.dataset.pr, p = REV.find(x => Number(x.id) === id);
  if (act === "view") return prjRevView(id);
  if (act === "log") return prjLogOpen(id, p && p.name);
  if (act === "ok") { if (confirm(prjT(p && p.role === "approve" ? "اعتماد التقدير؟ يتقفل المشروع بعد الاعتماد." : "تأكيد انتهاء المراجعة وإرسال المشروع للمعتمد؟"))) prjGov("decide_project", { p_id: id, p_ok: true, p_note: "" }, p && p.role === "approve" ? "اعتمد المشروع." : "انتهت المراجعة وأرسل المشروع للمعتمد."); return; }
  if (act === "back") { const n = prompt(prjT("سبب الإرجاع للمعد:"), ""); if (n == null) return; prjGov("decide_project", { p_id: id, p_ok: false, p_note: n }, "رجع المشروع للمعد بالملاحظة."); return; }
  if (act === "reopen") { const n = prompt(prjT("سبب إعادة فتح المشروع المعتمد:"), ""); if (n == null) return; prjGov("admin_reopen_project", { p_id: id, p_note: n }, "أعيد فتح المشروع مسودة."); }
});
window.addEventListener("online", () => { if (!$("p-prj").hidden) prjLoad(); });
window.addEventListener("offline", () => { if (!$("p-prj").hidden) prjOff(prjErr({ code: "offline" })); });

// shared helpers for the education pricer page (js/hfce-edu.js)
window.__eduHost = { A: () => A, D: DEFAULTS, idxState, idxRefresh, XL, sheetBuilder, saveBlob, tbGetTpl, tbFill, tbDocx, tbFloors, todayISO, boe: boeEduBlob, DX, bkGen, CS_TXT, prjErr, prjNote, prjDiff, prjBadge, xlBrand, xlFoot, ART,
  wkPrice, conf: { of: cfOf, tag: cfTag, src: cfSrc, links: cfLinks }, cf: { book: cfBook, read: cfReadXlsx, parse: cfParse, price: cfPriceMap, share: cfShare, live: cfLive, meth: CF_METH, status: cfStatusHtml, result: cfResultHtml } };
/* ---------------- boot ---------------- */
document.documentElement.setAttribute("dir", "rtl");
buildInputs(); syncInputs(); renderCalc(); renderRef(); renderBrk(); renderAssumptions();
try { const t = localStorage.getItem("hcp-yemen-tab"); if (t && $("p-" + t)) showTab(t); } catch (e) {}
}
