-- A psychiatrist marks a PHQ-9 item 9 flag as reviewed, and we record who and when.

alter table public.questionnaires
  add column reviewed_by uuid references public.profiles (id) on delete set null,
  add column reviewed_at timestamptz;

-- For the doctor's alert: flagged results still waiting for review.
create index questionnaires_unreviewed_idx
  on public.questionnaires (patient_id)
  where item9_flag and reviewed_at is null;

-- The only way to set reviewed_by / reviewed_at. Nobody can write those columns
-- directly (the app only has update rights on `answers`), so a reviewer can't be
-- forged: it is always the signed-in psychiatrist, and the time is the server's.
-- Returns true if it marked a result, false if there was nothing to mark (not
-- found, not flagged, already reviewed, or not one of the caller's patients).
create function public.mark_questionnaire_reviewed(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed int;
begin
  update public.questionnaires q
  set reviewed_by = auth.uid(), reviewed_at = now()
  where q.id = p_id
    and q.item9_flag
    and q.reviewed_at is null
    and exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = auth.uid()
        and cl.patient_id = q.patient_id
    );
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke execute on function public.mark_questionnaire_reviewed(uuid) from public, anon;
grant execute on function public.mark_questionnaire_reviewed(uuid) to authenticated;
