# Proposed architecture

Start with one installable Next.js and TypeScript web app on HTTPS. Use managed hosting and Supabase Auth and PostgreSQL. Keep the home mini PC and Windows desktop off the critical path. This avoids routing uploads through the home's limited connection. Reassess hosting after measuring real usage.

## Data and synchronization

- Restrict sign-in to the owner and enforce database row-level security on every user-owned table. Test with an unrelated identity. Keep provider keys server-side.
- Notes have stable client IDs, optional project IDs, original text, timestamps and revision numbers. Separate tables hold tasks, attachments, transcripts, AI annotations, proposals and jobs. Tasks may link to a source note.
- Cache the app shell and store drafts, media blobs and pending operations in IndexedDB. Confirm local writes before showing saved status. Warn about low space and unsynced data. Browser storage can be evicted. Request persistent storage where available.
- Sync text independently of media. Retry by operation ID on foreground reconnect or reopen. Keep both edits when revisions conflict. Release pending media only after verifying the remote file. Never promise background completion.
- Back up the database and media separately. Export a manifest with file IDs and filenames. Test recovery from a missing file and a restored database.

## Google Drive feasibility test

Use the existing 5 TB account for private recordings, images and reference clips if the following tests pass. No account access or integration has been verified.

1. Connect Drive separately from app login. Request the narrow [drive.file scope](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) for app-created or explicitly selected files. Create a visible HyperNotes folder. Avoid public sharing links.
2. Test [resumable uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads) directly from the Pixel. Interrupt a clip upload, reopen, reauthorize if necessary and verify one complete file on Windows. Treat session URLs as secrets.
3. Store file IDs, MIME types, sizes and upload states in Postgres. Verify authenticated playback after renaming a file. Test revoked access, quota errors and external deletion. Keep the note readable and offer reconnection.
4. Check OAuth consent requirements, token lifetime, browser compatibility and account restrictions before committing. If blocked, start with small private audio and photo uploads in Supabase Storage and manual Drive links for clips. Check quotas first.

## Processing and budget

Start with no paid services enabled. Verify current hosting, database, storage and API terms before deployment. Aim for zero fixed costs. Treat $20/month as the total planning ceiling unless the owner revises it. Count existing Drive capacity as zero incremental cost.

With explicit opt-in, send only the voice recording to a server endpoint for transcription during sync. Avoid requiring a backend Drive refresh token. Queue offline recordings until processing succeeds or is cancelled. Use the transcript for classification. Leave photos and video private by default. Allow per-note opt-out before upload.

Reserve estimated cost before each paid request using audio duration or bounded token counts and current rates. Subtract fixed charges from the monthly allowance, warn at 80%, pause paid work at the limit and count retries. Track actual usage separately from estimates. Provider charges outside the app need separate controls.

Validate structured output against known projects. Treat note content as data. The model can write annotations only. Apply approved proposals through authenticated, idempotent actions. Keep original recordings and transcript versions separate from generated summaries.

If cloud costs or privacy warrant it, benchmark local transcription on the RTX 4070 Super. Jobs can wait until the desktop is online. The older i5 mini PC could schedule backups without hosting a public endpoint.

## Device reminders

Try Web Push with a service worker for the installed PWA. Ask permission when the user enables reminders on each device. Schedule delivery on the server and cancel pending alerts when a task is completed. Default to private notification text and open the relevant task on tap.

Test on Pixel and Windows with the app closed, including rescheduling, permission denial and reconnecting after a missed reminder. Keep overdue tasks in Today. Push delivery can be delayed offline or by OS restrictions. If precise offline alarms become necessary, evaluate a native Android scheduler. No calendar access is required.

## v0.1 technical contracts

- Routes are /, /inbox, /today, /projects, /projects/[id] and /notes/[id]. Home hosts the dashboard. Inbox contains active unassigned notes. Search covers active titles and extracted text across projects. Assigning a project keeps the same note ID and removes it from Inbox.
- Use UUIDs, owner IDs, UTC creation and update times, integer revisions and nullable archive times on projects, notes and tasks. Enforce same-owner relationships with composite foreign keys. Derive identity from a verified session. Use user-scoped database access and keep private responses out of shared caches.
- Store a note title and versioned JSON document with ordered blocks. Start with paragraph text. Give blocks stable IDs and preserve checkbox state. Derive searchable text on save. Validate document versions before writing and reject unsupported blocks without discarding the original.
- Tasks have a title, optional project and source note, nullable date-only due date and nullable completion timestamp. Today lists incomplete items due on or before the current date in the saved user time zone, overdue first. Undated tasks remain available in the full task list. Embedded checkboxes stay local to their note.
- Store widget order, visibility, accent and IANA time zone per owner. Validate allowed values and fall back to defaults for missing preferences.
- For v0.1 use online writes and refresh on navigation, focus or explicit reload. Save against the last read revision and increment atomically. On conflict retain the local draft and offer to save a copy or inspect the server version. On failure keep unsaved text visible and allow retry. Durable offline sync follows in v0.2.
