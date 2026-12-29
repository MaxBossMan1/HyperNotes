create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1 check (revision > 0),
  archived_at timestamptz,
  unique (owner_id, id)
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid,
  title text not null,
  document jsonb not null,
  search_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1 check (revision > 0),
  archived_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, project_id) references public.projects (owner_id, id)
    on delete set null (project_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid,
  source_note_id uuid,
  title text not null,
  due_on date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1 check (revision > 0),
  archived_at timestamptz,
  foreign key (owner_id, project_id) references public.projects (owner_id, id)
    on delete set null (project_id),
  foreign key (owner_id, source_note_id) references public.notes (owner_id, id)
    on delete set null (source_note_id)
);

create index notes_owner_project_idx on public.notes (owner_id, project_id);
create index tasks_owner_project_idx on public.tasks (owner_id, project_id);
create index tasks_owner_source_note_idx on public.tasks (owner_id, source_note_id);

alter table public.projects enable row level security;
alter table public.notes enable row level security;
alter table public.tasks enable row level security;

revoke all on public.projects, public.notes, public.tasks from public, anon, authenticated;
grant select, insert, update, delete on public.projects, public.notes, public.tasks to authenticated;

create policy projects_owner on public.projects
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy notes_owner on public.notes
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy tasks_owner on public.tasks
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
