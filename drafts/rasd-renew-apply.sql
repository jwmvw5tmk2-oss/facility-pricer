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
