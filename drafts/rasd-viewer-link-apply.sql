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
