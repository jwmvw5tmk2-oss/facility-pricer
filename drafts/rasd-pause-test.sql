-- اختبار إيقاف البرنامج في معاملة ترجع كلها: يطبق app_pause.sql مرتين ويجربه بحسابات حقيقية، وفي الآخر يرمي خطأ فيه النتيجة.
-- ما يتغير أي شي في القاعدة. النتيجة المطلوبة: RESULT app_pause: N checks, 0 failed
-- ملف مبني، لا تعدله: عدل app_pause.sql أو app_pause_test_body.sql وشغل tools/sql/make_app_pause_test.py
begin;

-- قبل التطبيق: نصور السياسات ونصوص الدوال عشان نتأكد إن ما تغير شي غير اللي نبغاه
create temp table ap_pre_pol on commit drop as
  select tablename::text, policyname::text, permissive, cmd, qual, with_check from pg_policies where schemaname = 'public';
create temp table ap_pre_fn on commit drop as
  select p.oid::regprocedure::text as f, p.prosrc as src from pg_proc p
  where p.oid in (select to_regprocedure(x) from unnest(array['public.import_tasks(jsonb)', 'public.undo_import(uuid[])', 'public.my_pending_tasks()',
    'public.resolve_pending_task(uuid, text, date, date, text)', 'public.viewer_link_redeem(text, text, text)', 'public.viewer_link_bind(uuid, uuid, uuid)']) x);
create function pg_temp.unguard(s text) returns text language sql immutable as $c$
  select regexp_replace(s, E'\n  (perform|select) public\\.app_guard\\(\\); -- [^\n]*', '', 'g') $c$;

-- إيقاف البرنامج للفريق (طلب المالك 7 ديسمبر 2026): الأدمن يوقف رصد للكل في أي وقت ويرجعه في أي وقت.
-- يتشغل مرة وحدة في محرر SQL، وآمن لو اتشغل مرة ثانية (ولازم يتشغل مرة ثانية لو ملف ثاني رجع كتب أي دالة من الدوال المحمية تحت).
-- ما يغير أي بيانات موجودة.
--
-- الفكرة:
-- 1. صف واحد في app_state فيه الحالة (موقف ولا شغال) ورسالة اختيارية للفريق. كل عضو داخل يقراه عشان التطبيق يعرض شاشة الإيقاف،
--    والأدمن بس يغيره عن طريق app_pause و app_resume، وكل إيقاف وتشغيل ينكتب في app_state_log (مين ومتى).
-- 2. app_open(): صح لو البرنامج شغال أو المستخدم أدمن. تنحط سياسة مقيدة (restrictive) اسمها app_open على كل جدول فيه بيانات الفريق،
--    فلما يكون موقف ما أحد غير الأدمن يقرا أو يكتب أي شي، حتى لو التطبيق نفسه فيه خلل.
-- 3. الدوال اللي تتخطى RLS (security definer) وتلمس بيانات الفريق ترفض وهو موقف (app_guard في أول سطر منها).
-- 4. الأدمن يشتغل عادي وهو موقف، عشان يقدر يكمل شغله ويرجع البرنامج.
-- 5. التحديثات تفضل توصل وهو موقف: ui_bundles و ui_files و app_releases وملفات releases-private ما عليها إيقاف، عشان أي إصلاح يوصل للكل.
--    app_seen كمان مفتوح (كل واحد يكتب ويقرا صفه هو بس)، عشان الأدمن يشوف مين وصله التحديث.

-- ---------- الحالة ----------
create table if not exists public.app_state (
  id boolean primary key default true check (id),
  paused boolean not null default false,
  message text check (message is null or char_length(message) <= 300),
  paused_at timestamptz,
  paused_by uuid,
  resumed_at timestamptz,
  resumed_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.app_state(id) values (true) on conflict (id) do nothing;

-- سجل الإيقاف والتشغيل
create table if not exists public.app_state_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_user uuid,
  by_email text,
  action text not null check (action in ('pause', 'resume')),
  message text
);

alter table public.app_state enable row level security;
alter table public.app_state_log enable row level security;
-- Supabase يعطي anon و authenticated كل الصلاحيات على أي جدول جديد، فنشيلها ونرجع القراءة بس
revoke all on public.app_state, public.app_state_log from anon, authenticated;
grant select on public.app_state, public.app_state_log to authenticated;
do $$
declare s text := pg_get_serial_sequence('public.app_state_log', 'id');
begin
  if s is not null then execute format('revoke all on sequence %s from anon, authenticated', s); end if;
end $$;
drop policy if exists app_state_read on public.app_state;
create policy app_state_read on public.app_state for select to authenticated using (true);
drop policy if exists app_state_log_read on public.app_state_log;
create policy app_state_log_read on public.app_state_log for select to authenticated using (public.is_admin());

-- ---------- هل البيانات مفتوحة لهذا المستخدم ----------
-- صح لو البرنامج شغال، أو المستخدم أدمن (is_admin تطلب aal2 لو عنده تحقق بخطوتين). خفيفة: قراءة صف واحد بالمفتاح
create or replace function public.app_open() returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce((select s.paused from public.app_state s where s.id), false) or public.is_admin();
$$;

-- نفس الشرط للدوال: ترمي خطأ واضح لو البرنامج موقف والمستخدم مو أدمن
create or replace function public.app_guard() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.app_open() then
    raise exception 'البرنامج موقف مؤقتا من الأدمن' using errcode = '42501', hint = 'app_paused';
  end if;
end;
$$;

