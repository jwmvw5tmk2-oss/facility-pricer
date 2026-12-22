/* Roads section: new roads and rehabilitation of existing roads, priced for the programme's Engineer's Estimate form.
   Quantities come from the cross-section, the length and the pavement design (TRL Road Note 31, 5th edition, and the ERA
   low-volume roads manual for gravel roads), read from the protected reference data (data.roads). Every unit rate is entered
   with its evidence (quotation, awarded contract, price analysis or historical rate), its source and date, or is built up from
   its resources; an item without a rate stays a visible gap, never a zero or a foreign price. Engineering supervision, utility
   relocation and contingencies are separate lines, as the form requires, and the estimate excludes taxes. Per-km benchmarks
   (ROCKS) and bridge rates abroad are comparison only, outside the total. */
(function () {
  "use strict";
  const R1 = v => Math.round(v * 10) / 10, num = v => (v === "" || v == null || !isFinite(+v)) ? 0 : +v;

  // groups of the bill, in the order of the form
  const GRP = {
    gen: { ar: "المتطلبات العامة", en: "General requirements" },
    ew: { ar: "الأعمال الترابية", en: "Earthworks" },
    pv: { ar: "طبقات الرصف", en: "Pavement layers" },
    dr: { ar: "التصريف والعبارات", en: "Drainage and culverts" },
    st: { ar: "المنشآت والجدران", en: "Structures and walls" },
    sf: { ar: "السلامة المرورية وأثاث الطريق", en: "Road safety and furniture" },
    rh: { ar: "أعمال التأهيل", en: "Rehabilitation works" }
  };
  const GORD = ["gen", "ew", "pv", "rh", "dr", "st", "sf"];

  // pavement materials of RN 31 (Key 4 and Key 5 names as in the charts)
  const MAT = {
    "AC/HRA": { ar: "طبقة سطحية خرسانة إسفلتية AC/HRA", en: "Asphalt concrete wearing course AC/HRA", u: "m2", bit: 1 },
    "DBM": { ar: "طبقة أساس إسفلتية DBM", en: "Dense bitumen macadam base DBM", u: "m2", bit: 1 },
    "DBST": { ar: "معالجة سطحية مزدوجة DBST", en: "Double bituminous surface treatment DBST", u: "m2", bit: 1 },
    "GB1": { ar: "طبقة أساس حبيبية GB1", en: "Granular base GB1", u: "m3" },
    "GB2": { ar: "طبقة أساس حبيبية GB2", en: "Granular base GB2", u: "m3" },
    "GB3": { ar: "طبقة أساس حبيبية GB3", en: "Granular base GB3", u: "m3" },
    "GB1/BSM": { ar: "طبقة أساس حبيبية GB1 أو معالجة بالبيتومين BSM", en: "Granular base GB1 or bitumen-stabilised BSM", u: "m3" },
    "GS2": { ar: "طبقة تحت أساس حبيبية GS2", en: "Granular subbase GS2", u: "m3" },
    "CB1": { ar: "طبقة تحت أساس معالجة بالإسمنت CB1", en: "Cement-bound subbase CB1", u: "m3" },
    "GC": { ar: "طبقة تحسين التربة GC", en: "Capping layer GC", u: "m3" },
    "G15": { ar: "طبقة سطحية حصوية G15", en: "Gravel wearing course G15", u: "m3" },
    "طبقة 2": { ar: "طبقة رصف 2 حسب Key 5 من RN 31", en: "Pavement layer 2 per RN 31 Key 5", u: "m3" },
    "طبقة 3": { ar: "طبقة رصف 3 حسب Key 5 من RN 31", en: "Pavement layer 3 per RN 31 Key 5", u: "m3" },
    "طبقة 4": { ar: "طبقة رصف 4 حسب Key 5 من RN 31", en: "Pavement layer 4 per RN 31 Key 5", u: "m3" }
  };
  const UNIT = { m: { ar: "م", en: "m" }, m2: { ar: "م²", en: "m2" }, m3: { ar: "م³", en: "m3" }, no: { ar: "عدد", en: "No." }, ls: { ar: "مقطوع", en: "LS" }, km: { ar: "كم", en: "km" } };

  // items entered by quantity (per km or in total), each with its group
  const INQ = [
    ["gen", "mob", "تجهيز الموقع والتعبئة وإزالتها", "Mobilisation and demobilisation", "ls"],
    ["ew", "cut", "حفر عادي", "Common excavation", "m3", 1],
    ["ew", "rock", "حفر صخري", "Rock excavation", "m3", 1],
    ["ew", "fill", "ردم من مواد الحفر أو مواد مستعارة", "Embankment fill", "m3", 1],
    ["dr", "pipe", "عبارات أنبوبية", "Pipe culverts", "m"],
    ["dr", "box", "عبارات صندوقية", "Box culverts", "m"],
    ["dr", "ditch", "قنوات جانبية مبطنة", "Lined side ditches", "m"],
    ["st", "bridge", "جسر، مساحة السطح الكاملة", "Bridge, full deck area", "m2"],
    ["st", "wall", "جدران ساندة خرسانية", "Concrete retaining walls", "m3"],
    ["st", "gabion", "جدران جابيون", "Gabion walls", "m3"],
    ["sf", "mark", "دهان خطوط الطريق", "Road marking", "m"],
    ["sf", "sign", "لوحات مرورية", "Traffic signs", "no"],
    ["sf", "guard", "حواجز حماية معدنية", "Steel guardrail", "m"],
    ["sf", "kerb", "بردورات", "Kerbs", "m"],
    ["sf", "walk", "أرصفة مشاة", "Sidewalks", "m2"],
    ["sf", "light", "أعمدة إنارة", "Street lighting columns", "no"]
  ];
  const INQK = {}; INQ.forEach(r => { INQK[r[1]] = r; });

  // the pavement design for the inputs: chart cell from the traffic and foundation classes, the capping layer of Key 3
  // for a weak subgrade, or the ERA gravel layer for a gravel road
  function design(E, D) {
    const r = D && D.rn31, out = { layers: [], gaps: [], basis: [] };
    if (!r) { out.gaps.push(["لا توجد بيانات الرصف المرجعية", "No pavement reference data"]); return out; }
    if (E.surf === "gravel") {
      const t = num(E.gwc) > 0 ? num(E.gwc) : (D.era && D.era.g15) || 0;
      if (num(E.gwc) > 0) out.basis.push(["سماكة الطبقة الحصوية مدخلة للمشروع", "Gravel layer thickness entered for the project"]);
      else out.basis.push([`${t} مم من G15 للطرق الحصوية الثانوية، ERA Part B الفقرة 6.3.2`, `${t} mm G15 for minor gravel roads, ERA Part B 6.3.2`]);
      if (t > 0) out.layers.push(["G15", t]);
      return out;
    }
    const ch = r.ch && r.ch[E.chart];
    if (!ch) { out.gaps.push(["اللوحة المختارة غير موجودة في البيانات المرجعية", "The selected chart is not in the reference data"]); return out; }
    if (/^F/.test(E.chart)) {
      const sg = { S1: "S12", S2: "S12", S3: "S34", S4: "S34", S5: "S56", S6: "S56" }[E.sg] || "S34", cell = ch.c[sg + "|" + E.lt];
      if (!cell) { out.gaps.push(["لا توجد خلية في اللوحة لهذه الحركة والتربة", "No chart cell for this traffic and subgrade"]); return out; }
      cell.forEach(([m, mm]) => out.layers.push([m, mm]));
      out.basis.push([`RN 31 اللوحة ${E.chart === "F1" ? "LVR1" : "LVR2"}، التربة ${E.sg}، الحركة ${E.lt}`, `RN 31 chart ${E.chart === "F1" ? "LVR1" : "LVR2"}, subgrade ${E.sg}, traffic ${E.lt}`]);
      return out;
    }
    // foundation class: S3 to S6 give F1 to F4 directly (Key 2); a weaker subgrade takes a Key 3 capping layer
    const FS = { S3: "F1", S4: "F2", S5: "F3", S6: "F4" };
    let F = FS[E.sg];
    if (E.sg === "S1") { out.gaps.push(["التربة S1 تحتاج تصميم تأسيس خاص، وصفوفها في Key 3 غير متحقق منها", "Subgrade S1 needs a specific foundation design; its Key 3 rows are not verified"]); return out; }
    if (E.sg === "S2" || num(E.cap) > 0) {
      const opts = (r.k3 || []).filter(k => k[0] === E.sg), k = opts[num(E.cap) > 0 ? num(E.cap) - 1 : 0] || opts[0];
      if (E.sg === "S2" && !k) { out.gaps.push(["لا يوجد خيار تأسيس متحقق للتربة S2", "No verified foundation option for S2"]); return out; }
      if (k) { out.layers.push([k[1], k[2], 1]); F = k[3]; out.basis.push([`Key 3: ${k[1]} ${k[2]} مم على التربة ${k[0]} يعطي ${k[3]}`, `Key 3: ${k[1]} ${k[2]} mm on ${k[0]} gives ${k[3]}`]); }
    }
    const cell = ch.c[F + "|" + E.tc];
    if (!cell) { out.gaps.push([`لا توجد خلية في اللوحة ${E.chart} للحركة ${E.tc} والتأسيس ${F}، اختر لوحة أخرى`, `No cell in chart ${E.chart} for ${E.tc} and ${F}; choose another chart`]); return out; }
    cell.forEach(([m, mm]) => out.layers.push([m, mm]));
    out.basis.unshift([`RN 31 اللوحة ${E.chart}، الحركة ${E.tc}، التأسيس ${F}`, `RN 31 chart ${E.chart}, traffic ${E.tc}, foundation ${F}`]);
    out.F = F;
    return out;
  }

  // widths of the cross-section: bituminous layers and the prime coat on the paved width, granular layers and the capping
  // on the formation width (carriageway and all shoulders)
  function widths(E) {
    const cw = num(E.lanes) * num(E.lw), ps = num(E.psh), gs = num(E.gsh);
    return { cw, paved: cw + 2 * ps, form: cw + 2 * ps + 2 * gs };
  }

  // the bill for the inputs: each line { id, g, ar, en, u, q, q0, basis, ovr }
  function build(E, D) {
    const L = num(E.len) * 1000, W = widths(E), lines = [], gaps = [], push = l => { l.q0 = l.q; lines.push(l); };
    const dsn = E.kind === "new" ? design(E, D) : { layers: [], gaps: [], basis: [] };
    dsn.gaps.forEach(g => gaps.push(g));
    if (E.kind === "new") {
      let bitL = 0;
      dsn.layers.forEach(([m, mm, cap], i) => {
        const M = MAT[m] || { ar: m, en: m, u: "m3" }, onPaved = !!M.bit, w = onPaved ? W.paved : W.form, area = w * L;
        const id = "pv_" + m.replace(/\W+/g, "") + "_" + (mm || 0);
        if (M.u === "m2") {
          push({ id, g: "pv", ar: M.ar + (mm ? ` بسماكة ${mm} مم` : ""), en: M.en + (mm ? `, ${mm} mm` : ""), u: "m2", q: area,
            basis: [`${R1(w)} م عرض مرصوف × ${R1(L)} م`, `${R1(w)} m paved width × ${R1(L)} m`], mat: m, mm });
          if (m !== "DBST") bitL++;
        } else {
          if (!(mm > 0)) { gaps.push([`سماكة ${M.ar} غير مذكورة في اللوحة`, `Thickness of ${M.en} not given in the chart`]); return; }
          push({ id, g: "pv", ar: M.ar + ` بسماكة ${mm} مم`, en: M.en + `, ${mm} mm`, u: "m3", q: area * mm / 1000,
            basis: [`${R1(w)} م عرض التكوين × ${R1(L)} م × ${mm} مم`, `${R1(w)} m formation width × ${R1(L)} m × ${mm} mm`], mat: m, mm });
        }
      });
      // prime coat on the top granular layer under any bituminous surfacing, tack coat between new bituminous layers
      if (E.surf !== "gravel" && dsn.layers.some(l => (MAT[l[0]] || {}).bit)) {
        push({ id: "prime", g: "pv", ar: "رش طبقة Prime coat", en: "Prime coat", u: "m2", q: W.paved * L, sp: "prime",
          basis: [`${R1(W.paved)} م × ${R1(L)} م على سطح الأساس الحبيبي`, `${R1(W.paved)} m × ${R1(L)} m on the granular base`] });
        if (bitL > 1) push({ id: "tack", g: "pv", ar: "رش طبقة Tack coat بين الطبقات الإسفلتية الجديدة", en: "Tack coat between new asphalt layers", u: "m2", q: W.paved * L * (bitL - 1), sp: "tack_new",
          basis: [`${bitL - 1} سطح × ${R1(W.paved)} م × ${R1(L)} م`, `${bitL - 1} interface × ${R1(W.paved)} m × ${R1(L)} m`] });
      }
      if (W.form > 0) push({ id: "clear", g: "ew", ar: "تنظيف الموقع وإزالة الشجيرات", en: "Clearing and grubbing", u: "m2", q: W.form * L, basis: [`${R1(W.form)} م × ${R1(L)} م`, `${R1(W.form)} m × ${R1(L)} m`] });
      if (W.form > 0) push({ id: "subg", g: "ew", ar: "تجهيز ودمك سطح التربة الطبيعية", en: "Subgrade preparation and compaction", u: "m2", q: W.form * L, basis: [`${R1(W.form)} م × ${R1(L)} م`, `${R1(W.form)} m × ${R1(L)} m`] });
    } else {
      // rehabilitation: a homogeneous section, by the condition survey, or by two scenarios (surface and structural) without one
      const A = W.paved * L, sc = E.scn === "str" ? "str" : "sur", deep = sc === "str" ? A * num(E.rdeep) / 100 : 0;
      if (num(E.rpot) > 0) push({ id: "r_pot", g: "rh", ar: "ترقيع الحفر Potholes", en: "Pothole patching", u: "m2", q: (A - deep) * num(E.rpot) / 100,
        basis: [`${num(E.rpot)}% من المساحة خارج الإصلاح العميق`, `${num(E.rpot)}% of the area outside the deep repair`] });
      if (num(E.rcrk) > 0) push({ id: "r_crk", g: "rh", ar: "سد الشقوق", en: "Crack sealing", u: "m", q: num(E.rcrk) * num(E.len), basis: [`${num(E.rcrk)} م لكل كم`, `${num(E.rcrk)} m per km`] });
      if (sc === "str") {
        if (deep > 0) push({ id: "r_deep", g: "rh", ar: "إصلاح عميق للرصف شامل الأساس", en: "Deep pavement repair including the base", u: "m2", q: deep, basis: [`${num(E.rdeep)}% من المساحة المرصوفة`, `${num(E.rdeep)}% of the paved area`] });
        if (num(E.rmill) > 0) push({ id: "r_mill", g: "rh", ar: `كشط الطبقة الإسفلتية بسماكة ${num(E.rmill)} مم`, en: `Asphalt milling, ${num(E.rmill)} mm`, u: "m2", q: A, basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
      }
      const ov = num(sc === "str" ? E.rovs : E.rovf);
      if (ov > 0) {
        push({ id: "r_ov", g: "rh", ar: `طبقة تسوية وتغطية إسفلتية بسماكة ${ov} مم`, en: `Asphalt overlay, ${ov} mm`, u: "m2", q: A, basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
        const milled = sc === "str" && num(E.rmill) > 0, sp = milled ? "tack_mill" : "tack_old";
        push({ id: "r_tack", g: "rh", ar: milled ? "رش Tack coat على سطح مكشوط" : "رش Tack coat على إسفلت قائم", en: milled ? "Tack coat on a milled surface" : "Tack coat on existing asphalt", u: "m2", q: A, sp,
          basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
      } else if (E.rseal) push({ id: "r_seal", g: "rh", ar: "إعادة معالجة سطحية DBST", en: "DBST reseal", u: "m2", q: A, basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
    }
    // quantities entered per km (earthworks) or in total (everything else)
    INQ.forEach(([g, id, ar, en, u, perKm]) => {
      const v = num((E.inq || {})[id]); if (!(v > 0)) return;
      push({ id, g, ar, en, u, q: perKm ? v * num(E.len) : v, basis: perKm ? [`${v} ${UNIT[u].ar} لكل كم × ${num(E.len)} كم`, `${v} ${u} per km × ${num(E.len)} km`] : [`كمية مدخلة للمشروع`, `Quantity entered for the project`] });
    });
    // quantity overrides with a reason
    lines.forEach(l => { const o = (E.qo || {})[l.id]; if (o && isFinite(+o.q) && +o.q >= 0) { l.q = +o.q; l.ovr = o.r || ""; } });
    lines.sort((a, b) => GORD.indexOf(a.g) - GORD.indexOf(b.g));
    return { lines, gaps, dsn, W, L };
  }

  // spray rate range of UFGS 32 12 13 for a surface key, and its middle as a starting consumption
  function spray(D, k) { const s = ((D && D.spray) || []).find(x => x[0] === k); if (!s) return null; const lo = s[3] != null ? s[3] : s[5], hi = s[4] != null ? s[4] : s[6]; return { lo, hi, mid: Math.round((lo + hi) / 2 * 100) / 100, ar: s[1], en: s[2] }; }

  // the unit rate of a line: a price analysis when every row is priced, otherwise the rate entered with its evidence
  const EV = { quote: { ar: "عرض سعر", en: "Quotation" }, award: { ar: "عقد مرسى", en: "Awarded contract" }, anal: { ar: "تحليل سعر", en: "Price analysis" }, hist: { ar: "سعر تاريخي", en: "Historical rate" } };
  function rateOf(E, l, D) {
    const an = (E.an || {})[l.id];
    if (Array.isArray(an) && an.length) {
      const rows = an.map(r => ({ ...r, q: num(r.q), p: r.p === "" || r.p == null ? null : num(r.p) }));
      const miss = rows.filter(r => r.p == null || !(r.q > 0)).length;
      if (!miss) return { p: rows.reduce((a, r) => a + r.q * r.p, 0), k: "anal", rows, src: rows.map(r => r.s).filter(Boolean).join("، ") };
      return { p: null, k: "anal", rows, miss };
    }
    const r = (E.rt || {})[l.id];
    if (r && r.p !== "" && r.p != null && isFinite(+r.p) && +r.p >= 0) return { p: +r.p, k: EV[r.k] ? r.k : "quote", src: r.s || "", d: r.d || "", v: num(r.v) };
    return { p: null };
  }
  // default analysis rows for the spray coats: the bitumen consumption from UFGS (the middle of the range) and the spraying
  function anDefault(l, D) {
    if (!l.sp) return null; const s = spray(D, l.sp); if (!s) return null;
    return [{ n: `بيتومين، ${s.ar}`, u: "لتر", q: s.mid, p: "", s: `UFGS 32 12 13، المدى ${s.lo} إلى ${s.hi} لتر/م²` }, { n: "الرش والمعدات والعمالة", u: "م²", q: 1, p: "", s: "" }];
  }

  const DAY = 864e5;
  function price(E, D, today) {
    const B = build(E, D), now = today ? new Date(today) : new Date(), warn = [];
    let sub = 0, gap = 0, n = 0;
    B.lines.forEach(l => {
      const r = rateOf(E, l, D); l.r = r; l.p = r.p; l.amt = r.p != null ? l.q * r.p : null;
      if (l.amt != null) { sub += l.amt; n++; } else gap++;
      if (r.d && r.v > 0 && (now - new Date(r.d)) / DAY > r.v) warn.push([`انتهت صلاحية سعر ${l.ar}`, `The rate of ${l.en} has expired`]);
    });
    // separate lines of the form: engineering supervision by staff and duration, utility relocation, contingencies by stage
    const sup = num(E.supm) * num(E.supr), util = num(E.util);
    const fh = ((D && D.fhwa) || []).find(x => x[0] === E.stage) || null;
    const cp = E.cpct === "" || E.cpct == null ? (fh ? (fh[3] + fh[4]) / 2 : 0) : num(E.cpct);
    const cont = sub * cp / 100, total = sub + sup + util + cont;
    const ac = ((D && D.aace) || []).find(x => x[0] === +E.cls) || null;
    // the estimate is updated when the project is not tendered within 4 weeks of the PS&E submission
    if (E.pse && !E.tdate) { const d = (now - new Date(E.pse)) / DAY; if (d > 28) warn.push([`مضت ${Math.floor(d)} يوما على تقديم PS&E بدون طرح، ويجب تحديث التقدير`, `${Math.floor(d)} days since the PS&E submission without tendering; the estimate must be updated`]); }
    if (num(E.supm) > 0 && !(num(E.supr) > 0)) warn.push(["أدخل التكلفة الشهرية لطاقم الإشراف", "Enter the monthly cost of the supervision staff"]);
    return { B, sub, gap, n, sup, util, cp, cont, total, ac, fh, warn, perKm: num(E.len) > 0 ? total / num(E.len) : 0 };
  }

  window.HFCE_ROADS = { GRP, GORD, MAT, UNIT, INQ, INQK, EV, design, widths, build, spray, rateOf, anDefault, price };
})();

/* ---------------------------------------------------------------- the roads page */
(function () {
  "use strict";
  const KEY = "hcp-roads-v1";
  const DEF = { kind: "new", name: "", len: 10, lanes: 2, lw: 3.5, psh: 0, gsh: 1, surf: "paved", chart: "B", tc: "T3", sg: "S3", cap: 0, lt: "L2", gwc: "",
    scn: "sur", rpot: "", rcrk: "", rdeep: "", rmill: "", rovf: "", rovs: "", rseal: 0, inq: {}, qo: {}, rt: {}, an: {},
    stage: "scope", cls: 5, cpct: "", supm: "", supr: "", util: "", pse: "", tdate: "", out: { eng: "", by: "", chk: "", ct: "", sta: "" } };
  let E = null, last = null, TAB = "calc", bound = false, OPEN = null;
  let PJ = [], pjCur = null, pjBusy = false, pjLoaded = false;   // saved projects of the account; pjCur: { id, name, s } with the inputs as last saved
  const $ = id => document.getElementById(id), L = () => window.HFCE_ROADS, H = () => window.__eduHost;
  const D = () => { const h = H(); return h && h.D && h.D.roads ? h.D.roads : null; };
  const EN = () => !!(window.__i18n && window.__i18n.EN), T = (ar, en) => EN() ? en : ar, P = a => a ? (EN() ? a[1] : a[0]) : "";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = v => new Intl.NumberFormat("en-US").format(Math.round(Number(v) || 0));
  const fmt2 = v => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(v) || 0);
  const nm = o => o ? (EN() ? o.en : o.ar) : "";
  // range texts of the reference data (CBR and traffic bands) read in English
  const rg = t => EN() ? String(t).replace(/أقل من/g, "below").replace(/أكثر من/g, "above").replace(/^من /, "").replace(/ إلى /g, " to ").replace(/ و/g, " and ").replace(/and(\d)/g, "and $1") : t;
  const fresh = () => JSON.parse(JSON.stringify(DEF));
  // the draft on the device, with the saved project it belongs to
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && typeof s === "object") { const p = s._pj; delete s._pj; if (p && Number(p.id) > 0 && typeof p.s === "string") pjCur = { id: Number(p.id), name: String(p.name || ""), s: p.s }; return Object.assign(fresh(), s); } } catch (e) {}
    return fresh();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(pjCur ? Object.assign({}, E, { _pj: pjCur }) : E)); } catch (e) {} }
  // unsaved work: any difference from the saved project, or from the default example when nothing is saved
  const dirty = () => JSON.stringify(E) !== (pjCur ? pjCur.s : JSON.stringify(DEF));

  const fld = (k, lab, v, a) => `<label class="field"><span>${esc(lab)}</span><input type="number" data-rk="${k}" value="${esc(v)}" ${a || ""}></label>`;
  const sel = (k, lab, opts, cur) => `<label class="field"><span>${esc(lab)}</span><select data-rk="${k}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const seg = (k, items, cur) => `<div class="seg" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">` + items.map(([v, t]) =>
    `<label class="chip"><input type="radio" name="rd-${k}" data-rk="${k}" value="${esc(v)}" ${String(cur) === String(v) ? "checked" : ""}><span>${esc(t)}</span></label>`).join("") + `</div>`;

  function renderForm() {
    const R = D(), lb = L(); if (!R) { $("rd-form").innerHTML = `<p class="warn">${T("بيانات الطرق المرجعية غير متاحة لهذا الحساب.", "The roads reference data is not available for this account.")}</p>`; return; }
    let h = `<label class="field"><span>${T("اسم المشروع", "Project name")}</span><input type="text" data-rk="name" maxlength="160" value="${esc(E.name)}"></label>`;
    h += `<fieldset class="field"><legend>${T("نوع المشروع", "Project type")}</legend>${seg("kind", [["new", T("طريق جديد", "New road")], ["rehab", T("إعادة تأهيل طريق قائم", "Rehabilitation")]], E.kind)}</fieldset>`;
    h += `<div class="row2">${fld("len", T("الطول (كم)", "Length (km)"), E.len, 'min="0.1" max="500" step="0.1"')}${fld("lanes", T("عدد الحارات", "Lanes"), E.lanes, 'min="1" max="8" step="1"')}</div>`;
    h += `<div class="row2">${fld("lw", T("عرض الحارة (م)", "Lane width (m)"), E.lw, 'min="2" max="4.5" step="0.05"')}${fld("psh", T("كتف مرصوف لكل جانب (م)", "Paved shoulder each side (m)"), E.psh, 'min="0" max="4" step="0.25"')}</div>`;
    h += `<div class="row2">${fld("gsh", T("كتف حصوي لكل جانب (م)", "Gravel shoulder each side (m)"), E.gsh, 'min="0" max="4" step="0.25"')}<span></span></div>`;
    h += `<p class="hint">${T("المقطع من المواصفة الملزمة أو مقطع المشروع المعتمد. في التأهيل يقاس المقطع القائم.", "Take the cross-section from the binding specification or the approved project section. For rehabilitation, measure the existing section.")}</p>`;
    if (E.kind === "new") {
      h += `<fieldset class="field"><legend>${T("سطح الطريق", "Road surface")}</legend>${seg("surf", [["paved", T("معبد", "Paved")], ["gravel", T("حصوي", "Gravel")]], E.surf)}</fieldset>`;
      if (E.surf === "gravel") {
        const er = R.era || {};
        h += `<div class="row2">${fld("gwc", T("سماكة الطبقة الحصوية (مم)", "Gravel layer (mm)"), E.gwc, `min="50" max="400" step="25" placeholder="${esc(er.g15 || "")}"`)}<span></span></div>`;
        h += `<p class="hint">${T(`${er.g15} مم من G15 للطرق الحصوية الثانوية حسب ERA. للطرق الحصوية الرئيسية تحسب السماكة من فترة إعادة الفرش والفقد السنوي للحصى. عرض DC1 يساوي ${er.dc1} م و DC2 يساوي ${er.dc2} م.`, `${er.g15} mm of G15 for minor gravel roads per ERA. For major gravel roads the thickness is the regravelling period times the annual gravel loss. DC1 is ${er.dc1} m wide and DC2 ${er.dc2} m.`)}</p>`;
      } else {
        const ch = R.rn31.ch;
        h += sel("chart", T("لوحة الرصف في RN 31", "RN 31 pavement chart"), Object.keys(ch).map(k => [k, `${k.replace(/^F([12])$/, "LVR$1")} ${nm(ch[k])}`]), E.chart);
        if (/^F/.test(E.chart)) h += `<div class="row2">${sel("lt", T("فئة الحركة (مليون ESA)", "Traffic class (million ESA)"), R.rn31.ftb.map(([k, t]) => [k, `${k} (${rg(t)})`]), E.lt)}${sel("sg", T("فئة التربة", "Subgrade class"), R.rn31.S.map(([k, t]) => [k, `${k} (CBR ${rg(t)})`]), E.sg)}</div>`;
        else {
          h += `<div class="row2">${sel("tc", T("فئة الحركة (مليون ESA)", "Traffic class (million ESA)"), R.rn31.T.filter(t => t[1] != null).map(([k, a, b]) => [k, `${k} (${a} ${T("إلى", "to")} ${b})`]), E.tc)}${sel("sg", T("فئة التربة", "Subgrade class"), R.rn31.S.map(([k, t]) => [k, `${k} (CBR ${rg(t)})`]), E.sg)}</div>`;
          const ko = R.rn31.k3.filter(k => k[0] === E.sg);
          if (ko.length) h += sel("cap", T("طبقة التأسيس (Key 3)", "Foundation layer (Key 3)"), (E.sg === "S2" ? [] : [[0, T("بدون، التأسيس من التربة نفسها", "None, the subgrade itself")]]).concat(ko.map((k, i) => [i + 1, `${k[1]} ${k[2]} ${T("مم يعطي", "mm gives")} ${k[3]}`])), E.sg === "S2" && !(+E.cap > 0) ? 1 : E.cap);
        }
      }
    } else {
      h += `<fieldset class="field"><legend>${T("سيناريو التأهيل", "Rehabilitation scenario")}</legend>${seg("scn", [["sur", T("سطحي", "Surface")], ["str", T("إنشائي", "Structural")]], E.scn)}</fieldset>`;
      h += `<p class="hint">${T("أدخل نتائج مسح الحالة للقطاع المتجانس، أو افتراضات كل سيناريو عند غياب المسح، فيحسب البديلان ويظهر فرقهما. التقوية الإنشائية تحتاج تحقق إنشائي عند الاشتباه بفشل الأساس.", "Enter the condition survey results for the homogeneous section, or the assumptions of each scenario without a survey; both alternatives are then priced and compared. Structural strengthening needs a structural check where base failure is suspected.")}</p>`;
      h += `<div class="row2">${fld("rpot", T("ترقيع الحفر (% من المساحة)", "Pothole patching (% of area)"), E.rpot, 'min="0" max="100" step="0.5"')}${fld("rcrk", T("سد الشقوق (م لكل كم)", "Crack sealing (m per km)"), E.rcrk, 'min="0" step="10"')}</div>`;
      h += `<div class="row2">${fld("rovf", T("تغطية السيناريو السطحي (مم)", "Surface overlay (mm)"), E.rovf, 'min="0" max="100" step="5"')}${fld("rovs", T("تغطية السيناريو الإنشائي (مم)", "Structural overlay (mm)"), E.rovs, 'min="0" max="200" step="5"')}</div>`;
      h += `<div class="row2">${fld("rdeep", T("إصلاح عميق (% من المساحة)", "Deep repair (% of area)"), E.rdeep, 'min="0" max="100" step="1"')}${fld("rmill", T("كشط (مم)", "Milling (mm)"), E.rmill, 'min="0" max="200" step="5"')}</div>`;
      h += `<label class="edu-opt"><input type="checkbox" data-rk="rseal" ${E.rseal ? "checked" : ""}><span>${T("إعادة معالجة سطحية DBST بدل التغطية عند صفر مم", "DBST reseal instead of an overlay at zero mm")}</span></label>`;
    }
    // quantities entered for the project
    const lb2 = L(), J = R.cmp && R.cmp.jahaf, grp = g => lb2.INQ.filter(r => r[0] === g);
    h += `<fieldset class="field"><legend>${T("كميات المشروع", "Project quantities")}</legend>`;
    ["ew", "dr", "st", "sf", "gen"].forEach(g => {
      h += `<div class="edu-og"><span class="edu-ogt">${esc(nm(lb2.GRP[g]))}</span><div class="row2 rd-q">` + grp(g).map(([, id, ar, en, u, pk]) =>
        fld("inq." + id, `${T(ar, en)} (${esc(P([lb2.UNIT[u].ar, lb2.UNIT[u].en]))}${pk ? T(" لكل كم", " per km") : ""})`, (E.inq || {})[id] == null ? "" : E.inq[id], 'min="0" step="any"')).join("") + `</div></div>`;
    });
    if (J) h += `<p class="hint">${T(`مرجع للمقارنة: طريق جحاف الضالع الجبلي (${fmt2(J.len / 1000)} كم) فيه لكل كم حفر عادي ${fmt(J.cut / J.len * 1000)} م³ وصخري ${fmt(J.rock / J.len * 1000)} م³ وردم ${fmt(J.fill / J.len * 1000)} م³، UNOPS 2022.`, `Comparison: the Jahaf Al Dhale mountain road (${fmt2(J.len / 1000)} km) has per km ${fmt(J.cut / J.len * 1000)} m3 common and ${fmt(J.rock / J.len * 1000)} m3 rock excavation and ${fmt(J.fill / J.len * 1000)} m3 fill, UNOPS 2022.`)}</p><button type="button" class="btn ghost" data-rd-jahaf>${T("استخدم كميات جحاف للكيلومتر", "Use the Jahaf quantities per km")}</button>`;
    h += `<p class="hint">${T("الإنارة بدراسة ضوئية والتصريف بدراسة هيدرولوجية. لا يعبئ التطبيق أي كمية من معدل أجنبي.", "Lighting needs a photometric study and drainage a hydrological study. The app fills no quantity from a foreign rate.")}</p></fieldset>`;
    // separate lines and estimate class
    h += `<fieldset class="field"><legend>${T("بنود منفصلة حسب نموذج البرنامج", "Separate lines per the programme form")}</legend>`;
    h += `<div class="row2">${fld("supm", T("الإشراف الهندسي (شخص شهر)", "Engineering supervision (person-months)"), E.supm, 'min="0" step="1"')}${fld("supr", T("التكلفة الشهرية للشخص (ر.س)", "Monthly cost per person (SAR)"), E.supr, 'min="0" step="100"')}</div>`;
    h += `<div class="row2">${fld("util", T("ترحيل المرافق والخدمات (ر.س)", "Utility relocation (SAR)"), E.util, 'min="0" step="1000"')}<span></span></div>`;
    h += sel("stage", T("مرحلة التصميم", "Design stage"), (R.fhwa || []).map(f => [f[0], `${P([f[1], f[2]])}، ${T("احتياطي", "contingency")} ${f[3]}${f[4] !== f[3] ? " - " + f[4] : ""}%`]), E.stage);
    h += `<div class="row2">${fld("cpct", T("نسبة الاحتياطي (%)", "Contingency (%)"), E.cpct, 'min="0" max="50" step="1" placeholder="' + esc(midC(R)) + '"')}${sel("cls", T("فئة التقدير AACE 98R-18", "AACE 98R-18 class"), (R.aace || []).map(a => [a[0], `Class ${a[0]}`]), E.cls)}</div>`;
    h += `<p class="hint">${T("الاحتياطي الافتراضي منتصف مدى FHWA للمرحلة. الفئة تحددها مخرجات التصميم المتاحة، وليس اسم المرحلة وحده. الأسعار لا تشمل الضرائب.", "The default contingency is the middle of the FHWA range for the stage. The class follows the available design deliverables, not the stage name alone. Prices exclude taxes.")}</p></fieldset>`;
    $("rd-form").innerHTML = h;
  }
  const midC = R => { const f = (R.fhwa || []).find(x => x[0] === E.stage); return f ? (f[3] + f[4]) / 2 : 0; };

  function render() {
    if (!E) return;
    const R = D(); if (!R) return;
    const lb = L(), X = lb.price(E, R); last = X;
    const name = E.name || T("مشروع طريق", "Road project");
    $("rd-desc").textContent = `${name}، ${E.kind === "new" ? T("طريق جديد", "new road") : T("إعادة تأهيل", "rehabilitation")}، ${fmt2(E.len)} ${T("كم", "km")}، ${T("عرض مرصوف", "paved width")} ${fmt2(X.B.W.paved)} ${T("م", "m")}`;
    $("rd-total").textContent = fmt(X.total); $("rd-km").textContent = fmt(X.perKm);
    $("rd-gap").textContent = X.gap ? `${T("بنود بدون سعر:", "Items without a rate:")} ${X.gap}` : T("كل البنود مسعرة", "All items priced");
    $("rd-gap").classList.toggle("err", !!X.gap);
    const ac = X.ac, sp = v => (v < 0 ? "−" : "+") + Math.abs(v) + "%";
    $("rd-range").textContent = ac ? T(`فئة التقدير ${ac[0]} حسب AACE 98R-18: الحد الأدنى من ${sp(ac[1])} إلى ${sp(ac[2])}، والحد الأعلى من ${sp(ac[3])} إلى ${sp(ac[4])}`, `Estimate class ${ac[0]} per AACE 98R-18: low ${sp(ac[1])} to ${sp(ac[2])}, high ${sp(ac[3])} to ${sp(ac[4])}`) : "";
    const w = X.B.gaps.concat(X.warn);
    $("rd-warn").hidden = !w.length; $("rd-warn").innerHTML = w.map(x => `<div>${esc(P(x))}</div>`).join("");
    $("rd-build").innerHTML = [[T("الأعمال المسعرة", "Priced works"), X.sub], [T("الإشراف الهندسي", "Engineering supervision"), X.sup], [T("ترحيل المرافق والخدمات", "Utility relocation"), X.util], [`${T("الاحتياطي", "Contingencies")} ${fmt2(X.cp)}%`, X.cont], [T("الإجمالي بدون ضرائب", "Total, excluding taxes"), X.total]]
      .map(([a, v], i, arr) => `<tr${i === arr.length - 1 ? ' class="total"' : ""}><td>${esc(a)}</td><td class="n">${fmt(v)}</td></tr>`).join("");
    // rehabilitation without a condition survey: the other scenario priced alongside for comparison
    if (E.kind === "rehab") { const o = E.scn === "str" ? "sur" : "str", Y = lb.price(Object.assign({}, E, { scn: o }), R);
      $("rd-build").innerHTML += `<tr><td>${o === "str" ? T("السيناريو الإنشائي للمقارنة", "Structural scenario, for comparison") : T("السيناريو السطحي للمقارنة", "Surface scenario, for comparison")}${Y.gap ? ` (${T("بنود بدون سعر:", "items without a rate:")} ${Y.gap})` : ""}</td><td class="n">${fmt(Y.total)}</td></tr>`; }
    if (X.gap) $("rd-build").innerHTML += `<tr><td colspan="2" class="hint">${T("الإجمالي ناقص قيمة البنود غير المسعرة، ولا تدخل بقيمة صفر.", "The total lacks the unpriced items; they do not count as zero.")}</td></tr>`;
    { const d = dirty(), u = $("rd-unsaved"); u.hidden = !d && !pjCur;
      u.textContent = d ? (pjCur ? T("تعديلات غير محفوظة على المشروع المفتوح: ", "Unsaved changes to the open project: ") + pjCur.name : T("هذا التقدير غير محفوظ في حسابك. احفظه من صفحة مشاريعي.", "This estimate is not saved to your account. Save it from the My projects page."))
        : T("المشروع المفتوح محفوظ: ", "The open project is saved: ") + (pjCur ? pjCur.name : ""); u.classList.toggle("err", d); }
    if (TAB === "boq") renderBoq(X);
    if (TAB === "out") renderOut(X);
  }

  // the bill with a rate and its evidence for each line, and a price analysis on demand
  function renderBoq(X) {
    const lb = L(), R = D();
    let h = `<thead><tr><th>${T("البند", "Item")}</th><th>${T("الوحدة", "Unit")}</th><th class="n">${T("الكمية", "Quantity")}</th><th>${T("سعر الوحدة (ر.س)", "Unit rate (SAR)")}</th><th>${T("الدليل", "Evidence")}</th><th>${T("المصدر والتاريخ", "Source and date")}</th><th class="n">${T("الإجمالي", "Total")}</th></tr></thead><tbody>`;
    let g0 = "";
    X.B.lines.forEach(l => {
      if (l.g !== g0) { g0 = l.g; h += `<tr class="grp"><td colspan="7">${esc(nm(lb.GRP[l.g]))}</td></tr>`; }
      const r = (E.rt || {})[l.id] || {}, an = (E.an || {})[l.id], isA = Array.isArray(an) && an.length;
      h += `<tr data-rl="${esc(l.id)}" class="${l.p == null ? "gap" : ""}"><td>${esc(T(l.ar, l.en))}<div class="hint">${esc(P(l.basis))}${l.ovr != null ? ` · ${T("كمية معدلة", "quantity edited")}${l.ovr ? ": " + esc(l.ovr) : ""}` : ""}</div></td>
        <td>${esc(P([lb.UNIT[l.u].ar, lb.UNIT[l.u].en]))}</td><td class="n"><input type="number" class="edu-in" data-rq="${esc(l.id)}" value="${Math.round(l.q * 100) / 100}" min="0" step="any" aria-label="${T("الكمية", "Quantity")}"></td>
        <td>${isA ? `<b>${l.p != null ? fmt2(l.p) : T("التحليل ناقص", "Analysis incomplete")}</b>` : `<input type="number" class="edu-in" data-rp="${esc(l.id)}" value="${esc(r.p == null ? "" : r.p)}" min="0" step="any" aria-label="${T("سعر الوحدة", "Unit rate")}">`}</td>
        <td>${isA ? esc(nm(lb.EV.anal)) : `<select data-rv="${esc(l.id)}" aria-label="${T("نوع الدليل", "Evidence type")}">${Object.keys(lb.EV).filter(k => k !== "anal").map(k => `<option value="${k}" ${(r.k || "quote") === k ? "selected" : ""}>${esc(nm(lb.EV[k]))}</option>`).join("")}</select>`}</td>
        <td><div class="rd-src">${isA ? "" : `<input type="text" class="edu-in" data-rs="${esc(l.id)}" value="${esc(r.s || "")}" maxlength="160" placeholder="${T("المصدر", "Source")}"><input type="date" class="edu-in" data-rdt="${esc(l.id)}" value="${esc(r.d || "")}"><input type="number" class="edu-in" data-rvd="${esc(l.id)}" value="${esc(r.v || "")}" min="0" step="1" placeholder="${T("صلاحية بالأيام", "Validity, days")}">`}
          <button type="button" class="btn ghost" data-ran="${esc(l.id)}">${isA ? T("تعديل التحليل", "Edit analysis") : T("تحليل السعر", "Price analysis")}</button></div></td>
        <td class="n">${l.amt != null ? fmt(l.amt) : `<span class="err">${T("بدون سعر", "No rate")}</span>`}</td></tr>`;
      if (OPEN === l.id) h += `<tr class="rd-an"><td colspan="7">${anHtml(l, R)}</td></tr>`;
    });
    h += `</tbody>`;
    $("rd-bq").innerHTML = h;
    $("rd-bq-n").textContent = `${T("عدد البنود", "Items")} ${X.B.lines.length}، ${T("المسعر", "priced")} ${X.n}، ${T("بدون سعر", "without a rate")} ${X.gap}`;
  }
  function anHtml(l, R) {
    const lb = L(); let rows = (E.an || {})[l.id];
    if (!Array.isArray(rows) || !rows.length) rows = lb.anDefault(l, R) || [{ n: "", u: "", q: "", p: "", s: "" }];
    return `<div class="rd-anb"><b>${T("تحليل سعر", "Price analysis")}: ${esc(T(l.ar, l.en))}</b><table class="bq-table"><thead><tr><th>${T("المورد", "Resource")}</th><th>${T("الوحدة", "Unit")}</th><th>${T("الكمية لكل وحدة بند", "Quantity per item unit")}</th><th>${T("سعر المورد (ر.س)", "Resource price (SAR)")}</th><th>${T("المصدر والتاريخ", "Source and date")}</th><th></th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr data-ai="${i}"><td><input type="text" data-af="n" value="${esc(r.n)}" maxlength="120"></td><td><input type="text" data-af="u" value="${esc(r.u)}" maxlength="20"></td><td><input type="number" data-af="q" value="${esc(r.q)}" min="0" step="any"></td><td><input type="number" data-af="p" value="${esc(r.p)}" min="0" step="any"></td><td><input type="text" data-af="s" value="${esc(r.s)}" maxlength="160"></td><td><button type="button" class="btn ghost" data-adel="${i}">${T("حذف", "Delete")}</button></td></tr>`).join("") +
      `</tbody></table><div class="edu-btns"><button type="button" class="btn ghost" data-aadd>${T("إضافة مورد", "Add resource")}</button><button type="button" class="btn" data-asave="${esc(l.id)}">${T("حفظ التحليل", "Save analysis")}</button><button type="button" class="btn ghost" data-aoff="${esc(l.id)}">${T("إلغاء التحليل", "Remove analysis")}</button></div>
      <p class="hint">${T("سعر البند يساوي مجموع الكمية في سعر المورد، ويحسب فقط عند تسعير كل الموارد. لكل مورد مصدر وتاريخ، وسعر المورد الأصلي بعملته يكتب في المصدر.", "The item rate is the sum of quantity times resource price, and counts only when every resource is priced. Each resource carries its source and date, with the supplier's original price and currency in the source.")}</p></div>`;
  }

  // comparisons outside the total, and the form fields
  function renderOut(X) {
    const R = D(), lb = L(), C = R.cmp || {}, usd = 3.75;
    let h = `<div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("المرجع", "Benchmark")}</th><th>${T("نوع العمل", "Work type")}</th><th class="n">${T("دولار لكل كم", "USD per km")}</th><th>${T("السنوات", "Years")}</th></tr></thead><tbody>`;
    (C.rocks || []).forEach(r => { h += `<tr><td>ROCKS ${r.k === "a" ? T("فعلي", "actual") : T("تقديري", "estimate")} (${r.n})</td><td>${esc(r.w)}<div class="hint">${esc(r.cn)}</div></td><td class="n">${fmt(r.md)}${r.lo != null && r.n > 1 ? `<div class="hint">${fmt(r.lo)} ${T("إلى", "to")} ${fmt(r.hi)}</div>` : ""}</td><td>${esc(r.y)}</td></tr>`; });
    h += `</tbody></table></div><p class="hint">${T(`تقديرك ${fmt(X.perKm / usd)} دولار لكل كم بسعر صرف ${usd}. أرقام ROCKS بأسعار سنة الإنجاز وبدون تعديل، للمقارنة فقط وخارج الإجمالي.`, `Your estimate is ${fmt(X.perKm / usd)} USD per km at ${usd} SAR per USD. ROCKS figures are at the completion-year prices, unadjusted, for comparison only and outside the total.`)}</p>`;
    const br = X.B.lines.find(l => l.id === "bridge");
    h += `<h3>${T("الجسور، للمقارنة فقط", "Bridges, comparison only")}</h3><div class="tablewrap"><table class="bq-table"><tbody>` +
      (C.ardot || []).map(a => `<tr><td>ARDOT 2023 ${esc(P([a[1], a[2]]))}</td><td class="n">${fmt(a[3] * 10.7639 * usd)} ${T("ر.س/م²", "SAR/m2")}<div class="hint">${a[3]} USD/ft²</div></td></tr>`).join("") +
      (C.stone || []).map(s => `<tr><td>Stonehaven 2025 ${esc(P([s[1], s[2]]))}</td><td class="n">${fmt(s[3])} ${T("إلى", "to")} ${fmt(s[4])} ${T("ر.س/م²", "SAR/m2")}</td></tr>`).join("") +
      (br && br.p != null ? `<tr class="tot"><td>${T("سعر الجسر في تقديرك", "Bridge rate in your estimate")}</td><td class="n">${fmt(br.p)} ${T("ر.س/م²", "SAR/m2")}</td></tr>` : "") + `</tbody></table></div>`;
    h += `<p class="hint">${T("طرق الاقتراب والإزالة خارج أسعار أركنساس. Stonehaven يحسب المتر على أساس GFA ما لم يذكر غير ذلك.", "Approaches and removal are outside the Arkansas rates. Stonehaven counts the m2 on a GFA basis unless stated.")}</p>`;
    $("rd-cmp").innerHTML = h;
    const o = E.out || {};
    $("rd-of").innerHTML = [["sta", T("من محطة إلى محطة", "Sta. to Sta.")], ["eng", T("المهندس", "Engineer")], ["by", T("أعده", "Compiled by")], ["chk", T("راجعه", "Checked by")], ["ct", T("مدة العقد", "Contract time")]]
      .map(([k, t]) => `<label class="field"><span>${esc(t)}</span><input type="text" data-ro="${k}" value="${esc(o[k] || "")}" maxlength="120"></label>`).join("") +
      `<label class="field"><span>${T("تاريخ تقديم PS&E", "PS&E submission date")}</span><input type="date" data-rk="pse" value="${esc(E.pse)}"></label><label class="field"><span>${T("تاريخ الطرح", "Tender date")}</span><input type="date" data-rk="tdate" value="${esc(E.tdate)}"></label>`;
  }

  // the Engineer's Estimate in the programme's form (figure 1, with the continuation rows on the same sheet), the price
  // analysis and evidence, and the quantity basis
  function exportXlsx() {
    const h = H(), X = last || L().price(E, D()), lb = L(), date = new Date().toISOString().slice(0, 10), o = E.out || {};
    const s1 = h.sheetBuilder("Engineer's Estimate", [9, 58, 13, 14, 14, 18]); s1.rtl = false;
    ["The Kingdom of Saudi Arabia", "Saudi Development and Reconstruction Program for Yemen", "Design Department"].forEach(t => s1.full(t, "subtitle", 20));
    s1.full("Engineer's Estimate for Proposed Construction", "title", 28);
    s1.kv("Project", E.name || "Road project", "lbl_b", "txt"); s1.kv("Sta. to Sta.", o.sta || "", "lbl_b", "txt"); s1.kv("Length", `${E.len} km`, "lbl_b", "txt");
    s1.kv("Engineer", o.eng || "", "lbl_b", "txt"); s1.kv("Compiled By / Date", `${o.by || ""}  ${date}`, "lbl_b", "txt"); s1.kv("Checked By / Date", o.chk || "", "lbl_b", "txt");
    s1.kv("Contract Time", o.ct || "", "lbl_b", "txt"); s1.kv("Sheet", "1", "lbl_b", "txt");
    s1.freeze = s1.add([["Item No.", "hdr"], ["Item Description", "hdr"], ["Unit of Measurement", "hdr"], ["Estimated Quantity", "hdr"], ["Unit Price", "hdr"], ["Total SR", "hdr"]], 30);
    const first = s1.rows.length + 1; let n = 0;
    X.B.lines.forEach(l => {
      const rn = s1.rows.length + 1, q = Math.round(l.q * 100) / 100, p = l.p != null ? Math.round(l.p * 100) / 100 : null;
      s1.add([[++n, "int"], [l.en + (l.p == null ? " (not priced)" : ""), "lbl"], [lb.UNIT[l.u].en, "txt_c"], [q, "num2"], [p, "num2"], [p != null ? { f: `D${rn}*E${rn}`, v: Math.round(q * p * 100) / 100 } : null, "num"]]);
    });
    const lastR = s1.rows.length, sr = s1.add([[null, "lbl_b"], ["Construction subtotal", "lbl_b"], [null, "lbl_b"], [null, "num_b"], [null, "num_b"], [{ f: `SUM(F${first}:F${lastR})`, v: Math.round(X.sub * 100) / 100 }, "num_b"]]);
    const r2 = s1.add([[++n, "int"], ["Construction engineering (engineering supervision)", "lbl"], ["person-month", "txt_c"], [Number(E.supm) || 0, "num2"], [Number(E.supr) || 0, "num2"], [{ f: `D${sr + 1}*E${sr + 1}`, v: X.sup }, "num"]]);
    const r3 = s1.add([[++n, "int"], ["Utility relocation", "lbl"], ["LS", "txt_c"], [1, "num2"], [X.util, "num2"], [{ f: `D${r2 + 1}*E${r2 + 1}`, v: X.util }, "num"]]);
    const r4 = s1.add([[++n, "int"], [`Contingencies, ${X.cp}% of the construction subtotal`, "lbl"], ["%", "txt_c"], [X.cp, "num2"], [null, "num2"], [{ f: `F${sr}*D${r3 + 1}/100`, v: X.cont }, "num"]]);
    s1.add([[null, "lbl_tot"], ["Total estimated cost, excluding taxes", "lbl_tot"], [null, "lbl_tot"], [null, "num_tot"], [null, "num_tot"], [{ f: `F${sr}+F${r2}+F${r3}+F${r4}`, v: Math.round(X.total * 100) / 100 }, "num_tot"]], 22);
    s1.full("Prices exclude all taxes. Items marked not priced have no unit price yet and are not counted in the totals.", "note", 22);
    if (X.ac) s1.full(`AACE 98R-18 Class ${X.ac[0]}: low ${X.ac[1]}% to ${X.ac[2]}%, high +${X.ac[3]}% to +${X.ac[4]}%.`, "note", 20);
    const s2 = h.sheetBuilder("تحليل الأسعار", [7, 48, 18, 40, 14, 14]);
    s2.full("أدلة الأسعار وتحليلها", "title", 26);
    s2.add([["م", "hdr"], ["البند أو المورد", "hdr"], ["نوع الدليل", "hdr"], ["المصدر", "hdr"], ["الكمية", "hdr"], ["السعر (ر.س)", "hdr"]], 24);
    n = 0;
    X.B.lines.forEach(l => {
      const r = l.r || {};
      s2.add([[++n, "int"], [l.ar, "lbl_b"], [r.k ? nm(lb.EV[r.k]) : "بدون سعر", "txt"], [[r.src, r.d].filter(Boolean).join("، "), "txt"], [null, "num"], [l.p != null ? Math.round(l.p * 100) / 100 : null, "num2"]]);
      (r.rows || []).forEach(a => s2.add([[null, "txt"], ["  " + (a.n || ""), "lbl"], [a.u || "", "txt_c"], [a.s || "", "txt"], [a.q, "num2"], [a.p, "num2"]]));
    });
    const s3 = h.sheetBuilder("أساس الكميات", [7, 52, 10, 14, 52]);
    s3.full("أساس الكميات والتصميم", "title", 26);
    X.B.dsn.basis.forEach(b => s3.full(b[0], "note", 20));
    s3.add([["م", "hdr"], ["البند", "hdr"], ["الوحدة", "hdr"], ["الكمية", "hdr"], ["الأساس", "hdr"]], 24);
    X.B.lines.forEach((l, i) => s3.add([[i + 1, "int"], [l.ar, "lbl"], [lb.UNIT[l.u].ar, "txt_c"], [Math.round(l.q * 100) / 100, "num2"], [l.basis[0] + (l.ovr != null ? "، كمية معدلة" + (l.ovr ? ": " + l.ovr : "") : ""), "txt"]]));
    const rep = (window.__trReport || (x => x))({ filename: `Engineer's Estimate - ${(E.name || "Road").replace(/[^\p{L}\p{N} _.-]/gu, "")} - ${date}.xlsx`, title: "Engineer's Estimate", sheets: [s1, s2, s3] });
    try { h.saveBlob(h.XL.build(rep), rep.filename); $("rd-xst").textContent = T("تم حفظ ملف Excel", "Excel file saved"); }
    catch (e) { console.error("roads export failed", e); $("rd-xst").textContent = T("تعذر إنشاء الملف", "Could not create the file"); }
    setTimeout(() => { $("rd-xst").textContent = ""; }, 4000);
  }

  // ---------------------------------------------------------------- my projects: saved in the account on the server, like the other sectors
  const pjSay = (m, err) => { const st = $("rd-prj-st"); st.textContent = m || ""; st.classList.toggle("err", !!err); };
  const pjErr = e => { const m = H().prjErr ? H().prjErr(e) : "تعذر تنفيذ العملية."; return (window.__trText || (x => x))(m); };
  async function pjCall(fn, args) {
    if (!window.__rpc) { const e = new Error("no session"); e.code = "no_session"; throw e; }
    if (navigator.onLine === false) { const e = new Error("offline"); e.code = "offline"; throw e; }
    return window.__rpc(fn, args);
  }
  // the summary shown in the list; an estimate with unpriced items says so next to its type
  function pjSnap() {
    const X = L().price(E, D()), n = E.kind === "new", g = X.gap || X.B.gaps.length, note = H().prjNote ? H().prjNote($("rd-prj-note").value) : $("rd-prj-note").value.trim().slice(0, 500);
    const snap = { v: 1, sector: "roads", type: (n ? "طريق جديد" : "إعادة تأهيل طريق قائم") + (g ? "، التسعير غير مكتمل" : ""), typeEn: (n ? "New road" : "Road rehabilitation") + (g ? ", pricing incomplete" : ""),
      unit: "كم", units: num0(E.len), area: Math.round(X.B.W.paved * X.B.L), scope: n ? E.surf : E.scn, cls: +E.cls || 5, gap: X.gap, total: Math.round(X.total) };
    if (note) snap.note = note;
    return snap;
  }
  const num0 = v => (isFinite(+v) ? +v : 0);
  const pjDefName = () => (E.name || `${E.kind === "new" ? T("طريق جديد", "New road") : T("تأهيل طريق", "Road rehabilitation")} ${fmt2(E.len)} ${T("كم", "km")}`).slice(0, 120);
  async function pjLoad() {
    try { const r = await pjCall("list_my_projects"); PJ = Array.isArray(r) ? r.filter(p => p.sector === "roads") : []; pjLoaded = true; $("rd-prj-off").hidden = true; }
    catch (e) { PJ = []; pjLoaded = false; const o = $("rd-prj-off"); o.hidden = false; o.textContent = pjErr(e); }
    if (pjCur && pjLoaded && !PJ.some(p => Number(p.id) === pjCur.id)) { pjCur = null; save(); render(); }
    pjDraw();
  }
  function pjDraw() {
    const df = new Intl.DateTimeFormat(EN() ? "en-GB" : "ar-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" }), day = v => { try { return df.format(new Date(v)); } catch (e) { return ""; } };
    $("rd-prj-rows").innerHTML = PJ.length ? PJ.map(p => { const id = Number(p.id);
      return `<tr class="${pjCur && pjCur.id === id ? "open" : ""}"><td><span data-no-tr>${esc(p.name || "")}</span>${p.note ? `<span class="pnote" data-no-tr>${esc(p.note)}</span>` : ""}</td><td data-no-tr>${esc(T(p.type, p.typeEn || p.type))}</td>
        <td class="n">${fmt2(p.units)}</td><td class="n">${fmt(p.total)}</td><td>${esc(day(p.updated_at))}</td>
        <td><div class="acts"><button type="button" class="btn" data-rpj="open" data-id="${id}">${T("فتح", "Open")}</button><button type="button" class="btn ghost" data-rpj="ren" data-id="${id}">${T("إعادة تسمية", "Rename")}</button><button type="button" class="btn ghost" data-rpj="del" data-id="${id}">${T("حذف", "Delete")}</button></div></td></tr>`; }).join("")
      : `<tr><td colspan="6" class="hint">${pjLoaded ? T("لا توجد مشاريع محفوظة بعد. احفظ التقدير الحالي من الأعلى.", "No saved projects yet. Save the current estimate above.") : ""}</td></tr>`;
    $("rd-prj-upd").hidden = !pjCur;
    $("rd-prj-cur").textContent = pjCur ? T("المشروع المفتوح: ", "Open project: ") + pjCur.name : "";
  }
  async function pjSave(asNew) {
    if (pjBusy || (!asNew && !pjCur)) return;
    const name = $("rd-prj-name").value.trim();
    if (!name || name.length > 120) { pjSay(T("اكتب اسما للمشروع لا يزيد على 120 حرفا.", "Enter a project name of up to 120 characters."), true); $("rd-prj-name").focus(); return; }
    pjBusy = true; pjSay(T("جار الحفظ…", "Saving…"));
    try {
      const at = JSON.stringify(E), base = !asNew && pjCur ? JSON.parse(pjCur.s) : null;
      const r = await pjCall("save_my_project", { p_id: asNew ? null : pjCur.id, p_name: name, p_inputs: JSON.parse(at), p_totals: pjSnap(), p_changes: base && H().prjDiff ? H().prjDiff(base, E) : null });
      pjCur = { id: Number(r && r.id), name, s: at }; save(); render();
      pjSay(asNew ? T("تم حفظ المشروع.", "Project saved.") : T("تم حفظ التعديلات على المشروع.", "Changes saved to the project.")); pjBusy = false; await pjLoad(); return;
    } catch (e) { pjSay(pjErr(e), true); }
    pjBusy = false;
  }
  async function pjAct(act, id) {
    const p = PJ.find(x => Number(x.id) === id); if (!p || pjBusy) return;
    if (act === "open") {
      if (dirty() && !confirm(T("فتح المشروع يستبدل المدخلات الحالية، وفيها تعديلات غير محفوظة. هل تريد المتابعة؟", "Opening the project replaces the current inputs, which have unsaved changes. Continue?") + "\n\n" + p.name)) return;
      pjBusy = true; pjSay(T("جار فتح المشروع…", "Opening the project…"));
      try {
        const r = await pjCall("get_my_project", { p_id: id }), s0 = r && r.inputs;
        if (!s0 || typeof s0 !== "object" || !["new", "rehab"].includes(s0.kind)) throw new Error("bad_inputs");
        E = Object.assign(fresh(), s0); OPEN = null; pjCur = { id, name: r.name, s: JSON.stringify(E) };
        $("rd-prj-name").value = r.name; $("rd-prj-note").value = r.totals && typeof r.totals.note === "string" ? r.totals.note : "";
        save(); renderForm(); pjSay(""); pjBusy = false; tab("calc"); return;
      } catch (e) { pjSay(/bad_inputs/.test(e && e.message) ? T("تعذر فتح المشروع لأن بياناته لا تتوافق مع هذا الإصدار.", "The project could not be opened because its data does not match this version.") : pjErr(e), true); }
      pjBusy = false; return;
    }
    if (act === "ren") {
      const v = prompt(T("الاسم الجديد للمشروع:", "New project name:"), p.name); if (v == null) return;
      const name = v.trim(); if (!name || name.length > 120) { pjSay(T("اكتب اسما للمشروع لا يزيد على 120 حرفا.", "Enter a project name of up to 120 characters."), true); return; }
      pjBusy = true;
      try { await pjCall("rename_my_project", { p_id: id, p_name: name }); if (pjCur && pjCur.id === id) { pjCur.name = name; $("rd-prj-name").value = name; save(); render(); } pjSay(T("تمت إعادة التسمية.", "Renamed.")); pjBusy = false; await pjLoad(); return; }
      catch (e) { pjSay(pjErr(e), true); }
      pjBusy = false; return;
    }
    if (act === "del") {
      if (!confirm(T("حذف هذا المشروع نهائيا؟ لا يمكن التراجع عن الحذف.", "Delete this project permanently? This cannot be undone.") + "\n\n" + p.name)) return;
      pjBusy = true;
      try { await pjCall("delete_my_project", { p_id: id }); if (pjCur && pjCur.id === id) { pjCur = null; save(); render(); } pjSay(T("تم حذف المشروع.", "Project deleted.")); pjBusy = false; await pjLoad(); return; }
      catch (e) { pjSay(pjErr(e), true); }
      pjBusy = false;
    }
  }

  function changed(form) { save(); if (form) renderForm(); render(); }
  // a cell of the bill changed: the figures are updated at once and the table after the focus has moved, back to the same cell,
  // so typing a rate, its source and its date in sequence is not interrupted
  function cellChanged() {
    save(); last = L().price(E, D());
    setTimeout(() => {
      const a = document.activeElement, k = a && a.closest && a.closest("#rd-bq") ? ["rq", "rp", "rv", "rs", "rdt", "rvd", "ran"].find(x => a.dataset[x]) : null, id = k && a.dataset[k];
      render();
      if (k) { const n = [...document.querySelectorAll(`#rd-bq [data-${k}]`)].find(x => x.dataset[k] === id); if (n) n.focus({ preventScroll: true }); }
    }, 0);
  }
  const setPath = (k, v) => { if (k.startsWith("inq.")) { E.inq = E.inq || {}; const id = k.slice(4); if (v === "" || v == null) delete E.inq[id]; else E.inq[id] = v; } else E[k] = v; };
  function bind() {
    const root = $("roads");
    root.addEventListener("change", e => {
      const t = e.target;
      if (t.dataset.rk) {
        const k = t.dataset.rk, txt = ["name", "kind", "surf", "chart", "tc", "sg", "lt", "scn", "stage", "pse", "tdate"].includes(k);
        let v = t.type === "checkbox" ? (t.checked ? 1 : 0) : txt ? t.value : (t.value === "" ? "" : Math.max(0, +t.value));
        if (k === "sg" || k === "chart") E.cap = 0;
        setPath(k, v);
        return changed(["kind", "surf", "chart", "sg", "stage", "scn"].includes(k));
      }
      if (t.dataset.ro) { E.out = E.out || {}; E.out[t.dataset.ro] = t.value.slice(0, 120); save(); return; }
      const id = t.dataset.rq || t.dataset.rp || t.dataset.rv || t.dataset.rs || t.dataset.rdt || t.dataset.rvd;
      if (!id) return;
      if (t.dataset.rq) {
        const l = last && last.B.lines.find(x => x.id === id); if (!l) return;
        E.qo = E.qo || {}; const v = t.value === "" ? null : Math.max(0, +t.value);
        if (v == null || Math.abs(v - l.q0) < 1e-6) delete E.qo[id];
        else { const why = window.prompt(T("سبب تعديل الكمية (مثلا رقم المخطط)", "Reason for the quantity change (e.g. drawing number)"), (E.qo[id] && E.qo[id].r) || ""); E.qo[id] = { q: v, r: (why || "").slice(0, 160) }; }
        return cellChanged();
      }
      E.rt = E.rt || {}; const r = E.rt[id] = E.rt[id] || {};
      if (t.dataset.rp) r.p = t.value === "" ? "" : Math.max(0, +t.value);
      if (t.dataset.rv) r.k = t.value;
      if (t.dataset.rs) r.s = t.value.slice(0, 160);
      if (t.dataset.rdt) r.d = t.value;
      if (t.dataset.rvd) r.v = t.value === "" ? "" : Math.max(0, Math.round(+t.value));
      if (!(r.p !== "" && r.p != null) && !r.s && !r.d && !r.k) delete E.rt[id];
      return cellChanged();
    });
    root.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-rd-back")) { close(); window.__hubShow && window.__hubShow(); return; }
      if (b.hasAttribute("data-rd-out")) { const o = $("btn-logout"); if (o) o.click(); return; }
      if (b.dataset.rtab) return tab(b.dataset.rtab);
      if (b.hasAttribute("data-rd-x")) return exportXlsx();
      if (b.hasAttribute("data-rd-reset")) { if (!confirm(T("إعادة المثال الافتراضي؟ تمسح المدخلات والأسعار المدخلة لهذا المشروع.", "Reset to the default example? This clears the inputs and rates entered for this project."))) return; E = fresh(); OPEN = null; pjCur = null; $("rd-prj-name").value = ""; $("rd-prj-note").value = ""; return changed(true); }
      if (b.id === "rd-prj-new") return pjSave(true);
      if (b.id === "rd-prj-upd") return pjSave(false);
      if (b.dataset.rpj) return pjAct(b.dataset.rpj, Number(b.dataset.id));
      if (b.hasAttribute("data-rd-jahaf")) { const J = (D().cmp || {}).jahaf; if (!J) return; E.inq = E.inq || {}; E.inq.cut = Math.round(J.cut / J.len * 1000); E.inq.rock = Math.round(J.rock / J.len * 1000); E.inq.fill = Math.round(J.fill / J.len * 1000); return changed(true); }
      if (b.dataset.ran) { OPEN = OPEN === b.dataset.ran ? null : b.dataset.ran; return render(); }
      const box = b.closest(".rd-anb"); if (!box) return;
      const rows = [...box.querySelectorAll("tr[data-ai]")].map(tr => { const g = f => tr.querySelector(`[data-af="${f}"]`).value; return { n: g("n").slice(0, 120), u: g("u").slice(0, 20), q: g("q") === "" ? "" : Math.max(0, +g("q")), p: g("p") === "" ? "" : Math.max(0, +g("p")), s: g("s").slice(0, 160) }; });
      if (b.hasAttribute("data-aadd")) { rows.push({ n: "", u: "", q: "", p: "", s: "" }); E.an = E.an || {}; E.an[OPEN] = rows; return changed(); }
      if (b.dataset.adel != null) { rows.splice(+b.dataset.adel, 1); E.an = E.an || {}; E.an[OPEN] = rows; return changed(); }
      if (b.dataset.asave) { E.an = E.an || {}; E.an[b.dataset.asave] = rows.filter(r => r.n || r.q !== "" || r.p !== ""); OPEN = null; return changed(); }
      if (b.dataset.aoff) { if (E.an) delete E.an[b.dataset.aoff]; OPEN = null; return changed(); }
    });
  }
  function tab(t) {
    TAB = ["calc", "boq", "out", "prj"].includes(t) ? t : "calc";
    document.querySelectorAll("#roads [data-rtab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.rtab === TAB)));
    ["calc", "boq", "out", "prj"].forEach(k => { $("rd-p-" + k).hidden = k !== TAB; });
    render(); $("roads").scrollTop = 0;
    if (TAB === "prj") { if (!$("rd-prj-name").value) $("rd-prj-name").value = pjCur ? pjCur.name : pjDefName(); pjDraw(); pjLoad(); }
  }
  function open() {
    if (!H() || !$("roads")) return false;
    if (!E) E = load();
    if (!bound) { bind(); bound = true; }
    renderForm(); tab(TAB);
    $("roads").hidden = false; document.body.classList.add("hub-open");
    try { sessionStorage.setItem("hcp-sector", "roads"); } catch (e) {}
    window.scrollTo(0, 0); $("roads").scrollTop = 0;
    return true;
  }
  function close() { const r = $("roads"); if (r) r.hidden = true; document.body.classList.remove("hub-open"); try { sessionStorage.removeItem("hcp-sector"); } catch (e) {} }
  window.__roadsOpen = open;
  window.__roadsClose = close;
  window.__roadsState = () => ({ E, X: last });
})();
