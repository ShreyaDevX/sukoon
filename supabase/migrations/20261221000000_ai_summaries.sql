-- AI-written summaries of a patient's recent check-ins, for their psychiatrist
-- to read and judge. They are advisory drafts only. Nothing in the app may
-- depend on this table for a safety decision: the PHQ-9 item 9 alert and the
-- score-rise flag are fixed rules, never AI.
--
-- Patients can never see these: no policy below gives them access.

create table public.ai_summaries (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.profiles (id) on delete cascade,
  psychiatrist_id uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  period_start    date not null,   -- the days summarised, India time
  period_end      date not null,
  model           text not null check (char_length(btrim(model)) between 1 and 100),
  summary_text    text not null check (char_length(btrim(summary_text)) between 1 and 20000),
  status          text not null default 'draft' check (status in ('draft', 'accepted', 'dismissed')),
  reviewed_at     timestamptz,     -- set by the database when the status leaves 'draft'
  check (period_end >= period_start),
  -- A draft hasn't been reviewed; an accepted or dismissed one has.
  check ((status = 'draft') = (reviewed_at is null))
);

create index ai_summaries_patient_idx on public.ai_summaries (patient_id, created_at desc);
create index ai_summaries_psychiatrist_idx on public.ai_summaries (psychiatrist_id, created_at desc);

alter table public.ai_summaries enable row level security;
revoke all on public.ai_summaries from anon;
-- Nobody deletes (a dismissed summary stays on record). Inserts may set only
-- the content columns, so a new summary is always a draft; the only change
-- allowed afterwards is the status, and the database stamps reviewed_at.
revoke insert, update, delete on public.ai_summaries from authenticated;
grant insert (patient_id, psychiatrist_id, period_start, period_end, model, summary_text)
  on public.ai_summaries to authenticated;
grant update (status) on public.ai_summaries to authenticated;

-- 1. "A psychiatrist reads only the summaries they made, and only while the
--    patient is still linked to them." Patients have no policy, so they see none.
create policy "Psychiatrists read their own summaries of linked patients"
  on public.ai_summaries for select to authenticated
  using (
    psychiatrist_id = (select auth.uid())
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = ai_summaries.patient_id
    )
  );

-- 2. "A psychiatrist creates a summary only as themselves, for a linked patient."
create policy "Psychiatrists create summaries for linked patients"
  on public.ai_summaries for insert to authenticated
  with check (
    psychiatrist_id = (select auth.uid())
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = ai_summaries.patient_id
    )
  );

-- 3. "A psychiatrist reviews a draft once: accept it or dismiss it."
create policy "Psychiatrists review their own drafts"
  on public.ai_summaries for update to authenticated
  using (
    status = 'draft'
    and psychiatrist_id = (select auth.uid())
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid()) and cl.patient_id = ai_summaries.patient_id
    )
  )
  with check (status in ('accepted', 'dismissed') and psychiatrist_id = (select auth.uid()));

-- The review time comes from the database, never from the browser.
create function public.stamp_ai_summary_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'draft' then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create trigger ai_summaries_stamp_review
  before update on public.ai_summaries
  for each row execute function public.stamp_ai_summary_review();
