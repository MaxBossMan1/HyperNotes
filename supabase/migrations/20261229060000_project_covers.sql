alter table public.projects
  add column cover_jpeg bytea,
  add column cover_version uuid,
  add constraint projects_cover_valid check (
    (cover_jpeg is null) = (cover_version is null)
    and (cover_jpeg is null or (
      octet_length(cover_jpeg) between 4 and 327680
      and substring(cover_jpeg from 1 for 3) = decode('ffd8ff', 'hex')
    ))
  );
