-- Phase 1: profiles, care_links, sign-up trigger, and Row Level Security.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  role       text not null default 'patient'
             check (role in ('patient', 'psychiatrist')),
  created_at timestamptz not null default now()
);

create table public.care_links (
  psychiatrist_id uuid not null references public.profiles (id) on delete cascade,
  patient_id      uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (psychiatrist_id, patient_id),            -- unique pair
  check (psychiatrist_id <> patient_id)
);

-- The primary key already covers lookups by psychiatrist_id.
create index care_links_patient_id_idx on public.care_links (patient_id);

-- ---------------------------------------------------------------------------
-- Sign-up trigger: create a profile from the sign-up metadata
-- ---------------------------------------------------------------------------
-- Runs as the function owner (security definer) because the new user has no
-- permission to insert into profiles themselves. search_path is pinned so
-- the function can't be hijacked by a look-alike object.

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    case
      when new.raw_user_meta_data ->> 'role' in ('patient', 'psychiatrist')
        then new.raw_user_meta_data ->> 'role'
      else 'patient'
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles   enable row level security;
alter table public.care_links enable row level security;

-- Column-level lock: signed-in users may only ever update full_name.
-- This is what stops anyone changing their own role (or id / created_at).
revoke update on public.profiles from authenticated, anon;
grant  update (full_name) on public.profiles to authenticated;

-- PROFILES -------------------------------------------------------------------

-- "I can read my own profile."
create policy "Users read own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

-- "I can edit my own profile" (and, thanks to the column grant above, only
-- my name; the role can't be touched). The check stops me handing my row
-- to someone else.
create policy "Users update own profile"
  on public.profiles for update to authenticated
  using      (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- "If I'm a psychiatrist, I can read the profiles of patients linked to me."
create policy "Psychiatrists read linked patients"
  on public.profiles for select to authenticated
  using (
    exists (
      select 1 from public.care_links cl
      where cl.psychiatrist_id = (select auth.uid())
        and cl.patient_id = profiles.id
    )
  );

-- "If I'm a patient, I can read the profile of the psychiatrist linked to me."
create policy "Patients read linked psychiatrist"
  on public.profiles for select to authenticated
  using (
    exists (
      select 1 from public.care_links cl
      where cl.patient_id = (select auth.uid())
        and cl.psychiatrist_id = profiles.id
    )
  );

-- No insert or delete policies on profiles: the sign-up trigger creates rows,
-- deleting the auth user cascades, and nobody else gets to.

-- CARE_LINKS -----------------------------------------------------------------

-- "I can see a link only if I'm one of the two people in it."
create policy "Link members read their links"
  on public.care_links for select to authenticated
  using (
    psychiatrist_id = (select auth.uid())
    or patient_id   = (select auth.uid())
  );

-- No insert/update/delete policies: links are created by an admin or a
-- trusted server action using the service-role key (it bypasses RLS).
