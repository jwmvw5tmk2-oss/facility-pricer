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
