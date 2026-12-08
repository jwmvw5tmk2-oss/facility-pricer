-- اختبار أنواع العمل وإضافة الأنواع من الأدمن في معاملة ترجع كلها: يطبق work_kinds.sql مرتين ويجربه بحسابات حقيقية، وفي الآخر يرمي خطأ فيه النتيجة.
-- ما يتغير أي شي في القاعدة. النتيجة المطلوبة: RESULT work_kinds: N checks, 0 failed
-- ملف مبني، لا تعدله: عدل work_kinds.sql أو work_kinds_test_body.sql وشغل tools/sql/make_work_kinds_test.py
begin;

-- قبل التطبيق: عدد المهام وأنواع العمل فيها، عشان نتأكد إن ما تغير شي
select set_config('wk.tasks_before', (select count(*) from public.tasks)::text, true);
select set_config('wk.kinds_before', coalesce((select string_agg(work_kind || ':' || n, ',' order by work_kind) from (select work_kind, count(*) n from public.tasks where work_kind is not null group by 1) x), ''), true);

-- أنواع العمل في جدول، وإضافة نوع مهمة ونوع عمل من الأدمن بس (طلب المالك 8 ديسمبر 2026)
-- 1. أنواع العمل كانت ثابتة في التطبيق وفي قيد tasks_work_kind_chk. الحين في جدول work_kinds، والقيد اتبدل بمفتاح أجنبي
--    من tasks.work_kind على work_kinds.name: أي قيمة لازم تكون من الجدول، والفاضي مسموح زي قبل، والمهام الموجودة ما تتغير.
-- 2. كل نوع له فئة (grp): إعداد أو مراجعة أو تطوير، أو اسمه هو لو كان نوع رئيسي مستقل. نموذج المهمة يعرض الفئات،
--    والفئة اللي فيها أكثر من نوع (زي المراجعة) تطلع لها خانة التصنيف.
-- 3. معامل الوزن (factor) صار في الجدول: المراجعة الشاملة 1.5 زي FULL_REVIEW_X في app.js، والباقي 1.
--    التطبيق يقرا المعامل من الجدول، ولو الجدول مو موجود يرجع للقائمة الثابتة والمعامل الثابت.
-- 4. الكل يقرا الأنواع، والإضافة بس عن طريق add_work_kind للأدمن (is_admin، ومعاها الخطوة الثانية لو مفعلة). ما في كتابة مباشرة على الجدول.
-- 5. add_task_type: الأدمن يضيف نوع مهمة بوزنه ومدته وأحجامه الخمسة من نافذة المهمة. المتوسط هو وزن النوع ومدته.
--    الكتابة المباشرة على task_types تفضل للأدمن بس (سياسة types_write ترجع تنكتب بنفس الشرط للتأكيد).
-- الملف بدون begin و commit عشان ينحط كما هو داخل ملف الاختبار work_kinds_test.sql. محرر SQL يشغله كله في معاملة وحدة.
-- يتشغل أكثر من مرة بدون ضرر. ملاحظة: task_types_dec7.sql يرجع القيد الثابت، فما يتشغل بعد هذا الملف.

-- ---------- الجدول ----------
create table if not exists public.work_kinds (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 2 and 40 and name = btrim(name)),
  grp text not null check (char_length(grp) between 2 and 40),
  factor numeric(3,2) not null default 1 check (factor >= 1 and factor <= 3),
  color text check (color is null or color ~ '^(#[0-9A-Fa-f]{6}|var\(--[a-z0-9]+\))$'),
  sort int not null default 100,
  active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- الخمسة الحالية بنفس الترتيب والألوان اللي في التطبيق
insert into public.work_kinds(name, grp, factor, color, sort) values
  ('إعداد', 'إعداد', 1, 'var(--neon)', 1),
  ('مراجعة لغوية', 'مراجعة', 1, 'var(--near)', 2),
  ('مراجعة فنية', 'مراجعة', 1, 'var(--neon2)', 3),
  ('مراجعة شاملة', 'مراجعة', 1.5, 'var(--neon3)', 4),
  ('تطوير', 'تطوير', 1, 'var(--ok)', 5)
on conflict (name) do nothing;

alter table public.work_kinds enable row level security;
-- Supabase يعطي anon و authenticated كل الصلاحيات على أي جدول جديد، فنشيلها ونرجع القراءة بس
revoke all on public.work_kinds from anon, authenticated;
grant select on public.work_kinds to authenticated;
drop policy if exists kinds_read on public.work_kinds;
create policy kinds_read on public.work_kinds for select to authenticated using (public.is_member() or public.is_admin());
-- نفس إيقاف البرنامج اللي على باقي جداول الفريق، لو app_pause.sql مطبق
do $$ begin
  if to_regprocedure('public.app_open()') is not null then
    execute 'drop policy if exists app_open on public.work_kinds';
    execute 'create policy app_open on public.work_kinds as restrictive for all to authenticated using ((select public.app_open())) with check ((select public.app_open()))';
  end if;
end $$;

