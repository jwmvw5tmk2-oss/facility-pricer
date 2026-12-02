// Rasd motion layer: splash, click feedback and small transitions. Loaded after app.js.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ltr = () => document.documentElement.dir === 'ltr';
  const root = document.getElementById('root');
  let booted = false, lastPage = '';

  function enhance() {
    const box = root.querySelector('.auth > .box');
    const sp = box && box.querySelector(':scope > .spin');
    if (sp && !box.dataset.fx) {
      box.dataset.fx = '1';
      box.parentElement.classList.add('fx-boot');
      const st = ltr() ? ['Observe', 'Weigh', 'Present'] : ['نرصد', 'نزن', 'نعرض'];
      sp.outerHTML = `<div class="fx-steps" data-raw>${st.map((s, i) => `<span style="--i:${i}">${s}</span>`).join('<i></i>')}</div><div class="fx-scan"><b></b></div>`;
      const logo = box.querySelector('.logo');
      if (logo) logo.insertAdjacentHTML('afterbegin', '<div class="fx-radar"></div>');
      booted = true;
    }
    const shell = root.querySelector('.shell');
    if (shell && booted) {
      booted = false;
      root.classList.add('fx-enter');
      setTimeout(() => root.classList.remove('fx-enter'), 900);
    }
    const page = root.querySelector('.page');
    if (page) {
      let key = '';
      try { key = S.page + '/' + (S.setTab || ''); } catch (e) { }
      if (key !== lastPage) {
        const first = lastPage === '';
        lastPage = key;
        if (!still) {
          [...page.children].forEach((c, k) => c.style.setProperty('--k', Math.min(k, 8)));
          page.classList.add('fx-stagger');
          const on = root.querySelector('.nav.on');
          if (on && !first) on.classList.add('fx-settle');
        }
      }
    }
  }
  new MutationObserver(enhance).observe(root, { childList: true, subtree: true });
  enhance();

  if (still) return;
  const PRESS = 'button,.nav,[data-go],[data-open],.chip,.pick,.opt';
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const t = e.target.closest(PRESS);
    const live = t && !t.disabled && !t.matches('[aria-disabled=true]');
    if (live) {
      const r = t.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.4;
      if (getComputedStyle(t).position === 'static') t.style.position = 'relative';
      let w = t.querySelector(':scope > .fx-rw');
      if (!w) { w = document.createElement('span'); w.className = 'fx-rw'; t.prepend(w); }
      const s = document.createElement('span');
      s.className = 'fx-ripple';
      s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
      w.appendChild(s);
      s.addEventListener('animationend', () => s.remove());
    }
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    const p = document.createElement('div');
    p.className = 'fx-pulse';
    p.style.left = e.clientX + 'px'; p.style.top = e.clientY + 'px';
    if (live) p.innerHTML = [0, 60, 120, 180, 240, 300].map(a => `<i style="--a:${a + 15}deg"></i>`).join('');
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 800);
  }, { passive: true });

  let lit = null, raf = 0, mx = 0, my = 0;
  document.addEventListener('pointermove', e => {
    mx = e.clientX; my = e.clientY;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const c = document.elementFromPoint(mx, my);
      const card = c && c.closest('.card');
      if (lit && lit !== card) { lit.classList.remove('fx-lit'); lit = null; }
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (mx - r.left) + 'px');
      card.style.setProperty('--my', (my - r.top) + 'px');
      if (lit !== card) { card.classList.add('fx-lit'); lit = card; }
    });
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (lit) { lit.classList.remove('fx-lit'); lit = null; } });
})();

