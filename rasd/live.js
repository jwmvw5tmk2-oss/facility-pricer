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
      if (typeof loadTeamTasks === 'function' && (S.me.can_report_all || S.me.can_edit_all) && !isManager()) { const before = sig(S.teamTasks || []); await loadTeamTasks(); if (sig(S.teamTasks || []) !== before) changed = true; }
      if (Date.now() - lastProfiles > 5 * 60000) {
        lastProfiles = Date.now();
        const pr = await rest.get('profiles?select=*&order=full_name.asc');
        const team = pr.filter(x => x.role !== 'viewer'); if (JSON.stringify(team) !== JSON.stringify(S.profiles)) { S.profiles = team; S.viewerProfiles = pr.filter(x => x.role === 'viewer'); changed = true; }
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

// Read-only supervisors: they see the indicators, the tasks and the print, and the app offers them nothing to edit.
(() => {
  const tr = s => { try { return T(s); } catch (e) { return s; } };
  try {
    Object.assign(RASD_EN.dict, {
      'المشرفون (مشاهدة وطباعة فقط)': 'Supervisors (view and print only)', 'إضافة مشرف': 'Add supervisor', 'الاسم (اختياري)': 'Name (optional)',
      'إيميل المشرف': 'Supervisor email', 'سجل': 'Joined', 'بانتظار التسجيل': 'Waiting to join', 'حذف': 'Remove', 'تمت إضافة المشرف': 'Supervisor added',
      'تم حذف المشرف': 'Supervisor removed', 'مشرف': 'Supervisor', 'رمز الدعوة': 'Invitation code', 'نسخ': 'Copy', 'تم نسخ الرمز': 'Code copied',
      'المشرف يسجل من التطبيق أو رابط المتصفح بنفس الإيميل ورمز الدعوة، ويصير حسابه مشاهدة وطباعة فقط تلقائيا. ما يطلع في جداول الفريق ولا في ورقة التوقيع.': 'The supervisor signs up in the app or the web link with this email and invitation code, and the account becomes view and print only automatically. Supervisors do not appear in team tables or on the signature page.',
    });
    I18N_P = null;
  } catch (e) { }
  const css = document.createElement('style');
  css.textContent = `body.viewer #addBtn,body.viewer #imBtn,body.viewer #mailSyncBtn,body.viewer .acts,body.viewer #tDel,body.viewer #tSave,
body.viewer .nav[data-go="today"],body.viewer .nav[data-go="email"],body.viewer .nav[data-go="weights"]{display:none!important}
.vw-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}.vw-row:last-child{border-bottom:0}
.vw-row b{min-width:180px}.vw-row .hint{flex:1}.vw-code{font-family:Consolas,"Courier New",monospace;letter-spacing:1px;color:var(--neon)}`;
  document.head.appendChild(css);

  // keep supervisors out of every team list, and give them the whole team's view
  function apply() {
    if (!S.me) return;
    if (S.me.role === 'viewer') { S.viewer = true; S.me.role = 'manager'; }
    if (S.viewer) {
      document.body.classList.add('viewer');
      if (['today', 'email', 'weights'].includes(S.page)) S.page = 'dash';
    }
    const v = S.profiles.filter(p => p.role === 'viewer');
    if (v.length) { S.viewerProfiles = v; S.profiles = S.profiles.filter(p => p.role !== 'viewer'); }
  }
  const baseLoad = window.loadAll;
  if (typeof baseLoad === 'function') window.loadAll = async function () { const r = await baseLoad.apply(this, arguments); apply(); return r; };
  const baseRender = window.render;
  if (typeof baseRender === 'function') window.render = function () { apply(); return baseRender.apply(this, arguments); };
  const baseOpenTask = window.openTask;
  if (typeof baseOpenTask === 'function') window.openTask = function (t) { if (S.viewer && !t) return; return baseOpenTask.apply(this, arguments); };
  if (S.me) { apply(); try { render(); } catch (e) { } }

  // the admin keeps the supervisors' emails on the team page
  async function viewersCard() {
    if (!S.isAdmin || S.page !== 'weights' || document.getElementById('vwCard')) return;
    const page = document.getElementById('page'); if (!page) return;
    let rows = [], codes = {};
    try { rows = await sb('/rest/v1/viewer_emails?select=email,full_name&order=created_at.asc'); } catch (e) { return; }
    try { (await sb('/rest/v1/invites?select=email,code')).forEach(i => { codes[i.email] = i.code; }); } catch (e) { }
    if (document.getElementById('vwCard') || S.page !== 'weights') return;
    const joined = e => (S.viewerProfiles || []).some(p => (p.email || '').toLowerCase() === e);
    page.insertAdjacentHTML('beforeend', `<div class="card" id="vwCard" style="margin-top:16px"><h3>${tr('المشرفون (مشاهدة وطباعة فقط)')}</h3>
      <div>${rows.map(r => `<div class="vw-row"><b dir="ltr">${esc(r.email)}</b><span class="hint">${esc(r.full_name || '')}</span>
        ${joined(r.email) ? `<span class="pill">${tr('سجل')}</span>` : codes[r.email] ? `<span class="hint">${tr('رمز الدعوة')}</span><span class="vw-code" dir="ltr">${esc(codes[r.email])}</span><button class="btn sm ghost" data-vcopy="${esc(codes[r.email])}">${tr('نسخ')}</button>` : `<span class="hint">${tr('بانتظار التسجيل')}</span>`}
        <button class="btn sm ghost" data-vdel="${esc(r.email)}">${tr('حذف')}</button></div>`).join('')}</div>
      <div class="row" style="margin-top:12px"><input class="inp" id="vwMail" dir="ltr" style="max-width:280px" placeholder="${tr('إيميل المشرف')}"><input class="inp" id="vwName" style="max-width:240px" placeholder="${tr('الاسم (اختياري)')}"><button class="btn primary" id="vwAdd">${ICON.plus}${tr('إضافة مشرف')}</button></div>
      <p class="hint" style="margin:10px 0 0">${tr('المشرف يسجل من التطبيق أو رابط المتصفح بنفس الإيميل ورمز الدعوة، ويصير حسابه مشاهدة وطباعة فقط تلقائيا. ما يطلع في جداول الفريق ولا في ورقة التوقيع.')}</p></div>`);
    const card = document.getElementById('vwCard');
    card.querySelectorAll('[data-vcopy]').forEach(b => b.onclick = () => { try { navigator.clipboard.writeText(b.dataset.vcopy); toast(tr('تم نسخ الرمز')); } catch (e) { } });
    card.querySelectorAll('[data-vdel]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await sb('/rest/v1/viewer_emails?email=eq.' + encodeURIComponent(b.dataset.vdel), { method: 'DELETE' }); toast(tr('تم حذف المشرف')); card.remove(); viewersCard(); }
      catch (e) { b.disabled = false; toast(e.message, 1); }
    });
    document.getElementById('vwAdd').onclick = async e => {
      const mail = (document.getElementById('vwMail').value || '').trim().toLowerCase(), name = (document.getElementById('vwName').value || '').trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { toast(tr('إيميل المشرف'), 1); return; }
      e.currentTarget.disabled = true;
      try { await sb('/rest/v1/viewer_emails', { method: 'POST', body: { email: mail, full_name: name }, headers: { Prefer: 'return=minimal' } }); toast(tr('تمت إضافة المشرف')); card.remove(); viewersCard(); }
      catch (err) { e.currentTarget.disabled = false; toast(err.message, 1); }
    };
  }
  const basePW = window.pageWeights;
  if (typeof basePW === 'function') window.pageWeights = function () { apply(); const r = basePW.apply(this, arguments); viewersCard(); return r; };
})();

