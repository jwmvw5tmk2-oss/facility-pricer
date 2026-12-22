update public.ui_bundles set status = 'published', published_at = now() where version = '1.9.92'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.92' and path = 'index.html') = 'eac2be2b8af50d9d955edf22fd9b0f58'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.92' and path = 'app.js') = '16795fa030d693e428b169b48e0c3126'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.92' and path = 'xl.js') = '93738d342da4fd559c582770ed8e0c0f'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.92' and path = 'i18n_en.js') = '405ba4e9beb3fa91087f8ac40a05ad96'
and (select count(distinct path) from public.ui_files where version = '1.9.92') = (select count(distinct path) from public.ui_files where version = '1.9.91') + 0
returning version, status;
