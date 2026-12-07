-- اختبار قفل المحادثة الصوتية للفريق في معاملة ترجع كلها: يطبق voice_switch.sql مرتين ويجربه بحسابات حقيقية، وفي الآخر يرمي خطأ فيه النتيجة.
-- ما يتغير أي شي في القاعدة. النتيجة المطلوبة: RESULT voice_switch: N checks, 0 failed
-- ملف مبني، لا تعدله: عدل voice_switch.sql أو voice_switch_test_body.sql وشغل tools/sql/make_voice_switch_test.py
begin;

-- قبل التطبيق: نحفظ قيمة الصوت لو العمود موجود من قبل
do $$ begin
  if to_regclass('public.app_state') is null then raise exception 'شغل app_pause.sql أول'; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'app_state' and column_name = 'voice_team') then
    execute $q$select set_config('vs.before', (select voice_team::text from public.app_state where id), true)$q$;
  else
    perform set_config('vs.before', 'none', true);
  end if;
end $$;

-- المحادثة الصوتية للفريق (طلب المالك 7 ديسمبر 2026): الصوت يتقفل عن كل الفريق ما عدا الأدمن، والأدمن يفتحه ويقفله بزر.
-- يتشغل بعد app_pause.sql (يحتاج جدول app_state)، مرة وحدة في محرر SQL، وآمن لو اتشغل مرة ثانية (ما يرجع الحالة لمقفول).
-- أول ما ينطبق: الصوت مقفول للفريق (القيمة الافتراضية false).
--
-- 1. عمود voice_team في صف app_state: كل عضو يقراه (عشان التطبيق يخفي الزر)، والأدمن بس يغيره بـ app_set_voice، والتغيير ينكتب في app_state_log.
-- 2. voice_allowed(): صح للأدمن دايما، ولغيره لو الصوت مفتوح للفريق والبرنامج مو موقف. خدمة voice-token تسألها قبل ما تعطي أي رمز محادثة.
-- 3. مفاتيح الموظفين في voice_keys ما تنحذف ولا تتغير.

do $$ begin
  if to_regclass('public.app_state') is null then raise exception 'شغل app_pause.sql أول'; end if;
end $$;

alter table public.app_state add column if not exists voice_team boolean not null default false;
alter table public.app_state add column if not exists voice_at timestamptz;
alter table public.app_state add column if not exists voice_by uuid;

-- السجل يقبل فتح الصوت وقفله
alter table public.app_state_log drop constraint if exists app_state_log_action_check;
alter table public.app_state_log add constraint app_state_log_action_check check (action in ('pause', 'resume', 'voice_on', 'voice_off'));

-- ---------- هل المستخدم يقدر يبدأ محادثة صوتية ----------
create or replace function public.voice_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or (coalesce((select s.voice_team from public.app_state s where s.id), false) and public.app_open());
$$;