-- ---------- tasks.work_kind ----------
-- أي قيمة قديمة مو في الجدول توقف التطبيق هنا قبل ما يتغير شي (المفروض صفر لأن القيد القديم كان يمنعها)
do $$
declare bad text;
begin
  select string_agg(distinct work_kind, '، ') into bad from public.tasks t
  where t.work_kind is not null and not exists (select 1 from public.work_kinds k where k.name = t.work_kind);
  if bad is not null then raise exception 'قيم نوع عمل في المهام مو في الجدول: %', bad; end if;
end $$;
-- القيد الثابت (وأي قيد تحقق ثاني على نوع العمل بنفس القائمة) يتشال
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.tasks'::regclass and contype = 'c'
      and (conname = 'tasks_work_kind_chk' or (pg_get_constraintdef(oid) like '%work_kind%' and pg_get_constraintdef(oid) like '%مراجعة فنية%'))
  loop
    execute format('alter table public.tasks drop constraint %I', c.conname);
  end loop;
end $$;
-- المفتاح الأجنبي: الفاضي مسموح، وتغيير اسم النوع يمشي على المهام، وحذف نوع مستخدم مرفوض
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_fk') then
    alter table public.tasks add constraint tasks_work_kind_fk foreign key (work_kind) references public.work_kinds(name) on update cascade on delete restrict;
  end if;
end $$;
create index if not exists tasks_work_kind_idx on public.tasks(work_kind);

-- ---------- الاسم للمقارنة: بدون مسافات وبدون فرق الهمزات والتاء المربوطة والألف المقصورة ----------
create or replace function public.ar_key(s text) returns text
language sql immutable set search_path = public as $$
  select translate(lower(regexp_replace(coalesce(s, ''), '\s+', '', 'g')), 'أإآٱىةؤئ', 'اااايهوي');
$$;

-- ---------- الأدمن يضيف نوع عمل ----------
-- p_grp: فئة موجودة (إعداد، مراجعة، تطوير أو أي فئة انضافت)، أو فاضي يعني نوع رئيسي مستقل
create or replace function public.add_work_kind(p_name text, p_grp text default null, p_factor numeric default 1) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        g text := nullif(btrim(regexp_replace(coalesce(p_grp, ''), '\s+', ' ', 'g')), '');
        f numeric := coalesce(p_factor, 1);
        r public.work_kinds;
begin
  -- للأدمن بس، والأدمن شغال حتى لو البرنامج موقف (app_open() دايما صح له)، فما تحتاج app_guard
  if not public.is_admin() then raise exception 'إضافة نوع عمل للأدمن بس' using errcode = '42501'; end if;
  if char_length(n) < 2 or char_length(n) > 40 then raise exception 'اسم نوع العمل من 2 إلى 40 حرف' using errcode = '22023'; end if;
  if exists (select 1 from public.work_kinds k where public.ar_key(k.name) = public.ar_key(n)) then
    raise exception 'نوع العمل % موجود من قبل', n using errcode = '23505';
  end if;
  if g is null or g = n then g := n;
  elsif not exists (select 1 from public.work_kinds k where k.grp = g) then raise exception 'الفئة % مو موجودة', g using errcode = '22023';
  end if;
  if f < 1 or f > 3 then raise exception 'معامل الوزن من 1 إلى 3' using errcode = '22023'; end if;
  insert into public.work_kinds(name, grp, factor, sort, created_by)
  values (n, g, round(f, 2), coalesce((select max(sort) from public.work_kinds), 0) + 1, auth.uid())
  returning * into r;
  return to_jsonb(r);
end;
$$;

