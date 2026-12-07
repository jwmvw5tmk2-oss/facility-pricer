// رصد: رابط دخول مباشر للمشرف (طلب المالك 7 ديسمبر 2026). المشرف يفتح الرابط، والصفحة ترسل الرمز هنا، وترجع له جلسة Supabase عادية.
// الخدمة هي المدخل الوحيد بدون تسجيل دخول، فهي:
// - تقبل الرمز بشكله الصحيح بس (43 حرف)، وتحسب بصمته sha256 وتدور بالبصمة (الرمز نفسه ما يتخزن ولا يتقارن حرف بحرف)
// - تسيب القرار للقاعدة (viewer_link_redeem): الرابط شغال، مدته، عدد مراته، المشرف لسه في القائمة، وحد المحاولات الغلط
// - تسوي الحساب لو ما كان موجود بنفس طريق التسجيل العادي (رمز الدعوة)، فيطلع مشرف viewer عادي من handle_new_user
// - تفتح الجلسة برابط سحري تولده هي وتستخدمه على طول (ما يروح أي إيميل)، وتربط الجلسة بالرابط (viewer_link_bind)
// - ما تفتح جلسة لأدمن أو مدير أو موظف أبدا، والجلسة ما تشوف شي بعد ما الرابط يتلغى أو تخلص مدته (src/viewer_link.sql)
// تحتاج من بيئة الخدمة: SUPABASE_URL و SUPABASE_ANON_KEY و SUPABASE_SERVICE_ROLE_KEY (موجودة تلقائيا في Supabase). ما في أي سر في الكود.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const ORIGINS = ['https://jwmvw5tmk2-oss.github.io'];
// برنامج ويندوز يفتح الصفحة من خادم محلي على منفذ عشوائي
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// رموز الأخطاء اللي ترجع للصفحة، والصفحة تكتب لكل واحد رسالة بالعربي
const STATUS: Record<string, number> = { bad_request: 400, invalid: 404, expired: 410, revoked: 410, used_up: 410, not_viewer: 403, rate: 429, busy: 503, server: 500, origin: 403, app_paused: 503 };
const recent = new Map<string, number[]>();

