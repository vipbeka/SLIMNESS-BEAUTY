-- =====================================================================
-- SLIMNESS & BEAUTY TECHNOLOGIES — security hardening (run AFTER schema.sql)
-- Safe to re-run.
--  1. Trigger functions get a fixed search_path.
--  2. Public testimonial submissions closed (the storefront has no review form;
--     testimonials are added from the admin panel only).
--  3. Brute-force protection for order tracking / returns / payment screenshots
--     (per order number and per IP).
--  4. Payment-screenshot and return-image URLs must be images in this project's
--     storage or inline image data (no javascript: or foreign links reach the admin).
--  5. Customer uploads: images only (jpg/png/webp), only in their two folders;
--     SVG/GIF removed from the bucket.
--  6. Rate limits: orders (per phone + per IP via the edge function) and
--     consultation requests (per phone + per IP).
-- =====================================================================

alter function public.sbt_sync_slug()        set search_path = public;
alter function public.sbt_touch_updated_at() set search_path = public;

-- 2) testimonials: admin-only writes
drop policy if exists testimonials_public_submit on public.testimonials;

-- 3) attempts log (no policies => nobody but SECURITY DEFINER code / service role can touch it)
create table if not exists public.security_attempts (
  id         bigint generated always as identity primary key,
  kind       text not null,
  key        text not null,
  created_at timestamptz not null default now()
);
create index if not exists security_attempts_lookup on public.security_attempts (kind, key, created_at desc);
alter table public.security_attempts enable row level security;
revoke all on public.security_attempts from anon, authenticated;

create or replace function public.sbt_client_ip() returns text
language sql stable set search_path = public as $$
  select coalesce(
    nullif(split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1), ''),
    nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip', ''),
    'unknown');
$$;

-- Returns true when the caller is still under the limit; always records the hit when p_record.
create or replace function public.sbt_rate_hit(p_kind text, p_key text, p_max int, p_window_seconds int, p_record boolean default true)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if random() < 0.01 then
    delete from public.security_attempts where created_at < now() - interval '2 days';
  end if;
  select count(*) into n from public.security_attempts
   where kind = p_kind and key = coalesce(p_key, '')
     and created_at > now() - make_interval(secs => p_window_seconds);
  if n >= p_max then return false; end if;
  if p_record then
    insert into public.security_attempts (kind, key) values (p_kind, coalesce(p_key, ''));
  end if;
  return true;
end $$;
revoke all on function public.sbt_rate_hit(text, text, int, int, boolean) from public, anon, authenticated;
grant execute on function public.sbt_rate_hit(text, text, int, int, boolean) to service_role;
revoke all on function public.sbt_client_ip() from public, anon, authenticated;

-- blocked? (does not record)
create or replace function public.sbt_track_blocked(p_number text) returns boolean
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from public.security_attempts
      where kind = 'track_fail_order' and key = upper(trim(coalesce(p_number, '')))
        and created_at > now() - interval '1 hour') >= 8
    or
    (select count(*) from public.security_attempts
      where kind = 'track_fail_ip' and key = public.sbt_client_ip()
        and created_at > now() - interval '1 hour') >= 30;
$$;
create or replace function public.sbt_track_fail(p_number text) returns void
language sql security definer set search_path = public as $$
  insert into public.security_attempts (kind, key) values
    ('track_fail_order', upper(trim(coalesce(p_number, '')))),
    ('track_fail_ip', public.sbt_client_ip());
$$;
revoke all on function public.sbt_track_blocked(text) from public, anon, authenticated;
revoke all on function public.sbt_track_fail(text)    from public, anon, authenticated;

create or replace function public.sbt_is_safe_image_url(p_url text, p_folder text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_url, '') ~ ('^https://[a-z0-9]{20}\.supabase\.co/storage/v1/object/public/products/' || p_folder || '/[A-Za-z0-9._-]{1,200}$')
      or coalesce(p_url, '') ~ '^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$';
$$;

