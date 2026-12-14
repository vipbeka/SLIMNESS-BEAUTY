/* Cloudflare Turnstile checkout.
   - مع site key: fail closed (لازم التحقق قبل الطلب).
   - بدون site key (js/site-config.js فاضي): الويدجت متخفي والطلب يكمل بدونه. */
(function () {
  'use strict';
  let widgetId = null, token = '', issuedAt = 0, busy = false, active = false;
  let generation = 0, loading = null;
  const $ = id => document.getElementById(id);
  function siteKey() {
    const key = String((window.RODY_TURNSTILE_CONFIG || {}).siteKey || '').trim();
    return (!key || key.includes('YOUR_')) ? '' : key;
  }
  function required() { return !!siteKey(); }
  function setSectionVisible(on) {
    const box = $('checkoutTurnstileSection');
    if (box) box.hidden = !on;
  }
  function status(text) {
    const el = $('checkoutTurnstileStatus');
    if (el) el.textContent = text;
  }
  function syncButton() {
    const btn = $('checkoutSubmitBtn');
    if (!btn) return;
    btn.disabled = busy || (required() && !token);
    btn.setAttribute('aria-busy', String(busy));
    const label = $('checkoutSubmitLabel');
    if (label) label.textContent = busy ? 'جاري التحقق وحفظ الطلب...' : (window.SBT_SUPABASE_CONFIGURED ? 'تأكيد الطلب' : 'تأكيد الطلب وإرسال للواتساب');
  }
  function clearToken() { token = ''; issuedAt = 0; syncButton(); }
  function loadSdk() {
    if (window.turnstile) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      let done = false;
      const timer = setTimeout(() => finish(new Error('TURNSTILE_TIMEOUT')), 15000);
      function finish(error) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        script.onload = script.onerror = null;
        if (error) { script.remove(); loading = null; reject(error); }
        else resolve();
      }
      script.onload = () => finish(window.turnstile ? null : new Error('TURNSTILE_UNAVAILABLE'));
      script.onerror = () => finish(new Error('TURNSTILE_LOAD_FAILED'));
      document.head.appendChild(script);
    });
    return loading;
  }
  function removeWidget() {
    if (widgetId !== null && window.turnstile) {
      try { window.turnstile.remove(widgetId); } catch (_) {}
    }
    widgetId = null;
    const el = $('checkoutTurnstile');
    if (el) el.replaceChildren();
  }
  async function mount() {
    if (busy) return;
    active = true;
    const current = ++generation;
    clearToken();
    removeWidget();
    const key = siteKey();
    if (!key) {
      // التحقق غير مفعّل — نخفي القسم ونسمح بالطلب
      setSectionVisible(false);
      syncButton();
      return;
    }
    setSectionVisible(true);
    status('جاري تحميل التحقق الأمني...');
    try {
      await loadSdk();
      if (!active || generation !== current || !$('checkoutTurnstile')) return;
      widgetId = window.turnstile.render($('checkoutTurnstile'), {
        sitekey: key.trim(), action: 'checkout', language: 'ar', theme: 'auto', size: 'flexible',
        'response-field': false,
        callback: value => {
          if (!active || generation !== current) return;
          token = value; issuedAt = Date.now();
          status('تم التحقق بنجاح. يمكنك تأكيد الطلب.'); syncButton();
        },
        'expired-callback': () => {
          if (generation !== current) return;
          clearToken(); status('انتهت صلاحية التحقق، يرجى إكمال التحقق مرة أخرى.');
        },
        'timeout-callback': () => {
          if (generation !== current) return;
          clearToken(); status('انتهت مهلة التحقق. يرجى المحاولة مرة أخرى.');
        },
        'error-callback': () => {
          if (generation !== current) return;
          clearToken(); status('تعذر التحقق الأمني. تحقق من الإنترنت ثم اضغط إعادة التحقق.');
          return true;
        }
      });
      status('أكمل التحقق الأمني قبل تأكيد الطلب.');
    } catch (_) {
      if (generation !== current) return;
      clearToken(); status('تعذر تحميل التحقق الأمني. تحقق من الإنترنت ثم اضغط إعادة التحقق.');
    }
  }
  function unmount() {
    if (busy) return;
    active = false; generation++;
    clearToken(); removeWidget();
  }
  window.RodyCheckoutSecurity = Object.freeze({
    mount, unmount,
    isBusy: () => busy,
    isRequired: required,
    getToken: () => {
      if (!required()) return 'not-required';
      if (!token || Date.now() - issuedAt >= 290000) {
        clearToken(); status('يرجى إكمال التحقق الأمني قبل تأكيد الطلب.');
        return '';
      }
      return token;
    },
    setBusy: value => { busy = !!value; syncButton(); },
    consume: () => {
      clearToken();
      if (active && widgetId !== null && window.turnstile) {
        try { window.turnstile.reset(widgetId); } catch (_) {}
        status('يرجى إكمال التحقق مرة أخرى إذا احتجت لإعادة إرسال الطلب.');
      }
    }
  });
})();
