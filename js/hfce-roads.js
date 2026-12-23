/* Roads section: new roads and rehabilitation of existing roads, priced at once from a few inputs.
   Quantities come from the cross-section, the length and the pavement design (TRL Road Note 31, 5th edition, and the ERA
   low-volume roads manual for gravel roads), read from the protected reference data (data.roads). The app prices each item
   itself from the protected reference rates (data.roads.rate) at the chosen level, location and execution year, and fills the
   quantities that are not entered from a named reference scenario; a rate entered with its evidence, or a price analysis,
   replaces the reference rate. An item with no reference rate stays a visible gap, never a zero. Engineering supervision, utility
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
    ["pv", "stone", "رصف حجري للشوارع شامل الحفر وأساس خرساني 10 سم", "Stone paving of streets with excavation and a 10 cm concrete base", "m2"],
    ["dr", "pipe", "عبارات أنبوبية", "Pipe culverts", "m"],
    ["dr", "box", "عبارات صندوقية", "Box culverts", "m"],
    ["dr", "ditch", "قنوات جانبية مبطنة", "Lined side ditches", "m"],
    ["dr", "mas", "مباني حجرية أو خرسانة سيكلوبية للرؤوس والحماية", "Stone masonry or cyclopean concrete for headwalls and protection", "m3"],
    ["st", "bridge", "جسر، مساحة السطح الكاملة", "Bridge, full deck area", "m2"],
    ["st", "ic", "تقاطع بمستويين", "Grade-separated interchange", "no"],
    ["st", "icb", "جسر تقاطع بمستويين، مساحة السطح الكاملة", "Grade-separated interchange bridge, full deck area", "m2"],
    ["st", "icr", "منحدرات التقاطع بمستويين", "Interchange ramps", "m"],
    ["st", "icf", "ردم منحدرات التقاطع واقتراباته", "Fill of the interchange ramps and approaches", "m3"],
    ["st", "wall", "جدران ساندة خرسانية", "Concrete retaining walls", "m3"],
    ["st", "gabion", "جدران جابيون", "Gabion walls", "m3"],
    ["st", "hill", "حماية العقبة الجبلية: جدران ساندة وحواجز وتصريف ورصف خرساني للمقاطع الحادة", "Escarpment road protection: retaining walls, barriers, drainage and concrete paving on steep sections", "km", 1],
    ["sf", "mark", "دهان خطوط الطريق", "Road marking", "m"],
    ["sf", "sign", "لوحات مرورية", "Traffic signs", "no"],
    ["sf", "guard", "حواجز حماية معدنية", "Steel guardrail", "m"],
    ["sf", "kerb", "بردورات", "Kerbs", "m"],
    ["sf", "walk", "أرصفة مشاة", "Sidewalks", "m2"],
    ["sf", "light", "أعمدة إنارة", "Street lighting columns", "no"]
  ];
  const INQK = {}; INQ.forEach(r => { INQK[r[1]] = r; });

  // quantities per km of the reference scenario: earthworks and drainage by terrain in proportion to the formation width,
  // and road furniture by the lanes and the surroundings; {} without reference rates or with the scenario switched off
  function scenario(E, D) {
    const r = D && D.rate, out = { q: {}, t: null }; if (!r) return out;
    const stone = E.kind === "new" && E.surf === "stone", paved = !stone && !(E.kind === "new" && E.surf === "gravel"), W = widths(E);
    // a stone-paved street takes its area from the cross-section, with or without a scenario; its rate carries the excavation
    if (stone) out.q.stone = W.paved * 1000;
    if (E.kind === "new") {
      const t = (r.ter || []).find(x => x.k === E.ter); if (!t) return out;
      out.t = t; const f = t.w > 0 ? W.plat / t.w : 1;
      if (!stone) Object.keys(t.q).forEach(k => { out.q[k] = t.q[k] * (["cut", "rock", "fill", "pipe", "box"].includes(k) ? f : 1); });
      // a wide highway platform is built up from borrow: the published average of the Aden corridor replaces the terrain earthworks
      if (num(E.plat) > W.form && r.hw) { delete out.q.cut; delete out.q.rock; out.q.fill = r.hw.fill; }
    } else { if (E.ter === "none" || lumpOf(E, D)) return out; Object.assign(out.q, r.rhq || {}); if (E.ter === "esc") out.q.hill = 1; }
    // walls entered for the project replace the protection allowance, so they are not counted twice
    if (num((E.inq || {}).wall) > 0 || num((E.inq || {}).gabion) > 0) delete out.q.hill;
    if (E.env === "urban" && E.kind === "new") Object.assign(out.q, r.urb || {});
    if (paved) out.q.mark = (2 + 0.5 * Math.max(0, num(E.lanes) - 1)) * 1000;
    out.q.sign = r.sgn || 0;
    return out;
  }
  // partial maintenance, and the surface rehabilitation of a city street, take one published value per m2 until the condition,
  // the thickness or the quantities of the street are entered; the published totals do not say how they split into items
  const lumpOf = (E, D) => {
    const it = (D && D.rate && D.rate.it) || {}; if (E.kind === "new" || ["none", "esc"].includes(E.ter)) return "";
    if (["rpot", "rcrk", "rdeep", "rmill", "rovf"].some(k => E[k] !== "" && E[k] != null) || Object.keys(E.inq || {}).some(k => !["bridge", "ic", "icb", "icr", "icf"].includes(k) && num(E.inq[k]) > 0)) return "";
    return E.scn === "mnt" && it.mnt ? "mnt" : E.scn === "sur" && E.env === "urban" && it.urb ? "urb" : "";
  };
  // the bridge of one interchange until its deck area is entered: { l, w } in m. In a city it is the published junction bridge;
  // on an open road it crosses the platform (icq.r is the deck width and the length added for the side slopes)
  const icDeck = (E, D) => {
    const q = D && D.rate && D.rate.icq; if (!q || E.ter === "none") return null;
    const d = E.env === "urban" ? q.u && { l: q.u[0], w: q.u[1] } : q.r && { l: widths(E).plat + q.r[1], w: q.r[0] };
    return d && d.l > 0 && d.w > 0 ? d : null;
  };
  // the ramps of one interchange on an open road, from the typical rural diamond of a published design manual (icq.ramp): n ramps
  // of l m and the speed change lanes as ramp length (sc), w wide; the crossroad rises h m at grade g on both sides of the bridge,
  // and the ramps leave it t m from the road axis. Fill is a trapezoid with side slopes s:1 whose height falls to the ground.
  // In a city the published cost of the long junction bridge already carries its way up and down, so nothing is added.
  const icRamp = (E, D) => {
    const q = D && D.rate && D.rate.icq && D.rate.icq.ramp, d = icDeck(E, D); if (!q || !d || E.env === "urban") return null;
    const a = q.h / q.g, vol = (len, w, h) => len * (w * h / 2 + q.s * h * h / 3), ht = Math.max(0, q.h - q.g * Math.max(0, q.t - d.l / 2));
    return { len: q.n * q.l + q.sc, w: q.w, al: 2 * a, aw: d.w, fill: vol(2 * a, d.w, q.h) + vol(q.n * q.l, q.w, ht) };
  };
  // a rehabilitation input: the value entered, or the reference condition when the cell is blank
  const rhv = (E, D, k) => (E[k] === "" || E[k] == null) ? (E.ter !== "none" && D && D.rate && D.rate.rh && D.rate.rh[k]) || 0 : num(E[k]);

  // structural overlay by the effective thickness method of the Asphalt Institute (IS-139, up to 100 heavy trucks a day):
  // the full-depth asphalt for the traffic and subgrade, less the asphalt left after milling and the granular base, each at the
  // factor of its condition; null until the existing asphalt is entered
  function overlay(E, D) {
    const o = D && D.rate && D.rate.ov; if (!o || E.rha === "" || E.rha == null) return null;
    const rows = o.t, row = rows.find(x => x[0] >= num(E.rtk)) || rows[rows.length - 1], ta = row[{ p: 1, m: 2, g: 3 }[E.rsg] || 2];
    const left = Math.max(0, num(E.rha) - rhv(E, D, "rmill")), te = left * (o.f[E.rcd] || o.f.poor) + num(E.rhb) * o.b, need = Math.ceil((ta - te) / 5 - 1e-9) * 5;
    return { mm: Math.max(o.min || 0, need), ta, te: R1(te), left: R1(left), trucks: row[0], enough: need <= (o.min || 0) };
  }

  // the pavement design for the inputs: chart cell from the traffic and foundation classes, the capping layer of Key 3
  // for a weak subgrade, or the ERA gravel layer for a gravel road
  function design(E, D) {
    const r = D && D.rn31, out = { layers: [], gaps: [], basis: [] };
    if (E.surf === "stone") { out.basis.push(["رصف حجري بمونة الإسمنت على أساس من الخرسانة العادية بسماكة 10 سم", "Stone paving in cement mortar on a 10 cm plain concrete base"]); return out; }
    if (!r) { out.gaps.push(["لا توجد بيانات الرصف المرجعية", "No pavement reference data"]); return out; }
    if (E.surf === "gravel") {
      const t = num(E.gwc) > 0 ? num(E.gwc) : (D.era && D.era.g15) || 0;
      if (num(E.gwc) > 0) out.basis.push(["سماكة الطبقة الحصوية مدخلة للمشروع", "Gravel layer thickness entered for the project"]);
      else out.basis.push([`${t} مم من G15 للطرق الحصوية الثانوية، ERA Part B الفقرة 6.3.2`, `${t} mm G15 for minor gravel roads, ERA Part B 6.3.2`]);
      if (t > 0) out.layers.push(["G15", t]);
      return out;
    }
    // the section of the published Aden highway, for a dual carriageway
    if (E.chart === "HW") {
      const hw = D.rate && D.rate.hw; if (!hw) { out.gaps.push(["مقطع الطريق المزدوج غير موجود في البيانات المرجعية", "The dual carriageway section is not in the reference data"]); return out; }
      hw.l.forEach(([m, mm]) => out.layers.push([m, mm])); out.basis.push(["طبقات الطريق المزدوج من مشروع منشور في اليمن", "Dual carriageway layers from a published project in Yemen"]); return out;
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
    const form = cw + 2 * ps + 2 * gs; return { cw, paved: cw + 2 * ps, form, plat: Math.max(form, num(E.plat)) };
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
      if (W.form > 0 && E.surf !== "stone") push({ id: "clear", g: "ew", ar: "تنظيف الموقع وإزالة الشجيرات", en: "Clearing and grubbing", u: "m2", q: W.plat * L, basis: [`${R1(W.plat)} م × ${R1(L)} م`, `${R1(W.plat)} m × ${R1(L)} m`] });
      if (W.form > 0 && E.surf !== "stone") push({ id: "subg", g: "ew", ar: "تجهيز ودمك سطح التربة الطبيعية", en: "Subgrade preparation and compaction", u: "m2", q: W.plat * L, basis: [`${R1(W.plat)} م × ${R1(L)} م`, `${R1(W.plat)} m × ${R1(L)} m`] });
    } else if (lumpOf(E, D)) {
      const k = lumpOf(E, D), n = k === "mnt" ? ["صيانة جزئية بترقيع وتغطية موضعية، سعر إجمالي للمتر", "Partial maintenance with patching and local resurfacing, one value per m2"] : ["تأهيل سطحي لشارع داخل المدينة، سعر إجمالي للمتر", "Surface rehabilitation of a city street, one value per m2"];
      push({ id: "r_" + k, g: "rh", ar: n[0], en: n[1], u: "m2", q: W.paved * L, scen: 1, basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
    } else {
      // rehabilitation: a homogeneous section, by the condition survey, or by two scenarios (surface and structural) without one
      const A = W.paved * L, sc = ["str", "mnt"].includes(E.scn) ? E.scn : "sur", rp = k => sc === "mnt" && (E[k] === "" || E[k] == null) ? 0 : rhv(E, D, k), deep = sc === "str" ? A * rp("rdeep") / 100 : 0;
      if (rp("rpot") > 0) push({ id: "r_pot", g: "rh", ar: "ترقيع الحفر Potholes", en: "Pothole patching", u: "m2", q: (A - deep) * rp("rpot") / 100,
        basis: [`${rp("rpot")}% من المساحة خارج الإصلاح العميق`, `${rp("rpot")}% of the area outside the deep repair`] });
      if (rp("rcrk") > 0) push({ id: "r_crk", g: "rh", ar: "سد الشقوق", en: "Crack sealing", u: "m", q: rp("rcrk") * num(E.len), basis: [`${rp("rcrk")} م لكل كم`, `${rp("rcrk")} m per km`] });
      if (sc === "str") {
        if (deep > 0) push({ id: "r_deep", g: "rh", ar: "إصلاح عميق للرصف شامل الأساس", en: "Deep pavement repair including the base", u: "m2", q: deep, basis: [`${rp("rdeep")}% من المساحة المرصوفة`, `${rp("rdeep")}% of the paved area`] });
        if (rp("rmill") > 0) push({ id: "r_mill", mm: rp("rmill"), g: "rh", ar: `كشط الطبقة الإسفلتية بسماكة ${rp("rmill")} مم`, en: `Asphalt milling, ${rp("rmill")} mm`, u: "m2", q: A, basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
      }
      const oc = sc === "str" && (E.rovs === "" || E.rovs == null) ? overlay(E, D) : null, ov = sc === "mnt" ? 0 : oc ? oc.mm : rp(sc === "str" ? "rovs" : "rovf");
      if (ov > 0) {
        push({ id: "r_ov", mm: ov, g: "rh", ar: `طبقة تسوية وتغطية إسفلتية بسماكة ${ov} مم`, en: `Asphalt overlay, ${ov} mm`, u: "m2", q: A, oc, basis: [`${R1(W.paved)} م × ${R1(L)} م` + (oc ? `، السماكة المطلوبة ${oc.ta} مم ناقص الفعالة ${oc.te} مم` : ""), `${R1(W.paved)} m × ${R1(L)} m` + (oc ? `, required thickness ${oc.ta} mm less effective ${oc.te} mm` : "")] });
        const milled = sc === "str" && rp("rmill") > 0, sp = milled ? "tack_mill" : "tack_old";
        push({ id: "r_tack", g: "rh", ar: milled ? "رش Tack coat على سطح مكشوط" : "رش Tack coat على إسفلت قائم", en: milled ? "Tack coat on a milled surface" : "Tack coat on existing asphalt", u: "m2", q: A, sp,
          basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
      } else if (E.rseal && sc !== "mnt") push({ id: "r_seal", g: "rh", ar: "إعادة معالجة سطحية DBST", en: "DBST reseal", u: "m2", q: A, basis: [`${R1(W.paved)} م × ${R1(L)} م`, `${R1(W.paved)} m × ${R1(L)} m`] });
      if (D && D.rate && E.ter !== "none" && num(E.gsh) > 0) push({ id: "r_shl", g: "rh", ar: "معالجة الأكتاف", en: "Shoulder treatment", u: "m2", q: 2 * num(E.gsh) * L, basis: [`كتفان × ${num(E.gsh)} م × ${R1(L)} م`, `2 shoulders × ${num(E.gsh)} m × ${R1(L)} m`] });
    }
    if (E.kind !== "new" && D && D.rate) { const bl = k => E[k] === "" || E[k] == null, src = { r_pot: "rpot", r_crk: "rcrk", r_deep: "rdeep", r_mill: "rmill", r_ov: E.scn === "str" ? "rovs" : "rovf" };
      lines.forEach(l => { if (src[l.id] && bl(src[l.id]) && !l.oc) { l.scen = 1; l.basis = [l.basis[0] + "، حالة مرجعية", l.basis[1] + ", reference condition"]; } }); }
    const dsnL = lines.filter(l => l.g === "pv" || l.id === "clear" || l.id === "subg").map(l => l.id);
    // quantities entered per km (earthworks) or in total (everything else); a blank cell takes the reference scenario
    const SC = scenario(E, D);
    INQ.forEach(([g, id, ar, en, u, perKm]) => {
      // an interchange belongs to a new road; it is priced by the deck of its bridge, and stays a visible gap without a rate or an area
      if (id === "ic" || id === "icb") {
        if (E.kind !== "new") return;
        const n = num((E.inq || {}).ic), a = num((E.inq || {}).icb), d = a > 0 || !(n > 0) || !(D && D.rate && D.rate.it && D.rate.it.icb) ? null : icDeck(E, D);
        if (id === "ic") { if (n > 0 && !(a > 0) && !d) push({ id, g, ar, en, u, q: n, basis: [`كمية مدخلة للمشروع`, `Quantity entered for the project`] }); }
        else if (a > 0) push({ id, g, ar, en, u, q: a, basis: [`مساحة مدخلة للمشروع`, `Area entered for the project`] });
        else if (d) push({ id, g, ar, en, u, q: n * d.l * d.w, scen: 1, basis: [`سيناريو مرجعي: ${R1(n)} تقاطع × جسر ${R1(d.l)} م × ${R1(d.w)} م`, `Reference scenario: ${R1(n)} interchange × bridge ${R1(d.l)} m × ${R1(d.w)} m`] });
        return;
      }
      // the ramps and approaches take the pavement of the road itself, as one rate per m2 made of its layers (comp)
      if (id === "icr" || id === "icf") {
        if (E.kind !== "new") return;
        const n = num((E.inq || {}).ic), raw = (E.inq || {})[id], bl = raw === "" || raw == null, q = D && D.rate && D.rate.icq && D.rate.icq.ramp, z = n > 0 && q ? icRamp(E, D) : null;
        if (id === "icr") {
          const comp = lines.filter(l => dsnL.includes(l.id)).map(l => ({ l, f: l.u === "m3" ? l.mm / 1000 : l.id === "tack" ? l.q / (W.paved * L) : 1 })), v = bl ? (z ? n * z.len : 0) : num(raw), rw = z ? z.w : q ? q.w : W.paved;
          if (v > 0) push({ id, g: "pv", ar: "رصف منحدرات التقاطع بطبقات الطريق نفسها شاملا تجهيز التربة", en: "Paving of the interchange ramps in the layers of the road, with subgrade preparation", u: "m2", q: v * rw, len: v, comp, scen: bl ? 1 : 0,
            basis: bl ? [`سيناريو مرجعي: ${R1(n)} تقاطع × ${R1(z.len)} م منحدرات ومسارات تباطؤ وتسارع × ${R1(rw)} م`, `Reference scenario: ${R1(n)} interchange × ${R1(z.len)} m of ramps and speed change lanes × ${R1(rw)} m`] : [`${R1(v)} م مدخلة للمشروع × ${R1(rw)} م`, `${R1(v)} m entered for the project × ${R1(rw)} m`] });
          if (z) push({ id: "icx", g: "pv", ar: "رصف اقترابات الطريق العلوي عند التقاطع بطبقات الطريق نفسها شاملا تجهيز التربة", en: "Paving of the crossroad approaches at the interchange in the layers of the road, with subgrade preparation", u: "m2", q: n * z.al * z.aw, comp, scen: 1,
            basis: [`سيناريو مرجعي: ${R1(n)} تقاطع × ${R1(z.al)} م على الجانبين × ${R1(z.aw)} م`, `Reference scenario: ${R1(n)} interchange × ${R1(z.al)} m on both sides × ${R1(z.aw)} m`] });
          return;
        }
        // the corridor average fill of a wide platform is the fill of a whole project, its interchanges included
        const inAvg = lines.some(l => l.id === "fill" && l.scen) && W.plat > W.form && D && D.rate && D.rate.hw, v = bl ? (z && !inAvg ? n * z.fill : 0) : num(raw), fl = { id: "fill" };
        if (v > 0) push({ id, g: "ew", ar, en, u, q: v, comp: [{ l: fl, f: 1 }], scen: bl ? 1 : 0, basis: bl ? [`سيناريو مرجعي: ${R1(n)} تقاطع × ${Math.round(z.fill)} م³ لارتفاع ${q.h} م وميل ${R1(q.g * 100)}%`, `Reference scenario: ${R1(n)} interchange × ${Math.round(z.fill)} m3 for a height of ${q.h} m and a ${R1(q.g * 100)}% grade`] : [`كمية مدخلة للمشروع`, `Quantity entered for the project`] });
        return;
      }
      const raw = (E.inq || {})[id], sv = (raw === "" || raw == null) ? SC.q[id] : 0;
      if (sv > 0 && id === "stone") { push({ id, g, ar, en, u, q: sv * num(E.len), basis: [`${R1(W.paved)} م عرض مرصوف × ${R1(L)} م`, `${R1(W.paved)} m paved width × ${R1(L)} m`] }); return; }
      if (sv > 0) { push({ id, g, ar, en, u, q: sv * num(E.len), scen: 1, basis: [`سيناريو مرجعي: ${R1(sv)} ${UNIT[u].ar} لكل كم × ${num(E.len)} كم`, `Reference scenario: ${R1(sv)} ${u} per km × ${num(E.len)} km`] }); return; }
      const v = num(raw); if (!(v > 0)) return;
      push({ id, g, ar, en, u, q: perKm ? v * num(E.len) : v, basis: perKm ? [`${v} ${UNIT[u].ar} لكل كم × ${num(E.len)} كم`, `${v} ${u} per km × ${num(E.len)} km`] : [`كمية مدخلة للمشروع`, `Quantity entered for the project`] });
    });
    // quantity overrides with a reason
    lines.forEach(l => { const o = (E.qo || {})[l.id]; if (o && isFinite(+o.q) && +o.q >= 0) { l.q = +o.q; l.ovr = o.r || ""; l.scen = 0; } });
    lines.sort((a, b) => GORD.indexOf(a.g) - GORD.indexOf(b.g));
    return { lines, gaps, dsn, W, L, SC };
  }

  // spray rate range of UFGS 32 12 13 for a surface key, and its middle as a starting consumption
  function spray(D, k) { const s = ((D && D.spray) || []).find(x => x[0] === k); if (!s) return null; const lo = s[3] != null ? s[3] : s[5], hi = s[4] != null ? s[4] : s[6]; return { lo, hi, mid: Math.round((lo + hi) / 2 * 100) / 100, ar: s[1], en: s[2] }; }

  // the unit rate of a line: a price analysis when every row is priced, otherwise the rate entered with its evidence
  const EV = { quote: { ar: "عرض سعر", en: "Quotation" }, award: { ar: "عقد مرسى", en: "Awarded contract" }, anal: { ar: "تحليل سعر", en: "Price analysis" }, hist: { ar: "سعر تاريخي", en: "Historical rate" },
    ref: { ar: "سعر مرجعي لليمن", en: "Yemen reference rate" }, one: { ar: "سعر مرجعي لليمن، مصدر واحد", en: "Yemen reference rate, single source" }, sim: { ar: "مشتق من أسعار مرجعية لليمن", en: "Derived from Yemen reference rates" }, pub: { ar: "مشتق من قيمة مشروع منشورة", en: "Derived from a published project value" }, est: { ar: "من تقديرات منشورة لمشاريع في اليمن", en: "From published estimates of projects in Yemen" }, cal: { ar: "معاير على قيم مشاريع منشورة في اليمن", en: "Calibrated on published project values in Yemen" }, for: { ar: "سعر أجنبي منشور", en: "Published foreign rate" } };
  const EVU = ["quote", "award", "hist"];   // the evidence types a user can enter
  // price indices (data.idx, refreshed daily from their official releases). Each work moves with its own index: earthworks and
  // granular layers with Yemen diesel in SAR and the construction cost index, asphalt with two published asphalt indices (the
  // lower one at the low level, the higher at the high level, their mean at the medium), the rest with the construction cost
  // index. A fixed share of every rate does not move, as in the price adjustment formula of works contracts.
  const IXG = { as: ["ac", "dbst", "prime", "tack", "patch", "crk", "urb", "mnt"], ew: ["cut", "rock", "fill", "clear", "subg", "base", "sub", "g15", "mill", "shl", "gabion"] };
  const ixR = o => o && o.base && o.now && o.base.v > 0 && o.now.v > 0 ? o.now.v / o.base.v : 0;
  function ixState(X) {
    const d = X && X.rd, S = (d && d.s) || {}; if (!d || !X.cci || !/^\d{4}-\d{2}/.test(d.asOf || "")) return { on: false };
    // two starting months: the rates on the price level of the first base month, and those already moved to the base year (b1),
    // so the movement of the year is neither missed by the first nor counted twice in the second
    const set = l => { const q = o => ixR(o && { base: (l && o.b1) || o.base, now: o.now }), c = q({ base: d.cb || X.cci.base, b1: d.cb1, now: X.cci.now }), a = [q(S.asu), q(S.asf)].filter(v => v > 0), g = q(S.die);
      if (!(c > 0) || !a.length || !(g > 0)) return null;
      const fx = num(d.fix), wd = num((d.w || {}).die), k = v => fx + (1 - fx) * v, lo = Math.min(...a), hi = Math.max(...a);
      return { as: [lo, (lo + hi) / 2, hi].map(k), ew: k(wd * g + (1 - wd) * c), cn: k(c) }; };
    const f = set(0), l = set(1); return f && l ? Object.assign({ on: true, y: +d.asOf.slice(0, 4), l }, f) : { on: false };
  }
  // the indices held by a saved project (E.px), so its price does not move by itself when a new release comes out
  function ixPin(E) {
    const p = E && E.px, ok = v => typeof v === "number" && v > 0.2 && v < 5, good = o => o && typeof o === "object" && ok(o.ew) && ok(o.cn) && Array.isArray(o.as) && o.as.length === 3 && o.as.every(ok), g3 = o => ({ as: o.as, ew: o.ew, cn: o.cn });
    return good(p) && +p.y > 2000 ? Object.assign({ on: true, pin: 1, y: +p.y, l: g3(good(p.l) ? p.l : p) }, g3(p)) : null;
  }
  const ixGrp = k => IXG.as.includes(k) ? "as" : IXG.ew.includes(k) ? "ew" : "cn";
  const ixF = (I, k, lv, late) => { const v = (late ? I.l : I)[ixGrp(k)]; return Array.isArray(v) ? v[lv] : v; };
  // a published value of year y in the prices of the latest release: the mean of the two published road and structures indices
  // with their range, or the yearly escalation for a year they do not cover
  function updF(X, y, by, esc) {
    const d = (X && X.rd) || {}, S = d.s || {}, h = d.h || {}, one = (o, t, q) => { const b = t && t[q]; return b > 0 && o && o.now && o.now.v > 0 ? o.now.v / b : 0; };
    if (!(y < by)) return { lo: 1, mid: 1, hi: 1, ix: 0 };
    const f = one(S.civ, h.civ, y < 2010 ? 2010 : y), u = one(S.nhc, h.nhc, y);
    if (f > 0 && u > 0) return { lo: Math.min(f, u), mid: (f + u) / 2, hi: Math.max(f, u), ix: 1 };
    const e = Math.pow(1 + (esc || 0), by - y); return { lo: e, mid: e, hi: e, ix: 0 };
  }
  // the reference rate of a line: the protected rate at the chosen level, moved from the reference location to the project's
  // and from the base year to the execution year; x carries the location factors, the yearly escalation and the indices.
  // b is the same rate before the update, so the effect of the update can be shown
  function refRate(E, l, D, x) {
    const r = D && D.rate; if (!r || !r.it) return null;
    const mm = l.mm > 0 ? l.mm : 0, m = l.mat;
    const [k, f] = l.id.startsWith("pv_") ? (m === "AC/HRA" || m === "DBM" ? ["ac", mm / 1000] : m === "DBST" ? ["dbst", 1] : m === "CB1" ? ["cb1", 1] : m === "G15" ? ["g15", 1] : /^GB/.test(m) || m === "طبقة 2" ? ["base", 1] : ["sub", 1])
      : ({ r_pot: ["patch", 1], r_deep: ["patch", 1], r_crk: ["crk", 1], r_mill: ["mill", mm / 1000], r_ov: ["ac", mm / 1000], r_tack: ["tack", 1], r_seal: ["dbst", 1], r_shl: ["shl", 1], r_mnt: ["mnt", 1], r_urb: ["urb", 1] }[l.id] || [l.id, 1]);
    const it = r.it[k]; if (!it || !(f > 0)) return null;
    const lv = [0, 1, 2].includes(+E.lv) ? +E.lv : 1, loc = x && x.locs && x.locs[+E.loc || 0], lf = loc && r.loc > 0 ? (loc.f || 1) / r.loc : 1;
    const I = ixPin(E) || ixState(x && x.ix), ef = (I.on ? ixF(I, k, lv, (r.ib1 || []).includes(k)) : 1) * Math.pow(1 + ((x && x.esc) || 0), Math.max(0, (num(E.year) || r.base) - (I.on ? Math.max(I.y, r.base) : r.base)));
    return { p: Math.round(it[lv] * f * lf * ef * 100) / 100, b: it[lv] * f * lf, late: (r.ib1 || []).includes(k) ? 1 : 0, k: it[3], ref: 1, src: ((r.kind || {})[it[3]] || [""])[0] + (r.at ? `، معايرة ${r.at}` : ""), d: "" };
  }
  function rateOf(E, l, D, x) {
    const an = (E.an || {})[l.id];
    if (Array.isArray(an) && an.length) {
      const rows = an.map(r => ({ ...r, q: num(r.q), p: r.p === "" || r.p == null ? null : num(r.p) }));
      const miss = rows.filter(r => r.p == null || !(r.q > 0)).length;
      if (!miss) return { p: rows.reduce((a, r) => a + r.q * r.p, 0), k: "anal", rows, src: rows.map(r => r.s).filter(Boolean).join("، ") };
      return { p: null, k: "anal", rows, miss };
    }
    const r = (E.rt || {})[l.id];
    if (r && r.p !== "" && r.p != null && isFinite(+r.p) && +r.p >= 0) return { p: +r.p, k: EVU.includes(r.k) ? r.k : "quote", src: r.s || "", d: r.d || "", v: num(r.v) };
    // a rate made of other lines: a layer without a rate leaves the whole a gap
    if (l.comp) {
      const rows = l.comp.map(c => ({ c, r: rateOf(E, c.l, D, x) })); if (!rows.length || rows.some(a => a.r.p == null)) return { p: null };
      const own = rows.some(a => !a.r.ref), k = rows.some(a => a.r.k === "for") ? "for" : l.comp.length > 1 ? "sim" : rows[0].r.k;
      return { p: rows.reduce((t, a) => t + a.r.p * a.c.f, 0), b: rows.reduce((t, a) => t + (a.r.ref ? a.r.b : a.r.p) * a.c.f, 0), k: own ? "anal" : k, ref: own ? 0 : 1, src: own ? "من أسعار بنود الطريق" : ((((D || {}).rate || {}).kind || {})[k] || [""])[0], d: "",
        rows: l.comp.length > 1 ? rows.map(a => ({ n: a.c.l.ar, u: UNIT[a.c.l.u].ar, q: a.c.f, p: a.r.p, s: "" })) : [] };
    }
    return refRate(E, l, D, x) || { p: null };
  }
  // default analysis rows for the spray coats: the bitumen consumption from UFGS (the middle of the range) and the spraying
  function anDefault(l, D) {
    if (!l.sp) return null; const s = spray(D, l.sp); if (!s) return null;
    return [{ n: `بيتومين، ${s.ar}`, u: "لتر", q: s.mid, p: "", s: `UFGS 32 12 13، المدى ${s.lo} إلى ${s.hi} لتر/م²` }, { n: "الرش والمعدات والعمالة", u: "م²", q: 1, p: "", s: "" }];
  }

  const DAY = 864e5;
  // the standard section of each road type; the estimate types: 1 preliminary, 2 detailed, 3 final (AACE 98R-18 classes 5, 4 and 2)
  const SEC = { main: { lanes: 2, lw: 3.5, psh: 0, gsh: 1, env: "rural", surf: "paved", tc: "T3" }, rural: { lanes: 2, lw: 3, psh: 0, gsh: 1, env: "rural", surf: "paved", tc: "T3" }, gravel: { lanes: 2, lw: 3, psh: 0, gsh: 0, env: "rural", surf: "gravel", tc: "T3" },
    dual: { lanes: 4, lw: 3.65, psh: 2.4, gsh: 0, plat: 36.7, env: "rural", surf: "paved", tc: "T6", chart: "HW" }, street: { lanes: 2, lw: 3.5, psh: 0, gsh: 0, env: "urban", surf: "paved", tc: "T3" }, stone: { lanes: 2, lw: 3.5, psh: 0, gsh: 0, env: "urban", surf: "stone", tc: "T3" } };
  Object.keys(SEC).forEach(k => { SEC[k] = Object.assign({ plat: "", chart: "B" }, SEC[k]); });
  const secOf = E => E.surf === "stone" ? "stone" : E.surf === "gravel" ? "gravel" : num(E.plat) > 0 ? "dual" : E.env === "urban" ? "street" : num(E.lw) > 0 && num(E.lw) <= 3 ? "rural" : "main";
  const ESTC = [0, 5, 4, 2], FIN = 0.6;
  // a preliminary estimate: the standard section of the road type over the length, scaled by the paved width. The edits of the
  // bill, the drawing quantities and the optional details stay out of it; bridges and interchanges are main inputs and stay in
  function buildStd(E, D) {
    const S = SEC[secOf(E)], q = E.inq || {}, keep = {}; ["bridge", "ic", "icb"].forEach(k => { if (q[k] != null) keep[k] = q[k]; });
    const s = Object.assign({}, E, S, { sg: "S3", cap: 0, lt: "L2", gwc: "", rpot: "", rcrk: "", rdeep: "", rmill: "", rovf: "", rovs: "", rha: "", rhb: "", rcd: "poor", rtk: 30, rsg: "m", rseal: 0, qo: {}, rt: {}, an: {}, inq: keep });
    if (E.chart === S.chart && E.tc) s.tc = E.tc;
    if (E.ter === "none") s.ter = "flat";
    const B = build(s, D), W = widths(E), k = B.W.paved > 0 && W.paved > 0 ? W.paved / B.W.paved : 1;
    B.lines.forEach(l => { if (/^(bridge|ic|icb|icr|icf|icx)$/.test(l.id)) return; l.q *= k; l.q0 = l.q; l.scen = 1;
      l.basis = [`المقطع القياسي لنوع الطريق بعرض ${R1(W.paved)} م مرصوف × ${R1(B.L)} م`, `Standard section of the road type at ${R1(W.paved)} m paved width × ${R1(B.L)} m`]; });
    return { B: Object.assign(B, { W }), s };
  }
  function price(E0, D, today, x) {
    const est = [1, 2, 3].includes(+E0.est) ? +E0.est : 2, std = est === 1 ? buildStd(E0, D) : null, E = std ? std.s : E0;
    const B = std ? std.B : build(E, D), now = today ? new Date(today) : new Date(), warn = [];
    let sub = 0, gap = 0, n = 0, upd = 0; const by = { own: 0, yem: 0, for: 0 };
    B.lines.forEach(l => {
      const r = rateOf(E, l, D, x); l.r = r; l.p = r.p; l.amt = r.p != null ? l.q * r.p : null;
      if (l.amt != null) { sub += l.amt; n++; if (r.b != null) upd += l.q * (r.p - r.b); by[!r.ref ? "own" : r.k === "for" ? "for" : "yem"] += l.amt; } else gap++;
      if (!r.ref && r.d && r.v > 0 && (now - new Date(r.d)) / DAY > r.v) warn.push([`انتهت صلاحية سعر ${l.ar}`, `The rate of ${l.en} has expired`]);
    });
    // separate lines of the form: engineering supervision by staff and duration, utility relocation, contingencies by stage
    const supa = !(num(E.supm) > 0) && !(num(E.supr) > 0) && D && D.rate && D.rate.sup > 0 ? D.rate.sup : 0;   // the reference share until the staff is entered
    const sup = supa ? sub * supa / 100 : num(E.supm) * num(E.supr), util = num(E.util);
    // the share of the value resting on drawings (qs), and the confirmed share: half for a drawing quantity, half for a rate from a
    // valid quotation, a contract, or an analysis whose resources all carry a source. A final estimate takes effect at 60%
    const dw = !!(String(E.dqr || "").trim() && E.dqd), okR = r => !r.ref && (r.k === "anal" ? (r.rows || []).length > 0 && r.rows.every(a => a.s) : (r.k === "quote" || r.k === "award") && !!r.src && !!r.d && !(r.v > 0 && (now - new Date(r.d)) / DAY > r.v));
    let qA = 0, cA = 0; B.lines.forEach(l => { if (!(l.amt > 0)) return; const q = !l.scen && (dw || !!l.ovr), p = okR(l.r); qA += q ? l.amt : 0; cA += l.amt * ((q ? 0.5 : 0) + (p ? 0.5 : 0)); });
    const qs = sub > 0 ? qA / sub : 0, conf = sub > 0 ? cA / sub : 0, pend = est === 3 && (conf < FIN - 1e-9 || gap > 0 || B.gaps.length > 0), eff = pend ? 2 : est;
    // contingency from the FHWA range of the design stage. Preliminary: the top of the scoping range. Detailed: from the top of the 15 to
    // 30% design range down to its bottom as drawing quantities replace the reference ones. Final: from the top of the 50 to 70% design
    // range at 60% confirmed down to zero, the completed design, when everything is confirmed
    const FH = k => ((D && D.fhwa) || []).find(x => x[0] === k), sc0 = FH("scope"), fh = (eff === 1 ? sc0 : eff === 2 ? FH("d30") : FH("d70")) || sc0 || null;
    const cpA = !fh ? 0 : eff === 1 ? fh[4] : eff === 2 ? fh[4] - (fh[4] - fh[3]) * qs : fh[4] * Math.max(0, Math.min(1, (1 - conf) / (1 - FIN)));
    const cp = E.cpct === "" || E.cpct == null ? Math.round(cpA * 10) / 10 : num(E.cpct);
    const cont = sub * cp / 100, total = sub + sup + util + cont;
    const ac = ((D && D.aace) || []).find(x => x[0] === ESTC[eff]) || null;
    if (pend) warn.push([gap > 0 || B.gaps.length ? "التقدير محسوب كتفصيلي حتى تسعر كل البنود وتتأكد 60% من القيمة بمخططات وعروض أسعار" : "التقدير محسوب كتفصيلي حتى تتأكد 60% من القيمة. اكتب مرجع المخططات وتاريخها مع الكميات، وعرض السعر أو العقد بمصدره وتاريخه في جدول الكميات", gap > 0 || B.gaps.length ? "The estimate is priced as detailed until every item has a rate and 60% of the value is confirmed by drawings and quotations" : "The estimate is priced as detailed until 60% of the value is confirmed. Enter the drawings reference and date with the quantities, and the quotation or contract with its source and date in the bill of quantities"]);
    if (num(E.supm) > 0 && !(num(E.supr) > 0)) warn.push(["أدخل التكلفة الشهرية لطاقم الإشراف", "Enter the monthly cost of the supervision staff"]);
    const scen = B.lines.filter(l => l.scen).length;
    const has = id => B.lines.some(l => l.id === id);
    if (has("r_mnt") || has("r_urb")) warn.push(["سعر إجمالي من مشاريع منشورة تختلف نطاقاتها. أدخل حالة الطريق أو سماكة التغطية أو الكميات ليحسب بالبنود", "One value from published projects of differing scope. Enter the road condition, the overlay thickness or the quantities to price it by items"]);
    else if (E.kind !== "new" && E.env === "urban" && !["ditch", "kerb", "walk"].some(has)) warn.push(["أعمال التصريف والبردورات والأرصفة غير داخلة. أدخل كمياتها من تفاصيل المخططات", "Drainage, kerbs and sidewalks are not included. Enter their quantities from the drawings"]);
    if (E.kind === "new" && num(E.plat) > B.W.form) { if (B.lines.some(l => l.id === "fill" && l.scen)) warn.push(["ردم المنصة متوسط منشور لمحور كامل، ويستبدل بكميات المخططات لأنه أكبر بند", "The platform fill is the published average of a whole corridor; replace it with the drawing quantities, as it is the largest item"]);
      const nb = !has("bridge"), ni = !(has("ic") || has("icb"));
      if (nb && ni) warn.push(["الجسور والتقاطعات بمستويين خارج السعر حتى تدخل مساحتها وعددها", "Bridges and grade-separated interchanges are outside the price until their area and number are entered"]);
      else if (nb) warn.push(["جسور الأودية والعبارات الكبيرة خارج السعر حتى تدخل مساحتها", "Wadi bridges and large culverts are outside the price until their area is entered"]);
      else if (ni) warn.push(["التقاطعات بمستويين خارج السعر حتى يدخل عددها", "Grade-separated interchanges are outside the price until their number is entered"]); }
    if (E.kind !== "new" && E.scn === "str" && B.lines.some(l => l.id === "r_ov" && l.scen)) warn.push(["سماكة التغطية الإنشائية افتراضية. أدخل سماكة الأسفلت القائم وحالته ليحسبها التطبيق من الحركة والتربة", "The structural overlay thickness is a default; enter the existing asphalt thickness and condition and the app derives it from the traffic and the subgrade"]);
    { const oc = (B.lines.find(l => l.id === "r_ov") || {}).oc; if (oc && oc.enough) warn.push(["الطبقات القائمة تكفي إنشائيا حسب الطريقة، والتغطية المحسوبة هي الحد الأدنى بعد الكشط", "The existing layers are structurally enough by this method; the overlay shown is the minimum after milling"]); }
    { const ib = B.lines.find(l => l.id === "icb"); if (ib) {
      if (has("bridge")) warn.push(["خانة الجسور للجسور الأخرى فقط. لا تدخل فيها مساحة جسر التقاطع حتى لا يحسب مرتين", "The bridges cell is for other bridges only; leave the interchange bridge out of it so it is not counted twice"]);
      if (ib.scen) warn.push(["مساحة جسر التقاطع افتراضية. أدخل المساحة من المخططات لأن سعر التقاطع يتبعها", "The deck area of the interchange bridge is a default; enter the drawing area, as the interchange price follows it"]);
      const ir = B.lines.find(l => l.id === "icr"), fc = B.lines.find(l => l.id === "icf");
      if (E.env === "urban") { if (!ir) warn.push(["صعود الجسر ونزوله داخل المدينة ضمن سعر الجسر غالبا، لأنه من التكلفة الإجمالية لجسور طويلة. أدخل طول المنحدرات إذا كانت خارج الجسر", "In a city the way up and down is most likely within the bridge rate, which comes from the total cost of long bridges; enter the ramp length if ramps lie beyond the bridge"]); }
      else if (!(num((E.inq || {}).ic) > 0)) { if (!ir) warn.push(["اكتب عدد التقاطعات أو طول المنحدرات حتى تدخل المنحدرات في السعر", "Enter the number of interchanges or the ramp length so the ramps enter the price"]); }
      else if ((ir && ir.scen) || (fc && fc.scen)) warn.push(["منحدرات التقاطع واقتراباته بأبعاد نموذجية من دليل تصميم منشور. أدخل طولها وردمها من المخططات", "The ramps and approaches of the interchange follow the typical dimensions of a published design manual; enter their length and fill from the drawings"]);
      if (ir && !fc && E.env !== "urban" && B.lines.some(l => l.id === "fill" && l.scen) && num(E.plat) > B.W.form) warn.push(["ردم التقاطع ضمن متوسط ردم المحور فلا يضاف مرة أخرى", "The interchange fill is within the corridor average fill, so it is not added again"]); } }
    if (E.kind === "new" && E.ter === "mount" && E.surf === "paved" && B.lines.some(l => l.scen && l.id === "rock")) warn.push(["الكميات من ترقية طريق ترابي جبلي قائم. شق مسار جديد بالكامل يحتاج كميات الحفر من المسح", "Quantities from the upgrading of an existing mountain track; a wholly new alignment needs excavation quantities from a survey"]);
    if (B.lines.some(l => l.id === "hill" && l.scen)) warn.push(["بند حماية العقبة الجبلية معاير على مشروع منشور واحد، ويستبدل بكميات الجدران والحواجز من المسح", "The escarpment protection item is calibrated on one published project; replace it with the wall and barrier quantities of the survey"]);
    return { est, eff, pend, conf, qs, B, sub, upd, gap, n, by, scen, supa, sup, util, cp, cont, total, ac, fh, warn, perKm: num(E.len) > 0 ? total / num(E.len) : 0 };
  }

  window.HFCE_ROADS = { GRP, GORD, MAT, UNIT, INQ, INQK, EV, EVU, scenario, icRamp, refRate, ixState, ixPin, ixGrp, updF, rhv, overlay, design, widths, build, spray, rateOf, anDefault, price, SEC };
})();

/* ---------------------------------------------------------------- the roads page */
(function () {
  "use strict";
  const KEY = "hcp-roads-v1";
  const DEF = { kind: "new", name: "", lv: 1, loc: 0, year: "", ter: "flat", env: "rural", len: 10, lanes: 2, lw: 3.5, psh: 0, gsh: 1, plat: "", surf: "paved", chart: "B", tc: "T3", sg: "S3", cap: 0, lt: "L2", gwc: "",
    scn: "sur", rpot: "", rcrk: "", rdeep: "", rmill: "", rovf: "", rovs: "", rha: "", rhb: "", rcd: "poor", rtk: 30, rsg: "m", rseal: 0, inq: {}, qo: {}, rt: {}, an: {}, doc: {},
    est: 2, dqr: "", dqd: "", cpct: "", supm: "", supr: "", util: "" };
  // road types: each one fills the cross-section, the surface and the traffic class; every value stays editable in the optional details.
  // the dual carriageway takes the published Aden to Noubat Dokaim section: 3.65 m lanes, 1.2 m paved shoulders on both edges of
  // each carriageway, a 36.7 m platform and 50, 50, 200 and 200 mm layers (World Bank PAD843 and its ESIA, 2014)
  const RC = [["main", "طريق بين المدن", "Inter-city road"], ["rural", "طريق ريفي معبد", "Paved rural road"], ["gravel", "طريق ريفي حصوي", "Gravel rural road"], ["dual", "طريق مزدوج", "Dual carriageway"],
    ["street", "شارع داخل المدينة", "City street"], ["stone", "شارع برصف حجري", "Stone-paved street"]].map(c => c.concat(window.HFCE_ROADS.SEC[c[0]]));
  const rcOf = e => { const f = RC.find(c => Object.keys(c[3]).every(k => ["lanes", "psh", "tc", "chart"].includes(k) || String(c[3][k]) === String(e[k]))); return f ? f[0] : "own"; };
  const workOf = e => e.kind === "new" ? "new" : ["str", "mnt"].includes(e.scn) ? e.scn : "sur";
  // the group of published projects that share the specification of the estimate
  const refT = e => e.kind === "new" ? (e.surf === "stone" ? "stone" : +e.plat > 0 ? "dual" : e.surf === "paved" && e.ter === "mount" ? "mount" : "") : e.ter === "esc" ? "esc" : e.scn === "mnt" ? "mnt" : e.env === "urban" ? "urb" : "";
  let E = null, last = null, TAB = "calc", bound = false, OPEN = null, EDIT = false;
  let PJ = [], pjCur = null, pjBusy = false, pjLoaded = false, pjTot = 0;   // saved projects of the account; pjCur: { id, name, s } with the inputs as last saved
  const $ = id => document.getElementById(id), L = () => window.HFCE_ROADS, H = () => window.__eduHost;
  const D = () => { const h = H(); return h && h.D && h.D.roads ? h.D.roads : null; };
  const EN = () => !!(window.__i18n && window.__i18n.EN), T = (ar, en) => EN() ? en : ar, P = a => a ? (EN() ? a[1] : a[0]) : "";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = v => new Intl.NumberFormat("en-US").format(Math.round(Number(v) || 0));
  const fmt2 = v => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(v) || 0);
  const nm = o => o ? (EN() ? o.en : o.ar) : "";
  // range texts of the reference data (CBR and traffic bands) read in English
  const rg = t => EN() ? String(t).replace(/أقل من/g, "below").replace(/أكثر من/g, "above").replace(/^من /, "").replace(/ إلى /g, " to ").replace(/ و/g, " and ").replace(/and(\d)/g, "and $1") : t;
  // location factors and the yearly escalation of the app, for the reference rates
  const PX = () => { const h = H(), A = h && h.A ? h.A() : null, YE = A && A.countries ? A.countries.find(c => c.id === "YE") || A.countries[0] : null; return { esc: A ? A.esc : 0, base: A ? A.baseYear : 0, locs: YE ? YE.locations : [], levels: A ? A.levels : [], ix: A ? A.idx : null }; };
  const UPD = (y, by) => L().updF(PX().ix, y, by, PX().esc);
  const PR = (e, R) => L().price(e, R, null, PX());
  const fresh = () => JSON.parse(JSON.stringify(DEF));
  // fields of the removed estimate form, still present in older drafts and saved projects
  // an estimate made with the earlier stage list keeps its contingency
  const clean = e => { delete e.out; delete e.pse; delete e.tdate;
    if ("stage" in e || "cls" in e) { const z = { d30: 25, d70: 15, d100: 0 }[e.stage]; if (z != null && (e.cpct === "" || e.cpct == null)) e.cpct = z; delete e.stage; delete e.cls; } return e; };
  // the draft on the device, with the saved project it belongs to
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && typeof s === "object") { const p = s._pj; delete s._pj; if (p && Number(p.id) > 0 && typeof p.s === "string") pjCur = { id: Number(p.id), name: String(p.name || ""), s: JSON.stringify(clean(Object.assign(fresh(), JSON.parse(p.s)))) }; return clean(Object.assign(fresh(), s)); } } catch (e) {}
    return fresh();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(pjCur ? Object.assign({}, E, { _pj: pjCur }) : E)); } catch (e) {} }
  // unsaved work: any difference from the saved project, or from the default example when nothing is saved
  const dirty = () => JSON.stringify(E) !== (pjCur ? pjCur.s : JSON.stringify(DEF));

  const fld = (k, lab, v, a) => `<label class="field"><span>${esc(lab)}</span><input type="number" data-rk="${k}" value="${esc(v)}" ${a || ""}></label>`;
  const sel = (k, lab, opts, cur) => `<label class="field"><span>${esc(lab)}</span><select data-rk="${k}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const tr = t => (window.__trText && EN() ? window.__trText(t) : t);
  const seg = (k, items, cur) => `<div class="seg" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">` + items.map(([v, t]) =>
    `<label class="chip"><input type="radio" name="rd-${k}" data-rk="${k}" value="${esc(v)}" ${String(cur) === String(v) ? "checked" : ""}><span>${esc(t)}</span></label>`).join("") + `</div>`;

  function renderForm() {
    const R = D(), lb = L(); if (!R) { $("rd-form").innerHTML = `<p class="warn">${T("بيانات الطرق المرجعية غير متاحة لهذا الحساب.", "The roads reference data is not available for this account.")}</p>`; return; }
    const open = new Set([...document.querySelectorAll("#rd-form details[open]")].map(d => d.dataset.g)), grpO = (g, t) => `<details class="rd-opt" data-g="${g}" ${open.has(g) ? "open" : ""}><summary>${t}</summary><div class="rd-optb">`;
    const isNew = E.kind === "new", rc = rcOf(E), rcs = RC.filter(c => isNew || c[3].surf === "paved").map(c => [c[0], T(c[1], c[2])]);
    let h = `<h2>${T("المدخلات", "Inputs")}</h2>`;
    h += `<div class="row2">${sel("rc", T("نوع الطريق", "Road type"), rc === "own" ? [["own", T("مقطع مدخل", "Entered section")]].concat(rcs) : rcs, rc)}${fld("len", T("الطول (كم)", "Length (km)"), E.len, 'min="0.1" max="500" step="0.1"')}</div>`;
    h += `<fieldset class="field"><legend>${T("نوع التنفيذ", "Type of work")}</legend>${seg("work", [["new", T("طريق جديد", "New road")], ["mnt", T("صيانة جزئية", "Partial maintenance")], ["sur", T("تأهيل سطحي", "Surface rehabilitation")], ["str", T("تأهيل إنشائي", "Structural rehabilitation")]], workOf(E))}</fieldset>`;
    const estF = `<fieldset class="field"><legend>${T("نوع التقدير", "Estimate type")}</legend><div class="seg" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[1, 2, 3].map(v => `<label class="chip"><input type="radio" name="rcls-f" data-rcls="${v}" ${(+E.est || 2) === v ? "checked" : ""}><span>${esc(P(ESTN[v]))}</span></label>`).join("")}</div></fieldset>`;
    if (!R.rate) h += estF;
    else {
      const px = PX();
      h += `<div class="row2 rd-lv">${estF}<fieldset class="field"><legend>${T("مستوى التسعير", "Price level")}</legend>${seg("lv", [[0, T("أدنى", "Low")], [1, T("متوسط", "Medium")], [2, T("أعلى", "High")]], E.lv)}</fieldset></div>`;
      h += `<div class="row2">${sel("ter", T("طبيعة الأرض", "Terrain"), R.rate.ter.map(t => [t.k, P([t.ar, t.en])]).concat([["none", T("بدون، أدخل الكميات بنفسي", "None, I enter the quantities")]]), E.ter)}${sel("loc", T("موقع المشروع", "Project location"), px.locs.map((l, i) => [i, tr(l.name)]), E.loc)}</div>`;
    }
    const TL = [["T3", T("خفيفة", "Light")], ["T5", T("متوسطة", "Medium")], ["T6", T("ثقيلة", "Heavy")]], tl = isNew && E.surf === "paved" && E.chart === "B";
    h += `<div class="row3">${fld("lanes", T("عدد الحارات", "Lanes"), E.lanes, 'min="1" max="8" step="1"')}${fld("psh", +E.plat > 0 ? T("أكتاف معبدة لكل اتجاه (م)", "Paved shoulders per direction (m)") : T("كتف معبد (م)", "Paved shoulder (m)"), E.psh, 'min="0" max="4" step="0.05"')}${tl ? sel("tl", T("مستوى الحركة", "Traffic level"), TL.some(x => x[0] === E.tc) ? TL : [[E.tc, T("مدخل", "Entered")]].concat(TL), E.tc) : "<span></span>"}</div>`;
    h += `<div class="row3">${fld("inq.bridge", T("الجسور (م²)", "Bridges (m2)"), (E.inq || {}).bridge == null ? "" : E.inq.bridge, `min="0" step="any" placeholder="${T("إن وجدت", "if any")}"`)}${isNew ? fld("inq.ic", T("تقاطعات بمستويين", "Interchanges"), (E.inq || {}).ic == null ? "" : E.inq.ic, `min="0" step="1" placeholder="${T("إن وجدت", "if any")}"`) : "<span></span>"}${R.rate ? fld("year", T("سنة التنفيذ", "Execution year"), E.year, `min="${R.rate.base}" max="2040" step="1" placeholder="${R.rate.base}"`) : "<span></span>"}</div>`;
    h += `<div class="edu-btns"><button type="button" class="btn ghost" data-rd-reset>${T("إعادة المثال الافتراضي", "Reset to the default example")}</button></div>`;
    // everything below is optional: the road type and the terrain already give a value for each of these cells
    h += grpO("sec", isNew ? T("المقطع والرصف (اختياري)", "Section and pavement (optional)") : T("المقطع وحالة الطريق (اختياري)", "Section and road condition (optional)"));
    h += `<div class="row3">${fld("lw", T("عرض الحارة (م)", "Lane width (m)"), E.lw, 'min="2" max="4.5" step="0.05"')}${fld("gsh", T("كتف حصوي (م)", "Gravel shoulder (m)"), E.gsh, 'min="0" max="4" step="0.25"')}${isNew ? fld("plat", T("عرض المنصة (م)", "Platform (m)"), E.plat, 'min="0" max="80" step="0.1"') : "<span></span>"}</div>`;
    h += `<p class="hint">${T("الأكتاف لكل جانب، وفي الطريق المزدوج مجموع الكتفين لكل اتجاه.", "Shoulders are per side; for a dual carriageway, both shoulders of each direction together.")}</p>`;
    if (isNew) {
      h += `<div class="row2">${sel("surf", T("سطح الطريق", "Road surface"), [["paved", T("معبد", "Paved")], ["gravel", T("حصوي", "Gravel")], ["stone", T("رصف حجري", "Stone paving")]], E.surf)}${R.rate ? sel("env", T("المحيط", "Surroundings"), [["rural", T("خارج المدن", "Rural")], ["urban", T("داخل المدينة", "Urban")]], E.env) : "<span></span>"}</div>`;
      if (E.surf === "gravel") {
        const er = R.era || {};
        h += `<div class="row2">${fld("gwc", T("سماكة الطبقة الحصوية (مم)", "Gravel layer (mm)"), E.gwc, `min="50" max="400" step="25" placeholder="${esc(er.g15 || "")}"`)}<span></span></div>`;
        h += `<p class="hint">${T(`${er.g15} مم من G15 للطرق الحصوية الثانوية حسب ERA. للطرق الحصوية الرئيسية تحسب السماكة من فترة إعادة الفرش والفقد السنوي للحصى. عرض DC1 يساوي ${er.dc1} م و DC2 يساوي ${er.dc2} م.`, `${er.g15} mm of G15 for minor gravel roads per ERA. For major gravel roads the thickness is the regravelling period times the annual gravel loss. DC1 is ${er.dc1} m wide and DC2 ${er.dc2} m.`)}</p>`;
      } else if (E.surf === "stone") {
        h += `<p class="hint">${T("للشوارع داخل المدن. الكمية من العرض المرصوف في الطول، والسعر يشمل الحفر والتسوية وأساسا من الخرسانة العادية بسماكة 10 سم والرصف بمونة الإسمنت. قنوات التصريف والجدران والبردورات تدخل ببنودها.", "For streets within cities. The quantity is the paved width times the length, and the rate covers excavation, levelling, a 10 cm plain concrete base and paving in cement mortar. Drainage channels, walls and kerbs are entered under their own items.")}</p>`;
      } else {
        const ch = R.rn31.ch;
        h += sel("chart", T("لوحة الرصف في RN 31", "RN 31 pavement chart"), Object.keys(ch).map(k => [k, `${k.replace(/^F([12])$/, "LVR$1")} ${nm(ch[k])}`]).concat(R.rate && R.rate.hw ? [["HW", T("مقطع طريق مزدوج منشور", "Published dual carriageway section")]] : []), E.chart);
        if (E.chart === "HW") h += `<p class="hint">${T("طبقات منشورة ثابتة: 100 مم أسفلت و200 مم أساس و200 مم تحت أساس.", "Fixed published layers: 100 mm of asphalt, 200 mm base and 200 mm subbase.")}</p>`;
        else if (/^F/.test(E.chart)) h += `<div class="row2">${sel("lt", T("فئة الحركة (مليون ESA)", "Traffic class (million ESA)"), R.rn31.ftb.map(([k, t]) => [k, `${k} (${rg(t)})`]), E.lt)}${sel("sg", T("فئة التربة", "Subgrade class"), R.rn31.S.map(([k, t]) => [k, `${k} (CBR ${rg(t)})`]), E.sg)}</div>`;
        else {
          h += `<div class="row2">${sel("tc", T("فئة الحركة (مليون ESA)", "Traffic class (million ESA)"), R.rn31.T.filter(t => t[1] != null).map(([k, a, b]) => [k, `${k} (${a} ${T("إلى", "to")} ${b})`]), E.tc)}${sel("sg", T("فئة التربة", "Subgrade class"), R.rn31.S.map(([k, t]) => [k, `${k} (CBR ${rg(t)})`]), E.sg)}</div>`;
          const ko = R.rn31.k3.filter(k => k[0] === E.sg);
          if (ko.length) h += sel("cap", T("طبقة التأسيس (Key 3)", "Foundation layer (Key 3)"), (E.sg === "S2" ? [] : [[0, T("بدون، التأسيس من التربة نفسها", "None, the subgrade itself")]]).concat(ko.map((k, i) => [i + 1, `${k[1]} ${k[2]} ${T("مم يعطي", "mm gives")} ${k[3]}`])), E.sg === "S2" && !(+E.cap > 0) ? 1 : E.cap);
        }
      }
    } else {
      h += `<p class="hint">${T("أدخل نتائج مسح الحالة للقطاع المتجانس، أو افتراضات كل سيناريو عند غياب المسح، فيحسب البديلان ويظهر فرقهما. التقوية الإنشائية تحتاج تحقق إنشائي عند الاشتباه بفشل الأساس.", "Enter the condition survey results for the homogeneous section, or the assumptions of each scenario without a survey; both alternatives are then priced and compared. Structural strengthening needs a structural check where base failure is suspected.")}</p>`;
      h += `<div class="row2">${fld("rpot", T("ترقيع الحفر (% من المساحة)", "Pothole patching (% of area)"), E.rpot, 'min="0" max="100" step="0.5"')}${fld("rcrk", T("سد الشقوق (م لكل كم)", "Crack sealing (m per km)"), E.rcrk, 'min="0" step="10"')}</div>`;
      // the overlay of the structural rehabilitation from the existing road; one entered thickness replaces the calculation
      if (E.scn === "str" && R.rate && R.rate.ov) {
        h += `<div class="edu-og"><span class="edu-ogt">${T("حساب سماكة التغطية الإنشائية", "Structural overlay thickness")}</span><div class="row2">${fld("rha", T("الأسفلت القائم (مم)", "Existing asphalt (mm)"), E.rha, 'min="0" max="400" step="5"')}${sel("rcd", T("حالة الأسفلت القائم", "Condition of the existing asphalt"), [["good", T("سليم بدون تشققات", "Sound, uncracked")], ["fair", T("تشققات خفيفة أو هبوط بسيط", "Fine cracking or slight rutting")], ["poor", T("تشققات أو هبوط واضح", "Appreciable cracking or rutting")]], E.rcd)}</div>`;
        h += `<div class="row2">${fld("rhb", T("الأساس الحصوي القائم (مم)", "Existing granular base (mm)"), E.rhb, 'min="0" max="600" step="10"')}${sel("rtk", T("شاحنات ثقيلة يوميا", "Heavy trucks per day"), R.rate.ov.t.map(x => [x[0], x[0]]), E.rtk)}</div><div class="row2">${sel("rsg", T("التربة", "Subgrade"), [["p", T("ضعيفة CBR 3", "Poor, CBR 3")], ["m", T("متوسطة CBR 8", "Medium, CBR 8")], ["g", T("جيدة CBR 17", "Good, CBR 17")]], E.rsg)}<span></span></div>`;
        h += `<p class="hint">${T("طريقة Asphalt Institute IS-139 للحركة الخفيفة والمتوسطة حتى 100 شاحنة ثقيلة يوميا. الحركة الأعلى تحتاج تصميما بقياس الانحراف.", "Asphalt Institute IS-139 method for light to medium traffic, up to 100 heavy trucks a day. Heavier traffic needs a design from deflection measurements.")}</p></div>`;
      }
      h += `<div class="row2">${fld("rovf", T("تغطية السيناريو السطحي (مم)", "Surface overlay (mm)"), E.rovf, 'min="0" max="100" step="5"')}${fld("rovs", T("تغطية السيناريو الإنشائي (مم)", "Structural overlay (mm)"), E.rovs, 'min="0" max="200" step="5"')}</div>`;
      h += `<div class="row2">${fld("rdeep", T("إصلاح عميق (% من المساحة)", "Deep repair (% of area)"), E.rdeep, 'min="0" max="100" step="1"')}${fld("rmill", T("كشط (مم)", "Milling (mm)"), E.rmill, 'min="0" max="200" step="5"')}</div>`;
      h += `<label class="edu-opt"><input type="checkbox" data-rk="rseal" ${E.rseal ? "checked" : ""}><span>${T("إعادة معالجة سطحية DBST بدل التغطية عند صفر مم", "DBST reseal instead of an overlay at zero mm")}</span></label>`;
    }
    h += `</div></details>` + grpO("qty", T("كميات من المخططات (اختياري)", "Quantities from the drawings (optional)"));
    h += `<div class="row2"><label class="field"><span>${T("مرجع المخططات (رقم أو اسم)", "Drawings reference (number or name)")}</span><input type="text" data-rk="dqr" value="${esc(E.dqr || "")}" maxlength="120" autocomplete="off"></label><label class="field"><span>${T("تاريخ المخططات", "Date of the drawings")}</span><input type="date" data-rk="dqd" value="${esc(E.dqd || "")}"></label></div>`;
    h += `<p class="hint">${T("بعد كتابة المرجع والتاريخ تعد أبعاد الطريق والكميات المدخلة مأخوذة من المخططات، فيقل الاحتياطي في التقدير التفصيلي وتحسب ضمن المؤكد في النهائي. الخانة الفارغة تبقى كمية مرجعية.", "Once the reference and date are entered, the road dimensions and the entered quantities count as taken from the drawings: the contingency of a detailed estimate falls, and they count as confirmed in a final one. A blank cell stays a reference quantity.")}</p>`;
    const lb2 = L(), J = R.cmp && R.cmp.jahaf, grp = g => lb2.INQ.filter(r => r[0] === g && !["bridge", "ic"].includes(r[1]) && (isNew || !["icb", "icr", "icf"].includes(r[1])));
    ["ew", "pv", "dr", "st", "sf", "gen"].forEach(g => {
      h += `<div class="edu-og"><span class="edu-ogt">${esc(nm(lb2.GRP[g]))}</span><div class="row2 rd-q">` + grp(g).map(([, id, ar, en, u, pk]) =>
        fld("inq." + id, `${T(ar, en)} (${esc(P([lb2.UNIT[u].ar, lb2.UNIT[u].en]))}${pk ? T(" لكل كم", " per km") : ""})`, (E.inq || {})[id] == null ? "" : E.inq[id], 'min="0" step="any"')).join("") + `</div></div>`;
    });
    if (J) h += `<p class="hint">${T(`مرجع للمقارنة: طريق جحاف الضالع الجبلي (${fmt2(J.len / 1000)} كم) فيه لكل كم حفر عادي ${fmt(J.cut / J.len * 1000)} م³ وصخري ${fmt(J.rock / J.len * 1000)} م³ وردم ${fmt(J.fill / J.len * 1000)} م³، UNOPS 2022.`, `Comparison: the Jahaf Al Dhale mountain road (${fmt2(J.len / 1000)} km) has per km ${fmt(J.cut / J.len * 1000)} m3 common and ${fmt(J.rock / J.len * 1000)} m3 rock excavation and ${fmt(J.fill / J.len * 1000)} m3 fill, UNOPS 2022.`)}</p><button type="button" class="btn ghost" data-rd-jahaf>${T("استخدم كميات جحاف للكيلومتر", "Use the Jahaf quantities per km")}</button>`;
    h += `<p class="hint">${R.rate ? T("الخانة الفارغة تأخذ كمية السيناريو المرجعي الظاهرة فيها بلون باهت، وصفر يلغي البند. الجسور تدخل بمساحة سطحها. تجهيز الموقع محمل على أسعار البنود المرجعية فلا يضاف مرة ثانية. قبل الاعتماد تستبدل الكميات المرجعية بكميات المخططات والدراسة الهيدرولوجية.", "A blank cell takes the reference scenario quantity shown faintly in it; zero removes the item. Bridges are entered by deck area. Mobilisation is carried in the reference rates, so it is not added again. Before approval, replace the reference quantities with those of the drawings and the hydrological study.") : T("الإنارة بدراسة ضوئية والتصريف بدراسة هيدرولوجية.", "Lighting needs a photometric study and drainage a hydrological study.")}</p>`;
    h += `</div></details>` + grpO("add", T("الإشراف والاحتياطي (اختياري)", "Supervision and contingency (optional)"));
    h += `<div class="row2">${fld("supm", T("الإشراف الهندسي (شخص شهر)", "Engineering supervision (person-months)"), E.supm, 'min="0" step="1"')}${fld("supr", T("التكلفة الشهرية للشخص (ر.س)", "Monthly cost per person (SAR)"), E.supr, 'min="0" step="100"')}</div>`;
    h += `<div class="row2">${fld("util", T("ترحيل المرافق والخدمات (ر.س)", "Utility relocation (SAR)"), E.util, 'min="0" step="1000"')}<span></span></div>`;
    h += `<div class="row2">${fld("cpct", T("نسبة الاحتياطي (%)", "Contingency (%)"), E.cpct, 'min="0" max="50" step="1" placeholder=""')}<span></span></div>`;
    h += `<p class="hint">${T("الاحتياطي يتبع نوع التقدير حسب مدى FHWA: مبدئي، ثم تفصيلي يقل مع كميات المخططات، ثم نهائي يقل حتى الصفر مع اكتمال التأكيد. النسبة المكتوبة هنا تحل محله. الأسعار لا تشمل الضرائب.", "The contingency follows the estimate type on the FHWA ranges: preliminary, then detailed, falling with drawing quantities, then final, falling to zero as the value is confirmed. A share entered here replaces it. Prices exclude taxes.")}</p>`;
    h += `</div></details>`;
    $("rd-form").innerHTML = h;
  }
  // the scenario quantities as faint placeholders of the blank cells: per km for earthworks, project totals for the rest
  function phs(X, R) {
    const lb = L(), rh = (E.ter !== "none" && R.rate && R.rate.rh) || {};
    lb.INQ.forEach(([, id, , , , pk]) => { const el = document.querySelector(`#rd-form [data-rk="inq.${id}"]`); if (!el || id === "bridge" || id === "ic") return; if (id === "icb" || id === "icr" || id === "icf") { const l = X.B.lines.find(x => x.id === id && x.scen); el.placeholder = l ? String(Math.round(l.len || l.q)) : ""; return; } const v = X.B.SC.q[id]; el.placeholder = v > 0 ? String(Math.round(pk ? v : v * (+E.len || 0))) : ""; });
    ["rpot", "rcrk", "rdeep", "rmill", "rovf", "rovs"].forEach(k => { const el = document.querySelector(`#rd-form [data-rk="${k}"]`); if (el) el.placeholder = rh[k] != null ? String(rh[k]) : ""; });
    { const el = document.querySelector('#rd-form [data-rk="cpct"]'); if (el) el.placeholder = E.cpct === "" || E.cpct == null ? String(X.cp) : ""; }
    { const el = document.querySelector('#rd-form [data-rk="rovs"]'), oc = L().overlay(E, R); if (el && oc) el.placeholder = String(oc.mm); }
  }
  // the estimate type, the same choice and wording as in the other sectors
  const ESTN = [null, ["مبدئي", "Preliminary"], ["تفصيلي", "Detailed"], ["نهائي", "Final"]], cfP = X => Math.floor(X.conf * 100 + 1e-9);
  const estN = X => P(ESTN[X.eff]), estAr = X => `${ESTN[X.eff][0]}${X.ac ? ` (AACE Class ${X.ac[0]})` : ""}${X.pend ? `، في طريقه للنهائي، المؤكد ${cfP(X)}%` : ""}`;
  const estEn = X => `${ESTN[X.eff][1]}${X.ac ? ` (AACE Class ${X.ac[0]})` : ""}${X.pend ? `, on its way to final, ${cfP(X)}% confirmed` : ""}`, estT = X => T(estAr(X), estEn(X));
  function estBars(X) {
    const N = [null, ["سعر سريع من المقطع القياسي لنوع الطريق في طوله وعرضه، بدون تعديلات الجدول والتفاصيل الاختيارية.", "A quick price from the standard section of the road type over its length and width, without the edits of the bill and the optional details."],
      ["جدول كميات من مقطع الطريق وتصميم الرصف وطبيعة الأرض.", "A bill of quantities from the road section, the pavement design and the terrain."], ["الكميات من المخططات والأسعار من عروض أو عقود.", "Quantities from the drawings and rates from quotations or contracts."]];
    document.querySelectorAll("#roads [data-rclsbar]").forEach((el, j) => {
      el.innerHTML = `<span class="cls-l">${T("نوع التقدير", "Estimate type")}</span><div class="seg">${[1, 2, 3].map(v => `<label class="chip"><input type="radio" name="rcls-${j}" data-rcls="${v}" ${X.est === v ? "checked" : ""}><span>${esc(P(ESTN[v]))}</span></label>`).join("")}</div>
        <span class="cls-n">${X.pend ? esc(T(`تفصيلي، في طريقه للنهائي، المؤكد ${cfP(X)}%.`, `Detailed, on its way to final, ${cfP(X)}% confirmed.`)) + " " : ""}${esc(P(N[X.est]))}${X.eff === 2 && X.qs > 0 ? " " + esc(T(`كميات المخططات ${Math.floor(X.qs * 100 + 1e-9)}% من القيمة.`, `Drawing quantities cover ${Math.floor(X.qs * 100 + 1e-9)}% of the value.`)) : ""}${X.eff === 3 ? " " + esc(T(`المؤكد ${cfP(X)}%.`, `${cfP(X)}% confirmed.`)) : ""} ${T("الاحتياطي", "Contingency")} <span class="num">${fmt2(X.cp)}%</span>${X.ac ? esc(T(`، وقد تقل التكلفة الفعلية حتى ${Math.abs(X.ac[2])}% أو تزيد حتى ${X.ac[4]}%`, `; the actual cost may be up to ${Math.abs(X.ac[2])}% lower or ${X.ac[4]}% higher`)) : ""}.</span>`;
      el.classList.toggle("pre", X.est === 1);
    });
  }

  const unit = r => r.a ? [r.a, T("م²", "m2")] : [r.len, T("كم", "km")], CV = { award: ["عقد مرسى", "Contract award"], est: ["تكلفة تقديرية", "Estimated cost"], bud: ["موازنة أو متوسط منشور", "Budget or published average"] };
  // published projects with their documented specification, at the medium level and the project's location, moved to the base year
  function refRows(R) {
    const px = PX(), by = (R.rate || {}).base; if (!R.rate) return [];
    return ((R.cmp || {}).ref || []).map(r => { const X = L().price(Object.assign(fresh(), r.e, { lv: 1, year: by }), R, null, px), u = UPD(r.y, by), pub = r.v * u.mid; return { r, pub, u, app: X.sub }; }).sort((a, b) => (b.r.c === "award") - (a.r.c === "award"));
  }
  const refTable = m => `<div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("المشروع المنشور ومواصفاته", "Published project and its specification")}</th><th class="n">${T("قيمته بأسعار اليوم (ر.س)", "Its value at current prices (SAR)")}</th><th class="n">${T("حساب التطبيق بنفس المواصفات (ر.س)", "App, same specification (SAR)")}</th><th>${T("نوع القيمة", "Type of value")}</th></tr></thead><tbody>` +
    m.map(x => { const u = unit(x.r); return `<tr data-ref="${esc(x.r.t)}"><td>${esc(P([x.r.ar, x.r.en]))}<div class="hint">${esc(P(x.r.s))}${T("، ", ", ")}${esc(P(x.r.src))}</div></td><td class="n">${fmt(x.pub)}<div class="hint">${fmt(x.pub / u[0])} ${T("لكل", "per")} ${u[1]}</div>${x.u && x.u.ix ? `<div class="hint">${fmt(x.r.v * x.u.lo)} ${T("إلى", "to")} ${fmt(x.r.v * x.u.hi)}</div>` : ""}</td><td class="n">${fmt(x.app)}<div class="hint">${fmt(x.app / u[0])} ${T("لكل", "per")} ${u[1]}</div></td><td>${esc(P(CV[x.r.c] || CV.est))}</td></tr>`; }).join("") + `</tbody></table></div>`;

  // the price indices card: the same card and refresh as the health pricer, with the effect on this estimate
  const MN = [["يناير", "January"], ["فبراير", "February"], ["مارس", "March"], ["أبريل", "April"], ["مايو", "May"], ["يونيو", "June"], ["يوليو", "July"], ["أغسطس", "August"], ["سبتمبر", "September"], ["أكتوبر", "October"], ["نوفمبر", "November"], ["ديسمبر", "December"]];
  const mon = (m, ar) => { const p = String(m || "").split("-"), n = MN[+p[1] - 1]; return n ? `${ar ? n[0] : P(n)} ${p[0]}` : String(m || ""); };
  let ixMsg = "", ixBusy = false;
  // each index with its publisher, its latest release, its official source and what it moves
  const IXU = { die: ["اليمن، الأعمال الترابية", "Yemen, earthworks", "يطبق على الأعمال الترابية والطبقات الحبيبية مع مؤشر تكاليف البناء", "Applies to earthworks and granular layers with the construction cost index"],
    cci: ["السعودية، الأعمال الإنشائية", "Saudi Arabia, structures", "يطبق على الخرسانة والتصريف والجسور وجزء العمالة والمعدات", "Applies to concrete, drainage, bridges and the labour and equipment share"],
    asu: ["عالمي، الأسفلت", "International, asphalt", "يطبق على أعمال الأسفلت مع مؤشر TP09", "Applies to asphalt works with the TP09 index"], asf: ["عالمي، الأسفلت", "International, asphalt", "يطبق على أعمال الأسفلت مع مؤشر WPU1394", "Applies to asphalt works with the WPU1394 index"],
    ear: ["عالمي، للمراجعة", "International, for review", "لمراجعة حركة الأعمال الترابية فقط، ولا يدخل في السعر", "For reviewing the earthworks movement only, outside the price"],
    civ: ["عالمي، المشاريع القديمة", "International, older projects", "يستخدم مع NHCCI لتحديث قيم المشاريع المنشورة القديمة", "Used with NHCCI to update the values of older published projects"], nhc: ["عالمي، المشاريع القديمة", "International, older projects", "يستخدم مع TP02 لتحديث قيم المشاريع المنشورة القديمة", "Used with TP02 to update the values of older published projects"] };
  const IXK = ["die", "cci", "asu", "asf", "ear", "civ", "nhc"];
  const pct = v => `<span class="num" dir="ltr">${v >= 0 ? "+" : ""}${v.toFixed(1)}%</span>`;
  // the series as shown: the construction index is shared with the health pricer, with the base month of the roads rates
  const ixSer = A => { const d = A.rd, c = A.cci; return Object.assign({ cci: { ar: "الرقم القياسي لتكاليف البناء", en: "Construction Cost Index", by: ["الهيئة العامة للإحصاء، أساس 2023 = 100", "GASTAT, 2023 = 100"], src: c.src, base: d.cb || c.base, now: c.now } }, d.s); };
  const ixTx = (o, l) => `${l ? o.ar : T(o.ar, o.en)}، ${l ? o.by[0] : P(o.by)}`;
  function renderIx(X) {
    const el = $("rd-ix"), ln = $("rd-ixl"); if (!el) return; const A = PX().ix, I = L().ixState(A), pin = L().ixPin(E);
    document.querySelector('#roads [data-rtab="idx"]').hidden = !I.on; el.hidden = !I.on; ln.hidden = !I.on && !pin;
    // one line under the total: the release behind the price, and for a saved project its held release with the way to update it
    if (!ln.hidden) { const b0 = X.sub - X.upd, ef = b0 > 0 && Math.abs(X.upd / b0) >= 0.0005 ? `${T("، وأثرها على الأعمال", ", effect on the works")} ${pct(X.upd / b0 * 100)}` : "", live = pin && I.on ? PR(Object.assign({}, E, { px: undefined }), D()) : null, df = live && X.total > 0 ? (live.total / X.total - 1) * 100 : 0;
      ln.innerHTML = `<span>${pin ? T("أسعار هذا المشروع مثبتة على مؤشرات", "This project is held on the indices of") : T("الأسعار محدثة بمؤشرات رسمية حتى", "Prices updated by official indices to")} ${esc(mon(pin ? E.px.d : A.rd.asOf))}${ef}</span>` + (Math.abs(df) >= 0.05 ? ` <button type="button" class="btn ghost" id="rd-ix-un">${T("تحديث السعر إلى آخر نشرة", "Update the price to the latest release")} ${pct(df)}</button>` : "") + (I.on ? ` <button type="button" class="btn ghost" data-rtab="idx">${T("المؤشرات ومصادرها", "Indices and sources")}</button>` : ""); }
    if (!I.on || TAB !== "idx") return;
    const d = A.rd, S = ixSer(A), nf = v => Number(v).toLocaleString("en-US", { maximumFractionDigits: 3 });
    const card = k => { const o = S[k]; if (!o || !o.now) return ""; const f = o.base && o.base.v > 0 ? o.now.v / o.base.v : 0, ch = (f - 1) * 100;
      return `<div class="ix-i" data-ix="${k}"><div class="ix-top"><span class="ix-tag">${esc(T(IXU[k][0], IXU[k][1]))}</span><a class="ix-src" href="${esc(o.src || "#")}" target="_blank" rel="noopener">${T("المصدر الرسمي", "Official source")}</a></div>
        <div class="ix-nm">${esc(T(o.ar, o.en))}</div><div class="ix-by">${esc(P(o.by))}</div>
        <div class="ix-v"><span class="num">${nf(o.now.v)}</span><small>${T("آخر نشرة", "latest release")} ${esc(mon(o.now.m))}</small></div>
        ${f ? `<div class="ix-row"><span>${T("الأساس", "Base")} ${esc(mon(o.base.m))}: <b class="num">${nf(o.base.v)}</b></span><span class="ix-ch ${ch > 0 ? "up" : ch < 0 ? "dn" : ""}">${T("التغير منذ الأساس", "Change since the base")} <b class="num" dir="ltr">${ch >= 0 ? "+" : ""}${ch.toFixed(2)}%</b></span></div>` : ""}
        <div class="ix-ap">${esc(T(IXU[k][2], IXU[k][3]))}${f && k !== "ear" ? `${T("، المعامل", ", factor")} <b class="num">${f.toFixed(4)}</b>` : ""}</div>
        ${o.st === "unreachable" ? `<div class="ix-ap">${T("تعذر الوصول إلى المصدر، والمعروض آخر قيمة معتمدة", "The source could not be reached; the last accepted value is shown")}</div>` : o.st === "rejected" ? `<div class="ix-ap">${T("نشرة جديدة بفرق كبير لم تعتمد آليا حتى تراجع", "A new release with a large change is held for review")}</div>` : ""}</div>`; };
    el.innerHTML = `<div class="ix-h"><h2 id="rd-ix-h">${T("مؤشرات الأسعار المرتبطة", "Linked price indices")}</h2>
      <p class="hint">${T("كل بند يتحرك بمؤشر أعماله من شهر الأساس حتى آخر نشرة. البنود المأخوذة من قيم منشورة محدثة لسنة 2026 تبدأ من آخر نشرة وقت معايرتها. ويتم التحقق من المؤشرات يوميا من مصادرها الرسمية.", "Each item moves with the index of its work from the base month to the latest release. The items taken from published values already moved to 2026 start from the latest release at their calibration. The indices are checked daily at their official sources.")}</p></div>
      <div class="ix-g">${IXK.map(card).join("")}</div>
      <div class="ix-f"><span class="ix-chk">${T("آخر تحقق من المصادر", "Last check of the sources")} <b class="num" dir="ltr">${esc(d.fetchedAt || "")}</b></span>
        <button type="button" class="btn" id="rd-ix-go" ${ixBusy ? "disabled" : ""}>${ixBusy ? T("جاري التحقق من المصادر", "Checking the sources") : T("تحديث المؤشرات", "Refresh the indices")}</button>
        <span class="ix-msg" id="rd-ix-msg" role="status" aria-live="polite">${esc(ixMsg)}</span></div>`;
  }
  // the indices of the moment, held with the estimate when it is saved
  function ixHold() {
    if (L().ixPin(E)) return; const A = PX().ix, I = L().ixState(A); if (!I.on) { delete E.px; return; }
    const S = ixSer(A); E.px = { d: A.rd.asOf, y: I.y, as: I.as, ew: I.ew, cn: I.cn, l: I.l, n: Object.fromEntries(["die", "cci", "asu", "asf"].filter(k => S[k]).map(k => [k, [S[k].now.m, S[k].now.v]])) };
  }
  async function ixGo() {
    if (ixBusy) return; const key = () => { const q = (PX().ix || {}); return JSON.stringify([q.cci && q.cci.now].concat(Object.values((q.rd || {}).s || {}).map(o => o.now))); }, b = key();
    ixBusy = true; ixMsg = ""; renderIx(last);
    const r = await H().idxRefresh(), S = r && r.idx && r.idx.rd ? Object.values(r.idx.rd.s) : null; ixBusy = false;
    const n = S ? S.filter(o => o.st === "unreachable").length : 0;
    ixMsg = !S ? T("تعذر التحديث الآن، والأسعار على آخر قيمة معتمدة.", "Could not refresh now; the prices stay on the last accepted values.")
      : (key() !== b ? T("صدرت نشرة جديدة، وتم تحديث الأسعار.", "A new release is out and the prices are updated.") : n ? "" : T("المؤشرات على آخر نشرة.", "The indices are at their latest release.")) + (n ? T(` تعذر الوصول إلى ${n} من المصادر، وبقيت على آخر قيمة معتمدة.`, ` ${n} of the sources could not be reached and stay on the last accepted value.`) : "");
    ixMsg = ixMsg.trim(); render();
  }

  function render() {
    if (!E) return;
    const R = D(); if (!R) return;
    const lb = L(), X = PR(E, R); last = X;
    const wk = workOf(E), WN = { new: T("طريق جديد", "New road"), mnt: T("صيانة جزئية", "Partial maintenance"), sur: T("تأهيل سطحي", "Surface rehabilitation"), str: T("تأهيل إنشائي", "Structural rehabilitation") }, c0 = RC.find(c => c[0] === rcOf(E)), sep = T("، ", ", ");
    const locN = (PX().locs[+E.loc || 0] || {}).name, lvN = [T("مستوى أدنى", "low level"), T("مستوى متوسط", "medium level"), T("مستوى أعلى", "high level")][+E.lv] || "";
    $("rd-desc").textContent = [E.name, c0 ? T(c0[1], c0[2]) : T("مقطع مدخل", "Entered section"), WN[wk], `${fmt2(E.len)} ${T("كم", "km")}`, `${T("عدد الحارات", "lanes")} ${fmt2(E.lanes)}`, `${T("عرض مرصوف", "paved width")} ${fmt2(X.B.W.paved)} ${T("م", "m")}`, R.rate ? lvN : "", R.rate && locN ? tr(locN) : "", T(`تقدير ${ESTN[X.eff][0]}`, `${ESTN[X.eff][1].toLowerCase()} estimate`)].filter(Boolean).join(sep);
    $("rd-total").textContent = fmt(X.total); $("rd-km").textContent = fmt(X.perKm); $("rd-usd").textContent = fmt(X.total / 3.75);
    $("rd-gap").textContent = X.gap ? `${T("بنود بدون سعر:", "Items without a rate:")} ${X.gap}. ${T("الإجمالي ناقص قيمتها، ولا تدخل بقيمة صفر.", "The total lacks them; they do not count as zero.")}` : "";
    $("rd-gap").hidden = !X.gap;
    const ac = X.ac, ab = Math.abs;
    $("rd-range").textContent = ac ? T(`تقدير ${ESTN[X.eff][0]}: التكلفة الفعلية قد تقل ${ab(ac[1])}% إلى ${ab(ac[2])}% أو تزيد ${ab(ac[3])}% إلى ${ab(ac[4])}% حسب AACE Class ${ac[0]}.${X.pend ? ` في طريقه للنهائي، المؤكد ${cfP(X)}%.` : ""}`, `${ESTN[X.eff][1]} estimate: the actual cost may be ${ab(ac[1])}% to ${ab(ac[2])}% lower or ${ab(ac[3])}% to ${ab(ac[4])}% higher, per AACE Class ${ac[0]}.${X.pend ? ` On its way to final, ${cfP(X)}% confirmed.` : ""}`) : "";
    phs(X, R); estBars(X); renderIx(X);
    const w = X.B.gaps.concat(X.warn);
    $("rd-warn").hidden = !w.length; $("rd-warn").innerHTML = w.map(x => `<div>${esc(P(x))}</div>`).join("");
    // the same road under each type of work side by side; a gravel or stone surface has only the new road
    const cols = (E.kind === "new" && E.surf !== "paved" ? ["new"] : ["new", "mnt", "sur", "str"]).map(k => ({ k, X: k === wk ? X : PR(Object.assign({}, E, k === "new" ? { kind: "new", surf: "paved" } : { kind: "rehab", scn: k }), R) }));
    const sg = (Y, gs) => Y.B.lines.reduce((a, l) => a + (gs.includes(l.g) ? l.amt || 0 : 0), 0), base = cols[0].X.total;
    const row = (t, f, c) => `<tr${c ? ` class="${c}"` : ""}><td>${esc(t)}</td>${cols.map(q => `<td class="n${q.k === wk ? " sel" : ""}">${f(q.X)}</td>`).join("")}</tr>`, num = f => Y => fmt(f(Y));
    $("rd-build").innerHTML = `<thead><tr><th>${T("البند", "Item")}</th>${cols.map(q => `<th class="n${q.k === wk ? " sel" : ""}">${WN[q.k]}</th>`).join("")}</tr></thead><tbody>` +
      row(T("الأعمال الترابية", "Earthworks"), num(Y => sg(Y, ["gen", "ew"]))) + row(T("الرصف والأسفلت", "Pavement and asphalt"), num(Y => sg(Y, ["pv", "rh"]))) + row(T("التصريف والعبارات", "Drainage and culverts"), num(Y => sg(Y, ["dr"]))) +
      row(T("الجسور والجدران والحماية", "Bridges, walls and protection"), num(Y => sg(Y, ["st"]))) + row(T("السلامة والإنارة والأرصفة", "Safety, lighting and sidewalks"), num(Y => sg(Y, ["sf"]))) +
      row(T("الإشراف الهندسي", "Engineering supervision"), num(Y => Y.sup)) + (X.util > 0 ? row(T("ترحيل المرافق والخدمات", "Utility relocation"), num(Y => Y.util)) : "") + row(`${T("الاحتياطي", "Contingency")} ${fmt2(X.cp)}%`, num(Y => Y.cont)) +
      row(T("الإجمالي بدون ضرائب (ر.س)", "Total, excluding taxes (SAR)"), num(Y => Y.total), "total") + row(T("تكلفة الكيلومتر (ر.س)", "Cost per km (SAR)"), num(Y => Y.perKm), "total") + row(T("ما يعادل بالدولار", "USD equivalent"), num(Y => Y.total / 3.75)) +
      (cols.length > 1 && base > 0 ? row(T("النسبة من الطريق الجديد", "Share of the new road"), Y => Math.round(Y.total / base * 100) + "%") : "") + `</tbody>`;
    { const el = $("rd-basis"); el.hidden = !(X.sub > 0) || !R.rate;
      if (!el.hidden) el.textContent = ((X.scen ? T("الكميات محسوبة من نوع الطريق وطبيعة الأرض، وتستبدل بكميات المخططات عند توفرها. ", "Quantities come from the road type and the terrain, and are replaced by the drawing quantities when available. ") : "") + (X.by.for > 0 ? T(`أسعار أجنبية منشورة في ${Math.max(1, Math.round(X.by.for / X.sub * 100))}% من قيمة الأعمال.`, `Published foreign rates cover ${Math.max(1, Math.round(X.by.for / X.sub * 100))}% of the works value.`) : "")).trim(); el.hidden = el.hidden || !el.textContent; }
    // the check against published projects: each one priced by the app with its own documented specification
    { const el = $("rd-chk"), all = refRows(R), t = refT(E), m = all.filter(x => x.r.t === t); el.hidden = !all.length;
      const pu = m.map(x => x.pub / unit(x.r)[0]), au = m.map(x => x.app / unit(x.r)[0]), sp = v => { const a = fmt(Math.min(...v)), b = fmt(Math.max(...v)); return a === b ? a : `${a} ${T("إلى", "to")} ${b}`; };
      const txt = m.length ? `${T("المنشور", "Published")} ${sp(pu)}${T("، ", ", ")}${T("التطبيق", "app")} ${sp(au)} ${T("ر.س لكل", "SAR per")} ${unit(m[0].r)[1]}` : T("لا يوجد مشروع منشور بهذه المواصفات", "no published project with this specification");
      el.innerHTML = `<summary>${T("التحقق من السعر", "Price check")} <span class="rd-chip">${txt}</span></summary>` + (m.length ? refTable(m) : `<p class="hint">${T("السعر هنا من البنود المرجعية فقط، بدون مشروع منشور يقارن به.", "The price here rests on the reference items only, with no published project to compare with.")}</p>`); }
    // a structural rehabilitation above the new road looks wrong without its reason: the asphalt thickness on each side
    { const n = (cols.find(q => q.k === "new") || {}).X, t = (cols.find(q => q.k === "str") || {}).X, el = $("rd-why"), mm = n ? n.B.lines.reduce((a, l) => a + (l.id.startsWith("pv_") && (l.mat === "AC/HRA" || l.mat === "DBM") ? l.mm : 0), 0) : 0, ov = t ? (t.B.lines.find(l => l.id === "r_ov") || {}).mm || 0 : 0;
      el.hidden = !(n && t && t.total > n.total && ov > mm && mm > 0);
      el.textContent = el.hidden ? "" : T(`التأهيل الإنشائي أعلى من الجديد هنا لأن تغطيته الإسفلتية ${ov} مم، وأسفلت الطريق الجديد ${mm} مم لفئة الحركة المختارة. عدل السماكة من التفاصيل الاختيارية.`, `Structural rehabilitation is above the new road here because its asphalt overlay is ${ov} mm, while the new road has ${mm} mm of asphalt for the chosen traffic class. Change the thickness in the optional details.`); }
    { const d = dirty(), u = $("rd-unsaved"); u.hidden = !d && !pjCur;
      u.textContent = d ? (pjCur ? T("تعديلات غير محفوظة على المشروع المفتوح: ", "Unsaved changes to the open project: ") + pjCur.name : T("هذا التقدير غير محفوظ في حسابك. احفظه من صفحة مشاريعي.", "This estimate is not saved to your account. Save it from the My projects page."))
        : T("المشروع المفتوح محفوظ: ", "The open project is saved: ") + (pjCur ? pjCur.name : ""); u.classList.toggle("err", d);
      // the reference rates themselves may have been revised since the project was saved: say so instead of a silent change
      if (!d && pjCur && pjTot > 0 && Math.abs(X.total - pjTot) > 1) u.textContent += T(`. إجماليه عند الحفظ ${fmt(pjTot)} ر.س، وتغير لأن الأسعار المرجعية روجعت بعد حفظه.`, `. Its total when saved was ${fmt(pjTot)} SAR; it changed because the reference rates were revised after that.`); }
    if (TAB === "boq") renderBoq(X);
    if (TAB === "out") renderOut(X);
    if (TAB === "doc") renderDoc(X);
    document.querySelectorAll("#roads select[data-rbqp]").forEach(x => { if (!x.options.length) x.innerHTML = `<option value="p">${esc(T("مسعر (نسخة داخلية)", "Priced (internal copy)"))}</option><option value="u">${esc(T("غير مسعر (للمقاولين)", "Unpriced (for contractors)"))}</option>`; x.value = docO().bq === "u" ? "u" : "p"; });
  }

  // the bill with a rate and its evidence for each line, and a price analysis on demand
  function renderBoq(X) {
    const lb = L(), R = D(), un = u => esc(P([lb.UNIT[u].ar, lb.UNIT[u].en]));
    $("rd-bq-n").textContent = `${T("عدد البنود", "Items")} ${X.B.lines.length}${T("، ", ", ")}${T("المسعر", "priced")} ${X.n}${T("، ", ", ")}${T("بدون سعر", "without a rate")} ${X.gap}`;
    $("rd-edit").textContent = EDIT ? T("إنهاء التعديل", "Finish editing") : T("تعديل الكميات والأسعار", "Edit quantities and rates"); $("rd-edit").setAttribute("aria-pressed", String(EDIT)); $("rd-edit").hidden = X.est === 1; $("rd-edit-n").hidden = !EDIT || X.est === 1;
    if (!EDIT || X.est === 1) {
      let t = `<thead><tr><th>${T("البند", "Item")}</th><th>${T("الوحدة", "Unit")}</th><th class="n">${T("الكمية", "Quantity")}</th><th class="n">${T("سعر الوحدة (ر.س)", "Unit rate (SAR)")}</th><th class="n">${T("الإجمالي (ر.س)", "Total (SAR)")}</th></tr></thead><tbody>`, g = "";
      X.B.lines.forEach(l => {
        if (l.g !== g) { g = l.g; t += `<tr class="grp"><td colspan="4">${esc(nm(lb.GRP[g]))}</td><td class="n">${fmt(X.B.lines.reduce((a, z) => a + (z.g === g ? z.amt || 0 : 0), 0))}</td></tr>`; }
        t += `<tr data-rl="${esc(l.id)}" class="${l.p == null ? "gap" : ""}"><td>${esc(T(l.ar, l.en))}</td><td>${un(l.u)}</td><td class="n">${fmt2(Math.round(l.q * 10) / 10)}</td><td class="n">${l.p != null ? fmt2(l.p) : `<span class="err">${T("بدون سعر", "No rate")}</span>`}</td><td class="n">${l.amt != null ? fmt(l.amt) : ""}</td></tr>`;
      });
      $("rd-bq").innerHTML = t + `<tr class="tot"><td colspan="4">${T("إجمالي الأعمال", "Works total")}</td><td class="n">${fmt(X.sub)}</td></tr></tbody>`;
      return;
    }
    let h = `<thead><tr><th>${T("البند", "Item")}</th><th>${T("الوحدة", "Unit")}</th><th class="n">${T("الكمية", "Quantity")}</th><th>${T("سعر الوحدة (ر.س)", "Unit rate (SAR)")}</th><th>${T("الدليل", "Evidence")}</th><th>${T("المصدر والتاريخ", "Source and date")}</th><th class="n">${T("الإجمالي", "Total")}</th></tr></thead><tbody>`;
    let g0 = "";
    X.B.lines.forEach(l => {
      if (l.g !== g0) { g0 = l.g; h += `<tr class="grp"><td colspan="7">${esc(nm(lb.GRP[l.g]))}</td></tr>`; }
      const r = (E.rt || {})[l.id] || {}, an = (E.an || {})[l.id], isA = Array.isArray(an) && an.length, ref = l.r && l.r.ref;
      h += `<tr data-rl="${esc(l.id)}" class="${l.p == null ? "gap" : ""}"><td>${esc(T(l.ar, l.en))}<div class="hint">${esc(P(l.basis))}${l.ovr != null ? ` · ${T("كمية معدلة", "quantity edited")}${l.ovr ? ": " + esc(l.ovr) : ""}` : ""}</div></td>
        <td>${esc(P([lb.UNIT[l.u].ar, lb.UNIT[l.u].en]))}</td><td class="n"><input type="number" class="edu-in" data-rq="${esc(l.id)}" value="${Math.round(l.q * 100) / 100}" min="0" step="any" aria-label="${T("الكمية", "Quantity")}"></td>
        <td>${isA ? `<b>${l.p != null ? fmt2(l.p) : T("التحليل ناقص", "Analysis incomplete")}</b>` : `<input type="number" class="edu-in" data-rp="${esc(l.id)}" value="${esc(r.p == null ? "" : r.p)}" ${ref ? `placeholder="${esc(fmt2(l.p))}"` : ""} min="0" step="any" aria-label="${T("سعر الوحدة", "Unit rate")}">`}</td>
        <td>${isA ? esc(nm(lb.EV.anal)) : `<select data-rv="${esc(l.id)}" aria-label="${T("نوع الدليل", "Evidence type")}">${ref ? `<option value="" selected>${esc(nm(lb.EV[l.r.k]))}</option>` : ""}${lb.EVU.map(k => `<option value="${k}" ${!ref && (r.k || "quote") === k ? "selected" : ""}>${esc(nm(lb.EV[k]))}</option>`).join("")}</select>`}</td>
        <td><div class="rd-src">${isA ? "" : `<input type="text" class="edu-in" data-rs="${esc(l.id)}" value="${esc(r.s || "")}" maxlength="160" placeholder="${T("المصدر", "Source")}"><input type="date" class="edu-in" data-rdt="${esc(l.id)}" value="${esc(r.d || "")}"><input type="number" class="edu-in" data-rvd="${esc(l.id)}" value="${esc(r.v || "")}" min="0" step="1" placeholder="${T("صلاحية بالأيام", "Validity, days")}">`}
          <button type="button" class="btn ghost" data-ran="${esc(l.id)}">${isA ? T("تعديل التحليل", "Edit analysis") : T("تحليل السعر", "Price analysis")}</button></div></td>
        <td class="n">${l.amt != null ? fmt(l.amt) : `<span class="err">${T("بدون سعر", "No rate")}</span>`}</td></tr>`;
      if (OPEN === l.id) h += `<tr class="rd-an"><td colspan="7">${anHtml(l, R)}</td></tr>`;
    });
    h += `</tbody>`;
    $("rd-bq").innerHTML = h;
  }
  function anHtml(l, R) {
    const lb = L(); let rows = (E.an || {})[l.id];
    if (!Array.isArray(rows) || !rows.length) rows = lb.anDefault(l, R) || [{ n: "", u: "", q: "", p: "", s: "" }];
    return `<div class="rd-anb"><b>${T("تحليل سعر", "Price analysis")}: ${esc(T(l.ar, l.en))}</b><table class="bq-table"><thead><tr><th>${T("المورد", "Resource")}</th><th>${T("الوحدة", "Unit")}</th><th>${T("الكمية لكل وحدة بند", "Quantity per item unit")}</th><th>${T("سعر المورد (ر.س)", "Resource price (SAR)")}</th><th>${T("المصدر والتاريخ", "Source and date")}</th><th></th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr data-ai="${i}"><td><input type="text" data-af="n" value="${esc(r.n)}" maxlength="120"></td><td><input type="text" data-af="u" value="${esc(r.u)}" maxlength="20"></td><td><input type="number" data-af="q" value="${esc(r.q)}" min="0" step="any"></td><td><input type="number" data-af="p" value="${esc(r.p)}" min="0" step="any"></td><td><input type="text" data-af="s" value="${esc(r.s)}" maxlength="160"></td><td><button type="button" class="btn ghost" data-adel="${i}">${T("حذف", "Delete")}</button></td></tr>`).join("") +
      `</tbody></table><div class="edu-btns"><button type="button" class="btn ghost" data-aadd>${T("إضافة مورد", "Add resource")}</button><button type="button" class="btn" data-asave="${esc(l.id)}">${T("حفظ التحليل", "Save analysis")}</button><button type="button" class="btn ghost" data-aoff="${esc(l.id)}">${T("إلغاء التحليل", "Remove analysis")}</button></div>
      <p class="hint">${T("سعر البند يساوي مجموع الكمية في سعر المورد، ويحسب فقط عند تسعير كل الموارد. لكل مورد مصدر وتاريخ، وسعر المورد الأصلي بعملته يكتب في المصدر.", "The item rate is the sum of quantity times resource price, and counts only when every resource is priced. Each resource carries its source and date, with the supplier's original price and currency in the source.")}</p></div>`;
  }

  // how the reference rates are made: the method and the standards behind it, on the estimate page and in the export
  const METH = [["السعر المرجعي لكل بند محسوب بطريقة الأسعار التاريخية للبنود في دليل FHWA لإعداد التقديرات، بعد توحيد العملة والوحدة ونطاق السعر.","The reference rate of each item is calculated by the historical item-price approach of the FHWA estimating guidelines, after bringing currency, unit and price scope to one basis."],
    ["السعر المتوسط هو وسيط المصادر المستقلة، ولكل مصدر صوت واحد. الأدنى والأعلى أقل وأعلى سعر بينها. البند ذو المصدر الواحد موسوم، ومداه من التشتت المعتاد في بقية البنود. المدى يعرض الأسعار المشاهدة ولا يضمن عدم تجاوزها.","The medium rate is the median of the independent sources, one vote each. The low and high rates are the lowest and highest among them. A single-source item is marked, and its range follows the typical spread of the other items. The range shows the observed rates and does not guarantee they will not be exceeded."],
    ["البند الذي لا سعر مباشر له يشتق من أسعار مكوناته أو بند مشابه في اليمن. السعر الأجنبي المنشور يستخدم فقط عند غياب ذلك، وتظهر نسبته من قيمة الأعمال. سعر الرصف الحجري من تقديرات منشورة لمشاريع شوارع في اليمن، وليس من أسعار عقود.","An item with no direct rate is derived from the Yemen rates of its components or of a similar item. A published foreign rate is used only when neither exists, and its share of the works is shown. The stone paving rate comes from published estimates of street projects in Yemen, not from contract prices."],
    ["الأسعار شاملة تجهيز الموقع والتكاليف غير المباشرة والأرباح، وبدون ضرائب. تعدل بمعامل الموقع داخل اليمن، ثم بمؤشرات الأسعار من شهر الأساس حتى آخر نشرة، ثم بالتصعيد السنوي حتى سنة التنفيذ.","The rates include mobilisation, indirect costs and profit, and exclude taxes. They are adjusted by the location factor within Yemen, then by the price indices from their base month to the latest release, then by the yearly escalation to the execution year."],
    ["كل بند يتحرك بمؤشر أعماله: الأعمال الترابية والطبقات الحبيبية بسعر الديزل في اليمن محولا للريال السعودي ومؤشر تكاليف البناء السعودي بأوزان مؤشر الأعمال الترابية الفرنسي TP03a، والأسفلت بمؤشرين منشورين، والبقية بمؤشر تكاليف البناء. ونسبة 10% من كل سعر ثابتة حسب معادلة تعديل الأسعار في وثائق البنك الدولي. شهر الأساس يناير 2026، والبنود المأخوذة من قيم منشورة محدثة لسنة 2026 تبدأ من آخر نشرة وقت معايرتها حتى لا يحسب غلاء السنة مرتين. السعر الذي يدخله المستخدم لا يتحرك، والمشروع المحفوظ يبقى على مؤشراته حتى يحدثها المستخدم.","Each item moves with the index of its work: earthworks and granular layers with the diesel price in Yemen in SAR and the Saudi construction cost index, by the weights of the French earthworks index TP03a, asphalt with two published indices, and the rest with the construction cost index. 10% of every rate is fixed, following the price adjustment formula of the World Bank documents. The base month is January 2026, and the items taken from published values already moved to 2026 start from the latest release at their calibration, so the movement of the year is not counted twice. A rate entered by the user does not move, and a saved project keeps its indices until the user updates them."],
    ["كميات الرصف من المقطع العرضي وتصميم TRL Road Note 31. الكميات غير المدخلة من سيناريو مرجعي مسمى، وتستبدل بكميات المخططات قبل الاعتماد.","Pavement quantities come from the cross-section and the TRL Road Note 31 design. Quantities not entered come from a named reference scenario and are replaced by the drawing quantities before approval."],
    ["أنواع التقدير ثلاثة ومداها حسب AACE 98R-18: مبدئي Class 5 من المقطع القياسي لنوع الطريق، وتفصيلي Class 4 من جدول الكميات، ونهائي Class 2 بعد تأكيد 60% من القيمة بمخططات وعروض أو عقود. الاحتياطي من مدى مرحلة التصميم في دليل FHWA، ويقل كلما حلت كميات المخططات والأسعار المؤكدة محل المرجعية. نسبة الإشراف المبدئية افتراض يستبدل بأشهر الإشراف وتكلفتها.","There are three estimate types, with ranges per AACE 98R-18: preliminary, Class 5, from the standard section of the road type; detailed, Class 4, from the bill of quantities; and final, Class 2, once drawings and quotations or contracts confirm 60% of the value. The contingency comes from the range of the design stage in the FHWA guidelines and falls as drawing quantities and confirmed rates replace the reference ones. The initial supervision share is an assumption, replaced by the supervision months and cost."],
    ["اختبرت الأسعار بطريقة الاستبعاد المتتالي: يستبعد كل مصدر مرة، ويقارن الإجمالي المحسوب من بقية المصادر. ويقارن إجمالي الكيلومتر بقيم مشاريع الطرق المنشورة للبرنامج، وبعض البنود معاير عليها: حماية العقبة الجبلية، وسعر المتر الإجمالي للصيانة الجزئية وتأهيل شوارع المدن، وردم الطريق المزدوج. وتعرض أسعار البنود بجانب قائمة تقديرية منشورة لصندوق صيانة الطرق في اليمن وعقد مرسى منشور.","The rates were tested by leave-one-out validation: each source is left out once and the total calculated from the others is compared. The total per km is also compared with the published road projects of the programme, on which some items are calibrated: the escarpment protection, the overall value per m2 of partial maintenance and of city street rehabilitation, and the fill of the dual carriageway. The item rates are also shown beside a published estimate list of the Road Maintenance Fund in Yemen and a published contract award."]];
  // comparisons outside the total, and the form fields
  function renderOut(X) {
    const R = D(), lb = L(), C = R.cmp || {}, usd = 3.75;
    let h = "";
    { const m = refRows(R); if (m.length) h += `<h3>${T("مشاريع منشورة في اليمن وحساب التطبيق بنفس مواصفاتها", "Published projects in Yemen and the app with the same specification")}</h3>${refTable(m)}<p class="hint">${esc(P(C.refn || ["", ""]))}</p>`; }
    // published values of the programme's road projects, per km and moved to the base year of the rates
    if ((C.prog || []).length) { const by0 = (R.rate || {}).base || PX().base;
      h += `<h3>${T("مشاريع طرق منشورة للبرنامج", "Published road projects of the programme")}</h3><div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("المشروع", "Project")}</th><th class="n">${T("القيمة المنشورة (ر.س)", "Published value (SAR)")}</th><th class="n">${T("الطول (كم)", "Length (km)")}</th><th class="n">${T("ر.س لكل كم", "SAR per km")}</th><th class="n">${T(`محدثة إلى ${by0}`, `Updated to ${by0}`)}</th></tr></thead><tbody>` +
        C.prog.map(x => x.km.map((k, i) => `<tr><td>${i ? "" : esc(P([x.ar, x.en]))}<div class="hint">${esc(P(k[1]))}${i ? "" : `، ${esc(P(x.src))}`.replace("،", T("،", ","))}</div></td><td class="n">${i ? "" : fmt(x.v)}</td><td class="n">${k[0]}</td><td class="n">${fmt(x.v / k[0])}</td><td class="n">${fmt(x.v / k[0] * UPD(x.y, by0).mid)}</td></tr>`).join("")).join("") +
        `<tr class="tot"><td>${T("قيمة العقد المتوقعة في تقديرك", "Expected contract value in your estimate")}</td><td class="n">${fmt(X.sub)}</td><td class="n">${fmt2(E.len)}</td><td class="n">${fmt(+E.len > 0 ? X.sub / E.len : 0)}</td><td class="n"></td></tr></tbody></table></div><p class="hint">${T("الإعلان لم يحدد الطول الذي تغطيه القيمة، فحسبت تكلفة الكيلومتر على الحالتين. الجدول للمقارنة فقط ولا يدخل في حساب السعر.", "The announcement did not state the length the value covers, so the cost per km is worked out for both cases. This table is for comparison only and is not used in the price.")}</p>`; }
    if ((C.award || []).length) { const by1 = (R.rate || {}).base || PX().base;
      h += `<h3>${T("عقود طرق مرساة ومنشورة في اليمن", "Published road contract awards in Yemen")}</h3><div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("العقد", "Contract")}</th><th class="n">${T("القيمة (ر.س)", "Value (SAR)")}</th><th class="n">${T("الطول (كم)", "Length (km)")}</th><th class="n">${T("ر.س لكل كم", "SAR per km")}</th><th class="n">${T(`محدثة إلى ${by1}`, `Updated to ${by1}`)}</th></tr></thead><tbody>` +
        C.award.map(x => x.km.map(k => `<tr><td>${esc(P([x.ar, x.en]))}<div class="hint">${esc(P(k[1]))}${T("، ", ", ")}${esc(P(x.src))}</div></td><td class="n">${fmt(x.v)}</td><td class="n">${k[0]}</td><td class="n">${fmt(x.v / k[0])}</td><td class="n">${fmt(x.v / k[0] * UPD(x.y, by1).mid)}</td></tr>`).join("")).join("") + `</tbody></table></div>`; }
    // a published Yemen list of item rates, moved to the base year, beside the app rates at the reference location
    if (C.list && R.rate) { const Q = C.list, by2 = R.rate.base, u = UPD(Q.y, by2).mid, one = n => n < 10 ? fmt2(n) : fmt2(Math.round(n * 10) / 10), rng = v => v.map(one).join(T(" إلى ", " to "));
      const LN = { base: ["أساس حبيبي", "Granular base", "m3"], prime: ["رش Prime coat", "Prime coat", "m2"], tack: ["رش Tack coat", "Tack coat", "m2"], ac: ["خرسانة إسفلتية", "Asphalt concrete", "m3"], patch: ["ترقيع الحفر", "Pothole patching", "m2"], crk: ["سد الشقوق", "Crack sealing", "m"] };
      h += `<h3>${esc(P(Q.t))}</h3><div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("البند", "Item")}</th><th class="n">${T(`المنشور (ر.ي، ${Q.y})`, `Published (YER, ${Q.y})`)}</th><th class="n">${T(`محدث إلى ${by2} (ر.س)`, `Updated to ${by2} (SAR)`)}</th><th class="n">${T("أسعار التطبيق أدنى / متوسط / أعلى (ر.س)", "App rates low / medium / high (SAR)")}</th></tr></thead><tbody>` +
        Q.it.map(([k, ...v]) => { const q = lb.INQK[k], n = LN[k] || (q ? [q[2], q[3], q[4]] : null), a = R.rate.it[k]; if (!n || !a) return ""; return `<tr data-yl="${esc(k)}"><td>${esc(T(n[0], n[1]))} (${esc(P([lb.UNIT[n[2]].ar, lb.UNIT[n[2]].en]))})</td><td class="n">${rng(v)}</td><td class="n">${rng(v.map(z => z * Q.fx * u))}</td><td class="n">${a.slice(0, 3).map(one).join(" / ")}</td></tr>`; }).join("") +
        `</tbody></table></div><p class="hint">${esc(P(Q.n))}</p>`; }
    // published junction bridges in Yemen: the total cost over the full deck, in the prices of its year and moved to the base year
    if (C.icb && R.rate) { const Q = C.icb, by3 = R.rate.base, a = R.rate.it.icb, CK = { total: ["تكلفة إجمالية منشورة", "Published total cost"] };
      h += `<h3>${esc(P(Q.t))}</h3><div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("الجسر", "Bridge")}</th><th class="n">${T("القيمة المنشورة", "Published value")}</th><th class="n">${T("ر.س لكل م² بسعر سنته", "SAR per m2, year prices")}</th><th class="n">${T(`محدث إلى ${by3} (ر.س/م²)`, `Updated to ${by3} (SAR/m2)`)}</th></tr></thead><tbody>` +
        Q.it.map(b => { const u = b.v * b.fx / (b.l * b.w), z = UPD(b.y, by3); return `<tr data-icb="${esc(b.en)}"><td>${esc(P([b.ar, b.en]))}<div class="hint"><span class="num" dir="ltr">${b.l} × ${b.w}</span> ${T("م، ", "m, ")}${esc(P(CK[b.c] || CK.total))}${T("، ", ", ")}${esc(P(b.src))}</div></td><td class="n">${fmt(b.v)} ${b.cur === "USD" ? T("دولار", "USD") : T("ر.ي", "YER")}</td><td class="n">${fmt(u)}</td><td class="n">${fmt(u * z.mid)}${z.ix ? `<div class="hint">${fmt(u * z.lo)} ${T("إلى", "to")} ${fmt(u * z.hi)}</div>` : ""}</td></tr>`; }).join("") +
        (a ? `<tr class="tot"><td>${T("سعر جسر التقاطع في التطبيق، أدنى / متوسط / أعلى", "Interchange bridge rate in the app, low / medium / high")}</td><td></td><td></td><td class="n">${a.slice(0, 3).map(fmt).join(" / ")}</td></tr>` : "") + (R.rate.it.bridge && Q.it.some(b => b.k === "br") ? `<tr class="tot"><td>${T("سعر الجسور الأخرى في التطبيق، أدنى / متوسط / أعلى", "Rate of other bridges in the app, low / medium / high")}</td><td></td><td></td><td class="n">${R.rate.it.bridge.slice(0, 3).map(fmt).join(" / ")}</td></tr>` : "") + `</tbody></table></div><p class="hint">${esc(P(Q.n))}</p>`; }
    h += `${(C.prog || []).length ? `<h3>${T("مرجع عالمي", "World reference")}</h3>` : ""}<div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("المرجع", "Benchmark")}</th><th>${T("نوع العمل", "Work type")}</th><th class="n">${T("دولار لكل كم", "USD per km")}</th><th>${T("السنوات", "Years")}</th></tr></thead><tbody>`;
    (C.rocks || []).forEach(r => { h += `<tr><td>ROCKS ${r.k === "a" ? T("فعلي", "actual") : T("تقديري", "estimate")} (${r.n})</td><td>${esc(r.w)}<div class="hint">${esc(r.cn)}</div></td><td class="n">${fmt(r.md)}${r.lo != null && r.n > 1 ? `<div class="hint">${fmt(r.lo)} ${T("إلى", "to")} ${fmt(r.hi)}</div>` : ""}</td><td>${esc(r.y)}</td></tr>`; });
    h += `</tbody></table></div><p class="hint">${T(`تقديرك ${fmt(X.perKm / usd)} دولار لكل كم بسعر صرف ${usd}. أرقام ROCKS بأسعار سنة الإنجاز وبدون تعديل، للمقارنة فقط وخارج الإجمالي.`, `Your estimate is ${fmt(X.perKm / usd)} USD per km at ${usd} SAR per USD. ROCKS figures are at the completion-year prices, unadjusted, for comparison only and outside the total.`)}</p>`;
    const br = X.B.lines.find(l => l.id === "bridge");
    h += `<h3>${T("الجسور، للمقارنة فقط", "Bridges, comparison only")}</h3><div class="tablewrap"><table class="bq-table"><tbody>` +
      (C.ardot || []).map(a => `<tr><td>ARDOT 2023 ${esc(P([a[1], a[2]]))}</td><td class="n">${fmt(a[3] * 10.7639 * usd)} ${T("ر.س/م²", "SAR/m2")}<div class="hint">${a[3]} USD/ft²</div></td></tr>`).join("") +
      (C.stone || []).map(s => `<tr><td>Stonehaven 2025 ${esc(P([s[1], s[2]]))}</td><td class="n">${fmt(s[3])} ${T("إلى", "to")} ${fmt(s[4])} ${T("ر.س/م²", "SAR/m2")}</td></tr>`).join("") +
      (br && br.p != null ? `<tr class="tot"><td>${T("سعر الجسر في تقديرك", "Bridge rate in your estimate")}</td><td class="n">${fmt(br.p)} ${T("ر.س/م²", "SAR/m2")}</td></tr>` : "") + `</tbody></table></div>`;
    h += `<p class="hint">${T("طرق الاقتراب والإزالة خارج أسعار أركنساس. Stonehaven يحسب المتر على أساس GFA ما لم يذكر غير ذلك.", "Approaches and removal are outside the Arkansas rates. Stonehaven counts the m2 on a GFA basis unless stated.")}</p>`;
    $("rd-cmp").innerHTML = h;
    const mt = $("rd-meth"); mt.hidden = !R.rate; if (R.rate) mt.innerHTML = `<h2>${T("أساس الأسعار وطريقة حسابها", "Basis of the rates and how they are calculated")}</h2><ol>${METH.map(m => `<li>${esc(P(m))}</li>`).join("")}</ol>`;
  }

  // the priced bill with its totals, then the evidence of the rates and the basis of the quantities
  function exportXlsx() {
    if (docO().bq === "u") return exportBlank();
    const h = H(), X = last || PR(E, D()), lb = L(), date = new Date().toISOString().slice(0, 10), ti = T("تقدير تكلفة الطريق", "Road cost estimate");
    const s1 = h.sheetBuilder(T("جدول الكميات", "Bill of quantities"), [7, 60, 12, 16, 16, 20]), M = (t, st) => [t, st];
    s1.full(ti, "title", 28); s1.full($("rd-desc").textContent, "subtitle", 22);
    s1.kv(T("التاريخ", "Date"), date, "lbl_b", "txt");
    s1.freeze = s1.add([M(T("م", "No."), "hdr"), M(T("البند", "Item"), "hdr"), M(T("الوحدة", "Unit"), "hdr"), M(T("الكمية", "Quantity"), "hdr"), M(T("سعر الوحدة (ر.س)", "Unit rate (SAR)"), "hdr"), M(T("الإجمالي (ر.س)", "Total (SAR)"), "hdr")], 28);
    const first = s1.rows.length + 1; let n = 0;
    X.B.lines.forEach(l => {
      const rn = s1.rows.length + 1, q = Math.round(l.q * 100) / 100, p = l.p != null ? Math.round(l.p * 100) / 100 : null;
      s1.add([[++n, "int"], [T(l.ar, l.en) + (l.p == null ? T(" (بدون سعر)", " (not priced)") : ""), "lbl"], [P([lb.UNIT[l.u].ar, lb.UNIT[l.u].en]), "txt_c"], [q, "num2"], [p, "num2"], [p != null ? { f: `D${rn}*E${rn}`, v: Math.round(q * p * 100) / 100 } : null, "num"]]);
    });
    const lastR = s1.rows.length, line = (t, f, v, b) => s1.add([[null, b ? "lbl_tot" : "lbl"], [t, b ? "lbl_tot" : "lbl"], [null, b ? "lbl_tot" : "lbl"], [null, b ? "num_tot" : "num"], [null, b ? "num_tot" : "num"], [{ f, v: Math.round(v * 100) / 100 }, b ? "num_tot" : "num"]], b ? 22 : undefined);
    const sr = line(T("إجمالي الأعمال", "Works total"), `SUM(F${first}:F${lastR})`, X.sub);
    const r2 = X.supa ? line(`${T("الإشراف الهندسي", "Engineering supervision")} ${X.supa}%`, `F${sr}*${X.supa}/100`, X.sup) : line(T("الإشراف الهندسي", "Engineering supervision"), `${Number(E.supm) || 0}*${Number(E.supr) || 0}`, X.sup);
    const r3 = line(T("ترحيل المرافق والخدمات", "Utility relocation"), `${X.util}`, X.util), r4 = line(`${T("الاحتياطي", "Contingency")} ${X.cp}%`, `F${sr}*${X.cp}/100`, X.cont);
    line(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), `F${sr}+F${r2}+F${r3}+F${r4}`, X.total, 1);
    [$("rd-range").textContent, $("rd-gap").textContent, $("rd-basis").textContent].filter(Boolean).forEach(t => s1.full(t, "note", 30));
    const s2 = h.sheetBuilder("تحليل الأسعار", [7, 48, 18, 40, 14, 14]);
    s2.full("أدلة الأسعار وتحليلها", "title", 26);
    s2.add([["م", "hdr"], ["البند أو المورد", "hdr"], ["نوع الدليل", "hdr"], ["المصدر", "hdr"], ["الكمية", "hdr"], ["السعر (ر.س)", "hdr"]], 24);
    n = 0;
    X.B.lines.forEach(l => {
      const r = l.r || {};
      s2.add([[++n, "int"], [l.ar, "lbl_b"], [r.k ? nm(lb.EV[r.k]) : "بدون سعر", "txt"], [[r.src, r.d].filter(Boolean).join("، "), "txt"], [null, "num"], [l.p != null ? Math.round(l.p * 100) / 100 : null, "num2"]]);
      (r.rows || []).forEach(a => s2.add([[null, "txt"], ["  " + (a.n || ""), "lbl"], [a.u || "", "txt_c"], [a.s || "", "txt"], [a.q, "num2"], [a.p, "num2"]]));
    });
    if (D().rate) { s2.full("أساس الأسعار وطريقة حسابها", "title", 26); METH.forEach((m, i) => s2.full(`${i + 1}. ${m[0]}`, "note", 34)); }
    const s3 = h.sheetBuilder("أساس الكميات", [7, 52, 10, 14, 52]);
    s3.full("أساس الكميات والتصميم", "title", 26);
    X.B.dsn.basis.forEach(b => s3.full(b[0], "note", 20));
    s3.add([["م", "hdr"], ["البند", "hdr"], ["الوحدة", "hdr"], ["الكمية", "hdr"], ["الأساس", "hdr"]], 24);
    X.B.lines.forEach((l, i) => s3.add([[i + 1, "int"], [l.ar, "lbl"], [lb.UNIT[l.u].ar, "txt_c"], [Math.round(l.q * 100) / 100, "num2"], [l.basis[0] + (l.ovr != null ? "، كمية معدلة" + (l.ovr ? ": " + l.ovr : "") : ""), "txt"]]));
    const rep = (window.__trReport || (x => x))({ filename: `${ti} - ${(E.name || fmt2(E.len) + " km").replace(/[^\p{L}\p{N} _.-]/gu, "")} - ${date}.xlsx`, title: ti, sheets: [s1, s2, s3] });
    saveX(rep);
  }
  const say = (t, ms) => ["rd-xst", "rd-doc-st"].forEach(id => { const el = $(id); if (el) { el.textContent = t; if (ms) setTimeout(() => { el.textContent = ""; }, ms); } });
  function saveX(rep) {
    const h = H();
    try { h.saveBlob(h.XL.build(rep), rep.filename); say(T("تم حفظ ملف Excel", "Excel file saved"), 4000); }
    catch (e) { console.error("roads export failed", e); say(T("تعذر إنشاء الملف", "Could not create the file"), 4000); }
  }
  const fileName = t => String(t).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  // the bill for contractors: the items by group with the rates left empty, and none of the app's rates, evidence or allowances
  function exportBlank() {
    const h = H(), X = last || PR(E, D()), lb = L(), date = new Date().toISOString().slice(0, 10), s1 = h.sheetBuilder(T("جدول الكميات", "Bill of quantities"), [7, 58, 11, 15, 17, 19, 34]), M = (t, st) => [t, st];
    s1.full(T("جدول الكميات غير مسعر", "Unpriced bill of quantities"), "title", 28); s1.full([E.name].concat(descParts(X, 1)).filter(Boolean).join(T("، ", ", ")), "subtitle", 24);
    s1.full(T("يدون المقدم سعر الوحدة بالريال السعودي بدون ضرائب، شاملا التوريد والتنفيذ والاختبار والتكاليف غير المباشرة والأرباح، ويحسب الإجمالي آليا من الكمية في سعر الوحدة.", "The bidder enters the unit rate in SAR excluding taxes, covering supply, execution, testing, indirect costs and profit; the total is calculated from the quantity and the unit rate."), "note", 34);
    s1.freeze = s1.add([M(T("م", "No."), "hdr"), M(T("البند", "Item"), "hdr"), M(T("الوحدة", "Unit"), "hdr"), M(T("الكمية", "Quantity"), "hdr"), M(T("سعر الوحدة (ر.س)", "Unit rate (SAR)"), "hdr"), M(T("الإجمالي (ر.س)", "Total (SAR)"), "hdr"), M(T("ملاحظات المقدم", "Bidder notes"), "hdr")], 28);
    let n = 0; const tots = [];
    lb.GORD.forEach(g => { const ls = X.B.lines.filter(l => l.g === g); if (!ls.length) return;
      s1.full(nm(lb.GRP[g]), "section", 22); const first = s1.rows.length + 1;
      ls.forEach(l => { const rn = s1.rows.length + 1; s1.add([[++n, "int"], [T(l.ar, l.en), "lbl"], [P([lb.UNIT[l.u].ar, lb.UNIT[l.u].en]), "txt_c"], [Math.round(l.q * 100) / 100, "num2"], [null, "num2"], [{ f: `D${rn}*E${rn}`, v: 0 }, "num"], ["", "txt"]]); });
      const rn = s1.rows.length + 1;
      s1.add([[null, "lbl_b"], [`${T("إجمالي", "Total")} ${nm(lb.GRP[g])}`, "lbl_b"], [null, "lbl_b"], [null, "num_b"], [null, "num_b"], [{ f: `SUM(F${first}:F${rn - 1})`, v: 0 }, "num_b"], [null, "lbl_b"]]); tots.push(`F${rn}`); });
    s1.add([[null, "lbl_tot"], [T("إجمالي العرض بدون ضرائب", "Bid total, excluding taxes"), "lbl_tot"], [null, "lbl_tot"], [null, "num_tot"], [null, "num_tot"], [{ f: `SUM(${tots.join(",")})`, v: 0 }, "num_tot"], [null, "lbl_tot"]], 22);
    s1.full(T("الكميات تقريبية، ويحاسب المقاول على الكميات المنفذة فعلا وفق المخططات المعتمدة وشروط العقد. أي بند لم يسعر يعد محملا على بقية البنود.", "Quantities are approximate; payment follows the quantities executed under the approved drawings and the contract conditions. An item left without a rate is deemed covered by the other items."), "note", 30);
    const ti = T("جدول الكميات غير مسعر", "Unpriced bill of quantities");
    saveX((window.__trReport || (x => x))({ filename: `${ti} - ${fileName(E.name || fmt2(E.len) + " km")} - ${date}.xlsx`, title: ti, sheets: [s1] }));
  }

  // ---------------------------------------------------------------- deliverables: document data, indicative quotation, basis of estimate
  const docO = () => { if (!E.doc || typeof E.doc !== "object") E.doc = {}; return E.doc; };
  const DF = [["name", "اسم المشروع", "Project name", "text", 120], ["ref", "رقم المرجع", "Reference number", "text", 60], ["by", "اسم المعد", "Prepared by", "text", 120], ["valid", "صلاحية التقدير بالأيام (اختياري)", "Estimate validity in days (optional)", "number", 365],
    ["gov", "المحافظة", "Governorate", "text", 80], ["dist", "المديرية أو المدينة", "District or city", "text", 80]];
  const WNM = { new: ["طريق جديد", "New road"], mnt: ["صيانة جزئية", "Partial maintenance"], sur: ["تأهيل سطحي", "Surface rehabilitation"], str: ["تأهيل إنشائي", "Structural rehabilitation"] };
  const typeN = () => { const c = RC.find(c => c[0] === rcOf(E)); return c ? T(c[1], c[2]) : T("مقطع مدخل", "Entered section"); };
  const lvlN = () => [T("أدنى", "Low"), T("متوسط", "Medium"), T("أعلى", "High")][+E.lv] || "";
  const locN = () => { const l = PX().locs[+E.loc || 0]; return l ? tr(l.name) : ""; };
  const descParts = X => [typeN(), P(WNM[workOf(E)]), `${fmt2(E.len)} ${T("كم", "km")}`, `${T("عدد الحارات", "lanes")} ${fmt2(E.lanes)}`, `${T("عرض مرصوف", "paved width")} ${fmt2(X.B.W.paved)} ${T("م", "m")}`];
  const docRef = X => docO().ref || ("RD-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + String(Math.round(X.total) % 9973).padStart(4, "0"));
  const rngTxt = X => { const a = X.ac, b = Math.abs; return a ? T(`قد تقل ${b(a[1])}% إلى ${b(a[2])}% أو تزيد ${b(a[3])}% إلى ${b(a[4])}%`, `${b(a[1])}% to ${b(a[2])}% lower or ${b(a[3])}% to ${b(a[4])}% higher`) : ""; };
  // the parts of the total as the calculator adds them
  const parts = X => [[T("أعمال الطريق", "Road works"), X.sub], [T("الإشراف الهندسي", "Engineering supervision"), X.sup], [T("ترحيل المرافق والخدمات", "Utility relocation"), X.util], [`${T("الاحتياطي", "Contingency")} ${fmt2(X.cp)}%`, X.cont]].filter(p => p[1] > 0);
  const groups = X => { const lb = L(); return lb.GORD.map(g => { const ls = X.B.lines.filter(l => l.g === g && l.amt > 0); return { g, n: ls.length, v: ls.reduce((a, l) => a + l.amt, 0) }; }).filter(x => x.n); };
  function renderDoc(X) {
    const act = document.activeElement, o = docO();
    if (!$("rd-doc-f").children.length) $("rd-doc-f").innerHTML = DF.map(([k, ar, en, ty, mx]) => `<label class="field"><span>${esc(T(ar, en))}</span><input type="${ty}" data-rdo="${k}" ${ty === "number" ? `min="1" max="${mx}" step="1"` : `maxlength="${mx}" autocomplete="off"`}></label>`).join("");
    DF.forEach(([k]) => { const el = document.querySelector(`#rd-doc-f [data-rdo="${k}"]`); if (el && el !== act) el.value = (k === "name" ? E.name : o[k]) || ""; });
    document.querySelector('#rd-doc-f [data-rdo="ref"]').placeholder = docRef(X);
    $("rd-q-wrap").innerHTML = quoteHtml(X);
  }
  function quoteHtml(X) {
    const o = docO(), A = H().A(), B = A.brand || {}, R = D(), lb = L(), en = EN(), W = X.B.W, isNew = E.kind === "new", sep = T("، ", ", ");
    const dt = new Intl.DateTimeFormat(en ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).format(new Date());
    const row = (a, b) => `<div><span>${esc(a)}</span><b>${b}</b></div>`, money = v => `<span class="num">${fmt(v)}</span>`, unp = X.B.lines.filter(l => l.amt == null);
    const place = [[o.dist, o.gov ? (en ? o.gov : "محافظة " + o.gov.replace(/^محافظة\s+/, "")) : ""].filter(Boolean).join(sep) || T("اليمن", "Yemen"), locN()].filter(Boolean).join(sep), yr = E.year || (R.rate || {}).base || PX().base;
    let h = `<article class="q-sheet" id="rd-q-sheet" dir="${en ? "ltr" : "rtl"}" lang="${en ? "en" : "ar"}" data-no-tr>
    <header class="q-hero">
    <img class="q-m m1" src="brand/m-oct-w.png" alt=""><img class="q-m m2" src="brand/m-flower-w.png" alt=""><img class="q-m m3" src="brand/m-dflower-w.png" alt="">
    <div class="q-hero-top"><img class="q-logo" src="brand/logo-w.png" alt="${T("البرنامج السعودي لتنمية وإعمار اليمن", "Saudi Development and Reconstruction Program for Yemen")}">${B.logo ? `<img class="q-logo2" src="${esc(B.logo)}" alt="${esc(B.org || "")}">` : ""}${B.org || B.unit ? `<div class="q-orgx">${B.org ? `<b>${esc(B.org)}</b>` : ""}${B.unit ? `<span>${esc(B.unit)}</span>` : ""}</div>` : ""}</div>
    <h1>${T("عرض سعر استرشادي", "Indicative quotation")}</h1>
    <div class="q-dia" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <p>${T("القيمة التقديرية للمشروع بدون ضرائب", "Estimated project value, excluding taxes")}</p>
  </header>
    <div class="q-meta">${row(T("رقم المرجع", "Reference number"), `<span class="num">${esc(docRef(X))}</span>`)}${row(T("التاريخ", "Date"), esc(dt))}${o.valid ? row(T("صلاحية التقدير", "Estimate validity"), `${esc(o.valid)} ${T("يوما", "days")}`) : ""}</div>
    <section class="q-sec"><h2>${T("بيانات المشروع", "Project details")}</h2><div class="q-grid">
      ${row(T("اسم المشروع", "Project name"), E.name ? esc(E.name) : `<i>${T("يكتب اسم المشروع", "Enter the project name")}</i>`)}${row(T("نوع الطريق", "Road type"), esc(typeN()))}
      ${row(T("نوع التنفيذ", "Type of work"), esc(P(WNM[workOf(E)])))}${row(T("الطول", "Length"), `<span class="num">${fmt2(E.len)}</span> ${T("كم", "km")}`)}
      ${row(T("المقطع", "Section"), `${T("عدد الحارات", "Lanes")} <span class="num">${fmt2(E.lanes)}</span>${sep}${T("عرض مرصوف", "paved width")} <span class="num">${fmt2(W.paved)}</span> ${T("م", "m")}${isNew && W.plat > W.form ? `${sep}${T("منصة", "platform")} <span class="num">${fmt2(W.plat)}</span> ${T("م", "m")}` : ""}`)}${row(T("الموقع", "Location"), esc(place))}
      ${R.rate ? row(T("طبيعة الأرض", "Terrain"), esc((t => t ? P([t.ar, t.en]) : T("كميات مدخلة", "Entered quantities"))((R.rate.ter || []).find(t => t.k === E.ter)))) + row(T("مستوى التسعير", "Price level"), esc(lvlN())) : ""}
      ${X.ac ? row(T("نوع التقدير", "Estimate type"), esc(estT(X))) : ""}${row(T("سنة التنفيذ المتوقعة", "Expected execution year"), `<span class="num">${esc(yr)}</span>`)}
    </div></section>
    <section class="q-total"><div><span>${T("القيمة التقديرية الإجمالية", "Total estimated value")}</span><strong><span class="num">${fmt(X.total)}</span> <small>${T("ريال سعودي", "SAR")}</small></strong></div>
      <ul><li>${T("ما يعادل", "Equivalent to")} ${money(X.total / 3.75)} ${T("دولار أمريكي", "USD")}</li><li>${T("تكلفة الكيلومتر", "Cost per km")} ${money(X.perKm)} ${T("ر.س", "SAR")}</li>${X.ac ? `<li>${T("التكلفة الفعلية", "Actual cost may be")} ${esc(rngTxt(X))}</li>` : ""}</ul></section>
    <section class="q-sec"><h2>${T("ملخص القيمة التقديرية", "Summary of the estimated value")}</h2><table class="q-table"><thead><tr><th class="c">${T("م", "No.")}</th><th>${T("البيان", "Description")}</th><th class="n">${T("القيمة (ر.س)", "Value (SAR)")}</th></tr></thead><tbody>` +
      parts(X).map((p, i) => `<tr><td class="c">${i + 1}</td><td>${esc(p[0])}</td><td class="n">${fmt(p[1])}</td></tr>`).join("") + `</tbody><tfoot><tr><td></td><td>${T("الإجمالي بدون ضرائب", "Total, excluding taxes")}</td><td class="n">${fmt(X.total)}</td></tr></tfoot></table></section>
    <section class="q-sec"><h2>${T("تفصيل أعمال الطريق", "Breakdown of the road works")}</h2><table class="q-table"><thead><tr><th class="c">${T("م", "No.")}</th><th>${T("مجموعة الأعمال", "Works group")}</th><th class="n">${T("عدد البنود", "Items")}</th><th class="n">${T("القيمة (ر.س)", "Value (SAR)")}</th><th class="n">${T("النسبة", "Share")}</th></tr></thead><tbody>` +
      groups(X).map((g, i) => `<tr><td class="c">${i + 1}</td><td>${esc(nm(lb.GRP[g.g]))}</td><td class="n">${g.n}</td><td class="n">${fmt(g.v)}</td><td class="n">${(X.sub > 0 ? g.v / X.sub * 100 : 0).toFixed(1)}%</td></tr>`).join("") + `</tbody><tfoot><tr><td></td><td>${T("إجمالي أعمال الطريق", "Road works total")}</td><td class="n">${X.n}</td><td class="n">${fmt(X.sub)}</td><td class="n">100%</td></tr></tfoot></table></section>`;
    const basis = [T("هذا العرض تقدير استرشادي لأغراض التخطيط واعتماد الميزانية، وليس عرضا ملزما ولا يغني عن التسعير التفصيلي عند الطرح.", "This is an indicative estimate for planning and budget approval; it is not a binding offer and does not replace detailed pricing at tender."),
      T(`الأسعار بالريال السعودي بدون ضرائب، شاملة تجهيز الموقع والتكاليف غير المباشرة والأرباح، ومحدثة إلى سنة ${yr} ومعدلة بمعامل الموقع.`, `Prices are in SAR excluding taxes, include mobilisation, indirect costs and profit, and are updated to ${yr} and adjusted by the location factor.`)]
      .concat(ixDate() ? [T(`الأسعار المرجعية محدثة بمؤشرات أسعار رسمية منشورة حتى ${mon(ixDate())}.`, `The reference rates are updated by published official price indices to ${mon(ixDate())}.`)] : [])
      .concat(X.B.dsn.basis.slice(0, 1).map(b => T(`تصميم الرصف: ${b[0]}.`, `Pavement design: ${b[1]}.`)))
      .concat(X.scen ? [T(`${X.scen} من بنود الجدول بكميات مرجعية من نوع الطريق وطبيعة الأرض، وتستبدل بكميات المخططات عند توفرها.`, `${X.scen} items of the bill use reference quantities from the road type and terrain, to be replaced by drawing quantities when available.`)] : [])
      .concat(X.warn.concat(X.B.gaps).map(w => P(w).replace(/\.$/, "") + "."))
      .concat(unp.length ? [T(`بنود بدون سعر خارج القيمة: ${unp.map(l => l.ar).join("، ")}.`, `Items without a rate, outside the value: ${unp.map(l => l.en).join(", ")}.`)] : [])
      .concat([T("لا تشمل القيمة نزع الملكية وتعويضاته، وما لم يرد في جدول الكميات غير مشمول.", "Land acquisition and its compensation are excluded, and anything not listed in the bill of quantities is not included.")]);
    return h + `<section class="q-sec"><h2>${T("الأسس والافتراضات", "Basis and assumptions")}</h2><ol class="q-basis">${basis.map(b => `<li>${esc(b)}</li>`).join("")}</ol></section>
    <footer class="q-sign"><div><span>${T("إعداد", "Prepared by")}</span><b>${o.by ? esc(o.by) : ""}</b><i></i></div><div><span>${T("مراجعة", "Reviewed by")}</span><b></b><i></i></div><div><span>${T("اعتماد", "Approved by")}</span><b></b><i></i></div></footer>
    <footer class="q-foot"><div class="q-icons" aria-hidden="true"><img src="brand/f-arch.png" alt=""><i></i><img src="brand/f-star.png" alt=""><i></i><img src="brand/f-najdi.png" alt=""><i></i><img src="brand/f-sadu.png" alt=""><i></i><img src="brand/f-grid.png" alt=""></div><div class="q-org"><span lang="ar" dir="rtl">البرنامج السعودي لتنمية وإعمار اليمن</span><span lang="en" dir="ltr">The Saudi Development and Reconstruction Program for Yemen</span></div></footer></article>`;
  }
  function printQuote() {
    const s = document.createElement("style"); s.textContent = "@page{size:A4 portrait;margin:11mm 12mm}"; document.head.appendChild(s);
    document.body.classList.add("print-rquote");
    const done = () => { document.body.classList.remove("print-rquote"); s.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print(); setTimeout(done, 60000);
  }
  // basis of estimate (Word, AACE 34R-05): the evidence of each quantity and rate, in Arabic as in the health and education pricers
  const ixDate = () => L().ixPin(E) ? E.px.d : L().ixState(PX().ix).on ? PX().ix.rd.asOf : "";
  const ixBoe = (px, X1) => { const I = L().ixPin(E) || L().ixState(px.ix); if (!I.on || !px.ix || !px.ix.rd) return []; const S = ixSer(px.ix), h = I.pin ? E.px.n || {} : {}, f = v => v.toFixed(4);
    const r = k => { const o = S[k], n = h[k] || [o.now.m, o.now.v]; return `${o.ar}، ${o.by[0]}: ${o.base ? `${mon(o.base.m, 1)} = ${o.base.v}، ` : ""}${mon(n[0], 1)} = ${n[1]}`; };
    return [["معامل الأعمال الترابية والطبقات الحبيبية", f(I.ew), `${r("die")}. ${r("cci")}`], ["معامل الأسفلت", f(I.as[[0, 1, 2].includes(+E.lv) ? +E.lv : 1]), ["asu", "asf"].filter(k => S[k] && S[k].now).map(r).join(". ")], ["معامل الخرسانة والتصريف وبقية البنود", f(I.cn), r("cci")]].concat(X1 ? [["معامل البنود المأخوذة من قيم منشورة محدثة لسنة 2026", [...new Set([I.l.ew, I.l.as[1], I.l.cn].map(f))].join(" / "), "تبدأ من آخر نشرة وقت معايرتها حتى لا يحسب غلاء السنة مرتين"]] : []); };
  const ixRef = () => ixDate() && PX().ix && PX().ix.rd ? Object.entries(ixSer(PX().ix)).filter(([k]) => ["die", "cci", "asu", "asf"].includes(k)).map(([, o]) => `${o.ar}، ${o.by[0]}: ${o.src}`) : [];
  function boeDoc(btn) {
    btn.disabled = true;
    try {
      const X = last || PR(E, D()), R = D(), lb = L(), d = H().DX, o = docO(), b = [], A = Math.abs, Ls = X.B.lines.filter(l => l.amt > 0), tot = X.sub || 1, pc = v => `${(v / tot * 100).toFixed(1)}%`, date = new Date().toISOString().slice(0, 10);
      const c0 = RC.find(c => c[0] === rcOf(E)), px = PX(), loc = px.locs[+E.loc || 0] || {}, yr = E.year || (R.rate || {}).base || px.base, ter = ((R.rate || {}).ter || []).find(t => t.k === E.ter);
      const title = E.name || `${c0 ? c0[1] : "طريق"} ${fmt2(E.len)} كم`, KN = l => l.r.ref ? ((R.rate.kind || {})[l.r.k] || [])[0] || (lb.EV[l.r.k] || {}).ar || l.r.src : (lb.EV[l.r.k] || {}).ar || "سعر مدخل";
      const QN = l => l.ovr != null || /مدخلة/.test(l.basis[0]) ? "كمية مدخلة للمشروع" : l.scen ? "سيناريو مرجعي حسب نوع الطريق وطبيعة الأرض" : "المقطع العرضي والطول وتصميم الرصف";
      const by = f => { const m = {}; Ls.forEach(l => { const k = f(l), q = m[k] = m[k] || [0, 0]; q[0]++; q[1] += l.amt; }); return Object.keys(m).sort((x, y) => m[y][1] - m[x][1]).map(k => [k, fmt(m[k][0]), fmt(m[k][1]), pc(m[k][1])]); };
      b.push(d.band("أساس التقدير (Basis of Estimate)", title));
      b.push(d.facts((E.name ? [["اسم المشروع", E.name]] : []).concat([["نوع الطريق", `${c0 ? c0[1] : "مقطع مدخل"}، ${WNM[workOf(E)][0]}`], ["الطول والمقطع", `${fmt2(E.len)} كم، عدد الحارات ${fmt2(E.lanes)}، عرض مرصوف ${fmt2(X.B.W.paved)} م`], ["الموقع", [o.dist, o.gov, loc.name || "اليمن"].filter(Boolean).join("، ")], ["مستوى التسعير", ["أدنى", "متوسط", "أعلى"][+E.lv] || ""], ["رقم المرجع", docRef(X)], ["التاريخ", date]]).concat(o.by ? [["إعداد", o.by]] : [])));
      b.push(d.p("أعد هذا المستند وفق التوصية العملية AACE International 34R-05 لتوثيق أساس التقدير. يبين مصدر كل كمية وكل سعر في التقدير، ونسبة القيمة القائمة على كل نوع من الأدلة، حتى يمكن مراجعة التقدير بندا بندا."));
      b.push(d.h2("1. ملخص التقدير"));
      b.push(d.facts([["القيمة التقديرية الإجمالية بدون ضرائب", `${fmt(X.total)} ر.س`], ["تكلفة الكيلومتر", `${fmt(X.perKm)} ر.س`]].concat(X.ac ? [["نوع التقدير", `${estAr(X)} حسب AACE 98R-18`], ["المدى المتوقع", `التكلفة الفعلية قد تقل ${A(X.ac[1])}% إلى ${A(X.ac[2])}% أو تزيد ${A(X.ac[3])}% إلى ${A(X.ac[4])}%`]] : [], [["سنة التنفيذ المتوقعة", String(yr)]])));
      b.push(d.table(["البيان", "القيمة (ر.س)"], [["أعمال الطريق", X.sub], ["الإشراف الهندسي", X.sup], ["ترحيل المرافق والخدمات", X.util], [`الاحتياطي ${fmt2(X.cp)}%`, X.cont], ["الإجمالي بدون ضرائب", X.total]].filter(r => r[1] > 0).map(r => [r[0], fmt(r[1])]), [6638, 3000], [1]));
      b.push(d.h2("2. درجة الأدلة في التقدير"));
      b.push(d.table(["أساس الكمية", "عدد البنود", "القيمة (ر.س)", "النسبة"], by(QN), [4438, 1400, 2200, 1600], [1, 2, 3]));
      b.push(d.table(["أساس السعر", "عدد البنود", "القيمة (ر.س)", "النسبة"], by(KN), [4438, 1400, 2200, 1600], [1, 2, 3]));
      b.push(d.h2("3. أساس الكميات"));
      b.push(d.p(`${ter ? `طبيعة الأرض: ${ter.ar}. ` : ""}كميات الرصف من المقطع العرضي وتصميم TRL Road Note 31، وكميات الأعمال الترابية والتصريف من سيناريو مرجعي حتى تتوفر المخططات.`));
      X.B.dsn.basis.forEach(x => b.push(d.li(x[0])));
      b.push(d.table(["البند", "الوحدة", "الكمية", "أساس الكمية"], X.B.lines.map(l => [l.ar, lb.UNIT[l.u].ar, fmt2(l.q), l.basis[0] + (l.ovr != null ? "، كمية معدلة" + (l.ovr ? ": " + l.ovr : "") : "")]), [3738, 900, 1600, 3400], [2]));
      b.push(d.h2("4. أساس الأسعار"));
      METH.slice(0, 5).forEach(m => b.push(d.li(m[0])));
      b.push(d.table(["البند", "سعر الوحدة (ر.س)", "الدليل"], X.B.lines.map(l => [l.ar, l.p != null ? fmt2(l.p) : "بدون سعر", l.p != null ? [KN(l), l.r.ref ? "" : l.r.src, l.r.d].filter(Boolean).join("، ") : "خارج القيمة"]), [4438, 1800, 3400], [1]));
      b.push(d.h2("5. الموقع وسنة التنفيذ"));
      b.push(d.table(["البند", "القيمة", "الأساس"], [["معامل الموقع", (loc.f || 1).toFixed(2), loc.name || "اليمن"]].concat(ixBoe(px, X.B.lines.some(l => l.r && l.r.late))).concat([["التصعيد السنوي", `${fmt2((px.esc || 0) * 100)}%`, `${ixDate() ? "بعد آخر نشرة للمؤشرات" : `من سنة الأساس ${(R.rate || {}).base || px.base}`} حتى سنة التنفيذ ${yr}`]]), [2838, 1400, 5400], [1]));
      b.push(d.h2("6. الإشراف والاحتياطي"));
      b.push(d.table(["البند", "القيمة", "الأساس"], [["الإشراف الهندسي", X.supa ? `${X.supa}%` : fmt(X.sup), X.supa ? "نسبة مبدئية من قيمة الأعمال، تستبدل بأشهر الإشراف وتكلفتها" : "أشهر الإشراف في التكلفة الشهرية"], ["الاحتياطي", `${fmt2(X.cp)}%`, E.cpct === "" || E.cpct == null ? `دليل FHWA لإعداد التقديرات، مرحلة ${X.fh ? `${X.fh[1]}، المدى ${X.fh[3]}% إلى ${X.fh[4]}%` : ""}. ${X.eff === 1 ? "أعلى المدى لأن التقدير من المقطع القياسي" : X.eff === 2 ? `كميات المخططات ${Math.floor(X.qs * 100 + 1e-9)}% من القيمة، والنسبة تقل كلما زادت` : `المؤكد ${cfP(X)}% من القيمة، والنسبة تصل إلى صفر عند اكتمال التأكيد`}` : "نسبة مدخلة للمشروع"]], [2838, 1400, 5400], [1]));
      b.push(d.h2("7. الافتراضات والاستثناءات"));
      X.warn.concat(X.B.gaps).forEach(w => b.push(d.li(w[0])));
      { const u = X.B.lines.filter(l => l.amt == null); if (u.length) b.push(d.li(`بنود بدون سعر خارج القيمة: ${u.map(l => l.ar).join("، ")}.`)); }
      b.push(d.p("لا يشمل التقدير: الضرائب، ونزع الملكية وتعويضاته، وتكاليف التمويل، وتشغيل الطريق وصيانته بعد التسليم.", { b: 1 }));
      b.push(d.h2("8. أكبر البنود قيمة"));
      b.push(d.table(["البند", "القيمة (ر.س)", "النسبة", "أساس الكمية", "أساس السعر"], Ls.slice().sort((x, y) => y.amt - x.amt).slice(0, 10).map(l => [l.ar, fmt(l.amt), pc(l.amt), QN(l), KN(l)]), [3038, 1500, 900, 2100, 2100], [1, 2]));
      b.push(d.h2("9. المراجع"));
      ["AACE International 34R-05 أساس التقدير، و98R-18 تصنيف تقديرات مشاريع الطرق", "TRL Road Note 31 الطبعة الخامسة لتصميم الرصف", "دليل FHWA لإعداد التقديرات للاحتياطي وطريقة الأسعار التاريخية"].concat(ixRef()).concat(X.B.lines.some(l => l.id === "icr" && l.scen) ? ["SDDOT Road Design Manual الفصل 13 لأبعاد منحدرات تقاطع diamond"] : []).concat(X.B.lines.some(l => l.oc) ? ["Asphalt Institute IS-139 لسماكة التغطية الإنشائية بالسماكة الفعالة"] : []).concat(E.surf === "gravel" && E.kind === "new" ? ["دليل ERA للطرق منخفضة الحركة"] : []).forEach(x => b.push(d.li(x)));
      H().saveBlob(d.build(b.join(""), "أساس التقدير", `أساس التقدير، ${title}، ${docRef(X)}`), `أساس التقدير ${fileName(title)}.docx`);
      say(T("تم حفظ مستند أساس التقدير", "Basis of estimate saved"), 5000);
    } catch (e) { console.error("roads basis of estimate failed", e); say(T("تعذر إعداد مستند أساس التقدير", "Could not prepare the basis of estimate"), 5000); }
    finally { btn.disabled = false; }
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
    const X = PR(E, D()), n = E.kind === "new", g = X.gap || X.B.gaps.length, note = H().prjNote ? H().prjNote($("rd-prj-note").value) : $("rd-prj-note").value.trim().slice(0, 500);
    const snap = { v: 1, sector: "roads", type: (n ? "طريق جديد" : "إعادة تأهيل طريق قائم") + (g ? "، التسعير غير مكتمل" : ""), typeEn: (n ? "New road" : "Road rehabilitation") + (g ? ", pricing incomplete" : ""),
      unit: "كم", units: num0(E.len), area: Math.round(X.B.W.paved * X.B.L), scope: n ? E.surf : E.scn, cls: X.eff, gap: X.gap, total: Math.round(X.total) };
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
  // the log shows a change of the held indices as one line, by its release
  const ixChg = (c, b) => { const r = c.filter(x => !/^px(\.|$)/.test(x.p)); return r.length < c.length ? r.concat({ p: "px", a: (b.px || {}).d || null, b: (E.px || {}).d || null }) : r; };
  async function pjSave(asNew) {
    if (pjBusy || (!asNew && !pjCur)) return;
    const name = $("rd-prj-name").value.trim();
    if (!name || name.length > 120) { pjSay(T("اكتب اسما للمشروع لا يزيد على 120 حرفا.", "Enter a project name of up to 120 characters."), true); $("rd-prj-name").focus(); return; }
    pjBusy = true; pjSay(T("جار الحفظ…", "Saving…"));
    try {
      ixHold(); const at = JSON.stringify(E), base = !asNew && pjCur ? JSON.parse(pjCur.s) : null;
      const r = await pjCall("save_my_project", { p_id: asNew ? null : pjCur.id, p_name: name, p_inputs: JSON.parse(at), p_totals: pjSnap(), p_changes: base && H().prjDiff ? ixChg(H().prjDiff(base, E), base) : null });
      pjTot = Math.round(last ? last.total : 0);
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
        E = clean(Object.assign(fresh(), "ter" in s0 ? {} : { ter: "none" }, s0)); OPEN = null; pjCur = { id, name: r.name, s: JSON.stringify(E) }; pjTot = r.totals && Number(r.totals.total) > 0 ? Math.round(Number(r.totals.total)) : 0;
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
    save(); last = PR(E, D());
    setTimeout(() => {
      const a = document.activeElement, k = a && a.closest && a.closest("#rd-bq") ? ["rq", "rp", "rv", "rs", "rdt", "rvd", "ran"].find(x => a.dataset[x]) : null, id = k && a.dataset[k];
      // letters already typed in the new cell, and the place of the cursor, are kept when the table is drawn again
      const v = k ? a.value : "", typed = k && a.matches("input") && v !== a.defaultValue, at = k && /^(text|search)$/.test(a.type) ? [a.selectionStart, a.selectionEnd] : null;
      render();
      const n = k && [...document.querySelectorAll(`#rd-bq [data-${k}]`)].find(x => x.dataset[k] === id); if (!n) return;
      n.focus({ preventScroll: true });
      if (typed) { n.value = ""; n.value = v; n.addEventListener("blur", () => { if (n.isConnected && n.value === v) n.dispatchEvent(new Event("change", { bubbles: true })); }, { once: true }); }
      if (at) n.setSelectionRange(at[0], at[1]); else if (!typed && n.type === "number") n.select();
    }, 0);
  }
  const setPath = (k, v) => { if (k.startsWith("inq.")) { E.inq = E.inq || {}; const id = k.slice(4); if (v === "" || v == null) delete E.inq[id]; else E.inq[id] = v; } else E[k] = v; };
  function bind() {
    const root = $("roads");
    root.addEventListener("change", e => {
      const t = e.target;
      if (t.dataset.rdo) { const k = t.dataset.rdo, v = t.type === "number" ? (t.value === "" ? "" : Math.min(365, Math.max(1, Math.round(+t.value) || 1))) : t.value.trim().slice(0, 200);
        if (k === "name") E.name = v; else if (v === "") delete docO()[k]; else docO()[k] = v;
        return changed(); }
      if (t.dataset.rcls) { E.est = +t.dataset.rcls; OPEN = null; return changed(true); }
      if (t.hasAttribute("data-rbqp")) { if (t.value === "u") docO().bq = "u"; else delete docO().bq; return changed(); }
      if (t.dataset.rk) {
        const k = t.dataset.rk, txt = ["name", "ter", "env", "surf", "chart", "tc", "sg", "lt", "dqr", "dqd", "rcd", "rsg"].includes(k);
        if (k === "rc") { const c = RC.find(x => x[0] === t.value); if (!c) return; Object.assign(E, c[3], { cap: 0 }); return changed(true); }
        if (k === "tl") { E.tc = t.value; E.cap = 0; return changed(true); }
        if (k === "work") { E.kind = t.value === "new" ? "new" : "rehab"; if (E.kind === "rehab") { E.scn = t.value; if (E.surf !== "paved") E.surf = "paved"; } return changed(true); }
        let v = t.type === "checkbox" ? (t.checked ? 1 : 0) : txt ? t.value : (t.value === "" ? "" : Math.max(0, +t.value));
        if (k === "sg" || k === "chart") E.cap = 0;
        setPath(k, v);
        return changed(["env", "surf", "chart", "tc", "sg", "lanes", "lw", "psh", "gsh", "plat"].includes(k));
      }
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
      if (b.dataset.rout) return b.dataset.rout === "quote" ? printQuote() : b.dataset.rout === "boe" ? boeDoc(b) : exportXlsx();
      if (b.id === "rd-edit") { EDIT = !EDIT; OPEN = null; return render(); }
      if (b.id === "rd-ix-go") { ixGo(); return; }
      if (b.id === "rd-ix-un") { delete E.px; return changed(); }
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
    TAB = ["calc", "boq", "doc", "out", "idx", "prj"].includes(t) ? t : "calc";
    document.querySelectorAll("#roads [data-rtab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.rtab === TAB)));
    ["calc", "boq", "doc", "out", "idx", "prj"].forEach(k => { $("rd-p-" + k).hidden = k !== TAB; });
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
