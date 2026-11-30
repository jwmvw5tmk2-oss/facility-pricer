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