// Windows notifications: ask once, and say plainly what to do when the window cannot show them
(() => {
  const tr = s => { try { return T(s); } catch (e) { return s; } };
  try {
    Object.assign(RASD_EN.dict, {
      'تم تفعيل تنبيهات ويندوز': 'Windows notifications are on',
      'التنبيهات مقفولة. حدث البرنامج من الإعدادات لآخر إصدار، وتأكد إن تنبيهات Microsoft Edge شغالة من إعدادات ويندوز ثم الإشعارات.': 'Notifications are blocked. Update the app from Settings to the latest version, and make sure Microsoft Edge notifications are on in Windows Settings, Notifications.',
    });
    I18N_P = null;
  } catch (e) { }
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('#nPerm,#nPerm2');
    if (!b || !('Notification' in window)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    let p = Notification.permission;
    if (p === 'default') { try { p = await Notification.requestPermission(); } catch (err) { p = Notification.permission; } }
    if (p === 'granted') {
      toast(tr('تم تفعيل تنبيهات ويندوز'));
      try { new Notification('رصد', { body: tr('تم تفعيل تنبيهات ويندوز'), icon: 'icon.png' }); } catch (err) { }
    } else toast(tr('التنبيهات مقفولة. حدث البرنامج من الإعدادات لآخر إصدار، وتأكد إن تنبيهات Microsoft Edge شغالة من إعدادات ويندوز ثم الإشعارات.'), 1);
    try { if (b.id === 'nPerm') { closeBell(); toggleBell(); } else pageSettings(); } catch (err) { }
  }, true);
})();

