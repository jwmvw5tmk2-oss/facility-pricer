update public.ui_bundles set status = 'published', published_at = now() where version = '1.9.93'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.93' and path = 'index.html') = 'd1a364183052175780ee3d3202c64ed2'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.93' and path = 'app.js') = 'cb02e881284188fa39366c6e97b727ad'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.93' and path = 'live.js') = 'a52b8cfbfd946231b32b3185f005383e'
and (select count(distinct path) from public.ui_files where version = '1.9.93') = (select count(distinct path) from public.ui_files where version = '1.9.92') + 0
returning version, status;
