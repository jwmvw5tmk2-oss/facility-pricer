/* Education pricer (schools and colleges): space programme from the number of classrooms or students, a parametric
   building geometry, and a bill of quantities for the structural, architectural, electrical, mechanical and site works,
   with furniture and teaching equipment. Unit rates are not stored here: they are loaded from the server
   (data.edu.rates for schools and colleges, then data.works.rates, the table of the health facilities) after sign-in.
   Three tiers: 0 local Yemeni practice and contractors, 1 mixed, 2 Saudi specification (Ministry of Education) */
(function () {
  const ceil = Math.ceil, rnd = Math.round, max = Math.max, min = Math.min, sqrt = Math.sqrt;
  const R1 = v => Math.round(v * 10) / 10;

  const DISC = {
    str: { ar: "الأعمال الإنشائية", en: "Structural works", grp: "b" },
    arc: { ar: "الأعمال المعمارية", en: "Architectural works", grp: "b" },
    ele: { ar: "الأعمال الكهربائية", en: "Electrical works", grp: "b" },
    lc: { ar: "التيار الخفيف وأنظمة الأمان", en: "Low current and safety systems", grp: "b" },
    hvac: { par: "mech", ar: "التكييف والتهوية", en: "HVAC and ventilation", grp: "b" },
    plb: { par: "mech", ar: "الأعمال الصحية", en: "Plumbing and drainage", grp: "b" },
    ff: { par: "mech", ar: "مكافحة الحريق", en: "Fire fighting", grp: "b" },
    vt: { par: "mech", ar: "المصاعد", en: "Lifts", grp: "b" },
    ext: { ar: "أعمال الموقع العام والمباني الملحقة", en: "Site works and ancillary buildings", grp: "x" },
    ffe: { ar: "التأثيث والتجهيزات التعليمية", en: "Furniture and teaching equipment", grp: "f" },
    rh: { ar: "أعمال خاصة بالتأهيل", en: "Rehabilitation-specific works", grp: "b" },
    pre: { ar: "الأعمال التمهيدية والعامة", en: "Preliminaries and general requirements", grp: "b" }
  };
  const PAR = { mech: { ar: "الأعمال الميكانيكية", en: "Mechanical works" } };
  const DORD = ["str", "arc", "ele", "lc", "hvac", "plb", "ff", "vt", "ext", "ffe", "rh", "pre"];

  const REFS = {
    moe: ["معايير وزارة التربية والتعليم اليمنية للمباني المدرسية: سعة الفصل ونصيب الطالب من المساحة", "Yemen Ministry of Education school building standards"],
    jica: ["دراسة جايكا لمشروع إنشاء المدارس الأساسية في اليمن (شبكة 7 × 7 م للفصل، دوران من ستة فصول)", "JICA basic design study, basic schools in Yemen"],
    who: ["منظمة الصحة العالمية: معايير المياه والصرف الصحي والنظافة في المدارس 2009", "WHO water, sanitation and hygiene standards for schools, 2009"],
    inee: ["الحد الأدنى لمعايير التعليم INEE إصدار 2024 (مساحات التعلم الآمنة)", "INEE Minimum Standards 2024"],
    uni: ["أدلة تخطيط المساحات الجامعية (UConn و UVM و NC State) لنصيب الطالب من القاعات والمعامل", "University space planning guidelines (UConn, UVM, NC State)"],
    sbc201: ["كود البناء السعودي العام SBC 201 (الإشغال التعليمي)", "Saudi Building Code SBC 201, educational occupancy"],
    sbc301: ["كود الأحمال SBC 301 والخرسانة SBC 304 والتربة SBC 303", "SBC 301, 303, 304"],
    sbc401: ["الكود الكهربائي السعودي SBC 401", "Saudi Electrical Code SBC 401"],
    sbc501: ["الكود الميكانيكي السعودي SBC 501 وكود ترشيد الطاقة SBC 601", "SBC 501 and SBC 601"],
    sbc701: ["الكود الصحي السعودي SBC 701 والصرف الخاص SBC 702", "SBC 701 and SBC 702"],
    sbc801: ["كود الحماية من الحرائق SBC 801 مع NFPA 101 و72", "SBC 801 with NFPA 101 and 72"],
    sdrpy: ["نموذج كراسة البرنامج لمدرسة ثانوية 24 فصلا (المبنى الرئيسي، الموقع العام والسور، غرفة حارس ومقصف، مظلة)", "Programme school tender model, 24 classrooms"],
    team: ["تقدير، يعدل من مخططات المشروع", "Estimate, to be replaced by project drawings"]
  };

  // school stages: students per class (Yemen MoE: 40 for basic, 50 for secondary in towns) and m2 per student in the classroom
  const STAGE = {
    basic: { ar: "أساسي (1 إلى 9)", en: "Basic (grades 1 to 9)", spc: 40, m2: 1.1 },
    sec: { ar: "ثانوي (10 إلى 12)", en: "Secondary (grades 10 to 12)", spc: 45, m2: 1.3 },
    all: { ar: "مجمع تعليمي (1 إلى 12)", en: "Education complex (grades 1 to 12)", spc: 42, m2: 1.2 }
  };
  const GENDER = { boys: { ar: "بنين", en: "Boys" }, girls: { ar: "بنات", en: "Girls" }, mixed: { ar: "مختلطة أو فترتان", en: "Mixed or two shifts" } };
  // college types: teaching labs and workshops per student (university space guidelines)
  const CTYPE = {
    th: { ar: "نظرية (آداب، تربية، إدارة)", en: "Theory (arts, education, business)" },
    sci: { ar: "علمية بمعامل (علوم، حاسب)", en: "Science with laboratories (sciences, computing)" },
    eng: { ar: "هندسية وتقنية", en: "Engineering and technology" },
    hlt: { ar: "صحية وطبية (تمريض، علوم صحية)", en: "Health and medical (nursing, health sciences)" }
  };

  // packages included by default per tier [low, medium, high]; site items are optional per project
  const OPTS = {
    school: {
      guard: { ar: "غرفة حارس", en: "Guard room", def: [1, 1, 1] },
      canteen: { ar: "مقصف", en: "Canteen", def: [0, 1, 1] },
      wall: { ar: "سور خارجي وبوابات", en: "Boundary wall and gates", def: [1, 1, 1] },
      shade: { ar: "مظلة ساحة الطابور", en: "Assembly yard shade", def: [0, 1, 1] },
      court: { ar: "ملعب متعدد الاستخدام", en: "Multi-use sports court", def: [0, 1, 1] },
      hall: { ar: "صالة متعددة الأغراض", en: "Multi-purpose hall", def: [0, 0, 1] },
      gen: { ar: "مولد احتياطي", en: "Standby generator", def: [0, 0, 0] },
      solar: { ar: "منظومة طاقة شمسية", en: "Solar PV system", def: [1, 1, 0] },
      well: { ar: "بئر مياه", en: "Water well", def: [0, 0, 0] },
      ac: { ar: "تكييف الفصول", en: "Air-conditioned classrooms", def: [0, 0, 1] },
      fa: { ar: "نظام إنذار الحريق", en: "Fire alarm system", def: [1, 1, 1], req: 1 },
      cctv: { ar: "كاميرات المراقبة", en: "CCTV", def: [0, 1, 1] },
      net: { ar: "الشبكات واللاسلكي", en: "Network and Wi-Fi", def: [0, 1, 1] },
      smart: { ar: "شاشات تفاعلية في الفصول", en: "Interactive displays in classrooms", def: [0, 0, 1] },
      stone: { ar: "تكسية الواجهات بالحجر", en: "Stone facade cladding", def: [0, 1, 1] },
      ffe: { ar: "التأثيث والتجهيزات التعليمية", en: "Furniture and teaching equipment", def: [1, 1, 1] },
      app: { ar: "أجهزة المعامل وغرفة الصحة والمقصف", en: "Laboratory apparatus, health room and canteen equipment", def: [0, 1, 1] }
    },
    college: {
      guard: { ar: "غرفة حارس", en: "Guard room", def: [1, 1, 1] },
      canteen: { ar: "كافتيريا", en: "Cafeteria", def: [1, 1, 1] },
      wall: { ar: "سور خارجي وبوابات", en: "Boundary wall and gates", def: [1, 1, 1] },
      court: { ar: "ملاعب رياضية", en: "Sports courts", def: [1, 1, 1] },
      mosque: { ar: "مصلى", en: "Prayer hall", def: [1, 1, 1] },
      gen: { ar: "مولد احتياطي", en: "Standby generator", def: [1, 1, 1] },
      solar: { ar: "منظومة طاقة شمسية", en: "Solar PV system", def: [0, 0, 0] },
      well: { ar: "بئر مياه", en: "Water well", def: [0, 0, 0] },
      ac: { ar: "تكييف القاعات", en: "Air-conditioned teaching spaces", def: [0, 1, 1] },
      fa: { ar: "نظام إنذار الحريق", en: "Fire alarm system", def: [1, 1, 1], req: 1 },
      cctv: { ar: "كاميرات المراقبة", en: "CCTV", def: [1, 1, 1] },
      net: { ar: "الشبكات واللاسلكي", en: "Network and Wi-Fi", def: [1, 1, 1] },
      smart: { ar: "شاشات تفاعلية في القاعات", en: "Interactive displays in rooms", def: [0, 1, 1] },
      stone: { ar: "تكسية الواجهات بالحجر", en: "Stone facade cladding", def: [1, 1, 1] },
      ffe: { ar: "التأثيث والتجهيزات التعليمية", en: "Furniture and teaching equipment", def: [1, 1, 1] },
      app: { ar: "أجهزة المعامل", en: "Laboratory apparatus", def: [0, 1, 1] }
    }
  };
  function options(E) {
    const lv = E.lv | 0, set = OPTS[E.kind] || OPTS.school, o = {};
    Object.keys(set).forEach(k => { const v = E.opt && E.opt[k]; o[k] = set[k].req ? true : v != null ? !!v : !!set[k].def[lv]; });   // a required system is on at every pricing level
    return o;
  }

  // ---------------------------------------------------------------- space programme
  // each space: [key, Arabic, English, count, net area per space, kind] kind: t teaching, l lab, a admin, w wet, s service
  const SP_FIX = ["cls", "lec"];
  function programme(E, O) {
    // every space but the classrooms can be left out of the project (E.sx): it stays listed, with no area and no cost
    const sx = Array.isArray(E.sx) ? E.sx : [], on = k => SP_FIX.includes(k) || !sx.includes(k);
    const sp = [], add = (k, ar, en, n, a, cat) => { if (n > 0 && a > 0) sp.push({ k, ar, en, n, a, cat, area: on(k) ? n * a : 0, off: !on(k) }); };
    const P = { kind: E.kind };
    if (E.kind === "college") {
      const S = max(100, rnd(Number(E.students) || 0)), ty = CTYPE[E.ctype] ? E.ctype : "th";
      P.S = S; P.ty = ty;
      const rooms = ceil(S * 0.6 / 40);                                 // 60% of students in class at the peak hour, 40 seats per room
      add("lec", "قاعات دراسية 40 مقعدا", "Classrooms, 40 seats", rooms, 72, "t");
      const th = max(1, ceil(S / 1000)), thSeats = 150;
      add("thr", "مدرجات 150 مقعدا", "Lecture theatres, 150 seats", th, thSeats * 1.25, "t");
      const lab = { th: [0, 0], sci: [ceil(S / 150), 0], eng: [ceil(S / 200), ceil(S / 400)], hlt: [ceil(S / 150), ceil(S / 200)] }[ty];
      const comp = ceil(S / (ty === "th" ? 400 : ty === "eng" ? 250 : 300));
      add("lab", ty === "eng" ? "معامل هندسية" : ty === "hlt" ? "معامل علوم صحية" : "معامل علمية", ty === "eng" ? "Engineering laboratories" : ty === "hlt" ? "Health science laboratories" : "Science laboratories", lab[0], ty === "eng" ? 120 : 100, "l");
      if (ty === "eng") add("wsh", "ورش هندسية", "Engineering workshops", lab[1], 300, "l");
      if (ty === "hlt") add("skl", "معامل المهارات السريرية", "Clinical skills laboratories", lab[1], 120, "l");
      add("cmp", "معامل حاسب 30 جهازا", "Computer laboratories, 30 seats", comp, 90, "l");
      add("prep", "غرف التحضير والمخازن الفنية للمعامل", "Lab preparation rooms and technical stores", lab[0] + lab[1] ? ceil((lab[0] + lab[1]) / 2) : 0, 30, "s");
      P.fac = ceil(S / 20);                                              // faculty, one per 20 students
      add("fac", "مكاتب أعضاء هيئة التدريس", "Faculty offices", ceil(P.fac / 2), 14, "a");
      add("adm", "عمادة وإدارة وشؤون الطلاب", "Deanship, administration and student affairs", 1, 150 + S * 0.08, "a");
      add("lib", "المكتبة وقاعات الاطلاع", "Library and reading rooms", 1, max(200, S * 0.5), "t");
      if (O.mosque) add("mos", "مصلى", "Prayer hall", 1, max(60, S * 0.12), "s");
      if (O.canteen) add("caf", "كافتيريا ومطبخ تجهيز", "Cafeteria and servery", 1, max(80, S * 0.3), "s");
      add("clin", "عيادة وإسعافات أولية", "Clinic and first aid", 1, 30, "a");
      add("store", "مخازن عامة وغرف خدمات", "General stores and service rooms", 1, max(40, S * 0.03), "s");
      P.staff = P.fac + ceil(S / 60);
      const l0 = on("lab") ? lab[0] : 0, cp = on("cmp") ? comp : 0;
      P.classes = rooms; P.labs = l0 + cp; P.comp = cp; P.thSeats = on("thr") ? th * thSeats : 0; P.wsh = ty === "eng" && on("wsh") ? lab[1] : 0; P.skl = ty === "hlt" && on("skl") ? lab[1] : 0;
    } else {
      const st = STAGE[E.stage] || STAGE.sec, n = max(3, rnd(Number(E.classes) || 0)), spc = Number(E.spc) > 0 ? Number(E.spc) : st.spc;
      const S = n * spc, ca = max(42, rnd(spc * st.m2));                 // classroom net area (JICA grid 7 x 7 = 49 m2)
      P.S = S; P.n = n; P.spc = spc;
      add("cls", `فصول دراسية ${spc} طالبا`, `Classrooms, ${spc} students`, n, ca, "t");
      const sci = E.stage === "basic" ? (n >= 9 ? 1 : 0) : max(1, ceil(n / 8)), comp = n >= 9 ? (n >= 24 ? 2 : 1) : 0;
      add("sci", "معامل علوم", "Science laboratories", sci, 90, "l");
      add("cmp", "معامل حاسب", "Computer laboratories", comp, 70, "l");
      add("prep", "غرفة تحضير المعامل", "Lab preparation room", sci ? 1 : 0, 20, "s");
      add("lib", "مكتبة ومركز مصادر التعلم", "Library and learning resources centre", n >= 6 ? 1 : 0, 60 + n * 1.5, "t");
      if (O.hall) add("hall", "صالة متعددة الأغراض", "Multi-purpose hall", 1, max(150, min(400, S * 0.25)), "t");
      add("adm", "الإدارة: المدير والوكيل والسكرتارية والأرشيف", "Administration: principal, deputy, secretary, records", 1, 50 + n * 1.2, "a");
      P.staff = ceil(n * 1.5) + 6;                                       // teachers 1.5 per class and administrative staff
      add("tch", "غرف المعلمين", "Teachers' rooms", 1, max(25, P.staff * 2), "a");
      add("cns", "المرشد الطلابي والعيادة الصحية", "Student counsellor and health room", 1, 30, "a");
      add("mos", "مصلى", "Prayer room", n >= 12 ? 1 : 0, max(40, S * 0.08), "s");
      add("store", "مخازن الكتب والأدوات", "Book and equipment stores", 1, 20 + n * 0.8, "s");
      P.classes = n; P.sci = on("sci") ? sci : 0; P.comp = on("cmp") ? comp : 0; P.labs = P.sci + P.comp;
    }
    // toilets: WHO 2009, one toilet per 25 girls and one toilet with one urinal per 50 boys; staff one per 15
    const g = E.kind === "college" ? "mixed" : (GENDER[E.gender] ? E.gender : "mixed");
    const girls = g === "girls" ? P.S : g === "boys" ? 0 : P.S / 2, boys = P.S - girls;
    P.wc = ceil(girls / 25) + ceil(boys / 50) + ceil(P.staff / 15) + 1;   // one accessible toilet
    P.uri = ceil(boys / 50);
    P.wb = ceil(P.wc * 0.8) + P.uri;
    add("wc", "دورات المياه للطلاب والمعلمين", "Toilets for students and staff", 1, P.wc * 3.0 + P.uri * 1.2 + P.wb * 0.8, "w");
    if (!on("wc")) { P.wc = 0; P.uri = 0; P.wb = 0; }
    P.sp = sp;
    P.net = sp.reduce((s, x) => s + x.area, 0);
    P.circ = E.kind === "college" ? 0.40 : 0.32;                         // corridors, stairs, walls and shafts
    P.gfa = rnd(P.net * (1 + P.circ));
    P.byCat = c => sp.filter(x => x.cat === c).reduce((s, x) => s + x.area, 0);
    return P;
  }

  // ---------------------------------------------------------------- geometry (same method as the health works library)
  function geom(E, P, O) {
    const lv = E.lv | 0, G = { lv, P };
    G.gfa = max(80, P.gfa);
    G.F = max(1, min(6, rnd(Number(E.floors) || (E.kind === "college" ? (G.gfa > 6000 ? 3 : 2) : (P.classes >= 6 ? 2 : 1)))));
    G.fh = E.kind === "college" ? 4.0 : 3.6;
    G.A0 = G.gfa / G.F;
    const asp = 2.4;                                                     // schools are long blocks with single loaded corridors
    G.W = sqrt(G.A0 / asp); G.L = G.W * asp;
    G.Pm = 2 * (G.L + G.W) * 1.15;
    G.grid = 7.0;
    // classrooms carry 3 kPa, less than a hospital: lighter slabs, and light frames for schools of one or two floors
    if (E.kind === "college") { G.load = 12; G.slabT = 0.2; } else { G.load = 11; G.slabT = 0.16; G.lt = G.F <= 2; }
    G.nx = ceil(G.L / G.grid) + 1; G.ny = ceil(G.W / G.grid) + 1; G.cols = G.nx * G.ny;
    G.trib = G.A0 / G.cols;                                              // floor area carried by a column on average: edge and corner columns carry less than a full bay
    G.gridLen = G.nx * G.W + G.ny * G.L;
    G.wwr = 0.22;                                                        // classrooms need daylight from one side
    G.extWall = G.Pm * G.fh * G.F; G.win = G.extWall * G.wwr;
    G.depth = Number(E.depth) || (G.F <= 2 ? 1.6 : 2.0);
    G.rock = E.rock != null && E.rock !== "" ? Number(E.rock) / 100 : 0.15;
    G.soilrep = 0; G.impfill = 0;
    G.stairs = max(G.F > 1 ? 2 : 0, ceil(G.Pm / 90));
    G.rooms = P.sp.reduce((s, x) => s + (x.cat === "w" || x.off ? 0 : x.n), 0) + ceil(P.wc / 4);
    G.doors = G.rooms + ceil(P.wc * 0.6) + G.stairs * G.F;
    G.S = P.S; G.staff = P.staff;
    // water (WHO schools: 5 L drinking and handwashing, 10 to 20 L with flush toilets) and sewage
    G.water = (P.S * 15 + P.staff * 40 + (O.canteen ? P.S * 1 : 0)) / 1000;
    G.gwt = ceil(G.water * 3 + 20);
    G.septic = ceil(G.water * 0.8 * 2);
    // electrical demand: fans and lighting about 35 VA/m2, air conditioning adds about 60 VA/m2 of conditioned area
    G.cond = O.ac ? G.gfa * 0.75 : P.byCat("a") * 1.3 + P.byCat("l") * 1.3 + (E.kind === "college" ? P.byCat("t") * 0.3 : 0);
    G.kva = G.gfa * 0.035 + G.cond * 0.06 + P.labs * 6;
    G.tx = G.kva > 250 ? 1 : 0;
    G.genKva = stdGen(G.kva * (E.kind === "college" ? 0.6 : 0.4));
    G.tr = G.cond / 16;                                                  // dense teaching spaces: about 16 m2 per TR
    G.site = max(G.A0 / 0.35, G.A0 + P.S * (E.kind === "college" ? 4 : 3.5));
    G.sitePer = 4 * sqrt(G.site);
    G.park = E.kind === "college" ? ceil(P.S * 0.08 + P.staff * 0.5) : ceil(P.staff / 3);
    G.lifts = (E.kind === "college" && G.F > 1) || (lv === 2 && G.F > 1) ? max(1, ceil(G.gfa / 4000)) : 0;
    return G;
  }
  function stdGen(k) { const s = [20, 30, 45, 60, 80, 100, 150, 200, 250, 300, 400, 500, 630, 800]; return s.find(v => v >= k) || ceil(k / 250) * 250; }

  // ---------------------------------------------------------------- items: [id, discipline, section, Arabic, English, unit, quantity(G,S,O,P), basis, basis in English, ref, rate key]
  const IT = [];
  const add = (id, d, s, ar, en, u, q, basis, ben, ref, rk) => IT.push({ id, d, s, ar, en, u, q, basis, ben, ref, rk: rk || id });
  const PD = 0.3;      // partition length per m2 of floor area: a 7 x 7 m classroom shares its side walls and has one corridor wall, about 14 m per 65 m2 with the corridor, more in small rooms
  const isC = G => G.P.kind === "college", lowSch = G => !G.lv && !isC(G), pvSh = G => isC(G) ? 0.5 : G.lv ? 0.3 : 0.15;

  // structural: footing and frame quantities from the health works library (same loads and method)
  [["str_exc", (G, S) => S.exc * (1 - G.rock), "مسقط المبنى + متر عمل × عمق التأسيس", "Footprint plus working space × depth"],
   ["str_rock", (G, S) => S.exc * G.rock, "حجم الحفر × نسبة الصخر", "Excavation volume × rock share"],
   ["str_fill", (G, S) => S.fill, "حجم الحفر ناقص المنشآت المدفونة", "Excavation less buried structure"],
   ["str_term", (G, S) => G.A0 + S.ftgArea * 0.3, "مسقط المبنى وجوانب القواعد", "Footprint and footing sides"],
   ["str_poly", G => G.A0 * 1.1, "مسقط المبنى مع التراكب", "Footprint with laps"],
   ["str_blind", (G, S) => S.blind, "مساحة القواعد والميدات × 10 سم", "Footing and beam area × 100 mm"],
   ["str_ftg", (G, S) => S.ftg, "عدد الأعمدة × مقاس القاعدة حسب الحمل", "Columns × footing size from load"],
   ["str_neck", (G, S) => S.neck, "عدد الأعمدة × المقطع × الارتفاع", "Columns × section × height"],
   ["str_tb", (G, S) => S.tb, "أطوال محاور الشبكة × مقطع الميدة", "Grid lines × beam section"],
   ["str_gs", (G, S) => S.gs, "مسقط المبنى × 15 سم", "Footprint × 150 mm"],
   ["str_col", (G, S) => S.col, "الأعمدة × الأدوار × المقطع × الارتفاع", "Columns × floors × section × height"],
   ["str_bm", (G, S) => S.bm, "محاور الشبكة × الأدوار × مقطع الجسر", "Grid lines × floors × beam section"],
   ["str_slab", (G, S) => S.slab, "مساحة الأسقف × سماكة البلاطة: 16 سم للمدارس و20 سم للكليات", "Slab area × thickness: 160 mm for schools, 200 mm for colleges"],
   ["str_stair", (G, S) => S.stair, "السلالم × الأدوار × 4 م³", "Stairs × floors × 4 m³"],
   ["str_lint", (G, S) => S.lint, "الأبواب والنوافذ × مقطع العتب", "Openings × lintel section"],
   ["str_rebar", (G, S) => S.rebar, "نسب التسليح لكل عنصر (كغ/م³)", "Reinforcement ratio per element (kg/m³)"],
   ["str_screed", (G, S) => S.screed, "مساحة السطح × 8 سم", "Roof area × 80 mm"],
   ["str_bit", (G, S) => S.bit, "أسطح الخرسانة الملامسة للتربة", "Concrete faces in contact with soil"]
  ].forEach(([id, q, b, be]) => {
    const h = { str_exc: ["الحفر والردم", "حفر عام في تربة عادية حتى منسوب التأسيس شامل التسوية والنقل", "Bulk excavation in normal soil", "م³"],
      str_rock: ["الحفر والردم", "حفر في تربة صخرية بالمعدات الثقيلة", "Excavation in rock", "م³"],
      str_fill: ["الحفر والردم", "ردم من ناتج الحفر مدكوك على طبقات 25 سم", "Backfill from excavated material", "م³"],
      str_term: ["الحفر والردم", "معالجة التربة ضد النمل الأبيض", "Anti-termite soil treatment", "م²"],
      str_poly: ["الحفر والردم", "شرائح بولي إيثيلين تحت بلاطة الأرضية", "Polyethylene sheet under slab on grade", "م²"],
      str_blind: ["الخرسانة العادية", "خرسانة عادية تحت القواعد والميدات سماكة 10 سم", "Blinding concrete", "م³"],
      str_ftg: ["الخرسانة المسلحة", "خرسانة مسلحة للقواعد شاملة الشدات", "RC footings incl. formwork", "م³"],
      str_neck: ["الخرسانة المسلحة", "خرسانة مسلحة لرقاب الأعمدة", "RC column necks", "م³"],
      str_tb: ["الخرسانة المسلحة", "خرسانة مسلحة للميدات", "RC tie beams", "م³"],
      str_gs: ["الخرسانة المسلحة", "بلاطة أرضية خرسانية سماكة 15 سم مع شبك حديد", "Slab on grade 150 mm with mesh", "م³"],
      str_col: ["الخرسانة المسلحة", "خرسانة مسلحة للأعمدة", "RC columns", "م³"],
      str_bm: ["الخرسانة المسلحة", "خرسانة مسلحة للجسور", "RC beams", "م³"],
      str_slab: ["الخرسانة المسلحة", "بلاطات الأسقف الخرسانية المسلحة", "RC suspended slabs", "م³"],
      str_stair: ["الخرسانة المسلحة", "خرسانة مسلحة للسلالم والبسطات", "RC stairs and landings", "م³"],
      str_lint: ["الخرسانة المسلحة", "أعتاب خرسانية مسلحة فوق الفتحات", "RC lintels", "م³"],
      str_rebar: ["حديد التسليح", "حديد تسليح عالي المقاومة Grade 60 مورد ومركب", "High-yield reinforcement Grade 60", "طن"],
      str_screed: ["الخرسانة العادية", "خرسانة خفيفة لعمل الميول بالسطح", "Lightweight roof screed to falls", "م³"],
      str_bit: ["الخزانات والصرف", "عزل الخرسانات الملامسة للتربة بالبيتومين", "Bitumen coating to buried concrete", "م²"] }[id];
    add(id, "str", h[0], h[1], h[2], h[3], q, b, be, "sbc301");
  });
  add("str_gwt", "str", "الخزانات والصرف", "خزان مياه أرضي خرساني معزول شامل الحفر والعزل والفتحات", "RC underground water tank", "م³ سعة", G => G.gwt, "الاستهلاك اليومي × 3 أيام + احتياطي الحريق", "Daily demand × 3 days plus fire reserve", "who");
  add("str_sep", "str", "الخزانات والصرف", "خزان تحليل خرساني للصرف الصحي من غرفتين", "RC two-chamber septic tank", "م³ سعة", G => G.septic, "80% من الاستهلاك × يومان (SBC 702)", "80% of demand × 2 days (SBC 702)", "sbc701");
  add("str_soak", "str", "الخزانات والصرف", "بيارة امتصاص مرتبطة بخزان التحليل", "Soakaway pit", "عدد", G => max(1, ceil(G.septic / 40)), "بيارة لكل 40 م³ من خزان التحليل", "One per 40 m³ of septic tank", "sbc701");

  // architectural
  const partL = G => G.gfa * PD * G.fh;
  add("arc_blk20", "arc", "المباني", "مباني طابوق خرساني مصمت للجدران الخارجية سماكة 20 سم", "200 mm solid block external walls", "م²", G => G.extWall - G.win, "محيط المبنى × الارتفاع × الأدوار − النوافذ", "Perimeter × height × floors less windows", "sbc201");
  // partitions: 100 mm solid block around the toilets (1.5 m of wall per toilet, up to 40% of the partitions), 150 mm hollow block for the rest
  const wet10 = G => min(G.P.wc * 1.5 * G.fh, partL(G) * 0.85 * 0.4);
  add("arc_blk15", "arc", "المباني", "مباني طابوق خرساني مفرغ للقواطع الداخلية سماكة 15 سم", "150 mm hollow concrete block internal partitions", "م²", G => partL(G) * 0.85 - wet10(G), "0.3 م.ط من القواطع لكل م² × ارتفاع الدور، ناقص جدران دورات المياه", "0.3 m of partition per m² × storey height, less the toilet walls", "team");
  add("arc_blk10", "arc", "المباني", "مباني طابوق خرساني مصمت لجدران دورات المياه سماكة 10 سم", "100 mm solid concrete block toilet walls", "م²", G => wet10(G), "1.5 م.ط لكل مرحاض × ارتفاع الدور، بحد أعلى 40% من القواطع", "1.5 m per toilet × storey height, up to 40% of the partitions", "team");
  add("arc_plint", "arc", "اللياسة", "لياسة داخلية بالإسمنت على طبقتين", "Internal cement plaster", "م²", G => partL(G) * 0.85 * 2 + (G.extWall - G.win) - G.P.wc * 8, "وجها القواطع والوجه الداخلي للخارجية ناقص التكسيات", "Both partition faces and inner face of external walls less tiling", "team");
  add("arc_plext", "arc", "اللياسة", "لياسة خارجية بالإسمنت مع شبك عند الالتقاء", "External cement render", "م²", (G, S, O) => O.stone ? (G.extWall - G.win) * 0.35 : G.extWall - G.win, "الواجهات، والجزء غير المكسو بالحجر", "Facades, or the part not stone clad", "team");
  add("arc_pemul", "arc", "الدهانات", "دهان أكريليك للجدران الداخلية والأسقف", "Acrylic emulsion paint to walls and soffits", "م²", G => partL(G) * 0.85 * 2 + (G.extWall - G.win) - G.P.wc * 8 + G.gfa * (G.lv ? 0.3 : 0.9), "اللياسة الداخلية والأسقف غير المعلقة", "Internal plaster and exposed soffits", "team");
  add("arc_pext", "arc", "الدهانات", "دهان خارجي مقاوم للعوامل الجوية", "External weatherproof paint", "م²", (G, S, O) => O.stone ? (G.extWall - G.win) * 0.35 : G.extWall - G.win, "اللياسة الخارجية", "External render", "team");
  add("arc_stone", "arc", "الواجهات", "تكسية الواجهات بالحجر الطبيعي المحلي مع التثبيت", "Local natural stone facade cladding", "م²", (G, S, O) => O.stone ? (G.extWall - G.win) * 0.65 : 0, "65% من الواجهات", "65% of the facades", "sdrpy");
  add("arc_wtile", "arc", "التكسيات", "تكسية جدران دورات المياه بالسيراميك حتى ارتفاع 2.1 م", "Ceramic wall tiling to toilets", "م²", G => G.P.wc * 8 + G.P.labs * 6, "8 م² لكل مرحاض و6 م² لكل معمل", "8 m² per toilet and 6 m² per lab", "team");
  add("arc_porc", "arc", "الأرضيات", "بلاط بورسلين للفصول والممرات والإدارة", "Porcelain floor tiles", "م²", G => G.lv ? G.gfa * 0.9 - G.P.byCat("w") : 0, "مساحة الأدوار ناقص دورات المياه (المستوى المتوسط والأعلى)", "Floor area less toilets (medium and high)", "team");
  add("arc_cer", "arc", "الأرضيات", "بلاط سيراميك أو موزايكو مانع للانزلاق", "Non-slip ceramic or terrazzo floor tiles", "م²", G => G.lv ? G.P.byCat("w") * 1.1 : G.gfa * 0.95, "دورات المياه، وكامل الأرضيات في المستوى الأدنى", "Toilets, and all floors in the low tier", "team");
  add("arc_skirt", "arc", "الأرضيات", "وزرة للأرضيات", "Skirting", "م.ط", G => G.gfa * PD * 1.6, "طول القواطع والجدران", "Length of walls", "team");
  add("arc_stairf", "arc", "الأرضيات", "تكسية درج السلالم بالجرانيت مع حافة مانعة للانزلاق", "Granite stair treads with nosing", "م.ط", G => G.stairs * (G.F - 1) * 24, "24 درجة × عرض 1.6 م لكل دور", "24 treads × 1.6 m per floor", "sbc201");
  add("arc_ceil", "arc", "الأسقف المعلقة", "أسقف معلقة من البلاطات المعدنية أو الألياف المعدنية 60 × 60 سم", "Suspended mineral fibre ceiling", "م²", G => G.lv === 2 ? G.gfa * 0.8 : G.lv ? G.P.byCat("a") + G.P.byCat("l") : 0, "كل المبنى في المستوى الأعلى، والإدارة والمعامل في المتوسط", "Whole building in the high tier, admin and labs in the medium", "team");
  add("arc_ceilmr", "arc", "الأسقف المعلقة", "أسقف جبسية مقاومة للرطوبة لدورات المياه", "Moisture-resistant gypsum ceiling to toilets", "م²", G => G.lv ? G.P.byCat("w") : 0, "مساحة دورات المياه", "Toilet area", "team");
  add("arc_dsgl", "arc", "الأبواب", "أبواب خشب مصفح مفرد مع الحلق والإكسسوارات", "Flush timber doors with frames and ironmongery", "عدد", G => G.lv ? G.doors : ceil(G.doors * 0.3), "باب لكل فراغ ودورات المياه", "One per room and toilet", "team");
  add("arc_dsteel", "arc", "الأبواب", "أبواب حديدية للفصول والمخازن ودورات المياه", "Steel doors to classrooms, stores and toilets", "عدد", G => G.lv ? ceil(G.doors * 0.15) : ceil(G.doors * 0.7), "المخازن والخدمات، وأغلب الأبواب في المستوى الأدنى", "Stores and services, most doors in the low tier", "team");
  add("arc_dfire", "arc", "الأبواب", "أبواب مقاومة للحريق للسلالم", "Fire-rated stair doors", "عدد", G => G.F > 1 ? G.stairs * G.F : 0, "باب لكل سلم في كل دور (SBC 801)", "One per stair per floor (SBC 801)", "sbc801");
  add("arc_win", "arc", "النوافذ", "نوافذ ألمنيوم بزجاج مع الشبك الواقي", "Aluminium windows with security mesh", "م²", G => G.win, "22% من الواجهات للإضاءة الطبيعية من جانب واحد", "22% of facades for one-sided daylight", "moe");
  add("arc_wproof", "arc", "العزل", "عزل مائي للسطح بالأغشية البيتومينية على طبقتين مع الحماية", "Roof waterproofing membrane with protection", "م²", G => G.A0 * 1.05, "مساحة السطح مع الرفرفات", "Roof area with upstands", "team");
  add("arc_tins", "arc", "العزل", "عزل حراري للسطح بألواح بوليسترين مبثوق 50 مم وبلاط سطح", "Roof thermal insulation and tiles", "م²", G => G.lv ? G.A0 : 0, "مساحة السطح (SBC 601)", "Roof area (SBC 601)", "sbc501");
  add("arc_wpwet", "arc", "العزل", "عزل مائي لأرضيات دورات المياه", "Wet area waterproofing", "م²", G => G.P.byCat("w") * 1.2, "دورات المياه مع الرفرفات", "Toilets with upstands", "team");
  add("arc_cub", "arc", "التجهيزات", "قواطع دورات المياه من ألواح HPL", "HPL toilet cubicles", "عدد", G => G.lv ? G.P.wc : 0, "مرحاض لكل قاطع (المستوى المتوسط والأعلى)", "One per toilet (medium and high)", "team");
  add("arc_tacc", "arc", "التجهيزات", "إكسسوارات دورات المياه ومقابض ذوي الإعاقة", "Toilet accessories and grab bars", "طقم", G => ceil(G.P.wc / 2), "طقم لكل مرحاضين", "One set per two toilets", "sbc201");
  add("arc_strail", "arc", "التجهيزات", "درابزين السلالم والممرات المفتوحة", "Stair and gallery handrails", "م.ط", G => G.stairs * (G.F - 1) * 14 + (G.F > 1 ? G.L * (G.F - 1) : 0), "السلالم والممرات المفتوحة في الأدوار العلوية", "Stairs and open galleries on upper floors", "sbc201");
  add("arc_parap", "arc", "التجهيزات", "حواجز السطح مع غطاء", "Roof parapet with coping", "م.ط", G => G.Pm, "محيط السطح", "Roof perimeter", "sbc201");
  add("arc_sign", "arc", "التجهيزات", "لوحات إرشادية وأرقام الغرف ولوحة اسم المدرسة", "Signage and room numbers", "عدد", G => G.rooms + 6, "لوحة لكل فراغ ولوحات المداخل", "One per room plus entrances", "team");

  // electrical
  add("ele_tx", "ele", "التغذية والتوزيع", "محول توزيع 11/0.4 ك.ف", "Distribution transformer 11/0.4 kV", "ك.ف.أ", G => G.tx ? [250, 400, 500, 630, 800, 1000].find(v => v >= G.kva * 1.2) || 1000 : 0, "الحمل × 1.2 مقربا لقدرة قياسية، عند حمل أكبر من 250 ك.ف.أ", "Load × 1.2 rounded, when above 250 kVA", "sbc401");
  add("ele_rmu", "ele", "التغذية والتوزيع", "لوحة جهد متوسط حلقية RMU", "Ring main unit", "عدد", G => G.tx ? 1 : 0, "مع المحول", "With the transformer", "sbc401");
  add("ele_smdb", "ele", "التغذية والتوزيع", "لوحة توزيع رئيسية للمبنى", "Main distribution board", "عدد", G => 1, "لوحة واحدة", "One board", "sbc401");
  add("ele_db", "ele", "التغذية والتوزيع", "لوحات توزيع فرعية للأدوار والمعامل", "Sub-distribution boards", "عدد", G => G.F + ceil(G.P.labs / 2) + 1, "لوحة لكل دور ولكل معملين وللخدمات", "One per floor, per two labs and services", "sbc401");
  add("ele_cmain", "ele", "الكابلات", "كابلات رئيسية نحاسية XLPE إلى اللوحات الفرعية", "Main XLPE copper cables", "م.ط", G => (G.F + ceil(G.P.labs / 2) + 1) * (G.L * 0.6 + G.fh * G.F), "لوحة × (نصف طول المبنى + الارتفاع)", "Boards × (half length + riser)", "sbc401");
  add("ele_tray", "ele", "الكابلات", "مجاري كابلات مع الحوامل", "Cable trays with supports", "م.ط", G => G.L * G.F * 1.2, "طول الممر في كل دور", "Corridor length per floor", "sbc401");
  add("ele_lfix", "ele", "الإنارة", "وحدات إنارة LED للفصول والممرات والإدارة", "LED light fittings", "عدد", G => ceil(G.gfa / 9), "وحدة لكل 9 م² لإنارة 300 إلى 500 لوكس للفصول", "One per 9 m² for 300 to 500 lux", "sbc401");
  add("ele_lemg", "ele", "الإنارة", "وحدات إنارة طوارئ ببطارية 3 ساعات", "Emergency light fittings", "عدد", G => ceil(G.gfa / 60), "وحدة لكل 60 م² في الممرات والسلالم", "One per 60 m² on escape routes", "sbc801");
  add("ele_exit", "ele", "الإنارة", "لوحات مخارج مضيئة وأسهم اتجاه", "Illuminated exit signs", "عدد", G => G.F * 4 + G.stairs * G.F, "مخارج كل دور والسلالم", "Exits per floor and stairs", "sbc801");
  add("ele_lext", "ele", "الإنارة", "أعمدة إنارة خارجية للساحات والممرات", "External lighting poles", "عدد", G => ceil(G.sitePer / 30), "عمود كل 30 م من المحيط", "One per 30 m of perimeter", "team");
  add("ele_plight", "ele", "النقاط والمآخذ", "نقاط إنارة شاملة الأسلاك والمواسير", "Lighting points", "نقطة", G => ceil(G.gfa / 9) + ceil(G.gfa / 60), "نقطة لكل وحدة إنارة", "One per fitting", "sbc401");
  add("ele_psock", "ele", "النقاط والمآخذ", "مآخذ كهربائية مزدوجة 13 أمبير", "Twin 13 A socket outlets", "نقطة", G => G.P.classes * 3 + G.P.labs * 12 + ceil(G.P.byCat("a") / 8) + G.F * 4, "3 لكل فصل و12 لكل معمل ومأخذ لكل 8 م² إدارة", "3 per class, 12 per lab, one per 8 m² admin", "sbc401");
  add("ele_psw", "ele", "النقاط والمآخذ", "مفاتيح إنارة شاملة الأسلاك", "Light switches", "نقطة", G => G.rooms + G.F * 4, "مفتاح لكل فراغ والممرات", "One per room and corridors", "sbc401");
  add("ele_pac", "ele", "النقاط والمآخذ", "نقاط تغذية المكيفات مع مفاتيح العزل", "Air-conditioner power points", "نقطة", G => ceil(G.tr / 2), "نقطة لكل وحدة 2 طن", "One per 2 TR unit", "sbc401");
  add("ed_fan", "ele", "النقاط والمآخذ", "مراوح سقف 56 بوصة شاملة النقطة ومنظم السرعة", "56 inch ceiling fans with point and regulator", "عدد", (G, S, O) => O.ac ? ceil(G.P.byCat("a") / 30) : ceil((G.P.byCat("t") + G.P.byCat("l")) / 14) + ceil(G.P.byCat("a") / 20), "مروحة لكل 14 م² من الفصول والمعامل غير المكيفة", "One per 14 m² of non-air-conditioned teaching space", "team");
  add("ele_earth", "ele", "التأريض والصواعق", "نظام تأريض بحفر أرضية وقضبان توزيع", "Earthing system", "عدد", G => G.tx ? 3 : 2, "حفرتان، وثلاث مع المحول", "Two pits, three with a transformer", "sbc401");
  add("ele_lps", "ele", "التأريض والصواعق", "نظام حماية من الصواعق للسطح", "Lightning protection", "م²", G => G.A0, "مساحة السطح", "Roof area", "sbc401");
  add("ele_gen", "ele", "الطاقة الاحتياطية", "مولد ديزل احتياطي مع لوحة التحكم وكاتم الصوت", "Standby diesel generator", "ك.ف.أ", (G, S, O) => O.gen ? G.genKva : 0, "40% من الحمل للمدارس و60% للكليات مقربا لقدرة قياسية", "40% of load for schools, 60% for colleges", "sbc401");
  add("ele_ats", "ele", "الطاقة الاحتياطية", "مفتاح تحويل آلي ATS", "Automatic transfer switch", "عدد", (G, S, O) => O.gen ? 1 : 0, "مع المولد", "With the generator", "sbc401");
  add("ele_fuel", "ele", "الطاقة الاحتياطية", "خزان وقود يومي مع التمديدات لتشغيل 24 ساعة", "Fuel tank for 24 h", "لتر", (G, S, O) => O.gen ? ceil(G.genKva * 0.8 * 0.27 * 24 * 0.6 / 100) * 100 : 0, "0.27 لتر لكل ك.واط ساعة × 24 ساعة × 60% تحميل", "0.27 L per kWh × 24 h × 60% load", "sbc401");
  add("ele_pv", "ele", "الطاقة الاحتياطية", "منظومة طاقة شمسية شاملة الألواح والعاكسات والهياكل", "Solar PV system", "ك.واط ذروة", (G, S, O) => O.solar ? R1(G.kva * 0.8 * pvSh(G) * 7 / (5.5 * 0.75)) : 0, "حصة من الحمل لسبع ساعات دراسة ÷ (5.5 ساعات سطوع × 0.75). الحصة نصف الحمل للكليات و30% للمدارس، و15% للمدارس في المستوى الأدنى (الإنارة والمراوح)", "A share of the load for 7 school hours ÷ (5.5 sun hours × 0.75): half for colleges, 30% for schools, 15% for low tier schools (lights and fans)", "team");
  add("ele_bess", "ele", "الطاقة الاحتياطية", "بطاريات تخزين ليثيوم", "Lithium battery storage", "ك.واط ساعة", (G, S, O) => O.solar ? R1(G.kva * 0.8 * pvSh(G) * 2) : 0, "ساعتان من حصة الطاقة الشمسية", "Two hours of the solar share", "team");

  // low current
  add("lc_spk", "lc", "الجرس والنداء العام", "سماعات نداء عام وجرس آلي للحصص", "PA speakers and timed bell", "عدد", G => G.P.classes + G.F * 3 + 4, "سماعة لكل فصل وللممرات والساحة", "One per class, corridors and yard", "team");
  add("lc_paamp", "lc", "الجرس والنداء العام", "مضخم ووحدة تحكم النداء مع مؤقت الجرس", "PA amplifier and bell controller", "طقم", G => 1, "طقم واحد", "One set", "team");
  add("lc_facp", "lc", "إنذار الحريق", "لوحة تحكم إنذار حريق", "Fire alarm control panel", "عدد", (G, S, O) => O.fa ? 1 : 0, "لوحة واحدة (SBC 801)", "One panel (SBC 801)", "sbc801");
  add("lc_smk", "lc", "إنذار الحريق", "كواشف دخان", "Smoke detectors", "عدد", (G, S, O) => O.fa ? ceil(G.gfa / 60) : 0, "كاشف لكل 60 م²", "One per 60 m²", "sbc801");
  add("lc_mcp", "lc", "إنذار الحريق", "نقاط إنذار يدوية", "Manual call points", "عدد", (G, S, O) => O.fa ? G.F * 2 + G.stairs * G.F : 0, "عند المخارج والسلالم", "At exits and stairs", "sbc801");
  add("lc_snd", "lc", "إنذار الحريق", "أجراس وفلاشات إنذار", "Sounders and beacons", "عدد", (G, S, O) => O.fa ? ceil(G.gfa / 150) : 0, "واحدة لكل 150 م²", "One per 150 m²", "sbc801");
  add("lc_facab", "lc", "إنذار الحريق", "كابلات إنذار حريق مقاومة للحريق", "Fire-rated alarm cabling", "م.ط", (G, S, O) => O.fa ? ceil(G.gfa * 1.2) : 0, "1.2 م.ط لكل م²", "1.2 m per m²", "sbc801");
  add("lc_dpt", "lc", "الشبكات", "نقاط بيانات Cat6 مع اللوحات", "Cat6 data points", "نقطة", (G, S, O) => O.net ? G.P.classes + (G.P.comp || 0) * 32 + ceil(G.P.byCat("a") / 10) + 6 : 0, "نقطة لكل فصل و32 لكل معمل حاسب ونقطة لكل 10 م² إدارة", "One per class, 32 per computer lab, one per 10 m² admin", "team");
  add("lc_sw", "lc", "الشبكات", "مبدلات شبكة 48 منفذ PoE", "48-port PoE switches", "عدد", (G, S, O) => O.net ? max(1, ceil((G.P.classes + (G.P.comp || 0) * 32 + ceil(G.P.byCat("a") / 10) + 6) / 40)) : 0, "مبدل لكل 40 نقطة", "One per 40 points", "team");
  add("lc_rack", "lc", "الشبكات", "خزائن اتصالات مع لوحات التوزيع", "Communication racks", "عدد", (G, S, O) => O.net ? G.F : 0, "خزانة لكل دور", "One per floor", "team");
  add("lc_ap", "lc", "الشبكات", "نقاط وصول لاسلكية Wi-Fi", "Wi-Fi access points", "عدد", (G, S, O) => O.net ? ceil(G.gfa / 150) : 0, "نقطة لكل 150 م²", "One per 150 m²", "team");
  add("lc_cam", "lc", "كاميرات المراقبة", "كاميرات مراقبة IP داخلية وخارجية", "IP CCTV cameras", "عدد", (G, S, O) => O.cctv ? G.F * 4 + ceil(G.sitePer / 40) + 2 : 0, "الممرات والمداخل ومحيط الموقع", "Corridors, entrances and perimeter", "team");
  add("lc_nvr", "lc", "كاميرات المراقبة", "مسجل شبكي NVR مع أقراص التخزين", "Network video recorder", "عدد", (G, S, O) => O.cctv ? max(1, ceil((G.F * 4 + ceil(G.sitePer / 40) + 2) / 32)) : 0, "مسجل لكل 32 كاميرا", "One per 32 cameras", "team");

  // HVAC
  add("ed_split", "hvac", "التكييف", "وحدات تكييف منفصلة سبليت أو كاسيت شاملة التمديدات والتركيب", "Split or cassette air conditioners installed", "طن تبريد", G => R1(G.tr), "المساحة المكيفة ÷ 16 م² لكل طن", "Conditioned area ÷ 16 m² per TR", "sbc501");
  add("hv_exf", "hvac", "التهوية", "مراوح شفط لدورات المياه والمعامل", "Exhaust fans to toilets and labs", "عدد", G => ceil(G.P.wc / 3) + G.P.labs, "مروحة لكل ثلاثة مراحيض ولكل معمل", "One per three toilets and per lab", "sbc501");
  add("hv_cond", "hvac", "التهوية", "تمديدات صرف التكثيف", "Condensate drain piping", "م.ط", G => ceil(G.tr / 2) * 6, "6 م لكل وحدة", "6 m per unit", "sbc501");

  // plumbing
  add("pl_wc", "plb", "الأدوات الصحية", "مراحيض كاملة مع الخزان", "WCs complete", "عدد", G => G.P.wc, "مرحاض لكل 25 طالبة ولكل 50 طالبا ولكل 15 موظفا (منظمة الصحة العالمية)", "One per 25 girls, 50 boys, 15 staff (WHO)", "who");
  add("ed_uri", "plb", "الأدوات الصحية", "مباول كاملة مع صمام الدفق", "Urinals complete", "عدد", G => G.P.uri, "مبولة لكل 50 طالبا", "One per 50 boys", "who", "pl_wb");
  add("pl_wb", "plb", "الأدوات الصحية", "مغاسل أيدي ومشارب مياه للطلاب", "Wash basins and drinking points", "عدد", G => G.P.wb + ceil(G.S / 75), "مغاسل دورات المياه ونقطة شرب لكل 75 طالبا", "Toilet basins and one drinking point per 75 students", "who");
  add("pl_sink", "plb", "الأدوات الصحية", "أحواض المعامل وغرف التحضير", "Laboratory and preparation sinks", "عدد", G => (G.P.sci || 0) * 6 + (G.P.kind === "college" ? G.P.labs * 4 : 0) + 2, "6 لكل معمل علوم في المدرسة و4 لكل معمل في الكلية", "6 per school science lab, 4 per college lab", "team");
  add("pl_eye", "plb", "الأدوات الصحية", "غسالات عيون ودش طوارئ للمعامل", "Eye wash and emergency showers", "عدد", G => G.P.labs ? max(1, G.P.labs - (G.P.comp || 0)) : 0, "واحدة لكل معمل علمي", "One per science lab", "team");
  add("pl_fd", "plb", "الأدوات الصحية", "صفايات أرضية", "Floor drains", "عدد", G => ceil(G.P.wc / 2) + G.P.labs, "صفاية لكل مرحاضين ولكل معمل", "One per two toilets and per lab", "sbc701");
  add("pl_wsp", "plb", "التمديدات", "تمديدات تغذية مياه PPR مع العزل", "PPR water supply piping", "م.ط", G => ceil((G.P.wc + G.P.wb) * 8 + G.L * G.F), "8 م لكل جهاز صحي وخط رئيسي لكل دور", "8 m per fixture and a main per floor", "sbc701");
  add("pl_drn", "plb", "التمديدات", "تمديدات صرف داخلية uPVC مع التهوية", "uPVC drainage piping", "م.ط", G => ceil((G.P.wc + G.P.wb + G.P.uri) * 5 + G.L * G.F * 0.5), "5 م لكل جهاز صحي", "5 m per fixture", "sbc701");
  add("pl_rwp", "plb", "التمديدات", "مزاريب ومواسير صرف الأمطار", "Rainwater outlets and pipes", "م.ط", G => ceil(G.A0 / 100) * (G.fh * G.F + 2), "مزراب لكل 100 م² من السطح", "One per 100 m² of roof", "sbc701");
  add("pl_mh", "plb", "التمديدات", "غرف تفتيش خرسانية مع الأغطية", "RC manholes", "عدد", G => ceil(G.Pm / 25) + 2, "غرفة كل 25 م", "One per 25 m", "sbc701");
  add("pl_extd", "plb", "التمديدات", "مواسير صرف خارجية حتى خزان التحليل", "External drainage pipes", "م.ط", G => ceil(G.Pm * 0.6 + 20), "حول المبنى حتى الخزان", "Around the building to the tank", "sbc701");
  add("pl_whtr", "plb", "التمديدات", "سخانات مياه كهربائية للإدارة والمقصف", "Electric water heaters", "عدد", (G, S, O) => 1 + (O.canteen ? 1 : 0) + (G.P.kind === "college" ? G.F : 0), "للإدارة والمقصف", "Admin and canteen", "team");
  add("pl_trans", "plb", "المضخات والخزانات", "مضخات نقل من الخزان الأرضي إلى العلوي", "Transfer pumps", "طقم", G => 1, "طقم عامل واحتياطي", "Duty and standby set", "sbc701");
  add("pl_rtank", "plb", "المضخات والخزانات", "خزانات مياه علوية", "Roof water tanks", "لتر", G => ceil(G.water * 1000 / 500) * 500, "استهلاك يوم واحد", "One day of demand", "sbc701");

  // fire fighting
  add("ff_ext", "ff", "الطفايات", "طفايات يدوية بودرة وثاني أكسيد الكربون", "Portable extinguishers", "عدد", G => ceil(G.gfa / 150) + (G.P.labs || 0) + 2, "طفاية لكل 150 م² ولكل معمل", "One per 150 m² and per lab", "sbc801");
  add("ff_hose", "ff", "الخراطيم", "صناديق خراطيم حريق", "Fire hose reel cabinets", "عدد", G => G.lv === 2 || isC(G) ? G.F * max(2, ceil(G.L / 45)) : 0, "كل 45 م في كل دور (المستوى الأعلى والكليات)", "Every 45 m per floor (high tier and colleges)", "sbc801");
  add("ff_pipe", "ff", "الخراطيم", "الخطوط الرئيسية والصواعد لشبكة الحريق", "Fire mains and risers", "م.ط", G => G.lv === 2 || isC(G) ? ceil(G.L * G.F + G.fh * G.F * 2 + 40) : 0, "خط لكل دور وصاعدان", "A main per floor and two risers", "sbc801");
  add("ff_pump", "ff", "المضخات", "مجموعة مضخات حريق مع اللوحات", "Fire pump set", "طقم", G => (G.lv === 2 || isC(G)) && G.gfa > 2500 ? 1 : 0, "للمباني أكبر من 2,500 م²", "For buildings above 2,500 m²", "sbc801");
  add("ff_fdc", "ff", "الخراطيم", "وصلة الدفاع المدني", "Fire brigade inlet", "عدد", G => G.lv === 2 || isC(G) ? 1 : 0, "مع شبكة الحريق", "With the fire main", "sbc801");

  // lifts
  add("vt_pass", "vt", "المصاعد", "مصعد ركاب 1000 كغ مناسب لذوي الإعاقة", "Passenger lift 1000 kg, accessible", "عدد", G => G.lifts, "مصعد لكل 4,000 م² للكليات وللمستوى الأعلى متعدد الأدوار", "One per 4,000 m² for colleges and the high tier", "sbc201");

  // site and ancillary buildings: the guard room and canteen are priced at the main building rate per m2 (same specification)
  add("ex_clear", "ext", "تجهيز الموقع", "تنظيف الموقع وإزالة المخلفات والتسوية", "Site clearance and grading", "م²", G => ceil(G.site), "مساحة الموقع", "Site area", "team");
  add("ex_fence", "ext", "السور والبوابات", "سور خارجي بارتفاع 2.4 م مع الأساسات والأعمدة", "Boundary wall 2.4 m complete", "م.ط", (G, S, O) => O.wall ? ceil(G.sitePer) : 0, "محيط الموقع", "Site perimeter", "sdrpy");
  add("ex_gate", "ext", "السور والبوابات", "بوابات حديدية للمداخل", "Steel gates", "عدد", (G, S, O) => O.wall ? (isC(G) ? 3 : 2) : 0, "مدخل الطلاب ومدخل الخدمات", "Student and service entrances", "team");
  add("ed_guardb", "ext", "المباني الملحقة", "غرفة حارس مع دورة مياه، بنفس مواصفة المبنى", "Guard room with toilet, same specification", "م²", (G, S, O) => O.guard ? (isC(G) ? 24 : 16) : 0, "16 م² للمدارس و24 م² للكليات", "16 m² for schools, 24 m² for colleges", "sdrpy", "@bld");
  add("ed_canb", "ext", "المباني الملحقة", "مبنى المقصف مع المخزن والمغسلة", "Canteen building with store and sink", "م²", (G, S, O) => O.canteen && !isC(G) ? ceil(30 + G.S * 0.04) : 0, "30 م² و0.04 م² لكل طالب", "30 m² plus 0.04 m² per student", "sdrpy", "@bld");
  add("ex_canopy", "ext", "الساحات والمظلات", "مظلة حديدية لساحة الطابور", "Steel shade for the assembly yard", "م²", (G, S, O) => O.shade ? ceil(min(900, G.S * 0.3)) : 0, "0.3 م² لكل طالب وبحد أعلى 900 م²", "0.3 m² per student up to 900 m²", "sdrpy");
  add("ex_inter", "ext", "الساحات والمظلات", "بلاط متداخل للساحات والممرات", "Interlocking pavers to yards and paths", "م²", G => ceil(G.S * (isC(G) ? 1.2 : G.lv ? 2 : 0.5)), "ساحة 2 م² لكل طالب في المدارس و1.2 في الكليات، و0.5 للمدارس في المستوى الأدنى", "Yard 2 m² per student in schools and 1.2 in colleges, 0.5 in low tier schools", "inee");
  add("ed_court", "ext", "الساحات والمظلات", "ملعب متعدد الاستخدام بأرضية خرسانية ودهان أكريليك مع المرمى والسلال", "Multi-use court, concrete with acrylic coating and posts", "م²", (G, S, O) => O.court ? (isC(G) ? 2 : (G.P.classes >= 12 ? 1 : 0)) * 420 : 0, "ملعب 28 × 15 م، وملعبان للكليات", "Court 28 × 15 m, two for colleges", "team");
  add("ex_asph", "ext", "الطرق والمواقف", "طرق ومواقف أسفلتية", "Asphalt roads and parking", "م²", G => lowSch(G) ? 0 : ceil(G.park * 28 + 150), "عدد المواقف × 28 م² ومسار الخدمات (لا تشمل المدارس في المستوى الأدنى)", "Parking × 28 m² plus service road (not in low tier schools)", "team");
  add("ex_kerb", "ext", "الطرق والمواقف", "بردورات خرسانية", "Precast kerbs", "م.ط", G => lowSch(G) ? 0 : ceil(sqrt(G.park * 28 + 150) * 4 + G.S * 0.05), "حدود الطرق والساحات", "Road and yard edges", "team");
  add("ex_land", "ext", "التشجير", "تشجير مع شبكة الري بالتنقيط", "Landscaping with drip irrigation", "م²", G => lowSch(G) ? 0 : ceil(G.site * 0.06), "6% من الموقع", "6% of the site", "team");
  add("ex_storm", "ext", "الشبكات الخارجية", "تصريف مياه الأمطار بالقنوات والمصافي", "Storm water channels", "م.ط", G => lowSch(G) ? 0 : ceil(G.sitePer * 0.5), "نصف محيط الموقع", "Half the site perimeter", "sbc701");
  add("ex_wnet", "ext", "الشبكات الخارجية", "شبكة مياه خارجية", "External water network", "م.ط", G => ceil(G.sitePer * 0.4), "من الخزان إلى المباني", "Tank to buildings", "sbc701");
  add("ex_conn", "ext", "الشبكات الخارجية", "توصيل الخدمات العامة (كهرباء ومياه واتصالات)", "Utility connections", "طقم", G => isC(G) ? 3 : 2, "توصيلتان للمدرسة وثلاث للكلية", "Two for a school, three for a college", "team");
  add("ex_sub", "ext", "المباني الملحقة", "غرفة المولد والمحول والمضخات", "Generator, transformer and pump room", "م²", (G, S, O) => O.gen || G.tx ? ceil(20 + G.kva / 25) : 0, "حسب قدرة المولد والمحول", "By generator and transformer size", "sbc401");
  add("ex_well", "ext", "مصدر المياه", "حفر بئر ارتوازي مع التبطين والاختبار", "Borehole with casing and test", "م.ط", (G, S, O) => O.well ? 150 : 0, "عمق 150 م افتراضيا", "150 m default depth", "who");
  add("ex_wellp", "ext", "مصدر المياه", "مضخة غاطسة مع اللوحة والخط الناقل", "Submersible pump set", "طقم", (G, S, O) => O.well ? 1 : 0, "مضخة للبئر", "One pump", "who");

  // furniture and teaching equipment
  const seats = G => isC(G) ? ceil(G.S * 0.6 / 40) * 40 : G.P.n * G.P.spc;
  add("ed_desk", "ffe", "الأثاث التعليمي", "مقاعد الطلاب: طاولة وكرسي لكل طالب", "Student desks and chairs, per student", "مقعد", (G, S, O) => O.ffe ? seats(G) : 0, "مقعد لكل طالب في الفصول والقاعات", "One per student place", "moe");
  add("ed_tset", "ffe", "الأثاث التعليمي", "مكتب وكرسي المعلم", "Teacher desk and chair", "طقم", (G, S, O) => O.ffe ? G.P.classes + G.P.labs + (G.P.kind === "college" ? max(1, ceil(G.S / 1000)) : 0) : 0, "لكل فصل وقاعة ومعمل", "Per class, room and lab", "moe");
  add("ed_board", "ffe", "الأثاث التعليمي", "سبورة بيضاء مغناطيسية 122 × 242 سم", "Magnetic whiteboard 122 × 242 cm", "عدد", (G, S, O) => O.ffe ? G.P.classes + G.P.labs : 0, "لكل فصل ومعمل", "Per class and lab", "moe");
  add("ed_ifp", "ffe", "الأثاث التعليمي", "شاشة تفاعلية 75 بوصة مع الحامل والتركيب", "75 inch interactive display installed", "عدد", (G, S, O) => O.ffe && O.smart ? G.P.classes + G.P.labs + (isC(G) ? max(1, ceil(G.S / 1000)) : 0) : 0, "لكل فصل وقاعة ومعمل", "Per class, room and lab", "team");
  add("ed_labst", "ffe", "تجهيز المعامل", "أثاث المعامل العلمية: طاولات مقاومة للكيماويات مع المغاسل والخدمات لكل طالب", "Science lab furniture per student station", "محطة", (G, S, O) => O.ffe ? (isC(G) ? (G.P.sp.find(x => x.k === "lab" && !x.off) || { n: 0 }).n * 24 : (G.P.sci || 0) * 24) : 0, "24 محطة لكل معمل", "24 stations per lab", "team");
  add("ed_pc", "ffe", "تقنية المعلومات", "أجهزة حاسب مكتبية مع الشاشة والتراخيص", "Desktop computers with licences", "جهاز", (G, S, O) => O.ffe ? (G.P.comp || 0) * (isC(G) ? 31 : 26) + ceil(G.staff / (isC(G) ? 2 : 4)) + 4 : 0, "حواسيب المعامل والإدارة والمكتبة", "Lab, admin and library computers", "team");
  add("ed_cdesk", "ffe", "تقنية المعلومات", "طاولات وكراسي معمل الحاسب", "Computer lab desks and chairs", "مقعد", (G, S, O) => O.ffe ? (G.P.comp || 0) * (isC(G) ? 31 : 26) : 0, "مقعد لكل جهاز", "One per computer", "team");
  add("ed_lib", "ffe", "المكتبة والإدارة", "رفوف المكتبة وطاولات الاطلاع", "Library shelving and reading furniture", "م²", (G, S, O) => O.ffe ? ceil((G.P.sp.find(x => x.k === "lib" && !x.off) || { area: 0 }).area) : 0, "مساحة المكتبة", "Library area", "team");
  add("ed_admf", "ffe", "المكتبة والإدارة", "أثاث الإدارة وغرف المعلمين والمكاتب", "Administration and staff room furniture", "م²", (G, S, O) => O.ffe ? ceil(G.P.byCat("a")) : 0, "مساحة الإدارة والمكاتب", "Administration and office area", "team");
  add("ed_seat", "ffe", "تجهيز القاعات", "كراسي مدرجات ثابتة بطاولة كتابة", "Fixed lecture theatre seats with writing tablet", "مقعد", (G, S, O) => O.ffe && isC(G) ? G.P.thSeats : 0, "مقاعد المدرجات", "Lecture theatre seats", "team");
  add("ed_wshop", "ffe", "تجهيز المعامل", "تجهيز الورش الهندسية بالمعدات والآلات", "Engineering workshop equipment", "م²", (G, S, O) => O.ffe && isC(G) ? (G.P.wsh || 0) * 300 : 0, "مساحة الورش", "Workshop area", "team");
  add("ed_skill", "ffe", "تجهيز المعامل", "تجهيز معمل المهارات السريرية بالأسرة والدمى التدريبية", "Clinical skills lab equipment set", "معمل", (G, S, O) => O.ffe && isC(G) ? (G.P.skl || 0) : 0, "طقم لكل معمل", "One set per lab", "team");

  // apparatus: the laboratory lines above are furniture only
  const labN = G => (G.P.sp.find(x => x.k === "lab" && !x.off) || { n: 0 }).n;
  add("ed_apps", "ffe", "تجهيز المعامل", "أجهزة معمل العلوم المدرسي لعدد 24 طالبا: مجاهر وموازين وأجهزة قياس وزجاجيات", "School science laboratory apparatus, 24 students", "معمل", (G, S, O) => O.ffe && O.app && !isC(G) ? G.P.sci || 0 : 0, "طقم لكل معمل", "One set per lab", "team");
  add("ed_appu", "ffe", "تجهيز المعامل", "أجهزة المعامل العلمية والصحية الجامعية لعدد 24 طالبا", "University science and health laboratory apparatus, 24 students", "معمل", (G, S, O) => O.ffe && O.app && isC(G) && G.P.ty !== "eng" ? labN(G) : 0, "طقم لكل معمل", "One set per lab", "team");
  add("ed_appe", "ffe", "تجهيز المعامل", "أجهزة المعامل الهندسية لعدد 24 طالبا: موائع وحرارة وإلكترونيات وتحكم", "Engineering laboratory apparatus, 24 students", "معمل", (G, S, O) => O.ffe && O.app && isC(G) && G.P.ty === "eng" ? labN(G) : 0, "طقم لكل معمل", "One set per lab", "team");
  add("ed_hlth", "ffe", "الصحة والمقصف", "تجهيز غرفة الصحة المدرسية: سرير فحص وميزان وإسعافات أولية وخزانة أدوية", "School health room set", "غرفة", (G, S, O) => O.ffe && O.app && !isC(G) ? 1 : 0, "طقم واحد", "One set", "team");
  add("ed_cant", "ffe", "الصحة والمقصف", "تجهيز المقصف: ثلاجة عرض وطاولات تحضير وحوض وسخان", "Canteen equipment", "طقم", (G, S, O) => O.ffe && O.app && O.canteen && !isC(G) ? 1 : 0, "طقم واحد مع المقصف", "One set with the canteen", "team");

  // preliminaries: studies by quantity, general requirements as a share of the works (same shares as the health works)
  add("pre_geo", "pre", "الدراسات الأولية", "جسات التربة مع الاختبارات المعملية وتقرير التربة", "Geotechnical boreholes and report", "جسة", G => max(3, ceil(G.A0 / 400)), "جسة لكل 400 م² من المسقط وثلاث على الأقل (SBC 303)", "One per 400 m² of footprint, at least three", "sbc301");
  add("pre_topo", "pre", "الدراسات الأولية", "الرفع المساحي للموقع", "Topographic survey", "م²", G => ceil(G.site), "مساحة الموقع", "Site area", "team");
  const PCT = [["pre_site", "متطلبات عامة", "تجهيز الموقع والمكاتب المؤقتة وإزالتها", "Site establishment", [2.5, 3, 4]],
    ["pre_ins", "متطلبات عامة", "التأمينات والضمانات البنكية", "Insurances and bonds", [1.2, 1.5, 2]],
    ["pre_hse", "متطلبات عامة", "الصحة والسلامة المهنية والأمن بالموقع", "Health, safety and security", [0.8, 1, 1.5]],
    ["pre_test", "متطلبات عامة", "الاختبارات والتشغيل التجريبي", "Testing and commissioning", [0.8, 1, 1.2]],
    ["pre_doc", "متطلبات عامة", "مخططات التنفيذ وكما نفذ والأدلة", "Shop and as-built drawings, manuals", [0.6, 0.8, 1.2]]];

  const ITEM = {}; IT.forEach(it => ITEM[it.id] = it);

  // E: inputs; A: server data (rates); returns lines and totals
  function build(E, A) {
    E = E || {};
    const lv = max(0, min(2, E.lv | 0)), O = options(E), P = programme(E, O), G = geom(E, P, O);
    const S = window.HFCE_WORKS ? window.HFCE_WORKS.struct(G) : null;
    const rates = (A && A.works && A.works.rates) || {}, er = (A && A.edu && A.edu.rates) || {};   // school and college rates come first, the shared works rates complete them
    const lines = [];
    const push = (it, q0, p0, missing) => {
      const q = E.q && E.q[it.id] != null ? Number(E.q[it.id]) : q0, pOv = E.p && E.p[it.id] != null ? Number(E.p[it.id]) : null, p = pOv != null ? pOv : p0;
      const off = !!(Array.isArray(E.off) && E.off.includes(it.id));
      lines.push({ id: it.id, d: it.d, s: it.s, ar: it.ar, en: it.en, u: it.u, q0, q, p0, p, amt: off ? 0 : q * p, off, edited: q !== q0 || pOv != null, basis: it.basis, ben: it.ben, ref: it.ref, missing });
    };
    const rnq = (u, v) => u === "طن" || u.startsWith("م") || u.startsWith("ك") || u === "لتر" ? Math.round(v * 10) / 10 : Math.round(v);
    const later = [];
    IT.forEach(it => {
      if (!S && it.d === "str") return;
      let q0 = rnq(it.u, it.q(G, S, O, P));
      if (!(q0 > 0)) return;
      if (it.rk === "@bld") { later.push([it, q0]); return; }
      const r = er[it.rk] || rates[it.rk], p0 = r ? Number(r[lv]) || 0 : 0;
      push(it, q0, p0, !r);
    });
    // ancillary buildings at the main building rate per m2 (structure, finishes and services, without site and preliminaries)
    const bldAmt = lines.filter(l => ["str", "arc", "ele", "plb", "hvac", "lc"].includes(l.d)).reduce((s, l) => s + l.q * l.p, 0);
    G.bldRate = G.gfa > 0 ? bldAmt / G.gfa : 0;
    later.forEach(([it, q0]) => push(it, q0, Math.round(G.bldRate * 1.1), false));
    const base = lines.filter(l => l.d !== "ffe").reduce((s, l) => s + l.amt, 0);
    PCT.forEach(([id, s, ar, en, pc]) => {
      const pct0 = pc[lv], pct = E.q && E.q[id] != null ? Number(E.q[id]) : pct0, off = !!(Array.isArray(E.off) && E.off.includes(id));
      lines.push({ id, d: "pre", s, ar, en, u: "%", q0: pct0, q: pct, p0: base / 100, p: base / 100, amt: off ? 0 : pct * base / 100, off, edited: pct !== pct0,
        basis: "نسبة من قيمة الأعمال حسب المستوى", ben: "Share of the works value by tier", ref: "team", missing: false });
    });
    const tot = {}; DORD.forEach(k => tot[k] = 0);
    lines.forEach(l => { tot[l.d] += l.amt; });
    const b = DORD.filter(k => DISC[k].grp === "b").reduce((s, k) => s + tot[k], 0), x = tot.ext, f = tot.ffe;
    return { lines, tot, b, x, f, total: b + x + f, G, P, O, lv, S };
  }

  // ---------------------------------------------------------------- rehabilitation of an existing school or college
  // Same method as the health facilities: each line of the new-build bill is renewed at a share set by the level (light,
  // medium, comprehensive) or by the condition survey of its discipline (NHS Estatecode grades, FCA renewal cost), at the
  // same unit rate. Shares come from the health table where the section is the same; the sections that differ map to the
  // nearest one, and block walls (not in the health table) are a team assumption. Furniture stays a separate package.
  const RHA = { "arc|المباني": [0, 0.05, 0.15], "arc|النوافذ": "arc|النوافذ والواجهات", "arc|التجهيزات": "arc|التجهيزات الثابتة",
    "ele|التغذية والتوزيع": "ele|التغذية والتوزيع الرئيسي", "hvac|التكييف": "hvac|معدات التكييف" };
  const RHX_EDU = { rh_icra: { ar: "الحماية المؤقتة وفصل مناطق العمل عن الطلاب والعاملين والتنفيذ على مراحل خارج أوقات الدراسة حيث أمكن",
    en: "Temporary protection, separation of the works from students and staff, and phasing outside school hours where possible", basis: "نسبة من قيمة أعمال التأهيل", ref: "team" } };
  const CS_G = ["A", "B", "C", "D"];
  function rhShare(l, k, srv) {
    let key = l.d + "|" + l.s; const a = RHA[key], t = srv || (window.HFCE_WORKS && window.HFCE_WORKS.RH) || {};
    if (Array.isArray(a) && !t[key]) return a[k - 1];
    if (typeof a === "string") key = a;
    const v = t[key] || t[l.d]; return v ? Number(v[k - 1]) || 0 : 0;
  }
  // W: result of build(); k: 1 light, 2 medium, 3 comprehensive; E: the project ({ rh: { k: { id: share } }, cs: { d: { g, p }, x }, off })
  function rehab(W, k, A, E) {
    k = max(1, min(3, k | 0));
    const srv = A && A.works && A.works.rehab, ed = (E && E.rh && E.rh[k]) || {}, cs = E && E.cs && typeof E.cs === "object" ? E.cs : null, lines = [];
    const csOn = d => !!(cs && cs[d] && CS_G.includes(cs[d].g)), csSh = d => /[CD]/.test(cs[d].g) ? max(0, min(100, Number(cs[d].p) || 0)) / 100 : 0;
    const rq = (u, v) => u === "طن" || u.startsWith("م") || u.startsWith("ك") || u === "لتر" ? R1(v) : Math.round(v * 10) / 10;
    W.lines.filter(l => l.u !== "%" && l.d !== "ffe").forEach(l => {
      const byCs = csOn(l.d), sh0 = byCs ? csSh(l.d) : rhShare(l, k, srv), sh = ed[l.id] != null ? max(0, min(3, Number(ed[l.id]) || 0)) : sh0;
      if (!(sh0 > 0) && ed[l.id] == null) return;
      lines.push(Object.assign({}, l, { qn: l.q, sh, sh0, q: rq(l.u, l.q * sh), amt: l.off ? 0 : l.q * sh * l.p, edited: l.edited || sh !== sh0, cs: byCs }));
    });
    const sum = f => lines.filter(f).reduce((a, l) => a + l.amt, 0), base = sum(() => true);
    const renew = sum(l => l.d !== "str" && l.d !== "ext"), strNew = W.tot.str || 0, xp = (srv && srv.extras) || {};
    ((window.HFCE_WORKS && window.HFCE_WORKS.RHX) || []).forEach(x0 => {
      const x = Object.assign({}, x0, RHX_EDU[x0.id] || {});
      if (x.id === "rh_struct" && csOn("str") && ed[x.id] == null) return;
      const pc0 = Number((xp[x.id] || x.pct)[k - 1]) || 0, pc = ed[x.id] != null ? Number(ed[x.id]) || 0 : pc0;
      if (!(pc0 > 0) && ed[x.id] == null) return;
      const on = x.on === "renew" ? renew : x.on === "str" ? strNew : base, off = !!(E && Array.isArray(E.off) && E.off.includes(x.id));
      lines.push({ id: x.id, d: "rh", s: x.s, ar: x.ar, en: x.en, u: "%", q0: pc0, q: pc, qn: null, sh: null, sh0: null, p0: on / 100, p: on / 100, amt: off ? 0 : pc * on / 100,
        off, edited: pc !== pc0, basis: x.basis, ben: x.en, ref: x.ref, rhx: 1, missing: false });
    });
    const base2 = lines.reduce((a, l) => a + l.amt, 0);
    W.lines.filter(l => l.u === "%").forEach(l => lines.push(Object.assign({}, l, { p0: base2 / 100, p: base2 / 100, amt: l.off ? 0 : l.q * base2 / 100 })));
    W.lines.filter(l => l.d === "ffe").forEach(l => lines.push(l));
    const tot = {}; DORD.forEach(d => tot[d] = 0); lines.forEach(l => { tot[l.d] += l.amt; });
    const b = DORD.filter(d => DISC[d].grp === "b").reduce((a, d) => a + tot[d], 0), x = tot.ext, f = tot.ffe;
    const all = DORD.filter(d => !["rh", "pre", "ffe"].includes(d) && W.tot[d] > 0);
    return { lines, tot, b, x, f, total: b + x + f, G: W.G, P: W.P, O: W.O, lv: W.lv, S: W.S, k, rehab: true, N: W,
      cs: { all, done: all.filter(csOn), x: !!(cs && cs.x) }, fci: (W.b + W.x) > 0 ? (b + x) / (W.b + W.x) : 0 };
  }

  window.HFCE_EDU = { DISC, PAR, DORD, REFS, STAGE, GENDER, CTYPE, OPTS, IT, ITEM, CS_G, options, programme, geom, build, rehab, rhShare };
})();

