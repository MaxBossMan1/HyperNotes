begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'sql-owner@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'sql-second@example.test');

set local role anon;
select throws_ok(format('select * from public.%I', table_name), '42501', null,
  'Anonymous read denied on ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select throws_ok(format('insert into public.%I default values', table_name), '42501', null,
  'Anonymous insert denied on ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select throws_ok(format('update public.%I set title = %L', table_name, 'Changed'), '42501', null,
  'Anonymous update denied on ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select throws_ok(format('delete from public.%I', table_name), '42501', null,
  'Anonymous delete denied on ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select lives_ok($$insert into projects (id, title)
  values ('20000000-0000-4000-8000-000000000001', 'Boat')$$, 'Owner creates a project');
select lives_ok($$insert into notes (id, title, project_id, document) values
  ('30000000-0000-4000-8000-000000000001', 'Hatch', '20000000-0000-4000-8000-000000000001', '{"version":1,"blocks":[]}'),
  ('30000000-0000-4000-8000-000000000002', 'Shopping', null, '{"version":1,"blocks":[]}')$$,
  'Owner creates a project note and a project-free note');
select lives_ok($$insert into tasks (title, project_id, source_note_id) values
  ('Fix hatch', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001')$$,
  'Owner creates a task linked to their project and note');

select results_eq(format('select distinct owner_id from public.%I', table_name),
  'select auth.uid()', 'Rows in ' || table_name || ' default to the owner')
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select isnt_empty(format('update public.%I set title = title || %L returning id', table_name, ' (updated)'),
  'Owner updates ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select throws_ok(
  format('update public.%I set owner_id = %L', table_name, '10000000-0000-4000-8000-000000000002'),
  '42501', null, 'Owner cannot transfer rows in ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is_empty(format('select id from public.%I', table_name), 'Second user cannot read owner ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select is_empty(format('update public.%I set title = %L returning id', table_name, 'Other'),
  'Second user cannot update owner ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select is_empty(format('delete from public.%I returning id', table_name),
  'Second user cannot delete owner ' || table_name)
from (values ('tasks'), ('notes'), ('projects')) as tables(table_name);

select throws_ok($$insert into projects (owner_id, title)
  values ('10000000-0000-4000-8000-000000000001', 'Other')$$, '42501', null, 'Cannot insert a project as the owner');
select throws_ok($$insert into notes (owner_id, title, document)
  values ('10000000-0000-4000-8000-000000000001', 'Other', '{"version":1,"blocks":[]}')$$,
  '42501', null, 'Cannot insert a note as the owner');
select throws_ok($$insert into tasks (owner_id, title)
  values ('10000000-0000-4000-8000-000000000001', 'Other')$$, '42501', null, 'Cannot insert a task as the owner');

select throws_ok($$insert into notes (title, project_id, document)
  values ('Other', '20000000-0000-4000-8000-000000000001', '{"version":1,"blocks":[]}')$$,
  '23503', null, 'Cannot insert a note linked to the owner project');
select throws_ok($$insert into tasks (title, project_id)
  values ('Other', '20000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'Cannot insert a task linked to the owner project');
select throws_ok($$insert into tasks (title, source_note_id)
  values ('Other', '30000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'Cannot insert a task linked to the owner note');

select lives_ok($$insert into projects (title) values ('Other project')$$, 'Second user creates their own project');
select lives_ok($$insert into notes (title, document) values ('Other note', '{"version":1,"blocks":[]}')$$,
  'Second user creates their own note');
select lives_ok($$insert into tasks (title) values ('Other task')$$, 'Second user creates their own task');
select results_eq(format('select owner_id from public.%I', table_name),
  'select auth.uid()', 'Second user can read only their own row in ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select throws_ok($$update notes set project_id = '20000000-0000-4000-8000-000000000001'$$,
  '23503', null, 'Cannot update a note to reference the owner project');
select throws_ok($$update tasks set project_id = '20000000-0000-4000-8000-000000000001'$$,
  '23503', null, 'Cannot update a task to reference the owner project');
select throws_ok($$update tasks set source_note_id = '30000000-0000-4000-8000-000000000001'$$,
  '23503', null, 'Cannot update a task to reference the owner note');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select results_eq(format('select distinct owner_id from public.%I', table_name),
  'select auth.uid()', 'Original owner sees only their own rows in ' || table_name)
from (values ('projects'), ('notes'), ('tasks')) as tables(table_name);
select isnt_empty('delete from projects returning id', 'Owner deletes their project');
select results_eq('select project_id from notes', 'values (null::uuid), (null::uuid)',
  'Deleting a project keeps both notes');
select results_eq('select project_id from tasks', 'values (null::uuid)', 'Deleting a project keeps its task');
select isnt_empty('delete from notes returning id', 'Owner deletes their notes');
select results_eq('select source_note_id from tasks', 'values (null::uuid)', 'Deleting a note keeps its task');
select isnt_empty('delete from tasks returning id', 'Owner deletes their task');

select * from finish();
rollback;