-- Order tracking (now records failures, so it is VOLATILE)
create or replace function public.rody_track_order(p_number text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r public.orders;
begin
  if coalesce(p_number, '') = '' or coalesce(p_password, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if public.sbt_track_blocked(p_number) then
    return jsonb_build_object('ok', false, 'error', 'TOO_MANY_ATTEMPTS',
      'message', 'محاولات كتير غلط. استنى ساعة وجرّب تاني، أو كلمنا على واتساب.');
  end if;
  select * into r from public.orders
   where id = upper(trim(p_number)) or data->>'order_number' = upper(trim(p_number))
   limit 1;
  if not found then
    perform public.sbt_track_fail(p_number);
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if coalesce(r.data->>'order_password', '') <> p_password then
    perform public.sbt_track_fail(p_number);
    return jsonb_build_object('ok', false, 'error', 'WRONG_PASSWORD');
  end if;
  return jsonb_build_object('ok', true,
    'order', (r.data - 'customer_confirm_token') || jsonb_build_object('_docId', r.id, 'id', r.id));
end $$;

-- Return request
create or replace function public.rody_submit_return(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.orders; ret_id text; days int; ref timestamptz; s jsonb; payload jsonb;
  num text := upper(trim(coalesce(p_payload->>'order_number', '')));
begin
  if public.sbt_track_blocked(num) then
    return jsonb_build_object('ok', false, 'message', 'محاولات كتير غلط. استنى ساعة وجرّب تاني.');
  end if;
  select * into r from public.orders where data->>'order_number' = num limit 1;
  if not found or coalesce(r.data->>'order_password', '') <> coalesce(p_payload->>'order_password', '-') then
    perform public.sbt_track_fail(num);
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
                                   where jsonb_typeof(x) = 'string'
                                     and length(x #>> '{}') < 700000
                                     and public.sbt_is_safe_image_url(x #>> '{}', 'returns')
                                   limit 3) t)
                           else '[]'::jsonb end
  );
  insert into public.returns (id, data) values (ret_id, payload);
  update public.orders set data = data || jsonb_build_object(
    'return_request_id', ret_id, 'return_request_status', 'pending', 'return_request_created_at', now())
   where id = r.id;
  return jsonb_build_object('ok', true, 'return', payload);
end $$;

-- Payment screenshot
create or replace function public.rody_attach_payment_screenshot(p_number text, p_password text, p_url text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.orders;
begin
  if coalesce(p_url, '') = '' or length(p_url) > 700000
     or not public.sbt_is_safe_image_url(p_url, 'payment-screenshots') then
    return jsonb_build_object('ok', false, 'message', 'صورة غير صالحة');
  end if;
  if public.sbt_track_blocked(p_number) then
    return jsonb_build_object('ok', false, 'message', 'محاولات كتير غلط. استنى ساعة وجرّب تاني.');
  end if;
  select * into r from public.orders where data->>'order_number' = upper(trim(coalesce(p_number, ''))) limit 1;
  if not found or coalesce(r.data->>'order_password', '') <> coalesce(p_password, '-') then
    perform public.sbt_track_fail(p_number);
    return jsonb_build_object('ok', false, 'message', 'بيانات الطلب غير صحيحة');
  end if;
  if r.data->>'payment_status' = 'paid' then
    return jsonb_build_object('ok', false, 'message', 'الطلب ده مدفوع بالفعل');
  end if;
  update public.orders set data = data || jsonb_build_object(
    'payment_screenshot', p_url, 'payment_screenshot_at', now(), 'screenshot_status', 'pending_review')
   where id = r.id;
  return jsonb_build_object('ok', true);
end $$;

-- Order confirmation link: token must be long (admin makes 64 hex chars)
create or replace function public.rody_confirm_order(p_number text, p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.orders;
begin
  if coalesce(p_token, '') !~ '^[a-f0-9]{32,128}$' then
    return jsonb_build_object('ok', false, 'message', 'الرابط غير صالح أو منتهي.');
  end if;
  select * into r from public.orders
   where data->>'order_number' = upper(trim(coalesce(p_number, '')))
     and data->>'customer_confirm_token' = p_token
   limit 1;
  if not found then return jsonb_build_object('ok', false, 'message', 'الرابط غير صالح أو منتهي.'); end if;
  if r.data->>'shipping_status' in ('processing', 'shipped', 'delivered', 'cancelled', 'returned') then
    return jsonb_build_object('ok', true, 'already', true, 'full_name', r.data->>'full_name',
      'total_amount', r.data->'total_amount', 'currency', 'ج.م');
  end if;
  update public.orders set data = data || jsonb_build_object(
    'shipping_status', 'processing', 'customer_confirmed_at', now(), 'customer_confirmed_by', 'customer_link')
   where id = r.id;
  return jsonb_build_object('ok', true, 'already', false, 'full_name', r.data->>'full_name',
    'total_amount', r.data->'total_amount', 'currency', 'ج.م');
end $$;

revoke all on function public.rody_track_order(text, text)                     from public;
revoke all on function public.rody_submit_return(jsonb)                        from public;
revoke all on function public.rody_attach_payment_screenshot(text, text, text) from public;
revoke all on function public.rody_confirm_order(text, text)                   from public;
grant execute on function public.rody_track_order(text, text)                     to anon, authenticated;
grant execute on function public.rody_submit_return(jsonb)                        to anon, authenticated;
grant execute on function public.rody_attach_payment_screenshot(text, text, text) to anon, authenticated;
grant execute on function public.rody_confirm_order(text, text)                   to anon, authenticated;

-- Orders: max 3 orders per phone in 10 minutes (inside the order transaction)
create or replace function public.sbt_orders_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.orders
       where data->>'phone' = new.data->>'phone'
         and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists orders_rate_limit on public.orders;
create trigger orders_rate_limit before insert on public.orders
  for each row execute function public.sbt_orders_rate_limit();

-- Consultations: max 3 per phone per hour and 10 per IP per hour
create or replace function public.sbt_consultations_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.status := 'new';
  new.created_at := now();
  if (select count(*) from public.consultations
       where phone = new.phone and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  if not public.sbt_rate_hit('consult_ip', public.sbt_client_ip(), 10, 3600) then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists consultations_rate_limit on public.consultations;
create trigger consultations_rate_limit before insert on public.consultations
  for each row execute function public.sbt_consultations_rate_limit();
revoke all on function public.sbt_consultations_rate_limit() from public, anon, authenticated;
revoke all on function public.sbt_orders_rate_limit()        from public, anon, authenticated;
-- anon may only insert the user-facing columns
revoke insert on public.consultations from anon, authenticated;
grant insert (name, phone, clinic, device, message) on public.consultations to anon, authenticated;
grant select, update, delete on public.consultations to authenticated;

-- 5) storage: images only, customers only in their folders
update storage.buckets
   set allowed_mime_types = array['image/jpeg','image/png','image/webp'],
       file_size_limit = 5242880
 where id = 'products';
drop policy if exists sbt_products_customer_upload on storage.objects;
create policy sbt_products_customer_upload on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'products'
    and (storage.foldername(name))[1] in ('payment-screenshots', 'returns')
    and array_length(storage.foldername(name), 1) = 1
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

-- 6) admin_users: nobody can add themselves (no insert/update/delete policy exists);
--    make that explicit at the privilege level too.
revoke insert, update, delete on public.admin_users from anon, authenticated;
revoke all on public.credentials, public.password_resets from anon;

-- =====================================================================
-- Private settings: the Brevo API key never stays in the public settings row
-- (applied as migration "sbt_private_settings")
-- =====================================================================
create table if not exists public.settings_private (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.settings_private enable row level security;
revoke all on public.settings_private from anon;
drop policy if exists settings_private_admin on public.settings_private;
create policy settings_private_admin on public.settings_private
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.sbt_strip_setting_secrets()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare k text;
begin
  k := btrim(coalesce(new.data #>> '{email,brevo_api_key}', ''));
  if k <> '' then
    insert into public.settings_private (id, data, updated_at)
    values ('main', jsonb_build_object('brevo_api_key', k), now())
    on conflict (id) do update
      set data = public.settings_private.data || jsonb_build_object('brevo_api_key', k), updated_at = now();
  end if;
  if new.data ? 'email' then
    new.data := jsonb_set(new.data, '{email,brevo_api_key}', '""'::jsonb, true);
  end if;
  return new;
end $$;
revoke execute on function public.sbt_strip_setting_secrets() from public, anon, authenticated;
drop trigger if exists settings_strip_secrets on public.settings;
create trigger settings_strip_secrets before insert or update on public.settings
  for each row execute function public.sbt_strip_setting_secrets();

-- only the public rows are readable by visitors
drop policy if exists settings_public_read on public.settings;
create policy settings_public_read on public.settings
  for select to anon, authenticated using (id in ('main', 'seo_build') or public.is_admin());

-- coupons are consumed only on the server (rody_create_order inside submit-order)
revoke execute on function public.rody_redeem_coupon(text) from public, anon, authenticated;
