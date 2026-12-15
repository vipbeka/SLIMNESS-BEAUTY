/* =====================================================================
   تقنيات الرشاقة والجمال — Frontend App Logic (Enhanced)
   - يعرض: الإعدادات / الأقسام / المنتجات / الآراء
   - يدير: السلة، المفضلة، عرض المنتج، الـ checkout
   - مميزات: variants ألوان، صور متعددة، COD+ديبوزت، فودافون/إنستاباي
   - استرجاع من المتجر برقم الأوردر + كلمة السر مع شرط 7 أيام
   - الفاتورة، الكوبونات الذكية، الكونفيتي، الفراشات، صور الأقسام
   ===================================================================== */
/* Set an <img>'s source without losing its optimized <picture> twin:
   - same image (logo.png vs logo-128.png / .webp) → keep the optimized variant
   - a different image (changed in config/admin)  → drop the stale <source>s */
window.SBT_setImgSrc = function (el, url) {
  if (!el || !url) return;
  const norm = (u) => String(u || '').split(/[?#]/)[0].replace(/(-\d+)?\.(png|jpe?g|webp|avif)$/i, '');
  if (norm(url) === norm(el.getAttribute('src'))) return;
  const pic = el.parentElement && el.parentElement.tagName === 'PICTURE' ? el.parentElement : null;
  if (pic) pic.querySelectorAll('source').forEach((s) => s.remove());
  el.src = url;
};

(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  // بيانات البراند الثابتة (js/site-config.js)
  const SITE = window.SBT_SITE_CONFIG || { brand: {}, hero: {} };
  const BRAND_NAME = (SITE.brand && SITE.brand.name_ar) || 'تقنيات الرشاقة والجمال';
  const BRAND_WA = (SITE.brand && SITE.brand.whatsapp) || '201016019537';

  // Keep page scrolling available unless an actual modal/cart overlay is open.
  // This avoids a stale body overflow lock on touch devices after close actions.
  function syncScrollLock() {
    const locked = !!document.querySelector('.modal-overlay.active, .cart-overlay.open, .cart-drawer.open');
    document.body.classList.toggle('modal-open', locked);
    document.documentElement.classList.toggle('modal-open', locked);
    if (!locked) {
      document.body.style.removeProperty('overflow');
      document.body.style.removeProperty('touch-action');
    }
  }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  // رابط ثابت لكل منتج يمكن مشاركته وفتحه مباشرة من أي جهاز.
  function productUrl(productId) {
    const url = new URL(window.location.href);
    url.hash = 'product=' + encodeURIComponent(String(productId));
    return url.href;
  }

  const DEFAULT_SEO = {
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content || '',
    image: document.querySelector('meta[property="og:image"]')?.content || '',
    ogTitle: document.querySelector('meta[property="og:title"]')?.content || '',
    ogDescription: document.querySelector('meta[property="og:description"]')?.content || '',
    ogUrl: document.querySelector('meta[property="og:url"]')?.content || '',
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || ''
  };
  function setMeta(selector, attribute, value) {
    const el = document.querySelector(selector);
    if (el && value != null) el.setAttribute(attribute, String(value));
  }
  function updateProductSeo(p) {
    if (!p) return;
    const name = String(p.name || 'جهاز من ' + BRAND_NAME).trim();
    const description = String(p.description || `اكتشف ${name} من ${BRAND_NAME} مع التوصيل إلى جميع محافظات مصر.`).replace(/\s+/g, ' ').trim().slice(0, 155);
    const image = mainProductImage(p) || DEFAULT_SEO.image;
    const canonical = new URL(window.location.href);
    canonical.search = '';
    canonical.hash = '';
    document.title = `${name} | ${BRAND_NAME}`;
    setMeta('meta[name="description"]', 'content', description);
    setMeta('meta[property="og:title"]', 'content', `${name} | ${BRAND_NAME}`);
    setMeta('meta[property="og:description"]', 'content', description);
    setMeta('meta[property="og:type"]', 'content', 'product');
    setMeta('meta[property="og:url"]', 'content', productUrl(p._docId || p.id));
    setMeta('meta[property="og:image"]', 'content', image);
    setMeta('meta[property="og:image:alt"]', 'content', name);
    setMeta('meta[name="twitter:title"]', 'content', `${name} | ${BRAND_NAME}`);
    setMeta('meta[name="twitter:description"]', 'content', description);
    setMeta('meta[name="twitter:image"]', 'content', image);
    setMeta('meta[name="twitter:image:alt"]', 'content', name);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.href = canonical.href;
    let schema = document.getElementById('product-seo-schema');
    if (!schema) {
      schema = document.createElement('script');
      schema.id = 'product-seo-schema';
      schema.type = 'application/ld+json';
      document.head.appendChild(schema);
    }
    const stock = effectiveStock(p, null);
    schema.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Product', name, description,
      image: image ? [image] : [], url: productUrl(p._docId || p.id), brand: { '@type': 'Brand', name: BRAND_NAME },
      offers: { '@type': 'Offer', priceCurrency: 'EGP', price: effectivePrice(p), availability: stock === 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock', url: productUrl(p._docId || p.id) }
    });
  }
  function resetSeoMetadata() {
    document.title = DEFAULT_SEO.title;
    setMeta('meta[name="description"]', 'content', DEFAULT_SEO.description);
    setMeta('meta[property="og:title"]', 'content', DEFAULT_SEO.ogTitle);
    setMeta('meta[property="og:description"]', 'content', DEFAULT_SEO.ogDescription);
    setMeta('meta[property="og:type"]', 'content', 'website');
    setMeta('meta[property="og:url"]', 'content', DEFAULT_SEO.ogUrl);
    setMeta('meta[property="og:image"]', 'content', DEFAULT_SEO.image);
    setMeta('meta[name="twitter:title"]', 'content', DEFAULT_SEO.ogTitle);
    setMeta('meta[name="twitter:description"]', 'content', DEFAULT_SEO.ogDescription);
    setMeta('meta[name="twitter:image"]', 'content', DEFAULT_SEO.image);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl && DEFAULT_SEO.canonical) canonicalEl.setAttribute('href', DEFAULT_SEO.canonical);
    const schema = document.getElementById('product-seo-schema');
    if (schema) schema.remove();
  }

  window.copyProductLink = async function(productId) {
    const link = productUrl(productId);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(link);
      } else {
        const input = document.createElement('textarea');
        input.value = link;
        input.style.position = 'fixed'; input.style.opacity = '0';
        document.body.appendChild(input); input.focus(); input.select();
        document.execCommand('copy'); input.remove();
      }
      toast('تم نسخ رابط المنتج بنجاح', 'success');
    } catch (e) {
      toast('تعذر نسخ الرابط، يمكنك نسخ الرابط الظاهر أعلى المتصفح', 'warning');
    }
  };

  function maybeOpenProductFromUrl() {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const queryParams = new URLSearchParams(window.location.search);
    const productId = hashParams.get('product') || queryParams.get('product');
    if (productId && PRODUCTS.some(p => (p._docId || p.id) === productId)) {
      openProductDetail(productId, false);
    }
  }

  // ---------- State ----------
  let SETTINGS = (window.NanoStore && NanoStore.getSettings()) || {};
  let CATEGORIES = (window.NanoStore && NanoStore.getCategories()) || [];
  let PRODUCTS = (window.NanoStore && NanoStore.getProducts()) || [];
  let TESTIMONIALS = (window.NanoStore && NanoStore.getTestimonials()) || [];

  let CURRENCY = 'ج.م';
  let CURRENCY_LOCALE = 'ar-EG';
  let SHIPPING_COST = 60;
  let FREE_SHIPPING_OVER = 1000;
  let SHIPPING_RATES = {};
  let SELECTED_REGION = '';
  let WHATSAPP = BRAND_WA;
  let appliedCoupon = null;

  function refreshFromStore() {
    if (!window.NanoStore) return;
    SETTINGS = NanoStore.getSettings() || {};
    CATEGORIES = NanoStore.getCategories() || [];
    PRODUCTS = NanoStore.getProducts() || [];
    const fromStore = NanoStore.getTestimonials() || [];
    // ✅ احترام تدخّل الأدمن: لو الأدمن مسح/عدّل، ما نرجعش للـ defaults
    let _testiManaged = false;
    try { _testiManaged = JSON.parse(localStorage.getItem('rody_testi_managed_v1') || 'false'); } catch (e) {}
    if (_testiManaged) {
      TESTIMONIALS = fromStore;
    } else {
      TESTIMONIALS = fromStore.length ? fromStore : (Array.isArray(window.DEFAULT_TESTIMONIALS) ? window.DEFAULT_TESTIMONIALS.slice() : []);
    }
    CURRENCY = (SETTINGS.shop && SETTINGS.shop.currency) || CURRENCY;
    CURRENCY_LOCALE = (SETTINGS.shop && SETTINGS.shop.currency_locale) || CURRENCY_LOCALE;
    // 🚚 قيمة الشحن الافتراضية (fallback)
    if (SETTINGS.shop && SETTINGS.shop.shipping_cost != null && SETTINGS.shop.shipping_cost !== '') {
      var _sc = Number(SETTINGS.shop.shipping_cost);
      if (!isNaN(_sc) && _sc >= 0) SHIPPING_COST = _sc;
    }
    // 🚚 الشحن المجاني: لو الأدمن حطّيت صفر → مفيش شحن مجاني نهائياً
    if (SETTINGS.shop && SETTINGS.shop.free_shipping_over != null && SETTINGS.shop.free_shipping_over !== '') {
      var _fs = Number(SETTINGS.shop.free_shipping_over);
      if (!isNaN(_fs) && _fs >= 0) FREE_SHIPPING_OVER = _fs;
    }
    SHIPPING_RATES = (SETTINGS.shop && SETTINGS.shop.shipping_rates && typeof SETTINGS.shop.shipping_rates === 'object') ? SETTINGS.shop.shipping_rates : {};
    WHATSAPP = (SETTINGS.brand && SETTINGS.brand.whatsapp) || WHATSAPP;
  }

  let activeCategory = '';
  let activeSearch = '';
  let activeSort = 'newest';
  let activePriceRange = '';

  let cart = [];
  let favorites = [];
  const CART_KEY = 'rody_cart_v2';
  const FAV_KEY = 'rody_favs_v1';

  function loadCart() {
    try { cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch(e) { cart = []; }
    try { favorites = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch(e) { favorites = []; }
  }
  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch(e) {}
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favorites)); } catch(e) {}
  }

  // ---------- Utils ----------
  function effectivePrice(p) {
    const price = Number(p.price) || 0;
    const d = Number(p.discount_percent) || 0;
    return d > 0 && d < 100 ? Math.round(price * (1 - d / 100)) : price;
  }
  function isMto(p) { return !!(p && p.made_to_order); }
  function variantStock(p, name) {
    if (!Array.isArray(p.variants) || !p.variants.length) return null;
    const v = p.variants.find(x => x.name === name);
    return v && v.stock != null ? Number(v.stock) : null;
  }
  function effectiveStock(p, color) {
    if (isMto(p)) return Infinity;
    if (color) {
      const vs = variantStock(p, color);
      if (vs != null) return vs;
    }
    if (Array.isArray(p.variants) && p.variants.length) {
      const allTracked = p.variants.every(v => v.stock != null);
      if (allTracked) return p.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
    }
    return Number(p.stock) || 0;
  }
  function mainProductImage(p) {
    if (Array.isArray(p.variants) && p.variants.length) {
      const idx = Math.min(Math.max(0, Number(p.main_variant_index) || 0), p.variants.length - 1);
      if (p.variants[idx] && p.variants[idx].image_url) return p.variants[idx].image_url;
      const f = p.variants.find(v => v.image_url);
      if (f) return f.image_url;
    }
    return p.image_url || '';
  }
  function variantImage(p, name) {
    if (!name || !Array.isArray(p.variants)) return mainProductImage(p);
    const v = p.variants.find(x => x.name === name);
    return (v && v.image_url) ? v.image_url : mainProductImage(p);
  }
  function mainVariantName(p) {
    if (!Array.isArray(p.variants) || !p.variants.length) return '';
    const idx = Math.min(Math.max(0, Number(p.main_variant_index) || 0), p.variants.length - 1);
    return (p.variants[idx] && p.variants[idx].name) || '';
  }
  function formatPrice(n) { return Number(n || 0).toLocaleString(CURRENCY_LOCALE); }
  function fmtMoney(n) { return formatPrice(n) + ' ' + CURRENCY; }

  function whatsappLink(text) {
    const num = String(WHATSAPP).replace(/[^\d]/g, '');
    return 'https://wa.me/' + num + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  function toast(msg, type='success') {
    const el = $('toastEl'); if (!el) return;
    $('toastText').textContent = msg;
    el.className = 'toast show' + (type==='error' ? ' error' : (type==='info' ? ' info' : ''));
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2800);
  }
  window.rodyToast = toast;

  // ---------- Bindings ----------
  function applyBinding() {
    refreshFromStore();
    const root = document;

    qsa('[data-bind="brand.logo"]', root).forEach(el => {
      // أولوية ذكية: cache محلي أولاً (يمنع الاختفاء) → السيرفر → window
      // لو الـ cache موجود، استخدمه فوراً وبعدين update من السيرفر
      let cachedUrl = '';
      try {
        const cached = JSON.parse(localStorage.getItem('rody_logo_cache_v1') || 'null');
        if (cached && cached.url) cachedUrl = cached.url;
      } catch(e){}
      const serverUrl = (SETTINGS.brand && SETTINGS.brand.logo) || '';
      // ✅ نستخدم السيرفر لو موجود، وإلا الـ cache، وإلا window
      let url = serverUrl || cachedUrl || window.__RODY_LOGO_URL__ || '';

      if (el.tagName === 'IMG') {
        if (url) {
          // ✅ احفظ في cache دائم — لو السيرفر رجّع لوجو ��غيّر cache
          window.__RODY_LOGO_URL__ = url;
          try { localStorage.setItem('rody_logo_cache_v1', JSON.stringify({ url, ts: Date.now() })); } catch(e){}
          window.SBT_setImgSrc(el, url);
          el.style.display = '';
          el.setAttribute('data-logo-set', '1');
          // ✅ منع الاختفاء: لو فشل التحميل، أعد المحاولة بدلاً من الإخفاء
          el.onerror = function() {
            if (!this._retries) this._retries = 0;
            if (this._retries < 3) {
              this._retries++;
              const u = url;
              setTimeout(() => { 
                this.src = u + (u.indexOf('?') > -1 ? '&' : '?') + 'r=' + Date.now(); 
              }, 600 * this._retries);
            }
            // لا نخفي العنصر أبداً — نحافظ على المساحة
          };
        } else {
          // مفيش لوجو نهائي — اعرض fallback icon
          el.style.display = 'none';
        }
      }
    });
    setText('[data-bind="brand.name_ar"]', BRAND_NAME);
    setText('[data-bind="brand.name_en"]', (SITE.brand && SITE.brand.name_en) || BRAND_NAME);
    setText('[data-bind="brand.tagline"]', (SITE.brand && SITE.brand.tagline) || '');
    {
      const em = (SITE.brand && SITE.brand.email) || '';
      setText('[data-bind="brand.email"]', em);
      qsa('[data-brand-email-row]').forEach(el => { el.hidden = !em; });
    }
    setText('[data-bind="brand.location"]', (SITE.brand && SITE.brand.location) || '');
    setText('[data-bind="brand.whatsapp_display"]', (SITE.brand && SITE.brand.whatsapp_display) || formatPhoneDisplay(BRAND_WA));

    // 🦸 الهيرو الجديد — كل النصوص والصورة من js/site-config.js (ومكتوبة كمان في index.html)
    {
      const h = SITE.hero || {};
      setText('[data-bind="hero.word_1"]', h.word_1_display || h.word_1);
      setText('[data-bind="hero.word_2"]', h.word_2_display || h.word_2);
      setText('[data-bind="hero.tagline"]', h.tagline);
      setText('[data-bind="hero.cta_text"]', h.cta_text);
      qsa('[data-bind="hero.image"]').forEach(el => {
        if (h.image) window.SBT_setImgSrc(el, h.image);
        if (h.image_alt) el.alt = h.image_alt;
      });
      const srName = qs('[data-bind="hero.name_sr"]');
      if (srName && SITE.brand && SITE.brand.client_name) srName.textContent = SITE.brand.client_name + ' — ' + (h.tagline || '');
      const tn = SITE.hero_cards && SITE.hero_cards.trust_number;
      if (tn) setText('[data-bind="hero_cards.trust_number"]', tn);
    }

    // دايماً اعرض trust band (مع fallback للافتراضي)
    {
      const trustEl = qs('[data-bind="trust.grid"]');
      const def = (window.NanoStore && window.NanoStore.getDefaultSettings) ? window.NanoStore.getDefaultSettings() : null;
      const trustData = (Array.isArray(SETTINGS.trust) && SETTINGS.trust.length) ? SETTINGS.trust : ((def && Array.isArray(def.trust)) ? def.trust : []);
      if (trustEl && trustData.length) {
        trustEl.innerHTML = trustData.map(t => `
          <div class="trust-item">
            <div class="trust-icon"><i class="fas ${escapeHtml(t.icon || 'fa-star')}"></i></div>
            <div class="trust-text">
              <strong>${escapeHtml(t.title || '')}</strong>
              <span>${escapeHtml(t.sub || '')}</span>
            </div>
          </div>`).join('');
      }
    }

    const colEl = qs('[data-bind="collections.grid"]');
    if (colEl && Array.isArray(SETTINGS.collections)) {
      colEl.innerHTML = SETTINGS.collections.map((c, i) => `
        <div class="collection-card ${i % 2 === 1 ? 'alt' : ''}">
          ${c.image ? `<div class="col-bg" style="background-image:url('${escapeHtml(c.image)}')"></div>` : ''}
          <span class="eyebrow">${escapeHtml(c.eyebrow || '')}</span>
          <h3>${escapeHtml(c.title || '')}</h3>
          <p>${escapeHtml(c.text || '')}</p>
          <a href="#shopSection" class="btn">
            <i class="fas ${escapeHtml(c.cta_icon || 'fa-arrow-left')}"></i> ${escapeHtml(c.cta_text || 'تسوق الآن')}
          </a>
        </div>`).join('');
    }

    // ⚠️ دايماً اعرض قسم "ليه ...؟" حتى لو SETTINGS.why مش موجود
    {
      const w = (SETTINGS && SETTINGS.why) || {};
      const def = (window.NanoStore && window.NanoStore.getDefaultSettings) ? window.NanoStore.getDefaultSettings() : null;
      const defWhy = (def && def.why) || {};
      setText('[data-bind="why.eyebrow"]', w.eyebrow || defWhy.eyebrow || 'Why Choose Us');
      const wt = qs('[data-bind="why.title"]');
      if (wt) wt.innerHTML = `${escapeHtml(w.title_part1 || defWhy.title_part1 || 'ليه')} <span class="grad">${escapeHtml(w.title_part2 || defWhy.title_part2 || (BRAND_NAME + '؟'))}</span>`;
      setText('[data-bind="why.subtitle"]', w.subtitle || defWhy.subtitle || '');
      const wg = qs('[data-bind="why.grid"]');
      let cards = Array.isArray(w.cards) && w.cards.length ? w.cards : (Array.isArray(defWhy.cards) ? defWhy.cards : []);
      if (wg && cards.length) {
        wg.innerHTML = cards.map(c => `
          <div class="why-card reveal">
            <div class="why-icon"><i class="fas ${escapeHtml(c.icon || 'fa-heart')}"></i></div>
            <h3>${escapeHtml(c.title || '')}</h3>
            <p>${escapeHtml(c.text || '')}</p>
          </div>`).join('');
      }
    }

    if (SETTINGS.footer) {
      setText('[data-bind="footer.tagline"]', SETTINGS.footer.tagline);
      const s = SETTINGS.footer.socials || {};
      setLink('[data-bind="footer.social.instagram"]', s.instagram);
      setLink('[data-bind="footer.social.facebook"]', s.facebook);
      setLink('[data-bind="footer.social.tiktok"]', s.tiktok);
      ['instagram', 'facebook', 'tiktok'].forEach(k => {
        qsa('[data-bind="footer.social.' + k + '"]').forEach(a => {
          const v = s[k];
          a.hidden = !(v && v !== '#');
        });
      });
    }

    renderCustomerServiceContent();

    qsa('[data-wa]').forEach(el => {
      el.href = whatsappLink('أهلاً، عايز أستفسر عن جهاز من ' + BRAND_NAME);
    });

    const ann = $('topAnnounce');
    if (ann && SETTINGS.announcement) {
      const a = SETTINGS.announcement;
      ann.style.display = a.enabled === false ? 'none' : '';
      ann.innerHTML = `<i class="fas ${escapeHtml(a.icon || 'fa-truck-fast')}"></i> ${escapeHtml(a.text || '')}`;
    }
    const tk = $('topTicker');
    if (tk && SETTINGS.ticker) {
      tk.style.display = SETTINGS.ticker.enabled === false ? 'none' : '';
      const trk = tk.querySelector('.ticker-track');
      if (trk && Array.isArray(SETTINGS.ticker.items)) {
        const html = SETTINGS.ticker.items.map(it =>
          `<span class="ticker-item"><i class="fas ${escapeHtml(it.icon || 'fa-star')}"></i> ${escapeHtml(it.text || '')}</span>`
        ).join('');
        trk.innerHTML = html + html;
      }
    }
  }

  function setText(sel, val) { qsa(sel).forEach(el => { if (val != null) el.textContent = String(val); }); }

  const DEFAULT_CUSTOMER_SERVICE = {
    enabled: true,
    title: 'خدمة العميل',
    intro: 'كل المعلومات اللي محتاج تعرفها عن الطلب والتوصيل والاسترجاع.',
    return_policy: {
      title: 'سياسة الاسترجاع',
      body: 'يمكنك طلب الاسترجاع خلال 7 أيام من تاريخ استلام الطلب.\nيشترط أن يكون المنتج بحالته الأصلية وغير مستخدم، مع الاحتفاظ بالتغليف والفاتورة.\nلإرسال طلب استرجاع، استخدم نموذج طلب الاسترجاع من صفحة تتبع الطلب.'
    },
    shipping_policy: {
      title: 'الشحن والتوصيل',
      body: 'نوصل إلى جميع محافظات مصر. تظهر تكلفة الشحن الخاصة بمحافظتك أثناء إتمام الطلب.\nيصل الطلب عادة خلال 2 إلى 5 أيام عمل، وقد تختلف المدة حسب المحافظة وشركة الشحن.\nسيتواصل معك فريقنا قبل التسليم لتأكيد العنوان وموعد الوصول.'
    },
    faq: [
      { question: 'كم يستغرق وصول الطلب؟', answer: 'عادة يصل الطلب خلال 2 إلى 5 أيام عمل من تأكيده.' },
      { question: 'هل يمكن الدفع عند الاستلام؟', answer: 'نعم، الدفع عند الاستلام متاح للطلبات داخل المحافظات التي يغطيها المتجر.' },
      { question: 'كيف أطلب الاسترجاع؟', answer: 'من صفحة تتبع الطلب، أدخل رقم الطلب وكلمة سر التتبع ثم أرسل طلب الاسترجاع.' },
      { question: 'هل المنتجات أصلية ومضمونة؟', answer: 'نعم، نراجع كل منتج قبل الشحن ونحرص على وصوله بالحالة الموضحة في المتجر.' }
    ]
  };
  function getCustomerServiceContent() {
    const current = (SETTINGS && SETTINGS.customer_service) || {};
    const defaults = (window.NanoStore && NanoStore.getDefaultSettings && NanoStore.getDefaultSettings().customer_service) || DEFAULT_CUSTOMER_SERVICE;
    return Object.assign({}, DEFAULT_CUSTOMER_SERVICE, defaults, current, {
      return_policy: Object.assign({}, DEFAULT_CUSTOMER_SERVICE.return_policy, defaults.return_policy || {}, current.return_policy || {}),
      shipping_policy: Object.assign({}, DEFAULT_CUSTOMER_SERVICE.shipping_policy, defaults.shipping_policy || {}, current.shipping_policy || {}),
      faq: Array.isArray(current.faq) ? current.faq : (Array.isArray(defaults.faq) ? defaults.faq : DEFAULT_CUSTOMER_SERVICE.faq)
    });
  }
  function renderCustomerServiceContent() {
    const c = getCustomerServiceContent();
    setText('#customerServiceTitleText', c.title || DEFAULT_CUSTOMER_SERVICE.title);
    setText('#customerServiceIntroText', c.intro || DEFAULT_CUSTOMER_SERVICE.intro);
    setText('#customerServiceReturnTitle', (c.return_policy && c.return_policy.title) || DEFAULT_CUSTOMER_SERVICE.return_policy.title);
    setText('#customerServiceReturnBody', (c.return_policy && c.return_policy.body) || DEFAULT_CUSTOMER_SERVICE.return_policy.body);
    setText('#customerServiceShippingTitle', (c.shipping_policy && c.shipping_policy.title) || DEFAULT_CUSTOMER_SERVICE.shipping_policy.title);
    setText('#customerServiceShippingBody', (c.shipping_policy && c.shipping_policy.body) || DEFAULT_CUSTOMER_SERVICE.shipping_policy.body);

    qsa('[data-customer-service-link]').forEach(link => {
      link.style.display = c.enabled === false ? 'none' : '';
    });

    const faqList = $('customerServiceFaqList');
    if (faqList) {
      const faq = Array.isArray(c.faq) ? c.faq.filter(item => item && (item.question || item.answer)) : [];
      faqList.innerHTML = faq.length ? faq.map(item => `
        <details class="customer-service-faq-item">
          <summary>${escapeHtml(item.question || '')}</summary>
          <div class="customer-service-faq-answer">${escapeHtml(item.answer || '')}</div>
        </details>`).join('') : '<p class="customer-service-body">لا توجد أسئلة مضافة حالياً.</p>';
    }

    const preview = $('returnStorePolicyPreview');
    if (preview) {
      const lines = String((c.return_policy && c.return_policy.body) || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      preview.innerHTML = `<strong style="color:var(--bambi-deep);"><i class="fas fa-circle-info"></i> ${escapeHtml((c.return_policy && c.return_policy.title) || 'شروط الاسترجاع')}</strong><ul style="padding-right:20px;margin-top:6px;">${lines.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;
    }
  }
  window.switchCustomerServiceTab = function(tab) {
    const allowed = ['returns', 'shipping', 'faq'];
    const activeTab = allowed.includes(tab) ? tab : 'returns';
    qsa('[data-customer-tab]').forEach(btn => {
      const isActive = btn.dataset.customerTab === activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    const panels = {
      returns: $('customerServiceReturnsPanel'),
      shipping: $('customerServiceShippingPanel'),
      faq: $('customerServiceFaqPanel')
    };
    Object.keys(panels).forEach(key => {
      const panel = panels[key];
      if (!panel) return;
      const isActive = key === activeTab;
      panel.classList.toggle('active', isActive);
      panel.hidden = !isActive;
    });
  };
  window.openCustomerServiceModal = function(tab = 'returns') {
    const c = getCustomerServiceContent();
    if (c.enabled === false) return;
    renderCustomerServiceContent();
    switchCustomerServiceTab(tab);
    const modal = $('customerServiceModal');
    if (!modal) return;
    modal.classList.add('active');
    syncScrollLock();
  };
  window.closeCustomerServiceModal = function() {
    const modal = $('customerServiceModal');
    if (modal) modal.classList.remove('active');
    syncScrollLock();
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('customerServiceModal')?.classList.contains('active')) closeCustomerServiceModal();
  });
  function setHTML(sel, val) { qsa(sel).forEach(el => { if (val != null) el.innerHTML = val; }); }
  function setLink(sel, val) { qsa(sel).forEach(el => { if (val) el.href = val; }); }
  function refreshMotionAfterRender() {
    if (window.NanoMotion && typeof window.NanoMotion.refresh === 'function') {
      window.requestAnimationFrame(() => window.NanoMotion.refresh());
    }
  }
  function formatPhoneDisplay(num) {
    const s = String(num || '').replace(/[^\d+]/g, '');
    if (!s) return '';
    return s.startsWith('+') ? s : '+' + s;
  }

  // ---------- Categories (مع دعم الصور والأيقونات) ----------
  function renderCategoriesGrid() {
    const el = $('categoriesGrid');
    if (!el) return;
    const sec = $('categoriesSection');
    if (sec) sec.style.display = CATEGORIES.length ? '' : 'none';
    const counts = {};
    PRODUCTS.forEach(p => { const k = p.category_id || ''; counts[k] = (counts[k] || 0) + 1; });
    el.innerHTML = CATEGORIES.map(c => {
      const id = c._docId || c.id;
      const hasImage = !!c.image;
      return `
        <div class="cat-card ${hasImage ? 'has-image' : ''} ${activeCategory === id ? 'active' : ''}" onclick="filterByCategory('${escapeHtml(id)}')">
          ${hasImage
            ? `<img src="${escapeHtml(c.image)}" class="cat-image-thumb" alt="${escapeHtml('قسم ' + (c.name||''))}" loading="lazy" decoding="async">`
            : `<div class="cat-icon"><i class="fas ${escapeHtml(c.icon || 'fa-tag')}"></i></div>`}
          <div class="cat-name">${escapeHtml(c.name || '')}</div>
          <div class="cat-count">${counts[id] || 0} منتج</div>
        </div>`;
    }).join('');
  }

  function renderCatChips() {
    const el = $('catChips');
    if (!el) return;
    const all = [{ id: '', name: 'الكل', icon: 'fa-grid-2' }, ...CATEGORIES];
    el.innerHTML = all.map(c => {
      const id = c._docId || c.id || '';
      return `<button class="cat-chip ${activeCategory === id ? 'active' : ''}" onclick="filterByCategory('${escapeHtml(id)}')">
        <i class="fas ${escapeHtml(c.icon || 'fa-grid-2')}"></i> ${escapeHtml(c.name || 'الكل')}
      </button>`;
    }).join('');
  }

  window.filterByCategory = function(id) {
    activeCategory = id || '';
    renderCategoriesGrid();
    renderCatChips();
    renderProducts();
    const target = document.getElementById('shopSection');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ---------- Products ----------
  function renderProducts() {
    const grid = $('productsGrid');
    const loading = $('productsLoading');
    const empty = $('productsEmpty');
    const count = $('resultCount');
    if (!grid) return;

    if (loading) loading.classList.add('hidden');
    // the static, crawlable catalog (scripts/build-seo.mjs) is replaced by the live grid
    const seoCatalog = $('seoCatalog');
    if (seoCatalog) seoCatalog.remove();

    let list = PRODUCTS.slice();
    if (activeCategory) list = list.filter(p => p.category_id === activeCategory);
    if (activeSearch) {
      const q = activeSearch.toLowerCase();
      list = list.filter(p => (p.name || '').toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q));
    }
    if (activePriceRange) {
      const isOpenEnded = activePriceRange.endsWith('+');
      const [min, max] = activePriceRange.replace('+', '').split('-').map(Number);
      list = list.filter(p => {
        const ep = effectivePrice(p);
        return isOpenEnded ? ep > min : ep >= min && ep < max;
      });
    }
    list.sort((a, b) => {
      switch (activeSort) {
        case 'price-low':  return effectivePrice(a) - effectivePrice(b);
        case 'price-high': return effectivePrice(b) - effectivePrice(a);
        case 'discount':   return (Number(b.discount_percent)||0) - (Number(a.discount_percent)||0);
        case 'rating':     return (Number(b.rating)||0) - (Number(a.rating)||0);
        case 'name':       return (a.name||'').localeCompare(b.name||'', 'ar');
        case 'newest':
        default:
          if (a.is_new !== b.is_new) return b.is_new ? 1 : -1;
          return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      }
    });

    if (!list.length) {
      grid.classList.add('hidden');
      if (empty) {
        const storeEmpty = !PRODUCTS.length;
        const ep = empty.querySelector('p'), es = empty.querySelector('span'), ei = empty.querySelector('i');
        if (ep) ep.textContent = storeEmpty ? 'المنتجات هتنزل قريب' : 'مفيش منتجات تطابق البحث';
        if (es) es.textContent = storeEmpty ? 'لو بتدور على جهاز معين كلمنا على واتساب وهنساعدك' : 'جرّب تغيّر الفلاتر أو تبحث بكلمة تانية';
        if (ei) ei.className = storeEmpty ? 'fas fa-box-open' : 'fas fa-magnifying-glass';
        empty.classList.remove('hidden');
      }
      if (count) count.classList.add('hidden');
      return;
    }
    if (empty) empty.classList.add('hidden');
    grid.classList.remove('hidden');
    if (count) {
      count.classList.remove('hidden');
      count.textContent = `عرض ${list.length} منتج من إجمالي ${PRODUCTS.length}`;
    }

    grid.innerHTML = list.map(p => {
      const id = p._docId || p.id;
      const price = Number(p.price) || 0;
      const eff = effectivePrice(p);
      const hasDisc = eff < price;
      const mto = isMto(p);
      const stock = effectiveStock(p);
      const isFav = favorites.includes(id);
      const cat = CATEGORIES.find(c => (c._docId || c.id) === p.category_id);
      const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
      const mainImg = mainProductImage(p);
      const mainIdx = Math.min(Math.max(0, Number(p.main_variant_index) || 0), Math.max(0, (p.variants||[]).length - 1));
      const isSoldOut = !mto && stock === 0;
      const isLow = !mto && stock > 0 && stock <= 5;
      const badges = [];
      // ✅ تحقق من صلاحية شارة "جديد" (لو فيه is_new_expires_at عدّى الوقت، الشارة تختفي)
      const isNewActive = (() => {
        if (!p.is_new) return false;
        if (!p.is_new_expires_at) return true;
        const exp = new Date(p.is_new_expires_at).getTime();
        return !exp || exp > Date.now();
      })();
      if (p.discount_percent > 0) badges.push(`<span class="product-badge discount">-${p.discount_percent}%</span>`);
      if (isNewActive) badges.push(`<span class="product-badge new"><i class="fas fa-sparkles"></i> جديد</span>`);
      if (p.is_hot) badges.push(`<span class="product-badge hot"><i class="fas fa-fire"></i> رائج</span>`);
      if (p.is_best || p.is_bestseller || p.is_featured) badges.push(`<span class="product-badge best"><i class="fas fa-crown"></i> الأفضل</span>`);
      if (mto) badges.push(`<span class="product-badge made-to-order"><i class="fas fa-hand-sparkles"></i> بالحجز</span>`);
      if (isLow) badges.push(`<span class="product-badge low-stock"><i class="fas fa-bell"></i> آخر ${stock} قطع</span>`);
      if (isSoldOut) badges.push(`<span class="product-badge sold-out-badge"><i class="fas fa-circle-xmark"></i> نفدت الكمية</span>`);

      return `
        <article class="product-card ${isSoldOut ? 'sold-out' : ''}" data-prod-id="${escapeHtml(id)}" onclick="openProductDetail('${escapeHtml(id)}')">
          <div class="product-image-wrap">
            ${mainImg ? `<img id="prodImg-${escapeHtml(id)}" src="${escapeHtml(mainImg)}" alt="${escapeHtml((p.name||'') + (cat ? ' — ' + cat.name : ''))}" width="600" height="600" loading="lazy" decoding="async">` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--brand-light);font-size:3rem;"><i class="fas fa-image"></i></div>`}
            <div class="product-badges">${badges.join('')}</div>
            <div class="product-fav ${isFav ? 'active' : ''}" onclick="event.stopPropagation();toggleFavorite('${escapeHtml(id)}')"><i class="fas fa-heart"></i></div>
          </div>
          <div class="product-body">
            ${cat ? `<div class="product-cat">${escapeHtml(cat.name)}</div>` : ''}
            <h3 class="product-name">${escapeHtml(p.name || '')}</h3>
            ${p.rating ? `<div class="product-rating"><span class="stars">${'★'.repeat(Math.round(p.rating))}${'☆'.repeat(5-Math.round(p.rating))}</span> <span>${p.rating} (${p.reviews_count||0})</span></div>` : ''}
            ${hasVariants ? `
              <div class="color-row" style="margin: 4px 0 6px;" onclick="event.stopPropagation();">
                ${p.variants.slice(0, 6).map((v, i) => `<div class="color-swatch ${i === mainIdx ? 'selected' : ''}" style="background:${escapeHtml(v.color_hex||'#ccc')};width:20px;height:20px;" title="${escapeHtml(v.name)}" onclick="event.stopPropagation(); cardSelectColor('${escapeHtml(id)}', '${escapeHtml(v.name).replace(/'/g, '&#39;')}', this)"></div>`).join('')}
                ${p.variants.length > 6 ? `<span style="font-size:0.74rem;color:var(--text-3);font-weight:700;">+${p.variants.length - 6}</span>` : ''}
              </div>` : ''}
            <div class="product-price-row">
              <span class="product-price">${fmtMoney(eff)}</span>
              ${hasDisc ? `<span class="product-price-old">${fmtMoney(price)}</span>` : ''}
            </div>
          </div>
          <div class="product-actions">
            <button class="btn btn-secondary" onclick="event.stopPropagation();openProductDetail('${escapeHtml(id)}')"><i class="fas fa-eye"></i> عرض</button>
            <button class="btn btn-primary" onclick="event.stopPropagation();${hasVariants ? `openProductDetail('${escapeHtml(id)}')` : `addToCart('${escapeHtml(id)}')`}" ${isSoldOut ? 'disabled' : ''}>
              <i class="fas ${mto ? 'fa-hand-sparkles' : isSoldOut ? 'fa-circle-xmark' : (hasVariants ? 'fa-eye' : 'fa-cart-plus')}"></i>
              ${isSoldOut ? 'نفدت الكمية' : (mto ? 'احجز' : (hasVariants ? 'اختر' : 'أضف'))}
            </button>
          </div>
          <a class="product-direct-link" href="${escapeHtml(productUrl(id))}" onclick="event.stopPropagation();openProductDetail('${escapeHtml(id)}');return false;" aria-label="فتح رابط ${escapeHtml(p.name || 'المنتج')}">
            <i class="fas fa-link"></i> رابط المنتج
          </a>
        </article>`;
    }).join('');
    setTimeout(initAutoCarousel, 80);
  }

  // 🌸 Auto carousel for product cards
  const _autoIntervals = {};
  const _autoIndexes = {};
  function collectProductImages(p) {
    const imgs = [];
    if (Array.isArray(p.variants) && p.variants.length) {
      const idx = Math.min(Math.max(0, Number(p.main_variant_index) || 0), p.variants.length - 1);
      if (p.variants[idx] && p.variants[idx].image_url) imgs.push(p.variants[idx].image_url);
      p.variants.forEach((v, i) => {
        if (i !== idx && v && v.image_url && !imgs.includes(v.image_url)) imgs.push(v.image_url);
      });
    } else {
      if (p.image_url) imgs.push(p.image_url);
      if (Array.isArray(p.extra_images)) {
        p.extra_images.forEach(im => {
          const url = im && (im.url || im);
          if (url && !imgs.includes(url)) imgs.push(url);
        });
      }
    }
    return imgs;
  }
  function startAutoCarousel(productId) {
    if (_autoIntervals[productId]) return;
    const p = PRODUCTS.find(x => (x._docId || x.id) === productId);
    if (!p) return;
    const imgs = collectProductImages(p);
    if (imgs.length < 2) return;
    const el = document.getElementById('prodImg-' + productId);
    if (!el) return;
    imgs.forEach(src => { const im = new Image(); im.src = src; });
    _autoIndexes[productId] = 0;
    el.style.transition = 'opacity 0.55s ease';
    _autoIntervals[productId] = setInterval(() => {
      const card = document.querySelector(`[data-prod-id="${productId}"]`);
      if (!card || !document.body.contains(card)) {
        stopAutoCarousel(productId);
        return;
      }
      _autoIndexes[productId] = (_autoIndexes[productId] + 1) % imgs.length;
      const next = imgs[_autoIndexes[productId]];
      el.style.opacity = '0.55';
      setTimeout(() => { el.src = next; el.style.opacity = '1'; }, 280);
    }, 3000);
  }
  function stopAutoCarousel(productId) {
    if (_autoIntervals[productId]) {
      clearInterval(_autoIntervals[productId]);
      delete _autoIntervals[productId];
    }
  }
  let _carouselObs = null;
  function initAutoCarousel() {
    if (_carouselObs) { try { _carouselObs.disconnect(); } catch(e){} }
    Object.keys(_autoIntervals).forEach(id => stopAutoCarousel(id));
    if (!('IntersectionObserver' in window)) {
      qsa('.product-card[data-prod-id]').forEach(card => {
        const id = card.getAttribute('data-prod-id');
        if (id) startAutoCarousel(id);
      });
      return;
    }
    _carouselObs = new IntersectionObserver(entries => {
      entries.forEach(e => {
        const id = e.target.getAttribute('data-prod-id');
        if (!id) return;
        if (e.isIntersecting) startAutoCarousel(id);
        else stopAutoCarousel(id);
      });
    }, { threshold: 0.25 });
    qsa('.product-card[data-prod-id]').forEach(card => _carouselObs.observe(card));
  }

  window.cardSelectColor = function(productId, colorName, swatchEl) {
    const p = PRODUCTS.find(x => (x._docId || x.id) === productId);
    if (!p) return;
    const img = document.getElementById('prodImg-' + productId);
    const newSrc = variantImage(p, colorName);
    if (img && newSrc) {
      img.style.transition = 'opacity 0.25s ease';
      img.style.opacity = '0';
      setTimeout(() => { img.src = newSrc; img.style.opacity = '1'; }, 180);
    }
    if (swatchEl) {
      const row = swatchEl.parentElement;
      if (row) row.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      swatchEl.classList.add('selected');
    }
  };

  function bindToolbar() {
    const search = $('searchBox');
    const sort = $('sortBy');
    const range = $('priceRange');
    if (search) search.addEventListener('input', e => { activeSearch = e.target.value.trim(); renderProducts(); });
    if (sort) sort.addEventListener('change', e => { activeSort = e.target.value; renderProducts(); });
    if (range) range.addEventListener('change', e => { activePriceRange = e.target.value; renderProducts(); });
  }

  // ---------- Testimonials (Homepage — آراء البراند فقط، مفيش تقييمات منتجات) ----------
  let _homeTestiPageSize = 6;        // عدد الآراء اللي تظهر أولاً في الصفحة الرئيسية
  let _homeTestiShown   = _homeTestiPageSize;

  // ✅ Cache فهرس رتب العملاء حسب الاسم/المدينة (لعرضها في آراء العملاء)
  // نبنيه مرّة، ونعيد بناءه تلقائياً عند تغيّر الأوردرات
  let _reviewerTierCache = { byNameCity: null, byName: null, ts: 0 };

  function _normNameLocal(n) {
    return String(n || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[\u064B-\u065F\u0670]/g, '');
  }
  function _normCityLocal(c) {
    return String(c || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  async function _ensureReviewerTiers(force) {
    const now = Date.now();
    if (!force && _reviewerTierCache.byName && (now - _reviewerTierCache.ts) < 60000) return;
    try {
      if (!window.NanoStore || typeof NanoStore.buildCustomersIndex !== 'function') return;
      const customers = await NanoStore.buildCustomersIndex();
      const byName = new Map();
      const byNameCity = new Map();
      for (const c of (customers || [])) {
        if (!c || !c.tier) continue;
        // الاسم الأساسي
        const nm = _normNameLocal(c.name);
        if (nm) {
          // لو فيه عدة سجلات بنفس الاسم، نختار الأعلى رتبة
          const existing = byName.get(nm);
          if (!existing || _tierWeight(c.tier) > _tierWeight(existing.tier)) byName.set(nm, c);
        }
        // أسماء بديلة (aliases)
        for (const alt of (c.names || [])) {
          const a = _normNameLocal(alt);
          if (!a) continue;
          const existing = byName.get(a);
          if (!existing || _tierWeight(c.tier) > _tierWeight(existing.tier)) byName.set(a, c);
        }
        // الاسم + المدينة (دقة أعلى)
        const city = _normCityLocal(c.state || c.city);
        if (nm && city) {
          const k = nm + '|' + city;
          const existing = byNameCity.get(k);
          if (!existing || _tierWeight(c.tier) > _tierWeight(existing.tier)) byNameCity.set(k, c);
        }
      }
      _reviewerTierCache = { byName, byNameCity, ts: now };
    } catch (e) { /* تجاهل */ }
  }

  function _tierWeight(t) {
    if (!t) return 0;
    const m = { 'new': 1, 'verified': 2, 'gold': 3, 'platinum': 4 };
    return m[t.key] || 0;
  }

  function _getTierForReviewer(testi) {
    if (!testi) return null;
    if (!_reviewerTierCache.byName) return null;
    const nm = _normNameLocal(testi.name);
    if (!nm) return null;
    const city = _normCityLocal(testi.city);
    // مطابقة أدق أولاً (اسم + مدينة)
    if (city) {
      const k = nm + '|' + city;
            const c = _reviewerTierCache.byNameCity.get(k);
      if (c) return c.tier;
    }
    // وإلا بالاسم فقط
    const c2 = _reviewerTierCache.byName.get(nm);
    return c2 ? c2.tier : null;
  }

  function _tierBadgeHomeHtml(tier) {
    if (!tier) return '';
    const style = `display:inline-flex;align-items:center;gap:5px;background:${tier.bg};color:${tier.text};border-radius:99px;font-size:0.66rem;font-weight:800;padding:3px 9px;margin-right:6px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.12);vertical-align:middle;`;
    return `<span class="testi-rank-badge" style="${style}" title="${tier.en || ''}"><i class="fas ${tier.icon}"></i> ${tier.label}</span>`;
  }

  function renderTestimonials() {
    const el = $('testiGrid');
    if (!el) return;
    // ✅ لو الأدمن تدخّل (حفظ/حذف)، نحترم اختياره وما نرجعش للافتراضي
    let testiManaged = false;
    try { testiManaged = JSON.parse(localStorage.getItem('rody_testi_managed_v1') || 'false'); } catch (e) {}
    let list = (TESTIMONIALS && TESTIMONIALS.length) ? TESTIMONIALS.slice() : [];
    if (!list.length && !testiManaged && Array.isArray(window.DEFAULT_TESTIMONIALS) && window.DEFAULT_TESTIMONIALS.length) {
      list = window.DEFAULT_TESTIMONIALS.slice();
      TESTIMONIALS = list;
    }
    // ✅ فلترة الحالة: pending / published
    list = list.filter(t => {
      if (!t) return false;
      if (t.pending === true) return false;
      if (t.published === false) return false;
      return true;
    });
    // ✅ فلترة أساسية: الصفحة الرئيسية = آراء البراند/الخدمة فقط
    // آراء المنتجات بتظهر جوا صفحة المنتج فقط
    list = list.filter(t => {
      if (!t) return false;
      // لو فيه product_id → ده تقييم منتج — مايظهرش في الرئيسية
      if (t.product_id) return false;
      return true;
    });
    // ✅ إزالة التكرار
    const seenIds = new Set();
    const seenContent = new Set();
    list = list.filter(t => {
      if (!t) return false;
      const id = t._docId || t.id;
      if (id) {
        if (seenIds.has(id)) return false;
        seenIds.add(id);
        return true;
      }
      const fp = (t.name||'').trim().toLowerCase() + '|' + (t.text||'').trim();
      if (seenContent.has(fp)) return false;
      seenContent.add(fp);
      return true;
    });
    // ترتيب: الأحدث أولاً
    list.sort((a,b) => new Date(b.created_at||0) - new Date(a.created_at||0));

    const testiSection = $('testiSection');
    if (!list.length) {
      el.innerHTML = '';
      if (testiSection) testiSection.hidden = true;
      return;
    }
    if (testiSection) testiSection.hidden = false;

    // ✅ Pagination: عرض أول N فقط وزر "عرض المزيد"
    const total = list.length;
    const shown = Math.min(_homeTestiShown, total);
    const visibleList = list.slice(0, shown);

    const cardsHtml = visibleList.map(t => {
      const verifiedTag = t.verified_buyer
        ? `<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(16,185,129,0.12);color:#047857;border:1px solid rgba(16,185,129,0.3);border-radius:99px;font-size:0.66rem;font-weight:800;padding:2px 8px;margin-right:6px;"><i class="fas fa-circle-check"></i> عميل موثق</span>` : '';
      // ✅ شارة الرتبة الحقيقية للعميل (تظهر دايماً بأحدث رتبة من قاعدة البيانات)
      const tier = _getTierForReviewer(t);
      const tierBadge = _tierBadgeHomeHtml(tier);
      return `
      <div class="testi-card reveal">
        <div class="testi-stars">${'★'.repeat(t.rating || 5)}</div>
        <p class="testi-text">${escapeHtml(t.text || '')}</p>
        <div class="testi-meta">
          <div class="testi-avatar">${escapeHtml((t.name || '?').slice(0,1))}</div>
          <div>
            <div class="testi-name">${escapeHtml(t.name || '')} ${tierBadge}${verifiedTag}</div>
            <div class="testi-city">${escapeHtml(t.city || '')}</div>
          </div>
        </div>
      </div>`;
    }).join('');

    // زر "عرض المزيد" / "إخفاء"
    let toggleBtn = '';
    if (total > _homeTestiPageSize) {
      if (shown < total) {
        const remaining = total - shown;
        toggleBtn = `<div style="grid-column:1/-1;text-align:center;margin-top:18px;"><button class="btn btn-secondary btn-lg" onclick="showMoreHomeTesti()"><i class="fas fa-chevron-down"></i> عرض المزيد من الآراء (+${remaining})</button></div>`;
      } else {
        toggleBtn = `<div style="grid-column:1/-1;text-align:center;margin-top:18px;"><button class="btn btn-ghost" onclick="showLessHomeTesti()"><i class="fas fa-chevron-up"></i> إخفاء الآراء الإضافية</button></div>`;
      }
    }

    el.innerHTML = cardsHtml + toggleBtn;
  }

  // عرض المزيد / إخفاء (متاح عالمياً)
  window.showMoreHomeTesti = function() {
    _homeTestiShown += _homeTestiPageSize;
    renderTestimonials();
  };
  window.showLessHomeTesti = function() {
    _homeTestiShown = _homeTestiPageSize;
    renderTestimonials();
    const target = document.getElementById('testiSection');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ✅ دالة عرض آراء العملاء لمنتج معيّن (تظهر داخل صفحة المنتج) + Show More
  let _pdReviewsShownByProduct = {};   // عدد الآراء الظاهرة لكل منتج
  const _pdReviewsPageSize = 3;

  function renderProductReviewsList(productId) {
    const all = (NanoStore.getTestimonials() || []);
    // فلترة: للمنتج ده + منشورة فقط
    const list = all.filter(t => {
      if (!t) return false;
      if (t.product_id && t.product_id !== productId) return false;
      if (!t.product_id) return false; // ✅ آراء بدون منتج لا تظهر هنا
      if (t.pending === true) return false;
      if (t.published === false) return false;
      return true;
    });
    if (!list.length) {
      return `<div class="pd-no-reviews"><i class="far fa-comment-dots"></i> لسة مفيش آراء على المنتج ده — كن أول واحدة </div>`;
    }
    list.sort((a,b) => new Date(b.created_at||0) - new Date(a.created_at||0));

    const total = list.length;
    if (!(_pdReviewsShownByProduct[productId] >= _pdReviewsPageSize)) {
      _pdReviewsShownByProduct[productId] = _pdReviewsPageSize;
    }
    const shown = Math.min(_pdReviewsShownByProduct[productId] || _pdReviewsPageSize, total);
    const visible = list.slice(0, shown);

    const cardsHtml = visible.map(t => `
      <div class="pd-review-item">
        <div class="pd-review-head">
          <div class="pd-review-avatar">${escapeHtml((t.name||'?').slice(0,1).toUpperCase())}</div>
          <div class="pd-review-meta">
            <strong>${escapeHtml(t.name||'عميل')}</strong>
            <span class="pd-review-city">${escapeHtml(t.city||'')}${t.verified_buyer ? ' · <i class="fas fa-circle-check" style="color:#059669;"></i> <em style="color:#059669;font-style:normal;font-weight:800;">عميل موثق</em>' : ''}</span>
          </div>
          <div class="pd-review-stars">${'★'.repeat(Number(t.rating)||5)}${'☆'.repeat(5-(Number(t.rating)||5))}</div>
        </div>
        <p class="pd-review-text">${escapeHtml(t.text||'')}</p>
        <div class="pd-review-date">${t.created_at ? new Date(t.created_at).toLocaleDateString('ar-EG', {year:'numeric', month:'short', day:'numeric'}) : ''}</div>
      </div>`).join('');

    let toggleBtn = '';
    if (total > _pdReviewsPageSize) {
      if (shown < total) {
        const remaining = total - shown;
        toggleBtn = `<div style="text-align:center;margin-top:14px;"><button class="btn btn-secondary btn-sm" onclick="showMoreProductReviews('${escapeHtml(productId)}')"><i class="fas fa-chevron-down"></i> عرض المزيد من الآراء (+${remaining})</button></div>`;
      } else {
        toggleBtn = `<div style="text-align:center;margin-top:14px;"><button class="btn btn-ghost btn-sm" onclick="showLessProductReviews('${escapeHtml(productId)}')"><i class="fas fa-chevron-up"></i> إخفاء</button></div>`;
      }
    }

    return `<div class="pd-reviews-grid">${cardsHtml}</div>${toggleBtn}`;
  }

  window.showMoreProductReviews = function(productId) {
    _pdReviewsShownByProduct[productId] = (_pdReviewsShownByProduct[productId] || _pdReviewsPageSize) + _pdReviewsPageSize;
    const target = document.getElementById('pdReviewsList');
    if (target) target.innerHTML = renderProductReviewsList(productId);
  };
  window.showLessProductReviews = function(productId) {
    _pdReviewsShownByProduct[productId] = _pdReviewsPageSize;
    const target = document.getElementById('pdReviewsList');
    if (target) target.innerHTML = renderProductReviewsList(productId);
  };

  // ---------- Product Detail Modal ----------
  let _qvProductId = null;
  let _qvSelectedColor = null;
  let _qvActiveImage = '';
  let _qvQty = 1;

  window.openProductDetail = function(productId, updateUrl = true) {
    const p = PRODUCTS.find(x => (x._docId || x.id) === productId);
    if (!p) return;
    if (updateUrl) {
      const nextUrl = productUrl(productId);
      if (window.location.href !== nextUrl) window.history.pushState({ productId }, '', nextUrl);
    }
    _qvProductId = productId;
    _qvQty = 1;
    _qvActiveImage = '';
    _qvSelectedColor = mainVariantName(p);
    updateProductSeo(p);
    renderProductDetail();
    $('productModal').classList.add('active');
    syncScrollLock();
  };
  window.closeProductDetail = function() {
    $('productModal').classList.remove('active');
    resetSeoMetadata();
    syncScrollLock();
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (hashParams.has('product')) {
      const url = new URL(window.location.href);
      url.hash = '';
      window.history.replaceState({}, '', url.href);
    }
  };

  function renderProductDetail() {
    const p = PRODUCTS.find(x => (x._docId || x.id) === _qvProductId);
    if (!p) return;
    const body = $('productModalBody');
    if (!body) return;
    const eff = effectivePrice(p);
    const price = Number(p.price) || 0;
    const cat = CATEGORIES.find(c => (c._docId || c.id) === p.category_id);
    const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
    const mto = isMto(p);
    const stock = effectiveStock(p, _qvSelectedColor);
    const baseImg = variantImage(p, _qvSelectedColor);
    const currentImg = _qvActiveImage || baseImg;

    const extraImgs = (!hasVariants && Array.isArray(p.extra_images)) ?
      p.extra_images.map(im => im && (im.url || im)).filter(Boolean) : [];
    const allImages = !hasVariants && extraImgs.length > 0
      ? [baseImg, ...extraImgs].filter(Boolean)
      : [baseImg].filter(Boolean);

    let stockBlock = '';
    if (mto) {
      stockBlock = `<div class="mto-banner">
        <i class="fas fa-hand-sparkles"></i>
        <div>
          <div>منتج <strong>بالحجز</strong> — يتعمل مخصوص ليك </div>
          <div style="font-size:0.78rem;color:var(--text-2);font-weight:600;">يحتاج وقت تنفيذ بعد الطلب</div>
        </div>
      </div>`;
    } else if (stock === 0) {
      stockBlock = `<div style="background:rgba(248,113,113,0.10);color:#b91c1c;border:1px solid rgba(248,113,113,0.3);padding:10px 14px;border-radius:10px;font-weight:800;margin-bottom:16px;font-size:0.9rem;">
        <i class="fas fa-circle-xmark"></i> نفدت الكمية ${_qvSelectedColor ? `لـ "${escapeHtml(_qvSelectedColor)}"` : ''}
      </div>`;
    } else {
      stockBlock = `<div style="background:rgba(52,211,153,0.10);color:#059669;border:1px solid rgba(52,211,153,0.3);padding:10px 14px;border-radius:10px;font-weight:800;margin-bottom:16px;font-size:0.9rem;">
        <i class="fas fa-circle-check"></i> متوفر — ${stock <= 5 ? `<strong>آخر ${stock} قطع!</strong>` : 'في المخزون'}
      </div>`;
    }

    const variantsHtml = hasVariants ? `
      <div class="color-row qv-color-row">
        <span class="color-row-label">اللون:</span>
        ${p.variants.map(v => {
          const vs = v.stock != null ? Number(v.stock) : null;
          const out = !mto && vs != null && vs === 0;
          const sel = v.name === _qvSelectedColor;
          return `<div class="color-swatch ${sel ? 'selected' : ''} ${out ? 'out-of-stock' : ''}"
            style="background:${escapeHtml(v.color_hex || '#cccccc')};"
            title="${escapeHtml(v.name)}${out ? ' (نفدت)' : ''}"
            onclick="qvSelectColor('${escapeHtml(v.name).replace(/'/g, '&#39;')}')"></div>`;
        }).join('')}
        ${_qvSelectedColor ? `<span class="color-name-display">${escapeHtml(_qvSelectedColor)}</span>` : ''}
      </div>` : '';

    const galleryThumbsHtml = allImages.length > 1 ? `
      <div class="product-gallery-thumbs">
        ${allImages.map((u, i) => `
          <div class="product-gallery-thumb ${currentImg === u ? 'active' : ''}" onclick="qvSelectImage('${escapeHtml(u)}')">
            <img src="${escapeHtml(u)}" alt="${escapeHtml((p.name || 'صورة الجهاز') + ' — صورة ' + (i + 1))}" loading="lazy" decoding="async">
          </div>
        `).join('')}
      </div>` : '';

    const canBuy = mto || stock > 0;
    const directLink = productUrl(_qvProductId);
    // الضمان: مدة الجهاز نفسه، وإلا المدة العامة من «صفحة الضمان والصيانة» (لو الأدمن كاتبها)
    const savedWarranty = SETTINGS.warranty;
    const warrantyText = String(p.warranty || '').trim() || (savedWarranty && typeof savedWarranty.duration === 'string'
      ? savedWarranty.duration.trim()
      : String((SITE.warranty && SITE.warranty.duration) || '').trim());

    body.innerHTML = `
      <div class="pd-grid">
        <div>
          <div class="pd-img-main">
            ${currentImg ? `<img id="pdMainImg" src="${escapeHtml(currentImg)}" alt="${escapeHtml(p.name || '')}">` : `<div style="width:100%;aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;color:var(--brand-light);font-size:4rem;background:rgba(var(--accent-rgb, 15,155,168), 0.06);"><i class="fas fa-image"></i></div>`}
          </div>
          ${galleryThumbsHtml}
        </div>
        <div>
          ${cat ? `<div class="product-cat" style="margin-bottom:6px;">${escapeHtml(cat.name)}</div>` : ''}
          <h2 class="pd-title">${escapeHtml(p.name || '')}</h2>
          ${p.rating ? `<div class="product-rating" style="margin-bottom:12px;"><span class="stars">${'★'.repeat(Math.round(p.rating))}${'☆'.repeat(5-Math.round(p.rating))}</span> <span>${p.rating} (${p.reviews_count||0} تقييم)</span></div>` : ''}
          <div class="pd-price-row">
            <span class="pd-price">${fmtMoney(eff)}</span>
            ${eff < price ? `<span class="pd-price-old">${fmtMoney(price)}</span>` : ''}
          </div>
          <p class="pd-desc">${escapeHtml(p.description || '')}</p>

          ${variantsHtml}
          ${stockBlock}

          <div class="pd-meta-row">
            ${p.sku ? `<div class="pd-meta-item"><strong>الكود</strong><span>${escapeHtml(p.sku)}</span></div>` : ''}
            ${!mto ? `<div class="pd-meta-item"><strong>المخزون</strong><span style="color:${stock>0?'var(--success)':'var(--error)'}">${stock>0 ? stock + ' متاح' : 'نفدت الكمية'}</span></div>` : `<div class="pd-meta-item"><strong>النوع</strong><span>بالحجز / صناعة خاصة</span></div>`}
            ${p.weight ? `<div class="pd-meta-item"><strong>الوزن</strong><span>${escapeHtml(p.weight)}</span></div>` : ''}
            ${p.pieces ? `<div class="pd-meta-item"><strong>عدد القطع</strong><span>${escapeHtml(p.pieces)}</span></div>` : ''}
            ${warrantyText ? `<div class="pd-meta-item pd-meta-warranty"><strong>الضمان</strong><span>${escapeHtml(warrantyText)}</span><a class="pd-meta-link" href="warranty.html">الضمان بيغطي إيه وإزاي تطلب صيانة</a></div>` : ''}
          </div>

          <div class="qty-row">
            <button class="qty-btn" onclick="qvChangeQty(-1)">−</button>
            <span class="qty-display">${_qvQty}</span>
            <button class="qty-btn" onclick="qvChangeQty(1)">+</button>
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-lg" style="flex:1;" onclick="qvAddToCart()" ${!canBuy ? 'disabled' : ''}>
              <i class="fas ${mto ? 'fa-hand-sparkles' : 'fa-cart-plus'}"></i> ${mto ? 'احجز دلوقتي' : 'أضف للسلة'}
            </button>
            <button class="btn btn-secondary" onclick="qvBuyNow()" ${!canBuy ? 'disabled' : ''}>
              <i class="fas fa-bolt"></i> اشتر الآن
            </button>
          </div>

          <div class="product-share-row" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0 4px;padding:10px 12px;background:rgba(var(--brand-rgb, 18,40,79), 0.05);border:1px solid rgba(var(--brand-rgb, 18,40,79), 0.12);border-radius:12px;">
            <a class="btn btn-secondary btn-sm" href="${escapeHtml(directLink)}" target="_blank" rel="noopener" style="text-decoration:none;"><i class="fas fa-arrow-up-right-from-square"></i> فتح رابط المنتج</a>
            <button class="btn btn-ghost btn-sm" onclick="copyProductLink('${escapeHtml(_qvProductId)}')"><i class="fas fa-copy"></i> نسخ الرابط</button>
          </div>

          <!--  قسم عرض آراء العملاء للمنتج فقط — الكتابة من صفحة تتبع الأوردر -->
          <div class="pd-reviews-section">
            <div class="pd-reviews-title"><i class="fas fa-star"></i> آراء العملاء على المنتج</div>
            <div id="pdReviewsList">${renderProductReviewsList(_qvProductId)}</div>
            <div class="pd-review-cta">
              <i class="fas fa-pen-to-square"></i>
              <div>
                <strong>اشتريت المنتج وحابة تقيّمه؟</strong>
                <span>تقدر تكتب رأيك من صفحة تتبع الأوردر — فقط بعد الشراء وتأكيد الطلب.</span>
              </div>
              <a href="track.html" class="btn btn-primary btn-sm"><i class="fas fa-truck"></i> تتبع طلبك</a>
            </div>
          </div>
        </div>
      </div>`;
  }

  window.qvSelectImage = function(url) {
    _qvActiveImage = url || '';
    const img = $('pdMainImg');
    if (img) {
      img.classList.add('qv-img-fading');
      setTimeout(() => {
        img.src = url;
        img.classList.remove('qv-img-fading');
        qsa('.product-gallery-thumb').forEach(th => {
          const tImg = th.querySelector('img');
          th.classList.toggle('active', tImg && tImg.src === url);
        });
      }, 180);
    } else {
      renderProductDetail();
    }
  };
  window.qvChangeQty = function(delta) {
    const p = PRODUCTS.find(x => (x._docId || x.id) === _qvProductId);
    if (!p) return;
    const newQ = Math.max(1, _qvQty + delta);
    if (!isMto(p)) {
      const stk = effectiveStock(p, _qvSelectedColor);
      if (newQ > stk && stk > 0) { toast(`الكمية المتاحة ${stk} فقط`, 'error'); return; }
    }
    _qvQty = newQ;
    renderProductDetail();
  };
  window.qvSelectColor = function(name) {
    _qvSelectedColor = name;
    _qvActiveImage = '';
    _qvQty = 1;
    renderProductDetail();
  };
  window.qvAddToCart = function() {
    addToCart(_qvProductId, _qvQty, _qvSelectedColor);
    closeProductDetail();
  };
  window.qvBuyNow = function() {
    qvAddToCart();
    setTimeout(() => goCheckout(), 250);
  };

  // ---------- Cart ----------
  function lineKey(productId, color) { return productId + '|' + (color || ''); }

  window.addToCart = function(productId, qty=1, color=null) {
    const p = PRODUCTS.find(x => (x._docId || x.id) === productId);
    if (!p) return;
    if (Array.isArray(p.variants) && p.variants.length && !color) {
      toast('اختر اللون الأول', 'info');
      openProductDetail(productId);
      return;
    }
    const stock = effectiveStock(p, color);
    if (!isMto(p) && stock <= 0) { toast('نفدت الكمية', 'error'); return; }
    const key = lineKey(productId, color);
    const existing = cart.find(c => c.key === key);
    const newQty = (existing ? existing.qty : 0) + qty;
    if (!isMto(p) && newQty > stock) { toast(`الكمية المتاحة ${stock} فقط`, 'error'); return; }
    if (existing) { existing.qty = newQty; }
    else {
      cart.push({
        key,
        productId,
        color: color || '',
        qty,
        image: variantImage(p, color),
        made_to_order: !!p.made_to_order
      });
    }
    saveCart();
    updateCartBadges();
    toast('تم إضافة المنتج للسلة 💕');
  };

  window.removeFromCart = function(key) {
    cart = cart.filter(c => c.key !== key);
    saveCart();
    updateCartBadges();
    renderCartDrawer();
  };

  window.changeCartQty = function(key, delta) {
    const it = cart.find(c => c.key === key);
    if (!it) return;
    const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
    const newQty = Math.max(1, it.qty + delta);
    if (p && !isMto(p)) {
      const stk = effectiveStock(p, it.color);
      if (newQty > stk && stk > 0) { toast(`الكمية المتاحة ${stk} فقط`, 'error'); return; }
    }
    it.qty = newQty;
    saveCart();
    updateCartBadges();
    renderCartDrawer();
  };

  function getShippingForRegion(region) {
    if (!region) return null;
    const rates = SHIPPING_RATES || {};
    if (Object.prototype.hasOwnProperty.call(rates, region)) {
      const v = Number(rates[region]);
      if (!isNaN(v) && v >= 0) return v;
    }
    return null;
  }
  // 🚚 سعر الشحن الحالي — بيرجع null لو المحافظة لسه مختارتش
  function currentShippingCost() {
    if (!SELECTED_REGION) return null;
    const perRegion = getShippingForRegion(SELECTED_REGION);
    if (perRegion != null) return perRegion;
    // fallback: المحافظة متسجل لهاش سعر → نستخدم القيمة الافتراضية
    return SHIPPING_COST;
  }
  function cartTotals() {
    let sub = 0;
    cart.forEach(it => {
      const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
      if (!p) return;
      sub += effectivePrice(p) * it.qty;
    });
    const baseShip = currentShippingCost();
    const regionSelected = !!SELECTED_REGION;
    const freeShipEligible = (FREE_SHIPPING_OVER > 0) && (sub > 0) && (sub >= FREE_SHIPPING_OVER);
    let ship;
    let shipKnown;
    if (sub === 0) {
      ship = 0;
      shipKnown = true;
    } else if (freeShipEligible) {
      ship = 0;
      shipKnown = true;
    } else if (!regionSelected) {
      ship = 0;
      shipKnown = false;
    } else {
      ship = (baseShip == null ? 0 : baseShip);
      shipKnown = true;
    }
    let promo = 0;
    if (appliedCoupon) {
      if (appliedCoupon.minTotal && sub < appliedCoupon.minTotal) promo = 0;
      else if (appliedCoupon.type === 'percent') promo = Math.round(sub * (appliedCoupon.value / 100));
      else promo = Math.min(appliedCoupon.value, sub);
    }
    const total = Math.max(0, sub - promo) + ship;
    return { sub, ship, promo, total, shipKnown, regionSelected, freeShipEligible };
  }

  function updateCartBadges() {
    const count = cart.reduce((s,i) => s + i.qty, 0);
    const set = (id, val) => {
      const el = $(id); if (!el) return;
      el.textContent = val;
      el.style.display = val > 0 ? 'flex' : 'none';
    };
    set('cartFabBadge', count);
    set('dockCartBadge', count);
    const favCount = favorites.length;
    set('dockFavBadge', favCount);
    set('menuCartBadge', count);
    set('menuFavBadge', favCount);
    set('navToggleBadge', count);
  }

  function renderCartDrawer() {
    const body = $('cartBody');
    const footer = $('cartFooter');
    if (!body) return;
    if (!cart.length) {
      body.innerHTML = `<div class="cart-empty"><i class="fas fa-cart-shopping"></i><p>سلتك فاضية</p><span style="color:var(--text-3);font-size:0.86rem;">ابدأ تسوق وضيف منتجاتك المفضلة</span></div>`;
      if (footer) footer.style.display = 'none';
      return;
    }
    body.innerHTML = cart.map(it => {
      const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
      if (!p) return '';
      const eff = effectivePrice(p);
      const img = it.image || mainProductImage(p);
      return `
        <div class="cart-item">
          <div class="cart-item-img">${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(p.name||'')}" width="70" height="70" loading="lazy" decoding="async">` : '<i class="fas fa-image"></i>'}</div>
          <div>
            <div class="cart-item-name">${escapeHtml(p.name||'')}${it.color ? ' · '+escapeHtml(it.color) : ''}${it.made_to_order ? ' <span style="background:rgba(var(--accent-rgb, 15,155,168), 0.18);color:var(--brand-dark);padding:1px 6px;border-radius:6px;font-size:0.7rem;font-weight:800;">بالحجز</span>' : ''}</div>
            <div class="cart-item-price">${fmtMoney(eff)} × ${it.qty} = ${fmtMoney(eff*it.qty)}</div>
            <div style="display:flex;align-items:center;gap:6px;margin-top:6px;">
              <button class="qty-btn" style="width:28px;height:28px;font-size:0.86rem;" onclick="changeCartQty('${escapeHtml(it.key)}',-1)">−</button>
              <span style="font-weight:900;min-width:24px;text-align:center;">${it.qty}</span>
              <button class="qty-btn" style="width:28px;height:28px;font-size:0.86rem;" onclick="changeCartQty('${escapeHtml(it.key)}',1)">+</button>
            </div>
          </div>
          <div class="cart-item-actions">
            <button class="cart-item-remove" onclick="removeFromCart('${escapeHtml(it.key)}')"><i class="fas fa-trash"></i></button>
          </div>
        </div>`;
    }).join('');
    const t = cartTotals();
    const totalsBox = $('cartTotalsBox');
    if (totalsBox) {
      // 🚚 عرض سعر الشحن في الـ cart drawer
      let cartShipLabel;
      if (!t.shipKnown) {
        cartShipLabel = '<span style="color:var(--text-3);font-size:0.85rem;font-weight:700;">يُحسب بعد اختيار المحافظة</span>';
      } else if (t.freeShipEligible) {
        cartShipLabel = '<span style="color:var(--success);font-weight:800;">مجاني</span>';
      } else {
        cartShipLabel = fmtMoney(t.ship);
      }
      const grandLabel = t.shipKnown
        ? fmtMoney(t.total)
        : (fmtMoney(t.total) + ' <span style="color:var(--text-3);font-size:0.72rem;font-weight:700;">+ الشحن</span>');
      totalsBox.innerHTML = `
        <div class="cart-totals">
          <div class="cart-totals-row"><span>المنتجات</span><span>${fmtMoney(t.sub)}</span></div>
          ${t.promo > 0 ? `<div class="cart-totals-row" style="color:#059669;"><span><i class="fas fa-ticket"></i> كوبون ${escapeHtml(appliedCoupon.code)}</span><span>- ${fmtMoney(t.promo)}</span></div>` : ''}
          <div class="cart-totals-row"><span>الشحن</span><span>${cartShipLabel}</span></div>
          <div class="cart-totals-row cart-totals-grand"><span>الإجمالي</span><span>${grandLabel}</span></div>
        </div>`;
    }
    if (footer) footer.style.display = 'block';
  }

  window.openCart = function() {
    renderCartDrawer();
    $('cartOverlay').classList.add('open');
    $('cartDrawer').classList.add('open');
    syncScrollLock();
  };
  window.closeCart = function() {
    $('cartOverlay').classList.remove('open');
    $('cartDrawer').classList.remove('open');
    syncScrollLock();
  };

  // ---------- Favorites ----------
  window.toggleFavorite = function(id) {
    const i = favorites.indexOf(id);
    if (i >= 0) { favorites.splice(i, 1); toast('تم الإزالة من المفضلة'); }
    else { favorites.push(id); toast('تمت الإضافة للمفضلة '); }
    saveCart();
    updateCartBadges();
    renderProducts();
  };

  window.openFavModal = function() {
    const body = $('favBody');
    if (!body) return;
    if (!favorites.length) {
      body.innerHTML = `<div class="cart-empty"><i class="fas fa-heart"></i><p>مفيش منتجات في المفضلة</p></div>`;
    } else {
      const list = PRODUCTS.filter(p => favorites.includes(p._docId || p.id));
      body.innerHTML = `<div class="products-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:14px;">${
        list.map(p => {
          const id = p._docId || p.id;
          const eff = effectivePrice(p);
          const img = mainProductImage(p);
          return `<article class="product-card" onclick="closeModal('favModal');openProductDetail('${escapeHtml(id)}')">
            <div class="product-image-wrap" style="aspect-ratio:1/1;">
              ${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(p.name||'')}" loading="lazy" decoding="async">` : ''}
            </div>
            <div class="product-body">
              <h3 class="product-name" style="font-size:0.88rem;">${escapeHtml(p.name||'')}</h3>
              <div class="product-price">${fmtMoney(eff)}</div>
            </div>
          </article>`;
        }).join('')
      }</div>`;
    }
    $('favModal').classList.add('active');
    syncScrollLock();
  };

  window.closeModal = function(id) {
    const el = $(id); if (el) el.classList.remove('active');
    syncScrollLock();
  };

  // ====================================================================
  // 🔄 RETURN ORDER FROM STORE — برقم الأوردر + كلمة السر + شرط 7 أيام + صور
  // ====================================================================
  let _returnOrder = null;
  let _returnImages = []; // 🆕 صور المنتج اللي العميل بترفعها

  window.openReturnFromStore = function() {
    const m = $('returnStoreModal');
    if (!m) return;
    $('retStoreOrderNum').value = '';
    $('retStorePwd').value = '';
    $('retStoreReason').value = '';
    $('retStoreError').classList.add('hidden');
    $('retStoreStep1').classList.remove('hidden');
    $('retStoreStep2').classList.add('hidden');
    $('retStoreSuccess').classList.add('hidden');
    _returnOrder = null;
    _returnImages = [];
    renderReturnImagesGrid();
    m.classList.add('active');
    syncScrollLock();
  };

  function renderReturnImagesGrid() {
    const grid = $('retStoreImagesGrid');
    if (!grid) return;
    grid.innerHTML = _returnImages.map((url, idx) => `
      <div style="position:relative;aspect-ratio:1/1;border-radius:10px;overflow:hidden;border:2px solid var(--border-2);background:var(--bg, #F4F8FA);">
        <img src="${escapeHtml(url)}" style="width:100%;height:100%;object-fit:cover;" alt="">
        <button type="button" onclick="removeReturnImage(${idx})" style="position:absolute;top:4px;right:4px;width:26px;height:26px;border-radius:50%;background:#dc2626;color:#fff;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.3);" title="حذف">
          <i class="fas fa-times" style="font-size:0.8rem;"></i>
        </button>
      </div>
    `).join('');
    const btn = $('retStoreAddImageBtn');
    if (btn) btn.style.display = _returnImages.length >= 3 ? 'none' : '';
  }

  // ضغط الصورة قبل الرفع لتوفير المساحة
  function compressReturnImage(file, maxDim = 1400, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const r = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * r);
            height = Math.round(height * r);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width; canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  window.handleReturnImageUpload = async function(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (_returnImages.length >= 3) {
      toast('الحد الأقصى 3 صور', 'error');
      ev.target.value = '';
      return;
    }
    if (f.size > 8 * 1024 * 1024) {
      toast('الصورة كبيرة جداً (الحد الأقصى 8 ميجا)', 'error');
      ev.target.value = '';
      return;
    }
    toast('جاري رفع الصورة...', 'info');
    try {
      const dataUrl = await compressReturnImage(f, 1400, 0.82);
      let finalUrl = dataUrl;
      if (window.RodySupabase && window.RodySupabase.isReady && window.RodySupabase.isReady()) {
        try {
          finalUrl = await window.RodySupabase.uploadDataUrl(dataUrl, 'returns');
        } catch (e) {
          console.warn('Supabase upload failed, fallback to dataURL:', e);
        }
      }
      _returnImages.push(finalUrl);
      renderReturnImagesGrid();
      toast('تم رفع الصورة ');
    } catch (e) {
      console.error(e);
      toast('فشل رفع الصورة', 'error');
    } finally {
      ev.target.value = '';
    }
  };

  window.removeReturnImage = function(idx) {
    _returnImages.splice(idx, 1);
    renderReturnImagesGrid();
  };
  window.closeReturnFromStore = function() {
    const m = $('returnStoreModal');
    if (!m) return;
    m.classList.remove('active');
    syncScrollLock();
  };

  window.searchReturnOrder = async function() {
    const num = ($('retStoreOrderNum').value || '').trim().toUpperCase();
    const pwd = ($('retStorePwd').value || '').trim();
    const err = $('retStoreError');
    err.classList.add('hidden');
    if (!num || !pwd) {
      err.textContent = 'املأ رقم الأوردر وكلمة السر';
      err.classList.remove('hidden');
      return;
    }
    const btn = $('retStoreSearchBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري البحث...';
    try {
      const order = await NanoStore.findOrderByNumber(num, pwd);
      if (order && order.error === 'OFFLINE') {
        err.innerHTML = '<i class="fas fa-circle-info"></i> نظام الطلبات لسه مش متوصل. ابعتلنا رقم الأوردر على واتساب وهنساعدك في الاسترجاع.';
        err.classList.remove('hidden');
        return;
      }
      if (!order) {
        err.textContent = 'مفيش أوردر بالرقم ده';
        err.classList.remove('hidden');
        return;
      }
      if (order.error === 'WRONG_PASSWORD') {
        err.textContent = 'كلمة السر غلط ❌';
        err.classList.remove('hidden');
        return;
      }
      const elig = NanoStore.checkReturnEligibility(order);
      if (!elig.eligible) {
        err.innerHTML = `<i class="fas fa-circle-xmark"></i> ${escapeHtml(elig.reason)}`;
        err.classList.remove('hidden');
        return;
      }
      // فحص لو فيه طلب استرجاع موجود
      const existingReturns = NanoStore.getReturns().filter(r => r.order_number === order.order_number);
      if (existingReturns.length) {
        const r = existingReturns[0];
        const labels = { pending: 'بانتظار المراجعة', approved: 'تمت الموافقة', rejected: 'مرفوض', completed: 'تم الاسترجاع' };
        err.innerHTML = `<i class="fas fa-circle-info"></i> فيه طلب استرجاع موجود بالفعل لهذا الأوردر — حالته: <strong>${escapeHtml(labels[r.status] || r.status)}</strong>`;
        err.classList.remove('hidden');
        return;
      }
      _returnOrder = { ...order, _eligibility: elig };
      // اعرض شاشة 2 (الفورم)
      $('retStoreStep1').classList.add('hidden');
      $('retStoreStep2').classList.remove('hidden');
      const days = elig.daysLeft || 0;
      const win  = elig.windowDays || 7;
      $('retStoreOrderInfo').innerHTML = `
        <div style="background:var(--bg, #F4F8FA);padding:12px 14px;border-radius:12px;border:1px solid var(--border);margin-bottom:12px;">
          <div><strong>رقم الأوردر:</strong> ${escapeHtml(order.order_number)}</div>
          <div><strong>الاسم:</strong> ${escapeHtml(order.full_name||'')}</div>
          <div><strong>الإجمالي:</strong> ${fmtMoney(order.total_amount||order.total||0)}</div>
          <div style="margin-top:8px;">
            <span class="return-days-pill ${days<=2?'expired':''}">
              <i class="fas fa-clock"></i> متبقي <strong>${days}</strong> من ${win} يوم على الاسترجاع
            </span>
          </div>
        </div>
        <div class="policy-list">
          <strong style="color:var(--bambi-deep);">📝 سياسة الاسترجاع:</strong>
          <ul style="padding-right:20px;margin-top:6px;">
            <li>يحق الاسترجاع خلال ${win} أيام من تاريخ الاستلام.</li>
            <li>المنتج لازم يكون بحالته الأصلية وبدون استخدام.</li>
            <li>هنراجع طلبك ونرد عليك خلال 24-48 ساعة.</li>
          </ul>
        </div>`;
    } catch (e) {
      err.textContent = 'حصلت مشكلة. حاول تاني.';
      err.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-search"></i> ابحث عن طلبي';
    }
  };

  window.submitReturnFromStore = async function() {
    if (!_returnOrder) return;
    const reason = ($('retStoreReason').value || '').trim();
    const err = $('retStoreError');
    err.classList.add('hidden');
    if (!reason || reason.length < 8) {
      err.innerHTML = '<i class="fas fa-circle-info"></i> اكتب سبب الاسترجاع بالتفصيل (8 حروف على الأقل)';
      err.classList.remove('hidden');
      return;
    }
    const btn = $('retStoreSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الإرسال...';
    try {
      await NanoStore.submitReturn({
        order_number: _returnOrder.order_number,
        order_password: _returnOrder.order_password,
        customer_name:  _returnOrder.full_name,
        customer_phone: _returnOrder.phone,
        customer_email: _returnOrder.email || '',
        reason: reason,
        items:  _returnOrder.items || [],
        total_amount: _returnOrder.total_amount || _returnOrder.total || 0,
        product_images: _returnImages.slice(), // 🆕 صور المنتج
        _order_doc_id: _returnOrder._docId
      });
      $('retStoreStep2').classList.add('hidden');
      $('retStoreSuccess').classList.remove('hidden');
      $('retStoreSuccessOrderNum').textContent = _returnOrder.order_number;
      toast('✅ تم إرسال طلب الاسترجاع');
    } catch (e) {
      err.innerHTML = '<i class="fas fa-circle-xmark"></i> ' + escapeHtml(e.message || 'فشل الإرسال');
      err.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-paper-plane"></i> إرسال طلب الاسترجاع';
    }
  };

  // ---------- 🛒 Abandoned checkout capture (phone / email) ----------
  // As soon as the customer types a valid phone or email in checkout, what they
  // typed + their cart is saved (table checkout_drafts) so the shop can follow
  // up if they leave. The order trigger marks it "converted" when they finish.
  const DRAFT_KEY = 'sbt_checkout_draft_v1';
  const DRAFT_FIELDS = ['coName', 'coPhone', 'coEmail', 'coRegion'];
  let _draftTimer = null;
  let _draftLastSent = '';
  function toLatinDigits(s) {
    return String(s || '')
      .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0));
  }
  function newDraftId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const b = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.random() * 256 | 0; });
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  function draftId() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
    // one draft per checkout session; a new one after 3 days
    if (!d || !d.id || Date.now() - (Number(d.ts) || 0) > 3 * 864e5) {
      d = { id: newDraftId(), ts: Date.now() };
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (e) {}
    }
    return d.id;
  }
  function forgetDraft() {
    clearTimeout(_draftTimer); _draftTimer = null; _draftLastSent = '';
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
  }
  function collectDraft() {
    if (!cart.length) return null;
    const val = (id) => ($(id) && $(id).value || '').trim();
    const phone = toLatinDigits(val('coPhone')).replace(/\D/g, '');
    const email = val('coEmail').toLowerCase();
    const phoneOk = /^01[0-9]{9}$/.test(phone);
    const emailOk = email.length <= 160 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
    if (!phoneOk && !emailOk) return null;
    return {
      phone: phoneOk ? phone : '',
      email: emailOk ? email : '',
      name: val('coName').slice(0, 120),
      governorate: val('coRegion'),
      cart: cart.slice(0, 30).map(it => {
        const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
        return { product_id: it.productId, name: p ? p.name : '', color: it.color || '', qty: it.qty, price: p ? effectivePrice(p) : 0 };
      })
    };
  }
  function sendDraft() {
    clearTimeout(_draftTimer); _draftTimer = null;
    if (!window.NanoStore || typeof NanoStore.saveCheckoutDraft !== 'function') return;
    if (NanoStore.isConfigured && !NanoStore.isConfigured()) return;
    const data = collectDraft();
    if (!data) return;
    const sig = JSON.stringify(data);
    if (sig === _draftLastSent) return;
    _draftLastSent = sig;
    NanoStore.saveCheckoutDraft(draftId(), data).then(ok => { if (!ok) _draftLastSent = ''; });
  }
  function scheduleDraftSave(delay) {
    clearTimeout(_draftTimer);
    _draftTimer = setTimeout(sendDraft, delay);
  }
  function bindDraftCapture() {
    DRAFT_FIELDS.forEach(id => {
      const el = $(id);
      if (!el || el._draftBound) return;
      el._draftBound = true;
      el.addEventListener('input', () => scheduleDraftSave(1500));
      el.addEventListener('change', () => scheduleDraftSave(300));
      el.addEventListener('blur', () => scheduleDraftSave(300));
    });
  }
  // leaving the page with the checkout open: send what we have now
  function flushDraftIfOpen() {
    const m = $('checkoutModal');
    if (m && m.classList.contains('active')) sendDraft();
  }
  window.addEventListener('pagehide', flushDraftIfOpen);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushDraftIfOpen(); });

  // ---------- Checkout ----------
  window.goCheckout = function() {
    if (!cart.length) { toast('السلة فاضية', 'error'); return; }
    closeCart();
    // 🚚 ربط dropdown المحافظة بتحديث الشحن فورياً
    var regionSel = $('coRegion');
    if (regionSel && !regionSel._shipBound) {
      regionSel._shipBound = true;
      regionSel.addEventListener('change', function() {
        SELECTED_REGION = this.value.trim();
        renderCheckoutSummary();
        updatePayAmounts();
      });
    }
    SELECTED_REGION = regionSel ? regionSel.value.trim() : '';
    renderCheckoutSummary();
    setupPaymentSelection();
    renderPaymentInfo();
    $('checkoutModal').classList.add('active');
    if (window.RodyCheckoutSecurity) window.RodyCheckoutSecurity.mount();
    syncScrollLock();
    bindDraftCapture();
    scheduleDraftSave(300);   // returning customer: fields already filled by the browser
  };
  window.closeCheckout = function() {
    if (window.RodyCheckoutSecurity && window.RodyCheckoutSecurity.isBusy()) return;
    if ($('checkoutForm') && !$('checkoutForm').classList.contains('hidden')) sendDraft();
    if (window.RodyCheckoutSecurity) window.RodyCheckoutSecurity.unmount();
    $('checkoutModal').classList.remove('active');
    syncScrollLock();
  };

  function renderCheckoutSummary() {
    const el = $('checkoutSummary');
    if (!el) return;
    const t = cartTotals();
    // 🚚 عرض سعر الشحن حسب المحافظة
    var shipLabel;
    if (!t.regionSelected) {
      shipLabel = '<span style="color:var(--text-3);font-size:0.85rem;">يُحسب بعد اختيار المحافظة</span>';
    } else if (t.freeShipEligible) {
      shipLabel = '<b style="color:var(--success);">مجاني</b>';
    } else {
      shipLabel = fmtMoney(t.ship) + ' <span style="color:var(--text-3);font-size:0.78rem;font-weight:600;">(' + escapeHtml(SELECTED_REGION) + ')</span>';
    }
    var totalLabel = t.shipKnown
      ? fmtMoney(t.total)
      : (fmtMoney(t.total) + ' <span style="color:var(--text-3);font-size:0.75rem;font-weight:700;">+ الشحن</span>');
    el.innerHTML = cart.map(it => {
      const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
      if (!p) return '';
      return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);">
        <span style="font-weight:700;">${escapeHtml(p.name)}${it.color ? ' · '+escapeHtml(it.color) : ''} × ${it.qty}</span>
        <span style="font-weight:800;color:var(--brand-dark);">${fmtMoney(effectivePrice(p)*it.qty)}</span>
      </div>`;
    }).join('') + `
      <div style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--border);">
        ${t.promo > 0 ? `<div style="display:flex;justify-content:space-between;font-size:0.92rem;color:#059669;font-weight:800;"><span><i class="fas fa-ticket"></i> كوبون ${escapeHtml(appliedCoupon.code)}</span><span>- ${fmtMoney(t.promo)}</span></div>` : ''}
        <div style="display:flex;justify-content:space-between;font-size:0.92rem;color:var(--text-2);"><span>الشحن</span><span>${shipLabel}</span></div>
        <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:1.1rem;font-weight:900;color:var(--brand-dark);"><span>الإجمالي</span><span>${totalLabel}</span></div>
        ${(t.shipKnown && (NanoStore.getSettings().shop || {}).enable_deposit !== false && getDepositAmount() > 0) ? `<div style="margin-top:8px;padding:8px 10px;background:rgba(var(--accent-rgb, 15,155,168), 0.06);border-radius:8px;font-size:0.84rem;font-weight:700;color:var(--brand-dark);">لو اخترت استلام + ديبوزت، الديبوزت هيكون: ${fmtMoney(getDepositAmount())}</div>` : ''}
      </div>`;
  }

  function getDepositAmount() {
    const t = cartTotals();
    const productsAfterDiscount = Math.max(0, t.sub - t.promo);
    return Math.round(productsAfterDiscount / 2) + t.ship;
  }

  // ---------- Payment ----------
  function getVodafoneNumbers() {
    const raw = (SETTINGS.shop && SETTINGS.shop.vodafone_numbers) || [];
    if (Array.isArray(raw)) return raw.filter(Boolean);
    return String(raw).split(/[\n,،]/).map(s => s.trim()).filter(Boolean);
  }
  function getInstapayInfo() {
    const sh = SETTINGS.shop || {};
    return {
      handle: (sh.instapay_handle || '').trim(),
      link: (sh.instapay_link || '').trim()
    };
  }
  function renderPaymentInfo() {
    const nums = getVodafoneNumbers();
    const numsHtml = nums.length === 0
      ? `<div style="color:#b45309;font-size:0.85rem;padding:6px 0;">⚠️ لم يتم إضافة أرقام فودافون كاش بعد. تواصل مع المتجر مباشرة.</div>`
      : nums.map(n => `<div class="pay-num-item"><span>${escapeHtml(n)}</span><button type="button" class="pay-num-copy" onclick="copyPay(event,'${escapeHtml(n)}')">📋 نسخ</button></div>`).join('');
    qsa('[data-voda-list]').forEach(el => el.innerHTML = numsHtml);

    const insta = getInstapayInfo();
    let instaHtml = '';
    if (insta.handle) {
      instaHtml += `<div class="pay-num-item"><span>${escapeHtml(insta.handle)}</span><button type="button" class="pay-num-copy" onclick="copyPay(event,'${escapeHtml(insta.handle)}')">📋 نسخ</button></div>`;
    }
    if (insta.link) {
      instaHtml += `<div style="margin-top:8px;"><a href="${escapeHtml(insta.link)}" target="_blank" style="color:var(--brand-dark);font-weight:800;text-decoration:underline;"><i class="fas fa-external-link-alt"></i> ادفع عبر InstaPay</a></div>`;
    }
    if (!instaHtml) instaHtml = `<div style="color:#b45309;font-size:0.85rem;padding:6px 0;">⚠️ بيانات InstaPay لم تُضف بعد.</div>`;
    qsa('[data-insta-info]').forEach(el => el.innerHTML = instaHtml);

    updatePayAmounts();
  }
  function updatePayAmounts() {
    const t = cartTotals();
    const dep = getDepositAmount();
    const fullEl = $('payAmtFull');
    const depEl = $('payAmtDep');
    // 🚚 مبالغ الدفع مش هتتعرض بشكل كامل قبل اختيار المحافظة
    if (fullEl) {
      fullEl.textContent = t.shipKnown ? fmtMoney(t.total) : 'يُحسب بعد اختيار المحافظة';
    }
    if (depEl) {
      depEl.textContent = t.shipKnown ? fmtMoney(dep) : 'يُحسب بعد اختيار المحافظة';
    }
  }
  window.copyPay = function(ev, text) {
    ev.preventDefault(); ev.stopPropagation();
    navigator.clipboard.writeText(text).then(() => {
      const btn = ev.target;
      const orig = btn.textContent;
      btn.textContent = '✓ تم النسخ';
      setTimeout(() => btn.textContent = orig, 1500);
    }).catch(() => alert('انسخ يدوياً: ' + text));
  };

  function setupPaymentSelection() {
    qsa('#payOptions .pay-card').forEach(card => {
      card.onclick = (e) => {
        if (e.target.closest('.pay-num-copy') || e.target.closest('a')) return;
        selectPayMethod(card.dataset.method);
      };
    });
    qsa('#payOptions .pay-channel-opt').forEach(opt => {
      opt.onclick = (e) => {
        e.stopPropagation();
        selectPayChannel(opt.dataset.method, opt.dataset.channel);
      };
    });

    // ✅ تحكّم في إظهار/إخفاء طرق الدفع (COD / Deposit / Online Full) من إعدادات الأدمن
    const shopCfg = (NanoStore.getSettings().shop || {});
    const codEnabled = shopCfg.enable_cod !== false;
    const depositEnabled = shopCfg.enable_deposit !== false;
    const onlineEnabled = shopCfg.enable_online_full !== false;
    const codCard = qs('.pay-card[data-method="cod"]');
    const depCard = qs('.pay-card[data-method="cod_deposit"]');
    const fullCard = qs('.pay-card[data-method="online_full"]');
    if (codCard) codCard.style.display = codEnabled ? '' : 'none';
    if (depCard) depCard.style.display = depositEnabled ? '' : 'none';
    if (fullCard) fullCard.style.display = onlineEnabled ? '' : 'none';

    // اختيار الطريقة الافتراضي (أول واحدة مفعّلة)
    let defaultMethod = 'cod';
    if (codEnabled) defaultMethod = 'cod';
    else if (depositEnabled) defaultMethod = 'cod_deposit';
    else if (onlineEnabled) defaultMethod = 'online_full';
    selectPayMethod(defaultMethod);
  }
  function selectPayMethod(m) {
    qsa('#payOptions .pay-card').forEach(c => c.classList.remove('selected'));
    const t = qs(`.pay-card[data-method="${m}"]`);
    if (t) {
      t.classList.add('selected');
      const r = t.querySelector('input[name="payMethod"]');
      if (r) r.checked = true;
    }
  }
  function selectPayChannel(method, channel) {
    qsa(`.pay-channel-opt[data-method="${method}"]`).forEach(o => o.classList.remove('selected'));
    const sel = qs(`.pay-channel-opt[data-method="${method}"][data-channel="${channel}"]`);
    if (sel) {
      sel.classList.add('selected');
      const r = sel.querySelector('input[type="radio"]');
      if (r) r.checked = true;
    }
    if (method === 'online_full') {
      const v = $('vodaNumsFull'), i = $('instaInfoFull');
      if (v) v.classList.toggle('active', channel === 'vodafone');
      if (i) i.classList.toggle('active', channel === 'instapay');
    } else if (method === 'cod_deposit') {
      const v = $('vodaNumsDep'), i = $('instaInfoDep');
      if (v) v.classList.toggle('active', channel === 'vodafone');
      if (i) i.classList.toggle('active', channel === 'instapay');
    }
  }

  function getSelectedPayment() {
    const method = (qs('input[name="payMethod"]:checked') || {}).value || 'cod';
    let channel = '';
    if (method === 'online_full') channel = (qs('input[name="online_channel"]:checked') || {}).value || '';
    else if (method === 'cod_deposit') channel = (qs('input[name="dep_channel"]:checked') || {}).value || 'vodafone';
    return { method, channel };
  }

  // Coupons
  window.applyCoupon = async function() {
    const code = ($('coCoupon').value || '').trim().toUpperCase();
    const msg = $('coCouponMsg');
    if (!code) { msg.innerHTML = '<span style="color:#b91c1c;">اكتب الكوبون الأول</span>'; return; }
    const t = cartTotals();
    msg.innerHTML = '<span style="color:var(--text-2);"><i class="fas fa-spinner fa-spin"></i> جاري التحقق...</span>';
    try {
      const c = await NanoStore.validateCoupon(code, t.sub);
      appliedCoupon = {
        code: c.code, type: c.type, value: Number(c.value) || 0,
        minTotal: Number(c.min_total) || 0
      };
      const desc = appliedCoupon.type === 'percent' ? `خصم ${appliedCoupon.value}%` : `خصم ${appliedCoupon.value} ج.م`;
      msg.innerHTML = `<span style="color:#059669;"><i class="fas fa-circle-check"></i> تم تطبيق الكوبون: ${desc}</span>`;
      renderCheckoutSummary();
      updatePayAmounts();
    } catch (e) {
      msg.innerHTML = `<span style="color:#b91c1c;"><i class="fas fa-circle-xmark"></i> ${escapeHtml(e.message || 'كوبون غير صحيح')}</span>`;
      appliedCoupon = null;
      renderCheckoutSummary();
      updatePayAmounts();
    }
  };

  window.submitOrder = async function(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const security = window.RodyCheckoutSecurity;
    if (!security) { toast('تعذر تحميل التحقق الأمني. حدّث الصفحة وحاول مرة أخرى', 'error'); return; }
    if (security.isBusy()) return;
    const offline = !!(window.NanoStore && NanoStore.isConfigured && !NanoStore.isConfigured());
    // 📴 بدون قاعدة بيانات: نفتح نافذة واتساب فوراً (قبل أي await) علشان المتصفح ما يمنعهاش
    let waWin = null;
    if (!cart.length) { toast('السلة فاضية', 'error'); return; }
    const name  = $('coName').value.trim();
    const phone = $('coPhone').value.trim();
    const backupPhone = $('coBackupPhone') ? $('coBackupPhone').value.trim() : '';
    const email = $('coEmail').value.trim();
    const region = $('coRegion').value.trim();
    SELECTED_REGION = region;
    const city  = $('coCity').value.trim();
    const address = $('coAddress').value.trim();
    const notes = $('coNotes').value.trim();
    const pay = getSelectedPayment();

    if (!name || !phone || !region || !city || !address) {
      toast('املأ كل البيانات المطلوبة', 'error'); return;
    }
    if (!/^01[0-9]{9}$/.test(phone)) {
      toast('رقم الموبايل غير صحيح', 'error'); return;
    }
    // 🚚 حماية إضافية: لازم المحافظة تكون متختارة عشان الشحن يتحسب
    if (!SELECTED_REGION) {
      toast('من فضلك اختار المحافظة عشان يتحسب الشحن', 'error'); return;
    }
    if ((pay.method === 'online_full' || pay.method === 'cod_deposit') && !pay.channel) {
      toast('اختر وسيلة التحويل (فودافون أو إنستاباي)', 'error'); return;
    }

    for (const it of cart) {
      const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
      if (!p) continue;
      if (!isMto(p)) {
        const stk = effectiveStock(p, it.color);
        if (it.qty > stk) {
          toast(`الكمية المتاحة من "${p.name}" هي ${stk} فقط`, 'error');
          return;
        }
      }
    }

    const items = cart.map(it => {
      const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
      return p ? {
        product_id: it.productId, product_name: p.name,
        product_image: it.image || mainProductImage(p),
        unit_price: effectivePrice(p),
        original_price: Number(p.price) || 0,
        discount_percent: Number(p.discount_percent) || 0,
        quantity: it.qty,
        line_total: effectivePrice(p) * it.qty,
        selected_color: it.color || '',
        made_to_order: !!p.made_to_order,
        name: p.name, color: it.color || '', qty: it.qty, price: effectivePrice(p)
      } : null;
    }).filter(Boolean);

    const t = cartTotals();
    const dep = pay.method === 'cod_deposit' ? getDepositAmount() : 0;
    const totalDiscount = cart.reduce((s, it) => {
      const p = PRODUCTS.find(x => (x._docId || x.id) === it.productId);
      if (!p) return s;
      return s + ((Number(p.price) - effectivePrice(p)) * it.qty);
    }, 0) + t.promo;

    const orderData = {
      full_name: name, phone, backup_phone: backupPhone, email,
      governorate: region, city, address, address_notes: notes, notes,
      region,
      payment_method: pay.method, payment_channel: pay.channel,
      deposit_amount: dep,
      items, items_count: items.length,
      total_quantity: cart.reduce((s, it) => s + it.qty, 0),
      sub_total: t.sub, subtotal: t.sub,
      shipping: t.ship, shipping_cost: t.ship,
      discount_amount: totalDiscount,
      total: t.total, total_amount: t.total,
      promo_code: appliedCoupon ? appliedCoupon.code : '',
      currency: 'EGP'
    };

    const turnstileToken = offline ? '' : security.getToken();
    if (!offline && !turnstileToken) { toast('يرجى إكمال التحقق الأمني قبل تأكيد الطلب', 'error'); return; }
    if (offline) {
      try { waWin = window.open('about:blank', '_blank'); } catch (_) { waWin = null; }
    }
    let order;
    clearTimeout(_draftTimer); _draftTimer = null;
    security.setBusy(true);
    try {
      order = await NanoStore.submitOrder(orderData, turnstileToken);
      // coupon use is counted on the server inside rody_create_order (submit-order)
    } catch (e) {
      if (waWin) { try { waWin.close(); } catch (_) {} }
      console.error(e);
      // 🆕 رسالة خاصة لو المخزون نفد فجأة (حصل race condition)
      if (e && e.code === 'OUT_OF_STOCK' && e.details) {
        const d = e.details;
        const colorPart = d.selected_color ? ` للون "${d.selected_color}"` : '';
        if (d.available === 0) {
          toast(`نفدت الكمية من "${d.product_name}"${colorPart} — برجاء اختيار منتج تاني`, 'error');
        } else {
          toast(`الكمية المتاحة من "${d.product_name}"${colorPart} بقت ${d.available} فقط`, 'error');
        }
        // حدّث المنتجات في الواجهة علشان تظهر الحالة الجديدة
        try { document.dispatchEvent(new CustomEvent('rody:products-updated')); } catch(_){}
        return;
      }
      // 🆕 رسالة واضحة لو فشل حفظ الأوردر في Supabase
      if (e && (e.code === 'ORDER_SAVE_FAILED' || e.code === 'ORDER_VERIFY_FAILED')) {
        toast(e.message_ar || 'فشل حفظ الطلب — تأكد من اتصالك بالإنترنت وحاول تاني', 'error');
        return;
      }
      toast(e && e.message_ar || 'حصلت مشكلة في إرسال الطلب — جرّب تاني', 'error');
      return;
    } finally {
      security.setBusy(false);
      security.consume();
      if (!order) scheduleDraftSave(300);   // order not placed: keep the draft up to date
    }
    forgetDraft();
    security.unmount();
    const channelLabel = pay.channel === 'vodafone' ? 'فودافون كاش' : pay.channel === 'instapay' ? 'إنستاباي' : '';
    const payLabel = pay.method === 'online_full' ? `أونلاين كامل (${channelLabel})` :
                     pay.method === 'cod_deposit' ? `استلام + ديبوزت (${channelLabel})` :
                     'الدفع عند الاستلام';

    // use the amounts the server calculated and saved (they are the source of truth)
    const num = (v, fb) => (v === undefined || v === null || v === '' || isNaN(Number(v))) ? fb : Number(v);
    const oSub = num(order.sub_total, t.sub), oShip = num(order.shipping, t.ship), oTotal = num(order.total, t.total);
    const oDep = pay.method === 'cod_deposit' ? num(order.deposit_amount, dep) : 0;
    const oPromoCode = order.promo_code !== undefined ? order.promo_code : (appliedCoupon ? appliedCoupon.code : '');
    const oPromo = oPromoCode ? Math.max(0, oSub + oShip - oTotal) : 0;
    const msg = `📤 طلب جديد من ${BRAND_NAME}\n` +
                `\n*رقم الطلب:* ${order.order_number}` +
                (order.order_password ? `\n*كلمة سر التتبع:* ${order.order_password}` : '') +
                `\n\n*الاسم:* ${name}` +
                `\n*الموبايل:* ${phone}` +
                (backupPhone ? `\n*رقم احتياطي:* ${backupPhone}` : '') +
                `\n*المحافظة:* ${region}` +
                `\n*المدينة:* ${city}` +
                `\n*العنوان:* ${address}` +
                (notes ? `\n*ملاحظات:* ${notes}` : '') +
                `\n\n*المنتجات:*\n` +
                items.map(it => `• ${it.product_name}${it.selected_color?' ('+it.selected_color+')':''}${it.made_to_order?' [بالحجز]':''} — ${it.quantity} × ${fmtMoney(it.unit_price)} = ${fmtMoney(it.line_total)}`).join('\n') +
                `\n\n*المجموع الفرعي:* ${fmtMoney(oSub)}` +
                (oPromo > 0 ? `\n*كوبون:* ${oPromoCode} (-${fmtMoney(oPromo)})` : '') +
                `\n*الشحن (${region}):* ${oShip === 0 ? 'مجاني' : fmtMoney(oShip)}` +
                `\n*الإجمالي:* ${fmtMoney(oTotal)}` +
                `\n*طريقة الدفع:* ${payLabel}` +
                (oDep > 0 ? `\n*مبلغ الديبوزت:* ${fmtMoney(oDep)}` : '') +
                (email ? `\n*الإيميل:* ${email}` : '');

    $('checkoutForm').classList.add('hidden');
    $('orderSuccess').classList.remove('hidden');
    $('orderSuccessId').textContent = order.order_number;
    $('orderSuccessPwd').textContent = order.order_password || '';
    $('orderWaBtn').href = whatsappLink(msg);
    // وضع بدون قاعدة بيانات: مفيش كلمة سر تتبع — الطلب بيتأكد على واتساب
    qsa('[data-online-only]').forEach(el => { el.hidden = !!order._offline; });
    qsa('[data-offline-only]').forEach(el => { el.hidden = !order._offline; });
    if (order._offline) {
      const waUrl = whatsappLink(msg);
      if (waWin && !waWin.closed) { try { waWin.location.href = waUrl; } catch (_) { window.location.href = waUrl; } }
      else { try { window.open(waUrl, '_blank'); } catch (_) {} }
    }

    // بناء رسالة واتساب مخصصة لإرسال صورة التحويل
    var transferBtn = $('orderTransferWaBtn');
    if (transferBtn) transferBtn.hidden = !(pay.method === 'online_full' || pay.method === 'cod_deposit');
    if (transferBtn) {
      var transferMsg = 'السلام عليكم 🌿\n' +
        'بابعت صورة تحويل للأوردر بتاعي من ' + BRAND_NAME + '\n\n' +
        '📦 رقم الطلب: ' + order.order_number + '\n' +
        '👤 الاسم: ' + (name || '') + '\n' +
        '💵 الإجمالي: ' + fmtMoney(oTotal) +
        (oDep > 0 ? '\n💰 مبلغ الديبوزت: ' + fmtMoney(oDep) : '') + '\n\n' +
        '📷 صورة تحويلي في المرفق ⬇️';
      transferBtn.href = whatsappLink(transferMsg);
    }

    renderSuccessPay(order);
    fireConfetti();

    // the owner's new-order email is sent by the submit-order edge function (server side)

    cart = [];
    appliedCoupon = null;
    saveCart();
    updateCartBadges();
  };

  function renderSuccessPay(order) {
    const box = $('orderSuccessPay');
    if (!box) return;
    if (order.payment_method !== 'online_full' && order.payment_method !== 'cod_deposit') {
      box.classList.add('hidden'); return;
    }
    box.classList.remove('hidden');
    const isFull = order.payment_method === 'online_full';
    const amount = isFull ? order.total_amount : order.deposit_amount;
    const channelName = order.payment_channel === 'vodafone' ? 'فودافون كاش' : 'إنستاباي';

    let infoHtml = '';
    if (order.payment_channel === 'vodafone') {
      const nums = getVodafoneNumbers();
      infoHtml = nums.length
        ? nums.map(n => `<div class="pay-num-item"><span>${escapeHtml(n)}</span><button type="button" class="pay-num-copy" onclick="copyPay(event,'${escapeHtml(n)}')">📋 نسخ</button></div>`).join('')
        : '<div style="color:#b45309;">لم تتم إضافة أرقام فودافون كاش بعد.</div>';
    } else {
      const insta = getInstapayInfo();
      infoHtml = (insta.handle ? `<div class="pay-num-item"><span>${escapeHtml(insta.handle)}</span><button type="button" class="pay-num-copy" onclick="copyPay(event,'${escapeHtml(insta.handle)}')">📋 نسخ</button></div>` : '') +
                 (insta.link ? `<div style="margin-top:8px;"><a href="${escapeHtml(insta.link)}" target="_blank" style="color:var(--brand-dark);font-weight:800;text-decoration:underline;"><i class="fas fa-external-link-alt"></i> ادفع عبر InstaPay</a></div>` : '');
    }
    box.innerHTML = `
      <div style="background:rgba(var(--accent-rgb, 15,155,168), 0.06);border:1px solid var(--border-2);border-radius:14px;padding:16px;margin-bottom:14px;">
        <div style="font-weight:900;color:var(--brand-dark);margin-bottom:8px;">
          <i class="fas fa-mobile-screen"></i> ${isFull ? 'دفع كامل أونلاين' : 'تحويل الديبوزت'} (${channelName})
        </div>
        ${infoHtml}
        <div style="background:linear-gradient(135deg,#fef9c3,#fde68a);padding:12px;border-radius:10px;margin-top:12px;text-align:center;border:1px solid #fbbf24;">
          <div style="font-size:0.84rem;color:#92400e;font-weight:800;margin-bottom:4px;">${isFull ? 'المبلغ المطلوب تحويله (الإجمالي)' : 'مبلغ الديبوزت المطلوب'}</div>
          <div style="font-size:1.5rem;font-weight:900;color:#92400e;">${fmtMoney(amount)}</div>
        </div>
      </div>`;
  }

  // 🎉 Confetti
  function fireConfetti() {
    const colors = ['#0F9BA8','#3FB8C2','#12284F','#CDEBEE','#34d399','#fbbf24','#1C3766','#0A7480','#E3F4F6'];
    const container = document.createElement('div');
    container.className = 'confetti-container';
    for (let i = 0; i < 80; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = (Math.random() * 100) + 'vw';
      piece.style.background = colors[Math.floor(Math.random() * colors.length)];
      piece.style.animationDuration = (2.5 + Math.random() * 2) + 's';
      piece.style.animationDelay = (Math.random() * 0.4) + 's';
      piece.style.transform = `rotate(${Math.random()*360}deg)`;
      container.appendChild(piece);
    }
    document.body.appendChild(container);
    setTimeout(() => container.remove(), 5000);
  }

  // ---------- Reveal ----------
  // الحركة أصبحت مركزية في NanoMotion لتجنب observer منفصل لكل عنصر
  // ولضمان بدء حركة المنتجات بعد اكتمال رسمها ديناميكيًا.
  function setupReveals() {
    if (window.NanoMotion && typeof window.NanoMotion.refresh === 'function') {
      window.NanoMotion.refresh();
    }
  }
  function setupNavScroll() {
    const nav = qs('.navbar');
    if (!nav) return;
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 30);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  document.addEventListener('change', function(e) {
    if (e.target && e.target.name === 'payMethod') {
      qsa('.pay-card').forEach(c => c.classList.remove('selected'));
      e.target.closest('.pay-card')?.classList.add('selected');
    }
  });

  // ============== 🔒 إقفال المتجر من لوحة التحكم ==============
  // ✅ السلوك:
  //    — الأقسام (categoriesSection) بتتشال تماماً
  //    — المنتجات (shopSection) بتتشال وتتحط رسالة الغلق العصرية مكانها
  //    — التحديث فوري بدون refresh عبر rody:settings-updated
  //    — لو الأدمن فتح المتجر تاني، الرسالة تختفي والمنتجات ترجع فوراً
  function _injectShopClosedStyles() {
    if (document.getElementById('rody-shop-closed-styles')) return;
    const st = document.createElement('style');
    st.id = 'rody-shop-closed-styles';
    st.textContent = `
      @keyframes rodyClosedFadeIn {
        from { opacity: 0; transform: translateY(8px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      @keyframes rodyClosedPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 14px 30px rgba(var(--accent-rgb, 15,155,168), 0.22), 0 0 0 0 rgba(var(--accent-rgb, 15,155,168), 0.18); }
        50%      { transform: scale(1.012); box-shadow: 0 16px 34px rgba(var(--accent-rgb, 15,155,168), 0.26), 0 0 0 8px rgba(var(--accent-rgb, 15,155,168), 0.00); }
      }
      @keyframes rodyClosedFloat {
        0%, 100% { transform: translateY(0); }
        50%      { transform: translateY(-2px); }
      }
      @keyframes rodyClosedShimmer {
        0% { background-position: -200% 0; }
        100% { background-position: 200% 0; }
      }
      .rody-closed-card {
        position: relative;
        margin: 30px auto;
        max-width: 760px;
        background:
          radial-gradient(circle at top right, rgba(var(--accent-rgb, 15,155,168), 0.10), transparent 45%),
          radial-gradient(circle at bottom left, rgba(var(--deep-rgb, 7,18,38), 0.10), transparent 45%),
          linear-gradient(135deg, var(--brand-light, #E3F4F6) 0%, #ffffff 50%, var(--brand-light, #E3F4F6) 100%);
        border-radius: 32px;
        border: 1px solid rgba(var(--accent-rgb, 15,155,168), 0.22);
        box-shadow: 0 30px 70px rgba(var(--deep-rgb, 7,18,38), 0.18), 0 8px 20px rgba(var(--accent-rgb, 15,155,168), 0.08);
        padding: 56px 32px 44px;
        text-align: center;
        overflow: hidden;
        animation: rodyClosedFadeIn 0.45s ease-out both;
      }
      .rody-closed-card::before {
        content: '';
        position: absolute; inset: 0;
        background: linear-gradient(110deg, transparent 35%, rgba(255,255,255,0.30) 50%, transparent 65%);
        background-size: 200% 100%;
        animation: rodyClosedShimmer 12s ease-in-out infinite;
        pointer-events: none;
        opacity: 0.6;
      }
      .rody-closed-icon-wrap {
        position: relative;
        width: 120px; height: 120px;
        margin: 0 auto 22px;
        border-radius: 36px;
        display: flex; align-items: center; justify-content: center;
        background: linear-gradient(135deg, var(--accent-warm, #3FB8C2) 0%, var(--accent, #0F9BA8) 50%, var(--navy, #12284F) 100%);
        color: #fff;
        font-size: 2.8rem;
        animation: rodyClosedPulse 5s ease-in-out infinite;
      }
      .rody-closed-icon-wrap::after {
        content: '';
        position: absolute; inset: -8px;
        border-radius: 44px;
        border: 2px dashed rgba(var(--accent-rgb, 15,155,168), 0.25);
        animation: rodyClosedFloat 8s ease-in-out infinite;
      }
      .rody-closed-badge {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 7px 16px;
        background: rgba(var(--accent-rgb, 15,155,168), 0.12);
        border: 1px solid rgba(var(--accent-rgb, 15,155,168), 0.30);
        border-radius: 999px;
        color: var(--text, #0F1D33);
        font-weight: 800;
        font-size: 0.82rem;
        margin-bottom: 14px;
        letter-spacing: 0.5px;
      }
      .rody-closed-badge .dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: var(--accent, #0F9BA8);
        box-shadow: 0 0 0 0 rgba(var(--accent-rgb, 15,155,168), 0.5);
        animation: rodyClosedPulse 3.2s ease-in-out infinite;
      }
      .rody-closed-title {
        margin: 0 0 14px;
        font-size: clamp(1.6rem, 3.2vw, 2.1rem);
        font-weight: 900;
        background: linear-gradient(135deg, var(--brand-deep, #071226) 0%, var(--navy, #12284F) 60%, var(--accent, #0F9BA8) 100%);
        -webkit-background-clip: text;
        background-clip: text;
        -webkit-text-fill-color: transparent;
        line-height: 1.3;
      }
      .rody-closed-text {
        margin: 0 auto 26px;
        max-width: 540px;
        color: var(--navy-dark, #0B1A36);
        line-height: 2;
        font-size: 1.02rem;
        font-weight: 500;
      }
      .rody-closed-text strong {
        color: var(--text, #0F1D33);
        font-weight: 800;
      }
      .rody-closed-features {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 12px;
        max-width: 560px;
        margin: 0 auto 28px;
      }
      .rody-closed-feature {
        background: rgba(255,255,255,0.75);
        backdrop-filter: blur(8px);
        border: 1px solid rgba(var(--accent-rgb, 15,155,168), 0.18);
        border-radius: 16px;
        padding: 14px 10px;
        text-align: center;
      }
      .rody-closed-feature i {
        font-size: 1.4rem;
        color: var(--accent-dark, #0A7480);
        margin-bottom: 6px;
        display: block;
      }
      .rody-closed-feature span {
        font-size: 0.82rem;
        font-weight: 700;
        color: var(--brand-deep, #071226);
      }
      .rody-closed-actions {
        display: flex;
        justify-content: center;
        gap: 12px;
        flex-wrap: wrap;
        position: relative;
        z-index: 1;
      }
      .rody-closed-btn {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 14px 26px;
        border-radius: 16px;
        text-decoration: none !important;
        font-weight: 800;
        font-size: 0.98rem;
        transition: transform 0.25s ease, box-shadow 0.25s ease, filter 0.25s ease;
        border: 1px solid transparent;
      }
      .rody-closed-btn:hover { transform: translateY(-2px); filter: brightness(1.04); }
      .rody-closed-btn.wa {
        background: linear-gradient(135deg, #25d366, #1ebe57);
        color: #fff !important;
        box-shadow: 0 14px 28px rgba(37,211,102,0.32);
      }
      .rody-closed-btn.track {
        background: rgba(var(--accent-rgb, 15,155,168), 0.08);
        border-color: rgba(var(--accent-rgb, 15,155,168), 0.22);
        color: var(--brand-deep, #071226) !important;
      }
      .rody-closed-foot {
        margin-top: 22px;
        padding-top: 18px;
        border-top: 1px dashed rgba(var(--accent-rgb, 15,155,168), 0.25);
        color: var(--text, #0F1D33);
        font-size: 0.86rem;
        font-weight: 600;
      }
      @media (max-width: 520px) {
        .rody-closed-card { padding: 42px 18px 32px; border-radius: 24px; }
        .rody-closed-icon-wrap { width: 96px; height: 96px; font-size: 2.2rem; border-radius: 28px; }
        .rody-closed-features { grid-template-columns: 1fr 1fr; }
      }
    `;
    document.head.appendChild(st);
  }

  function _buildClosedHtml() {
    const wa = (SETTINGS.brand && SETTINGS.brand.whatsapp) || WHATSAPP || '';
    const waClean = String(wa).replace(/\D/g, '');
    const waLink = waClean ? `https://wa.me/${waClean}?text=${encodeURIComponent('السلام عليكم، عايز أستفسر عن الأجهزة')}` : '';
    return `
      <div class="rody-closed-badge">
        <span class="dot"></span>
        المتجر مغلق حالياً
      </div>
      <div class="rody-closed-icon-wrap">
        <i class="fas fa-store-slash"></i>
      </div>
      <h2 class="rody-closed-title">راجعين قريب بأجهزة وعروض جديدة</h2>
      <p class="rody-closed-text">
        نأسف للإزعاج، المتجر <strong>متوقف مؤقتاً</strong> لتجهيز أجهزة جديدة وعروض مميزة.
        <br>تقدر تتواصل معانا على الواتساب لأي استفسار أو طلب خاص — فريقنا متاح يساعدك.
      </p>
      <div class="rody-closed-features">
        <div class="rody-closed-feature"><i class="fas fa-headset"></i><span>دعم متاح</span></div>
        <div class="rody-closed-feature"><i class="fas fa-screwdriver-wrench"></i><span>صيانة وضمان</span></div>
        <div class="rody-closed-feature"><i class="fas fa-truck"></i><span>تتبع طلبك</span></div>
        <div class="rody-closed-feature"><i class="fas fa-rotate"></i><span>هنرجع قريب</span></div>
      </div>
      <div class="rody-closed-actions">
        ${waClean ? `<a href="${waLink}" target="_blank" rel="noopener" class="rody-closed-btn wa">
          <i class="fab fa-whatsapp"></i> تواصل واتساب
        </a>` : ''}
        <a href="track.html" class="rody-closed-btn track">
          <i class="fas fa-truck"></i> تتبع طلبك
        </a>
      </div>
      <div class="rody-closed-foot">
        <i class="fas fa-heart" style="color:var(--accent-dark, #0A7480);"></i>
        شكراً لصبركم وثقتكم في ${escapeHtml(BRAND_NAME)}
      </div>
    `;
  }

  function applyShopOpenState() {
    try {
      _injectShopClosedStyles();
      const isOpen = !((SETTINGS && SETTINGS.shop && SETTINGS.shop.open === false));
      const shopSection = document.getElementById('shopSection');
      const catSection = document.getElementById('categoriesSection');
      // شيل أي أوفرلاي قديم لو موجود
      const oldOverlay = document.getElementById('shopClosedOverlay');
      if (oldOverlay) oldOverlay.remove();
      let closedBox = document.getElementById('shopClosedMessage');

      if (!isOpen) {
        // قفل أزرار الإضافة/الشراء (عبر CSS class)
        document.body.classList.add('shop-closed');
        // ✅ شيل قسم الأقسام بالكامل (مخفي)
        if (catSection) catSection.style.display = 'none';
        // ✅ شيل محتويات قسم المنتجات وحط رسالة الغلق في مكانهم
        if (shopSection) {
          shopSection.style.display = '';
          const container = shopSection.querySelector('.container');
          if (container) {
            // خفّف كل عناصر المتجر الأصلية
            Array.from(container.children).forEach(ch => {
              if (ch.id !== 'shopClosedMessage') {
                if (typeof ch.dataset._origDisplay === 'undefined') {
                  ch.dataset._origDisplay = ch.style.display || '';
                }
                ch.style.display = 'none';
              }
            });
            // ابني الرسالة لو مش موجودة — أو حدثها لو موجودة (لو الواتساب اتغير)
            if (!closedBox) {
              closedBox = document.createElement('div');
              closedBox.id = 'shopClosedMessage';
              closedBox.className = 'rody-closed-card';
              closedBox.innerHTML = _buildClosedHtml();
              container.appendChild(closedBox);
            } else {
              closedBox.className = 'rody-closed-card';
              closedBox.innerHTML = _buildClosedHtml();
              closedBox.style.display = '';
            }
          }
        }
      } else {
        document.body.classList.remove('shop-closed');
        // رجّع الأقسام
        if (catSection) catSection.style.display = CATEGORIES.length ? '' : 'none';
        if (shopSection) {
          shopSection.style.display = '';
          const container = shopSection.querySelector('.container');
          if (container) {
            Array.from(container.children).forEach(ch => {
              if (ch.id === 'shopClosedMessage') {
                // امسحها بالكامل بدل ما نخبيها — علشان لو الواتساب اتغير لاحقاً
                ch.remove();
              } else if (typeof ch.dataset._origDisplay !== 'undefined') {
                ch.style.display = ch.dataset._origDisplay || '';
                delete ch.dataset._origDisplay;
              } else {
                ch.style.display = '';
              }
            });
          }
        }
      }
    } catch (e) { console.warn('applyShopOpenState error:', e); }
  }

  // ✅ نعرّض الدالة و SETTINGS على window
  window.applyShopOpenState = applyShopOpenState;
  Object.defineProperty(window, 'SETTINGS', {
    configurable: true,
    get: function () { return SETTINGS; },
    set: function (v) { SETTINGS = v; }
  });

  // اعتراض submitOrder / addToCart / goCheckout لو المتجر مقفول
  function shopIsOpen() {
    return !((SETTINGS && SETTINGS.shop && SETTINGS.shop.open === false));
  }
  const _origAddToCart = window.addToCart;
  window.addToCart = function() {
    if (!shopIsOpen()) { toast('المتجر مغلق مؤقتاً ', 'warning'); return; }
    return _origAddToCart.apply(this, arguments);
  };
  const _origGoCheckout = window.goCheckout;
  window.goCheckout = function() {
    if (!shopIsOpen()) { toast('المتجر مغلق مؤقتاً ', 'warning'); return; }
    return _origGoCheckout.apply(this, arguments);
  };

  function boot() {
    // التأكد إن NanoStore جاهز قبل العرض — حلّ مشكلة الحاجة لـ refresh
    let waits = 0;
    function tryBoot() {
      if (window.NanoStore && window.NanoStore.isReady()) {
        refreshFromStore();
        loadCart();
        applyBinding();
        renderCategoriesGrid();
        renderCatChips();
        renderProducts();
        renderTestimonials();
        maybeOpenProductFromUrl();
        // product pages (/p/<slug>/) link here with #cart to finish the order
        // (#cart, #favorites, #return, #cs-returns|shipping|faq → open the matching drawer/modal)
        {
          const h = window.location.hash;
          const open = (fn) => setTimeout(() => { try { fn(); } catch (e) {} }, 250);
          if (h === '#cart') open(() => openCart());
          else if (h === '#favorites') open(() => openFavModal());
          else if (h === '#return') open(() => openReturnFromStore());
          else if (/^#cs-(returns|shipping|faq)$/.test(h)) open(() => openCustomerServiceModal(h.slice(4)));
        }
        bindToolbar();
        setupReveals();
        setupNavScroll();
        updateCartBadges();
        applyShopOpenState();
        refreshMotionAfterRender();
        const yearEl = $('year'); if (yearEl) yearEl.textContent = new Date().getFullYear();
        // ✅ بناء فهرس رتب العملاء ثم إعادة رسم التقييمات (لإظهار الرتبة الحقيقية)
        _ensureReviewerTiers(true).then(() => renderTestimonials()).catch(()=>{});
        return;
      }
      if (waits++ < 50) setTimeout(tryBoot, 80);
    }
    tryBoot();
  }

  document.addEventListener('DOMContentLoaded', boot);
  // تأكيد إضافي: بمجرد ما store يجهز اعرض فوراً
  document.addEventListener('rody:store-ready', function () {
    // لو الصفحة لسّة فاتحة ومفيش منتجات، أعّد العرض
    refreshFromStore();
    applyBinding();
    renderCategoriesGrid();
    renderCatChips();
    renderProducts();
    renderTestimonials();
    maybeOpenProductFromUrl();
    updateCartBadges();
    applyShopOpenState();
    refreshMotionAfterRender();
    // ✅ ابني فهرس رتب العملاء للتقييمات، ثم أعد الرسم بعدما تجهز الرتب
    _ensureReviewerTiers(true).then(() => renderTestimonials()).catch(()=>{});
  });

  ['rody:settings-updated', 'rody:categories-updated', 'rody:products-updated', 'rody:testimonials-updated'].forEach(evt => {
    document.addEventListener(evt, () => {
      refreshFromStore();
      applyBinding();
      renderCategoriesGrid();
      renderCatChips();
      renderProducts();
      renderTestimonials();
      maybeOpenProductFromUrl();
      applyShopOpenState();
      refreshMotionAfterRender();
    });
  });

  // ---------- Hero folders (المنتجات / الأقسام): open the folder → file cards ----------
  (function setupHeroFolders() {
    const slots = Array.prototype.slice.call(document.querySelectorAll('.sbt-folder-slot[data-folder]'));
    if (!slots.length) return;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let dataFresh = false;
    let timedOut = false;
    let lastSig = { products: null, categories: null };

    const trig = (slot) => slot.querySelector('.sbt-folder');
    const panel = (slot) => slot.querySelector('.sbt-folder-files');

    function setOpen(slot, open) {
      slot.classList.toggle('is-open', open);
      const t = trig(slot);
      if (t) t.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        const p = panel(slot);
        if (p) p.scrollTop = 0;
      }
    }
    function closeAll(except) {
      slots.forEach(s => { if (s !== except && s.classList.contains('is-open')) setOpen(s, false); });
    }

    function statusHtml(text) { return `<p class="sbt-files-status">${escapeHtml(text)}</p>`; }

    function fileHtml(i, attrs, img, icon, name) {
      const media = img
        ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" decoding="async">`
        : `<i class="fas ${escapeHtml(icon)}" aria-hidden="true"></i>`;
      return `<button type="button" class="sbt-file" style="--i:${Math.min(i, 12)}" ${attrs}>
          <span class="sbt-file-img">${media}</span>
          <span class="sbt-file-name">${escapeHtml(name)}</span>
        </button>`;
    }

    function render() {
      const ready = !!(window.NanoStore && NanoStore.isReady && NanoStore.isReady());
      const settled = dataFresh || timedOut;
      slots.forEach(slot => {
        const kind = slot.getAttribute('data-folder');
        const p = panel(slot);
        if (!p) return;
        let html;
        if (kind === 'products') {
          const list = Array.isArray(PRODUCTS) ? PRODUCTS : [];
          if (list.length) {
            html = list.map((pr, i) => {
              const id = pr._docId || pr.id;
              return fileHtml(i, `data-prod-id="${escapeHtml(id)}"`, mainProductImage(pr), 'fa-box', pr.name || '');
            }).join('');
          } else {
            html = statusHtml(ready && settled ? 'لا توجد أجهزة حالياً.' : 'جاري التحميل…');
          }
        } else if (kind === 'categories') {
          const list = Array.isArray(CATEGORIES) ? CATEGORIES : [];
          if (list.length) {
            html = list.map((c, i) => {
              const id = c._docId || c.id;
              return fileHtml(i, `data-cat-id="${escapeHtml(id)}"`, c.image || '', c.icon || 'fa-tag', c.name || '');
            }).join('');
          } else {
            html = statusHtml(ready && settled ? 'لا توجد أقسام حالياً.' : 'جاري التحميل…');
          }
        } else {
          return;
        }
        if (lastSig[kind] === html) return;
        lastSig[kind] = html;
        p.innerHTML = html;
      });
    }

    function goToProduct(id) {
      const card = document.querySelector(`#productsGrid .product-card[data-prod-id="${window.CSS && CSS.escape ? CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&')}"]`);
      if (card && card.offsetParent !== null) {
        card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
        card.classList.remove('sbt-file-target');
        void card.offsetWidth;
        card.classList.add('sbt-file-target');
        setTimeout(() => card.classList.remove('sbt-file-target'), 1900);
      } else if (typeof window.openProductDetail === 'function') {
        window.openProductDetail(id);
      }
    }

    slots.forEach(slot => {
      const t = trig(slot);
      const p = panel(slot);
      if (!t || !p) return;
      t.setAttribute('role', 'button');
      t.setAttribute('aria-expanded', 'false');
      t.addEventListener('click', (e) => {
        e.preventDefault();
        const open = !slot.classList.contains('is-open');
        closeAll(slot);
        setOpen(slot, open);
      });
      t.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); t.click(); }
      });
      p.addEventListener('click', (e) => {
        const btn = e.target.closest('.sbt-file');
        if (!btn || !p.contains(btn)) return;
        const prodId = btn.getAttribute('data-prod-id');
        const catId = btn.getAttribute('data-cat-id');
        setOpen(slot, false);
        if (prodId != null) goToProduct(prodId);
        else if (catId != null && typeof window.filterByCategory === 'function') window.filterByCategory(catId);
      });
    });

    document.addEventListener('click', (e) => {
      slots.forEach(s => { if (s.classList.contains('is-open') && !s.contains(e.target)) setOpen(s, false); });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;
      slots.forEach(s => {
        if (!s.classList.contains('is-open')) return;
        const hadFocus = s.contains(document.activeElement);
        setOpen(s, false);
        if (hadFocus) { const t = trig(s); if (t) t.focus(); }
      });
    });

    document.addEventListener('rody:data-fresh', () => { dataFresh = true; render(); });
    ['rody:store-ready', 'rody:products-updated', 'rody:categories-updated'].forEach(evt => {
      document.addEventListener(evt, render);
    });
    // Supabase unreachable → stop the loading text quietly after a while
    setTimeout(() => { timedOut = true; render(); }, 9000);
    document.addEventListener('DOMContentLoaded', render);
    render();
  })();

  // ✅ عند تغيّر الأوردرات (جديد/تحديث/حذف) → أعد بناء فهرس الرتب وحدّث الآراء فوراً
  // ده بيخلي رتبة العميل اللي بتظهر في الآراء تتغيّر تلقائياً لمّا يترقّى لرتبة تانية
  document.addEventListener('rody:orders-updated', () => {
    _ensureReviewerTiers(true).then(() => renderTestimonials()).catch(()=>{});
  });

  window.addEventListener('hashchange', maybeOpenProductFromUrl);
  window.addEventListener('popstate', maybeOpenProductFromUrl);

  // ✅ حارس دائم للوجو + آراء العملاء + ليه SBT
  setInterval(() => {
    try {
      // تأكد من أن قسم الآراء مش فاضي — بس لو الأدمن مش حذفهم عمداً
      let testiManaged = false;
      try { testiManaged = JSON.parse(localStorage.getItem('rody_testi_managed_v1') || 'false'); } catch (e) {}
      if (!testiManaged) {
        const tEl = document.getElementById('testiGrid');
        if (tEl && (!tEl.children.length || (tEl.children.length === 1 && tEl.firstElementChild && tEl.firstElementChild.tagName === 'P'))) {
          renderTestimonials();
        }
      }
      // تأكد من أن قسم "ليه RODY" مش فاضي
      const wEl = document.querySelector('[data-bind="why.grid"]');
      if (wEl && !wEl.children.length) {
        applyBinding();
      }
      // تأكد من أن اللوجو ظاهر لو فيه brand.logo
      let logoUrl = (SETTINGS && SETTINGS.brand && SETTINGS.brand.logo) || '';
      if (!logoUrl) {
        try {
          const c = JSON.parse(localStorage.getItem('rody_logo_cache_v1') || 'null');
          if (c && c.url) logoUrl = c.url;
        } catch (e) {}
      }
      if (logoUrl) {
        document.querySelectorAll('[data-bind="brand.logo"]').forEach(el => {
          if (el.tagName === 'IMG' && (!el.getAttribute('src') || el.style.display === 'none' || el.getAttribute('src') !== logoUrl)) {
            if (window.SBT_setImgSrc) window.SBT_setImgSrc(el, logoUrl);
            el.style.display = '';
          }
        });
      }
    } catch (e) {}
  }, 2000);
})();
// Navbar behaviour (hamburger + «المزيد») lives in js/nav.js (shared with /p/ and /c/ pages).
