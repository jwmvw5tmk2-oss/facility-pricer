select path, count(*) parts, md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.92' group by path order by path;
