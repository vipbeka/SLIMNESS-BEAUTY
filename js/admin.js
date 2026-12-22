/* =====================================================================
   تقنيات الرشاقة والجمال — Admin Panel (Enhanced Edition)
   - دخول، تنقل، إدارة منتجات + ألوان + Made-To-Order
   - الكوبونات، الاسترجاع، الإعدادات الكاملة
   - 🆕: زرار رفع الصور شغّال، وضع المخزون قابل للضغط
   - 🆕: صور للأقسام، الفاتورة (3 قوالب + PDF/PNG/طباعة)
   - 🆕: إيميلات Brevo، تفاصيل الطلب الكاملة
   ===================================================================== */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const qs = (s, r=document) => r.querySelector(s);
  const qsa = (s, r=document) => Array.from(r.querySelectorAll(s));

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  // قيمة نصية آمنة كـ argument جوه onclick="fn(...)" — المتصفح بيفك الـ entities قبل ما الـ JS يشتغل،
  // فـ escapeHtml لوحده مش كفاية جوه '...'. هنا بنعمل JSON string وبعدين escape للـ attribute.
  function jsArg(v) { return escapeHtml(JSON.stringify(v == null ? '' : String(v))); }
  function toast(msg, type='success') {
    const t = $('toastEl'); if (!t) return;
    $('toastText').textContent = msg;
    t.className = 'toast show ' + (type==='error'?'error':(type==='info'?'info':''));
    clearTimeout(t._timer);
    t._timer = setTimeout(()=>t.classList.remove('show'), 3000);
  }
  window.adminToast = toast;
  // SBT: لو الحفظ فشل لأن Supabase لسه مش متوصل، اعرض الرسالة الواضحة بدل "فشل"
  const SITE = window.SBT_SITE_CONFIG || {};
  const BRAND_NAME = (SITE.brand && SITE.brand.name_ar) || 'تقنيات الرشاقة والجمال';
  function errMsg(e, fallback) {
    if (e && (e.code === 'SUPABASE_NOT_CONFIGURED' || e.message_ar)) return e.message_ar || e.message;
    return fallback;
  }
  function fmtMoney(n) {
    const c = (NanoStore.getSettings().shop && NanoStore.getSettings().shop.currency) || 'ج.م';
    return Number(n||0).toLocaleString('ar-EG') + ' ' + c;
  }
  function fmtDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    return d.toLocaleString('ar-EG', { dateStyle:'medium', timeStyle:'short' });
  }
  function setVal(id, v) { const el = $(id); if (el) el.value = (v == null ? '' : v); }
  function getVal(id) { const el = $(id); return el ? el.value : ''; }

  // ===== SEO slugs (same algorithm as scripts/build-seo.mjs → slugify) =====
  function slugify(s) {
    return String(s || '').normalize('NFKC').toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')      // Arabic diacritics + tatweel
      .replace(/[^\p{L}\p{N}]+/gu, '-')                  // anything else → dash (Arabic letters allowed)
      .replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '')
      .slice(0, 80).replace(/-+$/g, '');
  }
  function uniqueSlug(base, selfId, list) {
    const taken = new Set((list || []).filter(x => (x._docId || x.id) !== selfId)
      .map(x => String(x.slug || '').trim()).filter(Boolean));
    let slug = base, n = 2;
    while (taken.has(slug)) slug = base + '-' + (n++);
    return slug;
  }
  window.SBT_slugify = slugify;
  function syncProductSlugPreview() {
    const pv = $('p_slug_preview');
    if (pv) pv.textContent = slugify(getVal('p_slug')) || slugify(getVal('p_name')) || getVal('p_id') || '…';
  }
  // product form: the slug follows the name until the admin edits it by hand
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === 'p_name') {
      const slugEl = $('p_slug');
      if (slugEl && slugEl.dataset.manual !== '1') slugEl.value = slugify(t.value);
      syncProductSlugPreview();
    } else if (t.id === 'p_slug') {
      t.dataset.manual = t.value.trim() ? '1' : '';
      syncProductSlugPreview();
    } else if (t.matches && t.matches('#categoriesEditor [data-field="name"]')) {
      const slugEl = t.closest('.cat-row-with-image').querySelector('[data-field="slug"]');
      if (slugEl && slugEl.dataset.manual !== '1') slugEl.value = slugify(t.value);
    } else if (t.matches && t.matches('#categoriesEditor [data-field="slug"]')) {
      t.dataset.manual = t.value.trim() ? '1' : '';
    }
  });

  // ========== AUTH ==========
  // 🔐 صفحة تسجيل الدخول الآن في admin-login.html — هنا نتحقق من الجلسة فقط
  function showLogin() {
    // التحويل لصفحة الدخول المخصصة
    location.href = 'admin-login.html';
  }
  function showAdmin() {
    const shell = $('adminShell');
    if (shell) shell.classList.remove('hidden');
    const lp = $('loginPage');
    if (lp) { lp.classList.add('hidden'); lp.style.display = 'none'; }
    initAdmin();
    applyAdminBrandLogo();
  }

  // ✅ تطبيق لوجو البراند على لوحة التحكم (السايدبار)
  function applyAdminBrandLogo() {
    try {
      let logoUrl = '';
      const s = NanoStore.getSettings();
      if (s && s.brand && s.brand.logo) logoUrl = s.brand.logo;
      if (!logoUrl) {
        try {
          const c = JSON.parse(localStorage.getItem('rody_logo_cache_v1') || 'null');
          if (c && c.url) logoUrl = c.url;
        } catch (e) {}
      }
      const brandName = (s && s.brand && s.brand.name_ar) || BRAND_NAME;
      const brandTag = (s && s.brand && s.brand.tagline) || 'Admin Panel';
      const logoBox = document.querySelector('.sidebar-brand-logo');
      const nameEl = document.querySelector('.sidebar-brand-text strong');
      const tagEl = document.querySelector('.sidebar-brand-text span');
      if (logoBox) {
        if (logoUrl) {
          logoBox.innerHTML = '';
          const img = document.createElement('img');
          img.src = logoUrl;
          img.alt = brandName;
          img.onerror = function() {
            logoBox.innerHTML = '<i class="fas fa-bag-shopping"></i>';
          };
          logoBox.appendChild(img);
        } else {
          logoBox.innerHTML = '<i class="fas fa-bag-shopping"></i>';
        }
      }
      if (nameEl) nameEl.textContent = brandName;
      if (tagEl) tagEl.textContent = brandTag;
    } catch (e) {}
  }
  window.applyAdminBrandLogo = applyAdminBrandLogo;
  window.logout = function() {
    NanoStore.logout();
    toast('تم تسجيل الخروج');
    setTimeout(() => { location.href = 'admin-login.html'; }, 400);
  };

  // form submit fallback (لو موجود)
  const _lf = $('loginForm');
  if (_lf) {
    _lf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = ($('loginEmail') || {}).value || '';
      const pass = ($('loginPassword') || {}).value || '';
      if (await NanoStore.login(email.trim(), pass)) {
        showAdmin();
      } else {
        location.href = 'admin-login.html';
      }
    });
  }

  // ========== Sidebar / Pages ==========
  window.toggleSidebar = function(force) {
    const sb = $('sidebar'), ov = $('sidebarOverlay');
    const open = force == null ? !sb.classList.contains('open') : !!force;
    sb.classList.toggle('open', open);
    ov.classList.toggle('open', open);
  };

  const PAGE_TITLES = {
    dashboard:'لوحة المعلومات', reports:'تقرير المبيعات', orders:'الطلبات', drafts:'السلات المتروكة',
    returns: 'الاسترجاعات', maintenance:'طلبات الصيانة', consultations:'طلبات الاستشارة', warranty:'صفحة الضمان والصيانة',
    products:'المنتجات', categories:'الأقسام',
    coupons:'الكوبونات الذكية',
    testimonials:'آراء العملاء', hero:'القسم الرئيسي (الهيرو)',
    banners:'البانرات والاقتراحات',
    trust:'شريط الثقة', why:'قسم "ليه تقنيات الرشاقة والجمال"', ticker:'الإعلان والتيكر',
    cta:'بانر التواصل', footer:'الفوتر والسوشيال', 'customer-service':'نافذة خدمة العميل', settings:'الإعدادات العامة',
    payment: 'إعدادات الدفع', notify: 'إشعارات الطلبات الجديدة', email: 'إيميلات Brevo', invoice: 'شكل الفاتورة',
    backup: 'النسخ الاحتياطي', account:'الحساب وكلمة السر'
  };

  window.goPage = function(page) {
    qsa('.sidebar-link').forEach(l=>l.classList.toggle('active', l.dataset.page===page));
    qsa('.pane').forEach(p=>p.classList.toggle('active', p.dataset.pane===page));
    $('pageTitle').textContent = PAGE_TITLES[page] || 'لوحة التحكم';
    if (window.innerWidth < 980) toggleSidebar(false);

    if (page==='dashboard')   renderDashboard();
    if (page==='reports')     renderReports();
    if (page==='orders')      renderOrders();
    if (page==='drafts')      renderDrafts();
    if (page==='maintenance') renderMaintenance();
    if (page==='consultations') renderConsultations();
    if (page==='warranty')    loadWarrantyPage();
    if (page==='returns')     renderReturns();
    if (page==='customers')   renderCustomers();
    if (page==='products')    renderProducts();
    if (page==='categories')  renderCategoriesEditor();
    if (page==='coupons')     renderCoupons();
    if (page==='testimonials')renderTestiList();
    if (page==='hero')        loadHero();
    if (page==='banners')     loadCollections();
    if (page==='trust')       loadTrust();
    if (page==='why')         loadWhy();
    if (page==='ticker')      loadTicker();
    if (page==='cta')         loadCta();
    if (page==='footer')          loadFooter();
    if (page==='customer-service') loadCustomerService();
    if (page==='settings')         loadBrand();
    if (page==='payment')     loadPayment();
    if (page==='notify')      loadNotifyPage();
    if (page==='email')       loadEmailSettings();
    if (page==='invoice')     loadInvoiceTemplates();
    if (page==='backup')      loadBackup();
    if (page==='account')     loadAccount();
  };

  function openModal(id) { $(id).classList.add('active'); document.body.style.overflow='hidden'; }
  window.closeModal = function(id) { $(id).classList.remove('active'); document.body.style.overflow=''; };

  // ========== Image picker / Supabase upload ==========
  function compressImage(file, maxDim=1600, quality=0.85) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const r = Math.min(maxDim / width, maxDim / height);
            width  = Math.round(width  * r);
            height = Math.round(height * r);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width; canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0,0,width,height);
          ctx.drawImage(img, 0, 0, width, height);
          const isPng = /png/i.test(file.type) && file.size < 200*1024;
          resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function uploadImage(file, folder='misc') {
    if (window.RodySupabase && window.RodySupabase.isReady && window.RodySupabase.isReady()) {
      try {
        let dataUrl = null;
        try { dataUrl = await compressImage(file, 1600, 0.85); } catch(e){}
        if (dataUrl) return await window.RodySupabase.uploadDataUrl(dataUrl, folder);
        return await window.RodySupabase.uploadFile(file, folder);
      } catch (e) {
        console.warn('supabase upload failed, fallback to dataURL:', e);
      }
    }
    return await compressImage(file, 1024, 0.78);
  }

  function inferFolder(targetId) {
    if (!targetId) return 'misc';
    if (targetId.startsWith('hero_'))  return 'hero';
    if (targetId.startsWith('brand_')) return 'brand';
    if (targetId.startsWith('p_'))     return 'products';
    if (targetId.startsWith('col_'))   return 'banners';
    if (targetId.startsWith('cat_'))   return 'categories';
    return 'misc';
  }

  function updateImagePreview(targetId) {
    const url = (getVal(targetId) || '').trim();
    const prev = $('prev_' + targetId);
    if (!prev) return;
    if (url) prev.innerHTML = `<img src="${escapeHtml(url)}" alt="">`;
    else     prev.innerHTML = `<i class="fas fa-image"></i>`;
  }

  // 🔧 FIX: زرار رفع الصور — كان مش بيضغط في الموبايل
  // الحل: نستخدم EventDelegation على document بدل ربط حدث على كل input
  function bindFilePickers(root=document) {
    qsa('input[type="file"][data-target]', root).forEach(inp => {
      if (inp._bound) return;
      inp._bound = true;
      inp.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const targetId = inp.dataset.target;
        const target = $(targetId);
        toast('جاري رفع الصورة...', 'info');
        try {
          const url = await uploadImage(f, inferFolder(targetId));
          if (target) {
            target.value = url;
            // trigger input event for any binding
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
          updateImagePreview(targetId);
          toast('تم رفع الصورة ✓');
        } catch (err) {
          console.error('upload error:', err);
          toast('تعذّر رفع الصورة: ' + (err.message || ''), 'error');
        } finally {
          // امسح الـ value علشان لو رفعت نفس الصورة تاني يشتغل
          inp.value = '';
        }
      });
    });
    qsa('input[id^="hero_image_"], input[id^="brand_logo"], input[id^="p_image"], input[id^="col_image"], input[id^="cat_image"]', root).forEach(inp => {
      if (inp._boundUrl) return; inp._boundUrl = true;
      inp.addEventListener('input', () => updateImagePreview(inp.id));
    });
  }

  // ========== DASHBOARD ==========
  async function renderDashboard() {
    const grid = $('statsGrid');
    const products = NanoStore.getAllProducts();
    const cats = NanoStore.getCategories();
    const testis = NanoStore.getTestimonials();
    let orders = [];
    try { orders = await NanoStore.getAllOrders(); } catch (e) {}

    const totalSales = orders.filter(o => o.shipping_status === 'delivered').reduce((s,o) => s + (Number(o.total_amount)||Number(o.total)||0), 0);
    const newOrders = orders.filter(o => (o.shipping_status||'pending') === 'pending').length;
    const shippedOrders = orders.filter(o => ['processing','shipped'].includes(o.shipping_status)).length;

    const cards = [
      { icon: 'fa-receipt',     label: 'إجمالي الطلبات',  value: orders.length, color: '' },
      { icon: 'fa-clock',       label: 'قيد المراجعة',    value: newOrders, color: 'background:rgba(251,191,36,0.14);color:#b45309;' },
      { icon: 'fa-truck-fast',  label: 'جاري الشحن',      value: shippedOrders, color: 'background:rgba(96,165,250,0.14);color:#1e40af;' },
      { icon: 'fa-sack-dollar', label: 'إجمالي المبيعات', value: fmtMoney(totalSales), color: 'background:linear-gradient(135deg,var(--accent, #0F9BA8),var(--navy, #12284F));color:#fff;' },
      { icon: 'fa-box',         label: 'المنتجات',        value: products.length, color: '' },
      { icon: 'fa-th-large',    label: 'الأقسام',         value: cats.length, color: '' },
      { icon: 'fa-comments',    label: 'الآراء',          value: testis.length, color: '' }
    ];
    grid.innerHTML = cards.map(c => `
      <div class="stat-card">
        <div class="stat-icon" style="${c.color}"><i class="fas ${c.icon}"></i></div>
        <div><div class="stat-value">${c.value}</div><div class="stat-label">${c.label}</div></div>
      </div>`).join('');

    renderSalesChart(orders);
    renderLowStock(products);

    const recent = (orders || []).slice(0, 5);
    const wrap = $('recentOrders');
    if (!recent.length) {
      wrap.innerHTML = `<p style="color:var(--text-3);text-align:center;padding:20px;">مفيش طلبات لسّة</p>`;
    } else {
      wrap.innerHTML = `<table class="table">
        <thead><tr><th>رقم الطلب</th><th>الاسم</th><th>الإجمالي</th><th>الحالة</th><th>التاريخ</th></tr></thead>
        <tbody>${recent.map(o => `
          <tr style="cursor:pointer;" onclick="openOrderDetail(${jsArg(o.order_number)})">
            <td><b>${escapeHtml(o.order_number||'')}</b></td>
            <td>${escapeHtml(o.full_name||'')}</td>
            <td>${fmtMoney(o.total_amount||o.total||0)}</td>
            <td><span class="badge badge-${escapeHtml(o.shipping_status||'pending')}">${labelStatus(o.shipping_status)}</span></td>
            <td>${fmtDate(o.created_at)}</td>
          </tr>`).join('')}</tbody>
      </table>`;
    }

    const ordBadge = $('ordersBadge');
    if (ordBadge) {
      if (newOrders > 0) { ordBadge.style.display = 'inline-flex'; ordBadge.textContent = newOrders; }
      else { ordBadge.style.display = 'none'; }
    }
    const retBadge = $('returnsBadge');
    if (retBadge) {
      const pending = NanoStore.getReturns().filter(r => (r.status||'pending') === 'pending').length;
      if (pending > 0) { retBadge.style.display = 'inline-flex'; retBadge.textContent = pending; }
      else { retBadge.style.display = 'none'; }
    }
  }

  function renderSalesChart(orders) {
    const wrap = $('salesBars');
    if (!wrap) return;
    const days = 7;
    const today = new Date();
    const buckets = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setHours(0,0,0,0);
      d.setDate(d.getDate() - i);
      buckets.push({ date: d, key: d.toISOString().slice(0,10), total: 0, count: 0 });
    }
    (orders || []).forEach(o => {
      if (!o.created_at) return;
      const k = new Date(o.created_at).toISOString().slice(0,10);
      const b = buckets.find(x => x.key === k);
      if (b && o.shipping_status !== 'cancelled') {
        b.total += Number(o.total_amount || o.total) || 0;
        b.count += 1;
      }
    });
    const maxTotal = Math.max(1, ...buckets.map(b => b.total));
    wrap.innerHTML = buckets.map(b => `
      <div class="bar-chart-item" style="height: ${Math.max(4, (b.total/maxTotal) * 100)}%;">
        <div class="bar-tooltip">${b.total.toLocaleString('ar-EG')} ج.م • ${b.count} طلب</div>
      </div>`).join('');
    const lbl = $('salesBarsLabels');
    if (lbl) lbl.innerHTML = buckets.map(b => `<span>${b.date.toLocaleDateString('ar-EG', { weekday: 'short', day: 'numeric' })}</span>`).join('');
  }

  function totalProductStock(p) {
    if (p.made_to_order) return Infinity;
    if (Array.isArray(p.variants) && p.variants.length) {
      const tracked = p.variants.filter(v => v.stock != null);
      if (tracked.length === p.variants.length) {
        return tracked.reduce((s, v) => s + (Number(v.stock)||0), 0);
      }
    }
    return Number(p.stock) || 0;
  }

  function renderLowStock(products) {
    const wrap = $('lowStockList');
    if (!wrap) return;
    const low = products.filter(p => {
      if (p.active === false || p.made_to_order) return false;
      const s = totalProductStock(p);
      return s > 0 && s <= 5;
    });
    const out = products.filter(p => p.active !== false && !p.made_to_order && totalProductStock(p) === 0);
    const all = [...out, ...low];
    if (!all.length) {
      wrap.innerHTML = '<p style="text-align:center;color:var(--text-3);padding:14px 0;"><i class="fas fa-circle-check" style="color:#059669;"></i> كل المنتجات بمخزون كويس </p>';
      return;
    }
    wrap.innerHTML = all.slice(0, 8).map(p => {
      const s = totalProductStock(p);
      const id = p._docId || p.id;
      const eff = (Number(p.discount_percent)||0) > 0 ? Math.round((Number(p.price)||0) * (1 - Number(p.discount_percent)/100)) : Number(p.price)||0;
      const img = p.image_url || (Array.isArray(p.variants) && p.variants[0] && p.variants[0].image_url) || '';
      return `<div onclick="editProduct(${jsArg(id)})" style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;cursor:pointer;transition:0.2s;" onmouseover="this.style.background='rgba(var(--accent-rgb, 15,155,168), 0.06)'" onmouseout="this.style.background=''">
        ${img ? `<img src="${escapeHtml(img)}" style="width:42px;height:42px;object-fit:cover;border-radius:8px;">` : `<div style="width:42px;height:42px;background:rgba(var(--accent-rgb, 15,155,168), 0.14);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--brand-dark);"><i class="fas fa-bag-shopping"></i></div>`}
        <div style="flex:1;min-width:0;">
          <div style="font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
          <div style="font-size:0.82rem;color:var(--text-2);">السعر: ${fmtMoney(eff)}</div>
        </div>
        ${s === 0
          ? '<span class="stock-pill out"><i class="fas fa-circle-xmark"></i> نفدت</span>'
          : `<span class="stock-pill low"><i class="fas fa-bell"></i> آخر ${s}</span>`}
      </div>`;
    }).join('');
  }

  function labelStatus(s) {
    return ({pending:'قيد المراجعة', new:'قيد المراجعة', processing:'جاري التجهيز',shipped:'تم الشحن',delivered:'تم التسليم', returned:'تم الاسترجاع', cancelled:'ملغي'})[s] || 'قيد المراجعة';
  }
  function paymentMethodLabel(method, channel) {
    if (method === 'online_full') return `أونلاين (${channel === 'vodafone' ? 'فودافون' : channel === 'instapay' ? 'إنستاباي' : ''})`;
    if (method === 'cod_deposit') return `استلام + ديبوزت (${channel === 'vodafone' ? 'فودافون' : 'إنستاباي'})`;
    return 'الدفع عند الاستلام';
  }

  // ========== ORDERS ==========
  let _allOrders = [];
  // 👑 إندكس العملاء ورتبهم — يتبنى مرّة واحدة عند فتح الصفحة
  let _customersIndex = null;
  let _tierByKey = new Map();
  let _customerByOrderNum = new Map();
  function tierBadgeHtml(tier, compact) {
    if (!tier) return '';
    const style = `display:inline-flex;align-items:center;gap:4px;background:${tier.bg};color:${tier.text};border-radius:99px;font-size:${compact?'0.66rem':'0.74rem'};font-weight:800;padding:${compact?'2px 8px':'3px 10px'};white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.15);`;
    return `<span style="${style}" title="${tier.en}"><i class="fas ${tier.icon}"></i> ${tier.label}</span>`;
  }
  function getOrderTier(o) {
    if (!o) return null;
    if (_customerByOrderNum && o.order_number && _customerByOrderNum.has(o.order_number)) {
      const c = _customerByOrderNum.get(o.order_number);
      return c ? c.tier : null;
    }
    if (!_tierByKey || !_tierByKey.size) return null;
    const k = NanoStore._customerKey(o);
    const c = _tierByKey.get(k);
    return c ? c.tier : null;
  }
  function rebuildCustomerByOrderNum(customers) {
    _customerByOrderNum = new Map();
    if (!Array.isArray(customers)) return;
    for (const c of customers) {
      if (!c || !Array.isArray(c.orders)) continue;
      for (const o of c.orders) {
        if (o && o.order_number) _customerByOrderNum.set(o.order_number, c);
      }
    }
  }
  async function renderOrders() {
    const wrap = $('ordersList');
    wrap.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-3);"><i class="fas fa-spinner fa-spin" style="font-size:1.5rem;"></i><p style="margin-top:10px;">جاري التحميل...</p></div>`;
    try { _allOrders = await NanoStore.getAllOrders(); }
    catch (e) { _allOrders = []; }
    // 🔄 بناء إندكس رتب العملاء
    try {
      _customersIndex = await NanoStore.buildCustomersIndex();
      _tierByKey = new Map();
      for (const c of _customersIndex) _tierByKey.set(c.key, c);
      rebuildCustomerByOrderNum(_customersIndex);
    } catch(e) { _customersIndex = []; _tierByKey = new Map(); _customerByOrderNum = new Map(); }
    drawOrdersTable();
  }
  function drawOrdersTable() {
    const wrap = $('ordersList');
    const search = ($('ordersSearch').value||'').trim().toLowerCase();
    const status = $('ordersFilterStatus').value || '';
    let list = _allOrders.slice();
    if (status) list = list.filter(o => (o.shipping_status||'pending') === status);
    if (search) list = list.filter(o =>
      (o.order_number||'').toLowerCase().includes(search) ||
      (o.full_name||'').toLowerCase().includes(search) ||
      (o.phone||'').toLowerCase().includes(search) ||
      (o.product_name||'').toLowerCase().includes(search) ||
      (Array.isArray(o.items) && o.items.some(it => (it.product_name||it.name||'').toLowerCase().includes(search)))
    );
    if (!list.length) { wrap.innerHTML = `<p style="text-align:center;color:var(--text-3);padding:30px;">مفيش طلبات</p>`; return; }
    wrap.innerHTML = `<div class="orders-table-wrap" style="overflow-x:auto;"><table class="table">
      <thead><tr><th>#</th><th>الاسم</th><th>الموبايل</th><th>المنتجات</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead>
      <tbody>${list.map(o => {
        const isPaid = o.payment_status === 'paid';
        const items = Array.isArray(o.items) && o.items.length ? o.items : [{ product_name: o.product_name||'-', product_image: o.product_image||'', quantity: o.quantity||1, selected_color: '' }];
        const itemsHtml = `<div class="order-products-cell">${items.slice(0,3).map(it => `
          <div class="order-product-row">
            ${it.product_image ? `<img src="${escapeHtml(it.product_image)}" class="order-prod-thumb">` : `<div class="order-prod-thumb-ph"><i class="fas fa-bag-shopping"></i></div>`}
            <div class="order-prod-name" title="${escapeHtml(it.product_name||it.name||'')}">${escapeHtml(it.product_name||it.name||'-')}${it.selected_color||it.color?` <small style="color:var(--brand-dark);">(${escapeHtml(it.selected_color||it.color)})</small>`:''}</div>
            <div class="order-prod-qty">×${it.quantity || it.qty || 1}</div>
          </div>`).join('')}${items.length > 3 ? `<small style="color:var(--text-3);font-weight:700;">+${items.length-3} منتج آخر</small>` : ''}</div>`;
        // 🆕 شارة الإيصال
        const hasScreenshot = !!(o.payment_screenshot);
        const screenshotApproved = o.screenshot_status === 'approved';
        const screenshotRejected = o.screenshot_status === 'rejected';
        let screenshotBadge = '';
        if (hasScreenshot && !screenshotApproved && !screenshotRejected) {
          screenshotBadge = `<span class="screenshot-badge new-screenshot" title="العميل بعتت صورة التحويل — محتاجة مراجعة"><i class="fas fa-camera"></i> صورة تحويل</span>`;
        } else if (hasScreenshot && screenshotApproved) {
          screenshotBadge = `<span class="screenshot-badge approved" title="تم قبول صورة التحويل"><i class="fas fa-circle-check"></i> إيصال مقبول</span>`;
        } else if (hasScreenshot && screenshotRejected) {
          screenshotBadge = `<span class="screenshot-badge rejected" title="تم رفض صورة التحويل"><i class="fas fa-circle-xmark"></i> إيصال مرفوض</span>`;
        }
        const tier = getOrderTier(o);
        const tierBadge = tier ? tierBadgeHtml(tier, true) : '';
        return `<tr ${hasScreenshot && !screenshotApproved && !screenshotRejected ? 'class="row-has-screenshot"' : ''}>
          <td><b>${escapeHtml(o.order_number||'')}</b>${screenshotBadge ? `<div style="margin-top:4px;">${screenshotBadge}</div>` : ''}</td>
          <td>
            <div style="display:flex;flex-direction:column;gap:3px;align-items:flex-start;">
              <span>${escapeHtml(o.full_name||'')}</span>
              ${tierBadge}
            </div>
          </td>
          <td><a href="tel:${escapeHtml(o.phone||'')}" class="phone-pill"><i class="fas fa-phone"></i> ${escapeHtml(o.phone||'')}</a></td>
          <td>${itemsHtml}</td>
          <td><strong>${fmtMoney(o.total_amount||o.total||0)}</strong></td>
          <td>
            <div style="display:flex;flex-direction:column;gap:3px;">
              <span class="pay-method-pill">${escapeHtml(paymentMethodLabel(o.payment_method, o.payment_channel))}</span>
              <span class="pay-badge ${isPaid?'paid':'pending'}">${isPaid?'<i class="fas fa-circle-check"></i> مدفوع':'<i class="fas fa-clock"></i> غير مدفوع'}</span>
            </div>
          </td>
          <td><span class="badge badge-${escapeHtml(o.shipping_status||'pending')}">${labelStatus(o.shipping_status)}</span></td>
          <td style="font-size:0.82rem;color:var(--text-3);">${fmtDate(o.created_at)}</td>
          <td>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" onclick="openStatusQuick(${jsArg(o._docId||o.order_number)})" title="تحديث الحالة"><i class="fas fa-pen-to-square"></i></button>
              <button class="btn btn-ghost btn-sm" onclick="openOrderDetail(${jsArg(o.order_number)})" title="تفاصيل"><i class="fas fa-eye"></i></button>
              <button class="btn btn-ghost btn-sm" onclick="openInvoice(${jsArg(o._docId||o.order_number)})" title="فاتورة"><i class="fas fa-file-invoice"></i></button>
              <button class="btn btn-danger btn-sm" onclick="deleteOrderConfirm(${jsArg(o._docId||o.order_number)})" title="حذف"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }
  $('ordersSearch').addEventListener('input', drawOrdersTable);
  $('ordersFilterStatus').addEventListener('change', drawOrdersTable);

  // ===========================================================
  // 👑 صفحة العملاء والرتب (Loyalty Tiers) — منقولة من AMIRA
  // ===========================================================
  let _allCustomers = [];
  window.renderCustomers = renderCustomers;
  async function renderCustomers() {
    const wrap = $('customersList');
    const stats = $('customersTierStats');
    if (!wrap) return;
    wrap.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-3);"><i class="fas fa-spinner fa-spin" style="font-size:1.5rem;"></i><p style="margin-top:10px;">جاري بناء إندكس العملاء...</p></div>`;
    let buildError = null;
    try {
      // 🔄 إلزامي: نفرغ الـ cache علشان يتبنى من الأول بأحدث الأوردرات
      try { NanoStore.invalidateTiersCache && NanoStore.invalidateTiersCache(); } catch(_) {}
      _allCustomers = await NanoStore.buildCustomersIndex();
      if (!Array.isArray(_allCustomers)) _allCustomers = [];
      _tierByKey = new Map();
      for (const c of _allCustomers) _tierByKey.set(c.key, c);
      rebuildCustomerByOrderNum(_allCustomers);
    } catch (e) {
      console.error('[renderCustomers] build error:', e);
      buildError = e;
      _allCustomers = [];
    }

    // 🆕 لو حصل error عرّفه للأدمن بدل ما الـ spinner يفضل للأبد
    if (buildError) {
      wrap.innerHTML = `<div style="text-align:center;padding:30px;color:#b91c1c;background:rgba(254,226,226,0.5);border-radius:12px;border:1px solid #fecaca;">
        <i class="fas fa-triangle-exclamation" style="font-size:1.8rem;margin-bottom:10px;"></i>
        <p style="font-weight:800;margin-bottom:6px;">تعذّر تحميل العملاء</p>
        <p style="font-size:0.86rem;">${escapeHtml(buildError.message || 'Unknown error')}</p>
        <button class="btn btn-primary btn-sm" onclick="renderCustomers()" style="margin-top:10px;"><i class="fas fa-rotate"></i> إعادة المحاولة</button>
      </div>`;
      if (stats) stats.innerHTML = '';
      return;
    }

    // إحصائيات الرتب (عدادات أعلى الصفحة)
    const counts = { platinum: 0, gold: 0, verified: 0, new: 0 };
    const totals = { platinum: 0, gold: 0, verified: 0, new: 0 };
    for (const c of _allCustomers) {
      counts[c.tier.key] = (counts[c.tier.key] || 0) + 1;
      totals[c.tier.key] = (totals[c.tier.key] || 0) + c.totalAmount;
    }
    const statCards = [
      { k: 'platinum', label: 'VIP بلاتينيوم', icon: 'fa-crown', color: '#7c3aed', bg: 'linear-gradient(135deg,rgba(168,139,250,0.15),rgba(124,58,237,0.08))' },
      { k: 'gold',     label: 'VIP ذهبي',     icon: 'fa-star',  color: '#b8860b', bg: 'linear-gradient(135deg,rgba(253,230,138,0.30),rgba(184,134,11,0.10))' },
      { k: 'verified', label: 'عميل موثّق', icon: 'fa-circle-check', color: '#047857', bg: 'linear-gradient(135deg,rgba(16,185,129,0.15),rgba(4,120,87,0.08))' },
      { k: 'new',      label: 'عميل جديد', icon: 'fa-seedling', color: 'var(--accent, #0F9BA8)', bg: 'linear-gradient(135deg,rgba(var(--light-rgb, 244,248,250), 0.50),rgba(var(--accent-rgb, 15,155,168), 0.12))' }
    ];
    if (stats) {
      stats.innerHTML = statCards.map(s => `
        <div style="background:${s.bg};border:2px solid ${s.color}30;border-radius:14px;padding:14px;">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
            <div style="width:38px;height:38px;border-radius:10px;background:${s.color}20;color:${s.color};display:flex;align-items:center;justify-content:center;font-size:1.1rem;"><i class="fas ${s.icon}"></i></div>
            <div style="font-weight:800;color:${s.color};font-size:0.92rem;">${s.label}</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:flex-end;">
            <div>
              <div style="font-size:1.6rem;font-weight:900;color:${s.color};">${counts[s.k]||0}</div>
              <div style="font-size:0.72rem;color:var(--text-3);font-weight:700;">عميل</div>
            </div>
            <div style="text-align:left;">
              <div style="font-size:0.95rem;font-weight:800;color:var(--text);">${fmtMoney(totals[s.k]||0)}</div>
              <div style="font-size:0.70rem;color:var(--text-3);font-weight:700;">إجمالي إنفاق</div>
            </div>
          </div>
        </div>
      `).join('');
    }

    drawCustomersTable();
  }

  function drawCustomersTable() {
    const wrap = $('customersList');
    if (!wrap) return;
    const search = (($('customersSearch')||{}).value || '').trim().toLowerCase();
    const tierFilter = (($('customersFilterTier')||{}).value) || '';
    let list = _allCustomers.slice();
    if (tierFilter) list = list.filter(c => c.tier.key === tierFilter);
    if (search) list = list.filter(c =>
      (c.name||'').toLowerCase().includes(search) ||
      (c.phone||'').toLowerCase().includes(search) ||
      (c.email||'').toLowerCase().includes(search) ||
      (c.city||'').toLowerCase().includes(search)
    );
    if (!list.length) {
      const totalCount = (_allCustomers || []).length;
      const noOrders = totalCount === 0;
      const msg = noOrders
        ? '<i class="fas fa-users" style="font-size:1.8rem;margin-bottom:10px;color:var(--brand-dark);"></i><br><strong>لسه مفيش عملاء مسجلين</strong><br><span style="font-size:0.86rem;">أول ما تجيلك أوردرات، العملاء هيظهروا هنا تلقائياً مع رتبهم</span>'
        : '<i class="fas fa-user-slash" style="font-size:1.8rem;margin-bottom:10px;"></i><br>مفيش عميلات مطابقات للبحث';
      wrap.innerHTML = `<p style="text-align:center;color:var(--text-3);padding:40px;">${msg}</p>`;
      return;
    }
    wrap.innerHTML = `<div class="orders-table-wrap" style="overflow-x:auto;"><table class="table">
      <thead><tr>
        <th>العميل</th><th>الرتبة</th><th>التليفون</th><th>الإيميل</th>
        <th>الأوردرات</th><th>إجمالي الإنفاق</th><th>مستلم</th>
        <th>أول أوردر</th><th>آخر أوردر</th><th></th>
      </tr></thead>
      <tbody>${list.map(c => {
        const wa = c.phone ? `https://wa.me/${String(c.phone).replace(/\D/g,'')}` : '';
        return `<tr>
          <td>
            <div style="display:flex;flex-direction:column;gap:2px;">
              <strong>${escapeHtml(c.name||'—')}</strong>
              <small style="color:var(--text-3);">${escapeHtml((c.city||'') + (c.state ? ' · '+c.state : ''))}</small>
            </div>
          </td>
          <td>${tierBadgeHtml(c.tier, false)}</td>
          <td>
            ${c.phone ? `<a href="tel:${escapeHtml(c.phone)}" class="phone-pill" style="font-size:0.78rem;"><i class="fas fa-phone"></i> ${escapeHtml(c.phone)}</a>` : '—'}
            ${wa ? ` <a href="${wa}" target="_blank" title="واتساب" style="color:#25D366;margin-right:4px;"><i class="fab fa-whatsapp"></i></a>` : ''}
          </td>
          <td style="font-size:0.82rem;direction:ltr;text-align:left;">${c.email ? escapeHtml(c.email) : '—'}</td>
          <td><span class="badge" style="background:rgba(var(--accent-rgb, 15,155,168), 0.18);color:var(--brand-dark);font-weight:800;">${c.count} أوردر</span></td>
          <td><strong style="color:#059669;">${fmtMoney(c.totalAmount)}</strong></td>
          <td><span style="color:var(--brand-dark);font-weight:800;">${c.deliveredCount}</span></td>
          <td style="font-size:0.78rem;color:var(--text-3);">${fmtDate(c.firstOrder)}</td>
          <td style="font-size:0.78rem;color:var(--text-3);">${fmtDate(c.lastOrder)}</td>
          <td>
            <button class="btn btn-primary btn-sm" onclick="openCustomerDetail(${jsArg(c.key)})" title="تفاصيل"><i class="fas fa-eye"></i></button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  // مراقبة تغييرات البحث/الفلتر
  document.addEventListener('DOMContentLoaded', () => {
    const cs = document.getElementById('customersSearch');
    const cft = document.getElementById('customersFilterTier');
    if (cs) cs.addEventListener('input', drawCustomersTable);
    if (cft) cft.addEventListener('change', drawCustomersTable);
  });

  // فتح تفاصيل  عميل (modal يعرض كل أوردراتها)
  window.openCustomerDetail = function(key) {
    const c = _allCustomers.find(x => x.key === key);
    if (!c) return;
    const tier = c.tier;
    const wa = c.phone ? `https://wa.me/${String(c.phone).replace(/\D/g,'')}` : '';
    const html = `
      <div class="detail-sheet-header">
        <div class="detail-sheet-title">
          <h3><i class="fas fa-user" style="color:${tier.color};"></i> ${escapeHtml(c.name||'عميل')}</h3>
          <div class="detail-sheet-sub">عميل منذ ${fmtDate(c.firstOrder)}</div>
        </div>
        ${tierBadgeHtml(tier, false)}
      </div>

      <div class="form-card" style="background:#fff;border:2px solid ${tier.color};margin-bottom:14px;padding:14px;border-radius:14px;">
        <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
          <div style="width:64px;height:64px;border-radius:16px;background:${tier.bg};color:${tier.text};display:flex;align-items:center;justify-content:center;font-size:1.9rem;"><i class="fas ${tier.icon}"></i></div>
          <div style="flex:1;min-width:200px;">
            <div style="font-size:1.15rem;font-weight:900;color:${tier.color};">${tier.label}</div>
            <div style="font-size:0.85rem;color:var(--text-2);font-weight:700;">${tier.en} · Loyalty Tier</div>
          </div>
          <div style="display:flex;gap:20px;flex-wrap:wrap;">
            <div style="text-align:center;"><div style="font-size:1.5rem;font-weight:900;color:var(--brand-dark);">${c.count}</div><div style="font-size:0.72rem;color:var(--text-3);font-weight:700;">أوردرات</div></div>
            <div style="text-align:center;"><div style="font-size:1.5rem;font-weight:900;color:#059669;">${fmtMoney(c.totalAmount)}</div><div style="font-size:0.72rem;color:var(--text-3);font-weight:700;">إجمالي</div></div>
            <div style="text-align:center;"><div style="font-size:1.5rem;font-weight:900;color:var(--brand-dark);">${c.deliveredCount}</div><div style="font-size:0.72rem;color:var(--text-3);font-weight:700;">مستلم</div></div>
          </div>
        </div>
      </div>

      <div class="detail-grid">
        <div class="detail-card"><div class="detail-label"><i class="fas fa-phone"></i> التليفون</div><div class="detail-value" style="direction:ltr;text-align:left;">${c.phone ? `<a href="tel:${escapeHtml(c.phone)}">${escapeHtml(c.phone)}</a>` : '—'}</div></div>
        <div class="detail-card"><div class="detail-label"><i class="fas fa-envelope"></i> الإيميل</div><div class="detail-value" style="direction:ltr;text-align:left;">${c.email ? escapeHtml(c.email) : '—'}</div></div>
        <div class="detail-card"><div class="detail-label"><i class="fas fa-city"></i> المدينة</div><div class="detail-value">${escapeHtml(c.city||'—')} ${c.state?` · ${escapeHtml(c.state)}`:''}</div></div>
        <div class="detail-card" style="grid-column:1/-1;"><div class="detail-label"><i class="fas fa-location-dot"></i> العنوان</div><div class="detail-value">${escapeHtml(c.address||'—')}</div></div>
      </div>

      ${c.aliases && (c.aliases.names.length>1 || c.aliases.phones.length>1 || c.aliases.emails.length>1 || c.aliases.addresses.length>1) ? `
      <div class="form-card" style="margin-top:14px;background:linear-gradient(135deg,rgba(var(--brand-rgb, 18,40,79), 0.06),rgba(var(--accent-rgb, 15,155,168), 0.04));border:1px solid rgba(var(--brand-rgb, 18,40,79), 0.25);padding:14px;border-radius:12px;">
        <h3 style="margin-top:0;color:#6b21a8;font-size:1rem;"><i class="fas fa-fingerprint"></i> بيانات متعددة لنفس العميل (دمج ذكي)</h3>
        <p style="font-size:0.84rem;color:var(--text-2);margin:0 0 10px;">دمجنا الأوردرات دي لنفس العميل لأنهم بيتشاركوا في فون/إيميل/عنوان واحد على الأقل.</p>
        ${c.aliases.names.length > 1 ? `<div style="margin-bottom:8px;"><strong style="color:#6b21a8;font-size:0.86rem;"><i class="fas fa-user-tag"></i> أسماء متبادلة (${c.aliases.names.length}):</strong> ${c.aliases.names.map(n => `<span style="display:inline-block;background:#fff;border:1px solid rgba(var(--brand-rgb, 18,40,79), 0.3);padding:3px 9px;border-radius:99px;font-size:0.78rem;margin:2px;">${escapeHtml(n)}</span>`).join('')}</div>` : ''}
        ${c.aliases.phones.length > 1 ? `<div style="margin-bottom:8px;"><strong style="color:#6b21a8;font-size:0.86rem;"><i class="fas fa-phone"></i> أرقام متعددة (${c.aliases.phones.length}):</strong> ${c.aliases.phones.map(p => `<span style="display:inline-block;background:#fff;border:1px solid rgba(var(--brand-rgb, 18,40,79), 0.3);padding:3px 9px;border-radius:99px;font-size:0.78rem;margin:2px;direction:ltr;">${escapeHtml(p)}</span>`).join('')}</div>` : ''}
        ${c.aliases.emails.length > 1 ? `<div style="margin-bottom:8px;"><strong style="color:#6b21a8;font-size:0.86rem;"><i class="fas fa-envelope"></i> إيميلات (${c.aliases.emails.length}):</strong> ${c.aliases.emails.map(e => `<span style="display:inline-block;background:#fff;border:1px solid rgba(var(--brand-rgb, 18,40,79), 0.3);padding:3px 9px;border-radius:99px;font-size:0.78rem;margin:2px;direction:ltr;">${escapeHtml(e)}</span>`).join('')}</div>` : ''}
        ${c.aliases.addresses.length > 1 ? `<div><strong style="color:#6b21a8;font-size:0.86rem;"><i class="fas fa-location-dot"></i> عناوين متعددة (${c.aliases.addresses.length}):</strong> ${c.aliases.addresses.map(a => `<div style="background:#fff;border:1px solid rgba(var(--brand-rgb, 18,40,79), 0.3);padding:6px 10px;border-radius:8px;font-size:0.82rem;margin:4px 0;">${escapeHtml(a)}</div>`).join('')}</div>` : ''}
      </div>` : ''}

      ${wa ? `<div style="margin-top:14px;"><a href="${wa}" target="_blank" style="display:inline-flex;align-items:center;gap:8px;background:#25D366;color:#fff;padding:10px 16px;border-radius:10px;font-weight:800;text-decoration:none;"><i class="fab fa-whatsapp"></i> تواصل على الواتساب</a></div>` : ''}

      <hr style="margin:18px 0;border:none;border-top:1px dashed var(--border);">
      <h3 style="margin-bottom:12px;color:var(--brand-dark);font-size:1rem;"><i class="fas fa-list"></i> كل أوردرات العميل (${c.orders.length})</h3>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${c.orders.map(o => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:#fff;border:1px solid var(--border);border-radius:10px;flex-wrap:wrap;gap:10px;">
            <div>
              <strong style="color:var(--brand-dark);">${escapeHtml(o.order_number||'')}</strong>
              <span style="color:var(--text-3);font-size:0.82rem;margin-right:6px;">${fmtDate(o.created_at)}</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="badge badge-${escapeHtml(o.shipping_status||'pending')}">${labelStatus(o.shipping_status)}</span>
              <strong style="color:#059669;">${fmtMoney(o.total_amount||o.total||0)}</strong>
              <button class="btn btn-ghost btn-sm" onclick="closeModal('orderModal');openOrderDetail(${jsArg(o.order_number)})"><i class="fas fa-eye"></i></button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    const body = $('orderModalBody');
    const title = $('orderModalTitle');
    if (body) body.innerHTML = html;
    if (title) title.textContent = 'تفاصيل العميل';
    openModal('orderModal');
  };

  // تصدير العملاء CSV
  window.exportCustomersCSV = function() {
    if (!_allCustomers.length) { toast('مفيش عميلات للتصدير'); return; }
    const headers = ['Tier','Name','Phone','Email','City','State','Address','Orders Count','Total Spent','Delivered','First Order','Last Order'];
    const rows = _allCustomers.map(c => [
      c.tier.en, c.name, c.phone, c.email, c.city, c.state,
      (c.address||'').replace(/[\n,]/g,' '),
      c.count, c.totalAmount, c.deliveredCount,
      c.firstOrder ? new Date(c.firstOrder).toLocaleDateString('en-US') : '',
      c.lastOrder ? new Date(c.lastOrder).toLocaleDateString('en-US') : ''
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(v => `"${String(v||'').replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `customers-tiers-${new Date().toISOString().slice(0,10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast('✅ تم تصدير العملاء');
  };

  window.exportOrdersExcel = function() {
    if (!_allOrders.length) { toast('مفيش طلبات للتصدير'); return; }
    const headers = ['رقم الطلب','الاسم','الموبايل','المحافظة','المدينة','العنوان','الإيميل','الإجمالي','طريقة الدفع','حالة الدفع','حالة الشحن','التاريخ'];
    const rows = _allOrders.map(o => [
      o.order_number, o.full_name, o.phone, o.governorate||o.region, o.city, (o.address||'').replace(/[\n,]/g,' '),
      o.email || '', o.total_amount || o.total || 0, paymentMethodLabel(o.payment_method, o.payment_channel),
      o.payment_status || 'pending', labelStatus(o.shipping_status), new Date(o.created_at).toLocaleString('ar-EG')
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(v => `"${String(v||'').replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `orders-${new Date().toISOString().slice(0,10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast('✅ تم تصدير الطلبات');
  };

  // ===========================================================
  // 📸 عرض صورة التحويل + أزرار قبول / رفض (Screenshot Review)
  // ===========================================================
  function renderScreenshotReview(o) {
    if (!o) return '';
    // لو الطلب COD (دفع عند الاستلام) ومفيش تحويل، مانعرضش الصندوق خالص
    const isCodOnly = o.payment_method === 'cod';
    const hasScreenshot = !!o.payment_screenshot;
    if (isCodOnly && !hasScreenshot) return '';

    const status = o.screenshot_status || (hasScreenshot ? 'pending_review' : 'awaiting_upload');
    const uploadedAt = o.payment_screenshot_at ? fmtDate(o.payment_screenshot_at) : '';

    if (!hasScreenshot) {
      return `
        <div class="form-card screenshot-review-box" style="margin-bottom:14px;background:linear-gradient(135deg,rgba(245,158,11,0.10),rgba(217,119,6,0.05));border:2px dashed #f59e0b;">
          <h3 style="margin-top:0;color:#92400e;"><i class="fas fa-camera"></i> صورة الإيصال (Screenshot)</h3>
          <p style="color:#78350f;margin:0;"><i class="fas fa-hourglass-half"></i> العميل لسة مرفعتش صورة الإيصال — بتستنى العميل ترفعها من صفحة تتبع الأوردر.</p>
        </div>`;
    }

    const url = (function (u) { u = String(u || ''); return /^(https:\/\/|data:image\/(png|jpe?g|webp);base64,)/i.test(u) ? u : ''; })(o.payment_screenshot);
    const docId = o._docId || o.order_number;
    let statusBlock = '';
    let actionsBlock = '';
    if (status === 'approved') {
      statusBlock = `<div class="screenshot-status approved"><i class="fas fa-circle-check"></i> تم قبول صورة الإيصال — الطلب مدفوع ✅ ${o.screenshot_reviewed_at ? '· '+fmtDate(o.screenshot_reviewed_at) : ''}</div>`;
      actionsBlock = `
        <button class="btn btn-ghost btn-sm" onclick="rejectScreenshot(${jsArg(docId)})"><i class="fas fa-rotate-left"></i> إلغاء القبول (رفض)</button>`;
    } else if (status === 'rejected') {
      statusBlock = `<div class="screenshot-status rejected"><i class="fas fa-circle-xmark"></i> تم رفض صورة الإيصال — الأوردر ملغي ❌ ${o.screenshot_reviewed_at ? '· '+fmtDate(o.screenshot_reviewed_at) : ''}</div>`;
      actionsBlock = `
        <button class="btn btn-primary btn-sm" onclick="approveScreenshot(${jsArg(docId)})"><i class="fas fa-check"></i> قبول بدل الرفض</button>`;
    } else {
      statusBlock = `<div class="screenshot-status pending"><i class="fas fa-hourglass-half"></i> بانتظار المراجعة — راجع صورة الإيصال تحت${uploadedAt ? ' · اترفعت: '+uploadedAt : ''}</div>`;
      actionsBlock = `
        <button class="btn btn-primary btn-sm" style="background:linear-gradient(135deg,#10b981,#059669);color:#fff;border:none;" onclick="approveScreenshot(${jsArg(docId)})"><i class="fas fa-circle-check"></i> قبول الإيصال (الطلب يتحول لمدفوع)</button>
        <button class="btn btn-danger btn-sm" onclick="rejectScreenshot(${jsArg(docId)})"><i class="fas fa-circle-xmark"></i> رفض الإيصال (الطلب يتحول لملغي)</button>`;
    }

    return `
      <div class="form-card screenshot-review-box ${status}" style="margin-bottom:14px;">
        <h3 style="margin-top:0;"><i class="fas fa-camera"></i> صورة الإيصال (Payment Screenshot)</h3>
        ${statusBlock}
        <div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap;margin-top:12px;">
          <a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="flex:0 0 auto;">
            <img src="${escapeHtml(url)}" alt="Payment Screenshot" style="max-width:280px;max-height:380px;border-radius:12px;border:2px solid var(--accent-warm, #3FB8C2);background:#fff;cursor:zoom-in;box-shadow:0 8px 22px rgba(0,0,0,0.18);">
          </a>
          <div style="flex:1;min-width:220px;">
            <div style="font-size:0.86rem;color:var(--text-2);margin-bottom:10px;">
              <i class="fas fa-circle-info"></i> راجع الصورة وتأكد إن التحويل تم بالفعل بالمبلغ الصحيح (${fmtMoney(o.deposit_amount || o.total_amount || 0)}).
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${actionsBlock}
              <a href="${escapeHtml(url)}" download target="_blank" class="btn btn-ghost btn-sm"><i class="fas fa-download"></i> تحميل الصورة</a>
            </div>
          </div>
        </div>
      </div>`;
  }

  // ✅ قبول صورة الإيصال — الطلب يتحول لمدفوع فوراً
  window.approveScreenshot = async function(id) {
    if (!id) return;
    if (!confirm('تأكيد قبول صورة الإيصال؟ الأوردر هيتحول لمدفوع فوراً.')) return;
    const updates = {
      screenshot_status: 'approved',
      screenshot_reviewed_at: new Date().toISOString(),
      payment_status: 'paid',
      paid_at: new Date().toISOString()
    };
    try { await NanoStore.updateOrderStatus(id, updates); toast('✅ تم قبول الإيصال — الأوردر دلوقتي مدفوع'); }
    catch (e) { toast(errMsg(e, 'فشل التحديث'), 'error'); return; }
    closeModal('orderModal');
    renderOrders();
  };

  // ❌ رفض صورة الإيصال — الأوردر يتحول لملغي
  window.rejectScreenshot = async function(id) {
    if (!id) return;
    if (!confirm('تأكيد رفض صورة الإيصال؟ الأوردر هيتحول لملغي.')) return;
    const updates = {
      screenshot_status: 'rejected',
      screenshot_reviewed_at: new Date().toISOString(),
      shipping_status: 'cancelled',
      cancelled_at: new Date().toISOString()
    };
    try { await NanoStore.updateOrderStatus(id, updates); toast('❌ تم رفض الإيصال — الأوردر ملغي'); }
    catch (e) { toast(errMsg(e, 'فشل التحديث'), 'error'); return; }
    closeModal('orderModal');
    renderOrders();
  };

  // 🆕 ORDER DETAIL — تفاصيل كاملة + الفاتورة + تحديث الحالة + الحذف
  window.openOrderDetail = function(orderNumber) {
    const o = _allOrders.find(x => x.order_number === orderNumber);
    if (!o) return;
    const items = Array.isArray(o.items) && o.items.length ? o.items : [{ product_name: o.product_name||'-', quantity: o.quantity||1, unit_price: o.unit_price||0, line_total: (Number(o.unit_price)||0)*(Number(o.quantity)||1), product_image: o.product_image||'' }];
    const itemsHtml = items.map(it => `
      <div style="display:flex;gap:14px;align-items:center;padding:14px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:rgba(255,255,255,0.7);">
        ${it.product_image ? `<img src="${escapeHtml(it.product_image)}" style="width:80px;height:80px;object-fit:cover;border-radius:10px;border:2px solid var(--bambi-strong);background:#fff;flex:0 0 auto;">` : `<div style="width:80px;height:80px;background:rgba(var(--accent-rgb, 15,155,168), 0.14);border-radius:10px;display:flex;align-items:center;justify-content:center;color:var(--brand-dark);font-size:1.6rem;flex:0 0 auto;"><i class="fas fa-bag-shopping"></i></div>`}
        <div style="flex:1;min-width:0;">
          <div style="font-weight:800;font-size:0.98rem;margin-bottom:4px;">${escapeHtml(it.product_name||it.name||'-')}${it.selected_color||it.color?` <span style="background:rgba(var(--accent-rgb, 15,155,168), 0.18);color:var(--brand-dark);padding:2px 8px;border-radius:6px;font-size:0.78rem;">${escapeHtml(it.selected_color||it.color)}</span>`:''}${it.made_to_order?' <span style="background:rgba(var(--brand-rgb, 18,40,79), 0.18);color:#6b21a8;padding:2px 8px;border-radius:6px;font-size:0.74rem;font-weight:800;">[بالحجز]</span>':''}</div>
          <div style="color:var(--text-2);font-size:0.86rem;">
            الكمية ${it.quantity||it.qty||1} × ${fmtMoney(it.unit_price||it.price||0)}
            ${it.discount_percent ? `<span style="background:#fee2e2;color:#dc2626;padding:1px 6px;border-radius:6px;font-size:0.74rem;font-weight:800;margin-right:4px;">-${it.discount_percent}%</span>` : ''}
          </div>
        </div>
        <div style="font-weight:900;color:var(--bambi-strong);font-size:1.05rem;">${fmtMoney((it.line_total) || ((it.unit_price||it.price)*(it.quantity||it.qty)))}</div>
      </div>`).join('');

    const isPaid = o.payment_status === 'paid';
    const wa = o.phone ? `https://wa.me/2${String(o.phone).replace(/\D/g, '')}` : '';
    $('orderModalBody').innerHTML = `
      <div class="detail-sheet-header">
        <div class="detail-sheet-title">
          <h3><i class="fas fa-receipt" style="color:var(--bambi-strong);"></i> طلب — ${escapeHtml(o.order_number)}</h3>
          <div class="detail-sheet-sub">تاريخ الإنشاء: ${fmtDate(o.created_at)}</div>
        </div>
        <span class="badge badge-${escapeHtml(o.shipping_status||'pending')}">${labelStatus(o.shipping_status)}</span>
      </div>

      ${renderScreenshotReview(o)}

      <div class="form-card" style="margin-bottom:14px;">
        <h3 style="margin-top:0;"><i class="fas fa-list"></i> المنتجات (${items.length})</h3>
        ${itemsHtml}
      </div>

      <div class="form-card" style="margin-bottom:14px;">
        <h3 style="margin-top:0;color:var(--bambi-strong);"><i class="fas fa-credit-card"></i> الدفع</h3>
        <div class="detail-grid">
          <div class="detail-card"><div class="detail-label">طريقة الدفع</div><div class="detail-value">${escapeHtml(paymentMethodLabel(o.payment_method, o.payment_channel))}</div></div>
          <div class="detail-card"><div class="detail-label">حالة الدفع</div><div class="detail-value"><span class="pay-badge ${isPaid?'paid':'pending'}">${isPaid?'<i class="fas fa-circle-check"></i> مدفوع':'<i class="fas fa-clock"></i> غير مدفوع'}</span></div></div>
          ${o.deposit_amount ? `<div class="detail-card"><div class="detail-label">قيمة الديبوزت</div><div class="detail-value">${fmtMoney(o.deposit_amount)}</div></div>` : ''}
          ${o.deposit_amount ? `<div class="detail-card"><div class="detail-label">الباقي عند الاستلام</div><div class="detail-value">${fmtMoney((o.total_amount||0) - (o.deposit_amount||0))}</div></div>` : ''}
          ${o.promo_code ? `<div class="detail-card"><div class="detail-label">كوبون مستخدم</div><div class="detail-value">${escapeHtml(o.promo_code)}</div></div>` : ''}
        </div>
        ${wa ? `<div style="margin-top:12px;"><a href="${wa}" target="_blank" style="display:inline-flex;align-items:center;gap:8px;background:#25D366;color:#fff;padding:10px 16px;border-radius:10px;font-weight:800;text-decoration:none;"><i class="fab fa-whatsapp"></i> فتح واتساب العميل</a></div>` : ''}
      </div>

      <div class="detail-grid">
        <div class="detail-card"><div class="detail-label">الاسم</div><div class="detail-value">${escapeHtml(o.full_name||'')}</div></div>
        <div class="detail-card"><div class="detail-label">الموبايل</div><div class="detail-value"><a href="tel:${escapeHtml(o.phone||'')}">${escapeHtml(o.phone||'')}</a></div></div>
        <div class="detail-card"><div class="detail-label">رقم احتياطي</div><div class="detail-value">${o.backup_phone ? escapeHtml(o.backup_phone) : '—'}</div></div>
        <div class="detail-card"><div class="detail-label">الإيميل</div><div class="detail-value">${o.email ? escapeHtml(o.email) : '—'}</div></div>
        <div class="detail-card" style="background:linear-gradient(135deg,rgba(var(--brand-rgb, 18,40,79), 0.10),rgba(var(--accent-rgb, 15,155,168), 0.06));border:2px solid var(--navy, #12284F);">
          <div class="detail-label" style="color:#6b21a8;font-weight:800;"><i class="fas fa-key"></i> كلمة سر التتبع</div>
          <div class="detail-value" style="color:#6b21a8;font-weight:900;letter-spacing:4px;font-size:1.1rem;">${escapeHtml(o.order_password||'-')}</div>
        </div>
        <div class="detail-card"><div class="detail-label">المحافظة</div><div class="detail-value">${escapeHtml(o.governorate||o.region||'')}</div></div>
        <div class="detail-card"><div class="detail-label">المدينة</div><div class="detail-value">${escapeHtml(o.city||'')}</div></div>
        <div class="detail-card" style="grid-column:1/-1;"><div class="detail-label">العنوان</div><div class="detail-value">${escapeHtml(o.address||'')}${o.address_notes||o.notes ? `<div style='margin-top:6px;color:var(--text-2);font-size:0.9rem;'>ملاحظات: ${escapeHtml(o.address_notes||o.notes)}</div>` : ''}</div></div>
      </div>

      <div class="info-stack detail-card" style="margin-top:14px;">
        <div class="info-line"><span class="label">المجموع الفرعي</span><span class="value">${fmtMoney(o.subtotal||o.sub_total||0)}</span></div>
        ${o.discount_amount ? `<div class="info-line" style="color:#b91c1c;"><span class="label">الخصم</span><span class="value">- ${fmtMoney(o.discount_amount)}</span></div>` : ''}
        <div class="info-line"><span class="label">الشحن</span><span class="value">${fmtMoney(o.shipping_cost||o.shipping||0)}</span></div>
        ${o.deposit_amount ? `<div class="info-line" style="color:var(--brand-dark);"><span class="label">الديبوزت المطلوب</span><span class="value">${fmtMoney(o.deposit_amount)}</span></div>` : ''}
        <div class="info-line"><span class="label" style="font-weight:900;">الإجمالي النهائي</span><span class="value" style="color:var(--bambi-strong);font-weight:900;">${fmtMoney(o.total_amount||o.total||0)}</span></div>
      </div>

      <hr style="margin:18px 0;border:none;border-top:1px dashed var(--border);">
      <h3 style="margin-bottom:10px;color:var(--bambi-deep);"><i class="fas fa-pen-to-square"></i> تحديث الحالة</h3>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">حالة الشحن</label>
          <select id="modalShippingStatus" class="form-select">
            <option value="pending" ${(o.shipping_status||'pending')==='pending'?'selected':''}>قيد المراجعة</option>
            <option value="processing" ${o.shipping_status==='processing'?'selected':''}>جاري التجهيز</option>
            <option value="shipped" ${o.shipping_status==='shipped'?'selected':''}>تم الشحن</option>
            <option value="delivered" ${o.shipping_status==='delivered'?'selected':''}>تم التسليم</option>
            <option value="returned" ${o.shipping_status==='returned'?'selected':''}>تم الاسترجاع</option>
            <option value="cancelled" ${o.shipping_status==='cancelled'?'selected':''}>ملغي</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">حالة الدفع</label>
          <select id="modalPaymentStatus" class="form-select">
            <option value="pending" ${(o.payment_status||'pending')==='pending'?'selected':''}>غير مدفوع</option>
            <option value="paid" ${o.payment_status==='paid'?'selected':''}>✅ مدفوع</option>
          </select>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
        <button class="btn btn-primary" onclick="updateOrderModal(${jsArg(o._docId||o.order_number)})"><i class="fas fa-save"></i> حفظ التحديث</button>
        <button class="btn btn-secondary" onclick="openInvoice(${jsArg(o._docId||o.order_number)})"><i class="fas fa-file-invoice"></i> الفاتورة</button>
        <button class="btn btn-ghost" onclick="printOrderInvoiceById(${jsArg(o._docId||o.order_number)})"><i class="fas fa-print"></i> طباعة الفاتورة</button>
        ${wa ? `<a href="${wa}" target="_blank" class="btn btn-success" style="background:#25D366;"><i class="fab fa-whatsapp"></i> واتساب</a>` : ''}
        <button class="btn btn-primary" onclick="copyCustomerConfirmation(${jsArg(o.order_number)})"><i class="fab fa-whatsapp"></i> نسخ رسالة التأكيد</button>
        <button class="btn btn-danger" onclick="deleteOrderConfirm(${jsArg(o._docId||o.order_number)})"><i class="fas fa-trash"></i> حذف الطلب</button>
      </div>`;
    openModal('orderModal');
  };

  // إنشاء رسالة تأكيد العميل مع رابط آمن لتغيير الحالة إلى جاري التجهيز
  window.copyCustomerConfirmation = async function(orderNumber) {
    const o = _allOrders.find(x => String(x.order_number) === String(orderNumber));
    if (!o) return;
    let token = String(o.customer_confirm_token || '');
    if (!token) {
      const bytes = new Uint8Array(32);
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      token = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
      try {
        await NanoStore.updateOrderStatus(o._docId || o.order_number, { customer_confirm_token: token });
        o.customer_confirm_token = token;
      } catch (e) {
        toast('تعذر إنشاء رابط التأكيد', 'error');
        return;
      }
    }
    const base = (location.origin || '').replace(/\/$/, '');
    const confirmUrl = base + '/customer-confirm.html?order=' + encodeURIComponent(o.order_number) + '&token=' + encodeURIComponent(token);
    const items = Array.isArray(o.items) ? o.items : [];
    const itemLines = items.map(it => '• ' + (it.product_name || it.name || 'منتج') + ' × ' + (it.quantity || it.qty || 1) + ' = ' + fmtMoney(it.line_total || ((it.unit_price || it.price || 0) * (it.quantity || it.qty || 1)))).join('\n');
    const msg = 'السلام عليكم، مع حضرتك فريق ' + BRAND_NAME + '\n\n' +
      'تم تسجيل طلبك ونحتاج تأكيدك للبدء في التجهيز.\n\n' +
      '*رقم الطلب:* ' + (o.order_number || '') + '\n' +
      '*كلمة سر التتبع:* ' + (o.order_password || '') + '\n' +
      '*الاسم:* ' + (o.full_name || o.name || '') + '\n' +
      '*الموبايل:* ' + (o.phone || '') + (o.backup_phone ? '\n*رقم احتياطي:* ' + o.backup_phone : '') + '\n' +
      '*المحافظة:* ' + (o.governorate || o.region || '') + '\n' +
      '*المدينة:* ' + (o.city || '') + '\n' +
      '*العنوان:* ' + (o.address || '') + (o.address_notes ? '\n*ملاحظات العنوان:* ' + o.address_notes : '') + '\n\n' +
      '*المنتجات:*\n' + (itemLines || '• لا توجد تفاصيل') + '\n\n' +
      '*الشحن:* ' + fmtMoney(o.shipping_cost || o.shipping || 0) + '\n' +
      '*الإجمالي:* ' + fmtMoney(o.total_amount || o.total || 0) + '\n' +
      '*طريقة الدفع:* ' + (o.payment_method === 'online_full' ? 'دفع أونلاين' : o.payment_method === 'cod_deposit' ? 'استلام مع ديبوزت' : 'الدفع عند الاستلام') + '\n\n' +
      'لتأكيد الطلب وبدء تجهيزه اضغط على الرابط التالي:\n' + confirmUrl + '\n\n' +
      'بعد فتح الرابط ستتغير حالة الطلب تلقائيًا إلى «جاري التجهيز». شكرًا لثقتك بنا.';
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(msg);
      else {
        const ta = document.createElement('textarea');
        ta.value = msg; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      toast('تم نسخ رسالة التأكيد كاملة — الصقها في واتساب');
    } catch (e) { toast(errMsg(e, 'تعذر نسخ الرسالة'), 'error'); }
  };

  // Quick status modal (when clicking pencil)
  window.openStatusQuick = function(id) {
    const o = _allOrders.find(x => (x._docId === id || x.order_number === id));
    if (!o) return;
    $('statusQuickBody').innerHTML = `
      <h3 style="margin-bottom:14px;"><i class="fas fa-pen-to-square" style="color:var(--bambi-strong);"></i> تحديث طلب ${escapeHtml(o.order_number)}</h3>
      <div class="form-group">
        <label class="form-label">حالة الشحن</label>
        <select id="qShipStatus" class="form-select">
          <option value="pending" ${(o.shipping_status||'pending')==='pending'?'selected':''}>قيد المراجعة</option>
          <option value="processing" ${o.shipping_status==='processing'?'selected':''}>جاري التجهيز</option>
          <option value="shipped" ${o.shipping_status==='shipped'?'selected':''}>تم الشحن</option>
          <option value="delivered" ${o.shipping_status==='delivered'?'selected':''}>تم التسليم</option>
          <option value="returned" ${o.shipping_status==='returned'?'selected':''}>تم الاسترجاع</option>
          <option value="cancelled" ${o.shipping_status==='cancelled'?'selected':''}>ملغي</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">حالة الدفع</label>
        <select id="qPayStatus" class="form-select">
          <option value="pending" ${(o.payment_status||'pending')==='pending'?'selected':''}>غير مدفوع</option>
          <option value="paid" ${o.payment_status==='paid'?'selected':''}>✅ مدفوع</option>
        </select>
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;">
        <button class="btn btn-primary" style="flex:1;" onclick="quickUpdate(${jsArg(id)})"><i class="fas fa-save"></i> حفظ</button>
        <button class="btn btn-ghost" onclick="closeModal('statusQuickModal')">إلغاء</button>
      </div>`;
    openModal('statusQuickModal');
  };
  window.quickUpdate = async function(id) {
    const updates = {
      shipping_status: $('qShipStatus').value,
      payment_status:  $('qPayStatus').value
    };
    if (updates.payment_status === 'paid') updates.paid_at = new Date().toISOString();
    if (updates.shipping_status === 'delivered' && updates.payment_status === 'pending') {
      updates.payment_status = 'paid';
      updates.paid_at = new Date().toISOString();
    }
    if (updates.shipping_status === 'delivered') updates.delivered_at = new Date().toISOString();
    try { await NanoStore.updateOrderStatus(id, updates); }
    catch (e) { toast(errMsg(e, 'فشل تحديث الحالة'), 'error'); return; }
    toast('✅ تم تحديث الحالة');
    closeModal('statusQuickModal');
    renderOrders();
  };

  window.updateOrderModal = async function(id) {
    const updates = {
      shipping_status: $('modalShippingStatus').value,
      payment_status: $('modalPaymentStatus').value
    };
    if (updates.payment_status === 'paid') updates.paid_at = new Date().toISOString();
    if (updates.shipping_status === 'delivered' && updates.payment_status === 'pending') {
      updates.payment_status = 'paid';
      updates.paid_at = new Date().toISOString();
    }
    if (updates.shipping_status === 'delivered') updates.delivered_at = new Date().toISOString();
    try { await NanoStore.updateOrderStatus(id, updates); }
    catch (e) { toast(errMsg(e, 'فشل تحديث الحالة'), 'error'); return; }
    toast('✅ تم تحديث الحالة');
    closeModal('orderModal');
    renderOrders();
  };
  window.deleteOrderConfirm = async function(id) {
    if (!confirm('متأكد إنك عايز تحذف الطلب ده نهائياً؟')) return;
    try { await NanoStore.deleteOrder(id); }
    catch (e) { toast(errMsg(e, 'فشل حذف الطلب'), 'error'); return; }
    toast('تم الحذف 🗑️');
    closeModal('orderModal');
    closeModal('statusQuickModal');
    renderOrders();
  };

  // ========== INVOICE ==========
  let _currentInvoiceOrder = null;
  window.openInvoice = function(id) {
    const o = _allOrders.find(x => (x._docId === id || x.order_number === id));
    if (!o) return;
    _currentInvoiceOrder = o;
    const cfg = NanoStore.getSettings();
    const html = RodyInvoice.generateHTML(o, cfg);
    const css  = RodyInvoice.generateCSS(cfg);
    $('invoiceModalBody').innerHTML = `<style>${css}</style><div style="border-radius:12px;overflow:auto;">${html}</div>`;
    closeModal('orderModal');
    openModal('invoiceModal');
  };
  window.printInvoiceFromModal = function() {
    if (!_currentInvoiceOrder) return;
    RodyInvoice.openPrintWindow(_currentInvoiceOrder, NanoStore.getSettings());
  };
  window.printOrderInvoiceById = function(id) {
    const o = _allOrders.find(x => (x._docId === id || x.order_number === id));
    if (!o) return;
    RodyInvoice.openPrintWindow(o, NanoStore.getSettings());
  };

  window.downloadInvoicePNG = async function() {
    if (!_currentInvoiceOrder) { toast('مفيش فاتورة مفتوحة', 'error'); return; }
    if (typeof html2canvas !== 'function') { toast('جاري تحميل الأداة... جرّب تاني', 'info'); return; }
    try {
      toast('جاري تجهيز الصورة... ⏳', 'info');
      const cfg = NanoStore.getSettings();
      const html = RodyInvoice.generateHTML(_currentInvoiceOrder, cfg);
      const css  = RodyInvoice.generateCSS(cfg);
      const portal = $('invoicePrintPortal');
      portal.innerHTML = `<style>${css}</style><div id="invoiceCaptureBox" style="background:#fff;padding:0;">${html}</div>`;
      portal.style.display = 'block';
      portal.style.position = 'fixed';
      portal.style.top = '-99999px';
      portal.style.left = '0';
      portal.style.width = 'auto';
      portal.style.zIndex = '-1';
      await new Promise(r => setTimeout(r, 350));
      const target = document.getElementById('invoiceCaptureBox') || portal;
      const canvas = await html2canvas(target, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
      const link = document.createElement('a');
      link.download = `invoice-${_currentInvoiceOrder.order_number||'order'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      portal.innerHTML = '';
      portal.style.display = 'none';
      toast('تم تحميل الفاتورة كـ PNG ');
    } catch (e) {
      console.error(e);
      toast('فشل التحميل', 'error');
    }
  };

  window.downloadInvoicePDF = async function() {
    if (!_currentInvoiceOrder) { toast('مفيش فاتورة مفتوحة', 'error'); return; }
    const jsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (typeof html2canvas !== 'function' || !jsPDFCtor) { toast('جاري تحميل أدوات PDF...', 'info'); return; }
    try {
      toast('جاري تجهيز PDF... ⏳', 'info');
      const cfg = NanoStore.getSettings();
      const html = RodyInvoice.generateHTML(_currentInvoiceOrder, cfg);
      const css  = RodyInvoice.generateCSS(cfg);
      const portal = $('invoicePrintPortal');
      portal.innerHTML = `<style>${css}</style><div id="invoiceCaptureBox" style="background:#fff;padding:0;">${html}</div>`;
      portal.style.display = 'block';
      portal.style.position = 'fixed';
      portal.style.top = '-99999px';
      portal.style.left = '0';
      portal.style.width = 'auto';
      portal.style.zIndex = '-1';
      await new Promise(r => setTimeout(r, 350));
      const target = document.getElementById('invoiceCaptureBox') || portal;
      const canvas = await html2canvas(target, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDFCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const ratio = canvas.width / canvas.height;
      let imgW = pageW - 10;
      let imgH = imgW / ratio;
      if (imgH > pageH - 10) { imgH = pageH - 10; imgW = imgH * ratio; }
      const x = (pageW - imgW) / 2;
      const y = 5;
      pdf.addImage(imgData, 'PNG', x, y, imgW, imgH, '', 'FAST');
      pdf.save(`invoice-${_currentInvoiceOrder.order_number||'order'}.pdf`);
      portal.innerHTML = '';
      portal.style.display = 'none';
      toast('تم تحميل الفاتورة كـ PDF ');
    } catch (e) {
      console.error(e);
      toast('فشل التحميل', 'error');
    }
  };

  // ========== RETURNS ==========
  function renderReturns() {
    const wrap = $('returnsList');
    if (!wrap) return;
    const list = NanoStore.getReturns();
    if (!list.length) {
      wrap.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-3);"><i class="fas fa-inbox" style="font-size:2.5rem;color:var(--bambi-strong);margin-bottom:8px;"></i><p>لا توجد طلبات استرجاع حتى الآن</p></div>`;
      return;
    }
    const STATUS_LABELS = { pending: 'بانتظار المراجعة', approved: 'تمت الموافقة', rejected: 'مرفوض', completed: 'تم الاسترجاع' };
    wrap.innerHTML = `<div class="orders-table-wrap" style="overflow-x:auto;"><table class="table">
      <thead><tr><th>رقم الأوردر</th><th>العميل</th><th>الموبايل</th><th>السبب</th><th>الصور</th><th>الحالة</th><th>التاريخ</th><th>إجراءات</th></tr></thead>
      <tbody>${list.map(r => {
        const stClass = r.status === 'pending' ? 'badge-pending' : r.status === 'approved' ? 'badge-processing' : r.status === 'rejected' ? 'badge-cancelled' : 'badge-delivered';
        const imgs = Array.isArray(r.product_images) ? r.product_images : [];
        const imagesCell = imgs.length
          ? `<div style="display:flex;gap:4px;">${imgs.slice(0,3).map(u => `<img src="${escapeHtml(u)}" onclick="openReturnImageLightbox(${jsArg(u)})" style="width:42px;height:42px;object-fit:cover;border-radius:8px;border:2px solid var(--bambi-strong);cursor:pointer;" alt="">`).join('')}${imgs.length > 3 ? `<span style="font-size:0.74rem;color:var(--text-3);align-self:center;font-weight:800;">+${imgs.length-3}</span>` : ''}</div>`
          : '<span style="color:var(--text-3);font-size:0.82rem;">—</span>';
        return `<tr>
          <td><strong style="color:var(--bambi-strong);cursor:pointer;text-decoration:underline;" onclick="openReturnDetail(${jsArg(r._docId||r.id)})">#${escapeHtml(r.order_number||'-')}</strong></td>
          <td>${escapeHtml(r.customer_name||'-')}</td>
          <td><a href="tel:${escapeHtml(r.customer_phone||'')}" class="phone-pill"><i class="fas fa-phone"></i> ${escapeHtml(r.customer_phone||'-')}</a></td>
          <td style="max-width:240px;"><div style="max-height:60px;overflow:auto;font-size:0.85rem;">${escapeHtml(r.reason||'-')}</div></td>
          <td>${imagesCell}</td>
          <td><span class="badge ${stClass}">${STATUS_LABELS[r.status]||r.status}</span></td>
          <td>${fmtDate(r.created_at)}</td>
          <td>
            <button class="btn btn-ghost btn-sm" onclick="openReturnDetail(${jsArg(r._docId||r.id)})" title="تفاصيل"><i class="fas fa-eye"></i></button>
            ${r.status === 'pending' ? `
              <button class="btn btn-success btn-sm" onclick="approveReturn(${jsArg(r._docId||r.id)})" title="موافقة"><i class="fas fa-check"></i></button>
              <button class="btn btn-danger btn-sm" onclick="rejectReturn(${jsArg(r._docId||r.id)})" title="رفض"><i class="fas fa-times"></i></button>
            ` : ''}
            ${r.status === 'approved' ? `<button class="btn btn-primary btn-sm" onclick="completeReturn(${jsArg(r._docId||r.id)},${jsArg(r.order_number)})" title="إتمام الاسترجاع"><i class="fas fa-circle-check"></i></button>` : ''}
            <button class="btn btn-danger btn-sm" onclick="deleteReturnAdmin(${jsArg(r._docId||r.id)})" title="حذف"><i class="fas fa-trash"></i></button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  // 🆕 عرض تفاصيل طلب الاسترجاع كاملاً مع الصور
  window.openReturnDetail = function(id) {
    const r = NanoStore.getReturns().find(x => (x._docId||x.id) === id);
    if (!r) return;
    const STATUS_LABELS = { pending: 'بانتظار المراجعة', approved: 'تمت الموافقة', rejected: 'مرفوض', completed: 'تم الاسترجاع' };
    const stClass = r.status === 'pending' ? 'badge-pending' : r.status === 'approved' ? 'badge-processing' : r.status === 'rejected' ? 'badge-cancelled' : 'badge-delivered';
    const imgs = Array.isArray(r.product_images) ? r.product_images : [];
    const items = Array.isArray(r.items) ? r.items : [];
    const wa = r.customer_phone ? `https://wa.me/2${String(r.customer_phone).replace(/\D/g,'')}` : '';

    let modal = $('returnDetailModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'returnDetailModal';
      modal.className = 'modal-overlay';
      modal.onclick = function(e){ if(e.target===this) closeModal('returnDetailModal'); };
      modal.innerHTML = `<div class="modal modal-wide"><button class="modal-close" onclick="closeModal('returnDetailModal')"><i class="fas fa-xmark"></i></button><div id="returnDetailBody"></div></div>`;
      document.body.appendChild(modal);
    }
    $('returnDetailBody').innerHTML = `
      <div class="detail-sheet-header">
        <div class="detail-sheet-title">
          <h3><i class="fas fa-rotate-left" style="color:var(--bambi-strong);"></i> طلب استرجاع — ${escapeHtml(r.order_number||'')}</h3>
          <div class="detail-sheet-sub">تاريخ الإنشاء: ${fmtDate(r.created_at)}</div>
        </div>
        <span class="badge ${stClass}">${STATUS_LABELS[r.status]||r.status}</span>
      </div>

      ${imgs.length ? `
      <div class="form-card" style="margin-bottom:14px;">
        <h3 style="margin-top:0;color:var(--bambi-strong);"><i class="fas fa-camera"></i> صور المنتج المرفقة (${imgs.length})</h3>
        <p style="color:var(--text-2);font-size:0.86rem;margin-bottom:10px;">اضغط على الصورة لتكبيرها</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;">
          ${imgs.map(u => `<div style="aspect-ratio:1/1;border-radius:12px;overflow:hidden;border:2px solid var(--bambi-strong);cursor:pointer;background:#fff;" onclick="openReturnImageLightbox(${jsArg(u)})"><img src="${escapeHtml(u)}" style="width:100%;height:100%;object-fit:cover;" alt=""></div>`).join('')}
        </div>
      </div>` : '<div class="form-card" style="margin-bottom:14px;text-align:center;color:var(--text-3);"><i class="fas fa-image-portrait" style="font-size:2rem;margin-bottom:8px;color:var(--text-muted);"></i><p>العميل لم ترفع أي صور</p></div>'}

      <div class="form-card" style="margin-bottom:14px;">
        <h3 style="margin-top:0;"><i class="fas fa-comment-dots"></i> سبب الاسترجاع</h3>
        <p style="line-height:1.8;color:var(--text);background:rgba(var(--accent-rgb, 15,155,168), 0.06);padding:12px;border-radius:10px;">${escapeHtml(r.reason||'-')}</p>
      </div>

      <div class="detail-grid">
        <div class="detail-card"><div class="detail-label">اسم العميل</div><div class="detail-value">${escapeHtml(r.customer_name||'-')}</div></div>
        <div class="detail-card"><div class="detail-label">الموبايل</div><div class="detail-value"><a href="tel:${escapeHtml(r.customer_phone||'')}">${escapeHtml(r.customer_phone||'-')}</a></div></div>
        ${r.customer_email ? `<div class="detail-card"><div class="detail-label">الإيميل</div><div class="detail-value">${escapeHtml(r.customer_email)}</div></div>` : ''}
        <div class="detail-card"><div class="detail-label">إجمالي الأوردر</div><div class="detail-value">${fmtMoney(r.total_amount||0)}</div></div>
      </div>

      ${items.length ? `
      <div class="form-card" style="margin-top:14px;">
        <h3 style="margin-top:0;"><i class="fas fa-list"></i> منتجات الأوردر</h3>
        ${items.map(it => `
          <div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px dashed var(--border);">
            ${it.product_image ? `<img src="${escapeHtml(it.product_image)}" style="width:50px;height:50px;object-fit:cover;border-radius:8px;">` : ''}
            <div style="flex:1;"><b>${escapeHtml(it.product_name||it.name||'-')}</b> ${it.selected_color||it.color?`<small style="color:var(--brand-dark);">(${escapeHtml(it.selected_color||it.color)})</small>`:''}</div>
            <div style="font-weight:800;">×${it.quantity||it.qty||1}</div>
          </div>`).join('')}
      </div>` : ''}

      ${r.admin_note ? `<div class="form-card" style="margin-top:14px;background:rgba(248,113,113,0.08);border-color:rgba(248,113,113,0.3);"><h3 style="margin-top:0;color:#b91c1c;"><i class="fas fa-circle-info"></i> ملاحظة الإدارة</h3><p>${escapeHtml(r.admin_note)}</p></div>` : ''}

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px;">
        ${r.status === 'pending' ? `
          <button class="btn btn-success" onclick="approveReturn(${jsArg(r._docId||r.id)});closeModal('returnDetailModal');"><i class="fas fa-check"></i> موافقة على الاسترجاع</button>
          <button class="btn btn-danger" onclick="rejectReturn(${jsArg(r._docId||r.id)});closeModal('returnDetailModal');"><i class="fas fa-times"></i> رفض</button>
        ` : ''}
        ${r.status === 'approved' ? `<button class="btn btn-primary" onclick="completeReturn(${jsArg(r._docId||r.id)},${jsArg(r.order_number)});closeModal('returnDetailModal');"><i class="fas fa-circle-check"></i> إتمام الاسترجاع</button>` : ''}
        ${wa ? `<a href="${wa}" target="_blank" class="btn btn-success" style="background:#25D366;"><i class="fab fa-whatsapp"></i> تواصل واتساب</a>` : ''}
        <button class="btn btn-ghost" onclick="closeModal('returnDetailModal')">إغلاق</button>
      </div>
    `;
    openModal('returnDetailModal');
  };

  // عرض الصورة بحجم كامل
  window.openReturnImageLightbox = function(url) {
    let lb = $('returnImageLightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'returnImageLightbox';
      lb.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);z-index:99999;display:none;align-items:center;justify-content:center;padding:20px;cursor:zoom-out;';
      lb.onclick = function() { this.style.display = 'none'; };
      lb.innerHTML = '<img id="returnImageLightboxImg" style="max-width:95%;max-height:95vh;border-radius:12px;box-shadow:0 0 60px rgba(var(--accent-rgb, 15,155,168), 0.5);" alt=""><button style="position:absolute;top:20px;right:20px;width:44px;height:44px;border-radius:50%;background:#fff;color:#000;border:none;font-size:1.2rem;cursor:pointer;" onclick="document.getElementById(\'returnImageLightbox\').style.display=\'none\'"><i class="fas fa-times"></i></button>';
      document.body.appendChild(lb);
    }
    $('returnImageLightboxImg').src = url;
    lb.style.display = 'flex';
  };
  window.approveReturn = async function(id) {
    if (!confirm('موافقة على طلب الاسترجاع ده؟')) return;
    try { await NanoStore.updateReturnStatus(id, 'approved'); toast('تمت الموافقة '); renderReturns(); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };
  window.rejectReturn = async function(id) {
    const note = prompt('سبب الرفض (اختياري):') || '';
    try { await NanoStore.updateReturnStatus(id, 'rejected', note); toast('تم الرفض'); renderReturns(); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };
  window.completeReturn = async function(id, orderNum) {
    if (!confirm('تأكيد إتمام عملية الاسترجاع؟ هتتحدّث حالة الأوردر لـ "تم الاسترجاع".')) return;
    try {
      await NanoStore.updateReturnStatus(id, 'completed');
      const o = _allOrders.find(x => x.order_number === orderNum);
      if (o) {
        await NanoStore.updateOrderStatus(o._docId || o.order_number, { shipping_status: 'returned', payment_status: 'returned' });
      }
      toast('تم الاسترجاع ✅');
      renderReturns();
    } catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };
  window.deleteReturnAdmin = async function(id) {
    if (!confirm('حذف طلب الاسترجاع نهائياً؟')) return;
    try { await NanoStore.deleteReturn(id); toast('تم الحذف'); renderReturns(); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== PRODUCTS ==========
  let editingProductId = null;
  let editingVariants = [];
  let editingMainVariantIdx = 0;
  let editingExtraImages = [];

  function effectivePrice(p) {
    const base = Number(p.price) || 0;
    const d = Number(p.discount_percent) || 0;
    return d > 0 && d < 100 ? Math.round(base * (1 - d/100)) : base;
  }

  function renderProducts() {
    const list = NanoStore.getAllProducts();
    const cats = NanoStore.getCategories();
    const search = ($('productsSearch').value||'').trim().toLowerCase();
    const filtered = search ? list.filter(p =>
      (p.name||'').toLowerCase().includes(search) ||
      (p.sku||'').toLowerCase().includes(search)
    ) : list;
    const wrap = $('productsList');
    if (!filtered.length) { wrap.innerHTML = `<p style="text-align:center;color:var(--text-3);padding:30px;">مفيش منتجات</p>`; return; }
    wrap.innerHTML = filtered.map(p => {
      const cat = cats.find(c => (c._docId || c.id) === p.category_id);
      const id = p._docId || p.id;
      const eff = effectivePrice(p);
      const hasDiscount = (p.discount_percent || 0) > 0;
      const variantsCount = Array.isArray(p.variants) ? p.variants.length : 0;
      const mainImg = (Array.isArray(p.variants) && p.variants.length && p.main_variant_index != null && p.variants[p.main_variant_index] && p.variants[p.main_variant_index].image_url)
        ? p.variants[p.main_variant_index].image_url : p.image_url;
      const stock = totalProductStock(p);
      const stockHtml = p.made_to_order ? '<span class="stock-pill mto"><i class="fas fa-hand-sparkles"></i> بالحجز</span>' :
                        stock === 0 ? '<span class="stock-pill out"><i class="fas fa-circle-xmark"></i> نفدت</span>' :
                        stock <= 5 ? `<span class="stock-pill low"><i class="fas fa-bell"></i> آخر ${stock}</span>` :
                        `<span class="stock-pill ok"><i class="fas fa-circle-check"></i> ${stock}</span>`;
      return `<div class="item-row" style="${p.active === false ? 'opacity:0.55;' : ''}">
        <div class="item-thumb">${mainImg ? `<img src="${escapeHtml(mainImg)}">` : '<i class="fas fa-image"></i>'}</div>
        <div class="item-info">
          <strong>${escapeHtml(p.name||'')}</strong>
          <span>${cat ? escapeHtml(cat.name) : '—'} · ${escapeHtml(p.sku||'بدون كود')}${variantsCount > 0 ? ` · ${variantsCount} لون` : ''}</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
          <div style="text-align:left;font-weight:900;color:var(--bambi-strong);">${fmtMoney(eff)}${hasDiscount?` <small style="text-decoration:line-through;color:var(--text-3);font-weight:400;">${fmtMoney(p.price)}</small>`:''}</div>
          ${stockHtml}
        </div>
        <div class="item-actions">
          <button class="btn btn-ghost btn-sm" onclick="editProduct(${jsArg(id)})" title="تعديل"><i class="fas fa-pen"></i></button>
          <button class="btn btn-ghost btn-sm" onclick="duplicateProduct(${jsArg(id)})" title="تكرار"><i class="fas fa-copy"></i></button>
          ${p.active === false
            ? `<button class="btn btn-success btn-sm" onclick="unhideProductAdmin(${jsArg(id)})" title="إظهار"><i class="fas fa-eye"></i></button>`
            : `<button class="btn btn-ghost btn-sm" onclick="hideProductAdmin(${jsArg(id)})" title="إخفاء"><i class="fas fa-eye-slash"></i></button>`}
          <button class="btn btn-danger btn-sm" onclick="deleteProductConfirm(${jsArg(id)})" title="حذف"><i class="fas fa-trash"></i></button>
        </div>
      </div>`;
    }).join('');
  }
  $('productsSearch').addEventListener('input', renderProducts);

  window.openProductModal = function() {
    editingProductId = null;
    editingVariants = [];
    editingMainVariantIdx = 0;
    editingExtraImages = [];
    setVal('p_id',''); setVal('p_name',''); setVal('p_description','');
    setVal('p_slug', ''); if ($('p_slug')) $('p_slug').dataset.manual = ''; syncProductSlugPreview();
    setVal('p_price',''); setVal('p_discount',0);
    setVal('p_stock',10); setVal('p_sku','');
    setVal('p_rating',5); setVal('p_reviews',0);
    setVal('p_image_url','');
    setVal('p_weight',''); setVal('p_pieces',''); setVal('p_warranty','');
    $('p_hot').checked = false; $('p_new').checked = false; $('p_bestseller').checked = false;
    $('p_made_to_order').checked = false;
    setStockMode(false);
    const sel = $('p_category');
    sel.innerHTML = '<option value="">— اختر قسم —</option>' + NanoStore.getCategories().map(c => {
      const id = c._docId || c.id;
      return `<option value="${escapeHtml(id)}">${escapeHtml(c.name)}</option>`;
    }).join('');
    qsa('.tab-btn').forEach((b,i) => b.classList.toggle('active', i===0));
    qsa('.tab-content').forEach((c,i) => c.classList.toggle('hidden', i!==0));
    updateImagePreview('p_image_url');
    renderVariantsEditor();
    renderExtraImagesEditor();
    syncColorModeLock();
    $('productModalTitle').innerHTML = '<i class="fas fa-box"></i> منتج جديد';
    bindFilePickers($('productModal'));
    openModal('productModal');
    setTimeout(updateLivePreview, 50);
  };

  window.editProduct = function(id) {
    const p = NanoStore.getAllProducts().find(x => (x._docId || x.id) === id);
    if (!p) return;
    openProductModal();
    editingProductId = id;
    setVal('p_id', id);
    setVal('p_name', p.name||'');
    setVal('p_slug', p.slug||'');
    if ($('p_slug')) $('p_slug').dataset.manual = p.slug ? '1' : '';
    syncProductSlugPreview();
    setVal('p_description', p.description||'');
    setVal('p_price', p.price||0);
    setVal('p_discount', p.discount_percent||0);
    setVal('p_stock', p.stock||0);
    setVal('p_sku', p.sku||'');
    setVal('p_rating', p.rating||5);
    setVal('p_reviews', p.reviews_count||0);
    setVal('p_image_url', p.image_url||'');
    setVal('p_weight', p.weight||'');
    setVal('p_pieces', p.pieces||'');
    setVal('p_warranty', p.warranty||'');
    $('p_hot').checked = !!p.is_hot;
    $('p_new').checked = !!p.is_new;
    $('p_bestseller').checked = !!(p.is_bestseller || p.is_best);
    // ✅ تاريخ صلاحية شارة "جديد" (تحويل ISO → datetime-local)
    if ($('p_new_expires_at')) {
      if (p.is_new_expires_at) {
        try {
          const d = new Date(p.is_new_expires_at);
          if (!isNaN(d.getTime())) {
            const pad = n => String(n).padStart(2, '0');
            const local = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
            $('p_new_expires_at').value = local;
          } else $('p_new_expires_at').value = '';
        } catch(e) { $('p_new_expires_at').value = ''; }
      } else {
        $('p_new_expires_at').value = '';
      }
    }
    $('p_made_to_order').checked = !!p.made_to_order;
    setStockMode(!!p.made_to_order);
    $('p_category').value = p.category_id || '';
    editingVariants = Array.isArray(p.variants) ? p.variants.map(v => ({ ...v })) : [];
    editingMainVariantIdx = Math.min(Math.max(0, Number(p.main_variant_index)||0), Math.max(0, editingVariants.length - 1));
    editingExtraImages = Array.isArray(p.extra_images) ? p.extra_images.map(im => ({ url: im && (im.url || im) || '', label: '' })).filter(im => im.url) : [];
    renderVariantsEditor();
    renderExtraImagesEditor();
    syncColorModeLock();
    updateImagePreview('p_image_url');
    updateDiscountPreview();
    updateLivePreview();
    $('productModalTitle').innerHTML = '<i class="fas fa-pen"></i> تعديل المنتج';
  };
  window.duplicateProduct = function(id) {
    const p = NanoStore.getAllProducts().find(x => (x._docId || x.id) === id);
    if (!p) return;
    editProduct(id);
    editingProductId = null;
    setVal('p_id','');
    $('productModalTitle').innerHTML = '<i class="fas fa-copy"></i> نسخة من المنتج';
    setVal('p_name', (p.name||'') + ' (نسخة)');
    toast(' تم تكرار المنتج — عدّل واحفظ');
  };

  // 🔧 FIX: زرار وضع المخزون كان مش بيضغط
  // المشكلة: الـ click كان عليه pointer-events disabled أو الـ children بياخدوا الحدث
  // الحل: pointer-events: none على الـ children + auto على الـ card + استخدام addEventListener
  window.setStockMode = function(isMto) {
    const checkbox = $('p_made_to_order');
    if (checkbox) checkbox.checked = !!isMto;
    const normal = $('stockModeNormal'), mto = $('stockModeMto');
    if (normal) normal.classList.toggle('active', !isMto);
    if (mto) mto.classList.toggle('active', !!isMto);
    const info = $('madeToOrderInfo');
    if (info) info.classList.toggle('hidden', !isMto);
    const sr = $('stockRow');
    if (sr) sr.style.opacity = isMto ? '0.45' : '1';
    const ps = $('p_stock');
    if (ps) ps.disabled = !!isMto;
    syncColorModeLock();
    updateLivePreview();
  };

  function syncColorModeLock() {
    const hasColors = Array.isArray(editingVariants) && editingVariants.length > 0;
    const wrap = $('mainImageSection'), wrap2 = $('multiImagesSection'), sr = $('stockRow'), note = $('singleImageLockedNote');
    [wrap, wrap2, sr].forEach(el => { if (el) el.classList.toggle('mode-locked', hasColors); });
    if (note) note.classList.toggle('hidden', !hasColors);
  }
  window.syncColorModeLock = syncColorModeLock;

  // === Variants Editor ===
  function renderVariantsEditor() {
    const wrap = $('p_variants');
    if (!wrap) return;
    let preview = '';
    if (editingVariants.length > 0) {
      const cells = editingVariants.map((v, i) => {
        const isMain = i === editingMainVariantIdx;
        return `<div class="vig-cell" style="${isMain ? 'border-color:var(--bambi-strong);box-shadow:0 6px 18px rgba(var(--accent-rgb, 15,155,168), 0.25);' : ''}">
          ${v.image_url ? `<img src="${escapeHtml(v.image_url)}" alt="${escapeHtml(v.name||'')}" style="width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:8px;">` : `<div style="width:100%;aspect-ratio:1/1;border-radius:8px;background:rgba(var(--accent-rgb, 15,155,168), 0.1);display:flex;align-items:center;justify-content:center;color:var(--bambi-strong);font-size:1.5rem;"><i class="fas fa-image"></i></div>`}
          <div class="vig-name">${isMain ? '⭐ ' : ''}${escapeHtml(v.name || 'بدون اسم')}</div>
          ${v.stock != null ? `<div style="font-size:0.72rem;color:var(--text-3);">المتاح: ${v.stock}</div>` : ''}
        </div>`;
      }).join('');
      preview = `<div style="font-size:0.85rem;color:var(--bambi-deep);font-weight:800;margin-bottom:6px;"><i class="fas fa-eye"></i> معاينة الألوان (${editingVariants.length}):</div><div class="variant-image-grid">${cells}</div>`;
    }
    wrap.innerHTML = preview + editingVariants.map((v, idx) => `
      <div class="variant-row ${idx === editingMainVariantIdx ? 'is-main' : ''}" draggable="true" data-idx="${idx}">
        <span class="variant-handle" title="اسحب لإعادة الترتيب"><i class="fas fa-grip-vertical"></i></span>
        <label class="variant-img-pick">
          ${v.image_url ? `<img src="${escapeHtml(v.image_url)}">` : '<i class="fas fa-camera"></i>'}
          <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onchange="handleVariantImage(${idx}, event)">
        </label>
        <input type="text" class="v-name-input" placeholder="اسم اللون / الخيار" value="${escapeHtml(v.name||'')}" oninput="updateVariantField(${idx}, 'name', this.value)">
        <input type="color" class="v-color-input" value="${v.color_hex || '#cccccc'}" oninput="updateVariantField(${idx}, 'color_hex', this.value)" title="لون رمزي">
        <input type="number" class="v-stock-input" placeholder="الكمية" min="0" value="${v.stock != null ? v.stock : ''}" oninput="updateVariantField(${idx}, 'stock', this.value)" title="كمية اللون ده">
        <button type="button" class="variant-main-toggle ${idx === editingMainVariantIdx ? 'is-main' : ''}" onclick="setMainVariant(${idx})" title="اللون الرئيسي">
          <i class="fas fa-star"></i> ${idx === editingMainVariantIdx ? 'رئيسي' : 'تعيين'}
        </button>
        <button type="button" class="btn-rm" onclick="removeVariantRow(${idx})" title="حذف"><i class="fas fa-trash"></i></button>
      </div>
    `).join('');
    attachVariantDragHandlers();
    updateLivePreview();
  }
  function attachVariantDragHandlers() {
    const rows = qsa('#p_variants .variant-row');
    let dragSrc = null;
    rows.forEach(row => {
      row.addEventListener('dragstart', e => {
        dragSrc = Number(row.dataset.idx);
        row.classList.add('dragging');
        try { e.dataTransfer.effectAllowed = 'move'; } catch(_){}
      });
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging');
        qsa('#p_variants .variant-row').forEach(r => r.classList.remove('drag-over'));
        dragSrc = null;
      });
      row.addEventListener('dragover', e => { e.preventDefault(); row.classList.add('drag-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', e => {
        e.preventDefault();
        row.classList.remove('drag-over');
        const tgt = Number(row.dataset.idx);
        if (dragSrc == null || dragSrc === tgt) return;
        const moved = editingVariants.splice(dragSrc, 1)[0];
        editingVariants.splice(tgt, 0, moved);
        if (editingMainVariantIdx === dragSrc) editingMainVariantIdx = tgt;
        else if (dragSrc < editingMainVariantIdx && tgt >= editingMainVariantIdx) editingMainVariantIdx -= 1;
        else if (dragSrc > editingMainVariantIdx && tgt <= editingMainVariantIdx) editingMainVariantIdx += 1;
        renderVariantsEditor();
      });
    });
  }
  window.addVariantRow = function() {
    editingVariants.push({ name: '', color_hex: 'var(--accent, #0F9BA8)', image_url: '', stock: null });
    if (editingVariants.length === 1) editingMainVariantIdx = 0;
    renderVariantsEditor();
    syncColorModeLock();
    toast('تم إضافة لون جديد - متنساش ترفع الصورة 📸');
  };
  window.removeVariantRow = function(idx) {
    editingVariants.splice(idx, 1);
    if (editingMainVariantIdx >= editingVariants.length) editingMainVariantIdx = Math.max(0, editingVariants.length - 1);
    if (idx < editingMainVariantIdx) editingMainVariantIdx = Math.max(0, editingMainVariantIdx - 1);
    renderVariantsEditor();
    syncColorModeLock();
  };
  window.setMainVariant = function(idx) {
    editingMainVariantIdx = idx;
    renderVariantsEditor();
    toast('⭐ تم تعيين اللون الرئيسي');
  };
  window.updateVariantField = function(idx, field, value) {
    if (!editingVariants[idx]) return;
    if (field === 'stock') editingVariants[idx].stock = value === '' || value == null ? null : (Number(value) || 0);
    else editingVariants[idx][field] = value;
    updateLivePreview();
  };
  window.handleVariantImage = async function(idx, ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 6 * 1024 * 1024) { alert('الصورة كبيرة جداً (أكتر من 6 ميجا).'); ev.target.value = ''; return; }
    toast('جاري رفع الصورة...', 'info');
    try {
      const url = await uploadImage(f, 'variants');
      editingVariants[idx].image_url = url;
      renderVariantsEditor();
      toast('تم الرفع ✓');
    } catch (e) { toast(errMsg(e, 'فشل الرفع'), 'error'); }
    ev.target.value = '';
  };

  // === Extra images ===
  function renderExtraImagesEditor() {
    const grid = $('p_extra_images_grid');
    if (!grid) return;
    grid.innerHTML = (editingExtraImages || []).map((img, idx) => `
      <div class="multi-image-cell" data-idx="${idx}">
        <button type="button" class="img-remove-btn" onclick="removeExtraImage(${idx})" title="حذف"><i class="fas fa-times"></i></button>
        ${img.url ? `<img src="${escapeHtml(img.url)}" alt="">` : `<label style="position:absolute;inset:0;cursor:pointer;"><div class="placeholder-content"><i class="fas fa-cloud-arrow-up"></i><span>ارفع صورة</span></div><input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" style="position:absolute;inset:0;opacity:0;cursor:pointer;" onchange="handleExtraImageFile(${idx}, event)"></label>`}
      </div>
    `).join('');
  }
  window.addExtraImageRow = function() {
    if ((editingExtraImages || []).length >= 5) {
      toast('الحد الأقصى 5 صور إضافية'); return;
    }
    editingExtraImages = editingExtraImages || [];
    editingExtraImages.push({ url: '', label: '' });
    renderExtraImagesEditor();
  };
  window.handleExtraImageFile = async function(idx, ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 6 * 1024 * 1024) { alert('الصورة كبيرة جداً.'); ev.target.value = ''; return; }
    toast('جاري الرفع...', 'info');
    try {
      const url = await uploadImage(f, 'extras');
      if (!editingExtraImages[idx]) editingExtraImages[idx] = { url: '', label: '' };
      editingExtraImages[idx].url = url;
      renderExtraImagesEditor();
      toast('تم رفع الصورة ');
    } catch (e) { toast(errMsg(e, 'فشل الرفع'), 'error'); }
    ev.target.value = '';
  };
  window.removeExtraImage = function(idx) {
    editingExtraImages.splice(idx, 1);
    renderExtraImagesEditor();
  };

  // Live preview — ✅ مطابق تماماً لشكل البطاقة في المتجر (product-card)
  function updateLivePreview() {
    const target = $('livePreviewCard');
    if (!target) return;
    const name = getVal('p_name').trim() || 'اسم المنتج';
    const price = Number(getVal('p_price')) || 0;
    const disc = Number(getVal('p_discount')) || 0;
    const fp = price > 0 && disc > 0 && disc < 100 ? Math.round(price * (1 - disc/100)) : price;
    const stockVal = Number(getVal('p_stock')) || 0;
    const isMto = $('p_made_to_order').checked;
    const isFeat = $('p_bestseller').checked;
    const isNew = $('p_new').checked;
    const isHot = $('p_hot').checked;
    const rating = Number(getVal('p_rating')) || 0;
    const reviews = Number(getVal('p_reviews')) || 0;
    const cat = NanoStore.getCategories().find(c => (c._docId || c.id) === getVal('p_category'));

    let mainImg = getVal('p_image_url');
    if (Array.isArray(editingVariants) && editingVariants.length) {
      const m = editingVariants[editingMainVariantIdx] || editingVariants[0];
      if (m && m.image_url) mainImg = m.image_url;
    }

    let displayStock = stockVal;
    if (Array.isArray(editingVariants) && editingVariants.length) {
      const allTracked = editingVariants.every(v => v.stock != null && v.stock !== '');
      if (allTracked) displayStock = editingVariants.reduce((s, v) => s + (Number(v.stock)||0), 0);
    }

    const isSoldOut = !isMto && displayStock === 0;
    const isLow = !isMto && displayStock > 0 && displayStock <= 5;

    // الشارات بنفس ترتيب وشكل المتجر تماماً
    const badges = [];
    if (disc > 0 && disc < 100) badges.push(`<span class="product-badge discount">-${disc}%</span>`);
    if (isNew) badges.push(`<span class="product-badge new"><i class="fas fa-sparkles"></i> جديد</span>`);
    if (isHot) badges.push(`<span class="product-badge hot"><i class="fas fa-fire"></i> رائج</span>`);
    if (isFeat) badges.push(`<span class="product-badge best"><i class="fas fa-crown"></i> الأفضل</span>`);
    if (isMto) badges.push(`<span class="product-badge made-to-order"><i class="fas fa-hand-sparkles"></i> بالحجز</span>`);
    if (isLow) badges.push(`<span class="product-badge low-stock"><i class="fas fa-bell"></i> آخر ${displayStock} قطع</span>`);

    const validColors = (editingVariants || []).filter(v => (v.name || '').trim());
    const colorsHtml = validColors.length ? `
      <div class="color-row" style="margin: 4px 0 6px;">
        ${validColors.slice(0, 6).map((v, i) => `<div class="color-swatch ${i === editingMainVariantIdx ? 'selected' : ''}" style="background:${escapeHtml(v.color_hex||'#ccc')};width:20px;height:20px;" title="${escapeHtml(v.name)}"></div>`).join('')}
        ${validColors.length > 6 ? `<span style="font-size:0.74rem;color:var(--text-3);font-weight:700;">+${validColors.length - 6}</span>` : ''}
      </div>` : '';

    const hasVariants = validColors.length > 0;

    // ✅ هيكل HTML مطابق تماماً لـ renderProducts() في js/app.js
    target.innerHTML = `
      <article class="product-card ${isSoldOut ? 'sold-out' : ''}" style="cursor:default;">
        <div class="product-image-wrap">
          ${mainImg ? `<img src="${escapeHtml(mainImg)}" alt="${escapeHtml(name)}" onerror="this.outerHTML='<div style=&quot;width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--brand-light);font-size:3rem;&quot;><i class=&quot;fas fa-image&quot;></i></div>'">` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--brand-light);font-size:3rem;"><i class="fas fa-image"></i></div>`}
          <div class="product-badges">${badges.join('')}</div>
          <div class="product-fav"><i class="fas fa-heart"></i></div>
        </div>
        <div class="product-body">
          ${cat ? `<div class="product-cat">${escapeHtml(cat.name)}</div>` : ''}
          <h3 class="product-name">${escapeHtml(name)}</h3>
          ${rating ? `<div class="product-rating"><span class="stars">${'★'.repeat(Math.round(rating))}${'☆'.repeat(5-Math.round(rating))}</span> <span>${rating} (${reviews})</span></div>` : ''}
          ${colorsHtml}
          <div class="product-price-row">
            <span class="product-price">${fp.toLocaleString('ar-EG')} ج.م</span>
            ${disc > 0 && disc < 100 ? `<span class="product-price-old">${price.toLocaleString('ar-EG')} ج.م</span>` : ''}
          </div>
        </div>
        <div class="product-actions">
          <button class="btn btn-secondary" type="button"><i class="fas fa-eye"></i> عرض</button>
          <button class="btn btn-primary" type="button" ${isSoldOut ? 'disabled' : ''}>
            <i class="fas ${isMto ? 'fa-hand-sparkles' : isSoldOut ? 'fa-circle-xmark' : (hasVariants ? 'fa-eye' : 'fa-cart-plus')}"></i>
            ${isSoldOut ? 'نفدت' : (isMto ? 'احجز' : (hasVariants ? 'اختر' : 'أضف'))}
          </button>
        </div>
      </article>`;
  }
  window.updateLivePreview = updateLivePreview;
  window.updateDiscountPreview = function() {
    const price = Number(getVal('p_price')) || 0;
    const disc = Number(getVal('p_discount')) || 0;
    const box = $('pricePreview');
    if (!box) return;
    if (price > 0 && disc > 0 && disc < 100) {
      const final = Math.round(price * (1 - disc/100));
      $('priceFinalPreview').innerHTML = `${final.toLocaleString('ar-EG')} ج.م <span style="text-decoration:line-through;color:var(--text-3);font-size:1rem;font-weight:400;">${price.toLocaleString('ar-EG')}</span> <span style="color:#b91c1c;font-size:0.92rem;">(وفّر ${(price-final).toLocaleString('ar-EG')} ج.م)</span>`;
      box.classList.remove('hidden');
    } else { box.classList.add('hidden'); }
  };

  window.saveProductForm = async function() {
    const id = getVal('p_id');
    const name = getVal('p_name').trim();
    if (!name) { toast('اكتب اسم المنتج', 'error'); return; }
    const price = Number(getVal('p_price'));
    if (!price || price <= 0) { toast('اكتب السعر الأساسي', 'error'); return; }

    const cleanVariants = (editingVariants || []).filter(v => (v.name||'').trim()).map(v => ({
      name: (v.name||'').trim(),
      color_hex: v.color_hex || '#cccccc',
      image_url: v.image_url || '',
      stock: v.stock == null || v.stock === '' ? null : Number(v.stock) || 0
    }));
    const safeMainIdx = Math.min(Math.max(0, editingMainVariantIdx), Math.max(0, cleanVariants.length - 1));

    let mainImage = getVal('p_image_url').trim();
    if (cleanVariants.length && cleanVariants[safeMainIdx] && cleanVariants[safeMainIdx].image_url) {
      mainImage = cleanVariants[safeMainIdx].image_url;
    }
    const cleanExtras = (cleanVariants.length === 0 && Array.isArray(editingExtraImages))
      ? editingExtraImages.filter(im => im && im.url).map(im => ({ url: im.url, label: '' }))
      : [];

    const slug = uniqueSlug(slugify(getVal('p_slug')) || slugify(name) || id, id, NanoStore.getAllProducts());
    const product = {
      name,
      slug,
      description: getVal('p_description'),
      price: price,
      discount_percent: Math.max(0, Math.min(99, Number(getVal('p_discount')) || 0)),
      category_id: getVal('p_category'),
      stock: Number(getVal('p_stock'))||0,
      sku: getVal('p_sku'),
      rating: Number(getVal('p_rating'))||0,
      reviews_count: Number(getVal('p_reviews'))||0,
      image_url: mainImage,
      extra_images: cleanExtras,
      weight: getVal('p_weight'),
      pieces: getVal('p_pieces'),
      warranty: String(getVal('p_warranty') || '').trim().slice(0, 120),
      is_hot: $('p_hot').checked,
      is_new: $('p_new').checked,
      is_new_expires_at: ($('p_new_expires_at') && $('p_new_expires_at').value)
        ? new Date($('p_new_expires_at').value).toISOString() : null,
      is_bestseller: $('p_bestseller').checked,
      is_best: $('p_bestseller').checked,
      is_featured: $('p_bestseller').checked,
      made_to_order: $('p_made_to_order').checked,
      variants: cleanVariants,
      main_variant_index: safeMainIdx,
      active: true
    };
    if (id) { product._docId = id; product.id = id; }
    try {
      await NanoStore.saveProduct(product);
      toast('✅ تم الحفظ');
      closeModal('productModal');
      renderProducts();
    } catch (e) { toast('فشل الحفظ: ' + (e.message||e), 'error'); }
  };
  window.deleteProductConfirm = async function(id) {
    if (!confirm('⚠️ تحذير: هذا الحذف نهائي ولا يمكن استرجاعه! متأكدة؟')) return;
    try { await NanoStore.deleteProduct(id); toast('تم الحذف 🗑️'); renderProducts(); }
    catch (e) { toast('فشل الحذف','error'); }
  };
  window.hideProductAdmin = async function(id) {
    try { await NanoStore.hideProduct(id); toast('تم إخفاء المنتج 👁️‍🗨️'); renderProducts(); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };
  window.unhideProductAdmin = async function(id) {
    try { await NanoStore.unhideProduct(id); toast('تم إظهار المنتج '); renderProducts(); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // Bulk add
  window.openBulkAdd = function() { setVal('bulkText',''); openModal('bulkAddModal'); };
  window.saveBulkProducts = async function() {
    const txt = getVal('bulkText').trim();
    if (!txt) { alert('اكتب منتج واحد على الأقل'); return; }
    const lines = txt.split('\n').filter(l => l.trim());
    const products = [];
    for (const line of lines) {
      const parts = line.split('|').map(x => x.trim());
      if (!parts[0] || !parts[1]) continue;
      products.push({
        name: parts[0],
        price: Number(parts[1]) || 0,
        discount_percent: Math.max(0, Math.min(99, Number(parts[2]) || 0)),
        stock: Number(parts[3]) || 0,
        description: parts[4] || '',
        active: true
      });
    }
    if (!products.length) { alert('مفيش منتجات صحيحة'); return; }
    let success = 0;
    for (const p of products) {
      try { await NanoStore.saveProduct(p); success++; } catch(e) {}
    }
    closeModal('bulkAddModal');
    toast(`✅ تم حفظ ${success} منتج من ${products.length}`);
    renderProducts();
  };

  // ========== CATEGORIES (مع دعم الصور والأيقونات) ==========
  function renderCategoriesEditor() {
    const wrap = $('categoriesEditor');
    const cats = NanoStore.getCategories();
    wrap.innerHTML = cats.map((c, i) => catRowHTML(c, i)).join('');
    bindFilePickers(wrap);
  }
  // قائمة أيقونات جاهز معروضة بشكل بصري (بدل كتابة fa-xxx يدوياً)
  const CAT_ICONS = [
    { c: 'fa-weight-scale',   label: 'تخسيس' },
    { c: 'fa-person-running', label: 'رشاقة' },
    { c: 'fa-wave-square',    label: 'موجات' },
    { c: 'fa-bolt',           label: 'تحفيز كهربي' },
    { c: 'fa-hand-holding-medical', label: 'علاج طبيعي' },
    { c: 'fa-stethoscope',    label: 'طبي' },
    { c: 'fa-wand-magic-sparkles', label: 'تجميل' },
    { c: 'fa-spa',            label: 'عناية' },
    { c: 'fa-sun',            label: 'ليزر' },
    { c: 'fa-droplet',        label: 'هيدرا' },
    { c: 'fa-syringe',        label: 'أدوات' },
    { c: 'fa-screwdriver-wrench', label: 'صيانة' },
    { c: 'fa-boxes-stacked',  label: 'مستلزمات' },
    { c: 'fa-star',           label: 'نجمة' },
    { c: 'fa-heart',          label: 'قلب' },
    { c: 'fa-gift',           label: 'هدية' },
    { c: 'fa-tag',            label: 'تاج عام' }
  ];

  function catRowHTML(c, i) {
    const id = c._docId || c.id || ('cat_'+Date.now()+'_'+i);
    const currentIcon = c.icon || 'fa-tag';
    return `<div class="cat-row-with-image" data-cat-id="${escapeHtml(id)}" style="background:#fff;padding:10px;border:1px solid var(--border);border-radius:14px;">
      <label class="cat-row-img-preview" id="catImgPrev_${escapeHtml(id)}" title="صورة القسم">
        ${c.image ? `<img src="${escapeHtml(c.image)}">` : '<i class="fas fa-image"></i>'}
        <input type="file" accept="image/*" onchange="handleCatImage(${jsArg(id)}, event)">
        ${c.image ? `<button type="button" class="cat-row-img-clear" onclick="event.stopPropagation();clearCatImage(${jsArg(id)})" title="حذف الصورة"><i class="fas fa-xmark"></i></button>` : ''}
      </label>
      <button type="button" class="cat-icon-picker-btn" onclick="openCatIconPicker(${jsArg(id)})" title="اختر أيقونة" data-field="icon-btn">
        <i class="fas ${escapeHtml(currentIcon)}"></i>
      </button>
      <input type="hidden" data-field="icon" value="${escapeHtml(currentIcon)}">
      <div class="cat-row-fields" style="display:grid;gap:6px;min-width:0;">
        <input type="text" class="form-input" placeholder="اسم القسم" value="${escapeHtml(c.name||'')}" data-field="name">
        <input type="text" class="form-input" placeholder="رابط القسم /c/…/ (slug)" title="رابط صفحة القسم على جوجل" value="${escapeHtml(c.slug||'')}" data-field="slug" data-manual="${c.slug ? '1' : ''}" dir="auto" spellcheck="false" style="font-size:0.82rem;padding:7px 10px;">
      </div>
      <input type="hidden" data-field="id" value="${escapeHtml(c.id||id)}">
      <input type="hidden" data-field="image" value="${escapeHtml(c.image||'')}">
      <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.cat-row-with-image').remove()" title="حذف"><i class="fas fa-trash"></i></button>
    </div>`;
  }

  // فاتح اختيار أيقونة بصري
  window.openCatIconPicker = function(catId) {
    const row = qs(`[data-cat-id="${catId}"]`);
    if (!row) return;
    const current = row.querySelector('[data-field="icon"]').value || 'fa-tag';
    const html = `
      <h3 style="margin:0 0 14px;color:var(--bambi-deep);text-align:center;"><i class="fas fa-icons"></i> اختر أيقونة للقسم</h3>
      <div class="cat-icon-grid">
        ${CAT_ICONS.map(ic => `
          <button type="button" class="cat-icon-pick ${ic.c === current ? 'active' : ''}" onclick="pickCatIcon(${jsArg(catId)},${jsArg(ic.c)})" title="${ic.label}">
            <i class="fas ${ic.c}"></i>
            <span>${ic.label}</span>
          </button>`).join('')}
      </div>
      <div style="display:flex;justify-content:center;margin-top:14px;">
        <button class="btn btn-ghost" onclick="closeModal('catIconPickerModal')">إلغاء</button>
      </div>`;
    $('catIconPickerBody').innerHTML = html;
    openModal('catIconPickerModal');
  };
  window.pickCatIcon = function(catId, iconClass) {
    const row = qs(`[data-cat-id="${catId}"]`);
    if (!row) return;
    row.querySelector('[data-field="icon"]').value = iconClass;
    const btn = row.querySelector('[data-field="icon-btn"]');
    if (btn) btn.innerHTML = `<i class="fas ${iconClass}"></i>`;
    closeModal('catIconPickerModal');
    toast('تم اختيار الأيقونة ');
  };
  window.handleCatImage = async function(catId, ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 6 * 1024 * 1024) { alert('الصورة كبيرة جداً.'); ev.target.value = ''; return; }
    toast('جاري الرفع...', 'info');
    try {
      const url = await uploadImage(f, 'categories');
      const row = qs(`[data-cat-id="${catId}"]`);
      if (!row) return;
      row.querySelector('[data-field="image"]').value = url;
      const prev = $('catImgPrev_' + catId);
      if (prev) {
        prev.innerHTML = `<img src="${escapeHtml(url)}"><input type="file" accept="image/*" onchange="handleCatImage(${jsArg(catId)}, event)"><button type="button" class="cat-row-img-clear" onclick="event.stopPropagation();clearCatImage(${jsArg(catId)})"><i class="fas fa-xmark"></i></button>`;
      }
      toast('تم رفع الصورة ');
    } catch (e) { toast(errMsg(e, 'فشل الرفع'), 'error'); }
    ev.target.value = '';
  };
  window.clearCatImage = function(catId) {
    const row = qs(`[data-cat-id="${catId}"]`);
    if (!row) return;
    row.querySelector('[data-field="image"]').value = '';
    const prev = $('catImgPrev_' + catId);
    if (prev) {
      prev.innerHTML = `<i class="fas fa-image"></i><input type="file" accept="image/*" onchange="handleCatImage(${jsArg(catId)}, event)">`;
    }
  };
  window.addCategoryRow = function() {
    const wrap = $('categoriesEditor');
    const newId = 'cat_'+Date.now();
    wrap.insertAdjacentHTML('beforeend', catRowHTML({ id: newId, name:'', icon:'fa-heart' }, wrap.children.length));
  };
  window.loadCatsPreset = function(key) {
    const presets = (window.STORE_CATEGORY_PRESETS || {})[key];
    if (!presets) { toast('مفيش بيانات للقالب ده'); return; }
    const wrap = $('categoriesEditor');
    wrap.innerHTML = '';
    presets.forEach((p, i) => {
      const row = { id: 'cat_'+Date.now()+'_'+i, ...p };
      wrap.insertAdjacentHTML('beforeend', catRowHTML(row, i));
    });
    toast('تم تحميل الأقسام الجاهز. اضغط حفظ لما تخلص ');
  };
  window.saveCategoriesAll = async function() {
    const rows = qsa('#categoriesEditor .cat-row-with-image');
    const existing = NanoStore.getCategories() || [];
    const list = [];
    rows.forEach(r => {
      const id = r.querySelector('[data-field="id"]').value.trim() || 'cat_'+Date.now();
      const name = r.querySelector('[data-field="name"]').value.trim();
      if (!name) return;
      const prev = existing.find(c => (c._docId || c.id) === id) || {};
      const slugInput = r.querySelector('[data-field="slug"]');
      const slug = uniqueSlug(slugify(slugInput ? slugInput.value : '') || slugify(name) || id, id, list);
      // keep fields this editor doesn't show (e.g. intro for the SEO category page)
      list.push(Object.assign({}, prev, {
        id, name, slug,
        icon: r.querySelector('[data-field="icon"]').value.trim() || 'fa-heart',
        image: r.querySelector('[data-field="image"]').value.trim()
      }));
    });
    try {
      await NanoStore.saveCategories(list);
      toast('✅ تم حفظ الأقسام');
      renderCategoriesEditor();
    } catch (e) { toast(errMsg(e, 'فشل الحفظ'), 'error'); }
  };

  // ========== COUPONS ==========
  function renderCoupons() {
    const wrap = $('couponsList');
    const list = NanoStore.getCoupons();
    if (!list.length) {
      wrap.innerHTML = `<div style="text-align:center;padding:60px 0;color:var(--text-3);"><i class="fas fa-ticket" style="font-size:3rem;opacity:0.3;"></i><p style="margin-top:14px;">مفيش كوبونات لسه. ولّد كوبون جديد من فوق ⬆️</p></div>`;
      return;
    }
    wrap.innerHTML = `<div class="coupon-grid">${list.map(c => {
      const exhausted = (Number(c.used_count)||0) >= (Number(c.max_uses)||1);
      const inactive = c.active === false;
      const expired = c.expires_at && new Date(c.expires_at).getTime() < Date.now();
      const valueDisplay = c.type === 'percent' ? `${c.value}%` : `${(c.value||0).toLocaleString('ar-EG')} ج.م`;
      return `<div class="coupon-card ${inactive?'inactive':''} ${exhausted?'exhausted':''}">
        <div class="cpn-code" onclick="copyCoupon(${jsArg(c.code)})" title="اضغط للنسخ">${escapeHtml(c.code)}</div>
        <div class="cpn-value">${escapeHtml(valueDisplay)} خصم</div>
        <div class="cpn-meta">
          <span class="cpn-pill"><i class="fas fa-recycle"></i> ${c.used_count||0}/${c.max_uses||1}</span>
          ${c.min_total ? `<span class="cpn-pill"><i class="fas fa-coins"></i> فوق ${(c.min_total).toLocaleString('ar-EG')} ج.م</span>` : ''}
          ${c.expires_at ? `<span class="cpn-pill"><i class="fas fa-calendar"></i> ${expired?'انتهى':new Date(c.expires_at).toLocaleDateString('ar-EG')}</span>` : ''}
        </div>
        <div class="cpn-actions">
          <button class="btn btn-ghost btn-sm" style="flex:1;" onclick="copyCoupon(${jsArg(c.code)})"><i class="fas fa-copy"></i> نسخ</button>
          <button class="btn btn-ghost btn-sm" onclick="toggleCoupon(${jsArg(c._docId||c.id)}, ${!inactive})"><i class="fas ${inactive?'fa-toggle-off':'fa-toggle-on'}"></i></button>
          <button class="btn btn-danger btn-sm" onclick="deleteCouponAdmin(${jsArg(c._docId||c.id)})"><i class="fas fa-trash"></i></button>
        </div>
      </div>`;
    }).join('')}</div>`;
  }
  window.copyCoupon = function(code) {
    navigator.clipboard.writeText(code).then(() => toast('✅ تم نسخ الكوبون: ' + code))
      .catch(() => alert('انسخ يدوياً: ' + code));
  };
  window.createSmartCoupon = async function() {
    const prefix = (getVal('couponPrefix')||'').trim().toUpperCase();
    const type = getVal('couponType');
    const value = Number(getVal('couponValue')) || 0;
    const minTotal = Number(getVal('couponMinTotal')) || 0;
    const singleUse = $('couponSingleUse').checked;
    const maxUses = singleUse ? 1 : (Number(getVal('couponMaxUses')) || 1);
    const expiresAt = getVal('couponExpiresAt') || null;
    if (!value || value <= 0) { alert('اكتب قيمة الخصم'); return; }
    if (type === 'percent' && value > 99) { alert('النسبة لازم أقل من 100'); return; }
    try {
      const code = NanoStore.generateCouponCode(prefix);
      await NanoStore.addCoupon({
        code, type, value,
        min_total: minTotal,
        max_uses: maxUses,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null
      });
      toast('✅ تم توليد الكوبون: ' + code);
      setVal('couponPrefix','');
      setVal('couponExpiresAt','');
      renderCoupons();
    } catch (e) { alert('فشل: ' + e.message); }
  };
  window.toggleCoupon = async function(id, deactivate) {
    try { await NanoStore.toggleCouponActive(id, !deactivate); toast('✅ تم التحديث'); renderCoupons(); }
    catch (e) { alert('مشكلة: ' + e.message); }
  };
  window.deleteCouponAdmin = async function(id) {
    if (!confirm('حذف الكوبون نهائياً؟')) return;
    try { await NanoStore.deleteCoupon(id); toast('✅ تم الحذف'); renderCoupons(); }
    catch (e) { alert('مشكلة: ' + e.message); }
  };
  $('couponSingleUse').addEventListener('change', e => {
    $('couponMaxUsesWrap').style.display = e.target.checked ? 'none' : '';
  });

  // ========== TESTIMONIALS ==========
  // ========== TESTIMONIALS — NEW TABBED LAYOUT ==========
  let _testiActiveTab = 'pending'; // pending | published | products | all
  window.setTestiTab = function(tab) {
    _testiActiveTab = tab;
    renderTestiList();
  };

  function renderTestiList() {
    const wrap = $('testiList');
    if (!wrap) return;
    const list = NanoStore.getTestimonials() || [];

    // إحصائيات
    const pendingList = list.filter(t => t && (t.pending === true || t.published === false));
    const publishedList = list.filter(t => t && t.pending !== true && t.published !== false);
    const productList = list.filter(t => t && t.product_id);

    // صف الإحصائيات
    const statsHtml = `
      <div class="testi-stats-row">
        <div class="testi-stat-card pending">
          <div class="ts-icon"><i class="fas fa-hourglass-half"></i></div>
          <div><div class="ts-value">${pendingList.length}</div><div class="ts-label">بانتظار المراجعة</div></div>
        </div>
        <div class="testi-stat-card published">
          <div class="ts-icon"><i class="fas fa-eye"></i></div>
          <div><div class="ts-value">${publishedList.length}</div><div class="ts-label">منشور في الموقع</div></div>
        </div>
        <div class="testi-stat-card product">
          <div class="ts-icon"><i class="fas fa-bag-shopping"></i></div>
          <div><div class="ts-value">${productList.length}</div><div class="ts-label">تقييمات على منتجات</div></div>
        </div>
        <div class="testi-stat-card all">
          <div class="ts-icon"><i class="fas fa-comments"></i></div>
          <div><div class="ts-value">${list.length}</div><div class="ts-label">إجمالي الآراء</div></div>
        </div>
      </div>`;

    // التبويبات
    const tabsHtml = `
      <div class="testi-tabs">
        <button class="testi-tab pending-tab ${_testiActiveTab==='pending'?'active':''}" onclick="setTestiTab('pending')">
          <i class="fas fa-hourglass-half"></i> بانتظار المراجعة
          ${pendingList.length>0?`<span class="tab-count">${pendingList.length}</span>`:''}
        </button>
        <button class="testi-tab ${_testiActiveTab==='published'?'active':''}" onclick="setTestiTab('published')">
          <i class="fas fa-eye"></i> منشور
          <span class="tab-count">${publishedList.length}</span>
        </button>
        <button class="testi-tab ${_testiActiveTab==='products'?'active':''}" onclick="setTestiTab('products')">
          <i class="fas fa-bag-shopping"></i> تقييمات على منتجات
          <span class="tab-count">${productList.length}</span>
        </button>
        <button class="testi-tab ${_testiActiveTab==='all'?'active':''}" onclick="setTestiTab('all')">
          <i class="fas fa-list"></i> الكل
          <span class="tab-count">${list.length}</span>
        </button>
      </div>`;

    // اختيار القائمة المناسبة حسب التبويب
    let active = [];
    let emptyMsg = '';
    if (_testiActiveTab === 'pending') { active = pendingList; emptyMsg = 'ما فيش آراء بانتظار المراجعة 🎉'; }
    else if (_testiActiveTab === 'published') { active = publishedList; emptyMsg = 'ما فيش آراء منشورة دلوقتي'; }
    else if (_testiActiveTab === 'products') { active = productList; emptyMsg = 'ما فيش تقييمات على منتجات'; }
    else { active = list.slice(); emptyMsg = 'ما فيش آراء'; }

    active.sort((a, b) => {
      const aPending = a.pending === true || a.published === false;
      const bPending = b.pending === true || b.published === false;
      if (_testiActiveTab === 'all') {
        if (aPending && !bPending) return -1;
        if (!aPending && bPending) return 1;
      }
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

    let body = '';
    if (!active.length) {
      body = `<div class="testi-empty-tab"><i class="far fa-comment-dots"></i>${escapeHtml(emptyMsg)}</div>`;
    } else {
      body = active.map(t => {
        const isPending = t.pending === true || t.published === false;
        const statusBadge = isPending
          ? `<span style="display:inline-block;padding:3px 10px;background:linear-gradient(135deg,var(--accent, #0F9BA8),var(--navy, #12284F));color:#fff;border-radius:99px;font-size:0.72rem;font-weight:900;"><i class="fas fa-hourglass-half"></i> بانتظار المراجعة</span>`
          : `<span style="display:inline-block;padding:3px 10px;background:linear-gradient(135deg,#34d399,#059669);color:#fff;border-radius:99px;font-size:0.72rem;font-weight:900;"><i class="fas fa-eye"></i> منشور</span>`;
        const isBrandReview = (t.review_type === 'brand') || (!t.product_name && !t.product_id);
        const productBadge = isBrandReview
          ? `<span class="testi-product-badge" style="background:linear-gradient(135deg,var(--accent, #0F9BA8),var(--navy, #12284F));color:#fff;border-color:transparent;"><i class="fas fa-crown"></i> تقييم عام للبراند</span>`
          : (t.product_name
              ? `<span class="testi-product-badge"><i class="fas fa-bag-shopping"></i> ${escapeHtml(t.product_name)}</span>`
              : '');
        const verifiedBadge = t.verified_buyer
          ? `<span class="testi-verified-badge"><i class="fas fa-circle-check"></i> عميل موثق</span>`
          : '';
        const orderInfo = t.order_number
          ? `<span style="color:#7c3aed;font-weight:700;"><i class="fas fa-receipt"></i> ${escapeHtml(t.order_number)}</span>`
          : '';
        return `
        <div class="item-row" style="${isPending ? 'background:linear-gradient(135deg,rgba(var(--brand-rgb, 18,40,79), 0.04),rgba(var(--accent-rgb, 15,155,168), 0.03));border-color:rgba(var(--brand-rgb, 18,40,79), 0.20);' : ''}">
          <div class="item-thumb"><i class="fas fa-quote-right" style="color:${isPending?'var(--navy, #12284F)':'var(--bambi-strong)'};"></i></div>
          <div class="item-info">
            <strong>${escapeHtml(t.name||'')} <span style="color:#f59e0b;">${'★'.repeat(t.rating||5)}</span> ${statusBadge} ${verifiedBadge}</strong>
            <span>${escapeHtml(t.city||'')} ${productBadge} ${orderInfo}<br>— ${escapeHtml((t.text||'').slice(0,160))}${(t.text||'').length>160?'...':''}</span>
          </div>
          <div></div>
          <div class="item-actions">
            ${isPending ? `<button class="btn btn-primary btn-sm" onclick="approveTesti(${jsArg(t._docId||'')})" title="وافق واعرضه في الموقع"><i class="fas fa-check"></i> وافق</button>` : `<button class="btn btn-ghost btn-sm" onclick="unpublishTesti(${jsArg(t._docId||'')})" title="إخفاء من الموقع"><i class="fas fa-eye-slash"></i></button>`}
            <button class="btn btn-ghost btn-sm" onclick="editTesti(${jsArg(t._docId||'')})" title="تعديل"><i class="fas fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="deleteTestiConfirm(${jsArg(t._docId||'')})" title="حذف"><i class="fas fa-trash"></i></button>
          </div>
        </div>`;
      }).join('');
    }

    const pendingNotice = (pendingList.length > 0 && _testiActiveTab !== 'pending')
      ? `<div style="background:linear-gradient(135deg,rgba(var(--brand-rgb, 18,40,79), 0.10),rgba(var(--accent-rgb, 15,155,168), 0.08));border:1px solid rgba(var(--brand-rgb, 18,40,79), 0.30);border-radius:12px;padding:12px 14px;margin-bottom:14px;display:flex;align-items:center;gap:10px;cursor:pointer;" onclick="setTestiTab('pending')">
          <i class="fas fa-bell" style="color:#7c3aed;font-size:1.2rem;"></i>
          <div style="flex:1;">
            <strong style="color:#5b21b6;">فيه ${pendingList.length} رأي بانتظار المراجعة</strong>
            <div style="color:#6b46c1;font-size:0.86rem;font-weight:600;">اضغط هنا لرؤيتهم والموافقة</div>
          </div>
          <i class="fas fa-arrow-left" style="color:#7c3aed;"></i>
        </div>` : '';

    wrap.innerHTML = statsHtml + pendingNotice + tabsHtml + body;
  }

  // ✅ الموافقة على الرأي + تحديث عداد التقييمات للمنتج
  window.approveTesti = async function(id) {
    if (!id) return;
    const t = NanoStore.getTestimonials().find(x => x._docId === id);
    if (!t) return;
    const wasPending = (t.pending === true || t.published === false);
    const updated = Object.assign({}, t, { pending: false, published: true, approved_at: new Date().toISOString() });
    try {
      await NanoStore.saveTestimonial(updated);
      if (wasPending && t.product_id) {
        try {
          const p = ((NanoStore.getAllProducts && NanoStore.getAllProducts()) || NanoStore.getProducts() || []).find(x => (x._docId || x.id) === t.product_id);
          if (p) {
            const oldCount  = Number(p.reviews_count) || 0;
            const oldRating = Number(p.rating) || 0;
            const newCount  = oldCount + 1;
            const newRating = oldCount > 0
              ? Math.round(((oldRating * oldCount + (Number(t.rating)||5)) / newCount) * 10) / 10
              : (Number(t.rating)||5);
            const updatedProduct = Object.assign({}, p, { reviews_count: newCount, rating: newRating });
            await NanoStore.saveProduct(updatedProduct);
          }
        } catch(e) { console.warn('تعذر تحديث عداد تقييمات المنتج', e); }
      }
      toast('✅ تم نشر الرأي في الموقع');
      renderTestiList();
    } catch (e) {
      toast('فشل النشر', 'error');
    }
  };

  // ✅ إخفاء الرأي من الموقع (بدون حذف)
  window.unpublishTesti = async function(id) {
    if (!id) return;
    const t = NanoStore.getTestimonials().find(x => x._docId === id);
    if (!t) return;
    const updated = Object.assign({}, t, { pending: true, published: false });
    try {
      await NanoStore.saveTestimonial(updated);
      toast('✅ تم إخفاء الرأي من الموقع');
      renderTestiList();
    } catch (e) {
      toast('فشل', 'error');
    }
  };
  window.openTestiModal = function() {
    setVal('t_id',''); setVal('t_name',''); setVal('t_city',''); setVal('t_rating',5); setVal('t_text','');
    if ($('t_published')) $('t_published').checked = true;
    openModal('testiModal');
  };
  window.editTesti = function(id) {
    const t = NanoStore.getTestimonials().find(x => x._docId === id);
    if (!t) return;
    setVal('t_id', t._docId); setVal('t_name', t.name); setVal('t_city', t.city);
    setVal('t_rating', t.rating||5); setVal('t_text', t.text);
    if ($('t_published')) {
      const isPending = t.pending === true || t.published === false;
      $('t_published').checked = !isPending;
    }
    openModal('testiModal');
  };
  window.saveTestiForm = async function() {
    const published = $('t_published') ? $('t_published').checked : true;
    const data = {
      _docId: getVal('t_id') || undefined,
      name: getVal('t_name').trim(),
      city: getVal('t_city').trim(),
      rating: Number(getVal('t_rating'))||5,
      text: getVal('t_text').trim(),
      published: published,
      pending: !published
    };
    if (!data.name || !data.text) { toast('املأ الاسم والنص', 'error'); return; }
    try { await NanoStore.saveTestimonial(data); toast('تم الحفظ'); closeModal('testiModal'); renderTestiList(); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };
  window.deleteTestiConfirm = async function(id) {
    if (!id) { toast('معرّف الرأي غير صالح', 'error'); return; }
    if (!confirm('احذف الرأي ده؟')) return;
    try { await NanoStore.deleteTestimonial(id); toast('تم الحذف'); renderTestiList(); }
    catch (e) { toast('فشل: ' + (e && e.message ? e.message : ''),'error'); }
  };

  // ========== HERO ==========
  // SBT: بيانات الهيرو (الاسم، الصورة، الشعار، زر الدعوة) ثابتة في js/site-config.js
  // ومش بتتعدل من لوحة التحكم ولا من قاعدة البيانات.
  function loadHero() {
    const h = SITE.hero || {};
    const set = (id, v) => { const el = $(id); if (el) el.value = v == null ? '' : String(v); };
    set('hero_ro_word_1', h.word_1);
    set('hero_ro_word_2', h.word_2);
    set('hero_ro_tagline', h.tagline);
    set('hero_ro_cta_text', h.cta_text);
    set('hero_ro_cta_href', h.cta_href);
    set('hero_ro_image', h.image);
    const prev = $('hero_ro_preview');
    if (prev && h.image) prev.innerHTML = '<img src="' + escapeHtml(h.image) + '" alt="" style="max-height:180px;width:auto;object-fit:contain;">';
  }
  window.saveHero = async function() {
    toast('بيانات الهيرو ثابتة في ملف js/site-config.js — عدّلها من هناك', 'info');
  };

  // ========== COLLECTIONS ==========
  function loadCollections() {
    const list = NanoStore.getSettings().collections || [];
    const wrap = $('collectionsEditor');
    wrap.innerHTML = '';
    list.forEach(c => addCollectionRow(c));
    if (!list.length) { addCollectionRow(); addCollectionRow(); }
    bindFilePickers();
  }
  window.addCollectionRow = function(c) {
    c = c || { eyebrow:'', title:'', text:'', cta_text:'تسوق', cta_icon:'fa-arrow-left', image:'' };
    const idx = qsa('#collectionsEditor > .col-row').length;
    const wrap = $('collectionsEditor');
    const row = document.createElement('div');
    row.className = 'col-row card';
    row.style.background = '#fff';
    row.style.padding = '14px';
    row.style.marginBottom = '10px';
    row.style.border = '1px solid var(--border)';
    row.style.borderRadius = '14px';
    row.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <strong style="color:var(--bambi-deep);">بانر #${idx+1}</strong>
        <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.col-row').remove()"><i class="fas fa-trash"></i></button>
      </div>
      <div class="form-row">
        <input type="text" class="form-input" placeholder="Eyebrow" data-field="eyebrow" value="${escapeHtml(c.eyebrow||'')}">
        <input type="text" class="form-input" placeholder="العنوان" data-field="title" value="${escapeHtml(c.title||'')}">
      </div>
      <textarea class="form-textarea" placeholder="النص" data-field="text" style="margin-top:8px;">${escapeHtml(c.text||'')}</textarea>
      <div class="form-row" style="margin-top:8px;">
        <input type="text" class="form-input" placeholder="نص الزر" data-field="cta_text" value="${escapeHtml(c.cta_text||'')}">
        <input type="text" class="form-input" placeholder="أيقونة الزر" data-field="cta_icon" value="${escapeHtml(c.cta_icon||'fa-arrow-left')}">
      </div>
      <div class="image-pick-wrap" style="margin-top:8px;">
        <div class="image-preview" id="prev_col_image_${idx}">${c.image?`<img src="${escapeHtml(c.image)}">`:'<i class="fas fa-image"></i>'}</div>
        <div class="image-pick-actions">
          <input type="text" class="form-input" placeholder="رابط الصورة" data-field="image" id="col_image_${idx}" value="${escapeHtml(c.image||'')}">
          <input type="file" accept="image/*" data-target="col_image_${idx}">
        </div>
      </div>`;
    wrap.appendChild(row);
    bindFilePickers(row);
    row.querySelector('[data-field="image"]').addEventListener('input', e => {
      const prev = $('prev_col_image_'+idx);
      if (prev) prev.innerHTML = e.target.value ? `<img src="${escapeHtml(e.target.value)}">` : '<i class="fas fa-image"></i>';
    });
  };
  window.saveCollections = async function() {
    const collections = qsa('#collectionsEditor .col-row').map(r => ({
      eyebrow: r.querySelector('[data-field="eyebrow"]').value.trim(),
      title: r.querySelector('[data-field="title"]').value.trim(),
      text: r.querySelector('[data-field="text"]').value.trim(),
      cta_text: r.querySelector('[data-field="cta_text"]').value.trim(),
      cta_icon: r.querySelector('[data-field="cta_icon"]').value.trim() || 'fa-arrow-left',
      image: r.querySelector('[data-field="image"]').value.trim()
    })).filter(c => c.title);
    try { await NanoStore.saveSettings({ collections }); toast('✅ تم الحفظ'); }
    catch (e) { toast('فشل','error'); }
  };

  // ========== TRUST ==========
  function loadTrust() {
    const list = NanoStore.getSettings().trust || [];
    const wrap = $('trustEditor');
    wrap.innerHTML = '';
    list.forEach(t => addTrustRow(t));
  }
  // ✅ اختيار أيقونة بصري (بدل كتابة fa-xxx يدوياً)
  const COMMON_ICONS = [
    'fa-star','fa-heart','fa-gem','fa-truck-fast','fa-shield-halved','fa-rotate-left',
    'fa-headset','fa-tags','fa-gift','fa-bag-shopping','fa-crown','fa-paintbrush',
    'fa-house-chimney','fa-baby','fa-ring','fa-feather','fa-bullhorn','fa-bolt',
    'fa-fire','fa-cake-candles','fa-mug-hot','fa-flower','fa-tag','fa-circle-check',
    'fa-thumbs-up','fa-medal','fa-award','fa-percent','fa-cart-plus','fa-shipping-fast',
  ];
  function iconPickHTML(field, currentIcon, rowId) {
    return `<button type="button" class="cat-icon-picker-btn" data-field-btn="${field}" data-row-id="${rowId}" onclick="openGenericIconPicker(this,'${field}')" title="اختر أيقونة">
      <i class="fas ${escapeHtml(currentIcon)}"></i>
    </button>
    <input type="hidden" data-field="${field}" value="${escapeHtml(currentIcon)}">`;
  }
  let _iconPickerTargetBtn = null;
  window.openGenericIconPicker = function(btn) {
    _iconPickerTargetBtn = btn;
    const current = btn.nextElementSibling ? btn.nextElementSibling.value : 'fa-star';
    const html = `
      <h3 style="margin:0 0 14px;color:var(--bambi-deep);text-align:center;"><i class="fas fa-icons"></i> اختر أيقونة</h3>
      <div class="cat-icon-grid">
        ${COMMON_ICONS.map(ic => `
          <button type="button" class="cat-icon-pick ${ic === current ? 'active' : ''}" onclick="pickGenericIcon('${ic}')">
            <i class="fas ${ic}"></i>
            <span>${ic.replace('fa-','')}</span>
          </button>`).join('')}
      </div>
      <div style="display:flex;justify-content:center;margin-top:14px;">
        <button class="btn btn-ghost" onclick="closeModal('catIconPickerModal')">إلغاء</button>
      </div>`;
    $('catIconPickerBody').innerHTML = html;
    openModal('catIconPickerModal');
  };
  window.pickGenericIcon = function(iconClass) {
    if (!_iconPickerTargetBtn) return;
    const hidden = _iconPickerTargetBtn.nextElementSibling;
    if (hidden) hidden.value = iconClass;
    _iconPickerTargetBtn.innerHTML = `<i class="fas ${iconClass}"></i>`;
    closeModal('catIconPickerModal');
    toast('تم اختيار الأيقونة ');
  };

  window.addTrustRow = function(t) {
    t = t || { icon:'fa-star', title:'', sub:'' };
    const wrap = $('trustEditor');
    const row = document.createElement('div');
    row.className = 'repeater-row';
    row.style.gridTemplateColumns = '64px 1fr 1.5fr auto';
    row.innerHTML = `
      ${iconPickHTML('icon', t.icon || 'fa-star', 'trust-' + Date.now() + Math.random().toString(36).slice(2,6))}
      <input type="text" placeholder="العنوان" value="${escapeHtml(t.title||'')}" data-field="title">
      <input type="text" placeholder="الوصف" value="${escapeHtml(t.sub||'')}" data-field="sub">
      <button type="button" class="btn btn-danger btn-sm" onclick="this.parentNode.remove()"><i class="fas fa-trash"></i></button>`;
    wrap.appendChild(row);
  };
  window.saveTrust = async function() {
    const trust = qsa('#trustEditor .repeater-row').map(r => ({
      icon: r.querySelector('[data-field="icon"]').value.trim() || 'fa-star',
      title: r.querySelector('[data-field="title"]').value.trim(),
      sub: r.querySelector('[data-field="sub"]').value.trim()
    })).filter(t => t.title);
    try { await NanoStore.saveSettings({ trust }); toast('✅ تم الحفظ'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== WHY ==========
  function loadWhy() {
    const w = NanoStore.getSettings().why || {};
    setVal('why_eyebrow', w.eyebrow);
    setVal('why_title_part1', w.title_part1);
    setVal('why_title_part2', w.title_part2);
    setVal('why_subtitle', w.subtitle);
    const wrap = $('whyEditor');
    wrap.innerHTML = '';
    (w.cards || []).forEach(c => addWhyRow(c));
  }
  window.addWhyRow = function(c) {
    c = c || { icon:'fa-heart', title:'', text:'' };
    const wrap = $('whyEditor');
    const row = document.createElement('div');
    row.className = 'repeater-row';
    row.style.gridTemplateColumns = '64px 1fr 2fr auto';
    row.style.marginBottom = '8px';
    row.innerHTML = `
      ${iconPickHTML('icon', c.icon || 'fa-heart', 'why-' + Date.now() + Math.random().toString(36).slice(2,6))}
      <input type="text" placeholder="العنوان" value="${escapeHtml(c.title||'')}" data-field="title">
      <input type="text" placeholder="النص" value="${escapeHtml(c.text||'')}" data-field="text">
      <button type="button" class="btn btn-danger btn-sm" onclick="this.parentNode.remove()"><i class="fas fa-trash"></i></button>`;
    wrap.appendChild(row);
  };
  window.saveWhy = async function() {
    const cards = qsa('#whyEditor .repeater-row').map(r => ({
      icon: r.querySelector('[data-field="icon"]').value.trim() || 'fa-heart',
      title: r.querySelector('[data-field="title"]').value.trim(),
      text: r.querySelector('[data-field="text"]').value.trim()
    })).filter(c => c.title);
    const why = {
      eyebrow: getVal('why_eyebrow'), title_part1: getVal('why_title_part1'),
      title_part2: getVal('why_title_part2'), subtitle: getVal('why_subtitle'), cards
    };
    try { await NanoStore.saveSettings({ why }); toast('✅ تم الحفظ'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== TICKER ==========
  window.openAnnIconPicker = function() {
    const current = getVal('ann_icon') || 'fa-truck-fast';
    const html = `
      <h3 style="margin:0 0 14px;color:var(--bambi-deep);text-align:center;"><i class="fas fa-icons"></i> اختر أيقونة الإعلان</h3>
      <div class="cat-icon-grid">
        ${COMMON_ICONS.map(ic => `
          <button type="button" class="cat-icon-pick ${ic === current ? 'active' : ''}" onclick="pickAnnIcon('${ic}')">
            <i class="fas ${ic}"></i>
            <span>${ic.replace('fa-','')}</span>
          </button>`).join('')}
      </div>
      <div style="display:flex;justify-content:center;margin-top:14px;">
        <button class="btn btn-ghost" onclick="closeModal('catIconPickerModal')">إلغاء</button>
      </div>`;
    $('catIconPickerBody').innerHTML = html;
    openModal('catIconPickerModal');
  };
  window.pickAnnIcon = function(iconClass) {
    setVal('ann_icon', iconClass);
    const btn = $('ann_icon_btn');
    if (btn) btn.innerHTML = `<i class="fas ${iconClass}"></i>`;
    closeModal('catIconPickerModal');
    toast('تم اختيار الأيقونة ');
  };
  function loadTicker() {
    const a = NanoStore.getSettings().announcement || {};
    const tk = NanoStore.getSettings().ticker || {};
    setVal('ann_enabled', a.enabled === false ? 'false' : 'true');
    setVal('ann_icon', a.icon || 'fa-truck-fast');
    const annBtn = $('ann_icon_btn');
    if (annBtn) annBtn.innerHTML = `<i class="fas ${a.icon || 'fa-truck-fast'}"></i>`;
    setVal('ann_text', a.text || '');
    setVal('ticker_enabled', tk.enabled === false ? 'false' : 'true');
    const wrap = $('tickerItemsEditor');
    wrap.innerHTML = '';
    (tk.items || []).forEach(it => addTickerRow(it));
  }
  window.addTickerRow = function(it) {
    it = it || { icon:'fa-star', text:'' };
    const wrap = $('tickerItemsEditor');
    const row = document.createElement('div');
    row.className = 'repeater-row';
    row.style.gridTemplateColumns = '64px 1fr auto';
    row.innerHTML = `
      ${iconPickHTML('icon', it.icon || 'fa-star', 'ticker-' + Date.now() + Math.random().toString(36).slice(2,6))}
      <input type="text" placeholder="النص" value="${escapeHtml(it.text||'')}" data-field="text">
      <button type="button" class="btn btn-danger btn-sm" onclick="this.parentNode.remove()"><i class="fas fa-trash"></i></button>`;
    wrap.appendChild(row);
  };
  window.saveTicker = async function() {
    const announcement = {
      enabled: getVal('ann_enabled') === 'true',
      icon: getVal('ann_icon').trim() || 'fa-truck-fast',
      text: getVal('ann_text').trim()
    };
    const tickerItems = qsa('#tickerItemsEditor .repeater-row').map(r => ({
      icon: r.querySelector('[data-field="icon"]').value.trim() || 'fa-star',
      text: r.querySelector('[data-field="text"]').value.trim()
    })).filter(it => it.text);
    const ticker = { enabled: getVal('ticker_enabled') === 'true', items: tickerItems };
    try { await NanoStore.saveSettings({ announcement, ticker }); toast('✅ تم الحفظ'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== CTA ==========
  function loadCta() {
    const c = NanoStore.getSettings().cta_banner || {};
    setVal('cta_enabled', c.enabled === false ? 'false' : 'true');
    setVal('cta_title_part1', c.title_part1);
    setVal('cta_title_part2', c.title_part2);
    setVal('cta_text', c.text);
    setVal('cta_button_text', c.button_text);
  }
  window.saveCta = async function() {
    const cta_banner = {
      enabled: getVal('cta_enabled') === 'true',
      title_part1: getVal('cta_title_part1'),
      title_part2: getVal('cta_title_part2'),
      text: getVal('cta_text'),
      button_text: getVal('cta_button_text')
    };
    try { await NanoStore.saveSettings({ cta_banner }); toast('✅ تم الحفظ'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== FOOTER ==========
  function loadFooter() {
    const f = NanoStore.getSettings().footer || {};
    setVal('footer_tagline', f.tagline);
    setVal('footer_insta', (f.socials && f.socials.instagram) || '');
    setVal('footer_fb', (f.socials && f.socials.facebook) || '');
    setVal('footer_tiktok', (f.socials && f.socials.tiktok) || '');
  }
  window.saveFooter = async function() {
    const footer = {
      tagline: getVal('footer_tagline'),
      socials: {
        instagram: getVal('footer_insta'),
        facebook: getVal('footer_fb'),
        tiktok: getVal('footer_tiktok')
      }
    };
    try { await NanoStore.saveSettings({ footer }); toast('✅ تم الحفظ'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== CUSTOMER SERVICE MODAL CONTENT ==========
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
  function getCustomerServiceSettings() {
    const current = NanoStore.getSettings().customer_service || {};
    return Object.assign({}, DEFAULT_CUSTOMER_SERVICE, current, {
      return_policy: Object.assign({}, DEFAULT_CUSTOMER_SERVICE.return_policy, current.return_policy || {}),
      shipping_policy: Object.assign({}, DEFAULT_CUSTOMER_SERVICE.shipping_policy, current.shipping_policy || {}),
      faq: Array.isArray(current.faq) ? current.faq : DEFAULT_CUSTOMER_SERVICE.faq
    });
  }
  function loadCustomerService() {
    const c = getCustomerServiceSettings();
    setVal('customer_service_title', c.title);
    setVal('customer_service_intro', c.intro);
    setVal('customer_service_return_title', c.return_policy.title);
    setVal('customer_service_return_body', c.return_policy.body);
    setVal('customer_service_shipping_title', c.shipping_policy.title);
    setVal('customer_service_shipping_body', c.shipping_policy.body);
    const enabled = $('customer_service_enabled');
    if (enabled) enabled.checked = c.enabled !== false;
    const wrap = $('customerServiceFaqEditor');
    if (!wrap) return;
    wrap.innerHTML = '';
    (c.faq.length ? c.faq : [{ question: '', answer: '' }]).forEach(item => addCustomerServiceFaq(item.question, item.answer));
  }
  window.addCustomerServiceFaq = function(question = '', answer = '') {
    const wrap = $('customerServiceFaqEditor');
    if (!wrap) return;
    const row = document.createElement('div');
    row.className = 'customer-service-faq-row';
    row.innerHTML = `
      <div class="form-group" style="margin-bottom:0;">
        <label class="form-label">السؤال</label>
        <input type="text" class="form-input" data-faq-question placeholder="اكتب السؤال" value="${escapeHtml(question)}">
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <label class="form-label">الإجابة</label>
        <textarea class="form-textarea" data-faq-answer placeholder="اكتب الإجابة">${escapeHtml(answer)}</textarea>
      </div>
      <button type="button" class="btn btn-danger btn-icon btn-rm" title="حذف السؤال" aria-label="حذف السؤال"><i class="fas fa-trash"></i></button>`;
    row.querySelector('.btn-rm').addEventListener('click', () => {
      row.remove();
      if (!wrap.children.length) addCustomerServiceFaq('', '');
    });
    wrap.appendChild(row);
  };
  function collectCustomerServiceFaq() {
    const wrap = $('customerServiceFaqEditor');
    if (!wrap) return [];
    return Array.from(wrap.querySelectorAll('.customer-service-faq-row')).map(row => ({
      question: (row.querySelector('[data-faq-question]') || {}).value.trim(),
      answer: (row.querySelector('[data-faq-answer]') || {}).value.trim()
    })).filter(item => item.question || item.answer);
  }
  window.saveCustomerService = async function() {
    const customer_service = {
      enabled: $('customer_service_enabled') ? $('customer_service_enabled').checked : true,
      title: getVal('customer_service_title').trim() || DEFAULT_CUSTOMER_SERVICE.title,
      intro: getVal('customer_service_intro').trim() || DEFAULT_CUSTOMER_SERVICE.intro,
      return_policy: {
        title: getVal('customer_service_return_title').trim() || DEFAULT_CUSTOMER_SERVICE.return_policy.title,
        body: getVal('customer_service_return_body').trim() || DEFAULT_CUSTOMER_SERVICE.return_policy.body
      },
      shipping_policy: {
        title: getVal('customer_service_shipping_title').trim() || DEFAULT_CUSTOMER_SERVICE.shipping_policy.title,
        body: getVal('customer_service_shipping_body').trim() || DEFAULT_CUSTOMER_SERVICE.shipping_policy.body
      },
      faq: collectCustomerServiceFaq()
    };
    try { await NanoStore.saveSettings({ customer_service }); toast('✅ تم حفظ محتوى نافذة خدمة العميل'); }
    catch (e) { toast(errMsg(e, 'فشل حفظ المحتوى'), 'error'); }
  };

  // ========== BRAND / SHOP ==========
  // 🚚 قائمة المحافظات المصري
  const EGYPT_GOVERNORATES = [
    'القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'الشرقية', 'القليوبية',
    'كفر الشيخ', 'الغربية', 'المنوفية', 'البحيرة', 'الإسماعيلية', 'بورسعيد',
    'السويس', 'دمياط', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط',
    'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد',
    'مطروح', 'شمال سيناء', 'جنوب سيناء'
  ];
  function loadBrand() {
    const s = NanoStore.getSettings();
    const b = s.brand || {};
    setVal('brand_name_ar', b.name_ar);
    setVal('brand_name_en', b.name_en);
    setVal('brand_tagline', b.tagline);
    setVal('brand_logo', b.logo);
    setVal('brand_whatsapp', b.whatsapp);
    setVal('brand_email', b.email);
    setVal('brand_location', b.location);
    const sh = s.shop || {};
    setVal('shop_shipping_cost', sh.shipping_cost);
    setVal('shop_free_over', sh.free_shipping_over);
    setVal('shop_currency', sh.currency);
    setVal('shop_locale', sh.currency_locale);
    $('shop_open').checked = sh.open !== false;
    // ✅ تحميل إعدادات الاسترجاع (7 / 14 / 0 = مقفول)
    if ($('shop_return_window_days')) {
      var rwd = (sh.return_window_days === 0 || sh.return_window_days === '0') ? 0 : (Number(sh.return_window_days) || 7);
      if ([0,7,14].indexOf(rwd) === -1) rwd = 7;
      $('shop_return_window_days').value = String(rwd);
    }
    // 🚚 تحميل أسعار الشحن حسب المحافظة
    renderShippingRatesEditor(sh.shipping_rates || {});
    updateImagePreview('brand_logo');
    ['brand_name_ar','brand_name_en','brand_tagline','brand_logo','brand_whatsapp','brand_email','brand_location'].forEach(id => {
      const el = $(id); if (el) { el.readOnly = true; el.setAttribute('aria-readonly', 'true'); }
    });
    bindFilePickers();
  }
  // 🚚 محرر أسعار الشحن حسب المحافظة
  function renderShippingRatesEditor(rates) {
    const wrap = $('shippingRatesEditor');
    if (!wrap) return;
    wrap.innerHTML = EGYPT_GOVERNORATES.map(gov => {
      const val = rates[gov] != null ? rates[gov] : '';
      return `<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:#fff;border:1px solid var(--border);border-radius:10px;">
        <span style="flex:1;font-weight:700;font-size:0.88rem;">${escapeHtml(gov)}</span>
        <input type="number" class="form-input" data-gov="${escapeHtml(gov)}" value="${escapeHtml(String(val))}" placeholder="—" style="width:80px;text-align:center;" min="0">
        <span style="font-size:0.78rem;color:var(--text-3);font-weight:700;">ج.م</span>
      </div>`;
    }).join('');
  }
  function collectShippingRates() {
    const wrap = $('shippingRatesEditor');
    if (!wrap) return {};
    const rates = {};
    qsa('input[data-gov]', wrap).forEach(inp => {
      const gov = inp.dataset.gov;
      const v = inp.value.trim();
      if (v !== '') {
        const num = Number(v);
        if (!isNaN(num) && num >= 0) rates[gov] = num;
      }
    });
    return rates;
  }
  window.saveBrand = async function() {
    // SBT: بيانات البراند ثابتة في js/site-config.js — بنحفظ إعدادات المتجر بس
    const shop = Object.assign(NanoStore.getSettings().shop || {}, {
      shipping_cost: Number(getVal('shop_shipping_cost'))||0,
      free_shipping_over: Number(getVal('shop_free_over'))||0,
      shipping_rates: collectShippingRates(),
      currency: getVal('shop_currency') || 'ج.م',
      currency_locale: getVal('shop_locale') || 'ar-EG',
      open: $('shop_open').checked,
      return_window_days: (function(){
        var v = $('shop_return_window_days') ? Number($('shop_return_window_days').value) : 7;
        if ([0,7,14].indexOf(v) === -1) v = 7;
        return v;
      })()
    });
    try { await NanoStore.saveSettings({ shop }); toast('✅ تم الحفظ'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== PAYMENT SETTINGS ==========
  function loadPayment() {
    const sh = NanoStore.getSettings().shop || {};
    // ✅ تحميل تفعيل طرق الدفع
    if ($('shop_enable_cod')) $('shop_enable_cod').checked = sh.enable_cod !== false;
    if ($('shop_enable_deposit')) $('shop_enable_deposit').checked = sh.enable_deposit !== false;
    if ($('shop_enable_online_full')) $('shop_enable_online_full').checked = sh.enable_online_full !== false;
    const wrap = $('vodaNumsEditor');
    wrap.innerHTML = '';
    const nums = (sh.vodafone_numbers || []).filter(Boolean);
    if (nums.length) nums.forEach(n => addVodaRow(n));
    else addVodaRow('');
    setVal('shop_instapay_handle', sh.instapay_handle);
    setVal('shop_instapay_link', sh.instapay_link);
  }
  window.addVodaRow = function(value = '') {
    const wrap = $('vodaNumsEditor');
    const row = document.createElement('div');
    row.className = 'voda-num-row';
    row.innerHTML = `
      <input type="tel" placeholder="01xxxxxxxxx" value="${escapeHtml(value)}">
      <button type="button" class="btn-rm" title="حذف"><i class="fas fa-trash"></i></button>`;
    row.querySelector('.btn-rm').addEventListener('click', () => {
      row.remove();
      if ($('vodaNumsEditor').children.length === 0) addVodaRow('');
    });
    wrap.appendChild(row);
  };
  function collectVodaNums() {
    return Array.from($('vodaNumsEditor').querySelectorAll('input')).map(i => i.value.trim()).filter(Boolean);
  }
  window.savePayment = async function() {
    const shop = Object.assign(NanoStore.getSettings().shop || {}, {
      // ✅ حفظ تفعيل طرق الدفع
      enable_cod: $('shop_enable_cod') ? $('shop_enable_cod').checked : true,
      enable_deposit: $('shop_enable_deposit') ? $('shop_enable_deposit').checked : true,
      enable_online_full: $('shop_enable_online_full') ? $('shop_enable_online_full').checked : true,
      vodafone_numbers: collectVodaNums(),
      instapay_handle: getVal('shop_instapay_handle').trim(),
      instapay_link: getVal('shop_instapay_link').trim()
    });
    try { await NanoStore.saveSettings({ shop }); toast('✅ تم حفظ إعدادات الدفع'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== EMAIL (BREVO) SETTINGS ==========
  function loadEmailSettings() {
    const e = NanoStore.getSettings().email || {};
    setVal('em_api_key', e.brevo_api_key || '');
    setVal('em_sender_email', e.brevo_sender_email || '');
    setVal('em_sender_name', e.brevo_sender_name || '');
    $('em_notify_order_confirm').checked = e.notify_order_confirm !== false;
    $('em_notify_processing').checked    = e.notify_processing !== false;
    $('em_notify_shipped').checked       = e.notify_shipped !== false;
    $('em_notify_delivered').checked     = e.notify_delivered !== false;
    $('em_notify_cancelled').checked     = e.notify_cancelled === true;
    $('em_notify_paid').checked          = e.notify_paid !== false;
    $('em_notify_return_approved').checked = e.notify_return_approved !== false;
    $('em_notify_return_rejected').checked = e.notify_return_rejected !== false;
    setVal('em_test_to', NanoStore.getSettings().brand && NanoStore.getSettings().brand.email || '');
  }
  window.saveEmailSettings = async function() {
    const email = {
      brevo_api_key:      getVal('em_api_key').trim(),
      brevo_sender_email: getVal('em_sender_email').trim(),
      brevo_sender_name:  getVal('em_sender_name').trim() || BRAND_NAME,
      notify_order_confirm:    $('em_notify_order_confirm').checked,
      notify_processing:       $('em_notify_processing').checked,
      notify_shipped:          $('em_notify_shipped').checked,
      notify_delivered:        $('em_notify_delivered').checked,
      notify_cancelled:        $('em_notify_cancelled').checked,
      notify_paid:             $('em_notify_paid').checked,
      notify_return_approved:  $('em_notify_return_approved').checked,
      notify_return_rejected:  $('em_notify_return_rejected').checked
    };
    try { await NanoStore.saveSettings({ email }); toast('✅ تم حفظ إعدادات Brevo'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };
  window.sendTestEmail = async function() {
    const to = (getVal('em_test_to') || '').trim();
    if (!to) { toast('اكتب إيميل للاختبار', 'error'); return; }
    if (!window.RodyEmail || !RodyEmail.isConfigured()) {
      toast('احفظ بيانات Brevo الأول', 'error');
      return;
    }
    toast('جاري الإرسال...', 'info');
    try {
      const r = await RodyEmail.sendTest(to);
      if (r.ok) toast('✅ تم إرسال الإيميل! تأكد من الـ Inbox / Spam');
      else toast('فشل: ' + (r.reason || 'مشكلة'), 'error');
    } catch (e) { toast('فشل: ' + e.message, 'error'); }
  };

  // ========== INVOICE TEMPLATE ==========
  function loadInvoiceTemplates() {
    const wrap = $('invoiceTemplatePicker');
    if (!wrap) return;
    const current = NanoStore.getSettings().invoice_template || 'receipt';
    const tpls = RodyInvoice.listTemplates();
    wrap.innerHTML = tpls.map(t => `
      <div class="invoice-template-card ${t.id === current ? 'active' : ''}" onclick="selectInvoiceTemplate(${jsArg(t.id)})" data-tpl="${escapeHtml(t.id)}">
        <div class="tpl-name">${escapeHtml(t.name)}</div>
        <div class="tpl-desc">${escapeHtml(t.desc)}</div>
      </div>
    `).join('');
  }
  let _selectedInvoiceTpl = null;
  window.selectInvoiceTemplate = function(id) {
    _selectedInvoiceTpl = id;
    qsa('#invoiceTemplatePicker .invoice-template-card').forEach(c => {
      c.classList.toggle('active', c.dataset.tpl === id);
    });
  };
  window.saveInvoiceTemplate = async function() {
    const id = _selectedInvoiceTpl || NanoStore.getSettings().invoice_template || 'receipt';
    try { await NanoStore.saveSettings({ invoice_template: id }); toast('✅ تم تغيير شكل الفاتورة'); }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // ========== BACKUP ==========
  function loadBackup() { /* nothing */ }
  window.exportBackup = async function() {
    try {
      const data = await NanoStore.exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `sbt-backup-${new Date().toISOString().slice(0,10)}.json`; a.click();
      URL.revokeObjectURL(url);
      toast('✅ تم تنزيل النسخة الاحتياطية');
    } catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };
  window.importBackup = function(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (!confirm('هتستبدل البيانات الحالية بالنسخة الاحتياطية. متأكدة؟')) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        await NanoStore.importAllData(data);
        toast('✅ تم استرجاع البيانات');
      } catch (e) { alert('❌ الملف مش صحيح: ' + e.message); }
    };
    reader.readAsText(f);
    ev.target.value = '';
  };

  // ========== ACCOUNT ==========
  async function loadAccount() {
    const c = await NanoStore._getCredentials();
    const u = NanoStore.getCurrentUser && NanoStore.getCurrentUser();
    setVal('acc_email', (c && c.email) || (u && u.email) || '');
    setVal('acc_password', '');
  }
  window.changeCredentials = async function() {
    const email = getVal('acc_email').trim();
    const pass = getVal('acc_password');
    if (!email || !pass || pass.length < 8) { toast('املأ إيميل وكلمة سر من 8 حروف على الأقل', 'error'); return; }
    try {
      const r = await NanoStore.changeCredentials(email, pass);
      toast(r && r.emailPending
        ? '✅ كلمة السر اتغيرت — وبعتنالك رسالة تأكيد على الإيميل الجديد، الإيميل هيتغير بعد ما تأكده'
        : '✅ تم التحديث');
      setVal('acc_password', '');
    }
    catch (e) { toast(errMsg(e, 'فشل'), 'error'); }
  };

  // =====================================================================
  // 🧰 Helpers shared by: تقرير المبيعات + السلات المتروكة + الصيانة
  // =====================================================================
  const fmtNum = (n) => Number(n || 0).toLocaleString('ar-EG');
  let _compactFmt = null;
  function fmtCompact(n) {
    try {
      if (!_compactFmt) _compactFmt = new Intl.NumberFormat('ar-EG', { notation: 'compact', maximumFractionDigits: 1 });
      return _compactFmt.format(n);
    } catch (e) { return fmtNum(Math.round(n)); }
  }
  function fmtPct(n, digits) {
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('ar-EG', { maximumFractionDigits: digits == null ? 1 : digits }) + '٪';
  }
  // Egyptian Arabic counting: 1 → «ساعة»، 2 → «ساعتين»، 3–10 → «٥ ساعات»، 11+ → «١٥ ساعة»
  function arCount(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    return fmtNum(n) + ' ' + (n >= 3 && n <= 10 ? few : many);
  }
  function relTime(iso) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return '-';
    const mins = Math.floor(Math.max(0, Date.now() - t) / 60000);
    if (mins < 1) return 'دلوقتي';
    if (mins < 60) return 'من ' + arCount(mins, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return 'من ' + arCount(hrs, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
    const days = Math.floor(hrs / 24);
    if (days === 1) return 'امبارح';
    if (days < 30) return 'من ' + arCount(days, 'يوم', 'يومين', 'أيام', 'يوم');
    return fmtDate(iso);
  }
  function loadingHtml(text) {
    return `<div class="rpt-loading"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> ${escapeHtml(text || 'جاري التحميل...')}</div>`;
  }
  // a clear message when the table isn't created yet (TABLE_MISSING) or the database can't be reached
  function dbNoticeHtml(e, retryFn) {
    const missing = e && e.code === 'TABLE_MISSING';
    return `<div class="db-notice${missing ? ' is-setup' : ''}">
      <i class="fas ${missing ? 'fa-database' : 'fa-triangle-exclamation'}" aria-hidden="true"></i>
      <div>
        <strong>${missing ? 'محتاج خطوة إعداد مرة واحدة' : 'تعذّر التحميل'}</strong>
        <p>${escapeHtml(errMsg(e, (e && e.message) || 'حصل خطأ غير معروف'))}</p>
        <button type="button" class="btn btn-primary btn-sm" onclick="${retryFn}()"><i class="fas fa-rotate"></i> إعادة المحاولة</button>
      </div>
    </div>`;
  }
  function setNavBadge(id, n) {
    const b = $(id);
    if (!b) return;
    if (n > 0) { b.style.display = 'inline-flex'; b.textContent = n; }
    else b.style.display = 'none';
  }
  function waLink(phone, text) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    const intl = digits.startsWith('20') ? digits : '2' + digits;   // 01XXXXXXXXX → 201XXXXXXXXX
    return 'https://wa.me/' + intl + (text ? '?text=' + encodeURIComponent(text) : '');
  }
  // open an order from anywhere (reports, drafts) even if the orders page was never opened
  window.openOrderByNumber = async function(num) {
    if (!num) return;
    if (!_allOrders.some(o => String(o.order_number) === String(num))) {
      try { _allOrders = await NanoStore.getAllOrders(); } catch (e) {}
    }
    if (_allOrders.some(o => String(o.order_number) === String(num))) openOrderDetail(String(num));
    else toast('الطلب ده مش موجود (ممكن يكون اتمسح)', 'error');
  };

  // =====================================================================
  // 📊 تقرير المبيعات
  //   المبيعات = كل الطلبات ما عدا الملغي والمرتجع، بـ total_amount (شامل الشحن).
  //   لون واحد للسلسلة (#0F9BA8)، tooltip عند المرور أو التركيز، وكل رسم له «عرض كجدول».
  // =====================================================================
  let _rptOrders = [];
  const _rptTips = new Map();
  const _rptTableMode = {};
  const RPT_MAX_ROWS = 10;

  function orderValue(o) { return Number(o && o.total_amount) || Number(o && o.total) || 0; }
  function orderStatusKey(o) { return (o && o.shipping_status) || 'pending'; }
  function isLostOrder(o) { const s = orderStatusKey(o); return s === 'cancelled' || s === 'returned'; }
  function orderGov(o) { return String((o && (o.governorate || o.region)) || '').trim() || 'غير محدد'; }
  function orderTime(o) { const t = new Date(o && o.created_at).getTime(); return Number.isFinite(t) ? t : NaN; }
  function dayStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function parseDateInput(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }
  function toDateInput(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function fmtDayShort(d) { return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }); }
  function fmtDayLong(d) { return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function fmtSpan(from, last) {
    if (from.getTime() === last.getTime()) return fmtDayLong(from);
    const sameYear = from.getFullYear() === last.getFullYear();
    return (sameYear ? fmtDayShort(from) : fmtDayLong(from)) + ' – ' + fmtDayLong(last);
  }
  const PAY_SHORT = { cod: 'الدفع عند الاستلام', online_full: 'أونلاين', cod_deposit: 'عربون + استلام' };

  // the selected period + the period it is compared with
  function rptComputeRange(orders) {
    const v = getVal('rptRange') || '30';
    const today = dayStart(new Date());
    const tomorrow = addDays(today, 1);
    let from, to = tomorrow, prev = null, prevLabel = '';
    if (/^\d+$/.test(v)) {
      const n = Number(v);
      from = addDays(today, -(n - 1));
      prev = { from: addDays(from, -n), to: from };
      prevLabel = 'الـ' + fmtNum(n) + ' يوم اللي قبلها';
    } else if (v === 'month') {
      from = new Date(today.getFullYear(), today.getMonth(), 1);
      const pFrom = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      let pTo = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate() + 1);
      if (pTo > from) pTo = from;                     // e.g. 31 March vs a 28-day February
      prev = { from: pFrom, to: pTo };
      prevLabel = 'نفس الأيام من الشهر اللي فات';
    } else if (v === 'prev_month') {
      from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      to = new Date(today.getFullYear(), today.getMonth(), 1);
      prev = { from: new Date(today.getFullYear(), today.getMonth() - 2, 1), to: from };
      prevLabel = 'الشهر اللي قبله';
    } else if (v === 'year') {
      from = new Date(today.getFullYear(), 0, 1);
      prev = { from: new Date(today.getFullYear() - 1, 0, 1), to: new Date(today.getFullYear() - 1, today.getMonth(), today.getDate() + 1) };
      prevLabel = 'نفس الفترة من السنة اللي فاتت';
    } else if (v === 'custom') {
      const f = parseDateInput(getVal('rptFrom')), t = parseDateInput(getVal('rptTo'));
      from = f || addDays(today, -29);
      to = t ? addDays(t, 1) : tomorrow;
      if (to <= from) to = addDays(from, 1);
      const days = Math.round((to - from) / 86400000);
      prev = { from: addDays(from, -days), to: from };
      prevLabel = 'الفترة اللي قبلها بنفس الطول';
    } else { // all
      const times = orders.map(orderTime).filter(Number.isFinite);
      from = times.length ? dayStart(new Date(Math.min.apply(null, times))) : today;
    }
    return { key: v, from, to, prev, prevLabel };
  }

  function rptStats(list) {
    const kept = list.filter(o => !isLostOrder(o));
    const net = kept.reduce((s, o) => s + orderValue(o), 0);
    return {
      all: list.length,
      count: kept.length,
      net,
      delivered: kept.filter(o => orderStatusKey(o) === 'delivered').length,
      avg: kept.length ? net / kept.length : NaN,
      lost: list.length - kept.length,
      lostRate: list.length ? ((list.length - kept.length) / list.length) * 100 : NaN
    };
  }

  // delta vs the named comparison period — icon + words, never colour alone
  function rptDelta(cur, prev, opt) {
    const label = opt.label;
    const flat = (txt) => `<div class="rpt-delta is-flat"><i class="fas fa-equals" aria-hidden="true"></i> ${txt}</div>`;
    if (!Number.isFinite(cur) || !Number.isFinite(prev)) {
      return `<div class="rpt-delta is-flat"><i class="fas fa-minus" aria-hidden="true"></i> مفيش طلبات للمقارنة في ${escapeHtml(label)}</div>`;
    }
    let diff, amount;
    if (opt.points) {
      diff = cur - prev;
      if (Math.abs(diff) < 0.05) return flat('زي ' + escapeHtml(label));
      const pts = Math.round(Math.abs(diff) * 10) / 10;
      amount = Number.isInteger(pts) ? arCount(pts, 'نقطة واحدة', 'نقطتين', 'نقط', 'نقطة') : pts.toLocaleString('ar-EG') + ' نقطة';
    } else {
      if (prev === 0) {
        if (cur === 0) return flat('زي ' + escapeHtml(label));
        return `<div class="rpt-delta is-good"><i class="fas fa-arrow-trend-up" aria-hidden="true"></i> كانت صفر في ${escapeHtml(label)}</div>`;
      }
      diff = ((cur - prev) / Math.abs(prev)) * 100;
      if (Math.abs(diff) < 0.5) return flat('تقريباً زي ' + escapeHtml(label));
      amount = fmtPct(Math.abs(diff), 0);
    }
    const up = diff > 0;
    const good = opt.invert ? !up : up;
    return `<div class="rpt-delta ${good ? 'is-good' : 'is-bad'}"><i class="fas ${up ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}" aria-hidden="true"></i> ${up ? 'أعلى' : 'أقل'} بـ${amount} من ${escapeHtml(label)}</div>`;
  }

  // ---- time buckets: day ≤ 31 days, week (from Saturday) ≤ 180 days, else month ----
  function rptBuckets(range, kept) {
    const days = Math.round((range.to - range.from) / 86400000);
    const unit = days <= 31 ? 'day' : days <= 180 ? 'week' : 'month';
    let start = new Date(range.from);
    if (unit === 'week') start = addDays(start, -((start.getDay() + 1) % 7));   // back to Saturday
    else if (unit === 'month') start = new Date(start.getFullYear(), start.getMonth(), 1);
    const buckets = [];
    while (start < range.to && buckets.length < 400) {
      const end = unit === 'day' ? addDays(start, 1) : unit === 'week' ? addDays(start, 7) : new Date(start.getFullYear(), start.getMonth() + 1, 1);
      buckets.push({ from: start, to: end, net: 0, count: 0 });
      start = end;
    }
    kept.forEach(o => {
      const t = orderTime(o);
      const b = buckets.find(x => t >= x.from.getTime() && t < x.to.getTime());
      if (b) { b.net += orderValue(o); b.count++; }
    });
    return { unit, buckets };
  }
  function bucketBounds(b, range) {
    const from = b.from < range.from ? range.from : b.from;
    const toExcl = b.to > range.to ? range.to : b.to;
    return { from, last: addDays(toExcl, -1) };
  }
  function bucketTitle(b, unit, range) {
    const { from, last } = bucketBounds(b, range);
    if (unit === 'day') return from.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
    if (unit === 'week') return 'من ' + fmtDayShort(from) + ' لـ ' + fmtDayShort(last);
    const month = from.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    const whole = from.getDate() === 1 && addDays(last, 1).getDate() === 1;
    return whole ? month : month + ' (' + fmtDayShort(from) + ' – ' + fmtDayShort(last) + ')';
  }
  function bucketTick(b, unit, range) {
    const { from } = bucketBounds(b, range);
    return unit === 'month' ? from.toLocaleDateString('ar-EG', { month: 'short', year: '2-digit' }) : fmtDayShort(from);
  }
  function niceTicks(max) {
    if (!(max > 0)) return [0, 1];
    const rough = max / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(rough)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= rough) || rough;
    const top = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
    return ticks;
  }
  function tipAria(title, rows) { return escapeHtml(title + ': ' + rows.map(r => r[0] + ' ' + r[1]).join('، ')); }
  function emptyChartHtml(text) {
    return `<div class="rpt-empty"><i class="fas fa-chart-simple" aria-hidden="true"></i><p>${escapeHtml(text || 'مفيش بيانات في الفترة دي')}</p></div>`;
  }

  function trendChartHtml(buckets, unit, range) {
    if (!buckets.some(b => b.count > 0)) return emptyChartHtml('مفيش مبيعات في الفترة دي');
    const max = Math.max.apply(null, buckets.map(b => b.net));
    const ticks = niceTicks(max);
    const top = ticks[ticks.length - 1] || 1;
    const maxIdx = buckets.findIndex(b => b.net === max);
    // as many date labels as fit (~76px each) — the rest stay in the tooltip / table
    const plotW = Math.max(200, (($('rptTrend') || {}).clientWidth || 700) - 56);
    const every = Math.max(1, Math.ceil(buckets.length / Math.max(2, Math.floor(plotW / 76))));
    const pos = (v) => (v / top * 100).toFixed(3) + '%';
    const yAxis = ticks.map(t => `<span style="bottom:${pos(t)}">${escapeHtml(fmtCompact(t))}</span>`).join('');
    const grid = ticks.map(t => `<span class="${t === 0 ? 'is-base' : ''}" style="bottom:${pos(t)}"></span>`).join('');
    const cols = buckets.map((b, i) => {
      const h = b.net > 0 ? Math.max(0.8, b.net / top * 100) : 0;
      const title = bucketTitle(b, unit, range);
      const rows = [['المبيعات', fmtMoney(Math.round(b.net))], ['عدد الطلبات', fmtNum(b.count)]];
      const key = 'trend:' + i;
      _rptTips.set(key, { title, rows });
      return `<div class="rpt-col" tabindex="0" data-tip="${key}" aria-label="${tipAria(title, rows)}">
        <div class="rpt-col-track">
          ${h ? `<span class="rpt-bar" style="height:${h.toFixed(3)}%"></span>` : ''}
          ${i === maxIdx && max > 0 ? `<span class="rpt-col-val" style="bottom:calc(${h.toFixed(3)}% + 4px)">${escapeHtml(fmtCompact(Math.round(b.net)))}</span>` : ''}
        </div>
        <span class="rpt-col-x" aria-hidden="true">${i % every === 0 ? escapeHtml(bucketTick(b, unit, range)) : ''}</span>
      </div>`;
    }).join('');
    return `<div class="rpt-trend" style="--rpt-n:${buckets.length}">
      <div class="rpt-yaxis" aria-hidden="true">${yAxis}</div>
      <div class="rpt-plot">
        <div class="rpt-gridlines" aria-hidden="true">${grid}</div>
        <div class="rpt-cols" role="list" aria-label="المبيعات على مدار الفترة">${cols}</div>
      </div>
    </div>`;
  }
  function trendTableHtml(buckets, unit, range) {
    const head = unit === 'day' ? 'اليوم' : unit === 'week' ? 'الأسبوع' : 'الشهر';
    const totalNet = buckets.reduce((s, b) => s + b.net, 0), totalCount = buckets.reduce((s, b) => s + b.count, 0);
    return `<div class="orders-table-wrap"><table class="table rpt-data-table">
      <thead><tr><th>${head}</th><th>عدد الطلبات</th><th>المبيعات</th></tr></thead>
      <tbody>${buckets.slice().reverse().map(b => `<tr><td>${escapeHtml(bucketTitle(b, unit, range))}</td><td>${fmtNum(b.count)}</td><td>${fmtMoney(Math.round(b.net))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th>الإجمالي</th><th>${fmtNum(totalCount)}</th><th>${fmtMoney(Math.round(totalNet))}</th></tr></tfoot>
    </table></div>`;
  }

  // ranked horizontal bars — one hue, «الباقي» folded into one neutral row
  function rankBarsHtml(id, rows, fmtMetric) {
    if (!rows.length) return emptyChartHtml('مفيش مبيعات في الفترة دي');
    const max = Math.max.apply(null, rows.map(r => r.metric)) || 1;
    const maxIdx = rows.findIndex(r => r.metric === max);
    return `<ol class="rpt-rank">${rows.map((r, i) => {
      const w = r.metric > 0 ? Math.max(1.5, r.metric / max * 100) : 0;
      const key = id + ':' + i;
      _rptTips.set(key, { title: r.name, rows: r.tip });
      return `<li class="rpt-rank-row${r.other ? ' is-other' : ''}" tabindex="0" data-tip="${key}" aria-label="${tipAria(r.name, r.tip)}">
        <span class="rpt-rank-name" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</span>
        <span class="rpt-rank-track"><span class="rpt-rank-bar" style="width:${w.toFixed(2)}%"></span></span>
        <span class="rpt-rank-val">${i === maxIdx ? escapeHtml(fmtMetric(r.metric)) : ''}</span>
      </li>`;
    }).join('')}</ol>`;
  }
  function viewBoxHtml(chart, table) {
    return `<div class="rpt-chart">${chart}</div><div class="rpt-table" hidden>${table}</div>`;
  }
  function applyViewMode(id) {
    const box = $(id);
    if (!box) return;
    const asTable = !!_rptTableMode[id];
    const chart = box.querySelector('.rpt-chart'), tbl = box.querySelector('.rpt-table');
    if (chart) chart.hidden = asTable;
    if (tbl) tbl.hidden = !asTable;
    const btn = qs(`.rpt-view-toggle[data-view-target="${id}"]`);
    if (btn) {
      btn.setAttribute('aria-pressed', asTable ? 'true' : 'false');
      btn.innerHTML = asTable ? '<i class="fas fa-chart-column"></i> عرض كرسم' : '<i class="fas fa-table"></i> عرض كجدول';
    }
  }

  function rptAggProducts(kept) {
    const names = new Map();
    try { (NanoStore.getAllProducts() || []).forEach(p => names.set(p._docId || p.id, p.name)); } catch (e) {}
    const map = new Map();
    kept.forEach(o => {
      const items = Array.isArray(o.items) && o.items.length ? o.items
        : (o.product_name ? [{ product_id: o.product_id, product_name: o.product_name, quantity: o.quantity, unit_price: o.unit_price }] : []);
      const seen = new Set();
      items.forEach(it => {
        if (!it) return;
        const key = it.product_id || ('name:' + (it.product_name || it.name || ''));
        const qty = Number(it.quantity || it.qty) || 1;
        const value = Number(it.line_total) || (Number(it.unit_price || it.price) || 0) * qty;
        let r = map.get(key);
        if (!r) {
          r = { key, name: names.get(it.product_id) || it.product_name || it.name || 'منتج', qty: 0, value: 0, orders: 0 };
          map.set(key, r);
        }
        r.qty += qty;
        r.value += value;
        if (!seen.has(key)) { r.orders++; seen.add(key); }
      });
    });
    return Array.from(map.values());
  }
  function rptAggGovs(list) {
    const map = new Map();
    list.forEach(o => {
      const g = orderGov(o);
      let r = map.get(g);
      if (!r) { r = { name: g, count: 0, value: 0, lost: 0, all: 0 }; map.set(g, r); }
      r.all++;
      if (isLostOrder(o)) r.lost++;
      else { r.count++; r.value += orderValue(o); }
    });
    return Array.from(map.values());
  }

  async function renderReports() {
    const kpis = $('rptKpis');
    if (!kpis) return;
    kpis.innerHTML = loadingHtml('جاري تجهيز التقرير...');
    let ok = true;
    try { _rptOrders = await NanoStore.getAllOrders(); }
    catch (e) { ok = false; _rptOrders = []; }
    if (ok) _allOrders = _rptOrders.slice();
    drawReports();
  }
  window.renderReports = renderReports;

  function drawReports() {
    const kpis = $('rptKpis');
    if (!kpis) return;
    _rptTips.clear();
    hideRptTip();
    const range = rptComputeRange(_rptOrders);
    const inRange = (o, r) => { const t = orderTime(o); return t >= r.from.getTime() && t < r.to.getTime(); };
    const list = _rptOrders.filter(o => inRange(o, range));
    const prevList = range.prev ? _rptOrders.filter(o => inRange(o, range.prev)) : null;
    const kept = list.filter(o => !isLostOrder(o));
    const measure = getVal('rptMeasure') === 'value' ? 'value' : 'count';

    const lbl = $('rptRangeLabel');
    if (lbl) lbl.textContent = fmtSpan(range.from, addDays(range.to, -1)) + ' · ' + arCount(list.length, 'طلب واحد', 'طلبين', 'طلبات', 'طلب');

    // ---- KPI tiles: label / value / delta vs a named period ----
    const cur = rptStats(list);
    const prev = prevList ? rptStats(prevList) : null;
    const opt = (extra) => Object.assign({ label: range.prevLabel }, extra || {});
    const tiles = [
      { icon: 'fa-sack-dollar', label: 'صافي المبيعات', value: fmtMoney(Math.round(cur.net)),
        delta: prev ? rptDelta(cur.net, prev.net, opt()) : '' },
      { icon: 'fa-receipt', label: 'عدد الطلبات', value: fmtNum(cur.count),
        sub: cur.count ? 'منهم ' + fmtNum(cur.delivered) + ' اتسلّموا' : '',
        delta: prev ? rptDelta(cur.count, prev.count, opt()) : '' },
      { icon: 'fa-scale-balanced', label: 'متوسط قيمة الطلب', value: Number.isFinite(cur.avg) ? fmtMoney(Math.round(cur.avg)) : '—',
        delta: prev ? rptDelta(cur.avg, prev.avg, opt()) : '' },
      { icon: 'fa-ban', label: 'نسبة الإلغاء والمرتجع', value: fmtPct(cur.lostRate),
        sub: cur.all ? fmtNum(cur.lost) + ' من ' + fmtNum(cur.all) + ' طلب' : '',
        delta: prev ? rptDelta(cur.lostRate, prev.lostRate, opt({ invert: true, points: true })) : '' }
    ];
    kpis.innerHTML = tiles.map(t => `
      <div class="stat-card rpt-kpi">
        <div class="rpt-kpi-label"><i class="fas ${t.icon}" aria-hidden="true"></i> ${t.label}</div>
        <div class="rpt-kpi-value">${t.value}</div>
        ${t.sub ? `<div class="rpt-kpi-sub">${t.sub}</div>` : ''}
        ${t.delta || (range.key === 'all' ? '<div class="rpt-delta is-flat"><i class="fas fa-minus" aria-hidden="true"></i> مفيش فترة للمقارنة</div>' : '')}
      </div>`).join('');

    // ---- trend ----
    const tb = rptBuckets(range, kept);
    const trendSub = $('rptTrendSub');
    if (trendSub) trendSub.textContent = 'صافي المبيعات ' + (tb.unit === 'day' ? 'لكل يوم' : tb.unit === 'week' ? 'لكل أسبوع (الأسبوع بيبدأ السبت)' : 'لكل شهر') + '. الأقدم على اليمين. مرّر على أي عمود علشان تشوف التفاصيل.';
    $('rptTrend').innerHTML = viewBoxHtml(trendChartHtml(tb.buckets, tb.unit, range), trendTableHtml(tb.buckets, tb.unit, range));
    applyViewMode('rptTrend');

    // ---- top devices ----
    const prods = rptAggProducts(kept);
    const pm = measure === 'value' ? 'value' : 'qty';
    prods.sort((a, b) => (b[pm] - a[pm]) || (b.value - a.value));
    const prodTotal = { qty: prods.reduce((s, r) => s + r.qty, 0), value: prods.reduce((s, r) => s + r.value, 0) };
    const prodRows = prods.slice(0, RPT_MAX_ROWS).map(r => ({
      name: r.name, metric: r[pm],
      tip: [['القطع المباعة', fmtNum(r.qty)], ['في طلبات', fmtNum(r.orders)], ['قيمة المبيعات', fmtMoney(Math.round(r.value))]]
    }));
    if (prods.length > RPT_MAX_ROWS) {
      const rest = prods.slice(RPT_MAX_ROWS);
      const o = { qty: rest.reduce((s, r) => s + r.qty, 0), value: rest.reduce((s, r) => s + r.value, 0) };
      prodRows.push({ other: true, name: 'الباقي (' + arCount(rest.length, 'جهاز واحد', 'جهازين', 'أجهزة', 'جهاز') + ')', metric: o[pm],
        tip: [['القطع المباعة', fmtNum(o.qty)], ['قيمة المبيعات', fmtMoney(Math.round(o.value))]] });
    }
    const prodSub = $('rptProductsSub');
    if (prodSub) prodSub.textContent = (pm === 'value'
      ? 'مترتبة بقيمة مبيعات الجهاز (السعر × الكمية، قبل الكوبونات والشحن).'
      : 'مترتبة بعدد القطع المباعة.') + ' من غير الطلبات الملغية والمرتجعة.';
    const prodTable = prods.length ? `<div class="orders-table-wrap"><table class="table rpt-data-table">
      <thead><tr><th>#</th><th>الجهاز</th><th>القطع المباعة</th><th>في طلبات</th><th>قيمة المبيعات</th><th>من إجمالي قيمة الأجهزة</th></tr></thead>
      <tbody>${prods.map((r, i) => `<tr><td>${fmtNum(i + 1)}</td><td>${escapeHtml(r.name)}</td><td>${fmtNum(r.qty)}</td><td>${fmtNum(r.orders)}</td><td>${fmtMoney(Math.round(r.value))}</td><td>${fmtPct(prodTotal.value ? r.value / prodTotal.value * 100 : NaN)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th></th><th>الإجمالي</th><th>${fmtNum(prodTotal.qty)}</th><th>${fmtNum(kept.length)} طلب</th><th>${fmtMoney(Math.round(prodTotal.value))}</th><th></th></tr></tfoot>
    </table></div>` : emptyChartHtml('مفيش مبيعات في الفترة دي');
    $('rptProducts').innerHTML = viewBoxHtml(
      rankBarsHtml('prod', prodRows, pm === 'value' ? (v) => fmtCompact(Math.round(v)) + ' ج.م' : (v) => arCount(v, 'قطعة واحدة', 'قطعتين', 'قطع', 'قطعة')),
      prodTable);
    applyViewMode('rptProducts');

    // ---- governorates ----
    const govsAll = rptAggGovs(list);
    const gm = measure === 'value' ? 'value' : 'count';
    govsAll.sort((a, b) => (b[gm] - a[gm]) || (b.count - a.count) || (b.all - a.all));
    const govs = govsAll.filter(g => g.count > 0);
    const govTip = (g) => [['الطلبات', fmtNum(g.count)], ['المبيعات', fmtMoney(Math.round(g.value))],
      ['ملغي أو مرتجع', fmtNum(g.lost) + (g.all ? ' (' + fmtPct(g.lost / g.all * 100, 0) + ')' : '')]];
    const govRows = govs.slice(0, RPT_MAX_ROWS).map(g => ({ name: g.name, metric: g[gm], tip: govTip(g) }));
    if (govs.length > RPT_MAX_ROWS) {
      const rest = govs.slice(RPT_MAX_ROWS);
      const o = rest.reduce((s, g) => ({ count: s.count + g.count, value: s.value + g.value, lost: s.lost + g.lost, all: s.all + g.all }), { count: 0, value: 0, lost: 0, all: 0 });
      govRows.push({ other: true, name: 'الباقي (' + arCount(rest.length, 'محافظة واحدة', 'محافظتين', 'محافظات', 'محافظة') + ')', metric: o[gm], tip: govTip(o) });
    }
    const govSub = $('rptGovsSub');
    if (govSub) govSub.textContent = (gm === 'value' ? 'مترتبة بقيمة الطلبات (شامل الشحن).' : 'مترتبة بعدد الطلبات.') + ' من غير الملغي والمرتجع؛ الجدول فيه الملغي لكل محافظة.';
    const govTable = govsAll.length ? `<div class="orders-table-wrap"><table class="table rpt-data-table">
      <thead><tr><th>#</th><th>المحافظة</th><th>الطلبات</th><th>المبيعات</th><th>ملغي أو مرتجع</th><th>نسبة الإلغاء</th></tr></thead>
      <tbody>${govsAll.map((g, i) => `<tr><td>${fmtNum(i + 1)}</td><td>${escapeHtml(g.name)}</td><td>${fmtNum(g.count)}</td><td>${fmtMoney(Math.round(g.value))}</td><td>${fmtNum(g.lost)}</td><td>${fmtPct(g.all ? g.lost / g.all * 100 : NaN, 0)}</td></tr>`).join('')}</tbody>
    </table></div>` : emptyChartHtml('مفيش طلبات في الفترة دي');
    $('rptGovs').innerHTML = viewBoxHtml(
      rankBarsHtml('gov', govRows, gm === 'value' ? (v) => fmtCompact(Math.round(v)) + ' ج.م' : (v) => arCount(v, 'طلب واحد', 'طلبين', 'طلبات', 'طلب')),
      govTable);
    applyViewMode('rptGovs');

    // ---- cancelled / returned ----
    const lost = list.filter(isLostOrder).sort((a, b) => orderTime(b) - orderTime(a));
    const nCancelled = lost.filter(o => orderStatusKey(o) === 'cancelled').length;
    const lostValue = lost.reduce((s, o) => s + orderValue(o), 0);
    const cSub = $('rptCancelSub');
    if (cSub) cSub.textContent = lost.length
      ? 'ملغي: ' + fmtNum(nCancelled) + ' · مرتجع: ' + fmtNum(lost.length - nCancelled) + ' · قيمتهم: ' + fmtMoney(Math.round(lostValue)) +
        ' · ' + fmtPct(lost.length / list.length * 100) + ' من طلبات الفترة. اضغط على رقم الطلب علشان تفتح تفاصيله.'
      : 'مفيش طلبات ملغية أو مرتجعة في الفترة دي.';
    const returnsByOrder = new Map();
    try { (NanoStore.getReturns() || []).forEach(r => { if (r && r.order_number) returnsByOrder.set(String(r.order_number), r); }); } catch (e) {}
    const reasonOf = (o) => {
      if (orderStatusKey(o) === 'returned') {
        const r = returnsByOrder.get(String(o.order_number));
        return r && r.reason ? r.reason : '';
      }
      if (o.screenshot_status === 'rejected') return 'إيصال التحويل اترفض';
      return '';
    };
    const byPay = {};
    lost.forEach(o => { const k = PAY_SHORT[o.payment_method] || PAY_SHORT.cod; byPay[k] = (byPay[k] || 0) + 1; });
    const payChips = Object.keys(byPay).sort((a, b) => byPay[b] - byPay[a])
      .map(k => `<span class="rpt-chip">${escapeHtml(k)}: <b>${fmtNum(byPay[k])}</b></span>`).join('');
    $('rptCancelled').innerHTML = lost.length ? `
      <div class="rpt-chips" aria-label="حسب طريقة الدفع"><span class="rpt-chips-label">حسب طريقة الدفع:</span> ${payChips}</div>
      <div class="orders-table-wrap"><table class="table rpt-data-table">
        <thead><tr><th>رقم الطلب</th><th>العميل</th><th>المحافظة</th><th>الدفع</th><th>القيمة</th><th>الحالة</th><th>السبب</th><th>التاريخ</th></tr></thead>
        <tbody>${lost.slice(0, 200).map(o => {
          const st = orderStatusKey(o);
          const reason = reasonOf(o);
          return `<tr>
            <td><button type="button" class="link-btn" data-open-order="${escapeHtml(o.order_number || '')}">${escapeHtml(o.order_number || '-')}</button></td>
            <td>${escapeHtml(o.full_name || '')}</td>
            <td>${escapeHtml(orderGov(o))}</td>
            <td>${escapeHtml(PAY_SHORT[o.payment_method] || PAY_SHORT.cod)}</td>
            <td>${fmtMoney(Math.round(orderValue(o)))}</td>
            <td><span class="badge badge-${st}"><i class="fas ${st === 'returned' ? 'fa-rotate-left' : 'fa-ban'}" aria-hidden="true"></i> ${labelStatus(st)}</span></td>
            <td class="rpt-reason">${reason ? escapeHtml(reason) : '<span class="muted">—</span>'}</td>
            <td class="muted">${fmtDate(o.created_at)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>
      ${lost.length > 200 ? `<p class="muted" style="margin-top:8px;">بيظهر أحدث ٢٠٠ طلب بس — ضيّق الفترة علشان تشوف الباقي.</p>` : ''}` : '';
  }

  // ---- tooltip (hover + keyboard focus); names go in with textContent ----
  let _rptTipAnchor = null;
  function showRptTip(el) {
    const tip = $('rptTip');
    const d = _rptTips.get(el.dataset.tip);
    if (!tip || !d) return;
    _rptTipAnchor = el;
    tip.textContent = '';
    const h = document.createElement('div');
    h.className = 'rpt-tip-title';
    h.textContent = d.title;
    tip.appendChild(h);
    d.rows.forEach(r => {
      const row = document.createElement('div');
      row.className = 'rpt-tip-row';
      const k = document.createElement('span'); k.textContent = r[0];
      const v = document.createElement('strong'); v.textContent = r[1];
      row.append(k, v);
      tip.appendChild(row);
    });
    tip.hidden = false;
    const mark = el.querySelector('.rpt-bar, .rpt-rank-bar') || el.querySelector('.rpt-col-track') || el;
    const rect = mark.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = rect.left + rect.width / 2 - tw / 2;
    let y = rect.top - th - 10;
    if (y < 8) y = rect.bottom + 10;
    x = Math.max(8, Math.min(window.innerWidth - tw - 8, x));
    tip.style.left = Math.round(x) + 'px';
    tip.style.top = Math.round(y) + 'px';
  }
  function hideRptTip() { const tip = $('rptTip'); if (tip) tip.hidden = true; _rptTipAnchor = null; }
  // scrolling (also the scroll-into-view of a focused mark) keeps the tooltip on a focused mark, hides it otherwise
  function onRptViewportChange() {
    const tip = $('rptTip');
    if (!tip || tip.hidden) return;
    const ae = document.activeElement;
    const focused = ae && ae.closest ? ae.closest('[data-tip]') : null;
    if (focused && document.body.contains(focused)) showRptTip(focused);   // keyboard focus wins after a scroll
    else hideRptTip();
  }

  (function bindReports() {
    const pane = qs('.pane[data-pane="reports"]');
    if (!pane) return;
    const tip = $('rptTip');
    if (tip && tip.parentNode !== document.body) document.body.appendChild(tip);   // position:fixed must not sit inside a transformed pane
    const today = toDateInput(new Date());
    ['rptFrom', 'rptTo'].forEach(id => { const el = $(id); if (el) { el.max = today; el.addEventListener('change', drawReports); } });
    const range = $('rptRange');
    if (range) range.addEventListener('change', () => {
      const custom = range.value === 'custom';
      qsa('.rpt-custom', pane).forEach(el => { el.hidden = !custom; });
      if (custom && !getVal('rptFrom')) {
        setVal('rptFrom', toDateInput(addDays(new Date(), -29)));
        setVal('rptTo', toDateInput(new Date()));
      }
      drawReports();
    });
    const measure = $('rptMeasure');
    if (measure) measure.addEventListener('change', drawReports);
    pane.addEventListener('click', (e) => {
      const toggle = e.target.closest('.rpt-view-toggle');
      if (toggle) {
        const id = toggle.dataset.viewTarget;
        _rptTableMode[id] = !_rptTableMode[id];
        applyViewMode(id);
        hideRptTip();
        return;
      }
      const ob = e.target.closest('[data-open-order]');
      if (ob) openOrderByNumber(ob.dataset.openOrder);
    });
    pane.addEventListener('pointerover', (e) => { const m = e.target.closest('[data-tip]'); if (m) showRptTip(m); });
    // only the mark the tooltip belongs to can close it (a focused mark keeps it while the page scrolls under the mouse)
    pane.addEventListener('pointerout', (e) => {
      const m = e.target.closest('[data-tip]');
      if (m && m === _rptTipAnchor && !(e.relatedTarget && m.contains(e.relatedTarget))) hideRptTip();
    });
    pane.addEventListener('focusin', (e) => { const m = e.target.closest('[data-tip]'); if (m) showRptTip(m); });
    pane.addEventListener('focusout', (e) => { const m = e.target.closest('[data-tip]'); if (m && m === _rptTipAnchor) hideRptTip(); });
    window.addEventListener('scroll', onRptViewportChange, { passive: true, capture: true });
    window.addEventListener('resize', onRptViewportChange, { passive: true });
    // redraw once the width settles (label density depends on it)
    let resizeTimer = null, lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (Math.abs(window.innerWidth - lastW) < 40) return;
        lastW = window.innerWidth;
        if (pane.classList.contains('active') && _rptOrders.length) drawReports();
      }, 250);
    }, { passive: true });
  })();

  // =====================================================================
  // 🛒 السلات المتروكة — اللي كتبوا رقمهم أو إيميلهم في الدفع وماكملوش
  // =====================================================================
  let _drafts = [];
  const DRAFT_STATUS = {
    open:      { label: 'محتاج متابعة', cls: 'badge-pending',    icon: 'fa-hourglass-half' },
    contacted: { label: 'اتكلمنا معاه', cls: 'badge-processing', icon: 'fa-comments' },
    converted: { label: 'اشترى',        cls: 'badge-delivered',  icon: 'fa-circle-check' },
    dismissed: { label: 'اتجاهلت',      cls: 'badge-cancelled',  icon: 'fa-eye-slash' }
  };
  function draftCart(d) { return Array.isArray(d && d.cart) ? d.cart : []; }
  function draftMessage(d) {
    const items = draftCart(d).slice(0, 4).map(it => (it.name || 'جهاز') + ((Number(it.qty) || 1) > 1 ? ' (عدد ' + it.qty + ')' : '')).join('، ');
    return (d.name ? 'أهلاً ' + d.name : 'أهلاً بحضرتك') + '، معاك فريق ' + BRAND_NAME + '.\n' +
      'شفنا إنك كنت بتطلب ' + (items || 'من أجهزتنا') + ' من الموقع وماكملتش الطلب.\n' +
      'لو عندك أي سؤال عن الجهاز أو حصلت مشكلة وإنت بتطلب، قولّنا وإحنا نساعدك تكمّل الطلب.';
  }
  async function renderDrafts() {
    const wrap = $('draftsList');
    if (!wrap) return;
    wrap.innerHTML = loadingHtml();
    try {
      _drafts = await NanoStore.getCheckoutDrafts();
    } catch (e) {
      _drafts = [];
      const st = $('draftsStats'); if (st) st.innerHTML = '';
      wrap.innerHTML = dbNoticeHtml(e, 'renderDrafts');
      return;
    }
    drawDraftStats();
    drawDrafts();
    setNavBadge('draftsBadge', _drafts.filter(d => (d.status || 'open') === 'open').length);
  }
  window.renderDrafts = renderDrafts;

  function drawDraftStats() {
    const el = $('draftsStats');
    if (!el) return;
    const by = (s) => _drafts.filter(d => (d.status || 'open') === s);
    const sum = (arr) => arr.reduce((s, d) => s + (Number(d.subtotal) || 0), 0);
    const open = by('open'), contacted = by('contacted'), converted = by('converted');
    const recovered = converted.filter(d => d.contacted_at);
    const rate = _drafts.length ? converted.length / _drafts.length * 100 : NaN;
    const tiles = [
      { icon: 'fa-hourglass-half', label: 'محتاجين متابعة', value: fmtNum(open.length), sub: 'قيمة سلاتهم ' + fmtMoney(Math.round(sum(open))) },
      { icon: 'fa-comments', label: 'اتكلمنا معاهم ولسه ماطلبوش', value: fmtNum(contacted.length), sub: 'قيمة سلاتهم ' + fmtMoney(Math.round(sum(contacted))) },
      { icon: 'fa-hand-holding-dollar', label: 'اشتروا بعد ما كلمناهم', value: fmtNum(recovered.length), sub: 'قيمة سلاتهم ' + fmtMoney(Math.round(sum(recovered))) },
      { icon: 'fa-chart-line', label: 'نسبة اللي كمّلوا الطلب', value: fmtPct(rate), sub: fmtNum(converted.length) + ' من ' + fmtNum(_drafts.length) + ' بدأوا صفحة الدفع (آخر ٩٠ يوم)' }
    ];
    el.innerHTML = tiles.map(t => `
      <div class="stat-card rpt-kpi">
        <div class="rpt-kpi-label"><i class="fas ${t.icon}" aria-hidden="true"></i> ${t.label}</div>
        <div class="rpt-kpi-value">${t.value}</div>
        <div class="rpt-kpi-sub">${t.sub}</div>
      </div>`).join('');
  }

  function drawDrafts() {
    const wrap = $('draftsList');
    if (!wrap) return;
    const q = String(getVal('draftsSearch') || '').trim().toLowerCase();
    const st = getVal('draftsFilter');
    let list = _drafts.slice();
    if (st) list = list.filter(d => (d.status || 'open') === st);
    if (q) list = list.filter(d => [d.name, d.phone, d.email, d.governorate, d.order_number]
      .some(x => String(x || '').toLowerCase().includes(q)));
    if (!list.length) {
      const msg = !_drafts.length
        ? 'لسه مفيش سلات متروكة. أول ما عميل يكتب رقمه أو إيميله في صفحة الدفع وما يكمّلش، هيظهر هنا.'
        : (q ? 'مفيش نتايج للبحث ده.' : 'مفيش سلات في الحالة دي.');
      wrap.innerHTML = `<div class="rpt-empty"><i class="fas fa-cart-arrow-down" aria-hidden="true"></i><p>${msg}</p></div>`;
      return;
    }
    wrap.innerHTML = `<div class="orders-table-wrap" style="overflow-x:auto;"><table class="table drafts-table">
      <thead><tr><th>العميل</th><th>التواصل</th><th>السلة</th><th>القيمة</th><th>آخر نشاط</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${list.map(draftRowHtml).join('')}</tbody>
    </table></div>`;
  }

  function draftRowHtml(d) {
    const st = DRAFT_STATUS[d.status] ? d.status : 'open';
    const id = escapeHtml(d.id);
    const cart = draftCart(d);
    const cartHtml = cart.length
      ? cart.slice(0, 3).map(it => `<div class="draft-item">${escapeHtml(it.name || 'منتج')}${it.color ? ` <small>(${escapeHtml(it.color)})</small>` : ''} <b>×${fmtNum(Number(it.qty) || 1)}</b></div>`).join('') +
        (cart.length > 3 ? `<small class="muted">+${fmtNum(cart.length - 3)} منتج تاني</small>` : '')
      : '<span class="muted">—</span>';
    const msg = draftMessage(d);
    const wa = d.phone ? waLink(d.phone, msg) : '';
    const mail = d.email ? 'mailto:' + encodeURIComponent(d.email) + '?subject=' + encodeURIComponent('بخصوص طلبك من ' + BRAND_NAME) + '&body=' + encodeURIComponent(msg) : '';
    const statusCell = st === 'converted'
      ? `<span class="badge badge-delivered"><i class="fas fa-circle-check" aria-hidden="true"></i> اشترى</span>
         ${d.order_number ? `<button type="button" class="link-btn" data-open-order="${escapeHtml(d.order_number)}">طلب ${escapeHtml(d.order_number)}</button>` : ''}`
      : `<select class="form-select draft-status" data-act="status" data-id="${id}" aria-label="حالة السلة">
          ${['open', 'contacted', 'dismissed'].map(s => `<option value="${s}"${s === st ? ' selected' : ''}>${DRAFT_STATUS[s].label}</option>`).join('')}
        </select>
        ${d.contacted_at ? `<small class="muted" title="${escapeHtml(fmtDate(d.contacted_at))}">اتكلمنا ${escapeHtml(relTime(d.contacted_at))}</small>` : ''}`;
    return `<tr class="draft-row is-${st}">
      <td>
        <strong>${escapeHtml(d.name || 'من غير اسم')}</strong>
        ${d.governorate ? `<div class="muted">${escapeHtml(d.governorate)}</div>` : ''}
        ${d.admin_note ? `<div class="row-note"><i class="fas fa-note-sticky" aria-hidden="true"></i> ${escapeHtml(d.admin_note)}</div>` : ''}
      </td>
      <td class="draft-contact">
        ${d.phone ? `<a href="tel:${escapeHtml(d.phone)}" class="phone-pill"><i class="fas fa-phone"></i> ${escapeHtml(d.phone)}</a>` : ''}
        ${d.email ? `<div class="draft-email" dir="ltr">${escapeHtml(d.email)}</div>` : ''}
      </td>
      <td class="draft-cart">${cartHtml}</td>
      <td class="nowrap"><strong>${fmtMoney(Math.round(Number(d.subtotal) || 0))}</strong></td>
      <td class="muted" title="${escapeHtml(fmtDate(d.updated_at || d.created_at))}">${escapeHtml(relTime(d.updated_at || d.created_at))}</td>
      <td class="draft-status-cell">${statusCell}</td>
      <td>
        <div class="row-actions">
          ${wa ? `<a class="btn btn-sm btn-wa" href="${escapeHtml(wa)}" target="_blank" rel="noopener" data-act="contact" data-id="${id}" title="كلّمه على واتساب برسالة جاهزة"><i class="fab fa-whatsapp"></i> واتساب</a>` : ''}
          ${mail ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(mail)}" data-act="contact" data-id="${id}" title="ابعتله إيميل برسالة جاهزة" aria-label="إيميل"><i class="fas fa-envelope"></i></a>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" data-act="note" data-id="${id}" title="ملاحظة ليك" aria-label="ملاحظة"><i class="fas fa-note-sticky"></i></button>
          <button type="button" class="btn btn-danger btn-sm" data-act="delete" data-id="${id}" title="حذف" aria-label="حذف"><i class="fas fa-trash"></i></button>
        </div>
      </td>
    </tr>`;
  }

  async function patchDraft(id, patch, okMsg) {
    try {
      const row = await NanoStore.updateCheckoutDraft(id, patch);
      const i = _drafts.findIndex(d => d.id === id);
      if (i >= 0) _drafts[i] = Object.assign({}, _drafts[i], row || patch);
      if (okMsg) toast(okMsg);
    } catch (e) {
      if (!(window.NanoStore && NanoStore.__sbtPreview)) toast(errMsg(e, 'فشل الحفظ'), 'error');
    }
    drawDraftStats();
    drawDrafts();
    setNavBadge('draftsBadge', _drafts.filter(d => (d.status || 'open') === 'open').length);
  }

  (function bindDrafts() {
    const wrap = $('draftsList');
    if (!wrap) return;
    const search = $('draftsSearch'), filter = $('draftsFilter');
    if (search) search.addEventListener('input', drawDrafts);
    if (filter) filter.addEventListener('change', drawDrafts);
    wrap.addEventListener('click', (e) => {
      const ob = e.target.closest('[data-open-order]');
      if (ob) { openOrderByNumber(ob.dataset.openOrder); return; }
      const b = e.target.closest('[data-act]');
      if (!b || b.tagName === 'SELECT') return;
      const d = _drafts.find(x => x.id === b.dataset.id);
      if (!d) return;
      if (b.dataset.act === 'contact') {
        // the link opens WhatsApp / the mail app; we only mark the cart as contacted
        if ((d.status || 'open') === 'open') patchDraft(d.id, { status: 'contacted', contacted_at: new Date().toISOString() });
      } else if (b.dataset.act === 'note') {
        const note = prompt('ملاحظة على العميل ده (بتظهر ليك بس):', d.admin_note || '');
        if (note === null) return;
        patchDraft(d.id, { admin_note: note.trim().slice(0, 1000) || null }, 'تم حفظ الملاحظة');
      } else if (b.dataset.act === 'delete') {
        if (!confirm('تمسح السلة دي؟ مش هتقدر ترجّعها.')) return;
        NanoStore.deleteCheckoutDraft(d.id).then(() => {
          _drafts = _drafts.filter(x => x.id !== d.id);
          drawDraftStats(); drawDrafts();
          setNavBadge('draftsBadge', _drafts.filter(x => (x.status || 'open') === 'open').length);
          toast('تم الحذف');
        }).catch(err => { if (!(window.NanoStore && NanoStore.__sbtPreview)) toast(errMsg(err, 'فشل الحذف'), 'error'); });
      }
    });
    wrap.addEventListener('change', (e) => {
      const s = e.target.closest('select[data-act="status"]');
      if (!s) return;
      const d = _drafts.find(x => x.id === s.dataset.id);
      if (!d) return;
      const patch = { status: s.value };
      if (s.value === 'contacted' && !d.contacted_at) patch.contacted_at = new Date().toISOString();
      patchDraft(d.id, patch, 'تم تحديث الحالة');
    });
  })();

  // =====================================================================
  // 🛠️ طلبات الصيانة (من صفحة الضمان والصيانة)
  // =====================================================================
  let _maint = [];
  const MAINT_STATUS = {
    new:         { label: 'جديد',          cls: 'badge-pending',    icon: 'fa-circle-exclamation' },
    in_progress: { label: 'جاري المتابعة', cls: 'badge-processing', icon: 'fa-screwdriver-wrench' },
    resolved:    { label: 'اتحل',          cls: 'badge-delivered',  icon: 'fa-circle-check' },
    rejected:    { label: 'مرفوض',         cls: 'badge-cancelled',  icon: 'fa-circle-xmark' }
  };
  function maintMessage(m) {
    return (m.name ? 'أهلاً ' + m.name : 'أهلاً بحضرتك') + '، معاك فريق الصيانة في ' + BRAND_NAME + '.\n' +
      'وصلنا طلب الصيانة بتاعك' + (m.device ? ' بخصوص ' + m.device : '') + (m.order_number ? ' (طلب رقم ' + m.order_number + ')' : '') + '.\n' +
      'ممكن تبعتلنا صور أو فيديو قصير يوضّح المشكلة علشان نقدر نساعدك بسرعة؟';
  }
  async function renderMaintenance() {
    const wrap = $('maintList');
    if (!wrap) return;
    wrap.innerHTML = loadingHtml();
    try {
      _maint = await NanoStore.getMaintenanceRequests();
    } catch (e) {
      _maint = [];
      wrap.innerHTML = dbNoticeHtml(e, 'renderMaintenance');
      return;
    }
    drawMaintenance();
    setNavBadge('maintBadge', _maint.filter(m => (m.status || 'new') === 'new').length);
  }
  window.renderMaintenance = renderMaintenance;

  function drawMaintenance() {
    const wrap = $('maintList');
    if (!wrap) return;
    const q = String(getVal('maintSearch') || '').trim().toLowerCase();
    const st = getVal('maintFilter');
    let list = _maint.slice();
    if (st === 'active') list = list.filter(m => ['new', 'in_progress'].includes(m.status || 'new'));
    else if (st) list = list.filter(m => (m.status || 'new') === st);
    if (q) list = list.filter(m => [m.name, m.phone, m.order_number, m.device, m.problem]
      .some(x => String(x || '').toLowerCase().includes(q)));
    if (!list.length) {
      const msg = !_maint.length
        ? 'لسه مفيش طلبات صيانة. العملاء بيبعتوها من صفحة «الضمان والصيانة» في الموقع.'
        : (q ? 'مفيش نتايج للبحث ده.' : 'مفيش طلبات في الحالة دي.');
      wrap.innerHTML = `<div class="rpt-empty"><i class="fas fa-screwdriver-wrench" aria-hidden="true"></i><p>${msg}</p></div>`;
      return;
    }
    wrap.innerHTML = `<div class="orders-table-wrap" style="overflow-x:auto;"><table class="table maint-table">
      <thead><tr><th>التاريخ</th><th>العميل</th><th>الجهاز</th><th>المشكلة</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${list.map(m => {
        const st = MAINT_STATUS[m.status] ? m.status : 'new';
        const id = escapeHtml(m.id);
        const wa = waLink(m.phone, maintMessage(m));
        return `<tr class="maint-row is-${st}">
          <td class="muted" title="${escapeHtml(fmtDate(m.created_at))}">${escapeHtml(relTime(m.created_at))}</td>
          <td>
            <strong>${escapeHtml(m.name || '')}</strong>
            <div><a href="tel:${escapeHtml(m.phone || '')}" class="phone-pill"><i class="fas fa-phone"></i> ${escapeHtml(m.phone || '')}</a></div>
            ${m.admin_note ? `<div class="row-note"><i class="fas fa-note-sticky" aria-hidden="true"></i> ${escapeHtml(m.admin_note)}</div>` : ''}
          </td>
          <td>
            ${m.device ? escapeHtml(m.device) : '<span class="muted">—</span>'}
            ${m.order_number ? `<div><button type="button" class="link-btn" data-open-order="${escapeHtml(m.order_number)}">طلب ${escapeHtml(m.order_number)}</button></div>` : ''}
          </td>
          <td class="maint-problem"><div>${escapeHtml(m.problem || '')}</div></td>
          <td>
            <select class="form-select draft-status" data-act="status" data-id="${id}" aria-label="حالة طلب الصيانة">
              ${Object.keys(MAINT_STATUS).map(s => `<option value="${s}"${s === st ? ' selected' : ''}>${MAINT_STATUS[s].label}</option>`).join('')}
            </select>
          </td>
          <td>
            <div class="row-actions">
              ${wa ? `<a class="btn btn-sm btn-wa" href="${escapeHtml(wa)}" target="_blank" rel="noopener" data-act="contact" data-id="${id}" title="كلّمه على واتساب"><i class="fab fa-whatsapp"></i> واتساب</a>` : ''}
              <button type="button" class="btn btn-ghost btn-sm" data-act="note" data-id="${id}" title="ملاحظة ليك" aria-label="ملاحظة"><i class="fas fa-note-sticky"></i></button>
              <button type="button" class="btn btn-danger btn-sm" data-act="delete" data-id="${id}" title="حذف" aria-label="حذف"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  async function patchMaint(id, patch, okMsg) {
    try {
      const row = await NanoStore.updateMaintenanceRequest(id, patch);
      const i = _maint.findIndex(m => m.id === id);
      if (i >= 0) _maint[i] = Object.assign({}, _maint[i], row || patch);
      if (okMsg) toast(okMsg);
    } catch (e) {
      if (!(window.NanoStore && NanoStore.__sbtPreview)) toast(errMsg(e, 'فشل الحفظ'), 'error');
    }
    drawMaintenance();
    setNavBadge('maintBadge', _maint.filter(m => (m.status || 'new') === 'new').length);
  }

  (function bindMaintenance() {
    const wrap = $('maintList');
    if (!wrap) return;
    const search = $('maintSearch'), filter = $('maintFilter');
    if (search) search.addEventListener('input', drawMaintenance);
    if (filter) filter.addEventListener('change', drawMaintenance);
    wrap.addEventListener('click', (e) => {
      const ob = e.target.closest('[data-open-order]');
      if (ob) { openOrderByNumber(ob.dataset.openOrder); return; }
      const b = e.target.closest('[data-act]');
      if (!b || b.tagName === 'SELECT') return;
      const m = _maint.find(x => x.id === b.dataset.id);
      if (!m) return;
      if (b.dataset.act === 'contact') {
        if ((m.status || 'new') === 'new') patchMaint(m.id, { status: 'in_progress' });
      } else if (b.dataset.act === 'note') {
        const note = prompt('ملاحظة على طلب الصيانة ده (بتظهر ليك بس):', m.admin_note || '');
        if (note === null) return;
        patchMaint(m.id, { admin_note: note.trim().slice(0, 1000) || null }, 'تم حفظ الملاحظة');
      } else if (b.dataset.act === 'delete') {
        if (!confirm('تمسح طلب الصيانة ده؟ مش هتقدر ترجّعه.')) return;
        NanoStore.deleteMaintenanceRequest(m.id).then(() => {
          _maint = _maint.filter(x => x.id !== m.id);
          drawMaintenance();
          setNavBadge('maintBadge', _maint.filter(x => (x.status || 'new') === 'new').length);
          toast('تم الحذف');
        }).catch(err => { if (!(window.NanoStore && NanoStore.__sbtPreview)) toast(errMsg(err, 'فشل الحذف'), 'error'); });
      }
    });
    wrap.addEventListener('change', (e) => {
      const s = e.target.closest('select[data-act="status"]');
      if (s) patchMaint(s.dataset.id, { status: s.value }, 'تم تحديث الحالة');
    });
  })();

  // =====================================================================
  // 💬 طلبات الاستشارة المجانية (من نموذج الصفحة الرئيسية)
  // =====================================================================
  let _consults = [];
  const CONSULT_STATUS = {
    new: 'جديد', contacted: 'تم التواصل', converted: 'اشترى', closed: 'مقفول'
  };
  const countNewConsults = () => _consults.filter(c => (c.status || 'new') === 'new').length;
  function consultMessage(c) {
    return (c.name ? 'أهلاً ' + c.name : 'أهلاً بحضرتك') + '، معاك فريق ' + BRAND_NAME + '.\n' +
      'وصلنا طلب الاستشارة بتاعك' + (c.device ? ' بخصوص ' + c.device : '') + '.\n' +
      'تحب نكلمك إمتى علشان نساعدك تختار الجهاز المناسب ليك؟';
  }
  async function renderConsultations() {
    const wrap = $('consultList');
    if (!wrap) return;
    wrap.innerHTML = loadingHtml();
    try {
      _consults = await NanoStore.getConsultations();
    } catch (e) {
      _consults = [];
      wrap.innerHTML = dbNoticeHtml(e, 'renderConsultations');
      return;
    }
    drawConsultations();
    setNavBadge('consultBadge', countNewConsults());
  }
  window.renderConsultations = renderConsultations;

  function drawConsultations() {
    const wrap = $('consultList');
    if (!wrap) return;
    const q = String(getVal('consultSearch') || '').trim().toLowerCase();
    const flt = getVal('consultFilter');
    let list = _consults.slice();
    if (flt === 'active') list = list.filter(c => ['new', 'contacted'].includes(c.status || 'new'));
    else if (flt) list = list.filter(c => (c.status || 'new') === flt);
    if (q) list = list.filter(c => [c.name, c.phone, c.clinic, c.device, c.message]
      .some(x => String(x || '').toLowerCase().includes(q)));
    if (!list.length) {
      const msg = !_consults.length
        ? 'لسه مفيش طلبات استشارة. أول ما حد يبعت نموذج «استشارة مجانية» من الصفحة الرئيسية هيظهر هنا.'
        : (q ? 'مفيش نتايج للبحث ده.' : 'مفيش طلبات في الحالة دي.');
      wrap.innerHTML = `<div class="rpt-empty"><i class="fas fa-comments" aria-hidden="true"></i><p>${msg}</p></div>`;
      return;
    }
    wrap.innerHTML = `<div class="orders-table-wrap" style="overflow-x:auto;"><table class="table maint-table consult-table">
      <thead><tr><th>التاريخ</th><th>العميل</th><th>الجهاز</th><th>الرسالة</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${list.map(c => {
        const st = CONSULT_STATUS[c.status] ? c.status : 'new';
        const id = escapeHtml(c.id);
        const wa = waLink(c.phone, consultMessage(c));
        return `<tr class="consult-row is-${st}">
          <td class="muted" title="${escapeHtml(fmtDate(c.created_at))}">${escapeHtml(relTime(c.created_at))}</td>
          <td>
            <strong>${escapeHtml(c.name || '')}</strong>
            ${c.clinic ? `<div class="muted">${escapeHtml(c.clinic)}</div>` : ''}
            <div><a href="tel:${escapeHtml(c.phone || '')}" class="phone-pill"><i class="fas fa-phone"></i> ${escapeHtml(c.phone || '')}</a></div>
            ${c.admin_note ? `<div class="row-note"><i class="fas fa-note-sticky" aria-hidden="true"></i> ${escapeHtml(c.admin_note)}</div>` : ''}
          </td>
          <td>${c.device ? escapeHtml(c.device) : '<span class="muted">لسه مش محدد</span>'}</td>
          <td class="maint-problem">${c.message ? `<div>${escapeHtml(c.message)}</div>` : '<span class="muted">—</span>'}</td>
          <td>
            <select class="form-select draft-status" data-act="status" data-id="${id}" aria-label="حالة طلب الاستشارة">
              ${Object.keys(CONSULT_STATUS).map(s => `<option value="${s}"${s === st ? ' selected' : ''}>${CONSULT_STATUS[s]}</option>`).join('')}
            </select>
          </td>
          <td>
            <div class="row-actions">
              ${wa ? `<a class="btn btn-sm btn-wa" href="${escapeHtml(wa)}" target="_blank" rel="noopener" data-act="contact" data-id="${id}" title="كلّمه على واتساب"><i class="fab fa-whatsapp"></i> واتساب</a>` : ''}
              <button type="button" class="btn btn-ghost btn-sm" data-act="note" data-id="${id}" title="ملاحظة ليك" aria-label="ملاحظة"><i class="fas fa-note-sticky"></i></button>
              <button type="button" class="btn btn-danger btn-sm" data-act="delete" data-id="${id}" title="حذف" aria-label="حذف"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  async function patchConsult(id, patch, okMsg) {
    try {
      const row = await NanoStore.updateConsultation(id, patch);
      const i = _consults.findIndex(c => c.id === id);
      if (i >= 0) _consults[i] = Object.assign({}, _consults[i], row || patch);
      if (okMsg) toast(okMsg);
    } catch (e) {
      if (!(window.NanoStore && NanoStore.__sbtPreview)) toast(errMsg(e, 'فشل الحفظ'), 'error');
    }
    drawConsultations();
    setNavBadge('consultBadge', countNewConsults());
  }

  (function bindConsultations() {
    const wrap = $('consultList');
    if (!wrap) return;
    const search = $('consultSearch'), filter = $('consultFilter');
    if (search) search.addEventListener('input', drawConsultations);
    if (filter) filter.addEventListener('change', drawConsultations);
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.tagName === 'SELECT') return;
      const c = _consults.find(x => x.id === b.dataset.id);
      if (!c) return;
      if (b.dataset.act === 'contact') {
        if ((c.status || 'new') === 'new') patchConsult(c.id, { status: 'contacted' });
      } else if (b.dataset.act === 'note') {
        const note = prompt('ملاحظة على طلب الاستشارة ده (بتظهر ليك بس):', c.admin_note || '');
        if (note === null) return;
        patchConsult(c.id, { admin_note: note.trim().slice(0, 1000) || null }, 'تم حفظ الملاحظة');
      } else if (b.dataset.act === 'delete') {
        if (!confirm('تمسح طلب الاستشارة ده؟ مش هتقدر ترجّعه.')) return;
        NanoStore.deleteConsultation(c.id).then(() => {
          _consults = _consults.filter(x => x.id !== c.id);
          drawConsultations();
          setNavBadge('consultBadge', countNewConsults());
          toast('تم الحذف');
        }).catch(err => { if (!(window.NanoStore && NanoStore.__sbtPreview)) toast(errMsg(err, 'فشل الحذف'), 'error'); });
      }
    });
    wrap.addEventListener('change', (e) => {
      const s = e.target.closest('select[data-act="status"]');
      if (s) patchConsult(s.dataset.id, { status: s.value }, 'تم تحديث الحالة');
    });
  })();

  // =====================================================================
  // 🔔 إشعارات الطلبات الجديدة للمالك (settings_private → submit-order)
  // =====================================================================
  let _notify = null;   // آخر إعدادات اتحملت من السيرفر (null = لسه ما اتحملتش)
  const NOTIFY_EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
  // 01XXXXXXXXX → 201XXXXXXXXX، وبيقبل الأرقام العربي و +20 و 0020
  function waNotifyPhone(v) {
    let d = String(v || '').replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    return /^01\d{9}$/.test(d) ? '2' + d : d;
  }
  function drawNotifyState() {
    const put = (id, ok, text) => {
      const el = $(id);
      if (el) { el.textContent = text; el.className = 'notify-state ' + (ok ? 'is-on' : 'is-off'); }
    };
    const n = _notify || {};
    const brevo = (NanoStore.getSettings().email) || {};
    const waOk = n.notify_whatsapp && n.whatsapp_phone && n.whatsapp_apikey;
    put('ntfWaState', waOk, waOk ? 'شغال' : 'مش شغال');
    const mailOn = n.notify_email && n.owner_email;
    const brevoOk = brevo.brevo_api_key && brevo.brevo_sender_email;
    put('ntfEmState', mailOn && brevoOk, mailOn && brevoOk ? 'شغال' : (mailOn ? 'محتاج ربط Brevo' : 'مش شغال'));
  }
  async function loadNotifyPage() {
    const notice = $('notifyNotice');
    if (!notice) return;
    notice.innerHTML = '';
    try { _notify = await NanoStore.getNotifySettings(); }
    catch (e) { _notify = null; notice.innerHTML = dbNoticeHtml(e, 'loadNotifyPage'); drawNotifyState(); return; }
    $('ntf_wa_on').checked = _notify.notify_whatsapp === true;
    setVal('ntf_wa_phone', _notify.whatsapp_phone);
    setVal('ntf_wa_key', _notify.whatsapp_apikey);
    $('ntf_em_on').checked = _notify.notify_email === true;
    setVal('ntf_em_to', _notify.owner_email);
    drawNotifyState();
  }
  window.loadNotifyPage = loadNotifyPage;
  window.saveNotifySettings = async function(quiet) {
    if (!_notify) { toast('الإعدادات لسه ما اتحملتش، دوس «إعادة المحاولة» الأول', 'error'); return false; }
    const cfg = {
      notify_whatsapp: $('ntf_wa_on').checked,
      whatsapp_phone: waNotifyPhone(getVal('ntf_wa_phone')),
      whatsapp_apikey: getVal('ntf_wa_key').trim(),
      notify_email: $('ntf_em_on').checked,
      owner_email: getVal('ntf_em_to').trim().toLowerCase()
    };
    if (cfg.notify_whatsapp && !/^\d{8,15}$/.test(cfg.whatsapp_phone)) { toast('رقم الواتساب مش مظبوط (مثال: 01012345678)', 'error'); return false; }
    if (cfg.notify_whatsapp && !/^[\w-]{3,64}$/.test(cfg.whatsapp_apikey)) { toast('اكتب المفتاح اللي بعتهولك بوت CallMeBot', 'error'); return false; }
    if (cfg.notify_email && !NOTIFY_EMAIL_RE.test(cfg.owner_email)) { toast('اكتب إيميل صحيح', 'error'); return false; }
    try {
      _notify = await NanoStore.saveNotifySettings(cfg);
      setVal('ntf_wa_phone', _notify.whatsapp_phone);
      drawNotifyState();
      if (quiet !== true) toast('✅ تم حفظ إعدادات الإشعارات');
      return true;
    } catch (e) {
      if (!NanoStore.__sbtPreview) toast(errMsg(e, 'فشل الحفظ'), 'error');
      return false;
    }
  };
  window.testOrderAlert = async function(channel, btn) {
    const on = $(channel === 'whatsapp' ? 'ntf_wa_on' : 'ntf_em_on');
    if (on) on.checked = true;
    if (!(await window.saveNotifySettings(true))) return;
    if (btn) btn.disabled = true;
    toast('جاري إرسال التجربة...', 'info');
    try {
      const r = await NanoStore.testOrderAlert(channel);
      toast(r.message_ar || (r.ok ? 'اتبعتت التجربة' : 'فشل الإرسال'), r.ok ? 'success' : 'error');
    } catch (e) {
      if (!(e && e.__sbtPreview)) toast((e && (e.message_ar || e.message)) || 'فشل الإرسال', 'error');
    } finally { if (btn) btn.disabled = false; }
  };

  // sidebar counters for the follow-up lists (quietly hidden until the tables exist)
  let _extraBadgesBusy = false;
  async function updateExtraBadges() {
    if (_extraBadgesBusy || !window.NanoStore || typeof NanoStore.getCheckoutDrafts !== 'function') return;
    _extraBadgesBusy = true;
    try {
      try {
        const d = await NanoStore.getCheckoutDrafts();
        setNavBadge('draftsBadge', d.filter(x => (x.status || 'open') === 'open').length);
      } catch (e) { setNavBadge('draftsBadge', 0); }
      try {
        const m = await NanoStore.getMaintenanceRequests();
        setNavBadge('maintBadge', m.filter(x => (x.status || 'new') === 'new').length);
      } catch (e) { setNavBadge('maintBadge', 0); }
      try {
        const c = await NanoStore.getConsultations();
        setNavBadge('consultBadge', c.filter(x => (x.status || 'new') === 'new').length);
      } catch (e) { setNavBadge('consultBadge', 0); }
    } finally { _extraBadgesBusy = false; }
  }

  // =====================================================================
  // 🛡️ محرر صفحة «الضمان والصيانة» (settings.warranty → warranty.html)
  // =====================================================================
  function warrantyDefaults() {
    const w = SITE.warranty || {};
    const arr = (v) => Array.isArray(v) ? v.slice() : [];
    return { duration: w.duration || '', covered: arr(w.covered), not_covered: arr(w.not_covered), steps: arr(w.steps), note: w.note || '' };
  }
  function currentWarranty() {
    const d = warrantyDefaults();
    let s = null;
    try { s = (NanoStore.getSettings() || {}).warranty; } catch (e) {}
    if (!s || typeof s !== 'object') return d;
    const arr = (v, fb) => Array.isArray(v) ? v.map(x => String(x || '').trim()).filter(Boolean) : fb;
    return {
      duration: typeof s.duration === 'string' ? s.duration : d.duration,
      covered: arr(s.covered, d.covered),
      not_covered: arr(s.not_covered, d.not_covered),
      steps: arr(s.steps, d.steps),
      note: typeof s.note === 'string' ? s.note : d.note
    };
  }
  function fillWarrantyForm(w) {
    setVal('w_duration', w.duration);
    setVal('w_covered', w.covered.join('\n'));
    setVal('w_not_covered', w.not_covered.join('\n'));
    setVal('w_steps', w.steps.join('\n'));
    setVal('w_note', w.note);
  }
  function loadWarrantyPage() { fillWarrantyForm(currentWarranty()); }
  function warrantyLines(id, maxLines) {
    return String(getVal(id) || '').split(/\r?\n/)
      .map(s => s.replace(/^\s*(?:[-•*–]|\d+[.)-])\s*/, '').trim())
      .filter(Boolean).slice(0, maxLines).map(s => s.slice(0, 300));
  }
  window.saveWarrantyPage = async function() {
    const warranty = {
      duration: String(getVal('w_duration') || '').trim().slice(0, 200),
      covered: warrantyLines('w_covered', 15),
      not_covered: warrantyLines('w_not_covered', 15),
      steps: warrantyLines('w_steps', 10),
      note: String(getVal('w_note') || '').trim().slice(0, 600),
      updated_at: new Date().toISOString()
    };
    if (!warranty.covered.length || !warranty.steps.length) {
      toast('اكتب نقطة واحدة على الأقل في «الضمان بيغطي» وفي «خطوات طلب الصيانة»', 'error');
      return;
    }
    try {
      await NanoStore.saveSettings({ warranty });
      fillWarrantyForm(warranty);
      toast('✅ تم الحفظ — صفحة الضمان اتحدثت');
    } catch (e) { toast(errMsg(e, 'فشل الحفظ'), 'error'); }
  };
  window.resetWarrantyPage = function() {
    if (!confirm('ترجّع النص المبدئي في الخانات؟ (مش هيتحفظ غير لما تدوس «حفظ»)')) return;
    fillWarrantyForm(warrantyDefaults());
    toast('رجّعنا النص المبدئي — دوس «حفظ» علشان يتطبّق', 'info');
  };

  // Sidebar links
  qsa('.sidebar-link[data-page]').forEach(l => l.addEventListener('click', () => goPage(l.dataset.page)));

  // Tabs (product modal)
  qsa('.tab-btn').forEach(b => {
    b.addEventListener('click', () => {
      const tab = b.dataset.tab;
      qsa('.tab-btn').forEach(x => x.classList.toggle('active', x===b));
      qsa('.tab-content').forEach(c => c.classList.toggle('hidden', !c.classList.contains('tab-'+tab)));
    });
  });

  // Auto-update live preview on form changes
  ['p_name','p_description','p_price','p_discount','p_stock','p_category','p_image_url','p_rating','p_reviews'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('input', () => {
      if (id === 'p_image_url') updateImagePreview(id);
      if (id === 'p_price' || id === 'p_discount') updateDiscountPreview();
      updateLivePreview();
    });
  });
  ['p_category','p_rating','p_reviews'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('change', () => updateLivePreview());
  });
  ['p_hot','p_new','p_bestseller','p_made_to_order'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('change', () => {
      if (id === 'p_made_to_order') setStockMode(el.checked);
      updateLivePreview();
    });
  });

  function initAdmin() {
    renderDashboard();
    bindFilePickers();
    // the new lists need the live database: count them once it is ready, and when the tab comes back
    setTimeout(updateExtraBadges, 1200);
  }
  document.addEventListener('rody:data-fresh', () => {
    updateExtraBadges();
    const active = qs('.pane.active');
    const page = active && active.dataset.pane;
    if (page === 'reports') renderReports();
    if (page === 'drafts') renderDrafts();
    if (page === 'maintenance') renderMaintenance();
    if (page === 'consultations') renderConsultations();
    if (page === 'notify' && !_notify) loadNotifyPage();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') updateExtraBadges(); });

  document.addEventListener('DOMContentLoaded', () => {
    if (NanoStore.isLoggedIn()) showAdmin();
    else showLogin();

    // ✅ Real-time: تحديث فوري للوحة التحكم بدون refresh
    ['rody:products-updated','rody:categories-updated','rody:testimonials-updated','rody:settings-updated','rody:coupons-updated','rody:returns-updated','rody:orders-updated'].forEach(evt => {
      document.addEventListener(evt, () => {
        // ✅ تحديث اللوجو في السايدبار عند تغيير الإعدادات
        if (evt === 'rody:settings-updated') applyAdminBrandLogo();
        const active = qs('.pane.active');
        if (!active) return;
        const page = active.dataset.pane;
        if (page === 'dashboard') renderDashboard();
        if (page === 'products') renderProducts();
        if (page === 'categories') renderCategoriesEditor();
        if (page === 'testimonials') renderTestiList();
        if (page === 'coupons') renderCoupons();
        if (page === 'returns') renderReturns();
        if (page === 'orders') renderOrders();
        if (page === 'customers') renderCustomers();
        if (evt === 'rody:orders-updated') {
          // a new order closes the matching abandoned cart on the server
          if (page === 'reports') renderReports();
          if (page === 'drafts') renderDrafts();
          else updateExtraBadges();
        }
        if (page === 'customer-service') loadCustomerService();
      });
    });

    // ✅ حارس دائم: التأكد إن اللوجو دائماً ظاهر في السايدبار
    setInterval(() => {
      try {
        const logoBox = document.querySelector('.sidebar-brand-logo');
        if (!logoBox) return;
        const s = NanoStore.getSettings();
        const logoUrl = (s && s.brand && s.brand.logo) || '';
        if (logoUrl) {
          const img = logoBox.querySelector('img');
          if (!img || img.getAttribute('src') !== logoUrl) {
            applyAdminBrandLogo();
          }
        }
      } catch (e) {}
    }, 3000);

    // تحديث عدادات الباج الفوري (طلبات جديدة + استرجاعات)
    document.addEventListener('rody:orders-updated', updateBadges);
    document.addEventListener('rody:returns-updated', updateBadges);
  });

  async function updateBadges() {
    try {
      const orders = await NanoStore.getAllOrders();
      const newOrders = orders.filter(o => (o.shipping_status||'pending') === 'pending').length;
      const ordBadge = $('ordersBadge');
      if (ordBadge) {
        if (newOrders > 0) { ordBadge.style.display = 'inline-flex'; ordBadge.textContent = newOrders; }
        else { ordBadge.style.display = 'none'; }
      }
      const retBadge = $('returnsBadge');
      if (retBadge) {
        const pending = NanoStore.getReturns().filter(r => (r.status||'pending') === 'pending').length;
        if (pending > 0) { retBadge.style.display = 'inline-flex'; retBadge.textContent = pending; }
        else { retBadge.style.display = 'none'; }
      }
    } catch (e) {}
  }
  // ✅ Helper: ضبط تاريخ صلاحية شارة "جديد" بعد X يوم
  window.setNewExpiryDays = function(days) {
    const el = document.getElementById('p_new_expires_at');
    if (!el) return;
    const d = new Date(Date.now() + Number(days) * 86400000);
    const pad = n => String(n).padStart(2, '0');
    el.value = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    // تفعيل checkbox "جديد" تلقائياً
    const cb = document.getElementById('p_new');
    if (cb) cb.checked = true;
  };
})();

/* =====================================================================
   🔎 «تحديث صفحات جوجل» — settings pane
   Starts supabase/functions/trigger-seo-build → GitHub "seo-build" workflow
   (npm run build:seo + Firebase deploy). Disabled until Supabase is connected.
   ===================================================================== */
(function () {
  'use strict';
  var btn = document.getElementById('seoBuildBtn');
  if (!btn) return;
  var lastEl = document.getElementById('seoBuildLast');
  var statusEl = document.getElementById('seoBuildStatus');
  var noteEl = document.getElementById('seoBuildNote');
  var STATUS_AR = {
    queued: 'اتطلب — مستني التشغيل',
    running: 'شغال دلوقتي…',
    success: 'تم بنجاح ✓',
    failed: 'فشل ✗',
    error: 'فشل ✗'
  };
  function fmt(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d)) return '—';
    try { return d.toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return d.toISOString(); }
  }
  function configured() {
    return !!window.SBT_SUPABASE_CONFIGURED && !window.SBT_ADMIN_PREVIEW &&
      window.NanoStore && typeof NanoStore.requestSeoBuild === 'function' &&
      (typeof NanoStore.isConfigured !== 'function' || NanoStore.isConfigured());
  }
  function render(st) {
    st = st || {};
    lastEl.textContent = fmt(st.finished_at || st.requested_at || st.updated_at);
    statusEl.textContent = STATUS_AR[st.status] || (st.status ? String(st.status) : 'لسه ما اتشغلش');
    if (st.message) noteEl.textContent = st.message;
  }
  async function refresh() {
    if (!configured()) return;
    try { render(await NanoStore.getSeoBuildStatus()); } catch (e) {}
  }
  function init() {
    if (!configured()) {
      btn.disabled = true;
      btn.title = 'هيشتغل بعد ربط قاعدة البيانات';
      noteEl.textContent = 'هيشتغل بعد ربط قاعدة البيانات';
      statusEl.textContent = 'غير متاح';
      return;
    }
    btn.disabled = false;
    noteEl.textContent = 'التحديث بياخد حوالي ٢–٥ دقايق، وبعدها جوجل بيقرا الصفحات الجديدة في زيارته الجاية.';
    refresh();
    document.addEventListener('rody:seo-build-updated', function (e) { render(e.detail); });
    // the settings pane may be opened long after load → refresh when it is shown
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-page="settings"]');
      if (t) refresh();
    });
  }
  btn.addEventListener('click', async function () {
    if (btn.disabled || !configured()) return;
    btn.disabled = true;
    var old = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الطلب…';
    try {
      var r = await NanoStore.requestSeoBuild();
      render(Object.assign({ status: 'queued', requested_at: new Date().toISOString() }, r && r.state));
      if (window.adminToast) adminToast('اتطلب تحديث صفحات جوجل ✓');
    } catch (err) {
      statusEl.textContent = 'فشل ✗';
      noteEl.textContent = (err && err.message) || 'حصل خطأ';
      if (window.adminToast) adminToast((err && err.message) || 'فشل طلب التحديث', 'error');
    } finally {
      btn.innerHTML = old;
      // short cool-down so it isn't pressed twice by mistake
      setTimeout(function () { btn.disabled = !configured(); }, 15000);
    }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
