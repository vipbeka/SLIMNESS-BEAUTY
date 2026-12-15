/* =====================================================================
   تقنيات الرشاقة والجمال — /warranty (الضمان والصيانة)
   ---------------------------------------------------------------------
   - Text: the page is generated with the saved text (scripts/build-seo.mjs).
     When Supabase is connected, settings.warranty is read again so an edit
     in لوحة التحكم ← «صفحة الضمان والصيانة» shows without a new build.
   - Form: inserts into public.maintenance_requests. Visitors may insert only
     name / phone / order_number / device / problem; RLS + a trigger force
     the status and limit requests (Supabase migration sbt_abandoned_carts_and_maintenance).
   - Without Supabase, or when saving fails, the request goes on WhatsApp.
   - ?order=SBT-123&device=… pre-fills the form (e.g. a link from tracking).
   ===================================================================== */
(function () {
  'use strict';

  var SITE = window.SBT_SITE_CONFIG || {};
  var SB = SITE.supabase || {};
  var SB_URL = String(SB.url || '').trim().replace(/\/+$/, '');
  var SB_KEY = String(SB.anonKey || '').trim();
  var CONFIGURED = !!(SB_URL && SB_KEY);
  var WA = String((SITE.brand && SITE.brand.whatsapp) || '').replace(/\D/g, '');
  var PAGE = {};
  try { PAGE = JSON.parse((document.getElementById('sbtPageData') || {}).textContent || '{}') || {}; } catch (e) { PAGE = {}; }
  var DURATION_FALLBACK = PAGE.durationFallback || 'مدة الضمان مكتوبة في صفحة كل جهاز وعلى الفاتورة.';

  function $(id) { return document.getElementById(id); }
  function rest(path, opts) {
    opts = opts || {};
    var headers = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, Accept: 'application/json' };
    Object.keys(opts.headers || {}).forEach(function (k) { headers[k] = opts.headers[k]; });
    return fetch(SB_URL + '/rest/v1/' + path, { method: opts.method || 'GET', headers: headers, body: opts.body });
  }
  function waUrl(text) { return WA ? 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text) : ''; }

  /* ---------------- warranty text (live) ---------------- */
  function normalize(saved) {
    var d = SITE.warranty || {};
    var s = saved && typeof saved === 'object' ? saved : {};
    function arr(v, fb) {
      return Array.isArray(v) ? v.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean) : fb;
    }
    function str(v, fb) { return typeof v === 'string' ? v.trim() : fb; }
    return {
      duration: str(s.duration, String(d.duration || '').trim()),
      covered: arr(s.covered, arr(d.covered, [])),
      not_covered: arr(s.not_covered, arr(d.not_covered, [])),
      steps: arr(s.steps, arr(d.steps, [])),
      note: str(s.note, String(d.note || '').trim())
    };
  }
  function fillList(listId, cardId, items) {
    var list = $(listId), card = $(cardId);
    if (!list) return;
    list.textContent = '';
    items.forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      list.appendChild(li);
    });
    if (card) card.hidden = !items.length;
  }
  function render(w) {
    var dur = $('wrDuration');
    if (dur) dur.textContent = w.duration || DURATION_FALLBACK;
    fillList('wrCovered', 'wrCoveredCard', w.covered);
    fillList('wrNotCovered', 'wrNotCoveredCard', w.not_covered);
    fillList('wrSteps', 'wrStepsCard', w.steps);
    var note = $('wrNote');
    if (note) {
      var span = note.querySelector('span');
      if (span) span.textContent = w.note || '';
      note.hidden = !w.note;
    }
  }
  function loadText() {
    if (!CONFIGURED) return;
    rest('settings?id=eq.main&select=data')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        var w = rows && rows[0] && rows[0].data && rows[0].data.warranty;
        if (w && typeof w === 'object') render(normalize(w));
      })
      .catch(function () { /* keep the generated text */ });
  }

  /* ---------------- device suggestions ---------------- */
  function loadDevices() {
    var dl = $('wrDevices');
    if (!CONFIGURED || !dl) return;
    rest('products?select=name:data->>name,active:data->>active&limit=300')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        if (!Array.isArray(rows)) return;
        var seen = {}, names = [];
        rows.forEach(function (r) {
          var n = r && r.name ? String(r.name).trim() : '';
          if (n && r.active !== 'false' && !seen[n]) { seen[n] = 1; names.push(n); }
        });
        if (!names.length) return;
        names.sort(function (a, b) { return a.localeCompare(b, 'ar'); });
        dl.textContent = '';
        names.forEach(function (n) { var o = document.createElement('option'); o.value = n; dl.appendChild(o); });
      })
      .catch(function () {});
  }

  /* ---------------- maintenance form ---------------- */
  var form = $('wrForm');
  if (!form) { loadText(); return; }
  var btn = $('wrSubmit');
  var statusEl = $('wrStatus');
  var FIELDS = { name: $('wrName'), phone: $('wrPhone'), order_number: $('wrOrder'), device: $('wrDevice'), problem: $('wrProblem') };
  var busy = false;

  function toLatinDigits(s) {
    return String(s || '')
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function normPhone(v) {
    var d = toLatinDigits(v).replace(/\D/g, '');
    if (d.indexOf('0020') === 0) d = d.slice(4);
    else if (d.indexOf('20') === 0 && d.length === 12) d = d.slice(2);
    if (d.length === 10 && d.charAt(0) === '1') d = '0' + d;
    return d;
  }
  function collect() {
    function v(el) { return el ? String(el.value || '').trim() : ''; }
    return {
      name: v(FIELDS.name).slice(0, 120),
      phone: normPhone(v(FIELDS.phone)),
      order_number: toLatinDigits(v(FIELDS.order_number)).toUpperCase().slice(0, 40),
      device: v(FIELDS.device).slice(0, 200),
      problem: v(FIELDS.problem).slice(0, 2000)
    };
  }
  function validate(d) {
    if (d.name.length < 2) return { field: 'name', msg: 'اكتب اسمك (حرفين على الأقل).' };
    if (!/^01[0-9]{9}$/.test(d.phone)) return { field: 'phone', msg: 'اكتب رقم موبايل مصري صحيح، 11 رقم ويبدأ بـ 01.' };
    if (d.problem.length < 5) return { field: 'problem', msg: 'اشرح المشكلة في كلمتين على الأقل علشان نقدر نساعدك.' };
    return null;
  }
  function waText(d) {
    return 'السلام عليكم، عايز أطلب صيانة.\n' +
      'الاسم: ' + d.name + '\n' +
      'الموبايل: ' + d.phone + '\n' +
      (d.order_number ? 'رقم الطلب: ' + d.order_number + '\n' : '') +
      (d.device ? 'الجهاز: ' + d.device + '\n' : '') +
      'المشكلة: ' + d.problem;
  }
  function clearInvalid() {
    Object.keys(FIELDS).forEach(function (k) { if (FIELDS[k]) FIELDS[k].removeAttribute('aria-invalid'); });
  }
  // kind: ok | error | info — text goes in with textContent; optional WhatsApp button
  function setStatus(kind, title, text, waHref, waLabel) {
    if (!statusEl) return;
    statusEl.className = 'wr-status is-' + kind;
    statusEl.textContent = '';
    var icon = document.createElement('i');
    icon.className = 'fas ' + (kind === 'ok' ? 'fa-circle-check' : kind === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info');
    icon.setAttribute('aria-hidden', 'true');
    var box = document.createElement('div');
    var strong = document.createElement('strong');
    strong.textContent = title;
    box.appendChild(strong);
    if (text) { var p = document.createElement('p'); p.textContent = text; box.appendChild(p); }
    if (waHref) {
      var a = document.createElement('a');
      a.className = 'btn pp-wa btn-sm';
      a.href = waHref; a.target = '_blank'; a.rel = 'noopener';
      a.innerHTML = '<i class="fab fa-whatsapp" aria-hidden="true"></i> ';
      a.appendChild(document.createTextNode(waLabel || 'ابعت على واتساب'));
      box.appendChild(a);
    }
    statusEl.appendChild(icon);
    statusEl.appendChild(box);
    statusEl.hidden = false;
  }
  function setBusy(on) {
    busy = on;
    if (!btn) return;
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.innerHTML; btn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> جاري الإرسال…'; }
    else if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
  }
  function success(d) {
    form.reset();
    setStatus('ok', 'وصلنا طلب الصيانة ✓',
      'فريقنا هيكلمك على ' + d.phone + ' علشان يتابع معاك المشكلة. لو عندك صور أو فيديو للمشكلة، ابعتهم على واتساب علشان نساعدك أسرع.',
      waUrl('السلام عليكم، بعت طلب صيانة من الموقع باسم ' + d.name + ' (' + d.phone + ')' + (d.order_number ? ' — طلب رقم ' + d.order_number : '') + '. ودي صور/فيديو للمشكلة:'),
      'ابعت صور أو فيديو على واتساب');
  }
  function fallback(d, title, text) {
    setStatus('error', title, text, waUrl(waText(d)), 'ابعت الطلب على واتساب');
  }

  form.addEventListener('input', function (e) {
    if (e.target && e.target.getAttribute('aria-invalid')) e.target.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    clearInvalid();
    var d = collect();
    var hp = $('wrWebsite');
    if (hp && hp.value) { success(d); return; }          // a bot filled the hidden field: pretend it worked
    var bad = validate(d);
    if (bad) {
      var el = FIELDS[bad.field];
      if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
      setStatus('error', 'راجع البيانات', bad.msg);
      return;
    }
    if (!CONFIGURED) {
      // no database yet: the request goes straight to WhatsApp
      var url = waUrl(waText(d));
      var win = null;
      // (no 'noopener' feature: with it window.open returns null even when the tab opened)
      if (url) { try { win = window.open(url, '_blank'); if (win) win.opener = null; } catch (err) { win = null; } }
      setStatus('info', 'كمّل على واتساب',
        win ? 'فتحنا واتساب برسالة فيها بيانات طلبك. دوس «إرسال» هناك علشان توصلنا.' : 'دوس على الزرار علشان تبعت بيانات طلبك على واتساب.',
        url, 'ابعت الطلب على واتساب');
      return;
    }
    setBusy(true);
    rest('maintenance_requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        name: d.name, phone: d.phone, problem: d.problem,
        order_number: d.order_number || null, device: d.device || null
      })
    }).then(function (r) {
      if (r.ok) { success(d); return; }
      return r.json().catch(function () { return {}; }).then(function (j) {
        var msg = String((j && (j.message || j.details || j.hint)) || '') + ' ' + String((j && j.code) || '');
        if (/RATE_LIMIT/.test(msg)) {
          fallback(d, 'بعتّ طلبات كتير في وقت قصير', 'استنى شوية وجرب تاني، أو ابعت الطلب على واتساب.');
        } else if (/23514|check constraint/i.test(msg)) {
          setStatus('error', 'راجع البيانات', 'في بيانات مش مظبوطة. اتأكد من الاسم ورقم الموبايل وشرح المشكلة.');
        } else {
          fallback(d, 'مقدرناش نسجّل الطلب دلوقتي', 'ابعته على واتساب وهنتابعه معاك على طول.');
        }
      });
    }).catch(function () {
      fallback(d, 'في مشكلة في الاتصال', 'اتأكد من النت وجرب تاني، أو ابعت الطلب على واتساب.');
    }).then(function () { setBusy(false); });
  });

  // ?order=…&device=… → pre-fill
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('order') && FIELDS.order_number) FIELDS.order_number.value = String(q.get('order')).slice(0, 40);
    if (q.get('device') && FIELDS.device) FIELDS.device.value = String(q.get('device')).slice(0, 200);
  } catch (e) {}

  loadText();
  loadDevices();
})();
