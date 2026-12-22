/* =====================================================================
   تقنيات الرشاقة والجمال — LOCAL ADMIN PREVIEW (design review only)
   ---------------------------------------------------------------------
   Lets you open admin.html without Supabase, to review the panel's design.

   Only possible when BOTH are true:
     1) Supabase is NOT configured (js/site-config.js → supabase.url / anonKey empty)
     2) the page runs on localhost or 127.0.0.1
   Otherwise the button never renders and admin.html ignores the flag
   (normal login required).

   In preview: demo catalog + default settings + sample orders, returns,
   coupons and reviews generated in memory. Every save / delete / upload is
   blocked with a toast, nothing is written to localStorage (rody_* keys)
   and requests to supabase.co / Brevo are refused.

   TO REMOVE PREVIEW MODE LATER: delete this file, its two <script> tags
   (admin-login.html, admin.html) and the `|| window.SBT_ADMIN_PREVIEW`
   check in admin.html's login guard.

   Must load right after js/site-config.js (synchronously, in <head>),
   with data-page="login" or data-page="admin".
   ===================================================================== */
(function () {
  'use strict';

  var FLAG = 'sbt_admin_preview_v1';     // sessionStorage only
  var MSG = 'وضع المعاينة: مفيش قاعدة بيانات، أي تعديل مش هيتحفظ';

  var script = document.currentScript;
  var PAGE = (script && script.getAttribute('data-page')) || '';
  var host = String(location.hostname || '').toLowerCase();
  var IS_LOCAL = host === 'localhost' || host === '127.0.0.1';
  var site = window.SBT_SITE_CONFIG;
  var sbCfg = (site && site.supabase) || {};
  var CONFIGURED = !!window.SBT_SUPABASE_CONFIGURED || !!String(sbCfg.url || '').trim() || !!String(sbCfg.anonKey || '').trim();
  var ALLOWED = IS_LOCAL && !!site && !CONFIGURED;

  function readFlag() { try { return sessionStorage.getItem(FLAG) === '1'; } catch (e) { return false; } }
  function clearFlag() { try { sessionStorage.removeItem(FLAG); } catch (e) {} }

  /* =================================================================
     admin-login.html — the entry button
     ================================================================= */
  if (PAGE === 'login') {
    if (!ALLOWED) { clearFlag(); return; }
    document.addEventListener('DOMContentLoaded', function () {
      var loginBtn = document.getElementById('btnLogin');
      if (!loginBtn || document.getElementById('sbtPreviewBtn')) return;
      var wrap = document.createElement('div');
      wrap.style.cssText = 'margin-top:14px;position:relative;z-index:1;';
      wrap.innerHTML =
        '<button type="button" id="sbtPreviewBtn" style="width:100%;display:flex;align-items:center;justify-content:center;gap:8px;' +
        'padding:13px 16px;border-radius:14px;border:2px dashed #D4A20A;background:#FFF8DB;color:#5C4500;' +
        'font-family:inherit;font-weight:800;font-size:0.95rem;cursor:pointer;">' +
        '<i class="fas fa-eye"></i> معاينة لوحة التحكم (بدون قاعدة بيانات)</button>' +
        '<p style="margin:8px 0 0;text-align:center;font-size:0.78rem;color:#6B7280;">' +
        'متاح على الجهاز المحلي بس، لحد ما Supabase يتربط.</p>';
      loginBtn.insertAdjacentElement('afterend', wrap);
      document.getElementById('sbtPreviewBtn').addEventListener('click', function () {
        try { sessionStorage.setItem(FLAG, '1'); } catch (e) {}
        location.href = 'admin.html';
      });
    });
    return;
  }

  if (PAGE !== 'admin') return;

  /* =================================================================
     admin.html — activation gate
     ================================================================= */
  var requested = readFlag();
  if (requested && !ALLOWED) clearFlag();          // stale flag on a real host / configured site
  var ACTIVE = requested && ALLOWED;
  Object.defineProperty(window, 'SBT_ADMIN_PREVIEW', { value: ACTIVE, writable: false, configurable: false });
  if (!ACTIVE) return;

  /* ---------- 1) no writes to real localStorage keys ---------- */
  (function guardStorage() {
    var proto = window.Storage && Storage.prototype;
    if (!proto) return;
    var set = proto.setItem, rem = proto.removeItem, clr = proto.clear;
    function isRealKey(store, k) { return store === window.localStorage && /^rody_/.test(String(k)); }
    proto.setItem = function (k, v) { if (isRealKey(this, k)) return; return set.call(this, k, v); };
    proto.removeItem = function (k) { if (isRealKey(this, k)) return; return rem.call(this, k); };
    proto.clear = function () { if (this === window.localStorage) return; return clr.call(this); };
  })();

  /* ---------- 2) no network calls to the database / email provider ---------- */
  var BLOCKED_URL = /supabase\.co|supabase\.in|api\.brevo\.com|\/functions\/v1\//i;
  (function guardNetwork() {
    var f = window.fetch;
    if (f) {
      window.fetch = function (input) {
        var url = (input && input.url) || String(input || '');
        if (BLOCKED_URL.test(url)) return Promise.reject(previewError());
        return f.apply(this, arguments);
      };
    }
    var open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      if (BLOCKED_URL.test(String(url))) throw previewError();
      return open.apply(this, arguments);
    };
    if (navigator.sendBeacon) {
      var beacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = function (url) { return BLOCKED_URL.test(String(url)) ? false : beacon.apply(null, arguments); };
    }
  })();

  /* ---------- 3) toast: blocked actions always end on the preview message ---------- */
  var lastBlock = 0;
  function previewError() {
    var e = new Error(MSG);
    e.code = 'SBT_ADMIN_PREVIEW';
    e.message_ar = MSG;
    e.__sbtPreview = true;
    return e;
  }
  function showPreviewToast() {
    var t = document.getElementById('toastEl');
    var txt = document.getElementById('toastText');
    if (!t || !txt) return;
    txt.textContent = MSG;
    t.className = 'toast show info';
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, 3500);
  }
  function notifyBlocked() {
    lastBlock = Date.now();
    showPreviewToast();
  }
  // admin.js sometimes shows a "✅ تم ..." toast right after a failed save; keep ours
  document.addEventListener('DOMContentLoaded', function () {
    var txt = document.getElementById('toastText');
    if (!txt || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (Date.now() - lastBlock < 2000 && txt.textContent !== MSG) showPreviewToast();
    }).observe(txt, { childList: true, characterData: true, subtree: true });
  });
  // a blocked call that nobody catches must not end up as a console error
  window.addEventListener('unhandledrejection', function (ev) {
    if (ev && ev.reason && ev.reason.__sbtPreview) ev.preventDefault();
  });

  /* ---------- 4) uploads (image pickers, backup import) ---------- */
  window.addEventListener('change', function (e) {
    var el = e.target;
    if (!el || el.tagName !== 'INPUT' || el.type !== 'file') return;
    e.stopImmediatePropagation();
    e.stopPropagation();
    try { el.value = ''; } catch (_) {}
    notifyBlocked();
  }, true);
  window.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      e.preventDefault();
      e.stopImmediatePropagation();
      notifyBlocked();
    }
  }, true);

  /* ---------- 5) yellow banner ---------- */
  var BANNER_H = 40;
  function mountBanner() {
    if (document.getElementById('sbtPreviewBanner')) return;
    var css = document.createElement('style');
    css.textContent =
      '#sbtPreviewBanner{position:fixed;top:0;left:0;right:0;height:' + BANNER_H + 'px;z-index:100000;' +
      'display:flex;align-items:center;justify-content:center;gap:10px;padding:0 14px;' +
      'background:#FACC15;color:#3B2F00;font:800 0.9rem Cairo,Tajawal,system-ui,sans-serif;' +
      'box-shadow:0 2px 10px rgba(0,0,0,.18);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '#sbtPreviewBanner a{color:#3B2F00;text-decoration:underline;font-weight:900;margin-inline-start:6px;}' +
      'body.sbt-admin-preview{padding-top:' + BANNER_H + 'px;}' +
      'body.sbt-admin-preview .sidebar{top:' + BANNER_H + 'px;height:calc(100vh - ' + BANNER_H + 'px);}' +
      'body.sbt-admin-preview .topbar{top:' + BANNER_H + 'px;}' +
      '@media (max-width:600px){#sbtPreviewBanner{font-size:0.76rem;}}';
    document.head.appendChild(css);
    var b = document.createElement('div');
    b.id = 'sbtPreviewBanner';
    b.setAttribute('role', 'status');
    b.innerHTML = '<i class="fas fa-triangle-exclamation" aria-hidden="true"></i><span>' + MSG + '</span>' +
      '<a href="admin-login.html" id="sbtPreviewExit">خروج</a>';
    document.body.insertBefore(b, document.body.firstChild);
    document.body.classList.add('sbt-admin-preview');
    document.getElementById('sbtPreviewExit').addEventListener('click', clearFlag);
  }
  if (document.body) mountBanner(); else document.addEventListener('DOMContentLoaded', mountBanner);

  /* =================================================================
     6) Sample data (in memory only)
     ================================================================= */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function daysAgo(d, h) {
    var t = new Date();
    t.setDate(t.getDate() - d);
    t.setHours(h == null ? 11 : h, (d * 7) % 60, 0, 0);
    return t.toISOString();
  }
  function effPrice(p) {
    var price = Number(p.price) || 0, d = Number(p.discount_percent) || 0;
    return Math.round(price * (100 - d) / 100);
  }
  var RECEIPT_IMG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="560" viewBox="0 0 360 560">' +
    '<rect width="360" height="560" rx="18" fill="#F4F8FA"/><rect x="24" y="24" width="312" height="512" rx="14" fill="#fff" stroke="#D6E6EC"/>' +
    '<circle cx="180" cy="120" r="40" fill="#0F9BA8"/><path d="M162 120l12 12 24-24" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>' +
    '<text x="180" y="200" font-family="Arial" font-size="20" font-weight="700" text-anchor="middle" fill="#12284F">Transfer receipt</text>' +
    '<text x="180" y="232" font-family="Arial" font-size="15" text-anchor="middle" fill="#5B6B80">PREVIEW SAMPLE</text>' +
    '<rect x="56" y="280" width="248" height="14" rx="7" fill="#E9F1F5"/><rect x="56" y="310" width="200" height="14" rx="7" fill="#E9F1F5"/>' +
    '<rect x="56" y="340" width="228" height="14" rx="7" fill="#E9F1F5"/></svg>');

  function buildPreviewData(store) {
    var products = clone(window.DEFAULT_PRODUCTS || []);
    var categories = clone(window.DEFAULT_CATEGORIES || []);
    var settings = (store && typeof store.getDefaultSettings === 'function') ? store.getDefaultSettings() : {};
    var rates = (settings.shop && settings.shop.shipping_rates) || {};
    function ship(gov) { return Number(rates[gov] != null ? rates[gov] : ((settings.shop && settings.shop.shipping_cost) || 60)); }
    // the live catalogue may be empty → sample device names, clearly marked «(عينة)»
    var SAMPLE_DEVICES = [
      { id: 'prv-dev-1', name: 'جهاز تنحيف بالتبريد (عينة)', price: 85000 },
      { id: 'prv-dev-2', name: 'جهاز إزالة الشعر بالليزر (عينة)', price: 120000 },
      { id: 'prv-dev-3', name: 'جهاز شد البشرة بالراديو فريكونسي (عينة)', price: 45000 },
      { id: 'prv-dev-4', name: 'جهاز علاج طبيعي بالموجات فوق الصوتية (عينة)', price: 18000 },
      { id: 'prv-dev-5', name: 'جهاز كافيتيشن منزلي (عينة)', price: 6500 },
      { id: 'prv-dev-6', name: 'جهاز EMS لنحت الجسم (عينة)', price: 52000 },
      { id: 'prv-dev-7', name: 'جهاز هيدرافيشيال (عينة)', price: 38000 },
      { id: 'prv-dev-8', name: 'جهاز مساج بالضغط الهوائي (عينة)', price: 9500 }
    ];
    function P(i) { var list = products.length ? products : SAMPLE_DEVICES; return list[i % list.length]; }
    function item(i, qty) {
      var p = P(i), unit = effPrice(p);
      return {
        product_id: p._docId || p.id, product_name: p.name, product_image: p.image_url || '',
        unit_price: unit, original_price: Number(p.price) || 0, discount_percent: Number(p.discount_percent) || 0,
        quantity: qty, line_total: unit * qty, selected_color: '', made_to_order: !!p.made_to_order,
        name: p.name, color: '', qty: qty, price: unit
      };
    }

    var customers = [
      { full_name: 'د. أحمد سامي',    phone: '01012345678', backup_phone: '01198765432', email: 'clinic.sample1@example.com', governorate: 'القاهرة',    city: 'مدينة نصر',  address: '12 شارع مكرم عبيد، الدور الثالث' },
      { full_name: 'د. منى عبد الله', phone: '01123456789', backup_phone: '',            email: 'mona.sample@example.com',    governorate: 'الجيزة',     city: 'الدقي',      address: '5 شارع التحرير، عيادة رقم 4' },
      { full_name: 'مركز لمسة جمال',  phone: '01234567890', backup_phone: '01001112223', email: '',                           governorate: 'الإسكندرية', city: 'سموحة',      address: '22 شارع فوزي معاذ' },
      { full_name: 'د. كريم حسن',     phone: '01512345678', backup_phone: '',            email: 'karim.sample@example.com',   governorate: 'الدقهلية',   city: 'المنصورة',   address: 'برج الأطباء، شارع الجيش' },
      { full_name: 'سارة محمود',      phone: '01098765432', backup_phone: '',            email: '',                           governorate: 'الشرقية',    city: 'الزقازيق',   address: 'شارع الجلاء بجوار البنك الأهلي' }
    ];

    var plans = [
      // [customer, items, days ago, shipping, payment status, method, channel, extras]
      [0, [[0, 1]],          0, 'pending',    'pending', 'cod',         '',         {}],
      [1, [[4, 1], [6, 1]],  1, 'pending',    'pending', 'online_full', 'instapay', { payment_screenshot: RECEIPT_IMG, payment_screenshot_at: daysAgo(1, 13), screenshot_status: 'pending' }],
      [2, [[2, 2]],          2, 'processing', 'pending', 'cod_deposit', 'vodafone', { deposit_amount: 2000, payment_screenshot: RECEIPT_IMG, payment_screenshot_at: daysAgo(2, 15), screenshot_status: 'approved', screenshot_reviewed_at: daysAgo(2, 17) }],
      [3, [[5, 1]],          4, 'shipped',    'paid',    'online_full', 'vodafone', { payment_screenshot: RECEIPT_IMG, payment_screenshot_at: daysAgo(4, 10), screenshot_status: 'approved', screenshot_reviewed_at: daysAgo(4, 12), paid_at: daysAgo(4, 12) }],
      [0, [[1, 1], [7, 2]],  9, 'delivered',  'paid',    'cod',         '',         { paid_at: daysAgo(6, 16), delivered_at: daysAgo(6, 16) }],
      [4, [[3, 1]],         12, 'delivered',  'paid',    'cod',         '',         { paid_at: daysAgo(9, 14), delivered_at: daysAgo(9, 14) }],
      [1, [[6, 1]],         16, 'cancelled',  'pending', 'cod',         '',         { notes: 'العميل طلب الإلغاء قبل الشحن' }],
      [2, [[0, 1]],         21, 'returned',   'returned','cod',         '',         { paid_at: daysAgo(18, 12), delivered_at: daysAgo(18, 12) }],
      [3, [[4, 1]],         27, 'delivered',  'paid',    'online_full', 'instapay', { payment_screenshot: RECEIPT_IMG, screenshot_status: 'approved', paid_at: daysAgo(27, 12), delivered_at: daysAgo(24, 15) }]
    ];

    function makeOrder(n, c, items, dAgo, shipStatus, payStatus, method, channel, extra) {
      var sub = items.reduce(function (s, it) { return s + it.line_total; }, 0);
      var discount = items.reduce(function (s, it) { return s + (it.original_price - it.unit_price) * it.quantity; }, 0);
      var promo = n === 4 ? 'WELCOME10' : '';
      var promoOff = promo ? Math.round(sub * 0.10) : 0;
      var shipping = ship(c.governorate);
      var total = sub - promoOff + shipping;
      var num = 'SBT-PRV' + String(101 + n);
      var o = {
        _docId: num, id: num,
        order_number: num, order_password: 'PRV' + (4821 + n * 37),
        full_name: c.full_name, name: c.full_name, phone: c.phone, backup_phone: c.backup_phone, email: c.email,
        governorate: c.governorate, region: c.governorate, city: c.city, address: c.address,
        address_notes: n === 1 ? 'الاتصال قبل الوصول بساعة' : '', notes: '',
        payment_method: method, payment_channel: channel, deposit_amount: 0,
        items: items, items_count: items.length,
        total_quantity: items.reduce(function (s, it) { return s + it.quantity; }, 0),
        sub_total: sub, subtotal: sub, shipping: shipping, shipping_cost: shipping,
        discount_amount: discount + promoOff, promo_code: promo,
        total: total, total_amount: total, currency: 'EGP',
        shipping_status: shipStatus, payment_status: payStatus,
        created_at: daysAgo(dAgo, 10 + (n % 8))
      };
      return Object.assign(o, extra || {});
    }
    var orders = plans.map(function (pl, n) {
      var items = pl[1].map(function (x) { return item(x[0], x[1]); });
      return makeOrder(n, customers[pl[0]], items, pl[2], pl[3], pl[4], pl[5], pl[6], pl[7]);
    });

    // older history (deterministic) so «تقرير المبيعات» has something to show
    var seed = 20261;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    var GOVS = ['القاهرة', 'القاهرة', 'الجيزة', 'الإسكندرية', 'القاهرة', 'الدقهلية', 'الشرقية', 'القليوبية', 'الجيزة',
      'الغربية', 'المنوفية', 'أسيوط', 'المنيا', 'بورسعيد', 'سوهاج', 'الإسكندرية', 'البحيرة', 'دمياط'];
    var NAMES = ['د. ياسمين علي', 'مركز ريلاكس', 'د. محمد عادل', 'عيادة نيو لوك', 'د. نهى سمير', 'مركز فيت آند شيب',
      'د. عمرو خالد', 'بيوتي سنتر', 'د. رانيا فؤاد', 'مركز هيلث بلس', 'د. طارق منصور', 'عيادة سكين كير'];
    for (var k = 0; k < 46; k++) {
      var dAgo = 1 + Math.floor(rnd() * 160);
      var r = rnd();
      var st = dAgo <= 3 ? (r < 0.5 ? 'pending' : 'processing')
        : (r < 0.1 ? 'cancelled' : r < 0.15 ? 'returned' : dAgo <= 6 ? 'shipped' : 'delivered');
      var gov = GOVS[Math.floor(rnd() * GOVS.length)];
      var cust = { full_name: NAMES[Math.floor(rnd() * NAMES.length)], phone: '010' + String(10000000 + Math.floor(rnd() * 89999999)),
        backup_phone: '', email: '', governorate: gov, city: gov, address: 'عنوان تجريبي للمعاينة' };
      var its = [item(Math.floor(rnd() * 8), rnd() < 0.15 ? 2 : 1)];
      if (rnd() < 0.2) its.push(item(Math.floor(rnd() * 8), 1));
      var method = r < 0.55 ? 'cod' : r < 0.8 ? 'online_full' : 'cod_deposit';
      orders.push(makeOrder(plans.length + k, cust, its, dAgo, st,
        st === 'delivered' ? 'paid' : st === 'returned' ? 'returned' : 'pending',
        method, method === 'cod' ? '' : (r < 0.7 ? 'instapay' : 'vodafone'),
        st === 'cancelled' && r < 0.04 ? { screenshot_status: 'rejected' } : null));
    }

    var returns = [
      { order: orders[7], status: 'completed', days: 19, reason: 'الجهاز وصل والكرتونة مفتوحة، واتفقنا على الاسترجاع', note: 'تم الاستلام والفحص' },
      { order: orders[5], status: 'pending',   days: 3,  reason: 'محتاج أبدّل بجهاز بقدرة أعلى لنفس الاستخدام', note: '' },
      { order: orders[4], status: 'rejected',  days: 5,  reason: 'غيرت رأيي', note: 'عدّت مدة الاسترجاع المسموحة' }
    ].map(function (r) {
      var o = r.order;
      var id = 'RET-' + o.order_number.replace(/[^A-Z0-9]/gi, '');
      o.return_request_id = id;
      o.return_request_status = r.status;
      o.return_request_created_at = daysAgo(r.days, 12);
      return {
        _docId: id, id: id, order_number: o.order_number, order_password: o.order_password,
        customer_name: o.full_name, customer_phone: o.phone, customer_email: o.email,
        reason: r.reason, items: clone(o.items), total_amount: o.total_amount,
        product_images: [], status: r.status, admin_note: r.note,
        created_at: daysAgo(r.days, 12), _order_doc_id: o._docId
      };
    });

    var coupons = [
      { code: 'WELCOME10', type: 'percent', value: 10,  min_total: 5000,  max_uses: 50, used_count: 7, active: true,  expires_at: daysAgo(-60, 23), created_at: daysAgo(30) },
      { code: 'CLINIC500', type: 'fixed',   value: 500, min_total: 15000, max_uses: 20, used_count: 3, active: true,  expires_at: daysAgo(-20, 23), created_at: daysAgo(14) },
      { code: 'EID2026',   type: 'percent', value: 15,  min_total: 0,     max_uses: 100, used_count: 41, active: true, expires_at: daysAgo(5, 23),  created_at: daysAgo(60) },
      { code: 'VIP-8QK2ZT', type: 'percent', value: 5,  min_total: 0,     max_uses: 1,  used_count: 0, active: false, expires_at: null,            created_at: daysAgo(8) }
    ].map(function (c, i) { c._docId = 'cpn_preview_' + (i + 1); return c; });

    var testimonials = [
      { name: 'د. أحمد سامي (عينة)', city: 'القاهرة', rating: 5, text: 'نص تجريبي للمعاينة: الجهاز وصل في ميعاده والتدريب كان واضح.', published: true, verified_buyer: true, order_number: orders[4].order_number, review_type: 'brand', created_at: daysAgo(5) },
      { name: 'سارة محمود (عينة)', city: 'الشرقية', rating: 4, text: 'نص تجريبي للمعاينة: خدمة ما بعد البيع ممتازة.', product_id: P(3).id, product_name: P(3).name, published: true, verified_buyer: true, order_number: orders[5].order_number, review_type: 'product', created_at: daysAgo(8) },
      { name: 'د. منى عبد الله (عينة)', city: 'الجيزة', rating: 5, text: 'نص تجريبي للمعاينة: رأي بانتظار المراجعة.', pending: true, published: false, review_type: 'brand', created_at: daysAgo(1) }
    ].map(function (t, i) { t._docId = 'testi_preview_' + (i + 1); t.id = t._docId; return t; });

    // abandoned checkouts (السلات المتروكة) + maintenance requests (طلبات الصيانة)
    function hoursAgo(h) { return new Date(Date.now() - h * 3600000).toISOString(); }
    function cartLine(i, qty) { var p = P(i); return { product_id: p._docId || p.id, name: p.name, color: '', qty: qty, price: effPrice(p) }; }
    function draft(id, d) {
      d.id = 'prv-draft-' + id;
      d.subtotal = d.cart.reduce(function (s, it) { return s + it.price * it.qty; }, 0);
      d.updated_at = d.updated_at || d.created_at;
      return d;
    }
    var drafts = [
      draft(1, { name: 'د. هالة فتحي', phone: '01011122233', email: 'hala.sample@example.com', governorate: 'القاهرة', cart: [cartLine(0, 1)], status: 'open', created_at: hoursAgo(3), updated_at: hoursAgo(2.6) }),
      draft(2, { name: '', phone: null, email: 'beauty.center.sample@example.com', governorate: '', cart: [cartLine(6, 1), cartLine(4, 2)], status: 'open', created_at: hoursAgo(20) }),
      draft(3, { name: 'مركز روز', phone: '01122233344', email: null, governorate: 'الإسكندرية', cart: [cartLine(1, 1)], status: 'open', created_at: hoursAgo(50) }),
      draft(4, { name: 'د. وليد حمدي', phone: '01233344455', email: null, governorate: 'الدقهلية', cart: [cartLine(2, 1)], status: 'contacted', contacted_at: hoursAgo(26), admin_note: 'هيكلمنا بعد ما يقرر بين جهازين', created_at: hoursAgo(30) }),
      draft(5, { name: 'د. أحمد سامي', phone: '01012345678', email: 'clinic.sample1@example.com', governorate: 'القاهرة', cart: [cartLine(0, 1)], status: 'converted', order_number: orders[0].order_number, contacted_at: hoursAgo(10), created_at: hoursAgo(12) }),
      draft(6, { name: 'د. منى عبد الله', phone: '01123456789', email: 'mona.sample@example.com', governorate: 'الجيزة', cart: [cartLine(4, 1), cartLine(6, 1)], status: 'converted', order_number: orders[1].order_number, created_at: hoursAgo(26) }),
      draft(7, { name: 'تجربة', phone: '01000000000', email: null, governorate: '', cart: [cartLine(3, 1)], status: 'dismissed', admin_note: 'رقم غلط', created_at: hoursAgo(120) })
    ];
    var maintenance = [
      { id: 'prv-mnt-1', name: 'د. أحمد سامي', phone: '01012345678', order_number: orders[4].order_number, device: P(1).name,
        problem: 'الجهاز بيفصل لوحده بعد حوالي ١٠ دقايق تشغيل، وبيظهر صوت تنبيه قبلها.', status: 'new', created_at: hoursAgo(5) },
      { id: 'prv-mnt-2', name: 'سارة محمود', phone: '01098765432', order_number: orders[5].order_number, device: P(3).name,
        problem: 'الشاشة مش بتنور خالص من امبارح، الكهرباء موصلة كويس.', status: 'in_progress', admin_note: 'اتفقنا على زيارة فني يوم الخميس', created_at: hoursAgo(40) },
      { id: 'prv-mnt-3', name: 'مركز لمسة جمال', phone: '01234567890', order_number: '', device: 'جهاز قديم من غير رقم طلب',
        problem: 'محتاجين صيانة دورية وتغيير الفلتر.', status: 'resolved', created_at: hoursAgo(24 * 9) }
    ].map(function (m) { m.updated_at = m.created_at; return m; });
    var consultations = [
      { id: 'prv-cns-1', name: 'د. نهى عادل', phone: '01055566677', clinic: 'مركز نهى للتجميل', device: P(0).name,
        message: 'عايزة جهاز مناسب لمركز صغير، والميزانية في حدود ٤٠ ألف. ممكن تقسيط؟', status: 'new', created_at: hoursAgo(1.5) },
      { id: 'prv-cns-2', name: 'كريم فؤاد', phone: '01188899900', clinic: '', device: '',
        message: '', status: 'new', created_at: hoursAgo(9) },
      { id: 'prv-cns-3', name: 'د. رانيا صبحي', phone: '01244455566', clinic: 'عيادة العلاج الطبيعي، المنصورة', device: P(2).name,
        message: 'محتاجة أعرف الفرق بينه وبين الموديل الأحدث، وهل فيه تدريب؟', status: 'contacted', admin_note: 'هتزورنا يوم السبت', created_at: hoursAgo(28) },
      { id: 'prv-cns-4', name: 'هبة سمير', phone: '01533322211', clinic: '', device: P(3).name,
        message: 'للاستخدام في البيت.', status: 'converted', created_at: hoursAgo(24 * 6) },
      { id: 'prv-cns-5', name: 'تجربة', phone: '01000000000', clinic: '', device: '', message: '', status: 'closed', created_at: hoursAgo(24 * 12) }
    ].map(function (c) { c.updated_at = c.created_at; return c; });

    return {
      products: products, categories: categories, settings: settings,
      orders: orders, returns: returns, coupons: coupons, testimonials: testimonials,
      drafts: drafts, maintenance: maintenance, consultations: consultations
    };
  }

  /* =================================================================
     7) Wrap NanoStore (js/store.js) and RodyEmail (js/email.js)
        as soon as they are defined, before admin.js runs.
     ================================================================= */
  var WRITE_RE = /^_?(save|delete|hide|unhide|update|add|toggle|submit|increment|import|change|attach|request|confirm|restore|decrement|mark)/;

  function patchStore(store) {
    if (!store || store.__sbtPreview) return;
    var D = null;
    function data() { return D || (D = buildPreviewData(store)); }
    var USER = { email: 'preview@localhost', ts: Date.now(), via: 'preview' };

    // reads → in-memory sample data
    store.getCategories   = function () { return data().categories; };
    store.getProducts     = function () { return data().products.filter(function (p) { return p.active !== false; }); };
    store.getAllProducts  = function () { return data().products; };
    store.getTestimonials = function () { return data().testimonials; };
    store.getSettings     = function () { return data().settings; };
    store.getCoupons      = function () { return data().coupons; };
    store.getReturns      = function () { return data().returns; };
    store.getCheckoutDrafts      = function () { return Promise.resolve(data().drafts.slice()); };
    store.getMaintenanceRequests = function () { return Promise.resolve(data().maintenance.slice()); };
    store.getConsultations       = function () { return Promise.resolve(data().consultations.slice()); };
    store.getNotifySettings      = function () { return Promise.resolve({ notify_whatsapp: false, whatsapp_phone: '', whatsapp_apikey: '', notify_email: false, owner_email: '' }); };
    store.getAllOrders    = function () {
      return Promise.resolve(data().orders.slice().sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); }));
    };
    store.onOrdersChange = function (cb) {
      store.getAllOrders().then(function (list) { try { cb(list); } catch (e) {} });
      return function () {};
    };
    store.exportAllData = function () {
      var d = data();
      return Promise.resolve({ version: 2, preview: true, exported_at: new Date().toISOString(),
        categories: d.categories, products: d.products, testimonials: d.testimonials,
        settings: d.settings, coupons: d.coupons, orders: d.orders });
    };

    // auth → preview session (no password, nothing stored)
    store.isLoggedIn = function () { return true; };
    store.getCurrentUser = function () { return USER; };
    store._getCredentials = function () { return Promise.resolve({ email: USER.email, password: '' }); };
    store.login = function () { return Promise.resolve(true); };
    store.logout = function () { clearFlag(); };

    // writes (and the alert test, which really sends) → blocked
    Object.keys(store).forEach(function (k) {
      if (typeof store[k] === 'function' && (WRITE_RE.test(k) || k === 'testOrderAlert')) {
        store[k] = function () { notifyBlocked(); return Promise.reject(previewError()); };
      }
    });
    store.__sbtPreview = true;
  }

  function patchEmail(mail) {
    if (!mail || mail.__sbtPreview) return;
    Object.keys(mail).forEach(function (k) {
      if (typeof mail[k] !== 'function') return;
      if (k === 'isConfigured') mail[k] = function () { return false; };
      else if (/^send/.test(k)) mail[k] = function () { notifyBlocked(); return Promise.resolve({ ok: false, error: MSG }); };
    });
    mail.__sbtPreview = true;
  }

  function trap(name, patch) {
    var value = window[name];
    if (value) patch(value);
    Object.defineProperty(window, name, {
      configurable: true, enumerable: true,
      get: function () { return value; },
      set: function (v) { value = v; patch(v); }
    });
  }
  trap('NanoStore', patchStore);
  trap('RodyEmail', patchEmail);

  console.info('[SBT] Admin preview mode — sample data in memory, saving disabled.');
})();
