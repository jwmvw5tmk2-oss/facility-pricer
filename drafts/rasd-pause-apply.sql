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
