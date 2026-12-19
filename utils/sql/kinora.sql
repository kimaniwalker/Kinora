-- ============================================================================
-- BE (Event Business Platform) — Remodeled Production-Ready MVP Schema
-- ============================================================================
-- Core Principles:
--   1. One user identity (profiles); no user-editable authorization roles.
--   2. Multi-user businesses via business_members; private integrations table.
--   3. events = customer's event plan; bookings = independent transactions.
--   4. Financial fields, booking status, payments, and contracts are locked
--      down behind trusted server-side / SECURITY DEFINER operations.
--   5. Public availability exposed only via RPC; DB-level overlap protection.
-- ============================================================================

-- 0. EXTENSIONS
create extension if not exists btree_gist;

-- 1. UTILITY FUNCTIONS
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. CORE TABLES
-- ============================================================================

-- A. Profiles (identity only — NO authorization role column)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- B. Platform Admins (server-managed only; never populated from user metadata)
create table public.platform_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by text not null default 'system'
);

-- C. Businesses (both Contractors and Venues; soft-delete via archived_at)
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  business_type text not null
    check (business_type in ('contractor', 'venue')),
  name text not null,
  slug text not null unique,
  category text not null, -- e.g. 'photographer', 'caterer', 'banquet_hall'
  description text,
  city text not null default 'Birmingham',
  state text not null default 'AL',
  service_radius_miles int check (service_radius_miles is null or service_radius_miles > 0),
  capacity_max int check (capacity_max is null or capacity_max > 0),
  allow_overlapping_bookings boolean not null default false,
  is_published boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint businesses_slug_format
    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

-- D. Business Members (supports multi-business users and team dashboards)
create table public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'staff')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

-- E. Business Integrations (private Stripe Connect IDs & provider credentials)
create table public.business_integrations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  stripe_account_id text unique,
  stripe_charges_enabled boolean not null default false,
  stripe_payouts_enabled boolean not null default false,
  stripe_onboarding_completed boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- F. Preferred Vendors (Venues <-> Contractors with mutual opt-in)
create table public.preferred_vendors (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.businesses(id) on delete cascade,
  contractor_id uuid not null references public.businesses(id) on delete cascade,
  status text not null default 'invited'
    check (status in ('invited', 'approved', 'declined', 'removed')),
  created_by uuid references public.profiles(id) on delete set null,
  display_label text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue_id, contractor_id),
  check (venue_id <> contractor_id)
);

-- G. Offerings (flexible pricing for contractors & venues)
create table public.offerings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  title text not null,
  description text,
  pricing_type text not null default 'flat'
    check (pricing_type in (
      'flat',
      'hourly',
      'daily',
      'per_person',
      'per_item',
      'custom_quote',
      'starting_at'
    )),
  base_price_cents int not null check (base_price_cents >= 0),
  weekend_price_cents int check (weekend_price_cents is null or weekend_price_cents >= 0),
  deposit_percent int not null default 25 check (deposit_percent between 0 and 100),
  pricing_config jsonb not null default '{}'::jsonb,
  media_urls text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id) -- supports composite FK integrity check on bookings
);

-- G2. Business Media (logos, covers, and sortable gallery items)
create table public.business_media (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  offering_id uuid,
  placement text not null default 'gallery'
    check (placement in ('logo', 'cover', 'gallery')),
  media_kind text not null default 'image'
    check (media_kind in ('image', 'video')),
  storage_path text not null,
  url text not null,
  alt_text text,
  caption text,
  sort_order int not null default 0,
  is_featured boolean not null default false,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_business_media_offering_matches_business
    foreign key (offering_id, business_id)
    references public.offerings(id, business_id)
    on delete set null (offering_id)
);

