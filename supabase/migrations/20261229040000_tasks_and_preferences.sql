-- Store per-owner workspace preferences starting with the saved IANA time zone for Today.
create table public.workspace_preferences (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  time_zone text not null default 'UTC' check (
    btrim(time_zone) <> '' and char_length(time_zone) <= 120
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1 check (revision > 0)
);

alter table public.workspace_preferences enable row level security;

revoke all on public.workspace_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.workspace_preferences to authenticated;

create policy workspace_preferences_owner on public.workspace_preferences
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy provisioned_owner on public.workspace_preferences as restrictive
  for all to authenticated
  using ((select user_id from hypernotes_private.workspace_owner) = owner_id)
  with check ((select user_id from hypernotes_private.workspace_owner) = owner_id);

-- Partial indexes for Today (incomplete dated tasks) and the full active task list.
create index tasks_owner_today_idx
  on public.tasks (owner_id, due_on, created_at, id)
  where archived_at is null and completed_at is null and due_on is not null;

create index tasks_owner_active_idx
  on public.tasks (owner_id, completed_at, due_on, created_at, id)
  where archived_at is null;
