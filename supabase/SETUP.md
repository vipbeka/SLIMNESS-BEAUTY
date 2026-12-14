# Connecting SLIMNESS & BEAUTY TECHNOLOGIES to a new Supabase project

Until these steps are done, the store runs **offline**:
- It uses the demo catalog in `js/data.js`.
- Orders go to WhatsApp 201016019537 as a full message.
- Admin saves show an Arabic "not connected yet" message.

## 1. Create the project
1. Create a new project in the Supabase dashboard.
2. Copy two values from **Project Settings → API**:
   - **Project URL** (`https://<ref>.supabase.co`)
   - **anon public key**
   - Do **not** copy or use the `service_role` key anywhere in the front-end.

## 2. Database
1. Open **SQL Editor**.
2. Paste all of `supabase/schema.sql` and run it. It is safe to run again.
3. It creates:
   - Tables `{id text, data jsonb}`: products, categories, testimonials, settings, orders, coupons, returns, credentials, password_resets, and `admin_users`.
   - RLS policies:
     - The public can read the catalog, settings and *published* testimonials.
     - The public can submit a *pending* testimonial.
     - Everything else is admin-only.
   - Public RPCs: `rody_track_order`, `rody_validate_coupon`, `rody_redeem_coupon`, `rody_submit_return`, `rody_confirm_order`, `rody_attach_payment_screenshot`.
   - `rody_create_order`, callable only by the service role, so only by the edge function.
   - A realtime publication.
   - A public storage bucket called `products`. Customers can upload only to `payment-screenshots/` and `returns/`.
4. Paste all of `supabase/security-hardening.sql` and run it (rate limits and the `sbt_*` helper functions).
5. Paste all of `supabase/abandoned-carts-and-maintenance.sql` and run it. It is safe to run again, and needs steps 2 and 4 first. It creates:
   - `checkout_drafts`: the phone/email a customer typed in checkout before finishing the order. Admin pages: «السلات المتروكة».
     - Written only through the public RPC `sbt_save_checkout_draft`, which is rate-limited and computes the subtotal on the server.
     - Only admins can read it.
     - Marked as converted automatically when an order arrives with the same phone or email (for drafts from the last 30 days).
     - Deleted after 90 days without changes.
   - `maintenance_requests`: the form on `/warranty`. Admin page: «طلبات الصيانة».
     - The public can only insert a new request: name, phone, order number, device and problem.
     - Limited to 3 an hour per phone and 10 an hour per IP.
     - Only admins can read and update requests.
   - Until this file is run, those two admin pages show a notice telling the admin to run it. The checkout and the `/warranty` form keep working, and the form falls back to WhatsApp.

## 3. Admin user
1. Go to **Authentication → Users → Add user**. Enter the admin email and a strong password, and tick "auto confirm".
2. In the SQL editor, run:
   ```sql
   insert into public.admin_users (user_id, email)
   select id, email from auth.users where email = 'ADMIN_EMAIL_HERE'
   on conflict do nothing;
   ```
3. To change the password later, use the admin panel's "account" page (it calls `auth.updateUser`) or the dashboard.

## 4. Edge function `submit-order`
```bash
supabase login
supabase link --project-ref <ref>
supabase functions deploy submit-order --no-verify-jwt
```
- `--no-verify-jwt`: the storefront calls the function with the anon key. The function does its own validation and uses the service role internally.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically.
- Optional secrets:
  ```bash
  supabase secrets set TURNSTILE_SECRET=<cloudflare secret>      # turns on Turnstile checking
  supabase secrets set ALLOWED_ORIGIN=https://[NEW_DOMAIN]        # CORS (default *)
  ```
  > Set `TURNSTILE_SECRET` **only** together with `turnstile.siteKey` in `js/site-config.js`. A secret without a site key would make every order fail with `TURNSTILE_REQUIRED`.

## 5. Front-end config: `js/site-config.js`
```js
supabase: { url: 'https://<ref>.supabase.co', anonKey: '<anon public key>', bucket: 'products' },
turnstile: { siteKey: '' },   // optional Cloudflare Turnstile site key
```
That is the only file to edit. After reload, the store reads products and settings from the database, realtime turns on, checkout goes through the edge function, and the admin login uses Supabase Auth.

## 6. Data
- The database starts empty, and the storefront then shows an empty catalog. Add categories and products from the admin panel. You can also use **Backup → Import** with JSON in the same shape as `js/data.js`.
- Brand, hero, logo, WhatsApp and email always come from `js/site-config.js`. Database values never override them.

## 7. Before going live
- Replace `[NEW_DOMAIN]` in `index.html` (canonical, hreflang, og:url, JSON-LD), `sitemap.xml`, `robots.txt` and `ALLOWED_ORIGIN`.
- Replace `[NEW_FIREBASE_PROJECT]` in `.firebaserc`.
- Optionally set `brand.email` in `js/site-config.js` ([STORE_EMAIL]).

---
## Current state (Dec 14, 2026)
- Project ref `fboxeosrqioihxnftpcr` (eu-central-1). Migrations applied: `sbt_schema`, `sbt_security_hardening`, `sbt_private_settings` (all mirrored in `schema.sql` + `security-hardening.sql`).
- Seeded: 4 categories, 8 demo devices, settings `main` (prices are placeholders).
- Edge functions deployed: `submit-order`, `trigger-seo-build` (verify_jwt on).
- `js/site-config.js` points at the project with the public anon key; `.firebaserc` default = `venrix`.
- Still to do by the owner:
  0. SQL Editor: run `supabase/abandoned-carts-and-maintenance.sql` (abandoned carts + maintenance requests). Not applied yet.
  1. Auth → Providers/Sign In: turn OFF "Allow new users to sign up".
  2. Auth → Users → Add user for the admin, then add the row to `public.admin_users`.
  3. Edge function secrets: `ALLOWED_ORIGIN` (the domain), `GITHUB_TOKEN_SEO`, `GITHUB_REPO`, optional `TURNSTILE_SECRET`.
  4. GitHub repo secrets for the workflow: `FIREBASE_SERVICE_ACCOUNT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (see SEO_SETUP.md).
