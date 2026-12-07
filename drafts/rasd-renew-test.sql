-- اختبار viewer_link_renew في معاملة ترجع كلها: يطبق viewer_link_renew.sql ويجربه بمستخدمين وهميين، وفي الآخر يرمي خطأ فيه النتيجة. يحتاج viewer_link.sql مطبق قبله.
-- ما يتغير أي شي في القاعدة. النتيجة المطلوبة: RESULT viewer_link_renew: N checks, 0 failed
-- ملف مبني، لا تعدله: عدل viewer_link_renew.sql أو viewer_link_renew_test_body.sql وشغل tools/sql/make_viewer_link_test.py
begin;

-- رابط المشرف بالتجديد الشهري (طلب المالك 7 ديسمبر 2026): الرابط ما له مدة ثابتة. يشتغل شهر، وكل شهر الأدمن يجيه تنبيه ويجدده.
-- لو ما جدده، الرابط وكل جلسة انفتحت به يوقفون، ولما يجدده يرجعون يشتغلون (نفس الرابط ونفس الجلسات، بدون رابط جديد).
-- والأدمن يقدر يوقف الرابط في أي وقت ويشغله تاني. الرابط الجديد يلغي القديم نهائيا زي قبل.
-- مفعل دائما (always_on): الرابط ما يخلص ولا يجي عليه تنبيه تجديد. يبقى الإيقاف شغال عليه. لما الأدمن يشيل مفعل دائما
-- الرابط يوقف على طول (paused) لحدي ما يجدده أو يشغله.
-- يتشغل بعد viewer_link.sql (مطبق)، مرة وحدة في محرر SQL، وآمن لو اتشغل مرة ثانية.
--
-- الحالات: شغال (ما اتلغى، ما اتوقف، ومفعل دائما أو مدته ما خلصت). محتاج تجديد (مدته خلصت أو باقي عليها 3 أيام). موقف (الأدمن وقفه). ملغي (رابط جديد أو حذف المشرف).
-- انتهاء المدة ما يخلي الرابط ميت: كل الفحوص تحسب الحالة من الصف وقتها، فالتجديد يرجع كل شي على طول.
-- عدد مرات الدخول: يحسب الدخول الجديد بس (الجلسة تتحفظ زي تذكرني)، والتجديد ما يصفره. الأدمن يشوف العدد،
-- ولو خلص يسوي رابط جديد. الروابط الجديدة من التطبيق 10 مرات بدل 5 لأن الرابط صار يعيش شهور.

alter table public.viewer_links add column if not exists paused_at timestamptz;
alter table public.viewer_links add column if not exists paused_by uuid;
alter table public.viewer_links add column if not exists renewed_at timestamptz;
alter table public.viewer_links add column if not exists renewed_by uuid;
alter table public.viewer_links add column if not exists always_on boolean not null default false;

-- ---------- الجلسة: لازم رابطها ما اتلغى ولا اتوقف ومدته شغالة ----------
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
              where s.session_id = cur.sid and s.user_id = cur.uid and l.revoked_at is null and l.paused_at is null and (l.always_on or l.expires_at > now()))
    else not exists (
      select 1 from public.viewer_link_accounts a
      where a.email in (select lower(p.email) from public.profiles p where p.id = cur.uid
                        union select lower(u.email) from auth.users u where u.id = cur.uid))
  end
  from cur;
$$;

-- ---------- حالة الجلسة للتطبيق ----------
-- none, ok, paused (الأدمن وقفه), expired (محتاج تجديد), revoked (رابط جديد أو حذف), blocked (حساب رابط بجلسة مو من رابط)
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
    when exists (select 1 from ln) then (select case when revoked_at is not null then 'revoked' when paused_at is not null then 'paused'
                                                     when not always_on and expires_at <= now() then 'expired' else 'ok' end from ln limit 1)
    when not public.link_session_ok() then 'blocked'
    else 'none' end;
$$;

