You are working in an existing static e-commerce store (plain HTML/CSS/JS, no build step, Supabase backend) in the current folder. It was built for another client, and we are turning it into a new, independent store in the same field (slimming, physiotherapy and beauty devices):

1. Hardcode the new store name and the client's name directly in the code, so they never depend on database values.
2. Disconnect the old client's Supabase and Firebase completely, but KEEP every feature (admin panel, order tracking, returns, coupons, testimonials, checkout). The store will be connected to a brand-new Supabase project for this client at the very end, in a separate step, so leave the connection empty and ready.
3. Remove the old hero and build a new one that copies design-reference/hero-reference.jpg.
4. Apply the new logo colors and redesign about 50% of the site.

The site is Arabic and RTL, and all visible copy stays in Arabic (Egyptian tone is fine).

## New brand data (all assets are already in this folder)
- Store name: SLIMNESS & BEAUTY TECHNOLOGIES
- Client name: عادل احمد (hero words: «عادل» and «احمد»)
- Hero tagline: «أقوى مدير مبيعات في مصر»
- Logo: TSB monogram, navy and teal on white.
  - assets/logo.png (white background, already replaced)
  - assets/logo-transparent.png (transparent, for dark backgrounds)
  - assets/favicon.png (512x512) and assets/icon-192.png (192x192)
- Brand colors, sampled from the logo file: navy #12284F (primary), teal #0F9BA8 (accent).
- Client photo: assets/hero-client.png (background already removed, transparent PNG, 388x674, cropped at the waist). Original: assets/hero-client-original.jpg. It's small, so never upscale it past its natural height on desktop; cap it with max-height and keep it sharp.
- Hero design reference: design-reference/hero-reference.jpg. Open it first and copy its layout and feel as closely as you can.
- Store WhatsApp number: 01016019537 (international format for wa.me links: 201016019537; display as +20 101 601 9537).
- Store email: [STORE_EMAIL] (leave empty in the UI if still a placeholder).
- New domain: [NEW_DOMAIN]. While it's a placeholder, use relative URLs where possible and list every spot that needs the domain in your final report.

