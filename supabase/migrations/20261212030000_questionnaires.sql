-- PHQ-9 and GAD-7 questionnaires: assigned first, completed later.
-- Replaces phq9_assessments for the app (that table is left in place, unused).

create table public.questionnaires (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.profiles (id) on delete cascade,
  type         text not null check (type in ('PHQ9', 'GAD7')),
  assigned_by  uuid references public.profiles (id) on delete set null,
  assigned_at  timestamptz not null default now(),
  completed_at timestamptz,
  answers      int[],
  total_score  int,
  severity     text,
  item9_flag   boolean not null default false
);

create index questionnaires_patient_idx
  on public.questionnaires (patient_id, completed_at);

-- At most one unanswered questionnaire of each type per patient.
create unique index questionnaires_one_pending_idx
  on public.questionnaires (patient_id, type) where completed_at is null;

-- ---------------------------------------------------------------------------
-- Scoring. Done in the database so a patient can't send their own score,
-- severity or flag. These are fixed rules, never AI.
-- ---------------------------------------------------------------------------
create function public.score_questionnaire()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  total int;
begin
  if new.answers is null then
    new.completed_at := null;
    new.total_score  := null;
    new.severity     := null;
    new.item9_flag   := false;
    return new;
  end if;

  if array_ndims(new.answers) <> 1
     or cardinality(new.answers) <> (case new.type when 'PHQ9' then 9 else 7 end)
     or array_position(new.answers, null) is not null
     or not (0 <= all (new.answers) and 3 >= all (new.answers))
  then
    raise exception 'Invalid answers' using errcode = '23514';
  end if;

  select sum(a) into total from unnest(new.answers) as a;

  new.total_score := total;
  new.severity := case
    when total <= 4  then 'minimal'
    when total <= 9  then 'mild'
    when total <= 14 then 'moderate'
    when new.type = 'PHQ9' and total <= 19 then 'moderately severe'
    else 'severe'
  end;
  -- Question 9 is the last PHQ-9 answer.
  new.item9_flag :=
    new.type = 'PHQ9' and new.answers[array_upper(new.answers, 1)] > 0;
  new.completed_at := coalesce(new.completed_at, now());
  return new;
end;
$$;

create trigger score_questionnaire
  before insert or update on public.questionnaires
  for each row execute function public.score_questionnaire();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.questionnaires enable row level security;

-- Column locks: from the app, an assignment can only set who and what, and a
-- completion can only set the answers.
revoke all on public.questionnaires from anon;
revoke insert, update, delete on public.questionnaires from authenticated;
grant insert (patient_id, type, assigned_by) on public.questionnaires to authenticated;
grant update (answers) on public.questionnaires to authenticated;

-- "A patient can read their own questionnaires."
create policy "Patients read own questionnaires"
  on public.questionnaires for select to authenticated
  using (patient_id = (select auth.uid()));

-- "A patient can fill in their own unanswered questionnaire, once."
create policy "Patients complete own questionnaires"
  on public.questionnaires for update to authenticated
  using      (patient_id = (select auth.uid()) and completed_at is null)
  with check (patient_id = (select auth.uid()) and completed_at is not null);

-- "A psychiatrist can read the questionnaires of patients linked to them."
create policy "Psychiatrists read linked patients questionnaires"
  on public.questionnaires for select to authenticated
  using (
    exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid())
        and cl.patient_id = questionnaires.patient_id
    )
  );

-- "A psychiatrist can assign one to a linked patient, under their own name."
create policy "Psychiatrists assign to linked patients"
  on public.questionnaires for insert to authenticated
  with check (
    assigned_by = (select auth.uid())
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid())
        and cl.patient_id = questionnaires.patient_id
    )
  );

-- No delete policy, and patients can't assign to themselves.