-- ---------- الأدمن: إيقاف ----------
-- الرسالة اختيارية (300 حرف بالكثير) وتطلع للفريق في شاشة الإيقاف. لو هو موقف من قبل تتغير الرسالة بس ويبقى وقت الإيقاف الأول
create or replace function public.app_pause(p_message text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m text := nullif(btrim(coalesce(p_message, '')), ''); s public.app_state; em text;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if m is not null and char_length(m) > 300 then raise exception 'الرسالة طويلة، خليها أقل من 300 حرف' using errcode = '22023'; end if;
  select lower(u.email) into em from auth.users u where u.id = auth.uid();
  insert into public.app_state(id) values (true) on conflict (id) do nothing;
  update public.app_state set message = m, paused_at = case when paused then paused_at else now() end,
         paused_by = case when paused then paused_by else auth.uid() end, paused = true, updated_at = now()
  where id returning * into s;
  insert into public.app_state_log(by_user, by_email, action, message) values (auth.uid(), em, 'pause', m);
  return jsonb_build_object('paused', s.paused, 'message', s.message, 'paused_at', s.paused_at);
end;
$$;

-- ---------- الأدمن: تشغيل ----------
create or replace function public.app_resume() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.app_state; em text;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  select lower(u.email) into em from auth.users u where u.id = auth.uid();
  insert into public.app_state(id) values (true) on conflict (id) do nothing;
  update public.app_state set paused = false, message = null, resumed_at = now(), resumed_by = auth.uid(), updated_at = now()
  where id returning * into s;
  insert into public.app_state_log(by_user, by_email, action) values (auth.uid(), em, 'resume');
  return jsonb_build_object('paused', s.paused, 'resumed_at', s.resumed_at);
end;
$$;

-- ---------- الصلاحيات ----------
revoke execute on function public.app_open(), public.app_guard(), public.app_pause(text), public.app_resume() from public, anon, authenticated;
-- app_open تتنادى من السياسات بصلاحية المستخدم نفسه، ومن خدمة الصوت
grant execute on function public.app_open(), public.app_pause(text), public.app_resume() to authenticated;
grant execute on function public.app_open() to service_role;

-- ---------- السياسة المقيدة على جداول الفريق ----------
-- سياسة مقيدة: تنضاف فوق السياسات الموجودة (ومنها link_session_ok و mfa_required) وما تفتح شي جديد ولا تغيرها.
-- في profiles الدالة تتنادى مباشرة بدون (select ...): سياسة profiles_update_self فيها استعلام على profiles نفسها،
-- وأي استعلام فرعي في سياسات profiles يخلي Postgres يرفض بـ infinite recursion (نفس اللي في viewer_link.sql)
do $$
declare t text; e text;
begin
  foreach t in array array['tasks', 'task_logs', 'profiles', 'units', 'task_types', 'report_signs',
                           'invites', 'viewer_emails', 'manager_emails'] loop
    if to_regclass('public.' || t) is not null then
      e := case when t = 'profiles' then 'public.app_open()' else '(select public.app_open())' end;
      execute format('drop policy if exists app_open on public.%I', t);
      execute format('create policy app_open on public.%I as restrictive for all to authenticated using (%s) with check (%s)', t, e, e);
    end if;
  end loop;
end $$;

-- ---------- الدوال اللي تتخطى RLS ترفض وهو موقف ----------
-- نضيف سطر app_guard في أول الدالة الموجودة في القاعدة نفسها (مو نسخة من الملفات)، عشان ما نمسح أي تعديل صار عليها.
-- plpgsql: بعد أول begin. sql: جملة قبل الجملة الأخيرة. الدالة اللي فيها السطر من قبل ما تتغير.
-- import_tasks و undo_import: رفع ملف المنجزات والتراجع. my_pending_tasks و resolve_pending_task: بيانات تحتاج استكمال.
-- viewer_link_redeem و viewer_link_bind: خدمة رابط المشرف (تشتغل بدون مستخدم، والمشرف عمره ما يكون أدمن، فترفض وهو موقف).
do $do$
declare f regprocedure; src text; lang text; nsrc text; def text;
begin
  foreach f in array array[
    to_regprocedure('public.import_tasks(jsonb)'), to_regprocedure('public.undo_import(uuid[])'),
    to_regprocedure('public.my_pending_tasks()'), to_regprocedure('public.resolve_pending_task(uuid, text, date, date, text)'),
    to_regprocedure('public.viewer_link_redeem(text, text, text)'), to_regprocedure('public.viewer_link_bind(uuid, uuid, uuid)')] loop
    continue when f is null;
    select p.prosrc, l.lanname into src, lang from pg_proc p join pg_language l on l.oid = p.prolang where p.oid = f;
    continue when src like '%public.app_guard()%';
    if lang = 'plpgsql' then
      nsrc := regexp_replace(src, '\mbegin\M', E'begin\n  perform public.app_guard(); -- البرنامج موقف: ترفض لغير الأدمن (app_pause.sql)', 'i');
    elsif lang = 'sql' then
      nsrc := E'\n  select public.app_guard(); -- البرنامج موقف: ترفض لغير الأدمن (app_pause.sql)' || src;
    else
      raise notice 'app_pause: % is %, left as is', f, lang; continue;
    end if;
    if nsrc = src then raise notice 'app_pause: no begin in %, left as is', f; continue; end if;
    def := pg_get_functiondef(f);
    if position(src in def) = 0 then raise notice 'app_pause: body of % not found, left as is', f; continue; end if;
    execute overlay(def placing nsrc from position(src in def) for char_length(src));
  end loop;
end $do$;

-- تحقق
select 'app_state rows (expect 1): ' || count(*)::text from public.app_state
union all select 'paused now: ' || coalesce((select paused::text from public.app_state where id), '?')
union all select 'app_open policies: ' || count(*)::text || ' on ' || coalesce(string_agg(tablename, ', ' order by tablename), '') from pg_policies where schemaname = 'public' and policyname = 'app_open'
union all select 'profiles policy without subquery: ' || coalesce((select (qual !~* 'select')::text from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'app_open'), '?')
union all select 'link_session_ok policies (unchanged): ' || count(*)::text from pg_policies where schemaname = 'public' and policyname = 'link_session_ok'
union all select 'guarded functions: ' || coalesce(string_agg(p.proname, ', ' order by p.proname), 'none') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosrc like '%public.app_guard()%'
union all select 'definer functions open to members without the guard (check by hand): ' || coalesce(string_agg(p.proname, ', ' order by p.proname), 'none')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')
    and p.prosrc not like '%app_guard()%' and p.prosrc not like '%app_open()%'
    and p.proname not in ('app_open', 'app_pause', 'app_resume', 'is_admin', 'is_manager', 'is_member', 'is_viewer', 'mfa_ok', 'link_session_ok',
                          'can_import_all', 'can_report_all', 'can_edit_all', 'viewer_link_status', 'viewer_link_create', 'viewer_link_list', 'viewer_link_revoke',
                          'viewer_link_renew', 'viewer_link_pause', 'viewer_link_resume', 'viewer_link_always')
union all select 'anon grants on app_state tables (expect 0): ' || count(*)::text from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name like 'app_state%';

-- مرة ثانية: لازم ما يتغير شي
-- إيقاف البرنامج للفريق (طلب المالك 7 ديسمبر 2026): الأدمن يوقف رصد للكل في أي وقت ويرجعه في أي وقت.
-- يتشغل مرة وحدة في محرر SQL، وآمن لو اتشغل مرة ثانية (ولازم يتشغل مرة ثانية لو ملف ثاني رجع كتب أي دالة من الدوال المحمية تحت).
-- ما يغير أي بيانات موجودة.
--
-- الفكرة:
-- 1. صف واحد في app_state فيه الحالة (موقف ولا شغال) ورسالة اختيارية للفريق. كل عضو داخل يقراه عشان التطبيق يعرض شاشة الإيقاف،
--    والأدمن بس يغيره عن طريق app_pause و app_resume، وكل إيقاف وتشغيل ينكتب في app_state_log (مين ومتى).
-- 2. app_open(): صح لو البرنامج شغال أو المستخدم أدمن. تنحط سياسة مقيدة (restrictive) اسمها app_open على كل جدول فيه بيانات الفريق،
--    فلما يكون موقف ما أحد غير الأدمن يقرا أو يكتب أي شي، حتى لو التطبيق نفسه فيه خلل.
-- 3. الدوال اللي تتخطى RLS (security definer) وتلمس بيانات الفريق ترفض وهو موقف (app_guard في أول سطر منها).
-- 4. الأدمن يشتغل عادي وهو موقف، عشان يقدر يكمل شغله ويرجع البرنامج.
-- 5. التحديثات تفضل توصل وهو موقف: ui_bundles و ui_files و app_releases وملفات releases-private ما عليها إيقاف، عشان أي إصلاح يوصل للكل.
--    app_seen كمان مفتوح (كل واحد يكتب ويقرا صفه هو بس)، عشان الأدمن يشوف مين وصله التحديث.

-- ---------- الحالة ----------
create table if not exists public.app_state (
  id boolean primary key default true check (id),
  paused boolean not null default false,
  message text check (message is null or char_length(message) <= 300),
  paused_at timestamptz,
  paused_by uuid,
  resumed_at timestamptz,
  resumed_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.app_state(id) values (true) on conflict (id) do nothing;

-- سجل الإيقاف والتشغيل
create table if not exists public.app_state_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_user uuid,
  by_email text,
  action text not null check (action in ('pause', 'resume')),
  message text
);

alter table public.app_state enable row level security;
alter table public.app_state_log enable row level security;
-- Supabase يعطي anon و authenticated كل الصلاحيات على أي جدول جديد، فنشيلها ونرجع القراءة بس
revoke all on public.app_state, public.app_state_log from anon, authenticated;
grant select on public.app_state, public.app_state_log to authenticated;
do $$
declare s text := pg_get_serial_sequence('public.app_state_log', 'id');
begin
  if s is not null then execute format('revoke all on sequence %s from anon, authenticated', s); end if;
end $$;
drop policy if exists app_state_read on public.app_state;
create policy app_state_read on public.app_state for select to authenticated using (true);
drop policy if exists app_state_log_read on public.app_state_log;
create policy app_state_log_read on public.app_state_log for select to authenticated using (public.is_admin());

-- ---------- هل البيانات مفتوحة لهذا المستخدم ----------
-- صح لو البرنامج شغال، أو المستخدم أدمن (is_admin تطلب aal2 لو عنده تحقق بخطوتين). خفيفة: قراءة صف واحد بالمفتاح
create or replace function public.app_open() returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce((select s.paused from public.app_state s where s.id), false) or public.is_admin();
$$;

-- نفس الشرط للدوال: ترمي خطأ واضح لو البرنامج موقف والمستخدم مو أدمن
create or replace function public.app_guard() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.app_open() then
    raise exception 'البرنامج موقف مؤقتا من الأدمن' using errcode = '42501', hint = 'app_paused';
  end if;
end;
$$;

-- ---------- الأدمن: إيقاف ----------
-- الرسالة اختيارية (300 حرف بالكثير) وتطلع للفريق في شاشة الإيقاف. لو هو موقف من قبل تتغير الرسالة بس ويبقى وقت الإيقاف الأول
create or replace function public.app_pause(p_message text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m text := nullif(btrim(coalesce(p_message, '')), ''); s public.app_state; em text;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if m is not null and char_length(m) > 300 then raise exception 'الرسالة طويلة، خليها أقل من 300 حرف' using errcode = '22023'; end if;
  select lower(u.email) into em from auth.users u where u.id = auth.uid();
  insert into public.app_state(id) values (true) on conflict (id) do nothing;
  update public.app_state set message = m, paused_at = case when paused then paused_at else now() end,
         paused_by = case when paused then paused_by else auth.uid() end, paused = true, updated_at = now()
  where id returning * into s;
  insert into public.app_state_log(by_user, by_email, action, message) values (auth.uid(), em, 'pause', m);
  return jsonb_build_object('paused', s.paused, 'message', s.message, 'paused_at', s.paused_at);
end;
$$;

-- ---------- الأدمن: تشغيل ----------
create or replace function public.app_resume() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.app_state; em text;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  select lower(u.email) into em from auth.users u where u.id = auth.uid();
  insert into public.app_state(id) values (true) on conflict (id) do nothing;
  update public.app_state set paused = false, message = null, resumed_at = now(), resumed_by = auth.uid(), updated_at = now()
  where id returning * into s;
  insert into public.app_state_log(by_user, by_email, action) values (auth.uid(), em, 'resume');
  return jsonb_build_object('paused', s.paused, 'resumed_at', s.resumed_at);
end;
$$;

-- ---------- الصلاحيات ----------
revoke execute on function public.app_open(), public.app_guard(), public.app_pause(text), public.app_resume() from public, anon, authenticated;
-- app_open تتنادى من السياسات بصلاحية المستخدم نفسه، ومن خدمة الصوت
grant execute on function public.app_open(), public.app_pause(text), public.app_resume() to authenticated;
grant execute on function public.app_open() to service_role;

-- ---------- السياسة المقيدة على جداول الفريق ----------
-- سياسة مقيدة: تنضاف فوق السياسات الموجودة (ومنها link_session_ok و mfa_required) وما تفتح شي جديد ولا تغيرها.
-- في profiles الدالة تتنادى مباشرة بدون (select ...): سياسة profiles_update_self فيها استعلام على profiles نفسها،
-- وأي استعلام فرعي في سياسات profiles يخلي Postgres يرفض بـ infinite recursion (نفس اللي في viewer_link.sql)
do $$
declare t text; e text;
begin
  foreach t in array array['tasks', 'task_logs', 'profiles', 'units', 'task_types', 'report_signs',
                           'invites', 'viewer_emails', 'manager_emails'] loop
    if to_regclass('public.' || t) is not null then
      e := case when t = 'profiles' then 'public.app_open()' else '(select public.app_open())' end;
      execute format('drop policy if exists app_open on public.%I', t);
      execute format('create policy app_open on public.%I as restrictive for all to authenticated using (%s) with check (%s)', t, e, e);
    end if;
  end loop;
end $$;

-- ---------- الدوال اللي تتخطى RLS ترفض وهو موقف ----------
-- نضيف سطر app_guard في أول الدالة الموجودة في القاعدة نفسها (مو نسخة من الملفات)، عشان ما نمسح أي تعديل صار عليها.
-- plpgsql: بعد أول begin. sql: جملة قبل الجملة الأخيرة. الدالة اللي فيها السطر من قبل ما تتغير.
-- import_tasks و undo_import: رفع ملف المنجزات والتراجع. my_pending_tasks و resolve_pending_task: بيانات تحتاج استكمال.
-- viewer_link_redeem و viewer_link_bind: خدمة رابط المشرف (تشتغل بدون مستخدم، والمشرف عمره ما يكون أدمن، فترفض وهو موقف).
do $do$
declare f regprocedure; src text; lang text; nsrc text; def text;
begin
  foreach f in array array[
    to_regprocedure('public.import_tasks(jsonb)'), to_regprocedure('public.undo_import(uuid[])'),
    to_regprocedure('public.my_pending_tasks()'), to_regprocedure('public.resolve_pending_task(uuid, text, date, date, text)'),
    to_regprocedure('public.viewer_link_redeem(text, text, text)'), to_regprocedure('public.viewer_link_bind(uuid, uuid, uuid)')] loop
    continue when f is null;
    select p.prosrc, l.lanname into src, lang from pg_proc p join pg_language l on l.oid = p.prolang where p.oid = f;
    continue when src like '%public.app_guard()%';
    if lang = 'plpgsql' then
      nsrc := regexp_replace(src, '\mbegin\M', E'begin\n  perform public.app_guard(); -- البرنامج موقف: ترفض لغير الأدمن (app_pause.sql)', 'i');
    elsif lang = 'sql' then
      nsrc := E'\n  select public.app_guard(); -- البرنامج موقف: ترفض لغير الأدمن (app_pause.sql)' || src;
    else
      raise notice 'app_pause: % is %, left as is', f, lang; continue;
    end if;
    if nsrc = src then raise notice 'app_pause: no begin in %, left as is', f; continue; end if;
    def := pg_get_functiondef(f);
    if position(src in def) = 0 then raise notice 'app_pause: body of % not found, left as is', f; continue; end if;
    execute overlay(def placing nsrc from position(src in def) for char_length(src));
  end loop;
end $do$;

-- تحقق
select 'app_state rows (expect 1): ' || count(*)::text from public.app_state
union all select 'paused now: ' || coalesce((select paused::text from public.app_state where id), '?')
union all select 'app_open policies: ' || count(*)::text || ' on ' || coalesce(string_agg(tablename, ', ' order by tablename), '') from pg_policies where schemaname = 'public' and policyname = 'app_open'
union all select 'profiles policy without subquery: ' || coalesce((select (qual !~* 'select')::text from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'app_open'), '?')
union all select 'link_session_ok policies (unchanged): ' || count(*)::text from pg_policies where schemaname = 'public' and policyname = 'link_session_ok'
union all select 'guarded functions: ' || coalesce(string_agg(p.proname, ', ' order by p.proname), 'none') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosrc like '%public.app_guard()%'
union all select 'definer functions open to members without the guard (check by hand): ' || coalesce(string_agg(p.proname, ', ' order by p.proname), 'none')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')
    and p.prosrc not like '%app_guard()%' and p.prosrc not like '%app_open()%'
    and p.proname not in ('app_open', 'app_pause', 'app_resume', 'is_admin', 'is_manager', 'is_member', 'is_viewer', 'mfa_ok', 'link_session_ok',
                          'can_import_all', 'can_report_all', 'can_edit_all', 'viewer_link_status', 'viewer_link_create', 'viewer_link_list', 'viewer_link_revoke',
                          'viewer_link_renew', 'viewer_link_pause', 'viewer_link_resume', 'viewer_link_always')
union all select 'anon grants on app_state tables (expect 0): ' || count(*)::text from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name like 'app_state%';

-- ---------- اختبار إيقاف البرنامج (كله يرجع في الآخر، ما يتغير شي) ----------
-- بحسابات حقيقية من القاعدة: الأدمن، موظف (اللي عنده أكثر مهام)، ومشرف بكلمة مرور. المهام اللي تنضاف هنا ترجع مع المعاملة.
reset role; select set_config('request.jwt.claims', '', true);
select set_config('ap.out', '', true), set_config('ap.n', '0', true), set_config('ap.f', '0', true);
create function pg_temp.chk(name text, cond boolean, info text default '') returns void language plpgsql as $c$
begin
  perform set_config('ap.n', (current_setting('ap.n')::int + 1)::text, true);
  if coalesce(cond, false) then return; end if;
  perform set_config('ap.f', (current_setting('ap.f')::int + 1)::text, true);
  perform set_config('ap.out', current_setting('ap.out') || ' | FAIL ' || name || ': ' || coalesce(info, ''), true);
end $c$;
create function pg_temp.as_user(uid text, aal text default 'aal2') returns void language sql as $c$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'session_id', gen_random_uuid(), 'aal', aal)::text, true);
$c$;
-- ينفذ جملة ويرجع ok، أو رمز الخطأ | التلميح | الرسالة
create function pg_temp.try(q text) returns text language plpgsql as $c$
declare st text; h text; m text;
begin
  execute q; return 'ok';
