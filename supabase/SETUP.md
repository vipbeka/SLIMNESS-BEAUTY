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
The SQL is not kept in this repository. It lives in the Supabase project as migrations: **Database → Migrations** in the dashboard shows each one with its SQL. To set up a new project, run the same migrations in its SQL Editor, in this order:
1. `sbt_schema`: the tables, RLS policies, public RPCs, realtime and the `products` storage bucket.
2. `sbt_security_hardening`: rate limits and the `sbt_*` helper functions.
3. `sbt_private_settings`: admin-only private settings (`settings_private`).
4. `sbt_abandoned_carts_and_maintenance`: `checkout_drafts` and `maintenance_requests` (below).
5. `sbt_security_review_coupon_guard_client_ip`:
   - A limit on wrong coupon codes: 20 an hour per visitor and 300 an hour in total.
   - Rate limits take the visitor's IP from Cloudflare's `cf-connecting-ip` header, which visitors can't fake.
6. `sbt_owner_admin`: makes the owner's account the first admin when it is created and its email is confirmed.
7. `sbt_review_rpc_and_order_guards`: reviews from the tracking page (`sbt_submit_review`), and an order that fails leaves stock and coupons untouched.
8. `sbt_consultations_followup_uploads_cap_signup_guard`: status and note for consultation requests, limits on customer uploads, and closed sign-ups (section 3).
9. `sbt_signup_allow_list_any_case`: approved emails match in any letter case.

What they set up:
- RLS is on for every table.
  - The public can read the catalog, the public settings rows and published testimonials.
  - The public can submit a consultation or a maintenance request, and nothing else.
  - Everything else is admin-only (`public.is_admin()`).
- Public RPCs, each protected by the order password, a token or attempt limits: `rody_track_order`, `rody_validate_coupon`, `rody_submit_return`, `rody_confirm_order`, `rody_attach_payment_screenshot`, `sbt_submit_review`, `sbt_save_checkout_draft`.
- `rody_create_order` and `rody_redeem_coupon` can be called only by the service role, so only by the edge function.
- The `products` storage bucket is public, images only, 5 MB max. Customers can upload only to `payment-screenshots/` and `returns/`, and can't list files.
  - All customer uploads together stop at 60 an hour, 200 a day and 400 MB in total. Admin uploads have no such limit.
- `checkout_drafts`: the phone/email a customer typed in checkout before finishing the order. Admin page: «السلات المتروكة».
  - Written only through `sbt_save_checkout_draft`, which is rate-limited and computes the subtotal on the server.
  - Only admins can read it.
  - Marked as converted automatically when an order arrives with the same phone or email (for drafts from the last 30 days).
  - Deleted after 90 days without changes.
- `consultations`: the free consultation form on the home page. Admin page: «طلبات الاستشارة».
  - The public can only insert a new request. Only admins can read it, change its status or add a note.
- `maintenance_requests`: the form on `/warranty`. Admin page: «طلبات الصيانة».
  - The public can only insert a new request: name, phone, order number, device and problem.
  - Limited to 3 an hour per phone and 10 an hour per IP.
  - Only admins can read and update requests.

## 3. Admin user
1. Go to **Authentication → Users → Add user**. Enter the admin email and a strong password, and tick "auto confirm".
2. In the SQL editor, run:
   ```sql
   insert into public.admin_users (user_id, email)
   select id, email from auth.users where email = 'ADMIN_EMAIL_HERE'
   on conflict do nothing;
   ```
3. To change the password later, use the admin panel's "account" page (it calls `auth.updateUser`) or the dashboard.

**Adding another admin.** Once an admin exists, a trigger on `auth.users` refuses every new account (`SIGNUPS_DISABLED`), including "Add user" in the dashboard. Approve the email first, then repeat steps 1 and 2 with it:
```sql
insert into public.settings_private (id, data)
values ('auth', '{"allowed_signup_emails": ["NEW_ADMIN_EMAIL"]}')
on conflict (id) do update set data = excluded.data;
```

## 4. Edge function `submit-order`
```bash
supabase login
supabase link --project-ref <ref>
supabase functions deploy submit-order
```
- The storefront calls the function with the anon key, which is a JWT, so Supabase's own JWT check stays on. The function then does its own validation and uses the service role internally.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically.
- Optional secrets:
  ```bash
  supabase secrets set TURNSTILE_SECRET=<cloudflare secret>      # turns on Turnstile checking
  supabase secrets set ALLOWED_ORIGIN=https://[NEW_DOMAIN]        # CORS (default *)
  ```
- After each saved order it sends, in the background:
  - a confirmation email to the customer, if Brevo is connected in the admin page «إيميلات بريفو»;
  - an alert to the owner by WhatsApp ([CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/)) and / or email, as set in «إشعارات الطلبات». The phone, key and email are kept in `settings_private`, row `notify`.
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
- `firebase.json` sends a `Content-Security-Policy` header: the browser blocks every outside host that isn't listed there. Add the host before you switch to another Supabase project or add analytics, a pixel, a chat widget or an embedded video.

---
## Current state (Dec 22, 2026)
- Project ref `fboxeosrqioihxnftpcr` (eu-central-1), Free plan. All 9 migrations in section 2 are applied.
- Data: the catalog is empty and settings `main` exists. There is one admin account.
- Edge functions deployed: `submit-order`, `trigger-seo-build` (verify_jwt on).
- `js/site-config.js` points at the project with the public anon key; `.firebaserc` default = `venrix`.
- Still to do by the owner:
  1. Auth → URL Configuration: the domain as Site URL, and `https://<domain>/admin-login` in Redirect URLs (the "forgot password" link).
  2. Auth → SMTP: connect Brevo, so that link can be sent to the admin.
  3. Auth → Sign In / Providers: turn OFF "Allow new users to sign up". It is a second lock next to the trigger in section 3; "Add user" keeps working.
  4. Admin panel: connect Brevo in «إيميلات بريفو», then turn on «إشعارات الطلبات».
  5. Edge function secrets: `ALLOWED_ORIGIN` (the domain), `GITHUB_TOKEN_SEO`, `GITHUB_REPO`, optional `TURNSTILE_SECRET`.
  6. GitHub repo secrets for the workflow: `FIREBASE_SERVICE_ACCOUNT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (see SEO_SETUP.md).
- "Leaked password protection" (Auth settings) needs the Pro plan.
