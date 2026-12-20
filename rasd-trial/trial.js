// رصد التجريبي: العداد في الشريط فوق، وشاشة نهاية التجربة، ومتابعة حالتها من القاعدة.
// القفل الحقيقي في القاعدة (trial_ws ترجع null بعد النهاية، فما في بيانات ولا كتابة ولا صوت). هنا الشكل بس.
(() => {
  const T = window.RASD_TRIAL;
  if (!T || T.ui) return;
  T.ui = true;
  const C = T.contact || {};
  const real = v => typeof v === 'string' && v && !/^__/.test(v);
  const en = () => document.documentElement.lang === 'en';
  const L = (ar, e) => en() ? e : ar;
  const escH = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---------- الشكل (يمشي مع ألوان كل ثيم) ----------
  const st = document.createElement('style');
  st.textContent = `
.trial-pill{display:inline-flex;align-items:center;gap:6px;margin-inline-start:10px;padding:4px 11px;border-radius:999px;font-size:12px;line-height:1.5;white-space:nowrap;cursor:pointer;
  border:1px solid var(--line2);background:var(--panel);color:var(--muted);font-variant-numeric:tabular-nums;user-select:none}
.trial-pill b{color:var(--text);font-weight:600}
.trial-pill .dot{width:7px;height:7px;border-radius:50%;background:var(--neon);box-shadow:0 0 8px var(--neon)}
.trial-pill.warn .dot{background:var(--near,#ffb020);box-shadow:0 0 8px var(--near,#ffb020)}
.trial-pill.last{border-color:var(--late,#ff4d6d)}
.trial-pill.last .dot{background:var(--late,#ff4d6d);box-shadow:0 0 8px var(--late,#ff4d6d)}
@media (max-width:760px){.trial-pill{margin-inline-start:6px;padding:3px 8px;font-size:11px}.trial-pill .lbl{display:none}}
.trial-end{position:fixed;inset:0;z-index:95;background:var(--bg);overflow:auto}
.trial-end .auth{min-height:100vh;height:auto;padding:24px 16px;box-sizing:border-box}
.trial-end .auth>.box{width:min(520px,100%);box-sizing:border-box;text-align:center}
.trial-end .logo img{width:84px;height:84px;border-radius:22px;box-shadow:0 0 30px var(--line2)}
.trial-end h1{font-size:23px}
.trial-end .lead{color:var(--text);font-size:15px;line-height:1.9;margin:6px 0 4px}
.trial-end .sub{color:var(--muted);font-size:13.5px;line-height:1.9;margin:0 0 14px}
.trial-end ul{list-style:none;margin:0 0 16px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;text-align:start;background:var(--panel)}
.trial-end li{position:relative;padding:5px 18px 5px 0;font-size:13.5px;line-height:1.7;color:var(--text)}
[dir=ltr] .trial-end li{padding:5px 0 5px 18px}
.trial-end li::before{content:"";position:absolute;inset-inline-start:2px;top:13px;width:7px;height:7px;border-radius:2px;transform:rotate(45deg);background:var(--neon)}
.trial-end .price{font-weight:600;margin:0 0 12px}
.trial-end .acts{display:flex;flex-direction:column;gap:10px}
.trial-end .acts .btn{justify-content:center;width:100%;padding:12px 16px;font-size:15px;text-decoration:none;box-sizing:border-box}
.trial-end .nw{white-space:nowrap}
.trial-end .foot-note{margin-top:16px;font-size:12px;color:var(--dim)}
.trial-end .reg{display:flex;flex-direction:column;gap:10px;text-align:start;margin:6px 0 4px}
.trial-end .reg label{display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--muted)}
.trial-end .reg input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid var(--line2);border-radius:12px;background:var(--panel);color:var(--text);font:inherit;font-size:15px}
.trial-end .reg input:focus{outline:2px solid var(--neon);outline-offset:1px}
.trial-end .reg .err{min-height:20px;margin:0;font-size:13px;color:#e5484d}
.trial-end .reg .btn{justify-content:center;width:100%;padding:12px 16px;font-size:15px;box-sizing:border-box}
.trial-info p{line-height:1.9}
/* شعارات جهات فريق رصد ما تطلع في التجربة، مكانها بطاقة الضيف وجهته */
body.rasd-trial .side .client>img,body.rasd-trial .side .maker{display:none!important}
/* بطاقة مفتاح الفريق في إعدادات الصوت ما تخص الضيف */
body.rasd-trial .vc-setcard{display:none!important}
.trial-for{display:flex;align-items:center;gap:10px;margin:2px 0 0;padding:10px 12px;border:1px solid var(--line2);border-radius:14px;background:var(--panel);text-align:start}
.trial-for .mono{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:700;font-size:15px;color:var(--bg);background:linear-gradient(135deg,var(--neon),var(--neon2));box-shadow:0 0 14px var(--line2)}
.trial-for small{display:block;color:var(--muted);font-size:11px;line-height:1.5}
/* شعار جهة الضيف من القاعدة كما هو (الملف الرسمي أبيض على شفاف، فنحط تحته الكحلي اللي في صفحته الرسمية)، والصندوق يعرض الرمز اللي في نصه بس */
.trial-for .logo{flex:none;width:46px;height:46px;border-radius:12px;background-color:#2c3987;background-repeat:no-repeat;background-size:350%;background-position:50% 16%;box-shadow:0 0 0 1px var(--line2)}
.trial-for .sub{display:block;color:var(--muted);font-size:11px;line-height:1.5}
/* لـ ما تنزل لحالها في سطر: مخصصة لـ دايما مع بعض */
.trial-for .nw{white-space:nowrap}
.trial-for b{display:block;color:var(--text);font-size:13px;line-height:1.5}
.trial-for .org{color:var(--neon);font-size:12px;line-height:1.5}
/* بعض الثيمات (النجدي ونسيج) تغير --text داخل الشريط الجانبي لونه فاتح، والبطاقة خلفيتها --panel الفاتحة من الصفحة،
   فناخذ ألوان النص من مستوى الصفحة (تنحسب عند body وتنورث كما هي) عشان تمشي مع خلفية البطاقة في كل ثيم */
body{--tf-text:var(--text);--tf-muted:var(--muted);--tf-neon:var(--neon);--tf-panel:var(--panel)}
.side .trial-for{background:var(--tf-panel);color:var(--tf-text)}
.side .trial-for b{color:var(--tf-text)}
.side .trial-for small,.side .trial-for .sub{color:var(--tf-muted)}
.side .trial-for .org{color:var(--tf-neon)}
/* البطاقة بعرض الشريط كله: الشعار جنب السطر الأول بس، والاسم والجهة والتجمع تحت بعرض البطاقة كاملة عشان كل سطر يجي في سطر واحد */
body.rasd-trial .side .client{padding-inline:0;margin-inline:0;width:auto;align-self:stretch}
.side .trial-for{display:grid;grid-template-columns:38px minmax(0,1fr);column-gap:9px;row-gap:1px;align-items:center;width:100%;box-sizing:border-box;padding:10px 11px}
.side .trial-for>span:not(.logo):not(.mono){display:contents}
.side .trial-for .logo,.side .trial-for .mono{grid-column:1;grid-row:1;width:38px;height:38px;border-radius:10px}
.side .trial-for small{grid-column:2;grid-row:1}
.side .trial-for b,.side .trial-for .org,.side .trial-for .sub{grid-column:1/-1;display:block}
.side .trial-for b{margin-top:5px}
`;
  document.head.appendChild(st);

  // ---------- الوقت ----------
  const nowMs = () => Date.now() + (T.offset || 0);
  const endMs = () => T.expires_at ? Date.parse(T.expires_at) : 0;
  const leftMs = () => Math.max(0, endMs() - nowMs());
  const two = n => String(n).padStart(2, '0');
  function leftText() {
    const s = Math.ceil(leftMs() / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    if (s <= 600) return `${Math.floor(s / 60)}:${two(s % 60)}`;
    if (h < 1) return L(`${m} دقيقة`, `${m} min`);
    // أكثر من يوم: أيام وساعات (رابط الأسبوع)
    if (h >= 24) {
      const d = Math.floor(h / 24), hh = h % 24;
      const dAr = d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? `${d} أيام` : `${d} يوم`;
      const hAr = hh === 0 ? '' : hh === 1 ? ' وساعة' : hh === 2 ? ' وساعتين' : hh <= 10 ? ` و${hh} ساعات` : ` و${hh} ساعة`;
      return L(dAr + hAr, `${d}d ${hh}h`);
    }
    return `${h}:${two(m)}`;
  }
  const endWhen = () => {
    try { return new Date(endMs()).toLocaleString(en() ? 'en-GB' : 'ar-SA-u-nu-latn-ca-gregory', { weekday: 'long', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'long' }); }
    catch (e) { return new Date(endMs()).toLocaleString(); }
  };

  // ---------- التواصل للاشتراك ----------
  function contactLinks() {
    const out = [];
    if (real(C.whatsapp)) {
      const n = C.whatsapp.replace(/\D/g, '');
      const msg = encodeURIComponent('السلام عليكم، جربت النسخة التجريبية من منصة رصد وحاب أعرف تفاصيل الاشتراك.');
      out.push(`<a class="btn primary" href="https://wa.me/${n}?text=${msg}" target="_blank" rel="noopener">${L('تواصل معنا للاشتراك عبر واتساب', 'Contact us on WhatsApp to subscribe')}</a>`);
    }
    if (real(C.email)) {
      const sub = encodeURIComponent('الاشتراك في منصة رصد');
      out.push(`<a class="btn ${out.length ? 'ghost' : 'primary'}" href="mailto:${escH(C.email)}?subject=${sub}">${L('راسلنا على الإيميل', 'Email us')} ${escH(C.email)}</a>`);
    }
    return out.join('');
  }

  // ---------- الشارة في الشريط فوق ----------
  function pillHtml() {
    const ms = leftMs(), cls = ms <= 3600e3 ? (ms <= 600e3 ? 'last' : 'warn') : '';
    return { cls, html: `<span class="dot"></span><span class="lbl">${L('نسخة تجريبية', 'Trial')}</span><span>${L('باقي', 'left')} <b>${leftText()}</b></span>` };
  }
  function paintPill() {
    if (T.state !== 'active') return;
    const top = document.querySelector('#root .top');
    if (!top) return;
    let p = document.getElementById('trialPill');
    if (!p || !top.contains(p)) {
      p = document.createElement('span'); p.id = 'trialPill'; p.className = 'trial-pill'; p.setAttribute('role', 'button'); p.tabIndex = 0;
      p.title = L('الوقت الباقي في النسخة التجريبية', 'Time left in the trial');
      p.onclick = info; p.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); info(); } };
      const d = top.querySelector('.date'); if (d) d.after(p); else top.prepend(p);
    }
    paintFor();
    const x = pillHtml();
    p.className = 'trial-pill ' + x.cls;
    if (p.innerHTML !== x.html) p.innerHTML = x.html;
  }
  // بطاقة التجربة المخصصة في القائمة الجانبية (مكان شعارات الجهات)
  function initials(t) {
    const w = String(t || '').replace(/^(مستشفى|مدينة|مجمع|مركز|شركة|جامعة|ال)\s*/, '').split(/\s+/).filter(x => x && !/^(و|في|لل|ال)$/.test(x));
    const a = w.slice(0, 2).map(x => x.replace(/^ال/, '').charAt(0)).join(' ');
    return a || 'ر';
  }
  // مدة التجربة من القاعدة (يوم عادة، وممكن أطول لو الرابط اتعمل كذا)
  function spanAr() {
    const h = T.activated_at && T.expires_at ? (new Date(T.expires_at) - new Date(T.activated_at)) / 3.6e6 : 24;
    const d = Math.round(h / 24);
    if (!(h > 0) || h < 20) return h >= 1 ? `${Math.round(h)} ساعة` : 'أقل من ساعة';
    if (d <= 1) return 'يوم واحد';
    if (d === 2) return 'يومين';
    if (d === 7) return 'أسبوع';
    if (d === 14) return 'أسبوعين';
    return d <= 10 ? `${d} أيام` : `${d} يوم`;
  }
  function spanEn() {
    const h = T.activated_at && T.expires_at ? (new Date(T.expires_at) - new Date(T.activated_at)) / 3.6e6 : 24;
    const d = Math.round(h / 24);
    if (!(h > 0) || h < 20) return h >= 1 ? `${Math.round(h)} hours` : 'less than an hour';
    if (d <= 1) return 'one day';
    if (d === 7) return 'one week';
    if (d === 14) return 'two weeks';
    return `${d} days`;
  }
  function hello() {
    const g = T.guest && T.guest !== 'ضيف رصد' ? escH(T.guest) : '';
    return g ? L(`أهلا ${g}.`, `Welcome ${g}.`) : L('أهلا بك.', 'Welcome.');
  }
  function paintFor() {
    if (T.state !== 'active') return;
    const side = document.querySelector('#root .side .client');
    if (!side || side.querySelector('.trial-for')) return;
    document.body.classList.add('rasd-trial');
    const guest = T.guest && T.guest !== 'ضيف رصد' ? T.guest : '';
    const el = document.createElement('div'); el.className = 'trial-for';
    const logo = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(T.logo || '') ? T.logo : '';
    if (logo || T.orgSub) el.title = L('اسم الجهة وشعارها لتخصيص التجربة لك بس، وما يعني أي ارتباط أو شراكة مع منصة رصد.', 'The organisation name and logo only personalise your trial; they do not mean any link or partnership with Rasd.');
    el.innerHTML = `${logo ? `<span class="logo" role="img" aria-label="${escH(T.orgSub || T.org)}" style="background-image:url('${logo}')"></span>` : `<span class="mono">${escH(initials(T.org || guest || 'رصد'))}</span>`}<span><small>${L('نسخة تجريبية <span class="nw">مخصصة لـ</span>', 'A trial <span class="nw">made for</span>')}</small>${guest ? `<b>${escH(guest)}</b>` : ''}${T.org ? `<span class="org">${escH(T.org)}</span>` : ''}${T.orgSub ? `<span class="sub">${escH(T.orgSub)}</span>` : ''}${!guest && !T.org ? `<b>${L('ضيف رصد', 'Rasd guest')}</b>` : ''}</span>`;
    side.appendChild(el);
  }
  function info() {
    if (typeof modal !== 'function') return;
    const links = contactLinks();
    modal(`<h2><span>${L('النسخة التجريبية', 'Trial version')}</span></h2>
      <div class="trial-info"><p>${hello()} ${L('هذي نسخة تجريبية من منصة رصد مخصصة لك' + (T.org ? ' في ' + escH(T.org) : '') + '، مفتوحة بكل خصائصها ومعها المساعد الصوتي لمدة ' + spanAr() + '.', 'This Rasd trial was made for you' + (T.org ? ' at ' + escH(T.org) : '') + ', open with every feature, including the voice assistant, for ' + spanEn() + '.')}</p>
      <p>${L('تنتهي التجربة', 'The trial ends')} <b>${escH(endWhen())}</b> (${L('باقي', 'left')} ${leftText()}).</p>
      <p>${L('البيانات اللي تشوفها بيانات افتراضية للتجربة، وتقدر تضيف وتعدل وتحذف براحتك.', 'The data you see is sample data for the trial. Feel free to add, edit and delete.')}</p>
      <p>${L('منصة رصد اشتراك مدفوع. للاشتراك بعد التجربة تواصل معنا.', 'Rasd is a paid subscription. Contact us to subscribe after the trial.')}</p>
      ${T.org ? `<p class="hint">${L('اسم الجهة' + (T.logo ? ' وشعارها' : '') + ' هنا لتخصيص التجربة لك بس، وما يعني أي ارتباط أو شراكة بين الجهة ومنصة رصد.', 'The organisation name' + (T.logo ? ' and logo are' : ' is') + ' shown only to personalise your trial; it does not mean any link or partnership between the organisation and Rasd.')}</p>` : ''}</div>
      <div class="foot"><span class="grow"></span>${links ? `<span class="row" style="gap:8px">${links.replace(/btn primary/g, 'btn ghost')}</span>` : ''}<button type="button" class="btn primary" data-x>${L('تمام', 'OK')}</button></div>`,
      (bg, close) => { bg.querySelector('[data-x]').onclick = close; });
  }

  // ---------- شاشة نهاية التجربة ----------
  function themeFromSettings() {
    // لما التطبيق ما اتحمل (التجربة انتهت قبل الفتح) نطبق الثيم المحفوظ بنفس طريقة applyTheme
    if (typeof applyTheme === 'function') return;
    let th = 'dark';
    try { th = (JSON.parse(localStorage.getItem('rasd_settings') || '{}') || {}).theme || 'najd'; } catch (e) { }
    if (th === 'light') th = 'sdrpy1';
    const b = document.body, brand = ['sdrpy1', 'sdrpy2', 'sdrpy3'];
    b.classList.toggle('light', ['najd', 'sdrpy1', 'sdrpy3'].includes(th));
    b.classList.toggle('sdr', th === 'sdr'); b.classList.toggle('najd', th === 'najd');
    b.classList.toggle('sdrpy', brand.includes(th)); brand.forEach(k => b.classList.toggle(k, th === k));
  }
  function screen(kind) {
    themeFromSettings();
    let el = document.getElementById('trialEnd');
    if (!el) { el = document.createElement('div'); el.id = 'trialEnd'; el.className = 'trial-end'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
    const links = contactLinks();
    const logo = `<div class="logo"><img src="icon-192.png" alt=""><h1>${kind === 'ended' ? L('انتهت الفترة التجريبية', 'Your trial has ended') : L('رابط التجربة', 'Trial link')}</h1></div>`;
    let body;
    if (kind === 'register') {
      // أول فتح للرابط: الاسم والإيميل أو الجوال، وبعدها الرابط ينربط بهذا الجهاز (الساعة تبدأ بعد التسجيل)
      const g = T.guest && T.guest !== 'ضيف رصد' ? T.guest : '';
      body = `<p class="lead">${g ? L(`أهلا ${escH(g)}، هذا الرابط شخصي لك.`, `Welcome ${escH(g)}, this link is personal to you.`) : L('أهلا، هذا الرابط شخصي لك.', 'Welcome, this link is personal to you.')}</p>
        <p class="sub">${L('سجل اسمك وإيميلك أو جوالك مرة وحدة، وبعدها يرتبط الرابط بهذا الجهاز ويفتح لك مباشرة. ما ينفتح من أي جهاز ثاني.', 'Enter your name and email or mobile once. The link is then tied to this device and opens straight away. It will not open on any other device.')}</p>
        <form class="reg" id="trialReg" novalidate>
          <label>${L('الاسم', 'Name')}<input id="trialRegName" name="name" autocomplete="name" maxlength="80" required value="${escH(g)}"></label>
          <label>${L('الإيميل أو الجوال', 'Email or mobile')}<input id="trialRegContact" name="contact" autocomplete="email" maxlength="120" required dir="ltr" placeholder="name@example.com / 05xxxxxxxx"></label>
          <p class="err" id="trialRegErr" role="alert"></p>
          <button type="submit" class="btn primary" id="trialRegGo">${L('ابدأ التجربة', 'Start the trial')}</button>
        </form>
        <p class="foot-note">${L('بياناتك تستخدم لربط الرابط بجهازك والتواصل معك بخصوص التجربة بس.', 'Your details are used only to tie the link to your device and to contact you about the trial.')}</p>`;
    } else if (kind === 'ended') {
      const g = T.guest && T.guest !== 'ضيف رصد' ? escH(T.guest) : '';
      body = `<p class="lead">${g ? L(`شكرا ${g} لتجربتك منصة رصد.`, `Thank you ${g} for trying Rasd.`) : L('شكرا لتجربتك منصة رصد.', 'Thank you for trying Rasd.')}</p>
        <p class="sub">${L('منصة رصد اشتراك مدفوع. للاستمرار واستخدامها مع فريقك تواصل معنا ونرتب لك الاشتراك.', 'Rasd is a paid subscription. To continue and use it with your team, contact us and we will arrange your subscription.')}</p>
        <ul>
          <li>${L('متابعة مهام الفريق بالأوزان والمدد، مو بعدد المهام', 'Team tasks measured by weight and duration, not by count')}</li>
          <li>${L('مؤشرات أسبوعية وشهرية وسنوية، وتقارير جاهزة للطباعة والإكسل', 'Weekly, monthly and yearly indicators, with print and Excel reports')}</li>
          <li>${L('مساعد صوتي يجاوب أسئلتك وما يغير أي بيانات إلا بعد تأكيدك', 'A voice assistant that answers and changes nothing without your confirmation')}</li>
        </ul>
        ${real(C.price) ? `<p class="price">${escH(C.price)}</p>` : ''}
        <div class="acts">${links || `<p class="sub">${L('للاشتراك تواصل مع الشخص اللي أرسل لك رابط التجربة.', 'To subscribe, contact the person who sent you the trial link.')}</p>`}</div>
        <p class="foot-note">${L('بيانات النسخة التجريبية بيانات افتراضية للتجربة فقط.', 'Trial data is sample data only.')}</p>`;
    } else {
      const why = {
        nolink: L('الرابط ناقص. افتح رابط التجربة كامل زي ما وصلك.', 'The link is incomplete. Open the full trial link you received.'),
        invalid: L('رابط التجربة غير صحيح. تأكد إنك نسخته كامل.', 'This trial link is not valid. Make sure you copied all of it.'),
        revoked: L('رابط التجربة هذا اتلغى.', 'This trial link was cancelled.'),
        rate: L('محاولات كثيرة. انتظر دقايق وجرب مرة ثانية.', 'Too many tries. Wait a few minutes and try again.'),
        network: L('تعذر الاتصال. تأكد من الإنترنت وجرب مرة ثانية.', 'Could not connect. Check the internet and try again.'),
        device: L('هذا الرابط شخصي ومرتبط بجهاز صاحبه، وما ينفتح من جهاز ثاني. لو تبي تجرب منصة رصد تواصل مع <span class="nw">م. ولاء علي</span>.', 'This link is personal and tied to its owner\'s device, so it does not open on another device. To try Rasd, contact Eng. Walaa Ali.'),
      }[T.error] || L('تعذر فتح التجربة الحين. جرب بعد شوي.', 'The trial could not open right now. Try again shortly.');
      const retry = ['rate', 'network', 'busy', 'server'].includes(T.error) || !['nolink', 'invalid', 'revoked', 'device'].includes(T.error);
      body = `<p class="lead">${why}</p>${retry ? `<div class="acts"><button type="button" class="btn primary" id="trialRetry">${L('جرب مرة ثانية', 'Try again')}</button></div>` : ''}
        ${links ? `<div class="acts" style="margin-top:10px">${links.replace(/btn primary/g, 'btn ghost')}</div>` : ''}`;
    }
    el.innerHTML = `<div class="auth"><div class="box">${logo}${body}</div></div>`;
    const r = el.querySelector('#trialRetry'); if (r) r.onclick = () => location.reload();
    const form = el.querySelector('#trialReg');
    if (form) form.onsubmit = async e => {
      e.preventDefault();
      const name = form.name.value.trim(), contact = form.contact.value.trim(), err = el.querySelector('#trialRegErr'), go = el.querySelector('#trialRegGo');
      const okContact = /^[^@\s]{1,64}@[^@\s]+\.[a-z]{2,}$/i.test(contact) || /^\+?[0-9]{9,15}$/.test(contact.replace(/[\s-]/g, ''));
      if (name.length < 2 || !okContact) { err.textContent = L('اكتب اسمك، وإيميل صحيح أو رقم جوال.', 'Enter your name and a valid email or mobile number.'); return; }
      err.textContent = ''; go.disabled = true;
      const ok = await T.redeem({ name, contact });
      if (ok) { location.reload(); return; }
      go.disabled = false;
      if (T.state === 'register') { err.textContent = L('تأكد من الاسم والإيميل أو رقم الجوال.', 'Check your name and email or mobile number.'); return; }
      screen(T.state === 'ended' ? 'ended' : 'error');
    };
    const root = document.getElementById('root');
    if (root) { root.setAttribute('inert', ''); root.setAttribute('aria-hidden', 'true'); root.style.visibility = 'hidden'; }
    const first = el.querySelector('#trialRegContact') || el.querySelector('a,button'); if (first) try { first.focus({ preventScroll: true }); } catch (e) { }
  }
  // بعد النهاية: الصوت يقفل، الجولة توقف، النوافذ تتقفل، والتطبيق يختفي ورا الشاشة
  function end() {
    if (T.state === 'ended' && document.getElementById('trialEnd')) return;
    T.state = 'ended';
    try { if (window.RASD_VOICE && RASD_VOICE.V && (RASD_VOICE.V.ws || RASD_VOICE.V.starting)) RASD_VOICE.end('trial'); } catch (e) { }
    try { if (window.RASD_TOUR) RASD_TOUR.stop(); } catch (e) { }
    try { document.querySelectorAll('.modal-bg').forEach(m => m.remove()); } catch (e) { }
    const p = document.getElementById('trialPill'); if (p) p.remove();
    screen('ended');
  }
  // مفاتيح الكيبورد ما توصل للتطبيق المخفي (اختصار N وغيره)
  document.addEventListener('keydown', e => {
    const el = document.getElementById('trialEnd');
    if (el && !el.contains(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  // ---------- حالة التجربة من القاعدة ----------
  async function check() {
    if (T.state !== 'active') return;
    if (typeof sbRaw !== 'function' || typeof session === 'undefined' || !session) return;
    try {
      if (typeof refreshIfNeeded === 'function') await refreshIfNeeded();
      const j = await sbRaw('/rest/v1/rpc/trial_status', { method: 'POST', body: {} });
      if (j && j.now) T.offset = Date.parse(j.now) - Date.now();
      if (j && j.expires_at) T.expires_at = j.expires_at;
      if (j && j.guest_name) T.guest = j.guest_name;
      if (j && j.activated_at) T.activated_at = j.activated_at;
      let repaint = false;
      if (j && typeof j.org_name === 'string' && j.org_name !== T.org) { T.org = j.org_name; repaint = true; }
      if (j && typeof j.org_sub === 'string' && j.org_sub !== T.orgSub) { T.orgSub = j.org_sub; repaint = true; }
      // الشعار مرة وحدة في كل فتح (ما يتخزن في المتصفح)
      if (j && j.active && j.has_logo && !T.logo && !T.logoAsked) {
        T.logoAsked = true;
        try { const b = await sbRaw('/rest/v1/rpc/trial_brand', { method: 'POST', body: {} }); if (b && typeof b.org_logo === 'string') { T.logo = b.org_logo; repaint = true; } } catch (e) { T.logoAsked = false; }
      }
      if (repaint) { document.querySelectorAll('.trial-for').forEach(x => x.remove()); paintFor(); }
      try { localStorage.setItem('trial_meta', JSON.stringify({ expires_at: T.expires_at, activated_at: T.activated_at, offset: T.offset, guest: T.guest, org: T.org, org_sub: T.orgSub })); } catch (e) { }
      if (j && j.trial && !j.active) end();
    } catch (e) { }
  }
  // الجلسة راحت (مثلا الضيف ضغط تسجيل الخروج): نرجعه للتجربة من الرابط المحفوظ بدل شاشة الدخول
  let reopening = false;
  async function reopen() {
    if (reopening || T.state !== 'active') return;
    reopening = true;
    const ok = await T.redeem();
    if (ok) location.reload(); else screen(T.state === 'ended' ? 'ended' : T.state === 'register' ? 'register' : 'error');
  }

  // ---------- التشغيل ----------
  if (T.state === 'ended') { end(); return; }
  if (T.state === 'register') { screen('register'); return; }
  if (T.state !== 'active') { screen('error'); return; }
  let raf = 0;
  const mo = new MutationObserver(() => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0; paintPill();
      if (typeof session !== 'undefined' && !session && document.querySelector('#root .auth')) reopen();
    });
  });
  // ملاحظة ضيف (18 ديسمبر): خانة تاريخ الإنجاز في نموذج المهمة ما فيها شرح. نضيف سطر توضيح تحتها (في التجربة بس، ملفات رصد الأصلية ما تتغير)
  // والخانة ما تقبل تاريخ بعد اليوم، لأن تاريخ الإنجاز يعني إنها خلصت فعلا
  const doneHint = () => {
    const d = document.getElementById('tDone'); if (!d || d.dataset.tHint) return;
    d.dataset.tHint = '1'; d.max = todayISO();
    const f = d.closest('.field'); if (!f) return;
    const h = document.createElement('div'); h.className = 'hint'; h.id = 'tDoneHint'; h.style.cssText = 'margin-top:6px;font-size:12px;line-height:1.7';
    h.textContent = L('اتركها فاضية لين تخلص المهمة. موعد التسليم يحسبه رصد من الوزن والمدة. لو كتبت تاريخ إنجاز تنحسب المهمة منجزة وتوقف تنبيهاتها.', 'Leave this empty until the task is finished. Rasd works out the due date from the weight and duration. A completion date marks the task done and stops its reminders.');
    f.appendChild(h);
  };
  let hraf = 0;
  new MutationObserver(() => { if (hraf) return; hraf = requestAnimationFrame(() => { hraf = 0; doneHint(); }); }).observe(document.body, { childList: true, subtree: true });
  const root = document.getElementById('root');
  if (root) mo.observe(root, { childList: true, subtree: true });
  paintPill();
  setInterval(() => { if (T.state !== 'active') return; if (leftMs() <= 0) { end(); check(); return; } paintPill(); }, 1000);
  setInterval(check, 60_000);
  addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setTimeout(check, 1500);
  // أول دخول: كلمة ترحيب قصيرة
  try {
    if (!localStorage.getItem('trial_hello')) {
      localStorage.setItem('trial_hello', '1');
      setTimeout(() => { if (T.state === 'active' && typeof toast === 'function') toast(hello() + ' ' + L('النسخة التجريبية من رصد مفتوحة لك بكل خصائصها لمدة ' + spanAr() + '.', 'The Rasd trial is open with every feature for ' + spanEn() + '.')); }, 2500);
    }
  } catch (e) { }
  T.end = end; T.check = check; T.paintPill = paintPill; T.leftText = leftText;
})();