exception when others then
  get stacked diagnostics st = returned_sqlstate, h = pg_exception_hint, m = message_text;
  return st || '|' || coalesce(h, '') || '|' || m;
end $c$;
-- عدد الصفوف اللي يشوفها المستخدم الحالي، أو اللي اتغيرت بجملة تعديل
create function pg_temp.cnt(q text) returns int language plpgsql as $c$
declare n int; begin execute 'select count(*) from (' || q || ') x' into n; return n; end $c$;
create function pg_temp.rows(q text) returns int language plpgsql as $c$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $c$;
create function pg_temp.paused_err(r text) returns boolean language sql as $c$ select r like '42501|app_paused|%' $c$;

-- ===== الحسابات =====
select set_config('ap.admin', coalesce((select u.id::text from auth.users u join public.admin_emails a on lower(a.email) = lower(u.email)
  order by u.created_at limit 1), ''), true);
select set_config('ap.eng', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'engineer' and not p.placeholder and not exists (select 1 from public.admin_emails a where lower(a.email) = lower(p.email))
  order by (select count(*) from public.tasks t where t.user_id = p.id and not t.needs_date) desc, p.created_at limit 1), ''), true);
do $d$ begin
  -- المشرف: بكلمة مرور (مو حساب رابط، لأن جلسة الرابط تحتاج رابط شغال)
  if to_regclass('public.viewer_link_accounts') is not null then
    execute $q$select set_config('ap.viewer', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id
      where p.role = 'viewer' and not p.placeholder and lower(p.email) not in (select email from public.viewer_link_accounts)
      order by p.created_at limit 1), ''), true)$q$;
  else
    perform set_config('ap.viewer', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id
      where p.role = 'viewer' and not p.placeholder order by p.created_at limit 1), ''), true);
  end if;
