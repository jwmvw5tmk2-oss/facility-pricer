/* HFCE equipment library: bill of quantities for furnishing and equipping health facilities.
   Prices: SAR, mid pricing level (CE/FDA, delivered, installed and commissioned, 2026 base year).
   Quantities: planning ratios after Saudi MOH design guidelines, FGI Guidelines and the
   international Health Facility Guidelines (iHFG), applied per department. */
(function () {
  const CATS = {
    me: { ar: "أجهزة طبية رئيسية", en: "Major medical equipment", grp: "e" },
    mm: { ar: "أجهزة طبية متوسطة وصغيرة", en: "Medium and minor medical equipment", grp: "e" },
    mf: { ar: "أثاث طبي", en: "Medical furniture", grp: "e" },
    gf: { ar: "أثاث عام", en: "General furniture", grp: "f" },
    it: { ar: "تقنية المعلومات والاتصالات", en: "IT and communications", grp: "f" }
  };
  // id: [Arabic name, English name, category, unit price, unit]. The unit price here is always 0: the base prices are
  // protected data loaded from the server after sign-in (data.eqlib) and set by the engine before any pricing
  const I = {
    // ---- beds and patient furniture
    bed_m: ["سرير مريض يدوي بحركتين مع مرتبة", "Manual two-crank hospital bed with mattress", "mf", 0],
    bed_e: ["سرير مريض كهربائي ثلاثي الحركة مع مرتبة", "Electric hospital bed, 3-function, with mattress", "mf", 0],
    bed_icu: ["سرير عناية مركزة كهربائي مع مرتبة هوائية", "ICU electric bed with air mattress", "mf", 0],
    bed_ped: ["سرير أطفال بحواجز جانبية", "Paediatric cot bed with side rails", "mf", 0],
    bed_psy: ["سرير نفسي مقاوم للعبث مع مرتبة", "Anti-ligature psychiatric bed with mattress", "mf", 0],
    bed_burn: ["سرير حروق بالهواء المتدفق", "Air-fluidised burns bed", "me", 0],
    bed_iso: ["سرير عزل كهربائي مع مرتبة", "Electric isolation bed with mattress", "mf", 0],
    bed_tfc: ["سرير أطفال للتغذية العلاجية", "Therapeutic feeding cot", "mf", 0],
    bassinet: ["سرير مولود (باسينيت)", "Newborn bassinet", "mf", 0],
    otable: ["طاولة طعام فوق السرير", "Overbed table", "mf", 0],
    bcab: ["خزانة جانبية للسرير", "Bedside cabinet", "mf", 0],
    recl: ["كرسي مريض متعدد الأوضاع", "Patient recliner chair", "mf", 0],
    ivp: ["حامل محاليل متنقل", "IV pole, mobile", "mf", 0],
    vchair: ["كرسي مرافق", "Visitor chair", "gf", 0],
    // ---- monitoring and life support
    mon_icu: ["جهاز مراقبة مريض متعدد القياسات للعناية المركزة", "ICU multi-parameter patient monitor", "me", 0],
    mon_vs: ["جهاز قياس العلامات الحيوية", "Vital signs monitor", "mm", 0],
    mon_mid: ["جهاز مراقبة مريض متوسط", "Patient monitor, mid-acuity", "mm", 0],
    mon_neo: ["جهاز مراقبة حديثي الولادة", "Neonatal patient monitor", "mm", 0],
    mon_tr: ["جهاز مراقبة نقل المرضى", "Transport monitor", "mm", 0],
    cms: ["محطة مراقبة مركزية", "Central monitoring station", "me", 0],
    vent_icu: ["جهاز تنفس صناعي للعناية المركزة", "ICU ventilator", "me", 0],
    vent_tr: ["جهاز تنفس صناعي للنقل", "Transport ventilator", "me", 0],
    vent_neo: ["جهاز تنفس صناعي لحديثي الولادة", "Neonatal ventilator", "me", 0],
    niv: ["جهاز تنفس غير باضع (BiPAP)", "Non-invasive ventilator (BiPAP)", "mm", 0],
    hfnc: ["جهاز أكسجين عالي التدفق", "High-flow nasal oxygen system", "mm", 0],
    cpap_neo: ["جهاز CPAP لحديثي الولادة", "Neonatal CPAP", "mm", 0],
    inf: ["مضخة محاليل", "Infusion pump", "mm", 0],
    syr: ["مضخة حقن", "Syringe pump", "mm", 0],
    defib: ["جهاز صدمات كهربائية مع شاشة مراقبة", "Defibrillator-monitor", "mm", 0],
    aed: ["جهاز صدمات آلي (AED)", "Automated external defibrillator", "mm", 0],
    ecg: ["جهاز تخطيط قلب 12 قناة", "ECG, 12-lead", "mm", 0],
    pend_icu: ["وحدة إمداد سقفية للعناية المركزة", "ICU ceiling supply pendant", "me", 0],
    gas_set: ["طقم منفذ أكسجين وشفط (منظم وقارورة)", "Oxygen flowmeter and suction regulator set", "mm", 0],
    suc_p: ["جهاز شفط متنقل", "Portable suction unit", "mm", 0],
    abg: ["جهاز تحليل غازات الدم", "Blood gas analyser", "me", 0],
    vlaryn: ["منظار حنجرة بالفيديو", "Video laryngoscope", "mm", 0],
    bladder: ["جهاز مسح المثانة", "Bladder scanner", "mm", 0],
    pulseox: ["جهاز قياس الأكسجين المحمول", "Handheld pulse oximeter", "mm", 0],
    gluco: ["جهاز قياس السكر", "Glucometer", "mm", 0],
    neb: ["جهاز بخار (نيبولايزر)", "Nebuliser", "mm", 0],
    bpm: ["جهاز ضغط دم حائطي", "Wall-mounted sphygmomanometer", "mm", 0],
    diag: ["طقم فحص تشخيصي حائطي (منظار أذن وعين)", "Wall diagnostic set (oto/ophthalmoscope)", "mm", 0],
    exlight: ["كشاف فحص متنقل", "Examination light, mobile", "mm", 0],
    scale: ["ميزان مريض رقمي مع مقياس طول", "Digital patient scale with height rod", "mm", 0],
    scale_inf: ["ميزان أطفال رقمي", "Digital infant scale", "mm", 0],
    warmer_pt: ["جهاز تدفئة المريض", "Patient warming system", "mm", 0],
    blwarm: ["جهاز تدفئة الدم والمحاليل", "Blood and fluid warmer", "mm", 0],
    lift: ["رافعة مرضى", "Patient lift", "mm", 0],
    vein: ["جهاز كشف الأوردة", "Vein viewer", "mm", 0],
    dopp: ["جهاز دوبلر محمول", "Handheld Doppler", "mm", 0],
    // ---- trolleys and transport
    crash: ["عربة إنعاش مجهزة", "Crash cart, equipped", "mf", 0],
    medtrol: ["عربة أدوية", "Medication trolley", "mf", 0],
    dress: ["عربة غيارات وعلاج", "Dressing and treatment trolley", "mf", 0],
    linen: ["عربة بياضات", "Linen trolley", "mf", 0],
    instr: ["طاولة أدوات جراحية", "Instrument table", "mf", 0],
    mayo: ["طاولة مايو", "Mayo table", "mf", 0],
    wchair: ["كرسي متحرك", "Wheelchair", "mf", 0],
    str_tr: ["نقالة نقل مرضى هيدروليكية", "Hydraulic transfer stretcher", "mf", 0],
    str_er: ["نقالة طوارئ متعددة الأوضاع", "Emergency multi-position stretcher", "mf", 0],
    couch: ["سرير فحص", "Examination couch", "mf", 0],
    couch_gyn: ["سرير فحص نسائي", "Gynaecological examination couch", "mf", 0],
    screen: ["ستارة فاصلة متنقلة", "Mobile privacy screen", "mf", 0],
    stool: ["كرسي فحص للطبيب", "Doctor examination stool", "mf", 0],
    medfr: ["ثلاجة أدوية طبية", "Medical refrigerator", "mm", 0],
    narc: ["خزانة أدوية مخدرة", "Controlled-drug cabinet", "mf", 0],
    // ---- emergency
    resus: ["وحدة إنعاش متكاملة (سقفية)", "Resuscitation bay pendant system", "me", 0],
    splint: ["طقم جبائر ونقل إصابات", "Trauma splint and immobilisation set", "mm", 0],
    suture: ["طقم خياطة وإجراءات صغرى", "Minor procedures and suture set", "mm", 0],
    pocus: ["جهاز موجات صوتية محمول", "Point-of-care ultrasound", "me", 0],
    // ---- surgery
    anes: ["جهاز تخدير متكامل", "Anaesthesia workstation", "me", 0],
    ortab: ["طاولة عمليات كهروهيدروليكية", "Electro-hydraulic operating table", "me", 0],
    orlight: ["كشاف عمليات LED مزدوج مع كاميرا", "Double LED surgical light with camera", "me", 0],
    pend_or: ["وحدات إمداد سقفية للتخدير والجراحة", "Anaesthesia and surgical ceiling pendants", "me", 0],
    esu: ["جهاز كي كهربائي جراحي", "Electrosurgical unit", "me", 0],
    mon_or: ["جهاز مراقبة للتخدير", "Anaesthesia patient monitor", "me", 0],
    lapa: ["برج مناظير جراحية متكامل 4K", "Laparoscopy tower, 4K", "me", 0],
    instset_b: ["أطقم أدوات جراحية أساسية (فتح بطن وقيصرية وجراحة صغرى، 8 أطقم)", "Basic surgical instrument sets (laparotomy, caesarean, minor surgery, 8 sets)", "mm", 0],
    instset: ["أطقم أدوات جراحية عامة وتخصصية", "General and specialty surgical instrument sets", "mm", 0],
    tourn: ["جهاز رباط ضاغط (تورنيكيه)", "Pneumatic tourniquet", "mm", 0],
    carm: ["جهاز أشعة سي آرم", "Mobile C-arm", "me", 0],
    warmcab: ["خزانة تدفئة محاليل وبطانيات", "Fluid and blanket warming cabinet", "mm", 0],
    micro_or: ["مجهر جراحي", "Surgical microscope", "me", 0],
    hlm: ["جهاز القلب والرئة الصناعي", "Heart-lung machine", "me", 0],
    iabp: ["جهاز البالون الأبهري", "Intra-aortic balloon pump", "me", 0],
    cellsav: ["جهاز استرجاع الدم", "Cell saver", "me", 0],
    str_pacu: ["نقالة إفاقة متعددة الأوضاع", "Recovery stretcher", "mf", 0],
    // ---- maternity and neonatal
    delbed: ["سرير ولادة كهربائي", "Electric delivery bed", "me", 0],
    ctg: ["جهاز مراقبة الجنين (CTG)", "Fetal monitor (CTG)", "mm", 0],
    iwarm: ["جهاز تدفئة الرضيع (المهد الدافئ)", "Infant radiant warmer", "mm", 0],
    resusc: ["وحدة إنعاش حديثي الولادة", "Neonatal resuscitation unit", "me", 0],
    vac: ["جهاز شفط الولادة", "Vacuum extractor", "mm", 0],
    delset: ["طقم أدوات ولادة", "Delivery instrument set", "mm", 0],
    incu: ["حاضنة أطفال", "Infant incubator", "me", 0],
    incu_tr: ["حاضنة نقل مع جهاز تنفس", "Transport incubator with ventilator", "me", 0],
    photo: ["جهاز علاج ضوئي للصفراء", "Phototherapy unit", "mm", 0],
    bili: ["جهاز قياس الصفراء عبر الجلد", "Transcutaneous bilirubinometer", "mm", 0],
    breastp: ["جهاز شفط حليب الأم", "Breast pump, hospital grade", "mm", 0],
    // ---- imaging
    xr_dr: ["جهاز أشعة سينية رقمي ثابت (DR)", "Digital radiography room (DR)", "me", 0],
    xr_mob: ["جهاز أشعة متنقل رقمي", "Mobile digital X-ray", "me", 0],
    us_gen: ["جهاز موجات صوتية عام متقدم", "General ultrasound, high-end", "me", 0],
    us_mid: ["جهاز موجات صوتية متوسط", "Ultrasound, mid-range", "me", 0],
    echo: ["جهاز إيكو القلب", "Echocardiography system", "me", 0],
    ct: ["جهاز أشعة مقطعية 64 إلى 128 شريحة", "CT scanner, 64-128 slice", "me", 0],
    mri: ["جهاز رنين مغناطيسي 1.5 تسلا", "MRI 1.5T", "me", 0],
    mammo: ["جهاز ماموجرام رقمي مع توموسنثيسيس", "Digital mammography with tomosynthesis", "me", 0],
    fluoro: ["جهاز أشعة تلفزيونية (فلوروسكوبي)", "Fluoroscopy system", "me", 0],
    dexa: ["جهاز قياس كثافة العظام", "Bone densitometer (DEXA)", "me", 0],
    opg: ["جهاز أشعة بانورامية للأسنان", "Dental panoramic X-ray (OPG)", "me", 0],
    pacs: ["نظام أرشفة الصور الطبية (PACS)", "PACS", "it", 0],
    cr_print: ["طابعة أفلام أشعة جافة", "Dry film printer", "mm", 0],
    leadap: ["مرايل رصاص وواقيات إشعاع", "Lead aprons and radiation shields", "mm", 0],
    // ---- cardiology
    cath: ["جهاز قسطرة قلبية أحادي المستوى", "Single-plane cardiac cath lab", "me", 0],
    stress: ["جهاز اختبار الجهد", "Exercise stress test system", "me", 0],
    holter: ["جهاز هولتر لتخطيط القلب", "Holter ECG recorder", "mm", 0],
    abpm: ["جهاز ضغط 24 ساعة", "Ambulatory BP monitor", "mm", 0],
    // ---- endoscopy
    endo: ["برج مناظير الجهاز الهضمي مع المناظير", "GI endoscopy tower with scopes", "me", 0],
    bronch: ["منظار قصبات مرن", "Flexible bronchoscope system", "me", 0],
    aer: ["جهاز غسيل وتعقيم المناظير", "Endoscope reprocessor (AER)", "me", 0],
    scopecab: ["خزانة تجفيف وحفظ المناظير", "Endoscope drying cabinet", "mm", 0],
    // ---- dialysis
    hd: ["جهاز غسيل كلوي", "Haemodialysis machine", "me", 0],
    hdchair: ["كرسي غسيل كلوي كهربائي", "Electric dialysis chair", "mf", 0],
    ro: ["محطة معالجة مياه الغسيل (RO) مع التوزيع", "Dialysis RO water plant with loop", "me", 0],
    // ---- laboratory and blood bank
    chem: ["جهاز كيمياء حيوية آلي", "Automated clinical chemistry analyser", "me", 0],
    immuno: ["جهاز مناعة وهرمونات آلي", "Automated immunoassay analyser", "me", 0],
    hema: ["جهاز تحليل دم شامل خماسي", "5-part haematology analyser", "me", 0],
    coag: ["جهاز تخثر الدم", "Coagulation analyser", "mm", 0],
    elec: ["جهاز أملاح الدم", "Electrolyte analyser", "mm", 0],
    urin: ["جهاز تحليل البول", "Urine analyser", "mm", 0],
    hba1c: ["جهاز السكر التراكمي", "HbA1c analyser", "mm", 0],
    esr: ["جهاز سرعة الترسيب", "ESR analyser", "mm", 0],
    bact: ["جهاز زراعة الدم", "Blood culture system", "me", 0],
    idast: ["جهاز تعريف البكتيريا والحساسية", "Microbial ID/AST system", "me", 0],
    pcr: ["جهاز PCR آلي", "Real-time PCR system", "me", 0],
    bsc: ["كابينة سلامة حيوية فئة II", "Biosafety cabinet class II", "mm", 0],
    cent: ["جهاز طرد مركزي", "Centrifuge", "mm", 0],
    micro: ["مجهر ثنائي العدسة", "Binocular microscope", "mm", 0],
    labfr: ["ثلاجة مختبر", "Laboratory refrigerator", "mm", 0],
    frz20: ["فريزر −20", "Freezer, −20 °C", "mm", 0],
    frz80: ["فريزر −80", "Ultra-low freezer, −80 °C", "mm", 0],
    labinc: ["حاضنة مختبر", "Laboratory incubator", "mm", 0],
    labac: ["معقم مختبر", "Laboratory autoclave", "mm", 0],
    wbath: ["حمام مائي", "Water bath", "mm", 0],
    bbfr: ["ثلاجة بنك الدم", "Blood bank refrigerator", "mm", 0],
    plfr: ["فريزر البلازما", "Plasma freezer", "mm", 0],
    plag: ["حاضنة وهزاز الصفائح", "Platelet incubator and agitator", "mm", 0],
    bbcent: ["جهاز طرد مركزي لأكياس الدم", "Blood bag centrifuge", "me", 0],
    xmatch: ["نظام توافق الدم (جل)", "Gel card crossmatch system", "mm", 0],
    donor: ["كرسي متبرع بالدم مع خلاط", "Blood donor chair with mixer", "mf", 0],
    apher: ["جهاز فصل مكونات الدم", "Apheresis machine", "me", 0],
    labbench: ["طاولات ورفوف المختبر", "Laboratory benches and shelving", "gf", 0],
    // ---- sterile services
    ster_m: ["معقم بخاري أفقي متوسط (نحو 300 لتر)", "Horizontal steam steriliser, about 300 L", "mm", 0],
    ster_l: ["معقم بخاري كبير", "Large steam steriliser", "me", 0],
    ster_lt: ["معقم بلازما بدرجة حرارة منخفضة", "Low-temperature plasma steriliser", "me", 0],
    wd: ["جهاز غسيل وتطهير الأدوات", "Washer-disinfector", "me", 0],
    usc: ["جهاز تنظيف بالموجات فوق الصوتية", "Ultrasonic cleaner", "mm", 0],
    dryc: ["خزانة تجفيف", "Drying cabinet", "mm", 0],
    seal: ["جهاز لحام أكياس التعقيم", "Pouch sealer", "mm", 0],
    ster_s: ["معقم طاولة فئة B", "Benchtop steriliser, class B", "mm", 0],
    cssdrack: ["رفوف وعربات التعقيم", "CSSD racks and transport carts", "mf", 0],
    // ---- pharmacy
    pharshelf: ["رفوف وأدراج الصيدلية", "Pharmacy shelving and drawers", "gf", 0],
    isol: ["كابينة تحضير الأدوية الكيميائية", "Cytotoxic compounding isolator", "me", 0],
    lamin: ["كابينة تدفق هوائي للتحضير المعقم", "Laminar airflow cabinet", "mm", 0],
    // ---- rehabilitation
    pcouch: ["سرير علاج طبيعي كهربائي", "Electric treatment couch", "mf", 0],
    etx: ["جهاز علاج كهربائي متعدد", "Electrotherapy combination unit", "mm", 0],
    ustx: ["جهاز علاج بالموجات فوق الصوتية", "Therapeutic ultrasound", "mm", 0],
    swd: ["جهاز موجات قصيرة", "Shortwave diathermy", "mm", 0],
    tread: ["سير مشي علاجي", "Rehabilitation treadmill", "mm", 0],
    bike: ["دراجة تمارين علاجية", "Exercise bike", "mm", 0],
    pbars: ["متوازي المشي", "Parallel bars", "mf", 0],
    hotpack: ["جهاز كمادات ساخنة", "Hydrocollator", "mm", 0],
    traction: ["جهاز شد الفقرات", "Traction unit", "mm", 0],
    cpm: ["جهاز تحريك المفاصل المستمر", "CPM machine", "mm", 0],
    otset: ["تجهيزات العلاج الوظيفي", "Occupational therapy equipment set", "mm", 0],
    gym: ["تجهيزات صالة التأهيل (سلالم وأثقال ومرايا)", "Rehab gym equipment set", "mm", 0],
    hydro: ["حوض علاج مائي", "Hydrotherapy tank", "me", 0],
    // ---- dental
    dunit: ["وحدة أسنان متكاملة", "Dental unit, complete", "me", 0],
    dxr: ["جهاز أشعة أسنان صغير", "Intraoral dental X-ray", "mm", 0],
    dset: ["أطقم أدوات وقبضات الأسنان", "Dental instruments and handpieces", "mm", 0],
    // ---- eye
    slit: ["جهاز المصباح الشقي", "Slit lamp", "mm", 0],
    phaco: ["جهاز فاكو لإزالة الماء الأبيض", "Phacoemulsification system", "me", 0],
    oct: ["جهاز تصوير الشبكية المقطعي (OCT)", "Optical coherence tomography", "me", 0],
    fundus: ["كاميرا قاع العين", "Fundus camera", "me", 0],
    autoref: ["جهاز قياس النظر الآلي", "Autorefractometer", "mm", 0],
    laser_eye: ["جهاز ليزر العيون", "Ophthalmic laser", "me", 0],
    eyechart: ["وحدة فحص النظر (لوحة وكرسي)", "Refraction unit with chart and chair", "mm", 0],
    // ---- oncology and radiotherapy
    chemochair: ["كرسي علاج كيميائي كهربائي", "Electric chemotherapy chair", "mf", 0],
    linac: ["معجل خطي للعلاج الإشعاعي", "Linear accelerator", "me", 0],
    ctsim: ["جهاز محاكاة مقطعية للعلاج الإشعاعي", "CT simulator", "me", 0],
    tps: ["نظام تخطيط العلاج الإشعاعي", "Treatment planning system", "it", 0],
    brachy: ["جهاز العلاج الإشعاعي الداخلي", "HDR brachytherapy", "me", 0],
    dosim: ["أجهزة قياس الجرعات الإشعاعية", "Dosimetry and QA equipment", "me", 0],
    // ---- psychiatry
    ect: ["جهاز العلاج بالجلسات الكهربائية", "ECT unit", "me", 0],
    psyfur: ["أثاث غرف مقاوم للعبث (لكل سرير)", "Anti-ligature room furniture (per bed)", "mf", 0],
    // ---- isolation and nutrition
    hepa: ["وحدة تنقية هواء متنقلة HEPA", "Mobile HEPA air purifier", "mm", 0],
    o2conc: ["مكثف أكسجين", "Oxygen concentrator", "mm", 0],
    muac: ["طقم قياسات التغذية (أشرطة وموازين)", "Anthropometry kit", "mm", 0],
    tfcset: ["تجهيزات تحضير الحليب العلاجي", "Therapeutic milk preparation set", "mm", 0],
    // ---- burns
    burn_dress: ["تجهيزات غرفة الغيارات للحروق", "Burns dressing room equipment", "me", 0],
    dermatome: ["جهاز أخذ الطعوم الجلدية", "Dermatome and mesher", "mm", 0],
    // ---- IVF
    icsi: ["محطة الحقن المجهري (ICSI)", "ICSI micromanipulation workstation", "me", 0],
    ivfinc: ["حاضنة أجنة", "Embryo incubator", "me", 0],
    cryo: ["خزانات حفظ بالتبريد العميق", "Cryostorage dewars", "mm", 0],
    ivfhood: ["كابينة عمل لمختبر الأجنة", "IVF workstation hood", "me", 0],
    // ---- diabetes
    retcam: ["كاميرا فحص الشبكية لمرضى السكري", "Non-mydriatic retinal camera", "me", 0],
    footcare: ["تجهيزات العناية بالقدم السكرية", "Diabetic foot care set", "mm", 0],
    // ---- mortuary
    morg: ["ثلاجة موتى (لكل جثة)", "Mortuary refrigerator, per body", "me", 0],
    atable: ["طاولة تشريح", "Autopsy table", "me", 0],
    btrol: ["عربة نقل جثث", "Body trolley", "mf", 0],
    // ---- support services
    kitchen: ["تجهيزات المطبخ (طبخ وتبريد وغسيل) لكل سرير", "Kitchen equipment, per bed", "mm", 0],
    foodtrol: ["عربة توزيع وجبات ساخنة وباردة", "Heated/cooled meal trolley", "mf", 0],
    laundry: ["تجهيزات المغسلة (غسالات ونشافات وكوي) لكل سرير", "Laundry equipment, per bed", "mm", 0],
    biomed: ["تجهيزات ورشة الهندسة الطبية", "Biomedical workshop equipment", "mm", 0],
    waste: ["عربات وحاويات النفايات الطبية", "Medical waste carts and bins", "mf", 0],
    hk: ["عربات وأدوات النظافة", "Housekeeping carts and equipment", "mf", 0],
    amb: ["سيارة إسعاف مجهزة بالكامل", "Ambulance, fully equipped", "me", 0],
    mobveh: ["مركبة عيادة متنقلة مع التحويل", "Mobile clinic vehicle with conversion", "me", 0],
    // ---- equipped ambulance (the programme's ambulance supply model): vehicle, patient equipment, fittings and delivery
    amb_veh: ["سيارة إسعاف طوارئ دفع رباعي (4×4) جديدة شاملة التحويل الطبي ومقصورة المريض والخزائن ومقاعد المسعفين ونظام الأكسجين الثابت والتكييف والكهرباء والإنارة والاتصال والسلامة", "Four-wheel-drive emergency ambulance, new, with medical conversion, patient compartment, cabinets, attendant seats, fixed oxygen system, air conditioning, electrics, lighting, communication and safety", "me", 0],
    amb_str: ["النقالة الرئيسية متعددة الارتفاعات مع قاعدة التثبيت", "Main multi-level ambulance stretcher with fastening system", "mf", 0],
    amb_scoop: ["النقالة القابلة للفصل", "Scoop stretcher", "mf", 0],
    amb_spine: ["لوح تثبيت العمود الفقري مع مثبت الرأس والأحزمة", "Spine board with head immobiliser and straps", "mf", 0],
    amb_chair: ["كرسي نقل المرضى للسلالم", "Stair and carry chair", "mf", 0],
    amb_vac: ["مرتبة التثبيت بالتفريغ مع المضخة", "Vacuum mattress with pump", "mm", 0],
    amb_ked: ["جهاز إخراج المصابين (صدرية تثبيت)", "Extrication immobilisation vest", "mm", 0],
    amb_coll: ["طقم أطواق الرقبة (بالغين وأطفال)", "Cervical collar set (adult and paediatric)", "mm", 0],
    amb_spl: ["طقم الجبائر مع جبيرة الشد", "Splint set with traction splint", "mm", 0],
    amb_o2f: ["نظام الأكسجين الثابت (أسطوانتان مع المنظمات والمخارج)، مشمول في سعر تحويل السيارة", "Fixed oxygen system (two cylinders with regulators and outlets), included in the vehicle conversion price", "mm", 0],
    amb_o2p: ["أسطوانة الأكسجين المحمولة مع المنظم والحقيبة", "Portable oxygen cylinder with regulator and bag", "mm", 0],
    amb_mask: ["أقنعة الأكسجين وأنابيب الأنف", "Oxygen masks and nasal cannulas", "mm", 0],
    amb_bvm: ["جهاز التنفس اليدوي (بالغين وأطفال ورضع)", "Bag-valve-mask resuscitator set (adult, child, infant)", "mm", 0],
    amb_vent: ["جهاز التنفس الاصطناعي المحمول للنقل", "Transport ventilator", "me", 0],
    amb_airw: ["طقم أدوات فتح مجرى الهواء", "Airway adjunct set", "mm", 0],
    amb_sucf: ["جهاز الشفط الثابت", "Fixed suction unit", "mm", 0],
    amb_sucp: ["جهاز الشفط المحمول مع شفاط يدوي احتياطي", "Portable suction unit with manual backup", "mm", 0],
    amb_aed: ["جهاز إزالة الرجفان الخارجي الآلي (AED)", "Automated external defibrillator (AED)", "mm", 0],
    amb_mon: ["جهاز مراقبة العلامات الحيوية المحمول", "Portable vital signs monitor", "mm", 0],
    amb_bp: ["جهاز ضغط يدوي وسماعة طبية", "Manual sphygmomanometer and stethoscope", "mm", 0],
    amb_spo2: ["جهاز قياس الأكسجين", "Fingertip pulse oximeter", "mm", 0],
    amb_glu: ["جهاز قياس السكر", "Blood glucose meter", "mm", 0],
    amb_thr: ["ميزان حرارة رقمي بالأشعة تحت الحمراء", "Infrared thermometer", "mm", 0],
    amb_bag: ["الحقيبة الإسعافية الرئيسية", "Main trauma and first-response bag", "mm", 0],
    amb_burn: ["مستلزمات علاج الحروق", "Burn care kit", "mm", 0],
    amb_deliv: ["حقيبة الولادة الطارئة", "Emergency delivery kit", "mm", 0],
    amb_blk: ["البطانيات والأغطية", "Blankets and patient covers", "mm", 0],
    amb_ppe: ["طقم الوقاية الشخصية للمسعفين", "Personal protective equipment set", "mm", 0],
    amb_dis: ["طقم التعقيم والنفايات", "Disinfection and waste management set", "mm", 0],
    amb_cab: ["الخزائن الطبية، مشمولة في سعر تحويل السيارة", "Medical cabinets and storage, included in the vehicle conversion price", "mf", 0],
    amb_seat: ["مقاعد المسعفين، مشمولة في سعر تحويل السيارة", "Attendant seats, included in the vehicle conversion price", "mf", 0],
    amb_iv: ["حامل المحاليل وحوامل تثبيت الأجهزة، مشمولة في سعر تحويل السيارة", "IV holder and equipment mounts, included in the vehicle conversion price", "mf", 0],
    amb_del: ["النقل والتأمين والتخليص والتسليم في المحافظة وتركيب الهوية", "Transport, insurance, clearance, delivery in the governorate and livery", "mm", 0],
    vacfr: ["ثلاجة لقاحات معتمدة من منظمة الصحة العالمية مع صناديق تبريد", "WHO-PQS vaccine refrigerator with cold boxes", "mm", 0],
    delbed_m: ["سرير ولادة يدوي", "Manual delivery bed", "mf", 0],
    ambu: ["طقم إنعاش يدوي (كبار وأطفال وحديثي ولادة)", "Manual resuscitator set (adult, paediatric, neonatal)", "mm", 0],
    hema_s: ["جهاز تحليل دم ثلاثي", "3-part haematology analyser", "mm", 0],
    chem_s: ["جهاز كيمياء نصف آلي", "Semi-automated chemistry analyser", "mm", 0],
    rdt: ["قارئ الفحوص السريعة وأجهزة الفحص في نقطة الرعاية", "Rapid test reader and point-of-care testing set", "mm", 0],
    phcshelf: ["رفوف صيدلية ومستودع صغيرة", "Small pharmacy and store shelving", "gf", 0],
    // ---- general furniture
    desk: ["مكتب موظف مع كرسي", "Staff desk with chair", "gf", 0],
    mdesk: ["مكتب مدير مع كرسي وطاولة اجتماعات صغيرة", "Manager desk set", "gf", 0],
    meet: ["طاولة اجتماعات مع كراسي (10 أشخاص)", "Meeting table with chairs (10)", "gf", 0],
    wait3: ["كراسي انتظار ثلاثية", "Waiting chairs, 3-seat beam", "gf", 0],
    cabf: ["خزانة ملفات", "Filing cabinet", "gf", 0],
    locker: ["خزائن موظفين (4 أبواب)", "Staff lockers (4-door)", "gf", 0],
    nstat: ["كاونتر محطة التمريض مع الكراسي", "Nurse station counter with chairs", "gf", 0],
    recep: ["كاونتر استقبال مع الكراسي", "Reception counter with chairs", "gf", 0],
    dine: ["طاولة طعام مع 4 كراسي", "Dining table with 4 chairs", "gf", 0],
    oncall: ["أثاث غرفة مناوبة (سرير وخزانة ومكتب)", "On-call room furniture set", "gf", 0],
    shelf: ["رفوف تخزين معدنية", "Steel storage shelving", "gf", 0],
    classr: ["أثاث قاعة تدريب (لكل مقعد)", "Training room furniture, per seat", "gf", 0],
    // ---- IT and communications
    pc: ["حاسب مكتبي مع شاشة", "Desktop computer with monitor", "it", 0],
    lapt: ["حاسب محمول", "Laptop", "it", 0],
    prn: ["طابعة شبكية متعددة الوظائف", "Network multifunction printer", "it", 0],
    lbl: ["طابعة ملصقات وأساور", "Label and wristband printer", "it", 0],
    ncall: ["نظام نداء التمريض (لكل سرير)", "Nurse call system, per bed", "it", 0],
    tv: ["تلفاز غرفة المريض", "Patient room TV", "it", 0],
    his: ["نظام معلومات المستشفى (HIS) لكل سرير", "Hospital information system, per bed", "it", 0],
    his_base: ["نظام معلومات المستشفى: الترخيص الأساسي والتشغيل", "HIS core licence and implementation", "it", 0],
    net: ["الأجهزة النشطة للشبكة (سويتشات ونقاط لاسلكية) لكل سرير", "Active network equipment, per bed", "it", 0],
    srv: ["غرفة الخوادم (خوادم وتخزين وطاقة احتياطية)", "Server room (servers, storage, UPS)", "it", 0],
    queue: ["نظام إدارة الطوابير", "Queue management system", "it", 0],
    ipph: ["هاتف شبكي", "IP phone", "it", 0],
    projtr: ["شاشة عرض تفاعلية لقاعة التدريب", "Interactive display for training room", "it", 0]
  };
  // department: [Arabic, English, driver, [[item, per driver unit, fixed, minimum, other driver]]]
  const D = {
    er: ["الطوارئ", "Emergency", "er", [
      ["str_er", 1], ["mon_mid", 0.6], ["gas_set", 1], ["ivp", 1], ["inf", 0.5], ["syr", 0.25],
      ["resus", 0, 0, 0, "resus"], ["mon_icu", 0, 0, 0, "resus"], ["vent_icu", 0, 0, 0, "resus"], ["defib", 0.1, 1], ["crash", 0.1, 1], ["ecg", 0.08, 1],
      ["vent_tr", 0, 1], ["mon_tr", 0, 1], ["pocus", 0, 1], ["suc_p", 0.1, 1], ["splint", 0, 1], ["suture", 0.1, 1], ["vlaryn", 0, 1],
      ["blwarm", 0, 1], ["warmer_pt", 0, 1], ["exlight", 0.2, 1], ["dress", 0.2, 1], ["medtrol", 0, 1], ["wchair", 0.25, 2], ["str_tr", 0.15, 2],
      ["scale", 0, 1], ["medfr", 0, 1], ["narc", 0, 1], ["nstat", 0, 1], ["recep", 0, 1], ["wait3", 0.5, 4], ["pc", 0.3, 4], ["prn", 0, 2], ["lbl", 0, 1], ["ncall", 1]
    ]],
    opd: ["العيادات الخارجية", "Outpatient clinics", "opd", [
      ["couch", 1], ["stool", 1], ["desk", 1], ["vchair", 2], ["diag", 1], ["bpm", 1], ["exlight", 0.5], ["screen", 1], ["pc", 1], ["ipph", 1],
      ["couch_gyn", 0.08, 1], ["us_mid", 0.06, 1], ["ecg", 0.05, 1], ["scale", 0.15, 1], ["scale_inf", 0.08, 1], ["dress", 0.1, 1], ["aed", 0, 1], ["crash", 0, 1],
      ["recep", 0.04, 1], ["wait3", 1.5, 4], ["queue", 0, 1], ["prn", 0.15, 1]
    ]],
    ward: ["أجنحة التنويم", "Inpatient wards", "ward", [
      ["bed_e", 1], ["otable", 1], ["bcab", 1], ["recl", 0.5], ["vchair", 1], ["ivp", 1], ["gas_set", 1], ["mon_vs", 0.15], ["inf", 0.3], ["syr", 0.1],
      ["ncall", 1], ["tv", 0.6], ["bed_iso", 0.05],
      ["crash", 1, 0, 0, "nu"], ["defib", 1, 0, 0, "nu"], ["ecg", 1, 0, 0, "nu"], ["suc_p", 1, 0, 0, "nu"], ["medtrol", 1, 0, 0, "nu"], ["dress", 2, 0, 0, "nu"],
      ["linen", 2, 0, 0, "nu"], ["wchair", 3, 0, 0, "nu"], ["str_tr", 1, 0, 0, "nu"], ["scale", 1, 0, 0, "nu"], ["lift", 0.5, 0, 0, "nu"], ["bladder", 0.5, 0, 0, "nu"],
      ["pulseox", 2, 0, 0, "nu"], ["gluco", 3, 0, 0, "nu"], ["neb", 2, 0, 0, "nu"], ["exlight", 1, 0, 0, "nu"], ["vein", 0.5, 0, 0, "nu"], ["medfr", 1, 0, 0, "nu"], ["narc", 1, 0, 0, "nu"],
      ["nstat", 1, 0, 0, "nu"], ["pc", 5, 0, 0, "nu"], ["prn", 1, 0, 0, "nu"], ["lbl", 1, 0, 0, "nu"], ["ipph", 3, 0, 0, "nu"], ["oncall", 1, 0, 0, "nu"], ["locker", 3, 0, 0, "nu"], ["dine", 1, 0, 0, "nu"]
    ]],
    psy: ["أجنحة الطب النفسي", "Psychiatric wards", "psy", [
      ["bed_psy", 1], ["psyfur", 1], ["ncall", 0.3], ["mon_vs", 0.05],
      ["crash", 1, 0, 0, "nu"], ["defib", 1, 0, 0, "nu"], ["ecg", 1, 0, 0, "nu"], ["suc_p", 1, 0, 0, "nu"], ["medtrol", 1, 0, 0, "nu"], ["dress", 1, 0, 0, "nu"],
      ["linen", 2, 0, 0, "nu"], ["wchair", 1, 0, 0, "nu"], ["scale", 1, 0, 0, "nu"], ["medfr", 1, 0, 0, "nu"], ["narc", 1, 0, 0, "nu"],
      ["nstat", 1, 0, 0, "nu"], ["pc", 4, 0, 0, "nu"], ["prn", 1, 0, 0, "nu"], ["ipph", 3, 0, 0, "nu"], ["dine", 4, 0, 0, "nu"], ["wait3", 4, 0, 0, "nu"], ["tv", 2, 0, 0, "nu"],
      ["ect", 0, 1], ["str_tr", 0, 1]
    ]],
    icu: ["العناية المركزة", "Intensive care", "icu", [
      ["bed_icu", 1], ["mon_icu", 1], ["vent_icu", 1], ["pend_icu", 1], ["inf", 3], ["syr", 4], ["bcab", 1], ["otable", 1], ["recl", 0.5], ["warmer_pt", 0.1], ["hfnc", 0.25], ["niv", 0.2],
      ["ncall", 1], ["gas_set", 1],
      ["cms", 1, 0, 0, "icuU"], ["defib", 1, 0, 0, "icuU"], ["crash", 1, 0, 0, "icuU"], ["ecg", 1, 0, 0, "icuU"], ["pocus", 1, 0, 0, "icuU"], ["abg", 1, 0, 0, "icuU"],
      ["vent_tr", 1, 0, 0, "icuU"], ["mon_tr", 1, 0, 0, "icuU"], ["vlaryn", 1, 0, 0, "icuU"], ["lift", 1, 0, 0, "icuU"], ["suc_p", 1, 0, 0, "icuU"], ["blwarm", 1, 0, 0, "icuU"],
      ["medtrol", 1, 0, 0, "icuU"], ["dress", 2, 0, 0, "icuU"], ["medfr", 1, 0, 0, "icuU"], ["narc", 1, 0, 0, "icuU"], ["nstat", 1, 0, 0, "icuU"], ["pc", 4, 0, 0, "icuU"],
      ["prn", 1, 0, 0, "icuU"], ["ipph", 3, 0, 0, "icuU"], ["oncall", 1, 0, 0, "icuU"], ["locker", 2, 0, 0, "icuU"]
    ]],
    nicu: ["العناية المركزة لحديثي الولادة", "Neonatal intensive care", "nicu", [
      ["incu", 0.75], ["iwarm", 0.25], ["mon_neo", 1], ["vent_neo", 0.35], ["cpap_neo", 0.35], ["inf", 1], ["syr", 3], ["photo", 0.35], ["gas_set", 1], ["recl", 0.5], ["ncall", 1],
      ["incu_tr", 0, 1], ["bili", 0, 1], ["abg", 0, 1], ["breastp", 0.15, 1], ["scale_inf", 0, 2], ["cms", 0, 1], ["defib", 0, 1], ["crash", 0, 1], ["medfr", 0, 1], ["nstat", 0, 1], ["pc", 0.15, 2], ["prn", 0, 1]
    ]],
    or: ["غرف العمليات", "Operating theatres", "or", [
      ["anes", 1], ["ortab", 1], ["orlight", 1], ["pend_or", 1], ["esu", 1], ["mon_or", 1], ["syr", 3], ["inf", 2], ["instr", 2], ["mayo", 1], ["warmer_pt", 1], ["suc_p", 0.5], ["instset", 1],
      ["lapa", 0.35], ["carm", 0.25], ["tourn", 0.25], ["warmcab", 0.35], ["vlaryn", 0.25], ["blwarm", 0.5], ["defib", 0.25, 1], ["crash", 0, 1], ["xr_mob", 0, 1], ["pocus", 0, 1],
      ["abg", 0, 1], ["str_tr", 1], ["nstat", 0, 1], ["pc", 1, 1], ["locker", 2], ["oncall", 0.25, 1]
    ]],
    pacu: ["الإفاقة والتحضير", "Recovery and pre-operative", "pacu", [
      ["str_pacu", 1], ["mon_mid", 1], ["gas_set", 1], ["inf", 0.5], ["syr", 0.5], ["warmer_pt", 0.25], ["ncall", 1], ["defib", 0, 1], ["crash", 0, 1], ["suc_p", 0.15, 1], ["nstat", 0, 1], ["pc", 0.15, 1]
    ]],
    ldr: ["الولادة", "Labour and delivery", "ldr", [
      ["delbed", 1], ["ctg", 1], ["iwarm", 1], ["resusc", 0.35], ["mon_mid", 1], ["inf", 1], ["syr", 0.5], ["gas_set", 2], ["vac", 0.35], ["delset", 2], ["exlight", 1], ["bassinet", 1], ["ncall", 1],
      ["us_mid", 0, 1], ["defib", 0, 1], ["crash", 0, 1], ["scale_inf", 0, 1], ["medfr", 0, 1], ["nstat", 0, 1], ["pc", 0.25, 1], ["dopp", 0.5, 1]
    ]],
    nur: ["حضانة الأطفال الأصحاء", "Well-baby nursery", "nur", [
      ["bassinet", 1], ["photo", 0.1, 1], ["iwarm", 0, 1], ["scale_inf", 0, 1], ["breastp", 0, 1]
    ]],
    cssd: ["التعقيم المركزي", "Central sterile services", "cssd", [
      ["ster_l", 1], ["wd", 1], ["ster_lt", 0.35], ["usc", 0.35, 0, 1], ["dryc", 0.5, 0, 1], ["seal", 0.5, 0, 2], ["cssdrack", 0.5, 0, 1], ["pc", 0.5, 0, 2], ["lbl", 0, 1]
    ]],
    img: ["الأشعة التشخيصية", "Diagnostic imaging", "img", [
      ["xr_dr", 1, 0, 0, "xray"], ["xr_mob", 1, 0, 0, "xmob"], ["us_gen", 1, 0, 0, "us"], ["ct", 1, 0, 0, "ct"], ["mri", 1, 0, 0, "mri"], ["mammo", 1, 0, 0, "mammo"],
      ["fluoro", 1, 0, 0, "fluoro"], ["dexa", 1, 0, 0, "dexa"], ["echo", 1, 0, 0, "echo"], ["pacs", 1, 0, 0, "ct"], ["cr_print", 0, 1], ["leadap", 0, 2],
      ["inf", 1, 0, 0, "ct"], ["str_tr", 0, 1], ["wchair", 0, 2], ["crash", 0, 1], ["recep", 0, 1], ["wait3", 0, 4], ["pc", 1, 2, 0, "xray"], ["pc", 1, 0, 0, "us"], ["prn", 0, 1]
    ]],
    lab: ["المختبر", "Laboratory", "lab", [
      ["chem", 0.5, 0, 1], ["immuno", 0.5, 0, 1], ["hema", 0.5, 0, 1], ["coag", 0.25, 0, 1], ["elec", 0.25, 0, 1], ["urin", 0.25, 0, 1], ["hba1c", 0.25, 0, 1], ["esr", 0.25, 0, 1],
      ["bact", 0.4], ["idast", 0.3], ["pcr", 0.2], ["bsc", 0.5, 0, 1], ["cent", 1, 1], ["micro", 1, 1], ["labfr", 1, 1], ["frz20", 0.5, 0, 1], ["frz80", 0.3],
      ["labinc", 0.5, 0, 1], ["labac", 0.5, 0, 1], ["wbath", 0, 1], ["labbench", 1], ["pc", 2, 1], ["prn", 0.5, 0, 1], ["lbl", 0.5, 0, 1], ["couch", 0, 1], ["wait3", 0, 2]
    ]],
    bb: ["بنك الدم", "Blood bank", "bb", [
      ["bbfr", 1], ["plfr", 0.5, 0, 1], ["plag", 0.5], ["bbcent", 0.5], ["xmatch", 1], ["donor", 1, 1], ["cent", 0, 1], ["micro", 0, 1], ["seal", 0, 1], ["pc", 0, 2]
    ]],
    pharm: ["الصيدلية", "Pharmacy", "pharm", [
      ["pharshelf", 1], ["medfr", 1, 1], ["narc", 1], ["lamin", 0.5], ["pc", 2, 1], ["prn", 0.5, 0, 1], ["lbl", 0.5, 0, 1], ["desk", 1, 1], ["recep", 0, 1]
    ]],
    onc: ["العلاج الكيميائي النهاري", "Day chemotherapy", "chemo", [
      ["chemochair", 1], ["inf", 1], ["mon_vs", 0.25], ["gas_set", 1], ["ncall", 1], ["isol", 0, 1], ["crash", 0, 1], ["defib", 0, 1], ["medfr", 0, 2], ["nstat", 0, 1], ["pc", 0.2, 1]
    ]],
    rt: ["العلاج الإشعاعي", "Radiotherapy", "linac", [
      ["linac", 1], ["ctsim", 0, 1], ["tps", 0, 1], ["brachy", 0, 1], ["dosim", 0, 1], ["str_tr", 1], ["pc", 3, 2]
    ]],
    dial: ["الغسيل الكلوي", "Haemodialysis", "dial", [
      ["hd", 1.1], ["hdchair", 1], ["mon_vs", 0.15], ["gas_set", 0.5], ["ro", 0.04, 0, 1], ["defib", 0, 1], ["crash", 0, 1], ["ecg", 0, 1], ["scale", 0, 1], ["wchair", 0.1, 1],
      ["medfr", 0, 1], ["nstat", 0, 1], ["pc", 0.15, 1], ["tv", 1], ["ncall", 1]
    ]],
    endo: ["المناظير", "Endoscopy", "endo", [
      ["endo", 1], ["aer", 1], ["scopecab", 1], ["mon_mid", 2], ["str_pacu", 2], ["esu", 0.5, 0, 1], ["bronch", 0, 1], ["suc_p", 1], ["crash", 0, 1], ["pc", 1, 1]
    ]],
    cath: ["القسطرة القلبية", "Cardiac catheterisation", "cath", [
      ["cath", 1], ["iabp", 0.5, 0, 1], ["defib", 1], ["mon_or", 0.5], ["inf", 2], ["syr", 2], ["leadap", 1], ["str_pacu", 3], ["mon_mid", 3], ["pc", 2], ["crash", 0, 1]
    ]],
    card: ["تشخيص أمراض القلب", "Non-invasive cardiology", "card", [
      ["echo", 1], ["stress", 0.5, 0, 1], ["holter", 1, 1], ["abpm", 1, 1], ["ecg", 1], ["couch", 1], ["pc", 1]
    ]],
    cts: ["جراحة القلب", "Cardiac surgery", "cts", [
      ["hlm", 1], ["cellsav", 1], ["iabp", 0.5], ["echo", 0, 1], ["instset", 1]
    ]],
    burn: ["وحدة الحروق", "Burns unit", "burn", [
      ["bed_burn", 0.5], ["mon_icu", 0.5], ["warmer_pt", 0.5], ["hydro", 0, 1], ["burn_dress", 0, 1], ["dermatome", 0, 1], ["hepa", 0.25]
    ]],
    iso: ["العزل", "Isolation", "iso", [
      ["bed_iso", 1], ["mon_mid", 0.5], ["gas_set", 1], ["o2conc", 0.25], ["hepa", 0.5], ["inf", 0.5], ["ivp", 1], ["bcab", 1], ["vent_icu", 0.1], ["xr_mob", 0, 1], ["ncall", 1],
      ["crash", 1, 0, 0, "nu"], ["defib", 1, 0, 0, "nu"], ["ecg", 1, 0, 0, "nu"], ["nstat", 1, 0, 0, "nu"], ["pc", 3, 0, 0, "nu"]
    ]],
    tfc: ["التغذية العلاجية", "Therapeutic feeding", "tfc", [
      ["bed_tfc", 1], ["recl", 0.5], ["scale_inf", 0.1, 1], ["muac", 0.1, 1], ["tfcset", 0, 1], ["o2conc", 0.1, 1], ["mon_vs", 0.1, 1], ["gluco", 0, 2], ["nstat", 0, 1], ["pc", 0, 2]
    ]],
    physio: ["العلاج الطبيعي والتأهيل", "Physiotherapy and rehabilitation", "physio", [
      ["pcouch", 1], ["etx", 0.35], ["ustx", 0.25], ["swd", 0.12], ["tread", 0.12, 1], ["bike", 0.12, 1], ["pbars", 0.08, 1], ["hotpack", 0, 1], ["traction", 0.08], ["cpm", 0.08],
      ["otset", 0.06], ["gym", 0, 1], ["screen", 1], ["wchair", 0.2, 1], ["pc", 0.15, 1]
    ]],
    dental: ["الأسنان", "Dental", "dental", [
      ["dunit", 1], ["dxr", 0.5, 0, 1], ["dset", 1], ["ster_s", 0.25, 0, 1], ["opg", 0, 1], ["stool", 1], ["pc", 1]
    ]],
    eye: ["العيون", "Ophthalmology", "eye", [
      ["slit", 1], ["eyechart", 1], ["autoref", 0.35, 0, 1], ["oct", 0.15, 0, 1], ["fundus", 0.1, 0, 1], ["laser_eye", 0.1, 0, 1], ["phaco", 0, 0, 0], ["pc", 1]
    ]],
    eyeor: ["جراحة العيون", "Ophthalmic surgery", "eyeor", [
      ["micro_or", 1], ["phaco", 1]
    ]],
    ivf: ["مختبر الإخصاب", "IVF laboratory", "ivf", [
      ["icsi", 1], ["ivfinc", 3], ["ivfhood", 1], ["cryo", 2], ["micro", 1], ["us_gen", 1], ["frz80", 0.5]
    ]],
    dm: ["السكري والغدد", "Diabetes and endocrinology", "dm", [
      ["retcam", 1], ["footcare", 1], ["hba1c", 1], ["scale", 2], ["couch", 2]
    ]],
    amb: ["الإسعاف", "Ambulance", "amb", [["amb", 1]]],
    phc: ["تجهيزات الوحدة الصحية", "Health unit equipment", "phc", [
      ["couch", 3], ["couch_gyn", 1], ["stool", 3], ["screen", 3], ["diag", 2], ["bpm", 2], ["scale", 1], ["scale_inf", 1], ["muac", 1], ["vacfr", 1], ["delbed_m", 1], ["bassinet", 1],
      ["ambu", 1], ["dopp", 1], ["suc_p", 1], ["o2conc", 1], ["aed", 1], ["gluco", 2], ["neb", 1], ["exlight", 1], ["dress", 1], ["medfr", 1], ["ster_s", 1], ["delset", 2], ["wchair", 1], ["str_tr", 1],
      ["phcshelf", 1], ["desk", 3], ["wait3", 4], ["cabf", 2], ["pc", 2], ["prn", 1]
    ]],
    labb: ["المختبر الأساسي", "Basic laboratory", "labb", [
      ["hema_s", 1], ["chem_s", 1], ["urin", 0, 0, 0], ["rdt", 1], ["cent", 1], ["micro", 1], ["labfr", 1], ["wbath", 0, 1], ["labbench", 0.5, 0, 1], ["couch", 0, 1], ["pc", 1], ["lbl", 0, 1]
    ]],
    cssds: ["التعقيم", "Sterilisation room", "cssds", [
      ["ster_s", 2], ["usc", 1], ["seal", 1], ["dryc", 1], ["cssdrack", 0.5, 0, 1]
    ]],
    ambv: ["سيارة الإسعاف المجهزة", "Equipped ambulance", "veh", [
      ["amb_veh", 1], ["amb_str", 1], ["amb_scoop", 1], ["amb_spine", 1], ["amb_chair", 1], ["amb_vac", 1], ["amb_ked", 1], ["amb_coll", 2], ["amb_spl", 1], ["amb_o2f", 1], ["amb_o2p", 1], ["amb_mask", 1], ["amb_bvm", 1], ["amb_vent", 1], ["amb_airw", 1], ["amb_sucf", 1], ["amb_sucp", 1], ["amb_aed", 1], ["amb_mon", 1], ["amb_bp", 1], ["amb_spo2", 1], ["amb_glu", 1], ["amb_thr", 1], ["amb_bag", 1], ["amb_burn", 1], ["amb_deliv", 2], ["amb_blk", 4], ["amb_ppe", 1], ["amb_dis", 1], ["amb_cab", 1], ["amb_seat", 1], ["amb_iv", 1], ["amb_del", 1]
    ]],
    mobile: ["العيادة المتنقلة", "Mobile clinic", "mobile", [
      ["mobveh", 1], ["couch", 1], ["couch_gyn", 1], ["us_mid", 0.5], ["diag", 1], ["bpm", 1], ["scale", 1], ["scale_inf", 1], ["medfr", 1], ["aed", 1], ["gluco", 1], ["neb", 1], ["lapt", 1], ["dopp", 1]
    ]],
    mort: ["الثلاجات (المشرحة)", "Mortuary", "mort", [
      ["morg", 1], ["atable", 0, 0, 0], ["btrol", 0.25, 0, 1]
    ]],
    supp: ["الخدمات المساندة (مطبخ ومغسلة وصيانة)", "Support services (kitchen, laundry, maintenance)", "beds", [
      ["kitchen", 1], ["laundry", 1], ["foodtrol", 0.04, 0, 1], ["biomed", 0, 1], ["waste", 0.25, 0, 4], ["hk", 0.1, 0, 2], ["shelf", 0.3, 0, 6]
    ]],
    adm: ["الإدارة والخدمات العامة", "Administration and general areas", "staff", [
      ["desk", 1], ["cabf", 0.5], ["pc", 1], ["ipph", 1], ["mdesk", 0.08, 0, 1], ["meet", 0.02, 0, 1], ["prn", 0.1, 0, 1], ["locker", 0.5],
      ["dine", 0.06, 0, 2], ["wait3", 0.08, 0, 4], ["classr", 0.25, 0, 0, "teach"], ["projtr", 0.02, 0, 0, "teach"], ["recep", 0, 1]
    ]],
    ict: ["أنظمة المعلومات والشبكات", "Information systems and networks", "ictb", [
      ["his", 1], ["net", 1], ["his_base", 1, 0, 0, "hisC"], ["srv", 1, 0, 0, "hisB"]
    ]]
  };
  const ord = ["er", "opd", "ward", "psy", "iso", "tfc", "icu", "nicu", "nur", "or", "pacu", "ldr", "cts", "cath", "card", "endo", "eyeor", "eye", "dial", "onc", "rt", "burn",
    "img", "lab", "labb", "bb", "pharm", "cssd", "cssds", "phc", "physio", "dental", "ivf", "dm", "mort", "amb", "ambv", "mobile", "supp", "adm", "ict"];

  const R = Math.round, C = Math.ceil, mx = Math.max;
  // planning drivers for a hospital of N beds (ratios after Saudi MOH design guidelines, FGI and iHFG)
  function hosp(N, o) {
    o = o || {};
    if (!(N > 0)) return {};
    const icu = o.icu === 0 ? 0 : mx(o.icuMin != null ? o.icuMin : 4, R(N * (o.icu || 0.08)));
    const nicu = o.obs ? mx(4, R(N * (o.nicu || 0.06))) : (o.nicuOnly ? mx(4, R(N * o.nicuOnly)) : 0);
    const ward = mx(0, N - icu);
    const ors = o.or === 0 ? 0 : mx(o.orMin || 2, R(N / (o.or || 25)));
    const d = {
      beds: N, ward: o.psy || o.iso || o.tfc ? 0 : ward, psy: o.psy ? N : 0, iso: o.iso ? mx(0, N - icu) : 0, tfc: o.tfc ? N : 0,
      nu: C((o.psy || o.iso || o.tfc ? N : ward) / (o.nuSize || 32)),
      icu, icuU: icu ? C(icu / 12) : 0, nicu, nur: o.obs ? mx(4, R(N * 0.12)) : 0,
      or: ors, pacu: ors * 2, ldr: o.obs ? mx(2, R(N / (o.ldr || 25))) : 0,
      cssd: ors || o.cssd ? mx(1, C(mx(ors, 1) / 4)) : 0,
      er: o.er === 0 ? 0 : mx(o.erMin || 8, R(N * (o.er || 0.15))), resus: o.er === 0 ? 0 : mx(1, R(N / 100)),
      opd: o.opd === 0 ? 0 : mx(o.opdMin || 6, R(N / (o.opd || 5))),
      xray: mx(1, R(N / 120)), xmob: mx(1, R(N / 80)), us: mx(1, R(N / 60)), ct: N >= (o.ctAt || 50) ? (N >= 300 ? 2 : 1) : 0,
      mri: o.mri ? mx(1, R(N / 400)) : 0, mammo: N >= 100 && !o.noMammo ? 1 : 0, fluoro: N >= 150 ? 1 : 0, dexa: N >= 200 ? 1 : 0, echo: N >= 80 ? 1 : 0,
      img: 1, lab: N < 50 ? 1 : N < 150 ? 2 : N < 300 ? 3 : 4, bb: N >= 30 ? (N < 150 ? 1 : 2) : 0, pharm: N < 100 ? 1 : 2,
      dial: o.dial != null ? o.dial : (N >= 100 ? R(N / 10) : 0), endo: o.endo != null ? o.endo : (N >= 75 ? (N >= 250 ? 2 : 1) : 0),
      physio: o.physio != null ? o.physio : mx(4, R(N / 15)), dental: o.dental != null ? o.dental : mx(1, R(N / 60)),
      card: o.card != null ? o.card : (N >= 100 ? 1 : 0), mort: mx(4, R(N / 20)), amb: N >= 50 ? 2 : 1,
      staff: R(N * (o.staff || 0.35)) + 15, teach: o.teach ? R(N * 0.3) : 0, ictb: N, hisB: N >= 30 ? 1 : 0, hisC: N >= 30 ? 1 : 0
    };
    if (o.x) Object.assign(d, o.x(N, d));
    return d;
  }
  // per-centre drivers (units = number of centres, chairs, rooms, ...)
  const P = {
    general: { std: 1, d: N => hosp(N, { obs: 1 }) },
    referral: { std: 1, d: N => hosp(N, { obs: 1, icu: 0.1, or: 20, mri: 1 }) },
    teaching: { std: 1, d: N => hosp(N, { obs: 1, icu: 0.12, or: 18, mri: 1, teach: 1, staff: 0.45, x: (n, d) => ({ cath: 1, endo: 2 }) }) },
    city: { std: 1, d: N => hosp(N, { obs: 1, icu: 0.12, or: 18, mri: 1, staff: 0.45, teach: 1, x: (n, d) => ({ cath: mx(1, R(n / 400)), endo: mx(2, R(n / 150)), chemo: R(n / 25), burn: R(n / 100) }) }) },
    district: { std: 1, no: ["or.lapa", "or.carm", "or.xr_mob", "or.abg", "or.pocus", "nicu.abg", "nicu.cms", "lab.immuno", "img.us_gen", "pacu.defib", "ldr.defib", "dental.opg", "ict.his_base"], d: N => hosp(N, { obs: 1, icu: 0.06, icuMin: 2, ctAt: 50, dial: N >= 40 ? 5 : 0, endo: 0, card: 0, dental: 1, physio: 3, erMin: 6, opdMin: 4 }) },
    // basic rural hospital: one theatre, delivery, basic laboratory and sterilising room, mobile digital X-ray, no intensive care
    basicr: { std: 1, sw: { "ward.bed_e": "bed_m", "ldr.delbed": "delbed_m", "or.instset": "instset_b", "cssds.ster_s": "ster_m" },
      no: ["or.pend_or", "or.lapa", "or.carm", "or.xr_mob", "or.abg", "or.pocus", "or.warmcab", "or.vlaryn", "or.tourn", "or.oncall", "er.vent_tr", "er.mon_tr", "er.pocus", "er.vlaryn", "er.blwarm", "er.warmer_pt",
        "ward.bed_iso", "ward.bladder", "ward.vein", "ward.lift", "ward.tv", "ward.syr", "opd.queue", "opd.us_mid", "nicu.vent_neo", "nicu.incu_tr", "nicu.abg", "nicu.cms", "nicu.defib", "nicu.bili",
        "ldr.us_mid", "ldr.defib", "ldr.resusc", "pacu.defib", "img.xr_dr", "img.us_gen", "dental.opg", "bb.plfr", "bb.plag", "bb.bbcent", "supp.biomed", "ict.his", "ict.his_base", "ict.srv"],
      d: N => hosp(N, { obs: 1, icu: 0, or: 40, orMin: 1, opd: 5, opdMin: 4, er: 0.15, erMin: 3, ldr: 12, dial: 0, endo: 0, card: 0, physio: 0, dental: 1, ctAt: 999, noMammo: 1,
        x: (n, d) => ({ nicu: 2, cssd: 0, cssds: 1, lab: 0, labb: 1, bb: 1, fluoro: 0, dexa: 0, echo: 0, mort: 2, hisB: 0, hisC: 0 }) }) },
    field: { std: 1, no: ["or.lapa", "or.carm", "or.xr_mob", "or.abg", "or.pocus", "nicu.abg", "nicu.cms", "lab.immuno", "img.us_gen", "pacu.defib", "ldr.defib", "lab.idast", "lab.bact", "lab.frz80", "ict.his_base", "supp.biomed"], d: N => hosp(N, { obs: 1, icu: 0.08, icuMin: 2, ctAt: 999, dial: 0, endo: 0, card: 0, dental: 0, physio: 0, opd: 10, opdMin: 3, x: (n, d) => ({ mort: 2, bb: 1 }) }) },
    special: { std: 1, d: N => hosp(N, { icu: 0.12, or: 15, mri: 1, dial: R(N / 15) }) },
    mch: { std: 1, d: N => hosp(N, { obs: 1, nicu: 0.15, ldr: 8, icu: 0.06, or: 30, dial: 0, endo: 0, card: 0, physio: 3, noMammo: 1, x: (n, d) => ({ dexa: 0, fluoro: 0 }) }) },
    child: { std: 1, d: N => hosp(N, { nicuOnly: 0.15, icu: 0.1, or: 30, dial: R(N / 25), endo: 1, card: 1, noMammo: 1, x: (n, d) => ({ dexa: 0, ldr: 0 }) }) },
    mat: { std: 1, d: N => hosp(N, { obs: 1, nicu: 0.15, ldr: 6, icu: 0.06, or: 25, dial: 0, endo: 0, card: 0, physio: 2, x: (n, d) => ({ dexa: 0, fluoro: 0 }) }) },
    eyeh: { std: 1, no: ["or.lapa", "or.carm", "or.xr_mob", "or.tourn", "or.abg", "img.xr_mob", "img.us_gen"], d: N => hosp(N, { icu: 0, or: 0, er: 0.1, erMin: 4, opd: 3.3, dial: 0, endo: 0, card: 0, physio: 0, dental: 0, noMammo: 1,
      x: (n, d) => ({ hisC: n > 50 ? 1 : 0, eye: d.opd, eyeor: mx(2, R(n / 8)), or: mx(2, R(n / 8)), pacu: mx(4, R(n / 4)), cssd: 1, ct: 0, fluoro: 0, dexa: 0, echo: 0, mort: 2, bb: 0 }) }) },
    ortho: { std: 1, d: N => hosp(N, { icu: 0.08, or: 15, mri: 1, dial: 0, endo: 0, physio: mx(10, R(N / 6)), card: 0, x: (n, d) => ({ dexa: 1 }) }) },
    psych: { std: 1, d: N => hosp(N, { psy: 1, icu: 0, or: 0, er: 0.05, erMin: 4, opd: 4, dial: 0, endo: 0, card: 0, physio: 2, dental: 1, nuSize: 20, ctAt: 999, noMammo: 1,
      x: (n, d) => ({ xmob: 0, fluoro: 0, dexa: 0, echo: 0, lab: 1, bb: 0, mort: 2 }) }) },
    chest: { std: 1, d: N => hosp(N, { iso: 1, icu: 0.12, or: 40, orMin: 1, dial: 0, physio: 2, card: 0, endo: 1, nuSize: 24, noMammo: 1, x: (n, d) => ({ dexa: 0, fluoro: 0, lab: mx(2, d.lab) }) }) },
    ltc: { std: 1, d: N => hosp(N, { icu: 0, or: 0, er: 0.03, erMin: 2, opd: 15, opdMin: 3, dial: R(N / 20), endo: 0, card: 0, physio: mx(8, R(N / 5)), dental: 1, ctAt: 999, noMammo: 1,
      x: (n, d) => ({ fluoro: 0, dexa: 0, echo: 0, lab: 1, bb: 0, mort: 2 }) }) },
    cardiac: { std: 1, d: N => hosp(N, { icu: 0.3, or: 20, orMin: 2, dial: R(N / 20), endo: 0, physio: 3, dental: 0, noMammo: 1,
      x: (n, d) => ({ cath: mx(1, R(n / 25)), cts: d.or, card: mx(2, R(n / 25)), echo: 0, fluoro: 0, dexa: 0 }) }) },
    onco: { std: 1, no: ["dental.opg"], d: N => hosp(N, { icu: 0, or: 0, dial: 0, physio: 2, card: 0, x: (n, d) => ({ hisC: n > 50 ? 1 : 0, chemo: mx(8, R(n * 0.5)), ward: mx(0, n - mx(8, R(n * 0.5))), mammo: 1, endo: 0, cssds: 1, xmob: 0, amb: 1 }) }) },
    oncort: { std: 1, d: N => hosp(N, { icu: 0.08, or: 30, orMin: 1, dial: 0, physio: 2, card: 0, mri: 1, x: (n, d) => ({ chemo: mx(10, R(n * 0.5)), mammo: 1, endo: 1, linac: mx(1, R(n / 40)) }) }) },
    burnc: { std: 1, no: ["or.lapa", "or.carm", "or.xr_mob", "or.abg", "or.pocus", "dental.opg", "lab.immuno", "img.us_gen", "pacu.defib"], d: N => hosp(N, { icu: 0.3, or: 10, orMin: 1, dial: 0, endo: 0, card: 0, physio: 3, noMammo: 1, x: (n, d) => ({ burn: n, ward: mx(0, n - d.icu - R(n * 0.5)), fluoro: 0, dexa: 0 }) }) },
    rehab: { std: 1, no: ["img.xr_mob", "img.us_gen", "lab.immuno"], d: N => hosp(N, { icu: 0, or: 0, er: 0.05, erMin: 2, opd: 8, opdMin: 3, dial: 0, endo: 0, card: 0, physio: mx(12, R(N * 0.36)), dental: 0, ctAt: 999, noMammo: 1,
      x: (n, d) => ({ hisC: n > 50 ? 1 : 0, fluoro: 0, dexa: 1, echo: 0, lab: 1, bb: 0, mort: 2, burn: 0 }) }) },
    ertc: { std: 1, d: N => hosp(N, { icu: 0, or: 0, opd: 0, dial: 0, endo: 0, card: 0, physio: 0, dental: 0, er: 1, noMammo: 1,
      x: (n, d) => ({ ward: 0, nu: 0, er: n, resus: mx(2, R(n / 6)), or: mx(1, R(n / 15)), pacu: mx(2, R(n / 8)), cssd: 1, icu: mx(2, R(n / 5)), icuU: 1, ct: 1, xray: 1, xmob: 1, us: 1, fluoro: 0, dexa: 0, echo: 0, lab: 1, bb: 1, mort: 2, staff: R(n * 0.8) + 10, ictb: n }) }) },
    epid: { std: 1, d: N => hosp(N, { iso: 1, icu: 0.15, icuMin: 2, or: 0, opd: 0, er: 0.1, erMin: 4, dial: 0, endo: 0, card: 0, physio: 0, dental: 0, nuSize: 24, ctAt: 999, noMammo: 1,
      x: (n, d) => ({ fluoro: 0, dexa: 0, echo: 0, lab: 1, bb: 0, mort: 2, pharm: 1 }) }) },
    tfcc: { std: 1, d: N => hosp(N, { tfc: 1, icu: 0, or: 0, opd: 0, er: 0, dial: 0, endo: 0, card: 0, physio: 0, dental: 0, nuSize: 30, ctAt: 999, noMammo: 1,
      x: (n, d) => ({ img: 0, lab: 0, labb: 1, pharm: 1, bb: 0, mort: 0, amb: 0, staff: R(n * 0.5) + 4 }) }) },
    emonc: { std: 1, sw: { "cssds.ster_s": "ster_m" }, no: ["ldr.us_mid", "er.pocus", "bb.bbcent", "bb.plag", "bb.plfr", "supp.biomed", "img.xr_dr", "or.lapa", "or.carm", "or.abg", "or.pocus", "nicu.cms", "lab.immuno", "lab.hba1c", "img.us_gen", "pacu.defib", "ldr.defib"], d: N => hosp(N, { obs: 1, nicu: 0.1, ldr: 5, icu: 0, or: 20, orMin: 1, opd: 4, opdMin: 3, er: 0.15, erMin: 3, dial: 0, endo: 0, card: 0, physio: 0, dental: 0, ctAt: 999, noMammo: 1,
      x: (n, d) => ({ xray: 1, xmob: 0, fluoro: 0, dexa: 0, echo: 0, lab: 1, bb: 1, mort: 1, cssd: N > 20 ? d.cssd : 0, cssds: N > 20 ? 0 : 1 }) }) },
    // centres: N = chairs / rooms / clinics / centres
    dialc: { std: 1, d: N => ({ dial: N, labb: 1, pharm: 1, staff: R(N * 0.4) + 6, opd: mx(2, R(N / 10)), ictb: R(N / 2) }) },
    phcu: { std: 1, d: N => ({ phc: N, staff: 2 * N }) },
    phcc: { std: 1, d: N => ({ opd: 8 * N, ldr: 2 * N, er: 2 * N, labb: N, pharm: N, dental: N, img: N, xray: N, us: N, physio: 2 * N, cssds: N, staff: 15 * N, ictb: 10 * N, amb: N }) },
    dsc: { std: 1, d: N => ({ or: N, pacu: 3 * N, cssd: mx(1, C(N / 4)), endo: N >= 3 ? 1 : 0, labb: 1, pharm: 1, opd: mx(4, 2 * N), img: 1, xmob: 1, us: 1, staff: 6 * N + 6, ictb: 4 * N, amb: 1 }) },
    dentc: { std: 1, d: N => ({ dental: N, staff: R(N * 0.6) + 4, ictb: R(N / 2), cssds: 1 }) },
    imgc: { std: 1, d: N => ({ img: N, xray: 2 * N, us: 3 * N, ct: N, mri: N, mammo: N, fluoro: N, dexa: N, staff: 15 * N, ictb: 10 * N }) },
    dmc: { std: 1, d: N => ({ opd: 10 * N, dm: N, labb: N, pharm: N, img: N, us: N, card: N, staff: 20 * N, ictb: 10 * N }) },
    ivfc: { std: 1, d: N => ({ ivf: N, or: N, pacu: 3 * N, opd: 4 * N, img: N, us: N, labb: N, cssds: N, staff: 15 * N, ictb: 8 * N }) },
    poly: { std: 1, d: N => ({ opd: N, img: 1, xray: 1, us: mx(1, R(N / 15)), labb: 1, pharm: 1, dental: mx(1, R(N / 15)), staff: R(N * 0.6) + 8, ictb: R(N / 2) }) },
    haem: { std: 1, d: N => ({ chemo: N, labb: 1, bb: 1, pharm: 1, opd: mx(2, R(N / 6)), staff: R(N * 0.4) + 6, ictb: R(N / 2) }) },
    ambs: { std: 1, d: N => ({ amb: 2 * N, staff: 3 * N }) },
    mobc: { std: 1, d: N => ({ mobile: N }) },
    ambv: { std: 1, d: N => ({ veh: N }) }
  };
  const TYPE = {
    "Medical City": "city", "University / Teaching Hospital": "teaching", "Referral General Hospital": "referral", "General Hospital": "general",
    "Rural / District Hospital": "district", "Basic Rural Hospital": "basicr", "Specialized Hospital": "special", "Maternity & Children Hospital": "mch", "Children's Hospital": "child",
    "Maternity Hospital": "mat", "Eye Hospital": "eyeh", "Orthopaedic & Trauma Hospital": "ortho", "Psychiatric Hospital": "psych",
    "Chest & Infectious Diseases Hospital": "chest", "Long-term Care Hospital": "ltc", "Cardiac Center": "cardiac",
    "Oncology Center (without Radiotherapy)": "onco", "Comprehensive Cancer Center (with Radiotherapy)": "oncort", "Burns Centre": "burnc",
    "Medical Rehabilitation Center": "rehab", "Emergency & Trauma Centre": "ertc", "Isolation / Epidemic Treatment Centre": "epid",
    "Therapeutic Feeding Centre": "tfcc", "MCH Center / EmONC": "emonc", "Field / Prefabricated Hospital": "field",
    "Hemodialysis Center": "dialc", "Health Unit (PHC)": "phcu", "Comprehensive Health Center (PHC)": "phcc", "Day Surgery Centre": "dsc",
    "Specialised Dental Centre": "dentc", "Diagnostic Imaging Centre": "imgc", "Diabetes & Endocrine Centre": "dmc", "IVF & Fertility Centre": "ivfc",
    "Specialty Polyclinic": "poly", "Haematology & Thalassaemia Day Centre": "haem", "Ambulance Station": "ambs", "Mobile Clinic": "mobc", "Equipped Ambulances": "ambv"
  };
  // where equipment quantities follow each country's own practice; price factor = delivered and installed price relative to the base
  const STD = {
    YE: ["معايير وزارة الصحة السعودية للتصميم والتجهيز مع دليل FGI", 1.00, "Saudi MOH design and equipment standards with the FGI Guidelines"],
    SA: ["معايير وزارة الصحة السعودية للتصميم والتجهيز واشتراطات المركز السعودي لاعتماد المنشآت الصحية (CBAHI)", 1.00, "Saudi MOH design and equipment standards and CBAHI requirements"],
    AE: ["أدلة منشآت دائرة الصحة في أبوظبي وهيئة الصحة بدبي (HFG)", 1.03, "Abu Dhabi DoH and Dubai DHA Health Facility Guidelines (HFG)"],
    QA: ["أدلة تصميم المنشآت الصحية لوزارة الصحة العامة في قطر (HFG)", 1.05, "Qatar MOPH health facility design guidelines (HFG)"],
    KW: ["معايير وزارة الصحة الكويتية المبنية على دليل HFG", 1.03, "Kuwait MOH standards based on the HFG"],
    BH: ["معايير الهيئة الوطنية لتنظيم المهن والخدمات الصحية في البحرين (NHRA)", 1.02, "Bahrain NHRA standards"],
    OM: ["معايير وزارة الصحة العمانية للمنشآت الصحية", 1.02, "Oman MOH health facility standards"],
    EG: ["معايير وزارة الصحة المصرية والهيئة العامة للاعتماد والرقابة الصحية (GAHAR)", 0.93, "Egypt MOH and GAHAR standards"],
    SD: ["معايير وزارة الصحة السودانية مع قوائم منظمة الصحة العالمية للأجهزة الأساسية", 1.12, "Sudan MOH standards with WHO essential equipment lists"]
  };
  const DRV = {
    beds: ["عدد الأسرة", "Beds"], ward: ["أسرة التنويم العامة", "General ward beds"], psy: ["أسرة الطب النفسي", "Psychiatric beds"], iso: ["أسرة العزل", "Isolation beds"],
    tfc: ["أسرة التغذية العلاجية", "Therapeutic feeding beds"], nu: ["وحدات التمريض", "Nursing units"], icu: ["أسرة العناية المركزة", "ICU beds"], icuU: ["وحدات العناية المركزة", "ICU units"],
    nicu: ["حاضنات حديثي الولادة", "NICU cots"], nur: ["مهود الحضانة", "Nursery bassinets"], or: ["غرف العمليات", "Operating theatres"], pacu: ["أسرة الإفاقة والتحضير", "Recovery bays"],
    ldr: ["غرف الولادة", "Delivery rooms"], cssd: ["خطوط التعقيم", "CSSD lines"], er: ["أسرة الطوارئ", "Emergency bays"], resus: ["غرف الإنعاش", "Resuscitation bays"],
    opd: ["العيادات", "Clinic rooms"], xray: ["غرف الأشعة السينية", "X-ray rooms"], xmob: ["أجهزة الأشعة المتنقلة", "Mobile X-ray units"], us: ["أجهزة الموجات الصوتية", "Ultrasound units"],
    ct: ["أجهزة الأشعة المقطعية", "CT scanners"], mri: ["أجهزة الرنين المغناطيسي", "MRI scanners"], mammo: ["أجهزة الماموجرام", "Mammography units"], fluoro: ["أجهزة الفلوروسكوبي", "Fluoroscopy units"],
    dexa: ["أجهزة كثافة العظام", "DEXA units"], echo: ["أجهزة الإيكو", "Echo units"], lab: ["مستوى المختبر (1 إلى 4)", "Laboratory tier (1-4)"], labb: ["المختبرات الأساسية", "Basic laboratories"], img: ["أقسام الأشعة", "Imaging departments"], phc: ["الوحدات الصحية", "Health units"], cssds: ["غرف التعقيم", "Sterilisation rooms"], hisB: ["نظام معلومات متكامل (1 نعم، 0 لا)", "Full HIS (1 yes, 0 no)"], hisC: ["ترخيص أساسي منفصل لنظام المعلومات (1 نعم، 0 لا)", "Separate HIS core licence (1 yes, 0 no)"], bb: ["مستوى بنك الدم", "Blood bank tier"],
    pharm: ["مستوى الصيدلية", "Pharmacy tier"], dial: ["كراسي الغسيل الكلوي", "Dialysis stations"], endo: ["غرف المناظير", "Endoscopy rooms"], physio: ["مواقع العلاج الطبيعي", "Physiotherapy stations"],
    dental: ["كراسي الأسنان", "Dental chairs"], card: ["عيادات تشخيص القلب", "Cardiology diagnostic suites"], cath: ["معامل القسطرة", "Cath labs"], cts: ["غرف جراحة القلب", "Cardiac surgery theatres"],
    chemo: ["كراسي العلاج الكيميائي", "Chemotherapy chairs"], linac: ["أجهزة المعجل الخطي", "Linear accelerators"], burn: ["أسرة الحروق", "Burns beds"], eye: ["عيادات العيون", "Eye clinics"],
    eyeor: ["غرف جراحة العيون", "Eye theatres"], ivf: ["مختبرات الإخصاب", "IVF labs"], dm: ["وحدات السكري", "Diabetes units"], mort: ["سعة الثلاجات (جثة)", "Mortuary spaces"],
    amb: ["سيارات الإسعاف", "Ambulances"], veh: ["عدد سيارات الإسعاف", "Ambulances"], mobile: ["العيادات المتنقلة", "Mobile clinics"], staff: ["مكاتب الموظفين", "Staff workstations"], teach: ["مقاعد التدريب", "Training seats"],
    ictb: ["نطاق أنظمة المعلومات (سرير)", "IT scope (beds)"]
  };
  // what each driver is based on (shown beside the planning inputs)
  const NOTE = {
    icu: "8% إلى 12% من الأسرة حسب نوع المستشفى (MOH / FGI)", or: "غرفة لكل 20 إلى 25 سريرا في المستشفى العام", pacu: "سريرا إفاقة لكل غرفة عمليات (FGI)",
    ldr: "غرفة لكل 25 سريرا في المستشفى العام", er: "15% من الأسرة وبحد أدنى 8", opd: "عيادة لكل 5 أسرة", nicu: "6% من الأسرة مع خدمات الولادة",
    nu: "وحدة تمريض لكل 32 سريرا", dial: "كرسي لكل 10 أسرة في المستشفيات من 100 سرير", ct: "جهاز من 50 سريرا وجهازان من 300 سرير", mort: "جثة لكل 20 سريرا وبحد أدنى 4"
  };

  function drivers(t, n) { const p = P[TYPE[t.en]]; return p ? p.d(Math.max(0, Number(n) || 0)) : null; }
  // builds the bill of quantities; ov = project edits {drv, q, p, off, add}
  function build(t, n, ov) {
    const p = P[TYPE[t.en]]; if (!p) return null;
    ov = ov || {}; const NO = p.no || [];
    const base = p.d(Math.max(0, Number(n) || 0)), dv = Object.assign({}, base, ov.drv || {});
    const lines = [];
    ord.forEach(dk => {
      const dep = D[dk], main = Number(dv[dep[2]]) || 0;
      if (main <= 0) return;
      dep[3].forEach((r, ix) => { if (NO.includes(dk + "." + r[0])) return;
        const [id0, per, fix, min, other] = r, id = (p.sw && p.sw[dk + "." + id0]) || id0, it = I[id]; if (!it) return;
        const v = other ? (Number(dv[other]) || 0) : main;
        if (other && v <= 0 && !fix) return;
        let q = (per || 0) * v + (fix || 0);
        q = Math.round(q);
        if (min) q = Math.max(min, q);
        if (q <= 0) return;
        const key = dk + "." + id + (ix ? "." + ix : "");
        const dn = DRV[other || dep[2]] || [other || dep[2], other || dep[2]], nf = x => String(Math.round(x * 100) / 100);
        const ba = [(per ? `${dn[0]} ${nf(v)} × ${nf(per)}` : ""), (fix ? `${per ? "+ " : ""}${nf(fix)} ثابت` : ""), (min ? `بحد أدنى ${min}` : "")].filter(Boolean).join(" ");
        const be = [(per ? `${dn[1]} ${nf(v)} × ${nf(per)}` : ""), (fix ? `${per ? "+ " : ""}${nf(fix)} fixed` : ""), (min ? `minimum ${min}` : "")].filter(Boolean).join(" ");
        lines.push({ key, dep: dk, id, ar: it[0], en: it[1], cat: it[2], q0: q, p0: it[3], bAr: ba, bEn: be });
      });
    });
    // merge duplicates inside a department (e.g. PCs from two rules)
    const byKey = new Map();
    lines.forEach(l => { const k2 = l.dep + "." + l.id; const o = byKey.get(k2); if (o) { o.q0 += l.q0; o.bAr += "، و" + l.bAr; o.bEn += "; " + l.bEn; } else { l.key = k2; byKey.set(k2, l); } });
    const out = [...byKey.values()];
    (ov.add || []).forEach((a, i) => { if (a) out.push({ key: "add." + i, dep: D[a.dep] ? a.dep : "adm", id: "", ar: a.ar || "", en: a.ar || "", cat: CATS[a.cat] ? a.cat : "mm", q0: 0, p0: 0, added: 1, q: Number(a.q) || 0, pOv: Number(a.p) || 0 }); });
    out.forEach(l => {
      if (!l.added) { l.q = ov.q && ov.q[l.key] != null ? Number(ov.q[l.key]) : l.q0; l.pOv = ov.p && ov.p[l.key] != null ? Number(ov.p[l.key]) : null; }
      l.off = !!(ov.off && ov.off.includes(l.key));
      l.edited = !l.added && (l.q !== l.q0 || l.pOv != null);
    });
    // departments in display order, added items after the department's own lines
    out.sort((x, y) => ord.indexOf(x.dep) - ord.indexOf(y.dep) || (x.added || 0) - (y.added || 0));
    return { lines: out, drv: dv, base, std: p.std };
  }
  window.HFCE_BOQ = { CATS, I, D, ord, P, TYPE, STD, DRV, NOTE, drivers, build };
})();
