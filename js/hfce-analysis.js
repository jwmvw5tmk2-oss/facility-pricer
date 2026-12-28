/* Price analysis of the chosen items: how each unit price was built, what evidence it rests on, and how it compares with published
   prices and supplier quotations. It reads the prices of the application and never changes them. The published prices used for the
   comparison (data.pubp) are read from the protected data, each with its source, link and date. */
(function () {
  "use strict";
  const USD = 3.75, num = v => { const n = Number(v); return isFinite(n) ? n : 0; }, rp = v => v >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
  // where a price comes from, in the words of the user: a published price or an estimate, beside the quotations and prices entered by
  // hand. s: a published source or a dated quotation stands behind it
  const EV = {
    quote: { n: ["عرض مورد", "Supplier quotation"], s: 1 }, pub: { n: ["سعر معلن", "Published price"], s: 1 }, est: { n: ["تقدير", "Estimate"] },
    usr: { n: ["سعر مدخل بدون مصدر أو تاريخ", "Entered price without source or date"] }, oth: { n: ["احتياطي وزيادة أسعار", "Contingency and price rise"] }
  };
  const EVO = Object.keys(EV);
  // the medical devices of an ambulance, shown apart from its stretchers and supplies
  const AMB_LIB = ["amb_spl", "amb_bvm", "amb_vent", "amb_sucf", "amb_sucp", "amb_aed", "amb_mon", "amb_spo2", "amb_glu"];
  const wkEv = c => c === 4 ? ["تحليل سعر من التوريد والشحن والتركيب والربح، مقارن بأسعار منشورة", "Built from supply, freight, installation and margin, and compared with published prices"] : c === 2 ? ["محسوب من تكلفة الأنظمة في دليل AECOM 2024 موزعة على البنود بالكميات", "Calculated from the system costs in the AECOM 2024 guide, distributed over the items by quantity"] : ["مبني على أدلة الأسعار المنشورة", "Based on the published cost guides"];

  // evidence of one item of the catalogue: { k, n: name, src: [{ t, u, d }] }
  function evidence(c, A, D) {
    const e = (k, src) => ({ k, n: EV[k].n, src: src || [] });
    if (c.s === "eq") {
      if (c.id === "amb_veh") return e("pub", [{ t: ["Infinity Chassis، صفحة أسعار سيارات الإسعاف، سعر تسليم المصنع", "Infinity Chassis, ambulance price page, ex-works"], u: "https://infinitychassis.com/en/toyota-land-cruiser-ambulance-price/", d: "2026" }]);
      return e("est");
    }
    if (c.s === "wk") { const W = (A && A.works) || {}, k = (W.cat || {})[c.id], s = (W.src || {})[c.id]; if (k === 1 || (!k && s)) return e("pub", s ? [{ t: [s, String(s).replace(/؛/g, ";").replace(/[\u0600-\u06FF].*$/, "").replace(/[،(\s]+$/, "")], u: "", d: "" }] : []);
      return e("est", [{ t: wkEv(k), u: "", d: "" }]); }
    if (c.s === "ed") { const s = (((A && A.edu) || {}).src || {})[c.id]; return s && !/تقدير|بدل تصميمي/.test(s) ? e("pub", [{ t: [s, "Dated market prices, written in the basis of estimate"], u: "", d: "" }]) : e("est"); }
    if (c.s === "dv") { const it = D.dev.rate.it[c.id], s = it[4] != null && (D.dev.src || [])[it[4]]; return e(it[3] === "pub" ? "pub" : "est", s ? [{ t: [s[0], s[1]], u: s[2], d: s[3] }] : []); }
    return e("est");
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
        const K = kit(c.id, lv, E, A, D, ixs), b = K.v - K.d, own = !(E.sp === "" || E.sp == null), s = E.sh === 0 ? 0 : own ? b * Math.min(200, Math.max(0, num(E.sp))) / 100 : K.d, fr = ["النقل والتخليص والتسليم في المحافظة", "Transport, clearance and delivery in the governorate"], w = (b + s) * (1 + K.cont);
        const eq = num((A.levels[lv] || {}).eq) || 1, G = (k, m) => K.L.filter(x => x.c.id !== KITS[c.id].del && x.ev.k === k && (k === "pub" || AMB_LIB.includes(x.c.id) === !!m)), V = L => L.reduce((t, x) => t + x.v, 0), veh = G("pub"), dev = G("est", 1), sup = G("est"), add = (g, n, h, v) => { if (v > 0) out.push({ t: out.length ? "add" : "base", g, n, h, v: rp(v) }); };
        add("pub", ["السيارة مع التحويل الطبي", "Vehicle with the medical conversion"], [`${f2(V(veh) / USD / eq)} دولار × ${USD}، السعر المعلن في موقع المصنع Infinity Chassis${eq !== 1 ? `، × ${f2(eq)} لمستوى التسعير` : ""}`, `USD ${f2(V(veh) / USD / eq)} × ${USD}, published by the maker, Infinity Chassis${eq !== 1 ? `, × ${f2(eq)} for the price level` : ""}`], V(veh));
        add("est", [`الأجهزة الطبية، عددها ${dev.length}`, `Medical devices, ${dev.length}`], EV.est.n, V(dev));
        add("est", [`النقالات والمستلزمات، عدد بنودها ${sup.length}`, `Stretchers and supplies, ${sup.length} items`], EV.est.n, V(sup));
        out.push(E.sh === 0 ? { t: "off", n: fr, h: ["غير مشمول حسب الخيار", "Left out by the option"], v: 0 } : { t: "add", g: "est", n: fr, h: own ? [`${f2(E.sp)}% من سعر السيارة وتجهيزاتها`, `${f2(E.sp)}% of the vehicle and equipment`] : EV.est.n, v: rp(s) });
        add("oth", ["احتياطي", "Contingency"], [`${f2(K.cont * 100)}% من المجموع، لفروق الأسعار والطوارئ`, `${f2(K.cont * 100)}% of the sum, for price differences and surprises`], (b + s) * K.cont);
        if (Math.abs(K.k - 1) > 1e-6) { const pc = Math.round((K.k - 1) * 1000) / 10; out.push({ t: "add", g: "oth", n: yr > by ? [`تغير الأسعار حتى سنة ${yr}`, `Price change up to ${yr}`] : ["تغير الأسعار خلال السنة", "Price change during the year"], h: [`${pc}% حسب المؤشر الرسمي لأسعار الأجهزة الطبية${yr > by ? " والزيادة السنوية" : ""}`, `${pc}% by the official medical equipment price index${yr > by ? " and the yearly rise" : ""}`], v: rp(l.p - w) }); }
      }
      else if (c.s === "eq" || c.s === "ed") {
        const m = I.unit(c, 1, Object.assign({}, E, { year: "" }), A, D, ixs), k = l.sh ? 1 + (l.sh.s + l.sh.i) / 100 : 1, a = I.unit(c, lv, Object.assign({}, E, { year: "" }), A, D, ixs), b = I.unit(c, lv, E, A, D, ixs);
        base(l.sh ? ["السعر المرجعي للمعدة", "Reference price of the equipment"] : c.id === "amb_veh" ? ["سعر المركبة مع التحويل الطبي", "Vehicle with the medical conversion"] : ["السعر المرجعي للوحدة", "Reference unit price"], c.id === "amb_veh" ? [`${f2(m / USD)} دولار × ${USD}، تسليم المصنع`, `USD ${f2(m / USD)} × ${USD}, ex-works`] : at, rp(m / k));
        mul(lvN, a / m, rp(a / k)); mul(yearN, b / a, rp(b / k)); if (l.br && l.sh) parts(l.br);
      } else if (c.s === "wk") {
        const W = A.works || {}, r = num(W.rates[c.id][lv]), g0 = num((W.gs || {})[c.id]), g = (W.cat || {})[c.id] === 4 && !(Math.abs(r / (g0 * num(((W.yf || {}).f || [])[lv])) - 1) < 0.01) ? 0 : g0, b = I.unit(c, lv, E, A, D, ixs);
        if (g > 0) { base(["السعر في السعودية", "Price in Saudi Arabia"], [`أدلة التكلفة، أسعار ${W.baseYear || by}`, `Cost guides, ${W.baseYear || by} prices`], g); const yf = num(((W.yf || {}).f || [])[lv]), rg = r / g; mul([`معامل اليمن، مستوى ${LV[0]}`, `Yemen factor, ${LV[1]} level`], yf > 0 && Math.abs(rg / yf - 1) < 0.01 ? yf : rg, rp(r), ["لتحويل السعر من السعودية إلى اليمن حسب منهجية AACE", "from Saudi to Yemen prices, AACE location factor method"]); }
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
    return { r, lo, hi, avg: r.reduce((t, x) => t + (x.lo + x.hi) / 2, 0) / r.length, n: p.n || null, bare, d: !(bare > 0) ? null : bare < lo ? bare / lo - 1 : bare > hi ? bare / hi - 1 : 0 };
  }
  const TAG = { ok: "ok", mid: "mid", bad: "bad", na: "na" }, pcAr = d => `${Math.round(Math.abs(d) * 100)}%`;
  // the judgement: supplier quotations first, then the published range, then the source of the price itself
  function verdict(a) {
    const lim = d => Math.abs(d) <= 0.15 ? "ok" : Math.abs(d) <= 0.3 ? "mid" : "bad";
    if (a.q) { const d = a.q.d, t = lim(d); return { t, st: t === "ok" ? "in" : "rev", n: t === "ok" ? ["السعر معقول، قريب من عروض الموردين", "Reasonable, close to the quotations"] : d > 0 ? [`أعلى من عروض الموردين بنسبة ${pcAr(d)}`, `${pcAr(d)} above the quotations`] : [`أقل من عروض الموردين بنسبة ${pcAr(d)}`, `${pcAr(d)} below the quotations`] }; }
    if (a.pub && a.pub.d != null) { const d = a.pub.d, t = lim(d); return { t, st: t === "ok" ? "in" : "rev", n: d === 0 && a.pub.hi > 5 * a.pub.lo ? ["داخل أسعار السوق، لكنها متباعدة حسب المنشأ", "Within market prices, which vary widely by origin"] : d === 0 ? ["السعر معقول، داخل أسعار السوق", "Reasonable, within market prices"] : t === "ok" ? ["السعر معقول، قريب من أسعار السوق", "Reasonable, close to market prices"] : d > 0 ? [`أعلى من السوق بنسبة ${pcAr(d)}، يراجع`, `${pcAr(d)} above the market, to be reviewed`] : [`أقل من السوق بنسبة ${pcAr(d)}، يراجع`, `${pcAr(d)} below the market, to be reviewed`] }; }
    if (a.l.p == null) return { t: "bad", st: "need", n: ["بدون سعر", "No price"] };
    if (EV[a.ev.k].s) return { t: "ok", st: "src", n: ["له مصدر منشور، ولا يوجد سعر آخر للمقارنة", "Has a published source, no other price to compare"] };
    return { t: "na", st: "need", n: ["يحتاج عرض مورد", "Needs a supplier quotation"] };
  }

  // how far a set can be trusted: every item beside its published price as it is sold, and transport beside its published charges.
  // cov: the value compared, ok: the value within the market prices or up to 15% from them, adj: the change if the items outside went to
  // the nearest market price, mk: the set bought piece by piece at the average of the published prices, from mlo to mhi (an item
  // without a published price keeps ours)
  function accuracy(K, D) {
    const id = l => l.c.id, B = K.v, r = { base: B, cov: 0, n: 0, ok: 0, nok: 0, adj: 0, mk: 0, mlo: 0, mhi: 0, off: [], wide: [] };
    K.L.forEach(l => { l.pub = published(id(l), l.p, D); if (!l.pub || l.pub.d == null) { l.pub = null; r.mk += l.v; r.mlo += l.v; r.mhi += l.v; return; } r.mk += l.pub.avg * l.q; r.mlo += l.pub.lo * l.q; r.mhi += l.pub.hi * l.q;
      if (l.c.id === "amb_del") r.del = 1; const p = l.pub; l.vd = verdict({ l: { p: l.p }, pub: p, ev: l.ev }); r.n++; r.cov += l.v; r.adj += (Math.min(Math.max(l.p, p.lo), p.hi) - l.p) * l.q;
      if (l.vd.t === "ok") { r.ok += l.v; r.nok++; } else r.off.push(l); if (p.hi > 5 * p.lo) r.wide.push(l); });
    return r.n && B > 0 ? r : null;
  }
  // the judgement in a few words, for a column of a table
  const brief = l => { const p = l.pub, d = p ? p.d : null; if (d == null) return ["", ""]; const w = p.hi > 5 * p.lo;
    return d === 0 ? (w ? ["داخل السوق حسب المنشأ", "In range, by origin"] : ["داخل السوق", "In range"]) : [`${d > 0 ? "أعلى" : "أقل"} ${pcAr(d)}`, `${pcAr(d)} ${d > 0 ? "above" : "below"}`]; };
  // the same in words, for the page, the print and the Word document. f: number format
  function trust(a, f) {
    const r = a.acc; if (!r) return []; const pc = v => `${Math.round(v * 1000) / 10}%`, n = l => l.map(x => x.ar).join("، "), ne = l => l.map(x => x.en).join(", "), ch = r.adj / r.base;
    return [["وضعنا لكل بند سعرا تقديريا لمواصفة متوسطة، وبعدها قارناه بسعر معلن لنفس البند أو لبند مشابه، بالرابط والتاريخ.", "Each item was given an estimated price for a medium specification, then compared with a published price of the same or a similar item, with its link and date."],
      [`لو اشترينا السيارة قطعة قطعة بمتوسط الأسعار المعلنة ومعها النقل، المجموع ${f(r.mk)} ريال. سعرنا ${f(r.base)} ريال، يعني ${Math.abs(r.base / r.mk - 1) < 0.0005 ? "نفس المتوسط" : `${r.base > r.mk ? "أعلى" : "أقل"} من المتوسط بنسبة ${pc(Math.abs(r.base / r.mk - 1))}`}. والمجموع بأقل الأسعار ${f(r.mlo)} وبأعلاها ${f(r.mhi)}.`, `Bought piece by piece at the average of the published prices, with transport, the vehicle comes to SAR ${f(r.mk)}. Ours is SAR ${f(r.base)}, ${pc(Math.abs(r.base / r.mk - 1))} ${r.base >= r.mk ? "above" : "below"} it. The lowest prices add up to ${f(r.mlo)} and the highest to ${f(r.mhi)}.`],
      [`قارنا ${r.n} بندا قيمتها ${f(r.cov)} ريال من أصل ${f(r.base)} ريال، يعني ${pc(r.cov / r.base)} من سعر السيارة المجهزة مع النقل.`, `${r.n} items worth SAR ${f(r.cov)} of SAR ${f(r.base)} were compared, ${pc(r.cov / r.base)} of the equipped vehicle with transport.`],
      [`بنود قيمتها ${pc(r.ok / r.base)} سعرها داخل أسعار السوق أو بفرق حتى 15%.`, `Items worth ${pc(r.ok / r.base)} are within market prices or up to 15% from them.`]]
      .concat(r.off.length ? [[`بنود سعرها أبعد من ذلك وتحتاج عرض مورد: ${n(r.off)}.`, `Items further away, which need a quotation: ${ne(r.off)}.`]] : [])
      .concat(Math.abs(r.adj) >= 1 ? [[`لو نقلنا كل بند خارج السوق إلى أقرب سعر معلن ${r.adj < 0 ? "ينقص" : "يزيد"} سعر السيارة ${f(Math.abs(r.adj))} ريال، يعني ${pc(Math.abs(ch))} من سعرها.`, `Moving every item outside the market to the nearest published price ${r.adj < 0 ? "lowers" : "raises"} the vehicle by SAR ${f(Math.abs(r.adj))}, ${pc(Math.abs(ch))}.`]] : [])
      .concat(r.wide.length ? [[`أسعار السوق متباعدة حسب بلد الصنع في: ${n(r.wide)}. يحدد المنشأ في المواصفة.`, `Market prices vary widely by country of origin for: ${ne(r.wide)}. The origin is to be set in the specification.`]] : [])
      .concat(r.del ? [] : [["النقل والتسليم تقدير ولم يدخل في هذه المقارنة، ويؤكد بعرض شحن.", "Transport and delivery is an estimate outside this comparison, to be confirmed by a freight quotation."]]);
  }

  // the analysis of a priced list (the result of HFCE_ITEMS.price)
  function analyse(X, E, A, D, ixs) {
    const I = window.HFCE_ITEMS, by = {}, lines = X.lines.map(l => {
      const c = l.c, K = c && c.s === "kit" && !l.usr ? kit(c.id, X.lv, E, A, D, ixs) : null, ev = l.usr ? { k: l.ok ? "quote" : "usr", n: EV[l.ok ? "quote" : "usr"].n, src: [] } : c ? (K ? null : evidence(c, A, D)) : { k: "usr", n: ["بند مضاف بدون سعر", "Added item without a price"], src: [] };
      // the same scope on both sides: the equipment alone, and the price with freight and installation
      const off = Object.assign({}, E, { sh: 0, ins: 0, sp: "" }), on = Object.assign({}, E, { sh: 1, ins: 1, sp: "" }), full = l.usr ? (l.nt ? (I.options(num(l.o.p), l.sh, on, 1) || {}).p : num(l.o.p)) : c && l.ref != null ? (I.options(l.full, l.sh, on) || {}).p : null, bare = l.usr && l.nt ? num(l.o.p) : full > 0 ? (l.sh ? I.options(full, l.sh, off).p : full) : null;
      const cmp = K ? { full: K.v, bare: K.v - K.d } : { full, bare };   // the set is compared before its contingency and update
      const a = { l, K, ev, steps: steps(l, E, A, D, ixs), full: cmp.full, bare: cmp.bare, pub: c && c.s !== "wk" && c.s !== "rd" ? published(c.s === "kit" ? "kit_" + c.id : c.id, cmp.bare, D) : null, q: null };
      if (K) { a.acc = accuracy(K, D); const s = {}; a.steps.forEach(x => { if (x.g) s[x.g] = (s[x.g] || 0) + x.v; }); a.mix = EVO.filter(k => s[k]).map(k => ({ k, r: l.p > 0 ? s[k] / l.p : 0 })); const w = a.mix.slice().sort((p, q) => q.r - p.r)[0]; a.ev = { k: w.k, n: EV[w.k].n, src: K.L.filter(x => x.ev.src.length).flatMap(x => x.ev.src) }; }
      const Q = (Array.isArray(l.o.v) ? l.o.v : []).map((q, i) => { const p = num(q.p), n = !!(q.b === "n" && l.sh), m = n ? cmp.bare : cmp.full; return { i, s: q.s || "", d: q.d || "", b: q.b || "", p: q.p, net: n, dv: p > 0 && m > 0 ? m / p - 1 : null }; }), G = Q.filter(q => q.dv != null); a.quotes = Q;
      if (G.length) { const mean = G.reduce((s, q) => s + 1 / (1 + q.dv), 0) / G.length; a.q = { n: G.length, d: 1 / mean - 1 }; }
      a.v = verdict(a); (a.mix || [{ k: a.ev.k, r: 1 }]).forEach(m => { const b = by[m.k] = by[m.k] || { n: 0, v: 0 }; b.n++; b.v += (l.amt || 0) * m.r; }); return a; });
    const tot = lines.reduce((s, a) => s + (a.l.amt || 0), 0) || 0, ev = EVO.filter(k => by[k]).map(k => ({ k, n: EV[k].n, c: by[k].n, v: by[k].v, r: tot > 0 ? by[k].v / tot : 0 }));
    return { lines, ev, tot, strong: ev.filter(e => EV[e.k].s).reduce((s, e) => s + e.v, 0), n: { in: lines.filter(a => a.v.st === "in").length, rev: lines.filter(a => a.v.st === "rev").length, need: lines.filter(a => a.v.st === "need").length, src: lines.filter(a => a.v.st === "src").length },
      // what to ask suppliers for first: the largest values without a published source, a quotation or a price inside the published range
      ask: lines.filter(a => a.v.st === "need" || a.v.st === "rev").sort((a, b) => (b.l.amt || 0) - (a.l.amt || 0)) };
  }

  // the comparison with the market in one sentence
  const market = (a, f) => { const P = a.pub, K = !!a.K, r = P.lo === P.hi ? [`بسعر ${f(P.lo)}`, `at SAR ${f(P.lo)}`] : [`من ${f(P.lo)} إلى ${f(P.hi)}`, `from SAR ${f(P.lo)} to ${f(P.hi)}`];
    return [`${K ? "سيارة مشابهة معروضة في السوق" : "الجهاز معروض في السوق"} ${r[0]} ريال ${K ? "بدون النقل" : "بدون الشحن والتركيب"}. سعرنا بنفس الأساس ${f(a.bare)} ريال.`, `${K ? "A similar vehicle is on the market" : "The item is on the market"} ${r[1]}, ${K ? "without transport" : "without freight and installation"}. Ours on the same basis is SAR ${f(a.bare)}.`]; };

  // how the analysis is made, for the page and the documents
  const METH = [["نقارن سعر كل بند بأسعار معلنة في السوق وبعروض الموردين، وهي طريقة تحليل السعر المعتمدة في المشتريات الحكومية الأمريكية، المادة FAR 15.404-1.", "The price of each item is compared with published market prices and supplier quotations, the price analysis method of FAR 15.404-1."],
    ["المقارنة على سعر الجهاز وحده بدون الشحن والتركيب، لأن أسعار السوق المعلنة لا تشملهما.", "The comparison is on the equipment alone, without freight and installation, because published market prices exclude both."],
    ["السعر معقول إذا كان داخل أسعار السوق أو الفرق حتى 15%، ويراجع إذا زاد الفرق على ذلك. هذا الحد معتمد في التطبيق.", "A price is reasonable within the market prices or up to 15% from them, and is reviewed beyond that. The limit is set by the application."],
    ["أسعار السوق للاسترشاد، والتأكيد النهائي بعرض مورد بنفس المواصفات.", "Market prices are for guidance; the final confirmation is a supplier quotation for the same specification."]];

  window.HFCE_ANALYSIS = { EV, KITS, METH, market, TAG, kit, evidence, steps, published, verdict, accuracy, trust, brief, analyse };
})();
