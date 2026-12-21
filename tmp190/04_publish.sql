update public.ui_bundles set status = 'published', published_at = now() where version = '1.9.90'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'index.html') = '45c7e274d5281e0578a3c976f79aef08'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'app.js') = 'd9475681e9615664406188e5234e0cda'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'xl.js') = '42a4b495e0c90e54ce729577d5915fdb'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'voice.js') = '7b657b346ee77d38075a935776fee644'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'tour.js') = '878e3306829789873f5ff46a89c3af10'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'ext.js') = '29c07b2a0b9bee87cfc8cebed05bf440'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'brand.js') = '611c4dbee826dafc87632b24ff35bba5'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'i18n_en.js') = 'bfea92bea8b7324927c9936946e013d5'
and (select md5(string_agg(data, '' order by part)) from public.ui_files where version = '1.9.90' and path = 'fx.css') = '6af0fbd87ae9e0221921d3f9ec577f69'
and (select count(distinct path) from public.ui_files where version = '1.9.90') = (select count(distinct path) from public.ui_files where version = '1.9.89') + 0
returning version, status;