-- ---------- الخدمة: استلام الرمز ----------
-- الموقف يرجع expired للخدمة (نفس رسالة المشرف: الدخول موقف لحدي ما الأدمن يجدده)، فالخدمة المنشورة ما تحتاج تتغير
create or replace function public.viewer_link_redeem(p_hash text, p_ip text default '', p_agent text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  h text := lower(coalesce(p_hash, ''));
  ip text := encode(sha256(convert_to(coalesce(p_ip, ''), 'UTF8')), 'hex');
  l public.viewer_links; uid uuid; code text; nm text;
begin
  delete from public.viewer_link_attempts where at < now() - interval '1 day';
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
  -- رابط صحيح بس موقف أو محتاج تجديد: ما نحسبه محاولة غلط (المشرف بيفتحه كذا مرة لين الأدمن يجدده)
  if l.revoked_at is null and (l.paused_at is not null or (not l.always_on and l.expires_at <= now())) then
    return jsonb_build_object('ok', false, 'error', 'expired', 'paused', l.paused_at is not null);
  end if;
  if l.revoked_at is not null or l.uses >= l.max_uses or not public.viewer_link_eligible(l.email) then
    insert into public.viewer_link_attempts(ip_hash, ok) values (ip, false);
    return jsonb_build_object('ok', false, 'error',
      case when l.revoked_at is not null then 'revoked' when l.uses >= l.max_uses then 'used_up' else 'not_viewer' end);
  end if;
  select u.id into uid from auth.users u where lower(u.email) = l.email order by u.created_at limit 1;
  if uid is null then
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

-- ---------- الخدمة: ربط الجلسة (الرابط لازم يكون شغال) ----------
create or replace function public.viewer_link_bind(p_link uuid, p_user uuid, p_session uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare l public.viewer_links; nm text;
begin
  select * into l from public.viewer_links where id = p_link;
  if not found or l.revoked_at is not null or l.paused_at is not null or (not l.always_on and l.expires_at <= now()) then raise exception 'link_inactive' using errcode = '22023'; end if;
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

-- ---------- الأدمن: آخر رابط لكل مشرف مع حالته ----------
-- state: always (مفعل دائما), active, due (شغال وباقي 3 أيام أو أقل), expired (محتاج تجديد، موقف لحدي ما يتجدد), paused, revoked.
-- due_renew: محتاج تنبيه تجديد (أبدا للمفعل دائما)
drop function if exists public.viewer_link_list();
create function public.viewer_link_list()
returns table (email text, full_name text, id uuid, created_at timestamptz, expires_at timestamptz, max_uses int, uses int, last_used_at timestamptz,
               revoked_at timestamptz, paused_at timestamptz, renewed_at timestamptz, always_on boolean, active boolean, state text, due_renew boolean, sessions bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  return query
    select distinct on (l.email) l.email, coalesce(v.full_name, '')::text, l.id, l.created_at, l.expires_at, l.max_uses, l.uses, l.last_used_at,
           l.revoked_at, l.paused_at, l.renewed_at, l.always_on,
           (l.revoked_at is null and l.paused_at is null and (l.always_on or l.expires_at > now())) as active,
           (case when l.revoked_at is not null then 'revoked' when l.paused_at is not null then 'paused' when l.always_on then 'always'
                 when l.expires_at <= now() then 'expired' when l.expires_at <= now() + interval '3 days' then 'due' else 'active' end)::text as state,
           (l.revoked_at is null and l.paused_at is null and not l.always_on and l.expires_at <= now() + interval '3 days') as due_renew,
           (select count(*) from public.viewer_link_sessions s where s.link_id = l.id)
    from public.viewer_links l left join public.viewer_emails v on v.email = l.email
    order by l.email, l.created_at desc;
end;
$$;

-- ---------- الأدمن: جدد شهر (ويشغل الموقف) ----------
-- يشتغل على آخر رابط مو ملغي للمشرف. المدة 30 يوم من الحين، وعدد مرات الدخول ما يتصفر
create or replace function public.viewer_link_renew(p_email text, p_days int default 30) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, ''))); l public.viewer_links;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if p_days is null or p_days < 1 or p_days > 90 then raise exception 'مدة التجديد من يوم لحد 90 يوم' using errcode = '22023'; end if;
  if not public.viewer_link_eligible(e) then raise exception 'الرابط للمشرفين اللي في القائمة بس' using errcode = '22023'; end if;
  update public.viewer_links set expires_at = now() + make_interval(days => p_days), paused_at = null, paused_by = null,
         renewed_at = now(), renewed_by = auth.uid()
  where id = (select x.id from public.viewer_links x where x.email = e and x.revoked_at is null order by x.created_at desc limit 1)
  returning * into l;
  if l.id is null then raise exception 'ما في رابط شغال لهذا المشرف، سو رابط جديد' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true, 'email', l.email, 'expires_at', l.expires_at, 'uses', l.uses, 'max_uses', l.max_uses);
