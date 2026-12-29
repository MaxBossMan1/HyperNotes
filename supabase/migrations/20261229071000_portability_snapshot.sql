-- A STABLE invoker function reads every component from one statement snapshot.
-- Explicit column lists keep owner IDs and future private fields out of backups.
create function public.export_workspace_snapshot()
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'format', 'hypernotes.backup', 'version', 1, 'exported_at', statement_timestamp(),
    'projects', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at, p.id) from (
      select id, title, created_at, updated_at, revision, archived_at, cover_version,
             replace(encode(cover_jpeg, 'base64'), chr(10), '') as cover_jpeg_base64
      from public.projects
    ) p), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(to_jsonb(n) order by n.updated_at desc, n.id) from (
      select id, project_id, title, document, search_text, created_at, updated_at, revision, archived_at
      from public.notes
    ) n), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from (
      select id, project_id, source_note_id, title, due_on, completed_at, created_at, updated_at, revision, archived_at
      from public.tasks
    ) t), '[]'::jsonb),
    'preferences', (select to_jsonb(p) from (
      select time_zone, accent_color, widget_order, hidden_widgets, created_at, updated_at, revision
      from public.workspace_preferences
    ) p)
  ) where public.workspace_owner_registered();
$$;

revoke all on function public.export_workspace_snapshot() from public, anon, authenticated;
grant execute on function public.export_workspace_snapshot() to authenticated;