-- H. Events (customer's overall event plan; wrapper for multiple bookings)
create table public.events (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  event_date date,
  guest_count int check (guest_count is null or guest_count > 0),
  location_city text not null default 'Birmingham',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- I. Bookings (independent transaction per business; server-controlled mutations)
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  customer_id uuid not null references public.profiles(id) on delete restrict,
  business_id uuid not null references public.businesses(id) on delete restrict,
  offering_id uuid,
  lead_source text not null default 'marketplace'
    check (lead_source in ('marketplace', 'direct')),
  status text not null default 'inquiry'
    check (status in (
      'inquiry',
      'quoted',
      'accepted',
      'deposit_pending',
      'confirmed',
      'completed',
      'cancelled',
      'rejected',
      'expired'
    )),
  currency text not null default 'usd',
  event_start timestamptz not null,
  event_end timestamptz not null,
  subtotal_cents int not null default 0 check (subtotal_cents >= 0),
  total_cents int not null default 0 check (total_cents >= 0),
  deposit_cents int not null default 0 check (deposit_cents >= 0),
  platform_fee_cents int not null default 0 check (platform_fee_cents >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (event_end > event_start),
  constraint fk_bookings_offering_matches_business
    foreign key (offering_id, business_id)
    references public.offerings(id, business_id)
    on delete set null (offering_id)
);

-- J. Booking Line Items (immutable quote/pricing snapshot per booking)
create table public.booking_line_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  offering_id uuid references public.offerings(id) on delete set null,
  title text not null,
  description text,
  quantity int not null default 1 check (quantity > 0),
  unit_price_cents int not null check (unit_price_cents >= 0),
  subtotal_cents int generated always as (quantity * unit_price_cents) stored,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- K. Availability Blocks (private raw blocks + DB-level overlap protection)
create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  offering_id uuid references public.offerings(id) on delete set null,
  resource_key text not null default 'default', -- e.g. 'main-ballroom', 'rooftop'
  booking_id uuid references public.bookings(id) on delete set null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  block_type text not null default 'manual_block'
    check (block_type in ('booked', 'manual_block', 'tentative_hold')),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_at > start_at),
  constraint no_overlapping_active_blocks
    exclude using gist (
      business_id with =,
      resource_key with =,
      tstzrange(start_at, end_at, '[)') with &&
    )
    where (is_active = true)
);

-- L. Contracts (versioned, immutable once signed)
create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  version_number int not null default 1 check (version_number > 0),
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'signed', 'superseded', 'voided')),
  document_url text,
  terms_snapshot text,
  supersedes_contract_id uuid references public.contracts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, version_number)
);

-- M. Contract Signatures (immutable audit trail per party)
create table public.contract_signatures (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  signer_user_id uuid not null references public.profiles(id) on delete restrict,
  signer_role text not null check (signer_role in ('customer', 'business')),
  signed_at timestamptz not null default now(),
  terms_hash text not null,
  audit_metadata jsonb not null default '{}'::jsonb,
  unique (contract_id, signer_role)
);

-- N. Payments (production Stripe lifecycle; written only by service_role)
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  payer_id uuid not null references public.profiles(id) on delete restrict,
  currency text not null default 'usd',
  payment_type text not null
    check (payment_type in ('deposit', 'balance', 'additional_charge')),
  status text not null default 'pending'
    check (status in ('pending', 'succeeded', 'failed', 'partially_refunded', 'refunded')),
  amount_cents int not null check (amount_cents >= 0),
  platform_fee_cents int not null default 0 check (platform_fee_cents >= 0),
  stripe_payment_intent_id text unique,
  stripe_checkout_session_id text unique,
  stripe_charge_id text,
  stripe_transfer_id text,
  failure_reason text,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- O. Payment Refunds (supports multiple partial/full refunds per payment)
create table public.payment_refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  stripe_refund_id text unique,
  amount_cents int not null check (amount_cents > 0),
  status text not null default 'pending'
    check (status in ('pending', 'succeeded', 'failed', 'cancelled')),
  reason text,
  created_at timestamptz not null default now()
);

