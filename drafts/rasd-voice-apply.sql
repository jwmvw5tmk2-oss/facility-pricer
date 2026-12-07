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
