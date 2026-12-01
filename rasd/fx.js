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
    sdrpy: 'البرنامج السعودي لتنمية وإعمار اليمن', amr: 'مجموعة العمرو للاستشارات الهندسية', team: 'تقرير منجزات الفريق بالأوزان', opt: 'صفحة الغلاف والمحتويات', page: 'الصفحة',
    sgOpt: 'صفحة توقيع المهندسين', sgH: 'توقيع المهندسين على التقرير', sgNo: 'م', sgName: 'الاسم', sgSign: 'التوقيع'
  };
  const EN = {
    title: 'Technical Support Team Work and Task Indicators', contents: 'Contents', key: 'Key indicators', measured: 'Measured on',
    sdrpy: 'Saudi Development and Reconstruction Program for Yemen', amr: 'Al-Amr Group Engineering Consultants', team: 'Weighted team achievements report', opt: 'Cover page and contents', page: 'Page',
    sgOpt: 'Engineers signature page', sgH: 'Engineers signatures', sgNo: '#', sgName: 'Name', sgSign: 'Signature'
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

  // Page box of A4 landscape with 11mm margins, in CSS px, minus a strip for the page number.
  const MM = 96 / 25.4, PW = (297 - 22) * MM, PH = (210 - 22) * MM - 4;

  // Lay the report out with its print rules on screen (off view) to learn where each heading falls.
  function measure(area, heads) {
    const css = [];
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules) if (r.media && /print/.test(r.media.mediaText || '')) for (const x of r.cssRules) if (x.selectorText && x.selectorText.trim().startsWith('#printArea')) css.push(x.cssText);
    }
    const st = document.createElement('style');
    st.textContent = css.join('\n') + `\n#printArea{display:block!important;position:absolute!important;left:-30000px!important;top:0!important;width:${PW}px!important;background:#fff}`;
    document.head.appendChild(st);
    const out = new Map();
    try {
      const top0 = area.getBoundingClientRect().top;
      const pos = el => { const r = el.getBoundingClientRect(); return { t: r.top - top0, b: r.bottom - top0 }; };
      let page = 0, base = null;
      const place = (el, avoid) => {
        const p = pos(el);
        if (base === null) base = p.t;
        if (p.b - base > PH && (!avoid || p.b - p.t <= PH) && p.t > base) { page++; base = p.t; }
        return p;
      };
      const kids = [...area.children].filter(el => !el.classList.contains('cv') && !el.classList.contains('toc'));
      for (const el of kids) {
        const forced = el.classList.contains('pb') && base !== null && pos(el).t > base;
        if (forced) { page++; base = pos(el).t; }
        if (el.tagName === 'TABLE') {
          const th = el.tHead ? el.tHead.getBoundingClientRect().height : 0;
          place(el.tHead || el, true);
          for (const tr of el.tBodies[0] ? el.tBodies[0].rows : []) {
            const p = pos(tr);
            if (p.b - base > PH && p.t > base) { page++; base = p.t - th; }
          }
        } else if (el.classList.contains('pc')) {
          // the charts grid breaks between rows; each chart card stays whole
          for (const c of el.querySelectorAll(':scope > h2, :scope > .pc-g > *')) { place(c, true); c.__pg = page; }
          if (heads.includes(el)) { const h = el.querySelector(':scope > h2'); out.set(el, h ? h.__pg : page); }
        } else {
          const avoid = /^H[23]$/.test(el.tagName) || el.classList.contains('pk');
          place(el, avoid);
          // a heading is pulled to the next page with its table when only the heading would fit
          if (/^H[23]$/.test(el.tagName)) { const n = el.nextElementSibling; if (n && n.tagName === 'TABLE') { const q = pos(n), row = n.tBodies[0] && n.tBodies[0].rows[0]; const need = row ? pos(row).b : q.b; if (need - base > PH && pos(el).t > base) { page++; base = pos(el).t; } } }
        }
        if (heads.includes(el) && !out.has(el)) out.set(el, page);
      }
    } finally { st.remove(); }
    return out;
  }

  // Last page: a paper table with each engineer's name and an empty box for the handwritten signature.
  function signPage(area, scope, p, L, en) {
    const mgr = typeof isManager === 'function' && isManager();
    const people = mgr ? S.profiles : [S.me];
    const rows = people.filter(pr => scope.some(t => t.user_id === pr.id && inPeriod(t, p.s, p.e)));
    const box = document.createElement('div');
    box.innerHTML = `<h2 class="pb sg-h">${L.sgH}</h2>
      <table class="pt sg"><thead><tr><th>${L.sgNo}</th><th>${L.sgName}</th><th>${L.sgSign}</th></tr></thead>
      <tbody>${rows.map((pr, i) => `<tr><td>${i + 1}</td><td>${esc(pr.full_name || pr.email || '')}</td><td></td></tr>`).join('') || `<tr><td colspan="3" class="muted">-</td></tr>`}</tbody></table>`;
    const foot = area.querySelector(':scope > .pf');
    for (const el of [...box.children]) foot ? area.insertBefore(el, foot) : area.appendChild(el);
  }

  const baseDo = window.doPrint;
  if (typeof baseDo !== 'function') return;
  window.doPrint = function (scope, p, o) {
    const r = baseDo.apply(this, arguments);
    const area = document.getElementById('printArea');
    if (!area) return r;
    const en = area.dir === 'ltr', L = en ? EN : AR;
    if (withSign) try { signPage(area, scope, p, L, en); } catch (e) { console.error(e); }
    if (!withCover) return r;
    let cut = ''; try { cut = fmt(cutoffISO(p.e)); } catch (e) { }

    // name the key-indicator cards so they get a contents entry
    const pk = area.querySelector(':scope > .pk');
    if (pk && !(pk.previousElementSibling && pk.previousElementSibling.tagName === 'H2')) pk.insertAdjacentHTML('beforebegin', `<h2>${L.key}</h2>`);

    const heads = [...area.querySelectorAll(':scope > h2, :scope > section.pc > h2, :scope > h3')];
    heads.forEach((h, i) => { h.id = 'toc-' + i; });
    // headings inside the charts section are measured through their section
    const blockOf = h => h.parentElement === area ? h : h.parentElement;

    const cover = document.createElement('section'); cover.className = 'cv';
    cover.innerHTML = `<div class="cv-logos"><img src="sdrpy.png" class="cv-l" alt=""><img src="amr.png" class="cv-r" alt=""></div>
      <div class="cv-mid"><div class="cv-team">${L.team}</div><h1>${L.title}</h1><div class="cv-rule"></div><div class="cv-p">${esc(p.label || '')}</div>${cut ? `<div class="cv-d">${L.measured} ${cut}</div>` : ''}</div>
      <div class="cv-foot"><span>${L.sdrpy}</span><span>${L.amr}</span></div>`;
    const toc = document.createElement('section'); toc.className = 'toc';
    area.prepend(toc); area.prepend(cover);
    if (en) try { translateTree(cover.querySelector('.cv-p')); } catch (e) { }

    const blocks = heads.map(blockOf);
    const pages = measure(area, blocks);
    const tocH = (() => { const rows = heads.length; return 90 + rows * 27; })();
    const tocPages = Math.max(1, Math.ceil(tocH / PH));
    const first = 1 + tocPages + 1;
    let n = 0;
    const items = heads.map((h, i) => {
      const sub = h.tagName === 'H3';
      const label = sub ? (h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.textContent : h.textContent) : h.textContent;
      const num = sub ? '' : `<i>${++n}</i>`;
      const pg = first + (pages.get(blocks[i]) || 0);
      return `<a class="toc-i${sub ? ' toc-s' : ''}" href="#${h.id}">${num}<span class="toc-t">${esc(label.trim())}</span><span class="toc-d"></span><b>${pg}</b></a>`;
    }).join('');
    toc.innerHTML = `<div class="toc-h"><img src="sdrpy.png" alt=""><h1>${L.contents}</h1><img src="amr.png" alt=""></div><nav>${items}</nav>`;
    area.classList.add('has-cover');
    return r;
  };
})();

