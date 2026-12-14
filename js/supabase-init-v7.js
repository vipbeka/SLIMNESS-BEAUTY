/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — Supabase Initialization
   ---------------------------------------------------------------------
   - يقرأ الإعدادات من js/site-config.js (window.SBT_SITE_CONFIG.supabase)
   - لو الرابط فاضي: لا يحمّل الـ SDK ولا ينشئ Client، ويطلق
     rody:supabase-offline + rody:supabase-error علشان باقي الكود يشتغل محلياً.
   - يجهز عميل موحّد window.__RODY_SB__
   - يطلق أحداث: rody:supabase-ready / rody:supabase-error / rody:supabase-offline
   ===================================================================== */
(function () {
  'use strict';

  var site = (window.SBT_SITE_CONFIG && window.SBT_SITE_CONFIG.supabase) || {};
  var SUPABASE_URL      = String(site.url || '').trim().replace(/\/$/, '');
  var SUPABASE_ANON_KEY = String(site.anonKey || '').trim();
  var STORAGE_BUCKET    = String(site.bucket || 'products').trim();
  var CONFIGURED        = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

  // ====== حالات جاهزة ======
  window.__RODY_SUPABASE_READY__ = false;
  window.__RODY_SUPABASE_OFFLINE__ = !CONFIGURED;
  window.__RODY_SB__ = null;
  window.RODY_SUPABASE_CONFIG = Object.freeze({
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
    bucket: STORAGE_BUCKET,
    configured: CONFIGURED
  });

  function emit(name, detail) {
    var d = detail || {};
    // window (legacy listeners) + document (store listeners)
    try { window.dispatchEvent(new CustomEvent(name, { detail: d })); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent(name, { detail: d })); } catch (e) {}
  }
  function markReady(client) {
    window.__RODY_SB__ = client;
    window.__RODY_SUPABASE_READY__ = true;
    emit('rody:supabase-ready', { client: client });
    console.log('[SBT] Supabase client ready ✓');
  }
  function markFailed(msg) {
    window.__RODY_SUPABASE_READY__ = false;
    emit('rody:supabase-error', { message: String(msg || 'Supabase init failed') });
    console.warn('[SBT] Supabase init failed:', msg);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload  = function () { resolve(true); };
      s.onerror = function () { reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }

  async function ensureSdk() {
    if (window.supabase && typeof window.supabase.createClient === 'function') return true;
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
    } catch (e) {
      try {
        await loadScript('https://unpkg.com/@supabase/supabase-js@2');
      } catch (e2) {
        throw new Error('Cannot load Supabase SDK');
      }
    }
    return !!(window.supabase && window.supabase.createClient);
  }

  async function init() {
    try {
      var ok = await ensureSdk();
      if (!ok) return markFailed('Supabase SDK not available');

      var client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          storageKey: 'sbt-store-web'
        },
        realtime: { params: { eventsPerSecond: 5 } },
        global: { headers: { 'x-client-info': 'sbt-store-web' } }
      });

      try { await client.auth.getSession(); } catch (e) {}
      markReady(client);
    } catch (err) {
      markFailed(err && err.message || err);
    }
  }

  if (!CONFIGURED) {
    // لا يوجد مشروع Supabase مربوط بعد — لا SDK ولا طلبات شبكة.
    console.info('[SBT] Supabase not configured yet (js/site-config.js) — running on built-in defaults.');
    var fireOffline = function () {
      emit('rody:supabase-offline', { message: 'Supabase not configured' });
      emit('rody:supabase-error', { message: 'Supabase not configured', offline: true });
    };
    // بعد ما باقي السكريبتات (defer) تسجّل الـ listeners
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fireOffline, { once: true });
    else setTimeout(fireOffline, 0);
    return;
  }

  init().catch(function (err) { markFailed(err && err.message || err); });
})();
