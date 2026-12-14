-- "Repeat every 2 weeks" for questionnaires.

create table public.questionnaire_schedules (
  patient_id  uuid not null references public.profiles (id) on delete cascade,
  type        text not null check (type in ('PHQ9', 'GAD7')),
  assigned_by uuid not null references public.profiles (id) on delete cascade,
  next_due    date not null,
  created_at  timestamptz not null default now(),
  primary key (patient_id, type)          -- one repeat per type per patient
);

alter table public.questionnaire_schedules enable row level security;
revoke all on public.questionnaire_schedules from anon;

-- "A psychiatrist can see, set up, change and stop repeats for linked
-- patients, and only under their own name." Patients have no access.
create policy "Psychiatrists read linked schedules"
  on public.questionnaire_schedules for select to authenticated
  using (exists (
    select 1 from public.care_links cl
    where cl.psychiatrist_id = (select auth.uid())
      and cl.patient_id = questionnaire_schedules.patient_id));

create policy "Psychiatrists create linked schedules"
  on public.questionnaire_schedules for insert to authenticated
  with check (
    assigned_by = (select auth.uid())
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid())
        and cl.patient_id = questionnaire_schedules.patient_id));

create policy "Psychiatrists update linked schedules"
  on public.questionnaire_schedules for update to authenticated
  using (exists (
    select 1 from public.care_links cl
    where cl.psychiatrist_id = (select auth.uid())
      and cl.patient_id = questionnaire_schedules.patient_id))
  with check (
    assigned_by = (select auth.uid())
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid())
        and cl.patient_id = questionnaire_schedules.patient_id));

create policy "Psychiatrists delete linked schedules"
  on public.questionnaire_schedules for delete to authenticated
  using (exists (
    select 1 from public.care_links cl
    where cl.psychiatrist_id = (select auth.uid())
      and cl.patient_id = questionnaire_schedules.patient_id));

-- Creates the questionnaires that have fallen due, for the caller's own
-- schedules (as patient or as the assigning psychiatrist). There's no cron job:
-- the app calls this when those pages are opened. Safe to call repeatedly.
create function public.assign_due_questionnaires()
returns void
language sql
security definer
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'Asia/Kolkata')::date as day
  ),
  due as (
    -- Moving next_due first locks the row, so two page loads can't both assign.
    -- Missed periods are skipped, not piled up, and the rhythm is kept.
    update public.questionnaire_schedules s
    set next_due = s.next_due + 14 * ((t.day - s.next_due) / 14 + 1)
    from today t
    where s.next_due <= t.day
      and (s.patient_id = auth.uid() or s.assigned_by = auth.uid())
      and exists (
        select 1 from public.care_links cl
        where cl.psychiatrist_id = s.assigned_by
          and cl.patient_id = s.patient_id)
    returning s.patient_id, s.type, s.assigned_by
  )
  insert into public.questionnaires (patient_id, type, assigned_by)
  select patient_id, type, assigned_by from due
  -- Still waiting on the last one: don't add another.
  on conflict (patient_id, type) where completed_at is null do nothing;
$$;

revoke execute on function public.assign_due_questionnaires() from public, anon;
grant execute on function public.assign_due_questionnaires() to authenticated;