-- ---------- الأدمن يضيف نوع مهمة بأحجامه ----------
-- p_levels: خمسة أحجام [{w, d, h}] من الأصغر للأكبر، والثالث (المتوسط) هو وزن النوع ومدته
create or replace function public.add_task_type(p_name text, p_levels jsonb, p_example text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        L jsonb := '[]'::jsonb; e jsonb; w numeric; d numeric; h text; pw numeric := 0; i int := 0;
        r public.task_types;
begin
  -- للأدمن بس، والأدمن شغال حتى لو البرنامج موقف (app_open() دايما صح له)، فما تحتاج app_guard
  if not public.is_admin() then raise exception 'إضافة نوع مهمة للأدمن بس' using errcode = '42501'; end if;
  if char_length(n) < 3 or char_length(n) > 120 then raise exception 'اسم نوع المهمة من 3 إلى 120 حرف' using errcode = '22023'; end if;
  if exists (select 1 from public.task_types t where public.ar_key(t.name) = public.ar_key(n)) then
    raise exception 'نوع المهمة % موجود من قبل', n using errcode = '23505';
  end if;
  if p_levels is null or jsonb_typeof(p_levels) <> 'array' or jsonb_array_length(p_levels) <> 5 then
    raise exception 'لازم خمسة أحجام' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(p_levels) x loop
    i := i + 1;
    begin w := (e ->> 'w')::numeric; d := (e ->> 'd')::numeric; exception when others then w := null; d := null; end;
    h := left(btrim(regexp_replace(coalesce(e ->> 'h', ''), '\s+', ' ', 'g')), 200);
    if w is null or w <= 0 or w > 60 or d is null or d < 1 or d > 120 or d <> trunc(d) then
      raise exception 'الحجم % لازم وزن من 0.1 إلى 60 ومدة من 1 إلى 120 يوم', i using errcode = '22023';
    end if;
    if w < pw then raise exception 'الوزن لازم يزيد من الأصغر للأكبر' using errcode = '22023'; end if;
    pw := w;
    L := L || jsonb_build_array(jsonb_build_object('w', round(w, 2), 'd', d::int, 'h', h));
  end loop;
  insert into public.task_types(name, weight, duration, example, sort, active, levels)
  values (n, (L -> 2 ->> 'w')::numeric, (L -> 2 ->> 'd')::int, nullif(btrim(coalesce(p_example, '')), ''),
          coalesce((select max(sort) from public.task_types where name not like 'أخرى%'), 0) + 1, true, L)
  returning * into r;
  return to_jsonb(r);
end;
$$;

revoke execute on function public.add_work_kind(text, text, numeric), public.add_task_type(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.add_work_kind(text, text, numeric), public.add_task_type(text, jsonb, text) to authenticated;
grant execute on function public.ar_key(text) to authenticated;

-- العداد يمكن يكون ورا أعلى رقم لو انضافت أنواع قبل كدا بأرقام صريحة
select setval(pg_get_serial_sequence('public.task_types', 'id'), (select max(id) from public.task_types));

-- الكتابة المباشرة على أنواع المهام للأدمن بس (نفس السياسة اللي في schema.sql، تنكتب هنا للتأكيد)
drop policy if exists types_write on public.task_types;
create policy types_write on public.task_types for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- للتأكد بعد التشغيل
select 'work kinds: ' || string_agg(name || ' (' || grp || ', ' || factor || ')', '، ' order by sort) from public.work_kinds
union all select 'old check constraint gone (expect 0): ' || count(*) from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_chk'
union all select 'foreign key: ' || coalesce((select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_fk'), 'missing')
union all select 'tasks with a kind not in the table (expect 0): ' || count(*) from public.tasks t where t.work_kind is not null and not exists (select 1 from public.work_kinds k where k.name = t.work_kind)
union all select 'members can write work_kinds directly (expect false): ' || (has_table_privilege('authenticated', 'public.work_kinds', 'insert') or has_table_privilege('authenticated', 'public.work_kinds', 'update'))::text
union all select 'anon can call add functions (expect false): ' || (has_function_privilege('anon', 'public.add_work_kind(text, text, numeric)', 'execute') or has_function_privilege('anon', 'public.add_task_type(text, jsonb, text)', 'execute'))::text
union all select 'types_write: ' || coalesce((select qual || ' / ' || with_check from pg_policies where schemaname = 'public' and tablename = 'task_types' and policyname = 'types_write'), 'missing')
union all select 'work_kinds policies: ' || coalesce((select string_agg(policyname || case when permissive = 'RESTRICTIVE' then ' (restrictive)' else '' end, '، ' order by policyname) from pg_policies where schemaname = 'public' and tablename = 'work_kinds'), 'none');

-- مرة ثانية: لازم ما يتغير شي
-- أنواع العمل في جدول، وإضافة نوع مهمة ونوع عمل من الأدمن بس (طلب المالك 8 ديسمبر 2026)
-- 1. أنواع العمل كانت ثابتة في التطبيق وفي قيد tasks_work_kind_chk. الحين في جدول work_kinds، والقيد اتبدل بمفتاح أجنبي
--    من tasks.work_kind على work_kinds.name: أي قيمة لازم تكون من الجدول، والفاضي مسموح زي قبل، والمهام الموجودة ما تتغير.
-- 2. كل نوع له فئة (grp): إعداد أو مراجعة أو تطوير، أو اسمه هو لو كان نوع رئيسي مستقل. نموذج المهمة يعرض الفئات،
--    والفئة اللي فيها أكثر من نوع (زي المراجعة) تطلع لها خانة التصنيف.
-- 3. معامل الوزن (factor) صار في الجدول: المراجعة الشاملة 1.5 زي FULL_REVIEW_X في app.js، والباقي 1.
--    التطبيق يقرا المعامل من الجدول، ولو الجدول مو موجود يرجع للقائمة الثابتة والمعامل الثابت.
-- 4. الكل يقرا الأنواع، والإضافة بس عن طريق add_work_kind للأدمن (is_admin، ومعاها الخطوة الثانية لو مفعلة). ما في كتابة مباشرة على الجدول.
-- 5. add_task_type: الأدمن يضيف نوع مهمة بوزنه ومدته وأحجامه الخمسة من نافذة المهمة. المتوسط هو وزن النوع ومدته.
--    الكتابة المباشرة على task_types تفضل للأدمن بس (سياسة types_write ترجع تنكتب بنفس الشرط للتأكيد).
-- الملف بدون begin و commit عشان ينحط كما هو داخل ملف الاختبار work_kinds_test.sql. محرر SQL يشغله كله في معاملة وحدة.
-- يتشغل أكثر من مرة بدون ضرر. ملاحظة: task_types_dec7.sql يرجع القيد الثابت، فما يتشغل بعد هذا الملف.

-- ---------- الجدول ----------
create table if not exists public.work_kinds (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 2 and 40 and name = btrim(name)),
  grp text not null check (char_length(grp) between 2 and 40),
  factor numeric(3,2) not null default 1 check (factor >= 1 and factor <= 3),
  color text check (color is null or color ~ '^(#[0-9A-Fa-f]{6}|var\(--[a-z0-9]+\))$'),
  sort int not null default 100,
  active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- الخمسة الحالية بنفس الترتيب والألوان اللي في التطبيق
insert into public.work_kinds(name, grp, factor, color, sort) values
  ('إعداد', 'إعداد', 1, 'var(--neon)', 1),
  ('مراجعة لغوية', 'مراجعة', 1, 'var(--near)', 2),
  ('مراجعة فنية', 'مراجعة', 1, 'var(--neon2)', 3),
  ('مراجعة شاملة', 'مراجعة', 1.5, 'var(--neon3)', 4),
  ('تطوير', 'تطوير', 1, 'var(--ok)', 5)
on conflict (name) do nothing;

alter table public.work_kinds enable row level security;
-- Supabase يعطي anon و authenticated كل الصلاحيات على أي جدول جديد، فنشيلها ونرجع القراءة بس
revoke all on public.work_kinds from anon, authenticated;
grant select on public.work_kinds to authenticated;
drop policy if exists kinds_read on public.work_kinds;
create policy kinds_read on public.work_kinds for select to authenticated using (public.is_member() or public.is_admin());
-- نفس إيقاف البرنامج اللي على باقي جداول الفريق، لو app_pause.sql مطبق
do $$ begin
  if to_regprocedure('public.app_open()') is not null then
    execute 'drop policy if exists app_open on public.work_kinds';
    execute 'create policy app_open on public.work_kinds as restrictive for all to authenticated using ((select public.app_open())) with check ((select public.app_open()))';
  end if;
end $$;

-- ---------- tasks.work_kind ----------
-- أي قيمة قديمة مو في الجدول توقف التطبيق هنا قبل ما يتغير شي (المفروض صفر لأن القيد القديم كان يمنعها)
do $$
declare bad text;
begin
  select string_agg(distinct work_kind, '، ') into bad from public.tasks t
  where t.work_kind is not null and not exists (select 1 from public.work_kinds k where k.name = t.work_kind);
  if bad is not null then raise exception 'قيم نوع عمل في المهام مو في الجدول: %', bad; end if;
end $$;
-- القيد الثابت (وأي قيد تحقق ثاني على نوع العمل بنفس القائمة) يتشال
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.tasks'::regclass and contype = 'c'
      and (conname = 'tasks_work_kind_chk' or (pg_get_constraintdef(oid) like '%work_kind%' and pg_get_constraintdef(oid) like '%مراجعة فنية%'))
  loop
    execute format('alter table public.tasks drop constraint %I', c.conname);
  end loop;
end $$;
-- المفتاح الأجنبي: الفاضي مسموح، وتغيير اسم النوع يمشي على المهام، وحذف نوع مستخدم مرفوض
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_fk') then
    alter table public.tasks add constraint tasks_work_kind_fk foreign key (work_kind) references public.work_kinds(name) on update cascade on delete restrict;
  end if;
end $$;
create index if not exists tasks_work_kind_idx on public.tasks(work_kind);

-- ---------- الاسم للمقارنة: بدون مسافات وبدون فرق الهمزات والتاء المربوطة والألف المقصورة ----------
create or replace function public.ar_key(s text) returns text
language sql immutable set search_path = public as $$
  select translate(lower(regexp_replace(coalesce(s, ''), '\s+', '', 'g')), 'أإآٱىةؤئ', 'اااايهوي');
$$;

-- ---------- الأدمن يضيف نوع عمل ----------
-- p_grp: فئة موجودة (إعداد، مراجعة، تطوير أو أي فئة انضافت)، أو فاضي يعني نوع رئيسي مستقل
create or replace function public.add_work_kind(p_name text, p_grp text default null, p_factor numeric default 1) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        g text := nullif(btrim(regexp_replace(coalesce(p_grp, ''), '\s+', ' ', 'g')), '');
        f numeric := coalesce(p_factor, 1);
        r public.work_kinds;
begin
  -- للأدمن بس، والأدمن شغال حتى لو البرنامج موقف (app_open() دايما صح له)، فما تحتاج app_guard
  if not public.is_admin() then raise exception 'إضافة نوع عمل للأدمن بس' using errcode = '42501'; end if;
  if char_length(n) < 2 or char_length(n) > 40 then raise exception 'اسم نوع العمل من 2 إلى 40 حرف' using errcode = '22023'; end if;
  if exists (select 1 from public.work_kinds k where public.ar_key(k.name) = public.ar_key(n)) then
    raise exception 'نوع العمل % موجود من قبل', n using errcode = '23505';
  end if;
  if g is null or g = n then g := n;
  elsif not exists (select 1 from public.work_kinds k where k.grp = g) then raise exception 'الفئة % مو موجودة', g using errcode = '22023';
  end if;
  if f < 1 or f > 3 then raise exception 'معامل الوزن من 1 إلى 3' using errcode = '22023'; end if;
  insert into public.work_kinds(name, grp, factor, sort, created_by)
  values (n, g, round(f, 2), coalesce((select max(sort) from public.work_kinds), 0) + 1, auth.uid())
  returning * into r;
  return to_jsonb(r);
end;
$$;

-- ---------- الأدمن يضيف نوع مهمة بأحجامه ----------
-- p_levels: خمسة أحجام [{w, d, h}] من الأصغر للأكبر، والثالث (المتوسط) هو وزن النوع ومدته
create or replace function public.add_task_type(p_name text, p_levels jsonb, p_example text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        L jsonb := '[]'::jsonb; e jsonb; w numeric; d numeric; h text; pw numeric := 0; i int := 0;
        r public.task_types;
begin
  -- للأدمن بس، والأدمن شغال حتى لو البرنامج موقف (app_open() دايما صح له)، فما تحتاج app_guard
  if not public.is_admin() then raise exception 'إضافة نوع مهمة للأدمن بس' using errcode = '42501'; end if;
  if char_length(n) < 3 or char_length(n) > 120 then raise exception 'اسم نوع المهمة من 3 إلى 120 حرف' using errcode = '22023'; end if;
  if exists (select 1 from public.task_types t where public.ar_key(t.name) = public.ar_key(n)) then
    raise exception 'نوع المهمة % موجود من قبل', n using errcode = '23505';
  end if;
  if p_levels is null or jsonb_typeof(p_levels) <> 'array' or jsonb_array_length(p_levels) <> 5 then
    raise exception 'لازم خمسة أحجام' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(p_levels) x loop
    i := i + 1;
    begin w := (e ->> 'w')::numeric; d := (e ->> 'd')::numeric; exception when others then w := null; d := null; end;
    h := left(btrim(regexp_replace(coalesce(e ->> 'h', ''), '\s+', ' ', 'g')), 200);
    if w is null or w <= 0 or w > 60 or d is null or d < 1 or d > 120 or d <> trunc(d) then
      raise exception 'الحجم % لازم وزن من 0.1 إلى 60 ومدة من 1 إلى 120 يوم', i using errcode = '22023';
    end if;
    if w < pw then raise exception 'الوزن لازم يزيد من الأصغر للأكبر' using errcode = '22023'; end if;
    pw := w;
    L := L || jsonb_build_array(jsonb_build_object('w', round(w, 2), 'd', d::int, 'h', h));
  end loop;
  insert into public.task_types(name, weight, duration, example, sort, active, levels)
  values (n, (L -> 2 ->> 'w')::numeric, (L -> 2 ->> 'd')::int, nullif(btrim(coalesce(p_example, '')), ''),
          coalesce((select max(sort) from public.task_types where name not like 'أخرى%'), 0) + 1, true, L)
  returning * into r;
  return to_jsonb(r);
end;
$$;

revoke execute on function public.add_work_kind(text, text, numeric), public.add_task_type(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.add_work_kind(text, text, numeric), public.add_task_type(text, jsonb, text) to authenticated;
grant execute on function public.ar_key(text) to authenticated;

-- العداد يمكن يكون ورا أعلى رقم لو انضافت أنواع قبل كدا بأرقام صريحة
select setval(pg_get_serial_sequence('public.task_types', 'id'), (select max(id) from public.task_types));

-- الكتابة المباشرة على أنواع المهام للأدمن بس (نفس السياسة اللي في schema.sql، تنكتب هنا للتأكيد)
drop policy if exists types_write on public.task_types;
create policy types_write on public.task_types for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- للتأكد بعد التشغيل
select 'work kinds: ' || string_agg(name || ' (' || grp || ', ' || factor || ')', '، ' order by sort) from public.work_kinds
union all select 'old check constraint gone (expect 0): ' || count(*) from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_chk'
union all select 'foreign key: ' || coalesce((select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_fk'), 'missing')
union all select 'tasks with a kind not in the table (expect 0): ' || count(*) from public.tasks t where t.work_kind is not null and not exists (select 1 from public.work_kinds k where k.name = t.work_kind)
union all select 'members can write work_kinds directly (expect false): ' || (has_table_privilege('authenticated', 'public.work_kinds', 'insert') or has_table_privilege('authenticated', 'public.work_kinds', 'update'))::text
union all select 'anon can call add functions (expect false): ' || (has_function_privilege('anon', 'public.add_work_kind(text, text, numeric)', 'execute') or has_function_privilege('anon', 'public.add_task_type(text, jsonb, text)', 'execute'))::text
union all select 'types_write: ' || coalesce((select qual || ' / ' || with_check from pg_policies where schemaname = 'public' and tablename = 'task_types' and policyname = 'types_write'), 'missing')
union all select 'work_kinds policies: ' || coalesce((select string_agg(policyname || case when permissive = 'RESTRICTIVE' then ' (restrictive)' else '' end, '، ' order by policyname) from pg_policies where schemaname = 'public' and tablename = 'work_kinds'), 'none');

-- ---------- اختبار أنواع العمل وإضافة الأنواع من الأدمن (كله يرجع في الآخر، ما يتغير شي) ----------
-- بحسابات حقيقية من القاعدة: الأدمن، موظف، ومشرف بكلمة مرور. الأدمن بالخطوة الثانية (aal2) وبدونها.
reset role; select set_config('request.jwt.claims', '', true);
select set_config('wk.out', '', true), set_config('wk.n', '0', true), set_config('wk.f', '0', true);
create function pg_temp.chk(name text, cond boolean, info text default '') returns void language plpgsql as $c$
begin
  perform set_config('wk.n', (current_setting('wk.n')::int + 1)::text, true);
  if coalesce(cond, false) then return; end if;
  perform set_config('wk.f', (current_setting('wk.f')::int + 1)::text, true);
  perform set_config('wk.out', current_setting('wk.out') || ' | FAIL ' || name || ': ' || coalesce(info, ''), true);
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
create function pg_temp.cnt(q text) returns bigint language plpgsql as $c$
declare n bigint; begin execute 'select count(*) from (' || q || ') x' into n; return n; end $c$;

select set_config('wk.admin', coalesce((select u.id::text from auth.users u join public.admin_emails a on lower(a.email) = lower(u.email) order by u.created_at limit 1), ''), true);
select set_config('wk.eng', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'engineer' and not p.placeholder and not p.can_import_all and not exists (select 1 from public.admin_emails a where lower(a.email) = lower(p.email))
  order by p.created_at limit 1), ''), true);
select set_config('wk.viewer', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'viewer' and not p.placeholder order by p.created_at limit 1), ''), true);
select set_config('wk.mfa', (exists (select 1 from auth.mfa_factors f where f.user_id::text = current_setting('wk.admin') and f.status = 'verified'))::text, true);
select set_config('wk.type', coalesce((select name from public.task_types where active and levels is not null and name not like 'أخرى%' order by id limit 1), ''), true);
select set_config('wk.unit', coalesce((select name from public.units order by sort limit 1), 'وحدة'), true);
select pg_temp.chk('setup: found admin, engineer and a type', current_setting('wk.admin') <> '' and current_setting('wk.eng') <> '' and current_setting('wk.type') <> '',
  'admin=' || current_setting('wk.admin') || ' eng=' || current_setting('wk.eng'));
-- البرنامج شغال طول الاختبار إلا في جزء الإيقاف
do $$ begin if to_regclass('public.app_state') is not null then update public.app_state set paused = false where id; end if; end $$;

-- ===== بعد التطبيق =====
select pg_temp.chk('five kinds seeded in order', (select string_agg(name, '|' order by sort) from public.work_kinds) = 'إعداد|مراجعة لغوية|مراجعة فنية|مراجعة شاملة|تطوير',
  (select string_agg(name, '|' order by sort) from public.work_kinds));
select pg_temp.chk('groups: review kinds under مراجعة, the rest stand alone',
  (select string_agg(distinct grp, '|' order by grp) from public.work_kinds) = 'إعداد|تطوير|مراجعة' and (select count(*) from public.work_kinds where grp = 'مراجعة') = 3);
select pg_temp.chk('full review factor 1.5, the rest 1', (select factor from public.work_kinds where name = 'مراجعة شاملة') = 1.5
  and (select count(*) from public.work_kinds where factor = 1) = 4);
select pg_temp.chk('old check constraint gone', not exists (select 1 from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_chk'));
select pg_temp.chk('foreign key in place', exists (select 1 from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_fk' and contype = 'f'));
select pg_temp.chk('tasks untouched (count and kinds)', (select count(*) from public.tasks)::text = current_setting('wk.tasks_before')
  and coalesce((select string_agg(work_kind || ':' || n, ',' order by work_kind) from (select work_kind, count(*) n from public.tasks where work_kind is not null group by 1) x), '') = current_setting('wk.kinds_before'));
select pg_temp.chk('a second apply adds nothing', (select count(*) from public.work_kinds) = 5
  and (select count(*) from pg_constraint where conrelid = 'public.tasks'::regclass and conname like 'tasks_work_kind%') = 1);
select pg_temp.chk('types_write is admin only', (select qual = 'is_admin()' and with_check = 'is_admin()' from pg_policies where schemaname = 'public' and tablename = 'task_types' and policyname = 'types_write'));
select pg_temp.chk('ar_key ignores hamza, taa marbuta, alef maqsura and spaces', public.ar_key(' مراجعة  إنشائيه ') = public.ar_key('مراجعه انشائية') and public.ar_key('مستشفى') = public.ar_key('مستشفي'));
select pg_temp.chk('paused members see no kinds (app_open policy, if app_pause applied)', to_regprocedure('public.app_open()') is null
  or exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'work_kinds' and policyname = 'app_open' and permissive = 'RESTRICTIVE'));

-- ===== anon =====
set local role anon;
select pg_temp.chk('anon cannot read work_kinds', pg_temp.try('select 1 from public.work_kinds') like '42501|%');
select pg_temp.chk('anon cannot add a kind', pg_temp.try($q$select public.add_work_kind('تجربة')$q$) like '42501|%');
select pg_temp.chk('anon cannot add a type', pg_temp.try($q$select public.add_task_type('نوع تجربة', '[]')$q$) like '42501|%');
reset role;

-- ===== موظف =====
set local role authenticated; select pg_temp.as_user(current_setting('wk.eng'), 'aal1');
select pg_temp.chk('engineer reads the five kinds', pg_temp.cnt('select 1 from public.work_kinds') = 5);
select pg_temp.chk('engineer cannot insert a kind directly', pg_temp.try($q$insert into public.work_kinds(name, grp) values ('تجربة', 'تجربة')$q$) like '42501|%');
select pg_temp.chk('engineer cannot update or delete kinds', pg_temp.try($q$update public.work_kinds set factor = 3$q$) like '42501|%'
  and pg_temp.try($q$delete from public.work_kinds$q$) like '42501|%');
select pg_temp.chk('engineer cannot call add_work_kind', pg_temp.try($q$select public.add_work_kind('تدقيق')$q$) like '42501|%');
select pg_temp.chk('engineer cannot call add_task_type', pg_temp.try($q$select public.add_task_type('نوع من موظف', '[{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1}]')$q$) like '42501|%');
select pg_temp.chk('engineer cannot insert a task type directly', pg_temp.try($q$insert into public.task_types(name, weight, duration) values ('نوع مباشر', 1, 1)$q$) like '42501|%');
select pg_temp.try($q$update public.task_types set weight = 99 where name = current_setting('wk.type')$q$);
select pg_temp.chk('engineer update on task_types changes nothing', (select weight from public.task_types where name = current_setting('wk.type')) <> 99);
select pg_temp.chk('engineer adds a task with an old kind', pg_temp.try(format($q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level, work_kind)
  values (%L, %L, 'اختبار قديم', %L, 'وصف', current_date, 3, 'مراجعة فنية')$q$, current_setting('wk.eng'), current_setting('wk.unit'), current_setting('wk.type'))) = 'ok');
select pg_temp.chk('engineer adds a task with no kind (null still allowed)', pg_temp.try(format($q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level, work_kind)
  values (%L, %L, 'اختبار فاضي', %L, 'وصف', current_date, 3, null)$q$, current_setting('wk.eng'), current_setting('wk.unit'), current_setting('wk.type'))) = 'ok');
select pg_temp.chk('unknown kind rejected on insert', pg_temp.try(format($q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level, work_kind)
  values (%L, %L, 'اختبار غلط', %L, 'وصف', current_date, 3, 'نوع مو موجود')$q$, current_setting('wk.eng'), current_setting('wk.unit'), current_setting('wk.type'))) like '23503|%');
select pg_temp.chk('unknown kind rejected on update', pg_temp.try($q$update public.tasks set work_kind = 'مراجعه فنيه' where project = 'اختبار قديم'$q$) like '23503|%');

-- ===== مشرف =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('wk.viewer'), 'aal1');
select pg_temp.chk('supervisor reads kinds', current_setting('wk.viewer') = '' or pg_temp.cnt('select 1 from public.work_kinds') = 5);
select pg_temp.chk('supervisor cannot add a kind', current_setting('wk.viewer') = '' or pg_temp.try($q$select public.add_work_kind('تدقيق')$q$) like '42501|%');

-- ===== مدير فريق مو أدمن (نحول الموظف الثاني مدير داخل المعاملة) =====
reset role; select set_config('request.jwt.claims', '', true);
select set_config('wk.mgr', coalesce((select p.id::text from public.profiles p join auth.users u on u.id = p.id where p.role = 'engineer' and not p.placeholder
  and p.id::text <> current_setting('wk.eng') and not exists (select 1 from public.admin_emails a where lower(a.email) = lower(p.email)) order by p.created_at limit 1), ''), true);
update public.profiles set role = 'manager' where id::text = current_setting('wk.mgr');
set local role authenticated; select pg_temp.as_user(current_setting('wk.mgr'), 'aal1');
select pg_temp.chk('team manager (not admin) cannot add a kind or a type', current_setting('wk.mgr') = '' or (pg_temp.try($q$select public.add_work_kind('تدقيق')$q$) like '42501|%'
  and pg_temp.try($q$select public.add_task_type('نوع من مدير', '[{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1}]')$q$) like '42501|%'
  and pg_temp.try($q$insert into public.task_types(name, weight, duration) values ('نوع مدير مباشر', 1, 1)$q$) like '42501|%'));

-- ===== الأدمن بدون الخطوة الثانية =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('wk.admin'), 'aal1');
select pg_temp.chk('admin without the second step is refused (only if he has two-step)', not current_setting('wk.mfa')::boolean
  or pg_temp.try($q$select public.add_work_kind('تدقيق')$q$) like '42501|%', 'mfa=' || current_setting('wk.mfa'));

-- ===== الأدمن يضيف =====
select pg_temp.as_user(current_setting('wk.admin'));
select pg_temp.chk('admin adds a stand-alone kind', (public.add_work_kind('  تدقيق   ميداني ') ->> 'grp') = 'تدقيق ميداني');
select pg_temp.chk('stand-alone kind saved trimmed with factor 1 and the next sort', (select factor = 1 and sort = 6 and created_by::text = current_setting('wk.admin') from public.work_kinds where name = 'تدقيق ميداني'));
select pg_temp.chk('admin adds a review class with a factor', (public.add_work_kind('مراجعة قانونية', 'مراجعة', 1.25) ->> 'factor')::numeric = 1.25);
select pg_temp.chk('near duplicate refused (hamza, taa marbuta, spaces)', pg_temp.try($q$select public.add_work_kind('مراجعه  قانونيه')$q$) like '23505|%');
select pg_temp.chk('unknown group refused', pg_temp.try($q$select public.add_work_kind('تصميم أولي', 'تصميم')$q$) like '22023|%');
select pg_temp.chk('factor out of range refused', pg_temp.try($q$select public.add_work_kind('تصميم أولي', null, 5)$q$) like '22023|%');
select pg_temp.chk('too short a name refused', pg_temp.try($q$select public.add_work_kind('ت')$q$) like '22023|%');
select pg_temp.chk('admin adds a task type with his own weights',
  (public.add_task_type(' إعداد  دليل إجراءات ', '[{"w":1,"d":2,"h":"صفحات قليلة"},{"w":2,"d":3,"h":""},{"w":3.5,"d":5,"h":"دليل عادي"},{"w":5,"d":7},{"w":7,"d":10,"h":"دليل شامل"}]') ->> 'weight')::numeric = 3.5);
select pg_temp.chk('type weight and duration are the middle size, five levels kept, active, before أخرى',
  (select weight = 3.5 and duration = 5 and active and jsonb_array_length(levels) = 5 and levels -> 4 ->> 'h' = 'دليل شامل' and levels -> 3 ->> 'h' = ''
     and sort = (select max(sort) from public.task_types where name not like 'أخرى%' and name <> 'إعداد دليل إجراءات') + 1
   from public.task_types where name = 'إعداد دليل إجراءات'));
select pg_temp.chk('duplicate type refused', pg_temp.try($q$select public.add_task_type('اعداد دليل اجراءات', '[{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1}]')$q$) like '23505|%');
select pg_temp.chk('four sizes refused', pg_temp.try($q$select public.add_task_type('نوع ناقص', '[{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1}]')$q$) like '22023|%');
select pg_temp.chk('falling weights refused', pg_temp.try($q$select public.add_task_type('نوع نازل', '[{"w":3,"d":1},{"w":2,"d":1},{"w":3,"d":1},{"w":4,"d":1},{"w":5,"d":1}]')$q$) like '22023|%');
select pg_temp.chk('bad duration refused', pg_temp.try($q$select public.add_task_type('نوع مدة غلط', '[{"w":1,"d":0},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1},{"w":1,"d":1}]')$q$) like '22023|%'
  and pg_temp.try($q$select public.add_task_type('نوع مدة كسر', '[{"w":1,"d":1.5},{"w":1,"d":2},{"w":1,"d":2},{"w":1,"d":2},{"w":1,"d":2}]')$q$) like '22023|%');
select pg_temp.chk('admin still edits types directly (weights page)', pg_temp.try($q$update public.task_types set active = true where name = 'إعداد دليل إجراءات'$q$) = 'ok');

-- ===== الموظف يستخدم الجديد =====
reset role; set local role authenticated; select pg_temp.as_user(current_setting('wk.eng'), 'aal1');
select pg_temp.chk('engineer reads the new kinds and type', pg_temp.cnt('select 1 from public.work_kinds') = 7 and pg_temp.cnt($q$select 1 from public.task_types where name = 'إعداد دليل إجراءات'$q$) = 1);
select pg_temp.chk('engineer adds a task with the new kind and type', pg_temp.try(format($q$insert into public.tasks(user_id, unit, project, type_name, description, received_date, level, work_kind)
  values (%L, %L, 'اختبار جديد', 'إعداد دليل إجراءات', 'وصف', current_date, 2, 'تدقيق ميداني')$q$, current_setting('wk.eng'), current_setting('wk.unit'))) = 'ok');
select set_config('wk.mv', pg_temp.try($q$update public.tasks set work_kind = 'مراجعة قانونية' where project = 'اختبار قديم'$q$), true);
select pg_temp.chk('engineer moves a task to the new review class', current_setting('wk.mv') = 'ok'
  and (select work_kind from public.tasks where project = 'اختبار قديم') = 'مراجعة قانونية', current_setting('wk.mv'));

-- ===== حذف نوع مستخدم مرفوض حتى من صاحب القاعدة =====
reset role; select set_config('request.jwt.claims', '', true);
select pg_temp.chk('a kind in use cannot be deleted', pg_temp.try($q$delete from public.work_kinds where name = 'تدقيق ميداني'$q$) like '23503|%');

-- ===== البرنامج موقف: الموظف ما يشوف الأنواع، والأدمن يشوفها =====
do $$ begin if to_regclass('public.app_state') is not null then update public.app_state set paused = true where id; end if; end $$;
set local role authenticated; select pg_temp.as_user(current_setting('wk.eng'), 'aal1');
select pg_temp.chk('engineer sees no kinds while paused', to_regclass('public.app_state') is null or pg_temp.cnt('select 1 from public.work_kinds') = 0);
reset role; set local role authenticated; select pg_temp.as_user(current_setting('wk.admin'));
select pg_temp.chk('admin sees kinds while paused', pg_temp.cnt('select 1 from public.work_kinds') = 7);
reset role;

do $t$ begin raise exception 'RESULT work_kinds: % checks, % failed%', current_setting('wk.n'), current_setting('wk.f'), current_setting('wk.out'); end $t$;