-- P. Stripe Webhook Events (idempotency & audit log; server-only)
create table public.stripe_webhook_events (
  event_id text primary key,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

-- Q. Subscriptions (SaaS plans for Contractors & Venues; server-controlled writes)
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete restrict,
  plan_tier text not null default 'free_beta'
    check (plan_tier in ('free_beta', 'pro', 'venue_pro')),
  status text not null default 'trialing'
    check (status in ('active', 'past_due', 'cancelled', 'trialing')),
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- R. Messages (immutable after creation; read receipts via RPC)
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  body text not null,
  attachments jsonb not null default '[]'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. INDEXES (foreign keys, RLS lookups, marketplace queries)
-- ============================================================================

create index idx_businesses_owner_id on public.businesses(owner_id);
create index idx_businesses_search
  on public.businesses(business_type, city, category)
  where is_published = true and archived_at is null;

create index idx_business_members_business_id on public.business_members(business_id);
create index idx_business_members_user_id on public.business_members(user_id);

create index idx_preferred_vendors_venue_id on public.preferred_vendors(venue_id);
create index idx_preferred_vendors_contractor_id on public.preferred_vendors(contractor_id);

create index idx_offerings_business_id on public.offerings(business_id);
create unique index idx_business_media_one_logo
  on public.business_media(business_id)
  where placement = 'logo';
create unique index idx_business_media_one_cover
  on public.business_media(business_id)
  where placement = 'cover';
create index idx_business_media_gallery_order
  on public.business_media(business_id, placement, sort_order, created_at);
create index idx_business_media_offering_id
  on public.business_media(offering_id)
  where offering_id is not null;
create index idx_events_customer_id on public.events(customer_id);

create index idx_bookings_event_id on public.bookings(event_id);
create index idx_bookings_customer_id on public.bookings(customer_id);
create index idx_bookings_business_id on public.bookings(business_id);
create index idx_bookings_status on public.bookings(status);

create index idx_booking_line_items_booking_id on public.booking_line_items(booking_id);

create index idx_availability_lookup
  on public.availability_blocks(business_id, resource_key, start_at, end_at)
  where is_active = true;

create index idx_contracts_booking_id on public.contracts(booking_id);
create index idx_contract_signatures_contract_id on public.contract_signatures(contract_id);

create index idx_payments_booking_id on public.payments(booking_id);
create index idx_payment_refunds_payment_id on public.payment_refunds(payment_id);

create index idx_messages_booking_id on public.messages(booking_id, created_at);

-- ============================================================================
-- 4. INTEGRITY & LIFECYCLE TRIGGERS
-- ============================================================================

create trigger set_profiles_updated_at before update on public.profiles
  for each row execute function public.handle_updated_at();

create trigger set_businesses_updated_at before update on public.businesses
  for each row execute function public.handle_updated_at();

create trigger set_business_integrations_updated_at before update on public.business_integrations
  for each row execute function public.handle_updated_at();

create trigger set_preferred_vendors_updated_at before update on public.preferred_vendors
  for each row execute function public.handle_updated_at();

create trigger set_offerings_updated_at before update on public.offerings
  for each row execute function public.handle_updated_at();

create trigger set_business_media_updated_at before update on public.business_media
  for each row execute function public.handle_updated_at();

create trigger set_events_updated_at before update on public.events
  for each row execute function public.handle_updated_at();

create trigger set_bookings_updated_at before update on public.bookings
  for each row execute function public.handle_updated_at();

create trigger set_contracts_updated_at before update on public.contracts
  for each row execute function public.handle_updated_at();

create trigger set_subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.handle_updated_at();

-- Auto-create profile row safely (NEVER reads role from user metadata)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ensure business owner always has an 'owner' row in business_members
create or replace function public.handle_new_business_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.business_members (business_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (business_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

create trigger on_business_created_add_owner
  after insert on public.businesses
  for each row execute function public.handle_new_business_owner();

-- Enforce venue_id is a 'venue' and contractor_id is a 'contractor'
create or replace function public.validate_preferred_vendor_types()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type text;
  c_type text;
begin
  select business_type into v_type from public.businesses where id = new.venue_id;
  select business_type into c_type from public.businesses where id = new.contractor_id;

  if v_type is distinct from 'venue' then
    raise exception 'venue_id must reference a business with business_type = venue';
  end if;
  if c_type is distinct from 'contractor' then
    raise exception 'contractor_id must reference a business with business_type = contractor';
  end if;
  return new;
end;
$$;

create trigger trg_validate_preferred_vendor_types
  before insert or update on public.preferred_vendors
  for each row execute function public.validate_preferred_vendor_types();

-- Prevent modification or deletion of contracts once signed
create or replace function public.prevent_signed_contract_mutation()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'signed' or exists (
    select 1 from public.contract_signatures where contract_id = old.id
  ) then
    if tg_op = 'DELETE' then
      raise exception 'Signed contracts cannot be deleted.';
    end if;
    -- Allow status transition from signed -> superseded only
    if new.status = 'superseded'
       and new.terms_snapshot is not distinct from old.terms_snapshot
       and new.document_url is not distinct from old.document_url
       and new.version_number = old.version_number then
      return new;
    end if;
    raise exception 'Signed contracts are immutable. Create a new version instead.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger trg_prevent_signed_contract_mutation
  before update or delete on public.contracts
  for each row execute function public.prevent_signed_contract_mutation();

-- ============================================================================
-- 5. HARDENED AUTHORIZATION HELPERS (pinned search_path, schema-qualified)
-- ============================================================================

create or replace function public.is_platform_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid()
  );
$$;

create or replace function public.is_business_member(
  b_id uuid,
  allowed_roles text[] default array['owner', 'manager', 'staff']
)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members
    where business_id = b_id
      and user_id = auth.uid()
      and role = any(allowed_roles)
  );
$$;

create or replace function public.is_booking_participant(bk_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings bk
    where bk.id = bk_id
      and (
        bk.customer_id = auth.uid()
        or public.is_business_member(bk.business_id)
      )
  );
$$;

-- ============================================================================
-- 6. CONTROLLED RPCs (safe public availability + server-validated mutations)
-- ============================================================================

-- Safe public availability lookup (never exposes raw blocks or booking_ids)
create or replace function public.get_business_availability(
  p_business_id uuid,
  p_start_date timestamptz,
  p_end_date timestamptz,
  p_resource_key text default 'default'
)
returns table (
  busy_start timestamptz,
  busy_end timestamptz,
  availability_status text
)
language sql
security definer
stable
set search_path = ''
as $$
  select
    greatest(ab.start_at, p_start_date) as busy_start,
    least(ab.end_at, p_end_date) as busy_end,
    'unavailable'::text as availability_status
  from public.availability_blocks ab
  join public.businesses b on b.id = ab.business_id
  where ab.business_id = p_business_id
    and ab.resource_key = p_resource_key
    and ab.is_active = true
    and (ab.expires_at is null or ab.expires_at > now())
    and b.is_published = true
    and b.archived_at is null
    and ab.start_at < p_end_date
    and ab.end_at > p_start_date
  order by ab.start_at;
$$;

-- Create a booking inquiry (forces status = 'inquiry' and customer_id = auth.uid())
create or replace function public.create_booking_inquiry(
  p_business_id uuid,
  p_event_start timestamptz,
  p_event_end timestamptz,
  p_event_id uuid default null,
  p_offering_id uuid default null,
  p_notes text default null,
  p_lead_source text default 'marketplace'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_event_end <= p_event_start then
    raise exception 'event_end must be after event_start';
  end if;
  if p_event_id is not null and not exists (
    select 1 from public.events e
    where e.id = p_event_id and e.customer_id = auth.uid()
  ) then
    raise exception 'Event not found or not owned by caller';
  end if;
  if p_lead_source not in ('marketplace', 'direct') then
    raise exception 'Invalid lead_source';
  end if;

  insert into public.bookings (
    event_id, customer_id, business_id, offering_id,
    lead_source, status, event_start, event_end, notes
  )
  values (
    p_event_id, auth.uid(), p_business_id, p_offering_id,
    p_lead_source, 'inquiry', p_event_start, p_event_end, p_notes
  )
  returning id into v_booking_id;

  return v_booking_id;
end;
$$;

-- Issue a quote with line-item snapshots (owner/manager only)
create or replace function public.issue_booking_quote(
  p_booking_id uuid,
  p_line_items jsonb, -- [{"title":"...", "description":"...", "quantity":1, "unit_price_cents":25000, "offering_id":null}]
  p_deposit_cents int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_id uuid;
  v_status text;
  v_total int := 0;
  v_item jsonb;
begin
  select business_id, status into v_business_id, v_status
  from public.bookings where id = p_booking_id;

  if v_business_id is null then
    raise exception 'Booking not found';
  end if;
  if not public.is_business_member(v_business_id, array['owner', 'manager']) then
    raise exception 'Not authorized to quote this booking';
  end if;
  if v_status not in ('inquiry', 'quoted') then
    raise exception 'Cannot issue quote in status: %', v_status;
  end if;

  delete from public.booking_line_items where booking_id = p_booking_id;

  for v_item in select * from jsonb_array_elements(p_line_items)
  loop
    insert into public.booking_line_items (
      booking_id, offering_id, title, description, quantity, unit_price_cents
    )
    values (
      p_booking_id,
      nullif(v_item ->> 'offering_id', '')::uuid,
      v_item ->> 'title',
      v_item ->> 'description',
      coalesce((v_item ->> 'quantity')::int, 1),
      (v_item ->> 'unit_price_cents')::int
    );
  end loop;

  select coalesce(sum(subtotal_cents), 0) into v_total
  from public.booking_line_items where booking_id = p_booking_id;

  if p_deposit_cents < 0 or p_deposit_cents > v_total then
    raise exception 'deposit_cents must be between 0 and total_cents';
  end if;

  update public.bookings
  set subtotal_cents = v_total,
      total_cents = v_total,
      deposit_cents = p_deposit_cents,
      status = 'quoted'
  where id = p_booking_id;
end;
$$;

-- Customer accepts a quote
create or replace function public.accept_booking_quote(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_status text;
  v_deposit int;
begin
  select customer_id, status, deposit_cents into v_customer_id, v_status, v_deposit
  from public.bookings where id = p_booking_id;

  if v_customer_id is null then
    raise exception 'Booking not found';
  end if;
  if v_customer_id <> auth.uid() then
    raise exception 'Only the booking customer can accept a quote';
  end if;
  if v_status <> 'quoted' then
    raise exception 'Only quoted bookings can be accepted';
  end if;

  update public.bookings
  set status = case when v_deposit > 0 then 'deposit_pending' else 'confirmed' end
  where id = p_booking_id;
end;
$$;

-- Mark messages from the other party as read (never modifies body/sender)
create or replace function public.mark_messages_read(p_booking_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if not public.is_booking_participant(p_booking_id) then
    raise exception 'Not authorized for this booking';
  end if;

  update public.messages
  set read_at = now()
  where booking_id = p_booking_id
    and sender_id <> auth.uid()
    and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Restrict EXECUTE permissions on privileged RPCs
revoke all on function public.get_business_availability(uuid, timestamptz, timestamptz, text) from public;
grant execute on function public.get_business_availability(uuid, timestamptz, timestamptz, text) to anon, authenticated;

revoke all on function public.create_booking_inquiry(uuid, timestamptz, timestamptz, uuid, uuid, text, text) from public;
grant execute on function public.create_booking_inquiry(uuid, timestamptz, timestamptz, uuid, uuid, text, text) to authenticated;

revoke all on function public.issue_booking_quote(uuid, jsonb, int) from public;
grant execute on function public.issue_booking_quote(uuid, jsonb, int) to authenticated;

revoke all on function public.accept_booking_quote(uuid) from public;
grant execute on function public.accept_booking_quote(uuid) to authenticated;

revoke all on function public.mark_messages_read(uuid) from public;
grant execute on function public.mark_messages_read(uuid) to authenticated;

-- ============================================================================
-- 7. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_integrations enable row level security;
alter table public.preferred_vendors enable row level security;
alter table public.offerings enable row level security;
alter table public.business_media enable row level security;
alter table public.events enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_line_items enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.contracts enable row level security;
alter table public.contract_signatures enable row level security;
alter table public.payments enable row level security;
alter table public.payment_refunds enable row level security;
alter table public.stripe_webhook_events enable row level security;
alter table public.subscriptions enable row level security;
alter table public.messages enable row level security;

-- Profiles (column-restricted updates recommended; no role column exists)
create policy "Users can view their own profile"
  on public.profiles for select using (auth.uid() = id);
create policy "Users can update their own profile"
  on public.profiles for update using (auth.uid() = id)
  with check (auth.uid() = id);

-- Platform Admins (read own status only; no client writes)
create policy "Admins can view own admin record"
  on public.platform_admins for select using (auth.uid() = user_id);

-- Businesses (no hard-delete for clients; use archived_at)
create policy "Public can view published active businesses"
  on public.businesses for select
  using ((is_published = true and archived_at is null) or public.is_business_member(id));
create policy "Authenticated users can create a business they own"
  on public.businesses for insert
  with check (owner_id = auth.uid());
create policy "Owners and managers can update their business"
  on public.businesses for update
  using (public.is_business_member(id, array['owner', 'manager']))
  with check (public.is_business_member(id, array['owner', 'manager']));

-- Business Members
create policy "Members can view their business team"
  on public.business_members for select
  using (user_id = auth.uid() or public.is_business_member(business_id));
create policy "Business owners can manage members"
  on public.business_members for insert
  with check (public.is_business_member(business_id, array['owner']));
create policy "Business owners can update members"
  on public.business_members for update
  using (public.is_business_member(business_id, array['owner']));
create policy "Business owners can remove members"
  on public.business_members for delete
  using (public.is_business_member(business_id, array['owner']));

-- Business Integrations (owner read-only; writes strictly via service_role)
create policy "Business owners can view integration status"
  on public.business_integrations for select
  using (public.is_business_member(business_id, array['owner']));

-- Preferred Vendors (mutual opt-in)
create policy "Public can view approved preferred vendors"
  on public.preferred_vendors for select
  using (
    status = 'approved'
    or public.is_business_member(venue_id)
    or public.is_business_member(contractor_id)
  );
create policy "Venues can invite preferred vendors as invited only"
  on public.preferred_vendors for insert
  with check (
    status = 'invited'
    and public.is_business_member(venue_id, array['owner', 'manager'])
  );
create policy "Contractors can approve or decline invitations"
  on public.preferred_vendors for update
  using (public.is_business_member(contractor_id, array['owner', 'manager']))
  with check (
    status in ('approved', 'declined', 'removed')
    and public.is_business_member(contractor_id, array['owner', 'manager'])
  );

-- Offerings
create policy "Public can view active offerings of published businesses"
  on public.offerings for select
  using (
    (is_active = true and exists (
      select 1 from public.businesses b
      where b.id = business_id and b.is_published = true and b.archived_at is null
    ))
    or public.is_business_member(business_id)
  );
create policy "Owners and managers can manage offerings"
  on public.offerings for all
  using (public.is_business_member(business_id, array['owner', 'manager']))
  with check (public.is_business_member(business_id, array['owner', 'manager']));

-- Business Media
create policy "Public can view published business media"
  on public.business_media for select
  using (
    exists (
      select 1 from public.businesses b
      where b.id = business_id
        and b.is_published = true
        and b.archived_at is null
    )
    or public.is_business_member(business_id)
  );
create policy "Business members can insert media"
  on public.business_media for insert
  with check (
    public.is_business_member(business_id, array['owner', 'manager', 'staff'])
  );
create policy "Owners and managers can update media"
  on public.business_media for update
  using (public.is_business_member(business_id, array['owner', 'manager']))
  with check (public.is_business_member(business_id, array['owner', 'manager']));
create policy "Owners and managers can delete media"
  on public.business_media for delete
  using (public.is_business_member(business_id, array['owner', 'manager']));

-- Events (customer owns; linked business members can read)
create policy "Customers and linked businesses can view events"
  on public.events for select
  using (
    customer_id = auth.uid()
    or exists (
      select 1 from public.bookings bk
      where bk.event_id = events.id
        and public.is_business_member(bk.business_id)
    )
  );
create policy "Customers can create events"
  on public.events for insert
  with check (customer_id = auth.uid());
create policy "Customers can update their events"
  on public.events for update
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid());

-- Bookings (SELECT only for clients; mutations via RPC / service_role)
create policy "Participants can view their bookings"
  on public.bookings for select
  using (customer_id = auth.uid() or public.is_business_member(business_id));

-- Booking Line Items (SELECT only for participants; mutations via RPC)
create policy "Participants can view booking line items"
  on public.booking_line_items for select
  using (public.is_booking_participant(booking_id));

-- Availability Blocks (raw records private to business members)
create policy "Business members can view raw availability blocks"
  on public.availability_blocks for select
  using (public.is_business_member(business_id));
create policy "Owners and managers can manage availability blocks"
  on public.availability_blocks for all
  using (public.is_business_member(business_id, array['owner', 'manager']))
  with check (public.is_business_member(business_id, array['owner', 'manager']));

-- Contracts & Signatures (SELECT only for participants; writes via RPC/Edge Fn)
create policy "Participants can view contracts"
  on public.contracts for select
  using (public.is_booking_participant(booking_id));
create policy "Participants can view contract signatures"
  on public.contract_signatures for select
  using (exists (
    select 1 from public.contracts c
    where c.id = contract_id and public.is_booking_participant(c.booking_id)
  ));

-- Payments, Refunds, Webhooks & Subscriptions (no client writes)
create policy "Participants can view payments"
  on public.payments for select
  using (public.is_booking_participant(booking_id));
create policy "Participants can view payment refunds"
  on public.payment_refunds for select
  using (exists (
    select 1 from public.payments p
    where p.id = payment_id and public.is_booking_participant(p.booking_id)
  ));
create policy "Business owners and managers can view subscriptions"
  on public.subscriptions for select
  using (public.is_business_member(business_id, array['owner', 'manager']));
-- (stripe_webhook_events has RLS enabled and ZERO client policies = server-only)

-- Messages (immutable; read receipts via mark_messages_read RPC)
create policy "Participants can view booking messages"
  on public.messages for select
  using (public.is_booking_participant(booking_id));
create policy "Participants can send booking messages"
  on public.messages for insert
  with check (
    sender_id = auth.uid()
    and public.is_booking_participant(booking_id)
  );

-- ============================================================================
-- 8. STORAGE BUCKETS, POLICIES & REALTIME
-- ============================================================================

insert into storage.buckets (id, name, public)
values
  ('public-media', 'public-media', true),
  ('private-contracts', 'private-contracts', false)
on conflict (id) do nothing;

-- public-media: folder convention -> {business_id}/{filename}
create policy "Public can read public-media"
  on storage.objects for select
  using (bucket_id = 'public-media');
create policy "Business members can upload to their public-media folder"
  on storage.objects for insert
  with check (
    bucket_id = 'public-media'
    and public.is_business_member((storage.foldername(name))[1]::uuid, array['owner', 'manager', 'staff'])
  );
create policy "Business owners and managers can delete their public-media"
  on storage.objects for delete
  using (
    bucket_id = 'public-media'
    and public.is_business_member((storage.foldername(name))[1]::uuid, array['owner', 'manager'])
  );

-- private-contracts: folder convention -> {booking_id}/{filename}
create policy "Booking participants can read private-contracts"
  on storage.objects for select
  using (
    bucket_id = 'private-contracts'
    and public.is_booking_participant((storage.foldername(name))[1]::uuid)
  );
create policy "Business owners and managers can upload contract drafts"
  on storage.objects for insert
  with check (
    bucket_id = 'private-contracts'
    and exists (
      select 1 from public.bookings bk
      where bk.id = (storage.foldername(name))[1]::uuid
        and public.is_business_member(bk.business_id, array['owner', 'manager'])
    )
  );

-- Enable Realtime on messages for live chat
alter publication supabase_realtime add table public.messages;