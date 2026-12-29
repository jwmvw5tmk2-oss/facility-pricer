/* HFCE works library: bill of quantities for the construction works of a health facility (Yemen).
   Quantities are derived from the facility programme (beds, theatres, clinics ... from the equipment
   library planning drivers) and a parametric building geometry, using the planning ratios of the
   standards listed in REFS. Unit rates are not stored here: they are loaded from the server
   (data.works.rates) after sign-in. Three tiers:
     0 low:    local Yemeni practice and market (local contractor, regional materials)
     1 medium: Saudi MOH / CBAHI specification with mixed regional sourcing
     2 high:   Saudi MOH / CBAHI specification at Saudi market prices                                  */
(function () {
  const ceil = Math.ceil, rnd = Math.round, max = Math.max, min = Math.min, sqrt = Math.sqrt;
  const R1 = v => Math.round(v * 10) / 10;

  // ---------------------------------------------------------------- disciplines and sections
  const DISC = {
    pre: { ar: "الأعمال التمهيدية والعامة", en: "Preliminaries and general requirements", grp: "b" },
    rh: { ar: "أعمال خاصة بالتأهيل", en: "Rehabilitation-specific works", grp: "b" },
    str: { ar: "الأعمال الإنشائية", en: "Structural works", grp: "b" },
    arc: { ar: "الأعمال المعمارية", en: "Architectural works", grp: "b" },
    ele: { ar: "الأعمال الكهربائية", en: "Electrical works", grp: "b" },
    lc: { ar: "التيار الخفيف وأنظمة الأمان", en: "Low current and safety systems", grp: "b" },
    hvac: { par: "mech", ar: "التكييف والتهوية", en: "HVAC", grp: "b" },
    plb: { par: "mech", ar: "الأعمال الصحية", en: "Plumbing and drainage", grp: "b" },
    mgs: { par: "mech", ar: "الغازات الطبية", en: "Medical gases", grp: "b" },
    ff: { par: "mech", ar: "مكافحة الحريق", en: "Fire fighting", grp: "b" },
    vt: { par: "mech", ar: "المصاعد", en: "Lifts", grp: "b" },
    img: { ar: "تجهيز مواقع أجهزة الأشعة", en: "Imaging site preparation", grp: "b" },
    ext: { ar: "أعمال الموقع العام", en: "External works", grp: "x" }
  };
  // parent groups shown in the bills and the works screen
  const PAR = { mech: { ar: "الأعمال الميكانيكية", en: "Mechanical works" } };
  const DORD = ["rh", "str", "arc", "ele", "lc", "hvac", "plb", "mgs", "ff", "vt", "img", "ext", "pre"];

  // ---------------------------------------------------------------- references (official and published sources)
  const REFS = {
    sbc201: ["كود البناء السعودي العام SBC 201 (إصدار 2024)", "Saudi Building Code SBC 201, 2024"],
    sbc301: ["كود الأحمال SBC 301 والخرسانة SBC 304 والتربة والأساسات SBC 303 (2024)", "SBC 301, 303, 304 (2024)"],
    sbc401: ["الكود الكهربائي السعودي SBC 401 (2024)", "Saudi Electrical Code SBC 401"],
    sbc501: ["الكود الميكانيكي السعودي SBC 501 وكود ترشيد الطاقة SBC 601", "SBC 501 and SBC 601"],
    sbc701: ["الكود الصحي السعودي SBC 701 والصرف الخاص SBC 702", "SBC 701 and SBC 702"],
    sbc801: ["كود الحماية من الحرائق SBC 801 مع NFPA 13 و14 و20 و72 و101", "SBC 801 with NFPA 13, 14, 20, 72, 101"],
    moh: ["أدلة التصميم لوزارة الصحة السعودية", "Saudi MOH design guidelines"],
    cbahi: ["معايير المركز السعودي لاعتماد المنشآت الصحية (CBAHI) للمستشفيات", "CBAHI hospital standards"],
    cap: ["معايير الكلية الأمريكية لعلم الأمراض (CAP) لاعتماد المختبرات", "CAP laboratory accreditation checklists"],
    fgi: ["دليل FGI لتصميم وإنشاء المستشفيات 2022 (الجداول 2.1-1 و2.1-2 و2.1-3)", "FGI Guidelines for Hospitals 2022 (Tables 2.1-1, 2.1-2, 2.1-3)"],
    ashrae: ["ASHRAE/ASHE 170 تهوية منشآت الرعاية الصحية", "ANSI/ASHRAE/ASHE 170"],
    nfpa99: ["NFPA 99 للمنشآت الصحية و HTM 02-01 للغازات الطبية", "NFPA 99 and HTM 02-01"],
    ihfg: ["الأدلة الدولية للمنشآت الصحية iHFG والجزء E (الخدمات الهندسية) من أدلة دبي", "iHFG and DHA HFG Part E"],
    vae: ["دليل التصميم الكهربائي PG-18-10 لوزارة شؤون المحاربين القدامى الأمريكية (VA)", "VA Electrical Design Manual PG-18-10"],
    vah: ["دليل VA لتصميم التكييف والسباكة والحماية من الحريق", "VA HVAC, plumbing and fire protection design manuals"],
    who: ["منظمة الصحة العالمية: المعايير الأساسية للصحة البيئية في المنشآت الصحية، وأدلة WASH FIT", "WHO Essential environmental health standards in health care; WASH FIT"],
    pim: ["أدلة ما قبل التركيب لأجهزة التصوير (GE HealthCare و Siemens و Philips)", "Imaging pre-installation manuals (GE, Siemens, Philips)"],
    bcis: ["التوزيع العنصري لتكلفة المستشفيات العامة BCIS (الخدمات 49%، الهيكل 33%، التشطيبات 8%، الأساسات 6%)", "BCIS elemental split for general hospitals"],
    team: ["تقدير، يعدل من مخططات المشروع", "Estimate, to be replaced by project drawings"]
  };

  // ---------------------------------------------------------------- tier presets (packages included by default)
  // low = common Yemeni practice; medium and high = Saudi MOH / CBAHI scope
  const OPTS = {
    rock: { ar: "نسبة الحفر الصخري", type: "pct", def: [0.15, 0.15, 0.15] },
    soilrep: { ar: "سماكة إحلال التربة (م)", type: "num", def: [0, 0, 0] },
    impfill: { ar: "ردم بتربة موردة لرفع المنسوب (م)", type: "num", def: [0, 0, 0] },
    power: { ar: "مصدر الطاقة الاحتياطية", type: "sel", opts: ["gen", "solar", "both"], lbl: ["مولد", "طاقة شمسية", "مولد وطاقة شمسية"], def: ["gen", "gen", "gen"] },
    ups: { ar: "UPS للأحمال الحرجة", type: "bool", def: [1, 1, 1] },
    ips: { ar: "لوحات العزل الطبي IPS للعمليات والعناية", type: "bool", def: [0, 1, 1] },
    fa: { ar: "نظام إنذار الحريق", type: "bool", def: [1, 1, 1] },
    net: { ar: "الشبكات والاتصالات", type: "bool", def: [1, 1, 1] },
    cctv: { ar: "كاميرات المراقبة", type: "bool", def: [1, 1, 1] },
    acs: { ar: "التحكم في الدخول", type: "bool", def: [0, 1, 1] },
    pa: { ar: "النداء العام", type: "bool", def: [0, 1, 1] },
    iptv: { ar: "تلفزيون المرضى", type: "bool", def: [0, 0, 1] },
    bms: { ar: "نظام إدارة المبنى BMS", type: "bool", def: [0, 1, 1] },
    chill: { ar: "تكييف مركزي بالمياه المبردة", type: "bool", def: [0, 0, 1] },
    psa: { ar: "مولد أكسجين PSA داخل المستشفى", type: "bool", def: [1, 1, 1] },
    clean: { ar: "إطفاء بالغاز النظيف لغرف الخوادم والكهرباء", type: "bool", def: [0, 1, 1] },
    stone: { ar: "تكسية الواجهات بالحجر", type: "bool", def: [1, 1, 1] },
    solarhw: { ar: "سخانات مياه شمسية مركزية", type: "bool", def: [0, 0, 0] },
    pts: { ar: "نظام النقل الهوائي للعينات", type: "bool", def: [0, 0, 1] },
    orpan: { ar: "ألواح جدران معيارية لغرف العمليات", type: "bool", def: [0, 1, 1] },
    stp: { ar: "محطة معالجة صرف صحي بدل خزان التحليل (50 سريرا فأكثر)", type: "bool", def: [0, 1, 1] },
    well: { ar: "بئر مياه ارتوازي للموقع", type: "bool", def: [1, 1, 1] },
    bwro: { ar: "محطة تحلية مياه الآبار بالتناضح العكسي", type: "bool", def: [0, 1, 1] },
    wtu: { ar: "وحدة معالجة النفايات الطبية داخل الموقع (50 سريرا فأكثر)", type: "bool", def: [0, 1, 1] },
    sec: { ar: "أعمال الحماية الأمنية للموقع", type: "bool", def: [1, 1, 1] }
  };

  // ---------------------------------------------------------------- geometry and planning drivers
  // t: facility type record, n: units, area: gross floor area (m2), lv: tier 0..2, o: option and geometry overrides
  function geom(t, n, area, lv, o) {
    o = o || {};
    const B = window.HFCE_BOQ;
    const d = (B && B.drivers(t, n)) || {};
    const small = (t.cat === 4) || area < 3000;
    const G = { d, lv };
    G.gfa = max(50, Number(area) || 0);
    G.F = Math.max(1, Math.min(12, Math.round(o.floors || Math.max(G.gfa < 3000 ? 1 : 2, Math.ceil(G.gfa / 15000)))));   // default one floor under 3,000 m2, then ground + first (more only when a floor would exceed 15,000 m2), editable
    G.fh = o.fh || (small ? 3.8 : 4.5);                            // floor to floor height (m)
    G.A0 = G.gfa / G.F;                                             // footprint
    const asp = 1.6, art = small ? 1.0 : 1.15;                      // aspect ratio, articulation (wings, courts)
    G.W = sqrt(G.A0 / asp); G.L = G.W * asp;
    G.Pm = 2 * (G.L + G.W) * art;                                   // perimeter
    G.grid = small ? 6.0 : 7.2;
    G.lt = G.gfa < 3000; G.xs = G.gfa < 1500;                       // small buildings: lighter structure and systems, short runs
    G.nx = ceil(G.L / G.grid) + 1; G.ny = ceil(G.W / G.grid) + 1;
    G.cols = G.nx * G.ny;
    G.gridLen = G.nx * G.W + G.ny * G.L;                            // length of beam lines per floor
    G.wwr = 0.25;                                                   // window to wall ratio (SBC 601 limit 0.40)
    G.extWall = G.Pm * G.fh * G.F;
    G.win = G.extWall * G.wwr;
    G.depth = o.depth || (G.F <= 2 ? 1.8 : 2.2);                    // foundation level below ground
    G.rock = o.rock != null ? o.rock : OPTS.rock.def[lv];
    G.soilrep = o.soilrep != null ? o.soilrep : 0;
    G.impfill = o.impfill != null ? o.impfill : 0;
    // planning drivers (equipment library); fall back to area for non-bed types
    const z = k => Number(d[k]) || 0;
    G.beds = z("beds"); G.ward = z("ward") + z("psy") + z("iso") + z("tfc") + z("burn"); G.iso = z("iso");
    G.icu = z("icu"); if (G.beds) G.ward = min(G.ward, max(0, G.beds - G.icu));   // ward and intensive care beds within the total
    G.icuU = max(z("icuU"), G.icu ? 1 : 0); G.nicu = z("nicu"); G.nur = z("nur");
    G.or = max(z("or"), z("eyeor"), z("cts"));                       // eye and cardiac theatres are part of the theatre count
    G.pacu = z("pacu"); G.ldr = z("ldr"); G.er = z("er"); G.resus = z("resus");
    G.opd = max(z("opd") + z("eye") + z("dental"), (t.cat === 4) || area < 1500 ? ceil(G.gfa / 120) : 0);
    G.dial = z("dial"); G.endo = z("endo"); G.cath = z("cath"); G.chemo = z("chemo");
    G.xray = z("xray") + z("fluoro") + z("mammo") + z("dexa"); G.ct = z("ct"); G.mri = z("mri"); G.linac = z("linac");
    G.nu = max(z("nu"), G.ward ? ceil(G.ward / 32) : 0);
    G.staffW = z("staff");
    G.lab = z("lab") + z("labb");
    G.isHosp = G.beds > 0; G.nosp = G.xs && !G.isHosp && !G.or && !G.dial && !G.endo;   // small outpatient centres: hose reels and alarm, no sprinklers
    G.wardRooms = ceil(G.ward / 1.6);                                // mix of single and double rooms
    G.rooms = ceil(G.gfa / 22);                                       // average room (all spaces)
    G.toilets = G.wardRooms + G.F * 6 + ceil(G.opd / 4) + ceil((G.staffW + G.beds) / 15) + (G.icu ? 2 : 0);
    G.showers = G.wardRooms + G.or + 4 + ceil(G.beds / 40);
    G.wb = G.toilets + G.wardRooms + G.opd + ceil(G.icu / 2) + G.nu * 2 + ceil(G.gfa / 400);
    G.corr = G.gfa * 0.22 / 2.4;                                      // corridor length (22% of area, 2.4 m wide)
    G.comp = max(1, ceil(G.A0 / 2100));                               // smoke compartments per floor (NFPA 101 health care)
    G.stairs = max(G.F > 1 ? 2 : 1, ceil(G.Pm / 120));
    G.doors = ceil(G.gfa / 25);
    // people and water (WHO): 60 L inpatient, 60 L per staff, 5 L outpatient, 100 L per operation or delivery
    G.staff = rnd(G.beds * 1.2 + G.opd * 2 + G.staffW * 0.5 + 10);
    G.outpt = G.opd * 25;
    G.ops = G.or * 4 + G.ldr * 2;
    G.water = (G.beds * 60 + G.staff * 60 + G.outpt * 5 + G.ops * 100 + G.dial * 3 * 120) / 1000 * (lv ? 2.5 : 1.6); // m3/day, uplift for kitchen, laundry, cooling and cleaning
    G.gwt = ceil(G.water * 3 + (G.isHosp ? 120 : 30));                // 3 days storage (WHO / PAHO) + fire reserve
    G.septic = ceil(G.water * 0.8 * 1.5);                             // 80% return, 1.5 days retention (SBC 702)
    G.sewage = ceil(G.water * 0.8);                                   // daily sewage flow for a treatment plant (m3/day)
    G.wasteKg = ceil(G.beds * 0.5 + G.opd * 0.3);                     // infectious waste kg/day: WHO about 0.5 kg per bed per day
    G.wellDepth = o.wellDepth || 150;                                 // borehole depth (m), from the hydrogeological survey
    // electrical demand (VA EDM: about 32 to 40 VA/ft2 for all-electric hospitals, ~350 to 430 VA/m2 connected; demand factor applied)
    G.kva = G.gfa * (G.isHosp ? 0.13 : 0.10) * (lv ? 1.1 : 1);
    G.tx = G.kva > 800 ? 2 : 1;                                       // VA: one transformer not more than half the load in hospitals
    G.txKva = G.tx * stdKva(G.kva / (G.tx === 2 ? 1.4 : 1));
    G.essKva = G.kva * 0.45;
    // cooling (hot climate): general areas 18 m2 per TR, critical areas 8 m2 per TR (100% outdoor air)
    G.crit = G.or * 60 + G.icu * 20 + G.nicu * 12 + G.iso * 20 + G.pacu * 10 + G.ldr * 30 + G.cath * 60 + (G.isHosp ? 150 : 0);
    G.trGen = max(0, G.gfa - G.crit) / 18; G.trCrit = G.crit / 8;
    G.tr = G.trGen + G.trCrit;
    G.idu = ceil(G.trGen / 1.8);                                      // indoor units
    G.ahu = G.or + G.icuU + (G.nicu ? 1 : 0) + (G.iso ? 1 : 0) + (G.cath ? 1 : 0) + (G.isHosp ? 2 : 0);
    // site
    G.site = max(G.A0 / 0.35, G.A0 + 2500);
    G.sitePer = 4 * sqrt(G.site);
    G.park = ceil(G.beds * 1.0 + G.opd * 2 + G.staff * 0.25);         // municipal planning norm, adjust per project
    return G;
  }
  function stdKva(k) { const s = [100, 160, 250, 400, 500, 630, 800, 1000, 1250, 1500, 2000, 2500]; return s.find(v => v >= k) || ceil(k / 500) * 500; }
  function stdGen(k) { const s = [60, 100, 150, 200, 250, 300, 400, 500, 630, 800, 1000, 1250, 1500, 2000]; return s.find(v => v >= k) || ceil(k / 250) * 250; }

  // structural sizing from the planning geometry (preliminary, SBC 301/304 typical loads)
  function struct(G) {
    const S = {};
    const trib = G.trib || G.grid * G.grid, P = G.F * trib * (G.load || 13) + trib * 6;   // kN per column (13 kPa per floor incl. hospital live load, roof 6)
    const q = 150;                                                    // allowable bearing (kPa), replace by the soil report
    S.B = max(1.4, Math.sqrt(P / q)); S.tf = 0.5 + 0.1 * G.F;
    S.ftg = G.cols * S.B * S.B * S.tf;
    S.ftgArea = G.cols * (S.B + 0.2) ** 2;
    S.neck = G.cols * (G.lt ? 0.4 * 0.5 : 0.5 * 0.6) * max(0.6, G.depth - S.tf - 0.1);
    S.tb = G.gridLen * (G.lt ? 0.3 * 0.6 : 0.4 * 0.7);
    S.gs = G.A0 * 0.15;
    const cs = G.lt && G.F === 1 ? 0.3 * 0.5 : G.F <= 2 ? 0.4 * 0.6 : G.F <= 4 ? 0.5 * 0.7 : 0.6 * 0.8;
    S.col = G.cols * G.F * cs * G.fh;
    S.bm = G.gridLen * G.F * (G.lt ? 0.3 * 0.5 : 0.4 * 0.55);
    S.slab = G.A0 * G.F * (G.slabT || 0.22);
    S.stair = G.stairs * G.F * 4.0;
    S.lint = (G.doors + G.win / 2.4) * 0.2 * 0.25 * 1.6;
    S.screed = G.A0 * 0.08;
    S.exc = (G.L + 2) * (G.W + 2) * G.depth;
    S.blind = (S.ftgArea + G.gridLen * 0.6) * 0.1;
    S.sub = S.ftg + S.neck + S.tb + S.blind;
    S.fill = max(0, S.exc - S.sub) * 0.95;
    S.rebar = (S.ftg * 90 + S.neck * 150 + S.tb * 130 + S.gs * 25 + S.col * 190 + S.bm * 160 + S.slab * 105 + S.stair * 110 + S.lint * 90) / 1000;
    S.bit = (S.ftgArea * 1.2 + G.gridLen * 1.8 + G.cols * 2.2 * (G.depth - S.tf));
    return S;
  }

  // ---------------------------------------------------------------- items
  // [id, discipline, section, Arabic, English, unit, quantity(G,S,O), basis, ref, option, tier-min]
  // option: package key that must be on; tier-min: lowest tier in which the item is part of the scope
  const IT = [];
  const add = (id, d, s, ar, en, u, q, basis, ref, opt, tmin) => IT.push({ id, d, s, ar, en, u, q, basis, ref, opt: opt || null, tmin: tmin || 0 });
  const on = (O, k) => !!O[k];
  const PD = 0.55;                                                    // partition length per m2 of floor area

  // ---- structural
  add("str_exc", "str", "الحفر والردم", "حفر عام في تربة عادية حتى منسوب التأسيس شامل التسوية والنقل", "Bulk excavation in normal soil", "م³", (G, S) => S.exc * (1 - G.rock), "مسقط المبنى مضافا إليه متر من كل جانب × عمق التأسيس", "sbc301");
  add("str_rock", "str", "الحفر والردم", "حفر في تربة صخرية بالمعدات الثقيلة", "Excavation in rock", "م³", (G, S) => S.exc * G.rock, "حجم الحفر × نسبة الصخر حسب تقرير التربة", "sbc301");
  add("str_rep", "str", "الحفر والردم", "إحلال تربة بمواد مختارة مدكوكة على طبقات", "Soil replacement, compacted in layers", "م³", (G) => (G.L + 2) * (G.W + 2) * G.soilrep, "مسقط الحفر × سماكة الإحلال من تقرير التربة", "sbc301");
  add("str_fill", "str", "الحفر والردم", "ردم من ناتج الحفر مدكوك على طبقات 25 سم", "Backfill from excavated material", "م³", (G, S) => S.fill, "حجم الحفر ناقص حجم الخرسانات تحت الأرض", "sbc301");
  add("str_imp", "str", "الحفر والردم", "ردم بتربة موردة لرفع منسوب الأرضية", "Imported fill to raise floor level", "م³", (G) => G.A0 * G.impfill, "مسقط المبنى × ارتفاع الرفع", "sbc301");
  add("str_term", "str", "الحفر والردم", "معالجة التربة ضد النمل الأبيض", "Anti-termite soil treatment", "م²", (G, S) => G.A0 + S.ftgArea * 0.3, "مسقط المبنى", "sbc301");
  add("str_poly", "str", "الحفر والردم", "شرائح بولي إيثيلين تحت بلاطة الأرضية", "Polyethylene sheet under slab on grade", "م²", (G) => G.A0 * 1.1, "مسقط المبنى مع التراكب", "sbc301");
  add("str_blind", "str", "الخرسانة العادية", "خرسانة عادية تحت القواعد والميدات سماكة 10 سم", "Blinding concrete under footings and tie beams", "م³", (G, S) => S.blind, "مساحة القواعد والميدات × 0.10 م", "sbc301");
  add("str_ftg", "str", "الخرسانة المسلحة", "خرسانة مسلحة للقواعد شاملة الشدات (بدون حديد التسليح)", "RC isolated footings incl. formwork", "م³", (G, S) => S.ftg, "عدد الأعمدة × مساحة القاعدة من حمل العمود وقدرة تحمل 150 كيلوباسكال", "sbc301");
  add("str_neck", "str", "الخرسانة المسلحة", "خرسانة مسلحة لرقاب الأعمدة", "RC column necks", "م³", (G, S) => S.neck, "عدد الأعمدة × المقطع × الارتفاع حتى منسوب الميدات", "sbc301");
  add("str_tb", "str", "الخرسانة المسلحة", "خرسانة مسلحة للميدات (الجسور الأرضية)", "RC tie beams (grade beams)", "م³", (G, S) => S.tb, "أطوال محاور الشبكة × مقطع 40 × 70 سم", "sbc301");
  add("str_gs", "str", "الخرسانة المسلحة", "بلاطة أرضية خرسانية بين الميدات سماكة 15 سم مع شبك حديد", "Slab on grade 150 mm with mesh", "م³", (G, S) => S.gs, "مسقط المبنى × 0.15 م", "sbc301");
  add("str_col", "str", "الخرسانة المسلحة", "خرسانة مسلحة للأعمدة", "RC columns", "م³", (G, S) => S.col, "عدد الأعمدة × الأدوار × المقطع حسب عدد الأدوار × ارتفاع الدور", "sbc301");
  add("str_bm", "str", "الخرسانة المسلحة", "خرسانة مسلحة للجسور (البيمز)", "RC beams", "م³", (G, S) => S.bm, "أطوال محاور الشبكة × الأدوار × مقطع 40 × 55 سم أسفل البلاطة", "sbc301");
  add("str_slab", "str", "الخرسانة المسلحة", "بلاطات الأسقف الخرسانية المسلحة سماكة 22 سم", "RC suspended slabs 220 mm", "م³", (G, S) => S.slab, "مسقط الدور × عدد الأدوار × 0.22 م (حمل حي 3 إلى 4 كيلوباسكال للمستشفيات)", "sbc301");
  add("str_stair", "str", "الخرسانة المسلحة", "خرسانة مسلحة للسلالم والبسطات", "RC stairs and landings", "م³", (G, S) => S.stair, "عدد السلالم (مخرجان على الأقل لكل دور) × الأدوار × 4 م³", "sbc201");
  add("str_lint", "str", "الخرسانة المسلحة", "أعتاب خرسانية مسلحة فوق الفتحات", "RC lintels", "م³", (G, S) => S.lint, "عدد الأبواب والنوافذ × مقطع 20 × 25 سم × 1.6 م", "sbc301");
  add("str_rebar", "str", "حديد التسليح", "حديد تسليح عالي المقاومة Grade 60 مورد ومركب", "High-yield reinforcement Grade 60", "طن", (G, S) => S.rebar, "نسب تسليح للمتر المكعب: قواعد 90، أعمدة 190، جسور 160، بلاطات 105 كغ", "sbc301");
  add("str_screed", "str", "الخرسانة العادية", "خرسانة خفيفة لعمل الميول بالسطح بمتوسط 8 سم", "Lightweight screed to falls on roof", "م³", (G, S) => S.screed, "مساحة السطح × 0.08 م", "sbc201");
  add("str_gwt", "str", "الخزانات والصرف", "خزان مياه أرضي خرساني معزول شامل الحفر والعزل والسلالم والفتحات", "RC underground water tank, complete", "م³ سعة", (G) => G.gwt, "الاستهلاك اليومي × 3 أيام (منظمة الصحة العالمية) + احتياطي الحريق", "who");
  add("str_sep", "str", "الخزانات والصرف", "خزان تحليل خرساني للصرف الصحي من غرفتين", "RC septic tank, two chambers", "م³ سعة", (G, S, O) => O.stp ? 0 : G.septic, "80% من الاستهلاك اليومي × زمن مكوث 1.5 يوم", "sbc701");
  add("str_soak", "str", "الخزانات والصرف", "بيارة امتصاص مرتبطة بخزان التحليل", "Soakaway pit connected to septic tank", "عدد", (G, S, O) => O.stp ? 0 : max(1, ceil(G.septic / 40)), "بيارة لكل 40 م³ سعة تحليل، حسب اختبار النفاذية", "sbc701");
  add("str_bit", "str", "الخزانات والصرف", "عزل الخرسانات الملامسة للتربة بالبيتومين على طبقتين", "Bituminous coating to substructure", "م²", (G, S) => S.bit, "أسطح القواعد والميدات والرقاب", "sbc201");

  // ---- architectural
  add("arc_blk20", "arc", "المباني", "مباني طابوق خرساني مصمت للجدران الخارجية سماكة 20 سم", "Solid concrete block external walls 200 mm", "م²", (G) => G.extWall * (1 - G.wwr), "محيط المبنى × ارتفاع الدور × الأدوار ناقص النوافذ", "sbc201");
  // partitions: 100 mm solid block around the toilets (two walls of 2.2 m each, up to 40% of the partitions), 150 mm hollow block for the rest
  const wet10 = G => Math.min(G.toilets * 4.4 * (G.fh - 0.7), G.gfa * PD * 0.4 * (G.fh - 0.7));
  add("arc_blk15", "arc", "المباني", "مباني طابوق خرساني مفرغ للقواطع الداخلية سماكة 15 سم", "Hollow concrete block internal partitions 150 mm", "م²", (G) => G.gfa * PD * (G.fh - 0.7) - wet10(G), "كثافة القواطع 0.55 م طولي لكل م² من المساحة بارتفاع الدور حتى أسفل الجسور، ناقص قواطع دورات المياه", "fgi");
  add("arc_blk10", "arc", "المباني", "مباني طابوق خرساني مصمت لجدران دورات المياه سماكة 10 سم", "Solid concrete block toilet walls 100 mm", "م²", (G) => wet10(G), "جداران بطول 2.2 م لكل دورة مياه بارتفاع الدور حتى أسفل الجسور، بحد أعلى 40% من القواطع", "fgi");
  add("arc_plint", "arc", "اللياسة", "لياسة داخلية بالإسمنت على طبقتين", "Internal cement plaster", "م²", (G) => G.gfa * PD * (G.fh - 0.7) * 2 + G.extWall * (1 - G.wwr), "وجها القواطع + الوجه الداخلي للجدران الخارجية", "sbc201");
  add("arc_plext", "arc", "اللياسة", "لياسة خارجية بالإسمنت مع شبك عند الالتقاء", "External cement render", "م²", (G, S, O) => G.extWall * (1 - G.wwr) * (on(O, "stone") ? 0.4 : 1), "الواجهات ناقص النوافذ والحجر", "sbc201");
  add("arc_pemul", "arc", "الدهانات", "دهان أكريليك مطفي للجدران الداخلية للمناطق العامة والإدارية", "Acrylic emulsion paint, public and admin", "م²", (G) => G.gfa * PD * (G.fh - 0.7) * 2 * 0.55, "55% من الجدران الداخلية", "moh");
  add("arc_pepox", "arc", "الدهانات", "دهان إيبوكسي مضاد للبكتيريا للمناطق السريرية", "Antibacterial epoxy paint, clinical areas", "م²", (G) => G.gfa * PD * (G.fh - 0.7) * 2 * 0.35, "35% من الجدران الداخلية (مناطق سريرية)", "cbahi");
  add("arc_pext", "arc", "الدهانات", "دهان خارجي مقاوم للعوامل الجوية", "External weather-resistant paint", "م²", (G, S, O) => G.extWall * (1 - G.wwr) * (on(O, "stone") ? 0.4 : 1), "مساحة اللياسة الخارجية", "sbc201");
  add("arc_stone", "arc", "الواجهات", "تكسية الواجهات بالحجر الطبيعي المحلي مع التثبيت", "Natural stone facade cladding", "م²", (G) => G.extWall * (1 - G.wwr) * 0.6, "60% من الواجهات", "team", "stone");
  add("arc_wtile", "arc", "التكسيات", "تكسية جدران دورات المياه والمطابخ بالسيراميك حتى السقف", "Ceramic wall tiles, wet areas", "م²", (G) => G.toilets * 22 + G.showers * 10 + (G.isHosp ? 160 : 0), "عدد دورات المياه × 22 م² + الدشات + المطبخ", "moh");
  add("arc_vinyl", "arc", "الأرضيات", "أرضيات فينيل متجانس للمستشفيات مع لحام حراري وزوايا مقعرة", "Homogeneous vinyl sheet flooring, welded, coved", "م²", (G) => G.gfa * 0.45, "45% من المساحة (المناطق السريرية)", "fgi");
  add("arc_vcond", "arc", "الأرضيات", "أرضيات فينيل موصل للكهرباء الساكنة لغرف العمليات والعناية", "Static-dissipative vinyl, theatres and ICU", "م²", (G) => G.or * 50 + G.icu * 20 + G.cath * 50 + G.ldr * 15, "غرف العمليات 50 م² والعناية 20 م² للسرير", "fgi");
  add("arc_porc", "arc", "الأرضيات", "بلاط بورسلين للممرات والمداخل والانتظار والإدارة", "Porcelain tiles, corridors and public areas", "م²", (G) => G.gfa * 0.36, "36% من المساحة", "moh");
  add("arc_cer", "arc", "الأرضيات", "بلاط سيراميك مانع للانزلاق لدورات المياه", "Anti-slip ceramic floor tiles, wet areas", "م²", (G) => G.toilets * 5 + G.showers * 2, "عدد دورات المياه × 5 م²", "moh");
  add("arc_epoxf", "arc", "الأرضيات", "أرضيات إيبوكسي للمطبخ والمختبرات وغرف المعدات", "Epoxy flooring, kitchen, labs and plant", "م²", (G) => G.gfa * 0.06, "6% من المساحة", "cap");
  add("arc_skirt", "arc", "الأرضيات", "وزرة (نعلة) للأرضيات", "Skirting", "م.ط", (G) => G.gfa * 0.36 * 0.6, "حدود أرضيات البورسلين", "moh");
  add("arc_stairf", "arc", "الأرضيات", "تكسية درج السلالم بالجرانيت مع حافة مانعة للانزلاق", "Granite stair treads and risers", "م.ط", (G) => G.stairs * G.F * 26 * 1.6, "عدد الدرجات × عرض السلم", "sbc201");
  add("arc_ceil", "arc", "الأسقف المعلقة", "أسقف معلقة من البلاطات المعدنية أو المعدنية الألياف 60 × 60 سم", "Suspended ceiling tiles 600 × 600", "م²", (G) => G.gfa * 0.62, "62% من المساحة", "fgi");
  add("arc_ceilmr", "arc", "الأسقف المعلقة", "أسقف جبسية مقاومة للرطوبة لدورات المياه", "Moisture-resistant gypsum ceiling, wet areas", "م²", (G) => G.toilets * 5 + G.showers * 2, "مساحة دورات المياه", "moh");
  add("arc_ceilor", "arc", "الأسقف المعلقة", "أسقف معقمة محكمة لغرف العمليات والعزل", "Sealed clean-room ceiling, theatres and isolation", "م²", (G) => G.or * 50 + G.iso * 18 + G.cath * 50, "مساحة غرف العمليات والعزل", "fgi");
  add("arc_ceilgy", "arc", "الأسقف المعلقة", "أسقف جبسية زخرفية للمداخل وصالات الانتظار", "Gypsum board feature ceilings, lobbies", "م²", (G) => G.gfa * 0.08, "8% من المساحة", "team");
  add("arc_dsgl", "arc", "الأبواب", "أبواب خشب مصفح HPL مفرد مع الحلق والإكسسوارات", "Single-leaf HPL-faced timber doors with frame and ironmongery", "عدد", (G) => ceil(G.doors * 0.6), "60% من الأبواب", "fgi");
  add("arc_ddbl", "arc", "الأبواب", "أبواب مزدوجة غير متساوية لعبور الأسرة بعرض 1.4 م مع نافذة رؤية", "Double unequal-leaf bed-passage doors 1.4 m", "عدد", (G) => ceil(G.doors * 0.25), "25% من الأبواب (غرف المرضى والممرات)", "fgi");
  add("arc_dfire", "arc", "الأبواب", "أبواب مقاومة للحريق 90 دقيقة للسلالم وفواصل الدخان", "Fire-rated doors 90 min, stairs and smoke barriers", "عدد", (G) => G.stairs * G.F * 2 + G.comp * G.F * 2 + G.F * 4, "مداخل السلالم + فواصل الدخان + غرف الخدمات", "sbc801");
  add("arc_dherm", "arc", "الأبواب", "أبواب منزلقة محكمة الإغلاق آلية لغرف العمليات والعزل", "Hermetic automatic sliding doors", "عدد", (G) => G.or + G.iso + G.cath + (G.icu ? G.icuU * 2 : 0), "باب لكل غرفة عمليات وعزل ومدخل عناية", "fgi");
  add("arc_dauto", "arc", "الأبواب", "أبواب زجاجية منزلقة آلية للمداخل الرئيسية والطوارئ", "Automatic glass sliding entrance doors", "عدد", (G) => G.xs ? 1 : G.lt && G.isHosp ? 2 : (G.isHosp ? 4 : 1), "المدخل الرئيسي والطوارئ والعيادات", "fgi");
  add("arc_dsteel", "arc", "الأبواب", "أبواب حديدية لغرف المعدات والخدمات", "Steel doors, plant rooms", "عدد", (G) => G.xs ? 4 : (G.F * 4 + 6), "غرف الكهرباء والميكانيكا", "sbc801");
  add("arc_win", "arc", "النوافذ والواجهات", "نوافذ ألمنيوم معزولة حراريا بزجاج مزدوج", "Thermally broken aluminium windows, double glazed", "م²", (G) => G.win * 0.88, "الواجهات × نسبة الزجاج 25%", "sbc201");
  add("arc_cw", "arc", "النوافذ والواجهات", "واجهات زجاجية (Curtain Wall) للمدخل الرئيسي", "Curtain wall glazing at main entrance", "م²", (G) => G.win * 0.12, "12% من الزجاج", "sbc201");
  add("arc_wproof", "arc", "العزل", "عزل مائي للسطح بالأغشية البيتومينية على طبقتين مع الحماية", "Roof waterproofing membrane, two layers", "م²", (G) => G.A0 * 1.1, "مساحة السطح مع الرفرف", "sbc201");
  add("arc_tins", "arc", "العزل", "عزل حراري للسطح بألواح بوليسترين مبثوق 50 مم وبلاط سطح", "Roof thermal insulation XPS 50 mm with roof tiles", "م²", (G) => G.A0, "مساحة السطح (SBC 601)", "sbc501");
  add("arc_wpwet", "arc", "العزل", "عزل مائي لأرضيات دورات المياه والمطابخ", "Wet area waterproofing", "م²", (G) => G.toilets * 6 + G.showers * 3 + (G.isHosp ? 120 : 0), "مساحة المناطق الرطبة", "sbc201");
  add("arc_crash", "arc", "الحماية والمتفرقات", "مصدات حماية الجدران من الأسرة والعربات", "Crash rails", "م.ط", (G) => G.corr * 2 * 0.8, "طول الممرات × الجانبين", "fgi");
  add("arc_hand", "arc", "الحماية والمتفرقات", "درابزين يد على جانبي ممرات المرضى", "Corridor handrails", "م.ط", (G) => G.corr * 2 * 0.6, "ممرات المرضى × الجانبين", "fgi");
  add("arc_corner", "arc", "الحماية والمتفرقات", "واقيات زوايا الجدران", "Corner guards", "عدد", (G) => ceil(G.doors * 0.6), "زاويتان لكل تقاطع وفتحة", "fgi");
  add("arc_strail", "arc", "الحماية والمتفرقات", "درابزين السلالم من الستانلس ستيل", "Stainless steel stair balustrades", "م.ط", (G) => G.stairs * G.F * 12, "عدد السلالم × الأدوار × 12 م", "sbc201");
  add("arc_cub", "arc", "الحماية والمتفرقات", "قواطع دورات مياه عامة من ألواح HPL", "HPL toilet cubicle partitions", "عدد", (G) => G.xs ? 3 + ceil(G.opd / 4) : (G.F * 6 + ceil(G.opd / 4)), "دورات المياه العامة", "moh");
  add("arc_tacc", "arc", "الحماية والمتفرقات", "إكسسوارات دورات المياه ومقابض ذوي الإعاقة", "Toilet accessories and grab bars", "طقم", (G) => G.toilets, "طقم لكل دورة مياه", "sbc201");
  add("arc_sign", "arc", "الحماية والمتفرقات", "لوحات إرشادية داخلية وخارجية وأرقام الغرف", "Wayfinding and room signage", "عدد", (G) => G.rooms + G.F * 12, "لوحة لكل غرفة + لوحات توجيه", "moh");
  add("arc_fit", "arc", "التجهيزات الثابتة", "أعمال نجارة ثابتة: كاونترات التمريض والاستقبال وخزائن الغرف ومناضد المغاسل", "Fixed joinery: nurse stations, reception counters, built-in casework", "م.ط", (G) => (G.eqCount ? 0 : G.nu * 14) + G.opd * 2.5 + G.lab * 12 + ceil(G.beds * 0.4) + (G.eqRecep ? 0 : 30 * min(1, G.gfa / 1500)), "محطة تمريض 14 م لكل وحدة + خزائن العيادات والمختبرات", "fgi");
  add("arc_orwall", "arc", "التجهيزات الثابتة", "ألواح جدران معيارية معقمة لغرف العمليات والعزل", "Modular clean-room wall panels, theatres and isolation", "م²", (G) => G.or * 95 + G.iso * 0 + G.cath * 80, "محيط غرفة العمليات × ارتفاعها", "fgi", "orpan");
  add("arc_glz", "arc", "التجهيزات الثابتة", "حواجز زجاجية داخلية ونوافذ رؤية مقاومة للكسر", "Internal glazed screens and vision panels", "م²", (G) => ceil(G.gfa * 0.02), "2% من المساحة", "fgi");
  add("arc_cold", "arc", "التجهيزات الثابتة", "غرف تبريد وتجميد للمطبخ والصيدلية وبنك الدم والثلاجة", "Cold and freezer rooms", "م²", (G) => G.isHosp ? ceil(20 + G.beds * 0.25) : 0, "المطبخ والصيدلية والمشرحة", "ihfg");
  add("lc_pts", "lc", "النقل الهوائي", "نظام النقل الهوائي للعينات بين الأقسام والمختبر", "Pneumatic tube system", "محطة", (G) => G.isHosp ? ceil(G.beds / 12) + 6 : 0, "محطة لكل وحدة تمريض والطوارئ والعمليات والمختبر والصيدلية", "ihfg", "pts");
  add("arc_parap", "arc", "الحماية والمتفرقات", "حواجز السطح (دروة) مع غطاء", "Roof parapet coping", "م.ط", (G) => G.Pm / (G.A0 > 1500 ? 1.15 : 1), "محيط السطح", "sbc201");

  // ---- electrical
  add("ele_rmu", "ele", "التغذية والتوزيع الرئيسي", "لوحة جهد متوسط حلقية RMU", "MV ring main unit", "عدد", (G) => G.kva > 250 ? 1 : 0, "مصدر التغذية من الشبكة العامة", "sbc401");
  add("ele_tx", "ele", "التغذية والتوزيع الرئيسي", "محولات توزيع زيتية 11/0.4 ك.ف", "Oil-immersed distribution transformers 11/0.4 kV", "ك.ف.أ", (G) => G.kva > 250 ? G.txKva : 0, "الحمل الطلبي من المساحة (VA EDM)، ومحولان إذا تجاوز 800 ك.ف.أ", "vae");
  add("ele_mdb", "ele", "التغذية والتوزيع الرئيسي", "لوحة توزيع رئيسية MDB مع قواطع هوائية", "Main LV switchboard", "طقم", (G) => G.tx, "لوحة لكل محول", "sbc401");
  add("ele_smdb", "ele", "التغذية والتوزيع الرئيسي", "لوحات توزيع فرعية رئيسية SMDB (عادية وطوارئ)", "Sub-main distribution boards", "عدد", (G) => G.gfa < 1000 ? 0 : (G.F * (G.gfa < 3000 ? 1 : max(2, G.comp)) * 2), "لكل دور ومنطقة (عادية وطوارئ)", "sbc401");
  add("ele_db", "ele", "التغذية والتوزيع الرئيسي", "لوحات توزيع نهائية DB", "Final distribution boards", "عدد", (G) => ceil(G.gfa / 250), "لوحة لكل 250 م²", "sbc401");
  add("ele_edb", "ele", "التغذية والتوزيع الرئيسي", "لوحات توزيع للأحمال الأساسية EDB", "Essential distribution boards", "عدد", (G) => ceil(G.gfa / 250 * 0.4), "40% من اللوحات (أحمال سلامة الحياة والحرجة)", "nfpa99");
  add("ele_ips", "ele", "التغذية والتوزيع الرئيسي", "لوحات عزل طبي IPS لغرف العمليات والعناية", "Isolated power panels (medical IT)", "عدد", (G) => G.or + ceil(G.icu / 4) + ceil(G.nicu / 6) + G.cath, "لوحة لكل غرفة عمليات ولكل 4 أسرة عناية", "nfpa99", "ips");
  add("ele_pfc", "ele", "التغذية والتوزيع الرئيسي", "مكثفات تحسين معامل القدرة", "Power factor correction", "ك.ف.أ.ر", (G) => G.kva > 250 ? R1(G.kva * 0.25) : 0, "25% من الحمل", "sbc401");
  add("ele_cmv", "ele", "الكابلات", "كابلات جهد متوسط من الشبكة إلى المحولات", "MV cables", "م.ط", (G) => G.kva > 250 ? 150 : 0, "من نقطة التغذية حتى المحطة", "sbc401");
  add("ele_cmain", "ele", "الكابلات", "كابلات رئيسية نحاسية XLPE من اللوحة الرئيسية إلى اللوحات الفرعية", "Main LV feeders XLPE/Cu", "م.ط", (G) => G.F * (G.lt ? 1 : max(2, G.comp)) * 2 * ((G.lt ? min(45, G.L * 0.6 + 10) : 45) + G.F * G.fh) * 4, "عدد اللوحات الفرعية × المسافة × 4 موصلات", "sbc401");
  add("ele_csub", "ele", "الكابلات", "كابلات فرعية من اللوحات الفرعية إلى اللوحات النهائية", "Sub-main cables to DBs", "م.ط", (G) => ceil(G.gfa / 250 * 1.4) * 30, "عدد اللوحات × 30 م", "sbc401");
  add("ele_tray", "ele", "الكابلات", "مجاري كابلات معدنية (Cable Tray) مع الحوامل", "Cable trays with supports", "م.ط", (G) => G.corr * 1.6 + G.F * G.fh * G.stairs * 2, "طول الممرات + الصواعد", "sbc401");
  add("ele_lfix", "ele", "الإنارة", "وحدات إنارة LED بأنواعها للمناطق السريرية والعامة والإدارية", "LED luminaires, all types", "عدد", (G) => ceil(G.gfa * 400 / (3600 * 0.5)), "شدة إضاءة 400 لوكس في المتوسط (IES RP-29 و FGI) ووحدة 3600 لومن", "fgi");
  add("ele_lexam", "ele", "الإنارة", "وحدات إنارة فحص فوق السرير وإنارة ليلية", "Examination and night lights at bedhead", "عدد", (G) => G.ward + G.icu + G.er + G.pacu, "وحدة لكل سرير (FGI)", "fgi");
  add("ele_lemg", "ele", "الإنارة", "وحدات إنارة طوارئ ببطارية 3 ساعات", "Emergency luminaires, 3 h battery", "عدد", (G) => ceil(G.gfa * 400 / (3600 * 0.5) * 0.2), "20% من الوحدات على مسارات الهروب", "sbc801");
  add("ele_exit", "ele", "الإنارة", "لوحات مخارج مضيئة EXIT وأسهم اتجاه", "Illuminated exit signs", "عدد", (G) => G.stairs * G.F * 2 + G.comp * G.F * 2 + ceil(G.corr / 20), "المخارج وفواصل الدخان وكل 20 م من الممرات", "sbc801");
  add("ele_lext", "ele", "الإنارة", "أعمدة إنارة خارجية مع القواعد والكابلات", "External lighting poles complete", "عدد", (G) => ceil(G.sitePer / 25 + G.park / 15), "محيط الموقع والمواقف", "sbc401");
  add("ele_plight", "ele", "النقاط والمآخذ", "نقاط إنارة شاملة الأسلاك والمواسير", "Lighting points incl. wiring and conduits", "نقطة", (G) => ceil(G.gfa * 400 / (3600 * 0.5) * 1.2), "نقطة لكل وحدة إنارة", "sbc401");
  add("ele_psock", "ele", "النقاط والمآخذ", "مآخذ كهربائية مزدوجة 13 أمبير شاملة الأسلاك (عادية وطوارئ)", "Twin socket outlets incl. wiring", "نقطة", (G) => G.ward * 12 + G.icu * 16 + G.nicu * 16 + G.or * 36 + G.pacu * 8 + G.er * 8 + G.resus * 16 + G.ldr * 12 + G.opd * 8 + G.dial * 6 + G.staffW * 4 + ceil(G.gfa / 30), "FGI: 12 مأخذا لسرير التنويم، 16 للعناية، 36 لغرفة العمليات، 8 للعيادة", "fgi");
  add("ele_psw", "ele", "النقاط والمآخذ", "مفاتيح إنارة شاملة الأسلاك", "Light switches incl. wiring", "نقطة", (G) => ceil(G.rooms * 1.3), "مفتاح لكل غرفة وأكثر للغرف الكبيرة", "sbc401");
  add("ele_pac", "ele", "النقاط والمآخذ", "نقاط تغذية المكيفات ومفاتيح العزل", "AC power points and isolators", "نقطة", (G, S, O) => on(O, "chill") ? ceil(G.idu * 0.4) : G.idu + ceil(G.trGen / 30), "نقطة لكل وحدة داخلية وخارجية", "sbc401");
  add("ele_pwh", "ele", "النقاط والمآخذ", "نقاط تغذية سخانات المياه", "Water heater points", "نقطة", (G, S, O) => on(O, "solarhw") ? 2 : G.showers + G.nu, "نقطة لكل سخان", "sbc401");
  add("ele_pdp", "ele", "النقاط والمآخذ", "نقاط قوى مخصصة ثلاثية الطور للأجهزة والمطبخ والمغسلة", "Dedicated three-phase power points", "نقطة", (G) => G.xray + G.ct * 2 + G.mri * 3 + G.cath * 3 + G.ahu + (G.isHosp ? 24 : 4), "الأجهزة الكبرى ووحدات التكييف والمطبخ", "pim");
  add("ele_earth", "ele", "التأريض والصواعق", "نظام تأريض كامل بحفر أرضية وشبكة نحاسية وقضبان توزيع", "Earthing system complete", "عدد", (G) => G.xs ? 4 : (6 + G.F * 2 + G.tx * 2), "حفر تأريض للمحولات واللوحات والمعدات الطبية", "sbc401");
  add("ele_lps", "ele", "التأريض والصواعق", "نظام حماية من الصواعق للسطح", "Lightning protection system", "م²", (G) => G.A0, "مساحة السطح", "sbc401");
  add("ele_gen", "ele", "الطاقة الاحتياطية", "مولد ديزل احتياطي مع لوحة التحكم وكاتم الصوت", "Standby diesel generator set", "ك.ف.أ", (G, S, O) => O.power === "solar" ? 0 : G.gens, "45% من الحمل لأحمال السلامة والحرجة (NFPA 99) مقربا لقدرة قياسية", "nfpa99");
  add("ele_ats", "ele", "الطاقة الاحتياطية", "مفاتيح تحويل آلي ATS", "Automatic transfer switches", "عدد", (G, S, O) => O.power === "solar" ? 0 : (G.gfa < 3000 ? 1 : 3), "سلامة الحياة والحرجة والمعدات", "nfpa99");
  add("ele_fuel", "ele", "الطاقة الاحتياطية", "خزان وقود يومي ورئيسي مع التمديدات لتشغيل 72 ساعة", "Fuel storage for 72 h with piping", "لتر", (G, S, O) => O.power === "solar" ? 0 : rnd(G.gens * 0.8 * 0.27 * 72 * 0.6 / 100) * 100, "استهلاك 0.27 لتر لكل ك.واط ساعة × 72 ساعة × 60% تحميل", "nfpa99");
  add("ele_pv", "ele", "الطاقة الاحتياطية", "منظومة طاقة شمسية للأحمال الهامة شاملة الألواح والعاكسات والهياكل", "Solar PV for essential loads", "ك.واط ذروة", (G, S, O) => O.power === "gen" ? 0 : R1(G.essKva * 0.8 * 24 * 0.45 / (5.5 * 0.75)), "استهلاك الأحمال الهامة اليومي ÷ (5.5 ساعات سطوع × 0.75)", "team");
  add("ele_bess", "ele", "الطاقة الاحتياطية", "بطاريات تخزين ليثيوم للطاقة الشمسية لتشغيل الليل", "Lithium battery storage", "ك.واط ساعة", (G, S, O) => O.power === "gen" ? 0 : R1(G.essKva * 0.8 * 12 * 0.45 / 0.8), "الأحمال الهامة × 12 ساعة ÷ عمق التفريغ", "team");
  add("ele_ups", "ele", "الطاقة الاحتياطية", "أنظمة UPS أونلاين للأحمال الحرجة مع البطاريات", "Online UPS with batteries", "ك.ف.أ", (G) => R1(G.or * 10 + G.icu * 1.5 + G.nicu * 1 + G.cath * 20 + (G.xs ? 5 : 20) + G.F * 3), "10 ك.ف.أ للعمليات و1.5 للسرير في العناية وغرفة الخوادم", "ihfg", "ups");

  // ---- low current and safety
  add("lc_facp", "lc", "إنذار الحريق", "لوحة تحكم إنذار حريق معنونة مع الشاشة المكررة", "Addressable fire alarm control panel with repeater", "عدد", (G) => 1 + (G.gfa > 15000 ? 1 : 0), "لوحة رئيسية ولوحة مكررة", "sbc801", "fa");
  add("lc_smk", "lc", "إنذار الحريق", "كواشف دخان معنونة", "Addressable smoke detectors", "عدد", (G) => ceil(G.gfa / 55), "كاشف لكل 55 م² تقريبا (NFPA 72)", "sbc801", "fa");
  add("lc_heat", "lc", "إنذار الحريق", "كواشف حرارة معنونة للمطبخ وغرف المعدات", "Addressable heat detectors", "عدد", (G) => ceil(G.gfa / 400) + 8, "المطبخ وغرف المعدات", "sbc801", "fa");
  add("lc_mcp", "lc", "إنذار الحريق", "نقاط إنذار يدوية", "Manual call points", "عدد", (G) => G.stairs * G.F + G.F * 4 + 4, "عند المخارج وكل 60 م", "sbc801", "fa");
  add("lc_snd", "lc", "إنذار الحريق", "أجراس وفلاشات إنذار مرئية وصوتية", "Sounder strobes", "عدد", (G) => ceil(G.gfa / 150), "وحدة لكل 150 م²", "sbc801", "fa");
  add("lc_mod", "lc", "إنذار الحريق", "وحدات ربط للمصاعد والتكييف والأبواب والصمامات", "Interface modules", "عدد", (G) => G.ahu * 2 + G.lifts * 2 + G.comp * G.F * 4 + 10, "ربط الأنظمة الأخرى", "sbc801", "fa");
  add("lc_dial", "lc", "إنذار الحريق", "جهاز اتصال تلقائي بالدفاع المدني", "Auto dialler", "عدد", () => 1, "مطلوب لمنشآت الرعاية", "sbc801", "fa");
  add("lc_facab", "lc", "إنذار الحريق", "كابلات إنذار حريق مقاومة للحريق داخل مواسير", "Fire-rated alarm cabling in conduit", "م.ط", (G) => ceil(G.gfa / 55 + G.gfa / 150 + G.F * 8) * 14, "عدد الأجهزة × 14 م", "sbc801", "fa");
  add("lc_ncbed", "lc", "استدعاء التمريض", "نقاط استدعاء تمريض عند السرير مع الحبل", "Nurse call bed stations", "عدد", (G) => G.ward + G.icu + G.nicu + G.pacu + G.er + G.ldr, "نقطة لكل سرير (FGI الجدول 2.1-2)", "fgi");
  add("lc_ncpull", "lc", "استدعاء التمريض", "نقاط استدعاء طوارئ بالسحب في دورات مياه المرضى", "Bathroom pull-cord stations", "عدد", (G) => G.wardRooms + ceil(G.opd / 4) + 4, "دورة مياه لكل غرفة مرضى", "fgi");
  add("lc_ncdome", "lc", "استدعاء التمريض", "مصابيح مؤشرة فوق أبواب الغرف", "Corridor dome lights", "عدد", (G) => G.wardRooms + G.icuU * 2 + ceil(G.opd / 2), "فوق كل غرفة مرضى", "fgi");
  add("lc_ncmst", "lc", "استدعاء التمريض", "محطات استدعاء رئيسية في محطات التمريض", "Nurse master stations", "عدد", (G) => G.nu + G.icuU + (G.er ? 1 : 0) + (G.or ? 1 : 0) + (G.ldr ? 1 : 0), "محطة لكل وحدة تمريض", "fgi");
  add("lc_ncblue", "lc", "استدعاء التمريض", "أزرار الإنعاش Code Blue", "Code blue stations", "عدد", (G) => G.icu + G.or + G.resus + G.pacu + G.nicu, "العناية والعمليات والإنعاش", "fgi");
  add("lc_dpt", "lc", "الشبكات", "نقاط بيانات Cat6 مع اللوحات والتوصيل", "Cat6 data points", "نقطة", (G) => G.ward * 2 + G.icu * 4 + G.nicu * 2 + G.or * 8 + G.opd * 4 + G.staffW * 2 + ceil(G.gfa / 100) + ceil(G.gfa / 250), "FGI و iHFG: نقطتان للسرير، 4 للعناية، 8 للعمليات + نقاط الشبكة اللاسلكية", "ihfg", "net");
  add("lc_fib", "lc", "الشبكات", "كابلات ألياف ضوئية للعمود الفقري بين غرف الاتصالات", "Fibre optic backbone", "م.ط", (G) => G.F * max(1, ceil(G.A0 / 2500)) * (60 + G.F * G.fh), "من غرفة الخوادم إلى غرف الاتصالات", "ihfg", "net");
  add("lc_sw", "lc", "الشبكات", "مبدلات شبكة 48 منفذ PoE", "48-port PoE access switches", "عدد", (G) => ceil((G.ward * 2 + G.icu * 4 + G.or * 8 + G.opd * 4 + G.staffW * 2 + G.gfa / 80) / 40), "منفذ لكل نقطة مع احتياطي 20%", "ihfg", "net");
  add("lc_core", "lc", "الشبكات", "مبدلات رئيسية Core مزدوجة", "Redundant core switches", "عدد", (G) => G.xs ? 0 : (G.gfa > 3000 ? 2 : 1), "مبدلان للاعتمادية", "ihfg", "net");
  add("lc_rack", "lc", "الشبكات", "خزائن اتصالات 42U مع لوحات التوزيع", "42U data racks", "عدد", (G) => G.xs ? 1 : (G.F * max(1, ceil(G.A0 / 2500)) + 2), "خزانة لكل غرفة اتصالات + غرفة الخوادم", "ihfg", "net");
  add("lc_ap", "lc", "الشبكات", "نقاط وصول لاسلكية Wi-Fi", "Wi-Fi access points", "عدد", (G) => ceil(G.gfa / 250), "نقطة لكل 250 م²", "ihfg", "net");
  add("lc_cam", "lc", "كاميرات المراقبة", "كاميرات مراقبة IP داخلية وخارجية", "IP CCTV cameras", "عدد", (G) => 8 + ceil(G.corr / 30) + ceil(G.sitePer / 45) + ceil(G.park / 40) + G.F * 2, "المداخل والممرات والمحيط والمواقف", "cbahi", "cctv");
  add("lc_nvr", "lc", "كاميرات المراقبة", "مسجلات شبكية NVR 32 قناة مع أقراص لتخزين 30 يوما", "32-ch NVR with 30-day storage", "عدد", (G) => ceil((8 + G.corr / 30 + G.sitePer / 45 + G.park / 40 + G.F * 2) / 32), "مسجل لكل 32 كاميرا", "cbahi", "cctv");
  add("lc_mon", "lc", "كاميرات المراقبة", "شاشات غرفة المراقبة ومحطة التشغيل", "Monitoring room screens and workstation", "طقم", (G) => G.xs ? 0 : 1, "غرفة الأمن", "cbahi", "cctv");
  add("lc_acd", "lc", "التحكم في الدخول", "أبواب تحكم في الدخول بالبطاقات مع الأقفال الكهرومغناطيسية", "Card access controlled doors", "باب", (G) => 8 + G.or + G.icuU * 2 + (G.nicu ? 2 : 0) + (G.lab ? 2 : 0) + ceil(G.gfa / 1500), "الصيدلية والعمليات والعناية والحضانة والسجلات والخوادم", "cbahi", "acs");
  add("lc_spk", "lc", "النداء العام", "سماعات نداء عام سقفية", "PA ceiling speakers", "عدد", (G) => ceil(G.gfa / 60), "سماعة لكل 60 م²", "ihfg", "pa");
  add("lc_paamp", "lc", "النداء العام", "مضخمات ووحدة تحكم النداء العام", "PA amplifiers and controller", "طقم", (G) => 1 + ceil(G.F / 4), "طقم رئيسي", "ihfg", "pa");
  add("lc_tv", "lc", "تلفزيون المرضى", "نقاط تلفزيون للمرضى IPTV", "Patient IPTV points", "نقطة", (G) => G.ward + ceil(G.gfa / 800), "نقطة لكل سرير وصالات الانتظار", "ihfg", "iptv");

  // ---- HVAC
  add("hv_vrf", "hvac", "معدات التكييف", "وحدات تكييف VRF وأجهزة منفصلة مخفية للمناطق العامة شاملة الوحدات الداخلية", "VRF and ducted split systems incl. indoor units", "طن تبريد", (G, S, O) => on(O, "chill") ? 0 : G.trGen, "المناطق العامة 18 م² لكل طن تبريد (مناخ حار)", "sbc501");
  add("hv_chl", "hvac", "معدات التكييف", "مبردات مياه مبردة بالهواء مع المضخات والتحكم", "Air-cooled chillers with pumps and controls", "طن تبريد", (G, S, O) => on(O, "chill") ? R1(G.tr * 1.15) : 0, "الحمل الكلي + 15% احتياطي (N+1)", "vah", "chill");
  add("hv_fcu", "hvac", "معدات التكييف", "وحدات ملف ومروحة FCU", "Fan coil units", "عدد", (G, S, O) => on(O, "chill") ? G.idu : 0, "وحدة لكل 1.8 طن", "vah", "chill");
  add("hv_chwp", "hvac", "معدات التكييف", "تمديدات مياه مبردة معزولة", "Insulated chilled water piping", "م.ط", (G, S, O) => on(O, "chill") ? ceil(G.tr * 6) : 0, "6 م لكل طن", "vah", "chill");
  add("hv_chwv", "hvac", "معدات التكييف", "صمامات وملحقات شبكة المياه المبردة (صمامات موازنة وعزل ومصافي وعدادات حرارة)", "Chilled water valves and accessories (balancing, isolation, strainers, energy meters)", "طقم", (G, S, O) => on(O, "chill") ? G.idu + G.ahu : 0, "طقم لكل وحدة ملف ومروحة ووحدة مناولة هواء", "ashrae", "chill");
  add("hv_chwt", "hvac", "معدات التكييف", "خزان تمدد ومنظومة معالجة كيميائية لشبكة المياه المبردة", "Chilled water expansion tank and chemical dosing", "طقم", (G, S, O) => on(O, "chill") ? 1 : 0, "طقم لكل محطة تبريد", "ashrae", "chill");
  add("hv_ahu", "hvac", "معدات التكييف", "وحدات مناولة هواء خارجي 100% مع فلاتر HEPA للعمليات والعناية والعزل", "100% outdoor-air AHUs with HEPA", "لتر/ث", (G) => G.or * 1000 + G.cath * 900 + G.icu * 100 + G.nicu * 80 + G.iso * 150 + G.pacu * 60 + G.ldr * 250, "تدفق الهواء: 20 تغييرا في الساعة لغرفة العمليات، و6 للعناية والإفاقة، و12 للعزل (ASHRAE 170)", "ashrae");
  add("hv_ahutr", "hvac", "معدات التكييف", "سعة تبريد وحدات المناطق الحرجة", "Critical area cooling capacity", "طن تبريد", (G) => R1(G.trCrit), "8 م² لكل طن للمناطق ذات الهواء الخارجي الكامل", "ashrae");
  add("hv_fau", "hvac", "معدات التكييف", "وحدات هواء نقي مع استرجاع الطاقة للمناطق العامة", "Fresh air units with energy recovery", "عدد", (G) => G.gfa < 1000 && !G.isHosp ? 0 : (G.F * max(1, G.comp)), "وحدة لكل دور ومنطقة", "sbc501");
  add("hv_duct", "hvac", "مجاري الهواء", "مجاري هواء من الصاج المجلفن مع الحوامل", "Galvanised steel ductwork", "م²", (G) => ceil(G.tr * 7), "7 م² لكل طن تبريد", "vah");
  add("hv_dins", "hvac", "مجاري الهواء", "عزل حراري لمجاري الهواء", "Duct insulation", "م²", (G) => ceil(G.tr * 7 * 0.85), "85% من المجاري", "sbc501");
  add("hv_diff", "hvac", "مجاري الهواء", "فتحات تكييف وشبكات تهوية", "Diffusers and grilles", "عدد", (G) => ceil(G.gfa / 14), "فتحة لكل 14 م²", "sbc501");
  add("hv_hepa", "hvac", "مجاري الهواء", "فتحات تزويد بفلاتر HEPA طرفية للعمليات والعزل", "Terminal HEPA supply diffusers", "عدد", (G) => G.or * 6 + G.iso * 2 + G.cath * 4 + (G.icu ? G.icuU * 2 : 0), "6 لكل غرفة عمليات (ASHRAE 170)", "ashrae");
  add("hv_dmp", "hvac", "مجاري الهواء", "بوابات حريق ودخان", "Fire and smoke dampers", "عدد", (G) => G.xs ? 2 : (G.comp * G.F * 4 + G.F * 4), "عند فواصل الحريق والدخان", "sbc801");
  add("hv_exf", "hvac", "التهوية", "مراوح شفط لدورات المياه والغرف المتسخة والعزل", "Exhaust fans", "عدد", (G) => (ceil(G.toilets / 6) + G.iso + G.nu * 2 + 6) - (G.xs ? 4 : 0), "دورات المياه والعزل والغرف المتسخة", "ashrae");
  add("hv_kexh", "hvac", "التهوية", "نظام شفط مطبخ مع الهود ووحدة الهواء البديل", "Kitchen hood exhaust and make-up air", "طقم", (G) => G.isHosp ? 1 : 0, "المطبخ المركزي", "sbc501");
  add("hv_plant", "hvac", "التهوية", "مراوح تهوية غرف المولدات والمحولات والمضخات والضواغط", "Plant room ventilation fans (generators, transformers, pumps, compressors)", "عدد", (G) => G.xs ? 3 : (6 + G.tx * 2), "مروحة تزويد وأخرى شفط لكل غرفة معدات رئيسية", "sbc501");
  add("hv_stair", "hvac", "التهوية", "مراوح ضغط السلالم مع مجاري الهواء ولوحات التحكم", "Stair pressurisation fans with ductwork and controls", "عدد", (G) => G.F > 3 ? G.stairs : 0, "مروحة لكل سلم هروب في المباني فوق ثلاثة أدوار", "sbc801");
  add("hv_cond", "hvac", "التهوية", "تمديدات صرف التكثيف", "Condensate drain piping", "م.ط", (G) => G.idu * 8, "8 م لكل وحدة داخلية", "sbc501");
  add("hv_ctrl", "hvac", "التحكم", "منظمات حرارة وحساسات وضغط فرقي للغرف الحرجة", "Thermostats, sensors and room pressure monitors", "عدد", (G) => G.idu + G.or + G.iso + G.icuU * 2, "منظم لكل منطقة ومراقب ضغط للعمليات والعزل", "ashrae");
  add("hv_bms", "hvac", "التحكم", "نظام إدارة المبنى BMS بالنقاط والبرمجيات", "Building management system", "نقطة", (G) => G.ahu * 30 + G.F * 40 + G.lifts * 4 + 120, "نقاط المراقبة والتحكم للمعدات", "vah", "bms");
  add("hv_tab", "hvac", "التحكم", "اختبار وموازنة الهواء والمياه وتشغيل الأنظمة", "Testing, adjusting and balancing", "م²", (G) => G.gfa, "كامل المساحة", "ashrae");

  // ---- plumbing
  add("pl_wc", "plb", "الأدوات الصحية", "مراحيض إفرنجية كاملة مع الخزان أو صمام الدفق", "WC suites complete", "عدد", (G) => G.toilets, "دورة مياه لكل غرفة مرضى + العامة + الموظفين (منظمة الصحة العالمية: مرحاض لكل 10 أسرة كحد أدنى)", "who");
  add("pl_wb", "plb", "الأدوات الصحية", "مغاسل أيدي مع خلاطات بالحساس أو الكوع", "Hand wash basins with sensor or elbow mixers", "عدد", (G) => G.wb, "مغسلة في كل دورة مياه وكل غرفة مرضى وعيادة (FGI)", "fgi");
  add("pl_sh", "plb", "الأدوات الصحية", "دشات كاملة مع خلاط حراري", "Showers with thermostatic mixers", "عدد", (G) => G.showers, "دش لكل غرفة مرضى + غرف تبديل العمليات", "who");
  add("pl_scrub", "plb", "الأدوات الصحية", "أحواض غسيل جراحي ستانلس ستيل بالحساس", "Stainless steel surgical scrub troughs", "عدد", (G) => G.or * 2 + G.ldr + G.cath, "حوضان لكل غرفة عمليات", "fgi");
  add("pl_sluice", "plb", "الأدوات الصحية", "أحواض الغرف المتسخة وغسالات أواني المرضى", "Sluice sinks and bedpan washers", "عدد", (G) => G.nu + G.icuU + (G.er ? 1 : 0) + (G.ldr ? 1 : 0), "غرفة متسخة لكل وحدة تمريض", "fgi");
  add("pl_sink", "plb", "الأدوات الصحية", "أحواض مطابخ الأقسام والمختبر", "Pantry and laboratory sinks", "عدد", (G) => G.nu + G.lab * 3 + 4, "مطبخ لكل وحدة تمريض والمختبرات", "cap");
  add("pl_eye", "plb", "الأدوات الصحية", "غسالات عيون ودش طوارئ للمختبرات", "Emergency eyewash and shower stations", "عدد", (G) => G.lab * 2 + (G.isHosp ? 2 : 0), "مطلوبة في المختبرات (CAP)", "cap");
  add("pl_fd", "plb", "الأدوات الصحية", "صفايات أرضية", "Floor drains", "عدد", (G) => G.toilets + G.showers + G.nu, "في دورات المياه والدشات والغرف المتسخة", "sbc701");
  add("pl_wsp", "plb", "التمديدات", "تمديدات تغذية مياه باردة وساخنة PPR مع العزل", "PPR hot and cold water supply piping", "م.ط", (G) => (G.toilets + G.wb + G.showers + G.or * 2) * 12, "12 م لكل أداة صحية", "sbc701");
  add("pl_drn", "plb", "التمديدات", "تمديدات صرف داخلية uPVC مع التهوية", "uPVC soil, waste and vent piping", "م.ط", (G) => (G.toilets + G.wb + G.showers + G.or * 2) * 10, "10 م لكل أداة صحية", "sbc701");
  add("pl_rwp", "plb", "التمديدات", "مزاريب ومواسير صرف مياه الأمطار", "Roof drains and rainwater pipes", "م.ط", (G) => ceil(G.A0 / 150) * (G.F * G.fh + 6), "مزراب لكل 150 م² من السطح", "sbc701");
  add("pl_mh", "plb", "التمديدات", "غرف تفتيش خرسانية مع الأغطية", "RC inspection chambers with covers", "عدد", (G) => ceil(G.Pm / 20) + 4, "كل 20 م من محيط المبنى", "sbc701");
  add("pl_extd", "plb", "التمديدات", "مواسير صرف خارجية حتى خزان التحليل", "External drainage pipes to septic tank", "م.ط", (G) => ceil(G.Pm * 1.2 + 40), "حول المبنى وإلى الخزان أو محطة المعالجة", "sbc701");
  add("pl_valv", "plb", "التمديدات", "صمامات عزل وعدادات مياه فرعية للأدوار والأقسام", "Isolation valves and sub-meters for floors and departments", "عدد", (G) => G.F * 4 + G.nu * 2 + 10, "عزل كل دور وكل وحدة تمريض", "sbc701");
  add("pl_grease", "plb", "التمديدات", "مصيدة شحوم لصرف المطبخ المركزي", "Grease interceptor for the central kitchen", "عدد", (G) => G.isHosp ? 1 : 0, "قبل الربط على شبكة الصرف الخارجية", "sbc701");
  add("pl_neut", "plb", "التمديدات", "خزان تعادل كيميائي لصرف المختبرات", "Laboratory waste neutralisation tank", "عدد", (G) => G.lab ? 1 : 0, "عند وجود مختبر", "sbc701");
  add("pl_whtr", "plb", "المياه الساخنة", "سخانات مياه كهربائية 80 لتر", "Electric water heaters 80 L", "عدد", (G, S, O) => on(O, "solarhw") ? 0 : G.showers + G.nu, "سخان لكل دش ومطبخ قسم", "sbc701");
  add("pl_solhw", "plb", "المياه الساخنة", "سخانات مياه شمسية مركزية مع خزانات التخزين والمضخات", "Central solar water heating", "لتر", (G, S, O) => on(O, "solarhw") ? ceil((G.beds * 26.7 * 3 + G.staff * 10) / 100) * 100 : 0, "26.7 لتر لكل سرير في الساعة × 3 ساعات ذروة", "who", "solarhw");
  add("pl_hwr", "plb", "المياه الساخنة", "مضخات إرجاع المياه الساخنة مع خط الإرجاع المعزول", "Hot water return pumps and insulated return line", "طقم", (G, S, O) => on(O, "solarhw") ? 1 : 0, "يحافظ على حرارة المياه عند المخارج البعيدة", "sbc701", "solarhw");
  add("pl_boost", "plb", "المضخات والخزانات", "مجموعة مضخات رفع ضغط بسرعات متغيرة (عاملة واحتياطية)", "Variable speed booster pump set (duty/standby)", "طقم", (G) => 1 + (G.F > 3 ? 1 : 0), "طقم لكل منطقة ضغط", "sbc701");
  add("pl_trans", "plb", "المضخات والخزانات", "مضخات نقل من الخزان الأرضي إلى العلوي", "Transfer pumps", "طقم", (G) => 1, "عاملة واحتياطية", "sbc701");
  add("pl_rtank", "plb", "المضخات والخزانات", "خزانات مياه علوية من البولي إيثيلين أو الألياف الزجاجية", "Roof water tanks", "لتر", (G) => ceil(G.water * 0.5) * 1000, "نصف الاستهلاك اليومي", "who");
  add("pl_treat", "plb", "المضخات والخزانات", "منظومة معالجة مياه (ترشيح وتيسير وتعقيم بالأشعة فوق البنفسجية)", "Water treatment (filtration, softening, UV)", "م³ يوميا", (G) => ceil(G.water), "سعة الاستهلاك اليومي", "who");
  add("pl_ro", "plb", "المضخات والخزانات", "منظومة تحلية بالتناضح العكسي لغسيل الكلى مع الحلقة", "RO plant and loop for haemodialysis", "طقم", (G) => G.dial ? 1 : 0, "مطلوبة عند وجود غسيل كلوي", "ihfg");

  // ---- medical gases (FGI Table 2.1-3, NFPA 99)
  const o2 = G => G.ward + G.icu * 3 + G.nicu * 3 + G.or * 2 + G.pacu + G.er + G.resus * 2 + G.ldr * 2 + G.endo * 2 + G.dial + G.cath * 2 + G.ct + G.mri + G.nur;
  const vac = G => G.ward + G.icu * 3 + G.nicu * 3 + G.or * 3 + G.pacu * 3 + G.er + G.resus * 3 + G.ldr * 2 + G.endo * 3 + G.dial + G.cath * 2 + G.ct + G.mri + G.nur;
  const ma = G => G.icu + G.nicu + G.or + G.pacu + G.er + G.resus + G.ldr + G.endo + G.cath + G.nur;
  add("mg_o2", "mgs", "المخارج", "مخارج أكسجين جدارية أو في وحدات رأس السرير", "Oxygen terminal units", "عدد", o2, "سرير التنويم 1، العناية 3، العمليات 2، الإفاقة 1 (FGI الجدول 2.1-3)", "fgi");
  add("mg_vac", "mgs", "المخارج", "مخارج شفط طبي", "Medical vacuum terminal units", "عدد", vac, "سرير التنويم 1، العناية 3، العمليات 3، الإفاقة 3", "fgi");
  add("mg_ma", "mgs", "المخارج", "مخارج هواء طبي 4 بار", "Medical air terminal units", "عدد", ma, "العناية والعمليات والإفاقة والطوارئ", "fgi");
  add("mg_n2o", "mgs", "المخارج", "مخارج أكسيد النيتروز", "Nitrous oxide terminal units", "عدد", (G) => G.or + G.ldr, "غرف العمليات والولادة", "nfpa99");
  add("mg_agss", "mgs", "المخارج", "مخارج سحب الغازات المخدرة AGSS", "Anaesthetic gas scavenging terminals", "عدد", (G) => G.or + G.cath, "غرفة العمليات", "fgi");
  add("mg_bhu", "mgs", "المخارج", "وحدات رأس السرير الأفقية مع الإنارة والمآخذ", "Horizontal bedhead units", "م.ط", (G) => (G.ward + G.pacu + G.er) * 1.8, "1.8 م لكل سرير", "ihfg");
  add("mg_o2src", "mgs", "مصادر الغازات", "مولد أكسجين PSA طبي مع الضاغط والمجفف والخزان", "Medical PSA oxygen generator", "م³/ساعة", (G, S, O) => on(O, "psa") && G.beds >= 30 ? R1(max(10, o2(G) * 10 * 0.2 * 60 / 1000)) : 0, "مخارج الأكسجين × 10 لتر/د × معامل التزامن 20% (HTM 02-01)", "nfpa99", "psa");
  add("mg_man", "mgs", "مصادر الغازات", "مشعب أسطوانات آلي مزدوج للأكسجين والنيتروز", "Automatic duplex cylinder manifolds", "عدد", (G) => (o2(G) > 0 ? 1 : 0) + (G.or ? 1 : 0), "مصدر احتياطي (NFPA 99)", "nfpa99");
  add("mg_comp", "mgs", "مصادر الغازات", "محطة ضواغط هواء طبي مزدوجة مع المجففات والفلاتر", "Duplex medical air compressor plant", "طقم", (G) => ma(G) > 0 ? 1 : 0, "عاملة واحتياطية", "nfpa99");
  add("mg_vacp", "mgs", "مصادر الغازات", "محطة مضخات شفط طبي مزدوجة", "Duplex medical vacuum plant", "طقم", (G) => vac(G) > 0 ? 1 : 0, "عاملة واحتياطية", "nfpa99");
  add("mg_agssp", "mgs", "مصادر الغازات", "وحدة سحب الغازات المخدرة المركزية", "AGSS plant", "طقم", (G) => G.or ? 1 : 0, "عند وجود غرف عمليات", "nfpa99");
  add("mg_zvb", "mgs", "التحكم والإنذار", "صناديق صمامات المناطق", "Zone valve boxes", "عدد", (G) => G.nu + G.icuU + G.or + (G.er ? 1 : 0) + (G.ldr ? 1 : 0) + (G.pacu ? 1 : 0) + (G.nicu ? 1 : 0), "صندوق لكل منطقة وغرفة عمليات", "nfpa99");
  add("mg_alm", "mgs", "التحكم والإنذار", "لوحات إنذار المناطق والإنذار الرئيسي", "Area and master alarm panels", "عدد", (G) => G.nu + G.icuU + (G.or ? 1 : 0) + (G.er ? 1 : 0) + (G.nicu ? 1 : 0) + 2, "إنذار لكل منطقة ولوحتان رئيسيتان", "nfpa99");
  add("mg_pipe", "mgs", "التمديدات", "تمديدات نحاس طبي منظف للأكسجين مع اللحام بالنيتروجين", "Medical-grade copper piping", "م.ط", (G) => (o2(G) + vac(G) + ma(G)) * 9, "9 م لكل مخرج", "nfpa99");

  // ---- fire fighting
  add("ff_spk", "ff", "الرشاشات", "رشاشات مياه آلية (مخفية في المناطق السريرية)", "Automatic sprinklers (concealed in clinical areas)", "عدد", (G) => G.nosp ? 0 : ceil(G.gfa / 12), "رشاش لكل 12 م² (خطر خفيف NFPA 13)", "sbc801");
  add("ff_spipe", "ff", "الرشاشات", "تمديدات رشاشات من الحديد الأسود مع الدهان", "Black steel sprinkler piping", "م.ط", (G) => G.nosp ? 0 : ceil(G.gfa / 12 * 3.2), "3.2 م لكل رشاش", "sbc801");
  add("ff_zcv", "ff", "الرشاشات", "محطات تحكم المناطق مع حساس التدفق", "Zone control valve stations", "عدد", (G) => G.nosp ? 0 : (G.F * G.comp), "محطة لكل منطقة دخان لكل دور", "sbc801");
  add("ff_hose", "ff", "الخراطيم", "صناديق خراطيم حريق كاملة", "Fire hose cabinets", "عدد", (G) => ceil(G.gfa / 700) + G.F, "تغطية 30 م", "sbc801");
  add("ff_lv", "ff", "الخراطيم", "صمامات الدفاع المدني في السلالم", "Landing valves in stairs", "عدد", (G) => G.F > 1 ? G.stairs * G.F : 0, "صمام لكل سلم في كل دور (NFPA 14)", "sbc801");
  add("ff_fdc", "ff", "الخراطيم", "وصلة الدفاع المدني ومحبس الحريق الخارجي", "Fire department connection and hydrants", "عدد", (G) => G.nosp ? 0 : (1 + ceil(G.sitePer / 150)), "وصلة + حنفيات خارجية", "sbc801");
  add("ff_pump", "ff", "المضخات", "مجموعة مضخات حريق (كهربائية وديزل ومضخة ضغط) مع اللوحات", "Fire pump set (electric, diesel, jockey)", "طقم", (G) => 1, "NFPA 20", "sbc801");
  add("ff_pipe", "ff", "المضخات", "الخطوط الرئيسية والصواعد لشبكة الحريق", "Fire mains and risers", "م.ط", (G) => G.xs ? ceil(G.Pm * 1.1 + 30) : (ceil(G.Pm * 1.3 + G.F * G.fh * G.stairs + 80)), "الخط الحلقي والصواعد", "sbc801");
  add("ff_ext", "ff", "الطفايات", "طفايات يدوية (بودرة وثاني أكسيد الكربون)", "Portable extinguishers", "عدد", (G) => ceil(G.gfa / 150) + 10, "طفاية لكل 150 م²", "sbc801");
  add("ff_kitch", "ff", "الطفايات", "نظام إطفاء بالكيماويات الرطبة لهود المطبخ", "Wet chemical kitchen hood system", "طقم", (G) => G.isHosp ? 1 : 0, "المطبخ المركزي", "sbc801");
  add("ff_clean", "ff", "الطفايات", "نظام إطفاء بالغاز النظيف لغرف الخوادم والكهرباء", "Clean agent system for server and electrical rooms", "م³", (G) => R1(80 + G.F * 30), "حجم غرف الخوادم والكهرباء الرئيسية", "sbc801", "clean");

  // ---- lifts
  add("vt_bed", "vt", "المصاعد", "مصاعد أسرة ونقالات 1600 كغ", "Bed and stretcher lifts 1600 kg", "عدد", (G) => G.F > 1 && G.isHosp ? (G.beds < 60 ? 1 : max(2, ceil(G.beds / 100) + 1)) : 0, "مصعد أسرة للمستشفى الصغير، ومصعدان على الأقل من 60 سريرا (FGI و HTM 08-02)", "fgi");
  add("vt_pass", "vt", "المصاعد", "مصاعد ركاب 1000 كغ", "Passenger lifts 1000 kg", "عدد", (G) => G.F > 1 && !(G.isHosp && G.beds < 60) ? max(1, ceil(G.gfa / 6000)) : 0, "مصعد لكل 6000 م²، ومصعد الأسرة يخدم الركاب في المستشفى الصغير", "fgi");
  add("vt_serv", "vt", "المصاعد", "مصعد خدمات ونقل المواد", "Service lift", "عدد", (G) => G.F > 1 && G.beds >= 100 ? 1 : 0, "فصل حركة النظيف والمتسخ", "fgi");
  add("vt_stop", "vt", "المصاعد", "توقفات إضافية فوق دورين", "Additional landings above two", "توقف", (G) => G.lifts * max(0, G.F - 2), "عدد المصاعد × الأدوار الزائدة", "fgi");

  // ---- imaging site preparation (vendor pre-installation manuals)
  add("img_mri", "img", "غرف الأجهزة", "غرفة الرنين المغناطيسي: قفص ترددات راديوية ودرع مغناطيسي وأنبوب تفريغ الهيليوم", "MRI suite: RF cage, magnetic shielding, quench pipe", "غرفة", (G) => G.mri, "حسب دليل ما قبل التركيب للجهاز", "pim");
  add("img_mrich", "img", "غرف الأجهزة", "مبرد مخصص وتكييف دقيق لغرفة معدات الرنين", "Dedicated chiller and precision cooling, MRI", "غرفة", (G) => G.mri, "مبرد 18 ك.واط حسب الدليل", "pim");
  add("img_ct", "img", "غرف الأجهزة", "تجهيز غرفة الأشعة المقطعية: تبطين رصاص وزجاج رصاصي ولوحة تغذية مخصصة", "CT room: lead lining, lead glass, dedicated power", "غرفة", (G) => G.ct, "حسب دراسة الحماية الإشعاعية", "pim");
  add("img_xr", "img", "غرف الأجهزة", "تجهيز غرف الأشعة السينية والماموجرام: تبطين رصاص وأبواب رصاصية", "X-ray rooms: lead lining and lead doors", "غرفة", (G) => G.xray, "غرفة لكل جهاز أشعة ثابت", "pim");
  add("img_cath", "img", "غرف الأجهزة", "تجهيز معمل القسطرة: تبطين رصاص وهيكل تعليق سقفي", "Cath lab: lead lining and ceiling support structure", "غرفة", (G) => G.cath, "حسب دليل الجهاز", "pim");

  // ---- external works
  add("ex_clear", "ext", "تجهيز الموقع", "تنظيف الموقع وإزالة المخلفات والتسوية", "Site clearance and grading", "م²", (G) => G.site, "مساحة الموقع (نسبة بناء 35%)", "team");
  add("ex_fence", "ext", "الأسوار والبوابات", "سور خارجي بارتفاع 2.4 م مع الأساسات والأعمدة", "Boundary wall 2.4 m complete", "م.ط", (G) => ceil(G.sitePer), "محيط الموقع", "team");
  add("ex_gate", "ext", "الأسوار والبوابات", "بوابات حديدية آلية للمداخل", "Automatic steel gates", "عدد", (G) => G.isHosp ? 3 : 1, "مدخل رئيسي وطوارئ وخدمات", "team");
  add("ex_guard", "ext", "الأسوار والبوابات", "غرف حراسة جاهزة مع التجهيزات", "Guard houses", "عدد", (G) => G.isHosp ? 2 : 1, "عند البوابات", "team");
  add("ex_asph", "ext", "الطرق والمواقف", "طرق ومواقف أسفلتية على طبقة أساس", "Asphalt roads and parking on base course", "م²", (G) => ceil(G.park * 28 + G.site * 0.08), "عدد المواقف × 28 م² + الطرق الداخلية", "team");
  add("ex_kerb", "ext", "الطرق والمواقف", "بردورات خرسانية", "Precast kerbs", "م.ط", (G) => ceil(Math.sqrt(G.park * 28 + G.site * 0.08) * 6), "حدود الطرق والمواقف", "team");
  add("ex_inter", "ext", "الطرق والمواقف", "بلاط متداخل للممرات والساحات", "Interlocking pavers", "م²", (G) => ceil(G.site * 0.12), "12% من الموقع", "team");
  add("ex_canopy", "ext", "الطرق والمواقف", "مظلات المدخل الرئيسي والإسعاف", "Entrance and ambulance canopies", "م²", (G) => G.isHosp ? (G.beds >= 60 ? 260 : 130) : 40, "المدخل الرئيسي ومنطقة الإسعاف", "fgi");
  add("ex_land", "ext", "التشجير", "تشجير وتنسيق حدائق مع شبكة الري بالتنقيط", "Landscaping with drip irrigation", "م²", (G) => ceil(G.site * 0.15), "15% من الموقع", "team");
  add("ex_storm", "ext", "الشبكات الخارجية", "تصريف مياه الأمطار بالقنوات والمصافي", "Storm water drainage", "م.ط", (G) => ceil(G.sitePer * 0.6), "قنوات حول الطرق", "sbc701");
  add("ex_wnet", "ext", "الشبكات الخارجية", "شبكة مياه خارجية وحنفيات حريق", "External water network", "م.ط", (G) => ceil(G.sitePer * 0.6), "من الخزان إلى المبنى والحدائق", "sbc701");
  add("ex_conn", "ext", "الشبكات الخارجية", "توصيل الخدمات العامة (كهرباء ومياه وصرف واتصالات)", "Utility connections", "طقم", (G) => 4, "أربع توصيلات", "team");
  add("ex_waste", "ext", "المباني الخدمية", "غرفة تخزين النفايات الطبية المؤقتة المبردة", "Refrigerated medical waste store", "م²", (G) => G.isHosp ? ceil(20 + G.beds * 0.1) : 8, "منظمة الصحة العالمية: الإدارة الآمنة للنفايات", "who");
  add("ex_sub", "ext", "المباني الخدمية", "مبنى المحطة الكهربائية والمولدات والخزانات", "Substation, generator and tank building", "م²", (G) => ceil(60 + G.kva / 25), "حسب عدد المحولات والمولدات", "sbc401");

  // ---- sewage treatment, water source and medical waste (site utilities)
  add("ex_stp", "ext", "معالجة الصرف الصحي", "محطة معالجة صرف صحي مدمجة (MBBR أو MBR) شاملة التشغيل والتحكم", "Packaged sewage treatment plant (MBBR/MBR)", "م³ يوميا", (G, S, O) => O.stp ? max(20, G.sewage) : 0, "80% من الاستهلاك اليومي للمياه، بمعالجة ثلاثية لإعادة الاستخدام في الري", "who", "stp");
  add("ex_stpeq", "ext", "معالجة الصرف الصحي", "خزان موازنة خرساني مغطى أمام المحطة", "RC equalisation tank", "م³ سعة", (G, S, O) => O.stp ? ceil(max(20, G.sewage) * 0.5) : 0, "نصف التدفق اليومي", "sbc701", "stp");
  add("ex_stpre", "ext", "معالجة الصرف الصحي", "خزان المياه المعالجة ومضخات الري وشبكة إعادة الاستخدام", "Treated effluent storage and irrigation reuse", "م³ يوميا", (G, S, O) => O.stp ? max(20, G.sewage) : 0, "سعة يوم واحد من المياه المعالجة", "who", "stp");
  add("ex_stpsl", "ext", "معالجة الصرف الصحي", "خزان الحمأة ومظلة المحطة وغرفة التحكم", "Sludge holding tank, plant shelter and control room", "طقم", (G, S, O) => O.stp ? 1 : 0, "طقم لكل محطة", "sbc701", "stp");
  add("ex_well", "ext", "مصدر المياه", "حفر بئر ارتوازي مع التبطين والتصفية والاختبار", "Drilled borehole with casing, screen and test pumping", "م.ط", (G, S, O) => O.well ? G.wellDepth * (G.beds >= 150 ? 2 : 1) : 0, "عمق 150 م افتراضيا، وبئران من 150 سريرا (بئر احتياطي)", "who", "well");
  add("ex_wellp", "ext", "مصدر المياه", "مضخة غاطسة للبئر مع لوحة التحكم والكابلات والخط الناقل", "Submersible borehole pump set with panel and rising main", "طقم", (G, S, O) => O.well ? (G.beds >= 150 ? 2 : 1) : 0, "مضخة لكل بئر", "who", "well");
  add("ex_wellh", "ext", "مصدر المياه", "غرفة رأس البئر والسور الواقي", "Well head chamber and protective enclosure", "عدد", (G, S, O) => O.well ? (G.beds >= 150 ? 2 : 1) : 0, "منطقة حماية صحية حول البئر (منظمة الصحة العالمية)", "who", "well");
  add("ex_bwro", "ext", "مصدر المياه", "محطة تحلية مياه الآبار بالتناضح العكسي مع المعالجة الأولية والتعقيم", "Brackish water RO plant with pre-treatment and disinfection", "م³ يوميا", (G, S, O) => O.bwro ? ceil(G.water) : 0, "سعة الاستهلاك اليومي", "who", "bwro");
  add("ex_brine", "ext", "مصدر المياه", "التخلص من مياه الرجيع (حوض تبخير أو بئر حقن)", "Brine disposal (evaporation pond or injection)", "م³ يوميا", (G, S, O) => O.bwro ? ceil(G.water * 0.35) : 0, "35% من المياه الداخلة للمحطة", "who", "bwro");
  add("ex_wtu", "ext", "النفايات الطبية", "وحدة معالجة نفايات معدية بالتعقيم والتقطيع (Autoclave و Shredder)", "Infectious waste autoclave and shredder unit", "كغ يوميا", (G, S, O) => O.wtu && G.beds >= 50 ? G.wasteKg : 0, "0.5 كغ نفايات معدية لكل سرير يوميا (منظمة الصحة العالمية)", "who", "wtu");
  add("ex_wtub", "ext", "النفايات الطبية", "مبنى وحدة المعالجة مع منطقة الاستقبال والغسيل والتخزين", "Waste treatment building with reception, wash-down and storage", "م²", (G, S, O) => O.wtu && G.beds >= 50 ? ceil(60 + G.wasteKg * 0.15) : 0, "حسب سعة الوحدة", "who", "wtu");
  add("ex_sharps", "ext", "النفايات الطبية", "حفرة آمنة للأدوات الحادة والمخلفات التشريحية", "Sharps and anatomical waste pit", "عدد", (G) => G.isHosp ? 1 : 0, "منظمة الصحة العالمية: الإدارة الآمنة لنفايات الرعاية الصحية", "who");
  // ---- radiotherapy (vendor pre-installation manuals, NCRP 151 / IAEA SRS 47 shielding)
  add("img_linac", "img", "العلاج الإشعاعي", "مخبأ معجل خطي (LINAC Bunker) بخرسانة سماكة حتى 2.5 م مع المتاهة والباب المدرع والتكييف والكهرباء المخصصة", "LINAC bunker: shielding concrete, maze, shielded door, dedicated HVAC and power", "مخبأ", (G) => G.linac, "مخبأ لكل جهاز، تحسب السماكة من دراسة الحماية الإشعاعية (NCRP 151)", "pim");
  add("img_ctsim", "img", "العلاج الإشعاعي", "غرفة جهاز المحاكاة المقطعية (CT Simulator) مع الليزر والتبطين", "CT simulator room with lasers and shielding", "غرفة", (G) => G.linac ? 1 : 0, "غرفة لكل قسم علاج إشعاعي", "pim");
  add("img_brachy", "img", "العلاج الإشعاعي", "غرفة العلاج الإشعاعي الموضعي (Brachytherapy) مع التدريع", "HDR brachytherapy treatment room", "غرفة", (G) => G.linac >= 2 ? 1 : 0, "غرفة عند وجود جهازين فأكثر", "pim");
  // ---- site security (Yemen)
  add("ex_rblk", "ext", "الحماية الأمنية", "حواجز طرق هيدروليكية مضادة لاقتحام المركبات عند البوابات", "Hydraulic anti-ram road blockers at gates", "عدد", (G, S, O) => O.sec && O.rblk ? (G.isHosp ? 4 : 2) : 0, "حاجزان لكل بوابة رئيسية", "team", "sec");
  add("ex_boll", "ext", "الحماية الأمنية", "أعمدة حماية ثابتة أمام المداخل والواجهات المكشوفة", "Fixed security bollards", "عدد", (G, S, O) => O.sec ? ceil(G.isHosp ? 40 + G.Pm / 20 : 12) : 0, "كل 1.5 م أمام المداخل والمظلات", "team", "sec");
  add("ex_razor", "ext", "الحماية الأمنية", "أسلاك شائكة حلزونية أعلى السور", "Razor wire topping on boundary wall", "م.ط", (G, S, O) => O.sec ? ceil(G.sitePer) : 0, "محيط الموقع", "team", "sec");
  add("ex_xray", "ext", "الحماية الأمنية", "بوابة كشف معادن وجهاز فحص حقائب عند المدخل الرئيسي", "Walk-through metal detector and baggage X-ray at main entrance", "طقم", (G, S, O) => O.sec && G.beds >= 50 ? 1 : 0, "المدخل الرئيسي للزوار", "team", "sec");
  // ---- pre-design investigations
  add("pre_geo", "pre", "الدراسات الأولية", "جسات التربة حتى عمق 15 م مع الاختبارات المعملية وتقرير التربة", "Geotechnical boreholes to 15 m with lab tests and report", "جسة", (G) => max(3, ceil(G.A0 / 400)), "جسة لكل 400 م² من المسقط، ثلاث جسات على الأقل (SBC 303)", "sbc301");
  add("pre_topo", "pre", "الدراسات الأولية", "الرفع المساحي الطبوغرافي للموقع", "Topographic survey of the site", "م²", (G) => ceil(G.site), "مساحة الموقع", "team");
  add("pre_hydro", "pre", "الدراسات الأولية", "دراسة هيدروجيولوجية وتحليل مياه البئر", "Hydrogeological study and water quality testing", "دراسة", (G, S, O) => O.well ? 1 : 0, "قبل حفر البئر", "who", "well");

  // ---- preliminaries (percent of the works of the building and the site)
  add("pre_site", "pre", "متطلبات عامة", "تجهيز الموقع ومكاتب المهندسين والخدمات المؤقتة وإزالتها", "Site establishment and temporary facilities", "%", (G) => [2.5, 3, 4.5][G.lv], "2.5% و3% و4.5% من قيمة الأعمال حسب المستوى", "team");
  add("pre_ins", "pre", "متطلبات عامة", "التأمينات والضمانات البنكية", "Insurances and bonds", "%", (G) => [1.2, 1.5, 2][G.lv], "1.2% و1.5% و2% من قيمة الأعمال حسب المستوى", "team");
  add("pre_hse", "pre", "متطلبات عامة", "الصحة والسلامة المهنية والأمن بالموقع", "Health, safety and site security", "%", (G) => [0.8, 1, 1.5][G.lv], "0.8% و1% و1.5% من قيمة الأعمال حسب المستوى", "team");
  add("pre_test", "pre", "متطلبات عامة", "الاختبارات والتشغيل التجريبي واستلام الأنظمة", "Testing and commissioning", "%", (G) => [1.2, 1.5, 1.5][G.lv], "1.2% و1.5% من قيمة الأعمال حسب المستوى", "cbahi");
  add("pre_bwic", "pre", "متطلبات عامة", "أعمال الإنشاءات المرتبطة بالأنظمة (فتحات وقواعد معدات وتنسيق)", "Builders work in connection with services", "%", (G) => [1, 1.5, 1.5][G.lv], "1% و1.5% من قيمة الأعمال", "team");
  add("pre_doc", "pre", "متطلبات عامة", "مخططات التنفيذ وكما نفذ وأدلة التشغيل والتدريب", "Shop drawings, as-builts, O&M manuals and training", "%", (G) => [0.8, 1, 1.5][G.lv], "0.8% و1% و1.5% من قيمة الأعمال حسب المستوى", "team");

  // systems priced in the equipment bill: the works bill leaves them out when the facility has them there (works item: equipment item)
  const IN_EQ = { pl_ro: "ro", lc_ncbed: "ncall", lc_ncpull: "ncall", lc_ncdome: "ncall", lc_ncmst: "ncall", lc_ncblue: "ncall", lc_sw: "net", lc_core: "net", lc_ap: "net" };
  const FIT = ["أعمال نجارة ثابتة: خزائن الغرف والعيادات ومناضد المغاسل والمختبرات", "Fixed joinery: room and clinic cabinets, wash and laboratory benches", "خزائن الغرف والعيادات والمختبرات، والكاونترات في جدول التجهيز"];
  // central plant: the set is counted whole and its price follows the capacity factor of the building (G.sf)
  const SIZED = ["ele_mdb", "hv_chwt", "hv_kexh", "pl_hwr", "pl_boost", "pl_trans", "pl_ro", "mg_comp", "mg_vacp", "mg_agssp", "ff_pump", "ex_conn"];
  const ITEM = Object.fromEntries(IT.map(i => [i.id, i]));

  // ---------------------------------------------------------------- build
  // A.works = { rates: {id: [low, mid, high]}, ... } loaded from the server
  // ov = { opt: {...}, geo: {floors, fh, rock, soilrep, impfill, depth}, q: {id: qty}, p: {id: price}, off: [ids] }
  function options(lv, ov) {
    const O = {};
    Object.keys(OPTS).forEach(k => { O[k] = ov && ov.opt && ov.opt[k] != null ? ov.opt[k] : OPTS[k].def[lv]; });
    return O;
  }
  const BASIC_OUT = ["arc_dherm", "arc_cold", "mg_ma", "mg_n2o", "hv_kexh", "ff_kitch", "pl_grease"];   // parts of a full hospital that the basic rural model does not have
  function build(t, n, area, lv, A, ov) {
    ov = ov || {};
    lv = Math.max(0, Math.min(2, lv | 0));
    const O = options(lv, ov);
    const geo = Object.assign({}, ov.geo || {}, { rock: (ov.geo && ov.geo.rock != null) ? ov.geo.rock : O.rock, soilrep: (ov.geo && ov.geo.soilrep != null) ? ov.geo.soilrep : O.soilrep, impfill: (ov.geo && ov.geo.impfill != null) ? ov.geo.impfill : O.impfill });
    const G = geom(t, n, area, lv, geo);
    G.lifts = 0;
    G.sf = Math.max(0.35, Math.min(1, G.gfa / 5000));                  // capacity factor for central plant in small buildings
    if (!(ov.opt && ov.opt.chill != null) && G.gfa > 20000) O.chill = 1;   // large hospitals: central chilled water plant
    if (!(ov.opt && ov.opt.stp != null) && G.beds < 50) O.stp = 0;          // small facilities: septic tank and soakaway
    if (!(ov.opt && ov.opt.wtu != null) && G.beds < 50) O.wtu = 0;
    // small buildings leave out the large hospital systems, and small outpatient centres take water from the network; every option can be switched on
    if (G.lt) ["bms", "acs", "clean", "orpan", "pa"].concat(G.xs && !G.isHosp ? ["well", "bwro"] : []).forEach(k => { if (!(ov.opt && ov.opt[k] != null)) O[k] = 0; });
    O.rblk = !G.lt || (ov.opt && ov.opt.sec) ? 1 : 0;   // hydraulic blockers from 3000 m2, or when security works are chosen by hand
    // basic rural hospital: no site security works, medical IT panels or reverse osmosis unless switched on
    if (t.en === "Basic Rural Hospital") ["sec", "ips", "bwro", "stone"].forEach(k => { if (!(ov.opt && ov.opt[k] != null)) O[k] = 0; });
    G.gens = stdGen(G.essKva);
    const S = struct(G);
    const rates = (A && A.works && A.works.rates) || {};
    const lines = [], bq = window.HFCE_BOQ ? window.HFCE_BOQ.build(t, n, null) : null, eq = new Set(bq ? bq.lines.map(l => l.id) : []);
    G.eqCount = eq.has("nstat"); G.eqRecep = eq.has("recep");          // counters of nurse stations and reception come with the furniture
    // lifts first: other quantities depend on the count
    ["vt_bed", "vt_pass", "vt_serv"].forEach(id => { G.lifts += Math.max(0, Math.round(ITEM[id].q(G, S, O))); });
    IT.forEach(it => {
      if (it.u === "%") return;
      if (it.opt && !O[it.opt]) return;
      if (lv < it.tmin) return;
      if (IN_EQ[it.id] && eq.has(IN_EQ[it.id])) return;
      if (t.en === "Basic Rural Hospital" && BASIC_OUT.includes(it.id)) return;
      let q0 = it.q(G, S, O);
      q0 = it.u === "طن" || it.u.startsWith("م") || it.u.startsWith("ك") || it.u === "لتر" ? Math.round(q0 * 10) / 10 : Math.round(q0);
      if (!(q0 > 0)) return;
      const r = rates[it.id];
      const sized = G.sf < 1 && SIZED.includes(it.id), p0 = (r ? Number(r[lv]) || 0 : 0) * (sized ? G.sf : 1);
      const q = ov.q && ov.q[it.id] != null ? Number(ov.q[it.id]) : q0;
      const pOv = ov.p && ov.p[it.id] != null ? Number(ov.p[it.id]) : null;
      const p = pOv != null ? pOv : p0;
      const off = !!(ov.off && ov.off.includes(it.id));
      const fit = it.id === "arc_fit" && G.eqCount && G.eqRecep;
      lines.push({ id: it.id, d: it.d, s: it.s, ar: fit ? FIT[0] : it.ar, en: fit ? FIT[1] : it.en, u: it.u, q0, q, p0, p, amt: off ? 0 : q * p, off, edited: q !== q0 || pOv != null, basis: (fit ? FIT[2] : it.basis) + (sized ? "، بسعة مكافئة لحجم المبنى" : ""), ref: it.ref, missing: !r });
    });
    // preliminaries as a percentage of all other works
    const base = lines.reduce((s, l) => s + l.amt, 0);
    IT.filter(it => it.u === "%").forEach(it => {
      const pct0 = it.q(G, S, O), pct = ov.q && ov.q[it.id] != null ? Number(ov.q[it.id]) : pct0;
      const off = !!(ov.off && ov.off.includes(it.id));
      lines.push({ id: it.id, d: it.d, s: it.s, ar: it.ar, en: it.en, u: "%", q0: pct0, q: pct, p0: base / 100, p: base / 100, amt: off ? 0 : pct * base / 100, off, edited: pct !== pct0, basis: it.basis, ref: it.ref, missing: false });
    });
    const tot = {}; DORD.forEach(k => tot[k] = 0);
    lines.forEach(l => { tot[l.d] += l.amt; });
    const b = DORD.filter(k => DISC[k].grp === "b").reduce((s, k) => s + tot[k], 0);
    const x = tot.ext;
    return { lines, tot, b, x, total: b + x, G, S, O, lv };
  }


  // ---------------------------------------------------------------- uncertainty and risk (Monte Carlo)
  // quantity and price spread by discipline as a triangular distribution [min, most likely, max] around the estimate
  const SPREAD = {
    pre: [0.95, 1, 1.1], str: [0.92, 1, 1.18], arc: [0.92, 1, 1.15], ele: [0.92, 1, 1.15], lc: [0.9, 1, 1.15], hvac: [0.92, 1, 1.18],
    plb: [0.92, 1, 1.15], mgs: [0.95, 1, 1.12], ff: [0.95, 1, 1.12], vt: [0.95, 1, 1.1], img: [0.95, 1, 1.15], ext: [0.85, 1, 1.25], rh: [0.8, 1, 1.5]
  };
  // risk events for projects in Yemen: probability and cost impact as a share of the works (team assumptions, editable on the server)
  const RISKS = [
    { id: "sec", ar: "الوضع الأمني وصعوبة الوصول للموقع", p: 0.35, i: 0.04, loc: 1 },
    { id: "fuel", ar: "تقلب أسعار الوقود والكهرباء", p: 0.5, i: 0.025 },
    { id: "fx", ar: "تقلب سعر صرف الريال اليمني على المواد المحلية", p: 0.5, i: 0.03 },
    { id: "imp", ar: "تأخر الاستيراد والجمارك ورسوم الإسمنت والحديد", p: 0.45, i: 0.025 },
    { id: "soil", ar: "اختلاف ظروف التربة والمياه الجوفية عن الافتراض", p: 0.3, i: 0.015 },
    { id: "scope", ar: "تعديلات التصميم وزيادة النطاق أثناء التنفيذ", p: 0.4, i: 0.03 },
    { id: "skill", ar: "ندرة المقاولين المتخصصين في الأنظمة الطبية", p: 0.3, i: 0.02 }
  ];
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function tri(u, a, m, b) { const f = (m - a) / (b - a); return u < f ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m)); }
  // W: result of build(); lf: location factor; risks/spread may come from the server
  function simulate(W, lf, risks, spread, n) {
    risks = risks || RISKS; spread = spread || SPREAD; n = n || 4000; lf = lf || 1;
    const r = rng(20261218), keys = DORD.filter(k => W.tot[k] > 0), out = new Float64Array(n), base = W.total * lf;
    const locBoost = Math.max(1, 1 + (lf - 1) * 2);              // remote locations raise the probability of access risks
    for (let s = 0; s < n; s++) {
      let v = 0;
      keys.forEach(k => { const d = spread[k] || [1, 1, 1]; v += W.tot[k] * (d[2] > d[0] ? tri(r(), d[0], d[1], d[2]) : 1); });
      v *= lf;
      risks.forEach(e => { const p = Math.min(0.95, e.p * (e.loc ? locBoost : 1)); if (r() < p) v += base * e.i * (0.5 + r()); });
      out[s] = v;
    }
    out.sort();
    const q = f => out[Math.min(n - 1, Math.floor(f * n))];
    const ev = risks.map(e => { const p = Math.min(0.95, e.p * (e.loc ? locBoost : 1)); return { id: e.id, ar: e.ar, p, i: e.i, ev: base * e.i * p }; });
    const lo = out[0], hi = out[n - 1], bins = 24, hist = new Array(bins).fill(0);
    out.forEach(v => { hist[Math.min(bins - 1, Math.floor((v - lo) / (hi - lo || 1) * bins))]++; });
    const le = v => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (out[m] <= v) a = m + 1; else b = m; } return a / n; };   // share of cases at or below v
    return { base, p10: q(0.1), p50: q(0.5), p80: q(0.8), p90: q(0.9), min: lo, max: hi, hist, n, le, ev, evTot: ev.reduce((a, e) => a + e.ev, 0) };
  }

  // ---------------------------------------------------------------- regression against reference projects
  // refs: [{area, cost, year, f}] built cost of completed projects (works only), f = location factor of the project
  // fits cost per m2 (at base year, main-city prices) against ln(area) by ordinary least squares
  function regress(refs, baseYear, esc) {
    const pts = (refs || []).filter(r => r && r.area > 0 && r.cost > 0).map(r => ({
      x: Math.log(r.area), y: r.cost / r.area * Math.pow(1 + (esc || 0), Math.max(0, baseYear - (r.year || baseYear))) / (r.f || 1) }));
    const n = pts.length; if (n < 3) return { n };
    const mx = pts.reduce((a, p) => a + p.x, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n;
    const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0), sxy = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0);
    const b = sxx > 0 ? sxy / sxx : 0, a = my - b * mx;
    const sse = pts.reduce((s2, p) => s2 + (p.y - a - b * p.x) ** 2, 0), sst = pts.reduce((s2, p) => s2 + (p.y - my) ** 2, 0);
    const se = Math.sqrt(sse / Math.max(1, n - 2)), r2 = sst > 0 ? 1 - sse / sst : 0;
    const tv = [0, 0, 0, 1.638, 1.533, 1.476, 1.44, 1.415, 1.397, 1.383, 1.372][Math.min(10, n - 2) + 1] || 1.31;   // t(0.90, n-2) for an 80% interval
    const predict = area => { const x = Math.log(area), y = a + b * x, w = tv * se * Math.sqrt(1 + 1 / n + (sxx > 0 ? (x - mx) ** 2 / sxx : 0)); return { y, lo: y - w, hi: y + w }; };
    return { n, a, b, r2, se, predict, pts };
  }

  // ---------------------------------------------------------------- rehabilitation of an existing building
  // Each line of the new-build bill is renewed at a share that depends on the rehabilitation level (light, medium,
  // comprehensive), at the same unit rate; the structure stays except for repairs. Shares are team assumptions
  // to be confirmed by the technical survey of the building, editable per line in the app and on the server.
  const RH = {
    "str|الحفر والردم": [0, 0, 0], "str|الخرسانة العادية": [0, 0, 0], "str|الخرسانة المسلحة": [0, 0, 0], "str|حديد التسليح": [0, 0, 0], "str|الخزانات والصرف": [0.1, 0.3, 0.6],
    "arc|الدهانات": [1, 1, 1], "arc|اللياسة": [0.05, 0.15, 0.4], "arc|الأرضيات": [0.1, 0.4, 0.9], "arc|الأسقف المعلقة": [0.2, 0.6, 1], "arc|الأبواب": [0.1, 0.4, 0.9],
    "arc|النوافذ والواجهات": [0.05, 0.2, 0.6], "arc|الواجهات": [0.05, 0.15, 0.4], "arc|التكسيات": [0.1, 0.4, 0.8], "arc|العزل": [0.3, 0.6, 1],
    "arc|التجهيزات الثابتة": [0.1, 0.4, 0.8], "arc|الحماية والمتفرقات": [0.2, 0.5, 0.9],
    "ele|الإنارة": [0.2, 0.6, 1], "ele|النقاط والمآخذ": [0.15, 0.5, 1], "ele|الكابلات": [0.05, 0.4, 0.9], "ele|التغذية والتوزيع الرئيسي": [0.05, 0.4, 0.8],
    "ele|الطاقة الاحتياطية": [0.1, 0.5, 0.8], "ele|التأريض والصواعق": [0.2, 0.5, 1],
    "lc|الشبكات": [0.2, 0.6, 1], "lc|النقل الهوائي": [0, 0.3, 1], "lc|تلفزيون المرضى": [0, 0.5, 1], "lc": [0.3, 0.7, 1],
    "hvac|معدات التكييف": [0.15, 0.5, 0.9], "hvac|مجاري الهواء": [0.05, 0.3, 0.8], "hvac|التهوية": [0.2, 0.6, 1], "hvac|التحكم": [0.2, 0.6, 1],
    "plb|الأدوات الصحية": [0.3, 0.7, 1], "plb|التمديدات": [0.1, 0.4, 0.9], "plb|المضخات والخزانات": [0.2, 0.5, 0.8], "plb|المياه الساخنة": [0.2, 0.6, 1],
    "mgs|المخارج": [0.3, 0.8, 1], "mgs|التحكم والإنذار": [0.5, 1, 1], "mgs|التمديدات": [0.1, 0.5, 1], "mgs|مصادر الغازات": [0.2, 0.6, 1],
    "ff|الطفايات": [1, 1, 1], "ff|الخراطيم": [0.3, 0.7, 1], "ff|الرشاشات": [0.1, 0.5, 1], "ff|المضخات": [0.2, 0.6, 1],
    "vt": [0.1, 0.5, 0.9], "img|العلاج الإشعاعي": [0, 0.2, 0.5], "img": [0.1, 0.4, 0.8],
    "ext|التشجير": [0.3, 0.5, 0.8], "ext|الحماية الأمنية": [0.3, 0.6, 1], "ext|النفايات الطبية": [0.2, 0.5, 0.8], "ext|معالجة الصرف الصحي": [0.1, 0.4, 0.8],
    "ext|مصدر المياه": [0.1, 0.4, 0.8], "ext": [0.1, 0.3, 0.6]
  };
  // works that exist only in a rehabilitation, as a share of the related works: [light, medium, comprehensive] in %
  const RHX = [
    { id: "rh_strip", s: "الإزالة والتجهيز", ar: "إزالة التشطيبات والتجهيزات القائمة المستبدلة ونقل المخلفات خارج الموقع", en: "Strip-out of replaced finishes and fittings with disposal off site", pct: [5, 7, 9], on: "renew",
      basis: "نسبة من قيمة التشطيبات والأنظمة المجددة", ref: "team" },
    { id: "rh_struct", s: "الإصلاحات الإنشائية", ar: "إصلاح الخرسانة المتضررة وحقن الشروخ ومعالجة حديد التسليح وتدعيم العناصر الضعيفة", en: "Concrete repair, crack injection, rebar treatment and strengthening of weak members", pct: [0, 3, 8], on: "str",
      basis: "نسبة من قيمة الهيكل الإنشائي للمبنى الجديد، وتحدد بعد اختبارات الخرسانة", ref: "sbc301" },
    { id: "rh_icra", s: "العمل داخل مبنى قائم", ar: "الحماية المؤقتة والعزل عن مناطق التشغيل ومكافحة العدوى أثناء الأعمال والتنفيذ على مراحل", en: "Temporary protection, separation from live areas, infection control during works (ICRA) and phasing", pct: [3, 4, 5], on: "base",
      basis: "نسبة من قيمة أعمال التأهيل", ref: "fgi" },
    { id: "rh_survey", s: "العمل داخل مبنى قائم", ar: "المسح الفني للمبنى القائم واختبارات الخرسانة والأنظمة ومخططات الوضع الراهن", en: "Condition survey, concrete and systems testing and as-found drawings", pct: [1, 1.5, 2], on: "base",
      basis: "نسبة من قيمة أعمال التأهيل", ref: "team" }
  ];
  const rhShare = (l, k, srv) => { const t = srv || RH, v = t[l.d + "|" + l.s] || t[l.d]; return v ? Number(v[k - 1]) || 0 : 0; };
  // condition survey of the existing building (NHS Estatecode physical condition, facet 1; facility condition assessment):
  // each discipline gets a grade A to D and the share below condition B. Bringing that share up to B is costed as renewing
  // it at the new-building cost of the discipline, as the FCA deficiency cost does (replacement cost x share deficient).
  const CS_G = ["A", "B", "C", "D"];
  const csOf = ov => (ov && ov.cs && typeof ov.cs === "object" ? ov.cs : null);
  const csOn = (cs, d) => !!(cs && cs[d] && CS_G.includes(cs[d].g));
  const csShare = (cs, d) => { const c = cs[d]; return c.g === "C" || c.g === "D" ? Math.max(0, Math.min(100, Number(c.p) || 0)) / 100 : 0; };
  // W: result of build(); k: 1 light, 2 medium, 3 comprehensive; ov: project edits ({ rh: { k: { id: share } }, cs: { d: { g, p } } })
  function rehab(W, k, A, ov) {
    k = Math.max(1, Math.min(3, k | 0));
    const srv = A && A.works && A.works.rehab, ed = (ov && ov.rh && ov.rh[k]) || {}, lines = [], cs = csOf(ov);
    W.lines.filter(l => l.u !== "%").forEach(l => {
      const byCs = csOn(cs, l.d), sh0 = byCs ? csShare(cs, l.d) : rhShare(l, k, srv), sh = ed[l.id] != null ? Math.max(0, Math.min(3, Number(ed[l.id]) || 0)) : sh0;
      if (!(sh0 > 0) && ed[l.id] == null) return;
      const q = l.q * sh, R1 = v => Math.round(v * 10) / 10;
      lines.push(Object.assign({}, l, { qn: l.q, sh, sh0, q: l.u === "طن" || l.u.startsWith("م") || l.u.startsWith("ك") || l.u === "لتر" ? R1(q) : Math.round(q * 10) / 10,
        amt: l.off ? 0 : q * l.p, edited: l.edited || sh !== sh0, cs: byCs }));
    });
    const sum = f => lines.filter(f).reduce((s, l) => s + l.amt, 0), base = sum(() => true);
    const renew = sum(l => l.d !== "str" && l.d !== "ext"), strNew = W.tot.str || 0;
    const xp = (srv && srv.extras) || {};
    RHX.forEach(x => {
      if (x.id === "rh_struct" && csOn(cs, "str") && ed[x.id] == null) return;   // a surveyed structure is costed by its own share
      const pc0 = Number((xp[x.id] || x.pct)[k - 1]) || 0, pc = ed[x.id] != null ? Number(ed[x.id]) || 0 : pc0;
      const on = x.on === "renew" ? renew : x.on === "str" ? strNew : base;
      if (!(pc0 > 0) && ed[x.id] == null) return;
      const off = !!(ov && Array.isArray(ov.off) && ov.off.includes(x.id));
      lines.push({ id: x.id, d: "rh", s: x.s, ar: x.ar, en: x.en, u: "%", q0: pc0, q: pc, qn: null, sh: null, sh0: null, p0: on / 100, p: on / 100, amt: off ? 0 : pc * on / 100, off, edited: pc !== pc0, basis: x.basis, ref: x.ref, rhx: 1 });
    });
    const base2 = lines.reduce((s, l) => s + l.amt, 0);
    W.lines.filter(l => l.u === "%").forEach(l => {     // preliminaries on the rehabilitation value
      lines.push(Object.assign({}, l, { qn: null, sh: null, sh0: null, p0: base2 / 100, p: base2 / 100, amt: l.off ? 0 : l.q * base2 / 100 }));
    });
    const tot = {}; DORD.forEach(d => tot[d] = 0); lines.forEach(l => { tot[l.d] += l.amt; });
    const b = DORD.filter(d => DISC[d].grp === "b").reduce((s, d) => s + tot[d], 0), x = tot.ext;
    const csd = DORD.filter(d => d !== "rh" && d !== "pre" && W.tot[d] > 0), done = csd.filter(d => csOn(cs, d));
    return { lines, tot, b, x, total: b + x, k, G: W.G, S: W.S, O: W.O, lv: W.lv, rehab: true, cs: { all: csd, done, x: !!(cs && cs.x) } };
  }

  window.HFCE_WORKS = { DISC, PAR, DORD, REFS, OPTS, IT, ITEM, geom, struct, build, options, simulate, regress, RISKS, SPREAD, RH, RHX, rehab, CS_G };
})();
