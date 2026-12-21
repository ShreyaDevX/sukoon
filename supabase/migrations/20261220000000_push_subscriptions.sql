-- Web Push subscriptions: one row per browser or device a person has allowed
-- notifications on. The app's server sends pushes with the service role key
-- (which bypasses RLS), so people never need to read or edit anyone else's.

create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  -- Where the push service wants messages sent. Unique, so one browser can't be
  -- stored twice. It must be an https address: the server will call it.
  endpoint      text not null unique
                check (endpoint ~ '^https://' and char_length(endpoint) <= 2048),
  p256dh        text not null check (char_length(p256dh) between 1 and 512),   -- the browser's public key
  auth          text not null check (char_length(auth) between 1 and 512),     -- the browser's auth secret
  device_label  text check (char_length(device_label) <= 100),                 -- e.g. "Chrome on Android"
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz                                                      -- set by the server after a push
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Start from nothing, then hand out only what is needed.
revoke all on public.push_subscriptions from anon, authenticated;
-- Signed-in people may add a subscription (only these columns; the id and
-- dates fill themselves in), read it back without the two secret keys, and
-- delete it. There is no update: to change a subscription, delete it and add
-- a new one. The server (service role) updates last_used_at itself.
grant insert (user_id, endpoint, p256dh, auth, device_label)
  on public.push_subscriptions to authenticated;
grant select (id, user_id, endpoint, device_label, created_at, last_used_at)
  on public.push_subscriptions to authenticated;
grant delete on public.push_subscriptions to authenticated;

-- 1. "You can add a subscription only for yourself."
create policy "Users add their own subscriptions"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));

-- 2. "You can see only your own subscriptions."
create policy "Users read their own subscriptions"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

-- 3. "You can remove only your own subscriptions."
create policy "Users delete their own subscriptions"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
