-- اختبار رابط المشرف في معاملة ترجع كلها: يطبق viewer_link.sql ويجربه بمستخدمين وهميين، وفي الآخر يرمي خطأ فيه النتيجة.
-- ما يتغير أي شي في القاعدة. النتيجة المطلوبة: RESULT viewer_link: N checks, 0 failed
-- ملف مبني، لا تعدله: عدل viewer_link.sql أو viewer_link_test_body.sql وشغل tools/sql/make_viewer_link_test.py
begin;

-- رابط دخول مباشر للمشرف (طلب المالك 7 ديسمبر 2026): المشرف يفتح الرابط ويلقى نفسه داخل رصد، بدون إيميل ولا كلمة مرور ولا رمز.
-- يتشغل مرة وحدة في محرر SQL، وآمن لو اتشغل مرة ثانية. يحتاج معاه الخدمة viewer-link (supabase/functions/viewer-link/index.ts).
--
-- الفكرة:
-- 1. الأدمن يسوي الرابط من بطاقة المشرفين (viewer_link_create). الرابط لمشرف واحد من قائمة viewer_emails، له مدة (30 يوم افتراضيا)
--    وعدد مرات (5 افتراضيا)، والرابط الجديد يلغي القديم. الرمز نفسه يطلع للأدمن مرة وحدة، وهنا نخزن بصمته (sha256) بس.
-- 2. المشرف يفتح الرابط، والصفحة ترسل الرمز للخدمة viewer-link. الخدمة (بصلاحية service_role) تتأكد من الرمز هنا (viewer_link_redeem)،
--    تسوي الحساب لو ما كان موجود بنفس طريق التسجيل العادي (رمز الدعوة، guard_signup و handle_new_user، فيطلع مشرف viewer عادي)،
--    وتفتح له جلسة Supabase عادية، وتسجل الجلسة هنا (viewer_link_bind).
-- 3. الجلسة اللي انفتحت بالرابط مربوطة به: لو الأدمن لغى الرابط أو خلصت مدته، الجلسة ما تشوف أي بيانات حتى لو لسه شغالة (link_session_ok).
-- 4. الحساب اللي انفتح بالرابط ما يشوف البيانات إلا بجلسة رابط شغال. لو أحد حط له كلمة مرور أو دخل بطريق ثاني، ما يشوف شي.
-- 5. الأدمن بس يسوي ويشوف ويلغي الروابط. anon ما يوصل لأي جدول هنا، والخدمة بس تستدعي دوال الاستلام.

-- ---------- الجداول ----------
create table if not exists public.viewer_links (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email))),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  created_by uuid,
  expires_at timestamptz not null,
  max_uses int not null default 5 check (max_uses between 1 and 20),
  uses int not null default 0,
  last_used_at timestamptz,
  last_agent text,
  revoked_at timestamptz,
  revoked_by uuid
);
create index if not exists viewer_links_email_idx on public.viewer_links(email, created_at desc);

