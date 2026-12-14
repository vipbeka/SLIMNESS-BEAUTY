/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — Free consultation form (index.html #consultSection)
   ---------------------------------------------------------------------
   - Device list = the same catalog the shop shows (NanoStore.getProducts():
     demo catalog today, Supabase products table once connected).
   - Submit: validate → open WhatsApp (store number from js/site-config.js)
     with a prefilled Arabic message → short success note under the button.
   - TODO(supabase): see saveConsultationToDb() below.
   ===================================================================== */
(function () {
  'use strict';

  var form = document.getElementById('consultForm');
  if (!form) return;

  var cfg = window.SBT_SITE_CONFIG || {};
  var WA_NUMBER = (cfg.brand && cfg.brand.whatsapp) || '';

  var el = {
    name: document.getElementById('consultName'),
    phone: document.getElementById('consultPhone'),
    clinic: document.getElementById('consultClinic'),
    device: document.getElementById('consultDevice'),
    message: document.getElementById('consultMessage'),
    nameErr: document.getElementById('consultNameErr'),
    phoneErr: document.getElementById('consultPhoneErr'),
    note: document.getElementById('consultNote'),
    submit: form.querySelector('.sbt-consult-submit')
  };

  /* ---------- device <select> from the live catalog ---------- */
  function fillDevices() {
    if (!el.device) return;
    var products = [];
    try {
      products = (window.NanoStore && typeof NanoStore.getProducts === 'function' && NanoStore.getProducts()) || [];
    } catch (e) { products = []; }

    var seen = {};
    var names = [];
    products.forEach(function (p) {
      var n = p && String(p.name || '').trim();
      if (n && !seen[n]) { seen[n] = 1; names.push(n); }
    });

    var current = el.device.value;
    while (el.device.options.length > 1) el.device.remove(1);   // keep «— اختر (اختياري) —»
    names.forEach(function (n) {
      var o = document.createElement('option');
      o.value = n;
      o.textContent = n;
      el.device.appendChild(o);
    });
    if (current && seen[current]) el.device.value = current;
  }
  fillDevices();
  ['rody:data-fresh', 'rody:products-updated'].forEach(function (evt) {
    document.addEventListener(evt, fillDevices);
  });
  // the catalog can finish loading after this script runs
  window.addEventListener('load', fillDevices);

  /* ---------- validation ---------- */
  function toAsciiDigits(s) {
    return String(s || '')
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })   // ٠-٩
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });  // ۰-۹
  }
  // Egyptian mobile: 11 digits starting with 01 (accepts +20 / 0020 / spaces / dashes)
  function normalizePhone(raw) {
    var d = toAsciiDigits(raw).replace(/[^\d+]/g, '');
    if (d.indexOf('+20') === 0) d = '0' + d.slice(3);
    else if (d.indexOf('0020') === 0) d = '0' + d.slice(4);
    else if (/^201\d{9}$/.test(d)) d = '0' + d.slice(2);
    return d.replace(/\D/g, '');
  }
  function isEgMobile(p) { return /^01\d{9}$/.test(p); }

  function setError(input, errEl, msg) {
    if (!input) return;
    input.classList.toggle('is-invalid', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (errEl) {
      errEl.textContent = msg || '';
      if (msg) input.setAttribute('aria-describedby', errEl.id); else input.removeAttribute('aria-describedby');
    }
  }

  function validate() {
    var name = (el.name.value || '').trim();
    var phone = normalizePhone(el.phone.value);
    var firstBad = null;

    if (name.length < 2) {
      setError(el.name, el.nameErr, 'من فضلك اكتب اسمك بالكامل');
      firstBad = firstBad || el.name;
    } else setError(el.name, el.nameErr, '');

    if (!phone) {
      setError(el.phone, el.phoneErr, 'من فضلك اكتب رقم الموبايل');
      firstBad = firstBad || el.phone;
    } else if (!isEgMobile(phone)) {
      setError(el.phone, el.phoneErr, 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
      firstBad = firstBad || el.phone;
    } else setError(el.phone, el.phoneErr, '');

    if (firstBad) { firstBad.focus(); return null; }
    return {
      name: name,
      phone: phone,
      clinic: (el.clinic.value || '').trim(),
      device: (el.device.value || '').trim(),
      message: (el.message.value || '').trim()
    };
  }

  // clear a field's error as soon as the user fixes it
  [[el.name, el.nameErr], [el.phone, el.phoneErr]].forEach(function (pair) {
    if (!pair[0]) return;
    pair[0].addEventListener('input', function () {
      if (pair[0].classList.contains('is-invalid')) setError(pair[0], pair[1], '');
    });
  });

  /* ---------- WhatsApp message ---------- */
  function buildMessage(r) {
    var lines = [
      '*طلب استشارة مجانية* 🩺',
      '',
      '👤 الاسم: ' + r.name,
      '📱 الموبايل: ' + r.phone
    ];
    if (r.clinic) lines.push('🏥 العيادة / المركز: ' + r.clinic);
    if (r.device) lines.push('🔧 الجهاز اللي مهتم بيه: ' + r.device);
    if (r.message) lines.push('', '💬 الرسالة:', r.message);
    return lines.join('\n');
  }

  function openWhatsApp(text) {
    var url = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text);
    var w = null;
    try { w = window.open(url, '_blank'); } catch (e) { w = null; }
    if (w) { try { w.opener = null; } catch (e) {} }
    else window.location.href = url;   // popup blocked → same tab
  }

  /* ---------------------------------------------------------------------
     TODO(supabase): when Supabase is connected (js/site-config.js → supabase.url
     + anonKey), also store each request in public.consultations
     (table + RLS are in supabase/schema.sql: public insert only, admin read).
     Turn it on by replacing the early `return` below with the insert:

       var sb = window.__RODY_SB__;
       if (!window.SBT_SUPABASE_CONFIGURED || !sb) return Promise.resolve();
       return sb.from('consultations').insert({
         name: record.name,
         phone: record.phone,
         clinic: record.clinic || null,
         device: record.device || null,
         message: record.message || null
       }).then(function (res) { if (res.error) console.warn('[consultation] save failed', res.error); });

     Don't chain .select() after insert(): anonymous visitors have no read access.
     WhatsApp stays the primary channel, so a failed insert must never block it.
     --------------------------------------------------------------------- */
  function saveConsultationToDb(record) {
    var sb = window.__RODY_SB__;
    if (!window.SBT_SUPABASE_CONFIGURED || !sb) return Promise.resolve();
    return sb.from('consultations').insert({
      name: record.name,
      phone: record.phone,
      clinic: record.clinic || null,
      device: record.device || null,
      message: record.message || null
    }).then(function (res) { if (res.error) console.warn('[consultation] save failed', res.error); });
  }

  /* ---------- submit ---------- */
  function showNote(msg, kind) {
    if (!el.note) return;
    el.note.textContent = msg;
    el.note.className = 'sbt-consult-note' + (kind ? ' is-' + kind : '');
    el.note.hidden = false;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (el.note) el.note.hidden = true;

    var record = validate();
    if (!record) return;

    if (!WA_NUMBER) {
      showNote('رقم الواتساب مش متظبط في الموقع حالياً، جرّب تاني بعد شوية.', 'error');
      return;
    }

    openWhatsApp(buildMessage(record));   // must run inside the click to avoid popup blockers
    saveConsultationToDb(record).catch(function () {});
    showNote('تمام! فتحنا واتساب برسالتك، ابعتها وهنرد عليك خلال 24 ساعة.', 'success');
  });

  /* ---------- mobile: keep the floating buttons off the submit button ---------- */
  if ('IntersectionObserver' in window && el.submit) {
    var mq = window.matchMedia('(max-width: 767px)');
    var inView = [];
    var sync = function () {
      document.body.classList.toggle('consult-submit-in-view', inView.length > 0 && mq.matches);
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var i = inView.indexOf(en.target);
        if (en.isIntersecting && i < 0) inView.push(en.target);
        else if (!en.isIntersecting && i >= 0) inView.splice(i, 1);
      });
      sync();
    }, { threshold: 0 });
    if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync);
    io.observe(el.submit);
    if (el.note) io.observe(el.note);
  }
})();
