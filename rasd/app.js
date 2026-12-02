'use strict';
const QS = new URLSearchParams(location.search);
// رمز البرنامج المحلي: يتحفظ لهذي النافذة بس ويتشال من الرابط، عشان ما يفضل في سجل المتصفح لو انفتح في متصفح عادي
const TOKEN = (() => {
  let t = QS.get('t');
  try { if (t) sessionStorage.setItem('rasd_t', t); else t = sessionStorage.getItem('rasd_t'); } catch (e) { }
  if (QS.has('t')) { QS.delete('t'); try { history.replaceState(null, '', location.pathname + (QS.toString() ? '?' + QS : '') + location.hash); } catch (e) { } }
  return t;
})();

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { if (!s) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const fmt = s => { const d = typeof s === 'string' ? parse(s) : s; return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : ''; };
const todayISO = () => iso(new Date());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const isWeekend = d => d.getDay() === 5 || d.getDay() === 6;
const num = v => (v === null || v === undefined || v === '') ? 0 : Number(v);
const r1 = v => Math.round(v * 10) / 10;
const pct = v => (v === null || v === undefined) ? '' : Math.round(v * 100) + '%';
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function toast(msg, err) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.innerHTML = (err ? ICON.alert : ICON.check) + `<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.transition = '.3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 300); }, 4200);
}

const ICON = {
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 21h14"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20h16"/><rect x="6" y="11" width="3" height="7" rx="1"/><rect x="11" y="7" width="3" height="11" rx="1"/><rect x="16" y="4" width="3" height="14" rx="1"/></svg>',
  scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7l-3 6a3 3 0 006 0zM19 7l-3 6a3 3 0 006 0z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  sync: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 01-15.5 6.2L3 16M3 12a9 9 0 0115.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--ok);flex:none"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  alert: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="color:var(--late);flex:none"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>',
  tri3: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5 21 19.5H3z"/><path d="M7.5 11.5h9L12 19.5z"/></svg>',
  star8: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="6.5" y="6.5" width="11" height="11"/><rect x="6.5" y="6.5" width="11" height="11" transform="rotate(45 12 12)"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 01-2 2H4a2 2 0 01-2-2v-6z"/></svg>',
  export: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  done: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 6l-6 6 6 6"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
};

// ---------- local backend ----------
async function local(path, body) {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'X-Token': TOKEN, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}
setInterval(() => local('/api/ping').catch(() => {}), 5000);

// ---------- supabase ----------
let CFG = {};
let session = null;
const SKEY = 'tr_session';
function remembers() { return ((S.settings || {}).extra || {}).remember !== '0'; }
function saveSession(s) {
  session = s;
  try { localStorage.removeItem(SKEY); } catch (e) { }
  local('/api/session', s && remembers() ? { session: JSON.stringify(s) } : { clear: true }).catch(() => {});
}
function errText(j, status) {
  const m = j && (j.msg || j.message || j.error_description || j.error || j.hint) || '';
  const map = [
    [/Invalid login credentials/i, 'الإيميل أو كلمة المرور غير صحيحة'],
    [/Email not confirmed/i, 'الإيميل غير مؤكد، افتح رسالة التأكيد في بريدك'],
    [/already registered|already been registered/i, 'هذا الإيميل مسجل من قبل، سجل دخول'],
    [/Password should be at least/i, 'كلمة المرور لازم تكون 6 حروف أو أكثر'],
    [/Database error saving new user/i, 'تعذر إنشاء الحساب، جرب مرة ثانية'],
    [/JWT expired/i, 'انتهت الجلسة، سجل دخول من جديد'],
    [/Failed to fetch|NetworkError/i, 'تعذر الاتصال، تأكد من الإنترنت'],
    [/rate limit/i, 'محاولات كثيرة، انتظر شوي وجرب مرة ثانية'],
  ];
  for (const [re, t] of map) if (re.test(m)) return t;
  return m || ('تعذر تنفيذ الطلب (' + status + ')');
}
async function sbRaw(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  const h = { apikey: CFG.anonKey, 'Content-Type': 'application/json', ...headers };
  if (auth && session) h.Authorization = 'Bearer ' + session.access_token;
  let r;
  try { r = await fetch(CFG.supabaseUrl + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { throw new Error('تعذر الاتصال، تأكد من الإنترنت'); }
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
  if (!r.ok) { const err = new Error(errText(j, r.status)); err.status = r.status; throw err; }
  return j;
}
async function refreshIfNeeded() {
  if (!session) return;
  if (session.expires_at && Date.now() / 1000 < session.expires_at - 90) return;
  try {
    const j = await sbRaw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token }, auth: false });
    saveSession(j);
  } catch (e) { saveSession(null); throw new Error('انتهت الجلسة، سجل دخول من جديد'); }
}
async function sb(path, opts = {}) {
  await refreshIfNeeded();
  try { return await sbRaw(path, opts); }
  catch (e) {
    if (e.status === 401) { saveSession(null); render(); }
    throw e;
  }
}
const rest = {
  get: q => sb('/rest/v1/' + q),
  insert: (t, row) => sb('/rest/v1/' + t, { method: 'POST', body: row, headers: { Prefer: 'return=representation' } }),
  update: (t, id, row) => sb(`/rest/v1/${t}?id=eq.${id}`, { method: 'PATCH', body: row, headers: { Prefer: 'return=representation' } }),
  del: (t, id) => sb(`/rest/v1/${t}?id=eq.${id}`, { method: 'DELETE' }),
};

// ---------- state ----------
const S = {
  page: 'today', me: null, types: [], units: [], profiles: [], tasks: [], settings: {},
  period: { kind: 'week', anchor: todayISO() }, filter: { q: '', status: '', who: '', kind: '' }, dash: { who: '', kind: '' },
  emails: [], emailBusy: false, sugs: [],
};
const isManager = () => S.me && S.me.role === 'manager';

async function loadAll() {
  const uid = session.user.id;
  const [me, types, units, profiles] = await Promise.all([
    rest.get(`profiles?id=eq.${uid}&select=*`),
    rest.get('task_types?select=*&order=sort.asc,id.asc'),
    rest.get('units?select=*&order=sort.asc'),
    rest.get('profiles?select=*&order=full_name.asc'),
  ]);
  S.me = me[0] || { id: uid, email: session.user.email, full_name: '', role: 'engineer' };
  try { S.isAdmin = !!(await sb('/rest/v1/rpc/is_admin', { method: 'POST', body: {} })); } catch (e) { S.isAdmin = false; }
  S.types = types; S.units = units; S.profiles = profiles;
  await loadTasks();
}
async function loadTasks() {
  const q = isManager() ? 'tasks?select=*&order=received_date.desc' : `tasks?select=*&user_id=eq.${S.me.id}&order=received_date.desc`;
  S.tasks = await rest.get(q);
  computeAll();
  await loadTeamTasks();
}
// صاحب صلاحية مؤشرات الفريق يشوف أرقام الكل في صفحة المؤشرات والطباعة بس، ومهامه في باقي الصفحات زي ما هي
function canTeam() { return isManager() || !!(S.me && (S.me.can_report_all || S.me.can_edit_all)); }
function teamTasks() { return isManager() ? S.tasks : (S.teamTasks || S.tasks); }
async function loadTeamTasks() {
  if (isManager() || !(S.me && (S.me.can_report_all || S.me.can_edit_all))) { S.teamTasks = null; return; }
  try { S.teamTasks = await rest.get('tasks?select=*&order=received_date.desc'); computeAll(S.teamTasks); } catch (e) { S.teamTasks = null; }
}
// فلتر الموظفين: الكل، أو موظف واحد، أو قائمة مختارة
function inWho(uid) { const D = S.dash; return !D.who || (D.who === '__list' ? (D.list || []).includes(uid) : uid === D.who); }
function whoLabel() {
  const D = S.dash;
  if (!D.who) return '';
  if (D.who !== '__list') return nameOf(D.who);
  const ns = (D.list || []).map(nameOf).filter(Boolean);
  return ns.length <= 3 ? ns.join('، ') : `${ns.length} موظفين`;
}
function pickPeople() {
  const D = S.dash, cur = new Set(D.who === '__list' ? D.list || [] : D.who ? [D.who] : []);
  modal(`<h2>${ICON.team}<span>اختار الموظفين</span></h2>
    <p class="hint" style="margin-top:0">المؤشرات والطباعة والتصدير تطلع للموظفين اللي تختارهم مع بعض.</p>
    <div class="row" style="gap:8px;margin:6px 0 10px"><button type="button" class="btn sm ghost" id="ppAll">اختار الكل</button><button type="button" class="btn sm ghost" id="ppNone">شيل الكل</button></div>
    <div class="stack pp-list" style="gap:8px;max-height:46vh;overflow:auto;padding:2px">${S.profiles.map(x => `<label class="check"><input type="checkbox" value="${x.id}" ${cur.has(x.id) ? 'checked' : ''}><span class="box"></span>${esc(x.full_name || x.email)}</label>`).join('')}</div>
    <div class="foot"><span class="hint" id="ppN"></span><span class="grow"></span><button type="button" class="btn ghost" id="ppX">إلغاء</button><button type="button" class="btn primary" id="ppOk">عرض المؤشرات</button></div>`, (bg, close) => {
    const boxes = () => [...bg.querySelectorAll('.pp-list input')];
    const count = () => { $('#ppN', bg).textContent = `${boxes().filter(b => b.checked).length} من ${boxes().length}`; };
    bg.querySelectorAll('.pp-list input').forEach(b => b.onchange = count); count();
    $('#ppAll', bg).onclick = () => { boxes().forEach(b => b.checked = true); count(); };
    $('#ppNone', bg).onclick = () => { boxes().forEach(b => b.checked = false); count(); };
    $('#ppX', bg).onclick = () => { close(); pageDash(); };
    $('#ppOk', bg).onclick = () => {
      const ids = boxes().filter(b => b.checked).map(b => b.value);
      if (!ids.length) { toast('اختار موظف واحد على الأقل', 1); return; }
      if (ids.length === S.profiles.length) { D.who = ''; D.list = []; }
      else if (ids.length === 1) { D.who = ids[0]; D.list = []; }
      else { D.who = '__list'; D.list = ids; }
      close(); pageDash();
    };
  });
}

// ---------- engine (same rules as the Excel file) ----------
function typeOf(name) { return S.types.find(t => t.name === name); }
function weightOf(t) { if (num(t.manual_weight) > 0) return num(t.manual_weight); const ty = typeOf(t.type_name); return ty ? num(ty.weight) : 1; }
function durOf(t) { const ty = typeOf(t.type_name); const base = ty ? num(ty.duration) : weightOf(t); return Math.max(1, Math.ceil(Math.max(base, num(t.manual_weight)))); }
function addWorkdays(startISO, n) { let d = addDays(parse(startISO), -1); let c = 0; while (c < n) { d = addDays(d, 1); if (!isWeekend(d)) c++; } return iso(d); }
function cutoffISO(endISO) { const t = todayISO(); return endISO < t ? endISO : t; }

// التقاطع بين المهام: لو استلم الموظف مهمة جديدة وهو شغال في مهمة قبلها، معناها الجديدة صارت أهم ووقف القديمة مؤقتا
// فأيام العمل اللي راحت في المهام اللي جات بعدها (خلال فترة القديمة) تنضاف لمدتها وما تنحسب عليها تأخير
function busyEndOf(o, today) {
  if (o.done_date) return o.done_date;
  const b = addWorkdays(o.received_date, durOf(o));
  return b < today ? b : today;
}
function pauseDays(t, mine, today) {
  const tEnd = t.done_date || today;
  const days = new Set();
  for (const o of mine) {
    if (o === t || (t.id && o.id === t.id) || o.received_date > tEnd || o.received_date < t.received_date) continue;
    let e = busyEndOf(o, today);
    // نفس يوم الاستلام: تنحسب بس لو خلصت قبلها، يعني اشتغل عليها أول
    if (o.received_date === t.received_date && e >= tEnd) continue;
    if (e > tEnd) e = tEnd;
    for (let d = parse(o.received_date), end = parse(e); d <= end; d = addDays(d, 1)) if (!isWeekend(d)) days.add(iso(d));
  }
  return days.size;
}
function dueOf(t, mine) {
  const w = weightOf(t), dur = durOf(t);
  const base = addWorkdays(t.received_date, dur);
  const bound = t.done_date && t.done_date < base ? t.done_date : base;
  let ext = 0;
  for (const o of mine) { if (o !== t && !(t.id && o.id === t.id) && o.received_date >= t.received_date && o.received_date <= bound) ext += weightOf(o); }
  ext = Math.min(dur, ext);
  const pause = pauseDays(t, mine, todayISO());
  const add = Math.max(Math.ceil(ext), pause);
  return { w, dur, ext, pause, add, due: addWorkdays(t.received_date, dur + add) };
}
function computeAll(list) {
  list = list || S.tasks;
  const byUser = {};
  for (const t of list) (byUser[t.user_id] ||= []).push(t);
  for (const t of list) {
    const r = dueOf(t, byUser[t.user_id]);
    t._w = r.w; t._dur = r.dur; t._ext = r.ext; t._pause = r.pause; t._add = r.add; t._due = r.due;
  }
}
// المهمة المستمرة: الموظف أكد إن المشروع لسه شغال، تفضل جارية 30 يوم من تاريخ التأكيد وبعدها ينسأل تاني
const ONGOING_DAYS = 30;
function isOngoing(t, cut) {
  if (!t.ongoing_at || t.done_date) return false;
  const c = cut || todayISO();
  return c >= t.ongoing_at && c <= iso(addDays(parse(t.ongoing_at), ONGOING_DAYS));
}
function statusAt(t, cut) {
  if (t.done_date && t.done_date <= cut) return 'done';
  if (t.stop_reason) return 'stop';
  if (isOngoing(t, cut)) return 'run';
  if (cut > t._due) return 'late';
  return 'run';
}
function visStatus(t, cut) {
  const st = statusAt(t, cut);
  if (st === 'run' && !isOngoing(t, cut) && workdaysLeft(cut, t._due) <= 2) return 'near';
  return st;
}
const ST = {
  done: { label: 'منجزة', c: 'var(--ok)' }, run: { label: 'جارية ضمن المدة', c: 'var(--run)' },
  near: { label: 'قاربت على الانتهاء', c: 'var(--near)' }, late: { label: 'متأخرة', c: 'var(--late)' }, stop: { label: 'متوقفة لسبب خارجي', c: 'var(--stop)' },
};
// نوع العمل: إعداد، أو مراجعة وتنقسم لغوية (أخطاء إملائية ومشاكل تنسيق) وفنية، أو تطوير
const KINDS = ['إعداد', 'مراجعة لغوية', 'مراجعة فنية', 'تطوير'];
const KIND_C = { 'إعداد': 'var(--neon)', 'مراجعة لغوية': 'var(--near)', 'مراجعة فنية': 'var(--neon2)', 'تطوير': 'var(--ok)' };
function kindOf(t) { return KINDS.includes(t.work_kind) ? t.work_kind : ''; }
function kindPill(t) { const k = kindOf(t); return k ? `<span class="pill" style="color:${KIND_C[k]};border-color:${KIND_C[k]}">${k}</span>` : ''; }
function kindSelect(id, val, all) { return `<select class="inp" id="${id}" style="max-width:190px"><option value="">${all}</option>${KINDS.map(k => `<option ${val === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`; }
function inPeriod(t, s, e) { return t.received_date <= e && (!t.done_date || t.done_date >= s); }

function periodRange(p) {
  if (p.kind === 'custom') { const f = p.from || todayISO(), t = p.to && p.to >= f ? p.to : f; return { s: f, e: t, label: `من ${fmt(f)} إلى ${fmt(t)}` }; }
  const a = parse(p.anchor);
  if (p.kind === 'week') { const s = addDays(a, -a.getDay()); return { s: iso(s), e: iso(addDays(s, 4)), label: `الأسبوع من ${fmt(s)} إلى ${fmt(addDays(s, 4))}` }; }
  if (p.kind === 'month') { const s = new Date(a.getFullYear(), a.getMonth(), 1); const e = new Date(a.getFullYear(), a.getMonth() + 1, 0); return { s: iso(s), e: iso(e), label: `${MONTHS[a.getMonth()]} ${a.getFullYear()}` }; }
  if (p.kind === 'quarter') { const q = Math.floor(a.getMonth() / 3); const s = new Date(a.getFullYear(), q * 3, 1); const e = new Date(a.getFullYear(), q * 3 + 3, 0); return { s: iso(s), e: iso(e), label: `الربع ${['الأول', 'الثاني', 'الثالث', 'الرابع'][q]} ${a.getFullYear()}` }; }
  return { s: `${a.getFullYear()}-01-01`, e: `${a.getFullYear()}-12-31`, label: `سنة ${a.getFullYear()}` };
}
function shiftPeriod(dir) {
  if (S.period.kind === 'custom') {
    const p = periodRange(S.period); const n = Math.round((parse(p.e) - parse(p.s)) / 864e5) + 1;
    S.period.from = iso(addDays(parse(p.s), n * dir)); S.period.to = iso(addDays(parse(p.e), n * dir)); return;
  }
  const a = parse(S.period.anchor); const k = S.period.kind;
  if (k === 'week') a.setDate(a.getDate() + 7 * dir);
  else if (k === 'month') a.setMonth(a.getMonth() + dir, 1);
  else if (k === 'quarter') a.setMonth(a.getMonth() + 3 * dir, 1);
  else a.setFullYear(a.getFullYear() + dir);
  S.period.anchor = iso(a);
}

function stats(tasks, s, e) {
  const cut = cutoffISO(e);
  const r = { count: 0, assigned: 0, done: 0, run: 0, late: 0, stop: 0, doneN: 0, onTime: 0, lateN: 0, stopN: 0 };
  for (const t of tasks) {
    if (!inPeriod(t, s, e)) continue;
    const st = statusAt(t, cut);
    r.count++; r.assigned += t._w; r[st] += t._w;
    if (st === 'done') { r.doneN++; if (t.done_date <= t._due) r.onTime++; }
    if (st === 'late') r.lateN++;
    if (st === 'stop') r.stopN++;
  }
  r.rate = (r.done + r.late) > 0 ? r.done / (r.done + r.late) : null;
  r.ontimeRate = r.doneN > 0 ? r.onTime / r.doneN : null;
  return r;
}
function nameOf(uid) { const p = S.profiles.find(p => p.id === uid); return p ? (p.full_name || p.email) : ''; }

// ---------- chart helpers ----------
function attachTips(root) {
  const tip = $('#tip');
  root.querySelectorAll('[data-tip]').forEach(el => {
    el.addEventListener('mousemove', e => { tip.textContent = el.dataset.tip; tip.classList.remove('hidden'); tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; });
    el.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  });
}
const SERIES = [['done', 'المنجز', '--ok'], ['run', 'جارية ضمن المدة', '--run'], ['late', 'متأخرة', '--late'], ['stop', 'متوقفة', '--stop']];
function stackedBars(rows) {
  const W = 760, H = 280, pl = 36, pb = 46, pt = 14;
  const max = Math.max(1, ...rows.map(r => r.done + r.run + r.late + r.stop));
  const step = Math.ceil(max / 4) || 1; const top = step * 4;
  const bw = Math.min(54, (W - pl - 20) / Math.max(rows.length, 1) * 0.55);
  const gap = (W - pl - 20) / Math.max(rows.length, 1);
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = pt + (H - pt - pb) * (1 - i / 4); g += `<line x1="${pl}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-dasharray="3 5"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end">${step * i}</text>`; }
  rows.forEach((r, i) => {
    const x = W - 10 - gap * (i + 0.5) - bw / 2; let y = H - pb;
    for (const [k, lab, c] of SERIES) {
      const h = (H - pt - pb) * r[k] / top; if (h <= 0) continue; y -= h;
      g += `<rect class="bar" x="${x}" y="${y}" width="${bw}" height="${h}" rx="4" fill="var(${c})" style="filter:drop-shadow(0 0 6px var(${c}))" data-tip="${esc(r.name)}: ${lab} ${r1(r[k])}"/>`;
    }
    const nm = r.name.length > 14 ? r.name.slice(0, 13) + '..' : r.name;
    g += `<text x="${x + bw / 2}" y="${H - pb + 18}" text-anchor="middle">${esc(nm)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg><div class="legend">${SERIES.map(([k, l, c]) => `<span><i style="--c:var(${c})"></i>${l}</span>`).join('')}</div>`;
}
function donut(r) {
  const segs = SERIES.map(([k, l, c]) => ({ v: r[k], l, c })); const tot = segs.reduce((a, b) => a + b.v, 0);
  const R = 70, C = 2 * Math.PI * R; let off = 0; let g = '';
  if (tot === 0) g = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--line)" stroke-width="22"/>`;
  for (const s of segs) { if (!s.v) continue; const len = C * s.v / tot; g += `<circle cx="100" cy="100" r="${R}" fill="none" stroke="var(${s.c})" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)" style="filter:drop-shadow(0 0 6px var(${s.c}))" data-tip="${s.l}: ${r1(s.v)} (${Math.round(s.v / tot * 100)}%)"/>`; off += len; }
  g += `<text x="100" y="96" text-anchor="middle" style="font-size:26px;font-weight:700;fill:var(--text)">${r1(tot)}</text><text x="100" y="120" text-anchor="middle">الوزن المسند</text>`;
  return `<svg viewBox="0 0 200 200" style="max-width:240px;margin:auto">${g}</svg><div class="legend" style="justify-content:center">${SERIES.map(([k, l, c]) => `<span><i style="--c:var(${c})"></i>${l}</span>`).join('')}</div>`;
}
function monthBars(vals) {
  const W = 760, H = 220, pl = 36, pb = 34, pt = 12; const max = Math.max(1, ...vals); const step = Math.ceil(max / 4) || 1; const top = step * 4;
  const gap = (W - pl - 20) / 12; const bw = gap * 0.55; let g = '';
  for (let i = 0; i <= 4; i++) { const y = pt + (H - pt - pb) * (1 - i / 4); g += `<line x1="${pl}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-dasharray="3 5"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end">${step * i}</text>`; }
  vals.forEach((v, i) => { const x = W - 10 - gap * (i + 0.5) - bw / 2; const h = (H - pt - pb) * v / top; g += `<rect class="bar" x="${x}" y="${H - pb - h}" width="${bw}" height="${Math.max(h, 0)}" rx="4" fill="url(#mg)" data-tip="${MONTHS[i]}: ${r1(v)}"/><text x="${x + bw / 2}" y="${H - pb + 18}" text-anchor="middle">${MONTHS[i]}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="mg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="var(--neon2)"/><stop offset="1" stop-color="var(--neon)"/></linearGradient></defs>${g}</svg>`;
}

// ---------- rendering ----------
const NAV = [
  ['today', 'اليوم', 'home'], ['tasks', 'المهام', 'list'], ['upload', 'رفع ملف المنجزات', 'upload'], ['email', 'الإيميل', 'mail'],
  ['dash', 'المؤشرات', 'chart'], ['weights', 'الأوزان والفريق', 'scale', true], ['settings', 'الإعدادات', 'gear'],
];
function render() {
  const root = $('#root');
  if (!CFG.supabaseUrl) { root.innerHTML = `<div class="auth"><div class="box"><div class="logo">${rasdMark()}<h1>منصة رصد</h1></div><p class="hint">التطبيق غير مربوط بقاعدة البيانات. تواصل مع مدير الفريق.</p></div></div>`; return; }
  if (!session) return renderAuth();
  if (S.mfa) return renderMfa();
  if (!S.me) { root.innerHTML = `<div class="auth"><div class="box" style="text-align:center"><div class="logo">${rasdMark()}<h1>منصة رصد</h1></div><span class="spin"></span></div></div>`; return; }
  const sugCount = S.sugs.length;
  const today = new Date();
  root.innerHTML = `<div class="shell">
    <aside class="side">
      <div class="brand">${rasdMark()}<div><b>رصد</b><small>منصة ذكية لمتابعة أعمال الفريق</small>${CFG.uiVersion || CFG.version ? `<small class="ver" title="${esc(CFG.version ? 'البرنامج ' + CFG.version : '')}" style="display:block;opacity:.7;margin-top:2px;font-variant-numeric:tabular-nums">الإصدار ${esc(CFG.uiVersion || CFG.version)}</small>` : ''}</div></div>
      <div class="client"><img class="corp-l" src="sdrpy.png" alt="البرنامج السعودي لتنمية وإعمار اليمن"><img class="corp-d" src="sdrpy_dark.png" alt="البرنامج السعودي لتنمية وإعمار اليمن"></div>
      ${NAV.filter(n => (!n[3] || isManager()) && !(n[0] === 'upload' && S.viewer)).map(([k, l, i]) => `<div class="nav ${S.page === k ? 'on' : ''}" data-go="${k}">${ICON[i]}<span>${l}</span>${k === 'email' && sugCount ? `<span class="badge">${sugCount}</span>` : ''}</div>`).join('')}
      <div class="spacer"></div>
      <div class="me"><div class="avatar">${esc((S.me.full_name || S.me.email || '?').replace(/^(م|د)\.\s*/, '').trim().charAt(0))}</div><div><b>${esc(S.me.full_name || S.me.email)}</b><small>${S.isAdmin ? 'الأدمن' : isManager() ? 'مدير الفريق' : 'موظف'}</small></div></div>
      <div class="maker"><img class="corp-l" src="amr.png" alt="مجموعة العمرو للاستشارات الهندسية"><img class="corp-d" src="amr_dark.png" alt="مجموعة العمرو للاستشارات الهندسية"></div>
    </aside>
    <main class="main">
      <div class="top"><h1 id="pageTitle"></h1><span class="date">${DAYS[today.getDay()]} ${fmt(today)}</span><span class="grow"></span>
        ${S.settings.emailConnected ? `<button class="btn ghost" id="mailSyncBtn" title="مزامنة الإيميل الآن" ${S.emailBusy ? 'disabled' : ''}>${S.emailBusy ? '<span class="spin"></span>' : ICON.msync}</button>` : ''}
        <button class="btn ghost bellbtn" id="bellBtn" title="التنبيهات">${ICON.bell}<span class="nbadge hidden" id="bellBadge">0</span></button>
        <button class="btn ghost" id="themeBtn" title="تغيير الثيم">${ICON[{ dark: 'sun', light: 'moon', sdr: 'tri3' }[curTheme()]]}</button>
        <button class="btn" id="refreshBtn" title="تحديث البيانات">${ICON.sync}</button>
        <button class="btn primary" id="addBtn">${ICON.plus}مهمة جديدة <kbd style="color:inherit;border-color:currentColor;opacity:.6">N</kbd></button></div>
      <div class="content"><div class="page" id="page"></div></div>
    </main></div>`;
  root.querySelectorAll('[data-go]').forEach(el => el.onclick = () => { S.page = el.dataset.go; render(); });
  $('#addBtn').onclick = () => openTask(null);
  $('#refreshBtn').onclick = async () => { $('#refreshBtn').innerHTML = '<span class="spin"></span>'; try { await loadAll(); toast('تم تحديث البيانات'); } catch (e) { toast(e.message, 1); } render(); };
  $('#bellBtn').onclick = toggleBell;
  if ($('#mailSyncBtn')) $('#mailSyncBtn').onclick = () => autoSync(true);
  $('#themeBtn').onclick = () => { const i = THEMES.findIndex(t => t[0] === curTheme()); setTheme(THEMES[(i + 1) % THEMES.length][0]); };
  const pages = { today: pageToday, tasks: pageTasks, upload: window.pageUpload, email: pageEmail, dash: pageDash, weights: pageWeights, settings: pageSettings };
  (pages[S.page] || pageToday)();
  refreshNotes();
}
function setTitle(t) { $('#pageTitle').textContent = t; }
const THEMES = [['dark', 'نيون داكن'], ['sdr', 'السلماني'], ['light', 'نيون فاتح']];
function curTheme() { return THEMES.some(t => t[0] === S.settings.theme) ? S.settings.theme : 'dark'; }
function applyTheme() {
  const th = curTheme(); document.body.classList.toggle('light', th === 'light'); document.body.classList.toggle('sdr', th === 'sdr');
  // لون شريط النافذة فوق يمشي مع الثيم بدل الأزرق الثابت
  let m = document.querySelector('meta[name="theme-color"]');
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
  m.content = { dark: '#050b18', sdr: '#0a2d28', light: '#eef6ff' }[th] || '#050b18';
}
function setTheme(th) { S.settings.theme = th; applyTheme(); local('/api/settings', { theme: th }); if (session && S.me) render(); }

function lastUnit() {
  const mine = S.tasks.filter(t => t.user_id === (S.me && S.me.id) && t.unit).sort((a, b) => String(b.created_at || b.received_date).localeCompare(String(a.created_at || a.received_date)));
  if (mine.length && S.units.some(u => u.name === mine[0].unit)) return mine[0].unit;
  return (S.units[0] && S.units[0].name) || '';
}

let RL_N = 0;
function rasdMark(cls) {
  const u = 'rl' + (++RL_N);
  return `<svg class="rl play ${cls || ''}" viewBox="0 0 256 256" role="img" aria-label="رصد">
  <defs>
    <linearGradient id="${u}b" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" style="stop-color:var(--rl-b1,#133C72)"/><stop offset="1" style="stop-color:var(--rl-b2,#06122A)"/></linearGradient>
    <linearGradient id="${u}l" x1="0" y1="1" x2="1" y2="0"><stop offset="0" style="stop-color:var(--rl-l1,#4F7BFF)"/><stop offset="1" style="stop-color:var(--rl-l2,#5FEAFF)"/></linearGradient>
    <radialGradient id="${u}h" cx=".5" cy=".5" r=".5"><stop offset="0" style="stop-color:var(--rl-st,#5BD08A)" stop-opacity=".4"/><stop offset="1" style="stop-color:var(--rl-st,#5BD08A)" stop-opacity="0"/></radialGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="60" fill="url(#${u}b)"/>
  <rect x="9" y="9" width="238" height="238" rx="59" fill="none" style="stroke:var(--rl-ring,#7DF0FF)" stroke-opacity=".22" stroke-width="2"/>
  <path class="arc" d="M40 214 A170 170 0 0 1 214 40" fill="none" style="stroke:var(--rl-ring,#7DF0FF)" stroke-opacity=".14" stroke-width="2"/>
  <path class="arc a2" d="M40 176 A132 132 0 0 1 176 40" fill="none" style="stroke:var(--rl-ring,#7DF0FF)" stroke-opacity=".08" stroke-width="2"/>
  <circle class="halo" cx="190" cy="78" r="46" fill="url(#${u}h)"/>
  <polyline class="ln" points="62,182 104,138 144,156 190,78" fill="none" stroke="url(#${u}l)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <g class="n n1"><circle cx="62" cy="182" r="11" style="fill:var(--rl-n1,#4F7BFF)"/><circle cx="62" cy="182" r="4" style="fill:var(--rl-core,#06122A)"/></g>
  <g class="n n2"><circle cx="104" cy="138" r="12" style="fill:var(--rl-n2,#45A8FF)"/><circle cx="104" cy="138" r="4.4" style="fill:var(--rl-core,#06122A)"/></g>
  <g class="n n3"><circle cx="144" cy="156" r="12" style="fill:var(--rl-n3,#52CDFF)"/><circle cx="144" cy="156" r="4.4" style="fill:var(--rl-core,#06122A)"/></g>
  <path class="st" d="M190 46 C192.5 68 198 73.5 222 78 C198 82.5 192.5 88 190 110 C187.5 88 182 82.5 158 78 C182 73.5 187.5 68 190 46 Z" style="fill:var(--rl-st,#5BD08A)"/>
  <circle class="tw" cx="210" cy="140" r="3" style="fill:var(--rl-dot,#BDF6FF)"/><circle class="tw t2" cx="120" cy="64" r="2.4" style="fill:var(--rl-dot,#BDF6FF)"/><circle class="tw t3" cx="72" cy="96" r="2" style="fill:var(--rl-dot,#BDF6FF)"/>
</svg>`;
}
function replayMark(el) { el.classList.remove('play'); void el.getBoundingClientRect(); el.classList.add('play'); }
document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('svg.rl'); if (el && !el.contains(e.relatedTarget)) replayMark(el); });
document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('svg.rl'); if (el) replayMark(el); });
// ---------- auth ----------
function renderAuth(mode = 'login') {
  $('#root').innerHTML = `<div class="auth"><div class="auth-wm" aria-hidden="true"><img class="corp-l" src="sd_emblem.png" alt=""><img class="corp-d" src="sd_emblem_dark.png" alt=""></div><div class="box">
    <div class="logo">${rasdMark()}<h1>منصة رصد</h1><span class="hint">${mode === 'login' ? 'سجل دخولك بإيميلك' : 'حساب جديد'}</span></div>
    <form class="stack" id="authForm" autocomplete="on">
      ${mode === 'signup' ? `<div class="field"><label>الاسم كما يظهر في التقارير</label><input class="inp" id="aName" placeholder="مثال: م. ولاء علي" required></div>` : ''}
      <div class="field"><label>الإيميل</label><input class="inp" id="aEmail" type="email" dir="ltr" placeholder="name@amrgroup.com.sa" required></div>
      <div class="field"><label>كلمة المرور</label><input class="inp" id="aPass" type="password" dir="ltr" required minlength="6"></div>
      <label class="check"><input type="checkbox" id="aRem" ${remembers() ? 'checked' : ''}><span class="box"></span>تذكرني على هذا الجهاز</label>
      <div class="err-msg" id="aErr"></div>
      <button class="btn primary" style="justify-content:center;padding:12px" id="aBtn">${mode === 'login' ? 'دخول' : 'إنشاء الحساب'}</button>
      <div style="text-align:center" class="hint">${mode === 'login' ? 'أول مرة؟ <a class="link" id="aSwitch">أنشئ حساب</a>' : 'عندك حساب؟ <a class="link" id="aSwitch">سجل دخول</a>'}</div>
    </form><div class="maker"><img class="corp-l" src="amr.png" alt="مجموعة العمرو للاستشارات الهندسية"><img class="corp-d" src="amr_dark.png" alt="مجموعة العمرو للاستشارات الهندسية"></div></div></div>`;
  $('#aSwitch').onclick = () => renderAuth(mode === 'login' ? 'signup' : 'login');
  const last = ((S.settings || {}).extra || {}).lastEmail;
  if (last && mode === 'login') { $('#aEmail').value = last; setTimeout(() => $('#aPass').focus(), 50); }
  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    const email = $('#aEmail').value.trim().toLowerCase(), password = $('#aPass').value;
    const rem = $('#aRem').checked ? '1' : '0';
    S.settings.extra = Object.assign({}, S.settings.extra, { remember: rem, lastEmail: rem === '1' ? email : '' });
    local('/api/settings', { extra: { remember: rem, lastEmail: rem === '1' ? email : '' } }).catch(() => {});
    $('#aErr').textContent = ''; $('#aBtn').disabled = true; $('#aBtn').innerHTML = '<span class="spin"></span>';
    try {
      if (mode === 'signup') {
        const j = await sbRaw('/auth/v1/signup', { method: 'POST', auth: false, body: { email, password, data: { full_name: $('#aName').value.trim(), unit: 'وحدة الدراسات والتصاميم' } } });
        if (!j.access_token) { $('#aErr').style.color = 'var(--ok)'; $('#aErr').textContent = 'تم إنشاء الحساب. افتح رسالة التأكيد في إيميلك وبعدها سجل دخول.'; $('#aBtn').disabled = false; $('#aBtn').textContent = 'إنشاء الحساب'; return; }
        saveSession(withExpiry(j));
      } else {
        const j = await sbRaw('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: { email, password } });
        saveSession(withExpiry(j));
      }
      const f = await needsMfa();
      if (f) { S.mfa = f; return renderMfa(); }
      await afterLogin();
    } catch (err) { $('#aErr').style.color = ''; $('#aErr').textContent = err.message; $('#aBtn').disabled = false; $('#aBtn').textContent = mode === 'login' ? 'دخول' : 'إنشاء الحساب'; }
  };
}
function withExpiry(j) { if (!j.expires_at && j.expires_in) j.expires_at = Math.floor(Date.now() / 1000) + j.expires_in; return j; }
async function afterLogin() {
  S.me = null; render();
  try { await loadAll(); await checkRelease(); } catch (e) { toast(e.message, 1); }
  render();
  autoSync(false);
}
async function signOut() {
  try { await sbRaw('/auth/v1/logout', { method: 'POST' }); } catch (e) { }
  saveSession(null); S.me = null; S.mfa = null; S.tasks = []; S.sugs = []; render();
}

