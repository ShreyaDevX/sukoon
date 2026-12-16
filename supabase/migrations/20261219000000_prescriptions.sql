-- Prescriptions: a frozen copy of a patient's active medicines at one moment.
-- Changing or stopping a medicine later never alters a prescription already
-- issued, so each one stays a true record of what was written that day.

create table public.prescriptions (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.profiles (id) on delete cascade,
  psychiatrist_id uuid not null references public.profiles (id) on delete cascade,
  issued_at       timestamptz not null default now(),
  -- A copy of the active medicines when issued: a list of
  -- {name, dose, frequency, timing[], instructions, start_date}.
  medicines       jsonb not null check (jsonb_typeof(medicines) = 'array' and jsonb_array_length(medicines) > 0),
  advice          text check (char_length(advice) <= 2000),
  follow_up_date  date
);

create index prescriptions_patient_idx on public.prescriptions (patient_id, issued_at desc);

alter table public.prescriptions enable row level security;
revoke all on public.prescriptions from anon;
-- Read-only for everyone: prescriptions are created only by issue_prescription()
-- below, and never edited or deleted.
revoke insert, update, delete on public.prescriptions from authenticated;

-- "A patient reads only their own prescriptions."
create policy "Patients read own prescriptions"
  on public.prescriptions for select to authenticated
  using (patient_id = (select auth.uid()));

-- "A psychiatrist reads the prescriptions of their linked patients."
create policy "Psychiatrists read linked patients' prescriptions"
  on public.prescriptions for select to authenticated
  using (exists (
    select 1 from public.care_links cl
    where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = prescriptions.patient_id
  ));

-- Issues a prescription for a linked patient. The medicines are copied here, in
-- the database, from the patient's active medicines, so the list can't be made
-- up or edited by the caller. Returns the new id, or null when the caller isn't
-- this patient's psychiatrist or the patient has no active medicines. Raises an
-- error for a follow-up date in the past or advice that is too long.
create function public.issue_prescription(
  p_patient   uuid,
  p_advice    text default null,
  p_follow_up date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me     uuid := auth.uid();
  copied jsonb;
  new_id uuid;
begin
  if me is null
     or not exists (select 1 from public.profiles where id = me and role = 'psychiatrist')
     or not exists (
       select 1 from public.care_links
       where psychiatrist_id = me and patient_id = p_patient
     )
  then
    return null;
  end if;

  if p_follow_up is not null and p_follow_up < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'The follow-up date can''t be in the past.' using errcode = '22023';
  end if;

  select jsonb_agg(
           jsonb_build_object(
             'name', m.name,
             'dose', m.dose,
             'frequency', m.frequency,
             'timing', to_jsonb(m.timing),
             'instructions', m.instructions,
             'start_date', m.start_date
           ) order by m.name)
    into copied
  from public.medications m
  where m.patient_id = p_patient and m.status = 'active';

  if copied is null then
    return null;
  end if;

  insert into public.prescriptions (patient_id, psychiatrist_id, medicines, advice, follow_up_date)
  values (p_patient, me, copied, nullif(btrim(p_advice), ''), p_follow_up)
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.issue_prescription(uuid, text, date) from public, anon;
grant execute on function public.issue_prescription(uuid, text, date) to authenticated;