end;
$$;

-- ---------- الأدمن: إيقاف الرابط (يرجع بالتشغيل) ----------
create or replace function public.viewer_link_pause(p_email text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  update public.viewer_links set paused_at = now(), paused_by = auth.uid()
  where email = lower(btrim(coalesce(p_email, ''))) and revoked_at is null and paused_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------- الأدمن: تشغيل الموقف ----------
-- الشهري: تجديد شهر من الحين. المفعل دائما: يرجع يشتغل بس (التجديد يشيل الإيقاف وما يغير مفعل دائما)
create or replace function public.viewer_link_resume(p_email text) returns jsonb
language sql volatile security definer set search_path = public as $$
  select public.viewer_link_renew(p_email, 30);
$$;

-- ---------- الأدمن: مفعل دائما (تشغيل أو إطفاء) ----------
-- تشغيل: الرابط ما يخلص ولا يجي عليه تنبيه (الإيقاف يبقى زي ما هو). إطفاء: يرجع شهري ويوقف على طول لحدي ما يتجدد أو يتشغل
create or replace function public.viewer_link_always(p_email text, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, ''))); l public.viewer_links;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if p_on is null then raise exception 'p_on مطلوب' using errcode = '22023'; end if;
  if p_on and not public.viewer_link_eligible(e) then raise exception 'الرابط للمشرفين اللي في القائمة بس' using errcode = '22023'; end if;
  update public.viewer_links x set always_on = p_on,
         paused_at = case when p_on then x.paused_at else coalesce(x.paused_at, now()) end,
         paused_by = case when p_on or x.paused_at is not null then x.paused_by else auth.uid() end
  where x.id = (select y.id from public.viewer_links y where y.email = e and y.revoked_at is null order by y.created_at desc limit 1)
  returning * into l;
  if l.id is null then raise exception 'ما في رابط شغال لهذا المشرف، سو رابط جديد' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true, 'email', l.email, 'always_on', l.always_on, 'paused', l.paused_at is not null);
end;
$$;

-- ---------- الصلاحيات ----------
revoke execute on function public.viewer_link_list(), public.viewer_link_renew(text, int), public.viewer_link_pause(text),
  public.viewer_link_resume(text), public.viewer_link_always(text, boolean) from public, anon, authenticated;
grant execute on function public.viewer_link_list(), public.viewer_link_renew(text, int), public.viewer_link_pause(text),
  public.viewer_link_resume(text), public.viewer_link_always(text, boolean) to authenticated;
revoke execute on function public.viewer_link_redeem(text, text, text), public.viewer_link_bind(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.viewer_link_redeem(text, text, text), public.viewer_link_bind(uuid, uuid, uuid) to service_role;

-- تحقق
select 'columns (expect 5): ' || count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'viewer_links' and column_name in ('paused_at', 'paused_by', 'renewed_at', 'renewed_by', 'always_on')
union all select 'link_session_ok checks pause: ' || (prosrc like '%paused_at is null%')::text from pg_proc where oid = 'public.link_session_ok()'::regprocedure
union all select 'admin functions for authenticated (expect 5): ' || count(*)::text from information_schema.role_routine_grants where grantee = 'authenticated' and routine_schema = 'public' and routine_name in ('viewer_link_list', 'viewer_link_renew', 'viewer_link_pause', 'viewer_link_resume', 'viewer_link_always')
union all select 'anon on link functions (expect 0): ' || count(*)::text from information_schema.role_routine_grants where grantee = 'anon' and routine_schema = 'public' and routine_name in ('viewer_link_list', 'viewer_link_renew', 'viewer_link_pause', 'viewer_link_resume', 'viewer_link_always', 'viewer_link_redeem', 'viewer_link_bind');

-- ---------- اختبار التجديد الشهري والإيقاف (كله يرجع في الآخر) ----------
-- يحتاج viewer_link.sql مطبق. مستخدمين وهميين بس: أدمن، موظف، ومشرف جديد بالرابط.
reset role; select set_config('request.jwt.claims', '', true);
select set_config('vr.out', '', true), set_config('vr.n', '0', true), set_config('vr.f', '0', true);
create function pg_temp.chk(name text, cond boolean, info text default '') returns void language plpgsql as $c$
begin
  perform set_config('vr.n', (current_setting('vr.n')::int + 1)::text, true);
  if coalesce(cond, false) then return; end if;
  perform set_config('vr.f', (current_setting('vr.f')::int + 1)::text, true);
  perform set_config('vr.out', current_setting('vr.out') || ' | FAIL ' || name || ': ' || coalesce(info, ''), true);
end $c$;
create function pg_temp.as_user(uid text, sid text, aal text default 'aal1') returns void language sql as $c$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'session_id', sid, 'aal', aal)::text, true);
$c$;
create function pg_temp.as_service() returns void language sql as $c$ select set_config('request.jwt.claims', '{"role":"service_role"}', true); $c$;
create function pg_temp.sha(t text) returns text language sql immutable as $c$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $c$;

