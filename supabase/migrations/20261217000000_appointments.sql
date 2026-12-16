-- Appointments: weekly availability, open slots, booking and cancelling.
-- All times are India time (Asia/Kolkata).

-- Lets a database constraint compare "same psychiatrist" and "overlapping
-- times" together. This is what stops two patients taking the same time.
create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Availability: weekly windows, cut into slots
-- ---------------------------------------------------------------------------
create table public.availability (
  id              uuid primary key default gen_random_uuid(),
  psychiatrist_id uuid not null references public.profiles (id) on delete cascade,
  weekday         smallint not null check (weekday between 0 and 6),  -- 0 = Sunday ... 6 = Saturday
  start_time      time not null,                                       -- India time
  end_time        time not null,
  slot_minutes    int  not null check (slot_minutes between 5 and 240),
  created_at      timestamptz not null default now(),
  check (end_time > start_time),
  check (extract(epoch from end_time - start_time) >= slot_minutes * 60),
  -- A day can't have two windows that overlap, so slots never double up.
  exclude using gist (
    psychiatrist_id with =,
    weekday with =,
    numrange(extract(epoch from start_time)::numeric,
             extract(epoch from end_time)::numeric) with &&
  )
);

alter table public.availability enable row level security;
revoke all on public.availability from anon;

-- "A psychiatrist can see and manage their own availability." Patients don't
-- read this table: they only ever see the open slots (open_slots() below).
create policy "Psychiatrists manage own availability"
  on public.availability for all to authenticated
  using (psychiatrist_id = (select auth.uid()))
  with check (
    psychiatrist_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'psychiatrist'
    )
  );

-- ---------------------------------------------------------------------------
-- Appointments
-- ---------------------------------------------------------------------------
create table public.appointments (
  id              uuid primary key default gen_random_uuid(),
  psychiatrist_id uuid not null references public.profiles (id) on delete cascade,
  patient_id      uuid not null references public.profiles (id) on delete cascade,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  status          text not null default 'booked'
                  check (status in ('booked', 'cancelled', 'completed')),
  note            text check (char_length(note) <= 500),
  created_at      timestamptz not null default now(),
  check (ends_at > starts_at),
  -- THE double-booking guard: one psychiatrist can't have two booked
  -- appointments whose times overlap. Even two requests at the same instant
  -- can't both succeed. Cancelled and completed ones don't count.
  exclude using gist (
    psychiatrist_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status = 'booked')
);

create index appointments_patient_idx on public.appointments (patient_id, starts_at);

alter table public.appointments enable row level security;
revoke all on public.appointments from anon;
-- Nobody inserts or deletes directly (booking goes through book_appointment()),
-- and the only column the app may change is the status.
revoke insert, update, delete on public.appointments from authenticated;
grant update (status) on public.appointments to authenticated;

-- "Patients see their own appointments."
create policy "Patients read own appointments"
  on public.appointments for select to authenticated
  using (patient_id = (select auth.uid()));

-- "Psychiatrists see their own appointments."
create policy "Psychiatrists read own appointments"
  on public.appointments for select to authenticated
  using (psychiatrist_id = (select auth.uid()));

-- "A patient can cancel their own appointment before it starts, and nothing else."
create policy "Patients cancel own appointments"
  on public.appointments for update to authenticated
  using (patient_id = (select auth.uid()) and status = 'booked' and starts_at > now())
  with check (patient_id = (select auth.uid()) and status = 'cancelled');

-- "A psychiatrist can mark their own booked appointment completed once it has
-- started, and nothing else."
create policy "Psychiatrists complete own appointments"
  on public.appointments for update to authenticated
  using (psychiatrist_id = (select auth.uid()) and status = 'booked')
  with check (
    psychiatrist_id = (select auth.uid())
    and status = 'completed'
    and starts_at <= now()
  );

-- ---------------------------------------------------------------------------
-- Open slots
-- ---------------------------------------------------------------------------
-- The caller's psychiatrist (the one they are linked to).
create function public.my_psychiatrist()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select psychiatrist_id from public.care_links
  where patient_id = auth.uid()
  order by created_at
  limit 1
$$;

-- Every future slot in the next 14 days (today in India, plus 13 more days)
-- that is not already taken. Internal: only the functions below call it.
create function public.open_slots_for(p_psychiatrist uuid)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.starts, s.starts + make_interval(mins => a.slot_minutes)
  from (select (now() at time zone 'Asia/Kolkata')::date as today) t
  cross join generate_series(0, 13) as day_offset
  join public.availability a
    on a.psychiatrist_id = p_psychiatrist
   and a.weekday = extract(dow from t.today + day_offset)::int
  cross join lateral (
    select ((t.today + day_offset) + a.start_time + n * make_interval(mins => a.slot_minutes))
             at time zone 'Asia/Kolkata' as starts
    from generate_series(
      0, (extract(epoch from a.end_time - a.start_time)::int / 60) / a.slot_minutes - 1
    ) as n
  ) s
  where s.starts > now()
    and not exists (
      select 1 from public.appointments ap
      where ap.psychiatrist_id = p_psychiatrist
        and ap.status = 'booked'
        and tstzrange(ap.starts_at, ap.ends_at)
            && tstzrange(s.starts, s.starts + make_interval(mins => a.slot_minutes))
    )
  order by 1
$$;
revoke execute on function public.open_slots_for(uuid) from public, anon, authenticated;

-- "The open slots with my psychiatrist." Patients can't read other patients'
-- appointments, so this does the "is it free?" check for them.
create function public.open_slots()
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.open_slots_for(public.my_psychiatrist())
$$;
revoke execute on function public.open_slots() from public, anon;
grant execute on function public.open_slots() to authenticated;

-- ---------------------------------------------------------------------------
-- Booking
-- ---------------------------------------------------------------------------
-- Books one slot with the caller's own psychiatrist. Returns 'booked',
-- 'taken' (someone got it first), 'unavailable' (not a real open slot) or
-- 'not_allowed' (not a patient, or not linked to a psychiatrist).
create function public.book_appointment(p_starts_at timestamptz, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  doctor uuid := public.my_psychiatrist();
  slot_end timestamptz;
begin
  if me is null or doctor is null or not exists (
    select 1 from public.profiles where id = me and role = 'patient'
  ) then
    return 'not_allowed';
  end if;

  -- It must be one of the open slots, so times can't be made up.
  select s.ends_at into slot_end
  from public.open_slots_for(doctor) s
  where s.starts_at = p_starts_at;
  if slot_end is null then
    return 'unavailable';
  end if;

  begin
    insert into public.appointments (psychiatrist_id, patient_id, starts_at, ends_at, note)
    values (doctor, me, p_starts_at, slot_end, nullif(btrim(left(p_note, 500)), ''));
  exception when exclusion_violation then
    return 'taken';
  end;
  return 'booked';
end;
$$;
revoke execute on function public.book_appointment(timestamptz, text) from public, anon;
grant execute on function public.book_appointment(timestamptz, text) to authenticated;
