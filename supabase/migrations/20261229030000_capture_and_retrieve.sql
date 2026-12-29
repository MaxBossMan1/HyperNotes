-- Use the same owner row and RLS policy that protect the workspace tables.
create function public.workspace_owner_registered()
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select exists (select user_id from hypernotes_private.workspace_owner where user_id = (select auth.uid()));
$$;
revoke all on function public.workspace_owner_registered() from public, anon, authenticated;
grant execute on function public.workspace_owner_registered() to authenticated;

-- Existing version-1 paragraphs may predate app-managed search text.
update public.notes as note
set search_text = indexable.text
from (
  select id, string_agg(block ->> 'text', E'\n\n' order by position) as text
  from public.notes
  cross join lateral jsonb_array_elements(
    case when document -> 'version' = '1'::jsonb and jsonb_typeof(document -> 'blocks') = 'array'
      then document -> 'blocks' else '[]'::jsonb end
  ) with ordinality as blocks(block, position)
  where search_text = ''
  group by id
  having bool_and(
    (block ->> 'type' = 'paragraph' and jsonb_typeof(block -> 'text') = 'string') is true
  )
) as indexable
where note.id = indexable.id and note.search_text = '';

create function public.search_notes(query_text text, filter_project uuid default null)
returns setof public.notes
language sql stable security invoker
set search_path = ''
as $$
  select * from public.notes
  where archived_at is null
    and (filter_project is null or project_id = filter_project)
    and (strpos(lower(title), lower(query_text)) > 0
      or strpos(lower(search_text), lower(query_text)) > 0);
$$;
revoke all on function public.search_notes(text, uuid) from public, anon, authenticated;
grant execute on function public.search_notes(text, uuid) to authenticated;

create index notes_owner_updated_idx on public.notes (owner_id, updated_at desc, id);
