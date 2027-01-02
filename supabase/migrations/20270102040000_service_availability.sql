-- Service availability (owner rule, Jan 1 2027): ONE source of truth for the operational readiness of
-- Home (cleaning), Lawn and Car. Each service independently controls booking, quotes and customer-facing
-- availability messaging, automated promotions, advertising eligibility, dashboard and scheduling.
-- Nothing here ever activates a campaign: ads_eligible only says a service MAY be advertised, and it needs
-- the owner's explicit ads approval on top of operational status and a fully cleared Pro.
-- service_gates stays the hiring gate (hiring-gates.ts); it does not decide customer availability.

create table if not exists public.service_availability (
  service text primary key check (service in ('cleaning', 'lawn', 'car')),
  status text not null default 'pre_opening' check (status in ('pre_opening', 'operational', 'paused')),
  booking text not null default 'open' check (booking in ('open', 'waitlist', 'closed')),
  quotes boolean not null default true,
  promotions boolean not null default false,
  ads_approved boolean not null default false,
  ads_approved_at timestamptz,
  dashboard boolean not null default true,
  scheduling boolean not null default false,
  message_en text not null default '',
  message_es text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid,
  change_reason text
);

create table if not exists public.service_availability_log (
  id bigserial primary key,
  service text not null,
  changed_at timestamptz not null default now(),
  changed_by uuid,
  reason text,
  before jsonb,
  after jsonb
);

alter table public.service_availability enable row level security;
alter table public.service_availability_log enable row level security;
drop policy if exists "service_availability admin read" on public.service_availability;
create policy "service_availability admin read" on public.service_availability for select to authenticated using (public.has_role(auth.uid(), 'admin'));
drop policy if exists "service_availability_log admin read" on public.service_availability_log;
create policy "service_availability_log admin read" on public.service_availability_log for select to authenticated using (public.has_role(auth.uid(), 'admin'));

create or replace function public.service_availability_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.ads_approved and not coalesce(old.ads_approved, false) then new.ads_approved_at := now(); end if;
  if not new.ads_approved then new.ads_approved_at := null; end if;
  insert into public.service_availability_log (service, changed_by, reason, before, after)
  values (new.service, new.updated_by, new.change_reason, case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end $$;
drop trigger if exists service_availability_audit on public.service_availability;
create trigger service_availability_audit before insert or update on public.service_availability
  for each row execute function public.service_availability_audit();

-- Fully cleared Pros per service: active, not test, paperwork + kit complete, COI verified, owner sign-off.
create or replace function public.service_cleared_pros(_service text) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.pro_pay_profiles p
  left join public.applicants a on a.id = p.applicant_id
  where p.active and not coalesce(p.is_test, false)
    and p.paperwork_complete and p.kit_complete and p.coi_verified_at is not null
    and (a.gate_confirmations ->> 'owner_ready_at') is not null
    and p.service_line = case _service when 'car' then 'detailing' else _service end
$$;

-- Public read (site, quote engine, agents): the controls plus computed readiness. No personal data.
create or replace function public.get_service_availability()
returns table (service text, status text, booking text, quotes boolean, promotions boolean, ads_approved boolean,
               dashboard boolean, scheduling boolean, message_en text, message_es text, cleared_pros integer,
               ads_eligible boolean, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.service, s.status, s.booking, s.quotes, s.promotions, s.ads_approved, s.dashboard, s.scheduling,
         s.message_en, s.message_es, public.service_cleared_pros(s.service) as cleared_pros,
         (s.status = 'operational' and s.ads_approved and public.service_cleared_pros(s.service) > 0) as ads_eligible,
         s.updated_at
  from public.service_availability s order by array_position(array['cleaning','lawn','car'], s.service)
$$;
revoke all on function public.get_service_availability() from public;
grant execute on function public.get_service_availability() to anon, authenticated, service_role;
revoke all on function public.service_cleared_pros(text) from public;
grant execute on function public.service_cleared_pros(text) to authenticated, service_role;

-- The only write path: admins (or the service role), one service at a time, with a reason. Logged.
create or replace function public.admin_set_service_availability(_service text, _patch jsonb, _reason text)
returns public.service_availability
language plpgsql security definer set search_path = public as $$
declare r public.service_availability;
begin
  if auth.role() <> 'service_role' and not public.has_role(auth.uid(), 'admin') then raise exception 'not_authorized'; end if;
  if coalesce(trim(_reason), '') = '' then raise exception 'reason_required'; end if;
  update public.service_availability set
    status = coalesce(_patch ->> 'status', status),
    booking = coalesce(_patch ->> 'booking', booking),
    quotes = coalesce((_patch ->> 'quotes')::boolean, quotes),
    promotions = coalesce((_patch ->> 'promotions')::boolean, promotions),
    ads_approved = coalesce((_patch ->> 'ads_approved')::boolean, ads_approved),
    dashboard = coalesce((_patch ->> 'dashboard')::boolean, dashboard),
    scheduling = coalesce((_patch ->> 'scheduling')::boolean, scheduling),
    message_en = coalesce(_patch ->> 'message_en', message_en),
    message_es = coalesce(_patch ->> 'message_es', message_es),
    updated_by = auth.uid(), change_reason = _reason
  where service = _service returning * into r;
  if r.service is null then raise exception 'unknown_service'; end if;
  return r;
end $$;
revoke all on function public.admin_set_service_availability(text, jsonb, text) from public;
grant execute on function public.admin_set_service_availability(text, jsonb, text) to authenticated, service_role;

-- Starting state (Jan 1 2027): no service has a fully cleared Pro. Enrollment stays open exactly as today
-- (members book, $0 today, Tidy Customer Care confirms the first visit date), automated promotions are paused,
-- ads are not approved, visits are not scheduled until the service is operational.
insert into public.service_availability (service, status, booking, quotes, promotions, ads_approved, dashboard, scheduling, message_en, message_es, change_reason)
values
 ('cleaning', 'pre_opening', 'open', true, false, false, true, false,
  'Enrollment is open. Tidy Customer Care confirms your first visit date.',
  'La inscripción está abierta. Tidy Customer Care confirma la fecha de tu primera visita.', 'initial state Jan 1 2027'),
 ('lawn', 'pre_opening', 'open', true, false, false, true, false,
  'Enrollment is open. Tidy Customer Care confirms your first visit date.',
  'La inscripción está abierta. Tidy Customer Care confirma la fecha de tu primera visita.', 'initial state Jan 1 2027'),
 ('car', 'pre_opening', 'open', true, false, false, true, false,
  'Enrollment is open. Tidy Customer Care confirms your first visit date.',
  'La inscripción está abierta. Tidy Customer Care confirma la fecha de tu primera visita.', 'initial state Jan 1 2027')
on conflict (service) do nothing;
