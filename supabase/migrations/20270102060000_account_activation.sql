-- Booking → account activation (owner brief Jan 1 2027).
-- A booking stays a booking whether or not the customer activates. Activation links the reservation to one
-- auth user (reservations.user_id), proven by a single-purpose emailed token. Idempotent.

create table if not exists public.account_activations (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid references public.reservations(id) on delete cascade,
  email text not null,
  token_hash text not null unique,
  lang text not null default 'en',
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  sent_at timestamptz,
  send_result text,
  used_at timestamptz,
  user_id uuid,
  superseded_at timestamptz
);
create index if not exists account_activations_res_idx on public.account_activations (reservation_id, created_at desc);
alter table public.account_activations enable row level security;
-- No policies: only the account-activate function (service role) reads or writes tokens.

create table if not exists public.account_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  reservation_id uuid,
  event text not null,
  service text,
  meta jsonb not null default '{}'::jsonb,
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists account_events_event_idx on public.account_events (event, created_at desc);
create index if not exists account_events_user_idx on public.account_events (user_id, created_at desc);
alter table public.account_events enable row level security;
drop policy if exists account_events_admin_read on public.account_events;
create policy account_events_admin_read on public.account_events for select to authenticated using (public.has_role(auth.uid(), 'admin'));

-- The signed-in customer's open booking (linked at activation). Never matched by email alone:
-- an unverified sign-up must not see someone else's address.
create or replace function public.my_reservation()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'services', to_jsonb(r.services), 'waitlist_services', to_jsonb(r.waitlist_services),
    'lines', coalesce(r.lines, '[]'::jsonb), 'monthly_cents', r.monthly_cents, 'zip', r.zip, 'street', r.street,
    'preferred_day', r.preferred_day, 'preferred_time', r.preferred_time, 'founding', r.founding,
    'first_visit_on', r.first_visit_on, 'assigned_day', r.assigned_day, 'assigned_window', r.assigned_window,
    'custom_quote', r.custom_quote, 'gift_addons', to_jsonb(r.gift_addons), 'lang', r.lang, 'created_at', r.created_at,
    'cleaning_selected_size', r.cleaning_selected_size, 'cleaning_bathrooms', r.cleaning_bathrooms, 'lawn_selected_size', r.lawn_selected_size,
    'is_test', r.is_test_row)
  from public.reservations r
  where r.user_id = auth.uid() and auth.uid() is not null and r.status not in ('canceled', 'converted')
  order by r.updated_at desc
  limit 1
$$;
revoke all on function public.my_reservation() from public, anon;
grant execute on function public.my_reservation() to authenticated;

-- Customer-side measurement. Only these events, always for the caller; first_dashboard_login once per person.
create or replace function public.log_account_event(_event text, _service text default null, _meta jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); res record; tst boolean := false;
begin
  if uid is null then return; end if;
  if _event not in ('first_dashboard_login', 'dashboard_view', 'service_viewed', 'service_add_started', 'frequency_change_started', 'schedule_change_requested', 'customer_care_opened') then return; end if;
  if _service is not null and _service not in ('cleaning', 'lawn', 'detailing') then _service := null; end if;
  select id, is_test_row into res from public.reservations where user_id = uid order by updated_at desc limit 1;
  tst := coalesce(res.is_test_row, false) or exists (select 1 from public.subscriptions s where s.user_id = uid and s.is_test);
  if _event = 'first_dashboard_login' and exists (select 1 from public.account_events where user_id = uid and event = 'first_dashboard_login') then return; end if;
  insert into public.account_events (user_id, reservation_id, event, service, meta, is_test)
  values (uid, res.id, _event, _service, coalesce(_meta, '{}'::jsonb) - 'email' - 'phone', tst);
end $$;
revoke all on function public.log_account_event(text, text, jsonb) from public, anon;
grant execute on function public.log_account_event(text, text, jsonb) to authenticated;

-- Owner metrics: the booking → account → expansion funnel, real customers only.
create or replace function public.admin_account_metrics(_days int default 90)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => greatest(_days, 1)); out jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not allowed'; end if;
  with res as (select * from public.reservations where not is_test_row and created_at >= since),
  act as (select * from public.account_activations where not is_test and created_at >= since),
  ev as (select * from public.account_events where not is_test and created_at >= since),
  households as (
    select r.id, r.monthly_cents, coalesce(array_length(r.services, 1), 0) as n from public.reservations r
    where not r.is_test_row and r.status not in ('canceled', 'converted')
    union all
    select s.id, s.monthly_total_cents, coalesce(array_length(s.services, 1), 0) from public.subscriptions s
    where not coalesce(s.is_test, false) and s.status in ('active', 'paused'))
  select jsonb_build_object(
    'days', _days,
    'bookings', (select count(*) from res),
    'invitations_sent', (select count(distinct reservation_id) from act where sent_at is not null and send_result = 'sent'),
    'invitations_failed', (select count(distinct reservation_id) from act where send_result is not null and send_result not in ('sent', 'in_confirmation_email')),
    'accounts_activated', (select count(distinct reservation_id) from act where used_at is not null),
    'first_dashboard_logins', (select count(distinct user_id) from ev where event = 'first_dashboard_login'),
    'additional_service_viewed', (select count(distinct user_id) from ev where event = 'service_viewed'),
    'additional_service_added', (select count(distinct coalesce(user_id::text, reservation_id::text)) from ev where event = 'service_added'),
    'service_changes', (select count(*) from ev where event in ('service_added', 'frequency_changed', 'service_removed', 'paused', 'resumed')),
    'cancellations', (select count(*) from ev where event = 'canceled'),
    'households', (select count(*) from households),
    'multi_service_households', (select count(*) from households where n >= 2),
    'revenue_per_household_cents', (select coalesce(round(avg(monthly_cents)), 0) from households where monthly_cents > 0),
    'expansion_conversion_rate', (select case when count(distinct user_id) filter (where event = 'first_dashboard_login') = 0 then null
        else round(100.0 * count(distinct coalesce(user_id::text, reservation_id::text)) filter (where event = 'service_added')
          / count(distinct user_id) filter (where event = 'first_dashboard_login'), 1) end from ev)
  ) into out;
  return out;
end $$;
revoke all on function public.admin_account_metrics(int) from public, anon;
grant execute on function public.admin_account_metrics(int) to authenticated;

-- Service-only lookup: does this email already have a login? (account-activate; never exposed to browsers)
create or replace function public.auth_user_id_by_email(_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(_email)) order by created_at limit 1
$$;
revoke all on function public.auth_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;

-- A booked (unpaid) member cancels their own open booking. Nothing was charged; the founding registry keeps its number.
create or replace function public.cancel_my_reservation(_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r record;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select id, services, is_test_row, monthly_cents into r from public.reservations
   where user_id = uid and status not in ('canceled', 'converted') order by updated_at desc limit 1 for update;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'no_open_booking'); end if;
  update public.reservations set status = 'canceled', updated_at = now() where id = r.id;
  insert into public.account_events (user_id, reservation_id, event, meta, is_test)
  values (uid, r.id, 'canceled', jsonb_build_object('stage', 'booking', 'services', to_jsonb(r.services), 'monthly_cents', r.monthly_cents, 'reason', left(coalesce(_reason, ''), 300)), coalesce(r.is_test_row, false));
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;
revoke all on function public.cancel_my_reservation(text) from public, anon;
grant execute on function public.cancel_my_reservation(text) to authenticated;