// ---------- pages ----------
function taskCard(t, cut) {
  const st = statusAt(t, cut); const s = ST[visStatus(t, cut)];
  const days = Math.max(1, workdaysBetween(t.received_date, t._due));
  const passed = Math.min(days, Math.max(0, workdaysBetween(t.received_date, cut < t._due ? cut : t._due)));
  const prog = st === 'done' ? 100 : Math.round(passed / days * 100);
  return `<div class="task" style="--sc:${s.c}" data-open="${t.id}">
    <div class="t1">${esc(t.project)}</div>
    <div class="t2">${esc(t.type_name)}${t.description ? ' . ' + esc(t.description) : ''}</div>
    <div class="meta"><span class="pill st">${s.label}</span><span class="pill w">الوزن ${r1(t._w)}</span>${kindPill(t)}<span class="pill">الاستحقاق ${fmt(t._due)}</span>${t.urgent ? '<span class="pill" style="color:var(--late);border-color:var(--late)">عاجلة</span>' : ''}${isManager() && t.user_id !== S.me.id ? `<span class="pill">${esc(nameOf(t.user_id))}</span>` : ''}</div>
    <div class="prog"><i style="width:${prog}%"></i></div>
    ${st !== 'done' && t.user_id === S.me.id ? `<div class="acts"><button class="btn sm" data-log="${t.id}">${ICON.note}سجل شغل اليوم</button><button class="btn sm" data-done="${t.id}">${ICON.done}تم الإنجاز</button></div>` : ''}
  </div>`;
}
function workdaysBetween(a, b) { let d = parse(a), e = parse(b), n = 0; while (d <= e) { if (!isWeekend(d)) n++; d = addDays(d, 1); } return n; }
function bindCards(root) {
  root.querySelectorAll('[data-open]').forEach(el => el.onclick = e => { if (e.target.closest('button')) return; openTask(S.tasks.find(t => t.id === el.dataset.open)); });
  root.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => { b.disabled = true; try { await rest.update('tasks', b.dataset.done, { done_date: todayISO() }); await loadTasks(); toast('تم تسجيل الإنجاز'); render(); } catch (e) { toast(e.message, 1); b.disabled = false; } });
  root.querySelectorAll('[data-log]').forEach(b => b.onclick = () => quickLog(S.tasks.find(t => t.id === b.dataset.log)));
}

function pageToday() {
  setTitle('اليوم');
  const cut = todayISO();
  const mine = S.tasks.filter(t => t.user_id === S.me.id);
  const open = mine.filter(t => statusAt(t, cut) !== 'done').sort((a, b) => a._due.localeCompare(b._due));
  const doneToday = mine.filter(t => t.done_date === cut);
  const wk = periodRange({ kind: 'week', anchor: cut }); const ws = stats(mine, wk.s, wk.e);
  $('#page').innerHTML = `
    <div class="kpis">
      <div class="kpi" style="--c:var(--run)"><small>مهام مفتوحة</small><b>${open.length}</b><span>${open.filter(t => statusAt(t, cut) === 'late').length} منها متأخرة</span></div>
      <div class="kpi" style="--c:var(--ok)"><small>منجز هالأسبوع بالوزن</small><b>${r1(ws.done)}</b><span>من ${r1(ws.assigned)} مسند</span></div>
      <div class="kpi" style="--c:var(--neon)"><small>نسبة الإنجاز هالأسبوع</small><b>${ws.rate === null ? '-' : pct(ws.rate)}</b><span>الجارية ضمن المدة ما تنحسب</span></div>
      <div class="kpi" style="--c:var(--stop)"><small>مقترحات من الإيميل</small><b>${S.sugs.length}</b><span>${S.settings.emailConnected ? 'الإيميل مربوط' : 'الإيميل غير مربوط'}</span></div>
    </div>
    <div class="card"><h3>شغلك المفتوح<span class="grow"></span><span class="hint">مرتب حسب أقرب موعد</span></h3>
      ${open.length ? `<div class="tasks">${open.map(t => taskCard(t, cut)).join('')}</div>` : `<div class="empty">${ICON.inbox}<div>ما عندك مهام مفتوحة. أضف مهمة جديدة أو اسحب من الإيميل.</div></div>`}
    </div>
    ${doneToday.length ? `<div class="card" style="margin-top:16px"><h3>خلصت اليوم</h3><div class="tasks">${doneToday.map(t => taskCard(t, cut)).join('')}</div></div>` : ''}`;
  bindCards($('#page'));
}

