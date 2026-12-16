-- Medicines a psychiatrist prescribes. Nothing is ever deleted: stopping a
-- medicine, or changing its dose, keeps the old entry as history.

create table public.medications (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.profiles (id) on delete cascade,
  psychiatrist_id uuid not null references public.profiles (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 100),
  dose            text not null check (char_length(btrim(dose)) between 1 and 60),        -- e.g. "50 mg"
  frequency       text not null check (char_length(btrim(frequency)) between 1 and 60),   -- e.g. "once daily"
  timing          text[] not null default '{}'
                  check (timing <@ array['morning', 'afternoon', 'night']::text[]),
  instructions    text check (char_length(instructions) <= 200),                          -- e.g. "after food"
  start_date      date not null default (now() at time zone 'Asia/Kolkata')::date,
  end_date        date,                                                                    -- null while ongoing
  status          text not null default 'active' check (status in ('active', 'stopped')),
  stop_reason     text check (char_length(stop_reason) <= 200),
  created_at      timestamptz not null default now(),
  -- An active medicine has no end; a stopped one has an end date and a reason.
  check (
    (status = 'active' and end_date is null and stop_reason is null)
    or (status = 'stopped' and end_date is not null and end_date >= start_date
        and char_length(btrim(coalesce(stop_reason, ''))) > 0)
  )
);

-- One active entry per medicine name per patient. To change a dose, use
-- change_medication_dose(), which stops the old entry first.
create unique index medications_one_active_idx
  on public.medications (patient_id, lower(btrim(name)))
  where status = 'active';

create index medications_patient_idx on public.medications (patient_id, start_date desc);

alter table public.medications enable row level security;
revoke all on public.medications from anon;
-- No deletes, ever. Inserts may set only the prescription columns (status and
-- the end fields start at their defaults); updates may set only the stop fields.
revoke insert, update, delete on public.medications from authenticated;
grant insert (patient_id, psychiatrist_id, name, dose, frequency, timing, instructions, start_date)
  on public.medications to authenticated;
grant update (status, end_date, stop_reason) on public.medications to authenticated;

-- "A patient reads only their own medicines."
create policy "Patients read own medications"
  on public.medications for select to authenticated
  using (patient_id = (select auth.uid()));

-- "A psychiatrist reads the medicines of their linked patients."
create policy "Psychiatrists read linked patients' medications"
  on public.medications for select to authenticated
  using (exists (
    select 1 from public.care_links cl
    where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = medications.patient_id
  ));

-- "A psychiatrist prescribes only for their linked patients, as themselves."
create policy "Psychiatrists prescribe for linked patients"
  on public.medications for insert to authenticated
  with check (
    psychiatrist_id = (select auth.uid())
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = medications.patient_id
    )
  );

-- "A psychiatrist can stop an active medicine of a linked patient, and that is
-- the only change allowed." (The grant above already limits which columns.)
create policy "Psychiatrists stop linked patients' medications"
  on public.medications for update to authenticated
  using (
    status = 'active'
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = medications.patient_id
    )
  )
  with check (
    status = 'stopped'
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = medications.patient_id
    )
  );

-- Changes a dose: stops the active entry and starts a new one, in one step, so
-- a failure can't leave the patient with neither. Runs with the caller's own
-- rights, so the policies above decide who may do it. Returns the new entry's
-- id, or null if there is no such active medicine for this psychiatrist.
create function public.change_medication_dose(
  p_id           uuid,
  p_dose         text,
  p_frequency    text,
  p_timing       text[],
  p_instructions text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  old       public.medications;
  today     date := (now() at time zone 'Asia/Kolkata')::date;
  changed   date;
  new_id    uuid;
begin
  select * into old from public.medications
  where id = p_id and status = 'active'
  for update;
  if not found then
    return null;
  end if;

  changed := greatest(today, old.start_date);
  update public.medications
  set status = 'stopped',
      end_date = changed,
      stop_reason = 'Dose changed to ' || btrim(p_dose)
  where id = old.id and status = 'active';
  if not found then
    return null;
  end if;

  insert into public.medications
    (patient_id, psychiatrist_id, name, dose, frequency, timing, instructions, start_date)
  values
    (old.patient_id, auth.uid(), old.name, btrim(p_dose), btrim(p_frequency),
     coalesce(p_timing, '{}'), nullif(btrim(p_instructions), ''), changed)
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.change_medication_dose(uuid, text, text, text[], text) from public, anon;
grant execute on function public.change_medication_dose(uuid, text, text, text[], text) to authenticated;
