update public.ui_bundles set status = 'published', published_at = now() where version = '1.9.91'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.91' and path = 'index.html') = '665390af1212036105ba0ab310021a1c'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.91' and path = 'brand.js') = '599624d7d677326de0b7a5a4b99d7f8d'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.91' and path = 'i18n_en.js') = '88a734257a802ef0dceaecc05d907e02'
and (select count(distinct path) from public.ui_files where version = '1.9.91') = (select count(distinct path) from public.ui_files where version = '1.9.90') + 0
returning version, status;
