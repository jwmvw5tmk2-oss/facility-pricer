// Rasd live layer: quick status filters, clickable indicator cards, and a page that keeps itself up to date.
(() => {
  const tr = s => { try { return T(s); } catch (e) { return s; } };
  try {
    Object.assign(RASD_EN.dict, {
      'كل الفترات': 'All periods', 'هذا الأسبوع': 'This week', 'هذا الشهر': 'This month', 'فترة المؤشرات': 'Indicators period',
      'الكل': 'All', 'اضغط عشان تشوف هالمهام': 'Click to see these tasks', 'تم تحديث البيانات تلقائيا': 'Data updated automatically',
    });
    I18N_P = null;
  } catch (e) { }

  const css = document.createElement('style');
  css.textContent = `.chips{display:flex;flex-wrap:wrap;gap:8px;margin:-4px 0 14px}
.chip{display:inline-flex;align-items:center;gap:8px;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit;font-size:12.5px;cursor:pointer;transition:.2s}
.chip i{width:8px;height:8px;border-radius:50%;background:var(--sc)}
.chip b{font-weight:700;font-size:12px;padding:1px 8px;border-radius:999px;background:rgba(127,160,190,.14)}
.chip:hover{border-color:var(--sc)}
.chip.on{border-color:var(--sc);box-shadow:0 0 0 1px var(--sc) inset,0 0 14px -4px var(--sc)}
.chip.on b{background:var(--sc);color:#04121f}
.kpi-go{cursor:pointer;transition:transform .2s,border-color .2s}.kpi-go:hover{transform:translateY(-2px);border-color:var(--c,var(--neon))}
@media print{.chips{display:none}}`;
  document.head.appendChild(css);

  // ---------- filters on the tasks page ----------
  const CHIPS = [['', 'الكل'], ['late', 'متأخرة'], ['near', 'قاربت على الانتهاء'], ['run', 'جارية ضمن المدة'], ['done', 'منجزة'], ['stop', 'متوقفة لسبب خارجي']];
  const PERIODS = [['', 'كل الفترات'], ['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], ['dash', 'فترة المؤشرات']];
  function range(k) {
    if (k === 'week') return periodRange({ kind: 'week', anchor: todayISO() });
    if (k === 'month') return periodRange({ kind: 'month', anchor: todayISO() });
    if (k === 'dash') return periodRange(S.period);
    return null;
  }
  const baseTasks = window.pageTasks;
  if (typeof baseTasks === 'function') window.pageTasks = function () {
    const f = S.filter; const all = S.tasks; const rg = range(f.period || '');
    const cut = todayISO();
    const scoped = rg ? all.filter(t => inPeriod(t, rg.s, rg.e)) : all;
    S.tasks = scoped;
    let out;
    try { out = baseTasks.apply(this, arguments); } finally { S.tasks = all; }
    // counts for every chip use the same engineer, search and period, without the status itself
    const pre = scoped.filter(t => {
      if (f.who && t.user_id !== f.who) return false;
      if (f.q) { const q = f.q.toLowerCase(); if (![t.project, t.type_name, t.description, t.notes, nameOf(t.user_id)].join(' ').toLowerCase().includes(q)) return false; }
      return true;
    });
    const count = k => !k ? pre.length : pre.filter(t => (k === 'near' ? visStatus(t, cut) : statusAt(t, cut)) === k).length;
    const row = document.querySelector('#page .card .row');
    if (!row) return out;
    const sel = document.getElementById('fs');
    if (sel) sel.style.display = 'none';
    row.insertAdjacentHTML('afterbegin', `<select class="inp" id="fp" style="max-width:250px">${PERIODS.map(([k, l]) => `<option value="${k}" ${(f.period || '') === k ? 'selected' : ''}>${tr(l)}${k === 'dash' ? ' (' + esc(tr(periodRange(S.period).label)) + ')' : ''}</option>`).join('')}</select>`);
    row.insertAdjacentHTML('afterend', `<div class="chips">${CHIPS.map(([k, l]) => `<button type="button" class="chip ${(f.status || '') === k ? 'on' : ''}" data-st="${k}" style="--sc:${k ? ST[k].c : 'var(--neon)'}"><i></i>${tr(l)}<b>${count(k)}</b></button>`).join('')}</div>`);
    document.getElementById('fp').onchange = e => { f.period = e.target.value; pageTasks(); };
    document.querySelectorAll('#page .chip[data-st]').forEach(b => b.onclick = () => { f.status = b.dataset.st; pageTasks(); });
    return out;
  };

  // ---------- indicator cards open the matching tasks ----------
  const CARD = { 0: '', 1: 'done', 2: 'run', 3: 'late', 6: 'stop' };
  const baseDash = window.pageDash;
  if (typeof baseDash === 'function') window.pageDash = function () {
    const out = baseDash.apply(this, arguments);
    document.querySelectorAll('#page .kpi').forEach((el, i) => {
      if (!(i in CARD)) return;
      el.classList.add('kpi-go'); el.title = tr('اضغط عشان تشوف هالمهام');
      el.onclick = () => { S.filter.status = CARD[i]; S.filter.period = 'dash'; S.filter.q = ''; S.page = 'tasks'; render(); };
    });
    return out;
  };

  // ---------- keep the page up to date ----------
  const busy = () => {
    const a = document.activeElement;
    return document.hidden || !!document.querySelector('.modal-bg') || document.body.classList.contains('printing')
      || (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) || !!document.getElementById('npanel');
  };
  const sig = list => list.length + '|' + list.map(t => t.id + t.updated_at).join(',');
  let last = 0, lastProfiles = 0, running = false;
  async function refresh(force) {
    if (running || typeof session === 'undefined' || !session || !S.me) return;
    if (!force && Date.now() - last < 25000) return;
    running = true; last = Date.now();
    try {
      const q = isManager() ? 'tasks?select=*&order=received_date.desc' : `tasks?select=*&user_id=eq.${S.me.id}&order=received_date.desc`;
      const fresh = await rest.get(q);
      let changed = sig(fresh) !== sig(S.tasks);
      if (Date.now() - lastProfiles > 5 * 60000) {
        lastProfiles = Date.now();
        const pr = await rest.get('profiles?select=*&order=full_name.asc');
        if (JSON.stringify(pr) !== JSON.stringify(S.profiles)) { S.profiles = pr; changed = true; }
      }
      if (!changed) return;
      S.tasks = fresh; computeAll();
      if (busy()) { pending = true; return; }
      repaint();
    } catch (e) { } finally { running = false; }
  }
  let pending = false;
  function repaint() {
    pending = false;
    const box = document.querySelector('.content'); const y = box ? box.scrollTop : 0;
    const tw = document.querySelector('.tblwrap'); const ty = tw ? tw.scrollTop : 0;
    render();
    const b2 = document.querySelector('.content'); if (b2) b2.scrollTop = y;
    const t2 = document.querySelector('.tblwrap'); if (t2) t2.scrollTop = ty;
  }
  setInterval(() => { if (pending && !busy()) repaint(); refresh(false); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(false); });
  window.addEventListener('focus', () => refresh(false));

  // ---------- a newer interface switches in by itself when nobody is in the middle of something ----------
  async function checkUI() {
    if (typeof session === 'undefined' || !session || !S.me || typeof local !== 'function') return;
    try {
      const st = await local('/api/ui/status' + (CFG.web ? '?sync=1' : ''));
      if (st && st.active && CFG.uiVersion && st.active !== CFG.uiVersion && !st.preview) {
        const go = () => { try { sessionStorage.setItem('rasd_page', S.page); } catch (e) { } location.reload(); };
        if (!busy()) go(); else { const w = setInterval(() => { if (!busy()) { clearInterval(w); go(); } }, 5000); }
      }
    } catch (e) { }
  }
  setInterval(checkUI, 90000);
  setTimeout(checkUI, 20000);
})();
