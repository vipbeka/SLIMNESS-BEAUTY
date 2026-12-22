/* =====================================================================
   تقنيات الرشاقة والجمال — Supabase Initialization
   ---------------------------------------------------------------------
   - يقرأ الإعدادات من js/site-config.js (window.SBT_SITE_CONFIG.supabase)
   - لو الرابط فاضي: لا يحمّل الـ SDK ولا ينشئ Client، ويطلق
     rody:supabase-offline + rody:supabase-error علشان باقي الكود يشتغل محلياً.
   - يجهز عميل موحّد window.__RODY_SB__
   - مكتبة Supabase نسخة ثابتة من السيرفر بتاعنا (js/vendor) — مش من CDN متغير
   - window.RodySupabase: رفع الصور على Storage (الأدمن + صور الاسترجاع)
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

  // نسخة ثابتة ومراجَعة من المكتبة (نفس ملف npm: @supabase/supabase-js/dist/umd/supabase.js).
  // CDN بنفس الإصدار بالظبط احتياطي بس لو الملف المحلي ما اتحملش.
  var SDK_VERSION = '2.121.0';
  var SDK_LOCAL = '/js/vendor/supabase-js-' + SDK_VERSION + '.js';
  async function ensureSdk() {
    if (window.supabase && typeof window.supabase.createClient === 'function') return true;
    try {
      await loadScript(SDK_LOCAL);
    } catch (e) {
      try {
        await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@' + SDK_VERSION + '/dist/umd/supabase.js');
      } catch (e2) {
        throw new Error('Cannot load Supabase SDK');
      }
    }
    return !!(window.supabase && window.supabase.createClient);
  }

  // ===== رفع الصور على Supabase Storage (bucket المنتجات العام) =====
  // الأدمن يقدر يرفع في أي فولدر؛ الزائر في payment-screenshots/ و returns/ بس (سياسات storage.objects).
  var IMG_EXT = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  function dataUrlToBlob(dataUrl) {
    var m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(String(dataUrl || ''));
    if (!m) throw new Error('Invalid image data');
    var raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: m[1] || 'application/octet-stream' });
  }
  function randomName() {
    try {
      return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    } catch (e) { return Math.random().toString(36).slice(2, 12); }
  }
  async function uploadBlob(blob, folder) {
    var client = window.__RODY_SB__;
    if (!client || !client.storage || typeof client.storage.from !== 'function') throw new Error('Supabase not ready');
    var type = String((blob && blob.type) || '').toLowerCase();
    var ext = IMG_EXT[type];
    if (!ext) throw new Error('نوع الصورة مش مدعوم — ارفع JPG أو PNG أو WEBP');
    var dir = String(folder || 'misc').replace(/[^a-z0-9_-]/gi, '') || 'misc';
    var path = dir + '/' + Date.now() + '-' + randomName() + '.' + ext;
    var res = await client.storage.from(STORAGE_BUCKET).upload(path, blob, {
      upsert: false, contentType: type === 'image/jpg' ? 'image/jpeg' : type, cacheControl: '31536000'
    });
    if (res.error) throw res.error;
    var pub = client.storage.from(STORAGE_BUCKET).getPublicUrl((res.data && res.data.path) || path);
    var url = pub && pub.data && pub.data.publicUrl;
    if (!url) throw new Error('No public URL');
    return url;
  }
  window.RodySupabase = {
    isReady: function () { return !!window.__RODY_SUPABASE_READY__ && !!window.__RODY_SB__; },
    get client() { return window.__RODY_SB__; },
    uploadFile: function (file, folder) { return uploadBlob(file, folder); },
    uploadDataUrl: function (dataUrl, folder) { return uploadBlob(dataUrlToBlob(dataUrl), folder); }
  };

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