end $d$;
select pg_temp.chk('setup: found admin, engineer and supervisor',
  current_setting('ap.admin') <> '' and current_setting('ap.eng') <> '' and current_setting('ap.viewer') <> '',
  'admin=' || current_setting('ap.admin') || ' eng=' || current_setting('ap.eng') || ' viewer=' || current_setting('ap.viewer'));
select set_config('ap.type', coalesce((select name from public.task_types order by id limit 1), 'x'), true);
select set_config('ap.unit', coalesce((select name from public.units order by sort limit 1), 'x'), true);
select set_config('ap.mfa', (exists (select 1 from auth.mfa_factors f where f.user_id::text = current_setting('ap.admin') and f.status = 'verified'))::text, true);
-- جملة إضافة مهمة للموظف (عمود نوع العمل والحجم لو موجودين)
select set_config('ap.ins', format('insert into public.tasks(user_id, unit, project, type_name, description, received_date%s%s) values (%L, %L, %L, %L, %L, current_date%s%s)',
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'level') then ', level' else '' end,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'work_kind') then ', work_kind' else '' end,
  current_setting('ap.eng'), current_setting('ap.unit'), 'ap test %s', current_setting('ap.type'), 'ap test',
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'level') then ', 3' else '' end,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'work_kind') then ', ''إعداد''' else '' end), true);
-- نبدأ والبرنامج شغال
update public.app_state set paused = false, message = null where id;

