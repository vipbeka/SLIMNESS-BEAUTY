-- =====================================================================
-- SLIMNESS & BEAUTY TECHNOLOGIES — Supabase schema
-- Run once in the SQL editor of the NEW project (see supabase/SETUP.md).
-- Every table keeps the shape the front-end already uses: { id text, data jsonb }.
--
-- Security model (RLS):
--   * Public (anon): read products / categories / settings and PUBLISHED testimonials.
--                    May submit a PENDING testimonial.
--   * Orders, returns, tracking, coupons: only through SECURITY DEFINER
--     functions below or the submit-order edge function (service role).
--   * Admins: signed-in Supabase Auth users listed in public.admin_users.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  order_index integer not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.testimonials (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id         text primary key,          -- single row: 'main'
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id         text primary key,          -- = order_number (e.g. SBT-XXXXXX)
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.coupons (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.returns (
  id         text primary key,          -- RET-<ORDERNUMBER>
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Legacy tables the admin code still references. Admin-only.
create table if not exists public.credentials (
  id   text primary key,                -- 'main'
  data jsonb not null default '{}'::jsonb
);
create table if not exists public.password_resets (
  id         text primary key,          -- sha256(token)
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Who is an admin (Supabase Auth users)
create table if not exists public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  created_at timestamptz not null default now()
);

-- SEO slugs (/p/<slug>/, /c/<slug>/). Unique when set; NULL means "use the id".
-- Arabic slugs are allowed. The admin writes it both here and in data->>'slug';
-- the trigger below keeps the column in step if only data->>'slug' is written.
alter table public.products   add column if not exists slug text;
alter table public.categories add column if not exists slug text;
create unique index if not exists products_slug_key   on public.products (slug);
create unique index if not exists categories_slug_key on public.categories (slug);

create or replace function public.sbt_sync_slug() returns trigger
language plpgsql as $$
begin
  new.slug := nullif(btrim(coalesce(new.data->>'slug', new.slug, '')), '');
  return new;
end $$;
drop trigger if exists products_sync_slug on public.products;
create trigger products_sync_slug before insert or update on public.products
  for each row execute function public.sbt_sync_slug();
drop trigger if exists categories_sync_slug on public.categories;
create trigger categories_sync_slug before insert or update on public.categories
  for each row execute function public.sbt_sync_slug();

-- Indexes used by the front-end queries
create index if not exists orders_created_at_idx      on public.orders (created_at desc);
create index if not exists orders_order_number_idx    on public.orders ((data->>'order_number'));
create index if not exists categories_order_index_idx on public.categories (order_index);
create unique index if not exists coupons_code_idx    on public.coupons (upper(data->>'code'));

-- updated_at helpers
create or replace function public.sbt_touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products for each row execute function public.sbt_touch_updated_at();
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings for each row execute function public.sbt_touch_updated_at();

-- ---------------------------------------------------------------------
-- is_admin()
-- ---------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users a where a.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.products        enable row level security;
alter table public.categories      enable row level security;
alter table public.testimonials    enable row level security;
alter table public.settings        enable row level security;
alter table public.orders          enable row level security;
alter table public.coupons         enable row level security;
alter table public.returns         enable row level security;
alter table public.credentials     enable row level security;
alter table public.password_resets enable row level security;
alter table public.admin_users     enable row level security;

-- Drop old versions (safe to re-run)
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public'
             and tablename in ('products','categories','testimonials','settings','orders','coupons',
                               'returns','credentials','password_resets','admin_users')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- Catalog + settings: public read, admin write
create policy products_public_read     on public.products     for select to anon, authenticated using (true);
create policy products_admin_write     on public.products     for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy categories_public_read   on public.categories   for select to anon, authenticated using (true);
create policy categories_admin_write   on public.categories   for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy settings_public_read     on public.settings     for select to anon, authenticated using (true);
create policy settings_admin_write     on public.settings     for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Testimonials: public sees published ones; anyone can submit a pending one; admins do everything
create policy testimonials_public_read on public.testimonials for select to anon, authenticated
  using (
    public.is_admin()
    or (coalesce(data->>'published', 'true') <> 'false' and coalesce(data->>'pending', 'false') <> 'true')
  );
create policy testimonials_public_submit on public.testimonials for insert to anon, authenticated
  with check (
    coalesce(data->>'pending', '') = 'true'
    and coalesce(data->>'published', '') = 'false'
    and length(coalesce(data->>'text', '')) between 5 and 1500
    and length(coalesce(data->>'name', '')) <= 80
    and coalesce((data->>'rating')::numeric, 5) between 1 and 5
  );
create policy testimonials_admin_write on public.testimonials for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Private tables: admins only (public access goes through the functions below)
create policy orders_admin          on public.orders          for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy coupons_admin         on public.coupons         for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy returns_admin         on public.returns         for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy credentials_admin     on public.credentials     for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy password_resets_admin on public.password_resets for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_users_self_read on public.admin_users     for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Public RPCs (SECURITY DEFINER, minimal surface)
-- ---------------------------------------------------------------------

-- Track an order with its number + password (track.html)
create or replace function public.rody_track_order(p_number text, p_password text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.orders;
begin
  if coalesce(p_number, '') = '' or coalesce(p_password, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  select * into r from public.orders
   where id = upper(trim(p_number)) or data->>'order_number' = upper(trim(p_number))
   limit 1;
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if coalesce(r.data->>'order_password', '') <> p_password then
    return jsonb_build_object('ok', false, 'error', 'WRONG_PASSWORD');
  end if;
  return jsonb_build_object('ok', true,
    'order', (r.data - 'customer_confirm_token') || jsonb_build_object('_docId', r.id, 'id', r.id));
end $$;

-- Validate a coupon before checkout (does NOT consume it)
create or replace function public.rody_validate_coupon(p_code text, p_subtotal numeric default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb;
begin
  select data into c from public.coupons where upper(data->>'code') = upper(trim(coalesce(p_code, ''))) limit 1;
  if c is null then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'كوبون غير موجود'); end if;
  if coalesce(c->>'active', 'true') = 'false' then return jsonb_build_object('ok', false, 'message', 'الكوبون معطّل'); end if;
  if nullif(c->>'expires_at', '') is not null and (c->>'expires_at')::timestamptz < now() then
    return jsonb_build_object('ok', false, 'message', 'الكوبون منتهي الصلاحية');
  end if;
  if coalesce((c->>'used_count')::int, 0) >= coalesce(nullif(c->>'max_uses', '')::int, 1) then
    return jsonb_build_object('ok', false, 'message', 'انتهى عدد استخدامات الكوبون');
  end if;
  if coalesce(nullif(c->>'min_total', '')::numeric, 0) > 0 and coalesce(p_subtotal, 0) < (c->>'min_total')::numeric then
    return jsonb_build_object('ok', false, 'message', 'الكوبون يتفعّل عند طلب فوق ' || (c->>'min_total') || ' ج.م');
  end if;
  return jsonb_build_object('ok', true, 'coupon', jsonb_build_object(
    'code', c->>'code', 'type', coalesce(c->>'type', 'percent'),
    'value', coalesce((c->>'value')::numeric, 0), 'min_total', coalesce(nullif(c->>'min_total', '')::numeric, 0)));
end $$;

-- Called by the storefront after an order. The coupon is already consumed
-- atomically inside rody_create_order, so this only acknowledges (no double count,
-- and nobody can burn coupon uses anonymously).
create or replace function public.rody_redeem_coupon(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ok', true, 'already', true);
$$;

-- Return request from track.html (needs order number + password inside the payload)
create or replace function public.rody_submit_return(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.orders; ret_id text; days int; ref timestamptz; s jsonb; payload jsonb;
begin
  select * into r from public.orders
   where data->>'order_number' = upper(trim(coalesce(p_payload->>'order_number', ''))) limit 1;
  if not found or coalesce(r.data->>'order_password', '') <> coalesce(p_payload->>'order_password', '-') then
    return jsonb_build_object('ok', false, 'message', 'بيانات الطلب غير صحيحة');
  end if;
  if r.data->>'shipping_status' in ('cancelled', 'returned') then
    return jsonb_build_object('ok', false, 'message', 'الطلب ده مش متاح للاسترجاع');
  end if;
  select data into s from public.settings where id = 'main';
  days := coalesce(nullif(s #>> '{shop,return_window_days}', '')::int, 7);
  if days = 0 then return jsonb_build_object('ok', false, 'message', 'الاسترجاع غير متاح حالياً'); end if;
  ref := coalesce(nullif(r.data->>'delivered_at', '')::timestamptz, r.created_at);
  if ref < now() - make_interval(days => days) then
    return jsonb_build_object('ok', false, 'message', 'انتهت مهلة الاسترجاع');
  end if;
  ret_id := 'RET-' || regexp_replace(upper(r.data->>'order_number'), '[^A-Z0-9]', '', 'g');
  if exists (select 1 from public.returns where id = ret_id) then
    return jsonb_build_object('ok', false, 'message', 'فيه طلب استرجاع موجود بالفعل لهذا الأوردر');
  end if;
  payload := jsonb_build_object(
    'id', ret_id, 'status', 'pending', 'created_at', now(),
    'order_number', r.data->>'order_number',
    'customer_name', left(coalesce(p_payload->>'customer_name', r.data->>'full_name', ''), 120),
    'customer_phone', r.data->>'phone',
    'customer_email', coalesce(r.data->>'email', ''),
    'reason', left(coalesce(p_payload->>'reason', ''), 2000),
    'items', coalesce(r.data->'items', '[]'::jsonb),
    'total_amount', coalesce(r.data->'total_amount', r.data->'total', '0'::jsonb),
    'product_images', case when jsonb_typeof(p_payload->'product_images') = 'array'
                           then (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
                                   select x from jsonb_array_elements(p_payload->'product_images') x
                                   where jsonb_typeof(x) = 'string' and length(x #>> '{}') < 2048 limit 3) t)
                           else '[]'::jsonb end
  );
  insert into public.returns (id, data) values (ret_id, payload);
  update public.orders set data = data || jsonb_build_object(
    'return_request_id', ret_id, 'return_request_status', 'pending', 'return_request_created_at', now())
   where id = r.id;
  return jsonb_build_object('ok', true, 'return', payload);
end $$;

-- Customer confirms an order from the WhatsApp link (customer-confirm.html)
create or replace function public.rody_confirm_order(p_number text, p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.orders;
begin
  if coalesce(p_token, '') = '' then return jsonb_build_object('ok', false, 'message', 'الرابط غير صالح أو منتهي.'); end if;
  select * into r from public.orders
   where data->>'order_number' = upper(trim(coalesce(p_number, '')))
     and data->>'customer_confirm_token' = p_token
   limit 1;
  if not found then return jsonb_build_object('ok', false, 'message', 'الرابط غير صالح أو منتهي.'); end if;
  if r.data->>'shipping_status' in ('processing', 'shipped', 'delivered') then
    return jsonb_build_object('ok', true, 'already', true, 'full_name', r.data->>'full_name',
      'total_amount', r.data->'total_amount', 'currency', 'ج.م');
  end if;
  update public.orders set data = data || jsonb_build_object(
    'shipping_status', 'processing', 'customer_confirmed_at', now(), 'customer_confirmed_by', 'customer_link')
   where id = r.id;
  return jsonb_build_object('ok', true, 'already', false, 'full_name', r.data->>'full_name',
    'total_amount', r.data->'total_amount', 'currency', 'ج.م');
end $$;

-- Customer attaches a payment screenshot (track.html)
create or replace function public.rody_attach_payment_screenshot(p_number text, p_password text, p_url text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.orders;
begin
  if coalesce(p_url, '') = '' or length(p_url) > 700000 then
    return jsonb_build_object('ok', false, 'message', 'صورة غير صالحة');
  end if;
  select * into r from public.orders where data->>'order_number' = upper(trim(coalesce(p_number, ''))) limit 1;
  if not found or coalesce(r.data->>'order_password', '') <> coalesce(p_password, '-') then
    return jsonb_build_object('ok', false, 'message', 'بيانات الطلب غير صحيحة');
  end if;
  update public.orders set data = data || jsonb_build_object(
    'payment_screenshot', p_url, 'payment_screenshot_at', now(), 'screenshot_status', 'pending_review')
   where id = r.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Order creation — called ONLY by the submit-order edge function (service role).
-- Locks the products, checks + decrements stock, consumes the coupon and
-- inserts the order in one transaction.
-- p_order: the full order (prices already recomputed by the edge function).
-- ---------------------------------------------------------------------
create or replace function public.rody_create_order(p_order jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  it jsonb; p public.products; pdata jsonb; qty int; color text;
  vidx int; vstock numeric; pstock numeric; avail numeric;
  ord_no text := p_order->>'order_number';
  code text := upper(coalesce(p_order->>'promo_code', ''));
  c public.coupons;
begin
  -- lock every product row in a stable order to avoid deadlocks
  perform 1 from public.products
   where id in (select x->>'product_id' from jsonb_array_elements(p_order->'items') x)
   order by id for update;

  for it in select * from jsonb_array_elements(p_order->'items') loop
    select * into p from public.products where id = it->>'product_id';
    if not found then raise exception 'PRODUCT_NOT_FOUND:%', it->>'product_id'; end if;
    pdata := p.data;
    if coalesce(pdata->>'made_to_order', 'false') = 'true' then continue; end if;
    qty := (it->>'quantity')::int;
    color := coalesce(it->>'selected_color', '');
    vidx := null; vstock := null;
    if color <> '' and jsonb_typeof(pdata->'variants') = 'array' then
      select (o - 1)::int, nullif(v->>'stock', '')::numeric into vidx, vstock
        from jsonb_array_elements(pdata->'variants') with ordinality as t(v, o)
       where v->>'name' = color limit 1;
    end if;
    pstock := nullif(pdata->>'stock', '')::numeric;
    if vidx is not null and vstock is not null then
      avail := vstock;
      if avail < qty then
        return jsonb_build_object('ok', false, 'code', 'OUT_OF_STOCK', 'details', jsonb_build_object(
          'product_name', pdata->>'name', 'selected_color', color, 'available', greatest(avail, 0)));
      end if;
      pdata := jsonb_set(pdata, array['variants', vidx::text, 'stock'], to_jsonb(avail - qty));
    elsif pstock is not null then
      avail := pstock;
      if avail < qty then
        return jsonb_build_object('ok', false, 'code', 'OUT_OF_STOCK', 'details', jsonb_build_object(
          'product_name', pdata->>'name', 'selected_color', color, 'available', greatest(avail, 0)));
      end if;
      pdata := jsonb_set(pdata, '{stock}', to_jsonb(avail - qty));
    else
      continue; -- untracked stock = unlimited
    end if;
    update public.products set data = pdata || jsonb_build_object('updated_at', now()) where id = p.id;
  end loop;

  if code <> '' then
    select * into c from public.coupons where upper(data->>'code') = code for update;
    if found then
      update public.coupons set data = data || jsonb_build_object(
        'used_count', coalesce((data->>'used_count')::int, 0) + 1, 'last_used_at', now())
       where id = c.id;
    end if;
  end if;

  insert into public.orders (id, data) values (ord_no, p_order || jsonb_build_object('stock_decremented', true));
  return jsonb_build_object('ok', true, 'order', p_order || jsonb_build_object('stock_decremented', true));
end $$;

-- Grants: public RPCs to anon/authenticated, order creation to service_role only
revoke all on function public.rody_track_order(text, text)                    from public;
revoke all on function public.rody_validate_coupon(text, numeric)             from public;
revoke all on function public.rody_redeem_coupon(text)                        from public;
revoke all on function public.rody_submit_return(jsonb)                       from public;
revoke all on function public.rody_confirm_order(text, text)                  from public;
revoke all on function public.rody_attach_payment_screenshot(text, text, text) from public;
revoke all on function public.rody_create_order(jsonb)                        from public, anon, authenticated;
grant execute on function public.rody_track_order(text, text)                    to anon, authenticated;
grant execute on function public.rody_validate_coupon(text, numeric)             to anon, authenticated;
grant execute on function public.rody_redeem_coupon(text)                        to anon, authenticated;
grant execute on function public.rody_submit_return(jsonb)                       to anon, authenticated;
grant execute on function public.rody_confirm_order(text, text)                  to anon, authenticated;
grant execute on function public.rody_attach_payment_screenshot(text, text, text) to anon, authenticated;
grant execute on function public.rody_create_order(jsonb)                        to service_role;

-- ---------------------------------------------------------------------
-- Realtime (storefront live updates; RLS still applies)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['products','categories','testimonials','settings','orders','returns','coupons'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Storage bucket 'products' (public read). Admins manage everything;
-- customers may only upload images to payment-screenshots/ and returns/.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif','image/svg+xml'])
on conflict (id) do update set public = true;

drop policy if exists sbt_products_admin_all       on storage.objects;
drop policy if exists sbt_products_customer_upload on storage.objects;
create policy sbt_products_admin_all on storage.objects for all to authenticated
  using (bucket_id = 'products' and public.is_admin())
  with check (bucket_id = 'products' and public.is_admin());
create policy sbt_products_customer_upload on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'products'
    and (storage.foldername(name))[1] in ('payment-screenshots', 'returns')
  );

-- ---------------------------------------------------------------------
-- Seed: empty settings row (brand/hero always come from js/site-config.js)
-- ---------------------------------------------------------------------
insert into public.settings (id, data) values ('main', '{}'::jsonb) on conflict (id) do nothing;

-- After creating the admin user in Authentication → Users, run (with the real email):
--   insert into public.admin_users (user_id, email)
--   select id, email from auth.users where email = 'ADMIN_EMAIL_HERE'
--   on conflict do nothing;

-- ---------------------------------------------------------------------
-- Consultations (index.html → «مش متأكد أنهي جهاز الأنسب لعيادتك؟» form)
-- Public may INSERT only (no read/update/delete); admins read and manage.
-- Today the form sends to WhatsApp only; see the TODO in js/consultation.js.
-- ---------------------------------------------------------------------
create table if not exists public.consultations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  phone       text not null check (phone ~ '^01[0-9]{9}$'),
  clinic      text check (clinic is null or char_length(clinic) <= 160),
  device      text check (device is null or char_length(device) <= 200),
  message     text check (message is null or char_length(message) <= 2000),
  created_at  timestamptz not null default now(),
  status      text not null default 'new'
);
create index if not exists consultations_created_at_idx on public.consultations (created_at desc);
create index if not exists consultations_status_idx     on public.consultations (status);

alter table public.consultations enable row level security;

drop policy if exists consultations_public_insert on public.consultations;
drop policy if exists consultations_admin_read    on public.consultations;
drop policy if exists consultations_admin_update  on public.consultations;
drop policy if exists consultations_admin_delete  on public.consultations;

-- anyone may submit; status is forced to 'new' so visitors can't pre-set it
create policy consultations_public_insert on public.consultations for insert to anon, authenticated
  with check (status = 'new');
create policy consultations_admin_read   on public.consultations for select to authenticated using (public.is_admin());
create policy consultations_admin_update on public.consultations for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy consultations_admin_delete on public.consultations for delete to authenticated using (public.is_admin());

grant insert on public.consultations to anon, authenticated;
grant select, update, delete on public.consultations to authenticated;