insert into public.admin_emails(email) values ('vr-admin@example.com');
select set_config('vr.admin', gen_random_uuid()::text, true);
insert into auth.users(id, email, raw_user_meta_data, created_at) values (current_setting('vr.admin')::uuid, 'vr-admin@example.com', '{}', now());
insert into public.profiles(id, email, full_name, role, placeholder) values (gen_random_uuid(), 'vr-eng@example.com', 'vr eng', 'engineer', true);
select set_config('vr.eng', gen_random_uuid()::text, true);
insert into auth.users(id, email, raw_user_meta_data, created_at)
  select current_setting('vr.eng')::uuid, 'vr-eng@example.com', jsonb_build_object('invite_code', code), now() from public.invites where email = 'vr-eng@example.com';
insert into public.viewer_emails(email, full_name) values ('vr-new@example.com', 'vr new');
do $d$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'work_kind') then
    execute $q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level, work_kind)
      select current_setting('vr.eng')::uuid, 'vr', 'vr project ' || g, 'vr type', 'vr', current_date, 3, 'إعداد' from generate_series(1, 3) g$q$;
  else
    execute $q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level)
      select current_setting('vr.eng')::uuid, 'vr', 'vr project ' || g, 'vr type', 'vr', current_date, 3 from generate_series(1, 3) g$q$;
  end if;
end $d$;

-- الرابط والحساب والجلسة
set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select set_config('vr.tok', public.viewer_link_create('vr-new@example.com', 30, 10) ->> 'token', true);
reset role; set local role service_role; select pg_temp.as_service();
select set_config('vr.r', public.viewer_link_redeem(pg_temp.sha(current_setting('vr.tok')), '1.2.3.4', 'ua')::text, true);
reset role;
select set_config('vr.new', gen_random_uuid()::text, true);
insert into auth.users(id, email, raw_user_meta_data, created_at)
  values (current_setting('vr.new')::uuid, 'vr-new@example.com', jsonb_build_object('invite_code', current_setting('vr.r')::jsonb ->> 'invite_code'), now());
set local role service_role; select pg_temp.as_service();
select set_config('vr.s1', gen_random_uuid()::text, true);
select pg_temp.chk('setup: link redeemed and session bound',
  (current_setting('vr.r')::jsonb ->> 'ok')::boolean
  and (public.viewer_link_bind((current_setting('vr.r')::jsonb ->> 'link_id')::uuid, current_setting('vr.new')::uuid, current_setting('vr.s1')::uuid) ->> 'ok')::boolean,
  current_setting('vr.r'));
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.eng'), gen_random_uuid()::text);
select set_config('vr.all', (select count(*) from public.tasks)::text, true);
-- عدد اللي يشوفه المشرف بالرابط وهو شغال (مرجع)
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select set_config('vr.seen', (select count(*) from public.tasks)::text, true);
select pg_temp.chk('active: link session sees tasks', current_setting('vr.seen')::int >= 3, current_setting('vr.seen'));

