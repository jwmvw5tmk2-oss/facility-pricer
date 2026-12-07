-- اختبار task_types_dec7.sql في معاملة ترجع كلها: ما يتحفظ شي. النتيجة تطلع في رسالة الخطأ RESULT في الآخر.
-- شغله كامل في محرر SQL قبل ملف التطبيق. لازم تطلع RESULT ok، وأي FAIL معناه لا تطبق.
begin;
create temp table _before on commit drop as
  select count(*) as n, md5(coalesce(string_agg(t::text, '|' order by t.id), '')) as h from public.tasks t;
create temp table _types_before on commit drop as select name from public.task_types;

-- ======== ملف التطبيق بالحرف ========
-- طلب المالك 7 ديسمبر 2026: نوعين مهمة جديدين، وتصنيف مراجعة ثالث (مراجعة شاملة) وزنه أعلى
-- 1. إدخال بيانات إنجاز موظف: إدخال مهام موظف في رصد نيابة عنه من تقريره أو ملفه
-- 2. تحديث منصة رصد: ميزة أو إصلاح أو تصحيح بيانات في المنصة مع الاختبار والنشر
-- 3. مراجعة شاملة: لغوية وفنية مع بعض. الوزن الأعلى يتحسب في التطبيق (المعامل FULL_REVIEW_X في app.js)،
--    والسيرفر بس يقبل القيمة الجديدة في نوع العمل. ما يتغير أي مهمة موجودة.
-- الملف بدون begin و commit عشان ينحط كما هو داخل ملف الاختبار task_types_dec7_test.sql. محرر SQL يشغله كله في معاملة وحدة.
-- يتشغل أكثر من مرة بدون ضرر.

create schema if not exists backup;
create table if not exists backup.task_types_20261207_types as select * from public.task_types;
alter table backup.task_types_20261207_types enable row level security;

-- نوع العمل: القيد القديم يقبل أربع قيم بس، نشيله ونرجعه بالخمس. أي قيد تحقق ثاني على نوع العمل بنفس القائمة يتشال كمان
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
alter table public.tasks add constraint tasks_work_kind_chk
  check (work_kind is null or work_kind in ('إعداد', 'مراجعة لغوية', 'مراجعة فنية', 'مراجعة شاملة', 'تطوير'));

-- العداد يمكن يكون ورا أعلى رقم لو انضافت أنواع قبل كدا بأرقام صريحة
select setval(pg_get_serial_sequence('public.task_types', 'id'), (select max(id) from public.task_types));

-- النوعين الجديدين: المستوى المتوسط هو وزن النوع ومدته، والأحجام على نفس سلم الأنواع اللي قبل
insert into public.task_types(name, weight, duration, example, sort, active, levels)
select v.name, v.w, v.d, v.ex,
  coalesce((select max(sort) from public.task_types where name not like 'أخرى%'), 0) + v.o, true, v.l::jsonb
from (values
  ('إدخال بيانات إنجاز موظف', 1.5, 2, 'إدخال مهام موظف في رصد نيابة عنه من تقريره أو ملفه، مع التواريخ والأحجام', 1,
   '[{"w": 0.5, "d": 1, "h": "مهام قليلة من تقرير جاهز"}, {"w": 1, "d": 1, "h": "تقرير أسبوعي لموظف واحد"}, {"w": 1.5, "d": 2, "h": "عدة تقارير أو قرابة 20 مهمة"}, {"w": 2.5, "d": 3, "h": "سجل أشهر يحتاج استخراج التواريخ"}, {"w": 3.5, "d": 5, "h": "سجل كامل لعدة موظفين مع التدقيق"}]'),
  ('تحديث منصة رصد', 3, 4, 'إضافة ميزة أو إصلاح أو تصحيح بيانات في منصة رصد مع الاختبار والنشر', 2,
   '[{"w": 1, "d": 1, "h": "إصلاح بسيط أو تصحيح بيانات"}, {"w": 2, "d": 2, "h": "تعديل واجهة أو عدة إصلاحات"}, {"w": 3, "d": 4, "h": "ميزة جديدة مع الاختبار والنشر"}, {"w": 4.5, "d": 6, "h": "عدة ميزات أو تعديل في قاعدة البيانات"}, {"w": 6.5, "d": 9, "h": "تحديث كبير أو إصدار برنامج جديد"}]')
) as v(name, w, d, ex, o, l)
where not exists (select 1 from public.task_types t where t.name = v.name)
order by v.o
on conflict (name) do nothing;

-- للتأكد بعد التشغيل
select id, name, weight, duration, sort, active, jsonb_array_length(levels) as levels from public.task_types where name in ('إدخال بيانات إنجاز موظف', 'تحديث منصة رصد')
union all
select null, 'قيد نوع العمل: ' || pg_get_constraintdef(oid), null, null, null, null, null from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_chk';

-- ======== التحقق ========
-- مرة ثانية عشان نتأكد إنه يتشغل أكثر من مرة بدون تكرار
insert into public.task_types(name, weight, duration, active)
select 'إدخال بيانات إنجاز موظف', 1.5, 2, true where not exists (select 1 from public.task_types where name = 'إدخال بيانات إنجاز موظف')
on conflict (name) do nothing;

create temp table _res(k text, v text) on commit drop;

