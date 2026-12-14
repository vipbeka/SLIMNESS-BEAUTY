/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — Site configuration (load FIRST)
   ---------------------------------------------------------------------
   - كل بيانات البراند هنا ثابتة في الكود ولا تُقرأ من قاعدة البيانات.
   - ربط Supabase الجديد: املأ supabase.url و supabase.anonKey فقط
     (راجع supabase/SETUP.md). لا تضع service_role أو أي مفتاح سري هنا.
   - طالما supabase.url فاضي: المتجر يشتغل من البيانات الافتراضية،
     والطلبات تتبعت كاملة على واتساب.
   ===================================================================== */
(function () {
  'use strict';

  var cfg = {
    // ---------- Backend (empty until the new project is connected) ----------
    supabase: {
      url: 'https://fboxeosrqioihxnftpcr.supabase.co',
      anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZib3hlb3NycWlvaWh4bmZ0cGNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNDUxMjcsImV4cCI6MjExMjgyMTEyN30.T2nJOySYSUk2JfdBgisshKC9YFq466_pw3LKWWzgmc8', // public anon key (safe in the browser; RLS protects data)
      bucket: 'products'  // public storage bucket (created by supabase/schema.sql)
    },
    turnstile: {
      siteKey: ''         // Cloudflare Turnstile public site key (optional)
    },

    // ---------- Brand (hardcoded; overrides any database value) ----------
    brand: {
      name_ar: 'SLIMNESS & BEAUTY TECHNOLOGIES',
      name_en: 'SLIMNESS & BEAUTY TECHNOLOGIES',
      short_name: 'SBT',
      tagline: 'أجهزة تخسيس وعلاج طبيعي وتجميل',
      client_name: 'عادل احمد',
      client_title: 'أقوى مدير مبيعات في مصر',
      logo: 'assets/logo.png',
      logo_on_dark: 'assets/logo-transparent.png',
      whatsapp: '201016019537',             // wa.me format
      whatsapp_display: '+20 101 601 9537',
      email: '',                            // [STORE_EMAIL] — leave empty until provided
      location: 'جمهورية مصر العربية',
      domain: '',                           // [NEW_DOMAIN] — e.g. https://example.com
      socials: { instagram: '', facebook: '', tiktok: '' }
    },

    // ---------- Hero (hardcoded; same values are written in index.html) ----------
    hero: {
      word_1: 'عادل',
      word_2: 'احمد',
      word_1_display: 'عــادل',
      word_2_display: 'احـــمد',
      tagline: 'أقوى مدير مبيعات في مصر',
      image: 'assets/hero-client.png',
      image_alt: 'عادل احمد، مدير مبيعات SLIMNESS & BEAUTY TECHNOLOGIES',
      cta_text: 'ابدأ التسوق',
      cta_href: '#shopSection'
    },

    // ---------- Folder cards under the hero ----------
    hero_cards: {
      // لو العميل أعطى رقم حقيقي (مثلاً سنين خبرة) اكتبه هنا ليظهر في الكارت الثاني.
      // متكتبش أرقام عملاء غير حقيقية.
      trust_number: ''
    },

    // ---------- SEO (read by the page AND by scripts/build-seo.mjs) ----------
    seo: {
      // TODO(client): the live site URL without a trailing slash, e.g. 'https://example.com'.
      // Every canonical, og:url, sitemap and schema URL is built from it.
      // While empty, `npm run build:seo` uses https://example.com and prints a warning.
      siteUrl: '',
      defaultTitle: 'SLIMNESS & BEAUTY TECHNOLOGIES | أجهزة تنحيف وتجميل وعلاج طبيعي في مصر',
      defaultDescription: 'أجهزة تنحيف وتجميل وعلاج طبيعي أصلية للعيادات والمراكز والاستخدام المنزلي، مع توصيل لكل محافظات مصر ودفع عند الاستلام واستشارة مجانية قبل الشراء.',
      homeH1: 'أجهزة تنحيف وتجميل وعلاج طبيعي للعيادات والبيت في مصر',
      locale: 'ar_EG',
      ogImage: 'assets/og-image.jpg',
      ogImageAlt: 'SLIMNESS & BEAUTY TECHNOLOGIES — أجهزة تنحيف وتجميل وعلاج طبيعي',

      // Organization schema extras — leave empty until real data exists (never invent).
      organization: {
        // TODO(client): full address of the shop/office, or leave null if there is none.
        // e.g. { streetAddress: '...', addressLocality: 'القاهرة', addressRegion: 'القاهرة', postalCode: '', addressCountry: 'EG' }
        address: null,
        // TODO(client): links to official profiles (Facebook, Instagram, TikTok, Google Business Profile ...).
        // Filled automatically from brand.socials too; add any others here.
        sameAs: []
      },

      // FAQ shown on the homepage AND used for the FAQPage JSON-LD (same data, never differs).
      // Answers come from the store's existing policies (customer_service in js/store-v7.js).
      faq: [
        { q: 'بتوصلوا لأنهي محافظات وفي قد إيه؟',
          a: 'بنوصل لكل محافظات مصر، وتكلفة الشحن الخاصة بمحافظتك بتظهر أثناء إتمام الطلب. الطلب بيوصل عادة خلال 2 إلى 5 أيام عمل من تأكيده، وفريقنا بيتواصل معاك قبل التسليم لتأكيد العنوان والموعد.' },
        { q: 'هل ينفع أدفع عند الاستلام؟',
          a: 'أيوه، الدفع عند الاستلام متاح للطلبات داخل المحافظات اللي بنغطيها، ومتاح كمان الدفع أونلاين أو دفع عربون والباقي عند الاستلام.' },
        // TODO(client): add the warranty length (e.g. «ضمان سنة») and what it covers.
        { q: 'هل الأجهزة عليها ضمان؟',
          a: 'أيوه، كل جهاز عليه ضمان، وتفاصيل الضمان مكتوبة في صفحة الجهاز ومع الفاتورة.' },
        { q: 'إزاي أختار الجهاز المناسب لعيادتي أو للبيت؟',
          a: 'ابعتلنا تخصصك والخدمات اللي عايز تقدمها وميزانيتك من نموذج الاستشارة أو على واتساب، وخبراءنا هيقارنوا لك بين الأجهزة والأسعار ويرشحوا الأنسب ليك.' },
        { q: 'هل الاستشارة مجانية؟',
          a: 'أيوه، الاستشارة مجانية بالكامل ومن غير أي التزام بالشراء، وبنرد خلال 24 ساعة كحد أقصى.' },
        { q: 'هل ينفع أرجّع الجهاز؟',
          a: 'تقدر تطلب الاسترجاع خلال 7 أيام من تاريخ الاستلام، بشرط إن الجهاز يكون بحالته الأصلية وغير مستخدم ومعاه الكرتونة والملحقات والفاتورة. ابعت طلب الاسترجاع من صفحة تتبع الطلب.' }
      ]
    }
  };

  // keep the brand values consistent everywhere
  cfg.brand.tagline_client = cfg.hero.tagline;

  function deepFreeze(o) {
    Object.keys(o).forEach(function (k) {
      if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]);
    });
    return Object.freeze(o);
  }

  window.SBT_SITE_CONFIG = deepFreeze(cfg);
  window.SBT_SUPABASE_CONFIGURED = !!(cfg.supabase.url && cfg.supabase.anonKey);
})();
