setTimeout(() => {
  CFG = { supabaseUrl: 'x', web: true }; session = { user: { id: 'u1' }, access_token: 'x' };
  S.settings = { theme: 'dark', extra: {} };
  S.me = { id: 'u1', role: 'manager', full_name: 'م. ولاء علي' }; S.isAdmin = true;
  S.profiles = [S.me, { id: 'u2', role: 'engineer', full_name: 'أ. معيض الحربي' }, { id: 'u3', role: 'engineer', full_name: 'د. سوسن خير' }];
  S.types = [{ name: 'إعداد تقرير فني', weight: 3, duration: 3 }, { name: 'مراجعة مستخلص', weight: 2, duration: 2 }];
  S.units = [{ name: 'وحدة الدراسات والتصاميم' }];
  const T = (id, u, ty, k, r, d) => ({ id, user_id: u, unit: 'وحدة الدراسات والتصاميم', project: 'مشروع ' + id, type_name: ty, work_kind: k, description: 'وصف', received_date: r, done_date: d });
  S.tasks = [T('a', 'u1', 'إعداد تقرير فني', 'إعداد', '2026-11-29', '2026-12-01'), T('b', 'u2', 'مراجعة مستخلص', 'مراجعة فنية', '2026-11-30', null), T('c', 'u3', 'مراجعة مستخلص', 'مراجعة لغوية', '2026-12-01', null), T('d', 'u2', 'إعداد تقرير فني', null, '2026-11-30', null)];
  computeAll(); S.page = 'dash'; render(); window.__ok = 'rendered';
}, 1500);