// Print output: cover page and table of contents with both logos. Wraps the full print chain (loaded last).
(() => {
  const AR = {
    title: 'مؤشرات الأعمال والمهام لفريق الدعم الفني', contents: 'المحتويات', key: 'المؤشرات الرئيسية', measured: 'تاريخ القياس',
    sdrpy: 'البرنامج السعودي لتنمية وإعمار اليمن', amr: 'مجموعة العمرو للاستشارات الهندسية', team: 'تقرير منجزات الفريق بالأوزان', opt: 'صفحة الغلاف والمحتويات', page: 'صفحة',
    sgOpt: 'صفحة توقيع فريق العمل', sgH: 'توقيع فريق العمل على التقرير', sgNo: 'م', sgName: 'الاسم', sgSign: 'التوقيع'
  };
  const EN = {
    title: 'Technical Support Team Work and Task Indicators', contents: 'Contents', key: 'Key indicators', measured: 'Measured on',
    sdrpy: 'Saudi Development and Reconstruction Program for Yemen', amr: 'Al-Amr Group Engineering Consultants', team: 'Weighted team achievements report', opt: 'Cover page and contents', page: 'Page',
    sgOpt: 'Team signature page', sgH: 'Team signatures', sgNo: '#', sgName: 'Name', sgSign: 'Signature'
  };
  try { Object.assign(RASD_EN.dict, { [AR.opt]: EN.opt, [AR.sgOpt]: EN.sgOpt }); I18N_P = null; } catch (e) { }
  let withCover = true, withSign = true;

  const baseOpen = window.openPrint;
  if (typeof baseOpen === 'function') window.openPrint = function () {
    const r = baseOpen.apply(this, arguments);
    const k = document.getElementById('pC') || document.getElementById('pK');
    if (k && !document.getElementById('pV')) {
      k.closest('label').insertAdjacentHTML('afterend', `<label class="check"><input type="checkbox" id="pV" ${withCover ? 'checked' : ''}><span class="box"></span>${AR.opt}</label>`);
      const v = document.getElementById('pV'); v.onchange = e => { withCover = e.target.checked; };
      try { translateTree(v.closest('label')); } catch (e) { }
      v.closest('label').insertAdjacentHTML('afterend', `<label class="check"><input type="checkbox" id="pS" ${withSign ? 'checked' : ''}><span class="box"></span>${AR.sgOpt}</label>`);
      const g = document.getElementById('pS'); g.onchange = e => { withSign = e.target.checked; };
      try { translateTree(g.closest('label')); } catch (e) { }
    }
    return r;
  };

  // Page box of A4 landscape with 11mm margins, in CSS px.
  const MM = 96 / 25.4, PW = (297 - 22) * MM, PAGE_H = 186 * MM, CAP = (186 - 9) * MM;

  // The report is cut into real pages here, with the print rules applied off screen, so every page,
  // its number and the contents list are exact instead of being left to the browser's own page breaks.
  function withPrintRules(area, fn) {
    const css = [];
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules) if (r.media && /print/.test(r.media.mediaText || '')) for (const x of r.cssRules) if (x.selectorText && x.selectorText.trim().startsWith('#printArea')) css.push(x.cssText);
    }
    const st = document.createElement('style');
    st.textContent = css.join('\n') + `\n#printArea{display:block!important;position:absolute!important;left:-30000px!important;top:0!important;width:${PW}px!important;background:#fff}`;
    document.head.appendChild(st);
    try { return fn(); } finally { st.remove(); }
  }
  function paginate(area) {
    const flow = [...area.children];
    flow.forEach(el => el.remove());
    const pages = [];
    let cur = null;
    const open = () => { const pg = document.createElement('div'); pg.className = 'pg'; const inn = document.createElement('div'); inn.className = 'pg-in'; pg.appendChild(inn); area.appendChild(pg); pages.push(pg); cur = inn; return inn; };
    const fits = () => cur.getBoundingClientRect().height <= CAP;
    const isHead = el => el && /^H[23]$/.test(el.tagName);
    // start a new page, taking along headings left alone at the bottom of the old one
    const turn = () => {
      const carry = [];
      while (cur.lastElementChild && isHead(cur.lastElementChild) && cur.children.length > carry.length + 1) carry.unshift(cur.lastElementChild);
      carry.forEach(h => h.remove());
      open(); carry.forEach(h => cur.appendChild(h));
    };
    open();
    for (const el of flow) {
      if (el.classList.contains('pb') && cur.children.length) turn();
      if (el.tagName === 'TABLE' && el.tBodies[0]) {
        const rows = [...el.tBodies[0].rows];
        const shell = () => { const t = el.cloneNode(false); if (el.tHead) t.appendChild(el.tHead.cloneNode(true)); t.appendChild(document.createElement('tbody')); return t; };
        let t = shell(); cur.appendChild(t);
        for (const tr of rows) {
          t.tBodies[0].appendChild(tr);
          if (fits()) continue;
          tr.remove();
          if (!t.tBodies[0].rows.length) { t.remove(); if (cur.children.length) turn(); }
          else turn();
          t = shell(); cur.appendChild(t); t.tBodies[0].appendChild(tr);
        }
        continue;
      }
      cur.appendChild(el);
      if (!fits() && cur.children.length > 1) { el.remove(); turn(); cur.appendChild(el); }
    }
    return pages;
  }
  // the charts section breaks between rows of two cards
  function splitCharts(area) {
    for (const sec of [...area.querySelectorAll(':scope > section.pc')]) {
      const h = sec.querySelector(':scope > h2'); const cards = [...sec.querySelectorAll(':scope > .pc-g > *')];
      const parts = [];
      if (h) parts.push(h);
      for (let i = 0; i < cards.length; i += 2) { const s2 = document.createElement('section'); s2.className = 'pc'; const g = document.createElement('div'); g.className = 'pc-g'; cards.slice(i, i + 2).forEach(c => g.appendChild(c)); s2.appendChild(g); parts.push(s2); }
      for (const x of parts) area.insertBefore(x, sec);
      sec.remove();
    }
  }

  // Last page: a paper table with each engineer's name and an empty box for the handwritten signature.
  function signPage(area, scope, p, L, en) {
    const people = typeof dashPeople === 'function' ? dashPeople() : (typeof isManager === 'function' && isManager() ? S.profiles : [S.me]);
    const rows = people.filter(pr => scope.some(t => t.user_id === pr.id && inPeriod(t, p.s, p.e)));
    // keep the whole table on one page: rows shrink when the team is large
    const rh = Math.max(8, Math.min(13, Math.floor(150 / Math.max(rows.length, 1))));
    const box = document.createElement('div');
    box.innerHTML = `<h2 class="pb sg-h">${L.sgH}</h2>
      <table class="pt sg"><thead><tr><th>${L.sgNo}</th><th>${L.sgName}</th><th>${L.sgSign}</th></tr></thead>
      <tbody>${rows.map((pr, i) => `<tr><td style="height:${rh}mm">${i + 1}</td><td style="height:${rh}mm">${esc(pr.full_name || pr.email || '')}</td><td style="height:${rh}mm"></td></tr>`).join('') || `<tr><td colspan="3" class="muted">-</td></tr>`}</tbody></table>`;
    const foot = area.querySelector(':scope > .pf');
    for (const el of [...box.children]) foot ? area.insertBefore(el, foot) : area.appendChild(el);
  }

  const baseDo = window.doPrint;
  if (typeof baseDo !== 'function') return;
  window.doPrint = function (scope, p, o) {
    const r = baseDo.apply(this, arguments);
    const area = document.getElementById('printArea');
    if (!area) return r;
    // the small closing line could spill onto a page of its own; page numbers already mark every page
    area.querySelectorAll(':scope > .pf').forEach(x => x.remove());
    const en = area.dir === 'ltr', L = en ? EN : AR;
    if (withSign) try { signPage(area, scope, p, L, en); } catch (e) { console.error(e); }
    let cut = ''; try { cut = fmt(cutoffISO(p.e)); } catch (e) { }
    splitCharts(area);

    // name the key-indicator cards so they get a contents entry
    const pk = area.querySelector(':scope > .pk');
    if (withCover && pk && !(pk.previousElementSibling && pk.previousElementSibling.tagName === 'H2')) pk.insertAdjacentHTML('beforebegin', `<h2>${L.key}</h2>`);
    const heads = [...area.querySelectorAll(':scope > h2, :scope > h3')];
    heads.forEach((h, i) => { h.id = 'toc-' + i; });

    const PER = 15, tocPages = withCover ? Math.max(1, Math.ceil(heads.length / PER)) : 0, lead = withCover ? 1 + tocPages : 0;
    let flow = [];
    withPrintRules(area, () => { flow = paginate(area); });
    const total = lead + flow.length;
    const pageOf = el => { const pg = el.closest('.pg'); return lead + flow.indexOf(pg) + 1; };
    const stamp = (pg, n) => pg.insertAdjacentHTML('beforeend', `<div class="pg-n">${en ? `${L.page} ${n} of ${total}` : `${L.page} ${n} من ${total}`}</div>`);
    flow.forEach((pg, i) => stamp(pg, lead + i + 1));

    if (withCover) {
      const page = html => { const pg = document.createElement('div'); pg.className = 'pg'; pg.innerHTML = `<div class="pg-in">${html}</div>`; return pg; };
      const cover = page(`<section class="cv"><div class="cv-logos"><img src="sdrpy.png" class="cv-l" alt=""><img src="amr.png" class="cv-r" alt=""></div>
        <div class="cv-mid"><div class="cv-team">${L.team}</div><h1>${L.title}</h1><div class="cv-rule"></div><div class="cv-p">${esc(p.label || '')}</div>${cut ? `<div class="cv-d">${L.measured} ${cut}</div>` : ''}</div>
        <div class="cv-foot"><span>${L.sdrpy}</span><span>${L.amr}</span></div></section>`);
      if (en) try { translateTree(cover.querySelector('.cv-p')); } catch (e) { }
      let n = 0;
      const items = heads.map(h => {
        const sub = h.tagName === 'H3';
        const label = sub ? (h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.textContent : h.textContent) : h.textContent;
        return `<a class="toc-i${sub ? ' toc-s' : ''}" href="#${h.id}">${sub ? '' : `<i>${++n}</i>`}<span class="toc-t">${esc(label.trim())}</span><span class="toc-d"></span><b>${pageOf(h)}</b></a>`;
      });
      const tocs = [];
      for (let i = 0; i < tocPages; i++) {
        const pg = page(`<section class="toc"><div class="toc-h"><img src="sdrpy.png" alt=""><h1>${L.contents}</h1><img src="amr.png" alt=""></div><nav>${items.slice(i * PER, (i + 1) * PER).join('')}</nav></section>`);
        stamp(pg, 2 + i); tocs.push(pg);
      }
      area.prepend(...[cover, ...tocs]);
    }
    area.classList.add('paged');
    return r;
  };
})();


