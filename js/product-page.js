/* =====================================================================
   تقنيات الرشاقة والجمال — generated SEO pages (/p/, /c/, 404)
   ---------------------------------------------------------------------
   - Add to cart: SAME localStorage key and line format as js/app.js
     (rody_cart_v2, { key: id|colour, productId, color, qty, image,
     made_to_order }), so the item is in the store's cart on the homepage.
   - Navbar / footer buttons (cart, favourites, returns, policies) open the
     matching drawer on the homepage (index.html#cart …).
   - When Supabase is connected (js/site-config.js), the product's current
     price and stock are fetched and shown, so a static page is never stale.
     Without Supabase: no network request at all.
   ===================================================================== */
(function () {
  'use strict';

  var CART_KEY = 'rody_cart_v2';   // js/app.js → CART_KEY
  var FAV_KEY = 'rody_favs_v1';    // js/app.js → FAV_KEY
  var SITE = window.SBT_SITE_CONFIG || {};
  var WA = String((SITE.brand && SITE.brand.whatsapp) || '').replace(/\D/g, '');

  var dataEl = document.getElementById('sbtPageData');
  var PAGE = {};
  try { PAGE = dataEl ? JSON.parse(dataEl.textContent) : {}; } catch (e) { PAGE = {}; }
  var CURRENCY = PAGE.currency || 'ج.م';
  var P = PAGE.product || null;

  function $(id) { return document.getElementById(id); }
  function readJson(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function money(n) { return Number(n || 0).toLocaleString('ar-EG') + ' ' + CURRENCY; }

  /* ---------- homepage drawers from the shared navbar/footer ---------- */
  window.openCart = function () { location.href = '/#cart'; };
  window.openFavModal = function () { location.href = '/#favorites'; };
  window.openReturnFromStore = function () { location.href = '/#return'; };
  window.openCustomerServiceModal = function (tab) { location.href = '/#cs-' + (tab || 'returns'); };

  /* ---------- WhatsApp links, year, badges ---------- */
  document.querySelectorAll('[data-wa]').forEach(function (a) {
    if (WA) { a.href = 'https://wa.me/' + WA; a.target = '_blank'; a.rel = 'noopener'; }
  });
  var year = $('year'); if (year) year.textContent = new Date().getFullYear();

  function updateBadges() {
    var cart = readJson(CART_KEY, []);
    var favs = readJson(FAV_KEY, []);
    var count = Array.isArray(cart) ? cart.reduce(function (s, it) { return s + (Number(it.qty) || 0); }, 0) : 0;
    var cb = $('navCartBadge'), fb = $('navFavBadge');
    if (cb) { cb.textContent = count; cb.style.display = count ? '' : 'none'; }
    var n = Array.isArray(favs) ? favs.length : 0;
    if (fb) { fb.textContent = n; fb.style.display = n ? '' : 'none'; }
    [['menuCartBadge', count], ['menuFavBadge', n], ['navToggleBadge', count]].forEach(function (b) {
      var el = $(b[0]); if (el) { el.textContent = b[1]; el.style.display = b[1] ? '' : 'none'; }
    });
  }
  updateBadges();
  window.addEventListener('storage', function (e) { if (e.key === CART_KEY || e.key === FAV_KEY) updateBadges(); });

  if (!P) return;   // category / 404 pages stop here

  /* ---------- product page ---------- */
  var addBtn = $('ppAddToCart');
  var note = $('ppCartNote');
  var qtyInput = $('ppQty');
  var mainImg = $('ppMainImg');

  function selectedVariant() {
    var r = document.querySelector('input[name="ppVariant"]:checked');
    return r ? r.value : '';
  }
  // mirrors js/app.js → effectiveStock / variantImage
  function stockFor(color) {
    if (P.made_to_order) return Infinity;
    var vs = P.variants || [];
    if (color) {
      var v = vs.find(function (x) { return x.name === color; });
      if (v && v.stock != null) return Number(v.stock);
    }
    if (vs.length && vs.every(function (x) { return x.stock != null; })) {
      return vs.reduce(function (s, x) { return s + (Number(x.stock) || 0); }, 0);
    }
    return Number(P.stock) || 0;
  }
  function imageFor(color) {
    var v = (P.variants || []).find(function (x) { return x.name === color; });
    return (v && v.image_url) || P.image || '';
  }
  function effectivePrice() {
    var price = Number(P.price) || 0, d = Number(P.discount_percent) || 0;
    return d > 0 && d < 100 ? Math.round(price * (1 - d / 100)) : price;
  }
  function showNote(html, isError) {
    if (!note) return;
    note.innerHTML = html;
    note.className = 'pp-cart-note' + (isError ? ' is-error' : ' is-ok');
    note.hidden = false;
  }

  function render() {
    var color = selectedVariant();
    var stock = stockFor(color);
    var eff = effectivePrice(), price = Number(P.price) || 0;
    var priceEl = document.querySelector('[data-live="price"]');
    var oldEl = document.querySelector('[data-live="old"]');
    var offEl = document.querySelector('[data-live="off"]');
    var stockEl = document.querySelector('[data-live="stock"]');
    var cell = document.querySelector('[data-live="stock-cell"]');
    if (priceEl) priceEl.textContent = money(eff);
    if (oldEl) { oldEl.textContent = money(price); oldEl.hidden = !(eff < price); }
    if (offEl) { offEl.textContent = 'خصم ' + (Number(P.discount_percent) || 0) + '%'; offEl.hidden = !(Number(P.discount_percent) > 0); }
    var txt, cls;
    if (P.inactive) { txt = 'الجهاز ده مش متاح حالياً'; cls = 'out'; }
    else if (P.made_to_order) { txt = 'بالحجز — بيتجهز مخصوص ليك'; cls = 'mto'; }
    else if (stock > 0) { txt = stock <= 5 ? 'متوفر — آخر ' + stock + ' قطع' : 'متوفر في المخزون'; cls = 'in'; }
    else { txt = 'غير متوفر حالياً'; cls = 'out'; }
    if (stockEl) { stockEl.textContent = txt; stockEl.className = 'pp-stock is-' + cls; }
    if (cell) cell.textContent = txt;
    if (addBtn) {
      var out = cls === 'out';
      addBtn.disabled = out;
      addBtn.innerHTML = '<i class="fas fa-cart-plus" aria-hidden="true"></i> ' + (out ? 'غير متوفر' : (P.made_to_order ? 'احجز وأضف للسلة' : 'أضف للسلة'));
    }
  }

  // quantity
  document.querySelectorAll('.pp-qty-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var n = Math.max(1, Math.min(99, (parseInt(qtyInput.value, 10) || 1) + Number(b.getAttribute('data-qty'))));
      qtyInput.value = n;
    });
  });
  // gallery thumbnails
  document.querySelectorAll('.pp-thumb').forEach(function (t) {
    t.addEventListener('click', function () {
      if (mainImg) mainImg.src = t.getAttribute('data-src');
      document.querySelectorAll('.pp-thumb').forEach(function (x) { x.classList.toggle('is-active', x === t); });
    });
  });
  // colour variants
  document.querySelectorAll('input[name="ppVariant"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var img = imageFor(r.value);
      if (mainImg && img) mainImg.src = /^(https?:)?\/\//.test(img) ? img : '/' + img.replace(/^\.?\//, '');
      render();
    });
  });

  // add to cart (same rules as js/app.js → addToCart)
  if (addBtn) addBtn.addEventListener('click', function () {
    var color = selectedVariant();
    if ((P.variants || []).length && !color) { showNote('اختار اللون الأول', true); return; }
    var qty = Math.max(1, Math.min(99, parseInt(qtyInput && qtyInput.value, 10) || 1));
    var stock = stockFor(color);
    if (!P.made_to_order && stock <= 0) { showNote('نفدت الكمية', true); return; }
    var cart = readJson(CART_KEY, []);
    if (!Array.isArray(cart)) cart = [];
    var key = P.id + '|' + (color || '');
    var line = cart.find(function (c) { return c.key === key; });
    var newQty = (line ? Number(line.qty) || 0 : 0) + qty;
    if (!P.made_to_order && newQty > stock) { showNote('الكمية المتاحة ' + stock + ' فقط', true); return; }
    if (line) line.qty = newQty;
    else cart.push({ key: key, productId: P.id, color: color || '', qty: qty, image: imageFor(color), made_to_order: !!P.made_to_order });
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }
    catch (e) { showNote('المتصفح مش سامح بالحفظ، اطلب على واتساب بدلاً من كده', true); return; }
    updateBadges();
    showNote('اتضاف للسلة ✓ <a href="/#cart">إتمام الطلب</a> أو <a href="/#shopSection">كمّل تسوق</a>');
  });

  render();

  /* ---------- live price/stock (only when Supabase is connected) ---------- */
  var sb = SITE.supabase || {};
  var url = String(sb.url || '').replace(/\/+$/, '');
  var key = String(sb.anonKey || '');
  if (url && key && window.fetch) {
    fetch(url + '/rest/v1/products?select=data&id=eq.' + encodeURIComponent(P.id), {
      headers: { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' }
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) {
      if (!Array.isArray(rows)) return;
      var d = rows[0] && rows[0].data;
      if (!d || d.active === false) { P.inactive = true; render(); return; }
      P.price = Number(d.price) || P.price;
      P.discount_percent = Number(d.discount_percent) || 0;
      P.stock = d.stock == null ? null : Number(d.stock);
      P.made_to_order = !!d.made_to_order;
      if (Array.isArray(d.variants)) P.variants = d.variants.map(function (v) {
        return { name: v.name, stock: v.stock == null ? null : Number(v.stock), image_url: v.image_url || '' };
      });
      render();
    }).catch(function () { /* keep the static values */ });
  }
})();
