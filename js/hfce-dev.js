/* Development programmes section: a programme is priced at once from its type and its size.
   Each type gives a bill of its activities with quantities driven by the inputs (beneficiaries, groups, days, wells, vehicles...),
   grouped in the UNSDG harmonized budget categories. The rates come from the protected reference data (data.dev) at the chosen level,
   location and execution year; a rate entered with its source and date replaces the reference rate. Programme management, monitoring
   and visibility, indirect cost and contingency are separate lines, and the estimate excludes taxes. An item with no rate stays a
   visible gap, never a zero. Published programmes are comparison only, outside the total. */
(function () {
  "use strict";
  const num = v => (v === "" || v == null || !isFinite(+v)) ? 0 : +v, up = v => Math.ceil(v - 1e-9), USD = 3.75;

  // the UNSDG harmonized budget categories, in their order; the eighth (indirect) is a line of the total
  const CAT = {
    st: ["الكوادر والموظفون", "Staff and other personnel"],
    su: ["المستلزمات والسلع والمواد", "Supplies, commodities and materials"],
    eq: ["المعدات والمركبات والأثاث", "Equipment, vehicles and furniture"],
    co: ["الخدمات التعاقدية والأعمال", "Contractual services and works"],
    tr: ["السفر والتنقل", "Travel"],
    gr: ["المنح والتحويلات للمستفيدين", "Transfers and grants to beneficiaries"],
    op: ["التشغيل والتكاليف المباشرة الأخرى", "Operating and other direct costs"]
  };
  const CORD = Object.keys(CAT);
  const UNIT = { no: ["عدد", "No."], per: ["شخص", "person"], pd: ["شخص يوم", "person-day"], pm: ["شخص شهر", "person-month"], day: ["يوم", "day"], mo: ["شهر", "month"], set: ["طقم", "set"], m: ["م", "m"], m2: ["م²", "m2"], m3: ["م³", "m3"],
    kwp: ["كيلوواط ذروة", "kWp"], ha: ["هكتار", "ha"], unit: ["وحدة", "unit"], trip: ["رحلة", "trip"], vm: ["مركبة شهر", "vehicle-month"], ls: ["مقطوع", "LS"], pct: ["%", "%"] };

  // a training activity shared by several types: groups, trainers, venue, materials and attendance allowance
  const GS = 25;
  function train(A, k, n, d, ar, en, o) {
    o = o || {}; if (!(n > 0 && d > 0) || A.noTr) return; const g = up(n / (o.g || GS)), b = [`عدد المتدربين ${n}، المجموعات ${g}، الأيام ${d}`, `${n} trainees in ${g} groups for ${d} days`];
    A(k + "_t", "st", `مدربون: ${ar}`, `Trainers: ${en}`, "day", "t_day", g * d * (o.t || 1), b);
    A(k + "_v", "co", `قاعة وضيافة: ${ar}`, `Venue and catering: ${en}`, "day", "venue", g * d, b);
    A(k + "_m", "su", `حقائب ومواد تدريب: ${ar}`, `Training kits and materials: ${en}`, "per", "t_mat", n, b);
    if (o.p) A(k + "_p", "su", `خامات التدريب العملي: ${ar}`, `Practical training consumables: ${en}`, "pd", "t_prac", n * d, b);
    A(k + "_a", "tr", `بدل انتقال وإعاشة المتدربين: ${ar}`, `Trainee transport and meals allowance: ${en}`, "pd", "allow", n * d, b);
  }
  // field: [key, Arabic, English, default, step, optional group, choices]
  const F = (k, ar, en, d, step, o, c) => ({ k, ar, en, d, step: step || 1, o: o ? 1 : 0, c });
  // types: fields, bill, beneficiaries, default duration in months, governorates, management team [coordinator, officers, field per governorate], monitoring share
  const TY = [
    { id: "solar", ar: "طاقة متجددة للمنشآت والمنازل والمزارع", en: "Renewable energy for facilities, homes and farms", mo: 10, gv: 2, tm: [0.5, 1, 0.5], ben: ["منظومة", "system", v => v.sch + v.hc + v.hm + v.fm + v.wl],
      f: [F("sch", "مدارس", "Schools", 10), F("hc", "مراكز صحية", "Health centres", 5), F("hm", "منازل", "Homes", 100), F("fm", "مزارع", "Farms", 20), F("wl", "آبار مياه", "Water wells", 4),
        F("ks", "قدرة المدرسة (كيلوواط ذروة)", "School system (kWp)", 2.5, 0.5, 1), F("kh", "قدرة المركز الصحي (كيلوواط ذروة)", "Health centre system (kWp)", 4, 0.5, 1), F("kf", "قدرة المزرعة (كيلوواط ذروة)", "Farm system (kWp)", 5.5, 0.5, 1), F("kw", "قدرة البئر (كيلوواط ذروة)", "Well system (kWp)", 30, 1, 1), F("sp", "قطع غيار وصيانة أول سنة (% من المنظومات)", "Spares and first-year maintenance (% of systems)", 5, 1, 1)],
      b: (A, v) => {
        A("pv_s", "co", "منظومات شمسية للمدارس بالبطاريات والتركيب", "Solar systems for schools with batteries and installation", "kwp", "pv_fac", v.sch * v.ks, [`المدارس ${v.sch}، لكل مدرسة ${v.ks} كيلوواط`, `${v.sch} schools x ${v.ks} kWp`], "l e");
        A("pv_h", "co", "منظومات شمسية للمراكز الصحية بالبطاريات والتركيب", "Solar systems for health centres with batteries and installation", "kwp", "pv_fac", v.hc * v.kh, [`المراكز ${v.hc}، لكل مركز ${v.kh} كيلوواط`, `${v.hc} centres x ${v.kh} kWp`], "l e");
        A("pv_m", "su", "منظومات شمسية منزلية للإنارة والأجهزة الأساسية", "Solar home systems for lighting and basic appliances", "set", "pv_home", v.hm, ["منظومة لكل منزل", "One system per home"], "l e");
        A("pv_f", "co", "منظومات ري شمسية للمزارع", "Solar irrigation systems for farms", "kwp", "pv_pump", v.fm * v.kf, [`المزارع ${v.fm}، لكل مزرعة ${v.kf} كيلوواط`, `${v.fm} farms x ${v.kf} kWp`], "l e");
        A("pm_f", "eq", "مضخات غاطسة صغيرة للمزارع", "Small submersible pumps for farms", "set", "pump_s", v.fm, ["مضخة لكل مزرعة", "One pump per farm"], "l e");
        A("pv_w", "co", "منظومات ضخ شمسية لآبار المياه", "Solar pumping systems for water wells", "kwp", "pv_pump", v.wl * v.kw, [`الآبار ${v.wl}، لكل بئر ${v.kw} كيلوواط`, `${v.wl} wells x ${v.kw} kWp`], "l e");
        A("spare", "op", "قطع غيار وصيانة أول سنة", "Spare parts and first-year maintenance", "pct", "%e", v.sp, ["نسبة من قيمة المنظومات", "Share of the systems value"]);
        const s = v.sch + v.hc + v.wl + v.fm; train(A, "op", s * 2, 2, "تشغيل المنظومات وصيانتها", "operation and maintenance of the systems"); } },
    { id: "water", ar: "الأمن المائي: حفر الآبار وتأهيلها", en: "Water security: new and rehabilitated wells", mo: 12, gv: 1, tm: [0.5, 1, 1], ben: ["بئر", "well", v => v.nw + v.rh],
      f: [F("nw", "آبار جديدة", "New wells", 4), F("rh", "آبار يعاد تأهيلها", "Rehabilitated wells", 4), F("dp", "عمق البئر الجديد (م)", "New well depth (m)", 200, 10), F("kw", "قدرة الضخ الشمسي لكل بئر (كيلوواط ذروة)", "Solar pumping per well (kWp)", 60, 5),
        F("sz", "حجم المضخة", "Pump size", "d", 0, 1, [["d", "بئر عميق", "Deep well"], ["s", "بئر سطحي", "Shallow well"]]), F("tk", "خزان لكل بئر (م³)", "Tank per well (m3)", 50, 5, 1), F("nt", "شبكات وخطوط نقل (م)", "Networks and transmission lines (m)", 4000, 100, 1), F("rm", "غرف حراسة وتحكم", "Guard and control rooms", 8, 1, 1), F("fn", "سور حماية لكل بئر (م)", "Fence per well (m)", 100, 10, 1)],
      b: (A, v) => { const w = v.nw + v.rh, per = [`عدد الآبار ${w}`, `${w} wells`];
        A("drill", "co", "حفر الآبار مع التغليف والحشو الحصوي", "Well drilling with casing and gravel pack", "m", "drill", v.nw * v.dp, [`الآبار ${v.nw}، العمق ${v.dp} م`, `${v.nw} wells x ${v.dp} m`], "l w");
        A("test", "co", "تطوير الآبار الجديدة وتجارب الضخ وتحليل المياه", "Development of new wells, pumping tests and water analysis", "no", "welltest", v.nw, ["لكل بئر جديد", "Per new well"], "l w");
        A("clean", "co", "تنظيف الآبار القائمة وفحصها وتجارب الضخ", "Cleaning, inspection and pumping tests of existing wells", "no", "wellclean", v.rh, ["لكل بئر قائم", "Per existing well"], "l w");
        A("pump", "eq", v.sz === "s" ? "مضخات غاطسة للآبار السطحية" : "مضخات غاطسة للآبار العميقة مع أنابيب الرفع", v.sz === "s" ? "Submersible pumps for shallow wells" : "Submersible pumps for deep wells with riser pipes", "set", v.sz === "s" ? "pump_s" : "pump_d", w, per, "l e");
        A("pv", "co", "منظومات ضخ شمسية مع القواعد والمحولات", "Solar pumping systems with structures and inverters", "kwp", "pv_pump", w * v.kw, [`الآبار ${w}، لكل بئر ${v.kw} كيلوواط`, `${w} wells x ${v.kw} kWp`], "l e");
        A("elec", "co", "أعمال كهربائية ولوحات وكابلات ورأس البئر", "Electrical works, panels, cables and wellhead", "no", "wellelec", w, per, "l w");
        A("tank", "co", "خزانات مياه خرسانية", "Concrete water tanks", "m3", "tank", w * v.tk, [`${v.tk} م³ لكل بئر`, `${v.tk} m3 per well`], "l w");
        A("net", "co", "شبكات وخطوط نقل المياه مع الحفر والردم", "Water networks and transmission lines with excavation and backfill", "m", "pipe", v.nt, ["الطول المدخل", "Entered length"], "l w");
        A("room", "co", "غرف حراسة وتحكم", "Guard and control rooms", "no", "room", v.rm, ["العدد المدخل", "Entered number"], "l w");
        A("fence", "co", "أسوار حماية", "Protection fences", "m", "fence", w * v.fn, [`${v.fn} م لكل بئر`, `${v.fn} m per well`], "l w");
        train(A, "com", w * 5, 3, "لجان إدارة المياه", "water management committees"); } },
    { id: "house", ar: "تأهيل المساكن", en: "Housing rehabilitation", mo: 14, gv: 1, tm: [1, 1, 1], ben: ["مسكن", "home", v => v.un],
      f: [F("un", "عدد المساكن", "Homes", 300, 10), F("dg", "درجة التأهيل", "Degree of rehabilitation", "m", 0, 0, [["s", "خفيف", "Light"], ["m", "متوسط", "Medium"], ["h", "كبير", "Major"]]), F("yt", "شباب يدربون على البناء", "Youth trained in construction", 100, 10),
        F("ar", "مساحة السقف للمسكن (م²)", "Roof area per home (m2)", 45, 5, 1), F("dr", "أبواب لكل مسكن", "Doors per home", 1.5, 0.5, 1), F("wn", "نوافذ لكل مسكن", "Windows per home", 2, 0.5, 1)],
      b: (A, v) => { const g = { s: 0.5, m: 1, h: 1.7 }[v.dg] || 1, n = v.un, q = k => Math.round(n * k * g * 100) / 100, gt = [["خفيف، نصف كميات المتوسط", "light, half of the medium quantities"], ["متوسط", "medium"], ["كبير، 1.7 من كميات المتوسط", "major, 1.7 of the medium quantities"]][{ s: 0, m: 1, h: 2 }[v.dg] || 0], b = (a, e) => [`عدد المساكن ${n}، ${a}، التأهيل ${gt[0]}`, `${n} homes, ${e}, ${gt[1]}`];
        A("surv", "co", "رفع المساكن وتقييم الأضرار وتصميم التدخل", "Home survey, damage assessment and design of the intervention", "unit", "h_surv", n, [`عدد المساكن ${n}`, `${n} homes`], "l");
        A("roof", "co", "إصلاح الأسقف وعزلها", "Roof repair and waterproofing", "m2", "h_roof", q(v.ar), b(`${v.ar} م² للمسكن`, `${v.ar} m2 per home`), "l w");
        A("wall", "co", "إصلاح الجدران واللياسة والدهان", "Wall repair, plaster and paint", "m2", "h_wall", q(v.ar * 2), b("ضعف مساحة السقف", "twice the roof area"), "l w");
        A("door", "co", "أبواب", "Doors", "no", "h_door", q(v.dr), b(`${v.dr} للمسكن`, `${v.dr} per home`), "l w"); A("wind", "co", "نوافذ", "Windows", "no", "h_wind", q(v.wn), b(`${v.wn} للمسكن`, `${v.wn} per home`), "l w");
        A("bath", "co", "تأهيل دورة المياه", "Bathroom rehabilitation", "no", "h_bath", q(1), b("دورة لكل مسكن", "one per home"), "l w"); A("kit", "co", "تأهيل المطبخ", "Kitchen rehabilitation", "no", "h_kit", q(1), b("مطبخ لكل مسكن", "one per home"), "l w");
        A("plumb", "co", "خزان مياه وتمديدات صحية", "Water tank and plumbing", "no", "h_plumb", q(1), b("طقم لكل مسكن", "one set per home"), "l w"); A("el", "co", "تمديدات كهربائية وإنارة", "Electrical wiring and lighting", "no", "h_elec", q(1), b("طقم لكل مسكن", "one set per home"), "l w");
        train(A, "yt", v.yt, 15, "مهارات البناء", "construction skills", { p: 1 }); } },
    { id: "voc", ar: "التدريب المهني وتوظيف الشباب", en: "Vocational training and youth employment", mo: 12, gv: 3, tm: [1, 1, 0.5], ben: ["متدرب", "trainee", v => v.n],
      f: [F("n", "عدد المتدربين", "Trainees", 500, 25), F("d", "أيام التدريب الفني", "Technical training days", 20), F("bd", "أيام التدريب على ريادة الأعمال", "Business training days", 8), F("kp", "متدربون يستلمون حقيبة أدوات (%)", "Trainees receiving a toolkit (%)", 100, 5),
        F("kl", "حقائب خفيفة (% من الحقائب)", "Light toolkits (% of toolkits)", 40, 5, 1), F("kh", "حقائب ثقيلة (% من الحقائب)", "Heavy toolkits (% of toolkits)", 30, 5, 1), F("oj", "أشهر التدريب على رأس العمل", "On-the-job training months", 0, 1, 1)],
      b: (A, v) => { const k = Math.round(v.n * v.kp / 100), l = Math.round(k * Math.min(100, v.kl) / 100), h = Math.min(k - l, Math.round(k * v.kh / 100)), m = Math.max(0, k - l - h);
        train(A, "tec", v.n, v.d, "التدريب الفني", "technical training", { p: 1 }); train(A, "bus", v.n, v.bd, "ريادة الأعمال", "business skills");
        A("cert", "co", "اختبار مهني وشهادة معتمدة", "Trade test and accredited certificate", "per", "cert", v.n, ["لكل متدرب", "Per trainee"]);
        A("kl", "gr", "حقائب أدوات خفيفة: خياطة وتجهيز أغذية وهواتف", "Light toolkits: sewing, food processing, phones", "set", "kit_l", l, [`${l} من إجمالي الحقائب ${k}`, `${l} of ${k} toolkits`]);
        A("km", "gr", "حقائب أدوات متوسطة: كهرباء وسباكة وطاقة شمسية", "Medium toolkits: electrical, plumbing, solar", "set", "kit_m", m, [`${m} من إجمالي الحقائب ${k}`, `${m} of ${k} toolkits`]);
        A("kh", "gr", "حقائب أدوات ثقيلة: نجارة وسيارات وألمنيوم", "Heavy toolkits: carpentry, car repair, aluminium", "set", "kit_h", h, [`${h} من إجمالي الحقائب ${k}`, `${h} of ${k} toolkits`]);
        A("oj", "gr", "مكافأة التدريب على رأس العمل", "On-the-job training stipend", "pm", "stip", v.n * v.oj, [`الأشهر لكل متدرب ${v.oj}`, `${v.oj} months per trainee`]); } },
    { id: "teach", ar: "تأهيل المعلمين والمعلمات", en: "Teacher qualification", mo: 12, gv: 2, tm: [0.5, 1, 0.5], ben: ["معلم", "teacher", v => v.n],
      f: [F("n", "عدد المعلمين", "Teachers", 200, 10), F("pr", "نوع البرنامج", "Programme", "c", 0, 0, [["c", "شهادة مهنية معتمدة", "Accredited professional certificate"], ["d", "دبلوم للريف", "Rural teacher diploma"], ["s", "دورات قصيرة", "Short courses"]]), F("d", "أيام التدريب الحضوري", "In-person training days", 10), F("dm", "أشهر الدبلوم", "Diploma months", 12, 1, 1)],
      b: (A, v) => {
        if (v.pr === "c") A("fee", "co", "رسوم الشهادة والاختبار والتقييم", "Certificate, examination and assessment fees", "per", "t_cert", v.n, ["لكل معلم", "Per teacher"]);
        if (v.pr === "d") { A("tui", "co", "رسوم الدراسة في الدبلوم", "Diploma tuition", "pm", "t_dip", v.n * v.dm, [`الأشهر لكل معلم ${v.dm}`, `${v.dm} months per teacher`]); A("inc", "gr", "حافز شهري للدارسين", "Monthly incentive for the students", "pm", "t_inc", v.n * v.dm, [`الأشهر لكل معلم ${v.dm}`, `${v.dm} months per teacher`]); }
        train(A, "tr", v.n, v.d, "التدريب الحضوري للمعلمين", "in-person teacher training"); } },
    { id: "inst", ar: "بناء القدرات المؤسسية", en: "Institutional capacity building", mo: 9, gv: 1, tm: [0.5, 0.5, 0], ben: ["متدرب", "trainee", v => v.n],
      f: [F("n", "عدد المتدربين", "Trainees", 120, 5), F("d", "أيام التدريب لكل متدرب", "Training days per trainee", 10), F("cd", "أيام خبراء واستشارات", "Expert and consultancy days", 120, 5), F("ex", "متدربون في الخارج", "Trainees abroad", 0), F("en", "ليال في الخارج لكل متدرب", "Nights abroad per trainee", 7, 1, 1), F("ws", "محطات عمل وتجهيزات مكتبية", "Workstations and office sets", 10, 1, 1)],
      b: (A, v) => { train(A, "tr", v.n, v.d, "التدريب المؤسسي", "institutional training", { t: 2 });
        A("con", "co", "خبراء لإعداد الأدلة والأنظمة والدراسات", "Experts for manuals, systems and studies", "day", "con_day", v.cd, ["الأيام المدخلة", "Entered days"]);
        A("fly", "tr", "تذاكر سفر دولية", "International flights", "trip", "flight", v.ex, ["رحلة لكل متدرب في الخارج", "One trip per trainee abroad"]); A("dsa", "tr", "بدل إقامة ومعيشة في الخارج", "Daily subsistence abroad", "pd", "dsa", v.ex * v.en, [`الليالي لكل متدرب ${v.en}`, `${v.en} nights per trainee`]);
        A("ws", "eq", "محطات عمل وتجهيزات مكتبية", "Workstations and office equipment", "set", "wstn", v.ws, ["العدد المدخل", "Entered number"]); } },
    { id: "women", ar: "التمكين الاقتصادي للمرأة والمشاريع الصغيرة", en: "Women's economic empowerment and small businesses", mo: 12, gv: 1, tm: [1, 1, 0.5], ben: ["مستفيدة", "beneficiary", v => v.n],
      f: [F("n", "عدد المستفيدات", "Beneficiaries", 100, 5), F("d", "أيام التدريب", "Training days", 20), F("gp", "مشاريع تستلم منحة (%)", "Businesses receiving a grant (%)", 60, 5), F("hb", "حاضنات أو معامل إنتاج", "Incubators or production workshops", 1), F("mm", "أشهر الاحتضان والإرشاد", "Incubation and mentoring months", 6, 1, 1), F("gn", "مولد كهرباء 60 كيلو فولت أمبير", "60 kVA generator", 0, 1, 1)],
      b: (A, v, m) => { const g = Math.round(v.n * v.gp / 100);
        train(A, "tr", v.n, v.d, "المهارات الإنتاجية وريادة الأعمال", "production and business skills", { p: 1 });
        A("gr", "gr", "منح بدء المشاريع الصغيرة", "Small business start-up grants", "no", "grant", g, [`${v.gp}% من المستفيدات`, `${v.gp}% of the beneficiaries`]);
        A("hub", "eq", "تجهيز الحاضنة أو معمل الإنتاج بالآلات والأثاث", "Incubator or workshop machines and furniture", "set", "hub", v.hb, ["العدد المدخل", "Entered number"], "l"); A("gen", "eq", "مولد كهرباء 60 كيلو فولت أمبير", "60 kVA generator", "no", "gen60", v.gn, ["العدد المدخل", "Entered number"], "l");
        A("rent", "op", "إيجار المقر وتشغيله", "Premises rent and running costs", "mo", "rent", v.hb * m, ["أشهر التنفيذ لكل مقر", "Programme months per premises"]);
        A("ment", "st", "مرشدو أعمال خلال فترة الاحتضان", "Business mentors during incubation", "pm", "s_off", up(v.n / 50) * v.mm, ["مرشد لكل 50 مستفيدة", "One mentor per 50 beneficiaries"]); } },
    { id: "agri", ar: "سبل العيش وسلاسل القيمة الزراعية", en: "Livelihoods and agricultural value chains", mo: 18, gv: 2, tm: [1, 2, 1], ben: ["أسرة", "household", v => v.n],
      f: [F("n", "عدد الأسر", "Households", 1000, 50), F("gh", "بيوت محمية", "Greenhouses", 20), F("ha", "ري بالتنقيط (هكتار)", "Drip irrigation (ha)", 50, 5), F("sp", "منظومات ري شمسية", "Solar irrigation systems", 15), F("ip", "أسر تستلم مدخلات زراعية (%)", "Households receiving inputs (%)", 100, 5),
        F("lv", "أسر تستلم حزمة نحل أو ماشية (%)", "Households receiving a bee or livestock package (%)", 20, 5, 1), F("d", "أيام الإرشاد لكل أسرة", "Extension days per household", 5, 1, 1), F("cc", "مراكز تجميع وتسويق", "Collection and marketing centres", 2, 1, 1), F("kf", "قدرة منظومة الري (كيلوواط ذروة)", "Irrigation system (kWp)", 5.5, 0.5, 1)],
      b: (A, v) => { const i = Math.round(v.n * v.ip / 100), l = Math.round(v.n * v.lv / 100);
        A("gh", "co", "بيوت محمية مع شبكة ري بالتنقيط", "Greenhouses with drip irrigation", "no", "ghouse", v.gh, ["العدد المدخل", "Entered number"], "l"); A("dr", "gr", "شبكات ري بالتنقيط مع البذور والأسمدة", "Drip irrigation with seeds and fertilizer", "ha", "drip", v.ha, ["المساحة المدخلة", "Entered area"], "l");
        A("pv", "co", "منظومات ري شمسية", "Solar irrigation systems", "kwp", "pv_pump", v.sp * v.kf, [`المنظومات ${v.sp}، لكل منظومة ${v.kf} كيلوواط`, `${v.sp} systems x ${v.kf} kWp`], "l e"); A("pm", "eq", "مضخات غاطسة صغيرة", "Small submersible pumps", "set", "pump_s", v.sp, ["مضخة لكل منظومة", "One pump per system"], "l e");
        A("in", "gr", "حزم مدخلات زراعية: بذور وأسمدة وأدوات", "Input packages: seeds, fertilizer and tools", "set", "inputs", i, [`${v.ip}% من الأسر`, `${v.ip}% of the households`], "l"); A("ls", "gr", "حزم نحل أو ماشية", "Bee or livestock packages", "set", "stock", l, [`${v.lv}% من الأسر`, `${v.lv}% of the households`], "l");
        A("cc", "co", "مراكز تجميع وتسويق مجهزة", "Equipped collection and marketing centres", "no", "ccentre", v.cc, ["العدد المدخل", "Entered number"], "l w"); train(A, "ex", v.n, v.d, "الإرشاد الزراعي والتسويق", "extension and marketing"); } },
    { id: "clean", ar: "الإصحاح البيئي والمعدات الثقيلة", en: "Environmental sanitation and heavy equipment", mo: 8, gv: 1, tm: [0.25, 0.5, 0], ben: ["معدة", "machine", v => v.c8 + v.c12 + v.c15 + v.c18 + v.t3 + v.t5 + v.t12 + v.ld + v.lm + v.ex + v.bz + v.bw + v.bc + v.fg],
      f: [F("c8", "ضاغط نفايات 8 طن", "Waste compactor 8 t", 4), F("c12", "ضاغط نفايات 12 طن", "Waste compactor 12 t", 2), F("t5", "قلاب نفايات 5 طن", "Waste tipper 5 t", 4), F("t12", "قلاب 12 طن", "Tipper 12 t", 2), F("lm", "شيول متوسط 16 طن", "Wheel loader 16 t", 1), F("bn", "حاويات 1 م³", "Bins 1 m3", 200, 10),
        F("c15", "ضاغط نفايات 15 طن", "Waste compactor 15 t", 0, 1, 1), F("c18", "ضاغط نفايات 18 طن", "Waste compactor 18 t", 0, 1, 1), F("t3", "قلاب 3 طن", "Tipper 3 t", 0, 1, 1), F("ld", "شيول كبير 20 طن", "Wheel loader 20 t", 0, 1, 1), F("ex", "حفار", "Excavator", 0, 1, 1), F("bz", "بلدوزر صيني 18 طن", "Bulldozer, Chinese, 18 t", 0, 1, 1), F("bw", "بلدوزر ياباني أو غربي 20 طن", "Bulldozer, Japanese or Western, 20 t", 0, 1, 1), F("bc", "بوبكات", "Skid steer loader", 0, 1, 1), F("b3", "حاويات 3 م³", "Bins 3 m3", 0, 5, 1), F("fg", "أجهزة رش ضبابي مع المبيد", "Fogging machines with insecticide", 0, 1, 1),
        F("sp", "قطع غيار وصيانة أول سنة (% من المعدات)", "Spares and first-year maintenance (% of equipment)", 5, 1, 1), F("om", "أشهر تشغيل مدعومة", "Supported operating months", 0, 1, 1), F("wk", "عمال نظافة خلال التشغيل المدعوم", "Cleaning workers during supported operation", 0, 5, 1)],
      b: (A, v) => { const n = v.c8 + v.c12 + v.c15 + v.c18 + v.t3 + v.t5 + v.t12 + v.ld + v.lm + v.ex + v.bz + v.bw + v.bc, b = ["العدد المدخل", "Entered number"];
        TY.find(t => t.id === "clean").f.filter(x => /^(c8|c12|c15|c18|t3|t5|t12|lm|ld|ex|bz|bw|bc|bn|b3|fg)$/.test(x.k)).forEach(x => A(x.k, "eq", x.ar, x.en, "no", "q_" + x.k, v[x.k], b, "l e"));
        A("spare", "op", "قطع غيار وصيانة أول سنة", "Spare parts and first-year maintenance", "pct", "%e", v.sp, ["نسبة من قيمة المعدات", "Share of the equipment value"]);
        A("fuel", "op", "وقود وزيوت المعدات", "Equipment fuel and lubricants", "vm", "fuel_h", n * v.om, [`المعدات ${n}، الأشهر ${v.om}`, `${n} machines x ${v.om} months`]); A("drv", "st", "سائقون ومشغلون", "Drivers and operators", "pm", "driver", n * v.om, ["سائق لكل معدة", "One driver per machine"]); A("wk", "st", "عمال نظافة", "Cleaning workers", "pm", "worker", v.wk * v.om, [`العمال ${v.wk}، الأشهر ${v.om}`, `${v.wk} workers x ${v.om} months`]);
        train(A, "tr", n * 2, 3, "تشغيل المعدات وصيانتها", "equipment operation and maintenance"); } },
    { id: "move", ar: "الوصول والتنقل: حافلات ومركبات", en: "Access and mobility: buses and vehicles", mo: 12, gv: 1, tm: [0.25, 0.5, 0], ben: ["مركبة", "vehicle", v => v.b13 + v.b22 + v.pk],
      f: [F("b13", "حافلات 13 راكبا", "Buses, 13 seats", 10), F("b22", "حافلات 22 راكبا", "Buses, 22 seats", 5), F("pk", "سيارات خدمة دفع رباعي", "Four-wheel-drive service pickups", 0), F("om", "أشهر تشغيل مدعومة", "Supported operating months", 6), F("sp", "صيانة وقطع غيار (% من المركبات)", "Maintenance and spares (% of vehicles)", 5, 1, 1), F("tk", "أجهزة تتبع وإدارة الأسطول لكل مركبة", "Tracking units per vehicle", 1, 1, 1)],
      b: (A, v) => { const n = v.b13 + v.b22 + v.pk, b = ["العدد المدخل", "Entered number"], o = [`المركبات ${n}، الأشهر ${v.om}`, `${n} vehicles x ${v.om} months`];
        A("b13", "eq", "حافلات 13 راكبا", "Buses, 13 seats", "no", "bus13", v.b13, b, "e"); A("b22", "eq", "حافلات 22 راكبا", "Buses, 22 seats", "no", "bus22", v.b22, b, "e"); A("pk", "eq", "سيارات خدمة دفع رباعي", "Four-wheel-drive service pickups", "no", "pickup", v.pk, b, "e");
        A("ship", "tr", "نقل المركبات إلى الموقع والترخيص والتسليم", "Delivery of the vehicles to site, licensing and handover", "no", "vdel", n, [`عدد المركبات ${n}`, `${n} vehicles`], "l"); A("gps", "eq", "أجهزة تتبع وإدارة الأسطول", "Tracking and fleet management units", "no", "gps", n * v.tk, [`عدد المركبات ${n}`, `${n} vehicles`]);
        A("spare", "op", "صيانة وقطع غيار", "Maintenance and spare parts", "pct", "%e", v.sp, ["نسبة من قيمة المركبات", "Share of the vehicles value"]); A("fuel", "op", "وقود وزيوت", "Fuel and lubricants", "vm", "fuel_v", n * v.om, o); A("drv", "st", "سائقون", "Drivers", "pm", "driver", n * v.om, o); } },
    { id: "herit", ar: "الثقافة والتراث: ترميم المباني والمكتبات", en: "Culture and heritage: restoration and libraries", mo: 14, gv: 1, tm: [1, 1, 0], ben: ["م² مرمم", "m2 restored", v => v.a],
      f: [F("a", "المساحة المرممة (م²)", "Restored area (m2)", 1500, 50), F("dg", "درجة الترميم", "Degree of restoration", "r", 0, 0, [["s", "تدعيم عاجل", "Emergency stabilisation"], ["r", "ترميم كامل", "Full restoration"]]), F("wk", "أيام عمل للشباب (شخص يوم)", "Cash-for-work (person-days)", 3000, 100), F("mu", "مساحة تجهيز المتحف أو المكتبة (م²)", "Museum or library fit-out (m2)", 200, 10, 1), F("dc", "وثائق ومخطوطات ترقم رقميا", "Documents and manuscripts digitised", 0, 100, 1), F("cr", "حرفيون يدربون", "Craftspeople trained", 30, 5, 1)],
      b: (A, v) => { A("doc", "co", "توثيق المبنى ودراسة حالته ومخططات الترميم", "Building documentation, condition study and restoration drawings", "m2", "r_doc", v.a, ["المساحة المدخلة", "Entered area"], "l");
        A("res", "co", v.dg === "s" ? "تدعيم عاجل للجدران والأسقف" : "ترميم كامل بالمواد التقليدية", v.dg === "s" ? "Emergency stabilisation of walls and roofs" : "Full restoration with traditional materials", "m2", v.dg === "s" ? "r_stab" : "r_full", v.a, ["المساحة المدخلة", "Entered area"], "l w");
        A("cfw", "gr", "أجور الشباب المشاركين في الترميم", "Wages of the youth working on the restoration", "pd", "cfw", v.wk, ["الأيام المدخلة", "Entered person-days"]); A("fit", "co", "تجهيز المتحف أو المكتبة بالأثاث والعرض والإنارة", "Museum or library fit-out with furniture, display and lighting", "m2", "r_fit", v.mu, ["المساحة المدخلة", "Entered area"], "l w");
        A("dig", "co", "ترقيم وحفظ الوثائق والمخطوطات", "Digitisation and preservation of documents and manuscripts", "no", "digit", v.dc, ["العدد المدخل", "Entered number"]); train(A, "cr", v.cr, 20, "حرف البناء التقليدية", "traditional building crafts", { p: 1 }); } },
    { id: "event", ar: "الفعاليات الثقافية والمجتمعية", en: "Cultural and community events", mo: 1, gv: 1, tm: [0, 0, 0], ben: ["مشارك", "participant", v => v.n],
      f: [F("d", "أيام الفعالية", "Event days", 3), F("n", "الحضور في اليوم", "Attendees per day", 300, 10), F("pf", "فرق ومشاركون بعروض", "Performers and exhibitors", 10), F("bt", "أجنحة عرض", "Exhibition booths", 0, 1, 1), F("aw", "جوائز وتكريم", "Awards", 10, 1, 1)],
      b: (A, v) => { const d = [`عدد الأيام ${v.d}`, `${v.d} days`]; A("ven", "co", "قاعة أو ساحة الفعالية", "Event hall or ground", "day", "e_ven", v.d, d); A("stg", "co", "مسرح وصوت وإضاءة وشاشات", "Stage, sound, lighting and screens", "day", "e_stage", v.d, d);
        A("hos", "su", "ضيافة الحضور", "Refreshments", "pd", "e_host", v.d * v.n, [`الحضور في اليوم ${v.n}`, `${v.n} per day`]); A("prf", "st", "مكافآت الفرق والمشاركين", "Fees of performers and exhibitors", "pd", "e_perf", v.pf * v.d, [`المشاركون ${v.pf}، الأيام ${v.d}`, `${v.pf} x ${v.d} days`]);
        A("bt", "co", "أجنحة عرض مجهزة", "Equipped exhibition booths", "no", "e_booth", v.bt, ["العدد المدخل", "Entered number"]); A("med", "op", "تغطية إعلامية ومطبوعات وهوية بصرية", "Media coverage, printing and branding", "ls", "e_media", 1, ["مقطوع للفعالية", "Lump sum per event"]); A("aw", "gr", "جوائز وتكريم", "Awards", "no", "e_award", v.aw, ["العدد المدخل", "Entered number"]); } },
    { id: "sport", ar: "البطولات والأنشطة الرياضية", en: "Sports tournaments and activities", mo: 2, gv: 1, tm: [0, 0, 0], ben: ["لاعب", "player", v => v.t * v.p],
      f: [F("t", "عدد الفرق", "Teams", 12), F("p", "لاعبون لكل فريق", "Players per team", 20), F("g", "عدد المباريات", "Matches", 30), F("fd", "ملاعب يعاد تأهيلها أو تجهيزها", "Fields rehabilitated or equipped", 0, 1, 1), F("me", "تغطية إعلامية (مرات)", "Media coverage (times)", 1, 1, 1)],
      b: (A, v) => { A("kit", "su", "أطقم رياضية للاعبين", "Player kits", "set", "sp_kit", v.t * v.p, [`الفرق ${v.t}، اللاعبون لكل فريق ${v.p}`, `${v.t} teams x ${v.p} players`]); A("eq", "su", "كرات وأدوات لكل فريق", "Balls and equipment per team", "set", "sp_eq", v.t, ["طقم لكل فريق", "One set per team"]);
        A("ref", "st", "حكام ومسعفون ومنظمون لكل مباراة", "Referees, first aid and organisers per match", "no", "sp_ref", v.g, ["لكل مباراة", "Per match"]); A("ven", "co", "تجهيز الملعب لكل مباراة", "Venue preparation per match", "no", "sp_ven", v.g, ["لكل مباراة", "Per match"]);
        A("bus", "tr", "نقل الفرق وإعاشتها", "Team transport and meals", "trip", "sp_bus", v.g * 2, ["فريقان لكل مباراة", "Two teams per match"]); A("prz", "gr", "جوائز البطولة وكؤوسها", "Tournament prizes and trophies", "ls", "sp_prz", 1, ["مقطوع للبطولة", "Lump sum per tournament"]);
        A("fld", "co", "تأهيل ملعب أو تجهيزه", "Field rehabilitation or equipping", "no", "sp_field", v.fd, ["العدد المدخل", "Entered number"], "l w"); A("med", "op", "تغطية إعلامية ومطبوعات", "Media coverage and printing", "ls", "e_media", v.me, ["العدد المدخل", "Entered number"]); } },
    { id: "pay", ar: "دعم رواتب الكوادر التعليمية والصحية", en: "Salary support for education and health staff", mo: 12, gv: 1, tm: [0.25, 1, 0], ben: ["موظف", "staff member", v => v.n],
      f: [F("n", "عدد الموظفين", "Staff members", 500, 10), F("pm", "أشهر الصرف", "Payment months", 12), F("gl", "فئة الموظفين", "Staff group", "a", 0, 0, [["a", "معلمون وإداريون", "Teachers and administrators"], ["b", "أعضاء هيئة تدريس وأطباء", "Lecturers and doctors"]]), F("fe", "رسوم التحويل والصرف (%)", "Transfer and payment fees (%)", 2, 0.5, 1)],
      b: (A, v) => { A("pay", "gr", v.gl === "b" ? "رواتب أعضاء هيئة التدريس والأطباء" : "رواتب المعلمين والإداريين", v.gl === "b" ? "Pay of lecturers and doctors" : "Pay of teachers and administrators", "pm", v.gl === "b" ? "pay_b" : "pay_a", v.n * v.pm, [`الموظفون ${v.n}، الأشهر ${v.pm}`, `${v.n} staff x ${v.pm} months`], "e");
        A("fee", "op", "رسوم التحويل والصرف", "Transfer and payment fees", "pct", "%e", v.fe, ["نسبة من الرواتب", "Share of the pay"]); A("ver", "co", "تحقق من الكشوف والهويات والحضور", "Verification of lists, identity and attendance", "per", "verify", v.n, ["لكل موظف", "Per staff member"]); } },
    { id: "own", ar: "برنامج آخر ببنود مدخلة", en: "Other programme with entered items", mo: 12, gv: 1, tm: [1, 1, 0.5], ben: ["مستفيد", "beneficiary", v => v.n],
      f: [F("n", "عدد المستفيدين", "Beneficiaries", 100, 10), F("td", "أيام التدريب لكل مستفيد", "Training days per beneficiary", 0), F("cd", "أيام خبراء واستشارات", "Expert and consultancy days", 0)],
      b: (A, v) => { train(A, "tr", v.n, v.td, "تدريب المستفيدين", "beneficiary training"); A("con", "co", "خبراء واستشارات", "Experts and consultancy", "day", "con_day", v.cd, ["الأيام المدخلة", "Entered days"]); } }
  ];
  // the models of each type: the usual sizes, guided by the published programmes; a cell left blank takes the value of the model
  const TP = {
    solar: [["متكامل لعدة قطاعات", "Integrated, several sectors", {}], ["إنارة منازل", "Home lighting", { sch: 0, hc: 0, hm: 130, fm: 0, wl: 0 }, { gv: 1, mo: 6 }], ["مدارس ومراكز صحية", "Schools and health centres", { sch: 10, hc: 10, hm: 0, fm: 0, wl: 0 }], ["ري مزارع", "Farm irrigation", { sch: 0, hc: 0, hm: 0, fm: 35, wl: 0 }], ["آبار مياه الشرب", "Drinking water wells", { sch: 0, hc: 0, hm: 0, fm: 0, wl: 12 }]],
    water: [["حفر آبار وتأهيل آبار قائمة", "New and rehabilitated wells", {}], ["حقل آبار لمدينة بمحطة شمسية", "City well field with a solar station", { nw: 10, rh: 0, nt: 0, rm: 1 }], ["تأهيل حقل آبار قائم", "Rehabilitation of an existing well field", { nw: 0, rh: 10, nt: 0, rm: 10 }], ["آبار ريفية مع خزانات وشبكات", "Rural wells with tanks and networks", { nw: 8, rh: 3, dp: 280, nt: 8000, rm: 8 }, { mo: 18 }], ["آبار سطحية صغيرة", "Small shallow wells", { nw: 4, rh: 0, dp: 100, kw: 10, sz: "s", tk: 25, rm: 4, fn: 0 }, { mo: 8 }]],
    house: [["تأهيل متوسط", "Medium rehabilitation", {}], ["حي سكني كبير", "Large neighbourhood", { un: 600, yt: 200 }, { mo: 24 }], ["عدة محافظات", "Several governorates", { un: 620, yt: 220 }, { mo: 24, gv: 3 }], ["تأهيل خفيف عاجل", "Light urgent rehabilitation", { dg: "s", yt: 0 }, { mo: 8 }]],
    voc: [["تدريب مهني مع حقائب أدوات", "Vocational training with toolkits", {}], ["تدريب بهدف التوظيف", "Training for employment", { n: 690, kp: 0 }, { gv: 1 }], ["تأهيل طلاب الجامعات لسوق العمل", "University students for the job market", { n: 500, d: 10, bd: 3, kp: 0 }, { gv: 7, mo: 8 }], ["تدريب على رأس العمل", "On-the-job training", { n: 200, kp: 0, oj: 3 }]],
    teach: [["شهادات مهنية معتمدة", "Accredited professional certificates", {}], ["دبلوم معلمات الريف", "Rural teacher diploma", { n: 150, pr: "d" }, { gv: 4 }], ["التمكين الرقمي للمعلمين", "Digital skills for teachers", { n: 500, pr: "s", d: 5 }, { mo: 6 }]],
    inst: [["دورات وأدلة عمل", "Courses and manuals", {}], ["دورات تدريبية فقط", "Training courses only", { n: 150, cd: 0, ws: 0 }, { mo: 6 }], ["دراسة استشارية", "Consultancy study", { n: 0, d: 0, cd: 250, ws: 0 }, { mo: 6 }], ["تدريب في الخارج", "Training abroad", { n: 45, d: 5, cd: 0, ex: 45, ws: 0 }, { mo: 4 }]],
    women: [["حاضنة أعمال مع منح", "Business incubator with grants", {}], ["معمل حرف إنتاجي", "Craft production workshop", { d: 5, gp: 0, mm: 0, gn: 1 }, { mo: 12 }], ["منح مشاريع صغيرة", "Small business grants", { n: 300, d: 10, gp: 100, hb: 0 }]],
    agri: [["سلسلة قيمة متكاملة", "Integrated value chain", {}], ["بيوت محمية وري حديث", "Greenhouses and modern irrigation", { n: 300, gh: 40, ha: 80, sp: 20, ip: 50, lv: 0, cc: 1 }], ["مدخلات وإرشاد لعدد كبير", "Inputs and extension at scale", { n: 5000, gh: 0, ha: 0, sp: 0, lv: 0, cc: 0 }, { gv: 4 }], ["نحل وثروة حيوانية", "Bees and livestock", { n: 500, gh: 0, ha: 0, sp: 0, ip: 0, lv: 100, cc: 1 }]],
    clean: [["مدينة متوسطة", "Medium city", {}], ["مدينة كبيرة", "Large city", { c8: 7, c12: 3, t5: 7, t12: 3, lm: 2, bn: 220 }], ["مدينة صغيرة أو جزيرة", "Small town or island", { c8: 2, c12: 0, t5: 2, t12: 1, bn: 80 }], ["مكافحة نواقل المرض بالرش", "Vector control by fogging", { c8: 0, c12: 0, t5: 0, t12: 0, lm: 0, bn: 0, fg: 4 }, { mo: 3 }]],
    move: [["نقل مدرسي وجامعي", "School and university transport", {}], ["خدمات اجتماعية وذوو الإعاقة", "Social services and people with disabilities", { b13: 8, b22: 0, pk: 2 }], ["أسطول مؤسسات خدمية", "Fleet for service institutions", { b13: 10, b22: 5, pk: 15 }]],
    herit: [["ترميم مبنى تاريخي", "Restoration of a historic building", {}], ["قصر أو حصن كبير", "Large palace or fort", { a: 5000, wk: 10000, mu: 500 }, { mo: 24 }], ["تدعيم عاجل", "Emergency stabilisation", { a: 1000, dg: "s", wk: 2000, mu: 0, cr: 0 }, { mo: 6 }], ["مكتبة ومخطوطات", "Library and manuscripts", { a: 300, wk: 0, mu: 400, dc: 5000, cr: 0 }]],
    event: [["فعالية ثلاثة أيام", "Three-day event", {}], ["يوم ثقافي", "Cultural day", { d: 1, n: 500 }], ["أسبوع ثقافي", "Cultural week", { d: 7, n: 500, pf: 40, bt: 20 }]],
    sport: [["بطولة محلية", "Local tournament", {}], ["كرة قدم", "Football", { t: 14, p: 42, g: 13 }], ["كرة سلة", "Basketball", { t: 17, p: 17, g: 16 }], ["كرة طائرة", "Volleyball", { t: 10, p: 14, g: 9 }], ["بطولة على مستوى الجمهورية", "National tournament", { t: 22, p: 25, g: 60, me: 3 }]],
    pay: [["معلمون وإداريون", "Teachers and administrators", {}], ["أعضاء هيئة تدريس في جامعة أو معهد", "University or institute lecturers", { n: 50, gl: "b" }], ["كادر صحي", "Health staff", { n: 100, gl: "b", pm: 6 }]]
  };
  const TYK = {}; TY.forEach(t => { TYK[t.id] = t; });
  const tpl = (E, t) => { const a = TP[t.id] || [["", "", {}]]; return a[(E.P || {})[t.id]] || a[0]; }, dfl = (E, t, f) => { const v = tpl(E, t)[2][f.k]; return v == null ? f.d : v; };
  // governorates with their location class
  const GOV = [["many", "عدة محافظات", "Several governorates", 1], ["aden", "عدن", "Aden", 0], ["hc", "حضرموت الساحل", "Hadramout, coast", 0], ["hv", "حضرموت الوادي", "Hadramout, valley", 1], ["marib", "مأرب", "Marib", 1], ["shabwa", "شبوة", "Shabwa", 1], ["mahra", "المهرة", "Al-Mahra", 1], ["taiz", "تعز", "Taiz", 1], ["lahj", "لحج", "Lahj", 1], ["abyan", "أبين", "Abyan", 1], ["dhale", "الضالع", "Al-Dhale", 1], ["hodeidah", "الحديدة والساحل الغربي", "Hodeidah and the west coast", 1], ["socotra", "سقطرى", "Socotra", 2], ["jawf", "الجوف", "Al-Jawf", 2], ["saada", "صعدة", "Saada", 2]];
  // Socotra has its own location class when the settings hold one (the fourth), otherwise the remote class
  const govLoc = (g, locs) => g[0] === "socotra" && (locs || []).length > 3 ? 3 : g[3];
  const SCP = [["tr", "التدريب", "Training"], ["tm", "إدارة البرنامج", "Programme management"], ["me", "المتابعة والتقييم", "Monitoring and evaluation"], ["ind", "التكاليف غير المباشرة", "Indirect cost"]], TRS = ["solar", "water", "house", "women", "agri", "clean", "herit"];
  const ESTN = [null, ["مبدئي", "Preliminary"], ["تفصيلي", "Detailed"], ["نهائي", "Final"]], CONF = 0.6;
  const DEF = { type: "solar", P: {}, V: {}, R: {}, X: {}, pl: "aden", mo: "", gv: "", loc: 0, lv: 1, year: "", est: 2, tc: "", to: "", tf: "", me: "", ind: "", cpct: "", name: "", doc: {} };

  // the values of a type: entered or default; a preliminary estimate keeps the main inputs only
  function vals(E, t) {
    const a = (E.V || {})[t.id] || {}, v = {};
    t.f.forEach(f => { const x = a[f.k], use = x != null && x !== "" && !(+E.est === 1 && f.o); const d = dfl(E, t, f); v[f.k] = f.c ? (use && f.c.some(c => c[0] === x) ? x : d) : use ? Math.max(0, num(x)) : d; });
    return v;
  }
  const common = (E, t, D) => { const pre = +E.est === 1, g = (k, d) => pre || E[k] === "" || E[k] == null ? d : Math.max(0, num(E[k])), o = (D && D.ov) || {};
    const m = Object.assign({ mo: t.mo, gv: t.gv }, tpl(E, t)[3]), S = E.X || {};
    return { mo: E.mo === "" || E.mo == null ? m.mo : Math.max(0, num(E.mo)), gv: E.gv === "" || E.gv == null ? m.gv : Math.max(0, num(E.gv)), tc: g("tc", t.tm[0]), to: g("to", t.tm[1]), tf: g("tf", t.tm[2]), me: S.me ? 0 : g("me", num(o.me)), ind: S.ind ? 0 : g("ind", num(o.ind)) }; };

  // the bill of a programme: activities, then the management team; quantities only
  function build(E, D) {
    const t = TYK[E.type] || TY[0], v = vals(E, t), c = common(E, t, D), lines = [], R = +E.est === 1 ? {} : (E.R || {})[t.id] || {};
    const A = (id, g, ar, en, u, r, q, basis, fl) => { q = Math.round(q * 100) / 100; if (!(q > 0)) return; lines.push({ id, g, ar, en, u, rk: r, q0: q, q, basis, fl: fl ? fl.split(" ") : [] }); };
    A.noTr = !!(E.X || {}).tr && TRS.includes(t.id);
    t.b(A, v, c.mo);
    const mb = f => [`دوام كامل ${f}، الأشهر ${c.mo}`, `${f} full-time x ${c.mo} months`];
    if (!(E.X || {}).tm) {
    A("tm_c", "st", "منسق البرنامج", "Programme coordinator", "pm", "s_mgr", c.tc * c.mo, mb(c.tc)); A("tm_o", "st", "مسؤولو مالية ومتابعة وتقييم", "Finance and monitoring officers", "pm", "s_off", c.to * c.mo, mb(c.to));
    A("tm_f", "st", "منسقون ميدانيون في المحافظات", "Field coordinators in the governorates", "pm", "s_fld", c.tf * c.gv * c.mo, [`لكل محافظة ${c.tf}، المحافظات ${c.gv}، الأشهر ${c.mo}`, `${c.tf} per governorate x ${c.gv} governorates x ${c.mo} months`]);
    }
    (Array.isArray(R.xl) ? R.xl : []).forEach((x, i) => { if (x && (x.n || num(x.q) > 0)) lines.push({ id: "x" + i, g: CAT[x.g] ? x.g : "op", ar: x.n || "بند مضاف", en: x.n || "Added item", u: "no", ut: x.u || "", rk: "", q0: num(x.q), q: num(x.q), basis: ["بند مضاف", "Added item"], fl: [], own: i }); });
    lines.sort((a, b) => CORD.indexOf(a.g) - CORD.indexOf(b.g));
    return { t, v, c, lines, R };
  }
  // the factors behind a reference rate: location, the construction cost index of the works, and the yearly escalation
  function factors(E, D, x) {
    const rt = (D && D.rate) || {}, base = num(rt.base), yr = E.year === "" || E.year == null ? base : Math.max(base, num(E.year)), loc = (x.locs || [])[+E.loc || 0] || {}, c = x.ix && x.ix.cci, b = c && ((D && num(D.cb)) || (c.base && c.base.v));
    const cci = c && c.now && num(c.now.v) > 0 && num(b) > 0 ? c.now.v / b : 1;
    return { yr, base, lf: num(loc.f) || 1, cci, m: cci !== 1 && c && c.now ? c.now.m : "", esc: Math.pow(1 + num(x.esc), Math.max(0, yr - base)) };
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
        else if (l.rk[0] !== "%" && Array.isArray(it[l.rk])) { const r = it[l.rk]; l.p = r2(num(r[l0]) * USD * (l.fl.includes("l") ? W.lf : 1) * (l.fl.includes("w") ? W.cci : 1) * W.esc); l.ref = 1; l.k = r[3]; l.src = r[4]; if (!(l.p > 0)) l.p = null; }
      });
      Ls.filter(l => l.rk[0] === "%" && !l.usr).forEach(l => { const s = Ls.filter(z => z.fl.includes("e") && z.p != null).reduce((a, z) => a + r2(z.q * z.p), 0); l.p = r2(s / 100); l.ref = 1; l.k = "pct"; });
      Ls.forEach(l => { l.amt = l.p != null ? r2(l.q * l.p) : null; });
      return Ls;
    };
    const lines = run(lv, 1), sum = a => a.reduce((s, l) => s + (l.amt || 0), 0), sub = sum(lines), gap = lines.filter(l => l.p == null).length;
    const conf = sub > 0 ? lines.reduce((s, l) => s + (l.usr && l.ok ? l.amt || 0 : 0), 0) / sub : 0, est = [1, 2, 3].includes(+E.est) ? +E.est : 2, eff = est === 3 && (conf < CONF || gap) ? 2 : est, cs = ((D && D.ov) || {}).cont || [];
    const cp = est !== 1 && E.cpct !== "" && E.cpct != null ? Math.max(0, num(E.cpct)) : Math.round(num(cs[eff - 1]) * (eff === 3 ? 1 - conf : 1) * 10) / 10;
    const tot = s => { const me = s * B.c.me / 100, ind = (s + me) * B.c.ind / 100, cont = (s + me + ind) * cp / 100; return { me, ind, cont, total: s + me + ind + cont }; };
    const z = tot(sub), rng = [0, 1, 2].map(i => i === lv ? z.total : tot(sum(run(i))).total), ben = B.t.ben[2](B.v);
    const cats = CORD.map(g => { const ls = lines.filter(l => l.g === g); return { g, n: ls.length, v: sum(ls) }; }).filter(c => c.n);
    const warn = [];
    if (gap) warn.push([`${gap} من البنود بدون سعر وخارج الإجمالي`, `${gap} items have no rate and are outside the total`]);
    if (B.c.ind > 7) warn.push([`التكاليف غير المباشرة ${B.c.ind}% أعلى من حد 7% في موازنة UNSDG`, `Indirect cost of ${B.c.ind}% is above the 7% limit of the UNSDG budget`]);
    if (B.c.me < 5 && B.c.mo > 6 && !(E.X || {}).me) warn.push([`المتابعة والتقييم ${B.c.me}% أقل من 5% المعتادة في البرامج المشتركة`, `Monitoring and evaluation of ${B.c.me}% is below the 5% usual in joint programmes`]);
    if (!lines.length) warn.push(["أدخل كميات البرنامج أو أضف بندا", "Enter the quantities of the programme or add an item"]);
    return Object.assign({ B, W, lines, sub, gap, conf, est, eff, pend: est === 3 && eff === 2, cp, rng, ben, perBen: ben > 0 ? z.total / ben : 0, cats, warn }, z);
  }
  window.HFCE_DEV = { TY, TP, GOV, govLoc, CAT, CORD, UNIT, DEF, build, price, vals, factors };

  // ================================================================= interface
  const KEY = "hcp-dev-v1", $ = id => document.getElementById(id), H = () => window.__eduHost;
  let E = null, last = null, TAB = "calc", bound = false, EDIT = false, PJ = [], pjCur = null, pjBusy = false, pjLoaded = false;
  const D = () => { const h = H(); return h && h.D && h.D.dev ? h.D.dev : null; };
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
  const estAr = X => `${ESTN[X.eff][0]}${X.pend ? `، في طريقه للنهائي، المؤكد ${cfP(X)}%` : ""}`, estEn = X => `${ESTN[X.eff][1]}${X.pend ? `, on its way to final, ${cfP(X)}% confirmed` : ""}`;
  const srcOf = l => { const s = l.src != null && (D().src || [])[l.src]; return s ? s : null; };
  const evN = l => l.p == null ? T("بدون سعر", "No rate") : l.usr ? T(l.ok ? "سعر مدخل بمصدره" : "سعر مدخل بدون مصدر أو تاريخ", l.ok ? "Entered rate with source" : "Entered rate, source or date missing") : l.k === "pub" ? T("سعر معلن", "Published price") : T("تقدير", "Estimate");

  const inp = (at, lab, v, ph, step) => `<label class="field"><span>${esc(lab)}</span><input type="number" ${at} value="${esc(v == null ? "" : v)}" placeholder="${esc(ph)}" min="0" step="${step && step < 1 ? "any" : 1}" inputmode="decimal"></label>`;
  const sel = (at, lab, o, c) => `<label class="field"><span>${esc(lab)}</span><select ${at}>${o.map(([v, t]) => `<option value="${esc(v)}" ${String(c) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const seg = (nm, at, o, c) => `<div class="seg" style="grid-template-columns:repeat(${o.length},minmax(0,1fr))">${o.map(([v, t]) => `<label class="chip"><input type="radio" name="${nm}" ${at}="${esc(v)}" value="${esc(v)}" ${String(c) === String(v) ? "checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div>`;
  const rows = (a, n) => { let h = ""; for (let i = 0; i < a.length; i += n) { const p = a.slice(i, i + n); if (p.length === 1) { h += p[0]; break; } h += `<div class="row${n}">${p.join("")}</div>`; } return h; };
  function renderForm() {
    const R = D(), fm = $("dv-form"); if (!R || !R.rate) { fm.innerHTML = `<p class="warn">${T("أسعار البرامج التنموية غير متاحة لهذا الحساب.", "The development programme rates are not available for this account.")}</p>`; return; }
    const open = fm.querySelector("details[open]"), t = cur(), v = (E.V || {})[t.id] || {}, px = PX(), c = common(Object.assign({}, E, { tc: "", to: "", tf: "", me: "", ind: "" }), t, R), c0 = common(Object.assign({}, E, { mo: "", gv: "" }), t, R), pl = GOV.some(g => g[0] === E.pl) ? E.pl : "";
    const fd = f => f.c ? sel(`data-dvf="${f.k}"`, N(f), f.c.map(o => [o[0], T(o[1], o[2])]), v[f.k] || dfl(E, t, f)) : inp(`data-dvf="${f.k}"`, N(f), v[f.k], dfl(E, t, f), f.step);
    const mn = t.f.filter(f => !f.o), op = t.f.filter(f => f.o), yr = inp('data-dvk="year"', T("سنة التنفيذ", "Execution year"), E.year, R.rate.base), loc = sel('data-dvk="loc"', T("تصنيف الموقع", "Location class"), px.locs.map((l, i) => [i, tr(l.name)]), E.loc);
    fm.innerHTML = `<h2>${T("المدخلات", "Inputs")}</h2>${sel('data-dvk="type"', T("نوع البرنامج", "Programme type"), TY.map(x => [x.id, N(x)]), t.id)}${TP[t.id] ? sel('data-dvtp', T("نموذج المشروع", "Project model"), TP[t.id].map((m, i) => [i, T(m[0], m[1])]), (E.P || {})[t.id] || 0) : ""}
      <div class="row2">${sel('data-dvk="pl"', T("المحافظة", "Governorate"), (pl ? [] : [["", T("اختر", "Choose")]]).concat(GOV.map(g => [g[0], T(g[1], g[2])])), pl)}${loc}</div>
      <fieldset class="field"><legend>${T("نطاق العمل", "Scope of work")}</legend><div class="chips dv-sc">${SCP.filter(z => z[0] !== "tr" || TRS.includes(t.id)).map(z => `<label class="chip"><input type="checkbox" data-dvsc="${z[0]}" ${(E.X || {})[z[0]] ? "" : "checked"}><span>${esc(T(z[1], z[2]))}</span></label>`).join("")}</div></fieldset>${rows(mn.map(fd).concat([inp('data-dvk="mo"', T("مدة التنفيذ (شهر)", "Duration (months)"), E.mo, c0.mo), inp('data-dvk="gv"', T("عدد المحافظات", "Governorates"), E.gv, c0.gv), yr]), 2)}
      <div class="row2 rd-lv"><fieldset class="field"><legend>${T("نوع التقدير", "Estimate type")}</legend>${seg("dv-est", "data-dvest", [1, 2, 3].map(i => [i, P(ESTN[i])]), E.est)}</fieldset><fieldset class="field"><legend>${T("مستوى التسعير", "Price level")}</legend>${seg("dv-lv", "data-dvlv", lvN().map((n, i) => [i, n]), E.lv)}</fieldset></div>
      <div class="edu-btns"><button type="button" class="btn ghost" data-dv-reset>${T("إعادة المثال الافتراضي", "Reset to the default example")}</button></div>
      <details class="rd-opt" ${open ? "open" : ""}><summary>${T("تفاصيل البرنامج وإدارته (اختياري)", "Programme details and management (optional)")}</summary><div class="rd-optb">${+E.est === 1 ? `<p class="hint">${T("التقدير المبدئي يستخدم القيم المعتادة لهذه الخانات. اختر تفصيلي لتطبيق قيمك.", "A preliminary estimate uses the usual values of these cells. Choose detailed to apply yours.")}</p>` : ""}${rows(op.map(fd), 2)}
      <div class="edu-og"><span class="edu-ogt">${T("فريق الإدارة بدوام كامل", "Management team, full-time")}</span><div class="row3">${inp('data-dvk="tc"', T("منسق", "Coordinator"), E.tc, t.tm[0], 0.1)}${inp('data-dvk="to"', T("مسؤولون", "Officers"), E.to, t.tm[1], 0.1)}${inp('data-dvk="tf"', T("ميداني لكل محافظة", "Field, per governorate"), E.tf, t.tm[2], 0.1)}</div></div>
      <div class="row3">${inp('data-dvk="me"', T("متابعة وتقييم (%)", "Monitoring (%)"), E.me, c.me, 0.1)}${inp('data-dvk="ind"', T("غير مباشرة (%)", "Indirect (%)"), E.ind, c.ind, 0.1)}${inp('data-dvk="cpct"', T("احتياطي (%)", "Contingency (%)"), E.cpct, "", 0.1)}</div>
      <p class="hint">${T("الخانة الفارغة تأخذ القيمة الظاهرة فيها بلون باهت، وصفر يلغي البند. الأسعار لا تشمل الضرائب.", "A blank cell takes the value shown faintly in it; zero removes the item. Prices exclude taxes.")}</p></div></details>`;
  }
  const parts = X => [[T("تكلفة الأنشطة والإدارة", "Activities and management"), X.sub], [`${T("المتابعة والتقييم والإعلام", "Monitoring, evaluation and visibility")} ${fmt2(X.B.c.me)}%`, X.me], [`${T("التكاليف غير المباشرة", "Indirect cost")} ${fmt2(X.B.c.ind)}%`, X.ind], [`${T("الاحتياطي", "Contingency")} ${fmt2(X.cp)}%`, X.cont]].filter(p => p[1] > 0);
  const mdl = () => { const m = tpl(E, cur()); return m[0] ? T(m[0], m[1]) : ""; }, plN = () => { const g = GOV.find(z => z[0] === E.pl); return g ? T(g[1], g[2]) : ""; };
  const desc = X => [N(X.B.t), mdl(), plN()].filter(Boolean).concat(X.B.t.f.filter(f => !f.o && (f.c || X.B.v[f.k] > 0)).slice(0, 3).map(f => f.c ? T(...f.c.find(c => c[0] === X.B.v[f.k]).slice(1)) : `${N(f)}: ${fmt2(X.B.v[f.k])}`), [T(`المدة بالأشهر ${fmt2(X.B.c.mo)}`, `${fmt2(X.B.c.mo)} months`)]);
  function render() {
    if (!D() || !D().rate) return; const X = last = PR(E);
    $("dv-desc").textContent = desc(X).join(SEP()); $("dv-total").textContent = fmt(X.total); $("dv-usd").textContent = fmt(X.total / USD); $("dv-ben").textContent = X.ben > 0 ? fmt(X.perBen) : ""; $("dv-ben").closest(".kpi").style.visibility = X.ben > 0 ? "" : "hidden";
    $("dv-benl").textContent = `${T("التكلفة لكل", "Cost per")} ${T(X.B.t.ben[0], X.B.t.ben[1])}`;
    $("dv-range").textContent = T(`نطاق السعر المتوقع: من ${fmt(X.rng[0])} إلى ${fmt(X.rng[2])} ر.س.`, `Expected price range: SAR ${fmt(X.rng[0])} to ${fmt(X.rng[2])}.`);
    const w = $("dv-warn"); w.hidden = !X.warn.length; w.innerHTML = X.warn.map(a => `<div>${esc(P(a))}</div>`).join("");
    const mx = Math.max(1, ...X.cats.map(c => c.v));
    $("dv-cats").innerHTML = `<thead><tr><th>${T("فئة الموازنة", "Budget category")}</th><th class="n">${T("القيمة (ر.س)", "Value (SAR)")}</th><th class="n">${T("من الإجمالي", "Of the total")}</th></tr></thead><tbody>` +
      X.cats.map(c => `<tr><td>${esc(P(CAT[c.g]))}<i class="dv-bar" style="--w:${(c.v / mx * 100).toFixed(1)}%"></i></td><td class="n">${fmt(c.v)}</td><td class="n">${(X.total > 0 ? c.v / X.total * 100 : 0).toFixed(1)}%</td></tr>`).join("") +
      parts(X).slice(1).map(p => `<tr><td>${esc(p[0])}</td><td class="n">${fmt(p[1])}</td><td class="n">${(X.total > 0 ? p[1] / X.total * 100 : 0).toFixed(1)}%</td></tr>`).join("") + `<tr class="tot"><td>${T("الإجمالي بدون ضرائب", "Total, excluding taxes")}</td><td class="n">${fmt(X.total)}</td><td class="n">100%</td></tr></tbody>`;
    const cp = document.querySelector('#dv-form [data-dvk="cpct"]'); if (cp) cp.placeholder = String(E.cpct === "" || E.cpct == null ? X.cp : "");
    const N0 = [null, ["سعر سريع من نوع البرنامج وحجمه، بالقيم المعتادة للتفاصيل.", "A quick price from the type and size of the programme, with the usual values of the details."], ["جدول كميات من مدخلات البرنامج وتعديلاتك.", "A bill of quantities from the programme inputs and your edits."], [`يصبح نهائيا عند تأكيد ${CONF * 100}% من القيمة بأسعار لها مصدر وتاريخ.`, `Becomes final when ${CONF * 100}% of the value has rates with a source and date.`]];
    document.querySelectorAll("#dvp [data-dvbar]").forEach((el, j) => { el.innerHTML = `<span class="cls-l">${T("نوع التقدير", "Estimate type")}</span>${seg("dv-estb" + j, "data-dvest", [1, 2, 3].map(i => [i, P(ESTN[i])]), X.est)}<span class="cls-n">${esc(P(N0[X.est]))}${X.est === 3 ? ` ${esc(T(`المؤكد ${cfP(X)}%.`, `${cfP(X)}% confirmed.`))}` : ""} ${T("الاحتياطي", "Contingency")} <span class="num">${fmt2(X.cp)}%</span></span>`; el.classList.toggle("pre", X.est === 1); });
    { const u = $("dv-unsaved"), d = pjCur && dirty(); u.hidden = !d; if (d) u.textContent = T(`في المشروع ${pjCur.name} تعديلات غير محفوظة.`, `The project ${pjCur.name} has unsaved changes.`); }
    document.querySelectorAll("#dvp [data-dvbqp]").forEach(s => { s.innerHTML = [["p", T("مسعر", "Priced")], ["u", T("غير مسعر للموردين", "Unpriced, for suppliers")]].map(([v, t]) => `<option value="${v}" ${(docO().bq || "p") === v ? "selected" : ""}>${t}</option>`).join(""); });
    if (TAB === "boq") renderBoq(X); if (TAB === "doc") renderDoc(X); if (TAB === "out") renderOut(X); if (TAB === "pub") renderPub();
  }
  function renderBoq(X) {
    const ed = EDIT && X.est !== 1; $("dv-edit").textContent = ed ? T("إنهاء التعديل", "Finish editing") : T("تعديل الجدول", "Edit the bill"); $("dv-edit-n").hidden = !ed;
    $("dv-bq-n").textContent = X.est === 1 ? T("التقدير المبدئي لا يأخذ تعديلات الجدول. اختر تفصيلي للتعديل.", "A preliminary estimate does not take edits of the bill. Choose detailed to edit.") : ""; $("dv-edit").hidden = X.est === 1; $("dv-add").hidden = !ed;
    const cs = ed ? 6 : 5; let g = "", h = `<thead><tr><th>${T("البند", "Item")}</th><th>${T("الوحدة", "Unit")}</th><th class="n">${T("الكمية", "Quantity")}</th><th class="n">${T("سعر الوحدة (ر.س)", "Unit rate (SAR)")}</th>${ed ? `<th>${T("المصدر والتاريخ", "Source and date")}</th>` : ""}<th class="n">${T("الإجمالي (ر.س)", "Total (SAR)")}</th></tr></thead><tbody>`;
    X.lines.forEach(l => {
      if (l.g !== g) { g = l.g; h += `<tr class="grp"><td colspan="${cs - 1}">${esc(P(CAT[g]))}</td><td class="n">${fmt(X.cats.find(c => c.g === g).v)}</td></tr>`; }
      const u = l.own != null ? (X.B.R.xl || [])[l.own] : (X.B.R.rt || {})[l.id] || {}, s = srcOf(l), I = (k, v, x) => `<input class="edu-in" data-dvl="${k}" data-id="${esc(l.id)}" value="${esc(v == null ? "" : v)}" ${x}>`, pct = l.u === "pct";
      h += `<tr data-dl="${esc(l.id)}" class="${l.p == null ? "gap" : ""}"><td>${ed && l.own != null ? I("n", u.n, `type="text" maxlength="120" aria-label="${T("اسم البند", "Item name")}"`) : esc(N(l))}<div class="hint">${esc(P(l.basis))}${l.ovr != null ? SEP() + T("كمية معدلة", "quantity edited") : ""}${l.k === "pct" && !l.usr ? "" : SEP() + esc(evN(l))}${s && l.ref ? `${SEP()}<a href="${esc(s[2])}" target="_blank" rel="noopener noreferrer">${esc(T(s[0], s[1]))}</a>` : ""}</div>
        ${ed && l.own != null ? `<div class="rd-src"><select data-dvl="g" data-id="${l.id}" aria-label="${T("الفئة", "Category")}">${CORD.map(c => `<option value="${c}" ${c === l.g ? "selected" : ""}>${esc(P(CAT[c]))}</option>`).join("")}</select><button type="button" class="btn ghost" data-dvdel="${l.own}">${T("حذف البند", "Delete item")}</button></div>` : ""}</td>
        <td>${ed && l.own != null ? I("u", u.u, `type="text" maxlength="20" aria-label="${T("الوحدة", "Unit")}"`) : esc(uN(l))}</td><td class="n">${ed ? I("q", Math.round(l.q * 100) / 100, `type="number" min="0" step="any" aria-label="${T("الكمية", "Quantity")}"`) : fmt2(l.q)}</td>
        <td class="n">${ed && !pct ? I("p", u.p, `type="number" min="0" step="any" placeholder="${l.ref ? esc(fmt2(l.p)) : ""}" aria-label="${T("سعر الوحدة", "Unit rate")}"`) : l.p != null ? fmt2(l.p) : `<span class="err">${T("بدون سعر", "No rate")}</span>`}</td>
        ${ed ? `<td>${pct ? "" : `<div class="rd-src">${I("s", u.s, `type="text" maxlength="160" placeholder="${T("المصدر", "Source")}"`)}${I("d", u.d, `type="date" aria-label="${T("تاريخ السعر", "Rate date")}"`)}</div>`}</td>` : ""}<td class="n">${l.amt != null ? fmt(l.amt) : ""}</td></tr>`;
    });
    const tl = (a, v, c) => `<tr class="${c || ""}"><td colspan="${cs - 1}">${esc(a)}</td><td class="n">${fmt(v)}</td></tr>`;
    $("dv-bq").innerHTML = h + parts(X).map(p => tl(p[0], p[1])).join("") + tl(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), X.total, "tot") + `</tbody>`;
  }
  const METH = [["يقسم البرنامج إلى أنشطة، ولكل نشاط كمية من مدخلاتك وسعر وحدة، حسب خطوات تقدير التكلفة في دليل GAO-20-195G.", "The programme is broken into activities, each with a quantity from your inputs and a unit rate, following the cost estimating steps of GAO-20-195G."],
    ["تجمع البنود في فئات الموازنة الموحدة لمجموعة الأمم المتحدة للتنمية المستدامة UNSDG، والتكاليف غير المباشرة فيها بحد أعلى 7%.", "Items are grouped in the harmonized budget categories of the UN Sustainable Development Group, with indirect cost capped at 7%."],
    ["نماذج المشاريع بأحجام معتادة مسترشدة بالبرامج المنشورة في المصادر الرسمية حيث توفرت، وتعدل حسب مشروعك.", "The project models use usual sizes, guided by the programmes published in official sources where available, and are edited for your project."],
    ["كميات التدريب من عدد المتدربين مقسوما على مجموعات من 25 متدربا في أيام التدريب. ويمكن تعديل أي كمية من الجدول.", "Training quantities come from the trainees in groups of 25 over the training days. Any quantity can be edited in the bill."],
    ["لكل بند سعر أدنى ومتوسط وأعلى. البند الذي له سعر معلن يظهر مصدره بجانبه، وبقية الأسعار تقدير يؤكد بعروض أسعار قبل الاعتماد.", "Each item has a low, medium and high rate. An item with a published price shows its source beside it; the other rates are estimates to be confirmed with quotations before approval."],
    ["معامل الموقع يطبق على الأعمال والتوريد إلى الموقع. وأعمال البناء والآبار تتحرك مع الرقم القياسي لتكاليف البناء، ثم تصعيد سنوي حتى سنة التنفيذ.", "The location factor applies to works and site delivery. Building and well works move with the Construction Cost Index, followed by yearly escalation to the execution year."],
    ["المتابعة والتقييم والإعلام نسبة من التكلفة المباشرة، والاحتياطي نسبة تخطيطية تقل مع نوع التقدير ومع تأكيد الأسعار. وكلها قابلة للتعديل.", "Monitoring, evaluation and visibility are a share of the direct cost, and the contingency is a planning share that falls with the estimate type and the confirmed rates. All can be edited."],
    [`التقدير يصبح نهائيا عند تأكيد ${CONF * 100}% من قيمته بأسعار مدخلة لها مصدر وتاريخ.`, `An estimate becomes final when ${CONF * 100}% of its value has entered rates with a source and date.`]];
  function renderOut(X) {
    const R = D();
    $("dv-meth").innerHTML = `<h2>${T("طريقة الحساب", "How the price is calculated")}</h2><ol>${METH.map(m => `<li>${esc(P(m))}</li>`).join("")}</ol>`;
    $("dv-src").innerHTML = `<h2>${T("المصادر", "Sources")}</h2><ol>${(R.src || []).map(s => `<li><a href="${esc(s[2])}" target="_blank" rel="noopener noreferrer">${esc(T(s[0], s[1]))}</a>${s[3] ? SEP() + esc(s[3]) : ""}</li>`).join("")}</ol>`;
  }

  // published programmes: their published size opens in the calculator; the app figure is shown only where there is a published value to compare with
  function renderPub() {
    const R = D(), px = PX(), all = (R.cmp || []).map((c, i) => ({ c, i })), row = ({ c, i }) => { const x = c.v ? price(Object.assign(fresh(), c.e), R, px) : null, t = TYK[c.e.type];
      return `<tr><td><b>${esc(T(c.ar, c.en))}</b><div class="hint">${esc(P(c.n))}</div><div class="hint"><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer"><bdi>${esc(P(c.src))}</bdi></a>${c.y ? `${SEP()}<bdi>${esc(c.y)}</bdi>` : ""}</div></td><td>${esc(N(t))}</td><td class="n">${c.v ? fmt(c.v * USD) : T("لم تنشر", "Not published")}</td><td class="n">${c.v ? fmt(c.sub ? x.sub : x.total) : ""}</td><td><button type="button" class="btn ghost" data-dvload="${i}">${T("افتح في الحاسبة", "Open in the calculator")}</button></td></tr>`; };
    const tb = (h, a) => a.length ? `<div class="card"><h2>${h}</h2><div class="tablewrap"><table class="bq-table"><thead><tr><th>${T("البرنامج ومواصفاته المنشورة", "Programme and its published specification")}</th><th>${T("النوع", "Type")}</th><th class="n">${T("القيمة المنشورة (ر.س)", "Published value (SAR)")}</th><th class="n">${T("حساب التطبيق (ر.س)", "App (SAR)")}</th><th></th></tr></thead><tbody>${a.map(row).join("")}</tbody></table></div></div>` : "";
    $("dv-pub").innerHTML = tb(T("برامج منشورة للبرنامج السعودي لتنمية وإعمار اليمن", "Published programmes of the Saudi Development and Reconstruction Program for Yemen"), all.filter(z => !z.c.o)) + tb(T("مشاريع منشورة لجهات أخرى في اليمن", "Published projects of other organisations in Yemen"), all.filter(z => z.c.o)) +
      `<p class="hint">${T("المواصفات والقيم من المصادر المذكورة. حساب التطبيق تقدير بأسعار سنة الأساس وليس قيمة العقد، وما لم ينشر من المواصفات أخذ القيمة المعتادة في التطبيق.", "Specifications and values are from the sources shown. The app figure is an estimate at base-year prices, not a contract value; any specification not published takes the usual value of the app.")}</p>`;
  }

  // ---------------------------------------------------------------- Excel, quotation and basis of estimate
  const docO = () => { if (!E.doc || typeof E.doc !== "object") E.doc = {}; return E.doc; };
  const say = (t, ms) => ["dv-xst", "dv-doc-st"].forEach(id => { const el = $(id); if (el) { el.textContent = t; if (ms) setTimeout(() => { el.textContent = ""; }, ms); } });
  const fileName = t => String(t).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120), today = () => new Date().toISOString().slice(0, 10);
  function exportXlsx() {
    const h = H(), X = last || PR(E), blank = docO().bq === "u", ti = blank ? T("جدول كميات البرنامج غير مسعر", "Unpriced programme bill of quantities") : T("تقدير تكلفة البرنامج", "Programme cost estimate"), s1 = h.sheetBuilder(T("جدول الكميات", "Bill of quantities"), [7, 60, 14, 14, 17, 19]), B = b => b ? "lbl_tot" : "lbl";
    try {
      s1.full(ti, "title", 28); s1.full([E.name].concat(desc(X)).filter(Boolean).join(SEP()), "subtitle", 24); s1.kv(T("التاريخ", "Date"), today(), "lbl_b", "txt");
      if (blank) s1.full(T("يدون المقدم سعر الوحدة بالريال السعودي بدون ضرائب، شاملا التوريد والتنفيذ والتكاليف غير المباشرة والأرباح.", "The bidder enters the unit rate in SAR excluding taxes, covering supply, execution, indirect costs and profit."), "note", 32);
      s1.freeze = s1.add([T("م", "No."), T("البند", "Item"), T("الوحدة", "Unit"), T("الكمية", "Quantity"), T("سعر الوحدة (ر.س)", "Unit rate (SAR)"), T("الإجمالي (ر.س)", "Total (SAR)")].map(t => [t, "hdr"]), 28);
      let n = 0; const tots = [], ls = blank ? X.lines.filter(l => !/^tm_/.test(l.id) && l.u !== "pct") : X.lines, eq = []; let pc = [];
      CORD.forEach(g => { const a = ls.filter(l => l.g === g); if (!a.length) return; s1.full(P(CAT[g]), "section", 22); const f0 = s1.rows.length + 1;
        a.forEach(l => { const r = s1.rows.length + 1, q = Math.round(l.q * 100) / 100; if (l.fl.includes("e")) eq.push(`F${r}`); const c = blank ? null : l.p; s1.add([[++n, "int"], [N(l), "lbl"], [uN(l), "txt_c"], [q, "num2"], [c, "num2"], [blank || c != null ? { f: `ROUND(D${r}*E${r},2)`, v: blank ? 0 : l.amt } : null, "num"]]); if (!blank && l.u === "pct" && !l.usr) pc.push([r, l.p]); });
        const r = s1.rows.length + 1; s1.add([[null, "lbl_b"], [`${T("إجمالي", "Total")} ${P(CAT[g])}`, "lbl_b"], [null, "lbl_b"], [null, "num_b"], [null, "num_b"], [{ f: `SUM(F${f0}:F${r - 1})`, v: blank ? 0 : a.reduce((s, l) => s + (l.amt || 0), 0) }, "num_b"]]); tots.push(`F${r}`); });
      pc.forEach(([r, p]) => { if (eq.length) setCell(s1, r, { f: `ROUND((${eq.join("+")})/100,2)`, v: p }); });
      const line = (t, f, v, b) => s1.add([[null, B(b)], [t, B(b)], [null, B(b)], [null, b ? "num_tot" : "num"], [null, b ? "num_tot" : "num"], [{ f, v: Math.round(v * 100) / 100 }, b ? "num_tot" : "num"]], b ? 22 : undefined), sm = tots.join("+") || "0";
      if (blank) line(T("إجمالي العرض بدون ضرائب", "Bid total, excluding taxes"), sm, 0, 1);
      else { const pt = parts(X), a = line(pt[0] ? pt[0][0] : T("تكلفة الأنشطة والإدارة", "Activities and management"), sm, X.sub), b = line(`${T("المتابعة والتقييم والإعلام", "Monitoring, evaluation and visibility")} ${fmt2(X.B.c.me)}%`, `F${a}*${X.B.c.me}/100`, X.me), c = line(`${T("التكاليف غير المباشرة", "Indirect cost")} ${fmt2(X.B.c.ind)}%`, `(F${a}+F${b})*${X.B.c.ind}/100`, X.ind), d = line(`${T("الاحتياطي", "Contingency")} ${fmt2(X.cp)}%`, `(F${a}+F${b}+F${c})*${X.cp}/100`, X.cont);
        line(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), `F${a}+F${b}+F${c}+F${d}`, X.total, 1); s1.full($("dv-range").textContent, "note", 26); }
      const sheets = [s1];
      if (!blank) { const s2 = h.sheetBuilder(T("أساس الكميات والأسعار", "Basis of quantities and rates"), [7, 56, 48, 40, 44]); s2.full(T("أساس الكميات والأسعار", "Basis of quantities and rates"), "title", 26);
        s2.add([T("م", "No."), T("البند", "Item"), T("أساس الكمية", "Quantity basis"), T("أساس السعر", "Rate basis"), T("المصدر والتاريخ", "Source and date")].map(t => [t, "hdr"]), 24);
        X.lines.forEach((l, i) => { const s = srcOf(l); s2.add([[i + 1, "int"], [N(l), "lbl"], [P(l.basis) + (l.ovr != null ? SEP() + T("كمية معدلة", "quantity edited") + (l.ovr ? ": " + l.ovr : "") : ""), "txt"], [evN(l), "txt"], [l.usr ? [l.s, l.d].filter(Boolean).join(SEP()) : s ? T(s[0], s[1]) + (s[3] ? SEP() + s[3] : "") : "", "txt"]]); });
        s2.full(T("طريقة الحساب", "How the price is calculated"), "section", 22); METH.forEach((m, i) => s2.full(`${i + 1}. ${P(m)}`, "note", 34)); sheets.push(s2); }
      const rep = (window.__trReport || (x => x))({ filename: `${ti} - ${fileName(E.name || N(X.B.t))} - ${today()}.xlsx`, title: ti, sheets });
      h.saveBlob(h.XL.build(rep), rep.filename); say(T("تم حفظ ملف Excel", "Excel file saved"), 4000);
    } catch (e) { console.error("programme export failed", e); say(T("تعذر إنشاء الملف", "Could not create the file"), 4000); }
  }
  // the rate cell of a share line, written once every equipment row is known
  function setCell(s, r, v) { const c = s.rows[r - 1] && s.rows[r - 1].c; if (c && c[4]) c[4] = [v, c[4][1]]; }
  const DF = [["name", "اسم البرنامج", "Programme name", "text", 120], ["ref", "رقم المرجع", "Reference number", "text", 60], ["by", "اسم المعد", "Prepared by", "text", 120], ["valid", "صلاحية التقدير بالأيام (اختياري)", "Estimate validity in days (optional)", "number", 365], ["gov", "المحافظات", "Governorates", "text", 120]];
  const docRef = X => docO().ref || ("DP-" + today().replace(/-/g, "") + "-" + String(Math.round(X.total) % 9973).padStart(4, "0")), locN = () => { const l = PX().locs[+E.loc || 0]; return l ? tr(l.name) : ""; };
  function renderDoc(X) {
    const act = document.activeElement, o = docO(), f = $("dv-doc-f");
    if (!f.children.length || f.dataset.en !== String(EN())) { f.dataset.en = String(EN()); f.innerHTML = DF.map(([k, ar, en, ty, mx]) => `<label class="field"><span>${esc(T(ar, en))}</span><input type="${ty}" data-dvo="${k}" ${ty === "number" ? `min="1" max="${mx}" step="1"` : `maxlength="${mx}" autocomplete="off"`}></label>`).join(""); }
    DF.forEach(([k]) => { const el = f.querySelector(`[data-dvo="${k}"]`); if (el && el !== act) el.value = (k === "name" ? E.name : o[k]) || ""; }); f.querySelector('[data-dvo="ref"]').placeholder = docRef(X);
    $("dv-q-wrap").innerHTML = quoteHtml(X);
  }
  function quoteHtml(X) {
    const o = docO(), B = H().A().brand || {}, en = EN(), dt = new Intl.DateTimeFormat(en ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).format(new Date()), row = (a, b) => `<div><span>${esc(a)}</span><b>${b}</b></div>`;
    const tb = (hd, rs, ft) => `<table class="q-table"><thead><tr><th class="c">${T("م", "No.")}</th>${hd.map((x, i) => `<th${i ? ' class="n"' : ""}>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rs.map((r, i) => `<tr><td class="c">${i + 1}</td>${r.map((x, j) => `<td${j ? ' class="n"' : ""}>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody><tfoot><tr><td></td>${ft.map((x, j) => `<td${j ? ' class="n"' : ""}>${esc(x)}</td>`).join("")}</tr></tfoot></table>`;
    const basis = [T("السعر تقديري للتخطيط والميزانية وليس عرضا ملزما، والسعر النهائي يحدد وقت الطرح.", "The price is an estimate for planning and budgeting, not a binding offer. The final price is set at tender."),
      T(`الأسعار بالريال السعودي بدون ضرائب، لسنة التنفيذ ${X.W.yr} ومعدلة بمعامل الموقع.`, `Prices are in SAR excluding taxes, for execution in ${X.W.yr} and adjusted by the location factor.`),
      T("الأسعار المرجعية تؤكد بعروض أسعار قبل الاعتماد.", "Reference rates are to be confirmed with quotations before approval."), T("أي شيء غير مكتوب في جدول الكميات غير محسوب.", "Anything not listed in the bill of quantities is not included.")].concat(X.warn.map(w => P(w) + "."));
    return `<article class="q-sheet" id="dv-q-sheet" dir="${en ? "ltr" : "rtl"}" lang="${en ? "en" : "ar"}" data-no-tr><header class="q-hero"><img class="q-m m1" src="brand/m-oct-w.png" alt=""><img class="q-m m2" src="brand/m-flower-w.png" alt=""><img class="q-m m3" src="brand/m-dflower-w.png" alt="">
    <div class="q-hero-top"><img class="q-logo" src="brand/logo-w.png" alt="${T("البرنامج السعودي لتنمية وإعمار اليمن", "Saudi Development and Reconstruction Program for Yemen")}">${B.logo ? `<img class="q-logo2" src="${esc(B.logo)}" alt="${esc(B.org || "")}">` : ""}${B.org || B.unit ? `<div class="q-orgx">${B.org ? `<b>${esc(B.org)}</b>` : ""}${B.unit ? `<span>${esc(B.unit)}</span>` : ""}</div>` : ""}</div>
    <h1>${T("عرض سعر استرشادي", "Indicative quotation")}</h1><div class="q-dia" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p>${T("القيمة التقديرية للبرنامج بدون ضرائب", "Estimated programme value, excluding taxes")}</p></header>
    <div class="q-meta">${row(T("رقم المرجع", "Reference number"), `<span class="num">${esc(docRef(X))}</span>`)}${row(T("التاريخ", "Date"), esc(dt))}${o.valid ? row(T("صلاحية التقدير", "Estimate validity"), `${esc(o.valid)} ${T("يوما", "days")}`) : ""}</div>
    <section class="q-sec"><h2>${T("بيانات البرنامج", "Programme details")}</h2><div class="q-grid">${row(T("اسم البرنامج", "Programme name"), E.name ? esc(E.name) : `<i>${T("يكتب اسم البرنامج", "Enter the programme name")}</i>`)}${row(T("نوع البرنامج", "Programme type"), esc(N(X.B.t)))}${mdl() ? row(T("نموذج المشروع", "Project model"), esc(mdl())) : ""}${X.B.t.f.filter(f => !f.o && (f.c || X.B.v[f.k] > 0)).map(f => row(N(f), f.c ? esc(T(...f.c.find(c => c[0] === X.B.v[f.k]).slice(1))) : `<span class="num">${fmt2(X.B.v[f.k])}</span>`)).join("")}
      ${row(T("مدة التنفيذ", "Duration"), `<span class="num">${fmt2(X.B.c.mo)}</span> ${T("شهر", "months")}`)}${row(T("الموقع", "Location"), esc([o.gov || plN(), locN()].filter(Boolean).join(SEP()) || T("اليمن", "Yemen")))}${row(T("مستوى التسعير", "Price level"), esc(lvN()[+E.lv] || ""))}${row(T("نوع التقدير", "Estimate type"), esc(T(estAr(X), estEn(X))))}</div></section>
    <section class="q-total"><div><span>${T("القيمة التقديرية الإجمالية", "Total estimated value")}</span><strong><span class="num">${fmt(X.total)}</span> <small>${T("ريال سعودي", "SAR")}</small></strong></div><ul><li>${T("ما يعادل", "Equivalent to")} <span class="num">${fmt(X.total / USD)}</span> ${T("دولار أمريكي", "USD")}</li>${X.ben > 0 ? `<li>${esc($("dv-benl").textContent)} <span class="num">${fmt(X.perBen)}</span> ${T("ر.س", "SAR")}</li>` : ""}<li>${esc($("dv-range").textContent)}</li></ul></section>
    <section class="q-sec"><h2>${T("ملخص القيمة التقديرية", "Summary of the estimated value")}</h2>${tb([T("البيان", "Description"), T("القيمة (ر.س)", "Value (SAR)")], parts(X).map(p => [p[0], fmt(p[1])]), [T("الإجمالي بدون ضرائب", "Total, excluding taxes"), fmt(X.total)])}</section>
    <section class="q-sec"><h2>${T("تفصيل الأنشطة حسب فئات الموازنة", "Activities by budget category")}</h2>${tb([T("الفئة", "Category"), T("عدد البنود", "Items"), T("القيمة (ر.س)", "Value (SAR)"), T("النسبة", "Share")], X.cats.map(c => [P(CAT[c.g]), String(c.n), fmt(c.v), (X.sub > 0 ? c.v / X.sub * 100 : 0).toFixed(1) + "%"]), [T("تكلفة الأنشطة والإدارة", "Activities and management"), String(X.lines.length), fmt(X.sub), "100%"])}</section>
    <section class="q-sec"><h2>${T("ملاحظات على السعر", "Notes on the price")}</h2><ol class="q-basis">${basis.map(b => `<li>${esc(b)}</li>`).join("")}</ol></section>
    <footer class="q-sign"><div><span>${T("إعداد", "Prepared by")}</span><b>${o.by ? esc(o.by) : ""}</b><i></i></div><div><span>${T("مراجعة", "Reviewed by")}</span><b></b><i></i></div><div><span>${T("اعتماد", "Approved by")}</span><b></b><i></i></div></footer>
    <footer class="q-foot"><div class="q-icons" aria-hidden="true"><img src="brand/f-arch.png" alt=""><i></i><img src="brand/f-star.png" alt=""><i></i><img src="brand/f-najdi.png" alt=""><i></i><img src="brand/f-sadu.png" alt=""><i></i><img src="brand/f-grid.png" alt=""></div><div class="q-org"><span lang="ar" dir="rtl">البرنامج السعودي لتنمية وإعمار اليمن</span><span lang="en" dir="ltr">The Saudi Development and Reconstruction Program for Yemen</span></div></footer></article>`;
  }
  function printQuote() {
    const s = document.createElement("style"); s.textContent = "@page{size:A4 portrait;margin:11mm 12mm}@page:first{margin-top:5mm}"; document.head.appendChild(s); document.body.classList.add("print-dquote");
    const done = () => { document.body.classList.remove("print-dquote"); s.remove(); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); setTimeout(done, 60000);
  }
  // basis of estimate in Word, in Arabic as in the other sectors
  function boeDoc(btn) {
    btn.disabled = true;
    try {
      const X = last || PR(E), d = H().DX, b = [], R = D(), pc = v => `${(X.sub > 0 ? v / X.sub * 100 : 0).toFixed(1)}%`, title = E.name || X.B.t.ar, loc = PX().locs[+E.loc || 0] || {}, val = f => f.c ? f.c.find(c => c[0] === X.B.v[f.k])[1] : fmt2(X.B.v[f.k]);
      const kn = l => l.p == null ? "بدون سعر" : l.usr ? (l.ok ? "سعر مدخل بمصدره" : "سعر مدخل بدون مصدر أو تاريخ") : l.k === "pub" ? "سعر معلن" : "تقدير", by = {};
      X.lines.forEach(l => { const q = by[kn(l)] = by[kn(l)] || [0, 0]; q[0]++; q[1] += l.amt || 0; });
      b.push(d.band("أساس التقدير (Basis of Estimate)", title)); b.push(d.facts([["نوع البرنامج", [X.B.t.ar, tpl(E, X.B.t)[0]].filter(Boolean).join("، ")], ["مدة التنفيذ", `${fmt2(X.B.c.mo)} شهر`], ["الموقع", [docO().gov || (GOV.find(z => z[0] === E.pl) || [])[1], loc.name || "اليمن"].filter(Boolean).join("، ")], ["مستوى التسعير", ["أدنى", "متوسط", "أعلى"][+E.lv] || ""], ["نوع التقدير", estAr(X)], ["رقم المرجع", docRef(X)], ["التاريخ", today()]]));
      b.push(d.h2("1. ملخص التقدير")); b.push(d.table(["البيان", "القيمة (ر.س)"], [["تكلفة الأنشطة والإدارة", X.sub], [`المتابعة والتقييم والإعلام ${fmt2(X.B.c.me)}%`, X.me], [`التكاليف غير المباشرة ${fmt2(X.B.c.ind)}%`, X.ind], [`الاحتياطي ${fmt2(X.cp)}%`, X.cont], ["الإجمالي بدون ضرائب", X.total]].map(r => [r[0], fmt(r[1])]), [6638, 3000], [1]));
      b.push(d.p(`نطاق السعر المتوقع من مستوى الأسعار الأدنى إلى الأعلى: من ${fmt(X.rng[0])} إلى ${fmt(X.rng[2])} ر.س.`)); b.push(d.table(["فئة الموازنة", "عدد البنود", "القيمة (ر.س)", "النسبة"], X.cats.map(c => [CAT[c.g][0], fmt(c.n), fmt(c.v), pc(c.v)]), [4438, 1400, 2200, 1600], [1, 2, 3]));
      b.push(d.h2("2. مدخلات البرنامج")); b.push(d.table(["المدخل", "القيمة"], X.B.t.f.map(f => [f.ar, val(f)]).concat([["عدد المحافظات", fmt2(X.B.c.gv)]]), [6638, 3000], [1]));
      b.push(d.h2("3. جدول الكميات وأساسها")); b.push(d.table(["البند", "الوحدة", "الكمية", "سعر الوحدة (ر.س)", "الإجمالي (ر.س)", "أساس الكمية"], X.lines.map(l => [l.ar, l.ut || UNIT[l.u][0], fmt2(l.q), l.p != null ? fmt2(l.p) : "بدون سعر", l.amt != null ? fmt(l.amt) : "", l.basis[0] + (l.ovr != null ? "، كمية معدلة" + (l.ovr ? ": " + l.ovr : "") : "")]), [2938, 1000, 1100, 1300, 1400, 1900], [2, 3, 4]));
      b.push(d.h2("4. من أين جاءت الأسعار")); b.push(d.table(["أساس السعر", "عدد البنود", "القيمة (ر.س)", "النسبة"], Object.keys(by).map(k => [k, fmt(by[k][0]), fmt(by[k][1]), pc(by[k][1])]), [4438, 1400, 2200, 1600], [1, 2, 3]));
      b.push(d.h2("5. طريقة الحساب")); METH.forEach(m => b.push(d.li(m[0])));
      b.push(d.h2("6. الافتراضات والاستثناءات")); X.warn.forEach(w => b.push(d.li(w[0]))); b.push(d.p("لا يشمل التقدير الضرائب والرسوم الجمركية وتكاليف التمويل، وأي شيء غير مكتوب في جدول الكميات غير محسوب.", { b: 1 }));
      b.push(d.h2("7. المراجع")); const us = new Set(X.lines.filter(l => l.ref && srcOf(l)).map(l => l.src)); ["دليل تقدير تكلفة البرامج GAO-20-195G، مكتب المساءلة الحكومي الأمريكي، مارس 2020: https://www.gao.gov/products/gao-20-195g", "فئات الموازنة الموحدة لمجموعة الأمم المتحدة للتنمية المستدامة UNSDG"].concat((R.src || []).filter((s, i) => us.has(i)).map(s => `${s[0]}${s[3] ? "، " + s[3] : ""}: ${s[2]}`)).forEach(x => b.push(d.li(x)));
      H().saveBlob(d.build(b.join(""), "أساس التقدير", `أساس التقدير، ${title}، ${docRef(X)}`), `أساس التقدير ${fileName(title)}.docx`); say(T("تم حفظ مستند أساس التقدير", "Basis of estimate saved"), 5000);
    } catch (e) { console.error("programme basis of estimate failed", e); say(T("تعذر إعداد مستند أساس التقدير", "Could not prepare the basis of estimate"), 5000); }
    finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------------- my projects, saved in the account like the other sectors
  const pjSay = (m, err) => { const s = $("dv-prj-st"); s.textContent = m || ""; s.classList.toggle("err", !!err); }, pjErr = e => (window.__trText || (x => x))(H().prjErr ? H().prjErr(e) : "تعذر تنفيذ العملية.");
  async function pjCall(fn, a) { if (!window.__rpc) throw Object.assign(new Error("no session"), { code: "no_session" }); if (navigator.onLine === false) throw Object.assign(new Error("offline"), { code: "offline" }); return window.__rpc(fn, a); }
  function pjSnap() {
    const X = PR(E), n = $("dv-prj-note").value, note = H().prjNote ? H().prjNote(n) : n.trim().slice(0, 500), g = X.gap;
    const s = { v: 1, sector: "dev", type: X.B.t.ar + (g ? "، التسعير غير مكتمل" : ""), typeEn: X.B.t.en + (g ? ", pricing incomplete" : ""), unit: X.B.t.ben[0], units: X.ben, area: 0, scope: X.B.t.id, cls: X.eff, gap: g, total: Math.round(X.total) }; if (note) s.note = note; return s;
  }
  async function pjLoad() {
    try { const r = await pjCall("list_my_projects"); PJ = Array.isArray(r) ? r.filter(p => p.sector === "dev") : []; pjLoaded = true; $("dv-prj-off").hidden = true; } catch (e) { PJ = []; pjLoaded = false; const o = $("dv-prj-off"); o.hidden = false; o.textContent = pjErr(e); }
    if (pjCur && pjLoaded && !PJ.some(p => Number(p.id) === pjCur.id)) { pjCur = null; save(); render(); } pjDraw();
  }
  function pjDraw() {
    const df = new Intl.DateTimeFormat(EN() ? "en-GB" : "ar-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" }), day = v => { try { return df.format(new Date(v)); } catch (e) { return ""; } };
    $("dv-prj-rows").innerHTML = PJ.length ? PJ.map(p => { const id = Number(p.id); return `<tr class="${pjCur && pjCur.id === id ? "open" : ""}"><td><span data-no-tr>${esc(p.name || "")}</span>${p.note ? `<span class="pnote" data-no-tr>${esc(p.note)}</span>` : ""}</td><td data-no-tr>${esc(T(p.type, p.typeEn || p.type))}</td><td class="n">${fmt(p.total)}</td><td>${esc(day(p.updated_at))}</td>
      <td><div class="acts"><button type="button" class="btn" data-dpj="open" data-id="${id}">${T("فتح", "Open")}</button><button type="button" class="btn ghost" data-dpj="ren" data-id="${id}">${T("إعادة تسمية", "Rename")}</button><button type="button" class="btn ghost" data-dpj="del" data-id="${id}">${T("حذف", "Delete")}</button></div></td></tr>`; }).join("") : `<tr><td colspan="5" class="hint">${pjLoaded ? T("لا توجد مشاريع محفوظة بعد. احفظ التقدير الحالي من الأعلى.", "No saved projects yet. Save the current estimate above.") : ""}</td></tr>`;
    $("dv-prj-upd").hidden = !pjCur; $("dv-prj-cur").textContent = pjCur ? T("المشروع المفتوح: ", "Open project: ") + pjCur.name : "";
  }
  const nameOk = n => n && n.length <= 120 ? n : (pjSay(T("اكتب اسما للمشروع لا يزيد على 120 حرفا.", "Enter a project name of up to 120 characters."), true), "");
  async function pjRun(f) { if (pjBusy) return; pjBusy = true; try { await f(); } catch (e) { pjSay(/bad_inputs/.test(e && e.message) ? T("تعذر فتح المشروع لأن بياناته لا تتوافق مع هذا الإصدار.", "The project could not be opened because its data does not match this version.") : pjErr(e), true); } pjBusy = false; }
  const pjSave = asNew => { if (!asNew && !pjCur) return; const name = nameOk($("dv-prj-name").value.trim()); if (!name) return; pjSay(T("جار الحفظ…", "Saving…"));
    return pjRun(async () => { const at = JSON.stringify(E), old = !asNew ? JSON.parse(pjCur.s) : null, r = await pjCall("save_my_project", { p_id: asNew ? null : pjCur.id, p_name: name, p_inputs: JSON.parse(at), p_totals: pjSnap(), p_changes: old && H().prjDiff ? H().prjDiff(old, E) : null });
      pjCur = { id: Number(r && r.id), name, s: at }; save(); render(); pjSay(asNew ? T("تم حفظ المشروع.", "Project saved.") : T("تم حفظ التعديلات على المشروع.", "Changes saved to the project.")); await pjLoad(); }); };
  function pjAct(act, id) {
    const p = PJ.find(x => Number(x.id) === id); if (!p) return;
    if (act === "open") { if (dirty() && !confirm(T("فتح المشروع يستبدل المدخلات الحالية، وفيها تعديلات غير محفوظة. هل تريد المتابعة؟", "Opening the project replaces the current inputs, which have unsaved changes. Continue?") + "\n\n" + p.name)) return;
      return pjRun(async () => { const r = await pjCall("get_my_project", { p_id: id }); if (!good(r && r.inputs)) throw new Error("bad_inputs"); E = Object.assign(fresh(), r.inputs); pjCur = { id, name: r.name, s: JSON.stringify(E) }; $("dv-prj-name").value = r.name; $("dv-prj-note").value = r.totals && typeof r.totals.note === "string" ? r.totals.note : ""; save(); renderForm(); pjSay(""); tab("calc"); }); }
    if (act === "ren") { const v = prompt(T("الاسم الجديد للمشروع:", "New project name:"), p.name); if (v == null) return; const name = nameOk(v.trim()); if (!name) return; return pjRun(async () => { await pjCall("rename_my_project", { p_id: id, p_name: name }); if (pjCur && pjCur.id === id) { pjCur.name = name; $("dv-prj-name").value = name; save(); render(); } pjSay(T("تمت إعادة التسمية.", "Renamed.")); await pjLoad(); }); }
    if (act === "del" && confirm(T("حذف هذا المشروع نهائيا؟ لا يمكن التراجع عن الحذف.", "Delete this project permanently? This cannot be undone.") + "\n\n" + p.name)) return pjRun(async () => { await pjCall("delete_my_project", { p_id: id }); if (pjCur && pjCur.id === id) { pjCur = null; save(); render(); } pjSay(T("تم حذف المشروع.", "Project deleted.")); await pjLoad(); });
  }

  // ---------------------------------------------------------------- events
  function changed(form) { save(); if (form) renderForm(); render(); }
  // a cell of the bill changed: the table is drawn after the focus has moved, back to the same cell
  function cellChanged() {
    save(); setTimeout(() => { const a = document.activeElement, k = a && a.dataset && a.dataset.dvl, id = k && a.dataset.id, typed = k && a.matches("input") && a.value !== a.defaultValue, v = k ? a.value : ""; render();
      const n = k && [...document.querySelectorAll("#dv-bq [data-dvl]")].find(x => x.dataset.dvl === k && x.dataset.id === id); if (!n) return; n.focus({ preventScroll: true }); if (typed) { n.value = ""; n.value = v; } }, 0);
  }
  function bind() {
    const root = $("dvp");
    root.addEventListener("change", e => {
      const t = e.target, d = t.dataset, nv = () => t.value === "" ? "" : Math.max(0, num(t.value));
      if (d.dvest) { E.est = +t.value; return changed(true); } if (d.dvlv) { E.lv = +t.value; return changed(); }
      if (d.dvsc) { E.X = E.X || {}; if (t.checked) delete E.X[d.dvsc]; else E.X[d.dvsc] = 1; return changed(true); }
      if (t.hasAttribute("data-dvtp")) { const f = document.activeElement; if (f && f !== t && f.blur) f.blur(); E.P = E.P || {}; E.P[E.type] = +t.value; if (E.V) delete E.V[E.type]; E.mo = ""; E.gv = ""; return changed(true); }
      if (d.dvf) { const f = cur().f.find(x => x.k === d.dvf); E.V = E.V || {}; const V = E.V[E.type] = E.V[E.type] || {}; if (t.value === "") delete V[d.dvf]; else V[d.dvf] = f && f.c ? t.value : nv(); return changed(); }
      if (d.dvk) { const k = d.dvk; if (k === "type") { if (!TYK[t.value]) return; E.type = t.value; ["mo", "gv", "tc", "to", "tf"].forEach(z => { E[z] = ""; }); return changed(true); } if (k === "pl") { const g = GOV.find(z => z[0] === t.value); if (!g) return; E.pl = g[0]; E.loc = govLoc(g, PX().locs); return changed(true); } E[k] = k === "loc" ? +t.value : nv(); return changed(); }
      if (d.dvo) { const v = t.type === "number" ? (t.value === "" ? "" : Math.min(365, Math.max(1, Math.round(+t.value) || 1))) : t.value.trim().slice(0, 200); if (d.dvo === "name") E.name = v; else if (v === "") delete docO()[d.dvo]; else docO()[d.dvo] = v; return changed(); }
      if (t.hasAttribute("data-dvbqp")) { if (t.value === "u") docO().bq = "u"; else delete docO().bq; return changed(); }
      if (d.dvl) { const l = last && last.lines.find(x => x.id === d.id); if (!l) return; const R = rec(), k = d.dvl;
        if (l.own != null) { const x = (R.xl || [])[l.own]; if (!x) return; x[k] = k === "q" || k === "p" ? nv() : t.value.slice(0, 160); return cellChanged(); }
        if (k === "q") { R.qo = R.qo || {}; const v = nv(); if (v === "" || Math.abs(v - l.q0) < 1e-6) delete R.qo[l.id]; else { const why = window.prompt(T("سبب تعديل الكمية", "Reason for the quantity change"), (R.qo[l.id] || {}).r || ""); R.qo[l.id] = { q: v, r: (why || "").slice(0, 160) }; } return cellChanged(); }
        R.rt = R.rt || {}; const x = R.rt[l.id] = R.rt[l.id] || {}; x[k] = k === "p" ? nv() : t.value.slice(0, 160); if ((x.p === "" || x.p == null) && !x.s && !x.d) delete R.rt[l.id]; return cellChanged(); }
    });
    root.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (b.hasAttribute("data-dv-back")) { close(); window.__hubShow && window.__hubShow(); return; } if (b.hasAttribute("data-dv-out")) { $("btn-logout").click(); return; }
      if (d.dtab) return tab(d.dtab); if (b.hasAttribute("data-dv-x")) return exportXlsx(); if (d.dout) return d.dout === "quote" ? printQuote() : d.dout === "boe" ? boeDoc(b) : exportXlsx();
      if (b.id === "dv-edit") { EDIT = !EDIT; return render(); } if (b.id === "dv-add") { const R = rec(); R.xl = Array.isArray(R.xl) ? R.xl : []; if (R.xl.length < 60) R.xl.push({ n: T("بند جديد", "New item"), g: "op", u: "", q: 1, p: "", s: "", d: "" }); return changed(); }
      if (d.dvload != null) { const c = (D().cmp || [])[+d.dvload]; if (!c || (dirty() && !confirm(T("فتح البرنامج يستبدل المدخلات الحالية، وفيها تعديلات غير محفوظة. هل تريد المتابعة؟", "Opening the programme replaces the current inputs, which have unsaved changes. Continue?")))) return;
        E = Object.assign(fresh(), JSON.parse(JSON.stringify(c.e))); pjCur = null; $("dv-prj-name").value = ""; $("dv-prj-note").value = ""; save(); renderForm(); return tab("calc"); }
      if (d.dvdel != null) { rec().xl.splice(+d.dvdel, 1); return changed(); }
      if (b.hasAttribute("data-dv-reset")) { if (!confirm(T("إعادة المثال الافتراضي؟ تمسح المدخلات والأسعار المدخلة لهذا البرنامج.", "Reset to the default example? This clears the inputs and rates entered for this programme."))) return; E = fresh(); pjCur = null; $("dv-prj-name").value = ""; $("dv-prj-note").value = ""; return changed(true); }
      if (b.id === "dv-prj-new") return pjSave(true); if (b.id === "dv-prj-upd") return pjSave(false); if (d.dpj) return pjAct(d.dpj, Number(d.id));
    });
  }
  const TABS = ["calc", "prj", "boq", "doc", "pub", "out"];
  function tab(t) {
    TAB = TABS.includes(t) ? t : "calc"; document.querySelectorAll("#dvp [data-dtab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.dtab === TAB))); TABS.forEach(k => { $("dv-p-" + k).hidden = k !== TAB; }); render(); $("dvp").scrollTop = 0;
    if (TAB === "prj") { if (!$("dv-prj-name").value) $("dv-prj-name").value = pjCur ? pjCur.name : (E.name || N(cur())).slice(0, 120); pjDraw(); pjLoad(); }
  }
  function open() {
    if (!H() || !$("dvp")) return false; if (!E) E = load(); if (!bound) { bind(); bound = true; }
    renderForm(); tab(TAB); $("dvp").hidden = false; document.body.classList.add("hub-open"); try { sessionStorage.setItem("hcp-sector", "dev"); } catch (e) {} window.scrollTo(0, 0); $("dvp").scrollTop = 0; return true;
  }
  function close() { const r = $("dvp"); if (r) r.hidden = true; document.body.classList.remove("hub-open"); try { sessionStorage.removeItem("hcp-sector"); } catch (e) {} }
  window.__devOpen = open; window.__devClose = close; window.__devState = () => ({ E, X: last });
})();
