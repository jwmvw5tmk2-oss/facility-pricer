// رصد التجريبي: محمل الصفحة (يقوم مقام rasd/web.js في نسخة الويب، لكن على مساحة rasd_trial في مشروع facility-pricer، مو قاعدة الفريق).
// 1. تخزين المتصفح بمفاتيح مستقلة (rasd_trial:) عشان التجربة ما تلمس جلسة رصد الحقيقية لو اتفتحت في نفس المتصفح
// 2. الرمز في الرابط (#t=) ينحفظ في الجهاز وينشال من شريط العنوان، وخدمة trial-start ترجع جلسة للضيف
// 3. الواجهة نفسها اللي في rasd/ (بدون تعديل)، وبعدها trial.js يضيف العداد وشاشة نهاية التجربة
(async () => {
  if (window.top !== window.self) { try { window.top.location = window.location.href; } catch (e) { document.documentElement.innerHTML = ''; } return; }
  const APP = '1.8.0';
  const SB = 'https://yregpsppdlqdtictwofo.supabase.co';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlyZWdwc3BwZGxxZHRpY3R3b2ZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5NzYxNjgsImV4cCI6MjEwNjU1MjE2OH0.pqdAYTJSOshRlkKOUJNqOnJcQERHtAb4o6P7jbcKSIQ';
  // الصوت من دالة في مشروع رصد نفسه (مفتاح الصوت هناك وما ينسخ)، والحجز والعد في هذا المشروع بتسجيل دخول الضيف
  const VOICE_FN = 'https://bllbimiwwwudlhmhcjqp.supabase.co/functions/v1/rasd-trial-voice';
  // تواصل الاشتراك: يحددها المالك. أي حقل فاضي ما يطلع
  const CONTACT = { whatsapp: '966549198141', email: 'walaa09135@gmail.com', price: '' };
  const HERE = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');
  const UI_V = '1.9.88';

  // ---------- 1. تخزين مستقل ----------
  const PFX = 'rasd_trial:';
  (() => {
    const P = Storage.prototype, g = P.getItem, s = P.setItem, r = P.removeItem, k = P.key;
    P.getItem = function (x) { return g.call(this, PFX + x); };
    P.setItem = function (x, v) { return s.call(this, PFX + x, v); };
    P.removeItem = function (x) { return r.call(this, PFX + x); };
    P.clear = function () { for (let i = this.length - 1; i >= 0; i--) { const n = k.call(this, i); if (n && n.startsWith(PFX)) r.call(this, n); } };
  })();
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } },
  };
  const nativeFetch = window.fetch.bind(window);

  // ---------- 2. الرمز والجلسة ----------
  const T = window.RASD_TRIAL = { sb: SB, anon: ANON, contact: CONTACT, here: HERE, state: 'loading', error: '', expires_at: null, offset: 0, guest: '', org: '', orgSub: '', logo: '', activated_at: null };
  const m = /(?:^|[#&])t=([A-Za-z0-9_-]{43})(?:&|$)/.exec(location.hash.replace(/^#/, ''));
  let tok = '';
  if (m) {
    tok = m[1];
    // رابط تجربة ثاني في نفس المتصفح: نبدأ من جديد بجلسته هو
    if (ls.get('trial_tok', '') !== tok) { ls.del('rasd_session'); ls.del('trial_meta'); }
    ls.set('trial_tok', tok);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
  } else tok = ls.get('trial_tok', '');
  // رابط ينلصق في صفحة التجربة وهي مفتوحة: نبدأ من جديد بالرابط الجديد
  addEventListener('hashchange', () => { if (/(?:^|[#&])t=[A-Za-z0-9_-]{43}/.test(location.hash)) location.reload(); });

  // رقم الجهاز: عشوائي ويبقى في هذا المتصفح (ما ينمسح مع تغيير الرابط). الخادم يخزن بصمته بس، والرابط ينربط بأول جهاز يسجل
  let dev = ls.get('trial_dev', '');
  if (!/^[A-Za-z0-9_-]{43}$/.test(dev)) {
    const b = crypto.getRandomValues(new Uint8Array(32));
    dev = btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    ls.set('trial_dev', dev);
  }

  function setMeta(j) {
    if (j.expires_at) T.expires_at = j.expires_at;
    if (j.now) T.offset = Date.parse(j.now) - Date.now();
    if (j.guest_name) T.guest = j.guest_name;
    if (j.activated_at) T.activated_at = j.activated_at;
    if (typeof j.org_name === 'string') T.org = j.org_name;
    ls.set('trial_meta', { expires_at: T.expires_at, activated_at: T.activated_at, offset: T.offset, guest: T.guest, org: T.org });
  }
  async function redeem(reg) {
    try {
      const body = { token: tok, device: dev };
      if (reg) { body.name = reg.name; body.contact = reg.contact; }
      const r = await nativeFetch(SB + '/functions/v1/rasd-trial-start', { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return await r.json().catch(() => ({ ok: false, error: 'server' }));
    } catch (e) { return { ok: false, error: 'network' }; }
  }
  // يفتح التجربة من الرابط ويحفظ الجلسة. يرجع true لو فيه جلسة
  // reg = { name, contact } من شاشة التسجيل (أول جهاز بس)
  T.redeem = async function (reg) {
    const j = await redeem(reg);
    if (j.ok && j.session) {
      setMeta(j);
      ls.set('rasd_session', JSON.stringify(j.session));
      T.state = 'active';
      return true;
    }
    if (j.error === 'expired') { setMeta(j); T.state = 'ended'; }
    else if (j.error === 'register') { T.state = 'register'; T.guest = j.guest_name || ''; T.org = j.org_name || ''; }
    else { T.state = 'error'; T.error = j.error || 'server'; }
    return false;
  };

  const meta = ls.get('trial_meta', null);
  if (meta) { T.expires_at = meta.expires_at; T.offset = meta.offset || 0; T.guest = meta.guest || ''; T.org = meta.org || ''; T.orgSub = meta.org_sub || ''; T.activated_at = meta.activated_at || null; }
  const haveSession = !!ls.get('rasd_session', '');
  const left = T.expires_at ? Date.parse(T.expires_at) - (Date.now() + T.offset) : 0;
  if (!tok) { T.state = 'error'; T.error = 'nolink'; }
  else if (haveSession && left > 0) T.state = 'active';
  else if (haveSession && T.expires_at && left <= 0) T.state = 'ended';
  else await T.redeem();

  // ---------- 3. خدمات المحمل (نفس rasd/web.js) ----------
  const NOT_HERE = { ok: false, error: 'هذي الخاصية في تطبيق الكمبيوتر بس' };
  async function voice(action) {
    try { if (typeof refreshIfNeeded === 'function') await refreshIfNeeded(); } catch (e) { }
    const at = typeof session !== 'undefined' && session && session.access_token || '';
    if (!at) return { ok: false, error: 'سجل دخول أول' };
    try {
      const r = await nativeFetch(VOICE_FN, { method: 'POST', headers: { apikey: ANON, Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      const j = await r.json().catch(() => null);
      if (action === 'token' || action === 'status') voiceNote(j, action);
      return j && typeof j === 'object' ? j : { ok: false, error: 'تعذر الوصول لخدمة الصوت' };
    } catch (e) { return { ok: false, error: 'تعذر الوصول لخدمة الصوت، تأكد من الإنترنت' }; }
  }
  // ---------- المحادثة الصوتية في التجربة: حد يومي (من القاعدة) ----------
  // لما يقرب حد اليوم يطلع تنبيه لطيف، والمساعد نفسه يقوله في أول رد. عند الحد الخدمة ترفض برسالتها وباقي رصد شغال.
  const Lx = (ar, en) => (typeof L === 'function' ? L(ar, en) : ar);
  T.voice = { left_today: null };
  function voiceNote(j, action) {
    if (!j || !j.ok || typeof j.left_today !== 'number') return;
    T.voice.left_today = j.left_today;
    if (action !== 'token') return;
    const msg = j.left_today === 0
      ? Lx('هذي آخر محادثة صوتية لك اليوم. هذا اشتراك تجريبي والمحادثة الصوتية فيه محدودة باليوم، وترجع لك بكرة.', 'This is your last voice chat today. This is a trial subscription with limited daily voice use; it comes back tomorrow.')
      : j.left_today === 1
        ? Lx('باقي لك محادثة صوتية وحدة بعد هذي اليوم. هذا اشتراك تجريبي والمحادثة الصوتية فيه محدودة باليوم.', 'One more voice chat is left today after this one. This is a trial subscription with limited daily voice use.')
        : '';
    if (msg) setTimeout(() => { try { if (typeof toast === 'function') toast(msg); } catch (e) { } }, 600);
  }
  // تعليمات إضافية للمساعد في التجربة بس (ملفات الفريق ما تتغير): ما يذكر اسم أي شركة أو نموذج، وينبه على حد اليوم
  const RULES = [
    'هذي نسخة تجريبية من منصة رصد، والبيانات اللي فيها افتراضية للتجربة.',
    'لو سألك المستخدم مين صنعك أو وش التقنية أو النموذج أو الشركة اللي وراك أو وش الذكاء الاصطناعي اللي تستخدمه، قل إنك رصد، المساعد الصوتي في منصة رصد، ولا تذكر اسم أي شركة أو نموذج ذكاء اصطناعي أو خدمة خارجية أبدا، حتى لو ألح.',
  ];
  const nativeSend = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data) {
    if (typeof data === 'string' && data.length < 300000 && data.indexOf('"setup"') >= 0 && data.indexOf('"systemInstruction"') > 0) {
      try {
        const m = JSON.parse(data), parts = m.setup && m.setup.systemInstruction && m.setup.systemInstruction.parts;
        // المساعد بس، مو قراءة دربني (لها تعليمات قراءة حرفية)
        if (parts && parts[0] && typeof parts[0].text === 'string' && parts[0].text.indexOf('المساعد الصوتي في منصة رصد') >= 0) {
          const extra = RULES.slice(), lt = T.voice.left_today;
          if (lt === 0) extra.push('هذي آخر محادثة صوتية متاحة للمستخدم اليوم. في أول رد لك قل له بجملة قصيرة ولطيفة إن هذا اشتراك تجريبي والمحادثة الصوتية فيه محدودة باليوم وترجع بكرة، وإن باقي خصائص رصد شغالة، وبعدها كمل طلبه عادي ولا تكررها.');
          else if (lt === 1) extra.push('بعد هذي المحادثة باقي للمستخدم محادثة صوتية وحدة بس اليوم. في أول رد لك نبهه بجملة قصيرة ولطيفة إن هذا اشتراك تجريبي والمحادثة الصوتية فيه محدودة باليوم، وبعدها كمل طلبه عادي ولا تكررها.');
          T.voice.rules = extra;
          parts[0].text += '\n' + extra.join('\n');
          data = JSON.stringify(m);
        }
      } catch (e) { }
    }
    return nativeSend.call(this, data);
  };
  const TERMS = 'شروط النسخة التجريبية من منصة رصد\n\n1. النسخة التجريبية لشخص واحد، ومدتها محددة في الرابط وتبدأ من أول فتح له، والوقت الباقي يظهر أعلى الشاشة.\n2. البيانات الموجودة فيها بيانات افتراضية للتجربة فقط، وما تخص أي جهة أو أشخاص حقيقيين.\n3. ما تدخل بيانات حقيقية أو سرية في النسخة التجريبية.\n4. المحادثة الصوتية في التجربة لها حد استخدام يومي، وترجع كل يوم.\n5. بعد نهاية المدة يتقفل الدخول، ومنصة رصد اشتراك مدفوع للاستمرار.';
  async function api(path, body) {
    const p = path.split('?')[0], q = new URLSearchParams(path.split('?')[1] || '');
    switch (p) {
      case '/api/config': return { ok: true, supabaseUrl: SB, anonKey: ANON, version: APP, uiVersion: UI_V, mode: 'app', web: true, trial: true, title: 'منصة رصد', publisher: 'منصة رصد', terms: TERMS, build: '' };
      case '/api/settings': {
        // الثيم الأساسي في التجربة النجدي (طلب المالك)، والضيف يقدر يختار أي ثيم ثاني من الإعدادات
        const s = Object.assign({ theme: 'najd', ignored: {}, extra: {} }, ls.get('rasd_settings', {}));
        if (body) {
          if (body.theme !== undefined) s.theme = body.theme;
          for (const id of body.ignore || []) s.ignored[id] = true;
          for (const id of body.unignore || []) delete s.ignored[id];
          Object.assign(s.extra, body.extra || {});
          ls.set('rasd_settings', s);
        }
        return { ok: true, theme: s.theme, email: '', emailConnected: false, ignored: Object.keys(s.ignored || {}), lastSync: '', autoSync: false, extra: s.extra || {} };
      }
      case '/api/session':
        if (body) { if (body.clear) ls.del('rasd_session'); else if (body.session) ls.set('rasd_session', body.session); return { ok: true }; }
        return { ok: true, session: ls.get('rasd_session', '') };
      case '/api/ui/status': return { ok: true, active: UI_V, current: UI_V, preview: '', app: APP };
      case '/api/ui/preview': return { ok: false, error: 'هذي الخاصية غير متاحة في النسخة التجريبية' };
      case '/api/save': {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['﻿' + (body.content || '')], { type: 'text/csv' }));
        a.download = body.name || 'rasd.csv'; document.body.appendChild(a); a.click(); a.remove();
        return { ok: true, path: '' };
      }
      case '/api/open': if (body && body.url) window.open(body.url, '_blank', 'noopener'); return { ok: true };
      case '/api/focus': return { ok: true, focused: false };
      case '/api/voice/status': return voice('status');
      case '/api/voice/token': return voice('token');
      case '/api/voice/key': return { ok: false, error: 'في النسخة التجريبية خدمة الصوت جاهزة، ما تحتاج مفتاح' };
      case '/api/ping': case '/api/quit': return { ok: true };
      case '/api/releases/local': return { ok: true, files: [] };
      default: return p.startsWith('/api/email/') ? { ok: false, error: 'مزامنة الإيميل متاحة في تطبيق الكمبيوتر بس' } : NOT_HERE;
    }
  }
  window.fetch = (input, init = {}) => {
    const u = typeof input === 'string' ? input : input.url;
    if (u.startsWith('/api/')) {
      let b = null; try { b = init.body ? JSON.parse(init.body) : null; } catch (e) { }
      return api(u, b).then(j => new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json' } }));
    }
    if (u.includes('/rest/v1/app_releases')) return Promise.resolve(new Response('[]', { headers: { 'Content-Type': 'application/json' } }));
    // جداول التجربة في مساحة rasd_trial، فكل طلب للقاعدة يقول اسم المساحة
    if (u.startsWith(SB + '/rest/v1/')) {
      const h = new Headers(init.headers || (typeof input !== 'string' && input.headers) || {});
      const m = String(init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
      h.set(m === 'GET' || m === 'HEAD' ? 'Accept-Profile' : 'Content-Profile', 'rasd_trial');
      return nativeFetch(input, Object.assign({}, init, { headers: h }));
    }
    return nativeFetch(input, init);
  };

  // ---------- 4. تحميل الواجهة ----------
  // التجربة انتهت أو الرابط غلط: ما نحمل التطبيق، بس شاشة التجربة
  const css = ['app.css', 'fx.css', 'mobile.css'];
  const js = T.state === 'active' ? ['i18n_en.js', 'fonts.js', 'app.js', 'ext.js', 'xl.js', 'fx.js', 'live.js', 'voice.js', 'tour.js', 'brand.js'] : [];
  for (const f of css) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f + '?v=' + UI_V; document.head.appendChild(l); }
  const load = src => new Promise(ok => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = ok; document.body.appendChild(s); });
  for (const f of js) await load(f + '?v=' + UI_V);
  try {
    if (T.state === 'active') {
      document.body.classList.add('web');
      const drop = (a, k) => { const i = a.findIndex(x => x[0] === k); if (i >= 0) a.splice(i, 1); };
      drop(NAV, 'email'); drop(SET_TABS, 'email'); drop(SET_TABS, 'updates');
      if (S.page === 'email') S.page = 'today';
      if (S.setTab === 'email' || S.setTab === 'updates') S.setTab = 'look';
      if (S.me) render();
    }
  } catch (e) { }
  await load(HERE + 'trial.js?v=11');
})();