// حركة التنقل المستوحاة من فيديو لوحة التحكم: شريط القائمة يتمدد للصفحة الجديدة (الحافة الأمامية تسبق والخلفية تلحقها)،
// المحتوى يطلع من ضباب، أرقام البطاقات تعد، وأعمدة الرسوم تطلع من تحت. تشتغل بس لما تتغير الصفحة، مو مع كل تحديث.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.getElementById('root');
  const out = t => 1 - Math.pow(1 - t, 3);
  let page = '', prev = null;
  const box = (side, el) => { const s = side.getBoundingClientRect(), r = el.getBoundingClientRect(); return { t: r.top - s.top, r: s.right - r.right, b: s.bottom - r.bottom, l: r.left - s.left }; };
  function slidePill(side, from, to) {
    const pill = document.createElement('div'); pill.className = 'fx-pill'; side.appendChild(pill); side.classList.add('fx-pilling');
    const st = Object.assign({}, from), fwd = to.t > from.t, [lead, trail] = fwd ? ['b', 't'] : ['t', 'b'];
    const paint = () => { pill.style.clipPath = `inset(${st.t}px ${st.r}px ${st.b}px ${st.l}px round 12px)`; };
    const tween = (k, ms) => new Promise(ok => { const a = st[k], z = to[k], t0 = performance.now(); const f = now => { const p = Math.min(1, (now - t0) / ms); st[k] = a + (z - a) * out(p); paint(); p < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); });
    st.l = to.l; st.r = to.r; paint();
    Promise.all([tween(lead, 360), tween(trail, 550)]).then(() => { pill.remove(); if (!side.querySelector('.fx-pill')) side.classList.remove('fx-pilling'); });
  }
  function countUp(el) {
    const m = /^\s*(\d+(?:\.\d+)?)(%?)\s*$/.exec(el.textContent); if (!m) return;
    const end = +m[1], dec = (m[1].split('.')[1] || '').length, suf = m[2], t0 = performance.now();
    if (!end) return;
    const f = now => { if (!el.isConnected) return; const p = Math.min(1, (now - t0) / 800); el.textContent = (end * out(p)).toFixed(dec) + suf; if (p < 1) requestAnimationFrame(f); };
    el.textContent = (0).toFixed(dec) + suf; requestAnimationFrame(f);
  }
  function step() {
    const side = root.querySelector('.side'), on = side && side.querySelector('.nav.on'), pg = root.querySelector('.page');
    if (!side || !on || !pg) { page = ''; prev = null; return; }
    let k = ''; try { k = S.page; } catch (e) { }
    const now = box(side, on);
    if (k !== page) {
      const first = page === ''; page = k;
      if (!first && prev && Math.abs(prev.t - now.t) > 2) slidePill(side, prev, now);
      if (!first) {
        const h = root.querySelector('.top h1'); if (h) h.classList.add('fx-unblur');
        pg.querySelectorAll('.kpi b').forEach(countUp);
        pg.querySelectorAll('svg .bar').forEach((b, i) => b.style.setProperty('--b', Math.min(i, 24)));
        pg.classList.add('fx-grow');
      }
    }
    prev = now;
  }
  new MutationObserver(step).observe(root, { childList: true, subtree: true });
})();