-- ---------- الأدمن: يفتح الصوت للفريق أو يقفله ----------
create or replace function public.app_set_voice(p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.app_state; em text;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if p_on is null then raise exception 'اختار فتح أو قفل' using errcode = '22023'; end if;
  select lower(u.email) into em from auth.users u where u.id = auth.uid();
  insert into public.app_state(id) values (true) on conflict (id) do nothing;
  update public.app_state set voice_team = p_on, voice_at = now(), voice_by = auth.uid(), updated_at = now() where id returning * into s;
  insert into public.app_state_log(by_user, by_email, action) values (auth.uid(), em, case when p_on then 'voice_on' else 'voice_off' end);
  return jsonb_build_object('voice_team', s.voice_team, 'voice_at', s.voice_at);
end;
$$;

revoke execute on function public.voice_allowed(), public.app_set_voice(boolean) from public, anon, authenticated;
grant execute on function public.voice_allowed(), public.app_set_voice(boolean) to authenticated;

-- تحقق
select 'voice_team now: ' || coalesce((select voice_team::text from public.app_state where id), '?')
union all select 'members cannot write app_state (expect false): ' || has_table_privilege('authenticated', 'public.app_state', 'update')::text
union all select 'anon can call voice_allowed (expect false): ' || has_function_privilege('anon', 'public.voice_allowed()', 'execute')::text
union all select 'log accepts voice actions: ' || (pg_get_constraintdef((select oid from pg_constraint where conname = 'app_state_log_action_check')) like '%voice_off%')::text
union all select 'member voice keys kept: ' || case when to_regclass('public.voice_keys') is null then '-' else (xpath('/row/n/text()', query_to_xml('select count(*) as n from public.voice_keys', false, true, '')))[1]::text end;

-- مرة ثانية: لازم ما يتغير شي
-- المحادثة الصوتية للفريق (طلب المالك 7 ديسمبر 2026): الصوت يتقفل عن كل الفريق ما عدا الأدمن، والأدمن يفتحه ويقفله بزر.
-- يتشغل بعد app_pause.sql (يحتاج جدول app_state)، مرة وحدة في محرر SQL، وآمن لو اتشغل مرة ثانية (ما يرجع الحالة لمقفول).
-- أول ما ينطبق: الصوت مقفول للفريق (القيمة الافتراضية false).
--
-- 1. عمود voice_team في صف app_state: كل عضو يقراه (عشان التطبيق يخفي الزر)، والأدمن بس يغيره بـ app_set_voice، والتغيير ينكتب في app_state_log.
-- 2. voice_allowed(): صح للأدمن دايما، ولغيره لو الصوت مفتوح للفريق والبرنامج مو موقف. خدمة voice-token تسألها قبل ما تعطي أي رمز محادثة.
-- 3. مفاتيح الموظفين في voice_keys ما تنحذف ولا تتغير.

do $$ begin
  if to_regclass('public.app_state') is null then raise exception 'شغل app_pause.sql أول'; end if;
end $$;

alter table public.app_state add column if not exists voice_team boolean not null default false;
alter table public.app_state add column if not exists voice_at timestamptz;
alter table public.app_state add column if not exists voice_by uuid;

-- السجل يقبل فتح الصوت وقفله
alter table public.app_state_log drop constraint if exists app_state_log_action_check;
alter table public.app_state_log add constraint app_state_log_action_check check (action in ('pause', 'resume', 'voice_on', 'voice_off'));

-- ---------- هل المستخدم يقدر يبدأ محادثة صوتية ----------
create or replace function public.voice_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or (coalesce((select s.voice_team from public.app_state s where s.id), false) and public.app_open());
$$;

-- ---------- الأدمن: يفتح الصوت للفريق أو يقفله ----------
create or replace function public.app_set_voice(p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.app_state; em text;
begin
  if not public.is_admin() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if p_on is null then raise exception 'اختار فتح أو قفل' using errcode = '22023'; end if;
  select lower(u.email) into em from auth.users u where u.id = auth.uid();
  insert into public.app_state(id) values (true) on conflict (id) do nothing;
  update public.app_state set voice_team = p_on, voice_at = now(), voice_by = auth.uid(), updated_at = now() where id returning * into s;
  insert into public.app_state_log(by_user, by_email, action) values (auth.uid(), em, case when p_on then 'voice_on' else 'voice_off' end);
  return jsonb_build_object('voice_team', s.voice_team, 'voice_at', s.voice_at);
end;
$$;

revoke execute on function public.voice_allowed(), public.app_set_voice(boolean) from public, anon, authenticated;
grant execute on function public.voice_allowed(), public.app_set_voice(boolean) to authenticated;

-- تحقق
select 'voice_team now: ' || coalesce((select voice_team::text from public.app_state where id), '?')
union all select 'members cannot write app_state (expect false): ' || has_table_privilege('authenticated', 'public.app_state', 'update')::text
union all select 'anon can call voice_allowed (expect false): ' || has_function_privilege('anon', 'public.voice_allowed()', 'execute')::text
union all select 'log accepts voice actions: ' || (pg_get_constraintdef((select oid from pg_constraint where conname = 'app_state_log_action_check')) like '%voice_off%')::text
union all select 'member voice keys kept: ' || case when to_regclass('public.voice_keys') is null then '-' else (xpath('/row/n/text()', query_to_xml('select count(*) as n from public.voice_keys', false, true, '')))[1]::text end;

-- ---------- اختبار قفل المحادثة الصوتية للفريق (كله يرجع في الآخر، ما يتغير شي) ----------
-- بحسابات حقيقية من القاعدة: الأدمن، موظف، ومشرف بكلمة مرور.
reset role; select set_config('request.jwt.claims', '', true);
select set_config('vs.out', '', true), set_config('vs.n', '0', true), set_config('vs.f', '0', true);
create function pg_temp.chk(name text, cond boolean, info text default '') returns void language plpgsql as $c$
begin
  perform set_config('vs.n', (current_setting('vs.n')::int + 1)::text, true);
  if coalesce(cond, false) then return; end if;
  perform set_config('vs.f', (current_setting('vs.f')::int + 1)::text, true);
  perform set_config('vs.out', current_setting('vs.out') || ' | FAIL ' || name || ': ' || coalesce(info, ''), true);
end $c$;
create function pg_temp.as_user(uid text, aal text default 'aal2') returns void language sql as $c$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'session_id', gen_random_uuid(), 'aal', aal)::text, true);
$c$;
create function pg_temp.try(q text) returns text language plpgsql as $c$
declare st text; m text;
begin
  execute q; return 'ok';