// when Windows notifications are blocked, keep the bell telling the user why instead of dropping the line
(() => {
  const tr = s => { try { return T(s); } catch (e) { return s; } };
  try {
    Object.assign(RASD_EN.dict, {
      'تنبيهات ويندوز مقفولة حاليا': 'Windows notifications are blocked for now',
      'حدث البرنامج لآخر إصدار من الإعدادات ثم التحديثات، وبعدها تشتغل براها': 'Update the app to the latest version from Settings, Updates, and they will turn on by themselves',
    });
    I18N_P = null;
  } catch (e) { }
  const base = window.toggleBell;
  if (typeof base !== 'function') return;
  window.toggleBell = function () {
    const r = base.apply(this, arguments);
    const p = document.getElementById('npanel');
    if (p && !p.querySelector('.nf') && 'Notification' in window && Notification.permission === 'denied')
      p.insertAdjacentHTML('beforeend', `<div class="nf"><b>${tr('تنبيهات ويندوز مقفولة حاليا')}</b><span class="hint">${tr('حدث البرنامج لآخر إصدار من الإعدادات ثم التحديثات، وبعدها تشتغل براها')}</span></div>`);
    return r;
  };
})();

// desktop app 1.8.8 and later: Windows notifications come from the app itself, so no browser permission is needed
(() => {
  if (CFG.web) return;
  local('/api/notify', { probe: true }).then(r => {
    if (!r || !r.ok) return;
    class AppNote {
      constructor(title, opts) { this.onclick = null; local('/api/notify', { title: String(title || ''), body: String((opts && opts.body) || '') }).catch(() => { }); }
      close() { }
      static get permission() { return 'granted'; }
      static requestPermission() { return Promise.resolve('granted'); }
    }
    try { window.Notification = AppNote; } catch (e) { return; }
    S.appNotes = true;
    const tr = s => { try { return T(s); } catch (e) { return s; } };
    try { Object.assign(RASD_EN.dict, { 'تنبيه تجربة': 'Test notification', 'لو ظهر ليك التنبيه دا، تنبيهات رصد شغالة': 'If you can see this, Rasd notifications are working', 'تم إرسال تنبيه التجربة': 'Test notification sent' }); I18N_P = null; } catch (e) { }
    const basePS = window.pageSettings;
    if (typeof basePS === 'function') window.pageSettings = function () {
      const r = basePS.apply(this, arguments);
      const row = [...document.querySelectorAll('#page .row')].find(x => /تنبيهات ويندوز|Windows notifications/.test(x.textContent));
      if (row && !row.querySelector('#nTest')) {
        row.insertAdjacentHTML('beforeend', `<button class="btn sm" id="nTest">${tr('تنبيه تجربة')}</button>`);
        row.querySelector('#nTest').onclick = async () => {
          try { const j = await local('/api/notify', { title: 'رصد', body: tr('لو ظهر ليك التنبيه دا، تنبيهات رصد شغالة') }); if (j && j.ok) toast(tr('تم إرسال تنبيه التجربة')); else toast((j && j.error) || 'تعذر إظهار تنبيه ويندوز', 1); }
          catch (e) { toast(e.message, 1); }
        };
      }
      return r;
    };
    try { const p = document.getElementById('npanel'); if (p) { closeBell(); toggleBell(); } if (S.page === 'settings') pageSettings(); } catch (e) { }
  }).catch(() => { });
})();

