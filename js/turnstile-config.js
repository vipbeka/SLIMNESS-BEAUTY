/* إعدادات عامة فقط. لا تضع Secret Key أو service_role هنا.
   المفتاح العام بيتقري من js/site-config.js (turnstile.siteKey).
   فاضي = التحقق متوقف، والطلب يكمل بدونه. */
window.RODY_TURNSTILE_CONFIG = Object.freeze({
  siteKey: String(((window.SBT_SITE_CONFIG || {}).turnstile || {}).siteKey || '').trim(),
  // فارغ = استخدام <supabase url>/functions/v1/submit-order
  endpoint: ''
});