/* ---------------- education pricer page ---------------- */
(function () {
  const $ = id => document.getElementById(id);
  const KEY = "hcp-edu-v1";
  const DEF = { kind: "school", stage: "sec", classes: 24, spc: "", gender: "boys", ctype: "sci", students: 1000, lv: 1, cls: 2, loc: 0, floors: "", year: 2026, opt: {}, q: {}, p: {}, off: [], sx: [], scope: 0, cs: {}, rh: {} };
  let E = null, F = { d: "", q: "", ed: false }, last = null;
  const H = () => window.__eduHost;
  const EN = () => !!(window.__i18n && window.__i18n.EN);
  const L = () => window.HFCE_EDU;
  // schools and colleges are separate sectors, each with its own saved project
  const keyOf = k => KEY + "-" + (k === "college" ? "college" : "school");
  function load(kind) {
    const k = kind === "college" ? "college" : "school";
    try { const s = JSON.parse(localStorage.getItem(keyOf(k)) || "null"); if (s && typeof s === "object") return Object.assign({}, DEF, s, { kind: k }); } catch (e) {}
    return Object.assign(JSON.parse(JSON.stringify(DEF)), { kind: k });
  }
  function save() { try { localStorage.setItem(keyOf(E.kind), JSON.stringify(E)); } catch (e) {} }
  const fmt = v => new Intl.NumberFormat("en-US").format(Math.round(Number(v) || 0));
  const fmt1 = v => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(Math.round((Number(v) || 0) * 10) / 10);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pctTxt = v => (v >= 1 ? "+" : "−") + Math.round(Math.abs(v - 1) * 100) + "%";
  const sgn = d => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.round(Math.abs(d) * 100) + "%";
  const NAME = { school: "مسعر المدارس", college: "مسعر الكليات" };
  const T = (ar, en) => EN() ? en : ar;
  const nm = o => o ? (EN() ? o.en : o.ar) : "";
  const CLSN = [null, ["مبدئي", "preliminary"], ["تفصيلي", "detailed"], ["نهائي", "final"]];
  const scName = R => ((R.A && R.A.scopes) || ["بناء جديد", "إعادة تأهيل خفيف", "إعادة تأهيل متوسط", "إعادة تأهيل شامل"])[R.sk || 0];

  // ---------------------------------------------------------------- pricing
  function price(E, pk) {
    pk = pk || { w: 1, f: 1 };
    const A = H().A(), Lb = L(), YE = A.countries.find(c => c.id === "YE") || A.countries[0], loc = YE.locations[E.loc] || YE.locations[0];
    // rehabilitation of an existing building: the new-build bill renewed at the level or condition-survey shares
    const sk = [1, 2, 3].includes(+E.scope) ? +E.scope : 0, WN = Lb.build(E, A), W = sk ? Lb.rehab(WN, sk, A, E) : WN;
    // preliminary: rate per m2 and furniture per student of a standard size at the same tier and options
    const std = Object.assign({}, E, { classes: 24, students: 1000, spc: "", floors: "", q: {}, p: {}, off: [], cs: {}, rh: {} }), W00 = Lb.build(std, A), W0 = sk ? Lb.rehab(W00, sk, A, std) : W00;
    const rB = W0.G.gfa > 0 ? (W0.b + W0.x) / W0.G.gfa : 0, rF = W0.P.S > 0 ? W0.f / W0.P.S : 0;
    const cls = [1, 2, 3].includes(+E.cls) ? +E.cls : 2;
    const wk = (cls === 1 ? W.G.gfa * rB : W.b + W.x) * (loc.f || 1) * (pk.w ? 1 : 0), ffe = (cls === 1 ? W.P.S * rF : W.f) * (pk.f ? 1 : 0);
    // confirmed only by sources: a quantity from a drawing and a price from a valid quotation (confirmation templates)
    const CF = H().cf, S0 = E.cf && typeof E.cf === "object" ? E.cf : null, live = S0 ? CF.price(S0) : {};
    let all = 0, ok = 0; W.lines.forEach(l => { if (l.off || l.u === "%" || !(l.d === "ffe" ? pk.f : pk.w)) return; all += l.amt; ok += l.amt * CF.share(S0, live, "d:" + l.id, l.q, l.p); });
    const conf = all > 0 ? ok / all : 0;
    // design contingency on the building works by estimate level (GSA P120 table 2), on top of the construction contingency
    const S = A.scope || { soft: [0.1], cont: [0.1] }, DC = Array.isArray(S.dcont) ? S.dcont : [0, 0.1, 0.07, 0.05];
    // a final estimate takes effect once sources confirm 60% of the value; until then it is priced as detailed
    const FIN = 0.6, pend = cls === 3 && conf < FIN, eff = pend ? 2 : cls;
    const dcr = eff === 3 ? (DC[3] || 0) * Math.max(0, Math.min(1, (1 - conf) / (1 - FIN))) : (DC[eff] || 0);
    const soft = wk * S.soft[0], dc = wk * dcr, cont = (wk + soft) * S.cont[0] + dc + ffe * S.cont[0];
    const IX = H().idxState(A), yr = Number(E.year) || A.baseYear;
    const fwd = Math.pow(1 + A.esc, Math.max(0, yr - (IX.on ? Math.floor(IX.y) : A.baseYear))), k = (IX.on ? IX.cci : 1) * fwd;
    const base = wk + ffe + soft + cont, total = base * k;
    let rg = cls === 1 ? [0.7, 1.5] : [0.85, 1.25];
    if (eff === 3) { const sf = Math.max(0, Math.min(1, (conf - FIN) / (1 - FIN))); rg = [0.85 + 0.1 * sf, 1.2 - 0.1 * sf]; }
    const alt = cls === 1 ? (W.b + W.x) * (loc.f || 1) + W.f : W.G.gfa * rB * (loc.f || 1) + W.P.S * rF;
    return { W, WN, sk, W0, rB, rF, cls, eff, pend, wk, ffe, soft, cont, dc, dcr, k, base, total, conf, rg, loc, A, alt, IX, mine: wk + ffe, pk, yr };
  }

  // ---------------------------------------------------------------- form
  function seg(name, items, cur) {
    return `<div class="seg" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">` + items.map(([v, lab]) =>
      `<label class="chip"><input type="radio" name="edu-${name}" value="${esc(v)}" ${String(cur) === String(v) ? "checked" : ""}><span>${esc(lab)}</span></label>`).join("") + `</div>`;
  }
  function renderForm() {
    const Lb = L(), A = H().A(), YE = A.countries.find(c => c.id === "YE") || A.countries[0], sc = E.kind === "school";
    let h = "";
    if (sc) {
      h += `<label class="field"><span>نوع المدرسة</span><select data-k="stage">${Object.keys(Lb.STAGE).map(k => `<option value="${k}" ${E.stage === k ? "selected" : ""}>${esc(nm(Lb.STAGE[k]))}</option>`).join("")}</select></label>`;
      h += `<div class="row2"><label class="field"><span>عدد الفصول</span><input type="number" data-k="classes" min="3" max="120" step="1" inputmode="numeric" value="${esc(E.classes)}"></label>`;
      h += `<label class="field"><span>طلاب الفصل</span><input type="number" data-k="spc" min="15" max="60" step="1" inputmode="numeric" placeholder="${(Lb.STAGE[E.stage] || Lb.STAGE.sec).spc}" value="${esc(E.spc)}"></label></div>`;
      h += `<fieldset class="field"><legend>فئة الطلاب</legend>${seg("gender", Object.keys(Lb.GENDER).map(k => [k, nm(Lb.GENDER[k])]), E.gender)}</fieldset>`;
    } else {
      h += `<label class="field"><span>نوع الكلية</span><select data-k="ctype">${Object.keys(Lb.CTYPE).map(k => `<option value="${k}" ${E.ctype === k ? "selected" : ""}>${esc(nm(Lb.CTYPE[k]))}</option>`).join("")}</select></label>`;
      h += `<label class="field"><span>عدد الطلاب</span><input type="number" data-k="students" min="100" max="20000" step="50" inputmode="numeric" value="${esc(E.students)}"></label>`;
    }
    h += `<fieldset class="field"><legend>مستوى التسعير</legend>${seg("lv", (A.levels || []).map((l, i) => [i, l.name]), E.lv)}</fieldset>`;
    h += `<fieldset class="field"><legend>مستوى التقدير</legend>${seg("cls", [[1, "مبدئي"], [2, "تفصيلي"], [3, "نهائي"]], E.cls)}</fieldset>`;
    const SCN = A.scopes || ["بناء جديد", "إعادة تأهيل خفيف", "إعادة تأهيل متوسط", "إعادة تأهيل شامل"];
    h += `<label class="field"><span>نوع المشروع</span><select data-k="scope">${[0, 1, 2, 3].map(i => `<option value="${i}" ${(+E.scope || 0) === i ? "selected" : ""}>${esc(SCN[i])}</option>`).join("")}</select></label>`;
    if (+E.scope) h += `<p class="hint">التأهيل يجدد نسبة من كل بند حسب المستوى، أو حسب تقييم حالة المبنى في صفحة جدول الكميات إن وجد.</p>`;
    h += `<label class="field"><span>موقع المشروع</span><select data-k="loc">${YE.locations.map((l, i) => `<option value="${i}" ${+E.loc === i ? "selected" : ""}>${esc(l.name)} (${esc(l.ex)})</option>`).join("")}</select></label>`;
    h += `<div class="row2${sc ? "" : " wide"}"><label class="field"><span>عدد الأدوار</span><input type="number" data-k="floors" min="1" max="6" step="1" inputmode="numeric" placeholder="تلقائي" value="${esc(E.floors)}"></label>`;
    h += `<label class="field"><span>سنة التنفيذ</span><input type="number" data-k="year" min="2026" max="2045" step="1" value="${esc(E.year)}"></label></div>`;
    const O = Lb.options(E), set = Lb.OPTS[E.kind];
    // optional items in groups; standby power is one choice (none, solar, generator or both) as in the health works
    const box = k => set[k] ? `<label class="edu-opt"><input type="checkbox" data-opt="${k}" ${O[k] ? "checked" : ""} ${set[k].req ? "disabled" : ""}><span>${esc(nm(set[k]))}${set[k].req ? T(" (إلزامي)", " (required)") : ""}</span></label>` : "";
    const pw = O.gen && O.solar ? "both" : O.gen ? "gen" : O.solar ? "solar" : "none";
    const grp = (t, inner) => `<div class="edu-og"><span class="edu-ogt">${esc(t)}</span><div class="edu-opts">${inner}</div></div>`;
    h += `<fieldset class="field wide"><legend>بنود اختيارية</legend><div class="edu-of">` +
      grp(T("المباني الملحقة والموقع", "Ancillary buildings and site"), ["guard", "canteen", "wall", "shade", "court", "hall", "mosque"].map(box).join("")) +
      `<div class="edu-og"><span class="edu-ogt">${T("الطاقة والمياه", "Power and water")}</span><label class="field"><span>${T("مصدر الطاقة الاحتياطية", "Standby power source")}</span><select data-power>` +
      [["none", "بدون", "None"], ["solar", "طاقة شمسية", "Solar PV"], ["gen", "مولد ديزل", "Diesel generator"], ["both", "مولد وطاقة شمسية", "Generator and solar PV"]].map(([v, a, e]) =>
        `<option value="${v}" ${pw === v ? "selected" : ""}>${esc(T(a, e))}</option>`).join("") + `</select></label><div class="edu-opts">${box("well")}</div></div>` +
      grp(T("الأنظمة", "Systems"), ["ac", "fa", "cctv", "net", "smart"].map(box).join("")) +
      grp(T("التشطيب والتأثيث", "Finishes and furniture"), ["stone", "ffe", "app"].map(box).join("")) +
      `</div></fieldset>`;
    h += `<div class="edu-btns"><button type="button" class="btn ghost" data-edu-reset>إعادة المثال الافتراضي</button>${Object.keys(E.q).length + Object.keys(E.p).length + E.off.length ? `<button type="button" class="btn ghost" data-edu-clear>إلغاء تعديلات البنود</button>` : ""}<p class="hint">الاختيار الافتراضي حسب مستوى التسعير، ويمكن تعديله لكل مشروع.</p></div>`;
    $("edu-form").innerHTML = h;
  }

  // ---------------------------------------------------------------- results
  function render() {
    if (!E || !H()) return;
    const Lb = L(), R = price(E), W = R.W, sc = E.kind === "school", en = EN(); last = R;
    $("edu-title").textContent = NAME[E.kind];
    const lvN = (R.A.levels[E.lv] || {}).name || "";
    $("edu-desc").textContent = EN()
      ? (sc ? `${nm(Lb.STAGE[E.stage] || Lb.STAGE.sec)}, ${W.P.n} classrooms, ${fmt(W.P.S)} students, ${nm(Lb.GENDER[E.gender])}` : `${nm(Lb.CTYPE[E.ctype] || Lb.CTYPE.th)}, ${fmt(W.P.S)} students`) +
        `, ${fmt(W.G.gfa)} m² on ${W.G.F} floor${W.G.F > 1 ? "s" : ""}, ${["low", "medium", "high"][E.lv] || ""} tier, ${CLSN[R.eff][1]} estimate${R.pend ? " on its way to final" : ""}, location factor ${(R.loc.f || 1).toFixed(2)}${R.sk ? ", " + ["", "light", "medium", "comprehensive"][R.sk] + " rehabilitation" : ""}`
      : (sc ? `${(Lb.STAGE[E.stage] || Lb.STAGE.sec).ar}، ${W.P.n} فصلا، ${fmt(W.P.S)} طالبا، ${Lb.GENDER[E.gender] ? Lb.GENDER[E.gender].ar : ""}`
      : `${(Lb.CTYPE[E.ctype] || Lb.CTYPE.th).ar}، ${fmt(W.P.S)} طالب`) + `، ${fmt(W.G.gfa)} م² على ${W.G.F} ${W.G.F > 2 ? "أدوار" : W.G.F === 2 ? "دوران" : "دور"}، مستوى ${lvN}، تقدير ${CLSN[R.eff][0]}${R.pend ? " في طريقه للنهائي" : ""}، ${R.loc.name}${R.sk ? "، " + scName(R) : ""}`;
    $("edu-total").textContent = fmt(R.total);
    $("edu-m2").textContent = fmt(R.total / W.G.gfa);
    $("edu-ps").textContent = fmt(R.total / W.P.S);
    $("edu-pc-l").textContent = sc ? T("تكلفة الفصل", "Cost per classroom") : T("التكلفة بالدولار", "Cost in US dollars");
    $("edu-pc").textContent = fmt(sc ? R.total / W.P.n : R.total / (R.A.fx || 3.75));
    $("edu-pc-c").textContent = sc ? T("ر.س", "SAR") : "$";
    $("edu-range").innerHTML = `${T("المدى المتوقع للتقدير", "Expected estimate range")} (${pctTxt(R.rg[0])} / ${pctTxt(R.rg[1])}${R.cls === 3 ? T(`، بنود مؤكدة ${Math.floor(R.conf * 100 + 1e-9)}% من القيمة`, `, confirmed lines ${Math.floor(R.conf * 100 + 1e-9)}% of the value`) : ""}): <span class="num">${fmt(R.total * R.rg[0])}</span> ${T("إلى", "to")} <span class="num">${fmt(R.total * R.rg[1])}</span> ${T("ر.س", "SAR")}`;
    const warn = [];
    if (R.pend) warn.push(T("التقدير محسوب بالمستوى التفصيلي حتى تتأكد 60% من القيمة بمصادرها. ارفع قوالب الكميات والأسعار من شاشة المخرجات.", "The estimate uses the detailed level until sources confirm 60% of the value. Upload the quantity and price templates on the deliverables page."));
    const miss = W.lines.filter(l => l.missing && !l.off).length;
    if (miss) warn.push(T(`${miss} بنود بلا سعر في قاعدة البيانات.`, `${miss} lines have no price in the database.`));
    $("edu-warn").hidden = !warn.length; $("edu-warn").textContent = warn.join(" ");
    // cost build-up and discipline tiles
    const grp = Lb.DORD.filter(d => W.tot[d] > 0 || d === "ffe");
    const tile = (d, lab, v) => `<button type="button" class="card d-tile kt" data-edu-d="${d}" aria-pressed="${F.d === d}"><span class="lab">${esc(lab)}</span><span class="val"><span class="num">${fmt(v)}</span><small>${T("ر.س", "SAR")}</small></span></button>`;
    const mech = ["hvac", "plb", "ff", "vt"].reduce((s, d) => s + W.tot[d], 0);
    let th = tile("", T("جدول الكميات كاملا", "Full bill of quantities"), W.total);
    grp.forEach(d => { if (Lb.DISC[d].par) return; th += tile(d, nm(Lb.DISC[d]), W.tot[d]); if (d === "lc") th += tile("@m", nm(Lb.PAR.mech), mech); });
    $("edu-tiles").innerHTML = th;
    $("edu-build").innerHTML = [[(R.sk ? T("أعمال التأهيل بمعامل الموقع", "Rehabilitation works with the location factor") : T("الأعمال والمباني بمعامل الموقع", "Works and buildings with the location factor")) + " " + (R.loc.f || 1).toFixed(2), R.wk], [T("التأثيث والتجهيزات التعليمية", "Furniture and teaching equipment"), R.ffe],
      [T("التصميم والإشراف", "Design and supervision"), R.soft], [T("الاحتياطي", "Contingency"), R.cont],
      [T("تحديث الأسعار بالمؤشر والتصعيد حتى سنة التنفيذ", "Index update and escalation to the execution year"), R.total - R.base]].map(([a, v]) => `<tr><td data-no-tr>${esc(a)}</td><td class="n num">${fmt(v)}</td></tr>`).join("") +
      `<tr class="total"><td data-no-tr>${T("الإجمالي التقديري", "Estimated total")}</td><td class="n num">${fmt(R.total)}</td></tr>`;
    renderVal(R); renderRat(R); renderProg(R); renderBoq(R); renderCs(R); eclsBars(R); renderOut();
    document.querySelectorAll("#edu select[data-ebqp]").forEach(x => {
      if (!x.options.length) x.innerHTML = [["p", T("مسعر (نسخة داخلية)", "Priced (internal copy)")], ["u", T("غير مسعر (للمقاولين)", "Unpriced (for contractors)")]].map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("");
      x.value = E.bqp === "u" ? "u" : "p"; });
  }
  // the estimate level, the same selector on the calculator, the bill and the deliverables
  const ENOTE = [null, ["التقدير الحالي مبدئي بسعر المتر المربع لمبنى قياسي، والجدول التفصيلي هنا للمراجعة ولا يدخل في الإجمالي.", "The current estimate is preliminary at the rate per m² of a standard building; the detailed bill here is for review and does not enter the total."],
    ["جدول كميات تفصيلي تشتق كمياته من البرنامج الوظيفي، لمرحلة التصميم المبدئي.", "A detailed bill of quantities derived from the functional programme, for the concept design stage."],
    ["الكميات من المخططات والأسعار من العروض تدخل في البنود فتصبح مؤكدة، ويضيق المدى كلما زادت.", "Quantities from drawings and prices from quotations entered in the lines become confirmed, and the range narrows as they grow."]];
  function eclsBars(R) {
    document.querySelectorAll("[data-eclsbar]").forEach((el, j) => {
      el.innerHTML = `<span class="cls-l">${T("مستوى التقدير", "Estimate level")}</span><div class="seg">${[[1, T("مبدئي", "Preliminary")], [2, T("تفصيلي", "Detailed")], [3, T("نهائي", "Final")]].map(([v, n]) =>
        `<label class="chip"><input type="radio" name="ecls-${j}" data-ecls="${v}" ${R.cls === v ? "checked" : ""}><span>${n}</span></label>`).join("")}</div>
        <span class="cls-n" data-no-tr>${R.pend ? esc(T(`تفصيلي، في طريقه للنهائي، المؤكد ${Math.floor(R.conf * 100 + 1e-9)}%.`, `Detailed, on its way to final, ${Math.floor(R.conf * 100 + 1e-9)}% confirmed.`)) + " " : ""}${esc(T(ENOTE[R.eff][0], ENOTE[R.eff][1]))} ${T("المدى", "Range")} ${pctTxt(R.rg[0])} / ${pctTxt(R.rg[1])}.</span>`;
      el.classList.toggle("pre", R.cls === 1);
    });
  }
  // ---------------------------------------------------------------- deliverables: packages, document data, quotation, bills, booklet
  function outO() {
    if (!E.out || typeof E.out !== "object") E.out = {};
    const o = E.out; if (o.w == null) o.w = 1; if (o.f == null) o.f = 1;
    return o;
  }
  const OF = [["name", "اسم المشروع", "text", 200], ["ref", "رقم المرجع", "text", 60], ["by", "اسم المعد", "text", 120], ["valid", "صلاحية التقدير بالأيام (اختياري)", "number", 365],
    ["gov", "المحافظة", "text", 80, "مثال: حضرموت"], ["dist", "المديرية أو المدينة", "text", 80, "مثال: مديرية القطن"], ["dur", "مدة التنفيذ (شهر)", "number", 60, "للكراسة"]];
  const kindAr = () => E.kind === "college" ? "الكلية" : "المدرسة";
  function outRef(R) { const o = outO(); return o.ref || ("EDU-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + String(Math.round(R.total) % 9973).padStart(4, "0")); }
  function outM() {
    const o = outO(), R = price(E, { w: o.w, f: o.f }), G = [], S = R.A.scope || { cont: [0.1], soft: [0.1] }, ix = R.k - 1;
    if (o.w) { const c = (R.wk + R.soft) * S.cont[0] + (R.dc || 0), sub = R.wk + R.soft + c;
      G.push({ title: `${R.sk ? "إعادة تأهيل" : "إنشاء"} ${kindAr()}`, lines: [[R.sk ? "أعمال تأهيل المبنى وأنظمته" : "أعمال المبنى بكامل أنظمته", R.cls === 1 ? R.wk * (R.W.b / Math.max(1, R.W.b + R.W.x)) : R.W.b * (R.loc.f || 1)], [R.sk ? "أعمال تأهيل الموقع العام والمباني الملحقة" : "أعمال الموقع العام والمباني الملحقة", R.cls === 1 ? R.wk * (R.W.x / Math.max(1, R.W.b + R.W.x)) : R.W.x * (R.loc.f || 1)],
        ["التصميم والإشراف", R.soft], ["الاحتياطي", c]].concat(ix ? [["تحديث الأسعار بالمؤشر والتصعيد حتى سنة التنفيذ", sub * ix]] : []) }); }
    if (o.f) { const c = R.ffe * S.cont[0], sub = R.ffe + c;
      G.push({ title: `تأثيث وتجهيز ${kindAr()}`, lines: [["التأثيث والتجهيزات التعليمية وتقنية المعلومات", R.ffe], ["الاحتياطي", c]].concat(ix ? [["تحديث الأسعار بالمؤشر والتصعيد حتى سنة التنفيذ", sub * ix]] : []) }); }
    G.forEach(g => { g.total = g.lines.reduce((a, l) => a + l[1], 0); });
    return { o, R, G, grand: G.reduce((a, g) => a + g.total, 0), any: !!(o.w || o.f) };
  }
  // ---------------------------------------------------------------- confirmation templates (as in the hospital pricer)
  function cfS() { if (!E.cf || typeof E.cf !== "object") E.cf = { qs: {}, offers: [], meth: "avg", applied: {} };
    ["qs", "applied"].forEach(k => { if (!E.cf[k] || typeof E.cf[k] !== "object") E.cf[k] = {}; }); if (!Array.isArray(E.cf.offers)) E.cf.offers = []; return E.cf; }
  function cfLines() {
    const R = price(E), o = outO(), Lb = L(), out = [];
    Lb.DORD.forEach(d => R.W.lines.filter(l => l.d === d && !l.off && l.u !== "%" && l.q > 0 && (d === "ffe" ? o.f : o.w))
      .forEach(l => out.push({ key: "d:" + l.id, ar: l.ar, en: l.en, u: EN() && l.u === "م" ? "m" : l.u, q: l.q, q0: l.q0, grp: EN() ? Lb.DISC[d].en : Lb.DISC[d].ar })));
    return out;
  }
  function cfPrices() {
    const S = cfS(), live = H().cf.price(S), prev = S.applied || {};
    Object.keys(prev).forEach(k => { const id = k.slice(2); if (!(k in live) && E.p[id] === prev[k]) delete E.p[id]; });
    Object.keys(live).forEach(k => { const id = k.slice(2); if (E.p[id] == null || E.p[id] === prev[k]) E.p[id] = live[k]; });
    S.applied = live;
  }
  let cfLast = null;
  async function cfUpload(file) {
    const h = H(), CF = h.cf, lines = cfLines(), map = Object.fromEntries(lines.map(l => [l.key, l]));
    let res;
    try { res = CF.parse(await CF.read(await file.arrayBuffer()), { t: E.kind, sector: "edu" }); }
    catch (e) { res = { err: [T("تعذرت قراءة الملف. احفظه بصيغة Excel (xlsx) ثم ارفعه.", "The file could not be read. Save it as an Excel workbook (xlsx) and upload it again.")] }; }
    if (res.err && res.err.length) return res;
    const S = cfS(), warn = []; let skip = 0, n = 0;
    if (!E.q || typeof E.q !== "object") E.q = {}; if (!E.p || typeof E.p !== "object") E.p = {};
    if (res.kind === "q") {
      res.rows.forEach(r => { const l = map[r.key]; if (!l) { skip++; return; }
        const v = Math.round(r.q * 1000) / 1000; E.q[r.key.slice(2)] = v; n++;
        S.qs[r.key] = { v, d: r.dwg, r: r.rev, by: res.head.by, eng: res.head.eng, at: h.todayISO() };
        if (l.q0 > 0 && (v > l.q0 * 2 || v < l.q0 / 2)) warn.push(`${r.code} ${r.name}: ${fmt(v)} ${T("مقابل", "against")} ${fmt(l.q0)}`); });
      res.msg = T(`رفعت كميات ${fmt(n)} بند من حصر ${res.head.by}.`, `Quantities of ${fmt(n)} items uploaded from the take-off by ${res.head.by}.`);
    } else {
      const p = {}, b = {};
      res.rows.forEach(r => { if (!map[r.key]) { skip++; return; } p[r.key] = r.p; if (r.brand) b[r.key] = r.brand; n++; });
      S.offers = S.offers.filter(o => !(o.by === res.head.by && o.ref === res.head.ref));
      const off = { id: Date.now(), by: res.head.by, ref: res.head.ref, at: res.head.at, valid: res.head.valid > 0 ? Math.round(res.head.valid) : null, p, b };
      S.offers.push(off); cfPrices();
      res.msg = T(`رفع عرض ${res.head.by} رقم ${res.head.ref} بأسعار ${fmt(n)} بند.`, `Quotation ${res.head.ref} from ${res.head.by} uploaded with prices for ${fmt(n)} items.`)
        + (CF.live(off) ? "" : T(" العرض منتهي الصلاحية، فأسعاره لا تدخل في التقدير.", " The quotation has expired, so its prices are not used."));
    }
    res.warn = warn; res.skip = skip; return res;
  }
  function cfRender() {
    const CF = H().cf, lines = cfLines(), S = cfS(), R = price(E, { w: outO().w ? 1 : 0, f: outO().f ? 1 : 0 });
    $("edu-cf-tq").disabled = !lines.length; $("edu-cf-tp").disabled = !lines.length;
    const m = $("edu-cf-meth"); if (!m.options.length) m.innerHTML = CF.meth.map(([k, a, en]) => `<option value="${k}">${esc(T(a, en))}</option>`).join(""); m.value = S.meth || "avg";
    $("edu-cf-res").innerHTML = CF.result(cfLast);
    $("edu-cf-st").innerHTML = CF.status(S, R.conf, lines.length);
  }
  function cfDownload(kind) {
    const h = H(), lines = cfLines(); if (!lines.length) return;
    const R = price(E), W = R.W, nm = E.kind === "college" ? "كلية" : "مدرسة";
    const sheets = h.cf.book(kind, lines, { t: E.kind, sector: "edu",
      title: `${kind === "q" ? "قالب حصر الكميات من المخططات" : "قالب تسعير البنود"}، ${nm}`,
      sub: `${E.kind === "college" ? fmt(W.P.S) + " طالب" : fmt(E.classes) + " فصلا"}، ${fmt(W.G.gfa)} م²، التاريخ ${h.todayISO()}` });
    const name = `${kind === "q" ? "قالب الكميات" : "قالب الأسعار"} ${nm}.xlsx`;
    h.saveBlob(h.XL.build({ title: name, sheets }), name);
  }

  function renderOut() {
    const po = $("edu-p-out"); if (!po || po.hidden) return;
    const M = outM(), o = M.o, act = document.activeElement;
    $("edu-out-pk").innerHTML = [["w", M.R.sk ? `إعادة تأهيل ${kindAr()}` : `إنشاء ${kindAr()}`, M.R.sk ? `${scName(M.R)} للمبنى القائم وأعمال الموقع` : "بناء جديد بكامل أعماله وأعمال الموقع"], ["f", `تأثيث وتجهيز ${kindAr()}`, "الأثاث التعليمي والمعامل وتقنية المعلومات"]].map(([k, lab, sub]) =>
      `<label class="out-pk ${o[k] ? "on" : ""}"><input type="checkbox" data-eo="${k}" ${o[k] ? "checked" : ""}><span><b>${esc(lab)}</b><small>${esc(sub)}</small></span></label>`).join("");
    if (!$("edu-out-f").children.length) $("edu-out-f").innerHTML = OF.map(([k, lab, ty, mx, ph]) =>
      `<label class="field"><span>${esc(lab)}</span><input type="${ty}" data-eo="${k}" ${ty === "number" ? `min="1" max="${mx}" step="1"` : `maxlength="${mx}" autocomplete="off"`} ${ph ? `placeholder="${esc(ph)}"` : ""}></label>`).join("");
    OF.forEach(([k]) => { const el = po.querySelector(`#edu-out-f [data-eo="${k}"]`); if (el && el !== act) el.value = o[k] || ""; });
    po.querySelector('#edu-out-f [data-eo="ref"]').placeholder = outRef(M.R);
    const tpl = !!(M.R.A.tpl && M.R.A.tpl.con && M.R.A.tpl.con.k);
    po.querySelectorAll("[data-eout]").forEach(b => { b.disabled = !M.any || (b.dataset.eout === "tender" && !(tpl && o.w)); });
    cfRender();
    const tb = po.querySelector('[data-eout="tender"]'); if (tb) tb.textContent = M.R.sk ? "كراسة الشروط والمواصفات للتأهيل (Word)" : "كراسة الشروط والمواصفات للإنشاء (Word)";
    $("edu-out-hint").textContent = !tpl ? "نموذج كراسة الإنشاء غير متاح حاليا." : !o.w ? (M.R.sk ? "كراسة التأهيل تحتاج اختيار التأهيل." : "كراسة الإنشاء تحتاج اختيار الإنشاء.")
      : M.R.sk ? `كراسة التأهيل بنموذج البرنامج، تعبأ من تقدير التأهيل وتقييم حالة ${kindAr() === "الكلية" ? "مبنى الكلية" : "مبنى المدرسة"} إن وجد.` : `كراسة الإنشاء بنموذج البرنامج، تعبأ من بيانات ${kindAr()} وعناصرها المختارة.`;
    $("edu-q-wrap").innerHTML = M.any ? quoteHtml(M) : `<div class="card bq-none"><h2>اختر حزمة واحدة على الأقل</h2></div>`;
  }
  function quoteHtml(M) {
    const { o, R, G } = M, W = R.W, Lb = L(), sc = E.kind === "school", B = R.A.brand || {};
    const dt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).format(new Date());
    const row = (a, b) => `<div><span>${esc(a)}</span><b>${b}</b></div>`, money = v => `<span class="num">${fmt(v)}</span>`;
    const typ = sc ? `مدرسة ${(Lb.STAGE[E.stage] || Lb.STAGE.sec).ar}، ${(Lb.GENDER[E.gender] || {}).ar || ""}` : `كلية ${(Lb.CTYPE[E.ctype] || Lb.CTYPE.th).ar}`;
    let h = `<article class="q-sheet" id="edu-q-sheet" dir="rtl" lang="ar">
    <header class="q-hero">
    <img class="q-m m1" src="brand/m-oct-w.png" alt=""><img class="q-m m2" src="brand/m-flower-w.png" alt=""><img class="q-m m3" src="brand/m-dflower-w.png" alt="">
    <div class="q-hero-top"><img class="q-logo" src="brand/logo-w.png" alt="البرنامج السعودي لتنمية وإعمار اليمن">${B.logo ? `<img class="q-logo2" src="${esc(B.logo)}" alt="${esc(B.org || "")}">` : ""}${B.org || B.unit ? `<div class="q-orgx">${B.org ? `<b>${esc(B.org)}</b>` : ""}${B.unit ? `<span>${esc(B.unit)}</span>` : ""}</div>` : ""}</div>
    <h1>عرض سعر استرشادي</h1>
    <div class="q-dia" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <p>القيمة التقديرية للمشروع</p>
  </header>
    <div class="q-meta">${row("رقم المرجع", `<span class="num">${esc(outRef(R))}</span>`)}${row("التاريخ", esc(dt))}${o.valid ? row("صلاحية التقدير", `${esc(o.valid)} يوما`) : ""}</div>
    <section class="q-sec"><h2>بيانات المشروع</h2><div class="q-grid">
      ${row("اسم المشروع", o.name ? esc(o.name) : `<i>يكتب اسم المشروع</i>`)}${row("نوع المنشأة", esc(typ))}${R.sk ? row("نوع المشروع", esc(scName(R))) : ""}
      ${row("السعة", sc ? `${money(W.P.n)} فصلا، ${money(W.P.S)} طالبا` : `${money(W.P.S)} طالب`)}${row("المساحة الإجمالية للبناء", `${money(W.G.gfa)} م² على ${W.G.F} ${W.G.F > 2 ? "أدوار" : W.G.F === 2 ? "دورين" : "دور"}`)}
      ${row("الموقع", `${esc([o.dist, o.gov ? "محافظة " + o.gov.replace(/^محافظة\s+/, "") : ""].filter(Boolean).join("، ") || "اليمن")}، ${esc(R.loc.name)}`)}${row("مستوى التسعير", esc((R.A.levels[E.lv] || {}).name || ""))}
      ${row("مستوى التقدير", `تقدير ${CLSN[R.eff][0]} (${["", "Class 5", "Class 4", "Class 2"][R.eff]})${R.pend ? `، في طريقه للنهائي، المؤكد ${Math.floor(R.conf * 100 + 1e-9)}%` : ""}، المدى ${pctTxt(R.rg[0])} / ${pctTxt(R.rg[1])}`)}${row("نطاق العرض", esc(G.map(g => g.title).join("، ")))}
      ${row("سنة التنفيذ المتوقعة", `<span class="num">${esc(R.yr)}</span>`)}
    </div></section>
    <section class="q-total"><div><span>القيمة التقديرية الإجمالية</span><strong><span class="num">${fmt(M.grand)}</span> <small>ريال سعودي</small></strong></div>
      <ul><li>ما يعادل <span class="num">${fmt(M.grand / (R.A.fx || 3.75))}</span> دولار أمريكي</li><li>تكلفة الطالب <span class="num">${fmt(M.grand / W.P.S)}</span> ر.س${sc ? `، وتكلفة الفصل <span class="num">${fmt(M.grand / W.P.n)}</span> ر.س` : ""}</li>
      <li>المدى المتوقع من <span class="num">${fmt(M.grand * R.rg[0])}</span> إلى <span class="num">${fmt(M.grand * R.rg[1])}</span> ر.س</li></ul></section>
    <section class="q-sec"><h2>ملخص القيمة التقديرية</h2><table class="q-table"><thead><tr><th class="c">م</th><th>البيان</th><th class="n">القيمة (ر.س)</th></tr></thead><tbody>`;
    G.forEach((g, gi) => { h += `<tr class="grp"><td class="c">${gi + 1}</td><td>${esc(g.title)}</td><td class="n">${fmt(g.total)}</td></tr>`;
      g.lines.forEach((l, li) => { h += `<tr><td class="c">${gi + 1}.${li + 1}</td><td>${esc(l[0])}</td><td class="n">${fmt(l[1])}</td></tr>`; }); });
    h += `</tbody><tfoot><tr><td></td><td>الإجمالي</td><td class="n">${fmt(M.grand)}</td></tr></tfoot></table></section>`;
    if (R.cls > 1) {
      const lf = R.loc.f || 1, ds = Lb.DORD.filter(d => (d === "ffe" ? o.f : o.w) && W.tot[d] > 0), sum = ds.reduce((a, d) => a + W.tot[d] * (d === "ffe" ? 1 : lf), 0);
      const cnt = f => W.lines.filter(l => f(l) && !l.off && l.amt > 0).length;
      h += `<section class="q-sec"><h2>تفصيل الأعمال حسب التخصص</h2><table class="q-table"><thead><tr><th class="c">م</th><th>التخصص</th><th class="n">عدد البنود</th><th class="n">القيمة (ر.س)</th><th class="n">النسبة</th></tr></thead><tbody>`;
      let i = 0, par = null, j = 0;
      ds.forEach(d => {
        const v = W.tot[d] * (d === "ffe" ? 1 : lf), P = Lb.DISC[d].par;
        if (P && par !== P) { par = P; j = 0; const pv = ds.filter(x => Lb.DISC[x].par === P).reduce((a, x) => a + W.tot[x] * lf, 0);
          h += `<tr class="grp"><td class="c">${++i}</td><td>${esc(Lb.PAR[P].ar)}</td><td class="n">${cnt(l => Lb.DISC[l.d].par === P)}</td><td class="n">${fmt(pv)}</td><td class="n">${(sum ? pv / sum * 100 : 0).toFixed(1)}%</td></tr>`; }
        else if (!P) par = null;
        h += `<tr><td class="c">${P ? `${i}.${++j}` : ++i}</td><td>${esc(Lb.DISC[d].ar)}</td><td class="n">${cnt(l => l.d === d)}</td><td class="n">${fmt(v)}</td><td class="n">${(sum ? v / sum * 100 : 0).toFixed(1)}%</td></tr>`;
      });
      h += `</tbody><tfoot><tr><td></td><td>الإجمالي قبل التصميم والاحتياطي والتحديث</td><td></td><td class="n">${fmt(sum)}</td><td class="n">100%</td></tr></tfoot></table></section>`;
    }
    const O = W.O, inc = Object.keys(Lb.OPTS[E.kind]).filter(k => O[k] && k !== "ffe" && k !== "stone" && k !== "net" && k !== "app").map(k => Lb.OPTS[E.kind][k].ar);
    const basis = ["السعر تقديري للتخطيط والميزانية وليس عرضا ملزما، والسعر النهائي يحدد وقت الطرح.",
      `الأسعار بالريال السعودي بأسعار سنة ${R.A.baseYear}، مع تحديث بالمؤشر الرسمي وتصعيد سنوي حتى سنة التنفيذ ${R.yr}.`, `معامل موقع المشروع ${(R.loc.f || 1).toFixed(2)} (${R.loc.name}).`,
      R.cls === 1 ? "القيمة محسوبة بسعر المتر المربع لمبنى قياسي بنفس المستوى والبنود الاختيارية." : `القيمة محسوبة من جدول كميات تفصيلي، كمياته مشتقة من البرنامج الوظيفي وفق معايير ${sc ? "وزارة التربية والتعليم ومنظمة الصحة العالمية للمدارس" : "تخطيط المساحات الجامعية ومنظمة الصحة العالمية"} وكود البناء السعودي.`,
      `البرنامج الوظيفي ${fmt(W.P.net)} م² صافية و${fmt(W.G.gfa)} م² إجمالية، ودورات المياه ${fmt(W.P.wc)} مرحاضا.`];
    if (inc.length) basis.push(`يشمل العرض: ${inc.join("، ")}.`);
    basis.push("أي شيء غير مكتوب في البنود أعلاه غير محسوب في السعر.");
    h += `<section class="q-sec"><h2>ملاحظات على السعر</h2><ol class="q-basis">${basis.map(b => `<li>${esc(b)}</li>`).join("")}</ol></section>
    <footer class="q-sign"><div><span>إعداد</span><b>${o.by ? esc(o.by) : ""}</b><i></i></div><div><span>مراجعة</span><b></b><i></i></div><div><span>اعتماد</span><b></b><i></i></div></footer>
    <footer class="q-foot"><div class="q-icons" aria-hidden="true"><img src="brand/f-arch.png" alt=""><i></i><img src="brand/f-star.png" alt=""><i></i><img src="brand/f-najdi.png" alt=""><i></i><img src="brand/f-sadu.png" alt=""><i></i><img src="brand/f-grid.png" alt=""></div><div class="q-org"><span>البرنامج السعودي لتنمية وإعمار اليمن</span><span lang="en" dir="ltr">The Saudi Development and Reconstruction Program for Yemen</span></div></footer></article>`;
    return h;
  }
  function printQuote() {
    const st = document.createElement("style"); st.textContent = "@page{size:A4 portrait;margin:11mm 12mm}@page:first{margin-top:5mm}"; document.head.appendChild(st);
    document.body.classList.add("print-equote");
    const done = () => { document.body.classList.remove("print-equote"); st.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print(); setTimeout(done, 60000);
  }
  // basis of estimate (Word, AACE 34R-05) for the chosen estimate level
  function boeDoc(btn) {
    const h = H(), M = outM(), R = M.R, W = R.W, Lb = L(), sc = E.kind === "school", st = $("edu-out-st");
    btn.disabled = true;
    try {
      const kindAr = sc ? `مدرسة ${E.stage === "basic" ? "أساسية" : E.stage === "all" ? "مجمع تعليمي" : "ثانوية"}` : `كلية ${(Lb.CTYPE[E.ctype] || Lb.CTYPE.th).ar}`;
      const cap = sc ? `${fmt(W.P.n)} فصلا، ${fmt(W.P.S)} طالبا` : `${fmt(W.P.S)} طالب`;
      const r = h.boe({ title: M.o.name || `${kindAr} ${cap}`, kindAr, cap, E, R, M, Lb, ref: outRef(R), cfS: E.cf });
      h.saveBlob(r.blob, r.name); st.textContent = "تم حفظ مستند أساس التقدير";
    } catch (e) { st.textContent = "تعذر إعداد مستند أساس التقدير"; }
    finally { btn.disabled = false; setTimeout(() => { st.textContent = ""; }, 5000); }
  }
  // construction booklet: the programme's template (the school model), filled from the education estimate
  async function booklet(btn) {
    const h = H(), M = outM(), o = M.o, R = M.R, W = R.W, Lb = L(), st = $("edu-out-st"), sc = E.kind === "school";
    btn.disabled = true; st.textContent = "جار إعداد الكراسة…";
    try {
      const T = await h.tbGetTpl("con"), O = W.O, F0 = W.G.F;
      const gov = (o.gov || "").replace(/^محافظة\s+/, ""), dist = o.dist || "", YE = R.A.countries.find(c => c.id === "YE") || R.A.countries[0];
      const base = sc ? `مدرسة ${E.stage === "basic" ? "أساسية" : E.stage === "all" ? "مجمع تعليمي" : "ثانوية"} (${W.P.n}) فصل` : `كلية ${(Lb.CTYPE[E.ctype] || Lb.CTYPE.th).ar.replace(/\s*\(.*\)$/, "")} (${fmt(W.P.S)}) طالب`;
      const name = o.name || base, full = [name, h.tbFloors(F0), dist].filter(Boolean).join(" - ");
      const rh = !!R.sk, verb = (rh ? "إعادة تأهيل" : "إنشاء") + (o.f ? " وتجهيز وتأثيث" : ""), where = (gov ? `محافظة ${gov} - ` : "") + (YE.full || YE.name);
      const on = id => W.lines.some(l => l.id === id && !l.off && l.amt > 0);
      const EL = [rh ? `مبنى ${sc ? "المدرسة" : "الكلية"} القائم (${h.tbFloors(F0)} بمساحة إجمالية ${fmt(W.G.gfa)} م²)، بمستوى ${scName(R)}.` : `مبنى ${sc ? "المدرسة" : "الكلية"} الرئيسي (${h.tbFloors(F0)} بمساحة إجمالية ${fmt(W.G.gfa)} م²).`];
      if (rh) { if (W.lines.some(l => l.d === "ext" && !l.off && l.amt > 0)) EL.push("إعادة تأهيل أعمال الموقع العام والشبكات الخارجية."); }
      else if (on("ex_fence")) EL.push("أعمال الموقع العام والسور والبوابات."); else EL.push("أعمال الموقع العام.");
      const anc = rh ? [] : [on("ed_guardb") ? "غرفة حارس" : "", on("ed_canb") ? "مقصف" : ""].filter(Boolean);
      if (anc.length) EL.push(anc.join(" و") + ".");
      if (!rh) { if (on("ex_canopy")) EL.push("مظلة ساحة الطابور.");
      if (on("ed_court")) EL.push("الملاعب الرياضية.");
      if (on("ex_sub")) EL.push("غرفة المولد والمحول والمضخات.");
      if (on("ex_well")) EL.push("البئر الارتوازي."); }
      const SC = [], CSL = [], cs = E.cs && typeof E.cs === "object" ? E.cs : {}, TX = h.CS_TXT || {}; let n = rh ? 1 : 4;
      if (!rh) ["plb", "hvac", "ff", "ele", "lc", "vt"].forEach(k => {
        const secs = [...new Set(W.lines.filter(l => l.d === k && !l.off && l.amt > 0).map(l => l.s))];
        if (secs.length) SC.push(`2-${n++} ${Lb.DISC[k].ar}: وتشمل ${secs.join("، ")}، وفق المخططات وجداول الكميات والمواصفات.`);
      });
      else {   // rehabilitation: every discipline with its renewal share from the condition survey or the level
        ["str", "arc", "plb", "hvac", "ff", "ele", "lc", "vt", "ext"].forEach(k => {
          const ls = W.lines.filter(l => l.d === k && !l.off && l.amt > 0); if (!ls.length) return;
          const secs = [...new Set(ls.map(l => l.s))], shr = R.WN.tot[k] > 0 ? W.tot[k] / R.WN.tot[k] : 0, g = cs[k] && Lb.CS_G.includes(cs[k].g) ? cs[k] : null;
          SC.push(`2-${n++} ${Lb.DISC[k].ar}: ${g && TX[g.g] ? `حالته في التقييم ${TX[g.g].slice(3)}، ` : ""}ويشمل التأهيل تجديد نحو ${Math.round(shr * 100)}% من أعمال التخصص في ${secs.join("، ")}، وفق تقييم الحالة والمخططات وجداول الكميات والمواصفات.`);
          if (g && TX[g.g]) CSL.push([Lb.DISC[k].ar, `${TX[g.g]}، ونسبة الجزء المطلوب تأهيله ${/[CD]/.test(g.g) ? Math.round(Number(g.p) || 0) : 0}%.`]);
        });
        const xs = W.lines.filter(l => l.d === "rh" && !l.off && l.amt > 0).map(l => l.ar);
        if (xs.length) SC.push(`2-${n++} أعمال التأهيل الخاصة: وتشمل ${xs.join("، ")}.`);
      }
      const F = { TITLE: `مشروع ${verb} ${full}`, PLACE: where, WHAT: `${verb} ${full} ب${where}`,
        LOC: dist || gov ? `${dist ? dist + " - " : ""}${gov ? "محافظة " + gov + " " : ""}ب${YE.full || YE.name}` : `يحدد موقع المشروع (المحافظة والمديرية) ب${YE.full || YE.name}`,
        OBJ: `يهدف المشروع إلى ${rh ? "إعادة تأهيل المبنى القائم ليوفر" : "توفير"} ${sc ? "بيئة تعليمية آمنة وملائمة للطلاب" : "مبنى أكاديمي حديث بقاعاته ومعامله"} تستوعب ${fmt(W.P.S)} ${sc ? "طالبا" : "طالب"}، وتحسين جودة التعليم، وتطوير البنية الأساسية لقطاع ${sc ? "التعليم العام" : "التعليم العالي"}${dist ? " في " + dist : ""}${gov ? " بمحافظة " + gov : ""}.`,
        DUR: o.dur ? String(o.dur) : "....", EXP: rh ? "إعادة تأهيل المباني التعليمية" : "إنشاء المباني التعليمية" };
      const ids = new Set(W.lines.filter(l => !l.off && l.amt > 0 && (l.d !== "ffe" || o.f)).map(l => (Lb.ITEM[l.id] || {}).rk || l.id));
      const G = h.bkGen({ ids, fac: "e", rh, cs: CSL });
      const blob = h.tbDocx(T, h.tbFill(T["word/document.xml"], F, { EL, EL2: EL, SC, SPX: G.spx }, { IFEQP: !!o.f, IFNEW: !rh }, { SPECX: G.spec }));
      h.saveBlob(blob, ("كراسة الشروط والمواصفات - " + name).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120) + ".docx");
      st.textContent = "تم تنزيل الكراسة.";
    } catch (e) { st.textContent = String(e && e.message).includes("no_template") ? "نموذج الكراسة غير متاح حاليا." : "تعذر إعداد الكراسة، تحقق من الاتصال وأعد المحاولة."; }
    finally { btn.disabled = false; setTimeout(() => { st.textContent = ""; }, 5000); }
  }
  function renderVal(R) {
    const W = R.W, sc = E.kind === "school", rows = [], tag = d => d == null ? ["na", T("غير متاح", "Not available")] : Math.abs(d) <= 0.15 ? ["ok", T("متسق", "Consistent")] : Math.abs(d) <= 0.3 ? ["mid", T("يحتاج مراجعة", "Needs review")] : ["bad", T("فرق كبير", "Large gap")];
    const d1 = R.alt > 0 ? R.mine / R.alt - 1 : null;
    rows.push([R.cls === 1 ? T("التقدير التفصيلي بجدول الكميات", "Detailed estimate from the bill of quantities") : T("التقدير المبدئي بسعر المتر المربع لمبنى قياسي بنفس المستوى", "Preliminary estimate at the rate per m² of a standard building of the same tier"), T(`${fmt(R.alt)} ر.س قبل التصميم والاحتياطي`, `SAR ${fmt(R.alt)} before design and contingency`), d1]);
    const pa = W.G.gfa / W.P.S, band = sc ? [2.2, 4.5] : [4.5, 12], d2 = pa < band[0] ? pa / band[0] - 1 : pa > band[1] ? pa / band[1] - 1 : 0;
    rows.push([T("نصيب الطالب من المساحة الإجمالية", "Gross floor area per student"), T(`${fmt1(pa)} م² لكل طالب، والنطاق المرجعي ${band[0]} إلى ${band[1]} م²`, `${fmt1(pa)} m² per student, reference band ${band[0]} to ${band[1]} m²`), d2]);
    const Ls = W.lines.filter(l => !l.off && l.u !== "%"), miss = Ls.filter(l => !(l.p > 0)).length, far = Ls.filter(l => l.p0 > 0 && l.p > 0 && (l.p / l.p0 > 1.5 || l.p / l.p0 < 0.67)).length;
    rows.push([T("بنود بلا سعر أو بسعر معدل بعيد عن السعر القياسي", "Lines without a price or with an edited price far from the standard"), T(`${miss} بلا سعر، ${far} معدلة بأكثر من 50%`, `${miss} without a price, ${far} edited by more than 50%`), null, miss + far ? ["mid", T("راجع البنود", "Review lines")] : ["ok", T("سليم", "Sound")]]);
    const ds = [d1, d2].filter(d => d != null), worst = ds.length ? ds.reduce((a, d) => Math.abs(d) > Math.abs(a) ? d : a, 0) : null, vt = tag(worst);
    const v = $("edu-vchk-v"); v.className = "vchk-v " + vt[0]; v.textContent = ds.length ? `${vt[1]}${T("، أكبر فرق ", ", largest gap ")}${sgn(worst)}` : vt[1];
    $("edu-vchk-b").innerHTML = `<table><thead><tr><th scope="col">طريقة التحقق</th><th scope="col">النتيجة</th><th scope="col" class="n">الفرق</th><th scope="col">الحكم</th></tr></thead><tbody>` +
      rows.map(([a, b, d, tg]) => { const t = tg || tag(d); return `<tr><td data-no-tr>${esc(a)}</td><td data-no-tr>${esc(b)}</td><td class="n num">${d == null ? "" : sgn(d)}</td><td data-no-tr><span class="tag ${t[0]}">${esc(t[1])}</span></td></tr>`; }).join("") +
      `</tbody></table><ol data-no-tr>${(EN() ? ["The price is acceptable when the independent methods agree within 15%. More than 30% points to an error in quantities, area or prices.",
        "Review the highest-value works and furniture lines first, as they drive the total.", "At award, compare the actual price with the estimate and enter quotation prices in the lines to make the estimate final."]
        : ["يكون السعر مقبولا عندما تتفق الطرق المستقلة في حدود 15%، وما زاد على 30% يعني خطأ في الكميات أو المساحة أو الأسعار.", "راجع أولا البنود الأعلى قيمة في الأعمال والتأثيث، فهي التي تحرك الإجمالي.",
        "عند الترسية قارن السعر الفعلي بالتقدير، وأدخل أسعار العروض في البنود لتصبح نهائية."]).map(x => `<li>${esc(x)}</li>`).join("")}</ol>`;
  }
  // condition survey of the existing building (rehabilitation only), as on the health works page
  function renderCs(R) {
    const box = $("edu-cs"); if (!box) return;
    box.hidden = !R.sk; if (!R.sk) return;
    const h = H(), Lb = L(), W = R.W, cs = E.cs && typeof E.cs === "object" ? E.cs : {}, lf = R.loc.f || 1, TX = h.CS_TXT || {};
    const miss = W.cs.done.filter(d => /[CD]/.test(cs[d].g) && !(Number(cs[d].p) > 0));
    box.innerHTML = `<h2>${T("تقييم حالة المبنى القائم", "Condition survey of the existing building")}</h2>
      <p class="hint">يزور المهندس المبنى ويقيم كل تخصص بدرجة من A إلى D ونسبة الجزء الذي حالته أقل من B، وفق منهجية NHS Estatecode لتقييم الحالة المادية، وتحسب تكلفة رفعه إلى B بتكلفة تجديده في جدول البناء الجديد كما في تقييم حالة المنشأة (FCA). التخصص غير المقيم يبقى بنسب التجديد الافتراضية لمستوى التأهيل.</p>
      <div class="wk-cs-l" data-no-tr>${W.cs.all.map(d => { const c = cs[d] || {}, g = Lb.CS_G.includes(c.g) ? c.g : "", cd = /[CD]/.test(g);
        return `<div class="wk-cs-r"><b>${esc(nm(Lb.DISC[d]))}</b>
          <select data-ecs="${d}" data-f="g" aria-label="${esc(T("درجة الحالة", "Condition grade"))}"><option value="">${T("لم يقيم، نسبة افتراضية", "Not surveyed, default share")}</option>${Lb.CS_G.map(x => `<option value="${x}" ${x === g ? "selected" : ""}>${esc(EN() ? x : (TX[x] || x))}</option>`).join("")}</select>
          <label class="wk-cs-p"><span>${T("الجزء الأقل من B", "Share below B")}</span><input type="number" min="0" max="100" step="1" data-ecs="${d}" data-f="p" value="${cd && c.p !== "" && c.p != null ? esc(c.p) : ""}" ${cd ? "" : "disabled"}> %</label>
          <span class="wk-cs-c">${T("تكلفة التأهيل", "Rehabilitation cost")} <span class="num">${fmt((W.tot[d] || 0) * lf)}</span></span></div>`; }).join("")}</div>
      <label class="bq-chk"><input type="checkbox" data-ecs="x" ${cs.x ? "checked" : ""}> ${T("المبنى لا يصلح إلا بإعادة البناء أو النقل (X)", "Only a rebuild or relocation will do (X)")}</label>
      <p class="cf-st" data-no-tr>${T(`التخصصات المقيمة ${W.cs.done.length} من ${W.cs.all.length}. مؤشر حالة المنشأة (FCI)، أي تكلفة التأهيل إلى قيمة الاستبدال: <b>${Math.round(W.fci * 100)}%</b>.`, `Surveyed disciplines ${W.cs.done.length} of ${W.cs.all.length}. Facility condition index (FCI), the rehabilitation cost over the replacement value: <b>${Math.round(W.fci * 100)}%</b>.`)}</p>
      ${miss.length ? `<p class="cf-exp" data-no-tr>${T("اكتب نسبة الجزء الأقل من B للتخصصات بدرجة C أو D: ", "Enter the share below B for the C or D disciplines: ")}${esc(miss.map(d => nm(Lb.DISC[d])).join("، "))}</p>` : ""}
      ${cs.x ? `<p class="cf-exp" data-no-tr>${T("قرر المقيم أن المبنى لا يصلح إلا بإعادة البناء أو النقل. قارن بتكلفة البناء الجديد قبل اعتماد التأهيل.", "The surveyor found that only a rebuild or relocation will do. Compare with the new-build cost before approving the rehabilitation.")}</p>` : ""}`;
  }
  // mark of a weak price or percentage: the percentages of schools and colleges (data.edu.conf), and the works prices used where they have no rate of their own
  function weak(l, pc, own, rk, ED) {
    const C = H().conf, c = pc ? (ED.conf || {})[l.id] : own != null ? null : C && C.of(rk);
    return C && c ? C.tag(c) : "";
  }
  // reference ratios (data.edu.ratios): the value of this estimate beside the published or estimated band of each one. They check the estimate
  // and never change it; a ratio held back for lack of a source that supports it shows no number
  function ratios(R) {
    const Lb = L(), A = R.A, W = R.W, WN = R.sk ? W.N : W, sc = E.kind === "school", n = WN.P.n, pm = w => w.b / w.G.gfa, lv = WN.lv;
    const alone = o => Lb.build(Object.assign({}, E, { scope: 0, q: {}, p: {}, off: [], cs: {}, rh: {} }, o), A), pct = id => { const l = W.lines.find(x => x.id === id && !x.off); return l ? l.q / 100 : null; };
    const key = sc ? (E.stage === "sec" ? "S02" : E.stage === "all" ? "S03" : n <= 8 ? "S05" : n <= 16 ? "S04" : "S01") : { th: "K01", sci: "K02", eng: "K03", hlt: "K04" }[E.ctype] || "K01";
    const val = r => {
      if (r.c === "N01" || r.c === "N02") return WN.G.gfa / WN.P.S;
      if (r.c === "N03") return WN.x / WN.b;
      if (r.c === "N04" || r.c === "N05") return WN.f / WN.b;
      if (r.c === "N06") return n <= 8 ? pm(alone({})) / pm(alone({ stage: "basic", classes: 24, spc: "", floors: "" })) - 1 : null;
      if (r.c === "N07") return lv === (r.k === "hi" ? 2 : 0) ? pm(alone({})) / pm(alone({ lv: 1 })) : null;
      if (r.c === "N08" || r.c === "N09" || r.c === "N10") return R.sk === +r.c.slice(1) - 7 ? W.fci : null;
      return { N11: "pre_site", N12: "pre_ins", N13: "pre_hse", N14: "pre_test", N15: "pre_doc" }[r.c] ? pct({ N11: "pre_site", N12: "pre_ins", N13: "pre_hse", N14: "pre_test", N15: "pre_doc" }[r.c]) : null;
    };
    return (((A.edu || {}).ratios) || []).filter(r => /^[SK]0/.test(r.k || "") ? r.k === key : !r.on || r.on === E.kind).map(r => ({ r, v: r.hold ? null : val(r) }));
  }
  function renderRat(R) {
    const d = $("edu-rat"), C = H().conf, list = ((R.A.edu || {}).ratios) || []; d.hidden = !list.length || !C; if (d.hidden || !d.open) return;
    const f = (r, v) => v == null ? "" : r.u === "%" ? `${v < 0.03 ? Math.round(v * 1e4) / 100 : Math.round(v * 1000) / 10}%` : r.u === "YER" ? fmt(v) : String(Math.round(v * 100) / 100);
    const un = { "%": "", m2: T("م² لكل طالب", "m² per student"), x: T("مرة", "times"), YER: T("ريال يمني في اليوم", "YER per day"), USD: T("دولار في اليوم", "USD per day") }, cf = { low: ["ضعيفة", "Low"], mid: ["متوسطة", "Medium"] };
    $("edu-rat-b").innerHTML = `<p class="hint">${T("نسب للتحقق من التقدير فقط، ولا تغير السعر. المدى تقدير يجمع بين المراجع المفتوحة، والنسبة المعلقة تبقى بدون رقم حتى يتوفر مصدر يدعمها.", "Ratios that check the estimate and never change the price. The band is an estimate built on the open references, and a ratio on hold shows no number until a source supports it.")}</p>
      <div class="tablewrap"><table class="bq-table edu-rt" data-no-tr><thead><tr><th scope="col">${T("الرمز", "Code")}</th><th scope="col">${T("النسبة", "Ratio")}</th><th scope="col" class="n">${T("هذا التقدير", "This estimate")}</th><th scope="col" class="n">${T("المدى المرجعي", "Reference band")}</th><th scope="col" class="n">${T("الرقم المرجعي", "Reference")}</th><th scope="col">${T("الحكم", "Result")}</th><th scope="col">${T("الثقة والمصادر", "Confidence and sources")}</th></tr></thead><tbody>` +
      ratios(R).map(({ r, v }) => {
        const t = r.hold ? ["bad", T("معلقة", "On hold")] : v == null ? ["na", T("مرجع فقط", "Reference only")] : v >= r.lo * 0.97 && v <= r.hi * 1.03 ? ["ok", T("داخل المدى", "Within the band")] : ["mid", T("خارج المدى", "Outside the band")];
        return `<tr><td class="num">${esc(r.c)}</td><td>${esc(EN() ? r.en : r.ar)}${un[r.u] ? `<small class="hint"> ${un[r.u]}</small>` : ""}${C.tag(r)}</td><td class="n num">${f(r, v)}</td><td class="n">${r.hold ? "" : `<span class="num">${f(r, r.lo)}</span> ${T("إلى", "to")} <span class="num">${f(r, r.hi)}</span>`}</td><td class="n num">${r.hold ? "" : f(r, r.ref)}</td><td><span class="tag ${t[0]}">${t[1]}</span></td><td class="hint">${T("تقدير", "Estimate")}، ${T(cf[r.cf][0], cf[r.cf][1])}${r.src && r.src.length ? `<br>${C.links(r.src)}` : ""}</td></tr>`;
      }).join("") + `</tbody></table></div>`;
  }
  function renderProg(R) {
    const W = R.W, en = EN();
    const fix = s => s.k === "cls" || s.k === "lec";
    $("edu-prog-b").innerHTML = `<p class="hint">${T("ألغ اختيار أي فراغ لا يحتاجه المشروع، فتسقط مساحته وما يتبعها من الأعمال والتجهيز من التكلفة. الفصول أساس التقدير فتبقى دائما.", "Untick any space the project does not need; its area and the works and equipment that follow it drop out of the cost. Classrooms are the basis of the estimate and always stay.")}</p><table class="bq-table edu-sp"><thead><tr><th scope="col" class="c">${T("مشمول", "Included")}</th><th scope="col">الفراغ</th><th scope="col" class="n">العدد</th><th scope="col" class="n">مساحة الفراغ (م²)</th><th scope="col" class="n">الإجمالي (م²)</th></tr></thead><tbody>` +
      W.P.sp.map(s => `<tr${s.off ? ' class="off"' : ""}><td class="c"><input type="checkbox" data-esx="${esc(s.k)}" ${s.off ? "" : "checked"} ${fix(s) ? "disabled" : ""} aria-label="${esc(en ? s.en : s.ar)}"></td><td data-no-tr>${esc(en ? s.en : s.ar)}</td><td class="n num">${fmt(s.n)}</td><td class="n num">${fmt1(s.a)}</td><td class="n num">${fmt(s.area)}</td></tr>`).join("") +
      `<tr class="sub"><td></td><td data-no-tr>${T("صافي المساحات", "Net area")}</td><td></td><td></td><td class="n num">${fmt(W.P.net)}</td></tr>
       <tr class="sub"><td></td><td data-no-tr>${T("الممرات والسلالم والجدران", "Corridors, stairs and walls")} (${Math.round(W.P.circ * 100)}%)</td><td></td><td></td><td class="n num">${fmt(W.G.gfa - W.P.net)}</td></tr>
       <tr class="total"><td></td><td data-no-tr>${T("المساحة الإجمالية للمبنى", "Gross floor area")}</td><td></td><td></td><td class="n num">${fmt(W.G.gfa)}</td></tr></tbody></table>
       <p class="hint" data-no-tr>${T(`مراحيض ${fmt(W.P.wc)} ومباول ${fmt(W.P.uri)} حسب معايير منظمة الصحة العالمية للمدارس، وموقع تقديري ${fmt(W.G.site)} م² بمحيط ${fmt(W.G.sitePer)} م.ط، وحمل كهربائي ${fmt(W.G.kva)} ك.ف.أ.`,
         `${fmt(W.P.wc)} WCs and ${fmt(W.P.uri)} urinals by the WHO school standards, an estimated site of ${fmt(W.G.site)} m² with a perimeter of ${fmt(W.G.sitePer)} m, and an electrical load of ${fmt(W.G.kva)} kVA.`)}</p>`;
  }
  function renderBoq(R) {
    const Lb = L(), W = R.W, en = EN(), ED = (H().D && H().D.edu) || {}, src = ED.src || {}, own = ED.rates || {}, ndl = F.q.trim().toLowerCase();
    const inD = l => !F.d || (F.d === "@m" ? Lb.DISC[l.d].par === "mech" : l.d === F.d);
    const pass = l => inD(l) && (!F.ed || l.edited || l.off) && (!ndl || (l.ar + " " + l.en).toLowerCase().includes(ndl));
    let h = `<thead><tr><th scope="col">م</th><th scope="col">البند</th><th scope="col">الوحدة</th><th scope="col" class="n">الكمية</th><th scope="col" class="n">سعر الوحدة (ر.س)</th><th scope="col" class="n">الإجمالي (ر.س)</th><th scope="col">أساس الكمية</th><th scope="col">إجراء</th></tr></thead><tbody>`;
    let no = 0, shown = 0;
    Lb.DORD.forEach(d => {
      const ls = W.lines.filter(l => l.d === d && pass(l)); if (!ls.length) return;
      h += `<tr class="grp"><td colspan="8" data-no-tr>${esc(nm(Lb.DISC[d]))}</td></tr>`;
      ls.forEach(l => {
        shown++; const pc = l.u === "%", rk = (Lb.ITEM[l.id] || {}).rk, s = src[l.id] || (own[rk] ? ED.rsrc || "" : "") || (!pc && rk && rk[0] !== "@" && H().wkPrice && H().D && H().D.works && H().D.works.cat && H().D.works.cat[rk] ? H().wkPrice(rk, W.lv) : "");
        h += `<tr class="${(l.off ? "off " : "") + (l.edited ? "ed" : "")}"><td class="num">${++no}</td>
          <td data-no-tr>${esc(en ? l.en : l.ar)}${s ? ` <span class="edu-src" title="${esc(s)}">${T("مصدر السعر", "Price source")}</span>` : ""}${weak(l, pc, own[rk], rk, ED)}</td><td>${esc(pc ? "%" : l.u)}</td>
          <td class="n"><input type="number" class="edu-in" data-q="${l.id}" value="${pc ? l.q : fmt1(l.q).replace(/,/g, "")}" step="any" min="0" aria-label="الكمية" ${l.off ? "disabled" : ""}></td>
          <td class="n">${pc ? `<span class="num">${fmt(l.p)}</span>` : `<input type="number" class="edu-in" data-p="${l.id}" value="${Math.round(l.p * 100) / 100}" step="any" min="0" aria-label="سعر الوحدة" ${l.off ? "disabled" : ""}>`}</td>
          <td class="n num">${fmt(l.amt)}</td><td class="hint" data-no-tr>${l.qn != null && l.sh != null ? esc(T(`تجديد ${Math.round(l.sh * 100)}% من ${fmt1(l.qn)}${l.cs ? " حسب تقييم الحالة" : ""}. `, `Renewal of ${Math.round(l.sh * 100)}% of ${fmt1(l.qn)}${l.cs ? " by the condition survey" : ""}. `)) : ""}${esc(en ? l.ben : l.basis)}</td>
          <td>${l.off ? `<button type="button" class="linkbtn" data-eact="on" data-id="${l.id}">استعادة</button>` : `<button type="button" class="linkbtn danger" data-eact="off" data-id="${l.id}">حذف</button>`}${l.edited ? ` <button type="button" class="linkbtn" data-eact="undo" data-id="${l.id}" title="القيمة القياسية">↺</button>` : ""}</td></tr>`;
      });
      const st = ls.reduce((s, l) => s + l.amt, 0);
      h += `<tr class="sub"><td></td><td colspan="4" data-no-tr>${T("إجمالي", "Total")} ${esc(nm(Lb.DISC[d]))}</td><td class="n num">${fmt(st)}</td><td colspan="2"></td></tr>`;
    });
    if (!shown) h += `<tr><td colspan="8" class="hint">لا توجد بنود مطابقة للبحث أو التصفية.</td></tr>`;
    $("edu-bq").innerHTML = h + "</tbody>";
    $("edu-bq-n").textContent = T(`${shown} بندا بأسعار المدن الرئيسية لسنة الأساس، ويطبق معامل الموقع والمؤشر في الإجمالي.`, `${shown} lines at main-city prices of the base year. The location factor and the index apply in the total.`);
  }

  // ---------------------------------------------------------------- Excel
  function exportXlsx() {
    const h = H(), R = last || price(E), W = R.W, Lb = L(), sc = E.kind === "school", date = new Date().toISOString().slice(0, 10);
    const s1 = h.sheetBuilder("الملخص", [8, 60, 22]);
    if (h.xlBrand) h.xlBrand(s1, `${NAME[E.kind]}: القيمة التقديرية`, $("edu-desc").textContent); else s1.full(`${NAME[E.kind]}: القيمة التقديرية`, "title", 28);
    s1.full($("edu-desc").textContent, "subtitle", 30);
    s1.full(`التاريخ ${date}، المبالغ بالريال السعودي، تقدير ${["", "مبدئي (Class 5)", "تفصيلي (Class 4)", "نهائي (Class 2)"][R.eff]}${R.pend ? `، في طريقه للنهائي، المؤكد ${Math.floor(R.conf * 100 + 1e-9)}%` : ""} بمدى ${pctTxt(R.rg[0])} / ${pctTxt(R.rg[1])}`, "note", 20);
    s1.blank();
    s1.add([["م", "hdr"], ["البيان", "hdr"], ["القيمة (ر.س)", "hdr"]], 24);
    let i = 0;
    Lb.DORD.forEach(d => { if (W.tot[d] > 0) s1.add([[++i, "txt_c"], [Lb.DISC[d].ar, "lbl"], [Math.round(W.tot[d]), "num"]]); });
    s1.add([[++i, "txt_c"], [`فرق معامل الموقع (${(R.loc.f || 1).toFixed(2)})` + (R.cls === 1 ? " وتسعير المتر المربع المبدئي" : ""), "lbl"], [Math.round(R.wk + R.ffe - W.total), "num"]]);
    [["التصميم والإشراف", R.soft], ["الاحتياطي", R.cont], ["تحديث الأسعار بالمؤشر والتصعيد", R.total - R.base]].forEach(([a, v]) => s1.add([[++i, "txt_c"], [a, "lbl"], [Math.round(v), "num"]]));
    s1.add([[null, "lbl_tot"], ["الإجمالي", "lbl_tot"], [Math.round(R.total), "num_tot"]], 22);
    s1.blank();
    s1.kv("المساحة الإجمالية", `${fmt(W.G.gfa)} م²، ${W.G.F} أدوار، سعر المتر ${fmt(R.total / W.G.gfa)} ر.س`, "lbl_b", "txt");
    s1.kv("الطلاب", `${fmt(W.P.S)} طالب، تكلفة الطالب ${fmt(R.total / W.P.S)} ر.س` + (sc ? `، تكلفة الفصل ${fmt(R.total / W.P.n)} ر.س` : ""), "lbl_b", "txt");
    s1.full("السعر تقديري للتخطيط والميزانية، وليس عرضا ملزما. الأسعار بأسعار المدن الرئيسية لسنة الأساس قبل معامل الموقع.", "note", 22);
    if (h.xlFoot) h.xlFoot(s1);
    // the bill: unit price × quantity as a formula; unpriced for contractors leaves the prices empty and keeps the formulas
    const U = E.bqp === "u";
    const s2 = h.sheetBuilder("جدول الكميات", [7, 54, 10, 12, 14, 16, 46]);
    s2.full(`جدول الكميات${U ? " غير مسعر" : ""}، ${NAME[E.kind]}، ${fmt(W.G.gfa)} م²`, "title", 28);
    if (U) s2.full("يدون المقدم سعر الوحدة بالريال السعودي شاملا التوريد والتركيب والتشغيل والاختبار وجميع الرسوم والضرائب، ويحسب الإجمالي آليا من الكمية في سعر الوحدة.", "note", 34);
    else s2.full("أسعار الوحدات بأسعار المدن الرئيسية لسنة الأساس قبل معامل الموقع والتصميم والإشراف والاحتياطي، وتسويتها في ورقة الملخص.", "note", 22);
    s2.freeze = s2.add([["م", "hdr"], ["البند", "hdr"], ["الوحدة", "hdr"], ["الكمية", "hdr"], ["سعر الوحدة (ر.س)", "hdr"], ["الإجمالي (ر.س)", "hdr"], [U ? "ملاحظات المقدم" : "أساس الكمية", "hdr"]], 26);
    let n = 0; const tots = [];
    Lb.DORD.forEach(d => {
      const ls = W.lines.filter(l => l.d === d && !l.off); if (!ls.length) return;
      s2.full(Lb.DISC[d].ar, "section", 22);
      const first = s2.rows.length + 1;
      ls.forEach(l => {
        const rn = s2.rows.length + 1, pc = l.u === "%", q = U && pc ? 1 : Math.round(l.q * 10) / 10, p = U ? null : Math.round(l.p * 100) / 100;
        s2.add([[++n, "int"], [l.ar, "lbl"], [U && pc ? "مقطوع" : l.u, "txt_c"], [q, "num"], [p, "num2"], [{ f: `D${rn}*E${rn}`, v: U ? 0 : Math.round(q * p * 100) / 100 }, "num"], [U ? "" : l.basis, "txt"]]);
      });
      const rn = s2.rows.length + 1, sub = U ? 0 : ls.reduce((a, l) => a + Math.round(l.q * 10) / 10 * Math.round(l.p * 100) / 100, 0);
      s2.add([[null, "lbl_b"], ["إجمالي " + Lb.DISC[d].ar, "lbl_b"], [null, "lbl_b"], [null, "num_b"], [null, "num_b"], [{ f: `SUM(F${first}:F${rn - 1})`, v: Math.round(sub * 100) / 100 }, "num_b"], [null, "lbl_b"]]);
      tots.push([`F${rn}`, sub]);
    });
    s2.add([[null, "lbl_tot"], [U ? "إجمالي العرض" : "إجمالي جدول الكميات قبل معامل الموقع", "lbl_tot"], [null, "lbl_tot"], [null, "num_tot"], [null, "num_tot"],
      [{ f: `SUM(${tots.map(t => t[0]).join(",")})`, v: Math.round(tots.reduce((a, t) => a + t[1], 0) * 100) / 100 }, "num_tot"], [null, "lbl_tot"]], 22);
    if (U) s2.full("الكميات تقريبية، ويحاسب المقاول على الكميات المنفذة فعلا وفق المخططات المعتمدة وشروط العقد. أي بند لم يسعر يعد محملا على بقية البنود.", "note", 22);
    const s3 = h.sheetBuilder("البرنامج الوظيفي", [7, 54, 12, 16, 16]);
    s3.full("البرنامج الوظيفي والمساحات", "title", 28);
    s3.add([["م", "hdr"], ["الفراغ", "hdr"], ["العدد", "hdr"], ["مساحة الفراغ", "hdr"], ["الإجمالي (م²)", "hdr"]], 24);
    W.P.sp.filter(s => !s.off).forEach((s, j) => s3.add([[j + 1, "int"], [s.ar, "lbl"], [s.n, "num"], [Math.round(s.a * 10) / 10, "num"], [Math.round(s.area), "num"]]));
    s3.add([[null, "lbl_tot"], ["المساحة الإجمالية شاملة الممرات والجدران", "lbl_tot"], [null, "lbl_tot"], [null, "lbl_tot"], [W.G.gfa, "num_tot"]], 22);
    const rep = (window.__trReport || (x => x))({ filename: `${U ? "جدول الكميات غير مسعر - " : ""}${NAME[E.kind]} - ${fmt(W.P.S)} طالب - ${date}.xlsx`, title: NAME[E.kind], sheets: U ? [s2, s3] : [s1, s2, s3] });
    try { h.saveBlob(h.XL.build(rep), rep.filename); $("edu-xst").textContent = "تم حفظ ملف Excel"; }
    catch (e) { console.error("education export failed", e); $("edu-xst").textContent = "تعذر إنشاء الملف"; }
    setTimeout(() => { $("edu-xst").textContent = ""; }, 4000);
  }

  // ---------------------------------------------------------------- my projects: schools and colleges each keep their own list
  let PJ = [], pjCur = null, pjBusy = false, pjLoaded = false;
  const trT = x => (window.__trText || (y => y))(x);
  const pjSay = (m, err) => { const st = $("edu-prj-st"); st.textContent = m ? trT(m) : ""; st.classList.toggle("err", !!err); };
  const pjErr = e => (H().prjErr ? H().prjErr(e) : "تعذر تنفيذ العملية.");
  async function pjCall(fn, args) {
    if (!window.__rpc) { const e = new Error("no session"); e.code = "no_session"; throw e; }
    if (navigator.onLine === false) { const e = new Error("offline"); e.code = "offline"; throw e; }
    return window.__rpc(fn, args);
  }
  function pjSnap() {
    const R = price(E), W = R.W, Lb = L(), sc = E.kind === "school";
    const type = sc ? `مدرسة ${(Lb.STAGE[E.stage] || Lb.STAGE.sec).ar}` : `كلية ${(Lb.CTYPE[E.ctype] || Lb.CTYPE.th).ar}`;
    const snap = { v: 1, sector: E.kind, type, typeEn: sc ? `${(Lb.STAGE[E.stage] || Lb.STAGE.sec).en} school` : `${(Lb.CTYPE[E.ctype] || Lb.CTYPE.th).en} college`,
      unit: sc ? "فصل" : "طالب", units: sc ? W.P.n : W.P.S, area: Math.round(W.G.gfa), scope: scName(R), level: (R.A.levels[E.lv] || {}).name || "", cls: R.eff, total: Math.round(R.total) };
    const note = H().prjNote ? H().prjNote($("edu-prj-note").value) : $("edu-prj-note").value.trim().slice(0, 500);
    if (note) snap.note = note;
    return snap;
  }
  const pjDefName = () => { const s = pjSnap(); return `${s.type} ${fmt(s.units)} ${s.unit}`.slice(0, 120); };
  async function pjLoad() {
    try { const r = await pjCall("list_my_projects"); PJ = Array.isArray(r) ? r.filter(p => p.sector === E.kind) : []; pjLoaded = true; $("edu-prj-off").hidden = true; }
    catch (e) { PJ = []; pjLoaded = false; const o = $("edu-prj-off"); o.hidden = false; o.textContent = trT(pjErr(e)); }
    if (pjCur && pjLoaded && !PJ.some(p => Number(p.id) === pjCur.id)) pjCur = null;
    pjDraw();
  }
  function pjDraw() {
    const df = new Intl.DateTimeFormat(EN() ? "en-GB" : "ar-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" });
    $("edu-prj-rows").innerHTML = PJ.length ? PJ.map(p => { const id = Number(p.id);
      return `<tr class="${pjCur && pjCur.id === id ? "open" : ""}"><td><span data-no-tr>${esc(p.name || "")}</span>${H().prjBadge ? " " + H().prjBadge(p) : ""}${p.note ? `<span class="pnote" data-no-tr>${esc(p.note)}</span>` : ""}</td><td>${esc(p.type || "")}</td>
        <td class="n">${fmt(Number(p.units) || 0)} <span class="hint">${esc(p.unit || "")}</span></td><td class="n">${fmt(Number(p.area) || 0)}</td><td class="n">${fmt(Number(p.total) || 0)}</td>
        <td>${esc((() => { try { return df.format(new Date(p.updated_at)); } catch (e) { return ""; } })())}</td>
        <td><div class="acts"><button type="button" class="btn" data-pj="open" data-id="${id}">فتح</button>${(p.status || "draft") === "draft" ? `<button type="button" class="btn ghost" data-pj="ren" data-id="${id}">إعادة تسمية</button><button type="button" class="btn ghost" data-pj="del" data-id="${id}">حذف</button>` : ""}</div></td></tr>`; }).join("")
      : `<tr><td colspan="7" class="hint">${pjLoaded ? "لا توجد مشاريع محفوظة بعد. احفظ التقدير الحالي من الأعلى." : ""}</td></tr>`;
    $("edu-prj-upd").hidden = !pjCur;
    $("edu-prj-cur").textContent = pjCur ? trT("المشروع المفتوح في الحاسبة: ") + pjCur.name : "";
  }
  let pjBase = null;
  async function pjSave(asNew) {
    if (pjBusy) return;
    const name = $("edu-prj-name").value.trim();
    if (!name || name.length > 120) { pjSay("اكتب اسما للمشروع لا يزيد على 120 حرفا.", true); $("edu-prj-name").focus(); return; }
    pjBusy = true; pjSay("جار الحفظ…");
    try {
      const r = await pjCall("save_my_project", { p_id: asNew ? null : pjCur.id, p_name: name, p_inputs: JSON.parse(JSON.stringify(E)), p_totals: pjSnap(), p_changes: !asNew && pjBase && H().prjDiff ? H().prjDiff(pjBase, E) : null });
      pjCur = { id: Number(r && r.id), name }; pjBase = JSON.parse(JSON.stringify(E)); pjSay(asNew ? "تم حفظ المشروع." : "تم حفظ التعديلات على المشروع."); pjBusy = false; await pjLoad(); return;
    } catch (e) { pjSay(pjErr(e), true); }
    pjBusy = false;
  }
  async function pjAct(act, id) {
    const p = PJ.find(x => Number(x.id) === id); if (!p || pjBusy) return;
    if (act === "open") {
      if (!confirm(trT("فتح المشروع يستبدل المدخلات الحالية في الحاسبة. هل تريد المتابعة؟") + "\n\n" + p.name)) return;
      pjBusy = true; pjSay("جار فتح المشروع…");
      try {
        const r = await pjCall("get_my_project", { p_id: id }), s0 = r && r.inputs;
        if (!s0 || typeof s0 !== "object" || (s0.kind || "school") !== E.kind) throw new Error("bad_inputs");
        E = Object.assign(JSON.parse(JSON.stringify(DEF)), s0, { kind: E.kind });
        pjCur = { id, name: r.name }; pjBase = JSON.parse(JSON.stringify(E)); $("edu-prj-name").value = r.name; $("edu-prj-note").value = r.totals && typeof r.totals.note === "string" ? r.totals.note : "";
        save(); renderForm(); pjSay(""); pjBusy = false; tab("calc"); return;
      } catch (e) { pjSay(/bad_inputs/.test(e && e.message) ? "تعذر فتح المشروع لأن بياناته لا تتوافق مع هذا الإصدار." : pjErr(e), true); }
      pjBusy = false; return;
    }
    if (act === "ren") {
      const v = prompt(trT("الاسم الجديد للمشروع:"), p.name); if (v == null) return;
      const name = v.trim(); if (!name || name.length > 120) { pjSay("اكتب اسما للمشروع لا يزيد على 120 حرفا.", true); return; }
      pjBusy = true;
      try { await pjCall("rename_my_project", { p_id: id, p_name: name }); if (pjCur && pjCur.id === id) { pjCur.name = name; $("edu-prj-name").value = name; } pjSay("تمت إعادة التسمية."); pjBusy = false; await pjLoad(); return; }
      catch (e) { pjSay(pjErr(e), true); }
      pjBusy = false; return;
    }
    if (act === "del") {
      if (!confirm(trT("حذف هذا المشروع نهائيا؟ لا يمكن التراجع عن الحذف.") + "\n\n" + p.name)) return;
      pjBusy = true;
      try { await pjCall("delete_my_project", { p_id: id }); if (pjCur && pjCur.id === id) pjCur = null; pjSay("تم حذف المشروع."); pjBusy = false; await pjLoad(); return; }
      catch (e) { pjSay(pjErr(e), true); }
      pjBusy = false;
    }
  }

  // ---------------------------------------------------------------- events
  function changed(form) { save(); if (form) renderForm(); render(); }
  function bind() {
    const root = $("edu");
    root.addEventListener("change", e => {
      const t = e.target;
      if (t.name === "edu-gender") { E.gender = t.value; return changed(); }
      if (t.name === "edu-lv") { E.lv = +t.value; E.opt = {}; return changed(true); }
      if (t.name === "edu-cls") { E.cls = +t.value; return changed(true); }
      if (t.dataset.ecls) { E.cls = +t.dataset.ecls; return changed(true); }
      if (t.id === "edu-cf-file") { const f = t.files && t.files[0]; if (!f) return; t.value = ""; cfUpload(f).then(r => { cfLast = r; save(); render(); }); return; }
      if (t.id === "edu-cf-meth") { const S = cfS(); S.meth = ["avg", "min", "last"].includes(t.value) ? t.value : "avg"; cfPrices(); return changed(); }
      if (t.hasAttribute("data-ebqp")) { E.bqp = t.value === "u" ? "u" : "p"; save(); document.querySelectorAll("#edu select[data-ebqp]").forEach(x => { x.value = E.bqp; }); return; }
      if (t.dataset.eo && t.type === "checkbox") { outO()[t.dataset.eo] = t.checked ? 1 : 0; save(); return renderOut(); }
      if (t.dataset.opt) { E.opt[t.dataset.opt] = t.checked ? 1 : 0; return changed(); }
      if (t.dataset.esx) { const k = t.dataset.esx, a = Array.isArray(E.sx) ? E.sx.filter(x => x !== k) : []; if (!t.checked) a.push(k); E.sx = a; return changed(); }
      if (t.dataset.ecs) {
        if (!E.cs || typeof E.cs !== "object") E.cs = {};
        const d = t.dataset.ecs;
        if (d === "x") { if (t.checked) E.cs.x = 1; else delete E.cs.x; return changed(); }
        const c = E.cs[d] = E.cs[d] || {};
        if (t.dataset.f === "g") { if (L().CS_G.includes(t.value)) { c.g = t.value; if (!/[CD]/.test(c.g)) delete c.p; } else delete E.cs[d]; }
        else { const v = t.value === "" ? "" : Math.max(0, Math.min(100, Math.round(+t.value) || 0)); c.p = v; }
        return changed();
      }
      if (t.hasAttribute("data-power")) { E.opt.gen = /gen|both/.test(t.value) ? 1 : 0; E.opt.solar = /solar|both/.test(t.value) ? 1 : 0; return changed(); }
      if (t.dataset.k) {
        const k = t.dataset.k, v = t.value;
        const lim = { classes: [3, 120], spc: [15, 60], students: [100, 20000], floors: [1, 6], year: [2026, 2045] }[k];
        if (lim && v !== "") { const n = +v; if (!(n >= lim[0] && n <= lim[1])) { t.setCustomValidity(`القيمة المسموحة من ${lim[0]} إلى ${lim[1]}`); t.reportValidity(); return; } t.setCustomValidity(""); }
        E[k] = ["stage", "ctype"].includes(k) ? v : (v === "" ? "" : +v);
        if (k === "stage") { E.spc = ""; return changed(true); }
        if (k === "scope") return changed(true);
        return changed();
      }
      if (t.dataset.q || t.dataset.p) {
        const id = t.dataset.q || t.dataset.p, v = t.value === "" ? null : Math.max(0, +t.value), key = t.dataset.q ? "q" : "p";
        const l = last && last.W.lines.find(x => x.id === id); if (!l) return;
        // rehabilitation: a quantity edit is the renewal share of the line (or the percentage of a rehabilitation item)
        if (key === "q" && last.sk && (l.qn != null || l.rhx)) {
          if (!E.rh || typeof E.rh !== "object") E.rh = {}; const m = E.rh[last.sk] = E.rh[last.sk] || {};
          const sh = l.rhx ? v : (l.qn > 0 && v != null ? v / l.qn : null), sh0 = l.rhx ? l.q0 : l.sh0;
          if (sh == null || Math.abs(sh - sh0) < 1e-9) delete m[id]; else m[id] = sh;
          return changed();
        }
        const base = key === "q" ? l.q0 : l.p0;
        if (v == null || Math.abs(v - base) < 1e-9) delete E[key][id]; else E[key][id] = v;
        return changed();
      }
    });
    $("edu-rat").addEventListener("toggle", () => { if (last) renderRat(last); });
    root.addEventListener("input", e => {
      if (e.target.id === "edu-q") { F.q = e.target.value; renderBoq(last); return; }
      const k = e.target.dataset && e.target.dataset.eo;
      if (k && e.target.type !== "checkbox") { const o = outO(), v = e.target.value; o[k] = e.target.type === "number" ? (v === "" ? "" : String(Math.max(1, Math.round(+v) || 1))) : v.trim().slice(0, 200); save();
        $("edu-q-wrap").innerHTML = quoteHtml(outM()); }
    });
    root.addEventListener("click", e => {
      const b = e.target.closest("button, [data-edu-d]"); if (!b) return;
      if (b.hasAttribute("data-edu-back")) { close(); window.__hubShow && window.__hubShow(); return; }
      if (b.hasAttribute("data-edu-out")) { const o = $("btn-logout"); if (o) o.click(); return; }
      if (b.hasAttribute("data-edu-reset")) { E = JSON.parse(JSON.stringify(Object.assign({}, DEF, { kind: E.kind }))); return changed(true); }
      if (b.hasAttribute("data-edu-clear")) { E.q = {}; E.p = {}; E.off = []; return changed(true); }
      if (b.hasAttribute("data-edu-x")) return exportXlsx();
      if (b.id === "edu-prj-new") return pjSave(true);
      if (b.id === "edu-prj-upd") { if (pjCur) pjSave(false); return; }
      if (b.dataset.pj) return pjAct(b.dataset.pj, Number(b.dataset.id));
      if (b.id === "edu-cf-tq") return cfDownload("q");
      if (b.id === "edu-cf-tp") return cfDownload("p");
      if (b.dataset.cfx) { const S = cfS(), x = b.dataset.cfx;
        if (x.startsWith("del:")) { S.offers = S.offers.filter(o => String(o.id) !== x.slice(4)); cfPrices(); }
        else if (x === "clearq") { Object.keys(S.qs).forEach(k => { const id = k.slice(2); if (E.q[id] === S.qs[k].v) delete E.q[id]; }); S.qs = {}; }
        cfLast = null; return changed(); }
      if (b.dataset.etab) return tab(b.dataset.etab);
      if (b.dataset.eout === "quote") return printQuote();
      if (b.dataset.eout === "boq") return exportXlsx();
      if (b.dataset.eout === "tender") return booklet(b);
      if (b.dataset.eout === "boe") return boeDoc(b);
      if (b.hasAttribute("data-edu-ed")) { F.ed = !F.ed; b.setAttribute("aria-pressed", F.ed); return renderBoq(last); }
      if (b.dataset.eduD != null) { F.d = F.d === b.dataset.eduD ? "" : b.dataset.eduD; render(); return; }
      if (b.dataset.eact) {
        const id = b.dataset.id;
        if (b.dataset.eact === "off") { if (!E.off.includes(id)) E.off.push(id); }
        else if (b.dataset.eact === "on") E.off = E.off.filter(x => x !== id);
        else { delete E.q[id]; delete E.p[id]; if (E.rh && last && last.sk && E.rh[last.sk]) delete E.rh[last.sk][id]; }
        return changed(true);
      }
    });
  }
  let TAB = "calc";
  function tab(t) {
    TAB = ["calc", "boq", "out", "prj"].includes(t) ? t : "calc";
    document.querySelectorAll("#edu [data-etab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.etab === TAB)));
    ["calc", "boq", "out", "prj"].forEach(k => { $("edu-p-" + k).hidden = k !== TAB; });
    render(); $("edu").scrollTop = 0;
    if (TAB === "prj") { if (!$("edu-prj-name").value && !pjCur) $("edu-prj-name").value = pjDefName(); pjDraw(); pjLoad(); }
  }
  let bound = false;
  function open(kind) {
    if (!H()) return false;
    const k = kind === "colleges" || kind === "college" ? "college" : kind ? "school" : (E ? E.kind : "school");
    if (!E || E.kind !== k) { E = load(k); F.d = ""; F.q = ""; TAB = "calc"; document.querySelectorAll("#edu [data-etab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.etab === "calc"))); ["calc", "boq", "out", "prj"].forEach(x => { $("edu-p-" + x).hidden = x !== "calc"; }); PJ = []; pjCur = null; $("edu-prj-name").value = ""; $("edu-prj-note").value = ""; }
    if ($("edu-q")) $("edu-q").value = "";
    if (!bound) { bind(); bound = true; }
    save(); renderForm(); render();
    $("edu").hidden = false; document.body.classList.add("hub-open");
    try { sessionStorage.setItem("hcp-sector", E.kind === "college" ? "colleges" : "schools"); } catch (e) {}
    window.scrollTo(0, 0); $("edu").scrollTop = 0;
    return true;
  }
  function close() { $("edu").hidden = true; document.body.classList.remove("hub-open"); try { sessionStorage.removeItem("hcp-sector"); } catch (e) {} }
  window.__eduOpen = open;
  window.__eduClose = close;
  window.__eduState = () => ({ E, R: last });
})();