exception when others then get stacked diagnostics st = returned_sqlstate, m = message_text; return st || '|' || m;
end $c$;

select set_config('vs.admin', coalesce((select u.id::text from auth.users u join public.admin_emails a on lower(a.email) = lower(u.email) order by u.created_at limit 1), ''), true);
select set_config('vs.eng', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'engineer' and not p.placeholder and not exists (select 1 from public.admin_emails a where lower(a.email) = lower(p.email))
  order by p.created_at limit 1), ''), true);
select set_config('vs.viewer', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'viewer' and not p.placeholder order by p.created_at limit 1), ''), true);
select set_config('vs.mfa', (exists (select 1 from auth.mfa_factors f where f.user_id::text = current_setting('vs.admin') and f.status = 'verified'))::text, true);
select pg_temp.chk('setup: found admin and engineer', current_setting('vs.admin') <> '' and current_setting('vs.eng') <> '',
  'admin=' || current_setting('vs.admin') || ' eng=' || current_setting('vs.eng'));
select set_config('vs.keys', case when to_regclass('public.voice_keys') is null then '-' else (xpath('/row/n/text()', query_to_xml('select count(*) as n from public.voice_keys', false, true, '')))[1]::text end, true);

-- ===== أول ما ينطبق: مقفول للفريق =====
select pg_temp.chk('first apply turns voice off for the team, a second apply keeps the value',
  (select case current_setting('vs.before') when 'none' then not voice_team else voice_team::text = current_setting('vs.before') end from public.app_state where id),
  'before=' || current_setting('vs.before'));
-- نبدأ من مقفول والبرنامج شغال
update public.app_state set voice_team = false, paused = false where id;
select pg_temp.chk('log accepts voice actions', pg_get_constraintdef((select oid from pg_constraint where conname = 'app_state_log_action_check')) like '%voice_on%');
select pg_temp.chk('members cannot write app_state directly', not has_table_privilege('authenticated', 'public.app_state', 'update'));

-- anon
set local role anon;
select pg_temp.chk('anon cannot call voice_allowed', pg_temp.try('select public.voice_allowed()') like '42501|%');
select pg_temp.chk('anon cannot switch voice', pg_temp.try('select public.app_set_voice(true)') like '42501|%');
reset role;

