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
  const basePage = window.pageWeights, baseRender = window.render;
  window.pageWeights = function () { return isManager() ? basePage.apply(this, arguments) : weightsView(); };
  window.render = function () {
    if (w) w[1] = S.me && !isManager() ? 'الأوزان' : 'الأوزان والفريق';
    return baseRender.apply(this, arguments);
  };
  if (S.me) render();
})();