-- ===== شكل الجداول والسياسات =====
select pg_temp.chk('app_state has one row', (select count(*) from public.app_state) = 1);
select pg_temp.chk('app_state rejects a second row', pg_temp.try('insert into public.app_state(id) values (false)') like '23514|%', pg_temp.try('insert into public.app_state(id) values (false)'));
select pg_temp.chk('app_open policy on every team table that exists',
  (select count(*) from pg_policies where schemaname = 'public' and policyname = 'app_open' and permissive = 'RESTRICTIVE' and roles = '{authenticated}' and cmd = 'ALL')
  = (select count(*) from unnest(array['tasks', 'task_logs', 'profiles', 'units', 'task_types', 'report_signs', 'invites', 'viewer_emails', 'manager_emails']) t where to_regclass('public.' || t) is not null),
  (select string_agg(tablename, ',') from pg_policies where schemaname = 'public' and policyname = 'app_open'));
select pg_temp.chk('profiles policy calls app_open directly (no subquery)',
  (select qual !~* 'select' and qual ~ 'app_open' and with_check !~* 'select' from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'app_open'));
select pg_temp.chk('tasks policy uses the cheap subquery form',
  (select qual ~* 'select' and qual ~ 'app_open' from pg_policies where schemaname = 'public' and tablename = 'tasks' and policyname = 'app_open'));
