-- PHQ-9 questionnaire results: nine answers, each scored 0-3.

create table public.phq9_assessments (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles (id) on delete cascade,
  taken_on   date not null,
  answers    smallint[] not null check (
    cardinality(answers) = 9
    and array_position(answers, null) is null
    and 0 <= all (answers)
    and 3 >= all (answers)
  ),
  -- Calculated by the database, so they can't disagree with the answers.
  total      smallint generated always as (
    answers[1] + answers[2] + answers[3] + answers[4] + answers[5]
    + answers[6] + answers[7] + answers[8] + answers[9]
  ) stored,
  item9      smallint generated always as (answers[9]) stored,
  created_at timestamptz not null default now(),
  unique (patient_id, taken_on)
);

alter table public.phq9_assessments enable row level security;

-- "A patient can read their own results."
create policy "Patients read own phq9"
  on public.phq9_assessments for select to authenticated
  using (patient_id = (select auth.uid()));

-- "A patient can submit a result, only for themselves."
create policy "Patients insert own phq9"
  on public.phq9_assessments for insert to authenticated
  with check (
    patient_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'patient'
    )
  );

-- "A psychiatrist can read the results of patients linked to them."
create policy "Psychiatrists read linked patients phq9"
  on public.phq9_assessments for select to authenticated
  using (
    exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid())
        and cl.patient_id = phq9_assessments.patient_id
    )
  );

-- No update or delete policies: a submitted questionnaire is a fixed record.