## Project map (already analyzed)
- index.html loads js/supabase-init-v7.js, js/data-v6.js, js/store-v7.js, js/email-v6.js, js/invoice-v6.js, js/motion.js, js/turnstile-config.js, js/turnstile-checkout.js, js/app.js and js/firebase-config.js (module), plus css/main.css, decorations.css, enhancements.css, new-features.css, motion.css.
- admin.html, admin-login.html and track.html load the other copies: js/store.js, js/data.js, js/email.js, js/invoice.js, js/admin.js, css/admin.css and css/rody-luxe.css.
- Today every product, category, testimonial, coupon, setting, order and return is read from and written to the old client's Supabase project (js/supabase-init-v7.js, tables products, categories, testimonials, settings id='main', orders, coupons, returns, password_resets, credentials; storage bucket 'rody'; realtime channel; edge function /functions/v1/submit-order around store-v7.js line 904). js/firebase-config.js runs the old client's Firebase Analytics, and .firebaserc points at the old client's hosting project "nono-eg".
- js/app.js (around lines 298 to 330) writes settings into the `data-bind` elements. DEFAULT_SETTINGS lives in store-v7.js and store.js.
- Color tokens: `:root` in css/main.css and `:root` in css/enhancements.css (--bambi-*, --grad-bambi, --grad-bambi-strong, --shadow-bambi). Many colors are hardcoded (#8b1a3a, #3a0a17, #5c1223, #c9a56a, #c9a961, #d4b87a, #1a1a1a, rgba(139,26,58,…), rgba(201,169,97,…)) across CSS, HTML and JS.
- Old names: "Nano Medical", "NANO MEDICAL", "نانو", "نانو ميديكال", nano-eg.com, and leftovers of an older fashion store called RODY ("RODY · Luxe Fashion", rodyclothing.com, "Why RODY", "RODY Signature", etc.).

## 0) Disconnect the old Supabase and Firebase, keep every feature (do this first)
Goal: no request ever reaches the old client's Supabase or Firebase, all features stay in the code, and connecting the new Supabase project later means filling in one config file.
- Create js/site-config.js, loaded first on every page, holding:
  - `supabase: { url: '', anonKey: '', bucket: 'products' }` (empty for now; the new project gets plugged in here at the end)
  - `turnstile: { siteKey: '' }` (empty for now)
  - the hardcoded brand data: store name, client name, tagline, WhatsApp 201016019537, email, location («جمهورية مصر العربية»), socials, and the hero texts and image.
- js/supabase-init-v7.js: remove the old URL, anon key and bucket 'rody', and read them from js/site-config.js instead. When the url is empty, don't load the SDK or create a client; fire the existing "supabase not configured" path (rody:supabase-error or a new rody:supabase-offline event) so the rest of the code falls back cleanly.
- Data layer (store-v7.js and store.js, keep them in sync): when Supabase is not configured, the storefront must still work from the built-in defaults: DEFAULT_SETTINGS plus the demo catalog in data.js / data-v6.js. The loading screen must still hide right away (fire 'rody:data-fresh' as soon as the defaults are applied, don't wait for the 8-second fallback). Writes that need the database (placing an order, returns, admin saves) must show a clear Arabic message instead of crashing, and checkout must fall back to sending the full order as a WhatsApp message to 201016019537 (order number generated locally, items with quantity and price, subtotal, shipping for the chosen governorate, total, customer name, phone, backup phone, governorate, address, notes, payment method). When Supabase is configured later, everything works exactly as it does today (tables, realtime, storage, the submit-order edge function, Supabase Auth for the admin login).
- Brand values (store name, client name, tagline, WhatsApp, hero texts and image) come from js/site-config.js and override anything stored in the database settings, so an old or empty settings row can never show the wrong name. The admin panel still edits everything else (products, categories, prices, shipping, testimonials, coupons, policies); in the admin "brand" and "hero" pages, show those hardcoded fields as read-only with a note that they live in js/site-config.js.
- Replace the old demo catalog in data.js and data-v6.js (fashion products) with 8 demo slimming/physiotherapy/beauty devices and 3 or 4 matching categories, same object shape, Arabic names and descriptions, prices in ج.م, using a local SVG placeholder image in assets/products/. No external stock photos of clothes. Don't ship fake customer reviews: leave default testimonials empty and hide the testimonials section when it's empty.
- Firebase: delete js/firebase-config.js and its script tags on every page (it ran the old client's Analytics). In .firebaserc, replace "nono-eg" with "[NEW_FIREBASE_PROJECT]" so a deploy can never overwrite the other client's site. In firebase.json, add "supabase/**", "design-reference/**" and "CLAUDE_PROMPT.md" to hosting.ignore.
- Turnstile: js/turnstile-config.js reads the site key from js/site-config.js. When it's empty, skip the widget and let checkout continue without it.
- Clear old client data from every default and every page: the Vodafone Cash number 01222410493, old WhatsApp numbers, rodyclothing.com, info@ Nano Medicalclothing.com, the Brevo sender name, etc. Use 201016019537 where a WhatsApp number is needed and leave other unknown values empty.
- Prepare the new backend without running anything: create a folder supabase/ with
  - supabase/schema.sql: every table, column, index, Row Level Security policy and storage bucket the code uses (products, categories, testimonials, settings id='main', orders, coupons, returns, password_resets, credentials, and anything else you find in store.js, store-v7.js, admin.js and track.html), with RLS that lets the public read the catalog and settings only, lets the public place orders and returns only through the edge function, and lets only signed-in admins write.
  - supabase/functions/submit-order/index.ts: a new edge function that matches exactly what the client sends today (look at store-v7.js around line 904 and js/turnstile-checkout.js), validates the order, recalculates prices from the products table, verifies the Turnstile token only when a TURNSTILE_SECRET env var is set, and saves the order.
  - supabase/SETUP.md: short steps to connect a new project later (create the project, run schema.sql, deploy the function, create the admin user in Supabase Auth, paste the URL and anon key into js/site-config.js, optional Turnstile keys).
  Don't create projects, don't call any Supabase API and don't deploy.
- After this step, grep the whole folder for orjpgkajhrbszgeanuta, the old anon key, nono-eg, gstatic.com/firebasejs and the old Turnstile key 0x4AAAAAAFW: nothing may remain.

## Do not touch
- The "Powered by" link in the footer of index.html and track.html stays exactly as it is.
- Cart, favorites, product modal, search, filters, sorting, checkout steps, order tracking, returns, invoices and the admin panel must keep their behavior; only their connection, name, colors and the hero change.
- Internal identifiers that visitors never see (localStorage keys rody_*, events rody:*, window.__RODY_SB__, NanoStore, table names, and every id, class and data-bind the JS uses) may stay as they are. Don't rename them unless it's safe.
- No deploy, no commit, no push, and no calls to any Supabase or Firebase project.

## 1) Hardcode the name everywhere
- <title>, meta description/keywords/author, og:* and twitter:* (including og:image:alt), JSON-LD (Store and WebSite), canonical and hreflang, robots.txt and sitemap.xml.
- The loading screen #siteLoader, navbar, footer and copyright line, the «ليه …؟» heading, the WhatsApp message texts, every invoice and email template, and the titles and headers of admin.html, admin-login.html, track.html, customer-confirm.html and diagnose.html.
- Write the name straight into the HTML as well as js/site-config.js, so the page shows the right name even before JS runs. Delete the prepaint script in the <head> of index.html that reads old settings from localStorage (it reads a wrong key anyway), and set document.title in plain HTML.
- Remove RODY leftovers and fashion copy from all visible text (dresses, fashion, fabrics, "Luxe Fashion", 👗, «قماش فاخر أصلي», etc.) and write Arabic copy about slimming, physiotherapy and beauty devices instead, addressed to everyone, not only women (replace «كلمينا», «كوني أول واحدة», etc.).
- At the end, grep for Nano, NANO, نانو, nano-eg, RODY, Rody, rodyclothing, Luxe and bambi and list anything left with the reason. Internal variable names like NanoStore may stay, but no old name may appear on screen, in meta tags, in the admin panel, in invoices or in messages.

## 2) Colors from the logo
- Build a full palette from #12284F (brand) and #0F9BA8 (accent): darker and lighter steps of each, light backgrounds leaning white / very light teal (not the old cream-gold), teal borders and glows.
- Starting proposal (adjust if contrast needs it): --brand #12284F, --brand-dark #0B1A36, --brand-deep #071226, --brand-2 #1C3766, --brand-3 #2E4C80, --brand-light #E3F4F6, --accent #0F9BA8, --accent-warm #3FB8C2, --accent-dark #0A7480, --gold = --accent, --bg #F4F8FA, --bg-2 #E9F1F5, --bg-3 #D6E6EC, body text #0F1D33.
- --bambi-*, --grad-bambi and --grad-bambi-strong become navy → teal gradients.
- Replace hardcoded hex/rgba colors with var(...) tokens, except inside the invoice template, where you swap in the new hex values directly.
- Update <meta name="theme-color"> and the loading-screen colors.
- Text contrast must meet WCAG AA (4.5:1) at minimum.
- Keep status colors and product badges (new, sale, hot, etc.) distinct and readable.

## 3) Remove the old hero and build the new one
- Delete the old hero completely: its markup (.hero-grid, .hero-content, .hero-visual, the three .hero-card images from Unsplash, .hero-floating-badge, .hero-stats, .hero-glow), its CSS rules in every stylesheet, and its render code in app.js. Also remove any other leftover Unsplash/fashion images from collections and defaults.
- Build the new hero to match design-reference/hero-reference.jpg:
  - Very dark page frame around the hero (about #071226). The hero is one near-full-width block with about 16 to 20px margin and 28 to 32px border-radius, height min(82vh, 760px).
  - Hero background: navy (#12284F to #0B1A36) with a subtle leather/fabric texture (SVG noise or repeating radial-gradients at low opacity) and a soft teal radial light in the center, lighter in the middle and darker at the edges, like the brown textured background in the reference. No heavy background image.
  - Client name: two huge Arabic words (font-size: clamp(4rem, 13vw, 12rem)) in a bold decorative Arabic display font from Google Fonts (try Reem Kufi or Lalezar, or whichever comes closest to the reference), stretched with tatweel «ـــ». «عادل» upper-right and «احمد» lower-left, in a calm very light teal (about #CDEBEE), exactly like «محمد» and «بيكا» in the reference.
  - The client photo assets/hero-client.png centered and anchored to the bottom of the hero, layered above the second word for depth like the reference. object-fit: contain, fetchpriority="high", alt="عادل احمد".
  - The tagline «أقوى مدير مبيعات في مصر» clearly visible but much smaller than the name: a glass badge or an elegant line next to the first word.
  - A light pill button centered near the bottom, slightly over the photo, «ابدأ التسوق» with a navy circle holding a ← arrow, linking to #shopSection (like «ابدأ مشروعك» in the reference).
  - A dock centered at the top, attached to the hero's top edge (like the app-icon bar in the reference): a dark pill with rounded, colorful square icons: WhatsApp, categories (#categoriesSection), shop (#shopSection), favorites (openFavModal()), track order (track.html), cart (openCart() with the count badge), and the logo last (assets/logo-transparent.png). On mobile, scroll horizontally or show 5 icons only.
  - Keep the regular navbar for navigation (transparent over the hero is fine) and keep the cart and favorites badges working; if you duplicate a badge in the dock, update it from the same place in app.js.
  - Directly under the hero: a row of 4 folder-style cards like the ones under the reference hero (a tab cut at the top via clip-path or a pseudo-element, rounded corners, light frosted-glass background, lifting slightly on hover):
    1. «المنتجات»: «افتح الفولدر وشوف كل الأجهزة.» → #shopSection
    2. «أجهزة أصلية»: «ضمان على كل جهاز.» (or a real number from site-config.js if the client gives one; don't invent customer counts)
    3. «الأقسام»: «أجهزة تخسيس وعلاج طبيعي وتجميل.» → #categoriesSection
    4. A dark navy card «عندك سؤال؟»: «كلمنا واتساب ونساعدك تختار.» → WhatsApp
    Mobile: 2 columns; below 400px: 1 column.
  - All hero texts and the image path come from js/site-config.js, and the same values are written in the HTML.
  - Correct RTL, a single h1 containing the name, no horizontal scroll on mobile (under 720px: the two words stacked above the photo, the photo below them, the button underneath).
  - Light entrance animation (the words sliding in from the sides, the photo fading in), and no motion under prefers-reduced-motion.

## 4) About 50% redesign
Changes:
- Navbar: a glassy pill (backdrop-filter) with rounded corners that fits over the dark hero. The store name is long, so let it wrap to two lines or scale down cleanly without pushing the icons.
- Large section headings use the new display font; Cairo stays for body text.
- New .section-head style consistent with the hero.
- Product, category and collection cards: larger border-radius, softer shadows, new hover; folder shape for category and collection cards.
- Buttons (.btn-primary, .btn-ghost): pill style like the hero button.
- Trust band, ticker, announcement bar and footer: new colors and style (footer in dark navy like the hero frame).
- Overall background: light, from the new palette.

Stays the same: section order, modals, the checkout form and its steps, the tracking page and its logic, the admin panel (it only gets the new name, colors and logo). track.html, admin-login.html and customer-confirm.html get the new name, colors and logo.

Put the new CSS in a new file css/brand-sbt.css loaded after all other CSS files on the storefront pages; only the tokens are edited in place in `:root` (including css/admin.css and css/rody-luxe.css for the admin and tracking pages).

## 5) Verify before saying you're done
- Run a local server (python3 -m http.server) and open index.html, track.html and admin-login.html with the devtools Network tab: zero requests to supabase.co, firebase or gstatic, and no console errors.
- Storefront with Supabase empty: the loading screen disappears quickly, demo products and categories render, search, filters and sorting work, add to cart, change quantity, favorites, product modal, checkout through to the WhatsApp order message, and the invoice download.
- track.html and admin-login.html load with the new brand and show a clear "not connected yet" message instead of errors.
- Check the hero at 375px, 768px and 1440px next to design-reference/hero-reference.jpg (screenshots if Playwright is available).
- Run the old-name and old-service greps.

## Final report
- Files changed and added, with a short summary for each.
- The final hex value of every color token.
- Everything still marked with a placeholder ([STORE_EMAIL], [NEW_DOMAIN], [NEW_FIREBASE_PROJECT], the empty Supabase and Turnstile keys) and where it lives.
- Anything in supabase/schema.sql or the edge function that you had to guess, so it can be checked before connecting the new project.