select pg_temp.chk('no pause policy on update tables (ui_bundles, ui_files, app_releases, app_seen)',
  not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'app_open' and tablename in ('ui_bundles', 'ui_files', 'app_releases', 'app_seen', 'app_state')));
select pg_temp.chk('every other policy unchanged (link_session_ok, mfa_required and the rest)',
  not exists (
    (select tablename, policyname, permissive, cmd, qual, with_check from ap_pre_pol where policyname <> 'app_open'
      and not (tablename like 'app_state%'))
    except
    (select tablename, policyname, permissive, cmd, qual, with_check from pg_policies where schemaname = 'public'))
  and (select count(*) from pg_policies where schemaname = 'public' and policyname not in ('app_open', 'app_state_read', 'app_state_log_read'))
    = (select count(*) from ap_pre_pol where policyname not in ('app_open', 'app_state_read', 'app_state_log_read')));
select pg_temp.chk('guard added once to each RPC (safe to run twice)',
  not exists (select 1 from pg_proc p where p.oid in (select to_regprocedure(f) from unnest(array['public.import_tasks(jsonb)', 'public.undo_import(uuid[])',
      'public.my_pending_tasks()', 'public.resolve_pending_task(uuid, text, date, date, text)', 'public.viewer_link_redeem(text, text, text)',
      'public.viewer_link_bind(uuid, uuid, uuid)']) f)
    and (char_length(p.prosrc) - char_length(replace(p.prosrc, 'public.app_guard()', ''))) / char_length('public.app_guard()') <> 1),
  (select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosrc like '%app_guard%'));
select pg_temp.chk('RPC bodies unchanged apart from the guard line',
  not exists (select 1 from ap_pre_fn o join pg_proc p on p.oid = to_regprocedure(o.f)
    where pg_temp.unguard(p.prosrc) <> pg_temp.unguard(o.src)),
  (select string_agg(o.f, ',') from ap_pre_fn o join pg_proc p on p.oid = to_regprocedure(o.f) where pg_temp.unguard(p.prosrc) <> pg_temp.unguard(o.src)));
