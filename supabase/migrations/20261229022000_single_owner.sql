-- Provision through the SQL editor. No row means no workspace access.
create schema if not exists hypernotes_private;
revoke all on schema hypernotes_private from public, anon, authenticated;
grant usage on schema hypernotes_private to authenticated;

create table hypernotes_private.workspace_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete restrict
);
revoke all on hypernotes_private.workspace_owner from public, anon, authenticated;
grant select (user_id) on hypernotes_private.workspace_owner to authenticated;
alter table hypernotes_private.workspace_owner enable row level security;
create policy self_only on hypernotes_private.workspace_owner
  for select to authenticated using (user_id = (select auth.uid()));

-- Restrictive policies supplement the per-row owner checks, including on updates.
do $$
declare
  relation_name text;
begin
  foreach relation_name in array array['projects', 'notes', 'tasks'] loop
    execute format(
      'create policy provisioned_owner on public.%I as restrictive
       for all to authenticated
       using ((select user_id from hypernotes_private.workspace_owner) = owner_id)
       with check ((select user_id from hypernotes_private.workspace_owner) = owner_id)',
      relation_name
    );
  end loop;
end $$;