do $t$
declare a record; b record; cnt int; hh text; nb int; bn int; bh text;
begin
  -- 1. النوعين انضافوا مرة وحدة، والمستوى المتوسط يساوي وزن النوع ومدته
  select * into a from public.task_types where name = 'إدخال بيانات إنجاز موظف';
  select * into b from public.task_types where name = 'تحديث منصة رصد';
  if a.id is null or b.id is null then raise exception 'FAIL types missing'; end if;
  select count(*) into nb from _types_before;
  select x.n, x.h into bn, bh from _before x;
  -- العدد زاد بس بالنوعين اللي ما كانوا موجودين قبل
  if (select count(*) from public.task_types) <> nb + (select count(*) from (values ('إدخال بيانات إنجاز موظف'), ('تحديث منصة رصد')) v(name) where v.name not in (select name from _types_before))
    then raise exception 'FAIL type count'; end if;
  if jsonb_array_length(a.levels) <> 5 or jsonb_array_length(b.levels) <> 5 then raise exception 'FAIL levels length'; end if;
  if (a.levels->2->>'w')::numeric <> a.weight or (a.levels->2->>'d')::numeric <> a.duration then raise exception 'FAIL level 3 of A'; end if;
  if (b.levels->2->>'w')::numeric <> b.weight or (b.levels->2->>'d')::numeric <> b.duration then raise exception 'FAIL level 3 of B'; end if;
  if not a.active or not b.active then raise exception 'FAIL not active'; end if;
  insert into _res values ('types', a.id || ':' || a.weight || '/' || a.duration || ' ' || b.id || ':' || b.weight || '/' || b.duration);

  -- 2. القيد يقبل الخمس قيم ويرفض غيرها
  if not exists (select 1 from pg_constraint where conrelid = 'public.tasks'::regclass and conname = 'tasks_work_kind_chk' and pg_get_constraintdef(oid) like '%مراجعة شاملة%') then raise exception 'FAIL constraint'; end if;
  if (select count(*) from pg_constraint where conrelid = 'public.tasks'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%work_kind%') <> 1 then raise exception 'FAIL extra work_kind constraints'; end if;

  -- 3. المهام الموجودة ما اتغيرت
  select count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) into cnt, hh from public.tasks t;
  if cnt <> bn or hh <> bh then raise exception 'FAIL existing tasks changed'; end if;
  insert into _res values ('tasks untouched', cnt::text);
end $t$;

-- 4. موظف حقيقي (مو أدمن ولا مشاهد) يضيف مهمة بالمراجعة الشاملة بصلاحياته هو (RLS)
create temp table _eng on commit drop as
  select p.id, coalesce((select t.unit from public.tasks t where t.user_id = p.id order by t.received_date desc limit 1), (select u.name from public.units u order by u.name limit 1)) as unit
  from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'engineer' and not coalesce(p.placeholder, false)
    and lower(u.email) not in (select lower(email) from public.admin_emails)
  order by p.full_name limit 1;
select set_config('rasd.eng', (select id::text from _eng), true), set_config('rasd.unit', (select unit from _eng), true), set_config('rasd.res', '', true);

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', current_setting('rasd.eng'), 'role', 'authenticated', 'aal', 'aal2')::text, true);

do $t$
declare nid uuid; ok boolean := false; wk text;
begin
  if auth.uid() is null then raise exception 'FAIL no engineer found'; end if;
  if public.is_admin() then raise exception 'FAIL picked an admin'; end if;
  insert into public.tasks(user_id, unit, project, type_name, description, received_date, work_kind, level)
  values (auth.uid(), current_setting('rasd.unit'), 'اختبار المراجعة الشاملة', 'مراجعة مستخلص', 'اختبار', current_date, 'مراجعة شاملة', 3)
  returning id into nid;
  select work_kind into wk from public.tasks where id = nid;
  if wk is distinct from 'مراجعة شاملة' then raise exception 'FAIL engineer cannot read back the task'; end if;
  perform set_config('rasd.res', 'engineer insert=ok ' || auth.uid(), true);
  -- قيمة غلط تترفض من القيد
  begin
    insert into public.tasks(user_id, unit, project, type_name, description, received_date, work_kind, level)
    values (auth.uid(), current_setting('rasd.unit'), 'اختبار قيمة غلط', 'مراجعة مستخلص', 'اختبار', current_date, 'مراجعة كاملة', 3);
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'FAIL bad work_kind accepted'; end if;
  perform set_config('rasd.res', current_setting('rasd.res') || '; bad kind rejected=ok', true);
  -- المهمة الجديدة تقدر تتعدل لتصنيف ثاني وترجع
  update public.tasks set work_kind = 'مراجعة فنية' where id = nid;
  update public.tasks set work_kind = 'مراجعة شاملة' where id = nid;
  if (select work_kind from public.tasks where id = nid) <> 'مراجعة شاملة' then raise exception 'FAIL update kind'; end if;
end $t$;

reset role;
select set_config('request.jwt.claims', '', true);

do $t$
declare cnt int; hh text; r text; bn int; bh text;
begin
  select x.n, x.h into bn, bh from _before x;
  -- المهام القديمة لسه نفسها بعد إضافة الموظف (كل شي غير مهمة الاختبار)
  select count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) into cnt, hh from public.tasks t where t.project <> 'اختبار المراجعة الشاملة';
  if cnt <> bn or hh <> bh then raise exception 'FAIL existing tasks changed after insert'; end if;
  if (select count(*) from public.tasks where project = 'اختبار المراجعة الشاملة') <> 1 then raise exception 'FAIL test task count'; end if;
  select string_agg(k || '=' || v, '; ') || '; ' || current_setting('rasd.res') into r from _res;
  raise exception 'RESULT ok: %', r;
end $t$;