-- كل جلسة انفتحت برابط. ما في حذف لهذي الصفوف (ولا للروابط): لو انحذفت كانت الجلسة بتصير جلسة عادية
create table if not exists public.viewer_link_sessions (
  session_id uuid primary key,
  link_id uuid not null references public.viewer_links(id),
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists viewer_link_sessions_link_idx on public.viewer_link_sessions(link_id);

-- الحسابات اللي انفتحت أول مرة بالرابط: ما تشوف البيانات إلا بجلسة رابط
create table if not exists public.viewer_link_accounts (
  email text primary key check (email = lower(btrim(email))),
  created_at timestamptz not null default now()
);

-- محاولات الاستلام، لحد عدد المحاولات الغلط من نفس الجهاز (العنوان يتخزن ببصمته بس)
create table if not exists public.viewer_link_attempts (
  ip_hash text not null,
  at timestamptz not null default now(),
  ok boolean not null
);
create index if not exists viewer_link_attempts_idx on public.viewer_link_attempts(ip_hash, at);

-- ما في سياسات: ولا أحد يقرا أو يكتب هالجداول مباشرة، كل شي عن طريق الدوال تحت
alter table public.viewer_links enable row level security;
alter table public.viewer_link_sessions enable row level security;
alter table public.viewer_link_accounts enable row level security;
alter table public.viewer_link_attempts enable row level security;
revoke all on public.viewer_links, public.viewer_link_sessions, public.viewer_link_accounts, public.viewer_link_attempts from public, anon, authenticated;

-- ---------- هل الجلسة الحالية مسموح لها تشوف البيانات ----------
-- جلسة رابط: لازم رابطها شغال (ما اتلغى ولا خلصت مدته). جلسة عادية: مسموحة، إلا لو الحساب انفتح بالرابط.
-- بدون مستخدم (محرر SQL، الخدمات، تسجيل حساب جديد): مسموح، وما يغير شي.
create or replace function public.link_session_ok() returns boolean
language sql stable security definer set search_path = public as $$
  with cur as (
    select auth.uid() as uid,
           case when coalesce(auth.jwt() ->> 'session_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                then (auth.jwt() ->> 'session_id')::uuid end as sid
  )
  select case
    when cur.uid is null then true
    when exists (select 1 from public.viewer_link_sessions s where s.session_id = cur.sid) then
      exists (select 1 from public.viewer_link_sessions s join public.viewer_links l on l.id = s.link_id
              where s.session_id = cur.sid and s.user_id = cur.uid and l.revoked_at is null and l.expires_at > now())
    else not exists (
      select 1 from public.viewer_link_accounts a
      where a.email in (select lower(p.email) from public.profiles p where p.id = cur.uid
                        union select lower(u.email) from auth.users u where u.id = cur.uid))
  end
  from cur;
$$;
revoke execute on function public.link_session_ok() from public, anon;
grant execute on function public.link_session_ok() to authenticated;

-- نفس الشرط على كل جدول فيه بيانات الفريق (سياسة مقيدة: تنضاف فوق السياسات الموجودة وما تفتح شي جديد).
-- في profiles الدالة تتنادى مباشرة بدون (select ...): سياسة profiles_update_self فيها استعلام على profiles نفسها،
-- وأي استعلام فرعي في سياسات profiles يخلي Postgres يرفض بـ infinite recursion
do $$
declare t text; e text;
begin
  foreach t in array array['tasks', 'task_logs', 'profiles', 'units', 'task_types', 'report_signs', 'app_releases', 'app_seen'] loop
    if to_regclass('public.' || t) is not null then
      e := case when t = 'profiles' then 'public.link_session_ok()' else '(select public.link_session_ok())' end;
      execute format('drop policy if exists link_session_ok on public.%I', t);
      execute format('create policy link_session_ok on public.%I as restrictive for all to authenticated using (%s) with check (%s)', t, e, e);
    end if;
  end loop;
end $$;

-- ونفس الشرط في is_member عشان الدوال والخدمات اللي تعتمد عليها (خدمة الصوت وملفات التحديث).
-- نغيرها بس لو نصها الحالي هو نفس اللي في security.sql، عشان ما نمسح تعديل ما نعرفه.
-- is_viewer تبقى زي ما هي: سياسات tasks_own و logs_own تستخدم not is_viewer()، ولو صارت false كانت بتفتح كتابة
-- (والسياسات المقيدة فوق تقفل البيانات على المشرف لما الرابط يخلص)
do $do$
declare cur text;
begin
  select regexp_replace(prosrc, '\s+', ' ', 'g') into cur from pg_proc where oid = 'public.is_member()'::regprocedure;
  if btrim(cur) in ('select exists (select 1 from public.profiles p where p.id = auth.uid() and not p.placeholder);',
                    'select exists (select 1 from public.profiles p where p.id = auth.uid() and not p.placeholder) and public.link_session_ok();') then
    execute $f$create or replace function public.is_member() returns boolean
      language sql stable security definer set search_path = public as $b$
        select exists (select 1 from public.profiles p where p.id = auth.uid() and not p.placeholder) and public.link_session_ok();
      $b$
    $f$;
  else
    raise notice 'is_member differs from security.sql, left as is: %', cur;
  end if;
end $do$;

-- ---------- هل الإيميل يصلح لرابط مشرف ----------
-- لازم يكون في قائمة المشرفين، ومو أدمن ولا مدير، وما له حساب بدور ثاني
create or replace function public.viewer_link_eligible(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.viewer_emails v where v.email = lower(btrim(p_email)))
     and not exists (select 1 from public.admin_emails a where lower(a.email) = lower(btrim(p_email)))
     and not exists (select 1 from public.manager_emails m where lower(m.email) = lower(btrim(p_email)))
     and not exists (select 1 from public.profiles p where lower(p.email) = lower(btrim(p_email)) and (p.role <> 'viewer' or p.placeholder));
$$;

-- ---------- الأدمن: يسوي رابط ----------
-- يرجع الرمز مرة وحدة. الرابط الجديد يلغي أي رابط شغال لنفس المشرف
create or replace function public.viewer_link_create(p_email text, p_days int default 30, p_max_uses int default 5) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, ''))); tok text; l public.viewer_links;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'مدة الرابط من يوم لحد سنة' using errcode = '22023'; end if;
  if p_max_uses is null or p_max_uses < 1 or p_max_uses > 20 then raise exception 'عدد مرات الدخول من 1 لحد 20' using errcode = '22023'; end if;
  if not public.viewer_link_eligible(e) then raise exception 'الرابط للمشرفين اللي في القائمة بس' using errcode = '22023'; end if;
  update public.viewer_links set revoked_at = now(), revoked_by = auth.uid() where email = e and revoked_at is null;
  -- 32 بايت عشوائية (من مولد آمن)، بصيغة تنفع في الرابط: 43 حرف
  tok := translate(encode(decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_');
  insert into public.viewer_links(email, token_hash, created_by, expires_at, max_uses)
  values (e, encode(sha256(convert_to(tok, 'UTF8')), 'hex'), auth.uid(), now() + make_interval(days => p_days), p_max_uses)
  returning * into l;
  return jsonb_build_object('token', tok, 'id', l.id, 'email', l.email, 'expires_at', l.expires_at, 'max_uses', l.max_uses);
end;
$$;

-- ---------- الأدمن: آخر رابط لكل مشرف (بدون البصمة) ----------
create or replace function public.viewer_link_list()
returns table (email text, id uuid, created_at timestamptz, expires_at timestamptz, max_uses int, uses int, last_used_at timestamptz, revoked_at timestamptz, active boolean, sessions bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  return query
    select distinct on (l.email) l.email, l.id, l.created_at, l.expires_at, l.max_uses, l.uses, l.last_used_at, l.revoked_at,
           (l.revoked_at is null and l.expires_at > now()) as active,
           (select count(*) from public.viewer_link_sessions s where s.link_id = l.id)
    from public.viewer_links l
    order by l.email, l.created_at desc;
end;
$$;

-- ---------- الأدمن: يلغي الرابط (وكل جلسة انفتحت به تفقد البيانات على طول) ----------
create or replace function public.viewer_link_revoke(p_email text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  update public.viewer_links set revoked_at = now(), revoked_by = auth.uid() where email = lower(btrim(coalesce(p_email, ''))) and revoked_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------- المستخدم: حالة جلسته (عشان التطبيق يقول له الرابط انتهى بدل ما يطلع له برنامج فاضي) ----------
-- none: مو جلسة رابط. ok: رابطها شغال. expired أو revoked: الرابط خلص أو اتلغى. blocked: حساب رابط بجلسة مو من رابط
create or replace function public.viewer_link_status() returns text
language sql stable security definer set search_path = public as $$
  with cur as (
    select auth.uid() as uid,
           case when coalesce(auth.jwt() ->> 'session_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                then (auth.jwt() ->> 'session_id')::uuid end as sid
  ), ln as (
    select l.* from public.viewer_link_sessions s join public.viewer_links l on l.id = s.link_id, cur
    where s.session_id = cur.sid and s.user_id = cur.uid
  )
  select case
    when (select uid from cur) is null then 'none'
    when exists (select 1 from ln) then (select case when revoked_at is not null then 'revoked' when expires_at <= now() then 'expired' else 'ok' end from ln limit 1)
    when not public.link_session_ok() then 'blocked'
    else 'none' end;
$$;

-- ---------- الخدمة: استلام الرمز ----------
-- p_hash بصمة الرمز (sha256 hex). يرجع الإيميل ورمز الدعوة لو الحساب لسه ما انفتح، ويحسب مرة دخول.
-- الأخطاء: invalid, expired, revoked, used_up, not_viewer, rate
create or replace function public.viewer_link_redeem(p_hash text, p_ip text default '', p_agent text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  h text := lower(coalesce(p_hash, ''));
  ip text := encode(sha256(convert_to(coalesce(p_ip, ''), 'UTF8')), 'hex');
  l public.viewer_links; uid uuid; code text; nm text;
begin
  delete from public.viewer_link_attempts where at < now() - interval '1 day';
  -- 10 محاولات غلط من نفس الجهاز في ربع ساعة، أو 60 من الكل في دقيقة، توقف الاستلام شوي
  if (select count(*) from public.viewer_link_attempts a where a.ip_hash = ip and not a.ok and a.at > now() - interval '15 minutes') >= 10
     or (select count(*) from public.viewer_link_attempts a where not a.ok and a.at > now() - interval '1 minute') >= 60 then
    return jsonb_build_object('ok', false, 'error', 'rate');
  end if;
  if h !~ '^[0-9a-f]{64}$' then
    insert into public.viewer_link_attempts(ip_hash, ok) values (ip, false);
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into l from public.viewer_links where token_hash = h for update;
  if not found then
    insert into public.viewer_link_attempts(ip_hash, ok) values (ip, false);
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if l.revoked_at is not null or l.expires_at <= now() or l.uses >= l.max_uses or not public.viewer_link_eligible(l.email) then
    insert into public.viewer_link_attempts(ip_hash, ok) values (ip, false);
    return jsonb_build_object('ok', false, 'error',
      case when l.revoked_at is not null then 'revoked' when l.expires_at <= now() then 'expired'
           when l.uses >= l.max_uses then 'used_up' else 'not_viewer' end);
  end if;
  select u.id into uid from auth.users u where lower(u.email) = l.email order by u.created_at limit 1;
  if uid is null then
    -- الحساب ينفتح الحين بالرابط: نعلمه قبل ما يتسوى، ونجهز له رمز دعوة عشان يمر من guard_signup زي أي مشرف
    insert into public.viewer_link_accounts(email) values (l.email) on conflict (email) do nothing;
    insert into public.invites(email, code) values (l.email, public.new_invite_code()) on conflict (email) do nothing;
    select i.code into code from public.invites i where i.email = l.email;
  elsif not exists (select 1 from public.profiles p where p.id = uid and p.role = 'viewer' and not p.placeholder) then
    insert into public.viewer_link_attempts(ip_hash, ok) values (ip, false);
    return jsonb_build_object('ok', false, 'error', 'not_viewer');
  end if;
  update public.viewer_links set uses = uses + 1, last_used_at = now(), last_agent = left(coalesce(p_agent, ''), 200) where id = l.id;
  insert into public.viewer_link_attempts(ip_hash, ok) values (ip, true);
  select v.full_name into nm from public.viewer_emails v where v.email = l.email;
  return jsonb_build_object('ok', true, 'link_id', l.id, 'email', l.email, 'user_id', uid, 'invite_code', code,
                            'full_name', coalesce(nm, ''), 'expires_at', l.expires_at);
end;
$$;

-- ---------- الخدمة: تسجيل الجلسة اللي انفتحت ----------
-- يتأكد إن الحساب مشرف بنفس إيميل الرابط، وبعدها يربط الجلسة بالرابط
create or replace function public.viewer_link_bind(p_link uuid, p_user uuid, p_session uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare l public.viewer_links; nm text;
begin
  select * into l from public.viewer_links where id = p_link;
  if not found or l.revoked_at is not null or l.expires_at <= now() then raise exception 'link_inactive' using errcode = '22023'; end if;
  if p_session is null or p_user is null then raise exception 'bad_session' using errcode = '22023'; end if;
  if not public.viewer_link_eligible(l.email)
     or not exists (select 1 from public.profiles p where p.id = p_user and p.role = 'viewer' and not p.placeholder and lower(p.email) = l.email)
     or not exists (select 1 from auth.users u where u.id = p_user and lower(u.email) = l.email) then
    raise exception 'not_viewer' using errcode = '42501';
  end if;
  insert into public.viewer_link_sessions(session_id, link_id, user_id) values (p_session, p_link, p_user)
  on conflict (session_id) do nothing;
  if not exists (select 1 from public.viewer_link_sessions s where s.session_id = p_session and s.link_id = p_link and s.user_id = p_user) then
    raise exception 'session_taken' using errcode = '22023';
  end if;
  select p.full_name into nm from public.profiles p where p.id = p_user;
  return jsonb_build_object('ok', true, 'full_name', coalesce(nm, ''), 'expires_at', l.expires_at);
end;
$$;

-- ---------- لما الأدمن يحذف المشرف من القائمة: روابطه تتلغى ----------
create or replace function public.viewer_links_on_remove() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.viewer_links set revoked_at = now(), revoked_by = auth.uid() where email = old.email and revoked_at is null;
  return old;
end;
$$;
drop trigger if exists viewer_emails_links on public.viewer_emails;
create trigger viewer_emails_links after delete on public.viewer_emails for each row execute function public.viewer_links_on_remove();

-- ---------- الصلاحيات ----------
revoke execute on function public.viewer_link_eligible(text), public.viewer_link_create(text, int, int), public.viewer_link_list(),
  public.viewer_link_revoke(text), public.viewer_link_status(), public.viewer_link_redeem(text, text, text),
  public.viewer_link_bind(uuid, uuid, uuid), public.viewer_links_on_remove() from public, anon, authenticated;
grant execute on function public.viewer_link_create(text, int, int), public.viewer_link_list(), public.viewer_link_revoke(text),
  public.viewer_link_status() to authenticated;
grant execute on function public.viewer_link_redeem(text, text, text), public.viewer_link_bind(uuid, uuid, uuid) to service_role;

-- تحقق
select 'tables (expect 4): ' || count(*)::text from pg_tables where schemaname = 'public' and tablename like 'viewer_link%'
union all select 'link_session_ok policies (expect 8): ' || count(*)::text from pg_policies where schemaname = 'public' and policyname = 'link_session_ok'
union all select 'is_member gated: ' || (prosrc like '%link_session_ok%')::text from pg_proc where oid = 'public.is_member()'::regprocedure
union all select 'is_viewer unchanged: ' || (prosrc not like '%link_session_ok%')::text from pg_proc where oid = 'public.is_viewer()'::regprocedure
union all select 'anon grants on link tables (expect 0): ' || count(*)::text from information_schema.role_table_grants where grantee in ('anon', 'authenticated') and table_schema = 'public' and table_name like 'viewer_link%';

-- ---------- اختبار رابط المشرف (كله يرجع في الآخر، ما يتغير شي) ----------
-- مستخدمين وهميين بس: أدمن، موظف، مشرف قديم بكلمة مرور، ومشرف جديد بالرابط. ما نلمس بيانات حقيقية.
reset role; select set_config('request.jwt.claims', '', true);
select set_config('vl.out', '', true), set_config('vl.n', '0', true), set_config('vl.f', '0', true);
create function pg_temp.chk(name text, cond boolean, info text default '') returns void language plpgsql as $c$
begin
  perform set_config('vl.n', (current_setting('vl.n')::int + 1)::text, true);
  if coalesce(cond, false) then return; end if;
  perform set_config('vl.f', (current_setting('vl.f')::int + 1)::text, true);
  perform set_config('vl.out', current_setting('vl.out') || ' | FAIL ' || name || ': ' || coalesce(info, ''), true);
end $c$;
create function pg_temp.as_user(uid text, sid text, aal text default 'aal1') returns void language sql as $c$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'session_id', sid, 'aal', aal)::text, true);
$c$;
create function pg_temp.sha(t text) returns text language sql immutable as $c$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $c$;

-- الأدمن الوهمي
insert into public.admin_emails(email) values ('vl-admin@example.com');
select set_config('vl.admin', gen_random_uuid()::text, true);
insert into auth.users(id, email, raw_user_meta_data, created_at) values (current_setting('vl.admin')::uuid, 'vl-admin@example.com', '{"full_name":"vl admin"}', now());
-- موظف: ينضاف بانتظار التسجيل ويتسجل برمز دعوته
insert into public.profiles(id, email, full_name, role, placeholder) values (gen_random_uuid(), 'vl-eng@example.com', 'vl eng', 'engineer', true);
select set_config('vl.eng', gen_random_uuid()::text, true);
insert into auth.users(id, email, raw_user_meta_data, created_at)
  select current_setting('vl.eng')::uuid, 'vl-eng@example.com', jsonb_build_object('invite_code', code), now() from public.invites where email = 'vl-eng@example.com';
-- مشرف قديم بكلمة مرور (زي فواز)
insert into public.viewer_emails(email, full_name) values ('vl-old@example.com', 'vl old');
select set_config('vl.old', gen_random_uuid()::text, true);
insert into auth.users(id, email, raw_user_meta_data, created_at)
  select current_setting('vl.old')::uuid, 'vl-old@example.com', jsonb_build_object('invite_code', code), now() from public.invites where email = 'vl-old@example.com';
-- المشرف الجديد (زي حسن): في القائمة بس، ما له حساب
insert into public.viewer_emails(email, full_name) values ('vl-new@example.com', 'vl new');
-- مهام للموظف (عمود نوع العمل لو موجود في القاعدة)
do $d$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'work_kind') then
    execute $q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level, work_kind)
      select current_setting('vl.eng')::uuid, 'vl', 'vl project ' || g, 'vl type', 'vl', current_date, 3, 'إعداد' from generate_series(1, 3) g$q$;
  else
    execute $q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level)
      select current_setting('vl.eng')::uuid, 'vl', 'vl project ' || g, 'vl type', 'vl', current_date, 3 from generate_series(1, 3) g$q$;
  end if;
end $d$;
select pg_temp.chk('setup: engineer and old supervisor got their roles',
  (select string_agg(role, ',' order by email) from public.profiles where email in ('vl-eng@example.com', 'vl-old@example.com')) = 'engineer,viewer',
  (select string_agg(email || '=' || role, ',') from public.profiles where email like 'vl-%'));

-- ===== مرجع: كم مهمة يشوفها المشرف القديم بجلسته العادية =====
set local role authenticated; select pg_temp.as_user(current_setting('vl.old'), gen_random_uuid()::text);
select set_config('vl.seen', (select count(*) from public.tasks)::text, true);
select pg_temp.chk('old supervisor sees tasks (reference)', current_setting('vl.seen')::int >= 3, current_setting('vl.seen'));
select pg_temp.chk('old supervisor status none', public.viewer_link_status() = 'none', public.viewer_link_status());

-- ===== anon و authenticated ما يوصلون للجداول ولا لدوال الخدمة =====
reset role; set local role anon;
do $d$ begin perform 1 from public.viewer_links; perform pg_temp.chk('anon cannot read viewer_links', false, 'read worked');
exception when insufficient_privilege then perform pg_temp.chk('anon cannot read viewer_links', true); end $d$;
do $d$ begin perform public.viewer_link_redeem(repeat('a', 64), 'x', 'x'); perform pg_temp.chk('anon cannot redeem', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('anon cannot redeem', true); end $d$;
do $d$ begin perform public.viewer_link_create('vl-new@example.com'); perform pg_temp.chk('anon cannot create', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('anon cannot create', true); end $d$;
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vl.eng'), gen_random_uuid()::text);
do $d$ begin perform 1 from public.viewer_links; perform pg_temp.chk('member cannot read viewer_links', false, 'read worked');
exception when insufficient_privilege then perform pg_temp.chk('member cannot read viewer_links', true); end $d$;
do $d$ begin perform 1 from public.viewer_link_sessions; perform pg_temp.chk('member cannot read viewer_link_sessions', false, 'read worked');
exception when insufficient_privilege then perform pg_temp.chk('member cannot read viewer_link_sessions', true); end $d$;
do $d$ begin perform public.viewer_link_redeem(repeat('a', 64), 'x', 'x'); perform pg_temp.chk('member cannot redeem', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('member cannot redeem', true); end $d$;
do $d$ begin perform public.viewer_link_bind(gen_random_uuid(), gen_random_uuid(), gen_random_uuid()); perform pg_temp.chk('member cannot bind', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('member cannot bind', true); end $d$;
do $d$ begin perform public.viewer_link_create('vl-new@example.com'); perform pg_temp.chk('member cannot create', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('member cannot create', true); end $d$;
do $d$ begin perform public.viewer_link_list(); perform pg_temp.chk('member cannot list', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('member cannot list', true); end $d$;
do $d$ begin perform public.viewer_link_revoke('vl-new@example.com'); perform pg_temp.chk('member cannot revoke', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('member cannot revoke', true); end $d$;
select pg_temp.chk('engineer sees own tasks', (select count(*) from public.tasks) = 3, (select count(*) from public.tasks)::text);
do $d$ declare n int; begin
  update public.profiles set full_name = 'vl eng 2' where id = current_setting('vl.eng')::uuid; get diagnostics n = row_count;
  perform pg_temp.chk('engineer can still rename own profile', n = 1, n::text);
exception when others then perform pg_temp.chk('engineer can still rename own profile', false, sqlerrm); end $d$;
select pg_temp.chk('engineer status none', public.viewer_link_status() = 'none', public.viewer_link_status());

-- ===== الأدمن يسوي الرابط =====
select pg_temp.as_user(current_setting('vl.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('admin is admin', public.is_admin());
do $d$ begin perform public.viewer_link_create('vl-eng@example.com'); perform pg_temp.chk('no link for an engineer', false, 'worked');
exception when others then perform pg_temp.chk('no link for an engineer', sqlerrm like '%للمشرفين%', sqlerrm); end $d$;
do $d$ begin perform public.viewer_link_create('vl-admin@example.com'); perform pg_temp.chk('no link for the admin', false, 'worked');
exception when others then perform pg_temp.chk('no link for the admin', sqlerrm like '%للمشرفين%', sqlerrm); end $d$;
do $d$ begin perform public.viewer_link_create('nobody@example.com'); perform pg_temp.chk('no link for an unlisted email', false, 'worked');
exception when others then perform pg_temp.chk('no link for an unlisted email', sqlerrm like '%للمشرفين%', sqlerrm); end $d$;
do $d$ begin perform public.viewer_link_create('vl-new@example.com', 0); perform pg_temp.chk('days must be 1 to 365', false, 'worked');
exception when others then perform pg_temp.chk('days must be 1 to 365', true); end $d$;
select set_config('vl.tok1', public.viewer_link_create('vl-new@example.com', 30, 5) ->> 'token', true);
select pg_temp.chk('token is 43 url-safe chars', current_setting('vl.tok1') ~ '^[A-Za-z0-9_-]{43}$', current_setting('vl.tok1'));
select pg_temp.chk('admin list shows the active link',
  (select active and uses = 0 and max_uses = 5 and expires_at > now() + interval '29 days' from public.viewer_link_list() where email = 'vl-new@example.com'));
reset role;
select pg_temp.chk('only the hash is stored',
  (select count(*) from public.viewer_links where token_hash = pg_temp.sha(current_setting('vl.tok1'))) = 1
  and not exists (select 1 from public.viewer_links where token_hash = current_setting('vl.tok1') or coalesce(last_agent, '') like '%' || current_setting('vl.tok1') || '%'));

-- ===== الخدمة تستلم الرمز (service_role) =====
set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('wrong token is invalid', public.viewer_link_redeem(pg_temp.sha('wrong'), '1.1.1.1', 'ua') ->> 'error' = 'invalid');
select pg_temp.chk('malformed hash is invalid', public.viewer_link_redeem('zz', '1.1.1.1', 'ua') ->> 'error' = 'invalid');
select set_config('vl.r1', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok1')), '2.2.2.2', 'Mozilla/5.0 test')::text, true);
select pg_temp.chk('good token redeems for a new account',
  (current_setting('vl.r1')::jsonb ->> 'ok')::boolean and current_setting('vl.r1')::jsonb ->> 'user_id' is null
  and current_setting('vl.r1')::jsonb ->> 'email' = 'vl-new@example.com' and length(current_setting('vl.r1')::jsonb ->> 'invite_code') > 5, current_setting('vl.r1'));
reset role;
select pg_temp.chk('redeem counted one use', (select uses = 1 and last_used_at is not null from public.viewer_links where token_hash = pg_temp.sha(current_setting('vl.tok1'))));
select pg_temp.chk('new account is marked link only', exists (select 1 from public.viewer_link_accounts where email = 'vl-new@example.com'));
-- الخدمة تسوي الحساب (auth.admin.createUser) برمز الدعوة: نفس طريق التسجيل، guard_signup و handle_new_user
select set_config('vl.new', gen_random_uuid()::text, true);
insert into auth.users(id, email, raw_user_meta_data, created_at)
  values (current_setting('vl.new')::uuid, 'vl-new@example.com', jsonb_build_object('invite_code', current_setting('vl.r1')::jsonb ->> 'invite_code', 'full_name', 'vl new'), now());
select pg_temp.chk('account became a normal viewer via handle_new_user',
  (select role = 'viewer' and not placeholder and full_name = 'vl new' from public.profiles where id = current_setting('vl.new')::uuid)
  and not exists (select 1 from public.invites where email = 'vl-new@example.com')
  and not exists (select 1 from auth.users where id = current_setting('vl.new')::uuid and raw_user_meta_data ? 'invite_code'));
-- وبدون رمز الدعوة الحارس يرفض (التسجيل بالدعوة بس، ما تغير)
do $d$ begin insert into auth.users(id, email, created_at) values (gen_random_uuid(), 'vl-stranger@example.com', now());
  perform pg_temp.chk('guard_signup still refuses without an invite', false, 'inserted');
exception when others then perform pg_temp.chk('guard_signup still refuses without an invite', sqlerrm like '%invite_required%', sqlerrm); end $d$;
set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('vl.s1', gen_random_uuid()::text, true);
select pg_temp.chk('bind the new session',
  (public.viewer_link_bind((current_setting('vl.r1')::jsonb ->> 'link_id')::uuid, current_setting('vl.new')::uuid, current_setting('vl.s1')::uuid) ->> 'ok')::boolean);
do $d$ begin perform public.viewer_link_bind((current_setting('vl.r1')::jsonb ->> 'link_id')::uuid, current_setting('vl.eng')::uuid, gen_random_uuid());
  perform pg_temp.chk('bind refuses another user', false, 'worked');
exception when others then perform pg_temp.chk('bind refuses another user', sqlerrm = 'not_viewer', sqlerrm); end $d$;
do $d$ begin perform public.viewer_link_bind((current_setting('vl.r1')::jsonb ->> 'link_id')::uuid, current_setting('vl.old')::uuid, current_setting('vl.s1')::uuid);
  perform pg_temp.chk('bind refuses a viewer of another email', false, 'worked');
exception when others then perform pg_temp.chk('bind refuses a viewer of another email', sqlerrm = 'not_viewer', sqlerrm); end $d$;

-- ===== المشرف بجلسة الرابط: يشوف زي المشرف بالضبط، وما يكتب =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vl.new'), current_setting('vl.s1'));
select pg_temp.chk('link session sees what a viewer sees', (select count(*) from public.tasks) = current_setting('vl.seen')::int, (select count(*) from public.tasks)::text);
select pg_temp.chk('link session: is_viewer, is_member, not admin', public.is_viewer() and public.is_member() and not public.is_admin());
select pg_temp.chk('link session reads profiles, types, units', (select count(*) from public.profiles) > 0);
select pg_temp.chk('link session status ok', public.viewer_link_status() = 'ok', public.viewer_link_status());
do $d$ begin insert into public.tasks(user_id, unit, project, type_name, description, received_date) values (current_setting('vl.new')::uuid, 'x', 'x', 'x', 'x', current_date);
  perform pg_temp.chk('link session cannot add a task', false, 'inserted');
exception when others then perform pg_temp.chk('link session cannot add a task', true); end $d$;
do $d$ declare n int; r record; begin
  update public.tasks set project = 'hacked' where user_id = current_setting('vl.eng')::uuid; get diagnostics n = row_count;
  perform pg_temp.chk('link session cannot change a task', n = 0, n::text);
  delete from public.tasks; get diagnostics n = row_count;
  perform pg_temp.chk('link session cannot delete a task', n = 0, n::text);
  update public.profiles set role = 'manager', can_edit_all = true where id = current_setting('vl.new')::uuid;
  select role, can_edit_all into r from public.profiles where id = current_setting('vl.new')::uuid;
  perform pg_temp.chk('link session cannot raise its role', r.role = 'viewer' and not r.can_edit_all, r.role);
end $d$;
do $d$ begin perform public.viewer_link_create('vl-new@example.com'); perform pg_temp.chk('link session cannot make links', false, 'worked');
exception when others then perform pg_temp.chk('link session cannot make links', true); end $d$;

-- ===== نفس الحساب بجلسة مو من رابط (مثلا حط كلمة مرور): ما يشوف شي =====
select pg_temp.as_user(current_setting('vl.new'), gen_random_uuid()::text);
select pg_temp.chk('other session of a link account sees no tasks', (select count(*) from public.tasks) = 0, (select count(*) from public.tasks)::text);
select pg_temp.chk('other session sees no profiles', (select count(*) from public.profiles) = 0);
select pg_temp.chk('other session: not member', not public.is_member());
do $d$ begin insert into public.tasks(user_id, unit, project, type_name, description, received_date) values (current_setting('vl.new')::uuid, 'x', 'x', 'x', 'x', current_date);
  perform pg_temp.chk('other session cannot add a task', false, 'inserted');
exception when others then perform pg_temp.chk('other session cannot add a task', true); end $d$;
select pg_temp.chk('other session status blocked', public.viewer_link_status() = 'blocked', public.viewer_link_status());
select pg_temp.as_user(current_setting('vl.new'), 'not-a-uuid');
select pg_temp.chk('bad session id sees nothing', (select count(*) from public.tasks) = 0);

-- ===== الأدمن يلغي الرابط: الجلسة تفقد البيانات على طول =====
select pg_temp.as_user(current_setting('vl.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('admin revokes', public.viewer_link_revoke('vl-new@example.com') = 1);
select pg_temp.chk('admin list shows not active', (select not active and revoked_at is not null and sessions = 1 from public.viewer_link_list() where email = 'vl-new@example.com'));
select pg_temp.as_user(current_setting('vl.new'), current_setting('vl.s1'));
select pg_temp.chk('revoked: link session sees no tasks', (select count(*) from public.tasks) = 0);
select pg_temp.chk('revoked: not member (voice and files closed too)', not public.is_member());
do $d$ begin insert into public.tasks(user_id, unit, project, type_name, description, received_date) values (current_setting('vl.new')::uuid, 'x', 'x', 'x', 'x', current_date);
  perform pg_temp.chk('revoked session cannot add a task', false, 'inserted');
exception when others then perform pg_temp.chk('revoked session cannot add a task', true); end $d$;
select pg_temp.chk('revoked: status revoked', public.viewer_link_status() = 'revoked', public.viewer_link_status());
reset role; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('revoked token does not redeem', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok1')), '2.2.2.2', 'ua') ->> 'error' = 'revoked');

-- ===== رابط جديد: الحساب موجود، يرجع يشوف بجلسة جديدة، والقديمة تبقى مقفولة =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vl.admin'), gen_random_uuid()::text, 'aal2');
select set_config('vl.tok2', public.viewer_link_create('vl-new@example.com', 7, 2) ->> 'token', true);
select set_config('vl.tok3', public.viewer_link_create('vl-new@example.com', 7, 2) ->> 'token', true);
reset role; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('a newer link replaces the older one', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok2')), '3.3.3.3', 'ua') ->> 'error' = 'revoked');
select set_config('vl.r3', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok3')), '3.3.3.3', 'ua')::text, true);
select pg_temp.chk('existing account redeems with its id and no invite',
  current_setting('vl.r3')::jsonb ->> 'user_id' = current_setting('vl.new') and current_setting('vl.r3')::jsonb ->> 'invite_code' is null, current_setting('vl.r3'));
select set_config('vl.s3', gen_random_uuid()::text, true);
select pg_temp.chk('bind second session', (public.viewer_link_bind((current_setting('vl.r3')::jsonb ->> 'link_id')::uuid, current_setting('vl.new')::uuid, current_setting('vl.s3')::uuid) ->> 'ok')::boolean);
select pg_temp.chk('second redeem ok', (public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok3')), '3.3.3.3', 'ua') ->> 'ok')::boolean);
select pg_temp.chk('third redeem is over the 2 uses', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok3')), '3.3.3.3', 'ua') ->> 'error' = 'used_up');
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vl.new'), current_setting('vl.s3'));
select pg_temp.chk('new link session sees tasks again', (select count(*) from public.tasks) = current_setting('vl.seen')::int);
select pg_temp.as_user(current_setting('vl.new'), current_setting('vl.s1'));
select pg_temp.chk('old revoked session stays closed', (select count(*) from public.tasks) = 0);

-- ===== انتهاء المدة =====
reset role; select set_config('request.jwt.claims', '', true);
update public.viewer_links set expires_at = now() - interval '1 minute' where token_hash = pg_temp.sha(current_setting('vl.tok3'));
set local role authenticated; select pg_temp.as_user(current_setting('vl.new'), current_setting('vl.s3'));
select pg_temp.chk('expired: session sees no tasks', (select count(*) from public.tasks) = 0);
select pg_temp.chk('expired: status expired', public.viewer_link_status() = 'expired', public.viewer_link_status());
reset role; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('expired token does not redeem', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok3')), '3.3.3.3', 'ua') ->> 'error' = 'expired');

-- ===== المشرف القديم بكلمة مرور: رابطه لا يأثر على دخوله العادي =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vl.admin'), gen_random_uuid()::text, 'aal2');
select set_config('vl.tok4', public.viewer_link_create('vl-old@example.com') ->> 'token', true);
reset role; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('password viewer can also get a link', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok4')), '4.4.4.4', 'ua') ->> 'user_id' = current_setting('vl.old'));
select pg_temp.chk('password viewer is not marked link only', not exists (select 1 from public.viewer_link_accounts where email = 'vl-old@example.com'));
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vl.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('revoke old viewer link', public.viewer_link_revoke('vl-old@example.com') = 1);
select pg_temp.as_user(current_setting('vl.old'), gen_random_uuid()::text);
select pg_temp.chk('old viewer password session still works', (select count(*) from public.tasks) = current_setting('vl.seen')::int);

-- ===== حذف المشرف من القائمة يلغي روابطه =====
select pg_temp.as_user(current_setting('vl.admin'), gen_random_uuid()::text, 'aal2');
select set_config('vl.tok5', public.viewer_link_create('vl-new@example.com') ->> 'token', true);
delete from public.viewer_emails where email = 'vl-new@example.com';
select pg_temp.chk('removing the supervisor revokes the link', (select not active from public.viewer_link_list() where email = 'vl-new@example.com'));
reset role; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('removed supervisor token does not redeem', public.viewer_link_redeem(pg_temp.sha(current_setting('vl.tok5')), '5.5.5.5', 'ua') ->> 'ok' = 'false');

-- ===== حد المحاولات الغلط =====
select count(public.viewer_link_redeem(pg_temp.sha('guess' || g), '9.9.9.9', 'ua')) from generate_series(1, 10) g;
select pg_temp.chk('rate limit after 10 wrong tries', public.viewer_link_redeem(pg_temp.sha('guess-more'), '9.9.9.9', 'ua') ->> 'error' = 'rate');
select pg_temp.chk('other devices are not blocked by it', public.viewer_link_redeem(pg_temp.sha('guess-more'), '8.8.8.8', 'ua') ->> 'error' = 'invalid');
reset role; select set_config('request.jwt.claims', '', true);
select pg_temp.chk('ip stored only as a hash', not exists (select 1 from public.viewer_link_attempts where ip_hash in ('9.9.9.9', '8.8.8.8')));

-- ===== المستخدمين الحقيقيين ما تأثروا =====
select pg_temp.chk('real sessions are not link sessions', (select count(*) from public.viewer_link_sessions s join public.profiles p on p.id = s.user_id where p.email not like 'vl-%') = 0);

do $t$ begin
  raise exception 'RESULT viewer_link: % checks, % failed%', current_setting('vl.n'), current_setting('vl.f'), current_setting('vl.out');
end $t$;
