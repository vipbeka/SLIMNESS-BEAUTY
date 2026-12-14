-- =====================================================================
-- تقنيات الرشاقة والجمال — abandoned checkouts + maintenance requests
-- Run in the SQL editor AFTER schema.sql and security-hardening.sql.
-- Safe to re-run.
--
--  1. checkout_drafts — what a customer typed in checkout (phone / email /
--     name / governorate + cart) before finishing the order.
--       * Written ONLY through sbt_save_checkout_draft() (anon, rate-limited).
--       * Read / managed by admins only.
--       * Becomes 'converted' automatically when an order with the same
--         phone or email arrives (trigger on public.orders).
--       * Rows untouched for 90 days are deleted.
--  2. maintenance_requests — the form on /warranty.
--       * Public may INSERT the user-facing columns only (rate-limited);
--         admins read and manage.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Checkout drafts (السلات المتروكة)
-- ---------------------------------------------------------------------
create table if not exists public.checkout_drafts (
  id           uuid primary key,                       -- random id made by the browser
  phone        text check (phone is null or phone ~ '^01[0-9]{9}$'),
  email        text check (email is null or (char_length(email) <= 160 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  name         text check (name is null or char_length(name) <= 120),
  governorate  text check (governorate is null or char_length(governorate) <= 60),
  cart         jsonb not null default '[]'::jsonb
               check (jsonb_typeof(cart) = 'array' and octet_length(cart::text) <= 20000),
  subtotal     numeric(14,2) not null default 0 check (subtotal >= 0),
  status       text not null default 'open'
               check (status in ('open', 'contacted', 'converted', 'dismissed')),
  order_number text check (order_number is null or char_length(order_number) <= 60),
  admin_note   text check (admin_note is null or char_length(admin_note) <= 1000),
  contacted_at timestamptz,
  created_at   timestamptz not null default now(),   -- first time the customer typed a phone / email
  updated_at   timestamptz not null default now(),   -- last time the customer changed something
  constraint checkout_drafts_contact check (phone is not null or email is not null)
);
create index if not exists checkout_drafts_updated_idx on public.checkout_drafts (updated_at desc);
create index if not exists checkout_drafts_phone_idx   on public.checkout_drafts (phone) where phone is not null;
create index if not exists checkout_drafts_email_idx   on public.checkout_drafts (email) where email is not null;
create index if not exists orders_phone_idx            on public.orders ((data->>'phone'));

alter table public.checkout_drafts enable row level security;
revoke all on public.checkout_drafts from anon, authenticated;
grant select, update, delete on public.checkout_drafts to authenticated;
drop policy if exists checkout_drafts_admin on public.checkout_drafts;
create policy checkout_drafts_admin on public.checkout_drafts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Save / update the draft of one checkout. Never returns stored data.
-- p_data: { phone, email, name, governorate, cart: [{ product_id, name, color, qty, price }] }
create or replace function public.sbt_save_checkout_draft(p_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_phone text; v_email text; v_name text; v_gov text;
  v_cart jsonb; v_sub numeric;
  d public.checkout_drafts;
  v_exists boolean;
  v_since timestamptz;
  v_order text;
begin
  if p_id is null or p_data is null or jsonb_typeof(p_data) <> 'object'
     or octet_length(p_data::text) > 24000 then
    return jsonb_build_object('ok', false);
  end if;

  -- contact: a valid Egyptian mobile and/or a valid email, otherwise nothing is stored
  v_phone := nullif(regexp_replace(coalesce(p_data->>'phone', ''), '[^0-9]', '', 'g'), '');
  if v_phone is not null and v_phone !~ '^01[0-9]{9}$' then v_phone := null; end if;
  v_email := nullif(lower(btrim(coalesce(p_data->>'email', ''))), '');
  if v_email is not null and (char_length(v_email) > 160
     or v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    v_email := null;
  end if;
  if v_phone is null and v_email is null then
    return jsonb_build_object('ok', false);
  end if;
  v_name := nullif(left(btrim(coalesce(p_data->>'name', '')), 120), '');
  v_gov  := nullif(left(btrim(coalesce(p_data->>'governorate', '')), 60), '');

  -- cart: max 30 lines, only known keys, bounded values (informational for the admin)
  select coalesce(jsonb_agg(jsonb_build_object(
           'product_id', left(coalesce(x->>'product_id', ''), 80),
           'name',       left(coalesce(x->>'name', ''), 160),
           'color',      left(coalesce(x->>'color', ''), 60),
           'qty',        case when coalesce(x->>'qty', '') ~ '^[0-9]{1,3}$'
                              then greatest((x->>'qty')::int, 1) else 1 end,
           'price',      case when coalesce(x->>'price', '') ~ '^[0-9]{1,9}(\.[0-9]{1,2})?$'
                              then (x->>'price')::numeric else 0 end
         )), '[]'::jsonb)
    into v_cart
    from (select x
            from jsonb_array_elements(case when jsonb_typeof(p_data->'cart') = 'array'
                                           then p_data->'cart' else '[]'::jsonb end) x
           where jsonb_typeof(x) = 'object'
           limit 30) t;
  select coalesce(sum((e->>'qty')::numeric * (e->>'price')::numeric), 0)
    into v_sub from jsonb_array_elements(v_cart) e;

  select * into d from public.checkout_drafts where id = p_id;
  v_exists := found;

  if v_exists then
    if d.status = 'converted' then
      return jsonb_build_object('ok', true);
    end if;
    -- max 60 updates per draft per hour
    if not public.sbt_rate_hit('draft_upd', p_id::text, 60, 3600) then
      return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
    end if;
    update public.checkout_drafts set
      phone       = coalesce(v_phone, phone),
      email       = coalesce(v_email, email),
      name        = coalesce(v_name, name),
      governorate = coalesce(v_gov, governorate),
      cart        = case when jsonb_array_length(v_cart) > 0 then v_cart else cart end,
      subtotal    = case when jsonb_array_length(v_cart) > 0 then v_sub else subtotal end,
      updated_at  = now()
     where id = p_id;
    v_since := d.created_at - interval '1 minute';
  else
    -- new draft: max 20 per IP per hour and 300 per hour in total
    if not public.sbt_rate_hit('draft_ip', public.sbt_client_ip(), 20, 3600) then
      return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
    end if;
    if (select count(*) from public.checkout_drafts where created_at > now() - interval '1 hour') >= 300 then
      return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
    end if;
    insert into public.checkout_drafts (id, phone, email, name, governorate, cart, subtotal)
    values (p_id, v_phone, v_email, v_name, v_gov, v_cart, v_sub)
    on conflict (id) do nothing;
    v_since := now() - interval '10 minutes';
  end if;

  -- the order may already exist (this save arrived after the order was placed)
  select o.id into v_order
    from public.orders o
   where o.created_at >= v_since
     and ((v_phone is not null and o.data->>'phone' = v_phone)
       or (v_email is not null and lower(o.data->>'email') = v_email))
   order by o.created_at desc
   limit 1;
  if v_order is not null then
    update public.checkout_drafts
       set status = 'converted', order_number = v_order
     where id = p_id;
  end if;

  -- housekeeping: drafts untouched for 90 days are removed
  if random() < 0.02 then
    delete from public.checkout_drafts where updated_at < now() - interval '90 days';
  end if;

  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.sbt_save_checkout_draft(uuid, jsonb) from public;
grant execute on function public.sbt_save_checkout_draft(uuid, jsonb) to anon, authenticated;

-- A new order closes the open drafts of the same customer (phone or email).
-- Never blocks the order: any error here only raises a warning.
create or replace function public.sbt_orders_close_drafts() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_phone text := nullif(new.data->>'phone', '');
  v_email text := nullif(lower(btrim(coalesce(new.data->>'email', ''))), '');
begin
  begin
    update public.checkout_drafts
       set status = 'converted', order_number = new.id
     where status <> 'converted'
       and created_at > now() - interval '30 days'
       and ((v_phone is not null and phone = v_phone)
         or (v_email is not null and email = v_email));
  exception when others then
    raise warning 'sbt_orders_close_drafts: %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.sbt_orders_close_drafts() from public, anon, authenticated;
drop trigger if exists orders_close_drafts on public.orders;
create trigger orders_close_drafts after insert on public.orders
  for each row execute function public.sbt_orders_close_drafts();

-- ---------------------------------------------------------------------
-- 2) Maintenance requests (طلبات الصيانة) — form on /warranty
-- ---------------------------------------------------------------------
create table if not exists public.maintenance_requests (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 2 and 120),
  phone        text not null check (phone ~ '^01[0-9]{9}$'),
  order_number text check (order_number is null or char_length(order_number) <= 40),
  device       text check (device is null or char_length(device) <= 200),
  problem      text not null check (char_length(btrim(problem)) between 5 and 2000),
  status       text not null default 'new'
               check (status in ('new', 'in_progress', 'resolved', 'rejected')),
  admin_note   text check (admin_note is null or char_length(admin_note) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists maintenance_requests_created_idx on public.maintenance_requests (created_at desc);
create index if not exists maintenance_requests_status_idx  on public.maintenance_requests (status);

alter table public.maintenance_requests enable row level security;
revoke all on public.maintenance_requests from anon, authenticated;
-- visitors may only insert the user-facing columns
grant insert (name, phone, order_number, device, problem) on public.maintenance_requests to anon, authenticated;
grant select, update, delete on public.maintenance_requests to authenticated;

drop policy if exists maintenance_public_insert on public.maintenance_requests;
drop policy if exists maintenance_admin_read    on public.maintenance_requests;
drop policy if exists maintenance_admin_update  on public.maintenance_requests;
drop policy if exists maintenance_admin_delete  on public.maintenance_requests;
create policy maintenance_public_insert on public.maintenance_requests for insert to anon, authenticated
  with check (status = 'new');
create policy maintenance_admin_read   on public.maintenance_requests for select to authenticated using (public.is_admin());
create policy maintenance_admin_update on public.maintenance_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy maintenance_admin_delete on public.maintenance_requests for delete to authenticated using (public.is_admin());

-- new rows: clean values, forced status, max 3 per phone per hour and 10 per IP per hour
create or replace function public.sbt_maintenance_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.name         := btrim(new.name);
  new.problem      := btrim(new.problem);
  new.order_number := nullif(upper(btrim(coalesce(new.order_number, ''))), '');
  new.device       := nullif(btrim(coalesce(new.device, '')), '');
  new.status       := 'new';
  new.admin_note   := null;
  new.created_at   := now();
  new.updated_at   := now();
  if (select count(*) from public.maintenance_requests
       where phone = new.phone and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  if not public.sbt_rate_hit('maint_ip', public.sbt_client_ip(), 10, 3600) then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.sbt_maintenance_before_insert() from public, anon, authenticated;
drop trigger if exists maintenance_before_insert on public.maintenance_requests;
create trigger maintenance_before_insert before insert on public.maintenance_requests
  for each row execute function public.sbt_maintenance_before_insert();

drop trigger if exists maintenance_touch on public.maintenance_requests;
create trigger maintenance_touch before update on public.maintenance_requests
  for each row execute function public.sbt_touch_updated_at();