// استكمال البيانات الناقصة: المهام المفتوحة اللي عدت موعدها ينسأل عنها صاحبها أول ما يدخل
// خلصت في تاريخ، أو لسه شغال لأن المشروع مستمر، أو متوقفة لسبب خارجي، عشان ما تنحسب عليه متأخرة
(() => {
  const tr = s => { try { return T(s); } catch (e) { return s; } };
  try {
    Object.assign(RASD_EN.dict, {
      'بيانات تحتاج استكمال': 'Data to complete',
      'المهام دي عدت موعدها وما فيها تاريخ إنجاز. حدد وضع كل وحدة عشان ما تنحسب عليك متأخرة.': 'These tasks passed their due date with no completion date. Set the status of each so they are not counted late.',
      'خلصت في تاريخ': 'Finished on', 'لسه شغال (المشروع مستمر)': 'Still working (ongoing project)', 'متوقفة لسبب خارجي': 'Stopped for an external reason',
      'اختار': 'Choose', 'سبب التوقف': 'Stop reason', 'حفظ': 'Save', 'بعدين': 'Later', 'ما في بيانات ناقصة عندك': 'No missing data',
      'تم حفظ البيانات': 'Saved', 'حدد تاريخ الإنجاز': 'Set the completion date', 'اكتب سبب التوقف': 'Write the stop reason',
      'تاريخ الإنجاز ما يكون قبل الاستلام ولا بعد اليوم': 'Completion date must be between receipt and today',
    });
    I18N_P = null;
  } catch (e) { }
  const css = document.createElement('style');
  css.textContent = `.missbtn{position:relative}
.miss-list{display:flex;flex-direction:column;gap:10px;margin-top:12px}
.miss-row{border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--panel)}
.miss-row b{display:block;margin-bottom:4px}
.miss-row .muted{font-size:12px;opacity:.75}
.miss-row .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.miss-row select,.miss-row input{height:34px}`;
  document.head.appendChild(css);

  function missing() {
    if (!S.me || S.viewer) return [];
    const today = todayISO();
    return S.tasks.filter(t => t.user_id === S.me.id && statusAt(t, today) === 'late')
      .sort((a, b) => a.received_date.localeCompare(b.received_date));
  }
  function openMissing() {
    const list = missing(); const today = todayISO();
    if (!list.length) { toast(tr('ما في بيانات ناقصة عندك')); return; }
    modal(`<h2>${ICON.alert}<span>${tr('بيانات تحتاج استكمال')}</span></h2>
      <p class="hint">${tr('المهام دي عدت موعدها وما فيها تاريخ إنجاز. حدد وضع كل وحدة عشان ما تنحسب عليك متأخرة.')}</p>
      <div class="miss-list">${list.map(t => `<div class="miss-row" data-id="${esc(t.id)}">
        <b>${esc(t.project || '')}</b>
        <div class="muted">${esc(t.type_name || '')}${t.description ? '، ' + esc(t.description) : ''}</div>
        <div class="muted">الاستلام ${fmt(t.received_date)}، الاستحقاق ${fmt(t._due)}</div>
        <div class="row">
          <select class="inp" data-k="mode" style="max-width:240px"><option value="">${tr('اختار')}</option><option value="done">${tr('خلصت في تاريخ')}</option><option value="ongoing">${tr('لسه شغال (المشروع مستمر)')}</option><option value="stop">${tr('متوقفة لسبب خارجي')}</option></select>
          <input class="inp hidden" type="date" data-k="date" min="${esc(t.received_date)}" max="${today}" style="max-width:170px">
          <input class="inp hidden" data-k="reason" placeholder="${tr('سبب التوقف')}" style="flex:1;min-width:180px">
        </div></div>`).join('')}</div>
      <div class="foot"><span class="grow"></span><button type="button" class="btn ghost" id="mLater">${tr('بعدين')}</button><button type="button" class="btn primary" id="mSave">${tr('حفظ')}</button></div>`, (bg, close) => {
      bg.querySelectorAll('.miss-row').forEach(r => {
        const m = r.querySelector('[data-k=mode]');
        m.onchange = () => {
          r.querySelector('[data-k=date]').classList.toggle('hidden', m.value !== 'done');
          r.querySelector('[data-k=reason]').classList.toggle('hidden', m.value !== 'stop');
        };
      });
      bg.querySelector('#mLater').onclick = close;
      bg.querySelector('#mSave').onclick = async () => {
        const jobs = [];
        for (const r of bg.querySelectorAll('.miss-row')) {
          const t = S.tasks.find(x => String(x.id) === r.dataset.id); if (!t) continue;
          const mode = r.querySelector('[data-k=mode]').value; if (!mode) continue;
          if (mode === 'done') {
            const d = r.querySelector('[data-k=date]').value;
            if (!d) { toast(tr('حدد تاريخ الإنجاز'), 1); return; }
            if (d < t.received_date || d > today) { toast(tr('تاريخ الإنجاز ما يكون قبل الاستلام ولا بعد اليوم'), 1); return; }
            jobs.push([t, { done_date: d }]);
          } else if (mode === 'ongoing') jobs.push([t, { ongoing_at: today }]);
          else {
            const why = r.querySelector('[data-k=reason]').value.trim();
            if (!why) { toast(tr('اكتب سبب التوقف'), 1); return; }
            jobs.push([t, { stop_reason: why }]);
          }
        }
        if (!jobs.length) { close(); return; }
        const btn = bg.querySelector('#mSave'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
        try {
          for (const [t, row] of jobs) { await rest.update('tasks', t.id, row); Object.assign(t, row); }
          computeAll(); toast(tr('تم حفظ البيانات')); close(); render();
        } catch (e) { toast(e.message, 1); btn.disabled = false; btn.textContent = tr('حفظ'); }
      };
    });
  }
  window.openMissing = openMissing;

  const baseRender = window.render;
  if (typeof baseRender === 'function') window.render = function () {
    const out = baseRender.apply(this, arguments);
    try {
      const top = document.querySelector('.main .top');
      if (top && S.me && !S.viewer && !document.getElementById('missBtn')) {
        const n = missing().length;
        const b = document.createElement('button');
        b.className = 'btn ghost missbtn'; b.id = 'missBtn'; b.title = tr('بيانات تحتاج استكمال');
        b.innerHTML = `${ICON.alert}<span>${tr('بيانات تحتاج استكمال')}</span>${n ? `<span class="nbadge">${n}</span>` : ''}`;
        b.onclick = openMissing;
        const bell = document.getElementById('bellBtn'); bell ? top.insertBefore(b, bell) : top.appendChild(b);
        // أول ما يدخل: نوريه القائمة مرة وحدة في الجلسة لو عنده بيانات ناقصة
        if (n && !S.missAsked && S.tasks.length) { S.missAsked = true; setTimeout(() => { if (!document.querySelector('.modal-bg') && missing().length) openMissing(); }, 700); }
      }
    } catch (e) { }
    return out;
  };
  try { if (S.me) render(); } catch (e) { }
})();

// الطباعة بنموذج الميزان: تتركب في الآخر فوق إضافات الطباعة القديمة (الرسوم والغلاف وصفحة التوقيعات)
(() => {
  if (typeof mzDoPrint !== 'function') return;
  window.openPrint = mzOpenPrint;
  window.doPrint = mzDoPrint;
})();

// زر العين جنب كلمة المرور: يظهرها ويخفيها، ويتضاف لأي خانة كلمة مرور تطلع في التطبيق
(() => {
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.9 0 3.6-.6 5-1.5"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  const lbl = shown => T(shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
  function addEye(inp) {
    if (inp.dataset.eye) return;
    inp.dataset.eye = '1';
    const wrap = document.createElement('span'); wrap.className = 'pw-wrap';
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pw-eye'; b.innerHTML = EYE;
    b.setAttribute('aria-label', lbl(false)); b.title = lbl(false); b.setAttribute('aria-pressed', 'false');
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => {
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      b.innerHTML = show ? EYE_OFF : EYE;
      b.setAttribute('aria-label', lbl(show)); b.title = lbl(show); b.setAttribute('aria-pressed', String(show));
      inp.focus();
    };
    wrap.appendChild(b);
  }
  const scan = root => (root.querySelectorAll ? root.querySelectorAll('input[type=password]:not([data-eye])') : []).forEach(addEye);
  scan(document);
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches && n.matches('input[type=password]')) addEye(n); else scan(n); } })
    .observe(document.body, { childList: true, subtree: true });
})();

