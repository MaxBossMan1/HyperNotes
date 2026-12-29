-- Atomic, owner-scoped restore for versioned HyperNotes JSON backups.
-- Runs as security invoker under existing RLS and restrictive single-owner policies.
create function public.restore_workspace_backup(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_preferences jsonb;
  v_projects jsonb;
  v_notes jsonb;
  v_tasks jsonb;
  v_item jsonb;
  v_idx integer;
  v_cover_b64 text;
  v_cover_bytes bytea;
  v_cover_version uuid;
  v_doc jsonb;
  v_widget_order text[];
  v_hidden_widgets text[];
  v_prefs_restored boolean := false;
  v_project_count integer := 0;
  v_note_count integer := 0;
  v_task_count integer := 0;
begin
  v_owner_id := auth.uid();
  if v_owner_id is null or not public.workspace_owner_registered() then
    raise exception 'Workspace owner is not registered.'
      using errcode = '42501';
  end if;

  -- Serialize concurrent restore attempts for the same owner within this transaction.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('hypernotes.restore:' || v_owner_id::text, 0)
  );

  if exists (select 1 from public.projects)
     or exists (select 1 from public.notes)
     or exists (select 1 from public.tasks)
     or exists (select 1 from public.workspace_preferences) then
    raise exception 'Destination workspace is not empty. Restore requires an empty workspace.'
      using errcode = 'P0001';
  end if;

  if payload is null or pg_catalog.jsonb_typeof(payload) <> 'object' then
    raise exception 'Backup payload must be a JSON object.'
      using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_catalog.jsonb_object_keys(payload) as k(key)
    where k.key not in ('format', 'version', 'exported_at', 'preferences', 'projects', 'notes', 'tasks')
  ) then
    raise exception 'Backup payload contains unsupported top-level fields.'
      using errcode = '22023';
  end if;

  if coalesce(payload ->> 'format', '') <> 'hypernotes.backup'
     or pg_catalog.jsonb_typeof(payload -> 'version') <> 'number'
     or (payload -> 'version') <> '1'::jsonb then
    raise exception 'Unsupported backup format or version.'
      using errcode = '22023';
  end if;

  if pg_catalog.jsonb_typeof(payload -> 'exported_at') <> 'string' then
    raise exception 'Backup exported_at must be an ISO timestamp string.'
      using errcode = '22023';
  end if;
  perform (payload ->> 'exported_at')::timestamptz;

  v_projects := payload -> 'projects';
  v_notes := payload -> 'notes';
  v_tasks := payload -> 'tasks';
  v_preferences := payload -> 'preferences';

  if pg_catalog.jsonb_typeof(v_projects) <> 'array'
     or pg_catalog.jsonb_typeof(v_notes) <> 'array'
     or pg_catalog.jsonb_typeof(v_tasks) <> 'array' then
    raise exception 'Backup projects, notes, and tasks must be arrays.'
      using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(v_projects) > 500 then
    raise exception 'Backup exceeds the maximum of 500 projects.'
      using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(v_notes) > 5000 then
    raise exception 'Backup exceeds the maximum of 5,000 notes.'
      using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(v_tasks) > 10000 then
    raise exception 'Backup exceeds the maximum of 10,000 tasks.'
      using errcode = '22023';
  end if;

  if v_preferences is not null and pg_catalog.jsonb_typeof(v_preferences) not in ('null', 'object') then
    raise exception 'Backup preferences must be an object or null.'
      using errcode = '22023';
  end if;

  -- 1. Projects (inserted first to satisfy composite foreign keys from notes and tasks).
  v_idx := 0;
  for v_item in select value from pg_catalog.jsonb_array_elements(v_projects) loop
    v_idx := v_idx + 1;
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception 'Project % must be an object.', v_idx using errcode = '22023';
    end if;

    if exists (
      select 1 from pg_catalog.jsonb_object_keys(v_item) as k(key)
      where k.key not in (
        'id', 'title', 'created_at', 'updated_at', 'revision',
        'archived_at', 'cover_version', 'cover_jpeg_base64'
      )
    ) then
      raise exception 'Project % contains unsupported fields.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'title') <> 'string'
       or pg_catalog.btrim(v_item ->> 'title') = ''
       or pg_catalog.char_length(pg_catalog.btrim(v_item ->> 'title')) > 160 then
      raise exception 'Project % has an invalid title.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'revision') <> 'number'
       or (v_item -> 'revision')::numeric <> trunc((v_item -> 'revision')::numeric)
       or (v_item ->> 'revision')::integer < 1 then
      raise exception 'Project % has an invalid revision.', v_idx using errcode = '22023';
    end if;

    v_cover_version := null;
    v_cover_bytes := null;
    v_cover_b64 := case
      when pg_catalog.jsonb_typeof(v_item -> 'cover_jpeg_base64') = 'string'
        then v_item ->> 'cover_jpeg_base64'
      when coalesce(pg_catalog.jsonb_typeof(v_item -> 'cover_jpeg_base64'), 'null') = 'null'
        then null
      else '__INVALID__'
    end;

    if v_cover_b64 = '__INVALID__' then
      raise exception 'Project % has an invalid cover photo.', v_idx using errcode = '22023';
    end if;

    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'cover_version'), 'null') not in ('null', 'string') then
      raise exception 'Project % has an invalid cover version.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'cover_version') = 'string' then
      v_cover_version := (v_item ->> 'cover_version')::uuid;
    end if;

    if (v_cover_version is null) <> (v_cover_b64 is null) then
      raise exception 'Project % cover version and data must both be present or null.', v_idx
        using errcode = '22023';
    end if;

    if v_cover_b64 is not null then
      v_cover_bytes := pg_catalog.decode(v_cover_b64, 'base64');
      if pg_catalog.octet_length(v_cover_bytes) < 4
         or pg_catalog.octet_length(v_cover_bytes) > 327680
         or pg_catalog.substr(v_cover_bytes, 1, 3) <> pg_catalog.decode('ffd8ff', 'hex') then
        raise exception 'Project % cover photo must be a JPEG between 4 and 327680 bytes.', v_idx
          using errcode = '22023';
      end if;
    end if;

    insert into public.projects (
      id, owner_id, title, created_at, updated_at, revision,
      archived_at, cover_version, cover_jpeg
    ) values (
      (v_item ->> 'id')::uuid,
      v_owner_id,
      pg_catalog.btrim(v_item ->> 'title'),
      (v_item ->> 'created_at')::timestamptz,
      (v_item ->> 'updated_at')::timestamptz,
      (v_item ->> 'revision')::integer,
      case when pg_catalog.jsonb_typeof(v_item -> 'archived_at') = 'string'
        then (v_item ->> 'archived_at')::timestamptz else null end,
      v_cover_version,
      v_cover_bytes
    );
    v_project_count := v_project_count + 1;
  end loop;

  -- 2. Notes (inserted after projects, before tasks).
  v_idx := 0;
  for v_item in select value from pg_catalog.jsonb_array_elements(v_notes) loop
    v_idx := v_idx + 1;
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception 'Note % must be an object.', v_idx using errcode = '22023';
    end if;

    if exists (
      select 1 from pg_catalog.jsonb_object_keys(v_item) as k(key)
      where k.key not in (
        'id', 'project_id', 'title', 'document', 'search_text',
        'created_at', 'updated_at', 'revision', 'archived_at'
      )
    ) then
      raise exception 'Note % contains unsupported fields.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'title') <> 'string'
       or pg_catalog.btrim(v_item ->> 'title') = ''
       or pg_catalog.char_length(pg_catalog.btrim(v_item ->> 'title')) > 160 then
      raise exception 'Note % has an invalid title.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'search_text') <> 'string' then
      raise exception 'Note % has invalid search_text.', v_idx using errcode = '22023';
    end if;

    v_doc := v_item -> 'document';
    if pg_catalog.jsonb_typeof(v_doc) <> 'object'
       or (v_doc -> 'version') not in ('1'::jsonb, '2'::jsonb)
       or pg_catalog.jsonb_typeof(v_doc -> 'blocks') <> 'array'
       or pg_catalog.jsonb_array_length(v_doc -> 'blocks') > 100 then
      raise exception 'Note % has an invalid document.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'revision') <> 'number'
       or (v_item -> 'revision')::numeric <> trunc((v_item -> 'revision')::numeric)
       or (v_item ->> 'revision')::integer < 1 then
      raise exception 'Note % has an invalid revision.', v_idx using errcode = '22023';
    end if;

    insert into public.notes (
      id, owner_id, project_id, title, document, search_text,
      created_at, updated_at, revision, archived_at
    ) values (
      (v_item ->> 'id')::uuid,
      v_owner_id,
      case when pg_catalog.jsonb_typeof(v_item -> 'project_id') = 'string'
        then (v_item ->> 'project_id')::uuid else null end,
      pg_catalog.btrim(v_item ->> 'title'),
      v_doc,
      v_item ->> 'search_text',
      (v_item ->> 'created_at')::timestamptz,
      (v_item ->> 'updated_at')::timestamptz,
      (v_item ->> 'revision')::integer,
      case when pg_catalog.jsonb_typeof(v_item -> 'archived_at') = 'string'
        then (v_item ->> 'archived_at')::timestamptz else null end
    );
    v_note_count := v_note_count + 1;
  end loop;

  -- 3. Tasks (composite foreign keys enforce that project_id and source_note_id exist for this owner).
  v_idx := 0;
  for v_item in select value from pg_catalog.jsonb_array_elements(v_tasks) loop
    v_idx := v_idx + 1;
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception 'Task % must be an object.', v_idx using errcode = '22023';
    end if;

    if exists (
      select 1 from pg_catalog.jsonb_object_keys(v_item) as k(key)
      where k.key not in (
        'id', 'project_id', 'source_note_id', 'title', 'due_on',
        'completed_at', 'created_at', 'updated_at', 'revision', 'archived_at'
      )
    ) then
      raise exception 'Task % contains unsupported fields.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'title') <> 'string'
       or pg_catalog.btrim(v_item ->> 'title') = ''
       or pg_catalog.char_length(pg_catalog.btrim(v_item ->> 'title')) > 160 then
      raise exception 'Task % has an invalid title.', v_idx using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_item -> 'revision') <> 'number'
       or (v_item -> 'revision')::numeric <> trunc((v_item -> 'revision')::numeric)
       or (v_item ->> 'revision')::integer < 1 then
      raise exception 'Task % has an invalid revision.', v_idx using errcode = '22023';
    end if;

    insert into public.tasks (
      id, owner_id, project_id, source_note_id, title, due_on,
      completed_at, created_at, updated_at, revision, archived_at
    ) values (
      (v_item ->> 'id')::uuid,
      v_owner_id,
      case when pg_catalog.jsonb_typeof(v_item -> 'project_id') = 'string'
        then (v_item ->> 'project_id')::uuid else null end,
      case when pg_catalog.jsonb_typeof(v_item -> 'source_note_id') = 'string'
        then (v_item ->> 'source_note_id')::uuid else null end,
      pg_catalog.btrim(v_item ->> 'title'),
      case when pg_catalog.jsonb_typeof(v_item -> 'due_on') = 'string'
        then (v_item ->> 'due_on')::date else null end,
      case when pg_catalog.jsonb_typeof(v_item -> 'completed_at') = 'string'
        then (v_item ->> 'completed_at')::timestamptz else null end,
      (v_item ->> 'created_at')::timestamptz,
      (v_item ->> 'updated_at')::timestamptz,
      (v_item ->> 'revision')::integer,
      case when pg_catalog.jsonb_typeof(v_item -> 'archived_at') = 'string'
        then (v_item ->> 'archived_at')::timestamptz else null end
    );
    v_task_count := v_task_count + 1;
  end loop;

  -- 4. Workspace preferences (optional).
  if v_preferences is not null and pg_catalog.jsonb_typeof(v_preferences) = 'object' then
    if exists (
      select 1 from pg_catalog.jsonb_object_keys(v_preferences) as k(key)
      where k.key not in (
        'time_zone', 'accent_color', 'widget_order', 'hidden_widgets',
        'created_at', 'updated_at', 'revision'
      )
    ) then
      raise exception 'Workspace preferences contain unsupported fields.' using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_preferences -> 'time_zone') <> 'string'
       or pg_catalog.jsonb_typeof(v_preferences -> 'accent_color') <> 'string'
       or pg_catalog.jsonb_typeof(v_preferences -> 'widget_order') <> 'array'
       or pg_catalog.jsonb_typeof(v_preferences -> 'hidden_widgets') <> 'array' then
      raise exception 'Workspace preferences have invalid fields.' using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(v_preferences -> 'revision') <> 'number'
       or (v_preferences -> 'revision')::numeric <> trunc((v_preferences -> 'revision')::numeric)
       or (v_preferences ->> 'revision')::integer < 1 then
      raise exception 'Workspace preferences have an invalid revision.' using errcode = '22023';
    end if;

    select coalesce(pg_catalog.array_agg(elem), '{}'::text[])
      into v_widget_order
      from pg_catalog.jsonb_array_elements_text(v_preferences -> 'widget_order') as t(elem);

    select coalesce(pg_catalog.array_agg(elem), '{}'::text[])
      into v_hidden_widgets
      from pg_catalog.jsonb_array_elements_text(v_preferences -> 'hidden_widgets') as t(elem);

    insert into public.workspace_preferences (
      owner_id, time_zone, accent_color, widget_order, hidden_widgets,
      created_at, updated_at, revision
    ) values (
      v_owner_id,
      pg_catalog.btrim(v_preferences ->> 'time_zone'),
      v_preferences ->> 'accent_color',
      v_widget_order,
      v_hidden_widgets,
      (v_preferences ->> 'created_at')::timestamptz,
      (v_preferences ->> 'updated_at')::timestamptz,
      (v_preferences ->> 'revision')::integer
    );
    v_prefs_restored := true;
  end if;

  return pg_catalog.jsonb_build_object(
    'projects', v_project_count,
    'notes', v_note_count,
    'tasks', v_task_count,
    'preferences_restored', v_prefs_restored
  );
end;
$$;

revoke all on function public.restore_workspace_backup(jsonb) from public, anon, authenticated;
grant execute on function public.restore_workspace_backup(jsonb) to authenticated;
