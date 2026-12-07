// رصد (الجوال والمتصفح وبرنامج ويندوز): رمز مؤقت لمحادثة Gemini Live.
// مفتاح Gemini سر في Supabase (GEMINI_API_KEY) وما يطلع للمتصفح أبدا. الخدمة تتأكد إن اللي يطلب مسجل دخول
// وإنه عضو في فريق رصد (is_member)، وتطلب من Google رمز لمحادثة وحدة تبدأ خلال دقيقة.
// الرمز يفتح المحادثة بس، وكل تعديل في رصد يمشي بجلسة الموظف نفسه وصلاحياته (RLS)، فالمساعد ما يقدر يسوي أكثر من صاحبه.
// نفس عمل برنامج ويندوز (voice.go): بدون liveConnectConstraints لأن الطلب المباشر يرفضه، وإعداد المحادثة يجي من الصفحة.
// مفتاح لكل موظف (3 ديسمبر 2026): الأدمن يقدر يحط لكل موظف مفتاحه. المفتاح مشفر في Vault (src/voice_keys.sql) والخدمة بس تقراه.
// الترتيب: مفتاح الموظف نفسه، ولو ما عنده أو فشل، مفتاح الفريق GEMINI_API_KEY.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const ORIGINS = ['https://jwmvw5tmk2-oss.github.io'];
// برنامج ويندوز يفتح الصفحة من خادم محلي على منفذ عشوائي
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/;
const MODEL = /^[a-z0-9][a-z0-9.\-]{2,60}$/.test(Deno.env.get('VOICE_MODEL') || '') ? Deno.env.get('VOICE_MODEL')! : 'gemini-3.8-live';
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const recent = new Map<string, number[]>();

const REASONS: Record<string, string> = {
  API_KEY_INVALID: 'Google يقول إن المفتاح غير صحيح. حط مفتاح صحيح في Supabase.',
  API_KEY_EXPIRED: 'المفتاح منتهي. أنشئ مفتاح جديد وحطه في Supabase.',
  API_KEY_SERVICE_BLOCKED: 'المفتاح ممنوع من استخدام Gemini API.',
  API_KEY_HTTP_REFERRER_BLOCKED: 'المفتاح مقيد بمواقع ويب. الخدمة تحتاج مفتاح بدون قيود المواقع.',
  API_KEY_IP_ADDRESS_BLOCKED: 'قيود عناوين IP في المفتاح ما تسمح لخادم Supabase.',
  SERVICE_DISABLED: 'خدمة Gemini API غير مفعلة في مشروع Google حق المفتاح.',
  BILLING_DISABLED: 'Google يطلب تفعيل الفوترة لمشروع المفتاح.',
  RATE_LIMIT_EXCEEDED: 'وصلت حد الاستخدام في Gemini. انتظر شوي.',
};
const CODES: Record<number, string> = { 400: 'Google رفض الطلب.', 401: 'Google رفض المفتاح.', 403: 'المفتاح ما عنده صلاحية على Gemini Live.', 429: 'وصلت حد الاستخدام في Gemini. انتظر شوي.' };

