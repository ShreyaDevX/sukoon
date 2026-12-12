-- Daily patient check-in: one row per patient per day.

create table public.daily_checkins (
  id             uuid primary key default gen_random_uuid(),
  patient_id     uuid not null references public.profiles (id) on delete cascade,
  checkin_date   date not null,
  mood           smallint     not null check (mood between 1 and 10),
  sleep_hours    numeric(3,1) not null check (sleep_hours between 0 and 24),
  anxiety        smallint     not null check (anxiety between 1 and 10),
  medicine_taken boolean      not null,
  note           text check (char_length(note) <= 1000),
  created_at     timestamptz  not null default now(),
  unique (patient_id, checkin_date)          -- one check-in per day; saving again updates it
);

alter table public.daily_checkins enable row level security;

-- "A patient can read their own check-ins."
create policy "Patients read own checkins"
  on public.daily_checkins for select to authenticated
  using (patient_id = (select auth.uid()));

-- "A patient can add a check-in, but only for themselves, and only if their
-- profile really is a patient."
create policy "Patients insert own checkins"
  on public.daily_checkins for insert to authenticated
  with check (
    patient_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'patient'
    )
  );

-- "A patient can edit their own check-ins (e.g. today's), never hand one to
-- someone else."
create policy "Patients update own checkins"
  on public.daily_checkins for update to authenticated
  using      (patient_id = (select auth.uid()))
  with check (patient_id = (select auth.uid()));

-- "A psychiatrist can read the check-ins of patients linked to them."
create policy "Psychiatrists read linked patients checkins"
  on public.daily_checkins for select to authenticated
  using (
    exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid())
        and cl.patient_id = daily_checkins.patient_id
    )
  );

-- No delete policy: check-ins can't be deleted from the app.
