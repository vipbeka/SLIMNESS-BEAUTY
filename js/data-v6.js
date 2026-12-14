/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — Default (demo) Catalog & Categories
   ---------------------------------------------------------------------
   - بيظهر لما Supabase مش متوصل، أو لحد ما الأدمن يضيف منتجاته.
   - الأسعار تجريبية بالجنيه المصري (ج.م) — عدّلها من لوحة التحكم بعد الربط.
   - الصور placeholders محلية (assets/products/*.svg) — بدّلها بصور الأجهزة الحقيقية.
   - مفيش آراء عملاء افتراضية (DEFAULT_TESTIMONIALS فاضية عن قصد).
   ===================================================================== */
(function () {
  'use strict';

  var categories = [
    { id: 'cat-slimming', slug: 'slimming-body-contouring', name: 'أجهزة التخسيس ونحت القوام', icon: 'fa-wave-square', image: '',
      // TODO(client): راجع نص المقدمة ده (بيظهر أعلى صفحة القسم /c/slimming-body-contouring/)
      intro: 'أجهزة تخسيس ونحت قوام للعيادات والمراكز والاستخدام المنزلي، من الكافيتيشن والراديو فريكونسي للفاكيوم. قارن بين المواصفات والأسعار، واطلب استشارة مجانية لو محتار تختار.' },
    { id: 'cat-physio', slug: 'physiotherapy',   name: 'أجهزة العلاج الطبيعي',      icon: 'fa-hand-holding-medical', image: '',
      // TODO(client): راجع نص المقدمة ده (بيظهر أعلى صفحة القسم /c/physiotherapy/)
      intro: 'أجهزة علاج طبيعي لعيادات العلاج الطبيعي والاستخدام المنزلي، زي أجهزة التنبيه الكهربائي والموجات فوق الصوتية العلاجية. كل جهاز معاه تفاصيله الكاملة وسعره.' },
    { id: 'cat-beauty', slug: 'beauty-skin-care',   name: 'أجهزة التجميل والبشرة',     icon: 'fa-spa', image: '',
      // TODO(client): راجع نص المقدمة ده (بيظهر أعلى صفحة القسم /c/beauty-skin-care/)
      intro: 'أجهزة تجميل وعناية بالبشرة للمراكز والعيادات، زي الهيدرافيشيال والديرمابن. شوف مواصفات كل جهاز وسعره، وكلمنا لو محتاج مساعدة في الاختيار.' },
    { id: 'cat-laser', slug: 'laser-hair-removal',    name: 'ليزر إزالة الشعر',           icon: 'fa-bolt', image: '',
      // TODO(client): راجع نص المقدمة ده (بيظهر أعلى صفحة القسم /c/laser-hair-removal/)
      intro: 'أجهزة ليزر إزالة الشعر للمراكز والعيادات، بمواصفات وأطوال موجية مختلفة. تفاصيل كل جهاز وسعره هنا، والاستشارة قبل الشراء مجانية.' }
  ];

  var created = '2026-12-01T10:00:00.000Z';
  function day(n) { return new Date(Date.parse(created) + n * 86400000).toISOString(); }

  var products = [
    {
      id: 'sbt-p001',
      slug: 'cavitation-6-in-1',
      name: 'جهاز كافيتيشن 6 في 1 لنحت القوام',
      category_id: 'cat-slimming',
      price: 18500,
      discount_percent: 10,
      description: 'جهاز كافيتيشن احترافي بستة رؤوس: كافيتيشن 40K، راديو فريكونسي للوش والجسم، فاكيوم، وليبو ليزر. مناسب للمراكز ولجلسات تكسير الدهون ونحت القوام وشد الجلد.\nيشمل: الجهاز والرؤوس وكابل الكهرباء ودليل التشغيل.',
      image_url: 'assets/products/slimming.svg',
      stock: 6,
      is_best: true,
      rating: 0,
      reviews_count: 0,
      created_at: day(1)
    },
    {
      id: 'sbt-p002',
      slug: 'radio-frequency-skin-tightening',
      name: 'جهاز راديو فريكونسي لشد الجلد والجسم',
      category_id: 'cat-slimming',
      price: 14900,
      discount_percent: 0,
      description: 'جهاز راديو فريكونسي (RF) متعدد الأقطاب لشد الجلد وتحسين مظهر السيلوليت وتنعيم الخطوط في الوش والجسم، مع تحكم رقمي في الحرارة والوقت.',
      image_url: 'assets/products/slimming.svg',
      stock: 8,
      rating: 0,
      reviews_count: 0,
      created_at: day(2)
    },
    {
      id: 'sbt-p003',
      slug: 'vacuum-red-light-body-contouring',
      name: 'جهاز فاكيوم وضوء أحمر لنحت الجسم',
      category_id: 'cat-slimming',
      price: 22000,
      discount_percent: 0,
      description: 'جهاز فاكيوم مع رولر وضوء أحمر وأشعة تحت حمراء لتنشيط الدورة الدموية وتقليل احتباس السوائل ونحت مناطق البطن والأرداف.',
      image_url: 'assets/products/slimming.svg',
      stock: 4,
      is_new: true,
      rating: 0,
      reviews_count: 0,
      created_at: day(6)
    },
    {
      id: 'sbt-p004',
      slug: 'tens-ems-digital-stimulator',
      name: 'جهاز تنبيه كهربائي TENS / EMS رقمي',
      category_id: 'cat-physio',
      price: 2450,
      discount_percent: 0,
      description: 'جهاز تنبيه كهربائي رقمي بقناتين وبرامج متعددة لتخفيف الألم (TENS) وتقوية العضلات (EMS). خفيف ومناسب للاستخدام المنزلي وجلسات العلاج الطبيعي.\nيشمل: 4 أقطاب لاصقة وكابلات وشاحن.',
      image_url: 'assets/products/physio.svg',
      stock: 20,
      is_hot: true,
      rating: 0,
      reviews_count: 0,
      created_at: day(3)
    },
    {
      id: 'sbt-p005',
      slug: 'therapeutic-ultrasound',
      name: 'جهاز موجات فوق صوتية علاجية (ألتراساوند)',
      category_id: 'cat-physio',
      price: 9800,
      discount_percent: 0,
      description: 'جهاز ألتراساوند علاجي بتردد 1 و3 ميجاهرتز لعلاج آلام العضلات والمفاصل والتهابات الأوتار، مع وضع نبضي ومستمر ومؤقت جلسة.',
      image_url: 'assets/products/physio.svg',
      stock: 7,
      rating: 0,
      reviews_count: 0,
      created_at: day(4)
    },
    {
      id: 'sbt-p006',
      slug: 'hydrafacial-7-in-1',
      name: 'جهاز هيدرافيشيال 7 في 1 لتنظيف البشرة',
      category_id: 'cat-beauty',
      price: 16500,
      discount_percent: 8,
      description: 'جهاز هيدرافيشيال متكامل: تقشير مائي، شفط رؤوس سوداء، أكسجين، راديو فريكونسي، ألتراساوند، وبارد/ساخن للعناية العميقة بالبشرة في جلسة واحدة.',
      image_url: 'assets/products/beauty.svg',
      stock: 5,
      rating: 0,
      reviews_count: 0,
      created_at: day(5)
    },
    {
      id: 'sbt-p007',
      slug: 'electric-dermapen',
      name: 'جهاز ديرمابن كهربائي للعناية بالبشرة',
      category_id: 'cat-beauty',
      price: 3200,
      discount_percent: 0,
      description: 'ديرمابن كهربائي بسرعات متعددة وأعماق قابلة للضبط لجلسات تحسين الملمس وآثار الحبوب وتعزيز امتصاص السيرومات.\nيشمل: 10 خراطيش إبر معقمة.',
      image_url: 'assets/products/beauty.svg',
      stock: 15,
      is_new: true,
      rating: 0,
      reviews_count: 0,
      created_at: day(7)
    },
    {
      id: 'sbt-p008',
      slug: 'diode-laser-808-hair-removal',
      name: 'جهاز ليزر دايود 808 لإزالة الشعر',
      category_id: 'cat-laser',
      price: 145000,
      discount_percent: 0,
      description: 'جهاز ليزر دايود بثلاث أطوال موجية (755 / 808 / 1064 nm) مع تبريد بالتلامس، مناسب لكل أنواع البشرة. للمراكز والعيادات، ومعاه تدريب على التشغيل.',
      image_url: 'assets/products/laser.svg',
      stock: 2,
      is_best: true,
      rating: 0,
      reviews_count: 0,
      created_at: day(8)
    }
  ];

  window.DEFAULT_CATALOG = { products: products, categories: categories };
  window.DEFAULT_PRODUCTS = products;
  window.DEFAULT_CATEGORIES = categories;
  // لا توجد آراء عملاء افتراضية — القسم يختفي لحد ما تتضاف آراء حقيقية.
  window.DEFAULT_TESTIMONIALS = [];
})();

// قوالب أقسام جاهزة للوحة التحكم (الأقسام → قوالب جاهز)
window.STORE_CATEGORY_PRESETS = {
  slimming: [
    { name: 'أجهزة التخسيس', icon: 'fa-weight-scale' },
    { name: 'نحت وشد الجسم', icon: 'fa-person-running' },
    { name: 'أجهزة التجميل', icon: 'fa-wand-magic-sparkles' },
    { name: 'ليزر إزالة الشعر', icon: 'fa-sun' }
  ],
  clinic: [
    { name: 'تحفيز كهربي TENS/EMS', icon: 'fa-bolt' },
    { name: 'موجات فوق صوتية علاجية', icon: 'fa-wave-square' },
    { name: 'أجهزة العلاج الطبيعي', icon: 'fa-hand-holding-medical' },
    { name: 'مستلزمات العيادة', icon: 'fa-boxes-stacked' }
  ],
  beauty: [
    { name: 'العناية بالبشرة', icon: 'fa-spa' },
    { name: 'هيدرافيشيال', icon: 'fa-droplet' },
    { name: 'ديرمابن وميزو', icon: 'fa-syringe' },
    { name: 'ليزر', icon: 'fa-sun' }
  ],
  parts: [
    { name: 'رؤوس وملحقات', icon: 'fa-screwdriver-wrench' },
    { name: 'جل ومستهلكات', icon: 'fa-droplet' },
    { name: 'قطع غيار', icon: 'fa-boxes-stacked' }
  ]
};