function pageTasks() {
  setTitle('المهام');
  const cut = todayISO();
  const f = S.filter;
  const team = canTeam();
  const people = team ? S.profiles : [];
  if (f.who && !people.some(p => p.id === f.who)) f.who = '';
  let rows = (team ? teamTasks() : S.tasks).filter(t => {
    if (f.who && t.user_id !== f.who) return false;
    if (f.kind && kindOf(t) !== f.kind) return false;
    if (f.status && (f.status === 'near' ? visStatus(t, cut) : statusAt(t, cut)) !== f.status) return false;
    if (f.q) { const q = f.q.toLowerCase(); if (![t.project, t.entity, t.type_name, t.description, t.notes, nameOf(t.user_id)].join(' ').toLowerCase().includes(q)) return false; }
    return true;
  });
  $('#page').innerHTML = `<div class="card">
    <div class="row" style="margin-bottom:14px">
      <input class="inp" id="fq" style="max-width:320px" placeholder="بحث في المشاريع والمهام" value="${esc(f.q)}">
      <select class="inp" id="fs" style="max-width:200px"><option value="">كل الحالات</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      ${people.length ? `<select class="inp" id="fw" style="max-width:220px"><option value="">كل الموظفين</option>${people.map(p => `<option value="${p.id}" ${f.who === p.id ? 'selected' : ''}>${esc(p.full_name || p.email)}</option>`).join('')}</select>` : ''}
      ${kindSelect('fk', f.kind, 'كل أنواع العمل')}
      <span class="grow" style="flex:1"></span><span class="hint">${rows.length} مهمة</span>
    </div>
    <div class="tblwrap"><table class="tbl"><thead><tr>
      ${team ? '<th>الموظف</th>' : ''}<th>المشروع</th><th>نوع المهمة</th><th>نوع العمل</th><th>الاستلام</th><th>الاستحقاق</th><th>الإنجاز</th><th>الوزن</th><th>الحالة</th></tr></thead>
      <tbody>${rows.map(t => { const st = statusAt(t, cut); return `<tr class="click" data-open="${t.id}">
        ${team ? `<td>${esc(nameOf(t.user_id))}</td>` : ''}<td><b>${esc(t.project)}</b>${t.entity ? `<div class="hint">${esc(t.entity)}</div>` : ''}${t.source === 'email' ? ' <span class="pill" style="font-size:10.5px">من الإيميل</span>' : ''}</td><td>${esc(t.type_name)}</td><td>${kindPill(t) || '<span class="hint">غير محدد</span>'}</td>
        <td class="num">${fmt(t.received_date)}</td><td class="num">${fmt(t._due)}</td><td class="num">${fmt(t.done_date)}</td><td class="num">${r1(t._w)}</td>
        <td style="--sc:${ST[visStatus(t, cut)].c}"><span class="dot"></span>${ST[visStatus(t, cut)].label}</td></tr>`; }).join('') || `<tr><td colspan="9"><div class="empty">ما فيه مهام بهالفلتر</div></td></tr>`}</tbody></table></div></div>`;
  let tmr;
  $('#fq').oninput = e => { clearTimeout(tmr); tmr = setTimeout(() => { f.q = e.target.value; pageTasks(); const i = $('#fq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $('#fs').onchange = e => { f.status = e.target.value; pageTasks(); };
  if ($('#fw')) $('#fw').onchange = e => { f.who = e.target.value; pageTasks(); };
  $('#fk').onchange = e => { f.kind = e.target.value; pageTasks(); };
  $('#page').querySelectorAll('tr[data-open]').forEach(tr => tr.onclick = () => openTask(teamTasks().find(t => t.id === tr.dataset.open) || S.tasks.find(t => t.id === tr.dataset.open)));
}

function pageDash() {
  setTitle('المؤشرات');
  const p = periodRange(S.period); const cut = cutoffISO(p.e);
  const D = S.dash;
  if (D.who === '__list') { D.list = (D.list || []).filter(id => S.profiles.some(x => x.id === id)); if (!D.list.length) D.who = ''; }
  else if (D.who && !S.profiles.some(x => x.id === D.who)) D.who = '';
  const scope = dashScope();
  const all = stats(scope, p.s, p.e);
  const people = dashPeople();
  const rows = people.map(pr => { const r = stats(scope.filter(t => t.user_id === pr.id), p.s, p.e); r.name = pr.full_name || pr.email; r.id = pr.id; return r; });
  const year = parse(S.period.anchor).getFullYear();
  const monthly = MONTHS.map((_, m) => scope.filter(t => t.done_date && parse(t.done_date).getFullYear() === year && parse(t.done_date).getMonth() === m).reduce((a, t) => a + t._w, 0));
  const units = {}; for (const t of scope) { if (!inPeriod(t, p.s, p.e)) continue; const st = statusAt(t, cut); const u = units[t.unit] ||= { name: t.unit, count: 0, assigned: 0, done: 0, run: 0, late: 0, stop: 0 }; u.count++; u.assigned += t._w; u[st] += t._w; }
  $('#page').innerHTML = `
    <div class="row" style="margin-bottom:16px">
      <div class="seg" id="kinds">${[['week', 'أسبوعي'], ['month', 'شهري'], ['quarter', 'ربع سنوي'], ['year', 'سنوي'], ['custom', 'فترة مخصصة']].map(([k, l]) => `<button data-k="${k}" class="${S.period.kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="btn sm" id="pPrev">${ICON.prev}</button>${S.period.kind === 'custom' ? `<span class="range"><label>من</label><input type="date" class="inp" id="pFrom" value="${p.s}"><label>إلى</label><input type="date" class="inp" id="pTo" value="${p.e}"></span>` : `<b style="min-width:230px;text-align:center">${p.label}</b>`}<button class="btn sm" id="pNext">${ICON.next}</button>
      <button class="btn sm ghost" id="pNow">الحالي</button><span style="flex:1"></span>
      <span class="hint">تاريخ القياس ${fmt(cut)}</span><button class="btn sm" id="prt">${ICON.print}طباعة</button><button class="btn sm" id="exp">${ICON.export}تصدير Excel</button>
    </div>
    <div class="row dfilt" style="margin:-4px 0 16px">
      ${canTeam() ? `<select class="inp" id="dWho" style="max-width:240px"><option value="">كل الموظفين</option>${S.profiles.map(x => `<option value="${x.id}" ${D.who === x.id ? 'selected' : ''}>${esc(x.full_name || x.email)}</option>`).join('')}<option value="__list" ${D.who === '__list' ? 'selected' : ''}>${D.who === '__list' ? esc('قائمة: ' + whoLabel()) : 'اختيار عدة موظفين'}</option></select>` : ''}
      ${kindSelect('dKind', D.kind, 'كل أنواع العمل')}
      ${D.who || D.kind ? `<span class="pill">${esc([whoLabel(), D.kind].filter(Boolean).join('، '))}</span><button class="btn sm ghost" id="dClr">إلغاء الفلتر</button>` : ''}
    </div>
    <div class="kpis">
      <div class="kpi"><small>الوزن المسند</small><b>${r1(all.assigned)}</b><span>${all.count} مهمة</span></div>
      <div class="kpi" style="--c:var(--ok)"><small>الوزن المنجز</small><b>${r1(all.done)}</b><span>${all.doneN} مهمة منجزة</span></div>
      <div class="kpi" style="--c:var(--run)"><small>جارية ضمن المدة</small><b>${r1(all.run)}</b><span>ما تنحسب على أحد</span></div>
      <div class="kpi" style="--c:var(--late)"><small>الوزن المتأخر</small><b>${r1(all.late)}</b><span>${all.lateN} مهمة متأخرة</span></div>
    </div>
    <div class="kpis">
      <div class="kpi" style="--c:var(--ok)"><small>نسبة الإنجاز</small><b>${all.rate === null ? '-' : pct(all.rate)}</b><span>المنجز على المنجز والمتأخر</span></div>
      <div class="kpi"><small>الالتزام بالمواعيد</small><b>${all.ontimeRate === null ? '-' : pct(all.ontimeRate)}</b><span>من المهام المنجزة</span></div>
      <div class="kpi" style="--c:var(--stop)"><small>متوقفة لسبب خارجي</small><b>${all.stopN}</b><span>${r1(all.stop)} وزن</span></div>
      <div class="kpi" style="--c:var(--neon2)"><small>الموظفين</small><b>${rows.filter(r => r.count).length}</b><span>عندهم مهام في الفترة</span></div>
    </div>
    <div class="cols">
      <div class="card chart"><h3>الوزن حسب ${canTeam() ? 'الموظف' : 'الحالة'} </h3>${stackedBars(rows.filter(r => r.count || canTeam()))}</div>
      <div class="card chart"><h3>توزيع الوزن حسب الحالة</h3>${donut(all)}</div>
    </div>
    <div class="card" style="margin-top:16px"><h3>${canTeam() ? 'المؤشرات حسب الموظف' : 'مؤشراتك'}</h3>
      <div class="tblwrap" style="max-height:none"><table class="tbl"><thead><tr><th>الموظف</th><th>عدد المهام</th><th>الوزن المسند</th><th>المنجز</th><th>جارية ضمن المدة</th><th>متأخرة</th><th>متوقفة</th><th>نسبة الإنجاز</th><th>الالتزام بالمواعيد</th><th>ملاحظة</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td class="num">${r.count}</td><td class="num">${r1(r.assigned)}</td><td class="num" style="color:var(--ok)">${r1(r.done)}</td><td class="num" style="color:var(--run)">${r1(r.run)}</td><td class="num" style="color:var(--late)">${r1(r.late)}</td><td class="num">${r1(r.stop)}</td>
        <td class="num"><b>${r.count === 0 ? '<span class="hint">لا توجد مهام مسجلة</span>' : r.rate === null ? '<span class="hint">لا توجد مهام مستحقة</span>' : pct(r.rate)}</b></td><td class="num">${r.ontimeRate === null ? '' : pct(r.ontimeRate)}</td>
        <td class="hint">${r.count === 0 ? 'لا توجد مهام مسجلة خلال الفترة' : r.lateN ? 'فيه مهام متأخرة' : r.run ? 'فيه مهام جارية ضمن مدتها' : ''}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="cols" style="margin-top:16px">
      <div class="card chart"><h3>الوزن المنجز شهر بشهر لسنة ${year}</h3>${monthBars(monthly)}</div>
      <div class="card"><h3>حسب نوع العمل</h3>${kindTable(scope, p)}</div>
      <div class="card"><h3>حسب الوحدة أو المحفظة</h3>${Object.values(units).length ? `<table class="tbl"><thead><tr><th>الوحدة</th><th>المسند</th><th>المنجز</th><th>النسبة</th></tr></thead><tbody>${Object.values(units).map(u => `<tr><td>${esc(u.name)}</td><td class="num">${r1(u.assigned)}</td><td class="num">${r1(u.done)}</td><td class="num">${(u.done + u.late) ? pct(u.done / (u.done + u.late)) : '-'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">ما فيه مهام في الفترة</div>'}</div>
    </div>`;
  $('#kinds').querySelectorAll('button').forEach(b => b.onclick = () => {
    if (b.dataset.k === 'custom' && S.period.kind !== 'custom') { const cur = periodRange(S.period); S.period.from = cur.s; S.period.to = cur.e; }
    S.period.kind = b.dataset.k; pageDash();
  });
  if ($('#pFrom')) {
    const upd = () => { let f = $('#pFrom').value, t = $('#pTo').value; if (!f || !t) return; if (t < f) [f, t] = [t, f]; S.period.from = f; S.period.to = t; pageDash(); };
    $('#pFrom').onchange = upd; $('#pTo').onchange = upd;
  }
  $('#pPrev').onclick = () => { shiftPeriod(-1); pageDash(); };
  $('#pNext').onclick = () => { shiftPeriod(1); pageDash(); };
  $('#pNow').onclick = () => { S.period.anchor = todayISO(); if (S.period.kind === 'custom') { const w = periodRange({ kind: 'week', anchor: todayISO() }); S.period.from = w.s; S.period.to = w.e; } pageDash(); };
  $('#exp').onclick = () => exportCSV(scope, p);
  $('#prt').onclick = () => openPrint(scope, p);
  if ($('#dWho')) $('#dWho').onchange = e => { if (e.target.value === '__list') return pickPeople(); D.who = e.target.value; D.list = []; pageDash(); };
  $('#dKind').onchange = e => { D.kind = e.target.value; pageDash(); };
  if ($('#dClr')) $('#dClr').onclick = () => { D.who = ''; D.list = []; D.kind = ''; pageDash(); };
  attachTips($('#page'));
}

function dashScope() {
  const D = S.dash;
  let sc = canTeam() ? teamTasks() : S.tasks.filter(t => t.user_id === S.me.id);
  if (D.who) sc = sc.filter(t => inWho(t.user_id));
  if (D.kind) sc = sc.filter(t => kindOf(t) === D.kind);
  return sc;
}
function dashPeople() { return (canTeam() ? S.profiles : [S.me]).filter(x => inWho(x.id)); }
function kindRows(scope, p) {
  const cut = cutoffISO(p.e);
  return [...KINDS, ''].map(k => { const ts = scope.filter(t => kindOf(t) === k && inPeriod(t, p.s, p.e)); const r = stats(ts, p.s, p.e); r.name = k || 'غير محدد'; r.k = k; return r; }).filter(r => r.k || r.count);
}
function kindTable(scope, p) {
  const rs = kindRows(scope, p); const tot = rs.reduce((a, r) => a + r.count, 0);
  if (!tot) return '<div class="empty">ما فيه مهام في الفترة</div>';
  return `<table class="tbl"><thead><tr><th>نوع العمل</th><th>عدد المهام</th><th>النسبة</th><th>الوزن المسند</th><th>المنجز</th></tr></thead><tbody>${rs.map(r => `<tr><td><span class="dot" style="--sc:${KIND_C[r.k] || 'var(--muted)'}"></span>${esc(r.name)}</td><td class="num">${r.count}</td><td class="num">${pct(r.count / tot)}</td><td class="num">${r1(r.assigned)}</td><td class="num">${r1(r.done)}</td></tr>`).join('')}</tbody></table>`;
}
async function exportCSV(scope, p) {
  const cut = cutoffISO(p.e);
  const head = ['الموظف', 'الوحدة أو المحفظة', 'المشروع', 'الجهة', 'نوع المهمة', 'نوع العمل', 'عاجلة', 'وصف مختصر لما تم', 'تاريخ الاستلام', 'الوزن', 'تاريخ الاستحقاق', 'تاريخ الإنجاز', 'سبب التوقف', 'الحالة', 'ملاحظات'];
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [head.map(q).join(',')];
  for (const t of scope.filter(t => inPeriod(t, p.s, p.e)).sort((a, b) => nameOf(a.user_id).localeCompare(nameOf(b.user_id)) || a.received_date.localeCompare(b.received_date))) {
    lines.push([nameOf(t.user_id), t.unit, t.project, t.entity, t.type_name, kindOf(t) || 'غير محدد', t.urgent ? 'نعم' : 'لا', t.description, fmt(t.received_date), r1(t._w), fmt(t._due), fmt(t.done_date), t.stop_reason, ST[statusAt(t, cut)].label, t.notes].map(q).join(','));
  }
  const name = `منجزات ${p.label.replace(/\//g, '-')}.csv`;
  const r = await local('/api/save', { name, content: lines.join('\r\n') });
  r.ok ? toast('تم حفظ الملف في المستندات') : toast(r.error || 'تعذر الحفظ', 1);
}

// ---------- task modal ----------
function modal(html, onMount) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal">${html}</div>`;
  document.body.appendChild(bg);
  const close = () => { bg.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc_);
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  onMount && onMount(bg, close);
  return close;
}
function typeOptions(sel) {
  return S.types.filter(t => t.active || t.name === sel).map(t => `<option value="${esc(t.name)}" ${t.name === sel ? 'selected' : ''}>${esc(t.name)} (${r1(t.weight)})</option>`).join('');
}
// الجهات اللي اتكتبت قبل كدا، عشان تطلع اقتراحات وما تتكرر بأكثر من كتابة
function entityList() { return [...new Set(teamTasks().concat(S.tasks).map(t => (t.entity || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar')); }
async function openTask(t, preset) {
  // صاحب صلاحية تعديل مهام الفريق يعدل أي مهمة، بس الحذف والسجل اليومي لصاحب المهمة والأدمن
  const mine = !t || t.user_id === S.me.id || S.isAdmin;
  const own = mine || !!(t && S.me.can_edit_all);
  const owner = t ? t.user_id : S.me.id;
  const v = t || Object.assign({ unit: lastUnit(), project: '', type_name: (S.types[0] || {}).name, urgent: false, description: '', received_date: todayISO(), manual_weight: null, done_date: null, stop_reason: '', notes: '' }, preset || {});
  const ro = own ? '' : 'disabled';
  modal(`<h2>${t ? ICON.edit : ICON.plus}<span>${t ? (t.user_id === S.me.id ? 'تعديل المهمة' : 'مهمة ' + esc(nameOf(t.user_id))) : 'مهمة جديدة'}</span></h2>
    <form id="tf" class="stack" style="gap:14px">
      ${S.isAdmin || (!t && S.me.can_import_all) ? `<div class="field"><label>الموظف</label><select class="inp" id="tUser">${S.profiles.filter(p => S.isAdmin || p.role !== 'viewer').map(p => `<option value="${p.id}" ${p.id === owner ? 'selected' : ''}>${esc(p.full_name || p.email)}${p.placeholder ? ' (لم يسجل بعد)' : ''}</option>`).join('')}</select></div>` : ''}
      <div class="grid3">
        <div class="field"><label>المشروع</label><input class="inp" id="tProject" value="${esc(v.project)}" required ${ro}></div>
        <div class="field"><label>الجهة (اختياري)</label><input class="inp" id="tEnt" list="tEntL" value="${esc(v.entity || '')}" placeholder="المنظمة أو الجهة المستفيدة" ${ro}><datalist id="tEntL">${entityList().map(e => `<option value="${esc(e)}">`).join('')}</datalist></div>
        <div class="field"><label>الوحدة أو المحفظة</label><select class="inp" id="tUnit" ${ro}>${S.units.map(u => `<option ${u.name === v.unit ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>نوع المهمة</label><select class="inp" id="tType" ${ro}>${typeOptions(v.type_name)}</select></div>
      <div class="grid2">
        <div class="field"><label>نوع العمل <b style="color:var(--late)">*</b></label><select class="inp" id="tKind" ${ro}><option value="">اختار</option><option value="إعداد" ${kindOf(v) === 'إعداد' ? 'selected' : ''}>إعداد</option><option value="مراجعة" ${kindOf(v).startsWith('مراجعة') ? 'selected' : ''}>مراجعة</option><option value="تطوير" ${kindOf(v) === 'تطوير' ? 'selected' : ''}>تطوير</option></select></div>
        <div class="field ${kindOf(v).startsWith('مراجعة') ? '' : 'hidden'}" id="tRevF"><label>تصنيف المراجعة <b style="color:var(--late)">*</b></label><select class="inp" id="tRev" ${ro}><option value="">اختار</option><option value="مراجعة لغوية" ${kindOf(v) === 'مراجعة لغوية' ? 'selected' : ''}>مراجعة لغوية (أخطاء إملائية ومشاكل تنسيق)</option><option value="مراجعة فنية" ${kindOf(v) === 'مراجعة فنية' ? 'selected' : ''}>مراجعة فنية</option></select></div>
      </div>
      <div class="field"><label>وصف مختصر لما تم</label><textarea class="inp" id="tDesc" rows="2" ${ro}>${esc(v.description)}</textarea></div>
      <div class="grid3">
        <div class="field"><label>تاريخ الاستلام</label><input class="inp" type="date" id="tRec" value="${v.received_date || ''}" required ${ro}></div>
        <div class="field"><label>تاريخ الإنجاز</label><input class="inp" type="date" id="tDone" value="${v.done_date || ''}" ${ro}></div>
        <div class="field"><label>وزن يدوي (اختياري)</label><input class="inp" type="number" step="0.5" min="0.5" max="30" id="tW" value="${v.manual_weight ?? ''}" ${ro}></div>
      </div>
      <div class="grid2">
        <div class="field"><label>سبب التوقف (إن وجد)</label><input class="inp" id="tStop" value="${esc(v.stop_reason || '')}" ${ro}></div>
        <div class="field"><label>ملاحظات</label><input class="inp" id="tNotes" value="${esc(v.notes || '')}" ${ro}></div>
      </div>
      <label class="check"><input type="checkbox" id="tUrg" ${v.urgent ? 'checked' : ''} ${ro}><span class="box"></span>مهمة عاجلة طلبها المدير قبل الشغل المفتوح</label>
      <div class="calc" id="tCalc"></div>
      ${t ? `<div class="card" style="padding:14px"><h3 style="margin-bottom:6px">${ICON.note}<span>سجل الشغل اليومي</span></h3>
        ${mine ? `<div class="row"><input class="inp" type="date" id="lDate" value="${todayISO()}" style="max-width:170px"><input class="inp" id="lNote" placeholder="وش سويت اليوم في هالمهمة" style="flex:1"><button type="button" class="btn" id="lAdd">${ICON.plus}إضافة</button></div>` : ''}
        <div class="timeline" id="logs"><span class="spin"></span></div></div>` : ''}
      <div class="foot">${t && mine ? `<button type="button" class="btn danger" id="tDel">${ICON.trash}حذف</button>` : ''}<span class="grow"></span>
        <button type="button" class="btn ghost" id="tCancel">إغلاق</button>${own ? `<button class="btn primary" id="tSave">${t ? 'حفظ التعديل' : 'إضافة المهمة'}</button>` : ''}</div>
    </form>`, (bg, close) => {
    const calc = () => {
      const uid = $('#tUser', bg) ? $('#tUser', bg).value : owner;
      const tmp = { user_id: uid, type_name: $('#tType', bg).value, manual_weight: $('#tW', bg).value || null, received_date: $('#tRec', bg).value || todayISO(), done_date: $('#tDone', bg).value || null, stop_reason: $('#tStop', bg).value };
      const others = teamTasks().filter(o => o.user_id === uid && (!t || o.id !== t.id));
      const r = dueOf(tmp, others); const w = r.w, d = r.dur, ext = r.add; tmp._due = r.due;
      const st = statusAt(tmp, todayISO());
      $('#tCalc', bg).innerHTML = `<span class="pill w">الوزن ${r1(w)}</span><span class="pill">المدة المعتادة ${d} أيام عمل</span>${ext ? `<span class="pill">تمديد بسبب مهام ثانية ${ext}${r.pause > Math.ceil(r.ext) ? ' (وقفت مؤقتا لمهام أهم)' : ''}</span>` : ''}<span class="pill">الاستحقاق ${fmt(tmp._due)}</span><span class="pill st" style="--sc:${ST[st].c}">${ST[st].label}</span>`;
    };
    $('#tKind', bg).addEventListener('change', () => { $('#tRevF', bg).classList.toggle('hidden', $('#tKind', bg).value !== 'مراجعة'); if ($('#tKind', bg).value !== 'مراجعة') $('#tRev', bg).value = ''; });
    ['#tType', '#tW', '#tRec', '#tDone', '#tStop', '#tUser'].filter(s => $(s, bg)).forEach(s => { const el = $(s, bg); el.addEventListener('input', calc); el.addEventListener('change', calc); });
    calc();
    $('#tCancel', bg).onclick = close;
    if (!t) setTimeout(() => $('#tProject', bg).focus(), 50);
    $('#tf', bg).onsubmit = async e => {
      e.preventDefault(); if (!own) return;
      const row = { unit: $('#tUnit', bg).value, project: $('#tProject', bg).value.trim(), entity: $('#tEnt', bg).value.trim() || null, type_name: $('#tType', bg).value, urgent: $('#tUrg', bg).checked, description: $('#tDesc', bg).value.trim(),
        ...($('#tUser', bg) ? { user_id: $('#tUser', bg).value } : {}),
        received_date: $('#tRec', bg).value, done_date: $('#tDone', bg).value || null, manual_weight: $('#tW', bg).value ? Number($('#tW', bg).value) : null, stop_reason: $('#tStop', bg).value.trim() || null, notes: $('#tNotes', bg).value.trim() || null };
      const kd = $('#tKind', bg).value; row.work_kind = kd === 'مراجعة' ? $('#tRev', bg).value : kd;
      if (!kd) { toast('اختار نوع العمل: إعداد أو مراجعة أو تطوير', 1); $('#tKind', bg).focus(); return; }
      if (!row.work_kind) { toast('اختار تصنيف المراجعة: لغوية أو فنية', 1); $('#tRev', bg).focus(); return; }
      if (row.done_date && row.done_date < row.received_date) { toast('تاريخ الإنجاز قبل تاريخ الاستلام', 1); return; }
      $('#tSave', bg).disabled = true;
      try {
        if (!t && !S.isAdmin && row.user_id && row.user_id !== S.me.id) {
          // اللي عنده صلاحية الإضافة للفريق: المهمة تنضاف عن طريق دالة السيرفر اللي تتأكد من الصلاحية والتكرار
          const r = await sb('/rest/v1/rpc/import_tasks', { method: 'POST', body: { items: [row] } });
          const nm = nameOf(row.user_id);
          if (r && r[0] && r[0].dup) { toast(`المهمة موجودة أصلا عند ${nm}`, 1); $('#tSave', bg).disabled = false; return; }
          close(); toast(`تمت إضافة المهمة باسم ${nm}`); render(); return;
        }
        if (t) await rest.update('tasks', t.id, row);
        else await rest.insert('tasks', Object.assign({ user_id: S.me.id }, row, { source: preset && preset.email_ref ? 'email' : 'manual', email_ref: preset && preset.email_ref || null }));
        await loadTasks(); close(); toast(t ? 'تم حفظ التعديل' : 'تمت إضافة المهمة');
        if (preset && preset._sugId) { S.sugs = S.sugs.filter(s => s.id !== preset._sugId); }
        render();
      } catch (err) { toast(err.message, 1); $('#tSave', bg).disabled = false; }
    };
    if (t && mine) $('#tDel', bg).onclick = async () => {
      if (!confirmInline($('#tDel', bg))) return;
      try { await rest.del('tasks', t.id); await loadTasks(); close(); toast('تم حذف المهمة'); render(); } catch (err) { toast(err.message, 1); }
    };
    if (t) loadLogs(t, bg, mine);
  });
}
function confirmPub(btn) {
  if (btn.dataset.sure) return true;
  const old = btn.innerHTML; btn.dataset.sure = 1; btn.innerHTML = 'اضغط مرة ثانية للتأكيد';
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.innerHTML = old; } }, 3500);
  return false;
}
function confirmInline(btn) {
  if (btn.dataset.sure) return true;
  btn.dataset.sure = 1; btn.innerHTML = ICON.trash + 'اضغط مرة ثانية للتأكيد';
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.innerHTML = ICON.trash + 'حذف'; } }, 3500);
  return false;
}
async function loadLogs(t, bg, own) {
  const box = $('#logs', bg);
  const draw = logs => {
    box.innerHTML = logs.length ? logs.map(l => `<div class="tl"><span class="d">${fmt(l.log_date)}</span><div class="n">${esc(l.note)}</div>${own ? `<button type="button" class="btn sm ghost x" data-del="${l.id}">${ICON.trash}</button>` : ''}</div>`).join('') : '<div class="hint">ما فيه شغل مسجل على هالمهمة.</div>';
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { try { await rest.del('task_logs', b.dataset.del); reload(); } catch (e) { toast(e.message, 1); } });
  };
  const reload = async () => { try { draw(await rest.get(`task_logs?task_id=eq.${t.id}&select=*&order=log_date.desc,created_at.desc`)); } catch (e) { box.innerHTML = `<div class="hint">${esc(e.message)}</div>`; } };
  reload();
  if (own) {
    const add = async () => {
      const note = $('#lNote', bg).value.trim(); if (!note) return;
      $('#lAdd', bg).disabled = true;
      try { await rest.insert('task_logs', { task_id: t.id, user_id: S.me.id, log_date: $('#lDate', bg).value || todayISO(), note }); $('#lNote', bg).value = ''; reload(); }
      catch (e) { toast(e.message, 1); }
      $('#lAdd', bg).disabled = false;
    };
    $('#lAdd', bg).onclick = add;
    $('#lNote', bg).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  }
}
function quickLog(t) {
  modal(`<h2>${ICON.note}<span>شغل اليوم</span></h2><div class="hint" style="margin-bottom:10px">${esc(t.project)} . ${esc(t.type_name)}</div>
    <div class="field"><label>وش سويت اليوم في هالمهمة</label><textarea class="inp" id="qN" rows="3"></textarea></div>
    <label class="check" style="margin-top:12px"><input type="checkbox" id="qD"><span class="box"></span>خلصت المهمة اليوم</label>
    <div class="foot"><span class="grow"></span><button class="btn ghost" id="qC">إغلاق</button><button class="btn primary" id="qS">حفظ</button></div>`, (bg, close) => {
    setTimeout(() => $('#qN', bg).focus(), 50);
    $('#qC', bg).onclick = close;
    $('#qS', bg).onclick = async () => {
      const note = $('#qN', bg).value.trim(); const done = $('#qD', bg).checked;
      if (!note && !done) { close(); return; }
      $('#qS', bg).disabled = true;
      try {
        if (note) await rest.insert('task_logs', { task_id: t.id, user_id: S.me.id, log_date: todayISO(), note });
        if (done) await rest.update('tasks', t.id, { done_date: todayISO() });
        await loadTasks(); close(); toast('تم الحفظ'); render();
      } catch (e) { toast(e.message, 1); $('#qS', bg).disabled = false; }
    };
  });
}

// ---------- email ----------
const NOISE = /(no-?reply|noreply|notification|mailer|newsletter|calendar-notification|@google\.com|@openai\.com|@linkedin|@supabase|@github|marketing|support@)/i;
const TYPE_RULES = [
  [/(تحديث|محدث|المحدثة|معدل|المعدلة).*(كراسة)|(كراسة).*(محدث|المحدثة|المعدلة)/, 'تحديث كراسة أو مستند قائم'],
  [/كراسة|كراسات|الشروط والمواصفات/, 'إعداد كراسة شروط ومواصفات لمشروع'],
  [/مراجعة.*(كميات|مقايس)|(كميات|مقايس).*مراجعة/, 'مراجعة جداول كميات أو تقدير تكلفة'],
  [/جدول الكميات|جداول الكميات|جداول كميات|BOQ/i, 'إعداد جداول كميات ومواصفات لمشروع'],
  [/تقييم.*(أداء|اداء)/, 'تقييم أداء استشاري أو مقاول'],
  [/تقييم|عروض/, 'تقييم عروض فنية أو مالية لمنافسة'],
  [/اجتماع|دعوة|meeting|invitation|teams/i, 'حضور اجتماع'],
  [/مقابلة|interview/i, 'مقابلة مرشح'],
  [/عرض تقديمي|presentation|\.pptx/i, 'إعداد عرض تقديمي'],
  [/العرض الفني|العرض المالي|مقترح|proposal/i, 'دراسة عرض أو مقترح مع تقرير ملاحظات'],
  [/تكلفة|تقديرية|تشغيل/, 'دراسة تكلفة تشغيل أو تكلفة تقديرية لمشروع'],
  [/مستخلص/, 'مراجعة مستخلص'],
  [/نطاق|عقد/, 'إعداد نطاق أعمال أو مسودة عقد'],
  [/مخطط|مخططات|dwg/i, 'مراجعة مخططات تخصص واحد'],
  [/مراجعة|ملاحظات/, 'مراجعة دراسة أو مستندات طرح مع تقرير ملاحظات'],
  [/تقرير/, 'إعداد تقرير فني'],
  [/خطاب|مذكرة/, 'إعداد خطاب أو مذكرة'],
  [/^(fw|fwd)|FYI|للعلم|للاطلاع/i, 'استلام وتحويل ملف أو رد على إيميل'],
];
function guessType(text) {
  for (const [re, name] of TYPE_RULES) if (re.test(text) && typeOf(name)) return name;
  return (S.types.find(t => /أخرى/.test(t.name)) || S.types[S.types.length - 1] || {}).name;
}
const cleanSubj = s => String(s || '').replace(/^\s*((re|fw|fwd|رد|إعادة توجيه|تحويل)\s*:\s*)+/ig, '').replace(/\s+/g, ' ').trim();
function buildSuggestions(msgs, me) {
  me = (me || S.me.email || '').toLowerCase();
  const imported = new Set(S.tasks.filter(t => t.email_ref).map(t => t.email_ref));
  const ignored = new Set(S.settings.ignored || []);
  const threads = {};
  for (const m of msgs) {
    if (!m.subject && !m.attachments) continue;
    const key = cleanSubj(m.subject).toLowerCase();
    if (!key) continue;
    if (m.folder === 'inbox') {
      if (NOISE.test(m.from) || m.from === me) continue;
      if (!(m.to || []).includes(me)) continue;
    }
    (threads[key] ||= []).push(m);
  }
  const out = [];
  for (const [key, list] of Object.entries(threads)) {
    list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const firstIn = list.find(m => m.folder === 'inbox');
    const lastSent = [...list].reverse().find(m => m.folder === 'sent');
    const ref = (lastSent || firstIn).id;
    if (imported.has(ref) || ignored.has(ref)) continue;
    const subject = cleanSubj((firstIn || lastSent).subject);
    const atts = [...new Set(list.flatMap(m => m.attachments || []))];
    const text = subject + ' ' + atts.join(' ');
    const sug = {
      id: ref, subject, atts,
      kind: lastSent ? 'done' : 'new',
      received: (firstIn || lastSent).date.slice(0, 10),
      done: lastSent ? lastSent.date.slice(0, 10) : null,
      from: firstIn ? (firstIn.fromName || firstIn.from) : '',
      to: lastSent ? (lastSent.to || []).slice(0, 3).join('، ') : '',
      type: guessType(text),
    };
    sug.desc = lastSent ? (atts.length ? 'إعداد ' + atts.slice(0, 2).map(a => a.replace(/\.[a-z0-9]+$/i, '')).join(' و') + ' وإرساله' : 'الرد والإرسال بخصوص ' + subject) : 'استلام طلب بخصوص ' + subject;
    out.push(sug);
  }
  return out.sort((a, b) => (b.done || b.received).localeCompare(a.done || a.received));
}
async function autoSync(force) {
  if (!S.settings.emailConnected || S.emailBusy) return;
  if (!force && !S.settings.autoSync) return;
  S.emailBusy = true; if (S.page === 'email') pageEmail();
  const mb = document.getElementById('mailSyncBtn'); if (mb) { mb.disabled = true; mb.innerHTML = '<span class="spin"></span>'; }
  const since = iso(addDays(new Date(), -14));
  try {
    const r = await local('/api/email/fetch', { since });
    if (!r.ok) throw new Error(r.error);
    S.emails = r.messages || []; S.settings.lastSync = new Date().toISOString();
    S.sugs = buildSuggestions(S.emails, r.me);
    if (force) toast(`تم سحب الإيميل، ${S.sugs.length} مقترح`);
  } catch (e) { if (force) toast(e.message || 'تعذر سحب الإيميل', 1); }
  S.emailBusy = false;
  if (session && S.me) render();
}
setInterval(() => autoSync(false), 30 * 60 * 1000);

function pageEmail() {
  setTitle('الإيميل');
  if (!S.settings.emailConnected) return emailConnectView();
  const last = S.settings.lastSync ? new Date(S.settings.lastSync) : null;
  $('#page').innerHTML = `<div class="row" style="margin-bottom:16px">
      <button class="btn primary" id="syncNow" ${S.emailBusy ? 'disabled' : ''}>${S.emailBusy ? '<span class="spin"></span>' : ICON.sync}سحب من الإيميل الآن</button>
      <span class="hint">${S.settings.email} . آخر سحب ${last ? fmt(last) + ' ' + pad(last.getHours()) + ':' + pad(last.getMinutes()) : 'لم يتم بعد'} . يسحب آخر 14 يوم</span>
      <span style="flex:1"></span><span class="hint">المقترح ما ينضاف إلا لما تضغط إضافة</span></div>
    <div class="stack" id="sugs">${S.sugs.length ? S.sugs.map((s, i) => `<div class="sug" style="animation-delay:${Math.min(i, 12) * 40}ms">
      <div><div class="s1"><span class="kind ${s.kind}">${s.kind === 'done' ? 'شغل مرسل' : 'طلب وارد'}</span>${esc(s.subject)}</div>
        <div class="s2">${s.kind === 'done' ? `أرسلته ${fmt(s.done)}${s.to ? ' إلى ' + esc(s.to) : ''}` : `من ${esc(s.from)} . ${fmt(s.received)}`} . النوع المقترح: ${esc(s.type)}</div>
        ${s.atts.length ? `<div class="chips">${s.atts.slice(0, 6).map(a => `<span class="chip" title="${esc(a)}">${esc(a)}</span>`).join('')}</div>` : ''}</div>
      <div class="side-acts"><button class="btn sm primary" data-add="${esc(s.id)}">${ICON.plus}إضافة كمهمة</button><button class="btn sm ghost" data-ign="${esc(s.id)}">تجاهل</button></div></div>`).join('')
      : `<div class="empty">${ICON.inbox}<div>${S.emailBusy ? 'جاري السحب...' : 'ما فيه مقترحات جديدة.'}</div></div>`}</div>`;
  $('#syncNow').onclick = () => autoSync(true);
  $('#page').querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
    const s = S.sugs.find(x => x.id === b.dataset.add);
    openTask(null, { project: s.subject, type_name: s.type, description: s.desc, received_date: s.received, done_date: s.done, email_ref: s.id, _sugId: s.id, notes: s.kind === 'done' && s.to ? 'أرسل إلى ' + s.to : null });
  });
  $('#page').querySelectorAll('[data-ign]').forEach(b => b.onclick = async () => {
    const id = b.dataset.ign; S.sugs = S.sugs.filter(x => x.id !== id);
    S.settings.ignored = [...(S.settings.ignored || []), id]; await local('/api/settings', { ignore: [id] });
    const card = b.closest('.sug'); card.style.transition = '.25s'; card.style.opacity = 0; card.style.transform = 'translateX(-20px)';
    setTimeout(render, 250);
  });
}
function emailConnectView() {
  const mail = S.settings.email || S.me.email || '';
  $('#page').innerHTML = `<div class="ewiz card">
    <h3>${ICON.mail}<span>اربط إيميلك في 3 خطوات</span></h3>
    <p class="hint" style="margin-top:0">التطبيق يقرأ عناوين الرسائل والمرفقات والتاريخ فقط عشان يقترح عليك المهام. ما يقرأ نص الرسائل ولا يرسل ولا يحذف شي.</p>
    <div class="wstep cur" id="ws1"><i>1</i><div><b>افتح صفحة كلمات المرور في Google</b><span>بتفتح في المتصفح بحساب <bdi dir="ltr">${esc(mail)}</bdi></span>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="eOpen">${ICON.export}افتح الصفحة</button>
      <a class="link" id="e2sv">طلب منك تفعيل التحقق بخطوتين؟</a></div></div></div>
    <div class="wstep" id="ws2"><i>2</i><div><b>اكتب <span class="chip-k">Rasd</span> في الخانة واضغط Create</b><span>Google بيطلع لك 16 حرف في مربع أصفر، انسخها.</span></div></div>
    <div class="wstep" id="ws3"><i>3</i><div><b>الصقها هنا</b><span>أول ما تلصقها التطبيق يربط الإيميل براه.</span>
      <form id="ef" class="row" style="margin-top:10px;flex-wrap:nowrap"><input class="inp app-pw" id="ePass" dir="ltr" autocomplete="off" spellcheck="false" placeholder="xxxx xxxx xxxx xxxx">
      <button type="button" class="btn" id="ePaste">${ICON.note}لصق</button><button class="btn primary" id="eBtn">${ICON.mail}ربط</button></form>
      <div class="err-msg" id="eErr"></div></div></div>
    <details class="ehelp"><summary>ما لقيت الصفحة أو قال لك الخيار غير متاح؟</summary>
      <p>معناها مسؤول البريد في الشركة قافل كلمات مرور التطبيقات أو خدمة IMAP. أرسل له: أبغى تفعيل IMAP وApp passwords لإيميلي عشان أربطه بتطبيق رصد.</p>
      <div class="row"><span class="hint">الإيميل:</span><input class="inp" id="eEmail" dir="ltr" value="${esc(mail)}" style="max-width:320px;height:34px"></div></details>
  </div>`;
  const open = u => local('/api/open', { url: u + (u.includes('?') ? '&' : '?') + 'authuser=' + encodeURIComponent(($('#eEmail').value || mail).trim()) });
  const step = n => [1, 2, 3].forEach(k => { const el = $('#ws' + k); el.classList.toggle('cur', k === n); el.classList.toggle('done', k < n); el.querySelector('i').textContent = k < n ? '✓' : k; });
  $('#eOpen').onclick = () => { open('https://myaccount.google.com/apppasswords'); step(2); };
  $('#e2sv').onclick = () => open('https://myaccount.google.com/signinoptions/twosv');
  const clean = v => v.replace(/[^a-z]/gi, '').toLowerCase();
  const fmtPw = v => clean(v).slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');
  const tryConnect = () => { if (clean($('#ePass').value).length === 16) $('#ef').requestSubmit(); };
  $('#ePass').oninput = e => { e.target.value = fmtPw(e.target.value); step(3); tryConnect(); };
  $('#ePass').onfocus = () => step(3);
  $('#ePaste').onclick = async () => { try { $('#ePass').value = fmtPw(await navigator.clipboard.readText()); tryConnect(); } catch (e) { $('#ePass').focus(); toast('اضغط Ctrl و V للصق', 1); } };
  $('#ef').onsubmit = async e => {
    e.preventDefault(); $('#eErr').textContent = '';
    const pw = clean($('#ePass').value);
    if (pw.length !== 16) { $('#eErr').textContent = `الكلمة لازم تكون 16 حرف، واللي عندك ${pw.length}. انسخها كاملة من مربع Google الأصفر.`; return; }
    $('#eBtn').disabled = true; $('#eBtn').innerHTML = '<span class="spin"></span>جاري الربط';
    const r = await local('/api/email/connect', { email: ($('#eEmail').value || mail).trim(), password: pw });
    if (!r.ok) { $('#eErr').textContent = r.error; $('#eBtn').disabled = false; $('#eBtn').innerHTML = ICON.mail + 'ربط'; return; }
    S.settings = Object.assign(S.settings, await local('/api/settings'));
    toast('تم ربط الإيميل'); autoSync(true); render();
  };
}

// ---------- weights & team (manager) ----------
function pageWeights() {
  setTitle('الأوزان والفريق');
  if (!isManager()) { S.page = 'today'; return render(); }
  const ad = S.isAdmin; const dis = ad ? '' : 'disabled';
  $('#page').innerHTML = `<div class="cols" style="grid-template-columns:1.6fr 1fr">
    <div class="card"><h3>أوزان المهام<span class="grow"></span><span class="hint">${ad ? 'الوزن حجم الشغل، والمدة أيام العمل المعتادة' : 'للاطلاع فقط، التعديل عند مسؤول التطبيق'}</span></h3>
      <div class="tblwrap"><table class="tbl wtypes"><thead><tr><th>نوع المهمة</th><th style="width:90px">الوزن</th><th style="width:90px">المدة</th><th style="width:70px">مفعل</th>${ad ? '<th style="width:80px"></th>' : ''}</tr></thead>
      <tbody>${S.types.map(t => `<tr data-id="${t.id}"><td><textarea class="inp tname" data-f="name" rows="1" title="${esc(t.name)}" ${dis}>${esc(t.name)}</textarea></td><td><input class="inp" type="number" step="0.5" min="0.5" data-f="weight" value="${t.weight}" ${dis}></td><td><input class="inp" type="number" step="1" min="1" data-f="duration" value="${t.duration}" ${dis}></td>
        <td><div class="switch ${t.active ? 'on' : ''}" data-f="active" style="${ad ? '' : 'pointer-events:none;opacity:.6'}"></div></td>${ad ? '<td><button class="btn sm" data-save>حفظ</button></td>' : ''}</tr>`).join('')}
        ${ad ? `<tr data-id=""><td><textarea class="inp tname" data-f="name" rows="1" placeholder="نوع جديد"></textarea></td><td><input class="inp" type="number" step="0.5" min="0.5" data-f="weight" value="1"></td><td><input class="inp" type="number" min="1" data-f="duration" value="1"></td><td><div class="switch on" data-f="active"></div></td><td><button class="btn sm primary" data-save>إضافة</button></td></tr>` : ''}
      </tbody></table></div></div>
    <div class="card"><h3>أعضاء الفريق</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>الاسم</th><th style="width:120px">الصلاحية</th>${ad ? '<th style="width:86px" title="يقدر يضيف مهام ويرفع ملف المنجزات باسم أي موظف في الفريق">يضيف للفريق</th><th style="width:86px" title="يقدر يشوف ويطبع مؤشرات أي موظف أو مجموعة موظفين">مؤشرات الفريق</th><th style="width:86px" title="يقدر يشوف مهام كل موظف ويعدلها">يعدل مهام الفريق</th>' : ''}</tr></thead>
      <tbody>${S.profiles.map(p => `<tr><td><b>${esc(p.full_name || '-')}</b>${p.placeholder ? ' <span class="pill" style="font-size:10.5px">لم يسجل بعد</span>' : ''}
          ${ad && p.placeholder ? `<div class="row" style="margin-top:6px;gap:6px;flex-wrap:nowrap"><input class="inp" dir="ltr" data-mail="${p.id}" value="${esc(p.email || '')}" placeholder="name@amrgroup.com.sa" style="height:32px;font-size:12.5px"><button class="btn sm" data-msave="${p.id}">حفظ</button></div>` : `<div class="hint" dir="ltr" style="text-align:right">${esc(p.email || '')}</div>`}</td>
        <td><select class="inp" data-role="${p.id}" ${p.id === S.me.id || !ad ? 'disabled' : ''}><option value="engineer" ${p.role === 'engineer' ? 'selected' : ''}>موظف</option><option value="manager" ${p.role === 'manager' ? 'selected' : ''}>مدير</option></select></td>${ad ? `<td>${p.role === 'viewer' ? '' : `<div class="switch ${p.can_import_all ? 'on' : ''}" data-imp="${p.id}" title="يقدر يضيف مهام ويرفع ملف المنجزات باسم أي موظف في الفريق"></div>`}</td><td>${p.role === 'viewer' || p.role === 'manager' ? '' : `<div class="switch ${p.can_report_all ? 'on' : ''}" data-rep="${p.id}" title="يقدر يشوف ويطبع مؤشرات أي موظف أو مجموعة موظفين"></div>`}</td><td>${p.role === 'viewer' || p.role === 'manager' ? '' : `<div class="switch ${p.can_edit_all ? 'on' : ''}" data-edt="${p.id}" title="يقدر يشوف مهام كل موظف ويعدلها"></div>`}</td>` : ''}</tr>`).join('')}</tbody></table></div>
      ${ad ? `<div class="addm"><b>إضافة عضو</b><div class="row" style="gap:8px;margin-top:8px"><input class="inp" id="mName" placeholder="الاسم كما يظهر في التقارير" style="flex:1;min-width:150px"><input class="inp" id="mMail" dir="ltr" placeholder="name@amrgroup.com.sa" style="flex:1;min-width:150px"><button class="btn primary sm" id="mAdd">إضافة</button></div></div>` : ''}
      <p class="hint" style="margin-top:12px">${ad ? 'العضو اللي لم يسجل بعد تقدر تسجل مهامه من الحين. لما يسجل في التطبيق بنفس الإيميل، مهامه تنتقل لحسابه تلقائيا.' : 'كل موظف يسجل في التطبيق بإيميله، ويظهر هنا تلقائيا.'}</p></div></div>`;
  const reloadProfiles = async () => { S.profiles = await rest.get('profiles?select=*&order=full_name.asc'); pageWeights(); };
  $('#page').querySelectorAll('[data-msave]').forEach(b => b.onclick = async () => {
    const v = $(`[data-mail="${b.dataset.msave}"]`).value.trim().toLowerCase();
    if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { toast('الإيميل غير صحيح', 1); return; }
    try { await rest.update('profiles', b.dataset.msave, { email: v || null }); toast('تم حفظ الإيميل'); await reloadProfiles(); } catch (e) { toast(e.message, 1); }
  });
  if ($('#mAdd')) $('#mAdd').onclick = async () => {
    const name = $('#mName').value.trim(), mail = $('#mMail').value.trim().toLowerCase();
    if (!name) { toast('اكتب اسم العضو', 1); return; }
    if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { toast('الإيميل غير صحيح', 1); return; }
    try { await rest.insert('profiles', { full_name: name, email: mail || null, unit: 'وحدة الدراسات والتصاميم', role: 'engineer', placeholder: true }); toast('تمت إضافة العضو'); await reloadProfiles(); } catch (e) { toast(e.message, 1); }
  };
  if (ad) $('#page').querySelectorAll('.switch:not([data-imp]):not([data-rep]):not([data-edt])').forEach(s => s.onclick = () => s.classList.toggle('on'));
  // صلاحية تعديل مهام الفريق، تتحفظ فورا
  if (ad) $('#page').querySelectorAll('[data-edt]').forEach(s => s.onclick = async () => {
    const on = !s.classList.contains('on'); s.classList.toggle('on', on);
    try { await rest.update('profiles', s.dataset.edt, { can_edit_all: on }); S.profiles = await rest.get('profiles?select=*&order=full_name.asc'); toast(on ? 'صار يقدر يعدل مهام الفريق' : 'اتشالت صلاحية تعديل مهام الفريق'); } catch (e) { s.classList.toggle('on', !on); toast(e.message, 1); }
  });
  // صلاحية مؤشرات الفريق، تتحفظ فورا
  if (ad) $('#page').querySelectorAll('[data-rep]').forEach(s => s.onclick = async () => {
    const on = !s.classList.contains('on'); s.classList.toggle('on', on);
    try { await rest.update('profiles', s.dataset.rep, { can_report_all: on }); S.profiles = await rest.get('profiles?select=*&order=full_name.asc'); toast(on ? 'صار يقدر يطبع مؤشرات الفريق' : 'اتشالت صلاحية مؤشرات الفريق'); } catch (e) { s.classList.toggle('on', !on); toast(e.message, 1); }
  });
  // صلاحية رفع ملف المنجزات باسم أي موظف، تتحفظ فورا
  if (ad) $('#page').querySelectorAll('[data-imp]').forEach(s => s.onclick = async () => {
    const on = !s.classList.contains('on'); s.classList.toggle('on', on);
    try { await rest.update('profiles', s.dataset.imp, { can_import_all: on }); S.profiles = await rest.get('profiles?select=*&order=full_name.asc'); toast(on ? 'صار يقدر يضيف مهام للفريق' : 'اتشالت صلاحية الإضافة للفريق'); } catch (e) { s.classList.toggle('on', !on); toast(e.message, 1); }
  });
  // اسم نوع المهمة يظهر كامل: الخانة تلف السطر وتطول على قد الاسم، و Enter ما يضيف سطر جديد
  const fitName = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  $('#page').querySelectorAll('textarea.tname').forEach(el => {
    fitName(el);
    el.addEventListener('input', () => fitName(el));
    el.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  });
  $('#page').querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
    const tr = b.closest('tr'); const id = tr.dataset.id;
    const row = { name: $('[data-f=name]', tr).value.replace(/\s+/g, ' ').trim(), weight: Number($('[data-f=weight]', tr).value), duration: Number($('[data-f=duration]', tr).value), active: $('[data-f=active]', tr).classList.contains('on') };
    if (!row.name || !(row.weight > 0) || !(row.duration > 0)) { toast('عبي الاسم والوزن والمدة', 1); return; }
    b.disabled = true;
    try {
      if (id) await rest.update('task_types', id, row); else await rest.insert('task_types', Object.assign(row, { sort: S.types.length + 1 }));
      S.types = await rest.get('task_types?select=*&order=sort.asc,id.asc'); computeAll(); toast('تم الحفظ'); pageWeights();
    } catch (e) { toast(e.message, 1); b.disabled = false; }
  });
  $('#page').querySelectorAll('[data-role]').forEach(s => s.onchange = async () => {
    try { await rest.update('profiles', s.dataset.role, { role: s.value }); S.profiles = await rest.get('profiles?select=*&order=full_name.asc'); toast('تم تحديث الصلاحية'); } catch (e) { toast(e.message, 1); }
  });
}

// ---------- printing ----------
ICON.print = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>';
function openPrint(scope, p) {
  modal(`<h2>${ICON.print}<span>طباعة التقرير</span></h2>
    <p class="hint" style="margin-top:0">${esc(p.label)}، والتقرير يطلع بنفس أرقام المؤشرات.</p>
    <div class="stack" style="gap:12px;margin:10px 0 18px">
      <label class="check"><input type="checkbox" id="pK" checked><span class="box"></span>الملخص وإنجاز كل موظف</label>
      <label class="check"><input type="checkbox" id="pU" checked><span class="box"></span>حسب نوع العمل والوحدة</label>
      <label class="check"><input type="checkbox" id="pT" checked><span class="box"></span>سجل المهام بالتفصيل</label>
    </div>
    <div class="foot"><span class="grow"></span><button class="btn ghost" id="pX">إلغاء</button><button class="btn primary" id="pGo">${ICON.print}طباعة</button></div>`, (bg, close) => {
    $('#pX', bg).onclick = close;
    $('#pGo', bg).onclick = () => { const o = { k: $('#pK', bg).checked, u: $('#pU', bg).checked, t: $('#pT', bg).checked }; close(); doPrint(scope, p, o); };
  });
}
// ---------- الطباعة: نموذج الميزان ----------
// مستوحى من شعار البرنامج: الحلقة الذهبية، وانحناء السيفين، والمعينات. كل مهندس ينقاس على وزنه هو بس، والترتيب أبجدي بدون مقارنات
const MZ = { teal: '#23696A', gold: '#C9A05A', goldD: '#9A6B44', late: '#A33A2C', stop: '#8A8F94', trk: '#EEF3F2', ink: '#1F2B2B', mute: '#55605F', line: '#E2EAE9' };
const MZ_CSS = () => `${window.RASD_PRINT_FONTS || ''}@media print{@page{size:A4 landscape;margin:9mm 12mm 11mm}}
#printArea.mz{font-family:"Rasd Plex","Segoe UI",Tahoma,Arial,sans-serif;color:${MZ.ink};font-size:9.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}
#printArea.mz *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
#printArea.mz .mz-h{display:grid;grid-template-columns:170pt 1fr 170pt;align-items:center}
#printArea.mz .mz-h img.l{height:32pt;justify-self:start}#printArea.mz .mz-h img.r{height:23pt;justify-self:end}
#printArea.mz .mz-h h1{margin:0;text-align:center;font-family:"Rasd Ruqaa","Sakkal Majalla","Segoe UI",serif;font-size:23pt;font-weight:700;color:${MZ.teal};line-height:1.15}
#printArea.mz .mz-h .sub{text-align:center;font-size:8.5pt;color:${MZ.mute}}
#printArea.mz .mz-sw{display:block;width:100%;height:16pt;margin:2pt 0 1pt}
#printArea.mz .mz-meta{display:flex;justify-content:space-between;gap:10pt;font-size:8.5pt;color:${MZ.mute}}
#printArea.mz .mz-hero{display:grid;grid-template-columns:118pt 1fr;gap:22pt;align-items:center;margin:8pt 0 0}#printArea.mz .mz-cols{display:grid;grid-template-columns:minmax(0,1fr) 228pt;gap:22pt;margin-top:4pt}#printArea.mz .mz-side{border-inline-start:0.75pt solid ${MZ.line};padding-inline-start:16pt}#printArea.mz .mz-side .mz-k{margin-bottom:5pt}#printArea.mz .mz-side .mz-sig{grid-template-columns:1fr;gap:16pt;margin-top:18pt}#printArea.mz .mz-side .mz-sig>div:nth-child(2){display:none}
#printArea.mz .mz-ring{position:relative;width:118pt;height:118pt}
#printArea.mz .mz-ring svg{width:118pt;height:118pt}
#printArea.mz .mz-ring div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
#printArea.mz .mz-ring b{font-family:"Rasd Readex","Segoe UI",sans-serif;font-size:27pt;font-weight:700;color:${MZ.teal};line-height:1.05}
#printArea.mz .mz-ring span{font-size:8.5pt;color:${MZ.mute}}
#printArea.mz .mz-fx{display:grid;grid-template-columns:repeat(3,1fr);gap:9pt 8pt}
#printArea.mz .mz-fx div{border-inline-start:1.5pt solid ${MZ.gold};padding:3pt 9pt}
#printArea.mz .mz-fx b{font-family:"Rasd Readex","Segoe UI",sans-serif;display:block;font-size:17pt;font-weight:600;line-height:1.15}
#printArea.mz .mz-fx span{font-size:8.5pt;color:${MZ.mute}}
#printArea.mz h2{font-family:"Rasd Readex","Segoe UI",sans-serif;display:flex;align-items:center;gap:7pt;margin:9pt 0 4pt;font-size:11.5pt;font-weight:600;color:${MZ.teal};border:0;padding:0;break-after:avoid}
#printArea.mz h2 i{width:6.5pt;height:6.5pt;background:${MZ.gold};transform:rotate(45deg);flex:none}
#printArea.mz .mz-lg{display:flex;flex-wrap:wrap;gap:12pt;font-size:8pt;color:${MZ.mute};margin-bottom:7pt}
#printArea.mz .mz-lg span{display:flex;align-items:center;gap:4pt}#printArea.mz .mz-lg i{width:7pt;height:7pt;border-radius:50%}
#printArea.mz .mz-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:5pt}#printArea.mz .mz-full .mz-cards{grid-template-columns:repeat(4,1fr)}
#printArea.mz .mz-card{display:flex;align-items:center;gap:7pt;padding:4pt 7pt;border:0.75pt solid ${MZ.line};border-radius:7pt;break-inside:avoid}
#printArea.mz .mz-card svg{width:32pt;height:32pt;flex:none}
#printArea.mz .mz-card .n{font-weight:600;font-size:9.5pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#printArea.mz .mz-card .m{font-size:8.5pt}#printArea.mz .mz-card .m b{font-family:"Rasd Readex","Segoe UI",sans-serif;color:${MZ.teal}}
#printArea.mz .mz-card .x{font-size:7.5pt;color:${MZ.mute}}
#printArea.mz .mz-two{display:grid;grid-template-columns:1fr 1fr;gap:28pt;break-inside:avoid}#printArea.mz .mz-end{display:flex;flex-direction:column;justify-content:flex-end}#printArea.mz .mz-end .mz-sig{margin-top:0}
#printArea.mz .mz-k{margin-bottom:7pt}#printArea.mz .mz-k div:first-child{display:flex;justify-content:space-between;font-size:8.5pt}
#printArea.mz .mz-bar{display:flex;height:6.5pt;margin-top:3pt;background:${MZ.trk};border-radius:4pt;overflow:hidden}
#printArea.mz .mz-t{width:100%;border-collapse:collapse;font-size:8.5pt}
#printArea.mz .mz-t th{font-weight:400;color:${MZ.mute};text-align:start;padding:2pt 4pt;border-bottom:1.2pt solid ${MZ.teal};background:none}
#printArea.mz .mz-t td{padding:2.2pt 4pt;border-bottom:0.75pt solid ${MZ.line};vertical-align:middle;background:none}
#printArea.mz .mz-t td.c,#printArea.mz .mz-t th.c{text-align:center}
#printArea.mz .mz-sig{display:grid;grid-template-columns:1fr 80pt 1fr;gap:14pt;align-items:end;margin-top:22pt;font-size:9pt;break-inside:avoid}
#printArea.mz .mz-sig div.s{border-top:0.75pt solid ${MZ.teal};padding-top:4pt}
#printArea.mz .mz-pg{break-before:page}
#printArea.mz .mz-ph{display:flex;align-items:center;justify-content:space-between}
#printArea.mz .mz-ph img.l{height:24pt}#printArea.mz .mz-ph img.r{height:18pt}
#printArea.mz .mz-ph span{font-family:"Rasd Ruqaa","Sakkal Majalla","Segoe UI",serif;font-size:15pt;font-weight:700;color:${MZ.teal}}
#printArea.mz .mz-who{display:grid;grid-template-columns:1fr auto;gap:16pt;align-items:end;margin:10pt 0 8pt}
#printArea.mz .mz-who small{display:flex;align-items:center;gap:6pt;font-size:8.5pt;color:${MZ.mute}}
#printArea.mz .mz-who small i{width:6pt;height:6pt;background:${MZ.gold};transform:rotate(45deg)}
#printArea.mz .mz-who h3{font-family:"Rasd Readex","Segoe UI",sans-serif;margin:1pt 0 0;font-size:17pt;font-weight:600;display:block}
#printArea.mz .mz-nums{display:flex;gap:14pt}
#printArea.mz .mz-nums div{text-align:center}#printArea.mz .mz-nums b{font-family:"Rasd Readex","Segoe UI",sans-serif;display:block;font-size:15pt;font-weight:600}#printArea.mz .mz-nums span{font-size:7.5pt;color:${MZ.mute}}
#printArea.mz .mz-log{table-layout:fixed}#printArea.mz .mz-log td .p{font-weight:600}#printArea.mz .mz-log td .d{color:${MZ.mute};font-size:7.5pt}
#printArea.mz .mz-tag{display:inline-block;padding:0.5pt 5pt;border-radius:3pt;font-size:7.5pt;white-space:nowrap}
#printArea.mz .mz-st{display:inline-flex;align-items:center;gap:3pt}#printArea.mz .mz-st i{flex:none}#printArea.mz .mz-st i{width:5.5pt;height:5.5pt;border-radius:50%}
#printArea.mz .mz-f{margin-top:8pt;padding-top:4pt;border-top:0.75pt solid ${MZ.line};font-size:7.5pt;color:${MZ.mute};display:flex;justify-content:space-between}
#printArea.mz tr{break-inside:avoid}#printArea.mz thead{display:table-header-group}
@media print{@page{@bottom-center{content:counter(page) " / " counter(pages);direction:ltr;font-family:"Rasd Readex","Segoe UI",Tahoma,sans-serif;font-size:8pt;color:#55605F}}}`;
function mzSwords(small) {
  const w = small ? 90 : 700, h = small ? 16 : 26, m = w / 2, y = h / 2;
  return `<svg class="${small ? '' : 'mz-sw'}" viewBox="0 0 ${w} ${h}" ${small ? `width="68pt" height="12pt"` : ''} preserveAspectRatio="none" aria-hidden="true"><path d="M0 ${h * .2} Q ${m} ${h * .15} ${m} ${y} Q ${m} ${h * .85} ${w} ${h * .8}" fill="none" stroke="${MZ.gold}" stroke-width="1.4"/><path d="M0 ${h * .8} Q ${m} ${h * .85} ${m} ${y} Q ${m} ${h * .15} ${w} ${h * .2}" fill="none" stroke="${MZ.gold}" stroke-width="1.4"/>${small ? '' : `<rect x="${m - 5}" y="${y - 5}" width="10" height="10" transform="rotate(45 ${m} ${y})" fill="${MZ.teal}"/>`}</svg>`;
}
// حلقة مقسومة على الحالات، من وزن الشخص أو الفريق نفسه
function mzRing(r, size, rad, sw, outer) {
  const C = 2 * Math.PI * rad, c = size / 2; let off = 0, segs = '';
  for (const [v, col] of [[r.done, MZ.teal], [r.run, MZ.gold], [r.late, MZ.late], [r.stop, MZ.stop]]) {
    if (!(v > 0) || !(r.assigned > 0)) continue;
    const L = v / r.assigned * C;
    segs += `<circle cx="${c}" cy="${c}" r="${rad}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-dasharray="${L.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 ${c} ${c})"/>`;
    off += L;
  }
  return `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${c - outer / 2 - 0.5}" fill="none" stroke="${MZ.gold}" stroke-width="${outer}"/><circle cx="${c}" cy="${c}" r="${rad}" fill="none" stroke="${MZ.trk}" stroke-width="${sw}"/>${segs}</svg>`;
}
function mzName(n) { return String(n || '').replace(/^(م|د|أ|ا)\.\s*/, '').trim(); }
function mzDoPrint(scope, p, o) {
  const cut = cutoffISO(p.e);
  const lang = curLang() === 'en';
  const all = stats(scope, p.s, p.e);
  const people = dashPeople().map(pr => Object.assign(stats(scope.filter(t => t.user_id === pr.id), p.s, p.e), { name: pr.full_name || pr.email, id: pr.id, unitsOf: [...new Set(scope.filter(t => t.user_id === pr.id && inPeriod(t, p.s, p.e)).map(t => t.unit).filter(Boolean))] }))
    .sort((a, b) => mzName(a.name).localeCompare(mzName(b.name), 'ar'));
  const active = people.filter(r => r.count);
  const idle = people.filter(r => !r.count);
  const rate = r => (r.done + r.late) > 0 ? pct(r.done / (r.done + r.late)) : '-';
  const scopeTxt = [S.dash.who ? whoLabel() : 'كل الموظفين', S.dash.kind || 'كل أنواع العمل'].join('، ');
  const legend = `<div class="mz-lg"><span><i style="background:${MZ.teal}"></i>منجز</span><span><i style="background:${MZ.gold}"></i>جاري ضمن المدة</span><span><i style="background:${MZ.late}"></i>متأخر</span><span><i style="background:${MZ.stop}"></i>متوقف لسبب خارجي</span></div>`;
  const pageHead = `<div class="mz-ph"><img class="l" src="sdrpy.png" alt=""><span>تقرير منجزات الفريق، ${esc(p.label)}</span><img class="r" src="amr.png" alt=""></div>${mzSwords(false)}`;
  const foot = `<div class="mz-f"><span>منصة رصد، فريق الدعم الفني</span><span>طبع في ${fmt(new Date())}</span></div>`;
  let h = `<style>${MZ_CSS()}</style>`;
  const first = o.k || o.u;
  if (first) {
    h += `<header class="mz-h"><img class="l" src="sdrpy.png" alt=""><div><h1>تقرير منجزات الفريق</h1><div class="sub">منصة رصد، فريق الدعم الفني</div></div><img class="r" src="amr.png" alt=""></header>${mzSwords(false)}
      <div class="mz-meta"><span>الفترة: ${esc(p.label)}</span><span>تاريخ القياس: ${fmt(cut)}</span><span>النطاق: ${esc(scopeTxt)}</span></div>`;
  }
  // الطباعة أفقية: الصفحة الأولى فيها الحلقة والأرقام ونوع العمل في صف واحد، والبطاقات أربعة في الصف، والوحدات مع التوقيعات تحت
  const kr = o.u ? kindRows(scope, p) : [];
  const kindHtml = `<h2><i></i>حسب نوع العمل</h2>${kr.map(r => `<div class="mz-k"><div><b style="font-weight:600">${esc(r.name)}</b><span>${r.count} مهمة، ${r1(r.assigned)} وزنا، منجز ${r1(r.done)}</span></div><div class="mz-bar"><i style="width:${all.assigned ? (r.done / all.assigned * 100).toFixed(1) : 0}%;background:${MZ.teal}"></i><i style="width:${all.assigned ? ((r.assigned - r.done) / all.assigned * 100).toFixed(1) : 0}%;background:#9DC1BF"></i></div></div>`).join('') || '<div class="mz-lg">ما فيه مهام في الفترة</div>'}<div class="mz-lg">الداكن هو المنجز، والفاتح هو الباقي من الوزن المسند لنفس النوع.</div>`;
  let unitsHtml = '';
  if (o.u) {
    const units = {};
    for (const t of scope) { if (!inPeriod(t, p.s, p.e)) continue; const st = statusAt(t, cut); const u = units[t.unit] ||= { name: t.unit || 'غير محددة', assigned: 0, done: 0, late: 0 }; u.assigned += t._w; if (st === 'done') u.done += t._w; if (st === 'late') u.late += t._w; }
    const us = Object.values(units).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    unitsHtml = `<h2><i></i>حسب الوحدة أو المحفظة</h2><table class="mz-t"><thead><tr><th>الوحدة</th><th class="c">المسند</th><th class="c">المنجز</th><th class="c">المتأخر</th></tr></thead><tbody>${us.map(u => `<tr><td>${esc(u.name)}</td><td class="c">${r1(u.assigned)}</td><td class="c">${r1(u.done)}</td><td class="c">${r1(u.late)}</td></tr>`).join('') || '<tr><td colspan="4">ما فيه مهام في الفترة</td></tr>'}</tbody></table>`;
  }
  const sig = `<div class="mz-sig"><div class="s">أعده: ..............................</div><div style="text-align:center">${mzSwords(true)}</div><div class="s">اعتمده: ..............................</div></div>`;
  if (o.k) {
    const hero = `<section class="mz-hero"><div class="mz-ring">${mzRing(all, 214, 86, 13, 3)}<div><span>أنجز الفريق</span><b>${r1(all.done)}</b><span>من ${r1(all.assigned)} وزنا</span></div></div>
      <div class="mz-fx"><div><b style="color:${MZ.teal}">${rate(all)}</b><span>نسبة الإنجاز</span></div><div><b>${all.ontimeRate === null ? '-' : pct(all.ontimeRate)}</b><span>الالتزام بالمواعيد</span></div><div><b>${all.count}</b><span>مهمة في الفترة</span></div>
      <div><b style="color:${MZ.goldD}">${r1(all.run)}</b><span>جاري ضمن المدة</span></div><div><b style="color:${MZ.late}">${r1(all.late)}</b><span>وزن متأخر</span></div><div><b style="color:${MZ.stop}">${r1(all.stop)}</b><span>متوقف لسبب خارجي</span></div></div></section>
      <h2><i></i>إنجاز كل موظف من الوزن المسند له</h2>${legend}
      <div class="mz-cards">${active.map(r => { const ex = [r.run ? `جاري ${r1(r.run)}` : '', r.late ? `متأخر ${r1(r.late)}` : '', r.stop ? `متوقف ${r1(r.stop)}` : ''].filter(Boolean).join('، ') || 'كل المسند منجز'; return `<div class="mz-card">${mzRing(r, 52, 20, 6, 1)}<div style="min-width:0"><div class="n">${esc(r.name)}</div><div class="m">منجز <b>${r1(r.done)}</b> من ${r1(r.assigned)} وزنا، ${r.count} مهمة</div><div class="x">${ex}</div></div></div>`; }).join('')}</div>
      ${idle.length ? `<div class="mz-lg" style="margin-top:6pt">لا توجد مهام مسجلة خلال الفترة: ${idle.map(r => esc(r.name)).join('، ')}</div>` : ''}`;
    // الصفحة الأفقية عمودين: الفريق والمهندسين يمين، ونوع العمل والوحدات والتوقيعات في الجنب
    h += o.u ? `<section class="mz-cols"><div class="mz-main">${hero}</div><aside class="mz-side">${kindHtml}${unitsHtml}${sig}</aside></section>${foot}` : `<div class="mz-full">${hero}</div>${sig}${foot}`;
  } else if (o.u) {
    h += `<section class="mz-two"><div>${kindHtml}</div><div>${unitsHtml}</div></section>${sig}${foot}`;
  }
  if (o.t) {
    let firstLog = !first;
    for (const r of people) {
      const ts = scope.filter(t => t.user_id === r.id && inPeriod(t, p.s, p.e)).sort((a, b) => a.received_date.localeCompare(b.received_date));
      if (!ts.length) continue;
      h += `<section class="${firstLog ? '' : 'mz-pg'}">${pageHead}
        <div class="mz-who"><div><small><i></i>سجل المهام</small><h3>${esc(r.name)}</h3><small style="gap:0">${esc(r.unitsOf.join('، '))}</small></div>
        <div class="mz-nums"><div><b>${r.count}</b><span>مهمة</span></div><div><b>${r1(r.assigned)}</b><span>وزن مسند</span></div><div><b style="color:${MZ.teal}">${r1(r.done)}</b><span>منجز</span></div><div><b style="color:${MZ.goldD}">${r1(r.run)}</b><span>جاري</span></div><div style="border-inline-start:1.5pt solid ${MZ.gold};padding-inline-start:10pt"><b>${rate(r)}</b><span>نسبة الإنجاز</span></div></div></div>
        <table class="mz-t mz-log"><thead><tr><th class="c" style="width:4%">م</th><th style="width:36%">المشروع وما تم</th><th style="width:13%">الوحدة</th><th class="c" style="width:9%">نوع العمل</th><th class="c" style="width:7%">الاستلام</th><th class="c" style="width:7.5%">الاستحقاق</th><th class="c" style="width:7%">الإنجاز</th><th class="c" style="width:5%">الوزن</th><th style="width:11.5%">الحالة</th></tr></thead>
        <tbody>${ts.map((t, i) => { const vs = visStatus(t, cut); const k = kindOf(t); const col = { done: MZ.teal, run: MZ.gold, near: MZ.goldD, late: MZ.late, stop: MZ.stop }[vs]; const tag = k === 'إعداد' ? `border:0.75pt solid #9DC1BF;color:${MZ.teal}` : k === 'تطوير' ? `background:${MZ.gold};color:${MZ.ink}` : k ? `background:${MZ.teal};color:#fff` : `color:${MZ.mute}`; return `<tr><td class="c">${i + 1}</td><td><div class="p">${esc(t.project)}${t.entity ? `<span style="color:${MZ.mute};font-weight:400">، ${esc(t.entity)}</span>` : ''}${t.urgent ? ` <span style="color:${MZ.late};font-size:7.5pt">عاجلة</span>` : ''}</div>${t.description ? `<div class="d">${esc(t.description)}</div>` : ''}${t.stop_reason ? `<div class="d">${esc(t.stop_reason)}</div>` : ''}</td><td>${esc(t.unit)}</td><td class="c"><span class="mz-tag" style="${tag}">${esc(k || 'غير محدد')}</span></td><td class="c">${fmt(t.received_date).slice(0, 5)}</td><td class="c">${fmt(t._due).slice(0, 5)}</td><td class="c">${t.done_date && t.done_date <= cut ? fmt(t.done_date).slice(0, 5) : 'قيد التنفيذ'}</td><td class="c">${r1(t._w)}</td><td><span class="mz-st"><i style="background:${col}"></i>${ST[vs].label}</span></td></tr>`; }).join('')}</tbody></table>${foot}</section>`;
      firstLog = false;
    }
  }
  let area = document.getElementById('printArea'); if (area) area.remove();
  area = document.createElement('div'); area.id = 'printArea'; area.className = 'mz'; area.dir = lang ? 'ltr' : 'rtl'; area.innerHTML = h;
  document.body.appendChild(area); translateTree(area);
  document.body.classList.add('printing');
  const imgs = [...area.querySelectorAll('img')];
  // ننتظر الصور والخطوط المضمنة قبل الطباعة، وبحد أقصى 3 ثواني
  const fonts = document.fonts ? ["400 12px 'Rasd Plex'", "600 12px 'Rasd Plex'", "600 12px 'Rasd Readex'", "700 12px 'Rasd Readex'", "700 12px 'Rasd Ruqaa'"].map(f => document.fonts.load(f, 'منجز 123').catch(() => 0)) : [];
  Promise.race([Promise.all([...imgs.map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })), ...fonts]), new Promise(r => setTimeout(r, 3000))]).then(() => {
    setTimeout(() => { window.print(); }, 150);
  });
  window.addEventListener('afterprint', function done() { document.body.classList.remove('printing'); area.remove(); window.removeEventListener('afterprint', done); });
}

// نافذة الطباعة الجديدة: تتركب في آخر live.js فوق الإضافات القديمة للطباعة
function mzOpenPrint(scope, p) {
  modal(`<h2>${ICON.print}<span>طباعة التقرير</span></h2>
    <p class="hint" style="margin-top:0">${esc(p.label)}${S.dash.who || S.dash.kind ? '، ' + esc([whoLabel(), S.dash.kind].filter(Boolean).join('، ')) : ''}. التقرير يطلع بنفس أرقام المؤشرات.</p>
    <div class="stack" style="gap:12px;margin:10px 0 18px">
      <label class="check"><input type="checkbox" id="pK" checked><span class="box"></span>الملخص وإنجاز كل موظف</label>
      <label class="check"><input type="checkbox" id="pU" checked><span class="box"></span>حسب نوع العمل والوحدة</label>
      <label class="check"><input type="checkbox" id="pT" checked><span class="box"></span>سجل المهام بالتفصيل</label>
    </div>
    <div class="foot"><span class="grow"></span><button class="btn ghost" id="pX">إلغاء</button><button class="btn primary" id="pGo">${ICON.print}طباعة</button></div>`, (bg, close) => {
    $('#pX', bg).onclick = close;
    $('#pGo', bg).onclick = () => { const o = { k: $('#pK', bg).checked, u: $('#pU', bg).checked, t: $('#pT', bg).checked }; if (!o.k && !o.u && !o.t) { toast('اختار جزء واحد على الأقل', 1); return; } close(); mzDoPrint(scope, p, o); };
  });
}
function doPrint(scope, p, o) { return mzDoPrint(scope, p, o); }

// ---------- releases and updates ----------
// سجل التحديثات: آخر تحديث ظاهر، والباقي مطوي لين تضغط "عرض السجل السابق"
function relLog(title, items, when) {
  if (!items.length) return '';
  const row = r => `<div><div class="rh"><b>${esc(r.version)}</b><span class="hint">${fmt(new Date(when(r)))}</span></div><p>${esc(r.notes || 'بدون ملاحظات')}</p></div>`;
  const rest = items.slice(1);
  return `<h4 class="sub">${title}</h4><div class="rlog">${row(items[0])}</div>`
    + (rest.length ? `<details class="rmore"><summary>عرض السجل السابق (${rest.length})</summary><div class="rlog">${rest.map(row).join('')}</div></details>` : '');
}
function cmpVer(a, b) { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; }
async function checkRelease(manual) {
  try {
    const r = await rest.get('app_releases?select=*&order=published_at.desc&limit=20');
    r.sort((a, b) => cmpVer(b.version, a.version));
    const pub = r.filter(x => (x.status || 'published') === 'published');
    S.drafts = r.filter(x => x.status === 'draft');
    S.releases = pub; S.latest = pub[0] || null;
    S.release = S.latest && cmpVer(S.latest.version, CFG.version) > 0 ? S.latest : null;
    try { const st = await local('/api/ui/status'); S.uiActive = st.active; S.uiPreview = st.preview; } catch (e) { }
    if (S.isAdmin) {
      try { S.uiBundles = await sb('/rest/v1/ui_bundles?select=version,notes,status,min_app,created_at,published_at&order=created_at.desc&limit=12'); } catch (e) { S.uiBundles = []; }
      // نعرض للنشر بس النسخ اللي في الجهاز وهي أحدث من البرنامج الحالي ومن آخر إصدار منشور
      // (كان يقارن بمتغير مو معرف، فيطلع ملف قديم زي 1.8.8 كأنه نسخة جديدة)
      const top = [CFG.version, S.latest && S.latest.version].filter(Boolean).sort((a, b) => cmpVer(b, a))[0] || '0.0.0';
      try { S.localRels = ((await local('/api/releases/local')).files || []).filter(f => cmpVer(f.version, top) > 0); } catch (e) { S.localRels = []; }
    }
    if (manual) toast(S.release ? `فيه تحديث جديد: الإصدار ${S.release.version}` : 'عندك آخر إصدار');
  } catch (e) { if (manual) toast(e.message, 1); }
}
// تمهيد البرامج الأقدم من 1.8.11: هذي البرامج ما تعرف تنزل من المخزن الخاص، فالصفحة تنزل المثبت بجلسة العضو
// من عنوان Supabase المضبوط ومخزن releases-private بس، بدون تحويل، وتتأكد من الاسم والحجم والبصمة ورقم الإصدار
// قبل ما تحفظه. الموظف يفتح الملف بنفسه، وما فيه تثبيت تلقائي. ملف EXE واحد بس (مو مقسم ولا مضغوط).
const BOOT_MAX = 50 * 1024 * 1024; // نفس حد ملف المخزن الخاص
function supabaseOrigin() {
  try {
    const u = new URL(CFG.supabaseUrl);
    if (u.protocol === 'https:' && !u.username && !u.password && (u.pathname === '/' || u.pathname === '') && !u.search && !u.hash) return u.origin;
  } catch (e) { }
  return '';
}
async function saveInstaller(rel) {
  const name = `Rasd-${rel.version}.exe`;
  if (!/^\d+\.\d+\.\d+$/.test(String(rel.version)) || rel.file_path !== name) throw new Error('ملف التحديث غير معتمد');
  if ((rel.parts || 1) !== 1 || (rel.encoding || 'raw') !== 'raw') throw new Error('هذا التحديث مقسم أو مضغوط وما ينفع يتنزل من الصفحة، اطلب المثبت من الأدمن');
  const size = Number(rel.size), sha = String(rel.sha256 || '').toLowerCase();
  if (!Number.isInteger(size) || size <= 0 || size > BOOT_MAX || !/^[0-9a-f]{64}$/.test(sha)) throw new Error('بيانات التحديث ناقصة، اطلب المثبت من الأدمن');
  const origin = supabaseOrigin(); if (!origin) throw new Error('رابط التحديث غير معتمد');
  await refreshIfNeeded();
  if (!session || !session.access_token) throw new Error('سجل دخول من جديد وحاول التحديث مرة ثانية');
  let res;
  try {
    res = await fetch(`${origin}/storage/v1/object/authenticated/releases-private/${name}`, {
      headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + session.access_token },
      redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
  } catch (e) { throw new Error('تعذر تنزيل التحديث، تأكد من الاتصال بالإنترنت'); }
  if (res.status === 401 || res.status === 403) throw new Error('ما قدرت أنزل التحديث بحسابك. سجل دخول من جديد وحاول');
  if (!res.ok || !res.body) throw new Error('ملف التحديث غير موجود على الخادم');
  // القراءة تقف أول ما يزيد الحجم عن المسجل، فما ينحفظ ملف أكبر ولا يمتلي الجهاز
  const reader = res.body.getReader(), chunks = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    total += value.byteLength;
    if (total > size) { try { reader.cancel(); } catch (e) { } throw new Error('ملف التحديث غير مطابق للنسخة المنشورة'); }
    chunks.push(value);
  }
  if (total !== size) throw new Error('ملف التحديث غير مطابق للنسخة المنشورة');
  const buf = new Uint8Array(size); let at = 0; for (const c of chunks) { buf.set(c, at); at += c.byteLength; }
  const got = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), x => x.toString(16).padStart(2, '0')).join('');
  if (got !== sha || readMarker(buf.buffer) !== rel.version) throw new Error('ملف التحديث غير مطابق للنسخة المنشورة');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function applyUpdate(rel) {
  const close = modal(`<div class="upd-run"><div class="upd-ring"><span class="spin"></span></div><h2 style="justify-content:center">جاري تنزيل التحديث</h2>
    <p class="hint" id="updMsg">الإصدار ${esc(rel.version)}، لا تقفل التطبيق</p></div>`);
  try {
    const base = { sha256: rel.sha256, version: rel.version, parts: rel.parts || 1, encoding: rel.encoding || 'raw' };
    let r;
    if (rel.storage_bucket === 'releases-private' && cmpVer(CFG.version, '1.8.11') < 0) {
      // برنامج قديم: نحفظ المثبت بس، والتثبيت يدوي
      if (document.body.classList.contains('web')) throw new Error('تحديث برنامج ويندوز يتم من جهاز الكمبيوتر');
      const m = document.getElementById('updMsg'); if (m) m.textContent = 'جاري تنزيل المثبت والتأكد من بصمته';
      await saveInstaller(rel);
      const box = document.querySelector('.upd-run');
      if (box) {
        box.innerHTML = `<h2 style="justify-content:center">تم حفظ المثبت</h2>
          <p class="hint">حفظت مثبت رصد ${esc(rel.version)} في مجلد التنزيلات باسم ${esc(rel.file_path)} بعد ما تأكدت من بصمته.</p>
          <p class="hint"><b>لو طلع لك تنبيه تنزيل فوق يسأل عن الملف، اختر احتفاظ (Keep) عشان يكمل الحفظ.</b></p>
          <p class="hint">التطبيق ما بيتحدث تلقائي: بعدها اقفل رصد وافتح الملف من التنزيلات عشان تثبته.</p>
          <div class="row" style="justify-content:center"><button type="button" class="btn primary" id="updOk">تمام</button></div>`;
        const ok = document.getElementById('updOk'); if (ok) ok.onclick = close;
      } else { close(); toast(`تم حفظ مثبت رصد ${rel.version} في مجلد التنزيلات. لو طلع لك تنبيه تنزيل اختر احتفاظ، وبعدها اقفل رصد وافتح الملف عشان تثبته`); }
      return;
    }
    if (rel.storage_bucket === 'releases-private') {
      // المخزن الخاص في البرنامج 1.8.11 والأحدث: البرنامج ينزل بجلستك من عنوان Supabase المضبوط بس ويثبت تلقائي
      await refreshIfNeeded();
      if (!session || !session.access_token) throw new Error('سجل دخول من جديد وحاول التحديث مرة ثانية');
      r = await local('/api/update/apply', Object.assign(base, { bucket: 'releases-private', file: rel.file_path, token: session.access_token }));
    } else if (!rel.storage_bucket || rel.storage_bucket === 'releases') {
      const url = CFG.supabaseUrl + '/storage/v1/object/public/releases/' + encodeURIComponent(rel.file_path);
      r = await local('/api/update/apply', Object.assign(base, { url }));
    } else {
      throw new Error('مخزن التحديث غير معتمد');
    }
    if (!r.ok) throw new Error(r.error || 'تعذر التحديث');
    const m = document.getElementById('updMsg'); if (m) m.textContent = 'تم التنزيل والتثبيت تلقائي: التطبيق بيقفل ويفتح بالنسخة الجديدة خلال ثواني';
    setTimeout(() => window.close(), 2500);
  } catch (e) { close(); toast(e.message, 1); }
}
function readMarker(buf) {
  const b = new Uint8Array(buf), key = 'RASD_BUILD_VERSION=';
  const k = Array.from(key, c => c.charCodeAt(0));
  outer: for (let i = 0; i < b.length - 40; i++) {
    for (let j = 0; j < k.length; j++) if (b[i + j] !== k[j]) continue outer;
    let v = ''; for (let p = i + k.length; p < i + k.length + 20 && b[p] !== 59; p++) v += String.fromCharCode(b[p]);
    if (/^\d+\.\d+\.\d+$/.test(v)) return v;
  }
  return '';
}
async function publishRelease(file, notes, onStep) {
  const buf = await file.arrayBuffer();
  const ver = readMarker(buf);
  if (!ver) throw new Error('الملف ما فيه رقم إصدار، تأكد إنه ملف تثبيت رصد');
  if (S.releases && S.releases.some(r => r.version === ver)) throw new Error(`الإصدار ${ver} منشور من قبل`);
  onStep('حساب بصمة الملف');
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), x => x.toString(16).padStart(2, '0')).join('');
  onStep('رفع الملف');
  await refreshIfNeeded();
  const path = `Rasd-${ver}.exe`;
  const res = await fetch(`${CFG.supabaseUrl}/storage/v1/object/releases/${path}`, { method: 'POST', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/octet-stream', 'x-upsert': 'true' }, body: buf });
  if (!res.ok) { let j = null; try { j = await res.json(); } catch (e) { } throw new Error(errText(j, res.status)); }
  onStep('تسجيل الإصدار');
  await rest.insert('app_releases', { version: ver, notes: notes.trim(), file_path: path, sha256: hash, size: buf.byteLength, published_by: S.me.id });
  return ver;
}

// ---------- notifications ----------
function nState() { try { return JSON.parse((S.settings.extra || {}).notes || '{}'); } catch (e) { return {}; } }
function nSave(st) { S.settings.extra = Object.assign({}, S.settings.extra, { notes: JSON.stringify(st) }); local('/api/settings', { extra: { notes: JSON.stringify(st) } }).catch(() => {}); }
function workdaysLeft(fromISO, toISO) { let c = 0, d = parse(fromISO); const end = parse(toISO); while (d < end) { d = addDays(d, 1); if (!isWeekend(d)) c++; } return c; }
function buildNotes() {
  const out = [], today = todayISO();
  if (S.uiActive && CFG.uiVersion && S.uiActive !== CFG.uiVersion) out.push({ id: 'ui-' + S.uiActive, kind: 'update', title: 'وصل تحديث جديد', body: 'اضغط هنا عشان يشتغل عندك', act: 'reload' });
  if (S.isAdmin) for (const b of (S.uiBundles || []).filter(x => x.status === 'draft')) out.push({ id: 'uid-' + b.version, kind: 'draft', title: 'تحديث جاهز للنشر', body: `${b.version}${b.notes ? '، ' + b.notes.split('\n')[0] : ''}`, act: 'update' });
  if (S.isAdmin) for (const f of S.localRels || []) out.push({ id: 'local-' + f.version, kind: 'draft', title: 'نسخة جديدة جاهزة للنشر', body: `الإصدار ${f.version}، راجعها وانشرها للفريق`, act: 'update' });
  if (S.isAdmin) for (const d of S.drafts || []) out.push({ id: 'draft-' + d.version, kind: 'draft', title: 'نسخة جديدة جاهزة للنشر', body: `الإصدار ${d.version}، راجعها وانشرها للفريق`, act: 'update' });
  if (S.release) out.push({ id: 'upd-' + S.release.version, kind: 'update', title: 'تحديث جديد متاح', body: `الإصدار ${S.release.version}` + (S.release.notes ? '، ' + S.release.notes.split('\n')[0] : ''), act: 'update' });
  const mine = S.tasks.filter(t => t.user_id === S.me.id && !t.done_date && !t.stop_reason && !isOngoing(t, today));
  for (const t of mine) {
    if (today > t._due) out.push({ id: `late-${t.id}-${t._due}`, kind: 'late', title: 'مهمة تجاوزت موعدها', body: `${t.project}، كان الاستحقاق ${fmt(t._due)}`, task: t.id });
    else { const left = workdaysLeft(today, t._due); if (left <= 2) out.push({ id: `due-${t.id}-${t._due}`, kind: 'due', title: left === 0 ? 'اليوم آخر يوم للمهمة' : left === 1 ? 'باقي يوم عمل واحد على المهمة' : 'باقي يومين عمل على المهمة', body: `${t.project}، الاستحقاق ${fmt(t._due)}`, task: t.id }); }
  }
  if (S.sugs.length) { const top = S.sugs.map(s => s.id).sort().pop(); out.push({ id: 'sug-' + top + '-' + S.sugs.length, kind: 'new', title: 'مهام جديدة من الإيميل', body: S.sugs.length === 1 ? 'مقترح واحد جاهز للإضافة' : `${S.sugs.length} مقترحات جاهزة للإضافة`, act: 'email' }); }
  if (isManager()) {
    const since = iso(addDays(new Date(), -3));
    const fresh = S.tasks.filter(t => t.user_id !== S.me.id && t.created_at && t.created_at.slice(0, 10) >= since);
    if (fresh.length) { const last = fresh.map(t => t.created_at).sort().pop(); const names = [...new Set(fresh.map(t => nameOf(t.user_id)))]; out.push({ id: 'team-' + last, kind: 'team', title: 'مهام جديدة سجلها الفريق', body: `${fresh.length} مهمة من ${names.slice(0, 3).join('، ')}${names.length > 3 ? ' وغيرهم' : ''}`, act: 'tasks' }); }
  }
  const order = { draft: 0, update: 0, late: 1, due: 2, new: 3, team: 4 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}
const NICON = {
  draft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/></svg>',
  update: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',
  late: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5"/><path d="M12 16h.01"/></svg>',
  due: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/></svg>',
  new: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/></svg>',
};
ICON.bell = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
ICON.msync = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7"/><path d="m3 7 9 6 9-6"/><path d="M21 16a3 3 0 1 1-1-2.2"/><path d="M21 13v2h-2"/></svg>';
ICON.globe = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/></svg>';
function unreadNotes() { const st = nState(); return S.notes.filter(n => !(st.read || {})[n.id]); }
function refreshNotes() {
  if (!session || !S.me) return;
  // التنبيه الممسوح يختفي لين يتغير سببه (مثلا موعد مهمة جديد يطلع تنبيه جديد برقم مختلف)
  const all = buildNotes();
  const st = nState(); st.read = st.read || {}; st.told = st.told || {}; st.gone = st.gone || {};
  const ids = new Set(all.map(n => n.id));
  for (const k of Object.keys(st.read)) if (!ids.has(k)) delete st.read[k];
  for (const k of Object.keys(st.told)) if (!ids.has(k)) delete st.told[k];
  for (const k of Object.keys(st.gone)) if (!ids.has(k)) delete st.gone[k];
  S.notes = all.filter(n => !st.gone[n.id]);
  let told = false;
  for (const n of S.notes) {
    if (st.read[n.id] || st.told[n.id]) continue;
    st.told[n.id] = 1; told = true;
    if ('Notification' in window && Notification.permission === 'granted') {
      try { const x = new Notification(T(n.title), { body: T(n.body), icon: 'icon.png', tag: n.id }); x.onclick = () => { window.focus(); openNote(n); x.close(); }; } catch (e) { }
    } else if (n.kind === 'update') toast(`${n.title}: ${n.body}`);
  }
  if (told) nSave(st);
  const b = document.getElementById('bellBadge'); const c = unreadNotes().length;
  if (b) { b.textContent = c; b.classList.toggle('hidden', !c); }
  const ub = document.getElementById('updDot'); if (ub) ub.classList.toggle('hidden', !S.release);
}
function openNote(n) {
  const st = nState(); st.read = st.read || {}; st.read[n.id] = 1; nSave(st);
  closeBell();
  if (n.act === 'reload') { location.reload(); return; }
  if (n.act === 'update') { S.page = 'settings'; S.setTab = 'updates'; render(); }
  else if (n.act === 'email') { S.page = 'email'; render(); }
  else if (n.act === 'tasks') { S.page = 'tasks'; render(); }
  else if (n.task) { const t = S.tasks.find(x => x.id === n.task); render(); if (t) openTask(t); }
}
let bellOff = null; // يشيل مستمع النقر برا اللوحة القديمة، عشان ما يقفل اللوحة الجديدة
function closeBell() { if (bellOff) { bellOff(); bellOff = null; } const p = document.getElementById('npanel'); if (p) p.remove(); }
function toggleBell() {
  if (document.getElementById('npanel')) return closeBell();
  const st = nState(); const read = st.read || {};
  const p = document.createElement('div'); p.id = 'npanel'; p.className = 'npanel';
  const perm = 'Notification' in window ? Notification.permission : 'denied';
  p.innerHTML = `<div class="nh"><b>التنبيهات</b><span class="grow"></span>${S.notes.length ? '<button class="btn sm ghost" id="nAll">تعليم الكل كمقروء</button><button class="btn sm ghost" id="nClear">مسح الكل</button>' : ''}</div>
    <div class="nlist">${S.notes.length ? S.notes.map(n => `<div class="ni k-${n.kind} ${read[n.id] ? '' : 'unread'}" data-n="${esc(n.id)}"><i>${NICON[n.kind]}</i><div><b>${esc(n.title)}</b><span>${esc(n.body)}</span></div><button type="button" class="nx" data-x="${esc(n.id)}" title="مسح التنبيه" aria-label="مسح التنبيه"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`).join('')
      : `<div class="nempty">${ICON.bell}<div>ما فيه تنبيهات الحين</div></div>`}</div>
    ${perm === 'default' ? '<div class="nf"><button class="btn sm" id="nPerm">تفعيل تنبيهات ويندوز</button><span class="hint">عشان توصلك التنبيهات حتى لو التطبيق مصغر</span></div>' : ''}`;
  document.querySelector('.top').appendChild(p);
  p.querySelectorAll('[data-n]').forEach(el => el.onclick = e => { if (e.target.closest('[data-x]')) return; openNote(S.notes.find(n => n.id === el.dataset.n)); });
  if ($('#nAll')) $('#nAll').onclick = () => { const s2 = nState(); s2.read = s2.read || {}; S.notes.forEach(n => s2.read[n.id] = 1); nSave(s2); closeBell(); refreshNotes(); };
  // مسح تنبيه واحد أو الكل: ينشال من القائمة ومن العداد، واللوحة تفضل مفتوحة
  const dismiss = list => { const s2 = nState(); s2.read = s2.read || {}; s2.gone = s2.gone || {}; list.forEach(id => { s2.gone[id] = 1; s2.read[id] = 1; }); nSave(s2); closeBell(); refreshNotes(); toggleBell(); };
  p.querySelectorAll('[data-x]').forEach(b => b.onclick = e => { e.stopPropagation(); dismiss([b.dataset.x]); });
  if ($('#nClear')) $('#nClear').onclick = () => dismiss(S.notes.map(n => n.id));
  if ($('#nPerm')) $('#nPerm').onclick = async () => { try { await Notification.requestPermission(); } catch (e) { } closeBell(); toggleBell(); };
  const h = e => { if (!p.contains(e.target) && !e.target.closest('#bellBtn')) closeBell(); };
  const t = setTimeout(() => document.addEventListener('mousedown', h), 0);
  bellOff = () => { clearTimeout(t); document.removeEventListener('mousedown', h); };
  translateTree(p);
}
async function periodic() {
  if (!session || !S.me) return;
  try { await loadTasks(); } catch (e) { }
  await checkRelease();
  refreshNotes();
}
setInterval(periodic, 10 * 60 * 1000);
setInterval(async () => { if (!session || !S.me) return; try { const st = await local('/api/ui/status'); if (st.active !== S.uiActive) { S.uiActive = st.active; refreshNotes(); if (st.active !== CFG.uiVersion) toast('وصل تحديث جديد، افتح التنبيهات واضغط عليه'); } } catch (e) { } }, 3 * 60 * 1000);
let lastFocusCheck = 0;
window.addEventListener('focus', async () => {
  if (!session || !S.me || !S.isAdmin || Date.now() - lastFocusCheck < 20000) return;
  lastFocusCheck = Date.now(); const before = (S.localRels || []).length;
  await checkRelease(); refreshNotes();
  if ((S.localRels || []).length !== before && S.page === 'settings') pageSettings();
});


// ---------- two-step verification (Google Authenticator) ----------
function jwtClaims(t) { try { const b = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(b)))); } catch (e) { return {}; } }
async function userFactors() { const u = await sb('/auth/v1/user'); return (u.factors || []).filter(f => f.factor_type === 'totp'); }
async function needsMfa() {
  if (!session || jwtClaims(session.access_token).aal === 'aal2') return null;
  // لو ما قدرنا نتأكد من التحقق بخطوتين ما ندخل (كان يدخل لو صار خطأ)
  try { return (await userFactors()).find(f => f.status === 'verified') || null; }
  catch (e) { throw new Error('تعذر التأكد من التحقق بخطوتين، تأكد من الإنترنت وحاول مرة ثانية'); }
}
async function verifyTotp(factorId, code) {
  const ch = await sb(`/auth/v1/factors/${factorId}/challenge`, { method: 'POST', body: {} });
  const j = await sb(`/auth/v1/factors/${factorId}/verify`, { method: 'POST', body: { challenge_id: ch.id, code } });
  saveSession(withExpiry(j));
}
function codeInput(id) { return `<input class="inp otp" id="${id}" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" placeholder="000000" required>`; }
function renderMfa() {
  $('#root').innerHTML = `<div class="auth"><div class="auth-wm" aria-hidden="true"><img class="corp-l" src="sd_emblem.png" alt=""><img class="corp-d" src="sd_emblem_dark.png" alt=""></div><div class="box">
    <div class="logo">${rasdMark()}<h1>التحقق بخطوتين</h1><span class="hint">افتح Google Authenticator واكتب الرقم الظاهر لرصد</span></div>
    <form class="stack" id="mfaForm">${codeInput('mCode')}<div class="err-msg" id="mErr"></div>
      <button class="btn primary" style="justify-content:center;padding:12px" id="mBtn">تأكيد</button>
      <div style="text-align:center" class="hint"><a class="link" id="mOut">الدخول بحساب ثاني</a></div></form></div></div>`;
  setTimeout(() => $('#mCode').focus(), 50);
  $('#mCode').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) $('#mfaForm').requestSubmit(); };
  $('#mOut').onclick = signOut;
  $('#mfaForm').onsubmit = async e => {
    e.preventDefault(); const code = $('#mCode').value; if (code.length !== 6) return;
    $('#mBtn').disabled = true; $('#mErr').textContent = '';
    try { await verifyTotp(S.mfa.id, code); S.mfa = null; await afterLogin(); }
    catch (err) { $('#mErr').textContent = /invalid|expired/i.test(err.message) ? 'الرقم غير صحيح أو انتهت صلاحيته، جرب الرقم الجديد' : err.message; $('#mBtn').disabled = false; $('#mCode').value = ''; $('#mCode').focus(); }
  };
}
async function openEnroll() {
  let factor;
  try {
    for (const f of (await userFactors()).filter(f => f.status !== 'verified')) await sb(`/auth/v1/factors/${f.id}`, { method: 'DELETE' }).catch(() => {});
    factor = await sb('/auth/v1/factors', { method: 'POST', body: { factor_type: 'totp', friendly_name: 'Rasd ' + Date.now(), issuer: 'Rasd' } });
  } catch (e) { toast(e.message, 1); return; }
  modal(`<h2><span>تفعيل التحقق بخطوتين</span></h2>
    <div class="enroll"><div class="qr"><img src="${factor.totp.qr_code}" alt=""></div>
      <ol class="steps"><li>نزل تطبيق Google Authenticator على جوالك.</li><li>اضغط زر الإضافة وامسح الرمز.</li><li>اكتب الرقم المكون من 6 خانات اللي يطلع لك.</li></ol></div>
    <div class="hint" style="margin:10px 0 4px">لو ما قدرت تمسح الرمز، أدخل هذا المفتاح يدويا:</div><div class="path" data-raw>${esc(factor.totp.secret)}</div>
    <form class="row" id="enForm" style="margin-top:16px;flex-wrap:nowrap">${codeInput('eCode')}<button class="btn primary" id="eBtn">تفعيل</button></form>
    <div class="err-msg" id="enErr"></div>`, (bg, close) => {
    setTimeout(() => $('#eCode', bg).focus(), 50);
    $('#eCode', bg).oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); };
    $('#enForm', bg).onsubmit = async e => {
      e.preventDefault(); const code = $('#eCode', bg).value; if (code.length !== 6) return;
      $('#eBtn', bg).disabled = true;
      try { await verifyTotp(factor.id, code); close(); toast('تم تفعيل التحقق بخطوتين'); pageSettings(); }
      catch (err) { $('#enErr', bg).textContent = /invalid|expired/i.test(err.message) ? 'الرقم غير صحيح، جرب الرقم الجديد' : err.message; $('#eBtn', bg).disabled = false; }
    };
  });
}
async function drawSecurity() {
  const box = $('#mfaBox'); if (!box) return;
  let f = null; try { f = (await userFactors()).find(x => x.status === 'verified'); } catch (e) { box.innerHTML = `<span class="hint">${esc(e.message)}</span>`; return; }
  box.innerHTML = f ? `<div class="row"><span class="okpill">${ICON.check}مفعل</span><span class="hint">كل دخول جديد يطلب رقم من Google Authenticator</span><span class="grow" style="flex:1"></span><button class="btn sm danger" id="mfaOff">إيقاف</button></div>`
    : `<div class="row"><span class="hint">غير مفعل</span><span style="flex:1"></span><button class="btn sm primary" id="mfaOn">تفعيل بـ Google Authenticator</button></div>`;
  translateTree(box);
  if ($('#mfaOn')) $('#mfaOn').onclick = openEnroll;
  if ($('#mfaOff')) $('#mfaOff').onclick = async () => {
    const b = $('#mfaOff'); if (!confirmInline(b)) return;
    try { await sb(`/auth/v1/factors/${f.id}`, { method: 'DELETE' }); toast('تم إيقاف التحقق بخطوتين'); drawSecurity(); } catch (e) { toast(e.message, 1); }
  };
}

// ---------- settings ----------
const SET_TABS = [['look', 'المظهر'], ['lang', 'اللغة'], ['updates', 'التحديثات'], ['email', 'الإيميل'], ['security', 'الأمان'], ['account', 'الحساب']];
const THEME_INFO = {
  dark: ['أزرق نيوني متوهج على خلفية داكنة', ['#050b18', '#0c1a34', '#00d4ff', '#4d7cff']],
  sdr: ['أخضر وذهبي من شعار البرنامج بمثلثات العمارة السلمانية', ['#03120f', '#0a2d28', '#e9c47b', '#2fb59c']],
  light: ['خلفية فاتحة بلمسة نيون هادئة', ['#eef6ff', '#ffffff', '#0091ff', '#5b4dff']],
};
function themeCard(k, l) {
  const [d, c] = THEME_INFO[k];
  return `<button class="tcard ${curTheme() === k ? 'on' : ''}" data-t="${k}">
    <span class="tprev" style="background:${c[0]}"><i style="background:${c[1]};border-color:${c[2]}55"></i><em style="background:${c[1]};border-color:${c[2]}55"><u style="background:linear-gradient(90deg,${c[2]},${c[3]})"></u><u style="background:${c[2]};width:40%;opacity:.5"></u></em><s style="background:linear-gradient(135deg,${c[2]},${c[3]});box-shadow:0 0 10px ${c[2]}"></s></span>
    <b>${l}</b><small>${d}</small></button>`;
}
function pageSettings() {
  setTitle('الإعدادات');
  const tab = S.setTab || 'look';
  const body = {
    look: () => `<div class="card"><h3>الثيم</h3><div class="tgrid">${THEMES.map(([k, l]) => themeCard(k, l)).join('')}</div></div>`,
    lang: () => `<div class="card"><h3>${ICON.globe}<span>لغة التطبيق</span></h3><div class="lgrid">
        <button class="lcard ${curLang() === 'ar' ? 'on' : ''}" data-l="ar"><b data-raw>العربية</b><small>الواجهة من اليمين لليسار</small></button>
        <button class="lcard ${curLang() === 'en' ? 'on' : ''}" data-l="en"><b dir="ltr">English</b><small>Left to right interface</small></button></div>
        <p class="hint" style="margin:14px 0 0">بيانات المهام تظهر زي ما انكتبت، واللغة تغير الواجهة بس.</p></div>`,
    updates: () => {
      const rel = S.release, lat = S.latest;
      return `<div class="card upd-card"><h3>التحديثات</h3>
        <div class="vrow"><div><small>الإصدار الحالي</small><b>${esc(CFG.version || '')}</b></div><div><small>آخر إصدار منشور</small><b>${lat ? esc(lat.version) : '-'}</b></div>
          <span class="grow"></span><button class="btn" id="chkUpd">${ICON.sync}البحث عن تحديث</button></div>
        ${rel ? `<div class="newrel"><div class="nr-h"><span class="pulse"></span><b>الإصدار ${esc(rel.version)} جاهز</b><span class="hint">نشر في ${fmt(new Date(rel.published_at))}</span></div>
          ${rel.notes ? `<div class="nr-notes">${esc(rel.notes)}</div>` : ''}
          <button class="btn primary" id="doUpd">${NICON.update}تحديث الآن</button><span class="hint" style="margin-inline-start:12px">التطبيق بيقفل ويفتح بالنسخة الجديدة، ومهامك ما تتأثر</span></div>`
        : `<div class="uptodate">${ICON.check}<span>عندك آخر إصدار</span></div>`}
        ${relLog('سجل الإصدارات', (S.releases || []).slice(0, 12), r => r.published_at)}
      </div>
      ${S.isAdmin ? `<div class="card drafts"><h3>${NICON.draft}<span>تحديثات جاهزة للنشر</span><span class="grow"></span><span class="hint">نسخة الواجهة عندك ${esc(CFG.uiVersion || CFG.version)}</span></h3>
        ${S.uiPreview ? `<div class="pvbar">${NICON.update}<span>أنت تجرب ${esc(S.uiPreview)} على جهازك بس</span><span class="grow"></span><button class="btn sm" id="pvOff">رجوع للنسخة المنشورة</button></div>` : ''}
        ${(S.uiBundles || []).filter(b => b.status === 'draft').map(b => `<div class="newrel draft"><div class="nr-h"><span class="pulse"></span><b>${esc(b.version)}</b><span class="hint">جهزت ${fmt(new Date(b.created_at))}، ما يشوفها غيرك</span></div>
          ${b.notes ? `<div class="nr-notes">${esc(b.notes)}</div>` : ''}
          ${cmpVer(b.min_app, CFG.version) > 0 ? `<div class="hint" style="margin-bottom:10px">تحتاج نسخة التطبيق ${esc(b.min_app)} أو أحدث</div>` : ''}
          <div class="row"><button class="btn primary" data-uipub="${esc(b.version)}">${NICON.draft}نشر للفريق</button>${S.uiPreview === b.version ? '' : `<button class="btn" data-uitry="${esc(b.version)}">${NICON.update}جربه عندي أول</button>`}</div></div>`).join('')
        || '<div class="hint">ما فيه تحديثات تنتظر النشر. لما أجهز تعديل بيظهر هنا وتنشره للفريق بضغطة، ويوصلهم بدون تثبيت.</div>'}
        ${relLog('تحديثات منشورة', (S.uiBundles || []).filter(b => b.status === 'published').slice(0, 12), b => b.published_at || b.created_at)}</div>` : ''}
      ${S.isAdmin && ((S.localRels || []).length || (S.drafts || []).length) ? `<div class="card drafts"><h3>${NICON.draft}<span>نسخ تطبيق كاملة</span></h3>
        ${(S.localRels || []).map(f => `<div class="newrel draft"><div class="nr-h"><span class="pulse"></span><b>الإصدار ${esc(f.version)}</b><span class="hint">لقيتها في جهازك: ${esc(f.name)}</span></div>
          ${f.web ? `<div class="nr-notes" style="color:var(--late)">تنبيه: الملف هذا نزل من الإنترنت. انشره بس لو انت اللي بنيته أو استلمته من مصدر تثق فيه.</div>` : ''}
          <div class="row"><button class="btn primary" data-lpub="${esc(f.path)}">${NICON.draft}نشر للفريق وحدث جهازي</button><button class="btn" data-linst="${esc(f.path)}">${NICON.update}حدث جهازي بس</button></div></div>`).join('')}
        ${(S.drafts || []).length ? S.drafts.map(d => `<div class="newrel draft"><div class="nr-h"><span class="pulse"></span><b>الإصدار ${esc(d.version)}</b><span class="hint">جهزت ${fmt(new Date(d.published_at))}، ما يشوفها غيرك</span></div>
          ${d.notes ? `<div class="nr-notes">${esc(d.notes)}</div>` : ''}
          <div class="row"><button class="btn primary" data-pub="${d.id}">${NICON.draft}نشر للفريق</button>${cmpVer(d.version, CFG.version) > 0 ? `<button class="btn" data-try="${d.id}">${NICON.update}جربها على جهازي أول</button>` : '<span class="hint">مثبتة عندك</span>'}</div></div>`).join('')
        : ''}</div>` : ''}
      ${S.isAdmin ? `<details class="card manualpub"><summary>${NICON.update}<span>نشر ملف تثبيت يدوي</span></summary>
        <p class="hint" style="margin-top:0">اختار ملف التثبيت الجديد، والتطبيق يقرأ رقم الإصدار منه. بعد النشر يوصل تنبيه التحديث لكل الفريق.</p>
        <div class="stack" style="gap:12px">
          <label class="drop" id="pubDrop"><input type="file" id="pubFile" accept=".exe" hidden><span id="pubName">اختار ملف التثبيت exe</span></label>
          <div class="field"><label>وش الجديد في الإصدار</label><textarea class="inp" id="pubNotes" rows="3" placeholder="مثال: ثيم هوية البرنامج، وتنبيهات المهام"></textarea></div>
          <div class="row"><button class="btn primary" id="pubBtn" disabled>نشر الإصدار</button><span class="hint" id="pubStep"></span></div>
        </div></details>` : ''}`;
    },
    email: () => `<div class="card"><h3>${ICON.mail}<span>الإيميل</span></h3>
        ${S.settings.emailConnected ? `<div class="row"><span>مربوط: <b dir="ltr">${esc(S.settings.email)}</b></span><span style="flex:1"></span><button class="btn sm primary" id="eSync" ${S.emailBusy ? 'disabled' : ''}>${S.emailBusy ? '<span class="spin"></span>' : ICON.msync}مزامنة الآن</button><button class="btn sm danger" id="eOff">فصل الإيميل</button></div>
        <div class="row" style="margin-top:14px"><div class="switch ${S.settings.autoSync ? 'on' : ''}" id="aSync"></div><span>سحب تلقائي عند فتح التطبيق وكل 30 دقيقة</span></div>`
        : `<div class="row"><span class="hint">الإيميل غير مربوط</span><span style="flex:1"></span><button class="btn sm primary" id="eOn">ربط الإيميل</button></div>`}</div>
      <div class="card"><h3>${ICON.bell}<span>التنبيهات</span></h3>
        <p class="hint" style="margin-top:0">تنبيه للتحديثات الجديدة، والمهام اللي قربت مدتها تخلص أو تأخرت، والمهام الجديدة من الإيميل${isManager() ? '، والمهام اللي سجلها الفريق' : ''}.</p>
        <div class="row"><span>تنبيهات ويندوز: <b>${!('Notification' in window) ? 'غير مدعومة' : Notification.permission === 'granted' ? 'مفعلة' : Notification.permission === 'denied' ? 'مقفلة من ويندوز' : 'غير مفعلة'}</b></span><span style="flex:1"></span>${'Notification' in window && Notification.permission === 'default' ? '<button class="btn sm" id="nPerm2">تفعيل</button>' : ''}</div></div>`,
    security: () => `<div class="card"><h3>البقاء مسجل الدخول</h3>
        <div class="row"><div class="switch ${remembers() ? 'on' : ''}" id="remSw"></div><span>تذكرني على هذا الجهاز</span></div>
        <p class="hint" style="margin:12px 0 0">التطبيق يحفظ دخولك على هذا الجهاز بشكل مشفر بحساب ويندوز، وما يحفظ كلمة المرور نفسها. لو قفلته، بيطلب منك الدخول كل مرة تفتح التطبيق.</p></div>
      <div class="card"><h3>التحقق بخطوتين</h3>
        <p class="hint" style="margin-top:0">طبقة حماية إضافية: بعد كلمة المرور يطلب التطبيق رقم من تطبيق Google Authenticator في جوالك.</p>
        <div id="mfaBox"><span class="spin"></span></div></div>`,
    account: () => `<div class="card"><h3>بياناتي</h3><div class="stack" style="gap:12px">
        <div class="field"><label>الاسم كما يظهر في التقارير</label><input class="inp" id="pName" value="${esc(S.me.full_name)}"></div>
        <div><button class="btn primary" id="pSave">حفظ</button></div></div></div>
      <div class="card"><h3>عن التطبيق</h3><div class="hint" style="line-height:2">منصة رصد، الإصدار ${esc(CFG.version)}<br>${esc(CFG.publisher)}<br>لإزالة التطبيق: إعدادات ويندوز، التطبيقات المثبتة، منصة رصد.</div>
        <div class="row" style="margin-top:14px"><button class="btn danger" id="logout">${ICON.out}تسجيل الخروج</button></div></div>`,
  };
  $('#page').innerHTML = `<div class="settabs seg">${SET_TABS.map(([k, l]) => `<button data-st="${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'updates' && S.release ? '<i class="dot"></i>' : ''}</button>`).join('')}</div>
    <div class="setbody">${body[tab]()}</div>`;
  $('#page').querySelectorAll('[data-st]').forEach(b => b.onclick = () => { S.setTab = b.dataset.st; pageSettings(); });
  $('#page').querySelectorAll('[data-t]').forEach(b => b.onclick = () => setTheme(b.dataset.t));
  $('#page').querySelectorAll('[data-l]').forEach(b => b.onclick = () => setLang(b.dataset.l));
  if ($('#chkUpd')) $('#chkUpd').onclick = async () => { $('#chkUpd').disabled = true; await checkRelease(true); refreshNotes(); pageSettings(); };
  if ($('#doUpd')) $('#doUpd').onclick = () => applyUpdate(S.release);
  $('#page').querySelectorAll('[data-pub]').forEach(b => b.onclick = async () => {
    const d = S.drafts.find(x => x.id === b.dataset.pub); if (!confirmPub(b)) return;
    b.disabled = true;
    try { await rest.update('app_releases', d.id, { status: 'published', published_at: new Date().toISOString() }); toast(`تم نشر الإصدار ${d.version}، بيوصل التنبيه للفريق`); await checkRelease(); refreshNotes(); pageSettings(); }
    catch (e) { toast(e.message, 1); b.disabled = false; }
  });
  $('#page').querySelectorAll('[data-uipub]').forEach(b => b.onclick = async () => {
    if (!confirmPub(b)) return;
    b.disabled = true; const v = b.dataset.uipub;
    try {
      await sb('/rest/v1/ui_bundles?version=eq.' + encodeURIComponent(v), { method: 'PATCH', body: { status: 'published', published_at: new Date().toISOString() }, headers: { Prefer: 'return=minimal' } });
      await local('/api/ui/preview', { clear: true });
      const st = await local('/api/ui/status?sync=1');
      toast(`تم نشر ${v}، بيوصل الفريق خلال دقائق`);
      if (st.active !== CFG.uiVersion) setTimeout(() => location.reload(), 1200); else { await checkRelease(); pageSettings(); }
    } catch (e) { toast(e.message, 1); b.disabled = false; }
  });
  $('#page').querySelectorAll('[data-uitry]').forEach(b => b.onclick = async () => {
    b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    await refreshIfNeeded();
    const r = await local('/api/ui/preview', { version: b.dataset.uitry, token: session.access_token });
    if (!r.ok) { toast(r.error, 1); b.disabled = false; b.innerHTML = NICON.update + T('جربه عندي أول'); return; }
    S.setTab = 'updates'; sessionStorage.setItem('rasd_page', 'settings'); location.reload();
  });
  if ($('#pvOff')) $('#pvOff').onclick = async () => { await local('/api/ui/preview', { clear: true }); sessionStorage.setItem('rasd_page', 'settings'); location.reload(); };
  $('#page').querySelectorAll('[data-lpub]').forEach(b => b.onclick = async () => {
    if (!confirmPub(b)) return;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>' + T('جاري الرفع');
    try {
      await refreshIfNeeded();
      const u = await local('/api/releases/upload', { path: b.dataset.lpub, token: session.access_token });
      if (!u.ok) throw new Error(u.error);
      const notes = '';
      const row = (await rest.insert('app_releases', { version: u.version, notes, file_path: u.file_path, sha256: u.sha256, size: u.size, published_by: S.me.id, status: 'published' }))[0];
      toast(`تم نشر الإصدار ${u.version}، بيوصل التنبيه للفريق`);
      await applyUpdate(row || { version: u.version, file_path: u.file_path, sha256: u.sha256, parts: 1, encoding: 'raw' });
    } catch (e) { toast(e.message, 1); b.disabled = false; b.innerHTML = NICON.draft + T('نشر للفريق وحدث جهازي'); }
  });
  $('#page').querySelectorAll('[data-linst]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const r = await local('/api/releases/install', { path: b.dataset.linst });
    if (!r.ok) { toast(r.error, 1); b.disabled = false; return; }
    modal(`<div class="upd-run"><div class="upd-ring"><span class="spin"></span></div><h2 style="justify-content:center">جاري التحديث</h2><p class="hint">التطبيق بيقفل ويفتح بالنسخة الجديدة خلال ثواني</p></div>`);
    setTimeout(() => window.close(), 2500);
  });
  $('#page').querySelectorAll('[data-try]').forEach(b => b.onclick = () => applyUpdate(S.drafts.find(x => x.id === b.dataset.try)));
  if ($('#pubFile')) {
    let file = null;
    $('#pubFile').onchange = async () => {
      file = $('#pubFile').files[0] || null; $('#pubBtn').disabled = true;
      if (!file) return;
      const v = readMarker(await file.arrayBuffer());
      $('#pubName').textContent = file.name + (v ? `، الإصدار ${v}` : '، ما لقيت رقم إصدار في الملف');
      $('#pubDrop').classList.toggle('ok', !!v); $('#pubBtn').disabled = !v;
    };
    $('#pubBtn').onclick = async () => {
      $('#pubBtn').disabled = true;
      try { const v = await publishRelease(file, $('#pubNotes').value, s => $('#pubStep').textContent = T(s) + '...'); toast(`تم نشر الإصدار ${v}، بيوصل التنبيه للفريق`); await checkRelease(); refreshNotes(); pageSettings(); }
      catch (e) { $('#pubStep').textContent = ''; $('#pubBtn').disabled = false; toast(e.message, 1); }
    };
  }
  if ($('#pSave')) $('#pSave').onclick = async () => {
    try { const r = await rest.update('profiles', S.me.id, { full_name: $('#pName').value.trim() }); S.me = r[0] || S.me; S.profiles = await rest.get('profiles?select=*&order=full_name.asc'); toast('تم الحفظ'); render(); }
    catch (e) { toast(e.message, 1); }
  };
  if ($('#eSync')) $('#eSync').onclick = () => autoSync(true);
  if ($('#eOff')) $('#eOff').onclick = async () => { await local('/api/email/disconnect', {}); S.settings.emailConnected = false; S.sugs = []; toast('تم فصل الإيميل'); render(); };
  if ($('#eOn')) $('#eOn').onclick = () => { S.page = 'email'; render(); };
  if ($('#aSync')) $('#aSync').onclick = async () => { S.settings.autoSync = !S.settings.autoSync; await local('/api/settings', { autoSync: S.settings.autoSync }); render(); };
  if ($('#nPerm2')) $('#nPerm2').onclick = async () => { try { await Notification.requestPermission(); } catch (e) { } pageSettings(); };
  if ($('#logout')) $('#logout').onclick = signOut;
  if ($('#remSw')) $('#remSw').onclick = () => {
    const on = !remembers(); S.settings.extra = Object.assign({}, S.settings.extra, { remember: on ? '1' : '0' });
    local('/api/settings', { extra: { remember: on ? '1' : '0' } }).catch(() => {}); saveSession(session); pageSettings();
  };
  if ($('#mfaBox')) drawSecurity();
}

// ---------- language ----------
const AR_RE = /[؀-ۿ]/;
const I18N = window.RASD_EN || { dict: {}, pats: [] };
let I18N_P = null;
function curLang() { return (S.settings.extra || {}).lang === 'en' ? 'en' : 'ar'; }
function i18nPats() { return I18N_P || (I18N_P = I18N.pats.map(([re, rep]) => [new RegExp('^' + re + '$'), rep])); }
function T(s) {
  if (curLang() !== 'en' || s == null) return s;
  s = String(s);
  if (!AR_RE.test(s)) return s;
  const k = s.replace(/\s+/g, ' ').trim();
  let v = I18N.dict[k];
  if (v === undefined) {
    v = null;
    for (const [re, rep] of i18nPats()) { const m = k.match(re); if (m) { v = rep.replace(/\$(\d)/g, (_, i) => T(m[i] || '')); break; } }
  }
  if (v == null) return s;
  return s.match(/^\s*/)[0] + v + s.match(/\s*$/)[0];
}
const I18N_SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
function translateTree(root) {
  if (curLang() !== 'en' || !root) return;
  if (root.nodeType === 3) { if (AR_RE.test(root.data)) { const t = T(root.data); if (t !== root.data) root.data = t; } return; }
  if (root.nodeType !== 1 || I18N_SKIP.has(root.tagName) || root.closest('[data-raw]')) return;
  for (const a of ['placeholder', 'title', 'aria-label']) {
    root.querySelectorAll ? [root, ...root.querySelectorAll(`[${a}]`)].forEach(el => { const v = el.getAttribute && el.getAttribute(a); if (v && AR_RE.test(v)) el.setAttribute(a, T(v)); }) : 0;
  }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (I18N_SKIP.has(n.parentNode.tagName) || n.parentNode.closest('[data-raw]')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const list = []; while (w.nextNode()) list.push(w.currentNode);
  for (const n of list) if (AR_RE.test(n.data)) { const t = T(n.data); if (t !== n.data) n.data = t; }
}
new MutationObserver(ms => {
  if (curLang() !== 'en') return;
  for (const m of ms) for (const n of m.addedNodes) translateTree(n);
}).observe(document.documentElement, { childList: true, subtree: true });
function applyLang() {
  const en = curLang() === 'en';
  document.documentElement.dir = en ? 'ltr' : 'rtl';
  document.documentElement.lang = en ? 'en' : 'ar';
  document.title = en ? 'Rasd' : 'منصة رصد';
}
function setLang(l) {
  S.settings.extra = Object.assign({}, S.settings.extra, { lang: l });
  local('/api/settings', { extra: { lang: l } }).catch(() => {});
  applyLang(); render();
}

// ---------- keyboard ----------
document.addEventListener('keydown', e => {
  if (!session || !S.me || document.querySelector('.modal-bg')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  if (e.key === 'n' || e.key === 'N' || e.key === 'ى') { e.preventDefault(); openTask(null); }
});

// ---------- boot ----------
(async () => {
  try { CFG = await local('/api/config'); } catch (e) { CFG = {}; }
  try { S.settings = await local('/api/settings'); } catch (e) { S.settings = { theme: 'dark' }; }
  applyTheme(); applyLang();
  try { const r = await local('/api/session'); if (r.session) { const s = JSON.parse(r.session); if (s && s.access_token) session = s; } } catch (e) { }
  if (!session) { try { const s = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (s && s.access_token) { session = s; saveSession(s); } } catch (e) { } }
  render();
  if (session) {
    try { await refreshIfNeeded(); const f = await needsMfa(); if (f) { S.mfa = f; render(); return; } await loadAll(); } catch (e) { if (!session) { render(); return; } toast(e.message, 1); }
    try { const pg = sessionStorage.getItem('rasd_page'); if (pg) { S.page = pg; S.setTab = 'updates'; sessionStorage.removeItem('rasd_page'); } } catch (e) { }
    await checkRelease(); render(); autoSync(false);
  }
})();