select pg_temp.chk('members cannot write app_state or the log directly',
  not has_table_privilege('authenticated', 'public.app_state', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.app_state_log', 'insert,update,delete'));

-- ===== anon ما يوصل لشي =====
set local role anon;
select pg_temp.chk('anon cannot read app_state', pg_temp.try('select 1 from public.app_state') like '42501|%');
select pg_temp.chk('anon cannot call app_open', pg_temp.try('select public.app_open()') like '42501|%');
select pg_temp.chk('anon cannot pause', pg_temp.try('select public.app_pause(null)') like '42501|%');
reset role;

-- ===== مراجع والبرنامج شغال =====
set local role authenticated; select pg_temp.as_user(current_setting('ap.eng'));
select set_config('ap.eng_tasks', pg_temp.cnt('select 1 from public.tasks')::text, true);
select set_config('ap.eng_rel', pg_temp.cnt('select 1 from public.app_releases')::text, true);
select set_config('ap.eng_uib', pg_temp.cnt('select 1 from public.ui_bundles')::text, true);
select pg_temp.chk('engineer: app_open true while running', public.app_open());
select pg_temp.chk('engineer sees own tasks while running', current_setting('ap.eng_tasks')::int > 0, current_setting('ap.eng_tasks'));
select pg_temp.chk('engineer sees profiles, units and types while running',
  pg_temp.cnt('select 1 from public.profiles') > 0 and pg_temp.cnt('select 1 from public.units') > 0 and pg_temp.cnt('select 1 from public.task_types') > 0);
select pg_temp.chk('engineer reads app_state (running)', (select not paused from public.app_state where id));
select pg_temp.chk('engineer cannot read the pause log', pg_temp.cnt('select 1 from public.app_state_log') = 0);
select set_config('ap.r', pg_temp.try(format(current_setting('ap.ins'), 'running') || ' returning id'), true);
select pg_temp.chk('engineer adds a task while running', current_setting('ap.r') = 'ok', current_setting('ap.r'));
select set_config('ap.task', (select id::text from public.tasks where project = 'ap test running' limit 1), true);
select pg_temp.chk('engineer adds a work log while running',
  pg_temp.try(format('insert into public.task_logs(task_id, user_id, note) values (%L, %L, %L)', current_setting('ap.task'), current_setting('ap.eng'), 'ap')) = 'ok');
select pg_temp.chk('engineer pending tasks RPC works while running', pg_temp.try('select * from public.my_pending_tasks()') = 'ok', pg_temp.try('select * from public.my_pending_tasks()'));
select pg_temp.chk('engineer cannot pause', pg_temp.try('select public.app_pause(''x'')') like '42501|%');
select pg_temp.chk('engineer cannot resume', pg_temp.try('select public.app_resume()') like '42501|%');
select pg_temp.chk('engineer cannot update app_state', pg_temp.try('update public.app_state set paused = true') like '42501|%');
select pg_temp.chk('app_state still running after those tries', (select not paused from public.app_state where id));
reset role; set local role authenticated; select pg_temp.as_user(current_setting('ap.viewer'));
select set_config('ap.viewer_tasks', pg_temp.cnt('select 1 from public.tasks')::text, true);
select pg_temp.chk('supervisor sees team tasks while running', current_setting('ap.viewer_tasks')::int > 0, current_setting('ap.viewer_tasks'));
reset role; set local role authenticated; select pg_temp.as_user(current_setting('ap.admin'));
select set_config('ap.admin_tasks', pg_temp.cnt('select 1 from public.tasks')::text, true);
select set_config('ap.admin_prof', pg_temp.cnt('select 1 from public.profiles')::text, true);
select pg_temp.chk('admin sees tasks while running', current_setting('ap.admin_tasks')::int > 0);

-- ===== الأدمن يوقف =====
select pg_temp.chk('admin: message over 300 letters refused', pg_temp.try(format('select public.app_pause(%L)', repeat('ا', 301))) like '22023|%');
select pg_temp.chk('admin pauses', (public.app_pause('  صيانة لحد الساعة 2  ') ->> 'paused') = 'true');
select pg_temp.chk('state paused with trimmed message and who', (select paused and message = 'صيانة لحد الساعة 2' and paused_by::text = current_setting('ap.admin') and paused_at is not null from public.app_state where id));
select set_config('ap.pat', (select paused_at::text from public.app_state where id), true);
select pg_temp.chk('pause again changes the message only', (public.app_pause('رسالة ثانية') ->> 'message') = 'رسالة ثانية'
  and (select paused_at::text from public.app_state where id) = current_setting('ap.pat'));
select pg_temp.chk('admin reads the log (2 pauses)', pg_temp.cnt('select 1 from public.app_state_log where action = ''pause'' and by_user::text = current_setting(''ap.admin'')') >= 2);
select pg_temp.chk('admin: app_open true while paused', public.app_open());
select pg_temp.chk('admin sees the same tasks while paused', pg_temp.cnt('select 1 from public.tasks') = current_setting('ap.admin_tasks')::int);
select pg_temp.chk('admin sees profiles while paused', pg_temp.cnt('select 1 from public.profiles') = current_setting('ap.admin_prof')::int);
select set_config('ap.r', pg_temp.try(format(current_setting('ap.ins'), 'by admin')), true);
select pg_temp.chk('admin adds a task for the engineer while paused', current_setting('ap.r') = 'ok', current_setting('ap.r'));
select pg_temp.chk('admin updates the engineer task while paused',
  pg_temp.rows(format('update public.tasks set notes = %L where id = %L', 'ap admin', current_setting('ap.task'))) = 1);
select pg_temp.chk('admin pending tasks RPC works while paused', pg_temp.try('select * from public.my_pending_tasks()') = 'ok');
select pg_temp.chk('admin import RPC works while paused', pg_temp.try('select * from public.import_tasks(''[]''::jsonb)') = 'ok', pg_temp.try('select * from public.import_tasks(''[]''::jsonb)'));
-- لو عند الأدمن تحقق بخطوتين: بدون aal2 ما هو أدمن، فما يوقف ولا يشغل وما يشوف شي
select pg_temp.as_user(current_setting('ap.admin'), 'aal1');
select pg_temp.chk('admin without the second step is not admin (only if he has two-step)',
  not current_setting('ap.mfa')::boolean or (not public.app_open() and pg_temp.try('select public.app_resume()') like '42501|%'), 'mfa=' || current_setting('ap.mfa'));
select pg_temp.as_user(current_setting('ap.admin'));

-- ===== الموظف وهو موقف =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('ap.eng'));
select pg_temp.chk('engineer: app_open false while paused', not public.app_open());
select pg_temp.chk('engineer reads paused state and message', (select paused and message = 'رسالة ثانية' from public.app_state where id));
select pg_temp.chk('engineer sees 0 tasks while paused', pg_temp.cnt('select 1 from public.tasks') = 0, pg_temp.cnt('select 1 from public.tasks')::text);
select pg_temp.chk('engineer sees 0 work logs while paused', pg_temp.cnt('select 1 from public.task_logs') = 0);
select pg_temp.chk('engineer sees 0 profiles (own too) while paused', pg_temp.cnt('select 1 from public.profiles') = 0);
select pg_temp.chk('engineer sees 0 units and types while paused', pg_temp.cnt('select 1 from public.units') = 0 and pg_temp.cnt('select 1 from public.task_types') = 0);
select pg_temp.chk('engineer sees 0 manager emails while paused', to_regclass('public.manager_emails') is null or pg_temp.cnt('select 1 from public.manager_emails') = 0);
select set_config('ap.r', pg_temp.try(format(current_setting('ap.ins'), 'paused')), true);
select pg_temp.chk('engineer cannot add a task while paused', current_setting('ap.r') like '42501|%', current_setting('ap.r'));
select pg_temp.chk('engineer cannot change own task while paused', pg_temp.rows(format('update public.tasks set notes = %L where id = %L', 'x', current_setting('ap.task'))) = 0);
select pg_temp.chk('engineer cannot delete own task while paused', pg_temp.rows(format('delete from public.tasks where id = %L', current_setting('ap.task'))) = 0);
select pg_temp.chk('engineer cannot add a work log while paused',
  pg_temp.try(format('insert into public.task_logs(task_id, user_id, note) values (%L, %L, %L)', current_setting('ap.task'), current_setting('ap.eng'), 'ap')) like '42501|%');
select pg_temp.chk('engineer cannot rename own profile while paused', pg_temp.rows(format('update public.profiles set full_name = full_name || %L where id = %L', 'x', current_setting('ap.eng'))) = 0);
select pg_temp.chk('my_pending_tasks refuses while paused', pg_temp.paused_err(pg_temp.try('select * from public.my_pending_tasks()')), pg_temp.try('select * from public.my_pending_tasks()'));
select pg_temp.chk('resolve_pending_task refuses while paused',
  pg_temp.paused_err(pg_temp.try(format('select public.resolve_pending_task(%L, %L, current_date)', current_setting('ap.task'), 'ongoing'))));
select pg_temp.chk('import_tasks refuses while paused', pg_temp.paused_err(pg_temp.try('select * from public.import_tasks(''[]''::jsonb)')));
select pg_temp.chk('undo_import refuses while paused', pg_temp.paused_err(pg_temp.try('select public.undo_import(array[]::uuid[])')));
select pg_temp.chk('engineer still cannot resume', pg_temp.try('select public.app_resume()') like '42501|%');
-- التحديثات تفضل توصل
select pg_temp.chk('engineer still reads releases while paused (updates reach him)', pg_temp.cnt('select 1 from public.app_releases') = current_setting('ap.eng_rel')::int);
select pg_temp.chk('engineer still reads UI bundles while paused', pg_temp.cnt('select 1 from public.ui_bundles') = current_setting('ap.eng_uib')::int);
select pg_temp.chk('engineer still records his version while paused',
  pg_temp.try(format('insert into public.app_seen(user_id, platform, ui_version) values (%L, %L, %L) on conflict (user_id, platform) do update set ui_version = excluded.ui_version, seen_at = now()', current_setting('ap.eng'), 'web', '1.9.84')) = 'ok');
select pg_temp.chk('is_member unchanged (voice and update files check it)', public.is_member());

-- ===== المشرف وهو موقف =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('ap.viewer'));
select pg_temp.chk('supervisor: app_open false while paused', not public.app_open());
select pg_temp.chk('supervisor sees 0 tasks while paused', pg_temp.cnt('select 1 from public.tasks') = 0);
select pg_temp.chk('supervisor sees 0 profiles while paused', pg_temp.cnt('select 1 from public.profiles') = 0);
select pg_temp.chk('supervisor reads paused state', (select paused from public.app_state where id));

