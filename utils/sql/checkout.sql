begin;

create table public.payment_checkouts (
  payment_id uuid primary key references public.payments(id) on delete restrict,
  stripe_destination_account_id text not null,
  availability_block_id uuid not null references public.availability_blocks(id) on delete restrict,
  return_origin text not null
);

alter table public.payment_checkouts enable row level security;
revoke all on public.payment_checkouts from anon, authenticated;
grant all on public.payment_checkouts to service_role;

create or replace function public.reserve_booking_checkout(
  p_booking_id uuid,
  p_customer_id uuid,
  p_destination_account_id text,
  p_return_origin text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_payment public.payments%rowtype;
  v_checkout public.payment_checkouts%rowtype;
  v_deposit_paid bigint;
  v_total_paid bigint;
  v_due bigint;
  v_type text;
  v_block_id uuid;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_booking.customer_id <> p_customer_id then
    raise exception 'Booking unavailable';
  end if;
  if v_booking.status not in ('deposit_pending', 'confirmed', 'completed')
     or v_booking.currency <> 'usd' or v_booking.platform_fee_cents <> 0 then
    raise exception 'Booking is not payable in sandbox checkout';
  end if;
  if not exists (
    select 1 from public.business_integrations bi
    join public.businesses b on b.id = bi.business_id
    where bi.business_id = v_booking.business_id
      and bi.stripe_account_id = p_destination_account_id and b.archived_at is null
  ) then
    raise exception 'Business payment account unavailable';
  end if;

  select * into v_payment from public.payments
  where booking_id = p_booking_id and status = 'pending'
  order by created_at, id limit 1 for update;
  if found then
    select * into v_checkout from public.payment_checkouts where payment_id = v_payment.id;
    if not found or v_checkout.stripe_destination_account_id <> p_destination_account_id then
      raise exception 'An unresolved payment needs review';
    end if;
    return pg_catalog.to_jsonb(v_payment) || pg_catalog.to_jsonb(v_checkout);
  end if;

  select coalesce(sum(net) filter (where payment_type = 'deposit'), 0), coalesce(sum(net), 0)
  into v_deposit_paid, v_total_paid
  from (
    select p.payment_type, greatest(0, p.amount_cents::bigint - coalesce((
      select sum(r.amount_cents) from public.payment_refunds r
      where r.payment_id = p.id and r.status = 'succeeded'
    ), 0)) as net
    from public.payments p where p.booking_id = p_booking_id
      and p.status in ('succeeded', 'partially_refunded')
  ) paid;

  if v_deposit_paid < v_booking.deposit_cents then
    v_type := 'deposit';
    v_due := least(v_booking.deposit_cents - v_deposit_paid, v_booking.total_cents - v_total_paid);
  else
    v_type := 'balance';
    v_due := v_booking.total_cents - v_total_paid;
  end if;
  if v_due < 50 or v_due > 99999999 then
    raise exception 'Amount is outside supported USD Checkout limits';
  end if;

  select id into v_block_id from public.availability_blocks
  where booking_id = p_booking_id and is_active
    and business_id = v_booking.business_id and resource_key = 'default'
    and start_at = v_booking.event_start and end_at = v_booking.event_end
    and block_type = 'booked' and expires_at is null
  order by id limit 1;
  if v_block_id is null then
    insert into public.availability_blocks (business_id, booking_id, start_at, end_at, block_type)
    values (v_booking.business_id, p_booking_id, v_booking.event_start, v_booking.event_end, 'tentative_hold')
    returning id into v_block_id;
  end if;

  insert into public.payments (booking_id, payer_id, currency, payment_type, amount_cents, platform_fee_cents)
  values (p_booking_id, p_customer_id, 'usd', v_type, v_due::int, 0)
  returning * into v_payment;
  insert into public.payment_checkouts (payment_id, stripe_destination_account_id, availability_block_id, return_origin)
  values (v_payment.id, p_destination_account_id, v_block_id, p_return_origin)
  returning * into v_checkout;
  return pg_catalog.to_jsonb(v_payment) || pg_catalog.to_jsonb(v_checkout);
end;
$$;

create or replace function public.reconcile_booking_checkout(
  p_event_id text,
  p_event_type text,
  p_payment_id uuid,
  p_session_id text,
  p_payment_intent_id text,
  p_charge_id text,
  p_transfer_id text,
  p_amount_cents int,
  p_currency text,
  p_destination_account_id text,
  p_outcome text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking_id uuid;
  v_payment public.payments%rowtype;
  v_checkout public.payment_checkouts%rowtype;
begin
  select booking_id into v_booking_id from public.payments where id = p_payment_id;
  perform 1 from public.bookings where id = v_booking_id for update;
  select * into v_payment from public.payments where id = p_payment_id for update;
  select * into v_checkout from public.payment_checkouts where payment_id = p_payment_id;
  if v_payment.id is null or v_checkout.payment_id is null
     or v_payment.amount_cents is distinct from p_amount_cents
     or v_payment.currency is distinct from p_currency
     or v_checkout.stripe_destination_account_id is distinct from p_destination_account_id
     or (v_payment.stripe_checkout_session_id is not null and v_payment.stripe_checkout_session_id <> p_session_id)
     or (v_payment.stripe_payment_intent_id is not null and v_payment.stripe_payment_intent_id is distinct from p_payment_intent_id)
     or p_session_id is null or p_outcome not in ('succeeded', 'failed', 'pending') or p_outcome is null
     or p_event_id is null or p_event_type is null
     or (p_outcome = 'succeeded' and (p_payment_intent_id is null or p_charge_id is null)) then
    raise exception 'Checkout reconciliation mismatch';
  end if;

  insert into public.stripe_webhook_events (event_id, event_type, payload)
  values (p_event_id, p_event_type, pg_catalog.jsonb_build_object('payment_id', p_payment_id, 'session_id', p_session_id, 'outcome', p_outcome))
  on conflict (event_id) do nothing;
  if not found then return; end if;

  if v_payment.status <> 'pending' then return; end if;
  update public.payments set
    status = case when p_outcome = 'pending' then 'pending' else p_outcome end,
    stripe_checkout_session_id = p_session_id,
    stripe_payment_intent_id = p_payment_intent_id,
    stripe_charge_id = p_charge_id,
    stripe_transfer_id = p_transfer_id,
    failure_reason = case when p_outcome = 'failed' then 'Checkout expired or payment failed.' else null end,
    processed_at = case when p_outcome <> 'pending' then now() else null end
  where id = p_payment_id;

  if p_outcome = 'succeeded' then
    update public.availability_blocks set block_type = 'booked', expires_at = null
    where id = v_checkout.availability_block_id and is_active;
    update public.bookings set status = 'confirmed'
    where id = v_booking_id and status = 'deposit_pending';
  elsif p_outcome = 'failed' then
    update public.availability_blocks set is_active = false
    where id = v_checkout.availability_block_id and block_type = 'tentative_hold';
  end if;
end;
$$;

create or replace function public.protect_checkout_availability()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and exists (
    select 1 from public.payment_checkouts where availability_block_id = old.id
  ) then
    raise exception 'Payment-related calendar blocks are managed by checkout';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger protect_checkout_availability
before update or delete on public.availability_blocks
for each row execute function public.protect_checkout_availability();

revoke all on function public.reserve_booking_checkout(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.reserve_booking_checkout(uuid, uuid, text, text) to service_role;
revoke all on function public.reconcile_booking_checkout(text, text, uuid, text, text, text, text, int, text, text, text) from public, anon, authenticated;
grant execute on function public.reconcile_booking_checkout(text, text, uuid, text, text, text, text, int, text, text, text) to service_role;
revoke all on function public.protect_checkout_availability() from public, anon, authenticated;

commit;