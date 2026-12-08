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