-- ===== خدمة رابط المشرف وهو موقف =====
reset role; select set_config('request.jwt.claims', '', true);
do $d$ begin
  if to_regprocedure('public.viewer_link_redeem(text, text, text)') is null then
    perform pg_temp.chk('link redeem refuses while paused (no viewer link here)', true); perform pg_temp.chk('link bind refuses while paused (no viewer link here)', true); return;
  end if;
  execute 'set local role service_role';
  perform pg_temp.chk('link redeem refuses while paused', pg_temp.paused_err(pg_temp.try('select public.viewer_link_redeem(repeat(''a'', 64), ''ap'', ''ap'')')),
    pg_temp.try('select public.viewer_link_redeem(repeat(''a'', 64), ''ap'', ''ap'')'));
  perform pg_temp.chk('link bind refuses while paused', pg_temp.paused_err(pg_temp.try('select public.viewer_link_bind(gen_random_uuid(), gen_random_uuid(), gen_random_uuid())')));
  execute 'reset role';
end $d$;

-- ===== الأدمن يشغل =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('ap.admin'));
select pg_temp.chk('admin resumes', (public.app_resume() ->> 'paused') = 'false');
select pg_temp.chk('state running, message cleared, who resumed', (select not paused and message is null and resumed_by::text = current_setting('ap.admin') from public.app_state where id));
select pg_temp.chk('log has the resume', pg_temp.cnt('select 1 from public.app_state_log where action = ''resume''') >= 1);

-- ===== بعد التشغيل كل شي يرجع =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('ap.eng'));
select pg_temp.chk('engineer: app_open true after resume', public.app_open());
select pg_temp.chk('engineer sees his tasks again (+2 test tasks)', pg_temp.cnt('select 1 from public.tasks') = current_setting('ap.eng_tasks')::int + 2,
  pg_temp.cnt('select 1 from public.tasks')::text || ' vs ' || current_setting('ap.eng_tasks'));
select pg_temp.chk('engineer sees profiles again', pg_temp.cnt('select 1 from public.profiles') > 0);
select pg_temp.chk('engineer adds a task after resume', pg_temp.try(format(current_setting('ap.ins'), 'after')) = 'ok');
select pg_temp.chk('engineer changes own task after resume', pg_temp.rows(format('update public.tasks set notes = %L where id = %L', 'ap back', current_setting('ap.task'))) = 1);
select pg_temp.chk('my_pending_tasks works after resume', pg_temp.try('select * from public.my_pending_tasks()') = 'ok');
select pg_temp.chk('undo_import works after resume', pg_temp.try('select public.undo_import(array[]::uuid[])') = 'ok');
select pg_temp.chk('import_tasks after resume is back to its own checks', not pg_temp.paused_err(pg_temp.try('select * from public.import_tasks(''[]''::jsonb)')));
reset role; set local role authenticated; select pg_temp.as_user(current_setting('ap.viewer'));
select pg_temp.chk('supervisor sees tasks again (+2 test tasks after his reference)', pg_temp.cnt('select 1 from public.tasks') = current_setting('ap.viewer_tasks')::int + 2,
  pg_temp.cnt('select 1 from public.tasks')::text || ' vs ' || current_setting('ap.viewer_tasks'));
reset role; select set_config('request.jwt.claims', '', true);
do $d$ begin
  if to_regprocedure('public.viewer_link_redeem(text, text, text)') is null then perform pg_temp.chk('link redeem works after resume (no viewer link here)', true); return; end if;
  execute 'set local role service_role';
  perform pg_temp.chk('link redeem works after resume (answers invalid for a fake token)',
    (public.viewer_link_redeem(repeat('a', 64), 'ap', 'ap') ->> 'error') in ('invalid', 'rate'));
  execute 'reset role';
end $d$;

-- النتيجة: المعاملة ترجع كلها
reset role;
do $t$ begin raise exception 'RESULT app_pause: % checks, % failed%', current_setting('ap.n'), current_setting('ap.f'), current_setting('ap.out'); end $t$;
