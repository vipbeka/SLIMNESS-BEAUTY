/* =====================================================================
   تقنيات الرشاقة والجمال — Shared Data Layer (Supabase-backed)
   - الاتصال يتظبط من js/site-config.js. لو Supabase مش متظبط: المتجر
     بيشتغل من DEFAULT_SETTINGS + الكتالوج التجريبي في data.js، والطلب
     بيتبعت كامل على واتساب.
   - كل البيانات على Supabase (Postgres + Realtime)
   - يدعم: المنتجات / الأقسام / الإعدادات / الطلبات / الآراء / الكوبونات / الاسترجاعات
   - Real-time عبر Supabase channels: تحديث فوري بدون refresh
   - يخزّن نسخة محلية في localStorage لتسريع التحميل
   ===================================================================== */
(function () {
  'use strict';

  const KEYS = {
    CATEGORIES:   'rody_categories_v2',
    PRODUCTS:     'rody_products_v2',
    TESTIMONIALS: 'rody_testimonials_v2',
    SETTINGS:     'rody_settings_v2',
    ORDERS:       'rody_orders_v2',
    AUTH:         'rody_auth_v1',
    CREDENTIALS:  'rody_credentials_v2',
    COUPONS:      'rody_coupons_v2',
    RETURNS:      'rody_returns_v2',
    RESET_TOKENS: 'rody_reset_tokens_v2'
  };

  // أسماء جداول Supabase
  const TBL = {
    PRODUCTS:     'products',
    CATEGORIES:   'categories',
    TESTIMONIALS: 'testimonials',
    ORDERS:       'orders',
    COUPONS:      'coupons',
    RETURNS:      'returns',
    RESETS:       'password_resets',
    SETTINGS:     'settings',      // single-row table with id='main'
    CREDENTIALS:  'credentials'    // single-row table with id='main'
  };

  // ===== الإعدادات الافتراضية =====
  // ملاحظة: brand و hero بيتغلب عليهم دائماً js/site-config.js (lockBrand)
  const DEFAULT_SETTINGS = {
    brand: {
      name_ar: 'تقنيات الرشاقة والجمال',
      name_en: 'SLIMNESS & BEAUTY TECHNOLOGIES',
      tagline: 'أجهزة تخسيس وعلاج طبيعي وتجميل',
      logo: 'assets/logo.png',
      whatsapp: '201016019537',
      email: '',
      location: 'جمهورية مصر العربية',
      instagram: '',
      facebook: '',
      tiktok: ''
    },
    announcement: {
      enabled: true,
      icon: 'fa-truck-fast',
      text: 'شحن لكل محافظات مصر — واستشارة مجانية على واتساب قبل ما تختار جهازك'
    },
    ticker: {
      enabled: true,
      items: [
        { icon: 'fa-truck-fast',     text: 'شحن لكل المحافظات' },
        { icon: 'fa-shield-halved',  text: 'ضمان على كل جهاز' },
        { icon: 'fa-wave-square',    text: 'أجهزة تخسيس ونحت قوام' },
        { icon: 'fa-hand-holding-medical', text: 'أجهزة علاج طبيعي' },
        { icon: 'fa-spa',            text: 'أجهزة تجميل وعناية بالبشرة' },
        { icon: 'fa-headset',        text: 'دعم واستشارة على واتساب' }
      ]
    },
    hero: {
      word_1: 'عادل',
      word_2: 'احمد',
      tagline: 'أقوى مدير مبيعات في مصر',
      image: 'assets/hero-client.png',
      image_alt: 'عادل احمد',
      cta_text: 'ابدأ التسوق',
      cta_href: '#shopSection'
    },
    trust: [
      { icon: 'fa-truck-fast',     title: 'شحن سريع',      sub: 'لكل محافظات مصر' },
      { icon: 'fa-shield-halved',  title: 'ضمان معتمد',    sub: 'ضمان على كل جهاز' },
      { icon: 'fa-screwdriver-wrench', title: 'تدريب وتشغيل', sub: 'نشرحلك الجهاز خطوة بخطوة' },
      { icon: 'fa-headset',        title: 'دعم فوري',      sub: 'استشارة على واتساب' }
    ],
    collections: [
      {
        eyebrow: 'أجهزة التخسيس',
        title: 'نحت القوام وتكسير الدهون',
        text: 'أجهزة كافيتيشن وراديو فريكونسي وشفط بالفاكيوم للمراكز وللاستخدام الشخصي.',
        cta_text: 'شوف أجهزة التخسيس',
        cta_icon: 'fa-arrow-left',
        cta_style: 'primary',
        image: ''
      },
      {
        eyebrow: 'علاج طبيعي وتجميل',
        title: 'أجهزة لعيادتك أو لبيتك',
        text: 'أجهزة تنبيه كهربائي وموجات صوتية وعناية بالبشرة بجودة احترافية.',
        cta_text: 'تصفح الأجهزة',
        cta_icon: 'fa-stethoscope',
        cta_style: 'alt',
        image: ''
      }
    ],
    why: {
      eyebrow: 'ليه تختارنا',
      title_part1: 'ليه',
      title_part2: 'تقنيات الرشاقة والجمال؟',
      subtitle: 'لأننا بنختار كل جهاز بعناية، وبنفضل جنبك من أول استشارة لحد ما الجهاز يشتغل عندك.',
      cards: [
        { icon: 'fa-certificate',     title: 'أجهزة أصلية',          text: 'كل جهاز أصلي ومعاه ضمان، ومختار بعناية علشان يدي نتيجة حقيقية.' },
        { icon: 'fa-user-doctor',     title: 'استشارة قبل الشراء',   text: 'نساعدك تختار الجهاز المناسب لمركزك أو لاستخدامك الشخصي.' },
        { icon: 'fa-truck-fast',      title: 'توصيل لكل المحافظات',  text: 'بنوصل طلبك بأمان لأي مكان في مصر.' },
        { icon: 'fa-screwdriver-wrench', title: 'تدريب وتشغيل',      text: 'بنشرحلك طريقة التشغيل والبروتوكولات خطوة بخطوة.' },
        { icon: 'fa-shield-halved',   title: 'دفع آمن',              text: 'ادفع عند الاستلام أو حوّل على فودافون كاش / إنستاباي بكل أمان.' },
        { icon: 'fa-headset',         title: 'دعم بعد البيع',         text: 'متابعة وصيانة ورد سريع على أي سؤال على واتساب.' }
      ]
    },
    shop: {
      shipping_cost: 60,
      free_shipping_over: 0,
      shipping_rates: {
        'القاهرة':      60,
        'الجيزة':       60,
        'الإسكندرية':   70,
        'الدقهلية':     75,
        'الشرقية':      75,
        'القليوبية':    65,
        'كفر الشيخ':    80,
        'الغربية':      75,
        'المنوفية':     75,
        'البحيرة':      80,
        'الإسماعيلية':  85,
        'بورسعيد':      85,
        'السويس':       85,
        'دمياط':        80,
        'الفيوم':       85,
        'بني سويف':     90,
        'المنيا':       95,
        'أسيوط':       100,
        'سوهاج':       105,
        'قنا':         110,
        'الأقصر':      115,
        'أسوان':       120,
        'البحر الأحمر':120,
        'الوادي الجديد':130,
        'مطروح':       110,
        'شمال سيناء':  130,
        'جنوب سيناء':  130
      },
      currency: 'ج.م',
      currency_locale: 'ar-EG',
      open: true,
      vodafone_numbers: [],
      instapay_handle: '',
      instapay_link: '',
      enable_deposit: true,
      enable_cod: true,
      return_window_days: 7
    },
    customer_service: {
      enabled: true,
      title: 'خدمة العملاء',
      intro: 'كل المعلومات اللي محتاج تعرفها عن الطلب والتوصيل والاسترجاع والضمان.',
      return_policy: {
        title: 'سياسة الاسترجاع',
        body: 'يمكنك طلب الاسترجاع خلال 7 أيام من تاريخ استلام الطلب.\nيشترط أن يكون الجهاز بحالته الأصلية وغير مستخدم، مع الاحتفاظ بالكرتونة والملحقات والفاتورة.\nلإرسال طلب استرجاع، استخدم نموذج طلب الاسترجاع من صفحة تتبع الطلب.'
      },
      shipping_policy: {
        title: 'الشحن والتوصيل',
        body: 'نوصل إلى جميع محافظات مصر. تظهر تكلفة الشحن الخاصة بمحافظتك أثناء إتمام الطلب.\nيصل الطلب عادة خلال 2 إلى 5 أيام عمل، وقد تختلف المدة حسب المحافظة وشركة الشحن.\nفريقنا هيتواصل معاك قبل التسليم لتأكيد العنوان وموعد الوصول.'
      },
      faq: [
        { question: 'كم يستغرق وصول الطلب؟', answer: 'عادة يصل الطلب خلال 2 إلى 5 أيام عمل من تأكيده.' },
        { question: 'هل يمكن الدفع عند الاستلام؟', answer: 'نعم، الدفع عند الاستلام متاح للطلبات داخل المحافظات اللي بنغطيها.' },
        { question: 'هل الأجهزة عليها ضمان؟', answer: 'أيوه، كل جهاز عليه ضمان، وتفاصيل الضمان مكتوبة في صفحة الجهاز ومع الفاتورة.' },
        { question: 'هل في تدريب على تشغيل الجهاز؟', answer: 'أيوه، بنشرحلك طريقة التشغيل والبروتوكولات، وتقدر تكلمنا واتساب في أي وقت.' }
      ]
    },
    cta_banner: {
      enabled: true,
      title_part1: 'محتار تختار جهاز',
      title_part2: 'لمركزك أو لبيتك؟',
      text: 'كلمنا على واتساب وفريقنا يساعدك تختار الجهاز المناسب لاحتياجك وميزانيتك.',
      button_text: 'كلمنا واتساب الآن'
    },
    footer: {
      tagline: 'تقنيات الرشاقة والجمال — أجهزة تخسيس وعلاج طبيعي وتجميل.\nأجهزة أصلية بضمان، وتوصيل لكل محافظات مصر.',
      socials: { instagram: '', whatsapp: '201016019537', facebook: '', tiktok: '' }
    },
    email: {
      brevo_api_key: '',
      brevo_sender_email: '',
      brevo_sender_name: 'تقنيات الرشاقة والجمال',
      notify_order_confirm: true,
      notify_processing:    true,
      notify_shipped:       true,
      notify_delivered:     true,
      notify_cancelled:     false,
      notify_paid:          true,
      notify_return_approved: true,
      notify_return_rejected: true
    },
    invoice_template: 'receipt'
  };

  // ===== Helpers =====
  function deepMerge(target, source) {
    if (!source || typeof source !== 'object') return target;
    if (Array.isArray(source)) return source.slice();
    const out = Object.assign({}, target);
    for (const k of Object.keys(source)) {
      if (source[k] && typeof source[k] === 'object' && !Array.isArray(source[k]) && target[k] && typeof target[k] === 'object') {
        out[k] = deepMerge(target[k], source[k]);
      } else {
        out[k] = source[k];
      }
    }
    return out;
  }
  // 🔒 بيانات البراند والهيرو ثابتة من js/site-config.js — تتغلب على أي قيمة في قاعدة البيانات
  function lockBrand(settings) {
    const site = window.SBT_SITE_CONFIG || {};
    const b = site.brand || {};
    const h = site.hero || {};
    const out = Object.assign({}, settings || {});
    out.brand = Object.assign({}, out.brand || {}, {
      name_ar: b.name_ar, name_en: b.name_en, tagline: b.tagline,
      client_name: b.client_name, client_title: b.client_title,
      logo: b.logo, whatsapp: b.whatsapp, whatsapp_display: b.whatsapp_display,
      email: b.email || '', location: b.location
    });
    out.hero = Object.assign({}, out.hero || {}, {
      word_1: h.word_1, word_2: h.word_2, tagline: h.tagline,
      image: h.image, image_alt: h.image_alt, cta_text: h.cta_text, cta_href: h.cta_href
    });
    const so = b.socials || {};
    const cur = (out.footer && out.footer.socials) || {};
    out.footer = Object.assign({}, out.footer || {});
    out.footer.socials = Object.assign({}, cur, {
      instagram: so.instagram || cur.instagram || '',
      facebook: so.facebook || cur.facebook || '',
      tiktok: so.tiktok || cur.tiktok || '',
      whatsapp: b.whatsapp
    });
    return out;
  }
  function isOffline() {
    return !!window.__RODY_SUPABASE_OFFLINE__ || !(window.SBT_SUPABASE_CONFIGURED);
  }
  const OFFLINE_MSG = 'المتجر لسه مش متوصل بقاعدة البيانات. الحفظ هيشتغل بعد ربط Supabase الجديد (js/site-config.js).';
  function offlineError(kind) {
    const e = new Error(OFFLINE_MSG);
    e.code = 'SUPABASE_NOT_CONFIGURED';
    e.message_ar = OFFLINE_MSG;
    e.kind = kind || '';
    return e;
  }
  function requireDb(kind) {
    if (isOffline()) {
      try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: kind || 'offline', error: { message: OFFLINE_MSG } } })); } catch (e) {}
      throw offlineError(kind);
    }
  }

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed != null ? parsed : fallback;
    } catch (e) { return fallback; }
  }
  function safeWrite(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  // 📡 قناة بث داخلية بين التبويبات (لو الأدمن فتح المتجر في تبويب تاني)
  let _bcChannel = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      _bcChannel = new BroadcastChannel('rody-sync');
    }
  } catch (e) { _bcChannel = null; }

  function emit(evt, detail, _fromBroadcast) {
    document.dispatchEvent(new CustomEvent(evt, { detail }));
    // ابعت للتبويبات التانية (بس لو الحدث أصلاً من عندنا مش للرد على broadcast)
    if (!_fromBroadcast && _bcChannel) {
      try { _bcChannel.postMessage({ evt, detail, ts: Date.now() }); } catch (e) {}
    }
  }

  // استقبل الرسائل من التبويبات التانية
  if (_bcChannel) {
    _bcChannel.onmessage = (ev) => {
      try {
        const msg = ev && ev.data;
        if (!msg || !msg.evt) return;
        // جبنا أحدث إعدادات من localStorage (التبويب التاني كتب فيها)
        if (msg.evt === 'rody:settings-updated') {
          const fresh = safeRead(KEYS.SETTINGS, null);
          if (fresh) cache.settings = deepMerge(DEFAULT_SETTINGS, fresh);
        } else if (msg.evt === 'rody:products-updated') {
          const fresh = safeRead(KEYS.PRODUCTS, null);
          if (Array.isArray(fresh)) cache.products = fresh;
        } else if (msg.evt === 'rody:categories-updated') {
          const fresh = safeRead(KEYS.CATEGORIES, null);
          if (Array.isArray(fresh)) cache.categories = fresh;
        } else if (msg.evt === 'rody:testimonials-updated') {
          const fresh = safeRead(KEYS.TESTIMONIALS, null);
          if (Array.isArray(fresh)) cache.testimonials = fresh;
        }
        // أعد بث الحدث محلياً (بدون broadcast تاني)
        emit(msg.evt, msg.detail, true);
      } catch (e) { /* تجاهل */ }
    };
  }

  // استقبال تغييرات localStorage من تبويبات أخرى (fallback لو BroadcastChannel مفهوش)
  window.addEventListener('storage', (e) => {
    if (!e || !e.key) return;
    if (e.key === KEYS.SETTINGS) {
      try {
        const fresh = JSON.parse(e.newValue || 'null');
        if (fresh) {
          cache.settings = deepMerge(DEFAULT_SETTINGS, fresh);
          emit('rody:settings-updated', null, true);
        }
      } catch (er) {}
    } else if (e.key === KEYS.PRODUCTS) {
      try {
        const fresh = JSON.parse(e.newValue || 'null');
        if (Array.isArray(fresh)) {
          cache.products = fresh;
          emit('rody:products-updated', null, true);
        }
      } catch (er) {}
    } else if (e.key === KEYS.CATEGORIES) {
      try {
        const fresh = JSON.parse(e.newValue || 'null');
        if (Array.isArray(fresh)) {
          cache.categories = fresh;
          emit('rody:categories-updated', null, true);
        }
      } catch (er) {}
    } else if (e.key === KEYS.TESTIMONIALS) {
      try {
        const fresh = JSON.parse(e.newValue || 'null');
        if (Array.isArray(fresh)) {
          cache.testimonials = fresh;
          emit('rody:testimonials-updated', null, true);
        }
      } catch (er) {}
    }
  });

  function isEqual(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b) return false;
    if (typeof a !== 'object' || a === null || b === null) return a === b;
    try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
  }

  // ===== Cache =====
  const cache = {
    categories: null, products: null, testimonials: null,
    orders: null, settings: null, credentials: null,
    coupons: null, returns: null,
    ready: false
  };

  // 🔧 دفاعي: يدور على client في أكتر من مكان (يحمي من أي shape مختلف)
  function sb() {
    const g = window.__RODY_SB__;
    if (g) {
      // لو تخزين في شكل { client }
      if (g.client && typeof g.client.from === 'function') return g.client;
      // لو تخزين مباشر (client نفسه)
      if (typeof g.from === 'function') return g;
    }
    if (window.RodySupabase && window.RodySupabase.client && typeof window.RodySupabase.client.from === 'function') {
      return window.RodySupabase.client;
    }
    return null;
  }
  function sbReady() { return !!window.__RODY_SUPABASE_READY__ && !!sb(); }

  function adminSessionOn() {
    try { return !!sessionStorage.getItem(KEYS.AUTH); } catch (e) { return false; }
  }
  function forgetSensitiveCache() {
    if (adminSessionOn()) return;
    try {
      localStorage.removeItem(KEYS.ORDERS);
      localStorage.removeItem(KEYS.CREDENTIALS);
      localStorage.removeItem(KEYS.RETURNS);
      localStorage.removeItem(KEYS.RESET_TOKENS);
    } catch (e) {}
  }
  async function rpcOrNull(name, args) {
    const client = sb();
    if (!client || typeof client.rpc !== 'function') return { missing: true, data: null, error: null };
    try {
      const res = await client.rpc(name, args || {});
      const err = res && res.error;
      const msg = (err && (err.message || err.details || '')) || '';
      if (err && (err.code === 'PGRST202' || err.code === '42883' || /could not find the function/i.test(msg) || /schema cache/i.test(msg))) {
        return { missing: true, data: null, error: err };
      }
      return { missing: false, data: res ? res.data : null, error: err || null };
    } catch (e) {
      return { missing: false, data: null, error: e };
    }
  }

  // ===== Admin helpers for the column tables (checkout_drafts, maintenance_requests) =====
  const SETUP_SQL_FILE = 'supabase/abandoned-carts-and-maintenance.sql';
  function tableError(error) {
    const msg = String((error && (error.message || error.details)) || '');
    const missing = error && (error.code === '42P01' || error.code === 'PGRST205' || error.code === 'PGRST204' ||
      /could not find the table|does not exist|schema cache/i.test(msg));
    const e = new Error(msg || 'DB_ERROR');
    e.code = missing ? 'TABLE_MISSING' : (error && error.code) || 'DB_ERROR';
    e.message_ar = missing
      ? 'الجدول ده لسه مش موجود في قاعدة البيانات. شغّل ملف ' + SETUP_SQL_FILE + ' في Supabase (SQL Editor) مرة واحدة.'
      : 'حصلت مشكلة في قاعدة البيانات: ' + (msg || 'خطأ غير معروف');
    return e;
  }
  function requireAdminDb(kind) {
    requireDb(kind);
    if (!sbReady()) {
      const e = new Error('SUPABASE_NOT_READY');
      e.message_ar = 'قاعدة البيانات لسه بتحمّل، جرّب تاني بعد ثواني.';
      throw e;
    }
  }
  function pick(obj, keys) {
    const out = {};
    keys.forEach(k => { if (obj && Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k]; });
    return out;
  }
  async function adminList(table, orderCol) {
    requireAdminDb(table);
    const { data, error } = await sb().from(table).select('*').order(orderCol, { ascending: false }).limit(1000);
    if (error) throw tableError(error);
    return data || [];
  }
  async function adminUpdate(table, id, patch) {
    requireAdminDb(table);
    if (!id || !Object.keys(patch).length) return null;
    const { data, error } = await sb().from(table).update(patch).eq('id', id).select('*').maybeSingle();
    if (error) throw tableError(error);
    return data;
  }
  async function adminDelete(table, id) {
    requireAdminDb(table);
    if (!id) return false;
    const { error } = await sb().from(table).delete().eq('id', id);
    if (error) throw tableError(error);
    return true;
  }

  // ===== Mapping helpers (Supabase row <-> client format) =====
  // كل صف بيتخزن في عمود data من نوع jsonb + id text PK
  function rowToItem(row) {
    if (!row) return null;
    const d = row.data || {};
    return Object.assign({}, d, { _docId: row.id });
  }
  function itemToRow(item, id) {
    const data = Object.assign({}, item);
    delete data._docId;
    return { id: id || item._docId || item.id, data };
  }

  let _privateEmailKey = '';
  // ===== Initial fetch from Supabase =====
  async function fetchAll() {
    if (!sbReady()) return;
    const client = sb();
    try {
      // تحميل كل الجداول بالتوازي بدل انتظار كل طلب للذي يليه.
      const [productsRes, catsRes, testisRes, settingsRes, couponsRes] = await Promise.all([
        client.from(TBL.PRODUCTS).select('id, data').order('id', { ascending: true }),
        client.from(TBL.CATEGORIES).select('id, data, order_index').order('order_index', { ascending: true }),
        client.from(TBL.TESTIMONIALS).select('id, data'),
        client.from(TBL.SETTINGS).select('data').eq('id', 'main').maybeSingle(),
        client.from(TBL.COUPONS).select('id, data')
      ]);
      let returnsRes = { data: [], error: null };
      if (adminSessionOn()) {
        returnsRes = await client.from(TBL.RETURNS).select('id, data').order('id', { ascending: false });
      }
      // Brevo key lives in the admin-only settings_private table (never in the public settings row)
      if (adminSessionOn()) {
        try {
          const pr = await client.from('settings_private').select('data').eq('id', 'main').maybeSingle();
          _privateEmailKey = String((pr && pr.data && pr.data.data && pr.data.data.brevo_api_key) || '');
        } catch (e) { _privateEmailKey = ''; }
      }
      const responses = [productsRes, catsRes, testisRes, settingsRes, couponsRes, returnsRes];
      const failed = responses.find(r => r && r.error);
      if (failed) throw failed.error;

      // بيانات السيرفر هي المصدر النهائي، حتى عندما تكون القائمة فارغة عمدًا.
      cache.products = (productsRes.data || []).map(rowToItem);
      safeWrite(KEYS.PRODUCTS, cache.products);
      emit('rody:products-updated');

      cache.categories = (catsRes.data || []).map(rowToItem);
      safeWrite(KEYS.CATEGORIES, cache.categories);
      emit('rody:categories-updated');

      const testimonials = (testisRes.data || []).map(rowToItem);
      const testiManaged = safeRead('rody_testi_managed_v1', false);
      cache.testimonials = (testimonials.length || testiManaged)
        ? testimonials
        : (Array.isArray(window.DEFAULT_TESTIMONIALS) ? window.DEFAULT_TESTIMONIALS.slice() : []);
      safeWrite(KEYS.TESTIMONIALS, cache.testimonials);
      emit('rody:testimonials-updated');

      if (settingsRes.data && settingsRes.data.data) {
        const merged = deepMerge(DEFAULT_SETTINGS, settingsRes.data.data);
        // الاحتفاظ باللوجو فقط إذا كان السيرفر لا يرسل قيمة له.
        if (merged.brand && !merged.brand.logo) {
          let preserved = '';
          if (cache.settings && cache.settings.brand && cache.settings.brand.logo) preserved = cache.settings.brand.logo;
          if (!preserved) {
            try {
              const c = JSON.parse(localStorage.getItem('rody_logo_cache_v1') || 'null');
              if (c && c.url) preserved = c.url;
            } catch (e) {}
          }
          if (preserved) merged.brand.logo = preserved;
        }
        if (merged.brand && merged.brand.logo) {
          try { localStorage.setItem('rody_logo_cache_v1', JSON.stringify({ url: merged.brand.logo, ts: Date.now() })); } catch (e) {}
        }
        cache.settings = merged;
        safeWrite(KEYS.SETTINGS, cache.settings);
        emit('rody:settings-updated');
      }

      cache.coupons = (couponsRes.data || []).map(rowToItem);
      safeWrite(KEYS.COUPONS, cache.coupons);
      emit('rody:coupons-updated');

      cache.returns = (returnsRes.data || []).map(rowToItem);
      safeWrite(KEYS.RETURNS, cache.returns);
      emit('rody:returns-updated');

      // لا تُظهر الصفحة إلا بعد اكتمال البيانات الحديثة من السيرفر.
      try { document.dispatchEvent(new CustomEvent('rody:data-fresh')); } catch (e) {}
      console.log('[SBT] ✓ تم تحميل البيانات من Supabase بالتوازي');
    } catch (err) {
      console.warn('[SBT] fetchAll error — تم الإبقاء على الكاش مؤقتًا:', err);
    }
  }

  // ===== Realtime subscriptions =====
  function startRealtime() {
    if (!sbReady()) return;
    const client = sb();

    // قناة شاملة لكل التغييرات (تحديث فوري بدون refresh)
    const channel = client.channel('rody-realtime');

    channel.on('postgres_changes', { event: '*', schema: 'public', table: TBL.PRODUCTS }, payload => {
      handleRealtimeChange('products', payload);
    });
    channel.on('postgres_changes', { event: '*', schema: 'public', table: TBL.CATEGORIES }, payload => {
      handleRealtimeChange('categories', payload);
    });
    channel.on('postgres_changes', { event: '*', schema: 'public', table: TBL.TESTIMONIALS }, payload => {
      handleRealtimeChange('testimonials', payload);
    });
    channel.on('postgres_changes', { event: '*', schema: 'public', table: TBL.SETTINGS }, payload => {
      // only the 'main' row is the store settings ('seo_build' holds the SEO build status)
      if (payload.new && payload.new.id && payload.new.id !== 'main') {
        if (payload.new.id === 'seo_build') emit('rody:seo-build-updated', payload.new.data || {});
        return;
      }
      if (payload.new && payload.new.data) {
        const merged = deepMerge(DEFAULT_SETTINGS, payload.new.data);
        // ✅ حماية اللوجو من الاختفاء عند تحديث Realtime
        if (merged.brand && !merged.brand.logo) {
          let preserved = '';
          if (cache.settings && cache.settings.brand && cache.settings.brand.logo) {
            preserved = cache.settings.brand.logo;
          } else {
            try {
              const c = JSON.parse(localStorage.getItem('rody_logo_cache_v1') || 'null');
              if (c && c.url) preserved = c.url;
            } catch (e) {}
          }
          if (preserved) merged.brand.logo = preserved;
        } else if (merged.brand && merged.brand.logo) {
          try { localStorage.setItem('rody_logo_cache_v1', JSON.stringify({ url: merged.brand.logo, ts: Date.now() })); } catch (e) {}
        }
        cache.settings = merged;
        safeWrite(KEYS.SETTINGS, cache.settings);
        emit('rody:settings-updated');
      }
    });
    if (adminSessionOn()) channel.on('postgres_changes', { event: '*', schema: 'public', table: TBL.ORDERS }, payload => {
      handleRealtimeChange('orders', payload);
    });
    channel.on('postgres_changes', { event: '*', schema: 'public', table: TBL.COUPONS }, payload => {
      handleRealtimeChange('coupons', payload);
    });
    if (adminSessionOn()) channel.on('postgres_changes', { event: '*', schema: 'public', table: TBL.RETURNS }, payload => {
      handleRealtimeChange('returns', payload);
    });

    channel.subscribe(status => {
      if (status === 'SUBSCRIBED') console.log('[SBT] ✓ Real-time subscribed');
    });
  }

  function handleRealtimeChange(kind, payload) {
    const cacheKeyMap = {
      products: 'products', categories: 'categories', testimonials: 'testimonials',
      orders: 'orders', coupons: 'coupons', returns: 'returns'
    };
    const storeKeyMap = {
      products: KEYS.PRODUCTS, categories: KEYS.CATEGORIES, testimonials: KEYS.TESTIMONIALS,
      orders: KEYS.ORDERS, coupons: KEYS.COUPONS, returns: KEYS.RETURNS
    };
    const eventMap = {
      products: 'rody:products-updated', categories: 'rody:categories-updated',
      testimonials: 'rody:testimonials-updated', orders: 'rody:orders-updated',
      coupons: 'rody:coupons-updated', returns: 'rody:returns-updated'
    };

    const list = (cache[cacheKeyMap[kind]] || []).slice();
    if (payload.eventType === 'DELETE') {
      const id = payload.old && payload.old.id;
      const filtered = list.filter(x => (x._docId || x.id) !== id);
      cache[cacheKeyMap[kind]] = filtered;
    } else {
      const row = payload.new;
      if (!row) return;
      const item = rowToItem(row);
      // ✅ تفريد صارم: إزالة أي عنصر بنفس الـ _docId أو (للآراء) بنفس بصمة المحتوى
      let cleaned = list.filter(x => (x._docId || x.id) !== item._docId);
      if (kind === 'testimonials') {
        const fp = (item.name||'').trim().toLowerCase() + '|' + (item.text||'').trim();
        if (fp) {
          cleaned = cleaned.filter(x => {
            const xfp = (x.name||'').trim().toLowerCase() + '|' + (x.text||'').trim();
            return xfp !== fp;
          });
        }
      }
      cleaned.push(item);
      cache[cacheKeyMap[kind]] = cleaned;
    }
    safeWrite(storeKeyMap[kind], cache[cacheKeyMap[kind]]);
    emit(eventMap[kind]);
  }

  // ===== Init from cache + defaults =====
  // تغيير النسخة يمسح بيانات الإصدارات القديمة التي كانت تسبب ظهور محتوى سابق.
  const CACHE_VERSION = '2026-12-14-sbt-2';
  try {
    if (localStorage.getItem('rody_cache_version') !== CACHE_VERSION) {
      [KEYS.CATEGORIES, KEYS.PRODUCTS, KEYS.SETTINGS, KEYS.TESTIMONIALS, KEYS.COUPONS, KEYS.RETURNS]
        .forEach(k => localStorage.removeItem(k));
      localStorage.setItem('rody_cache_version', CACHE_VERSION);
    }
  } catch (e) {}

  function bootstrap() {
    forgetSensitiveCache();
    const cachedCats     = safeRead(KEYS.CATEGORIES, null);
    const cachedProds    = safeRead(KEYS.PRODUCTS, null);
    const cachedTestis   = safeRead(KEYS.TESTIMONIALS, null);
    const cachedSettings = safeRead(KEYS.SETTINGS, null);
    const cachedCoupons  = safeRead(KEYS.COUPONS, null);
    const cachedReturns  = safeRead(KEYS.RETURNS, null);

    cache.categories   = (cachedCats && cachedCats.length)   ? cachedCats   : (window.DEFAULT_CATEGORIES || []);
    cache.products     = (cachedProds && cachedProds.length) ? cachedProds  : (window.DEFAULT_PRODUCTS || []);
    // ✅ احترام تدخّل الأدمن: لو الأدمن تدخّل قبل كده، نستخدم الكاش حتى لو فاضي — مفيش رجوع للـ defaults
    const _testiManagedBoot = safeRead('rody_testi_managed_v1', false);
    if (_testiManagedBoot) {
      cache.testimonials = Array.isArray(cachedTestis) ? cachedTestis : [];
    } else {
      cache.testimonials = (cachedTestis && cachedTestis.length) ? cachedTestis : (window.DEFAULT_TESTIMONIALS || []);
    }
    cache.settings     = cachedSettings ? deepMerge(DEFAULT_SETTINGS, cachedSettings) : DEFAULT_SETTINGS;
    cache.coupons      = cachedCoupons || [];
    cache.returns      = cachedReturns || [];
    cache.ready = true;
    emit('rody:store-ready');
  }

  // 🔧 دفاعي محسّن: نضمن إن fetchAll+realtime بيشتغلوا مهما كان ترتيب التحميل
  let _initDone = false;
  function _initFromSupabase() {
    if (_initDone) return true;
    if (!sbReady()) return false;
    _initDone = true;
    console.log('[SBT] ▶ بدء التحميل من Supabase...');
    fetchAll()
      .then(() => startRealtime())
      .catch(err => {
        _initDone = false; // نسمح بإعادة المحاولة لو فشل
        console.error('[SBT] ❌ init error:', err);
        try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: 'init', error: err } })); } catch(e) {}
      });
    return true;
  }
  // 1) استماع للحدث
  document.addEventListener('rody:supabase-ready', _initFromSupabase);
  // 2) لو الحدث اتفات قبل ما نسجّل (init.js أسرع من store.js)
  if (window.__RODY_SUPABASE_READY__) {
    setTimeout(_initFromSupabase, 0);
  }
  // 0) وضع بدون قاعدة بيانات: البيانات الافتراضية جاهزة — اعرض الصفحة فوراً
  function _goOffline() {
    if (_initDone) return;
    _initDone = true;
    try { clearInterval(_pollIv); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('rody:data-fresh', { detail: { offline: true } })); } catch (e) {}
  }
  document.addEventListener('rody:supabase-offline', _goOffline);
  // 3) Polling احتياطي شامل — يشتغل حتى لو الحدث ضاع تماماً
  let _pollTries = 0;
  const _pollIv = setInterval(() => {
    _pollTries++;
    if (_initDone) { clearInterval(_pollIv); return; }
    if (sbReady()) {
      clearInterval(_pollIv);
      _initFromSupabase();
    } else if (_pollTries > 150) {
      clearInterval(_pollIv);
      console.warn('[SBT] ⚠️ Supabase لم يجهز خلال 15 ثانية — الموقع سيشتغل محلياً فقط.');
      try {
        document.dispatchEvent(new CustomEvent('rody:save-error', {
          detail: {
            kind: 'connection',
            error: { message: 'تعذّر الاتصال بقاعدة البيانات — الحفظ سيكون محلياً فقط. تأكد من الإنترنت وSQL Schema.' }
          }
        }));
      } catch(e) {}
    }
  }, 100);

  function genCode(prefix = '') {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return (prefix ? prefix.toUpperCase() + '-' : '') + s;
  }

  function newDocId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
  }

  // ===== Public API =====
  window.NanoStore = {
    init() { if (!cache.ready) bootstrap(); return this; },
    isReady() { return cache.ready; },

    // ===== Getters =====
    getCategories()   { return cache.categories || []; },
    getProducts()     { return (cache.products || []).filter(p => p.active !== false); },
    getAllProducts()  { return cache.products || []; },
    getTestimonials() { return cache.testimonials || []; },
    getSettings()     {
      const s = lockBrand(cache.settings || DEFAULT_SETTINGS);
      if (!_privateEmailKey) return s;
      return Object.assign({}, s, { email: Object.assign({}, s.email || {}, { brevo_api_key: _privateEmailKey }) });
    },
    getCoupons()      { return cache.coupons || []; },
    getReturns()      { return cache.returns || []; },
    getDefaultSettings() { return lockBrand(JSON.parse(JSON.stringify(DEFAULT_SETTINGS))); },
    isOnline() { return !isOffline() && sbReady(); },
    isConfigured() { return !isOffline(); },
    offlineMessage() { return OFFLINE_MSG; },

    // ===== 🛒 Abandoned checkouts (table checkout_drafts) =====
    // Storefront: best-effort save of what the customer typed in checkout
    // (phone / email / name / governorate + cart). fetch + keepalive so the
    // last save still goes out when the tab closes. Never throws.
    saveCheckoutDraft(id, data) {
      if (isOffline() || !id || !data) return Promise.resolve(false);
      const cfg = window.RODY_SUPABASE_CONFIG || {};
      const base = String(cfg.url || '').replace(/\/$/, '');
      if (!base || !cfg.anonKey) return Promise.resolve(false);
      try {
        return fetch(base + '/rest/v1/rpc/sbt_save_checkout_draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey },
          body: JSON.stringify({ p_id: id, p_data: data }),
          keepalive: true
        }).then(r => r.ok).catch(() => false);
      } catch (e) { return Promise.resolve(false); }
    },
    // Admin
    async getCheckoutDrafts() {
      return adminList('checkout_drafts', 'updated_at');
    },
    async updateCheckoutDraft(id, patch) {
      return adminUpdate('checkout_drafts', id, pick(patch, ['status', 'admin_note', 'contacted_at']));
    },
    async deleteCheckoutDraft(id) {
      return adminDelete('checkout_drafts', id);
    },

    // ===== 🔧 Maintenance requests (table maintenance_requests, form on /warranty) =====
    async getMaintenanceRequests() {
      return adminList('maintenance_requests', 'created_at');
    },
    async updateMaintenanceRequest(id, patch) {
      return adminUpdate('maintenance_requests', id, pick(patch, ['status', 'admin_note']));
    },
    async deleteMaintenanceRequest(id) {
      return adminDelete('maintenance_requests', id);
    },

    // ===== Settings =====
    async saveSettings(partial) {
      requireDb('settings');
      if (partial && partial.email && typeof partial.email.brevo_api_key === 'string' && partial.email.brevo_api_key.trim()) {
        _privateEmailKey = partial.email.brevo_api_key.trim();
      }
      const merged = lockBrand(deepMerge(cache.settings || DEFAULT_SETTINGS, partial));
      // keep the secret only in memory; the database moves it to settings_private
      const publicCopy = Object.assign({}, merged, { email: Object.assign({}, merged.email || {}, { brevo_api_key: '' }) });
      cache.settings = publicCopy;
      safeWrite(KEYS.SETTINGS, publicCopy);
      emit('rody:settings-updated');
      if (sbReady()) {
        const { error } = await sb().from(TBL.SETTINGS).upsert({ id: 'main', data: merged });
        if (error) {
          console.error('[SBT] ❌ فشل حفظ الإعدادات على Supabase:', error);
          try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: 'settings', error } })); } catch(e) {}
          throw error;
        }
        console.log('[SBT] ✓ تم حفظ الإعدادات على السيرفر');
      } else {
        console.warn('[SBT] ⚠️ Supabase غير جاهز — الإعدادات اتخزنت محلياً فقط');
      }
      return merged;
    },

    // ===== 🔎 SEO pages (Google) =====
    // Status of the last static-pages build: settings row id='seo_build'
    // (written by supabase/functions/trigger-seo-build and the GitHub workflow).
    async getSeoBuildStatus() {
      if (isOffline() || !sbReady()) return null;
      try {
        const { data, error } = await sb().from(TBL.SETTINGS).select('data,updated_at').eq('id', 'seo_build').maybeSingle();
        if (error || !data) return null;
        return Object.assign({ updated_at: data.updated_at }, data.data || {});
      } catch (e) { return null; }
    },
    // Asks the edge function to start the GitHub "seo-build" workflow.
    async requestSeoBuild() {
      requireDb('seo-build');
      const cfg = window.RODY_SUPABASE_CONFIG || {};
      const base = String(cfg.url || '').replace(/\/$/, '');
      let token = '';
      try { const r = await sb().auth.getSession(); token = (r.data && r.data.session && r.data.session.access_token) || ''; } catch (e) {}
      if (!base || !cfg.anonKey) throw new Error('إعدادات قاعدة البيانات غير مكتملة');
      if (!token) throw new Error('لازم تسجل دخول بحساب أدمن الأول');
      const res = await fetch(base + '/functions/v1/trigger-seo-build', {
        method: 'POST',
        headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: '{}'
      });
      let body = {};
      try { body = await res.json(); } catch (e) {}
      if (!res.ok) throw new Error(body.message_ar || ('فشل التشغيل (' + res.status + ')'));
      return body;
    },

    // ===== Categories =====
    async saveCategories(list) {
      requireDb('categories');
      cache.categories = list.slice();
      safeWrite(KEYS.CATEGORIES, list);
      emit('rody:categories-updated');
      if (sbReady()) {
        const client = sb();
        // حذف الموجودين القدام، ثم إعادة إدراج المرتبين
        const { data: existing, error: selErr } = await client.from(TBL.CATEGORIES).select('id');
        if (selErr) {
          console.error('[SBT] ❌ فشل قراءة الأقسام من Supabase:', selErr);
          try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: 'categories', error: selErr } })); } catch(e) {}
          throw selErr;
        }
        const existingIds = (existing || []).map(r => r.id);
        const newIds = list.map(c => c._docId || c.id).filter(Boolean);
        const toDelete = existingIds.filter(id => !newIds.includes(id));
        if (toDelete.length) {
          const { error: delErr } = await client.from(TBL.CATEGORIES).delete().in('id', toDelete);
          if (delErr) {
            console.error('[SBT] ❌ فشل حذف أقسام قديمة:', delErr);
            try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: 'categories-del', error: delErr } })); } catch(e) {}
            throw delErr;
          }
        }
        // upsert الكل
        const rows = list.map((c, idx) => {
          const id = c._docId || c.id || newDocId('cat');
          const data = Object.assign({}, c);
          delete data._docId;
          const slug = String(data.slug || '').trim() || null;   // SEO page /c/<slug>/
          return { id, data, order_index: idx, slug };
        });
        if (rows.length) {
          const { error: upErr } = await client.from(TBL.CATEGORIES).upsert(rows);
          if (upErr) {
            console.error('[SBT] ❌ فشل حفظ الأقسام على Supabase:', upErr);
            try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: 'categories-up', error: upErr } })); } catch(e) {}
            throw upErr;
          }
          console.log('[SBT] ✓ تم حفظ الأقسام على السيرفر:', rows.length);
        }
      } else {
        console.warn('[SBT] ⚠️ Supabase غير جاهز — الأقسام اتخزنت محلياً فقط');
      }
    },

    // ===== Products =====
    async saveProduct(product) {
      requireDb('product');
      const list = (cache.products || []).slice();
      const id = product._docId || product.id || newDocId('p');
      product.id = id;
      product.updated_at = new Date().toISOString();
      if (!product.created_at) product.created_at = product.updated_at;
      const idx = list.findIndex(p => (p._docId || p.id) === id);
      if (idx >= 0) list[idx] = Object.assign({}, list[idx], product, { _docId: id });
      else list.push(Object.assign({}, product, { _docId: id }));
      cache.products = list;
      safeWrite(KEYS.PRODUCTS, list);
      emit('rody:products-updated');
      if (sbReady()) {
        // Save the MERGED record: hide/unhide pass a partial product ({ id, active })
        // and must not wipe the rest of the row.
        const merged = list.find(p => (p._docId || p.id) === id) || product;
        const data = Object.assign({}, merged);
        delete data._docId;
        const slug = String(data.slug || '').trim() || null;   // SEO page /p/<slug>/
        const { error } = await sb().from(TBL.PRODUCTS).upsert({ id, data, slug });
        if (error) {
          console.error('[SBT] ❌ فشل حفظ المنتج على Supabase:', error);
          try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: 'product', error } })); } catch(e) {}
          throw error;
        }
        console.log('[SBT] ✓ تم حفظ المنتج على السيرفر:', id);
      } else {
        console.warn('[SBT] ⚠️ Supabase غير جاهز — المنتج اتخزن محلياً فقط:', id);
      }
      return id;
    },
    async hideProduct(id) {
      return this.saveProduct({ _docId: id, id, active: false });
    },
    async unhideProduct(id) {
      return this.saveProduct({ _docId: id, id, active: true });
    },
    async deleteProduct(id) {
      requireDb('product-delete');
      cache.products = (cache.products || []).filter(p => (p._docId || p.id) !== id);
      safeWrite(KEYS.PRODUCTS, cache.products);
      emit('rody:products-updated');
      if (sbReady()) {
        const { error } = await sb().from(TBL.PRODUCTS).delete().eq('id', id);
        if (error) {
          console.error('[SBT] ❌ فشل حذف المنتج من Supabase:', error);
          try { document.dispatchEvent(new CustomEvent('rody:save-error', { detail: { kind: 'product-delete', error } })); } catch(e) {}
          throw error;
        }
      }
    },

    // ===== Testimonials =====
    async saveTestimonial(item) {
      requireDb('saveTestimonial');
      const list = (cache.testimonials || []).slice();
      const id = item._docId || newDocId('t');
      // ✅ إزالة أي تكرار سابق بنفس _docId أو بنفس بصمة المحتوى
      const contentFp = (item.name||'').trim().toLowerCase() + '|' + (item.text||'').trim();
      const dedup = list.filter(t => {
        if (!t) return false;
        if ((t._docId || t.id) === id) return false;
        // لو عنصر بدون _docId وبنفس المحتوى، شيله (دي بقايا من تكرار سابق)
        if (!t._docId && contentFp && ((t.name||'').trim().toLowerCase() + '|' + (t.text||'').trim()) === contentFp) return false;
        return true;
      });
      const payload = Object.assign({ _docId: id }, item);
      dedup.push(payload);
      cache.testimonials = dedup;
      safeWrite(KEYS.TESTIMONIALS, dedup);
      safeWrite('rody_testi_managed_v1', true); // ✅ الأدمن تدخّل — منع رجوع الـ defaults
      emit('rody:testimonials-updated');
      if (sbReady()) {
        try {
          const data = Object.assign({}, item); delete data._docId;
          const { error } = await sb().from(TBL.TESTIMONIALS).upsert({ id, data });
          if (error) throw error;
        } catch (err) {
          console.warn('[SBT] saveTestimonial server error:', err);
        }
      }
      return id;
    },
    async deleteTestimonial(id) {
      requireDb('deleteTestimonial');
      if (!id) throw new Error('معرّف الرأي غير صالح');
      // امسح فوراً من الكاش المحلي
      cache.testimonials = (cache.testimonials || []).filter(t => (t._docId || t.id) !== id);
      safeWrite(KEYS.TESTIMONIALS, cache.testimonials);
      safeWrite('rody_testi_managed_v1', true); // ✅ الأدمن تدخّل — منع رجوع الـ defaults
      emit('rody:testimonials-updated');
      if (sbReady()) {
        try {
          const { error } = await sb().from(TBL.TESTIMONIALS).delete().eq('id', id);
          if (error) throw error;
        } catch (err) {
          console.warn('[SBT] deleteTestimonial server error:', err);
          // حتى لو فشل السيرفر، الحذف المحلي اتم — نضمن إنه مفيش رجوع للـ defaults
        }
      }
      return true;
    },

    // ===== Orders =====
    generateOrderNumber() {
      const ts = Date.now().toString(36).toUpperCase();
      const rnd = Math.random().toString(36).slice(2, 5).toUpperCase();
      return 'SBT-' + ts.slice(-6) + rnd;
    },
    generateOrderPassword() {
      return Math.floor(1000 + Math.random() * 9000).toString();
    },
    generateCourierToken() {
      return Math.random().toString(36).slice(2, 12).toUpperCase();
    },

    // 🆕 جلب أحدث بيانات منتج مباشرة من قاعدة البيانات (مش من الكاش)
    // علشان نتأكد إن المخزون اللي بنحجزه هو الأحدث فعلاً (Race-Condition Safe)
    async _fetchLatestProduct(productId) {
      if (!sbReady() || !productId) return null;
      try {
        const { data: row } = await sb().from(TBL.PRODUCTS).select('id, data').eq('id', productId).maybeSingle();
        if (!row) return null;
        const p = Object.assign({ _docId: row.id }, row.data || {});
        return p;
      } catch (e) { return null; }
    },
    // 🆕 التحقق من إن المخزون الحقيقي على السيرفر كافي للأوردر قبل ما يتسجل
    async verifyStockForOrder(order) {
      if (!sbReady() || !Array.isArray(order.items)) return { ok: true };
      for (const it of order.items) {
        const p = await this._fetchLatestProduct(it.product_id);
        if (!p) continue;
        if (p.made_to_order) continue;
        let available = Infinity; // 🔧 الافتراضي = غير محدود (untracked)
        if (it.selected_color && Array.isArray(p.variants) && p.variants.length) {
          const v = p.variants.find(x => x.name === it.selected_color);
          if (v) {
            // لو الـ variant بيتعقب مخزون (stock != null) → نستخدمه
            // لو null → غير متتبع = غير محدود
            available = v.stock != null ? Number(v.stock) : Infinity;
          } else {
            // اللون مش موجود في variants → نرجع للمخزون العام
            available = p.stock != null ? Number(p.stock) : Infinity;
          }
        } else {
          available = p.stock != null ? Number(p.stock) : Infinity;
        }
        if (available < Number(it.quantity || 0)) {
          return {
            ok: false,
            product_name: p.name || it.product_name || '',
            selected_color: it.selected_color || '',
            available: available === Infinity ? 0 : available,
            requested: Number(it.quantity || 0)
          };
        }
      }
      return { ok: true };
    },
    async submitOrder(order, turnstileToken) {
      const cfg = window.RODY_SUPABASE_CONFIG || {};
      const securityCfg = window.RODY_TURNSTILE_CONFIG || {};
      function fail(code, message_ar, details) {
        const error = new Error(code);
        Object.assign(error, { code, message_ar, details });
        return error;
      }
      // 📴 بدون Supabase: الطلب بيتبعت كامل على واتساب برقم طلب محلي
      if (isOffline()) {
        const now = new Date().toISOString();
        return Object.assign({}, order, {
          order_number: this.generateOrderNumber(),
          order_password: '',
          created_at: now,
          payment_status: 'pending',
          shipping_status: 'pending',
          _offline: true
        });
      }
      const tsRequired = !!String(securityCfg.siteKey || '').trim();
      if (tsRequired && (typeof turnstileToken !== 'string' || !turnstileToken || turnstileToken.length > 2048)) {
        throw fail('TURNSTILE_REQUIRED', 'يرجى إكمال التحقق الأمني قبل تأكيد الطلب');
      }
      if (!tsRequired || typeof turnstileToken !== 'string' || turnstileToken.length > 2048) turnstileToken = '';
      const endpoint = securityCfg.endpoint || (cfg.url && cfg.url.replace(/\/$/, '') + '/functions/v1/submit-order');
      if (!endpoint || !cfg.anonKey) {
        throw fail('ORDER_SAVE_FAILED', 'إعدادات حفظ الطلب الآمن غير مكتملة. تواصل مع إدارة المتجر');
      }
      let response, result;
      const compactOrder = Object.assign({}, order, {
        items: (Array.isArray(order.items) ? order.items : []).map(item => {
          const { product_image: _ignoredImage, ...compact } = item;
          return compact;
        })
      });
      try {
        // لا يوجد مسار بديل لإنشاء الطلب مباشرة أو حفظه محليًا عند الفشل.
        response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey },
          body: JSON.stringify({ order: compactOrder, turnstileToken }),
          signal: AbortSignal.timeout(30000)
        });
        result = await response.json();
      } catch (_) {
        throw fail('ORDER_SAVE_FAILED', 'تعذر استلام نتيجة الطلب. تحقق من البريد أو تواصل معنا قبل إعادة الإرسال لتجنب التكرار');
      }
      if (!response.ok) {
        throw fail(result.code || 'ORDER_SAVE_FAILED', result.message_ar || 'تعذر حفظ الطلب، يرجى المحاولة مرة أخرى', result.details);
      }
      const data = result.order;
      if (!data || !data.order_number || !data.order_password) {
        throw fail('ORDER_VERIFY_FAILED', 'تعذر التحقق من نتيجة حفظ الطلب. تواصل مع إدارة المتجر قبل إعادة الإرسال');
      }
      const id = data.order_number;
      const orders = safeRead(KEYS.ORDERS, []) || [];
      safeWrite(KEYS.ORDERS, [Object.assign({ _docId: id }, data), ...orders.filter(o => o.order_number !== id)]);
      try { this.invalidateTiersCache(); } catch (_) {}
      try { document.dispatchEvent(new CustomEvent('rody:orders-updated')); } catch (_) {}
      // تحديث الكاش فقط؛ خصم المخزون يتم في معاملة الخادم مع إنشاء الطلب.
      if (sbReady()) {
        Promise.resolve().then(async () => {
          for (const item of data.items || []) {
            const fresh = await this._fetchLatestProduct(item.product_id);
            if (!fresh) continue;
            const idx = (cache.products || []).findIndex(p => (p._docId || p.id) === item.product_id);
            if (idx >= 0) cache.products[idx] = fresh;
          }
          safeWrite(KEYS.PRODUCTS, cache.products || []);
          emit('rody:products-updated');
        }).catch(() => {});
      }
      // order confirmation email is sent by the submit-order edge function (server side)
      return data;
    },
    // 🆕 إرجاع المخزون لما الأوردر يتلغى/يترجع
    async _restoreStock(order) {
      if (!sbReady() || !Array.isArray(order.items)) return;
      for (const it of order.items) {
        const fresh = await this._fetchLatestProduct(it.product_id);
        const p = fresh || (cache.products || []).find(x => (x._docId || x.id) === it.product_id);
        if (!p || p.made_to_order) continue;
        const qty = Number(it.quantity || 0);
        if (qty <= 0) continue; // أمان: لو الكمية صفر أو سالبة منعملش حاجة
        const updated = Object.assign({}, p);
        let touched = false;
        if (it.selected_color && Array.isArray(p.variants) && p.variants.length) {
          // ندور على الـ variant بـ selected_color
          const targetVariant = p.variants.find(v => v.name === it.selected_color);
          if (targetVariant && targetVariant.stock != null) {
            // الـ variant متتبع → نرجّع ليه الكمية
            updated.variants = p.variants.map(v => {
              if (v.name === it.selected_color && v.stock != null) {
                return Object.assign({}, v, { stock: (Number(v.stock) || 0) + qty });
              }
              return v;
            });
            touched = true;
          } else if (p.stock != null) {
            // الـ variant مش متتبع لكن المنتج ليه مخزون عام → نرجّع للعام
            updated.stock = (Number(p.stock) || 0) + qty;
            touched = true;
          }
          // لو مفيش مخزون متتبع أصلاً (null variant + null product) → منعملش حاجة (غير محدود)
        } else if (p.stock != null) {
          // منتج بدون variants (أو العميل ما اختارش لون) → نرجّع للمخزون العام
          updated.stock = (Number(p.stock) || 0) + qty;
          touched = true;
        }
        if (!touched) {
          console.log('[SBT] ℹ️ المنتج غير متتبع المخزون، تخطي الإرجاع:', p.name || it.product_id);
          continue;
        }
        updated.updated_at = new Date().toISOString();
        const id = p._docId || p.id;
        const data = Object.assign({}, updated);
        delete data._docId;
        const { error: sErr } = await sb().from(TBL.PRODUCTS).upsert({ id, data });
        if (sErr) throw new Error('تعذر تحديث المخزون: ' + (sErr.message || ''));
        try {
          const idx = (cache.products || []).findIndex(x => (x._docId || x.id) === it.product_id);
          if (idx >= 0) cache.products[idx] = Object.assign({ _docId: id }, data);
        } catch(e) {}
      }
      try { document.dispatchEvent(new CustomEvent('rody:products-updated')); } catch(e) {}
    },
    async _decrementStock(order) {
      if (!sbReady() || !Array.isArray(order.items)) return;
      for (const it of order.items) {
        // 🆕 نقرأ أحدث نسخة من المنتج من DB (مش من cache) علشان نخصم من رقم صحيح
        const fresh = await this._fetchLatestProduct(it.product_id);
        const p = fresh || (cache.products || []).find(x => (x._docId || x.id) === it.product_id);
        if (!p || p.made_to_order) continue;
        const qty = Number(it.quantity || 0);
        if (qty <= 0) continue;
        const updated = Object.assign({}, p);
        let touched = false;
        if (it.selected_color && Array.isArray(p.variants) && p.variants.length) {
          const targetVariant = p.variants.find(v => v.name === it.selected_color);
          if (targetVariant && targetVariant.stock != null) {
            // نخصم من الـ variant المتتبع
            updated.variants = p.variants.map(v => {
              if (v.name === it.selected_color && v.stock != null) {
                return Object.assign({}, v, { stock: Math.max(0, Number(v.stock) - qty) });
              }
              return v;
            });
            touched = true;
          } else if (p.stock != null) {
            updated.stock = Math.max(0, (Number(p.stock) || 0) - qty);
            touched = true;
          }
        } else if (p.stock != null) {
          updated.stock = Math.max(0, (Number(p.stock) || 0) - qty);
          touched = true;
        }
        if (!touched) {
          console.log('[SBT] ℹ️ المنتج غير متتبع المخزون، تخطي الخصم:', p.name || it.product_id);
          continue;
        }
        updated.updated_at = new Date().toISOString();
        const id = p._docId || p.id;
        const data = Object.assign({}, updated);
        delete data._docId;
        const { error: sErr } = await sb().from(TBL.PRODUCTS).upsert({ id, data });
        if (sErr) throw new Error('تعذر تحديث المخزون: ' + (sErr.message || ''));
        // حدّث الكاش المحلي فوراً علشان أي شخص يفتح الصفحة يشوف الرقم الجديد
        try {
          const idx = (cache.products || []).findIndex(x => (x._docId || x.id) === it.product_id);
          if (idx >= 0) cache.products[idx] = Object.assign({ _docId: id }, data);
        } catch(e) {}
      }
      // إطلاق حدث تحديث المنتجات علشان الـ UI يرسم الحالة الجديدة
      try { document.dispatchEvent(new CustomEvent('rody:products-updated')); } catch(e) {}
    },
    async getAllOrders() {
      if (!this.isLoggedIn()) return [];
      if (sbReady()) {
        try {
          // ✅ نرتب بـ created_at من DB مباشرة (أدق من ترتيب الـ id)
          const { data: rows, error } = await sb()
            .from(TBL.ORDERS)
            .select('id, data, created_at')
            .order('created_at', { ascending: false });

          if (error) {
            console.error('[SBT] ❌ فشل قراءة الأوردرات من Supabase:', error);
            // fallback للكاش المحلي
            return safeRead(KEYS.ORDERS, []) || [];
          }

          const list = (rows || []).map(rowToItem).sort((a,b) => {
            const ta = new Date(a.created_at || 0).getTime();
            const tb = new Date(b.created_at || 0).getTime();
            return tb - ta;
          });
          safeWrite(KEYS.ORDERS, list);
          return list;
        } catch (e) {
          console.error('[SBT] ❌ خطأ في getAllOrders:', e);
          return safeRead(KEYS.ORDERS, []) || [];
        }
      }
      return safeRead(KEYS.ORDERS, []) || [];
    },
    onOrdersChange(cb) {
      // 1) Initial fetch
      this.getAllOrders().then(list => { try { cb(list); } catch(e){} }).catch(()=>{});
      // 2) Live updates via custom event
      const handler = async () => {
        try { const list = await this.getAllOrders(); cb(list); } catch(e){}
      };
      document.addEventListener('rody:orders-updated', handler);
      return () => document.removeEventListener('rody:orders-updated', handler);
    },

    // ===========================================================
    // 👑 نظام الرتب الذكي (Customer Tiers / Loyalty) — مستورد من موقع AMIRA
    // ===========================================================
    // يحدد رتبة العميل بناءً على تشابه بيانات الأوردرات
    // (Phone · Email · Name · Address) وحساب عددها وإجماليها
    _normPhone(p) {
      // نشيل أي حرف غير رقم، ثم ناخد آخر 10 أرقام (يغطي EG/SA/US)
      const d = String(p || '').replace(/\D/g, '');
      if (!d) return '';
      return d.length > 10 ? d.slice(-10) : d;
    },
    _normEmail(e) {
      return String(e || '').trim().toLowerCase();
    },
    _normName(n) {
      return String(n || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/[\u064B-\u065F\u0670]/g, ''); // شيل التشكيل
    },
    _normAddr(a) {
      return String(a || '')
        .trim()
        .toLowerCase()
        .replace(/[\s,.\-]+/g, ' ')
        .trim();
    },
    // مفتاح العميل — أولوية للإيميل، ثم الفون، ثم الاسم+العنوان
    _customerKey(order) {
      if (!order) return 'unknown:none';
      const email = this._normEmail(order.email);
      if (email) return 'em:' + email;
      const phone = this._normPhone(order.phone);
      if (phone) return 'ph:' + phone;
      const bphone = this._normPhone(order.backup_phone);
      if (bphone) return 'ph:' + bphone;
      const name = this._normName(order.full_name);
      const addr = this._normAddr(order.address);
      if (name && addr) return 'na:' + name + '|' + addr;
      if (name) return 'nm:' + name;
      // 🔧 بدل random (اللي بيخلي كل نداء يدي key مختلف) نستخدم order_number الثابت
      return 'unknown:' + (order.order_number || order.id || '_');
    },
    // فحص تشابه أوردرين (للدمج الذكي)
    _sameCustomer(a, b) {
      if (!a || !b) return false;
      const ea = this._normEmail(a.email), eb = this._normEmail(b.email);
      if (ea && eb && ea === eb) return true;
      const pa = this._normPhone(a.phone), pb = this._normPhone(b.phone);
      if (pa && pb && pa === pb) return true;
      const na = this._normName(a.full_name), nb = this._normName(b.full_name);
      const aa = this._normAddr(a.address), ab = this._normAddr(b.address);
      if (na && nb && na === nb && aa && ab && aa === ab) return true;
      return false;
    },
    // إعدادات عتبات الرتب (قابلة للتعديل لاحقاً من الإعدادات)
    TIER_RULES: {
      verified_min: 2,    // عميل موثّق: أوردرين أو أكتر
      gold_min: 4,        // VIP ذهبي: 4+ أوردرات
      gold_amount: 500,   // أو إنفاق $500+
      platinum_min: 8,    // VIP بلاتينيوم: 8+ أوردرات
      platinum_amount: 1500
    },
    // حساب رتبة  عميل واحدة بناءً على إحصائياتها
    _tierFromStats(stats) {
      const r = this.TIER_RULES;
      const c = stats.count || 0;
      const amt = stats.totalAmount || 0;
      const delivered = stats.deliveredCount || 0;
      // VIP Platinum
      if (c >= r.platinum_min || amt >= r.platinum_amount) {
        return { key: 'platinum', label: 'VIP بلاتينيوم', en: 'Platinum VIP', icon: 'fa-crown', color: '#7c3aed', bg: 'linear-gradient(135deg,#a78bfa,#7c3aed)', text: '#fff' };
      }
      // VIP Gold
      if (c >= r.gold_min || amt >= r.gold_amount) {
        return { key: 'gold', label: 'عميل ذهبي VIP', en: 'Gold VIP', icon: 'fa-star', color: '#b8860b', bg: 'linear-gradient(135deg,#fde68a,#b8860b)', text: '#3a2a08' };
      }
      // Verified Customer
      if (c >= r.verified_min || delivered >= 1) {
        return { key: 'verified', label: 'عميل موثّق', en: 'Verified', icon: 'fa-circle-check', color: '#047857', bg: 'linear-gradient(135deg,#10b981,#047857)', text: '#fff' };
      }
      // New Customer
      return { key: 'new', label: 'عميل جديد', en: 'New', icon: 'fa-seedling', color: '#6b7280', bg: 'linear-gradient(135deg,var(--bg-3, #D6E6EC),var(--accent, #0F9BA8))', text: '#fff' };
    },
    // 🧠 تجميع ذكي للأوردرات حسب العميل (Union-Find)
    // يدمج الأوردرات اللي لنفس العميل حتى لو حطت أسماء/عناوين مختلفة
    async buildCustomersIndex() {
      if (!this.isLoggedIn()) return [];
      const orders = await this.getAllOrders();
      if (!orders.length) return [];

      const N = orders.length;
      const parent = new Array(N).fill(0).map((_, i) => i);
      const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };

      const idxByEmail = new Map();
      const idxByPhone = new Map();
      const idxByNameAddr = new Map();

      for (let i = 0; i < N; i++) {
        const o = orders[i];
        const email = this._normEmail(o.email);
        const phones = [this._normPhone(o.phone), this._normPhone(o.backup_phone)].filter(Boolean);
        const name = this._normName(o.full_name);
        const addr = this._normAddr(o.address);
        const nameAddr = (name && addr) ? (name + '|' + addr) : '';

        if (email) {
          if (idxByEmail.has(email)) union(idxByEmail.get(email), i);
          else idxByEmail.set(email, i);
        }
        for (const ph of phones) {
          if (idxByPhone.has(ph)) union(idxByPhone.get(ph), i);
          else idxByPhone.set(ph, i);
        }
        if (nameAddr) {
          if (idxByNameAddr.has(nameAddr)) union(idxByNameAddr.get(nameAddr), i);
          else idxByNameAddr.set(nameAddr, i);
        }
      }

      const rootGroups = new Map();
      for (let i = 0; i < N; i++) {
        const root = find(i);
        if (!rootGroups.has(root)) rootGroups.set(root, []);
        rootGroups.get(root).push(orders[i]);
      }

      const list = [];
      for (const arr of rootGroups.values()) {
        arr.sort((a,b) => new Date(b.created_at||0) - new Date(a.created_at||0));
        const latest = arr[0];
        let name = latest.full_name || '';
        let email = latest.email || '';
        let phone = latest.phone || '';
        let address = latest.address || '';
        let city = latest.city || '';
        let state = latest.state || latest.governorate || '';
        let country = latest.country || 'EG';
        for (const o of arr) {
          if (!email && o.email) email = o.email;
          if (!phone && o.phone) phone = o.phone;
          if (!name && o.full_name) name = o.full_name;
          if (!address && o.address) address = o.address;
          if (!city && o.city) city = o.city;
          if (!state && (o.state || o.governorate)) state = o.state || o.governorate;
        }
        const key = this._customerKey(latest);

        const g = {
          key, name, phone, email, address, city, state, country,
          orders: arr, count: arr.length,
          totalAmount: 0, deliveredCount: 0,
          firstOrder: null, lastOrder: null,
          aliases: { names: new Set(), phones: new Set(), emails: new Set(), addresses: new Set() }
        };
        for (const o of arr) {
          g.totalAmount += Number(o.total_amount || o.total || 0);
          if (o.shipping_status === 'delivered') g.deliveredCount++;
          const d = o.created_at;
          if (!g.firstOrder || new Date(d) < new Date(g.firstOrder)) g.firstOrder = d;
          if (!g.lastOrder  || new Date(d) > new Date(g.lastOrder))  g.lastOrder = d;
          if (o.full_name) g.aliases.names.add(o.full_name);
          if (o.phone) g.aliases.phones.add(o.phone);
          if (o.backup_phone) g.aliases.phones.add(o.backup_phone);
          if (o.email) g.aliases.emails.add(o.email);
          if (o.address) g.aliases.addresses.add(o.address);
        }
        g.aliases = {
          names: Array.from(g.aliases.names),
          phones: Array.from(g.aliases.phones),
          emails: Array.from(g.aliases.emails),
          addresses: Array.from(g.aliases.addresses)
        };
        g.tier = this._tierFromStats(g);
        list.push(g);
      }

      list.sort((a, b) => b.totalAmount - a.totalAmount || b.count - a.count);
      return list;
    },
    // الحصول على رتبة  عميل لأوردر معيّن (سريع — يستعمل cache)
    _tiersCache: { ts: 0, byKey: null },
    async getTierForOrder(order) {
      if (!order) return null;
      const key = this._customerKey(order);
      const now = Date.now();
      if (!this._tiersCache.byKey || (now - this._tiersCache.ts) > 30000) {
        const customers = await this.buildCustomersIndex();
        this._tiersCache.byKey = new Map();
        for (const c of customers) this._tiersCache.byKey.set(c.key, c);
        this._tiersCache.ts = now;
      }
      const c = this._tiersCache.byKey.get(key);
      if (c) return { tier: c.tier, stats: { count: c.count, totalAmount: c.totalAmount, deliveredCount: c.deliveredCount } };
      return { tier: this._tierFromStats({ count: 1, totalAmount: Number(order.total_amount || order.total || 0), deliveredCount: order.shipping_status === 'delivered' ? 1 : 0 }), stats: { count: 1, totalAmount: Number(order.total_amount || 0), deliveredCount: 0 } };
    },
    invalidateTiersCache() {
      this._tiersCache = { ts: 0, byKey: null };
    },

    async updateOrderStatus(id, updates) {
      requireDb('order');
      if (typeof updates === 'string') updates = { shipping_status: updates };
      updates.updated_at = new Date().toISOString();
      // قراءة الطلب القديم قبل التحديث
      let prevOrder = null;
      if (sbReady()) {
        try {
          const { data: row } = await sb().from(TBL.ORDERS).select('id, data').eq('id', id).maybeSingle();
          if (row) prevOrder = rowToItem(row);
        } catch (e) {}
      }
      if (!prevOrder) {
        // fallback: dial by order_number
        if (sbReady()) {
          const { data: rows } = await sb().from(TBL.ORDERS).select('id, data');
          const found = (rows || []).map(rowToItem).find(o => o.order_number === id);
          if (found) { prevOrder = found; id = found._docId; }
        }
      }

      // 🆕 منطق إرجاع المخزون عند الإلغاء/الإرجاع
      const newShipStatus = updates.shipping_status;
      const oldShipStatus = prevOrder && prevOrder.shipping_status;
      const becomingCancelled = (newShipStatus === 'cancelled' || newShipStatus === 'returned')
        && oldShipStatus !== 'cancelled' && oldShipStatus !== 'returned';
      const becomingActiveAgain = (oldShipStatus === 'cancelled' || oldShipStatus === 'returned')
        && newShipStatus && newShipStatus !== 'cancelled' && newShipStatus !== 'returned';
      const alreadyRestored = prevOrder && prevOrder.stock_restored === true;
      // 🔒 نرجع المخزون فقط لو كان فعلاً اتخصم (stock_decremented === true)
      // الأوردرات القديمة قبل التحديث ده مفيهاش flag — نعتبرها متخصومة (backward compatible)
      const wasDecremented = prevOrder && (prevOrder.stock_decremented !== false);

      if (becomingCancelled && prevOrder && !alreadyRestored && wasDecremented) {
        try {
          await this._restoreStock(prevOrder);
          updates.stock_restored = true;
          updates.stock_restored_at = new Date().toISOString();
          console.log('[SBT] ✓ تم إرجاع المخزون للأوردر الملغي/المرجع:', id);
        } catch (e) { console.warn('[SBT] ⚠️ فشل إرجاع المخزون:', e); }
      } else if (becomingCancelled && prevOrder && !wasDecremented) {
        // الأوردر اتلغى لكن المخزون أصلاً ما اتخصمش — مش محتاجين نرجّع
        updates.stock_restored = true;
        updates.stock_restored_at = new Date().toISOString();
        console.log('[SBT] ℹ️ الأوردر اتلغى لكن المخزون ما كانش متخصوم أصلاً:', id);
      }
      // 🆕 لو الأوردر رجع للحياة بعد ما اتلغى، نخصم المخزون تاني
      if (becomingActiveAgain && prevOrder && alreadyRestored) {
        try {
          await this._decrementStock(prevOrder);
          updates.stock_restored = false;
          updates.stock_decremented = true;
          updates.stock_redecrement_at = new Date().toISOString();
          console.log('[SBT] ✓ تم خصم المخزون تاني (الأوردر رجع نشط):', id);
        } catch (e) { console.warn('[SBT] ⚠️ فشل إعادة خصم المخزون:', e); }
      }

      // keep the first delivery date, so saving again doesn't restart the return window
      if (prevOrder && prevOrder.shipping_status === 'delivered' && prevOrder.delivered_at && updates.delivered_at) {
        updates.delivered_at = prevOrder.delivered_at;
      }
      const newData = Object.assign({}, prevOrder || {}, updates);
      delete newData._docId;
      if (sbReady()) {
        const { error: updErr } = await sb().from(TBL.ORDERS).update({ data: newData }).eq('id', id);
        if (updErr) throw new Error('تعذر حفظ حالة الطلب: ' + (updErr.message || ''));
      }
      // 📧 إرسال إيميلات تلقائية
      try {
        const merged = Object.assign({}, prevOrder || {}, updates);
        if (merged.email && window.RodyEmail) {
          const cfg = (cache.settings && cache.settings.email) || {};
          const newShip = updates.shipping_status, newPay = updates.payment_status;
          const oldShip = prevOrder && prevOrder.shipping_status;
          const oldPay  = prevOrder && prevOrder.payment_status;
          if (newPay === 'paid' && oldPay !== 'paid' && cfg.notify_paid !== false) {
            window.RodyEmail.sendPaymentReceivedEmail(merged).catch(()=>{});
          }
          if (newShip === 'processing' && oldShip !== 'processing' && cfg.notify_processing !== false) {
            window.RodyEmail.sendProcessingEmail(merged).catch(()=>{});
          }
          if (newShip === 'shipped' && oldShip !== 'shipped' && cfg.notify_shipped !== false) {
            window.RodyEmail.sendShippedEmail(merged).catch(()=>{});
          }
          if (newShip === 'delivered' && oldShip !== 'delivered' && cfg.notify_delivered !== false) {
            window.RodyEmail.sendDeliveredEmail(merged).catch(()=>{});
          }
          if (newShip === 'cancelled' && oldShip !== 'cancelled' && cfg.notify_cancelled === true) {
            window.RodyEmail.sendCancelledEmail(merged).catch(()=>{});
          }
        }
      } catch (e) {}
      try { this.invalidateTiersCache(); } catch(e) {}
      // 🔔 إطلاق حدث تحديث الأوردرات — علشان الواجهة تعيد بناء فهرس الرتب فوراً
      try { document.dispatchEvent(new CustomEvent('rody:orders-updated')); } catch(e) {}
    },
    async deleteOrder(id) {
      requireDb('order');
      if (sbReady()) {
        // ممكن id يكون order_number — نتأكد
        let realId = id;
        let toDelete = null;
        const { data: row } = await sb().from(TBL.ORDERS).select('id, data').eq('id', id).maybeSingle();
        if (row) { toDelete = rowToItem(row); realId = row.id; }
        if (!toDelete) {
          const { data: rows } = await sb().from(TBL.ORDERS).select('id, data');
          const found = (rows || []).map(rowToItem).find(o => o.order_number === id);
          if (found) { realId = found._docId; toDelete = found; }
        }
        // 🆕 لو الأوردر لسه مش ملغي/مرجع ولسه مخصوم من المخزون، نرجّع الكمية قبل الحذف
        // الأوردرات القديمة بدون flag → نعتبرها متخصومة (backward compatible)
        const wasDecremented = toDelete && (toDelete.stock_decremented !== false);
        if (toDelete && toDelete.shipping_status !== 'cancelled' && toDelete.shipping_status !== 'returned' && toDelete.stock_restored !== true && wasDecremented) {
          try {
            await this._restoreStock(toDelete);
            console.log('[SBT] ✓ تم إرجاع المخزون قبل حذف الأوردر:', realId);
          } catch (e) { console.warn('[SBT] ⚠️ فشل إرجاع المخزون عند الحذف:', e); }
        }
        const { error: delErr } = await sb().from(TBL.ORDERS).delete().eq('id', realId);
        if (delErr) throw new Error('تعذر حذف الطلب: ' + (delErr.message || ''));
      }
      const orders = (safeRead(KEYS.ORDERS, []) || []).filter(o => (o._docId || o.order_number) !== id);
      safeWrite(KEYS.ORDERS, orders);
      try { this.invalidateTiersCache(); } catch(e) {}
      try { document.dispatchEvent(new CustomEvent('rody:orders-updated')); } catch(e) {}
    },
    async findOrderByNumber(orderNumber, password) {
      if (isOffline()) return { error: 'OFFLINE', message_ar: OFFLINE_MSG };
      const pub = await rpcOrNull('rody_track_order', {
        p_number: String(orderNumber || '').trim(),
        p_password: String(password || '')
      });
      if (!pub.missing) {
        if (pub.error || !pub.data) return null;
        if (pub.data.ok && pub.data.order) {
          const tracked = pub.data.order;
          if (!tracked._docId && tracked.id) tracked._docId = tracked.id;
          return tracked;
        }
        if (pub.data.error === 'WRONG_PASSWORD') return { error: 'WRONG_PASSWORD' };
        if (pub.data.error === 'TOO_MANY_ATTEMPTS') return { error: 'OFFLINE', message_ar: pub.data.message || 'محاولات كتير غلط. استنى ساعة وجرّب تاني.' };
        return null;
      }
      let order = null;
      if (sbReady() && password) {
        const { data: row, error } = await sb()
          .from(TBL.ORDERS)
          .select('id, data')
          .eq('data->>order_number', String(orderNumber))
          .eq('data->>order_password', String(password))
          .maybeSingle();
        if (!error && row) order = rowToItem(row);
      }
      if (!order) {
        const local = safeRead(KEYS.ORDERS, []) || [];
        order = local.find(o => String(o.order_number) === String(orderNumber)) || null;
      }
      if (!order) return null;
      if (password && String(order.order_password) !== String(password)) return { error: 'WRONG_PASSWORD' };
      return order;
    },

    // SBT: العميل يرفع إيصال التحويل من صفحة التتبع (RPC آمن برقم الطلب + كلمة السر)
    async attachPaymentScreenshot(orderNumber, password, url) {
      requireDb('payment_screenshot');
      const r = await rpcOrNull('rody_attach_payment_screenshot', {
        p_number: String(orderNumber || '').trim(), p_password: String(password || ''), p_url: String(url || '')
      });
      if (!r.missing) {
        if (r.error || !r.data || r.data.ok === false) throw new Error((r.data && r.data.message) || 'تعذّر حفظ صورة الإيصال');
        return true;
      }
      return null; // الدالة مش موجودة → الصفحة ترجع للطريقة القديمة
    },

    // ===== Coupons =====
    generateCouponCode(prefix = '') { return genCode(prefix); },
    async addCoupon(c) {
      requireDb('coupon');
      const id = c._docId || newDocId('cpn');
      const data = Object.assign({
        code: c.code || genCode(),
        type: c.type || 'percent',
        value: Number(c.value) || 0,
        min_total: Number(c.min_total) || 0,
        max_uses: Number(c.max_uses) || 1,
        used_count: 0,
        active: true,
        expires_at: c.expires_at || null,
        created_at: new Date().toISOString()
      }, c);
      delete data._docId;
      const list = (cache.coupons || []).slice();
      list.push(Object.assign({ _docId: id }, data));
      cache.coupons = list;
      safeWrite(KEYS.COUPONS, list);
      emit('rody:coupons-updated');
      if (sbReady()) {
        const { error: cErr } = await sb().from(TBL.COUPONS).upsert({ id, data });
        if (cErr) throw new Error('تعذر حفظ الكوبون: ' + (cErr.message || ''));
      }
      return id;
    },
    async addCouponsBatch(list) {
      for (const c of list) await this.addCoupon(c);
    },
    async toggleCouponActive(id, active) {
      requireDb('coupon');
      const list = (cache.coupons || []).slice();
      const target = list.find(c => (c._docId || c.id) === id);
      if (target) {
        target.active = !!active;
      }
      cache.coupons = list;
      safeWrite(KEYS.COUPONS, list);
      emit('rody:coupons-updated');
      if (sbReady() && target) {
        const data = Object.assign({}, target); delete data._docId;
        const { error: cErr } = await sb().from(TBL.COUPONS).upsert({ id, data });
        if (cErr) throw new Error('تعذر حفظ الكوبون: ' + (cErr.message || ''));
      }
    },
    async deleteCoupon(id) {
      requireDb('coupon');
      cache.coupons = (cache.coupons || []).filter(c => (c._docId || c.id) !== id);
      safeWrite(KEYS.COUPONS, cache.coupons);
      emit('rody:coupons-updated');
      if (sbReady()) {
        const { error: cErr } = await sb().from(TBL.COUPONS).delete().eq('id', id);
        if (cErr) throw new Error('تعذر حذف الكوبون: ' + (cErr.message || ''));
      }
    },
    async validateCoupon(code, subtotal) {
      // SBT: الكوبونات مش مقروءة للعامة (RLS) — التحقق بيتم عبر RPC آمن لو متاح
      if (!isOffline() && !this.isLoggedIn()) {
        const v = await rpcOrNull('rody_validate_coupon', { p_code: String(code || '').trim(), p_subtotal: Number(subtotal) || 0 });
        if (!v.missing) {
          if (v.error || !v.data) throw new Error('تعذر التحقق من الكوبون، حاول تاني');
          if (v.data.ok && v.data.coupon) return v.data.coupon;
          throw Object.assign(new Error(v.data.message || 'كوبون غير صحيح'), { code: v.data.code || 'INVALID' });
        }
      }
      const upper = String(code).toUpperCase();
      const c = (cache.coupons || []).find(x => String(x.code).toUpperCase() === upper);
      if (!c) throw Object.assign(new Error('كوبون غير موجود'), { code: 'NOT_FOUND' });
      if (c.active === false) throw new Error('الكوبون معطّل');
      if (c.expires_at && new Date(c.expires_at).getTime() < Date.now()) throw new Error('الكوبون منتهي الصلاحية');
      if ((Number(c.used_count) || 0) >= (Number(c.max_uses) || 1)) throw new Error('انتهى عدد استخدامات الكوبون');
      if (c.min_total && Number(subtotal) < Number(c.min_total)) {
        throw new Error(`الكوبون يتفعّل عند طلب فوق ${c.min_total} ج.م`);
      }
      return c;
    },
    async incrementCouponUse(code) {
      const redeemed = await rpcOrNull('rody_redeem_coupon', { p_code: String(code || '') });
      if (!redeemed.missing) {
        if (!redeemed.error && redeemed.data && redeemed.data.ok) {
          const upperDone = String(code).toUpperCase();
          const hit = (cache.coupons || []).find(x => String(x.code).toUpperCase() === upperDone);
          if (hit) {
            hit.used_count = (Number(hit.used_count) || 0) + 1;
            hit.last_used_at = new Date().toISOString();
            safeWrite(KEYS.COUPONS, cache.coupons);
          }
        }
        return;
      }
      const upper = String(code).toUpperCase();
      const c = (cache.coupons || []).find(x => String(x.code).toUpperCase() === upper);
      if (!c) return;
      const id = c._docId || c.id;
      c.used_count = (Number(c.used_count) || 0) + 1;
      c.last_used_at = new Date().toISOString();
      safeWrite(KEYS.COUPONS, cache.coupons);
      if (sbReady()) {
        const data = Object.assign({}, c); delete data._docId;
        const { error: cErr } = await sb().from(TBL.COUPONS).upsert({ id, data });
        if (cErr) throw new Error('تعذر حفظ الكوبون: ' + (cErr.message || ''));
      }
    },

    // ===== Returns =====
    checkReturnEligibility(order) {
      if (!order) return { eligible: false, reason: 'الأوردر مش موجود' };
      if (order.shipping_status === 'cancelled') return { eligible: false, reason: 'لا يمكن استرجاع أوردر ملغي' };
      if (order.shipping_status === 'returned') return { eligible: false, reason: 'تم استرجاع هذا الأوردر بالفعل' };
      const rawDays = (cache.settings && cache.settings.shop && cache.settings.shop.return_window_days);
      const days = (rawDays === 0 || rawDays === '0') ? 0 : (Number(rawDays) || 7);
      // ✅ لو الأدمن قفل الاسترجاع تماماً
      if (days === 0) {
        return { eligible: false, reason: 'الاسترجاع غير متاح حالياً. للاستفسار اتواصل معنا على الواتساب.', daysLeft: 0, disabled: true };
      }
      const ref = order.delivered_at || order.created_at;
      if (!ref) return { eligible: false, reason: 'تاريخ الأوردر غير معروف' };
      const elapsedMs = Date.now() - new Date(ref).getTime();
      const elapsedDays = elapsedMs / (24 * 60 * 60 * 1000);
      const daysLeft = Math.max(0, Math.ceil(days - elapsedDays));
      if (elapsedDays > days) {
        return { eligible: false, reason: `انتهت مهلة الاسترجاع (${days} أيام). الأوردر ده مر عليه ${Math.floor(elapsedDays)} يوم.`, daysLeft: 0 };
      }
      return { eligible: true, reason: '', daysLeft, windowDays: days, order };
    },

    async submitReturn(data) {
      if (isOffline()) throw offlineError('return');
      if (!this.isLoggedIn()) {
        const pub = await rpcOrNull('rody_submit_return', { p_payload: data || {} });
        if (!pub.missing) {
          if (pub.error) throw new Error('تعذّر إرسال الطلب للسيرفر. حاول تاني لو سمحت.');
          if (pub.data && pub.data.ok === false) throw new Error(pub.data.message || 'تعذّر إرسال طلب الاسترجاع');
          return (pub.data && pub.data.return) || data;
        }
      }
      const orderNum = data.order_number || '';
      const id = orderNum ? ('RET-' + String(orderNum).replace(/[^A-Z0-9]/gi, '').toUpperCase()) : ('RET-' + Date.now().toString(36).toUpperCase());

      // فحص لو فيه طلب استرجاع موجود — نسحب من السيرفر لضمان أحدث بيانات
      let serverReturns = cache.returns || [];
      if (sbReady()) {
        try {
          const { data: rows } = await sb().from(TBL.RETURNS).select('id, data');
          serverReturns = (rows || []).map(rowToItem);
          cache.returns = serverReturns;
          safeWrite(KEYS.RETURNS, serverReturns);
        } catch(e) {}
      }
      const existing = serverReturns.find(r => (r._docId || r.id) === id || r.order_number === orderNum);
      if (existing) {
        const labels = { pending: 'بانتظار المراجعة', approved: 'تمت الموافقة', rejected: 'مرفوض', completed: 'تم الاسترجاع' };
        throw new Error(`فيه طلب استرجاع موجود بالفعل لهذا الأوردر — حالته: ${labels[existing.status] || existing.status}`);
      }

      const payload = Object.assign({}, data, {
        id, status: 'pending',
        created_at: new Date().toISOString()
      });
      const list = (cache.returns || []).slice();
      list.unshift(Object.assign({ _docId: id }, payload));
      cache.returns = list;
      safeWrite(KEYS.RETURNS, list);
      emit('rody:returns-updated');

      if (sbReady()) {
        const rowData = Object.assign({}, payload);
        delete rowData._docId;
        // ✅ نضمن إنه يتسجل في Supabase — لو فشل نرمي الخطأ علشان نعرف فيه مشكلة
        const { error } = await sb().from(TBL.RETURNS).upsert({ id, data: rowData });
        if (error) {
          console.error('[SBT] فشل حفظ طلب الاسترجاع:', error);
          throw new Error('تعذّر إرسال الطلب للسيرفر. حاول تاني لو سمحت.');
        }
        // ربط الأوردر بطلب الاسترجاع
        try {
          if (data._order_doc_id) {
            const { data: row } = await sb().from(TBL.ORDERS).select('id, data').eq('id', data._order_doc_id).maybeSingle();
            if (row) {
              const updated = Object.assign({}, row.data || {}, {
                return_request_id: id,
                return_request_status: 'pending',
                return_request_created_at: payload.created_at
              });
              await sb().from(TBL.ORDERS).update({ data: updated }).eq('id', data._order_doc_id);
            }
          } else if (orderNum) {
            // ابحث بـ order_number
            const { data: rows } = await sb().from(TBL.ORDERS).select('id, data');
            const found = (rows || []).find(r => (r.data || {}).order_number === orderNum);
            if (found) {
              const updated = Object.assign({}, found.data || {}, {
                return_request_id: id,
                return_request_status: 'pending',
                return_request_created_at: payload.created_at
              });
              await sb().from(TBL.ORDERS).update({ data: updated }).eq('id', found.id);
            }
          }
        } catch (e) {
          console.warn('[SBT] ربط الأوردر بطلب الاسترجاع فشل:', e);
        }
      }
      return payload;
    },
    async updateReturnStatus(id, status, note) {
      requireDb('return');
      const updates = { status, updated_at: new Date().toISOString() };
      if (note) updates.admin_note = note;
      const ret = (cache.returns || []).find(r => (r._docId || r.id) === id);
      cache.returns = (cache.returns || []).map(r => (r._docId || r.id) === id ? Object.assign({}, r, updates) : r);
      safeWrite(KEYS.RETURNS, cache.returns);
      emit('rody:returns-updated');
      if (sbReady()) {
        const merged = Object.assign({}, ret || {}, updates);
        delete merged._docId;
        const { error: rErr } = await sb().from(TBL.RETURNS).upsert({ id, data: merged });
        if (rErr) throw new Error('تعذر حفظ حالة الاسترجاع: ' + (rErr.message || ''));
      }
      // 📧 Brevo emails
      try {
        if (ret && ret.customer_email && window.RodyEmail) {
          const cfg = (cache.settings && cache.settings.email) || {};
          const merged = Object.assign({}, ret, updates);
          if (status === 'approved' && cfg.notify_return_approved !== false) {
            window.RodyEmail.sendReturnApprovedEmail(merged).catch(()=>{});
          }
          if (status === 'rejected' && cfg.notify_return_rejected !== false) {
            window.RodyEmail.sendReturnRejectedEmail(merged, note).catch(()=>{});
          }
        }
      } catch (e) {}
    },
    async deleteReturn(id) {
      requireDb('return');
      cache.returns = (cache.returns || []).filter(r => (r._docId || r.id) !== id);
      safeWrite(KEYS.RETURNS, cache.returns);
      emit('rody:returns-updated');
      if (sbReady()) {
        const { error: rErr } = await sb().from(TBL.RETURNS).delete().eq('id', id);
        if (rErr) throw new Error('تعذر حذف طلب الاسترجاع: ' + (rErr.message || ''));
      }
    },

    // ===== Auth =====
    DEFAULT_ADMIN_EMAIL: (window.STORE_ADMIN_EMAIL || ''),
    isLoggedIn() {
      try { return !!sessionStorage.getItem(KEYS.AUTH); }
      catch(e) { return false; }
    },
    getCurrentUser() {
      try { return JSON.parse(sessionStorage.getItem(KEYS.AUTH) || 'null'); }
      catch(e) { return null; }
    },
    _getAdminEmails() {
      const list = [
        ...(Array.isArray(window.STORE_ADMIN_EMAILS) ? window.STORE_ADMIN_EMAILS : []),
        window.STORE_ADMIN_EMAIL || '',
        this.DEFAULT_ADMIN_EMAIL
      ].filter(Boolean).map(e => String(e).trim().toLowerCase());
      return Array.from(new Set(list));
    },
    async login(email, password) {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const pwd = String(password || '');
      if (!normalizedEmail || !pwd) return false;
      if (isOffline()) throw offlineError('login');
      if (sbReady() && sb().auth && typeof sb().auth.signInWithPassword === 'function') {
        try {
          const { data, error } = await sb().auth.signInWithPassword({ email: normalizedEmail, password: pwd });
          if (data && data.session) {
            // only accounts listed in public.admin_users may open the dashboard
            const adm = await rpcOrNull('is_admin', {});
            if (adm.missing || adm.error || adm.data !== true) {
              try { await sb().auth.signOut(); } catch (e) {}
              return false;
            }
            try { sessionStorage.setItem(KEYS.AUTH, JSON.stringify({ email: normalizedEmail, ts: Date.now(), via: 'auth' })); } catch (e) {}
            try { localStorage.removeItem(KEYS.CREDENTIALS); } catch (e) {}
            return true;
          }
          if (error && !/invalid login credentials/i.test(error.message || '')) {
            console.warn('[SBT] auth login', error.message || error);
          }
        } catch (e) {}
      }
      const creds = await this._getCredentials();
      if (!creds || !creds.email || !creds.password || creds.password === 'stored_in_auth') return false;
      const adminEmails = this._getAdminEmails();
      if (!adminEmails.includes(String(creds.email).toLowerCase())) adminEmails.push(String(creds.email).toLowerCase());
      if (!adminEmails.includes(normalizedEmail)) return false;
      if (String(creds.email).toLowerCase() === normalizedEmail && creds.password === pwd) {
        try { sessionStorage.setItem(KEYS.AUTH, JSON.stringify({ email: normalizedEmail, ts: Date.now(), via: 'legacy' })); } catch (e) {}
        return true;
      }
      return false;
    },
    logout() {
      try { sessionStorage.removeItem(KEYS.AUTH); } catch (e) {}
      try { if (sb() && sb().auth && typeof sb().auth.signOut === 'function') sb().auth.signOut(); } catch (e) {}
      try {
        localStorage.removeItem(KEYS.ORDERS);
        localStorage.removeItem(KEYS.CREDENTIALS);
        localStorage.removeItem(KEYS.RETURNS);
        localStorage.removeItem(KEYS.RESET_TOKENS);
      } catch (e) {}
    },
    async _getCredentials() {
      if (sbReady()) {
        try {
          const { data: row, error } = await sb().from(TBL.CREDENTIALS).select('data').eq('id', 'main').maybeSingle();
          if (!error && row && row.data && row.data.email && row.data.password && row.data.password !== 'stored_in_auth') return row.data;
        } catch (e) {}
      }
      return null;
    },
    async changeCredentials(newEmail, newPassword) {
      requireDb('changeCredentials');
      const email = String(newEmail || '').trim().toLowerCase();
      const pub = await rpcOrNull('rody_change_admin_password', { p_email: email, p_password: String(newPassword || '') });
      if (!pub.missing) {
        if (pub.error || !pub.data || pub.data.ok === false) {
          throw new Error((pub.data && pub.data.message) || 'تعذر تحديث كلمة السر على السيرفر');
        }
        try { localStorage.removeItem(KEYS.CREDENTIALS); } catch (e) {}
        return true;
      }
      // Supabase Auth: غيّر كلمة سر المستخدم الحالي مباشرة
      if (sbReady() && sb().auth && typeof sb().auth.updateUser === 'function') {
        let sess = null;
        try { sess = (await sb().auth.getSession()).data; } catch (e) {}
        if (sess && sess.session) {
          const upd = {};
          if (newPassword) upd.password = String(newPassword);
          if (email && sess.session.user && String(sess.session.user.email || '').toLowerCase() !== email) upd.email = email;
          const { error: authErr } = await sb().auth.updateUser(upd);
          if (authErr) throw new Error(authErr.message || 'تعذر تحديث كلمة السر');
          return true;
        }
      }
      const data = { email: email, password: newPassword };
      if (sbReady()) {
        const { error } = await sb().from(TBL.CREDENTIALS).upsert({ id: 'main', data });
        if (error) throw new Error('تعذر تحديث كلمة السر');
      }
      return true;
    },

    // ===== 🔐 Password Reset (Brevo) =====
    _validateNewPassword(pwd) {
      if (!pwd || pwd.length < 6) throw new Error('كلمة السر لازم 6 حروف على الأقل');
      const hasLetter = /[a-zA-Z]/.test(pwd);
      const hasNumber = /[0-9]/.test(pwd);
      if (!hasLetter || !hasNumber) throw new Error('لازم تحتوي على حروف وأرقام');
      return true;
    },
    async _sha256(text, salt = 'rody_reset_2026') {
      const enc = new TextEncoder();
      const data = enc.encode(salt + ':' + text + ':' + salt);
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
    },
    _generateToken() {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      return Array.from(bytes).map(b => b.toString(16).padStart(2,'0')).join('');
    },
    _getResetPageUrl(email, token) {
      const base = (location.origin || '').replace(/\/$/, '');
      const path = location.pathname || '/';
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '/';
      return `${base}${dir}reset-password.html?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
    },
    async requestPasswordReset(email) {
      requireDb('requestPasswordReset');
      const normalizedEmail = String(email || '').trim().toLowerCase();
      if (!normalizedEmail) throw new Error('اكتب الإيميل الأول');
      const adminEmails = this._getAdminEmails();
      if (!adminEmails.includes(normalizedEmail)) {
        throw new Error('الإيميل ده مش مسجل كأدمن.');
      }
      if (!window.RodyEmail || !window.RodyEmail.isConfigured()) {
        throw new Error('إعدادات Brevo غير مكتملة. روح لوحة التحكم → إيميلات Brevo وعدّلها أولاً.');
      }
      const rawToken = this._generateToken();
      const tokenHash = await this._sha256(rawToken);
      const createdAt = new Date();
      const expiresAt = new Date(createdAt.getTime() + 30 * 60 * 1000);
      const payload = {
        email: normalizedEmail,
        token_hash: tokenHash,
        created_at: createdAt.toISOString(),
        expires_at: expiresAt.toISOString(),
        used: false,
        requested_from: location.href || '',
        user_agent: (navigator.userAgent || '').slice(0, 220)
      };
      let savedInDb = false;
      if (sbReady()) {
        try {
          const { error } = await sb().from(TBL.RESETS).upsert({ id: tokenHash, data: payload });
          if (!error) savedInDb = true;
        } catch (err) {
          console.warn('[SBT] reset token DB write fallback:', err);
        }
      }
      if (!savedInDb) {
        const tokens = safeRead(KEYS.RESET_TOKENS, {}) || {};
        tokens[tokenHash] = payload;
        Object.keys(tokens).forEach(k => {
          const t = tokens[k];
          const expMs = new Date((t && t.expires_at) || 0).getTime();
          if (!expMs || (Date.now() - expMs) > 7 * 24 * 60 * 60 * 1000) delete tokens[k];
        });
        safeWrite(KEYS.RESET_TOKENS, tokens);
      }
      const resetUrl = this._getResetPageUrl(normalizedEmail, rawToken);
      const sendRes = await window.RodyEmail.sendAdminPasswordResetEmail(normalizedEmail, resetUrl, expiresAt.toISOString());
      if (!sendRes || !sendRes.ok) {
        throw new Error('تعذر إرسال الإيميل من Brevo. راجع إعدادات Brevo أو جرّب تاني.');
      }
      return { ok: true, expiresAt: expiresAt.toISOString() };
    },
    async _fetchResetToken(tokenHash) {
      if (sbReady()) {
        try {
          const { data: row } = await sb().from(TBL.RESETS).select('data').eq('id', tokenHash).maybeSingle();
          if (row && row.data) return { source: 'db', data: row.data };
        } catch (e) {}
      }
      const tokens = safeRead(KEYS.RESET_TOKENS, {}) || {};
      if (tokens[tokenHash]) return { source: 'local', data: tokens[tokenHash] };
      return null;
    },
    async _markResetTokenUsed(tokenHash, source) {
      const payload = { used: true, used_at: new Date().toISOString() };
      if (source === 'db' && sbReady()) {
        try {
          const { data: row } = await sb().from(TBL.RESETS).select('data').eq('id', tokenHash).maybeSingle();
          if (row) {
            const merged = Object.assign({}, row.data || {}, payload);
            await sb().from(TBL.RESETS).upsert({ id: tokenHash, data: merged });
          }
        } catch (e) {}
      }
      const tokens = safeRead(KEYS.RESET_TOKENS, {}) || {};
      if (tokens[tokenHash]) {
        tokens[tokenHash] = Object.assign({}, tokens[tokenHash], payload);
        safeWrite(KEYS.RESET_TOKENS, tokens);
      }
    },
    async verifyPasswordResetToken(email, token) {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const rawToken = String(token || '').trim();
      if (!normalizedEmail || !rawToken) throw new Error('الرابط ناقص أو غير صالح');
      const tokenHash = await this._sha256(rawToken);
      const rec = await this._fetchResetToken(tokenHash);
      if (!rec || !rec.data) throw new Error('الرابط غير صالح أو تم إلغاؤه');
      const d = rec.data;
      if (String(d.email || '').trim().toLowerCase() !== normalizedEmail) throw new Error('الرابط غير صالح لهذا الإيميل');
      if (d.used) throw new Error('الرابط تم استخدامه بالفعل');
      const expMs = new Date(d.expires_at || 0).getTime();
      if (!expMs || expMs < Date.now()) throw new Error('انتهت صلاحية الرابط. اطلب رسالة جديدة.');
      return { ok: true, email: normalizedEmail, expiresAt: d.expires_at || '' };
    },
    async confirmPasswordReset(email, token, newPassword) {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const rawToken = String(token || '').trim();
      this._validateNewPassword(newPassword);
      const tokenHash = await this._sha256(rawToken);
      const rec = await this._fetchResetToken(tokenHash);
      if (!rec || !rec.data) throw new Error('الرابط غير صالح أو منتهي');
      const d = rec.data;
      if (String(d.email || '').trim().toLowerCase() !== normalizedEmail) throw new Error('الرابط غير صالح لهذا الإيميل');
      if (d.used) throw new Error('الرابط تم استخدامه بالفعل');
      const expMs = new Date(d.expires_at || 0).getTime();
      if (!expMs || expMs < Date.now()) throw new Error('انتهت صلاحية الرابط');
      await this.changeCredentials(normalizedEmail, newPassword);
      await this._markResetTokenUsed(tokenHash, rec.source);
      return true;
    },

    // ===== Backup / Restore =====
    async exportAllData() {
      return {
        version: 2,
        exported_at: new Date().toISOString(),
        categories: cache.categories || [],
        products: cache.products || [],
        testimonials: cache.testimonials || [],
        settings: cache.settings || DEFAULT_SETTINGS,
        coupons: cache.coupons || [],
        orders: await this.getAllOrders()
      };
    },
    async importAllData(data) {
      requireDb('importAllData');
      if (!data || typeof data !== 'object') throw new Error('بيانات غير صحيحة');
      if (Array.isArray(data.categories)) await this.saveCategories(data.categories);
      if (Array.isArray(data.products)) {
        for (const p of data.products) await this.saveProduct(p);
      }
      if (Array.isArray(data.testimonials)) {
        for (const t of data.testimonials) await this.saveTestimonial(t);
      }
      if (data.settings) await this.saveSettings(data.settings);
      if (Array.isArray(data.coupons)) {
        for (const c of data.coupons) await this.addCoupon(c);
      }
    }
  };

  // Auto-init
  bootstrap();
  // البيانات الافتراضية اتطبقت — لو مفيش Supabase متظبط، شيل شاشة التحميل حالاً
  if (isOffline()) _goOffline();
})();
