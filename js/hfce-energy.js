/* Energy section: a project is priced at once from its type and capacity, by the reference unit cost method:
   scope, technical quantities, reference unit costs, indirect costs and risk allowance, then the accuracy level.
   The rates come from the protected reference data (data.energy) at the chosen level, location and execution year; a rate entered with
   its source and date replaces the reference rate. Studies and design, supervision and the risk allowance are separate lines, and the
   estimate excludes taxes. An item with no rate stays a visible gap, never a zero. Published projects are comparison only. */
(function () {
  "use strict";
  const num = v => (v === "" || v == null || !isFinite(+v)) ? 0 : +v, up = v => Math.ceil(v - 1e-9), USD = 3.75;

  const CAT = {
    pl: ["المحطة والمعدات الرئيسية", "Plant and main equipment"],
    st: ["تخزين الطاقة والوقود", "Energy and fuel storage"],
    ss: ["محطات التحويل والمحولات", "Substations and transformers"],
    ln: ["الخطوط والشبكات", "Lines and networks"],
    rh: ["التأهيل والصيانة", "Rehabilitation and maintenance"],
    op: ["قطع الغيار وبنود أخرى", "Spare parts and other items"]
  };
  const CORD = Object.keys(CAT);
  const UNIT = { mw: ["ميجاواط", "MW"], mwp: ["ميجاواط ذروة", "MWp"], mwh: ["ميجاواط ساعة", "MWh"], mva: ["م.ف.أ", "MVA"], km: ["كم", "km"], m3: ["م³", "m3"], no: ["عدد", "No."], pct: ["%", "%"] };
  // field: [key, Arabic, English, default, step, optional group, choices]
  const F = (k, ar, en, d, step, o, c) => ({ k, ar, en, d, step: step || 1, o: o ? 1 : 0, c });
  const KV = v => [`جهد ${v} ك.ف`, `${v} kV`];
  const LINK = [["33", ...KV(33)], ["132", ...KV(132)], ["220", ...KV(220)]], CK = [["1", "دائرة واحدة", "Single circuit"], ["2", "دائرتان", "Double circuit"]];
  const lkF = km => [F("ln", "خط الربط بالشبكة (كم)", "Grid connection line (km)", km, 1), F("lv", "جهد خط الربط", "Connection voltage", "33", 0, 1, LINK), F("lc", "دوائر خط الربط", "Connection circuits", "1", 0, 1, CK)];
  // the overhead line that ties a plant to the grid, with a bay at each end from 132 kV up; at 33 kV the bays are part of the plant
  function link(A, v) {
    const hv = v.lv !== "33", b = [`الطول ${v.ln} كم`, `${v.ln} km`];
    if (hv) A("lk_l", "ln", `خط هوائي ${v.lv} ك.ف للربط بالشبكة`, `${v.lv} kV overhead line to the grid`, "km", `ol${v.lv}_${v.lc}`, v.ln, b, "l");
    else A("lk_l", "ln", "خط هوائي 33 ك.ف للربط بالشبكة", "33 kV overhead line to the grid", "km", "mv", v.ln * +v.lc, v.lc === "2" ? [`الطول ${v.ln} كم، دائرتان`, `${v.ln} km, two circuits`] : b, "l");
    if (hv && v.ln > 0) A("lk_b", "ss", `خلايا ربط ${v.lv} ك.ف في طرفي الخط`, `${v.lv} kV bays at both line ends`, "no", `bay${v.lv}`, 2 * +v.lc, ["خلية لكل دائرة في كل طرف", "One bay per circuit at each end"], "l");
  }
  const TEC = { h: ["محركات ديزل على المازوت", "Heavy fuel oil engines"], d: ["مولدات ديزل في حاويات", "Containerised diesel generators"], p: ["محركات ديزل ثقيلة في مبنى دائم", "Heavy duty diesel engines in a permanent building"], s: ["توربينات غازية دورة بسيطة", "Simple cycle gas turbines"], c: ["توربينات غازية دورة مركبة", "Combined cycle gas turbines"] };
  // assets that can be rehabilitated: rate key, unit and the default size
  const AST = { g_h: ["محطة مازوت", "Heavy fuel oil plant", "mw"], gd: ["محطة مولدات ديزل في حاويات", "Containerised diesel plant", "mw"], g_p: ["محطة ديزل دائمة", "Permanent diesel plant", "mw"], g_s: ["محطة غازية دورة بسيطة", "Simple cycle gas plant", "mw"], g_c: ["محطة غازية دورة مركبة", "Combined cycle gas plant", "mw"], pv: ["محطة شمسية", "Solar plant", "mwp"], mv: ["خطوط جهد متوسط", "Medium voltage lines", "km"], lv: ["شبكة جهد منخفض", "Low voltage network", "km"], tk_s: ["خزانات وقود", "Fuel tanks", "m3"] };
  // assets priced in more than one line: the parts and their names
  const PART = { pv: [["pv_eq", "، الألواح والعواكس", ", modules and inverters"], ["pv_bos", "، الهياكل والكابلات والتركيب", ", structures, cables and installation"], ["pv_sc", "، الهندسة والإدارة", ", engineering and management"]], gd: [["g_dg", "، المولدات", ", generator sets"], ["g_db", "، الملحقات والتركيب", ", balance of plant and installation"]] };
  // types: fields, bill, main unit, execution period in months, technical indicators
  const TY = [
    { id: "gen", ar: "محطة توليد تقليدية", en: "Conventional power plant", mo: 18, ben: ["ميجاواط", "MW", v => v.cap],
      f: [F("cap", "القدرة (ميجاواط)", "Capacity (MW)", 100, 5), F("tc", "تقنية التوليد", "Technology", "h", 0, 0, Object.keys(TEC).map(k => [k, ...TEC[k]])), ...lkF(5), F("fs", "تخزين وقود إضافي (م³)", "Additional fuel storage (m3)", 0, 500, 1), F("sp", "قطع غيار إضافية (% من المحطة)", "Additional spare parts (% of the plant)", 0, 0.5, 1)],
      b: (A, v) => {
        if (v.tc === "d") { const b = [`القدرة ${v.cap} ميجاواط`, `${v.cap} MW`];
          A("plant", "pl", "مولدات ديزل في حاويات", "Containerised diesel generator sets", "mw", "g_dg", v.cap, b, "l e");
          A("bop", "pl", "ملحقات المحطة: محولات الرفع ولوحات الربط والتزامن والكابلات والقواعد وخزان الوقود اليومي والتركيب والتشغيل", "Balance of plant: step-up transformers, synchronising switchgear, cables, foundations, day tank, erection and commissioning", "mw", "g_db", v.cap, b, "l e");
        } else A("plant", "pl", `محطة توليد بنظام تسليم المفتاح: ${TEC[v.tc][0]}`, `Turnkey power plant: ${TEC[v.tc][1]}`, "mw", "g_" + v.tc, v.cap, [`القدرة ${v.cap} ميجاواط، والسعر يشمل المعدات والأعمال المدنية ونظام الوقود والتركيب والتشغيل`, `${v.cap} MW; the rate covers equipment, civil works, fuel system, erection and commissioning`], "l e");
        A("fst", "st", "خزانات وقود إضافية", "Additional fuel tanks", "m3", v.fs >= 10000 ? "tk_l" : "tk_s", v.fs, [`السعة ${v.fs} م³`, `${v.fs} m3`], "l"); link(A, v); A("spare", "op", "قطع غيار إضافية", "Additional spare parts", "pct", "%e", v.sp, ["نسبة من قيمة المحطة", "Share of the plant value"]); } },
    { id: "pv", ar: "محطة طاقة شمسية", en: "Solar power plant", mo: 12, ben: ["ميجاواط ذروة", "MWp", v => v.cap],
      ti: v => [[`نحو ${up(v.cap * 1e6 / 619).toLocaleString("en-US")} لوحا بقدرة 619 واط`, `about ${up(v.cap * 1e6 / 619).toLocaleString("en-US")} panels of 619 W`], [`مساحة أرض نحو ${Math.round(v.cap * 1.333)} هكتارا`, `about ${Math.round(v.cap * 1.333)} ha of land`]],
      f: [F("cap", "القدرة المركبة (ميجاواط ذروة)", "Installed capacity (MWp)", 50, 5), F("bs", "سعة البطاريات (ميجاواط ساعة)", "Battery capacity (MWh)", 15, 5), ...lkF(15), F("sp", "قطع غيار إضافية (% من المحطة)", "Additional spare parts (% of the plant)", 0, 0.5, 1)],
      b: (A, v) => { const b = [`القدرة ${v.cap} ميجاواط ذروة`, `${v.cap} MWp`];
        A("pv_eq", "pl", "الألواح الشمسية والعواكس", "Solar modules and inverters", "mwp", "pv_eq", v.cap, b, "l e");
        A("pv_bos", "pl", "الهياكل والكابلات والمحولات والربط والأعمال المدنية والتركيب", "Structures, cables, transformers, grid connection, civil works and installation", "mwp", "pv_bos", v.cap, b, "l e");
        A("pv_sc", "pl", "التصميم التنفيذي والتصاريح والفحص وإدارة المقاول وربحه", "Detailed design, permits, inspection, contractor management and margin", "mwp", "pv_sc", v.cap, b, "l e");
        A("bess", "st", "نظام تخزين بالبطاريات مع محولات القدرة ونظام الإدارة", "Battery storage with power conversion and management systems", "mwh", "bess", v.bs, [`السعة ${v.bs} ميجاواط ساعة`, `${v.bs} MWh`], "l"); link(A, v);
        A("spare", "op", "قطع غيار إضافية", "Additional spare parts", "pct", "%e", v.sp, ["نسبة من قيمة المحطة", "Share of the plant value"]); } },
    { id: "sub", ar: "محطة تحويل", en: "Substation", mo: 18, ben: ["م.ف.أ", "MVA", v => v.mva],
      f: [F("vs", "الجهد", "Voltage", "132", 0, 0, [["33", "33/11 ك.ف", "33/11 kV"], ["132", "132/33 ك.ف", "132/33 kV"], ["220", "220/132 ك.ف", "220/132 kV"]]), F("mva", "القدرة الكلية (م.ف.أ)", "Total capacity (MVA)", 126, 1), F("nt", "عدد المحولات", "Transformers", 2), F("nb", "خلايا الجهد العالي", "High voltage bays", 4), F("ln", "خط الربط (كم)", "Connection line (km)", 0, 1), F("lc", "دوائر خط الربط", "Connection circuits", "2", 0, 1, CK)],
      b: (A, v) => { const n = { 33: "33/11", 132: "132/33", 220: "220/132" }[v.vs]; if (!(v.mva > 0)) return;
        A("stn", "ss", `محطة تحويل ${n} ك.ف حتى 4 خلايا، بدون محولات القدرة`, `${n} kV substation of up to 4 bays, without power transformers`, "no", "ss" + v.vs, 1, ["القواطع والحماية والتحكم والمباني والأعمال المدنية", "Switchgear, protection, control, buildings and civil works"], "l");
        A("bay", "ss", `خلايا إضافية ${v.vs} ك.ف`, `Additional ${v.vs} kV bays`, "no", "bay" + v.vs, Math.max(0, v.nb - 4), ["ما زاد على 4 خلايا", "Bays above four"], "l");
        const tb = [`${v.nt} محولات، القدرة الكلية ${v.mva} م.ف.أ`, `${v.nt} transformers, ${v.mva} MVA in total`];
        if (v.vs === "33") A("trf", "ss", "محولات قدرة 33/11 ك.ف", "33/11 kV power transformers", "mva", "tr33", v.nt > 0 ? v.mva : 0, tb, "l"); else A("trf", "ss", `محولات قدرة ${n} ك.ف`, `${n} kV power transformers`, "no", "tr" + v.vs, v.nt, tb, "l");
        if (v.vs === "33") A("lk_l", "ln", "خط هوائي 33 ك.ف", "33 kV overhead line", "km", "mv", v.ln * +v.lc, [`الطول ${v.ln} كم، الدوائر ${v.lc}`, `${v.ln} km, ${v.lc} circuits`], "l"); else A("lk_l", "ln", `خط هوائي ${v.vs} ك.ف`, `${v.vs} kV overhead line`, "km", `ol${v.vs}_${v.lc}`, v.ln, [`الطول ${v.ln} كم`, `${v.ln} km`], "l"); } },
    { id: "tl", ar: "خط نقل هوائي", en: "Overhead transmission line", mo: 18, ben: ["كم", "km", v => v.km],
      f: [F("vt", "الجهد", "Voltage", "132", 0, 0, [["132", ...KV(132)], ["220", ...KV(220)], ["400", ...KV(400)]]), F("km", "الطول (كم)", "Length (km)", 50, 5), F("ck", "عدد الدوائر", "Circuits", "2", 0, 0, CK), F("nb", "خلايا ربط في المحطات", "Bays in the end stations", 4)],
      b: (A, v) => { A("line", "ln", `خط نقل هوائي ${v.vt} ك.ف`, `${v.vt} kV overhead transmission line`, "km", `ol${v.vt}_${v.ck}`, v.km, [`الطول ${v.km} كم، والسعر يشمل الأبراج والأساسات والموصلات والتركيب`, `${v.km} km; the rate covers towers, foundations, conductors and stringing`], "l");
        A("bay", "ss", `خلايا ربط ${v.vt} ك.ف`, `${v.vt} kV line bays`, "no", "bay" + v.vt, v.km > 0 ? v.nb : 0, ["خلايا طرفي الخط", "Bays at the line ends"], "l"); } },
    { id: "dist", ar: "شبكة توزيع كهرباء", en: "Distribution network", mo: 12, ben: ["مشترك", "customer", v => v.cn],
      f: [F("mv", "خطوط جهد متوسط 11 و33 ك.ف (كم)", "Medium voltage lines, 11 and 33 kV (km)", 20, 1), F("lo", "شبكة جهد منخفض (كم)", "Low voltage network (km)", 40, 1), F("nt", "عدد المحولات", "Transformers", 25), F("kv", "قدرة المحول", "Transformer rating", "t160", 0, 0, [["t100", "100 ك.ف.أ", "100 kVA"], ["t160", "160 ك.ف.أ", "160 kVA"]]), F("cn", "توصيلات المشتركين", "Customer connections", 1500, 50), F("uc", "كابلات أرضية جهد متوسط (كم)", "Medium voltage underground cables (km)", 0, 1)],
      b: (A, v) => { A("mv", "ln", "خطوط هوائية جهد متوسط بالأعمدة والموصلات", "Medium voltage overhead lines with poles and conductors", "km", "mv", v.mv, [`الطول ${v.mv} كم`, `${v.mv} km`], "l"); A("uc", "ln", "كابلات أرضية جهد متوسط", "Medium voltage underground cables", "km", "cab", v.uc, [`الطول ${v.uc} كم`, `${v.uc} km`], "l");
        A("lo", "ln", "شبكة جهد منخفض هوائية", "Low voltage overhead network", "km", "lv", v.lo, [`الطول ${v.lo} كم`, `${v.lo} km`], "l"); const k = v.kv.slice(1);
        A("trf", "ss", `محولات توزيع ${k} ك.ف.أ على أعمدة مع الحماية`, `${k} kVA pole mounted distribution transformers with protection`, "no", v.kv, v.nt, [`عدد المحولات ${v.nt}`, `${v.nt} transformers`], "l"); A("cn", "ln", "توصيلات المشتركين بالعدادات", "Customer service connections with meters", "no", "conn", v.cn, [`عدد المشتركين ${v.cn}`, `${v.cn} customers`], "l"); } },
    { id: "bess", ar: "نظام تخزين طاقة بالبطاريات", en: "Battery energy storage", mo: 10, ben: ["ميجاواط ساعة", "MWh", v => v.mwh],
      ti: v => v.hr > 0 ? [[`القدرة ${Math.round(v.mwh / v.hr * 10) / 10} ميجاواط`, `${Math.round(v.mwh / v.hr * 10) / 10} MW`]] : [],
      f: [F("mwh", "السعة (ميجاواط ساعة)", "Capacity (MWh)", 40, 5), F("hr", "ساعات التفريغ", "Discharge hours", 4), ...lkF(0)],
      b: (A, v) => { A("bess", "st", "نظام تخزين بالبطاريات مع محولات القدرة ونظام الإدارة والتركيب", "Battery storage with power conversion, management systems and installation", "mwh", "bess", v.mwh, [`السعة ${v.mwh} ميجاواط ساعة`, `${v.mwh} MWh`], "l"); link(A, v); } },
    { id: "tank", ar: "خزانات وقود", en: "Fuel tanks", mo: 12, ben: ["م³", "m3", v => v.n * v.m3],
      f: [F("n", "عدد الخزانات", "Tanks", 2), F("m3", "سعة الخزان (م³)", "Capacity per tank (m3)", 5000, 500)],
      b: (A, v) => { A("tank", "st", "خزانات وقود فولاذية وفق API 650 بأعمالها المرافقة", "API 650 steel fuel tanks with their associated works", "m3", v.m3 >= 10000 ? "tk_l" : "tk_s", v.n * v.m3, [`${v.n} خزانات، سعة الخزان ${v.m3} م³`, `${v.n} tanks of ${v.m3} m3`], "l"); } },
    { id: "rehab", ar: "تأهيل وصيانة محطة أو شبكة قائمة", en: "Rehabilitation of an existing plant or network", mo: 9, ben: ["وحدة قدرة", "unit of capacity", v => v.sz],
      f: [F("as", "الأصل القائم", "Existing asset", "g_h", 0, 0, Object.keys(AST).map(k => [k, AST[k][0], AST[k][1]])), F("sz", "حجم الأصل (ميجاواط أو كم أو م³)", "Asset size (MW, km or m3)", 60, 1), F("pc", "نسبة التأهيل من قيمة أصل جديد (%)", "Rehabilitation share of a new asset (%)", 30, 5)],
      b: (A, v) => { const a = AST[v.as], q = v.sz * v.pc / 100, b = [`حجم الأصل ${v.sz}، نسبة التأهيل ${v.pc}% من سعر أصل جديد`, `Asset size ${v.sz}, ${v.pc}% of the price of a new asset`];
        (PART[v.as] || [[v.as, "", ""]]).forEach(([k, x, y], i) => A("rh" + i, "rh", `تأهيل ${a[0]}${x}`, `Rehabilitation of: ${a[1].toLowerCase()}${y}`, a[2], k, q, b, "l")); } },
    { id: "own", ar: "مشروع طاقة آخر ببنود تضيفها", en: "Other energy project, items you add", mo: 12, ben: ["", "", () => 0], f: [], b: () => {} }
  ];
  // the models of each type; a cell left blank takes the value of the model
  const TP = {
    gen: [["محطة مازوت", "Heavy fuel oil plant", {}], ["محطة مولدات ديزل في حاويات", "Containerised diesel plant", { cap: 40, tc: "d", ln: 2 }, { mo: 8 }], ["محطة غازية دورة بسيطة", "Simple cycle gas plant", { cap: 120, tc: "s" }], ["محطة غازية دورة مركبة", "Combined cycle gas plant", { cap: 250, tc: "c", ln: 20, lv: "132", lc: "2" }, { mo: 30 }], ["محطة ديزل دائمة", "Permanent diesel plant", { cap: 40, tc: "p", ln: 2 }, { mo: 15 }]],
    pv: [["محطة مع بطاريات", "Plant with batteries", {}], ["محطة بدون بطاريات", "Plant without batteries", { cap: 120, bs: 0, ln: 10, lv: "132", lc: "2" }], ["محطة لمدينة صغيرة", "Small town plant", { cap: 10, bs: 5, ln: 5 }, { mo: 9 }]],
    sub: [["محطة 132/33 بمحولين", "132/33 kV with two transformers", {}], ["محطة 33/11 بمحولين", "33/11 kV with two transformers", { vs: "33", mva: 20 }, { mo: 12 }], ["محطة 220/132", "220/132 kV", { vs: "220", mva: 300, nb: 6 }, { mo: 24 }]],
    tl: [["خط 132 دائرتان", "132 kV double circuit", {}], ["خط 132 دائرة واحدة", "132 kV single circuit", { ck: "1", nb: 2 }], ["خط 400 دائرتان", "400 kV double circuit", { vt: "400", km: 150 }, { mo: 30 }]],
    dist: [["شبكة مدينة صغيرة", "Small town network", {}], ["كهربة قرى", "Village electrification", { mv: 30, lo: 20, nt: 12, kv: "t100", cn: 600 }], ["توسعة شبكة مدينة", "City network extension", { mv: 10, lo: 60, nt: 60, cn: 5000, uc: 15 }, { mo: 18 }]],
    bess: [["4 ساعات", "Four hours", {}], ["ساعتان", "Two hours", { mwh: 20, hr: 2 }]],
    tank: [["خزانات محطة توليد", "Power plant tanks", {}], ["مستودع وقود كبير", "Large fuel depot", { n: 5, m3: 20000 }, { mo: 24 }], ["خزان ديزل صغير", "Small diesel tank", { n: 1, m3: 1000 }, { mo: 6 }]],
    rehab: [["تأهيل جزئي", "Partial rehabilitation", {}], ["صيانة خفيفة", "Light maintenance", { pc: 15 }, { mo: 4 }], ["تأهيل شامل", "Full rehabilitation", { pc: 60 }, { mo: 14 }], ["تأهيل شبكة جهد متوسط", "Medium voltage network", { as: "mv", sz: 50, pc: 40 }]]
  };
  const TYK = {}; TY.forEach(t => { TYK[t.id] = t; });
  const tpl = (E, t) => { const a = TP[t.id] || [["", "", {}]]; return a[(E.P || {})[t.id]] || a[0]; }, dfl = (E, t, f) => { const v = tpl(E, t)[2][f.k]; return v == null ? f.d : v; };
  // governorates with their location class
  const GOV = window.HFCE_DEV.GOV, govLoc = window.HFCE_DEV.govLoc;
  const SCP = [["st", "الدراسات والتصميم", "Studies and design"], ["sv", "الإشراف الهندسي", "Engineering supervision"], ["rk", "مخصص المخاطر", "Risk allowance"]];
  // the accuracy levels: name, what the estimate is based on, expected accuracy (lower and upper bound of the band, %)
  const ESTN = [null, ["المستوى الأول، فكرة", "Level 1, idea"], ["المستوى الثاني، دراسة أولية", "Level 2, preliminary study"], ["المستوى الثالث، تصميم أولي", "Level 3, preliminary design"], ["المستوى الرابع، تصميم تفصيلي", "Level 4, detailed design"]], ACC = [null, [30, 50], [20, 30], [10, 20], [5, 10]], CONF = 0.6;
  const ESTS = [null, ["فكرة", "Idea"], ["دراسة أولية", "Preliminary study"], ["تصميم أولي", "Preliminary design"], ["تصميم تفصيلي", "Detailed design"]];
  const DEF = { type: "gen", P: {}, V: {}, R: {}, X: {}, pl: "aden", mo: "", loc: 0, lv: 1, year: "", est: 2, st: "", sv: "", cpct: "", name: "", doc: {} };

  // the values of a type: entered or default; the first level keeps the main inputs only
  function vals(E, t) {
    const a = (E.V || {})[t.id] || {}, v = {};
    t.f.forEach(f => { const x = a[f.k], use = x != null && x !== "" && !(+E.est === 1 && f.o); const d = dfl(E, t, f); v[f.k] = f.c ? (use && f.c.some(c => c[0] === x) ? x : d) : use ? Math.max(0, num(x)) : d; });
    return v;
  }
  const common = (E, t, D) => { const g = (k, d) => +E.est === 1 || E[k] === "" || E[k] == null ? d : Math.max(0, num(E[k])), o = (D && D.ov) || {}, m = Object.assign({ mo: t.mo }, tpl(E, t)[3]), S = E.X || {};
    return { mo: E.mo === "" || E.mo == null ? m.mo : Math.max(0, num(E.mo)), st: S.st ? 0 : g("st", num(o.st)), sv: S.sv ? 0 : g("sv", num(o.sv)) }; };

  // the bill of a project from its capacities, lengths and numbers; quantities only
  function build(E, D) {
    const t = TYK[E.type] || TY[0], v = vals(E, t), c = common(E, t, D), lines = [], R = +E.est === 1 ? {} : (E.R || {})[t.id] || {};
    const A = (id, g, ar, en, u, r, q, basis, fl) => { q = Math.round(q * 100) / 100; if (!(q > 0)) return; lines.push({ id, g, ar, en, u, rk: r, q0: q, q, basis, fl: fl ? fl.split(" ") : [] }); };
    t.b(A, v);
    (Array.isArray(R.xl) ? R.xl : []).forEach((x, i) => { if (x && (x.n || num(x.q) > 0)) lines.push({ id: "x" + i, g: CAT[x.g] ? x.g : "op", ar: x.n || "بند مضاف", en: x.n || "Added item", u: "no", ut: x.u || "", rk: "", q0: num(x.q), q: num(x.q), basis: ["بند مضاف", "Added item"], fl: [], own: i }); });
    lines.sort((a, b) => CORD.indexOf(a.g) - CORD.indexOf(b.g));
    return { t, v, c, lines, R };
  }
  // the factors behind a reference rate: location and the yearly escalation; the official index is applied item by item
  // the official index of a rate: its latest release over its value when the rate was set; a rate with no monthly index stays as set
  const ixRow = (k, D, X) => { const o = ((X && X.en && X.en.s) || {})[k] || ((X && X.rd && X.rd.s) || {})[k], b = (((D && D.rate) || {}).ib || {})[k] || (o && o.base); return o && o.now && b && num(b.v) > 0 && num(o.now.v) > 0 ? { k, o, b, f: o.now.v / b.v } : null; };
  const ixOf = (rk, D, X) => { const k = (((D && D.rate) || {}).ix || {})[rk]; return k ? ixRow(k, D, X) : null; };
  function factors(E, D, x) {
    const base = num(((D && D.rate) || {}).base), yr = E.year === "" || E.year == null ? base : Math.max(base, num(E.year)), loc = (x.locs || [])[+E.loc || 0] || {};
    return { yr, base, lf: num(loc.f) || 1, esc: Math.pow(1 + num(x.esc), Math.max(0, yr - base)) };
  }
  function price(E, D, x) {
    const B = build(E, D), it = ((D && D.rate) || {}).it || {}, W = factors(E, D, x || {}), lv = [0, 1, 2].includes(+E.lv) ? +E.lv : 1, r2 = v => Math.round(v * 100) / 100;
    const run = (l0, keep) => {
      const Ls = keep ? B.lines : B.lines.map(l => Object.assign({}, l));
      Ls.forEach(l => {
        const qo = (B.R.qo || {})[l.id], u = l.own != null ? ((B.R.xl || [])[l.own] || {}) : (B.R.rt || {})[l.id] || {};
        if (l.own == null && qo && num(qo.q) >= 0) { l.q = num(qo.q); l.ovr = qo.r || ""; }
        l.p = null; l.ref = 0; l.usr = 0;
        if (u.p !== "" && u.p != null && isFinite(+u.p)) { l.p = +u.p; l.usr = 1; l.s = u.s || ""; l.d = u.d || ""; l.ok = !!(l.s && l.d); }
        else if (l.rk[0] !== "%" && Array.isArray(it[l.rk])) { const r = it[l.rk]; l.p = r2(num(r[l0]) * USD * (l.fl.includes("l") ? W.lf : 1) * (l.ix = ixOf(l.rk, D, (x || {}).ix), l.ix ? l.ix.f : 1) * W.esc); l.ref = 1; l.k = r[3]; l.src = r[4]; if (!(l.p > 0)) l.p = null; }
      });
      Ls.filter(l => l.rk[0] === "%" && !l.usr).forEach(l => { const s = Ls.filter(z => z.fl.includes("e") && z.p != null).reduce((a, z) => a + r2(z.q * z.p), 0); l.p = r2(s / 100); l.ref = 1; l.k = "pct"; });
      Ls.forEach(l => { l.amt = l.p != null ? r2(l.q * l.p) : null; });
      return Ls;
    };
    const lines = run(lv, 1), sum = a => a.reduce((s, l) => s + (l.amt || 0), 0), sub = sum(lines), gap = lines.filter(l => l.p == null).length;
    const conf = sub > 0 ? lines.reduce((s, l) => s + (l.usr && l.ok ? l.amt || 0 : 0), 0) / sub : 0, est = [1, 2, 3, 4].includes(+E.est) ? +E.est : 2, eff = est === 4 && (conf < CONF || gap) ? 3 : est, cs = ((D && D.ov) || {}).cont || [];
    const cp = (E.X || {}).rk ? 0 : est !== 1 && E.cpct !== "" && E.cpct != null ? Math.max(0, num(E.cpct)) : num(cs[eff - 1]);
    const tot = s => { const st = s * B.c.st / 100, sv = s * B.c.sv / 100, cont = (s + st + sv) * cp / 100; return { st, sv, cont, total: s + st + sv + cont }; };
    const z = tot(sub), rng = [0, 1, 2].map(i => i === lv ? z.total : tot(sum(run(i))).total), ben = B.t.ben[2](B.v), acc = ACC[eff];
    const cats = CORD.map(g => { const ls = lines.filter(l => l.g === g); return { g, n: ls.length, v: sum(ls) }; }).filter(c => c.n);
    const warn = [];
    if (gap) warn.push([`${gap} من البنود بدون سعر وخارج الإجمالي`, `${gap} items have no rate and are outside the total`]);
    if (!lines.length) warn.push(["أدخل كميات المشروع أو أضف بندا", "Enter the quantities of the project or add an item"]);
    if (B.t.id === "gen" && B.v.cap > 250 && B.v.tc !== "c") warn.push(["قدرة كبيرة على هذه التقنية، قارنها بالدورة المركبة", "Large capacity for this technology; compare with combined cycle"]);
    return Object.assign({ B, W, lines, sub, gap, conf, est, eff, acc, pend: est === 4 && eff === 3, cp, rng, ben, perBen: ben > 0 ? sub / ben : 0, cats, warn, ti: B.t.ti ? B.t.ti(B.v) : [] }, z);
  }
  window.HFCE_ENERGY = { TY, TP, GOV, CAT, CORD, UNIT, DEF, ACC, build, price, vals, factors, ixRow };

  // ================================================================= interface
  const KEY = "hcp-energy-v1", $ = id => document.getElementById(id), H = () => window.__eduHost;
  let E = null, last = null, TAB = "calc", bound = false, EDIT = false, PJ = [], pjCur = null, pjBusy = false, pjLoaded = false;
  const D = () => { const h = H(); return h && h.D && h.D.energy ? h.D.energy : null; };
  const EN = () => !!(window.__i18n && window.__i18n.EN), T = (ar, en) => EN() ? en : ar, P = a => a ? (EN() ? a[1] : a[0]) : "", N = o => T(o.ar, o.en), SEP = () => T("، ", ", ");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = v => new Intl.NumberFormat("en-US").format(Math.round(Number(v) || 0)), fmt2 = v => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(v) || 0);
  const PX = () => { const h = H(), A = h && h.A ? h.A() : null, YE = A && A.countries ? A.countries.find(c => c.id === "YE") || A.countries[0] : null; return { esc: A ? A.esc : 0, base: A ? A.baseYear : 0, locs: YE ? YE.locations : [], ix: A ? A.idx : null }; };
  const PR = e => price(e, D(), PX()), fresh = () => JSON.parse(JSON.stringify(DEF)), tr = t => (window.__trText && EN() ? window.__trText(t) : t);
  const cur = () => TYK[E.type] || TY[0], rec = () => { E.R = E.R || {}; return E.R[E.type] = E.R[E.type] || {}; }, uN = l => l.ut || P(UNIT[l.u]);
  const good = s => s && typeof s === "object" && TYK[s.type];
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (good(s)) { const p = s._pj; delete s._pj; if (p && Number(p.id) > 0 && typeof p.s === "string") pjCur = { id: Number(p.id), name: String(p.name || ""), s: p.s }; return Object.assign(fresh(), s); } } catch (e) {}
    return fresh();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(pjCur ? Object.assign({}, E, { _pj: pjCur }) : E)); } catch (e) {} }
  const dirty = () => JSON.stringify(E) !== (pjCur ? pjCur.s : JSON.stringify(DEF));
  const lvN = () => [T("أدنى", "Low"), T("متوسط", "Medium"), T("أعلى", "High")], cfP = X => Math.floor(X.conf * 100 + 1e-9);
  const estAr = X => `${ESTN[X.eff][0]}${X.pend ? `، في طريقه للمستوى الرابع، المؤكد ${cfP(X)}%` : ""}`, estEn = X => `${ESTN[X.eff][1]}${X.pend ? `, on its way to level 4, ${cfP(X)}% confirmed` : ""}`;
  const srcOf = l => { const s = l.src != null && (D().src || [])[l.src]; return s ? s : null; };
  const evN = l => l.p == null ? T("بدون سعر", "No rate") : l.usr ? T(l.ok ? "سعر مدخل بمصدره" : "سعر مدخل بدون مصدر أو تاريخ", l.ok ? "Entered rate with source" : "Entered rate, source or date missing") : l.k === "pub" ? T("سعر معلن", "Published price") : T("تقدير", "Estimate");

  const inp = (at, lab, v, ph, step) => `<label class="field"><span>${esc(lab)}</span><input type="number" ${at} value="${esc(v == null ? "" : v)}" placeholder="${esc(ph)}" min="0" step="${step && step < 1 ? "any" : 1}" inputmode="decimal"></label>`;
  const sel = (at, lab, o, c) => `<label class="field"><span>${esc(lab)}</span><select ${at}>${o.map(([v, t]) => `<option value="${esc(v)}" ${String(c) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const seg = (nm, at, o, c) => `<div class="seg" style="grid-template-columns:repeat(${o.length},minmax(0,1fr))">${o.map(([v, t]) => `<label class="chip"><input type="radio" name="${nm}" ${at}="${esc(v)}" value="${esc(v)}" ${String(c) === String(v) ? "checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div>`;
  const rows = (a, n) => { let h = ""; for (let i = 0; i < a.length; i += n) { const p = a.slice(i, i + n); if (p.length === 1) { h += p[0]; break; } h += `<div class="row${n}">${p.join("")}</div>`; } return h; };
  function renderForm() {
    const R = D(), fm = $("eg-form"); if (!R || !R.rate) { fm.innerHTML = `<p class="warn">${T("أسعار مشاريع الطاقة غير متاحة لهذا الحساب.", "The energy project rates are not available for this account.")}</p>`; return; }
    const open = fm.querySelector("details[open]"), t = cur(), v = (E.V || {})[t.id] || {}, px = PX(), c = common(Object.assign({}, E, { st: "", sv: "" }), t, R), c0 = common(Object.assign({}, E, { mo: "" }), t, R), pl = GOV.some(g => g[0] === E.pl) ? E.pl : "";
    const fd = f => f.c ? sel(`data-egf="${f.k}"`, N(f), f.c.map(o => [o[0], T(o[1], o[2])]), v[f.k] || dfl(E, t, f)) : inp(`data-egf="${f.k}"`, N(f), v[f.k], dfl(E, t, f), f.step);
    const mn = t.f.filter(f => !f.o), op = t.f.filter(f => f.o), yr = inp('data-egk="year"', T("سنة التنفيذ", "Execution year"), E.year, R.rate.base), loc = sel('data-egk="loc"', T("تصنيف الموقع", "Location class"), px.locs.map((l, i) => [i, tr(l.name)]), E.loc);
    fm.innerHTML = `<h2>${T("المدخلات", "Inputs")}</h2>${sel('data-egk="type"', T("نوع المشروع", "Project type"), TY.map(x => [x.id, N(x)]), t.id)}${TP[t.id] ? sel('data-egtp', T("نموذج المشروع", "Project model"), TP[t.id].map((m, i) => [i, T(m[0], m[1])]), (E.P || {})[t.id] || 0) : ""}
      <div class="row2">${sel('data-egk="pl"', T("المحافظة", "Governorate"), (pl ? [] : [["", T("اختر", "Choose")]]).concat(GOV.map(g => [g[0], T(g[1], g[2])])), pl)}${loc}</div>
      <fieldset class="field"><legend>${T("نطاق العمل", "Scope of work")}</legend><div class="chips dv-sc">${SCP.map(z => `<label class="chip"><input type="checkbox" data-egsc="${z[0]}" ${(E.X || {})[z[0]] ? "" : "checked"}><span>${esc(T(z[1], z[2]))}</span></label>`).join("")}</div></fieldset>${rows(mn.map(fd).concat([inp('data-egk="mo"', T("مدة التنفيذ (شهر)", "Duration (months)"), E.mo, c0.mo), yr]), 2)}
      <div class="row2 rd-lv">${sel('data-egest="1"', T("مستوى الدقة", "Accuracy level"), [1, 2, 3, 4].map(i => [i, P(ESTN[i])]), E.est)}<fieldset class="field"><legend>${T("مستوى التسعير", "Price level")}</legend>${seg("eg-lv", "data-eglv", lvN().map((n, i) => [i, n]), E.lv)}</fieldset></div>
      <div class="edu-btns"><button type="button" class="btn ghost" data-eg-reset>${T("إعادة المثال الافتراضي", "Reset to the default example")}</button></div>
      <details class="rd-opt" ${open ? "open" : ""}><summary>${T("تفاصيل المشروع والنسب (اختياري)", "Project details and shares (optional)")}</summary><div class="rd-optb">${+E.est === 1 ? `<p class="hint">${T("المستوى الأول يستخدم القيم المعتادة لهذه الخانات. اختر مستوى أعلى لتطبيق قيمك.", "Level 1 uses the usual values of these cells. Choose a higher level to apply yours.")}</p>` : ""}${rows(op.map(fd), 2)}
      <div class="row3">${inp('data-egk="st"', T("دراسات وتصميم (%)", "Studies and design (%)"), E.st, c.st, 0.1)}${inp('data-egk="sv"', T("إشراف (%)", "Supervision (%)"), E.sv, c.sv, 0.1)}${inp('data-egk="cpct"', T("مخاطر (%)", "Risk (%)"), E.cpct, "", 0.1)}</div>
      <p class="hint">${T("الخانة الفارغة تأخذ القيمة الظاهرة فيها بلون باهت، وصفر يلغي البند. الأسعار لا تشمل الضرائب.", "A blank cell takes the value shown faintly in it; zero removes the item. Prices exclude taxes.")}</p></div></details>`;
  }
  const parts = X => [[T("تكلفة الأعمال والمعدات", "Works and equipment"), X.sub], [`${T("الدراسات والتصميم", "Studies and design")} ${fmt2(X.B.c.st)}%`, X.st], [`${T("الإشراف الهندسي", "Engineering supervision")} ${fmt2(X.B.c.sv)}%`, X.sv], [`${T("مخصص المخاطر", "Risk allowance")} ${fmt2(X.cp)}%`, X.cont]].filter(p => p[1] > 0);
  // the linked indices: publisher, value when the rates were set, latest release and what each one moves
  const IXU = { eng: ["محطات المازوت ومولدات الديزل", "Heavy fuel oil plants and diesel generators"], trb: ["المحطات الغازية", "Gas plants"], trf: ["المحولات", "Transformers"], swg: ["محطات التحويل والخلايا ولوحات الربط", "Substations, bays and switchgear"], wir: ["شبكات التوزيع والكابلات", "Distribution networks and cables"], tnk: ["خزانات الوقود", "Fuel tanks"], civ: ["خطوط النقل وأعمال المحطات الشمسية", "Transmission lines and solar plant works"] };
  const ixAll = () => { const X = PX().ix; return Object.keys(IXU).map(k => ixRow(k, D(), X)).filter(Boolean); };
  const ixTab = u => { const a = ixAll(), nf = v => Number(v).toLocaleString("en-US", { maximumFractionDigits: 3 }), pc = f => { const d = Math.round((f - 1) * 1000) / 10; return `${d > 0 ? "+" : d < 0 ? "-" : ""}${Math.abs(d).toFixed(1)}%`; }; if (!a.length) return "";
    return `<h2>${T("المؤشرات المرتبطة بالأسعار", "Indices linked to the rates")}</h2><div class="tablewrap"><table class="cmp rd-ct"><thead><tr><th>${T("المؤشر", "Index")}</th><th>${T("يحرك", "Moves")}</th><th class="n">${T("عند وضع السعر", "When set")}</th><th class="n">${T("آخر نشرة", "Latest")}</th><th class="n">${T("التغير", "Change")}</th></tr></thead><tbody>${a.map(r => `<tr class="${u.has(r.k) ? "on" : ""}"><td><a href="${esc(r.o.src)}" target="_blank" rel="noopener noreferrer">${esc(T(r.o.ar, r.o.en))}</a><div class="hint">${esc(P(r.o.by))}</div></td><td>${esc(P(IXU[r.k]))}</td><td class="n">${nf(r.b.v)}<div class="hint">${esc(r.b.m)}</div></td><td class="n">${nf(r.o.now.v)}<div class="hint">${esc(r.o.now.m)}</div></td><td class="n">${pc(r.f)}</td></tr>`).join("")}</tbody></table></div>
      <p class="hint">${T("تفحص المؤشرات يوميا وتعتمد النشرة الجديدة يوم صدورها. ألواح الطاقة الشمسية والبطاريات بلا مؤشر شهري رسمي، فتبقى على آخر سعر سنوي منشور.", "The indices are checked daily and a new release is used on the day it is published. Solar modules and batteries have no official monthly index, so they stay at the last published yearly price.")}</p>`; };
  const mdl = () => { const m = tpl(E, cur()); return m[0] ? T(m[0], m[1]) : ""; }, plN = () => { const g = GOV.find(z => z[0] === E.pl); return g ? T(g[1], g[2]) : ""; };
  const desc = X => [N(X.B.t), mdl(), plN()].filter(Boolean).concat(X.B.t.f.filter(f => !f.o && (f.c || X.B.v[f.k] > 0)).slice(0, 3).map(f => f.c ? T(...f.c.find(c => c[0] === X.B.v[f.k]).slice(1)) : `${N(f)}: ${fmt2(X.B.v[f.k])}`), [T(`المدة بالأشهر ${fmt2(X.B.c.mo)}`, `${fmt2(X.B.c.mo)} months`)]);
  function render() {
    if (!D() || !D().rate) return; const X = last = PR(E);
    $("eg-desc").textContent = desc(X).join(SEP()); $("eg-total").textContent = fmt(X.total); $("eg-usd").textContent = fmt(X.total / USD); $("eg-ben").textContent = X.ben > 0 ? fmt(X.perBen) : ""; $("eg-ben").closest(".kpi").style.visibility = X.ben > 0 ? "" : "hidden";
    $("eg-benl").textContent = `${T("تكلفة الأعمال لكل", "Works cost per")} ${T(X.B.t.ben[0], X.B.t.ben[1])}`;
    $("eg-range").textContent = T(`نطاق السعر المتوقع: من ${fmt(X.rng[0])} إلى ${fmt(X.rng[2])} ر.س. الدقة المتوقعة لهذا المستوى ±${X.acc[0]} إلى ${X.acc[1]}%.`, `Expected price range: SAR ${fmt(X.rng[0])} to ${fmt(X.rng[2])}. Expected accuracy of this level: ±${X.acc[0]} to ${X.acc[1]}%.`) + (X.ti.length ? " " + T("مؤشرات فنية: ", "Technical indicators: ") + X.ti.map(P).join(SEP()) + "." : "");
    const w = $("eg-warn"); w.hidden = !X.warn.length; w.innerHTML = X.warn.map(a => `<div>${esc(P(a))}</div>`).join("");
    const mx = Math.max(1, ...X.cats.map(c => c.v));
    $("eg-cats").innerHTML = `<thead><tr><th>${T("مكون المشروع", "Project component")}</th><th class="n">${T("القيمة (ر.س)", "Value (SAR)")}</th><th class="n">${T("من الإجمالي", "Of the total")}</th></tr></thead><tbody>` +
      X.cats.map(c => `<tr><td>${esc(P(CAT[c.g]))}<i class="eg-bar" style="--w:${(c.v / mx * 100).toFixed(1)}%"></i></td><td class="n">${fmt(c.v)}</td><td class="n">${(X.total > 0 ? c.v / X.total * 100 : 0).toFixed(1)}%</td></tr>`).join("") +
      parts(X).slice(1).map(p => `<tr><td>${esc(p[0])}</td><td class="n">${fmt(p[1])}</td><td class="n">${(X.total > 0 ? p[1] / X.total * 100 : 0).toFixed(1)}%</td></tr>`).join("") + `<tr class="tot"><td>${T("الإجمالي بدون ضرائب", "Total, excluding taxes")}</td><td class="n">${fmt(X.total)}</td><td class="n">100%</td></tr></tbody>`;
    { const bx = $("eg-ix"), h = ixTab(new Set(X.lines.filter(l => l.ref && l.ix).map(l => l.ix.k))); bx.hidden = !h; bx.innerHTML = h; }
    const cp = document.querySelector('#eg-form [data-egk="cpct"]'); if (cp) cp.placeholder = String(E.cpct === "" || E.cpct == null ? X.cp : "");
    const N0 = [null, ["من نوع المشروع وقدرته فقط، لميزانية أولية.", "From the type and capacity only, for an initial budget."], ["دراسة أولية ومعاينة موقع، بمدخلاتك وتعديلاتك.", "Preliminary study and site survey, with your inputs and edits."], ["تصميم أولي وكميات تقريبية، لميزانية تنفيذية.", "Preliminary design and approximate quantities, for an execution budget."], [`قرب مرحلة الطرح، ويثبت عند تأكيد ${CONF * 100}% من القيمة بأسعار لها مصدر وتاريخ.`, `Close to tender; it holds when ${CONF * 100}% of the value has rates with a source and date.`]];
    document.querySelectorAll("#egp [data-egbar]").forEach((el, j) => { el.innerHTML = `<span class="cls-l">${T("مستوى الدقة", "Accuracy level")}</span>${seg("eg-estb" + j, "data-egest", [1, 2, 3, 4].map(i => [i, P(ESTS[i])]), X.est)}<span class="cls-n">${esc(P(N0[X.est]))}${X.est === 4 ? ` ${esc(T(`المؤكد ${cfP(X)}%.`, `${cfP(X)}% confirmed.`))}` : ""} ${T("مخصص المخاطر", "Risk allowance")} <span class="num">${fmt2(X.cp)}%</span></span>`; el.classList.toggle("pre", X.est === 1); });
    { const u = $("eg-unsaved"), d = pjCur && dirty(); u.hidden = !d; if (d) u.textContent = T(`في المشروع ${pjCur.name} تعديلات غير محفوظة.`, `The project ${pjCur.name} has unsaved changes.`); }
    document.querySelectorAll("#egp [data-egbqp]").forEach(s => { s.innerHTML = [["p", T("مسعر", "Priced")], ["u", T("غير مسعر للموردين", "Unpriced, for suppliers")]].map(([v, t]) => `<option value="${v}" ${(docO().bq || "p") === v ? "selected" : ""}>${t}</option>`).join(""); });
    if (TAB === "boq") renderBoq(X); if (TAB === "doc") renderDoc(X); if (TAB === "out") renderOut(X); if (TAB === "pub") renderPub();
  }
  function renderBoq(X) {
    const ed = EDIT && X.est !== 1; $("eg-edit").textContent = ed ? T("إنهاء التعديل", "Finish editing") : T("تعديل الجدول", "Edit the bill"); $("eg-edit-n").hidden = !ed;
    $("eg-bq-n").textContent = X.est === 1 ? T("المستوى الأول لا يأخذ تعديلات الجدول. اختر مستوى أعلى للتعديل.", "Level 1 does not take edits of the bill. Choose a higher level to edit.") : ""; $("eg-edit").hidden = X.est === 1; $("eg-add").hidden = !ed;
    const cs = ed ? 6 : 5; let g = "", h = `<thead><tr><th>${T("البند", "Item")}</th><th>${T("الوحدة", "Unit")}</th><th class="n">${T("الكمية", "Quantity")}</th><th class="n">${T("سعر الوحدة (ر.س)", "Unit rate (SAR)")}</th>${ed ? `<th>${T("المصدر والتاريخ", "Source and date")}</th>` : ""}<th class="n">${T("الإجمالي (ر.س)", "Total (SAR)")}</th></tr></thead><tbody>`;
    X.lines.forEach(l => {
      if (l.g !== g) { g = l.g; h += `<tr class="grp"><td colspan="${cs - 1}">${esc(P(CAT[g]))}</td><td class="n">${fmt(X.cats.find(c => c.g === g).v)}</td></tr>`; }
      const u = l.own != null ? (X.B.R.xl || [])[l.own] : (X.B.R.rt || {})[l.id] || {}, s = srcOf(l), I = (k, v, x) => `<input class="edu-in" data-egl="${k}" data-id="${esc(l.id)}" value="${esc(v == null ? "" : v)}" ${x}>`, pct = l.u === "pct";
      h += `<tr data-gl="${esc(l.id)}" class="${l.p == null ? "gap" : ""}"><td>${ed && l.own != null ? I("n", u.n, `type="text" maxlength="120" aria-label="${T("اسم البند", "Item name")}"`) : esc(N(l))}<div class="hint">${esc(P(l.basis))}${l.ovr != null ? SEP() + T("كمية معدلة", "quantity edited") : ""}${l.k === "pct" && !l.usr ? "" : SEP() + esc(evN(l))}${s && l.ref ? `${SEP()}<a href="${esc(s[2])}" target="_blank" rel="noopener noreferrer">${esc(T(s[0], s[1]))}</a>` : ""}</div>
        ${ed && l.own != null ? `<div class="rd-src"><select data-egl="g" data-id="${l.id}" aria-label="${T("الفئة", "Category")}">${CORD.map(c => `<option value="${c}" ${c === l.g ? "selected" : ""}>${esc(P(CAT[c]))}</option>`).join("")}</select><button type="button" class="btn ghost" data-egdel="${l.own}">${T("حذف البند", "Delete item")}</button></div>` : ""}</td>
        <td>${ed && l.own != null ? I("u", u.u, `type="text" maxlength="20" aria-label="${T("الوحدة", "Unit")}"`) : esc(uN(l))}</td><td class="n">${ed ? I("q", Math.round(l.q * 100) / 100, `type="number" min="0" step="any" aria-label="${T("الكمية", "Quantity")}"`) : fmt2(l.q)}</td>
        <td class="n">${ed && !pct ? I("p", u.p, `type="number" min="0" step="any" placeholder="${l.ref ? esc(fmt2(l.p)) : ""}" aria-label="${T("سعر الوحدة", "Unit rate")}"`) : l.p != null ? fmt2(l.p) : `<span class="err">${T("بدون سعر", "No rate")}</span>`}</td>
        ${ed ? `<td>${pct ? "" : `<div class="rd-src">${I("s", u.s, `type="text" maxlength="160" placeholder="${T("المصدر", "Source")}"`)}${I("d", u.d, `type="date" aria-label="${T("تاريخ السعر", "Rate date")}"`)}</div>`}</td>` : ""}<td class="n">${l.amt != null ? fmt(l.amt) : ""}</td></tr>`;
    });
    const tl = (a, v, c) => `<tr class="${c || ""}"><td colspan="${cs - 1}">${esc(a)}</td><td class="n">${fmt(v)}</td></tr>`;
    $("eg-bq").innerHTML = h + parts(X).map(p => tl(p[0], p[1])).join("") + tl(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), X.total, "tot") + `</tbody>`;
  }
  const METH = [["خمس خطوات: تحديد نطاق المشروع، ثم الكميات والمؤشرات الفنية، ثم التكلفة المرجعية للوحدة، ثم التكاليف غير المباشرة والمخاطر، ثم مستوى الدقة والافتراضات.", "Five steps: project scope, technical quantities and indicators, reference unit costs, indirect costs and risks, then the accuracy level and assumptions."],
    ["وحدات القياس: الميجاواط لمحطات التوليد والمحطات الشمسية، والميجاواط ساعة للبطاريات، والكيلومتر للخطوط والشبكات، والعدد و م.ف.أ لمحطات التحويل والمحولات، والمتر المكعب لخزانات الوقود.", "Units: MW for power and solar plants, MWh for batteries, km for lines and networks, number and MVA for substations and transformers, and m3 for fuel tanks."],
    ["سعر محطة التوليد شامل المعدات والأعمال المدنية ونظام الوقود والنقل والتركيب والتشغيل. سعر المحطة الشمسية مقسوم إلى معدات وأعمال وهندسة بنسب IRENA المنشورة.", "The power plant rate covers equipment, civil works, fuel system, transport, erection and commissioning. The solar plant rate is split into equipment, works and engineering by the published IRENA shares."],
    ["محطة الديزل نوعان. مولدات في حاويات: سعر المولدات في السوق مع الشحن، والملحقات والتركيب من دراسة ESMAP. ومحطة دائمة بمبنى ومعالجة وقود وخزانات: من عقود منشورة في حضرموت وعقد مماثل في السلفادور. ومحطة المازوت وسيط ثمانية مشاريع منشورة في أفريقيا وآسيا.", "There are two diesel plants. Containerised sets: market prices with freight, with the balance of plant from the ESMAP study. A permanent plant with a building, fuel treatment and tanks: published contracts in Hadramout and a similar contract in El Salvador. The heavy fuel oil plant is the median of eight published projects in Africa and Asia."],
    ["أسعار الخطوط من مشاريع ممولة من البنك الدولي في الدول النامية بالرقم القياسي TP02، ومن ترسية خط 230 ك.ف بين إثيوبيا وجيبوتي. ومحطات التحويل والخلايا معزولة بالهواء، من مكونات الخطة الكينية ومن مؤشرات ACER ودليل MISO، ومحطة 33/11 من ترسية ست محطات في 2026. وأسعار التوزيع من شرق أفريقيا وعقد وحدات عماني.", "Line rates come from World Bank financed projects in developing countries, updated by the TP02 index, and from the 230 kV Ethiopia to Djibouti award. Substations and bays are air insulated, from the component costs of the Kenyan plan, the ACER indicators and the MISO guide, and the 33/11 kV substation from the award of six substations in 2026. Distribution rates come from East Africa and an Omani unit rate contract."],
    ["كل سعر له مؤشر رسمي شهري يتحرك معه: محركات الاحتراق والتوربينات والمحولات ولوحات الربط والأسلاك والخزانات المعدنية من مكتب إحصاءات العمل الأمريكي، والأعمال المدنية من INSEE.", "Each rate moves with an official monthly index: engines, turbines, transformers, switchgear, wire and metal tanks from the US Bureau of Labor Statistics, and civil works from INSEE."],
    ["التأهيل نسبة من سعر أصل جديد بنفس الحجم، وتحدد النسبة من فحص حالة الأصل.", "Rehabilitation is a share of the price of a new asset of the same size, set from the condition survey."],
    ["لكل بند سعر أدنى ومتوسط وأعلى ومصدر بجانبه. السعر المأخوذ مباشرة من مصدره سعر معلن، والمحسوب من مصدره أو من أكثر من مصدر تقدير، ويؤكد بعروض أسعار قبل الاعتماد.", "Each item has a low, medium and high rate with its source beside it. A rate taken directly from its source is a published price; one calculated from its sources is an estimate, to be confirmed with quotations before approval."],
    ["معامل الموقع يطبق على كل البنود، ثم تصعيد سنوي حتى سنة التنفيذ. الدراسات والإشراف نسب تخطيطية، ومخصص المخاطر يقل مع ارتفاع مستوى الدقة، وكلها قابلة للتعديل.", "The location factor applies to all items, followed by yearly escalation to the execution year. Studies and supervision are planning shares, and the risk allowance falls as the accuracy level rises. All can be edited."],
    [`المستوى الأول بدقة ±30 إلى 50%، والثاني ±20 إلى 30%، والثالث ±10 إلى 20%، والرابع ±5 إلى 10%. المستوى الرابع يثبت عند تأكيد ${CONF * 100}% من القيمة بأسعار مدخلة لها مصدر وتاريخ.`, `Level 1 has an accuracy of ±30 to 50%, level 2 ±20 to 30%, level 3 ±10 to 20% and level 4 ±5 to 10%. Level 4 holds when ${CONF * 100}% of the value has entered rates with a source and date.`]];
  function renderOut(X) {
    const R = D();
    $("eg-meth").innerHTML = `<h2>${T("طريقة الحساب", "How the price is calculated")}</h2><ol>${METH.map(m => `<li>${esc(P(m))}</li>`).join("")}</ol>`;
    $("eg-src").innerHTML = `<h2>${T("المصادر", "Sources")}</h2><ol>${(R.src || []).map(s => `<li><a href="${esc(s[2])}" target="_blank" rel="noopener noreferrer">${esc(T(s[0], s[1]))}</a>${s[3] ? SEP() + esc(s[3]) : ""}</li>`).join("")}</ol>`;
  }

  // published programmes: their published size opens in the calculator; the app figure is shown only where there is a published value to compare with
  function renderPub() {
    const R = D(), px = PX(), all = (R.cmp || []).map((c, i) => ({ c, i })), row = ({ c, i }) => { const x = c.v ? price(Object.assign(fresh(), c.e), R, px) : null, t = TYK[c.e.type];
      return `<tr><td><b>${esc(T(c.ar, c.en))}</b><div class="hint">${esc(P(c.n))}</div><div class="hint"><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer"><bdi>${esc(P(c.src))}</bdi></a>${c.y ? `${SEP()}<bdi>${esc(c.y)}</bdi>` : ""}</div></td><td>${esc(N(t))}</td><td class="n">${c.v ? fmt(c.v * USD) : T("لم تنشر", "Not published")}</td><td class="n">${c.v ? fmt(c.sub ? x.sub : x.total) : ""}</td><td><button type="button" class="btn ghost" data-egload="${i}">${T("افتح في الحاسبة", "Open in the calculator")}</button></td></tr>`; };
    const tb = (h, a) => a.length ? `<div class="card"><h2>${h}</h2><div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("المشروع ومواصفاته المنشورة", "Project and its published specification")}</th><th>${T("النوع", "Type")}</th><th class="n">${T("القيمة المنشورة (ر.س)", "Published value (SAR)")}</th><th class="n">${T("حساب التطبيق (ر.س)", "App (SAR)")}</th><th></th></tr></thead><tbody>${a.map(row).join("")}</tbody></table></div></div>` : "";
    $("eg-pub").innerHTML = tb(T("مشاريع البرنامج السعودي لتنمية وإعمار اليمن المنشورة", "Published projects of the Saudi Development and Reconstruction Program for Yemen"), all.filter(z => !z.c.o)) + tb(T("مشاريع منشورة لجهات أخرى في اليمن", "Published projects of other organisations in Yemen"), all.filter(z => z.c.o)) +
      `<p class="hint">${T("المواصفات والقيم من المصادر المذكورة. حساب التطبيق تقدير بأسعار سنة الأساس وليس قيمة العقد، والقيم المنشورة بأسعار سنتها، وما لم ينشر من المواصفات أخذ القيمة المعتادة في التطبيق.", "Specifications and values are from the sources shown. The app figure is an estimate at base-year prices, not a contract value; published values are at the prices of their year, and any specification not published takes the usual value of the app.")}</p>`;
  }

  // ---------------------------------------------------------------- Excel, quotation and basis of estimate
  const docO = () => { if (!E.doc || typeof E.doc !== "object") E.doc = {}; return E.doc; };
  const say = (t, ms) => ["eg-xst", "eg-doc-st"].forEach(id => { const el = $(id); if (el) { el.textContent = t; if (ms) setTimeout(() => { el.textContent = ""; }, ms); } });
  const fileName = t => String(t).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120), today = () => new Date().toISOString().slice(0, 10);
  function exportXlsx() {
    const h = H(), X = last || PR(E), blank = docO().bq === "u", ti = blank ? T("جدول كميات مشروع الطاقة غير مسعر", "Unpriced energy project bill of quantities") : T("تقدير تكلفة مشروع الطاقة", "Energy project cost estimate"), s1 = h.sheetBuilder(T("جدول الكميات", "Bill of quantities"), [7, 60, 14, 14, 17, 19]), B = b => b ? "lbl_tot" : "lbl";
    try {
      s1.full(ti, "title", 28); s1.full([E.name].concat(desc(X)).filter(Boolean).join(SEP()), "subtitle", 24); s1.kv(T("التاريخ", "Date"), today(), "lbl_b", "txt");
      if (blank) s1.full(T("يدون المقدم سعر الوحدة بالريال السعودي بدون ضرائب، شاملا التوريد والتنفيذ والتكاليف غير المباشرة والأرباح.", "The bidder enters the unit rate in SAR excluding taxes, covering supply, execution, indirect costs and profit."), "note", 32);
      s1.freeze = s1.add([T("م", "No."), T("البند", "Item"), T("الوحدة", "Unit"), T("الكمية", "Quantity"), T("سعر الوحدة (ر.س)", "Unit rate (SAR)"), T("الإجمالي (ر.س)", "Total (SAR)")].map(t => [t, "hdr"]), 28);
      let n = 0; const tots = [], ls = blank ? X.lines.filter(l => l.u !== "pct") : X.lines, eq = []; let pc = [];
      CORD.forEach(g => { const a = ls.filter(l => l.g === g); if (!a.length) return; s1.full(P(CAT[g]), "section", 22); const f0 = s1.rows.length + 1;
        a.forEach(l => { const r = s1.rows.length + 1, q = Math.round(l.q * 100) / 100; if (l.fl.includes("e")) eq.push(`F${r}`); const c = blank ? null : l.p; s1.add([[++n, "int"], [N(l), "lbl"], [uN(l), "txt_c"], [q, "num2"], [c, "num2"], [blank || c != null ? { f: `ROUND(D${r}*E${r},2)`, v: blank ? 0 : l.amt } : null, "num"]]); if (!blank && l.u === "pct" && !l.usr) pc.push([r, l.p]); });
        const r = s1.rows.length + 1; s1.add([[null, "lbl_b"], [`${T("إجمالي", "Total")} ${P(CAT[g])}`, "lbl_b"], [null, "lbl_b"], [null, "num_b"], [null, "num_b"], [{ f: `SUM(F${f0}:F${r - 1})`, v: blank ? 0 : a.reduce((s, l) => s + (l.amt || 0), 0) }, "num_b"]]); tots.push(`F${r}`); });
      pc.forEach(([r, p]) => { if (eq.length) setCell(s1, r, { f: `ROUND((${eq.join("+")})/100,2)`, v: p }); });
      const line = (t, f, v, b) => s1.add([[null, B(b)], [t, B(b)], [null, B(b)], [null, b ? "num_tot" : "num"], [null, b ? "num_tot" : "num"], [{ f, v: Math.round(v * 100) / 100 }, b ? "num_tot" : "num"]], b ? 22 : undefined), sm = tots.join("+") || "0";
      if (blank) line(T("إجمالي العرض بدون ضرائب", "Bid total, excluding taxes"), sm, 0, 1);
      else { const a = line(T("تكلفة الأعمال والمعدات", "Works and equipment"), sm, X.sub), b = line(`${T("الدراسات والتصميم", "Studies and design")} ${fmt2(X.B.c.st)}%`, `F${a}*${X.B.c.st}/100`, X.st), c = line(`${T("الإشراف الهندسي", "Engineering supervision")} ${fmt2(X.B.c.sv)}%`, `F${a}*${X.B.c.sv}/100`, X.sv), d = line(`${T("مخصص المخاطر", "Risk allowance")} ${fmt2(X.cp)}%`, `(F${a}+F${b}+F${c})*${X.cp}/100`, X.cont);
        line(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), `F${a}+F${b}+F${c}+F${d}`, X.total, 1); s1.full($("eg-range").textContent, "note", 26); }
      const sheets = [s1];
      if (!blank) { const s2 = h.sheetBuilder(T("أساس الكميات والأسعار", "Basis of quantities and rates"), [7, 56, 48, 40, 44]); s2.full(T("أساس الكميات والأسعار", "Basis of quantities and rates"), "title", 26);
        s2.add([T("م", "No."), T("البند", "Item"), T("أساس الكمية", "Quantity basis"), T("أساس السعر", "Rate basis"), T("المصدر والتاريخ", "Source and date")].map(t => [t, "hdr"]), 24);
        X.lines.forEach((l, i) => { const s = srcOf(l); s2.add([[i + 1, "int"], [N(l), "lbl"], [P(l.basis) + (l.ovr != null ? SEP() + T("كمية معدلة", "quantity edited") + (l.ovr ? ": " + l.ovr : "") : ""), "txt"], [evN(l), "txt"], [l.usr ? [l.s, l.d].filter(Boolean).join(SEP()) : s ? T(s[0], s[1]) + (s[3] ? SEP() + s[3] : "") : "", "txt"]]); });
        s2.full(T("طريقة الحساب", "How the price is calculated"), "section", 22); METH.forEach((m, i) => s2.full(`${i + 1}. ${P(m)}`, "note", 34)); sheets.push(s2); }
      const rep = (window.__trReport || (x => x))({ filename: `${ti} - ${fileName(E.name || N(X.B.t))} - ${today()}.xlsx`, title: ti, sheets });
      h.saveBlob(h.XL.build(rep), rep.filename); say(T("تم حفظ ملف Excel", "Excel file saved"), 4000);
    } catch (e) { console.error("energy export failed", e); say(T("تعذر إنشاء الملف", "Could not create the file"), 4000); }
  }
  // the rate cell of a share line, written once every equipment row is known
  function setCell(s, r, v) { const c = s.rows[r - 1] && s.rows[r - 1].c; if (c && c[4]) c[4] = [v, c[4][1]]; }
  const DF = [["name", "اسم المشروع", "Project name", "text", 120], ["ref", "رقم المرجع", "Reference number", "text", 60], ["by", "اسم المعد", "Prepared by", "text", 120], ["valid", "صلاحية التقدير بالأيام (اختياري)", "Estimate validity in days (optional)", "number", 365], ["gov", "الموقع", "Location", "text", 120]];
  const docRef = X => docO().ref || ("EW-" + today().replace(/-/g, "") + "-" + String(Math.round(X.total) % 9973).padStart(4, "0")), locN = () => { const l = PX().locs[+E.loc || 0]; return l ? tr(l.name) : ""; };
  function renderDoc(X) {
    const act = document.activeElement, o = docO(), f = $("eg-doc-f");
    if (!f.children.length || f.dataset.en !== String(EN())) { f.dataset.en = String(EN()); f.innerHTML = DF.map(([k, ar, en, ty, mx]) => `<label class="field"><span>${esc(T(ar, en))}</span><input type="${ty}" data-ego="${k}" ${ty === "number" ? `min="1" max="${mx}" step="1"` : `maxlength="${mx}" autocomplete="off"`}></label>`).join(""); }
    DF.forEach(([k]) => { const el = f.querySelector(`[data-ego="${k}"]`); if (el && el !== act) el.value = (k === "name" ? E.name : o[k]) || ""; }); f.querySelector('[data-ego="ref"]').placeholder = docRef(X);
    $("eg-q-wrap").innerHTML = quoteHtml(X);
  }
  function quoteHtml(X) {
    const o = docO(), B = H().A().brand || {}, en = EN(), dt = new Intl.DateTimeFormat(en ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).format(new Date()), row = (a, b) => `<div><span>${esc(a)}</span><b>${b}</b></div>`;
    const tb = (hd, rs, ft) => `<table class="q-table"><thead><tr><th class="c">${T("م", "No.")}</th>${hd.map((x, i) => `<th${i ? ' class="n"' : ""}>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rs.map((r, i) => `<tr><td class="c">${i + 1}</td>${r.map((x, j) => `<td${j ? ' class="n"' : ""}>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody><tfoot><tr><td></td>${ft.map((x, j) => `<td${j ? ' class="n"' : ""}>${esc(x)}</td>`).join("")}</tr></tfoot></table>`;
    const basis = [T("السعر تقديري للتخطيط والميزانية وليس عرضا ملزما، والسعر النهائي يحدد وقت الطرح.", "The price is an estimate for planning and budgeting, not a binding offer. The final price is set at tender."),
      T(`الأسعار بالريال السعودي بدون ضرائب، لسنة التنفيذ ${X.W.yr} ومعدلة بمعامل الموقع.`, `Prices are in SAR excluding taxes, for execution in ${X.W.yr} and adjusted by the location factor.`),
      T("الأسعار المرجعية تؤكد بعروض أسعار قبل الاعتماد.", "Reference rates are to be confirmed with quotations before approval."), T("أي شيء غير مكتوب في جدول الكميات غير محسوب.", "Anything not listed in the bill of quantities is not included.")].concat(X.warn.map(w => P(w) + "."));
    return `<article class="q-sheet" id="eg-q-sheet" dir="${en ? "ltr" : "rtl"}" lang="${en ? "en" : "ar"}" data-no-tr><header class="q-hero"><img class="q-m m1" src="brand/m-oct-w.png" alt=""><img class="q-m m2" src="brand/m-flower-w.png" alt=""><img class="q-m m3" src="brand/m-dflower-w.png" alt="">
    <div class="q-hero-top"><img class="q-logo" src="brand/logo-w.png" alt="${T("البرنامج السعودي لتنمية وإعمار اليمن", "Saudi Development and Reconstruction Program for Yemen")}">${B.logo ? `<img class="q-logo2" src="${esc(B.logo)}" alt="${esc(B.org || "")}">` : ""}${B.org || B.unit ? `<div class="q-orgx">${B.org ? `<b>${esc(B.org)}</b>` : ""}${B.unit ? `<span>${esc(B.unit)}</span>` : ""}</div>` : ""}</div>
    <h1>${T("عرض سعر استرشادي", "Indicative quotation")}</h1><div class="q-dia" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p>${T("القيمة التقديرية للمشروع بدون ضرائب", "Estimated project value, excluding taxes")}</p></header>
    <div class="q-meta">${row(T("رقم المرجع", "Reference number"), `<span class="num">${esc(docRef(X))}</span>`)}${row(T("التاريخ", "Date"), esc(dt))}${o.valid ? row(T("صلاحية التقدير", "Estimate validity"), `${esc(o.valid)} ${T("يوما", "days")}`) : ""}</div>
    <section class="q-sec"><h2>${T("بيانات المشروع", "Project details")}</h2><div class="q-grid">${row(T("اسم المشروع", "Project name"), E.name ? esc(E.name) : `<i>${T("يكتب اسم المشروع", "Enter the project name")}</i>`)}${row(T("نوع المشروع", "Project type"), esc(N(X.B.t)))}${mdl() ? row(T("نموذج المشروع", "Project model"), esc(mdl())) : ""}${X.B.t.f.filter(f => !f.o && (f.c || X.B.v[f.k] > 0)).map(f => row(N(f), f.c ? esc(T(...f.c.find(c => c[0] === X.B.v[f.k]).slice(1))) : `<span class="num">${fmt2(X.B.v[f.k])}</span>`)).join("")}
      ${row(T("مدة التنفيذ", "Duration"), `<span class="num">${fmt2(X.B.c.mo)}</span> ${T("شهر", "months")}`)}${row(T("الموقع", "Location"), esc([o.gov || plN(), locN()].filter(Boolean).join(SEP()) || T("اليمن", "Yemen")))}${row(T("مستوى التسعير", "Price level"), esc(lvN()[+E.lv] || ""))}${row(T("مستوى الدقة", "Accuracy level"), esc(T(estAr(X), estEn(X))))}</div></section>
    <section class="q-total"><div><span>${T("القيمة التقديرية الإجمالية", "Total estimated value")}</span><strong><span class="num">${fmt(X.total)}</span> <small>${T("ريال سعودي", "SAR")}</small></strong></div><ul><li>${T("ما يعادل", "Equivalent to")} <span class="num">${fmt(X.total / USD)}</span> ${T("دولار أمريكي", "USD")}</li>${X.ben > 0 ? `<li>${esc($("eg-benl").textContent)} <span class="num">${fmt(X.perBen)}</span> ${T("ر.س", "SAR")}</li>` : ""}<li>${esc($("eg-range").textContent)}</li></ul></section>
    <section class="q-sec"><h2>${T("ملخص القيمة التقديرية", "Summary of the estimated value")}</h2>${tb([T("البيان", "Description"), T("القيمة (ر.س)", "Value (SAR)")], parts(X).map(p => [p[0], fmt(p[1])]), [T("الإجمالي بدون ضرائب", "Total, excluding taxes"), fmt(X.total)])}</section>
    <section class="q-sec"><h2>${T("تفصيل التكلفة حسب مكونات المشروع", "Cost by project component")}</h2>${tb([T("الفئة", "Category"), T("عدد البنود", "Items"), T("القيمة (ر.س)", "Value (SAR)"), T("النسبة", "Share")], X.cats.map(c => [P(CAT[c.g]), String(c.n), fmt(c.v), (X.sub > 0 ? c.v / X.sub * 100 : 0).toFixed(1) + "%"]), [T("تكلفة الأعمال والمعدات", "Works and equipment"), String(X.lines.length), fmt(X.sub), "100%"])}</section>
    <section class="q-sec"><h2>${T("ملاحظات على السعر", "Notes on the price")}</h2><ol class="q-basis">${basis.map(b => `<li>${esc(b)}</li>`).join("")}</ol></section>
    <footer class="q-sign"><div><span>${T("إعداد", "Prepared by")}</span><b>${o.by ? esc(o.by) : ""}</b><i></i></div><div><span>${T("مراجعة", "Reviewed by")}</span><b></b><i></i></div><div><span>${T("اعتماد", "Approved by")}</span><b></b><i></i></div></footer>
    <footer class="q-foot"><div class="q-icons" aria-hidden="true"><img src="brand/f-arch.png" alt=""><i></i><img src="brand/f-star.png" alt=""><i></i><img src="brand/f-najdi.png" alt=""><i></i><img src="brand/f-sadu.png" alt=""><i></i><img src="brand/f-grid.png" alt=""></div><div class="q-org"><span lang="ar" dir="rtl">البرنامج السعودي لتنمية وإعمار اليمن</span><span lang="en" dir="ltr">The Saudi Development and Reconstruction Program for Yemen</span></div></footer></article>`;
  }
  function printQuote() {
    const s = document.createElement("style"); s.textContent = "@page{size:A4 portrait;margin:11mm 12mm}@page:first{margin-top:5mm}"; document.head.appendChild(s); document.body.classList.add("print-gquote");
    const done = () => { document.body.classList.remove("print-gquote"); s.remove(); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); setTimeout(done, 60000);
  }
  // basis of estimate in Word, in Arabic as in the other sectors
  function boeDoc(btn) {
    btn.disabled = true;
    try {
      const X = last || PR(E), d = H().DX, b = [], R = D(), pc = v => `${(X.sub > 0 ? v / X.sub * 100 : 0).toFixed(1)}%`, title = E.name || X.B.t.ar, loc = PX().locs[+E.loc || 0] || {}, val = f => f.c ? f.c.find(c => c[0] === X.B.v[f.k])[1] : fmt2(X.B.v[f.k]);
      const kn = l => l.p == null ? "بدون سعر" : l.usr ? (l.ok ? "سعر مدخل بمصدره" : "سعر مدخل بدون مصدر أو تاريخ") : l.k === "pub" ? "سعر معلن" : "تقدير", by = {};
      X.lines.forEach(l => { const q = by[kn(l)] = by[kn(l)] || [0, 0]; q[0]++; q[1] += l.amt || 0; });
      b.push(d.band("أساس التقدير (Basis of Estimate)", title)); b.push(d.facts([["نوع المشروع", [X.B.t.ar, tpl(E, X.B.t)[0]].filter(Boolean).join("، ")], ["مدة التنفيذ", `${fmt2(X.B.c.mo)} شهر`], ["الموقع", [docO().gov || (GOV.find(z => z[0] === E.pl) || [])[1], loc.name || "اليمن"].filter(Boolean).join("، ")], ["مستوى التسعير", ["أدنى", "متوسط", "أعلى"][+E.lv] || ""], ["مستوى الدقة", `${estAr(X)}، ±${X.acc[0]} إلى ${X.acc[1]}%`], ["رقم المرجع", docRef(X)], ["التاريخ", today()]]));
      b.push(d.h2("1. ملخص التقدير")); b.push(d.table(["البيان", "القيمة (ر.س)"], [["تكلفة الأعمال والمعدات", X.sub], [`الدراسات والتصميم ${fmt2(X.B.c.st)}%`, X.st], [`الإشراف الهندسي ${fmt2(X.B.c.sv)}%`, X.sv], [`مخصص المخاطر ${fmt2(X.cp)}%`, X.cont], ["الإجمالي بدون ضرائب", X.total]].map(r => [r[0], fmt(r[1])]), [6638, 3000], [1]));
      b.push(d.p(`نطاق السعر المتوقع من مستوى الأسعار الأدنى إلى الأعلى: من ${fmt(X.rng[0])} إلى ${fmt(X.rng[2])} ر.س.`)); b.push(d.table(["مكون المشروع", "عدد البنود", "القيمة (ر.س)", "النسبة"], X.cats.map(c => [CAT[c.g][0], fmt(c.n), fmt(c.v), pc(c.v)]), [4438, 1400, 2200, 1600], [1, 2, 3]));
      b.push(d.h2("2. مدخلات المشروع")); b.push(d.table(["المدخل", "القيمة"], X.B.t.f.map(f => [f.ar, val(f)]).concat(X.ti.map(a => ["مؤشر فني", a[0]])), [6638, 3000], [1]));
      b.push(d.h2("3. جدول الكميات وأساسها")); b.push(d.table(["البند", "الوحدة", "الكمية", "سعر الوحدة (ر.س)", "الإجمالي (ر.س)", "أساس الكمية"], X.lines.map(l => [l.ar, l.ut || UNIT[l.u][0], fmt2(l.q), l.p != null ? fmt2(l.p) : "بدون سعر", l.amt != null ? fmt(l.amt) : "", l.basis[0] + (l.ovr != null ? "، كمية معدلة" + (l.ovr ? ": " + l.ovr : "") : "")]), [2938, 1000, 1100, 1300, 1400, 1900], [2, 3, 4]));
      b.push(d.h2("4. من أين جاءت الأسعار")); b.push(d.table(["أساس السعر", "عدد البنود", "القيمة (ر.س)", "النسبة"], Object.keys(by).map(k => [k, fmt(by[k][0]), fmt(by[k][1]), pc(by[k][1])]), [4438, 1400, 2200, 1600], [1, 2, 3]));
      { const a = ixAll(); if (a.length) { b.push(d.p("المؤشرات المرتبطة بالأسعار", { b: 1 })); b.push(d.table(["المؤشر", "يحرك", "عند وضع السعر", "آخر نشرة"], a.map(r => [`${r.o.ar}، ${r.o.by[0]}`, IXU[r.k][0], `${r.b.v} (${r.b.m})`, `${r.o.now.v} (${r.o.now.m})`]), [3838, 2600, 1600, 1600], [2, 3])); } }
      b.push(d.h2("5. طريقة الحساب")); METH.forEach(m => b.push(d.li(m[0])));
      b.push(d.h2("6. الافتراضات والاستثناءات")); X.warn.forEach(w => b.push(d.li(w[0]))); b.push(d.p("لا يشمل التقدير الضرائب والرسوم الجمركية وتكاليف التمويل، وأي شيء غير مكتوب في جدول الكميات غير محسوب.", { b: 1 }));
      b.push(d.h2("7. المراجع")); const us = new Set(X.lines.filter(l => l.ref && srcOf(l)).map(l => l.src)); [].concat((R.src || []).filter((s, i) => us.has(i)).map(s => `${s[0]}${s[3] ? "، " + s[3] : ""}: ${s[2]}`)).forEach(x => b.push(d.li(x)));
      H().saveBlob(d.build(b.join(""), "أساس التقدير", `أساس التقدير، ${title}، ${docRef(X)}`), `أساس التقدير ${fileName(title)}.docx`); say(T("تم حفظ مستند أساس التقدير", "Basis of estimate saved"), 5000);
    } catch (e) { console.error("energy basis of estimate failed", e); say(T("تعذر إعداد مستند أساس التقدير", "Could not prepare the basis of estimate"), 5000); }
    finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------------- my projects, saved in the account like the other sectors
  const pjSay = (m, err) => { const s = $("eg-prj-st"); s.textContent = m || ""; s.classList.toggle("err", !!err); }, pjErr = e => (window.__trText || (x => x))(H().prjErr ? H().prjErr(e) : "تعذر تنفيذ العملية.");
  async function pjCall(fn, a) { if (!window.__rpc) throw Object.assign(new Error("no session"), { code: "no_session" }); if (navigator.onLine === false) throw Object.assign(new Error("offline"), { code: "offline" }); return window.__rpc(fn, a); }
  function pjSnap() {
    const X = PR(E), n = $("eg-prj-note").value, note = H().prjNote ? H().prjNote(n) : n.trim().slice(0, 500), g = X.gap;
    const s = { v: 1, sector: "energy", type: X.B.t.ar + (g ? "، التسعير غير مكتمل" : ""), typeEn: X.B.t.en + (g ? ", pricing incomplete" : ""), unit: X.B.t.ben[0], units: X.ben, area: 0, scope: X.B.t.id, cls: X.eff, gap: g, total: Math.round(X.total) }; if (note) s.note = note; return s;
  }
  async function pjLoad() {
    try { const r = await pjCall("list_my_projects"); PJ = Array.isArray(r) ? r.filter(p => p.sector === "energy") : []; pjLoaded = true; $("eg-prj-off").hidden = true; } catch (e) { PJ = []; pjLoaded = false; const o = $("eg-prj-off"); o.hidden = false; o.textContent = pjErr(e); }
    if (pjCur && pjLoaded && !PJ.some(p => Number(p.id) === pjCur.id)) { pjCur = null; save(); render(); } pjDraw();
  }
  function pjDraw() {
    const df = new Intl.DateTimeFormat(EN() ? "en-GB" : "ar-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" }), day = v => { try { return df.format(new Date(v)); } catch (e) { return ""; } };
    $("eg-prj-rows").innerHTML = PJ.length ? PJ.map(p => { const id = Number(p.id); return `<tr class="${pjCur && pjCur.id === id ? "open" : ""}"><td><span data-no-tr>${esc(p.name || "")}</span>${p.note ? `<span class="pnote" data-no-tr>${esc(p.note)}</span>` : ""}</td><td data-no-tr>${esc(T(p.type, p.typeEn || p.type))}</td><td class="n">${fmt(p.total)}</td><td>${esc(day(p.updated_at))}</td>
      <td><div class="acts"><button type="button" class="btn" data-gpj="open" data-id="${id}">${T("فتح", "Open")}</button><button type="button" class="btn ghost" data-gpj="ren" data-id="${id}">${T("إعادة تسمية", "Rename")}</button><button type="button" class="btn ghost" data-gpj="del" data-id="${id}">${T("حذف", "Delete")}</button></div></td></tr>`; }).join("") : `<tr><td colspan="5" class="hint">${pjLoaded ? T("لا توجد مشاريع محفوظة بعد. احفظ التقدير الحالي من الأعلى.", "No saved projects yet. Save the current estimate above.") : ""}</td></tr>`;
    $("eg-prj-upd").hidden = !pjCur; $("eg-prj-cur").textContent = pjCur ? T("المشروع المفتوح: ", "Open project: ") + pjCur.name : "";
  }
  const nameOk = n => n && n.length <= 120 ? n : (pjSay(T("اكتب اسما للمشروع لا يزيد على 120 حرفا.", "Enter a project name of up to 120 characters."), true), "");
  async function pjRun(f) { if (pjBusy) return; pjBusy = true; try { await f(); } catch (e) { pjSay(/bad_inputs/.test(e && e.message) ? T("تعذر فتح المشروع لأن بياناته لا تتوافق مع هذا الإصدار.", "The project could not be opened because its data does not match this version.") : pjErr(e), true); } pjBusy = false; }
  const pjSave = asNew => { if (!asNew && !pjCur) return; const name = nameOk($("eg-prj-name").value.trim()); if (!name) return; pjSay(T("جار الحفظ…", "Saving…"));
    return pjRun(async () => { const at = JSON.stringify(E), old = !asNew ? JSON.parse(pjCur.s) : null, r = await pjCall("save_my_project", { p_id: asNew ? null : pjCur.id, p_name: name, p_inputs: JSON.parse(at), p_totals: pjSnap(), p_changes: old && H().prjDiff ? H().prjDiff(old, E) : null });
      pjCur = { id: Number(r && r.id), name, s: at }; save(); render(); pjSay(asNew ? T("تم حفظ المشروع.", "Project saved.") : T("تم حفظ التعديلات على المشروع.", "Changes saved to the project.")); await pjLoad(); }); };
  function pjAct(act, id) {
    const p = PJ.find(x => Number(x.id) === id); if (!p) return;
    if (act === "open") { if (dirty() && !confirm(T("فتح المشروع يستبدل المدخلات الحالية، وفيها تعديلات غير محفوظة. هل تريد المتابعة؟", "Opening the project replaces the current inputs, which have unsaved changes. Continue?") + "\n\n" + p.name)) return;
      return pjRun(async () => { const r = await pjCall("get_my_project", { p_id: id }); if (!good(r && r.inputs)) throw new Error("bad_inputs"); E = Object.assign(fresh(), r.inputs); pjCur = { id, name: r.name, s: JSON.stringify(E) }; $("eg-prj-name").value = r.name; $("eg-prj-note").value = r.totals && typeof r.totals.note === "string" ? r.totals.note : ""; save(); renderForm(); pjSay(""); tab("calc"); }); }
    if (act === "ren") { const v = prompt(T("الاسم الجديد للمشروع:", "New project name:"), p.name); if (v == null) return; const name = nameOk(v.trim()); if (!name) return; return pjRun(async () => { await pjCall("rename_my_project", { p_id: id, p_name: name }); if (pjCur && pjCur.id === id) { pjCur.name = name; $("eg-prj-name").value = name; save(); render(); } pjSay(T("تمت إعادة التسمية.", "Renamed.")); await pjLoad(); }); }
    if (act === "del" && confirm(T("حذف هذا المشروع نهائيا؟ لا يمكن التراجع عن الحذف.", "Delete this project permanently? This cannot be undone.") + "\n\n" + p.name)) return pjRun(async () => { await pjCall("delete_my_project", { p_id: id }); if (pjCur && pjCur.id === id) { pjCur = null; save(); render(); } pjSay(T("تم حذف المشروع.", "Project deleted.")); await pjLoad(); });
  }

  // ---------------------------------------------------------------- events
  function changed(form) { save(); if (form) renderForm(); render(); }
  // a cell of the bill changed: the table is drawn after the focus has moved, back to the same cell
  function cellChanged() {
    save(); setTimeout(() => { const a = document.activeElement, k = a && a.dataset && a.dataset.egl, id = k && a.dataset.id, typed = k && a.matches("input") && a.value !== a.defaultValue, v = k ? a.value : ""; render();
      const n = k && [...document.querySelectorAll("#eg-bq [data-egl]")].find(x => x.dataset.egl === k && x.dataset.id === id); if (!n) return; n.focus({ preventScroll: true }); if (typed) { n.value = ""; n.value = v; } }, 0);
  }
  function bind() {
    const root = $("egp");
    root.addEventListener("change", e => {
      const t = e.target, d = t.dataset, nv = () => t.value === "" ? "" : Math.max(0, num(t.value));
      if (d.egest) { E.est = +t.value; return changed(true); } if (d.eglv) { E.lv = +t.value; return changed(); }
      if (d.egsc) { E.X = E.X || {}; if (t.checked) delete E.X[d.egsc]; else E.X[d.egsc] = 1; return changed(true); }
      if (t.hasAttribute("data-egtp")) { const f = document.activeElement; if (f && f !== t && f.blur) f.blur(); E.P = E.P || {}; E.P[E.type] = +t.value; if (E.V) delete E.V[E.type]; E.mo = ""; return changed(true); }
      if (d.egf) { const f = cur().f.find(x => x.k === d.egf); E.V = E.V || {}; const V = E.V[E.type] = E.V[E.type] || {}; if (t.value === "") delete V[d.egf]; else V[d.egf] = f && f.c ? t.value : nv(); return changed(); }
      if (d.egk) { const k = d.egk; if (k === "type") { if (!TYK[t.value]) return; E.type = t.value; ["mo"].forEach(z => { E[z] = ""; }); return changed(true); } if (k === "pl") { const g = GOV.find(z => z[0] === t.value); if (!g) return; E.pl = g[0]; E.loc = govLoc(g, PX().locs); return changed(true); } E[k] = k === "loc" ? +t.value : nv(); return changed(); }
      if (d.ego) { const v = t.type === "number" ? (t.value === "" ? "" : Math.min(365, Math.max(1, Math.round(+t.value) || 1))) : t.value.trim().slice(0, 200); if (d.ego === "name") E.name = v; else if (v === "") delete docO()[d.ego]; else docO()[d.ego] = v; return changed(); }
      if (t.hasAttribute("data-egbqp")) { if (t.value === "u") docO().bq = "u"; else delete docO().bq; return changed(); }
      if (d.egl) { const l = last && last.lines.find(x => x.id === d.id); if (!l) return; const R = rec(), k = d.egl;
        if (l.own != null) { const x = (R.xl || [])[l.own]; if (!x) return; x[k] = k === "q" || k === "p" ? nv() : t.value.slice(0, 160); return cellChanged(); }
        if (k === "q") { R.qo = R.qo || {}; const v = nv(); if (v === "" || Math.abs(v - l.q0) < 1e-6) delete R.qo[l.id]; else { const why = window.prompt(T("سبب تعديل الكمية", "Reason for the quantity change"), (R.qo[l.id] || {}).r || ""); R.qo[l.id] = { q: v, r: (why || "").slice(0, 160) }; } return cellChanged(); }
        R.rt = R.rt || {}; const x = R.rt[l.id] = R.rt[l.id] || {}; x[k] = k === "p" ? nv() : t.value.slice(0, 160); if ((x.p === "" || x.p == null) && !x.s && !x.d) delete R.rt[l.id]; return cellChanged(); }
    });
    root.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (b.hasAttribute("data-eg-back")) { close(); window.__hubShow && window.__hubShow(); return; } if (b.hasAttribute("data-eg-out")) { $("btn-logout").click(); return; }
      if (d.gtab) return tab(d.gtab); if (b.hasAttribute("data-eg-x")) return exportXlsx(); if (d.gout) return d.gout === "quote" ? printQuote() : d.gout === "boe" ? boeDoc(b) : exportXlsx();
      if (b.id === "eg-edit") { EDIT = !EDIT; return render(); } if (b.id === "eg-add") { const R = rec(); R.xl = Array.isArray(R.xl) ? R.xl : []; if (R.xl.length < 60) R.xl.push({ n: T("بند جديد", "New item"), g: "op", u: "", q: 1, p: "", s: "", d: "" }); return changed(); }
      if (d.egload != null) { const c = (D().cmp || [])[+d.egload]; if (!c || (dirty() && !confirm(T("فتح المشروع المنشور يستبدل المدخلات الحالية، وفيها تعديلات غير محفوظة. هل تريد المتابعة؟", "Opening the published project replaces the current inputs, which have unsaved changes. Continue?")))) return;
        E = Object.assign(fresh(), JSON.parse(JSON.stringify(c.e))); pjCur = null; $("eg-prj-name").value = ""; $("eg-prj-note").value = ""; save(); renderForm(); return tab("calc"); }
      if (d.egdel != null) { rec().xl.splice(+d.egdel, 1); return changed(); }
      if (b.hasAttribute("data-eg-reset")) { if (!confirm(T("إعادة المثال الافتراضي؟ تمسح المدخلات والأسعار المدخلة لهذا المشروع.", "Reset to the default example? This clears the inputs and rates entered for this project."))) return; E = fresh(); pjCur = null; $("eg-prj-name").value = ""; $("eg-prj-note").value = ""; return changed(true); }
      if (b.id === "eg-prj-new") return pjSave(true); if (b.id === "eg-prj-upd") return pjSave(false); if (d.gpj) return pjAct(d.gpj, Number(d.id));
    });
  }
  const TABS = ["calc", "prj", "boq", "doc", "pub", "out"];
  function tab(t) {
    TAB = TABS.includes(t) ? t : "calc"; document.querySelectorAll("#egp [data-gtab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.gtab === TAB))); TABS.forEach(k => { $("eg-p-" + k).hidden = k !== TAB; }); render(); $("egp").scrollTop = 0;
    if (TAB === "prj") { if (!$("eg-prj-name").value) $("eg-prj-name").value = pjCur ? pjCur.name : (E.name || N(cur())).slice(0, 120); pjDraw(); pjLoad(); }
  }
  function open() {
    if (!H() || !$("egp")) return false; if (!E) E = load(); if (!bound) { bind(); bound = true; }
    renderForm(); tab(TAB); $("egp").hidden = false; document.body.classList.add("hub-open"); try { sessionStorage.setItem("hcp-sector", "energy"); } catch (e) {} window.scrollTo(0, 0); $("egp").scrollTop = 0; return true;
  }
  function close() { const r = $("egp"); if (r) r.hidden = true; document.body.classList.remove("hub-open"); try { sessionStorage.removeItem("hcp-sector"); } catch (e) {} }
  window.__energyOpen = open; window.__energyClose = close; window.__energyState = () => ({ E, X: last });
})();
