/* Price analysis of the chosen items: how each unit price was built, what evidence it rests on, and how it compares with published
   prices and supplier quotations. It reads the prices of the application and never changes them. The published prices used for the
   comparison (data.pubp) are read from the protected data, each with its source, link and date. */
(function () {
  "use strict";
  const USD = 3.75, num = v => { const n = Number(v); return isFinite(n) ? n : 0; }, rp = v => v >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
  // the kind of evidence behind a price, from the strongest to the weakest; s: a published source or a dated quotation stands behind it
  const EV = {
    quote: { n: ["عرض مورد بمصدره وتاريخه", "Supplier quotation with source and date"], b: ["عرض مورد", "Quotation"], s: 1 }, pub: { n: ["سعر منشور", "Published price"], b: ["سعر منشور", "Published price"], s: 1 }, guide: { n: ["دليل تكلفة منشور", "Published cost guide"], s: 1 },
    drv: { n: ["مشتق من مصدر منشور", "Derived from a published source"], s: 1 }, ref: { n: ["سعر مرجعي يؤكد بعرض سعر", "Reference price, to be confirmed with a quotation"], b: ["سعر مرجعي", "Reference price"] },
    est: { n: ["تقدير الفريق، يستبدل بعرض مورد", "Team estimate, to be replaced by a quotation"], b: ["تقدير الفريق", "Team estimate"] }, usr: { n: ["سعر مدخل بدون مصدر أو تاريخ", "Entered price without source or date"] }
  };
  const EVO = Object.keys(EV);
  // the devices of an ambulance priced from the equipment library; the vehicle comes from a published price, the rest is estimated
  const AMB_LIB = ["amb_spl", "amb_bvm", "amb_vent", "amb_sucf", "amb_sucp", "amb_aed", "amb_mon", "amb_spo2", "amb_glu"], RDK = { pub: "pub", est: "drv", cal: "drv", for: "drv", quote: "quote", award: "quote" };
  const wkEv = c => [c === 1 ? "دليل تكلفة منشور" : c === 2 ? "تكلفة الأنظمة في دليل AECOM 2024 موزعة على البنود بالكميات" : "تقدير الفريق معاير على أسعار الأدلة المنشورة", c === 1 ? "Published cost guide" : c === 2 ? "System costs in the AECOM 2024 guide, distributed over the items by quantity" : "Team estimate calibrated on the published guides"];

  // evidence of one item of the catalogue: { k, n: name, src: [{ t, u, d }] }
  function evidence(c, A, D) {
    const e = (k, n, src) => ({ k, n: n || EV[k].n, src: src || [] });
    if (c.s === "eq") {
      if (c.id === "amb_veh") return e("pub", null, [{ t: ["Infinity Chassis، صفحة أسعار سيارات الإسعاف، سعر تسليم المصنع", "Infinity Chassis, ambulance price page, ex-works"], u: "https://infinitychassis.com/en/toyota-land-cruiser-ambulance-price/", d: "2026" }]);
      return e(c.id.startsWith("amb_") && !AMB_LIB.includes(c.id) ? "est" : "ref");
    }
    if (c.s === "wk") { const W = (A && A.works) || {}, k = (W.cat || {})[c.id], s = (W.src || {})[c.id]; if (k === 1 || (!k && s)) return e("guide", null, s ? [{ t: [s, String(s).replace(/؛/g, ";").replace(/[\u0600-\u06FF].*$/, "").replace(/[،(\s]+$/, "")], u: "", d: "" }] : []);
      const n = wkEv(k); return e(k === 2 ? "drv" : "est", [n[0], n[1]]); }
    if (c.s === "rd") { const R = window.HFCE_ROADS, it = D.roads.rate.it[c.id], v = R.EV[it[3]]; return e(RDK[it[3]] || "ref", v ? [v.ar, v.en] : null); }
    if (c.s === "dv") { const it = D.dev.rate.it[c.id], v = (D.dev.kind || {})[it[3]], s = it[4] != null && (D.dev.src || [])[it[4]]; return e(["pub", "drv"].includes(it[3]) ? it[3] : "ref", v, s ? [{ t: [s[0], s[1]], u: s[2], d: s[3] }] : []); }
    return e("ref");
  }

  // the build-up of the application price: rows of { t: base | mul | add | off | sum, n: name, h: how, v: value after the step or the added amount }
  function steps(l, E, A, D, ixs) {
    const I = window.HFCE_ITEMS, c = l.c, out = [], f2 = v => (Math.round(v * 100) / 100).toLocaleString("en-US"), f3 = v => (Math.round(v * 1000) / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });
    const base = (n, h, v) => out.push({ t: "base", n, h, v }), mul = (n, k, v, h) => { if (Math.abs(k - 1) > 1e-6) out.push({ t: "mul", n, h: [`× ${f3(k)}${h ? "، " + h[0] : ""}`, `× ${f3(k)}${h ? ", " + h[1] : ""}`], v }); };
    const by = num(A.baseYear), yr = Math.max(by, num(E.year) || by), YE = (A.countries || []).find(x => x.id === "YE") || {}, loc = (YE.locations || [])[+E.loc || 0] || {}, lf = num(loc.f) || 1, lv = [0, 1, 2].includes(+E.lv) ? +E.lv : 1, LV = [["أدنى", "low"], ["متوسط", "medium"], ["أعلى", "high"]][lv];
    const yearN = [`تحديث السعر إلى سنة ${yr}`, `Price update to ${yr}`], lvN = [`مستوى التسعير ${LV[0]}`, `Price level: ${LV[1]}`], at = [`المستوى المتوسط، أسعار ${by}`, `Medium level, ${by} prices`];
    const parts = b => { if (!l.sh) return; const sp = E.sp === "" || E.sp == null ? l.sh.s : Math.min(200, Math.max(0, num(E.sp))), no = ["غير مشمول حسب الخيار", "Left out by the option"], pc = v => [`${f2(v)}% من سعر المعدة`, `${f2(v)}% of the equipment price`], fr = ["الشحن والتأمين والتوصيل إلى الموقع", "Freight, insurance and delivery to site"];
      out.push(E.sh === 0 ? { t: "off", n: fr, h: no, v: 0 } : { t: "add", n: fr, h: pc(sp), v: b.s });
      if (l.sh.i > 0) { const ins = ["التركيب والتشغيل والتدريب الأولي", "Installation, commissioning and initial training"]; out.push(E.ins === 0 ? { t: "off", n: ins, h: no, v: 0 } : { t: "add", n: ins, h: pc(l.sh.i), v: b.i }); } };
    if (l.usr) {
      const so = [l.o.s, l.o.d].filter(Boolean).join("، "); base(l.nt ? ["سعر المعدة المدخل", "Entered equipment price"] : ["السعر المدخل", "Entered price"], so ? [so, so] : ["بدون مصدر أو تاريخ", "No source or date"], num(l.o.p)); if (l.nt && l.br) parts(l.br);
    } else if (c && l.p != null) {
      if (c.s === "kit") {
        const K = kit(c.id, lv, E, A, D, ixs), n = K.L.length - 1, b = K.v - K.d, own = !(E.sp === "" || E.sp == null), s = E.sh === 0 ? 0 : own ? b * Math.min(200, Math.max(0, num(E.sp))) / 100 : K.d, fr = ["النقل والتأمين والتخليص والتسليم في المحافظة", "Transport, insurance, clearance and delivery in the governorate"], w = (b + s) * (1 + K.cont);
        base(["المركبة والتجهيزات حسب القائمة", "Vehicle and equipment, as listed"], [`مجموع ${n} بندا، مستوى ${LV[0]}، أسعار ${by}`, `Sum of ${n} items, ${LV[1]} level, ${by} prices`], rp(b));
        out.push(E.sh === 0 ? { t: "off", n: fr, h: ["غير مشمول حسب الخيار", "Left out by the option"], v: 0 } : { t: "add", n: fr, h: own ? [`${f2(E.sp)}% من سعر المركبة والتجهيزات`, `${f2(E.sp)}% of the vehicle and equipment`] : ["مبلغ مقطوع للسيارة", "Lump sum per vehicle"], v: rp(s) });
        if (K.cont > 0) out.push({ t: "add", n: ["احتياطي التوريد", "Supply contingency"], h: [`${f2(K.cont * 100)}% من المجموع`, `${f2(K.cont * 100)}% of the sum`], v: rp((b + s) * K.cont) });
        if (Math.abs(K.k - 1) > 1e-6) out.push({ t: "add", n: yr > by ? yearN : ["تحديث الأسعار بالمؤشر الرسمي", "Update by the official index"], h: [`× ${K.k.toLocaleString("en-US", { maximumFractionDigits: 4 })}، مؤشر أسعار الأجهزة الطبية${yr > by ? " والتصعيد السنوي" : ""}`, `× ${K.k.toLocaleString("en-US", { maximumFractionDigits: 4 })}, medical equipment price index${yr > by ? " and yearly escalation" : ""}`], v: rp(l.p - w) });
      }
      else if (c.s === "eq" || c.s === "ed") {
        const m = I.unit(c, 1, Object.assign({}, E, { year: "" }), A, D, ixs), k = l.sh ? 1 + (l.sh.s + l.sh.i) / 100 : 1, a = I.unit(c, lv, Object.assign({}, E, { year: "" }), A, D, ixs), b = I.unit(c, lv, E, A, D, ixs);
        base(l.sh ? ["السعر المرجعي للمعدة", "Reference price of the equipment"] : c.id === "amb_veh" ? ["سعر المركبة مع التحويل الطبي", "Vehicle with the medical conversion"] : ["السعر المرجعي للوحدة", "Reference unit price"], c.id === "amb_veh" ? [`${f2(m / USD)} دولار × ${USD}، تسليم المصنع`, `USD ${f2(m / USD)} × ${USD}, ex-works`] : at, rp(m / k));
        mul(lvN, a / m, rp(a / k)); mul(yearN, b / a, rp(b / k)); if (l.br && l.sh) parts(l.br);
      } else if (c.s === "wk") {
        const W = A.works || {}, g = num((W.gs || {})[c.id]), r = num(W.rates[c.id][lv]), b = I.unit(c, lv, E, A, D, ixs);
        if (g > 0) { base(["السعر في السعودية", "Price in Saudi Arabia"], [`أدلة التكلفة، أسعار ${W.baseYear || by}`, `Cost guides, ${W.baseYear || by} prices`], g); const yf = num(((W.yf || {}).f || [])[lv]), rg = r / g; mul([`معامل اليمن، مستوى ${LV[0]}`, `Yemen factor, ${LV[1]} level`], yf > 0 && Math.abs(rg / yf - 1) < 0.01 ? yf : rg, rp(r), ["منهجية AACE لمعاملات المواقع", "AACE location factor method"]); }
        else base(["السعر المرجعي للوحدة", "Reference unit price"], [`مستوى ${LV[0]}، أسعار ${by}`, `${LV[1]} level, ${by} prices`], rp(r));
        mul(["معامل موقع المشروع", "Location factor of the project"], lf, rp(r * lf), [loc.name || "", (window.__trText || (x => x))(loc.name || "")]); mul(yearN, b / (r * lf), b);
      } else if (c.s === "rd") {
        const R = D.roads.rate, v = num(R.it[c.id][lv]), k = R.loc > 0 ? lf / R.loc : 1, b = I.unit(c, lv, E, A, D, ixs);
        base(["السعر المرجعي للوحدة", "Reference unit price"], [`مستوى ${LV[0]}، أسعار ${R.base || by}`, `${LV[1]} level, ${R.base || by} prices`], rp(v)); mul(["معامل موقع المشروع", "Location factor of the project"], k, rp(v * k), [loc.name || "", (window.__trText || (x => x))(loc.name || "")]); mul(["التحديث بمؤشرات الأسعار", "Update by the price indices"], b / (v * k), b);
      } else {
        const v = num(D.dev.rate.it[c.id][lv]), k = c.f.includes("l") ? lf : 1, b = I.unit(c, lv, E, A, D, ixs), n = l.sh ? 1 + (l.sh.s + l.sh.i) / 100 : 1;
        base(l.sh ? ["السعر المرجعي للمعدة", "Reference price of the equipment"] : ["السعر المرجعي للوحدة", "Reference unit price"], [`مستوى ${LV[0]}، ${f2(v)} دولار × ${USD}${l.sh ? " بعد فصل الشحن والتركيب" : ""}`, `${LV[1]} level, USD ${f2(v)} × ${USD}${l.sh ? ", with freight and installation taken out" : ""}`], rp(v * USD / n));
        mul(["معامل موقع المشروع", "Location factor of the project"], k, rp(v * USD * k / n), [loc.name || "", (window.__trText || (x => x))(loc.name || "")]); mul(["التحديث بمؤشرات الأسعار", "Update by the price indices"], b / (v * USD * k), rp(b / n)); if (l.br && l.sh) parts(l.br);
      }
    }
    if (l.p != null) out.push({ t: "sum", n: ["سعر الوحدة", "Unit price"], h: ["", ""], v: l.p }); return out;
  }

  // a set priced as one item: the equipped ambulance, with the vehicle and the devices of its bill. del is the transport line. Its price
  // is the one of the ambulance calculator: the bill, the supply contingency, then the official index and the escalation
  const KITS = { amb: { d: "ambv", del: "amb_del" } };
  function kit(id, lv, E, A, D, ixs) {
    const B = window.HFCE_BOQ, K = KITS[id], R = K && B && B.D[K.d]; if (!R) return null;
    const L = R[3].filter(r => B.I[r[0]] && num(B.I[r[0]][3]) > 0).map(r => { const c = { s: "eq", id: r[0], g: "eq.amb", f: "", ar: B.I[r[0]][0], en: B.I[r[0]][1] }, p = window.HFCE_ITEMS.unit(c, lv, Object.assign({}, E, { year: "" }), A, D, ixs); return { c, ar: c.ar, en: c.en, q: r[1], p, v: p * r[1], ev: evidence(c, A, D) }; });
    const v = L.reduce((a, l) => a + l.v, 0), d = L.filter(l => l.c.id === K.del).reduce((a, l) => a + l.v, 0); return v - d > 0 && L.some(l => l.c.id === "amb_veh") ? (() => { const by = num(A.baseYear), yr = Math.max(by, num(E.year) || by), IX = ixs ? ixs(A) : { on: 0 }, cont = num(((A.scope || {}).cont || [])[0]), k = (IX.on ? num(IX.med) || 1 : 1) * Math.pow(1 + num(A.esc), Math.max(0, yr - (IX.on ? Math.floor(IX.y) : by))); return { L, v, d, cont, k, p: v * (1 + cont) * k }; })() : null;
  }

  // published prices of an item in SAR, against the equipment price before freight and installation. d: distance from the range
  function published(id, bare, D) {
    const P = ((D || {}).pubp || {}).it || {}, p = P[id]; if (!p || !Array.isArray(p.r) || !p.r.length) return null;
    const r = p.r.map(x => ({ t: x[0], lo: num(x[1]) * USD, hi: num(x[2]) * USD, u0: num(x[1]), u1: num(x[2]), u: x[3] || "", d: x[4] || D.pubp.at || "" })), lo = Math.min(...r.map(x => x.lo)), hi = Math.max(...r.map(x => x.hi));
    return { r, lo, hi, n: p.n || null, bare, d: !(bare > 0) ? null : bare < lo ? bare / lo - 1 : bare > hi ? bare / hi - 1 : 0 };
  }
  const TAG = { ok: "ok", mid: "mid", bad: "bad", na: "na" }, pcAr = d => `${Math.round(Math.abs(d) * 100)}%`;
  // the judgement: supplier quotations first, then the published range, then the source of the price itself
  function verdict(a) {
    const lim = d => Math.abs(d) <= 0.15 ? "ok" : Math.abs(d) <= 0.3 ? "mid" : "bad";
    if (a.q) { const d = a.q.d, t = lim(d); return { t, st: t === "ok" ? "in" : "rev", n: t === "ok" ? ["متسق مع عروض الموردين", "Consistent with the quotations"] : d > 0 ? [`أعلى من عروض الموردين بنسبة ${pcAr(d)}`, `${pcAr(d)} above the quotations`] : [`أقل من عروض الموردين بنسبة ${pcAr(d)}`, `${pcAr(d)} below the quotations`] }; }
    if (a.pub && a.pub.d != null) { const d = a.pub.d, t = lim(d); return { t, st: t === "ok" ? "in" : "rev", n: d === 0 ? ["داخل نطاق الأسعار المنشورة", "Within the published prices"] : t === "ok" ? ["قريب من نطاق الأسعار المنشورة", "Close to the published prices"] : d > 0 ? [`أعلى من المنشور بنسبة ${pcAr(d)}`, `${pcAr(d)} above the published prices`] : [`أقل من المنشور بنسبة ${pcAr(d)}`, `${pcAr(d)} below the published prices`] }; }
    if (a.l.p == null) return { t: "bad", st: "need", n: ["بدون سعر", "No price"] };
    if (EV[a.ev.k].s) return { t: "ok", st: "src", n: ["له مصدر، ولا توجد مقارنة مستقلة", "Has a source, no independent comparison"] };
    return { t: "na", st: "need", n: ["يحتاج عرض مورد", "Needs a supplier quotation"] };
  }

  // the analysis of a priced list (the result of HFCE_ITEMS.price)
  function analyse(X, E, A, D, ixs) {
    const I = window.HFCE_ITEMS, by = {}, lines = X.lines.map(l => {
      const c = l.c, K = c && c.s === "kit" && !l.usr ? kit(c.id, X.lv, E, A, D, ixs) : null, ev = l.usr ? { k: l.ok ? "quote" : "usr", n: EV[l.ok ? "quote" : "usr"].n, src: [] } : c ? (K ? null : evidence(c, A, D)) : { k: "usr", n: ["بند مضاف بدون سعر", "Added item without a price"], src: [] };
      // the same scope on both sides: the equipment alone, and the price with freight and installation
      const off = Object.assign({}, E, { sh: 0, ins: 0, sp: "" }), on = Object.assign({}, E, { sh: 1, ins: 1, sp: "" }), full = l.usr ? (l.nt ? (I.options(num(l.o.p), l.sh, on, 1) || {}).p : num(l.o.p)) : c && l.ref != null ? (I.options(l.full, l.sh, on) || {}).p : null, bare = l.usr && l.nt ? num(l.o.p) : full > 0 ? (l.sh ? I.options(full, l.sh, off).p : full) : null;
      const cmp = K ? { full: K.v, bare: K.v - K.d } : { full, bare };   // the set is compared before its contingency and update
      const a = { l, K, ev, steps: steps(l, E, A, D, ixs), full: cmp.full, bare: cmp.bare, pub: c && c.s !== "wk" && c.s !== "rd" ? published(c.s === "kit" ? "kit_" + c.id : c.id, cmp.bare, D) : null, q: null };
      if (K) { const s = {}; K.L.forEach(x => { s[x.ev.k] = (s[x.ev.k] || 0) + (x.c.id === KITS[c.id].del && E.sh === 0 ? 0 : x.v); }); const t = Object.values(s).reduce((p, v) => p + v, 0) || 1; a.mix = EVO.filter(k => s[k] > 0).map(k => ({ k, r: s[k] / t })); const w = a.mix.slice().sort((p, q) => q.r - p.r)[0]; a.ev = { k: w.k, n: ["حسب بنود القائمة", "By the listed items"], src: K.L.filter(x => x.ev.src.length).flatMap(x => x.ev.src) }; }
      const Q = (Array.isArray(l.o.v) ? l.o.v : []).map((q, i) => { const p = num(q.p), n = !!(q.b === "n" && l.sh), m = n ? cmp.bare : cmp.full; return { i, s: q.s || "", d: q.d || "", b: q.b || "", p: q.p, net: n, dv: p > 0 && m > 0 ? m / p - 1 : null }; }), G = Q.filter(q => q.dv != null); a.quotes = Q;
      if (G.length) { const mean = G.reduce((s, q) => s + 1 / (1 + q.dv), 0) / G.length; a.q = { n: G.length, d: 1 / mean - 1 }; }
      a.v = verdict(a); (a.mix || [{ k: a.ev.k, r: 1 }]).forEach(m => { const b = by[m.k] = by[m.k] || { n: 0, v: 0 }; b.n++; b.v += (l.amt || 0) * m.r; }); return a; });
    const tot = lines.reduce((s, a) => s + (a.l.amt || 0), 0) || 0, ev = EVO.filter(k => by[k]).map(k => ({ k, n: EV[k].n, c: by[k].n, v: by[k].v, r: tot > 0 ? by[k].v / tot : 0 }));
    return { lines, ev, strong: ev.filter(e => EV[e.k].s).reduce((s, e) => s + e.r, 0), n: { in: lines.filter(a => a.v.st === "in").length, rev: lines.filter(a => a.v.st === "rev").length, need: lines.filter(a => a.v.st === "need").length, src: lines.filter(a => a.v.st === "src").length },
      // what to ask suppliers for first: the largest values without a published source, a quotation or a price inside the published range
      ask: lines.filter(a => a.v.st === "need" || a.v.st === "rev").sort((a, b) => (b.l.amt || 0) - (a.l.amt || 0)) };
  }

  // how the analysis is made, for the page and the documents
  const METH = [["تحليل السعر يقارن السعر بعروض أسعار أخرى وبقوائم الأسعار المنشورة، وفق أساليب تحليل السعر في لوائح المشتريات الفيدرالية الأمريكية، المادة FAR 15.404-1.", "Price analysis compares the price with other quotations and with published price lists, following the price analysis techniques of FAR 15.404-1."],
    ["المقارنة بالمنشور على سعر المعدة وحدها، قبل الشحن والتركيب، لأن الأسعار المنشورة لا تشملهما ما لم يذكر غير ذلك.", "The comparison with published prices is on the equipment alone, before freight and installation, because the published prices exclude both unless stated."],
    ["السعر مقبول إذا كان داخل النطاق أو قريبا منه في حدود 15%، ويراجع إذا زاد الفرق على ذلك، وما فوق 30% فرق كبير. هذه حدود معتمدة في التطبيق.", "A price is accepted within the range or up to 15% from it, reviewed beyond that, and above 30% the difference is large. These limits are set by the application."],
    ["المنشور للاسترشاد ولا يغني عن عرض مورد بنفس المواصفة، والمواصفة المختلفة تغير السعر.", "Published prices are for guidance and do not replace a supplier quotation for the same specification; a different specification changes the price."]];

  window.HFCE_ANALYSIS = { EV, KITS, METH, TAG, kit, evidence, steps, published, verdict, analyse };
})();