// خانة التاريخ: تكتب التاريخ بيدك (يوم/شهر/سنة) أو تختاره من التقويم بزر جنبها
(() => {
  const SEL = '#tRec, #tDone, #lDate';
  const MONTHS = { ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
  const DAYS = { ar: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
  const CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01M7.5 17h.01M12 17h.01"/></svg>';
  const lang = () => (typeof curLang === 'function' ? curLang() : 'ar');
  const tr = s => (typeof T === 'function' ? T(s) : s);
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const valid = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d; };
  const todayStr = () => (typeof todayISO === 'function' ? todayISO() : new Date().toISOString().slice(0, 10));
  const show = v => v ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '';
  // يفهم 15/11/2026 و 15-11-26 و 2026-11-15 والأرقام العربية، وكلمة اليوم وأمس
  function parse(s) {
    s = String(s || '').trim().replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
    if (!s) return '';
    const low = s.toLowerCase();
    if (low === 'اليوم' || low === 'today') return todayStr();
    if (low === 'امس' || low === 'أمس' || low === 'yesterday') { const d = new Date(todayStr() + 'T00:00:00'); d.setDate(d.getDate() - 1); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
    let m = /^(\d{4})[\/\-. ](\d{1,2})[\/\-. ](\d{1,2})$/.exec(s), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2}|\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
    else if ((m = /^(\d{2})(\d{2})(\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else return null;
    return y >= 2000 && y <= 2100 && valid(y, mo, d) ? iso(y, mo, d) : null;
  }

  let pop = null;
  function closePop(focusBtn) {
    if (!pop) return;
    const p = pop; pop = null;
    p.el.remove(); document.removeEventListener('mousedown', p.outside, true); removeEventListener('resize', p.place); removeEventListener('scroll', p.place, true);
    p.btn.setAttribute('aria-expanded', 'false');
    if (focusBtn) p.btn.focus();
  }

  function enhance(orig) {
    if (orig.dataset.dp) return;
    orig.dataset.dp = '1';
    const L = lang();
    const wrap = document.createElement('span'); wrap.className = 'dp';
    orig.parentNode.insertBefore(wrap, orig);
    const txt = document.createElement('input');
    txt.className = 'inp dp-txt'; txt.dir = 'ltr'; txt.autocomplete = 'off'; txt.spellcheck = false; txt.inputMode = 'numeric';
    txt.placeholder = tr('يوم/شهر/سنة');
    if (orig.id) txt.setAttribute('aria-label', (orig.closest('.field') && orig.closest('.field').querySelector('label') || {}).textContent || '');
    if (orig.style.maxWidth) { wrap.style.maxWidth = orig.style.maxWidth; }
    txt.required = orig.required; txt.disabled = orig.disabled;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'dp-btn'; btn.innerHTML = CAL; btn.disabled = orig.disabled;
    btn.title = tr('اختار من التقويم'); btn.setAttribute('aria-label', tr('اختار من التقويم')); btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
    const cur = desc.get.call(orig);
    orig.required = false; orig.type = 'hidden';
    wrap.append(txt, btn, orig);
    txt.value = show(cur);
    const fire = () => { orig.dispatchEvent(new Event('input', { bubbles: true })); orig.dispatchEvent(new Event('change', { bubbles: true })); };
    const inRange = v => !v || ((!orig.min || v >= orig.min) && (!orig.max || v <= orig.max));
    // أي كود يغير القيمة مباشرة يتعرض في الخانة كمان
    Object.defineProperty(orig, 'value', { configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); txt.value = show(v); txt.setCustomValidity(''); txt.classList.remove('bad'); } });
    const commit = (v, silent) => { const old = desc.get.call(orig); desc.set.call(orig, v); txt.setCustomValidity(''); txt.classList.remove('bad'); if (!silent && old !== v) fire(); };
    const check = final => {
      const v = parse(txt.value);
      if (v === null || !inRange(v)) {
        const msg = v === null ? tr('اكتب التاريخ بالشكل يوم/شهر/سنة، مثل 15/11/2026') : tr('التاريخ برا المدى المسموح');
        txt.setCustomValidity(msg); if (final) { txt.classList.add('bad'); txt.title = msg; }
        return;
      }
      txt.title = ''; commit(v);
      if (final) txt.value = show(v);
    };
    txt.addEventListener('input', () => { txt.classList.remove('bad'); check(false); });
    txt.addEventListener('blur', () => check(true));
    txt.addEventListener('keydown', e => {
      if (e.key === 'Enter') { check(true); }
      else if ((e.key === 'ArrowDown' && e.altKey) || e.key === 'F4') { e.preventDefault(); openPop(); }
    });
    btn.addEventListener('click', () => pop && pop.btn === btn ? closePop(true) : openPop());

    function openPop() {
      closePop();
      const sel = desc.get.call(orig), base = sel || (orig.max && orig.max < todayStr() ? orig.max : todayStr());
      let vy = +base.slice(0, 4), vm = +base.slice(5, 7) - 1, focusISO = sel || base;
      const host = wrap.closest('.modal-bg') || document.body;
      const el = document.createElement('div'); el.className = 'dp-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', tr('اختار التاريخ')); el.dir = L === 'en' ? 'ltr' : 'rtl';
      host.appendChild(el);
      const draw = focus => {
        const first = new Date(vy, vm, 1), lead = first.getDay(), days = new Date(vy, vm + 1, 0).getDate(), today = todayStr();
        let cells = '';
        for (let i = 0; i < lead; i++) cells += '<span></span>';
        for (let d = 1; d <= days; d++) {
          const v = iso(vy, vm + 1, d), off = !inRange(v);
          cells += `<button type="button" role="gridcell" data-v="${v}" class="${v === sel ? 'sel' : ''}${v === today ? ' tod' : ''}" ${off ? 'disabled' : ''} tabindex="${v === focusISO ? 0 : -1}" aria-selected="${v === sel}" aria-label="${d} ${MONTHS[L][vm]} ${vy}">${d}</button>`;
        }
        el.innerHTML = `<div class="dp-h"><button type="button" class="dp-nav" data-n="-1" aria-label="${tr('الشهر السابق')}">‹</button><b aria-live="polite">${MONTHS[L][vm]} ${vy}</b><button type="button" class="dp-nav" data-n="1" aria-label="${tr('الشهر التالي')}">›</button></div>
          <div class="dp-w">${DAYS[L].map(d => `<span>${d}</span>`).join('')}</div><div class="dp-g" role="grid">${cells}</div>
          <div class="dp-f"><button type="button" class="dp-tod">${tr('اليوم')}</button>${orig.dataset.req === '1' || txt.required ? '' : `<button type="button" class="dp-clr">${tr('مسح')}</button>`}</div>`;
        if (focus) { const f = el.querySelector(`[data-v="${focusISO}"]`) || el.querySelector('.dp-g button:not([disabled])'); if (f) f.focus(); }
      };
      const move = (v, focus = true) => { focusISO = v; vy = +v.slice(0, 4); vm = +v.slice(5, 7) - 1; draw(focus); };
      const shiftDays = n => { const d = new Date(focusISO + 'T00:00:00'); d.setDate(d.getDate() + n); move(iso(d.getFullYear(), d.getMonth() + 1, d.getDate())); };
      const shiftMonths = n => { const d = new Date(vy, vm + n, 1), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); move(iso(d.getFullYear(), d.getMonth() + 1, Math.min(+focusISO.slice(8, 10), last))); };
      const pick = v => { commit(v); txt.value = show(v); closePop(true); };
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.n) shiftMonths(+b.dataset.n);
        else if (b.dataset.v) pick(b.dataset.v);
        else if (b.classList.contains('dp-tod')) pick(todayStr());
        else if (b.classList.contains('dp-clr')) { commit(''); txt.value = ''; closePop(true); }
      });
      el.addEventListener('keydown', e => {
        const rtl = el.dir === 'rtl', k = e.key;
        if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(true); return; }
        if (k === 'Tab') return;
        if (!e.target.dataset.v) return;
        const map = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7 };
        if (map[k]) { e.preventDefault(); shiftDays(map[k]); }
        else if (k === 'PageUp') { e.preventDefault(); shiftMonths(e.shiftKey ? -12 : -1); }
        else if (k === 'PageDown') { e.preventDefault(); shiftMonths(e.shiftKey ? 12 : 1); }
        else if (k === 'Home') { e.preventDefault(); move(iso(vy, vm + 1, 1)); }
        else if (k === 'End') { e.preventDefault(); move(iso(vy, vm + 1, new Date(vy, vm + 1, 0).getDate())); }
      });
      const place = () => {
        if (!wrap.isConnected) return closePop();
        const r = wrap.getBoundingClientRect(), h = el.offsetHeight, w = el.offsetWidth;
        const below = innerHeight - r.bottom;
        el.style.top = (below < h + 12 && r.top > h + 12 ? r.top - h - 6 : r.bottom + 6) + 'px';
        el.style.left = Math.max(8, Math.min(innerWidth - w - 8, (L === 'en' ? r.left : r.right - w))) + 'px';
      };
      const outside = e => { if (!el.contains(e.target) && e.target !== btn && !btn.contains(e.target)) closePop(); };
      pop = { el, btn, outside, place };
      draw(true); place();
      btn.setAttribute('aria-expanded', 'true');
      document.addEventListener('mousedown', outside, true); addEventListener('resize', place); addEventListener('scroll', place, true);
    }
  }
  const scan = root => (root.querySelectorAll ? root.querySelectorAll(SEL) : []).forEach(n => { if (n.type === 'date') enhance(n); });
  scan(document);
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches && n.matches(SEL) && n.type === 'date') enhance(n); else scan(n); } })
    .observe(document.body, { childList: true, subtree: true });
})();