export function allowedOrigin(origin: string): boolean {
  return ORIGINS.includes(origin) || LOCAL.test(origin);
}
export function cors(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  };
}
export function validToken(t: unknown): t is string {
  return typeof t === 'string' && TOKEN.test(t);
}
// بصمة الرمز sha256 بصيغة hex، نفس encode(sha256(...), 'hex') في القاعدة
export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
}
// نقرا جزء الجلسة من الرمز اللي رجعه Supabase للتو (ما نحتاج نتحقق من توقيعه، احنا اللي طلبناه)
export function jwtPayload(token: string): Record<string, unknown> {
  try {
    const p = token.split('.')[1] || '';
    const b = p.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - p.length % 4) % 4);
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0))));
  } catch { return {}; }
}
// عنوان الطالب لحد المحاولات (أول عنوان في x-forwarded-for)
export function clientIp(h: Headers): string {
  return (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || h.get('cf-connecting-ip') || '';
}
// حد في ذاكرة الخدمة فوق حد القاعدة: 20 طلب في 10 دقايق من نفس العنوان
export function allow(ip: string, now = Date.now()): boolean {
  const list = (recent.get(ip) || []).filter(t => now - t < 600_000);
  if (list.length >= 20) { recent.set(ip, list); return false; }
  list.push(now); recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return true;
}

// deno-lint-ignore no-explicit-any
type Client = any;
export type Deps = { env: (k: string) => string | undefined; createClient: (url: string, key: string, opt?: unknown) => Client };

export function makeHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get('origin') || '';
    const h = cors(origin);
    const json = (o: Record<string, unknown>, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...h, 'Content-Type': 'application/json' } });
    const fail = (code: string) => json({ ok: false, error: code }, STATUS[code] || 400);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
    if (req.method !== 'POST') return fail('bad_request');
    // الطلب لازم يجي من صفحة رصد (المتصفح يحط Origin). طلب بدون Origin (مو من متصفح) نقبله ونخلي القاعدة تحكم
    if (origin && !allowedOrigin(origin)) return fail('origin');
    const ip = clientIp(req.headers);
    if (!allow(ip)) return fail('rate');
    const raw = await req.text().catch(() => '');
    if (raw.length > 512) return fail('bad_request');
    let body: { token?: unknown } = {};
    try { body = JSON.parse(raw || '{}'); } catch { return fail('bad_request'); }
    if (!validToken(body.token)) return fail('invalid');

    const url = deps.env('SUPABASE_URL'), svcKey = deps.env('SUPABASE_SERVICE_ROLE_KEY'), anonKey = deps.env('SUPABASE_ANON_KEY');
    if (!url || !svcKey || !anonKey) return fail('server');
    const svc = deps.createClient(url, svcKey, { auth: { persistSession: false, autoRefreshToken: false } });
    let session: { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number } | null = null;
    try {
      // 1. القاعدة تقرر
      const hash = await sha256Hex(body.token);
      const agent = (req.headers.get('user-agent') || '').slice(0, 200);
      const { data: r, error: re } = await svc.rpc('viewer_link_redeem', { p_hash: hash, p_ip: ip, p_agent: agent });
      // البرنامج موقف من الأدمن (app_pause.sql): القاعدة ترفض الاستلام بتلميح app_paused
      if (re && (re.hint === 'app_paused' || /app_paused/.test(String(re.message || '')))) return fail('app_paused');
      if (re || !r) return fail('server');
      if (r.ok !== true) return fail(typeof r.error === 'string' && STATUS[r.error] ? r.error : 'invalid');
      const email = String(r.email || '').toLowerCase();
      let uid = typeof r.user_id === 'string' ? r.user_id : '';

      // 2. الحساب: لو ما كان موجود يتسوى برمز الدعوة (يمر من guard_signup، ويطلع viewer من handle_new_user)
      if (!uid) {
        const { data: cu, error: ce } = await svc.auth.admin.createUser({
          email, email_confirm: true,
          user_metadata: { invite_code: String(r.invite_code || ''), full_name: String(r.full_name || '') },
        });
        if (ce || !cu?.user?.id) return fail('server');
        uid = cu.user.id;
      }
      if (!UUID.test(uid)) return fail('server');

      // 3. الجلسة: رابط سحري نولده ونستخدمه هنا على طول (generateLink ما يرسل إيميل)
      const { data: gl, error: ge } = await svc.auth.admin.generateLink({ type: 'magiclink', email });
      const th = gl?.properties?.hashed_token;
      if (ge || !th) return fail(/rate|seconds/i.test(String(ge?.message || '')) ? 'busy' : 'server');
      const pub = deps.createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      let v = await pub.auth.verifyOtp({ token_hash: th, type: 'email' });
      if (v.error || !v.data?.session) v = await pub.auth.verifyOtp({ token_hash: th, type: 'magiclink' });
      session = v.data?.session || null;
      if (v.error || !session) return fail('busy');

      // 4. نتأكد إن الجلسة لنفس الحساب ونفس الإيميل، ونربطها بالرابط
      const p = jwtPayload(session.access_token);
      const sid = String(p.session_id || ''), sub = String(p.sub || '');
      const who = v.data.user || {};
      if (sub !== uid || String(who.email || '').toLowerCase() !== email || !UUID.test(sid)) throw new Error('mismatch');
      const { data: b, error: be } = await svc.rpc('viewer_link_bind', { p_link: r.link_id, p_user: uid, p_session: sid });
      if (be || !b || b.ok !== true) throw new Error(be?.message === 'not_viewer' ? 'not_viewer' : 'bind');

      return json({
        ok: true,
        session: {
          access_token: session.access_token, refresh_token: session.refresh_token, token_type: 'bearer',
          expires_in: session.expires_in || 3600, expires_at: session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600),
          user: { id: uid, email },
        },
        full_name: String(b.full_name || r.full_name || ''),
        link_expires_at: r.expires_at,
      });
    } catch (e) {
      // جلسة انفتحت وما انربطت: نقفلها عشان ما تبقى جلسة سايبة
      if (session) { try { await svc.auth.admin.signOut(session.access_token, 'local'); } catch { /* تجاهل */ } }
      return fail(e instanceof Error && e.message === 'not_viewer' ? 'not_viewer' : 'server');
    }
  };
}

// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno;
if (D && typeof D.serve === 'function') {
  D.serve(makeHandler({ env: (k: string) => D.env.get(k), createClient }));
}