function cors(origin: string) {
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) || LOCAL.test(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
// سبب Google بدون المفتاح ولا أي نص يشبه مفتاح أو رمز
function redact(s: string, key: string) {
  if (key) s = s.split(key).join('***');
  s = s.replace(/(AIza[0-9A-Za-z_\-]{10,}|AQ\.[0-9A-Za-z_\-.]{10,}|auth_tokens\/\S+|key=[^\s&"']+|[0-9A-Za-z_\-]{24,})/g, '***').trim();
  return s.length > 180 ? s.slice(0, 180) + '...' : s;
}
// نص ثانية بين كل محادثة و40 في الساعة لكل مستخدم
function allow(user: string) {
  const now = Date.now(), list = (recent.get(user) || []).filter(t => now - t < 3600_000);
  if (list.length >= 40 || (list.length && now - list[list.length - 1] < 500)) return false;
  list.push(now); recent.set(user, list); return true;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Mint = { ok: true; name: string } | { ok: false; error: string };
// رمز لمحادثة وحدة تبدأ خلال دقيقة
async function mint(key: string): Promise<Mint> {
  const now = Date.now(), at = (ms: number) => new Date(now + ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ uses: 1, expireTime: at(30 * 60_000), newSessionExpireTime: at(60_000) }),
  });
  const raw = await r.text();
  if (!r.ok) {
    let e: { message?: string; details?: { reason?: string }[] } = {};
    try { e = JSON.parse(raw).error || {}; } catch { /* ليس JSON */ }
    const reason = (e.details || []).map(d => d.reason || '').find(x => REASONS[x]);
    let msg = reason ? REASONS[reason] : (CODES[r.status] || 'Google ما قدر يبدأ المحادثة. جرب بعد شوي.');
    const why = reason ? '' : redact(e.message || '', key);
    if (why) msg += ' (' + why + ')';
    return { ok: false, error: msg };
  }
  const name = (() => { try { return JSON.parse(raw).name; } catch { return ''; } })();
  if (typeof name !== 'string' || !name) return { ok: false, error: 'Google رد بدون رمز للمحادثة.' };
  return { ok: true, name };
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get('origin') || '');
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...h, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return json({ ok: false, error: 'طلب غير صحيح' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const sb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const { data: who } = await sb.auth.getUser();
    if (!who?.user) return json({ ok: false, error: 'سجل دخول أول' }, 401);
    const { data: member } = await sb.rpc('is_member');
    if (member !== true) return json({ ok: false, error: 'المحادثة الصوتية لأعضاء فريق رصد بس' }, 403);
    // البرنامج موقف من الأدمن (app_pause.sql): الصوت ما يشتغل لغير الأدمن. لو الدالة مو موجودة (الملف ما انطبق) نكمل عادي
    const { data: open } = await sb.rpc('app_open');
    if (open === false) return json({ ok: false, paused: true, error: 'البرنامج موقف مؤقتا من الأدمن' }, 423);
    // المحادثة الصوتية مقفولة للفريق من الأدمن (voice_switch.sql): ما في رمز ولا حالة لغير الأدمن. الأدمن دايما مسموح.
    // لو الدالة مو موجودة (الملف ما انطبق) نكمل عادي
    const { data: voiceOk } = await sb.rpc('voice_allowed');
    if (voiceOk === false) return json({ ok: false, voice_off: true, error: 'المحادثة الصوتية مقفولة للفريق من الأدمن' }, 403);
    // مفاتيح الموظفين: الخدمة بس تقراها وتكتبها (الدوال ممنوعة على المستخدمين)
    const svc = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const team = (Deno.env.get('GEMINI_API_KEY') || '').trim();
    const body = await req.json().catch(() => ({}));
    const uid = who.user.id;
    const ownKey = async () => { const { data } = await svc.rpc('voice_key_get', { p_user: uid }); return typeof data === 'string' ? data.trim() : ''; };

    // ---- الأدمن: مفاتيح الموظفين ----
    if (body.action === 'keys' || body.action === 'set_key' || body.action === 'clear_key') {
      const { data: admin } = await sb.rpc('is_admin');
      if (admin !== true) return json({ ok: false, error: 'مفاتيح الفريق للأدمن بس' }, 403);
      if (body.action === 'keys') {
        const { data, error } = await svc.rpc('voice_key_list');
        if (error) return json({ ok: false, error: 'تعذر قراءة المفاتيح' });
        return json({ ok: true, team: !!team, keys: data || [] });
      }
      const target = String(body.user_id || '');
      if (!UUID.test(target)) return json({ ok: false, error: 'الموظف غير معروف' });
      const { data: prof } = await svc.from('profiles').select('id, placeholder').eq('id', target).maybeSingle();
      if (!prof || prof.placeholder) return json({ ok: false, error: 'الموظف لازم يكون عنده حساب في رصد' });
      if (body.action === 'clear_key') {
        const { error } = await svc.rpc('voice_key_clear', { p_user: target });
        return json(error ? { ok: false, error: 'تعذر الحذف' } : { ok: true });
      }
      const key = String(body.key || '').trim();
      if (!/^[\x21-\x7e]{20,200}$/.test(key)) return json({ ok: false, error: 'المفتاح شكله غير صحيح' });
      const test = await mint(key); // نتأكد منه مع Google قبل الحفظ
      if (!test.ok) return json({ ok: false, error: test.error });
      const { error } = await svc.rpc('voice_key_put', { p_user: target, p_key: key, p_by: uid });
      return json(error ? { ok: false, error: 'تعذر الحفظ' } : { ok: true, last4: key.slice(-4) });
    }

    const own = await ownKey();
    if (body.action === 'status') return json({ ok: true, configured: !!(own || team), own: !!own, model: MODEL, server: true });
    if (!own && !team) return json({ ok: false, error: 'مفتاح Gemini ما انحط في Supabase لسه.' });
    if (!allow(uid)) return json({ ok: false, error: 'بدأت محادثات كثيرة ورا بعض. انتظر شوي وجرب.' });
    let r: Mint | null = null, personal = false;
    if (own) {
      r = await mint(own); personal = r.ok;
      // مفتاحه فشل: نسجل السبب للأدمن ونكمل بمفتاح الفريق
      if (!r.ok) await svc.rpc('voice_key_fail', { p_user: uid, p_err: r.error });
    }
    if ((!r || !r.ok) && team) r = await mint(team);
    if (!r || !r.ok) return json({ ok: false, error: r ? r.error : 'تعذر بدء المحادثة' });
    return json({ ok: true, url: WS + '?access_token=' + r.name, model: 'models/' + MODEL, personal });
  } catch (_e) {
    return json({ ok: false, error: 'تعذر بدء المحادثة' }, 500);
  }
});
