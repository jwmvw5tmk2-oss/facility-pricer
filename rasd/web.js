// Rasd on phones and browsers. Stands in for the Windows app's local service, then loads the
// interface: the newest version published to the team from the database, or the files next to this one.
(async () => {
  // never run inside another site's frame
  if (window.top !== window.self) { try { window.top.location = window.location.href; } catch (e) { document.documentElement.innerHTML = ''; } return; }
  const BASE = '1.8.0';
  const SB = 'https://bllbimiwwwudlhmhcjqp.supabase.co';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJsbGJpbWl3d3d1ZGxobWhjanFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNDU2MzUsImV4cCI6MjExMTYyMTYzNX0.dGaEsGJkq_tH_0DTsLVZDPTH0EEbx5PVQWAviB_cNPk';
  const TERMS = "الشروط والأحكام لاستخدام منصة رصد\n\n1. التطبيق مخصص لموظفي مجموعة العمرو للاستشارات الهندسية لتسجيل المهام اليومية ومتابعة المنجزات، ولا يستخدم لأي غرض آخر.\n2. لكل مستخدم حساب خاص بإيميله، والمستخدم مسؤول عن سرية كلمة المرور الخاصة به.\n3. البيانات المدخلة من مهام وملاحظات تحفظ في قاعدة بيانات الفريق، ويطلع عليها صاحبها ومدير الفريق فقط.\n4. عند ربط الإيميل، يقرأ التطبيق عناوين الرسائل وأسماء المرفقات والمرسل والمستلمين وتاريخ الإرسال فقط، ولا يقرأ نص الرسائل ولا يرسل أي رسالة ولا يحذفها.\n5. كلمة مرور تطبيق Google تحفظ على جهاز المستخدم بشكل مشفر، ولا ترسل لأي خادم آخر، ويمكن فصل الإيميل في أي وقت من الإعدادات.\n6. المهام المقترحة من الإيميل لا تضاف للسجل إلا بعد موافقة المهندس عليها.\n7. يلتزم المستخدم بإدخال بيانات صحيحة تعكس العمل الفعلي.\n8. يحق لإدارة الفريق تعديل أوزان المهام وإعدادات التطبيق بما يخدم العمل.\n9. إزالة التطبيق من الجهاز تحذف الإعدادات المحلية فقط، وتبقى المهام المسجلة في قاعدة بيانات الفريق.\n10. تثبيت التطبيق واستخدامه يعني الموافقة على هذه الشروط.";
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const SS = { get(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }, set(k, v) { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch (e) { } } };
  const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  const realFetch = window.fetch.bind(window);
  const rest = (path, token) => realFetch(SB + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + (token || KEY) } }).then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });

  async function newest() {
    const rows = await rest('ui_bundles?select=version,min_app&status=eq.published');
    let best = '';
    for (const r of rows) if (cmp(r.min_app, BASE) <= 0 && cmp(r.version, BASE) > 0 && (!best || cmp(r.version, best) > 0)) best = r.version;
    return best;
  }
  async function unpack(b64) {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function fetchBundle(ver, token) {
    // الصور موجودة جنب الصفحة، فما تنزل مع الحزمة عشان التخزين ما يمتلي
    const rows = await rest('ui_files?select=path,part,data&order=path.asc,part.asc&path=not.like.*.png&version=eq.' + encodeURIComponent(ver), token);
    const joined = {}; for (const r of rows) joined[r.path] = (joined[r.path] || '') + r.data.trim();
    const files = {}; for (const [p, d] of Object.entries(joined)) files[p] = await unpack(d);
    if (!Object.keys(files).length) throw new Error('empty');
    return files;
  }

  // ---------- the bundle in use ----------
  let ver = '', files = {};
  const preview = SS.get('rasd_preview');
  try {
    if (preview) { files = await fetchBundle(preview, SS.get('rasd_preview_tok')); ver = preview; }
  } catch (e) { SS.set('rasd_preview', ''); }
  if (!ver) {
    const cached = LS.get('rasd_bundle', null);
    try {
      const best = await Promise.race([newest(), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 5000))]);
      if (best && cached && cached.ver === best) { ver = best; files = cached.files; }
      else if (best) { files = await fetchBundle(best); ver = best; LS.set('rasd_bundle', { ver, files }); }
      else LS.set('rasd_bundle', null);
    } catch (e) { if (cached && cached.ver) { ver = cached.ver; files = cached.files; } }
  }

  // ---------- local service ----------
  const settings = () => Object.assign({ theme: 'dark', ignored: {}, extra: {} }, LS.get('rasd_settings', {}));
  const outSettings = s => ({ ok: true, theme: s.theme, email: '', emailConnected: false, ignored: Object.keys(s.ignored || {}), lastSync: '', autoSync: false, extra: s.extra || {} });
  const NO_MAIL = { ok: false, error: 'مزامنة الإيميل متاحة في تطبيق الكمبيوتر بس' };
  // المحادثة الصوتية: خدمة voice-token في Supabase تحفظ مفتاح Gemini وتعطي رمز مؤقت لمحادثة وحدة. للأدمن بس حاليا.
  async function voiceFn(action) {
    try { if (typeof refreshIfNeeded === 'function') await refreshIfNeeded(); } catch (e) { }
    const tok = (typeof session !== 'undefined' && session && session.access_token) || '';
    if (!tok) return { ok: false, error: 'سجل دخول أول' };
    try {
      const r = await realFetch(SB + '/functions/v1/voice-token', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      const j = await r.json().catch(() => null);
      return j && typeof j === 'object' ? j : { ok: false, error: 'تعذر الوصول لخدمة الصوت' };
    } catch (e) { return { ok: false, error: 'تعذر الوصول لخدمة الصوت، تأكد من الإنترنت' }; }
  }
  async function api(path, body) {
    const p = path.split('?')[0], q = new URLSearchParams(path.split('?')[1] || '');
    switch (p) {
      case '/api/config': return { ok: true, supabaseUrl: SB, anonKey: KEY, version: BASE, uiVersion: ver || BASE, mode: 'app', web: true, title: 'منصة رصد', publisher: 'مجموعة العمرو للاستشارات الهندسية', terms: TERMS, build: '' };
      case '/api/settings': {
        const s = settings();
        if (body) {
          if (body.theme !== undefined) s.theme = body.theme;
          for (const id of body.ignore || []) s.ignored[id] = true;
          for (const id of body.unignore || []) delete s.ignored[id];
          Object.assign(s.extra, body.extra || {});
          LS.set('rasd_settings', s);
        }
        return outSettings(s);
      }
      case '/api/session':
        if (body) { if (body.clear) localStorage.removeItem('rasd_session'); else if (body.session) LS.set('rasd_session', body.session); return { ok: true }; }
        return { ok: true, session: LS.get('rasd_session', '') };
      case '/api/ui/status': {
        let active = ver || BASE;
        if (q.get('sync') === '1' && !preview) { try { const b = await newest(); active = b || BASE; } catch (e) { } }
        return { ok: true, active, current: ver, preview, app: BASE };
      }
      case '/api/ui/preview':
        if (body && body.clear) { SS.set('rasd_preview', ''); SS.set('rasd_preview_tok', ''); return { ok: true }; }
        try { await fetchBundle(body.version, body.token); } catch (e) { return { ok: false, error: 'تعذر تنزيل النسخة' }; }
        SS.set('rasd_preview', body.version); SS.set('rasd_preview_tok', body.token); return { ok: true };
      case '/api/save': {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + (body.content || '')], { type: 'text/csv' })); a.download = body.name || 'rasd.csv';
        document.body.appendChild(a); a.click(); a.remove(); return { ok: true, path: '' };
      }
      case '/api/open': if (body && body.url) window.open(body.url, '_blank', 'noopener'); return { ok: true };
      case '/api/focus': return { ok: true, focused: false };
      case '/api/voice/status': return voiceFn('status');
      case '/api/voice/token': return voiceFn('token');
      case '/api/voice/key': return { ok: false, error: 'في الجوال المفتاح محفوظ في Supabase، ويتغير من لوحة Supabase' };
      case '/api/ping': case '/api/quit': return { ok: true };
      case '/api/releases/local': return { ok: true, files: [] };
      default:
        if (p.startsWith('/api/email/')) return NO_MAIL;
        return { ok: false, error: 'هذي الخاصية في تطبيق الكمبيوتر بس' };
    }
  }
  window.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('/api/')) {
      let body = null; try { body = init.body ? JSON.parse(init.body) : null; } catch (e) { }
      return api(url, body).then(o => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } }));
    }
    if (url.includes('/rest/v1/app_releases')) return Promise.resolve(new Response('[]', { headers: { 'Content-Type': 'application/json' } }));
    return realFetch(input, init);
  };

  // ---------- load the interface ----------
  let css = ['app.css', 'fx.css'], js = ['i18n_en.js', 'app.js', 'ext.js', 'xl.js', 'fx.js'];
  if (files['index.html']) {
    const h = files['index.html'];
    css = [...h.matchAll(/<link[^>]+href="([^"?]+\.css)(\?[^"]*)?"/g)].map(m => m[1]);
    js = [...h.matchAll(/<script[^>]+src="([^"?]+\.js)(\?[^"]*)?"/g)].map(m => m[1]);
  }
  css.push('mobile.css');
  const stamp = 'v=' + (ver || BASE);
  for (const f of css) {
    let el;
    if (files[f] && f !== 'mobile.css') { el = document.createElement('style'); el.textContent = files[f]; }
    else { el = document.createElement('link'); el.rel = 'stylesheet'; el.href = f + '?' + stamp; }
    document.head.appendChild(el);
  }
  for (const f of js) {
    const s = document.createElement('script');
    const src = files[f] ? URL.createObjectURL(new Blob([files[f]], { type: 'text/javascript' })) : f + '?' + stamp;
    await new Promise(res => { s.src = src; s.onload = s.onerror = res; document.body.appendChild(s); });
  }

  // ---------- phone adjustments ----------
  try {
    document.body.classList.add('web');
    const drop = (arr, k) => { const i = arr.findIndex(x => x[0] === k); if (i >= 0) arr.splice(i, 1); };
    drop(NAV, 'email'); drop(SET_TABS, 'email');
    if (S.page === 'email') S.page = 'today';
    if (S.setTab === 'email') S.setTab = 'look';
    if (S.me) render();
  } catch (e) { }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
