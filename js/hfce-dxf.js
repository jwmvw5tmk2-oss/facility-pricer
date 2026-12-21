// Reading an AutoCAD drawing exported as DXF (ASCII), with no outside service: the drawing never leaves the device.
// The reader does not rely on layer or block names. It reads the geometry itself:
//   spaces  closed shapes and their area, named by the text written inside them
//   walls   pairs of parallel lines at a wall thickness (10 to 35 cm), by thickness
//   blocks  every inserted block counted, nested blocks included, dynamic blocks grouped by their shape
//   doors   door swings drawn as a quarter arc without a block
//   layers  length and closed area of each layer
// The quantities found are only a proposal: the user links each group to a bill item once, and the result goes into
// the quantities template for review, never straight into the estimate.
(function (root) {
  "use strict";
  const UNITS = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 };   // $INSUNITS to metres
  const UNIT_AR = { 1: "بوصة", 2: "قدم", 4: "مليمتر", 5: "سنتيمتر", 6: "متر", 14: "ديسيمتر" };
  const SKIP_ANON = /^\*[DXTE]/i;          // dimensions, hatches, tables: not real objects
  const TEXT_FMT = /\\[ACcFfHhLlOoPpQqTtWw][^;\\]*;?|\\[LlOoKkPp]|[{}]/g;

  // ---------- parsing ----------
  function pairs(txt) {
    const L = txt.split(/\r?\n/), out = [];
    for (let i = 0; i + 1 < L.length; i += 2) { const c = parseInt(L[i].trim(), 10); if (isNaN(c)) { i--; continue; } out.push([c, L[i + 1]]); }
    return out;
  }
  function readEntity(P, i) {           // P[i] is [0, TYPE]; returns {e, next}
    const e = { type: P[i][1].trim(), layer: "0", v: [], b: [] }; let j = i + 1, hp = null;
    for (; j < P.length && P[j][0] !== 0; j++) {
      const [c, s] = P[j], n = parseFloat(s);
      if (e.type === "HATCH") {          // only polyline boundary paths are read
        if (c === 8) e.layer = s.trim();
        else if (c === 92) { hp = { flag: parseInt(s, 10), v: [], b: [] }; e.paths = e.paths || []; e.paths.push(hp); }
        else if (hp && (hp.flag & 2) && c === 10) { hp.v.push([n, 0]); hp.b.push(0); }
        else if (hp && (hp.flag & 2) && c === 20 && hp.v.length) hp.v[hp.v.length - 1][1] = n;
        else if (hp && (hp.flag & 2) && c === 42 && hp.b.length) hp.b[hp.b.length - 1] = n;
        else if (hp && !(hp.flag & 2) && c === 72) hp.edge = true;
        continue;
      }
      switch (c) {
        case 8: e.layer = s.trim(); break;
        case 2: e.name = s.trim(); break;
        case 1: e.text = (e.text || "") + s; break;
        case 3: e.text = s + (e.text || ""); break;   // MTEXT chunks come before code 1
        case 10: if (e.type === "LWPOLYLINE") { e.v.push([n, 0]); e.b.push(0); } else e.x = n; break;
        case 20: if (e.type === "LWPOLYLINE") { if (e.v.length) e.v[e.v.length - 1][1] = n; } else e.y = n; break;
        case 11: e.x2 = n; break;
        case 21: e.y2 = n; break;
        case 40: e.r = n; break;
        case 41: e.sx = n; break;
        case 42: if (e.type === "LWPOLYLINE") { if (e.b.length) e.b[e.b.length - 1] = n; } else if (e.type === "VERTEX") e.bulge = n; else e.sy = n; break;
        case 50: e.a0 = n; break;
        case 51: e.a1 = n; break;
        case 70: e.flag = parseInt(s, 10); break;
        case 67: e.ps = parseInt(s, 10) === 1; break;   // paper space (title block, viewports, notes): not part of the plan
        case 210: e.nx = n; break; case 220: e.ny = n; break; case 230: e.nz = n; break;
      }
    }
    if (e.type === "MTEXT" && e.text) e.text = e.text.replace(TEXT_FMT, "").replace(/\\P/g, " ");
    if (e.nz != null && e.nz < 0 && e.x != null) e.x = -e.x;   // mirrored entity (OCS normal 0,0,-1)
    return { e, next: j };
  }
  function collect(P, i, endTag) {      // entities until endTag (ENDSEC or ENDBLK); POLYLINE/VERTEX merged
    const out = []; let cur = null;
    while (i < P.length) {
      if (P[i][0] !== 0) { i++; continue; }
      const t = P[i][1].trim(); if (t === endTag || t === "ENDSEC") break;
      const { e, next } = readEntity(P, i); i = next;
      if (e.type === "POLYLINE") { cur = e; cur.v = []; cur.b = []; out.push(cur); }
      else if (e.type === "VERTEX") { if (cur) { cur.v.push([e.x || 0, e.y || 0]); cur.b.push(e.bulge || 0); } }
      else if (e.type === "SEQEND") cur = null;
      else out.push(e);
    }
    return { list: out, next: i };
  }
  function parse(txt) {
    if (/^AutoCAD Binary DXF/.test(txt.slice(0, 22))) throw new Error("binary");
    if (/^AC10\d\d/.test(txt.slice(0, 6))) throw new Error("dwg");
    const P = pairs(txt), M = { units: 0, layers: [], blocks: {}, ents: [], xrefs: [] };
    let i = 0;
    while (i < P.length) {
      if (P[i][0] === 0 && P[i][1].trim() === "SECTION" && P[i + 1] && P[i + 1][0] === 2) {
        const sec = P[i + 1][1].trim(); i += 2;
        if (sec === "HEADER") { for (; i < P.length && !(P[i][0] === 0 && P[i][1].trim() === "ENDSEC"); i++) if (P[i][0] === 9 && P[i][1].trim() === "$INSUNITS" && P[i + 1]) M.units = parseInt(P[i + 1][1], 10) || 0; }
        else if (sec === "TABLES") { for (; i < P.length && !(P[i][0] === 0 && P[i][1].trim() === "ENDSEC"); i++) if (P[i][0] === 0 && P[i][1].trim() === "LAYER") { for (let j = i + 1; j < P.length && P[j][0] !== 0; j++) if (P[j][0] === 2) { M.layers.push(P[j][1].trim()); break; } } }
        else if (sec === "BLOCKS") {
          while (i < P.length && !(P[i][0] === 0 && P[i][1].trim() === "ENDSEC")) {
            if (P[i][0] === 0 && P[i][1].trim() === "BLOCK") {
              const { e: h, next } = readEntity(P, i); const r = collect(P, next, "ENDBLK"); i = r.next + 1;
              if (!h.name) continue;
              M.blocks[h.name] = { name: h.name, base: [h.x || 0, h.y || 0], ents: r.list, xref: !!(h.flag & 4) };
              if (h.flag & 4) M.xrefs.push(h.name);
            } else i++;
          }
        } else if (sec === "ENTITIES") { const r = collect(P, i, "ENDSEC"); M.ents = r.list.filter(e => !e.ps); M.paper = r.list.length - M.ents.length; i = r.next; }
      } else i++;
    }
    return M;
  }

  // ---------- geometry ----------
  const closedPoly = e => (e.type === "LWPOLYLINE" || e.type === "POLYLINE") && e.v.length >= 3 &&
    ((e.flag & 1) || Math.hypot(e.v[0][0] - e.v[e.v.length - 1][0], e.v[0][1] - e.v[e.v.length - 1][1]) < 1e-6);
  function polyArea(v, b) {             // shoelace plus the circular segment of each bulged edge
    let a = 0; const n = v.length;
    for (let k = 0; k < n; k++) {
      const p = v[k], q = v[(k + 1) % n]; a += p[0] * q[1] - q[0] * p[1];
      const bu = b && b[k]; if (bu) { const c = Math.hypot(q[0] - p[0], q[1] - p[1]), th = 4 * Math.atan(bu), r = c / (2 * Math.sin(th / 2)); a += r * r * (th - Math.sin(th)) * Math.sign(bu); }
    }
    return Math.abs(a / 2);
  }
  function polyLen(v, b, closed) {
    let s = 0; const n = v.length, m = closed ? n : n - 1;
    for (let k = 0; k < m; k++) { const p = v[k], q = v[(k + 1) % n], c = Math.hypot(q[0] - p[0], q[1] - p[1]), bu = b && b[k];
      if (bu) { const th = 4 * Math.atan(bu); s += Math.abs(c / (2 * Math.sin(th / 2)) * th); } else s += c; }
    return s;
  }
  function inside(pt, v) {
    let c = false;
    for (let a = 0, z = v.length - 1; a < v.length; z = a++) {
      const [xi, yi] = v[a], [xj, yj] = v[z];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const arcSweep = e => { let s = (e.a1 - e.a0) % 360; if (s <= 0) s += 360; return s; };

  // units: the header first; otherwise from the door swings, otherwise from the size of the drawing
  function unitScale(M) {
    if (UNITS[M.units]) return { k: UNITS[M.units], how: "header", name: UNIT_AR[M.units] };
    const radii = M.ents.filter(e => e.type === "ARC" && e.r > 0 && Math.abs(arcSweep(e) - 90) < 12).map(e => e.r).sort((a, b) => a - b);
    const med = radii.length ? radii[Math.floor(radii.length / 2)] : 0;
    if (med >= 550 && med <= 1400) return { k: 0.001, how: "doors", name: "مليمتر" };
    if (med >= 55 && med <= 140) return { k: 0.01, how: "doors", name: "سنتيمتر" };
    if (med >= 0.55 && med <= 1.4) return { k: 1, how: "doors", name: "متر" };
    let lo = Infinity, hi = -Infinity;
    M.ents.forEach(e => { [e.x, e.x2].concat((e.v || []).map(p => p[0])).forEach(x => { if (x != null && isFinite(x)) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }); });
    const w = hi - lo;
    return w > 2000 ? { k: 0.001, how: "size", name: "مليمتر" } : { k: 1, how: "size", name: "متر" };
  }

  // block signature: dynamic blocks (*U) get a name per shape so identical doors fall together
  function blockSig(B, k) {
    let n = 0, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    const pt = (x, y) => { if (x == null || y == null) return; lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)]; };
    B.ents.forEach(e => { n++; pt(e.x, e.y); pt(e.x2, e.y2); (e.v || []).forEach(p => pt(p[0], p[1])); if (e.r) { pt(e.x - e.r, e.y - e.r); pt(e.x + e.r, e.y + e.r); } });
    const w = isFinite(lo[0]) ? Math.round((hi[0] - lo[0]) * k * 100) : 0, h = isFinite(lo[1]) ? Math.round((hi[1] - lo[1]) * k * 100) : 0;
    return { n, w, h, box: isFinite(lo[0]) ? [lo, hi] : null };
  }
  // small SVG drawing of a block for the linking table
  function blockSvg(B) {
    const s = blockSig(B, 1); if (!s.box) return "";
    const [lo, hi] = s.box, W = Math.max(hi[0] - lo[0], hi[1] - lo[1]) || 1, f = 40 / W, X = x => ((x - lo[0]) * f + 2).toFixed(1), Y = y => ((hi[1] - y) * f + 2).toFixed(1);
    const parts = [];
    B.ents.slice(0, 300).forEach(e => {
      if (e.type === "LINE") parts.push(`M${X(e.x)} ${Y(e.y)}L${X(e.x2)} ${Y(e.y2)}`);
      else if ((e.type === "LWPOLYLINE" || e.type === "POLYLINE") && e.v.length) parts.push("M" + e.v.map(p => `${X(p[0])} ${Y(p[1])}`).join("L") + (closedPoly(e) ? "Z" : ""));
      else if (e.type === "ARC" || e.type === "CIRCLE") {
        const a0 = e.type === "CIRCLE" ? 0 : e.a0 * Math.PI / 180, sw = e.type === "CIRCLE" ? 359.9 : arcSweep(e), a1 = a0 + sw * Math.PI / 180, r = e.r * f;
        parts.push(`M${X(e.x + e.r * Math.cos(a0))} ${Y(e.y + e.r * Math.sin(a0))}A${r.toFixed(1)} ${r.toFixed(1)} 0 ${sw > 180 ? 1 : 0} 0 ${X(e.x + e.r * Math.cos(a1))} ${Y(e.y + e.r * Math.sin(a1))}`);
      }
    });
    return `<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><path d="${parts.join("")}" fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`;
  }

  // ---------- analysis ----------
  function analyze(M, opts) {
    opts = opts || {};
    const U = unitScale(M), k = U.k, k2 = k * k;
    const R = { units: U, spaces: [], walls: [], blocks: [], doors: [], layers: [], unread: {}, xrefs: M.xrefs.slice(), outline: null, hatchArea: 0 };
    const LY = {}, ly = n => (LY[n] = LY[n] || { name: n, n: 0, len: 0, area: 0 });
    const segs = [];
    const addSeg = (x1, y1, x2, y2) => { const L = Math.hypot(x2 - x1, y2 - y1) * k; if (L >= 0.2) segs.push([x1 * k, y1 * k, x2 * k, y2 * k, L]); };
    const texts = [];
    M.ents.forEach(e => {
      const l = ly(e.layer); l.n++;
      switch (e.type) {
        case "LINE": l.len += Math.hypot(e.x2 - e.x, e.y2 - e.y) * k; addSeg(e.x, e.y, e.x2, e.y2); break;
        case "LWPOLYLINE": case "POLYLINE": {
          const cl = closedPoly(e); l.len += polyLen(e.v, e.b, cl) * k;
          const edges = () => { for (let q = 0; q < e.v.length - 1 + (cl ? 1 : 0); q++) if (!e.b[q]) { const a = e.v[q], b = e.v[(q + 1) % e.v.length]; addSeg(a[0], a[1], b[0], b[1]); } };
          if (cl) { const A = polyArea(e.v, e.b) * k2; l.area += A; if (A >= 1) { R.spaces.push({ layer: e.layer, area: A, v: e.v.map(p => [p[0] * k, p[1] * k]), name: "", edges }); break; } }
          edges(); break; }
        case "ARC": l.len += e.r * arcSweep(e) * Math.PI / 180 * k;
          { const sw = arcSweep(e), r = e.r * k; if (Math.abs(sw - 90) <= 10 && r >= 0.5 && r <= 1.5) R.doors.push({ w: Math.round(r * 20) / 20, layer: e.layer }); }
          break;
        case "CIRCLE": l.len += 2 * Math.PI * e.r * k; break;
        case "TEXT": case "MTEXT": if (e.text && e.x != null) texts.push({ t: e.text.trim(), p: [e.x * k, e.y * k] }); break;
        case "INSERT": break;
        case "HATCH": (e.paths || []).forEach(p => { if (p.edge || p.v.length < 3) { R.unread["HATCH"] = (R.unread["HATCH"] || 0) + 1; return; } const A = polyArea(p.v, p.b) * k2; l.area += A; R.hatchArea += A; }); break;
        case "DIMENSION": case "POINT": case "VIEWPORT": case "ATTRIB": case "ATTDEF": case "LEADER": case "MLEADER": break;
        default: R.unread[e.type] = (R.unread[e.type] || 0) + 1;
      }
    });
    // spaces: the largest shape is likely the outline of the plan; names from the text written inside
    R.spaces.sort((a, b) => b.area - a.area);
    if (R.spaces.length > 1 && R.spaces[0].area > 1.5 * R.spaces[1].area) { R.outline = R.spaces[0]; R.outline.isOutline = true; }
    texts.forEach(T => { let best = null; R.spaces.forEach(s => { if (!s.isOutline && inside(T.p, s.v) && (!best || s.area < best.area)) best = s; }); if (best && T.t && !/^[\d.,\s]+$/.test(T.t)) best.name = best.name ? best.name + "، " + T.t : T.t; });
    // a closed shape drawn as an area (the outline, a named room, or any shape on a layer of named rooms) is not a wall face:
    // its edges lie on the wall faces and would pair with them. Other closed shapes (wall outlines) give their edges.
    const areaLayer = new Set(R.spaces.filter(s => s.name).map(s => s.layer));
    R.spaces.forEach(s => { if (!(s.isOutline || s.name || areaLayer.has(s.layer))) s.edges(); delete s.edges; delete s.v; });

    // blocks: counted where inserted, nested blocks multiplied by their parents
    const cnt = {};
    const walk = (list, mult, depth) => list.forEach(e => {
      if (e.type !== "INSERT" || !e.name || depth > 6) return;
      const B = M.blocks[e.name]; if (SKIP_ANON.test(e.name)) return;
      cnt[e.name] = (cnt[e.name] || 0) + mult;
      if (B && !B.xref) walk(B.ents, mult, depth + 1);
    });
    walk(M.ents, 1, 0);
    const grp = {};
    Object.keys(cnt).forEach(n => {
      const B = M.blocks[n]; if (!B) return;
      const sg = blockSig(B, k), anon = /^\*U/i.test(n), key = anon ? `*${sg.w}x${sg.h}:${sg.n}` : n;
      const g = grp[key] = grp[key] || { key, name: anon ? "" : n, anon, n: 0, w: sg.w, h: sg.h, svg: blockSvg(B), xref: B.xref };
      g.n += cnt[n];
    });
    R.blocks = Object.values(grp).filter(g => !g.xref).sort((a, b) => b.n - a.n);
    const dw = {}; R.doors.forEach(d => { dw[d.w] = (dw[d.w] || 0) + 1; });
    R.doors = Object.keys(dw).map(w => ({ key: "door:" + w, w: +w, n: dw[w] })).sort((a, b) => a.w - b.w);

    // walls: parallel pairs of lines at 8 to 36 cm, the overlapping length counted once per pair
    const byAng = {};
    segs.forEach((s, i) => { let a = Math.atan2(s[3] - s[1], s[2] - s[0]); if (a < 0) a += Math.PI; if (a >= Math.PI - 1e-9) a = 0;
      const key = Math.round(a * 180 / Math.PI * 2) % 360; (byAng[key] = byAng[key] || []).push(i); s.push(a); });
    // A pair counts only when the two lines are truly parallel (walls are drawn exactly) and the spacing does not repeat
    // on either side: evenly repeated lines are exploded hatching, stair treads or louvres, not wall faces.
    const thick = {}, Tmin = 0.08, Tmax = 0.36, done = new Set(), cand = [];
    Object.keys(byAng).forEach(key => {
      const ids = byAng[key].concat(byAng[(+key + 1) % 360] || []);
      const a = byAng[key].length ? segs[byAng[key][0]][5] : 0, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
      const L = ids.map(i => { const s = segs[i], c = s[0] * nx + s[1] * ny, t1 = s[0] * ux + s[1] * uy, t2 = s[2] * ux + s[3] * uy; return { i, a: s[5], c, t1: Math.min(t1, t2), t2: Math.max(t1, t2) }; }).sort((p, q) => p.c - q.c);
      for (let p = 0; p < L.length; p++) {
        for (let q = p + 1, lim = p + 400; q < L.length && q < lim && L[q].c - L[p].c <= Tmax + 0.005; q++) {   // bounded for dense hatching
          const d = L[q].c - L[p].c; if (d < Tmin - 0.005) continue;
          let da = Math.abs(L[p].a - L[q].a); if (da > Math.PI / 2) da = Math.PI - da; if (da > 0.0005) continue;
          const pk = L[p].i < L[q].i ? L[p].i + ":" + L[q].i : L[q].i + ":" + L[p].i; if (done.has(pk)) continue; done.add(pk);
          const ov = Math.min(L[p].t2, L[q].t2) - Math.max(L[p].t1, L[q].t1); if (ov < 0.2) continue;
          cand.push({ lo: L[p].i, hi: L[q].i, d, ov });
        }
      }
    });
    const up = {}, dn = {};
    cand.forEach(c => { (up[c.lo] = up[c.lo] || []).push(c.d); (dn[c.hi] = dn[c.hi] || []).push(c.d); });
    const rep = (arr, d) => !!arr && arr.some(x => Math.abs(x - d) < 0.012);
    cand.forEach(c => {
      if (rep(dn[c.lo], c.d) || rep(up[c.hi], c.d)) return;
      const tcm = Math.round(c.d * 100), tk = Math.min(35, Math.max(10, Math.round(tcm / 5) * 5));
      thick[tk] = (thick[tk] || 0) + c.ov;
    });
    R.walls = Object.keys(thick).map(t => ({ key: "wall:" + t, t: +t, len: thick[t] })).sort((a, b) => a.t - b.t);
    R.layers = Object.values(LY).filter(l => l.n).sort((a, b) => b.len - a.len);
    R.spaceArea = R.spaces.filter(s => !s.isOutline).reduce((a, s) => a + s.area, 0);
    R.counts = { ents: M.ents.length, blocks: Object.keys(M.blocks).length, texts: texts.length };
    return R;
  }

  const api = { parse, analyze, polyArea, unitScale };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DXF = api;
})(typeof window !== "undefined" ? window : globalThis);
