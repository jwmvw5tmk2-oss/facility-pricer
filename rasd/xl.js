// Excel export and import, and the printed report with charts. Loaded after app.js.
(() => {
  // ---------- zip ----------
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const enc = new TextEncoder(), dec = new TextDecoder();
  const pipe = async (b, t) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());
  async function zip(files) {
    const parts = [], cen = []; let off = 0;
    for (const f of files) {
      const raw = enc.encode(f.data), comp = await pipe(raw, new CompressionStream('deflate-raw')), name = enc.encode(f.name), crc = crc32(raw);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 8, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, comp.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, name.length, true);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 8, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, comp.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      parts.push(new Uint8Array(h.buffer), name, comp); cen.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + comp.length;
    }
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cen.reduce((a, b) => a + b.length, 0), true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  async function unzip(buf) {
    const u = new Uint8Array(buf), v = new DataView(buf); let e = -1;
    for (let i = u.length - 22; i >= Math.max(0, u.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('bad zip');
    const files = {}; let p = v.getUint32(e + 16, true);
    for (let i = 0, n = v.getUint16(e + 10, true); i < n; i++) {
      const nl = v.getUint16(p + 28, true), lo = v.getUint32(p + 42, true);
      const ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      files[dec.decode(u.subarray(p + 46, p + 46 + nl))] = { m: v.getUint16(p + 10, true), data: u.subarray(ds, ds + v.getUint32(p + 20, true)) };
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => { const f = files[name.replace(/^\//, '')]; if (!f) return null; return dec.decode(f.m === 8 ? await pipe(f.data, new DecompressionStream('deflate-raw')) : f.data); };
  }

  // ---------- xlsx writer ----------
  const xe = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  const colL = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const serial = s => { const d = parse(s); return d ? Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5) : null; };
  // style ids: 1 title, 2 note, 3 header, 4 text, 5 date, 6 number, 7 percent, 8 total text, 9 total number, 10 total percent,
  // 11 kpi label, 12 kpi number, 13 kpi percent, 14 section, 15 input text, 16 input date, 17 input number, 18 integer
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>
<fonts count="7"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="15"/><color rgb="FF1F4F4B"/><name val="Arial"/></font><font><sz val="9"/><color rgb="FF666666"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><color rgb="FF1F4F4B"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FF1F4F4B"/><name val="Arial"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F6B66"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF2E4"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF6CC"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCFD8D4"/></left><right style="thin"><color rgb="FFCFD8D4"/></right><top style="thin"><color rgb="FFCFD8D4"/></top><bottom style="thin"><color rgb="FFCFD8D4"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="20"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="9" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="165" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="9" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" wrapText="1"/></xf>
<xf numFmtId="165" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="9" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="1" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  function cellXML(ref, c) {
    if (c === null || c === undefined) return '';
    const o = typeof c === 'object' ? c : { v: c };
    const s = o.s ? ` s="${o.s}"` : '';
    if (o.f) return `<c r="${ref}"${s}><f>${xe(o.f)}</f>${typeof o.v === 'number' && isFinite(o.v) ? `<v>${o.v}</v>` : ''}</c>`;
    if (o.v === null || o.v === undefined || o.v === '') return s ? `<c r="${ref}"${s}/>` : '';
    if (typeof o.v === 'number') return isFinite(o.v) ? `<c r="${ref}"${s}><v>${o.v}</v></c>` : '';
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`;
  }
  function sheetXML(sh) {
    let x = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`;
    x += `<sheetViews><sheetView workbookViewId="0"${sh.ltr ? '' : ' rightToLeft="1"'}${sh.first ? ' tabSelected="1"' : ''}>${sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`;
    if (sh.cols) x += '<cols>' + sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
    x += '<sheetData>' + sh.rows.map((r, ri) => r ? `<row r="${ri + 1}"${r.ht ? ` ht="${r.ht}" customHeight="1"` : ''}>${r.map((c, ci) => cellXML(colL(ci) + (ri + 1), c)).join('')}</row>` : '').join('') + '</sheetData>';
    if (sh.filter) x += `<autoFilter ref="${sh.filter}"/>`;
    if (sh.merges && sh.merges.length) x += `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
    if (sh.dv && sh.dv.length) x += `<dataValidations count="${sh.dv.length}">${sh.dv.map(d => `<dataValidation type="list" allowBlank="1" showErrorMessage="${d.free ? 0 : 1}" sqref="${d.ref}"><formula1>${xe(d.f)}</formula1></dataValidation>`).join('')}</dataValidations>`;
    return x + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }
  async function book(sheets) {
    sheets[0].first = true;
    const qn = n => `'${n.replace(/'/g, "''")}'`;
    const names = sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xe(qn(s.name))}!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '').join('');
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>` },
      { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(sheets.title || '')}</dc:title><dc:creator>${xe((S.me && S.me.full_name) || '')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
      { name: 'docProps/app.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>` },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}</workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: STYLES },
      ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXML(s) })),
    ];
    return zip(files);
  }
  function saveBlob(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const safeName = s => String(s).replace(/[\\/:*?"<>|]/g, '-');

  // ---------- shared columns ----------
  const TASK_HEAD = ['م', 'الموظف', 'الوحدة أو المحفظة', 'المشروع', 'الجهة', 'نوع المهمة', 'نوع العمل', 'عاجلة', 'وصف مختصر لما تم', 'تاريخ الاستلام', 'وزن يدوي (اختياري)', 'الوزن', 'تاريخ الاستحقاق', 'تاريخ الإنجاز', 'سبب التوقف (إن وجد)', 'الحالة', 'ملاحظات'];
  const TASK_COLS = [5, 22, 24, 30, 26, 34, 14, 8, 46, 13, 11, 8, 13, 13, 24, 18, 26];
  const typesSheet = () => ({
    name: 'جدول الأوزان', cols: [46, 10, 16, 10], freeze: 1,
    rows: [['نوع المهمة', 'الوزن', 'المدة المعتادة (أيام عمل)', 'مفعل'].map(v => ({ v, s: 3 })),
      ...S.types.map(t => [{ v: t.name, s: 4 }, { v: num(t.weight), s: 6 }, { v: num(t.duration), s: 18 }, { v: t.active ? 'نعم' : 'لا', s: 4 }])],
  });
  const teamSheet = () => ({
    name: 'الفريق', cols: [30, 34, 26], freeze: 1,
    rows: [['اسم الموظف', 'الإيميل', 'الوحدة أو المحفظة المتاحة'].map(v => ({ v, s: 3 })),
      ...Array.from({ length: Math.max(S.profiles.length, S.units.length) }, (_, i) => [{ v: (S.profiles[i] || {}).full_name || '', s: 4 }, { v: (S.profiles[i] || {}).email || '', s: 4 }, { v: (S.units[i] || {}).name || '', s: 4 }])],
  });

  // ---------- export ----------
  async function exportXlsx(scope, p) {
    const cut = cutoffISO(p.e);
    const people = typeof dashPeople === 'function' ? dashPeople() : (isManager() ? S.profiles : [S.me]);
    const all = stats(scope, p.s, p.e);
    const rows = people.map(pr => Object.assign(stats(scope.filter(t => t.user_id === pr.id), p.s, p.e), { name: pr.full_name || pr.email, id: pr.id }));
    const units = {};
    for (const t of scope) { if (!inPeriod(t, p.s, p.e)) continue; const st = statusAt(t, cut); const u = units[t.unit] ||= { name: t.unit, count: 0, assigned: 0, done: 0, run: 0, late: 0, stop: 0, doneN: 0, onTime: 0 }; u.count++; u.assigned += t._w; u[st] += t._w; if (st === 'done') { u.doneN++; if (t.done_date <= t._due) u.onTime++; } }
    const year = parse(p.e).getFullYear();
    const monthly = MONTHS.map((_, m) => scope.filter(t => t.done_date && parse(t.done_date).getFullYear() === year && parse(t.done_date).getMonth() === m).reduce((a, t) => a + t._w, 0));
    const R = v => Math.round(v * 10) / 10;
    const sum = [];
    sum[0] = [{ v: 'تقرير منجزات الفريق بالأوزان', s: 1 }]; sum[0].ht = 24;
    sum[1] = [{ v: p.label, s: 2 }];
    sum[2] = [{ v: `تاريخ القياس ${fmt(cut)}، صدر من منصة رصد بتاريخ ${fmt(new Date())}`, s: 2 }];
    const K = [['الوزن المسند', R(all.assigned), 12, `${all.count} مهمة`], ['الوزن المنجز', R(all.done), 12, `${all.doneN} مهمة منجزة`], ['جارية ضمن المدة', R(all.run), 12, 'ما تنحسب على أحد'], ['الوزن المتأخر', R(all.late), 12, `${all.lateN} مهمة متأخرة`], ['متوقفة لسبب خارجي', R(all.stop), 12, `${all.stopN} مهمة`], ['نسبة الإنجاز', all.rate, 13, 'المنجز على المنجز والمتأخر'], ['الالتزام بالمواعيد', all.ontimeRate, 13, 'من المهام المنجزة']];
    sum[4] = K.map(k => ({ v: k[0], s: 11 }));
    sum[5] = K.map(k => ({ v: k[1] === null ? '-' : k[1], s: k[1] === null ? 11 : k[2] })); sum[5].ht = 26;
    sum[6] = K.map(k => ({ v: k[3], s: 11 }));
    let r = 8;
    sum[r++] = [{ v: 'المؤشرات حسب الموظف', s: 14 }];
    const EH = ['الموظف', 'عدد المهام', 'الوزن المسند', 'المنجز', 'جارية ضمن المدة', 'متأخرة', 'متوقفة', 'نسبة الإنجاز', 'الالتزام بالمواعيد', 'ملاحظة'];
    sum[r++] = EH.map(v => ({ v, s: 3 }));
    const e0 = r + 1;
    for (const x of rows) {
      const row = r + 1;
      sum[r++] = [{ v: x.name, s: 4 }, { v: x.count, s: 18 }, { v: R(x.assigned), s: 6 }, { v: R(x.done), s: 6 }, { v: R(x.run), s: 6 }, { v: R(x.late), s: 6 }, { v: R(x.stop), s: 6 },
        { f: `IF((D${row}+F${row})>0,D${row}/(D${row}+F${row}),"-")`, v: x.rate === null ? undefined : x.rate, s: 7 }, { v: x.ontimeRate === null ? '-' : x.ontimeRate, s: 7 },
        { v: x.count === 0 ? 'لا توجد مهام مسجلة خلال الفترة' : x.lateN ? 'فيه مهام متأخرة' : x.run ? 'فيه مهام جارية ضمن مدتها' : '', s: 4 }];
    }
    const e1 = r, tr = r + 1;
    sum[r++] = [{ v: 'الإجمالي', s: 8 }, ...['B', 'C', 'D', 'E', 'F', 'G'].map((c, i) => ({ f: `SUM(${c}${e0}:${c}${e1})`, v: [all.count, R(all.assigned), R(all.done), R(all.run), R(all.late), R(all.stop)][i], s: i ? 9 : 19 })),
      { f: `IF((D${tr}+F${tr})>0,D${tr}/(D${tr}+F${tr}),"-")`, v: all.rate === null ? undefined : all.rate, s: 10 }, { v: all.ontimeRate === null ? '-' : all.ontimeRate, s: 10 }, { v: '', s: 8 }];
    r++;
    sum[r++] = [{ v: 'المؤشرات حسب الوحدة أو المحفظة', s: 14 }];
    sum[r++] = ['الوحدة أو المحفظة', 'عدد المهام', 'الوزن المسند', 'المنجز', 'جارية ضمن المدة', 'متأخرة', 'متوقفة', 'نسبة الإنجاز'].map(v => ({ v, s: 3 }));
    const us = Object.values(units).sort((a, b) => b.assigned - a.assigned);
    if (!us.length) sum[r++] = [{ v: 'ما فيه مهام في الفترة', s: 4 }];
    for (const u of us) { const row = r + 1; sum[r++] = [{ v: u.name, s: 4 }, { v: u.count, s: 18 }, { v: R(u.assigned), s: 6 }, { v: R(u.done), s: 6 }, { v: R(u.run), s: 6 }, { v: R(u.late), s: 6 }, { v: R(u.stop), s: 6 }, { f: `IF((D${row}+F${row})>0,D${row}/(D${row}+F${row}),"-")`, v: (u.done + u.late) ? u.done / (u.done + u.late) : undefined, s: 7 }]; }
    r++;
    sum[r++] = [{ v: `الوزن المنجز شهر بشهر لسنة ${year}`, s: 14 }];
    sum[r++] = ['الشهر', 'الوزن المنجز'].map(v => ({ v, s: 3 }));
    const m0 = r + 1;
    MONTHS.forEach((m, i) => { sum[r++] = [{ v: m, s: 4 }, { v: R(monthly[i]), s: 6 }]; });
    const m1 = r;
    sum[r++] = [{ v: 'الإجمالي', s: 8 }, { f: `SUM(B${m0}:B${m1})`, v: R(monthly.reduce((a, b) => a + b, 0)), s: 9 }];
    const tasks = scope.filter(t => inPeriod(t, p.s, p.e)).sort((a, b) => nameOf(a.user_id).localeCompare(nameOf(b.user_id), 'ar') || a.received_date.localeCompare(b.received_date));
    const log = [[{ v: 'سجل المهام', s: 1 }], [{ v: `${p.label}، تاريخ القياس ${fmt(cut)}. تقدر تعدل أو تضيف صفوف بنفس الخانات وترجع ترفع الملف من زر الاستيراد في التطبيق.`, s: 2 }], null, TASK_HEAD.map(v => ({ v, s: 3 }))];
    log[0].ht = 24; log[3].ht = 30;
    tasks.forEach((t, i) => log.push([{ v: i + 1, s: 18 }, { v: nameOf(t.user_id), s: 4 }, { v: t.unit, s: 4 }, { v: t.project, s: 4 }, { v: t.entity || '', s: 4 }, { v: t.type_name, s: 4 }, { v: kindOf(t) || 'غير محدد', s: 4 }, { v: t.urgent ? 'نعم' : 'لا', s: 4 }, { v: t.description, s: 4 },
      { v: serial(t.received_date), s: 5 }, { v: num(t.manual_weight) > 0 ? num(t.manual_weight) : null, s: 6 }, { v: R(t._w), s: 6 }, { v: serial(t._due), s: 5 }, { v: t.done_date ? serial(t.done_date) : null, s: 5 },
      { v: t.stop_reason || '', s: 4 }, { v: ST[visStatus(t, cut)].label, s: 4 }, { v: t.notes || '', s: 4 }]));
    const sheets = [
      { name: 'الملخص', cols: [30, 14, 14, 14, 16, 14, 14, 14, 16, 30], rows: sum, merges: ['A1:J1', 'A2:J2', 'A3:J3'] },
      { name: 'سجل المهام', cols: TASK_COLS, rows: log, freeze: 4, filter: `A4:P${Math.max(5, tasks.length + 4)}`, merges: ['A1:P1', 'A2:P2'] },
      typesSheet(),
    ];
    sheets.title = 'تقرير منجزات الفريق بالأوزان';
    saveBlob(await book(sheets), safeName(`منجزات ${p.label}.xlsx`));
    toast('تم تنزيل ملف Excel في مجلد التنزيلات');
  }
  // نموذج التعبئة البسيط: صف لكل مهمة، والقوائم جاهزة، ونوع العمل اختيار واحد من ثلاثة
  const FILL_HEAD = ['م', 'الموظف', 'الوحدة أو المحفظة', 'المشروع', 'الجهة', 'نوع المهمة', 'نوع العمل', 'وصف مختصر لما تم', 'تاريخ الاستلام', 'تاريخ الإنجاز'];
  const FILL_COLS = [5, 24, 26, 34, 30, 40, 16, 48, 14, 14];
  async function templateXlsx() {
    const log = [[{ v: 'عبي صف لكل مهمة. اختار من القوائم، أو اكتب مشروع أو نوع مهمة جديد مو موجود فيها. بعدها ارفع الملف في رصد من صفحة رفع ملف المنجزات.', s: 14 }], FILL_HEAD.map(v => ({ v, s: 3 }))];
    log[0].ht = 24; log[1].ht = 28;
    const inS = [18, 15, 15, 15, 15, 15, 15, 15, 16, 16];
    for (let i = 0; i < 200; i++) log.push(inS.map((s, c) => c === 0 ? { v: i + 1, s } : { v: null, s }));
    const n = 202, kinds = ['إعداد', 'مراجعة لغوية', 'مراجعة فنية', 'تطوير'];
    const team = S.profiles.filter(p => p.role !== 'viewer').map(p => p.full_name || p.email);
    const ents = typeof entityList === 'function' ? entityList() : [];
    const lists = Array.from({ length: Math.max(team.length, S.units.length, S.types.length, 4, ents.length) }, (_, i) => [team[i], (S.units[i] || {}).name, (S.types[i] || {}).name, kinds[i], ents[i]].map(v => ({ v: v || null, s: 4 })));
    const sheets = [
      { name: 'المهام', cols: FILL_COLS, rows: log, freeze: 2, merges: ['A1:J1'], dv: [
        { ref: `B3:B${n}`, f: `'القوائم'!$A$1:$A$${Math.max(1, team.length)}` }, { ref: `C3:C${n}`, f: `'القوائم'!$B$1:$B$${Math.max(1, S.units.length)}`, free: true }, ...(ents.length ? [{ ref: `E3:E${n}`, f: `'القوائم'!$E$1:$E$${ents.length}`, free: true }] : []), { ref: `F3:F${n}`, f: `'القوائم'!$C$1:$C$${Math.max(1, S.types.length)}`, free: true }, { ref: `G3:G${n}`, f: `'القوائم'!$D$1:$D$4` }] },
      { name: 'القوائم', cols: [30, 34, 50, 16, 34], rows: lists },
    ];
    sheets.title = 'نموذج منجزات رصد';
    saveBlob(await book(sheets), 'نموذج منجزات رصد.xlsx');
    toast('تم تنزيل النموذج في مجلد التنزيلات');
  }

  // ---------- xlsx reader ----------
  async function readBook(file) {
    const get = await unzip(await file.arrayBuffer());
    const X = s => new DOMParser().parseFromString(s, 'application/xml');
    const wb = X(await get('xl/workbook.xml')), rels = X(await get('xl/_rels/workbook.xml.rels'));
    const tgt = {}; for (const r of rels.getElementsByTagName('Relationship')) tgt[r.getAttribute('Id')] = r.getAttribute('Target');
    const ss = []; const sst = await get('xl/sharedStrings.xml');
    if (sst) for (const si of X(sst).getElementsByTagName('si')) ss.push([...si.childNodes].filter(n => n.localName === 't' || n.localName === 'r').map(n => n.localName === 't' ? n.textContent : [...n.childNodes].filter(m => m.localName === 't').map(m => m.textContent).join('')).join(''));
    const out = [];
    for (const sh of wb.getElementsByTagName('sheet')) {
      const t = tgt[sh.getAttribute('r:id')]; if (!t) continue;
      const xml = await get(t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '')); if (!xml) continue;
      const rows = [];
      for (const c of X(xml).getElementsByTagName('c')) {
        const m = /^([A-Z]+)(\d+)$/.exec(c.getAttribute('r') || ''); if (!m) continue;
        const ci = [...m[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, ri = Number(m[2]);
        const ty = c.getAttribute('t'), vEl = [...c.childNodes].find(n => n.localName === 'v');
        let v = null;
        if (ty === 's') v = vEl ? ss[Number(vEl.textContent)] : null;
        else if (ty === 'inlineStr') v = [...c.getElementsByTagName('t')].map(n => n.textContent).join('');
        else if (ty === 'str') v = vEl ? vEl.textContent : null;
        else if (ty === 'b') v = vEl ? vEl.textContent === '1' : null;
        else if (ty === 'e') v = null;
        else if (vEl) v = Number(vEl.textContent);
        (rows[ri] ||= [])[ci] = v;
      }
      out.push({ name: sh.getAttribute('name'), rows });
    }
    return out;
  }
  const digits = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const clean = s => digits(s).replace(/[‎‏‪-‮ـ]/g, '').replace(/\s+/g, ' ').trim();
  const normHead = s => clean(s).replace(/\(.*?\)/g, '').replace(/[ًٌٍَُِّْ]/g, '').trim();
  const normName = s => clean(s).replace(/^(م|د|أ|المهندس|الدكتور|المهندسة|الدكتورة)\s*\.?\s+/, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s/g, '').toLowerCase();
  const FIELDS = { eng: ['الموظف', 'اسم الموظف', 'المهندس', 'اسم المهندس'], unit: ['الوحدة أو المحفظة', 'الوحدة', 'المحفظة'], project: ['المشروع', 'اسم المشروع'], entity: ['الجهة', 'الجهة المستفيدة', 'المنظمة', 'الجهة أو المنظمة'], type: ['نوع المهمة', 'المهمة'], urgent: ['عاجلة', 'عاجل'],
    kind: ['نوع العمل'], rev: ['تصنيف المراجعة', 'نوع المراجعة'], desc: ['وصف مختصر لما تم', 'الوصف', 'وصف المهمة', 'ما تم'], rec: ['تاريخ الاستلام', 'الاستلام'], mw: ['وزن يدوي'], w: ['الوزن'], done: ['تاريخ الإنجاز', 'الإنجاز'], stop: ['سبب التوقف'], notes: ['ملاحظات', 'الملاحظات'] };
  function toISO(v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') { if (v < 20000 || v > 80000) return null; const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
    const s = clean(v); let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return valid(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s))) return valid(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
    return null;
  }
  function valid(y, m, d) { const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? iso(x) : null; }
  const yes = v => v === true || ['نعم', 'yes', 'y', 'true', '1', 'عاجلة', 'عاجل', '✓'].includes(clean(v).toLowerCase());
  const numv = v => { if (typeof v === 'number') return v; const s = clean(v).replace(',', '.'); return s && isFinite(+s) ? +s : null; };

  function analyse(books) {
    let sheet = null, hr = -1, map = null;
    const order = [...books].sort((a, b) => (b.name === 'سجل المهام') - (a.name === 'سجل المهام'));
    for (const b of order) {
      for (let r = 1; r <= Math.min(20, b.rows.length - 1); r++) {
        const row = b.rows[r]; if (!row) continue;
        const heads = row.map(normHead);
        const m = {};
        for (const [k, names] of Object.entries(FIELDS)) { const i = heads.findIndex(h => names.includes(h)); if (i >= 0) m[k] = i; }
        if (m.project !== undefined && m.type !== undefined) { sheet = b; hr = r; map = m; break; }
      }
      if (sheet) break;
    }
    if (!sheet) return { error: 'ما لقيت جدول فيه خانات المشروع ونوع المهمة. استخدم نموذج الاستيراد أو ملف مصدر من التطبيق.' };
    const types = new Map(S.types.map(t => [normHead(t.name), t]));
    const people = new Map(); for (const p of S.profiles) { if (p.full_name) people.set(normName(p.full_name), p); if (p.email) people.set(p.email.toLowerCase(), p); }
    const unitSet = new Set(S.units.map(u => u.name));
    const keyOf = t => [t.user_id, clean(t.project), clean(t.type_name), t.received_date, clean(t.description)].join('|');
    const seen = new Set(S.tasks.map(keyOf));
    const items = []; let blanks = 0;
    const g = (row, k) => map[k] === undefined ? null : row[map[k]];
    for (let r = hr + 1; r < sheet.rows.length; r++) {
      const row = sheet.rows[r] || [];
      const project = clean(g(row, 'project')), typeIn = clean(g(row, 'type')), engIn = clean(g(row, 'eng'));
      if (!project && !typeIn && !clean(g(row, 'desc')) && !g(row, 'rec')) { if (++blanks > 30) break; continue; }
      blanks = 0;
      const errs = [], warns = [];
      let user = S.me;
      if (engIn) {
        const p = people.get(normName(engIn)) || people.get(engIn.toLowerCase());
        if (!p) errs.push(`الموظف ${engIn} مو موجود في الفريق`);
        else if (p.role === 'viewer') errs.push(`${engIn} مشاهد فقط، ما تنضاف له مهام`);
        else if (p.id !== S.me.id && !S.isAdmin && !S.me.can_import_all) errs.push('ما تقدر تضيف مهام باسم غيرك');
        else user = p;
      }
      const rec = toISO(g(row, 'rec')), done = toISO(g(row, 'done'));
      if (!project) errs.push('المشروع فاضي');
      if (!rec) errs.push(rec === '' ? 'تاريخ الاستلام فاضي' : 'تاريخ الاستلام مو مفهوم');
      if (done === null) errs.push('تاريخ الإنجاز مو مفهوم');
      if (rec && done && done < rec) errs.push('تاريخ الإنجاز قبل الاستلام');
      const ty = types.get(normHead(typeIn));
      const mw = numv(g(row, 'mw')), w = numv(g(row, 'w'));
      let manual = mw > 0 ? mw : null;
      if (!typeIn) errs.push('نوع المهمة فاضي');
      else if (!ty) { if (manual || w > 0) { manual = manual || w; warns.push('نوع مهمة جديد، وبينحسب بالوزن المكتوب'); } else warns.push('نوع مهمة جديد مو في جدول الأوزان، بينحسب بوزن 1 لحد ما يتحدد وزنه في صفحة الأوزان'); }
      else if (!manual && map.mw === undefined && w > 0 && Math.abs(w - num(ty.weight)) > 0.001) manual = w;
      // نوع العمل إلزامي، والمراجعة لازم تتحدد لغوية أو فنية
      const kIn = clean(g(row, 'kind')), rIn = clean(g(row, 'rev'));
      let wk = null;
      if (/تطوير/.test(kIn)) wk = 'تطوير';
      else if (/لغو/.test(kIn)) wk = 'مراجعة لغوية';
      else if (/مراجع/.test(kIn) && /فني/.test(kIn)) wk = 'مراجعة فنية';
      else if (/[اإ]عداد/.test(kIn)) wk = 'إعداد';
      else if (/مراجع/.test(kIn)) { if (/لغو/.test(rIn)) wk = 'مراجعة لغوية'; else if (/فني/.test(rIn)) wk = 'مراجعة فنية'; else errs.push('اختار تصنيف المراجعة: لغوية أو فنية'); }
      else if (!kIn) errs.push('نوع العمل فاضي: إعداد أو مراجعة أو تطوير');
      else errs.push(`نوع العمل ${kIn} مو مفهوم، اختار إعداد أو مراجعة أو تطوير`);
      let unit = clean(g(row, 'unit'));
      if (!unit) unit = lastUnit();
      else if (!unitSet.has(unit)) warns.push('الوحدة مو من القائمة');
      const data = { user_id: user.id, unit, project, entity: clean(g(row, 'entity')) || null, type_name: ty ? ty.name : typeIn, urgent: yes(g(row, 'urgent')), description: clean(g(row, 'desc')), received_date: rec || null,
        manual_weight: manual, done_date: done || null, stop_reason: clean(g(row, 'stop')) || null, notes: clean(g(row, 'notes')) || null, work_kind: wk, source: 'manual' };
      const key = keyOf(data);
      const dup = !errs.length && seen.has(key);
      if (!errs.length && !dup) seen.add(key);
      items.push({ r, data, errs, warns, dup, who: engIn || user.full_name || user.email });
    }
    return { sheet: sheet.name, items };
  }

  // ---------- رفع ملف المنجزات ----------
  // الملف ينقرا ويتضاف تلقائيا: الصفوف الجاهزة تنزل في النظام فورا، والمكررة تتخطى، واللي فيها ملاحظة تتعرض للتعديل، ومعاها زر تراجع
  let lastUp = null;
  async function runImport(f, box) {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) { toast('الملف لازم يكون بصيغة xlsx. افتحه في Excel واحفظه باسم Excel Workbook', 1); return; }
    box.innerHTML = '<div class="empty"><span class="spin"></span><div class="hint" style="margin-top:8px">جاري قراءة الملف وإضافة المهام</div></div>';
    let res;
    try { res = analyse(await readBook(f)); } catch (e) { res = { error: 'ما قدرت أقرا الملف. تأكد إنه ملف Excel سليم ومو مقفول بكلمة مرور.' }; }
    if (res.error) { box.innerHTML = `<div class="im-err">${esc(res.error)}</div>`; return; }
    const ok = res.items.filter(i => !i.errs.length && !i.dup), bad = res.items.filter(i => i.errs.length), dup = res.items.filter(i => i.dup);
    const ids = []; let fail = '';
    // اللي عنده صلاحية الرفع للفريق يضيف عن طريق دالة في السيرفر: تتأكد من الصلاحية وتتخطى المكرر عند أي موظف
    const viaRpc = !S.isAdmin && ok.some(x => x.data.user_id !== S.me.id);
    try {
      for (let i = 0; i < ok.length; i += 100) {
        const part = ok.slice(i, i + 100);
        if (viaRpc) {
          const r = await sb('/rest/v1/rpc/import_tasks', { method: 'POST', body: { items: part.map(x => x.data) } });
          for (const x of r || []) { if (x.dup) { part[x.idx].dup = true; } else if (x.task_id) ids.push(x.task_id); }
        } else {
          const r = await sb('/rest/v1/tasks?select=id', { method: 'POST', body: part.map(x => x.data), headers: { Prefer: 'return=representation' } });
          for (const x of r || []) ids.push(x.id);
        }
      }
    } catch (e) { fail = e.message; }
    if (viaRpc) { for (const x of ok.filter(x => x.dup)) dup.push(x); ok.splice(0, ok.length, ...ok.filter(x => !x.dup)); }
    if (ids.length) { try { await loadTasks(); } catch (e) { } }
    lastUp = ids.length ? { ids, name: f.name } : null;
    const sep = curLang() === 'en' ? ', ' : '، ';
    const row = i => `<tr class="${i.errs.length ? 'im-bad' : i.dup ? 'im-dup' : 'im-ok'}"><td class="num">${i.r}</td><td>${esc(i.who)}</td><td>${esc(i.data.project)}</td><td>${esc(i.data.type_name)}</td><td>${esc(i.data.work_kind || '')}</td><td class="num">${i.data.received_date ? fmt(i.data.received_date) : ''}</td><td class="num">${i.data.done_date ? fmt(i.data.done_date) : ''}</td><td>${i.errs.length ? i.errs.map(e => esc(T(e))).join(sep) : i.dup ? 'موجودة أصلا' : 'انضافت'}${i.warns.length ? `<div class="hint">${i.warns.map(e => esc(T(e))).join(sep)}</div>` : ''}</td></tr>`;
    const shown = [...bad, ...ok, ...dup].slice(0, 400);
    box.innerHTML = `<div class="im-sum"><div class="ok"><b>${ids.length}</b><span>مهمة انضافت للنظام</span></div><div class="dup"><b>${dup.length}</b><span>موجودة أصلا وما انضافت تاني</span></div><div class="bad"><b>${bad.length}</b><span>صف فيه ملاحظة، عدله وارفع الملف تاني</span></div></div>
      ${fail ? `<div class="im-err">${esc((ids.length ? `انضافت ${ids.length} مهمة وبعدها وقفت الإضافة: ` : 'ما قدرت أضيف المهام: ') + fail)}</div>` : ''}
      <p class="hint">من شيت ${esc(res.sheet)} في الملف ${esc(f.name)}</p>
      ${ids.length ? `<div class="row" style="margin-bottom:10px"><button class="btn sm ghost" id="upUndo">${ICON.trash}تراجع عن إضافة الملف دا</button></div>` : ''}
      <div class="tblwrap im-tbl"><table class="tbl"><thead><tr><th>الصف</th><th>الموظف</th><th>المشروع</th><th>نوع المهمة</th><th>نوع العمل</th><th>الاستلام</th><th>الإنجاز</th><th>النتيجة</th></tr></thead><tbody>${shown.map(row).join('')}</tbody></table></div>`;
    translateTree(box);
    const u = box.querySelector('#upUndo');
    if (u) u.onclick = async () => {
      if (!confirmInline(u)) return;
      u.disabled = true;
      try {
        if (viaRpc) await sb('/rest/v1/rpc/undo_import', { method: 'POST', body: { ids } });
        else for (let i = 0; i < ids.length; i += 100) await sb(`/rest/v1/tasks?id=in.(${ids.slice(i, i + 100).join(',')})`, { method: 'DELETE' });
        lastUp = null; await loadTasks(); toast(`اتشالت ${ids.length} مهمة من الملف`); box.innerHTML = '<div class="hint">اتشالت مهام الملف. تقدر ترفع ملف تاني.</div>';
      } catch (e) { toast(e.message, 1); u.disabled = false; }
    };
    if (ids.length) toast(`انضافت ${ids.length} مهمة من الملف`);
  }
  function pageUpload() {
    setTitle('رفع ملف المنجزات');
    $('#page').innerHTML = `<div class="card up-card">
      <h3>${UPI}<span>رفع ملف المنجزات</span></h3>
      <ol class="up-steps"><li><b>نزل النموذج</b><span>ملف Excel بسيط فيه قوائم جاهزة للموظفين والوحدات وأنواع المهام.</span></li><li><b>عبيه</b><span>صف لكل مهمة، ونوع العمل إلزامي: إعداد أو مراجعة لغوية أو مراجعة فنية أو تطوير.</span></li><li><b>ارفعه هنا</b><span>المهام الجاهزة تنزل في النظام تلقائيا، والمكررة ما بتنضاف مرتين.</span></li></ol>
      <div class="row" style="margin:4px 0 14px"><button class="btn" id="upTpl">${ICON.export}تنزيل النموذج</button></div>
      <label class="im-drop" id="upDrop"><input type="file" id="upFile" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
        <b>اختار ملف Excel أو اسحبه هنا</b><span>ملفات xlsx، زي نموذج منجزات رصد أو ملف مصدر من التطبيق</span></label>
      <div id="upRes" style="margin-top:16px"></div></div>`;
    const box = $('#upRes');
    $('#upTpl').onclick = () => templateXlsx().catch(e => toast(e.message, 1));
    $('#upFile').onchange = e => { runImport(e.target.files[0], box); e.target.value = ''; };
    const dz = $('#upDrop');
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('over'); runImport(e.dataTransfer.files[0], box); });
  }
  window.pageUpload = pageUpload;
  function openImport() { S.page = 'upload'; render(); }
  window.openImport = openImport;
  const upCss = document.createElement('style');
  upCss.textContent = `.up-card h3{display:flex;align-items:center;gap:8px}.up-card h3 svg{width:20px;height:20px}
.up-steps{list-style:none;padding:0;margin:6px 0 10px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;counter-reset:st}
.up-steps li{counter-increment:st;border:1px solid var(--line);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:4px}
.up-steps li b::before{content:counter(st) ". ";color:var(--neon)}.up-steps li span{font-size:12.5px;color:var(--muted)}
@media (max-width:760px){.up-steps{grid-template-columns:1fr}}`;
  document.head.appendChild(upCss);

  // ---------- printed charts ----------
  const PC = { done: '#1f9d6b', run: '#e8890c', late: '#d93a4f', stop: '#8467d8' };
  const PS = [['done', 'المنجز'], ['run', 'جارية ضمن المدة'], ['late', 'متأخرة'], ['stop', 'متوقفة']];
  const legend = () => `<div class="pc-leg">${PS.map(([k, l]) => `<span><i style="background:${PC[k]}"></i>${l}</span>`).join('')}</div>`;
  function hbars(rows, rtl) {
    const W = 520, lab = 150, rh = 24, H = rows.length * rh + 8, plot = W - lab - 46;
    const max = Math.max(1, ...rows.map(r => r.done + r.run + r.late + r.stop));
    let g = '';
    rows.forEach((r, i) => {
      const y = 4 + i * rh; let x = rtl ? W - lab : lab;
      const nm = r.name.length > 24 ? r.name.slice(0, 23) + '..' : r.name;
      g += `<text x="${rtl ? W - lab + 8 : lab - 8}" y="${y + 15}" text-anchor="${rtl ? 'start' : 'end'}" class="pc-lb">${esc(nm)}</text>`;
      for (const [k] of PS) { const w = plot * r[k] / max; if (w <= 0) continue; if (rtl) x -= w; g += `<rect x="${x}" y="${y + 3}" width="${w}" height="${rh - 8}" fill="${PC[k]}"/>`; if (!rtl) x += w; }
      const tot = r.done + r.run + r.late + r.stop;
      g += `<text x="${rtl ? x - 5 : x + 5}" y="${y + 15}" text-anchor="${rtl ? 'end' : 'start'}" class="pc-v">${r1(tot)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="direction:ltr">${g}</svg>`;
  }
  function pdonut(r) {
    const tot = PS.reduce((a, [k]) => a + r[k], 0), R = 62, C = 2 * Math.PI * R; let off = 0, g = '';
    if (!tot) g = `<circle cx="90" cy="90" r="${R}" fill="none" stroke="#e3e8e6" stroke-width="24"/>`;
    for (const [k] of PS) { if (!r[k]) continue; const len = C * r[k] / tot; g += `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${PC[k]}" stroke-width="24" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)"/>`; off += len; }
    g += `<text x="90" y="88" text-anchor="middle" class="pc-big">${r1(tot)}</text><text x="90" y="108" text-anchor="middle" class="pc-lb">الوزن المسند</text>`;
    const rows = PS.map(([k, l]) => `<tr><td><i style="background:${PC[k]}"></i>${l}</td><td>${r1(r[k])}</td><td>${tot ? Math.round(r[k] / tot * 100) + '%' : '-'}</td></tr>`).join('');
    return `<div class="pc-dn"><svg viewBox="0 0 180 180" width="150">${g}</svg><table>${rows}</table></div>`;
  }
  function pmonths(vals, rtl) {
    const W = 520, H = 170, pb = 22, pt = 16, gap = (W - 10) / 12, bw = gap * .6, max = Math.max(1, ...vals);
    let g = `<line x1="0" x2="${W}" y1="${H - pb}" y2="${H - pb}" stroke="#cfd8d4"/>`;
    vals.forEach((v, i) => {
      const cx = rtl ? W - 5 - gap * (i + .5) : 5 + gap * (i + .5), h = (H - pb - pt) * v / max;
      if (h > 0) g += `<rect x="${cx - bw / 2}" y="${H - pb - h}" width="${bw}" height="${h}" fill="#1f6b66"/><text x="${cx}" y="${H - pb - h - 4}" text-anchor="middle" class="pc-v">${r1(v)}</text>`;
      g += `<text x="${cx}" y="${H - 6}" text-anchor="middle" class="pc-m">${MONTHS[i]}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="direction:ltr">${g}</svg>`;
  }
  function chartsHTML(scope, p) {
    const cut = cutoffISO(p.e), rtl = curLang() !== 'en';
    const all = stats(scope, p.s, p.e);
    const people = typeof dashPeople === 'function' ? dashPeople() : (isManager() ? S.profiles : [S.me]);
    const rows = people.map(pr => Object.assign(stats(scope.filter(t => t.user_id === pr.id), p.s, p.e), { name: pr.full_name || pr.email })).filter(r => r.count).sort((a, b) => (b.done + b.run + b.late + b.stop) - (a.done + a.run + a.late + a.stop));
    const units = {}; for (const t of scope) { if (!inPeriod(t, p.s, p.e)) continue; const st = statusAt(t, cut); const u = units[t.unit] ||= { name: t.unit, done: 0, run: 0, late: 0, stop: 0 }; u[st] += t._w; }
    const year = parse(p.e).getFullYear();
    const monthly = MONTHS.map((_, m) => scope.filter(t => t.done_date && parse(t.done_date).getFullYear() === year && parse(t.done_date).getMonth() === m).reduce((a, t) => a + t._w, 0));
    const us = Object.values(units).sort((a, b) => (b.done + b.run + b.late + b.stop) - (a.done + a.run + a.late + a.stop));
    return `<section class="pc"><h2>المؤشرات بالرسم</h2><div class="pc-g">
      <div class="pc-c"><h4>${(typeof canTeam === 'function' ? canTeam() : isManager()) ? 'الوزن حسب الموظف والحالة' : 'وزن مهامك حسب الحالة'}</h4>${rows.length ? hbars(rows, rtl) + legend() : '<p class="muted">ما فيه مهام في الفترة</p>'}</div>
      <div class="pc-c"><h4>توزيع الوزن حسب الحالة</h4>${pdonut(all)}</div>
      <div class="pc-c"><h4>الوزن المنجز شهر بشهر لسنة ${year}</h4>${pmonths(monthly, rtl)}</div>
      <div class="pc-c"><h4>الوزن حسب الوحدة أو المحفظة</h4>${us.length ? hbars(us, rtl) + legend() : '<p class="muted">ما فيه مهام في الفترة</p>'}</div>
    </div></section>`;
  }

  // ---------- hook into app.js ----------
  Object.assign(RASD_EN.dict, {
    'استيراد من Excel': 'Import from Excel', 'استيراد مهام من Excel': 'Import tasks from Excel', 'تنزيل نموذج فاضي للتعبئة': 'Download a blank template', 'اختر ملف Excel أو اسحبه هنا': 'Choose an Excel file or drop it here',
    'ملفات xlsx، مثل نموذج الاستيراد أو ملف مصدر من التطبيق أو ملف التقرير القديم': 'xlsx files: the import template, a file exported from the app, or the old report workbook',
    'ارفع ملف Excel فيه نفس خانات سجل المهام، والتطبيق يقراه ويعرض لك المعاينة قبل ما يضيف أي شي. المهام المكررة اللي موجودة أصلا ما تنضاف مرة ثانية.': 'Upload an Excel file with the same columns as the task log. The app reads it and shows a preview before adding anything. Tasks that already exist are not added again.',
    'مهمة جاهزة للإضافة': 'tasks ready to add', 'موجودة أصلا وبتنتخطى': 'already exist, will be skipped', 'فيها ملاحظات وما بتنضاف': 'have problems, will not be added', 'الصف': 'Row', 'النتيجة': 'Result', 'جاهزة': 'Ready', 'موجودة أصلا': 'Already exists',
    'ملف ثاني': 'Another file', 'إعادة المحاولة': 'Try again', 'المؤشرات بالرسم': 'Indicators in charts', 'الوزن حسب الموظف والحالة': 'Weight by engineer and status', 'وزن مهامك حسب الحالة': 'Your weight by status',
    'توزيع الوزن حسب الحالة': 'Weight by status', 'الوزن حسب الوحدة أو المحفظة': 'Weight by unit or portfolio', 'الرسوم البيانية للمؤشرات': 'Indicator charts', 'المنجز': 'Done', 'متوقفة': 'Stopped',
    'تم تنزيل ملف Excel في مجلد التنزيلات': 'Excel file saved to Downloads', 'تم تنزيل النموذج في مجلد التنزيلات': 'Template saved to Downloads',
  });
  RASD_EN.pats.unshift(['الوزن المنجز شهر بشهر لسنة (\\d+)', 'Weight completed month by month, $1'], ['إضافة (\\d+) مهمة', 'Add $1 tasks'], ['تمت إضافة (\\d+) مهمة من الملف', '$1 tasks added from the file'], ['من شيت (.+) في الملف (.+)', 'From sheet $1 in file $2']);
  try { I18N_P = null; } catch (e) { }
  const UPI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 21h14"/></svg>';

  window.exportCSV = (scope, p) => exportXlsx(scope, p).catch(e => toast('تعذر إنشاء الملف: ' + e.message, 1));
  let withCharts = true;
  const baseOpenPrint = window.openPrint;
  window.openPrint = function (scope, p) {
    baseOpenPrint.apply(this, arguments);
    const k = document.getElementById('pK');
    if (k) {
      k.closest('label').insertAdjacentHTML('afterend', `<label class="check"><input type="checkbox" id="pC" ${withCharts ? 'checked' : ''}><span class="box"></span>الرسوم البيانية للمؤشرات</label>`);
      document.getElementById('pC').onchange = e => { withCharts = e.target.checked; };
    }
  };
  const baseDoPrint = window.doPrint;
  window.doPrint = function (scope, p, o) {
    baseDoPrint.apply(this, arguments);
    const area = document.getElementById('printArea');
    if (!area || !withCharts) return;
    const box = document.createElement('div'); box.innerHTML = chartsHTML(scope, p);
    const sec = box.firstElementChild, after = area.querySelector('.pk');
    if (after) after.after(sec); else area.querySelector('.ph').after(sec);
    translateTree(sec);
  };
  const addImportBtn = (anchor, cls) => {
    if (!anchor || document.getElementById('imBtn')) return;
    anchor.insertAdjacentHTML('afterend', `<button class="btn ${cls}" id="imBtn">${UPI}رفع ملف المنجزات</button>`);
    const b = document.getElementById('imBtn');
    b.onclick = openImport;
    translateTree(b);
  };
  const baseDash = window.pageDash;
  window.pageDash = function () { baseDash.apply(this, arguments); addImportBtn(document.getElementById('exp'), 'sm'); };
  const baseTasks = window.pageTasks;
  window.pageTasks = function () {
    baseTasks.apply(this, arguments);
    const row = document.querySelector('#page .card .row');
    if (row && row.lastElementChild) addImportBtn(row.lastElementChild, 'sm');
  };
  if (S.me && (S.page === 'dash' || S.page === 'tasks')) render();
})();
