# إعداد السيو (ظهور المتجر في جوجل)

الملف ده بيشرح إزاي صفحات المنتجات والأقسام بتتعمل، وإيه المطلوب قبل ما الموقع يشتغل على الدومين الحقيقي.

---

## الفكرة باختصار

- السكربت `scripts/build-seo.mjs` بيعمل صفحة HTML ثابتة لكل منتج (`/p/<slug>/`) ولكل قسم (`/c/<slug>/`). جوجل بيقرا الصفحات دي من غير ما يحتاج JavaScript.
- السكربت كمان بيحدّث `index.html` (العنوان والوصف وبيانات جوجل وقائمة المنتجات والأسئلة الشائعة)، و`sitemap.xml` و`robots.txt` و`404.html`.
- **مصدر البيانات:**
  - لو Supabase متوصل: المنتجات المنشورة بس.
  - لو مش متوصل: الكتالوج التجريبي في `js/data-v6.js`.
- مش محتاج تغيّر أي كود لما تربط قاعدة البيانات.

---

## 1) تشغيل محلي

محتاج Node 18 أو أحدث.

```bash
npm install
npm run build:seo      # يعمل الصفحات
npm run serve          # يفتح الموقع على http://localhost:8080
```

- `npm run build:images` بيعيد عمل صور WebP وصورة المشاركة `assets/og-image.jpg` (1200×630). شغّله بس لو غيّرت اللوجو أو صورة الهيرو.
- فولدرات `p/` و`c/` بتتعمل تلقائياً، ومتضافة في `.gitignore`. **ماتعدلش فيها بإيدك.**

---

## 2) قبل النشر — املا البيانات دي في `js/site-config.js`

| الحقل | المطلوب |
|---|---|
| `seo.siteUrl` | الدومين الحقيقي، مثلاً `https://sbt-egypt.com` (من غير `/` في الآخر). **لو فاضي، كل الروابط هتطلع `https://example.com`.** |
| `brand.socials` أو `seo.organization.sameAs` | روابط صفحات فيسبوك وإنستجرام وتيك توك الرسمية |
| `seo.organization.address` | عنوان المكتب أو المعرض لو موجود، مثلاً `{ streetAddress, addressLocality, addressCountry: 'EG' }` |
| `seo.faq` | راجع إجابة سؤال **الضمان** واكتب مدته الحقيقية |

كمان:

- **مقدمات الأقسام:** كل قسم له نص `intro` بيظهر أول صفحة القسم. النصوص الحالية مبدئية، فراجعها في `js/data-v6.js` (أو من قاعدة البيانات بعد الربط).
- **Firebase:** في `.firebaserc` غيّر `[NEW_FIREBASE_PROJECT]` لاسم مشروع Firebase.

بعد أي تعديل شغّل `npm run build:seo` تاني.

---

## 3) بعد ربط Supabase

1. عمود `slug` للمنتجات والأقسام موجود بالفعل في قاعدة البيانات (اتعمل مع إعداد Supabase).
2. الـ slug بيتملى تلقائياً من اسم المنتج في لوحة التحكم، وتقدر تعدّله. العربي مسموح.
   - **ماتغيّرش الـ slug بعد ما المنتج يتأرشف في جوجل**، لأن الرابط القديم هيبقى 404.
3. صفحة المنتج الثابتة بتجيب السعر والمخزون الحاليين من Supabase وهي مفتوحة، فالسعر اللي العميل بيشوفه دايماً محدّث.

---

## 4) التحديث التلقائي (GitHub + Firebase)

الملف `.github/workflows/seo-build.yml` بيعيد بناء الصفحات وينشرها على Firebase في 3 حالات:

- **كل يوم الساعة 12 بالليل UTC** (2 الصبح بتوقيت مصر).
- **من زرار «تحديث صفحات جوجل»** في لوحة التحكم ← الإعدادات.
- **يدوياً** من GitHub ← Actions ← seo-build ← Run workflow.

### أسرار GitHub

المكان: Settings ← Secrets and variables ← Actions.

| السر | لازم؟ | منين |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | **أيوه** | Firebase Console ← Project settings ← Service accounts ← Generate new private key. حط محتوى ملف JSON كله. |
| `SUPABASE_URL`، `SUPABASE_ANON_KEY` | لا | بس لو مش مكتوبين في `js/site-config.js` |
| `SUPABASE_SERVICE_ROLE_KEY` | لا | عشان لوحة التحكم تعرض «تم بنجاح» أو «فشل» بعد ما التحديث يخلص |

### زرار لوحة التحكم (Edge Function)

```bash
supabase functions deploy trigger-seo-build
supabase secrets set GITHUB_TOKEN_SEO=<token> GITHUB_REPO=<owner>/<repo>
```

- `GITHUB_TOKEN_SEO` هو Fine-grained token:
  - الصلاحية على الريبو ده بس.
  - **Contents: Read and write**.
- الزرار بيتأكد إن اللي ضاغط أدمن (من جدول `admin_users`).
- مايقبلش ضغطتين ورا بعض في أقل من دقيقتين.
- قبل ربط قاعدة البيانات الزرار بيبقى مقفول ومكتوب جنبه «هيشتغل بعد ربط قاعدة البيانات».

---

## 5) Google Search Console

1. ادخل [search.google.com/search-console](https://search.google.com/search-console) وضيف الدومين.
2. أكّد الملكية:
   - الأسهل بـ DNS (سجل TXT عند شركة الدومين).
   - أو بملف HTML تحطه في فولدر المشروع وتنشر.
3. من **Sitemaps** ضيف: `sitemap.xml`
4. من **URL Inspection** جرّب صفحة منتج واطلب الأرشفة (Request indexing).
5. اختبر بيانات المنتج على [search.google.com/test/rich-results](https://search.google.com/test/rich-results).

---

## ملاحظات

- مفيش تقييمات (نجوم) في بيانات جوجل، لأن مفيش تقييمات حقيقية لسه. ماتضيفش تقييمات وهمية: جوجل بيعاقب عليها.
- مفيش ادعاءات طبية في الصفحات غير اللي مكتوبة في وصف المنتج نفسه، فخلي الوصف دقيق.
- الصفحات المحمية مقفولة على جوجل في `robots.txt`: الأدمن، والتتبع، وتأكيد العميل، والتشخيص.