-- ===== الصلاحيات =====
reset role; set local role anon;
do $d$ begin perform public.viewer_link_renew('vr-new@example.com'); perform pg_temp.chk('anon cannot renew', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('anon cannot renew', true); end $d$;
do $d$ begin perform public.viewer_link_pause('vr-new@example.com'); perform pg_temp.chk('anon cannot pause', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('anon cannot pause', true); end $d$;
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.eng'), gen_random_uuid()::text);
do $d$ begin perform public.viewer_link_renew('vr-new@example.com'); perform pg_temp.chk('member cannot renew', false, 'worked');
exception when others then perform pg_temp.chk('member cannot renew', sqlstate = '42501', sqlstate); end $d$;
do $d$ begin perform public.viewer_link_pause('vr-new@example.com'); perform pg_temp.chk('member cannot pause', false, 'worked');
exception when others then perform pg_temp.chk('member cannot pause', sqlstate = '42501', sqlstate); end $d$;
do $d$ begin perform public.viewer_link_resume('vr-new@example.com'); perform pg_temp.chk('member cannot resume', false, 'worked');
exception when others then perform pg_temp.chk('member cannot resume', sqlstate = '42501', sqlstate); end $d$;
do $d$ begin perform public.viewer_link_list(); perform pg_temp.chk('member cannot list', false, 'worked');
exception when others then perform pg_temp.chk('member cannot list', sqlstate = '42501', sqlstate); end $d$;
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
do $d$ begin perform public.viewer_link_renew('vr-new@example.com'); perform pg_temp.chk('the supervisor cannot renew his own link', false, 'worked');
exception when others then perform pg_temp.chk('the supervisor cannot renew his own link', sqlstate = '42501', sqlstate); end $d$;

-- ===== القائمة: شغال =====
select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('list: active, not due, name and uses shown',
  (select state = 'active' and active and not due_renew and full_name = 'vr new' and uses = 1 and max_uses = 10 and sessions = 1 from public.viewer_link_list() where email = 'vr-new@example.com'),
  (select row_to_json(x)::text from public.viewer_link_list() x where email = 'vr-new@example.com'));

-- ===== باقي يومين: محتاج تجديد بس لسه شغال =====
reset role; select set_config('request.jwt.claims', '', true);
update public.viewer_links set expires_at = now() + interval '2 days' where token_hash = pg_temp.sha(current_setting('vr.tok'));
set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('2 days left: state due and alert flag on', (select state = 'due' and due_renew and active from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('2 days left: session still works', (select count(*) from public.tasks) = current_setting('vr.seen')::int);

-- ===== خلص الشهر وما اتجدد: موقف لحدي التجديد =====
reset role; select set_config('request.jwt.claims', '', true);
update public.viewer_links set expires_at = now() - interval '1 hour' where token_hash = pg_temp.sha(current_setting('vr.tok'));
set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('not renewed: state expired, alert flag on', (select state = 'expired' and due_renew and not active from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('not renewed: session sees nothing', (select count(*) from public.tasks) = 0);
select pg_temp.chk('not renewed: status expired', public.viewer_link_status() = 'expired', public.viewer_link_status());
select pg_temp.chk('not renewed: not a member (voice closed)', not public.is_member());
reset role; set local role service_role; select pg_temp.as_service();
select set_config('vr.x', public.viewer_link_redeem(pg_temp.sha(current_setting('vr.tok')), '5.5.5.5', 'ua')::text, true);
select pg_temp.chk('not renewed: opening the link says expired (not paused)', current_setting('vr.x')::jsonb ->> 'error' = 'expired' and current_setting('vr.x')::jsonb ->> 'paused' = 'false', current_setting('vr.x'));
select pg_temp.chk('not renewed: not counted as a wrong try', not exists (select 1 from public.viewer_link_attempts where ip_hash = pg_temp.sha('5.5.5.5')));
do $d$ begin perform public.viewer_link_bind((current_setting('vr.r')::jsonb ->> 'link_id')::uuid, current_setting('vr.new')::uuid, gen_random_uuid());
  perform pg_temp.chk('not renewed: no new session can be bound', false, 'worked');
exception when others then perform pg_temp.chk('not renewed: no new session can be bound', sqlerrm = 'link_inactive', sqlerrm); end $d$;

-- ===== الأدمن يجدد: نفس الجلسة ترجع تشتغل =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select set_config('vr.rn', public.viewer_link_renew('vr-new@example.com')::text, true);
select pg_temp.chk('renew: 30 days from now, uses kept',
  (current_setting('vr.rn')::jsonb ->> 'expires_at')::timestamptz between now() + interval '29 days 23 hours' and now() + interval '30 days 1 minute'
  and (current_setting('vr.rn')::jsonb ->> 'uses')::int = 1, current_setting('vr.rn'));
select pg_temp.chk('renew: list active again with renewed_at', (select state = 'active' and not due_renew and renewed_at is not null from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('renew: same session sees the tasks again', (select count(*) from public.tasks) = current_setting('vr.seen')::int);
select pg_temp.chk('renew: status ok', public.viewer_link_status() = 'ok', public.viewer_link_status());
reset role; set local role service_role; select pg_temp.as_service();
select pg_temp.chk('renew: the same link opens again', (public.viewer_link_redeem(pg_temp.sha(current_setting('vr.tok')), '1.2.3.4', 'ua') ->> 'ok')::boolean);

-- ===== إيقاف وتشغيل =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('pause', public.viewer_link_pause('vr-new@example.com') = 1);
select pg_temp.chk('pause again does nothing', public.viewer_link_pause('vr-new@example.com') = 0);
select pg_temp.chk('paused: state paused, no renewal alert', (select state = 'paused' and not due_renew and not active and paused_at is not null and revoked_at is null from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('paused: session sees nothing', (select count(*) from public.tasks) = 0);
select pg_temp.chk('paused: status paused', public.viewer_link_status() = 'paused', public.viewer_link_status());
reset role; set local role service_role; select pg_temp.as_service();
select set_config('vr.x', public.viewer_link_redeem(pg_temp.sha(current_setting('vr.tok')), '1.2.3.4', 'ua')::text, true);
select pg_temp.chk('paused: opening the link says expired with paused true', current_setting('vr.x')::jsonb ->> 'error' = 'expired' and current_setting('vr.x')::jsonb ->> 'paused' = 'true', current_setting('vr.x'));
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('resume', (public.viewer_link_resume('vr-new@example.com') ->> 'ok')::boolean);
select pg_temp.chk('resumed: active', (select state = 'active' and paused_at is null from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('resumed: same session works', (select count(*) from public.tasks) = current_setting('vr.seen')::int);

-- ===== مفعل دائما: ما يخلص ولا يجي عليه تنبيه، والإيقاف يشتغل عليه، وإطفاؤه يوقفه على طول =====
reset role; select set_config('request.jwt.claims', '', true);
update public.viewer_links set expires_at = now() - interval '1 hour' where token_hash = pg_temp.sha(current_setting('vr.tok'));
set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('always on from the alert', (public.viewer_link_always('vr-new@example.com', true) ->> 'always_on')::boolean);
select pg_temp.chk('always on: state always, no alert, active even past the date',
  (select state = 'always' and always_on and active and not due_renew from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('always on: session works past the date', (select count(*) from public.tasks) = current_setting('vr.seen')::int and public.viewer_link_status() = 'ok', public.viewer_link_status());
reset role; set local role service_role; select pg_temp.as_service();
select set_config('vr.ra', public.viewer_link_redeem(pg_temp.sha(current_setting('vr.tok')), '1.2.3.4', 'ua')::text, true);
select pg_temp.chk('always on: link opens past the date', (current_setting('vr.ra')::jsonb ->> 'ok')::boolean, current_setting('vr.ra'));
select pg_temp.chk('always on: new session can be bound', (public.viewer_link_bind((current_setting('vr.r')::jsonb ->> 'link_id')::uuid, current_setting('vr.new')::uuid, gen_random_uuid()) ->> 'ok')::boolean);
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('pause works on always on', public.viewer_link_pause('vr-new@example.com') = 1);
select pg_temp.chk('always on paused: state paused, still always on, no alert', (select state = 'paused' and always_on and not due_renew from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('always on paused: session sees nothing', (select count(*) from public.tasks) = 0 and public.viewer_link_status() = 'paused', public.viewer_link_status());
select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('resume', (public.viewer_link_resume('vr-new@example.com') ->> 'ok')::boolean);
select pg_temp.chk('resume keeps always on', (select state = 'always' and always_on from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.chk('always off', not (public.viewer_link_always('vr-new@example.com', false) ->> 'always_on')::boolean);
select pg_temp.chk('always off: deactivated right away', (select state = 'paused' and not always_on and not active and not due_renew from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('always off: session sees nothing', (select count(*) from public.tasks) = 0 and public.viewer_link_status() = 'paused', public.viewer_link_status());
select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('after always off, renew', (public.viewer_link_renew('vr-new@example.com') ->> 'ok')::boolean);
select pg_temp.chk('after always off, renew gives a month again', (select state = 'active' and not always_on and expires_at > now() + interval '29 days' from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('after renew: same session works', (select count(*) from public.tasks) = current_setting('vr.seen')::int);
select pg_temp.as_user(current_setting('vr.eng'), gen_random_uuid()::text);
do $d$ begin perform public.viewer_link_always('vr-new@example.com', true); perform pg_temp.chk('member cannot set always on', false, 'worked');
exception when others then perform pg_temp.chk('member cannot set always on', sqlstate = '42501', sqlstate); end $d$;
reset role; set local role anon;
do $d$ begin perform public.viewer_link_always('vr-new@example.com', true); perform pg_temp.chk('anon cannot set always on', false, 'worked');
exception when insufficient_privilege then perform pg_temp.chk('anon cannot set always on', true); end $d$;
reset role; set local role authenticated;

-- ===== عدد مرات الدخول: التجديد ما يصفره، والجلسات الداخلة تكمل =====
reset role; select set_config('request.jwt.claims', '', true);
update public.viewer_links set uses = max_uses where token_hash = pg_temp.sha(current_setting('vr.tok'));
set local role authenticated; select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select pg_temp.chk('renew keeps the use count', (public.viewer_link_renew('vr-new@example.com') ->> 'uses')::int = 10);
reset role; set local role service_role; select pg_temp.as_service();
select pg_temp.chk('used up: no new sign in', public.viewer_link_redeem(pg_temp.sha(current_setting('vr.tok')), '1.2.3.4', 'ua') ->> 'error' = 'used_up');
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('used up: devices already in keep working', (select count(*) from public.tasks) = current_setting('vr.seen')::int);

-- ===== رابط جديد: القديم ملغي نهائيا حتى مع التجديد =====
select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
select set_config('vr.tok2', public.viewer_link_create('vr-new@example.com', 30, 10) ->> 'token', true);
select pg_temp.chk('new link renews only the new one', (public.viewer_link_renew('vr-new@example.com') ->> 'uses')::int = 0);
reset role; set local role service_role; select pg_temp.as_service();
select pg_temp.chk('old link stays revoked after renew', public.viewer_link_redeem(pg_temp.sha(current_setting('vr.tok')), '1.2.3.4', 'ua') ->> 'error' = 'revoked');
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vr.new'), current_setting('vr.s1'));
select pg_temp.chk('old session stays closed', (select count(*) from public.tasks) = 0 and public.viewer_link_status() = 'revoked', public.viewer_link_status());

-- ===== حالات غلط =====
select pg_temp.as_user(current_setting('vr.admin'), gen_random_uuid()::text, 'aal2');
do $d$ begin perform public.viewer_link_renew('nobody@example.com'); perform pg_temp.chk('renew refuses an unlisted email', false, 'worked');
exception when others then perform pg_temp.chk('renew refuses an unlisted email', sqlstate = '22023', sqlerrm); end $d$;
do $d$ begin perform public.viewer_link_renew('vr-new@example.com', 400); perform pg_temp.chk('renew refuses more than 90 days', false, 'worked');
exception when others then perform pg_temp.chk('renew refuses more than 90 days', sqlstate = '22023', sqlerrm); end $d$;
delete from public.viewer_emails where email = 'vr-new@example.com';
do $d$ begin perform public.viewer_link_renew('vr-new@example.com'); perform pg_temp.chk('removed supervisor cannot be renewed', false, 'worked');
exception when others then perform pg_temp.chk('removed supervisor cannot be renewed', sqlstate = '22023', sqlerrm); end $d$;
select pg_temp.chk('removed supervisor: link revoked', (select state = 'revoked' from public.viewer_link_list() where email = 'vr-new@example.com'));
select pg_temp.as_user(current_setting('vr.eng'), gen_random_uuid()::text);
select pg_temp.chk('engineer unaffected', (select count(*) from public.tasks) = 3 and public.viewer_link_status() = 'none');

do $t$ begin
  raise exception 'RESULT viewer_link_renew: % checks, % failed%', current_setting('vr.n'), current_setting('vr.f'), current_setting('vr.out');
end $t$;
