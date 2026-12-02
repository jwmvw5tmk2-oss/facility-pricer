// Additions on top of app.js that ship through live updates.
(() => {
  if (window.RASD_EN) Object.assign(RASD_EN.dict, {
    'الأوزان': 'Weights', 'يوم عمل': 'workdays', 'للاطلاع فقط، يحددها مسؤول التطبيق': 'View only, set by the app admin', 'ما فيه أوزان مفعلة حاليا': 'No active weights right now',
    'كل نوع مهمة له وزن حسب حجم الشغل فيه، ومدة معتادة بأيام العمل. المؤشرات تحسب إنجازك بمجموع الأوزان، مو بعدد المهام.': 'Each task type has a weight for its workload and a usual duration in workdays. Indicators measure your output by total weight, not by task count.',
  });

  // Weights page for the whole team: managers keep the editor, everyone else gets a read-only view.
  const w = NAV.find(n => n[0] === 'weights');
  if (w) w[3] = false;
  function weightsView() {
    setTitle('الأوزان');
    const act = S.types.filter(t => t.active);
    const mx = Math.max(1, ...act.map(t => Number(t.weight) || 0));
    $('#page').innerHTML = `<div class="card wview"><h3>${ICON.scale}<span>أوزان المهام</span><span class="grow"></span><span class="hint">للاطلاع فقط، يحددها مسؤول التطبيق</span></h3>
      <p class="wv-lead">كل نوع مهمة له وزن حسب حجم الشغل فيه، ومدة معتادة بأيام العمل. المؤشرات تحسب إنجازك بمجموع الأوزان، مو بعدد المهام.</p>
      <div class="wlist">${act.map(t => `<div class="wrow"><div class="wname"><b>${esc(t.name)}</b>${t.example ? `<small>${esc(t.example)}</small>` : ''}</div>
        <div class="wbar"><i style="width:${Math.round((Number(t.weight) || 0) / mx * 100)}%"></i></div>
        <div class="wnum"><b>${r1(Number(t.weight) || 0)}</b><small>الوزن</small></div><div class="wnum"><b>${esc(t.duration)}</b><small>يوم عمل</small></div></div>`).join('') || '<div class="hint">ما فيه أوزان مفعلة حاليا</div>'}</div></div>`;
  }
  // "About the platform" tab in settings.
  Object.assign(RASD_EN.dict, {
    'حول المنصة': 'About', 'منصة ذكية لرصد أعمال الفريق الهندسي وقياس إنجازه بإنصاف': 'A smart platform that tracks the engineering team\'s work and measures its output fairly',
    'من أين جاء الاسم': 'Where the name comes from',
    'الرصد في لغة العرب هو المراقبة الدقيقة المستمرة. ومنه المرصد، المكان الذي كان الفلكيون يتابعون منه حركة النجوم ليلة بعد ليلة، ويدونون كل تغير مهما صغر، حتى تكتمل أمامهم صورة السماء.': 'In Arabic, rasd means close and constant observation. An observatory, marsad, is where astronomers watched the stars night after night and recorded every change, however small, until the whole sky made sense.',
    'ورصد تحمل الفكرة نفسها إلى عمل الفريق الهندسي: تلتقط المهام من البريد، وتزن كل مهمة بحجمها الحقيقي، وتنصف من تتزاحم عليه الأعمال العاجلة، ثم تحول ذلك كله إلى مؤشرات واضحة تدعم القرار.': 'Rasd brings that idea to the engineering team: it picks up tasks from email, weighs each task by its real size, is fair to whoever gets urgent work piled on, and turns it all into clear indicators that support decisions.',
    'نرصد': 'Observe', 'نزن': 'Weigh', 'نعرض': 'Present',
    'تلتقط الشغل من البريد تلقائيا، وتحفظ ما يسجله المهندس يوما بيوم': 'Picks up work from email and keeps what each engineer logs, day by day',
    'لكل مهمة وزن ومدة حسب نوعها، وتمتد المدة عند المقاطعة والأعمال العاجلة': 'Every task has a weight and duration by type, extended for interruptions and urgent work',
    'مؤشرات أسبوعية وشهرية وربعية وسنوية لكل مهندس ومحفظة': 'Weekly, monthly, quarterly and yearly indicators for each engineer and portfolio',
    'إصدار التطبيق': 'App version', 'نسخة الواجهة': 'Interface version', 'الجهة المستفيدة': 'Client', 'التطوير': 'Developed by',
    'البرنامج السعودي لتنمية وإعمار اليمن': 'Saudi Development and Reconstruction Program for Yemen', 'مجموعة العمرو للاستشارات الهندسية': 'Al-Amr Engineering Consultants Group',
    'الشروط والأحكام': 'Terms and conditions', 'إغلاق': 'Close',
  });
  if (!SET_TABS.some(t => t[0] === 'about')) SET_TABS.push(['about', 'حول المنصة']);
  const aboutView = () => `<div class="card about">
    <div class="ab-hero">${rasdMark('ab-mark')}<div><h2>منصة رصد</h2><p>منصة ذكية لرصد أعمال الفريق الهندسي وقياس إنجازه بإنصاف</p></div></div>
    <h3>من أين جاء الاسم</h3>
    <p class="ab-p">الرصد في لغة العرب هو المراقبة الدقيقة المستمرة. ومنه المرصد، المكان الذي كان الفلكيون يتابعون منه حركة النجوم ليلة بعد ليلة، ويدونون كل تغير مهما صغر، حتى تكتمل أمامهم صورة السماء.</p>
    <p class="ab-p">ورصد تحمل الفكرة نفسها إلى عمل الفريق الهندسي: تلتقط المهام من البريد، وتزن كل مهمة بحجمها الحقيقي، وتنصف من تتزاحم عليه الأعمال العاجلة، ثم تحول ذلك كله إلى مؤشرات واضحة تدعم القرار.</p>
    <div class="ab-pil"><div><b>نرصد</b><span>تلتقط الشغل من البريد تلقائيا، وتحفظ ما يسجله المهندس يوما بيوم</span></div><div><b>نزن</b><span>لكل مهمة وزن ومدة حسب نوعها، وتمتد المدة عند المقاطعة والأعمال العاجلة</span></div><div><b>نعرض</b><span>مؤشرات أسبوعية وشهرية وربعية وسنوية لكل مهندس ومحفظة</span></div></div>
    <div class="ab-info">
      <div><small>إصدار التطبيق</small><b dir="ltr">${esc(CFG.version || '')}</b></div>
      <div><small>نسخة الواجهة</small><b dir="ltr">${esc(CFG.uiVersion || CFG.version || '')}</b></div>
      <div class="ab-org"><small>الجهة المستفيدة</small><img class="corp-l" src="sdrpy.png" alt="البرنامج السعودي لتنمية وإعمار اليمن"><img class="corp-d" src="sdrpy_dark.png" alt="البرنامج السعودي لتنمية وإعمار اليمن"></div>
      <div class="ab-org ab-amr"><small>التطوير</small><img class="corp-l" src="amr.png" alt="مجموعة العمرو للاستشارات الهندسية"><img class="corp-d" src="amr_dark.png" alt="مجموعة العمرو للاستشارات الهندسية"></div>
    </div>
    ${CFG.terms ? '<div class="row" style="margin-top:16px"><button class="btn" id="abTerms">الشروط والأحكام</button></div>' : ''}</div>`;
  const baseSettings = window.pageSettings;
  window.pageSettings = function () {
    if (S.setTab !== 'about') return baseSettings.apply(this, arguments);
    S.setTab = 'look';
    try { baseSettings.apply(this, arguments); } finally { S.setTab = 'about'; }
    $('#page').querySelectorAll('[data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === 'about'));
    const body = $('#page').querySelector('.setbody');
    if (body) body.innerHTML = aboutView();
    const tb = $('#abTerms');
    if (tb) tb.onclick = () => modal(`<h2>الشروط والأحكام</h2><div class="terms ab-terms"></div><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn primary" data-close>إغلاق</button></div>`, (m, close) => {
      m.querySelector('.ab-terms').textContent = CFG.terms;
      m.querySelector('[data-close]').onclick = close;
    });
  };

  // Sign up is by invitation: the admin gives each member a one-time code.
  Object.assign(RASD_EN.dict, {
    'رمز الدعوة': 'Invitation code', 'الرمز اللي أعطاك إياه مسؤول التطبيق': 'The code the app admin gave you',
    'هذا الإيميل ما عنده دعوة أو رمز الدعوة غلط. اطلب الرمز من مسؤول التطبيق.': 'This email has no invitation or the code is wrong. Ask the app admin for your code.',
    'رمز الدعوة لهذا العضو': 'Invitation code for this member', 'نسخ': 'Copy', 'تم نسخ الرمز': 'Code copied',
    'أعط العضو الإيميل ورمز الدعوة، ويسجل فيهم من التطبيق. الرمز يستخدم مرة وحدة.': 'Give the member the email and invitation code to sign up in the app. The code works once.',
  });
  const baseAuth = window.renderAuth;
  window.renderAuth = function (mode) {
    baseAuth.apply(this, arguments);
    const pass = document.getElementById('aPass');
    if (pass) pass.minLength = 8;
    if (mode === 'signup') {
      const mail = document.getElementById('aEmail');
      if (mail && !document.getElementById('aInvite')) {
        mail.closest('.field').insertAdjacentHTML('afterend', '<div class="field"><label>رمز الدعوة</label><input class="inp" id="aInvite" dir="ltr" autocomplete="off" placeholder="XXXXX-XXXXX" required><small class="hint">الرمز اللي أعطاك إياه مسؤول التطبيق</small></div>');
        translateTree(document.getElementById('aInvite').closest('.field'));
      }
    }
  };
  const baseRaw = window.sbRaw;
  window.sbRaw = function (path, opts) {
    if (path === '/auth/v1/signup' && opts && opts.body) {
      const inv = document.getElementById('aInvite');
      opts.body.data = Object.assign({}, opts.body.data, { invite_code: inv ? inv.value.trim() : '' });
    }
    return baseRaw.apply(this, arguments);
  };
  const baseErr = window.errText;
  window.errText = function (j) {
    const m = j && (j.msg || j.message || j.error_description || j.error || '') || '';
    if (/Database error saving new user|invite_required/i.test(m)) return 'هذا الإيميل ما عنده دعوة أو رمز الدعوة غلط. اطلب الرمز من مسؤول التطبيق.';
    const pw = /Password should be at least (\d+)/i.exec(m);
    if (pw) return `كلمة المرور لازم تكون ${pw[1]} حروف أو أكثر`;
    return baseErr.apply(this, arguments);
  };
  RASD_EN.pats.unshift(['كلمة المرور لازم تكون (\\d+) حروف أو أكثر', 'The password must be at least $1 characters']);
  try { I18N_P = null; } catch (e) { }

  // The admin sees each waiting member's invitation code next to their email.
  async function showInvites() {
    if (!S.isAdmin || !document.querySelector('[data-mail]')) return;
    let rows = [];
    try { rows = await sb('/rest/v1/invites?select=email,code'); } catch (e) { return; }
    const byMail = Object.fromEntries(rows.map(r => [r.email, r.code]));
    for (const inp of document.querySelectorAll('[data-mail]')) {
      const code = byMail[(inp.value || '').trim().toLowerCase()];
      const host = inp.closest('td'); if (!host || host.querySelector('.inv')) continue;
      if (!code) continue;
      host.insertAdjacentHTML('beforeend', `<div class="inv" title="${esc(T('رمز الدعوة لهذا العضو'))}"><span>${esc(T('رمز الدعوة'))}</span><b dir="ltr">${esc(code)}</b><button class="btn sm ghost" type="button">${esc(T('نسخ'))}</button></div>`);
      const b = host.querySelector('.inv button');
      b.onclick = () => { try { navigator.clipboard.writeText(code); toast('تم نسخ الرمز'); } catch (e) { } };
    }
    const card = document.querySelector('[data-mail]').closest('.card');
    if (card && !card.querySelector('.inv-hint')) card.insertAdjacentHTML('beforeend', `<p class="hint inv-hint">${esc(T('أعط العضو الإيميل ورمز الدعوة، ويسجل فيهم من التطبيق. الرمز يستخدم مرة وحدة.'))}</p>`);
  }
  const basePage = window.pageWeights, baseRender = window.render;
  window.pageWeights = function () { if (!isManager()) return weightsView(); const r = basePage.apply(this, arguments); showInvites(); return r; };
  window.render = function () {
    if (w) w[1] = S.me && !isManager() ? 'الأوزان' : 'الأوزان والفريق';
    return baseRender.apply(this, arguments);
  };
  if (S.me) render();
})();

// Print report: new title, centered between the logos (styles in fx.css).
(function () {
  const TITLE = 'مؤشرات الأعمال والمهام لفريق الدعم الفني';
  const TITLE_EN = 'Technical Support Team Work and Task Indicators';
  const base = window.doPrint;
  if (typeof base !== 'function') return;
  window.doPrint = function () {
    const r = base.apply(this, arguments);
    const area = document.getElementById('printArea');
    const h = area && area.querySelector('.ph-t h1');
    if (h) {
      const t = curLang() === 'en' ? TITLE_EN : TITLE;
      h.textContent = t;
      const old = document.title; document.title = t;
      window.addEventListener('afterprint', function back() { document.title = old; window.removeEventListener('afterprint', back); });
    }
    return r;
  };
})();

// Dashboard bars: names on two short lines (first name, family name) so they never overlap.
(function () {
  if (typeof stackedBars !== 'function') return;
  const TITLES = /^(م|د|أ|ا|دكتور|دكتورة|مهندس|مهندسة)\.?$/;
  const JOIN = /^(عبد|أبو|ابو|بن|آل|ال)$/;
  function twoLines(name) {
    const w = String(name || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    // لقب الدكتور يفضل قبل الاسم، زي د. سوسن
    const dr = w.length > 1 && /^(د|دكتور|دكتورة)\.?$/.test(w[0]);
    while (w.length > 1 && TITLES.test(w[0])) w.shift();
    if (w.length <= 1) return [w[0] || '', ''];
    let last = w[w.length - 1];
    if (w.length > 2 && JOIN.test(w[w.length - 2])) last = w[w.length - 2] + ' ' + last;
    const cut = t => t.length > 11 ? t.slice(0, 10) + '..' : t;
    return [(dr ? 'د. ' : '') + cut(w[0]), cut(last)];
  }
  window.stackedBars = function (rows) {
    const W = 760, H = 296, pl = 36, pb = 60, pt = 14;
    const max = Math.max(1, ...rows.map(r => r.done + r.run + r.late + r.stop));
    const step = Math.ceil(max / 4) || 1; const top = step * 4;
    const n = Math.max(rows.length, 1);
    const gap = (W - pl - 20) / n;
    const bw = Math.min(54, gap * 0.55);
    const fs = gap < 56 ? 10 : gap < 72 ? 11 : 12;
    let g = '';
    for (let i = 0; i <= 4; i++) { const y = pt + (H - pt - pb) * (1 - i / 4); g += `<line x1="${pl}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-dasharray="3 5"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end">${step * i}</text>`; }
    rows.forEach((r, i) => {
      const x = W - 10 - gap * (i + 0.5) - bw / 2; let y = H - pb;
      for (const [k, lab, c] of SERIES) {
        const h = (H - pt - pb) * r[k] / top; if (h <= 0) continue; y -= h;
        g += `<rect class="bar" x="${x}" y="${y}" width="${bw}" height="${h}" rx="4" fill="var(${c})" style="filter:drop-shadow(0 0 6px var(${c}))" data-tip="${esc(r.name)}: ${lab} ${r1(r[k])}"/>`;
      }
      const [a, b] = twoLines(r.name); const cx = x + bw / 2;
      g += `<text x="${cx}" y="${H - pb + 18}" text-anchor="middle" style="font-size:${fs}px"><title>${esc(r.name)}</title><tspan x="${cx}">${esc(a)}</tspan>${b ? `<tspan x="${cx}" dy="1.25em" style="opacity:.75">${esc(b)}</tspan>` : ''}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}">${g}</svg><div class="legend">${SERIES.map(([k, l, c]) => `<span><i style="--c:var(${c})"></i>${l}</span>`).join('')}</div>`;
  };
  try { stackedBars = window.stackedBars; } catch (e) { }
  if (S.me && S.page === 'dash') render();
})();
