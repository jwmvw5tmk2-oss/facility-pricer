/* Item pricer: the unit price of chosen items from every section of the application, with an indicative quotation.
   A unit price does not depend on the size or type of a facility: it follows the price level, the location class (works and site
   delivery) and the execution year only. No prices are stored here: they are read from the protected data loaded after sign-in. */
(function () {
  "use strict";
  const USD = 3.75, num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  // whole riyals for prices of 100 and above, halalas below
  const rp = v => v >= 100 ? Math.round(v) : Math.round(v * 100) / 100;

  // ---------------------------------------------------------------- catalogue
  const SEC = { eq: ["التجهيز الطبي والتأثيث", "Medical equipment and furniture"], ed: ["تجهيز المدارس والكليات", "School and college equipment"], wk: ["أعمال البناء والموقع", "Building and site works"], rd: ["أعمال الطرق", "Road works"], dv: ["الطاقة والمياه والمعدات", "Energy, water and heavy equipment"] };
  const UE = { "عدد": "No.", "م": "m", "م.ط": "m", "م²": "m2", "م³": "m3", "طن": "t", "طن تبريد": "TR", "لتر": "L", "مقعد": "seat", "طقم": "set", "محطة": "station", "جهاز": "unit", "معمل": "laboratory", "نقطة": "point", "ك.واط ذروة": "kWp", "ك.واط ساعة": "kWh", "ك.ف.أ": "kVA", "لتر/ثانية": "L/s", "مقطوع": "LS", "مقطوعية": "LS", "م³ سعة": "m3 capacity", "ك.ف.أ.ر": "kVAr", "باب": "door", "لتر/ث": "L/s", "م³ يوميا": "m3/day", "م³/ساعة": "m3/h", "توقف": "stop", "غرفة": "room", "مخبأ": "bunker", "كغ يوميا": "kg/day", "جسة": "borehole", "دراسة": "study" };
  const RD = [["ew", "clear", "تنظيف الموقع وإزالة الشجيرات", "Clearing and grubbing", "m2"], ["ew", "subg", "تجهيز ودمك سطح التربة الطبيعية", "Subgrade preparation and compaction", "m2"],
    ["pv", "sub", "طبقة تحت أساس حبيبية", "Granular subbase", "m3"], ["pv", "base", "طبقة أساس حبيبية", "Granular base", "m3"], ["pv", "cb1", "طبقة تحت أساس معالجة بالإسمنت", "Cement-bound subbase", "m3"], ["pv", "g15", "طبقة سطحية حصوية", "Gravel wearing course", "m3"],
    ["pv", "prime", "رش طبقة Prime coat", "Prime coat", "m2"], ["pv", "tack", "رش طبقة Tack coat", "Tack coat", "m2"], ["pv", "ac", "خرسانة إسفلتية", "Asphalt concrete", "m3"], ["pv", "dbst", "معالجة سطحية مزدوجة DBST", "Double bituminous surface treatment DBST", "m2"], ["rh", "crk", "سد الشقوق", "Crack sealing", "m"]];
  const DV = [["ener", "pv_fac", "منظومة شمسية لمبنى عام مع البطاريات", "Solar system for a public building, with batteries", "kwp", "l"], ["ener", "pv_home", "منظومة شمسية منزلية للإنارة والأجهزة الأساسية", "Home solar system for lighting and basic appliances", "set", "l"], ["ener", "pv_pump", "منظومة ضخ شمسية مع القواعد والمحولات", "Solar pumping system with mounts and inverters", "kwp", "l"],
    ["wat", "pump_s", "مضخة غاطسة صغيرة", "Small submersible pump", "no", "l"], ["wat", "pump_d", "مضخة غاطسة لبئر عميقة مع أنابيب الرفع", "Deep-well submersible pump with riser pipes", "no", "l"], ["wat", "drill", "حفر بئر مع التغليف والحشو الحصوي", "Well drilling with casing and gravel pack", "m", "lw"], ["wat", "welltest", "تطوير بئر جديدة وتجارب الضخ وتحليل المياه", "Development of a new well, pumping tests and water analysis", "no", "lw"], ["wat", "wellclean", "تنظيف بئر قائمة وفحصها وتجارب الضخ", "Cleaning, inspection and pumping tests of an existing well", "no", "lw"], ["wat", "wellelec", "أعمال كهربائية ولوحات وكابلات لبئر", "Electrical works, panels and cables of a well", "no", "lw"], ["wat", "tank", "خزان مياه خرساني", "Concrete water tank", "m3", "lw"], ["wat", "pipe", "خط نقل مياه مع الحفر والردم", "Water pipeline with excavation and backfill", "m", "lw"],
    ["veh", "q_c8", "ضاغط نفايات 8 طن", "Waste compactor 8 t", "no", "l"], ["veh", "q_c12", "ضاغط نفايات 12 طن", "Waste compactor 12 t", "no", "l"], ["veh", "q_c15", "ضاغط نفايات 15 طن", "Waste compactor 15 t", "no", "l"], ["veh", "q_c18", "ضاغط نفايات 18 طن", "Waste compactor 18 t", "no", "l"], ["veh", "q_t3", "قلاب 3 طن", "Tipper 3 t", "no", "l"], ["veh", "q_t5", "قلاب 5 طن", "Tipper 5 t", "no", "l"], ["veh", "q_t12", "قلاب 12 طن", "Tipper 12 t", "no", "l"], ["veh", "q_lm", "شيول متوسط 16 طن", "Medium wheel loader 16 t", "no", "l"], ["veh", "q_ld", "شيول كبير 20 طن", "Wheel loader 20 t", "no", "l"], ["veh", "q_ex", "حفار", "Excavator", "no", "l"], ["veh", "q_bz", "بلدوزر صيني 18 طن", "Bulldozer, Chinese, 18 t", "no", "l"], ["veh", "q_bw", "بلدوزر ياباني أو غربي 20 طن", "Bulldozer, Japanese or Western, 20 t", "no", "l"], ["veh", "q_bc", "بوبكات", "Skid steer loader", "no", "l"], ["veh", "q_bn", "حاوية نفايات 1 م³", "Waste bin 1 m3", "no", "l"], ["veh", "q_b3", "حاوية نفايات 3 م³", "Waste bin 3 m3", "no", "l"], ["veh", "q_fg", "جهاز رش ضبابي مع المبيد", "Fogging machine with insecticide", "no", "l"],
    ["veh", "bus13", "حافلة 13 راكبا", "Bus, 13 seats", "no", ""], ["veh", "bus22", "حافلة 22 راكبا", "Bus, 22 seats", "no", ""], ["veh", "pickup", "سيارة خدمة دفع رباعي", "Four-wheel-drive service pickup", "no", ""], ["veh", "gps", "جهاز تتبع مركبة", "Vehicle tracking unit", "no", ""]];
  const DVG = { ener: ["الطاقة الشمسية", "Solar energy"], wat: ["المياه والآبار", "Water and wells"], veh: ["المركبات والمعدات الثقيلة", "Vehicles and heavy equipment"] };
  const UD = { no: ["عدد", "No."], set: ["طقم", "set"], m: ["م", "m"], m2: ["م²", "m2"], m3: ["م³", "m3"], kwp: ["ك.واط ذروة", "kWp"], km: ["كم", "km"] };

  // every item with a price in the loaded data: { k, s: section, g: group, gn: group name, ar, en, u, ue, id, f: flags }
  function catalogue(A, D) {
    const out = [], B = window.HFCE_BOQ, W = window.HFCE_WORKS, S = window.HFCE_EDU, R = window.HFCE_ROADS, wr = ((A || {}).works || {}).rates || {};
    const push = (s, id, g, gn, ar, en, u, ue, f) => out.push({ k: s + ":" + id, s, id, g: s + "." + g, gn, ar, en, u, ue: ue || UE[u] || u, f: f || "" });
    const AN = window.HFCE_ANALYSIS, AG = ["سيارة الإسعاف وتجهيزاتها", "Ambulance and its equipment"];
    if (B) Object.keys(B.CATS).concat("amb").forEach(c => { if (c === "amb" && AN && kitShare("amb") != null) { push("eq", "amb", "amb", AG, B.I.amb[0], B.I.amb[1], "عدد"); out[out.length - 1].s = "kit"; } Object.keys(B.I).forEach(id => { const it = B.I[id], am = id.startsWith("amb_"); if (!(num(it[3]) > 0) || out.some(o => o.k === "eq:" + id) || (id === "amb" && AN && kitShare("amb") != null) || (am ? "amb" : it[2]) !== c) return;
      push("eq", id, c, am ? AG : [B.CATS[c].ar, B.CATS[c].en], it[0], it[1], it[4] || "عدد"); }); });
    const has = r => Array.isArray(r) && r.some(v => num(v) > 0);
    if (S) S.IT.forEach(i => { if (i.d === "ffe" && i.u !== "%" && has(wr[i.rk || i.id])) push("ed", i.id, "ffe", [S.DISC.ffe.ar, S.DISC.ffe.en], i.ar, i.en, i.u, "", i.rk || i.id); });
    if (W) W.DORD.forEach(d => W.IT.forEach(i => { if (i.d === d && i.u !== "%" && has(wr[i.id])) push("wk", i.id, d, [W.DISC[d].ar, W.DISC[d].en], i.ar, i.en, i.u); }));
    const ri = (((D || {}).roads || {}).rate || {}).it || {};
    if (R) R.GORD.forEach(g => RD.concat(R.INQ).forEach(i => { if (i[0] === g && has(ri[i[1]])) push("rd", i[1], g, [R.GRP[g].ar, R.GRP[g].en], i[2], i[3], (UD[i[4]] || [i[4]])[0], (UD[i[4]] || [0, i[4]])[1]); }));
    const di = (((D || {}).dev || {}).rate || {}).it || {};
    DV.forEach(i => { if (has(di[i[1]])) push("dv", i[1], i[0], DVG[i[0]], i[2], i[3], UD[i[4]][0], UD[i[4]][1], i[5]); });
    return out;
  }

  // ---------------------------------------------------------------- unit price
  // the same unit price the section of the item shows in its own bill. Prices are at the base year; a later execution year moves
  // them by the official index of the item and the yearly escalation
  function unit(c, lv, E, A, D, ixs) {
    const YE = (A.countries || []).find(x => x.id === "YE") || {}, loc = (YE.locations || [])[+E.loc || 0] || {}, lf = num(loc.f) || 1;
    const by = num(A.baseYear), yr = Math.max(by, num(E.year) || by), IX = ixs ? ixs(A) : { on: 0 }, esc = 1 + num(A.esc);
    const up = ix => yr > by ? (IX.on ? num(ix) || 1 : 1) * Math.pow(esc, Math.max(0, yr - (IX.on ? Math.floor(IX.y) : by))) : 1;
    if (c.s === "kit") { const K = window.HFCE_ANALYSIS.kit(c.id, lv, E, A, D, ixs); return K ? rp(K.p) : null; }
    if (c.s === "eq") { const B = window.HFCE_BOQ, p = num(B.I[c.id][3]) * ((B.STD.YE || [])[1] || 1) * num((A.levels[lv] || {}).eq); return p > 0 ? rp(p * up(IX.med)) : null; }
    if (c.s === "wk" || c.s === "ed") { const p = num(((A.works || {}).rates || {})[c.f || c.id][lv]); return p > 0 ? rp(p * (c.s === "wk" ? lf : 1) * up(IX.cci)) : null; }
    const x = { esc: A.esc, base: by, locs: YE.locations || [], ix: A.idx };
    if (c.s === "rd") { const r = window.HFCE_ROADS.refRate({ lv, loc: E.loc, year: yr }, { id: c.id }, D.roads, x); return r && r.p > 0 ? rp(r.p) : null; }
    const F = window.HFCE_DEV.factors({ loc: E.loc, year: yr }, D.dev, x), p = num(D.dev.rate.it[c.id][lv]) * USD * (c.f.includes("l") ? F.lf : 1) * (c.f.includes("w") ? F.cci : 1) * F.esc;
    return p > 0 ? rp(p) : null;
  }
  // freight and installation shares of the net purchase price: "How to Plan and Budget for your Healthcare Technology", Guide 2 of the
  // "How to Manage" series, TALC and Ziken International 2005, Box 25: overseas freight 15% and insurance 1.5%; installation,
  // commissioning and initial training 15% (A, high technology), 10% (B, medium), 5% (C, low), 0% (D, simple equipment and furniture).
  // The application price of equipment covers both, so an option left out takes its share off the price
  const SHIP = 16.5, INST = { me: 15, mm: 10, mf: 5, it: 5, gf: 0, amb: 0, ener: 10, wat: 10, veh: 0 }, INSTE = { ed_ifp: 5, ed_pc: 5, ed_skill: 5, ed_labst: 10, ed_wshop: 10 };
  const REFS = ["دليل تخطيط وميزانية التقنيات الصحية (How to Manage, Guide 2)، الجدول 25، إصدار 2005", "How to Plan and Budget for your Healthcare Technology, Guide 2 of the How to Manage series, Box 25, 2005", "https://assets.publishing.service.gov.uk/media/57a08c5840f0b652dd001284/ziken2.pdf"];
  // the transport line of a set as a share of the rest of the set, whose devices are fitted by the converter
  function kitShare(id) { const B = window.HFCE_BOQ, K = window.HFCE_ANALYSIS.KITS[id], R = B && B.D[K.d]; if (!R) return null; let v = 0, d = 0; R[3].forEach(r => { const p = B.I[r[0]] ? num(B.I[r[0]][3]) * r[1] : 0; if (r[0] === K.del) d += p; else v += p; }); return v > 0 && num(B.I.amb_veh[3]) > 0 ? d / v * 100 : null; }
  // the shares of an item, or null for works, which are priced in place, and for the ambulance vehicle (an ex-works price) and its transport line
  function shares(c) { if (!c) return { s: SHIP, i: INST.mm }; if (c.s === "kit") return { s: kitShare(c.id) || 0, i: 0 }; if (c.id === "amb_veh" || c.id === "amb_del") return null; if (c.s === "ed") return { s: SHIP, i: INSTE[c.id] || 0 }; const g = c.g.split(".")[1]; return c.s === "eq" || (c.s === "dv" && !c.f.includes("w")) ? { s: SHIP, i: INST[g] || 0 } : null; }
  // full: the price with both, or the bare equipment price when net is set. Returns the unit price with its parts
  function options(full, sh, E, net) {
    if (!(full > 0)) return null; if (!sh) return { p: full, w: full, n: 0, s: 0, i: 0 };
    const b = net ? full : full / (1 + (sh.s + sh.i) / 100), sp = E.sp === "" || E.sp == null ? sh.s : Math.min(200, Math.max(0, num(E.sp))), i = E.ins === 0 ? 0 : rp(b * sh.i / 100), s = E.sh === 0 ? 0 : rp(b * sp / 100);
    const p = !net && sp === sh.s && E.sh !== 0 && E.ins !== 0 ? full : rp(rp(b) + s + i); return { p, w: 0, n: p - s - i, s, i };
  }
  const DEF = { L: [], lv: 1, loc: 0, year: "", cont: "", sh: 1, ins: 1, sp: "", name: "", doc: {} };
  function price(E, A, D, ixs, CX) {
    const lv = [0, 1, 2].includes(+E.lv) ? +E.lv : 1, r2 = v => Math.round(v * 100) / 100;
    const lines = (E.L || []).map((o, i) => {
      const c = o.k ? CX[o.k] : null, own = !o.k, sh = shares(c), rs = c ? [0, 1, 2].map(l => options(unit(c, l, E, A, D, ixs), sh, E)) : [null, null, null], rf = rs.map(x => x ? x.p : null), usr = o.p !== "" && o.p != null && isFinite(+o.p), q = num(o.q);
      // an entered price is taken as it is, unless it is marked as the equipment alone
      const nt = usr && o.b === "n" && sh, br = usr ? (nt ? options(num(o.p), sh, E, 1) : { p: num(o.p), w: num(o.p), n: 0, s: 0, i: 0 }) : rs[lv], p = br ? br.p : null;
      return { i, o, c, own, full: c ? unit(c, lv, E, A, D, ixs) : null, gone: !own && !c, ar: c ? c.ar : o.n || "بند بدون اسم", en: c ? c.en : o.n || "Unnamed item", u: c ? c.u : o.u || "عدد", ue: c ? c.ue : o.u || "No.", gn: c ? c.gn : ["بنود مضافة", "Added items"], g: c ? c.g : "own", q, ref: rf[lv], rf, sh, br, nt: !!nt, usr, ok: usr && !!(o.s && o.d), p: p > 0 ? p : null, amt: p > 0 ? r2(p * q) : null };
    });
    const sum = a => a.reduce((s, v) => s + (v || 0), 0), sub = sum(lines.map(l => l.amt)), cp = Math.min(50, Math.max(0, num(E.cont))), own = l => l.c && l.c.s === "kit" && !l.usr, kv = sum(lines.map(l => own(l) ? l.amt : 0)), tot = (s, k) => s + (s - k) * cp / 100;   // the set carries its own contingency
    const rv = (x, l) => x.usr ? x.amt : num(x.rf[l]) * x.q, rng = [0, 1, 2].map(l => tot(sum(lines.map(x => rv(x, l))), sum(lines.map(x => own(x) ? rv(x, l) : 0)))), gap = lines.filter(l => l.p == null).length, nq = lines.filter(l => !(l.q > 0)).length;
    const pt = k => r2(sum(lines.map(l => l.br && l.p != null ? l.br[k] * l.q : 0))), parts = { n: pt("n"), s: pt("s"), i: pt("i"), w: pt("w") };
    const by = num(A.baseYear), warn = [];
    if (gap) warn.push([`${gap} من البنود بدون سعر وخارج الإجمالي`, `${gap} items have no price and are outside the total`]);
    if (nq) warn.push([`${nq} من البنود بدون كمية`, `${nq} items have no quantity`]);
    { const m = lines.filter(l => l.usr && !l.ok).length; if (m) warn.push([`${m} من الأسعار المدخلة بدون مصدر أو تاريخ`, `${m} entered prices have no source or date`]); }
    return { lines, sub, parts, cp: sub - kv > 0 ? cp : 0, cont: (sub - kv) * cp / 100, total: tot(sub, kv), rng, gap, warn, lv, yr: Math.max(by, num(E.year) || by), n: lines.length };
  }

  // ---------------------------------------------------------------- search: Arabic spelling variants, the article, endings and everyday names
  const plain = s => String(s).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
  const words = s => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => w.replace(/^(?:وال|بال|لل|ال)(?=.{3})/, ""));
  const stem = w => w.length > 4 ? w.replace(/(?:يات|يه|ات|ين|ون|ها|ه|ي)$/, "") : w.length > 3 ? w.replace(/ه$/, "") : w;
  const SYN = [["لمب", "كشاف", "انار", "light"], ["اضاء", "كشاف", "انار"], ["نور", "كشاف", "انار"], ["بنج", "تخدير"], ["سونار", "صوت", "ultrasound"], ["ماكين", "جهاز"], ["مكين", "جهاز"], ["سرير", "اسر"], ["اسر", "سرير"], ["كرسي", "كراسي"], ["كراسي", "كرسي"], ["منظار", "مناظير"], ["مناظير", "منظار"], ["باب", "ابواب"], ["ابواب", "باب"], ["مكيف", "تكييف"], ["مولد", "generator"], ["كمبيوتر", "حاسب"], ["اسعاف", "ambulance"], ["تربيز", "طاول"], ["ترابيز", "طاول"], ["نقال", "stretcher"], ["ثلاج", "تلاج", "refrigerator"], ["تلاج", "ثلاج"], ["اسفلت", "اسفلت"], ["سياج", "سور"], ["دريل", "حفر"], ["شفاط", "شفط"], ["مونيتور", "مراقب"], ["معقم", "تعقيم", "autoclave"]];
  function find(q, CT, g) {
    const base = CT.filter(c => !g || c.g === g || c.s === g || c.g.startsWith(g + ".")), t = words(q).map(stem).filter(w => w.length > 1); if (!t.length) return base;
    const alt = t.map(w => [w].concat(...SYN.filter(s => s[0] === w || (w.length > 3 && w.startsWith(s[0]))).map(s => s.slice(1))));
    return base.map(c => { const W = c._w || (c._w = words(c.ar + " " + c.en + " " + c.gn.join(" "))), hit = alt.map(a => W.some(w => w.startsWith(a[0])) ? 2 : a.slice(1).some(z => W.some(w => w.startsWith(z))) ? 1 : 0), n = c._n || (c._n = words(c.ar));
      return hit.every(Boolean) ? { c, r: hit.reduce((s, h) => s + h, 0) + (n[0] && alt[0].some(a => n[0].startsWith(a)) ? 1 : 0) } : null; }).filter(Boolean).sort((a, b) => b.r - a.r).map(x => x.c);
  }
  window.HFCE_ITEMS = { SEC, catalogue, unit, shares, options, price, find, DEF, REFS };

  // ================================================================= interface
  const KEY = "hcp-items-v1", $ = id => document.getElementById(id), H = () => window.__eduHost;
  let E = null, last = null, TAB = "calc", bound = false, CT = [], CX = {}, Q = "", G = "", PJ = [], pjCur = null, pjBusy = false, pjLoaded = false;
  const A = () => H().A(), D = () => H().D, EN = () => !!(window.__i18n && window.__i18n.EN), T = (ar, en) => EN() ? en : ar, P = a => a ? (EN() ? a[1] : a[0]) : "", N = o => T(o.ar, o.en), UN = l => T(l.u, l.ue), SEP = () => T("، ", ", ");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])), fmt = v => new Intl.NumberFormat("en-US").format(Math.round(num(v))), fmt2 = v => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(num(v));
  const PR = e => price(e, A(), D(), H().idxState, CX), fresh = () => JSON.parse(JSON.stringify(DEF)), tr = t => (window.__trText && EN() ? window.__trText(t) : t), docO = () => (E.doc = E.doc && typeof E.doc === "object" ? E.doc : {}), today = () => H().todayISO ? H().todayISO() : new Date().toISOString().slice(0, 10);
  const good = s => s && typeof s === "object" && Array.isArray(s.L) && s.L.every(l => l && typeof l === "object");
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (good(s)) { const p = s._pj; delete s._pj; if (p && Number(p.id) > 0 && typeof p.s === "string") pjCur = { id: Number(p.id), name: String(p.name || ""), s: p.s }; return Object.assign(fresh(), s); } } catch (e) {}
    return fresh();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(pjCur ? Object.assign({}, E, { _pj: pjCur }) : E)); } catch (e) {} }
  const dirty = () => JSON.stringify(E) !== (pjCur ? pjCur.s : JSON.stringify(DEF)), lvN = () => [T("أدنى", "Low"), T("متوسط", "Medium"), T("أعلى", "High")], locs = () => { const c = (A().countries || []).find(x => x.id === "YE"); return c ? c.locations : []; };
  const lvD = () => { const l = (A().levels || [])[+E.lv]; return l && l.desc ? tr(l.desc) : ""; };

  function renderForm() {
    const fm = $("it-form"), secs = Object.keys(SEC).filter(s => CT.some(c => c.s === s)), gs = s => [...new Map(CT.filter(c => c.s === s).map(c => [c.g, c.gn])).entries()];
    fm.innerHTML = `<h2>${T("اختر البنود", "Choose the items")}</h2>
      <label class="field"><span>${T("ابحث عن بند", "Search for an item")}</span><input type="search" id="it-q" value="${esc(Q)}" placeholder="${T("مثال: طاولة عمليات", "Example: operating table")}" autocomplete="off"></label>
      <label class="field"><span>${T("القسم", "Section")}</span><select id="it-g"><option value="">${T("كل الأقسام", "All sections")}</option>${secs.map(s => `<optgroup label="${esc(P(SEC[s]))}">${gs(s).length > 1 ? `<option value="${s}" ${G === s ? "selected" : ""}>${esc(P(SEC[s]))}${T("، الكل", ", all")}</option>` : ""}${gs(s).map(([g, n]) => `<option value="${g}" ${G === g ? "selected" : ""}>${esc(P(n))}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <div class="it-list" id="it-list" role="list" tabindex="0" aria-label="${T("نتائج البحث", "Search results")}"></div>
      <div class="it-lf"><span class="hint" id="it-n" role="status"></span><button type="button" class="btn ghost" data-it-own>${T("بند غير موجود في القائمة", "Item not in the list")}</button></div>`;
    renderList();
  }
  function renderList() {
    const r = find(Q, CT, G), top = r.slice(0, 60), inL = {}; (E.L || []).forEach(l => { if (l.k) inL[l.k] = 1; });
    $("it-list").innerHTML = top.map(c => { const z = options(unit(c, +E.lv, E, A(), D(), H().idxState), shares(c), E), p = z ? z.p : null; return `<div class="it-r${inL[c.k] ? " on" : ""}" role="listitem"><div><b>${esc(N(c))}</b><small>${esc(P(c.gn))}</small></div><span class="it-p"><span class="num">${p != null ? fmt2(p) : ""}</span><small>${T("ر.س", "SAR")} / ${esc(UN(c))}</small></span><button type="button" class="btn${inL[c.k] ? " ghost" : ""}" data-it-add="${esc(c.k)}" aria-label="${esc((inL[c.k] ? T("إزالة ", "Remove ") : T("إضافة ", "Add ")) + N(c))}">${inL[c.k] ? T("إزالة", "Remove") : T("إضافة", "Add")}</button></div>`; }).join("") || `<p class="hint it-e">${T("لا يوجد بند بهذا الاسم. جرب كلمة أقصر، أو أضفه كبند من عندك.", "No item with this name. Try a shorter word, or add it as your own item.")}</p>`;
    $("it-n").textContent = r.length > top.length ? T(`أول ${top.length} من ${fmt(r.length)} بند`, `First ${top.length} of ${fmt(r.length)} items`) : T(`عدد البنود ${fmt(r.length)}`, `${fmt(r.length)} items`);
  }
  const F = (l, k, lab, v, x) => `<label class="field"><span>${esc(lab)}</span><input data-itl="${k}" data-i="${l.i}" value="${esc(v == null ? "" : v)}" ${x}></label>`;
  function render() {
    const X = last = PR(E), L = locs()[+E.loc || 0] || {};
    $("it-set").innerHTML = `<fieldset class="field"><legend>${T("مستوى التسعير", "Price level")}</legend><div class="seg" style="grid-template-columns:repeat(3,minmax(0,1fr))">${lvN().map((n, i) => `<label class="chip"><input type="radio" name="it-lv" data-itlv value="${i}" ${i === X.lv ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></fieldset>
      <label class="field"><span>${T("موقع التسليم", "Delivery location")}</span><select data-itk="loc">${locs().map((l, i) => `<option value="${i}" ${i === (+E.loc || 0) ? "selected" : ""}>${esc(tr(l.name))}</option>`).join("")}</select></label>
      <label class="field"><span>${T("سنة التنفيذ", "Execution year")}</span><input type="number" data-itk="year" min="${A().baseYear}" max="${A().baseYear + 15}" step="1" value="${esc(E.year)}" placeholder="${A().baseYear}"></label>
      <fieldset class="field"><legend>${T("سعر الأجهزة والأثاث", "Equipment and furniture price")}</legend><div class="it-op"><label class="it-chk"><input type="checkbox" data-itop="sh" ${E.sh === 0 ? "" : "checked"}> ${T("مع الشحن", "With freight")}</label><label class="it-chk"><input type="checkbox" data-itop="ins" ${E.ins === 0 ? "" : "checked"}> ${T("مع التركيب", "With installation")}</label></div></fieldset>
      <label class="field"><span>${T("الشحن والتأمين %", "Freight and insurance %")}</span><input type="number" data-itk="sp" min="0" max="200" step="any" value="${esc(E.sp)}" placeholder="${SHIP}" ${E.sh === 0 ? "disabled" : ""}></label>
      <label class="field"><span>${T("احتياطي % (اختياري)", "Contingency % (optional)")}</span><input type="number" data-itk="cont" min="0" max="50" step="any" value="${esc(E.cont)}" placeholder="0"></label>`;
    $("it-lvd").innerHTML = `${esc(lvD())}${lvD() ? ". " : ""}${T("التركيب يشمل التشغيل والتدريب الأولي ونسبته حسب نوع الجهاز. أعمال البناء والطرق مسعرة منفذة في الموقع ولا يؤثر عليها الخياران.", "Installation covers commissioning and initial training, at a share that depends on the kind of equipment. Building and road works are priced in place and are not affected by the two options.")} <a href="${REFS[2]}" target="_blank" rel="noopener noreferrer">${T("مصدر النسب", "Source of the shares")}</a>`;
    $("it-desc").textContent = X.n ? [T(`عدد البنود ${X.n}`, `${X.n} items`), T("مستوى ", "Level: ") + lvN()[X.lv], tr(L.name || "")].filter(Boolean).join(SEP()) : T("ابحث عن البند وأضفه، ويظهر سعره هنا مباشرة.", "Find an item and add it; its price shows here at once.");
    $("it-total").textContent = fmt(X.total); $("it-usd").textContent = fmt(X.total / USD); $("it-cnt").textContent = fmt(X.n);
    $("it-range").textContent = X.n && X.rng[2] > X.rng[0] ? T(`النطاق من المستوى الأدنى إلى الأعلى: من ${fmt(X.rng[0])} إلى ${fmt(X.rng[2])} ر.س.`, `Range from the low to the high level: SAR ${fmt(X.rng[0])} to ${fmt(X.rng[2])}.`) : "";
    const w = $("it-warn"); w.hidden = !X.warn.length; w.innerHTML = X.warn.map(a => `<div>${esc(P(a))}</div>`).join("");
    $("it-lines").innerHTML = X.lines.map(l => `<div class="it-l${l.p == null ? " gap" : ""}" data-l="${l.i}"><div class="it-lh"><div>${l.own ? F(l, "n", T("اسم البند", "Item name"), l.o.n, `type="text" maxlength="160" autocomplete="off"`) : `<b>${esc(N(l))}</b><small>${esc(P(l.gn))}</small>`}</div><div class="it-lb"><button type="button" class="btn ghost" data-it-an="${l.i}">${T("تحليل السعر", "Price analysis")}</button><button type="button" class="btn ghost" data-it-del="${l.i}" aria-label="${esc(T("إزالة ", "Remove ") + N(l))}">${T("إزالة", "Remove")}</button></div></div>
      <div class="it-lf4${l.own ? " own" : ""}">${l.own ? F(l, "u", T("الوحدة", "Unit"), l.o.u, `type="text" maxlength="20" placeholder="${T("عدد", "No.")}" autocomplete="off"`) : ""}${F(l, "q", l.own ? T("الكمية", "Quantity") : `${T("الكمية", "Quantity")} (${UN(l)})`, l.o.q, `type="number" min="0" step="any" inputmode="decimal"`)}${F(l, "p", T("سعر الوحدة (ر.س)", "Unit price (SAR)"), l.o.p, `type="number" min="0" step="any" inputmode="decimal" placeholder="${l.ref != null ? fmt2(l.ref) : ""}"`)}<div class="it-t"><span>${T("الإجمالي (ر.س)", "Total (SAR)")}</span><b class="num">${l.amt != null ? fmt2(l.amt) : T("بدون سعر", "No price")}</b></div></div>
      ${l.br && l.sh && l.br.n > 0 ? `<p class="hint it-br">${esc([[T("المعدة", "Equipment"), l.br.n], [T("الشحن والتأمين", "Freight and insurance"), l.br.s], [T("التركيب والتشغيل", "Installation and commissioning"), l.br.i]].filter(a => a[1] > 0).map(a => `${a[0]} ${fmt2(a[1])}`).join(SEP()))}</p>` : ""}
      ${l.usr || l.own ? `<div class="it-lf2">${F(l, "s", T("مصدر السعر", "Price source"), l.o.s, `type="text" maxlength="160" placeholder="${T("مثال: عرض مورد", "Example: supplier quotation")}" autocomplete="off"`)}${F(l, "d", T("تاريخ السعر", "Price date"), l.o.d, `type="date"`)}${l.sh ? `<label class="field it-b"><span>${T("السعر المدخل", "The entered price")}</span><select data-itl="b" data-i="${l.i}"><option value="">${T("شامل كما في عرض المورد", "All-in, as quoted")}</option><option value="n" ${l.o.b === "n" ? "selected" : ""}>${T("للمعدة فقط، ويضاف الشحن والتركيب حسب الخيارين", "Equipment only; freight and installation are added by the two options")}</option></select></label>` : ""}</div>` : ""}
      ${F(l, "x", T("المواصفة أو الملاحظة (اختياري، تظهر في عرض السعر)", "Specification or note (optional, shown in the quotation)"), l.o.x, `type="text" maxlength="240" autocomplete="off"`)}</div>`).join("") || `<p class="hint it-e">${T("لم تضف أي بند بعد.", "No items added yet.")}</p>`;
    $("it-go").hidden = !X.n; $("it-ango").hidden = !X.n; $("it-clear").hidden = !X.n; $("it-hint").hidden = !X.n;
    { const u = $("it-unsaved"), d = pjCur && dirty(); u.hidden = !d; if (d) u.textContent = T(`في العرض ${pjCur.name} تعديلات غير محفوظة.`, `The quotation ${pjCur.name} has unsaved changes.`); }
    if (TAB === "doc") renderDoc(X); if (TAB === "an") renderAn(X);
  }

  // ---------------------------------------------------------------- price analysis: how each price came, its evidence and the comparison
  const ANA = X => window.HFCE_ANALYSIS.analyse(X, E, A(), D(), H().idxState), OPN = new Set(), rgT = (a, b) => a === b ? a : T(`من ${a} إلى ${b}`, `${a} to ${b}`), usdR = r => rgT(fmt2(r.u0), fmt2(r.u1)), sarR = (a, b) => rgT(fmt(a), fmt(b)), LTR = t => esc(t).replace(/(?:FAR )?\d[\d.]*(?:-\d+)+/g, m => `<bdi dir="ltr" class="q-nw">${m}</bdi>`), EVb = k => P(window.HFCE_ANALYSIS.EV[k].n), sg = d => (d > 0 ? T("أعلى ", "above by ") : d < 0 ? T("أقل ", "below by ") : "") + (Math.round(Math.abs(d) * 100) ? Math.round(Math.abs(d) * 100) + "%" : T("مطابق", "equal"));
  const TR_T = () => T("كيف قدرنا السعر وكم هو دقيق", "How the price was estimated and how accurate it is"), trustL = a => window.HFCE_ANALYSIS.trust(a, fmt).map(P);
  const stepRows = a => a.steps.map(s => [P(s.n), P(s.h), s.t === "off" ? "0" : (s.t === "add" && s.v >= 0 ? "+" : "") + fmt2(s.v), s.t]);
  const evTxt = a => P(a.ev.n), from = R => T(`${fmt(R.strong)} ريال من أصل ${fmt(R.tot)} لها سعر معلن أو عرض مورد. الباقي يؤكد بعروض الموردين.`, `SAR ${fmt(R.strong)} of ${fmt(R.tot)} has a published price or a supplier quotation. The rest is to be confirmed by suppliers.`);
  const anSum = R => [[T("سعرها معقول", "Reasonable"), R.n.in, "ok"], [T("تحتاج مراجعة", "To be reviewed"), R.n.rev, "mid"], [T("لها مصدر منشور", "With a published source"), R.n.src, "na"], [T("تحتاج عرض مورد", "Need a quotation"), R.n.need, "na"]].filter(x => x[1]);
  function renderAn(X) {
    const box = $("it-an-b"), R = X.n ? ANA(X) : null; $("it-an-out").hidden = !X.n;
    if (!R) { box.innerHTML = `<div class="card"><p class="hint">${T("أضف بندا واحدا على الأقل من صفحة البنود والأسعار ليظهر تحليل سعره.", "Add at least one item on the items page to see its price analysis.")}</p></div>`; return; }
    if (!OPN.size) R.lines.slice(0, R.lines.length > 3 ? 1 : 3).forEach(a => OPN.add(a.l.i));
    const tag = v => `<span class="tag ${v.t}">${esc(P(v.n))}</span>`, tb = (h, rows, c) => `<div class="tablewrap"><table class="${c || ""}"><thead><tr>${h.map((x, i) => `<th scope="col"${i && x[1] ? ' class="n"' : ""}>${esc(x[0])}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
    box.innerHTML = `<div class="card vchk it-as"><h2>${T("الملخص", "Summary")}</h2><p class="sum-desc">${from(R)}</p>
      <p class="it-tags">${anSum(R).map(x => `<span class="tag ${x[2]}">${esc(x[0])}: ${x[1]}</span>`).join(" ")}</p>
      ${X.n < 2 ? "" : tb([[T("من أين جاءت الأسعار", "Where the prices come from")], [T("القيمة (ر.س)", "Value (SAR)"), 1], [T("النسبة", "Share"), 1]], R.ev.map(e => `<tr><td>${esc(P(e.n))}</td><td class="n">${fmt(e.v)}</td><td class="n">${Math.round(e.r * 100)}%</td></tr>`).join(""))}
      ${R.ask.length ? `<p class="hint">${T("ابدأ بطلب عروض أسعار لهذه البنود: ", "Ask suppliers first for: ")}${R.ask.slice(0, 5).map(a => esc(N(a.l))).join(SEP())}.</p>` : ""}</div>` +
      R.lines.map(a => { const l = a.l, i = l.i;
        return `<details class="card vchk it-a" data-ita="${i}" ${OPN.has(i) ? "open" : ""}><summary><span class="vchk-h">${esc(N(l))}<small>${l.p != null ? `${fmt2(l.p)} ${T("ر.س", "SAR")} / ${esc(UN(l))}` : T("بدون سعر", "No price")}</small></span>${tag(a.v)}</summary>
        ${a.steps.length ? `<h3>${T("كيف جاء السعر", "How the price came")}</h3>${tb([[T("الخطوة", "Step")], [T("المصدر أو الحساب", "Source or calculation")], [T("القيمة (ر.س)", "Value (SAR)"), 1]], stepRows(a).map(s => `<tr class="${s[3]}"><td>${esc(s[0])}</td><td>${LTR(s[1])}</td><td class="n"><bdi dir="ltr">${esc(s[2])}</bdi></td></tr>`).join(""))}` : ""}
        ${l.usr && l.ref != null ? `<p class="hint">${T("سعر التطبيق لنفس البند", "Application price of the same item")}: ${fmt2(l.ref)} ${T("ر.س", "SAR")}${l.p > 0 ? T("، والسعر المدخل ", "; the entered price is ") + sg(l.p / l.ref - 1) : ""}.</p>` : ""}
        ${a.acc ? `<h3>${TR_T()}</h3><ol class="it-am">${trustL(a).map(t => `<li>${LTR(t)}</li>`).join("")}</ol>` : ""}
        ${a.K ? `<details class="it-k"><summary>${T(`تفاصيل السيارة وتجهيزاتها (${a.K.L.length} بندا)`, `Items of the vehicle and their prices (${a.K.L.length})`)}</summary>${tb([[T("البند", "Item")], [T("الكمية", "Quantity"), 1], [T("القيمة (ر.س)", "Value (SAR)"), 1], [T("مصدر السعر", "Price source")], [T("سعر السوق (ر.س)", "Market price (SAR)"), 1], [T("متوسط السوق", "Market average"), 1], [T("النتيجة", "Result")]], a.K.L.map(k => `<tr><td>${esc(N(k))}</td><td class="n">${fmt2(k.q)}</td><td class="n">${fmt2(k.v)}</td><td>${esc(EVb(k.ev.k))}</td><td class="n">${k.pub ? `<a href="${esc(k.pub.r[0].u)}" target="_blank" rel="noopener noreferrer">${esc(sarR(k.pub.lo * k.q, k.pub.hi * k.q))}</a>` : ""}</td><td class="n">${k.pub ? fmt(k.pub.avg * k.q) : ""}</td><td>${k.vd ? esc(P(window.HFCE_ANALYSIS.brief(k))) : ""}</td></tr>`).join("") + (a.acc ? `<tr class="sum"><td>${T("المجموع قبل الاحتياطي", "Total before contingency")}</td><td></td><td class="n">${fmt(a.acc.base)}</td><td></td><td class="n">${esc(sarR(a.acc.mlo, a.acc.mhi))}</td><td class="n">${fmt(a.acc.mk)}</td><td></td></tr>` : ""))}</details>` : ""}
        ${a.K ? "" : `<h3>${T("من أين جاء السعر", "Where the price comes from")}</h3>`}<p>${a.K ? T("مصدر سعر السيارة:", "Source of the vehicle price:") : esc(evTxt(a))}${a.ev.src.map(x => `<br>${x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(P(x.t))}</a>` : esc(P(x.t))}${x.d ? SEP() + esc(x.d) : ""}`).join("")}</p>
        <h3>${T("هل السعر معقول؟", "Is the price reasonable?")}</h3>
        ${a.pub ? `<p>${esc(P(window.HFCE_ANALYSIS.market(a, fmt)))} <b>${esc(P(a.v.n))}.</b></p>${tb([[T("البائع أو المصدر", "Seller or source")], [T("السعر بالدولار", "Price in USD"), 1], [T("بالريال", "In SAR"), 1], [T("تاريخ السعر", "Date")]], a.pub.r.map(x => `<tr><td>${x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.t)}</a>` : esc(x.t)}</td><td class="n">${esc(usdR(x))}</td><td class="n">${esc(sarR(x.lo, x.hi))}</td><td>${esc(x.d)}</td></tr>`).join(""))}${a.pub.n ? `<p class="hint">${esc(P(a.pub.n))}</p>` : ""}`
          : `<p>${EVs(a) ? T("السعر من مصدر منشور، ولا يوجد سعر آخر للمقارنة.", "The price comes from a published source; there is no other price to compare with.") : T("لا يوجد سعر معلن لهذا البند. أضف عرض مورد وتظهر النتيجة.", "There is no published price for this item. Add a supplier quotation to see the result.")}</p>`}
        ${a.quotes.length ? `<div class="it-qv">${a.quotes.map(q => `<div class="it-q5"><label class="field"><span>${T("المورد أو المصدر", "Supplier or source")}</span><input type="text" data-itv="s" data-i="${i}" data-q="${q.i}" maxlength="160" value="${esc(q.s)}" autocomplete="off"></label><label class="field"><span>${T("سعر الوحدة (ر.س)", "Unit price (SAR)")}</span><input type="number" data-itv="p" data-i="${i}" data-q="${q.i}" min="0" step="any" inputmode="decimal" value="${esc(q.p == null ? "" : q.p)}"></label><label class="field"><span>${T("التاريخ", "Date")}</span><input type="date" data-itv="d" data-i="${i}" data-q="${q.i}" value="${esc(q.d)}"></label>
            ${l.sh ? `<label class="field"><span>${T("السعر يشمل", "The price covers")}</span><select data-itv="b" data-i="${i}" data-q="${q.i}"><option value="">${T("الشحن والتركيب", "Freight and installation")}</option><option value="n" ${q.b === "n" ? "selected" : ""}>${T("المعدة فقط", "Equipment only")}</option></select></label>` : ""}
            <div class="it-qa"><span class="hint">${q.dv != null ? T("سعرنا ", "Ours is ") + sg(q.dv) : ""}</span><button type="button" class="btn ghost" data-it-use="${i}" data-q="${q.i}" ${num(q.p) > 0 ? "" : "disabled"}>${T("اعتماد السعر", "Use this price")}</button><button type="button" class="btn ghost" data-it-qdel="${i}" data-q="${q.i}">${T("حذف", "Delete")}</button></div></div>`).join("")}</div>` : ""}
        ${a.quotes.length < 5 ? `<button type="button" class="btn ghost" data-it-qadd="${i}">${T("إضافة عرض مورد للمقارنة", "Add a supplier quotation")}</button>` : ""}</details>`; }).join("") +
      `<div class="card"><h2>${T("طريقة التحليل", "Method")}</h2><ol class="it-am">${window.HFCE_ANALYSIS.METH.map(m => `<li>${LTR(P(m))}</li>`).join("")}</ol></div>`;
  }
  const EVs = a => !!window.HFCE_ANALYSIS.EV[a.ev.k].s;

  // ---------------------------------------------------------------- quotation
  const DF = [["name", "اسم المشروع أو الطلب", "Project or request", "text", 160], ["to", "مقدم إلى", "Submitted to", "text", 160], ["ref", "رقم المرجع", "Reference number", "text", 60], ["by", "اسم المعد", "Prepared by", "text", 120], ["valid", "صلاحية العرض بالأيام (اختياري)", "Validity in days (optional)", "number", 365]];
  const docRef = X => docO().ref || ("IT-" + today().replace(/-/g, "") + "-" + String(Math.round(X.total) % 9973).padStart(4, "0"));
  function renderDoc(X) {
    const act = document.activeElement, o = docO(), f = $("it-doc-f");
    if (!f.children.length) f.innerHTML = DF.map(([k, ar, en, ty, mx]) => `<label class="field"><span>${esc(T(ar, en))}</span><input type="${ty}" data-ito="${k}" ${ty === "number" ? `min="1" max="${mx}" step="1"` : `maxlength="${mx}" autocomplete="off"`}></label>`).join("");
    DF.forEach(([k]) => { const el = f.querySelector(`[data-ito="${k}"]`); if (el && el !== act) el.value = (k === "name" ? E.name : o[k]) || ""; }); f.querySelector('[data-ito="ref"]').placeholder = docRef(X);
    $("it-blank").checked = !!o.blank; document.querySelectorAll("#it-p-doc [data-itout]").forEach(b => { b.disabled = !X.n; });
    $("it-an-add").checked = !!o.an; $("it-q-wrap").innerHTML = X.n ? quoteHtml(X) + (o.an ? anHtml(X) : "") : `<div class="card"><p class="hint">${T("أضف بندا واحدا على الأقل من صفحة التسعير ليظهر عرض السعر.", "Add at least one item on the pricing page to see the quotation.")}</p></div>`;
  }
  const basis = X => { const s = new Set(X.lines.filter(l => l.c).map(l => l.c.s)), wk = s.has("wk") || s.has("rd") || s.has("dv"), us = X.lines.filter(l => l.usr);
    return [T("السعر تقديري للتخطيط والميزانية، وليس عرضا ملزما.", "The price is an estimate for planning and budgeting; it is not a binding offer."),
      T(`الأسعار بالريال وبدون ضرائب، على أسعار سنة ${X.yr}.`, `Prices are in SAR without taxes, at ${X.yr} prices.`), T("سعر الوحدة ثابت، ولا يتغير مع حجم المنشأة أو نوعها.", "The unit price is fixed; it does not change with the size or type of the facility."),
      ...incl(X), wk ? T(`أسعار الأعمال والتوصيل محسوبة حسب الموقع: ${(locs()[+E.loc || 0] || {}).name || ""}.`, `Works and site delivery prices are adjusted by the location class: ${tr((locs()[+E.loc || 0] || {}).name || "")}.`) : "",
      X.lines.some(l => l.c && l.c.id === "amb_veh" && !l.usr) ? T("سعر سيارة الإسعاف وحدها هو سعرها من المصنع، والنقل والتسليم يضافان كبند منفصل.", "The price of the ambulance vehicle alone is ex-works with the medical conversion; transport and delivery are added as a separate item.") : "",
      X.lines.some(l => l.c && l.c.s === "kit" && !l.usr) ? T(`سعر الإسعاف يشمل السيارة وتجهيزاتها${E.sh === 0 ? "، بدون النقل والتسليم" : " والنقل والتخليص والتسليم في المحافظة"}، ومعه احتياطي ${fmt2(num(((A().scope || {}).cont || [])[0]) * 100)}% وزيادة الأسعار خلال السنة حسب المؤشر الرسمي.`, `The equipped ambulance includes the vehicle, the medical conversion and the equipment${E.sh === 0 ? ", without transport and delivery" : ", with transport, insurance, clearance and delivery in the governorate"}, the ${fmt2(num(((A().scope || {}).cont || [])[0]) * 100)}% supply contingency and the update by the official index.`) : "",
      lvD() && X.lines.some(l => l.c && (l.c.s === "eq" || l.c.s === "kit") && !l.usr) ? `${T("مستوى التسعير", "Price level")} ${lvN()[X.lv]}: ${lvD()}.`.replace(/\.\.$/, ".") : "", us.length < X.n ? T("قبل التعاقد تؤخذ عروض أسعار من الموردين لتأكيد السعر.", "Reference prices are to be confirmed with supplier quotations before contracting.") : "",
      ...us.filter(l => l.o.s).map(l => T(`سعر البند (${l.ar}) من: ${l.o.s}${l.o.d ? "، بتاريخ " + l.o.d : ""}.`, `Price of (${l.en}) from: ${l.o.s}${l.o.d ? ", dated " + l.o.d : ""}.`)), ...X.warn.slice(0, X.gap ? 1 : 0).map(w => P(w) + ".")].filter(Boolean); };
  // what the equipment prices cover, written out so the reader of the quotation does not have to ask
  const incl = X => { if (!X.lines.some(l => l.sh && l.br && l.br.n > 0 && !(l.c && l.c.s === "kit"))) return []; const y = [], n = [], sp = E.sp === "" || E.sp == null ? SHIP : num(E.sp);
    (E.sh === 0 ? n : y).push(T("الشحن والتأمين والتوصيل", "freight, insurance and delivery")); (E.ins === 0 ? n : y).push(T("التركيب والتشغيل والتدريب", "installation, commissioning and training"));
    return [[y.length ? T("أسعار الأجهزة والأثاث تشمل ", "Equipment and furniture prices include ") + y.join(T("، و", ", and ")) : "", n.length ? (y.length ? T("ولا تشمل ", "and exclude ") : T("أسعار الأجهزة والأثاث للمعدة فقط ولا تشمل ", "Equipment and furniture prices are for the equipment only and exclude ")) + n.join(T("، ولا ", ", and ")) : ""].filter(Boolean).join(T("، ", ", ")) + ".",
      y.length ? [E.sh !== 0 ? T(`الشحن والتأمين ${fmt2(sp)}% من سعر المعدة`, `Freight and insurance at ${fmt2(sp)}% of the equipment price`) : "", E.ins !== 0 ? T("والتركيب من 0% إلى 15% حسب نوع الجهاز", "installation at 0% to 15% by kind of equipment") : ""].filter(Boolean).join(SEP()).replace(/^و/, "") + T("، والمرجع: ", ". Reference: ") + T(REFS[0], REFS[1]) + "." : ""].filter(Boolean); };
  const parts = X => X.parts.n > 0 ? [[T("الأجهزة والأثاث", "Equipment and furniture"), X.parts.n], [T("الشحن والتأمين", "Freight and insurance"), X.parts.s], [T("التركيب والتشغيل والتدريب", "Installation, commissioning and training"), X.parts.i], [T("أعمال وأسعار مدخلة شاملة", "Works and all-in entered prices"), X.parts.w], [`${T("احتياطي", "Contingency")} ${fmt2(X.cp)}%`, X.cont]].filter(a => a[1] > 0) : [];
  // more than one section: the items are grouped under the name of their section
  const grouped = X => { const g = new Map(); X.lines.forEach(l => { if (!g.has(l.g)) g.set(l.g, { n: P(l.gn), L: [] }); g.get(l.g).L.push(l); }); return [...g.values()]; };
  const FOOT = `<footer class="q-foot"><div class="q-icons" aria-hidden="true"><img src="brand/f-arch.png" alt=""><i></i><img src="brand/f-star.png" alt=""><i></i><img src="brand/f-najdi.png" alt=""><i></i><img src="brand/f-sadu.png" alt=""><i></i><img src="brand/f-grid.png" alt=""></div><div class="q-org"><span lang="ar" dir="rtl">البرنامج السعودي لتنمية وإعمار اليمن</span><span lang="en" dir="ltr">The Saudi Development and Reconstruction Program for Yemen</span></div></footer>`;
  const heroHtml = (t, sub) => { const B = A().brand || {}; return `<header class="q-hero"><img class="q-m m1" src="brand/m-oct-w.png" alt=""><img class="q-m m2" src="brand/m-flower-w.png" alt=""><img class="q-m m3" src="brand/m-dflower-w.png" alt="">
    <div class="q-hero-top"><img class="q-logo" src="brand/logo-w.png" alt="${T("البرنامج السعودي لتنمية وإعمار اليمن", "Saudi Development and Reconstruction Program for Yemen")}">${B.logo ? `<img class="q-logo2" src="${esc(B.logo)}" alt="${esc(B.org || "")}">` : ""}${B.org || B.unit ? `<div class="q-orgx">${B.org ? `<b>${esc(B.org)}</b>` : ""}${B.unit ? `<span>${esc(B.unit)}</span>` : ""}</div>` : ""}</div>
    <h1>${esc(t)}</h1><div class="q-dia" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p>${esc(sub)}</p></header>`; };
  // the analysis as a printed document, alone or after the quotation
  function anHtml(X) {
    const R = ANA(X), en = EN(), n = v => `<span class="num">${v}</span>`, th = (h, k) => `<thead><tr>${h.map((x, i) => `<th${i >= k ? ' class="n"' : ""}>${esc(x)}</th>`).join("")}</tr></thead>`, dt = new Intl.DateTimeFormat(en ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).format(new Date());
    return `<article class="q-sheet q-an" id="it-an-sheet" dir="${en ? "ltr" : "rtl"}" lang="${en ? "en" : "ar"}" data-no-tr>${heroHtml(T("تحليل السعر وأساسه", "Price analysis and basis"), E.name || T("كيف جاء سعر كل بند، ومقارنته بأسعار السوق", "How each price came, and its comparison with published prices"))}
    <div class="q-meta"><div><span>${T("رقم المرجع", "Reference number")}</span><b>${n(esc(docRef(X)))}</b></div><div><span>${T("التاريخ", "Date")}</span><b>${esc(dt)}</b></div><div><span>${T("مستوى التسعير وسنة الأسعار", "Price level and year")}</span><b>${esc(lvN()[X.lv])}${SEP()}${n(X.yr)}</b></div></div>
    ${X.n < 2 ? "" : `<section class="q-sec"><h2>${T("من أين جاءت الأسعار", "Where the prices come from")}</h2><p class="q-ap">${from(R)}</p><table class="q-table">${th([T("المصدر", "Source"), T("القيمة (ر.س)", "Value (SAR)"), T("النسبة", "Share")], 1)}<tbody>${R.ev.map(e => `<tr><td>${esc(P(e.n))}</td><td class="n">${fmt(e.v)}</td><td class="n">${Math.round(e.r * 100)}%</td></tr>`).join("")}</tbody></table></section>`}
    ${R.lines.map((a, k) => { const l = a.l; return `<section class="q-sec q-ai"><h2>${k + 1}. ${esc(N(l))}</h2>${a.steps.length ? `<table class="q-table q-at">${th([T("الخطوة", "Step"), T("المصدر أو الحساب", "Source or calculation"), T("القيمة (ر.س)", "Value (SAR)")], 2)}<tbody>${stepRows(a).map(s => `<tr class="${s[3]}"><td>${esc(s[0])}</td><td>${LTR(s[1])}</td><td class="n"><bdi dir="ltr">${esc(s[2])}</bdi></td></tr>`).join("")}</tbody></table>` : ""}
      ${a.K ? "" : `<p class="q-ap"><b>${T("من أين جاء السعر: ", "Where the price comes from: ")}</b>${esc(evTxt(a))}${a.ev.src.length ? SEP() + a.ev.src.map(x => esc(P(x.t)) + (x.d ? SEP() + esc(x.d) : "")).join(SEP()) : ""}.</p>`}
      ${a.pub ? `<p class="q-ap"><b>${T("مقارنة بالسوق: ", "Compared with the market: ")}</b>${esc(P(window.HFCE_ANALYSIS.market(a, fmt)))}</p>` : ""}
      ${a.quotes.filter(q => q.dv != null).map(q => `<p class="q-ap"><b>${T("عرض مورد: ", "Quotation: ")}</b>${LTR([q.s || T("بدون اسم", "unnamed"), q.d].filter(Boolean).join(SEP()))}${SEP()}${n(fmt2(q.p))} ${T("ر.س", "SAR")}${q.net ? T(" للمعدة فقط", " for the equipment only") : ""}${T("، وسعرنا ", "; ours is ")}${esc(sg(q.dv))}.</p>`).join("")}
      <p class="q-ap"><b>${T("النتيجة: ", "Result: ")}</b>${esc(P(a.v.n))}.</p></section>${a.acc ? `<section class="q-sec"><h2>${TR_T()}</h2><ol class="q-basis">${trustL(a).map(t => `<li>${LTR(t)}</li>`).join("")}</ol></section>` : ""}${a.K ? `<section class="q-sec it-qs q-kt"><h2>${T("تفاصيل السيارة وتجهيزاتها", "The vehicle and its equipment")}</h2><table class="q-table">${th([T("البند", "Item"), T("مصدر السعر", "Price source"), T("النتيجة", "Result"), T("الكمية", "Quantity"), T("سعرنا (ر.س)", "Ours (SAR)"), T("سعر السوق", "Market"), T("المتوسط", "Average")], 3)}<tbody>${a.K.L.map(x => `<tr><td>${esc(x.c.id === "amb_veh" ? T("سيارة الإسعاف مع التحويل الطبي", "Ambulance vehicle with the medical conversion") : N(x))}</td><td class="q-nw">${esc(EVb(x.ev.k))}</td><td class="q-nw">${x.vd ? esc(P(window.HFCE_ANALYSIS.brief(x))) : ""}</td><td class="n">${fmt2(x.q)}</td><td class="n">${fmt2(x.v)}</td><td class="n q-nw">${x.pub ? `<bdi dir="ltr">${x.pub.lo === x.pub.hi ? fmt(x.pub.lo * x.q) : `${fmt(x.pub.lo * x.q)} - ${fmt(x.pub.hi * x.q)}`}</bdi>` : ""}</td><td class="n">${x.pub ? fmt(x.pub.avg * x.q) : ""}</td></tr>`).join("")}${a.acc ? `<tr class="sum"><td>${T("المجموع قبل الاحتياطي", "Total before contingency")}</td><td></td><td></td><td></td><td class="n">${fmt(a.acc.base)}</td><td class="n q-nw"><bdi dir="ltr">${fmt(a.acc.mlo)} - ${fmt(a.acc.mhi)}</bdi></td><td class="n">${fmt(a.acc.mk)}</td></tr>` : ""}</tbody></table></section>` : ""}`; }).join("")}
    <section class="q-sec"><h2>${T("طريقة التحليل", "Method")}</h2><ol class="q-basis">${window.HFCE_ANALYSIS.METH.map(m => `<li>${LTR(P(m))}</li>`).join("")}</ol></section>${(() => { const u = [...new Set(R.lines.flatMap(a => (a.pub ? a.pub.r : []).concat(a.K ? a.K.L.flatMap(x => x.pub ? x.pub.r : []) : []).map(x => `${x.t}|${x.u0 === x.u1 ? fmt2(x.u0) : fmt2(x.u0) + " - " + fmt2(x.u1)}|${x.d}`)))].map(x => x.split("|")); return u.length ? `<section class="q-sec q-src"><h2>${T("مصادر أسعار السوق", "Sources of the market prices")}</h2><table class="q-table">${th([T("البائع أو المصدر", "Seller or source"), T("السعر بالدولار", "Price in USD"), T("التاريخ", "Date")], 1)}<tbody>${u.map(x => `<tr><td><bdi dir="ltr">${esc(x[0])}</bdi></td><td class="n"><bdi dir="ltr">${esc(x[1])}</bdi></td><td class="n"><bdi dir="ltr">${esc(x[2])}</bdi></td></tr>`).join("")}</tbody></table></section>` : ""; })()}${FOOT}</article>`;
  }
  function quoteHtml(X) {
    const o = docO(), en = EN(), dt = new Intl.DateTimeFormat(en ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).format(new Date()), row = (a, b, w) => `<div${w ? ` class="w${w}"` : ""}><span>${esc(a)}</span><b>${b}</b></div>`, gs = grouped(X); let n = 0;
    const line = l => `<tr><td class="c">${++n}</td><td>${esc(N(l))}${l.o.x ? `<small class="it-x">${esc(l.o.x)}</small>` : ""}</td><td class="c it-u">${esc(UN(l))}</td><td class="n">${fmt2(l.q)}</td><td class="n">${l.p != null ? fmt2(l.p) : T("بدون سعر", "No price")}</td><td class="n">${l.amt != null ? fmt2(l.amt) : ""}</td></tr>`, ft = (a, v) => `<tr><td></td><td colspan="4">${esc(a)}</td><td class="n">${fmt2(v)}</td></tr>`;
    return `<article class="q-sheet" id="it-q-sheet" dir="${en ? "ltr" : "rtl"}" lang="${en ? "en" : "ar"}" data-no-tr>${heroHtml(T("عرض سعر استرشادي", "Indicative quotation"), T("أسعار بنود محددة بدون ضرائب", "Prices of selected items, excluding taxes"))}
    <div class="q-meta">${row(T("رقم المرجع", "Reference number"), `<span class="num">${esc(docRef(X))}</span>`)}${row(T("التاريخ", "Date"), esc(dt))}${o.valid ? row(T("صلاحية العرض", "Validity"), `${esc(o.valid)} ${T("يوما", "days")}`) : ""}</div>
    <section class="q-sec it-rq"><h2>${T("بيانات الطلب", "Request details")}</h2><div class="q-grid it-qg">${E.name ? row(T("المشروع أو الطلب", "Project or request"), esc(E.name), o.to ? 3 : 6) : ""}${o.to ? row(T("مقدم إلى", "Submitted to"), esc(o.to), E.name ? 3 : 6) : ""}${row(T("موقع التسليم", "Delivery location"), esc([T("اليمن", "Yemen"), tr((locs()[+E.loc || 0] || {}).name || "")].filter(Boolean).join(SEP())))}${row(T("مستوى التسعير", "Price level"), esc(lvN()[X.lv]))}${row(T("سنة الأسعار", "Price year"), `<span class="num">${X.yr}</span>`)}</div></section>
    <section class="q-sec it-qs"><h2>${T("البنود والأسعار", "Items and prices")}</h2><table class="q-table"><thead><tr><th class="c">${T("م", "No.")}</th><th>${T("البند", "Item")}</th><th class="c it-u">${T("الوحدة", "Unit")}</th><th class="n">${T("الكمية", "Quantity")}</th><th class="n">${T("سعر الوحدة (ر.س)", "Unit price (SAR)")}</th><th class="n">${T("الإجمالي (ر.س)", "Total (SAR)")}</th></tr></thead><tbody>${gs.map(g => (gs.length > 1 ? `<tr class="grp"><td></td><td colspan="5">${esc(g.n)}</td></tr>` : "") + g.L.map(line).join("")).join("")}</tbody><tfoot>${X.cp > 0 ? ft(T("مجموع البنود", "Items subtotal"), X.sub) + ft(`${T("احتياطي", "Contingency")} ${fmt2(X.cp)}%`, X.cont) : ""}${ft(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), X.total)}</tfoot></table></section>
    <section class="q-total"><div><span>${T("القيمة الإجمالية", "Total value")}</span><strong><span class="num">${fmt(X.total)}</span> <small>${T("ريال سعودي", "SAR")}</small></strong></div><ul>${parts(X).length > 1 ? parts(X).map(a => `<li>${esc(a[0])} <span class="num">${fmt2(a[1])}</span></li>`).join("") : ""}<li>${T("ما يعادل", "Equivalent to")} <span class="num">${fmt(X.total / USD)}</span> ${T("دولار أمريكي", "USD")}</li></ul></section>
    <section class="q-sec"><h2>${T("ملاحظات على السعر", "Notes on the price")}</h2><ol class="q-basis">${basis(X).map(b => `<li>${en ? esc(b) : esc(b).replace(/\(([A-Za-z][A-Za-z0-9 ,.]{0,40})\)/g, `(<bdi class="q-lt">$1</bdi>)`)}</li>`).join("")}</ol></section>
    <footer class="q-sign"><div><span>${T("إعداد", "Prepared by")}</span><b>${o.by ? esc(o.by) : ""}</b><i></i></div><div><span>${T("مراجعة", "Reviewed by")}</span><b></b><i></i></div><div><span>${T("اعتماد", "Approved by")}</span><b></b><i></i></div></footer>
    ${FOOT}</article>`;
  }
  // the quotation takes the widest spacing that fits on one A4 page; a longer one runs on, with page numbers, and the basis, the
  // signatures and the symbol strip always stay together so the last page is never the strip alone
  const FITS = ["q-fit", "q-fit q-f1", "q-fit q-f1 q-f2"], PAGE = 281 * 96 / 25.4 - 14;
  function fitQuote(q) {
    const st = q.getAttribute("style"), c0 = q.className; q.style.cssText = "width:186mm;max-width:none;border:0;padding:0 2mm;margin:0";
    const i = FITS.findIndex(c => { q.className = `${c0} ${c}`; return q.offsetHeight <= PAGE; });
    if (st == null) q.removeAttribute("style"); else q.setAttribute("style", st);
    q.className = `${c0} ${i < 0 ? FITS[0] : FITS[i] + " q-one"}`; return { one: i >= 0, undo: () => { q.className = c0; } };
  }
  // what: "quote" prints the quotation, with the analysis after it when it is ticked; "an" prints the analysis alone
  function printQuote(what) {
    const an = what === "an", pane = $("it-p-doc"), hid = pane.hidden, w = $("it-q-wrap"); if (!last || !last.n) return; pane.hidden = false; if (an || hid) w.innerHTML = an ? anHtml(last) : quoteHtml(last) + (docO().an ? anHtml(last) : "");
    const q = $("it-q-sheet"), z = $("it-an-sheet"), f = q ? fitQuote(q) : { one: false, undo: () => {} }, one = f.one && !z, s = document.createElement("style"), t0 = document.title, ti = an ? T("تحليل السعر", "Price analysis") : T("عرض سعر", "Quotation"); if (z) z.classList.add("q-fit");
    s.textContent = `@page{size:A4 portrait;margin:11mm 12mm${one ? "" : `;@bottom-center{content:"${T("صفحة", "Page")} " counter(page) " ${T("من", "of")} " counter(pages);font:8.5pt "IBM Plex Sans Arabic",sans-serif;color:#5C6F6D;direction:${EN() ? "ltr" : "rtl"}}`}}@page:first{margin-top:5mm}`;
    document.head.appendChild(s); document.body.classList.add("print-iquote"); document.title = `${ti} ${docRef(last)}`;
    const done = () => { document.body.classList.remove("print-iquote"); f.undo(); if (z) z.classList.remove("q-fit"); s.remove(); document.title = t0; pane.hidden = hid; if (an && !hid) renderDoc(last); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); setTimeout(done, 60000);
  }
  // the analysis in Word, in Arabic like the basis of estimate of the other sections
  function anDoc() {
    try {
      const X = last, R = ANA(X), d = H().DX, b = [], ar = a => a[0], one = v => fmt2(v), title = E.name || (X.n === 1 ? X.lines[0].ar : `عدد البنود ${X.n}`), loc = (locs()[+E.loc || 0] || {}).name || "", ttl = "تحليل السعر وأساس السعر", rg = (a, z) => Math.round(a) === Math.round(z) ? fmt(a) : `من ${fmt(a)} إلى ${fmt(z)}`, L0 = ["أدنى", "متوسط", "أعلى"][X.lv];
      b.push(d.band(ttl, title)); b.push(d.facts([["عدد البنود", fmt(X.n)], ["الإجمالي بدون ضرائب", `${fmt(X.total)} ر.س`], ["مستوى التسعير", L0], ["موقع التسليم", ["اليمن", loc].filter(Boolean).join("، ")], ["سنة الأسعار", String(X.yr)], ["رقم المرجع", docRef(X)], ["التاريخ", today()]].concat(docO().by ? [["إعداد", docO().by]] : [])));
      b.push(d.h2("1. الملخص")); b.push(d.p(`${fmt(R.strong)} ريال من أصل ${fmt(R.tot)} لها سعر معلن أو عرض مورد. الباقي يؤكد بعروض الموردين.`));
      if (X.n > 1) b.push(d.table(["من أين جاءت الأسعار", "القيمة (ر.س)", "النسبة"], R.ev.map(e => [ar(e.n), fmt(e.v), `${Math.round(e.r * 100)}%`]), [5438, 2400, 1800], [1, 2]));
      b.push(d.table(["البند", "الكمية", "سعر الوحدة (ر.س)", "الإجمالي (ر.س)", "النتيجة"], R.lines.map(a => [a.l.ar, one(a.l.q), a.l.p != null ? one(a.l.p) : "بدون سعر", a.l.amt != null ? one(a.l.amt) : "", ar(a.v.n)]), [3338, 1000, 1600, 1600, 2100], [1, 2, 3]));
      if (R.ask.length) b.push(d.p(`البنود التي يبدأ بها طلب عروض الأسعار: ${R.ask.slice(0, 5).map(a => a.l.ar).join("، ")}.`));
      b.push(d.h2("2. تحليل كل بند"));
      R.lines.forEach((a, k) => { const l = a.l; b.push(d.para(`${k + 1}. ${l.ar}`, { b: 1, sz: 23, c: "257973", jc: "right", before: 160, after: 70, keep: 1 }));
        if (l.o.x) b.push(d.p(`المواصفة: ${l.o.x}`)); if (a.steps.length) b.push(d.table(["الخطوة", "المصدر أو الحساب", "القيمة (ر.س)"], a.steps.map(s => [ar(s.n), ar(s.h), s.t === "off" ? "0" : one(s.v)].map(t => s.t === "sum" ? { t, b: 1, fill: "EEF5F4" } : t)), [3738, 4100, 1800], [2]));
        if (!a.K) b.push(d.p(`من أين جاء السعر: ${ar(a.ev.n)}.`)); else if (a.ev.src.length) b.push(d.p("مصدر سعر السيارة:", { keep: 1, after: 40 })); a.ev.src.forEach(x => b.push(d.li([x.t[0], x.d].filter(Boolean).join("، ") + (x.u ? `: ${x.u}` : ""))));
        if (l.usr && l.ref != null && l.p > 0) b.push(d.p(`سعر التطبيق لنفس البند ${one(l.ref)} ر.س، والسعر المدخل ${l.p > l.ref ? "أعلى" : l.p < l.ref ? "أقل" : "مطابق"}${l.p !== l.ref ? ` بنسبة ${Math.round(Math.abs(l.p / l.ref - 1) * 100)}%` : ""}.`));
        if (a.acc) { b.push(d.p("كيف قدرنا السعر وكم هو دقيق:", { b: 1, keep: 1, after: 40 })); window.HFCE_ANALYSIS.trust(a, fmt).forEach(t => b.push(d.li(t[0]))); }
        if (a.K) b.push(d.table(["تفاصيل السيارة وتجهيزاتها", "الكمية", "القيمة (ر.س)", "مصدر السعر", "سعر السوق (ر.س)", "متوسط السوق", "النتيجة"], a.K.L.map(x => [x.c.id === "amb_veh" ? "سيارة الإسعاف مع التحويل الطبي" : x.ar, one(x.q), one(x.v), window.HFCE_ANALYSIS.EV[x.ev.k].n[0], x.pub ? rg(x.pub.lo * x.q, x.pub.hi * x.q) : "", x.pub ? fmt(x.pub.avg * x.q) : "", x.vd ? window.HFCE_ANALYSIS.brief(x)[0] : ""]).concat(a.acc ? [["المجموع قبل الاحتياطي", "", fmt(a.acc.base), "", rg(a.acc.mlo, a.acc.mhi), fmt(a.acc.mk), ""].map(t => ({ t, b: 1, fill: "EEF5F4" }))] : []), [2638, 850, 1150, 1050, 1650, 1100, 1200], [1, 2, 5]));
        if (a.pub) { b.push(d.p(`مقارنة بالسوق: ${window.HFCE_ANALYSIS.market(a, fmt)[0]}`, { keep: 1 })); b.push(d.table(["البائع أو المصدر", "السعر (دولار)", "السعر (ر.س)", "التاريخ"], a.pub.r.map(x => [x.t, x.u0 === x.u1 ? one(x.u0) : `من ${one(x.u0)} إلى ${one(x.u1)}`, rg(x.lo, x.hi), x.d]), [3638, 2200, 2200, 1600], [1, 2, 3])); if (a.pub.n) b.push(d.note(a.pub.n[0])); }
        const Q = a.quotes.filter(q => q.dv != null); if (Q.length) b.push(d.table(["عرض المورد", "التاريخ", "السعر (ر.س)", "السعر يشمل", "سعرنا مقارنة به"], Q.map(q => [q.s || "بدون اسم", q.d, one(q.p), q.net ? "المعدة فقط" : "شامل", Math.round(Math.abs(q.dv) * 100) ? `${q.dv > 0 ? "أعلى" : "أقل"} ${Math.round(Math.abs(q.dv) * 100)}%` : "مطابق"]), [3238, 1500, 1600, 1500, 1800], [1, 2, 3, 4]));
        b.push(d.p(`النتيجة: ${ar(a.v.n)}.`, { b: 1 })); });
      b.push(d.h2("3. طريقة التحليل")); window.HFCE_ANALYSIS.METH.forEach(m => b.push(d.li(m[0])));
      b.push(d.h2("4. أسس عرض السعر وافتراضاته")); basis(X).forEach(t => b.push(d.li(EN() ? tr(t) : t)));
      const src = [...new Map(R.lines.flatMap(a => (a.pub ? a.pub.r : []).concat(a.K ? a.K.L.flatMap(x => x.pub ? x.pub.r : []) : []).filter(x => x.u).map(x => [x.u, `${x.t}: ${x.u}`]))).values()]; b.push(d.h2("5. المراجع")); [`${REFS[0]}: ${REFS[2]}`, "FAR 15.404-1: https://www.acquisition.gov/far/15.404-1"].concat(src).forEach(t => b.push(d.li(t)));
      const fn = String(title).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
      H().saveBlob(d.build(b.join(""), ttl, `${ttl}، ${title}، ${docRef(X)}`), `تحليل السعر ${fn}.docx`); sayA(T("تم حفظ ملف Word", "Word file saved"));
    } catch (e) { console.error("price analysis document failed", e); sayA(T("تعذر إنشاء الملف", "Could not create the file")); }
  }
  const sayA = t => { const el = $("it-an-st"); el.textContent = t; setTimeout(() => { el.textContent = ""; }, 4000); };
  const say = (t, ms) => { const el = $("it-st"); el.textContent = t; if (ms) setTimeout(() => { el.textContent = ""; }, ms); };
  function exportXlsx() {
    const h = H(), X = last || PR(E), bl = !!docO().blank, ti = bl ? T("طلب تسعير بنود", "Request for prices") : T("عرض سعر استرشادي", "Indicative quotation"), s = h.sheetBuilder(T("عرض السعر", "Quotation"), [7, 58, 12, 12, 19, 21]), fn = t => String(t).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 90);
    try {
      h.xlBrand(s, ti, bl ? T("يملأ المورد سعر الوحدة", "The supplier enters the unit prices") : T("أسعار بنود محددة بدون ضرائب", "Prices of selected items, excluding taxes"));
      s.full([E.name, docO().to ? T("مقدم إلى ", "Submitted to ") + docO().to : "", tr((locs()[+E.loc || 0] || {}).name || ""), bl ? "" : T("مستوى ", "Level: ") + lvN()[X.lv]].filter(Boolean).join(SEP()), "subtitle", 26);
      s.full(`${T("رقم المرجع", "Reference")} ${docRef(X)}${SEP()}${T("التاريخ", "Date")} ${today()}`, "note", 20); s.blank();
      s.freeze = s.add([T("م", "No."), T("البند", "Item"), T("الوحدة", "Unit"), T("الكمية", "Quantity"), T("سعر الوحدة (ر.س)", "Unit price (SAR)"), T("الإجمالي (ر.س)", "Total (SAR)")].map(t => [t, "hdr"]), 26);
      const gs = grouped(X), am = [], ak = []; let n = 0;
      gs.forEach(g => { if (gs.length > 1) s.full(g.n, "section", 22); g.L.forEach(l => { const r = s.rows.length + 1, p = bl ? null : l.p; am.push(`F${r}`); if (!(l.c && l.c.s === "kit" && !l.usr)) ak.push(`F${r}`); s.add([[++n, "int"], [N(l) + (l.o.x ? SEP() + l.o.x : ""), "lbl"], [UN(l), "txt_c"], [l.q, "num2"], [p, "num2"], [bl || p != null ? { f: `ROUND(D${r}*E${r},2)`, v: bl ? 0 : l.amt } : null, "num2"]]); }); });
      const line = (t, f, v, b) => s.add([[null, b ? "lbl_tot" : "lbl_b"], [t, b ? "lbl_tot" : "lbl_b"], [null, b ? "lbl_tot" : "lbl_b"], [null, b ? "num_tot" : "num_b"], [null, b ? "num_tot" : "num_b"], [{ f, v: Math.round(v * 100) / 100 }, b ? "num_tot" : "num_b"]], b ? 22 : undefined), sm = am.join("+") || "0";
      if (!bl && X.cp > 0) { const a = line(T("مجموع البنود", "Items subtotal"), sm, X.sub), c = line(`${T("احتياطي", "Contingency")} ${fmt2(X.cp)}%`, `${ak.length < am.length ? "(" + ak.join("+") + ")" : "F" + a}*${X.cp}/100`, X.cont); line(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), `F${a}+F${c}`, X.total, 1); }
      else line(T("الإجمالي بدون ضرائب", "Total, excluding taxes"), sm, bl ? 0 : X.total, 1);
      if (!bl && parts(X).length > 1) { s.blank(); s.full(T("توزيع القيمة", "What the value is made of"), "section", 22); parts(X).forEach(a => s.add([[null, "lbl"], [a[0], "lbl"], [null, "lbl"], [null, "num"], [null, "num"], [Math.round(a[1] * 100) / 100, "num2"]])); }
      s.blank(); (bl ? [[T("الأسعار بالريال السعودي بدون ضرائب", "Prices in SAR excluding taxes"), E.sh === 0 ? T("بدون شحن", "without freight") : T("شاملة الشحن والتأمين والتوصيل إلى الموقع", "including freight, insurance and delivery to site"), E.ins === 0 ? T("بدون تركيب", "without installation") : T("شاملة التركيب والتشغيل والتدريب", "including installation, commissioning and training")].join(SEP()) + ".", T("يرفق المورد الكتالوج ومدة التوريد وصلاحية العرض.", "The supplier attaches the catalogue, delivery period and validity.")] : basis(X)).forEach((b, i) => s.full(`${i + 1}. ${b}`, "note", b.length > 110 ? 34 : 20));
      h.xlFoot(s);
      const sh = [s];
      if (!bl && docO().an) { const R = ANA(X), z = h.sheetBuilder(T("تحليل السعر", "Price analysis"), [40, 46, 18, 46, 20]); h.xlBrand(z, T("تحليل السعر وأساسه", "Price analysis and basis"), T("كيف جاء سعر كل بند، ومقارنته بأسعار السوق", "How each price came, and its comparison with published prices")); z.blank();
        R.lines.forEach((a, k) => { z.full(`${k + 1}. ${N(a.l)}`, "section", 22); z.add([T("الخطوة", "Step"), T("المصدر أو الحساب", "Source or calculation"), T("القيمة (ر.س)", "Value (SAR)"), T("من أين جاء السعر", "Where the price comes from"), T("النتيجة", "Result")].map(t => [t, "hdr"]), 24);
          a.steps.forEach((x, i) => { const st = x.t === "sum"; z.add([[P(x.n), st ? "lbl_tot" : "lbl"], [P(x.h), st ? "lbl_tot" : "txt"], [Math.round(x.v * 100) / 100, st ? "num_tot" : "num2"], [i ? null : a.K ? T("مكتوب بجانب كل جزء", "Written beside each part") : evTxt(a), st ? "lbl_tot" : "txt"], [i ? null : P(a.v.n), st ? "lbl_tot" : "txt"]], i ? undefined : 34); });
          if (a.pub) a.pub.r.forEach(x => z.add([[T("سعر معلن في السوق", "Published market price"), "lbl"], [x.t, "txt"], [Math.round(x.lo), "num2"], [x.u, "txt"], [Math.round(x.hi), "num2"]], 30)); z.blank(); });
        z.full(T("في صفوف سعر السوق: العمود الثالث أقل سعر بالريال، والأخير أعلى سعر.", "In the market price rows, the third column is the lowest price in SAR and the last is the highest."), "note", 20); h.xlFoot(z); sh.push(z); }
      const rep = (window.__trReport || (x => x))({ filename: `${fn(ti + (E.name ? " " + E.name : ""))} ${today()}.xlsx`, title: ti, sheets: sh }); h.saveBlob(h.XL.build(rep), rep.filename); say(T("تم حفظ ملف Excel", "Excel file saved"), 4000);
    } catch (e) { console.error("item quotation export failed", e); say(T("تعذر إنشاء الملف", "Could not create the file"), 4000); }
  }

  // ---------------------------------------------------------------- saved quotations, in the account like the projects of the other sections
  const pjSay = (m, err) => { const s = $("it-prj-st"); s.textContent = m || ""; s.classList.toggle("err", !!err); }, pjErr = e => tr(H().prjErr ? H().prjErr(e) : "تعذر تنفيذ العملية.");
  async function pjCall(fn, a) { if (!window.__rpc) throw Object.assign(new Error("no session"), { code: "no_session" }); if (navigator.onLine === false) throw Object.assign(new Error("offline"), { code: "offline" }); return window.__rpc(fn, a); }
  async function pjLoad() {
    try { const r = await pjCall("list_my_projects"); PJ = Array.isArray(r) ? r.filter(p => p.sector === "items") : []; pjLoaded = true; $("it-prj-off").hidden = true; } catch (e) { PJ = []; pjLoaded = false; const o = $("it-prj-off"); o.hidden = false; o.textContent = pjErr(e); }
    if (pjCur && pjLoaded && !PJ.some(p => Number(p.id) === pjCur.id)) { pjCur = null; save(); render(); } pjDraw();
  }
  function pjDraw() {
    const df = new Intl.DateTimeFormat(EN() ? "en-GB" : "ar-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" }), day = v => { try { return df.format(new Date(v)); } catch (e) { return ""; } };
    $("it-prj-rows").innerHTML = PJ.length ? PJ.map(p => { const id = Number(p.id); return `<tr class="${pjCur && pjCur.id === id ? "open" : ""}"><td>${esc(p.name || "")}</td><td class="n">${fmt(p.units)}</td><td class="n">${fmt(p.total)}</td><td>${esc(day(p.updated_at))}</td><td><div class="acts"><button type="button" class="btn" data-ipj="open" data-id="${id}">${T("فتح", "Open")}</button><button type="button" class="btn ghost" data-ipj="ren" data-id="${id}">${T("إعادة تسمية", "Rename")}</button><button type="button" class="btn ghost" data-ipj="del" data-id="${id}">${T("حذف", "Delete")}</button></div></td></tr>`; }).join("") : `<tr><td colspan="5" class="hint">${pjLoaded ? T("لا توجد عروض محفوظة بعد. احفظ العرض الحالي من الأعلى.", "No saved quotations yet. Save the current one above.") : ""}</td></tr>`;
    $("it-prj-upd").hidden = !pjCur; $("it-prj-cur").textContent = pjCur ? T("العرض المفتوح: ", "Open quotation: ") + pjCur.name : "";
  }
  const nameOk = n => n && n.length <= 120 ? n : (pjSay(T("اكتب اسما للعرض لا يزيد على 120 حرفا.", "Enter a name of up to 120 characters."), true), "");
  async function pjRun(f) { if (pjBusy) return; pjBusy = true; try { await f(); } catch (e) { pjSay(/bad_inputs/.test(e && e.message) ? T("تعذر فتح العرض لأن بياناته لا تتوافق مع هذا الإصدار.", "The quotation could not be opened because its data does not match this version.") : pjErr(e), true); } pjBusy = false; }
  const pjSave = asNew => { if (!asNew && !pjCur) return; const name = nameOk($("it-prj-name").value.trim()); if (!name) return; if (!E.L.length) return pjSay(T("أضف بندا واحدا على الأقل قبل الحفظ.", "Add at least one item before saving."), true); pjSay(T("جار الحفظ…", "Saving…"));
    return pjRun(async () => { const at = JSON.stringify(E), X = PR(E), r = await pjCall("save_my_project", { p_id: asNew ? null : pjCur.id, p_name: name, p_inputs: JSON.parse(at), p_totals: { v: 1, sector: "items", type: "تسعير بنود محددة", typeEn: "Selected items", unit: "بند", units: X.n, area: 0, cls: 2, gap: X.gap, total: Math.round(X.total) }, p_changes: null });
      pjCur = { id: Number(r && r.id), name, s: at }; save(); render(); pjSay(T("تم حفظ العرض.", "Quotation saved.")); await pjLoad(); }); };
  function pjAct(act, id) {
    const p = PJ.find(x => Number(x.id) === id); if (!p) return;
    if (act === "open") { if (dirty() && !confirm(T("فتح العرض يستبدل البنود الحالية، وفيها تعديلات غير محفوظة. هل تريد المتابعة؟", "Opening the quotation replaces the current items, which have unsaved changes. Continue?") + "\n\n" + p.name)) return;
      return pjRun(async () => { const r = await pjCall("get_my_project", { p_id: id }); if (!good(r && r.inputs)) throw new Error("bad_inputs"); E = Object.assign(fresh(), r.inputs); pjCur = { id, name: r.name, s: JSON.stringify(E) }; save(); pjSay(""); renderList(); tab("calc"); }); }
    if (act === "ren") { const v = prompt(T("الاسم الجديد:", "New name:"), p.name); if (v == null) return; const name = nameOk(v.trim()); if (!name) return; return pjRun(async () => { await pjCall("rename_my_project", { p_id: id, p_name: name }); if (pjCur && pjCur.id === id) { pjCur.name = name; $("it-prj-name").value = name; save(); render(); } pjSay(T("تمت إعادة التسمية.", "Renamed.")); await pjLoad(); }); }
    if (act === "del" && confirm(T("حذف هذا العرض نهائيا؟ لا يمكن التراجع عن الحذف.", "Delete this quotation permanently? This cannot be undone.") + "\n\n" + p.name)) return pjRun(async () => { await pjCall("delete_my_project", { p_id: id }); if (pjCur && pjCur.id === id) { pjCur = null; save(); render(); } pjSay(T("تم حذف العرض.", "Quotation deleted.")); await pjLoad(); });
  }

  // ---------------------------------------------------------------- events
  const LIMQ = 1e7, MAXL = 100;
  function changed(list) { save(); if (list) renderList(); render(); }
  // the lines are drawn after the focus has moved, back to the same cell, so typing in the next cell is not lost
  function lineChanged() { save(); setTimeout(() => { const a = document.activeElement, k = a && a.dataset && a.dataset.itl, i = k && a.dataset.i, typed = k && a.value !== a.defaultValue, v = k ? a.value : ""; render(); const n = k && $("it-lines").querySelector(`[data-itl="${k}"][data-i="${i}"]`); if (n) { n.focus({ preventScroll: true }); if (typed) { n.value = v; } } }, 0); }
  function bind() {
    const root = $("itp"); let tm = 0;
    root.addEventListener("input", e => { if (e.target.id === "it-q") { clearTimeout(tm); tm = setTimeout(() => { Q = e.target.value; renderList(); $("it-list").scrollTop = 0; }, 120); } });
    root.addEventListener("change", e => {
      const t = e.target, d = t.dataset;
      if (t.id === "it-g") { G = t.value; renderList(); $("it-list").scrollTop = 0; return; }
      if (d.itlv != null) { E.lv = +t.value; return changed(true); }
      if (d.itop) { E[d.itop] = t.checked ? 1 : 0; const k = d.itop; changed(true); const n = $("it-set").querySelector(`[data-itop="${k}"]`); if (n) n.focus({ preventScroll: true }); return; }
      if (d.itk) { const by = A().baseYear, v = t.value === "" ? "" : num(t.value); E[d.itk] = d.itk === "loc" ? +t.value : v === "" ? "" : d.itk === "year" ? Math.min(by + 15, Math.max(by, Math.round(v))) : Math.min(d.itk === "sp" ? 200 : 50, Math.max(0, v)); return changed(d.itk !== "cont"); }
      if (d.itv) { const o = E.L[+d.i], q = o && (o.v || [])[+d.q]; if (!q) return; q[d.itv] = d.itv === "p" ? (t.value === "" ? "" : Math.min(1e10, Math.max(0, num(t.value)))) : t.value.trim().slice(0, 160); return anChanged(); }
      if (t.id === "it-an-add") { if (t.checked) docO().an = 1; else delete docO().an; return changed(); }
      if (t.id === "it-blank") { if (t.checked) docO().blank = 1; else delete docO().blank; return changed(); }
      if (d.ito) { const v = t.type === "number" ? (t.value === "" ? "" : Math.min(365, Math.max(1, Math.round(+t.value) || 1))) : t.value.trim().slice(0, 200); if (d.ito === "name") E.name = v; else if (v === "") delete docO()[d.ito]; else docO()[d.ito] = v; return changed(); }
      if (d.itl) { const o = E.L[+d.i]; if (!o) return; o[d.itl] = d.itl === "q" || d.itl === "p" ? (t.value === "" ? "" : Math.min(d.itl === "q" ? LIMQ : 1e10, Math.max(0, num(t.value)))) : t.value.trim().slice(0, 240); return lineChanged(); }
    });
    root.addEventListener("submit", e => e.preventDefault());
    root.addEventListener("toggle", e => { const i = e.target.dataset && e.target.dataset.ita; if (i != null) { if (e.target.open) OPN.add(+i); else OPN.delete(+i); } }, true);
    root.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (b.hasAttribute("data-it-back")) { close(); window.__hubShow && window.__hubShow(); return; } if (b.hasAttribute("data-it-out")) { $("btn-logout").click(); return; }
      if (d.itab) return tab(d.itab);
      if (d.itAdd) { const i = E.L.findIndex(l => l.k === d.itAdd); if (i >= 0) E.L.splice(i, 1); else if (E.L.length < MAXL) E.L.push({ k: d.itAdd, q: 1, p: "", s: "", d: "", x: "" }); const y = $("it-list").scrollTop; changed(true); $("it-list").scrollTop = y; const n = $("it-list").querySelector(`[data-it-add="${d.itAdd}"]`); if (n) n.focus({ preventScroll: true }); return; }
      if (b.hasAttribute("data-it-own")) { if (E.L.length < MAXL) E.L.push({ n: Q.trim().slice(0, 160), u: "", q: 1, p: "", s: "", d: "", x: "" }); changed(); const n = $("it-lines").querySelector(`[data-itl="n"][data-i="${E.L.length - 1}"]`); if (n) n.focus(); return; }
      if (d.itAn != null) { OPN.clear(); OPN.add(+d.itAn); tab("an"); const x = $("it-an-b").querySelector(`[data-ita="${d.itAn}"]`); if (x) x.scrollIntoView({ block: "start" }); return; }
      if (d.itQadd != null) { const o = E.L[+d.itQadd]; if (!o) return; o.v = (Array.isArray(o.v) ? o.v : []).concat({ s: "", p: "", d: "", b: "" }).slice(0, 5); OPN.add(+d.itQadd); changed(); const n = $("it-an-b").querySelector(`[data-itv="s"][data-i="${d.itQadd}"][data-q="${o.v.length - 1}"]`); if (n) n.focus(); return; }
      if (d.itQdel != null) { const o = E.L[+d.itQdel]; if (o && o.v) { o.v.splice(+d.q, 1); if (!o.v.length) delete o.v; } return changed(); }
      if (d.itUse != null) { const o = E.L[+d.itUse], q = o && (o.v || [])[+d.q]; if (!q || !(num(q.p) > 0)) return; o.p = num(q.p); o.s = q.s || ""; o.d = q.d || ""; if (q.b === "n") o.b = "n"; else delete o.b; return changed(); }
      if (d.itDel != null) { OPN.clear(); E.L.splice(+d.itDel, 1); return changed(true); }
      if (b.id === "it-clear") { if (!confirm(T("بدء عرض جديد؟ تمسح البنود الحالية وبيانات العرض.", "Start a new quotation? This clears the current items and details."))) return; E = fresh(); pjCur = null; $("it-prj-name").value = ""; return changed(true); }
      if (b.id === "it-ango") return tab("an"); if (b.id === "it-go") return tab("doc"); if (d.itout) return d.itout === "xlsx" ? exportXlsx() : d.itout === "word" ? anDoc() : printQuote(d.itout);
      if (b.id === "it-prj-new") return pjSave(true); if (b.id === "it-prj-upd") return pjSave(false); if (d.ipj) return pjAct(d.ipj, Number(d.id));
    });
  }
  const TABS = ["calc", "an", "doc", "prj"];
  // as for the lines: the analysis is drawn again after the focus has moved, back to the same cell
  function anChanged() { save(); setTimeout(() => { const a = document.activeElement, d = a && a.dataset, k = d && d.itv, typed = k && a.value !== a.defaultValue, v = k ? a.value : ""; render(); const n = k && $("it-an-b").querySelector(`[data-itv="${k}"][data-i="${d.i}"][data-q="${d.q}"]`); if (n) { n.focus({ preventScroll: true }); if (typed) n.value = v; } }, 0); }
  function tab(t) {
    TAB = TABS.includes(t) ? t : "calc"; document.querySelectorAll("#itp [data-itab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.itab === TAB))); TABS.forEach(k => { $("it-p-" + k).hidden = k !== TAB; }); render(); $("itp").scrollTop = 0;
    if (TAB === "prj") { if (!$("it-prj-name").value) $("it-prj-name").value = (pjCur ? pjCur.name : E.name || (last.lines[0] ? N(last.lines[0]) : "")).slice(0, 120); pjDraw(); pjLoad(); }
  }
  function open() {
    if (!H() || !$("itp") || !A()) return false; CT = catalogue(A(), D()); CX = Object.fromEntries(CT.map(c => [c.k, c])); if (!E) E = load(); if (!bound) { bind(); bound = true; }
    renderForm(); tab(TAB); $("itp").hidden = false; document.body.classList.add("hub-open"); try { sessionStorage.setItem("hcp-sector", "items"); } catch (e) {} window.scrollTo(0, 0); $("itp").scrollTop = 0; return true;
  }
  function close() { const r = $("itp"); if (r) r.hidden = true; document.body.classList.remove("hub-open"); try { sessionStorage.removeItem("hcp-sector"); } catch (e) {} }
  window.__itemsOpen = open; window.__itemsClose = close; window.__itemsState = () => ({ E, X: last, CT });
})();
