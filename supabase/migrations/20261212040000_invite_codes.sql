-- Patients connect to a psychiatrist with an invite code.

-- ---------------------------------------------------------------------------
-- Sign-up can only create patients
-- ---------------------------------------------------------------------------
-- Sign-up metadata is written by the browser. Trusting its role would let
-- anyone become a psychiatrist, get an invite code and collect patients. To
-- make a psychiatrist, change profiles.role from the Supabase dashboard or
-- with the service-role key (the seed script does this).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, new.raw_user_meta_data ->> 'full_name', 'patient');
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- One code per psychiatrist, e.g. MEERA-4821
-- ---------------------------------------------------------------------------
create table public.invite_codes (
  psychiatrist_id uuid primary key references public.profiles (id) on delete cascade,
  code            text not null unique,
  created_at      timestamptz not null default now()
);

alter table public.invite_codes enable row level security;
revoke all on public.invite_codes from anon;
revoke insert, update, delete on public.invite_codes from authenticated;

-- "A psychiatrist can read their own code." Patients can't list codes.
create policy "Psychiatrists read own invite code"
  on public.invite_codes for select to authenticated
  using (psychiatrist_id = (select auth.uid()));

-- First name (without "Dr.") plus four random digits.
create function public.generate_invite_code(full_name text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  stem text;
  candidate text;
begin
  stem := split_part(
    regexp_replace(btrim(coalesce(full_name, '')), '^dr\.?\s+', '', 'i'), ' ', 1);
  stem := left(upper(regexp_replace(stem, '[^a-zA-Z]', '', 'g')), 10);
  if stem = '' then stem := 'CARE'; end if;

  loop
    candidate := stem || '-' || lpad(
      (('x' || left(replace(gen_random_uuid()::text, '-', ''), 7))::bit(28)::int
        % 10000)::text, 4, '0');
    exit when not exists (
      select 1 from public.invite_codes c where c.code = candidate);
  end loop;
  return candidate;
end;
$$;

create function public.ensure_invite_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'psychiatrist' then
    insert into public.invite_codes (psychiatrist_id, code)
    values (new.id, public.generate_invite_code(new.full_name))
    on conflict (psychiatrist_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger ensure_invite_code
  after insert or update of role on public.profiles
  for each row execute function public.ensure_invite_code();

-- Psychiatrists who already exist.
insert into public.invite_codes (psychiatrist_id, code)
select id, public.generate_invite_code(full_name)
from public.profiles
where role = 'psychiatrist';

-- ---------------------------------------------------------------------------
-- Redeeming a code
-- ---------------------------------------------------------------------------
-- Wrong guesses, to stop someone trying all 10,000 numbers. No policies and no
-- grants: only the function below can touch it.
create table public.link_attempts (
  patient_id   uuid not null references public.profiles (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index link_attempts_patient_idx
  on public.link_attempts (patient_id, attempted_at);
alter table public.link_attempts enable row level security;
revoke all on public.link_attempts from anon, authenticated;

-- The only way a patient can create a care link. Runs with the owner's rights
-- (security definer), and takes the patient from the login, never from input.
create function public.redeem_invite_code(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  doctor uuid;
begin
  if me is null or not exists (
    select 1 from public.profiles where id = me and role = 'patient'
  ) then
    return 'not_allowed';
  end if;

  -- One attempt at a time per patient, so limits can't be raced.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));

  if exists (select 1 from public.care_links where patient_id = me) then
    return 'already_linked';
  end if;
  if (select count(*) from public.link_attempts
      where patient_id = me and attempted_at > now() - interval '1 hour') >= 5
  then
    return 'too_many';
  end if;

  -- Ignores case, spaces and the dash.
  select c.psychiatrist_id into doctor
  from public.invite_codes c
  join public.profiles p
    on p.id = c.psychiatrist_id and p.role = 'psychiatrist'
  where replace(c.code, '-', '')
      = regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');

  if doctor is null then
    insert into public.link_attempts (patient_id) values (me);
    return 'invalid';
  end if;

  insert into public.care_links (psychiatrist_id, patient_id)
  values (doctor, me);
  return 'linked';
end;
$$;

revoke execute on function public.redeem_invite_code(text) from public, anon;
grant execute on function public.redeem_invite_code(text) to authenticated;