-- ===== مقفول =====
set local role authenticated; select pg_temp.as_user(current_setting('vs.eng'));
select pg_temp.chk('engineer: voice refused while off', not public.voice_allowed());
select pg_temp.chk('engineer reads voice_team off', (select not voice_team from public.app_state where id));
select pg_temp.chk('engineer cannot switch voice on', pg_temp.try('select public.app_set_voice(true)') like '42501|%');
select pg_temp.chk('engineer cannot update app_state', pg_temp.try('update public.app_state set voice_team = true') like '42501|%');
select pg_temp.chk('still off after those tries', (select not voice_team from public.app_state where id));
select pg_temp.chk('engineer still a member (data and updates untouched)', public.is_member() and public.app_open());
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.viewer'));
select pg_temp.chk('supervisor: voice refused while off', current_setting('vs.viewer') = '' or not public.voice_allowed());
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.admin'));
select pg_temp.chk('admin: voice allowed while off', public.voice_allowed());
select pg_temp.as_user(current_setting('vs.admin'), 'aal1');
select pg_temp.chk('admin without the second step is refused (only if he has two-step)', not current_setting('vs.mfa')::boolean or not public.voice_allowed(), 'mfa=' || current_setting('vs.mfa'));
select pg_temp.chk('admin without the second step cannot switch (only if he has two-step)', not current_setting('vs.mfa')::boolean or pg_temp.try('select public.app_set_voice(true)') like '42501|%');
select pg_temp.as_user(current_setting('vs.admin'));
select pg_temp.chk('null refused', pg_temp.try('select public.app_set_voice(null)') like '22023|%');

-- ===== الأدمن يفتحه =====
select pg_temp.chk('admin switches voice on', (public.app_set_voice(true) ->> 'voice_team') = 'true');
select pg_temp.chk('state on with who and when', (select voice_team and voice_by::text = current_setting('vs.admin') and voice_at is not null from public.app_state where id));
select pg_temp.chk('log has voice_on by admin', (select count(*) from public.app_state_log where action = 'voice_on' and by_user::text = current_setting('vs.admin')) >= 1);
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.eng'));
select pg_temp.chk('engineer: voice allowed when on', public.voice_allowed());
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.viewer'));
select pg_temp.chk('supervisor: voice allowed when on', current_setting('vs.viewer') = '' or public.voice_allowed());

-- البرنامج موقف: الصوت يتقفل لغير الأدمن حتى لو مفتوح، ويرجع بعد التشغيل
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.admin'));
select public.app_pause('اختبار');
select pg_temp.chk('admin: voice allowed while the app is paused', public.voice_allowed());
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.eng'));
select pg_temp.chk('engineer: voice refused while the app is paused', not public.voice_allowed());
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.admin'));
select public.app_resume();
select pg_temp.chk('pause and resume leave the voice switch on', (select voice_team from public.app_state where id));
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.eng'));
select pg_temp.chk('engineer: voice allowed again after resume', public.voice_allowed());

-- ===== الأدمن يقفله =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.admin'));
select pg_temp.chk('admin switches voice off', (public.app_set_voice(false) ->> 'voice_team') = 'false');
select pg_temp.chk('log has voice_off', (select count(*) from public.app_state_log where action = 'voice_off') >= 1);
reset role; set local role authenticated; select pg_temp.as_user(current_setting('vs.eng'));
select pg_temp.chk('engineer: voice refused again', not public.voice_allowed());
select pg_temp.chk('engineer cannot read the log', (select count(*) from public.app_state_log) = 0);

reset role;
select pg_temp.chk('member voice keys untouched', case when to_regclass('public.voice_keys') is null then '-' else (xpath('/row/n/text()', query_to_xml('select count(*) as n from public.voice_keys', false, true, '')))[1]::text end = current_setting('vs.keys'));
do $t$ begin raise exception 'RESULT voice_switch: % checks, % failed%', current_setting('vs.n'), current_setting('vs.f'), current_setting('vs.out'); end $t$;
